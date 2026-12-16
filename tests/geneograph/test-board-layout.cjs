'use strict';

const geneographFiles = require('./geneograph-files.cjs');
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
    geneoValidateLayoutPlacement,
    geneoPackLayoutRectangles,
    geneoExtractBoardFamilyGraph,
    geneoCanOrganizeSelection,
    geneoExtractCanonicalFamilyUnits,
    geneoNormalizeAutomaticConnectionPorts,
    geneoPlanBoardFamilyLayout,
    geneoPlanDistributeGrid,
    geneoPlanSyncRelativeLayout
} = sharedCtx;

// Sets the shared Add to canvas draft as the chooser does for People.
const peopleDraft = ids => `geneoBoardChooserDraft = (() => { const items = geneoPeopleTransferItems(${JSON.stringify(ids)}); return { projectId: items.projectId, items, ids: items.ids }; })();`;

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
    // Conservative enclosing bounds including drawings, hidden items, and manual waypoints.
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
            { id: 'c1', kind: 'family-partner', familyId: 'fam1', source: { nodeId: 'v1' }, target: { nodeId: 'v3' }, route: { mode: 'manual', waypoints: [{ x: 10, y: 20 }] } }
        ]
    };
    const origDraw = sharedCtx.geneoDrawingWorldPoints;
    sharedCtx.geneoDrawingWorldPoints = node => node.points ? node.points.map(p => ({ x: node.x + p.x, y: node.y + p.y })) : null;
    try
    {
        const bounds = geneoBoardContentBounds(diagram);
        assert.deepEqual(JSON.parse(JSON.stringify(bounds)), { left: 10, top: 20, right: 5200, bottom: 5200 });
        const emptyOrigin = geneoPlaceBatchOutsideBounds(500, 300, null, false);
        assert.deepEqual(JSON.parse(JSON.stringify(emptyOrigin)), { x: -250, y: -150 });
        const populatedOrigin = geneoPlaceBatchOutsideBounds(500, 300, bounds, false);
        assert.ok(populatedOrigin.x >= bounds.right + GENEO_LAYOUT_BATCH_MARGIN || populatedOrigin.y >= bounds.bottom + GENEO_LAYOUT_BATCH_MARGIN,
            'New batch placed strictly outside existing bounds with margin');

        // Exact review repro: bottom-right corner near +1,000,000 must pick a clear side (left/top), never clamp into existing bounds!
        const cornerBounds = { left: 990000, top: 999000, right: 1000000, bottom: 1000000 };
        const cornerPos = geneoPlaceBatchOutsideBounds(500, 300, cornerBounds, true);
        assert.ok(cornerPos, 'Finds feasible clear side near bottom-right world limit');
        assert.equal(geneoValidateLayoutPlacement([{
            id: 'batch',
            left: cornerPos.x,
            top: cornerPos.y,
            right: cornerPos.x + 500,
            bottom: cornerPos.y + 300
        }], { existingBounds: cornerBounds, existingClearance: GENEO_LAYOUT_BATCH_MARGIN }).valid, true,
        'Snapped batch near world limit stays disjoint by >= batch margin');

        // Test remaining corners/limits (left-top limit & right-top limit) and totally blocked world limit.
        const topLeftCorner = { left: -1000000, top: -1000000, right: -990000, bottom: -999000 };
        const tlPos = geneoPlaceBatchOutsideBounds(500, 300, topLeftCorner, true);
        assert.ok(tlPos && (tlPos.x >= topLeftCorner.right + GENEO_LAYOUT_BATCH_MARGIN || tlPos.y >= topLeftCorner.bottom + GENEO_LAYOUT_BATCH_MARGIN),
            'Top-left corner picks right/bottom without overlap');

        const fullWorld = { left: -1000000, top: -1000000, right: 1000000, bottom: 1000000 };
        assert.equal(geneoPlaceBatchOutsideBounds(500, 300, fullWorld, true), null,
            'Full world returns null cleanly without clamping into existing objects');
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
    const controlsSrc = geneographFiles.source('controls');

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

    let shownNodes = [];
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
        fitGeneographViewport({ nodes }) { shownNodes = nodes; },
        geneoNodeCenter: n => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 }),
        showToast() {},
        geneoToast() {},
        refreshGeneographNodesRetained(moved) { refreshedNodes = moved; }
    });

    vm.runInContext(layoutSrc, context);
    vm.runInContext(transferSrc, context);
    vm.runInContext(controlsSrc, context);

    // 1. Add to canvas with existing anchor t1 + new t2 (spouse) + t3 (child)
    vm.runInContext(peopleDraft(["t1", "t2", "t3"]), context);
    await context.geneoAddItemsToBoard('b1');

    assert.equal(historyCount, 1, 'Single history commit');
    assert.equal(board.diagram.nodes.length, 3, 'Existing + 2 added');
    const existingNode = board.diagram.nodes.find(n => n.id === 'n-existing');
    assert.equal(existingNode.x, 100);
    assert.equal(existingNode.y, 100, 'Existing card never moved');
    const addedNodes = board.diagram.nodes.filter(n => n.id !== 'n-existing');
    assert.equal(shownNodes.map(node => node.id).sort().join(), addedNodes.map(node => node.id).sort().join(), 'The added cards are brought into view');
    assertNoOverlaps(board.diagram.nodes, 'Add to canvas all cards');
    const gap = 80; // the partner and card gap of the layout
    const clearOfExisting = n => n.x >= 100 + 220 + gap || n.x + n.width <= 100 - gap
        || n.y >= 100 + 100 + gap || n.y + n.height <= 100 - gap;
    assert.ok(addedNodes.every(clearOfExisting), 'Added relatives keep clear of the existing card');
    assert.ok(addedNodes.every(n => Math.abs(n.x - 100) <= 1000 && Math.abs(n.y - 100) <= 1000),
        'Relatives of an existing card are placed beside it');
    assert.equal(board.diagram.families.length, 1);
    assert.equal(board.diagram.families[0].events.length, 0, 'No invented marriage event');
    assert.ok(board.diagram.connections.some(c => c.kind === 'family-partner'), 'Partner link created');
    assert.ok(board.diagram.connections.some(c => c.kind === 'family-child'), 'Child link created');

    // Repeat Add to canvas is idempotent
    historyCount = 0;
    vm.runInContext(peopleDraft(["t1", "t2", "t3"]), context);
    await context.geneoAddItemsToBoard('b1');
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
    const syncOutcome = await geneoPlanSyncRelativeLayout({
        newNodes: [relSpouse, relChild],
        anchorNodes: [anchor],
        familyUnits: [{ id: 'sf1', partnerNodeIds: ['anc-1', 'rel-1'], childNodeIds: ['rel-2'] }],
        existingObstacles: [anchor, obstacle],
        snapToGrid: true,
        elkRequest: realElkRequest
    });
    assert.equal(syncOutcome.status, 'ok');
    const syncPos = syncOutcome.positions;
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
    assert.deepEqual(JSON.parse(JSON.stringify(failedSync)), { status: 'solver-error', positions: null },
        'Sync relative layout returns structured solver-error outcome');
    // A partner added by Sync stands beside the person, on the side of the
    // couple's children already on the board, and a second partner opposite.
    {
        const father = { id: 'sp-father', type: 'person', x: 0, y: 0, width: 220, height: 100, visible: true };
        const leftChild = { id: 'sp-left', type: 'person', x: -240, y: 300, width: 220, height: 100, visible: true };
        const rightChild = { id: 'sp-right', type: 'person', x: 240, y: 300, width: 220, height: 100, visible: true };
        const first = { id: 'sp-first', type: 'person', width: 220, height: 100 };
        const second = { id: 'sp-second', type: 'person', width: 220, height: 100 };
        const outcome = await geneoPlanSyncRelativeLayout({
            newNodes: [first, second],
            anchorNodes: [father, leftChild, rightChild],
            familyUnits: [{ id: 'sp1', partnerNodeIds: ['sp-father', 'sp-first'], childNodeIds: ['sp-left'] },
                { id: 'sp2', partnerNodeIds: ['sp-father', 'sp-second'], childNodeIds: ['sp-right'] }],
            existingObstacles: [father, leftChild, rightChild],
            snapToGrid: true,
            elkRequest: realElkRequest
        });
        assert.equal(JSON.stringify(outcome.positions.get('sp-first')), '{"x":-300,"y":0}', 'Partner stands left, above her child');
        assert.equal(JSON.stringify(outcome.positions.get('sp-second')), '{"x":300,"y":0}', 'Second partner stands on the other side');
    }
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

async function testSynthetic120PersonRoutingAndOrganizeAndSiblingsAndAtomicity()
{
    const coreSrc = geneographFiles.source('editor-core');
    const transferSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-tree-transfer.js'), 'utf8');
    const controlsSrc = geneographFiles.source('controls');
    const reviewSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-tree-review-model.js'), 'utf8');
    const section = require('./source-section.cjs');
    const transferCore = transferSrc.slice(transferSrc.indexOf('let geneoBoardChooserDraft'), transferSrc.indexOf('async function geneoPreparePeopleTransfer'));

    // 1. 120-person interconnected synthetic genealogy graph + actual board routing + 3-spouse detour check.
    const people = [];
    const families = [];
    let pid = 1;
    const mkP = (gender = 'male') => { const id = `p-${pid++}`; people.push({ id, projectId: 'p1', names: { first: id, last: 'Test' }, gender }); return id; };
    const mkF = (pA, pB, children) => families.push({ id: `fam-${families.length + 1}`, projectId: 'p1', partnerAId: pA, partnerBId: pB, childIds: children, relationshipType: 'Married', relationshipStatus: 'active', events: [] });

    // Create two multi-generation trees (~50 each) + 2-spouse & 3-spouse hubs + parentless siblings + isolated nodes = 120 people.
    for (let lineage = 0; lineage < 2; lineage++)
    {
        const g1a = mkP('male'), g1b = mkP('female');
        const g2 = Array.from({ length: 4 }, (_, i) => mkP(i % 2 ? 'female' : 'male'));
        mkF(g1a, g1b, g2);
        for (const child of g2)
        {
            const sp = mkP('female');
            const kids = Array.from({ length: 3 }, () => mkP('male'));
            mkF(child, sp, kids);
            for (const gc of kids)
            {
                const sp2 = mkP('female');
                const gg = [mkP('male'), mkP('female')];
                mkF(gc, sp2, gg);
            }
        }
    }
    // 3-spouse hub (forces non-adjacent 3rd spouse -> tests obstacle-aware partner detour!)
    const hub = mkP('male'), spA = mkP('female'), spB = mkP('female'), spC = mkP('female');
    mkF(hub, spA, [mkP('male')]);
    mkF(hub, spB, [mkP('female')]);
    mkF(hub, spC, [mkP('male')]);
    // Parentless sibling family (3 siblings)
    mkF(null, null, [mkP('male'), mkP('female'), mkP('male')]);
    while (people.length < 120) mkP('unknown');

    const diagram = { people: [], nodes: [], families: [], connections: [], canvas: { snapToGrid: true } };
    let seq = 1;
    const ctx = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, JSON, structuredClone, AbortController,
        GENEO_WORLD_LIMIT: 1000000, GENEO_GRID_SIZE: 20, GENEO_TOP_ROUTE_CLEARANCE: 28,
        sampleData: { people, families, boards: [] },
        requestElkLayout: realElkRequest,
        createRuntimeId: p => `${p}-${++seq}`,
        snapGeneographCoordinate: v => Math.round(v / 20) * 20,
        familyPartnerIds: f => [f.partnerAId, f.partnerBId].filter(Boolean),
        parentChildRelationshipType: () => 'Biological',
        geneoBoardParentageValue: v => String(v || 'unknown').toLowerCase(),
        geneoCreateConnection: (kind, source, target, familyId) => ({ id: `c-${++seq}`, kind, source, target, familyId, visible: true, route: { mode: 'auto', waypoints: [] } }),
        geneoEffectiveConnectionStyle: () => ({ line: { color: '#000', opacity: 100, enabled: true }, width: 2, pattern: 'solid', cornerRadius: 0 }),
        geneoConnectionEffectiveVisible: () => true,
        selectedGeneographDiagram: () => diagram,
        getGeneographNode: id => diagram.nodes.find(n => n.id === id) || null,
        getGeneographFamily: id => diagram.families.find(f => f.id === id) || null,
        geneoConnectionReferenceNodes: ref =>
        {
            if (ref?.nodeId) return [diagram.nodes.find(n => n.id === ref.nodeId)].filter(Boolean);
            if (ref?.familyId)
            {
                const f = diagram.families.find(item => item.id === ref.familyId);
                return (f?.partnerIds || []).map(pid => diagram.nodes.find(n => n.personId === pid)).filter(Boolean);
            }
            return [];
        }
    });
    vm.runInContext(layoutSrc, ctx);
    vm.runInContext(transferCore, ctx);
    vm.runInContext(section(coreSrc, 'geneoCanvasPointForNode', 'geneoDrawingWorldPoints'), ctx);

    const combined = new Map();
    const treeByNode = new Map();
    const newTreeIds = new Set();
    people.forEach((p, idx) =>
    {
        const bp = { id: `bp-${idx}`, treePersonId: p.id, names: { ...p.names }, gender: p.gender };
        const node = { id: `n-${idx}`, type: 'person', personId: bp.id, x: 0, y: 0, width: 236, height: 112, visible: true, locked: false };
        diagram.people.push(bp);
        diagram.nodes.push(node);
        treeByNode.set(node.id, p.id);
        combined.set(p.id, { person: bp, node });
        newTreeIds.add(p.id);
    });
    const units120 = ctx.geneoExtractCanonicalFamilyUnits(treeByNode, 'p1');
    const t0 = performance.now();
    const plan120 = await ctx.geneoPlanBoardFamilyLayout({ personNodes: diagram.nodes, familyUnits: units120, snapToGrid: true, elkRequest: realElkRequest });
    const ms120 = performance.now() - t0;
    for (const node of diagram.nodes) { const pt = plan120.positions.get(node.id); node.x = pt.x; node.y = pt.y; }
    const rel120 = ctx.geneoTransferResolveCanonicalConnections(diagram, 'p1', combined, newTreeIds);
    diagram.families.push(...rel120.plannedFamilies);
    diagram.connections.push(...rel120.plannedConnections);

    assertNoOverlaps(diagram.nodes, 'Synthetic 120-person graph');
    const sibConns = diagram.connections.filter(c => c.kind === 'family-sibling');
    assert.equal(sibConns.length, 2, 'Parentless 3-sibling group preserves 2 sibling chain edges');
    const sibFamilies = diagram.families.filter(f => f.partnerIds.length === 0 && f.relationshipType === 'Sibling relationship');
    assert.equal(sibFamilies.length, 1, 'Parentless sibling family record created cleanly without inventing parents');

    // Verify ZERO connector-through-card intersections across all connections using actual board router!
    const busBy = ctx.geneoFamilyChildBusGroups(diagram);
    for (const conn of diagram.connections)
    {
        const eps = new Set(ctx.geneoConnectionReferenceNodes(conn.source).concat(ctx.geneoConnectionReferenceNodes(conn.target)).map(n => n.id));
        for (const node of diagram.nodes)
        {
            if (eps.has(node.id)) continue;
            const rect = { left: node.x + 1, top: node.y + 1, right: node.x + node.width - 1, bottom: node.y + node.height - 1 };
            assert.equal(ctx.geneoConnectionIntersectsRect(conn, rect, busBy), false,
                `Connector ${conn.id} (${conn.kind}) must not cut through unrelated card ${node.id}`);
        }
    }
    // Verify 3-spouse star actually detoured cleanly when third spouse wasn't adjacent
    const hubNode = combined.get(hub).node;
    const spCPartnerConn = diagram.connections.find(c => c.kind === 'family-partner'
        && ((c.source.nodeId === hubNode.id && c.target.nodeId === combined.get(spC).node.id)
            || (c.target.nodeId === hubNode.id && c.source.nodeId === combined.get(spC).node.id)));
    assert.ok(spCPartnerConn, 'Third spouse partner connection exists');
    assert.ok(ctx.geneoConnectionPoints(spCPartnerConn, busBy).length >= 2);
    console.log(`Synthetic 120-person ELK + obstacle-aware routing passed in ${ms120.toFixed(1)} ms (0 overlaps, 0 cuts).`);

    // 2. Sibling transfer: mixed parent-present & parent-absent families never conflate, repeated add idempotent.
    const repeatRel = ctx.geneoTransferResolveCanonicalConnections(diagram, 'p1', combined, newTreeIds);
    assert.equal(repeatRel.plannedFamilies.length, 0, 'Repeat sibling/family resolution creates no duplicate families');
    assert.equal(repeatRel.plannedConnections.length, 0, 'Repeat sibling/family resolution creates no duplicate connections');

    // Distinct recorded families can share children; neither subset matching
    // nor an existing sibling edge proves the same family identity.
    {
        const separate = { families: [], connections: [] };
        const ids = ['sib-a', 'sib-b', 'sib-c'];
        const map = new Map(ids.map((id, i) => [id, {
            person: { id }, node: { id: 'node-' + id, x: i * 300, y: 0 }
        }]));
        const overlap = [
            { id: 'overlap-one', projectId: 'p1', partnerAId: 'absent-one', childIds: ids.slice(0, 2) },
            { id: 'overlap-two', projectId: 'p1', partnerAId: 'absent-two', childIds: ids }
        ];
        families.push(...overlap);
        try
        {
            ctx.parentChildRelationshipType = f => f.id === 'overlap-two' ? 'Adoptive' : 'Biological';
            const plan = ctx.geneoTransferResolveCanonicalConnections(separate, 'p1', map, new Set(ids));
            assert.equal(plan.plannedFamilies.length, 2, 'Overlapping families remain distinct');
            assert.deepEqual(Array.from(plan.plannedFamilies[0].children, child => child.parentageType), ['biological', 'biological']);
            assert.deepEqual(Array.from(plan.plannedFamilies[1].children, child => child.parentageType), ['adoptive', 'adoptive', 'adoptive']);
            assert.equal(new Set(plan.plannedConnections.map(c => [c.source.nodeId, c.target.nodeId].sort().join('|'))).size,
                plan.plannedConnections.length, 'Alternative pairs avoid unnecessary duplicate strokes');
            separate.families.push(...plan.plannedFamilies);
            separate.connections.push(...plan.plannedConnections);
            map.get('sib-a').node.x = 900;
            const repeated = ctx.geneoTransferResolveCanonicalConnections(separate, 'p1', map, new Set(ids));
            assert.equal(repeated.plannedFamilies.length + repeated.plannedConnections.length + repeated.familyUpdates.length, 0,
                'Reordered cards do not create duplicate family edges');
        }
        finally
        {
            families.splice(-overlap.length);
            ctx.parentChildRelationshipType = () => 'Biological';
        }
    }

    // Children of one parent by two absent partners stay in two families.
    {
        const board = { families: [], connections: [] };
        const ids = ['half-father', 'half-a', 'half-b'];
        const map = new Map(ids.map((id, i) => [id, { person: { id }, node: { id: 'node-' + id, x: i * 300, y: i ? 300 : 0 } }]));
        const halves = [
            { id: 'half-one', projectId: 'p1', partnerAId: 'half-father', partnerBId: 'absent-mother-one', childIds: ['half-a'] },
            { id: 'half-two', projectId: 'p1', partnerAId: 'half-father', partnerBId: 'absent-mother-two', childIds: ['half-b'] }
        ];
        families.push(...halves);
        try
        {
            const plan = ctx.geneoTransferResolveCanonicalConnections(board, 'p1', map, new Set(ids));
            assert.equal(JSON.stringify(plan.plannedFamilies.map(family => family.children.map(child => child.personId))),
                '[["half-a"],["half-b"]]', 'Half-siblings keep one board family per recorded family');
            board.families.push(...plan.plannedFamilies);
            board.connections.push(...plan.plannedConnections);
            const repeated = ctx.geneoTransferResolveCanonicalConnections(board, 'p1', map, new Set(ids));
            assert.equal(repeated.plannedFamilies.length + repeated.plannedConnections.length + repeated.familyUpdates.length, 0,
                'Repeat add reuses each one-parent family');
        }
        finally { families.splice(-halves.length); }
    }

    // Bus admission must account for child branches, not only the horizontal
    // rail. An authored rail is preserved and its computed path matches it.
    {
        const saved = { nodes: diagram.nodes, connections: diagram.connections, families: diagram.families };
        const parent = { id: 'bus-parent', type: 'person', x: 0, y: 0, width: 100, height: 100 };
        const first = { id: 'bus-first', type: 'person', x: 0, y: 400, width: 100, height: 100 };
        const second = { id: 'bus-second', type: 'person', x: 300, y: 400, width: 100, height: 100 };
        const blocker = { id: 'bus-blocker', type: 'person', x: 320, y: 240, width: 60, height: 150 };
        const connections = [first, second].map((node, i) => ({
            id: 'bus-' + i, kind: 'family-child', familyId: 'bus-family',
            source: { nodeId: parent.id, port: 'bottom' }, target: { nodeId: node.id, port: 'top' },
            route: { mode: 'auto', waypoints: [] }
        }));
        Object.assign(diagram, { nodes: [parent, first, second], connections, families: [] });
        try
        {
            const clear = ctx.geneoFamilyChildBusGroups(diagram);
            assert.equal(clear.buses.length, 1, 'Unobstructed branches share a bus');
            diagram.nodes.push(blocker);
            const blocked = ctx.geneoFamilyChildBusGroups(diagram);
            assert.equal(blocked.buses.length, 0, 'Blocked child branch disqualifies the shared bus');
            connections[0].route.railY = 200;
            const authored = ctx.geneoFamilyChildBusGroups(diagram);
            assert.equal(authored.buses.length, 1, 'Explicit rail is preserved');
            const points = ctx.geneoConnectionPoints(connections[1], authored);
            assert.equal(points.length, 4);
            assert.equal(points[1].y, authored.buses[0].railY);
            assert.equal(points[2].y, authored.buses[0].railY, 'Computed route uses actual published rail');
        }
        finally { Object.assign(diagram, saved); }
    }

    // Rails of different families on one generation row take separate lanes;
    // a lower-ranked connector into the same port ends on the people line.
    {
        const saved = { nodes: diagram.nodes, connections: diagram.connections, families: diagram.families };
        const card = (id, x, y) => ({ id, type: 'person', x, y, width: 100, height: 100 });
        const nodes = [card('lane-p1', 0, 0), card('lane-a1', -200, 400), card('lane-a2', 200, 400),
            card('lane-p2', 260, 0), card('lane-b1', 60, 400), card('lane-b2', 460, 400), card('lane-note', -200, -300)];
        const child = (id, familyId, parent, target) => ({ id, kind: 'family-child', familyId,
            source: { nodeId: parent, port: 'bottom' }, target: { nodeId: target, port: 'top' },
            route: { mode: 'auto', waypoints: [] } });
        const connections = [child('lane-a1c', 'fam-a', 'lane-p1', 'lane-a1'), child('lane-a2c', 'fam-a', 'lane-p1', 'lane-a2'),
            child('lane-b1c', 'fam-b', 'lane-p2', 'lane-b1'), child('lane-b2c', 'fam-b', 'lane-p2', 'lane-b2'),
            { id: 'lane-visual', kind: 'visual', source: { nodeId: 'lane-note', port: 'bottom' },
                target: { nodeId: 'lane-a1', port: 'top' }, route: { mode: 'auto', waypoints: [] } }];
        Object.assign(diagram, { nodes, connections, families: [] });
        try
        {
            const routes = ctx.geneoFamilyChildBusGroups(diagram);
            assert.equal(routes.buses.length, 2, 'Both families keep a shared bus');
            assert.notEqual(routes.buses[0].railY, routes.buses[1].railY, 'Overlapping rails of different families take separate lanes');
            const merges = ctx.geneoSharedEndpointMerges(connections, routes);
            const visual = merges.get('lane-visual');
            assert.ok(visual, 'The visual connector into the child port is merged');
            assert.deepEqual([...visual.joins], ['lane-a1c']);
            const railY = routes.byConnection.get('lane-a1c').railY;
            assert.deepEqual(JSON.parse(JSON.stringify(visual.points.at(-1))), { x: -150, y: railY },
                'It ends where it meets the child branch');
            assert.equal(merges.has('lane-a1c'), false, 'The people connector keeps its full route');
        }
        finally { Object.assign(diagram, saved); }
    }

    // One parent's families with different absent partners drop from the same
    // port, so their rails share one line instead of stepping apart.
    {
        const saved = { nodes: diagram.nodes, connections: diagram.connections, families: diagram.families };
        const card = (id, x, y) => ({ id, type: 'person', x, y, width: 100, height: 100 });
        const nodes = [card('half-p', 100, 0), card('half-a', -200, 400), card('half-b', 400, 400)];
        const child = (id, familyId, target) => ({ id, kind: 'family-child', familyId,
            source: { nodeId: 'half-p', port: 'bottom' }, target: { nodeId: target, port: 'top' },
            route: { mode: 'auto', waypoints: [] } });
        const connections = [child('half-ac', 'fam-ha', 'half-a'), child('half-bc', 'fam-hb', 'half-b')];
        Object.assign(diagram, { nodes, connections, families: [] });
        try
        {
            const routes = ctx.geneoFamilyChildBusGroups(diagram);
            assert.equal(routes.laneByConnection.get('half-ac'), routes.laneByConnection.get('half-bc'),
                'Rails dropping from one parent port share a lane');
        }
        finally { Object.assign(diagram, saved); }
    }

    // 3. Port normalization & Organize / Grid world-limit rejection without history/coordinate mutation.
    const flippedConn = { id: 'cf', kind: 'family-partner', familyId: 'fam1',
        source: { nodeId: 'pL', port: 'left' }, target: { nodeId: 'pR', port: 'right' }, route: { mode: 'auto', waypoints: [] } };
    geneoNormalizeAutomaticConnectionPorts(flippedConn, {
        nodes: [
            { id: 'pL', x: 100, y: 100, width: 220, height: 100 },
            { id: 'pR', x: 400, y: 100, width: 220, height: 100 }
        ]
    });
    assert.equal(flippedConn.source.port, 'right');
    assert.equal(flippedConn.target.port, 'left', 'Reversed partner ports normalize to right -> left');

    // Grid world-limit rejection
    let gridHistory = 0, gridToasts = [];
    const limitNodes = [
        { id: 'lim1', type: 'note', x: 999900, y: 999900, width: 200, height: 200, locked: false, visible: true },
        { id: 'lim2', type: 'note', x: 999950, y: 999950, width: 200, height: 200, locked: false, visible: true }
    ];
    const gridCtx = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, JSON, console,
        GENEO_WORLD_LIMIT: 1000000,
        state: {}, main: { querySelectorAll: () => [], addEventListener() {} }, document: { querySelectorAll: () => [] },
        geneoToast: key => gridToasts.push(key),
        selectedGeneographDiagram: () => ({ nodes: limitNodes, connections: [], canvas: { snapToGrid: false } }),
        geneoBulkArrangeRoots: n => n, geneoNodeEffectiveLocked: () => false,
        geneoObjectGroupNodes: ids => limitNodes.filter(n => ids.includes(n.id)),
        geneoPushHistory: () => { gridHistory++; },
        touchGeneographBoard() {}, refreshGeneographNodesRetained() {}
    });
    vm.runInContext(layoutSrc, gridCtx);
    vm.runInContext(controlsSrc, gridCtx);
    gridCtx.geneoApplyBulkArrangement(limitNodes, 'distributeGrid');
    assert.equal(gridHistory, 0, 'Out-of-world Grid refuses mutation and pushes no history');
    assert.equal(gridToasts.length, 1);

    // 4. Atomic New-Board Admission: failed/no-room/cancelled Create and add leaves zero empty boards/history/activity.
    let atomicHistory = 0, atomicActivity = 0, modalClosed = 0;
    const atomicCtx = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, JSON, structuredClone, AbortController,
        GENEO_WORLD_LIMIT: 1000000,
        state: { currentProjectId: 'p1', language: 'en' },
        main: { querySelectorAll: () => [], addEventListener() {} },
        document: { querySelectorAll: () => [] },
        sampleData: {
            people: [{ id: 'tp1', projectId: 'p1', names: { first: 'A', last: 'B' }, gender: 'male' },
                     { id: 'tp2', projectId: 'p1', names: { first: 'C', last: 'B' }, gender: 'female' }],
            families: [{ id: 'tf', projectId: 'p1', partnerAId: 'tp1', partnerBId: 'tp2', childIds: [] }],
            boards: []
        },
        getPerson: id => atomicCtx.sampleData.people.find(p => p.id === id) || null,
        getGeneographBoard: id => atomicCtx.sampleData.boards.find(b => b.id === id) || null,
        selectedGeneographBoard: () => null,
        selectedGeneographDiagram: () => null,
        currentProjectId: () => 'p1',
        createRuntimeId: p => `${p}-${++seq}`,
        familyPartnerIds: f => [f.partnerAId, f.partnerBId].filter(Boolean),
        requestElkLayout: async () => { throw new Error('Simulated failure'); },
        createGeneographLinkedBoardPerson: tp => ({ id: `bp-${tp.id}`, treePersonId: tp.id, names: { ...tp.names }, gender: tp.gender }),
        createGeneographPersonNodeForBoardPerson: (bp, { diagram: d } = {}) =>
            d ? { id: `n-${bp.id}`, type: 'person', personId: bp.id, x: 0, y: 0, width: 220, height: 100, visible: true } : null,
        geneoBoardRepresentationForTreePerson: (tid, d) =>
        {
            const bp = (d?.people || []).find(p => p.treePersonId === tid) || null;
            const node = bp ? (d?.nodes || []).find(n => n.type === 'person' && n.personId === bp.id) || null : null;
            return { person: bp, node };
        },
        geneoCreateConnection: (kind, source, target, familyId) => ({ id: `c-${++seq}`, kind, source, target, familyId, visible: true, route: { mode: 'auto', waypoints: [] } }),
        closeModal: () => { modalClosed++; },
        navigateToProjectModule() {}, openGeneographBoard() {},
        geneoPushHistory: () => { atomicHistory++; },
        recordProjectActivity: () => { atomicActivity++; },
        touchGeneographBoard() {}, setGeneographNodeSelection() {}, renderGeneographEditorPreserveCenter() {}, fitGeneographViewport() {}, state: { geneoZoom: 100 },
        geneoNodeCenter: n => n, showToast() {}, geneoToast() {}, escapeHtml: String
    });
    vm.runInContext(layoutSrc, atomicCtx);
    vm.runInContext(transferSrc, atomicCtx);
    vm.runInContext(peopleDraft(["tp1", "tp2"]), atomicCtx);
    const pendingFail = { id: 'b-fail', projectId: 'p1', title: 'Fail', modifiedAt: 't', createdAt: 't', diagram: { canvas: { snapToGrid: true }, people: [], nodes: [], families: [], connections: [] } };
    const failOk = await atomicCtx.geneoAddItemsToBoard(null, { pendingBoard: pendingFail });
    assert.equal(failOk, false);
    assert.equal(atomicCtx.sampleData.boards.length, 0, 'Failed Create and add leaves zero empty boards');
    assert.equal(atomicHistory, 0, 'Failed Create and add pushes zero history');
    assert.equal(atomicActivity, 0, 'Failed Create and add records zero activity');

    // Now succeed on retry with real ELK!
    atomicCtx.requestElkLayout = realElkRequest;
    vm.runInContext(peopleDraft(["tp1", "tp2"]), atomicCtx);
    const pendingPass = { id: 'b-pass', projectId: 'p1', title: 'Pass', modifiedAt: 't', createdAt: 't', diagram: { canvas: { snapToGrid: true }, people: [], nodes: [], families: [], connections: [] } };
    const passOk = await atomicCtx.geneoAddItemsToBoard(null, { pendingBoard: pendingPass });
    assert.equal(passOk, true);
    assert.equal(atomicCtx.sampleData.boards.length, 1, 'Successful Create and add inserts board atomically');
    assert.equal(atomicCtx.sampleData.boards[0].diagram.nodes.length, 2);
    assert.equal(atomicHistory, 1);
    assert.equal(atomicActivity, 1);

    // 5. Sync relative placement revalidation & async staleness/cancellation discard.
    let syncCommits = 0, releasePlan = null;
    const syncBoard = {
        id: 'sb1', projectId: 'p1', modifiedAt: 'm1',
        diagram: {
            canvas: { snapToGrid: true },
            personCardDefaults: { style: 'details' },
            cardAppearanceDefaults: { neutral: { strokeWidth: 2, strokePattern: 'solid', cornerRadius: 12 } },
            nodes: [{ id: 'anc-n', type: 'person', personId: 'bp-anc', x: 500, y: 500, width: 220, height: 100, visible: true }],
            people: [{ id: 'bp-anc', treePersonId: 't-anc' }],
            families: [], connections: []
        }
    };
    const syncCtx = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, JSON, structuredClone, AbortController,
        GENEO_WORLD_LIMIT: 1000000,
        GENEO_PERSON_CARD_GEOMETRY: { standard: { width: 220, height: 100 } },
        state: {},
        currentProjectId: () => 'p1',
        acquireProjectReadModel: () => ({ generation: 7 }),
        getGeneographBoard: () => syncBoard,
        geneoNodeDefaults: () => ({ width: 220, height: 100, appearance: {} }),
        normalizeGeneographPersonCardOverrides: v => v,
        geneoAppearance: v => v,
        ensureGeneographPersonCardSize() {},
        geneoTreeImportPreview: () => ({
            patches: [{ key: 'board.nodes', before: null, after: { id: 'new-n', type: 'person', x: 0, y: 0, width: 220, height: 100 } }]
        }),
        geneoPlanSyncRelativeLayout: async () => new Promise(res => { releasePlan = res; }),
        geneoTreeImportCommit: () => { syncCommits++; return true; },
        geneoTreeImportRender() {}, t: v => v
    });
    vm.runInContext(layoutSrc, syncCtx);
    vm.runInContext(section(reviewSrc, 'geneoReviewPositionIsClear', 'geneoReviewApplyTransferType'), syncCtx);
    vm.runInContext(section(reviewSrc, 'geneoReviewDraftSignature', 'geneoTreeImportCommit'), syncCtx);
    syncCtx.geneoPlanSyncRelativeLayout = async () => new Promise(res => { releasePlan = res; });

    // Preplanned colliding position (500, 500) must be rejected and fallback to non-overlapping placement!
    const testDiagram = structuredClone(syncBoard.diagram);
    const badDraft = {
        treeNodeIds: new Map([['t-new', 'n-new']]),
        syncRelativePositions: new Map([['t-new', { x: 500, y: 500 }]])
    };
    assert.equal(syncCtx.geneoReviewPlaceTreeCard(badDraft, testDiagram, { id: 'bp-new', gender: 'male' }, { type: 'partner', ids: ['bp-anc'] }, 't-new', 'bp-anc'), true);
    const placedSync = testDiagram.nodes.find(n => n.id === 'n-new');
    assert.ok(placedSync.x !== 500 || placedSync.y !== 500, 'Colliding preplanned position rejected in favor of clear fallback');

    // Choice change mid-apply discards commit without invoking geneoTreeImportCommit!
    syncCtx.geneoTreeImportDraft = {
        boardId: 'sb1', projectId: 'p1',
        choices: new Map([['bp-anc', 't-anc']]), fields: new Map(), relationChoices: new Map(),
        relationshipFields: new Map(), transferTypes: new Map(), treeParentChoices: new Map(),
        treeFamilyChoices: new Map(), relativeTargets: new Map(), boardLinkMoves: new Map(),
        treeNodeIds: new Map([['t-new', 'new-n']])
    };
    const stalePromise = syncCtx.geneoTreeImportApply();
    syncCtx.geneoTreeImportDraft.choices.set('bp-anc', 'skip');
    releasePlan({ status: 'ok', positions: new Map([['new-n', { x: 800, y: 500 }]]) });
    assert.equal(await stalePromise, false, 'Changed choice mid-apply aborts stale Sync commit');
    assert.equal(syncCommits, 0, 'Stale Sync never calls geneoTreeImportCommit');

    console.log('120-person routing, world-limit bounds, sibling transfer, atomic new-board & Sync safeguards passed.');
}

// Albums photos, Places and Archive images share the People chooser and transfer (#595).
async function testItemAddToCanvas()
{
    const transferSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-tree-transfer.js'), 'utf8');

    // Grid: near-square, at most four columns, on the snapping grid.
    const sizes = [[300, 200], [200, 300], [260, 180], [240, 240], [300, 300]];
    const gridNodes = sizes.map(([width, height], index) => ({ id: `g${index}`, width, height }));
    const grid = vm.runInContext('geneoTransferGridLayout', sharedCtx)(gridNodes, { snapToGrid: true });
    assert.deepEqual([grid.width, grid.height], [3 * 300 + 2 * 40, 2 * 300 + 40], 'Five images use three columns and two rows');
    assert.ok([...grid.positions.values()].every(p => p.x % 20 === 0 && p.y % 20 === 0), 'Grid positions stay on the snapping grid');
    assertNoOverlaps(gridNodes.map(node => ({ ...node, ...grid.positions.get(node.id) })), 'Image grid', 40);
    assert.ok(gridNodes.every(node =>
    {
        const p = grid.positions.get(node.id);
        return p.x >= 0 && p.y >= 0 && p.x + node.width <= grid.width && p.y + node.height <= grid.height;
    }), 'Grid nodes stay inside the batch size');

    const existing = { id: 'n-note', type: 'note', x: 0, y: 0, width: 200, height: 120, visible: true, locked: false, order: 5 };
    const board = {
        id: 'b1', projectId: 'p1', title: 'Photos', modifiedAt: 'm1',
        diagram: { canvas: { snapToGrid: true }, people: [], nodes: [existing], families: [], connections: [] }
    };
    const media = [
        { id: 'ph1', projectId: 'p1', width: 400, height: 300 },
        { id: 'ph2', projectId: 'p1', width: 300, height: 600 },
        { id: 'ph3', projectId: 'p2', width: 300, height: 300 },
        { id: 'ph4', projectId: 'p1', width: 300, height: 300, deletedAt: '2026-12-01' },
        { id: 'ph5', projectId: 'p1', width: 6000000, height: 6000000 },
        { id: 'ph6', projectId: 'p1', width: 640, height: 480 }
    ];
    const places = [{ id: 'pl1', projectId: 'p1', name: 'Pawford' }, { id: 'pl2', projectId: 'p2', name: 'Elsewhere' }];
    const archiveFiles = [
        { id: 'af1', projectId: 'p1', kind: 'img', name: 'register.png', previewUrl: 'assets/register.png', width: 800, height: 400 },
        { id: 'af2', projectId: 'p1', kind: 'pdf', name: 'letter.pdf', previewUrl: '' },
        { id: 'af3', projectId: 'p1', kind: 'img', name: 'missing.png', previewUrl: '' }
    ];
    const notes = [{ id: 'n1', projectId: 'p1', title: 'Census' }, { id: 'n2', projectId: 'p2', title: 'Elsewhere' },
        { id: 'n3', projectId: 'p1', title: 'Archived', archived: true }];
    let history = 0, seq = 0, activity = 0, toasts = [], selection = [];
    const ctx = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, console, JSON, AbortController,
        GENEO_WORLD_LIMIT: 1000000, GENEO_GRID_SIZE: 20,
        sampleData: { media, boards: [board] },
        currentProjectId: () => 'p1',
        createRuntimeId: prefix => `${prefix}-${++seq}`,
        getPhoto: (id, { projectId = '' } = {}) => media.find(p => p.id === id && (!projectId || p.projectId === projectId)) || null,
        getGeneographBoard: id => ctx.sampleData.boards.find(b => b.id === id) || null,
        geneoNodeDefaults: type => (type === 'place' ? { width: 220, height: 56, appearance: { opacity: 100 } }
            : type === 'sticky' ? { width: 220, height: 200, appearance: { opacity: 100 } } : { appearance: { opacity: 100 } }),
        getNote: (id, { projectId = '' } = {}) => notes.find(note => note.id === id && note.projectId === projectId) || null,
        noteDisplayTitle: note => note.title,
        structuredClone,
        getPlace: id => places.find(place => place.id === id) || null,
        geneoProjectPlaceRef: place => ({ scope: 'project', id: place.id, name: place.name }),
        archiveFileById: (id, projectId) => archiveFiles.find(file => file.id === id && file.projectId === projectId) || null,
        archiveImageSource: file => file?.previewUrl || '',
        geneoImageNodeSize: photo => ({ width: Math.round(photo.width / 2), height: Math.round(photo.height / 2) }),
        closeModal() {}, navigateToProjectModule() {}, openGeneographBoard() {},
        geneoPushHistory: () => { history++; },
        recordProjectActivity: () => { activity++; },
        touchGeneographBoard() {},
        setGeneographNodeSelection: ids => { selection = [...ids]; },
        renderGeneographEditorPreserveCenter() {}, fitGeneographViewport() {}, state: { geneoZoom: 100 },
        geneoNodeCenter: n => n,
        geneoToast: (key, options) => { toasts.push([key, options?.count]); }
    });
    vm.runInContext(layoutSrc, ctx);
    vm.runInContext(transferSrc, ctx);
    const draft = ids => vm.runInContext(`geneoBoardChooserDraft = (() => { const items = geneoPhotoTransferItems(${JSON.stringify(ids)}); return { projectId: items.projectId, items, ids: items.ids }; })();`, ctx);
    const images = () => board.diagram.nodes.filter(node => node.type === 'image');

    draft(['ph1', 'ph2', 'ph3', 'ph4', 'ph1']);
    assert.deepEqual([...vm.runInContext('geneoBoardChooserDraft.ids', ctx)], ['ph1', 'ph2'], 'Other-project, deleted and repeated photos are rejected');
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    assert.equal(history, 1, 'One undo step');
    assert.equal(images().length, 2);
    assert.deepEqual(images().map(node => ({ ...node.imageRef })), [{ scope: 'project', id: 'ph1' }, { scope: 'project', id: 'ph2' }], 'Nodes reference the project photos');
    assert.ok(images().every(node => !('imageCrop' in node) && node.order > existing.order && node.x % 20 === 0 && node.y % 20 === 0));
    assert.deepEqual([existing.x, existing.y], [0, 0], 'Existing nodes never move');
    assertNoOverlaps(board.diagram.nodes, 'Photo batch');
    assert.ok(images().every(node => !rectsOverlap(node, existing, GENEO_LAYOUT_BATCH_MARGIN - 1)), 'Photos are placed beside existing content');
    assert.deepEqual(selection, images().map(node => node.id), 'Added nodes are selected');
    assert.deepEqual([...toasts.pop()], ['transfer.photo.added', 2]);

    // Repeat adds skip present photos and select them with the new ones.
    const ph1Node = images()[0];
    assert.equal(ctx.geneoPhotoTransferItems(['ph1', 'ph6']).onBoard(board, 'ph1'), true);
    draft(['ph1', 'ph2']);
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    assert.equal(history, 1, 'All present: no history');
    assert.equal(images().length, 2, 'No duplicate nodes');
    assert.deepEqual([...toasts.pop()], ['transfer.boardOpened', undefined]);
    draft(['ph1', 'ph6']);
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    assert.equal(history, 2);
    assert.equal(images().length, 3, 'Only the missing photo is added');
    assert.equal(selection.length, 2);
    assert.equal(selection[0], ph1Node.id, 'Already-present photo is selected');

    // A stale board, an unavailable photo and a failed placement change nothing.
    const before = JSON.stringify(board.diagram);
    media.push({ id: 'ph7', projectId: 'p1', width: 200, height: 200 });
    draft(['ph7']);
    const stale = ctx.geneoAddItemsToBoard('b1');
    board.modifiedAt = 'm2';
    assert.equal(await stale, false, 'Stale board rejects the commit');
    draft(['ph7']);
    media.find(p => p.id === 'ph7').deletedAt = 'now';
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), false, 'Deleted photo rejects the commit');
    assert.deepEqual([...toasts.pop()], ['transfer.photo.unavailable', undefined]);
    draft(['ph5']);
    const pending = { id: 'b-new', projectId: 'p1', title: 'New', modifiedAt: 't', diagram: { canvas: { snapToGrid: true }, people: [], nodes: [], families: [], connections: [] } };
    assert.equal(await ctx.geneoAddItemsToBoard(null, { pendingBoard: pending }), false);
    assert.deepEqual([...toasts.pop()], ['transfer.photo.placementFailed', undefined]);
    assert.equal(ctx.sampleData.boards.length, 1, 'Failed placement leaves no new board');
    assert.equal(JSON.stringify(board.diagram), before);
    assert.equal(history, 2);

    // A new board is inserted only on success, with one history step and activity.
    draft(['ph1']);
    assert.equal(await ctx.geneoAddItemsToBoard(null, { pendingBoard: pending }), true);
    assert.equal(ctx.sampleData.boards[0], pending);
    assert.equal(pending.diagram.nodes.length, 1);
    assert.equal(history, 3);
    assert.equal(activity, 1);

    // Places and Archive images use the same transfer (#747, #748).
    vm.runInContext(`geneoBoardChooserDraft = (() => { const items = geneoPlaceTransferItems(['pl1', 'pl2', 'pl1']); return { projectId: items.projectId, items, ids: items.ids }; })();`, ctx);
    assert.deepEqual([...vm.runInContext('geneoBoardChooserDraft.ids', ctx)], ['pl1'], 'Other-project places are rejected');
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    const placeNode = board.diagram.nodes.find(node => node.type === 'place');
    assert.deepEqual({ ...placeNode.placeRef }, { scope: 'project', id: 'pl1', name: 'Pawford' });
    assert.equal(placeNode.placeSizeMode, 'auto');
    assert.equal(ctx.geneoPlaceTransferItems(['pl1']).onBoard(board, 'pl1'), true, 'Repeat place adds are skipped');

    const archiveItems = ctx.geneoArchiveImageTransferItems(['af1', 'af2', 'af3']);
    assert.deepEqual([...archiveItems.ids], ['af1'], 'Only available Archive images are added');
    vm.runInContext(`geneoBoardChooserDraft = (() => { const items = geneoArchiveImageTransferItems(['af1']); return { projectId: items.projectId, items, ids: items.ids }; })();`, ctx);
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    const archiveNode = board.diagram.nodes.find(node => node.imageRef?.scope === 'archive');
    assert.deepEqual({ ...archiveNode.imageRef }, { scope: 'archive', id: 'af1' });
    assert.deepEqual([archiveNode.width, archiveNode.height], [400, 200]);
    assert.equal(ctx.geneoPhotoTransferItems(['af1']).ids.length, 0, 'Archive images are not project photos');
    assert.deepEqual([...toasts.pop()], ['transfer.archiveImage.added', 1]);

    // Notes become linked stickies through the same transfer (#756).
    const notePickerSrc = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-note-picker.js'), 'utf8');
    vm.runInContext(notePickerSrc.slice(notePickerSrc.indexOf('function geneoNoteStickyNode('),
        notePickerSrc.indexOf('function geneoUnlinkStickyNote(')), ctx);
    ctx.geneoNoteStickyFields = note => ({ name: note.title, text: 'Body of ' + note.id, textFormat: '', textDelta: null });
    assert.deepEqual([...ctx.geneoNoteTransferItems(['n1', 'n2', 'n3', 'n4', 'n1']).ids], ['n1', 'n3'],
        'Other-project and deleted notes are rejected; archived notes can be added');
    const noteDraft = ids => vm.runInContext(`geneoBoardChooserDraft = (() => { const items = geneoNoteTransferItems(${JSON.stringify(ids)}); return { projectId: items.projectId, items, ids: items.ids }; })();`, ctx);
    const stickies = () => board.diagram.nodes.filter(node => node.type === 'sticky');
    const historyBeforeNotes = history;
    noteDraft(['n1', 'n3']);
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    assert.equal(history, historyBeforeNotes + 1, 'One undo step for the notes');
    assert.deepEqual(stickies().map(node => ({ ...node.noteRef })), [{ scope: 'project', id: 'n1' }, { scope: 'project', id: 'n3' }]);
    assert.ok(stickies().every(node => node.text === 'Body of ' + node.noteRef.id
        && node.width === 220 && node.height === 200), 'Linked stickies start with the note text and use the sticky size');
    assertNoOverlaps(board.diagram.nodes, 'Note batch');
    assert.deepEqual([...toasts.pop()], ['transfer.note.added', 2]);
    noteDraft(['n1']);
    assert.equal(await ctx.geneoAddItemsToBoard('b1'), true);
    assert.equal(stickies().length, 2, 'A note already on the board is not added twice');
    assert.deepEqual(selection, [stickies()[0].id], 'The present sticky is selected');

    console.log('Photo, place, Archive image and note Add to canvas, repeat adds, placement and rollback passed.');
}

// Reconnections longer than a first-cousin marriage repeat the most distant
// family, where the two lines meet, above one of them, as the Family Tree
// does; shorter ones and plain trees are drawn once and nothing comes apart.
function testFamilyOccurrenceSplit()
{
    const card = id => ({ id, type: 'person', personId: 'bp-' + id, width: 220, height: 100 });
    const unit = (id, partners, children) => ({ id, partnerNodeIds: partners, childNodeIds: children, siblingNodeIds: [] });
    const copy = source => ({ ...source, id: source.id + '-copy' });
    // g1+g2 -> a, b; a+sa -> c; b+sb -> d; c+d marry (first cousins).
    const cousins = ['g1', 'g2', 'a', 'sa', 'b', 'sb', 'c', 'd'].map(card);
    const cousinUnits = [unit('G', ['g1', 'g2'], ['a', 'b']), unit('A', ['a', 'sa'], ['c']),
        unit('B', ['b', 'sb'], ['d']), unit('M', ['c', 'd'], [])];
    const kept = sharedCtx.geneoSplitFamilyOccurrences(cousins, cousinUnits, copy);
    assert.equal(kept.duplicates.length, 0, 'A first-cousin marriage is drawn without duplicates');

    // One generation further apart: second cousins marry.
    const far = [...cousins, card('e'), card('se'), card('f'), card('sf')];
    const farUnits = [...cousinUnits.slice(0, 3), unit('C', ['c', 'se'], ['e']), unit('D', ['d', 'sf'], ['f']),
        unit('M', ['e', 'f'], [])];
    const split = sharedCtx.geneoSplitFamilyOccurrences(far, farUnits, copy);
    assert.equal(JSON.stringify(split.duplicates.map(item => item.sourceId).sort()), '["g1","g2"]',
        'Second cousins repeat their shared grandparents');
    const occurrence = split.units.find(item => item.familyCopyOf === 'G');
    assert.ok(occurrence, 'The repeated family names the family it repeats');
    assert.equal(occurrence.partnerNodeIds.length, 2);
    assert.ok(split.duplicates.every(item => item.node.personId === 'bp-' + item.sourceId
        && item.unitId === occurrence.id), 'The copies stand for the same people in the repeated family');
    assert.equal(occurrence.childNodeIds.length, 1, 'The repeated family is above one line');
    assert.equal(split.units.find(item => item.id === 'G').childNodeIds.length, 1, 'The original keeps the other line');
    assert.equal(split.units.find(item => item.id === 'M').partnerNodeIds.join(), 'e,f', 'The marriage keeps both cards');
    const adjacency = sharedCtx.geneoLayoutBuildAdjacency(split.nodes.map(node => node.id), split.units);
    const reached = new Set(['e']);
    const queue = ['e'];
    while (queue.length) for (const next of adjacency.get(queue.pop())) if (!reached.has(next)) { reached.add(next); queue.push(next); }
    assert.equal(reached.size, split.nodes.length, 'Every card stays connected');
    const generations = sharedCtx.geneoAssignComponentGenerations(split.nodes, split.units);
    assert.equal(generations.get('e'), generations.get('f'), 'Partners share a generation');
    assert.equal(generations.get('g1-copy'), generations.get(occurrence.childNodeIds[0]) - 1,
        'The repeated parents sit just above their child');
    console.log('Family occurrence split passed.');
}

// Rows are generations from both ends, a partner pulled away from their
// siblings gets a card among them, and couples read husband then wife.
async function testGenerationRowsSiblingCopiesAndCoupleOrder()
{
    const card = id => ({ id, type: 'person', personId: 'bp-' + id, width: 220, height: 100 });
    const unit = (id, partners, children) => ({ id, partnerNodeIds: partners, childNodeIds: children, siblingNodeIds: [] });
    const copy = source => ({ ...source, id: source.id + '-copy' });

    // Ancestors only: the father's line is four generations deep, the
    // mother's parents are known but not theirs.
    const pedigree = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'f', 'm1', 'm2', 'm', 'x'].map(card);
    const pedigreeUnits = [unit('A', ['a1', 'a2'], ['b1']), unit('B', ['b1', 'b2'], ['c1']),
        unit('C', ['c1', 'c2'], ['f']), unit('M', ['m1', 'm2'], ['m']), unit('X', ['f', 'm'], ['x'])];
    const rows = sharedCtx.geneoAssignComponentGenerations(pedigree, pedigreeUnits);
    assert.equal(rows.get('m1'), rows.get('m') - 1, 'Parents of a short line sit just above their child');
    assert.equal(rows.get('c1'), rows.get('f') - 1, 'Parents of the long line sit just above their child');

    // p's siblings stay under their parents; p marries w, whose line is
    // three generations deeper.
    const nodes = ['g1', 'g2', 'p', 's1', 's2', 'w0', 'w1', 'w2', 'w3', 'w', 'k'].map(card);
    const units = [unit('P', ['g1', 'g2'], ['p', 's1', 's2']), unit('W0', ['w0'], ['w1']), unit('W1', ['w1'], ['w2']),
        unit('W2', ['w2'], ['w3']), unit('W3', ['w3'], ['w']), unit('PW', ['p', 'w'], ['k'])];
    const split = sharedCtx.geneoSplitFamilyOccurrences(nodes, units, copy);
    assert.equal(JSON.stringify(split.duplicates.map(item => [item.sourceId, item.unitId])), '[["p","P"]]',
        'The partner pulled away from the siblings gets one copy among them');
    const generations = sharedCtx.geneoAssignComponentGenerations(split.nodes, split.units);
    assert.equal(generations.get('p-copy'), generations.get('s1'), 'The copy shares the siblings row');
    assert.equal(generations.get('p'), generations.get('w'), 'The original stays beside the partner');

    // Without gender the wife's id would sort first.
    const gender = { zh: 'male', aw: 'female' };
    const couple = [card('aw'), card('zh')];
    const plan = await geneoPlanBoardFamilyLayout({ personNodes: couple, familyUnits: [unit('HW', ['aw', 'zh'], [])],
        elkRequest: realElkRequest, genderOf: node => gender[node.id] });
    assert.ok(plan.positions.get('zh').x < plan.positions.get('aw').x, 'The husband is left of the wife');
    console.log('Generation rows, sibling copies and couple order passed.');
}

Promise.resolve()
    .then(testFamilyOccurrenceSplit)
    .then(testGenerationRowsSiblingCopiesAndCoupleOrder)
    .then(testElkFamilyLayouts)
    .then(testGlobalBoundsAndGridAndEligibility)
    .then(testAddToCanvasAndOrganizeAndSyncEndToEnd)
    .then(testUniformPartnerSpacingOnGrid)
    .then(testSynthetic120PersonRoutingAndOrganizeAndSiblingsAndAtomicity)
    .then(testItemAddToCanvas)
    .catch(err =>
    {
        console.error(err);
        process.exitCode = 1;
    });
