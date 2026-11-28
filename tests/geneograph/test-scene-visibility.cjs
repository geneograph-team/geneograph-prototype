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
    get culled() { return this.attributes.has('data-geneo-culled'); }
}

const listeners = new Map();
const wrap = {
    clientWidth: 100, clientHeight: 100, scrollLeft: 1000, scrollTop: 1000,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name)
};
const first = new Element({ geneoNode: 'first' });
const last = new Element({ geneoNode: 'last' });
const crossing = new Element({ geneoConnectionGroup: 'crossing' });
const distant = new Element({ geneoConnectionGroup: 'distant' });
const bus = new Element({ geneoFamilyBusGroup: 'distant,other' });
const cards = [first, last];
let svg = { querySelectorAll: () => [bus, crossing, distant] };
const stage = {
    isConnected: true,
    closest: () => wrap, contains: element => cards.includes(element),
    querySelector: () => svg, querySelectorAll: () => cards,
    addEventListener() {}, removeEventListener() {}
};
const diagram = { nodes: [
    { id: 'first', x: -20, y: 0, width: 20, height: 20 },
    { id: 'last', x: 530, y: 0, width: 20, height: 20 }
] };
const frames = new Map();
let frameId = 0;
const runtime = { bounds: { left: -1000, top: -1000 } };
const ctx = vm.createContext({
    stage, runtime, geneoCanvasRuntime: runtime, diagram, state: { geneoZoom: 100 },
    document: { activeElement: null }, geneoImageCropRuntime: null, geneoPointerState: null,
    selectedGeneographDiagram: () => diagram,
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

run(`
    const edge = (key, points) => ({ key, segmentBounds: geneoSceneSegmentBounds(points) });
    const cross = edge('crossing', [{x: -900, y: 20}, {x: 900, y: 20}]);
    const far = edge('distant', [{x: 530, y: -20}, {x: 540, y: 90}]);
    const rail = {...far, key: 'bus:distant,other'};
    geneoRecordSceneConnections([rail, cross, far]);
    geneoMountSceneVisibility(stage, diagram);
`);
assert.deepEqual(cards.map(card => card.culled), [false, true]);
assert.deepEqual(svg.querySelectorAll().map(path => path.culled), [true, false, true]);
assert.equal(run("geneoSceneNodeCandidates(sceneRect(520, 0, 30, 20))[0].id"), 'last');

ctx.document.activeElement = { closest: selector => selector.startsWith('article') ? last : null };
run("state.geneoInlineEditNodeId = 'first'; geneoPointerState = {connectionId: 'distant'}; geneoRequestSceneVisibility()");
frame();
assert.deepEqual(cards.map(card => card.culled), [false, false]);
assert.deepEqual(svg.querySelectorAll().map(path => path.culled), [false, false, false]);

wrap.scrollLeft += 530;
listeners.get('scroll')();
frame();
assert.equal(first.culled, false, 'inline editing pins a node past the overscan');
ctx.document.activeElement = null;
run("geneoPointerState = null; state.geneoInlineEditNodeId = null; geneoRequestSceneVisibility()");
frame();
assert.deepEqual(cards.map(card => card.culled), [true, false]);

run('diagram.nodes[0].x = 530; geneoUpdateSceneGeometry([diagram.nodes[0]])');
frame();
assert.equal(first.culled, false);
assert.equal(run("geneoSceneNodeCandidates(sceneRect(-30, -10, 40, 40)).length"), 0);
const replacement = new Element({ geneoConnectionGroup: 'crossing' });
svg = { querySelectorAll: () => [replacement] };
run("geneoRecordSceneConnections([edge('crossing', [{x: -20,y:0}, {x: 20,y:0}])])");
frame();
assert.equal(replacement.culled, true);
assert.equal(run('runtime.sceneVisibility.edgeBounds.size'), 1);

run('geneoRequestSceneVisibility()');
const obsolete = frames.values().next().value;
run('geneoDisposeSceneVisibility()');
assert.equal(listeners.size, 0);
assert.equal(frames.size, 0);
obsolete();
assert.equal(runtime.sceneVisibility, null);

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
const paintCanvas = new Element();
paintCanvas.style = {};
paintCanvas.getContext = () => failContext ? null : ({
    resetTransform() {}, clearRect() {}, setTransform() {}, setLineDash() {},
    stroke: route => painted.push(route.path)
});
ctx.document.createElement = () => paintCanvas;
ctx.Path2D = function (path) { this.path = path; };
run(`
    const visible = new Set(['bus:distant,other', 'crossing', 'distant']);
    const paintScene = {
        wrap: paintWrap, stage: paintStage, svg: { children: paintGroups },
        strokes: new Map([...visible].map(key => [key, {path: key, color: 'red', width: 2}]))
    };
    const camera = {x: -50, y: -10, k: .5};
    geneoPresentDenseEdges(paintScene, camera, visible, new Set(['crossing']));
`);
assert.deepEqual(painted, ['bus:distant,other'], 'only the bottom run transfers before the pinned target');
assert.equal(bus.attributes.has('data-geneo-canvas-stroke'), true);
assert.equal(updated.attributes.has('data-geneo-canvas-stroke'), false);
assert.equal(distant.attributes.has('data-geneo-canvas-stroke'), false);
assert.equal(paintCanvas.hidden, false);
failContext = true;
run('geneoPresentDenseEdges(paintScene, camera, visible, new Set())');
assert.equal(paintCanvas.hidden, true);
assert.equal(bus.attributes.has('data-geneo-canvas-stroke'), false, 'SVG is restored when Canvas is unavailable');
console.log('Geneograph spatial visibility regression passed.');
