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
    setTransform() {}, roundRect() {} };
const document = { createElement: () => canvas };
const card = { masked: false, toggleAttribute(name, value) { this.masked = value; } };
const scene = { stage: { insertBefore() {} }, wrap: { clientWidth: 100, clientHeight: 100 },
    cards: new Map([['a', card]]), frame: { request() { requests++; } } };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0 }, sceneVisibility: scene };
const entry = { key: 'a', node: { id: 'a' } };
const camera = { x: 0, y: 0, k: .2 };
const geneoObjectCanvasRuns = () => [{ z: 20, entries: [entry], before: null }];
const geneoDrawFallbackCard = () => { draws++; };
const present = () => geneoPresentObjectCanvases(scene, camera, [entry], new Set(), true);
assert.equal(present(), true);
assert.equal(card.masked, true);
lost = true;
listeners.contextlost();
assert.equal(requests, 1);
assert.equal(present(), false);
assert.equal(canvas.hidden, true);
assert.equal(card.masked, false);
assert.equal(scene.canvasCards.size, 0);
assert.equal(draws, 1);
assert.equal(clears, 1);
lost = false;
listeners.contextrestored();
assert.equal(requests, 2);
assert.equal(present(), true);
assert.equal(card.masked, true);
geneoCanvasRuntime.sceneVisibility = null;
listeners.contextlost();
assert.equal(requests, 2);
`)(assert);

// Bind real route controls and finish the real pointer gesture. No-op and
// canceled gestures must preserve both undo and redo, including at capacity.
new Function('assert', section(controls, 'bindGeneographConnectionSelectionControls', 'bindGeneographConnectorGroups')
    + section(pointer, 'endGeneographObjectDragBody', 'commitGeneoInlineEdit') + `
const initial = { connections: [{ id: 'link', route: { mode: 'auto', waypoints: [] } }] };
const board = { diagram: JSON.parse(JSON.stringify(initial)) };
const geneoHistoryRuntime = { undo: ['old', 'latest'], redo: ['future'] };
const geneoCanvasRuntime = {};
const geneoImageCropRuntime = null;
let geneoPointerState = null, geneoDrawPanPending = false, touched = 0, renders = 0;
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
    refreshGeneographSelection = noop, bindGeneoConnectionContextMenu = noop,
    handleGeneographConnectionClick = noop, geneoRequestSceneVisibility = noop,
    geneoClearAlignmentGuides = noop;
const getGeneographConnection = id => board.diagram.connections.find(c => c.id === id);
const getGeneographNode = () => null;
const selectedGeneographBoard = () => board;
const geneoSnapshot = () => JSON.stringify(board.diagram);
const geneoPushHistorySnapshot = snapshot => {
    geneoHistoryRuntime.undo.push(snapshot);
    geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
};
const geneoEffectiveCanvasTool = () => 'select';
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
handlers['segment-pointerdown'](event);
getGeneographConnection('link').route.waypoints[0].x = 22;
geneoPointerState.moved = true;
finish('pointerup');
assert.equal(touched, 1);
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
assert.equal(renders, 3);
`)(assert);
console.log('Geneograph scene stabilization: context loss and route gesture history passed.');
