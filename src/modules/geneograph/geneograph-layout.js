/* Relationship-aware board placement, packing, and ELK layout planning for Geneograph. */

const GENEO_LAYOUT_GAP_X = 80;
const GENEO_LAYOUT_GAP_Y = 80;
const GENEO_LAYOUT_LAYER_GAP = 120;
const GENEO_LAYOUT_PARTNER_GAP = 80;
const GENEO_LAYOUT_BATCH_MARGIN = 120;
const GENEO_LAYOUT_ELK_TIMEOUT_MS = 15000;

function geneoLayoutSnap(value, snapToGrid = false)
{
    if (!Number.isFinite(value)) return 0;
    const grid = typeof GENEO_GRID_SIZE === 'number' && GENEO_GRID_SIZE > 0 ? GENEO_GRID_SIZE : 20;
    return snapToGrid ? Math.round(value / grid) * grid : Math.round(value);
}

function geneoLayoutNodeBounds(node)
{
    if (!node || !Number.isFinite(node.x) || !Number.isFinite(node.y)
        || !Number.isFinite(node.width) || !Number.isFinite(node.height)) return null;
    if (node.type === 'drawing' && typeof geneoDrawingWorldPoints === 'function')
    {
        const points = geneoDrawingWorldPoints(node);
        if (points?.length)
        {
            const xs = points.map(point => point.x).filter(Number.isFinite);
            const ys = points.map(point => point.y).filter(Number.isFinite);
            if (xs.length && ys.length)
            {
                return {
                    left: Math.min(...xs),
                    top: Math.min(...ys),
                    right: Math.max(...xs),
                    bottom: Math.max(...ys)
                };
            }
        }
    }
    return {
        left: node.x,
        top: node.y,
        right: node.x + node.width,
        bottom: node.y + node.height
    };
}

// The cards that stand for a family's partners. A person can have several
// linked cards on a board, so the family's partner line names the cards that
// belong to it; without one, each partner's first card is used.
function geneoFamilyPartnerNodes(family, diagram)
{
    if (!family || !diagram) return [];
    const nodes = geneoDiagramIndexPart(diagram, 'nodes', () => geneoFirstByKey(diagram.nodes, node => node.id));
    const personNodes = geneoDiagramIndexPart(diagram, 'personNodes', () => geneoFirstByKey(diagram.nodes, node => node.type === 'person' && node.personId));
    const nodeById = id => nodes ? nodes.get(id) : diagram.nodes.find(node => node.id === id);
    const line = geneoPartnerLine(diagram, family.id);
    const lineNodes = line ? [nodeById(line.source.nodeId), nodeById(line.target.nodeId)] : [];
    if (lineNodes.length && lineNodes.every(node => node?.type === 'person')) return lineNodes;
    return (family.partnerIds || []).map(personId => personNodes ? personNodes.get(personId)
        : diagram.nodes.find(node => node.type === 'person' && node.personId === personId)).filter(Boolean);
}

// The line between two cards that stands for a couple.
function geneoPartnerLine(diagram, familyId)
{
    const isPartnerLine = connection => connection.kind === 'family-partner' && connection.source?.nodeId && connection.target?.nodeId;
    const lines = geneoDiagramIndexPart(diagram, 'partnerLines',
        () => geneoFirstByKey(diagram.connections, connection => isPartnerLine(connection) && connection.familyId));
    return lines ? lines.get(familyId) : diagram.connections?.find(connection => connection.familyId === familyId && isPartnerLine(connection));
}

// Lookups shared by one pass over the open canvas, such as drawing its lines (#930). They live
// only while `run` does, which must not change the canvas or wait for anything.
let geneoDiagramIndex = null;

function geneoWithDiagramIndex(run)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || geneoDiagramIndex?.diagram === diagram) return run();
    const outer = geneoDiagramIndex;
    geneoDiagramIndex = { diagram, parts: new Map() };
    try { return run(); }
    finally { geneoDiagramIndex = outer; }
}

// One part of the shared lookups, built on first use, or null outside such a pass.
function geneoDiagramIndexPart(diagram, name, build)
{
    if (!diagram || geneoDiagramIndex?.diagram !== diagram) return null;
    const { parts } = geneoDiagramIndex;
    if (!parts.has(name)) parts.set(name, build());
    return parts.get(name);
}

// The first item wins, as it does when the list is searched.
function geneoFirstByKey(items, keyOf)
{
    const found = new Map();
    for (const item of items || [])
    {
        const key = keyOf(item);
        if (key && !found.has(key)) found.set(key, item);
    }
    return found;
}

function geneoBoardContentBounds(diagram)
{
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const node of diagram?.nodes || [])
    {
        const bounds = geneoLayoutNodeBounds(node);
        if (!bounds) continue;
        left = Math.min(left, bounds.left);
        top = Math.min(top, bounds.top);
        right = Math.max(right, bounds.right);
        bottom = Math.max(bottom, bounds.bottom);
    }
    for (const connection of diagram?.connections || [])
    {
        if (connection?.route?.mode !== 'manual') continue;
        for (const point of connection.route.waypoints || [])
        {
            if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
            left = Math.min(left, point.x);
            top = Math.min(top, point.y);
            right = Math.max(right, point.x);
            bottom = Math.max(bottom, point.y);
        }
    }
    if (!Number.isFinite(left) || !Number.isFinite(top)
        || !Number.isFinite(right) || !Number.isFinite(bottom)) return null;
    return { left, top, right, bottom };
}

function geneoPlaceBatchOutsideBounds(batchWidth, batchHeight, existingBounds, snapToGrid = false)
{
    const worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000;
    const width = Math.max(1, Number(batchWidth) || 0);
    const height = Math.max(1, Number(batchHeight) || 0);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width > worldLimit * 2 || height > worldLimit * 2)
        return null;
    const grid = typeof GENEO_GRID_SIZE === 'number' && GENEO_GRID_SIZE > 0 ? GENEO_GRID_SIZE : 20;
    const ceilSnap = value => snapToGrid ? Math.ceil(value / grid) * grid : Math.ceil(value);
    const floorSnap = value => snapToGrid ? Math.floor(value / grid) * grid : Math.floor(value);
    const fitsWorld = (x, y) => Number.isFinite(x) && Number.isFinite(y)
        && x >= -worldLimit && y >= -worldLimit
        && x + width <= worldLimit && y + height <= worldLimit;

    if (!existingBounds)
    {
        const x = geneoLayoutSnap(-width / 2, snapToGrid);
        const y = geneoLayoutSnap(-height / 2, snapToGrid);
        return fitsWorld(x, y) ? { x, y } : null;
    }

    const existingWidth = existingBounds.right - existingBounds.left;
    const existingHeight = existingBounds.bottom - existingBounds.top;
    const sides = existingWidth <= existingHeight * 1.4
        ? ['right', 'bottom', 'left', 'top']
        : ['bottom', 'right', 'top', 'left'];
    const clampParallel = (value, size) =>
        Math.max(-worldLimit, Math.min(worldLimit - size, geneoLayoutSnap(value, snapToGrid)));
    const margin = GENEO_LAYOUT_BATCH_MARGIN;

    for (const side of sides)
    {
        let x, y;
        if (side === 'right')
        {
            x = ceilSnap(existingBounds.right + margin);
            y = clampParallel(existingBounds.top, height);
        }
        else if (side === 'bottom')
        {
            x = clampParallel(existingBounds.left, width);
            y = ceilSnap(existingBounds.bottom + margin);
        }
        else if (side === 'left')
        {
            x = floorSnap(existingBounds.left - margin - width);
            y = clampParallel(existingBounds.top, height);
        }
        else
        {
            x = clampParallel(existingBounds.left, width);
            y = floorSnap(existingBounds.top - margin - height);
        }
        if (!fitsWorld(x, y)) continue;
        const disjoint = x >= existingBounds.right + margin
            || x + width <= existingBounds.left - margin
            || y >= existingBounds.bottom + margin
            || y + height <= existingBounds.top - margin;
        if (disjoint) return { x, y };
    }
    return null;
}

function geneoValidateLayoutPlacement(rects, {
    existingBounds = null,
    minClearance = 0,
    existingClearance = 0,
    worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000
} = {})
{
    const list = (rects || []).filter(Boolean);
    for (let i = 0; i < list.length; i++)
    {
        const a = list[i];
        if (!Number.isFinite(a.left) || !Number.isFinite(a.top)
            || !Number.isFinite(a.right) || !Number.isFinite(a.bottom)
            || a.right <= a.left || a.bottom <= a.top)
        {
            return { valid: false, reason: 'Invalid non-finite or empty rectangle bounds.' };
        }
        if (a.left < -worldLimit || a.top < -worldLimit || a.right > worldLimit || a.bottom > worldLimit)
        {
            return { valid: false, reason: 'Placement exceeds world coordinate limits.' };
        }
        if (existingBounds
            && a.left < existingBounds.right + existingClearance
            && a.right + existingClearance > existingBounds.left
            && a.top < existingBounds.bottom + existingClearance
            && a.bottom + existingClearance > existingBounds.top)
        {
            return { valid: false, reason: 'Placement intersects existing board bounds.' };
        }
        for (let j = i + 1; j < list.length; j++)
        {
            const b = list[j];
            if (a.left < b.right + minClearance && a.right + minClearance > b.left
                && a.top < b.bottom + minClearance && a.bottom + minClearance > b.top)
            {
                return { valid: false, reason: 'Placed units overlap or violate clearance.' };
            }
        }
    }
    return { valid: true };
}

function geneoPackLayoutRectangles(items, {
    gapX = GENEO_LAYOUT_GAP_X,
    gapY = GENEO_LAYOUT_GAP_Y,
    originX = 0,
    originY = 0,
    snapToGrid = false
} = {})
{
    const positions = new Map();
    if (!items?.length) return { positions, width: 0, height: 0 };
    const maxItemWidth = Math.max(...items.map(item => Math.max(1, item.width)));
    const totalArea = items.reduce((sum, item) =>
        sum + (Math.max(1, item.width) + gapX) * (Math.max(1, item.height) + gapY), 0);
    const targetRowWidth = Math.max(maxItemWidth, Math.ceil(Math.sqrt(totalArea) * 1.15));

    let cursorX = 0;
    let cursorY = 0;
    let rowHeight = 0;
    let maxRight = 0;

    for (const item of items)
    {
        const width = Math.max(1, item.width);
        const height = Math.max(1, item.height);
        if (cursorX > 0 && cursorX + width > targetRowWidth)
        {
            cursorX = 0;
            cursorY += rowHeight + gapY;
            rowHeight = 0;
        }
        positions.set(item.id, {
            x: geneoLayoutSnap(originX + cursorX, snapToGrid),
            y: geneoLayoutSnap(originY + cursorY, snapToGrid)
        });
        cursorX += width;
        maxRight = Math.max(maxRight, cursorX);
        cursorX += gapX;
        rowHeight = Math.max(rowHeight, height);
    }

    return {
        positions,
        width: maxRight,
        height: cursorY + rowHeight
    };
}

// Readable grid for an Add to canvas batch of non-person nodes: near-square,
// at most four columns, each node centred in an equal cell. Positions are
// relative to the batch origin and stay on the grid when snapping is on, so
// snapping the placed nodes never moves them outside the batch.
function geneoTransferGridLayout(nodes, { snapToGrid = false, gap = 40 } = {})
{
    const positions = new Map();
    if (!nodes?.length) return { positions, width: 0, height: 0 };
    const gridSize = typeof GENEO_GRID_SIZE === 'number' && GENEO_GRID_SIZE > 0 ? GENEO_GRID_SIZE : 20;
    const grid = snapToGrid ? gridSize : 1;
    const ceilSnap = value => Math.ceil(value / grid) * grid;
    const floorSnap = value => Math.floor(value / grid) * grid;
    const columns = Math.min(4, Math.ceil(Math.sqrt(nodes.length)));
    const rows = Math.ceil(nodes.length / columns);
    const cellWidth = ceilSnap(Math.max(...nodes.map(node => node.width)));
    const cellHeight = ceilSnap(Math.max(...nodes.map(node => node.height)));
    const cellGap = ceilSnap(gap);
    nodes.forEach((node, index) =>
    {
        const column = index % columns;
        const row = Math.floor(index / columns);
        positions.set(node.id, {
            x: column * (cellWidth + cellGap) + floorSnap((cellWidth - node.width) / 2),
            y: row * (cellHeight + cellGap) + floorSnap((cellHeight - node.height) / 2)
        });
    });
    return {
        positions,
        width: columns * cellWidth + (columns - 1) * cellGap,
        height: rows * cellHeight + (rows - 1) * cellGap
    };
}

function geneoLayoutBuildAdjacency(nodeIds, units)
{
    const adjacency = new Map();
    for (const id of nodeIds) adjacency.set(id, new Set());
    const connect = (a, b) =>
    {
        if (!a || !b || a === b || !adjacency.has(a) || !adjacency.has(b)) return;
        adjacency.get(a).add(b);
        adjacency.get(b).add(a);
    };
    for (const unit of units)
    {
        const partners = (unit.partnerNodeIds || []).filter(id => adjacency.has(id));
        const children = (unit.childNodeIds || []).filter(id => adjacency.has(id));
        const siblings = (unit.siblingNodeIds || []).filter(id => adjacency.has(id));
        for (let i = 1; i < partners.length; i++) connect(partners[0], partners[i]);
        for (const parent of partners)
            for (const child of children) connect(parent, child);
        for (let i = 1; i < siblings.length; i++) connect(siblings[0], siblings[i]);
    }
    return adjacency;
}

function geneoExtractBoardFamilyGraph(personNodes, diagram)
{
    const cards = (personNodes || []).filter(node => node && node.type === 'person');
    const selectedNodeIds = new Set(cards.map(node => node.id));

    const familyById = new Map((diagram?.families || []).map(family => [family.id, family]));
    const unitMap = new Map();
    const ensureUnit = id =>
    {
        if (!unitMap.has(id))
            unitMap.set(id, { id, partnerNodeIds: new Set(), childNodeIds: new Set(), siblingNodeIds: new Set() });
        return unitMap.get(id);
    };

    for (const connection of diagram?.connections || [])
    {
        const sourceId = connection.source?.nodeId;
        const targetId = connection.target?.nodeId;
        if (connection.kind === 'family-partner')
        {
            if (selectedNodeIds.has(sourceId) && selectedNodeIds.has(targetId) && sourceId !== targetId)
            {
                const unit = ensureUnit(connection.familyId || connection.id);
                unit.partnerNodeIds.add(sourceId);
                unit.partnerNodeIds.add(targetId);
            }
            continue;
        }
        if (connection.kind === 'family-child')
        {
            if (!selectedNodeIds.has(targetId)) continue;
            const family = connection.familyId ? familyById.get(connection.familyId) : null;
            const parents = sourceId
                ? (selectedNodeIds.has(sourceId) ? [sourceId] : [])
                : geneoFamilyPartnerNodes(family, diagram).map(node => node.id).filter(id => selectedNodeIds.has(id));
            if (!parents.length) continue;
            const unit = ensureUnit(connection.familyId || connection.id);
            parents.forEach(pid => unit.partnerNodeIds.add(pid));
            unit.childNodeIds.add(targetId);
            continue;
        }
        if (connection.kind === 'family-sibling')
        {
            if (selectedNodeIds.has(sourceId) && selectedNodeIds.has(targetId) && sourceId !== targetId)
            {
                const unit = ensureUnit(connection.familyId || connection.id);
                unit.siblingNodeIds.add(sourceId);
                unit.siblingNodeIds.add(targetId);
            }
        }
    }

    const units = [];
    for (const unit of unitMap.values())
    {
        const partnerNodeIds = [...unit.partnerNodeIds];
        const childNodeIds = [...unit.childNodeIds];
        const siblingNodeIds = [...unit.siblingNodeIds];
        if ((partnerNodeIds.length >= 2)
            || (partnerNodeIds.length >= 1 && childNodeIds.length >= 1)
            || (siblingNodeIds.length >= 2))
        {
            units.push({ id: unit.id, partnerNodeIds, childNodeIds, siblingNodeIds });
        }
    }
    const adjacency = geneoLayoutBuildAdjacency(cards.map(node => node.id), units);
    const hasConnectedFamily = [...adjacency.values()].some(neighbors => neighbors.size > 0);
    return { cards, units, adjacency, hasConnectedFamily };
}

function geneoCanOrganizeSelection(nodes, diagram)
{
    if (!diagram || !Array.isArray(nodes)) return false;
    const movableRoots = typeof geneoBulkArrangeRoots === 'function'
        ? geneoBulkArrangeRoots(nodes)
        : nodes.filter(node => !node?.locked);
    const personCards = movableRoots.filter(node => node?.type === 'person');
    if (personCards.length < 2) return false;
    return geneoExtractBoardFamilyGraph(personCards, diagram).hasConnectedFamily;
}

function geneoExtractCanonicalFamilyUnits(treeIdByNodeId, projectId, families = null)
{
    const list = families || (typeof sampleData !== 'undefined' ? sampleData.families || [] : []);
    const counts = new Map();
    const nodeByTreeId = new Map();
    for (const [, treeId] of treeIdByNodeId)
        counts.set(treeId, (counts.get(treeId) || 0) + 1);
    for (const [nodeId, treeId] of treeIdByNodeId)
    {
        if (counts.get(treeId) === 1) nodeByTreeId.set(treeId, nodeId);
    }
    const units = [];
    for (const family of list)
    {
        if (!family || family.deleted || (projectId && family.projectId !== projectId)) continue;
        const rawPartners = typeof familyPartnerIds === 'function'
            ? familyPartnerIds(family)
            : [family.partnerAId, family.partnerBId].filter(Boolean);
        const partnerNodeIds = rawPartners.map(id => nodeByTreeId.get(id)).filter(Boolean);
        const childNodeIds = (family.childIds || []).map(id => nodeByTreeId.get(id)).filter(Boolean);
        if (partnerNodeIds.length >= 2 || (partnerNodeIds.length === 1 && childNodeIds.length >= 1))
        {
            units.push({ id: family.id, partnerNodeIds, childNodeIds, siblingNodeIds: [] });
        }
        else if (partnerNodeIds.length === 0 && childNodeIds.length >= 2)
        {
            units.push({ id: family.id, partnerNodeIds: [], childNodeIds: [], siblingNodeIds: childNodeIds });
        }
    }
    return units;
}

// A family that joins lines already joined another way (a reconnection more
// than `maxCycle` steps long) or that would put partners on different
// generations gets a linked duplicate card of one member, like the Tree's
// repeated occurrences, so each line is drawn locally instead of across the
// board. `createDuplicate(node)` makes the card. Returns the nodes and units
// to lay out and the duplicates as { node, sourceId, unitId }.
function geneoSplitFamilyOccurrences(nodes, units, createDuplicate, { maxCycle = 8 } = {})
{
    const nodeById = new Map(nodes.map(node => [node.id, node]));
    const roleLists = ['partnerNodeIds', 'childNodeIds', 'siblingNodeIds'];
    const working = units.map(unit => ({ ...unit, partnerNodeIds: [...unit.partnerNodeIds],
        childNodeIds: [...unit.childNodeIds], siblingNodeIds: [...unit.siblingNodeIds] }))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const duplicates = [];
    const duplicate = (unit, list, nodeId) =>
    {
        const node = createDuplicate(nodeById.get(nodeId));
        nodeById.set(node.id, node);
        unit[list] = unit[list].map(id => id === nodeId ? node.id : id);
        duplicates.push({ node, sourceId: nodeId, unitId: unit.id });
        return node;
    };
    // A second occurrence of a family's parents above one of its children.
    // Its unit id names the family it repeats; the copies have no parents.
    let familyCopySeq = 0;
    const copyFamily = (unit, childId) =>
    {
        const copy = { id: unit.id + '#occurrence-' + (++familyCopySeq), familyCopyOf: unit.id,
            partnerNodeIds: [], childNodeIds: [childId], siblingNodeIds: [] };
        for (const partnerId of unit.partnerNodeIds)
        {
            const node = createDuplicate(nodeById.get(partnerId));
            nodeById.set(node.id, node);
            copy.partnerNodeIds.push(node.id);
            duplicates.push({ node, sourceId: partnerId, unitId: copy.id, familyCopyOf: unit.id });
        }
        unit.childNodeIds = unit.childNodeIds.filter(id => id !== childId);
        working.push(copy);
        return copy;
    };

    // Families are joined from the youngest generation up, so the family
    // that closes a reconnection is the most distant one, where two lines
    // meet. As in the Family Tree, those ancestors get a second card above
    // one of the lines and every card stays connected.
    const parent = new Map();
    const find = key =>
    {
        while (parent.has(key) && parent.get(key) !== key) key = parent.get(key);
        return key;
    };
    const forest = new Map();
    const link = (a, b) =>
    {
        (forest.get(a) || forest.set(a, []).get(a)).push(b);
        (forest.get(b) || forest.set(b, []).get(b)).push(a);
    };
    const distance = (from, to) =>
    {
        const seen = new Set([from]);
        let frontier = [from];
        for (let steps = 1; steps < maxCycle && frontier.length; steps++)
        {
            const next = [];
            for (const key of frontier)
                for (const other of forest.get(key) || [])
                {
                    if (other === to) return steps;
                    if (!seen.has(other)) { seen.add(other); next.push(other); }
                }
            frontier = next;
        }
        return Infinity;
    };
    const rows = geneoAssignComponentGenerations(nodes, working);
    const unitRow = unit =>
    {
        if (unit.partnerNodeIds.length) return Math.min(...unit.partnerNodeIds.map(id => rows.get(id)));
        if (unit.childNodeIds.length) return Math.min(...unit.childNodeIds.map(id => rows.get(id))) - 1;
        return Math.min(...unit.siblingNodeIds.map(id => rows.get(id)));
    };
    const byRow = [...working].filter(unit => [...unit.partnerNodeIds, ...unit.childNodeIds, ...unit.siblingNodeIds].length)
        .sort((a, b) => unitRow(b) - unitRow(a) || String(a.id).localeCompare(String(b.id)));
    for (const unit of byRow)
    {
        const unitKey = 'u:' + unit.id;
        for (const list of roleLists)
        {
            for (const nodeId of [...unit[list]])
            {
                const nodeKey = 'n:' + nodeId;
                const a = find(nodeKey), b = find(unitKey);
                if (a !== b)
                {
                    parent.set(a, b);
                    link(nodeKey, unitKey);
                }
                else if (distance(nodeKey, unitKey) + 1 > maxCycle)
                {
                    if (list === 'childNodeIds' && unit.partnerNodeIds.length)
                    {
                        const copy = copyFamily(unit, nodeId);
                        const copyKey = 'u:' + copy.id;
                        parent.set(copyKey, b);
                        link(copyKey, nodeKey);
                        for (const id of copy.partnerNodeIds)
                        {
                            parent.set('n:' + id, b);
                            link('n:' + id, copyKey);
                        }
                        continue;
                    }
                    const copyKey = 'n:' + duplicate(unit, list, nodeId).id;
                    parent.set(copyKey, b);
                    link(copyKey, unitKey);
                }
            }
        }
    }

    // Partners on different generations: the partner whose generation the
    // rest of the family does not share gets a card beside the other.
    for (let pass = 0; pass < 4; pass++)
    {
        const layoutNodes = [...nodeById.values()];
        const generations = geneoAssignComponentGenerations(layoutNodes, working);
        let changed = false;
        for (const unit of working)
        {
            const partners = unit.partnerNodeIds;
            if (partners.length < 2 || new Set(partners.map(id => generations.get(id))).size < 2) continue;
            const expected = unit.childNodeIds.length
                ? Math.min(...unit.childNodeIds.map(id => generations.get(id))) - 1
                : Math.max(...partners.map(id => generations.get(id)));
            const moved = partners.filter(id => generations.get(id) !== expected).sort()[0] || partners[1];
            duplicate(unit, 'partnerNodeIds', moved);
            changed = true;
        }
        // A child whose partner's line pulls them more than one row below
        // their parents gets a card among the siblings; the original stays
        // beside the partner.
        const partnersOf = new Set(working.flatMap(unit => unit.partnerNodeIds));
        for (const unit of working)
        {
            if (!unit.partnerNodeIds.length) continue;
            const parentRow = Math.max(...unit.partnerNodeIds.map(id => generations.get(id)));
            for (const childId of [...unit.childNodeIds])
            {
                if (!partnersOf.has(childId) || generations.get(childId) - parentRow <= 1) continue;
                duplicate(unit, 'childNodeIds', childId);
                changed = true;
            }
        }
        if (!changed) break;
    }
    return { nodes: [...nodeById.values()], units: working, duplicates };
}

function geneoAssignComponentGenerations(sortedNodes, sortedUnits)
{
    const nodeIds = sortedNodes.map(node => node.id);
    const nodeSet = new Set(nodeIds);
    const childrenOf = new Map(nodeIds.map(id => [id, new Set()]));
    const parentsOf = new Map(nodeIds.map(id => [id, new Set()]));
    const sameRowPeers = new Map(nodeIds.map(id => [id, new Set()]));

    for (const unit of sortedUnits)
    {
        const partners = (unit.partnerNodeIds || []).filter(id => nodeSet.has(id));
        const unitChildren = (unit.childNodeIds || []).filter(id => nodeSet.has(id));
        const siblings = (unit.siblingNodeIds || []).filter(id => nodeSet.has(id));
        for (let i = 0; i < partners.length; i++)
        {
            for (let j = i + 1; j < partners.length; j++)
            {
                sameRowPeers.get(partners[i]).add(partners[j]);
                sameRowPeers.get(partners[j]).add(partners[i]);
            }
        }
        for (const p of partners)
        {
            for (const c of unitChildren)
            {
                if (p === c) continue;
                childrenOf.get(p).add(c);
                parentsOf.get(c).add(p);
            }
        }
        for (let i = 0; i < siblings.length; i++)
        {
            for (let j = i + 1; j < siblings.length; j++)
            {
                sameRowPeers.get(siblings[i]).add(siblings[j]);
                sameRowPeers.get(siblings[j]).add(siblings[i]);
            }
        }
    }

    // DAG longest-path rank guarantees parents stay strictly above children.
    const inDegree = new Map(nodeIds.map(id => [id, parentsOf.get(id).size]));
    const topo = [];
    const queue = nodeIds.filter(id => inDegree.get(id) === 0);
    const visited = new Set(queue);
    while (queue.length)
    {
        const id = queue.shift();
        topo.push(id);
        for (const childId of childrenOf.get(id))
        {
            inDegree.set(childId, inDegree.get(childId) - 1);
            if (inDegree.get(childId) === 0 && !visited.has(childId))
            {
                visited.add(childId);
                queue.push(childId);
            }
        }
    }
    for (const id of nodeIds)
        if (!visited.has(id)) topo.push(id);

    const gen = new Map(nodeIds.map(id => [id, 0]));
    const topoIndex = new Map(topo.map((id, idx) => [id, idx]));
    for (const id of topo)
    {
        const g = gen.get(id);
        for (const childId of childrenOf.get(id))
        {
            if (topoIndex.get(childId) <= topoIndex.get(id)) continue;
            if (gen.get(childId) < g + 1) gen.set(childId, g + 1);
        }
    }

    // Longest paths from the roots lift a short line of ancestors far above
    // the child it belongs to; move each parent down to just above its
    // nearest child so rows read as generations from both ends.
    for (const id of [...topo].reverse())
    {
        const below = [...childrenOf.get(id)].filter(childId => topoIndex.get(childId) > topoIndex.get(id));
        if (!below.length) continue;
        const target = Math.min(...below.map(childId => gen.get(childId))) - 1;
        if (target > gen.get(id)) gen.set(id, target);
    }

    const validRange = id =>
    {
        let minG = -Infinity;
        let maxG = Infinity;
        for (const p of parentsOf.get(id))
            if (topoIndex.get(p) < topoIndex.get(id)) minG = Math.max(minG, gen.get(p) + 1);
        for (const c of childrenOf.get(id))
            if (topoIndex.get(c) > topoIndex.get(id)) maxG = Math.min(maxG, gen.get(c) - 1);
        return [minG, maxG];
    };

    // Align same-generation partners/siblings without breaking parent -> child order.
    for (let pass = 0; pass < 8; pass++)
    {
        let changed = false;
        for (const id of topo)
        {
            const peers = [...sameRowPeers.get(id)];
            if (!peers.length) continue;
            const [minG, maxG] = validRange(id);
            const cur = gen.get(id);
            for (const peerId of peers)
            {
                const peerGen = gen.get(peerId);
                if (peerGen === cur) continue;
                const clamped = Math.max(minG, Math.min(maxG, peerGen));
                if (clamped !== cur && Math.abs(peerGen - clamped) < Math.abs(peerGen - cur))
                {
                    gen.set(id, clamped);
                    changed = true;
                    break;
                }
            }
        }
        if (!changed) break;
    }

    const minGen = Math.min(...gen.values());
    if (minGen !== 0)
        for (const [id, value] of gen) gen.set(id, value - minGen);
    return gen;
}

function geneoBuildPartnershipGroups(sortedNodes, sortedUnits, generations, genderOf = null)
{
    const nodeById = new Map(sortedNodes.map(node => [node.id, node]));
    const partnerAdj = new Map(sortedNodes.map(node => [node.id, new Set()]));
    for (const unit of sortedUnits)
    {
        const partners = (unit.partnerNodeIds || []).filter(id => nodeById.has(id));
        if (partners.length < 2) continue;
        for (let i = 0; i < partners.length; i++)
        {
            for (let j = i + 1; j < partners.length; j++)
            {
                const a = partners[i], b = partners[j];
                if (generations.get(a) !== generations.get(b)) continue;
                partnerAdj.get(a).add(b);
                partnerAdj.get(b).add(a);
            }
        }
    }

    const compareMembers = (a, b) =>
    {
        const na = nodeById.get(a);
        const nb = nodeById.get(b);
        if (Number.isFinite(na?.x) && Number.isFinite(nb?.x))
        {
            const cxA = na.x + (Number(na.width) || 220) / 2;
            const cxB = nb.x + (Number(nb.width) || 220) / 2;
            if (Math.abs(cxA - cxB) > 1) return cxA - cxB;
        }
        return String(a).localeCompare(String(b));
    };

    const seen = new Set();
    const groups = [];
    const groupOf = new Map();

    for (const node of sortedNodes)
    {
        if (seen.has(node.id)) continue;
        const raw = [];
        const q = [node.id];
        seen.add(node.id);
        while (q.length)
        {
            const cur = q.shift();
            raw.push(cur);
            for (const next of [...partnerAdj.get(cur)].sort(compareMembers))
            {
                if (seen.has(next)) continue;
                seen.add(next);
                q.push(next);
            }
        }

        let ordered = [...raw].sort(compareMembers);
        // As in the Family Tree, a couple reads husband then wife.
        if (ordered.length === 2 && genderOf
            && genderOf(nodeById.get(ordered[0])) === 'female' && genderOf(nodeById.get(ordered[1])) === 'male')
            ordered.reverse();
        if (raw.length > 2)
        {
            // Place degree-1 endpoint first so multi-partner hubs sit centrally (P1 - Hub - P2).
            const deg1 = ordered.filter(id => partnerAdj.get(id).size === 1);
            const start = deg1[0] || ordered[0];
            ordered = [];
            const visit = new Set();
            const stack = [start];
            while (stack.length)
            {
                const cur = stack.shift();
                if (visit.has(cur)) continue;
                visit.add(cur);
                ordered.push(cur);
                const nexts = [...partnerAdj.get(cur)]
                    .filter(id => !visit.has(id))
                    .sort((a, b) => partnerAdj.get(b).size - partnerAdj.get(a).size || compareMembers(a, b));
                stack.push(...nexts);
            }
        }

        let cursorX = 0;
        let maxHeight = 40;
        const offsets = new Map();
        const widths = new Map();
        for (let i = 0; i < ordered.length; i++)
        {
            const m = nodeById.get(ordered[i]);
            const w = Math.max(40, Number(m?.width) || 220);
            const h = Math.max(40, Number(m?.height) || 100);
            if (i > 0) cursorX += GENEO_LAYOUT_PARTNER_GAP;
            offsets.set(ordered[i], cursorX);
            widths.set(ordered[i], w);
            cursorX += w;
            maxHeight = Math.max(maxHeight, h);
        }

        const group = {
            id: 'g:' + ordered[0],
            members: ordered,
            generation: generations.get(ordered[0]) || 0,
            offsets,
            widths,
            width: Math.max(40, cursorX),
            height: maxHeight
        };
        ordered.forEach(id => groupOf.set(id, group));
        groups.push(group);
    }

    return { groups, groupOf };
}

function geneoNormalizeAutomaticConnectionPorts(connection, diagram)
{
    if (!connection || connection.route?.mode === 'manual') return;
    const nodesById = new Map((diagram?.nodes || []).map(node => [node.id, node]));
    if (connection.kind === 'family-partner')
    {
        const sourceNode = nodesById.get(connection.source?.nodeId);
        const targetNode = nodesById.get(connection.target?.nodeId);
        if (!sourceNode || !targetNode) return;
        const dx = (targetNode.x + targetNode.width / 2) - (sourceNode.x + sourceNode.width / 2);
        const dy = (targetNode.y + targetNode.height / 2) - (sourceNode.y + sourceNode.height / 2);
        if (Math.abs(dx) >= Math.abs(dy))
        {
            connection.source.port = dx >= 0 ? 'right' : 'left';
            connection.target.port = dx >= 0 ? 'left' : 'right';
        }
        else
        {
            connection.source.port = dy >= 0 ? 'bottom' : 'top';
            connection.target.port = dy >= 0 ? 'top' : 'bottom';
        }
        return;
    }
    if (connection.kind === 'family-child')
    {
        if (connection.source) connection.source.port = 'bottom';
        if (connection.target) connection.target.port = 'top';
        return;
    }
    if (connection.kind === 'family-sibling')
    {
        if (connection.source) connection.source.port = 'top';
        if (connection.target) connection.target.port = 'top';
    }
}

async function geneoLayoutFamilyComponentWithElk(componentNodes, componentUnits, {
    owner = 'geneo-board-layout',
    signal = null,
    elkRequest = null,
    genderOf = null
} = {})
{
    if (!componentNodes?.length) return { positions: new Map(), width: 0, height: 0 };
    if (componentNodes.length === 1)
    {
        const single = componentNodes[0];
        return {
            positions: new Map([[single.id, { x: 0, y: 0 }]]),
            width: Math.max(40, Number(single.width) || 220),
            height: Math.max(40, Number(single.height) || 100)
        };
    }
    const solver = elkRequest || (typeof requestElkLayout === 'function' ? requestElkLayout : null);
    if (typeof solver !== 'function')
        throw new Error('ELK layout service is unavailable.');

    const sortedNodes = [...componentNodes].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const sortedUnits = [...(componentUnits || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const generations = geneoAssignComponentGenerations(sortedNodes, sortedUnits);
    const { groups, groupOf } = geneoBuildPartnershipGroups(sortedNodes, sortedUnits, generations, genderOf);

    const children = [];
    const edges = [];
    const portsByGroup = new Map(groups.map(group => [group.id, new Map()]));
    const ensurePort = (groupId, portId, x, y, side) =>
    {
        const map = portsByGroup.get(groupId);
        if (!map.has(portId))
        {
            map.set(portId, {
                id: portId,
                x,
                y,
                width: 1,
                height: 1,
                layoutOptions: { 'elk.port.side': side }
            });
        }
        return portId;
    };

    let edgeSeq = 0;
    for (const unit of sortedUnits)
    {
        const partners = [...(unit.partnerNodeIds || [])]
            .filter(id => groupOf.has(id))
            .sort((a, b) => String(a).localeCompare(String(b)));
        const unitChildren = [...(unit.childNodeIds || [])]
            .filter(id => groupOf.has(id))
            .sort((a, b) => String(a).localeCompare(String(b)));
        const siblings = [...(unit.siblingNodeIds || [])]
            .filter(id => groupOf.has(id))
            .sort((a, b) => String(a).localeCompare(String(b)));

        if (partners.length >= 2 && unitChildren.length >= 1)
        {
            const gA = groupOf.get(partners[0]);
            const gB = groupOf.get(partners[1]);
            if (gA === gB)
            {
                const xA = gA.offsets.get(partners[0]);
                const wA = gA.widths.get(partners[0]);
                const xB = gA.offsets.get(partners[1]);
                const wB = gA.widths.get(partners[1]);
                const junctionX = xA <= xB ? (xA + wA + xB) / 2 : (xB + wB + xA) / 2;
                const sourcePort = ensurePort(gA.id, `p:out:${unit.id}`, junctionX, gA.height, 'SOUTH');
                for (const cid of unitChildren)
                {
                    const cg = groupOf.get(cid);
                    const targetX = cg.offsets.get(cid) + cg.widths.get(cid) / 2;
                    const targetPort = ensurePort(cg.id, `p:in:${cid}`, targetX, 0, 'NORTH');
                    edges.push({ id: `e:${edgeSeq++}`, sources: [sourcePort], targets: [targetPort] });
                }
            }
            else
            {
                // Cross-generation partners reside in separate partitions; link from each parent.
                for (const pid of partners)
                {
                    const pg = groupOf.get(pid);
                    const sourceX = pg.offsets.get(pid) + pg.widths.get(pid) / 2;
                    const sourcePort = ensurePort(pg.id, `p:out:${pid}`, sourceX, pg.height, 'SOUTH');
                    for (const cid of unitChildren)
                    {
                        const cg = groupOf.get(cid);
                        const targetX = cg.offsets.get(cid) + cg.widths.get(cid) / 2;
                        const targetPort = ensurePort(cg.id, `p:in:${cid}`, targetX, 0, 'NORTH');
                        edges.push({ id: `e:${edgeSeq++}`, sources: [sourcePort], targets: [targetPort] });
                    }
                }
            }
        }
        else if (partners.length === 2)
        {
            const gA = groupOf.get(partners[0]);
            const gB = groupOf.get(partners[1]);
            if (gA !== gB)
            {
                const [upperG, lowerG, uId, lId] = gA.generation <= gB.generation
                    ? [gA, gB, partners[0], partners[1]]
                    : [gB, gA, partners[1], partners[0]];
                const sp = ensurePort(upperG.id, `p:out:${uId}`, upperG.offsets.get(uId) + upperG.widths.get(uId) / 2, upperG.height, 'SOUTH');
                const tp = ensurePort(lowerG.id, `p:in:${lId}`, lowerG.offsets.get(lId) + lowerG.widths.get(lId) / 2, 0, 'NORTH');
                edges.push({ id: `e:${edgeSeq++}`, sources: [sp], targets: [tp] });
            }
        }
        else if (partners.length === 1 && unitChildren.length >= 1)
        {
            const pg = groupOf.get(partners[0]);
            const sourceX = pg.offsets.get(partners[0]) + pg.widths.get(partners[0]) / 2;
            const sourcePort = ensurePort(pg.id, `p:out:${partners[0]}`, sourceX, pg.height, 'SOUTH');
            for (const cid of unitChildren)
            {
                const cg = groupOf.get(cid);
                const targetX = cg.offsets.get(cid) + cg.widths.get(cid) / 2;
                const targetPort = ensurePort(cg.id, `p:in:${cid}`, targetX, 0, 'NORTH');
                edges.push({ id: `e:${edgeSeq++}`, sources: [sourcePort], targets: [targetPort] });
            }
        }
        else if (siblings.length >= 2)
        {
            const sibAnchorId = `s:${unit.id}`;
            const minSibGen = Math.min(...siblings.map(id => groupOf.get(id).generation));
            children.push({
                id: sibAnchorId,
                width: 10,
                height: 10,
                layoutOptions: { 'elk.partitioning.partition': String(minSibGen) }
            });
            for (const sid of siblings)
            {
                const sg = groupOf.get(sid);
                const targetX = sg.offsets.get(sid) + sg.widths.get(sid) / 2;
                const targetPort = ensurePort(sg.id, `p:in:${sid}`, targetX, 0, 'NORTH');
                edges.push({ id: `e:${edgeSeq++}`, sources: [sibAnchorId], targets: [targetPort] });
            }
        }
    }

    for (const group of groups)
    {
        children.push({
            id: group.id,
            width: group.width,
            height: group.height,
            ports: [...portsByGroup.get(group.id).values()],
            layoutOptions: {
                'elk.portConstraints': 'FIXED_POS',
                'elk.partitioning.partition': String(group.generation + 1)
            }
        });
    }

    const graph = {
        id: 'root',
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'DOWN',
            'elk.edgeRouting': 'ORTHOGONAL',
            'elk.partitioning.activate': 'true',
            'elk.spacing.nodeNode': String(GENEO_LAYOUT_GAP_X),
            'elk.layered.spacing.nodeNodeBetweenLayers': String(GENEO_LAYOUT_LAYER_GAP),
            'elk.layered.spacing.edgeNodeBetweenLayers': '40',
            'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
            'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
            'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED'
        },
        children,
        edges
    };

    const result = await solver(graph, { owner, signal, timeoutMs: GENEO_LAYOUT_ELK_TIMEOUT_MS });
    const laidOutById = new Map((result?.children || []).map(child => [child.id, child]));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const rawPositions = new Map();
    const nodeById = new Map(sortedNodes.map(node => [node.id, node]));

    for (const group of groups)
    {
        const placed = laidOutById.get(group.id);
        if (!placed || !Number.isFinite(placed.x) || !Number.isFinite(placed.y))
            throw new Error(`Invalid ELK layout coordinates for group ${group.id}.`);
        for (const memberId of group.members)
        {
            const node = nodeById.get(memberId);
            const x = placed.x + group.offsets.get(memberId);
            const y = placed.y;
            const w = Math.max(40, Number(node?.width) || 220);
            const h = Math.max(40, Number(node?.height) || 100);
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x + w);
            maxY = Math.max(maxY, y + h);
            rawPositions.set(memberId, { x, y });
        }
    }

    const positions = new Map();
    for (const [id, point] of rawPositions)
        positions.set(id, { x: point.x - minX, y: point.y - minY });
    return {
        positions,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY)
    };
}

// `anchors` maps cards already on the board to their node, and `anchorUnits`
// are the families joining them to the new cards. A component related to an
// anchor is placed beside it (its positions are then absolute) instead of in
// the packed batch.
async function geneoPlanBoardFamilyLayout({
    personNodes,
    familyUnits,
    originX = 0,
    originY = 0,
    snapToGrid = false,
    owner = 'geneo-board-layout',
    signal = null,
    elkRequest = null,
    anchors = null,
    anchorUnits = [],
    occupied = [],
    genderOf = null
} = {})
{
    const cards = (personNodes || []).filter(Boolean);
    if (!cards.length) return { positions: new Map(), width: 0, height: 0 };
    const cardById = new Map(cards.map(node => [node.id, node]));
    const adjacency = geneoLayoutBuildAdjacency(cards.map(node => node.id), familyUnits || []);
    const visited = new Set();
    const components = [];
    const isolated = [];

    for (const node of cards)
    {
        if (visited.has(node.id)) continue;
        const queue = [node.id];
        const memberIds = [];
        visited.add(node.id);
        while (queue.length)
        {
            const current = queue.shift();
            memberIds.push(current);
            for (const next of adjacency.get(current) || [])
            {
                if (visited.has(next)) continue;
                visited.add(next);
                queue.push(next);
            }
        }
        if (memberIds.length >= 2)
        {
            const memberSet = new Set(memberIds);
            const memberNodes = memberIds.map(id => cardById.get(id)).filter(Boolean);
            const memberUnits = (familyUnits || []).filter(unit =>
            {
                const all = [...(unit.partnerNodeIds || []), ...(unit.childNodeIds || []), ...(unit.siblingNodeIds || [])];
                return all.some(id => memberSet.has(id)) && all.every(id => !cardById.has(id) || memberSet.has(id));
            }).map(unit => ({
                id: unit.id,
                partnerNodeIds: (unit.partnerNodeIds || []).filter(id => memberSet.has(id)),
                childNodeIds: (unit.childNodeIds || []).filter(id => memberSet.has(id)),
                siblingNodeIds: (unit.siblingNodeIds || []).filter(id => memberSet.has(id))
            }));
            components.push({ key: 'c:' + memberIds[0], nodes: memberNodes, units: memberUnits });
        }
        else
        {
            isolated.push(cardById.get(memberIds[0]));
        }
    }

    components.sort((a, b) => b.nodes.length - a.nodes.length || String(a.key).localeCompare(String(b.key)));
    const laidOutComponents = [];
    const absolute = new Map();
    const taken = [...occupied];
    for (const component of components)
    {
        if (signal?.aborted) throw new Error('Layout aborted.');
        const layout = await geneoLayoutFamilyComponentWithElk(component.nodes, component.units,
            { owner: `${owner}:${component.key}`, signal, elkRequest, genderOf });
        const links = geneoAnchorLinks(component.nodes, anchorUnits, anchors);
        if (links.length)
        {
            const placed = geneoPlaceComponentBesideAnchors(component.nodes, layout, links[0], taken, snapToGrid);
            if (placed)
            {
                for (const [id, point] of placed.positions) absolute.set(id, point);
                taken.push(placed.bounds);
                continue;
            }
        }
        laidOutComponents.push({ id: component.key, width: layout.width, height: layout.height, layout });
    }

    for (const node of [...isolated])
    {
        const links = geneoAnchorLinks([node], anchorUnits, anchors);
        if (!links.length) continue;
        const layout = { positions: new Map([[node.id, { x: 0, y: 0 }]]) };
        const placed = geneoPlaceComponentBesideAnchors([node], layout, links[0], taken, snapToGrid);
        if (!placed) continue;
        absolute.set(node.id, placed.positions.get(node.id));
        taken.push(placed.bounds);
        isolated.splice(isolated.indexOf(node), 1);
    }
    const packItems = [
        ...laidOutComponents.map(comp => ({ id: comp.id, width: comp.width, height: comp.height })),
        ...isolated.map(node => ({
            id: 'i:' + node.id,
            width: Math.max(40, Number(node.width) || 220),
            height: Math.max(40, Number(node.height) || 100),
            node
        }))
    ];
    const packed = geneoPackLayoutRectangles(packItems, {
        gapX: GENEO_LAYOUT_GAP_X,
        gapY: GENEO_LAYOUT_GAP_Y,
        originX,
        originY,
        snapToGrid
    });

    const positions = new Map();
    for (const comp of laidOutComponents)
    {
        const compOrigin = packed.positions.get(comp.id);
        for (const [nodeId, point] of comp.layout.positions)
        {
            positions.set(nodeId, {
                x: geneoLayoutSnap(compOrigin.x + point.x, snapToGrid),
                y: geneoLayoutSnap(compOrigin.y + point.y, snapToGrid)
            });
        }
    }
    for (const node of isolated)
    {
        const point = packed.positions.get('i:' + node.id);
        positions.set(node.id, { x: point.x, y: point.y });
    }

    return { positions, width: packed.width, height: packed.height, absolute };
}

// How the cards of a component relate to anchors: each link names the new
// card, the anchor and whether the card is the anchor's parent, child or a
// partner or sibling on its row. The anchor with most links comes first.
function geneoAnchorLinks(nodes, anchorUnits, anchors)
{
    if (!anchors?.size) return [];
    const ids = new Set(nodes.map(node => node.id));
    const links = [];
    for (const unit of anchorUnits || [])
    {
        const role = id => unit.partnerNodeIds.includes(id) ? 'parent'
            : unit.childNodeIds.includes(id) ? 'child' : unit.siblingNodeIds.includes(id) ? 'sibling' : null;
        const members = [...unit.partnerNodeIds, ...unit.childNodeIds, ...unit.siblingNodeIds];
        for (const memberId of members.filter(id => ids.has(id)))
        {
            for (const anchorId of members.filter(id => anchors.has(id)))
            {
                const mine = role(memberId), theirs = role(anchorId);
                const relation = mine === theirs || mine === 'sibling' || theirs === 'sibling' ? 'row'
                    : mine === 'parent' ? 'above' : 'below';
                links.push({ memberId, anchor: anchors.get(anchorId), relation });
            }
        }
    }
    const counts = new Map();
    links.forEach(link => counts.set(link.anchor.id, (counts.get(link.anchor.id) || 0) + 1));
    const rank = { above: 0, below: 0, row: 1 };
    return links.sort((a, b) => counts.get(b.anchor.id) - counts.get(a.anchor.id)
        || rank[a.relation] - rank[b.relation]
        || String(a.anchor.id).localeCompare(String(b.anchor.id)) || String(a.memberId).localeCompare(String(b.memberId)));
}

// Put the linked card where its relation to the anchor says (above it, below
// it, or beside it on its row), then move the component the shortest way that
// keeps that relation until its cards clear the occupied rectangles.
function geneoPlaceComponentBesideAnchors(nodes, layout, link, occupied, snapToGrid)
{
    const { anchor, relation } = link;
    const member = nodes.find(node => node.id === link.memberId);
    const memberPoint = layout.positions.get(member.id);
    const width = node => Number(node.width) || 220;
    const height = node => Number(node.height) || 100;
    const targetX = relation === 'row'
        ? anchor.x + width(anchor) + GENEO_LAYOUT_PARTNER_GAP
        : anchor.x + width(anchor) / 2 - width(member) / 2;
    const targetY = relation === 'above' ? anchor.y - GENEO_LAYOUT_LAYER_GAP - height(member)
        : relation === 'below' ? anchor.y + height(anchor) + GENEO_LAYOUT_LAYER_GAP : anchor.y;
    const dx0 = targetX - memberPoint.x;
    const dy0 = targetY - memberPoint.y;
    const bounds = (dx, dy) => nodes.reduce((box, node) =>
    {
        const point = layout.positions.get(node.id);
        return {
            left: Math.min(box.left, point.x + dx),
            top: Math.min(box.top, point.y + dy),
            right: Math.max(box.right, point.x + dx + width(node)),
            bottom: Math.max(box.bottom, point.y + dy + height(node))
        };
    }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    const margin = GENEO_LAYOUT_GAP_X;
    const hits = box => occupied.filter(rect => rect.left < box.right + margin && rect.right + margin > box.left
        && rect.top < box.bottom + margin && rect.bottom + margin > box.top);
    const directions = relation === 'above' ? ['left', 'right', 'up']
        : relation === 'below' ? ['left', 'right', 'down'] : ['right', 'left', 'up', 'down'];
    let best = null;
    for (const direction of directions)
    {
        let dx = dx0, dy = dy0;
        for (let step = 0; step < 500; step++)
        {
            const box = bounds(dx, dy);
            const blocking = hits(box);
            if (!blocking.length) break;
            if (direction === 'left') dx -= box.right + margin - Math.min(...blocking.map(rect => rect.left));
            else if (direction === 'right') dx += Math.max(...blocking.map(rect => rect.right)) + margin - box.left;
            else if (direction === 'up') dy -= box.bottom + margin - Math.min(...blocking.map(rect => rect.top));
            else dy += Math.max(...blocking.map(rect => rect.bottom)) + margin - box.top;
        }
        const distance = Math.abs(dx - dx0) + Math.abs(dy - dy0);
        if (!hits(bounds(dx, dy)).length && (!best || distance < best.distance)) best = { dx, dy, distance };
    }
    if (!best) return null;
    const { dx, dy } = best;
    const positions = new Map(nodes.map(node =>
    {
        const point = layout.positions.get(node.id);
        return [node.id, { x: geneoLayoutSnap(point.x + dx, snapToGrid), y: geneoLayoutSnap(point.y + dy, snapToGrid) }];
    }));
    return { positions, bounds: bounds(dx, dy) };
}

function geneoPlanDistributeGrid(roots, diagram, { gapX = 40, gapY = 40 } = {})
{
    if (!Array.isArray(roots) || roots.length < 2) return new Map();
    const units = roots.map(root =>
    {
        const groupNodes = typeof geneoObjectGroupNodes === 'function'
            ? geneoObjectGroupNodes([root.id])
            : [root];
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (const member of groupNodes)
        {
            const b = geneoLayoutNodeBounds(member);
            if (!b) continue;
            left = Math.min(left, b.left);
            top = Math.min(top, b.top);
            right = Math.max(right, b.right);
            bottom = Math.max(bottom, b.bottom);
        }
        if (!Number.isFinite(left))
        {
            left = root.x; top = root.y; right = root.x + root.width; bottom = root.y + root.height;
        }
        return {
            id: root.id,
            left,
            top,
            width: Math.max(1, right - left),
            height: Math.max(1, bottom - top)
        };
    });

    const originX = Math.min(...units.map(u => u.left));
    const originY = Math.min(...units.map(u => u.top));
    const avgHeight = units.reduce((sum, u) => sum + u.height, 0) / units.length;
    const rowTolerance = Math.max(24, avgHeight * 0.45);
    units.sort((a, b) =>
    {
        if (Math.abs(a.top - b.top) > rowTolerance) return a.top - b.top;
        return a.left - b.left || String(a.id).localeCompare(String(b.id));
    });

    const snapToGrid = Boolean(diagram?.canvas?.snapToGrid);
    const packed = geneoPackLayoutRectangles(units, { gapX, gapY, originX, originY, snapToGrid });
    const deltas = new Map();
    for (const unit of units)
    {
        const target = packed.positions.get(unit.id);
        if (!target) continue;
        deltas.set(unit.id, {
            dx: target.x - unit.left,
            dy: target.y - unit.top
        });
    }
    return deltas;
}

async function geneoPlanSyncRelativeLayout({
    newNodes,
    anchorNodes,
    familyUnits,
    existingObstacles = [],
    snapToGrid = false,
    owner = 'geneo-sync-relatives',
    signal = null,
    elkRequest = null,
    genderOf = null
} = {})
{
    if (!newNodes?.length) return { status: 'ok', positions: new Map() };
    if (signal?.aborted) return { status: 'aborted', positions: null };
    const newById = new Map(newNodes.map(node => [node.id, node]));
    const anchorById = new Map((anchorNodes || []).map(node => [node.id, node]));
    const internalUnits = (familyUnits || []).filter(unit =>
    {
        const all = [...(unit.partnerNodeIds || []), ...(unit.childNodeIds || []), ...(unit.siblingNodeIds || [])];
        return all.some(id => newById.has(id));
    });

    // Partition only newly added nodes into components so anchors stay strictly fixed.
    const internalAdjacency = geneoLayoutBuildAdjacency(newNodes.map(n => n.id), internalUnits);
    const visited = new Set();
    const components = [];
    for (const node of newNodes)
    {
        if (visited.has(node.id)) continue;
        const queue = [node.id];
        const memberIds = [];
        visited.add(node.id);
        while (queue.length)
        {
            const cur = queue.shift();
            memberIds.push(cur);
            for (const next of internalAdjacency.get(cur) || [])
            {
                if (!visited.has(next)) { visited.add(next); queue.push(next); }
            }
        }
        const memberSet = new Set(memberIds);
        const memberNodes = memberIds.map(id => newById.get(id));
        const memberUnits = internalUnits.filter(unit =>
        {
            const partners = (unit.partnerNodeIds || []).filter(id => memberSet.has(id));
            const children = (unit.childNodeIds || []).filter(id => memberSet.has(id));
            const siblings = (unit.siblingNodeIds || []).filter(id => memberSet.has(id));
            return (partners.length >= 2) || (partners.length >= 1 && children.length >= 1) || (siblings.length >= 2);
        }).map(unit => ({
            id: unit.id,
            partnerNodeIds: (unit.partnerNodeIds || []).filter(id => memberSet.has(id)),
            childNodeIds: (unit.childNodeIds || []).filter(id => memberSet.has(id)),
            siblingNodeIds: (unit.siblingNodeIds || []).filter(id => memberSet.has(id))
        }));
        components.push({ memberSet, memberNodes, memberUnits });
    }

    const placedObstacles = (existingObstacles || [])
        .map(geneoLayoutNodeBounds)
        .filter(Boolean);
    const worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000;
    const positions = new Map();
    const overlapsObstacle = (x, y, w, h) =>
    {
        if (!Number.isFinite(x) || !Number.isFinite(y)
            || x < -worldLimit || y < -worldLimit || x + w > worldLimit || y + h > worldLimit) return true;
        return placedObstacles.some(obs =>
            x < obs.right + 20 && x + w + 20 > obs.left && y < obs.bottom + 20 && y + h + 20 > obs.top);
    };

    for (const comp of components)
    {
        if (signal?.aborted) return { status: 'aborted', positions: null };
        let compLayout;
        try
        {
            compLayout = await geneoLayoutFamilyComponentWithElk(comp.memberNodes, comp.memberUnits,
                { owner, signal, elkRequest, genderOf });
        }
        catch (error)
        {
            return { status: signal?.aborted ? 'aborted' : 'solver-error', positions: null };
        }
        if (signal?.aborted) return { status: 'aborted', positions: null };
        // Choose primary fixed anchor attached to this new component. A new
        // partner of a card on the board stands beside that card, even when
        // the couple's children are on the board too.
        let anchor = null;
        let relationDir = 'beside';
        let partnerUnit = null;
        for (const unit of internalUnits)
        {
            const partners = unit.partnerNodeIds || [];
            const anchorPartner = partners.find(id => anchorById.has(id));
            const newPartner = partners.find(id => comp.memberSet.has(id));
            if (!anchorPartner || !newPartner) continue;
            anchor = anchorById.get(anchorPartner);
            const children = (unit.childNodeIds || []).map(id => anchorById.get(id)).filter(Boolean);
            const childCenter = children.length
                ? children.reduce((sum, child) => sum + child.x + child.width / 2, 0) / children.length : null;
            partnerUnit = { anchorPartner, newPartner, childCenter };
            break;
        }
        for (const unit of partnerUnit ? [] : internalUnits)
        {
            const partners = unit.partnerNodeIds || [];
            const children = unit.childNodeIds || [];
            const anchorPartner = partners.find(id => anchorById.has(id));
            const anchorChild = children.find(id => anchorById.has(id));
            const newPartner = partners.find(id => comp.memberSet.has(id));
            const newChild = children.find(id => comp.memberSet.has(id));
            if (newPartner && anchorChild) { anchor = anchorById.get(anchorChild); relationDir = 'above'; break; }
            if (anchorPartner && newChild) { anchor = anchorById.get(anchorPartner); relationDir = 'below'; break; }
            const anchorSib = (unit.siblingNodeIds || []).find(id => anchorById.has(id));
            const newSib = (unit.siblingNodeIds || []).find(id => comp.memberSet.has(id));
            if (anchorSib && newSib) { anchor = anchorById.get(anchorSib); relationDir = 'beside'; break; }
        }
        if (!anchor && anchorNodes?.length) anchor = anchorNodes[0];

        const baseAnchor = anchor || { x: 0, y: 0, width: 220, height: 100 };
        const startX = geneoLayoutSnap(
            relationDir === 'beside'
                ? baseAnchor.x + baseAnchor.width + 80
                : baseAnchor.x + (baseAnchor.width - compLayout.width) / 2,
            snapToGrid
        );
        const startY = geneoLayoutSnap(
            relationDir === 'above'
                ? baseAnchor.y - compLayout.height - GENEO_LAYOUT_LAYER_GAP
                : relationDir === 'below'
                    ? baseAnchor.y + baseAnchor.height + GENEO_LAYOUT_LAYER_GAP
                    : baseAnchor.y,
            snapToGrid
        );
        const fits = (tx, ty) => comp.memberNodes.every(member =>
        {
            const rel = compLayout.positions.get(member.id);
            const w = Math.max(40, Number(member.width) || 220);
            const h = Math.max(40, Number(member.height) || 100);
            return !overlapsObstacle(tx + rel.x, ty + rel.y, w, h);
        });
        let chosen = null;
        if (partnerUnit)
        {
            // The partner stands on the side of the couple's children already
            // on the board; without them, as in the Family Tree, a wife stands
            // right of her husband. A further partner takes the other side.
            const left = geneoLayoutSnap(baseAnchor.x - compLayout.width - 80, snapToGrid);
            const leftFirst = partnerUnit.childCenter !== null
                ? partnerUnit.childCenter < baseAnchor.x + baseAnchor.width / 2
                : genderOf?.(anchorById.get(partnerUnit.anchorPartner)) === 'female'
                    || genderOf?.(newById.get(partnerUnit.newPartner)) === 'male';
            for (const x of leftFirst ? [left, startX] : [startX, left])
                if (!chosen && fits(x, startY)) chosen = { x, y: startY };
        }
        const stepX = Math.max(compLayout.width, 220) + 60;
        const stepY = Math.max(compLayout.height, 120) + 60;
        for (let attempt = 0; !chosen && attempt < 256; attempt++)
        {
            const ring = Math.floor(attempt / 4);
            const dir = attempt % 4;
            const ox = attempt === 0 ? 0 : (dir === 0 ? 1 : dir === 1 ? -1 : 0) * ((ring + 1) * stepX);
            const oy = attempt === 0 ? 0 : (dir === 2 ? 1 : dir === 3 ? -1 : 0) * ((ring + 1) * stepY);
            const tx = geneoLayoutSnap(startX + ox, snapToGrid);
            const ty = geneoLayoutSnap(startY + oy, snapToGrid);
            if (fits(tx, ty)) chosen = { x: tx, y: ty };
        }
        if (!chosen) return { status: 'no-room', positions: null };

        for (const member of comp.memberNodes)
        {
            const rel = compLayout.positions.get(member.id);
            const px = geneoLayoutSnap(chosen.x + rel.x, snapToGrid);
            const py = geneoLayoutSnap(chosen.y + rel.y, snapToGrid);
            positions.set(member.id, { x: px, y: py });
            placedObstacles.push({
                left: px,
                top: py,
                right: px + (Number(member.width) || 220),
                bottom: py + (Number(member.height) || 100)
            });
        }
    }

    return { status: 'ok', positions };
}
