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
// Modifier resolution must precede scene hit dispatch.
const controls = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-controls.js'), 'utf8');
assert.match(controls, /wrap\?\.addEventListener\('pointerdown', event =>\s*\{\s*geneoPrepareCanvasSelectionPointer\(event\);[\s\S]*?\}, \{ capture: true \}\);/);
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

const pickers = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-pickers.js'), 'utf8');
const slice = (text, first, next) =>
{
    const a = text.indexOf(first), b = text.indexOf(next, a + first.length);
    assert.ok(a >= 0 && b > a, first);
    return text.slice(a, b);
};
const production = [
    slice(source, 'function geneoEffectiveCanvasTool(', 'function normalizeGeneographLayerName('),
    slice(source, 'function geneoSelectedNodeIdSet(', 'function selectedGeneographNodes('),
    slice(source, 'function selectGeneographCanvas(', 'function geneoNodeEffectiveVisible('),
    slice(controls, 'function geneoPrepareCanvasSelectionPointer(', 'function bindGeneographEditor('),
    slice(controls, 'const geneoCardCanvasActions = new WeakMap();', 'function geneoPrepareCanvasSelectionPointer('),
    slice(controls, 'const GENEO_CANVAS_CLICK_DRAG_THRESHOLD', 'function refreshGeneoConnectionToolUi('),
    slice(controls, 'function bindGeneographConnectionSelectionControls(', 'function bindGeneographConnectorGroups('),
    slice(pickers, 'function handleGeneographConnectionClick(', 'function geneoClampFamilyBusRailY('),
    slice(sceneSrc, 'function geneoHandleCanvasCardInput(', 'function geneoPresentSceneCards('),
    slice(pointer, 'function startGeneographObjectDrag(', 'function geneoPanelDirectTarget('),
    slice(pointer, 'function restoreGeneographMarqueeSelection(', 'function cancelGeneographMarquee('),
    'function moveMarquee(event) {\n' + slice(pointer, "    if (geneoPointerState.kind === 'marquee')",
        '    const node = getGeneographNode(geneoPointerState.nodeId);') + '\n}',
    'function finishMarquee(stateBefore, event) {\n' + slice(pointer, "    if (stateBefore.kind === 'marquee')",
        "    if (!stateBefore.moved)") + '\n}'
].join('\n');
new Function('assert', production + `
const board = { id: 'board' };
const nodes = ['a', 'b', 'c', 'photo', 'panel'].map((id, i) => ({
    id, type: id === 'photo' ? 'image' : id === 'panel' ? 'panel' : 'person',
    x: i * 100, y: 0, width: 40, height: 40, visible: true
}));
const diagram = { nodes, connections: ['x', 'y', 'z'].map(id => ({ id })) };
const state = { activeModule: 'Geneograph', geneoView: 'board', geneoTool: 'pan' };
const selectedGeneographBoard = () => board;
const selectedGeneographDiagram = () => diagram;
const getGeneographNode = id => nodes.find(node => node.id === id);
const getGeneographConnection = id => diagram.connections.find(connection => connection.id === id);
const modalBackdrop = { classList: { contains: () => false } };
let geneoCtrlSelectPressed = false, geneoCtrlSelectContext = null, geneoPointerState = null;
let geneoImageCropRuntime = null, geneoImageLastClick = null, edits = 0, clears = 0;
const geneoCanvasRuntime = { suppressNodeClick: false };
const setGeneographConnectionHoverTarget = () => {};
const geneoBeginImageCrop = () => { edits++; };
const beginGeneographInlineEdit = () => { edits++; };
const clearGeneographConnectionClick = () => { geneoCanvasRuntime.connectionClick = null; };
const cancelGeneographConnectionDraft = () => { clears++; };
const refreshGeneographSelection = () => {};
const refreshGeneographToolChrome = () => {};
const geneoPointerToCanvas = event => ({ x: event.clientX, y: event.clientY });
const geneoNodeEffectiveVisible = node => node.visible;
const geneoNodeInsidePanel = () => true;
const geneoMarqueeRootIds = hit => hit.map(node => node.id);
const geneoSceneNodeCandidates = () => nodes;
const geneoSceneConnectionCandidates = () => new Set(['y']);
const geneoConnectionsIntersectingRect = (_, rect) => rect.right >= 120 ? ['y'] : [];
const geneoRequestSceneVisibility = () => {};
const geneoObjectPaintOrder = () => 20;
const startGeneographResize = () => false;
const geneoPanelDirectTarget = () => false;
const bindGeneoConnectionContextMenu = () => {};
let pendingFrame = null;
const requestAnimationFrame = callback => { pendingFrame = callback; };
const performance = { now: () => 100 };
class Element
{
    constructor(id) { this.dataset = id ? { geneoNode: id } : {}; this.listeners = new Map(); this.classList = { toggle() {} }; }
    closest() { return null; }
    addEventListener(type, fn) { this.listeners.set(type, fn); }
    removeEventListener(type) { this.listeners.delete(type); }
    matches() { return false; }
    hasAttribute() { return false; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
}
const main = new Element(), window = new Element(), wrap = new Element();
const cards = new Map(nodes.map(node => [node.id, new Element(node.id)]));
const root = new Element();
root.querySelectorAll = selector => selector === '[data-geneo-node]' ? [...cards.values()] : [];
bindGeneographCanvasObjects(root);
const stage = { contains: () => true };
const scene = { stage, canvasCards: new Set(cards.keys()), nodeById: new Map(), cardOrder: new Map(),
    cards, paths: new Map(), frame: { flush() {}, request() {} } };
const geneoSceneCurrent = () => scene;
let hitId = 'b';
const geneoPickCanvasCard = () => ({ key: hitId, node: getGeneographNode(hitId) });
const event = (type, options = {}) => ({
    type, button: 0, isPrimary: true, pointerId: 1, ctrlKey: true,
    clientX: 100, clientY: 0, target: new Element(), stopped: false, ...options,
    preventDefault() {}, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }
});
const selection = (expectedNodes, expectedConnections) =>
{
    assert.deepEqual(state.selectedGeneoNodeIds, expectedNodes);
    assert.deepEqual(state.selectedGeneoConnectionIds, expectedConnections);
};
for (const mode of ['select', 'pan'])
{
    for (const accelerated of [false, true])
    {
        state.geneoTool = mode;
        setGeneoCtrlSelectPressed(false);
        geneoPointerState = null;
        setGeneographSelection(['a'], ['x']);
        hitId = 'b';
        const dispatch = type =>
        {
            const e = event(type);
            if (type === 'pointerdown') geneoPrepareCanvasSelectionPointer(e);
            if (accelerated) geneoHandleCanvasCardInput(scene, e);
            else cards.get(hitId).listeners.get(type)(e);
            return e;
        };
        const down = dispatch('pointerdown');
        assert.equal(geneoEffectiveCanvasTool(), 'select');
        assert.equal(geneoPointerState, null, 'modified click does not start drag');
        if (accelerated) assert.equal(down.stopped, true);
        dispatch('click');
        selection(['a', 'b'], ['x']);
        dispatch('pointerdown'); dispatch('click');
        selection(['a'], ['x']);
        hitId = 'photo';
        dispatch('pointerdown'); dispatch('click');
        dispatch('pointerdown'); dispatch('click'); dispatch('dblclick');
        selection(['a'], ['x']);
        assert.equal(edits, 0, 'rapid modified image clicks toggle, not crop');
        hitId = 'panel';
        const panelDown = dispatch('pointerdown');
        if (accelerated) assert.equal(panelDown.stopped, false);
        dispatch('click');
        selection(['a'], ['x']);
        setGeneoCtrlSelectPressed(false);
        assert.equal(geneoEffectiveCanvasTool(), mode);
    }
    state.geneoTool = mode;
    setGeneoCtrlSelectPressed(false);
    setGeneographSelection(['a'], ['x']);
    const start = event('pointerdown', { clientX: 90, clientY: -10 });
    geneoPrepareCanvasSelectionPointer(start);
    geneoStartCanvasMarquee(start);
    moveMarquee(event('pointermove', { clientX: 250, clientY: 50 }));
    selection(['a', 'b', 'c'], ['x', 'y']);
    setGeneoCtrlSelectPressed(false);
    moveMarquee(event('pointermove', { ctrlKey: false, clientX: 105, clientY: 50 }));
    selection(['a', 'b'], ['x']);
    const gesture = geneoPointerState;
    geneoPointerState = null;
    finishMarquee(gesture, event('pointercancel'));
    selection(['a'], ['x']);
    pendingFrame();
    assert.equal(geneoEffectiveCanvasTool(), mode);

    bindGeneographIntentionalCanvasClick(wrap);
    wrap.listeners.get('pointerdown')(event('pointerdown'));
    window.listeners.get('pointerup')(event('pointerup', { ctrlKey: false }));
    wrap.listeners.get('click')(event('click', { ctrlKey: false }));
    selection(['a'], ['x']);
    assert.equal(clears, 0, 'modified empty press cannot clear on late click');

    const edge = new Element();
    edge.dataset.geneoConnection = 'y';
    handleGeneographConnectionClick(event('click'), edge);
    selection(['a'], ['x', 'y']);
    handleGeneographConnectionClick(event('click'), edge);
    selection(['a'], ['x']);
    const bus = new Element();
    bus.dataset.geneoFamilyBus = 'y,z';
    handleGeneographFamilyBusSelection(event('click'), bus);
    selection(['a'], ['x', 'y', 'z']);
    handleGeneographFamilyBusSelection(event('click'), bus);
    selection(['a'], ['x']);

    const waypoint = new Element(), segment = new Element();
    waypoint.dataset = { geneoConnection: 'y', geneoWaypoint: '0' };
    segment.dataset = { geneoConnection: 'y', geneoSegment: '1' };
    const edgeRoot = new Element();
    edgeRoot.querySelectorAll = selector => selector === '[data-geneo-waypoint]' ? [waypoint]
        : selector === '[data-geneo-segment]' || selector === '.geneo-segment-hit' ? [segment] : [];
    bindGeneographConnectionSelectionControls(edgeRoot);
    waypoint.listeners.get('pointerdown')(event('pointerdown'));
    assert.equal(geneoPointerState, null);
    waypoint.listeners.get('click')(event('click', { currentTarget: waypoint }));
    selection(['a'], ['x', 'y']);
    segment.listeners.get('pointerdown')(event('pointerdown'));
    assert.equal(geneoPointerState, null);
    segment.listeners.get('click')(event('click', { currentTarget: segment }));
    selection(['a'], ['x']);
}
state.geneoTool = 'pan';
setGeneoCtrlSelectPressed(false);
geneoPrepareCanvasSelectionPointer(event('pointerdown', { ctrlKey: false, metaKey: true }));
assert.equal(geneoEffectiveCanvasTool(), 'select');
geneoPrepareCanvasSelectionPointer(event('pointerdown', { ctrlKey: false }));
assert.equal(geneoEffectiveCanvasTool(), 'pan', 'missed modifier release cannot leave Pan in temporary Select');
`)(assert);

console.log('Geneograph marquee selection uses current-board membership indexes.');
