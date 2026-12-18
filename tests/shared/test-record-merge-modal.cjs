/* Shared comparison cards and the record merge dialog (#1041): which value stays
 * by default, what each card says, and how Places turns picks into merge choices. */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('./i18n-test-context.cjs');
const section = require('../geneograph/source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const context = installI18n(vm.createContext({
    console, structuredClone, state: { language: 'en' }, sampleData: {}, currentProjectId: () => 'p1',
    document: { documentElement: { lang: 'en' } },
    icon: new Proxy({}, { get: (_target, name) => `<svg data-icon="${String(name)}"></svg>` })
}), { provenance: false });
for (const file of ['shared/rich-text.js', 'shared/compare-cards.js', 'shared/record-merge-modal.js'])
    vm.runInContext(read(file), context, { filename: file });

const records = [{ id: 'a', name: 'Anna', icon: '' }, { id: 'b', name: '<b>Ann</b>', icon: '' }];
const field = (key, a, b) => ({ key, label: key, texts: { a, b } });
const fields = [field('birth', '1900', '1901'), field('death', '', '1950'), field('gender', 'Female', '')];

// A conflict defaults to the kept record; a value only one side has stays.
assert.deepEqual(plain(context.recordMergePicks(fields, 'a')), { birth: 'a', death: 'b', gender: 'a' });
assert.deepEqual(plain(context.recordMergePicks(fields, 'b')), { birth: 'b', death: 'b', gender: 'a' });
assert.deepEqual(plain(context.recordMergePicks(fields, 'a', { birth: 'b', death: 'a' })), { birth: 'b', death: 'a', gender: 'a' });

// A field may start with a given record's value, until the user picks another.
const preset = [{ ...field('status', 'Living', 'Deceased'), defaultId: 'b' }];
assert.deepEqual(plain(context.recordMergePicks(preset, 'a')), { status: 'b' });
assert.deepEqual(plain(context.recordMergePicks(preset, 'a', { status: 'a' })), { status: 'a' });

// Parts that are added are ticked until left out.
const items = context.renderRecordMergeItems([{ key: 'x', label: '<i>Job', text: 'Baker' }, { key: 'y', label: 'Skill', text: '' }], ['y'], 'Facts', 'Hint');
assert.match(items, /data-merge-item="x" checked[^]*&lt;i&gt;Job[^]*Baker/);
assert.match(items, /data-merge-item="y" >/);
assert.equal(context.renderRecordMergeItems([], [], 'Facts', 'Hint'), '');

const render = (keepId, chosen) => context.renderRecordMergeFields(records, fields,
    { keepId, picks: context.recordMergePicks(fields, keepId, chosen) });
const card = (html, key, id) => html.match(new RegExp(`<button[^>]*data-merge-field="${key}" data-source="${id}"[^]*?</button>`))[0];

let html = render('a');
assert.match(card(html, 'birth', 'a'), /is-selected[^]*aria-pressed="true"/);
assert.doesNotMatch(card(html, 'birth', 'b'), /is-selected|is-changing/, 'The removed record never says it will change');
assert.match(card(html, 'death', 'a'), /is-changing[^]*Will change[^]*Empty[^]*1950/, 'The kept record shows what fills it');
assert.match(html, /data-merge-all="a" aria-pressed="true"/);
assert.doesNotMatch(html, /<b>Ann/);

html = render('a', { gender: 'b' });
assert.match(card(html, 'gender', 'a'), /is-changing[^]*Will be cleared[^]*<s [^]*Female/);
assert.match(card(html, 'gender', 'b'), /is-selected/);
assert.doesNotMatch(html, /data-merge-all="[ab]" aria-pressed="true"/);

// One button for a single row would repeat the row.
assert.doesNotMatch(context.renderRecordMergeFields(records, [fields[0]], { keepId: 'a', picks: { birth: 'a' } }), /data-merge-all/);
assert.match(context.renderRecordMergeFields(records, [], { keepId: 'a', picks: {} }), /no differing values/);

// Places: only differing fields, and an emptied field is cleared instead of filled again.
Object.assign(context, {
    placesText: (key, values) => context.i18nT(`places:${key}`, values),
    placeEditorDisplayedName: (_draft, text) => text,
    normalizePlaceCoordinates: value => value?.coordinates || null,
    validPlaceRadiusMeters: value => value > 0, formatPlaceRadius: value => `${value} m`,
    normalizePlaceMarker: value => value
});
const helpers = read('modules/places/place-record-helpers.js');
vm.runInContext(section(helpers, 'placeMergeValuePresent', 'mergeSavedPlaces'), context);
const editor = read('modules/places/editor.js');
vm.runInContext(section(editor, 'placeMergeFieldText', 'openPlaceMergeModal'), context);
const left = { id: 'l', name: 'Town', alternativeNames: ['T'], coordinates: null };
const right = { id: 'r', name: 'Town', alternativeNames: [], coordinates: { lat: 1, lng: 2 }, marker: { color: '1', icon: '' } };
const differences = plain(context.placeMergeDifferences(left, right));
assert.deepEqual(differences.map(item => item.key), ['coordinates', 'marker']);
assert.deepEqual(differences[0].texts, { l: '', r: '1.000000, 2.000000' });
assert.deepEqual(plain(context.placeMergeChoices(left, right, { coordinates: 'r', marker: 'l' })),
    { coordinates: 'remove', approximateRadiusMeters: 'keep', marker: 'clear' });
assert.deepEqual(plain(context.placeMergeChoices(right, left, { coordinates: 'r', marker: 'l' })),
    { coordinates: 'keep', approximateRadiusMeters: 'keep', marker: 'remove' });

console.log('Record merge dialog: default picks, kept and cleared values, quick choice and Places choices passed.');
