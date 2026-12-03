'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('elkjs');

const elkInstance = new ELK();
const realElkRequest = async (graph, options = {}) =>
{
    if (options.signal?.aborted) throw new Error('Aborted');
    return elkInstance.layout(JSON.parse(JSON.stringify(graph)));
};

const layoutSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-layout.js'), 'utf8');
const sharedCtx = vm.createContext({
    Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, performance,
    GENEO_WORLD_LIMIT: 1000000,
    requestElkLayout: realElkRequest
});
vm.runInContext(layoutSrc, sharedCtx);
const GENEO_LAYOUT_BATCH_MARGIN = vm.runInContext('GENEO_LAYOUT_BATCH_MARGIN', sharedCtx);
const {
    geneoBoardContentBounds,
    geneoPlaceBatchOutsideBounds,
    geneoPackLayoutRectangles,
    geneoExtractBoardFamilyGraph,
    geneoCanOrganizeSelection,
    geneoExtractCanonicalFamilyUnits,
    geneoPlanBoardFamilyLayout,
    geneoPlanDistributeGrid,
    geneoPlanSyncRelativeLayout
} = sharedCtx;

function rectsOverlap(a, b, margin = 0)
{
    return a.x < b.x + b.width + margin
        && a.x + a.width + margin > b.x
        && a.y < b.y + b.height + margin
        && a.y + a.height + margin > b.y;
}

function assertNoOverlaps(rects, label, margin = 1)
{
    for (let i = 0; i < rects.length; i++)
    {
        for (let j = i + 1; j < rects.length; j++)
        {
            assert.equal(rectsOverlap(rects[i], rects[j], margin), false,
                `${label}: ${rects[i].id} overlaps ${rects[j].id}`);
        }
    }
}

async function testElkFamilyLayouts()
{
    // 1. Multi-generation couple + 2 children + multi-partner half-sibling + parentless siblings + isolated card (20 cards total)
    const t0 = performance.now();
    const cards = Array.from({ length: 20 }, (_, i) => ({
        id: `n-${i}`,
        type: 'person',
        width: i % 3 === 0 ? 240 : 220,
        height: i % 2 === 0 ? 110 : 96
    }));
    const units = [
        // Component 1 (9 cards): Grandparents (0,1)->(2), (2,3)->(4,5), (2,6)->(7), (4,8)->()
        { id: 'f1', partnerNodeIds: ['n-0', 'n-1'], childNodeIds: ['n-2'] },
        { id: 'f2', partnerNodeIds: ['n-2', 'n-3'], childNodeIds: ['n-4', 'n-5'] },
        { id: 'f3', partnerNodeIds: ['n-2', 'n-6'], childNodeIds: ['n-7'] },
        { id: 'f4', partnerNodeIds: ['n-4', 'n-8'], childNodeIds: [] },
        // Component 2 (4 cards): Single parent (9)->(10,11,12)
        { id: 'f5', partnerNodeIds: ['n-9'], childNodeIds: ['n-10', 'n-11', 'n-12'] },
        // Component 3 (3 cards): Parentless siblings (13,14,15)
        { id: 'f6', partnerNodeIds: [], childNodeIds: [], siblingNodeIds: ['n-13', 'n-14', 'n-15'] }
        // Remaining 4 cards (n-16..n-19): isolated
    ];
    const plan = await geneoPlanBoardFamilyLayout({
        personNodes: cards,
        familyUnits: units,
        originX: 100,
        originY: 80,
        snapToGrid: true,
        elkRequest: realElkRequest
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(plan.positions.size, 20);
    const placed = cards.map(c => ({ ...c, ...plan.positions.get(c.id) }));
    for (const item of placed)
    {
        assert.ok(Number.isFinite(item.x) && Number.isFinite(item.y), 'Finite coordinates');
        assert.equal(item.x % 20, 0, 'Snapped X');
        assert.equal(item.y % 20, 0, 'Snapped Y');
    }
    assertNoOverlaps(placed, '20-card mixed ELK batch');

    const byId = new Map(placed.map(p => [p.id, p]));
    // Generations: grandparents above n-2, n-2 above n-4 & n-7, partners share row
    assert.ok(Math.abs(byId.get('n-0').y - byId.get('n-1').y) <= 20, 'Partners share generation Y');
    assert.ok(byId.get('n-0').y + byId.get('n-0').height < byId.get('n-2').y, 'Parents above child');
    assert.ok(byId.get('n-2').y + byId.get('n-2').height < byId.get('n-4').y, 'Generation 2 above Gen 3 (partner B)');
    assert.ok(byId.get('n-2').y + byId.get('n-2').height < byId.get('n-7').y, 'Generation 2 above Gen 3 (partner C)');
    assert.ok(byId.get('n-9').y + byId.get('n-9').height < byId.get('n-10').y, 'Single parent above child');
    assert.ok(Math.abs(byId.get('n-13').y - byId.get('n-14').y) <= 20, 'Parentless siblings share Y');
    assert.ok(elapsedMs < 3000, `Real ELK 20-node mixed batch fast (${elapsedMs.toFixed(1)} ms)`);
    console.log(`Real ELK 20-card mixed layout passed in ${elapsedMs.toFixed(1)} ms (${plan.width}x${plan.height}).`);
}

function testGlobalBoundsAndGridAndEligibility()
{
    // Conservative enclosing bounds including visible drawings and ignoring hidden items.
    const diagram = {
        nodes: [
            { id: 'v1', type: 'person', personId: 'bp1', x: 50, y: 100, width: 220, height: 100, visible: true },
            { id: 'v2', type: 'drawing', x: 50, y: 100, width: 100, height: 100, points: [{ x: 0, y: 0 }, { x: 400, y: 260 }], visible: true },
            { id: 'hidden', type: 'note', x: 5000, y: 5000, width: 200, height: 200, visible: false }
        ],
        families: [
            { id: 'fam1', partnerIds: ['bp1', 'bp2'], children: [] }
        ],
        connections: [
            { id: 'c1', kind: 'family-partner', familyId: 'fam1', source: { nodeId: 'v1' }, target: { nodeId: 'v3' }, route: { mode: 'manual', waypoints: [{ x: 1, y: 2 }] } }
        ]
    };
    const origDraw = sharedCtx.geneoDrawingWorldPoints;
    sharedCtx.geneoDrawingWorldPoints = node => node.points ? node.points.map(p => ({ x: node.x + p.x, y: node.y + p.y })) : null;
    try
    {
        const bounds = geneoBoardContentBounds(diagram);
        assert.deepEqual(JSON.parse(JSON.stringify(bounds)), { left: 50, top: 100, right: 450, bottom: 360 });
        const emptyOrigin = geneoPlaceBatchOutsideBounds(500, 300, null, false);
        assert.deepEqual(JSON.parse(JSON.stringify(emptyOrigin)), { x: -250, y: -150 });
        const populatedOrigin = geneoPlaceBatchOutsideBounds(500, 300, bounds, false);
        assert.ok(populatedOrigin.x >= bounds.right + GENEO_LAYOUT_BATCH_MARGIN || populatedOrigin.y >= bounds.bottom + GENEO_LAYOUT_BATCH_MARGIN,
            'New batch placed strictly outside existing bounds with margin');
    }
    finally
    {
        sharedCtx.geneoDrawingWorldPoints = origDraw;
    }

    // Distribute grid: panels/groups move as units without overlap.
    const roots = [
        { id: 'panel-1', type: 'panel', x: 0, y: 0, width: 320, height: 240 },
        { id: 'note-1', type: 'note', x: 10, y: 20, width: 180, height: 120 },
        { id: 'shape-1', type: 'shape', x: 30, y: 10, width: 140, height: 140 },
        { id: 'note-2', type: 'note', x: 25, y: 50, width: 220, height: 90 }
    ];
    const origGroup = sharedCtx.geneoObjectGroupNodes;
    sharedCtx.geneoObjectGroupNodes = ids => ids[0] === 'panel-1'
        ? [roots[0], { id: 'child-1', x: 40, y: 40, width: 200, height: 100 }]
        : [roots.find(r => r.id === ids[0])];
    try
    {
        const deltas = geneoPlanDistributeGrid(roots, { canvas: { snapToGrid: false } });
        assert.equal(deltas.size, 4);
        const arranged = roots.map(r =>
        {
            const d = deltas.get(r.id);
            return { id: r.id, x: r.x + d.dx, y: r.y + d.dy, width: r.width, height: r.height };
        });
        assertNoOverlaps(arranged, 'Distribute grid units');
    }
    finally
    {
        sharedCtx.geneoObjectGroupNodes = origGroup;
    }

    // Organize eligibility rules.
    const personA = { id: 'nA', type: 'person', personId: 'bp1', x: 0, y: 0, width: 220, height: 100, locked: false };
    const personB = { id: 'nB', type: 'person', personId: 'bp2', x: 0, y: 0, width: 220, height: 100, locked: false };
    const personC = { id: 'nC', type: 'person', personId: 'bp3', x: 0, y: 0, width: 220, height: 100, locked: false };
    const personLocked = { id: 'nL', type: 'person', personId: 'bp2', x: 0, y: 0, width: 220, height: 100, locked: true };
    const boardDiag = {
        families: [{ id: 'f1', partnerIds: ['bp1', 'bp2'], children: [] }],
        connections: [{ id: 'c1', kind: 'family-partner', familyId: 'f1', source: { nodeId: 'nA' }, target: { nodeId: 'nB' } }]
    };
    assert.equal(geneoCanOrganizeSelection([personA], boardDiag), false, 'Single card ineligible');
    assert.equal(geneoCanOrganizeSelection([personA, personC], boardDiag), false, 'Unconnected cards ineligible');
    assert.equal(geneoCanOrganizeSelection([personA, personLocked], boardDiag), false, 'Locked partner ineligible');
    assert.equal(geneoCanOrganizeSelection([personA, personB], boardDiag), true, 'Connected unlocked pair eligible');
    assert.equal(geneoCanOrganizeSelection([personA, personB, personC], boardDiag), true, 'Mixed connected+isolated eligible');
}

async function testAddToCanvasAndOrganizeAndSyncEndToEnd()
{
    const layoutSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-layout.js'), 'utf8');
    const transferSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-tree-transfer.js'), 'utf8');
    const controlsSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-controls.js'), 'utf8');

    const board = {
        id: 'b1',
        projectId: 'p1',
        title: 'Test Board',
        modifiedAt: '2026-01-01T00:00:00.000Z',
        diagram: {
            canvas: { snapToGrid: false },
            people: [{ id: 'bp-1', treePersonId: 't1', names: { first: 'Existing', last: 'One' }, gender: 'female' }],
            nodes: [{ id: 'n-existing', type: 'person', personId: 'bp-1', x: 100, y: 100, width: 220, height: 100, visible: true, locked: false, order: 1 }],
            families: [],
            connections: [],
            layers: []
        }
    };

    let historyCount = 0;
    let idSeq = 1;
    let refreshedNodes = null;
    const context = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, JSON, structuredClone,
        GENEO_WORLD_LIMIT: 1000000,
        state: { currentProjectId: 'p1', language: 'en' },
        main: { querySelectorAll: () => [], addEventListener() {} },
        document: { querySelectorAll: () => [] },
        t: v => v,
        escapeHtml: v => String(v),
        currentProjectId: () => 'p1',
        createRuntimeId: prefix => `${prefix}-${++idSeq}`,
        requestElkLayout: realElkRequest,
        sampleData: {
            people: [
                { id: 't1', projectId: 'p1', names: { first: 'Existing', last: 'One' }, gender: 'female' },
                { id: 't2', projectId: 'p1', names: { first: 'Spouse', last: 'Two' }, gender: 'male' },
                { id: 't3', projectId: 'p1', names: { first: 'Child', last: 'One' }, gender: 'female' }
            ],
            families: [
                {
                    id: 'tf1',
                    projectId: 'p1',
                    partnerAId: 't1',
                    partnerBId: 't2',
                    childIds: ['t3'],
                    relationshipType: 'Unknown relationship',
                    relationshipStatus: 'unknown',
                    events: []
                }
            ],
            boards: [board]
        },
        getPerson: id => context.sampleData.people.find(p => p.id === id) || null,
        getGeneographBoard: id => context.sampleData.boards.find(b => b.id === id) || null,
        selectedGeneographBoard: () => board,
        selectedGeneographDiagram: () => board.diagram,
        getGeneographNode: id => board.diagram.nodes.find(n => n.id === id) || null,
        geneoBoardRepresentationForTreePerson: treeId =>
        {
            const bp = board.diagram.people.find(p => p.treePersonId === treeId) || null;
            const node = bp ? board.diagram.nodes.find(n => n.type === 'person' && n.personId === bp.id) || null : null;
            return { person: bp, node };
        },
        createGeneographLinkedBoardPerson: treePerson => ({
            id: `bp-${++idSeq}`,
            treePersonId: treePerson.id,
            names: { ...treePerson.names },
            gender: treePerson.gender
        }),
        createGeneographPersonNodeForBoardPerson: (bp, { position } = {}) => ({
            id: `n-${++idSeq}`,
            type: 'person',
            personId: bp.id,
            x: position?.x || 0,
            y: position?.y || 0,
            width: 220,
            height: 100,
            visible: true,
            locked: false,
            order: ++idSeq
        }),
        geneoNodeEffectiveVisible: node => node.visible !== false,
        geneoNodeEffectiveLocked: node => Boolean(node.locked),
        geneoNodeHasSelectedAncestor: () => false,
        geneoBulkArrangeRoots: nodes => nodes.filter(node => !node.locked),
        geneoObjectGroupNodes: ids => board.diagram.nodes.filter(n => ids.includes(n.id)),
        geneoConnectionReferenceNodes: ref => ref?.nodeId ? board.diagram.nodes.filter(n => n.id === ref.nodeId) : [],
        geneoCreateConnection: (kind, source, target, familyId) => ({
            id: `conn-${++idSeq}`,
            kind,
            familyId,
            source,
            target,
            visible: true,
            style: {},
            route: { mode: 'auto', waypoints: [] }
        }),
        geneoBoardParentageValue: type => String(type || 'unknown').toLowerCase(),
        parentChildRelationshipType: () => 'Biological',
        familyPartnerIds: f => [f.partnerAId, f.partnerBId].filter(Boolean),
        closeModal() {},
        navigateToProjectModule() {},
        openGeneographBoard() {},
        geneoPushHistory() { historyCount++; },
        touchGeneographBoard() {},
        setGeneographNodeSelection() {},
        renderGeneographEditorPreserveCenter() {},
        geneoNodeCenter: n => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 }),
        showToast() {},
        refreshGeneographNodesRetained(moved) { refreshedNodes = moved; }
    });

    vm.runInContext(layoutSrc, context);
    vm.runInContext(transferSrc, context);
    vm.runInContext(controlsSrc, context);

    // 1. Add to canvas with existing anchor t1 + new t2 (spouse) + t3 (child)
    vm.runInContext('geneoBoardChooserDraft = { projectId: "p1", personIds: ["t1", "t2", "t3"] };', context);
    await context.geneoAddPeopleToBoard('b1');

    assert.equal(historyCount, 1, 'Single history commit');
    assert.equal(board.diagram.nodes.length, 3, 'Existing + 2 added');
    const existingNode = board.diagram.nodes.find(n => n.id === 'n-existing');
    assert.equal(existingNode.x, 100);
    assert.equal(existingNode.y, 100, 'Existing card never moved');
    const addedNodes = board.diagram.nodes.filter(n => n.id !== 'n-existing');
    assertNoOverlaps(board.diagram.nodes, 'Add to canvas all cards');
    assert.ok(addedNodes.every(n =>
        n.x >= 100 + 220 + GENEO_LAYOUT_BATCH_MARGIN || n.y >= 100 + 100 + GENEO_LAYOUT_BATCH_MARGIN),
        'Added batch placed outside existing bounds');
    assert.equal(board.diagram.families.length, 1);
    assert.equal(board.diagram.families[0].events.length, 0, 'No invented marriage event');
    assert.ok(board.diagram.connections.some(c => c.kind === 'family-partner'), 'Partner link created');
    assert.ok(board.diagram.connections.some(c => c.kind === 'family-child'), 'Child link created');

    // Repeat Add to canvas is idempotent
    historyCount = 0;
    vm.runInContext('geneoBoardChooserDraft = { projectId: "p1", personIds: ["t1", "t2", "t3"] };', context);
    await context.geneoAddPeopleToBoard('b1');
    assert.equal(historyCount, 0, 'Repeated add with all present pushes no history');
    assert.equal(board.diagram.nodes.length, 3, 'No duplicate cards');
    assert.equal(board.diagram.connections.length, 2, 'No duplicate connections');

    // 2. Bulk Organize with internal manual route reset vs external manual route preserved
    const externalNote = { id: 'note-ext', type: 'note', x: 50, y: 600, width: 180, height: 80, visible: true, locked: false };
    board.diagram.nodes.push(externalNote);
    board.diagram.connections[0].route = { mode: 'manual', waypoints: [{ x: 111, y: 222 }] };
    const extConn = {
        id: 'conn-ext',
        kind: 'visual',
        source: { nodeId: 'n-existing' },
        target: { nodeId: 'note-ext' },
        visible: true,
        style: {},
        route: { mode: 'manual', waypoints: [{ x: 333, y: 444 }] }
    };
    board.diagram.connections.push(extConn);

    historyCount = 0;
    const personNodesOnly = board.diagram.nodes.filter(n => n.type === 'person');
    await context.geneoApplyOrganizeSelection(personNodesOnly);
    assert.equal(historyCount, 1, 'Organize commits single history');
    assert.equal(externalNote.x, 50);
    assert.equal(externalNote.y, 600, 'Unselected non-person untouched');
    assertNoOverlaps(personNodesOnly, 'Organized person cards');
    assert.deepEqual(board.diagram.connections[0].route.mode, 'auto', 'Internal connection route reset to auto');
    assert.deepEqual(Array.from(board.diagram.connections[0].route.waypoints), [], 'Internal waypoints cleared');
    assert.equal(extConn.route.mode, 'manual', 'External connection route preserved');
    assert.equal(extConn.route.waypoints[0].x, 333, 'External waypoints preserved');

    // 3. Sync relative layout: keeps fixed anchors and avoids obstacles, falls back safely on error
    const anchor = { id: 'anc-1', type: 'person', x: 500, y: 500, width: 220, height: 100, visible: true };
    const relSpouse = { id: 'rel-1', type: 'person', width: 220, height: 100 };
    const relChild = { id: 'rel-2', type: 'person', width: 220, height: 100 };
    const obstacle = { id: 'obs-1', type: 'note', x: 800, y: 500, width: 220, height: 100, visible: true };
    const syncPos = await geneoPlanSyncRelativeLayout({
        newNodes: [relSpouse, relChild],
        anchorNodes: [anchor],
        familyUnits: [{ id: 'sf1', partnerNodeIds: ['anc-1', 'rel-1'], childNodeIds: ['rel-2'] }],
        existingObstacles: [anchor, obstacle],
        snapToGrid: true,
        elkRequest: realElkRequest
    });
    assert.equal(syncPos.size, 2);
    const syncRects = [
        anchor,
        obstacle,
        { ...relSpouse, ...syncPos.get('rel-1') },
        { ...relChild, ...syncPos.get('rel-2') }
    ];
    assertNoOverlaps(syncRects, 'Sync relative layout avoids anchor and obstacle');

    const failedSync = await geneoPlanSyncRelativeLayout({
        newNodes: [relSpouse, relChild],
        anchorNodes: [anchor],
        familyUnits: [{ id: 'sf1', partnerNodeIds: ['anc-1', 'rel-1'], childNodeIds: ['rel-2'] }],
        existingObstacles: [anchor, obstacle],
        elkRequest: async () => { throw new Error('Simulated ELK failure'); }
    });
    assert.equal(failedSync, null, 'Sync relative layout returns null cleanly on solver error');
    console.log('Add to canvas, Bulk Arrange, and Sync relative layout end-to-end tests passed.');
}

async function testUniformPartnerSpacingOnGrid()
{
    const cardSize = { width: 360, height: 160 };
    const cards = ['gp1', 'gp2', 'nik', 'mar', 'sib', 'sib_p', 'ch1', 'ch2', 'ch3', 'ch4']
        .map(id => ({ id, type: 'person', ...cardSize }));
    const units = [
        { id: 'u1', partnerNodeIds: ['gp1', 'gp2'], childNodeIds: ['nik', 'sib'] },
        { id: 'u2', partnerNodeIds: ['nik', 'mar'], childNodeIds: ['ch1', 'ch2'] },
        { id: 'u3', partnerNodeIds: ['sib', 'sib_p'], childNodeIds: ['ch3', 'ch4'] }
    ];
    const plan = await geneoPlanBoardFamilyLayout({
        personNodes: cards,
        familyUnits: units,
        originX: 100,
        originY: 80,
        snapToGrid: true,
        elkRequest: realElkRequest
    });

    assert.equal(plan.positions.size, cards.length);
    const placed = cards.map(c => ({ ...c, ...plan.positions.get(c.id) }));
    for (const item of placed)
    {
        assert.equal(item.x % 20, 0, `${item.id}.x snapped to 20px grid`);
        assert.equal(item.y % 20, 0, `${item.id}.y snapped to 20px grid`);
    }
    assertNoOverlaps(placed, '360x160 3-generation multi-couple grid layout');

    const rows = new Map();
    for (const item of placed)
    {
        if (!rows.has(item.y)) rows.set(item.y, []);
        rows.get(item.y).push(item);
    }
    assert.equal(rows.size, 3, 'Three distinct generation rows');
    const sortedRowYs = [...rows.keys()].sort((a, b) => a - b);
    for (let i = 1; i < sortedRowYs.length; i++)
    {
        const vGap = sortedRowYs[i] - (sortedRowYs[i - 1] + cardSize.height);
        assert.equal((vGap / 2) % 20, 0, `Vertical generation gap ${vGap}px centers cleanly on 20px grid`);
    }
    for (const [rowY, rowItems] of rows)
    {
        rowItems.sort((a, b) => a.x - b.x);
        for (let i = 1; i < rowItems.length; i++)
        {
            const gap = rowItems[i].x - (rowItems[i - 1].x + rowItems[i - 1].width);
            assert.equal(gap, 80, `Row y=${rowY} gap between ${rowItems[i - 1].id} and ${rowItems[i].id} is uniformly 80px`);
            assert.equal((gap / 2) % 20, 0, `Partner/sibling gap midpoint centers on 20px grid`);
        }
    }
    console.log('Uniform 80px partner/sibling grid spacing regression test passed.');
}

Promise.resolve()
    .then(testElkFamilyLayouts)
    .then(testGlobalBoundsAndGridAndEligibility)
    .then(testAddToCanvasAndOrganizeAndSyncEndToEnd)
    .then(testUniformPartnerSpacingOnGrid)
    .catch(err =>
    {
        console.error(err);
        process.exitCode = 1;
    });
