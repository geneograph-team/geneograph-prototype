/* Relationship-aware board placement, packing, and ELK layout planning for Geneograph. */

const GENEO_LAYOUT_GAP_X = 80;
const GENEO_LAYOUT_GAP_Y = 80;
const GENEO_LAYOUT_LAYER_GAP = 80;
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

function geneoBoardContentBounds(diagram)
{
    const nodes = (diagram?.nodes || []).filter(node => node && node.visible !== false);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const node of nodes)
    {
        const bounds = geneoLayoutNodeBounds(node);
        if (!bounds) continue;
        left = Math.min(left, bounds.left);
        top = Math.min(top, bounds.top);
        right = Math.max(right, bounds.right);
        bottom = Math.max(bottom, bounds.bottom);
    }
    if (!Number.isFinite(left) || !Number.isFinite(top)
        || !Number.isFinite(right) || !Number.isFinite(bottom)) return null;
    return { left, top, right, bottom };
}

function geneoPlaceBatchOutsideBounds(batchWidth, batchHeight, existingBounds, snapToGrid = false)
{
    const worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000;
    const width = Math.max(1, batchWidth);
    const height = Math.max(1, batchHeight);
    if (!existingBounds)
    {
        return {
            x: geneoLayoutSnap(-width / 2, snapToGrid),
            y: geneoLayoutSnap(-height / 2, snapToGrid)
        };
    }
    const existingWidth = existingBounds.right - existingBounds.left;
    const existingHeight = existingBounds.bottom - existingBounds.top;
    const placeRight = existingWidth <= existingHeight * 1.4
        && existingBounds.right + GENEO_LAYOUT_BATCH_MARGIN + width <= worldLimit;
    const rawX = placeRight
        ? existingBounds.right + GENEO_LAYOUT_BATCH_MARGIN
        : existingBounds.left;
    const rawY = placeRight
        ? existingBounds.top
        : existingBounds.bottom + GENEO_LAYOUT_BATCH_MARGIN;
    return {
        x: Math.max(-worldLimit, Math.min(worldLimit - width, geneoLayoutSnap(rawX, snapToGrid))),
        y: Math.max(-worldLimit, Math.min(worldLimit - height, geneoLayoutSnap(rawY, snapToGrid)))
    };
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
    const personCardCounts = new Map();
    const nodeByPersonId = new Map();
    for (const node of cards)
    {
        if (!node.personId) continue;
        personCardCounts.set(node.personId, (personCardCounts.get(node.personId) || 0) + 1);
    }
    for (const node of cards)
    {
        if (node.personId && personCardCounts.get(node.personId) === 1)
            nodeByPersonId.set(node.personId, node.id);
    }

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
                : (family?.partnerIds || []).map(pid => nodeByPersonId.get(pid)).filter(Boolean);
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

async function geneoLayoutFamilyComponentWithElk(componentNodes, componentUnits, {
    owner = 'geneo-board-layout',
    signal = null,
    elkRequest = null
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
    const children = sortedNodes.map(node => ({
        id: 'n:' + node.id,
        width: Math.max(40, Number(node.width) || 220),
        height: Math.max(40, Number(node.height) || 100)
    }));
    const edges = [];
    const sortedUnits = [...(componentUnits || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));

    for (const unit of sortedUnits)
    {
        const partners = [...(unit.partnerNodeIds || [])].sort((a, b) => String(a).localeCompare(String(b)));
        const unitChildren = [...(unit.childNodeIds || [])].sort((a, b) => String(a).localeCompare(String(b)));
        const siblings = [...(unit.siblingNodeIds || [])].sort((a, b) => String(a).localeCompare(String(b)));
        if (partners.length >= 2)
        {
            const junctionId = 'u:' + unit.id;
            children.push({ id: junctionId, width: 40, height: 40 });
            partners.forEach((pid, idx) =>
                edges.push({ id: `e:${unit.id}:p:${idx}`, sources: ['n:' + pid], targets: [junctionId] }));
            unitChildren.forEach((cid, idx) =>
                edges.push({ id: `e:${unit.id}:c:${idx}`, sources: [junctionId], targets: ['n:' + cid] }));
        }
        else if (partners.length === 1 && unitChildren.length >= 1)
        {
            unitChildren.forEach((cid, idx) =>
                edges.push({ id: `e:${unit.id}:sc:${idx}`, sources: ['n:' + partners[0]], targets: ['n:' + cid] }));
        }
        else if (siblings.length >= 2)
        {
            const sibId = 's:' + unit.id;
            children.push({ id: sibId, width: 40, height: 40 });
            siblings.forEach((sid, idx) =>
                edges.push({ id: `e:${unit.id}:sib:${idx}`, sources: [sibId], targets: ['n:' + sid] }));
        }
    }

    const graph = {
        id: 'root',
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'DOWN',
            'elk.edgeRouting': 'ORTHOGONAL',
            'elk.spacing.nodeNode': String(GENEO_LAYOUT_GAP_X),
            'elk.layered.spacing.nodeNodeBetweenLayers': String(GENEO_LAYOUT_LAYER_GAP),
            'elk.layered.spacing.edgeNodeBetweenLayers': '40',
            'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
            'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX'
        },
        children,
        edges
    };

    const result = await solver(graph, { owner, signal, timeoutMs: GENEO_LAYOUT_ELK_TIMEOUT_MS });
    const laidOutById = new Map((result?.children || []).map(child => [child.id, child]));
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const rawPositions = new Map();
    for (const node of sortedNodes)
    {
        const entry = laidOutById.get('n:' + node.id);
        if (!entry || !Number.isFinite(entry.x) || !Number.isFinite(entry.y))
            throw new Error(`Invalid ELK layout coordinates for node ${node.id}.`);
        const w = Math.max(40, Number(node.width) || 220);
        const h = Math.max(40, Number(node.height) || 100);
        minX = Math.min(minX, entry.x);
        minY = Math.min(minY, entry.y);
        maxX = Math.max(maxX, entry.x + w);
        maxY = Math.max(maxY, entry.y + h);
        rawPositions.set(node.id, { x: entry.x, y: entry.y });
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

async function geneoPlanBoardFamilyLayout({
    personNodes,
    familyUnits,
    originX = 0,
    originY = 0,
    snapToGrid = false,
    owner = 'geneo-board-layout',
    signal = null,
    elkRequest = null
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
    for (const component of components)
    {
        if (signal?.aborted) throw new Error('Layout aborted.');
        const layout = await geneoLayoutFamilyComponentWithElk(component.nodes, component.units,
            { owner: `${owner}:${component.key}`, signal, elkRequest });
        laidOutComponents.push({ id: component.key, width: layout.width, height: layout.height, layout });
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

    return { positions, width: packed.width, height: packed.height };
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
    elkRequest = null
} = {})
{
    if (!newNodes?.length) return new Map();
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
        if (Math.abs(x) + w > worldLimit || Math.abs(y) + h > worldLimit) return true;
        return placedObstacles.some(obs =>
            x < obs.right + 20 && x + w + 20 > obs.left && y < obs.bottom + 20 && y + h + 20 > obs.top);
    };

    for (const comp of components)
    {
        if (signal?.aborted) return null;
        let compLayout;
        try
        {
            compLayout = await geneoLayoutFamilyComponentWithElk(comp.memberNodes, comp.memberUnits,
                { owner, signal, elkRequest });
        }
        catch
        {
            return null;
        }
        // Choose primary fixed anchor attached to this new component.
        let anchor = null;
        let relationDir = 'beside';
        for (const unit of internalUnits)
        {
            const partners = unit.partnerNodeIds || [];
            const children = unit.childNodeIds || [];
            const anchorPartner = partners.find(id => anchorById.has(id));
            const anchorChild = children.find(id => anchorById.has(id));
            const newPartner = partners.find(id => comp.memberSet.has(id));
            const newChild = children.find(id => comp.memberSet.has(id));
            if (newPartner && anchorChild) { anchor = anchorById.get(anchorChild); relationDir = 'above'; break; }
            if (anchorPartner && newChild) { anchor = anchorById.get(anchorPartner); relationDir = 'below'; break; }
            if (anchorPartner && newPartner) { anchor = anchorById.get(anchorPartner); relationDir = 'beside'; break; }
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

        let chosen = null;
        const stepX = Math.max(compLayout.width, 220) + 60;
        const stepY = Math.max(compLayout.height, 120) + 60;
        for (let attempt = 0; attempt < 256; attempt++)
        {
            const ring = Math.floor(attempt / 4);
            const dir = attempt % 4;
            const ox = attempt === 0 ? 0 : (dir === 0 ? 1 : dir === 1 ? -1 : 0) * ((ring + 1) * stepX);
            const oy = attempt === 0 ? 0 : (dir === 2 ? 1 : dir === 3 ? -1 : 0) * ((ring + 1) * stepY);
            const tx = geneoLayoutSnap(startX + ox, snapToGrid);
            const ty = geneoLayoutSnap(startY + oy, snapToGrid);
            let clear = true;
            for (const member of comp.memberNodes)
            {
                const rel = compLayout.positions.get(member.id);
                const w = Math.max(40, Number(member.width) || 220);
                const h = Math.max(40, Number(member.height) || 100);
                if (overlapsObstacle(tx + rel.x, ty + rel.y, w, h)) { clear = false; break; }
            }
            if (clear) { chosen = { x: tx, y: ty }; break; }
        }
        if (!chosen) return null;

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

    return positions;
}
