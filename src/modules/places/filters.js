function projectPlaces(projectId = currentProjectId())
{
    return (sampleData.places || []).filter(place => place.projectId === projectId);
}

function placeSavedFiltersForProject(
    projectId = currentProjectId()
)
{
    return (
        sampleData.placeSavedFilters || []
    ).filter(savedFilter =>
        savedFilter.projectId === projectId
    );
}

function placeSavedFilterById(savedFilterId)
{
    return placeSavedFiltersForProject()
        .find(savedFilter =>
            savedFilter.id === savedFilterId
        ) || null;
}

function uniquePlaceSavedFilterId()
{
    const usedIds = new Set(
        (
            sampleData.placeSavedFilters || []
        ).map(savedFilter =>
            savedFilter.id
        )
    );

    let index = Date.now();
    let id = `place-saved-filter-${index}`;

    while (usedIds.has(id))
    {
        index += 1;
        id = `place-saved-filter-${index}`;
    }

    return id;
}

function placeFiltersWithDefaults(
    filters = state.placesFilters
)
{
    const source =
        filters && typeof filters === 'object'
            ? filters
            : {};

    return {
        personId:
          String(
              source.personId || ''
          ).trim(),

        surname:
          String(
              source.surname || ''
          ).trim(),

        yearFrom:
          String(
              source.yearFrom || ''
          ).trim(),

        yearTo:
          String(
              source.yearTo || ''
          ).trim(),

        eventType:
          String(
              source.eventType || ''
          ).trim(),

        country: placeCountryFilterId(source.country),

        mapped:
          [
              'all',
              'mapped',
              'unmapped'
          ].includes(source.mapped)
              ? source.mapped
              : 'all'
    };
}

function projectPeopleForPlaceFilters()
{
    return (
        sampleData.people || []
    )
        .filter(person =>
            person.projectId === currentProjectId()
        )
        .sort((a, b) => placeFilterPersonLabel(a).localeCompare(placeFilterPersonLabel(b)));
}

function placeFilterPersonSurname(person)
{
    return String(
        person?.names?.last
        || person?.surname
        || ''
    ).trim();
}

function placeFilterSurnames()
{
    return [
        ...new Set(
            projectPeopleForPlaceFilters()
                .map(placeFilterPersonSurname)
                .filter(Boolean)
        )
    ].sort((a, b) =>
        a.localeCompare(b)
    );
}

function placeFilterCountries()
{
    return [
        ...new Set(
            projectPlaces()
                .map(place =>
                    placeCountryId(place)
                )
                .filter(Boolean)
        )
    ].sort((a, b) =>
        placeCountryLabel(a).localeCompare(placeCountryLabel(b))
    );
}

const PLACE_EVENT_TYPES = Object.freeze(['birth', 'childBirth', 'marriage', 'relationship', 'death',
    'baptism', 'burial', 'education', 'occupation', 'customFact']);

function placeFilterPersonLabel(person)
{
    return peopleDisplayPersonName(person);
}

// Stored surname -> displayed surname (sample surnames show their translation).
function placeFilterSurnameLabels()
{
    const labels = new Map();
    for (const person of projectPeopleForPlaceFilters())
    {
        const surname = placeFilterPersonSurname(person);
        if (!surname || labels.has(surname) || !person.names?.last) continue;
        labels.set(surname, localizedBuiltInSampleField('person', person, 'names.last', { projectId: person.projectId }) || surname);
    }
    return labels;
}

// Display label for an event type; unknown custom types are shown as recorded.
function placeEventTypeLabel(type)
{
    if (!type) return placesText('eventTypes.other');
    if (PLACE_EVENT_TYPES.includes(type)) return placesText(`eventTypes.${type}`);
    return String(type)
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^./, character => character.toUpperCase());
}

function placeFilterEventTypes()
{
    const types = new Map();

    (
        sampleData.events || []
    )
        .filter(event =>
            event.projectId
            === currentProjectId()
          && event.placeId
        )
        .forEach(event =>
        {
            const type =
                String(
                    event.type || ''
                ).trim();

            if (type)
            {
                types.set(
                    type,
                    placeEventTypeLabel(type)
                );
            }
        });

    return [
        ...types.entries()
    ].sort((a, b) =>
        a[1].localeCompare(b[1])
    );
}

// Places keeps storing an inclusive yearFrom/yearTo; the shared year control shows it as
// Before / After / Between. "From 1900" reads as "After 1899" and "Until 1950" as "Before 1951".
function placeFilterYearRange(filters)
{
    const { yearFrom, yearTo } = placeFiltersWithDefaults(filters);
    const from = Number(yearFrom), to = Number(yearTo);
    if (yearFrom && yearFrom === yearTo) return { mode: 'exact', from: yearFrom, to: '' };
    if (yearFrom && yearTo) return { mode: 'between', from: yearFrom, to: yearTo };
    if (yearFrom && from > 1) return { mode: 'after', from: String(from - 1), to: '' };
    if (yearTo && to < 9999) return { mode: 'before', from: String(to + 1), to: '' };
    return { mode: '', from: '', to: '' };
}

function placeFilterYearBounds(range)
{
    const { mode, from, to } = normalizeSharedFilterYearRange(range);
    const clamp = value => String(Math.min(9999, Math.max(1, value)));
    if (mode === 'exact') return { yearFrom: from, yearTo: from };
    if (mode === 'between') return { yearFrom: from, yearTo: to };
    if (mode === 'after' && from) return { yearFrom: clamp(Number(from) + 1), yearTo: '' };
    if (mode === 'before' && from) return { yearFrom: '', yearTo: clamp(Number(from) - 1) };
    return { yearFrom: '', yearTo: '' };
}

const placeFilterSchema = Object.freeze([
    Object.freeze({
        key: 'personId', get section() { return placesText('filters.sections.people'); }, control: 'combobox', multiple: false, defaultValue: '',
        searchOnly: true, personSearch: true,
        get label() { return placesText('filters.person'); },
        get placeholder() { return placesText('filters.searchPeople'); },
        getOptions: () => projectPeopleForPlaceFilters().map(person => ({
            value: person.id, label: placeFilterPersonLabel(person), person, recordKind: 'person', records: [person]
        }))
    }),
    Object.freeze({
        key: 'surname', get section() { return placesText('filters.sections.people'); }, control: 'combobox', multiple: false, defaultValue: '', searchOnly: true,
        get label() { return placesText('filters.surname'); },
        get placeholder() { return placesText('filters.searchSurnames'); },
        getOptions: () =>
        {
            const labels = placeFilterSurnameLabels();
            return placeFilterSurnames().map(surname => ({
                value: surname, label: labels.get(surname) || surname, keywords: [surname]
            }));
        }
    }),
    Object.freeze({
        key: 'years', get section() { return placesText('filters.sections.events'); }, control: 'year-range',
        defaultValue: Object.freeze({ mode: '', from: '', to: '' }),
        get label() { return placesText('filters.eventYear'); }
    }),
    Object.freeze({
        key: 'eventType', get section() { return placesText('filters.sections.events'); }, control: 'select', defaultValue: '',
        get label() { return placesText('filters.eventType'); },
        getOptions: () => [{ value: '', label: placesText('filters.anyEvent') },
            ...placeFilterEventTypes().map(([value, label]) => ({ value, label }))]
    }),
    Object.freeze({
        key: 'country', get section() { return placesText('filters.sections.location'); }, control: 'select', defaultValue: '',
        get label() { return placesText('filters.country'); },
        getOptions: () => [{ value: '', label: placesText('filters.anyCountry') },
            ...placeFilterCountries().map(country => ({ value: country, label: placeCountryLabel(country) }))]
    }),
    Object.freeze({
        key: 'mapped', get section() { return placesText('filters.sections.location'); }, control: 'select', defaultValue: 'all',
        get label() { return placesText('filters.mapStatus'); },
        options: Object.freeze([
            Object.freeze({ value: 'all', get label() { return placesText('filters.allPlaces'); } }),
            Object.freeze({ value: 'mapped', get label() { return placesText('status.onMap'); } }),
            Object.freeze({ value: 'unmapped', get label() { return placesText('status.notOnMap'); } })
        ])
    })
]);

// Stored Places filters -> the shared fields' values, and back.
function placeFilterFieldValues(filters = state.placesFilters)
{
    const normalized = placeFiltersWithDefaults(filters);
    return cloneSharedFilterValues(placeFilterSchema, { ...normalized, years: placeFilterYearRange(normalized) });
}

function placeFiltersFromFieldValues(values)
{
    const { years, ...rest } = values || {};
    return placeFiltersWithDefaults({ ...rest, ...placeFilterYearBounds(years) });
}

// [key, label, value, authored] for each active filter, as displayed.
function activePlaceFilterEntries(
    filters = state.placesFilters
)
{
    const normalized = placeFiltersWithDefaults(filters);
    const label = key => placesText(`filters.chips.${key}`);
    const entries = [];
    if (normalized.personId)
    {
        const person = projectPeopleForPlaceFilters().find(item => item.id === normalized.personId);
        entries.push(['personId', label('person'), person ? placeFilterPersonLabel(person) : placesText('filters.unknownPerson'), Boolean(person)]);
    }
    if (normalized.surname)
        entries.push(['surname', label('surname'), placeFilterSurnameLabels().get(normalized.surname) || normalized.surname, true]);
    const range = placeFilterYearRange(normalized);
    if (range.mode)
    {
        const value = range.mode === 'exact' ? sharedFilterYearRangeLabel(range) : range.mode === 'between'
            ? `${range.from}–${range.to}`
            : sharedFilterText(range.mode === 'after' ? 'afterYear' : 'beforeYear', { year: range.from });
        entries.push(['dateRange', label('date'), value, false]);
    }
    if (normalized.eventType)
        entries.push(['eventType', label('event'), placeEventTypeLabel(normalized.eventType), false]);
    if (normalized.country)
        entries.push(['country', label('country'), placeCountryLabel(normalized.country), false]);
    if (normalized.mapped === 'mapped' || normalized.mapped === 'unmapped')
        entries.push(['mapped', label('map'), placesText(normalized.mapped === 'mapped' ? 'status.onMap' : 'status.notOnMap'), false]);
    return entries;
}

function hasActivePlaceFilters(
    filters = state.placesFilters
)
{
    return (
        activePlaceFilterEntries(
            filters
        ).length > 0
    );
}

function activePlaceFilterCount(
    filters = state.placesFilters
)
{
    return activePlaceFilterEntries(
        filters
    ).length;
}

function renderPlacesActiveFilters()
{
    if (!hasActivePlaceFilters()) return '';
    const chips = activePlaceFilterEntries()
        .map(([key, label, value, authored]) => `<span class="filter-chip active-filter-chip">
              <span class="active-filter-chip-copy"><strong>${escapeHtml(label)}:</strong>
                <span${authored ? ' data-user-content' : ''}>${escapeHtml(value)}</span></span>
              <button class="active-filter-chip-remove" type="button" data-places-remove-filter="${escapeHtml(key)}"
                aria-label="${escapeHtml(placesText('filters.removeNamed', { name: label }))}" title="${escapeHtml(placesText('filters.remove'))}">${icon.close}</button>
            </span>`)
        .join('');
    return `<div class="people-filterbar places-filterbar" aria-label="${escapeHtml(placesText('filters.active'))}">
          ${chips}
          <span class="active-filter-actions">
            <button class="text-action" type="button" id="placesClearFilters">${escapeHtml(sharedFilterText('resetFilters'))}</button>
            <button class="people-save-view" type="button" id="placesSaveFilter">${escapeHtml(placesText('filters.saveFilter'))}</button>
          </span>
        </div>`;
}

function removePlaceFilter(key)
{
    const filters =
        placeFiltersWithDefaults();

    if (key === 'dateRange')
    {
        filters.yearFrom = '';
        filters.yearTo = '';
    }
    else if (key === 'mapped')
    {
        filters.mapped = 'all';
    }
    else if (
        Object.prototype
            .hasOwnProperty
            .call(filters, key)
    )
    {
        filters[key] = '';
    }

    state.placesFilters = filters;
    state.placesSavedFilterId =
        '';

    renderPlaces();
}

function clearPlaceFilters()
{
    state.placesFilters = {
        ...defaultPlaceFilters
    };

    state.placesSavedFilterId = '';
    renderPlaces();
    showToast(placesText('toasts.filtersCleared'));
}

const PLACE_REVIEW_COORDINATE_ISSUE_TYPES = Object.freeze([
    'missing_coordinates',
    'invalid_coordinates'
]);

function placeCoordinateReviewState(place)
{
    const coordinates = place?.coordinates;
    const latitude = coordinates?.lat;
    const longitude = coordinates?.lng;
    const hasLatitude = latitude !== null && latitude !== undefined && String(latitude).trim() !== '';
    const hasLongitude = longitude !== null && longitude !== undefined && String(longitude).trim() !== '';

    if (placeHasInvalidRadius(place))
    {
        return { missing: false, invalid: true };
    }
    if (!hasLatitude && !hasLongitude)
    {
        return { missing: !placeHasRadiusValue(place), invalid: placeHasRadiusValue(place) };
    }

    return {
        missing: false,
        invalid: !hasLatitude || !hasLongitude || !validLatitude(latitude) || !validLongitude(longitude)
    };
}

// Comparison-only keys; never use them as stored names or lookup IDs.
function placeDuplicateNormalizedText(value)
{
    return normalizePlaceLookupText(value).normalize('NFC')
        .replace(/\p{Script=Latin}\p{Mark}*/gu, letter =>
            letter.normalize('NFD').replace(/\p{Mark}/gu, ''))
        .replace(/\s*,\s*/g, ',')
        .normalize('NFC');
}

// Bounded Cyrillic-to-Latin comparison rules (Russian, Ukrainian, Belarusian).
// These are not translations; unsupported scripts retain literal matching.
const PLACE_DUPLICATE_CYRILLIC = {
    а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'yo',
    є: 'ye', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'y', к: 'k',
    л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
    у: 'u', ў: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh',
    щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
};

function placeDuplicateNamePart(text)
{
    const cyrillic = /\p{Script=Cyrillic}/u.test(text);
    const latin = /\p{Script=Latin}/u.test(text);
    const unsupported = Array.from(text).some(letter =>
        /\p{Letter}/u.test(letter)
        && !/\p{Script=Latin}/u.test(letter)
        && !Object.hasOwn(PLACE_DUPLICATE_CYRILLIC, letter));
    return {
        text,
        script: cyrillic && !latin ? 'cyrillic' : latin && !cyrillic ? 'latin' : '',
        transliterated: unsupported || (latin && cyrillic) ? ''
            : Array.from(text, letter => PLACE_DUPLICATE_CYRILLIC[letter] ?? letter).join('')
    };
}

function placeDuplicateNameParts(value)
{
    const full = placeDuplicateNormalizedText(value);
    const parts = full.split(',').filter(Boolean).map(placeDuplicateNamePart);
    return { full, locality: parts[0] || placeDuplicateNamePart(''), context: parts.slice(1) };
}

function placeDuplicateStringSimilarity(a, b, threshold)
{
    if (!a || !b) return 0;
    if (a === b) return 1;
    const length = Math.max(a.length, b.length);
    // Reject impossible matches early. Bound approximate comparison of unusually long input.
    if (length > 256 || 1 - Math.abs(a.length - b.length) / length < threshold) return 0;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1)
    {
        const current = [i];
        for (let j = 1; j <= b.length; j += 1)
            current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        previous = current;
    }
    return 1 - previous[b.length] / length;
}

function placeDuplicateContextComparison(left, right)
{
    let equivalent = false;
    let unknown = false;
    const depthCount = Math.min(left.length, right.length);
    for (let depth = 1; depth <= depthCount; depth += 1)
    {
        const a = left[left.length - depth];
        const b = right[right.length - depth];
        if (a.text === b.text || (a.transliterated && a.transliterated === b.transliterated))
        {
            equivalent = true;
            continue;
        }
        // A close cross-script spelling can support context; an unfamiliar translation
        // is not evidence of equivalence or, by itself, a proven contradiction.
        if (a.script && b.script && a.script !== b.script)
        {
            if (Math.min(a.transliterated.length, b.transliterated.length) >= 6
                && placeDuplicateStringSimilarity(a.transliterated, b.transliterated, 0.85) >= 0.85)
                equivalent = true;
            else unknown = true;
            continue;
        }
        if (a.script && a.script === b.script) return 'conflict';
        unknown = true;
    }
    return unknown ? 'unknown' : equivalent ? 'equivalent' : 'missing';
}

function preparePlaceDuplicateComparison(place)
{
    const names = [place.name, ...placeAlternativeNames(place)].map(placeDuplicateNameParts);
    const coordinates = placeHasCoordinates(place) ? normalizePlaceCoordinates(place) : null;
    const radiusKm = placeHasApproximateArea(place) ? Number(place.approximateRadiusMeters) / 1000 : 0;
    return { names, coordinates, radiusKm };
}

function placeDuplicatePairKey(leftId, rightId)
{
    return [leftId, rightId].sort().join('|');
}

function placeDuplicateFingerprintNames(name, aliases)
{
    const canonical = placeDuplicateNormalizedText(name);
    return [canonical, [...new Set(aliases.map(placeDuplicateNormalizedText)
        .filter(alias => alias && alias !== canonical))].sort()];
}

function placeDuplicateFingerprint(place)
{
    const coordinates = normalizePlaceCoordinates(place);
    return JSON.stringify([
        ...placeDuplicateFingerprintNames(place.name, placeAlternativeNames(place)),
        coordinates?.lat ?? null,
        coordinates?.lng ?? null,
        placeHasRadiusValue(place) ? Number(place.approximateRadiusMeters) : null
    ]);
}

function placeDuplicateFingerprintMatches(fingerprint, place)
{
    const current = placeDuplicateFingerprint(place);
    if (fingerprint === current) return true;
    // Existing saved decisions use the same tuple with the older lookup normalization.
    try
    {
        const old = JSON.parse(fingerprint);
        if (!Array.isArray(old) || old.length !== 5 || typeof old[0] !== 'string'
            || !Array.isArray(old[1]) || !old[1].every(name => typeof name === 'string')) return false;
        return JSON.stringify([...placeDuplicateFingerprintNames(old[0], old[1]), ...old.slice(2)]) === current;
    }
    catch { return false; }
}

function matchDuplicatePlaces(left, right, a = left && preparePlaceDuplicateComparison(left),
    b = right && preparePlaceDuplicateComparison(right))
{
    if (!left || !right || left.id === right.id || left.projectId !== right.projectId) return null;
    const canonicalContext = placeDuplicateContextComparison(a.names[0].context, b.names[0].context);
    if (canonicalContext === 'conflict') return null;

    const distanceKm = a.coordinates && b.coordinates
        ? placeDistanceMeters(a.coordinates, b.coordinates) / 1000 : Infinity;
    // Allow limited uncertainty for a distance veto, not as positive match evidence.
    if (Number.isFinite(distanceKm)
        && distanceKm > 25 + Math.min(a.radiusKm, 5) + Math.min(b.radiusKm, 5)) return null;
    const precise = a.radiusKm <= 2 && b.radiusKm <= 2;
    const nearby = precise && distanceKm <= 2;
    const close = precise && distanceKm <= PLACE_EDITOR_CLOSE_COORDINATE_KM;
    let best = null;

    for (const [i, name] of a.names.entries())
        for (const [j, other] of b.names.entries())
        {
            if (!name.locality.text || !other.locality.text) continue;
            const context = placeDuplicateContextComparison(name.context, other.context);
            if (context === 'conflict') continue;
            const corroborated = context === 'equivalent'
                || (context === 'missing' && canonicalContext === 'equivalent');
            const fullMatch = name.full === other.full;
            const exact = fullMatch && i === 0 && j === 0;
            const alias = fullMatch && !exact;
            const literal = placeDuplicateStringSimilarity(name.locality.text, other.locality.text, 0.72);
            const transliteration = (name.locality.script === 'cyrillic' || other.locality.script === 'cyrillic')
                && Math.min(name.locality.transliterated.length, other.locality.transliterated.length) >= 4
                ? placeDuplicateStringSimilarity(name.locality.transliterated, other.locality.transliterated, 0.72) : 0;
            const acrossScripts = transliteration > literal;
            const similarity = Math.max(literal, transliteration);
            const strong = similarity >= (acrossScripts ? 0.85 : 0.88);
            // A full exact/alias match remains valid without coordinates unless
            // canonical context is unresolved; weaker matches need independent evidence.
            const direct = fullMatch && (canonicalContext !== 'unknown'
                || context === 'equivalent' || nearby);
            const incompleteExact = literal === 1 && context === 'missing' && canonicalContext === 'missing'
                && Boolean(a.coordinates) !== Boolean(b.coordinates)
                && Boolean(name.context.length) !== Boolean(other.context.length);
            if (!direct && !incompleteExact && !((strong && corroborated && canonicalContext !== 'unknown')
                || (nearby && similarity >= 0.72))) continue;

            const reasons = [
                exact || incompleteExact ? 'namesMatch' : '',
                incompleteExact ? 'missingContext' : '',
                alias ? 'aliasMatches' : '',
                !fullMatch && acrossScripts ? 'transliterated' : '',
                !fullMatch && !acrossScripts && strong ? 'verySimilar' : '',
                !fullMatch && !acrossScripts && !strong ? 'similarAndClose' : '',
                corroborated && !fullMatch ? 'contextConsistent' : '',
                close ? 'veryClose' : '',
                nearby && !close && acrossScripts ? 'close' : ''
            ].filter(Boolean);
            const score = (exact ? 100 : 0) + (alias ? 80 : 0) + similarity * 20
                + (close ? 30 : 0) + (corroborated ? 5 : 0);
            if (!best || score > best.score)
                best = { exact, alias, similar: strong, close, similarity, distanceKm, reasons, score };
        }
    return best;
}

function getPlaceDuplicatePairs(projectId = currentProjectId())
{
    const compute = () => getPlaceDuplicatePairsWithDiagnosticsBody(projectId);
    const read = () => typeof acquireProjectReadModel === 'function'
        ? acquireProjectReadModel(projectId).read('places:duplicate-pairs', ['places'], compute)
        : compute();
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return read();
    const trace = appPerf.currentDetailed('Places');
    if (!trace) return read();
    const result = appPerf.measure(trace, 'analysis', read);
    return result;
}

function getPlaceDuplicatePairsWithDiagnosticsBody(projectId = currentProjectId())
{
    const places = projectPlaces(projectId);
    const prepared = places.map(preparePlaceDuplicateComparison);
    const pairs = [];
    for (let i = 0; i < places.length; i += 1)
        for (let j = i + 1; j < places.length; j += 1)
        {
            const match = matchDuplicatePlaces(places[i], places[j], prepared[i], prepared[j]);
            if (match) pairs.push({ left: places[i], right: places[j], key: placeDuplicatePairKey(places[i].id, places[j].id), ...match });
        }
    return pairs.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

function refreshPlaceDuplicatePairsAfterMatching(projectId, previous, changedIds)
{
    const changed = new Set(changedIds);
    const places = projectPlaces(projectId);
    const prepared = places.map(preparePlaceDuplicateComparison);
    const pairs = previous.filter(pair => !changed.has(pair.left.id) && !changed.has(pair.right.id));
    for (let i = 0; i < places.length; i++)
        if (changed.has(places[i].id))
            for (let j = 0; j < places.length; j++)
            {
                if (i === j || (j < i && changed.has(places[j].id))) continue;
                const a = Math.min(i, j), b = Math.max(i, j);
                const match = matchDuplicatePlaces(places[a], places[b], prepared[a], prepared[b]);
                if (match) pairs.push({ left: places[a], right: places[b],
                    key: placeDuplicatePairKey(places[a].id, places[b].id), ...match });
            }
    pairs.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
    acquireProjectReadModel(projectId).read('places:duplicate-pairs', ['places'], () => pairs);
    return pairs;
}

function placeDuplicateDismissal(pair)
{
    return (sampleData.placeIssues || []).find(issue => issue.projectId === pair.left.projectId
        && issue.type === 'possible_duplicate' && issue.pairKey === pair.key
        && issue.status === 'dismissed'
        && placeDuplicateFingerprintMatches(issue.fingerprints?.[pair.left.id], pair.left)
        && placeDuplicateFingerprintMatches(issue.fingerprints?.[pair.right.id], pair.right)) || null;
}

function dismissPlaceDuplicatePair(pair)
{
    if (!pair) return false;
    const current = getPlaceDuplicatePairs(pair.left.projectId).find(item => item.key === pair.key);
    if (!current) return false;
    sampleData.placeIssues = (sampleData.placeIssues || []).filter(issue =>
        !(issue.projectId === current.left.projectId && issue.type === 'possible_duplicate' && issue.pairKey === current.key));
    sampleData.placeIssues.push({ id: createRuntimeId('place-pair'), projectId: current.left.projectId,
        type: 'possible_duplicate', pairKey: current.key, placeId: current.left.id, otherPlaceId: current.right.id,
        fingerprints: { [current.left.id]: placeDuplicateFingerprint(current.left), [current.right.id]: placeDuplicateFingerprint(current.right) },
        status: 'dismissed', dismissedAt: new Date().toISOString(), reason: '' });
    markPrototypeSessionEdited();
    return true;
}

function restorePlaceDuplicatePair(key)
{
    const before = (sampleData.placeIssues || []).length;
    sampleData.placeIssues = (sampleData.placeIssues || []).filter(issue =>
        !(issue.projectId === currentProjectId() && issue.type === 'possible_duplicate' && issue.pairKey === key));
    if (sampleData.placeIssues.length === before) return false;
    markPrototypeSessionEdited();
    return true;
}

function getPlaceReviewIssues(place, owners = null)
{
    if (!place) return [];
    const coordinateState = placeCoordinateReviewState(place);
    const connectionCount = placeLiveReferenceCount(place, owners);
    const issues = [];

    if (coordinateState.invalid)
    {
        issues.push({
            type: 'invalid_coordinates',
            title: placesText('reviewIssues.invalidCoordinates.title'),
            description: placesText('reviewIssues.invalidCoordinates.description'),
            actionLabel: placesText('reviewIssues.invalidCoordinates.action')
        });
    }
    // Missing coordinates and unlinked are independent issues; a place can have both.
    else if (coordinateState.missing)
    {
        issues.push({
            type: 'missing_coordinates',
            title: placesText('reviewIssues.missingCoordinates.title'),
            description: connectionCount > 0
                ? placesText('reviewIssues.missingCoordinates.description', { count: connectionCount })
                : placesText('reviewIssues.missingCoordinates.descriptionNoRecords'),
            actionLabel: placesText('reviewIssues.missingCoordinates.action')
        });
    }

    if (connectionCount === 0)
    {
        issues.push({
            type: 'unlinked',
            title: placesText('reviewIssues.unlinked.title'),
            description: placesText('reviewIssues.unlinked.description'),
            actionLabel: placesText('reviewIssues.unlinked.action')
        });
    }
    return issues;
}

function isPlaceReviewIssueDismissed(placeId, issueType, projectId = currentProjectId())
{
    return (sampleData.placeIssues || []).some(issue =>
        issue.projectId === projectId
        && issue.placeId === placeId
        && issue.type === issueType
        && issue.status === 'dismissed'
    );
}

function getActivePlaceReviewIssues(place, owners = null)
{
    return getPlaceReviewIssues(place, owners).filter(issue =>
        !isPlaceReviewIssueDismissed(place.id, issue.type, place.projectId)
    );
}

function placeReviewPlaceCount(projectId = currentProjectId(), owners = projectPlaceReferenceOwners(projectId))
{
    const ids = new Set(projectPlaces(projectId)
        .filter(place => getActivePlaceReviewIssues(place, owners).length).map(place => place.id));
    for (const pair of getPlaceDuplicatePairs(projectId))
        if (!placeDuplicateDismissal(pair))
        {
            ids.add(pair.left.id);
            ids.add(pair.right.id);
        }
    return ids.size;
}

const PLACE_REVIEW_DEFAULT_MISSING_REASON = 'Exact position not identified';

// The default reason is stored in English and shown in the current language.
function placeReviewReasonDisplay(reason)
{
    return reason === PLACE_REVIEW_DEFAULT_MISSING_REASON ? placesText('review.defaultMissingReason') : reason;
}

function placeDuplicateReasonText(reason)
{
    return placesText(`duplicateReasons.${reason}`);
}

function placeReviewDismissalReason(issue)
{
    const reason = String(issue?.reason || '').trim();
    return reason || (issue?.type === 'missing_coordinates'
        ? PLACE_REVIEW_DEFAULT_MISSING_REASON
        : '');
}

function getDismissedPlaceReviewItems(owners = projectPlaceReferenceOwners(currentProjectId()))
{
    return (sampleData.placeIssues || [])
        .filter(issue =>
            issue.projectId === currentProjectId()
            && issue.status === 'dismissed'
        )
        .map(issue =>
        {
            const place = getPlace(issue.placeId);
            if (!place || place.projectId !== currentProjectId()) return null;
            const review = getPlaceReviewIssues(place, owners).find(item => item.type === issue.type);
            return review ? { place, issue, review } : null;
        })
        .filter(Boolean);
}

function dismissPlaceReviewIssue(placeId, issueType)
{
    const place = getPlace(placeId);
    if (!place || place.projectId !== currentProjectId()) return false;
    if (!getPlaceReviewIssues(place).some(issue => issue.type === issueType)) return false;
    if (isPlaceReviewIssueDismissed(placeId, issueType)) return false;

    if (!Array.isArray(sampleData.placeIssues)) sampleData.placeIssues = [];
    const existing = sampleData.placeIssues.find(issue =>
        issue.projectId === currentProjectId()
        && issue.placeId === placeId
        && issue.type === issueType
    );
    const dismissedAt = new Date().toISOString();
    if (existing)
    {
        existing.status = 'dismissed';
        existing.dismissedAt = dismissedAt;
        existing.reason = issueType === 'missing_coordinates'
            ? PLACE_REVIEW_DEFAULT_MISSING_REASON
            : '';
    }
    else
    {
        sampleData.placeIssues.push({
            id: createRuntimeId('place-issue-dismissal'),
            projectId: currentProjectId(),
            placeId,
            type: issueType,
            status: 'dismissed',
            dismissedAt,
            reason: issueType === 'missing_coordinates'
                ? PLACE_REVIEW_DEFAULT_MISSING_REASON
                : ''
        });
    }
    markPrototypeSessionEdited();
    return true;
}

function restorePlaceReviewIssue(placeId, issueType)
{
    const issue = (sampleData.placeIssues || []).find(item =>
        item.projectId === currentProjectId()
        && item.placeId === placeId
        && item.type === issueType
        && item.status === 'dismissed'
    );
    if (!issue) return false;
    sampleData.placeIssues = sampleData.placeIssues.filter(item => item !== issue);
    markPrototypeSessionEdited();
    return true;
}

function updatePlaceReviewDismissalReason(placeId, issueType, value)
{
    const issue = (sampleData.placeIssues || []).find(item =>
        item.projectId === currentProjectId()
        && item.placeId === placeId
        && item.type === issueType
        && item.status === 'dismissed'
    );
    if (!issue) return false;
    const reason = String(value || '').trim().slice(0, 240)
        || (issueType === 'missing_coordinates' ? PLACE_REVIEW_DEFAULT_MISSING_REASON : '');
    if (placeReviewDismissalReason(issue) === reason) return true;
    issue.reason = reason;
    markPrototypeSessionEdited();
    return true;
}

function clearPlaceReviewDismissals(placeId, issueTypes = [])
{
    const types = new Set(issueTypes);
    sampleData.placeIssues = (sampleData.placeIssues || []).filter(issue =>
        !(issue.projectId === currentProjectId() && issue.placeId === placeId && types.has(issue.type))
    );
}

function selectPlace(placeId, options)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return selectPlaceWithDiagnosticsBody(placeId, options);
    return appPerf.run('Places', 'selection', () => selectPlaceWithDiagnosticsBody(placeId, options));
}

function selectPlaceWithDiagnosticsBody(
    placeId,
    {
        source = 'list',
        focusMap = true
    } = {}
)
{
    const place =
        getPlace(placeId);

    if (
        !place
        || place.projectId
          !== currentProjectId()
    )
    {
        return;
    }

    // Choosing one place turns Routes off and shows that place.
    if (placesRoutesActive())
    {
        state.placesRoutesShown = false;
        state.selectedPlaceId = place.id;
        placesMapRuntime.pendingRoutesFit = false;
        placesMapRuntime.pendingFocusPlaceId = focusMap && placeHasCoordinates(place) ? place.id : null;
        renderPlacesMain();
        return;
    }

    state.selectedPlaceReviewPairKey = '';

    const placeChanged =
        state.selectedPlaceId
          !== place.id;

    state.selectedPlaceId =
        place.id;

    if (placeChanged)
    {
        state
            .placesInspectorShowAllEvents =
                false;
    }

    main
        .querySelectorAll(
            '[data-place-id]'
        )
        .forEach(row =>
        {
            const selected =
                row.dataset.placeId
              === place.id;

            row.classList.toggle(
                'active',
                selected
            );

            if (row.classList.contains('places-review-list-row'))
            {
                if (selected) row.setAttribute('aria-current', 'true');
                else row.removeAttribute('aria-current');
            }
            else
            {
                row.setAttribute(
                    'aria-selected',
                    String(selected)
                );
            }
        });

    main.querySelectorAll('[data-place-pair-key]').forEach(row =>
    {
        row.classList.remove('active');
        row.removeAttribute('aria-current');
    });

    main.querySelectorAll('.places-review-row-actions .mobile-item-details').forEach(button => button.remove());
    const selectedReviewRow = main.querySelector(`.places-review-list-row[data-place-id="${CSS.escape(place.id)}"]`);
    selectedReviewRow?.querySelector('.places-review-row-actions')?.insertAdjacentHTML('beforeend',
        `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(placesText('directory.details'))}" title="${escapeHtml(placesText('directory.details'))}">${icon.info}<span>${escapeHtml(placesText('directory.details'))}</span></button>`);

    sidebar
        .querySelectorAll(
            '[data-place-tree-item]'
        )
        .forEach(row =>
        {
            row.classList.toggle(
                'active',
                row.dataset
                    .placeTreeItem
              === place.id
            );
        });

    rerenderPlacesInspector({
        preserveScroll:
          false
    });

    updatePlacesMapSelection(
        place.id,
        {
            focusMap:
            focusMap
            && source !== 'map'
        }
    );

    updatePlacesMapToolControls();
}

function showPlaceOnMap(placeId)
{
    const place =
        getPlace(placeId);

    if (
        !place
        || place.projectId
          !== currentProjectId()
    )
    {
        return;
    }

    closeMenu();

    state.selectedPlaceId =
        place.id;

    state.placesViewMode =
        'map';

    // A newly rendered map is not ready until its style finishes loading.
    placesMapRuntime.pendingFocusPlaceId =
        placeHasCoordinates(place) ? place.id : null;

    if (
        state.activeModule !== 'Places'
        || !main.querySelector(
            '#placesVectorMap'
        )
    )
    {
        state.activeModule =
            'Places';

        render();
    }
    else
    {
        selectPlace(
            place.id,
            {
                source: 'list',
                focusMap: true
            }
        );
    }

    requestAnimationFrame(() =>
    {
        selectPlace(
            place.id,
            {
                source: 'list',
                focusMap: true
            }
        );

        if (
            !placeHasCoordinates(place)
        )
        {
            setPlacesMapStatus('map.notOnMapTitle', 'map.notOnMapMessage');
        }
        else if (placesMapReady())
        {
            setPlacesMapStatus();
        }
    });
}

