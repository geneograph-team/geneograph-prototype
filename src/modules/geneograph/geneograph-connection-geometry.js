// Geneograph connection geometry: family junctions, routes, paths, hit tests and waypoints.

function geneoCanvasPointForNode(node, port = 'bottom')
{
    if (!node) return { x: 0, y: 0 };
    if (port === 'top') return { x: node.x + node.width / 2, y: node.y };
    if (port === 'left') return { x: node.x, y: node.y + node.height / 2 };
    if (port === 'right') return { x: node.x + node.width, y: node.y + node.height / 2 };
    return { x: node.x + node.width / 2, y: node.y + node.height };
}

function geneoPartnerConnectionForFamily(familyId)
{
    const diagram = selectedGeneographDiagram();
    return diagram && geneoPartnerLine(diagram, familyId) || null;
}

function geneoPolylineMidpoint(points)
{
    const segments = (Array.isArray(points) ? points : []).slice(0, -1).map((start, index) =>
    {
        const end = points[index + 1];
        return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) };
    }).filter(segment => segment.length > 0);
    const totalLength = segments.reduce((sum, segment) => sum + segment.length, 0);
    if (!segments.length || !totalLength) return null;
    let remaining = totalLength / 2;
    for (const segment of segments)
    {
        if (remaining <= segment.length)
        {
            const progress = remaining / segment.length;
            return {
                x: segment.start.x + (segment.end.x - segment.start.x) * progress,
                y: segment.start.y + (segment.end.y - segment.start.y) * progress
            };
        }
        remaining -= segment.length;
    }
    return { ...segments.at(-1).end };
}

// The straight parts of a route between its rounded corners, with where each
// raw segment starts along the whole route.
function geneoRouteStraightSegments(points, radius)
{
    let offset = 0;
    return points.slice(0, -1).map((rawStart, index) =>
    {
        const rawEnd = points[index + 1];
        const length = Math.hypot(rawEnd.x - rawStart.x, rawEnd.y - rawStart.y);
        const from = offset;
        offset += length;
        if (length < 1) return null;
        const startCut = geneoConnectionCornerCut(points, index, radius) / length;
        const endCut = geneoConnectionCornerCut(points, index + 1, radius) / length;
        const coordinate = value => radius ? Number(value.toFixed(2)) : Math.round(value);
        const start = { x: coordinate(rawStart.x + (rawEnd.x - rawStart.x) * startCut),
            y: coordinate(rawStart.y + (rawEnd.y - rawStart.y) * startCut) };
        const end = { x: coordinate(rawEnd.x - (rawEnd.x - rawStart.x) * endCut),
            y: coordinate(rawEnd.y - (rawEnd.y - rawStart.y) * endCut) };
        return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y),
            from: from + length * startCut, to: from + length * (1 - endCut),
            horizontal: Math.abs(start.y - end.y) < .001 };
    }).filter(segment => segment?.length > 1);
}

// The middle of a line: the center of its longest horizontal part, else of its longest part.
function geneoRouteMiddle(points, radius)
{
    const segment = geneoRouteStraightSegments(points, radius)
        .sort((a, b) => Number(b.horizontal) - Number(a.horizontal) || b.length - a.length)[0];
    if (!segment) return null;
    const midpoint = { x: (segment.start.x + segment.end.x) / 2,
        y: (segment.start.y + segment.end.y) / 2 };
    if (!selectedGeneographDiagram()?.canvas.snapToGrid) return { point: midpoint, segment };
    const clamp = (value, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), value));
    if (segment.horizontal)
        return { point: { x: clamp(snapGeneographCoordinate(midpoint.x), segment.start.x, segment.end.x), y: segment.start.y }, segment };
    if (Math.abs(segment.start.x - segment.end.x) < .001)
        return { point: { x: segment.start.x, y: clamp(snapGeneographCoordinate(midpoint.y), segment.start.y, segment.end.y) }, segment };
    return { point: midpoint, segment };
}

// Where a line attached to another line meets it: `at` is the share of the
// route, and without it the line attaches to the middle.
function geneoLineAnchor(reference, routes = null)
{
    const connection = getGeneographConnection(reference?.connectionId);
    if (!connection) return null;
    const points = geneoConnectionPoints(connection, routes);
    const radius = geneoEffectiveConnectionStyle(connection).cornerRadius;
    const middle = Number.isFinite(reference.at) ? null : geneoRouteMiddle(points, radius);
    if (middle) return middle;
    const segments = geneoRouteStraightSegments(points, radius);
    if (!segments.length) return { point: { ...points[0] }, segment: null };
    const length = points.slice(1).reduce((sum, point, index) =>
        sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
    const distance = length * (reference.at ?? .5);
    const gap = segment => Math.max(segment.from - distance, distance - segment.to, 0);
    const segment = segments.reduce((best, item) => gap(item) < gap(best) ? item : best);
    const share = Math.max(0, Math.min(1, (distance - segment.from) / (segment.to - segment.from)));
    return { segment, point: { x: segment.start.x + (segment.end.x - segment.start.x) * share,
        y: segment.start.y + (segment.end.y - segment.start.y) * share } };
}

function geneoLineMiddleReference(connection)
{
    return connection.kind === 'family-partner' && connection.familyId
        ? { familyId: connection.familyId, port: 'bottom' } : { connectionId: connection.id };
}

// The place on the given lines closest to a canvas point, as a line end. It
// snaps to the middle, which on a partner line is the family's own point.
function geneoLineReferenceAt(lines, point, snapDistance = 0)
{
    let best = null;
    for (const { connection, points } of lines)
    {
        let offset = 0;
        points.slice(1).forEach((end, index) =>
        {
            const start = points[index];
            const length = Math.hypot(end.x - start.x, end.y - start.y);
            const share = length ? Math.max(0, Math.min(1, ((point.x - start.x) * (end.x - start.x)
                + (point.y - start.y) * (end.y - start.y)) / (length * length))) : 0;
            const distance = Math.hypot(start.x + (end.x - start.x) * share - point.x,
                start.y + (end.y - start.y) * share - point.y);
            if (!best || distance < best.distance - .001) best = { connection, distance, along: offset + length * share, points };
            offset += length;
        });
    }
    if (!best) return null;
    const { connection, points, along } = best;
    const middle = geneoRouteMiddle(points, geneoEffectiveConnectionStyle(connection).cornerRadius)?.point;
    if (middle && Math.hypot(middle.x - point.x, middle.y - point.y) <= snapDistance)
        return geneoLineMiddleReference(connection);
    const total = points.slice(1).reduce((sum, end, index) =>
        sum + Math.hypot(end.x - points[index].x, end.y - points[index].y), 0);
    return { connectionId: connection.id, at: total ? Number((along / total).toFixed(4)) : .5 };
}

// Lines of one family are routed together and share a rail. Visual lines made
// from them keep that route through `branchId`.
function geneoFamilyRouteId(connection)
{
    if (connection?.kind === 'family-child') return connection.familyId || null;
    return connection?.kind === 'visual' && connection.branchId || null;
}

function geneoUsesFamilyRoute(connection)
{
    return connection?.kind === 'family-child' || Boolean(geneoFamilyRouteId(connection));
}

// Connection IDs with every line attached to them, directly or further along.
function geneoAttachedConnectionIds(diagram, connectionIds)
{
    const ids = new Set(connectionIds);
    const attached = diagram.connections.filter(connection => connection.source?.connectionId || connection.target?.connectionId);
    for (let changed = true; changed;)
    {
        changed = false;
        for (const connection of attached)
        {
            if (ids.has(connection.id) || !ids.has(connection.source.connectionId) && !ids.has(connection.target.connectionId)) continue;
            ids.add(connection.id);
            changed = true;
        }
    }
    return ids;
}

// Lines whose ends exist and do not lead back to themselves through other lines.
function geneoResolvableConnectionIds(connections, nodeIds, familyIds)
{
    const resolved = new Set();
    const ready = reference => reference?.nodeId ? nodeIds.has(reference.nodeId)
        : reference?.familyId ? familyIds.has(reference.familyId) : resolved.has(reference?.connectionId);
    let pending = connections;
    for (let size = -1; size !== resolved.size;)
    {
        size = resolved.size;
        pending = pending.filter(connection =>
        {
            const lineEnd = connection.source?.connectionId || connection.target?.connectionId;
            if (lineEnd && connection.kind !== 'visual' || !ready(connection.source) || !ready(connection.target)) return true;
            resolved.add(connection.id);
            return false;
        });
    }
    return resolved;
}

function geneoFamilyJunction(familyId)
{
    const family = getGeneographFamily(familyId);
    const nodes = geneoFamilyPartnerNodes(family, selectedGeneographDiagram());
    if (!nodes.length) return { x: 0, y: 0 };
    if (nodes.length === 1) return geneoCanvasPointForNode(nodes[0], 'bottom');
    const partnerConnection = geneoPartnerConnectionForFamily(familyId);
    const middle = partnerConnection && geneoRouteMiddle(geneoConnectionPoints(partnerConnection),
        geneoEffectiveConnectionStyle(partnerConnection).cornerRadius);
    if (middle) return middle.point;
    const first = geneoCanvasPointForNode(nodes[0], nodes[0].x < nodes[1].x ? 'right' : 'left');
    const second = geneoCanvasPointForNode(nodes[1], nodes[0].x < nodes[1].x ? 'left' : 'right');
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function geneoConnectionPoint(reference, routes = null)
{
    if (reference?.connectionId) return geneoLineAnchor(reference, routes)?.point || { x: 0, y: 0 };
    if (reference?.familyId) return geneoFamilyJunction(reference.familyId);
    return geneoCanvasPointForNode(getGeneographNode(reference?.nodeId), reference?.port);
}

// The ends a line is drawn from. A partner line without hand-made bends joins
// the facing sides of its two cards, wherever they are now; a bent one keeps
// its saved sides, so code that adds the first bend saves these ends with it.
function geneoConnectionEnds(connection, nodeFor = getGeneographNode)
{
    const { source, target } = connection;
    const sideways = reference => reference?.nodeId && ['left', 'right'].includes(reference.port);
    if (connection.kind !== 'family-partner' || !sideways(source) || !sideways(target)
        || connection.route?.mode === 'manual' && connection.route.waypoints?.length) return { source, target };
    const first = nodeFor(source.nodeId), second = nodeFor(target.nodeId);
    const distance = first && second ? second.x + second.width / 2 - first.x - first.width / 2 : 0;
    if (!distance) return { source, target };
    return { source: { ...source, port: distance > 0 ? 'right' : 'left' },
        target: { ...target, port: distance > 0 ? 'left' : 'right' } };
}

// The cards an automatic line keeps clear of. `span` limits them to those a line between its
// `left` and `right` can touch.
function geneoAutomaticObstacleRects(diagram, excludedNodeIds, span = null)
{
    const shared = geneoDiagramIndexPart(diagram, 'obstacles', () =>
    {
        const rects = geneoCollectObstacleRects(diagram);
        return { rects, byLeft: [...rects].sort((a, b) => a.left - b.left),
            width: rects.reduce((most, rect) => Math.max(most, rect.right - rect.left), 0) };
    });
    const allowed = rect => !excludedNodeIds?.has(rect.id);
    if (!shared) return geneoCollectObstacleRects(diagram).filter(allowed);
    if (!span) return shared.rects.filter(allowed);
    const near = [];
    let low = 0, high = shared.byLeft.length;
    while (low < high)
    {
        const middle = low + high >> 1;
        if (shared.byLeft[middle].left < span.left - shared.width) low = middle + 1;
        else high = middle;
    }
    for (; shared.byLeft[low]?.left <= span.right; low++)
        if (shared.byLeft[low].right >= span.left && allowed(shared.byLeft[low])) near.push(shared.byLeft[low]);
    return near;
}

function geneoCollectObstacleRects(diagram)
{
    const rects = [];
    for (const node of diagram?.nodes || [])
    {
        if (!node || node.visible === false || node.type === 'panel') continue;
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y)
            || !Number.isFinite(node.width) || !Number.isFinite(node.height)) continue;
        rects.push({
            id: node.id,
            left: node.x,
            top: node.y,
            right: node.x + node.width,
            bottom: node.y + node.height
        });
    }
    return rects;
}

function geneoAxisSegmentHitsRect(a, b, rect)
{
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    if (maxX <= rect.left + 1 || minX >= rect.right - 1
        || maxY <= rect.top + 1 || minY >= rect.bottom - 1) return false;
    if (Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1) return true;
    const inset = { left: rect.left + 1, top: rect.top + 1, right: rect.right - 1, bottom: rect.bottom - 1 };
    const corners = [
        { x: inset.left, y: inset.top }, { x: inset.right, y: inset.top },
        { x: inset.right, y: inset.bottom }, { x: inset.left, y: inset.bottom }
    ];
    return geneoPointInsideRect(a, inset) || geneoPointInsideRect(b, inset)
        || corners.some((corner, idx) => geneoSegmentsIntersect(a, b, corner, corners[(idx + 1) % 4]));
}

// Route candidates are tried against every card on each step of a drag, so this stops at the
// first hit and skips cards outside the route's box.
function geneoPolylineIsClear(points, obstacles)
{
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { x, y } of points)
    {
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
    }
    for (const rect of obstacles)
    {
        if (right <= rect.left + 1 || left >= rect.right - 1 || bottom <= rect.top + 1 || top >= rect.bottom - 1) continue;
        for (let i = 0; i < points.length - 1; i++)
            if (geneoAxisSegmentHitsRect(points[i], points[i + 1], rect)) return false;
    }
    return true;
}

function geneoPolylineHitsObstacles(points, obstacles)
{
    if (!obstacles?.length || !Array.isArray(points) || points.length < 2) return [];
    const hit = [];
    for (const rect of obstacles)
    {
        for (let i = 0; i < points.length - 1; i++)
        {
            if (geneoAxisSegmentHitsRect(points[i], points[i + 1], rect))
            {
                hit.push(rect);
                break;
            }
        }
    }
    return hit;
}

function geneoDetourHorizontalPartnerRoute(start, end, sourcePort, targetPort, obstacles, snap)
{
    const stub = 20;
    const stubA = sourcePort === 'left' ? start.x - stub : sourcePort === 'right' ? start.x + stub : start.x;
    const stubB = targetPort === 'left' ? end.x - stub : targetPort === 'right' ? end.x + stub : end.x;
    const directStub = [start, { x: stubA, y: start.y }, { x: stubB, y: end.y }, end];
    const minY = Math.min(start.y, end.y) - 60;
    const maxY = Math.max(start.y, end.y) + 60;
    const minX = Math.min(stubA, stubB);
    const maxX = Math.max(stubA, stubB);
    const spanBlockers = obstacles.filter(r => r.right > minX && r.left < maxX && r.bottom > minY && r.top < maxY);
    const refBlockers = spanBlockers.length ? spanBlockers : geneoPolylineHitsObstacles(directStub, obstacles);
    if (!refBlockers.length) return null;

    const minTop = Math.min(...refBlockers.map(r => r.top));
    const maxBottom = Math.max(...refBlockers.map(r => r.bottom));
    const clear = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
    const midY = (start.y + end.y) / 2;
    const lanes = [];
    for (let step = 0; step < 6; step++)
    {
        const offset = step * 40;
        const above = snap ? snapGeneographCoordinate(minTop - clear - offset) : Math.round(minTop - clear - offset);
        const below = snap ? snapGeneographCoordinate(maxBottom + clear + offset) : Math.round(maxBottom + clear + offset);
        lanes.push(above, below);
    }
    lanes.sort((a, b) => Math.abs(a - midY) - Math.abs(b - midY));
    for (const laneY of lanes)
    {
        const candidate = [
            start,
            { x: stubA, y: start.y },
            { x: stubA, y: laneY },
            { x: stubB, y: laneY },
            { x: stubB, y: end.y },
            end
        ];
        if (geneoPolylineIsClear(candidate, obstacles)) return candidate;
    }
    return null;
}

function geneoFamilyChildBusGroups(diagram = selectedGeneographDiagram())
{
    return geneoWithDiagramIndex(() => geneoFamilyChildBusGroupsBody(diagram));
}

function geneoFamilyChildBusGroupsBody(diagram)
{
    const candidates = new Map();
    for (const connection of diagram?.connections || [])
    {
        const routeId = geneoFamilyRouteId(connection);
        if (!routeId || connection.route?.mode === 'manual' || connection.target?.port !== 'top'
            || !geneoConnectionEffectiveVisible(connection)) continue;
        const source = connection.source || {};
        const sourceKey = geneoRailSourceKey(source);
        const style = geneoEffectiveConnectionStyle(connection, diagram);
        const styleKey = JSON.stringify([style.line?.color, style.line?.opacity,
            style.line?.enabled, style.width, style.pattern, style.cornerRadius]);
        const key = JSON.stringify([connection.kind, routeId, sourceKey, source.port, styleKey]);
        if (!candidates.has(key)) candidates.set(key, []);
        candidates.get(key).push(connection);
    }
    const buses = [];
    const byConnection = new Map();
    const claims = [];
    const singles = [];
    for (const group of candidates.values())
    {
        if (group.length < 2)
        {
            singles.push(group[0]);
            continue;
        }
        const start = geneoConnectionPoint(group[0].source);
        const ends = new Map(group.map(connection =>
            [connection.id, geneoConnectionPoint(connection.target)]));
        const sourceNodes = typeof geneoConnectionReferenceNodes === 'function'
            ? geneoConnectionReferenceNodes(group[0].source)
            : [];
        const parentBottom = Math.max(start.y, ...sourceNodes.map(node => node.y + node.height));
        const lowerBound = parentBottom + GENEO_GRID_SIZE;
        const upperBound = Math.min(...[...ends.values()].map(point => point.y)) - GENEO_GRID_SIZE;
        if (lowerBound > upperBound) continue;
        const savedRailY = group.find(connection => Number.isFinite(connection.route?.railY))?.route.railY;
        let railY = Math.max(lowerBound, Math.min(upperBound,
            savedRailY ?? (lowerBound + upperBound) / 2));
        if (diagram.canvas.snapToGrid)
        {
            const firstGridY = Math.ceil(lowerBound / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
            const lastGridY = Math.floor(upperBound / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
            if (firstGridY > lastGridY) continue;
            railY = Math.max(firstGridY, Math.min(lastGridY, snapGeneographCoordinate(railY)));
        }
        const childXs = [...ends.values()].map(point => point.x);
        const minX = Math.min(start.x, ...childXs);
        const maxX = Math.max(start.x, ...childXs);
        let busClear = null;
        if (!Number.isFinite(savedRailY))
        {
            const excluded = new Set(sourceNodes.map(node => node.id));
            const obstacles = geneoAutomaticObstacleRects(diagram, excluded, { left: minX, right: maxX });
            busClear = candY => geneoFamilyChildRouteClear(obstacles, start, ends, minX, maxX, candY, group);
            if (!busClear(railY))
            {
                // Feasibility changes only at obstacle boundaries. Try the
                // nearest legal rail candidates, rather than scan the world.
                const snap = Boolean(diagram.canvas.snapToGrid);
                const floor = y => snap ? Math.floor(y / GENEO_GRID_SIZE) * GENEO_GRID_SIZE : Math.floor(y);
                const ceil = y => snap ? Math.ceil(y / GENEO_GRID_SIZE) * GENEO_GRID_SIZE : Math.ceil(y);
                const lanes = new Set([ceil(lowerBound), floor(upperBound)]);
                for (const rect of geneoAutomaticObstacleRects(diagram, excluded))
                {
                    lanes.add(floor(rect.top));
                    lanes.add(ceil(rect.bottom));
                }
                const clearRail = [...lanes].filter(y => y >= lowerBound && y <= upperBound)
                    .sort((a, b) => Math.abs(a - railY) - Math.abs(b - railY) || a - b).find(busClear);
                // No viable shared bus: let the individual automatic routes
                // use their normal obstacle-aware detours instead.
                if (clearRail === undefined) continue;
                railY = clearRail;
            }
        }
        const bus = {
            connectionIds: group.map(connection => connection.id),
            start, ends, railY, lowerBound, upperBound,
            minX,
            maxX,
            arrowStart: group.some(connection => ['start', 'both'].includes(geneoEffectiveConnectionStyle(connection, diagram).arrows)),
            style: geneoEffectiveConnectionStyle(group[0], diagram)
        };
        buses.push(bus);
        bus.connectionIds.forEach(id => byConnection.set(id, bus));
        claims.push({ owner: bus, key: bus.connectionIds[0], familyId: geneoFamilyRouteId(group[0]), sourceKey: geneoRailSourceKey(group[0].source), y: railY,
            lower: lowerBound, upper: upperBound, minX, maxX, fixed: Number.isFinite(savedRailY),
            clear: busClear });
    }
    const laneByConnection = new Map();
    for (const connection of singles)
    {
        const claim = geneoSingleChildRailClaim(connection, diagram);
        if (claim) claims.push(claim);
    }
    geneoAssignFamilyRailLanes(claims, Boolean(diagram?.canvas?.snapToGrid));
    for (const claim of claims)
    {
        if (claim.owner.connectionIds) claim.owner.railY = claim.y;
        else laneByConnection.set(claim.owner.id, claim.y);
    }
    return { buses, byConnection, laneByConnection };
}

// A rail is clear when the trunk, the rail and every branch stay off
// unrelated cards. `ends` maps each connection ID to its child point.
function geneoFamilyChildRouteClear(obstacles, start, ends, minX, maxX, candY, connections)
{
    if (!geneoPolylineIsClear([start, { x: start.x, y: candY }], obstacles)
        || !geneoPolylineIsClear([{ x: minX, y: candY }, { x: maxX, y: candY }], obstacles)) return false;
    return connections.every(connection =>
    {
        const end = ends.get(connection.id);
        return !obstacles.some(rect => rect.id !== connection.target?.nodeId
            && geneoAxisSegmentHitsRect({ x: end.x, y: candY }, end, rect));
    });
}

// An automatic single child line has a rail too: the horizontal between the
// parents and the child. It joins the lane assignment so it does not lie on
// another family's rail.
function geneoSingleChildRailClaim(connection, diagram)
{
    const start = geneoConnectionPoint(connection.source);
    const end = geneoConnectionPoint(connection.target);
    if (!['top', 'bottom'].includes(connection.source?.port) && !connection.source?.familyId
        && !connection.source?.connectionId) return null;
    if (Math.abs(start.x - end.x) < 4 || end.y - start.y < 4) return null;
    const sourceNodes = typeof geneoConnectionReferenceNodes === 'function'
        ? geneoConnectionReferenceNodes(connection.source) : [];
    const targetNodes = typeof geneoConnectionReferenceNodes === 'function'
        ? geneoConnectionReferenceNodes(connection.target) : [];
    let obstacles = null;
    const parentBottom = Math.max(start.y, ...sourceNodes.map(node => node.y + node.height));
    const lower = parentBottom + GENEO_GRID_SIZE;
    const upper = end.y - GENEO_GRID_SIZE;
    if (lower > upper) return null;
    // Midway between the parents' cards and the child, as a family bus is,
    // not between the couple's partner line and the child.
    const middle = (parentBottom + end.y) / 2;
    const y = diagram?.canvas?.snapToGrid ? Math.max(Math.ceil(lower / GENEO_GRID_SIZE) * GENEO_GRID_SIZE,
        Math.min(Math.floor(upper / GENEO_GRID_SIZE) * GENEO_GRID_SIZE, snapGeneographCoordinate(middle))) : Math.round(middle);
    return {
        owner: connection,
        key: connection.id,
        familyId: geneoFamilyRouteId(connection),
        sourceKey: geneoRailSourceKey(connection.source),
        y,
        lower,
        upper,
        minX: Math.min(start.x, end.x),
        maxX: Math.max(start.x, end.x),
        fixed: false,
        clear: candY =>
        {
            obstacles ??= geneoAutomaticObstacleRects(diagram, new Set([...sourceNodes, ...targetNodes].map(node => node.id)),
                { left: Math.min(start.x, end.x), right: Math.max(start.x, end.x) });
            return geneoFamilyChildRouteClear(obstacles, start, new Map([[connection.id, end]]),
                Math.min(start.x, end.x), Math.max(start.x, end.x), candY, [connection]);
        }
    };
}

// The card port or couple a rail's line drops from.
function geneoRailSourceKey(source)
{
    return source?.nodeId ? 'node|' + source.nodeId + '|' + (source.port || '')
        : source?.familyId ? 'family|' + source.familyId
            : source?.connectionId ? 'line|' + source.connectionId + '|' + (source.at ?? '') : '';
}

// Rails of different families never share a height where they overlap
// horizontally: the first rail keeps its place and a later one moves to the
// nearest free, clear lane between its parents and children. Authored rails
// stay where they are. Rails of the same family may share one line, and so
// may rails dropping from the same card port, such as a parent's families
// with different absent partners: they read as one line from that parent.
function geneoAssignFamilyRailLanes(claims, snap)
{
    const step = GENEO_GRID_SIZE;
    const occupied = [];
    const conflicts = (claim, y) => occupied.some(other => other.familyId !== claim.familyId
        && !(claim.sourceKey && claim.sourceKey === other.sourceKey)
        && Math.abs(other.y - y) < step
        && claim.minX < other.maxX + step && claim.maxX > other.minX - step);
    const ordered = [...claims].sort((a, b) => Number(b.fixed) - Number(a.fixed)
        || a.y - b.y || a.minX - b.minX || String(a.key).localeCompare(String(b.key)));
    for (const claim of ordered)
    {
        if (!claim.fixed && conflicts(claim, claim.y))
        {
            const base = snap ? snapGeneographCoordinate(claim.y) : claim.y;
            for (let offset = step; base - offset >= claim.lower || base + offset <= claim.upper; offset += step)
            {
                const lane = [base - offset, base + offset].find(candY => candY >= claim.lower
                    && candY <= claim.upper && !conflicts(claim, candY) && claim.clear(candY));
                if (lane === undefined) continue;
                claim.y = lane;
                break;
            }
        }
        occupied.push(claim);
    }
}

// `routes` is the board's geneoFamilyChildBusGroups result, shared by callers
// that route many connections at once.
function geneoConnectionPoints(connection, routes = null)
{
    const ends = geneoConnectionEnds(connection);
    const start = geneoConnectionPoint(ends.source, routes);
    const end = geneoConnectionPoint(ends.target, routes);
    if (connection.route?.mode === 'manual' && connection.route.waypoints?.length) return [start, ...connection.route.waypoints, end];
    let defaultPoints;
    let laneY = null;
    const familyRoute = geneoUsesFamilyRoute(connection);
    if (familyRoute)
    {
        routes ??= geneoFamilyChildBusGroups();
        const bus = routes.byConnection.get(connection.id);
        // A shared bus owns its published route, including an authored rail.
        // Never report a separate detour while the renderer draws that bus.
        if (bus) return [start, { x: start.x, y: bus.railY }, { x: end.x, y: bus.railY }, end];
        laneY = routes.laneByConnection?.get(connection.id) ?? null;
    }
    if (connection.kind === 'visual' && !familyRoute)
        defaultPoints = geneoSameSideRoute(ends.source, ends.target, geneoEffectiveConnectionStyle(connection).width);
    if (!defaultPoints && connection.kind === 'family-sibling' && connection.source?.port === 'top' && connection.target?.port === 'top')
    {
        const routeY = snapGeneographCoordinate(Math.min(start.y, end.y) - GENEO_TOP_ROUTE_CLEARANCE);
        defaultPoints = [start, { x: start.x, y: routeY }, { x: end.x, y: routeY }, end];
    }
    const vertical = familyRoute && Boolean(connection.source?.connectionId) || geneoReferenceLeavesVertically(connection.source, routes);
    const endVertical = connection.target?.connectionId || connection.source?.connectionId && !familyRoute
        ? geneoReferenceLeavesVertically(connection.target, routes) : vertical;
    if (!defaultPoints)
    {
        if (Math.abs(start.x - end.x) < 4 || Math.abs(start.y - end.y) < 4)
        {
            defaultPoints = [start, end];
        }
        else if (vertical !== endVertical)
        {
            defaultPoints = [start, vertical ? { x: start.x, y: end.y } : { x: end.x, y: start.y }, end];
        }
        else if (vertical)
        {
            const midY = Number.isFinite(laneY) ? laneY : Math.round((start.y + end.y) / 2);
            defaultPoints = [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
        }
        else
        {
            const midX = Math.round((start.x + end.x) / 2);
            defaultPoints = [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
        }
    }

    if (connection.kind === 'visual' && !familyRoute) return defaultPoints;
    const diagram = typeof selectedGeneographDiagram === 'function' ? selectedGeneographDiagram() : null;
    if (!diagram?.nodes?.length) return defaultPoints;
    const excluded = new Set();
    if (typeof geneoConnectionReferenceNodes === 'function')
    {
        geneoConnectionReferenceNodes(connection.source).forEach(node => excluded.add(node.id));
        geneoConnectionReferenceNodes(connection.target).forEach(node => excluded.add(node.id));
    }
    const xs = defaultPoints.map(point => point.x);
    const hits = geneoPolylineHitsObstacles(defaultPoints,
        geneoAutomaticObstacleRects(diagram, excluded, { left: Math.min(...xs), right: Math.max(...xs) }));
    if (!hits.length) return defaultPoints;
    const obstacles = geneoAutomaticObstacleRects(diagram, excluded);

    const snap = Boolean(diagram.canvas?.snapToGrid);
    if (connection.kind === 'family-partner')
    {
        const horizontal = !vertical || Math.abs(start.x - end.x) >= Math.abs(start.y - end.y);
        if (horizontal)
        {
            const detoured = geneoDetourHorizontalPartnerRoute(
                start, end, ends.source?.port, ends.target?.port, obstacles, snap
            );
            if (detoured) return detoured;
        }
        else
        {
            const clearX = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
            const minLeft = Math.min(...hits.map(r => r.left));
            const maxRight = Math.max(...hits.map(r => r.right));
            const midX = (start.x + end.x) / 2;
            const lanes = [minLeft - clearX, maxRight + clearX].sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
            for (const laneX of lanes)
            {
                const cand = [start, { x: laneX, y: start.y }, { x: laneX, y: end.y }, end];
                if (geneoPolylineIsClear(cand, obstacles)) return cand;
            }
        }
        return defaultPoints;
    }

    if (connection.kind === 'family-sibling' && connection.source?.port === 'top' && connection.target?.port === 'top')
    {
        const clear = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
        let candY = snapGeneographCoordinate(Math.min(...hits.map(r => r.top)) - clear);
        for (let step = 0; step < 8; step++)
        {
            const cand = [start, { x: start.x, y: candY }, { x: end.x, y: candY }, end];
            if (geneoPolylineIsClear(cand, obstacles)) return cand;
            candY -= 40;
        }
        return defaultPoints;
    }

    if (familyRoute && end.y > start.y + 40)
    {
        const minY = start.y + GENEO_GRID_SIZE;
        const maxY = end.y - GENEO_GRID_SIZE;
        const midY = snap ? snapGeneographCoordinate((start.y + end.y) / 2) : Math.round((start.y + end.y) / 2);
        for (let offset = GENEO_GRID_SIZE; midY - offset >= minY || midY + offset <= maxY; offset += GENEO_GRID_SIZE)
        {
            for (const candY of [midY - offset, midY + offset])
            {
                if (candY < minY || candY > maxY) continue;
                const cand = [start, { x: start.x, y: candY }, { x: end.x, y: candY }, end];
                if (geneoPolylineIsClear(cand, obstacles)) return cand;
            }
        }
        const topGapY = Math.min(maxY, start.y + GENEO_GRID_SIZE);
        const botGapY = Math.max(minY, end.y - GENEO_GRID_SIZE);
        const minLeft = Math.min(...hits.map(r => r.left));
        const maxRight = Math.max(...hits.map(r => r.right));
        const midX = (start.x + end.x) / 2;
        const xLanes = [];
        for (let step = 0; step < 6; step++)
        {
            xLanes.push(minLeft - 24 - step * 40, maxRight + 24 + step * 40);
        }
        xLanes.sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
        for (const laneX of xLanes)
        {
            const cand = [
                start,
                { x: start.x, y: topGapY },
                { x: laneX, y: topGapY },
                { x: laneX, y: botGapY },
                { x: end.x, y: botGapY },
                end
            ];
            if (geneoPolylineIsClear(cand, obstacles)) return cand;
        }
    }

    return defaultPoints;
}

// A visual line between the top, or the bottom, sockets of two cards leaves both outward and runs
// past them, far enough for its arrowheads and corners. Null for other ends and overlapping cards.
function geneoSameSideRoute(source, target, width)
{
    const port = source?.port;
    if (!['top', 'bottom'].includes(port) || target?.port !== port) return null;
    const first = getGeneographNode(source.nodeId), second = getGeneographNode(target.nodeId);
    if (!first || !second) return null;
    const outward = port === 'top' ? -1 : 1;
    const snap = Boolean(selectedGeneographDiagram()?.canvas.snapToGrid);
    const away = (value, direction) => snap
        ? direction * Math.ceil(direction * value / GENEO_GRID_SIZE) * GENEO_GRID_SIZE : Math.round(value);
    const clearance = GENEO_GRID_SIZE * Math.max(2, Math.ceil(width * 5 / GENEO_GRID_SIZE) + 1);
    const start = geneoCanvasPointForNode(first, port), end = geneoCanvasPointForNode(second, port);
    const startIsOuter = outward * start.y >= outward * end.y;
    const [card, outer, inner] = startIsOuter ? [first, start, end] : [second, end, start];
    const railY = away(outer.y + outward * clearance, outward);
    const behind = inner.x > card.x - GENEO_GRID_SIZE / 2 && inner.x < card.x + card.width + GENEO_GRID_SIZE / 2;
    const gap = outward < 0 ? inner.y - card.y - card.height : card.y - inner.y;
    if (!behind || gap <= 0)
        return Math.abs(start.x - end.x) < 4 ? null : [start, { x: start.x, y: railY }, { x: end.x, y: railY }, end];
    // The other card is behind this one, so the line goes around its nearer side.
    const side = inner.x < outer.x ? -1 : 1;
    const sideX = away((side < 0 ? card.x : card.x + card.width) + side * clearance, side);
    const laneY = Math.round(inner.y + outward * Math.min(clearance, gap / 2));
    const route = [outer, { x: outer.x, y: railY }, { x: sideX, y: railY }, { x: sideX, y: laneY }, { x: inner.x, y: laneY }, inner];
    return startIsOuter ? route : route.reverse();
}

// Card sockets and couples set a line's direction; on another line it leaves at a right angle.
function geneoReferenceLeavesVertically(reference, routes = null)
{
    if (reference?.connectionId) return geneoLineAnchor(reference, routes)?.segment?.horizontal !== false;
    return ['top', 'bottom'].includes(reference?.port) || Boolean(reference?.familyId);
}

// People connectors outrank the rest; equal ranks keep board order.
function geneoConnectionMergeRank(connection)
{
    if (connection.kind === 'family-child' || connection.kind === 'family-partner') return 3;
    return connection.kind === 'family-sibling' ? 2 : 1;
}

// How far a line from `point` toward `toward` runs along `primary`: the
// furthest point of that segment still on a collinear primary segment.
function geneoCollinearReach(point, toward, primary)
{
    const length = Math.hypot(toward.x - point.x, toward.y - point.y);
    if (length < 1) return null;
    const ux = (toward.x - point.x) / length;
    const uy = (toward.y - point.y) / length;
    let reach = 0;
    for (let changed = true; changed;)
    {
        changed = false;
        for (let index = 0; index < primary.length - 1; index++)
        {
            const a = primary[index], b = primary[index + 1];
            const along = { x: b.x - a.x, y: b.y - a.y };
            const span = Math.hypot(along.x, along.y);
            if (span < 1) continue;
            const offLine = q => Math.abs(along.x * (q.y - a.y) - along.y * (q.x - a.x)) / span;
            if (offLine(point) > .5 || offLine(toward) > .5) continue;
            const ta = (a.x - point.x) * ux + (a.y - point.y) * uy;
            const tb = (b.x - point.x) * ux + (b.y - point.y) * uy;
            const lo = Math.min(ta, tb), hi = Math.min(length, Math.max(ta, tb));
            if (lo <= reach + .5 && hi > reach + .5)
            {
                reach = hi;
                changed = true;
            }
        }
    }
    return reach > .5 ? { x: point.x + ux * reach, y: point.y + uy * reach } : null;
}

// Cut a route where it joins `primary` on its way to the shared end, so it
// ends on that line instead of running beside it. Null when it never runs
// along the primary line, or only along it.
function geneoTrimRouteAlong(points, end, primary)
{
    const path = end === 'target' ? [...points] : [...points].reverse();
    let index = path.length - 1;
    let merge = path[index];
    while (index > 0)
    {
        const previous = path[index - 1];
        const reach = geneoCollinearReach(merge, previous, primary);
        if (!reach) break;
        merge = reach;
        if (Math.hypot(reach.x - previous.x, reach.y - previous.y) > .5) break;
        index--;
        merge = path[index];
    }
    const shared = path.at(-1);
    if (index === 0 || Math.hypot(merge.x - shared.x, merge.y - shared.y) < 1) return null;
    const trimmed = [...path.slice(0, index), merge];
    return end === 'target' ? trimmed : trimmed.reverse();
}

// Connectors ending on the same card port share one line: the highest-ranked
// one keeps it and every other one stops where it meets that line. `drawn`
// maps connection IDs to their routes as drawn; the result maps each trimmed
// connection to its shortened route and the connection it joins.
function geneoMergeSharedEndpointRoutes(connections, drawn)
{
    const ends = new Map();
    const nodeById = new Map((selectedGeneographDiagram()?.nodes || []).map(node => [node.id, node]));
    connections.forEach((connection, index) =>
    {
        if (!drawn.has(connection.id)) return;
        const references = geneoConnectionEnds(connection, id => nodeById.get(id));
        for (const end of ['source', 'target'])
        {
            const reference = references[end];
            if (!reference?.nodeId) continue;
            const key = `${reference.nodeId}|${reference.port || ''}`;
            if (!ends.has(key)) ends.set(key, []);
            ends.get(key).push({ connection, end, index });
        }
    });
    const merged = new Map();
    for (const members of ends.values())
    {
        if (members.length < 2) continue;
        members.sort((a, b) => geneoConnectionMergeRank(b.connection) - geneoConnectionMergeRank(a.connection)
            || a.index - b.index);
        const primary = members[0].connection;
        for (const member of members.slice(1))
        {
            const id = member.connection.id;
            if (id === primary.id) continue;
            const points = geneoTrimRouteAlong(merged.get(id)?.points || drawn.get(id), member.end, drawn.get(primary.id));
            if (points) merged.set(id, { points, joins: [...(merged.get(id)?.joins || []), primary.id] });
        }
    }
    return merged;
}

// The merges for a board's visible connectors, routed as drawn: a bus member
// is drawn as its branch from the rail.
function geneoSharedEndpointMerges(connections, routes)
{
    const counts = new Map();
    const nodeById = new Map((selectedGeneographDiagram()?.nodes || []).map(node => [node.id, node]));
    const endKeys = new Map(connections.map(connection => [connection.id,
        Object.values(geneoConnectionEnds(connection, id => nodeById.get(id))).filter(reference => reference?.nodeId)
            .map(reference => `${reference.nodeId}|${reference.port || ''}`)]));
    endKeys.forEach(keys => keys.forEach(key => counts.set(key, (counts.get(key) || 0) + 1)));
    const drawn = new Map();
    for (const connection of connections)
    {
        if (!endKeys.get(connection.id).some(key => counts.get(key) > 1)) continue;
        const points = geneoConnectionPoints(connection, routes);
        const bus = routes.byConnection.get(connection.id);
        drawn.set(connection.id, bus ? [{ x: points.at(-1).x, y: bus.railY }, points.at(-1)] : points);
    }
    return drawn.size ? geneoMergeSharedEndpointRoutes(connections, drawn) : new Map();
}

function geneoPolylinePath(points)
{
    return points.map((point, index) => `${index ? 'L' : 'M'} ${Math.round(point.x)} ${Math.round(point.y)}`).join(' ');
}

function geneoConnectionCornerCut(points, index, radius)
{
    if (!radius || index <= 0 || index >= points.length - 1) return 0;
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const incoming = { x: previous.x - current.x, y: previous.y - current.y };
    const outgoing = { x: next.x - current.x, y: next.y - current.y };
    const incomingLength = Math.hypot(incoming.x, incoming.y);
    const outgoingLength = Math.hypot(outgoing.x, outgoing.y);
    if (!incomingLength || !outgoingLength
        || Math.abs(incoming.x * outgoing.y - incoming.y * outgoing.x)
            < incomingLength * outgoingLength * .001) return 0;
    return Math.min(radius, incomingLength / 2, outgoingLength / 2);
}

function geneoRoundedPolylinePath(points, radius = 0)
{
    if (!radius || points.length < 3) return geneoPolylinePath(points);
    const coordinate = value => Number(value.toFixed(2));
    const commands = [`M ${coordinate(points[0].x)} ${coordinate(points[0].y)}`];
    for (let index = 1; index < points.length - 1; index++)
    {
        const current = points[index];
        const cut = geneoConnectionCornerCut(points, index, radius);
        if (!cut)
        {
            commands.push(`L ${coordinate(current.x)} ${coordinate(current.y)}`);
            continue;
        }
        const previous = points[index - 1];
        const next = points[index + 1];
        const incomingLength = Math.hypot(previous.x - current.x, previous.y - current.y);
        const outgoingLength = Math.hypot(next.x - current.x, next.y - current.y);
        const before = {
            x: current.x + (previous.x - current.x) * cut / incomingLength,
            y: current.y + (previous.y - current.y) * cut / incomingLength
        };
        const after = {
            x: current.x + (next.x - current.x) * cut / outgoingLength,
            y: current.y + (next.y - current.y) * cut / outgoingLength
        };
        commands.push(`L ${coordinate(before.x)} ${coordinate(before.y)}`,
            `Q ${coordinate(current.x)} ${coordinate(current.y)} ${coordinate(after.x)} ${coordinate(after.y)}`);
    }
    const end = points.at(-1);
    commands.push(`L ${coordinate(end.x)} ${coordinate(end.y)}`);
    return commands.join(' ');
}

function geneoProjectedPointOnSegment(point, start, end)
{
    const horizontal = Math.abs(start.y - end.y) <= Math.abs(start.x - end.x);
    if (horizontal)
    {
        return {
            x: Math.max(Math.min(start.x, end.x), Math.min(Math.max(start.x, end.x), point.x)),
            y: start.y
        };
    }

    return {
        x: start.x,
        y: Math.max(Math.min(start.y, end.y), Math.min(Math.max(start.y, end.y), point.y))
    };
}

function geneoPointInsideRect(point, rect)
{
    return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

function geneoSegmentOrientation(first, second, third)
{
    const value = (second.y - first.y) * (third.x - second.x) - (second.x - first.x) * (third.y - second.y);
    return Math.abs(value) < .001 ? 0 : value > 0 ? 1 : 2;
}

function geneoPointOnSegment(first, point, second)
{
    return point.x <= Math.max(first.x, second.x) + .001 && point.x >= Math.min(first.x, second.x) - .001
        && point.y <= Math.max(first.y, second.y) + .001 && point.y >= Math.min(first.y, second.y) - .001;
}

function geneoSegmentsIntersect(firstStart, firstEnd, secondStart, secondEnd)
{
    const firstA = geneoSegmentOrientation(firstStart, firstEnd, secondStart);
    const firstB = geneoSegmentOrientation(firstStart, firstEnd, secondEnd);
    const secondA = geneoSegmentOrientation(secondStart, secondEnd, firstStart);
    const secondB = geneoSegmentOrientation(secondStart, secondEnd, firstEnd);
    if (firstA !== firstB && secondA !== secondB) return true;
    if (firstA === 0 && geneoPointOnSegment(firstStart, secondStart, firstEnd)) return true;
    if (firstB === 0 && geneoPointOnSegment(firstStart, secondEnd, firstEnd)) return true;
    if (secondA === 0 && geneoPointOnSegment(secondStart, firstStart, secondEnd)) return true;
    return secondB === 0 && geneoPointOnSegment(secondStart, firstEnd, secondEnd);
}

function geneoConnectionIntersectsRect(connection, rect, routes)
{
    if (!geneoConnectionEffectiveVisible(connection)) return false;
    const corners = [
        { x: rect.left, y: rect.top }, { x: rect.right, y: rect.top },
        { x: rect.right, y: rect.bottom }, { x: rect.left, y: rect.bottom }
    ];
    const edges = corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]]);
    const points = geneoConnectionPoints(connection, routes);
    return points.slice(0, -1).some((start, index) =>
    {
        const end = points[index + 1];
        return geneoPointInsideRect(start, rect) || geneoPointInsideRect(end, rect)
          || edges.some(([edgeStart, edgeEnd]) => geneoSegmentsIntersect(start, end, edgeStart, edgeEnd));
    });
}

function geneoConnectionsIntersectingRect(diagram, rect, candidates = null)
{
    let routes;
    return diagram.connections.filter(connection =>
    {
        if (candidates && !candidates.has(connection.id)) return false;
        if ((geneoUsesFamilyRoute(connection) || connection.source?.connectionId || connection.target?.connectionId)
            && !(connection.route?.mode === 'manual' && connection.route.waypoints?.length))
            routes ??= geneoFamilyChildBusGroups(diagram);
        return geneoConnectionIntersectsRect(connection, rect, routes);
    }).map(connection => connection.id);
}

function geneoDrawingWorldPoints(node)
{
    if (node?.type !== 'drawing') return [];
    return normalizeGeneographDrawingPoints(node.points).map(point => ({
        x: node.x + point.x * node.width,
        y: node.y + point.y * node.height
    }));
}

function geneoDrawingIntersectsRect(node, rect)
{
    const points = geneoDrawingWorldPoints(node);
    if (points.length < 2) return false;
    const corners = [
        { x: rect.left, y: rect.top },
        { x: rect.right, y: rect.top },
        { x: rect.right, y: rect.bottom },
        { x: rect.left, y: rect.bottom }
    ];
    const edges = corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]]);
    return points.slice(0, -1).some((start, index) =>
    {
        const end = points[index + 1];
        return geneoPointInsideRect(start, rect)
          || geneoPointInsideRect(end, rect)
          || edges.some(([edgeStart, edgeEnd]) => geneoSegmentsIntersect(start, end, edgeStart, edgeEnd));
    });
}

function insertGeneographWaypoint(connectionId, point, requestedSegmentIndex = null)
{
    const connection = getGeneographConnection(connectionId);
    if (!connection || !point) return false;
    const points = geneoConnectionPoints(connection);
    if (points.length < 2) return false;
    let segmentIndex = Number.isInteger(requestedSegmentIndex) ? requestedSegmentIndex : 0;
    let insertionPoint = null;
    let bestDistance = Infinity;
    points.slice(0, -1).forEach((start, index) =>
    {
        if (Number.isInteger(requestedSegmentIndex) && index !== requestedSegmentIndex) return;
        const projected = geneoProjectedPointOnSegment(point, start, points[index + 1]);
        const distance = Math.hypot(projected.x - point.x, projected.y - point.y);
        if (distance < bestDistance)
        {
            bestDistance = distance;
            segmentIndex = index;
            insertionPoint = projected;
        }
    });
    if (!insertionPoint || points.some(existing => Math.hypot(existing.x - insertionPoint.x, existing.y - insertionPoint.y) < 3)) return false;
    insertionPoint = snapGeneographPoint(insertionPoint);
    if (points.some(existing => Math.hypot(existing.x - insertionPoint.x, existing.y - insertionPoint.y) < 3)) return false;
    const waypoints = connection.route?.mode === 'manual'
        ? connection.route.waypoints.map(existing => ({ ...existing }))
        : points.slice(1, -1).map(existing => snapGeneographPoint(existing));
    const insertAt = Math.max(0, Math.min(segmentIndex, waypoints.length));
    geneoPushHistory();
    waypoints.splice(insertAt, 0, insertionPoint);
    Object.assign(connection, geneoConnectionEnds(connection));
    connection.route = { mode: 'manual', waypoints };
    touchGeneographBoard();
    selectGeneographConnection(connection.id, insertAt);
    renderGeneographEditorPreserveScroll();
    return true;
}

// `target` is the point the preview ends on, when it is over one.
function geneoConnectionPreviewPoints(reference, end, target = null)
{
    const route = target && geneoConnectionTargetKind(target) === 'visual'
        && geneoSameSideRoute(reference, target, geneoConnectionToolStyle().width);
    if (route) return route;
    const start = geneoConnectionPoint(reference);
    if (!end) return [start, start];
    if (Math.abs(start.x - end.x) < 4 || Math.abs(start.y - end.y) < 4) return [start, end];
    const vertical = geneoReferenceLeavesVertically(reference);
    if (vertical) return [start, { x: start.x, y: end.y }, end];
    return [start, { x: end.x, y: start.y }, end];
}
