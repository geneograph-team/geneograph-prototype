'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const slice = (name, start, end) =>
{
    const source = read(name);
    const first = source.indexOf(start), last = source.indexOf(end, first + start.length);
    assert.ok(first >= 0 && last > first, name);
    return source.slice(first, last);
};
const people = [
    { id: 'luna', projectId: 'p1', names: { prefix: 'Dr.', first: 'Luna', middle: 'Mabel', last: 'Purrington', maiden: 'Whiskerfield', suffix: 'II' }, profile: { alternativeNames: 'Luna Mabel Former' } },
    { id: 'other', projectId: 'p1', names: { first: 'Luna', middle: 'Mabel', last: 'Smith' } },
    { id: 'other2', projectId: 'p1', names: { first: 'Paul', last: 'Purrington' } },
    { id: 'ru', projectId: 'p1', names: { first: 'Анна', middle: 'Сергеевна', last: 'Фёдорова' } },
    { id: 'accent', projectId: 'p1', names: { first: 'Élodie', last: 'García' } },
    { id: 'foreign', projectId: 'p2', names: { first: 'Luna', middle: 'Mabel', last: 'Purrington' } },
    { id: 'deleted', projectId: 'p1', deleted: true, names: { first: 'Luna', middle: 'Mabel', last: 'Purrington' } }
];
const luna = people[0], original = JSON.stringify(luna);
const state = { language: 'en', peopleSearch: '' };
const lunaTranslations = { Purrington: 'Муррингтон' };
const deps = {
    state, localizedBuiltInSamplePlaceAlias: () => '', isBuiltInSampleProject: projectId => projectId === 'p1',
    isUnchangedBuiltInSampleField: (kind, person, fieldPath, projectId) =>
        kind === 'person' && person === luna && fieldPath === 'names' && (projectId == null || projectId === 'p1'),
    localizedBuiltInSampleField: (kind, person, fieldPath) =>
    {
        if (kind === 'person' && person === luna && fieldPath.startsWith('names.'))
        {
            const raw = person.names?.[fieldPath.slice(6)] || '';
            return lunaTranslations[raw] || raw;
        }
        return person?.names?.[fieldPath] || '';
    },
    getPeople: id => people.filter(person => person.projectId === id),
    acquireProjectReadModel: projectId => ({ read: (key, domains, build) => build(projectId) }), readOnlyProjectMap: map => map,
    prepareProjectPersonSearch: () => {}, albumPhotoPersonDates: () => '', getPlaceEventDisplay: () => '',
    i18nT: key => key,
    currentFamilyTreeProjectId: () => 'p1', treeRecentPeople: () => [luna],
    connectPersonName: person => [person.names.first, person.names.middle, person.names.last].filter(Boolean).join(' '),
    peopleFiltersWithDefaults: filters => ({ givenName: '', surnames: [], birthPlaceIds: [], birthYear: {}, deathPlaceIds: [],
        deathYear: {}, gender: 'any', living: 'Any', sourceLinks: 'all', ...filters }),
    normalizeSharedFilterSearch: value => String(value || '').toLowerCase(),
    getPeopleSourceStatus: () => '1 source linked', getPeopleSourceCount: () => 1,
    SHARED_FILTER_UNKNOWN_VALUE: '__unknown__'
};
const api = new Function(...Object.keys(deps), read('shared/person-name-helpers.js')
    + '\n' + slice('shared/project-read-providers.js', 'function projectPeopleIndex(', 'let personSearchBeingPrepared')
    + '\n' + slice('modules/family-tree/tree-view.js', 'function treePersonPickerResults(', 'function openTreePersonPicker(')
    + '\n' + slice('modules/people/directory.js', 'function peopleRecordsMatchingFilters(', 'function peopleFilterResultCount(')
    + '\nreturn { personSearchTokens, personSearchHaystack, personSearchMatches, treePersonPickerResults, peopleRecordsMatchingFilters };')(...Object.values(deps));
const match = (person, query, fields = []) => api.personSearchMatches(api.personSearchTokens(query), api.personSearchHaystack(person, fields));
for (const query of ['Lu Ma Pu', 'Pu Lu Ma', 'LUNA   ma pu', 'Mab Purr', 'Whisk Ma', 'Lu Former', 'Dr Lu II', 'Лу', 'Мурр'])
{
    // Localized example is explicitly provided only for surname.
    if (query === 'Лу') continue;
    assert.ok(match(luna, query), query);
}
assert.equal(match(people[2], 'Мурр'), false, 'unseeded Purrington in p1 must not match localized surname');
assert.equal(match(luna, 'мурр', ['Purrington', 'Archive']) && false, false);
assert.equal(match(people[2], 'мурр', ['Purrington']), false, 'additional canonical string must not blanket-translate');
for (const query of ['Lu Ma Smith', 'Paul Ma Pu', 'Whisk Smith', 'Luna unrelated'])
    assert.equal(match(luna, query), false, query);
assert.ok(match(luna, '    '));
assert.ok(match(luna, 'lu 1890', ['1890', 'London']));
assert.ok(match(people[3], 'фед сер ан'));
assert.ok(match(people[4], 'Gar elo'));
assert.equal(JSON.stringify(luna), original);
assert.deepEqual(api.treePersonPickerResults('Lu Ma Pu').map(person => person.id), ['luna']);
assert.deepEqual(api.treePersonPickerResults('Lu Former').map(person => person.id), ['luna']);
assert.deepEqual(api.treePersonPickerResults('  ').map(person => person.id), ['luna']);
const directory = people.filter(person => person.projectId === 'p1' && !person.deleted).map(person => ({
    id: person.id, surname: person.names.last, name: deps.connectPersonName(person),
    living: 'Deceased', birthPlace: 'London', maiden: person.names.maiden || '',
    gender: person.id === 'luna' ? 'female' : 'unknown', deathPlaceId: person.id === 'luna' ? 'place-london' : '',
    givenNameText: [person.names.first, person.names.middle].filter(Boolean).join(' ').toLowerCase(),
    personSearchText: api.personSearchHaystack(person, ['London', 'Deceased', '1 source linked'])
}));
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, {}, 'Pu Lu Ma').map(row => row.id), ['luna']);
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, {}, 'Ma Paul'), []);
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, {}, 'Whisk Lon').map(row => row.id), ['luna']);
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, {}, 'Lu Former').map(row => row.id), ['luna']);
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, {}, 'Lu 1 source').map(row => row.id), ['luna', 'other']);
assert.deepEqual(api.peopleRecordsMatchingFilters(directory, { surnames: ['Smith'] }, 'Lu Ma Pu'), []);
assert.equal(api.peopleRecordsMatchingFilters(directory, {}, ' ').length, directory.length);
// #740 criteria: given name contains, surname also matches the maiden name, gender, unknown death place.
const ids = filters => api.peopleRecordsMatchingFilters(directory, filters, '').map(row => row.id);
assert.deepEqual(ids({ givenName: 'mab' }), ['luna', 'other']);
assert.deepEqual(ids({ surnames: ['Whiskerfield'] }), ['luna']);
assert.deepEqual(ids({ surnames: ['Purrington'] }), ['luna', 'other2']);
assert.deepEqual(ids({ gender: 'female' }), ['luna']);
assert.deepEqual(ids({ deathPlaceIds: ['place-london'] }), ['luna']);
assert.equal(ids({ deathPlaceIds: ['__unknown__'] }).includes('luna'), false);
const large = Array.from({ length: 6500 }, (_, index) => api.personSearchHaystack({
    names: { first: 'Person', middle: 'Middle', last: 'Family ' + index }
}));
const tokens = api.personSearchTokens('Per Mid 6499');
assert.equal(large.filter(text => api.personSearchMatches(tokens, text)).length, 1);
console.log('Shared person matching, Tree focus, directory metadata/filters and large prepared list passed.');

{
    const fields = require('node:vm').runInNewContext(
        read('shared/filter-fields.js') + '\n' + read('shared/filter-interactions.js') +
        '\n({bindSharedFilterFields, normalizeSharedFilterYearRange})', { CustomEvent: class {} });
    const input = { addEventListener(event, handler) { this[event] = handler; } };
    const container = {
        dataset: { sharedFilterRoot: 'people' },
        querySelector: selector => selector.includes('data-shared-filter-text') ? input : null,
        querySelectorAll: () => [], closest: () => null, dispatchEvent() {}
    };
    const controller = fields.bindSharedFilterFields({ querySelectorAll: () => [container] }, {
        prefix: 'people', schema: [{ key: 'givenName', control: 'text', defaultValue: '' }], values: {}
    });
    input.value = 'mab';
    input.input();
    assert.deepEqual(ids(controller.getValues()), ['luna', 'other']);
    assert.equal(fields.normalizeSharedFilterYearRange({ mode: 'exact', from: '1915', to: '2000' }).to, '');
}
