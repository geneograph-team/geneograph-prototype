'use strict';

// Linked events in Notes (#1064): the row, the Remove link dialog and search use one displayed
// title. Built-in titles follow the interface language; authored titles stay as typed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const treeSeed = read('shared/tree-seed-model.js');
const project = { id: 'p1' };
const people = [{ id: 'ada', projectId: 'p1', name: 'Ada' }, { id: 'bo', projectId: 'p1', name: 'Bo' }];
const event = (id, type, title) => ({ id, projectId: 'p1', type, title, personIds: ['ada'], relatedPersonIds: ['bo'] });
const events = [event('son', 'childBirth', 'Birth of son'), event('child', 'childBirth', ''), event('marriage', 'marriage', 'Marriage'),
    event('baptism', 'baptism', 'Baptism'), event('death', 'death', 'Death'), event('custom', 'customFact', 'Birth of a legend')];
const names = {
    en: ['Birth of son', 'Birth of child', 'Marriage', 'Baptism', 'Death', 'Birth of a legend'],
    ru: ['Рождение сына', 'Рождение ребёнка', 'Брак', 'Крещение', 'Смерть', 'Birth of a legend']
};
const note = { id: 'note', projectId: 'p1', title: 'Journal', body: '', linkedPersonIds: ['ada'], linkedEventIds: events.map(item => item.id) };
const state = { language: 'ru' };
const dialogs = [];
const context = installI18n(vm.createContext({
    state, icon: {}, currentProjectId: () => 'p1',
    sampleData: { people, events, notes: [note], noteCollections: [], places: [], sourceLinks: [] },
    validProjectById: id => id === project.id ? project : null,
    getPerson: id => people.find(person => person.id === id),
    getPeople: () => people,
    peopleDisplayPersonName: person => person.name, personSearchHaystack: person => person.name,
    eventParticipantLabel: () => 'Bo', peopleDisplayPlaceEvent: () => '', timelineDateLabel: () => '',
    formatGenealogyDateLabel: () => '1900', genealogyDateSortValue: () => 0,
    normalizeCentralNoteIdArray: ids => [...new Set(ids || [])], archiveUniqueIds: ids => [...new Set(ids || [])],
    sourceLinksForProject: () => [], sourceIdsForTarget: () => [],
    connectedSourceFilterOptions: () => [],
    openUnlinkConfirm: options => dialogs.push(options), closeModal() {}, showToast() {}, markPrototypeSessionEdited() {}
}));
vm.runInContext(treeSeed.slice(treeSeed.indexOf('const PROJECTED_EVENT_TITLE_KEYS'), treeSeed.indexOf('function buildSampleEvents(')), context);
for (const file of ['core/project-read-model.js', 'shared/project-read-providers.js', 'shared/filter-fields.js', 'modules/places/inspector.js',
    'modules/notes/notes-model.js', 'modules/notes/search-and-dialogs.js', 'modules/notes/browser.js', 'modules/notes/editor.js'])
    vm.runInContext(read(file), context, { filename: file });
context.renderNotesPreservingInteraction = () => {};
context.setProjectReadModelActive('p1');

const stored = JSON.stringify(events);
for (const language of ['ru', 'en', 'ru'])
{
    state.language = language;
    events.forEach((record, index) =>
    {
        const name = names[language][index];
        assert.equal(context.eventRelationItemModel(record, ['ada']).eventTitle, name, `${language} row: ${name}`);
        dialogs.length = 0;
        context.unlinkNoteEntity(note, 'event', record.id);
        assert.equal(dialogs[0].subject, name, `${language} dialog: ${name}`);
        assert.deepEqual([...dialogs[0].details], [context.i18nT('notes:connected.unlinkBody', { note: 'Journal', record: name })]);
        // The stored title still finds the note in every language.
        const text = context.noteSearchText(note, context.notesSearchContext('p1'));
        assert.equal(text, context.noteSearchText(note));
        for (const query of [record.title, name]) assert.ok(text.includes(query.toLowerCase()), `${language} search: ${query}`);
    });
}
assert.equal(JSON.stringify(events), stored, 'showing events must not change them');

// Opening the dialog changes nothing; confirming removes only that link.
assert.equal(note.linkedEventIds.length, events.length);
dialogs.length = 0;
context.unlinkNoteEntity(note, 'event', 'son');
dialogs[0].onConfirm();
assert.deepEqual([...note.linkedEventIds], events.slice(1).map(item => item.id));
assert.deepEqual([...note.linkedPersonIds], ['ada']);
console.log('Linked event names in Notes rows, unlink dialogs and search passed.');
