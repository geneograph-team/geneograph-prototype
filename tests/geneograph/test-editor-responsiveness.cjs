'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8');
const section = (source, start, end) =>
{
    const first = source.indexOf('function ' + start + '(');
    const last = source.indexOf('function ' + end + '(', first);
    assert.ok(first >= 0 && last > first, `Missing section ${start} -> ${end}`);
    return source.slice(first, last);
};

const alignmentSrc = read('geneograph-alignment.js');
const editorViewSrc = read('geneograph-editor-view.js');
const pointerSrc = read('geneograph-pointer.js');
const sceneSrc = read('geneograph-scene.js');

// B3a: Midpoint alignment band pre-filter preserves midpoint snapping and avoids O(N^2) blowup on 1,000 people.
new Function('assert', alignmentSrc + `
const p1 = { id: 'p1', type: 'person', x: 0, y: 100, width: 100, height: 60 };
const p2 = { id: 'p2', type: 'person', x: 300, y: 110, width: 100, height: 60 };
const moving = [{ id: 'm', type: 'person', x: 147, y: 110, width: 100, height: 60 }];
const midSnap = geneoCalculateAlignment({ movingNodes: moving, targets: [p1, p2], dx: 0, dy: 0, zoom: 1 });
assert.equal(midSnap.matches.x?.key, 'midpoint:x:p1:p2', 'midpoint snap triggers when moving node aligns on other axis');
assert.equal(midSnap.dx, 3);

const many = [];
for (let i = 0; i < 1000; i++)
    many.push({ id: 'n' + i, type: 'person', x: (i % 50) * 180, y: Math.floor(i / 50) * 140, width: 140, height: 70 });
const t0 = performance.now();
const stressSnap = geneoCalculateAlignment({ movingNodes: [{ id: 'drag', type: 'person', x: 10, y: 10, width: 140, height: 70 }], targets: many, dx: 2, dy: 3, zoom: 0.2 });
const elapsed = performance.now() - t0;
assert.ok(elapsed < 50, '1,000-person alignment step took ' + elapsed.toFixed(1) + 'ms');
assert.ok(stressSnap);
`)(assert);

// B3b: geneoMoveAlignmentContextWithDiagnosticsBody excludes moving panels' descendants and ancestor panels.
new Function('assert', section(pointerSrc, 'geneoMoveAlignmentContextWithDiagnosticsBody', 'geneoPointerToCanvas') + `
const diagram = {
    nodes: [
        { id: 'outerPanel', type: 'panel', parentPanelId: null, x: 0, y: 0, width: 500, height: 500 },
        { id: 'innerPanel', type: 'panel', parentPanelId: 'outerPanel', x: 20, y: 20, width: 200, height: 200 },
        { id: 'child', type: 'person', parentPanelId: 'innerPanel', x: 40, y: 40, width: 100, height: 60 },
        { id: 'other', type: 'person', parentPanelId: null, x: 600, y: 40, width: 100, height: 60 }
    ]
};
const selectedGeneographDiagram = () => diagram;
const geneoNodeEffectiveVisible = () => true;
const ctxChild = geneoMoveAlignmentContextWithDiagnosticsBody({ nodes: [{ id: 'child', x: 40, y: 40 }] });
assert.deepEqual(ctxChild.targets.map(t => t.id), ['other'], 'ancestor panels excluded when moving child');
const ctxPanel = geneoMoveAlignmentContextWithDiagnosticsBody({ nodes: [{ id: 'innerPanel', x: 20, y: 20 }] });
assert.deepEqual(ctxPanel.targets.map(t => t.id), ['other'], 'panel descendants and parent panels excluded');
`)(assert);

// B1: In-place toggleGeneographInspector toggles state/classes/DOM without triggering full boardRender.
new Function('assert', section(editorViewSrc, 'toggleGeneographInspector', 'refreshGeneographRouteInspector') + `
let fullRenders = 0;
let localized = 0;
let bound = 0;
let sceneRequests = 0;
let focusCount = 0;
let popoverClosed = 0;
const classSet = new Set();
const toggleBtn = { closest: sel => sel === '[data-geneo-inspector-toggle]' ? toggleBtn : null, focus: () => { focusCount++; } };
const inspectorEl = {
    _html: '',
    set outerHTML(v) { this._html = v; nextEl = { querySelector: sel => sel === '[data-geneo-inspector-toggle]' ? toggleBtn : null }; }
};
let nextEl = null;
const editorMain = {
    classList: { toggle: (cls, force) => { if (force) classSet.add(cls); else classSet.delete(cls); } },
    querySelector: sel => sel === '.geneo-inspector' ? (nextEl || inspectorEl) : null
};
const main = { querySelector: sel => sel === '.geneo-editor-main' ? editorMain : null };
const document = { activeElement: toggleBtn };
const state = { geneoInspectorCollapsed: false };
const geneoPaintRuntime = { popover: {} };
const closeGeneoPaintPopover = () => { popoverClosed++; };
const selectedGeneographBoard = () => ({ id: 'b1', diagram: {} });
const renderGeneographEditorPreserveScroll = () => { fullRenders++; };
const renderGeneographInspector = () => '<aside class="geneo-inspector collapsed"></aside>';
const localizeUI = () => { localized++; };
const bindGeneographEditor = () => { bound++; };
const geneoRequestSceneVisibility = () => { sceneRequests++; };
const appPerf = { geneoAction: (name, fn) => { assert.equal(name, 'inspectorToggle'); return fn(); } };
toggleGeneographInspector();
assert.equal(state.geneoInspectorCollapsed, true);
assert.equal(classSet.has('inspector-collapsed'), true);
assert.equal(fullRenders, 0, 'in-place inspector toggle must not trigger full boardRender');
assert.equal(localized, 1);
assert.equal(bound, 1);
assert.equal(sceneRequests, 1);
assert.equal(popoverClosed, 1);
assert.equal(focusCount, 1);
`)(assert);

// B2: Multi-node move-group stays on retained fast-commit path inside bounds and falls back outside bounds.
new Function('assert', section(pointerSrc, 'endGeneographObjectDragBody', 'commitGeneoInlineEdit') + `
let fullRenders = 0;
let selectionRefreshes = 0;
let touches = 0;
let pushes = 0;
const nodes = new Map([
    ['n1', { id: 'n1', type: 'person', x: 50, y: 60, width: 100, height: 60 }],
    ['n2', { id: 'n2', type: 'person', x: 200, y: 60, width: 100, height: 60 }]
]);
const conns = new Map([
    ['c1', { id: 'c1', route: { waypoints: [{ x: 100, y: 90 }, { x: 250, y: 90 }] } }]
]);
const undoBtn = { disabled: true };
const redoBtn = { disabled: true };
const main = {
    querySelector: sel => sel === '[data-geneo-undo]' ? undoBtn : sel === '[data-geneo-redo]' ? redoBtn : null
};
const geneoImageCropRuntime = null;
const geneoCanvasRuntime = { bounds: { left: 0, top: 0, right: 1000, bottom: 1000 }, suppressNodeClick: false };
let geneoPointerState = {
    kind: 'move-group',
    pointerId: 1,
    moved: true,
    deferredHistory: true,
    beforeSnapshot: '{}',
    nodeId: 'n1',
    nodes: [{ id: 'n1' }, { id: 'n2' }],
    connections: [{ id: 'c1' }]
};
const geneoHistoryRuntime = { undo: [{}], redo: [] };
const geneoRequestSceneVisibility = () => {};
const geneoClearAlignmentGuides = () => {};
const geneoPushHistorySnapshot = () => { pushes++; };
const requestAnimationFrame = () => {};
const getGeneographNode = id => nodes.get(id);
const getGeneographConnection = id => conns.get(id);
const touchGeneographBoard = () => { touches++; };
const geneoSceneCurrent = () => ({});
const refreshGeneographSelection = () => { selectionRefreshes++; };
const renderGeneographEditorPreserveScroll = () => { fullRenders++; };

endGeneographObjectDragBody({ pointerId: 1, type: 'pointerup' });
assert.equal(fullRenders, 0, 'in-bounds multi-node move-group skips full boardRender');
assert.equal(selectionRefreshes, 1);
assert.equal(touches, 1);
assert.equal(pushes, 1);
assert.equal(undoBtn.disabled, false);

// Out-of-bounds waypoint still falls back to full boardRender to expand bounds.
conns.get('c1').route.waypoints[1].x = 1200;
geneoPointerState = {
    kind: 'move-group',
    pointerId: 1,
    moved: true,
    deferredHistory: true,
    beforeSnapshot: '{}',
    nodeId: 'n1',
    nodes: [{ id: 'n1' }, { id: 'n2' }],
    connections: [{ id: 'c1' }]
};
endGeneographObjectDragBody({ pointerId: 1, type: 'pointerup' });
assert.equal(fullRenders, 1, 'out-of-bounds waypoint falls back to full boardRender');
`)(assert);

// B4: scene.nativeOnlyByNode caches per-node nativeOnly checks and invalidates on geneoUpdateSceneGeometry.
new Function('assert', section(sceneSrc, 'geneoUpdateSceneGeometry', 'geneoPickCanvasCard')
    + sceneSrc.slice(sceneSrc.indexOf('function geneoPresentSceneVisibility(')) + `
let photoLookups = 0;
let settingsLookups = 0;
const pNode = { id: 'p1', type: 'person', personId: 'per1', x: 0, y: 0, width: 100, height: 60 };
const entries = [{ key: 'p1', node: pNode, bounds: { left: 0, top: 0, right: 100, bottom: 60 } }];
let nativeSeen = null;
const scene = {
    stage: { contains: () => false, setAttribute() {} },
    wrap: { clientWidth: 800, clientHeight: 600, scrollLeft: 0, scrollTop: 0 },
    diagram: { id: 'b1' },
    personById: new Map([['per1', { id: 'per1' }]]),
    nodes: { set() {}, query: () => entries },
    edges: { query: () => [] },
    cards: new Map(),
    canvasCards: new Set(),
    cardPaintCache: new Map(),
    frame: { request() {} }
};
const GENEO_SCENE_OVERSCAN = 180;
const state = { geneoZoom: 100 };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0, width: 800, height: 600 }, sceneVisibility: scene };
const geneoPointerState = null;
const geneoImageCropRuntime = null;
const document = { activeElement: null };
const geneoSceneCurrent = () => scene;
const geneoSceneNodeEntry = node => ({ key: node.id, node });
const geneoSyncConnectorPresentation = () => {};
const geneoScrollCamera = () => ({ x: 0, y: 0, k: 0.2 });
const sceneViewport = () => ({ left: 0, top: 0, right: 800, bottom: 600 });
const geneoCardZoomTier = () => 'compact';
const geneoPersonCardEffectiveSettings = () => { settingsLookups++; return { fields: { photo: true } }; };
const geneoPersonAvatarModel = () => ({ embeddedPhoto: false, primaryPhotoId: 'ph1', projectId: 'proj1' });
const getPhoto = () => { photoLookups++; return { id: 'ph1' }; };
const geneoPresentSceneCards = (_s, _v, _n, _p, _c, nativeOnly) => { nativeSeen = nativeOnly; };
const geneoPresentSceneConnectorGroups = () => {};

geneoPresentSceneVisibility(scene);
assert.equal(photoLookups, 1);
assert.equal(settingsLookups, 1);
assert.equal(nativeSeen.has('p1'), true);

geneoPresentSceneVisibility(scene);
geneoPresentSceneVisibility(scene);
assert.equal(photoLookups, 1, 'repeated frames reuse scene.nativeOnlyByNode cache');
assert.equal(settingsLookups, 1);

geneoUpdateSceneGeometry([pNode]);
geneoPresentSceneVisibility(scene);
assert.equal(photoLookups, 2, 'geneoUpdateSceneGeometry invalidates cached nativeOnly status for edited node');
assert.equal(settingsLookups, 2);
`)(assert);

console.log('Geneograph editor responsiveness: inspectorToggle, multi-node fast commit, midpoint alignment and nativeOnly cache passed.');
