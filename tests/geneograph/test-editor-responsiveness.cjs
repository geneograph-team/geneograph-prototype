'use strict';

const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => geneographFiles.groupSource(name) ?? fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8');
const section = require('./source-section.cjs');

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
const bindGeneographEditor = () => { bound++; };
const placeGeneographToolPanels = () => {};
const geneoRequestSceneVisibility = () => { sceneRequests++; };
const appPerf = { geneoAction: (name, fn) => { assert.equal(name, 'inspectorToggle'); return fn(); } };
toggleGeneographInspector();
assert.equal(state.geneoInspectorCollapsed, true);
assert.equal(classSet.has('inspector-collapsed'), true);
assert.equal(fullRenders, 0, 'in-place inspector toggle must not trigger full boardRender');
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
const placeGeneographToolPanels = () => {};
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

// B4: Semantic ownership does not query photo records on camera frames.
new Function('assert', section(sceneSrc, 'geneoUpdateSceneGeometry', 'geneoPickCanvasCard')
    + sceneSrc.slice(0, sceneSrc.indexOf('function geneoCompareConnectorEntries'))
    + sceneSrc.slice(sceneSrc.indexOf('const GENEO_PERSON_DETAIL_STAGES'), sceneSrc.indexOf('function geneoDrawFallbackPerson'))
    + 'const geneoHasFormattedText = () => false;'
    + sceneSrc.slice(sceneSrc.indexOf('function geneoUpdateSceneGraphicsStatus('), sceneSrc.indexOf('function geneoMountSceneVisibility('))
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
const geneoPersonCardEffectiveSettings = () => { settingsLookups++; return { fields: { photo: true } }; };
const geneoPersonAvatarModel = () => ({ embeddedPhoto: false, primaryPhotoId: 'ph1', projectId: 'proj1' });
const getPhoto = () => { photoLookups++; return { id: 'ph1' }; };
const geneoPresentSceneCards = (_s, _v, _p, _c, nativeOnly) => { nativeSeen = nativeOnly; };
const geneoPresentSceneConnectorGroups = () => {};
const geneoSelectedNodeIdSet = () => new Set();
const geneoSelectedConnectionIdSet = () => new Set();

geneoPresentSceneVisibility(scene);
assert.equal(nativeSeen.has('p1'), false);
assert.equal(scene.detailByNode.get('p1'), 'marker');
assert.equal(photoLookups, 0);
assert.equal(settingsLookups, 0);

geneoPresentSceneVisibility(scene);
assert.equal(photoLookups, 0, 'camera frames do not resolve photo records');
pNode.width = 400;
pNode.height = 200;
geneoUpdateSceneGeometry([pNode]);
geneoPresentSceneVisibility(scene);
assert.equal(nativeSeen.has('p1'), false, 'identity detail remains eligible for Pixi');
assert.equal(scene.detailByNode.get('p1'), 'identity');
assert.equal(settingsLookups, 0);
`)(assert);

// Step 1: Wheel zoom reads wrap layout once before DOM writes and avoids post-write captureGeneographViewport.
const editorCoreSrc = read('geneograph-editor-core.js');
new Function('assert', section(editorCoreSrc, 'geneoScrollCamera', 'setGeneographZoom') + `
let rectCalls = 0;
let captureCalls = 0;
let flushCalls = 0;
let requestCalls = 0;
const stage = { style: {} };
const boardSpace = { style: { setProperty() {} }, querySelector: () => stage };
const wrap = {
    clientWidth: 1000, clientHeight: 800, scrollLeft: 100, scrollTop: 80,
    querySelector: () => boardSpace,
    getBoundingClientRect: () => { rectCalls++; return { left: 20, top: 30 }; }
};
const main = { querySelector: sel => sel === '[data-geneo-canvas-wrap]' ? wrap : {} };
const state = { geneoZoom: 50, geneoBoardViewports: {}, theme: 'light' };
const geneoCanvasRuntime = {
    bounds: { left: -500, top: -400, width: 2000, height: 1600 },
    zooming: true,
    sceneVisibility: { frame: { request: () => { requestCalls++; }, flush: () => { flushCalls++; } } }
};
const selectedGeneographBoard = () => ({ id: 'b1' });
const sceneWorldPoint = (cam, pt) => ({ x: (pt.x - cam.x) / cam.k, y: (pt.y - cam.y) / cam.k });
const sceneAnchorTranslation = (pt, screen, k) => ({ x: screen.x - pt.x * k, y: screen.y - pt.y * k });
const geneoGridStep = () => 1;
const geneoGridOrigin = () => 0;
const geneoDisplayZoom = () => state.geneoZoom;
const captureGeneographViewport = (id, snapshot) =>
{
    captureCalls++;
    assert.ok(Number.isFinite(snapshot?.center?.x) && Number.isFinite(snapshot?.center?.y));
    state.geneoBoardViewports[id] = { center: snapshot.center, zoom: state.geneoZoom };
};
const scheduleGeneographZoomSettle = () => {};
const GENEO_GRID_SIZE = 20;

const info = geneoViewportAnchorAtClient(220, 230);
assert.equal(rectCalls, 1);
state.geneoZoom = 100;
applyGeneographZoomToDom({ anchor: info.anchor, anchorScreen: info.anchorScreen, viewportSize: info.viewportSize, clientX: 220, clientY: 230, fromWheel: true });
assert.equal(rectCalls, 1, 'applyGeneographZoomToDom reuses anchorScreen without re-reading getBoundingClientRect');
assert.equal(captureCalls, 0, 'active wheel zoom defers the viewport save until settlement');
assert.equal(requestCalls, 0);
assert.equal(flushCalls, 1);
settleGeneographZoomCamera(geneoCanvasRuntime);
assert.equal(captureCalls, 1, 'settlement saves the final native-scroll camera');
assert.ok(Number.isFinite(state.geneoBoardViewports.b1?.center?.x) && state.geneoBoardViewports.b1.zoom === 100);
assert.equal(flushCalls, 2);
`)(assert);

// Step 2: selectionOnly skips connector SVG hydration while still passing canvas runs.
new Function('assert', section(sceneSrc, 'geneoPresentSceneConnectorGroups', 'geneoSyncConnectorPresentation') + `
let hydrateVisibleLen = -1;
let hydrateOverscanLen = -1;
let paintedRunsLen = -1;
const scene = { stage: {}, svg: { querySelector: () => null }, paths: new Map(), edgeEntries: new Map(), canvasEdges: new Set(), selectionOnly: true };
const geneoSelectedConnectionIdSet = () => new Set();
const geneoConnectorCanvasPlan = () => ({ runs: [{ entries: [] }], persistent: true });
const geneoCompareConnectorEntries = () => 0;
const hydrateSceneLayer = ({ visible, overscan }) => { hydrateVisibleLen = visible.length; hydrateOverscanLen = overscan.length; return { visiblePending: 0, pending: false }; };
const geneoPaintConnectorCanvas = (_s, _c, runs) => { paintedRunsLen = runs.length; return true; };
const geneoCanvasRuntime = { zooming: false };
const GENEO_EDGE_PATCH_LIMIT = 10;
const GENEO_CARD_BUDGET_MS = 8;
geneoPresentSceneConnectorGroups(scene, [{ key: 'e1' }, { key: 'e2' }], new Set(), { x: 0, y: 0, k: 0.2 });
assert.equal(hydrateVisibleLen, 0, 'selectionOnly skips non-pinned connector hydration');
assert.equal(hydrateOverscanLen, 0);
assert.equal(paintedRunsLen, 1, 'selectionOnly still repaints canvas overlay runs');
`)(assert);

// Step 3 (#542): Retained helpers refresh tool chrome, sidebar, nodes, connections, and canvas settings without boardRender.
new Function('assert', section(editorViewSrc, 'updateGeneographUndoRedoDisabled', 'nextGeneoObjectPosition') + `
let fullRenders = 0;
let sceneGeoNodes = [];
let connectorCalls = 0;
let selectionCalls = 0;
let rememberCalls = 0;
let visibilityRequests = 0;
let toolBound = 0;
let sidebarBound = 0;
let inspectorBound = 0;
const focusLog = [];
const classListMock = () => {
    const set = new Set();
    return {
        set,
        toggle(cls, force) { if (force === undefined) { if (set.has(cls)) set.delete(cls); else set.add(cls); } else if (force) set.add(cls); else set.delete(cls); },
        contains: cls => set.has(cls)
    };
};
const toolBtnSelect = { dataset: { geneoTool: 'select' }, classList: classListMock(), attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
const toolBtnPan = { dataset: { geneoTool: 'pan' }, classList: classListMock(), attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
const toolGroup = { classList: classListMock() };
const stageEl = { classList: classListMock(), querySelector: () => null };
const boardSpaceEl = { className: 'geneo-board-space pattern-dots', style: { setProperty() {} } };
const svgEl = {};
let inspectorEl = { scrollTop: 22, set outerHTML(_) { inspectorEl = { scrollTop: 0, querySelector: () => null }; } };
const searchInput = { value: 'Whisker', focus() { focusLog.push('search'); }, setSelectionRange(a, b) { focusLog.push(['range', a, b]); } };
let sidebarInner = { scrollTop: 18 };
const sidebar = {
    querySelector: sel => sel === '.geneo-sidebar' ? sidebarInner : sel === '#geneoLayerSearch' ? searchInput : null
};
const undoBtn = { disabled: true }, redoBtn = { disabled: true };
const node1 = { id: 'n1', type: 'note', x: 50, y: 60, width: 100, height: 60, visible: true };
let cardEl = {
    hasAttribute: () => false,
    setAttribute() {},
    replaceWith(next) { cardEl = next; }
};
const editorMain = {
    classList: classListMock(),
    insertAdjacentHTML() {},
    querySelector: sel => ({
        '[data-geneo-stage]': stageEl,
        '.geneo-board-space': boardSpaceEl,
        '.geneo-connections': svgEl,
        '.geneo-inspector': inspectorEl
    })[sel] || null
};
const editor = {
    querySelector: sel => sel === '.geneo-editor-main' ? editorMain : sel === '.geneo-tool-group' ? toolGroup : null,
    querySelectorAll: sel => sel === '[data-geneo-tool]' ? [toolBtnSelect, toolBtnPan] : []
};
const main = {
    querySelector: sel => ({
        '.geneo-editor': editor,
        '.geneo-editor-main': editorMain,
        '[data-geneo-undo]': undoBtn,
        '[data-geneo-redo]': redoBtn
    })[sel] || null
};
const scene = {
    stage: stageEl,
    svg: svgEl,
    cardTier: 'full',
    cards: new Map([['n1', cardEl]]),
    nodeById: new Map([['n1', node1]]),
    cardPaintCache: new Map([['n1', {}]]),
    nativeOnlyByNode: new Map([['n1', false]]),
    objectGeometryRevision: 1
};
const document = {
    activeElement: null,
    createElement: () => ({ content: {}, set innerHTML(_) { this.content.firstElementChild = { hasAttribute: () => false, setAttribute() {}, insertAdjacentHTML() {}, replaceWith() {} }; } })
};
const state = { geneoTool: 'select', geneoZoom: 100, language: 'en', geneoInspectorCollapsed: false };
const geneoHistoryRuntime = { undo: [{}], redo: [] };
const geneoCanvasRuntime = { bounds: { left: 0, top: 0, right: 1000, bottom: 1000 } };
const geneoPaintRuntime = { popover: null };
const selectedGeneographBoard = () => ({ id: 'b1', diagram: { canvas: { backgroundPattern: 'grid', alwaysShowSockets: true }, connections: [] } });
const geneoSceneCurrent = () => scene;
const geneoEffectiveCanvasTool = () => state.geneoTool;
const renderGeneographEditorPreserveScroll = () => { fullRenders++; };
const renderGeneoConnectionToolPanel = () => '';
const renderGeneoCreationToolPanel = () => '';
const geneoWithDiagramIndex = run => run();
const renderGeneographEditorSidebar = () => { sidebarInner = { scrollTop: 0 }; };
const bindGeneographSidebarControls = () => { sidebarBound++; };
const renderGeneographInspector = () => '<aside class="geneo-inspector"></aside>';
const bindGeneographEditor = () => { inspectorBound++; };
const placeGeneographToolPanels = () => {};
const geneoRequestSceneVisibility = () => { visibilityRequests++; };
const geneoSelectedNodeIdSet = () => new Set(['n1']);
const geneoSelectedConnectionIdSet = () => new Set();
const geneoNodeEffectiveVisible = n => n.visible !== false;
const renderGeneographObject = n => '<article id="' + n.id + '"></article>';
const renderGeneographResizeHandles = () => '<div></div>';
const bindGeneographCanvasObjects = () => { toolBound++; };
const geneoUpdateSceneGeometry = nodes => { sceneGeoNodes.push(...nodes); };
const geneoFitPlaceCard = () => false;
const renderGeneographConnectors = () => { connectorCalls++; };
const refreshGeneographConnectionSelection = () => { selectionCalls++; };
const rememberGeneographSelection = () => { rememberCalls++; };
const geneoGridStep = () => 1;
const geneoGridOrigin = () => 0;
const GENEO_GRID_SIZE = 20;

refreshGeneographToolChrome({ action: null });
assert.equal(toolBtnSelect.attrs['aria-pressed'], 'true');
assert.equal(toolBtnPan.attrs['aria-pressed'], 'false');
assert.equal(undoBtn.disabled, false);

refreshGeneographSidebarOnly({ action: null, preserveFocusSelector: '#geneoLayerSearch', caretEnd: true });
assert.equal(sidebarInner.scrollTop, 18);
assert.equal(sidebarBound, 1);
assert.deepEqual(focusLog, ['search', ['range', 7, 7]]);

refreshGeneographNodesRetained([node1], { action: null, rebuildConnectors: true });
assert.equal(sceneGeoNodes.length, 1);
assert.equal(connectorCalls, 1);
assert.equal(toolBound, 1);
assert.equal(inspectorBound, 1);

refreshGeneographConnectionsRetained([], { action: null });
assert.equal(connectorCalls, 2);
assert.equal(selectionCalls, 1);

refreshGeneographCanvasSettingRetained({ action: null });
assert.equal(boardSpaceEl.className, 'geneo-board-space pattern-grid');
assert.equal(stageEl.classList.contains('show-sockets'), true);
assert.equal(scene.cardPaintCache.size, 0);
assert.equal(scene.objectGeometryRevision, 2);
assert.equal(fullRenders, 0, 'all retained #542 helpers must avoid full boardRender');
assert.ok(visibilityRequests >= 2 && rememberCalls >= 2);
`)(assert);

// Step 6 (#542 layerSearch): skips empty-query connection label scan, caps broad auto-expansion (>80 connections), and patches listOnly without replacing #geneoLayerSearch.
const sidebarSrc = read('geneograph-sidebar.js');
new Function('assert', section(sidebarSrc, 'renderGeneographEditorSidebar', 'geneoConnectionEndpointNames') + `
let labelCalls = 0;
let fullMounts = 0;
let listMounts = 0;
const filterTrigger = { classList: { toggle() {} } };
const layerListEl = { _html: '', set innerHTML(v) { this._html = v; listMounts++; } };
const sidebar = {
    _html: '',
    set innerHTML(v) { this._html = v; fullMounts++; },
    querySelector: sel => sel === '.geneo-layer-list' ? layerListEl : sel === '[data-geneo-item-filter-trigger]' ? filterTrigger : null
};
const state = { geneoLayerSearch: '', geneoCollapsedPanels: {}, geneoItemFilter: { types: [], status: 'all' }, geneoItemFilterOpen: false };
const icon = { chevron: '>', mapCenter: 'o', eye: 'e', eyeOff: 'eo', lock: 'l', unlock: 'u', link: '-', filter: 'f' };
const geneoText = key => key;
const i18nT = key => key;
const geneoNodeTypeLabel = type => type;
const escapeHtml = v => String(v);
const personSearchTokens = q => q.trim().toLowerCase().split(/\\s+/).filter(Boolean);
const personSearchHaystack = (_p, extra) => extra.join(' ').toLowerCase();
const personSearchMatches = (toks, hay) => toks.every(tok => hay.includes(tok));
const geneoSelectedNodeIdSet = () => new Set();
const geneoSelectedConnectionIdSet = () => new Set();
const geneoConnectionDisclosureState = new Map();
const geneoConnectionDisclosureSelection = new Map();
const geneoItemFilterMatches = () => true;
const geneoNodeEffectiveVisible = () => true;
const geneoConnectionEffectiveVisible = () => true;
const geneoNodeEffectiveLocked = () => false;
const geneoNodeTitle = n => n.title || n.id;
const geneoNodeIcon = () => '';
const renderGeneographLayerNameCell = (_t, _id, name) => name;
const geneoLayerRenameMatches = () => false;
const geneoConnectionLabel = c => { labelCalls++; return c.id; };
const geneoDefaultConnectionLabel = c => { labelCalls++; return c.id; };
const geneoConnectionKindLabel = () => 'Link';
const geneoSidebarConnectionOwner = c => c.owner;
const geneoEffectiveConnectionStyle = () => ({ line: { enabled: true } });
const normalizeGeneographLayerName = v => v || '';
const renderGeneoAllBoardsNavigationButton = () => '';
const renderGeneoItemFilterMenu = () => '';
const document = { activeElement: null };
const geneoLayerRowKey = () => null;
let items = [];
const mountGeneographLayerList = next => { items = next; };

const n1 = { id: 'n1', type: 'person', personId: 'p1', title: 'Person Match', order: 1, visible: true, locked: false };
const connections = [];
for (let i = 0; i < 90; i++) connections.push({ id: 'c' + i, kind: 'visual', owner: 'n1', visible: true });
const board = { id: 'b1', diagram: { nodes: [n1], people: [{ id: 'p1' }], families: [], connections } };

renderGeneographEditorSidebar(board);
assert.equal(labelCalls, 0, 'empty query skips building connection search labels');
assert.equal(fullMounts, 1);

state.geneoLayerSearch = 'c';
renderGeneographEditorSidebar(board, { listOnly: true });
assert.equal(fullMounts, 1, 'listOnly preserves existing sidebar shell and search input');
assert.equal(listMounts, 1);
assert.deepEqual(items.map(item => [item.id, item.collapsed, item.end]), [['n1', true, 1]],
    'broad search matching >80 connections keeps connection disclosures collapsed');

board.diagram.connections = connections.slice(0, 5);
state.geneoLayerSearch = 'c0';
renderGeneographEditorSidebar(board, { listOnly: true });
assert.equal(listMounts, 2);
assert.deepEqual(items.map(item => item.id), ['n1', 'c0'],
    'narrow search <=80 connections auto-expands matching disclosures');
`)(assert);

// Step 5 (#542 follow-up): connectionSelection disclosure uses listOnly sidebar refresh.
new Function('assert', section(editorViewSrc, 'refreshGeneographSelection', 'refreshGeneographRouteInspector') + `
const sidebarRenderCalls = [];
const sidebarBindCalls = [];
const state = {
    activeModule: 'Geneograph',
    geneoView: 'board',
    geneoItemFilter: { status: 'all' },
    geneoInspectorCollapsed: true,
    geneoInlineEditNodeId: null,
    selectedGeneoNodeId: null,
    selectedGeneoConnectionId: 'c-new',
    selectedGeneoWaypointIndex: null
};
const board = { id: 'b1', diagram: { nodes: [], connections: [{ id: 'c-new' }] } };
const sidebarEl = { scrollTop: 0 };
const sidebar = { querySelector: sel => sel === '.geneo-sidebar' ? sidebarEl : null, querySelectorAll: () => [] };
const inspector = { scrollTop: 0 };
const stage = { querySelector: () => null, querySelectorAll: () => [] };
const editorMain = { querySelector: sel => sel === '.geneo-sidebar' ? sidebar : sel === '.geneo-inspector' ? inspector : sel === '[data-geneo-stage]' ? stage : null };
const main = { querySelector: sel => sel === '.geneo-editor-main' ? editorMain : sel === '[data-geneo-stage]' ? stage : sel === '.geneo-inspector' ? inspector : null };
const document = { activeElement: null };
const appPerf = { geneoAction: (_a, fn) => fn(), geneoMeasure: (_s, fn) => fn() };
const geneoImageCropRuntime = null;
const geneoPaintRuntime = {};
const closeGeneographObjectContextMenu = () => {};
const geneoSelectedNodeIdSet = () => new Set();
const geneoSelectedConnectionIdSet = () => new Set(['c-new']);
const geneoPresentedSelections = new WeakMap([[stage, {
    diagram: board.diagram, nodes: new Set(), connections: new Set(),
    primary: null, connection: null, waypoint: null, resizeId: null
}]]);
const rememberGeneographSelection = () => {};
const selectedGeneographBoard = () => board;
const refreshGeneographConnectionSelection = () => {};
const renderGeneographEditorSidebar = (_b, opts) => sidebarRenderCalls.push(opts || {});
const bindGeneographSidebarControls = opts => sidebarBindCalls.push(opts || {});
const geneoLayerListHas = () => false;
const geneoRefreshSceneSelection = () => {};
const updateGeneographToolbarDisabled = () => {};
const syncGeneographInspectorToggleControls = () => {};
const updateGeneographUndoRedoDisabled = () => {};
const updateGeneographObjectActionControls = () => {};

refreshGeneographSelection('connectionSelection');
assert.deepEqual(sidebarRenderCalls, [{ listOnly: true }], 'connectionSelection uses listOnly sidebar refresh');
assert.deepEqual(sidebarBindCalls, [{ listOnly: true }], 'connectionSelection binds only layer list controls');
`)(assert);

// #869: leaving the inspector name field saves the name and lets the press that ended the edit finish.
new Function('assert', section(read('geneograph-person-controls.js'), 'refreshGeneographRenamedEntity', 'bindGeneographPersonFontControls') + `
const element = (extra = {}) => ({ hidden: false, listeners: {}, focus() {}, select() {},
    addEventListener(type, handler) { this.listeners[type] = handler; }, ...extra });
const node = { id: 'panel', name: 'Old' };
const state = { activeModule: 'Geneograph', geneoView: 'board' };
let label = 'Old', inspectorRefreshes = 0, fullRenders = 0, pressed = null, pointerUp = null, parts;
const card = { getAttribute: () => label, setAttribute: (_name, value) => { label = value; } };
const document = { activeElement: null, querySelector: () => pressed, getElementById: () => null,
    addEventListener: (type, handler) => { pointerUp = handler; } };
const setTimeout = handler => handler();
const requestAnimationFrame = () => {};
const main = { querySelector: () => null };
const selectedGeneographNode = () => node;
const normalizeGeneographLayerName = value => String(value || '').trim();
const geneoNodeTitle = item => item.name;
const renameGeneographEntity = (_type, _id, name) => { node.name = name; };
const geneoSceneCurrent = () => ({ cards: new Map([['panel', card]]) });
const geneoInvalidateSceneNodePaint = () => {};
const refreshGeneographInspectorOnly = () => { inspectorRefreshes++; };
const refreshGeneographSidebarOnly = () => {};
const updateGeneographUndoRedoDisabled = () => {};
const renderGeneographEditorPreserveScroll = () => { fullRenders++; };
const edit = value =>
{
    parts = { '[data-geneo-header-rename]': element(), '[data-geneo-header-name]': element(),
        '[data-geneo-header-name-input]': element({ hidden: true, value: node.name }) };
    bindGeneographNodeHeader({ querySelector: selector => parts[selector] || null });
    parts['[data-geneo-header-rename]'].listeners.click();
    const input = parts['[data-geneo-header-name-input]'];
    input.value = value;
    return input.listeners;
};
const key = name => ({ key: name, preventDefault() {}, stopPropagation() {} });

edit('Canvas click').blur();
assert.deepEqual([node.name, label, inspectorRefreshes, fullRenders], ['Canvas click', 'Canvas click', 1, 0],
    'a canvas press saves the name without replacing the canvas');
pressed = {};
edit('Row click').blur();
assert.deepEqual([node.name, inspectorRefreshes], ['Row click', 1], 'the name is saved at once, the redraw waits for the click');
pointerUp();
assert.equal(inspectorRefreshes, 2);
const cancelled = edit('Cancelled');
cancelled.keydown(key('Escape'));
cancelled.blur();
assert.equal(node.name, 'Row click', 'Escape keeps the saved name');
edit('Entered').keydown(key('Enter'));
assert.equal(node.name, 'Entered');
`)(assert);
assert.match(read('geneograph-controls.js'), /focused\.matches\('\[data-geneo-header-name-input\]'\)/,
    'a canvas press takes focus from the name field');

// A new panel title also names the panel; clearing the title keeps a name the user gave it.
new Function('assert', section(read('geneograph-model.js'), 'geneoSetNodeField', 'geneoReplaceBoardDiagram') + `
const panel = { type: 'panel', name: 'Own name', title: 'Old' };
geneoSetNodeField(panel, 'description', 'Text');
geneoSetNodeField(panel, 'title', '');
assert.deepEqual([panel.name, panel.title, panel.description], ['Own name', '', 'Text']);
geneoSetNodeField(panel, 'title', 'New title');
assert.deepEqual([panel.name, panel.title], ['', 'New title']);
`)(assert);

console.log('Geneograph editor responsiveness: inspectorToggle, multi-node fast commit, midpoint alignment, nativeOnly cache, wheel zoom, marquee/selection, #542 retained helpers and layerSearch passed.');
