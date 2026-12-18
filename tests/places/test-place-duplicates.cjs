const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({ assert, createRuntimeId: (() => { let n = 0; return prefix => prefix + '-test-' + ++n; })(),
    sampleData: { places: [], placeIssues: [] },
    state: { language: 'en' }, currentProjectId: () => 'p1',
    cleanEditFieldValue: value => String(value ?? '').trim(),
    PLACE_EDITOR_CLOSE_COORDINATE_KM: 0.5, markPrototypeSessionEdited: () => {}, console });
const readModel = path.join(__dirname, '../../src/core/project-read-model.js');
const project = { id: 'p1' };
context.validProjectById = id => id === project.id ? project : null;
vm.runInContext(fs.readFileSync(readModel, 'utf8'), context, { filename: readModel });
context.setProjectReadModelActive(project.id);
for (const file of ['place-record-helpers.js', 'filters.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/places', file), 'utf8'), context, { filename: file });
vm.runInContext("const place = (id, name, coordinates = null, extra = {}) =>\n    ({ id, projectId: 'p1', name, coordinates, alternativeNames: [], ...extra });\nconst point = { lat: 49.99, lng: 36.23 };\nconst nearby = { lat: 49.991, lng: 36.231 };\nconst far = { lat: 52.5, lng: 13.4 };\nconst cases = [\n    ['Kharkiv, Ukraine', 'Харьков, Украина', point, nearby, true],\n    ['Kharkiv, Ukraine', 'Харків, Україна', null, null, true],\n    ['Харьков, Украина', 'Харків, Україна', null, null, true],\n    ['Kharkiv', 'Харьков', point, nearby, true],\n    ['Kharkiv', 'Харьков', null, null, false],\n    ['Lviv, Ukraine', 'Львів, Україна', null, null, true],\n    ['Minsk, Belarus', 'Минск, Беларусь', point, nearby, true],\n    ['Kyiv, Ukraine', 'Київ, Україна', point, nearby, true],\n    ['Café, France', 'Cafe\\u0301, France', null, null, true],\n    ['Springfield, Illinois, USA', 'Springfield, Missouri, USA', null, null, false],\n    ['Town, France', 'Town, Germany', point, nearby, false],\n    ['Town', 'Town', point, far, false],\n    ['Town', 'Town', null, null, true],\n    ['Димитровград', 'Димитровград, Россия', null, point, true],\n    ['Kharkiv, Ukraine', 'Харьков, Украина', point, far, false],\n    ['Paris, France', 'Berlin, Germany', point, nearby, false],\n    ['Paris', 'London', point, nearby, false],\n    ['Munich', 'München', null, null, false],\n    ['Springfield, USA', 'Springfeld, USA', null, null, true],\n    ['Springfield', 'Springfeld', null, null, false],\n    ['Kharkiv, Ukraine', 'Харьков, Россия', null, null, false]\n];\nfor (const [a, b, ac, bc, expected] of cases)\n{\n    const left = place('a', a, ac);\n    const right = place('b', b, bc);\n    assert.equal(Boolean(matchDuplicatePlaces(left, right)), expected, a + ' / ' + b);\n    assert.equal(Boolean(matchDuplicatePlaces(right, left)), expected, 'reverse: ' + a + ' / ' + b);\n}\nconst left = place('a', 'Munich', null, { alternativeNames: ['München'] });\nconst right = place('b', 'München');\nassert.equal(matchDuplicatePlaces(left, right).alias, true);\nassert.equal(matchDuplicatePlaces(left, { ...right, projectId: 'p2' }), null);\nassert.equal(matchDuplicatePlaces(left, { ...right, id: 'a' }), null);\nassert.equal(matchDuplicatePlaces(place('a', 'Kharkiv', point, { approximateRadiusMeters: 100000 }),\n    place('b', 'Харьков', nearby, { approximateRadiusMeters: 100000 })), null);\nconst a = place('a', 'Kharkiv, Ukraine', point);\nconst b = place('b', 'Харьков, Украина', nearby);\nsampleData.places = [a, b, place('c', 'Kharkiv, Ukraine', point, { projectId: 'p2' })];\nconst before = JSON.stringify(sampleData.places);\nconst pairs = getPlaceDuplicatePairs();\nassert.equal(getPlaceDuplicatePairs(), pairs);\ninvalidateProjectReadModel('p1', ['notes']);\nassert.equal(getPlaceDuplicatePairs(), pairs);\nassert.equal(pairs.length, 1);\nassert.equal(pairs[0].reasons.includes('transliterated'), true);\nassert.equal(JSON.stringify(sampleData.places), before);\nassert.equal(dismissPlaceDuplicatePair(pairs[0]), true);\nassert.equal(Boolean(placeDuplicateDismissal(pairs[0])), true);\na.name = ' KHARKIV , UKRAINE ';\nstate.language = 'ru';\nassert.equal(Boolean(placeDuplicateDismissal(pairs[0])), true);\na.coordinates = { ...point, lat: 49.992 };\ninvalidateProjectReadModel('p1', ['places']);\nassert.notEqual(getPlaceDuplicatePairs(), pairs);\nassert.deepEqual(getPlaceDuplicatePairs(), getPlaceDuplicatePairsWithDiagnosticsBody());\nassert.equal(placeDuplicateDismissal(pairs[0]), null);\nassert.equal(restorePlaceDuplicatePair(pairs[0].key), true);\nconst old = JSON.stringify(['café, france', ['cafe'], null, null, null]);\nassert.equal(placeDuplicateFingerprintMatches(old, place('d', 'Cafe\\u0301, France', null, { alternativeNames: ['Cafe'] })), true);\nassert.equal(placeDuplicateFingerprintMatches(old, place('d', 'Other, France')), false);\nassert.equal(placeDuplicateFingerprintMatches('invalid', a), false);\nconsole.log('Place duplicates: ' + cases.length + ' symmetric cases, aliases, project isolation, radius, decisions and legacy fingerprints passed.');\n", context);
vm.runInContext(`
const searchNames = ['Дом', 'Дом - 1', 'Дом - 2', 'Дом - 3', 'Rostov-on-Don'];
for (const query of ['Дом - 3', 'дом 3', 'дом-3', 'ДОМ 3', 'дом  –  3', 'дом\\u2014 3', 'дом \\u2212 3', 'ом -', 'rostov on', 'on-don'])
    assert.equal(placeSearchMatches(searchNames, query), true, query);
for (const query of ['дом 4', '3 дом', '', '  ', '-', ' – ', 'дом3'])
    assert.equal(placeSearchMatches(searchNames, query), false, JSON.stringify(query));
assert.equal(placeSearchMatches(['Дом - 1 корпус', 'Дом'], 'корпус дом'), false);
assert.equal(placeSearchKey(' Дом -\\u00a0 3 '), 'дом 3');
console.log('Place search: case, whitespace and dash separators, name boundaries and separator-only queries passed.');
`, context);

// A duplicate warning's Open review selects that place's highest-ranked active
// pair still visible in the review list, in either pair orientation, and never
// falls back to a pair or row of another place.
const directory = fs.readFileSync(path.join(__dirname, '../../src/modules/places/directory.js'), 'utf8');
const reviewEntryStart = directory.indexOf('function openPlacesNeedsReviewWithDiagnosticsBody(');
const reviewEntryEnd = directory.indexOf('// Application Back/Forward context for Places.');
assert.ok(reviewEntryStart >= 0 && reviewEntryEnd > reviewEntryStart);
Object.assign(context, { defaultPlaceFilters: {}, renderPlaces: () => { context.renders += 1; }, renders: 0 });
vm.runInContext(directory.slice(reviewEntryStart, reviewEntryEnd), context, { filename: 'directory.js' });
vm.runInContext(`
state.language = 'en';
sampleData.places = ['a', 'b', 'c', 'd'].map(id => place(id, id === 'd' ? 'Elsewhere' : 'Town'));
invalidateProjectReadModel('p1', ['places']);
const ranked = getPlaceDuplicatePairs();
assert.deepEqual(ranked.map(pair => pair.key), ['a|b', 'a|c', 'b|c'].map(key => placeDuplicatePairKey(...key.split('|'))));
const groups = keys => [{ key: 'missing_coordinates', items: [] },
    { key: 'possible_duplicates', items: ranked.filter(pair => keys.includes(pair.key)).map(pair => ({ pair })) }];
const all = ranked.map(pair => pair.key);
assert.equal(placeReviewFocusPairKey('b', groups(all)), ranked[0].key, 'right side of the top pair');
assert.equal(placeReviewFocusPairKey('b', groups([ranked[2].key, ranked[1].key])), ranked[2].key, 'left side once the top pair is hidden');
assert.equal(placeReviewFocusPairKey('c', groups(all)), ranked[1].key);
assert.equal(placeReviewFocusPairKey('b', groups([ranked[1].key])), '', 'no unrelated pair');
assert.equal(placeReviewFocusPairKey('d', groups(all)), '');

Object.assign(state, { placesView: 'all', selectedPlaceReviewPairKey: 'stale', placesReviewExpandedGroups: {} });
openPlacesNeedsReviewWithDiagnosticsBody('b', 'possible_duplicates');
assert.equal(state.placesView, 'review');
assert.equal(state.selectedPlaceId, 'b');
assert.equal(state.selectedPlaceReviewPairKey, '');
assert.equal(state.placesReviewFocusId, 'b');
assert.equal(state.placesReviewFocusGroup, 'possible_duplicates');
assert.equal(state.placesReviewExpandedGroups.possible_duplicates, true);
openPlacesNeedsReviewWithDiagnosticsBody('c');
assert.equal(state.placesReviewFocusGroup, '', 'generic entry stays unscoped');
assert.equal(renders, 2);
console.log('Place duplicate review entry: ranked pair, both orientations, hidden pairs and generic entry passed.');
`, context);
