'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-pointer.js'), 'utf8');
const sourceSection = require('./source-section.cjs');
const section = (first, next) => sourceSection(source, first, next);
new Function('assert', section('startGeneographObjectDrag', 'geneoPanelDirectTarget')
    + section('endGeneographObjectDragBody', 'commitGeneoInlineEdit') + `
const initial = {nodes:[{id:'n', type:'person', x:0, y:0, width:10, height:10}]};
const board = {diagram: JSON.parse(JSON.stringify(initial))};
const geneoHistoryRuntime = {undo:['old','latest'], redo:['future']};
const geneoCanvasRuntime = {};
const geneoImageCropRuntime = null;
let geneoPointerState = null, geneoDrawPanPending = false;
const getGeneographNode = id => board.diagram.nodes.find(node => node.id === id);
const geneoEffectiveCanvasTool = () => 'select';
const geneoSelectedNodeIdSet = () => new Set(['n']);
const geneoNodeEffectiveLocked = () => false;
const geneoSnapshot = () => JSON.stringify(board.diagram);
const geneoReplaceBoardDiagram = (target, diagram) => { target.diagram = diagram; };
const geneoPointerToCanvas = () => ({x:0,y:0});
const selectedGeneographNodes = () => board.diagram.nodes;
const selectedGeneographConnections = () => [];
const geneoGroupMoveSnapshot = nodes => nodes.map(node => ({...node}));
const geneoConnectionMoveSnapshot = () => [];
const selectedGeneographBoard = () => board;
const geneoRequestSceneVisibility = () => {}, geneoClearAlignmentGuides = () => {};
const geneoEndSceneTranslation = () => {}, geneoWithDiagramIndex = run => run();
const renderGeneographEditorPreserveScroll = () => {};
const geneoPushHistorySnapshot = snapshot => { geneoHistoryRuntime.undo.shift(); geneoHistoryRuntime.undo.push(snapshot); geneoHistoryRuntime.redo = []; };
const requestAnimationFrame = callback => callback();
const touchGeneographBoard = () => {};
const geneoContainingPanelForNode = () => null;
const geneoSceneCurrent = () => null;
const main = {querySelector: () => null};
let previewCleared = 0, panelDraftHidden = 0;
const releasedCaptures = [];
const updateGeneographPencilPreview = () => { previewCleared++; };
const hideGeneographPanelDraftDom = () => { panelDraftHidden++; };
const geneoPanelDraftRect = () => null;
const createGeneographDrawingFromPoints = () => null;
const event = {button:0,pointerId:1,target:{closest:()=>null},preventDefault(){},stopPropagation(){}};
const element = {dataset:{geneoNode:'n'}};
const start = () => startGeneographObjectDrag(event, element);
const end = type => endGeneographObjectDragBody({type,pointerId:1});
start(); end('pointerup');
assert.deepEqual(geneoHistoryRuntime.undo, ['old','latest']);
assert.deepEqual(geneoHistoryRuntime.redo, ['future']);
start(); board.diagram.nodes[0].x = 20; geneoPointerState.moved = true; end('pointercancel');
assert.deepEqual(board.diagram, initial);
assert.deepEqual(geneoHistoryRuntime.undo, ['old','latest']);
assert.deepEqual(geneoHistoryRuntime.redo, ['future']);
start(); board.diagram.nodes[0].x = 20; geneoPointerState.moved = true; end('pointerup');
assert.deepEqual(JSON.parse(geneoHistoryRuntime.undo.at(-1)), initial);
assert.deepEqual(geneoHistoryRuntime.redo, []);
const undoCountBeforeCancel = geneoHistoryRuntime.undo.length;
const diagramBeforeCancel = JSON.parse(JSON.stringify(board.diagram));
geneoPointerState = {
    kind: 'pencil',
    pointerId: 7,
    points: [{x:1,y:1}],
    wrap: {
        hasPointerCapture: id => id === 7,
        releasePointerCapture: id => releasedCaptures.push(id)
    }
};
endGeneographObjectDragBody({type:'pointercancel', pointerId:7});
assert.equal(previewCleared, 1);
assert.deepEqual(releasedCaptures, [7]);
assert.equal(geneoHistoryRuntime.undo.length, undoCountBeforeCancel);
assert.deepEqual(board.diagram, diagramBeforeCancel);
geneoPointerState = {kind:'draw-shape', pointerId:8};
endGeneographObjectDragBody({type:'pointercancel', pointerId:8});
assert.equal(geneoPointerState, null);
geneoPointerState = {kind:'draw-panel', pointerId:9};
endGeneographObjectDragBody({type:'pointercancel', pointerId:9});
assert.equal(panelDraftHidden, 2);
assert.deepEqual(board.diagram, diagramBeforeCancel);
`)(assert);
console.log('Geneograph object gesture history preserves no-op and cancellation.');
