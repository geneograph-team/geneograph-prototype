'use strict';
// Biographies view of Notes (#1088): every view lists one kind of record, and no old choice hides results.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const biography = body => ({ body, bodyDelta: { ops: [{ insert: body + '\n' }] }, updatedAt: '2026-07-18T09:30:00Z' });
const note = (id, fields = {}) => ({ id, projectId: 'p1', title: id, body: 'Swans', updatedAt: '2026-07-18T09:30:00Z',
    linkedPersonIds: [], linkedPlaceIds: [], collectionIds: [], ...fields });
const project = { id: 'p1' };
const state = { language: 'en', activeModule: 'Notes', notesView: 'all', notesSearch: '', notesSort: 'name', notesSortDirection: 'asc' };
const sampleData = {
    people: [
        { id: 'ada', projectId: 'p1', name: 'Ada', profile: { biography: biography('Swans by the mill') } },
        { id: 'bea', projectId: 'p1', name: 'Bea', profile: { biography: biography('Baker') } },
        { id: 'cy', projectId: 'p1', name: 'Cy', profile: {} }
    ],
    places: [{ id: 'town', projectId: 'p1', name: 'Town' }],
    notes: [
        note('plain', { linkedPersonIds: ['ada'], linkedPlaceIds: ['town'] }),
        note('starred', { favorite: true, collectionIds: ['box'] }),
        note('old', { archived: true })
    ],
    noteCollections: [{ id: 'box', projectId: 'p1', name: 'Box' }], sourceLinks: [], sources: []
};
const sidebar = { innerHTML: '' };
const context = installI18n(vm.createContext({
    state, sampleData, sidebar, main: {}, console,
    icon: { book: '<i-book>', note: '<i-note>', star: '<i-star>', archive: '<i-archive>' },
    currentProjectId: () => 'p1',
    validProjectById: id => id === 'p1' ? project : null,
    getPeople: id => sampleData.people.filter(person => person.projectId === id),
    getPerson: id => sampleData.people.find(person => person.id === id) || null,
    escapeHtml: value => String(value ?? '').replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`),
    peopleDisplayPersonName: person => person.name,
    placeLocalizedDisplayText: place => place.name,
    formatGenealogyDateLabel: () => '', personLifeDates: () => '?',
    personSearchHaystack: person => person.name.toLowerCase(),
    personSearchTokens: query => [query],
    personSearchMatches: (tokens, text) => tokens.every(token => String(text).includes(token)),
    plainTextFromRichTextDelta: delta => delta.ops.map(op => op.insert).join(''),
    rpRecordPickerLabel: (kind, record) => record.title || record.name || '',
    sourceLinksForProject: () => [], sourceIdsForTarget: () => [], connectedSourceFilterOptions: () => [],
    archiveUniqueIds: ids => [...new Set(ids || [])],
    normalizeCentralNoteIdArray: ids => [...new Set(ids || [])],
    appSortTimestamp: value => Date.parse(value) || 0,
    appSortRecords: list => list,
    renderModuleSearchToggle: ({ label }) => `[toggle ${label}]`,
    renderModuleSearchClose: () => '',
    renderModuleFilterButton: options => `[filter ${options.count ? options.activeAriaLabel : options.ariaLabel}]`,
    renderAppSortControl: options => `[sort ${options.ariaLabel}]`,
    APP_SORT_OPTIONS: { notes: [] }
}));
for (const file of ['core/project-read-model.js', 'shared/project-read-providers.js', 'shared/filter-fields.js',
    'modules/people/biography.js', 'modules/notes/notes-model.js', 'modules/notes/search-and-dialogs.js',
    'modules/notes/browser.js', 'modules/notes/editor.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8'), context, { filename: file });
const run = code => vm.runInContext(code, context);
context.setProjectReadModelActive('p1');
run('bindNotesSidebarControls = () => {}; renderModuleTipCard = () => ""; renderNotesBulkBar = () => ""; personBiographyDisplayText = person => person.profile.biography.body;'
    + 'renderNotesListView = list => list.map(entry => entry.id).join();');

const before = JSON.stringify(sampleData);
const listed = view =>
{
    state.notesView = view;
    state.notesActiveCollectionId = view === 'collection' ? 'box' : null;
    return Array.from(context.filteredNotes(), entry => entry.id).join();
};
const pane = view =>
{
    listed(view);
    return context.renderNotesBrowserPane(context.filteredNotes());
};
const BOTH = 'biography:ada,biography:bea';

// Each view keeps to its own kind of record.
const scopes = { all: 'plain,starred', favorites: 'starred', biographies: BOTH, archived: 'old', collection: 'starred' };
for (const [view, expected] of Object.entries(scopes)) assert.equal(listed(view), expected, view);

// Navigation order and active state.
for (const view of ['all', 'favorites', 'biographies', 'archived'])
{
    listed(view);
    context.renderNotesSidebar();
    const items = [...sidebar.innerHTML.matchAll(/class="side-link\s+(active)?\s*"[^>]*data-notes-view="(\w+)"/g)];
    assert.deepEqual(items.map(item => item[2]), ['all', 'favorites', 'biographies', 'archived']);
    assert.deepEqual(items.filter(item => item[1]).map(item => item[2]), [view]);
}
for (const [language, label] of [['en', 'Biographies'], ['ru', 'Биографии'], ['uk', 'Біографії']])
{
    state.language = language;
    context.renderNotesSidebar();
    assert.match(sidebar.innerHTML, new RegExp(`<span>${label}</span>`), language);
}
state.language = 'en';

// The Record type choice is gone, and a value left over from it neither hides nor counts.
assert.ok(!run('notesFilterSchema').some(({ key }) => key === 'recordType'));
assert.ok(!('recordType' in run('defaultNotesFilters')));
for (const recordType of ['notes', 'biographies', 'all'])
{
    state.notesFilters = { recordType };
    assert.ok(!('recordType' in context.notesFiltersWithDefaults()));
    for (const [view, expected] of Object.entries(scopes))
    {
        assert.equal(listed(view), expected, `${recordType} in ${view}`);
        assert.equal(context.notesFilterCount(), 0);
    }
}

// Search and the People filter work in both kinds of view.
state.notesFilters = undefined;
state.notesSearch = 'swans';
assert.equal(listed('all'), 'plain,starred');
assert.equal(listed('biographies'), 'biography:ada');
state.notesSearch = '';
state.notesFilters = { personIds: ['ada'] };
assert.equal(listed('all'), 'plain');
assert.equal(listed('biographies'), 'biography:ada');
assert.equal(context.notesFilterCount(), 1);

// Filters that a biography cannot match are not offered, applied or counted there, and return with the notes.
state.notesFilters = { placeIds: ['town'], collectionIds: ['none'] };
assert.equal(listed('biographies'), BOTH);
assert.equal(context.notesFilterCount(), 0);
let modal = null;
context.openSharedFilterModal = options => { modal = options; };
run('closeMenu = () => {}; renderNotes = () => {};');
context.openNotesFilterModal(null);
assert.deepEqual(Array.from(modal.schema, field => field.key), ['personIds']);
assert.equal(modal.title, 'Filter biographies');
modal.onApply({ personIds: ['bea'] });
assert.equal(listed('biographies'), 'biography:bea');
assert.deepEqual(Array.from(state.notesFilters.placeIds), ['town']);
state.notesFilters.personIds = [];
assert.equal(listed('all'), 'plain');
assert.equal(context.notesFilterCount(), 2);
context.openNotesFilterModal(null);
assert.deepEqual(Array.from(modal.schema, field => field.key), ['personIds', 'placeIds', 'sourceId', 'collectionIds', 'connections']);
state.notesFilters = undefined;

// Labels, actions and empty states follow the view.
assert.match(pane('all'), /notesNewNoteButton[\s\S]*Add note/);
assert.match(pane('all'), /placeholder="Search notes…"/);
const biographies = pane('biographies');
assert.doesNotMatch(biographies, /notesNewNoteButton|Add note|[Nn]otes\.\.\.|Filter notes|Sort notes/);
assert.match(biographies, /placeholder="Search biographies…"/);
assert.match(biographies, /\[filter Filter biographies\]\s*\[sort Sort biographies\]/);
assert.equal(JSON.stringify(sampleData), before, 'browsing changes no records');
sampleData.people.forEach(person => { person.profile.biography = null; });
sampleData.notes.length = 0;
context.invalidateProjectReadModel('p1', ['people', 'biographies', 'notes']);
assert.match(pane('biographies'), /<i-book>\s*<h2>No biographies here/);
assert.doesNotMatch(pane('biographies'), /notesEmptyCreate|notesNewNoteButton/);
assert.match(pane('all'), /No notes here[\s\S]*notesEmptyCreate/);
assert.doesNotMatch(pane('archived'), /notesEmptyCreate/);
console.log('Notes Biographies view checks passed.');
