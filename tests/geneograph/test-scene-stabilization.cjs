'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8');
const section = (source, start, end) => {
    const first = source.indexOf('function ' + start + '(');
    const last = source.indexOf('function ' + end + '(', first);
    assert.ok(first >= 0 && last > first);
    return source.slice(first, last);
};

const scene = read('geneograph-scene.js');
const controls = read('geneograph-controls.js');
const pointer = read('geneograph-pointer.js');

// Exercise actual production functions against a deliberately lost Canvas
// context and check that the DOM stays available until restoration.
new Function('assert', section(scene, 'geneoPrepareViewportCanvas', 'geneoConnectorCanvasPlan')
    + section(scene, 'geneoPresentObjectCanvases', 'geneoSceneNodeEntry') + `
let lost = false, requests = 0, draws = 0, clears = 0;
const listeners = {};
const canvas = { style: {}, hidden: false, getContext: () => context,
    setAttribute() {}, addEventListener(type, handler) { listeners[type] = handler; } };
const context = { isContextLost: () => lost, resetTransform() {}, clearRect() { clears++; },
    setTransform() {}, roundRect() {}, save() {}, restore() {} };
const document = { createElement: () => canvas };
const card = { attributes: new Map(),
    toggleAttribute(name, value) { this.attributes.set(name, Boolean(value)); } };
const scene = { stage: { insertBefore() {} }, wrap: { clientWidth: 100, clientHeight: 100 },
    cards: new Map([['a', card]]), frame: { request() { requests++; } } };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0 }, sceneVisibility: scene };
const entry = { key: 'a', node: { id: 'a' } };
const camera = { x: 0, y: 0, k: .2 };
const geneoObjectCanvasRuns = () => [{ z: 20, entries: [entry], before: null }];
let selection = new Set();
const geneoSelectedNodeIdSet = () => selection;
const getComputedStyle = () => ({ getPropertyValue: () => 'green' });
const geneoDrawFallbackCard = () => { draws++; };
const geneoCanvasObjectDimmed = () => false;
const present = (pinned = new Set()) => geneoPresentObjectCanvases(scene, camera, [entry], pinned, true);
assert.equal(present(), true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), true);
assert.equal(card.attributes.get('data-geneo-canvas-overlay'), false);
assert.equal(present(new Set(['a'])), true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), false);
assert.equal(card.attributes.get('data-geneo-canvas-overlay'), true);
assert.equal(draws, 1, 'unchanged hydration frame reuses object pixels');
selection = new Set(['a']);
assert.equal(present(), true);
assert.equal(draws, 2, 'selection changes invalidate object pixels');
scene.objectGeometryRevision = 1;
assert.equal(present(), true);
assert.equal(draws, 3, 'geometry changes invalidate object pixels');
lost = true;
listeners.contextlost();
assert.equal(requests, 1);
assert.equal(present(), false);
assert.equal(canvas.hidden, true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), false);
assert.equal(card.attributes.get('data-geneo-canvas-overlay'), false);
assert.equal(scene.canvasCards.size, 0);
assert.equal(draws, 3);
assert.equal(clears, 3);
lost = false;
listeners.contextrestored();
assert.equal(requests, 2);
assert.equal(present(), true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), true);
geneoCanvasRuntime.sceneVisibility = null;
listeners.contextlost();
assert.equal(requests, 2);
`)(assert);

const editorView = read('geneograph-editor-view.js');

// Bind real route controls and finish the real pointer gesture. No-op and
// canceled gestures must preserve both undo and redo, including at capacity.
new Function('assert', section(controls, 'bindGeneographConnectionSelectionControls', 'bindGeneographConnectorGroups')
    + section(editorView, 'refreshGeneographRouteInspector', 'rememberGeneographSelection')
    + section(pointer, 'restoreGeneographMarqueeSelection', 'endGeneographObjectDrag')
    + section(pointer, 'endGeneographObjectDragBody', 'commitGeneoInlineEdit') + `
const initial = { connections: [{ id: 'link', route: { mode: 'auto', waypoints: [] } }] };
const board = { diagram: JSON.parse(JSON.stringify(initial)) };
const geneoHistoryRuntime = { undo: ['old', 'latest'], redo: ['future'] };
const geneoCanvasRuntime = { bounds: {left:-100, top:-100, right:100, bottom:100} };
const geneoImageCropRuntime = null;
const marquee = { hidden: false };
const routingControl = { value: 'auto' };
const inspector = { dataset: { geneoInspectorConnection: 'link' },
    querySelector: selector => selector === '[data-geneo-connection-routing]' ? routingControl : null };
const stage = {};
const main = { querySelector: selector => selector === '.geneo-inspector' ? inspector
    : selector === '[data-geneo-stage]' ? stage : marquee };
const state = { geneoView: 'board' };
let restoredSelection;
const selectedGeneographDiagram = () => board.diagram;
const setGeneographSelection = (nodes, connections, primary) => { restoredSelection = {nodes, connections, primary}; };
let geneoPointerState = null, geneoDrawPanPending = false, touched = 0, renders = 0;
const refreshCalls = [];
const handlers = {};
const segment = { dataset: { geneoConnection: 'link', geneoSegment: '1' },
    addEventListener(type, fn) { handlers['segment-' + type] = fn; } };
const waypoint = { dataset: { geneoConnection: 'link', geneoWaypoint: '0' },
    addEventListener(type, fn) { handlers['waypoint-' + type] = fn; } };
const root = { querySelectorAll(selector) {
    return selector === '[data-geneo-waypoint]' ? [waypoint] : selector === '[data-geneo-segment]' ? [segment] : [];
} };
const noop = () => {};
const clearGeneographConnectionClick = noop, selectGeneographConnection = noop,
    refreshGeneographSelection = (source, options) => refreshCalls.push({ source, options }),
    bindGeneoConnectionContextMenu = noop,
    handleGeneographConnectionClick = noop, geneoRequestSceneVisibility = noop,
    geneoClearAlignmentGuides = noop;
const getGeneographConnection = id => board.diagram.connections.find(c => c.id === id);
let movedNode = null;
const getGeneographNode = () => movedNode;
const geneoContainingPanelForNode = () => null;
const selectedGeneographBoard = () => board;
const geneoSnapshot = () => JSON.stringify(board.diagram);
const geneoPushHistorySnapshot = snapshot => {
    geneoHistoryRuntime.undo.push(snapshot);
    geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
};
const geneoEffectiveCanvasTool = () => 'select';
const geneoSceneCurrent = () => ({});
const geneoSelectedConnectionIdSet = () => new Set();
const geneoConnectionPoints = () => [{x:0,y:0},{x:10,y:0},{x:10,y:20},{x:30,y:20}];
const snapGeneographPoint = p => ({...p});
const geneoPointerToCanvas = () => ({x:10,y:10});
const requestAnimationFrame = fn => fn();
const touchGeneographBoard = () => { touched++; };
const renderGeneographEditorPreserveScroll = () => { renders++; };
const event = { button:0, pointerId:1, preventDefault:noop, stopPropagation:noop };
const finish = type => endGeneographObjectDragBody({type, pointerId:1});
const unchangedHistory = () => {
    assert.deepEqual(geneoHistoryRuntime.undo, ['old','latest']);
    assert.deepEqual(geneoHistoryRuntime.redo, ['future']);
};
geneoPointerState = { kind: 'marquee', pointerId: 1, moved: true };
endGeneographObjectDragBody({ type: 'pointerup', pointerId: 2 });
assert.equal(marquee.hidden, false, 'unrelated pointer must not end marquee');
finish('pointerup');
assert.equal(marquee.hidden, true, 'release hides retained marquee');
marquee.hidden = false;
geneoPointerState = { kind: 'marquee', pointerId: 1, moved: true,
    selectionBefore:{diagram:board.diagram, nodes:['a','b'], connections:['link'], nodeId:'a', connectionId:'link', waypoint:2} };
finish('pointercancel');
assert.equal(marquee.hidden, true, 'cancel hides retained marquee');
assert.deepEqual(restoredSelection, {nodes:['a','b'], connections:['link'], primary:{nodeId:'a', connectionId:'link'}});
assert.equal(state.selectedGeneoWaypointIndex, 2);
marquee.hidden = false;
geneoPointerState = { kind: 'marquee', pointerId: 1, moved: false,
    selectionBefore: { diagram: board.diagram, nodes: ['a', 'b'], connections: ['link'], nodeId: 'a', connectionId: 'link', waypoint: 2 } };
assert.equal(cancelGeneographMarquee(), true);
assert.equal(marquee.hidden, true);
assert.deepEqual(refreshCalls.at(-1), { source: 'canvasSelection', options: { force: true } },
    'forced marquee cancel reconciles DOM/SVG/Canvas highlights even when recorded selection is unchanged');
bindGeneographConnectionSelectionControls(root);
handlers['segment-pointerdown'](event);
assert.equal(getGeneographConnection('link').route.mode, 'manual');
unchangedHistory();
endGeneographObjectDragBody({type:'pointerup',pointerId:2});
assert.ok(geneoPointerState, 'unrelated pointer must not finish route edit');
finish('pointerup');
assert.deepEqual(board.diagram, initial);
unchangedHistory();
handlers['segment-pointerdown'](event);
getGeneographConnection('link').route.waypoints[0].x = 22;
geneoPointerState.moved = true;
finish('pointercancel');
assert.deepEqual(board.diagram, initial);
unchangedHistory();
assert.equal(touched, 0);
assert.equal(routingControl.value, 'auto');
handlers['segment-pointerdown'](event);
getGeneographConnection('link').route.waypoints[0].x = 22;
geneoPointerState.moved = true;
finish('pointerup');
assert.equal(touched, 1);
assert.equal(routingControl.value, 'manual', 'live segment commit updates route mode in inspector');
assert.deepEqual(JSON.parse(geneoHistoryRuntime.undo.at(-1)), initial);
assert.equal(geneoHistoryRuntime.undo.length, 2);
assert.deepEqual(geneoHistoryRuntime.redo, []);
const savedUndo = [...geneoHistoryRuntime.undo];
geneoHistoryRuntime.redo = ['waypoint-future'];
handlers['waypoint-pointerdown'](event);
finish('pointerup');
assert.deepEqual(geneoHistoryRuntime.undo, savedUndo);
assert.deepEqual(geneoHistoryRuntime.redo, ['waypoint-future']);
const beforeWaypoint = geneoSnapshot();
handlers['waypoint-pointerdown'](event);
getGeneographConnection('link').route.waypoints[0].y = 44;
geneoPointerState.moved = true;
finish('pointercancel');
assert.equal(geneoSnapshot(), beforeWaypoint);
assert.deepEqual(geneoHistoryRuntime.undo, savedUndo);
assert.deepEqual(geneoHistoryRuntime.redo, ['waypoint-future']);
assert.equal(touched, 1);
assert.equal(renders, 2, 'committing a live route retains the editor; cancel rebuilds the restored diagram');
movedNode = {id:'node', type:'person', x:10, y:20, width:30, height:40, parentPanelId:null};
geneoPointerState = {kind:'move-group', pointerId:1, moved:true, nodeId:'node', nodes:[{id:'node'}], connections:[]};
finish('pointerup');
assert.equal(renders, 2, 'in-bounds single-node movement retains the editor');
assert.equal(touched, 2);
movedNode.x = 90;
geneoPointerState = {kind:'move-group', pointerId:1, moved:true, nodeId:'node', nodes:[{id:'node'}], connections:[]};
finish('pointerup');
assert.equal(renders, 3, 'out-of-bounds movement recomputes the canvas');
movedNode.x = 10;
movedNode.width = 50;
geneoPointerState = {kind:'resize', pointerId:1, moved:true, nodeId:'node'};
finish('pointerup');
assert.equal(renders, 3, 'in-bounds single-node resize retains the editor');
assert.equal(touched, 4);
movedNode.width = 120;
geneoPointerState = {kind:'resize', pointerId:1, moved:true, nodeId:'node'};
finish('pointerup');
assert.equal(renders, 4, 'out-of-bounds resize recomputes the canvas');
`)(assert);
console.log('Geneograph scene stabilization: context loss and route gesture history passed.');
