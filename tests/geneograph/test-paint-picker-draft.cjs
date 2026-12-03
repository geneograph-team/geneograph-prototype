'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const core = read('geneograph-editor-core.js');
const sidebar = read('geneograph-sidebar.js');
const slice = (source, first, next) => {
    const start = source.indexOf('function ' + first), end = source.indexOf('function ' + next, start + 1);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
};
const source = slice(core, 'normalizeGeneoHexColor(', 'normalizeGeneoPaint(')
    + slice(sidebar, 'geneoPaintTargetKey(', 'geneoBulkPaintValue(')
    + slice(sidebar, 'createGeneoPaintDraft(', 'updateGeneoPaintDraft(');
new Function('assert', 'structuredClone', source + `
const state = { activeModule: 'Geneograph' };
const currentProjectId = () => 'project';
const diagram = { nodes: [
    { id: 'a', appearance: { fill: { color: '#112233', opacity: 25, enabled: true }, paintOverrides: { fill: false } } },
    { id: 'b', appearance: { fill: { color: '#445566', opacity: 70, enabled: false }, paintOverrides: { fill: true } } }
] };
let selected = [...diagram.nodes], history = [], touches = 0, syncs = 0;
const selectedGeneographDiagram = () => diagram;
const geneoSnapshot = () => JSON.stringify(diagram);
const geneoPaintOverrideState = () => false;
const geneoBulkPaintValue = (_, item) => item.appearance.fill;
const geneoApplyBulkPaintChanges = (target, changes) => target.items.forEach(item => {
    Object.assign(item.appearance.fill, changes);
    item.appearance.paintOverrides.fill = true;
});
const geneoPushHistorySnapshot = value => history.push(value);
const touchGeneographBoard = () => { touches++; };
const syncGeneoPaintUi = () => { syncs++; };
const resolve = () => ({ scope: 'node-multi', id: '', property: 'fill', items: selected,
    paint: { color: '#FFFFFF', opacity: 100, enabled: true },
    mixed: { color: true, opacity: true, enabled: true },
    defaultPaint: { color: '#FFFFFF', opacity: 100, enabled: true },
    supportsOpacity: true, supportsNone: true, resettable: false });
let target = resolve();
let draft = createGeneoPaintDraft(target);
const before = geneoSnapshot();
stageGeneoPaintDraft(draft, { color: '#ABC' });
stageGeneoPaintDraft(draft, { opacity: 55 });
stageGeneoPaintDraft(draft, { enabled: false });
assert.equal(geneoSnapshot(), before, 'staging does not edit any record');
assert.equal(history.length, 0);
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), true);
assert.equal(commitGeneoPaintDraft(draft, target), true);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill),
    [{ color: '#AABBCC', opacity: 55, enabled: false }, { color: '#AABBCC', opacity: 55, enabled: false }]);
assert.deepEqual(history, [before]);
assert.equal(touches, 1);
assert.equal(syncs, 1);
diagram.nodes = JSON.parse(history[0]).nodes;
selected = [...diagram.nodes];
target = resolve();
draft = createGeneoPaintDraft(target);
stageGeneoPaintDraft(draft, { color: '#112233' });
assert.equal(commitGeneoPaintDraft(draft, target), true);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill.opacity), [25, 70]);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill.enabled), [true, false]);
assert.equal(diagram.nodes[0].appearance.paintOverrides.fill, false);
assert.equal(history.length, 2);
draft = createGeneoPaintDraft(resolve());
selected = [diagram.nodes[0]];
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), false);
selected = [...diagram.nodes];
draft = createGeneoPaintDraft(resolve());
diagram.nodes[0].appearance.fill.opacity = 88;
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), false);
assert.equal(history.length, 2);
`)(assert, structuredClone);
console.log('Detached board bulk draft: mixed fields, staged removal, one history entry, unchanged inheritance and stale targets passed.');
const notes = fs.readFileSync(path.join(__dirname, '../../src/modules/notes/notes-model.js'), 'utf8');
new Function('assert', slice(notes, 'bindRichTextColorPickers(', 'createRichTextQuill(') + `
let opened, content = { ops: [{ insert: 'abcdef' }] }, format = {}, selection = { index: 1, length: 3 };
let history = 0, applied = [], saved;
const geneoPaintRuntime = {};
const t = value => value;
const closeGeneoPaintPopover = () => {};
const openGeneoDraftColorPicker = options => { opened = options; };
const makePicker = () => {
    const opener = { isConnected: true, listeners: {}, setAttribute() {},
        addEventListener(type, handler) { this.listeners[type] = handler; } };
    return { opener, querySelector: () => opener,
        querySelectorAll: () => [{ dataset: { value: '#112233' } }, { dataset: { value: '#445566' } }, { dataset: {} }] };
};
const pickers = { '.ql-picker.ql-color': makePicker(), '.ql-picker.ql-background': makePicker() };
const toolbar = { id: 'toolbar', querySelector: selector => pickers[selector] };
const instance = { root: { isConnected: true }, getSelection: () => selection,
    getFormat: () => format, getContents: () => content,
    getModule: () => ({ cutoff: () => history++ }),
    setSelection: (...args) => { saved = args; },
    format: (...args) => applied.push(args) };
bindRichTextColorPickers(instance, toolbar);
const event = { preventDefault() {}, stopImmediatePropagation() {} };
pickers['.ql-picker.ql-color'].opener.listeners.click(event);
assert.deepEqual(opened.palette.map(item => item.color), ['#112233', '#445566']);
assert.equal(opened.resetActive, true);
assert.equal(applied.length, 0);
opened.onApply('#112233');
assert.deepEqual(saved, [1, 3, 'silent']);
assert.deepEqual(applied, [['color', '#112233', 'user']]);
assert.equal(history, 2);
pickers['.ql-picker.ql-background'].opener.listeners.click(event);
content = { ops: [{ insert: 'changed' }] };
assert.equal(opened.isCurrent(), false);
opened.onApply(false);
assert.equal(applied.length, 1);
pickers['.ql-picker.ql-background'].opener.listeners.click(event);
selection = null;
opened.onApply(false);
assert.deepEqual(applied[1], ['background', false, 'user']);
`)(assert);
console.log('Rich-text adapter preserves palette, selected range, one format operation and stale-content protection.');
