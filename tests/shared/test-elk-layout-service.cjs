'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({
    AbortController,
    AbortSignal,
    console,
    setTimeout,
    clearTimeout,
    globalThis: {}
});
vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../../src/shared/elk-layout-service.js'), 'utf8'),
    context
);

const { createElkLayoutService } = context;
const ElkLayoutError = vm.runInContext('ElkLayoutError', context);
const tick = () => new Promise(resolve => setImmediate(resolve));

function createHarness(overrides = {})
{
    let clock = 100;
    let nextTimer = 1;
    const timers = new Map();
    const workers = [];
    const frames = [];
    const transportLog = [];

    function makeFactory(kind, list, configKey)
    {
        return callbacks =>
        {
            const behavior = overrides[configKey]?.(list.length) || {};
            if (behavior.throwSync) throw behavior.throwSync;
            const instance = {
                kind,
                index: list.length,
                posted: [],
                destroyed: false,
                callbacks,
                emitReady(extra = {})
                {
                    callbacks.onMessage({ type: 'layout-ready', bundleMs: 12, constructorMs: 4, ...extra });
                },
                emitResult(id, layout, solverMs = 9)
                {
                    callbacks.onMessage({ type: 'layout-result', id, layout, solverMs });
                },
                emitErrorResult(id, error)
                {
                    callbacks.onMessage({ type: 'layout-result', id, error });
                },
                emitRaw(data)
                {
                    callbacks.onMessage(data);
                },
                fail(message = `${kind} crashed`)
                {
                    callbacks.onError(message);
                },
                post(message)
                {
                    this.posted.push(message);
                    clock += 2;
                    behavior.onPost?.(this, message);
                },
                destroy()
                {
                    this.destroyed = true;
                }
            };
            list.push(instance);
            transportLog.push(instance);
            behavior.onCreate?.(instance);
            return instance;
        };
    }

    const service = createElkLayoutService({
        handshakeTimeoutMs: overrides.handshakeTimeoutMs ?? 500,
        defaultTimeoutMs: overrides.defaultTimeoutMs ?? 2000,
        maxQueueLength: overrides.maxQueueLength ?? 4,
        now: () => clock,
        setTimer(fn, ms)
        {
            const id = nextTimer++;
            timers.set(id, { id, fn, ms, at: clock + ms });
            return id;
        },
        clearTimer(id)
        {
            timers.delete(id);
        },
        canUseWorker: overrides.canUseWorker ?? (() => true),
        createWorkerTransport: makeFactory('worker', workers, 'worker'),
        createFrameTransport: makeFactory('frame', frames, 'frame')
    });

    return {
        service,
        workers,
        frames,
        transportLog,
        timers,
        advance(ms)
        {
            clock += ms;
        },
        fireTimer(msFilter)
        {
            for (const [id, entry] of timers)
            {
                if (msFilter === undefined || entry.ms === msFilter)
                {
                    timers.delete(id);
                    entry.fn();
                    return true;
                }
            }
            return false;
        }
    };
}

(async () =>
{
    // 1. Worker handshake, warm reuse, exact correlation & safe timing metrics.
    {
        const h = createHarness();
        const timings = [];
        const p1 = h.service.request({ id: 'secret-root-a', children: [] }, {
            owner: 'family-tree',
            onTiming: t => timings.push(t)
        });
        assert.equal(h.workers.length, 1);
        h.advance(25);
        h.workers[0].emitReady({ bundleMs: 14.5, constructorMs: 3.5 });
        const sent1 = h.workers[0].posted[0];
        assert.equal(sent1.type, 'layout-graph');
        assert.equal(sent1.graph.id, 'secret-root-a');

        // Duplicate ready & stale/unknown replies are ignored.
        h.workers[0].emitReady();
        h.workers[0].emitRaw(null);
        h.workers[0].emitRaw({ type: 'layout-result', id: sent1.id + 99, layout: { id: 'wrong' } });

        h.advance(40);
        h.workers[0].emitResult(sent1.id, { id: 'secret-root-a', width: 200 }, 37);
        const r1 = await p1;
        assert.equal(r1.width, 200);
        assert.equal(timings.length, 1);
        assert.equal(timings[0].transport, 'worker');
        assert.equal(timings[0].startupMs, 25);
        assert.equal(timings[0].bundleMs, 14.5);
        assert.equal(timings[0].constructorMs, 3.5);
        assert.equal(timings[0].queueMs, 0);
        assert.equal(timings[0].postMs, 2);
        assert.equal(timings[0].waitMs, 40);
        assert.equal(timings[0].solverMs, 37);
        assert.equal(timings[0].roundTripMs, 67);
        assert.equal(JSON.stringify(timings).includes('secret'), false);

        // Warm second job reuses same worker with startupMs === 0.
        const p2 = h.service.request({ id: 'second-pass' }, {
            owner: 'family-tree',
            onTiming: t => timings.push(t)
        });
        assert.equal(h.workers.length, 1);
        const sent2 = h.workers[0].posted[1];
        assert.notEqual(sent2.id, sent1.id);
        h.advance(15);
        h.workers[0].emitResult(sent2.id, { id: 'second-pass', width: 320 }, 13);
        assert.equal((await p2).width, 320);
        assert.equal(timings[1].startupMs, 0);
        assert.equal(timings[1].bundleMs, 0);
        assert.equal(timings[1].constructorMs, 0);
        assert.equal(timings[1].transport, 'worker');
    }

    // 2. Concurrent distinct owners serialize without cross-owner interference;
    //    new request for same owner supersedes only that owner.
    {
        const h = createHarness();
        const timings = {};
        const tree1 = h.service.request({ id: 'tree-1' }, { owner: 'family-tree' });
        const board1 = h.service.request({ id: 'board-1' }, {
            owner: 'geneograph-board',
            onTiming: t => { timings.board1 = t; }
        });
        const board2 = h.service.request({ id: 'board-2' }, {
            owner: 'geneograph-board',
            onTiming: t => { timings.board2 = t; }
        });
        await assert.rejects(board1, err => err instanceof ElkLayoutError && err.code === 'superseded');
        assert.equal(h.service.state().activeOwner, 'family-tree');
        assert.equal(h.service.state().queueLength, 1);

        h.workers[0].emitReady();
        h.advance(30);
        const sentTree1 = h.workers[0].posted[0];
        h.workers[0].emitResult(sentTree1.id, { ok: 'tree-1' }, 25);
        assert.deepEqual(await tree1, { ok: 'tree-1' });

        // board2 now runs on the warm worker with non-zero queueMs.
        const sentBoard2 = h.workers[0].posted[1];
        assert.equal(sentBoard2.graph.id, 'board-2');
        h.advance(10);
        h.workers[0].emitResult(sentBoard2.id, { ok: 'board-2' }, 8);
        assert.deepEqual(await board2, { ok: 'board-2' });
        assert.equal(timings.board2.queueMs, 32);
        assert.equal(timings.board2.startupMs, 0);
    }

    // 3. Worker cancel & supersede immediately terminate worker and respawn lazily.
    {
        const h = createHarness();
        const c1 = new AbortController();
        const p1 = h.service.request({ id: 'pass-1' }, { owner: 'family-tree', signal: c1.signal });
        h.workers[0].emitReady();
        const sent1 = h.workers[0].posted[0];
        c1.abort();
        await assert.rejects(p1, err => err.code === 'canceled');
        assert.equal(h.workers[0].destroyed, true, 'worker terminated immediately on abort');

        // Late reply to terminated worker cannot deliver.
        h.workers[0].emitResult(sent1.id, { stale: true }, 5);

        // Next request respawns worker; superseding an active worker job also terminates.
        const p2 = h.service.request({ id: 'focus-old' }, { owner: 'family-tree' });
        assert.equal(h.workers.length, 2);
        h.workers[1].emitReady();
        const p3 = h.service.request({ id: 'focus-new' }, { owner: 'family-tree' });
        await assert.rejects(p2, err => err.code === 'superseded');
        assert.equal(h.workers[1].destroyed, true);
        assert.equal(h.workers.length, 3);
        h.workers[2].emitReady();
        h.workers[2].emitResult(h.workers[2].posted[0].id, { ok: 'focus-new' }, 10);
        assert.deepEqual(await p3, { ok: 'focus-new' });
    }

    // 4. Pre-aborted signal, queued abort, and cancel between passes.
    {
        const h = createHarness();
        const pre = new AbortController();
        pre.abort();
        await assert.rejects(
            h.service.request({ id: 'pre' }, { owner: 'family-tree', signal: pre.signal }),
            err => err.code === 'canceled'
        );
        assert.equal(h.workers.length, 0);

        const qCtrl = new AbortController();
        const pActive = h.service.request({ id: 'active' }, { owner: 'family-tree' });
        const pQueued = h.service.request({ id: 'queued' }, { owner: 'other', signal: qCtrl.signal });
        qCtrl.abort();
        await assert.rejects(pQueued, err => err.code === 'canceled');
        assert.equal(h.service.state().queueLength, 0);
        h.workers[0].emitReady();
        h.workers[0].emitResult(h.workers[0].posted[0].id, { ok: 'active' }, 5);
        assert.deepEqual(await pActive, { ok: 'active' });
    }

    // 5. Worker startup failures (SecurityError, error event, handshake timeout) fall back to reusable frame.
    for (const mode of ['throw', 'error', 'timeout'])
    {
        const h = createHarness(mode === 'throw'
            ? { worker: () => ({ throwSync: Object.assign(new Error('blocked'), { name: 'SecurityError' }) }) }
            : {});
        const p1 = h.service.request({ id: 'fallback-1' }, { owner: 'family-tree' });
        if (mode === 'error')
        {
            assert.equal(h.workers.length, 1);
            h.workers[0].fail('Worker load blocked');
        }
        else if (mode === 'timeout')
        {
            assert.equal(h.workers.length, 1);
            assert.equal(h.fireTimer(500), true, 'handshake timeout fires');
        }
        assert.equal(h.frames.length, 1, `${mode}: switched to frame fallback`);
        const t = [];
        h.frames[0].emitReady({ bundleMs: 18, constructorMs: 4 });
        h.frames[0].emitResult(h.frames[0].posted[0].id, { ok: mode }, 12);
        assert.deepEqual(await p1, { ok: mode });

        // Subsequent job uses the same warm frame directly (does not retry blocked worker).
        const p2 = h.service.request({ id: 'fallback-2' }, { owner: 'family-tree', onTiming: v => t.push(v) });
        assert.equal(h.workers.length, mode === 'throw' ? 0 : 1);
        assert.equal(h.frames.length, 1);
        h.frames[0].emitResult(h.frames[0].posted[1].id, { ok: 'warm-frame' }, 7);
        assert.deepEqual(await p2, { ok: 'warm-frame' });
        assert.equal(t[0].transport, 'frame');
        assert.equal(t[0].startupMs, 0);
    }

    // 6. Frame mode cancel/supersede suppresses stale reply honestly and drains queued work on the same frame.
    {
        const h = createHarness({ canUseWorker: () => false });
        const timings = [];
        const p1 = h.service.request({ id: 'f1' }, { owner: 'family-tree', onTiming: v => timings.push(v) });
        h.frames[0].emitReady();
        const sent1 = h.frames[0].posted[0];

        const p2 = h.service.request({ id: 'f2' }, { owner: 'family-tree', onTiming: v => timings.push(v) });
        const b1 = h.service.request({ id: 'b1' }, { owner: 'board', onTiming: v => timings.push(v) });
        await assert.rejects(p1, err => err.code === 'superseded');
        assert.equal(h.frames[0].destroyed, false, 'reusable frame kept alive while synchronous job finishes');
        assert.equal(h.frames[0].posted.length, 1, 'f2 waits until f1 finishes');

        h.frames[0].emitResult(sent1.id, { stale: true }, 100);
        assert.equal(timings.length, 0, 'superseded frame timing suppressed');
        assert.equal(h.frames[0].posted.length, 2, 'f2 dispatched after f1 drained');
        h.frames[0].emitResult(h.frames[0].posted[1].id, { ok: 'f2' }, 11);
        assert.deepEqual(await p2, { ok: 'f2' });

        assert.equal(h.frames[0].posted.length, 3, 'board job runs after f2');
        h.frames[0].emitResult(h.frames[0].posted[2].id, { ok: 'b1' }, 6);
        assert.deepEqual(await b1, { ok: 'b1' });
        assert.equal(timings.length, 2);
    }

    // 7. Job timeout, malformed replies, bounded queue, and disposal recovery.
    {
        const h = createHarness({ maxQueueLength: 2, defaultTimeoutMs: 1200 });
        const pTimeout = h.service.request({ id: 'hang' }, { owner: 'family-tree' });
        h.workers[0].emitReady();
        assert.equal(h.fireTimer(1200), true, 'per-job timeout triggers');
        await assert.rejects(pTimeout, err => err.code === 'timeout');
        assert.equal(h.workers[0].destroyed, true);

        // Recovers cleanly with a new worker and rejects malformed/error replies with 'solver'.
        const pBad = h.service.request({ id: 'bad' }, { owner: 'family-tree' });
        h.workers[1].emitReady();
        h.workers[1].emitResult(h.workers[1].posted[0].id, [1, 2, 3]);
        await assert.rejects(pBad, err => err.code === 'solver');

        const pErr = h.service.request({ id: 'err' }, { owner: 'family-tree' });
        h.workers[1].emitErrorResult(h.workers[1].posted[1].id, 'Graph error');
        await assert.rejects(pErr, err => err.code === 'solver' && err.message === 'Graph error');

        // Bounded queue rejects excess owners.
        const a = h.service.request({ id: 'a' }, { owner: 'o1' });
        const b = h.service.request({ id: 'b' }, { owner: 'o2' });
        const c = h.service.request({ id: 'c' }, { owner: 'o3' });
        await assert.rejects(
            h.service.request({ id: 'overflow' }, { owner: 'o4' }),
            err => err.code === 'unavailable'
        );

        // Disposal rejects active & queued cleanly and allows later reuse.
        h.service.dispose();
        await Promise.all([
            assert.rejects(a, err => err.code === 'disposed'),
            assert.rejects(b, err => err.code === 'disposed'),
            assert.rejects(c, err => err.code === 'disposed')
        ]);
        assert.equal(h.workers[1].destroyed, true);

        const pAfterDispose = h.service.request({ id: 'fresh' }, { owner: 'o1' });
        assert.equal(h.workers.length, 3);
        h.workers[2].emitReady();
        h.workers[2].emitResult(h.workers[2].posted[0].id, { ok: 'fresh' }, 4);
        assert.deepEqual(await pAfterDispose, { ok: 'fresh' });
    }

    // 8. Canceled/superseded frame request with a missing reply recovers via drain timeout
    //    and does not stall subsequent queued requests; dispose clears drain timer.
    {
        const h = createHarness({ canUseWorker: () => false, defaultTimeoutMs: 1200 });
        const ctrl = new AbortController();
        const p1 = h.service.request({ id: 'hang-cancel' }, { owner: 'family-tree', signal: ctrl.signal });
        h.frames[0].emitReady();
        assert.equal(h.frames[0].posted.length, 1);

        h.advance(200);
        ctrl.abort();
        await assert.rejects(p1, err => err.code === 'canceled');

        const p2 = h.service.request({ id: 'queued-after-hang' }, { owner: 'family-tree' });
        assert.equal(h.frames.length, 1);
        assert.equal(h.frames[0].posted.length, 1, 'queued job waits while draining canceled frame solve');

        // Drain timer has remaining 1000 ms (1200 - 200) and destroys/recreates hung frame.
        assert.equal(h.fireTimer(1000), true, 'drain timeout fires after remaining budget');
        assert.equal(h.frames[0].destroyed, true, 'hung iframe destroyed when drain timeout expires');
        assert.equal(h.frames.length, 2, 'fresh iframe recreated for queued request');

        h.frames[1].emitReady();
        h.frames[1].emitResult(h.frames[1].posted[0].id, { ok: 'recovered' }, 14);
        assert.deepEqual(await p2, { ok: 'recovered' });

        // Disposal during an active drain timeout clears timers cleanly.
        const c2 = new AbortController();
        const p3 = h.service.request({ id: 'dispose-during-drain' }, { owner: 'family-tree', signal: c2.signal });
        c2.abort();
        await assert.rejects(p3, err => err.code === 'canceled');
        assert.equal(h.timers.size, 1, 'drain timer is active before dispose');
        h.service.dispose();
        assert.equal(h.timers.size, 0, 'dispose clears remaining drain timer');
    }

    // 9. defaultElkFrameTransport validates origin on http/https and retains '*' on file://
    //    (including Chromium's origin === 'file://' with opaque 'null' message origins).
    for (const [protocol, origin, eventOrigin, expectedTarget, rejectForeign] of [
        ['https:', 'https://geneograph.test', 'https://geneograph.test', 'https://geneograph.test', true],
        ['file:', 'null', 'null', '*', false],
        ['file:', 'file://', 'null', '*', false]
    ])
    {
        const listeners = {};
        const postedTargets = [];
        const received = [];
        const fakeContentWindow = {
            postMessage(payload, target) { postedTargets.push({ payload, target }); }
        };
        const fakeFrame = {
            hidden: false,
            title: '',
            src: '',
            contentWindow: fakeContentWindow,
            addEventListener(type, fn) { listeners[`frame:${type}`] = fn; },
            removeEventListener(type, fn) { if (listeners[`frame:${type}`] === fn) delete listeners[`frame:${type}`]; },
            remove() {}
        };
        const domCtx = vm.createContext({
            console,
            setTimeout,
            clearTimeout,
            window: {
                location: { protocol, origin },
                addEventListener(type, fn) { listeners[`win:${type}`] = fn; },
                removeEventListener(type, fn) { if (listeners[`win:${type}`] === fn) delete listeners[`win:${type}`]; }
            },
            document: {
                body: { append() {} },
                createElement() { return fakeFrame; }
            }
        });
        vm.runInContext(
            fs.readFileSync(path.join(__dirname, '../../src/shared/elk-layout-service.js'), 'utf8'),
            domCtx
        );
        const transport = domCtx.defaultElkFrameTransport({
            onMessage: data => received.push(data),
            onError() {}
        });
        transport.post({ type: 'layout-graph', id: 1, graph: {} });
        assert.equal(postedTargets[0].target, expectedTarget);

        listeners['win:message']({ source: fakeContentWindow, origin: 'https://evil.example', data: { type: 'layout-ready', evil: true } });
        assert.equal(received.length, rejectForeign ? 0 : 1);

        listeners['win:message']({ source: fakeContentWindow, origin: eventOrigin, data: { type: 'layout-ready' } });
        assert.equal(received.at(-1).type, 'layout-ready');
        transport.destroy();
    }

    await tick();
    console.log('Shared ELK layout service: handshake, correlation, supersede, cancel, fallback, timeout, queue and disposal passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
