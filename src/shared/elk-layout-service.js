const ELK_LAYOUT_ERROR_CODES = new Set([
    'canceled', 'superseded', 'timeout', 'unavailable', 'solver', 'disposed'
]);

class ElkLayoutError extends Error
{
    constructor(code, message)
    {
        super(message);
        this.name = 'ElkLayoutError';
        this.code = ELK_LAYOUT_ERROR_CODES.has(code) ? code : 'solver';
    }
}

function defaultElkWorkerTransport(callbacks)
{
    if (typeof Worker !== 'function')
        throw new ElkLayoutError('unavailable', 'Web Worker is unavailable');
    const worker = new Worker('vendor/elkjs-0.12.1/layout-worker.js');
    let destroyed = false;
    worker.onmessage = event =>
    {
        if (!destroyed) callbacks.onMessage(event?.data);
    };
    worker.onerror = event =>
    {
        if (!destroyed) callbacks.onError(event?.message || 'ELK worker failed');
    };
    worker.onmessageerror = () =>
    {
        if (!destroyed) callbacks.onError('ELK worker message error');
    };
    return {
        kind: 'worker',
        post(message)
        {
            if (destroyed) throw new Error('ELK worker is disposed');
            worker.postMessage(message);
        },
        destroy()
        {
            if (destroyed) return;
            destroyed = true;
            worker.onmessage = null;
            worker.onerror = null;
            worker.onmessageerror = null;
            worker.terminate();
        }
    };
}

function defaultElkFrameTransport(callbacks)
{
    if (typeof document === 'undefined' || !document.body)
        throw new ElkLayoutError('unavailable', 'Document body unavailable for local ELK frame');
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Local graph layout';
    const expectedOrigin = typeof window !== 'undefined'
        && (window.location?.protocol === 'http:' || window.location?.protocol === 'https:')
        && window.location.origin && window.location.origin !== 'null'
        ? window.location.origin : null;
    let destroyed = false;
    function onWindowMessage(event)
    {
        if (destroyed || !frame.contentWindow || event.source !== frame.contentWindow) return;
        if (expectedOrigin && event.origin !== expectedOrigin) return;
        callbacks.onMessage(event.data);
    }
    function onFrameError()
    {
        if (!destroyed) callbacks.onError('ELK layout frame failed to load');
    }
    window.addEventListener('message', onWindowMessage);
    frame.addEventListener('error', onFrameError);
    frame.src = 'vendor/elkjs-0.12.1/layout.html';
    document.body.append(frame);
    return {
        kind: 'frame',
        post(message)
        {
            if (destroyed || !frame.contentWindow) throw new Error('ELK frame is not connected');
            frame.contentWindow.postMessage(message, expectedOrigin || '*');
        },
        destroy()
        {
            if (destroyed) return;
            destroyed = true;
            window.removeEventListener('message', onWindowMessage);
            frame.removeEventListener('error', onFrameError);
            frame.remove();
        }
    };
}

function createElkLayoutService(options = {})
{
    const handshakeTimeoutMs = Number.isFinite(options.handshakeTimeoutMs) && options.handshakeTimeoutMs > 0
        ? options.handshakeTimeoutMs : 15000;
    const defaultTimeoutMs = Number.isFinite(options.defaultTimeoutMs) && options.defaultTimeoutMs > 0
        ? options.defaultTimeoutMs : 45000;
    const maxQueueLength = Number.isInteger(options.maxQueueLength) && options.maxQueueLength >= 0
        ? options.maxQueueLength : 4;
    const now = typeof options.now === 'function'
        ? options.now
        : () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
    const setTimer = typeof options.setTimer === 'function' ? options.setTimer : (fn, ms) => setTimeout(fn, ms);
    const clearTimer = typeof options.clearTimer === 'function' ? options.clearTimer : id => clearTimeout(id);
    const canUseWorker = typeof options.canUseWorker === 'function'
        ? options.canUseWorker
        : () => typeof Worker === 'function' && globalThis.location?.protocol !== 'file:';
    const createWorkerTransport = typeof options.createWorkerTransport === 'function'
        ? options.createWorkerTransport
        : defaultElkWorkerTransport;
    const createFrameTransport = typeof options.createFrameTransport === 'function'
        ? options.createFrameTransport
        : defaultElkFrameTransport;

    let nextJobId = 1;
    let context = null;
    let workerUnavailable = false;
    let activeJob = null;
    const queue = [];

    function sanitizeTimingValue(value)
    {
        return Number.isFinite(value) && value >= 0 ? value : null;
    }

    function detachAbort(job)
    {
        if (job?.signal && job.onAbort)
        {
            job.signal.removeEventListener('abort', job.onAbort);
            job.onAbort = null;
        }
    }

    function clearJobTimer(job)
    {
        if (job?.timer != null)
        {
            clearTimer(job.timer);
            job.timer = null;
        }
    }

    function settleJob(job, outcome, valueOrError)
    {
        if (!job || job.settled) return;
        job.settled = true;
        clearJobTimer(job);
        detachAbort(job);
        if (outcome === 'resolve') job.resolve(valueOrError);
        else job.reject(valueOrError);
    }

    function destroyContext()
    {
        const target = context;
        if (!target) return;
        context = null;
        if (target.handshakeTimer != null)
        {
            clearTimer(target.handshakeTimer);
            target.handshakeTimer = null;
        }
        try { target.transport?.destroy?.(); }
        catch (_error) {}
    }

    function emitTiming(job, replyAt, solverMs)
    {
        if (typeof job.onTiming !== 'function') return;
        const startup = job.usedWarmStartup ? 0 : sanitizeTimingValue(job.readyAt - job.becameActiveAt);
        const timings = {
            transport: job.transportKind,
            startupMs: startup ?? 0,
            bundleMs: job.usedWarmStartup ? 0 : (sanitizeTimingValue(job.bundleMs) ?? 0),
            constructorMs: job.usedWarmStartup ? 0 : (sanitizeTimingValue(job.constructorMs) ?? 0),
            queueMs: sanitizeTimingValue(job.becameActiveAt - job.enqueuedAt) ?? 0,
            postMs: sanitizeTimingValue(job.postDoneAt - job.postStartedAt) ?? 0,
            waitMs: sanitizeTimingValue(replyAt - job.postDoneAt) ?? 0,
            roundTripMs: sanitizeTimingValue(replyAt - job.becameActiveAt) ?? 0
        };
        const nativeMs = sanitizeTimingValue(solverMs);
        if (nativeMs !== null) timings.solverMs = nativeMs;
        try { job.onTiming(timings); }
        catch (_error) {}
    }

    function failAllPending(error)
    {
        if (activeJob)
        {
            const job = activeJob;
            activeJob = null;
            clearJobTimer(job);
            settleJob(job, 'reject', error);
        }
        while (queue.length)
        {
            const queued = queue.shift();
            settleJob(queued, 'reject', error);
        }
    }

    function handleContextFailure(target, reason)
    {
        if (context !== target) return;
        const wasReady = target.ready;
        const wasWorker = target.kind === 'worker';
        destroyContext();
        if (!wasReady && wasWorker)
        {
            workerUnavailable = true;
            if (activeJob && !activeJob.posted)
            {
                if (activeJob.settled)
                {
                    clearJobTimer(activeJob);
                    activeJob = null;
                    pump();
                    return;
                }
                if (ensureContext()) return;
            }
        }
        if (activeJob)
        {
            const job = activeJob;
            activeJob = null;
            clearJobTimer(job);
            settleJob(job, 'reject', new ElkLayoutError(wasReady ? 'solver' : 'unavailable', reason));
        }
        if (!wasReady) failAllPending(new ElkLayoutError('unavailable', reason));
        else pump();
    }

    function handleMessage(target, data)
    {
        if (context !== target || !data || typeof data !== 'object') return;
        if (data.type === 'layout-ready')
        {
            if (target.ready) return;
            target.ready = true;
            if (target.handshakeTimer != null)
            {
                clearTimer(target.handshakeTimer);
                target.handshakeTimer = null;
            }
            target.readyAt = now();
            target.bundleMs = sanitizeTimingValue(data.bundleMs) ?? 0;
            target.constructorMs = sanitizeTimingValue(data.constructorMs) ?? 0;
            dispatchActive();
            return;
        }
        if (data.type !== 'layout-result') return;
        if (!activeJob || !activeJob.posted || data.id !== activeJob.id) return;
        const replyAt = now();
        const job = activeJob;
        activeJob = null;
        if (job.settled)
        {
            clearJobTimer(job);
            pump();
            return;
        }
        if (typeof data.error === 'string' && data.error)
        {
            settleJob(job, 'reject', new ElkLayoutError('solver', data.error));
            pump();
            return;
        }
        if (!data.layout || typeof data.layout !== 'object' || Array.isArray(data.layout))
        {
            settleJob(job, 'reject', new ElkLayoutError('solver', 'Malformed ELK layout reply'));
            pump();
            return;
        }
        emitTiming(job, replyAt, data.solverMs);
        settleJob(job, 'resolve', data.layout);
        pump();
    }

    function startContext(kind)
    {
        const target = {
            kind,
            transport: null,
            ready: false,
            startupReported: false,
            startedAt: now(),
            readyAt: 0,
            bundleMs: 0,
            constructorMs: 0,
            handshakeTimer: null
        };
        context = target;
        target.handshakeTimer = setTimer(() =>
        {
            handleContextFailure(target, 'ELK layout startup timed out');
        }, handshakeTimeoutMs);
        try
        {
            const factory = kind === 'worker' ? createWorkerTransport : createFrameTransport;
            target.transport = factory({
                onMessage: data => handleMessage(target, data),
                onError: message => handleContextFailure(target, message || 'ELK layout transport failed')
            });
            return true;
        }
        catch (error)
        {
            if (context === target)
            {
                destroyContext();
                if (kind === 'worker')
                {
                    workerUnavailable = true;
                    return startContext('frame');
                }
            }
            failAllPending(error instanceof ElkLayoutError
                ? error
                : new ElkLayoutError('unavailable', String(error?.message || error)));
            return false;
        }
    }

    function ensureContext()
    {
        if (context) return true;
        if (!workerUnavailable && canUseWorker()) return startContext('worker');
        workerUnavailable = true;
        return startContext('frame');
    }

    function cancelOrSupersedeActive(code, message)
    {
        const job = activeJob;
        if (!job) return;
        settleJob(job, 'reject', new ElkLayoutError(code, message));
        if (!job.posted || context?.kind !== 'frame')
        {
            if (context?.kind === 'worker' && job.posted) destroyContext();
            activeJob = null;
            pump();
            return;
        }
        // In frame mode with a posted solve, wait for the synchronous frame reply to finish
        // and discard it before dispatching queued work so we do not claim false interruption,
        // while keeping a bounded drain timeout so a missing reply cannot wedge the queue.
        const remaining = Math.max(1, job.timeoutMs - Math.max(0, now() - job.postDoneAt));
        job.timer = setTimer(() =>
        {
            if (activeJob !== job) return;
            activeJob = null;
            destroyContext();
            pump();
        }, remaining);
    }

    function dispatchActive()
    {
        const job = activeJob;
        if (!job || job.settled || job.posted || !context?.ready) return;
        job.posted = true;
        job.transportKind = context.kind;
        if (!context.startupReported)
        {
            context.startupReported = true;
            job.usedWarmStartup = false;
            job.readyAt = context.readyAt;
            job.bundleMs = context.bundleMs;
            job.constructorMs = context.constructorMs;
        }
        else
        {
            job.usedWarmStartup = true;
        }
        job.postStartedAt = now();
        try
        {
            context.transport.post({ type: 'layout-graph', id: job.id, graph: job.graph });
        }
        catch (error)
        {
            activeJob = null;
            destroyContext();
            settleJob(job, 'reject', new ElkLayoutError('solver', String(error?.message || error)));
            pump();
            return;
        }
        job.postDoneAt = now();
        job.timer = setTimer(() =>
        {
            if (activeJob !== job) return;
            activeJob = null;
            destroyContext();
            settleJob(job, 'reject', new ElkLayoutError('timeout', 'ELK layout timed out'));
            pump();
        }, job.timeoutMs);
    }

    function pump()
    {
        if (activeJob)
        {
            if (context?.ready && !activeJob.posted && !activeJob.settled) dispatchActive();
            return;
        }
        while (queue.length)
        {
            const next = queue.shift();
            if (next.settled) continue;
            if (next.signal?.aborted)
            {
                settleJob(next, 'reject', new ElkLayoutError('canceled', 'ELK layout canceled'));
                continue;
            }
            activeJob = next;
            next.becameActiveAt = now();
            if (!ensureContext()) return;
            if (context?.ready) dispatchActive();
            return;
        }
    }

    function request(graph, requestOptions = {})
    {
        const owner = typeof requestOptions.owner === 'string' && requestOptions.owner ? requestOptions.owner : 'default';
        const signal = requestOptions.signal || null;
        const timeoutMs = Number.isFinite(requestOptions.timeoutMs) && requestOptions.timeoutMs > 0
            ? requestOptions.timeoutMs : defaultTimeoutMs;
        const onTiming = typeof requestOptions.onTiming === 'function' ? requestOptions.onTiming : null;

        if (!graph || typeof graph !== 'object')
            return Promise.reject(new ElkLayoutError('solver', 'ELK layout graph must be an object'));
        if (signal?.aborted)
            return Promise.reject(new ElkLayoutError('canceled', 'ELK layout canceled'));

        for (let i = queue.length - 1; i >= 0; i--)
        {
            if (queue[i].owner === owner)
            {
                const [stale] = queue.splice(i, 1);
                settleJob(stale, 'reject', new ElkLayoutError('superseded', 'ELK layout superseded'));
            }
        }
        if (activeJob && !activeJob.settled && activeJob.owner === owner)
            cancelOrSupersedeActive('superseded', 'ELK layout superseded');

        if (activeJob && queue.length >= maxQueueLength)
            return Promise.reject(new ElkLayoutError('unavailable', 'ELK layout queue is full'));

        return new Promise((resolve, reject) =>
        {
            const job = {
                id: nextJobId++,
                owner,
                graph,
                signal,
                timeoutMs,
                onTiming,
                enqueuedAt: now(),
                becameActiveAt: 0,
                readyAt: 0,
                postStartedAt: 0,
                postDoneAt: 0,
                bundleMs: 0,
                constructorMs: 0,
                transportKind: 'frame',
                usedWarmStartup: false,
                posted: false,
                settled: false,
                timer: null,
                onAbort: null,
                resolve,
                reject
            };
            if (signal && typeof signal.addEventListener === 'function')
            {
                job.onAbort = () =>
                {
                    if (job.settled) return;
                    if (activeJob === job)
                    {
                        cancelOrSupersedeActive('canceled', 'ELK layout canceled');
                        return;
                    }
                    const index = queue.indexOf(job);
                    if (index !== -1) queue.splice(index, 1);
                    settleJob(job, 'reject', new ElkLayoutError('canceled', 'ELK layout canceled'));
                };
                signal.addEventListener('abort', job.onAbort, { once: true });
            }
            queue.push(job);
            pump();
        });
    }

    function dispose()
    {
        destroyContext();
        failAllPending(new ElkLayoutError('disposed', 'ELK layout service disposed'));
    }

    return Object.freeze({
        request,
        dispose,
        state: () => ({
            transport: context?.kind || null,
            ready: Boolean(context?.ready),
            activeOwner: activeJob && !activeJob.settled ? activeJob.owner : null,
            queueLength: queue.length,
            workerUnavailable
        })
    });
}

const defaultElkLayoutService = createElkLayoutService();

function requestElkLayout(graph, options)
{
    return defaultElkLayoutService.request(graph, options);
}

function disposeElkLayoutService()
{
    defaultElkLayoutService.dispose();
}
