const GEDCOM_IMPORT_LIMITS = Object.freeze({
    bytes: 64 * 1024 * 1024,
    lines: 600000,
    lineLength: 4096,
    records: 30000,
    depth: 32,
    parseMilliseconds: 5000,
    mappingMilliseconds: 5000
});

class GedcomImportError extends Error
{
    constructor(message, line = null, localizationKey = null)
    {
        super(message);
        this.line = line;
        this.localizationKey = localizationKey;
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

function decodeGedcomImport(bytes)
{
    if (!bytes.byteLength || bytes.byteLength > GEDCOM_IMPORT_LIMITS.bytes)
        throw new GedcomImportError('Choose a nonempty GEDCOM file up to 64 MiB.');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    try { return decoder.decode(bytes); }
    catch
    {
        const repaired = repairGedcomConcBytes(bytes);
        if (repaired)
        {
            try { return decoder.decode(repaired); }
            catch { /* Reject any remaining malformed UTF-8. */ }
        }
        throw new GedcomImportError('The GEDCOM file must use valid UTF-8 encoding.');
    }
}

function parseGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return parseGedcomImportWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'gedcomParse', () => parseGedcomImportWithDiagnosticsBody(...args));
}

function parseGedcomImportWithDiagnosticsBody(text)
{
    const limits = GEDCOM_IMPORT_LIMITS;
    const started = performance.now();
    const roots = [];
    const xrefs = new Map();
    const stack = [];
    const lines = text.split(/\r\n|\r|\n/);
    if (lines.length > limits.lines)
        throw new GedcomImportError('The GEDCOM file contains too many lines.');
    for (const [index, raw] of lines.entries())
    {
        const line = index + 1;
        if (index % 256 === 0 && performance.now() - started > limits.parseMilliseconds)
            throw new GedcomImportError('The GEDCOM file took too long to parse.', null, 'projects:gedcom.errors.parseTimeout');
        if (raw === '' && index === lines.length - 1) continue;
        if (raw.length > limits.lineLength)
            throw new GedcomImportError('A GEDCOM line is too long.', line);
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
        if (level > limits.depth || level > stack.length || (level && xref))
            throw new GedcomImportError('Invalid GEDCOM hierarchy.', line);
        if (!level && roots.length >= limits.records)
            throw new GedcomImportError('The GEDCOM file contains too many records.', line);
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
    if (version !== '5.5.1')
        throw new GedcomImportError('Only GEDCOM version 5.5.1 is supported.');
    if (one(head, 'CHAR').value.trim().toUpperCase() !== 'UTF-8')
        throw new GedcomImportError('The GEDCOM header must declare UTF-8 encoding.');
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

function gedcomLocalAttachmentPath(value)
{
    let path = value.trim().replaceAll(String.fromCharCode(92), '/');
    if (/^file:\/\//i.test(path))
    {
        try { path = decodeURIComponent(path.slice(7)); }
        catch { return ''; }
    }
    path = path.replace(/^\/*[a-z]:\//i, '').replace(/^\/+/, '');
    const parts = path.split('/').filter(part => part && part !== '.');
    return parts.every(part => part !== '..' && !/[:\u0000-\u001f]/.test(part)) ? parts.join('/') : '';
}

function gedcomObjectFileLinks(node, parsed)
{
    return node.children.filter(child => child.tag === 'OBJE').flatMap(object =>
    {
        const record = parsed.xrefs.get(object.value.trim()) || object;
        if (record.tag !== 'OBJE') return [];
        return record.children.filter(child => child.tag === 'FILE').map(file => ({
            object, record, file, path: gedcomLocalAttachmentPath(file.value)
        }));
    });
}

function gedcomEligibleOnlinePhotoUrl(value, exporter)
{
    if (exporter !== 'MYHERITAGE') return false;
    try
    {
        const url = new URL(value);
        return url.origin === 'https://sites-cf.mhcache.com' && !url.username && !url.password;
    }
    catch { return false; }
}

function gedcomRemoteMediaKind(record, fileNode, urlValue)
{
    const imageFormats = new Set(['jpg', 'jpeg', 'jpe', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'heic',
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff']);
    const formNodes = [...record.children, ...fileNode.children].filter(child => child.tag === 'FORM');
    for (const form of formNodes)
    {
        if (imageFormats.has(form.value.trim().toLowerCase())) return 'photo';
    }
    try
    {
        const extension = /\.([a-z0-9]{1,8})$/i.exec(new URL(urlValue).pathname)?.[1]?.toLowerCase();
        if (extension && imageFormats.has(extension)) return 'photo';
    }
    catch {}
    return 'file';
}

function gedcomAttachmentReferences(parsed, online = false)
{
    const references = new Map();
    if (online && parsed.exporter !== 'MYHERITAGE') return references;
    function visit(node, owner)
    {
        for (const link of gedcomObjectFileLinks(node, parsed))
        {
            const value = link.file.value.trim();
            if (!value) continue;
            const remote = /^[a-z][a-z\d+.-]*:\/\//i.test(value) && !/^file:/i.test(value);
            if (online !== remote) continue;
            if (online && !gedcomEligibleOnlinePhotoUrl(value, parsed.exporter)) continue;
            const path = link.path;
            const key = online ? value : (path || value).normalize('NFC').toLowerCase();
            const entry = references.get(key) || { path, value, links: [], myHeritage: parsed.exporter === 'MYHERITAGE' };
            entry.links.push({ ...link, owner, node });
            references.set(key, entry);
        }
        for (const child of node.children)
            if (child.tag !== 'OBJE') visit(child, owner);
    }
    for (const node of parsed.roots)
        if (node.tag !== 'OBJE') visit(node, node);
    return references;
}

// MyHeritage encodes the cutout's parent identity in _PARENTRIN and
// pixel corner coordinates on the corresponding person's original OBJE.
// Never infer a relationship from a filename or another person's rectangle.
function gedcomPhotoField(link, tag)
{
    const nodes = [...new Set([link.object, link.record])];
    const values = new Set(nodes.flatMap(node => node.children.filter(child => child.tag === tag)
        .map(child => child.value.trim())));
    return values.size === 1 ? values.values().next().value : '';
}

function gedcomDirectPhotoPerson(link)
{
    return link.node === link.owner && link.owner.tag === 'INDI' ? link.owner.xref : '';
}

function gedcomIsCutout(reference)
{
    return reference.myHeritage && reference.links.some(link => gedcomPhotoField(link, '_CUTOUT').toUpperCase() === 'Y');
}

function gedcomPhotoFaceRegion(position, photo)
{
    if (!photo || !Number.isFinite(photo.width) || !Number.isFinite(photo.height)
        || photo.width <= 0 || photo.height <= 0 || !/^\d+\s+\d+\s+\d+\s+\d+$/.test(position)) return null;
    const [left, top, right, bottom] = position.split(/\s+/).map(Number);
    if (![left, top, right, bottom].every(Number.isSafeInteger) || right <= left || bottom <= top
        || right > photo.width || bottom > photo.height) return null;
    return { x: left / photo.width, y: top / photo.height,
        width: (right - left) / photo.width, height: (bottom - top) / photo.height };
}

function gedcomNormalizedMyHeritagePhotoId(value)
{
    const match = /^(?:MH:P(\d+)|@P(\d+)@)$/i.exec(String(value || '').trim());
    return match ? 'P' + (match[1] || match[2]) : '';
}

function gedcomBuildPhotoIdentityIndex(references)
{
    const rawIdentities = new Map();
    const normalizedIdentities = new Map();
    for (const [key, reference] of references)
    {
        if (!reference.myHeritage) continue;
        for (const link of reference.links)
        {
            const id = gedcomPhotoField(link, '_PHOTO_RIN');
            if (!id) continue;
            if (!rawIdentities.has(id)) rawIdentities.set(id, new Set());
            rawIdentities.get(id).add(key);
            const normalized = gedcomNormalizedMyHeritagePhotoId(id);
            if (!normalized) continue;
            if (!normalizedIdentities.has(normalized)) normalizedIdentities.set(normalized, new Set());
            normalizedIdentities.get(normalized).add(key);
        }
    }
    return { rawIdentities, normalizedIdentities };
}

function gedcomResolveMyHeritageParent(reference, key, { rawIdentities, normalizedIdentities }, references)
{
    if (!gedcomIsCutout(reference)) return null;
    const parentIds = new Set(reference.links.map(link => gedcomPhotoField(link, '_PARENTRIN')));
    const cropIds = new Set(reference.links.map(link => gedcomPhotoField(link, '_PHOTO_RIN')));
    if (parentIds.size !== 1 || cropIds.size !== 1 || parentIds.has('') || cropIds.has('')
        || reference.links.some(link => !gedcomDirectPhotoPerson(link)
            || gedcomPhotoField(link, '_CUTOUT').toUpperCase() !== 'Y')) return null;
    const parentId = parentIds.values().next().value;
    const cropId = cropIds.values().next().value;
    const normParent = gedcomNormalizedMyHeritagePhotoId(parentId);
    const normCrop = gedcomNormalizedMyHeritagePhotoId(cropId);
    const sameIdentity = parentId === cropId || Boolean(normParent && normParent === normCrop);
    if (sameIdentity) return null;
    const cropUnique = rawIdentities.get(cropId)?.size === 1
        && (!normCrop || normalizedIdentities.get(normCrop)?.size === 1);
    if (!cropUnique) return null;
    let parentKey = '';
    const rawCandidates = rawIdentities.get(parentId);
    if (rawCandidates?.size === 1 && (!normParent || normalizedIdentities.get(normParent)?.size === 1))
        parentKey = rawCandidates.values().next().value;
    else if (!rawCandidates?.size && normParent && normalizedIdentities.get(normParent)?.size === 1)
        parentKey = normalizedIdentities.get(normParent).values().next().value;
    if (!parentKey || parentKey === key) return null;
    const parent = references.get(parentKey);
    const matchesParentRin = value => value === parentId
        || Boolean(normParent && gedcomNormalizedMyHeritagePhotoId(value) === normParent);
    if (!parent || gedcomIsCutout(parent) || parent.links.some(link =>
        !gedcomDirectPhotoPerson(link) || !matchesParentRin(gedcomPhotoField(link, '_PHOTO_RIN'))
        || (gedcomPhotoField(link, '_PARENTPHOTO') && gedcomPhotoField(link, '_PARENTPHOTO').toUpperCase() !== 'Y'))) return null;
    return { parentKey, parent, owners: [...new Set(reference.links.map(gedcomDirectPhotoPerson))] };
}

function gedcomProvenMyHeritageCutoutParents(references)
{
    const index = gedcomBuildPhotoIdentityIndex(references);
    const parents = new Map();
    for (const [key, reference] of references)
    {
        const resolved = gedcomResolveMyHeritageParent(reference, key, index, references);
        if (resolved) parents.set(key, { parentKey: resolved.parentKey, owners: resolved.owners });
    }
    return parents;
}

// A single photo reference can be shared by several people. Require a single
// unambiguous original reference and independently recorded position for
// every cutout owner; otherwise retain the cutout as a separate portrait.
function gedcomPhotoConsolidations(references)
{
    const index = gedcomBuildPhotoIdentityIndex(references);
    const plans = new Map();
    for (const [key, reference] of references)
    {
        const resolved = gedcomResolveMyHeritageParent(reference, key, index, references);
        if (!resolved) continue;
        const { parentKey, parent, owners } = resolved;
        const positions = new Map();
        for (const link of parent.links)
        {
            const owner = gedcomDirectPhotoPerson(link);
            if (!positions.has(owner)) positions.set(owner, new Set());
            positions.get(owner).add(gedcomPhotoField(link, '_POSITION'));
        }
        if (owners.some(owner => positions.get(owner)?.size !== 1 || positions.get(owner).has(''))) continue;
        plans.set(key, { parentKey, positions: owners.map(owner => positions.get(owner).values().next().value) });
    }
    return plans;
}

function gedcomConsolidatedPhoto(plan, matches, readyFiles = null)
{
    const original = plan && matches.get(plan.parentKey);
    const uniqueFile = readyFiles ? readyFiles.get(original?.file)?.size === 1
        : ![...matches.values()].some(match => match !== original
            && match.file === original.file && match.status === 'Ready to import');
    return original?.status === 'Ready to import' && original.photo
        && (!plan.originalFile || original.file === plan.originalFile)
        && original.links?.every(link => gedcomDirectPhotoPerson(link))
        // Another path resolving to the same File may have incompatible
        // positions or event ownership. Do not omit the only separate crop.
        && uniqueFile
        && (plan.recoveredPosition && plan.originalFile
            ? gedcomPhotoFaceRegion(plan.recoveredPosition, original.photo)
            : plan.positions.every(position => gedcomPhotoFaceRegion(position, original.photo))) ? original : null;
}

const GEDCOM_IMPLICIT_MAX_PIXELS = 25000000;
const GEDCOM_IMPLICIT_MAX_CANDIDATES = 8;
const GEDCOM_IMPLICIT_SAMPLE_SIZE = 32;
const GEDCOM_IMPLICIT_ASPECT_TOLERANCE = 0.035;
const GEDCOM_IMPLICIT_DETAIL_MIN = 64;
const GEDCOM_IMPLICIT_ERROR_MAX = 12;
const GEDCOM_IMPLICIT_MARGIN_MIN = 5;
const gedcomImplicitFileIds = new WeakMap();
let gedcomImplicitNextFileId = 0;

function gedcomImplicitFileKey(file)
{
    if (!file || typeof file !== 'object') return String(file || '');
    let id = gedcomImplicitFileIds.get(file);
    if (!id)
    {
        id = ++gedcomImplicitNextFileId;
        gedcomImplicitFileIds.set(file, id);
    }
    return String(id);
}

function gedcomReadyFilesMap(matches)
{
    const readyFiles = new Map();
    for (const match of matches.values())
    {
        if (match?.status !== 'Ready to import' || !match.file) continue;
        let bucket = readyFiles.get(match.file);
        if (!bucket)
        {
            bucket = new Set();
            readyFiles.set(match.file, bucket);
        }
        bucket.add(match);
    }
    return readyFiles;
}

function gedcomAddReadyFile(readyFiles, entry)
{
    if (entry?.status !== 'Ready to import' || !entry.file) return;
    let bucket = readyFiles.get(entry.file);
    if (!bucket)
    {
        bucket = new Set();
        readyFiles.set(entry.file, bucket);
    }
    bucket.add(entry);
}

function gedcomImplicitPortraitOwner(reference)
{
    if (!reference?.myHeritage || reference.links.length !== 1) return '';
    const [link] = reference.links;
    if (gedcomPhotoField(link, '_PRIM_CUTOUT').toUpperCase() !== 'Y'
        || gedcomPhotoField(link, '_PERSONALPHOTO').toUpperCase() !== 'Y'
        || ['_CUTOUT', '_PARENTRIN', '_PARENTPHOTO', '_POSITION'].some(field => gedcomPhotoField(link, field))) return '';
    return gedcomDirectPhotoPerson(link);
}

function gedcomPortraitPixelError(portrait, region)
{
    const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
    let pixelError = 0, edgeError = 0, detail = 0, count = 0, edgeCount = 0;
    for (let index = 0; index < portrait.length; index += 4)
    {
        if (portrait[index + 3] !== 255 || region[index + 3] !== 255) return Infinity;
        const x = (index >> 2) % size;
        for (let channel = 0; channel < 3; channel++)
        {
            const offset = index + channel;
            pixelError += (portrait[offset] - region[offset]) ** 2;
            if (x > 0)
            {
                const edge = portrait[offset] - portrait[offset - 4];
                const candidateEdge = region[offset] - region[offset - 4];
                detail += edge ** 2;
                edgeError += (edge - candidateEdge) ** 2;
                edgeCount++;
            }
            if (index >= size * 4)
            {
                const edge = portrait[offset] - portrait[offset - size * 4];
                const candidateEdge = region[offset] - region[offset - size * 4];
                detail += edge ** 2;
                edgeError += (edge - candidateEdge) ** 2;
                edgeCount++;
            }
            count++;
        }
    }
    return edgeCount && detail / edgeCount >= GEDCOM_IMPLICIT_DETAIL_MIN
        ? Math.sqrt(pixelError / count + edgeError / edgeCount)
        : Infinity;
}

async function gedcomReadPortraitPixels(entry, rectangle, current, sharedCanvas = null)
{
    const { width, height } = entry.photo;
    const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
    if (typeof createImageBitmap !== 'function' || width * height > GEDCOM_IMPLICIT_MAX_PIXELS
        || width < size || height < size || !current()) return null;
    const image = await createImageBitmap(entry.file);
    try
    {
        if (!current() || image.width !== width || image.height !== height) return null;
        const [x, y, w, h] = rectangle || [0, 0, width, height];
        if (w < size || h < size) return null;
        const canvas = sharedCanvas || document.createElement('canvas');
        canvas.width = canvas.height = size;
        try
        {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return null;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(image, x, y, w, h, 0, 0, size, size);
            return ctx.getImageData(0, 0, size, size).data;
        }
        finally
        {
            if (!sharedCanvas) canvas.width = canvas.height = 0;
        }
    }
    finally { image.close(); }
}

const GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE = 0.75;
const GEDCOM_IMPLICIT_RECOVERY_MAX_SCALE = 1.15;
const GEDCOM_IMPLICIT_RECOVERY_OFFSET = 0.125;

function gedcomImplicitPosition(position)
{
    if (!/^\d+\s+\d+\s+\d+\s+\d+$/.test(position)) return null;
    const [left, top, right, bottom] = position.split(/\s+/).map(Number);
    if (![left, top, right, bottom].every(Number.isSafeInteger) || right <= left || bottom <= top) return null;
    return [left, top, right - left, bottom - top];
}

function gedcomPortraitRectangleOverlap(a, b)
{
    const width = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]));
    const height = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    const intersection = width * height;
    return intersection / (a[2] * a[3] + b[2] * b[3] - intersection);
}

// A nearby rectangle can be in a different pixel coordinate space than the
// downloaded original. Only search a finite neighborhood of the source region.
async function gedcomRecoverPortraitRegion(entry, position, pixels, current, canvas)
{
    const recorded = gedcomImplicitPosition(position);
    const { width, height } = entry.photo;
    if (!recorded || !canvas || !current() || width * height > GEDCOM_IMPLICIT_MAX_PIXELS
        || width < GEDCOM_IMPLICIT_SAMPLE_SIZE || height < GEDCOM_IMPLICIT_SAMPLE_SIZE) return null;
    const [left, top, w, h] = recorded;
    // Reject low-information portraits before allocating another decoded image.
    if (!Number.isFinite(gedcomPortraitPixelError(pixels, pixels))) return { error: Infinity };
    if ((left + w * (1 - GEDCOM_IMPLICIT_RECOVERY_OFFSET)) * GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE > width
        || (top + h * (1 - GEDCOM_IMPLICIT_RECOVERY_OFFSET)) * GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE > height)
        return { error: Infinity };
    const image = await createImageBitmap(entry.file);
    try
    {
        if (!current() || image.width !== width || image.height !== height) return null;
        const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.imageSmoothingQuality = 'high';
        const seen = new Set(), scores = [];
        let attempts = 0;
        const score = async (scale, dx, dy) =>
        {
            if (scale < GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE - 1e-8 || scale > GEDCOM_IMPLICIT_RECOVERY_MAX_SCALE + 1e-8
                || Math.abs(dx) > GEDCOM_IMPLICIT_RECOVERY_OFFSET + 1e-8 || Math.abs(dy) > GEDCOM_IMPLICIT_RECOVERY_OFFSET + 1e-8) return;
            const rectangle = [Math.round(scale * (left + dx * w)), Math.round(scale * (top + dy * h)),
                Math.round(scale * w), Math.round(scale * h)];
            const [x, y, rw, rh] = rectangle;
            if (x < 0 || y < 0 || rw < size || rh < size || x + rw > width || y + rh > height) return;
            const key = rectangle.join(',');
            if (seen.has(key)) return;
            seen.add(key);
            if (++attempts % 16 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            if (!current()) return;
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(image, ...rectangle, 0, 0, size, size);
            const error = gedcomPortraitPixelError(pixels, ctx.getImageData(0, 0, size, size).data);
            if (Number.isFinite(error)) scores.push({ error, rectangle, scale, dx, dy });
        };
        // 9 scales × 25 translations. Refine at most three distinct regions,
        // four times (27 probes each): at most 549 draws, one bitmap per search.
        for (let s = 0; s <= 8 && current(); s++)
            for (let x = -2; x <= 2 && current(); x++)
                for (let y = -2; y <= 2 && current(); y++)
                    await score(0.75 + s * 0.05, x / 16, y / 16);
        if (!current()) return null;
        scores.sort((a, b) => a.error - b.error);
        const seeds = [];
        for (const trial of scores)
        {
            if (seeds.every(seed => gedcomPortraitRectangleOverlap(seed.rectangle, trial.rectangle) < 0.75)) seeds.push(trial);
            if (seeds.length === 3) break;
        }
        for (const seed of seeds)
        {
            let best = seed;
            for (let level = 1; level <= 4 && current(); level++)
            {
                const start = scores.length;
                const scaleStep = 0.05 / 2 ** level, shift = best.scale / 16 / 2 ** level;
                for (let s = -1; s <= 1 && current(); s++)
                    for (let x = -1; x <= 1 && current(); x++)
                        for (let y = -1; y <= 1 && current(); y++)
                        {
                            const scale = best.scale + s * scaleStep;
                            await score(scale, (best.rectangle[0] + x * shift * w) / (scale * w) - left / w,
                                (best.rectangle[1] + y * shift * h) / (scale * h) - top / h);
                        }
                for (let i = start; i < scores.length; i++) if (scores[i].error < best.error) best = scores[i];
            }
        }
        if (!current()) return null;
        scores.sort((a, b) => a.error - b.error);
        const best = scores[0];
        if (!best) return { error: Infinity };
        const alternative = scores.find(item => gedcomPortraitRectangleOverlap(item.rectangle, best.rectangle) < 0.75);
        return { ...best, ambiguous: Boolean(alternative && alternative.error < best.error + GEDCOM_IMPLICIT_MARGIN_MIN) };
    }
    finally
    {
        image.close();
        canvas.width = canvas.height = 0;
    }
}

async function gedcomVerifyImplicitPortraits(references, matches, current, { onPhase, onProgress } = {})
{
    if (typeof createImageBitmap !== 'function') return;
    const { rawIdentities: identities, normalizedIdentities } = gedcomBuildPhotoIdentityIndex(references);
    const originals = new Map();
    for (const [key, reference] of references)
    {
        if (!reference.myHeritage) continue;
        if (gedcomIsCutout(reference) || gedcomImplicitPortraitOwner(reference)
            || reference.links.some(link => !gedcomDirectPhotoPerson(link)
                || gedcomPhotoField(link, '_PARENTRIN')
                || (gedcomPhotoField(link, '_PARENTPHOTO') && gedcomPhotoField(link, '_PARENTPHOTO').toUpperCase() !== 'Y'))) continue;
        const ids = new Set(reference.links.map(link => gedcomPhotoField(link, '_PHOTO_RIN')));
        const [rin] = ids;
        const normRin = rin ? gedcomNormalizedMyHeritagePhotoId(rin) : '';
        if (!rin || ids.size !== 1 || identities.get(rin)?.size !== 1
            || (normRin && normalizedIdentities.get(normRin)?.size !== 1)) continue;
        const positions = new Map();
        for (const link of reference.links)
        {
            const owner = gedcomDirectPhotoPerson(link);
            const position = gedcomPhotoField(link, '_POSITION');
            if (positions.has(owner) && positions.get(owner) !== position) positions.set(owner, null);
            else positions.set(owner, position);
        }
        for (const [owner, position] of positions)
        {
            if (!position) continue;
            if (!originals.has(owner)) originals.set(owner, []);
            originals.get(owner).push({ parentKey: key, position, rin });
        }
    }
    const readyFiles = gedcomReadyFilesMap(matches);
    const jobs = [];
    for (const [key, reference] of references)
    {
        const owner = gedcomImplicitPortraitOwner(reference);
        const crop = matches.get(key);
        if (!owner || crop?.status !== 'Ready to import' || !crop.photo || !crop.file
            || readyFiles.get(crop.file)?.size !== 1) continue;
        const cropId = gedcomPhotoField(reference.links[0], '_PHOTO_RIN');
        const normCropId = cropId ? gedcomNormalizedMyHeritagePhotoId(cropId) : '';
        if (!cropId || identities.get(cropId)?.size !== 1
            || (normCropId && normalizedIdentities.get(normCropId)?.size !== 1)) continue;
        const allCandidates = originals.get(owner);
        if (!allCandidates?.length) continue;
        const stagedCandidates = [];
        for (const candidate of allCandidates)
        {
            if (candidate.rin === cropId) continue;
            const original = matches.get(candidate.parentKey);
            const plan = { parentKey: candidate.parentKey, positions: [candidate.position], originalFile: original?.file };
            if (!gedcomImplicitPosition(candidate.position)
                || !gedcomConsolidatedPhoto({ ...plan, positions: [] }, matches, readyFiles)) continue;
            stagedCandidates.push({ ...candidate, original, plan });
        }
        if (!stagedCandidates.length || stagedCandidates.length > GEDCOM_IMPLICIT_MAX_CANDIDATES) continue;
        const signature = gedcomImplicitFileKey(crop.file) + '|' + stagedCandidates
            .map(candidate => `${candidate.parentKey}\0${gedcomImplicitFileKey(candidate.original.file)}\0${candidate.position}`)
            .sort().join('|');
        if (crop.implicitCheckedSignature === signature) continue;
        jobs.push({ key, reference, crop, stagedCandidates, signature });
    }
    if (!jobs.length || !current()) return;
    onPhase?.(t('Verifying portrait matches…'));
    const clock = () => typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now() : Date.now();
    const sharedCanvas = typeof document !== 'undefined' && typeof document.createElement === 'function'
        ? document.createElement('canvas') : null;
    const sampleCache = new Map();
    let sampleCount = 0;
    const readSample = async (entry, rectangle) =>
    {
        const rectKey = rectangle ? rectangle.join(',') : 'full';
        let byRect = sampleCache.get(entry.file);
        if (byRect?.has(rectKey)) return byRect.get(rectKey);
        const pixels = await gedcomReadPortraitPixels(entry, rectangle, current, sharedCanvas);
        if (!pixels) return null;
        if (sampleCount >= 512)
        {
            sampleCache.clear();
            sampleCount = 0;
        }
        byRect = sampleCache.get(entry.file);
        if (!byRect)
        {
            byRect = new Map();
            sampleCache.set(entry.file, byRect);
        }
        byRect.set(rectKey, pixels);
        sampleCount++;
        return pixels;
    };
    let lastYield = clock();
    try
    {
        for (let index = 0; index < jobs.length; index++)
        {
            if (!current()) return;
            if (index > 0 && (index % 8 === 0 || clock() - lastYield >= 12))
            {
                await new Promise(resolve => setTimeout(resolve, 0));
                lastYield = clock();
                if (!current()) return;
            }
            const { key, reference, crop, stagedCandidates, signature } = jobs[index];
            const aspectMatches = [];
            for (const candidate of stagedCandidates)
            {
                const [left, top, right, bottom] = candidate.position.split(/\s+/).map(Number);
                const width = right - left, height = bottom - top;
                const aspectDelta = Math.abs(Math.log((width / height) / (crop.photo.width / crop.photo.height)));
                aspectMatches.push({ candidate, left, top, width, height, compatible: aspectDelta <= GEDCOM_IMPLICIT_ASPECT_TOLERANCE });
            }
            if (!aspectMatches.some(item => item.compatible))
            {
                crop.implicitCheckedSignature = signature;
                continue;
            }
            try
            {
                const pixels = await readSample(crop, null);
                if (!current()) return;
                if (!pixels)
                {
                    crop.implicitCheckedSignature = signature;
                    continue;
                }
                const scores = [];
                let incomplete = false;
                for (const item of aspectMatches)
                {
                    if (!current()) return;
                    if (!item.compatible)
                    {
                        scores.push({ plan: item.candidate.plan, error: Infinity });
                        continue;
                    }
                    const { original, plan, position } = item.candidate;
                    let error = Infinity;
                    if (gedcomPhotoFaceRegion(position, original.photo))
                    {
                        const region = await readSample(original, [item.left, item.top, item.width, item.height]);
                        if (!current()) return;
                        if (!region)
                        {
                            incomplete = true;
                            break;
                        }
                        error = gedcomPortraitPixelError(pixels, region);
                    }
                    if (error <= GEDCOM_IMPLICIT_ERROR_MAX)
                    {
                        scores.push({ plan, error });
                        continue;
                    }
                    const recovered = await gedcomRecoverPortraitRegion(original, position, pixels, current, sharedCanvas);
                    if (!current()) return;
                    if (!recovered)
                    {
                        incomplete = true;
                        break;
                    }
                    if (recovered.rectangle)
                    {
                        const [x, y, w, h] = recovered.rectangle;
                        const recoveredPosition = [x, y, x + w, y + h].join(' ');
                        scores.push({ plan: { ...plan, recoveredPosition }, error: recovered.error, ambiguous: recovered.ambiguous });
                    }
                    else scores.push({ plan, error: Infinity });
                }
                if (!current()) return;
                scores.sort((a, b) => a.error - b.error);
                // JPEG re-encoding can change chroma at edges even on an exact crop.
                if (!incomplete && scores.length === stagedCandidates.length && !scores[0].ambiguous && scores[0].error <= GEDCOM_IMPLICIT_ERROR_MAX
                    && (scores[1]?.error ?? Infinity) >= scores[0].error + GEDCOM_IMPLICIT_MARGIN_MIN)
                {
                    readyFiles.get(crop.file)?.delete(crop);
                    matches.set(key, { ...reference, found: crop.found, extension: crop.extension,
                        status: 'Consolidated portrait crop', verifiedPortrait: scores[0].plan,
                        fallback: { found: crop.found, file: crop.file, photo: crop.photo, extension: crop.extension } });
                    onProgress?.();
                }
                else
                    crop.implicitCheckedSignature = signature;
            }
            catch
            {
                // Decoding or comparison failure leaves the staged portrait available.
            }
        }
    }
    finally
    {
        sampleCache.clear();
        if (sharedCanvas) sharedCanvas.width = sharedCanvas.height = 0;
    }
}

function gedcomPhotoReferenceOrder(references)
{
    // Originals and unrelated attachments precede cutouts, including fallbacks.
    const entries = [...references];
    const isPortraitCutout = reference => gedcomIsCutout(reference) || Boolean(gedcomImplicitPortraitOwner(reference));
    return [...entries.filter(([, reference]) => !isPortraitCutout(reference)),
        ...entries.filter(([, reference]) => isPortraitCutout(reference))];
}

const GEDCOM_ATTACHMENT_LIMIT = 500;
const GEDCOM_ATTACHMENT_BYTES = 200 * 1024 * 1024;
const GEDCOM_ATTACHMENT_TOTAL_LIMIT = 'Attachments exceed 200 MiB in total. Remove some files or import without them.';
const GEDCOM_ATTACHMENT_COUNT_LIMIT = 'Attachments exceed the 500-file limit. Remove some files or import without them.';
const GEDCOM_ATTACHMENT_FILE_LIMIT = 'This attachment exceeds 20 MiB. Use a smaller file or import without it.';

function gedcomAttachmentUsage(matches)
{
    const files = new Set([...matches.values()].flatMap(item =>
        item.status === 'Ready to import' && item.file ? [item.file]
            : item.verifiedPortrait && item.fallback?.file ? [item.fallback.file] : []));
    return { files, count: files.size, bytes: [...files].reduce((total, file) => total + file.size, 0) };
}

async function matchGedcomAttachments(references, folderFiles, current, reserved = new Map(), options = {})
{
    const normalize = value => value.normalize('NFC').toLowerCase();
    const paths = new Map();
    const names = new Map();
    const index = (map, key, file) =>
    {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(file);
    };
    for (const file of folderFiles)
    {
        const path = gedcomLocalAttachmentPath(file.webkitRelativePath || '');
        if (!path.includes('/')) continue;
        index(paths, normalize(path.slice(path.indexOf('/') + 1)), file);
        index(names, normalize(file.name), file);
    }
    const matches = new Map();
    const readyFiles = new Map();
    const loaded = new Map();
    let { files, bytes, count: importedCount } = gedcomAttachmentUsage(reserved);
    const consolidations = gedcomPhotoConsolidations(references);
    for (const [key, reference] of gedcomPhotoReferenceOrder(references))
    {
        if (!current()) break;
        const path = normalize(reference.path);
        const basename = path.split('/').at(-1);
        const byName = names.get(basename) || [];
        const suffix = byName.filter(file => normalize(file.webkitRelativePath).endsWith('/' + path));
        const candidates = paths.get(path) || (suffix.length ? suffix : byName);
        const file = candidates.length === 1 ? candidates[0] : null;
        const extension = /\.([a-z0-9]{1,12})$/i.exec(reference.value)?.[1];
        const entry = { ...reference, extension, found: Boolean(file), file };
        matches.set(key, entry);
        if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
        {
            entry.status = 'Consolidated portrait crop';
            continue;
        }
        if (!path) entry.status = 'Unsafe file path';
        else if (!candidates.length) entry.status = 'File not found';
        else if (!file) entry.status = 'More than one file matches';
        else if (loaded.has(file)) Object.assign(entry, loaded.get(file));
        else
        {
            const format = archiveDocumentExtension(file.name);
            try
            {
                if (!archiveImageExtensions.has(format) && !archiveDocumentExtensions.has(format))
                    entry.status = 'Unsupported file type';
                else if (!file.size) entry.status = 'File could not be read';
                else if (file.size > (archiveImageExtensions.has(format) ? PHOTO_UPLOAD_MAX_BYTES : archiveDocumentMaxBytes))
                    entry.status = GEDCOM_ATTACHMENT_FILE_LIMIT;
                else if (!files.has(file) && importedCount >= GEDCOM_ATTACHMENT_LIMIT)
                    entry.status = GEDCOM_ATTACHMENT_COUNT_LIMIT;
                else if (!files.has(file) && bytes + file.size > GEDCOM_ATTACHMENT_BYTES)
                    entry.status = GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                else
                {
                    if (archiveImageExtensions.has(format))
                    {
                        const mimeType = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[format];
                        entry.photo = await createPhotoUploadDraft(file.slice(0, file.size, mimeType));
                        entry.photo.filename = file.name;
                    }
                    else
                    {
                        const buffer = await file.arrayBuffer();
                        if (!current()) break;
                        const blob = new Blob([buffer], { type: file.type });
                        await archiveValidateDocument(format, buffer);
                        entry.blob = blob;
                    }
                    if (!current()) break;
                    entry.status = 'Ready to import';
                    if (!files.has(file))
                    {
                        files.add(file);
                        bytes += file.size;
                        importedCount++;
                    }
                }
            }
            catch { entry.status = 'File could not be read'; }
            loaded.set(file, { status: entry.status, photo: entry.photo, blob: entry.blob });
        }
        gedcomAddReadyFile(readyFiles, entry);
    }
    await gedcomVerifyImplicitPortraits(references, matches, current, { onPhase: options?.onPhase });
    return matches;
}

function gedcomPhotoDownloadSummary(references, matches)
{
    let ready = 0;
    let consolidated = 0;
    let failed = 0;
    for (const key of references.keys())
    {
        const entry = matches?.get(key);
        if (!entry) continue;
        if (entry.status === 'Ready to import') ready++;
        else if (entry.status === 'Consolidated portrait crop') consolidated++;
        else failed++;
    }
    const processed = ready + consolidated + failed;
    const total = references.size;
    return { processed, total, ready, consolidated, failed, remaining: Math.max(0, total - processed) };
}

function gedcomAwaitWithAbort(promise, signal)
{
    promise.catch(() => {});
    if (signal.aborted) return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    return new Promise((resolve, reject) =>
    {
        let settled = false;
        const onAbort = () =>
        {
            if (settled) return;
            settled = true;
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            value =>
            {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                resolve(value);
            },
            error =>
            {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                reject(error);
            }
        );
    });
}

async function downloadGedcomPhotos(references, localMatches, signal, onProgress, existingMatches = new Map(), options = {})
{
    const matches = new Map();
    const readyFiles = new Map();
    const orderedReferences = gedcomPhotoReferenceOrder(references);
    let { files, bytes, count } = gedcomAttachmentUsage(localMatches);
    for (const [key, reference] of orderedReferences)
    {
        const prior = existingMatches?.get(key);
        // Retain and reserve fallback bytes as well as ready assets. Recheck a
        // previously verified crop against the current staged candidate set.
        const staged = prior?.status === 'Ready to import' ? prior : prior?.verifiedPortrait ? prior.fallback : null;
        if (!staged?.file || !staged.photo) continue;
        if (!files.has(staged.file) && (count >= GEDCOM_ATTACHMENT_LIMIT || bytes + staged.file.size > GEDCOM_ATTACHMENT_BYTES)) continue;
        const retained = { ...reference, found: Boolean(staged.found), file: staged.file, photo: staged.photo,
            extension: staged.extension, status: 'Ready to import',
            implicitCheckedSignature: prior.implicitCheckedSignature };
        matches.set(key, retained);
        gedcomAddReadyFile(readyFiles, retained);
        if (!files.has(staged.file))
        {
            files.add(staged.file);
            bytes += staged.file.size;
            count++;
        }
    }
    const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const consolidations = gedcomPhotoConsolidations(references);
    const reportProgress = () => onProgress(gedcomPhotoDownloadSummary(references, matches));
    for (const [key, reference] of orderedReferences)
    {
        if (signal.aborted) break;
        const retained = matches.get(key);
        if (retained)
        {
            if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
            {
                const retainedFile = retained.file;
                readyFiles.get(retainedFile)?.delete(retained);
                matches.set(key, { ...reference, found: false, status: 'Consolidated portrait crop' });
                if (retainedFile && ![...matches.values(), ...localMatches.values()]
                    .some(item => item.status === 'Ready to import' && item.file === retainedFile))
                {
                    count = Math.max(0, count - 1);
                    bytes = Math.max(0, bytes - retainedFile.size);
                    files.delete(retainedFile);
                }
                reportProgress();
            }
            continue;
        }
        if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
        {
            matches.set(key, { ...reference, found: false, status: 'Consolidated portrait crop' });
            reportProgress();
            continue;
        }
        const entry = { ...reference, found: false, status: 'Linked photo could not be downloaded' };
        let committed = false;
        try
        {
            const maxBytes = Math.min(PHOTO_UPLOAD_MAX_BYTES, GEDCOM_ATTACHMENT_BYTES - bytes);
            if (count >= GEDCOM_ATTACHMENT_LIMIT || maxBytes <= 0)
            {
                entry.status = count >= GEDCOM_ATTACHMENT_LIMIT ? GEDCOM_ATTACHMENT_COUNT_LIMIT : GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                matches.set(key, entry);
                committed = true;
                continue;
            }
            const response = await fetch(key, { mode: 'cors', credentials: 'omit', redirect: 'error',
                referrerPolicy: 'no-referrer', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
            if (signal.aborted) break;
            if (!response.ok || !response.body)
            {
                matches.set(key, entry);
                committed = true;
                continue;
            }
            entry.found = true;
            const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
            const extension = extensions[type];
            const reader = response.body.getReader();
            const cancelReader = () => { reader.cancel().catch(() => {}); };
            signal.addEventListener('abort', cancelReader, { once: true });
            try
            {
                if (!Object.hasOwn(extensions, type))
                {
                    entry.status = 'Unsupported file type';
                    matches.set(key, entry);
                    committed = true;
                    continue;
                }
                const chunks = [];
                let size = 0;
                while (true)
                {
                    if (signal.aborted) break;
                    const { done, value } = await reader.read();
                    if (done || signal.aborted) break;
                    size += value.byteLength;
                    if (size > maxBytes) break;
                    chunks.push(value);
                }
                if (signal.aborted) break;
                if (size > maxBytes)
                {
                    entry.status = maxBytes === PHOTO_UPLOAD_MAX_BYTES
                        ? GEDCOM_ATTACHMENT_FILE_LIMIT : GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                    matches.set(key, entry);
                    committed = true;
                    continue;
                }
                const basename = new URL(key).pathname.split('/').at(-1);
                const safeName = basename?.replace(/[^a-z0-9._-]/gi, '').slice(-120) || 'Photo-' + (matches.size + 1);
                const filename = safeName.toLowerCase().endsWith('.' + extension) ? safeName : safeName + '.' + extension;
                const file = new File(chunks, filename, { type });
                const photo = await gedcomAwaitWithAbort(createPhotoUploadDraft(file), signal);
                if (signal.aborted) break;
                entry.photo = photo;
                entry.file = file;
                entry.extension = extension;
                entry.status = 'Ready to import';
                gedcomAddReadyFile(readyFiles, entry);
                files.add(file);
                bytes += file.size;
                count++;
                matches.set(key, entry);
                committed = true;
            }
            finally
            {
                signal.removeEventListener('abort', cancelReader);
                await reader.cancel().catch(() => {});
            }
        }
        catch
        {
            if (!signal.aborted)
            {
                matches.set(key, entry);
                committed = true;
            }
        }
        finally
        {
            if (!signal.aborted)
            {
                if (!committed) matches.set(key, entry);
                reportProgress();
            }
        }
    }
    if (!signal.aborted)
    {
        await gedcomVerifyImplicitPortraits(references, matches, () => !signal.aborted,
            { onPhase: options?.onPhase, onProgress: reportProgress });
        if (!signal.aborted) reportProgress();
    }
    return matches;
}

// Imported HTML is never inserted into a document or passed to Quill's HTML
// clipboard. Only text and a small allowlist of canonical Delta attributes
// are emitted. Decode entities after tokenization, never as executable markup.
function gedcomPlainContent(body)
{
    return { body, ops: null, simplified: false, unsafe: false };
}

function gedcomDecodeHtmlEntities(value, onUnknown)
{
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
        ensp: '\u2002', emsp: '\u2003', ndash: '–', mdash: '—', hellip: '…',
        lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
        bull: '•', copy: '©', reg: '®', trade: '™', euro: '€' };
    let decoder;
    return value.replace(/&(#(?:x[0-9a-f]+|\d+)|[a-z][a-z0-9]*);/gi, (entity, name) =>
    {
        if (name[0] === '#')
        {
            const hex = name[1]?.toLowerCase() === 'x';
            const code = parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
            if (code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
                && !(code < 32 && ![9, 10, 13].includes(code))) return String.fromCodePoint(code);
            onUnknown();
            return '\ufffd';
        }
        if (Object.hasOwn(named, name)) return named[name];
        // Decode only this isolated, syntactically checked entity, not HTML.
        if (typeof document !== 'undefined' && typeof document.createElement === 'function')
        {
            decoder ||= document.createElement('textarea');
            decoder.innerHTML = entity;
            if (decoder.value !== entity) return decoder.value;
        }
        onUnknown();
        return entity;
    });
}

function gedcomSafeHtmlLink(value)
{
    if (!value || /[\s\u0000-\u001f\u007f]/.test(value)) return '';
    try
    {
        const url = new URL(value);
        return ['https:', 'http:', 'mailto:'].includes(url.protocol) && !url.username && !url.password ? value : '';
    }
    catch { return ''; }
}

// Some MyHeritage source excerpts encode an entire HTML fragment more than
// once, e.g. &amp;lt;br&amp;gt;. Recognize clear escaped formatting only in
// evidence fields. Keep unknown placeholders encoded until the text decoder
// runs, so they remain literal text rather than becoming discarded tags.
// Never send the restored markup to a DOM or execute it.
function gedcomUnwrapEvidenceMarkup(value)
{
    if (!/&(?:amp;){0,3}lt;/i.test(value)) return value;
    const normalized = value.replace(/&(?:amp;){1,3}(?=(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&');
    const breaks = /&lt;(?:br|hr)\s*\/?\s*&gt;/i;
    // Avoid scanning a potentially large excerpt once per unmatched start tag.
    // A matching closing tag is sufficient to identify an escaped fragment.
    const openTags = /&lt;(p|div|span|b|strong|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)(?=[\s&])/gi;
    const closeTags = new Set([...normalized.matchAll(/&lt;\/([a-z][a-z0-9]*)\s*&gt;/gi)].map(match => match[1].toLowerCase()));
    if (!breaks.test(normalized) && ![...normalized.matchAll(openTags)].some(match => closeTags.has(match[1].toLowerCase())))
        return value;
    const tags = /&lt;(\/?(?:p|div|span|b|strong|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font|html|body|tbody|thead|tfoot|br|hr|img|script|style|iframe|object|embed|svg|math|link|meta|video|audio|input|form|template|head|noscript|source|wbr|area|base|col|param)(?=[\s/&])(?:(?!&lt;|&gt;)[^<>]){0,8192})&gt;/gi;
    return normalized.replace(tags, (_, tag) => '<' + tag
        .replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&apos;|&#39;|&#x27;/gi, "'") + '>');
}

function gedcomRichContent(value, checkDeadline = () => {})
{
    // Treat comparisons, unknown angle-bracket placeholders and unmatched
    // inline examples as literal plain text, not as a markup document.
    const opening = /<(p|div|span|strong|b|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)(?=[\s>])/i;
    const closing = /<\/(?:p|div|span|strong|b|i|em|u|s|strike|del|a|ul|ol|li|blockquote|h[1-6]|table|tr|td|th|pre|font)\s*>/i;
    const blockStart = /^\s*<(?:p|div|ul|ol|li|blockquote|h[1-6]|table|pre|html|body)(?=[\s>])/i;
    const special = /<(?:br|hr|img|script|style|iframe|object|embed|svg|math|link|meta|video|audio|input|form|template)(?=[\s/>])/i;
    if (!(opening.test(value) && closing.test(value)) && !blockStart.test(value) && !special.test(value))
        return gedcomPlainContent(value);

    const inline = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', u: 'underline',
        s: 'strike', strike: 'strike', del: 'strike' };
    const blocks = new Set(['p', 'div', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'ul', 'ol', 'table', 'tr', 'td', 'th', 'pre']);
    const wrappers = new Set(['span', 'a', 'font', 'html', 'body', 'tbody', 'thead', 'tfoot']);
    const suppressed = new Set(['script', 'style', 'iframe', 'object', 'svg', 'math', 'template',
        'video', 'audio', 'head', 'noscript']);
    const voidTags = new Set(['br', 'hr', 'img', 'embed', 'link', 'meta', 'input', 'source', 'wbr', 'area', 'base', 'col', 'param']);
    const stack = [], lines = [];
    let current = [], pendingSpace = false, simplified = false, unsafe = false, ignored = null;
    const mark = () => { simplified = true; };
    const markUnsafe = () => { unsafe = true; };
    const attrsEqual = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
    const append = (insert, attributes = {}) =>
    {
        if (!insert) return;
        const last = current.at(-1);
        if (last && attrsEqual(last.attributes, attributes)) last.insert += insert;
        else current.push(Object.keys(attributes).length ? { insert, attributes } : { insert });
    };
    const lineAttributes = () =>
    {
        const result = {};
        const list = stack.filter(frame => ['ul', 'ol'].includes(frame.tag));
        if (stack.some(frame => frame.tag === 'li') && list.length)
        {
            result.list = list.at(-1).tag === 'ol' ? 'ordered' : 'bullet';
            if (list.length > 1) result.indent = Math.min(8, list.length - 1);
            if (list.length > 9) mark();
        }
        else if (stack.some(frame => frame.tag === 'blockquote')) result.blockquote = true;
        else
        {
            const heading = stack.findLast(frame => /^h[1-6]$/.test(frame.tag));
            if (heading) result.header = heading.tag === 'h1' || heading.tag === 'h2' ? 2 : 3;
        }
        return result;
    };
    const flush = (force = false) =>
    {
        if (current.length || force) lines.push({ ops: current, attributes: lineAttributes() });
        current = [];
        pendingSpace = false;
    };
    const text = raw =>
    {
        if (!raw || ignored) return;
        if (/<\/?(?:p|div|span|strong|b|i|em|u|a|li|ul|ol|br|script|style|iframe|img)(?=[\s/>])/i.test(raw)) mark();
        const decoded = gedcomDecodeHtmlEntities(raw, mark).replace(/\u00a0/g, ' ');
        const attributes = Object.assign({}, ...stack.map(frame => frame.attributes));
        if (stack.some(frame => frame.tag === 'pre'))
        {
            const parts = decoded.replace(/\r\n?/g, '\n').split('\n');
            for (const [index, part] of parts.entries())
            {
                if (index) flush(true);
                append(part, attributes);
            }
            return;
        }
        const collapsed = decoded.replace(/[ \t\r\n\f]+/g, ' ');
        const trimmed = collapsed.trim();
        if (trimmed)
        {
            if (current.length && (pendingSpace || collapsed.startsWith(' '))) append(' ', attributes);
            append(trimmed, attributes);
            pendingSpace = collapsed.endsWith(' ');
        }
        else if (collapsed && current.length) pendingSpace = true;
    };
    const readAttributes = raw =>
    {
        const attributes = new Map();
        for (const match of raw.matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g))
            attributes.set(match[1].toLowerCase(), gedcomDecodeHtmlEntities(match[2] ?? match[3] ?? match[4] ?? '', mark));
        return attributes;
    };
    // The tokenizer is quote-aware; tag payloads are never evaluated.
    const tokens = /<!--[\s\S]*?(?:-->|$)|<!DOCTYPE[^>]*>|<\/?[a-z][\w:-]*(?=[\s/>])(?:"[^"]*"|'[^']*'|[^"'<>])*?>/gi;
    let offset = 0;
    for (const match of value.matchAll(tokens))
    {
        checkDeadline();
        text(value.slice(offset, match.index));
        offset = match.index + match[0].length;
        const raw = match[0];
        if (raw.startsWith('<!')) continue;
        const tagMatch = /^<(\/?)([a-z][\w:-]*)/i.exec(raw);
        const closing = Boolean(tagMatch[1]);
        const tag = tagMatch[2].toLowerCase();
        const rawAttributes = closing ? new Map() : readAttributes(raw.slice(tagMatch[0].length, -1));
        // Presentation metadata is routine; active attributes and external
        // resources are distinct from unsupported document formatting.
        if (!closing && (['script', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'video', 'audio', 'img', 'link', 'input', 'form', 'source', 'base'].includes(tag)
            || [...rawAttributes].some(([name, value]) =>
                /^on/i.test(name) || ['src', 'srcset', 'srcdoc', 'action', 'formaction', 'background', 'xlink:href'].includes(name)
                || name === 'style' && /(?:url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding)/i.test(value))))
            markUnsafe();
        if (ignored)
        {
            if (tag === ignored.tag)
            {
                if (closing && --ignored.depth === 0) ignored = null;
                else if (!closing && !/\/>$/.test(raw)) ignored.depth++;
            }
            continue;
        }
        if (suppressed.has(tag))
        {
            if (!['style', 'head'].includes(tag) && !unsafe) mark();
            if (!closing && !/\/>$/.test(raw)) ignored = { tag, depth: 1 };
            continue;
        }
        if (tag === 'br' || tag === 'hr')
        {
            if (tag === 'hr') mark();
            if (!closing) flush(true);
            continue;
        }
        if (voidTags.has(tag)) continue;
        if (closing)
        {
            const index = stack.findLastIndex(frame => frame.tag === tag);
            if (index < 0) { mark(); continue; }
            if (index !== stack.length - 1) mark();
            if (blocks.has(tag)) flush();
            stack.length = index;
            continue;
        }
        if (blocks.has(tag)) flush();
        if (stack.length >= 64) { mark(); continue; }
        if (!blocks.has(tag) && !wrappers.has(tag) && !Object.hasOwn(inline, tag)) mark();
        if (['table', 'tr', 'td', 'th', 'pre', 'h1', 'h4', 'h5', 'h6'].includes(tag)) mark();
        const attributes = {};
        if (Object.hasOwn(inline, tag)) attributes[inline[tag]] = true;
        for (const [name, attr] of rawAttributes)
        {
            if (name === 'href' && tag === 'a')
            {
                const link = gedcomSafeHtmlLink(attr.trim());
                if (link) attributes.link = link;
                else if (/^(?:javascript|vbscript|data|file|blob):/i.test(attr.replace(/[\s\u0000-\u001f\u007f]/g, '')))
                    markUnsafe();
                else mark();
            }
            else if (name === 'style')
            {
                for (const declaration of attr.split(';'))
                {
                    const colon = declaration.indexOf(':');
                    if (colon < 0) continue;
                    const key = declaration.slice(0, colon).trim().toLowerCase();
                    const val = declaration.slice(colon + 1).trim().toLowerCase();
                    if (key === 'font-weight' && /^(?:bold|[6-9]00)$/.test(val)) attributes.bold = true;
                    else if (key === 'font-style' && /^(?:italic|oblique)$/.test(val)) attributes.italic = true;
                    else if (key === 'text-decoration' || key === 'text-decoration-line')
                    {
                        if (/\bunderline\b/.test(val)) attributes.underline = true;
                        if (/\bline-through\b/.test(val)) attributes.strike = true;
                    }
                }
            }
            // Fonts, alignment, colors, classes, IDs and website metadata
            // are discarded routinely, not reported as research-data loss.
        }
        if (tag === 'a' && !rawAttributes.has('href')) mark();
        if (!/\/>$/.test(raw)) stack.push({ tag, attributes });
    }
    text(value.slice(offset));
    if (stack.length || ignored && !unsafe) mark();
    flush();
    const first = lines.findIndex(line => line.ops.length);
    while (lines.length && !lines.at(-1).ops.length) lines.pop();
    const ops = (first < 0 ? [] : lines.slice(first)).flatMap(line => [...line.ops, Object.keys(line.attributes).length
        ? { insert: '\n', attributes: line.attributes } : { insert: '\n' }]);
    const body = ops.map(op => op.insert).join('').slice(0, -1);
    return { body, ops: ops.some(op => op.attributes) ? ops : null, simplified, unsafe };
}

// Plain-only evidence fields cannot store link attributes. Preserve a
// link destination alongside its label when the two are not identical.
function gedcomPlainEvidence(content)
{
    if (!content.ops) return content.body;
    let body = '', link = '', label = '';
    const finishLink = () =>
    {
        if (link && label.trim() !== link) body += ' (' + link + ')';
        link = '';
        label = '';
    };
    for (const operation of content.ops)
    {
        const nextLink = operation.attributes?.link || '';
        if (nextLink !== link) { finishLink(); link = nextLink; }
        body += operation.insert;
        if (link) label += operation.insert;
    }
    finishLink();
    return body.slice(0, -1);
}

// Compose event/citation labels and formatted excerpts without losing the
// final newline carrying Quill's list or heading attribute.
function gedcomJoinContent(parts)
{
    const values = parts.map(part => typeof part === 'string' ? gedcomPlainContent(part) : part)
        .filter(part => part.body.trim());
    const body = values.map(part => part.body).join('\n\n');
    const ops = values.some(part => part.ops) ? values.flatMap((part, index) => [
        ...(part.ops || [{ insert: part.body + '\n' }]),
        ...(index < values.length - 1 ? [{ insert: '\n' }] : [])
    ]) : null;
    return { body, ops, simplified: values.some(part => part.simplified), unsafe: values.some(part => part.unsafe) };
}

// A citation URL is optional. Accept only one unambiguous, explicit HTTP(S)
// destination. Preserve all readable locator text separately, even if it
// contains several URLs or cannot safely be made into a link.
function gedcomInspectCitationUrls(contents)
{
    const candidates = new Set();
    let ambiguous = false;
    let hasUrlEvidence = false;
    const add = value =>
    {
        if (!/^https?:\/\//i.test(value))
        {
            if (/^[a-z][a-z\d+.-]*:/i.test(String(value || '').trim()))
            {
                hasUrlEvidence = true;
                ambiguous = true;
            }
            return;
        }
        hasUrlEvidence = true;
        if (!gedcomSafeHtmlLink(value)) { ambiguous = true; return; }
        try
        {
            const url = new URL(value);
            if (!url.hostname || url.username || url.password) { ambiguous = true; return; }
            candidates.add(value);
        }
        catch { ambiguous = true; }
    };
    for (const content of contents)
    {
        for (const op of content.ops || [])
            if (op.attributes?.link) add(op.attributes.link);
        if (/(?:^|[\s("'\[<])(?:javascript|data|vbscript|ftp|file):[^\s<>"']+/i.test(content.body))
        {
            hasUrlEvidence = true;
            ambiguous = true;
        }
        for (const match of content.body.matchAll(/https?:\/\/[^\s<>"']+/gi))
        {
            hasUrlEvidence = true;
            // Reject substrings inside another URI, token or identifier.
            // An explicit URL must start at a text boundary.
            if (match.index && !/[\s("'\[<]/.test(content.body[match.index - 1]))
            {
                ambiguous = true;
                continue;
            }
            let value = match[0];
            // A URL enclosed in parentheses is a common evidence locator.
            // Do not guess at punctuation or silently truncate URL paths.
            if (content.body[match.index - 1] === '(' && value.endsWith(')')) value = value.slice(0, -1);
            if (/[.,;:!?)]$/.test(value) && content.body.trim() !== value && !candidates.has(value))
                ambiguous = true;
            else add(value);
        }
    }
    return {
        url: !ambiguous && candidates.size === 1 ? candidates.values().next().value : '',
        hasUrlEvidence,
        ambiguous
    };
}

function gedcomCitationUrl(contents)
{
    return gedcomInspectCitationUrls(contents).url;
}

function gedcomWholeNoteUrl(text)
{
    const trimmed = String(text || '').trim();
    if (!trimmed || /[\s\u0000-\u001f\u007f<>"']/.test(trimmed) || !/^https?:\/\//i.test(trimmed)
        || !gedcomSafeHtmlLink(trimmed)) return null;
    try
    {
        const url = new URL(trimmed);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
        if (!url.hostname || !url.hostname.includes('.') || /^\.|\.$|\.\./.test(url.hostname)) return null;
        return { url: trimmed, title: url.hostname.replace(/^www\./i, '') || url.hostname };
    }
    catch { return null; }
}

// Compare the original evidence structure, independent of line numbers and
// CONT/CONC wrapping. Keeping even unsupported fields in the identity avoids
// collapsing two citations whose surviving readable text happens to agree.
function gedcomCitationIdentity(node, checkDeadline)
{
    checkDeadline();
    const parts = [node.value];
    const children = [];
    for (const child of node.children)
    {
        checkDeadline();
        if (['CONT', 'CONC'].includes(child.tag))
            parts.push(child.tag === 'CONT' ? '\n' : '', child.value);
        else children.push(gedcomCitationIdentity(child, checkDeadline));
    }
    return [node.tag, parts.join('').trim(), children];
}

// Exact normalized hierarchy and compatible coordinate evidence only. Do not
// merge by nearby coordinates, settlement name alone, or translated aliases.
// Retain every original spelling as an alias and the original fact text.
function gedcomFullPlaceKey(name)
{
    // Compare the whole authored hierarchy, not a locality-only query.
    // Preserve significant punctuation, type markers and component order.
    return String(name || '').normalize('NFC').toLowerCase().trim()
        .replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',')
        .replace(/(\p{L}{4,})\.$/u, '$1');
}

function consolidateGedcomPlaces(places, conflicts, people, families, notes, checkDeadline, reportConflict = () => {})
{
    const remap = new Map(), groups = new Map();
    const pointKey = point => point ? JSON.stringify([point.lat, point.lng]) : '';
    const merge = (previous, place) =>
    {
        remap.set(place.id, previous.id);
        if (!previous.coordinates && place.coordinates) previous.coordinates = { ...place.coordinates };
        for (const name of [place.name, ...place.alternativeNames])
            if (name !== previous.name && !previous.alternativeNames.some(alias =>
                normalizePlaceLookupText(alias) === normalizePlaceLookupText(name)))
                previous.alternativeNames.push(name);
    };
    for (const place of places)
    {
        checkDeadline();
        const key = gedcomFullPlaceKey(place.name);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(place);
    }
    const exact = [];
    for (const group of groups.values())
    {
        checkDeadline();
        const points = new Set(group.filter(place => place.coordinates).map(place => pointKey(place.coordinates)));
        if (points.size > 1)
        {
            // Preserve conflicting originals and exclude both from enrichment.
            for (const place of group)
            {
                conflicts.add(place);
                reportConflict(place);
            }
        }
        if (group.some(place => conflicts.has(place)))
        {
            exact.push(...group);
            // A clean spelling variant must not hide the invalid evidence.
            for (const place of group) conflicts.add(place);
            continue;
        }
        const previous = group[0];
        exact.push(previous);
        for (const place of group.slice(1)) { checkDeadline(); merge(previous, place); }
    }

    // Retain the existing conservative country-alias consolidation, but
    // only after complete-name equivalence has been processed.
    const seen = new Map(), kept = [];
    for (const place of exact)
    {
        checkDeadline();
        const context = placeContext(place);
        const parts = context.parts;
        const eligible = !conflicts.has(place) && !context.ambiguousCountry && context.countryId
            && (parts.length >= 3 || (parts.length === 2 && place.coordinates))
            && !context.countryOnly && placeCountryToken(parts.at(-1)) === context.countryId;
        const key = eligible ? JSON.stringify([parts.slice(0, -1).map(placeContextKey),
            context.countryId, pointKey(place.coordinates)]) : '';
        const previous = key && seen.get(key);
        if (!previous)
        {
            kept.push(place);
            if (key) seen.set(key, place);
            continue;
        }
        merge(previous, place);
    }
    // A full-name merge can precede a country-alias merge; resolve the final
    // retained ID rather than leaving references to intermediate records.
    for (const [id, target] of remap)
    {
        let final = target;
        while (remap.has(final)) final = remap.get(final);
        remap.set(id, final);
    }
    const update = record =>
    {
        if (!record || typeof record !== 'object') return;
        if (remap.has(record.placeId)) record.placeId = remap.get(record.placeId);
        for (const field of ['date', 'fromDate', 'toDate']) if (record[field]) update(record[field]);
    };
    if (remap.size)
    {
        for (const person of people)
        {
            checkDeadline();
            update(person.birth); update(person.death);
            for (const fact of [...person.events, ...person.attributes]) update(fact);
        }
        for (const family of families)
            for (const event of family.events) { checkDeadline(); update(event); }
        for (const note of notes)
        {
            checkDeadline();
            note.linkedPlaceIds = [...new Set(note.linkedPlaceIds.map(id => remap.get(id) || id))];
        }
    }
    return kept;
}

function mapGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return mapGedcomImportWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'gedcomMap', () => mapGedcomImportWithDiagnosticsBody(...args));
}

function mapGedcomImportWithDiagnosticsBody(parsed, project, matches = new Map(), references = gedcomAttachmentReferences(parsed))
{
    const { id: projectId } = project;
    const started = performance.now();
    let visited = 0;
    const checkDeadline = () =>
    {
        if (++visited % 128 === 0 && performance.now() - started > GEDCOM_IMPORT_LIMITS.mappingMilliseconds)
            throw new GedcomImportError('The GEDCOM file took too long to map.', null, 'projects:gedcom.errors.mappingTimeout');
    };
    const warnings = new Map();
    const used = new Set();
    const peopleByXref = new Map();
    const familiesByXref = new Map();
    const places = new Map();
    const media = new Map();
    const eventOwners = new Map();
    const notes = new Map();
    const importedAt = project.createdAt || new Date().toISOString();
    const myHeritage = parsed.exporter === 'MYHERITAGE';
    const importedRelativeDeathIds = new Set();
    const familio = parsed.exporter === 'FAMILIO';
    const conflictingPlaces = new Set();
    const placeSourceLines = new Map();
    const invalidCoordinatePlaces = new Set();
    const sourceDefinitions = new Map();
    const sources = new Map();
    const referencedSources = new Set();
    const sourceLinks = new Map();
    const onlinePhotos = new Set();
    const textCache = new WeakMap();
    const evidenceTextCache = new WeakMap();
    const reportedTextIssues = new WeakMap();
    const reportTextIssue = (node, kind) =>
    {
        const kinds = reportedTextIssues.get(node) || new Set();
        if (kinds.has(kind)) return;
        kinds.add(kind);
        reportedTextIssues.set(node, kinds);
        warn(node.tag, node.line, kind);
    };
    const readRichText = (node, escapedEvidence = false) =>
    {
        const cache = escapedEvidence === true ? evidenceTextCache : textCache;
        if (cache.has(node)) return cache.get(node);
        used.add(node);
        const parts = [node.value.replace(/^@@/, '@')];
        for (const part of node.children)
        {
            checkDeadline();
            if (!['CONT', 'CONC'].includes(part.tag)) continue;
            parts.push(part.tag === 'CONT' ? '\n' : '', part.value);
            used.add(part);
        }
        const value = parts.join('');
        const content = gedcomRichContent(escapedEvidence === true ? gedcomUnwrapEvidenceMarkup(value) : value, checkDeadline);
        if (content.simplified) reportTextIssue(node, 'text-format');
        if (content.unsafe) reportTextIssue(node, 'text-unsafe');
        cache.set(node, content);
        return content;
    };
    const readText = node =>
    {
        const content = readRichText(node);
        return gedcomPlainEvidence(content);
    };
    const readSourceText = node =>
    {
        const content = readRichText(node, true);
        return gedcomPlainEvidence(content);
    };
    const addNote = (key, content, title) =>
    {
        const { body, ops } = typeof content === 'string' ? gedcomPlainContent(content) : content;
        const note = {
            id: projectId + '-note-' + (notes.size + 1), projectId,
            title: title ?? body.trim().split(/\r?\n/, 1)[0].slice(0, 100), body,
            bodyDelta: ops ? { ops } : null, bodyFormat: ops ? 'quill-delta-v1' : '', favorite: false, archived: false, tags: [], checklist: [],
            createdAt: importedAt, updatedAt: importedAt,
            linkedPersonIds: [], linkedEventIds: [], linkedPlaceIds: [], linkedPhotoIds: [],
            linkedArchiveFileIds: [], collectionIds: [], relatedNoteIds: []
        };
        notes.set(key, note);
        return note;
    };
    const noteNormalizationMeta = new Map();
    const importNotes = (owner, personIds, eventId, placeId, factNotes = null) =>
    {
        const imported = new Set();
        for (const link of owner.children.filter(child => child.tag === 'NOTE'))
        {
            checkDeadline();
            if (factNotes?.has(link)) continue;
            if (familio && owner.tag === 'PLAC' && !link.children.length
                && /^https?:\/\/(?:www\.)?familio\.org\/settlements\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i.test(link.value.trim()))
            {
                used.add(link);
                continue;
            }
            const pointer = /^@[^@]+@$/.test(link.value.trim());
            const source = pointer ? parsed.xrefs.get(link.value.trim()) : link;
            if (source?.tag !== 'NOTE') continue;
            used.add(link);
            let note = notes.get(source);
            if (!note)
            {
                const content = readRichText(source);
                if (!content.body.trim()) continue;
                note = addNote(source, content);
                const hasChildren = source.children.some(child => child.tag !== 'CONT' && child.tag !== 'CONC');
                const hasRichMeta = Boolean(content.ops || content.simplified || content.unsafe);
                const urlInfo = (!hasChildren && !hasRichMeta) ? gedcomWholeNoteUrl(content.body) : null;
                noteNormalizationMeta.set(note, { ineligible: hasChildren || hasRichMeta || !urlInfo, urlInfo });
            }
            const meta = noteNormalizationMeta.get(note);
            if (meta && (owner.tag === 'SOUR' || (pointer && link.children.length > 0)))
                meta.ineligible = true;
            for (const id of personIds)
                if (!note.linkedPersonIds.includes(id)) note.linkedPersonIds.push(id);
            if (eventId && !note.linkedEventIds.includes(eventId)) note.linkedEventIds.push(eventId);
            if (placeId && !note.linkedPlaceIds.includes(placeId)) note.linkedPlaceIds.push(placeId);
            imported.add(note);
        }
        return [...imported];
    };
    const take = (node, tag) =>
    {
        const values = node.children.filter(child => child.tag === tag);
        if (values.length > 1) throw new GedcomImportError('A GEDCOM record repeats a field that must be unique.', values[1].line);
        if (values[0]) used.add(values[0]);
        return values[0];
    };
    const read = (node, tag) => take(node, tag)?.value.trim() || '';
    const restrictionFields = node =>
    {
        const value = node ? read(node, 'RESN') : '';
        return value ? { importedRestriction: value } : {};
    };
    const gedcomWarningSample = value =>
    {
        const clean = String(value || '').replace(/\s+/g, ' ').trim();
        if (!clean || /^[a-z][a-z\d+.-]*:\/\//i.test(clean) || /^@[^@]+@$/.test(clean)) return '';
        return clean.length > 48 ? clean.slice(0, 47) + '…' : clean;
    };
    const warn = (tag, line, kind = 'skipped', sample = '') =>
    {
        const key = kind + ':' + tag;
        const entry = warnings.get(key) || { tag, kind, count: 0, lines: [], samples: [] };
        entry.count++;
        if (entry.lines.length < 3) entry.lines.push(line);
        const clean = gedcomWarningSample(sample);
        if (clean && entry.samples.length < 3 && !entry.samples.includes(clean)) entry.samples.push(clean);
        warnings.set(key, entry);
    };
    const resolve = (table, node) =>
    {
        const value = table.get(node.value.trim());
        if (!value) throw new GedcomImportError('A GEDCOM link points to a missing or incompatible record.', node.line);
        used.add(node);
        return value;
    };
    const positiveEvent = node =>
    {
        if (!node) return false;
        const marker = node.value.trim().toUpperCase();
        if (!marker || marker === 'Y') return true;
        used.add(node);
        warn(node.tag, node.line, 'skipped', node.value);
        return false;
    };
    const readCoordinate = (node, directions, validate) =>
    {
        const parsed = /^([NSEW])([0-9]+(?:\.[0-9]+)?)$/i.exec(node?.value.trim() || '');
        if (!parsed || !directions.includes(parsed[1].toUpperCase())) return null;
        const number = Number(parsed[2]) * (/[SW]/i.test(parsed[1]) ? -1 : 1);
        return validate(number) ? number : null;
    };
    const readPlace = node =>
    {
        const placeNode = take(node, 'PLAC');
        const placeText = placeNode ? readText(placeNode).trim() : '';
        if (!placeText) return { placeId: null, placeText };
        if (!places.has(placeText))
            places.set(placeText, { id: projectId + '-place-' + (places.size + 1), projectId,
                name: placeText, alternativeNames: [], coordinates: null, createdAt: importedAt, updatedAt: importedAt });
        const place = places.get(placeText);
        if (!placeSourceLines.has(place)) placeSourceLines.set(place, placeNode.line);
        const embedded = placeEmbeddedCoordinates(placeText);
        const applyPoint = (point, tag, line) =>
        {
            if (conflictingPlaces.has(place)) return;
            if (place.coordinates && (place.coordinates.lat !== point.lat || place.coordinates.lng !== point.lng))
            {
                place.coordinates = null;
                conflictingPlaces.add(place);
                warn(tag, line, 'place-coordinates-conflict', placeText);
            }
            else place.coordinates = point;
        };
        if (embedded?.coordinates) applyPoint(embedded.coordinates, 'PLAC', placeNode.line);
        else if (embedded)
        {
            invalidCoordinatePlaces.add(place);
            warn('PLAC', placeNode.line, 'place-coordinates-invalid', placeText);
        }
        const maps = placeNode.children.filter(child => child.tag === 'MAP');
        for (const map of maps)
        {
            used.add(map);
            const latitudes = map.children.filter(child => child.tag === 'LATI');
            const longitudes = map.children.filter(child => child.tag === 'LONG');
            for (const coordinate of [...latitudes, ...longitudes]) used.add(coordinate);
            const lat = readCoordinate(latitudes[0], 'NS', validLatitude);
            const lng = readCoordinate(longitudes[0], 'EW', validLongitude);
            if (latitudes.length !== 1 || longitudes.length !== 1 || lat === null || lng === null)
            {
                invalidCoordinatePlaces.add(place);
                warn('MAP', map.line, 'place-coordinates-invalid', placeText);
                continue;
            }
            applyPoint({ lat, lng }, 'MAP', map.line);
        }
        importNotes(placeNode, [], null, place.id);
        return { placeId: place.id, placeText };
    };
    const readDate = dateNode =>
    {
        const dateText = dateNode?.value.trim() || '';
        const parsedDate = dateText ? parseGedcomDate(dateText) : null;
        const date = parsedDate?.valid ? parsedDate.value : emptyGenealogyDate();
        if (dateText && !parsedDate?.valid)
        {
            date.state = 'unparsed';
            date.originalText = dateText;
            warn(dateNode.tag, dateNode.line, 'date-text', dateText);
        }
        return date;
    };
    const vital = node =>
    {
        if (!node) return { ...emptyGenealogyDate(), placeId: null, placeText: '' };
        used.add(node);
        return { ...readDate(take(node, 'DATE')), ...readPlace(node) };
    };

    for (const node of parsed.roots)
    {
        checkDeadline();
        if (node.tag === 'INDI')
        {
            used.add(node);
            const nameNodes = node.children.filter(child => child.tag === 'NAME');
            const name = nameNodes[0];
            const names = { first: '', last: '' };
            let formerName = '';
            if (name)
            {
                used.add(name);
                const parts = /^(.*?)\/([^/]*)\/\s*(.*)$/.exec(name.value);
                names.first = read(name, 'GIVN') || (parts?.[1] || (!parts ? name.value : '')).trim();
                names.last = read(name, 'SURN') || parts?.[2].trim() || '';
                names.prefix = read(name, 'NPFX');
                names.suffix = read(name, 'NSFX') || parts?.[3].trim() || '';
                const maiden = nameNodes.slice(1).filter(candidate =>
                    candidate.children.some(child => child.tag === 'TYPE' && ['birth', 'maiden'].includes(child.value.trim().toLowerCase())));
                if (maiden.length === 1)
                {
                    const surname = take(maiden[0], 'SURN')?.value.trim() || /\/([^/]*)\//.exec(maiden[0].value)?.[1].trim();
                    if (surname)
                    {
                        names.maiden = surname;
                        used.add(maiden[0]);
                        take(maiden[0], 'TYPE');
                    }
                }
            }
            if (name)
            {
                const marriedNodes = name.children.filter(child => child.tag === '_MARNM');
                for (const marriedNode of marriedNodes) used.add(marriedNode);
                const surnameKey = value => value.normalize('NFC').toLowerCase();
                const distinct = new Map();
                for (const marriedNode of marriedNodes)
                {
                    const value = marriedNode.value.trim();
                    if (!value) continue;
                    const key = surnameKey(value);
                    if (!distinct.has(key)) distinct.set(key, { node: marriedNode, value });
                }
                if (distinct.size > 1)
                {
                    for (const entry of distinct.values())
                        warn('_MARNM', entry.node.line, 'name-conflict', entry.value);
                }
                else if (distinct.size === 1)
                {
                    const { node: marriedNode, value: married } = distinct.values().next().value;
                    if (surnameKey(married) !== surnameKey(names.last))
                    {
                        if (names.last && names.maiden && surnameKey(names.maiden) !== surnameKey(names.last))
                        {
                            // The explicit maiden name occupies its own field.
                            // Preserve the displaced recorded name as an alias,
                            // not a guessed surname history or a skipped value.
                            formerName = formatPersonFullName({ names });
                        }
                        if (names.last && !names.maiden) names.maiden = names.last;
                        names.last = married;
                    }
                }
            }
            const sex = take(node, 'SEX');
            const gender = sex?.value.trim() === 'M' ? 'male' : sex?.value.trim() === 'F' ? 'female' : 'unknown';
            if (sex && !['M', 'F', 'U', ''].includes(sex.value.trim())) warn('SEX', sex.line, 'skipped', sex.value);
            const birth = take(node, 'BIRT');
            const death = take(node, 'DEAT');
            const deceased = positiveEvent(death);
            const hasBirth = positiveEvent(birth);
            const record = {
                id: projectId + '-person-' + (peopleByXref.size + 1), projectId, names, gender,
                livingStatus: deceased ? 'Deceased' : 'Living',
                birth: vital(hasBirth ? birth : null), death: vital(deceased ? death : null),
                ...restrictionFields(node), profile: {}, events: [], attributes: [], notes: [], citations: [], mediaIds: []
            };
            Object.assign(record.birth, restrictionFields(birth));
            Object.assign(record.death, restrictionFields(death));
            const aliasTags = myHeritage ? ['NICK', '_FORMERNAME', '_AKA'] : ['NICK'];
            const aliases = nameNodes.flatMap(candidate => candidate.children.filter(child => aliasTags.includes(child.tag)))
                .map(alias => readText(alias).trim()).filter(Boolean);
            if (formerName && !aliases.some(alias => alias.normalize('NFC').toLowerCase() === formerName.normalize('NFC').toLowerCase()))
                aliases.push(formerName);
            if (aliases.length) record.profile.alternativeNames = [...new Set(aliases)].join('; ');
            importNotes(node, [record.id]);
            for (const description of node.children.filter(child => child.tag === 'DSCR'))
            {
                const content = readRichText(description);
                if (!content.body.trim()) continue;
                addNote(description, content, t('Physical description')).linkedPersonIds.push(record.id);
            }
            if (hasBirth)
            {
                eventOwners.set(birth, 'event-' + record.id + '-birth');
                importNotes(birth, [record.id], eventOwners.get(birth));
            }
            if (deceased)
            {
                const cause = read(death, 'CAUS');
                if (cause) record.death.cause = cause;
                eventOwners.set(death, 'event-' + record.id + '-death');
                importNotes(death, [record.id], eventOwners.get(death));
            }
            for (const event of node.children.filter(child => child.tag === 'BAPM'))
            {
                if (!positiveEvent(event)) continue;
                const { placeId, placeText, ...date } = vital(event);
                record.events.push({ id: record.id + '-event-' + (record.events.length + 1),
                    gedcomTag: event.tag, date, placeId, placeText, ...restrictionFields(event) });
                eventOwners.set(event, 'event-' + record.events.at(-1).id);
                importNotes(event, [record.id], eventOwners.get(event));
            }
            let primaryBurialRecorded = false;
            for (const event of node.children.filter(child => child.tag === 'BURI'))
            {
                if (!positiveEvent(event)) continue;
                const { placeId, placeText, ...date } = vital(event);
                if (!primaryBurialRecorded)
                {
                    primaryBurialRecorded = true;
                    const eventId = record.id + '-event-' + (record.events.length + 1);
                    record.events.push({ id: eventId, gedcomTag: 'BURI', date, placeId, placeText,
                        ...restrictionFields(event) });
                    eventOwners.set(event, 'event-' + eventId);
                    importNotes(event, [record.id], eventOwners.get(event));
                    if (!death) record.livingStatus = 'Deceased';
                    continue;
                }
                const attributeId = record.id + '-attribute-' + (record.attributes.length + 1);
                const attribute = { id: attributeId, tag: 'FACT', type: 'Burial', value: '',
                    placeId, placeText, date, ...restrictionFields(event) };
                record.attributes.push(attribute);
                eventOwners.set(event, 'event-' + attributeId);
                importNotes(event, [record.id], eventOwners.get(event));
            }
            for (const fact of node.children.filter(child => ['EDUC', 'OCCU', 'RELI', 'EVEN', 'GRAD', 'NATI', 'TITL', 'NCHI', 'CHR'].includes(child.tag)))
            {
                const value = fact.value.trim();
                if (fact.tag === 'CHR' && !positiveEvent(fact)) continue;
                if (fact.tag === 'NCHI' && !/^\d+$/.test(value)) continue;
                const type = fact.tag === 'EVEN' ? read(fact, 'TYPE') :
                    ({ GRAD: 'Graduation', CHR: 'Christening', NATI: 'National origin', TITL: 'Title', NCHI: 'Recorded child count' }[fact.tag] || '');
                const dateNode = take(fact, 'DATE');
                const place = readPlace(fact);
                if (!value && !type && !dateNode && !place.placeId && !fact.children.some(child => child.tag === 'NOTE')) continue;
                used.add(fact);
                const tag = ['EDUC', 'OCCU', 'RELI'].includes(fact.tag) ? fact.tag : 'FACT';
                const id = record.id + '-attribute-' + (record.attributes.length + 1);
                const ranged = ['EDUC', 'OCCU'].includes(tag);
                const period = ranged && dateNode ? parseGedcomPeriod(dateNode.value.trim()) : null;
                const date = dateNode && !period ? readDate(dateNode) : null;
                const dateFields = period || (date ? (ranged ? { fromDate: date } : { date }) : {});
                const attribute = { id, tag, value: value.toUpperCase() === 'Y' && tag === 'FACT' ? '' : value,
                    ...place, ...dateFields, ...restrictionFields(fact) };
                if (tag === 'FACT')
                {
                    if (myHeritage && fact.tag === 'EVEN' && /^Death of .+$/i.test(type))
                    {
                        attribute.type = type;
                        importedRelativeDeathIds.add(id);
                    }
                    else attribute.type = t(type || 'Other event');
                }
                record.attributes.push(attribute);
                if (tag !== 'RELI') eventOwners.set(fact, 'event-' + id);
                const representedNotes = new Set();
                const noteBody = fact.children.filter(child => child.tag === 'NOTE' && !/^@[^@]+@$/.test(child.value.trim()))
                    .map(note =>
                    {
                        const content = readRichText(note);
                        const body = gedcomPlainEvidence(content);
                        if (['EDUC', 'OCCU', 'EVEN'].includes(fact.tag) && body.trim()
                            && !note.xref && !content.ops && !content.simplified && !content.unsafe
                            && note.children.every(part => ['CONT', 'CONC'].includes(part.tag)
                                && !part.xref && !part.children.length))
                            representedNotes.add(note);
                        return body;
                    }).filter(value => value.trim()).join('\n');
                if (noteBody) attribute.notes = noteBody;
                importNotes(fact, [record.id], eventOwners.get(fact), null, representedNotes);
            }
            peopleByXref.set(node.xref, record);
        }
        else if (node.tag === 'FAM')
        {
            if (myHeritage && !node.children.length)
            {
                used.add(node);
                continue;
            }
            used.add(node);
            familiesByXref.set(node.xref, { id: projectId + '-family-' + (familiesByXref.size + 1),
                projectId, type: 'family', gedcomXref: node.xref, partnerAId: '', partnerBId: '', ...restrictionFields(node),
                childIds: [], parentChildTypes: {}, events: [], attributes: [], notes: [], citations: [], mediaIds: [],
                relationshipType: 'Unknown relationship', relationshipStatus: 'unknown' });
        }
    }
    const familyChildQualifiers = [];
    for (const [xref, family] of familiesByXref)
    {
        checkDeadline();
        const node = parsed.xrefs.get(xref);
        for (const [tag, field, hint] of [['HUSB', 'partnerAId', 'partnerARoleHint'], ['WIFE', 'partnerBId', 'partnerBRoleHint']])
        {
            const member = take(node, tag);
            if (!member) continue;
            family[field] = resolve(peopleByXref, member).id;
            family[hint] = tag;
        }
        for (const child of node.children.filter(item => item.tag === 'CHIL'))
        {
            const id = resolve(peopleByXref, child).id;
            if (family.childIds.includes(id)) throw new GedcomImportError('A family contains a duplicate child link.', child.line);
            family.childIds.push(id);
            for (const qualifier of child.children.filter(item => item.tag === '_FREL' || item.tag === '_MREL'))
                familyChildQualifiers.push({ family, childId: id, qualifier });
        }
        for (const event of node.children.filter(item => ['MARR', 'DIV', 'ANUL', 'ENGA', 'EVEN', 'NCHI'].includes(item.tag)))
        {
            const recordedCount = event.tag === 'NCHI';
            if (recordedCount && !/^\d+$/.test(event.value.trim())) continue;
            if (!recordedCount && event.tag !== 'EVEN' && !positiveEvent(event)) continue;
            const { placeId, placeText, ...date } = vital(event);
            const type = read(event, 'TYPE');
            const eventType = ({ MARR: 'Marriage', DIV: 'Divorce', ANUL: 'Annulment', ENGA: 'Engagement',
                NCHI: 'Recorded child count' })[event.tag] || type || 'Other event';
            family.events.push({ id: family.id + '-event-' + (family.events.length + 1), gedcomTag: event.tag,
                eventType, date, placeId, placeText, typeLabel: type, ...restrictionFields(event),
                ...(recordedCount ? { description: event.value.trim() } : {}) });
            const partnerIds = [family.partnerAId, family.partnerBId].filter(Boolean);
            if (partnerIds.length === 2) eventOwners.set(event, 'event-' + family.id + '-' + family.events.at(-1).id);
            if (partnerIds.length)
                importNotes(event, partnerIds, partnerIds.length === 2
                    ? 'event-' + family.id + '-' + family.events.at(-1).id : null);
        }
        if (family.events.some(event => event.gedcomTag === 'ANUL'))
        {
            family.relationshipType = 'Annulled';
            family.relationshipStatus = 'annulled';
        }
        else if (family.events.some(event => event.gedcomTag === 'DIV'))
        {
            family.relationshipType = 'Divorced';
            family.relationshipStatus = 'divorced';
        }
        else if (family.events.some(event => event.gedcomTag === 'MARR'))
        {
            family.relationshipType = 'Married';
            family.relationshipStatus = 'active';
        }
        else if (family.events.some(event => event.gedcomTag === 'ENGA'))
        {
            family.relationshipType = 'Engaged';
            family.relationshipStatus = 'active';
        }
    }

    const familyNoteEvents = new Map([
        ['MARB', 'Marriage banns'], ['MARC', 'Marriage contract'],
        ['MARL', 'Marriage license'], ['MARS', 'Marriage settlement'], ['DIVF', 'Divorce filing'],
        ['CENS', 'Census']
    ]);
    const parentageTypes = new Map([
        ['natural', 'Biological'], ['birth', 'Biological'], ['biological', 'Biological'],
        ['adopted', 'Adoptive'], ['adoptive', 'Adoptive'], ['foster', 'Foster'],
        ['step', 'Step'], ['guardian', 'Guardian']
    ]);
    const pairEvidence = new Map();
    const recordPairEvidence = (family, parentId, childId, type, meta) =>
    {
        const pairKey = family.id + '|' + parentId + '|' + childId;
        let byType = pairEvidence.get(pairKey);
        if (!byType)
        {
            byType = new Map();
            pairEvidence.set(pairKey, byType);
        }
        if (!byType.has(type)) byType.set(type, meta);
    };
    const ambiguousParentage = new Set();
    const ambiguousParentagePairs = new Set();
    const suppressBiologicalDefault = new Set();
    const seenFamilyLinks = new Map();
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        const seen = new Set();
        seenFamilyLinks.set(person.id, seen);
        const personNode = parsed.xrefs.get(xref);
        for (const link of personNode.children.filter(item => item.tag === 'FAMS'))
        {
            const family = resolve(familiesByXref, link);
            const key = link.tag + family.id;
            if (seen.has(key)) throw new GedcomImportError('A person repeats a GEDCOM family link.', link.line);
            seen.add(key);
            if ([family.partnerAId, family.partnerBId].includes(person.id)) continue;
            if (!family.partnerAId) family.partnerAId = person.id;
            else if (!family.partnerBId) family.partnerBId = person.id;
            else throw new GedcomImportError('GEDCOM partner claims disagree about a family.', link.line);
        }
    }
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        const seen = seenFamilyLinks.get(person.id);
        const personNode = parsed.xrefs.get(xref);
        const adoptions = new Set(personNode.children.filter(node => node.tag === 'ADOP')
            .flatMap(node => node.children.filter(child => child.tag === 'FAMC').map(child => child.value.trim())));
        for (const link of personNode.children.filter(item => item.tag === 'FAMC'))
        {
            const family = resolve(familiesByXref, link);
            const key = link.tag + family.id;
            if (seen.has(key)) throw new GedcomImportError('A person repeats a GEDCOM family link.', link.line);
            seen.add(key);
            const status = take(link, 'STAT');
            if (status && status.value.trim().toLowerCase() !== 'proven')
            {
                if (status.value.trim().toLowerCase() === 'disproven' && family.childIds.includes(person.id))
                    throw new GedcomImportError('GEDCOM child claims disagree about a family.', status.line);
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('STAT', status.line, 'skipped', status.value);
                continue;
            }
            if (!family.childIds.includes(person.id)) family.childIds.push(person.id);
            const pedigree = take(link, 'PEDI');
            const type = new Map([['birth', 'Biological'], ['adopted', 'Adoptive'], ['foster', 'Foster']])
                .get(pedigree?.value.trim().toLowerCase());
            if (type && !(type === 'Adoptive' && adoptions.has(link.value.trim())))
            {
                for (const parentId of [family.partnerAId, family.partnerBId].filter(Boolean))
                    recordPairEvidence(family, parentId, person.id, type, { tag: 'PEDI', line: pedigree.line, value: pedigree.value });
            }
            else if (type === 'Adoptive' && adoptions.has(link.value.trim()))
            {
                suppressBiologicalDefault.add(family.id + '|' + person.id);
            }
            else if (pedigree?.value.trim())
            {
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('PEDI', pedigree.line, 'skipped', pedigree.value);
            }
        }
    }
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        for (const event of parsed.xrefs.get(xref).children.filter(node => node.tag === 'ADOP'))
        {
            const link = event.children.find(node => node.tag === 'FAMC');
            const role = link?.children.find(node => node.tag === 'ADOP');
            const choice = role?.value.trim().toUpperCase();
            if (!role || !['HUSB', 'WIFE', 'BOTH'].includes(choice))
            {
                const family = familiesByXref.get(link?.value.trim());
                if (family) ambiguousParentage.add(family.id + '|' + person.id);
                continue;
            }
            const family = resolve(familiesByXref, link);
            const parents = [
                ['HUSB', family.partnerAId, family.partnerARoleHint],
                ['WIFE', family.partnerBId, family.partnerBRoleHint]
            ].filter(([tag, id, hint]) => id && (choice === 'BOTH' || (choice === tag && hint === tag)));
            if (!parents.length || (choice === 'BOTH' && parents.length !== 2))
            {
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('FAMC', link.line);
                continue;
            }
            used.add(event);
            used.add(role);
            if (!family.childIds.includes(person.id)) family.childIds.push(person.id);
            for (const [, id] of parents)
                recordPairEvidence(family, id, person.id, 'Adoptive', { tag: 'ADOP', line: role.line, value: role.value });
        }
    }
    for (const { family, childId, qualifier } of familyChildQualifiers)
    {
        checkDeadline();
        used.add(qualifier);
        const roleTag = qualifier.tag === '_FREL' ? 'HUSB' : 'WIFE';
        const targetParentId = roleTag === 'HUSB'
            ? (family.partnerARoleHint === 'HUSB' ? family.partnerAId : '')
            : (family.partnerBRoleHint === 'WIFE' ? family.partnerBId : '');
        const rawValue = qualifier.value.trim();
        const type = parentageTypes.get(rawValue.toLowerCase());
        if (!targetParentId || !type)
        {
            warn(qualifier.tag, qualifier.line, 'skipped', qualifier.value);
            if (targetParentId) ambiguousParentagePairs.add(family.id + '|' + targetParentId + '|' + childId);
            else if (family.partnerAId || family.partnerBId)
            {
                const oppositeExplicitOnly = roleTag === 'HUSB'
                    ? (!family.partnerAId && family.partnerBRoleHint === 'WIFE')
                    : (!family.partnerBId && family.partnerARoleHint === 'HUSB');
                if (!oppositeExplicitOnly) ambiguousParentage.add(family.id + '|' + childId);
            }
            continue;
        }
        recordPairEvidence(family, targetParentId, childId, type, { tag: qualifier.tag, line: qualifier.line, value: qualifier.value });
    }

    for (const [xref, family] of familiesByXref)
    {
        const parents = [family.partnerAId, family.partnerBId].filter(Boolean);
        const familyNode = parsed.xrefs.get(xref);
        importNotes(familyNode, parents);
        for (const event of familyNode.children.filter(child => familyNoteEvents.has(child.tag)))
        {
            checkDeadline();
            if (!positiveEvent(event)) continue;
            used.add(event);
            const title = t(familyNoteEvents.get(event.tag));
            const date = read(event, 'DATE');
            const { placeId, placeText } = readPlace(event);
            const type = read(event, 'TYPE');
            const details = event.children.filter(child => child.tag === 'NOTE' && !/^@[^@]+@$/.test(child.value.trim()))
                .map(readRichText);
            const initialContent = gedcomJoinContent([type, date, placeText, ...details]);
            const referencedDetails = [];
            for (const pointer of event.children.filter(child => child.tag === 'NOTE' && /^@[^@]+@$/.test(child.value.trim())))
            {
                const target = parsed.xrefs.get(pointer.value.trim());
                if (target?.tag !== 'NOTE') continue;
                used.add(pointer);
                referencedDetails.push(readRichText(target));
            }
            const content = gedcomJoinContent([initialContent.body ? initialContent : title, ...referencedDetails]);
            const note = addNote(event, content, title);
            Object.assign(note, restrictionFields(event));
            note.linkedPersonIds = parents;
            if (placeId) note.linkedPlaceIds.push(placeId);
        }
        for (const childId of family.childIds)
        {
            checkDeadline();
            if (ambiguousParentage.has(family.id + '|' + childId)) continue;
            for (const parentId of parents)
            {
                const pairKey = family.id + '|' + parentId + '|' + childId;
                if (ambiguousParentagePairs.has(pairKey)) continue;
                const evidence = pairEvidence.get(pairKey);
                if (!evidence)
                {
                    if (!suppressBiologicalDefault.has(family.id + '|' + childId))
                        family.parentChildTypes[parentId + '|' + childId] = 'Biological';
                    continue;
                }
                if (evidence.size > 1)
                {
                    const conflicting = [...evidence.values()].find(meta => ['_FREL', '_MREL'].includes(meta.tag))
                        || evidence.values().next().value;
                    warn(conflicting.tag, conflicting.line, 'skipped', conflicting.value);
                    continue;
                }
                family.parentChildTypes[parentId + '|' + childId] = evidence.keys().next().value;
            }
        }
    }

    const sourceDetail = (label, value) => value ? t(label) + ': ' + value : '';
    const isValidWholeWww = (content, plainValue) =>
    {
        if (!plainValue) return false;
        const inspected = gedcomInspectCitationUrls([content]);
        return Boolean(!inspected.ambiguous && inspected.url && inspected.url === plainValue);
    };
    const webLinkDetails = new Map();
    for (const node of parsed.roots)
    {
        checkDeadline();
        if (node.tag !== 'SOUR' || !node.xref) continue;
        used.add(node);
        const titleNode = take(node, 'TITL');
        const title = (titleNode && readSourceText(titleNode).trim()) || t('Untitled source');
        const authorNode = take(node, 'AUTH');
        const author = authorNode ? readSourceText(authorNode).trim() : '';
        const classification = myHeritage ? read(node, '_TYPE') : '';
        const medium = myHeritage ? read(node, '_MEDI') : '';
        const publicationNode = take(node, 'PUBL');
        const publication = publicationNode ? readSourceText(publicationNode).trim() : '';
        const text = node.children.filter(child => child.tag === 'TEXT').map(readSourceText);
        const definitionUrls = [];
        let hasInvalidDefWww = false;
        const collectDefWww = www =>
        {
            const content = readRichText(www, true);
            definitionUrls.push(content);
            const value = gedcomPlainEvidence(content).trim();
            if (value && !isValidWholeWww(content, value)) hasInvalidDefWww = true;
        };
        for (const www of node.children.filter(child => child.tag === 'WWW')) collectDefWww(www);
        for (const data of node.children.filter(child => child.tag === 'DATA'))
        {
            const wwwNodes = data.children.filter(child => child.tag === 'WWW');
            if (!wwwNodes.length) continue;
            used.add(data);
            for (const www of wwwNodes) collectDefWww(www);
        }
        const definitionUrl = hasInvalidDefWww ? '' : gedcomCitationUrl(definitionUrls);
        const extraUrlNotes = !definitionUrl && definitionUrls.length
            ? definitionUrls.map(content => gedcomPlainEvidence(content).trim()).filter(Boolean) : [];
        const category = ['Collection', 'Discovery', 'Smart Matching'].includes(classification) || definitionUrl ? 'online'
            : publication ? 'publication' : '';
        sourceDefinitions.set(node.xref, { record: {
            projectId, title, category,
            providedBy: author, reference: publication, url: definitionUrl, placeId: null, accessedDate: '',
            notes: [...text, ...extraUrlNotes, sourceDetail('Source classification', classification),
                sourceDetail('Source medium', medium)].filter(Boolean).join('\n\n'),
            favorite: false, createdAt: importedAt, updatedAt: importedAt
        }, urlContents: definitionUrls, notes: importNotes(node, []) });
    }

    const linkSource = (sourceId, targetType, targetId) =>
    {
        const key = [sourceId, targetType, targetId].join(':');
        if (sourceLinks.has(key)) return;
        sourceLinks.set(key, { id: projectId + '-source-link-' + (sourceLinks.size + 1),
            projectId, sourceId, targetType, targetId });
    };
    function materializeSource(xref, identity = null, details = [], url = '', allowDefinitionFallback = true)
    {
        const definition = sourceDefinitions.get(xref);
        const key = JSON.stringify([xref, identity]);
        if (sources.has(key)) return sources.get(key);
        const finalUrl = url || (allowDefinitionFallback ? definition.record.url : '') || '';
        const category = definition.record.category || (finalUrl ? 'online' : '');
        const record = {
            ...definition.record,
            id: projectId + '-source-' + (sources.size + 1),
            category,
            url: finalUrl,
            notes: [definition.record.notes, ...details].filter(value => value.trim()).join('\n\n')
        };
        sources.set(key, record);
        for (const note of definition.notes) linkSource(record.id, 'note', note.id);
        return record;
    }

    function importCitations(node, personIds, eventIds = [])
    {
        checkDeadline();
        for (const citation of node.children.filter(child => child.tag === 'SOUR'))
        {
            checkDeadline();
            const xref = citation.value.trim();
            if (!sourceDefinitions.has(xref)) continue;
            used.add(citation);
            referencedSources.add(xref);
            const targets = new Set(eventIds);
            const details = [];
            const urlContents = [];
            const extraUrlNotes = [];
            let hasWwwEvidence = false;
            let hasInvalidWww = false;
            const evidence = (field, label = '', locator = false) =>
            {
                if (!field) return;
                const content = readRichText(field, true);
                const value = gedcomPlainEvidence(content).trim();
                if (value) details.push(label ? sourceDetail(label, value) : value);
                if (locator) urlContents.push(content);
            };
            const collectWww = container =>
            {
                for (const www of container.children.filter(child => child.tag === 'WWW'))
                {
                    const content = readRichText(www, true);
                    urlContents.push(content);
                    const value = gedcomPlainEvidence(content).trim();
                    if (value)
                    {
                        hasWwwEvidence = true;
                        extraUrlNotes.push(value);
                        if (!isValidWholeWww(content, value)) hasInvalidWww = true;
                    }
                }
            };
            evidence(take(citation, 'PAGE'), 'Page or reference', true);
            for (const context of citation.children.filter(child => child.tag === 'EVEN'))
            {
                evidence(context, 'Cited event');
                evidence(take(context, 'ROLE'), 'Role');
                if (node.tag !== 'INDI' && node.tag !== 'FAM') continue;
                const tags = context.value.trim().toUpperCase().split(/\s*,\s*/);
                const candidates = node.children.filter(child => tags.includes(child.tag) && eventOwners.has(child));
                if (candidates.length === 1) targets.add(eventOwners.get(candidates[0]));
            }
            for (const data of citation.children.filter(child => child.tag === 'DATA'))
            {
                used.add(data);
                evidence(take(data, 'DATE'), 'Citation date');
                for (const text of data.children.filter(child => child.tag === 'TEXT')) evidence(text, '', true);
                collectWww(data);
            }
            for (const text of citation.children.filter(child => child.tag === 'TEXT')) evidence(text, '', true);
            collectWww(citation);
            // Keep the exporter's literal quality value as evidence, not a
            // conclusion about whether the fact is true.
            evidence(take(citation, 'QUAY'), 'Citation quality (GEDCOM)');
            const researchNotes = importNotes(citation, personIds);
            for (const note of researchNotes)
                for (const id of targets)
                    if (!note.linkedEventIds.includes(id)) note.linkedEventIds.push(id);
            const citationUrlInfo = gedcomInspectCitationUrls(urlContents);
            const hasCitationUrlEvidence = citationUrlInfo.hasUrlEvidence || hasWwwEvidence;
            const definition = sourceDefinitions.get(xref);
            const allowDefinitionFallback = !hasCitationUrlEvidence;
            const resolvedUrl = hasCitationUrlEvidence && !hasInvalidWww ? citationUrlInfo.url : '';
            if (hasCitationUrlEvidence && !resolvedUrl)
            {
                for (const item of extraUrlNotes)
                    if (!details.includes(item)) details.push(item);
                const defUrl = definition.record.url;
                if (defUrl && !definition.record.notes.includes(defUrl) && !details.some(item => item.includes(defUrl)))
                    details.push(defUrl);
            }
            const detailed = Boolean(details.length || researchNotes.length || hasCitationUrlEvidence);
            const identity = detailed ? gedcomCitationIdentity(citation, checkDeadline) : null;
            const source = materializeSource(xref, identity, details, resolvedUrl, allowDefinitionFallback);
            for (const id of personIds) linkSource(source.id, 'person', id);
            for (const id of targets) linkSource(source.id, 'event', id);
            for (const note of researchNotes) linkSource(source.id, 'note', note.id);
            if (!personIds.length && !targets.size)
                warn('SOUR', citation.line, 'citation-target');
        }
        for (const child of node.children)
            if (eventOwners.has(child)) importCitations(child, personIds, [eventOwners.get(child)]);
    }
    function importWebLinks(node, personIds, eventIds = [])
    {
        checkDeadline();
        for (const wlnk of node.children.filter(child => child.tag === '_WLNK'))
        {
            checkDeadline();
            const titles = wlnk.children.filter(child => child.tag === 'TITL');
            const titleValues = titles.map(item => readSourceText(item).trim()).filter(Boolean);
            const distinctTitles = [...new Set(titleValues)];
            const inlineNoteTexts = [];
            const urlInfos = [];
            let invalidUrl = false;
            const inspectUrlCandidate = content =>
            {
                const trimmed = gedcomPlainEvidence(content).trim();
                if (!trimmed) return false;
                const info = gedcomWholeNoteUrl(trimmed);
                if (!info) { invalidUrl = true; return false; }
                urlInfos.push(info);
                return true;
            };
            const directValue = wlnk.value.trim();
            if (directValue && !inspectUrlCandidate(gedcomPlainContent(directValue))) invalidUrl = true;
            for (const item of wlnk.children.filter(child => ['WWW', 'URL'].includes(child.tag)))
                inspectUrlCandidate(readRichText(item, true));
            const plainUrlNotes = new Set();
            for (const noteNode of wlnk.children.filter(child => child.tag === 'NOTE'))
            {
                if (/^@[^@]+@$/.test(noteNode.value.trim()) || noteNode.xref) continue;
                const hasExtraChildren = noteNode.children.some(child => !['CONT', 'CONC'].includes(child.tag));
                if (hasExtraChildren) continue;
                const content = readRichText(noteNode, true);
                if (content.ops || content.simplified || content.unsafe) continue;
                const trimmed = content.body.trim();
                if (!trimmed) continue;
                const info = gedcomWholeNoteUrl(trimmed);
                if (info)
                {
                    urlInfos.push(info);
                    plainUrlNotes.add(noteNode);
                }
                else inlineNoteTexts.push(trimmed);
            }
            const distinctUrls = [...new Set(urlInfos.map(info => info.url))];
            if (distinctTitles.length > 1 || invalidUrl || distinctUrls.length !== 1)
            {
                used.add(wlnk);
                for (const child of wlnk.children)
                    if (['TITL', 'WWW', 'URL'].includes(child.tag) || plainUrlNotes.has(child)) used.add(child);
                warn('_WLNK', wlnk.line, 'skipped', distinctTitles[0] || wlnk.value);
                continue;
            }
            used.add(wlnk);
            for (const child of wlnk.children)
                if (['TITL', 'WWW', 'URL'].includes(child.tag) || plainUrlNotes.has(child)) used.add(child);
            const urlInfo = urlInfos[0];
            const title = distinctTitles[0] || urlInfo.title;
            const inlinePlainNotes = new Set();
            for (const noteNode of wlnk.children.filter(child => child.tag === 'NOTE' && !plainUrlNotes.has(child)))
                if (!/^@[^@]+@$/.test(noteNode.value.trim()) && !noteNode.children.some(child => !['CONT', 'CONC'].includes(child.tag)))
                {
                    const content = readRichText(noteNode, true);
                    if (!content.ops && !content.simplified && !content.unsafe) inlinePlainNotes.add(noteNode);
                }
            const linkedNotes = importNotes(wlnk, personIds, null, null, new Set([...plainUrlNotes, ...inlinePlainNotes]));
            const extraNotes = inlineNoteTexts.join('\n\n');
            const sourceKey = 'wlnk:' + JSON.stringify([title, urlInfo.url, extraNotes]);
            let source = webLinkDetails.get(sourceKey);
            if (!source)
            {
                source = {
                    id: projectId + '-source-' + (sources.size + 1),
                    projectId,
                    title,
                    category: 'online',
                    providedBy: '',
                    reference: '',
                    url: urlInfo.url,
                    placeId: null,
                    accessedDate: '',
                    notes: extraNotes,
                    favorite: false,
                    createdAt: importedAt,
                    updatedAt: importedAt
                };
                webLinkDetails.set(sourceKey, source);
                sources.set(sourceKey, source);
            }
            for (const id of personIds) linkSource(source.id, 'person', id);
            for (const id of eventIds) linkSource(source.id, 'event', id);
            for (const note of linkedNotes)
            {
                for (const id of eventIds)
                    if (!note.linkedEventIds.includes(id)) note.linkedEventIds.push(id);
                linkSource(source.id, 'note', note.id);
            }
            if (!personIds.length && !eventIds.length)
                warn('_WLNK', wlnk.line, 'citation-target');
        }
        for (const child of node.children)
            if (eventOwners.has(child)) importWebLinks(child, personIds, [eventOwners.get(child)]);
    }
    for (const [xref, person] of peopleByXref)
    {
        const personNode = parsed.xrefs.get(xref);
        importCitations(personNode, [person.id]);
        importWebLinks(personNode, [person.id]);
    }
    for (const xref of familiesByXref.keys())
    {
        // Canonical Source links have no family target. Preserve the evidence,
        // resolve explicitly identified family events, and disclose unmatched
        // family citations rather than assigning them to every family member.
        const familyNode = parsed.xrefs.get(xref);
        importCitations(familyNode, []);
        importWebLinks(familyNode, []);
    }
    for (const xref of sourceDefinitions.keys())
    {
        checkDeadline();
        if (!referencedSources.has(xref)) materializeSource(xref);
    }

    const archiveFiles = [];
    const attachmentAssets = new Map();
    const primaryPhotos = new Map();
    const regionPrimaryPhotos = new Map();
    const mediaIdByRefKey = new Map();
    const attachmentReport = [];
    const byFile = new Map();
    const readyFiles = gedcomReadyFilesMap(matches);
    const consolidations = myHeritage ? gedcomPhotoConsolidations(references) : new Map();
    const provenCutoutParents = myHeritage ? gedcomProvenMyHeritageCutoutParents(references) : new Map();
    const consolidated = [];
    const addPrimary = (map, person, id) =>
    {
        if (!person) return;
        const candidates = map.get(person) || new Set();
        candidates.add(id);
        map.set(person, candidates);
    };
    for (const [key, reference] of references)
    {
        checkDeadline();
        const match = matches.get(key);
        const entry = { name: reference.value, extension: match?.extension || /\.([a-z0-9]{1,12})$/i.exec(reference.value)?.[1],
            found: match?.found ?? false, status: match?.status || 'File not selected' };
        attachmentReport.push(entry);
        const plan = consolidations.get(key) || (myHeritage ? match?.verifiedPortrait : null);
        const original = gedcomConsolidatedPhoto(plan, matches, readyFiles);
        if (original)
        {
            if (plan.recoveredPosition)
                entry.positionRecovery = { recorded: plan.positions[0], verified: plan.recoveredPosition };
            consolidated.push({ key, reference, match: original, entry, consolidated: true, plan });
            continue;
        }
        const effectiveMatch = match?.status === 'Ready to import' ? match
            : (myHeritage && match?.verifiedPortrait && match.fallback?.file && match.fallback?.photo
                ? { ...match, ...match.fallback, status: 'Ready to import' }
                : null);
        if (!effectiveMatch) continue;
        if (entry.status === 'Consolidated portrait crop') entry.status = 'Imported fallback portrait';
        const group = byFile.get(effectiveMatch.file) || [];
        group.push({ key, reference, match: effectiveMatch, entry });
        byFile.set(effectiveMatch.file, group);
    }
    for (const item of consolidated)
    {
        const group = byFile.get(item.match.file);
        if (group) group.push(item);
    }
    for (const group of byFile.values())
    {
        checkDeadline();
        const { photo, blob, file } = group[0].match;
        const links = group.flatMap(item => item.reference.links);
        const personFor = link => link.node === link.owner && link.owner.tag === 'INDI'
            ? peopleByXref.get(link.owner.xref) : null;
        const supported = link => personFor(link) || eventOwners.has(link.node);
        const supportedLinks = links.filter(supported);
        if (!supportedLinks.length)
        {
            for (const { entry } of group) entry.status = 'No supported record to link';
            continue;
        }
        const personIds = [...new Set(supportedLinks.map(link => personFor(link)?.id).filter(Boolean))];
        const eventIds = [...new Set(supportedLinks.map(link => eventOwners.get(link.node)).filter(Boolean))];
        const originalLinks = group.filter(item => !item.consolidated).flatMap(item => item.reference.links);
        const title = originalLinks.flatMap(link => [link.file, link.record])
            .flatMap(node => node.children).find(child => child.tag === 'TITL')?.value.trim();
        if (photo && !eventIds.length)
        {
            const { filename, src, mimeType, width, height, sizeBytes } = photo;
            const id = projectId + '-photo-' + (media.size + 1);
            for (const item of group)
                if (!item.consolidated && item.key) mediaIdByRefKey.set(item.key, id);
            media.set(file, { id, projectId, kind: 'photo', title: title || filename, filename, src, mimeType,
                width, height, sizeBytes, personIds, albumIds: [], placeId: null, placeText: '', caption: '',
                favorite: false, createdAt: importedAt, updatedAt: importedAt });
            const dateNodes = myHeritage ? originalLinks.flatMap(link => link.object.children.filter(child => child.tag === '_DATE')) : [];
            if (dateNodes.length && new Set(dateNodes.map(node => node.value.trim())).size === 1)
            {
                for (const node of dateNodes) used.add(node);
                media.get(file).date = readDate(dateNodes[0]);
            }
            if (myHeritage)
            {
                const regions = new Map();
                for (const link of originalLinks)
                {
                    const person = personFor(link);
                    if (!person || gedcomPhotoField(link, '_CUTOUT').toUpperCase() === 'Y') continue;
                    const position = gedcomPhotoField(link, '_POSITION');
                    if (!position) continue;
                    const region = gedcomPhotoFaceRegion(position, photo);
                    const previous = regions.get(person.id);
                    if (!regions.has(person.id)) regions.set(person.id, region);
                    else if (!region || JSON.stringify(previous) !== JSON.stringify(region)) regions.set(person.id, null);
                }
                // The raw exporter rectangle remains in the session import report.
                // A verified recovered rectangle is expressed in the staged image's
                // actual coordinate space, and applies only to its own person.
                for (const item of group)
                {
                    if (!item.consolidated || !item.plan?.recoveredPosition) continue;
                    const person = peopleByXref.get(gedcomImplicitPortraitOwner(item.reference));
                    const region = gedcomPhotoFaceRegion(item.plan.recoveredPosition, photo);
                    if (person && region) regions.set(person.id, region);
                }
                const validRegions = Object.fromEntries([...regions].filter(([, region]) => region));
                if (Object.keys(validRegions).length) media.get(file).personRegions = validRegions;
            }
            for (const link of supportedLinks)
            {
                const person = personFor(link);
                if (!person) continue;
                if (link.object.children.some(child => child.tag === '_PRIM' && child.value.trim().toUpperCase() === 'Y')
                    || (myHeritage && (gedcomPhotoField(link, '_PRIM').toUpperCase() === 'Y'
                        || gedcomPhotoField(link, '_PERSONALPHOTO').toUpperCase() === 'Y')))
                    addPrimary(primaryPhotos, person, id);
                else if (myHeritage && media.get(file).personRegions?.[person.id]
                    && gedcomPhotoField(link, '_PRIM_CUTOUT').toUpperCase() === 'Y')
                    addPrimary(regionPrimaryPhotos, person, id);
            }
        }
        else
        {
            const id = projectId + '-archive-' + (archiveFiles.length + 1);
            const extension = archiveDocumentExtension(file.name);
            const kind = photo ? 'img' : extension === 'pdf' ? 'pdf' : extension === 'csv' ? 'sheet' : 'doc';
            archiveFiles.push({ id, projectId, folderId: null, name: file.name, kind,
                type: photo ? 'Image' : extension.toUpperCase(), mimeType: photo?.mimeType || file.type, sizeBytes: file.size,
                favorite: false, description: title || '', previewUrl: photo?.src || '',
                linkedPersonIds: personIds, linkedEventIds: eventIds, linkedNoteIds: [],
                documentPlaceId: null, linkedPlaceIds: [], addedAt: importedAt, updatedAt: importedAt });
            attachmentAssets.set(id, blob || file);
        }
        for (const link of supportedLinks)
        {
            used.add(link.object);
            used.add(link.record);
            used.add(link.file);
            for (const node of [link.object, link.record, link.file])
                for (const child of node.children)
                    if (['TITL', '_PRIM'].includes(child.tag) || (myHeritage && ['_PERSONALPHOTO',
                        '_PHOTO_RIN', '_CUTOUT', '_PARENTRIN', '_PARENTPHOTO', '_POSITION', '_PRIM_CUTOUT'].includes(child.tag))) used.add(child);
        }
        for (const item of group)
        {
            const { reference, entry } = item;
            entry.status = reference.links.every(supported) ? 'Imported' : reference.links.some(supported)
                ? 'Imported with some links skipped' : 'No supported record to link';
            if (photo && !eventIds.length && item.consolidated) entry.status = 'Consolidated portrait crop';
            else if (photo && !eventIds.length && entry.status === 'Imported'
                && (gedcomIsCutout(reference) || gedcomImplicitPortraitOwner(reference)))
                entry.status = 'Imported fallback portrait';
        }
    }

    for (const [person, candidates] of regionPrimaryPhotos)
        if (!primaryPhotos.has(person)) primaryPhotos.set(person, candidates);
    const provenCutoutPairsByPerson = new Map();
    if (myHeritage)
    {
        for (const [cutoutKey, { parentKey, owners }] of provenCutoutParents)
        {
            const cutoutId = mediaIdByRefKey.get(cutoutKey);
            const parentId = mediaIdByRefKey.get(parentKey);
            if (!cutoutId || !parentId || cutoutId === parentId) continue;
            for (const ownerXref of owners)
            {
                const ownerPerson = peopleByXref.get(ownerXref);
                if (!ownerPerson) continue;
                const pairs = provenCutoutPairsByPerson.get(ownerPerson) || [];
                pairs.push({ cutoutId, parentId });
                provenCutoutPairsByPerson.set(ownerPerson, pairs);
            }
        }
    }
    for (const [person, candidates] of primaryPhotos)
    {
        if (candidates.size === 1)
        {
            person.primaryPhotoId = candidates.values().next().value;
            if (myHeritage) person.primaryPhotoCrop = null;
        }
        else if (myHeritage && candidates.size === 2)
        {
            const matching = (provenCutoutPairsByPerson.get(person) || [])
                .filter(pair => candidates.has(pair.cutoutId) && candidates.has(pair.parentId));
            if (matching.length === 1)
            {
                person.primaryPhotoId = matching[0].cutoutId;
                person.primaryPhotoCrop = null;
            }
        }
    }

    const localObjectNodes = new Set();
    const localFileNodes = new Set();
    for (const reference of references.values())
    {
        if (/^[a-z][a-z\d+.-]*:\/\//i.test(reference.value)) continue;
        for (const link of reference.links)
        {
            localObjectNodes.add(link.object);
            localObjectNodes.add(link.record);
            localFileNodes.add(link.file);
        }
    }
    const pushBoundedLine = (target, line) =>
    {
        if (target.lines.length < 3 && !target.lines.includes(line)) target.lines.push(line);
    };
    const seenRemoteObjects = new Set();
    const seenLocalFiles = new Set();
    const remoteBuckets = new Map();
    const onlinePhotoTags = { obje: { tag: 'OBJE', count: 0, lines: [] }, file: { tag: 'FILE', count: 0, lines: [] } };
    const localAttachmentTags = { obje: { tag: 'OBJE', count: 0, lines: [] }, file: { tag: 'FILE', count: 0, lines: [] } };

    function account(node, parent)
    {
        checkDeadline();
        if ((!parent && node.tag === 'SUBM') || node.tag === 'RESI') return;
        if (node.tag === 'OBJE')
        {
            const pointer = /^@[^@]+@$/.test(node.value.trim()) ? parsed.xrefs.get(node.value.trim()) : null;
            const record = pointer?.tag === 'OBJE' ? pointer : node;
            const fileNodes = record.children.filter(child => child.tag === 'FILE');
            const remoteFiles = fileNodes.filter(file => /^https?:\/\//i.test(file.value.trim()));
            if (remoteFiles.length && remoteFiles.length === fileNodes.length)
            {
                const recordSeen = seenRemoteObjects.has(record);
                if (node === record && recordSeen) return;
                seenRemoteObjects.add(record);
                for (const file of remoteFiles)
                {
                    const url = file.value.trim();
                    if (myHeritage) onlinePhotos.add(url);
                    if (gedcomEligibleOnlinePhotoUrl(url, parsed.exporter))
                    {
                        if (!used.has(node)) { onlinePhotoTags.obje.count++; pushBoundedLine(onlinePhotoTags.obje, node.line); }
                        if (!recordSeen && !used.has(file)) { onlinePhotoTags.file.count++; pushBoundedLine(onlinePhotoTags.file, file.line); }
                        continue;
                    }
                    const kind = gedcomRemoteMediaKind(record, file, url);
                    const bucket = remoteBuckets.get(kind) || {
                        kind, urls: new Set(), references: 0, exporter: parsed.exporter,
                        obje: { tag: 'OBJE', count: 0, lines: [] },
                        file: { tag: 'FILE', count: 0, lines: [] }
                    };
                    bucket.urls.add(url);
                    bucket.references++;
                    if (!used.has(node)) { bucket.obje.count++; pushBoundedLine(bucket.obje, node.line); }
                    if (!recordSeen && !used.has(file)) { bucket.file.count++; pushBoundedLine(bucket.file, file.line); }
                    remoteBuckets.set(kind, bucket);
                }
                return;
            }
            if (localObjectNodes.has(node) || (pointer && localObjectNodes.has(record)))
            {
                if (!used.has(node)) { localAttachmentTags.obje.count++; pushBoundedLine(localAttachmentTags.obje, node.line); }
                for (const file of fileNodes)
                {
                    if (localFileNodes.has(file) && !used.has(file) && !seenLocalFiles.has(file))
                    {
                        seenLocalFiles.add(file);
                        localAttachmentTags.file.count++;
                        pushBoundedLine(localAttachmentTags.file, file.line);
                    }
                }
                return;
            }
        }
        const technical = ['_UID', '_UPD', 'RIN', 'EMAIL', 'AGE', 'QUAY', '_FILESIZE', '_PHOTO_RIN'].includes(node.tag)
            || (familio && node.tag === '_FAMILIO_GUID' && parent?.tag === 'PLAC')
            || (node.tag === 'FORM' && ['OBJE', 'FILE'].includes(parent?.tag));
        if (!used.has(node) && !technical) warn(node.tag, node.line, 'skipped', node.value);
        for (const child of node.children) account(child, node);
    }
    for (const node of parsed.roots) account(node);

    const people = [...peopleByXref.values()];
    const families = [...familiesByXref.values()];
    if (!people.length) throw new GedcomImportError('The GEDCOM file contains no people.');
    const unresolvedCoordinateEvidence = new Set([...conflictingPlaces, ...invalidCoordinatePlaces]);
    const placeRecords = consolidateGedcomPlaces([...places.values()], unresolvedCoordinateEvidence, people, families, [...notes.values()], checkDeadline,
        place => warn('PLAC', placeSourceLines.get(place), 'place-coordinates-conflict', place.name));
    const sourceLinkedNoteIds = new Set([...sourceLinks.values()]
        .filter(link => link.targetType === 'note')
        .map(link => link.targetId));
    const urlOnlySources = new Map();
    const convertedNoteKeys = new Set();
    for (const [key, note] of notes)
    {
        checkDeadline();
        const meta = noteNormalizationMeta.get(note);
        if (!meta || meta.ineligible || !meta.urlInfo || sourceLinkedNoteIds.has(note.id)
            || note.bodyDelta || note.bodyFormat || note.favorite || note.archived
            || note.tags.length || note.checklist.length
            || note.linkedPhotoIds.length || note.linkedArchiveFileIds.length || note.relatedNoteIds.length
            || !(note.linkedPersonIds.length || note.linkedEventIds.length || note.linkedPlaceIds.length)) continue;
        let source = urlOnlySources.get(meta.urlInfo.url);
        if (!source)
        {
            source = {
                id: projectId + '-source-' + (sources.size + 1),
                projectId,
                title: meta.urlInfo.title,
                category: 'online',
                providedBy: '',
                reference: '',
                url: meta.urlInfo.url,
                placeId: null,
                accessedDate: '',
                notes: '',
                favorite: false,
                createdAt: importedAt,
                updatedAt: importedAt
            };
            urlOnlySources.set(meta.urlInfo.url, source);
            sources.set('url-note:' + meta.urlInfo.url, source);
        }
        for (const personId of note.linkedPersonIds) linkSource(source.id, 'person', personId);
        for (const eventId of note.linkedEventIds) linkSource(source.id, 'event', eventId);
        for (const placeId of note.linkedPlaceIds) linkSource(source.id, 'place', placeId);
        convertedNoteKeys.add(key);
    }
    for (const key of convertedNoteKeys) notes.delete(key);
    const records = { people, families, places: placeRecords, media: [...media.values()], notes: [...notes.values()], archiveFiles,
        sources: [...sources.values()], sourceLinks: [...sourceLinks.values()], albums: [], noteCollections: [] };
    // Create ordinary project-owned containers only for final imported records.
    // This runs on each detached draft, not on live collections or raw file
    // references, so missing files, consolidated crops and citation-only
    // evidence cannot create empty containers or accumulate memberships.
    if (records.media.length)
    {
        const album = { id: projectId + '-album-imported', projectId,
            name: t('Imported'), description: '', createdAt: importedAt };
        records.albums.push(album);
        for (const photo of records.media)
        {
            checkDeadline();
            photo.albumIds.push(album.id);
        }
    }
    if (records.notes.length)
    {
        const collection = { id: projectId + '-note-col-imported', projectId,
            name: t('Imported'), description: '' };
        records.noteCollections.push(collection);
        for (const note of records.notes)
        {
            checkDeadline();
            note.collectionIds.push(collection.id);
        }
    }
    const draft = prepareProjectDraft({ ...project, defaultPersonId: people[0].id }, records);
    if (draft.errors.length) return { errors: draft.errors };
    // prepareProjectDraft clones records; attach provenance only to the
    // validated draft objects that are actually committed.
    if (importedRelativeDeathIds.size)
        for (const person of draft.records.people)
            for (const attribute of person.attributes || [])
                if (importedRelativeDeathIds.has(attribute.id))
                    importedRelativeDeathFactTypes.set(attribute, attribute.type);
    const distinctFilesFound = new Set([...matches].filter(([, match]) => match.found)
        .map(([key, match]) => match.file || key)).size;
    let onlineFailedCount = 0;
    for (const entry of attachmentReport)
    {
        const isOnlineEntry = /^https?:\/\//i.test(entry.name);
        if (entry.status.startsWith('Imported') || entry.status === 'Consolidated portrait crop') onlinePhotos.delete(entry.name);
        else if (isOnlineEntry) onlineFailedCount++;
        if (entry.name.startsWith('https://sites-cf.mhcache.com/'))
            entry.name = new URL(entry.name).pathname.split('/').at(-1) || t('Photo');
    }
    const remoteAttachments = [...remoteBuckets.values()].map(bucket => ({
        kind: bucket.kind,
        count: bucket.urls.size,
        references: bucket.references,
        exporter: bucket.exporter,
        tags: [bucket.obje, bucket.file].filter(item => item.count > 0)
    }));
    const unsupportedRemoteCount = remoteAttachments.reduce((total, item) => total + item.count, 0);
    const onlinePhotoLines = [onlinePhotoTags.obje, onlinePhotoTags.file].filter(item => item.count > 0);
    const localAttachmentLines = {
        obje: localAttachmentTags.obje,
        file: localAttachmentTags.file
    };
    return { ...draft, warnings: [...warnings.values()], attachmentReport, attachmentAssets, distinctFilesFound,
        onlinePhotoCount: onlinePhotos.size, remoteAttachments, onlinePhotoLines, localAttachmentLines,
        onlineFailedCount, unsupportedRemoteCount, exporter: parsed.exporter,
        // Transient import metadata for #491; never write to canonical Places.
        placeCoordinateReviewIds: [...unresolvedCoordinateEvidence].filter(place => !place.coordinates).map(place => place.id) };
}


function gedcomDraftMetadata(name)
{
    const now = new Date().toISOString();
    const occupied = new Set(PROJECT_OWNED_COLLECTIONS.flatMap(key => (sampleData[key] || []).map(record => record.id)));
    const base = uniqueProjectId();
    let id = base;
    let suffix = 2;
    while (sampleData.projects.some(project => project.id === id)
        || [...occupied].some(recordId => recordId.startsWith(id + '-')))
        id = base + '-ged-' + suffix++;
    return { id, name, desc: '', createdAt: now, modifiedAt: now, status: 'Local project', cover: 'paper' };
}

function commitGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return commitGedcomImportWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'gedcomCommit', () => commitGedcomImportWithDiagnosticsBody(...args));
}

function commitGedcomImportWithDiagnosticsBody(draft, report = gedcomImportReport(draft))
{
    const projectId = draft.project.id;
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Projects');
    if (trace)
    {
        appPerf.count(trace, 'projectPeople', draft.records.people.length);
        appPerf.count(trace, 'projectFamilies', draft.records.families.length);
    }
    const previous = { projects: sampleData.projects, activity: sampleData.activity };
    const next = {
        projects: [...sampleData.projects, draft.project],
        activity: [...(sampleData.activity || []), {
            id: `gedcom-import:${projectId}`,
            projectId,
            special: true,
            type: 'gedcom-import',
            category: 'project',
            action: 'imported',
            module: 'Family Tree',
            targetId: projectId,
            targetType: 'project',
            labelSnapshot: draft.project.name,
            meta: { peopleCount: draft.records.people.length },
            title: 'GEDCOM imported',
            detail: 'View GEDCOM import report',
            occurredAt: new Date().toISOString(),
            provenance: 'session'
        }]
    };
    const previousState = { ...state, treeProjectViews: structuredClone(state.treeProjectViews) };
    let previousContinuation;
    try { previousContinuation = localStorage.getItem(PROJECT_CONTINUATION_STORAGE_KEY); }
    catch (_error) {}
    for (const [key, records] of Object.entries(draft.records))
    {
        previous[key] = sampleData[key];
        next[key] = [...(sampleData[key] || []), ...records];
    }
    try
    {
        Object.assign(sampleData, next);
        gedcomImportReports.set(projectId, report);
        for (const [id, blob] of draft.attachmentAssets) archiveDocumentBytes.set(id, blob);
        const activate = () => activateProject(projectId, { moduleName: 'Family Tree' });
        const activated = withoutProjectReadModelRetention(activate);
        if (!activated) throw new Error('Project activation failed');
    }
    catch (error)
    {
        const viewChanged = state.currentProjectId !== previousState.currentProjectId
            || state.activeModule !== previousState.activeModule;
        for (const id of draft.attachmentAssets.keys()) archiveDocumentBytes.delete(id);
        gedcomImportReports.delete(projectId);
        Object.assign(sampleData, previous);
        Object.assign(state, previousState);
        disposeProjectReadModel();
        setProjectReadModelActive(state.projectOpen ? state.currentProjectId : null);
        try
        {
            if (previousContinuation === null) localStorage.removeItem(PROJECT_CONTINUATION_STORAGE_KEY);
            else if (previousContinuation !== undefined)
                localStorage.setItem(PROJECT_CONTINUATION_STORAGE_KEY, previousContinuation);
        }
        catch (_error) {}
        if (viewChanged)
        {
            const openerId = modalReturnFocus?.id;
            render();
            if (openerId && !modalReturnFocus?.isConnected)
                modalReturnFocus = document.getElementById(openerId);
        }
        throw error;
    }
    markPrototypeSessionEdited();
    setProjectReadModelActive(projectId);
}

const gedcomImportReports = new Map();

// Automatic import matching has its own conservative evidence gate. Manual
// autocomplete and saved names retain their existing behavior.
const GEDCOM_PLACE_LOOKUP_LIMIT = 150;
function gedcomMatchKey(value)
{
    // Remove Latin diacritics for matching without transliterating scripts or
    // collapsing distinct Cyrillic letters (e.g. й and и).
    return placeContextKey(value).replace(/\p{Script=Latin}\p{Mark}*/gu, letter =>
        letter.normalize('NFD').replace(/\p{Mark}/gu, ''))
        .replace(/ł/g, 'l').replace(/ё/g, 'е');
}

// Explicit settlement-type evidence is separate from the cleaned query.
// Geoapify's broad result_type=city is not itself a precise OSM type.
function gedcomSettlementHint(value)
{
    const text = String(value || '').normalize('NFKC').trim();
    const prefixes = [
        [/^(?:г\.|гор\.|город|місто|м\.)\s*/iu, ['city','town']],
        [/^(?:с\.|сел\.|село)\s*/iu, ['village']],
        [/^(?:дер\.|д\.|деревня)\s*/iu, ['village','hamlet']],
        [/^(?:хут\.|хутор|хутір)\s*/iu, ['hamlet','farm','isolated_dwelling']],
        [/^(?:пгт\.?|смт\.?|селище міського типу|пос[её]лок городского типа)\s+/iu, ['town']],
        [/^(?:пос\.|пос[её]лок|селище|станица)\s*/iu, ['town','village','hamlet']]
    ];
    for (const [pattern, types] of prefixes)
    {
        // Full words must end at a word boundary (Cyrillic-aware), unlike
        // dotted abbreviations which may be adjacent to the name.
        const match = pattern.exec(text);
        if (match && (/\s$|\.$/u.test(match[0]) || match[0].length === text.length))
            return { primary: text.slice(match[0].length).trim(), types };
    }
    return { primary: text, types: [] };
}

// Bounded, explicit administrative aliases, not a dictionary of cities.
// Exact named regions can supply independent country evidence. Unknown or
// ambiguous regions remain unclassified rather than inferred from script.
const GEDCOM_REGION_ALIASES = [
    ['GB-SCT', ['Scotland','Шотландия','Шотландія','GB-SCT']],
    ['GB-WLS', ['Wales','Уэльс','Уельс','Cymru','GB-WLS']],
    ['GB-ENG', ['England','Англия','Англія','GB-ENG']],
    ['GB-NIR', ['Northern Ireland','Северная Ирландия','Північна Ірландія','GB-NIR']],
    ['UA-59', ['Сумская область','Сумська область','Sumy Oblast','Sumy Region','Sumska oblast','UA-59']],
    ['UA-63', ['Харьковская область','Харківська область','Kharkiv Oblast','Kharkiv Region','Kharkov Oblast','Kharkivska oblast','UA-63']],
    ['PL-18', ['Podkarpackie','Podkarpackie Voivodeship','Województwo podkarpackie','Subcarpathian Voivodeship','Подкарпатское воеводство','PL-18']],
    ['RU-ULY', ['Ульяновская область','Ulyanovsk Oblast','Ulyanovsk Region','RU-ULY']],
    ['PL-14', ['Mazowieckie','Mazowieckie Voivodeship','Województwo mazowieckie','Masovian Voivodeship','Мазовецкое воеводство','PL-14']]
];

// Bounded comparison-only transliteration and established multilingual
// exonyms. An exonym never supplies country context to the input itself.
const GEDCOM_CYRILLIC_LATIN = Object.freeze({
    а:'a', б:'b', в:'v', г:'g', ґ:'g', д:'d', е:'e', ё:'e', є:'ye', ж:'zh',
    з:'z', и:'i', і:'i', ї:'yi', й:'y', к:'k', л:'l', м:'m', н:'n', о:'o',
    п:'p', р:'r', с:'s', т:'t', у:'u', ў:'u', ф:'f', х:'kh', ц:'ts',
    ч:'ch', ш:'sh', щ:'shch', ъ:'', ы:'y', ь:'', э:'e', ю:'yu', я:'ya'
});
const GEDCOM_LOCALITY_EXONYMS = [
    ['RU', ['Москва','Moscow','Moskva','Moskou']],
    ['RU', ['Екатеринбург','Yekaterinburg','Ekaterinburg']],
    ['MD', ['Кишинёв','Chișinău','Chisinau','Kishinev','Kishinyov']],
    ['UA', ['Сумы','Суми','Sumy','Sumi']],
    ['UA', ['Киев','Київ','Kyiv','Kiev']],
    ['UA', ['Харьков','Харків','Kharkiv','Kharkov']],
    ['UA', ['Львов','Львів','Lviv','Lvov','Lwów']],
    ['UA', ['Одесса','Одеса','Odesa','Odessa']],
    ['BY', ['Минск','Мінск','Minsk']],
    ['PL', ['Варшава','Warsaw','Warszawa']],
    ['PL', ['Краков','Kraków','Cracow']],
    ['DE', ['Мюнхен','München','Munich']],
    ['AT', ['Вена','Wien','Vienna']],
    ['RO', ['Бухарест','București','Bucharest']]
].map(([country, names]) => [country, new Set(names.map(gedcomMatchKey))]);

function gedcomLatinKey(value)
{
    return Array.from(gedcomMatchKey(value), letter => GEDCOM_CYRILLIC_LATIN[letter] ?? letter).join('');
}

// A bounded comparison for spelling variants, never a stored-name rewrite.
// Ukrainian place names often differ from Russian forms by a single vowel
// in addition to transliteration conventions (й/i/y, і/i).
function gedcomVariantNameKey(value)
{
    return gedcomLatinKey(value).replace(/y/g, 'i');
}

function gedcomOneEditApart(a, b)
{
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length)
    {
        if (a[i] === b[j]) { i++; j++; continue; }
        if (++edits > 1) return false;
        if (a.length >= b.length) i++;
        if (b.length >= a.length) j++;
    }
    return edits + a.length - i + b.length - j <= 1;
}

function gedcomNameEvidence(left, right, country)
{
    const a = gedcomMatchKey(left), b = gedcomMatchKey(right);
    if (!a || !b) return '';
    if (a === b) return 'literal';
    if (GEDCOM_LOCALITY_EXONYMS.some(([code, names]) => code === country && names.has(a) && names.has(b)))
        return 'alias';
    const crossScript = (/\p{Script=Cyrillic}/u.test(a) && /^[\p{Script=Latin}\p{Mark}\s'-]+$/u.test(b))
        || (/\p{Script=Cyrillic}/u.test(b) && /^[\p{Script=Latin}\p{Mark}\s'-]+$/u.test(a));
    if (crossScript && gedcomLatinKey(a).length >= 4 && gedcomLatinKey(a) === gedcomLatinKey(b))
        return 'transliteration';
    const first = gedcomVariantNameKey(a), second = gedcomVariantNameKey(b);
    if (crossScript && first.length >= 5 && first === second) return 'variant';
    if (country === 'UA' && /\p{Script=Cyrillic}/u.test(a + b)
        && /^[a-z]+$/.test(first) && /^[a-z]+$/.test(second)
        && Math.min(first.length, second.length) >= 7
        && first.slice(0, 3) === second.slice(0, 3) && gedcomOneEditApart(first, second)) return 'variant';
    return '';
}

function gedcomExpandAdmin(value)
{
    return String(value || '').normalize('NFKC')
        .replace(/(\s)обл\.?$/iu, '$1область')
        .replace(/(\s)р[\s-]?(?:он|н)\.?$/iu, '$1район');
}

function gedcomAdminTextKey(value)
{
    return gedcomMatchKey(value)
        .replace(/(?:\s+)(?:обл\.?|область)$/u, ' область')
        .replace(/(?:\s+)(?:р[\s-]?н\.?|р[\s-]?он\.?|район)$/u, ' район')
        .replace(/\s+(?:oblast|region)$/u, ' region');
}

const GEDCOM_REGION_KEYS = new Map(GEDCOM_REGION_ALIASES.flatMap(([code, aliases]) =>
    aliases.map(alias => [gedcomAdminTextKey(alias), code])));

function gedcomRegionCode(value)
{
    return GEDCOM_REGION_KEYS.get(gedcomAdminTextKey(value)) || '';
}

function gedcomAdminKey(value)
{
    return gedcomRegionCode(value) || gedcomAdminTextKey(value);
}

function gedcomAdminComparison(value)
{
    const text = gedcomAdminTextKey(value);
    const match = /^(.*)\s+(область|район|region|district|county|raion|rayon)$/u.exec(text);
    if (!match) return null;
    const kind = ['область','region'].includes(match[2]) ? 'region' : 'district';
    let stem = match[1];
    if (/\p{Script=Cyrillic}/u.test(stem))
        stem = stem.replace(/(?:ская|ский|ское|ській|ський|ська|ське)$/u, 'ск');
    stem = gedcomLatinKey(stem).replace(/(?:skiy|skii|sky|skaya|skaja)$/u, 'sk');
    return { kind, stem };
}

function gedcomAdminEquivalent(left, right)
{
    if (gedcomAdminKey(left) === gedcomAdminKey(right)) return true;
    const a = gedcomAdminComparison(left), b = gedcomAdminComparison(right);
    return Boolean(a && b && a.kind === b.kind && a.stem.length >= 4 && a.stem === b.stem);
}

function gedcomAdministrativePart(value)
{
    return Boolean(gedcomRegionCode(value)) || /^(?:республика|область|край|район|округ|воеводство|powiat|województwo)\s+/iu.test(value.trim()) || /(?:\b(?:oblast|province|county|district|region|governorate|voivodeship|prefecture|republic|state)\b|(?:^|\s)(?:обл\.?|область|губерния|уезд|р[\s-]?н\.?|р[\s-]?он\.?|район|край|республика|округ|воеводство|повіт|województwo|powiat)$)/iu.test(value.trim());
}

function gedcomLookupContext(place)
{
    const context = placeContext(place);
    const historical = /(?:\b(?:empire|governorate|uezd|guberniya|prussia)\b|губерн|уезд|импери|воеводство\s+истор)/iu;
    if (historical.test(place.name) || context.countryId.startsWith('history:'))
        return { reason: 'historical-context' };
    const countries = new Set(context.countryId ? [context.countryId] : []);
    const parts = [];
    for (const part of context.parts)
    {
        const alias = /^(.*?)\s*\(([^()]*)\)\s*\.?$/.exec(part);
        const country = placeCountryToken(part);
        if (country) { countries.add(country); continue; }
        if (alias)
        {
            const left = placeCountryToken(alias[1]), right = placeCountryToken(alias[2]);
            if (left && left === right) { countries.add(left); continue; }
            return { reason: 'ambiguous-hierarchy' };
        }
        if (/[()[\]"]/u.test(part) || !/\p{L}/u.test(part)) return { reason: 'ambiguous-hierarchy' };
        if (placeContext({ name: part }).nonSettlement) return { reason: 'nonsettlement' };
        parts.push(part);
        const region = gedcomRegionCode(part);
        if (region) countries.add(region.slice(0,2));
    }
    if ([...countries].some(country => country.startsWith('history:'))) return { reason: 'historical-context' };
    if (context.ambiguousCountry || countries.size > 1) return { reason: 'conflicting-country' };
    if (!parts.length) return { reason: 'country-only' };
    // Prefer the usual settlement-first order, but a leading recognized
    // administrative component can be reversed when only one locality remains.
    const localityIndices = parts.map((part,index) => gedcomAdministrativePart(part) ? -1 : index).filter(index => index >= 0);
    if (!localityIndices.length) return { reason: 'administrative-only' };
    let index = 0;
    if (gedcomAdministrativePart(parts[0]))
    {
        if (localityIndices.length !== 1) return { reason: 'ambiguous-hierarchy' };
        index = localityIndices[0];
    }
    const hint = gedcomSettlementHint(parts[index]);
    const primary = hint.primary;
    if (placeContext({ name: primary }).nonSettlement) return { reason: 'nonsettlement' };
    if (!primary || !/\p{L}{2}/u.test(primary) || gedcomAdministrativePart(primary))
        return { reason: 'insufficient-name' };
    const country = countries.values().next().value || '';
    const admin = parts.filter((_, i) => i !== index);
    const language = /\p{Script=Cyrillic}/u.test(primary) ? 'ru' : 'en';
    const query = [primary, ...admin.map(gedcomExpandAdmin), country ? placeCountryLabel(country, language) : ''].filter(Boolean).join(', ');
    if (query.length > 200) return { reason: 'query-too-long' };
    return { primary, country, admin, language, query, types: hint.types };
}

function gedcomPlaceLookupPlan(draft)
{
    const review = new Set(draft.placeCoordinateReviewIds || []);
    const usage = new Map();
    const count = id => { if (id) usage.set(id, (usage.get(id) || 0) + 1); };
    for (const event of draft.records.events || []) count(event.placeId);
    for (const person of draft.records.people || [])
    {
        count(person.birth?.placeId); count(person.death?.placeId);
        for (const fact of person.attributes || []) count(fact.placeId);
    }
    const candidates = [], diagnostics = [], stats = { existing: 0, ineligible: 0 };
    for (const place of draft.records.places)
    {
        if (placeHasCoordinates(place))
        {
            stats.existing++;
            diagnostics.push({ id: place.id, reason: 'existing-coordinates' });
            continue;
        }
        const context = review.has(place.id) ? { reason: 'source-coordinate-review' } : gedcomLookupContext(place);
        if (context.reason)
        {
            stats.ineligible++;
            diagnostics.push({ id: place.id, reason: context.reason });
            continue;
        }
        candidates.push({ id: place.id, ...context, weight: usage.get(place.id) || 0 });
    }
    candidates.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id, 'en', { numeric: true }));
    return { candidates, diagnostics, ...stats };
}

// Strict verification is retained for identity-based merges, not for placement.
function gedcomVerifiedPlaceMatch(plan, result)
{
    const reject = reason => ({ point: null, reason });
    if (result.status !== 'results') return reject(result.status);
    if (result.truncated) return reject('truncated-candidates');
    const admin = plan.admin || [];
    const types = plan.types || [];
    const eligible = [], competitors = [];
    let failure = 'no-exact-name', unresolved = false;
    for (const candidate of result.candidates)
    {
        const nameEvidence = (candidate.names || []).map(value => gedcomNameEvidence(plan.primary,
            gedcomSettlementHint(value).primary, candidate.countryCode)).filter(Boolean);
        if (!nameEvidence.length) continue;
        if (!candidate.countryCode || !PLACE_COUNTRY_CODES.has(candidate.countryCode))
        { unresolved = true; failure = 'missing-country-evidence'; continue; }
        if (plan.country && candidate.countryCode !== plan.country)
        { failure = 'conflicting-country'; continue; }
        if (types.length && candidate.typeReliable !== false && candidate.type && !types.includes(candidate.type))
        { failure = 'incompatible-settlement-type'; continue; }
        const context = candidate.admin || [];
        if (!admin.every(value => context.some(other => gedcomAdminEquivalent(value, other))))
        { competitors.push(candidate); failure = 'conflicting-or-missing-admin'; continue; }
        if (!['city','town','village','hamlet','isolated_dwelling','farm'].includes(candidate.type)
            || !candidate.coordinates || typeof candidate.coordinates.lat !== 'number'
            || typeof candidate.coordinates.lng !== 'number'
            || !validLatitude(candidate.coordinates.lat) || !validLongitude(candidate.coordinates.lng)
            || (types.length && candidate.typeReliable === false && !types.includes(candidate.type)))
        { unresolved = true; failure = 'missing-type-or-coordinate-evidence'; continue; }
        const identical = eligible.find(other => (candidate.identities || []).some(id => (other.identities || []).includes(id)));
        if (identical)
        {
            if (identical.coordinates.lat !== candidate.coordinates.lat || identical.coordinates.lng !== candidate.coordinates.lng)
            { unresolved = true; failure = 'conflicting-candidate-coordinates'; }
        }
        else eligible.push(candidate);
    }
    if (eligible.length > 1) return reject('competing-matches');
    if (unresolved) return reject(failure);
    if (!eligible.length) return reject(failure);
    const selected = eligible[0];
    for (const competitor of competitors)
    {
        // A namesake may be ruled out only by contradictory comparable
        // administrative evidence, not missing context or a translation gap.
        const contradicts = ['regionNames', 'countyNames'].some(field =>
        {
            const expected = (selected[field] || []).map(gedcomAdminKey).filter(Boolean);
            const other = (competitor[field] || []).map(gedcomAdminKey).filter(Boolean);
            return expected.some(value => admin.some(item => gedcomAdminEquivalent(item, value))) && other.length
                && !expected.some(value => other.some(item => gedcomAdminEquivalent(value, item)))
                && (expected.some(value => /^[A-Z]{2}-/u.test(value)) && other.some(value => /^[A-Z]{2}-/u.test(value))
                    || expected.some(value => !/^[A-Z]{2}-/u.test(value) && (
                        /\p{Script=Latin}/u.test(value) && other.some(item => !/^[A-Z]{2}-/u.test(item) && /\p{Script=Latin}/u.test(item))
                        || /\p{Script=Cyrillic}/u.test(value) && other.some(item => /\p{Script=Cyrillic}/u.test(item)))));
        });
        if (!contradicts) return reject('competing-matches');
    }
    // Unique compatible candidates still need affirmative evidence. Scores
    // are complementary, not mandatory twins; missing optional metadata is
    // not a contradiction. A low available score remains a negative signal.
    const contextual = Boolean(plan.country || admin.length);
    const strongContext = Boolean(plan.country && admin.length);
    const scores = [selected.confidence, selected.cityConfidence].filter(value => typeof value === 'number' && Number.isFinite(value));
    const threshold = strongContext ? .65 : contextual ? .75 : .85;
    const identity = (selected.identities || []).length > 0;
    const exactOrAlias = selected.names.some(value => ['literal','alias'].includes(
        gedcomNameEvidence(plan.primary, gedcomSettlementHint(value).primary, selected.countryCode)));
    const corroboratedWithoutScore = identity && selected.typeReliable !== false && exactOrAlias
        && (contextual || types.length > 0);
    if (scores.some(value => value < .60)
        || (scores.length ? Math.max(...scores) < threshold : !corroboratedWithoutScore)
        || (!contextual && (!identity || (!exactOrAlias && !scores.length)))
        || (!exactOrAlias && !contextual && selected.typeReliable === false)
        || (!plan.country && !identity))
        return reject('weak-confidence');
    return { point: { ...selected.coordinates }, reason: 'assigned',
        identity: { ids: [...(selected.identities || [])], country: selected.countryCode, names: [...selected.names] } };
}

function gedcomAdminConflict(expected, candidate)
{
    const code = gedcomRegionCode(expected);
    const parsed = gedcomAdminComparison(expected);
    const kind = code ? 'region' : parsed?.kind;
    if (!kind) return false; // Unknown hierarchy is incomplete, not contradictory.
    const structured = kind === 'region' ? candidate.regionNames : candidate.countyNames;
    const comparable = (structured || []).filter(value =>
        gedcomRegionCode(value) || /^[A-Z]{2}-[A-Z0-9]+$/u.test(value)
        || gedcomAdminComparison(value)?.kind === kind);
    if (!comparable.length || comparable.some(value => gedcomAdminEquivalent(expected, value))) return false;
    // Do not equate an untranslated region label with contrary evidence.
    const expectedKey = gedcomAdminKey(expected);
    return comparable.some(value =>
    {
        const otherKey = gedcomAdminKey(value);
        if (/^[A-Z]{2}-/u.test(expectedKey) && /^[A-Z]{2}-/u.test(otherKey)) return expectedKey !== otherKey;
        const other = gedcomAdminComparison(value);
        if (parsed && other)
        {
            // Distinct names in the same script are contradictory. For a
            // cross-script district, tolerate an uncertain transliteration.
            return /\p{Script=Cyrillic}/u.test(expected) === /\p{Script=Cyrillic}/u.test(value)
                || (parsed.stem.length >= 4 && other.stem.length >= 4
                    && parsed.stem.slice(0, 3) !== other.stem.slice(0, 3));
        }
        return false;
    });
}

function gedcomEvaluatePlaceMatch(plan, result)
{
    const reject = (reason, candidate = null) => ({ point: null, reason,
        detail: candidate ? gedcomMatchDetail(candidate, 'rejected') : null });
    if (result.status !== 'results') return reject(result.status);
    const admin = plan.admin || [], types = plan.types || [];
    const plausible = [], providerOnly = [];
    let failure = 'no-exact-name', failedCandidate = null;
    const fail = (reason, candidate) => { if (!failedCandidate) { failure = reason; failedCandidate = candidate; } };
    for (const candidate of result.candidates || [])
    {
        const names = candidate.names || [];
        const evidence = names.map(value => gedcomNameEvidence(plan.primary,
            gedcomSettlementHint(value).primary, candidate.countryCode)).filter(Boolean);
        if (!candidate.countryCode || !PLACE_COUNTRY_CODES.has(candidate.countryCode))
        { fail('missing-country-evidence', candidate); continue; }
        if (plan.country && candidate.countryCode !== plan.country)
        { fail('conflicting-country', candidate); continue; }
        const broadType = candidate.type === 'city' && candidate.typeReliable === false;
        if (types.length && !types.includes(candidate.type) && !broadType)
        { fail('incompatible-settlement-type', candidate); continue; }
        if (!['city','town','village','hamlet','isolated_dwelling','farm'].includes(candidate.type)
            || typeof candidate.coordinates?.lat !== 'number' || typeof candidate.coordinates?.lng !== 'number'
            || !validLatitude(candidate.coordinates.lat) || !validLongitude(candidate.coordinates.lng))
        { fail('missing-type-or-coordinate-evidence', candidate); continue; }
        const context = [...(candidate.admin || []), ...(candidate.regionNames || []), ...(candidate.countyNames || [])];
        const matched = admin.filter(value => context.some(other => gedcomAdminEquivalent(value, other)));
        if (admin.some(value => !matched.includes(value) && gedcomAdminConflict(value, candidate)))
        { fail('conflicting-or-missing-admin', candidate); continue; }
        // Missing hierarchy is tolerable when independent context remains.
        if (admin.length && !matched.length && !plan.country)
        { fail('conflicting-or-missing-admin', candidate); continue; }
        const score = Number.isFinite(candidate.cityConfidence) ? candidate.cityConfidence : candidate.confidence;
        const strongName = evidence.some(value => ['literal','alias','transliteration'].includes(value));
        const entry = { candidate, strongName, evidence: evidence[0] || 'provider',
            completeContext: matched.length === admin.length };
        if (evidence.length) plausible.push(entry);
        // A provider may return a translated name without an alias. Only
        // permit an otherwise unrecognized name when it strongly identifies
        // the settlement and corroborates the supplied geographic context.
        else if (names.length && Number.isFinite(score) && score >= .85
            && (plan.country || matched.length) && entry.completeContext)
            providerOnly.push(entry);
        else fail('no-exact-name', candidate);
    }
    // Provider ordering is intentional: choose the first plausible name
    // match, otherwise the first corroborated provider-only match. Neither
    // a full pool nor additional plausible names veto coordinate assignment.
    const selected = plausible[0] || providerOnly[0];
    if (!selected) return reject(failure, failedCandidate);
    const candidate = selected.candidate;
    const strict = selected.strongName && selected.completeContext && plausible.length === 1
        && providerOnly.length === 0 ? gedcomVerifiedPlaceMatch(plan, result) : null;
    const verified = strict?.identity?.ids?.length && strict.point?.lat === candidate.coordinates.lat
        && strict.point?.lng === candidate.coordinates.lng;
    return { point: { ...candidate.coordinates }, reason: 'assigned',
        identity: verified ? strict.identity : null,
        detail: gedcomMatchDetail(candidate, verified ? 'verified' : 'provisional', selected.evidence) };
}

function gedcomMatchDetail(candidate, selection, evidence = '')
{
    return { selection, evidence, name: candidate.names?.[0] || '',
        confidence: Number.isFinite(candidate.confidence) ? candidate.confidence : null,
        cityConfidence: Number.isFinite(candidate.cityConfidence) ? candidate.cityConfidence : null };
}

function gedcomStrongPlaceMatch(plan, result)
{
    return gedcomEvaluatePlaceMatch(plan, result).point;
}

async function matchGedcomPlaceCoordinates(draft, { signal, onProgress = () => {},
    onMatch = () => {}, onHalt = () => {}, shouldLookup = () => true, concurrency = 1,
    plan = gedcomPlaceLookupPlan(draft),
    lookup = (query, abortSignal, language) => geneographGeocoder.searchImport(query, abortSignal, language) } = {})
{
    const selected = plan.candidates.slice(0, GEDCOM_PLACE_LOOKUP_LIMIT);
    const stats = { existing: plan.existing, ineligible: plan.ineligible, eligible: plan.candidates.length,
        assigned: 0, uncertain: 0, unavailable: 0, budget: 0, stopped: 0, quota: 0, checked: 0, lookups: 0 };
    const coordinates = new Map();
    const diagnostics = [...plan.diagnostics];
    const record = (item, reason, result = null, detail = null) => diagnostics.push({ id: item.id, query: item.query,
        country: item.country, admin: item.admin, types: item.types, reason,
        provider: result?.provider || null, status: result?.status || null,
        candidateCount: result?.candidates?.length ?? 0, truncated: Boolean(result?.truncated), detail });
    for (const item of plan.candidates.slice(GEDCOM_PLACE_LOOKUP_LIMIT)) record(item, 'budget');
    stats.budget = plan.candidates.length - selected.length;
    const cache = new Map();
    let halt = '', next = 0;
    onProgress(0, selected.length);
    const worker = async () =>
    {
        while (next < selected.length)
        {
            const item = selected[next++];
            if (!halt && signal?.aborted) halt = 'stopped';
            if (halt) { stats[halt]++; record(item, halt); continue; }
            if (!shouldLookup(item)) { stats.uncertain++; record(item, 'stale-place'); continue; }
            if (signal?.aborted) { halt = 'stopped'; stats.stopped++; record(item, halt); continue; }
            const key = JSON.stringify([item.query, item.language]);
            if (!cache.has(key))
            {
                stats.lookups++;
                cache.set(key, Promise.resolve().then(() => lookup(item.query, signal, item.language))
                    .catch(() => ({ status: signal?.aborted ? 'stopped' : 'unavailable', candidates: [] })));
            }
            const result = await cache.get(key);
            if (!halt && result.status === 'quota') { halt = 'quota'; onHalt(halt); }
            if (!halt && (signal?.aborted || result.status === 'stopped')) halt = 'stopped';
            if (halt) { stats[halt]++; record(item, halt, result); continue; }
            stats.checked++;
            if (result.status === 'unavailable') { stats.unavailable++; record(item, 'unavailable', result); }
            else
            {
                const { point, reason, identity, detail } = gedcomEvaluatePlaceMatch(item, result);
                record(item, reason, result, detail);
                if (point)
                {
                    coordinates.set(item.id, point);
                    stats.assigned++;
                    onMatch(item, point, identity);
                }
                else stats.uncertain++;
            }
            onProgress(stats.checked, selected.length);
        }
    };
    await Promise.all(Array.from({ length: Math.min(2, Math.max(1, concurrency), selected.length) }, worker));
    return { stats, coordinates, diagnostics };
}

// Session-local jobs never own the import transaction or an active view.
const gedcomPlaceMatchingJobs = new Map();
const gedcomPlaceLookupQueue = [];
let gedcomPlaceLookupsRunning = 0;

function pumpGedcomPlaceLookups()
{
    while (gedcomPlaceLookupsRunning < 2 && gedcomPlaceLookupQueue.length)
    {
        const entry = gedcomPlaceLookupQueue.shift();
        if (entry.signal.aborted) { entry.cancel(); continue; }
        entry.signal.removeEventListener('abort', entry.cancel);
        gedcomPlaceLookupsRunning++;
        Promise.resolve().then(() => entry.signal.aborted ? { status: 'stopped', candidates: [] }
            : entry.lookup(entry.query, entry.signal, entry.language))
            .then(entry.resolve, entry.reject).finally(() =>
            {
                gedcomPlaceLookupsRunning--;
                pumpGedcomPlaceLookups();
            });
    }
}

function queueGedcomPlaceLookup(query, signal, language, lookup)
{
    return new Promise((resolve, reject) =>
    {
        const entry = { query, signal, language, lookup, resolve, reject, cancel: () =>
        {
            const index = gedcomPlaceLookupQueue.indexOf(entry);
            if (index >= 0) gedcomPlaceLookupQueue.splice(index, 1);
            signal.removeEventListener('abort', entry.cancel);
            resolve({ status: 'stopped', candidates: [] });
        } };
        if (signal.aborted) { entry.cancel(); return; }
        gedcomPlaceLookupQueue.push(entry);
        signal.addEventListener('abort', entry.cancel, { once: true });
        pumpGedcomPlaceLookups();
    });
}

function gedcomMatchingInput(place)
{
    return JSON.stringify([place.name, place.alternativeNames, place.coordinates, place.approximateRadiusMeters, place.updatedAt]);
}

function gedcomMatchingJobCurrent(job)
{
    return gedcomPlaceMatchingJobs.get(job.project.id) === job
        && sampleData.projects.some(project => project === job.project)
        && gedcomImportReports.get(job.project.id) === job.report;
}

function gedcomMatchingPlaceCurrent(job, item)
{
    const snapshot = job.snapshots.get(item.id);
    if (!snapshot || job.invalidated.has(item.id) || !gedcomMatchingJobCurrent(job)) return null;
    const place = sampleData.places.find(record => record.id === item.id && record.projectId === job.project.id);
    return place === snapshot.place && place.coordinates === null
        && gedcomMatchingInput(place) === snapshot.input ? place : null;
}

function invalidateGedcomPlaceMatch(place)
{
    const job = place && gedcomPlaceMatchingJobs.get(place.projectId);
    if (job)
    {
        job.invalidated.add(place.id);
        job.verified?.delete(place.id);
    }
    const report = place && gedcomImportReports.get(place.projectId);
    report?.matchingVerified?.delete(place.id);
    const diagnostic = report?.matchingDiagnostics?.find(item => item.id === place.id);
    if (diagnostic) diagnostic.reason = 'stale-place';
}

function cancelGedcomPlaceMatching(projectId, { discard = false } = {})
{
    const job = gedcomPlaceMatchingJobs.get(projectId);
    if (!job) return;
    job.controller.abort();
    if (discard)
    {
        clearTimeout(job.timer);
        job.pending.clear();
        gedcomPlaceMatchingJobs.delete(projectId);
        if (gedcomImportReports.get(projectId) === job.report) gedcomImportReports.delete(projectId);
    }
}

function pruneGedcomPlaceMatchingJobs()
{
    for (const [projectId, job] of gedcomPlaceMatchingJobs)
        if (!gedcomMatchingJobCurrent(job)) cancelGedcomPlaceMatching(projectId, { discard: true });
}

function gedcomMatchingCanApply(job)
{
    // Do not change live records beneath an open editor/merge preview.
    // The import success report is read-only and never holds up enrichment.
    if (typeof document === 'undefined' || typeof modalBackdrop === 'undefined') return true;
    if (state.currentProjectId !== job.project.id) return true;
    return !(modalBackdrop.classList.contains('open') && !modalBackdrop.querySelector('#gedcomResultTitle'))
        && !(typeof placesMapRuntime !== 'undefined' && placesMapRuntime.mode !== 'browse');
}

function applyGedcomMatchingPoint(job, item, point)
{
    const place = gedcomMatchingPlaceCurrent(job, item);
    if (!place || typeof point?.lat !== 'number' || typeof point?.lng !== 'number'
        || !validLatitude(point.lat) || !validLongitude(point.lng)
        || placeHasRadiusValue(place)) return false;
    // The original record passed full detached validation. The only new
    // canonical fields are a validated exact point and ISO timestamp.
    place.coordinates = { lat: point.lat, lng: point.lng };
    place.updatedAt = new Date().toISOString();
    return true;
}

function scheduleGedcomMatchingFlush(job)
{
    if (job.timer != null) return;
    job.timer = setTimeout(() =>
    {
        job.timer = null;
        flushGedcomMatchingJob(job);
    }, 180);
}

function gedcomVerifiedMergePair(left, right, first, second)
{
    if (!left || !right || left === right || left.projectId !== right.projectId
        || !first || !second || !first.identity?.country || first.identity.country !== second.identity?.country
        || !first.identity.ids.some(id => second.identity.ids.includes(id))
        || JSON.stringify(left.coordinates) !== JSON.stringify(right.coordinates)
        || !placeHasCoordinates(left) || !placeHasCoordinates(right)
        || placeHasRadiusValue(left) || placeHasRadiusValue(right)
        || JSON.stringify(left) !== first.saved || JSON.stringify(right) !== second.saved) return false;
    const a = gedcomLookupContext(left), b = gedcomLookupContext(right);
    if (a.reason || b.reason || (a.country && b.country && a.country !== b.country)
        || (a.admin.length && b.admin.length && !a.admin.every(x => b.admin.some(y => gedcomAdminEquivalent(x, y)))
            && !b.admin.every(x => a.admin.some(y => gedcomAdminEquivalent(x, y))))) return false;
    if (a.types.length && b.types.length && !a.types.some(type => b.types.includes(type))) return false;
    if (placeMergeConflictingFields(left, right).length) return false;
    return !(sampleData.placeIssues || []).some(issue => issue.projectId === left.projectId
        && issue.status === 'dismissed' && [left.id, right.id].some(id => issue.placeId === id || issue.otherPlaceId === id));
}

function gedcomMatchingCanReconcile(job)
{
    if (!gedcomMatchingCanApply(job)) return false;
    if (typeof document === 'undefined' || state.currentProjectId !== job.project.id) return true;
    // Avoid retargeting live references under an inline draft or an active
    // board canvas. Keep verified candidates available for ordinary review
    // instead of holding the lookup status open indefinitely.
    if (state.activeModule === 'Geneograph') return false;
    const active = document.activeElement;
    return !active?.matches?.('input, textarea, select, [contenteditable="true"]')
        && !document.querySelector?.('.is-editing-reason, .menu-popover, #placesFilterPopover');
}

function reconcileGedcomMatchingPlaces(job)
{
    if (!job.verified?.size || typeof mergeSavedPlaces !== 'function'
        || typeof matchDuplicatePlaces !== 'function' || !gedcomMatchingJobCurrent(job)
        || !gedcomMatchingCanReconcile(job)) return [];
    const changed = [];
    const entries = [...job.verified].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
    for (let i = 0; i < entries.length; i++)
        for (let j = i + 1; j < entries.length; j++)
        {
            const [a, first] = entries[i], [b, second] = entries[j];
            if (job.invalidated.has(a) || job.invalidated.has(b)
                || (!job.newlyVerified.has(a) && !job.newlyVerified.has(b))) continue;
            const left = getPlace(a), right = getPlace(b);
            if (!gedcomVerifiedMergePair(left, right, first, second) || !matchDuplicatePlaces(left, right)) continue;
            const specificity = place => {
                const context = gedcomLookupContext(place);
                return context.admin.length * 2 + Number(Boolean(context.country));
            };
            const [keep, removed] = specificity(right) > specificity(left) ? [right, left] : [left, right];
            if (mergeSavedPlaces(keep.id, removed.id, { locationChoice: 'keep',
                projectId: job.project.id, preserveSelection: true }))
            {
                changed.push(keep.id, removed.id);
                // The canonical merge invalidates both old snapshots. The
                // unchanged survivor can take part in another verified merge
                // only with a fresh snapshot and shared identity evidence.
                const survivor = keep === left ? first : second;
                survivor.identity = { ...survivor.identity,
                    ids: [...new Set([...first.identity.ids, ...second.identity.ids])],
                    names: [...new Set([...first.identity.names, ...second.identity.names])] };
                survivor.saved = JSON.stringify(keep);
                job.verified.set(keep.id, survivor);
                job.newlyVerified.add(keep.id);
                job.invalidated.delete(keep.id);
                job.invalidated.add(removed.id);
                job.mergedCount = (job.mergedCount || 0) + 1;
            }
        }
    return changed;
}

function flushGedcomMatchingJob(job)
{
    if (!gedcomMatchingJobCurrent(job))
    {
        job.controller.abort();
        if (gedcomPlaceMatchingJobs.get(job.project.id) === job) gedcomPlaceMatchingJobs.delete(job.project.id);
        return;
    }
    if (job.pending.size && !gedcomMatchingCanApply(job))
    {
        scheduleGedcomMatchingFlush(job);
        return;
    }
    const changed = [];
    const previousPairs = job.pending.size && typeof getPlaceDuplicatePairs === 'function'
        && state.activeModule === 'Places' && state.currentProjectId === job.project.id
        ? getPlaceDuplicatePairs(job.project.id) : null;
    for (const [id, { item, point, identity }] of job.pending)
    {
        if (applyGedcomMatchingPoint(job, item, point))
        {
            changed.push(id);
            if (identity?.ids?.length)
            {
                job.verified.set(id, { identity, saved: JSON.stringify(job.snapshots.get(id).place) });
                job.newlyVerified.add(id);
            }
        }
        else job.rejected.add(id);
    }
    job.pending.clear();
    if (changed.length)
    {
        job.appliedCount += changed.length;
        touchProjectModified(job.project, ['projects', 'places']);
        if (previousPairs && typeof refreshPlaceDuplicatePairsAfterMatching === 'function')
            refreshPlaceDuplicatePairsAfterMatching(job.project.id, previousPairs, changed);
        if (typeof schedulePlacesMatchingRefresh === 'function') schedulePlacesMatchingRefresh(job.project.id, changed);
    }
    if (!job.result) return;
    const mergedIds = reconcileGedcomMatchingPlaces(job);
    // Preserve session-only evidence for a later explicit retry of a second
    // name. Never re-use edited/deleted records or an old project incarnation.
    job.report.matchingVerified = new Map([...job.verified].filter(([id, entry]) =>
    {
        const place = getPlace(id);
        return !job.invalidated.has(id) && place?.projectId === job.project.id
            && JSON.stringify(place) === entry.saved;
    }));
    clearTimeout(job.timer);
    job.timer = null;
    const { stats, diagnostics } = job.result;
    stats.assigned -= job.rejected.size;
    stats.uncertain += job.rejected.size;
    for (const diagnostic of diagnostics)
        if (diagnostic.reason === 'assigned' && (job.rejected.has(diagnostic.id) || job.invalidated.has(diagnostic.id)))
            diagnostic.reason = 'stale-place';
    stats.merged = job.mergedCount || 0;
    job.report.placeMatching = stats;
    const retried = new Set(diagnostics.map(item => item.id));
    job.report.matchingDiagnostics = job.retry
        ? [...(job.report.matchingDiagnostics || []).filter(item => !retried.has(item.id)), ...diagnostics] : diagnostics;
    job.report.matchingState = stats.quota ? 'quota' : stats.unavailable ? 'unavailable'
        : job.controller.signal.aborted ? 'stopped' : 'completed';
    gedcomPlaceMatchingJobs.delete(job.project.id);
    updateGedcomMatchingStatus(job.project.id);
    if (typeof schedulePlacesMatchingRefresh === 'function')
        schedulePlacesMatchingRefresh(job.project.id, [...diagnostics.map(item => item.id), ...mergedIds]);
}

function startGedcomPlaceMatchingJob(draft, report, {
    lookup = (query, signal, language) => geneographGeocoder.searchImport(query, signal, language), retry = false
} = {})
{
    const projectId = draft.project.id;
    if (gedcomPlaceMatchingJobs.has(projectId) || (!retry && report.matchingState)
        || gedcomImportReports.get(projectId) !== report
        || !sampleData.projects.includes(draft.project)) return null;
    const plan = gedcomPlaceLookupPlan(draft);
    if (!plan.candidates.length)
    {
        if (!retry) report.matchingDiagnostics = plan.diagnostics;
        return null;
    }
    const places = new Map(draft.records.places.map(place => [place.id, place]));
    const snapshots = new Map(plan.candidates.slice(0, GEDCOM_PLACE_LOOKUP_LIMIT).map(item =>
    {
        const place = places.get(item.id);
        return [item.id, { place, input: gedcomMatchingInput(place) }];
    }));
    const job = { project: draft.project, report, snapshots, invalidated: new Set(), rejected: new Set(),
        controller: new AbortController(), pending: new Map(), timer: null, result: null, appliedCount: 0,
        verified: retry ? new Map(report.matchingVerified || []) : new Map(), newlyVerified: new Set(), retry };
    gedcomPlaceMatchingJobs.set(projectId, job);
    report.matchingState = 'running';
    updateGedcomMatchingStatus(projectId);
    // Yield after the successful synchronous commit and result dialog.
    job.done = new Promise(resolve => setTimeout(resolve, 0)).then(async () =>
    {
        if (!gedcomMatchingJobCurrent(job)) return;
        job.result = await matchGedcomPlaceCoordinates(null, {
            plan, signal: job.controller.signal, concurrency: 2,
            shouldLookup: item =>
            {
                if (!gedcomMatchingJobCurrent(job)) job.controller.abort();
                return Boolean(gedcomMatchingPlaceCurrent(job, item));
            },
            lookup: (query, signal, language) => queueGedcomPlaceLookup(query, signal, language, lookup),
            onHalt: () => job.controller.abort(),
            onMatch: (item, point, identity) =>
            {
                if (!gedcomMatchingJobCurrent(job)) return;
                job.pending.set(item.id, { item, point, identity });
                scheduleGedcomMatchingFlush(job);
            }
        });
        flushGedcomMatchingJob(job);
    }).catch(() =>
    {
        if (!gedcomMatchingJobCurrent(job)) return;
        // Provider failure cannot roll back the imported project.
        job.controller.abort();
        job.result = { stats: { assigned: job.appliedCount + job.pending.size + job.rejected.size,
            uncertain: 0, unavailable: 1, quota: 0, lookups: 0 }, diagnostics: [] };
        flushGedcomMatchingJob(job);
    });
    return job;
}

function gedcomMatchingDiagnosticDetail(diagnostic)
{
    const detail = diagnostic?.detail;
    if (!detail) return '';
    const parts = [detail.name];
    const score = value => Number.isFinite(value) ? Math.round(value * 100) + '%' : '';
    if (score(detail.cityConfidence)) parts.push(t('Settlement confidence') + ': ' + score(detail.cityConfidence));
    if (score(detail.confidence)) parts.push(t('Address confidence') + ': ' + score(detail.confidence));
    return parts.filter(Boolean).join(' · ');
}

function gedcomProvisionalMatchDiagnostic(place)
{
    if (!place || !placeHasCoordinates(place)) return null;
    const diagnostic = gedcomImportReports.get(place.projectId)?.matchingDiagnostics?.find(item => item.id === place.id);
    return diagnostic?.reason === 'assigned' && diagnostic.detail?.selection === 'provisional'
        ? diagnostic : null;
}

function gedcomPlaceReviewDiagnostic(place)
{
    if (!place || placeHasCoordinates(place)) return null;
    const report = gedcomImportReports.get(place.projectId);
    const job = gedcomPlaceMatchingJobs.get(place.projectId);
    const diagnostic = report?.matchingDiagnostics?.find(item => item.id === place.id);
    if (job?.snapshots.has(place.id) && !job.invalidated.has(place.id))
        return { label: 'Automatic coordinate lookup in progress.', retry: false };
    if (!diagnostic || ['assigned','existing-coordinates','stale-place'].includes(diagnostic.reason)) return null;
    const reason = diagnostic.reason;
    const label = ({
        'empty': 'No matching settlement found.',
        'no-exact-name': 'No matching settlement name found.',
        'competing-matches': 'Several possible settlements found.',
        'conflicting-or-missing-admin': 'Administrative context could not be verified.',
        'conflicting-country': 'Country context does not match.',
        'quota': 'Coordinate lookup reached the provider quota.',
        'budget': 'Not checked within the import lookup limit.',
        'unavailable': 'Coordinate lookup provider unavailable.',
        'stopped': 'Automatic coordinate lookup stopped.',
        'missing-country-evidence': 'The provider did not identify the country.',
        'incompatible-settlement-type': 'The settlement type does not match.',
        'missing-type-or-coordinate-evidence': 'The provider returned an invalid position or settlement type.',
        'historical-context': 'Historical place needs manual review.',
        'source-coordinate-review': 'Imported coordinates need manual review.'
    })[reason] || 'Not enough evidence for an automatic map position.';
    const retry = !job && !placeHasRadiusValue(place) && reason !== 'source-coordinate-review'
        && place.coordinates === null && !gedcomLookupContext(place).reason;
    return { label, retry, detail: gedcomMatchingDiagnosticDetail(diagnostic) };
}

function retryGedcomPlaceMatching(placeId)
{
    const place = getPlace(placeId);
    if (!place || place.projectId !== currentProjectId() || !gedcomPlaceReviewDiagnostic(place)?.retry
        || (typeof isPlaceReviewIssueDismissed === 'function'
            && isPlaceReviewIssueDismissed(placeId, 'missing_coordinates', place.projectId))) return false;
    const project = sampleData.projects.find(item => item.id === place.projectId);
    const report = gedcomImportReports.get(place.projectId);
    if (!project || !report) return false;
    const job = startGedcomPlaceMatchingJob({ project, records: { places: [place] } }, report, { retry: true });
    if (!job) return false;
    if (typeof sidebar !== 'undefined' && state.activeModule === 'Places')
    {
        const nav = sidebar.querySelector('.places-sidebar');
        if (nav && !nav.querySelector('[data-gedcom-matching-status]'))
        {
            nav.querySelector('.places-sidebar-section')?.insertAdjacentHTML('afterend',
                renderGedcomMatchingStatus(place.projectId, { placement: 'places' }));
            bindGedcomMatchingStatus(nav);
        }
    }
    if (typeof schedulePlacesMatchingRefresh === 'function') schedulePlacesMatchingRefresh(place.projectId, [place.id]);
    return true;
}

function gedcomMatchingStatusText(report)
{
    return ({ running: 'Finding missing place coordinates…', completed: 'Place coordinate matching complete.',
        stopped: 'Place coordinate matching stopped.', quota: 'Place coordinate lookup interrupted by provider quota',
        unavailable: 'Place coordinate lookup unavailable' })[report?.matchingState] || '';
}

function renderGedcomMatchingStatus(projectId, { placement = 'result' } = {})
{
    const report = gedcomImportReports.get(projectId);
    const inPlaces = placement === 'places';
    const text = gedcomMatchingStatusText(report);
    if (!text || (inPlaces && report.matchingState !== 'running')) return '';
    return '<div class="gedcom-matching-panel' + (inPlaces ? ' gedcom-matching-panel-sidebar' : '')
        + '" data-gedcom-matching-status="' + escapeHtml(projectId)
        + '" data-matching-placement="' + (inPlaces ? 'places' : 'result')
        + '" data-matching-state="' + escapeHtml(report.matchingState) + '">'
        + '<div class="gedcom-matching-indicator" aria-hidden="true">'
        + '<span class="gedcom-matching-spinner"></span>'
        + '<span class="gedcom-matching-complete">' + icon.check + '</span>'
        + '<span class="gedcom-matching-idle">' + icon.info + '</span></div>'
        + '<div class="gedcom-matching-copy"><p role="status" tabindex="-1">' + escapeHtml(t(text)) + '</p>'
        + (inPlaces ? '<p class="gedcom-matching-description">' + escapeHtml(t('Missing coordinates from your import are being looked up automatically. Places and map markers update as matches are found. You can keep working.')) + '</p>' : '')
        + geneographGeocoder.attributionHtml() + '</div>'
        + (report.matchingState === 'running' ? '<button class="button ghost gedcom-matching-stop" type="button" data-gedcom-stop-matching>'
            + escapeHtml(t('Stop lookup')) + '</button>' : '') + '</div>';
}

function bindGedcomMatchingStatus(root)
{
    root.querySelectorAll('[data-gedcom-stop-matching]').forEach(button =>
    {
        if (button.dataset.gedcomBound) return;
        button.dataset.gedcomBound = 'true';
        button.addEventListener('click', () =>
        {
            const panel = button.closest('[data-gedcom-matching-status]');
            // Keep keyboard focus within the result when the stop control
            // becomes disabled and subsequently disappears.
            if (typeof document !== 'undefined' && document.activeElement === button)
                panel.querySelector('[role="status"]')?.focus();
            cancelGedcomPlaceMatching(panel.dataset.gedcomMatchingStatus);
            button.disabled = true;
        });
    });
}

function updateGedcomMatchingStatus(projectId)
{
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    const report = gedcomImportReports.get(projectId);
    for (const root of document.querySelectorAll('[data-gedcom-matching-status]'))
    {
        if (root.dataset.gedcomMatchingStatus !== projectId) continue;
        if (root.dataset.matchingPlacement === 'places' && report?.matchingState !== 'running')
        {
            // Remove the transient panel rather than leaving a disabled
            // Stop action or a stale completion message in navigation.
            if (root.contains(document.activeElement))
            {
                const nav = root.closest('.places-sidebar');
                (nav?.querySelector('[data-places-view].active') || nav?.querySelector('[data-places-view="all"]'))?.focus();
            }
            root.remove();
            continue;
        }
        const text = gedcomMatchingStatusText(report);
        root.dataset.matchingState = report?.matchingState || '';
        const status = root.querySelector('[role="status"]');
        if (status && status.textContent !== t(text)) status.textContent = t(text);
        const stop = root.querySelector('[data-gedcom-stop-matching]');
        if (stop && report?.matchingState !== 'running')
        {
            if (document.activeElement === stop) status?.focus();
            stop.disabled = true;
            stop.hidden = true;
        }
    }
}

function gedcomCountPhrase(count, singularEn, pluralEn, ruForms)
{
    if (typeof state !== 'undefined' && state?.language === 'ru')
    {
        const rule = typeof RU_PLURAL_RULES_FORMATTER !== 'undefined'
            ? RU_PLURAL_RULES_FORMATTER.select(count)
            : (count % 10 === 1 && count % 100 !== 11 ? 'one'
                : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'few' : 'many');
        return count + ' ' + (ruForms[rule] || ruForms.many);
    }
    return count + ' ' + (count === 1 ? singularEn : pluralEn);
}

function gedcomImportReport(draft)
{
    const { people, families, places } = draft.records;
    const facts = people.reduce((count, person) => count + person.events.length + person.attributes.length
        + Number(person.birth.state !== 'empty' || Boolean(person.birth.placeId))
        + Number(person.livingStatus === 'Deceased'), 0)
        + families.reduce((count, family) => count + family.events.length, 0);
    const rows = [['People', people.length], ['Families', families.length],
        ['Places', places.length], ['Facts', facts]];
    if (draft.records.media.length) rows.push(['Photos', draft.records.media.length]);
    if (draft.records.archiveFiles.length) rows.push(['Imported Archive files', draft.records.archiveFiles.length]);
    if (draft.records.notes.length) rows.push(['Notes', draft.records.notes.length]);
    if (draft.records.sources.length) rows.push(['Sources', draft.records.sources.length]);
    const authored = Object.fromEntries(PROJECT_DRAFT_COLLECTIONS.filter(key => draft.records[key])
        .map(key => [key, draft.records[key]]));
    const authoredCount = Object.values(authored).reduce((count, records) => count + records.length, 0);
    const manifestBytes = new TextEncoder().encode(JSON.stringify({
        project: draft.project, records: authored
    }, (key, value) => ['src', 'previewUrl'].includes(key) && typeof value === 'string' && value.startsWith('data:')
        ? '' : value)).byteLength;
    return { rows: rows.filter(([, count]) => count > 0), warnings: draft.warnings, attachments: draft.attachmentReport,
        placeMatching: draft.placeMatching || null, matchingDiagnostics: draft.placeMatchingDiagnostics || [],
        attachmentCount: draft.records.media.length + draft.records.archiveFiles.length, distinctFilesFound: draft.distinctFilesFound,
        onlinePhotoCount: draft.onlinePhotoCount, remoteAttachments: draft.remoteAttachments || [],
        onlinePhotoLines: draft.onlinePhotoLines || [], localAttachmentLines: draft.localAttachmentLines || null,
        onlineFailedCount: draft.onlineFailedCount || 0, unsupportedRemoteCount: draft.unsupportedRemoteCount || 0,
        exporter: draft.exporter || '',
        overBackupRecordLimit: authoredCount > 50000,
        overBackupManifestLimit: manifestBytes > 32 * 1024 * 1024 };
}

function gedcomImportSummary(report)
{
    return '<dl class="gedcom-counts" tabindex="0" aria-label="' + escapeHtml(t('Import summary')) + '">' + report.rows.map(([label, value]) => '<div><dt>' + escapeHtml(t(label)) + '</dt><dd>' + value + '</dd></div>').join('')
        + '</dl>';
}

function buildGedcomImportOutcomes(report, { phase = 'final', hasOnlineProgress = false } = {})
{
    const outcomes = [];
    const totalCount = entries => entries.reduce((sum, item) => sum + item.count, 0);
    const pushOutcome = item => { outcomes.push(item); };

    // 1. Unsupported remote attachments (e.g. Familio photos, non-allowlisted hosts).
    for (const remote of report.remoteAttachments || [])
    {
        if (!remote.count) continue;
        const isPhoto = remote.kind === 'photo';
        const itemsPhrase = isPhoto
            ? gedcomCountPhrase(remote.count, 'photograph', 'photographs',
                { one: 'фотография', few: 'фотографии', many: 'фотографий', other: 'фотографии' })
            : gedcomCountPhrase(remote.count, 'online file', 'online files',
                { one: 'онлайн-файл', few: 'онлайн-файла', many: 'онлайн-файлов', other: 'онлайн-файла' });
        const refSuffix = remote.references > remote.count
            ? ' (' + gedcomCountPhrase(remote.references, 'reference', 'references',
                { one: 'упоминание', few: 'упоминания', many: 'упоминаний', other: 'упоминания' }) + ')'
            : '';
        const isFamilio = remote.exporter === 'FAMILIO';
        const reason = isFamilio && isPhoto
            ? 'Online photo downloads from Familio are not supported by this importer.'
            : isPhoto
                ? 'Online photo downloads from this source are not supported by this importer.'
                : 'Online downloads for these linked files are not supported by this importer.';
        const action = isFamilio && isPhoto
            ? 'You can retrieve the photographs from Familio and add them manually.'
            : isPhoto
                ? 'Download the photographs from the original service and add them manually.'
                : 'Download the files from the original service and add them manually.';
        pushOutcome({
            id: 'remote-' + remote.kind,
            severity: 'warning',
            title: t('{items} not imported').replace('{items}', itemsPhrase) + refSuffix,
            reason: t(reason),
            action: t(action),
            tags: remote.tags || []
        });
    }

    // 2. Eligible MyHeritage online photos not downloaded (skip repeating during active/settled #546 preview progress card).
    const eligibleNotDownloaded = Math.max(0,
        (report.onlinePhotoCount || 0) - (report.unsupportedRemoteCount || 0) - (report.onlineFailedCount || 0));
    if (eligibleNotDownloaded > 0 && (phase === 'final' || !hasOnlineProgress))
    {
        const itemsPhrase = gedcomCountPhrase(eligibleNotDownloaded, 'online photograph', 'online photographs',
            { one: 'онлайн-фотография', few: 'онлайн-фотографии', many: 'онлайн-фотографий', other: 'онлайн-фотографии' });
        if (phase === 'preview')
        {
            pushOutcome({
                id: 'online-available',
                severity: 'info',
                title: t('{items} available to download').replace('{items}', itemsPhrase),
                reason: t('Online photos are not downloaded automatically.'),
                action: t('Use Download linked photos above, or import now without them.'),
                tags: report.onlinePhotoLines || []
            });
        }
        else
        {
            pushOutcome({
                id: 'online-not-downloaded',
                severity: 'warning',
                title: t('{items} not downloaded').replace('{items}', itemsPhrase),
                reason: t('These linked photographs were not downloaded before import.'),
                action: t('You can add the missing photographs manually later.'),
                tags: report.onlinePhotoLines || []
            });
        }
    }

    // 3. Classified GEDCOM content warnings.
    const warnings = report.warnings || [];
    const byKind = kind => warnings.filter(item => item.kind === kind);
    const parentageTags = new Set(['PEDI', 'FAMC', 'STAT', '_FREL', '_MREL']);
    const fieldValueTags = new Set(['SEX', 'BIRT', 'DEAT', 'MARR', 'DIV', 'ANUL', 'CHR', 'BAPM', 'BURI']);

    const nameConflicts = byKind('name-conflict');
    if (nameConflicts.length)
    {
        const count = totalCount(nameConflicts);
        pushOutcome({
            id: 'name-conflict',
            severity: 'warning',
            title: t('{items} skipped').replace('{items}', gedcomCountPhrase(count, 'conflicting surname', 'conflicting surnames',
                { one: 'противоречивая фамилия', few: 'противоречивые фамилии', many: 'противоречивых фамилий', other: 'противоречивых фамилий' })),
            reason: t('Conflicting surname values were recorded, so ambiguous or existing values were not overwritten.'),
            action: t('Review affected people if you need to adjust recorded surnames.'),
            tags: nameConflicts
        });
    }

    const invalidCoords = byKind('place-coordinates-invalid');
    if (invalidCoords.length)
    {
        pushOutcome({
            id: 'place-coordinates-invalid',
            severity: 'warning',
            title: t('Incomplete or invalid place coordinates skipped') + ' (' + totalCount(invalidCoords) + ')',
            reason: t('The place records were imported without applying invalid coordinates.'),
            action: t('Review affected places in Places to set coordinates manually.'),
            tags: invalidCoords
        });
    }

    const conflictCoords = byKind('place-coordinates-conflict');
    if (conflictCoords.length)
    {
        pushOutcome({
            id: 'place-coordinates-conflict',
            severity: 'warning',
            title: t('Conflicting place coordinates skipped') + ' (' + totalCount(conflictCoords) + ')',
            reason: t('Conflicting coordinates in the file were left out so an unverified position would not be chosen.'),
            action: t('Review affected places in Places to set coordinates manually.'),
            tags: conflictCoords
        });
    }

    const citations = byKind('citation-target');
    if (citations.length)
    {
        const count = totalCount(citations);
        pushOutcome({
            id: 'citation-target',
            severity: 'info',
            title: t('{items} kept without links').replace('{items}', gedcomCountPhrase(count, 'source citation', 'source citations',
                { one: 'ссылка на источник', few: 'ссылки на источник', many: 'ссылок на источник', other: 'ссылок на источник' })),
            reason: t('These citations did not point to a supported person or event, so they were preserved as standalone Sources.'),
            action: t('Review the imported Sources and link them where needed.'),
            tags: citations
        });
    }

    const datesAsText = byKind('date-text');
    if (datesAsText.length)
    {
        const count = totalCount(datesAsText);
        pushOutcome({
            id: 'date-text',
            severity: 'info',
            title: t('Dates preserved as text') + ' (' + count + ')',
            reason: t('These dates could not be parsed into structured calendar fields, so the original text was kept.'),
            tags: datesAsText
        });
    }

    const formattedText = byKind('text-format');
    if (formattedText.length)
    {
        pushOutcome({
            id: 'text-format',
            severity: 'info',
            title: t('Unsupported or incomplete text formatting simplified') + ' (' + totalCount(formattedText) + ')',
            reason: t('Unsupported markup was converted to readable text while keeping the content.'),
            tags: formattedText
        });
    }

    const unsafeText = byKind('text-unsafe');
    if (unsafeText.length)
    {
        pushOutcome({
            id: 'text-unsafe',
            severity: 'warning',
            title: t('Unsafe or active imported content omitted') + ' (' + totalCount(unsafeText) + ')',
            reason: t('Active or unsafe markup was removed for security while keeping surrounding readable text.'),
            tags: unsafeText
        });
    }

    const skippedAll = byKind('skipped');
    const parentageSkipped = skippedAll.filter(item => parentageTags.has(item.tag));
    if (parentageSkipped.length)
    {
        const count = totalCount(parentageSkipped);
        pushOutcome({
            id: 'skipped-parentage',
            severity: 'warning',
            title: t('{items} left unasserted').replace('{items}', gedcomCountPhrase(count, 'parentage detail', 'parentage details',
                { one: 'сведение о родстве', few: 'сведения о родстве', many: 'сведений о родстве', other: 'сведений о родстве' })),
            reason: t('Unsupported or ambiguous parentage qualifiers were left unasserted rather than guessing.'),
            action: t('Review affected relationships if needed.'),
            tags: parentageSkipped
        });
    }

    const fieldValueSkipped = skippedAll.filter(item => fieldValueTags.has(item.tag));
    if (fieldValueSkipped.length)
    {
        const count = totalCount(fieldValueSkipped);
        pushOutcome({
            id: 'skipped-field-values',
            severity: 'warning',
            title: t('{items} skipped').replace('{items}', gedcomCountPhrase(count, 'unsupported field value', 'unsupported field values',
                { one: 'неподдерживаемое значение поля', few: 'неподдерживаемых значения полей', many: 'неподдерживаемых значений полей', other: 'неподдерживаемых значения полей' })),
            reason: t('These fields used values not supported by this importer; surrounding records were still imported.'),
            tags: fieldValueSkipped
        });
    }

    const otherSkipped = skippedAll.filter(item => !parentageTags.has(item.tag) && !fieldValueTags.has(item.tag));
    if (otherSkipped.length)
    {
        const count = totalCount(otherSkipped);
        pushOutcome({
            id: 'skipped-tags',
            severity: 'warning',
            title: t('{items} skipped').replace('{items}', gedcomCountPhrase(count, 'unsupported GEDCOM tag occurrence', 'unsupported GEDCOM tag occurrences',
                { one: 'упоминание неподдерживаемого тега GEDCOM', few: 'упоминания неподдерживаемых тегов GEDCOM', many: 'упоминаний неподдерживаемых тегов GEDCOM', other: 'упоминаний неподдерживаемых тегов GEDCOM' })),
            reason: t('These exporter or custom tags are not supported by this importer; surrounding records were still imported.'),
            tags: otherSkipped
        });
    }

    // 4. Place lookup interruptions & backup size advisories.
    const matching = report.placeMatching;
    for (const [label, count, id] of [
        ['Place coordinate lookup interrupted by provider quota', matching?.quota, 'lookup-quota'],
        ['Place coordinate lookup unavailable', matching?.unavailable, 'lookup-unavailable']
    ])
    {
        if (count > 0)
        {
            pushOutcome({
                id,
                severity: 'warning',
                title: t(label) + ' (' + count + ')',
                reason: t('Affected places remain without coordinates.'),
                tags: []
            });
        }
    }

    if (report.overBackupRecordLimit)
    {
        pushOutcome({
            id: 'backup-records',
            severity: 'warning',
            title: t('This project exceeds the 50,000-record limit for project backups.'),
            reason: '',
            tags: []
        });
    }
    if (report.overBackupManifestLimit)
    {
        pushOutcome({
            id: 'backup-manifest',
            severity: 'warning',
            title: t('This project exceeds the 32 MiB metadata limit for project backups.'),
            reason: '',
            tags: []
        });
    }
    return outcomes;
}

function gedcomHasAttachmentWarnings(report)
{
    return (report?.attachments || []).some(item =>
        !['Imported', 'Consolidated portrait crop', 'Imported fallback portrait'].includes(item.status));
}

function gedcomImportCleanNotice(report)
{
    return !buildGedcomImportOutcomes(report, { phase: 'final' }).length && !gedcomHasAttachmentWarnings(report)
        ? t('Imported without warnings.')
        : '';
}

function gedcomImportWarnings(report, { phase = 'final', hasOnlineProgress = false } = {})
{
    const outcomes = buildGedcomImportOutcomes(report, { phase, hasOnlineProgress });
    if (!outcomes.length) return '';

    return '<div class="gedcom-outcome-list">' + outcomes.map(outcome =>
    {
        const tagItems = (outcome.tags || []).slice(0, 25).map(item =>
            '<li><strong>' + escapeHtml(item.tag) + '</strong> × ' + item.count
            + (item.lines?.length ? ' <small>(' + escapeHtml(t('Lines')) + ' ' + item.lines.join(', ') + ')</small>' : '')
            + (item.samples?.length ? ' — ' + item.samples.map(sample =>
                '<code class="gedcom-outcome-sample"><bdi data-user-content>' + escapeHtml(sample) + '</bdi></code>').join(', ') : '')
            + '</li>').join('');
        const details = tagItems ? '<details class="gedcom-outcome-details"><summary>' + escapeHtml(t('Technical details')) + '</summary><ul>'
            + tagItems + '</ul>' + ((outcome.tags?.length || 0) > 25 ? '<p>' + escapeHtml(t('Showing the first 25 tag types.')) + '</p>' : '') + '</details>' : '';
        return '<div class="gedcom-outcome-item" data-severity="' + escapeHtml(outcome.severity) + '">'
            + '<div class="gedcom-outcome-head"><strong>' + escapeHtml(outcome.title) + '</strong></div>'
            + (outcome.reason ? '<p class="gedcom-outcome-reason">' + escapeHtml(outcome.reason) + '</p>' : '')
            + (outcome.action ? '<p class="gedcom-outcome-action">' + escapeHtml(outcome.action) + '</p>' : '')
            + details + '</div>';
    }).join('') + '</div>';
}

function gedcomAttachmentSummary(report, committed = false, { hideSummaryLine = false } = {})
{
    const { attachments: entries, attachmentCount, distinctFilesFound } = report;
    if (!entries.length) return '';
    const found = entries.filter(item => item.found || item.status === 'Consolidated portrait crop').length;
    const incomplete = entries.filter(item => !['Imported', 'Consolidated portrait crop', 'Imported fallback portrait'].includes(item.status));
    const progressLabel = found === distinctFilesFound ? '{found} of {total} files found'
        : '{found} of {total} file references matched';
    const progress = t(progressLabel).replace('{found}', found).replace('{total}', entries.length);
    const countLabel = committed ? '{count} attachments imported' : '{count} attachments ready to import';
    const consolidated = entries.filter(item => item.status === 'Consolidated portrait crop').length;
    const summaryParts = [progress];
    if (attachmentCount > 0) summaryParts.push(t(countLabel).replace('{count}', attachmentCount));
    if (consolidated > 0) summaryParts.push(t('{count} portraits matched to originals').replace('{count}', consolidated));
    const summaryLine = hideSummaryLine
        ? ''
        : '<p>' + escapeHtml(summaryParts.join(' · ')) + '</p>';
    return summaryLine
        + (incomplete.length ? '<details class="gedcom-attachment-warnings"><summary>'
            + escapeHtml(t('Attachments that need attention')) + ' (' + incomplete.length + ')</summary><ul>'
            + incomplete.map(item => '<li><bdi data-user-content>' + escapeHtml(item.name) + '</bdi> · '
                + (item.extension ? escapeHtml(item.extension.toUpperCase()) + ' · ' : '')
                + escapeHtml(t(item.status)) + '</li>').join('') + '</ul></details>' : '');
}

function gedcomImportErrorDetail(failure)
{
    if (!(failure instanceof GedcomImportError)) return t('GEDCOM import failed. No project was created.');
    const message = failure.localizationKey
        ? i18nT(failure.localizationKey, { defaultValue: failure.message })
        : t(failure.message);
    return message + (failure.line ? ' (' + t('Line') + ' ' + failure.line + ')' : '');
}

function openImportModal()
{
    openModal(`<div class="modal gedcom-import-modal" role="dialog" aria-modal="true" aria-labelledby="importTitle">
        <div class="modal-header"><h2 id="importTitle">${escapeHtml(t('Import GEDCOM'))}</h2>
        <button class="close-button" type="button" data-close aria-label="${escapeHtml(t('Close'))}">${icon.close}</button></div>
        <form data-gedcom-import><div class="modal-body gedcom-import-body">
        <div class="gedcom-file-row gedcom-file-selector">
            <button type="button" class="button secondary" data-gedcom-choose data-modal-initial-focus>${icon.import}<span>${escapeHtml(t('Select GEDCOM file'))}</span></button>
            <div class="gedcom-file-identity" hidden>
                <span class="gedcom-file-name" data-gedcom-file-name data-user-content></span>
                <span class="gedcom-file-version" data-gedcom-version hidden></span>
            </div>
            <input id="gedcomFile" type="file" accept=".ged" hidden>
        </div>
        <div class="gedcom-error-panel" data-gedcom-error hidden role="alert" tabindex="-1">
            <strong>${escapeHtml(t("Couldn't import GEDCOM"))}</strong>
            <p data-gedcom-error-detail data-i18n-skip></p>
            <p>${escapeHtml(t('No project was created. Check the file and try again, or select another GEDCOM file.'))}</p>
        </div>
        <div class="field full" data-gedcom-name hidden><label for="gedcomProjectName">${escapeHtml(t('Project name'))}</label><input id="gedcomProjectName" maxlength="120" required disabled></div>
        <div class="gedcom-preview" data-gedcom-preview></div>
        <section class="gedcom-attachments" data-gedcom-attachments hidden aria-labelledby="gedcomAttachmentsTitle">
            <h3 id="gedcomAttachmentsTitle">${escapeHtml(t('Attach referenced files'))}</h3>
            <p data-gedcom-attachment-help hidden></p>
            <div class="gedcom-file-row" data-gedcom-local hidden>
                <button type="button" class="button secondary" data-gedcom-folder-choose>${escapeHtml(t('Select folder'))}</button>
                <span class="gedcom-file-name" data-gedcom-folder-name data-user-content hidden></span>
                <button type="button" class="button secondary gedcom-folder-remove" data-gedcom-folder-remove hidden
                    title="${escapeHtml(t('Remove selected folder'))}" aria-label="${escapeHtml(t('Remove selected folder'))}">${icon.trash}</button>
                <input type="file" webkitdirectory multiple data-gedcom-folder hidden>
            </div>
            <div class="gedcom-file-row" data-gedcom-online hidden>
                <button type="button" class="button secondary" data-gedcom-download>${escapeHtml(t('Download linked photos'))}</button>
            </div>
            <div data-gedcom-attachment-status aria-live="polite"></div>
        </section>
        <div class="gedcom-preview" data-gedcom-warnings></div>
        </div><div class="modal-footer gedcom-import-footer">
        <p class="gedcom-session-note">${escapeHtml(t('Imported projects stay in this session. Reloading discards them and any edits.'))}</p>
        <div class="gedcom-import-footer-actions">
            <button class="button secondary" type="button" data-close>${escapeHtml(t('Cancel'))}</button>
            <button class="button primary" type="submit" hidden disabled>${escapeHtml(t('Import to new project'))}</button>
        </div></div></form></div>`);
    const modal = modalBackdrop.querySelector('.gedcom-import-modal');
    const form = modalBackdrop.querySelector('[data-gedcom-import]');
    const find = selector => form.querySelector(selector);
    const input = find('#gedcomFile');
    const choose = find('[data-gedcom-choose]');
    const fileName = find('[data-gedcom-file-name]');
    const version = find('[data-gedcom-version]');
    const name = find('#gedcomProjectName');
    const preview = find('[data-gedcom-preview]');
    const warnings = find('[data-gedcom-warnings]');
    const error = find('[data-gedcom-error]');
    const submit = find('[type="submit"]');
    const attachments = find('[data-gedcom-attachments]');
    const folderInput = find('[data-gedcom-folder]');
    const folderChoose = find('[data-gedcom-folder-choose]');
    const folderRemove = find('[data-gedcom-folder-remove]');
    const folderName = find('[data-gedcom-folder-name]');
    const attachmentHelp = find('[data-gedcom-attachment-help]');
    const attachmentStatus = find('[data-gedcom-attachment-status]');
    const localRow = find('[data-gedcom-local]');
    const onlineRow = find('[data-gedcom-online]');
    const download = find('[data-gedcom-download]');
    const downloadProgress = createUploadProgress(modal, null, null, {
        container: onlineRow, lockModal: false, ariaLabel: t('Linked photo download progress')
    });
    let parsed, project, references, onlineReferences;
    let matches = new Map();
    let onlineMatches = new Map();
    let downloadController = null;
    let downloading = false;
    let stopping = false;
    let progressFrame = null;
    let pendingSummary = null;
    let revision = 0;
    const isCurrent = request => form.isConnected && request === revision;
    function gedcomPhotoDownloadDetail(summary, { stopped = false } = {})
    {
        const parts = [];
        if (summary.processed > 0) parts.push(t('{count} references processed').replace('{count}', summary.processed));
        if (summary.ready > 0) parts.push(t('{count} photos ready to import').replace('{count}', summary.ready));
        if (summary.consolidated > 0) parts.push(t('{count} portraits matched to originals').replace('{count}', summary.consolidated));
        if (summary.failed > 0) parts.push(t('{count} failed').replace('{count}', summary.failed));
        if (summary.remaining > 0) parts.push(t('{count} remaining').replace('{count}', summary.remaining));
        if (stopped && summary.remaining > 0) parts.push(t('Importing now skips remaining photos'));
        return parts.join(' · ');
    }
    function cancelProgressFrame()
    {
        if (progressFrame !== null)
        {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(progressFrame);
            else clearTimeout(progressFrame);
            progressFrame = null;
        }
        pendingSummary = null;
    }
    function abortDownload()
    {
        cancelProgressFrame();
        downloadController?.abort();
        downloadController = null;
        downloading = false;
        stopping = false;
    }
    function syncDownloadButton()
    {
        if (!onlineReferences?.size) return;
        if (downloading)
        {
            download.hidden = false;
            download.textContent = stopping ? t('Stopping…') : t('Stop');
            download.disabled = stopping;
            return;
        }
        const summary = gedcomPhotoDownloadSummary(onlineReferences, onlineMatches);
        if (summary.remaining > 0)
        {
            download.hidden = false;
            download.textContent = summary.processed > 0 ? t('Resume') : t('Download linked photos');
            download.disabled = false;
        }
        else if (summary.failed > 0)
        {
            download.hidden = false;
            download.textContent = t('Retry failed');
            download.disabled = false;
        }
        else
        {
            download.hidden = true;
            download.disabled = true;
        }
    }
    function showError(failure)
    {
        const detail = gedcomImportErrorDetail(failure);
        find('[data-gedcom-error-detail]').textContent = detail + (failure.diagnostic ? ' ' + failure.diagnostic : '');
        error.hidden = false;
        error.focus();
    }
    function buildDraft(candidate = parsed, title = name.value.trim() || project.name)
    {
        const stagedReferences = new Map([...references, ...[...onlineReferences].filter(([key]) => onlineMatches.has(key))]);
        const draft = mapGedcomImport(candidate, { ...project, name: title },
            new Map([...matches, ...onlineMatches]), stagedReferences);
        if (draft.errors.length)
        {
            const failure = new GedcomImportError('The GEDCOM records could not be validated.');
            failure.diagnostic = draft.errors[0];
            throw failure;
        }
        return draft;
    }
    function renderPreview(draft)
    {
        const report = gedcomImportReport(draft);
        preview.innerHTML = gedcomImportSummary(report);
        warnings.innerHTML = gedcomImportWarnings(report, {
            phase: 'preview',
            hasOnlineProgress: Boolean(onlineRow.dataset.hasProgress)
        });
        attachmentStatus.innerHTML = gedcomAttachmentSummary(report, false, {
            hideSummaryLine: Boolean(onlineRow.dataset.hasProgress) && !references?.size
        });
    }
    // Attachment work may succeed even when rebuilding the detached preview fails.
    function refreshAttachmentPreview()
    {
        try
        {
            renderPreview(buildDraft());
            return true;
        }
        catch (failure)
        {
            preview.replaceChildren();
            warnings.replaceChildren();
            attachmentStatus.replaceChildren();
            showError(failure);
            return false;
        }
    }
    function clearFolder()
    {
        folderInput.value = '';
        matches = new Map();
        folderChoose.textContent = t('Select folder');
        folderRemove.hidden = folderName.hidden = true;
        folderName.textContent = folderName.title = '';
        attachmentHelp.hidden = !references?.size;
        attachmentStatus.replaceChildren();
    }
    async function readFile(file)
    {
        if (!file) return;
        const request = ++revision;
        parsed = null;
        abortDownload();
        onlineMatches = new Map();
        delete onlineRow.dataset.hasProgress;
        downloadProgress.reset();
        download.hidden = false;
        download.textContent = t('Download linked photos');
        download.disabled = false;
        folderChoose.disabled = folderRemove.disabled = false;
        clearFolder();
        preview.replaceChildren();
        warnings.replaceChildren();
        choose.querySelector('span').textContent = t('Change file');
        fileName.textContent = fileName.title = file.name;
        version.hidden = true;
        fileName.parentElement.hidden = false;
        error.hidden = true;
        submit.hidden = submit.disabled = name.disabled = attachments.hidden = true;
        name.closest('[data-gedcom-name]').hidden = true;
        try
        {
            if (!/\.ged$/i.test(file.name)) throw new GedcomImportError('Choose a .ged file.');
            if (!file.size || file.size > GEDCOM_IMPORT_LIMITS.bytes)
                throw new GedcomImportError('Choose a nonempty GEDCOM file up to 64 MiB.');
            preview.textContent = t('Reading GEDCOM…');
            const bytes = await file.arrayBuffer();
            if (!isCurrent(request)) return;
            const candidate = parseGedcomImport(decodeGedcomImport(bytes));
            name.value = file.name.replace(/\.ged$/i, '').trim().slice(0, 120) || t('Imported family tree');
            project = gedcomDraftMetadata(name.value);
            references = gedcomAttachmentReferences(candidate);
            onlineReferences = gedcomAttachmentReferences(candidate, true);
            const draft = buildDraft(candidate);
            parsed = candidate;
            version.textContent = 'GEDCOM ' + parsed.version;
            version.hidden = false;
            renderPreview(draft);
            name.closest('[data-gedcom-name]').hidden = false;
            submit.hidden = submit.disabled = name.disabled = false;
            attachments.hidden = !references.size && !onlineReferences.size;
            localRow.hidden = !references.size;
            onlineRow.hidden = !onlineReferences.size;
            syncDownloadButton();
            attachmentHelp.hidden = !references.size;
            attachmentStatus.replaceChildren();
            if (references.size)
                attachmentHelp.textContent = t('Select the folder with the files for this GEDCOM.');
            name.focus();
        }
        catch (failure)
        {
            if (!isCurrent(request)) return;
            preview.replaceChildren();
            showError(failure);
        }
    }
    choose.addEventListener('click', () => input.click());
    input.addEventListener('change', () =>
    {
        const file = input.files[0];
        input.value = '';
        readFile(file);
    });
    folderChoose.addEventListener('click', () => folderInput.click());
    folderInput.addEventListener('change', async () =>
    {
        const files = [...folderInput.files];
        folderInput.value = '';
        if (!parsed || !files.length) return;
        const request = ++revision;
        abortDownload();
        error.hidden = true;
        folderChoose.textContent = t('Change folder');
        const roots = new Set(files.map(file => file.webkitRelativePath?.split('/')[0] || ''));
        const root = roots.size === 1 ? roots.values().next().value : '';
        folderName.textContent = folderName.title = root.trim() || t('Selected folder');
        folderRemove.hidden = folderName.hidden = false;
        attachmentHelp.hidden = true;
        submit.disabled = true;
        download.disabled = true;
        attachmentStatus.textContent = t('Looking for referenced files…');
        try
        {
            const result = await matchGedcomAttachments(references, files, () => isCurrent(request), onlineMatches,
                { onPhase: phase => { if (isCurrent(request)) attachmentStatus.textContent = phase; } });
            if (!isCurrent(request)) return;
            matches = result;
            refreshAttachmentPreview();
        }
        catch
        {
            if (!isCurrent(request)) return;
            matches = new Map();
            if (refreshAttachmentPreview())
                attachmentStatus.textContent = t('The folder could not be read. Select another folder or continue without attachments.');
        }
        finally
        {
            if (isCurrent(request))
            {
                submit.disabled = false;
                syncDownloadButton();
            }
        }
    });
    function removeFolder()
    {
        ++revision;
        abortDownload();
        clearFolder();
        error.hidden = true;
        const refreshed = refreshAttachmentPreview();
        if (refreshed && !onlineMatches.size)
            attachmentStatus.insertAdjacentHTML('afterbegin', '<p>' + escapeHtml(t('Attachments will be skipped.')) + '</p>');
        submit.disabled = false;
        syncDownloadButton();
        if (refreshed) folderChoose.focus();
    }
    folderRemove.addEventListener('click', removeFolder);
    download.addEventListener('click', async () =>
    {
        if (!parsed || download.disabled) return;
        if (downloading)
        {
            if (stopping) return;
            stopping = true;
            cancelProgressFrame();
            syncDownloadButton();
            downloadProgress.setPhase(t('Stopping photo download…'), { announce: true });
            downloadController?.abort();
            return;
        }
        const request = ++revision;
        error.hidden = true;
        const controller = new AbortController();
        downloadController = controller;
        downloading = true;
        stopping = false;
        const hadFocus = document.activeElement === download;
        const closeObserver = new MutationObserver(() =>
        {
            if (!form.isConnected) controller.abort();
        });
        closeObserver.observe(modalBackdrop, { childList: true });
        folderChoose.disabled = folderRemove.disabled = submit.disabled = true;
        onlineRow.dataset.hasProgress = 'true';
        syncDownloadButton();
        const initialSummary = gedcomPhotoDownloadSummary(onlineReferences, onlineMatches);
        downloadProgress.begin(t('Downloading linked photos…'), onlineReferences.size, gedcomPhotoDownloadDetail(initialSummary));
        if (initialSummary.processed > 0)
            downloadProgress.update(initialSummary.processed, initialSummary.failed, true, gedcomPhotoDownloadDetail(initialSummary));
        const scheduleProgress = summary =>
        {
            pendingSummary = summary;
            if (progressFrame !== null) return;
            const flush = () =>
            {
                progressFrame = null;
                const latest = pendingSummary;
                pendingSummary = null;
                if (!latest || !isCurrent(request) || !downloading || stopping) return;
                downloadProgress.update(latest.processed, latest.failed, false, gedcomPhotoDownloadDetail(latest));
            };
            progressFrame = typeof requestAnimationFrame === 'function'
                ? requestAnimationFrame(flush)
                : setTimeout(flush, 16);
        };
        try
        {
            const result = await downloadGedcomPhotos(onlineReferences, matches, controller.signal, scheduleProgress, onlineMatches,
                { onPhase: phase => { if (isCurrent(request) && !stopping) downloadProgress.setPhase(phase, { indeterminate: true }); } });
            cancelProgressFrame();
            if (!isCurrent(request)) return;
            const wasStopped = controller.signal.aborted;
            onlineMatches = result;
            if (onlineMatches.size > 0)
                downloadProgress.setPhase(t('Updating import preview…'), { indeterminate: true });
            refreshAttachmentPreview();
            const summary = gedcomPhotoDownloadSummary(onlineReferences, onlineMatches);
            const finalPhase = wasStopped ? t('Photo download stopped')
                : summary.failed > 0 ? t('Linked photo download finished with issues')
                : t('Linked photo download complete');
            downloadProgress.complete(finalPhase, gedcomPhotoDownloadDetail(summary, { stopped: wasStopped }), {
                processed: summary.processed, total: summary.total,
                state: wasStopped ? 'stopped' : summary.failed > 0 ? 'issues' : 'complete', announce: true
            });
        }
        catch
        {
            cancelProgressFrame();
            if (!isCurrent(request)) return;
            const summary = gedcomPhotoDownloadSummary(onlineReferences, onlineMatches);
            downloadProgress.complete(t('Linked photo could not be downloaded'), gedcomPhotoDownloadDetail(summary), {
                processed: summary.processed, total: summary.total, state: 'issues', announce: true
            });
        }
        finally
        {
            closeObserver.disconnect();
            cancelProgressFrame();
            const wasStopping = stopping;
            if (downloadController === controller)
            {
                downloadController = null;
                downloading = false;
                stopping = false;
            }
            if (isCurrent(request))
            {
                folderChoose.disabled = folderRemove.disabled = submit.disabled = false;
                syncDownloadButton();
                if (error.hidden && (wasStopping || hadFocus || document.activeElement === document.body))
                    (!download.hidden && !download.disabled ? download : submit).focus();
            }
        }
    });
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        if (!parsed || !name.value.trim() || submit.disabled) return;
        const request = ++revision;
        abortDownload();
        const controls = [submit, choose, name, folderChoose, folderRemove, download, input, folderInput];
        const previousDisabled = controls.map(control => control.disabled);
        controls.forEach(control => { control.disabled = true; });
        error.hidden = true;
        let draft, report;
        try
        {
            draft = buildDraft();
            if (!isCurrent(request)) return;
            report = gedcomImportReport(draft);
            commitGedcomImport(draft, report);
        }
        catch (failure)
        {
            if (isCurrent(request)) showError(failure);
            return;
        }
        finally
        {
            if (isCurrent(request))
            {
                controls.forEach((control, index) => { control.disabled = previousDisabled[index]; });
                syncDownloadButton();
            }
        }
        closeModal();
        try { startGedcomPlaceMatchingJob(draft, report); }
        catch { report.matchingState = 'unavailable'; }
        showGedcomImportResult(report);
    });
}

function showGedcomImportResult(report)
{
    const projectId = [...gedcomImportReports].find(([, value]) => value === report)?.[0];
    const matchingPanel = projectId ? renderGedcomMatchingStatus(projectId) : '';
    const cleanNotice = gedcomImportCleanNotice(report);
    openModal('<div class="modal" role="dialog" aria-modal="true" aria-labelledby="gedcomResultTitle">'
        + '<div class="modal-header"><h2 id="gedcomResultTitle">' + escapeHtml(t('GEDCOM imported')) + '</h2></div>'
        + '<div class="modal-body">' + gedcomImportSummary(report) + gedcomAttachmentSummary(report, true)
        + '<p>' + escapeHtml(t('Imported projects stay in this session. Reloading discards them and any edits.')) + '</p>' + gedcomImportWarnings(report, { phase: 'final' })
        + matchingPanel
        + (!matchingPanel && (report.matchingState || report.placeMatching?.lookups) ? geneographGeocoder.attributionHtml() : '') + '</div>'
        + '<div class="modal-footer gedcom-result-footer">'
        + (cleanNotice ? '<p class="gedcom-outcome-clean">' + escapeHtml(cleanNotice) + '</p>' : '')
        + '<button class="button primary" type="button" data-close>'
        + escapeHtml(t('Done')) + '</button></div></div>');
    bindGedcomMatchingStatus(modalBackdrop);
}
