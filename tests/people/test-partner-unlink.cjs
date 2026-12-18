'use strict';

// Removing a partner relationship: dialog context and names, the confirmed request and
// the family records afterwards (#982).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('./relationship-files.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const button = () => ({ disabled: true, listeners: {}, addEventListener(type, run) { this.listeners[type] = run; } });
const dialog = { html: '', confirm: null, radios: [], toasts: [], commits: [], closed: 0, managers: [], refreshed: [] };
const context = installI18n(vm.createContext({
    console,
    dialog,
    state: { language: 'en' },
    sampleData: { people: [], families: [] },
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    currentProjectId: () => 'p',
    modalBackdrop: {
        beforeClose: null,
        querySelector: selector => selector.includes(':checked')
            ? dialog.radios.find(radio => radio.checked) || null : dialog.confirm,
        querySelectorAll: () => dialog.radios
    }
}));
vm.runInContext("function getPerson(id) { return sampleData.people.find(person => person.id === id); }", context);
for (const file of ['shared/person-name-helpers.js', 'shared/relationships.js', 'modules/people/relationships.js',
    'shared/parentage-rules.js', ...relationshipFiles.files('relationship-editor').map(file => file + '.js')])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext(`
showToast = text => dialog.toasts.push(text);
closeModal = () => { dialog.closed++; };
openModal = html =>
{
    dialog.html = html;
    modalBackdrop.beforeClose = null;
};
openNestedModal = html =>
{
    dialog.nested++;
    openModal(html);
};
removeAddPersonRelationshipCard = familyId => dialog.removedCards.push([familyId, dialog.refreshed.length]);
openManageRelationshipsModal = (...args) => dialog.managers.push(args);
commitFamilyMutation = (...args) => dialog.commits.push(args);
refreshAfterRelationshipChange = (...args) => dialog.refreshed.push(args);
`, context);

function reset(children = [])
{
    const person = (id, first, projectId = 'p') => ({ id, projectId, names: { first, last: 'Example' } });
    context.sampleData.people = [person('a', 'Anna'), person('b', 'Борис'), person('e', 'Eve'),
        person('c', 'Carl'), person('d', 'Dora'), person('x', 'Other', 'q')];
    const family = (id, a, b, childIds, parentChildTypes) => ({ id, projectId: 'p', type: 'family',
        partnerAId: a, partnerBId: b, partnerARoleHint: 'WIFE', partnerBRoleHint: 'HUSB', childIds, parentChildTypes,
        relationshipType: 'Married', relationshipStatus: 'active', events: [{ id: id + '-marriage', gedcomTag: 'MARR' }],
        attributes: [], notes: ['note'], citations: [{ id: 'cite' }], mediaIds: [] });
    const types = {};
    for (const child of children)
    {
        types['a|' + child] = child === 'c' ? 'Biological' : 'Adoptive';
        types['b|' + child] = child === 'c' ? 'Step' : 'Guardian';
    }
    context.sampleData.families = [family('couple', 'a', 'b', [...children], types),
        family('other', 'a', 'e', [], {})];
    Object.assign(dialog, { nested: 0, removedCards: [], html: '', radios: [], toasts: [], commits: [], closed: 0, managers: [], refreshed: [] });
}

function open(raw = {})
{
    dialog.confirm = button();
    const openModal = context.openModal;
    context.openModal = html =>
    {
        openModal(html);
        dialog.confirm.disabled = /data-confirm-unlink-relationship disabled/.test(html);
        dialog.radios = [...html.matchAll(/name="unlinkKeepChildrenWith" value="([^"]*)"/g)]
            .map(match => ({ ...button(), value: match[1], checked: false }));
    };
    context.openUnlinkRelationshipModal({ kind: 'partner', personId: 'b', relatedPersonId: 'a', familyId: 'couple', ...raw });
    context.openModal = openModal;
}
function choose(id)
{
    for (const radio of dialog.radios) radio.checked = radio.value === id;
    dialog.radios.find(radio => radio.checked).listeners.change();
}
const snapshot = () => JSON.stringify(context.sampleData);
const couple = () => context.sampleData.families.find(family => family.id === 'couple');
const plain = value => JSON.parse(JSON.stringify(value));

// Both partners come from the family, whichever side the dialog opens from, and are named in both languages.
for (const language of ['en', 'ru'])
    for (const [personId, relatedPersonId] of [['a', 'b'], ['b', 'a']])
    {
        reset(['c', 'd']);
        context.state.language = language;
        const before = snapshot();
        open({ personId, relatedPersonId });
        const warning = dialog.html.match(/unlink-relationship-warning[^>]*>([\s\S]*?)<\/div>/)[1];
        assert(warning.includes('Anna Example') && warning.includes('Борис Example'), language + ' warning names');
        const labels = [...dialog.html.matchAll(/unlink-relationship-option">[\s\S]*?<span[^>]*>([^<]*)</g)].map(match => match[1]);
        assert.equal(labels.length, 2);
        assert(labels[0].includes('Anna Example') && labels[1].includes('Борис Example'), language + ' option names');
        assert.deepEqual(dialog.radios.map(radio => radio.value), ['a', 'b']);
        assert.equal(dialog.confirm.disabled, true, 'children need a parent choice first');
        assert.equal(snapshot(), before, 'opening changes nothing');
    }
context.state.language = 'en';

// No children: only the chosen partnership goes.
reset();
open();
assert.equal(dialog.confirm.disabled, false);
dialog.confirm.listeners.click();
assert.deepEqual(context.sampleData.families.map(family => family.id), ['other']);
assert.equal(context.sampleData.people.length, 6);
assert.deepEqual(plain(dialog.commits), [['p', false, ['a', 'b']]]);
assert.deepEqual(plain(dialog.refreshed), [['b', 'tree']]);
assert.deepEqual(dialog.toasts, []);

// Children stay with either parent, with their types, in the same family record.
for (const [kept, removed, types] of [['a', 'b', ['Biological', 'Adoptive']], ['b', 'a', ['Step', 'Guardian']]])
{
    reset(['c', 'd']);
    const other = JSON.stringify(context.sampleData.families[1]);
    open();
    choose(kept);
    assert.equal(dialog.confirm.disabled, false);
    dialog.confirm.listeners.click();
    const family = couple();
    assert(family, 'record ID survives for linked birth evidence');
    assert.deepEqual([family.partnerAId, family.partnerBId].filter(Boolean), [kept]);
    assert.equal(family[removed === 'a' ? 'partnerARoleHint' : 'partnerBRoleHint'], '');
    assert.equal(family[kept === 'a' ? 'partnerARoleHint' : 'partnerBRoleHint'], kept === 'a' ? 'WIFE' : 'HUSB');
    assert.deepEqual(plain(family.childIds), ['c', 'd']);
    assert.deepEqual(plain(family.parentChildTypes), { [kept + '|c']: types[0], [kept + '|d']: types[1] });
    assert.equal(family.relationshipType, 'Single parent');
    assert.deepEqual(plain(family.events), [], 'the couple events end with the partnership');
    assert.deepEqual(plain([family.notes, family.citations]), [['note'], [{ id: 'cite' }]]);
    assert.equal(JSON.stringify(context.sampleData.families[1]), other, 'unrelated partnership unchanged');
    assert.equal(context.sampleData.families.length, 2);
}

// A recorded child count stays with the children; the dialog says what evidence and records go (#1033).
reset(['c']);
couple().events.push({ id: 'count', gedcomTag: 'NCHI', description: '1' });
context.sampleData.notes = [{ id: 'n', projectId: 'p', linkedEventIds: ['event-couple-couple-marriage'] }];
context.sampleData.archiveFiles = [{ id: 'f', projectId: 'p', linkedEventIds: ['event-couple-couple-marriage'] },
    { id: 'g', projectId: 'q', linkedEventIds: ['event-couple-couple-marriage'] }];
context.sampleData.sourceLinks = [{ id: 's', projectId: 'p', sourceId: 'src', targetType: 'event', targetId: 'event-couple-count' }];
open();
assert.ok(dialog.html.includes('2 linked files, notes or source citations will lose that link'), 'the child count keeps its citation');
assert.equal(dialog.html.includes('own notes, citations and media'), false, 'the record stays with the children');
choose('a');
dialog.confirm.listeners.click();
assert.deepEqual(plain(couple().events), [{ id: 'count', gedcomTag: 'NCHI', description: '1' }]);
reset();
context.sampleData.notes = [];
context.sampleData.archiveFiles = [];
context.sampleData.sourceLinks = [];
open();
assert.ok(dialog.html.includes('The family’s own notes, citations and media are removed with it.'));
assert.equal(dialog.html.includes('lose that link'), false);
delete context.sampleData.notes;
delete context.sampleData.archiveFiles;
delete context.sampleData.sourceLinks;

// A missing or foreign parent choice is refused.
for (const value of ['', 'e'])
{
    reset(['c']);
    const before = snapshot();
    const result = context.unlinkPartnerRelationship({ personAId: 'a', personBId: 'b', familyId: 'couple', keepChildrenWithParentId: value });
    assert.equal(result.ok, false);
    assert.equal(result.message, 'Choose which parent should keep the children.');
    assert.equal(snapshot(), before);
}

// The same person on both sides is refused before anything is looked up.
reset(['c']);
const beforeSelf = snapshot();
const selfResult = context.unlinkPartnerRelationship({ personAId: 'a', personBId: 'a', familyId: 'couple', keepChildrenWithParentId: 'a' });
assert.equal(selfResult.ok, false);
assert.equal(snapshot(), beforeSelf);

// The dialog does not open for a wrong family, a lost partner or a partner from another project.
for (const prepare of [
    () => ({ familyId: 'other' }),
    () => { context.sampleData.people = context.sampleData.people.filter(person => person.id !== 'a'); },
    () => { couple().partnerAId = 'x'; return { relatedPersonId: 'x' }; }
])
{
    reset(['c']);
    const raw = prepare();
    const before = snapshot();
    open(raw);
    assert.equal(dialog.html, '');
    assert.deepEqual(dialog.toasts, ['Relationship record not found.']);
    assert.equal(snapshot(), before);
}

// Records that changed while the dialog was open are left alone, and Manage relationships comes back.
for (const managerReturn of [null, { personId: 'b', sidebarContext: 'people' }])
    for (const change of [() => couple().childIds.push('d'), () => { couple().partnerAId = 'e'; }])
    {
        reset(['c']);
        open({ managerReturn });
        choose('a');
        change();
        const before = snapshot();
        dialog.confirm.listeners.click();
        assert.equal(snapshot(), before);
        assert.deepEqual(dialog.toasts, ['Relationship record not found.']);
        assert.deepEqual([dialog.commits.length, dialog.closed, dialog.managers.length], managerReturn ? [0, 0, 1] : [0, 1, 0]);
    }

// Closing returns to Manage relationships without a change, and so does a removal.
reset(['c']);
const before = snapshot();
open({ managerReturn: { personId: 'b', sidebarContext: 'people' } });
assert.equal(context.modalBackdrop.beforeClose(), false);
assert.equal(dialog.managers.length, 1);
assert.equal(snapshot(), before);
choose('b');
dialog.confirm.listeners.click();
assert.equal(dialog.managers.length, 2);
assert.equal(couple().partnerBId, 'b');

// From Edit person the dialog opens over the editor, and only a removal takes the card out of it.
reset(['c']);
open({ returnToEditor: true });
assert.equal(dialog.nested, 1);
assert.deepEqual(dialog.removedCards, []);
choose('a');
dialog.confirm.listeners.click();
assert.deepEqual(plain(dialog.removedCards), [['couple', 1]], 'after the dialog closed');
reset();
open();
assert.equal(dialog.nested, 0, 'other entry points replace the dialog');

// Unsaved changes in the editor: a removed relationship is not one, anything else still is.
vm.runInContext(read('modules/people/person-editor.js'), context, { filename: 'person-editor.js' });
context.addPersonAttachmentDraftState = {};
const editor = { name: 'Anna', cards: { couple: 'Married', other: 'Partner' } };
const modal = {
    querySelectorAll(selector)
    {
        const cards = Object.entries(editor.cards).map(([relationshipId, value]) => ({ dataset: { relationshipId }, value }));
        if (selector.includes('relationship-card')) return cards;
        return [{ id: 'name', type: 'text', value: editor.name, closest: () => null },
            ...cards.map(card => ({ id: 'type', type: 'select-one', value: card.value, closest: () => card }))];
    }
};
const initial = context.addPersonModalSnapshot(modal);
const changed = () => context.addPersonModalChanged(initial, context.addPersonModalSnapshot(modal));
assert.equal(changed(), false);
editor.cards.couple = 'Divorced';
assert.equal(changed(), true);
delete editor.cards.couple;
assert.equal(changed(), false, 'edits of the removed relationship go with it');
editor.cards.other = 'Married';
assert.equal(changed(), true);
editor.cards.other = 'Partner';
editor.name = 'Anne';
assert.equal(changed(), true, 'other unsaved values still ask before closing');

console.log('Partner removal: names, parent choice, kept records, stale and invalid contexts, return to the editor passed.');
