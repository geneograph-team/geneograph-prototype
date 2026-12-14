'use strict';

// Link indicators (#879): one canvas setting, per-object overrides that can be
// cleared, and the same four states for person cards, place cards and stickies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('./source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const review = read('modules/geneograph/geneograph-tree-review-model.js');
const tree = new Map(), places = new Map(), notes = new Map();
let comparisons = 0;
const context = vm.createContext({
    structuredClone,
    geneoText: key => key,
    emptyGenealogyDate: () => ({ state: 'empty' }),
    normalizeGenealogyDateInput: value => { comparisons++; return value; },
    currentProjectId: () => 'p1',
    acquireProjectReadModel: projectId => projectId,
    projectPeopleIndex: () => ({ eligibleById: tree }),
    resolveGeneographPlace: node => ({ linked: places.has(node.placeRef.id),
        differences: places.get(node.placeRef.id) === node.placeRef.name ? [] : ['name'] }),
    geneoLinkedNote: node => notes.get(node.noteRef.id) || null,
    geneoNoteDifferences: (node, note) => node.text === note.body ? [] : ['content'],
    geneoShadowOverride: value => typeof value === 'boolean' ? value : null,
    normalizeGeneoPaint: value => value,
    geneoNumber: value => value,
    GENEO_STROKE_WIDTH_MIN: 1,
    GENEO_STROKE_WIDTH_MAX: 12,
    GENEO_LINE_PATTERNS: ['solid', 'dashed', 'dotted', 'alternating']
});
vm.runInContext(read('modules/geneograph/geneograph-link-indicator.js')
    + review.slice(review.indexOf('const GENEO_REVIEW_FACTS'), review.indexOf('// Review descriptors'))
    + section(review, 'geneoReviewEqual', 'geneoReviewFactEmpty')
    + section(review, 'geneoReviewFactEquals', 'geneoTreeImportFields'), context);

const node = (type, extra = {}) => ({ id: type, type, appearance: {}, ...extra });
const on = { canvas: { linkIndicators: true } }, off = { canvas: { linkIndicators: false } };
const status = (item, person = null, diagram = on) => context.geneoNodeLinkStatus(item, diagram, person);

// The canvas setting applies until an object overrides it.
const place = node('place', { placeRef: { scope: 'board', name: 'Kyiv' } });
assert.equal(status(place, null, {}), null, 'off when the canvas has no setting');
assert.equal(status(place, null, off), null);
assert.equal(status(place), 'board');
context.geneoSetLinkIndicatorOverride(place, true);
assert.equal(status(place, null, off), 'board', 'an override shows it on a canvas that hides it');
context.geneoSetLinkIndicatorOverride(place, false);
assert.equal(status(place), null);
context.geneoSetLinkIndicatorOverride(place, null);
assert.equal(Object.hasOwn(place.appearance, 'linkIndicator'), false, 'following the canvas stores nothing');
assert.equal(status(place), 'board');
for (const type of ['image', 'text', 'shape', 'panel', 'drawing'])
    assert.equal(status(node(type, { appearance: { linkIndicator: true } })), null, type + ' is never linked');

// The same states on every type.
const linkedPlace = node('place', { placeRef: { scope: 'project', id: 'pl', name: 'Kyiv' } });
assert.equal(status(linkedPlace), 'attention');
places.set('pl', 'Kyiv');
assert.equal(status(linkedPlace), 'linked');
places.set('pl', 'Lviv');
assert.equal(status(linkedPlace), 'differs');

const sticky = node('sticky', { text: 'a' });
assert.equal(status(sticky), 'board');
sticky.noteRef = { scope: 'project', id: 'n' };
assert.equal(status(sticky), 'attention');
notes.set('n', { body: 'a' });
assert.equal(status(sticky), 'linked');
sticky.text = 'b';
assert.equal(status(sticky), 'differs');

const card = node('person');
const facts = () => ({ names: { first: 'Luna', last: 'Purrington' }, gender: 'female', livingStatus: 'Unknown',
    birth: { state: 'known', first: { year: 1874 }, placeId: 'pl', placeText: 'Kyiv' }, death: { state: 'empty' } });
const person = { id: 'bp', ...facts() };
assert.equal(status(card, person), 'board');
person.treePersonId = 't';
assert.equal(status(card, person), 'attention', 'a missing or deleted Tree person');
tree.set('t', { id: 't', ...facts(), events: [{ id: 'e' }] });
assert.equal(status(card, person), 'linked', 'only the reviewed facts are compared');
const compared = comparisons;
status(card, person);
assert.equal(comparisons, compared, 'unchanged records are not compared again');
tree.get('t').birth.first.year = 1875;
assert.equal(status(card, person), 'differs', 'an edit in Family Tree is noticed');
person.birth.first.year = 1875;
assert.equal(status(card, person), 'linked', 'an edit on the canvas is noticed');
person.names.maiden = 'Gray';
assert.equal(status(card, person), 'differs');

// Every state has words of its own on every type.
for (const type of ['person', 'place', 'sticky'])
    assert.equal(new Set(['board', 'linked', 'differs', 'attention']
        .map(value => context.geneoLinkStatusLabel(node(type), value))).size, 4);

// Saved records keep a boolean override on linkable objects only.
vm.runInContext(section(read('modules/geneograph/geneograph-board-records.js'), 'geneoAppearance', 'normalizeGeneographPlaceRef'), context);
const saved = (type, linkIndicator) => context.geneoAppearance({ linkIndicator, strokeWidth: 1 }, { strokeWidth: 1 }, type);
for (const value of [true, false]) assert.equal(saved('place', value).linkIndicator, value);
assert.equal(Object.hasOwn(saved('place', null), 'linkIndicator'), false);
assert.equal(Object.hasOwn(saved('shape', true), 'linkIndicator'), false);
console.log('Link indicators: canvas default, overrides, shared states, cached person comparison and saved records passed.');
