const GENEALOGY_DATE_TYPES = ['Exact date', 'About / Circa', 'Calculated', 'Before', 'After', 'Between'];
const GENEALOGY_CALENDARS = ['Gregorian', 'Julian'];
// Canonical English month names. Stored date labels use them, so they stay in code;
// other languages take their month names from Intl (genealogyMonthName).
const GENEALOGY_MONTHS = [
    ['01', 'Jan', 'January'], ['02', 'Feb', 'February'], ['03', 'Mar', 'March'], ['04', 'Apr', 'April'],
    ['05', 'May', 'May'], ['06', 'Jun', 'June'], ['07', 'Jul', 'July'], ['08', 'Aug', 'August'],
    ['09', 'Sep', 'September'], ['10', 'Oct', 'October'], ['11', 'Nov', 'November'], ['12', 'Dec', 'December']
];
// English words of stored date labels. A catalog edit must never change saved data, so
// these stay in code; shared:dates.display holds the words people see.
const GENEALOGY_CANONICAL_WORDS = Object.freeze({
    'About / Circa': 'About', Calculated: 'Calculated', Before: 'Before', After: 'After'
});
// Words the date parser accepts in every language, from shared:dates.parse.<key> in each
// catalog: "a|b|c" lists, where a trailing dot is optional.
const GENEALOGY_PARSE_WORD_KEYS = Object.freeze(['about', 'before', 'after', 'calculated', 'between', 'and',
    'unknown', 'day', 'year', 'monthUnknown', 'yearUnknown', 'yearSuffix']);
let genealogyParseWordCache = null;
const genealogyMonthNameCache = new Map();
let genealogyDatePopover = null;
let genealogyDateOutsideHandler = null;
let genealogyDateKeyHandler = null;
let genealogyDateReturnFocus = null;

const GENEALOGY_DATE_TYPE_KEYS = Object.freeze({"Exact date":"exact", "About / Circa":"about", "Calculated":"calculated", "Before":"before", "After":"after", "Between":"between"});

function genealogyDateText(key)
{
    return i18nT(`shared:dates.${key}`);
}

function normalizeGenealogyDateType(type)
{
    const aliases = { exact: 'Exact date', year: 'Exact date', 'year only': 'Exact date',
        about: 'About / Circa', circa: 'About / Circa', before: 'Before', after: 'After', between: 'Between' };
    const text = String(type || '').trim().toLowerCase();
    return aliases[text] || GENEALOGY_DATE_TYPES.find(value => value.toLowerCase() === text) || 'Exact date';
}

function genealogyDateTypeOptions(selected = 'Exact date')
{
    const active = normalizeGenealogyDateType(selected);
    return GENEALOGY_DATE_TYPES.map(type => `<option value="${type}" ${type === active ? 'selected' : ''}>${escapeHtml(genealogyDateText(`types.${GENEALOGY_DATE_TYPE_KEYS[type]}`))}</option>`).join('');
}

function genealogyMonthOptions(selected = '')
{
    const active = String(selected || '').padStart(2, '0');
    const language = i18nLanguage();
    return `<option value="">${escapeHtml(genealogyDateText('monthPlaceholder'))}</option>${GENEALOGY_MONTHS.map(([value]) => `<option value="${value}" ${value === active ? 'selected' : ''}>${value} - ${escapeHtml(genealogyMonthName(value, language))}</option>`).join('')}`;
}

function cleanGenealogyDateText(value)
{
    const text = String(value ?? '').trim();
    return ['-', '--', '—', 'null', 'undefined', 'n/a', 'not applicable', 'вЂ”'].includes(text.toLowerCase()) ? '' : text;
}

function cleanDatePlaceId(value)
{
    return cleanGenealogyDateText(value) || null;
}

function resolvePersonBurialRecord(person, targetEventId = '')
{
    const events = Array.isArray(person?.events) ? person.events : [];
    const buriEvents = events.filter(item => item.gedcomTag === 'BURI');
    const targetEvent = targetEventId
        ? buriEvents.find(event => event.id === targetEventId) || null
        : null;
    const hasEventDate = ev => Boolean(
        ev?.date
        && typeof genealogyDateDisplay === 'function'
        && genealogyDateDisplay(normalizeGenealogyDateInput(ev.date, 'Exact date'))
    );

    if (targetEvent)
    {
        const placeId = cleanDatePlaceId(targetEvent.placeId);
        const placeText = String(targetEvent.placeText || '');
        const address = String(targetEvent.address || '');
        const hasDate = hasEventDate(targetEvent);
        return {
            event: targetEvent,
            eventId: targetEvent.id || '',
            events: buriEvents,
            date: targetEvent.date || null,
            placeId,
            placeText,
            address,
            hasDate,
            hasPlace: Boolean(placeId || placeText.trim() || address.trim()),
            hasData: true,
            ambiguous: false,
            multipleEvents: buriEvents.length > 1,
            displayPlaces: []
        };
    }

    if (buriEvents.length > 1)
    {
        const displayPlaces = [];
        for (const ev of buriEvents)
            if (cleanDatePlaceId(ev.placeId) || String(ev.placeText || '').trim())
                displayPlaces.push({ placeId: cleanDatePlaceId(ev.placeId), placeText: String(ev.placeText || '') });
        return {
            event: null,
            eventId: '',
            events: buriEvents,
            date: null,
            placeId: null,
            placeText: '',
            address: '',
            hasDate: false,
            hasPlace: false,
            hasData: true,
            ambiguous: true,
            multipleEvents: true,
            displayPlaces
        };
    }

    const singleEvent = buriEvents[0] || null;
    const placeId = cleanDatePlaceId(singleEvent?.placeId);
    const placeText = String(singleEvent?.placeText || '');
    const address = String(singleEvent?.address || '');
    const date = singleEvent?.date || null;
    const hasDate = hasEventDate(singleEvent);
    return {
        event: singleEvent,
        eventId: singleEvent?.id || '',
        events: buriEvents,
        date,
        placeId,
        placeText,
        address,
        hasDate,
        hasPlace: Boolean(placeId || placeText.trim() || address.trim()),
        hasData: Boolean(singleEvent),
        ambiguous: false,
        multipleEvents: false,
        displayPlaces: []
    };
}

function emptyGenealogyDate(dateType = 'Exact date')
{
    return { state: 'empty', dateType: normalizeGenealogyDateType(dateType), calendar: 'Gregorian',
        first: { year: null, month: null, day: null }, second: null, originalText: '',
        date: '', dateLabel: '', sortDate: '', date2: '', date2Label: '', sortDate2: '' };
}

// A month's display name in a language: English uses the canonical names (short with
// a day or year, long alone); other languages use Intl, in the form that goes with a
// day ("14 февраля") or the standalone form ("февраль"). `short` gives abbreviations.
function genealogyMonthName(month, language, { withDay = false, withYear = false, short = false } = {})
{
    const row = GENEALOGY_MONTHS.find(item => Number(item[0]) === Number(month));
    if (!row) return '';
    if (i18nIsFallbackLanguage(language)) return short || withDay || withYear ? row[1] : row[2];
    const cacheKey = `${language}|${short ? 'short' : 'long'}|${withDay ? 'withDay' : 'alone'}`;
    if (!genealogyMonthNameCache.has(cacheKey))
    {
        const locale = i18nLocale(language);
        const options = { month: short ? 'short' : 'long', timeZone: 'UTC', ...(withDay ? { day: 'numeric' } : {}) };
        const format = new Intl.DateTimeFormat(locale, options);
        genealogyMonthNameCache.set(cacheKey, GENEALOGY_MONTHS.map((_, index) =>
            format.formatToParts(new Date(Date.UTC(2000, index, 15))).find(part => part.type === 'month')?.value || ''));
    }
    return genealogyMonthNameCache.get(cacheKey)[Number(month) - 1];
}

// Month names the parser accepts: the canonical English names, then every configured
// language's Intl forms, the active language first so it wins a clash.
function genealogyMonthLookup()
{
    const languages = [i18nLanguage(), ...GENEO_I18N_LANGUAGES];
    const cacheKey = `lookup|${languages[0]}`;
    if (!genealogyMonthNameCache.has(cacheKey))
    {
        const lookup = new Map();
        const add = (name, month) =>
        {
            const text = String(name || '').toLowerCase().replace(/\.$/, '');
            if (text && !lookup.has(text)) lookup.set(text, month);
        };
        for (const [month, short, long] of GENEALOGY_MONTHS) { add(short, month); add(long, month); }
        for (const language of languages)
            for (const [month] of GENEALOGY_MONTHS)
                for (const options of [{}, { withDay: true }, { short: true }, { short: true, withDay: true }])
                    add(genealogyMonthName(month, language, { ...options, withYear: true }), month);
        genealogyMonthNameCache.set(cacheKey, lookup);
    }
    return genealogyMonthNameCache.get(cacheKey);
}

// A full or abbreviated month name; three or more letters that start only one month's
// names also count ("фев", "Sept").
function monthByName(value)
{
    const text = String(value || '').toLowerCase().replace(/\.$/, ''), lookup = genealogyMonthLookup();
    if (lookup.has(text) || text.length < 3) return lookup.get(text) || '';
    const months = new Set([...lookup].filter(([name]) => name.startsWith(text)).map(([, month]) => month));
    return months.size === 1 ? [...months][0] : '';
}

const genealogyRegexText = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Parser word alternations from every configured language's catalog, built once.
function genealogyParseWords()
{
    if (genealogyParseWordCache) return genealogyParseWordCache;
    const words = {};
    for (const key of GENEALOGY_PARSE_WORD_KEYS)
    {
        const list = new Set();
        for (const language of GENEO_I18N_LANGUAGES)
            for (const word of String(i18nT(`shared:dates.parse.${key}`, { lng: language })).split('|'))
                if (word.trim()) list.add(word.trim().toLowerCase());
        // Longest first, so "date unknown" wins over "unknown"; a trailing dot is optional.
        words[key] = [...list].sort((a, b) => b.length - a.length)
            .map(word => word.endsWith('.') ? genealogyRegexText(word.slice(0, -1)) + '\\.?' : genealogyRegexText(word)).join('|');
    }
    return (genealogyParseWordCache = words);
}

// The type a leading qualifier word gives, and the prefix it occupies. A word that ends
// with a dot or a sign needs no space after it ("ок.1915", "~1915").
function genealogyQualifierPrefix(text)
{
    const words = genealogyParseWords();
    const match = new RegExp(`^(?:(${words.about})|(${words.before})|(${words.after}))(?:\\s+|(?<=[.~])\\s*)`, 'iu').exec(String(text || ''));
    if (!match) return null;
    return { prefix: match[0], type: match[1] !== undefined ? 'About / Circa' : match[2] !== undefined ? 'Before' : 'After' };
}

function monthShort(value)
{
    return GENEALOGY_MONTHS.find(row => Number(row[0]) === Number(value))?.[1] || '';
}

function genealogyMonthDays(year, month, calendar = 'Gregorian')
{
    if (Number(month) === 2)
    {
        if (!year) return 29;
        const leap = Number(year) % 4 === 0 && (calendar === 'Julian' || Number(year) % 100 !== 0 || Number(year) % 400 === 0);
        return leap ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(Number(month)) ? 30 : 31;
}

// "Day 15" or "Year 15" in the interface language, which the parser reads back.
function genealogyDatePartText(part, number)
{
    return `${genealogyDateText(part)} ${number}`;
}

function genealogyDateParts(year = null, month = null, day = null, calendar = 'Gregorian')
{
    const parts = Object.fromEntries(Object.entries({ year, month, day }).map(([key, value]) =>
        [key, value === '' || value === null || value === undefined ? null : Number(value)]));
    if (Object.entries(parts).some(([key, value]) => value !== null && (!Number.isInteger(value)
        || value < 1 || value > ({ year: 9999, month: 12, day: 31 })[key]))
        || parts.day && parts.month && parts.day > genealogyMonthDays(parts.year, parts.month, calendar)) return null;
    return parts;
}

function sortDateFromParts(year, month = '', day = '')
{
    return year ? `${String(year).padStart(4, '0')}${String(month || 0).padStart(2, '0')}${String(day || 0).padStart(2, '0')}` : '';
}

function dateValueFromParts(year, month = '', day = '')
{
    const y = year ? String(year).padStart(4, '0') : '';
    const m = month ? String(month).padStart(2, '0') : '';
    const d = day ? String(day).padStart(2, '0') : '';
    if (y && m && d) return `${d}.${m}.${y}`;
    if (y && m) return `${m}.${y}`;
    if (y && d) return `day ${Number(d)} year ${y}`;
    if (y) return y;
    if (m && d) return `${Number(d)} ${monthShort(m)}`;
    if (m) return monthShort(m);
    return d ? `day ${Number(d)}` : '';
}

// A date's day, month and year as text. Without a language it is the canonical English
// label that records store ("03 Mar 1998"); with one it is the display text in that language,
// whose day never has a leading zero ("3 Mar 1998", "3 марта 1998") (#1000).
function dateLabelFromParts(year, month = '', day = '', language = '')
{
    const y = year ? String(year).padStart(4, '0') : '';
    const d = day ? y && !language ? String(day).padStart(2, '0') : String(Number(day)) : '';
    if (!language)
    {
        const row = GENEALOGY_MONTHS.find(item => Number(item[0]) === Number(month));
        const m = row ? day || year ? row[1] : row[2] : '';
        if (m) return [d, m, y].filter(Boolean).join(' ');
        if (day) return `Day ${Number(day)}${y ? `, ${y}` : ''}`;
        return y;
    }
    const text = (key, values) => i18nT(`shared:dates.display.${key}`, { lng: language, ...values });
    const m = genealogyMonthName(month, language, { withDay: Boolean(day), withYear: Boolean(year) });
    if (m) return d && y ? text('dayMonthYear', { day: d, month: m, year: y }) : y ? text('monthYear', { month: m, year: y })
        : d ? text('dayMonth', { day: d, month: m }) : m;
    if (day) return y ? text('dayYear', { day: Number(day), year: y }) : text('day', { day: Number(day) });
    return y;
}

function calculateGenealogyYear(text)
{
    const raw = String(text ?? '').trim();
    const match = raw.match(/^=\s*(\d{1,4})\s*([+-])\s*(\d{1,4})$/);
    if (!match)
    {
        if (raw.startsWith('='))
            return { valid: false, message: genealogyDateText('validation.enterCalculation') };
        const bare = raw.match(/^(\d{1,4})\s*([+-])\s*(\d{1,4})$/);
        if (bare && !(bare[2] === '-' && /^\d{4}-\d{1,2}$/.test(raw)
            && Number(bare[3]) >= 1 && Number(bare[3]) <= 12))
            return { valid: false, message: genealogyDateText('validation.calculationPrefix') };
        return null;
    }
    const baseYear = Number(match[1]);
    const year = baseYear + (match[2] === '+' ? 1 : -1) * Number(match[3]);
    return baseYear >= 1 && Number.isInteger(year) && year >= 1 && year <= 9999
        ? { valid: true, year }
        : { valid: false, message: genealogyDateText('validation.calculationRange') };
}

function parseBaseGenealogyDate(text, options = {})
{
    const words = genealogyParseWords();
    const pattern = source => new RegExp(source, 'iu');
    const raw = cleanGenealogyDateText(text).replace(pattern(`\\s*\\((?:${words.yearUnknown})\\)$`), '');
    if (!raw) return null;
    const calculation = calculateGenealogyYear(raw);
    if (calculation)
    {
        if (!calculation.valid) return { invalid: true, message: calculation.message };
        const parts = genealogyDateParts(calculation.year);
        return { ...parts, calculated: true, date: String(calculation.year) };
    }
    let match, parts;
    if ((match = raw.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/))) parts = genealogyDateParts(match[1], match[2], match[3], options.calendar);
    else if ((match = raw.match(pattern(`^(\\d{1,4})\\s*(?:${words.yearSuffix})$`)))) parts = genealogyDateParts(match[1]);
    else if ((match = raw.match(/^(\d{1,2})[.,/-](\d{1,2})[.,/-](\d{3,4})$/))) parts = genealogyDateParts(match[3], match[2], match[1], options.calendar);
    else if ((match = raw.match(/^(\d{1,2})[./](\d{3,4})$/))) parts = genealogyDateParts(match[2], match[1], null, options.calendar);
    else if ((match = raw.match(/^(\d{1,2})[./](\d{1,2})$/))) parts = genealogyDateParts(null, match[2], match[1], options.calendar);
    else if ((match = raw.match(pattern(`^(?:${words.day})\\s+(\\d{1,2})(?:\\s+(?:${words.year})\\s+(\\d{1,4}))?$`)))) parts = genealogyDateParts(match[2], null, match[1], options.calendar);
    else if ((match = raw.match(pattern(`^(?:${words.year})\\s+(\\d{1,4})$`)))) parts = genealogyDateParts(match[1]);
    else if ((match = raw.match(pattern(`^(?:${words.day})\\s+(\\d{1,2}),\\s+(\\d{4})(?:\\s+\\((?:${words.monthUnknown})\\))?$`)))) parts = genealogyDateParts(match[2], null, match[1], options.calendar);
    else if ((match = raw.match(pattern(`^(\\d{1,2})\\s+([\\p{L}.]+)(?:\\s+(\\d{1,4})(?:\\s*(?:${words.yearSuffix}))?)?$`))))
    {
        const month = monthByName(match[2]);
        parts = month ? genealogyDateParts(match[3], month, match[1], options.calendar) : null;
    }
    else if ((match = raw.match(pattern(`^([\\p{L}.]+)(?:\\s+(\\d{1,4})(?:\\s*(?:${words.yearSuffix}))?)?$`))))
    {
        const month = monthByName(match[1]);
        parts = month ? genealogyDateParts(match[2], month, null, options.calendar) : null;
    }
    else if ((match = raw.match(/^(\d{1,4})$/)))
    {
        if (match[1].length < 4 && Number(match[1]) <= 31)
            return { invalid: true, ambiguity: Number(match[1]), message: genealogyDateText('validation.dayOrYear') };
        parts = genealogyDateParts(match[1]);
    }
    else if ((match = raw.match(/^([\p{L}.]+)\s+(\d{1,2}),?\s+(\d{4})$/u)))
        parts = genealogyDateParts(match[3], monthByName(match[1]), match[2], options.calendar);
    if (!parts || !Object.values(parts).some(Boolean)) return { invalid: true, message: genealogyDateText('validation.invalidDate') };
    return { ...parts, precision: ['year', 'month', 'day'].filter(key => parts[key] !== null).join('-'),
        date: dateValueFromParts(parts.year, parts.month, parts.day), dateLabel: dateLabelFromParts(parts.year, parts.month, parts.day),
        sortDate: sortDateFromParts(parts.year, parts.month, parts.day) };
}

function genealogyDayNumber(year, month, day, calendar = 'Gregorian')
{
    const a = Math.floor((14 - month) / 12), y = year + 4800 - a, m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4)
        + (calendar === 'Julian' ? -32083 : -Math.floor(y / 100) + Math.floor(y / 400) - 32045);
}

function genealogyPartBounds(parts, calendar)
{
    if (!parts?.year) return null;
    const months = parts.month ? [parts.month] : Array.from({ length: 12 }, (_, index) => index + 1);
    const bounds = months.filter(month => !parts.day || parts.day <= genealogyMonthDays(parts.year, month, calendar))
        .map(month => [genealogyDayNumber(parts.year, month, parts.day || 1, calendar),
            genealogyDayNumber(parts.year, month, parts.day || genealogyMonthDays(parts.year, month, calendar), calendar)]);
    return { min: bounds[0][0], max: bounds.at(-1)[1] };
}

function genealogyDateFromBase(base, type, originalText = '', calendar = 'Gregorian', secondBase = null)
{
    if (!base || base.invalid) return { valid: false, ...base, message: base?.message || genealogyDateText('validation.invalidDate') };
    const normalizedType = normalizeGenealogyDateType(type);
    if (normalizedType === 'Between' && (!secondBase || secondBase.invalid))
        return { valid: false, message: genealogyDateText('validation.secondDateRequired'), ambiguity: secondBase?.ambiguity, endpoint: 2 };
    const first = genealogyDateParts(base.year, base.month, base.day, calendar);
    const second = normalizedType === 'Between' ? genealogyDateParts(secondBase.year, secondBase.month, secondBase.day, calendar) : null;
    const startBounds = genealogyPartBounds(first, calendar), endBounds = genealogyPartBounds(second, calendar);
    if (startBounds && endBounds && startBounds.min > endBounds.max)
        return { valid: false, message: genealogyDateText('validation.secondDateOrder') };
    const value = { ...emptyGenealogyDate(normalizedType), state: 'known', first, second, calendar,
        originalText, date: dateValueFromParts(first.year, first.month, first.day), dateLabel: '',
        sortDate: sortDateFromParts(first.year, first.month, first.day),
        date2: second ? dateValueFromParts(second.year, second.month, second.day) : '',
        date2Label: second ? dateLabelFromParts(second.year, second.month, second.day) : '',
        sortDate2: second ? sortDateFromParts(second.year, second.month, second.day) : '' };
    value.dateLabel = genealogyDateDisplay(value);
    return { valid: true, value };
}

const GENEALOGY_DISPLAY_TYPE_KEYS = Object.freeze({
    'About / Circa': 'about', Calculated: 'calculated', Before: 'before', After: 'after'
});

// A date with its qualifier. Without a language it is the canonical English label that
// records store; with one it is the display text in that language.
function genealogyDateDisplay(value, language = '')
{
    if (value.state === 'unknown') return language ? i18nT('shared:dates.display.unknown', { lng: language }) : 'Date unknown';
    if (value.state === 'unparsed') return value.originalText;
    if (value.state !== 'known') return '';
    const label = dateLabelFromParts(value.first.year, value.first.month, value.first.day, language);
    const second = value.second || {};
    const secondLabel = () => dateLabelFromParts(second.year, second.month, second.day, language);
    if (!language)
    {
        if (value.dateType === 'Between') return `Between ${label} and ${secondLabel()}`;
        const word = GENEALOGY_CANONICAL_WORDS[value.dateType];
        return word ? `${word} ${label}` : label;
    }
    if (value.dateType === 'Between')
        return i18nT('shared:dates.display.between', { lng: language, first: label, second: secondLabel() });
    const key = GENEALOGY_DISPLAY_TYPE_KEYS[value.dateType];
    return key ? i18nT(`shared:dates.display.${key}`, { lng: language, date: label }) : label;
}

function parseGenealogyDateTextAsType(text, type, options = {})
{
    const raw = cleanGenealogyDateText(text), calendar = GENEALOGY_CALENDARS.includes(options.calendar) ? options.calendar : 'Gregorian';
    let normalizedType = normalizeGenealogyDateType(type);
    if (!raw) return options.date2 ? { valid: false, message: genealogyDateText('validation.firstDateRequired') } : { valid: true, value: { ...emptyGenealogyDate(normalizedType), calendar } };
    const words = genealogyParseWords();
    if (new RegExp(`^(?:${words.unknown})$`, 'iu').test(raw))
        return { valid: true, value: { ...emptyGenealogyDate(), state: 'unknown', calendar, originalText: raw } };
    const range = raw.match(new RegExp(`^(?:${words.between})\\s+(.+?)\\s+(?:${words.and})\\s+(.+)$`, 'iu'))
        || raw.match(/^(\d{4})\s*[–—-]\s*(\d{4})$/);
    if (range) return genealogyDateFromBase(parseBaseGenealogyDate(range[1], { calendar }), 'Between', raw, calendar, parseBaseGenealogyDate(range[2], { calendar }));
    const calculated = new RegExp(`^(?:${words.calculated}):?\\s+`, 'iu').exec(raw);
    if (calculated) return genealogyDateFromBase(parseBaseGenealogyDate(raw.slice(calculated[0].length), { calendar }),
        'Calculated', raw, calendar);
    const qualifier = genealogyQualifierPrefix(raw);
    if (qualifier) normalizedType = qualifier.type;
    return genealogyDateFromBase(parseBaseGenealogyDate(raw.slice(qualifier?.prefix.length || 0), { calendar }), normalizedType, raw, calendar,
        normalizedType === 'Between' ? parseBaseGenealogyDate(options.date2 || options.date2Label, { calendar }) : null);
}

function parseGenealogyDateText(text)
{
    return parseGenealogyDateTextAsType(text, 'Exact date');
}

function buildGenealogyDateFromParts(type, parts = {})
{
    const calendar = parts.calendar || 'Gregorian';
    const firstCalculation = calculateGenealogyYear(parts.year);
    const secondCalculation = calculateGenealogyYear(parts.year2);
    if (firstCalculation?.valid === false) return { valid: false, message: firstCalculation.message };
    if (secondCalculation?.valid === false) return { valid: false, message: secondCalculation.message };
    const first = genealogyDateParts(firstCalculation?.year ?? parts.year, parts.month, parts.day, calendar);
    const second = genealogyDateParts(secondCalculation?.year ?? parts.year2, parts.month2, parts.day2, calendar);
    if (!first || !second) return { valid: false, message: genealogyDateText('validation.invalidDate') };
    if (!Object.values(first).some(Boolean) && !Object.values(second).some(Boolean)) return { valid: true, value: { ...emptyGenealogyDate(type), calendar } };
    if (!Object.values(first).some(Boolean)) return { valid: false, message: genealogyDateText('validation.firstDateRequired') };
    return genealogyDateFromBase(first, type, '', calendar, Object.values(second).some(Boolean) ? second : null);
}

function normalizeGenealogyDateInput(input, fallbackType = 'Exact date')
{
    if (!input) return emptyGenealogyDate(fallbackType);
    if (typeof input === 'string')
    {
        const parsed = parseGenealogyDateText(input);
        return parsed.valid ? parsed.value : { ...emptyGenealogyDate(fallbackType), state: 'unparsed', originalText: cleanGenealogyDateText(input) };
    }
    if (input.date && typeof input.date === 'object' && !input.first) return normalizeGenealogyDateInput(input.date, fallbackType);
    const type = normalizeGenealogyDateType(input.dateType || fallbackType), calendar = input.calendar || 'Gregorian';
    let parsed;
    if (input.state === 'unknown' || input.dateType === 'Unknown') parsed = { valid: true, value: { ...emptyGenealogyDate(type), state: 'unknown', calendar } };
    else if (input.first && input.state !== 'unparsed')
        parsed = buildGenealogyDateFromParts(type, { ...input.first, calendar, year2: input.second?.year, month2: input.second?.month, day2: input.second?.day });
    else parsed = parseGenealogyDateTextAsType(input.date || input.fromDate || input.dateLabel || input.originalText, type,
        { calendar, date2: input.date2 || input.toDate || input.date2Label });
    const value = parsed.valid ? parsed.value : { ...emptyGenealogyDate(type), state: 'unparsed', calendar, originalText: cleanGenealogyDateText(input.originalText || input.dateLabel || input.date) };
    return { ...input, ...value, originalText: cleanGenealogyDateText(input.originalText || value.originalText),
        placeId: cleanDatePlaceId(input.placeId), reason: input.reason || '' };
}

// A moment the app recorded (created, updated, modified) as a date in the interface language,
// written like a genealogy date: "3 Mar 1998", "3 марта 1998" (#1000). '' when it is not a date.
function formatCalendarDate(value, { withTime = false } = {})
{
    const date = value instanceof Date ? value : new Date(typeof value === 'number' ? value : Date.parse(value || ''));
    if (!Number.isFinite(date.getTime())) return '';
    const text = dateLabelFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate(), i18nLanguage());
    return withTime ? `${text}, ${new Intl.DateTimeFormat(i18nLocale(), { timeStyle: 'short' }).format(date)}` : text;
}

// A displayed date placed after a word ("Born after 1910", "род. после 1910"): its qualifier
// word starts in lowercase. A date without a qualifier, or the person's own text, is unchanged.
function genealogyDateMidSentence(text)
{
    const value = String(text || '');
    const words = ['about', 'calculated', 'before', 'after', 'between', 'unknown']
        .map(key => i18nT(`shared:dates.display.${key}`).split('{{')[0].trim()).filter(Boolean);
    const word = words.find(item => value.startsWith(item));
    return word ? word.toLocaleLowerCase(i18nLocale()) + value.slice(word.length) : value;
}

function formatGenealogyDateLabel(input)
{
    return genealogyDateDisplay(normalizeGenealogyDateInput(input), i18nLanguage());
}

function formatGenealogyDateStartLabel(input)
{
    const value = normalizeGenealogyDateInput(input);
    return value.state === 'known' ? dateLabelFromParts(value.first.year, value.first.month, value.first.day, i18nLanguage())
        : value.state === 'unknown' ? i18nT('shared:dates.display.unknown') : value.originalText || '';
}

function formatGenealogyDateEndLabel(input)
{
    const value = normalizeGenealogyDateInput(input), second = value.second;
    return second ? dateLabelFromParts(second.year, second.month, second.day, i18nLanguage()) : '';
}

function genealogyDatePartsFromModel(input)
{
    const value = normalizeGenealogyDateInput(input), first = value.first || {}, second = value.second || {};
    const part = number => number ? String(number).padStart(2, '0') : '';
    return { year: first.year ? String(first.year).padStart(4, '0') : '', month: part(first.month), day: part(first.day),
        year2: second.year ? String(second.year).padStart(4, '0') : '', month2: part(second.month), day2: part(second.day) };
}

function genealogyDateBounds(input)
{
    const value = normalizeGenealogyDateInput(input);
    if (value.state !== 'known') return null;
    const first = genealogyPartBounds(value.first, value.calendar);
    if (value.dateType === 'About / Circa') return null;
    if (value.dateType === 'Before') return first ? { min: -Infinity, max: first.min - 1 } : null;
    if (value.dateType === 'After') return first ? { min: first.max + 1, max: Infinity } : null;
    if (value.dateType === 'Between')
    {
        const second = genealogyPartBounds(value.second, value.calendar);
        return first || second ? { min: first?.min ?? -Infinity, max: second?.max ?? Infinity } : null;
    }
    return first;
}

function genealogyDateSortValue(input)
{
    const value = normalizeGenealogyDateInput(input);
    return genealogyPartBounds(value.first, value.calendar)?.min ?? genealogyPartBounds(value.second, value.calendar)?.min ?? Infinity;
}

function genealogyDateDefinitelyAfter(first, second)
{
    const a = genealogyDateBounds(first), b = genealogyDateBounds(second);
    return Boolean(a && b && a.min > b.max);
}

function genealogyDateMatchesYearFilter(input, range)
{
    if (range?.mode === 'known' || range?.mode === 'unknown')
    {
        const value = normalizeGenealogyDateInput(input);
        return Boolean(value.first?.year || value.second?.year) === (range.mode === 'known');
    }
    if (!range?.mode || !Number.isInteger(Number(range.from)) || !range.from) return true;
    const value = normalizeGenealogyDateInput(input);
    if (!value.first?.year && !value.second?.year) return false;
    const bounds = genealogyDateBounds(value) || genealogyPartBounds(value.first, value.calendar);
    if (!bounds) return false;
    const first = Number(range.from), last = Number(range.to || range.from);
    const min = range.mode === 'before' ? -Infinity : range.mode === 'after'
        ? genealogyDayNumber(first, 12, 31) + 1 : genealogyDayNumber(first, 1, 1);
    const max = range.mode === 'after' ? Infinity : range.mode === 'before'
        ? genealogyDayNumber(first, 1, 1) - 1 : genealogyDayNumber(last, 12, 31);
    return bounds.min <= max && bounds.max >= min;
}

function genealogyDatesCompatible(left, right)
{
    const a = normalizeGenealogyDateInput(left), b = normalizeGenealogyDateInput(right);
    if (a.state !== 'known' || b.state !== 'known') return true;
    const ab = genealogyDateBounds(a), bb = genealogyDateBounds(b);
    if (ab && bb && (ab.min > bb.max || bb.min > ab.max)) return false;
    if (a.calendar !== b.calendar || a.dateType !== 'Exact date' || b.dateType !== 'Exact date') return true;
    return ['year', 'month', 'day'].every(key => !a.first[key] || !b.first[key] || a.first[key] === b.first[key]);
}

function genealogyCivilFromDay(number)
{
    const a = number + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
    const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
    return { year: 100 * b + d - 4800 + Math.floor(m / 10), month: m + 3 - 12 * Math.floor(m / 10),
        day: e - Math.floor((153 * m + 2) / 5) + 1 };
}

function genealogyJulianFromDay(number)
{
    const c = number + 32082, d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4);
    const m = Math.floor((5 * e + 2) / 153);
    return { year: d - 4800 + Math.floor(m / 10), month: m + 3 - 12 * Math.floor(m / 10),
        day: e - Math.floor((153 * m + 2) / 5) + 1 };
}

// The same day in another calendar, or null when the date lacks a day, month or year
// (a partial date has no single equivalent) or the result falls outside years 1–9999.
function convertGenealogyDateParts(parts, from, to)
{
    const year = Number(parts?.year), month = Number(parts?.month), day = Number(parts?.day);
    if (!genealogyDateParts(year, month, day, from) || !year || !month || !day) return null;
    if (from === to) return { year, month, day };
    const number = genealogyDayNumber(year, month, day, from);
    const result = to === 'Julian' ? genealogyJulianFromDay(number) : genealogyCivilFromDay(number);
    return result.year >= 1 && result.year <= 9999 ? result : null;
}

function suggestedRelativeLivingStatus(birth, relationshipType, currentYear = new Date().getFullYear())
{
    const threshold = relationshipType === 'child' ? 140
        : ['parent', 'sibling', 'partner'].includes(relationshipType) ? 125 : null;
    if (!threshold || !Number.isInteger(currentYear)) return null;
    const value = normalizeGenealogyDateInput(birth);
    const bounds = genealogyDateBounds(value);
    if (!bounds || !Number.isFinite(bounds.max)) return null;
    const cutoff = genealogyDayNumber(currentYear - threshold, 12, 31, value.calendar);
    return bounds.max <= cutoff ? 'Deceased' : null;
}

function genealogyAgeRange(birth, occurrence = undefined)
{
    const now = new Date();
    const end = occurrence === undefined ? buildGenealogyDateFromParts('Exact date', { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }).value : occurrence;
    const a = genealogyDateBounds(birth), b = genealogyDateBounds(end);
    if (!a || !b || ![a.min, a.max, b.min, b.max].every(Number.isFinite) || b.max < a.min) return null;
    const age = (from, to) =>
    {
        const x = genealogyCivilFromDay(from), y = genealogyCivilFromDay(to);
        return y.year - x.year - (y.month < x.month || y.month === x.month && y.day < x.day ? 1 : 0);
    };
    const low = Math.max(0, age(a.max, b.min)), high = age(a.min, b.max);
    return low === high ? low : `${low}–${high}`;
}
