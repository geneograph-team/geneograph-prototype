// Scene keys refer to model records. Camera projection is independent of the
// DOM and Canvas representations that currently paint the viewport.
const GENEO_SCENE_OVERSCAN = 240;
const GENEO_CARD_OVERSCAN_LIMIT = 1000;
const GENEO_CARD_PATCH_LIMIT = 32;
const GENEO_CARD_BUDGET_MS = 5;
const GENEO_EDGE_OVERSCAN_LIMIT = 2400;
const GENEO_EDGE_PATCH_LIMIT = 128;
// V3 tuning references. Leave a band between the two density thresholds.
const GENEO_EDGE_CANVAS_ENTER = 1800;
const GENEO_EDGE_CANVAS_EXIT = 1400;

function geneoUseDenseEdgeCanvas(count, active)
{
    return count > (active ? GENEO_EDGE_CANVAS_EXIT : GENEO_EDGE_CANVAS_ENTER);
}

function geneoEdgeZoomMode(zoom, mode)
{
    // V3 enters the editing tier above 64% and leaves below 54%.
    return zoom >= (mode === 'svg' ? .54 : .64) ? 'svg' : 'canvas';
}

function geneoCompareConnectorEntries(scene, first, second, selected)
{
    const rank = entry => entry.busIds ? -1 : entry.connection?.kind === 'family-partner' ? 2 : selected.has(entry.key) ? 1 : 0;
    const order = entry => scene.connectionOrder.get(entry.key) ?? scene.edgeOrder.get(entry.key);
    return rank(first) - rank(second) || order(first) - order(second);
}

function geneoConnectorStrokeRuns(entries, pinned, selected)
{
    const runs = [];
    let run = null;
    for (const entry of entries)
    {
        if (!entry.stroke || pinned.has(entry.key))
        {
            run = null;
            continue;
        }
        if (!run)
        {
            run = { bottom: runs.length === 0 && entry === entries[0], entries: [] };
            runs.push(run);
        }
        run.entries.push(entry);
    }
    // Backing stores are viewport-sized. Prefer the runs that replace the
    // most SVG when native controls split the layer into many small runs.
    return runs.sort((a, b) => b.entries.length - a.entries.length).slice(0, 4);
}

function geneoPrepareViewportCanvas(canvas, scene, camera)
{
    const context = canvas.getContext?.('2d');
    if (!context || context.isContextLost?.()) return null;
    const { clientWidth, clientHeight } = scene.wrap;
    const bounds = geneoCanvasRuntime.bounds;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const pixelWidth = Math.ceil(clientWidth * dpr);
    const pixelHeight = Math.ceil(clientHeight * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvas.style.left = `${-camera.x / camera.k - bounds.left}px`;
    canvas.style.top = `${-camera.y / camera.k - bounds.top}px`;
    canvas.style.width = `${clientWidth / camera.k}px`;
    canvas.style.height = `${clientHeight / camera.k}px`;
    context.resetTransform();
    context.clearRect(0, 0, pixelWidth, pixelHeight);
    context.setTransform(camera.k * dpr, 0, 0, camera.k * dpr, camera.x * dpr, camera.y * dpr);
    return context;
}

function geneoEnsureViewportCanvasSlot(slots, index, className, scene, onInvalidate)
{
    let slot = slots[index];
    if (!slot)
    {
        const canvas = document.createElement('canvas');
        canvas.className = className;
        canvas.setAttribute('aria-hidden', 'true');
        slot = { canvas, layer: null, view: null, entries: null, strokes: null };
        slots[index] = slot;
        for (const type of ['contextlost', 'contextrestored'])
            canvas.addEventListener?.(type, () =>
            {
                slot.view = null;
                onInvalidate?.(slot, index);
                if (geneoCanvasRuntime.sceneVisibility === scene) scene.frame?.request();
            });
    }
    return slot;
}

function geneoConnectorCanvasPlan(scene, camera, visible, pinned, selected)
{
    scene.denseEdges = geneoUseDenseEdgeCanvas(visible.length, scene.denseEdges);
    scene.edgeZoomMode = geneoEdgeZoomMode(camera.k, scene.edgeZoomMode ?? 'svg');
    const runs = typeof Path2D === 'function' && scene.svg
        ? geneoConnectorStrokeRuns(visible.map(entry => scene.edgeEntries.get(entry.key))
            .sort((a, b) => geneoCompareConnectorEntries(scene, a, b, selected)), pinned, selected) : [];
    return { runs, persistent: scene.denseEdges || scene.edgeZoomMode === 'canvas' };
}

function geneoSceneSelectionColor(scene)
{
    const themeKey = [typeof state !== 'undefined' ? state.theme || '' : '',
        typeof document !== 'undefined' ? document.documentElement?.getAttribute?.('data-theme') || '' : ''].join('|');
    if (scene.selectionColorKey !== themeKey || !scene.selectionColor)
    {
        scene.selectionColor = getComputedStyle(scene.stage).getPropertyValue('--gg-primary').trim();
        scene.selectionColorKey = themeKey;
    }
    return scene.selectionColor;
}

function geneoPaintConnectorCanvas(scene, camera, runs)
{
    const selected = geneoSelectedConnectionIdSet();
    if (typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.ensureReady(scene))
    {
        const ok = GeneoPixiRenderer.presentEdges(scene, camera, runs);
        for (const slot of scene.edgeCanvasSlots || [])
        {
            slot.canvas.hidden = true;
            slot.layer?.remove();
        }
        scene.edgeHitContext = GeneoPixiRenderer.ensureHitContext(scene);
        scene.edgeStrokeWrites = 0;
        scene.edgeCanvasUnavailable = false;
        const complete = ok && runs.length > 0;
        scene.canvasEdges = new Set(complete ? runs.flatMap(run => run.entries.map(entry => entry.key)) : []);
        return complete;
    }
    const selectionColor = runs.length ? geneoSceneSelectionColor(scene) : '';
    const { clientWidth, clientHeight } = scene.wrap;
    const { left, top } = geneoCanvasRuntime.bounds;
    const viewport = [camera.x, camera.y, camera.k, clientWidth, clientHeight, left, top,
        Math.min(2, globalThis.devicePixelRatio || 1)].join('|');
    scene.edgeCanvasSlots ??= [];
    scene.edgeStrokeWrites = 0;
    let context = null;
    let complete = runs.length > 0;
    scene.edgeCanvasUnavailable = false;
    for (const [index, run] of runs.entries())
    {
        const slot = geneoEnsureViewportCanvasSlot(scene.edgeCanvasSlots, index, 'geneo-edge-canvas', scene);
        const { canvas } = slot;
        const strokes = run.entries.map(entry => entry.stroke);
        const selection = run.entries.map(entry => entry.busIds
            ? entry.busIds.every(id => selected.has(id)) : selected.has(entry.key));
        const view = viewport + '|' + run.bottom + '|' + selectionColor + '|' + selection.map(Number).join('');
        const reusable = slot.view === view
            && slot.strokes.length === strokes.length
            && strokes.every((stroke, position) => stroke === slot.strokes[position]);
        context = reusable ? canvas.getContext('2d') : geneoPrepareViewportCanvas(canvas, scene, camera);
        if (!context?.isPointInStroke || context.isContextLost?.())
        {
            slot.view = null;
            complete = false;
            scene.edgeCanvasUnavailable = true;
            break;
        }
        if (run.bottom)
        {
            slot.layer?.remove();
            if (canvas.nextElementSibling !== scene.svg) scene.stage.insertBefore(canvas, scene.svg);
        }
        else
        {
            slot.layer ??= document.createElementNS(scene.svg.namespaceURI, 'foreignObject');
            const { layer } = slot;
            layer.setAttribute('aria-hidden', 'true');
            layer.setAttribute('pointer-events', 'none');
            if (canvas.parentNode !== layer) layer.appendChild(canvas);
            layer.setAttribute('x', -camera.x / camera.k);
            layer.setAttribute('y', -camera.y / camera.k);
            layer.setAttribute('width', scene.wrap.clientWidth / camera.k);
            layer.setAttribute('height', scene.wrap.clientHeight / camera.k);
            canvas.style.left = '0';
            canvas.style.top = '0';
            const last = run.entries.at(-1);
            let next = null;
            for (const group of scene.svg.children)
            {
                const entry = scene.edgeEntries.get(geneoConnectorGroupKey(group));
                if (entry && geneoCompareConnectorEntries(scene, entry, last, selected) > 0)
                {
                    next = group;
                    break;
                }
            }
            const reference = next || scene.svg.querySelector('[data-geneo-connection-preview], [data-geneo-pencil-preview]');
            if (layer.parentNode !== scene.svg || layer.nextElementSibling !== reference)
                scene.svg.insertBefore(layer, reference);
        }
        if (!reusable)
        {
            context.lineCap = context.lineJoin = 'round';
            for (const [position, stroke] of strokes.entries())
            {
                if (selection[position])
                {
                    context.strokeStyle = selectionColor;
                    context.lineWidth = stroke.width + 4 / camera.k;
                    context.setLineDash([]);
                    context.stroke(stroke.canvasPath ??= new Path2D(stroke.path));
                }
                context.strokeStyle = stroke.color;
                context.lineWidth = stroke.width;
                context.setLineDash(stroke.dash ? stroke.dash.split(' ').map(Number) : []);
                context.stroke(stroke.canvasPath ??= new Path2D(stroke.path));
                if (stroke.arrows?.length && typeof context.beginPath === 'function')
                {
                    const arrowLength = stroke.width * 5;
                    const arrowHalfWidth = stroke.width * 2.5;
                    context.fillStyle = stroke.color;
                    for (const arrow of stroke.arrows)
                    {
                        const baseX = arrow.x - arrow.ux * arrowLength;
                        const baseY = arrow.y - arrow.uy * arrowLength;
                        const perpX = -arrow.uy * arrowHalfWidth;
                        const perpY = arrow.ux * arrowHalfWidth;
                        context.beginPath();
                        context.moveTo(arrow.x, arrow.y);
                        context.lineTo(baseX + perpX, baseY + perpY);
                        context.lineTo(baseX - perpX, baseY - perpY);
                        context.closePath();
                        context.fill();
                    }
                }
            }
            slot.view = view;
            slot.strokes = strokes;
            scene.edgeStrokeWrites += strokes.length;
        }
    }
    for (const [index, slot] of scene.edgeCanvasSlots.entries())
    {
        slot.canvas.hidden = !complete || index >= runs.length;
        if (slot.canvas.hidden) slot.layer?.remove();
    }
    if (complete) scene.edgeHitContext = context;
    // The SVG admission pass consumes this set before the browser can paint.
    scene.canvasEdges = new Set(complete ? runs.flatMap(run => run.entries.map(entry => entry.key)) : []);
    return complete;
}

function geneoCardZoomTier(zoom, previous)
{
    if (zoom < (previous === 'overview' ? .25 : .19)) return 'overview';
    return zoom >= (previous === 'full' ? .54 : .64) ? 'full' : 'compact';
}

function geneoDrawFallbackPerson(context, node, person, paint, diagram, descriptor = null, paintState = null)
{
    if (!person && !descriptor?.person) return false;
    const info = descriptor?.person || geneoFallbackPersonDescriptor(node, person, paint, diagram);
    const setFont = font =>
    {
        if (!paintState || paintState.lastFont !== font)
        {
            context.font = font;
            if (paintState) paintState.lastFont = font;
        }
    };
    if (info.showPhoto)
    {
        context.fillStyle = info.avatarFill;
        context.beginPath();
        context.roundRect(info.avatarX, info.avatarY, info.avatarSize, info.avatarSize, info.avatarRadius);
        context.fill();
        context.fillStyle = info.avatarInk;
        setFont(info.initialsFont);
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(info.initials, info.avatarX + info.avatarSize / 2, info.avatarY + info.avatarSize / 2, info.avatarSize);
    }
    context.textAlign = info.align;
    context.textBaseline = 'middle';
    context.fillStyle = info.textColor;
    setFont(info.nameFont);
    context.fillText(info.nameText, info.nameX, info.nameY, info.available);
    return true;
}

function geneoFallbackPersonDescriptor(node, person, paint, diagram)
{
    const settings = geneoPersonCardEffectiveSettings(node, diagram, person);
    const { x, y, width, height } = node;
    let left = x + 15, top = y + 15, available = Math.max(1, width - 30);
    let nameX = left, nameY = top;
    let align = settings.nameAlignment || settings.alignment || 'left';
    let showPhoto = false, avatarX = 0, avatarY = 0, avatarSize = 0, avatarRadius = 0, avatarFill = '', avatarInk = '', initials = '', initialsFont = '';
    if (settings.fields.photo)
    {
        showPhoto = true;
        const target = geneoPersonCardPhotoBaseSize(settings);
        avatarSize = Math.max(0, settings.style === 'portrait'
            ? Math.min(target, width - 28, height * .44)
            : settings.style === 'chart'
                ? Math.min(target, height - 26, Math.max(60, width - 145))
                : Math.min(target, width - 110, height - 30));
        avatarX = settings.style === 'portrait' ? x + (width - avatarSize) / 2
            : settings.photoAlignment === 'right' ? x + width - 15 - avatarSize : x + 15;
        avatarY = settings.style === 'chart' ? y + (height - avatarSize) / 2 : y + 15;
        avatarRadius = Math.min(7, avatarSize / 2);
        const avatarPaint = geneoPersonAvatarPaint(paint, diagram);
        avatarFill = avatarPaint.fill;
        avatarInk = avatarPaint.ink;
        initials = geneoPersonInitials(person);
        initialsFont = `650 ${Math.max(1, avatarSize * .36)}px system-ui`;
        if (settings.style === 'portrait')
        {
            nameY = avatarY + avatarSize + 8;
            align = 'center';
        }
        else
        {
            available = Math.max(1, width - avatarSize - 45);
            if (settings.photoAlignment !== 'right') left += avatarSize + 15;
            nameX = left;
            nameY = settings.style === 'chart' ? y + height / 2 : avatarY + avatarSize / 2;
        }
    }
    else if (settings.style === 'compact')
    {
        align = 'center';
        nameY = y + height / 2;
    }
    if (align === 'center') nameX = left + available / 2;
    else if (align === 'right') nameX = left + available;
    return {
        showPhoto, avatarX, avatarY, avatarSize, avatarRadius, avatarFill, avatarInk, initials, initialsFont,
        align, nameX, nameY, available,
        textColor: geneoPaintCssColor(paint.text),
        nameFont: `650 ${settings.nameFontSize}px system-ui`,
        nameText: geneoPersonCardDisplayName(person, settings.nameFormat)
    };
}

function geneoCardPaintDescriptor(node, person, diagram)
{
    const paint = geneoResolveVisibleNodeAppearance(node, diagram, person ?? null);
    const { width, height } = node;
    const isDrawing = node.type === 'drawing';
    return {
        node, person,
        fillColor: geneoPaintCssColor(paint.fill),
        strokeColor: geneoPaintCssColor(paint.stroke),
        strokeEnabled: Boolean(paint.stroke?.enabled),
        strokeWidth: paint.strokeWidth || 1,
        dash: paint.strokePattern === 'dashed' ? [8, 7] : [],
        shadowEnabled: typeof geneoEffectiveNodeShadow === 'function'
            ? Boolean(geneoEffectiveNodeShadow(node, diagram, paint.fill))
            : false,
        radius: isDrawing ? 0 : Math.max(0, Math.min(width / 2, height / 2, geneoNodeCornerRadius(node, diagram, person ?? null) || 0)),
        shape: node.type === 'shape' ? normalizeGeneographShapeKind(node.shapeKind) : 'rectangle',
        drawingPoints: isDrawing ? geneoDrawingWorldPoints(node) : null,
        textColor: geneoPaintCssColor(paint.text),
        titleLine: !isDrawing && node.type !== 'shape' && node.type !== 'person' ? geneoNodeTitle(node).split('\n')[0] : '',
        personInfo: node.type === 'person' && person ? geneoFallbackPersonDescriptor(node, person, paint, diagram) : null
    };
}

function geneoDrawFallbackCard(context, node, zoom, tier, selected, selectionColor, person, diagram, descriptor = null, paintState = null)
{
    const info = descriptor || geneoCardPaintDescriptor(node, person, diagram);
    const { x, y, width, height } = node;
    context.fillStyle = info.fillColor;
    context.strokeStyle = info.strokeColor;
    context.lineWidth = Math.max(.5 / zoom, info.strokeWidth);
    context.setLineDash(info.dash);
    context.beginPath();
    if (node.type === 'drawing')
    {
        const [first, ...rest] = info.drawingPoints || [];
        if (!first) return;
        context.moveTo(first.x, first.y);
        for (let index = 0; index < rest.length - 1; index++)
        {
            const point = rest[index], next = rest[index + 1];
            context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
        }
        if (rest.length) context.lineTo(rest.at(-1).x, rest.at(-1).y);
        if (selected)
        {
            const color = context.strokeStyle;
            const widthPx = context.lineWidth;
            const dash = context.getLineDash();
            context.strokeStyle = selectionColor;
            context.lineWidth = widthPx + 4 / zoom;
            context.setLineDash([]);
            context.stroke();
            context.strokeStyle = color;
            context.lineWidth = widthPx;
            context.setLineDash(dash);
        }
        context.stroke();
        return;
    }
    const shape = info.shape;
    if (shape === 'ellipse') context.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
    else if (shape === 'diamond' || shape === 'triangle' || shape === 'hexagon')
    {
        const vertices = shape === 'diamond' ? [[.5, 0], [1, .5], [.5, 1], [0, .5]]
            : shape === 'triangle' ? [[.5, 0], [1, 1], [0, 1]]
                : [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]];
        vertices.forEach(([px, py], index) => context[index ? 'lineTo' : 'moveTo'](x + width * px, y + height * py));
        context.closePath();
    }
    else context.roundRect(x, y, width, height, info.radius);
    context.fill();
    if (info.strokeEnabled) context.stroke();
    if (selected)
    {
        context.strokeStyle = selectionColor;
        context.lineWidth = 2 / zoom;
        context.setLineDash([]);
        context.stroke();
    }
    if (node.type === 'shape') return;
    if (node.type === 'person' && info.personInfo)
    {
        geneoDrawFallbackPerson(context, node, person, null, diagram, { person: info.personInfo }, paintState);
        return;
    }
    if (width * zoom < 42 || height * zoom < 20) return;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillStyle = info.textColor;
    const titleFont = `650 ${tier === 'full' ? 13 : 16}px system-ui`;
    if (!paintState || paintState.lastFont !== titleFont)
    {
        context.font = titleFont;
        if (paintState) paintState.lastFont = titleFont;
    }
    context.textBaseline = 'top';
    context.fillText(info.titleLine, x + 8, y + 6, Math.max(1, width - 16));
    context.restore();
}

function geneoObjectCanvasRuns(scene, visible, pinned, nativeOnly = new Set())
{
    const entries = visible.map(entry => ({ ...entry, z: geneoObjectPaintOrder(entry.node) }));
    const visibleKeys = new Set(entries.map(entry => entry.key));
    const included = new Set(entries.map(entry => entry.key));
    for (const key of pinned)
    {
        if (included.has(key)) continue;
        const node = scene.nodeById.get(key);
        if (node) entries.push({ key, node, z: geneoObjectPaintOrder(node) });
    }
    entries.sort((a, b) => a.z - b.z || scene.cardOrder.get(a.key) - scene.cardOrder.get(b.key));
    const runs = [];
    let run = null;
    for (const entry of entries)
    {
        if (nativeOnly.has(entry.key))
        {
            if (run) run.before = scene.cards.get(entry.key) || null;
            run = null;
            continue;
        }
        if (!visibleKeys.has(entry.key)) continue;
        if (!run || (run.z < 15) !== (entry.z < 15))
        {
            run = { z: entry.z, entries: [], before: null };
            runs.push(run);
        }
        run.entries.push(entry);
        if (pinned.has(entry.key))
            run.interactive = Math.max(run.interactive || 0, entry.key === state.selectedGeneoNodeId ? 2 : 1);
    }
    // Keep viewport backing stores bounded while still transferring the
    // largest compatible runs when retained objects split the paint order.
    for (const candidate of runs)
        candidate.missing = candidate.entries.reduce((count, entry) => count + Number(!scene.cards.has(entry.key)), 0);
    const chosen = new Set([...runs].sort((a, b) => (b.interactive || 0) - (a.interactive || 0)
        || b.missing - a.missing || b.entries.length - a.entries.length).slice(0, 4));
    return runs.filter(run => chosen.has(run));
}

function geneoCanvasObjectDimmed(node, person, highlight)
{
    if (!highlight || highlight === 'none' || highlight === node.type) return false;
    if (node.type === 'person' && (highlight === 'linked' || highlight === 'unlinked'))
    {
        const linked = person?.treePersonId ? getPerson(person.treePersonId) : null;
        const valid = Boolean(linked && !linked.deleted && linked.projectId === currentProjectId());
        return highlight === 'linked' ? !valid : valid;
    }
    return true;
}

function geneoPresentObjectCanvases(scene, camera, visible, pinned, useCanvas, nativeOnly = new Set())
{
    scene.objectCanvasSlots ??= [];
    scene.objectCanvases ??= [];
    const runs = useCanvas ? geneoObjectCanvasRuns(scene, visible, pinned, nativeOnly) : [];
    const paintCacheKey = [scene.board?.modifiedAt || '',
        typeof state !== 'undefined' ? state.theme || '' : ''].join('|');
    if (scene.cardPaintKey !== paintCacheKey)
    {
        scene.cardPaintKey = paintCacheKey;
        scene.cardPaintCache = new Map();
    }
    if (typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.ensureReady(scene))
    {
        const ok = GeneoPixiRenderer.presentCards(scene, camera, runs);
        for (const slot of scene.objectCanvasSlots)
        {
            slot.canvas.hidden = true;
        }
        for (const slot of scene.objectSelectionSlots || [])
        {
            slot.canvas.hidden = true;
        }
        const ready = ok && runs.length > 0;
        scene.canvasUnavailable = false;
        scene.canvasCards = ready
            ? new Set(runs.flatMap(run => run.entries.map(entry => entry.key)))
            : new Set();
        for (const [key, card] of scene.cards)
        {
            card.toggleAttribute('data-geneo-canvas-card', scene.canvasCards.has(key) && !pinned.has(key));
            card.toggleAttribute('data-geneo-canvas-overlay', scene.canvasCards.has(key) && pinned.has(key));
        }
        return ready;
    }
    const selected = geneoSelectedNodeIdSet();
    const selectionColor = runs.length
        ? (typeof geneoSceneSelectionColor === 'function'
            ? geneoSceneSelectionColor(scene)
            : getComputedStyle(scene.stage).getPropertyValue('--gg-primary').trim())
        : '';
    const bounds = geneoCanvasRuntime.bounds;
    const highlight = geneoCanvasRuntime.objectHighlight || 'none';
    const view = [camera.x, camera.y, camera.k, scene.wrap.clientWidth, scene.wrap.clientHeight,
        bounds.left, bounds.top, Math.min(2, globalThis.devicePixelRatio || 1), scene.cardTier,
        scene.objectGeometryRevision || 0, scene.board?.modifiedAt || '', highlight].join('|');
    let ready = runs.length > 0;
    scene.canvasUnavailable = false;
    const trackSelectionInBase = highlight !== 'none';
    for (const [index, run] of (ready ? runs : []).entries())
    {
        const slot = geneoEnsureViewportCanvasSlot(scene.objectCanvasSlots, index, 'geneo-object-canvas', scene);
        const { canvas } = slot;
        scene.objectCanvases[index] = canvas;
        const entries = run.entries.map(entry => trackSelectionInBase
            ? [entry.key, entry.node, selected.has(entry.key)] : [entry.key, entry.node]);
        const reusable = slot.view === view && slot.entries?.length === entries.length
            && entries.every((entry, position) => entry.every((value, field) => value === slot.entries[position][field]));
        const context = reusable ? canvas.getContext?.('2d') : geneoPrepareViewportCanvas(canvas, scene, camera);
        if (!context || context.isContextLost?.() || typeof context.roundRect !== 'function')
        {
            slot.view = null;
            ready = false;
            scene.canvasUnavailable = true;
            break;
        }
        canvas.style.zIndex = run.z;
        if (canvas.parentNode !== scene.stage || canvas.nextSibling !== run.before)
            scene.stage.insertBefore(canvas, run.before);
        if (!reusable)
        {
            const paintState = { lastFont: '' };
            for (const { key, node } of run.entries)
            {
                const person = scene.personById?.get(node.personId);
                let descriptor = scene.cardPaintCache?.get(key);
                if (!descriptor || descriptor.node !== node || descriptor.person !== person)
                {
                    if (typeof geneoCardPaintDescriptor === 'function'
                        && typeof geneoResolveVisibleNodeAppearance === 'function')
                    {
                        descriptor = geneoCardPaintDescriptor(node, person, scene.diagram);
                        scene.cardPaintCache?.set(key, descriptor);
                    }
                }
                const dimmed = trackSelectionInBase && !selected.has(node.id)
                    && geneoCanvasObjectDimmed(node, person, highlight);
                if (dimmed) context.globalAlpha = .38;
                geneoDrawFallbackCard(context, node, camera.k, scene.cardTier, false, '',
                    person, scene.diagram, descriptor, paintState);
                if (dimmed) context.globalAlpha = 1;
            }
            slot.view = view;
            slot.entries = entries;
        }
    }
    for (const [index, slot] of scene.objectCanvasSlots.entries())
        slot.canvas.hidden = !ready || index >= runs.length;
    scene.canvasCards = ready ? new Set(runs.flatMap(run => run.entries.map(entry => entry.key))) : new Set();
    geneoPresentObjectSelectionCanvas(scene, camera, runs, selected, selectionColor, ready);
    for (const [key, card] of scene.cards)
    {
        card.toggleAttribute('data-geneo-canvas-card', scene.canvasCards.has(key) && !pinned.has(key));
        card.toggleAttribute('data-geneo-canvas-overlay', scene.canvasCards.has(key) && pinned.has(key));
    }
    return ready;
}

function geneoPresentObjectSelectionCanvas(scene, camera, runs, selected, selectionColor, ready)
{
    scene.objectSelectionSlots ??= [];
    const selectedEntries = ready && selected.size
        ? runs.flatMap(run => run.entries.filter(entry => selected.has(entry.key))) : [];
    if (!selectedEntries.length)
    {
        if (scene.objectSelectionSlots[0]) scene.objectSelectionSlots[0].canvas.hidden = true;
        return;
    }
    const slot = geneoEnsureViewportCanvasSlot(scene.objectSelectionSlots, 0,
        'geneo-object-canvas geneo-object-selection-canvas', scene);
    const { canvas } = slot;
    const bounds = geneoCanvasRuntime.bounds;
    const view = [camera.x, camera.y, camera.k, scene.wrap.clientWidth, scene.wrap.clientHeight,
        bounds.left, bounds.top, Math.min(2, globalThis.devicePixelRatio || 1),
        scene.objectGeometryRevision || 0, selectionColor].join('|');
    const keys = selectedEntries.map(entry => entry.key);
    const reusable = slot.view === view && slot.entries?.length === keys.length
        && keys.every((key, index) => key === slot.entries[index]);
    const context = reusable ? canvas.getContext?.('2d') : geneoPrepareViewportCanvas(canvas, scene, camera);
    if (!context || context.isContextLost?.() || typeof context.roundRect !== 'function')
    {
        slot.view = null;
        canvas.hidden = true;
        return;
    }
    canvas.style.zIndex = Math.max(...runs.map(run => run.z)) + 1;
    if (canvas.parentNode !== scene.stage) scene.stage.insertBefore(canvas, null);
    if (!reusable)
    {
        context.strokeStyle = selectionColor;
        context.setLineDash?.([]);
        for (const { key, node } of selectedEntries)
        {
            const descriptor = scene.cardPaintCache?.get(key);
            const { x, y, width, height } = node;
            context.beginPath?.();
            if (node.type === 'drawing')
            {
                const points = descriptor?.drawingPoints || (typeof geneoDrawingWorldPoints === 'function' ? geneoDrawingWorldPoints(node) : []);
                if (!points.length) continue;
                const [first, ...rest] = points;
                context.moveTo?.(first.x, first.y);
                for (let index = 0; index < rest.length - 1; index++)
                {
                    const point = rest[index], next = rest[index + 1];
                    context.quadraticCurveTo?.(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
                }
                if (rest.length) context.lineTo?.(rest.at(-1).x, rest.at(-1).y);
                context.lineWidth = (descriptor?.strokeWidth || 1) + 4 / camera.k;
                context.stroke?.();
                continue;
            }
            const shape = descriptor?.shape || 'rectangle';
            if (shape === 'ellipse') context.ellipse?.(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
            else if (shape === 'diamond' || shape === 'triangle' || shape === 'hexagon')
            {
                const vertices = shape === 'diamond' ? [[.5, 0], [1, .5], [.5, 1], [0, .5]]
                    : shape === 'triangle' ? [[.5, 0], [1, 1], [0, 1]]
                        : [[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]];
                vertices.forEach(([px, py], index) => context[index ? 'lineTo' : 'moveTo']?.(x + width * px, y + height * py));
                context.closePath?.();
            }
            else context.roundRect(x, y, width, height, descriptor?.radius || 0);
            context.lineWidth = 2 / camera.k;
            context.stroke?.();
        }
        slot.view = view;
        slot.entries = keys;
    }
    canvas.hidden = false;
}

function geneoSceneNodeEntry(node)
{
    const points = node.type === 'drawing' ? geneoDrawingWorldPoints(node) : [];
    const box = sceneRect(node.x, node.y, node.width, node.height);
    const drawing = points.length ? scenePathBounds(points) : box;
    return { key: node.id, node, bounds: {
        left: Math.min(box.left, drawing.left), top: Math.min(box.top, drawing.top),
        right: Math.max(box.right, drawing.right), bottom: Math.max(box.bottom, drawing.bottom)
    } };
}

function geneoSceneSegmentBounds(points, padding = 0)
{
    return points.slice(1).map((end, index) =>
    {
        const start = points[index];
        return sceneRect(Math.min(start.x, end.x) - padding, Math.min(start.y, end.y) - padding,
            Math.abs(end.x - start.x) + padding * 2, Math.abs(end.y - start.y) + padding * 2);
    });
}

function geneoSceneSameBounds(first, second)
{
    return first?.length === second.length && second.every((box, index) =>
        ['left', 'top', 'right', 'bottom'].every(key => first[index][key] === box[key]));
}

function geneoRecordSceneConnections(entries)
{
    const previous = new Map((geneoCanvasRuntime.sceneConnectionEntries || []).map(entry => [entry.key, entry]));
    for (const entry of entries)
    {
        const compatible = previous.get(entry.key);
        if (geneoSceneSameBounds(compatible?.segmentBounds, entry.segmentBounds))
            entry.segmentBounds = compatible.segmentBounds;
        const before = compatible?.stroke;
        const after = entry.stroke;
        if (!before || !after || before.path !== after.path) continue;
        if (before.color === after.color && before.width === after.width && before.dash === after.dash
            && (before.arrowStyle || 'none') === (after.arrowStyle || 'none'))
            entry.stroke = before;
        else after.canvasPath = before.canvasPath;
    }
    geneoCanvasRuntime.sceneConnectionEntries = entries;
    geneoRequestSceneVisibility();
}

function geneoConnectorGroupKey(group)
{
    return group.dataset.geneoConnectionGroup ?? 'bus:' + group.dataset.geneoFamilyBusGroup;
}

function geneoPatchConnectorGeometry(group, replacement, before, after)
{
    if (!before) return false;
    const coordinates = / (d|x1|x2|y1|y2|cx|cy|transform)="[^"]*"/g;
    if (before.replace(coordinates, '') !== after.replace(coordinates, '')) return false;
    const selector = 'path, line, circle, .geneo-relationship-date';
    const current = [...group.querySelectorAll(selector)];
    const next = [...replacement.querySelectorAll(selector)];
    if (current.length !== next.length || current.some((element, index) => element.tagName !== next[index].tagName))
        return false;
    for (const [index, element] of current.entries())
    {
        for (const name of ['d', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'transform'])
        {
            const value = next[index].getAttribute(name);
            if (value !== null && element.getAttribute(name) !== value) element.setAttribute(name, value);
        }
    }
    return true;
}

function geneoPatchLiveConnectorGroups(svg, entries, previous = [])
{
    const available = new Map([...svg.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]')]
        .map(group => [geneoConnectorGroupKey(group), group]));
    const oldMarkup = new Map(previous.map(entry => [entry.key, entry.markup]));
    let next = [...available.values()].at(-1)?.nextElementSibling
        ?? svg.querySelector('[data-geneo-connection-preview], [data-geneo-pencil-preview]');
    for (let index = entries.length - 1; index >= 0; index--)
    {
        const { key, markup } = entries[index];
        let group = available.get(key);
        available.delete(key);
        const before = oldMarkup.get(key);
        if (!group || before !== markup)
        {
            const container = document.createElementNS(svg.namespaceURI, 'svg');
            container.innerHTML = markup;
            const replacement = container.firstElementChild;
            if (!group || !geneoPatchConnectorGeometry(group, replacement, before, markup))
            {
                if (group)
                {
                    const focused = document.activeElement;
                    const focusIndex = [...group.querySelectorAll('[tabindex]')].indexOf(focused);
                    group.replaceWith(replacement);
                    replacement.querySelectorAll('[tabindex]')[focusIndex]?.focus({ preventScroll: true });
                }
                else svg.insertBefore(replacement, next);
                group = replacement;
                localizeUI(group, { suppressObserverReplay: true });
                bindGeneographConnectorGroups(group);
            }
        }
        if (group.nextElementSibling !== next) svg.insertBefore(group, next);
        next = group;
    }
    for (const group of available.values()) group.remove();
}

function geneoSyncSceneConnectionIndex(scene, entries = [])
{
    const current = new Set();
    for (const entry of entries)
    {
        current.add(entry.key);
        if (!geneoSceneSameBounds(scene.edgeBounds.get(entry.key), entry.segmentBounds))
        {
            scene.edges.set(entry);
            scene.edgeBounds.set(entry.key, entry.segmentBounds);
        }
    }
    for (const key of scene.edgeBounds.keys())
    {
        if (current.has(key)) continue;
        scene.edgeBounds.delete(key);
        scene.edges.remove(key);
    }
}

function geneoMountSceneVisibility(stage, diagram)
{
    geneoDisposeSceneVisibility();
    const runtime = geneoCanvasRuntime;
    const wrap = stage.closest('[data-geneo-canvas-wrap]');
    if (!wrap) return;
    const ordered = geneoOrderedBoardNodes(diagram.nodes);
    const scene = { stage, diagram, board: selectedGeneographBoard(), wrap, svg: null,
        nodes: createSceneVisibility(diagram.nodes.map(geneoSceneNodeEntry)),
        nodeById: new Map(diagram.nodes.map(node => [node.id, node])),
        personById: new Map(diagram.people.map(person => [person.id, person])),
        cardOrder: new Map(ordered.map((node, index) => [node.id, index])),
        connectionOrder: new Map((diagram.connections || []).map((connection, index) => [connection.id, index])),
        edges: createSceneVisibility(), edgeBounds: new Map(),
        cards: new Map() };
    runtime.sceneVisibility = scene;
    scene.frame = createSceneFrame(() =>
    {
        if (geneoCanvasRuntime === runtime && runtime.sceneVisibility === scene && stage.isConnected
            && selectedGeneographDiagram() === scene.diagram)
            geneoPresentSceneVisibility(scene);
    });
    scene.request = () => scene.frame.request();
    wrap.addEventListener('scroll', scene.request, { passive: true });
    scene.canvasInput = event =>
    {
        if (!geneoHandleCanvasEdgeInput(scene, event)) geneoHandleCanvasCardInput(scene, event);
    };
    for (const type of ['pointerdown', 'click', 'dblclick', 'contextmenu'])
        wrap.addEventListener(type, scene.canvasInput, true);
    stage.addEventListener('focusin', scene.request);
    stage.addEventListener('focusout', scene.request);
    if (typeof ResizeObserver === 'function')
    {
        scene.observer = new ResizeObserver(scene.request);
        scene.observer.observe(wrap);
    }
    scene.frame.flush();
}

function geneoDisposeSceneVisibility()
{
    const scene = geneoCanvasRuntime.sceneVisibility;
    if (!scene) return;
    if (typeof cancelGeneographMarquee === 'function') cancelGeneographMarquee();
    if (typeof GeneoPixiRenderer !== 'undefined') GeneoPixiRenderer.dispose(scene);
    geneoCanvasRuntime.sceneVisibility = null;
    scene.frame.cancel();
    scene.observer?.disconnect();
    for (const { canvas, layer } of scene.edgeCanvasSlots || [])
    {
        canvas.remove();
        layer?.remove();
    }
    for (const canvas of scene.objectCanvases || []) canvas.remove();
    for (const { canvas } of scene.objectSelectionSlots || []) canvas.remove();
    scene.wrap.removeEventListener('scroll', scene.request);
    for (const type of ['pointerdown', 'click', 'dblclick', 'contextmenu'])
        scene.wrap.removeEventListener(type, scene.canvasInput, true);
    scene.stage.removeEventListener('focusin', scene.request);
    scene.stage.removeEventListener('focusout', scene.request);
}

function geneoSceneCurrent()
{
    const scene = geneoCanvasRuntime.sceneVisibility;
    return scene?.stage.isConnected && scene.diagram === selectedGeneographDiagram() ? scene : null;
}

function geneoRequestSceneVisibility()
{
    geneoSceneCurrent()?.frame.request();
}

function geneoRefreshSceneSelection()
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    if (scene.canvasEdges?.size || scene.canvasCards?.size)
    {
        scene.selectionOnly = true;
        scene.frame.flush();
    }
    else scene.frame.request();
}

function geneoSceneNodeCandidates(rect)
{
    const scene = geneoSceneCurrent();
    return scene ? scene.nodes.query(rect).map(entry => entry.node) : selectedGeneographDiagram().nodes;
}

function geneoSceneConnectionCandidates(rect)
{
    const scene = geneoSceneCurrent();
    if (!scene) return null;
    geneoSyncConnectorPresentation(scene);
    const ids = new Set();
    for (const entry of scene.edges.query(rect))
    {
        const current = scene.edgeEntries.get(entry.key);
        if (current?.busIds) current.busIds.forEach(id => ids.add(id));
        else if (current?.connection) ids.add(current.connection.id);
    }
    return ids;
}

function geneoUpdateSceneGeometry(nodes = [])
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    scene.objectGeometryRevision = (scene.objectGeometryRevision || 0) + 1;
    for (const node of nodes)
    {
        scene.nodes.set(geneoSceneNodeEntry(node));
        scene.cardPaintCache?.delete(node.id);
        scene.nativeOnlyByNode?.delete(node.id);
    }
    if (typeof GeneoPixiRenderer !== 'undefined') GeneoPixiRenderer.markNodesDirty(scene, nodes);
    scene.frame.request();
}

function geneoPickCanvasCard(scene, point, above, order = -Infinity)
{
    const gap = 6 / Math.max(.1, state.geneoZoom / 100);
    const rect = sceneRect(point.x - gap, point.y - gap, gap * 2, gap * 2);
    let hit = null;
    let z = above;
    for (const entry of scene.nodes.query(rect))
    {
        const { node, key, bounds } = entry;
        if (!scene.canvasCards?.has(key) && scene.pointerCard !== key) continue;
        if (node.type === 'drawing' ? !geneoDrawingIntersectsRect(node, rect) : !geneoPointInsideRect(point, bounds))
            continue;
        const rank = geneoObjectPaintOrder(node);
        const candidateOrder = scene.cardOrder.get(key);
        if (rank < z || (rank === z && candidateOrder <= order)) continue;
        hit = entry;
        z = rank;
        order = candidateOrder;
    }
    return hit;
}

function geneoPickCanvasEdge(scene, point, zoom, above)
{
    const context = scene.edgeHitContext;
    if (!context?.isPointInStroke || typeof Path2D !== 'function') return null;
    const radius = 7 / Math.max(.1, zoom);
    const rect = sceneRect(point.x - radius, point.y - radius, radius * 2, radius * 2);
    const selected = geneoSelectedConnectionIdSet();
    const candidates = scene.edges.query(rect)
        .filter(entry => scene.canvasEdges.has(entry.key) || scene.pointerEdge === entry.key)
        .map(entry => scene.edgeEntries.get(entry.key))
        .filter(entry => !above || geneoCompareConnectorEntries(scene, entry, above, selected) > 0)
        .sort((a, b) => geneoCompareConnectorEntries(scene, b, a, selected));
    context.save();
    try
    {
        context.resetTransform();
        context.lineWidth = radius * 2;
        context.setLineDash([]);
        for (const entry of candidates)
        {
            const stroke = entry.stroke;
            if (!stroke || !context.isPointInStroke(stroke.canvasPath ??= new Path2D(stroke.path), point.x, point.y))
                continue;
            const rail = entry.railPath && context.isPointInStroke(new Path2D(entry.railPath), point.x, point.y);
            return { entry, rail };
        }
        return null;
    }
    finally
    {
        context.restore();
    }
}

function geneoPlacementTarget(event)
{
    const native = event.target.closest('[data-geneo-node]');
    const node = native ? getGeneographNode(native.dataset.geneoNode) : null;
    const scene = geneoSceneCurrent();
    if (!scene?.canvasCards?.size && !scene?.canvasEdges?.size) return { node, edge: false };
    const point = geneoPointerToCanvas(event);
    const card = scene.canvasCards?.size && geneoPickCanvasCard(scene, point,
        node ? geneoObjectPaintOrder(node) : -Infinity, scene.cardOrder.get(node?.id));
    const target = card?.node || node;
    const edge = scene.canvasEdges?.size && (!target || geneoObjectPaintOrder(target) < 15)
        && Boolean(geneoPickCanvasEdge(scene, point, state.geneoZoom / 100));
    return { node: target, edge: Boolean(edge) };
}

function geneoHandleCanvasEdgeInput(scene, event)
{
    if (geneoSceneCurrent() !== scene || (!scene.canvasEdges?.size && !scene.pointerEdge)
        || !scene.stage.contains(event.target) || !['select', 'pan', 'connect'].includes(geneoEffectiveCanvasTool()))
        return false;
    const native = event.target.closest('article[data-geneo-node], .geneo-connections');
    const node = scene.nodeById.get(native?.dataset.geneoNode);
    const nativeGroup = event.target.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    const above = nativeGroup && scene.edgeEntries.get(geneoConnectorGroupKey(nativeGroup));
    const point = geneoPointerToCanvas(event);
    const hit = (!native || above || node && geneoObjectPaintOrder(node) < 15)
        && !event.target.closest('[data-geneo-waypoint], [data-geneo-segment], [data-geneo-family-junction]')
        && !geneoPickCanvasCard(scene, point, 15)
        && geneoPickCanvasEdge(scene, point, state.geneoZoom / 100, above);
    if (!hit)
    {
        if (event.type === 'pointerdown' && scene.pointerEdge)
        {
            scene.pointerEdge = null;
            if (!event.target.closest('.geneo-connection-hit, .geneo-segment-hit')) clearGeneographConnectionClick();
            scene.frame.request();
        }
        return false;
    }
    if (event.type === 'dblclick') return false;
    const { entry, rail } = hit;
    scene.pointerEdge = entry.key;
    scene.frame.flush();
    const path = scene.paths.get(entry.key)?.querySelector(entry.busIds
        ? (rail ? '[data-geneo-family-bus-rail]' : '[data-geneo-family-bus]') : '.geneo-connection-hit');
    if (!path) return false;
    if (event.type === 'pointerdown')
    {
        if (rail) startGeneographFamilyBusRailDrag(event, path);
        else if (!entry.busIds) startGeneographSelectedConnectionDrag(event, entry.connection);
    }
    else if (event.type === 'contextmenu')
    {
        event.preventDefault();
        const ids = entry.busIds || [entry.key];
        openGeneographObjectContextMenu(ids[0], event.clientX, event.clientY, 'canvas', ids);
    }
    else if (entry.busIds) handleGeneographFamilyBusSelection(event, path);
    else handleGeneographConnectionClick(event, path);
    event.stopImmediatePropagation();
    return true;
}

function geneoHandleCanvasCardInput(scene, event)
{
    if (geneoSceneCurrent() !== scene || (!scene.canvasCards?.size && !scene.pointerCard)
        || !scene.stage.contains(event.target) || !['select', 'pan', 'connect'].includes(geneoEffectiveCanvasTool()))
        return;
    const nativeCard = event.target.closest('article[data-geneo-node]');
    const nativeNode = scene.nodeById.get(nativeCard?.dataset.geneoNode);
    const nativePath = event.target.closest('.geneo-connections');
    const above = nativeNode ? geneoObjectPaintOrder(nativeNode) : nativePath ? 15 : -Infinity;
    const hit = geneoPickCanvasCard(scene, geneoPointerToCanvas(event), above, scene.cardOrder.get(nativeNode?.id));
    if (!hit || hit.key === nativeNode?.id)
    {
        if (event.type === 'pointerdown' && scene.pointerCard && nativeNode?.id !== scene.pointerCard)
        {
            scene.pointerCard = null;
            scene.frame.request();
        }
        return;
    }
    scene.pointerCard = hit.key;
    scene.frame.flush();
    const card = scene.cards.get(hit.key);
    const action = card && geneoCardCanvasActions.get(card)?.get(event.type);
    if (!action) return;
    action(event);
    if (event.type !== 'pointerdown') event.stopImmediatePropagation();
}

function geneoPresentSceneCards(scene, visible, near, pinned, camera, nativeOnly = new Set())
{
    const required = new Map();
    for (const entry of visible)
        if (geneoNodeEffectiveVisible(entry.node)) required.set(entry.key, entry);
    for (const key of pinned)
    {
        const node = scene.nodeById.get(key);
        if (node && geneoNodeEffectiveVisible(node)) required.set(key, { key, node });
    }
    scene.cardDensityOverview = required.size > (scene.cardDensityOverview ? 800 : GENEO_CARD_OVERSCAN_LIMIT);
    const overview = scene.cardTier === 'overview' || scene.cardDensityOverview;
    const overscan = near.filter(entry => (!overview || nativeOnly.has(entry.key))
        && !required.has(entry.key) && geneoNodeEffectiveVisible(entry.node))
        .sort((first, second) => Number(nativeOnly.has(second.key)) - Number(nativeOnly.has(first.key))
            || Number(scene.cards.has(second.key)) - Number(scene.cards.has(first.key)))
        .slice(0, Math.max(0, GENEO_CARD_OVERSCAN_LIMIT - (overview
            ? [...required.keys()].filter(key => nativeOnly.has(key)).length : required.size)));
    const wanted = new Set([...required.keys(), ...overscan.map(entry => entry.key)]);
    for (const [key, card] of scene.cards)
    {
        if (wanted.has(key)) continue;
        card.remove();
        scene.cards.delete(key);
    }
    let geometryChanged = false;
    const recordGeometry = nodes =>
    {
        geneoUpdateSceneGeometry(nodes);
        geometryChanged = true;
    };
    const measure = (stageName, fn) => typeof appPerf === 'undefined' ? fn() : appPerf.geneoMeasure(stageName, fn);
    const patchedNodes = [];
    const patchedCards = [];
    const patch = ({ key, node }) =>
    {
        const template = document.createElement('template');
        template.innerHTML = renderGeneographObject(node).trim();
        const card = template.content.firstElementChild;
        if (!card) return;
        const rank = scene.cardOrder.get(key);
        let next = null;
        let nextRank = Infinity;
        for (const [id, element] of scene.cards)
        {
            const candidate = scene.cardOrder.get(id);
            if (candidate <= rank || candidate >= nextRank) continue;
            next = element;
            nextRank = candidate;
        }
        scene.stage.insertBefore(card, next);
        scene.cards.set(key, card);
        if (state.language === 'ru')
            measure('localization', () => localizeUI(card, { suppressObserverReplay: true }));
        measure('binding', () => bindGeneographCanvasObjects(card));
        patchedNodes.push(node);
        patchedCards.push(card);
    };
    const runAutoSizeBatch = () =>
    {
        if (!patchedNodes.length) return;
        const nodes = patchedNodes.splice(0);
        const cards = patchedCards.splice(0);
        measure('autoSize', () =>
        {
            syncGeneographAutoPersonCardHeights(nodes, recordGeometry);
            if (scene.cardTier === 'full')
                syncGeneographPersonCardTextFit(scene.stage, state.geneoZoom / 100, cards);
            syncGeneographAutoPlaceSizes(nodes, recordGeometry);
        });
    };
    for (const entry of required.values())
        if (pinned.has(entry.key) && !scene.cards.has(entry.key)) patch(entry);
    const visibleDemand = [...required.values()].filter(entry => !pinned.has(entry.key));
    const zooming = typeof geneoCanvasRuntime !== 'undefined' && Boolean(geneoCanvasRuntime.zooming);
    const selectionOnly = Boolean(scene.selectionOnly);
    const overviewDemand = selectionOnly ? [] : (overview || zooming)
        ? visibleDemand.filter(entry => nativeOnly.has(entry.key) || (scene.canvasCards && !scene.canvasCards.has(entry.key)))
        : visibleDemand;
    const now = () => performance.now();
    const deadline = now() + GENEO_CARD_BUDGET_MS;
    const admission = hydrateSceneLayer({ visible: overviewDemand, overscan: (zooming || selectionOnly) ? [] : overscan,
        ready: entry => scene.cards.has(entry.key), patch,
        limit: GENEO_CARD_PATCH_LIMIT, deadline, now });
    runAutoSizeBatch();
    const selectionPending = selectionOnly && !overview
        && visibleDemand.some(entry => !scene.cards.has(entry.key));
    const usesCanvas = measure('scene', () => geneoPresentObjectCanvases(scene, camera,
        visible.filter(entry => required.has(entry.key)), pinned,
        overview || zooming || admission.visiblePending > 0 || selectionPending, nativeOnly));
    if (overview && usesCanvas)
    {
        for (const [key, card] of scene.cards)
        {
            if (pinned.has(key) || !scene.canvasCards.has(key)) continue;
            card.remove();
            scene.cards.delete(key);
        }
    }
    if ((overview || zooming || admission.visiblePending || selectionPending) && scene.canvasUnavailable)
    {
        // If Canvas is unavailable, complete visible DOM before paint.
        for (const entry of visibleDemand)
            if (!scene.cards.has(entry.key)) patch(entry);
        runAutoSizeBatch();
    }
    const uncoveredPending = (usesCanvas || selectionPending)
        && visibleDemand.some(entry => !scene.canvasCards.has(entry.key) && !scene.cards.has(entry.key));
    for (const [key, card] of scene.cards)
        card.toggleAttribute('data-geneo-pinned-card', pinned.has(key));
    if (geometryChanged)
    {
        const svg = scene.stage.querySelector('.geneo-connections');
        if (svg) renderGeneographConnectors(svg);
    }
    if (admission.pending || uncoveredPending || selectionPending) scene.frame.request();
}

function geneoPresentSceneConnectorGroups(scene, visible, near, pinned, camera)
{
    const svg = scene.svg;
    if (!svg) return;
    const selected = geneoSelectedConnectionIdSet();
    const { runs, persistent } = geneoConnectorCanvasPlan(scene, camera, visible, pinned, selected);
    const transferableEntries = runs.flatMap(run => run.entries)
        .sort((first, second) => geneoCompareConnectorEntries(scene, first, second, selected));
    const transferable = new Set(transferableEntries.map(entry => entry.key));
    const required = new Set([...visible.map(entry => entry.key), ...pinned]);
    const overscan = near.filter(entry => !required.has(entry.key))
        .sort((a, b) => Number(scene.paths.has(b.key)) - Number(scene.paths.has(a.key)))
        .slice(0, Math.max(0, GENEO_EDGE_OVERSCAN_LIMIT - required.size));
    const wanted = new Set([...required, ...overscan.map(entry => entry.key)]);
    for (const [key, group] of scene.paths)
    {
        if (wanted.has(key)) continue;
        group.remove();
        scene.paths.delete(key);
    }
    const compare = (first, second) => geneoCompareConnectorEntries(scene, first, second, selected);
    const previewRef = svg.querySelector?.('[data-geneo-connection-preview], [data-geneo-pencil-preview]') || null;
    let orderedPaths = null;
    const ensureOrderedPaths = () =>
    {
        if (orderedPaths) return orderedPaths;
        orderedPaths = [];
        for (const [otherKey, otherGroup] of scene.paths)
        {
            const other = scene.edgeEntries.get(otherKey);
            if (other) orderedPaths.push({ key: otherKey, group: otherGroup, entry: other });
        }
        orderedPaths.sort((first, second) => compare(first.entry, second.entry));
        return orderedPaths;
    };
    const patch = ({ key }) =>
    {
        const entry = scene.edgeEntries.get(key);
        if (!entry?.markup) return;
        const container = document.createElementNS(svg.namespaceURI, 'svg');
        container.innerHTML = entry.markup;
        const group = container.firstElementChild;
        if (entry.connection)
        {
            const active = selected.has(key);
            group.classList.toggle('selected', active);
            group.querySelectorAll('[data-geneo-segment], [data-geneo-waypoint]').forEach(control => control.remove());
            if (active)
            {
                const { segments, waypoints } = renderGeneographConnectionSelectionControls(entry.connection,
                    entry.points, entry.style, entry.bus);
                group.querySelector('.geneo-connection-line').insertAdjacentHTML('beforebegin', segments);
                const junction = group.querySelector('.geneo-family-junction');
                if (junction) junction.insertAdjacentHTML('beforebegin', waypoints);
                else group.insertAdjacentHTML('beforeend', waypoints);
            }
        }
        else if (entry.busIds) group.classList.toggle('selected', entry.busIds.every(id => selected.has(id)));
        const list = ensureOrderedPaths();
        let low = 0, high = list.length;
        while (low < high)
        {
            const mid = (low + high) >> 1;
            if (compare(list[mid].entry, entry) <= 0) low = mid + 1;
            else high = mid;
        }
        const reference = low < list.length ? list[low].group : previewRef;
        svg.insertBefore(group, reference);
        list.splice(low, 0, { key, group, entry });
        scene.paths.set(key, group);
        if (group.querySelector?.('[data-i18n], [data-i18n-aria-label], [data-i18n-title]'))
            localizeUI(group, { suppressObserverReplay: true });
        bindGeneographConnectorGroups(group);
    };
    // Only pinned active controls mount synchronously; non-pinned non-transferable
    // groups hydrate cooperatively under the shared frame budget.
    for (const key of pinned)
        if (required.has(key) && !transferable.has(key) && !scene.paths.has(key)) patch({ key });
    const zooming = typeof geneoCanvasRuntime !== 'undefined' && Boolean(geneoCanvasRuntime.zooming);
    const selectionOnly = Boolean(scene.selectionOnly);
    const nonTransferableVisible = selectionOnly ? [] : visible.filter(entry => !transferable.has(entry.key) && !pinned.has(entry.key));
    const visibleQueue = (persistent || zooming || selectionOnly) ? nonTransferableVisible : [...nonTransferableVisible, ...transferableEntries];
    const now = () => performance.now();
    const admission = hydrateSceneLayer({ visible: visibleQueue, overscan: (zooming || selectionOnly) ? [] : overscan,
        ready: entry => scene.paths.has(entry.key) || !scene.edgeEntries.get(entry.key)?.markup, patch,
        limit: GENEO_EDGE_PATCH_LIMIT, deadline: now() + GENEO_CARD_BUDGET_MS, now });
    const usesCanvas = typeof appPerf === 'undefined'
        ? geneoPaintConnectorCanvas(scene, camera, persistent || zooming || selectionOnly || admission.visiblePending ? runs : [])
        : appPerf.geneoMeasure('scene', () => geneoPaintConnectorCanvas(scene, camera, persistent || zooming || selectionOnly || admission.visiblePending ? runs : []));
    for (const entry of transferableEntries)
    {
        const group = scene.paths.get(entry.key);
        if (scene.edgeCanvasUnavailable && !group) patch(entry);
        else if (usesCanvas && persistent && group)
        {
            group.remove();
            scene.paths.delete(entry.key);
        }
    }
    for (const [key, group] of scene.paths)
        group.toggleAttribute('data-geneo-edge-hydrating', scene.canvasEdges.has(key));
    if (admission.pending) scene.frame.request();
}

function geneoSyncConnectorPresentation(scene)
{
    const runtime = geneoCanvasRuntime;
    const svg = scene.stage.querySelector('.geneo-connections');
    if (scene.svg !== svg || scene.connectionEntries !== runtime.sceneConnectionEntries)
    {
        scene.svg = svg;
        scene.connectionEntries = runtime.sceneConnectionEntries;
        geneoSyncSceneConnectionIndex(scene, runtime.sceneConnectionEntries);
        scene.edgeEntries = new Map((runtime.sceneConnectionEntries || []).map(entry => [entry.key, entry]));
        scene.edgeOrder = new Map([...scene.edgeEntries.keys()].map((key, index) => [key, index]));
        scene.paths = new Map([...svg?.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]') || []]
            .map(group => [geneoConnectorGroupKey(group), group]));
        scene.busKeys = new Map();
        for (const entry of scene.edgeEntries.values())
            for (const id of entry.busIds || [])
                scene.busKeys.set(id, entry.key);
    }
}

function geneoPresentSceneVisibility(scene)
{
    const runtime = geneoCanvasRuntime;
    const { stage, wrap } = scene;
    const bounds = runtime.bounds;
    if (!bounds) return;
    geneoSyncConnectorPresentation(scene);
    if (!wrap.clientWidth || !wrap.clientHeight)
    {
        // An inactive layout is neither a valid viewport nor a reason to
        // change a focused element's visibility.
        return;
    }
    const canvas = geneoScrollCamera(wrap, bounds, state.geneoZoom / 100);
    const near = sceneViewport(canvas, wrap.clientWidth, wrap.clientHeight, GENEO_SCENE_OVERSCAN);
    const visible = sceneViewport(canvas, wrap.clientWidth, wrap.clientHeight);
    const pinnedNodes = new Set();
    const nativeOnly = new Set();
    const pinnedEdges = new Set();
    const focused = document.activeElement;
    const card = focused?.closest('article[data-geneo-node]');
    const path = focused?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    if (card && stage.contains(card)) pinnedNodes.add(card.dataset.geneoNode);
    if (card && focused?.closest('.geneo-node-content')) nativeOnly.add(card.dataset.geneoNode);
    if (path && stage.contains(path))
        pinnedEdges.add(geneoConnectorGroupKey(path));
    for (const id of [scene.pointerCard, state.selectedGeneoNodeId, state.geneoInlineEditNodeId, geneoImageCropRuntime?.nodeId,
        state.geneoConnectionDraft?.nodeId, geneoPointerState?.nodeId])
        if (id) pinnedNodes.add(id);
    if (state.geneoInlineEditNodeId) nativeOnly.add(state.geneoInlineEditNodeId);
    if (geneoImageCropRuntime?.nodeId) nativeOnly.add(geneoImageCropRuntime.nodeId);
    // The gesture owner needs native controls. Other moved records remain in
    // the scene index and are painted from current geometry when visible.
    const draggedEdges = [scene.pointerEdge, state.selectedGeneoConnectionId, geneoPointerState?.connectionId,
        geneoPointerState?.kind === 'family-bus-rail' ? geneoPointerState.connectionIds?.[0] : null];
    for (const id of draggedEdges)
    {
        if (!id) continue;
        pinnedEdges.add(id);
        const busKey = scene.busKeys?.get(id);
        if (busKey) pinnedEdges.add(busKey);
    }

    scene.cardTier = geneoCardZoomTier(canvas.k, scene.cardTier ?? 'full');
    stage.setAttribute('data-geneo-card-tier', scene.cardTier);
    const visibleNodes = scene.nodes.query(visible);
    const nearNodes = scene.nodes.query(near);
    const visibleKeys = new Set(visibleNodes.map(entry => entry.key));
    // Rich content and photographs retain their existing presentation until
    // the lightweight painter can reproduce their content and media crop.
    const nativeOnlyCache = scene.nativeOnlyByNode ??= new Map();
    for (const entry of nearNodes)
    {
        let forceNative = nativeOnlyCache.get(entry.key);
        if (forceNative === undefined)
        {
            const node = entry.node;
            forceNative = false;
            if (['image', 'text', 'sticky', 'panel', 'place'].includes(node.type)) forceNative = true;
            else if (node.type === 'person')
            {
                const person = scene.personById.get(node.personId);
                if (person && geneoPersonCardEffectiveSettings(node, scene.diagram, person).fields.photo)
                {
                    const avatar = geneoPersonAvatarModel(person);
                    if (avatar.embeddedPhoto || (avatar.primaryPhotoId
                        && getPhoto(avatar.primaryPhotoId, { projectId: avatar.projectId }))) forceNative = true;
                }
            }
            nativeOnlyCache.set(entry.key, forceNative);
        }
        if (forceNative) nativeOnly.add(entry.key);
    }
    const measure = (stageName, fn) => typeof appPerf === 'undefined' ? fn() : appPerf.geneoMeasure(stageName, fn);
    const pixiPass = typeof GeneoPixiRenderer !== 'undefined' && GeneoPixiRenderer.beginScenePass(scene);
    try
    {
        measure('cards', () => geneoPresentSceneCards(scene, visibleNodes, nearNodes, pinnedNodes, canvas, nativeOnly));
        geneoSyncConnectorPresentation(scene);
        const visibleEdges = scene.edges.query(visible);
        measure('connectors', () => geneoPresentSceneConnectorGroups(scene, visibleEdges, scene.edges.query(near), pinnedEdges, canvas));
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
        if (trace)
        {
            appPerf.count(trace, 'sceneAdmittedCards', scene.cards.size);
            appPerf.count(trace, 'sceneCanvasCards', scene.canvasCards.size);
            appPerf.count(trace, 'sceneAdmittedConnectorGroups', scene.paths?.size || 0);
            appPerf.count(trace, 'sceneVisibleConnectorGroups', visibleEdges.length);
            appPerf.count(trace, 'sceneCanvasConnectorStrokes', scene.canvasEdges?.size || 0);
            appPerf.count(trace, 'sceneCanvasConnectorStrokeWrites', scene.edgeStrokeWrites || 0);
        }
    }
    finally
    {
        if (pixiPass) GeneoPixiRenderer.endScenePass(scene, canvas);
        scene.selectionOnly = false;
    }
}

