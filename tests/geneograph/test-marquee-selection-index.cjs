'use strict';

const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const sourceSection = require('./source-section.cjs');
const fs = require('node:fs');
const path = require('node:path');
const source = geneographFiles.source('editor-core');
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
const geneoUsesFamilyRoute = () => false;
const tested = [];
const geneoConnectionIntersectsRect = connection => { tested.push(connection.id); return connection.id !== 'b'; };
const geneoFamilyChildBusGroups = () => { throw new Error('not needed'); };
assert.deepEqual(geneoConnectionsIntersectingRect(diagram, {}, new Set(['b','c'])), ['c']);
assert.deepEqual(tested, ['b','c'], 'exact tests apply only to indexed candidates in board order');
`)(assert);
// Modifier resolution must precede scene hit dispatch.
const controls = geneographFiles.source('controls');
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
const history = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-history-selection.js'), 'utf8');
const relationships = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-relationships.js'), 'utf8');
new Function('assert', [
    sourceSection(pointer, 'geneoGroupSelectionIds', 'moveGeneographObject'),
    sourceSection(pointer, 'deleteGeneographSelectionWithDiagnosticsBody', 'geneoNodeHasSelectedAncestor'),
    sourceSection(history, 'geneoNodeEffectiveLocked', 'geneoNodeFullyInsidePanel'),
    sourceSection(relationships, 'geneoRemoveUnattachedLines', 'removeGeneographRelationship'),
    sourceSection(relationships, 'geneoObjectGroupNodes', 'geneoObjectSnapshot'),
    sourceSection(relationships, 'cutGeneographSelection', 'pasteGeneographObjects')
].join('\n') + `
let diagram, selected, lines, undo, toasts, geneoObjectClipboard;
const reset = () =>
{
    const node = (id, type, parentPanelId = null, extra = {}) => ({ id, type, parentPanelId, visible: true, locked: false, ...extra });
    diagram = { nodes: [
        node('panel', 'panel'), node('card', 'place', 'panel'), node('locked', 'place', 'panel', { locked: true }),
        node('hidden', 'place', 'panel', { visible: false }), node('inner', 'panel', 'panel'), node('deep', 'place', 'inner'),
        node('outside', 'place'), node('safe', 'panel', null, { locked: true }), node('safeCard', 'place', 'safe')
    ], connections: [
        { id: 'line', source: { nodeId: 'card' }, target: { nodeId: 'outside' } },
        { id: 'safeLine', source: { nodeId: 'safeCard' }, target: { nodeId: 'locked' } }
    ] };
    selected = []; lines = []; undo = 0; toasts = []; geneoObjectClipboard = null;
};
const selectedGeneographDiagram = () => diagram;
const getGeneographNode = id => diagram.nodes.find(node => node.id === id) || null;
const getGeneographConnection = id => diagram.connections.find(line => line.id === id) || null;
const geneoConnectionReferenceNodes = reference => [getGeneographNode(reference.nodeId)].filter(Boolean);
const geneoSelectedNodeIdSet = () => new Set(selected);
const selectedGeneographNodes = () => diagram.nodes.filter(node => selected.includes(node.id));
const selectedGeneographConnections = () => diagram.connections.filter(line => lines.includes(line.id));
const setGeneographNodeSelection = ids => { selected = ids; lines = []; };
const selectGeneographCanvas = () => { selected = []; lines = []; };
const removeGeneographRelationship = id => { diagram.connections = diagram.connections.filter(line => line.id !== id); };
const geneoObjectSnapshot = nodes => nodes.length ? structuredClone({ nodes }) : null;
const geneoPushHistory = () => { undo++; };
const geneoToast = key => { toasts.push(key); };
const geneoDetachPeopleWithoutCards = () => {}, geneoPersonIdForNode = () => null, pruneGeneographBoardAssets = () => {}, rebuildGeneographSiblingFamily = () => {};
const touchGeneographBoard = () => {}, renderGeneographEditorPreserveScroll = () => {};
const deleteGeneographSelection = () => deleteGeneographSelectionWithDiagnosticsBody();
const hit = (...ids) => geneoGroupSelectionIds(ids.map(getGeneographNode));
const left = () => diagram.nodes.map(node => node.id);

reset();
assert.deepEqual(hit('card', 'locked', 'outside'), ['card', 'locked', 'outside'], 'objects boxed without their panel stay as hit');
assert.deepEqual(hit('panel'), ['panel', 'card', 'inner', 'deep'], 'a whole panel brings nested contents, without locked or hidden ones');
assert.deepEqual(hit('panel', 'locked', 'outside'), ['panel', 'card', 'inner', 'deep', 'outside']);
assert.deepEqual(hit('safe', 'safeCard'), ['safe'], 'a locked panel does not offer its contents');
assert.deepEqual([...geneoLockedConnectionIds(diagram)], ['safeLine'], 'a line between locked objects stays with them');

selected = hit('panel');
deleteGeneographSelectionWithDiagnosticsBody();
assert.deepEqual(left(), ['locked', 'hidden', 'outside', 'safe', 'safeCard']);
assert.ok(['locked', 'hidden'].every(id => getGeneographNode(id).parentPanelId === null), 'remaining contents move to the canvas');
assert.deepEqual(diagram.connections.map(line => line.id), ['safeLine']);
assert.equal(undo, 1, 'the group is one Undo step');

for (const select of [() => { lines = ['line']; }, () => { selected = ['card']; }])
{
    reset();
    diagram.connections.push({ id: 'attached', source: { nodeId: 'deep' }, target: { connectionId: 'line' } },
        { id: 'further', source: { connectionId: 'attached', at: .25 }, target: { nodeId: 'outside' } });
    select();
    deleteGeneographSelectionWithDiagnosticsBody();
    assert.deepEqual(diagram.connections.map(line => line.id), ['safeLine'], 'lines attached to a deleted line go with it');
    assert.equal(undo, 1);
    assert.deepEqual(toasts, ['connect.attachedDeleted']);
}

reset(); selected = ['panel'];
deleteGeneographSelectionWithDiagnosticsBody();
assert.deepEqual(left(), ['card', 'locked', 'hidden', 'inner', 'deep', 'outside', 'safe', 'safeCard'], 'a panel selected alone keeps its contents');

for (const remove of [deleteGeneographSelection, cutGeneographSelection])
{
    reset(); selected = ['safe', 'locked'];
    remove();
    assert.equal(diagram.nodes.length, 9, 'locked objects stay');
    assert.equal(undo, 0);
    assert.equal(geneoObjectClipboard, null);
    assert.deepEqual(toasts, ['objectMenu.unlockToRemove']);
    assert.deepEqual(selected, ['safe', 'locked'], 'the selection stays so it can be unlocked');
}

reset(); selected = ['panel'];
assert.equal(cutGeneographSelection(), true);
assert.ok(!geneoObjectClipboard.nodes.some(node => node.id === 'locked'), 'a locked object is not cut');
assert.ok(left().includes('locked'));
assert.deepEqual(toasts, []);
`)(assert);

const pickers = geneographFiles.source('pickers');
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
const geneoGroupSelectionIds = hit => hit.map(node => node.id);
const geneoLockedConnectionIds = () => new Set();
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

// #971: hidden members move with their panel and keep membership; typed X/Y moves contents too.
new Function('assert', [
    sourceSection(pointer, 'geneoNodeHasSelectedAncestor', 'geneoClearAlignmentGuides'),
    sourceSection(history, 'geneoNodeEffectiveVisible', 'geneoConnectionReferenceNodes'),
    sourceSection(history, 'geneoNodeEffectiveLocked', 'geneoDefaultNodeTitle'),
    sourceSection(controls, 'bindGeneographLayoutActions', 'bindGeneographPersonAndPlaceActions')
].join('\n') + `
const GENEO_WORLD_LIMIT = 100000;
const geneoWithDiagramIndex = run => run();
const geneoNumber = (value, fallback, min = -Infinity, max = Infinity) =>
    Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
let diagram, selectedId;
const box = (id, type, x, y, size, extra = {}) =>
    ({ id, type, x, y, width: size, height: size, parentPanelId: null, visible: true, locked: false, ...extra });
const reset = () =>
{
    diagram = { canvas: {}, connections: [], nodes: [
        box('panel', 'panel', 0, 0, 300), box('shown', 'place', 20, 20, 40, { parentPanelId: 'panel' }),
        box('hidden', 'place', 100, 20, 40, { parentPanelId: 'panel', visible: false }),
        box('locked', 'place', 200, 20, 40, { parentPanelId: 'panel', locked: true }),
        box('stranger', 'place', 500, 20, 40, { visible: false })
    ] };
};
const selectedGeneographDiagram = () => diagram;
const getGeneographNode = id => diagram.nodes.find(node => node.id === id) || null;
const getGeneographConnection = () => null;
const selectedGeneographNode = () => getGeneographNode(selectedId);
const geneoNodeMinimumSize = () => ({ width: 10, height: 10 });
const geneoNodeMaximumSize = () => ({ width: 5000, height: 5000 });
const geneoPushHistory = () => {}, touchGeneographBoard = () => {};
const renderGeneographEditorPreserveScroll = () => {}, refreshGeneographNodesRetained = () => {};
const at = id => { const node = getGeneographNode(id); return [node.x, node.y, node.parentPanelId]; };
const drag = (ids, dx, dy) =>
{
    const nodes = geneoGroupMoveSnapshot(ids.map(getGeneographNode));
    applyGeneographSelectionTranslation({ nodes, connections: [] }, dx, dy);
    nodes.map(item => getGeneographNode(item.id)).filter(node => node.type === 'panel')
        .forEach(panel => reconcileGeneographPanelMembership(panel.id));
};

reset();
drag(['panel'], 100, 0);
assert.deepEqual(at('hidden'), [200, 20, 'panel'], 'a hidden member moves with its panel and stays in it');
assert.deepEqual(at('shown'), [120, 20, 'panel']);
assert.deepEqual(at('locked'), [200, 20, 'panel'], 'a locked member stays put, here still inside');
reset();
drag(['panel', 'stranger'], 400, 0);
assert.deepEqual(at('hidden'), [500, 20, 'panel'], 'a mixed selection keeps hidden members too');
assert.deepEqual(at('locked'), [200, 20, null], 'a locked member left outside leaves the panel as before');
reset();
getGeneographNode('stranger').x = 200; getGeneographNode('stranger').y = 200;
reconcileGeneographPanelMembership('panel');
assert.equal(getGeneographNode('stranger').parentPanelId, null, 'a hidden object never joins a panel');
getGeneographNode('panel').width = 120;
reconcileGeneographPanelMembership('panel');
assert.deepEqual(['shown', 'hidden', 'locked'].map(id => at(id)[2]), ['panel', null, null],
    'shrinking a panel releases members left outside, hidden ones included');

const typed = field =>
{
    const listeners = {};
    const input = { value: '', dataset: { geneoLayout: field }, addEventListener: (type, fn) => { listeners[type] = fn; } };
    bindGeneographLayoutActions({ querySelectorAll: () => [input] });
    return value => { input.value = String(value); listeners.change(); };
};
reset();
selectedId = 'panel';
typed('x')(50);
typed('y')(-30);
assert.deepEqual(['panel', 'shown', 'hidden', 'locked'].map(at),
    [[50, -30, null], [70, -10, 'panel'], [150, -10, 'panel'], [200, 20, 'panel']],
    'a typed panel position moves unlocked contents with it and keeps them in the panel');
selectedId = 'shown';
typed('x')(10);
assert.deepEqual(at('shown'), [10, -10, 'panel'], 'a typed position of a member moves only that object');
`)(assert);

console.log('Geneograph marquee selection uses current-board membership indexes.');
