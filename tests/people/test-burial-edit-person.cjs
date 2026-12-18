'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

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
    assert, structuredClone, console,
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
    resolvePlaceAssignment: () => ({ placeId: null, placeText: '', address: '' }),
    placeLocalizedDisplayText: place => String(place?.name ?? ''),
    clearNamedPersonPlaceholderRole: () => {},
    normalizeLivingStatus: value => value || 'Unknown',
    savePersonRelationshipBlock: () => {},
    applyAddPersonAttachmentDrafts: () => {},
    closeModal: () => {},
    showToast: () => {},
    render: () => {},
    renderActiveModulePreservingView: () => {},
    recordProjectActivity: () => {},
    withActivitySuppression: apply => apply(),
    notifyProjectInsightsDirty: () => {}
});
installI18n(context);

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

// 1. Canonical BURI event (place-only without date) drives Edit Person, Profile, and People directory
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
assert.equal(cardHtml.includes('value="Plot 4"'), true);
assert.equal(/burial[^"]*note/i.test(cardHtml), false);

// 2. Unrelated Edit Person save (changing only first name) preserves BURI event id, address, and evidence links without writing death.burial*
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
assert.equal(eventOnly.events[0].placeId, 'place-1');
assert.equal(eventOnly.events[0].address, 'Plot 4');
assert.equal(Object.hasOwn(eventOnly.events[0], 'notes'), false);
assert.equal(Object.hasOwn(eventOnly.death, 'burialPlaceId'), false);
assert.equal(Object.hasOwn(eventOnly.death, 'burialPlaceText'), false);
assert.equal(Object.hasOwn(eventOnly.death, 'burialAddress'), false);
assert.equal(sampleData.sourceLinks.length, 1);
assert.equal(sampleData.sourceLinks[0].targetId, 'event-buri-event-1');
assert.deepEqual(sampleData.notes[0].linkedEventIds, ['event-buri-event-1']);

// 3. Intentional burial edit updates existing BURI event in place without retired death fields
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
assert.equal(Object.hasOwn(eventOnly.death, 'burialPlaceId'), false);

// 4. Intentional removal removes the BURI event cleanly
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.events.filter(e => e.gedcomTag === 'BURI').length, 0);

// Records with only notes, sources or media, and recorded "Unknown" values, survive an
// unrelated save; removing a card removes only the record it showed (#1032).
const evidenceOnly = {
    id: 'person-evidence-only', projectId: 'p1', names: { first: 'Eva', last: 'Sample' }, gender: 'female',
    livingStatus: 'Deceased', birth: emptyGenealogyDate(), death: { ...emptyGenealogyDate(), cause: 'Unknown' },
    profile: {},
    events: [
        { id: 'bapm-1', gedcomTag: 'BAPM', date: null, placeId: null, placeText: '', citations: ['cite'], notes: 'Parish register' },
        { id: 'bapm-2', gedcomTag: 'BAPM', date: build, placeId: null, placeText: '', citations: [] }
    ],
    attributes: [
        { id: 'reli-1', tag: 'RELI', value: '', citations: ['cite'] },
        { id: 'reli-2', tag: 'RELI', value: 'Quaker', citations: [] }
    ]
};
sampleData.people.push(evidenceOnly);
sampleData.notes.push({ id: 'n-2', projectId: 'p1', title: 'Baptism', body: '', linkedEventIds: ['event-bapm-1'], linkedPersonIds: [] });
const shownFacts = addPersonAddedFactsFromPerson(evidenceOnly);
assert.deepEqual(['causeOfDeath', 'religion', 'baptism'].filter(id => shownFacts.includes(id)), ['causeOfDeath', 'religion', 'baptism']);
assert.equal(editPersonFormValues(evidenceOnly).deathReason, 'Unknown');
applyAddPersonAdditionalFacts(evidenceOnly, { activeFactIds: shownFacts, deathReason: 'Unknown', religion: '',
    baptism: { place: { text: '', selectedPlaceId: '' }, date: emptyGenealogyDate() } });
assert.equal(evidenceOnly.death.cause, 'Unknown');
assert.deepEqual(evidenceOnly.events.map(event => event.id), ['bapm-1', 'bapm-2']);
assert.deepEqual(evidenceOnly.events[0].citations, ['cite']);
assert.deepEqual(evidenceOnly.attributes.map(record => record.id), ['reli-1', 'reli-2']);
sampleData.events = buildSampleEvents();
rebuildSampleEventsAndPruneSourceLinks();
assert.deepEqual(sampleData.notes.find(note => note.id === 'n-2').linkedEventIds, ['event-bapm-1']);
applyAddPersonAdditionalFacts(evidenceOnly, { activeFactIds: shownFacts.filter(id => !['religion', 'baptism'].includes(id)),
    deathReason: 'Unknown' });
assert.deepEqual(evidenceOnly.events.map(event => event.id), ['bapm-2']);
assert.deepEqual(evidenceOnly.attributes.map(record => record.id), ['reli-2']);

// A person saved as Living has no death date; Unknown keeps the recorded one.
const statusFields = readAddPersonModalValue;
eventOnly.death = { ...build, placeId: null, placeText: '', address: '', cause: 'Fever' };
readAddPersonModalValue = selector => selector === '#addPersonLivingStatus' ? 'Unknown' : statusFields(selector);
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.death.date, build.date);
readAddPersonModalValue = selector => selector === '#addPersonLivingStatus' ? 'Living' : statusFields(selector);
saveEditPersonModalValues(eventOnly.id);
assert.equal(eventOnly.death.state, 'empty');
assert.equal(eventOnly.death.date, '');
readAddPersonModalValue = statusFields;

// 5. Profile setter creates and updates BURI event directly without writing death.burial*
const profileBurial = {
    id: 'person-profile-burial',
    projectId: 'p1',
    names: { first: 'Bob', last: 'Profile' },
    gender: 'male',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: emptyGenealogyDate(),
    profile: {},
    events: [],
    attributes: []
};
sampleData.people.push(profileBurial);
assert.deepEqual(addPersonAddedFactsFromPerson(profileBurial), []);
const profileProxy = peopleProfileDetailsFor(profileBurial);
assert.equal(profileProxy.burialPlace, '');
profileProxy.burialPlace = { text: 'New Memorial Park', selectedPlaceId: 'place-2', address: 'Gate 3' };
assert.equal(Object.hasOwn(profileBurial.death, 'burialPlaceId'), false);
assert.equal(Object.hasOwn(profileBurial.death, 'burialPlaceText'), false);
assert.equal(Object.hasOwn(profileBurial.death, 'burialAddress'), false);
assert.equal(profileBurial.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(profileBurial.events[0].placeId, 'place-2');
assert.equal(profileBurial.events[0].address, 'Gate 3');
assert.equal(Object.hasOwn(profileBurial.events[0], 'notes'), false);
assert.equal(peopleProfileDetailsFor(profileBurial).burialPlace, 'New Memorial Park');
assert.deepEqual(addPersonAddedFactsFromPerson(profileBurial), ['burialPlace']);

// 6. Pre-existing multiple BURI events remain protected on normal save and delete individually via Timeline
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

// Profile setter refuses to mutate pre-existing multiple BURI events
peopleProfileDetailsFor(multiBurial).burialPlace = { text: 'Ignored', selectedPlaceId: 'place-1', address: '' };
assert.equal(multiBurial.events.filter(e => e.gedcomTag === 'BURI').length, 2);

// Targeted Timeline removal deletes ONLY the targeted BURI event and preserves the other + its evidence
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: 'buri-2' });
saveEditPersonModalValues(multiBurial.id);
assert.equal(multiBurial.events.filter(e => e.gedcomTag === 'BURI').length, 1);
assert.equal(multiBurial.events[0].id, 'buri-1');
assert.ok(sampleData.sourceLinks.some(l => l.targetId === 'event-buri-1'));

// 7. Undated, location-free BURI event with evidence is recognized and preserved across unrelated saves & Profile place clearing
const undatedEvidence = {
    id: 'person-undated-buri',
    projectId: 'p1',
    names: { first: 'Evan', last: 'Evidence' },
    gender: 'male',
    livingStatus: 'Deceased',
    birth: emptyGenealogyDate(),
    death: emptyGenealogyDate(),
    profile: {},
    events: [
        { id: 'buri-undated', gedcomTag: 'BURI', date: null, placeId: null, placeText: '', address: '', importedRestriction: 'locked' }
    ],
    attributes: []
};
sampleData.people.push(undatedEvidence);
sampleData.sourceLinks.push({ id: 'sl-undated', projectId: 'p1', sourceId: 'src-1', targetType: 'event', targetId: 'event-buri-undated' });
sampleData.notes.push({ id: 'n-undated', projectId: 'p1', title: 'Register entry', body: 'Undated burial note', linkedEventIds: ['event-buri-undated'], linkedPersonIds: [undatedEvidence.id] });

assert.deepEqual(addPersonAddedFactsFromPerson(undatedEvidence), ['burialPlace']);

readAddPersonModalValue = selector => ({
    '#addPersonGender': 'Male',
    '#addPersonLivingStatus': 'Deceased',
    '#addPersonFirstName': 'Evan Renamed',
    '#addPersonLastName': 'Evidence'
})[selector] || '';
collectAddPersonAdditionalFacts = () => ({
    activeFactIds: ['burialPlace'],
    targetEventId: '',
    burialDate: emptyGenealogyDate(),
    burialPlace: { text: '', selectedPlaceId: '', address: '' }
});
sampleData.events = buildSampleEvents();
saveEditPersonModalValues(undatedEvidence.id);
assert.equal(undatedEvidence.names.first, 'Evan Renamed');
assert.equal(undatedEvidence.events.length, 1);
assert.equal(undatedEvidence.events[0].id, 'buri-undated');
assert.equal(undatedEvidence.events[0].importedRestriction, 'locked');
assert.ok(sampleData.sourceLinks.some(l => l.targetId === 'event-buri-undated'));
assert.ok(sampleData.notes.find(n => n.id === 'n-undated').linkedEventIds.includes('event-buri-undated'));

// Profile burialPlace setter preserves undated/evidence-linked BURI event when clearing place text
peopleProfileDetailsFor(undatedEvidence).burialPlace = { text: '', selectedPlaceId: '', address: '' };
assert.equal(undatedEvidence.events.length, 1);
assert.equal(undatedEvidence.events[0].id, 'buri-undated');

// Intentional removal of the Burial fact card removes the event cleanly
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
saveEditPersonModalValues(undatedEvidence.id);
assert.equal(undatedEvidence.events.filter(e => e.gedcomTag === 'BURI').length, 0);

// 8. A failed save changes nothing, and a death place is resolved only for a deceased person (#1039)
const atomic = { id: 'person-atomic', projectId: 'p1', names: { first: 'Ann', last: 'Atomic' }, gender: 'female',
    livingStatus: 'Living', birth: emptyGenealogyDate(), death: emptyGenealogyDate(), profile: {}, events: [], attributes: [] };
sampleData.people.push(atomic);
readAddPersonModalValue = selector => ({
    '#addPersonGender': 'Female',
    '#addPersonLivingStatus': 'Living',
    '#addPersonFirstName': 'Changed',
    '#addPersonLastName': 'Atomic'
})[selector] || '';
collectAddPersonAdditionalFacts = () => ({ activeFactIds: [], targetEventId: '' });
let resolvedPlaces = 0;
resolvePlaceAssignment = () =>
{
    resolvedPlaces += 1;
    sampleData.places.push({ id: 'created-' + resolvedPlaces, projectId: 'p1', name: 'Created' });
    return { placeId: 'created-' + resolvedPlaces, placeText: 'Created', address: '' };
};
savePersonRelationshipBlock = () => { throw new Error('Forced failure'); };
let shownError = '';
const showError = showAddPersonDateError;
showAddPersonDateError = message => { shownError = message; };
const quietConsole = console.error;
console.error = () => {};
const atomicBefore = JSON.stringify(sampleData);
saveEditPersonModalValues(atomic.id);
console.error = quietConsole;
assert.equal(resolvedPlaces, 1, 'Only the birth place is resolved for a living person');
assert.equal(JSON.stringify(sampleData), atomicBefore, 'The failed save left every record as it was');
assert.equal(shownError, 'Changes were not saved. Nothing in the project changed.');
savePersonRelationshipBlock = () => {};
saveEditPersonModalValues(atomic.id);
assert.equal(atomic.names.first, 'Changed');
assert.equal(sampleData.places.filter(place => place.id.startsWith('created-')).length, 1);
showAddPersonDateError = showError;
resolvePlaceAssignment = () => ({ placeId: null, placeText: '', address: '' });

// Sample field sessions & authored collision protection in person-form-fields
const sessionOwner = {
    id: 'session-author',
    projectId: 'p1',
    names: { first: 'Archive', last: 'Silver' },
    birth: emptyGenealogyDate(),
    death: emptyGenealogyDate()
};
const placeMarkup = renderPlaceCombobox({
    id: 'testCollisionPlace',
    label: 'Birth place',
    value: 'Archive',
    addressValue: 'Silver Street',
    sampleOwnerKind: 'person',
    sampleOwner: sessionOwner,
    sampleFieldPath: 'birth.placeText'
});
assert.ok(placeMarkup.includes('value="Archive"'), 'renderPlaceCombobox must preserve colliding value without data-source-value mangling');
assert.ok(!placeMarkup.includes('data-source-value='), 'renderPlaceCombobox must use sample field sessions instead of legacy data-source-value');
const nameSession = createPeopleFormFieldSession('person', sessionOwner, 'names.first', 'Archive');
const boundNameControl = { value: 'Archive' };
bindPeopleFormControlSession(boundNameControl, 'person', sessionOwner, 'names.first', 'Archive');
const resolvedUnchanged = readPeopleFormControl(boundNameControl, cleanEditFieldValue);
assert.equal(resolvedUnchanged.value, 'Archive');
assert.equal(resolvedUnchanged.changed, false);
let markedCalls = 0;
markBuiltInSampleFieldAuthored = () => { markedCalls += 1; };
commitPeopleSampleFieldAuthored([{ changed: false, session: { ...nameSession, record: sessionOwner, fieldName: 'names.first' } }]);
assert.equal(markedCalls, 0, 'unchanged save must not mark sample field as authored');
commitPeopleSampleFieldAuthored([{ changed: true, session: { kind: 'place', record: { id: 'place-1' }, fieldName: 'name' } }]);
assert.equal(markedCalls, 0, 'editing person place text must not mark place record authored');
commitPeopleSampleFieldAuthored([{ changed: true, session: { ...nameSession, record: sessionOwner, fieldName: 'names.first' } }]);
assert.equal(markedCalls, 1, 'intentional person field edit must mark sample field authored after commit');
`, context);

console.log('Edit Person, Timeline, Profile, and Directory burial consistency passed.');
