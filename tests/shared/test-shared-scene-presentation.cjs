'use strict';

const geneographFiles = require('../geneograph/geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => geneographFiles.groupSource(file) ?? fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');

let nextFrame = 0;
const callbacks = new Map();
const timers = new Map();
let nextTimer = 0;
const context = vm.createContext({
    requestAnimationFrame(callback) { callbacks.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame(id) { callbacks.delete(id); },
    setTimeout(callback) { timers.set(++nextTimer, callback); return nextTimer; },
    clearTimeout(id) { timers.delete(id); }
});
vm.runInContext(read('shared/scene-presentation.js'), context);

const rect = context.sceneRect;
const entries = Array.from({ length: 500 }, (_, i) => ({
    key: 'occurrence-' + i, canonicalId: 'person-' + (i % 3),
    bounds: rect((i % 31) * 800 - 10000, Math.floor(i / 31) * 650 - 8000, 42, 55)
}));
entries.push(
    { key: 'crossing', segmentBounds: [rect(-50000, 10, 100000, 3), rect(-25, 10, 50, 3)] },
    { key: 'huge', bounds: rect(-1e20, -1e20, 2e20, 2e20) }
);
const expected = view => entries.filter(entry => (entry.segmentBounds || [entry.bounds])
    .some(box => context.sceneIntersects(view, box))).map(entry => entry.key);
for (const scanLimit of [0, 256, Infinity])
{
    const index = context.createSceneVisibility(entries, { scanLimit });
    const keys = (view, pin) => Array.from(index.query(view, pin), entry => entry.key);
    for (let i = 0; i < 80; i++)
    {
        const view = rect(i * 512 - 16000, i * 120 - 8400, 950, 850);
        assert.deepEqual(keys(view), expected(view));
    }
    const view = rect(-30, 0, 100, 30);
    assert.deepEqual(keys(view), expected(view));
    assert.deepEqual(keys(view, 'occurrence-0'), ['occurrence-0', ...expected(view)]);
    assert.deepEqual(keys(rect(-1e21, -1e21, 2e21, 2e21)), entries.map(entry => entry.key));

    const moved = Object.freeze({ ...entries[0], bounds: Object.freeze(rect(0, 1, 10, 10)) });
    index.set(moved);
    assert.deepEqual(keys(view), ['occurrence-0', ...expected(view)]);
    assert.equal(entries[0].bounds.left, -10000, 'presentation updates leave supplied geometry intact');
    index.remove('crossing');
    index.set({ key: 'new', bounds: rect(20, 20, 2, 2) });
    assert.deepEqual(keys(view), ['occurrence-0', 'huge', 'new']);
    assert.ok(context.createSceneVisibility(entries).query(view).some(entry => entry.key === 'crossing'),
        'consumer instances are independent');
}

const camera = { x: -80, y: 40, k: .8 }, pointer = { x: 160, y: 120 };
const world = context.sceneWorldPoint(camera, pointer);
const anchor = context.sceneAnchorTranslation(world, pointer, 1.5);
assert.equal(world.x * 1.5 + anchor.x, pointer.x);
assert.equal(world.y * 1.5 + anchor.y, pointer.y);

let rendered = 0;
const frame = context.createSceneFrame(() => rendered++);
frame.request(); frame.request();
assert.equal(callbacks.size, 1);
const obsolete = callbacks.values().next().value;
frame.cancel();
frame.request();
obsolete();
assert.equal(rendered, 0);
frame.flush();
assert.equal(rendered, 1);
assert.equal(callbacks.size, 0);

const ready = new Set();
const demand = { visible: [{ key: 'a' }, { key: 'b' }], overscan: [{ key: 'a' }, { key: 'c' }],
    ready: entry => ready.has(entry.key), patch: entry => ready.add(entry.key), limit: 1, deadline: 0, now: () => 1 };
let frameDemand = context.hydrateSceneLayer(demand);
assert.equal(frameDemand.admitted, 1);
assert.equal(frameDemand.visiblePending, 1);
assert.deepEqual([...ready], ['a']);
const canvas = { hidden: true }, retained = { style: {} };
context.presentSceneLayer({ canvas, retained, useCanvas: true, paint: () => assert.equal(canvas.hidden, true) });
assert.equal(retained.style.visibility, 'hidden');
frameDemand = context.hydrateSceneLayer({ ...demand, overscan: [] });
assert.equal(frameDemand.pending, 0, 'obsolete overscan demand is never carried forward');
context.presentSceneLayer({ canvas, retained, useCanvas: false, paint: () => assert.fail('no Canvas repaint') });
assert.equal(canvas.hidden, true);
assert.equal(retained.style.visibility, 'visible');
const core = read('modules/geneograph/geneograph-editor-core.js');
const start = core.indexOf('function queueGeneographWheelZoom');
const end = core.indexOf('function geneoContentCenter', start);
const board = { zoomDelta: 0 };
const zooms = [];
Object.assign(context, {
    state: { activeModule: 'Geneograph', geneoView: 'board' }, geneoCanvasRuntime: board,
    geneoNextZoom: direction => direction,
    geneoViewportPointAtClient: (x, y) => ({ x, y }),
    setGeneographZoomWithDiagnosticsBody: (direction, options) => zooms.push({ direction, options })
});
vm.runInContext(core.slice(start, end), context);
const wheel = (deltaY, clientX) => context.queueGeneographWheelZoom({ deltaY, clientX, clientY: 20, preventDefault() {} });
const tick = () =>
{
    const [id, callback] = callbacks.entries().next().value;
    callbacks.delete(id);
    callback();
};
wheel(-2, 10);
wheel(-3, 27);
assert.equal(callbacks.size, 1);
tick();
assert.equal(zooms[0].direction, 1);
assert.equal(zooms[0].options.anchor.x, 27);
wheel(4, 12);
context.geneoCanvasRuntime = { zoomDelta: 0 };
tick();
assert.equal(zooms.length, 1, 'old board camera work cannot mutate its successor');

vm.runInContext(read('modules/geneograph/geneograph-runtime.js'), context);
const first = context.createGeneoCanvasRuntime('first');
context.geneoCanvasRuntime = first;
const startSettle = runtime =>
{
    runtime.zooming = true;
    runtime.suppressEdgeExpansion = true;
    context.scheduleGeneographZoomSettle(runtime);
    const id = runtime.zoomSettleTimer;
    return { id, run: timers.get(id) };
};
const superseded = startSettle(first);
assert.equal(typeof superseded.run, 'function', 'settle schedules one pending timer');
const current = startSettle(first);
assert.equal(timers.has(superseded.id), false, 'superseding settle cancels the previous timer');
assert.equal(timers.size, 1);
context.cancelGeneographZoomFrame();
assert.equal(timers.size, 0);
assert.equal(first.zooming, false);
assert.equal(first.suppressEdgeExpansion, false);

const second = context.createGeneoCanvasRuntime('second');
context.geneoCanvasRuntime = second;
const secondSettle = startSettle(second);
assert.equal(second.zooming, true);
assert.equal(second.suppressEdgeExpansion, true);
secondSettle.run();
assert.equal(second.zooming, false);
assert.equal(second.suppressEdgeExpansion, false);

const staleSettle = startSettle(second);
const third = context.createGeneoCanvasRuntime('third');
third.zooming = third.suppressEdgeExpansion = true;
context.geneoCanvasRuntime = third;
staleSettle.run();
assert.equal(third.zooming, true, 'an old runtime settle cannot release its successor’s zoom');
assert.equal(third.suppressEdgeExpansion, true);
console.log('Shared scenes: indexed visibility, stable order, mutable geometry, camera, frame cancellation, admission and handoff passed.');
