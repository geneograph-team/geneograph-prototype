// GEDCOM import: place lookup plans and verified geocoder match rules.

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
