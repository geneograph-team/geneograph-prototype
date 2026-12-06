function sceneRect(x, y, width, height)
{
    return { left: x, top: y, right: x + width, bottom: y + height };
}

function sceneIntersects(a, b)
{
    return a.right >= b.left && b.right >= a.left && a.bottom >= b.top && b.bottom >= a.top;
}

function sceneViewport(transform, width, height, margin = 0)
{
    return sceneRect((-transform.x - margin) / transform.k, (-transform.y - margin) / transform.k,
        (width + 2 * margin) / transform.k, (height + 2 * margin) / transform.k);
}

function sceneFit(bounds, width, height, { margin = 16, maxScale = 1.8 } = {})
{
    const k = Math.max(Number.EPSILON, Math.min(maxScale,
        Math.max(1, width - 2 * margin) / Math.max(1, bounds.right - bounds.left),
        Math.max(1, height - 2 * margin) / Math.max(1, bounds.bottom - bounds.top)));
    return { k, x: (width - (bounds.left + bounds.right) * k) / 2,
        y: (height - (bounds.top + bounds.bottom) * k) / 2 };
}

function scenePathBounds(points)
{
    return {
        left: Math.min(...points.map(p => p.x)), right: Math.max(...points.map(p => p.x)),
        top: Math.min(...points.map(p => p.y)), bottom: Math.max(...points.map(p => p.y))
    };
}

function sceneWorldPoint(camera, point)
{
    return { x: (point.x - camera.x) / camera.k, y: (point.y - camera.y) / camera.k };
}

function sceneAnchorTranslation(world, screen, scale)
{
    return { x: screen.x - world.x * scale, y: screen.y - world.y * scale };
}

const personCardDetailMinimums = [
    { name: 'full', width: 278, height: 112 },
    { name: 'short', width: 228, height: 92 },
    { name: 'compact', width: 174, height: 70 },
    { name: 'identity', width: 110, height: 46 },
    { name: 'thumbnail', width: 80, height: 32 },
    { name: 'label', width: 48, height: 19 }
];

function scenePersonCardDetail(width, height)
{
    return sceneTier(width, height, personCardDetailMinimums, 'marker');
}

function scenePersonCardUsesInitials(detail, projectedWidth)
{
    return detail === 'label' && projectedWidth < 64;
}

function sceneTier(width, height, minimums, fallback)
{
    return minimums.find(tier => width >= tier.width && height >= tier.height)?.name ?? fallback;
}

function joinSceneChildren(layer, entries, tag)
{
    return d3.select(layer).selectAll(function () { return this.children; })
        .data(entries, entry => entry.key).join(enter => enter.append(tag));
}

function createSceneFrame(render)
{
    let pending = null;
    function cancel()
    {
        if (pending !== null) cancelAnimationFrame(pending.id);
        pending = null;
    }
    return {
        request()
        {
            if (pending !== null) return;
            const ticket = { id: null };
            pending = ticket;
            ticket.id = requestAnimationFrame(time =>
            {
                if (pending !== ticket) return;
                pending = null;
                render(time);
            });
        },
        cancel,
        flush(arg) { cancel(); render(arg); }
    };
}

// V3 uniform grid. Small scenes scan the same records used by indexed scenes.
function createSceneVisibility(entries = [], { cellSize = 400, scanLimit = 256 } = {})
{
    const records = new Map();
    let cells = null;
    const large = new Set();
    let nextOrder = 0;

    function keys(bounds)
    {
        const left = Math.floor(bounds.left / cellSize), right = Math.floor(bounds.right / cellSize);
        const top = Math.floor(bounds.top / cellSize), bottom = Math.floor(bounds.bottom / cellSize);
        if (![left, right, top, bottom].every(Number.isSafeInteger)
            || (right - left + 1) * (bottom - top + 1) > 256) return null;
        const result = [];
        for (let y = top; y <= bottom; y++)
            for (let x = left; x <= right; x++) result.push(x + ',' + y);
        return result;
    }

    function attach(record)
    {
        const occupied = new Set();
        for (const box of record.boxes)
        {
            const boxKeys = keys(box);
            if (boxKeys === null)
            {
                large.add(record);
                return;
            }
            for (const key of boxKeys) occupied.add(key);
            if (occupied.size > 256)
            {
                large.add(record);
                return;
            }
        }
        record.cells = occupied;
        for (const key of occupied)
        {
            if (!cells.has(key)) cells.set(key, new Set());
            cells.get(key).add(record);
        }
    }

    function detach(record)
    {
        large.delete(record);
        for (const key of record.cells || [])
        {
            const members = cells.get(key);
            members.delete(record);
            if (!members.size) cells.delete(key);
        }
    }

    function set(entry)
    {
        const boxes = (entry.segmentBounds || [entry.bounds]).filter(box => box
            && [box.left, box.right, box.top, box.bottom].every(Number.isFinite)
            && box.left <= box.right && box.top <= box.bottom).map(box => ({ ...box }));
        const previous = records.get(entry.key);
        if (previous && cells) detach(previous);
        const record = { entry, boxes, order: previous ? previous.order : nextOrder++ };
        records.set(entry.key, record);
        if (cells) attach(record);
        else if (records.size > scanLimit)
        {
            cells = new Map();
            for (const existing of records.values()) attach(existing);
        }
    }

    function remove(key)
    {
        const record = records.get(key);
        if (!record) return;
        if (cells) detach(record);
        records.delete(key);
    }

    function query(viewport, pinnedKey = null)
    {
        const viewportKeys = cells ? keys(viewport) : null;
        let candidates = records.values();
        if (viewportKeys)
        {
            const indexed = new Set(large);
            for (const key of viewportKeys)
                for (const record of cells.get(key) || []) indexed.add(record);
            if (records.has(pinnedKey)) indexed.add(records.get(pinnedKey));
            candidates = indexed;
        }
        const visible = [];
        for (const record of candidates)
            if (record.entry.key === pinnedKey || record.boxes.some(box => sceneIntersects(viewport, box)))
                visible.push(record);
        if (viewportKeys) visible.sort((a, b) => a.order - b.order);
        return visible.map(record => record.entry);
    }

    for (const entry of entries) set(entry);
    return { set, remove, query };
}

// Admission uses the current view only. The adapter owns mounted elements and pin overlays.
function hydrateSceneLayer({ visible, overscan, ready, patch, limit, deadline, now })
{
    const wanted = new Set();
    let admitted = 0, pending = 0, visiblePending = 0;
    for (const entries of [visible, overscan])
    {
        for (const entry of entries)
        {
            if (wanted.has(entry.key)) continue;
            wanted.add(entry.key);
            if (ready(entry)) continue;
            if (admitted < limit && (!admitted || now() < deadline))
            {
                patch(entry);
                admitted++;
            }
            if (!ready(entry))
            {
                pending++;
                if (entries === visible) visiblePending++;
            }
        }
    }
    return { wanted, admitted, pending, visiblePending };
}

// Both layer writes happen before the next paint. Pinned editing UI lives outside these layers.
function presentSceneLayer({ canvas, retained, useCanvas, paint })
{
    if (useCanvas) paint();
    canvas.hidden = !useCanvas;
    retained.style.visibility = useCanvas ? 'hidden' : 'visible';
}
