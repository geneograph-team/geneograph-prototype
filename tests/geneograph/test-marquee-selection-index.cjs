'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-editor-core.js'), 'utf8');
const start = source.indexOf('function setGeneographSelection(');
const end = source.indexOf('function setGeneographNodeSelection(', start);
assert.ok(start >= 0 && end > start);
new Function('assert', source.slice(start, end) + `
const state = {};
const diagram = {nodes:[{id:'a'},{id:'b'}], connections:[{id:'c'}]};
let current = diagram, scans = 0;
const selectedGeneographDiagram = () => current;
const getGeneographNode = id => { scans++; return current.nodes.find(node => node.id === id); };
const getGeneographConnection = id => { scans++; return current.connections.find(connection => connection.id === id); };
const geneoImageCropRuntime = null;
const indexes = {diagram, nodes:new Set(['a','b']), connections:new Set(['c'])};
setGeneographSelection(['a','b','missing','a'], ['c','missing'], {nodeId:'a', connectionId:'c'}, indexes);
assert.deepEqual(state.selectedGeneoNodeIds, ['a','b']);
assert.deepEqual(state.selectedGeneoConnectionIds, ['c']);
assert.equal(state.selectedGeneoNodeId, 'a');
assert.equal(scans, 0, 'current gesture index avoids per-selected-record scans');
current = {nodes:[{id:'b'}], connections:[]};
setGeneographSelection(['a','b'], ['c'], {}, indexes);
assert.deepEqual(state.selectedGeneoNodeIds, ['b']);
assert.deepEqual(state.selectedGeneoConnectionIds, []);
assert.ok(scans > 0, 'stale diagram index is not used across boards');
`)(assert);
const connectionStart = source.indexOf('function geneoConnectionsIntersectingRect(');
const connectionEnd = source.indexOf('function geneoDrawingWorldPoints(', connectionStart);
assert.ok(connectionStart >= 0 && connectionEnd > connectionStart);
new Function('assert', source.slice(connectionStart, connectionEnd) + `
const diagram = {connections:[{id:'a'}, {id:'b'}, {id:'c'}]};
const tested = [];
const geneoConnectionIntersectsRect = connection => { tested.push(connection.id); return connection.id !== 'b'; };
const geneoFamilyChildBusGroups = () => { throw new Error('not needed'); };
assert.deepEqual(geneoConnectionsIntersectingRect(diagram, {}, new Set(['b','c'])), ['c']);
assert.deepEqual(tested, ['b','c'], 'exact tests apply only to indexed candidates in board order');
`)(assert);
// Ctrl/Meta additive selection: marquee keeps prior selection, modified empty-canvas clicks never clear it.
const controls = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-controls.js'), 'utf8');
assert.match(controls, /const additive = event\.shiftKey \|\| event\.ctrlKey \|\| event\.metaKey;/,
    'Ctrl/Meta marquee is additive in select and temporary (pan) select mode');
assert.match(controls, /if \(event\.ctrlKey \|\| event\.metaKey \|\| event\.shiftKey\)\s*\{\s*return;\s*\}\s*const hadSelection/,
    'modified empty-canvas click preserves existing selection');
assert.match(controls, /\(event\.ctrlKey \|\| event\.metaKey\) && state\.geneoTool === 'pan' && !geneoCtrlSelectPressed/,
    'Ctrl pointerdown in pan mode enters temporary select');
const sceneSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-scene.js'), 'utf8');
const cardStart = sceneSrc.indexOf('function geneoHandleCanvasCardInput(');
const cardEnd = sceneSrc.indexOf('function geneoPresentSceneCards(', cardStart);
new Function('assert', sceneSrc.slice(cardStart, cardEnd) + `
const stage = { contains: () => true };
const card = {};
const actions = new Map([['pointerdown', () => {}]]);
const geneoCardCanvasActions = new Map([[card, actions]]);
let panelNode = { id: 'n1', type: 'person' };
const scene = { canvasCards: new Set(['n1']), stage, nodeById: new Map(), cardOrder: new Map(),
    cards: new Map([['n1', card]]), frame: { flush() {}, request() {} } };
const geneoSceneCurrent = () => scene;
const geneoEffectiveCanvasTool = () => 'select';
const geneoObjectPaintOrder = () => 0;
const geneoPointerToCanvas = () => ({ x: 0, y: 0 });
const geneoPickCanvasCard = () => ({ key: 'n1', node: panelNode });
let direct = false;
const geneoPanelDirectTarget = () => direct;
const make = mods => { const e = { type: 'pointerdown', target: { closest: () => null }, stopped: false, ...mods,
    stopPropagation() { this.stopped = true; }, stopImmediatePropagation() {} }; return e; };
let e = make({ ctrlKey: true }); geneoHandleCanvasCardInput(scene, e);
assert.equal(e.stopped, true, 'Ctrl+pointerdown on Pixi card does not start a marquee behind it');
e = make({}); geneoHandleCanvasCardInput(scene, e);
assert.equal(e.stopped, false, 'unmodified pointerdown keeps existing propagation');
panelNode = { id: 'n1', type: 'panel' };
e = make({ metaKey: true }); geneoHandleCanvasCardInput(scene, e);
assert.equal(e.stopped, false, 'Ctrl/Meta inside panel interior still allows additive marquee');
`)(assert);
const pointer = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-pointer.js'), 'utf8');
const rootStart = pointer.indexOf('function geneoMarqueeRootIds(');
const rootEnd = pointer.indexOf('function moveGeneographObject(', rootStart);
assert.ok(rootStart >= 0 && rootEnd > rootStart);
new Function('assert', pointer.slice(rootStart, rootEnd) + `
const outside = {id:'outside', type:'person'};
const parent = {id:'parent', type:'panel'};
const inner = {id:'inner', type:'panel', parentPanelId:'parent'};
const child = {id:'child', type:'person', parentPanelId:'inner'};
let lookups = 0;
const getGeneographNode = id => { lookups++; return [parent,inner].find(node => node.id === id); };
assert.deepEqual(geneoMarqueeRootIds([child, inner, parent, outside]), ['parent','outside']);
assert.equal(lookups, 0, 'hit ancestors use the local index');
assert.deepEqual(geneoMarqueeRootIds([child, parent]), ['parent']);
assert.equal(lookups, 1, 'unhit intermediate panel still resolves correctly');
`)(assert);
console.log('Geneograph marquee selection uses current-board membership indexes.');
