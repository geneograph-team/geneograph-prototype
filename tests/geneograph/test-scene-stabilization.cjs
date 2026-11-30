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
let lost = false, requests = 0, draws = 0, clears = 0, selectionStrokes = 0;
const canvases = [];
const context = { isContextLost: () => lost, resetTransform() {}, clearRect() { clears++; },
    setTransform() {}, roundRect() {}, save() {}, restore() {}, beginPath() {}, setLineDash() {},
    stroke() { selectionStrokes++; } };
const document = { createElement: () => {
    const item = { style: {}, hidden: false, listeners: {}, getContext: () => context,
        setAttribute() {}, addEventListener(type, handler) { this.listeners[type] = handler; } };
    canvases.push(item);
    return item;
} };
const card = { attributes: new Map(),
    toggleAttribute(name, value) { this.attributes.set(name, Boolean(value)); } };
const scene = { stage: { insertBefore() {} }, wrap: { clientWidth: 100, clientHeight: 100 },
    cards: new Map([['a', card]]), frame: { request() { requests++; } } };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0 }, sceneVisibility: scene };
const entry = { key: 'a', node: { id: 'a', x: 0, y: 0, width: 20, height: 20 } };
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
assert.equal(draws, 1, 'selection changes reuse static object pixels');
assert.equal(selectionStrokes, 1, 'selection outline renders on lightweight overlay canvas');
assert.equal(canvases[1].hidden, false);
scene.objectGeometryRevision = 1;
assert.equal(present(), true);
assert.equal(draws, 2, 'geometry changes invalidate object pixels');
lost = true;
canvases[0].listeners.contextlost();
assert.equal(requests, 1);
assert.equal(present(), false);
assert.equal(canvases[0].hidden, true);
assert.equal(canvases[1].hidden, true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), false);
assert.equal(card.attributes.get('data-geneo-canvas-overlay'), false);
assert.equal(scene.canvasCards.size, 0);
assert.equal(draws, 2);
lost = false;
canvases[0].listeners.contextrestored();
assert.equal(requests, 2);
assert.equal(present(), true);
assert.equal(card.attributes.get('data-geneo-canvas-card'), true);
assert.equal(canvases[1].hidden, false);
geneoCanvasRuntime.sceneVisibility = null;
canvases[0].listeners.contextlost();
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

// In-place canvas edge expansion updates bounds, scroll, SVG viewBox and mounted card
// positions without triggering a full editor rebuild.
const editorCore = read('geneograph-editor-core.js');
new Function('assert', section(editorCore, 'expandGeneographCanvasNearEdge', 'geneoCanvasPointForNode') + `
const GENEO_CANVAS_EDGE_THRESHOLD = 100, GENEO_CANVAS_EXPANSION = 200, GENEO_WORLD_LIMIT = 10000;
const state = { geneoZoom: 50 };
let fullRebuilds = 0, captured = 0, sceneRequests = 0;
const props = new Map();
const boardSpace = { style: { width: '', height: '', setProperty(k, v) { props.set(k, v); } } };
const stage = { style: { width: '', height: '' } };
const svgAttrs = new Map();
const svg = { setAttribute(k, v) { svgAttrs.set(k, v); } };
const card = { style: { left: '100px', top: '50px' } };
const wrap = { scrollLeft: 20, scrollTop: 20, clientWidth: 400, clientHeight: 300,
    querySelector: sel => sel === '.geneo-board-space' ? boardSpace : null };
const main = { querySelector: sel => sel === '[data-geneo-canvas-wrap]' ? wrap : null };
const scene = { stage, svg, cards: new Map([['n1', card]]),
    nodeById: new Map([['n1', { id: 'n1', x: 0, y: 0 }]]),
    frame: { request() { sceneRequests++; } } };
const geneoCanvasRuntime = { bounds: { left: -100, top: -50, right: 900, bottom: 950, width: 1000, height: 1000 } };
const geneoPointerState = null;
const requestAnimationFrame = fn => fn();
const geneoCurrentViewportCenter = () => ({ x: 0, y: 0 });
const geneoSceneCurrent = () => scene;
const geneoGridStep = () => 1;
const geneoGridOrigin = (v) => v;
const captureGeneographViewport = () => { captured++; };
const renderGeneographEditorPreserveCenter = () => { fullRebuilds++; };
expandGeneographCanvasNearEdge();
assert.equal(fullRebuilds, 0, 'edge expansion must not trigger a full editor rebuild');
assert.equal(geneoCanvasRuntime.bounds.left, -300);
assert.equal(geneoCanvasRuntime.bounds.top, -250);
assert.equal(svgAttrs.get('viewBox'), '-300 -250 1400 1200');
assert.equal(card.style.left, '300px');
assert.equal(card.style.top, '250px');
assert.equal(wrap.scrollLeft, 120);
assert.equal(wrap.scrollTop, 120);
assert.equal(captured, 1);
assert.equal(sceneRequests, 1);
`)(assert);

// Scoped localizeUI skips global applyLanguage(); full-body localizeUI retains it.
const l10nRuntime = fs.readFileSync(path.join(__dirname, '../../src/localization/runtime.js'), 'utf8');
const localizeStart = l10nRuntime.indexOf('function localizeUI(');
assert.ok(localizeStart >= 0);
new Function('assert', l10nRuntime.slice(localizeStart) + `
let applied = 0;
const applyLanguage = () => { applied++; };
const document = { body: { id: 'body' } };
const state = { language: 'en' };
localizeUI({ id: 'card' }, { suppressObserverReplay: true });
assert.equal(applied, 0, 'scoped English localizeUI must not invoke global applyLanguage');
localizeUI(document.body);
assert.equal(applied, 1, 'document.body localizeUI still applies global language');
`)(assert);

// Live resize of a cropped image node updates .geneo-image-node-media crop style and class.
new Function('assert', section(pointer, 'updateGeneographLiveGeometry', 'restoreGeneographMarqueeSelection') + `
const classSet = new Set();
let mediaStyle = '';
const media = {
    setAttribute(name, value) { if (name === 'style') mediaStyle = value; },
    classList: { toggle(name, on) { if (on) classSet.add(name); else classSet.delete(name); } }
};
const element = { style: {}, querySelector: sel => sel === '.geneo-image-node-media' ? media : null };
const main = { querySelector: sel => sel.includes('article[data-geneo-node') ? element : null };
const CSS = { escape: v => v };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0 } };
const geneoUpdateSceneGeometry = () => {};
const resolveGeneographImageSource = () => ({ width: 1466, height: 1000 });
const geneoImageCropStyle = (node, src, crop) => \`--crop-w:\${node.width}px;--crop-h:\${node.height}px;--crop-z:\${crop.zoom}\`;
const geneoNumber = (v, fallback) => Number.isFinite(v) ? v : fallback;
const imgNode = { id: 'img-7', type: 'image', x: 10, y: 20, width: 420, height: 260,
    imageCrop: { zoom: 1.4, x: 0.1, y: 0 }, appearance: { imageOpacity: 80 } };
updateGeneographLiveGeometry(imgNode, [imgNode]);
assert.equal(element.style.width, '420px');
assert.equal(element.style.height, '260px');
assert.equal(mediaStyle, '--crop-w:420px;--crop-h:260px;--crop-z:1.4;--geneo-image-opacity: 0.8;');
assert.equal(classSet.has('has-crop'), true);
`)(assert);

// Affected-node connector routing uses canonical source/target and family references.
const canvasRender = read('geneograph-canvas-render.js');
new Function('assert', section(canvasRender, 'renderGeneographConnectorsWithDiagnosticsBody', 'geneoPersonAvatarModel') + `
const routed = [];
const recorded = [];
const diagram = {
    connections: [
        { id: 'c1', kind: 'visual', source: { nodeId: 'n1' }, target: { nodeId: 'n2' } },
        { id: 'c2', kind: 'visual', source: { nodeId: 'n3' }, target: { nodeId: 'n4' } },
        { id: 'fp', kind: 'family-partner', familyId: 'fam-1', source: { nodeId: 'p1' }, target: { nodeId: 'p2' } },
        { id: 'fc', kind: 'family-child', familyId: 'fam-1', source: { familyId: 'fam-1' }, target: { nodeId: 'ch1' } }
    ]
};
const state = { geneoZoom: 100 };
const existing = diagram.connections.map(c => ({ key: c.id, connection: c, segmentBounds: [] }));
const geneoCanvasRuntime = { bounds: { left: 0, top: 0, width: 100, height: 100 }, sceneConnectionEntries: existing };
const selectedGeneographDiagram = () => diagram;
const geneoFamilyChildBusGroups = () => ({ buses: [], byConnection: new Map() });
const geneoSelectedConnectionIdSet = () => new Set();
const geneoConnectionEffectiveVisible = () => true;
const geneoConnectionToolStyle = () => ({ cornerRadius: 4, line: { enabled: true }, width: 1, arrows: 'none' });
const geneoConnectionPoints = conn => { routed.push(conn.id); return [{ x: 0, y: 0 }, { x: 10, y: 10 }]; };
const geneoEffectiveConnectionStyle = () => ({ line: { enabled: true }, width: 1, cornerRadius: 4, arrows: 'none' });
const geneoSceneSegmentBounds = () => [];
const renderGeneographRelationshipDateLabel = () => '';
const geneoRoundedPolylinePath = () => 'M 0 0 L 10 10';
const geneoConnectionDashArray = () => '';
const geneoPaintCssColor = () => '#000';
const geneoFamilyJunction = () => null;
const geneoConnectionLabel = () => 'link';
const escapeHtml = v => String(v);
const t = v => v;
const geneoRecordSceneConnections = entries => { recorded.push(entries.map(e => e.key)); };
renderGeneographConnectorsWithDiagnosticsBody(null, true, new Set(['unconnected']));
assert.deepEqual(routed, [], 'unconnected node skips routing');
assert.equal(recorded.length, 0);
renderGeneographConnectorsWithDiagnosticsBody(null, true, new Set(['n1']));
assert.deepEqual(routed, ['c1'], 'moving source node recomputes only its connected edge');
assert.equal(recorded.length, 1);
routed.length = 0;
renderGeneographConnectorsWithDiagnosticsBody(null, true, new Set(['p1']));
assert.deepEqual(routed, ['fc', 'fp'], 'moving a parent recomputes both family-child and family-partner edges');
`)(assert);

// Sibling family buses reuse cached bus + children when unaffected, and match full recomputation when affected.
new Function('assert', section(canvasRender, 'renderGeneographConnectorsWithDiagnosticsBody', 'geneoPersonAvatarModel') + `
const routed = [];
let recordedEntries = [];
let polyCalls = 0;
const fam1Bus = { connectionIds: ['fc1a', 'fc1b'], start: { x: 100, y: 100 }, railY: 140,
    minX: 50, maxX: 150, ends: new Map([['fc1a', { x: 50, y: 200 }], ['fc1b', { x: 150, y: 200 }]]),
    style: { line: { enabled: true, color: '#111' }, width: 2, cornerRadius: 6, pattern: 'solid' } };
const fam2Bus = { connectionIds: ['fc2a', 'fc2b'], start: { x: 500, y: 100 }, railY: 140,
    minX: 450, maxX: 550, ends: new Map([['fc2a', { x: 450, y: 200 }], ['fc2b', { x: 550, y: 200 }]]),
    style: { line: { enabled: true, color: '#222' }, width: 2, cornerRadius: 6, pattern: 'solid' } };
const diagram = {
    connections: [
        { id: 'fp1', kind: 'family-partner', familyId: 'fam-1', source: { nodeId: 'p1' }, target: { nodeId: 'p2' } },
        { id: 'fc1a', kind: 'family-child', familyId: 'fam-1', source: { familyId: 'fam-1' }, target: { nodeId: 'c1a' } },
        { id: 'fc1b', kind: 'family-child', familyId: 'fam-1', source: { familyId: 'fam-1' }, target: { nodeId: 'c1b' } },
        { id: 'fp2', kind: 'family-partner', familyId: 'fam-2', source: { nodeId: 'p3' }, target: { nodeId: 'p4' } },
        { id: 'fc2a', kind: 'family-child', familyId: 'fam-2', source: { familyId: 'fam-2' }, target: { nodeId: 'c2a' } },
        { id: 'fc2b', kind: 'family-child', familyId: 'fam-2', source: { familyId: 'fam-2' }, target: { nodeId: 'c2b' } }
    ]
};
const state = { geneoZoom: 100 };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0, width: 1000, height: 1000 }, sceneConnectionEntries: [] };
const selectedGeneographDiagram = () => diagram;
const geneoFamilyChildBusGroups = () => ({
    buses: [fam1Bus, fam2Bus],
    byConnection: new Map([['fc1a', fam1Bus], ['fc1b', fam1Bus], ['fc2a', fam2Bus], ['fc2b', fam2Bus]])
});
const geneoSelectedConnectionIdSet = () => new Set();
const geneoConnectionEffectiveVisible = () => true;
const geneoConnectionToolStyle = () => ({ cornerRadius: 4, line: { enabled: true }, width: 1, arrows: 'none' });
const geneoConnectionPoints = conn => { routed.push(conn.id); return [{ x: 0, y: 0 }, { x: 10, y: 10 }]; };
const geneoEffectiveConnectionStyle = () => ({ line: { enabled: true }, width: 2, cornerRadius: 6, arrows: 'none' });
const geneoSceneSegmentBounds = () => [];
const renderGeneographRelationshipDateLabel = () => '';
const geneoPolylinePath = pts => { polyCalls++; return 'M ' + pts.map(p => p.x + ' ' + p.y).join(' L '); };
const geneoRoundedPolylinePath = () => 'M 0 0 L 10 10';
const geneoConnectionDashArray = () => '';
const geneoPaintCssColor = paint => paint?.color || '#000';
const geneoFamilyJunction = () => null;
const geneoConnectionLabel = () => 'link';
const escapeHtml = v => String(v);
const t = v => v;
const geneoRecordSceneConnections = entries => { geneoCanvasRuntime.sceneConnectionEntries = entries; recordedEntries = entries; };

renderGeneographConnectorsWithDiagnosticsBody(null, true, null);
const initialByKey = new Map(recordedEntries.map(e => [e.key, e]));
const fam2BusEntry = initialByKey.get('bus:fc2a,fc2b');
const fam2ChildEntry = initialByKey.get('fc2a');
routed.length = 0; polyCalls = 0;

renderGeneographConnectorsWithDiagnosticsBody(null, true, new Set(['c1a']));
assert.deepEqual(routed.sort(), ['fc1a', 'fc1b', 'fp1'], 'moving a child in fam-1 only reroutes fam-1');
const afterByKey = new Map(recordedEntries.map(e => [e.key, e]));
assert.equal(afterByKey.get('bus:fc2a,fc2b'), fam2BusEntry, 'unaffected sibling family bus entry is reused');
assert.equal(afterByKey.get('fc2a'), fam2ChildEntry, 'unaffected sibling family-child entry is reused');
assert.notEqual(afterByKey.get('bus:fc1a,fc1b'), initialByKey.get('bus:fc1a,fc1b'), 'affected family bus is recomputed');

// Equivalence vs full recomputation on fam-1 bus and children
const incKeys = recordedEntries.map(e => e.key);
renderGeneographConnectorsWithDiagnosticsBody(null, true, null);
assert.deepEqual(incKeys, recordedEntries.map(e => e.key), 'incremental entries preserve exact full-recompute key ordering');
`)(assert);
console.log('Geneograph scene stabilization: context loss, route gesture history, edge expansion, scoped localization, cropped image resize and connector endpoints passed.');
