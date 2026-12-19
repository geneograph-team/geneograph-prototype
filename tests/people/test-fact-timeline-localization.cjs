'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const i18next = require(path.join(__dirname, '../../node_modules/i18next'));
const resources = {};
for (const lang of ['en', 'ru'])
{
    resources[lang] = {};
    const dir = path.join(__dirname, '../../locales', lang);
    for (const file of fs.readdirSync(dir))
        if (file.endsWith('.json'))
            resources[lang][file.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
}
const context = vm.createContext({
    assert,
    i18next,
    GENEO_I18N_RESOURCES: resources,
    Intl,
    URL,
    URLSearchParams,
    window: { location: { href: 'http://127.0.0.1/' } },
    document: { title: 'GeneoGraph', documentElement: { lang: 'ru' }, addEventListener() {} },
    state: { language: 'ru', selectedProjectId: 'whiskerfield', selectedPersonId: '' },
    sampleData: { projects: [{ id: 'whiskerfield', meta: { builtInSample: true } }], people: [
        { id: 'wf-silver', projectId: 'whiskerfield', names: { first: 'Silver', last: 'Whiskerfield' } },
        { id: 'wf-luna', projectId: 'whiskerfield', names: { first: 'Luna', last: 'Purrington' } }
    ] },
    icon: { people: '<svg></svg>' },
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    cleanEditFieldValue: value => String(value ?? '').trim(),
    getPerson: id => ({ husband: { gender: 'male' }, wife: { gender: 'female' },
        'burial-person': { events: [{ id: 'burial', date: {} }] } })[id],
    normalizeLivingStatus: value => value || 'Unknown',
    treeProjectViewState: () => ({ focusPersonId: '' }),
    // Form session binding is owned by person-form-fields.js and covered by the People editor suites.
    bindPeopleFormRegionSessions: () => {}
});
const scripts = [...read('index.html').matchAll(/src="(localization\/[^"]+\.js)"/g)].map(match => match[1]);
for (const file of [...scripts, 'shared/genealogy-dates.js', 'shared/person-name-helpers.js',
    'shared/scene-presentation.js', 'shared/date-and-place-fields.js', 'shared/tree-seed-model.js', 'modules/people/person-panel.js',
    'modules/family-tree/tree-view.js', 'modules/people/person-editor.js', 'modules/people/person-repeatable-facts.js'])
    vm.runInContext(read(file), context, { filename: file });
const treeSettings = read('modules/family-tree/tree-settings.js');
vm.runInContext(treeSettings.slice(treeSettings.indexOf('function treeSettingsPersonName('),
    treeSettings.indexOf('function openTreeSettingsModal(')), context);
vm.runInContext('registerBuiltInSampleFieldOriginals(sampleData);', context);

vm.runInContext(`
const imported = { id: 'imported-death', tag: 'FACT', type: 'Death of Spouse' };
importedRelativeDeathFactTypes.set(imported, imported.type);
const originalGetPerson = getPerson;
getPerson = id => id === 'imported-person' ? { attributes: [imported] } : originalGetPerson(id);
const importedEvent = { type: 'customFact', title: imported.type,
    editTarget: { kind: 'attribute', personId: 'imported-person', recordId: imported.id } };
assert.equal(timelineEventTitle(importedEvent, 'imported-person'), 'Смерть супруга или супруги');
state.language = 'en';
assert.equal(timelineEventTitle(importedEvent, 'imported-person'), 'Death of Spouse');
state.language = 'ru';
const authored = { id: 'authored-death', tag: 'FACT', type: 'Death of Spouse' };
getPerson = id => id === 'imported-person' ? { attributes: [imported, authored] } : originalGetPerson(id);
assert.equal(timelineEventTitle({ ...importedEvent, editTarget: { ...importedEvent.editTarget, recordId: authored.id } }, 'imported-person'), 'Death of Spouse');
assert.equal(imported.type, 'Death of Spouse');

const record = { type: 'death', title: 'Death of Spouse', personIds: ['viewer'], relatedPersonIds: ['husband'] };
const before = JSON.stringify(record);
assert.equal(timelineEventTitle(record, 'viewer'), 'Смерть супруга');
assert.equal(timelineEventTitle({ ...record, relatedPersonIds: ['wife'] }, 'viewer'), 'Смерть супруги');
assert.equal(timelineEventTitle({ ...record, relatedPersonIds: [], editTarget: { kind: 'death', personId: 'wife' } }, 'viewer'), 'Смерть супруги');
assert.equal(timelineEventTitle({ ...record, relatedPersonIds: [] }, 'viewer'), 'Смерть супруга или супруги');
assert.equal(timelineEventTitle({ ...record, relatedPersonIds: ['wife', 'husband'] }, 'viewer'), 'Смерть супруга или супруги');
for (const [title, expected] of [['Death of Father', 'Смерть отца'], ['Death of Mother', 'Смерть матери'],
    ['Death of Daughter', 'Смерть дочери'], ['Death of Son', 'Смерть сына'], ['Death of Brother', 'Смерть брата'],
    ['Death of Sister', 'Смерть сестры'], ['Death of Grandmother', 'Смерть бабушки'], ['Death of Relative', 'Смерть родственника']])
    assert.equal(timelineEventTitle({ ...record, title }, 'viewer'), expected);
assert.equal(timelineEventTitle({ type: 'customFact', title: 'Death of Father' }, 'viewer'), 'Death of Father');
assert.equal(timelineEventTitle({ type: 'customFact', title: 'Custom fact' }, 'viewer'), 'Custom fact');
assert.equal(timelineEventTitle({ type: 'death', title: 'Death' }, 'viewer'), 'Смерть');
assert.equal(JSON.stringify(record), before);

const date = emptyGenealogyDate('Exact date');
const dateSnapshot = JSON.stringify(date);
const field = renderGenealogyDateField('burial', i18nT('people:facts.burialDate'), date);
assert.match(field, /Дата погребения/);
assert.match(field, /placeholder="Например, 14 февр. 1915"/);
assert.match(field, /placeholder="Например, 14 февр. 1925"/);
assert.match(field, /aria-label="Изменить сведения: /);
assert.equal(JSON.stringify(date), dateSnapshot);

const card = { id: 'wf-silver', projectId: 'whiskerfield', name: 'Silver Whiskerfield', compactName: 'Silver', first: 'Silver',
    names: sampleData.people[0].names, layoutX: 0, layoutY: 0 };
const cardSnapshot = JSON.stringify(card);
const given = value =>
{
    const markup = renderTreePersonCard(value);
    const match = markup.match(/class="tree-given-name[^"]*"[^>]*>([\\s\\S]*?)<\\/span>/);
    return match ? match[1].replace(/<[^>]*>/g, '').trim() : '';
};
assert.equal(given(card), 'Сильвер');
assert.equal(given({ ...card, id: 'wf-luna', first: 'Luna', name: 'Luna Purrington',
    names: sampleData.people[1].names }), 'Луна');
assert.equal(given({ ...card, first: '', compactName: 'Silver' }), 'Сильвер');
assert.equal(given({ ...card, projectId: undefined }), 'Silver',
    'projection without projectId must not localize even in sample project');
assert.equal(given({ ...card, names: { first: 'Silver', last: 'Whiskerfield' } }), 'Silver',
    'detached card copy matching only by id and strings must not localize');
assert.equal(given({ ...card, id: 'custom', first: 'Élodie', names: { first: 'Élodie' } }), 'Élodie');
assert.equal(given({ ...card, id: 'custom' }), 'Silver');
const samplePerson = sampleData.people[0];
assert.notEqual(treeSettingsPersonName(samplePerson), 'Silver Whiskerfield');
assert.equal(treeSettingsPersonName({ ...samplePerson, id: 'custom' }), 'Silver Whiskerfield');
assert.equal(treeSettingsPersonName({ ...samplePerson, projectId: 'p-user' }), 'Silver Whiskerfield');
assert.equal(treeSettingsPersonName({ ...samplePerson, names: { first: 'Luna', last: 'Whiskerfield' } }), 'Luna Whiskerfield');
assert.equal(given({ ...card, projectId: 'p-user' }), 'Silver');
state.selectedProjectId = 'p-user';
assert.equal(given({ ...card, projectId: undefined }), 'Silver');
assert.equal(given({ ...card, projectId: 'whiskerfield' }), 'Сильвер');
state.selectedProjectId = 'whiskerfield';
assert.equal(given({ ...card, first: 'Luna', names: { first: 'Luna', last: 'Whiskerfield' } }), 'Luna');
assert.match(renderTreePersonCard({ ...card, id: 'custom' }), /aria-label="Silver Whiskerfield/);
state.language = 'en';
assert.equal(given(card), 'Silver');
assert.equal(timelineEventTitle(record, 'viewer'), 'Death of Spouse');
assert.match(renderGenealogyDateField('burial', 'Burial date', date), /placeholder="e.g. 14 Feb 1925"/);
state.language = 'ru';
assert.equal(given(card), 'Сильвер');
assert.equal(JSON.stringify(card), cardSnapshot);
assert.equal(JSON.stringify(date), dateSnapshot);

// Actual insertion entry point with a minimal DOM double. Timeline
// targeted editing must localize an absent card through the same path.
const inserted = {};
const calls = [];
const target = { querySelector: () => null, insertAdjacentHTML() { this.lastElementChild = inserted; } };
const section = { querySelector: selector => selector === '[data-add-person-facts-added]' ? target : null };
const modal = { dataset: {} };
const modalBackdrop = { querySelector: selector => selector === '[data-add-person-facts]' ? section
    : selector === '#addPersonLivingStatus' ? { value: 'Deceased' }
    : selector === '.add-person-modal' ? modal : null };
const CSS = { escape: value => value };
function addPersonFactCardHtml() { return '<div>Burial place</div>'; }
bindGenealogyDateFields = () => calls.push('dates');
bindPlaceComboboxes = () => calls.push('places');
bindNameAffixComboboxes = () => calls.push('names');
updateAddPersonFactSummary = () => {};
updateDeceasedOnlyFactButtons = () => {};
focusAddPersonFactCard = node => { assert.equal(node, inserted); calls.push('focus'); };
applyGenealogyDateToField = () => calls.push('apply');
addPersonFactToModal('burialPlace');
assert.deepEqual(calls, ['dates', 'places', 'names', 'focus']);
calls.length = 0;
focusPersonFactTarget({ kind: 'event', tag: 'BURI', personId: 'burial-person', recordId: 'burial' });
assert.deepEqual(calls, ['dates', 'places', 'names', 'focus', 'apply']);
assert.equal(modal.dataset.targetEventId, 'burial');
`, context);
vm.runInContext(`
// Shared participant wording (#700): names alone, no prefix, colon or people icon in
// the timeline, both perspectives, child name alone.
const peopleById = Object.fromEntries(sampleData.people.map(person => [person.id, person]));
getPerson = id => peopleById[id];
const marriage = { type: 'marriage', projectId: 'whiskerfield', personIds: ['wf-silver', 'wf-luna'] };
for (const lang of ['ru', 'en'])
{
    state.language = lang;
    const withLuna = timelineEventDetail(marriage, 'wf-silver');
    assert.equal(withLuna, peopleDisplayPersonName(peopleById['wf-luna']));
    assert.equal(timelineEventDetail(marriage, 'wf-luna'), peopleDisplayPersonName(peopleById['wf-silver']));
    assert.equal(eventParticipantLabel({ type: 'childBirth', personIds: ['wf-silver'], relatedPersonIds: ['wf-luna'] }, 'wf-silver'),
        peopleDisplayPersonName(peopleById['wf-luna']));
}
state.language = 'ru';

// Undated events follow life order: before a dated death, burial right after death.
const at = year => ({ date: String(year), dateType: 'Exact date', first: { year, month: null, day: null } });
const ordered = sortTimelineEvents([
    { id: 'burial', type: 'burial' }, { id: 'marriage', type: 'marriage' },
    { id: 'spouse-death', type: 'relationship', ...at(1980) }, { id: 'death', type: 'death', ...at(1977) },
    { id: 'birth', type: 'birth', ...at(1890) }, { id: 'child', type: 'childBirth', ...at(1907) }
]).map(event => event.id);
assert.deepEqual(ordered, ['birth', 'child', 'marriage', 'death', 'burial', 'spouse-death']);
`, context);
console.log('Fact editor, date examples, relative timeline titles and Tree name localization passed.');
