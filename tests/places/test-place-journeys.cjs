'use strict';

// Places journeys: stop derivation, honest gaps and exclusions, Generations,
// stop rules, groups, colour slots, saved setups and marker colours.
// Record validation lives in tests/projects/check-project-data-contract.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '../../src');
const project = { id: 'qa' };
const person = (id, first, last, extra = {}) => ({ id, projectId: 'qa', names: { first, last }, ...extra });
const people = [
    person('child', 'Ada', 'Ross', { birth: { date: '1950' } }),
    person('mother', 'Bea', 'Ross', { birth: { date: '1920' } }),
    person('grandma', 'Cleo', 'Ross', { birth: { date: '1890' } }),
    person('partner', 'Dan', 'Hale'),
    person('gone', 'Eve', 'Ross', { deleted: true })
];
const place = (id, lat, lng) => ({ id, projectId: 'qa', name: id, coordinates: lat === null ? null : { lat, lng } });
const event = (id, personId, type, year, placeId) => ({ id, projectId: 'qa', personIds: [personId], type, date: year, placeId,
    editTarget: { kind: type, personId } });
const sampleData = {
    people,
    places: [place('york', 53.96, -1.08), place('leeds', 53.8, -1.55), place('hull', 53.74, -0.33),
        place('unmapped', null, null)],
    events: [
        event('e1', 'child', 'birth', '1950', 'york'),
        event('e2', 'child', 'education', '', 'leeds'),
        event('e3', 'child', 'occupation', '1972', 'unmapped'),
        event('e4', 'child', 'marriage', '1975', 'hull'),
        event('e5', 'child', 'residence', '1980', 'hull'),
        event('e6', 'child', 'death', '2010', 'york'),
        event('m1', 'mother', 'baptism', '1920', 'leeds'),
        event('g1', 'grandma', 'birth', '1890', 'hull')
    ],
    placeSavedJourneys: []
};
const parents = { child: ['mother'], mother: ['grandma'] };
const state = { language: 'en', placesFilters: {}, placesJourneyViews: {}, placesMarkerColorBy: 'none' };
let edits = 0;
const context = vm.createContext({
    sampleData, state, console, structuredClone,
    validProjectById: id => id === project.id ? project : null,
    currentProjectId: () => project.id,
    getPeople: id => people.filter(item => item.projectId === id),
    getPerson: id => people.find(item => item.id === id) || null,
    getParents: id => (parents[id] || []).map(parentId => ({ ...people.find(item => item.id === parentId), parentRole: 'mother' })),
    getChildren: id => Object.entries(parents).filter(([, ids]) => ids.includes(id))
        .map(([childId]) => people.find(item => item.id === childId)),
    getPartnerRelationships: id => id === 'child' ? [{ partners: ['child', 'partner'] }] : [],
    getRelationshipPartnerId: (relation, id) => relation.partners.find(other => other !== id),
    peopleDisplayPersonName: item => `${item.names.first} ${item.names.last}`,
    localizedBuiltInSampleField: () => '',
    finishPrototypeSessionEdit: (mutate, domains) => { mutate(); edits++; assert.equal(domains.length, 0); },
    i18nT: (key, options) => options?.count !== undefined ? `${key}:${options.count}` : key,
    i18nLanguage: () => 'en', i18nLocale: () => 'en', i18nIsFallbackLanguage: () => false, GENEO_I18N_LANGUAGES: ['en'],
    cleanEditFieldValue: value => String(value ?? '').trim(),
    window: { addEventListener() {} },
    document: { documentElement: { dataset: {} } }
});
for (const file of ['core/project-read-model.js', 'shared/project-read-providers.js', 'shared/genealogy-dates.js',
    'modules/places/place-record-helpers.js', 'modules/places/filters.js', 'modules/places/journeys.js'])
    vm.runInContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
context.setProjectReadModelActive(project.id);
const run = code => vm.runInContext(code, context);
// Values from the vm realm compare by content.
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual ?? null)), expected, message);

// Life journey: date order, consecutive same-place events merge, gaps are honest.
const journeys = [];
same({ ...context.addPlaceLifeJourneys(journeys, ['child']) }, { added: 1, skipped: 0, limited: 0, hidden: 0 });
const life = journeys[0];
let derived = context.derivePlaceJourney(life, context.emptyPlaceJourneyStopRules(), project.id);
same(derived.stops.map(stop => stop.placeId), ['york', 'hull', 'york'], 'stops follow dates and merge consecutive places');
assert.equal(derived.stops[1].events.length, 2, 'marriage and residence share one Hull stop');
assert.equal(derived.stops[1].breakBefore, true, 'an unmapped dated event between stops becomes a gap');
assert.equal(derived.stops[2].breakBefore, false);
same({ ...derived.excludedByReason }, { missingDate: 1, missingYear: 0, missingPlace: 0, missingCoordinates: 1, missingEvent: 0 });
assert.equal(derived.available, true);
same(Array.from(context.derivePlaceJourneySegments(derived), segment => segment.gap), [true, false]);

// Stop rules: key life events and a year range.
const keyRules = context.normalizePlaceJourneyStopRules({ eventTypes: [...run('PLACE_JOURNEY_KEY_EVENT_TYPES')] });
assert.equal(context.placeJourneyStopRulesAreKeyEvents(keyRules), true);
derived = context.derivePlaceJourney(life, keyRules, project.id);
same(derived.stops.map(stop => stop.placeId), ['york', 'hull', 'york'], 'residence is not a key event');
assert.equal(derived.stops[1].events.length, 1);
assert.equal(derived.stops[1].breakBefore, false, 'events left out by the rules leave no gap');
const swapped = context.normalizePlaceJourneyStopRules({ eventTypes: [], yearFrom: '1990', yearTo: '1960' });
same([swapped.yearFrom, swapped.yearTo], ['1960', '1990'], 'a reversed year range is swapped');
derived = context.derivePlaceJourney(life, swapped, project.id);
same(derived.stops.map(stop => stop.placeId), ['hull']);
assert.equal(derived.available, false, 'one stop is not a journey');

// Generations: oldest first, birth else baptism, a missing generation is reported.
const generations = context.addPlaceGenerationsJourney(journeys, ['child', 'mother', 'grandma']);
assert.ok(generations);
assert.equal(context.addPlaceGenerationsJourney(journeys, ['child', 'mother', 'grandma']), null, 'the same line is not added twice');
derived = context.derivePlaceJourney(generations, context.emptyPlaceJourneyStopRules(), project.id);
same(derived.stops.map(stop => stop.placeId), ['hull', 'leeds', 'york']);
assert.equal(derived.stops[1].events[0].event.type, 'baptism', 'baptism stands in for a missing birth');
assert.equal(derived.subject, 'Cleo Ross → Ada Ross');
sampleData.events = sampleData.events.filter(item => item.id !== 'm1');
context.invalidateProjectReadModel(project.id, ['events']);
derived = context.derivePlaceJourney(generations, context.emptyPlaceJourneyStopRules(), project.id);
same(derived.stops.map(stop => stop.placeId), ['hull', 'york']);
assert.equal(derived.excludedByReason.missingEvent, 1);
assert.equal(derived.stops[1].breakBefore, true, 'a missing generation is drawn as a gap');

// Derivation is cached per revision; colour and visibility are not inputs.
const first = context.derivePlaceJourneys(journeys, {}, project.id);
journeys[0].visible = false;
const second = context.derivePlaceJourneys(journeys, {}, project.id);
assert.equal(second[0].stops, first[0].stops, 'visibility does not re-derive');
assert.equal(second[0].journey.visible, false, 'the current journey is returned');

// Colour slots spread across journeys; groups never add duplicates or deleted people.
assert.notEqual(journeys[0].colorSlot, journeys[1].colorSlot);
same(Array.from(context.placeJourneyGroupPeople('surname', 'Ross', project.id)), ['grandma', 'mother', 'child'],
    'surname groups are oldest first and skip deleted people');
same(Array.from(context.placeJourneyGroupPeople('ancestors', 'child', project.id)), ['child', 'mother', 'grandma']);
same(Array.from(context.placeJourneyGroupPeople('family', 'child', project.id)), ['child', 'mother', 'partner']);
const result = context.addPlaceLifeJourneys(journeys, context.placeJourneyGroupPeople('surname', 'Ross', project.id));
same({ ...result }, { added: 2, skipped: 1, limited: 0, hidden: 0 });
const many = [];
const crowd = Array.from({ length: 60 }, (_, index) => `p${index}`);
const capped = context.addPlaceLifeJourneys(many, crowd);
assert.equal(capped.added, run('PLACE_JOURNEY_GROUP_LIMIT'));
assert.equal(capped.limited, 10);
assert.equal(many.filter(item => item.visible).length, run('PLACE_JOURNEY_VISIBLE_LIMIT'), 'only the first lines start visible');

// Saved setups: create, update, load without deleted people, delete.
const view = context.placesJourneyView(project.id);
view.journeys = journeys.map(context.clonePlaceJourney);
view.stopRules = keyRules;
assert.equal(context.savePlaceJourneySetup(view, '   ', {}, project.id), null, 'a name is required');
const setup = context.savePlaceJourneySetup(view, ' Ross  family ', {}, project.id);
assert.equal(setup.name, 'Ross family');
assert.equal(sampleData.placeSavedJourneys.length, 1);
assert.equal(context.savePlaceJourneySetup(view, 'Renamed', { setupId: setup.id }, project.id), setup, 'saving changes updates in place');
assert.equal(sampleData.placeSavedJourneys.length, 1);
setup.journeys.push({ id: 'ghost', kind: 'life', personIds: ['gone'], colorSlot: '3', visible: true });
const loaded = context.loadPlaceJourneySetup(view, setup.id, project.id);
assert.equal(loaded.missing, 1, 'journeys of deleted people are left out on load');
assert.equal(view.journeys.some(item => item.id === 'ghost'), false);
assert.equal(context.deletePlaceJourneySetup(setup.id, project.id), true);
assert.equal(sampleData.placeSavedJourneys.length, 0);
assert.equal(edits, 3, 'save, update and delete mark the session edited without evicting caches');

// Working views prune people that no longer exist.
view.journeys.push({ id: 'ghost', kind: 'life', personIds: ['gone'], colorSlot: '3', visible: true });
assert.equal(context.placesJourneyView(project.id).journeys.some(item => item.id === 'ghost'), false);

// Marker styles and Colour by.
assert.equal(context.normalizePlaceMarker({ color: '', icon: '' }), null);
same({ ...context.normalizePlaceMarker({ color: '4', icon: 'church' }) }, { color: '4', icon: 'church' });
same({ ...context.normalizePlaceMarker({ color: '99', icon: 'anchor' }) || {} }, {}, 'unknown values fall back to the default pin');
const byType = context.placeMarkerColorAssignments(sampleData.places, 'eventType', project.id);
assert.ok(byType.assignments.get('york'), 'places are coloured by their main event type');
assert.ok(byType.legend.length >= 1);
assert.equal(context.placeMarkerColorAssignments(sampleData.places, 'none', project.id).assignments.size, 0);

console.log('Places journeys derivation, gaps, Generations, stop rules, groups, saved setups and marker colours passed.');
