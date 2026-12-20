'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const projects = [{ id: 'p1', defaultPersonId: 'silver' }, { id: 'p2', defaultPersonId: 'foreign' }, { id: 'empty' }];
const sampleData = { projects, people: [], sourceLinks: [] };
const birth = year => ({ state: 'known', dateType: 'Exact date', calendar: 'Gregorian', first: { year } });
for (let index = 0; index < 135; index += 1)
{
    sampleData.people.push({
        id: index ? 'p' + index : 'silver', projectId: 'p1',
        names: { first: 'Person ' + index, last: index % 2 ? 'Birch' : 'Maple' },
        birth: birth(1800 + index), livingStatus: 'Deceased',
        updatedAt: '2026-11-26T00:00:00Z'
    });
}
sampleData.people.push({ ...sampleData.people[0], id: 'foreign', projectId: 'p2' });
sampleData.sourceLinks.push(
    { projectId: 'p1', targetType: 'person', targetId: 'p130', sourceId: 's1' },
    { projectId: 'p1', targetType: 'person', targetId: 'p130', sourceId: 's1' },
    { projectId: 'p2', targetType: 'person', targetId: 'p130', sourceId: 'wrong-project' }
);
const state = {
    language: 'en', selectedPeopleId: 'silver', peopleView: 'directory',
    peopleSort: 'first', peopleSortDirection: 'ascending', peopleSearch: ''
};
const counts = { graph: 0, display: 0, profile: 0 };
let activeProject = 'p1';
let displayedRows;
const classList = { remove() {} };
// Kinship descriptors as the engine returns them, for the kinds this test needs.
const kinship = kind => ({ kind, links: 1, gender: 'neutral', referenceGender: 'neutral', key: kind, closeness: kind === 'self' ? 0 : 4000 });
const context = vm.createContext({
    sampleData, state, prototypeSessionEditRevision: 0,
    document: { documentElement: { lang: 'en' } },
    currentProjectId: () => activeProject,
    validProjectById: id => projects.find(project => project.id === id),
    treeDefaultPersonId: id => projects.find(project => project.id === id)?.defaultPersonId,
    getPeople: id => sampleData.people.filter(person => person.projectId === id),
    getPerson: id => sampleData.people.find(person => person.id === id),
    centralFamilyRecords: () => [], buildPersonRelationshipGraph: () => new Map(),
    buildPersonRelationshipMap(reference)
    {
        counts.graph++;
        const projectId = sampleData.people.find(person => person.id === reference)?.projectId;
        return new Map(sampleData.people.filter(person => person.projectId === projectId)
            .map(person => [person.id, kinship(person.id === reference ? 'self' : 'marriage')]));
    },
    sourceLinksForProject: id => sampleData.sourceLinks.filter(link => !id || link.projectId === id),
    sourceIdsForTarget: (type, id, project) => [...new Set(sampleData.sourceLinks
        .filter(link => link.targetType === type && link.targetId === id && link.projectId === project)
        .map(link => link.sourceId))],
    getPlaceDisplay: id => id === 'town' ? 'Town' : '',
    getPlaceEventDisplay: event => event?.placeId === 'town' ? 'Town' : event?.placeText || '',
    cleanEditFieldValue: value => String(value || '').trim(),
    timelineYearFromValue: date => date?.first?.year || '',
    getPersonPhotoCount: () => 0, getArchiveFilesForPerson: () => [], getNotesForPerson: () => [], getParents: () => [],
    escapeHtml: value => value, icon: {},
    main: { classList }, workspace: { classList }, sidebar: {},
    appNavigationObserve() {}, bindPeopleSidebar() {}, renderPersonSidebar() {},
    replaceSharedSearchMarkup(root, markup) { root.innerHTML = markup; },
    renderPeopleProfile(_row, person) { counts.profile++; assert.equal(person.projectId, activeProject); },
    bindPeopleControls(rows) { displayedRows = Array.from(rows, row => row.id); }
});
installI18n(context);
const relationshipsSource = fs.readFileSync(path.join(__dirname, '../../src/shared/relationships.js'), 'utf8');
vm.runInContext(relationshipsSource.slice(relationshipsSource.indexOf('const kinshipLabelCache'),
    relationshipsSource.indexOf('function familyRelationshipType')), context);
for (const file of [
    'shared/genealogy-dates', 'shared/person-name-helpers', 'shared/filter-fields', 'shared/inspector-sort',
    'core/project-read-model', 'shared/project-read-providers', 'shared/tree-seed-model', 'modules/people/directory'
])
{
    const filename = path.join(__dirname, '../../src', file + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}
const display = context.toPeopleDisplayRecord;
context.toPeopleDisplayRecord = (...args) => { counts.display++; return display(...args); };
for (const name of ['renderPeopleSidebar', 'renderPeopleDirectoryControls', 'renderPeopleTable',
    'renderPeopleMobileList', 'renderPeopleTableFooter'])
{
    context[name] = () => '';
}

const { peopleDirectoryContext, peopleRecordsMatchingFilters, sortPeopleRecords, renderPeople } = context;
context.setProjectReadModelActive('p1');
const first = peopleDirectoryContext();
const legacy = sampleData.people.filter(person => person.projectId === 'p1').map(person => ({
    id: person.id,
    name: [person.names.first, person.names.last].join(' '),
    first: person.names.first,
    surname: person.names.last,
    living: person.livingStatus,
    birth: context.formatGenealogyDateLabel(person.birth),
    birthPlace: context.getPlaceEventDisplay(person.birth),
    birthPlaceId: person.birth.placeId || '',
    updatedAt: person.updatedAt,
    relation: kinship(person.id === 'silver' ? 'self' : 'marriage'),
    sourceCount: context.sourceIdsForTarget('person', person.id, person.projectId).length
}));
const query = (rows, filters, text, sort) =>
    Array.from(sortPeopleRecords(peopleRecordsMatchingFilters(rows, filters, text), sort), row => row.id);
assert.equal(first.records.length, 135);
assert.deepEqual(query(first.records, {}, 'Birch  Person  13', 'first'),
    query(legacy, {}, 'Birch Person 13', 'first'));
assert.ok(query(first.records, {}, 'Birch Person 13', 'first').includes('p13'));
assert.equal(query(first.records, {}, 'Birch Maple', 'first').length, 0);
assert.equal(first.records.find(row => row.id === 'p130').sourceCount, 1);
assert.equal(peopleDirectoryContext(), first);
for (const [filters, text, sort] of [
    [{}, '', 'first'], [{ surnames: ['Birch'] }, '', 'last'],
    [{ sourceLinks: 'linked' }, '', 'created'], [{ sourceLinks: 'unlinked' }, 'Relative by marriage', 'birth'],
    [{}, '', 'relationship'],
    [{ birthYear: { mode: 'after', from: '1920' } }, '', 'birth'], [{}, '1 source linked', 'updated'],
    [{}, 'no matches', 'first']
])
{
    assert.deepEqual(query(first.records, filters, text, sort), query(legacy, filters, text, sort));
}

for (const rowsPerPage of [10, 25, 50, 100, 500])
{
    state.peopleRowsPerPage = rowsPerPage;
    counts.display = 0;
    renderPeople();
    assert.equal(counts.display, Math.min(rowsPerPage, 135));
    assert.equal(displayedRows.length, Math.min(rowsPerPage, 135));
}
// Turning a page keeps the sorted order; an edit, another sort or another search sorts again.
{
    const sort = context.appSortRecords;
    let sorts = 0;
    context.appSortRecords = (...args) => { sorts++; return sort(...args); };
    const sortedAgain = change => { const before = sorts; change(); renderPeople(); return sorts > before; };
    state.peopleRowsPerPage = 25;
    renderPeople();
    const firstPage = displayedRows;
    assert.equal(sortedAgain(() => { state.peoplePage = 2; }), false);
    assert.ok(displayedRows.length && !displayedRows.some(id => firstPage.includes(id)));
    const previous = [state.peopleSort, state.peopleSearch, state.peopleSortDirection];
    assert.equal(sortedAgain(() => { state.peopleSort = previous[0] === 'birth' ? 'last' : 'birth'; }), true);
    assert.equal(sortedAgain(() => { state.peopleSearch = 'birch'; }), true);
    assert.equal(sortedAgain(() => { state.peopleSortDirection = previous[2] === 'desc' ? 'asc' : 'desc'; }), true);
    assert.equal(sortedAgain(() => context.invalidateProjectReadModel('p1', ['people'])), true);
    assert.equal(sortedAgain(() => context.invalidateProjectReadModel('p1', ['media'])), false);
    [state.peopleSort, state.peopleSearch, state.peopleSortDirection] = previous;
    state.peoplePage = 1;
    context.appSortRecords = sort;
}
state.peopleRowsPerPage = 25;
renderPeople();
state.peoplePage = 3;
renderPeople();
assert.equal(displayedRows[0], 'p50');

sampleData.sourceLinks = sampleData.sourceLinks.filter(link => link.projectId !== 'p1');
assert.equal(peopleDirectoryContext().records.find(row => row.id === 'p130').sourceCount, 0);
sampleData.sourceLinks = [
    ...sampleData.sourceLinks,
    { projectId: 'p1', targetType: 'person', targetId: 'p130', sourceId: 's1' }
];
assert.equal(peopleDirectoryContext().records.find(row => row.id === 'p130').sourceCount, 1);

context.setPeopleSelection(['silver', 'p130', 'foreign']);
assert.deepEqual(Array.from(state.peopleSelectedIds), ['silver', 'p130']);

const originalGraphCount = counts.graph;
context.peopleDirectoryContext = () => assert.fail('Profile must not prepare the directory');
state.peopleView = 'profile';
for (const selectedId of ['p130', 'p131', 'foreign', 'missing'])
{
    state.selectedPeopleId = selectedId;
    counts.display = 0;
    renderPeople();
    assert.equal(counts.display, 1);
    assert.equal(counts.graph, originalGraphCount);
}
context.peopleDirectoryContext = peopleDirectoryContext;
assert.equal(counts.profile, 4);
assert.equal(state.peopleSelectedIds.length, 0);
assert.equal(state.selectedPeopleId, 'silver');

sampleData.people[1].names.first = 'Edited';
sampleData.people[1].deleted = true;
sampleData.sourceLinks.find(link => link.projectId === 'p1').targetId = 'silver';
context.invalidateProjectReadModel();
const edited = peopleDirectoryContext();
assert.notEqual(edited, first);
assert.equal(edited.peopleById.has('p1'), false);
assert.equal(edited.records.find(row => row.id === 'silver').sourceCount, 1);
sampleData.people[1].deleted = false;
context.invalidateProjectReadModel();
assert.equal(peopleDirectoryContext().records.find(row => row.id === 'p1').first, 'Edited');
projects[0].defaultPersonId = 'p130';
assert.equal(peopleDirectoryContext().records.find(row => row.id === 'p130').relation.kind, 'self');
// Person card line: the default person gets the marker, a relative their label as a button
// that opens the relationship diagram, an unconnected person nothing.
assert.match(context.renderPeopleRelationshipLine('p130'), /people-relationship-line-icon.*Default person/);
assert.match(context.renderPeopleRelationshipLine('p131'), /<button class="text-action" type="button" data-relationship-diagram="p131"[^>]*>Relative by marriage<\/button>/);
assert.equal(context.renderPeopleRelationshipLine('foreign'), '');
state.language = 'ru';
const russian = peopleDirectoryContext();
assert.equal(russian.language, 'ru');
activeProject = 'p2';
context.setProjectReadModelActive('p2');
assert.deepEqual(Array.from(peopleDirectoryContext().peopleById.keys()), ['foreign']);
activeProject = 'p1';
context.setProjectReadModelActive('p1');
assert.notEqual(peopleDirectoryContext(), russian);
activeProject = 'empty';
context.setProjectReadModelActive('empty');
state.peopleView = 'profile';
renderPeople();
assert.equal(state.peopleView, 'directory');
assert.deepEqual(displayedRows, []);
const collidingAuthor = {
    id: 'custom-archive', projectId: 'p1',
    names: { first: 'Archive', last: 'Silver' },
    birth: birth(1910), livingStatus: 'Deceased',
    updatedAt: '2026-11-26T00:00:00Z'
};
sampleData.people.push(collidingAuthor);
activeProject = 'p1';
context.setProjectReadModelActive('p1');
const ruPrepared = peopleDirectoryContext();
const archiveRow = ruPrepared.records.find(row => row.id === 'custom-archive');
assert.equal(archiveRow.first, 'Archive');
assert.equal(archiveRow.surname, 'Silver');
assert.equal(archiveRow.name, 'Archive Silver');

// Relatives of a person: every parent link counts, relations combine, Partners
// extends whatever the other relations found, and a missing person matches nobody.
const families = [
    { id: 'f0', projectId: 'p1', partnerAId: 'p3', partnerBId: 'p4', childIds: ['p1'] },
    { id: 'f1', projectId: 'p1', partnerAId: 'p1', partnerBId: 'p2', childIds: ['silver', 'p7'] },
    { id: 'f2', projectId: 'p1', partnerAId: 'silver', partnerBId: 'p5', childIds: ['p6'] },
    { id: 'f3', projectId: 'p1', partnerAId: 'p6', partnerBId: 'p8', childIds: [] },
    { id: 'fx', projectId: 'p2', partnerAId: 'foreign', partnerBId: 'silver', childIds: [] }
];
Object.assign(context, {
    centralFamilyRecords: () => families,
    familyPartnerAId: family => family?.partnerAId || '',
    familyPartnerBId: family => family?.partnerBId || '',
    familyPartnerId: (family, id) => family.partnerAId === id ? family.partnerBId : family.partnerAId
});
projects[0].defaultPersonId = 'silver';
context.setProjectReadModelActive('empty');
context.setProjectReadModelActive('p1');
const relatives = (relations, relativesGenerations = 'all', relativesOf = 'default') =>
    Array.from(peopleRecordsMatchingFilters(peopleDirectoryContext().records, { relativesOf, relations, relativesGenerations }, ''),
        row => row.id).sort();
const ids = list => [...list].sort();
assert.deepEqual(relatives(['ancestors']), ids(['silver', 'p1', 'p2', 'p3', 'p4']));
assert.deepEqual(relatives(['ancestors'], '1'), ids(['silver', 'p1', 'p2']));
assert.deepEqual(relatives(['descendants', 'partners']), ids(['silver', 'p6', 'p5', 'p8']));
assert.deepEqual(relatives(['siblings']), ids(['silver', 'p7']));
assert.deepEqual(relatives(['blood'], '1'), ids(['silver', 'p1', 'p2', 'p7', 'p6']));
assert.deepEqual(relatives(['ancestors'], 'all', 'p6'), ids(['p6', 'silver', 'p5', 'p1', 'p2', 'p3', 'p4']));
assert.deepEqual(relatives(['ancestors'], 'all', 'missing'), []);
assert.equal(context.peopleFiltersWithDefaults({ relations: ['ancestors'], relativesGenerations: '2' }).relations.length, 0);

// The relatives chip (#1083): every relation, in any order, needs no list; a limit stays.
const summary = (relations, relativesGenerations = 'all') => context.peopleRelativesSummary({ relativesOf: 'default', relations, relativesGenerations });
const allRelations = ['blood', 'partners', 'siblings', 'descendants', 'ancestors'];
state.language = 'en';
assert.equal(summary(allRelations), 'Person 0 Maple');
assert.equal(summary(allRelations, '2'), 'Person 0 Maple, 2 generations');
assert.equal(summary(['descendants', 'partners'], '2'), 'Person 0 Maple, Descendants, Partners, 2 generations');
assert.equal(summary(allRelations.slice(1)), 'Person 0 Maple, Partners, Siblings, Descendants, Ancestors');
state.language = 'ru';
assert.equal(summary(allRelations, '2'), 'Person 0 Maple, 2 поколения');

console.log('People directory query parity, bounded page preparation, direct Profile, cache invalidation and relatives filter passed.');

