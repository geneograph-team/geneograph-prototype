'use strict';

const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const section = require('./source-section.cjs');

const runtimeSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-runtime.js'), 'utf8');
const editorCoreSrc = geneographFiles.source('editor-core');
const pointerSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-pointer.js'), 'utf8');

// 1. Same-frame zoom publication (button + wheel), zoom-out anchor preservation, and settle ordering.
new Function('assert', runtimeSrc + '\n'
    + section(editorCoreSrc, 'geneoScrollCamera', 'queueGeneographWheelZoom') + `
let nextTimerId = 1;
const scheduledTimers = new Map();
const setTimeout = (fn, ms) =>
{
    const id = nextTimerId++;
    scheduledTimers.set(id, { fn, ms });
    return id;
};
const clearTimeout = id => { scheduledTimers.delete(id); };
let rafQueue = [];
const requestAnimationFrame = fn => { rafQueue.push(fn); return rafQueue.length; };
const cancelAnimationFrame = () => {};

const cardEl = { style: { left: '900px', top: '900px' } };
const stage = { style: {} };
const svgAttrs = new Map();
const svg = { setAttribute(k, v) { svgAttrs.set(k, v); } };
const props = new Map();
const boardSpace = {
    style: { setProperty(k, v) { props.set(k, v); } },
    querySelector: sel => sel === '[data-geneo-stage]' ? stage : null
};
const wrap = {
    clientWidth: 1440,
    clientHeight: 900,
    scrollLeft: 400,
    scrollTop: 300,
    querySelector: sel => sel === '.geneo-board-space' ? boardSpace : null,
    getBoundingClientRect: () => ({ left: 0, top: 0 })
};
const value = {};
const main = { querySelector: sel => sel === '[data-geneo-canvas-wrap]' ? wrap : value };
const state = {
    geneoZoom: 50,
    geneoBoardViewports: {},
    activeModule: 'Geneograph',
    geneoView: 'board'
};
const selectedGeneographBoard = () => ({ id: 'b-zoom' });
let geneoCanvasRuntime = createGeneoCanvasRuntime('b-zoom');
let geneoPointerState = { kind: 'pan', wrap, left: 430, top: 320,
    clientX: 500, clientY: 400, lastClientX: 530, lastClientY: 420, moved: true };
geneoCanvasRuntime.bounds = { left: -900, top: -900, right: 6200, bottom: 3787.5, width: 7100, height: 4687.5 };
const sceneSnapshots = [];
let sceneRequests = 0, sceneFlushes = 0, fullRebuilds = 0, disposed = 0, pendingExpansionRuns = 0;
const scene = {
    stage,
    svg,
    cards: new Map([['c1', cardEl]]),
    nodeById: new Map([['c1', { id: 'c1', x: 0, y: 0 }]]),
    frame: {
        request() { sceneRequests++; },
        flush(snapshot)
        {
            sceneFlushes++;
            sceneSnapshots.push({
                transform: stage.style.transform,
                boardWidth: boardSpace.style.width,
                scrollLeft: wrap.scrollLeft,
                scrollTop: wrap.scrollTop,
                camera: snapshot?.camera,
                boundsLeft: geneoCanvasRuntime.bounds.left,
                zooming: geneoCanvasRuntime.zooming
            });
        }
    }
};
geneoCanvasRuntime.sceneVisibility = scene;
const geneoSceneCurrent = () => scene;
const geneoCurrentViewportCenter = () => ({ x: 400, y: 300 });
const geneoDisposeSceneVisibility = () => { disposed++; };
const cancelGeneographViewportRestore = () => {};
const captureGeneographViewport = () => {};
const expandGeneographCanvasNearEdge = () => { pendingExpansionRuns++; };
const renderGeneographEditorPreserveCenter = () => { fullRebuilds++; };
const sceneAnchorTranslation = (point, screen, zoom) => ({ x: screen.x - point.x * zoom, y: screen.y - point.y * zoom });
const sceneWorldPoint = (camera, point) => ({ x: (point.x - camera.x) / camera.k, y: (point.y - camera.y) / camera.k });
const geneoGridStep = () => 1;
const geneoGridOrigin = (v) => v;
const geneoDisplayZoom = () => state.geneoZoom;
const GENEO_GRID_SIZE = 20;
const geneoApplySocketZoom = () => {};

// Button zoom publishes synchronously in the same frame and schedules idle settle timer AFTER flush.
assert.equal(setGeneographZoom(40, { center: { x: 400, y: 300 } }), true);
assert.equal(sceneFlushes, 1);
assert.equal(sceneRequests, 0);
assert.equal(sceneSnapshots.at(-1).transform, 'translate(600px, 270px) scale(0.4)');
assert.equal(sceneSnapshots.at(-1).zooming, true, 'scene flush runs before idle settle clears zooming');
assert.equal(scheduledTimers.size, 1);

// Wheel zoom (even when zooming out all the way to 10% on a small board) flushes synchronously
// AND expands bounds so the anchored cursor point does not clamp to 0!
const anchor = { x: 400, y: 300 };
const anchorScreen = { x: 720, y: 450 };
assert.equal(setGeneographZoom(10, {
    anchor,
    anchorScreen,
    viewportSize: { width: 1440, height: 900 },
    fromWheel: true
}), true);
assert.equal(sceneFlushes, 2, 'wheel zoom publishes the active transform synchronously');
assert.equal(sceneRequests, 0, 'wheel zoom must not defer PixiJS to next frame');
assert.equal(wrap.scrollLeft, 400, 'native scroll remains fixed through wheel updates');
assert.equal(wrap.scrollTop, 300);
assert.equal(geneoPointerState.left, 430, 'zoom during a held pan keeps its native baseline until settlement');
assert.equal(boardSpace.style.width, undefined, 'scrollable width is not written during zoom');
assert.deepEqual(sceneWorldPoint(sceneSnapshots.at(-1).camera, anchorScreen), anchor);
assert.equal(scheduledTimers.size, 1, 'rapid consecutive zoom ticks reset a single idle settle timer');

// Simulated rapid consecutive ticks keep zooming=true until the single idle timer fires.
setGeneographZoom(15, { anchor, anchorScreen, viewportSize: { width: 1440, height: 900 }, fromWheel: true });
setGeneographZoom(20, { anchor, anchorScreen, viewportSize: { width: 1440, height: 900 }, fromWheel: true });
assert.equal(geneoCanvasRuntime.zooming, true);
assert.equal(scheduledTimers.size, 1);
const [[settleId, settleWithCamera]] = [...scheduledTimers.entries()];
scheduledTimers.delete(settleId);
settleWithCamera.fn();
assert.equal(geneoCanvasRuntime.activeZoomCamera, null);
assert.equal(stage.style.transform, 'scale(0.2)');
assert.ok(geneoCanvasRuntime.bounds.width * 0.2 >= 1440);
assert.deepEqual(sceneWorldPoint(geneoScrollCamera(wrap, geneoCanvasRuntime.bounds, 0.2), anchorScreen), anchor);
assert.deepEqual([geneoPointerState.left, geneoPointerState.top, geneoPointerState.clientX, geneoPointerState.clientY],
    [wrap.scrollLeft, wrap.scrollTop, 530, 420], 'settlement rebases the held pan to the last pointer and actual scroll');
sceneRequests = 0;
geneoPointerState = null;
setGeneographZoom(15, { anchor, anchorScreen, viewportSize: { width: 1440, height: 900 }, fromWheel: true });
geneoPointerState = { kind: 'pan', wrap, left: wrap.scrollLeft, top: wrap.scrollTop,
    clientX: 510, clientY: 475, lastClientX: 510, lastClientY: 475 };
const [[panSettleId, panSettle]] = [...scheduledTimers.entries()];
scheduledTimers.delete(panSettleId);
panSettle.fn();
assert.deepEqual([geneoPointerState.left, geneoPointerState.top], [wrap.scrollLeft, wrap.scrollTop],
    'pan started during pending zoom uses the settled native scroll offsets');
assert.equal(geneoPointerState.clientX, 510);
geneoPointerState = null;
sceneRequests = 0;
setGeneographZoom(20, { anchor, anchorScreen, viewportSize: { width: 1440, height: 900 }, fromWheel: true });

// Stale timer suppression on board switch / cancelGeneographZoomFrame.
const oldRuntime = geneoCanvasRuntime;
const [staleTimerId] = [...scheduledTimers.keys()];
const staleTimerEntry = scheduledTimers.get(staleTimerId);
cancelGeneographZoomFrame();
assert.equal(scheduledTimers.size, 0, 'cancelGeneographZoomFrame clears pending settle timer');
assert.equal(disposed, 1);
geneoCanvasRuntime = createGeneoCanvasRuntime('other-board');
staleTimerEntry.fn();
assert.equal(geneoCanvasRuntime.sceneVisibility, undefined);
assert.equal(fullRebuilds, 0);

// Settling on active runtime clears zooming, releases suppressEdgeExpansion, and drains pending edge expansion.
geneoCanvasRuntime = oldRuntime;
geneoCanvasRuntime.sceneVisibility = scene;
geneoCanvasRuntime.zooming = true;
geneoCanvasRuntime.suppressEdgeExpansion = true;
geneoCanvasRuntime.pendingEdgeExpansion = true;
scheduleGeneographZoomSettle(geneoCanvasRuntime);
assert.equal(scheduledTimers.size, 1);
const [[, activeSettle]] = [...scheduledTimers.entries()];
activeSettle.fn();
assert.equal(geneoCanvasRuntime.zooming, false);
assert.equal(geneoCanvasRuntime.suppressEdgeExpansion, false);
assert.equal(sceneRequests, 1, 'settle requests post-zoom hydration once');
`)(assert);

// 2. Anticipatory edge expansion math, continuous mid-pan baseline compensation, non-pan deferral & world limits.
new Function('assert', runtimeSrc + '\n'
    + section(editorCoreSrc, 'geneoComputeEdgeExpansion', 'geneoApplyCanvasBounds') + '\n'
    + section(editorCoreSrc, 'geneoApplyCanvasBounds', 'applyGeneographZoomToDom') + '\n'
    + section(editorCoreSrc, 'expandGeneographCanvasNearEdge', 'geneoCanvasPointForNode') + `
let captured = 0, flushes = 0, rebuilds = 0;
const card = { style: { left: '0px', top: '0px' } };
const stage = { style: { width: '', height: '' } };
const svgAttrs = new Map();
const svg = { setAttribute(k, v) { svgAttrs.set(k, v); } };
const props = new Map();
const boardSpace = { style: { width: '', height: '', setProperty(k, v) { props.set(k, v); } } };
const wrap = {
    clientWidth: 1440,
    clientHeight: 900,
    scrollLeft: 500,
    scrollTop: 500,
    querySelector: sel => sel === '.geneo-board-space' ? boardSpace : null
};
const main = { querySelector: sel => sel === '[data-geneo-canvas-wrap]' ? wrap : null };
const state = { geneoZoom: 10 }; // 0% zoom
let geneoPointerState = null;
const requestAnimationFrame = fn => { fn(); return 1; };
const cancelAnimationFrame = () => {};
const geneoGridStep = () => 5;
const geneoGridOrigin = v => v;
const geneoCurrentViewportCenter = () => ({ x: 0, y: 0 });
const captureGeneographViewport = () => { captured++; };
const renderGeneographEditorPreserveCenter = () => { rebuilds++; };
const scene = {
    stage,
    svg,
    cards: new Map([['n1', card]]),
    nodeById: new Map([['n1', { id: 'n1', x: 100, y: 200 }]]),
    frame: { request() {}, flush() { flushes++; } }
};
const geneoSceneCurrent = () => scene;
const geneoCanvasRuntime = createGeneoCanvasRuntime('b-pan');
geneoCanvasRuntime.bounds = { left: -900, top: -900, right: 20100, bottom: 14100, width: 21000, height: 15000 };

// Low-zoom (10%) step scales with viewport/zoom and aligns to step multiple (100) -> exact integer scroll delta!
const expCorner = geneoComputeEdgeExpansion(
    geneoCanvasRuntime.bounds,
    { scrollLeft: 10, scrollTop: -120, clientWidth: 1440, clientHeight: 900 },
    0.1,
    { targetScrollLeft: 10, targetScrollTop: -120 }
);
assert.ok(expCorner, 'top-left corner triggers anticipatory two-axis growth');
assert.equal(expCorner.deltaLeftWorld % 100, 0);
assert.equal(expCorner.deltaTopWorld % 100, 0);
assert.equal(Number.isInteger(expCorner.deltaScrollX), true);
assert.equal(Number.isInteger(expCorner.deltaScrollY), true);
assert.ok(10 + expCorner.deltaScrollX > 160, '0% zoom horizontal growth exceeds threshold in one step');
assert.ok(-120 + expCorner.deltaScrollY > 160, '0% zoom vertical deficit covered + buffer in one step');

// Fractional zoom (15%) maintains integer scroll delta because world delta is multiple of 100.
const exp15 = geneoComputeEdgeExpansion(
    geneoCanvasRuntime.bounds,
    { scrollLeft: -50, scrollTop: 100, clientWidth: 1440, clientHeight: 900 },
    0.15,
    { targetScrollLeft: -50, targetScrollTop: 100 }
);
assert.equal(Number.isInteger(exp15.deltaScrollX), true, 'fractional 15% zoom produces integer scroll compensation');
assert.equal(Number.isInteger(exp15.deltaScrollY), true);

// Active pan gesture expands mid-drag without releasing, compensates pan baseline + scroll + DOM cards + SVG in one frame.
wrap.scrollLeft = 400;
wrap.scrollTop = 400;
geneoPointerState = { kind: 'pan', clientX: 500, clientY: 500, left: 400, top: 400, wrap, moved: true };
const worldBeforeX = (wrap.scrollLeft + 720) / 0.1 + geneoCanvasRuntime.bounds.left;
const worldBeforeY = (wrap.scrollTop + 450) / 0.1 + geneoCanvasRuntime.bounds.top;
const targetLeft = geneoPointerState.left - 350; // 50 (< threshold)
const targetTop = geneoPointerState.top - 520;  // -120 (< 0)
assert.equal(geneoEnsurePanEdgeExpansion(geneoPointerState, targetLeft, targetTop), true);
assert.equal(flushes, 1, 'pan edge expansion flushes scene synchronously in same frame');
assert.equal(rebuilds, 0, 'pan edge expansion never triggers full editor rebuild');
const worldAfterX = (wrap.scrollLeft + 720) / 0.1 + geneoCanvasRuntime.bounds.left;
const worldAfterY = (wrap.scrollTop + 450) / 0.1 + geneoCanvasRuntime.bounds.top;
assert.ok(Math.abs(worldAfterX - (worldBeforeX - 350 / 0.1)) < 0.01, 'world X advances by exact pointer delta across left growth');
assert.ok(Math.abs(worldAfterY - (worldBeforeY - 520 / 0.1)) < 0.01, 'world Y advances by exact pointer delta across top growth');
assert.equal(card.style.left, (100 - geneoCanvasRuntime.bounds.left) + 'px', 'retained card X updated to new bounds.left');
assert.equal(svgAttrs.get('viewBox'),
    geneoCanvasRuntime.bounds.left + ' ' + geneoCanvasRuntime.bounds.top + ' '
    + geneoCanvasRuntime.bounds.width + ' ' + geneoCanvasRuntime.bounds.height);

// Repeated right/bottom edge growth in the same pan gesture also advances seamlessly.
const prevRight = geneoCanvasRuntime.bounds.right;
const maxScrollRight = geneoCanvasRuntime.bounds.width * 0.1 - wrap.clientWidth;
geneoPointerState.left = maxScrollRight + 300;
assert.equal(geneoEnsurePanEdgeExpansion(geneoPointerState, maxScrollRight + 300, wrap.scrollTop), true);
assert.ok(geneoCanvasRuntime.bounds.right > prevRight, 'right edge grows anticipatorily mid-pan');
assert.equal(wrap.scrollLeft, maxScrollRight + 300, 'rightward scroll advances past old limit without clamping');

// Non-pan gestures (e.g. move-group) still defer edge expansion.
geneoPointerState = { kind: 'move-group', pointerId: 1 };
assert.equal(expandGeneographCanvasNearEdge({ immediate: true, targetScrollLeft: 0, targetScrollTop: 0 }), false);
assert.equal(geneoCanvasRuntime.pendingEdgeExpansion, true);

// World limits clamp cleanly on both left and right and stop expanding once reached.
const leftBoundExp = geneoComputeEdgeExpansion(
    { left: -GENEO_WORLD_LIMIT + 200, top: -900, right: GENEO_WORLD_LIMIT - 200, bottom: 900,
      width: (GENEO_WORLD_LIMIT - 200) * 2, height: 1800 },
    { scrollLeft: 10, scrollTop: 500, clientWidth: 1440, clientHeight: 900 },
    1,
    { targetScrollLeft: 10, targetScrollTop: 500 }
);
assert.equal(leftBoundExp.next.left, -GENEO_WORLD_LIMIT);
const rightBoundExp = geneoComputeEdgeExpansion(
    leftBoundExp.next,
    { scrollLeft: leftBoundExp.next.width - 1450, scrollTop: 500, clientWidth: 1440, clientHeight: 900 },
    1
);
assert.equal(rightBoundExp.next.right, GENEO_WORLD_LIMIT);
assert.equal(geneoComputeEdgeExpansion(rightBoundExp.next,
    { scrollLeft: 0, scrollTop: 500, clientWidth: 1440, clientHeight: 900 }, 1), null,
    'stops safely once ±GENEO_WORLD_LIMIT is reached at left edge');
assert.equal(geneoComputeEdgeExpansion(rightBoundExp.next,
    { scrollLeft: rightBoundExp.next.width - 1440, scrollTop: 500, clientWidth: 1440, clientHeight: 900 }, 1), null,
    'stops safely once ±GENEO_WORLD_LIMIT is reached at right edge');
`)(assert);

// 3. Idle bounds shrink-back, clamping-safe scroll compensation, Home content centering, and Focus target center.
const editorViewSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-editor-view.js'), 'utf8');
const controlsSrc = geneographFiles.source('controls');

new Function('assert', runtimeSrc + '\n'
    + section(editorCoreSrc, 'geneoContentBounds', 'geneoCurrentViewportCenter') + '\n'
    + section(editorCoreSrc, 'geneoComputeEdgeExpansion', 'geneoApplyCanvasBounds') + '\n'
    + section(editorCoreSrc, 'geneoApplyCanvasBounds', 'applyGeneographZoomToDom') + '\n'
    + section(editorCoreSrc, 'geneoContentCenter', 'geneoCanvasPointForNode') + `
let flushes = 0, captures = 0, restores = 0;
let state = { activeModule: 'Geneograph', geneoView: 'board', geneoZoom: 100 };
let geneoPointerState = null;
const GENEO_GRID_SIZE = 20;
const geneoApplySocketZoom = () => {};
const setTimeout = fn => 1;
const clearTimeout = () => {};
const cancelGeneographViewportRestore = () => {};
const captureGeneographViewport = () => { captures++; };
const geneoGridStep = () => 1;
const geneoGridOrigin = v => v;
const renderGeneographEditorPreserveCenter = () => {};
const geneoFamilyJunction = () => ({ x: 0, y: 0 });
const geneoWithDiagramIndex = run => run();
let selectedNodes = new Set();
let selectedConns = new Set();
const diagram = {
    nodes: [
        { id: 'n1', x: 0, y: 0, width: 200, height: 100, visible: true },
        { id: 'n2', x: 600, y: 400, width: 200, height: 100, visible: true }
    ],
    connections: [
        { id: 'c1', kind: 'visual', visible: true, source: { nodeId: 'n1' }, target: { nodeId: 'n2' } }
    ],
    families: []
};
const selectedGeneographBoard = () => ({ id: 'b-shrink', diagram });
const selectedGeneographDiagram = () => diagram;
const getGeneographNode = id => diagram.nodes.find(n => n.id === id) || null;
const getGeneographConnection = id => diagram.connections.find(c => c.id === id) || null;
const geneoSelectedNodeIdSet = () => new Set(selectedNodes);
const geneoSelectedConnectionIdSet = () => new Set(selectedConns);
const geneoNodeEffectiveVisible = node => node.visible !== false;
const geneoConnectionEffectiveVisible = conn => conn.visible !== false;
const geneoConnectionPoints = conn => conn.id === 'c1' ? [{ x: 200, y: 50 }, { x: 600, y: 450 }] : [];

const card1 = { style: { left: '0px', top: '0px' } };
const card2 = { style: { left: '0px', top: '0px' } };
const stage = { style: { width: '', height: '' } };
const svg = { setAttribute() {} };
let boardPxWidth = 30000;
let boardPxHeight = 20000;
const boardSpace = {
    style: {
        get width() { return boardPxWidth + 'px'; },
        set width(v) { boardPxWidth = parseFloat(v); clampScroll(); },
        get height() { return boardPxHeight + 'px'; },
        set height(v) { boardPxHeight = parseFloat(v); clampScroll(); },
        setProperty() {}
    }
};
let rawScrollLeft = 24000;
let rawScrollTop = 16000;
const wrap = {
    clientWidth: 1440,
    clientHeight: 900,
    get scrollLeft() { return rawScrollLeft; },
    set scrollLeft(v) { rawScrollLeft = Math.max(0, Math.min(Math.max(0, boardPxWidth - 1440), v)); },
    get scrollTop() { return rawScrollTop; },
    set scrollTop(v) { rawScrollTop = Math.max(0, Math.min(Math.max(0, boardPxHeight - 900), v)); },
    querySelector: sel => sel === '.geneo-board-space' ? boardSpace : null
};
function clampScroll()
{
    rawScrollLeft = Math.max(0, Math.min(Math.max(0, boardPxWidth - 1440), rawScrollLeft));
    rawScrollTop = Math.max(0, Math.min(Math.max(0, boardPxHeight - 900), rawScrollTop));
}
const main = { querySelector: sel => sel === '[data-geneo-canvas-wrap]' ? wrap : null };
const scene = {
    stage,
    svg,
    cards: new Map([['n1', card1], ['n2', card2]]),
    nodeById: new Map(diagram.nodes.map(n => [n.id, n])),
    frame: { request() {}, flush() { flushes++; } }
};
const geneoSceneCurrent = () => scene;
let geneoCanvasRuntime = createGeneoCanvasRuntime('b-shrink');
geneoCanvasRuntime.sceneVisibility = scene;

const restoreGeneographViewportCenter = point =>
{
    restores++;
    const zoom = state.geneoZoom / 100;
    wrap.scrollLeft = (point.x - geneoCanvasRuntime.bounds.left) * zoom - wrap.clientWidth / 2;
    wrap.scrollTop = (point.y - geneoCanvasRuntime.bounds.top) * zoom - wrap.clientHeight / 2;
    return true;
};

// Huge empty bounds on all 4 sides when viewport is back near content at 100% zoom:
geneoCanvasRuntime.bounds = { left: -12000, top: -8000, right: 18000, bottom: 12000, width: 30000, height: 20000 };
boardPxWidth = 30000;
boardPxHeight = 20000;
rawScrollLeft = 12000; // viewLeft = 0
rawScrollTop = 8000;   // viewTop = 0
const worldCamBeforeX = geneoCanvasRuntime.bounds.left + wrap.scrollLeft;
const worldCamBeforeY = geneoCanvasRuntime.bounds.top + wrap.scrollTop;

assert.equal(shrinkGeneographCanvasBounds(), true, 'idle shrink reclaims empty expanded area');
assert.ok(geneoCanvasRuntime.bounds.left > -12000, 'left empty expansion shrinks');
assert.ok(geneoCanvasRuntime.bounds.right < 18000, 'right empty expansion shrinks');
assert.ok(geneoCanvasRuntime.bounds.top > -8000, 'top empty expansion shrinks');
assert.ok(geneoCanvasRuntime.bounds.bottom < 12000, 'bottom empty expansion shrinks');
assert.equal(geneoCanvasRuntime.bounds.left + wrap.scrollLeft, worldCamBeforeX, 'world camera X unchanged across shrink');
assert.equal(geneoCanvasRuntime.bounds.top + wrap.scrollTop, worldCamBeforeY, 'world camera Y unchanged across shrink');
assert.equal(card1.style.left, (0 - geneoCanvasRuntime.bounds.left) + 'px', 'card X compensated after left shrink');
assert.equal(geneoComputeEdgeExpansion(geneoCanvasRuntime.bounds, wrap, 1), null,
    'shrinking preserves hysteresis buffer so edge expansion does not re-trigger');

// Shrinking near the far right/bottom of a huge canvas must not shift the camera when boardSpace shrinks first!
geneoCanvasRuntime.bounds = { left: -12000, top: -8000, right: 6000, bottom: 4000, width: 18000, height: 12000 };
boardPxWidth = 18000;
boardPxHeight = 12000;
rawScrollLeft = 18000 - 1440 - 1000; // near right edge of the huge board, viewport in [3560, 5000]
rawScrollTop = 12000 - 900 - 1000;   // viewport top = 2100
const camRightX = geneoCanvasRuntime.bounds.left + wrap.scrollLeft;
const camRightY = geneoCanvasRuntime.bounds.top + wrap.scrollTop;
assert.equal(shrinkGeneographCanvasBounds(), true, 'left/top shrink succeeds near right/bottom edge');
assert.equal(geneoCanvasRuntime.bounds.left + wrap.scrollLeft, camRightX,
    'camera X stays exact even under browser scrollLeft clamping during width shrink');
assert.equal(geneoCanvasRuntime.bounds.top + wrap.scrollTop, camRightY,
    'camera Y stays exact even under browser scrollTop clamping during height shrink');

// Content placed in expanded region prevents shrinking past that content + margin.
diagram.nodes.push({ id: 'n3', x: 9000, y: 5000, width: 200, height: 100, visible: true });
geneoCanvasRuntime.bounds = { left: -900, top: -900, right: 15000, bottom: 10000, width: 15900, height: 10900 };
boardPxWidth = 15900;
boardPxHeight = 10900;
rawScrollLeft = 900;
rawScrollTop = 900;
const contentShrink = geneoComputeBoundsShrink(geneoCanvasRuntime.bounds, geneoContentBounds(diagram), wrap, 1);
assert.ok(contentShrink, 'extra tail past n3 shrinks');
assert.ok(contentShrink.next.right >= 9200 + 900, 'bounds never shrink inside newly placed node margin');
assert.ok(contentShrink.next.bottom >= 5100 + 900);
diagram.nodes.pop();

// Never shrinks during active gesture or while zooming.
geneoCanvasRuntime.bounds = { left: -10000, top: -10000, right: 10000, bottom: 10000, width: 20000, height: 20000 };
geneoPointerState = { kind: 'pan' };
assert.equal(shrinkGeneographCanvasBounds(), false, 'no shrink during active pointer gesture');
geneoPointerState = null;
geneoCanvasRuntime.zooming = true;
assert.equal(shrinkGeneographCanvasBounds(), false, 'no shrink during active zoom');
geneoCanvasRuntime.zooming = false;

// Home centers viewport on geneoContentCenter() while keeping current zoom (Option A), and shrinks excess empty bounds.
geneoCanvasRuntime.bounds = { left: -30000, top: -25000, right: 30000, bottom: 25000, width: 60000, height: 50000 };
state.geneoZoom = 10; // 0% zoom display, stays 10%
boardPxWidth = 60000 * 0.1;
boardPxHeight = 50000 * 0.1;
rawScrollLeft = 100;
rawScrollTop = 100;
const zoomBeforeHome = state.geneoZoom;
const homeCenter = geneoContentCenter(); // { x: 400, y: 250 }
assert.deepEqual(homeCenter, { x: 400, y: 250 });
assert.equal(centerGeneographViewportOn(homeCenter), true);
assert.equal(state.geneoZoom, zoomBeforeHome, 'Option A: Home keeps current zoom unchanged');
const viewCenterAfterHomeX = geneoCanvasRuntime.bounds.left + (wrap.scrollLeft + wrap.clientWidth / 2) / 0.1;
const viewCenterAfterHomeY = geneoCanvasRuntime.bounds.top + (wrap.scrollTop + wrap.clientHeight / 2) / 0.1;
assert.ok(Math.abs(viewCenterAfterHomeX - 400) < 1, 'viewport centered horizontally on board content');
assert.ok(Math.abs(viewCenterAfterHomeY - 250) < 1, 'viewport centered vertically on board content');
assert.ok(geneoCanvasRuntime.bounds.width < 60000, 'Home jump reclaims huge empty expanded bounds');

// Focus center helper handles empty, hidden, single node, connection, and multi-selection.
assert.equal(geneoSelectionFocusCenter(), null, 'no selection -> Focus center is null (disabled)');
selectedNodes = new Set(['n1']);
assert.deepEqual(geneoSelectionFocusCenter(), { x: 100, y: 50 }, 'single node center');
diagram.nodes[0].visible = false;
assert.equal(geneoSelectionFocusCenter(), null, 'hidden selected node -> Focus disabled');
diagram.nodes[0].visible = true;
selectedNodes = new Set();
selectedConns = new Set(['c1']);
assert.deepEqual(geneoSelectionFocusCenter(), { x: 400, y: 250 }, 'single connection midpoint');
selectedNodes = new Set(['n1', 'n2']);
selectedConns = new Set();
assert.deepEqual(geneoSelectionFocusCenter(), { x: 400, y: 250 }, 'multi-selection bounding box center');
`)(assert);

assert.match(editorViewSrc, /data-geneo-focus/, 'Focus button rendered in zoom overlay');
assert.match(editorViewSrc, /data-geneo-fullscreen/, 'Fullscreen button rendered in zoom overlay');
assert.match(controlsSrc, /centerGeneographViewportOn\(geneoContentCenter\(\)\)/, 'Home button centers on board center');
assert.match(controlsSrc, /geneoSelectionFocusCenter\(\)/, 'Focus button uses selection focus center');
assert.match(controlsSrc, /toggleGeneographFullscreen\(\)/, 'Fullscreen button toggles Geneograph fullscreen');

// 4. Duplicate scene-pass deduplication, invalidation wakeups, camera-only fast path, and snapshot forwarding (#578).
const presentationSrc = fs.readFileSync(path.join(__dirname, '../../src/shared/scene-presentation.js'), 'utf8');
const sceneSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-scene.js'), 'utf8');
new Function('assert', presentationSrc + '\n'
    + sceneSrc.slice(sceneSrc.indexOf('const GENEO_PERSON_DETAIL_STAGES'), sceneSrc.indexOf('function geneoDrawFallbackPerson'))
    + sceneSrc.slice(sceneSrc.indexOf('function geneoUpdateSceneGraphicsStatus('), sceneSrc.indexOf('function geneoMountSceneVisibility('))
    + sceneSrc.slice(sceneSrc.indexOf('function geneoPresentSceneVisibility(')) + '\n' + `
const geneoHasFormattedText = () => false;
const wrap = { clientWidth: 1200, clientHeight: 800, scrollLeft: 100, scrollTop: 50 };
const stage = {
    contains: () => false,
    setAttribute() {},
    querySelector: () => null
};
const state = {
    geneoZoom: 20,
    theme: 'dark',
    selectedGeneoNodeId: null,
    selectedGeneoNodeIds: [],
    selectedGeneoConnectionId: null,
    selectedGeneoConnectionIds: []
};
const document = { activeElement: null };
const geneoPointerState = null;
const geneoImageCropRuntime = null;
const GENEO_SCENE_OVERSCAN = 240;
let dirtyFlag = false;
let pixiReadyFlag = true;
let nodeQueries = 0, edgeQueries = 0, cardPasses = 0, connPasses = 0, endPasses = 0, fastCardCalls = 0, fastEdgeCalls = 0;
let lastEndViewport = null;
const geneoCanvasRuntime = {
    bounds: { left: -500, top: -500, width: 3000, height: 2000 },
    objectHighlight: 'none',
    zooming: false,
    sceneConnectionEntries: []
};
const sampleNodes = [{ key: 'n1', node: { id: 'n1', type: 'person', visible: true, x: 0, y: 0, width: 100, height: 50 } }];
const sampleEdges = [{ key: 'e1' }];
const scene = {
    diagram: { id: 'b1' },
    board: { id: 'b1', modifiedAt: 't1' },
    stage,
    wrap,
    svg: {},
    cards: new Map(),
    paths: new Map(),
    nodeById: new Map([['n1', sampleNodes[0].node]]),
    personById: new Map(),
    connectionEntries: geneoCanvasRuntime.sceneConnectionEntries,
    nativeOnlyByNode: new Map(),
    cardPaintCache: new Map(),
    nodes: { query: () => { nodeQueries++; return sampleNodes; } },
    edges: { query: () => { edgeQueries++; return sampleEdges; } },
    frame: { request() {}, flush() {} }
};
const geneoScrollCamera = (w, b, k) => ({ x: -w.scrollLeft - b.left * k, y: -w.scrollTop - b.top * k, k });
const geneoNodeEffectiveVisible = () => true;
const geneoSelectedNodeIdSet = () => new Set();
const geneoSelectedConnectionIdSet = () => new Set();
const geneoSyncConnectorPresentation = () => {};
let geneoPresentSceneCards = s => { cardPasses++; s.lastCardRuns = [{ entries: sampleNodes }]; s.pendingCardHydration = false; };
let geneoPresentSceneConnectorGroups = s => { connPasses++; s.lastEdgeRuns = [{ entries: sampleEdges }]; s.pendingEdgeHydration = false; };
const GeneoPixiRenderer = {
    getStatus: () => ({ ready: pixiReadyFlag, contextLost: false }),
    hasDirtyViews: () => dirtyFlag,
    beginScenePass: () => true,
    presentCards: () => { fastCardCalls++; return true; },
    presentEdges: () => { fastEdgeCalls++; return true; },
    presentPanels: () => true,
    endScenePass: (_s, _c, vp) => { endPasses++; lastEndViewport = vp; return true; },
    getActivePanelKeys: () => new Set()
};

// Initial pass runs full scene queries and presentation.
geneoPresentSceneVisibility(scene);
assert.equal(nodeQueries, 1, 'initial pass queries visible nodes once (no overscan DOM query)');
assert.equal(cardPasses, 1);
assert.equal(connPasses, 1);
assert.equal(endPasses, 1);
assert.deepEqual(lastEndViewport, { clientWidth: 1200, clientHeight: 800, scrollLeft: 100, scrollTop: 50 });

// Exact duplicate state (e.g., async scroll echo) is deduplicated with zero work.
geneoPresentSceneVisibility(scene);
assert.equal(nodeQueries, 1, 'duplicate pass skips spatial queries');
assert.equal(cardPasses, 1, 'duplicate pass skips cards');
assert.equal(connPasses, 1, 'duplicate pass skips connectors');
assert.equal(endPasses, 1, 'duplicate pass skips Pixi endScenePass');

// Camera move with unchanged visible membership triggers camera-only fast path.
wrap.scrollLeft = 120;
geneoPresentSceneVisibility(scene);
assert.equal(nodeQueries, 2, 'camera change re-queries visibility');
assert.equal(cardPasses, 1, 'camera-only pan reuses cached card plan');
assert.equal(connPasses, 1, 'camera-only pan reuses cached edge plan');
assert.equal(fastCardCalls, 1);
assert.equal(fastEdgeCalls, 1);
assert.equal(endPasses, 2);

// Snapshot passed through frame.flush avoids reading wrap dimensions & sets exact viewport.
let clientWidthThrows = false;
const snapshotWrap = {
    get clientWidth() { if (clientWidthThrows) throw new Error('unexpected clientWidth read'); return 1200; },
    get clientHeight() { if (clientWidthThrows) throw new Error('unexpected clientHeight read'); return 800; },
    get scrollLeft() { if (clientWidthThrows) throw new Error('unexpected scrollLeft read'); return 140; },
    get scrollTop() { if (clientWidthThrows) throw new Error('unexpected scrollTop read'); return 60; }
};
scene.wrap = snapshotWrap;
clientWidthThrows = true;
const sf = createSceneFrame(arg => geneoPresentSceneVisibility(scene, arg));
sf.flush({ clientWidth: 1200, clientHeight: 800, scrollLeft: 140, scrollTop: 60 });
assert.equal(endPasses, 3, 'snapshot-driven frame flush executes without reading DOM layout getters');
clientWidthThrows = false;

// Invalidation flags (dirty views, geometry revision, pending hydration, theme change) always force full work.
dirtyFlag = true;
scene.objectGeometryRevision = 1;
geneoPresentSceneVisibility(scene);
assert.equal(cardPasses, 2, 'dirty views + geometry revision bypass fast path and run full card pass');
dirtyFlag = false;

scene.pendingCardHydration = true;
geneoPresentSceneVisibility(scene);
assert.equal(endPasses, 5, 'pending hydration bypasses duplicate-pass suppression');
scene.pendingCardHydration = false;

// DPR change bypasses duplicate-pass suppression even when camera & CSS viewport stay identical.
globalThis.devicePixelRatio = 1;
geneoPresentSceneVisibility(scene);
const passesBeforeDpr = endPasses;
geneoPresentSceneVisibility(scene);
assert.equal(endPasses, passesBeforeDpr, 'matching DPR deduplicates repeat pass');
globalThis.devicePixelRatio = 1.5;
geneoPresentSceneVisibility(scene);
assert.equal(endPasses, passesBeforeDpr + 1, 'DPR change invalidates publishSig so PixiJS updates resolution');

// Post-card connector recalculation: connector changes caused by card auto-sizing are visible in the same pass.
let dynamicEdges = sampleEdges;
let lastConnVisible = null;
scene.edges = { query: () => { edgeQueries++; return dynamicEdges; } };
const origPresentCards = geneoPresentSceneCards;
const origPresentConnectors = geneoPresentSceneConnectorGroups;
geneoPresentSceneCards = s =>
{
    cardPasses++;
    s.lastCardRuns = [{ entries: sampleNodes }];
    s.pendingCardHydration = false;
    s.objectGeometryRevision = (s.objectGeometryRevision || 0) + 1;
    dynamicEdges = [{ key: 'e1' }, { key: 'e2' }];
    s.connectionEntries = [{ key: 'e1' }, { key: 'e2' }];
    geneoCanvasRuntime.sceneConnectionEntries = s.connectionEntries;
};
geneoPresentSceneConnectorGroups = (s, vis) =>
{
    lastConnVisible = vis;
    connPasses++;
    s.lastEdgeRuns = [{ entries: vis }];
    s.pendingEdgeHydration = false;
};
dirtyFlag = true;
wrap.scrollLeft = 160;
geneoPresentSceneVisibility(scene);
dirtyFlag = false;
assert.deepEqual(lastConnVisible.map(e => e.key), ['e1', 'e2'], 'connectors queried after cards receive newly updated geometry in same pass');
assert.equal(scene.lastPublishedSig, null, 'pass whose cards mutated geometry/connections does not stamp stale pre-mutation publishSig');
geneoPresentSceneCards = origPresentCards;
geneoPresentSceneConnectorGroups = origPresentConnectors;
`)(assert);

// 5. Actual browser scroll clamping and rounding captured in zoom and bounds viewport snapshots without layout reads after style writes.
new Function('assert', runtimeSrc + '\n'
    + section(editorCoreSrc, 'geneoContentBounds', 'geneoCurrentViewportCenter') + '\n'
    + section(editorCoreSrc, 'geneoComputeEdgeExpansion', 'applyGeneographZoomToDom') + '\n'
    + section(editorCoreSrc, 'geneoRebasePanAfterZoom', 'geneoViewportAnchorAtClient') + '\n'
    + section(editorCoreSrc, 'applyGeneographZoomToDom', 'setGeneographZoom') + `
let state = { activeModule: 'Geneograph', geneoView: 'board', geneoZoom: 100, geneoBoardViewports: {} };
const GENEO_GRID_SIZE = 20;
const geneoApplySocketZoom = () => {};
const geneoDisplayZoom = () => state.geneoZoom;
const geneoGridStep = () => 1;
const geneoGridOrigin = v => v;
const sceneAnchorTranslation = (world, screen, scale) => ({ x: screen.x - world.x * scale, y: screen.y - world.y * scale });
const selectedGeneographBoard = () => ({ id: 'b-snap' });
const setTimeout = () => 1;
const clearTimeout = () => {};
const cancelGeneographViewportRestore = () => {};
const captureGeneographViewport = (boardId = selectedGeneographBoard()?.id, snap = null) =>
{
    if (!boardId || !snap?.center) return null;
    state.geneoBoardViewports[boardId] = { center: snap.center, zoom: state.geneoZoom };
    return state.geneoBoardViewports[boardId];
};
let stylesWritten = false;
let rawLeft = 0, rawTop = 0;
let flushedSnapshot = null;
let scrollWrites = 0, leftReads = 0, topReads = 0, widthWrites = 0, heightWrites = 0;
const measured = [];
const appPerf = { geneoMeasure(name, fn) { measured.push(name); return fn(); } };
const wrap = {
    scrollTo({ left, top, behavior })
    {
        assert.equal(behavior, 'instant');
        assert.equal(parseFloat(boardSpace.style.width), geneoCanvasRuntime.bounds.width * state.geneoZoom / 100,
            'board width is current before scrolling');
        assert.equal(parseFloat(boardSpace.style.height), geneoCanvasRuntime.bounds.height * state.geneoZoom / 100,
            'board height is current before scrolling');
        scrollWrites++;
        this.scrollLeft = left;
        this.scrollTop = top;
    },
    get clientWidth() { if (stylesWritten) throw new Error('post-write clientWidth read'); return 800; },
    get clientHeight() { if (stylesWritten) throw new Error('post-write clientHeight read'); return 600; },
    get scrollLeft() { leftReads++; return rawLeft; },
    set scrollLeft(v)
    {
        const max = Math.max(0, parseFloat(boardSpace.style.width || '2000') - 800);
        rawLeft = Math.round(Math.max(0, Math.min(max, v)));
    },
    get scrollTop() { topReads++; return rawTop; },
    set scrollTop(v)
    {
        const max = Math.max(0, parseFloat(boardSpace.style.height || '1600') - 600);
        rawTop = Math.round(Math.max(0, Math.min(max, v)));
    },
    querySelector: sel => (sel === '.geneo-board-space' ? boardSpace : null)
};
const boardSpace = {
    style: {
        _w: '2000px', _h: '1600px',
        set width(v) { widthWrites++; stylesWritten = true; this._w = v; },
        get width() { return this._w; },
        set height(v) { heightWrites++; stylesWritten = true; this._h = v; },
        get height() { return this._h; },
        setProperty() {}
    },
    querySelector: sel => (sel === '[data-geneo-stage]' ? stage : null)
};
const svg = { setAttribute() {} };
const stage = { style: {}, querySelector: () => svg };
const main = { querySelector: sel => (sel === '[data-geneo-canvas-wrap]' ? wrap : null) };
const scene = {
    svg, stage, cards: new Map(), nodeById: new Map(),
    frame: { flush(snap) { flushedSnapshot = snap; } }
};
const geneoCanvasRuntime = {
    bounds: { left: 0, top: 0, right: 2000, bottom: 1600, width: 2000, height: 1600 },
    sceneVisibility: scene
};
const geneoSceneCurrent = () => scene;

// Fractional anchor produces fractional targetScrollLeft (e.g. 250.4), browser setter rounds to 250.
stylesWritten = false;
applyGeneographZoomToDom({ anchor: { x: 650.4, y: 450.7 }, anchorScreen: { x: 400, y: 300 }, settling: true });
assert.deepEqual(flushedSnapshot, { clientWidth: 800, clientHeight: 600, scrollLeft: 250, scrollTop: 151 },
    'applyGeneographZoomToDom snapshot uses actual browser rounded scroll without post-write layout reads');
assert.deepEqual(state.geneoBoardViewports['b-snap'].center, { x: 250 + 400, y: 151 + 300 });
assert.equal(scrollWrites, 1, 'anchored zoom sets both axes together');
assert.equal(widthWrites + heightWrites, 0, 'already current board dimensions are not written again');
assert.equal(leftReads, 1);
assert.equal(topReads, 1);
assert.equal(boardSpace.style.backgroundSize, '20px 20px');
assert.equal(boardSpace.style.backgroundPosition, '0px 0px');
assert.deepEqual(measured, ['zoomLayout', 'zoomGeometry', 'zoomScrollWrite', 'zoomScrollRead']);

// Edge expansion during zoom updates world geometry but publishes board
// space only once, without an intermediate viewport read or scroll write.
stylesWritten = false;
scrollWrites = leftReads = topReads = widthWrites = heightWrites = 0;
state.geneoZoom = 10;
applyGeneographZoomToDom({ anchor: { x: 650.4, y: 450.7 }, anchorScreen: { x: 400, y: 300 }, settling: true });
assert.equal(scrollWrites, 1);
assert.equal(widthWrites, 1);
assert.equal(heightWrites, 1);
assert.equal(leftReads, 1);
assert.equal(topReads, 1);
assert.ok(geneoCanvasRuntime.bounds.width * 0.1 >= 800);
assert.ok(Math.abs(geneoCanvasRuntime.bounds.left + (flushedSnapshot.scrollLeft + 400) / 0.1 - 650.4) <= 5,
    'preserve anchor within native half-pixel rounding at 10%');
assert.equal(boardSpace.style.backgroundSize, '2px 2px');
// Restore origin for the existing shrink/clamp regression.
geneoCanvasRuntime.bounds = { left: 0, top: 0, right: 2000, bottom: 1600, width: 2000, height: 1600 };
state.geneoZoom = 100;

// Bounds change where browser clamps scroll also propagates actual clamped scroll into snapshot.
stylesWritten = false;
flushedSnapshot = null;
geneoApplyCanvasBounds({
    next: { left: 0, top: 0, right: 1200, bottom: 1000, width: 1200, height: 1000 },
    deltaScrollX: 0, deltaScrollY: 0
}, { targetScrollLeft: 999.6, targetScrollTop: 777.4, zoom: 1 });
assert.deepEqual(flushedSnapshot, { clientWidth: 800, clientHeight: 600, scrollLeft: 400, scrollTop: 400 },
    'geneoApplyCanvasBounds snapshot uses actual browser clamped/rounded scroll without post-write layout reads');
assert.equal(scrollWrites, 2, 'bounds resize sets both axes together');
assert.equal(leftReads, 3, 'one bounds pre-read and one actual read per axis');
assert.equal(topReads, 3);
`)(assert);

console.log('Geneograph zoom publication, bounds shrink-back, Home centering, Focus & Fullscreen tests passed.');


