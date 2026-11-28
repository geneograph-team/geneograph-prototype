'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8');
const editor = source('geneograph-editor-view.js');
const selection = editor.slice(editor.indexOf('const geneoPresentedSelections'),
    editor.indexOf('function renderGeneographEditorPreserveScroll(options'));

const document = { activeElement: null };
function element(dataset = {})
{
    const classes = new Set();
    return {
        dataset, isConnected: true, scrollTop: 0, controls: [],
        classList: { toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
            add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
        closest() { return null; },
        focus() { document.activeElement = this; }
    };
}
const first = element({ geneoNode: 'first' });
const second = element({ geneoNode: 'second' });
const firstContent = { text: 'first card' };
first.content = firstContent;
for (const item of [first, second])
{
    item.insertAdjacentHTML = (_, markup) => item.controls.push({
        markup, remove() { item.controls.splice(item.controls.indexOf(this), 1); }
    });
}
const layer = element({ geneoLayer: 'first' });
const sidebar = { querySelectorAll: () => [layer] };
const hit = element({ geneoConnection: 'link' });
const group = element({ geneoConnectionGroup: 'link' });
group.nextElementSibling = null;
group.querySelector = selector => selector === '.geneo-connection-line'
    ? { insertAdjacentHTML: (_, markup) => group.controls.push({ markup, remove() { group.controls.length = 0; } }) }
    : null;
group.insertAdjacentHTML = () => {};
group.querySelectorAll = () => group.controls.slice();
const bus = element({ geneoFamilyBusGroup: 'link' });
const svg = {
    querySelectorAll(selector) {
        return selector === '[data-geneo-connection-group]' ? [group] : selector === '[data-geneo-family-bus-group]' ? [bus] : [];
    },
    insertBefore() { assert.fail('An already ordered connector should not be moved'); }
};
const stage = {
    querySelector(selector) {
        return selector === '.geneo-connections' ? svg : [first, second].find(item => selector.includes('"' + item.dataset.geneoNode + '"'));
    },
    querySelectorAll(selector) {
        return selector === '[data-geneo-resize]' ? [...first.controls, ...second.controls] : [first, second];
    }
};
const wrap = { scrollLeft: 123, scrollTop: 456 };
let inspector = element();
let inspectorWrites = 0;
function makeInspector()
{
    inspector = element();
    Object.defineProperty(inspector, 'outerHTML', { set() { this.isConnected = false; inspectorWrites++; makeInspector(); } });
}
makeInspector();
inspector.scrollTop = 17;
const main = { querySelector(selector) { return {
    '[data-geneo-stage]': stage, '.geneo-inspector': inspector, '[data-geneo-canvas-wrap]': wrap
}[selector]; } };
const link = { id: 'link', kind: 'visual' };
const diagram = { connections: [link] };
const board = { diagram };
let nodes = new Set();
let connections = new Set();
let fullRenders = 0;
let boundInspector;
let lastInspectorSelection;
const state = {};
const context = vm.createContext({
    document, main, sidebar, state, CSS: { escape: String },
    selectedGeneographBoard: () => board, geneoSelectedNodeIdSet: () => new Set(nodes),
    geneoSelectedConnectionIdSet: () => new Set(connections),
    geneoImageCropRuntime: null, geneoPaintRuntime: {}, closeGeneographObjectContextMenu() {},
    getGeneographNode: id => ({ id }), getGeneographConnection: () => link,
    renderGeneographResizeHandles: node => node.id + '-handles',
    renderGeneographInspector() { lastInspectorSelection = [...nodes, ...connections]; return 'inspector'; },
    localizeUI() {}, bindGeneographEditor(root) { boundInspector = root; },
    renderGeneographEditorPreserveScroll() { fullRenders++; },
    renderGeneographEditorSidebar() {}, bindGeneographSidebarControls() {},
    geneoFamilyChildBusGroups: () => ({ byConnection: new Map() }),
    geneoConnectionPoints() {}, geneoEffectiveConnectionStyle() {},
    renderGeneographConnectionSelectionControls: () => ({ segments: 'segment', waypoints: '' }),
    bindGeneographConnectionSelectionControls(root) { assert.equal(root, group); }
});
sidebar.querySelector = selector => selector === '.geneo-sidebar' ? { scrollTop: 12 } : null;
vm.runInContext(selection + '\nrememberGeneographSelection(main.querySelector("[data-geneo-stage]"), selectedGeneographBoard().diagram);', context);

first.focus();
nodes = new Set(['first']);
state.selectedGeneoNodeId = 'first';
context.refreshGeneographSelection('canvasSelection');
assert.equal(first.classList.contains('selected'), true);
assert.equal(layer.classList.contains('selected'), true);
assert.equal(first.controls[0].markup, 'first-handles');
assert.equal(first.content, firstContent);
assert.equal(document.activeElement, first);
assert.equal(boundInspector, inspector);
assert.equal(inspector.scrollTop, 17);
assert.deepEqual(lastInspectorSelection, ['first']);
context.refreshGeneographSelection('canvasSelection');
assert.equal(inspectorWrites, 1);

nodes.add('second');
context.refreshGeneographSelection('canvasSelection');
assert.equal(second.classList.contains('selected'), true);
assert.equal(first.controls.length, 0);
assert.deepEqual(lastInspectorSelection, ['first', 'second']);

connections.add('link');
state.selectedGeneoConnectionId = 'link';
hit.focus();
context.refreshGeneographSelection('connectionSelection');
assert.equal(group.classList.contains('selected'), true);
assert.equal(bus.classList.contains('selected'), true);
assert.equal(group.controls[0].markup, 'segment');
assert.equal(document.activeElement, hit);

nodes.clear();
connections.clear();
state.selectedGeneoNodeId = null;
state.selectedGeneoConnectionId = null;
context.refreshGeneographSelection('canvasSelection');
assert.equal(first.classList.contains('selected'), false);
assert.equal(second.classList.contains('selected'), false);
assert.equal(bus.classList.contains('selected'), false);
assert.equal(group.controls.length, 0);
assert.deepEqual(lastInspectorSelection, []);
assert.deepEqual(wrap, { scrollLeft: 123, scrollTop: 456 });
assert.equal(fullRenders, 0);
board.diagram = {};
context.refreshGeneographSelection('canvasSelection');
assert.equal(fullRenders, 1);
console.log('Geneograph selection retains cards, connectors, viewport and focus, refreshes the inspector and handles, and falls back on diagram replacement.');
