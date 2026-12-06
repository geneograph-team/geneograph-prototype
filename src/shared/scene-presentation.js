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

function scenePersonCardDates(birth, death, status, language, compact = false)
{
    const format = input =>
    {
        const date = normalizeGenealogyDateInput(input);
        if (date.state !== 'known')
            return { text: date.state === 'unparsed' ? date.originalText : '', detailed: false };
        if (compact)
        {
            const compactPart = part => part.year
                || dateLabelFromParts(null, part.month, part.day, language, { padDay: false });
            const year = compactPart(date.first);
            const qualifier = (language === 'ru'
                ? { 'About / Circa': 'ок.', Calculated: 'выч.', Before: 'до', After: 'после' }
                : { 'About / Circa': 'c.', Calculated: 'calc.', Before: 'bef.', After: 'aft.' })[date.dateType];
            if (date.dateType === 'Between')
                return { text: (language === 'ru' ? 'между ' : 'bet. ') + year + '–' + compactPart(date.second), detailed: false };
            return { text: qualifier ? qualifier + ' ' + year : String(year), detailed: false };
        }
        return { text: genealogyDateDisplay(date, language, { padDay: false }),
            detailed: Boolean(date.first.month || date.second?.month || date.dateType === 'Between') };
    };
    const start = format(birth), end = format(death);
    const living = normalizeLivingStatus(status);
    if (start.text && end.text)
        return start.detailed || end.detailed ? [start.text, '– ' + end.text] : [start.text + '–' + end.text];
    if (end.text) return ['? – ' + end.text];
    if (start.text) return [start.text + (living === 'Living' ? '' : ' – ?')];
    if (living === 'Living') return [];
    return [language === 'ru'
        ? (living === 'Deceased' ? 'Умер(ла)' : 'Неизвестно')
        : (living === 'Deceased' ? 'Deceased' : 'Unknown')];
}

// Chart uses Tree's type hierarchy, with bounded, quantized screen-size compensation.
function sceneChartCardMetrics(width, height, detail, scale = 1, actionsVisible = false)
{
    const projectedWidth = width * scale, projectedHeight = height * scale;
    const actions = { full: 36, short: 42, compact: 40, identity: 40 }[detail] || 0;
    const icon = { full: 22, short: 22, compact: 24, identity: 24 }[detail] || 0;
    const hideActions = !actions || projectedWidth < 120 || projectedHeight < 48;
    const reserve = !hideActions && actionsVisible && detail === 'compact' ? 2 * actions + 12 : 0;
    const adaptive = base => Math.min(base * 1.25, Math.max(base, Math.ceil(11 / Math.max(.03, scale) / 2) * 2));
    const name = detail === 'label'
        ? Math.min(104, Math.max(33, Math.round(11 / Math.max(.03, scale) / 2) * 2))
        : detail === 'full' ? 18 : detail === 'compact' && reserve ? 25
            : adaptive({ short: 18, compact: 25, identity: 34, thumbnail: 50 }[detail] || 18);
    const metrics = {
        detail, name, dates: detail === 'compact' ? 23 : 16, initials: detail === 'thumbnail' ? 48 : 36,
        weight: detail === 'label' ? 800 : 600,
        actions, icon, hideActions, reserve,
        footer: ['full', 'short'].includes(detail) ? actions + 4 : 0,
        identityActionBand: detail === 'identity' && actionsVisible && !hideActions ? actions + 8 : 0,
        singleInitial: detail === 'thumbnail' && projectedWidth < 96,
        labelInitials: scenePersonCardUsesInitials(detail, projectedWidth)
    };
    metrics.key = Object.values(metrics).join(':');
    return metrics;
}

function scenePersonCardEllipsize(text, width, measure, prefix = '')
{
    if (measure(prefix + text) <= width) return prefix + text;
    const glyphs = Array.from(text);
    while (glyphs.length && measure(prefix + glyphs.join('') + '…') > width) glyphs.pop();
    return glyphs.length ? prefix + glyphs.join('') + '…' : prefix.trimEnd();
}

// Whole words first; only truncate a word that is itself too wide, or a
// surname prefix that fits the final Identity line. Never add decorative dots.
function scenePersonCardNameLines(text, width, limit, measure, surname = '')
{
    const words = String(text || '').trim().split(/\s+/u).filter(Boolean);
    const surnameWords = surname.trim().split(/\s+/u).filter(Boolean);
    const rows = [];
    let line = '';
    for (let index = 0; index < words.length && rows.length < limit; index++)
    {
        const word = words[index];
        const candidate = line ? line + ' ' + word : word;
        if (measure(candidate) <= width)
        {
            line = candidate;
            continue;
        }
        if (line)
        {
            if (rows.length === limit - 1 && surnameWords.length && index >= words.length - surnameWords.length)
                line = scenePersonCardEllipsize(word, width, measure, line + ' ');
            rows.push(line);
            line = '';
            if (rows.length === limit) break;
        }
        if (measure(word) <= width) line = word;
        else
        {
            const fitted = scenePersonCardEllipsize(word, width, measure);
            if (fitted) rows.push(fitted);
        }
    }
    if (line && rows.length < limit) rows.push(line);
    return rows;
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
