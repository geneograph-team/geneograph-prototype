'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ELK = require('elkjs/lib/elk.bundled.js');
const { approvedTreeCases } = require('../family-tree/tree-cases.cjs');

const treeContext = vm.createContext({
    performance,
    t: value => value,
    translateText: value => value
});
for (const file of ['tree-elk-model.js', 'tree-geometry.js', 'tree-elk-layout.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree', file), 'utf8'), treeContext);

const serviceContext = vm.createContext({
    AbortController,
    AbortSignal,
    console,
    setTimeout,
    clearTimeout,
    globalThis: {}
});
vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../../src/shared/elk-layout-service.js'), 'utf8'),
    serviceContext
);

const workerDir = path.join(__dirname, '../../src/shared/elkjs');
const workerScript = new vm.Script(fs.readFileSync(path.join(workerDir, 'layout-worker.js'), 'utf8'), {
    filename: 'layout-worker.js'
});

// Simulates a dedicated browser Web Worker executing layout-worker.js without DOM globals.
function createRealWorkerTransport(callbacks)
{
    let terminated = false;
    const workerGlobals = {
        console,
        performance,
        setTimeout,
        clearTimeout,
        importScripts(scriptPath)
        {
            // Worker-relative resolution, as a browser does for importScripts.
            const resolved = path.resolve(workerDir, scriptPath);
            vm.runInContext(fs.readFileSync(resolved, 'utf8'), workerCtx, { filename: scriptPath });
        },
        postMessage(data)
        {
            if (terminated) return;
            const cloned = JSON.parse(JSON.stringify(data));
            setImmediate(() =>
            {
                if (!terminated) callbacks.onMessage(cloned);
            });
        }
    };
    const workerCtx = vm.createContext(workerGlobals);
    workerCtx.self = workerCtx;

    setImmediate(() =>
    {
        if (terminated) return;
        try { workerScript.runInContext(workerCtx); }
        catch (error) { callbacks.onError(String(error?.message || error)); }
    });

    return {
        kind: 'worker',
        post(message)
        {
            if (terminated) throw new Error('Worker terminated');
            // Structured-clone simulation deserializes inside the worker realm.
            const serialized = JSON.stringify(message);
            setImmediate(() =>
            {
                if (terminated) return;
                const cloned = vm.runInContext(`JSON.parse(${JSON.stringify(serialized)})`, workerCtx);
                workerCtx.self.onmessage?.({ data: cloned });
            });
        },
        destroy()
        {
            terminated = true;
        }
    };
}

function makeSyntheticBoardGraph(nodeCount, variant)
{
    const children = [];
    const edges = [];
    for (let i = 0; i < nodeCount; i++)
    {
        children.push({
            id: `n-${variant}-${i}`,
            width: i % 3 === 0 ? 220 : 180,
            height: i % 2 === 0 ? 84 : 64
        });
    }
    if (variant % 3 === 0)
    {
        // Connected multi-partner / branching graph.
        for (let i = 1; i < nodeCount; i++)
            edges.push({ id: `e-${variant}-${i}`, sources: [`n-${variant}-${Math.floor((i - 1) / 2)}`], targets: [`n-${variant}-${i}`] });
        if (nodeCount >= 4)
            edges.push({ id: `e-${variant}-extra`, sources: [`n-${variant}-1`], targets: [`n-${variant}-3`] });
    }
    else if (variant % 3 === 1)
    {
        // Disconnected forest components.
        for (let i = 0; i + 1 < nodeCount; i += 2)
            edges.push({ id: `e-${variant}-${i}`, sources: [`n-${variant}-${i}`], targets: [`n-${variant}-${i + 1}`] });
    }
    else
    {
        // Shared-partner / diamond convergence.
        for (let i = 2; i < nodeCount; i++)
        {
            edges.push({ id: `e-${variant}-a-${i}`, sources: [`n-${variant}-0`], targets: [`n-${variant}-${i}`] });
            if (i % 2 === 0) edges.push({ id: `e-${variant}-b-${i}`, sources: [`n-${variant}-1`], targets: [`n-${variant}-${i}`] });
        }
    }
    return {
        id: `board-${variant}`,
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': variant % 2 === 0 ? 'DOWN' : 'RIGHT',
            'elk.edgeRouting': 'ORTHOGONAL'
        },
        children,
        edges
    };
}

(async () =>
{
    let workerSpawns = 0;
    const service = serviceContext.createElkLayoutService({
        canUseWorker: () => true,
        createWorkerTransport(callbacks)
        {
            workerSpawns++;
            return createRealWorkerTransport(callbacks);
        }
    });

    const directSolver = new ELK();
    const fixtures = approvedTreeCases();
    const passTimings = [];

    // 1. Placement parity: service worker outputs match direct ELK byte-for-byte.
    for (const [name, [people, families]] of Object.entries(fixtures))
    {
        const model = treeContext.projectElkTreeOccurrences(
            people.map(person => ({ ...person, width: 154, height: 58 })),
            families
        );
        const cards = model.people.map(person => ({ ...person, width: 154, height: 58 }));
        for (const direction of ['DOWN', 'RIGHT'])
        {
            const directLayout = await treeContext.solveElkTree(
                cards, model.families, direction,
                graph => directSolver.layout(JSON.parse(JSON.stringify(graph)))
            );
            const serviceLayout = await treeContext.solveElkTree(
                cards, model.families, direction,
                graph => service.request(graph, {
                    owner: 'family-tree',
                    onTiming: timings => passTimings.push(timings)
                })
            );
            assert.deepEqual(serviceLayout.boxes, directLayout.boxes, `${name} ${direction}: boxes must match`);
            assert.deepEqual(serviceLayout.junctions, directLayout.junctions, `${name} ${direction}: junctions must match`);
            assert.deepEqual(serviceLayout.paths, directLayout.paths, `${name} ${direction}: paths must match`);
            assert.equal(serviceLayout.passes, directLayout.passes, `${name} ${direction}: passes must match`);
        }
    }

    assert.equal(workerSpawns, 1, 'one persistent worker reused across all Tree fixtures and passes');
    assert.ok(passTimings.length >= 4);
    assert.equal(passTimings[0].transport, 'worker');
    assert.ok(passTimings[0].bundleMs >= 0 && passTimings[0].constructorMs >= 0);
    assert.ok(passTimings.slice(1).every(t => t.startupMs === 0 && t.solverMs >= 0));

    // 2. Second consumer (Geneograph-like 2-20 node graphs) interleaved with Family Tree
    //    within the service's bounded concurrency queue (maxQueueLength = 4).
    const sizeSequence = [2, 3, 5, 8, 11, 14, 17, 20];
    for (let wave = 0; wave < sizeSequence.length; wave += 2)
    {
        const batch = [];
        const expected = [];
        for (let offset = 0; offset < 2; offset++)
        {
            const index = wave + offset;
            const boardGraph = makeSyntheticBoardGraph(sizeSequence[index], index);
            expected.push(boardGraph);
            batch.push(service.request(boardGraph, { owner: `geneograph-board-${index}` }));

            const treeGraph = makeSyntheticBoardGraph(4 + index, index + 20);
            expected.push(treeGraph);
            batch.push(service.request(treeGraph, { owner: `family-tree-${index}` }));
        }
        const results = await Promise.all(batch);
        results.forEach((layout, i) =>
        {
            const graph = expected[i];
            assert.equal(layout.id, graph.id);
            assert.equal(layout.children.length, graph.children.length);
            for (const child of layout.children)
            {
                assert.ok(Number.isFinite(child.x) && Number.isFinite(child.y));
                assert.ok(Number.isFinite(child.width) && Number.isFinite(child.height));
            }
        });
    }
    assert.equal(workerSpawns, 1, 'interleaved consumers reuse the same worker cleanly');

    service.dispose();
    console.log('ELK layout service parity & multi-consumer tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
