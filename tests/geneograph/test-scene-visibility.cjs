const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element
{
    constructor(dataset = {})
    {
        this.dataset = dataset;
        this.attributes = new Set();
    }

    toggleAttribute(name, value)
    {
        if (value) this.attributes.add(name);
        else this.attributes.delete(name);
    }

    setAttribute(name) { this.toggleAttribute(name, true); }
    removeAttribute(name) { this.toggleAttribute(name, false); }
}

const listeners = new Map();
const wrap = {
    clientWidth: 100, clientHeight: 100, scrollLeft: 1000, scrollTop: 1000,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name)
};
const crossing = new Element({ geneoConnectionGroup: 'crossing' });
const distant = new Element({ geneoConnectionGroup: 'distant' });
const bus = new Element({ geneoFamilyBusGroup: 'distant,other' });
const cards = [];
const fitted = [];
let svgGroups = [];
const makeSvg = () => ({
    get children() { return svgGroups; },
    querySelectorAll: () => svgGroups,
    querySelector: () => null,
    insertBefore(group, next) {
        svgGroups.splice(next ? svgGroups.indexOf(next) : svgGroups.length, 0, group);
        group.remove = () => svgGroups.splice(svgGroups.indexOf(group), 1);
    }
});
let svg = makeSvg();
const stage = {
    isConnected: true,
    closest: () => wrap, contains: element => cards.includes(element),
    querySelector: () => svg, querySelectorAll: () => cards,
    insertBefore(card, next) {
        if (!card.dataset.geneoNode) return;
        cards.splice(next ? cards.indexOf(next) : cards.length, 0, card);
        card.remove = () => cards.splice(cards.indexOf(card), 1);
    },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}
};
const diagram = { people: [], nodes: [
    { id: 'first', x: -20, y: 0, width: 20, height: 20 },
    { id: 'last', x: 530, y: 0, width: 20, height: 20 }
] };
const frames = new Map();
let frameId = 0;
const runtime = { bounds: { left: -1000, top: -1000 } };
const ctx = vm.createContext({
    stage, runtime, geneoCanvasRuntime: runtime, diagram, state: { geneoZoom: 100 },
    document: {
        activeElement: null,
        createElementNS() {
            return { set innerHTML(key) {
                this.firstElementChild = [bus, crossing, distant].find(group =>
                    (group.dataset.geneoConnectionGroup ?? 'bus:' + group.dataset.geneoFamilyBusGroup) === key);
                this.firstElementChild.classList = { contains: () => false, toggle() {} };
            } };
        },
        createElement() {
            return { content: {}, set innerHTML(id) { this.content.firstElementChild = new Element({ geneoNode: id }); } };
        }
    }, geneoImageCropRuntime: null, geneoPointerState: null,
    performance: { now: () => 0 },
    geneoOrderedBoardNodes: nodes => nodes,
    geneoObjectPaintOrder: () => 20,
    geneoSelectedNodeIdSet: () => new Set(),
    geneoSelectedConnectionIdSet: () => new Set(),
    getComputedStyle: () => ({ getPropertyValue: () => 'green' }),
    geneoNodeEffectiveVisible: () => true,
    renderGeneographObject: node => node.id,
    localizeUI() {}, bindGeneographCanvasObjects() {}, bindGeneographConnectorGroups() {},
    syncGeneographAutoPersonCardHeights() {}, syncGeneographAutoPlaceSizes() {},
    syncGeneographPersonCardTextFit(root, zoom, nodes) { fitted.push(...nodes.map(node => node.dataset.geneoNode)); },
    selectedGeneographDiagram: () => diagram,
    selectedGeneographBoard: () => ({ diagram }),
    geneoScrollCamera: (wrap, bounds, k) => ({
        x: -wrap.scrollLeft - bounds.left * k, y: -wrap.scrollTop - bounds.top * k, k
    }),
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); }
});
const run = source => vm.runInContext(source, ctx);
const frame = () =>
{
    assert.equal(frames.size, 1);
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback();
};
for (const file of ['src/shared/scene-presentation.js', 'src/modules/geneograph/geneograph-scene.js'])
    run(fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'));
ctx.getPerson = id => id === 'linked' ? {projectId:'project'} : {projectId:'other'};
ctx.currentProjectId = () => 'project';
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'linked'}, 'linked')"), false);
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'linked'}, 'unlinked')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'other'}, 'linked')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'drawing'}, null, 'person')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'drawing'}, null, 'drawing')"), false);

// Interleaved retained objects must not force all transferable cards back to
// DOM. The four largest runs stay in original paint order.
run(`
    const planEntries = Array.from({length: 11}, (_, index) => ({key: String(index), node: {id: String(index)}}));
    const planScene = {nodeById: new Map(planEntries.map(entry => [entry.key, entry.node])),
        cardOrder: new Map(planEntries.map((entry, index) => [entry.key, index])), cards: new Map()};
    const planned = geneoObjectCanvasRuns(planScene, planEntries, new Set(), new Set(['1', '3', '5', '7', '9']));
    if (planned.length !== 4 || planned.map(run => run.entries[0].key).join(',') !== '0,2,4,6')
        throw new Error('Bounded object runs lost paint order');
`);

run(`
    const edge = (key, points) => ({ key, markup: key, segmentBounds: geneoSceneSegmentBounds(points) });
    const cross = edge('crossing', [{x: -900, y: 20}, {x: 900, y: 20}]);
    const far = edge('distant', [{x: 530, y: -20}, {x: 540, y: 90}]);
    const rail = {...far, key: 'bus:distant,other', markup: 'bus:distant,other', busIds: ['distant', 'other']};
    geneoRecordSceneConnections([rail, cross, far]);
    geneoMountSceneVisibility(stage, diagram);
`);
const ids = () => cards.map(card => card.dataset.geneoNode);
assert.deepEqual(ids(), ['first']);
const first = cards[0];
assert.deepEqual(fitted, ['first']);
assert.deepEqual(svgGroups, [crossing]);
assert.equal(run("geneoSceneNodeCandidates(sceneRect(520, 0, 30, 20))[0].id"), 'last');
run("cross.connection = {id:'crossing'}; far.connection = {id:'distant'}");
assert.deepEqual(Array.from(run("geneoSceneConnectionCandidates(sceneRect(-20, 0, 40, 40))")), ['crossing']);
assert.deepEqual(new Set(run("geneoSceneConnectionCandidates(sceneRect(520, -30, 30, 130))")), new Set(['distant', 'other', 'crossing']));
run('delete cross.connection; delete far.connection');
run("geneoPointerState = {kind:'move-group', nodeId:'first', nodes:[{id:'first'}, {id:'last'}], connections:[{id:'distant'}]}; geneoRequestSceneVisibility()");
frame();
assert.deepEqual(ids(), ['first'], 'offscreen moved records do not become native pins');
assert.deepEqual(svgGroups, [crossing], 'offscreen moved routes do not become native pins');

run("state.geneoInlineEditNodeId = 'first'; geneoPointerState = {connectionId: 'distant', nodeId: 'last'}; geneoRequestSceneVisibility()");
frame();
assert.deepEqual(ids(), ['first', 'last']);
const last = cards[1];
assert.deepEqual(svgGroups, [bus, crossing, distant]);

wrap.scrollLeft += 530;
listeners.get('scroll')();
frame();
assert.equal(cards[0], first, 'inline editing pins a node past the overscan');
assert.equal(cards[1], last, 'retained cards keep their DOM identity');
assert.deepEqual(fitted, ['first', 'last'], 'unchanged cards are not fitted again during pan');
ctx.document.activeElement = null;
run("geneoPointerState = null; state.geneoInlineEditNodeId = null; geneoRequestSceneVisibility()");
frame();
assert.deepEqual(ids(), ['last']);

run('diagram.nodes[0].x = 530; geneoUpdateSceneGeometry([diagram.nodes[0]])');
frame();
assert.deepEqual(ids(), ['first', 'last']);
assert.equal(run("geneoSceneNodeCandidates(sceneRect(-30, -10, 40, 40)).length"), 0);
svgGroups = [];
svg = makeSvg();
run("geneoRecordSceneConnections([edge('crossing', [{x: -20,y:0}, {x: 20,y:0}])])");
frame();
assert.deepEqual(svgGroups, []);
assert.equal(run('runtime.sceneVisibility.edgeBounds.size'), 1);

run('geneoRequestSceneVisibility()');
const obsolete = frames.values().next().value;
run('geneoDisposeSceneVisibility()');
assert.equal(listeners.size, 0);
assert.equal(frames.size, 0);
obsolete();
assert.equal(runtime.sceneVisibility, null);

// Visible content and a separate overscan budget share the production frame.
const originalNodes = diagram.nodes;
cards.length = 0;
wrap.scrollLeft = 1000;
diagram.nodes = [{ id: 'visible', x: 10, y: 20, width: 20, height: 20 },
    ...Array.from({ length: 40 }, (_, i) => ({ id: `near-${i}`, x: 200, y: 20, width: 20, height: 20 }))];
run('geneoMountSceneVisibility(stage, diagram)');
assert.equal(cards.length, 32);
assert.equal(ids()[0], 'visible');
frame();
assert.equal(cards.length, 41);
run('geneoDisposeSceneVisibility()');
diagram.nodes = originalNodes;

const createElement = ctx.document.createElement;
const objectCanvases = [];
ctx.document.createElement = tag => {
    if (tag !== 'canvas') return createElement();
    const canvas = new Element();
    canvas.style = {};
    canvas.remove = () => {};
    canvas.getContext = () => ({ resetTransform() {}, clearRect() {}, setTransform() {}, roundRect() {}, save() {}, restore() {} });
    objectCanvases.push(canvas);
    return canvas;
};
const paintedCards = [];
ctx.paintedCards = paintedCards;
run('geneoDrawFallbackCard = (context, node) => paintedCards.push(node.id)');
cards.length = 0;
diagram.nodes = Array.from({ length: 40 }, (_, i) => ({ id: `visible-${i}`, x: 10, y: 20, width: 20, height: 20 }));
run("state.selectedGeneoNodeId = 'visible-0'; geneoMountSceneVisibility(stage, diagram)");
assert.equal(cards.length, 33, 'the active card gets a synchronous pin plus the visible budget');
assert.equal(paintedCards.length, 40, 'compatible selected pin retains its Canvas base underneath native controls');
assert.equal(run("geneoObjectCanvasRuns(runtime.sceneVisibility, diagram.nodes.map(n => ({key: n.id, node: n})), new Set(['visible-10']), new Set()).length"), 1,
    'compatible middle pin does not split the Canvas run');
assert.equal(objectCanvases[0].hidden, false);
assert.equal(cards[0].attributes.has('data-geneo-canvas-card'), false);
assert.equal(cards[0].attributes.has('data-geneo-canvas-overlay'), true);
assert.equal(cards[1].attributes.has('data-geneo-canvas-card'), true);
assert.equal(cards[1].attributes.has('data-geneo-canvas-overlay'), false);
frame();
assert.equal(cards.length, 40);
assert.equal(objectCanvases[0].hidden, true);
assert.equal(cards.some(card => card.attributes.has('data-geneo-canvas-card')), false);
assert.equal(cards.some(card => card.attributes.has('data-geneo-canvas-overlay')), false);
assert.equal(run("geneoCardZoomTier(.22, 'overview')"), 'overview');
assert.equal(run("geneoCardZoomTier(.22, 'compact')"), 'compact');
assert.equal(run("geneoCardZoomTier(.60, 'full')"), 'full');
assert.equal(run("geneoCardZoomTier(.60, 'compact')"), 'compact');
run('state.selectedGeneoNodeId = null; geneoDisposeSceneVisibility()');

// Native-only pins stay off Canvas, and newly visible native-only cards hydrate cooperatively.
paintedCards.length = 0;
cards.length = 0;
diagram.nodes = [{ id: 'visible-0', type: 'image', x: 10, y: 20, width: 20, height: 20 },
    ...Array.from({ length: 39 }, (_, i) => ({ id: `visible-${i + 1}`, x: 10, y: 20, width: 20, height: 20 }))];
run("state.selectedGeneoNodeId = 'visible-0'; geneoMountSceneVisibility(stage, diagram)");
assert.equal(paintedCards.length, 39, 'native-only pin must not be painted to Canvas');
assert.equal(cards[0].attributes.has('data-geneo-canvas-overlay'), false);
run('state.selectedGeneoNodeId = null; geneoDisposeSceneVisibility()');

cards.length = 0;
diagram.nodes = Array.from({ length: 40 }, (_, i) => ({ id: `native-${i}`, type: 'image', x: 10, y: 20, width: 20, height: 20 }));
run('geneoMountSceneVisibility(stage, diagram)');
assert.equal(cards.length, 32, 'native-only visible cards hydrate within the per-frame patch limit');
assert.equal(frames.size, 1);
// A selection refresh must not admit unrelated pending DOM cards during the click.
run("state.selectedGeneoNodeId = 'native-0'; geneoRefreshSceneSelection()");
assert.equal(cards.length, 32, 'selection-only refresh avoids admitting unrelated pending cards');
run('state.selectedGeneoNodeId = null');
frame();
assert.equal(cards.length, 40);
run('geneoDisposeSceneVisibility()');

cards.length = 0;
wrap.scrollLeft = wrap.scrollTop = 180;
run('state.geneoZoom = 18; geneoMountSceneVisibility(stage, diagram)');
assert.equal(cards.length, 32, 'overview mode still hydrates native-only cards within the frame budget');
assert.equal(frames.size, 1);
frame();
assert.equal(cards.length, 40);
run('geneoDisposeSceneVisibility(); state.geneoZoom = 100');
diagram.nodes = Array.from({ length: 40 }, (_, i) => ({ id: `visible-${i}`, x: 10, y: 20, width: 20, height: 20 }));

cards.length = 0;
wrap.scrollLeft = wrap.scrollTop = 180;
const canvasTargets = [];
const blank = { closest: () => null };
stage.contains = element => element === blank || cards.includes(element);
ctx.geneoEffectiveCanvasTool = () => 'select';
ctx.geneoPointerToCanvas = () => ({ x: 15, y: 25 });
ctx.geneoPointInsideRect = (point, bounds) => point.x >= bounds.left && point.x <= bounds.right
    && point.y >= bounds.top && point.y <= bounds.bottom;
ctx.geneoCardCanvasActions = new WeakMap();
ctx.bindGeneographCanvasObjects = card => ctx.geneoCardCanvasActions.set(card,
    new Map([['click', () => canvasTargets.push(card.dataset.geneoNode)]]));
run('state.geneoZoom = 18; geneoMountSceneVisibility(stage, diagram)');
assert.equal(cards.length, 0, 'overview does not mount non-pinned DOM');
assert.equal(run('runtime.sceneVisibility.canvasCards.size'), 40);
assert.equal(run("geneoPickCanvasCard(runtime.sceneVisibility, {x:15, y:25}, 20, 39)"), null);
assert.equal(frames.size, 0, 'persistent overview does not queue unused DOM work');
let stopped = false;
listeners.get('click')({ target: blank, type: 'click', stopImmediatePropagation() { stopped = true; } });
assert.deepEqual(canvasTargets, ['visible-39'], 'topmost Canvas card invokes the existing card action');
assert.equal(stopped, true);
assert.deepEqual(ids(), ['visible-39'], 'the activated card is mounted as an interactive pin');
run('geneoDisposeSceneVisibility(); state.geneoZoom = 100');
diagram.nodes = originalNodes;
ctx.document.createElement = createElement;

// A local route edit replaces only the changed group and preserves the SVG,
// paint order and unaffected targets.
const groups = [bus, crossing, distant];
const forKey = key => groups.find(group => group.dataset.geneoConnectionGroup === key);
for (const group of groups)
{
    Object.defineProperty(group, 'nextElementSibling', { get: () => groups[groups.indexOf(group) + 1] || null });
    group.hasAttribute = name => group.attributes.has(name);
}
crossing.querySelectorAll = () => [];
crossing.replaceWith = replacement => groups.splice(groups.indexOf(crossing), 1, replacement);
const updated = new Element({ geneoConnectionGroup: 'crossing' });
updated.querySelectorAll = () => [];
Object.defineProperty(updated, 'nextElementSibling', { get: () => distant });
const bound = [];
ctx.document.createElementNS = () => ({ firstElementChild: updated });
ctx.localizeUI = () => {};
ctx.bindGeneographConnectorGroups = group => bound.push(group);
ctx.liveSvg = {
    querySelectorAll: () => groups,
    querySelector: () => null,
    insertBefore() { assert.fail('unchanged group should not be moved'); }
};
run(`
    const oldMarkup = [rail, cross, far].map(entry => ({...entry, markup: entry.key}));
    const changedMarkup = [oldMarkup[0], {...oldMarkup[1], markup: 'new geometry'}, oldMarkup[2]];
    geneoPatchLiveConnectorGroups(liveSvg, changedMarkup, oldMarkup);
`);
assert.deepEqual(groups, [bus, updated, distant]);
assert.equal(forKey('crossing'), updated);
assert.deepEqual(bound, [updated]);

const retainedPath = {
    tagName: 'path', d: 'M 0 0',
    getAttribute(name) { return this[name] ?? null; },
    setAttribute(name, value) { this[name] = value; }
};
ctx.oldGroup = { querySelectorAll: () => [retainedPath] };
ctx.nextGroup = { querySelectorAll: () => [{ tagName: 'path', getAttribute: name => name === 'd' ? 'M 8 8' : null }] };
assert.equal(run(`geneoPatchConnectorGeometry(oldGroup, nextGroup, '<path d="M 0 0">', '<path d="M 8 8">')`), true);
assert.equal(retainedPath.d, 'M 8 8');
assert.equal(run(`geneoPatchConnectorGeometry(oldGroup, nextGroup, '<path d="M 0 0">', '<path d="M 8 8" stroke="red">')`), false);

assert.equal(run('geneoUseDenseEdgeCanvas(1700, false)'), false);
assert.equal(run('geneoUseDenseEdgeCanvas(1801, false)'), true);
assert.equal(run('geneoUseDenseEdgeCanvas(1700, true)'), true);
assert.equal(run('geneoUseDenseEdgeCanvas(1400, true)'), false);
assert.equal(run("geneoEdgeZoomMode(.52, 'svg')"), 'canvas');
assert.equal(run("geneoEdgeZoomMode(.60, 'canvas')"), 'canvas');
assert.equal(run("geneoEdgeZoomMode(.65, 'canvas')"), 'svg');
assert.equal(run("geneoEdgeZoomMode(.60, 'svg')"), 'svg');

const paintGroups = [bus, updated, distant];
for (const group of paintGroups) group.classList = { contains: () => false };
ctx.paintGroups = paintGroups;
ctx.paintWrap = wrap;
ctx.paintStage = { insertBefore() {} };
const painted = [];
let failContext = false;
const paintCanvases = [];
ctx.document.createElement = () => {
    const canvas = new Element();
    canvas.style = {};
    canvas.getContext = () => failContext ? null : ({
        resetTransform() {}, clearRect() {}, setTransform() {}, setLineDash() {},
        save() {}, restore() {},
        stroke: route => painted.push(route.path),
        isPointInStroke: (route, x) => (route.path === 'bus:distant,other' || route.path === 'distant') && x === 10
    });
    paintCanvases.push(canvas);
    return canvas;
};
const paintSvg = {
    children: paintGroups,
    querySelector: () => null,
    insertBefore(layer, next) {
        layer.remove();
        paintGroups.splice(next ? paintGroups.indexOf(next) : paintGroups.length, 0, layer);
        layer.parentNode = this;
    }
};
ctx.paintSvg = paintSvg;
ctx.document.createElementNS = () => ({
    dataset: {}, setAttribute() {},
    appendChild(canvas) { canvas.parentNode = this; },
    remove() {
        if (paintGroups.includes(this)) paintGroups.splice(paintGroups.indexOf(this), 1);
        this.parentNode = null;
    }
});
ctx.Path2D = function (path) { this.path = path; };
run(`
    const visible = [rail, cross, far];
    const paintScene = {
        wrap: paintWrap, stage: paintStage, svg: paintSvg,
        edgeEntries: new Map(visible.map(entry => [entry.key, {...entry, stroke: {path: entry.key, color: 'red', width: 2}}])),
        edgeOrder: new Map(visible.map((entry, index) => [entry.key, index])),
        connectionOrder: new Map(),
        edges: {query: () => visible}
    };
    const camera = {x: -50, y: -10, k: .5};
    const paint = pinned => {
        const {runs} = geneoConnectorCanvasPlan(paintScene, camera, visible, pinned, new Set());
        return geneoPaintConnectorCanvas(paintScene, camera, runs);
    };
    paint(new Set(['crossing']));
`);
assert.deepEqual(painted, ['bus:distant,other', 'distant'], 'compatible runs transfer on either side of a pinned route');
run("paint(new Set(['crossing']))");
assert.equal(painted.length, 2, 'unchanged camera and strokes reuse the backing pixels');
assert.equal(run('paintScene.edgeStrokeWrites'), 0);
run("paintScene.edgeEntries.get('distant').stroke = {...paintScene.edgeEntries.get('distant').stroke, color:'blue'}; paint(new Set(['crossing']))");
assert.deepEqual(painted, ['bus:distant,other', 'distant', 'distant'], 'only the recolored run is repainted');
assert.equal(run('paintScene.edgeStrokeWrites'), 1);
run("camera.x++; paint(new Set(['crossing']))");
assert.equal(run('paintScene.edgeStrokeWrites'), 2, 'a changed camera redraws every active run');
assert.deepEqual(Array.from(run('paintScene.canvasEdges')), ['bus:distant,other', 'distant']);
ctx.geneoSelectedConnectionIdSet = () => new Set(['distant']);
const strokesBeforeSelection = painted.length;
run("paint(new Set(['crossing']))");
assert.deepEqual(painted.slice(strokesBeforeSelection), ['distant', 'distant'],
    'selection repaints a Canvas route with its highlight and original stroke');
assert.equal(run("geneoConnectorStrokeRuns([paintScene.edgeEntries.get('distant')], new Set(), new Set(['distant'])).length"), 1,
    'selected routes remain transferable unless interaction-pinned');
ctx.geneoSelectedConnectionIdSet = () => new Set();
assert.ok(paintGroups.indexOf(paintCanvases[1].parentNode) > paintGroups.indexOf(updated), 'the upper Canvas run stays above native SVG');
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:10,y:0}, .5, cross).entry.key'), 'distant');
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:10,y:0}, .5, far)'), null);
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:11,y:0}, .5)'), null);
assert.equal(paintCanvases[0].hidden, false);
run('paintScene.paths = new Map(); geneoPresentSceneConnectorGroups(paintScene, [rail], [], new Set(), camera)');
assert.equal(run('paintScene.paths.size'), 0, 'Canvas coverage omits the SVG group');
const busPath = { dataset: { geneoFamilyBus: 'distant,other' } };
const edgeClicks = [];
ctx.edgeClickTarget = { closest: () => null };
ctx.geneoPointerToCanvas = () => ({ x: 10, y: 0 });
ctx.handleGeneographFamilyBusSelection = (_event, path) => edgeClicks.push(path);
ctx.edgeInputStage = { isConnected: true, contains: () => true };
ctx.busPath = busPath;
run(`
    Object.assign(paintScene, {stage: edgeInputStage, diagram, nodeById: new Map(),
        nodes: {query: () => []}, frame: {flush() {
            paintScene.paths.set('bus:distant,other', {querySelector: () => busPath});
        }}});
    runtime.sceneVisibility = paintScene;
`);
assert.equal(run("geneoHandleCanvasEdgeInput(paintScene, {type:'click', target:edgeClickTarget, stopImmediatePropagation() {}})"), true);
assert.deepEqual(edgeClicks, [busPath], 'a Canvas route invokes the native path action after pinning');
assert.equal(run('paintScene.pointerEdge'), 'bus:distant,other');
run('runtime.sceneVisibility = null');
failContext = true;
run('paint(new Set())');
assert.equal(paintCanvases[0].hidden, true);
assert.equal(run('paintScene.canvasEdges.size'), 0, 'SVG demand is restored when Canvas is unavailable');

// A large compatible run stays on Canvas until the visible SVG quota catches
// up. Reversing the camera discards the partial SVG rather than showing both.
failContext = false;
svgGroups = [];
ctx.returnSvg = makeSvg();
ctx.document.createElementNS = () => ({ set innerHTML(key) {
    this.firstElementChild = new Element({ geneoConnectionGroup: key });
} });
run(`
    const returnEdges = Array.from({length: 140}, (_, index) => {
        const key = 'return-' + index;
        return {...edge(key, [{x:0, y:0}, {x:100, y:0}]), stroke: {path:key, color:'red', width:2}};
    });
    const returnScene = {
        wrap: paintWrap, stage: paintStage, svg: returnSvg, paths: new Map(), connectionOrder: new Map(),
        edgeOrder: new Map(returnEdges.map((entry, index) => [entry.key, index])),
        edgeEntries: new Map(returnEdges.map(entry => [entry.key, entry])),
        frame: {request() { returnScene.queued = true; }}
    };
    const showReturnEdges = k => {
        returnScene.queued = false;
        geneoPresentSceneConnectorGroups(returnScene, returnEdges, [], new Set(), {...camera, k});
    };
    showReturnEdges(.5);
`);
assert.equal(svgGroups.length, 0);
assert.equal(run('returnScene.canvasEdges.size'), 140);
run('showReturnEdges(.9)');
assert.equal(svgGroups.length, 128);
assert.equal(svgGroups.every(group => group.attributes.has('data-geneo-edge-hydrating')), true);
assert.equal(run('returnScene.canvasEdges.size'), 140);
assert.equal(run('returnScene.queued'), true);
run('showReturnEdges(.5)');
assert.equal(svgGroups.length, 0);
assert.equal(run('returnScene.queued'), false);
run('showReturnEdges(.9); showReturnEdges(.9)');
assert.equal(svgGroups.length, 140);
assert.equal(svgGroups.some(group => group.attributes.has('data-geneo-edge-hydrating')), false);
assert.equal(run('returnScene.canvasEdges.size'), 0);
assert.equal(paintCanvases.at(-1).hidden, true);
run(`
    const publishStroke = (path, color) => {
        geneoRecordSceneConnections([{...edge('crossing', [{x: -1, y: 0}, {x: 1, y: 0}]),
            stroke: {path, color, width: 2}}]);
        return runtime.sceneConnectionEntries[0];
    };
    const original = publishStroke('M -1 0 L 1 0', 'red');
    original.stroke.canvasPath = new Path2D(original.stroke.path);
    const unchanged = publishStroke(original.stroke.path, 'red');
    const recolored = publishStroke(original.stroke.path, 'blue');
    const rerouted = publishStroke('M 1 0 L -1 0', 'blue');
`);
assert.equal(run('unchanged.segmentBounds === original.segmentBounds'), true);
assert.equal(run('unchanged.stroke === original.stroke'), true);
assert.equal(run('recolored.stroke.canvasPath === original.stroke.canvasPath'), true);
assert.equal(run('recolored.stroke.color'), 'blue');
assert.equal(run('rerouted.stroke.canvasPath'), undefined);

// Non-transferable SVG connector groups hydrate cooperatively within GENEO_EDGE_PATCH_LIMIT
// instead of mounting unboundedly in a single synchronous frame.
svgGroups = [];
svg = makeSvg();
run(`
    const nonTransferEdges = Array.from({length: 160}, (_, i) => ({key: 'nt-' + i, markup: 'nt-' + i}));
    const ntScene = {stage, wrap: {clientWidth: 100, clientHeight: 100}, svg: stage.querySelector('.geneo-connections'), paths: new Map(),
        edgeEntries: new Map(nonTransferEdges.map(item => [item.key, item])),
        edgeOrder: new Map(nonTransferEdges.map((item, index) => [item.key, index])),
        connectionOrder: new Map(), frame: {requests: 0, request() { this.requests++; }}};
    geneoPresentSceneConnectorGroups(ntScene, nonTransferEdges, [], new Set(), {...camera, k: .9});
`);
assert.equal(svgGroups.length, 128, 'non-transferable connectors respect the per-frame patch limit');
assert.equal(run('ntScene.frame.requests'), 1, 'remaining non-transferable connectors schedule a follow-up frame');
run('geneoPresentSceneConnectorGroups(ntScene, nonTransferEdges, [], new Set(), {...camera, k: .9})');
assert.equal(svgGroups.length, 160, 'follow-up frame completes the remaining non-transferable connectors');

// Export renders all model cards and connector markup into an independent
// stage. The empty live stage cannot supply the offscreen content.
const exportCalls = [];
ctx.document.createElement = () => ({ style: {}, querySelectorAll: () => [] });
ctx.renderGeneographConnectors = (live, options) => {
    assert.equal(live, null);
    assert.equal(options.publish, false);
    exportCalls.push('connectors');
    return '<svg></svg>';
};
ctx.geneoOrderedBoardNodes = nodes => nodes.slice().reverse();
ctx.renderGeneographObject = node => {
    exportCalls.push(node.id);
    return `<article>${node.id}</article>`;
};
run(fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-export.js'), 'utf8'));
assert.equal(run('geneoPngBuildStage(diagram.nodes, {width: 800, height: 600}).innerHTML'),
    '<svg></svg><article>last</article><article>first</article>');
assert.deepEqual(exportCalls, ['connectors', 'last', 'first']);
console.log('Geneograph spatial visibility regression passed.');
