'use strict';

const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = name => geneographFiles.groupSource(name) ?? fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8');
const editor = source('geneograph-editor-view.js');
const controls = source('geneograph-controls.js');
const inspectorContext = controls.slice(controls.indexOf('function bindGeneographConnectionInspectorContext'),
    controls.indexOf('function bindGeneographCanvasObjects(root'));
const canvasObjects = controls.slice(controls.indexOf('function bindGeneographCanvasObjects(root'),
    controls.indexOf('function bindGeneographEditor(root'));
const pointer = source('geneograph-pointer.js');
const contextMenu = pointer.slice(pointer.indexOf('function bindGeneoConnectionContextMenu'),
    pointer.indexOf('\n}', pointer.indexOf('function bindGeneoConnectionContextMenu')) + 2);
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
let layerSelection;
const sidebar = {};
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
    const handlers = new Map();
    inspector.dataset.geneoInspectorConnection = connections.values().next().value;
    inspector.matches = selector => selector === '[data-geneo-inspector-connection]'
        && Boolean(inspector.dataset.geneoInspectorConnection);
    inspector.querySelector = () => null;
    inspector.addEventListener = (type, listener) => handlers.set(type, listener);
    inspector.getBoundingClientRect = () => ({ left: 5, bottom: 50 });
    inspector.dispatch = (type, event) => handlers.get(type)?.({ target: inspector,
        preventDefault() {}, stopPropagation() {}, ...event });
    Object.defineProperty(inspector, 'outerHTML', { set() { this.isConnected = false; inspectorWrites++; makeInspector(); } });
}
const main = { querySelector(selector) { return {
    '[data-geneo-stage]': stage, '.geneo-inspector': inspector, '[data-geneo-canvas-wrap]': wrap
}[selector]; } };
const link = { id: 'link', kind: 'visual' };
const diagram = { connections: [link] };
const board = { diagram };
let nodes = new Set();
let connections = new Set();
makeInspector();
inspector.scrollTop = 17;
let fullRenders = 0;
let boundInspector;
const menus = [];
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
    bindGeneographEditor(root) { boundInspector = root; context.bindGeneographConnectionInspectorContext(root); },
    geneoLayerDrag: null, openGeneographObjectContextMenu(...args) { menus.push(args); },
    renderGeneographEditorPreserveScroll() { fullRenders++; },
    renderGeneographEditorSidebar() {}, bindGeneographSidebarControls() {},
    geneoConnectionDisclosureSelection: new Map(), geneoLayerListHas: () => true,
    syncGeneographLayerListSelection() { layerSelection = [...nodes]; },
    geneoFamilyChildBusGroups: () => ({ byConnection: new Map() }),
    geneoConnectionPoints() {}, geneoEffectiveConnectionStyle() {},
    renderGeneographConnectionSelectionControls: () => ({ segments: 'segment', waypoints: '' }),
    bindGeneographConnectionSelectionControls(root) { assert.equal(root, group); }
});
sidebar.querySelector = selector => selector === '.geneo-sidebar' ? { scrollTop: 12 } : null;
vm.runInContext(inspectorContext + canvasObjects + contextMenu + '\n' + selection
    + '\nrememberGeneographSelection(main.querySelector("[data-geneo-stage]"), selectedGeneographBoard().diagram);', context);

first.focus();
nodes = new Set(['first']);
state.selectedGeneoNodeId = 'first';
context.refreshGeneographSelection('canvasSelection');
assert.equal(first.classList.contains('selected'), true);
assert.deepEqual(layerSelection, ['first'], 'the list rows follow the selection');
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
inspector.dispatch('contextmenu', { clientX: 10, clientY: 20 });
inspector.dispatch('keydown', { key: 'F10', shiftKey: true });
assert.deepEqual(JSON.parse(JSON.stringify(menus)), [
    ['link', 10, 20, 'inspector', ['link']],
    ['link', 25, 50, 'inspector', ['link']]
]);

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

// Hydration can bind a single new article without rebinding the editor.
const cardEvents = new Map();
const cropEvents = new Map();
const crop = { addEventListener: (type, listener) => cropEvents.set(type, listener) };
const article = {
    dataset: { geneoNode: 'mounted' },
    matches: selector => selector === 'article[data-geneo-node]',
    querySelector: () => null,
    querySelectorAll(selector) {
        assert.notEqual(selector, '[data-geneo-node]', 'the article itself is the binding root');
        return selector === '[data-geneo-image-crop-handle]' ? [crop] : [];
    },
    addEventListener(type, listener) { cardEvents.set(type, listener); }
};
context.bindGeneographCanvasObjects(article);
assert.deepEqual([...cardEvents.keys()], ['contextmenu', 'keydown', 'pointerdown', 'click', 'dblclick']);
assert.deepEqual([...cropEvents.keys()], ['keydown']);

// Unified avatar photo-change button contract (all styles, top-right via shared class, avatar-only hover)
const geneoCanvasRenderSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-canvas-render.js'), 'utf8');
const geneoCanvasCss = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/canvas.css'), 'utf8');
assert.ok(geneoCanvasRenderSrc.includes('class="person-photo-edit-button geneo-avatar-action'),
    'Geneograph avatar action reuses shared .person-photo-edit-button top-right style');
assert.ok(!geneoCanvasCss.includes('.geneo-node.selected[data-geneo-canvas-overlay]:hover .geneo-avatar-action'),
    'Geneograph overlay does not reveal avatar action on whole-card hover');
assert.ok(geneoCanvasCss.includes('.geneo-node-person[data-geneo-canvas-overlay]:not([data-geneo-detail="marker"]) .person-avatar.geneo-person-avatar'),
    'Geneograph overlay keeps transparent avatar hit-target box for avatar-only hover');
assert.ok(geneoCanvasCss.includes('.geneo-node-person.selected .geneo-person-avatar:hover > .geneo-avatar-action'),
    'Geneograph reveals avatar action only on avatar hover');

// Saved notes build their class from the item type, so their size rules look unused.
assert.ok(geneoCanvasRenderSrc.includes('geneo-${escapeHtml(') && geneoCanvasRenderSrc.includes(')}-copy'),
    'saved notes build their text class from the item type');
for (const type of ['sticky', 'text'])
    assert.match(geneoCanvasCss, new RegExp('\\.geneo-' + type + '-copy \\{[^}]*font-size: var\\(--geneo-node-font-size'),
        type + ' notes keep their chosen text size on the canvas and in exports');

console.log('Geneograph selection retains cards, connectors, viewport and focus, refreshes the inspector and handles, and falls back on diagram replacement.');
