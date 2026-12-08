// Derived, session-only genealogical consistency & Insights engine and cooperative scheduler.
// Computes advisory findings from canonical records without modifying validation or authoring Recent activity.

const PROJECT_INSIGHT_RULES = Object.freeze([
    Object.freeze({
        id: 'death-before-birth',
        version: 1,
        severity: 'contradiction',
        toggleable: false,
        domains: ['people'],
        title: 'Death recorded before birth',
        description: 'Recorded death date precedes recorded birth date.'
    }),
    Object.freeze({
        id: 'marriage-outside-lifespan',
        version: 1,
        severity: 'contradiction',
        toggleable: false,
        domains: ['people', 'families'],
        title: 'Marriage outside participant lifespan',
        description: 'Recorded marriage occurs before a spouse’s birth or after their death.'
    }),
    Object.freeze({
        id: 'life-event-outside-lifespan',
        version: 1,
        severity: 'contradiction',
        toggleable: false,
        domains: ['people', 'families'],
        title: 'Life event outside lifespan',
        description: 'Recorded life event occurs before birth or after death.'
    }),
    Object.freeze({
        id: 'biological-parent-born-after-child',
        version: 1,
        severity: 'contradiction',
        toggleable: false,
        domains: ['people', 'families'],
        title: 'Biological parent born after child',
        description: 'Explicit biological parent is recorded as born after their child.'
    }),
    Object.freeze({
        id: 'biological-mother-deceased-before-childbirth',
        version: 1,
        severity: 'contradiction',
        toggleable: false,
        domains: ['people', 'families'],
        title: 'Biological mother deceased before childbirth',
        description: 'Explicit biological mother is recorded as deceased before the child’s birth.'
    }),
    Object.freeze({
        id: 'unusual-biological-parent-age',
        version: 1,
        severity: 'warning',
        toggleable: true,
        domains: ['people', 'families'],
        title: 'Unusual biological parent age',
        description: 'Explicit biological parent age at child’s birth is outside expected bounds (mother under 14 or over 50; father under 14 or over 65).'
    }),
    Object.freeze({
        id: 'unusually-long-lifespan',
        version: 1,
        severity: 'warning',
        toggleable: true,
        domains: ['people'],
        title: 'Unusually long lifespan',
        description: 'Recorded age from birth to death exceeds 110 years.'
    }),
    Object.freeze({
        id: 'unusually-young-marriage-age',
        version: 1,
        severity: 'warning',
        toggleable: true,
        domains: ['people', 'families'],
        title: 'Unusually young marriage age',
        description: 'Participant’s recorded age at marriage is under 14 years.'
    }),
    Object.freeze({
        id: 'potential-duplicate-people',
        version: 1,
        severity: 'warning',
        toggleable: true,
        domains: ['people', 'families', 'places'],
        title: 'Potential duplicate people',
        description: 'Two people share strong identifying details and independent corroborating evidence.'
    }),
    Object.freeze({
        id: 'possible-posthumous-paternity',
        version: 1,
        severity: 'warning',
        toggleable: true,
        domains: ['people', 'families'],
        title: 'Possible posthumous paternity inconsistency',
        description: 'Child’s birth is recorded at least 9 calendar months after the explicit biological father’s death.'
    })
]);

const PROJECT_INSIGHT_RULE_MAP = new Map(PROJECT_INSIGHT_RULES.map(rule => [rule.id, rule]));
const PROJECT_INSIGHT_WARNING_RULE_IDS = Object.freeze(
    PROJECT_INSIGHT_RULES.filter(rule => rule.toggleable).map(rule => rule.id)
);

const INSIGHTS_LIFE_EVENT_FACT_LABELS = new Set(['graduation', 'christening']);
const INSIGHTS_PARTNER_LIVING_EVENT_TAGS = new Set(['DIV', 'ANUL', 'ENGA']);
const INSIGHTS_APPROX_MARGIN_YEARS = 2;
const INSIGHTS_SLICE_BUDGET_MS = 10;
const INSIGHTS_COALESCE_DELAY_MS = 120;
const INSIGHTS_DUPLICATE_SURNAME_PARTITION_THRESHOLD = 60;
const INSIGHTS_DUPLICATE_BUCKET_CAP = 80;

const INSIGHTS_CYRILLIC = Object.freeze({
    а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'yo', є: 'ye', ж: 'zh',
    з: 'z', и: 'i', і: 'i', ї: 'yi', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
    п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch',
    ш: 'sh', щ: 'sh', ь: '', ы: 'y', ъ: '', э: 'e', ю: 'yu', я: 'ya'
});

let insightsRuntime = {
    projectId: '',
    generation: -1,
    timerId: null,
    debounceId: null,
    snapshot: null,
    activeJob: null,
    baseline: null,
    pendingDirty: null
};

// ---------- Exact Calendar & Interval Arithmetic ----------

function insightMonthDays(year, month, calendar = 'Gregorian')
{
    if (typeof genealogyMonthDays === 'function')
        return genealogyMonthDays(year, month, calendar);
    if (Number(month) === 2)
    {
        if (!year) return 29;
        const leap = Number(year) % 4 === 0 && (calendar === 'Julian' || Number(year) % 100 !== 0 || Number(year) % 400 === 0);
        return leap ? 29 : 28;
    }
    return [4, 6, 9, 11].includes(Number(month)) ? 30 : 31;
}

function gregorianToJdn(year, month, day)
{
    const a = Math.floor((14 - month) / 12);
    const y = year + 4800 - a;
    const m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y
        + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function julianToJdn(year, month, day)
{
    const a = Math.floor((14 - month) / 12);
    const y = year + 4800 - a;
    const m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
}

function jdnToGregorian(jdn)
{
    const a = jdn + 32044;
    const b = Math.floor((4 * a + 3) / 146097);
    const c = a - Math.floor((146097 * b) / 4);
    const d = Math.floor((4 * c + 3) / 1461);
    const e = c - Math.floor((1461 * d) / 4);
    const m = Math.floor((5 * e + 2) / 153);
    const day = e - Math.floor((153 * m + 2) / 5) + 1;
    const month = m + 3 - 12 * Math.floor(m / 10);
    const year = 100 * b + d - 4800 + Math.floor(m / 10);
    return { year, month, day };
}

function calendarToJdn(year, month, day, calendar = 'Gregorian')
{
    return calendar === 'Julian' ? julianToJdn(year, month, day) : gregorianToJdn(year, month, day);
}

function insightDatePartsRange(parts, calendar = 'Gregorian')
{
    if (!parts || !Number.isInteger(parts.year) || parts.year < 1 || parts.year > 9999) return null;
    const minMonth = Number.isInteger(parts.month) ? parts.month : 1;
    const maxMonth = Number.isInteger(parts.month) ? parts.month : 12;
    const minDay = Number.isInteger(parts.day) ? parts.day : 1;
    const maxDay = Number.isInteger(parts.day) ? parts.day : insightMonthDays(parts.year, maxMonth, calendar);
    if (minMonth < 1 || minMonth > 12 || maxMonth < 1 || maxMonth > 12) return null;
    if (minDay < 1 || minDay > insightMonthDays(parts.year, minMonth, calendar)) return null;
    if (maxDay < 1 || maxDay > insightMonthDays(parts.year, maxMonth, calendar)) return null;
    return {
        minJdn: calendarToJdn(parts.year, minMonth, minDay, calendar),
        maxJdn: calendarToJdn(parts.year, maxMonth, maxDay, calendar)
    };
}

function shiftGregorianYears(gDate, deltaYears)
{
    const targetYear = gDate.year + deltaYears;
    if (targetYear < -4000 || targetYear > 12000) return null;
    const maxDay = insightMonthDays(targetYear, gDate.month, 'Gregorian');
    return {
        year: targetYear,
        month: gDate.month,
        day: Math.min(gDate.day, maxDay)
    };
}

function addCalendarMonthsGregorian(gDate, months)
{
    const totalMonths = (gDate.year * 12) + (gDate.month - 1) + months;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
    const maxDay = insightMonthDays(nextYear, nextMonth, 'Gregorian');
    return {
        year: nextYear,
        month: nextMonth,
        day: Math.min(gDate.day, maxDay)
    };
}

function insightFormatDate(dateObj)
{
    if (!dateObj) return '';
    if (typeof genealogyDateDisplay === 'function')
    {
        const text = genealogyDateDisplay(dateObj);
        if (text) return text;
    }
    return dateObj.dateLabel || dateObj.date || dateObj.originalText || '';
}

function dateToFeasibleInterval(dateObj, { approxMarginYears = INSIGHTS_APPROX_MARGIN_YEARS } = {})
{
    if (!dateObj || typeof dateObj !== 'object') return null;
    if (dateObj.state === 'empty' || dateObj.state === 'text') return null;
    const calendar = dateObj.calendar === 'Julian' ? 'Julian' : 'Gregorian';
    const rawType = typeof normalizeGenealogyDateType === 'function'
        ? normalizeGenealogyDateType(dateObj.dateType)
        : (dateObj.dateType || 'Exact date');
    const first = insightDatePartsRange(dateObj.first, calendar);
    if (!first) return null;

    if (rawType === 'Exact date')
    {
        return {
            minJdn: first.minJdn,
            maxJdn: first.maxJdn,
            dateType: rawType,
            calendar,
            exactYear: Number.isInteger(dateObj.first?.year) ? dateObj.first.year : null,
            display: insightFormatDate(dateObj)
        };
    }
    if (rawType === 'Between')
    {
        const second = insightDatePartsRange(dateObj.second, calendar);
        if (!second || second.maxJdn < first.minJdn) return null;
        return {
            minJdn: first.minJdn,
            maxJdn: second.maxJdn,
            dateType: rawType,
            calendar,
            exactYear: dateObj.first?.year === dateObj.second?.year ? dateObj.first.year : null,
            display: insightFormatDate(dateObj)
        };
    }
    if (rawType === 'Before')
    {
        return {
            minJdn: -Infinity,
            maxJdn: first.minJdn - 1,
            dateType: rawType,
            calendar,
            exactYear: null,
            display: insightFormatDate(dateObj)
        };
    }
    if (rawType === 'After')
    {
        return {
            minJdn: first.maxJdn + 1,
            maxJdn: Infinity,
            dateType: rawType,
            calendar,
            exactYear: null,
            display: insightFormatDate(dateObj)
        };
    }
    // About / Circa and Calculated expand by conservative ±approxMarginYears margin.
    const minG = jdnToGregorian(first.minJdn);
    const maxG = jdnToGregorian(first.maxJdn);
    const shiftedMin = shiftGregorianYears(minG, -approxMarginYears);
    const shiftedMax = shiftGregorianYears(maxG, approxMarginYears);
    return {
        minJdn: shiftedMin ? gregorianToJdn(shiftedMin.year, shiftedMin.month, shiftedMin.day) : -Infinity,
        maxJdn: shiftedMax ? gregorianToJdn(shiftedMax.year, shiftedMax.month, shiftedMax.day) : Infinity,
        dateType: rawType,
        calendar,
        exactYear: Number.isInteger(dateObj.first?.year) ? dateObj.first.year : null,
        display: insightFormatDate(dateObj)
    };
}

function wholeYearsBetweenJdn(startJdn, endJdn)
{
    if (!Number.isFinite(startJdn) || !Number.isFinite(endJdn)) return null;
    const start = jdnToGregorian(startJdn);
    const end = jdnToGregorian(endJdn);
    let years = end.year - start.year;
    if (end.month < start.month || (end.month === start.month && end.day < start.day)) years -= 1;
    return years;
}

function ageYearsRange(birthInterval, eventInterval)
{
    if (!birthInterval || !eventInterval) return { minAge: null, maxAge: null };
    const minAge = Number.isFinite(birthInterval.maxJdn) && Number.isFinite(eventInterval.minJdn)
        ? wholeYearsBetweenJdn(birthInterval.maxJdn, eventInterval.minJdn)
        : null;
    const maxAge = Number.isFinite(birthInterval.minJdn) && Number.isFinite(eventInterval.maxJdn)
        ? wholeYearsBetweenJdn(birthInterval.minJdn, eventInterval.maxJdn)
        : null;
    return { minAge, maxAge };
}

function addCalendarMonthsJdn(baseJdn, months)
{
    if (!Number.isFinite(baseJdn)) return null;
    const greg = jdnToGregorian(baseJdn);
    const shifted = addCalendarMonthsGregorian(greg, months);
    return gregorianToJdn(shifted.year, shifted.month, shifted.day);
}

// ---------- Canonical Fact & Fingerprint Helpers ----------

function insightPersonLabel(person)
{
    if (!person) return '';
    if (typeof formatPersonFullName === 'function')
    {
        const label = formatPersonFullName(person);
        if (label) return label;
    }
    const n = person.names || {};
    return [n.prefix, n.first, n.middle, n.last, n.suffix].map(v => String(v || '').trim()).filter(Boolean).join(' ')
        || person.id || '';
}

function canonicalDateFingerprintPart(dateObj)
{
    if (!dateObj || typeof dateObj !== 'object' || dateObj.state === 'empty' || dateObj.state === 'text') return '';
    const f = dateObj.first || {};
    const s = dateObj.second || {};
    const cal = dateObj.calendar === 'Julian' ? 'J' : 'G';
    const type = String(dateObj.dateType || 'Exact date');
    const firstPart = `${f.year ?? ''}-${f.month ?? ''}-${f.day ?? ''}`;
    const secondPart = s && s.year != null ? `${s.year ?? ''}-${s.month ?? ''}-${s.day ?? ''}` : '';
    return `${cal}|${type}|${firstPart}|${secondPart}`;
}

function computeFindingFingerprint(ruleId, facts)
{
    const raw = JSON.stringify([ruleId, facts]);
    let hash1 = 0x811c9dc5;
    let hash2 = 0x9e3779b9;
    for (let i = 0; i < raw.length; i += 1)
    {
        const code = raw.charCodeAt(i);
        hash1 ^= code;
        hash1 = Math.imul(hash1, 0x01000193) >>> 0;
        hash2 ^= code + i;
        hash2 = Math.imul(hash2, 0x85ebca6b) >>> 0;
    }
    return `v1:${hash1.toString(36)}-${hash2.toString(36)}:${raw.length}`;
}

function insightNormalizedPlaceKey(event, placesById)
{
    const place = event?.placeId && placesById ? placesById.get(event.placeId) : null;
    const text = place?.name || event?.placeText || '';
    return String(text).normalize('NFKC').trim().toLowerCase().split(',')[0].trim();
}

function insightPersonDuplicateFingerprintPart(person, placesById)
{
    const n = person?.names || {};
    return [
        String(n.first || '').trim().toLowerCase(),
        String(n.middle || '').trim().toLowerCase(),
        String(n.last || '').trim().toLowerCase(),
        String(n.maiden || '').trim().toLowerCase(),
        String(person?.profile?.alternativeNames || '').trim().toLowerCase(),
        String(person?.gender || '').toLowerCase(),
        canonicalDateFingerprintPart(person?.birth),
        canonicalDateFingerprintPart(person?.death),
        insightNormalizedPlaceKey(person?.birth, placesById),
        insightNormalizedPlaceKey(person?.death, placesById)
    ];
}

function resolveBiologicalParentRoleStrict(family, parentId, person)
{
    const partnerA = family?.partnerAId || '';
    const partnerB = family?.partnerBId || '';
    const hint = partnerA === parentId
        ? family?.partnerARoleHint || ''
        : partnerB === parentId
            ? family?.partnerBRoleHint || ''
            : '';
    const gender = String(person?.gender || '').toLowerCase();
    if (hint === 'HUSB')
    {
        if (gender === 'female') return '';
        return 'father';
    }
    if (hint === 'WIFE')
    {
        if (gender === 'male') return '';
        return 'mother';
    }
    if (gender === 'male') return 'father';
    if (gender === 'female') return 'mother';
    return '';
}

function insightParentChildType(family, parentId, childId)
{
    if (typeof parentChildRelationshipType === 'function')
        return parentChildRelationshipType(family, parentId, childId);
    const key = `${parentId}|${childId}`;
    return family?.parentChildTypes?.[key] || 'Unknown parentage';
}

// ---------- Duplicate Normalization & Scoring Helpers ----------

function insightNormToken(value)
{
    return String(value ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function insightLatinToken(value)
{
    return insightNormToken(value).replace(/[а-яёіїєґ]/g, ch => INSIGHTS_CYRILLIC[ch] ?? ch);
}

function insightMeaningfulName(value)
{
    const clean = insightNormToken(value);
    return clean.length >= 2 && !['unknown', 'unnamed', 'неизвестно', 'неизвестный', 'неизвестная', 'unknown father', 'unknown mother'].includes(clean);
}

function insightEditDistance(left, right, maxDist)
{
    if (Math.abs(left.length - right.length) > maxDist) return maxDist + 1;
    let row = Array.from({ length: right.length + 1 }, (_, i) => i);
    for (let i = 1; i <= left.length; i += 1)
    {
        const next = [i];
        let smallest = i;
        for (let j = 1; j <= right.length; j += 1)
        {
            const cost = left[i - 1] === right[j - 1] ? 0 : 1;
            const value = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + cost);
            next[j] = value;
            smallest = Math.min(smallest, value);
        }
        if (smallest > maxDist) return maxDist + 1;
        row = next;
    }
    return row[right.length];
}

function insightNamePairSimilarity(leftList, rightList)
{
    let best = 0;
    for (const rawA of leftList)
    {
        if (!insightMeaningfulName(rawA)) continue;
        const aNorm = insightLatinToken(rawA);
        for (const rawB of rightList)
        {
            if (!insightMeaningfulName(rawB)) continue;
            const bNorm = insightLatinToken(rawB);
            if (aNorm === bNorm) return 3;
            const minLen = Math.min(aNorm.length, bNorm.length);
            const limit = minLen >= 6 ? 2 : minLen >= 4 ? 1 : 0;
            if (limit > 0 && Math.max(aNorm.length, bNorm.length) <= 48
                && insightEditDistance(aNorm, bNorm, limit) <= limit)
                best = Math.max(best, 2);
        }
    }
    return best;
}

function insightPersonNameTokens(person)
{
    const n = person?.names || {};
    const aliases = String(person?.profile?.alternativeNames || '')
        .split(/[;|\n]+/)
        .map(part => insightNormToken(part).split(/[\s,()]+/).filter(insightMeaningfulName))
        .filter(parts => parts.length);
    const first = [n.first, ...aliases.map(parts => parts[0])].filter(insightMeaningfulName);
    const surnames = [
        n.last,
        n.maiden,
        ...aliases.filter(parts => parts.length >= 2).map(parts => parts.at(-1))
    ].filter(insightMeaningfulName);
    return { first, surnames };
}

function insightDatesCompatibleForDuplicate(leftInterval, rightInterval)
{
    if (!leftInterval || !rightInterval) return { status: 'missing' };
    // Non-overlapping by > 5 years (approx 1826 days) -> hard conflict
    if (Number.isFinite(leftInterval.maxJdn) && Number.isFinite(rightInterval.minJdn))
    {
        const gapAfterLeft = rightInterval.minJdn - leftInterval.maxJdn;
        if (gapAfterLeft > 1826) return { status: 'conflict' };
    }
    if (Number.isFinite(rightInterval.maxJdn) && Number.isFinite(leftInterval.minJdn))
    {
        const gapAfterRight = leftInterval.minJdn - rightInterval.maxJdn;
        if (gapAfterRight > 1826) return { status: 'conflict' };
    }
    const overlap = Math.min(leftInterval.maxJdn, rightInterval.maxJdn) >= Math.max(leftInterval.minJdn, rightInterval.minJdn);
    const yearsClose = leftInterval.exactYear && rightInterval.exactYear
        && Math.abs(leftInterval.exactYear - rightInterval.exactYear) <= 2;
    if (overlap || yearsClose) return { status: 'match', strong: true };
    return { status: 'weak' };
}

// ---------- Presentation-Time Localization & Formatting ----------

const INSIGHT_RULE_ID_FROM_TITLE = Object.freeze(
    Object.fromEntries(PROJECT_INSIGHT_RULES.map(rule => [rule.title, rule.id]))
);

const INSIGHT_ROLE_KEY_MAP = Object.freeze({
    'Biological parent → Child': 'biologicalParentChild',
    'Biological mother → Child': 'biologicalMotherChild',
    'Biological father → Child': 'biologicalFatherChild'
});

const INSIGHT_EVENT_LABEL_KEY_MAP = Object.freeze({
    'Baptism': 'baptism',
    'Christening': 'christening',
    'Graduation': 'graduation',
    'Divorce': 'divorce',
    'Annulment': 'annulment',
    'Engagement': 'engagement'
});

const INSIGHT_TEMPLATE_KEY_MAP = Object.freeze({
    '{person}: death ({death}) precedes birth ({birth}).': 'deathBeforeBirthSummary',
    'Death {death} · Birth {birth}': 'deathBeforeBirthSubtitle',
    'Birth: {date}': 'birthDate',
    'Death: {date}': 'deathDate',
    '{person}: recorded lifespan exceeds 110 years (minimum {age} years).': 'longLifespanSummary',
    'Birth {birth} · Death {death} · Min {age} yrs': 'longLifespanSubtitle',
    'Minimum age: {age} years': 'minimumAgeYears',
    '{person}: {eventLabel} ({event}) occurs before birth.': 'lifeEventBeforeBirthSummary',
    '{person}: {eventLabel} ({event}) occurs after death.': 'lifeEventAfterDeathSummary',
    '{eventLabel} {event} · Birth {date}': 'lifeEventBeforeBirthSubtitle',
    '{eventLabel} {event} · Death {date}': 'lifeEventAfterDeathSubtitle',
    '{label}: {value}': 'labelValue',
    '{person}: marriage ({event}) occurs before birth.': 'marriageBeforeBirthSummary',
    '{person}: marriage ({event}) occurs after death.': 'marriageAfterDeathSummary',
    'Marriage {event} · Birth {date}': 'marriageBeforeBirthSubtitle',
    'Marriage {event} · Death {date}': 'marriageAfterDeathSubtitle',
    'Marriage: {date}': 'marriageDate',
    '{person}: marriage ({event}) recorded under age 14 (maximum {age} years).': 'youngMarriageSummary',
    'Marriage {event} · Max {age} yrs': 'youngMarriageSubtitle',
    'Maximum age: {age} years': 'maximumAgeYears',
    'Biological parent {parent} ({parentBirth}) is born after child {child} ({childBirth}).': 'parentBornAfterChildSummary',
    'Parent birth: {date}': 'parentBirthDate',
    'Child birth: {date}': 'childBirthDate',
    'Parent birth {parentBirth} · Child birth {childBirth}': 'parentBirthChildBirthSubtitle',
    'Biological mother {mother} died ({motherDeath}) before {child}’s birth ({childBirth}).': 'motherDeceasedBeforeChildbirthSummary',
    'Mother death: {date}': 'motherDeathDate',
    'Mother death {motherDeath} · Child birth {childBirth}': 'motherDeathChildBirthSubtitle',
    'Biological mother {parent} age at {child}’s birth is under 14 (max {age} years).': 'unusualMotherYoungSummary',
    'Biological father {parent} age at {child}’s birth is under 14 (max {age} years).': 'unusualFatherYoungSummary',
    'Biological mother {parent} age at {child}’s birth is over {bound} (min {age} years).': 'unusualMotherOldSummary',
    'Biological father {parent} age at {child}’s birth is over {bound} (min {age} years).': 'unusualFatherOldSummary',
    'Maximum age at childbirth: {age} years': 'maxAgeAtChildbirth',
    'Minimum age at childbirth: {age} years': 'minAgeAtChildbirth',
    'Max age {age} yrs · Child birth {childBirth}': 'maxAgeChildBirthSubtitle',
    'Min age {age} yrs · Child birth {childBirth}': 'minAgeChildBirthSubtitle',
    '{child} ({childBirth}) is recorded as born at least 9 calendar months after father {father}’s death ({fatherDeath}).': 'posthumousPaternitySummary',
    'Father death: {date}': 'fatherDeathDate',
    'Father death {fatherDeath} · Child birth {childBirth}': 'fatherDeathChildBirthSubtitle',
    'Exact name match': 'exactNameMatch',
    'Similar spelling': 'similarSpelling',
    'Birth dates compatible ({left} / {right})': 'birthDatesCompatible',
    'Death dates compatible ({left} / {right})': 'deathDatesCompatible',
    'Shared recorded parent ({name})': 'sharedRecordedParent',
    'Shared partner ({name})': 'sharedPartner',
    'Matching birthplace ({place})': 'matchingBirthplace',
    'Matching death place ({place})': 'matchingDeathPlace',
    '{left} and {right} may represent the same person.': 'potentialDuplicateSummary'
});

function resolveInsightPersonDisplayName(person, fallback = '')
{
    if (!person) return fallback || '';
    if (typeof peopleDisplayPersonName === 'function')
    {
        return peopleDisplayPersonName(person) || fallback || '';
    }
    return insightPersonLabel(person) || fallback || '';
}

function resolveInsightEventLabel(rawLabel, translate)
{
    const value = String(rawLabel ?? '');
    if (typeof peopleText === 'function')
    {
        const exactKey = INSIGHT_EVENT_LABEL_KEY_MAP[value];
        if (exactKey) return peopleText(`review.findings.eventLabels.${exactKey}`, value);
        if (value === 'Education start' || value === 'Occupation start')
        {
            const base = value.startsWith('Education')
                ? peopleText('facts.education', 'Education')
                : peopleText('facts.occupation', 'Occupation');
            return peopleText('review.findings.eventLabels.startSuffix', '{{label}} start', { label: base });
        }
        if (value === 'Education end' || value === 'Occupation end')
        {
            const base = value.startsWith('Education')
                ? peopleText('facts.education', 'Education')
                : peopleText('facts.occupation', 'Occupation');
            return peopleText('review.findings.eventLabels.endSuffix', '{{label}} end', { label: base });
        }
        return value;
    }
    return translate(value);
}

function resolveInsightTemplateText(template, translateFn = null, localizedOverrides = null)
{
    if (!template || !template.key) return '';
    const usePeopleCatalog = typeof translateFn !== 'function' && typeof peopleText === 'function';
    const translate = typeof translateFn === 'function'
        ? translateFn
        : (typeof t === 'function' ? t : (v => v));
    const params = { ...(template.params || {}) };
    const resolvedParams = {};
    for (const [key, val] of Object.entries(params))
    {
        if (key.endsWith('Key'))
        {
            const target = key.slice(0, -3);
            resolvedParams[target] = resolveInsightEventLabel(val, translate);
        }
        else
        {
            resolvedParams[key] = val;
        }
    }
    if (localizedOverrides && typeof localizedOverrides === 'object')
    {
        Object.assign(resolvedParams, localizedOverrides);
    }
    const mappedTemplateKey = usePeopleCatalog ? INSIGHT_TEMPLATE_KEY_MAP[template.key] : '';
    let out = mappedTemplateKey
        ? peopleText(`review.findings.templates.${mappedTemplateKey}`, template.key, resolvedParams)
        : translate(template.key);
    for (const [target, val] of Object.entries(resolvedParams))
    {
        out = out.replaceAll(`{${target}}`, String(val ?? ''));
    }
    return out;
}

function formatInsightFinding(finding)
{
    if (!finding)
    {
        return {
            ruleTitle: '',
            ruleDescription: '',
            leadTitle: '',
            roleLabel: '',
            subtitle: '',
            summary: '',
            evidenceLines: [],
            searchText: ''
        };
    }
    const usePeopleCatalog = typeof peopleText === 'function';
    const translate = typeof t === 'function' ? t : (v => v);
    const rule = PROJECT_INSIGHT_RULE_MAP.get(finding.ruleId);
    const ruleIdForKey = rule?.id || INSIGHT_RULE_ID_FROM_TITLE[finding.ruleTitle] || '';
    const rawRuleTitle = finding.ruleTitle || rule?.title || '';
    const rawRuleDesc = rule?.description || '';
    const ruleTitle = usePeopleCatalog && ruleIdForKey
        ? peopleText(`review.findings.rules.${ruleIdForKey}.title`, rawRuleTitle)
        : translate(rawRuleTitle);
    const ruleDescription = usePeopleCatalog && ruleIdForKey
        ? peopleText(`review.findings.rules.${ruleIdForKey}.description`, rawRuleDesc)
        : translate(rawRuleDesc);

    const lead = finding.rowLead || {};
    const leadIds = Array.isArray(lead.personIds) && lead.personIds.length
        ? lead.personIds
        : (finding.affectedPersonIds || []);
    const livePersonNameAt = (index, fallback = '') =>
    {
        const id = leadIds[index];
        const live = id && typeof getPerson === 'function' ? getPerson(id) : null;
        return live ? resolveInsightPersonDisplayName(live, fallback) : (lead.fallbackNames?.[id] || fallback || '');
    };
    const resolvedNames = leadIds.map(id =>
    {
        const live = typeof getPerson === 'function' ? getPerson(id) : null;
        return live ? resolveInsightPersonDisplayName(live) : (lead.fallbackNames?.[id] || '');
    }).filter(Boolean);

    const summaryParams = finding.summaryTemplate?.params || {};
    const summaryOverrides = {};
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'person'))
    {
        summaryOverrides.person = livePersonNameAt(0, summaryParams.person);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'parent'))
    {
        summaryOverrides.parent = livePersonNameAt(0, summaryParams.parent);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'mother'))
    {
        summaryOverrides.mother = livePersonNameAt(0, summaryParams.mother);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'father'))
    {
        summaryOverrides.father = livePersonNameAt(0, summaryParams.father);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'child'))
    {
        summaryOverrides.child = livePersonNameAt(1, summaryParams.child);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'left'))
    {
        summaryOverrides.left = livePersonNameAt(0, summaryParams.left);
    }
    if (Object.prototype.hasOwnProperty.call(summaryParams, 'right'))
    {
        summaryOverrides.right = livePersonNameAt(1, summaryParams.right);
    }

    const summary = finding.summaryTemplate
        ? resolveInsightTemplateText(finding.summaryTemplate, null, summaryOverrides)
        : (finding.summary || '');
    const resolveEvidenceOverrides = tpl =>
    {
        const p = tpl?.params;
        if (!p) return null;
        const overrides = {};
        if (p.personId && typeof getPerson === 'function')
        {
            const live = getPerson(p.personId);
            if (live) overrides.name = resolveInsightPersonDisplayName(live, p.name || '');
        }
        if (p.placeOwnerId && p.placeFieldPath && typeof getPerson === 'function'
            && typeof peopleDisplayPlaceEvent === 'function')
        {
            const liveOwner = getPerson(p.placeOwnerId);
            if (liveOwner)
            {
                overrides.place = peopleDisplayPlaceEvent(
                    'person',
                    liveOwner,
                    p.placeFieldPath,
                    p.placeId || '',
                    p.place || ''
                ) || p.place || '';
            }
        }
        return overrides;
    };
    const evidenceLines = Array.isArray(finding.evidenceTemplates)
        ? finding.evidenceTemplates
            .map(tpl => resolveInsightTemplateText(tpl, null, resolveEvidenceOverrides(tpl)))
            .filter(Boolean)
        : (finding.evidence || []);

    const leadTitle = resolvedNames.length
        ? resolvedNames.join(lead.isPair ? ' ↔ ' : ' · ')
        : summary;
    const roleKeyShort = lead.roleKey ? INSIGHT_ROLE_KEY_MAP[lead.roleKey] : '';
    const roleLabel = lead.roleKey
        ? (usePeopleCatalog && roleKeyShort
            ? peopleText(`review.findings.roles.${roleKeyShort}`, lead.roleKey)
            : translate(lead.roleKey))
        : '';
    const subtitle = lead.subtitleTemplate
        ? resolveInsightTemplateText(lead.subtitleTemplate, null)
        : evidenceLines.slice(0, 2).join(' · ');

    const rawEnglish = [
        finding.ruleTitle || rule?.title || '',
        finding.summaryTemplate ? resolveInsightTemplateText(finding.summaryTemplate, v => v) : (finding.summary || ''),
        ...(Array.isArray(finding.evidenceTemplates)
            ? finding.evidenceTemplates.map(tpl => resolveInsightTemplateText(tpl, v => v))
            : (finding.evidence || []))
    ].join(' ');

    const searchText = [
        ruleTitle,
        leadTitle,
        roleLabel,
        subtitle,
        summary,
        ...evidenceLines,
        rawEnglish
    ].filter(Boolean).join(' ').toLowerCase();

    return {
        ruleTitle,
        ruleDescription,
        leadTitle,
        roleLabel,
        subtitle,
        summary,
        evidenceLines,
        searchText
    };
}

// ---------- Rule Evaluation Engine (Per Person / Per Family / Duplicate Index) ----------

function makeInsightFinding({
    projectId,
    ruleId,
    severity,
    targetKey,
    targetRefs,
    affectedPersonIds,
    primaryPersonId,
    title,
    summary = '',
    summaryTemplate = null,
    evidence = [],
    evidenceTemplates = null,
    rowLead = null,
    fingerprintFacts,
    duplicateComparison = null
})
{
    const rule = PROJECT_INSIGHT_RULE_MAP.get(ruleId);
    const renderedSummary = summaryTemplate
        ? resolveInsightTemplateText(summaryTemplate, v => v)
        : summary;
    const renderedEvidence = Array.isArray(evidenceTemplates)
        ? evidenceTemplates.map(tpl => resolveInsightTemplateText(tpl, v => v)).filter(Boolean)
        : (evidence || []).filter(Boolean);
    return {
        id: `${ruleId}|${targetKey}`,
        projectId,
        ruleId,
        ruleVersion: rule?.version || 1,
        severity: severity || rule?.severity || 'warning',
        ruleTitle: rule?.title || title,
        title: title || rule?.title || ruleId,
        summary: renderedSummary,
        summaryTemplate,
        evidence: renderedEvidence,
        evidenceTemplates,
        rowLead,
        targetKey,
        targetRefs,
        affectedPersonIds: [...new Set((affectedPersonIds || []).filter(Boolean))],
        primaryPersonId: primaryPersonId || targetRefs.personIds?.[0] || '',
        evidenceFingerprint: computeFindingFingerprint(ruleId, fingerprintFacts),
        duplicateComparison
    };
}

function evaluatePersonInsightRules(projectId, person, birthInterval, deathInterval)
{
    const out = [];
    const personLabel = insightPersonLabel(person);

    // 1. Death before birth (Contradiction)
    if (birthInterval && deathInterval && deathInterval.maxJdn < birthInterval.minJdn)
    {
        out.push(makeInsightFinding({
            projectId,
            ruleId: 'death-before-birth',
            targetKey: `person:${person.id}`,
            targetRefs: { personIds: [person.id], familyIds: [], eventIds: [] },
            affectedPersonIds: [person.id],
            primaryPersonId: person.id,
            title: 'Death recorded before birth',
            summaryTemplate: {
                key: '{person}: death ({death}) precedes birth ({birth}).',
                params: { person: personLabel, death: deathInterval.display, birth: birthInterval.display }
            },
            evidenceTemplates: [
                { key: 'Birth: {date}', params: { date: birthInterval.display } },
                { key: 'Death: {date}', params: { date: deathInterval.display } }
            ],
            rowLead: {
                personIds: [person.id],
                fallbackNames: { [person.id]: personLabel },
                subtitleTemplate: {
                    key: 'Death {death} · Birth {birth}',
                    params: { death: deathInterval.display, birth: birthInterval.display }
                }
            },
            fingerprintFacts: [
                canonicalDateFingerprintPart(person.birth),
                canonicalDateFingerprintPart(person.death)
            ]
        }));
    }

    // 7. Unusually long lifespan (Warning)
    if (birthInterval && deathInterval && !(deathInterval.maxJdn < birthInterval.minJdn))
    {
        const { minAge } = ageYearsRange(birthInterval, deathInterval);
        if (minAge !== null && minAge > 110)
        {
            out.push(makeInsightFinding({
                projectId,
                ruleId: 'unusually-long-lifespan',
                targetKey: `person:${person.id}`,
                targetRefs: { personIds: [person.id], familyIds: [], eventIds: [] },
                affectedPersonIds: [person.id],
                primaryPersonId: person.id,
                title: 'Unusually long lifespan',
                summaryTemplate: {
                    key: '{person}: recorded lifespan exceeds 110 years (minimum {age} years).',
                    params: { person: personLabel, age: String(minAge) }
                },
                evidenceTemplates: [
                    { key: 'Birth: {date}', params: { date: birthInterval.display } },
                    { key: 'Death: {date}', params: { date: deathInterval.display } },
                    { key: 'Minimum age: {age} years', params: { age: String(minAge) } }
                ],
                rowLead: {
                    personIds: [person.id],
                    fallbackNames: { [person.id]: personLabel },
                    subtitleTemplate: {
                        key: 'Birth {birth} · Death {death} · Min {age} yrs',
                        params: { birth: birthInterval.display, death: deathInterval.display, age: String(minAge) }
                    }
                },
                fingerprintFacts: [
                    canonicalDateFingerprintPart(person.birth),
                    canonicalDateFingerprintPart(person.death)
                ]
            }));
        }
    }

    // 3a. Personal life events (strict allowlist: BAPM, EDUC/OCCU fromDate/toDate, FACT Graduation/Christening)
    if (birthInterval || deathInterval)
    {
        const candidates = [];
        for (const [idx, event] of (person.events || []).entries())
        {
            if (event?.gedcomTag === 'BAPM' && event.date)
                candidates.push({ eventId: event.id || `evt-bapm-${idx}`, label: event.typeLabel || 'Baptism', dateObj: event.date });
        }
        for (const [idx, attr] of (person.attributes || []).entries())
        {
            const tag = attr?.tag;
            if (tag === 'EDUC' || tag === 'OCCU')
            {
                const baseLabel = tag === 'EDUC' ? 'Education' : 'Occupation';
                if (attr.fromDate)
                    candidates.push({ eventId: `${attr.id || `attr-${idx}`}:from`, label: `${baseLabel} start`, dateObj: attr.fromDate });
                if (attr.toDate)
                    candidates.push({ eventId: `${attr.id || `attr-${idx}`}:to`, label: `${baseLabel} end`, dateObj: attr.toDate });
            }
            else if (tag === 'FACT')
            {
                const typeLabel = String(attr.typeLabel || '').trim();
                if (INSIGHTS_LIFE_EVENT_FACT_LABELS.has(typeLabel.toLowerCase()) && attr.date)
                    candidates.push({ eventId: attr.id || `fact-${idx}`, label: typeLabel, dateObj: attr.date });
            }
        }
        for (const candidate of candidates)
        {
            const evInterval = dateToFeasibleInterval(candidate.dateObj);
            if (!evInterval) continue;
            const beforeBirth = birthInterval && evInterval.maxJdn < birthInterval.minJdn;
            const afterDeath = deathInterval && evInterval.minJdn > deathInterval.maxJdn;
            if (!beforeBirth && !afterDeath) continue;
            out.push(makeInsightFinding({
                projectId,
                ruleId: 'life-event-outside-lifespan',
                targetKey: `person:${person.id}|event:${candidate.eventId}`,
                targetRefs: { personIds: [person.id], familyIds: [], eventIds: [candidate.eventId] },
                affectedPersonIds: [person.id],
                primaryPersonId: person.id,
                title: 'Life event outside lifespan',
                summaryTemplate: {
                    key: beforeBirth ? '{person}: {eventLabel} ({event}) occurs before birth.' : '{person}: {eventLabel} ({event}) occurs after death.',
                    params: { person: personLabel, eventLabelKey: candidate.label, event: evInterval.display }
                },
                evidenceTemplates: [
                    { key: '{label}: {value}', params: { labelKey: candidate.label, value: evInterval.display } },
                    { key: beforeBirth ? 'Birth: {date}' : 'Death: {date}', params: { date: beforeBirth ? birthInterval.display : deathInterval.display } }
                ],
                rowLead: {
                    personIds: [person.id],
                    fallbackNames: { [person.id]: personLabel },
                    subtitleTemplate: {
                        key: beforeBirth ? '{eventLabel} {event} · Birth {date}' : '{eventLabel} {event} · Death {date}',
                        params: {
                            eventLabelKey: candidate.label,
                            event: evInterval.display,
                            date: beforeBirth ? birthInterval.display : deathInterval.display
                        }
                    }
                },
                fingerprintFacts: [
                    candidate.label,
                    canonicalDateFingerprintPart(candidate.dateObj),
                    beforeBirth ? canonicalDateFingerprintPart(person.birth) : canonicalDateFingerprintPart(person.death)
                ]
            }));
        }
    }

    return out;
}

function evaluateFamilyInsightRules(projectId, family, peopleById, intervalsById)
{
    const out = [];
    const partnerIds = [family.partnerAId, family.partnerBId].filter(id => id && peopleById.has(id));

    // Family events: MARR (Rules 2 & 8) + DIV/ANUL/ENGA (Rule 3b)
    for (const [evIdx, event] of (family.events || []).entries())
    {
        if (!event?.gedcomTag) continue;
        const evInterval = dateToFeasibleInterval(event.date);
        if (!evInterval) continue;
        const evId = event.id || `${family.id}-ev-${evIdx}`;

        if (event.gedcomTag === 'MARR')
        {
            for (const pid of partnerIds)
            {
                const person = peopleById.get(pid);
                const { birth, death } = intervalsById.get(pid) || {};
                const personLabel = insightPersonLabel(person);
                const beforeBirth = birth && evInterval.maxJdn < birth.minJdn;
                const afterDeath = death && evInterval.minJdn > death.maxJdn;

                if (beforeBirth || afterDeath)
                {
                    out.push(makeInsightFinding({
                        projectId,
                        ruleId: 'marriage-outside-lifespan',
                        targetKey: `person:${pid}|family:${family.id}|event:${evId}`,
                        targetRefs: { personIds: [pid], familyIds: [family.id], eventIds: [evId] },
                        affectedPersonIds: partnerIds,
                        primaryPersonId: pid,
                        title: 'Marriage outside participant lifespan',
                        summaryTemplate: {
                            key: beforeBirth ? '{person}: marriage ({event}) occurs before birth.' : '{person}: marriage ({event}) occurs after death.',
                            params: { person: personLabel, event: evInterval.display }
                        },
                        evidenceTemplates: [
                            { key: 'Marriage: {date}', params: { date: evInterval.display } },
                            { key: beforeBirth ? 'Birth: {date}' : 'Death: {date}', params: { date: beforeBirth ? birth.display : death.display } }
                        ],
                        rowLead: {
                            personIds: [pid],
                            fallbackNames: { [pid]: personLabel },
                            subtitleTemplate: {
                                key: beforeBirth ? 'Marriage {event} · Birth {date}' : 'Marriage {event} · Death {date}',
                                params: { event: evInterval.display, date: beforeBirth ? birth.display : death.display }
                            }
                        },
                        fingerprintFacts: [
                            canonicalDateFingerprintPart(event.date),
                            beforeBirth ? canonicalDateFingerprintPart(person.birth) : canonicalDateFingerprintPart(person.death)
                        ]
                    }));
                }
                else if (birth)
                {
                    // Unusually young marriage age (< 14) - Warning (only when not already marriage-before-birth contradiction)
                    const { maxAge } = ageYearsRange(birth, evInterval);
                    if (maxAge !== null && maxAge >= 0 && maxAge < 14)
                    {
                        out.push(makeInsightFinding({
                            projectId,
                            ruleId: 'unusually-young-marriage-age',
                            targetKey: `person:${pid}|family:${family.id}|event:${evId}`,
                            targetRefs: { personIds: [pid], familyIds: [family.id], eventIds: [evId] },
                            affectedPersonIds: partnerIds,
                            primaryPersonId: pid,
                            title: 'Unusually young marriage age',
                            summaryTemplate: {
                                key: '{person}: marriage ({event}) recorded under age 14 (maximum {age} years).',
                                params: { person: personLabel, event: evInterval.display, age: String(maxAge) }
                            },
                            evidenceTemplates: [
                                { key: 'Birth: {date}', params: { date: birth.display } },
                                { key: 'Marriage: {date}', params: { date: evInterval.display } },
                                { key: 'Maximum age: {age} years', params: { age: String(maxAge) } }
                            ],
                            rowLead: {
                                personIds: [pid],
                                fallbackNames: { [pid]: personLabel },
                                subtitleTemplate: {
                                    key: 'Marriage {event} · Max {age} yrs',
                                    params: { event: evInterval.display, age: String(maxAge) }
                                }
                            },
                            fingerprintFacts: [
                                canonicalDateFingerprintPart(person.birth),
                                canonicalDateFingerprintPart(event.date)
                            ]
                        }));
                    }
                }
            }
        }
        else if (INSIGHTS_PARTNER_LIVING_EVENT_TAGS.has(event.gedcomTag))
        {
            const label = event.typeLabel || ({ DIV: 'Divorce', ANUL: 'Annulment', ENGA: 'Engagement' }[event.gedcomTag]) || event.gedcomTag;
            for (const pid of partnerIds)
            {
                const person = peopleById.get(pid);
                const { birth, death } = intervalsById.get(pid) || {};
                const personLabel = insightPersonLabel(person);
                const beforeBirth = birth && evInterval.maxJdn < birth.minJdn;
                const afterDeath = death && evInterval.minJdn > death.maxJdn;
                if (!beforeBirth && !afterDeath) continue;

                out.push(makeInsightFinding({
                    projectId,
                    ruleId: 'life-event-outside-lifespan',
                    targetKey: `person:${pid}|family:${family.id}|event:${evId}`,
                    targetRefs: { personIds: [pid], familyIds: [family.id], eventIds: [evId] },
                    affectedPersonIds: [pid],
                    primaryPersonId: pid,
                    title: 'Life event outside lifespan',
                    summaryTemplate: {
                        key: beforeBirth ? '{person}: {eventLabel} ({event}) occurs before birth.' : '{person}: {eventLabel} ({event}) occurs after death.',
                        params: { person: personLabel, eventLabelKey: label, event: evInterval.display }
                    },
                    evidenceTemplates: [
                        { key: '{label}: {value}', params: { labelKey: label, value: evInterval.display } },
                        { key: beforeBirth ? 'Birth: {date}' : 'Death: {date}', params: { date: beforeBirth ? birth.display : death.display } }
                    ],
                    rowLead: {
                        personIds: [pid],
                        fallbackNames: { [pid]: personLabel },
                        subtitleTemplate: {
                            key: beforeBirth ? '{eventLabel} {event} · Birth {date}' : '{eventLabel} {event} · Death {date}',
                            params: {
                                eventLabelKey: label,
                                event: evInterval.display,
                                date: beforeBirth ? birth.display : death.display
                            }
                        }
                    },
                    fingerprintFacts: [
                        event.gedcomTag,
                        canonicalDateFingerprintPart(event.date),
                        beforeBirth ? canonicalDateFingerprintPart(person.birth) : canonicalDateFingerprintPart(person.death)
                    ]
                }));
            }
        }
    }

    // Biological parent-child rules (Rules 4, 5, 6, 10)
    for (const childId of family.childIds || [])
    {
        const child = peopleById.get(childId);
        if (!child) continue;
        const childBirth = intervalsById.get(childId)?.birth;
        if (!childBirth) continue;
        const childLabel = insightPersonLabel(child);

        for (const parentId of partnerIds)
        {
            if (insightParentChildType(family, parentId, childId) !== 'Biological') continue;
            const parent = peopleById.get(parentId);
            const { birth: parentBirth, death: parentDeath } = intervalsById.get(parentId) || {};
            const parentLabel = insightPersonLabel(parent);
            const role = resolveBiologicalParentRoleStrict(family, parentId, parent);

            // 4. Biological parent born after child (Contradiction, role-neutral)
            let parentBornAfterChild = false;
            if (parentBirth && parentBirth.minJdn > childBirth.maxJdn)
            {
                parentBornAfterChild = true;
                out.push(makeInsightFinding({
                    projectId,
                    ruleId: 'biological-parent-born-after-child',
                    targetKey: `parent:${parentId}|child:${childId}|family:${family.id}`,
                    targetRefs: { personIds: [parentId, childId], familyIds: [family.id], eventIds: [] },
                    affectedPersonIds: [parentId, childId],
                    primaryPersonId: parentId,
                    title: 'Biological parent born after child',
                    summaryTemplate: {
                        key: 'Biological parent {parent} ({parentBirth}) is born after child {child} ({childBirth}).',
                        params: {
                            parent: parentLabel,
                            parentBirth: parentBirth.display,
                            child: childLabel,
                            childBirth: childBirth.display
                        }
                    },
                    evidenceTemplates: [
                        { key: 'Parent birth: {date}', params: { date: parentBirth.display } },
                        { key: 'Child birth: {date}', params: { date: childBirth.display } }
                    ],
                    rowLead: {
                        personIds: [parentId, childId],
                        fallbackNames: { [parentId]: parentLabel, [childId]: childLabel },
                        roleKey: 'Biological parent → Child',
                        subtitleTemplate: {
                            key: 'Parent birth {parentBirth} · Child birth {childBirth}',
                            params: { parentBirth: parentBirth.display, childBirth: childBirth.display }
                        }
                    },
                    fingerprintFacts: [
                        canonicalDateFingerprintPart(parent.birth),
                        canonicalDateFingerprintPart(child.birth)
                    ]
                }));
            }

            // 5. Biological mother deceased before childbirth (Contradiction)
            if (role === 'mother' && parentDeath && parentDeath.maxJdn < childBirth.minJdn)
            {
                out.push(makeInsightFinding({
                    projectId,
                    ruleId: 'biological-mother-deceased-before-childbirth',
                    targetKey: `mother:${parentId}|child:${childId}|family:${family.id}`,
                    targetRefs: { personIds: [parentId, childId], familyIds: [family.id], eventIds: [] },
                    affectedPersonIds: [parentId, childId],
                    primaryPersonId: parentId,
                    title: 'Biological mother deceased before childbirth',
                    summaryTemplate: {
                        key: 'Biological mother {mother} died ({motherDeath}) before {child}’s birth ({childBirth}).',
                        params: {
                            mother: parentLabel,
                            motherDeath: parentDeath.display,
                            child: childLabel,
                            childBirth: childBirth.display
                        }
                    },
                    evidenceTemplates: [
                        { key: 'Mother death: {date}', params: { date: parentDeath.display } },
                        { key: 'Child birth: {date}', params: { date: childBirth.display } }
                    ],
                    rowLead: {
                        personIds: [parentId, childId],
                        fallbackNames: { [parentId]: parentLabel, [childId]: childLabel },
                        roleKey: 'Biological mother → Child',
                        subtitleTemplate: {
                            key: 'Mother death {motherDeath} · Child birth {childBirth}',
                            params: { motherDeath: parentDeath.display, childBirth: childBirth.display }
                        }
                    },
                    fingerprintFacts: [
                        canonicalDateFingerprintPart(parent.death),
                        canonicalDateFingerprintPart(child.birth)
                    ]
                }));
            }

            // 6. Unusual biological parent age (Warning, requires unambiguous mother or father)
            if (!parentBornAfterChild && parentBirth && (role === 'mother' || role === 'father'))
            {
                const { minAge, maxAge } = ageYearsRange(parentBirth, childBirth);
                const maxBound = role === 'mother' ? 50 : 65;
                const tooYoung = maxAge !== null && maxAge >= 0 && maxAge < 14;
                const tooOld = minAge !== null && minAge > maxBound;
                if (tooYoung || tooOld)
                {
                    const summaryKey = tooYoung
                        ? (role === 'mother'
                            ? 'Biological mother {parent} age at {child}’s birth is under 14 (max {age} years).'
                            : 'Biological father {parent} age at {child}’s birth is under 14 (max {age} years).')
                        : (role === 'mother'
                            ? 'Biological mother {parent} age at {child}’s birth is over {bound} (min {age} years).'
                            : 'Biological father {parent} age at {child}’s birth is over {bound} (min {age} years).');
                    out.push(makeInsightFinding({
                        projectId,
                        ruleId: 'unusual-biological-parent-age',
                        targetKey: `parent:${parentId}|child:${childId}|family:${family.id}`,
                        targetRefs: { personIds: [parentId, childId], familyIds: [family.id], eventIds: [] },
                        affectedPersonIds: [parentId, childId],
                        primaryPersonId: parentId,
                        title: 'Unusual biological parent age',
                        summaryTemplate: {
                            key: summaryKey,
                            params: {
                                parent: parentLabel,
                                child: childLabel,
                                age: String(tooYoung ? maxAge : minAge),
                                bound: String(maxBound)
                            }
                        },
                        evidenceTemplates: [
                            { key: 'Parent birth: {date}', params: { date: parentBirth.display } },
                            { key: 'Child birth: {date}', params: { date: childBirth.display } },
                            {
                                key: tooYoung ? 'Maximum age at childbirth: {age} years' : 'Minimum age at childbirth: {age} years',
                                params: { age: String(tooYoung ? maxAge : minAge) }
                            }
                        ],
                        rowLead: {
                            personIds: [parentId, childId],
                            fallbackNames: { [parentId]: parentLabel, [childId]: childLabel },
                            roleKey: role === 'mother' ? 'Biological mother → Child' : 'Biological father → Child',
                            subtitleTemplate: {
                                key: tooYoung ? 'Max age {age} yrs · Child birth {childBirth}' : 'Min age {age} yrs · Child birth {childBirth}',
                                params: { age: String(tooYoung ? maxAge : minAge), childBirth: childBirth.display }
                            }
                        },
                        fingerprintFacts: [
                            role,
                            canonicalDateFingerprintPart(parent.birth),
                            canonicalDateFingerprintPart(child.birth)
                        ]
                    }));
                }
            }

            // 10. Possible posthumous paternity inconsistency (Warning, father death >= 9 calendar months before childbirth)
            if (role === 'father' && parentDeath && Number.isFinite(parentDeath.maxJdn) && Number.isFinite(childBirth.minJdn))
            {
                const thresholdJdn = addCalendarMonthsJdn(parentDeath.maxJdn, 9);
                if (thresholdJdn !== null && childBirth.minJdn >= thresholdJdn)
                {
                    out.push(makeInsightFinding({
                        projectId,
                        ruleId: 'possible-posthumous-paternity',
                        targetKey: `father:${parentId}|child:${childId}|family:${family.id}`,
                        targetRefs: { personIds: [parentId, childId], familyIds: [family.id], eventIds: [] },
                        affectedPersonIds: [parentId, childId],
                        primaryPersonId: parentId,
                        title: 'Possible posthumous paternity inconsistency',
                        summaryTemplate: {
                            key: '{child} ({childBirth}) is recorded as born at least 9 calendar months after father {father}’s death ({fatherDeath}).',
                            params: {
                                child: childLabel,
                                childBirth: childBirth.display,
                                father: parentLabel,
                                fatherDeath: parentDeath.display
                            }
                        },
                        evidenceTemplates: [
                            { key: 'Father death: {date}', params: { date: parentDeath.display } },
                            { key: 'Child birth: {date}', params: { date: childBirth.display } }
                        ],
                        rowLead: {
                            personIds: [parentId, childId],
                            fallbackNames: { [parentId]: parentLabel, [childId]: childLabel },
                            roleKey: 'Biological father → Child',
                            subtitleTemplate: {
                                key: 'Father death {fatherDeath} · Child birth {childBirth}',
                                params: { fatherDeath: parentDeath.display, childBirth: childBirth.display }
                            }
                        },
                        fingerprintFacts: [
                            canonicalDateFingerprintPart(parent.death),
                            canonicalDateFingerprintPart(child.birth)
                        ]
                    }));
                }
            }
        }
    }

    return out;
}

// ---------- Conservative Bounded Duplicate Candidate Generation & Evaluation ----------

function evaluateDuplicatePair(projectId, personA, personB, ctx)
{
    const gA = String(personA.gender || '').toLowerCase();
    const gB = String(personB.gender || '').toLowerCase();
    if (gA && gB && gA !== 'unknown' && gB !== 'unknown' && gA !== gB) return null;

    const intA = ctx.intervalsById.get(personA.id) || {};
    const intB = ctx.intervalsById.get(personB.id) || {};
    const birthCheck = insightDatesCompatibleForDuplicate(intA.birth, intB.birth);
    const deathCheck = insightDatesCompatibleForDuplicate(intA.death, intB.death);
    if (birthCheck.status === 'conflict' || deathCheck.status === 'conflict') return null;

    const pairKeyRaw = personA.id < personB.id ? `${personA.id}|${personB.id}` : `${personB.id}|${personA.id}`;
    if (ctx.directParentChildPairs.has(pairKeyRaw) && birthCheck.status !== 'match') return null;

    const tokA = ctx.nameTokensById.get(personA.id) || { first: [], surnames: [] };
    const tokB = ctx.nameTokensById.get(personB.id) || { first: [], surnames: [] };
    const givenSim = insightNamePairSimilarity(tokA.first, tokB.first);
    if (givenSim < 2) return null;

    const surnameSim = insightNamePairSimilarity(tokA.surnames, tokB.surnames);
    const oneMissingSurname = tokA.surnames.length === 0 || tokB.surnames.length === 0;
    if (surnameSim < 2 && !(oneMissingSurname && givenSim === 3)) return null;
    if (surnameSim < 2 && birthCheck.status !== 'match') return null;

    // Require at least one independent corroborating signal (never name alone).
    const evidenceTemplates = [];
    let strongSignals = 0;
    let supportingSignals = 0;

    if (givenSim === 3 && surnameSim === 3)
        evidenceTemplates.push({ key: 'Exact name match', params: {} });
    else
        evidenceTemplates.push({ key: 'Similar spelling', params: {} });

    if (birthCheck.status === 'match')
    {
        strongSignals += 1;
        evidenceTemplates.push({
            key: 'Birth dates compatible ({left} / {right})',
            params: { left: intA.birth.display, right: intB.birth.display }
        });
    }
    if (deathCheck.status === 'match')
    {
        strongSignals += 1;
        evidenceTemplates.push({
            key: 'Death dates compatible ({left} / {right})',
            params: { left: intA.death.display, right: intB.death.display }
        });
    }

    const parentsA = ctx.parentsByChild.get(personA.id);
    const parentsB = ctx.parentsByChild.get(personB.id);
    const sharedParentIds = [];
    if (parentsA && parentsB)
    {
        for (const pId of parentsA) if (parentsB.has(pId)) sharedParentIds.push(pId);
    }
    if (sharedParentIds.length)
    {
        strongSignals += 1;
        const pName = insightPersonLabel(ctx.peopleById.get(sharedParentIds[0]));
        evidenceTemplates.push({
            key: 'Shared recorded parent ({name})',
            params: { name: pName, personId: sharedParentIds[0] }
        });
    }

    const partnersA = ctx.partnersByPerson.get(personA.id);
    const partnersB = ctx.partnersByPerson.get(personB.id);
    const sharedPartnerIds = [];
    if (partnersA && partnersB)
    {
        for (const pId of partnersA) if (partnersB.has(pId)) sharedPartnerIds.push(pId);
    }
    if (sharedPartnerIds.length)
    {
        supportingSignals += 1;
        const pName = insightPersonLabel(ctx.peopleById.get(sharedPartnerIds[0]));
        evidenceTemplates.push({
            key: 'Shared partner ({name})',
            params: { name: pName, personId: sharedPartnerIds[0] }
        });
    }

    const birthPlaceA = insightNormalizedPlaceKey(personA.birth, ctx.placesById);
    const birthPlaceB = insightNormalizedPlaceKey(personB.birth, ctx.placesById);
    const deathPlaceA = insightNormalizedPlaceKey(personA.death, ctx.placesById);
    const deathPlaceB = insightNormalizedPlaceKey(personB.death, ctx.placesById);
    const sharedBirthPlace = birthPlaceA && birthPlaceA === birthPlaceB;
    const sharedDeathPlace = deathPlaceA && deathPlaceA === deathPlaceB;
    if (sharedBirthPlace)
    {
        supportingSignals += 1;
        evidenceTemplates.push({
            key: 'Matching birthplace ({place})',
            params: {
                place: birthPlaceA,
                placeOwnerId: personA.id,
                placeFieldPath: 'birth.placeText',
                placeId: personA.birth?.placeId || ''
            }
        });
    }
    else if (sharedDeathPlace)
    {
        supportingSignals += 1;
        evidenceTemplates.push({
            key: 'Matching death place ({place})',
            params: {
                place: deathPlaceA,
                placeOwnerId: personA.id,
                placeFieldPath: 'death.placeText',
                placeId: personA.death?.placeId || ''
            }
        });
    }

    const qualified = strongSignals >= 1 || (supportingSignals >= 2 && givenSim >= 2 && surnameSim >= 2)
        || (supportingSignals >= 1 && givenSim === 3 && surnameSim === 3);
    if (!qualified) return null;

    const sortedIds = personA.id < personB.id ? [personA.id, personB.id] : [personB.id, personA.id];
    const left = ctx.peopleById.get(sortedIds[0]);
    const right = ctx.peopleById.get(sortedIds[1]);
    const leftLabel = insightPersonLabel(left);
    const rightLabel = insightPersonLabel(right);

    return makeInsightFinding({
        projectId,
        ruleId: 'potential-duplicate-people',
        targetKey: `pair:${sortedIds[0]}|${sortedIds[1]}`,
        targetRefs: { personIds: sortedIds, familyIds: [], eventIds: [] },
        affectedPersonIds: sortedIds,
        primaryPersonId: sortedIds[0],
        title: 'Potential duplicate people',
        summaryTemplate: {
            key: '{left} and {right} may represent the same person.',
            params: { left: leftLabel, right: rightLabel }
        },
        evidenceTemplates,
        rowLead: {
            personIds: sortedIds,
            fallbackNames: { [sortedIds[0]]: leftLabel, [sortedIds[1]]: rightLabel },
            isPair: true
        },
        fingerprintFacts: [
            insightPersonDuplicateFingerprintPart(left, ctx.placesById),
            insightPersonDuplicateFingerprintPart(right, ctx.placesById),
            sharedParentIds.length,
            sharedPartnerIds.length
        ],
        duplicateComparison: {
            leftId: left.id,
            rightId: right.id,
            leftName: leftLabel,
            rightName: rightLabel,
            leftBirth: intA.birth?.display || left.birth?.dateLabel || '',
            rightBirth: intB.birth?.display || right.birth?.dateLabel || '',
            leftDeath: intA.death?.display || left.death?.dateLabel || '',
            rightDeath: intB.death?.display || right.death?.dateLabel || '',
            leftBirthPlace: insightNormalizedPlaceKey(left.birth, ctx.placesById),
            rightBirthPlace: insightNormalizedPlaceKey(right.birth, ctx.placesById)
        }
    });
}

// ---------- Persisted Review Decisions (Settings & Dismissals) ----------

function getProjectDisabledWarningRules(projectOrId)
{
    const project = typeof projectOrId === 'string'
        ? (sampleData.projects || []).find(p => p && p.id === projectOrId)
        : projectOrId;
    const raw = project?.reviewSettings?.disabledWarningRules;
    if (!Array.isArray(raw)) return new Set();
    return new Set(raw.filter(id => PROJECT_INSIGHT_WARNING_RULE_IDS.includes(id)));
}

function projectReviewMarkEditedNoRescan(projectId)
{
    // Authoring reviewSettings / reviewDismissals marks the session dirty without
    // spawning a recursive consistency scan or recording Recent activity (#341).
    if (typeof markPrototypeSessionEdited === 'function')
        markPrototypeSessionEdited(projectId, ['reviewDismissals'], { placeReferences: false });
}

function projectFindingsSortComparator(first, second)
{
    const sevOrder = first.severity === second.severity ? 0 : first.severity === 'contradiction' ? -1 : 1;
    if (sevOrder !== 0) return sevOrder;
    const ruleDiff = first.ruleId.localeCompare(second.ruleId);
    if (ruleDiff !== 0) return ruleDiff;
    return first.targetKey.localeCompare(second.targetKey);
}

function buildProjectedSnapshot(projectId, generation, rawFindings, status, error = null, metrics = null, hasCompletedScan = false)
{
    const project = (sampleData.projects || []).find(p => p && p.id === projectId);
    const disabledRules = getProjectDisabledWarningRules(project);
    const dismissals = (sampleData.reviewDismissals || []).filter(item => item && item.projectId === projectId);
    const dismissalByKey = new Map();
    for (const entry of dismissals)
        dismissalByKey.set(`${entry.ruleId}|${entry.targetKey}`, entry);

    const activeFindings = [];
    const dismissedFindings = [];
    const byPersonId = new Map();
    const pushPerson = (personId, finding) =>
    {
        if (!personId) return;
        let list = byPersonId.get(personId);
        if (!list) { list = []; byPersonId.set(personId, list); }
        list.push(finding);
    };

    const sortedRaw = rawFindings.slice().sort(projectFindingsSortComparator);
    for (const finding of sortedRaw)
    {
        if (disabledRules.has(finding.ruleId)) continue;
        const dismissal = dismissalByKey.get(`${finding.ruleId}|${finding.targetKey}`);
        if (dismissal
            && dismissal.ruleVersion === finding.ruleVersion
            && dismissal.evidenceFingerprint === finding.evidenceFingerprint)
        {
            dismissedFindings.push({ ...finding, dismissal });
            continue;
        }
        activeFindings.push(finding);
        for (const personId of finding.affectedPersonIds) pushPerson(personId, finding);
    }

    const contradictions = activeFindings.filter(f => f.severity === 'contradiction').length;
    const warnings = activeFindings.filter(f => f.severity === 'warning').length;
    const completed = status === 'current' ? true : Boolean(hasCompletedScan);

    return Object.freeze({
        projectId,
        generation,
        status,
        hasCompletedScan: completed,
        rawFindings: Object.freeze(sortedRaw),
        activeFindings: Object.freeze(activeFindings),
        dismissedFindings: Object.freeze(dismissedFindings),
        byPersonId,
        counts: Object.freeze({
            active: activeFindings.length,
            contradictions,
            warnings,
            dismissed: dismissedFindings.length,
            disabledRules: disabledRules.size
        }),
        error,
        metrics,
        completedAt: status === 'current' ? Date.now() : (insightsRuntime.snapshot?.completedAt || null)
    });
}

function refreshInsightsConsumersUi()
{
    if (typeof state === 'undefined' || typeof render !== 'function') return;
    if (state.projectOpen && state.activeModule === 'Projects' && state.openSide === 'overview')
    {
        if (typeof renderOpenProject === 'function') renderOpenProject();
    }
    else if (state.projectOpen && state.activeModule === 'People')
    {
        if (state.peopleSide === 'review' && typeof renderPeopleReviewCenter === 'function')
        {
            renderPeopleReviewCenter();
        }
        else if (typeof sidebar !== 'undefined' && sidebar)
        {
            const badge = sidebar.querySelector('[data-people-review-badge]');
            if (badge) updatePeopleReviewBadgeElement(badge);
            if (typeof syncPersonSidebarInsightsSection === 'function') syncPersonSidebarInsightsSection('people');
        }
    }
    else if (state.projectOpen && state.activeModule === 'Family Tree')
    {
        if (typeof syncPersonSidebarInsightsSection === 'function') syncPersonSidebarInsightsSection('tree');
    }
}

function updatePeopleReviewBadgeElement(badgeEl)
{
    if (!badgeEl) return;
    const snap = getProjectInsightsSnapshot(currentProjectId(), { scheduleIfMissing: false });
    if (!snap || snap.status === 'idle')
    {
        badgeEl.textContent = '';
        badgeEl.hidden = true;
        return;
    }
    if (snap.status === 'error')
    {
        badgeEl.textContent = '!';
        badgeEl.hidden = false;
        return;
    }
    if (!snap.hasCompletedScan)
    {
        badgeEl.textContent = '…';
        badgeEl.hidden = false;
        return;
    }
    badgeEl.textContent = snap.counts.active > 0 ? String(snap.counts.active) : '';
    badgeEl.hidden = snap.counts.active <= 0;
}

// ---------- Cooperative 5-Phase & Incremental Job Runner ----------

function createCowBucketMap(sourceMap)
{
    const overlay = new Map();
    return {
        get(key)
        {
            return overlay.has(key) ? overlay.get(key) : sourceMap.get(key);
        },
        has(key)
        {
            const s = overlay.has(key) ? overlay.get(key) : sourceMap.get(key);
            return Boolean(s && s.size > 0);
        },
        setWritable(key)
        {
            if (!overlay.has(key))
            {
                const existing = sourceMap.get(key);
                overlay.set(key, existing ? new Set(existing) : new Set());
            }
            return overlay.get(key);
        },
        materialize()
        {
            const merged = new Map(sourceMap);
            for (const [key, set] of overlay)
            {
                if (set.size > 0) merged.set(key, set);
                else merged.delete(key);
            }
            return merged;
        }
    };
}

function insightsAddBucketEntry(map, key, personId)
{
    if (!key) return;
    if (typeof map.setWritable === 'function')
    {
        map.setWritable(key).add(personId);
        return;
    }
    let set = map.get(key);
    if (!set) { set = new Set(); map.set(key, set); }
    set.add(personId);
}

function insightsRemovePersonFromBuckets(personId, surnameBuckets, yearFirstBuckets, personBucketKeys)
{
    const prev = personBucketKeys.get(personId);
    if (!prev) return;
    for (const sk of prev.surnames)
    {
        if (typeof surnameBuckets.setWritable === 'function')
        {
            if (surnameBuckets.has(sk)) surnameBuckets.setWritable(sk).delete(personId);
        }
        else
        {
            const set = surnameBuckets.get(sk);
            if (set)
            {
                set.delete(personId);
                if (set.size === 0) surnameBuckets.delete(sk);
            }
        }
    }
    if (prev.yearFirst)
    {
        if (typeof yearFirstBuckets.setWritable === 'function')
        {
            if (yearFirstBuckets.has(prev.yearFirst)) yearFirstBuckets.setWritable(prev.yearFirst).delete(personId);
        }
        else
        {
            const set = yearFirstBuckets.get(prev.yearFirst);
            if (set)
            {
                set.delete(personId);
                if (set.size === 0) yearFirstBuckets.delete(prev.yearFirst);
            }
        }
    }
    personBucketKeys.delete(personId);
}

function insightsCollectBucketNeighbors(seedIds, surnameBuckets, yearFirstBuckets, sharedParentBuckets, nameTokensById, personBucketKeys, parentsByChild)
{
    const neighborsBySeed = new Map();
    const ensureSet = sid =>
    {
        let s = neighborsBySeed.get(sid);
        if (!s) { s = new Set(); neighborsBySeed.set(sid, s); }
        return s;
    };
    const subCache = new Map();
    const surnameSubBucket = (sk, rawSet) =>
    {
        if (subCache.has(sk)) return subCache.get(sk);
        const sub = new Map();
        for (const id of rawSet)
        {
            const first = nameTokensById.get(id)?.first?.[0];
            const init = first ? insightLatinToken(first).slice(0, 1) : '_';
            let list = sub.get(init);
            if (!list) { list = []; sub.set(init, list); }
            if (list.length < INSIGHTS_DUPLICATE_BUCKET_CAP) list.push(id);
        }
        subCache.set(sk, sub);
        return sub;
    };

    for (const sid of seedIds)
    {
        const target = ensureSet(sid);
        const keys = personBucketKeys.get(sid);
        if (keys)
        {
            for (const sk of keys.surnames)
            {
                const rawSet = surnameBuckets.get(sk);
                if (!rawSet || rawSet.size < 2) continue;
                if (rawSet.size <= INSIGHTS_DUPLICATE_SURNAME_PARTITION_THRESHOLD)
                {
                    let c = 0;
                    for (const id of rawSet) { if (++c > INSIGHTS_DUPLICATE_BUCKET_CAP) break; target.add(id); }
                }
                else
                {
                    const sub = surnameSubBucket(sk, rawSet);
                    const first = nameTokensById.get(sid)?.first?.[0];
                    const init = first ? insightLatinToken(first).slice(0, 1) : '_';
                    for (const id of (sub.get(init) || [])) target.add(id);
                }
            }
            if (keys.yearFirst)
            {
                let c = 0;
                for (const id of (yearFirstBuckets.get(keys.yearFirst) || []))
                {
                    if (++c > INSIGHTS_DUPLICATE_BUCKET_CAP) break;
                    target.add(id);
                }
            }
        }
        for (const pId of (parentsByChild.get(sid) || []))
        {
            let c = 0;
            for (const id of (sharedParentBuckets.get(pId) || []))
            {
                if (++c > INSIGHTS_DUPLICATE_BUCKET_CAP) break;
                target.add(id);
            }
        }
    }
    return neighborsBySeed;
}

function finalizeFullDuplicateCandidatePairs(job)
{
    const finalBuckets = [];
    for (const [, set] of job.surnameBuckets)
    {
        if (set.size < 2) continue;
        if (set.size <= INSIGHTS_DUPLICATE_SURNAME_PARTITION_THRESHOLD)
        {
            finalBuckets.push([...set]);
            continue;
        }
        const sub = new Map();
        for (const id of set)
        {
            const first = job.nameTokensById.get(id)?.first?.[0];
            const init = first ? insightLatinToken(first).slice(0, 1) : '_';
            let list = sub.get(init);
            if (!list) { list = []; sub.set(init, list); }
            if (list.length < INSIGHTS_DUPLICATE_BUCKET_CAP) list.push(id);
        }
        for (const subList of sub.values())
        {
            if (subList.length >= 2) finalBuckets.push(subList);
        }
    }
    for (const set of job.sharedParentBuckets.values())
    {
        if (set.size >= 2) finalBuckets.push([...set].slice(0, INSIGHTS_DUPLICATE_BUCKET_CAP));
    }
    for (const set of job.yearFirstBuckets.values())
    {
        if (set.size >= 2) finalBuckets.push([...set].slice(0, INSIGHTS_DUPLICATE_BUCKET_CAP));
    }
    const pairKeys = new Set();
    const pairs = [];
    for (const bucket of finalBuckets)
    {
        for (let i = 0; i < bucket.length; i += 1)
        {
            for (let j = i + 1; j < bucket.length; j += 1)
            {
                const a = bucket[i];
                const b = bucket[j];
                if (a === b) continue;
                const key = a < b ? `${a}|${b}` : `${b}|${a}`;
                if (pairKeys.has(key)) continue;
                pairKeys.add(key);
                pairs.push(a < b ? [a, b] : [b, a]);
            }
        }
    }
    return pairs;
}

function createInsightsJobState(projectId, generation, options = {})
{
    const nowFn = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const startMs = nowFn();
    const context = acquireProjectReadModel(projectId);
    const peopleIndex = projectPeopleIndex(context);
    const familyIndex = projectFamilyIndex(context);
    const placesById = new Map((sampleData.places || []).filter(p => p && p.projectId === projectId).map(p => [p.id, p]));

    const baseline = options.incremental && insightsRuntime.baseline?.projectId === projectId && insightsRuntime.baseline?.generation === generation
        ? insightsRuntime.baseline
        : null;

    if (baseline && options.dirty)
    {
        const directPeople = new Set(options.dirty.personIds || []);
        const directFamilies = new Set(options.dirty.familyIds || []);
        const evalFamilies = new Set(directFamilies);
        const liveFamiliesById = new Map();
        const familyMembersOf = f => [f.partnerAId, f.partnerBId, ...(f.childIds || [])].filter(Boolean);

        for (const family of familyIndex.families)
        {
            liveFamiliesById.set(family.id, family);
            const members = familyMembersOf(family);
            if (directFamilies.has(family.id) || members.some(id => directPeople.has(id)))
                evalFamilies.add(family.id);
        }
        // Include previous families for directly edited/deleted people so removed memberships are invalidated.
        for (const pid of directPeople)
        {
            for (const oldFid of (baseline.familiesByPerson?.get(pid) || []))
                evalFamilies.add(oldFid);
        }

        // Duplicate pairs depend on directPeople, deleted people, and members of any family with changed membership.
        const evalDupPeople = new Set(directPeople);
        for (const fid of evalFamilies)
        {
            const prevMembers = baseline.familyMembersById?.get(fid) || [];
            const curFamily = liveFamiliesById.get(fid);
            const curMembers = curFamily ? familyMembersOf(curFamily) : [];
            const sameMembership = prevMembers.length === curMembers.length
                && prevMembers.every((id, idx) => id === curMembers[idx]);
            if (directFamilies.has(fid) || !sameMembership)
            {
                for (const id of prevMembers) evalDupPeople.add(id);
                for (const id of curMembers) evalDupPeople.add(id);
            }
        }
        // Also detect any deleted people whose IDs were not passed directly.
        for (const pid of baseline.intervalsById.keys())
        {
            if (!peopleIndex.eligibleById.has(pid))
            {
                evalDupPeople.add(pid);
                for (const oldFid of (baseline.familiesByPerson?.get(pid) || []))
                    evalFamilies.add(oldFid);
            }
        }

        const evalDupIds = [...evalDupPeople];
        const prevNeighbors = insightsCollectBucketNeighbors(
            evalDupIds,
            baseline.surnameBuckets,
            baseline.yearFirstBuckets,
            baseline.sharedParentBuckets,
            baseline.nameTokensById,
            baseline.personBucketKeys,
            baseline.parentsByChild
        );

        const survivingFindings = (baseline.rawFindings || []).filter(f =>
        {
            const fIds = f.targetRefs?.familyIds || [];
            if (fIds.length > 0)
            {
                return !fIds.some(fid => evalFamilies.has(fid) || !liveFamiliesById.has(fid));
            }
            if (f.ruleId === 'potential-duplicate-people')
            {
                return !f.affectedPersonIds?.some(id => evalDupPeople.has(id) || !peopleIndex.eligibleById.has(id));
            }
            const ownerId = f.primaryPersonId || f.affectedPersonIds?.[0] || f.targetRefs?.personIds?.[0] || '';
            if (!ownerId) return true;
            return !directPeople.has(ownerId) && peopleIndex.eligibleById.has(ownerId);
        });

        // Copy-on-write overlays keep the committed baseline completely immutable until publication.
        const intervalsById = new Map(baseline.intervalsById);
        const nameTokensById = new Map(baseline.nameTokensById);
        const personBucketKeys = new Map(baseline.personBucketKeys);
        const surnameBuckets = createCowBucketMap(baseline.surnameBuckets);
        const yearFirstBuckets = createCowBucketMap(baseline.yearFirstBuckets);

        for (const pid of evalDupIds)
        {
            insightsRemovePersonFromBuckets(pid, surnameBuckets, yearFirstBuckets, personBucketKeys);
            intervalsById.delete(pid);
            nameTokensById.delete(pid);
        }

        const targetPersonRules = [...directPeople].map(id => peopleIndex.eligibleById.get(id)).filter(Boolean);
        const targetIndexPeople = evalDupIds.map(id => peopleIndex.eligibleById.get(id)).filter(Boolean);
        const targetFamilies = [...evalFamilies].map(fid => liveFamiliesById.get(fid)).filter(Boolean);

        return {
            projectId,
            generation,
            mode: 'incremental',
            dirtySnapshot: {
                personIds: [...directPeople],
                familyIds: [...directFamilies]
            },
            phase: 'intervals',
            startMs,
            setupEndMs: startMs,
            maxSliceMs: 0,
            allPeople: peopleIndex.eligible,
            peopleById: peopleIndex.eligibleById,
            allFamilies: familyIndex.families,
            indexPeople: targetIndexPeople,
            people: targetPersonRules,
            families: targetFamilies,
            seedPeople: evalDupPeople,
            prevNeighbors,
            placesById,
            intervalsById,
            nameTokensById,
            surnameBuckets,
            yearFirstBuckets,
            personBucketKeys,
            sharedParentBuckets: new Map(),
            partnersByPerson: new Map(),
            parentsByChild: new Map(),
            familiesByPerson: new Map(),
            familyMembersById: new Map(),
            directParentChildPairs: new Set(),
            pairs: [],
            intervalCursor: 0,
            famIndexCursor: 0,
            bucketCursor: 0,
            personCursor: 0,
            familyCursor: 0,
            pairCursor: 0,
            sliceCount: 0,
            survivingFindings,
            rawFindings: []
        };
    }

    return {
        projectId,
        generation,
        mode: 'full',
        dirtySnapshot: null,
        phase: 'intervals',
        startMs,
        setupEndMs: startMs,
        maxSliceMs: 0,
        allPeople: peopleIndex.eligible,
        peopleById: peopleIndex.eligibleById,
        allFamilies: familyIndex.families,
        indexPeople: peopleIndex.eligible,
        people: peopleIndex.eligible,
        families: familyIndex.families,
        seedPeople: null,
        prevNeighbors: null,
        placesById,
        intervalsById: new Map(),
        nameTokensById: new Map(),
        surnameBuckets: new Map(),
        yearFirstBuckets: new Map(),
        personBucketKeys: new Map(),
        sharedParentBuckets: new Map(),
        partnersByPerson: new Map(),
        parentsByChild: new Map(),
        familiesByPerson: new Map(),
        familyMembersById: new Map(),
        directParentChildPairs: new Set(),
        pairs: [],
        intervalCursor: 0,
        famIndexCursor: 0,
        bucketCursor: 0,
        personCursor: 0,
        familyCursor: 0,
        pairCursor: 0,
        sliceCount: 0,
        survivingFindings: [],
        rawFindings: []
    };
}

function stepInsightsJob(job, budgetMs = INSIGHTS_SLICE_BUDGET_MS)
{
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const start = now();
    job.sliceCount += 1;
    const recordSlice = () =>
    {
        const elapsed = now() - start;
        if (elapsed > job.maxSliceMs) job.maxSliceMs = elapsed;
    };
    const shouldYield = () => budgetMs > 0 && now() - start >= budgetMs;

    if (job.phase === 'intervals')
    {
        while (job.intervalCursor < job.indexPeople.length)
        {
            const person = job.indexPeople[job.intervalCursor++];
            job.intervalsById.set(person.id, {
                birth: dateToFeasibleInterval(person.birth),
                death: dateToFeasibleInterval(person.death)
            });
            if (job.intervalCursor % 100 === 0 && shouldYield()) { recordSlice(); return false; }
        }
        job.phase = 'families-index';
    }

    if (job.phase === 'families-index')
    {
        while (job.famIndexCursor < job.allFamilies.length)
        {
            const family = job.allFamilies[job.famIndexCursor++];
            const pA = family.partnerAId || '';
            const pB = family.partnerBId || '';
            const members = [pA, pB, ...(family.childIds || [])].filter(Boolean);
            job.familyMembersById.set(family.id, members);
            for (const mId of members) insightsAddBucketEntry(job.familiesByPerson, mId, family.id);
            if (pA && pB)
            {
                if (!job.partnersByPerson.has(pA)) job.partnersByPerson.set(pA, new Set());
                if (!job.partnersByPerson.has(pB)) job.partnersByPerson.set(pB, new Set());
                job.partnersByPerson.get(pA).add(pB);
                job.partnersByPerson.get(pB).add(pA);
            }
            for (const childId of family.childIds || [])
            {
                if (!job.parentsByChild.has(childId)) job.parentsByChild.set(childId, new Set());
                for (const pId of [pA, pB].filter(Boolean))
                {
                    job.parentsByChild.get(childId).add(pId);
                    const pair = pId < childId ? `${pId}|${childId}` : `${childId}|${pId}`;
                    job.directParentChildPairs.add(pair);
                    insightsAddBucketEntry(job.sharedParentBuckets, pId, childId);
                }
            }
            if (job.famIndexCursor % 100 === 0 && shouldYield()) { recordSlice(); return false; }
        }
        job.phase = 'buckets';
    }

    if (job.phase === 'buckets')
    {
        while (job.bucketCursor < job.indexPeople.length)
        {
            const person = job.indexPeople[job.bucketCursor++];
            const tokens = insightPersonNameTokens(person);
            job.nameTokensById.set(person.id, tokens);
            const firstInit = tokens.first.length ? insightLatinToken(tokens.first[0]).slice(0, 1) : '';
            const seenSurnames = new Set();
            for (const surname of tokens.surnames)
            {
                const key = insightLatinToken(surname);
                if (!key || seenSurnames.has(key)) continue;
                seenSurnames.add(key);
                insightsAddBucketEntry(job.surnameBuckets, key, person.id);
            }
            const birthYear = job.intervalsById.get(person.id)?.birth?.exactYear;
            const yearFirst = birthYear && firstInit ? `${birthYear}|${firstInit}` : '';
            if (yearFirst) insightsAddBucketEntry(job.yearFirstBuckets, yearFirst, person.id);
            job.personBucketKeys.set(person.id, { surnames: seenSurnames, yearFirst });
            if (job.bucketCursor % 100 === 0 && shouldYield()) { recordSlice(); return false; }
        }

        if (job.mode === 'incremental')
        {
            const nextBySeed = insightsCollectBucketNeighbors(
                job.seedPeople,
                job.surnameBuckets,
                job.yearFirstBuckets,
                job.sharedParentBuckets,
                job.nameTokensById,
                job.personBucketKeys,
                job.parentsByChild
            );
            const seenKeys = new Set();
            const pairs = [];
            for (const sid of job.seedPeople)
            {
                if (!job.peopleById.has(sid)) continue;
                const prevSet = job.prevNeighbors?.get(sid);
                const nextSet = nextBySeed.get(sid);
                const candidates = new Set([...(prevSet || []), ...(nextSet || [])]);
                for (const otherId of candidates)
                {
                    if (sid === otherId || !job.peopleById.has(otherId)) continue;
                    const key = sid < otherId ? `${sid}|${otherId}` : `${otherId}|${sid}`;
                    if (seenKeys.has(key)) continue;
                    seenKeys.add(key);
                    pairs.push(sid < otherId ? [sid, otherId] : [otherId, sid]);
                }
            }
            job.pairs = pairs;
        }
        else
        {
            job.pairs = finalizeFullDuplicateCandidatePairs(job);
        }
        job.setupEndMs = now();
        job.phase = 'people';
    }

    if (job.phase === 'people')
    {
        while (job.personCursor < job.people.length)
        {
            const person = job.people[job.personCursor++];
            const intervals = job.intervalsById.get(person.id) || {};
            const list = evaluatePersonInsightRules(job.projectId, person, intervals.birth, intervals.death);
            for (const f of list) job.rawFindings.push(f);
            if (job.personCursor % 50 === 0 && shouldYield()) { recordSlice(); return false; }
        }
        job.phase = 'families';
    }

    if (job.phase === 'families')
    {
        while (job.familyCursor < job.families.length)
        {
            const family = job.families[job.familyCursor++];
            const list = evaluateFamilyInsightRules(job.projectId, family, job.peopleById, job.intervalsById);
            for (const f of list) job.rawFindings.push(f);
            if (job.familyCursor % 50 === 0 && shouldYield()) { recordSlice(); return false; }
        }
        job.phase = 'duplicates';
    }

    if (job.phase === 'duplicates')
    {
        const pairCtx = {
            peopleById: job.peopleById,
            intervalsById: job.intervalsById,
            placesById: job.placesById,
            nameTokensById: job.nameTokensById,
            directParentChildPairs: job.directParentChildPairs,
            partnersByPerson: job.partnersByPerson,
            parentsByChild: job.parentsByChild
        };
        const pairs = job.pairs;
        while (job.pairCursor < pairs.length)
        {
            const [idA, idB] = pairs[job.pairCursor++];
            const personA = job.peopleById.get(idA);
            const personB = job.peopleById.get(idB);
            if (personA && personB)
            {
                const f = evaluateDuplicatePair(job.projectId, personA, personB, pairCtx);
                if (f) job.rawFindings.push(f);
            }
            if (job.pairCursor % 80 === 0 && shouldYield()) { recordSlice(); return false; }
        }
        job.phase = 'done';
    }

    recordSlice();
    return true;
}

function finalizeInsightsJobSnapshot(job, reason = 'open')
{
    const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const combinedRaw = job.mode === 'incremental'
        ? [...job.survivingFindings, ...job.rawFindings]
        : job.rawFindings;

    const surnameBuckets = typeof job.surnameBuckets.materialize === 'function'
        ? job.surnameBuckets.materialize()
        : job.surnameBuckets;
    const yearFirstBuckets = typeof job.yearFirstBuckets.materialize === 'function'
        ? job.yearFirstBuckets.materialize()
        : job.yearFirstBuckets;

    insightsRuntime.baseline = {
        projectId: job.projectId,
        generation: job.generation,
        rawFindings: combinedRaw,
        intervalsById: job.intervalsById,
        nameTokensById: job.nameTokensById,
        surnameBuckets,
        yearFirstBuckets,
        personBucketKeys: job.personBucketKeys,
        sharedParentBuckets: job.sharedParentBuckets,
        parentsByChild: job.parentsByChild,
        familiesByPerson: job.familiesByPerson,
        familyMembersById: job.familyMembersById
    };

    const setupMs = Math.max(0, job.setupEndMs - job.startMs);
    const totalMs = Math.max(0, endMs - job.startMs);
    const evalMs = Math.max(0, endMs - job.setupEndMs);

    return buildProjectedSnapshot(job.projectId, job.generation, combinedRaw, 'current', null, {
        mode: job.mode,
        reason,
        setupMs,
        evalMs,
        durationMs: totalMs,
        maxSliceMs: job.maxSliceMs,
        duplicatePairsEvaluated: job.pairs.length,
        evaluatedPeople: job.people.length,
        evaluatedFamilies: job.families.length,
        sliceCount: job.sliceCount,
        personCount: job.allPeople.length,
        familyCount: job.allFamilies.length
    }, true);
}

function clearInsightsTimers()
{
    if (insightsRuntime.timerId !== null)
    {
        clearTimeout(insightsRuntime.timerId);
        insightsRuntime.timerId = null;
    }
    if (insightsRuntime.debounceId !== null)
    {
        clearTimeout(insightsRuntime.debounceId);
        insightsRuntime.debounceId = null;
    }
}

function disposeProjectInsights()
{
    clearInsightsTimers();
    insightsRuntime.activeJob = null;
    insightsRuntime.projectId = '';
    insightsRuntime.generation = -1;
    insightsRuntime.snapshot = null;
    insightsRuntime.baseline = null;
    insightsRuntime.pendingDirty = null;
}

function runProjectInsightsScanSync(projectId)
{
    if (!projectId || !(sampleData.projects || []).some(p => p && p.id === projectId)) return null;
    clearInsightsTimers();
    insightsRuntime.pendingDirty = null;
    const generation = typeof projectReadGeneration === 'number' ? projectReadGeneration : 0;
    try
    {
        const job = createInsightsJobState(projectId, generation);
        stepInsightsJob(job, 0);
        const snapshot = finalizeInsightsJobSnapshot(job, 'sync');
        insightsRuntime.projectId = projectId;
        insightsRuntime.generation = generation;
        insightsRuntime.activeJob = null;
        insightsRuntime.snapshot = snapshot;
        return snapshot;
    }
    catch (error)
    {
        insightsRuntime.baseline = null;
        insightsRuntime.pendingDirty = null;
        const snapshot = buildProjectedSnapshot(projectId, generation, [], 'error', error?.message || 'Scan failed', null, false);
        insightsRuntime.snapshot = snapshot;
        return snapshot;
    }
}

function scheduleProjectInsightsScan(projectId, { reason = 'open', preserveStale = false, incremental = false, dirty = null } = {})
{
    if (!projectId || !(sampleData.projects || []).some(p => p && p.id === projectId)) return;
    if (insightsRuntime.timerId !== null)
    {
        clearTimeout(insightsRuntime.timerId);
        insightsRuntime.timerId = null;
    }
    const generation = typeof projectReadGeneration === 'number' ? projectReadGeneration : 0;
    const prevSame = insightsRuntime.snapshot?.projectId === projectId && insightsRuntime.snapshot?.generation === generation
        ? insightsRuntime.snapshot
        : null;
    const prevRaw = preserveStale && prevSame ? [...(prevSame.rawFindings || [])] : [];
    const hadBaseline = Boolean(preserveStale && prevSame?.hasCompletedScan);

    insightsRuntime.projectId = projectId;
    insightsRuntime.generation = generation;
    insightsRuntime.snapshot = buildProjectedSnapshot(
        projectId, generation, prevRaw, preserveStale ? 'stale' : 'scanning', null, null, hadBaseline
    );

    try
    {
        const job = createInsightsJobState(projectId, generation, { incremental, dirty });
        insightsRuntime.activeJob = job;

        const tick = () =>
        {
            insightsRuntime.timerId = null;
            const currentGen = typeof projectReadGeneration === 'number' ? projectReadGeneration : generation;
            if (insightsRuntime.activeJob !== job || job.generation !== currentGen || job.projectId !== insightsRuntime.projectId)
                return;
            try
            {
                const done = stepInsightsJob(job, INSIGHTS_SLICE_BUDGET_MS);
                if (!done)
                {
                    insightsRuntime.timerId = setTimeout(tick, 0);
                    return;
                }
                insightsRuntime.activeJob = null;
                insightsRuntime.snapshot = finalizeInsightsJobSnapshot(job, reason);
                refreshInsightsConsumersUi();
            }
            catch (error)
            {
                insightsRuntime.activeJob = null;
                insightsRuntime.baseline = null;
                insightsRuntime.pendingDirty = null;
                insightsRuntime.snapshot = buildProjectedSnapshot(projectId, generation, [], 'error', error?.message || 'Scan failed', null, false);
                refreshInsightsConsumersUi();
            }
        };
        insightsRuntime.timerId = setTimeout(tick, 0);
    }
    catch (error)
    {
        insightsRuntime.activeJob = null;
        insightsRuntime.baseline = null;
        insightsRuntime.pendingDirty = null;
        insightsRuntime.snapshot = buildProjectedSnapshot(projectId, generation, [], 'error', error?.message || 'Scan failed', null, false);
    }
}

function ensureInsightsPendingDirty(projectId, generation)
{
    if (!insightsRuntime.pendingDirty
        || insightsRuntime.pendingDirty.projectId !== projectId
        || insightsRuntime.pendingDirty.generation !== generation)
    {
        insightsRuntime.pendingDirty = {
            projectId,
            generation,
            personIds: new Set(),
            familyIds: new Set(),
            placeIds: new Set(),
            forceFull: false,
            awaitingInvalidation: false
        };
    }
    return insightsRuntime.pendingDirty;
}

function scheduleInsightsDebounce(projectId, generation)
{
    if (insightsRuntime.debounceId !== null)
    {
        clearTimeout(insightsRuntime.debounceId);
        insightsRuntime.debounceId = null;
    }
    if (insightsRuntime.timerId !== null)
    {
        clearTimeout(insightsRuntime.timerId);
        insightsRuntime.timerId = null;
    }
    const interrupted = insightsRuntime.activeJob;
    insightsRuntime.activeJob = null;

    if (interrupted && interrupted.projectId === projectId && interrupted.generation === generation)
    {
        const pending = ensureInsightsPendingDirty(projectId, generation);
        if (interrupted.mode === 'incremental' && interrupted.dirtySnapshot)
        {
            for (const id of interrupted.dirtySnapshot.personIds || []) pending.personIds.add(id);
            for (const id of interrupted.dirtySnapshot.familyIds || []) pending.familyIds.add(id);
        }
        else
        {
            pending.forceFull = true;
        }
    }

    if (insightsRuntime.snapshot?.projectId === projectId)
    {
        const prev = insightsRuntime.snapshot;
        insightsRuntime.snapshot = buildProjectedSnapshot(
            projectId,
            generation,
            prev.rawFindings || [],
            'stale',
            null,
            prev.metrics,
            Boolean(prev.hasCompletedScan && prev.generation === generation)
        );
    }

    insightsRuntime.debounceId = setTimeout(() =>
    {
        insightsRuntime.debounceId = null;
        const currentGen = typeof projectReadGeneration === 'number' ? projectReadGeneration : generation;
        if (currentGen !== generation || !(sampleData.projects || []).some(p => p && p.id === projectId))
        {
            insightsRuntime.pendingDirty = null;
            return;
        }
        const pending = insightsRuntime.pendingDirty;
        insightsRuntime.pendingDirty = null;
        const dirtyTotal = pending ? pending.personIds.size + pending.familyIds.size : 0;
        const canIncremental = Boolean(
            pending
            && !pending.forceFull
            && dirtyTotal > 0
            && dirtyTotal <= 50
            && insightsRuntime.baseline?.projectId === projectId
            && insightsRuntime.baseline?.generation === generation
        );
        scheduleProjectInsightsScan(projectId, {
            reason: 'edit',
            preserveStale: true,
            incremental: canIncremental,
            dirty: canIncremental ? pending : null
        });
    }, INSIGHTS_COALESCE_DELAY_MS);
}

function notifyProjectInsightsDirty(projectId, { personIds = [], familyIds = [], placeIds = [] } = {})
{
    if (!projectId) return;
    const generation = typeof projectReadGeneration === 'number' ? projectReadGeneration : 0;
    const pending = ensureInsightsPendingDirty(projectId, generation);
    for (const id of personIds || []) if (id) pending.personIds.add(id);
    for (const id of familyIds || []) if (id) pending.familyIds.add(id);
    if ((placeIds || []).length) pending.forceFull = true;
    pending.awaitingInvalidation = true;
    Promise.resolve().then(() => { pending.awaitingInvalidation = false; });
    scheduleInsightsDebounce(projectId, generation);
}

function scheduleProjectInsightsUpdate(projectId, domains = null)
{
    if (!projectId) return;
    if (Array.isArray(domains) && domains.length && !domains.some(d => ['people', 'families', 'places'].includes(d)))
        return;
    const generation = typeof projectReadGeneration === 'number' ? projectReadGeneration : 0;
    const pending = ensureInsightsPendingDirty(projectId, generation);
    if (pending.awaitingInvalidation && (!Array.isArray(domains) || !domains.includes('places')))
    {
        pending.awaitingInvalidation = false;
        scheduleInsightsDebounce(projectId, generation);
        return;
    }
    pending.forceFull = true;
    scheduleInsightsDebounce(projectId, generation);
}

function getProjectInsightsSnapshot(projectId = currentProjectId(), { scheduleIfMissing = true } = {})
{
    if (!projectId) return null;
    const generation = typeof projectReadGeneration === 'number' ? projectReadGeneration : 0;
    if (insightsRuntime.snapshot && insightsRuntime.snapshot.projectId === projectId && insightsRuntime.snapshot.generation === generation)
        return insightsRuntime.snapshot;
    if (scheduleIfMissing)
    {
        scheduleProjectInsightsScan(projectId, { reason: 'demand' });
        return insightsRuntime.snapshot;
    }
    return null;
}

function getPersonInsights(projectId, personId)
{
    const snapshot = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: true });
    if (!snapshot || !personId)
    {
        return {
            status: 'idle',
            hasCompletedScan: false,
            error: null,
            items: [],
            dismissedItems: [],
            counts: { active: 0, dismissed: 0, disabledRules: 0 }
        };
    }
    const items = snapshot.byPersonId.get(personId) || [];
    const dismissedItems = snapshot.dismissedFindings.filter(f => f.affectedPersonIds.includes(personId));
    return {
        status: snapshot.status,
        hasCompletedScan: Boolean(snapshot.hasCompletedScan),
        error: snapshot.error || null,
        items,
        dismissedItems,
        counts: {
            active: items.length,
            dismissed: dismissedItems.length,
            disabledRules: snapshot.counts.disabledRules
        }
    };
}

// ---------- Dismissal, Restore & Warning Toggle Mutations ----------

function reprojectCurrentInsightsSnapshot(projectId)
{
    if (!insightsRuntime.snapshot || insightsRuntime.snapshot.projectId !== projectId) return;
    const prev = insightsRuntime.snapshot;
    insightsRuntime.snapshot = buildProjectedSnapshot(
        projectId,
        prev.generation,
        prev.rawFindings || [],
        prev.status,
        prev.error,
        prev.metrics,
        Boolean(prev.hasCompletedScan)
    );
}

function dismissProjectInsight(projectId, findingOrId)
{
    if (!projectId) return false;
    const snap = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: false });
    const finding = typeof findingOrId === 'string'
        ? snap?.activeFindings.find(f => f.id === findingOrId)
        : findingOrId;
    if (!finding) return false;

    if (!Array.isArray(sampleData.reviewDismissals)) sampleData.reviewDismissals = [];
    const now = new Date().toISOString();
    const existing = sampleData.reviewDismissals.find(entry =>
        entry && entry.projectId === projectId && entry.ruleId === finding.ruleId && entry.targetKey === finding.targetKey);
    if (existing)
    {
        existing.ruleVersion = finding.ruleVersion;
        existing.targetRefs = structuredClone(finding.targetRefs);
        existing.evidenceFingerprint = finding.evidenceFingerprint;
        existing.dismissedAt = now;
    }
    else
    {
        sampleData.reviewDismissals.push({
            id: `rev-dis-${Date.now()}-${sampleData.reviewDismissals.length + 1}`,
            projectId,
            ruleId: finding.ruleId,
            ruleVersion: finding.ruleVersion,
            targetKey: finding.targetKey,
            targetRefs: structuredClone(finding.targetRefs),
            evidenceFingerprint: finding.evidenceFingerprint,
            dismissedAt: now
        });
    }
    projectReviewMarkEditedNoRescan(projectId);
    reprojectCurrentInsightsSnapshot(projectId);
    return true;
}

function restoreProjectInsight(projectId, dismissalIdOrKey)
{
    if (!projectId || !Array.isArray(sampleData.reviewDismissals)) return false;
    const before = sampleData.reviewDismissals.length;
    sampleData.reviewDismissals = sampleData.reviewDismissals.filter(entry =>
        !(entry && entry.projectId === projectId && (entry.id === dismissalIdOrKey || `${entry.ruleId}|${entry.targetKey}` === dismissalIdOrKey)));
    if (sampleData.reviewDismissals.length === before) return false;
    projectReviewMarkEditedNoRescan(projectId);
    reprojectCurrentInsightsSnapshot(projectId);
    return true;
}

function setProjectWarningRuleEnabled(projectId, ruleId, enabled)
{
    if (!projectId || !PROJECT_INSIGHT_WARNING_RULE_IDS.includes(ruleId)) return false;
    const project = (sampleData.projects || []).find(p => p && p.id === projectId);
    if (!project) return false;
    const nextDisabled = new Set(getProjectDisabledWarningRules(project));
    if (enabled) nextDisabled.delete(ruleId);
    else nextDisabled.add(ruleId);
    if (nextDisabled.size)
        project.reviewSettings = { disabledWarningRules: [...nextDisabled] };
    else
        delete project.reviewSettings;
    projectReviewMarkEditedNoRescan(projectId);
    reprojectCurrentInsightsSnapshot(projectId);
    return true;
}

function pruneOrphanedReviewDismissals(projectId)
{
    if (!projectId || !Array.isArray(sampleData.reviewDismissals)) return 0;
    const livePeople = new Set((sampleData.people || []).filter(p => p && !p.deleted && p.projectId === projectId).map(p => p.id));
    const liveFamilies = new Set((sampleData.families || []).filter(f => f && f.projectId === projectId).map(f => f.id));
    const before = sampleData.reviewDismissals.length;
    sampleData.reviewDismissals = sampleData.reviewDismissals.filter(entry =>
    {
        if (!entry || entry.projectId !== projectId) return true;
        const refs = entry.targetRefs || {};
        if ((refs.personIds || []).some(id => !livePeople.has(id))) return false;
        if ((refs.familyIds || []).some(id => !liveFamilies.has(id))) return false;
        return true;
    });
    return before - sampleData.reviewDismissals.length;
}
