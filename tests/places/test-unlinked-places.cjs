const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sampleData = { places: [], placeIssues: [] };
const forgottenBoards = [];
const state = { albumsFilters: {}, placesFilters: {} };
const ctx = vm.createContext({
    createRuntimeId: (() => { let n = 0; return prefix => prefix + '-test-' + ++n; })(),
    sampleData, state, currentProjectId: () => 'p1',
    projectPlaces: (projectId = 'p1') => sampleData.places.filter(p => p.projectId === projectId),
    cleanEditFieldValue: value => String(value ?? '').trim(),
    PLACE_EDITOR_CLOSE_COORDINATE_KM: 0.5,
    rebuildSampleEventsAndPruneSourceLinks: () => [],
    invalidateProjectReadModel() {},
    updatePrototypeSessionUnloadGuard() {},
    placesMapRuntime: {}, structuredClone, console, i18nT: key => key,
    geneoForgetBoardHistory: boards => forgottenBoards.push(...boards)
});
for (const file of ['place-record-helpers.js', 'filters.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/places', file), 'utf8'), ctx, { filename: file });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/core/bootstrap.js'), 'utf8')
    .split('function prototypeSessionBeforeUnload')[0], ctx);
const run = code => vm.runInContext(code, ctx);
// The fixtures link to records the suite does not create, so typed-link cleanup is off here.
run('pruneDanglingProjectLinks = () => false');
const place = { id: 'p', projectId: 'p1', name: 'Town', alternativeNames: [], coordinates: null };
const other = { id: 'other', projectId: 'p1', name: 'Town', alternativeNames: [], coordinates: null };
const foreign = { id: 'p', projectId: 'p2', name: 'Other town', alternativeNames: [], coordinates: null };
const base = { id: 'r', projectId: 'p1' };
const fixtures = [
    ['people', { birth: { placeId: 'p' } }],
    ['people', { events: [{ gedcomTag: 'BURI', placeId: 'p' }] }],
    ['people', { events: [{ date: { placeId: 'p' } }] }],
    ['people', { attributes: [{ fromDate: { placeId: 'p' } }] }],
    ['people', { attributes: [{ toDate: { placeId: 'p' } }] }],
    ['families', { events: [{ placeId: 'p' }] }],
    ['families', { attributes: [{ date: { placeId: 'p' } }] }],
    ['media', { placeId: 'p' }],
    ['media', { date: { placeId: 'p' } }],
    ['archiveFiles', { documentPlaceId: 'p', linkedPlaceIds: [] }],
    ['archiveFiles', { linkedPlaceIds: ['p'] }],
    ['archiveFiles', { documentDate: { placeId: 'p' } }],
    ['notes', { linkedPlaceIds: ['p'] }],
    ['sources', { placeId: 'p' }],
    ['sources', { accessedDate: { placeId: 'p' } }],
    ['sourceLinks', { sourceId: 's', targetType: 'place', targetId: 'p' }],
    ['links', { fromType: 'place', fromId: 'p', toType: 'note', toId: 'n', label: '' }],
    ['links', { fromType: 'note', fromId: 'n', toType: 'place', toId: 'p', label: '' }],
    ['boards', { diagram: { people: [{ birth: { placeId: 'p' } }] } }],
    ['boards', { diagram: { families: [{ events: [{ date: { placeId: 'p' } }] }] } }],
    ['boards', { diagram: { nodes: [{ type: 'place', placeRef: { scope: 'project', id: 'p', name: 'Town', alternativeNames: [], coordinates: null, approximateRadiusMeters: null } }] } }]
];
const collections = [...new Set(fixtures.map(([key]) => key))];
function reset()
{
    for (const key of collections) sampleData[key] = [];
    sampleData.places = [structuredClone(place), structuredClone(other), structuredClone(foreign)];
    sampleData.placeIssues = [];
    sampleData.events = [{ projectId: 'p1', placeId: 'p' }];
}
for (const [key, data] of fixtures)
{
    reset();
    sampleData[key] = [{ ...base, ...structuredClone(data) }, { ...base, projectId: 'p2', ...structuredClone(data) }];
    const before = JSON.stringify(sampleData[key][1]);
    assert.equal(run("placeLiveReferenceCount(getPlace('p'))"), 1, key);
    assert.equal(run("getPlaceReviewIssues(getPlace('p')).some(i => i.type === 'unlinked')"), false, key);
    assert.equal(run("deleteSavedPlace('p', { unlinkedOnly: true })"), false, key);
    assert.equal(run("mergeSavedPlaces('other', 'p')"), true, key);
    assert.equal(run("projectPlaceReferenceOwners('p1').has('p')"), false, key);
    assert.equal(run("placeLiveReferenceCount(getPlace('other'))"), 1, key);
    assert.equal(JSON.stringify(sampleData[key][1]), before, key);
    assert.equal(run("deleteSavedPlace('other')"), true, key);
    assert.equal(run("projectPlaceReferenceOwners('p1').has('other')"), false, key);
    assert.equal(JSON.stringify(sampleData[key].find(r => r.projectId === 'p2')), before, key);
}
reset();
sampleData.boards = [{ ...base, diagram: { nodes: [{ type: 'place', placeRef: { scope: 'board', name: 'p' } }] } }];
sampleData.people = [{ ...base, deleted: true, birth: { placeId: 'p' } }];
sampleData.notes = [{ ...base, body: 'p', linkedPlaceIds: [] }];
assert.equal(run("placeLiveReferenceCount(getPlace('p'))"), 0);
const activeTypes = () => run("getActivePlaceReviewIssues(getPlace('p')).map(i => i.type).join(',')");
assert.equal(run("getPlaceReviewIssues(getPlace('p')).map(i => i.type).join(',')"), 'missing_coordinates,unlinked');
assert.equal(run("placeReviewPlaceCount('p1')"), 2);
// Keep and dismiss each hide only their own issue.
assert.equal(run("dismissPlaceReviewIssue('p', 'unlinked')"), true);
assert.equal(activeTypes(), 'missing_coordinates');
assert.equal(run("dismissPlaceReviewIssue('p', 'missing_coordinates')"), true);
assert.equal(activeTypes(), '');
assert.equal(run("restorePlaceReviewIssue('p', 'missing_coordinates')"), true);
assert.equal(activeTypes(), 'missing_coordinates');
// A link expires only the Keep decision and resolves only unlinked.
sampleData.sources = [{ ...base, placeId: 'p' }];
run('invalidateLinkedPlaceDismissals()');
assert.equal(sampleData.placeIssues.length, 0);
assert.equal(activeTypes(), 'missing_coordinates');
sampleData.sources = [];
assert.equal(activeTypes(), 'missing_coordinates,unlinked');
// Valid coordinates resolve only missing coordinates; invalid ones stay classified as invalid.
run("getPlace('p').coordinates = { lat: 50, lng: 30 }");
assert.equal(activeTypes(), 'unlinked');
run("getPlace('p').coordinates = { lat: 120, lng: 30 }");
assert.equal(activeTypes(), 'invalid_coordinates,unlinked');
run("getPlace('p').coordinates = null");
assert.equal(run("dismissPlaceReviewIssue('p', 'unlinked')"), true);
assert.equal(run("restorePlaceReviewIssue('p', 'unlinked')"), true);
assert.equal(run("deleteSavedPlace('p', { unlinkedOnly: true })"), true);
assert.equal(sampleData.people[0].birth.placeId, null);
assert.equal(sampleData.places.some(p => p.projectId === 'p2' && p.id === 'p'), true);
reset();
sampleData.archiveFiles = [{ ...base, documentPlaceId: 'p', linkedPlaceIds: ['other'] }];
sampleData.sourceLinks = [{ ...base, sourceId: 's', targetType: 'place', targetId: 'p' },
    { ...base, id: 'keep-link', sourceId: 's', targetType: 'place', targetId: 'other' }];
sampleData.links = [{ ...base, fromType: 'place', fromId: 'p', toType: 'note', toId: 'n', label: '' },
    { ...base, id: 'keep-typed', fromType: 'place', fromId: 'other', toType: 'note', toId: 'n', label: '' }];
assert.equal(run("mergeSavedPlaces('other', 'p')"), true);
assert.equal(sampleData.archiveFiles[0].documentPlaceId, 'other');
assert.equal(sampleData.archiveFiles[0].linkedPlaceIds.length, 0);
assert.equal(sampleData.sourceLinks.length, 1);
assert.equal(sampleData.sourceLinks[0].id, 'keep-link');
assert.equal(sampleData.links.length, 1);
assert.equal(sampleData.links[0].id, 'keep-typed');
// An empty kept value fills from the other Place unless it is cleared; copying an empty value clears (#1041).
const mergeResult = (keep, removed, fieldChoices) => JSON.parse(JSON.stringify(ctx.placeMergeFieldResult(
    { ...place, ...keep }, { ...other, ...removed }, { locationChoice: 'keep', fieldChoices })));
const point = { lat: 50, lng: 30 };
const marker = { color: '3', icon: 'home' };
assert.deepEqual(mergeResult({}, { coordinates: point, marker }, {}).coordinates, point);
assert.deepEqual(mergeResult({}, { coordinates: point, marker }, {}).marker, marker);
const cleared = mergeResult({}, { coordinates: point, marker }, { coordinates: 'clear', marker: 'clear' });
assert.equal(cleared.coordinates, null);
assert.equal(Object.hasOwn(cleared, 'marker'), false);
assert.equal(mergeResult({ coordinates: point }, {}, { coordinates: 'remove' }).coordinates, null);
assert.equal(ctx.placeMergeFieldResult({ ...place }, { ...other }, { fieldChoices: { name: 'clear' } }), null);
// A radius needs a center, whichever Place each one comes from.
assert.equal(ctx.placeMergeFieldResult({ ...place, coordinates: point, approximateRadiusMeters: 100 }, { ...other },
    { locationChoice: 'keep', fieldChoices: { coordinates: 'remove' } }), null);
// Deleting a Place keeps its name wherever the record can hold place text.
reset();
sampleData.people = [{ ...base, birth: { placeId: 'p' }, death: { placeId: 'p', placeText: 'Typed town' },
    events: [{ gedcomTag: 'BURI', placeId: 'p' }], attributes: [{ fromDate: { placeId: 'p' } }] }];
sampleData.families = [{ ...base, events: [{ placeId: 'p' }] }];
sampleData.media = [{ ...base, placeId: 'p', date: { placeId: 'p' } }];
sampleData.archiveFiles = [{ ...base, documentPlaceId: 'p', linkedPlaceIds: ['p'], documentDate: { placeId: 'p' } }];
sampleData.sources = [{ ...base, placeId: 'p', accessedDate: { placeId: 'p' } }];
sampleData.notes = [{ ...base, linkedPlaceIds: ['p'] }];
assert.equal(run("deleteSavedPlace('p')"), true);
const [person] = sampleData.people;
for (const kept of [person.birth, person.events[0], person.attributes[0].fromDate, sampleData.families[0].events[0],
    sampleData.media[0], sampleData.media[0].date, sampleData.archiveFiles[0].documentDate, sampleData.sources[0].accessedDate])
    assert.deepEqual([kept.placeId, kept.placeText], [null, 'Town']);
assert.deepEqual([person.death.placeId, person.death.placeText], [null, 'Typed town']);
assert.equal(sampleData.archiveFiles[0].documentPlaceId, null);
assert.equal(sampleData.archiveFiles[0].linkedPlaceIds.length, 0);
assert.equal(sampleData.notes[0].linkedPlaceIds.length, 0);
assert.equal(sampleData.sources[0].placeId, null);
assert.equal(Object.hasOwn(sampleData.sources[0], 'placeText'), false);
// Deleting a Place the board used clears that board's Undo, which could bring the link back.
reset();
forgottenBoards.length = 0;
sampleData.boards = [{ ...base, diagram: { nodes: [{ type: 'place', placeRef: { scope: 'project', id: 'p', name: 'Town' } }] } }];
assert.equal(run("deleteSavedPlace('p')"), true);
assert.deepEqual(forgottenBoards, [sampleData.boards[0]]);
console.log('Unlinked Places: 21 sole-reference cases, merge/delete, cross-project isolation, deduplication, kept place names on delete and independent missing-coordinate and unlinked review lifecycle passed.');
