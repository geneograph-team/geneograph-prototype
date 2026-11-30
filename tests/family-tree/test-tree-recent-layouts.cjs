'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const metrics = { status: '', passes: -1 };
const validProjects = new Map([['p1', { id: 'p1' }], ['p2', { id: 'p2' }]]);
const sandbox = vm.createContext({
    AbortController, AbortSignal,
    TREE_GEOMETRY: { cardWidth: 300 }, state: { activeModule: 'Family Tree' },
    genealogyDateSortValue: value => value,
    currentFamilyTreeProjectId: () => project,
    validProjectById: id => validProjects.get(id) || null,
    renderFamilyTree() {},
    console: { warn() {} },
    treePerf: {
        cache(trace, status) { if (trace) { trace.cache = status; metrics.status = status; } },
        measure(_trace, _stage, fn) { return fn(); },
        count(_trace, key, value) { if (key === 'passes') metrics.passes = value; },
        finish() {}
    }
});
let project = 'p1', solves = 0, pending;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/core/project-read-model.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-elk-layout.js'), 'utf8'), sandbox);
sandbox.setProjectReadModelActive('p1');
sandbox.prepareElkTreeInput = p => ({ people: [{ id: p.focusPersonId }], families: [], focusId: p.focusPersonId });
sandbox.solveElkTree = (people, _families, direction) =>
{
    solves++;
    const id = people[0].id;
    return new Promise((resolve, reject) =>
    {
        pending = { id, resolve: (overrides = {}) => resolve({ id, direction, underpasses: [], passes: id === 'a' ? 2 : 1, ...overrides }), reject };
    });
};
sandbox.adaptElkTreeLayout = (_model, geometry, projection) => ({ geometry, name: projection.people[0].name });
const request = () => vm.runInContext('treeElkRequest', sandbox);
const size = () => vm.runInContext('treeElkRecentLayouts.size', sandbox);
const tick = () => new Promise(resolve => setImmediate(resolve));
const view = { orientation: 'vertical', ancestorGenerations: 7, descendantGenerations: 3, showCousins: true };
const projection = (id, name = id, gender = 'unknown') => ({
    focusPersonId: id, people: [{ id, name, gender }], families: [],
    branchRoles: { parentPresenceByPerson: new Map(), focusActionPersonIds: new Set() }
});
const open = (id, name, gender) => sandbox.treeElkLayoutForProjection(project, projection(id, name, gender), view, {});

async function complete(id, name, gender)
{
    assert.equal(open(id, name, gender), null);
    assert.equal(metrics.status, 'miss');
    await tick();
    assert.equal(pending.id, id);
    pending.resolve();
    await tick();
    return request().geometry;
}

(async () =>
{
    const a = await complete('a');
    await complete('b');
    assert.equal(open('a', 'fresh').geometry, a);
    assert.equal(open('a', 'fresh').name, 'fresh');
    assert.equal(metrics.status, 'hit');
    assert.equal(metrics.passes, 0);
    assert.equal(solves, 2);

    for (const id of ['c', 'd', 'e', 'f', 'g', 'h', 'i']) await complete(id);
    assert.equal(size(), 8);
    assert.equal(open('a').geometry, a);
    await complete('b');
    assert.equal(size(), 8);

    view.orientation = 'horizontal';
    const horizontal = await complete('a');
    assert.equal(horizontal.direction, 'RIGHT');
    view.orientation = 'vertical';
    assert.equal(open('a').geometry, a);
    await complete('a', 'edited', 'female');
    assert.equal(open('a').geometry, a);

    open('late');
    await tick();
    const lateSignal = request().abort.signal;
    assert.equal(lateSignal.aborted, false);
    const abandoned = pending;
    assert.equal(open('a').geometry, a);
    assert.equal(lateSignal.aborted, true, 'superseding Tree request aborts its AbortSignal');
    abandoned.resolve();
    await tick();
    assert.equal(request().geometry, a);
    assert.equal(open('late'), null);
    await tick();
    pending.reject(new Error('test layout failure'));
    await tick();
    assert.equal(request().error, true);
    assert.equal(open('a').geometry, a);
    assert.equal(open('late'), null);
    await tick();
    pending.resolve();
    await tick();

    project = 'p2';
    const b = await complete('a');
    assert.notEqual(b, a);
    assert.equal(size(), 1);
    view.ancestorGenerations = 8;
    await complete('a');
    view.ancestorGenerations = 7;
    assert.equal(open('a').geometry, b);
    view.ancestryExpansion = new Map([['a', 'path']]);
    await complete('a');
    const changed = projection('a');
    changed.branchRoles.focusActionPersonIds.add('a');
    assert.equal(sandbox.treeElkLayoutForProjection(project, changed, view, {}), null);
    await tick();
    pending.resolve({ underpasses: undefined });
    await tick();
    assert.equal(open('a').geometry.underpasses.length, 0);
    assert.equal(sandbox.treeElkLayoutForProjection(project, changed, view, {}), null);
    await tick();
    pending.resolve();
    await tick();
    const changedFamily = { ...changed, families: [{ id: 'f', left: 'a', right: '', children: [], recordedChildCount: 1 }] };
    assert.equal(sandbox.treeElkLayoutForProjection(project, changedFamily, view, {}), null);
    await tick();
    pending.resolve();
    await tick();
    changedFamily.families[0].recordedChildCount = 2;
    assert.equal(sandbox.treeElkLayoutForProjection(project, changedFamily, view, {}), null);
    await tick();
    pending.resolve();
    await tick();
    changedFamily.branchRoles.recordedParentFamilyCountByPerson = new Map([['a', 1]]);
    assert.equal(sandbox.treeElkLayoutForProjection(project, changedFamily, view, {}), null);
    await tick();
    pending.resolve();
    await tick();
    const chronological = { ...changed, people: [...changed.people, { id: 'c', birthFact: 2 }, { id: 'd' }],
        families: [{ id: 'f', left: 'a', right: '', children: ['c', 'd'] }] };
    assert.equal(sandbox.treeElkLayoutForProjection(project, chronological, view, {}), null);
    await tick();
    pending.resolve();
    await tick();
    const orderedGeometry = request().geometry;
    chronological.people[1].birthFact = 1;
    assert.equal(sandbox.treeElkLayoutForProjection(project, chronological, view, {}).geometry, orderedGeometry);
    chronological.people[2].birthFact = .5;
    assert.equal(sandbox.treeElkLayoutForProjection(project, chronological, view, {}), null);
    await tick();
    const lateModule = pending;
    sandbox.disposeTreeElkLayout();
    lateModule.resolve();
    await tick();
    assert.equal(size(), 0);
    assert.equal(request(), null);

    // Same-project cross-module retention: retainRecent:true cancels active request
    // while keeping completed geometry for return with zero solves and fresh facts.
    const navGeom = await complete('nav-a', 'Before Nav');
    const solvesBeforeNav = solves;
    sandbox.disposeTreeElkLayout({ retainRecent: true });
    assert.equal(request(), null);
    assert.equal(size(), 1);
    const navHit = open('nav-a', 'Updated While Away');
    assert.equal(navHit.geometry, navGeom);
    assert.equal(navHit.name, 'Updated While Away');
    assert.equal(metrics.status, 'hit');
    assert.equal(metrics.passes, 0);
    assert.equal(solves, solvesBeforeNav);

    // Project read-model disposal (switch, close, same-ID replacement, import staging/rollback)
    // clears recent layouts and bumps generation so late async replies cannot insert.
    open('stale-after-gen');
    await tick();
    const staleGenReply = pending;
    sandbox.disposeProjectReadModel();
    sandbox.setProjectReadModelActive(project);
    assert.equal(size(), 0, 'disposeProjectReadModel clears retained Tree layouts');
    assert.equal(request(), null);
    staleGenReply.resolve();
    await tick();
    assert.equal(size(), 0, 'late reply from disposed generation must not re-enter cache');

    // Same-ID project replacement creates a new project object reference, bumping generation & evicting cache.
    const replacedGeom = await complete('replace-check');
    assert.equal(size(), 1);
    validProjects.set(project, { id: project });
    sandbox.setProjectReadModelActive(project);
    assert.equal(size(), 0, 'same-ID replacement evicts prior project geometry');
    assert.notEqual(open('replace-check'), replacedGeom);
    await tick();
    pending.resolve();
    await tick();
    assert.equal(size(), 1);

    // Clear via withoutProjectReadModelRetention (import staging/rollback) also clears Tree layout cache.
    sandbox.withoutProjectReadModelRetention(() => {});
    sandbox.setProjectReadModelActive(project);
    assert.equal(size(), 0, 'import staging/rollback clears retained Tree layouts');

    // GEDCOM commit starts the imported tree layout inside withoutProjectReadModelRetention
    // (generation === null) and activates retention immediately afterward: keep the in-flight
    // request alive, adopt the new generation, cache on completion, and avoid duplicate solves.
    project = 'p1';
    sandbox.setProjectReadModelActive('p1');
    await complete('before-import');
    assert.equal(size(), 1);
    sandbox.withoutProjectReadModelRetention(() =>
    {
        assert.equal(size(), 0, 'entering withoutProjectReadModelRetention clears prior project cache');
        project = 'p2';
        assert.equal(open('imported-root'), null);
    });
    sandbox.setProjectReadModelActive('p2');
    assert.notEqual(request(), null, 'setProjectReadModelActive from null must not cancel newly started import layout');
    await tick();
    const solvesBeforeCommitResolve = solves;
    pending.resolve();
    await tick();
    assert.equal(size(), 1, 'resolved import layout adopts new project generation and populates cache');
    const importedHit = open('imported-root');
    assert.ok(importedHit?.geometry);
    assert.equal(metrics.status, 'hit');
    assert.equal(solves, solvesBeforeCommitResolve, 're-rendering after adopting generation must not trigger a duplicate solve');
    open('rollback-check');
    await tick();
    const rollbackPending = pending;
    sandbox.disposeProjectReadModel();
    assert.equal(size(), 0, 'rollback/close disposal still clears recent layouts');
    assert.equal(request(), null, 'rollback/close disposal still cancels active request');
    rollbackPending.resolve();
    await tick();
    assert.equal(size(), 0);
    sandbox.setProjectReadModelActive('p2');

    // Cumulative node budget (~12,000 nodes max across retained entries, keeping at least 1 newest entry).
    sandbox.prepareElkTreeInput = p => ({
        people: Array.from({ length: p.sizeHint || 1 }, (_, i) => ({ id: `${p.focusPersonId}-${i}` })),
        families: [],
        focusId: `${p.focusPersonId}-0`
    });
    const openLarge = async (id, sizeHint) =>
    {
        const p = { focusPersonId: id, sizeHint, people: [{ id, name: id, gender: 'unknown' }], families: [],
            branchRoles: { parentPresenceByPerson: new Map(), focusActionPersonIds: new Set() } };
        assert.equal(sandbox.treeElkLayoutForProjection(project, p, view, {}), null);
        await tick();
        pending.resolve();
        await tick();
    };
    await openLarge('big-1', 7000);
    assert.equal(size(), 1);
    await openLarge('big-2', 7000);
    assert.equal(size(), 1, 'cumulative node budget evicts older large entries while keeping newest');

    console.log('Recent Tree layout LRU, cross-module retention, generation disposal, node budget, failure and cancellation passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
