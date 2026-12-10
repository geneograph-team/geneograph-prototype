/*
 * Places journeys: one map line per person, derived from canonical events.
 * This file owns the journey and saved-setup shapes, group expansion, stop
 * derivation and the palette colours shared by journeys and place markers.
 * It renders nothing; the map, side panel and modal read its results.
 */

const PLACE_JOURNEY_KEY_EVENT_TYPES = Object.freeze(['birth', 'baptism', 'marriage', 'death', 'burial']);
const PLACE_JOURNEY_GROUPS = Object.freeze(['surname', 'family', 'ancestors', 'descendants', 'filter']);
// A group adds at most this many people; past the visible limit new journeys start hidden.
const PLACE_JOURNEY_GROUP_LIMIT = 50;
const PLACE_JOURNEY_VISIBLE_LIMIT = 8;
const PLACE_MARKER_COLOR_MODES = Object.freeze(['none', 'eventType', 'country']);

let placeJourneyIdCounter = 0;

function emptyPlaceJourneyStopRules()
{
    return { eventTypes: [], yearFrom: '', yearTo: '' };
}

function normalizePlaceJourneyYear(value)
{
    const text = String(value ?? '').trim();
    return /^\d{1,4}$/.test(text) && Number(text) >= 1 ? String(Number(text)) : '';
}

function normalizePlaceJourneyStopRules(raw)
{
    const types = Array.isArray(raw?.eventTypes) ? raw.eventTypes : [];
    let yearFrom = normalizePlaceJourneyYear(raw?.yearFrom);
    let yearTo = normalizePlaceJourneyYear(raw?.yearTo);
    if (yearFrom && yearTo && Number(yearFrom) > Number(yearTo)) [yearFrom, yearTo] = [yearTo, yearFrom];
    return {
        eventTypes: [...new Set(types.map(type => String(type || '').trim()).filter(Boolean))],
        yearFrom,
        yearTo
    };
}

function placeJourneyStopRulesAreKeyEvents(rules)
{
    const types = rules?.eventTypes || [];
    return types.length === PLACE_JOURNEY_KEY_EVENT_TYPES.length
        && PLACE_JOURNEY_KEY_EVENT_TYPES.every(type => types.includes(type));
}

function placeJourneyPersonInProject(personId, projectId)
{
    const person = getPerson(personId);
    return person && !person.deleted && person.projectId === projectId ? person : null;
}

function placeJourneyPeopleValid(journey, projectId)
{
    return Array.isArray(journey?.personIds) && journey.personIds.length > 0
        && journey.personIds.every(id => placeJourneyPersonInProject(id, projectId));
}

function clonePlaceJourney(journey)
{
    return {
        id: journey.id,
        kind: journey.kind,
        personIds: [...journey.personIds],
        colorSlot: journey.colorSlot,
        visible: journey.visible !== false
    };
}

// The working setup of a project's map: unsaved journeys and stop rules.
function placesJourneyView(projectId = currentProjectId())
{
    if (!state.placesJourneyViews[projectId])
        state.placesJourneyViews[projectId] = { setupId: '', journeys: [], stopRules: emptyPlaceJourneyStopRules(), expandedId: '' };
    const view = state.placesJourneyViews[projectId];
    view.journeys = view.journeys.filter(journey => placeJourneyPeopleValid(journey, projectId));
    if (view.setupId && !placeSavedJourneySetup(view.setupId, projectId)) view.setupId = '';
    if (view.expandedId && !view.journeys.some(journey => journey.id === view.expandedId)) view.expandedId = '';
    return view;
}

function placeJourneysVisible(view = placesJourneyView())
{
    return view.journeys.filter(journey => journey.visible);
}

function placeSavedJourneySetups(projectId = currentProjectId())
{
    return (sampleData.placeSavedJourneys || []).filter(setup => setup.projectId === projectId)
        .sort((left, right) => left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }));
}

function placeSavedJourneySetup(setupId, projectId = currentProjectId())
{
    return (sampleData.placeSavedJourneys || []).find(setup => setup.id === setupId && setup.projectId === projectId) || null;
}

function nextPlaceJourneyColorSlot(journeys)
{
    const uses = new Map(PLACE_JOURNEY_COLOR_SLOTS.map(slot => [slot, 0]));
    journeys.forEach(journey => uses.set(journey.colorSlot, (uses.get(journey.colorSlot) || 0) + 1));
    const fewest = Math.min(...uses.values());
    return PLACE_JOURNEY_COLOR_SLOTS.find(slot => uses.get(slot) === fewest);
}

function createPlaceJourney(kind, personIds, journeys)
{
    const visibleCount = journeys.filter(journey => journey.visible).length;
    return {
        id: `journey-${Date.now().toString(36)}-${++placeJourneyIdCounter}`,
        kind,
        personIds: [...personIds],
        colorSlot: nextPlaceJourneyColorSlot(journeys),
        visible: visibleCount < PLACE_JOURNEY_VISIBLE_LIMIT
    };
}

// Adds one Life journey per person not already shown as a Life journey.
function addPlaceLifeJourneys(journeys, personIds)
{
    const existing = new Set(journeys.filter(journey => journey.kind === 'life').map(journey => journey.personIds[0]));
    const fresh = [...new Set(personIds)].filter(id => !existing.has(id));
    const accepted = fresh.slice(0, PLACE_JOURNEY_GROUP_LIMIT);
    accepted.forEach(personId => journeys.push(createPlaceJourney('life', [personId], journeys)));
    return {
        added: accepted.length,
        skipped: personIds.length - fresh.length,
        limited: fresh.length - accepted.length,
        hidden: journeys.slice(journeys.length - accepted.length).filter(journey => !journey.visible).length
    };
}

function addPlaceGenerationsJourney(journeys, path)
{
    const key = path.join('|');
    if (path.length < 2 || journeys.some(journey => journey.kind === 'generations' && journey.personIds.join('|') === key))
        return null;
    const journey = createPlaceJourney('generations', path, journeys);
    journeys.push(journey);
    return journey;
}

// ---- Group expansion (an add method only; groups are never stored) ----

function placeJourneySurnames(projectId = currentProjectId())
{
    const counts = new Map();
    const labels = new Map();
    getPeople(projectId)
        .filter(person => person && !person.deleted)
        .forEach(person =>
        {
            const surname = String(person?.names?.last || '').trim();
            if (!surname) return;
            counts.set(surname, (counts.get(surname) || 0) + 1);
            // The stored surname stays the key; unchanged sample surnames display translated.
            if (!labels.has(surname))
                labels.set(surname, localizedBuiltInSampleField('person', person, 'names.last', { projectId: person.projectId }) || surname);
        });
    return [...counts.entries()]
        .map(([surname, count]) => ({ surname, count, label: labels.get(surname) }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }));
}

function placeJourneySurnamePeople(surname, projectId = currentProjectId())
{
    const expected = String(surname || '').trim();
    if (!expected) return [];
    return getPeople(projectId).filter(person =>
        person && !person.deleted && String(person?.names?.last || '').trim() === expected
    );
}

function placeJourneyLineage(personId, step, projectId)
{
    const seen = new Set([personId]);
    const queue = [personId];
    while (queue.length && seen.size <= PLACE_JOURNEY_GROUP_LIMIT * 4)
    {
        const current = queue.shift();
        for (const relative of step(current))
        {
            if (!relative?.id || seen.has(relative.id) || !placeJourneyPersonInProject(relative.id, projectId)) continue;
            seen.add(relative.id);
            queue.push(relative.id);
        }
    }
    return [...seen];
}

function placeJourneyFilterPeople(projectId)
{
    const filters = placeFiltersWithDefaults(state.placesFilters);
    const index = placeAssociationIndex(projectId);
    const ids = new Set();
    for (const place of filteredPlaces())
        for (const person of index.peopleByPlaceId.get(place.id) || [])
        {
            if (filters.personId && person.id !== filters.personId) continue;
            if (filters.surname && String(person?.names?.last || '').trim() !== filters.surname) continue;
            if (placeJourneyPersonInProject(person.id, projectId)) ids.add(person.id);
        }
    return [...ids];
}

// Returns the people a group adds, in a stable order.
function placeJourneyGroupPeople(group, value, projectId = currentProjectId())
{
    let ids = [];
    if (group === 'surname') ids = placeJourneySurnamePeople(value, projectId).map(person => person.id);
    else if (group === 'filter') ids = placeJourneyFilterPeople(projectId);
    else if (placeJourneyPersonInProject(value, projectId))
    {
        if (group === 'ancestors') ids = placeJourneyLineage(value, id => getParents(id), projectId);
        else if (group === 'descendants') ids = placeJourneyLineage(value, id => getChildren(id), projectId);
        else if (group === 'family')
        {
            const partners = getPartnerRelationships(value).map(relation => getRelationshipPartnerId(relation, value));
            ids = [value, ...getParents(value).map(parent => parent.id), ...partners, ...getChildren(value).map(child => child.id)];
        }
    }
    const people = [...new Set(ids)].map(id => placeJourneyPersonInProject(id, projectId)).filter(Boolean);
    if (group === 'surname' || group === 'filter')
    {
        // Oldest first; people without a sortable birth go last.
        const born = person =>
        {
            const value = genealogyDateSortValue(normalizeGenealogyDateInput(person.birth || {}));
            return Number.isFinite(value) ? value : Infinity;
        };
        people.sort((left, right) => (born(left) - born(right) || 0)
            || peopleDisplayPersonName(left).localeCompare(peopleDisplayPersonName(right)));
    }
    return people.map(person => person.id);
}

// Recorded parents of a person, for building a Generations line step by step.
function placeJourneyParentChoices(personId, projectId = currentProjectId())
{
    return getParents(personId).filter(parent => placeJourneyPersonInProject(parent.id, projectId));
}

// ---- Stop derivation ----

// Events by person in canonical event order, derived once per events revision.
function projectRouteEventsByPerson(projectId)
{
    return acquireProjectReadModel(projectId).read('places:route-events-by-person', ['people', 'events'], () =>
    {
        const byPerson = new Map();
        (sampleData.events || []).forEach(event =>
        {
            if (event?.projectId !== projectId || !Array.isArray(event.personIds)) return;
            for (const personId of new Set(event.personIds))
            {
                if (!byPerson.has(personId)) byPerson.set(personId, []);
                byPerson.get(personId).push(event);
            }
        });
        return { byPerson };
    }, [sampleData.events]);
}

function normalizeRouteEvent(event, projectId = currentProjectId())
{
    const date = normalizeGenealogyDateInput(event || {});
    const sortValue = genealogyDateSortValue(date);
    const place = getPlace(event?.placeId);
    const placeIsValid = Boolean(place && place.projectId === projectId);
    const coordinates = placeIsValid ? placeLatLng(place) : null;
    const hasSortableDate = Number.isFinite(sortValue);
    const hasCoordinates = Boolean(
        coordinates && validLatitude(coordinates[0]) && validLongitude(coordinates[1])
    );
    const exclusionReason = !hasSortableDate
        ? date.state === 'known' ? 'missingYear' : 'missingDate'
        : !placeIsValid
            ? 'missingPlace'
            : !hasCoordinates
                ? 'missingCoordinates'
                : '';
    return {
        event,
        eventId: String(event?.id || ''),
        personIds: [...new Set((event?.personIds || []).filter(Boolean))],
        place,
        placeId: place?.id || '',
        coordinates,
        date,
        dateLabel: formatGenealogyDateLabel(date),
        sortValue,
        hasSortableDate,
        exclusionReason,
        eligible: Boolean(hasSortableDate && placeIsValid && hasCoordinates)
    };
}

function sortRouteEvents(events)
{
    return (events || [])
        .map((event, index) => ({ ...event, originalIndex: index }))
        .sort((a, b) => a.sortValue - b.sortValue || a.originalIndex - b.originalIndex);
}

function routeStopDateLabel(stop)
{
    const first = stop?.events?.[0]?.dateLabel || '';
    const last = stop?.events?.[stop.events.length - 1]?.dateLabel || '';
    if (first && last && first !== last) return `${first} - ${last}`;
    return first || last || placesText('route.dateUnknown');
}

function collapseConsecutiveRouteStops(events)
{
    const stops = [];
    (events || []).forEach(item =>
    {
        const previous = stops[stops.length - 1];
        if (previous && !item.breakBefore && previous.placeId === item.placeId)
        {
            previous.events.push(item);
            previous.personIds = [...new Set([...previous.personIds, ...item.personIds])];
            previous.dateLabel = routeStopDateLabel(previous);
            return;
        }
        stops.push({
            place: item.place,
            placeId: item.placeId,
            coordinates: item.coordinates,
            events: [item],
            personIds: [...item.personIds],
            breakBefore: Boolean(item.breakBefore),
            dateLabel: item.dateLabel || placesText('route.dateUnknown')
        });
    });
    return stops.map((stop, index) => ({ ...stop, sequence: index + 1 }));
}

function placeJourneyYearMatches(item, rules)
{
    if (!rules.yearFrom && !rules.yearTo) return true;
    const range = placeFilterYearRange({ yearFrom: rules.yearFrom, yearTo: rules.yearTo });
    return !range.mode || genealogyDateMatchesYearFilter(item.date, range);
}

// Ordered candidate items: Life uses every matching event of one person in
// date order; Generations uses one birth (else baptism) per generation, oldest first.
function placeJourneyItems(journey, rules, projectId)
{
    const { byPerson } = projectRouteEventsByPerson(projectId);
    if (journey.kind === 'generations')
    {
        return [...journey.personIds].reverse().flatMap(personId =>
        {
            const own = (byPerson.get(personId) || []).filter(event => event.personIds?.[0] === personId);
            const birth = own.find(event => event.type === 'birth');
            const baptism = own.find(event => event.type === 'baptism');
            const candidates = [birth, baptism].filter(Boolean).map(event => ({ ...normalizeRouteEvent(event, projectId), ownerId: personId }));
            const chosen = candidates.find(item => item.eligible) || candidates[0];
            if (!chosen) return [{ event: null, eventId: '', personIds: [personId], ownerId: personId, eligible: false,
                hasSortableDate: false, exclusionReason: 'missingEvent', dateLabel: '' }];
            return placeJourneyYearMatches(chosen, rules) ? [chosen] : [];
        });
    }
    const personId = journey.personIds[0];
    const events = (byPerson.get(personId) || []).filter(event =>
        !rules.eventTypes.length || rules.eventTypes.includes(event.type));
    return sortRouteEvents(events.map(event => ({ ...normalizeRouteEvent(event, projectId), ownerId: personId })))
        .filter(item => placeJourneyYearMatches(item, rules));
}

function placeJourneySubject(journey, projectId)
{
    const names = journey.personIds.map(id => placeJourneyPersonInProject(id, projectId)).filter(Boolean).map(peopleDisplayPersonName);
    if (journey.kind !== 'generations') return names[0] || '';
    return `${names[names.length - 1]} → ${names[0]}`;
}

function derivePlaceJourney(journey, rules, projectId = currentProjectId())
{
    const items = placeJourneyItems(journey, rules, projectId);
    let breakBefore = false;
    const eligible = [];
    const excluded = [];
    items.forEach(item =>
    {
        if (!item.eligible)
        {
            excluded.push(item);
            // A missing step between two mapped stops is drawn as a dashed gap.
            if (item.hasSortableDate || journey.kind === 'generations') breakBefore = eligible.length > 0;
            return;
        }
        eligible.push({ ...item, breakBefore });
        breakBefore = false;
    });
    const stops = collapseConsecutiveRouteStops(eligible);
    const distinctPositions = new Set(stops.map(stop =>
        `${Number(stop.coordinates[0]).toFixed(6)},${Number(stop.coordinates[1]).toFixed(6)}`
    ));
    const excludedByReason = { missingDate: 0, missingYear: 0, missingPlace: 0, missingCoordinates: 0, missingEvent: 0 };
    excluded.forEach(item => { excludedByReason[item.exclusionReason] += 1; });
    const firstDate = stops[0]?.events?.[0]?.dateLabel || '';
    const finalStop = stops[stops.length - 1];
    const lastDate = finalStop?.events?.[finalStop.events.length - 1]?.dateLabel || '';
    return {
        journey,
        id: journey.id,
        kind: journey.kind,
        subject: placeJourneySubject(journey, projectId),
        stops,
        excluded,
        excludedByReason,
        excludedCount: excluded.length,
        distinctPlaceCount: distinctPositions.size,
        available: stops.length >= 2 && distinctPositions.size >= 2,
        dateSpan: firstDate && lastDate && firstDate !== lastDate
            ? `${firstDate} - ${lastDate}`
            : firstDate || lastDate || ''
    };
}

// Derives every journey of a setup once per records revision and setup.
function derivePlaceJourneys(journeys, rules, projectId = currentProjectId())
{
    const normalizedRules = normalizePlaceJourneyStopRules(rules);
    const key = JSON.stringify([journeys.map(journey => [journey.id, journey.kind, journey.personIds]), normalizedRules]);
    const derived = acquireProjectReadModel(projectId).read('places:journeys', ['people', 'families', 'events', 'places'],
        () => new Map(journeys.map(journey => [journey.id, derivePlaceJourney(journey, normalizedRules, projectId)])),
        [key, state.language, sampleData.events]);
    // Colour and visibility are not derivation inputs; read them from the current journey.
    return journeys.map(journey => ({ ...(derived.get(journey.id) || derivePlaceJourney(journey, normalizedRules, projectId)), journey }));
}

function derivePlaceJourneySegments(derived)
{
    const segments = [];
    for (let index = 1; index < (derived?.stops || []).length; index++)
    {
        const from = derived.stops[index - 1];
        const to = derived.stops[index];
        segments.push({ from, to, gap: to.breakBefore });
    }
    return segments;
}

// ---- Colours shared by journey lines and place markers ----

const placeJourneyToneCache = new Map();

function placeJourneyPalette(projectId = currentProjectId())
{
    if (typeof treeColorSettings !== 'function' || typeof treeProjectViewState !== 'function')
        return normalizeTreePalette();
    return treeColorSettings(projectId, treeProjectViewState(projectId)).palette;
}

// Line, badge and pin colours for a palette slot in one theme. The palette's
// dark tones are made for card fills and vanish on a dark basemap, so on the
// map both themes start from the slot's light tone: as is on the dark map, and
// as its deeper outline tone on the light map. The slot keeps one hue in both.
function placeJourneyTones(slot, theme, palette = placeJourneyPalette())
{
    const base = palette?.light?.[slot] || TREE_PALETTE_DEFAULTS.light[slot] || TREE_PALETTE_DEFAULTS.light.neutral;
    const key = theme + base;
    if (!placeJourneyToneCache.has(key))
    {
        const line = theme === 'dark' ? base : treePaletteTones(base, 'light', slot).outline;
        placeJourneyToneCache.set(key, { base, line, ink: treePaletteLabelInk(line) });
    }
    return placeJourneyToneCache.get(key);
}

// The casing under journey lines and arrows: the opposite of the line's lightness.
function placeJourneyCasing(theme)
{
    return theme === 'dark' ? '#0b1014' : '#ffffff';
}

function placeJourneyCurrentTheme()
{
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

// Inline custom properties for both themes, so a theme switch needs no re-render.
function placeJourneyColorStyle(slot, prefix = 'journey', palette = placeJourneyPalette())
{
    return ['light', 'dark'].map(theme =>
    {
        const tones = placeJourneyTones(slot, theme, palette);
        return `--${prefix}-line-${theme}:${tones.line};--${prefix}-ink-${theme}:${tones.ink}`;
    }).join(';');
}

// Automatic marker colours for the visible places. A stored place colour always wins.
function placeMarkerColorAssignments(places, mode = state.placesMarkerColorBy, projectId = currentProjectId())
{
    const assignments = new Map();
    const legend = [];
    if (mode === 'eventType')
    {
        const index = placeAssociationIndex(projectId);
        const used = new Set();
        for (const place of places)
        {
            const counts = new Map();
            for (const event of index.eventsByPlaceId.get(place.id) || [])
            {
                const type = PLACE_EVENT_TYPES.includes(event.type) ? event.type : 'other';
                counts.set(type, (counts.get(type) || 0) + 1);
            }
            if (!counts.size) continue;
            const order = [...PLACE_EVENT_TYPES, 'other'];
            const top = [...counts].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))[0][0];
            const slot = top === 'other' ? 'neutral' : String(PLACE_EVENT_TYPES.indexOf(top) + 1);
            assignments.set(place.id, { slot, types: [...counts.keys()] });
            used.add(top);
        }
        [...PLACE_EVENT_TYPES, 'other'].filter(type => used.has(type)).forEach(type => legend.push({
            slot: type === 'other' ? 'neutral' : String(PLACE_EVENT_TYPES.indexOf(type) + 1),
            label: placeEventTypeLabel(type === 'other' ? '' : type)
        }));
    }
    else if (mode === 'country')
    {
        const countries = [...new Set(places.map(placeCountryId))].filter(id => id !== 'unknown')
            .sort((a, b) => placeCountryLabel(a).localeCompare(placeCountryLabel(b)));
        const slots = new Map(countries.map((id, index) => [id, PLACE_JOURNEY_COLOR_SLOTS[index % PLACE_JOURNEY_COLOR_SLOTS.length]]));
        for (const place of places)
        {
            const id = placeCountryId(place);
            assignments.set(place.id, { slot: slots.get(id) || 'neutral', country: id });
        }
        countries.forEach(id => legend.push({ slot: slots.get(id), label: placeCountryLabel(id) }));
        if (places.some(place => placeCountryId(place) === 'unknown'))
            legend.push({ slot: 'neutral', label: placeCountryLabel('unknown') });
    }
    return { assignments, legend };
}

// ---- Saved setups ----

function placeJourneySetupSnapshot(view)
{
    return {
        journeys: view.journeys.map(clonePlaceJourney),
        stopRules: normalizePlaceJourneyStopRules(view.stopRules)
    };
}

function savePlaceJourneySetup(view, name, { setupId = '' } = {}, projectId = currentProjectId())
{
    const trimmed = String(name || '').trim().replace(/\s+/g, ' ');
    if (!trimmed || !view.journeys.length) return null;
    const now = new Date().toISOString();
    if (!Array.isArray(sampleData.placeSavedJourneys)) sampleData.placeSavedJourneys = [];
    let setup = setupId ? placeSavedJourneySetup(setupId, projectId) : null;
    if (!setup)
    {
        setup = { id: `journey-setup-${Date.now().toString(36)}-${++placeJourneyIdCounter}`, projectId, name: trimmed,
            journeys: [], stopRules: emptyPlaceJourneyStopRules(), createdAt: now, updatedAt: now };
        sampleData.placeSavedJourneys.push(setup);
    }
    Object.assign(setup, { name: trimmed, ...placeJourneySetupSnapshot(view), updatedAt: now });
    // Saved setups feed no derived reader; mark the session edited without evicting caches.
    finishPrototypeSessionEdit(() => {}, []);
    return setup;
}

function deletePlaceJourneySetup(setupId, projectId = currentProjectId())
{
    const before = (sampleData.placeSavedJourneys || []).length;
    sampleData.placeSavedJourneys = (sampleData.placeSavedJourneys || []).filter(setup =>
        !(setup.id === setupId && setup.projectId === projectId));
    if (sampleData.placeSavedJourneys.length === before) return false;
    finishPrototypeSessionEdit(() => {}, []);
    return true;
}

// Loading leaves out people who no longer exist and reports how many.
function loadPlaceJourneySetup(view, setupId, projectId = currentProjectId())
{
    const setup = placeSavedJourneySetup(setupId, projectId);
    if (!setup) return null;
    const journeys = setup.journeys.map(clonePlaceJourney);
    const valid = journeys.filter(journey => placeJourneyPeopleValid(journey, projectId));
    view.setupId = setup.id;
    view.journeys = valid;
    view.stopRules = normalizePlaceJourneyStopRules(setup.stopRules);
    view.expandedId = '';
    return { setup, missing: journeys.length - valid.length };
}

