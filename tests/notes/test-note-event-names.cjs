'use strict';

// Linked events in Notes (#1064): the row, the Remove link dialog and search use one displayed
// title. Built-in and imported titles follow the interface language, as in the person timeline
// (#980); authored titles stay as typed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const treeSeed = read('shared/tree-seed-model.js');
const project = { id: 'p1' };
const importedFact = { id: 'imported', tag: 'FACT', type: 'Death of Spouse' };
const authoredFact = { id: 'authored', tag: 'FACT', type: 'Death of Spouse' };
const people = [{ id: 'ada', projectId: 'p1', name: 'Ada', gender: 'Female', attributes: [importedFact, authoredFact] },
    { id: 'bo', projectId: 'p1', name: 'Bo', gender: 'Male' }];
const event = (id, type, title) => ({ id, projectId: 'p1', type, title, personIds: ['ada'], relatedPersonIds: ['bo'] });
const fact = record => ({ ...event(record.id, 'customFact', record.type), relatedPersonIds: [],
    editTarget: { kind: 'attribute', personId: 'ada', recordId: record.id } });
const events = [event('son', 'childBirth', 'Birth of son'), event('child', 'childBirth', ''), event('marriage', 'marriage', 'Marriage'),
    event('baptism', 'baptism', 'Baptism'), event('death', 'death', 'Death'), event('custom', 'customFact', 'Birth of a legend'),
    fact(importedFact), fact(authoredFact),
    { ...event('family', 'relationship', 'Death of Spouse'), personIds: ['bo', 'ada'], relatedPersonIds: ['bo', 'ada'] },
    event('father', 'relationship', 'Death of Father')];
const names = {
    en: ['Birth of son', 'Birth of child', 'Marriage', 'Baptism', 'Death', 'Birth of a legend',
        'Death of Spouse', 'Death of Spouse', 'Death of Spouse', 'Death of Father'],
    ru: ['Рождение сына', 'Рождение ребёнка', 'Брак', 'Крещение', 'Смерть', 'Birth of a legend',
        'Смерть супруга или супруги', 'Death of Spouse', 'Смерть супруга', 'Смерть отца']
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
    formatGenealogyDateLabel: () => '1900', personLifeDates: () => '1900', genealogyDateSortValue: () => 0,
    normalizeCentralNoteIdArray: ids => [...new Set(ids || [])], archiveUniqueIds: ids => [...new Set(ids || [])],
    sourceLinksForProject: () => [], sourceIdsForTarget: () => [],
    connectedSourceFilterOptions: () => [],
    SOURCE_LINK_TARGET_TYPES: ['event'], archiveText: key => key,
    openUnlinkConfirm: options => dialogs.push(options), closeModal() {}, showToast() {}, markPrototypeSessionEdited() {}
}));
vm.runInContext(treeSeed.slice(0, treeSeed.indexOf('function cleanTreeNamePart(')), context);
vm.runInContext(treeSeed.slice(treeSeed.indexOf('const PROJECTED_EVENT_TITLE_KEYS'), treeSeed.indexOf('function buildSampleEvents(')), context);
for (const file of ['core/project-read-model.js', 'shared/project-read-providers.js', 'shared/filter-fields.js', 'modules/places/inspector.js',
    'modules/notes/notes-model.js', 'modules/notes/search-and-dialogs.js', 'modules/notes/browser.js', 'modules/notes/editor.js'])
    vm.runInContext(read(file), context, { filename: file });
const personPanel = read('modules/people/person-panel.js');
vm.runInContext(personPanel.slice(personPanel.indexOf('const TIMELINE_ATTRIBUTE_FIELDS'), personPanel.indexOf('function timelineEventDetail('))
    + personPanel.slice(personPanel.indexOf('function timelineEventTitle('), personPanel.indexOf('function renderTimelineItem(')), context);
const archiveModel = read('modules/archive/archive-file-model.js');
vm.runInContext(archiveModel.slice(archiveModel.indexOf('function archiveEventLabel('), archiveModel.indexOf('function archiveEventMeta(')), context);
const archiveSources = read('modules/archive/archive-sources.js');
vm.runInContext(archiveSources.slice(archiveSources.indexOf('function connectedSourceTargetLabel('), archiveSources.indexOf('function openConnectedSource(')), context);
context.importedFact = importedFact;
vm.runInContext('importedRelativeDeathFactTypes.set(importedFact, importedFact.type);', context);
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
        if (record.title) assert.equal(context.timelineEventTitle(record, 'ada'), name, `${language} timeline: ${name}`);
        assert.equal(context.placeInspectorEventPresentation(record, 'ada').title, name, `${language} Places row: ${name}`);
        // Archive labels name no side, so a shared spouse event stays neutral there.
        const neutral = name === 'Смерть супруга' ? 'Смерть супруга или супруги' : name;
        assert.equal(context.archiveEventLabel(record).split(' · ')[0], neutral, `${language} Archive: ${name}`);
        assert.equal(context.connectedSourceTargetLabel('event', record), neutral, `${language} source link: ${name}`);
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
