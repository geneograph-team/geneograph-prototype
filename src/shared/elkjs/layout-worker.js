const bundleStarted = performance.now();
importScripts('../../../node_modules/elkjs/lib/elk.bundled.js');
const constructorStarted = performance.now();
const solver = typeof ELK === 'function' ? new ELK() : null;
const readyTiming = {
    bundleMs: constructorStarted - bundleStarted,
    constructorMs: performance.now() - constructorStarted
};

// Reassign after constructing ELK because its worker bootstrap overrides self.onmessage.
self.onmessage = async event =>
{
    const data = event?.data;
    if (!data || data.type !== 'layout-graph') return;
    const { id, graph } = data;
    try
    {
        if (!solver) throw new Error('ELK bundle was unavailable');
        const started = performance.now();
        const layout = await solver.layout(graph);
        self.postMessage({ type: 'layout-result', id, layout, solverMs: performance.now() - started });
    }
    catch (error)
    {
        self.postMessage({ type: 'layout-result', id, error: String(error?.message || error) });
    }
};

self.postMessage({ type: 'layout-ready', ...readyTiming });
