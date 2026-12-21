'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// A desktop window: phones hide card actions behind a sheet.
const context = vm.createContext({ window: { innerWidth: 1440 }, BREAKPOINTS: { narrow: 600 } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/core/application-performance.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-performance.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-geometry.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-renderer.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/shared/scene-presentation.js'), 'utf8'), context);
const point = (x, y) => ({ x, y });

const viewport = context.sceneViewport({ x: -40, y: 20, k: 2 }, 300, 200, 0);
assert.deepEqual(JSON.parse(JSON.stringify(viewport)), { left: 20, top: -10, right: 170, bottom: 90 });
const spanning = context.scenePathBounds([point(-100, 40), point(800, 40)]);
assert.ok(context.sceneIntersects(viewport, spanning));
const bounds = { left: -10, top: 8, right: 990, bottom: 408 };
const fit = context.sceneFit(bounds, 532, 332);
assert.equal(fit.k, .5);
assert.equal(bounds.left * fit.k + fit.x, 16);
assert.equal(bounds.right * fit.k + fit.x, 516);
assert.ok(bounds.top * fit.k + fit.y >= 16);
assert.ok(bounds.bottom * fit.k + fit.y <= 316);

const routes = [
    [point(100, 0), point(100, 40), point(0, 40), point(0, 100)],
    [point(100, 0), point(100, 40), point(140, 40), point(140, 100)],
    [point(100, 0), point(100, 40), point(200, 40), point(200, 100)]
];
const descriptors = paths => paths.map(points => ({ familyId: 'family', className: 'tree-line descendant', role: 'descendant', points }));
for (const horizontal of [false, true])
{
    const orientation = points => horizontal ? points.map(p => point(p.y, p.x)) : points;
    const geometry = context.treeSceneConnectors(descriptors(routes.map(orientation)), [], horizontal);
    assert.equal(geometry.flatMap(route => route.d.match(/ Q/g) || []).length, 2);
    assert.equal(geometry.length, 5);
    assert.ok(geometry.some(route => route.d === (horizontal ? 'M0 100 L40 100' : 'M100 0 L100 40')
        || route.d === (horizontal ? 'M40 100 L0 100' : 'M100 40 L100 0')));
    assert.ok(geometry.some(route => route.d === (horizontal ? 'M40 140 L100 140' : 'M140 40 L140 100')
        || route.d === (horizontal ? 'M100 140 L40 140' : 'M140 100 L140 40')));
}
const short = context.treeRoundedConnector([point(0, 0), point(2, 0), point(2, 10)], () => true);
assert.equal(short, 'M0 0 L2 0 L2 10');
const corner = [point(0, 0), point(20, 0), point(20, 20)];
assert.ok(context.treeSceneConnectors(descriptors([corner]), [{ left: 12, top: 2, right: 19, bottom: 9 }])[0].d.includes(' L20 0'));
const underpass = context.treeSceneConnectors([
    ...descriptors([[point(0, 50), point(100, 50)]]),
    { familyId: 'unrelated', className: 'tree-line descendant', role: 'descendant', points: [point(50, 0), point(50, 100)] }
], []);
assert.equal(underpass.find(route => route.familyId === 'family').d, 'M0 50 L42 50 M58 50 L100 50');
// Separate inline partner fragments must share one dash phase.
for (const horizontal of [false, true])
    for (const length of [20, 40, 63, 80])
        for (const reverse of [false, true])
        {
            const at = u => horizontal ? point(10, u) : point(u, 10);
            const center = length / 2;
            const make = (a, b, familyId, dashed, dashCenter = center) => ({
                familyId, role: 'partner', className: 'tree-line partner' + (dashed ? ' is-separated-or-divorced' : ''),
                points: (reverse ? [b, a] : [a, b]).map(at), dashCenter
            });
            const routes = context.treeSceneConnectors([
                make(0, center, 'divorced', true), make(center, length, 'divorced', true),
                make(-100, -60, 'divorced', true), make(0, length, 'married', false),
                ...descriptors([[at(0), at(length)]])
            ], [], horizontal);
            for (const route of routes.filter(route => route.familyId === 'divorced'))
            {
                const cross = horizontal ? 'y' : 'x';
                const start = route.points[0][cross], end = route.points.at(-1)[cross];
                const phase = ((route.dashOffset + Math.sign(end - start) * (center - start)) % 18 + 18) % 18;
                assert.ok(Math.abs(phase - 5) < .0001);
            }
            assert.equal(routes.find(route => route.familyId === 'married').dashOffset, null);
            assert.equal(routes.find(route => route.familyId === 'family').dashOffset, undefined);
        }
// Exercise the filter actually registered by the viewport, without a DOM.
let zoomFilter;
const behavior = Object.fromEntries(['extent', 'scaleExtent', 'touchable', 'clickDistance', 'on']
    .map(name => [name, () => behavior]));
behavior.filter = callback => { zoomFilter = callback; return behavior; };
const selection = { call: () => selection, on: () => selection };
const identity = { translate: () => identity, scale: k => ({ k }) };
context.d3 = { zoom: () => behavior, select: () => selection, zoomIdentity: identity };
context.state = { treeZoom: 100 };
context.ResizeObserver = class { observe() {} };
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-viewport.js'), 'utf8'), context);
const canvas = Object.assign(new EventTarget(), {
    clientWidth: 800, clientHeight: 600, ownerDocument: { defaultView: new EventTarget() }
});
const runtime = { canvas, scene: {}, controller: new AbortController() };
context.bindTreeViewport(runtime);
const target = (...matches) => ({ closest: selectors => matches.some(match =>
    selectors.split(', ').includes(match)) ? {} : null });
const event = (type, target, extra = {}) => ({ type, target, button: 0, ctrlKey: false, ...extra });
for (const control of [target('button'), target('a'), target()])
{
    assert.ok(zoomFilter(event('wheel', control)));
    assert.ok(zoomFilter(event('wheel', control, { ctrlKey: true })));
}
for (const control of [target('button'), target('a')])
    for (const type of ['mousedown', 'touchstart'])
        assert.equal(zoomFilter(event(type, control)), false);
for (const control of [target('input'), target('select'), target('textarea'),
    target('[contenteditable="true"]'), target('.tree-layout-status'), target('button', '.tree-layout-status')])
    for (const type of ['wheel', 'mousedown', 'touchstart'])
        assert.equal(zoomFilter(event(type, control)), false);
assert.ok(zoomFilter(event('mousedown', target())));
assert.ok(zoomFilter(event('touchstart', target())));
assert.equal(zoomFilter(event('mousedown', target(), { button: 2 })), false);
assert.equal(zoomFilter(event('mousedown', target(), { ctrlKey: true })), false);
runtime.scene = null;
assert.equal(zoomFilter(event('wheel', target('button'))), false);

// A bookmark restored on a canvas that mounts before the side panels settle
// ends at the saved position once the canvas reaches its final size.
{
    const transform = (x, y, k) => ({ x, y, k, translate: (dx, dy) => transform(x + k * dx, y + k * dy, k),
        scale: s => transform(x, y, k * s) });
    const zoomIdentity = transform(0, 0, 1);
    let mounted, resized;
    const zoom = { ...behavior, transform: (_selection, next) => { mounted.transform = next; } };
    for (const name of ['extent', 'scaleExtent', 'touchable', 'clickDistance', 'filter', 'on']) zoom[name] = () => zoom;
    const selected = { on: () => selected, call: (apply, ...args) => { if (apply !== zoom) apply(selected, ...args); return selected; } };
    const saved = { d3: context.d3, ResizeObserver: context.ResizeObserver, limits: context.updateTreeViewportLimits };
    context.d3 = { zoom: () => zoom, select: () => selected, zoomIdentity };
    context.ResizeObserver = class { constructor(callback) { resized = callback; } observe() {} };
    context.updateTreeViewportLimits = () => {};
    context.testRuntime = null;
    const mount = (clientWidth, clientHeight) =>
    {
        mounted = { canvas: Object.assign(new EventTarget(), { clientWidth, clientHeight,
            ownerDocument: { defaultView: new EventTarget() } }), scene: {}, request: { key: 'same' }, controller: new AbortController() };
        context.testRuntime = mounted;
        vm.runInContext('treeRenderRuntime = testRuntime', context);
        context.bindTreeViewport(mounted);
    };
    const position = () => [mounted.transform.x, mounted.transform.y, mounted.transform.k];
    const resize = (clientWidth, clientHeight) =>
    {
        Object.assign(mounted.canvas, { clientWidth, clientHeight });
        resized();
    };
    mount(1000, 600);
    context.setTreeViewport(mounted, -320, -140, .75);
    for (const mountWidth of [0, 606, 1000])
    {
        const bookmark = context.getTreeCanvasScroll();
        mount(mountWidth, 600);
        context.restoreTreeCanvasScroll(bookmark);
        resize(1000, 600);
        assert.deepEqual(position(), [-320, -140, .75], 'Returning to the tree keeps its position (' + mountWidth + ')');
    }
    // A window resized while another module was open keeps the same center.
    const bookmark = context.getTreeCanvasScroll();
    mount(0, 500);
    context.restoreTreeCanvasScroll(bookmark);
    resize(800, 500);
    assert.deepEqual(position(), [-420, -190, .75]);
    Object.assign(context, { d3: saved.d3, ResizeObserver: saved.ResizeObserver, updateTreeViewportLimits: saved.limits });
    vm.runInContext('treeRenderRuntime = null', context);
}

// Indexed treeSceneConnectors produces bit-for-bit identical SVG paths to brute-force scan
// across crossing lanes and obstacles in both vertical and horizontal orientations.
for (const horizontal of [false, true])
{
    const crossDescriptors = [];
    const crossObstacles = [];
    for (let i = 0; i < 85; i++)
    {
        const x = (i % 15) * 80 - 300;
        const y = Math.floor(i / 15) * 110 - 200;
        crossObstacles.push({ left: x + 12, top: y + 8, right: x + 46, bottom: y + 40 });
        crossDescriptors.push({
            familyId: 'fam-' + (i % 9),
            className: 'tree-line descendant',
            role: 'descendant',
            points: horizontal
                ? [point(y, x), point(y + 40, x), point(y + 40, x + 120), point(y + 90, x + 120)]
                : [point(x, y), point(x, y + 40), point(x + 120, y + 40), point(x + 120, y + 90)]
        });
    }
    const indexedRoutes = context.treeSceneConnectors(crossDescriptors, crossObstacles, horizontal);
    const savedIndex = context.createSceneVisibility;
    context.createSceneVisibility = undefined;
    const bruteRoutes = context.treeSceneConnectors(crossDescriptors, crossObstacles, horizontal);
    context.createSceneVisibility = savedIndex;
    assert.deepEqual(
        indexedRoutes.map(r => r.d),
        bruteRoutes.map(r => r.d),
        'Indexed treeSceneConnectors matches brute-force scan bit-for-bit (' + horizontal + ')'
    );
}

// renderTreeViewport skips zoom-only dataset/CSS variable writes during pure pan frames.
let zoomWrites = 0;
let attrWrites = 0;
const makeClassList = () => ({ add() {}, toggle() {}, contains: () => false });
const stageMock = {
    dataset: new Proxy({}, {
        set(target, prop, val) { attrWrites++; target[prop] = val; return true; }
    }),
    style: {
        transform: '',
        setProperty() { zoomWrites++; }
    },
    contains: () => false
};
const zoomValueMock = {
    text: '',
    set textContent(v) { zoomWrites++; this.text = v; },
    get textContent() { return this.text; }
};
const emptyGroup = () => ({ children: [], querySelectorAll: () => [], insertBefore() {} });
const makeMockIndex = list => ({ query: () => list });
const viewportScene = {
    cards: Array.from({ length: 5 }, (_, i) => ({ id: 'c' + i, bounds: sceneBoundsFor(i) })),
    placeholders: [],
    controls: [],
    paths: [],
    visibility: null,
    primaryByPerson: new Map()
};
function sceneBoundsFor(i) { return { left: i * 100, top: 0, right: i * 100 + 80, bottom: 60 }; }
viewportScene.visibility = {
    cards: makeMockIndex([]),
    placeholders: makeMockIndex([]),
    controls: makeMockIndex([]),
    paths: makeMockIndex([])
};
const panRuntime = {
    canvas: { clientWidth: 800, clientHeight: 600, getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600 }) },
    stage: stageMock,
    shell: { querySelector: sel => sel === '.zoom-value' ? zoomValueMock : null },
    cards: emptyGroup(),
    placeholders: emptyGroup(),
    controls: emptyGroup(),
    lines: emptyGroup(),
    transform: { x: 0, y: 0, k: 0.8 },
    contentRevision: 1,
    branchSettings: null,
    scene: viewportScene
};
context.document = { activeElement: null };
context.treeDetailLevel = k => (k >= 0.7 ? 'full' : 'compact');
context.joinSceneChildren = () => ({ each() { return this; }, filter() { return this; }, attr() { return this; } });
context.renderTreePersonCard = () => '';
context.renderTreeParentPlaceholder = () => '';
context.renderTreeFocusControl = () => '';
context.updateTreePortraits = () => {};
context.paintTreeColors = () => {};

context.renderTreeViewport(panRuntime);
const initialZoomWrites = zoomWrites;
const initialAttrWrites = attrWrites;
assert.ok(initialZoomWrites > 0 && initialAttrWrites > 0);
panRuntime.transform = { x: -120, y: 40, k: 0.8 };
context.renderTreeViewport(panRuntime);
assert.equal(zoomWrites, initialZoomWrites, 'pure pan skips redundant CSS variable and zoom-value writes');
assert.equal(attrWrites, initialAttrWrites, 'pure pan skips redundant dataset attribute writes');
panRuntime.transform = { x: -120, y: 40, k: 0.5 };
context.renderTreeViewport(panRuntime);
assert.ok(zoomWrites > initialZoomWrites && attrWrites > initialAttrWrites, 'zoom change updates zoom attributes and styles');

// Preserve keyboard focus on an action through Compact and Identity;
// transfer only when crossing the exact shared 30% visibility boundary.
let transfers = 0;
const focusedCard = {
    dataset: { treeOccurrenceId: 'c0' },
    matches: () => false,
    closest: selector => selector.split(',').map(part => part.trim())
        .some(part => part === '.tree-person-card' || part === '[data-tree-occurrence-id]')
        ? focusedCard : null,
    focus(options)
    {
        assert.equal(options.preventScroll, true);
        transfers++;
        context.document.activeElement = focusedCard;
    }
};
const activeAction = {
    matches: () => false,
    closest: selector => selector.split(',').map(part => part.trim())
        .some(part => part === '.card-actions' || part === '.tree-person-card'
            || part === '[data-tree-occurrence-id]' || part === '.person-photo-edit-button') ? focusedCard : null
};
stageMock.contains = element => element === activeAction || element === focusedCard;
context.document.activeElement = activeAction;
for (const k of [.4375, .30, .2999, .23, .30])
{
    panRuntime.transform = { x: 0, y: 0, k };
    context.renderTreeViewport(panRuntime);
    assert.equal(stageMock.dataset.hideCardActions, String(k < .30));
    assert.equal(stageMock.dataset.hideFocusBadge, String(k < .30));
    if (k >= .30 && transfers === 0)
        assert.equal(context.document.activeElement, activeAction);
    if (k < .30)
        assert.equal(context.document.activeElement, focusedCard);
}
assert.equal(transfers, 1, 'focus transfers once when card actions disappear');

// Equivalence & scale check: createSceneVisibility vs brute-force scan with negative bounds & offscreen-endpoint crossing routes.
const largeItems = [];
for (let i = 0; i < 600; i++)
{
    const left = (i % 30) * 260 - 1500;
    const top = Math.floor(i / 30) * 180 - 1000;
    largeItems.push({ key: 'n-' + i, bounds: { left, top, right: left + 200, bottom: top + 120 } });
}
largeItems.push({
    key: 'spanning-edge',
    segmentBounds: [{ left: -2500, top: 50, right: 3500, bottom: 70 }],
    bounds: { left: -2500, top: 50, right: 3500, bottom: 70 }
});
const visIndex = context.createSceneVisibility(largeItems);
const testVp = { left: -200, top: 0, right: 600, bottom: 400 };
const indexedKeys = visIndex.query(testVp, 'n-0').map(e => e.key);
const scanKeys = largeItems
    .filter(e => e.key === 'n-0' || (e.segmentBounds || [e.bounds]).some(b => context.sceneIntersects(testVp, b)))
    .map(e => e.key);
assert.deepEqual([...indexedKeys], scanKeys, 'indexed scene visibility matches scan order with negative bounds and spanning edges');

console.log('Tree Fit, spanning culling, rounded terminals, square junctions, underpasses, centered partner dashes and zoom filter passed.');
