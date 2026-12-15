'use strict';

// Places Origins: ancestor walk from recorded parentage, branches, birthplace
// choice, parent-to-child lines with honest gaps, generation cap and highlights,
// plus place marker styles and Colour by, which share the map palette.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = path.join(__dirname, '../../src');
const project = { id: 'qa' };
const person = (id, extra = {}) => ({ id, projectId: 'qa', names: { first: id, last: 'Ross' }, ...extra });
const ids = ['me', 'dad', 'mum', 'dadDad', 'dadMum', 'mumDad', 'mumMum', 'ggDad', 'ggMum', 'other', 'gone'];
const people = ids.map(id => person(id, id === 'gone' ? { deleted: true } : {}));
const place = (id, name, lat, lng) => ({ id, projectId: 'qa', name, coordinates: lat === null ? null : { lat, lng } });
const event = (id, personId, type, year, placeId) => ({ id, projectId: 'qa', personIds: [personId], type, date: year, placeId });
const sampleData = {
    people,
    places: [
        place('york', 'York, England', 53.96, -1.08),
        place('selby', 'Selby, England', 53.78, -1.07),
        place('leeds', 'Leeds, England', 53.8, -1.55),
        place('paris', 'Paris, France', 48.86, 2.35),
        place('nowhere', 'Nowhere', null, null)
    ],
    events: [
        event('e1', 'me', 'birth', '1990', 'york'),
        event('e2', 'dad', 'birth', '1960', 'york'),
        // Mum: birth place unmapped, baptism mapped; the mapped one wins.
        event('e3', 'mum', 'birth', '1962', 'nowhere'),
        event('e4', 'mum', 'baptism', '1962', 'leeds'),
        event('e5', 'dadDad', 'birth', '1930', 'selby'),
        // dadMum has no birth record at all: lines from her parents skip her.
        event('e7', 'mumDad', 'birth', '1931', 'paris'),
        event('e8', 'mumMum', 'birth', '1933', 'leeds'),
        event('e9', 'ggDad', 'birth', '1900', 'selby'),
        event('e10', 'ggMum', 'birth', '1902', 'paris')
    ]
};
// dadMum's parents are ggDad and ggMum; mumMum shares ggMum (pedigree collapse).
const parents = {
    me: [['mum', 'mother'], ['dad', 'father']],
    dad: [['dadDad', 'father'], ['dadMum', 'mother']],
    mum: [['mumDad', 'father'], ['mumMum', 'mother']],
    dadMum: [['ggDad', 'father'], ['ggMum', 'mother']],
    mumMum: [['ggMum', 'mother'], ['gone', 'father']]
};
const state = { language: 'en', placesFilters: {}, placesOriginsViews: {} };
const context = vm.createContext({
    sampleData, state, console, structuredClone,
    validProjectById: id => id === project.id ? project : null,
    currentProjectId: () => project.id,
    getPeople: id => people.filter(item => item.projectId === id),
    getPerson: id => people.find(item => item.id === id) || null,
    getParents: id => (parents[id] || []).map(([parentId, parentRole]) => ({ ...people.find(item => item.id === parentId), parentRole })),
    getChildren: () => [],
    getPartnerRelationships: () => [],
    getRelationshipPartnerId: () => '',
    resolveTreeFocusPersonId: () => 'me',
    peopleDisplayPersonName: item => item.id,
    localizedBuiltInSampleField: () => '',
    i18nT: (key, options) => options?.count !== undefined ? `${key}:${options.count}` : key,
    i18nLanguage: () => 'en', i18nLocale: () => 'en', i18nIsFallbackLanguage: () => false, GENEO_I18N_LANGUAGES: ['en'],
    cleanEditFieldValue: value => String(value ?? '').trim(),
    window: { addEventListener() {} },
    document: { documentElement: { dataset: {} } }
});
for (const file of ['core/project-read-model.js', 'shared/project-read-providers.js', 'shared/genealogy-dates.js',
    'modules/places/place-record-helpers.js', 'modules/places/filters.js', 'modules/places/map-colors.js', 'modules/places/origins.js'])
    vm.runInContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
context.setProjectReadModelActive(project.id);
const same = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual ?? null)), expected, message);

// Starting person: the Family Tree focus unless one is chosen here.
assert.equal(context.placesOriginsPersonId(project.id), 'me');
context.placesOriginsView(project.id).personId = 'dad';
assert.equal(context.placesOriginsPersonId(project.id), 'dad');
context.placesOriginsView(project.id).personId = 'missing';
assert.equal(context.placesOriginsPersonId(project.id), 'me', 'an unknown chosen person falls back to the tree focus');

const tree = context.derivePlacesOrigins('me', project.id);
assert.equal(context.derivePlacesOrigins('me', project.id), tree, 'the derived tree is cached');
assert.equal(tree.maxGeneration, 3);
assert.equal(tree.nodes.has('gone'), false, 'deleted people are not ancestors');

// Birthplace: a mapped baptism beats an unmapped birth; years come from the event.
assert.equal(tree.nodes.get('mum').place.id, 'leeds');
assert.equal(tree.nodes.get('mum').event.type, 'baptism');
assert.equal(tree.nodes.get('dad').year, 1960);
assert.equal(tree.nodes.get('dadMum').mapped, false);

// Branches are the four grandparents, father's side first, each with its own colour slot.
same(tree.branches.map(branch => [branch.personId, branch.slot, branch.roles.join('/')]), [
    ['dadDad', '1', 'father/father'], ['dadMum', '2', 'father/mother'],
    ['mumDad', '3', 'mother/father'], ['mumMum', '4', 'mother/mother']
]);
assert.equal(tree.nodes.get('ggDad').branch, 2, 'great-grandparents inherit their grandparent branch');

// Pedigree collapse: ggMum keeps her first position, but both child links stay.
assert.equal(tree.nodes.get('ggMum').childId, 'dadMum');
same(tree.edges.filter(edge => edge.parentId === 'ggMum').map(edge => edge.childId), ['dadMum', 'mumMum']);

// Generations: default 4 is capped by the deepest generation.
assert.equal(context.placesOriginsGenerations(tree, { generations: 0 }), 3);
assert.equal(context.placesOriginsGenerations(tree, { generations: 1 }), 1);

const line = item => `${item.from.personId}>${item.to.personId}${item.skipped ? ' skipped' : ''}`;
// Two generations: same-place links draw nothing (dad and me both York).
let layout = context.placesOriginsLayout(tree, 2);
same(layout.lines.map(line).sort(), ['dadDad>dad', 'mum>me', 'mumDad>mum'].sort());
assert.equal(layout.ancestors.length, 6);
same(layout.missing.map(node => node.personId), ['dadMum']);
same([...layout.byPlace.keys()].sort(), ['leeds', 'paris', 'selby', 'york']);
same(layout.byPlace.get('leeds').people.map(node => node.personId).sort(), ['mum', 'mumMum']);

// Three generations: lines through dadMum skip her and end at dad; ggMum also links to mumMum.
layout = context.placesOriginsLayout(tree, 3);
same(layout.lines.map(line).sort(), ['dadDad>dad', 'ggDad>dad skipped', 'ggMum>dad skipped', 'ggMum>mumMum', 'mum>me', 'mumDad>mum'].sort());
same(layout.lines.filter(item => item.from.personId === 'ggMum').map(item => item.branch), [2, 2]);

// Highlights: far spread names the farthest birthplace, then several countries.
const highlights = context.placesOriginsHighlights(tree, layout);
same(highlights.map(item => item.key), ['farthest', 'countries']);
assert.equal(highlights[0].place.id, 'paris');

// A close family reads as one area.
const near = context.placesOriginsLayout(tree, 1);
const nearHighlights = context.placesOriginsHighlights(tree, near);
assert.equal(nearHighlights[0].key, 'allNear');
assert.equal(nearHighlights[0].count, 2);
assert.ok(nearHighlights[0].km >= 1 && nearHighlights[0].km <= 50);

// Rounding for prose.
same([0, 0.2, 7.4, 14, 236].map(km => context.placesOriginsRoundKm(km)), [1, 1, 8, 10, 240]);

// A person with no recorded parents still has a tree with only themselves.
const alone = context.derivePlacesOrigins('other', project.id);
assert.equal(alone.nodes.size, 1);
assert.equal(alone.maxGeneration, 0);
assert.equal(context.placesOriginsLayout(alone, 1).lines.length, 0);

// Marker styles and Colour by.
assert.equal(context.normalizePlaceMarker({ color: '', icon: '' }), null);
same({ ...context.normalizePlaceMarker({ color: '4', icon: 'church' }) }, { color: '4', icon: 'church' });
same({ ...context.normalizePlaceMarker({ color: '99', icon: 'anchor' }) || {} }, {}, 'unknown values fall back to the default pin');
const byType = context.placeMarkerColorAssignments(sampleData.places, 'eventType', project.id);
assert.equal(byType.assignments.get('york').slot, '1', 'places are coloured by their main event type');
assert.ok(byType.legend.length >= 1);
const byCountry = context.placeMarkerColorAssignments(sampleData.places, 'country', project.id);
assert.notEqual(byCountry.assignments.get('york').slot, byCountry.assignments.get('paris').slot, 'each country has its own colour');
assert.equal(context.placeMarkerColorAssignments(sampleData.places, 'none', project.id).assignments.size, 0);

console.log('Places origins and marker colour checks passed.');
