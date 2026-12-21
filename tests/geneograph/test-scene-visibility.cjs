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
const diagram = { people: [], families: [], connections: [], nodes: [
    { id: 'first', type: 'text', x: -20, y: 0, width: 20, height: 20,
        textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Formatted', attributes: { bold: true } }] } },
    { id: 'last', type: 'text', x: 530, y: 0, width: 20, height: 20,
        textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Offscreen', attributes: { bold: true } }] } }
] };
const frames = new Map();
let frameId = 0;
const runtime = { bounds: { left: -1000, top: -1000 } };
const ctx = vm.createContext({
    stage, runtime, geneoCanvasRuntime: runtime, diagram, state: { geneoZoom: 100 },
    GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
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
    geneoNodeTextSource: node => ({ text: String(node?.text || ''), textFormat: node?.textFormat || '', textDelta: node?.textDelta || null }),
    geneoHasFormattedText: node => Boolean(node?.textDelta?.ops?.some(op => Object.keys(op.attributes || {}).length)),
    renderGeneographObject: node => node.id,
    bindGeneographCanvasObjects() {}, bindGeneographConnectorGroups() {},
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
run(require('./source-section.cjs').paintOrder);
for (const file of ['src/shared/scene-presentation.js', 'src/modules/geneograph/geneograph-scene.js'])
    run(fs.readFileSync(path.join(__dirname, '../..', file), 'utf8'));
ctx.getPerson = id => id === 'linked' ? {projectId:'project'} : {projectId:'other'};
ctx.currentProjectId = () => 'project';
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'linked'}, 'linked')"), false);
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'linked'}, 'unlinked')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'person'}, {treePersonId:'other'}, 'linked')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'drawing'}, null, 'person')"), true);
assert.equal(run("geneoCanvasObjectDimmed({type:'drawing'}, null, 'drawing')"), false);

// Interleaved native-only objects split paint runs, and all compatible runs
// transfer uniformly to PixiJS in original paint order without a backing-store cap.
run(`
    const planEntries = Array.from({length: 11}, (_, index) => ({key: String(index), node: {id: String(index)}}));
    const planScene = {nodeById: new Map(planEntries.map(entry => [entry.key, entry.node])),
        cardOrder: new Map(planEntries.map((entry, index) => [entry.key, index])), cards: new Map()};
    const planned = geneoObjectCanvasRuns(planScene, planEntries, new Set(), new Set(['1', '3', '5', '7', '9']));
    if (planned.length !== 6 || planned.map(run => run.entries[0].key).join(',') !== '0,2,4,6,8,10')
        throw new Error('Interleaved object runs did not transfer uniformly in paint order');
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
assert.equal(cards[0], first, 'inline editing pins a node outside the viewport');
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

// Passive non-native nodes (including plain text) stay unmounted in DOM while visible formatted rich-text cards hydrate cooperatively.
const originalNodes = diagram.nodes;
cards.length = 0;
wrap.scrollLeft = 1000;
diagram.nodes = [
    { id: 'passive-person', type: 'person', x: 10, y: 20, width: 20, height: 20 },
    { id: 'plain-text', type: 'text', x: 10, y: 20, width: 20, height: 20, text: 'Plain' },
    ...Array.from({ length: 40 }, (_, i) => ({
        id: `native-${i}`, type: 'text', x: 20, y: 20, width: 20, height: 20,
        textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Rich', attributes: { bold: true } }] }
    }))
];
run('geneoMountSceneVisibility(stage, diagram)');
assert.equal(cards.length, 32);
assert.equal(ids().includes('passive-person'), false);
assert.equal(ids().includes('plain-text'), false);
frame();
assert.equal(cards.length, 40);
run('geneoDisposeSceneVisibility()');
diagram.nodes = originalNodes;

const paintedCards = [];
let cardsHidden = false;
let edgesHidden = false;
let pixiUnavailable = false;
let painted = [];
ctx.paintedCards = paintedCards;
ctx.GeneoPixiRenderer = {
    isEnabled: () => true,
    ensureReady: () => !pixiUnavailable,
    beginScenePass: () => !pixiUnavailable,
    endScenePass: () => !pixiUnavailable,
    markNodesDirty: () => {},
    dispose: () => {},
    presentCards: (_scene, _camera, runs) =>
    {
        cardsHidden = !runs.length;
        for (const run of runs)
            for (const entry of run.entries) paintedCards.push(entry.key);
        return true;
    },
    presentEdges: (_scene, _camera, runs) =>
    {
        edgesHidden = !runs.length;
        for (const run of runs)
            for (const entry of run.entries) painted.push(entry.key);
        return true;
    },
    ensureHitContext: () => pixiUnavailable ? null : ({
        save() {}, restore() {}, resetTransform() {}, setLineDash() {},
        isPointInStroke: (route, x) => (route.path === 'bus:distant,other' || route.path === 'distant') && x === 10
    })
};
cards.length = 0;
diagram.nodes = Array.from({ length: 40 }, (_, i) => ({ id: `visible-${i}`, x: 10, y: 20, width: 20, height: 20 }));
run("state.selectedGeneoNodeId = 'visible-0'; geneoMountSceneVisibility(stage, diagram)");
assert.equal(cards.length, 1, 'only the active card needs a synchronous native overlay');
assert.equal(paintedCards.length, 40, 'compatible selected pin retains its Canvas base underneath native controls');
assert.equal(run("geneoObjectCanvasRuns(runtime.sceneVisibility, diagram.nodes.map(n => ({key: n.id, node: n})), new Set(['visible-10']), new Set()).length"), 1,
    'compatible middle pin does not split the Canvas run');
assert.equal(cardsHidden, false);
assert.equal(cards.some(card => card.attributes.has('data-geneo-canvas-overlay')), true);
run('state.selectedGeneoNodeId = null; geneoDisposeSceneVisibility()');

// Native-only pins stay off Canvas, and newly visible native-only cards hydrate cooperatively.
paintedCards.length = 0;
cards.length = 0;
diagram.nodes = [{ id: 'visible-0', type: 'image', x: 10, y: 20, width: 20, height: 20 },
    ...Array.from({ length: 39 }, (_, i) => ({ id: `visible-${i + 1}`, x: 10, y: 20, width: 20, height: 20 }))];
run("state.selectedGeneoNodeId = 'visible-0'; state.geneoInlineEditNodeId = 'visible-0'; geneoMountSceneVisibility(stage, diagram)");
assert.equal(paintedCards.length, 39, 'native-only pin must not be painted to Canvas');
assert.equal(cards[0].attributes.has('data-geneo-canvas-overlay'), false);
run('state.selectedGeneoNodeId = null; state.geneoInlineEditNodeId = null; geneoDisposeSceneVisibility()');

cards.length = 0;
diagram.nodes = Array.from({ length: 40 }, (_, i) => ({
    id: `native-${i}`, type: 'text', x: 10, y: 20, width: 20, height: 20,
    textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Rich', attributes: { bold: true } }] }
}));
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

const paintGroups = [bus, updated, distant];
for (const group of paintGroups) group.classList = { contains: () => false };
ctx.paintGroups = paintGroups;
ctx.paintWrap = wrap;
ctx.paintStage = { insertBefore() {} };
painted.length = 0;
pixiUnavailable = false;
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
assert.deepEqual(painted, ['bus:distant,other', 'distant'], 'compatible connectors transfer uniformly into Pixi around pinned routes');
assert.deepEqual(Array.from(run('paintScene.canvasEdges')), ['bus:distant,other', 'distant']);
assert.equal(run("geneoConnectorCanvasPlan(paintScene, camera, Array.from({length: 13}, (_, i) => ({key: String(i)})), new Set(['1', '3', '5', '7', '9', '11']), new Set()).runs.length"), 0);
run(`
    const manyEntries = Array.from({length: 13}, (_, i) => ({
        key: 'e-' + i,
        stroke: { path: 'e-' + i, color: 'red', width: 2 }
    }));
    const manyScene = {
        ...paintScene,
        edgeEntries: new Map(manyEntries.map(e => [e.key, e])),
        edgeOrder: new Map(manyEntries.map((e, i) => [e.key, i]))
    };
    const manyPlan = geneoConnectorCanvasPlan(manyScene, camera, manyEntries, new Set(['e-1', 'e-3', 'e-5', 'e-7', 'e-9', 'e-11']), new Set());
    if (manyPlan.runs.length !== 1 || manyPlan.runs[0].entries.length !== 7)
        throw new Error('Expected single un-capped connector run across pinned splits');
`);
assert.equal(run("geneoConnectorCanvasPlan(paintScene, camera, [far], new Set(), new Set(['distant'])).runs.length"), 1,
    'selected routes remain transferable unless interaction-pinned');
ctx.geneoSelectedConnectionIdSet = () => new Set();
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:10,y:0}, .5, cross).entry.key'), 'distant');
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:10,y:0}, .5, far)'), null);
assert.equal(run('geneoPickCanvasEdge(paintScene, {x:11,y:0}, .5)'), null);
assert.equal(edgesHidden, false);
run('paintScene.paths = new Map(); geneoPresentSceneConnectorGroups(paintScene, [rail], new Set(), camera)');
assert.equal(run('paintScene.paths.size'), 0, 'Canvas coverage omits the SVG group');
const busPath = { dataset: { geneoFamilyBus: 'distant,other' } };
const edgeClicks = [];
ctx.edgeClickTarget = { closest: () => null };
ctx.geneoPointerToCanvas = () => ({ x: 10, y: 0 });
ctx.handleGeneographFamilyBusSelection = (_event, path) => edgeClicks.push(path);
ctx.edgeInputStage = { isConnected: true, contains: () => true, getAttribute: () => null };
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
ctx.lineHover = [];
ctx.geneoShowLineAttachPoint = () => {};
run(`
    let hoverFrames = 0;
    paintScene.frame.request = () => { hoverFrames++; };
    paintScene.stage.toggleAttribute = (_name, value) => lineHover.push(value);
    const hover = extra => geneoHoverCanvasEdge(paintScene, {type: 'pointermove', pointerType: 'mouse', buttons: 0, target: edgeClickTarget, ...extra});
    hover({});
    hover({});
`);
assert.equal(run('paintScene.hoverEdge'), run('geneoPickCanvasEdge(paintScene, {x:10,y:0}, .5).entry.key'),
    'hover previews the line that a click selects');
assert.equal(run('hoverFrames'), 1, 'moving along the same line does not repaint');
run('hover({buttons: 1})');
assert.equal(run('paintScene.hoverEdge'), null, 'dragging shows no preview');
run("hover({pointerType: 'touch'})");
assert.equal(run('paintScene.hoverEdge'), null, 'touch shows no preview');
run('hover({}); geneoHoverCanvasEdge(paintScene)');
assert.equal(run('paintScene.hoverEdge'), null, 'leaving the canvas clears the preview');
assert.equal(ctx.lineHover.at(-1), false);
run('runtime.sceneVisibility = null');
pixiUnavailable = true;
svgGroups = [];
run('paintScene.paths = new Map(); geneoPresentSceneConnectorGroups(paintScene, [rail], new Set(), camera)');
assert.equal(run('paintScene.edgeCanvasUnavailable'), true);
assert.equal(run('paintScene.canvasEdges.size'), 0, 'canvasEdges clears when WebGL is unavailable');
assert.equal(svgGroups.length, 0, 'retired legacy SVG fallback does not mount passive strokes on unavailable WebGL');

// Compatible connector strokes remain in PixiJS across zoom changes.
pixiUnavailable = false;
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
        geneoPresentSceneConnectorGroups(returnScene, returnEdges, new Set(), {...camera, k});
    };
    showReturnEdges(.5);
`);
assert.equal(svgGroups.length, 0);
assert.equal(run('returnScene.canvasEdges.size'), 140);
run('showReturnEdges(.9); showReturnEdges(.5); showReturnEdges(.9)');
assert.equal(svgGroups.length, 0, 'zooming in and reversing do not mount compatible SVG strokes');
assert.equal(run('returnScene.canvasEdges.size'), 140);
assert.equal(run('returnScene.queued'), false);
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
    geneoPresentSceneConnectorGroups(ntScene, nonTransferEdges, new Set(), {...camera, k: .9});
`);
assert.equal(svgGroups.length, 128, 'non-transferable connectors respect the per-frame patch limit');
assert.equal(run('ntScene.frame.requests'), 1, 'remaining non-transferable connectors schedule a follow-up frame');
run('geneoPresentSceneConnectorGroups(ntScene, nonTransferEdges, new Set(), {...camera, k: .9})');
assert.equal(svgGroups.length, 160, 'follow-up frame completes the remaining non-transferable connectors');

// Export renders all model cards and connector markup into an independent
// stage. The empty live stage cannot supply the offscreen content.
const exportCalls = [];
ctx.document.createElement = () => ({ style: {}, querySelectorAll: () => [], setAttribute() {} });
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
