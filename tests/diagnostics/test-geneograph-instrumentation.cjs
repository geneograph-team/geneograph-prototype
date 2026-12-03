'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let clock = 0, next = 0;
const frames = new Map(), timers = new Map(), listeners = new Map();
const context = vm.createContext({
    assert, console, performance: { now: () => clock }, advance: ms => { clock += ms; },
    requestAnimationFrame(fn) { const id = ++next; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn) { const id = ++next; timers.set(id, fn); return id; },
    clearTimeout(id) { timers.delete(id); },
    document: { hidden: false, addEventListener(kind, fn) { listeners.set(kind, fn); },
        removeEventListener(kind, fn) { if (listeners.get(kind) === fn) listeners.delete(kind); } },
    tick(timestamp) { const entries = [...frames]; frames.clear(); for (const [, fn] of entries) fn(timestamp); },
    idle() { const entries = [...timers]; timers.clear(); for (const [, fn] of entries) fn(); },
    captureFrame: () => [...frames.values()][0],
    hide() { context.document.hidden = true; listeners.get('visibilitychange')?.(); },
    show() { context.document.hidden = false; },
    frameCount: () => frames.size, timerCount: () => timers.size, listenerCount: () => listeners.size
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/core/application-performance.js'), 'utf8'), context);
vm.runInContext(`
const owner = { privateId: 'private-board' };
let live = true;
const current = () => live;
appPerf.geneoGestureRun('move-group', owner, current, () => advance(1));
assert.equal(appPerf.status().count, 0);
appPerf.configure({ scope: 'selected', modules: ['Geneograph'], mode: 'basic' });
appPerf.start();
appPerf.geneoGestureRun('move-group', owner, current, () => advance(1));
assert.equal(frameCount(), 0);
assert.equal(appPerf.status().count, 0);
appPerf.clear();
appPerf.configure({ mode: 'detailed', modules: ['People'] });
appPerf.start();
appPerf.geneoGestureRun('move-group', owner, current, () => advance(1));
assert.equal(appPerf.status().count, 0);
appPerf.clear();
appPerf.configure({ modules: ['Geneograph'] });
appPerf.start();
appPerf.geneoAction('layerSearch', () => appPerf.run('Geneograph', 'boardRender', () =>
{
    appPerf.geneoMeasure('markup', () => { advance(3); appPerf.geneoMeasure('routing', () => advance(4)); });
    appPerf.count(appPerf.currentDetailed('Geneograph'), 'boardObjects', 42);
}));
let data = appPerf.snapshot();
assert.equal(data.samples[0].action, 'layerSearch');
assert.equal(data.samples[1].action, 'layerSearch');
assert.equal(data.samples[1].parentSeq, data.samples[0].seq);
assert.equal(data.samples[1].synchronousCoverage.coveredMs, 7);
assert.equal(data.samples[1].stages.routing.ms, 4);
tick(10);
for (let i = 0; i < 500; i++) appPerf.geneoGestureRun('move-group', owner, current, () => advance(2));
assert.equal(appPerf.status().count, 3);
tick(20); tick(60); tick(120);
appPerf.geneoGestureRun('move-group', owner, current, () => advance(9), { ending: true });
data = appPerf.snapshot();
const drag = data.samples.at(-1);
assert.equal(drag.timing, 'asynchronous');
assert.equal(drag.action, 'move-group');
assert.equal(drag.gesture.updates, 500);
assert.equal(drag.gesture.updateTotalMs, 1000);
assert.equal(drag.gesture.commitMaxMs, 9);
assert.equal(drag.gesture.frameGaps, 2);
assert.equal(drag.gesture.frameGapMaxMs, 60);
assert.equal(drag.gesture.gapsOver33Ms, 2);
assert.equal(drag.gesture.gapsOver50Ms, 1);
assert.equal(frameCount(), 0);
assert.equal(listenerCount(), 0);
appPerf.geneoGestureRun('zoom', owner, current, () => appPerf.geneoMeasure('zoomLayout', () =>
{
    appPerf.geneoMeasure('zoomGeometry', () => advance(0.5));
    appPerf.geneoMeasure('zoomScrollWrite', () => advance(1));
    appPerf.geneoMeasure('zoomScrollRead', () => advance(0.5));
}), { idle: true });
appPerf.geneoGestureRun('zoom', owner, current, () => advance(3), { idle: true });
assert.equal(timerCount(), 1);
idle();
assert.equal(appPerf.snapshot().samples.at(-1).gesture.updates, 2);
const zoomStages = appPerf.snapshot().samples.at(-1).stages;
assert.equal(zoomStages.zoomLayout.ms, 2);
assert.equal(zoomStages.zoomGeometry.ms, 0.5);
assert.equal(zoomStages.zoomScrollWrite.ms, 1);
assert.equal(zoomStages.zoomScrollRead.ms, 0.5);
assert.equal(frameCount(), 0);
appPerf.geneoGestureRun('resize', owner, current, () => advance(1));
live = false; tick(140);
assert.equal(appPerf.snapshot().samples.at(-1).status, 'canceled');
live = true;
appPerf.geneoGestureRun('crop', owner, current, () => advance(2));
appPerf.stop();
assert.equal(appPerf.snapshot().samples.at(-1).status, 'stopped');
assert.equal(frameCount(), 0);
assert.equal(listenerCount(), 0);
assert.equal(JSON.stringify(appPerf.snapshot()).includes('private'), false);
appPerf.clear();
appPerf.start();
assert.throws(() => appPerf.geneoGestureRun('pan', owner, current, () => { throw Error('private'); }));
assert.equal(appPerf.snapshot().samples.at(-1).status, 'failed');
assert.equal(frameCount(), 0);
appPerf.geneoGestureRun('layerDrag', owner, current, () => advance(1));
const stale = captureFrame();
appPerf.geneoGestureCancelOwner(owner);
assert.equal(appPerf.snapshot().samples.at(-1).status, 'canceled');
appPerf.geneoGestureRun('layerDrag', owner, current, () => advance(1));
stale(10000);
assert.equal(frameCount(), 1);
appPerf.geneoGestureRun('layerDrag', owner, current, () =>
{
    appPerf.geneoGestureCancelOwner(owner);
    appPerf.geneoGestureRun('layerDrag', owner, current, () => advance(3));
}, { ending: true });
assert.equal(appPerf.snapshot().samples.at(-1).status, 'completed');
assert.equal(appPerf.snapshot().samples.at(-1).gesture.updates, 1);
assert.equal(appPerf.snapshot().samples.at(-1).gesture.commitTotalMs, 3);
appPerf.geneoGestureRun('pan', owner, current, () => advance(1));
hide();
assert.equal(appPerf.snapshot().samples.at(-1).status, 'canceled');
assert.equal(frameCount(), 0);
show();
appPerf.geneoGestureRun('resize', owner, current, () => advance(1), { ending: true, canceled: true });
assert.equal(appPerf.snapshot().samples.at(-1).status, 'canceled');
appPerf.stop();
console.log('Geneograph diagnostics: attribution, phase union, aggregate gestures, frame gaps, epoch cleanup and privacy passed.');
`, context);
