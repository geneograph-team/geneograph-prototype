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

// Space the zoom bar covers at the bottom of a canvas, kept clear by Fit.
const SCENE_ZOOM_BAR_SPACE = 88;
// The smallest opening scale: person cards still show a given name and surname.
const SCENE_READABLE_SCALE = .31;
// On phones the opening scale also keeps card titles legible at arm's length.
const SCENE_PHONE_READABLE_SCALE = .5;

function sceneFit(bounds, width, height, { margin = 16, bottom = margin, maxScale = 1.8 } = {})
{
    const k = Math.max(Number.EPSILON, Math.min(maxScale,
        Math.max(1, width - 2 * margin) / Math.max(1, bounds.right - bounds.left),
        Math.max(1, height - margin - bottom) / Math.max(1, bounds.bottom - bounds.top)));
    return { k, x: (width - (bounds.left + bounds.right) * k) / 2,
        y: (height + margin - bottom - (bounds.top + bounds.bottom) * k) / 2 };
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

function scenePersonCardDates(birth, death, status, language, compact = false, gender = '')
{
    const format = input =>
    {
        const date = normalizeGenealogyDateInput(input);
        if (date.state !== 'known')
            return { text: date.state === 'unparsed' ? date.originalText : '', detailed: false };
        if (compact) return { text: sceneCompactDateText(date, language), detailed: false };
        return { text: genealogyDateDisplay(date, language),
            detailed: Boolean(date.first.month || date.second?.month || date.dateType === 'Between') };
    };
    const start = format(birth), end = format(death);
    const living = normalizeLivingStatus(status);
    if (start.text && end.text)
        return start.detailed || end.detailed ? [start.text, '– ' + end.text] : [start.text + ' – ' + end.text];
    if (end.text) return ['? – ' + end.text];
    if (start.text) return [start.text + (living === 'Living' ? '' : ' – ?')];
    if (living === 'Living') return [];
    return [i18nT(living === 'Deceased' ? 'shared:dates.cardStatus.deceased' : 'shared:dates.cardStatus.unknown', { lng: language, ...personGenderContext(gender) })];
}

// A person's dates on one line for lists and side panels, worded as on the Family Tree card.
// A living person without a birth date has none (''). `compact` keeps only the years.
function personLifeDates(person, compact = false)
{
    return scenePersonCardDates(person?.birth, person?.death, person?.livingStatus, i18nLanguage(), compact, person?.gender).join(' ');
}

// The same dates as a line under the name; no line at all when there is nothing to show.
function personLifeDatesLine(person, { compact = false, tag = 'small', className = '' } = {})
{
    const dates = personLifeDates(person, compact);
    return dates ? `<${tag}${className ? ` class="${className}"` : ''}>${escapeHtml(dates)}</${tag}>` : '';
}

const SCENE_COMPACT_DATE_QUALIFIERS = Object.freeze({
    'About / Circa': 'about', Calculated: 'calculated', Before: 'before', After: 'after'
});

// Compact card date for a known date: the year (or day and month) with a
// short qualifier, or a between range. Shared by Family Tree and Geneograph.
function sceneCompactDateText(date, language)
{
    const compactPart = part => part.year
        || dateLabelFromParts(null, part.month, part.day, language);
    const year = compactPart(date.first);
    if (date.dateType === 'Between')
        return i18nT('shared:dates.compact.between', { lng: language, first: year, second: compactPart(date.second) });
    const qualifier = SCENE_COMPACT_DATE_QUALIFIERS[date.dateType];
    return qualifier ? i18nT(`shared:dates.compact.${qualifier}`, { lng: language, year }) : String(year);
}

const SCENE_CHART_CARD_GEOMETRY = Object.freeze({
    padding: 14,
    contentGap: 12,
    avatarSize: 96,
    thumbnailAvatarBoost: 14
});

// Chart uses Tree's exact type hierarchy, padding, avatar size, and action scale.
function sceneChartCardMetrics(width, height, detail, scale = 1, actionsVisible = false)
{
    const projectedWidth = width * scale, projectedHeight = height * scale;
    const actions = { full: 36, short: 42, compact: 56, identity: 64 }[detail] || 0;
    const icon = { full: 22, short: 22, compact: 32, identity: 36 }[detail] || 0;
    const hideActions = !actions || projectedWidth < 120 || projectedHeight < 48;
    const name = detail === 'label'
        ? Math.min(104, Math.max(33, Math.round(11 / Math.max(.03, scale) / 2) * 2))
        : { full: 18, short: 21, compact: 25, identity: 34, thumbnail: 50 }[detail] || 18;
    const metrics = {
        detail, name, dates: detail === 'compact' ? 23 : detail === 'short' ? 19 : 16, initials: detail === 'thumbnail' ? 48 : 36,
        weight: detail === 'label' ? 800 : 600,
        actions, icon, hideActions, actionsVisible: !hideActions && actionsVisible,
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
    if (!glyphs.length) return prefix.trimEnd();
    const head = glyphs.join('');
    if (/\s$/u.test(head)) return (prefix + head).trimEnd();
    return prefix + head + '…';
}

function sceneShortenWordInitial(word)
{
    const text = String(word || '').trim();
    if (!text) return '';
    const letter = text.match(/\p{L}/u)?.[0] || '';
    return letter ? letter + '.' : '';
}

function sceneShortenGivenAndMiddle(first, middle = '')
{
    const stripParens = value => String(value || '').replace(/\([^)]*\)/gu, ' ').trim();
    const rawFirst = String(first || '').trim();
    const cleanFirst = stripParens(rawFirst) || rawFirst;
    const cleanMiddle = stripParens(middle);
    const firstWords = cleanFirst.split(/\s+/u).filter(Boolean);
    const middleWords = cleanMiddle.split(/\s+/u).filter(Boolean);
    if (!firstWords.length && !middleWords.length) return '';
    const parts = [];
    if (firstWords.length)
    {
        parts.push(firstWords[0]);
        for (const extra of firstWords.slice(1)) parts.push(sceneShortenWordInitial(extra));
    }
    for (const part of middleWords) parts.push(sceneShortenWordInitial(part));
    return parts.filter(Boolean).join(' ');
}

// Whole words first; only truncate a word that is itself too wide for a row.
// Never partially trim an extra word onto the end of a multi-word row.
function scenePersonCardNameLines(text, width, limit, measure)
{
    const words = String(text || '').trim().split(/\s+/u).filter(Boolean);
    const rows = [];
    const widthAt = index => typeof width === 'function' ? width(index) : width;
    let line = '';
    for (let index = 0; index < words.length && rows.length < limit; index++)
    {
        const word = words[index];
        const candidate = line ? line + ' ' + word : word;
        if (measure(candidate) <= widthAt(rows.length))
        {
            line = candidate;
            continue;
        }
        if (line)
        {
            rows.push(line);
            line = '';
            if (rows.length === limit) break;
        }
        if (measure(word) <= widthAt(rows.length)) line = word;
        else
        {
            const fitted = scenePersonCardEllipsize(word, widthAt(rows.length), measure);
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
