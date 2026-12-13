// GEDCOM import: errors, byte decoding, line parsing and date grammar.

// Rejects broken files. File size, line and record counts and time are limited
// only by the device.
const GEDCOM_MAX_DEPTH = 32;

const GEDCOM_VERSIONS = Object.freeze(['5.5', '5.5.1']);

// The longest text a browser can hold; larger files fail to decode.
const GEDCOM_MAX_TEXT_LENGTH = 0x1fffffe8;

// Runs a stepped import task in slices, so the page can paint and respond to
// Cancel. Steps yield nothing or { phase, progress }. Returns null once
// isCurrent() turns false.
async function runGedcomSteps(steps, { kind, isCurrent, onPhase })
{
    const trace = typeof appPerf === 'undefined' ? null : appPerf.begin('Projects', kind, null, 'asynchronous');
    let status = 'failed', phase = '', sliceEnd = performance.now() + 80;
    try
    {
        for (;;)
        {
            const { done, value } = steps.next();
            if (done)
            {
                status = 'completed';
                return value;
            }
            const changed = Boolean(value) && value.phase !== phase;
            if (!changed && performance.now() < sliceEnd) continue;
            if (value)
            {
                phase = value.phase;
                onPhase(value);
            }
            await uploadPaint();
            if (!isCurrent())
            {
                status = 'canceled';
                return null;
            }
            sliceEnd = performance.now() + 80;
        }
    }
    finally
    {
        if (trace) appPerf.finish(trace, status);
    }
}

function gedcomText(key, options = undefined)
{
    return i18nT(`projects:gedcom.${key}`, options);
}

// Import failures keep their English diagnostic message; the catalog key shown to
// the person is derived here (projects:gedcom.errors.*), once for every throw site.
const GEDCOM_IMPORT_ERROR_KEYS = Object.freeze({
    'The GEDCOM file is empty.': 'emptyFile',
    'Choose a .ged file.': 'chooseGed',
    'The GEDCOM text encoding could not be identified.': 'unknownEncoding',
    'Malformed GEDCOM line.': 'malformedLine',
    'Invalid GEDCOM hierarchy.': 'invalidHierarchy',
    'Duplicate GEDCOM record ID.': 'duplicateId',
    'GEDCOM must contain one header and one final trailer.': 'headerTrailer',
    'The GEDCOM header is incomplete or ambiguous.': 'headerIncomplete',
    'The GEDCOM version could not be read.': 'unreadableVersion',
    'A person or family record is missing its GEDCOM ID.': 'missingId',
    'A GEDCOM record repeats a field that must be unique.': 'repeatedField',
    'A GEDCOM link points to a missing or incompatible record.': 'brokenLink',
    'A family contains a duplicate child link.': 'duplicateChild',
    'A person repeats a GEDCOM family link.': 'repeatedFamilyLink',
    'GEDCOM partner claims disagree about a family.': 'partnerConflict',
    'GEDCOM child claims disagree about a family.': 'childConflict',
    'The GEDCOM file contains no people.': 'noPeople',
    'The GEDCOM records could not be validated.': 'validationFailed'
});

class GedcomImportError extends Error
{
    constructor(message, line = null, localizationKey = null, localizationOptions = undefined)
    {
        super(message);
        this.line = line;
        this.localizationOptions = localizationOptions;
        this.localizationKey = localizationKey
            || (GEDCOM_IMPORT_ERROR_KEYS[message] ? `projects:gedcom.errors.${GEDCOM_IMPORT_ERROR_KEYS[message]}` : null);
    }
}

// Some exporters split a UTF-8 character across physical CONC lines.
function repairGedcomConcBytes(bytes)
{
    const source = new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength);
    const continuations = /(?:\r\n|\r|\n)[1-9][0-9]? +CONC /g;
    const byteText = new TextDecoder('windows-1252').decode(source);
    let repaired = null;
    for (const match of byteText.matchAll(continuations))
    {
        const boundary = match.index;
        const payload = boundary + match[0].length;
        let start = boundary - 1;
        while (start > boundary - 3 && (source[start] & 0xc0) === 0x80) start--;
        const lead = source[start];
        const width = lead >= 0xc2 && lead <= 0xdf ? 2
            : lead >= 0xe0 && lead <= 0xef ? 3
                : lead >= 0xf0 && lead <= 0xf4 ? 4 : 0;
        const missing = width - (boundary - start);
        if (missing <= 0 || payload + missing > source.length
            || !source.subarray(payload, payload + missing).every(byte => (byte & 0xc0) === 0x80)) continue;
        repaired ||= source.slice();
        repaired.copyWithin(boundary + missing, boundary, payload);
        repaired.set(source.subarray(payload, payload + missing), boundary);
    }
    return repaired;
}

// Headers are ASCII in every supported encoding, so the version and the declared
// encoding can be read before the text is decoded.
function readGedcomHeader(bytes)
{
    const start = new TextDecoder('windows-1252').decode(
        new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, Math.min(bytes.byteLength, 65536)));
    const header = /^(?:\u00ef\u00bb\u00bf)?\s*0 +HEAD\s[\s\S]*?(?=[\r\n]\s*0 +|$)/.exec(start)?.[0];
    if (!header) return null;
    return {
        version: /[\r\n]\s*1 +GEDC\b[^\r\n]*(?:[\r\n]+\s*[2-9] [^\r\n]*)*?[\r\n]+\s*2 +VERS +([^\r\n]+)/.exec(header)?.[1].trim() || '',
        encoding: /[\r\n]\s*1 +CHAR +([^\r\n]+)/.exec(header)?.[1].trim() || ''
    };
}

function requireGedcomVersion(version)
{
    if (!version) throw new GedcomImportError('The GEDCOM version could not be read.');
    if (!GEDCOM_VERSIONS.includes(version))
        throw new GedcomImportError(`GEDCOM version ${version} is not supported.`, null,
            'projects:gedcom.errors.unsupportedVersion', { version: version.slice(0, 20) });
}

// Windows-1251 text of a file that is not UTF-8, or '' unless it reads as Russian,
// Ukrainian or Belarusian. Any byte is valid Windows-1251, so other encodings show
// only as mixed words, misplaced capitals, stray symbols or unlikely letters.
function gedcomWindows1251Text(bytes, declaredEncoding = '')
{
    const text = new TextDecoder('windows-1251').decode(bytes);
    let words = 0, good = 0, letters = 0, common = 0;
    for (const [word] of text.slice(0, 4e6).matchAll(/[\p{L}\u0098†‡‰‹›€]+/gu))
    {
        if (!/[^A-Za-z]/.test(word)) continue;
        words++;
        if (!/^[А-Яа-яЁёІіЇїЄєҐґЎў]+$/.test(word) || /\p{Ll}\p{Lu}/u.test(word)) continue;
        good++;
        letters += word.length;
        common += word.match(/[оеаиінтрсвл]/gi)?.length || 0;
    }
    // Quotes and dashes are the same in both Windows encodings, so no letter can be wrong.
    if (!words) return text === new TextDecoder('windows-1252').decode(bytes) ? text : '';
    const declared = /(?:^|[^0-9])1251$/.test(declaredEncoding);
    return good >= words * .9 && (declared || common >= letters * .45) ? text : '';
}

// UTF-8 wins whatever the header says, because other encodings rarely form valid
// UTF-8; a character split across lines is repaired before Windows-1251 is tried.
function decodeGedcomImport(bytes)
{
    if (!bytes.byteLength) throw new GedcomImportError('The GEDCOM file is empty.');
    const header = readGedcomHeader(bytes);
    if (header) requireGedcomVersion(header.version);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    try { return decoder.decode(bytes); }
    catch
    {
        if (bytes.byteLength > GEDCOM_MAX_TEXT_LENGTH) throw new RangeError('The GEDCOM file is too large to decode.');
        const repaired = repairGedcomConcBytes(bytes);
        if (repaired)
        {
            try { return decoder.decode(repaired); }
            catch { /* The file is not UTF-8. */ }
        }
        const text = gedcomWindows1251Text(bytes, header?.encoding);
        if (text) return text;
        throw new GedcomImportError('The GEDCOM text encoding could not be identified.');
    }
}

function parseGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return finishSteps(parseGedcomImportSteps(...args));
    return appPerf.run('Projects', 'gedcomParse', () => finishSteps(parseGedcomImportSteps(...args)));
}

function* parseGedcomImportSteps(text)
{
    const roots = [];
    const xrefs = new Map();
    const stack = [];
    const lines = text.split(/\r\n|\r|\n/);
    for (const [index, raw] of lines.entries())
    {
        const line = index + 1;
        if (index % 2048 === 0) yield { phase: 'reading', progress: index / lines.length };
        if (raw === '' && index === lines.length - 1) continue;
        const match = /^(0|[1-9][0-9]?) +(?:(@[^@\s]+@) +)?([A-Z_][A-Z0-9_]*)(?:( +)(.*))?$/.exec(raw);
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff]/.test(raw))
            throw new GedcomImportError('Malformed GEDCOM line.', line);
        if (!match)
        {
            // Some exported NOTE values contain literal newlines without CONT.
            const previous = stack.at(-1);
            const note = previous?.tag === 'NOTE' ? previous
                : ['CONC', 'CONT'].includes(previous?.tag) && stack.at(-2)?.tag === 'NOTE' ? stack.at(-2) : null;
            if (!note || /^\s*\d/.test(raw))
                throw new GedcomImportError('Malformed GEDCOM line.', line);
            note.children.push({ tag: 'CONT', value: raw, line, xref: '', children: [] });
            continue;
        }
        const level = Number(match[1]);
        const [, , xref, tag, separator = '', payload = ''] = match;
        const value = ['NOTE', 'TEXT', 'DSCR', 'CONT', 'CONC'].includes(tag) ? separator.slice(1) + payload : payload;
        if (level > GEDCOM_MAX_DEPTH || level > stack.length || (level && xref))
            throw new GedcomImportError('Invalid GEDCOM hierarchy.', line);
        const node = { tag, value, line, xref: xref || '', children: [] };
        if (xref)
        {
            if (xrefs.has(xref)) throw new GedcomImportError('Duplicate GEDCOM record ID.', line);
            xrefs.set(xref, node);
        }
        if (level) stack[level - 1].children.push(node);
        else roots.push(node);
        stack.length = level;
        stack.push(node);
    }

    const head = roots[0];
    const trailer = roots.at(-1);
    if (head?.tag !== 'HEAD' || trailer?.tag !== 'TRLR' || head.xref || trailer.xref
        || head.value || trailer.value || trailer.children.length
        || roots.slice(1, -1).some(record => ['HEAD', 'TRLR'].includes(record.tag)))
        throw new GedcomImportError('GEDCOM must contain one header and one final trailer.');
    const one = (parent, tag) =>
    {
        const children = parent?.children.filter(node => node.tag === tag) || [];
        if (children.length !== 1)
            throw new GedcomImportError('The GEDCOM header is incomplete or ambiguous.', parent?.line);
        return children[0];
    };
    const version = one(one(head, 'GEDC'), 'VERS').value.trim();
    requireGedcomVersion(version);
    for (const record of roots)
        if (['INDI', 'FAM'].includes(record.tag) && !record.xref)
            throw new GedcomImportError('A person or family record is missing its GEDCOM ID.', record.line);
    const exporter = head.children.find(node => node.tag === 'SOUR')?.value.trim().toUpperCase() || '';
    return { roots: roots.slice(1, -1), xrefs, version, exporter };
}


function parseGedcomDate(text)
{
    const splitCalendar = date =>
    {
        const marker = /^@#D([^@]+)@\s*/i.exec(date);
        return marker ? [date.slice(marker[0].length), marker[1].toUpperCase()] : [date, ''];
    };
    const russianMonths = {
        янв: 'JAN', фев: 'FEB', мар: 'MAR', апр: 'APR', май: 'MAY', мая: 'MAY', июн: 'JUN',
        июл: 'JUL', авг: 'AUG', сен: 'SEP', сент: 'SEP', окт: 'OCT', ноя: 'NOV', дек: 'DEC'
    };
    const normalizeDate = value => value
        .replace(/(^|\s)(?:приблизительно|примерно)(?:\s*:\s*|\s+)(?:в\s+)?(?=\d)/gi, '$1ABT ')
        .replace(/(^|\s)(янв|фев|мар|апр|май|мая|июн|июл|авг|сент?|окт|ноя|дек)\.?(?=\s|$)/gi,
            (_, prefix, month) => prefix + russianMonths[month.toLowerCase()]);
    const [value, outerCalendar] = splitCalendar(normalizeDate(text));
    const range = /^BET\s+(.+?)\s+AND\s+(.+)$/i.exec(value);
    const qualified = /^(ABT|EST|BEF|AFT|CAL|INT)\s+(.+)$/i.exec(value);
    const types = { ABT: 'About / Circa', EST: 'About / Circa', BEF: 'Before', AFT: 'After', CAL: 'Calculated', INT: 'Calculated' };
    const type = range ? 'Between' : qualified ? types[qualified[1].toUpperCase()] : 'Exact date';
    let firstText = range?.[1] || qualified?.[2] || value;
    if (qualified?.[1].toUpperCase() === 'INT') firstText = firstText.replace(/\s*\(.*\)\s*$/, '');
    const [first, firstCalendar] = splitCalendar(firstText);
    const [second, secondCalendar] = splitCalendar(range?.[2] || '');
    const calendars = new Set([outerCalendar, firstCalendar, secondCalendar].filter(Boolean));
    const code = calendars.values().next().value || 'GREGORIAN';
    if (calendars.size > 1 || !['GREGORIAN', 'JULIAN'].includes(code) || !first || (range && !second))
        return { valid: false };
    const calendar = code === 'JULIAN' ? 'Julian' : 'Gregorian';
    const rangeEndpoint = date => date.replace(/^ABT\s+/i, '');
    const result = parseGenealogyDateTextAsType(range ? rangeEndpoint(first) : first, type,
        { calendar, date2: range ? rangeEndpoint(second) : second });
    if (result.valid) result.value.originalText = text;
    return result;
}

function parseGedcomPeriod(text)
{
    const from = /^FROM\s+(.+?)(?:\s+TO\s+(.+))?$/i.exec(text);
    const to = /^TO\s+(.+)$/i.exec(text);
    if (!from && !to) return null;
    const start = from ? parseGedcomDate(from[1]) : null;
    const endText = from?.[2] || to?.[1];
    const end = endText ? parseGedcomDate(endText) : null;
    if ((start && (!start.valid || start.value.state !== 'known'))
        || (end && (!end.valid || end.value.state !== 'known'))) return null;
    return { fromDate: start?.value || null, toDate: end?.value || null };
}
