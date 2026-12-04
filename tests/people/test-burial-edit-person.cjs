'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');

const sampleData = {
    projects: [{ id: 'p1', name: 'Test' }],
    people: [],
    families: [],
    places: [
        { id: 'place-1', projectId: 'p1', name: 'Old Cemetery, Northside' },
        { id: 'place-2', projectId: 'p1', name: 'New Memorial Park' }
    ],
    events: [],
    archiveFiles: [],
    notes: [],
    sources: [],
    sourceLinks: [],
    noteCollections: [],
    placeIssues: []
};

const context = vm.createContext({
    assert,
    icon: { info: '<i>', trash: '<trash>', plus: '+' },
    sampleData,
    state: { activeModule: 'People', language: 'en' },
    document: { documentElement: { lang: 'en' } },
    currentProjectId: () => 'p1',
    validProjectById: id => sampleData.projects.find(project => project.id === id),
    getPeople: id => sampleData.people.filter(person => person.projectId === id),
    getPerson: id => sampleData.people.find(person => person.id === id),
    getPlace: id => sampleData.places.find(place => place.id === id && place.projectId === 'p1'),
    placeInputDisplayValue: (placeId, fallbackText = '') =>
    {
        const place = sampleData.places.find(item => item.id === placeId && item.projectId === 'p1');
        return place ? place.name : String(fallbackText || '');
    },
    getPhoto: () => null,
    getFamily: id => sampleData.families.find(family => family.id === id),
    updatePrototypeSessionUnloadGuard: () => {},
    localizedDataFieldValue: value => value,
    cleanEditFieldValue: value => String(value ?? '').trim(),
    renderGenealogyDateField: (id, label, date) =>
        `<div data-date-box="${id}" data-date="${date?.originalText || date?.dateLabel || ''}">${label}</div>`,
    renderRepeatableFactList: () => '',
    applyRepeatableFacts: () => {},
    REPEATABLE_PERSON_FACTS: {},
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    t: value => value,
    CSS: { escape: value => String(value) },
    modalBackdrop: null,
    readAddPersonModalValue: () => '',
    collectAddPersonAdditionalFacts: () => ({ activeFactIds: [] }),
    collectAddPersonRelationshipBlock: () => ({ relationships: [] }),
    collectGenealogyDateField: () => context.emptyGenealogyDate(),
    resolvePlaceInputSelector: () => ({ placeId: null, placeText: '', address: '' }),
    clearNamedPersonPlaceholderRole: () => {},
    normalizeLivingStatus: value => value || 'Unknown',
    savePersonRelationshipBlock: () => {},
    applyAddPersonAttachmentDrafts: () => {},
    closeModal: () => {},
    showToast: () => {},
    render: () => {},
    recordProjectActivity: () => {},
    notifyProjectInsightsDirty: () => {},
    peopleColumnsWithDefaults: () => ({})
});

for (const file of [
    'core/project-read-model.js',
    'shared/project-read-providers.js',
    'shared/genealogy-dates.js',
    'shared/person-name-helpers.js',
    'modules/places/place-record-helpers.js',
    'shared/relationships.js',
    'shared/tree-seed-model.js',
    'modules/archive/archive-sources.js',
    'modules/people/person-form-fields.js',
    'modules/people/person-editor.js',
    'modules/people/directory.js'
])
{
    vm.runInContext(read(file), context, { filename: file });
}
vm.runInContext(read('core/bootstrap.js').split('function prototypeSessionBeforeUnload')[0], context);
vm.runInContext(`
const build = buildGenealogyDateFromParts('Exact date', { year: 1940, month: 5, day: 12 }).value;

// 1. Event-only BURI (place-only without date, and with empty death.burial*)
const eventOnly = {
    id: 'person-event-only',
    projectId: 'p1',
    names: { first: 'Ada', last: 'Sample' },
    gender: 'female',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: emptyGenealogyDate(),
    profile: {},
    events: [
        { id: 'buri-event-1', gedcomTag: 'BURI', date: null, placeId: 'place-1', placeText: 'Old Cemetery, Northside', address: 'Plot 4' }
    ],
    attributes: []
};
sampleData.people.push(eventOnly);
sampleData.sources.push({ id: 'src-1', projectId: 'p1', title: 'Cemetery Register', category: '', providedBy: '', reference: '', url: '', placeId: null, accessedDate: '', notes: '', favorite: false });
sampleData.sourceLinks.push({ id: 'sl-1', projectId: 'p1', sourceId: 'src-1', targetType: 'event', targetId: 'event-buri-event-1' });
sampleData.notes.push({ id: 'n-1', projectId: 'p1', title: 'Grave marker', body: 'Note', linkedEventIds: ['event-buri-event-1'], linkedPersonIds: [eventOnly.id] });

assert.deepEqual(addPersonAddedFactsFromPerson(eventOnly), ['burialPlace']);
assert.equal(editPersonFormValues(eventOnly).burialPlace, 'Old Cemetery, Northside');
assert.equal(peopleProfileDetailsFor(eventOnly).burialPlace, 'Old Cemetery, Northside');
assert.equal(peopleTableColumnValue('burialPlace', { id: eventOnly.id, gender: 'female', living: 'Deceased' }, eventOnly, null), 'Old Cemetery, Northside');
const cardHtml = addPersonFactCardHtml('burialPlace', eventOnly);
assert.equal(cardHtml.includes('Old Cemetery, Northside'), true);
assert.equal(cardHtml.includes('id="addPersonFactBurialPlace"'), true);
assert.equal(cardHtml.includes('data-place-id="place-1"'), true);
assert.equal(cardHtml.includes('data-place-address'), true);
assert.equal(cardHtml.includes('data-source-value="Plot 4"'), true);
assert.equal(/burial[^"]*note/i.test(cardHtml), false);

// 2. Unrelated Edit Person save (changing only first name) preserves event id, address, and evidence links without duplicating
readAddPersonModalValue = selector => ({
    '#addPersonGender': 'Female',
    '#addPersonLivingStatus': 'Deceased',
    '#addPersonFirstName': 'Ada Revised',
    '#addPersonLastName': 'Sample'
})[selector] || '';
collectAddPersonAdditionalFacts = () => ({
    activeFactIds: ['burialPlace'],
    targetEventId: '',
    burialDate: emptyGenealogyDate(),
    burialPlace: { text: 'Old Cemetery, Northside', selectedPlaceId: 'place-1', address: 'Plot 4' }
});
resolvePlaceAssignment = (input, fallbackId) => ({
    placeId: input?.selectedPlaceId || fallbackId || null,
    placeText: input?.text || '',
    address: input?.address || ''
});
sampleData.events = buildSampleEvents();
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.names.first, 'Ada Revised');
assert.equal(eventOnly.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(eventOnly.events[0].id, 'buri-event-1');
assert.equal(Object.hasOwn(eventOnly.events[0], 'notes'), false);
assert.equal(eventOnly.death.burialPlaceId, 'place-1');
assert.equal(eventOnly.death.burialPlaceText, 'Old Cemetery, Northside');
assert.equal(eventOnly.death.burialAddress, 'Plot 4');
assert.equal(sampleData.sourceLinks.length, 1);
assert.equal(sampleData.sourceLinks[0].targetId, 'event-buri-event-1');
assert.deepEqual(sampleData.notes[0].linkedEventIds, ['event-buri-event-1']);

// 3. Intentional burial edit updates both death fields and existing BURI event in place
collectAddPersonAdditionalFacts = () => ({
    activeFactIds: ['burialPlace'],
    targetEventId: '',
    burialDate: build,
    burialPlace: { text: 'New Memorial Park', selectedPlaceId: 'place-2', address: 'Section B' }
});
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(eventOnly.events[0].id, 'buri-event-1');
assert.equal(eventOnly.events[0].placeId, 'place-2');
assert.equal(eventOnly.events[0].address, 'Section B');
assert.equal(eventOnly.death.burialPlaceId, 'place-2');
assert.equal(eventOnly.death.burialAddress, 'Section B');

// 4. Intentional removal clears both death.burial* and removes BURI event
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.events.filter(e => e.gedcomTag === 'BURI').length, 0);
assert.equal(eventOnly.death.burialPlaceId, null);
assert.equal(eventOnly.death.burialPlaceText, '');
assert.equal(eventOnly.death.burialAddress, '');

// 5. Legacy death-field-only burial still works and Profile setter stays synced with BURI event
const deathOnly = {
    id: 'person-death-only',
    projectId: 'p1',
    names: { first: 'Bob', last: 'Legacy' },
    gender: 'male',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: { ...emptyGenealogyDate(), burialPlaceId: 'place-1', burialPlaceText: 'Old Cemetery, Northside', burialAddress: 'Row 2' },
    profile: {},
    events: [],
    attributes: []
};
sampleData.people.push(deathOnly);
assert.deepEqual(addPersonAddedFactsFromPerson(deathOnly), ['burialPlace']);
assert.equal(editPersonFormValues(deathOnly).burialPlace, 'Old Cemetery, Northside');
assert.equal(peopleProfileDetailsFor(deathOnly).burialPlace, 'Old Cemetery, Northside');
const profileProxy = peopleProfileDetailsFor(deathOnly);
profileProxy.burialPlace = { text: 'New Memorial Park', selectedPlaceId: 'place-2', address: 'Gate 3' };
assert.equal(deathOnly.death.burialPlaceId, 'place-2');
assert.equal(deathOnly.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(deathOnly.events[0].placeId, 'place-2');
assert.equal(deathOnly.events[0].address, 'Gate 3');
assert.equal(Object.hasOwn(deathOnly.events[0], 'notes'), false);

// 6. Conflicting and multiple pre-existing burial records are never silently overwritten or bulk-deleted
const multiBurial = {
    id: 'person-multi-burial',
    projectId: 'p1',
    names: { first: 'Clara', last: 'Multi' },
    gender: 'female',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: emptyGenealogyDate(),
    profile: {},
    events: [
        { id: 'buri-1', gedcomTag: 'BURI', date: null, placeId: 'place-1', placeText: 'Old Cemetery, Northside', address: '' },
        { id: 'buri-2', gedcomTag: 'BURI', date: null, placeId: 'place-2', placeText: 'New Memorial Park', address: '' }
    ],
    attributes: []
};
sampleData.people.push(multiBurial);
sampleData.sourceLinks.push(
    { id: 'sl-multi-1', projectId: 'p1', sourceId: 'src-1', targetType: 'event', targetId: 'event-buri-1' },
    { id: 'sl-multi-2', projectId: 'p1', sourceId: 'src-1', targetType: 'event', targetId: 'event-buri-2' }
);
assert.deepEqual(addPersonAddedFactsFromPerson(multiBurial), []);
assert.equal(editPersonFormValues(multiBurial).burialPlace, '');
assert.equal(peopleProfileDetailsFor(multiBurial).burialPlace, 'Old Cemetery, Northside; New Memorial Park');
assert.equal(peopleTableColumnValue('burialPlace', { id: multiBurial.id, gender: 'female', living: 'Deceased' }, multiBurial, null),
    'Old Cemetery, Northside; New Memorial Park');

// Unrelated Edit Person save leaves BOTH BURI events and BOTH evidence links intact
readAddPersonModalValue = selector => ({
    '#addPersonGender': 'Female',
    '#addPersonLivingStatus': 'Deceased',
    '#addPersonFirstName': 'Clara Updated',
    '#addPersonLastName': 'Multi'
})[selector] || '';
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
sampleData.events = buildSampleEvents();
saveEditPersonModalValues(multiBurial.id);
assert.equal(multiBurial.names.first, 'Clara Updated');
assert.equal(multiBurial.events.filter(e => e.gedcomTag === 'BURI').length, 2);
assert.ok(sampleData.sourceLinks.some(l => l.targetId === 'event-buri-1'));
assert.ok(sampleData.sourceLinks.some(l => l.targetId === 'event-buri-2'));

// Targeted Timeline removal deletes ONLY the targeted BURI event and preserves the other + its evidence
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: 'buri-2' });
saveEditPersonModalValues(multiBurial.id);
assert.equal(multiBurial.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(multiBurial.events[0].id, 'buri-1');
assert.ok(sampleData.sourceLinks.some(l => l.targetId === 'event-buri-1'));

// Conflicting death.burialPlaceId vs single BURI.placeId is protected on normal save & Profile setter
const conflictPerson = {
    id: 'person-conflict',
    projectId: 'p1',
    names: { first: 'Dan', last: 'Conflict' },
    gender: 'male',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: { ...emptyGenealogyDate(), burialPlaceId: 'place-1', burialPlaceText: 'Old Cemetery, Northside', burialAddress: '' },
    profile: {},
    events: [
        { id: 'buri-conflict-1', gedcomTag: 'BURI', date: null, placeId: 'place-2', placeText: 'New Memorial Park', address: '' }
    ],
    attributes: []
};
sampleData.people.push(conflictPerson);
assert.equal(peopleProfileDetailsFor(conflictPerson).burialPlace, 'New Memorial Park; Old Cemetery, Northside');
assert.deepEqual(addPersonAddedFactsFromPerson(conflictPerson), []);
peopleProfileDetailsFor(conflictPerson).burialPlace = { text: 'Ignored', selectedPlaceId: 'place-1', address: '' };
assert.equal(conflictPerson.events[0].placeId, 'place-2');
assert.equal(conflictPerson.death.burialPlaceId, 'place-1');
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
saveEditPersonModalValues(conflictPerson.id);
assert.equal(conflictPerson.events[0].placeId, 'place-2');
assert.equal(conflictPerson.death.burialPlaceId, 'place-1');
`, context);

console.log('Edit Person, Timeline, Profile, and Directory burial consistency passed.');
