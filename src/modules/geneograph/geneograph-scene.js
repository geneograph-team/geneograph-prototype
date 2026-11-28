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
        if (!entry.stroke || pinned.has(entry.key) || selected.has(entry.key)
            || entry.busIds?.every(id => selected.has(id)))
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

function geneoConnectorCanvasPlan(scene, camera, visible, pinned, selected)
{
    scene.denseEdges = geneoUseDenseEdgeCanvas(visible.length, scene.denseEdges);
    scene.edgeZoomMode = geneoEdgeZoomMode(camera.k, scene.edgeZoomMode ?? 'svg');
    const runs = typeof Path2D === 'function' && scene.svg
        ? geneoConnectorStrokeRuns(visible.map(entry => scene.edgeEntries.get(entry.key))
            .sort((a, b) => geneoCompareConnectorEntries(scene, a, b, selected)), pinned, selected) : [];
    return { runs, persistent: scene.denseEdges || scene.edgeZoomMode === 'canvas' };
}

function geneoPaintConnectorCanvas(scene, camera, runs)
{
    const selected = geneoSelectedConnectionIdSet();
    const { clientWidth, clientHeight } = scene.wrap;
    const { left, top } = geneoCanvasRuntime.bounds;
    const viewport = [camera.x, camera.y, camera.k, clientWidth, clientHeight, left, top,
        Math.min(2, globalThis.devicePixelRatio || 1)].join('|');
    scene.edgeCanvasSlots ??= [];
    scene.edgeStrokeWrites = 0;
    let context = null;
    let complete = runs.length > 0;
    for (const [index, run] of runs.entries())
    {
        let slot = scene.edgeCanvasSlots[index];
        if (!slot)
        {
            const canvas = document.createElement('canvas');
            canvas.className = 'geneo-edge-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            slot = { canvas, layer: null };
            scene.edgeCanvasSlots[index] = slot;
            for (const type of ['contextlost', 'contextrestored'])
                canvas.addEventListener?.(type, () =>
                {
                    slot.view = null;
                    scene.frame?.request();
                });
        }
        const { canvas } = slot;
        const strokes = run.entries.map(entry => entry.stroke);
        const view = viewport + '|' + run.bottom;
        const reusable = slot.view === view
            && slot.strokes.length === strokes.length
            && strokes.every((stroke, position) => stroke === slot.strokes[position]);
        context = reusable ? canvas.getContext('2d') : geneoPrepareViewportCanvas(canvas, scene, camera);
        if (!context?.isPointInStroke || context.isContextLost?.())
        {
            slot.view = null;
            complete = false;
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
            for (const stroke of strokes)
            {
                context.strokeStyle = stroke.color;
                context.lineWidth = stroke.width;
                context.setLineDash(stroke.dash ? stroke.dash.split(' ').map(Number) : []);
                context.stroke(stroke.canvasPath ??= new Path2D(stroke.path));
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

function geneoDrawFallbackCard(context, node, zoom, tier)
{
    const paint = geneoResolveVisibleNodeAppearance(node);
    const { x, y, width, height } = node;
    context.fillStyle = geneoPaintCssColor(paint.fill);
    context.strokeStyle = geneoPaintCssColor(paint.stroke);
    context.lineWidth = Math.max(.5 / zoom, paint.strokeWidth || 1);
    context.setLineDash(paint.strokePattern === 'dashed' ? [8, 7] : []);
    context.beginPath();
    if (node.type === 'drawing')
    {
        const [first, ...rest] = geneoDrawingWorldPoints(node);
        if (!first) return;
        context.moveTo(first.x, first.y);
        for (const point of rest) context.lineTo(point.x, point.y);
        context.stroke();
        return;
    }
    const radius = Math.max(0, Math.min(width / 2, height / 2, geneoNodeCornerRadius(node) || 0));
    context.roundRect(x, y, width, height, radius);
    context.fill();
    if (paint.stroke?.enabled) context.stroke();
    if (width * zoom < 42 || height * zoom < 20 || node.type === 'shape') return;
    context.save();
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillStyle = geneoPaintCssColor(paint.text);
    context.font = `650 ${tier === 'full' ? 13 : 16}px system-ui`;
    context.textBaseline = 'top';
    context.fillText(geneoNodeTitle(node).split('\n')[0], x + 8, y + 6, Math.max(1, width - 16));
    context.restore();
}

function geneoObjectCanvasRuns(scene, visible, pinned)
{
    const entries = visible.map(entry => ({ ...entry, z: geneoObjectPaintOrder(entry.node) }));
    for (const key of pinned)
    {
        if (entries.some(entry => entry.key === key)) continue;
        const node = scene.nodeById.get(key);
        if (node) entries.push({ key, node, z: geneoObjectPaintOrder(node) });
    }
    entries.sort((a, b) => a.z - b.z || scene.cardOrder.get(a.key) - scene.cardOrder.get(b.key));
    const runs = [];
    let run = null;
    for (const entry of entries)
    {
        if (pinned.has(entry.key))
        {
            if (run) run.before = scene.cards.get(entry.key) || null;
            run = null;
            continue;
        }
        if (!run || (run.z < 15) !== (entry.z < 15))
        {
            run = { z: entry.z, entries: [], before: null };
            runs.push(run);
        }
        run.entries.push(entry);
    }
    return runs;
}

function geneoPresentObjectCanvases(scene, camera, visible, pinned, useCanvas)
{
    scene.objectCanvases ??= [];
    const runs = useCanvas ? geneoObjectCanvasRuns(scene, visible, pinned) : [];
    // Each run has a viewport-sized backing store. Many interleaved pins
    // are cheaper to preserve via immediate DOM than one Canvas per run.
    let ready = runs.length > 0 && runs.length <= 4;
    for (const [index, run] of (ready ? runs : []).entries())
    {
        let canvas = scene.objectCanvases[index];
        if (!canvas)
        {
            canvas = document.createElement('canvas');
            canvas.className = 'geneo-object-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            scene.objectCanvases.push(canvas);
            for (const type of ['contextlost', 'contextrestored'])
                canvas.addEventListener?.(type, () =>
                {
                    if (geneoCanvasRuntime.sceneVisibility === scene) scene.frame.request();
                });
        }
        const context = geneoPrepareViewportCanvas(canvas, scene, camera);
        if (!context || typeof context.roundRect !== 'function')
        {
            ready = false;
            break;
        }
        canvas.style.zIndex = run.z;
        scene.stage.insertBefore(canvas, run.before);
        for (const { node } of run.entries) geneoDrawFallbackCard(context, node, camera.k, scene.cardTier);
    }
    for (const [index, canvas] of scene.objectCanvases.entries())
        canvas.hidden = !ready || index >= runs.length;
    for (const [key, card] of scene.cards)
        card.toggleAttribute('data-geneo-canvas-card', ready && !pinned.has(key));
    scene.canvasCards = ready ? new Set(runs.flatMap(run => run.entries.map(entry => entry.key))) : new Set();
    return ready;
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
        if (before.color === after.color && before.width === after.width && before.dash === after.dash)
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
    const scene = { stage, diagram, wrap, svg: null,
        nodes: createSceneVisibility(diagram.nodes.map(geneoSceneNodeEntry)),
        nodeById: new Map(diagram.nodes.map(node => [node.id, node])),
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
    geneoCanvasRuntime.sceneVisibility = null;
    scene.frame.cancel();
    scene.observer?.disconnect();
    for (const { canvas, layer } of scene.edgeCanvasSlots || [])
    {
        canvas.remove();
        layer?.remove();
    }
    for (const canvas of scene.objectCanvases || []) canvas.remove();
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
    if (scene?.canvasEdges?.size) scene.frame.flush();
    else scene?.frame.request();
}

function geneoSceneNodeCandidates(rect)
{
    const scene = geneoSceneCurrent();
    return scene ? scene.nodes.query(rect).map(entry => entry.node) : selectedGeneographDiagram().nodes;
}

function geneoUpdateSceneGeometry(nodes = [])
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    for (const node of nodes) scene.nodes.set(geneoSceneNodeEntry(node));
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

function geneoPresentSceneCards(scene, visible, near, pinned, camera)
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
    const overscan = (overview ? [] : near).filter(entry => !required.has(entry.key) && geneoNodeEffectiveVisible(entry.node))
        .sort((first, second) => Number(scene.cards.has(second.key)) - Number(scene.cards.has(first.key)))
        .slice(0, Math.max(0, GENEO_CARD_OVERSCAN_LIMIT - required.size));
    const wanted = new Set([...required.keys(), ...overscan.map(entry => entry.key)]);
    for (const [key, card] of scene.cards)
    {
        if (wanted.has(key)) continue;
        card.remove();
        scene.cards.delete(key);
    }
    const mounted = [];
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
        localizeUI(card, { suppressObserverReplay: true });
        bindGeneographCanvasObjects(card);
        mounted.push({ node, card });
    };
    for (const entry of required.values())
        if (pinned.has(entry.key) && !scene.cards.has(entry.key)) patch(entry);
    const visibleDemand = [...required.values()].filter(entry => !pinned.has(entry.key));
    const now = () => performance.now();
    const deadline = now() + GENEO_CARD_BUDGET_MS;
    const admission = hydrateSceneLayer({ visible: overview ? [] : visibleDemand, overscan,
        ready: entry => scene.cards.has(entry.key), patch,
        limit: GENEO_CARD_PATCH_LIMIT, deadline, now });
    const finishMounts = () =>
    {
        if (!mounted.length) return;
        const nodes = mounted.map(entry => entry.node);
        syncGeneographAutoPersonCardHeights(nodes);
        syncGeneographPersonCardTextFit(scene.stage, state.geneoZoom / 100, mounted.map(entry => entry.card));
        syncGeneographAutoPlaceSizes(nodes);
        mounted.length = 0;
    };
    finishMounts();
    const usesCanvas = geneoPresentObjectCanvases(scene, camera, visibleDemand, pinned, overview || admission.visiblePending > 0);
    if (overview && usesCanvas)
    {
        for (const [key, card] of scene.cards)
        {
            if (pinned.has(key)) continue;
            card.remove();
            scene.cards.delete(key);
        }
    }
    if ((overview || admission.visiblePending) && !usesCanvas)
    {
        // If Canvas is unavailable, complete visible DOM before paint.
        for (const entry of visibleDemand)
            if (!scene.cards.has(entry.key)) patch(entry);
        finishMounts();
    }
    for (const [key, card] of scene.cards)
        card.toggleAttribute('data-geneo-pinned-card', pinned.has(key));
    if (admission.pending) scene.frame.request();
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
        let reference = svg.querySelector('[data-geneo-connection-preview], [data-geneo-pencil-preview]');
        for (const [otherKey, otherGroup] of scene.paths)
        {
            const other = scene.edgeEntries.get(otherKey);
            if (!other || compare(other, entry) <= 0) continue;
            const next = reference && scene.edgeEntries.get(geneoConnectorGroupKey(reference));
            if (!next || compare(other, next) < 0) reference = otherGroup;
        }
        svg.insertBefore(group, reference);
        scene.paths.set(key, group);
        localizeUI(group, { suppressObserverReplay: true });
        bindGeneographConnectorGroups(group);
    };
    // Non-transferable groups retain SVG paint and native hit controls.
    for (const key of required)
        if (!transferable.has(key) && !scene.paths.has(key)) patch({ key });
    const now = () => performance.now();
    const admission = hydrateSceneLayer({ visible: persistent ? [] : transferableEntries, overscan,
        ready: entry => scene.paths.has(entry.key) || !scene.edgeEntries.get(entry.key)?.markup, patch,
        limit: GENEO_EDGE_PATCH_LIMIT, deadline: now() + GENEO_CARD_BUDGET_MS, now });
    const usesCanvas = geneoPaintConnectorCanvas(scene, camera, persistent || admission.visiblePending ? runs : []);
    for (const entry of transferableEntries)
    {
        const group = scene.paths.get(entry.key);
        if (!usesCanvas && !group) patch(entry);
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
    const pinnedEdges = new Set();
    const focused = document.activeElement;
    const card = focused?.closest('article[data-geneo-node]');
    const path = focused?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    if (card && stage.contains(card)) pinnedNodes.add(card.dataset.geneoNode);
    if (path && stage.contains(path))
        pinnedEdges.add(geneoConnectorGroupKey(path));
    for (const id of [scene.pointerCard, state.selectedGeneoNodeId, state.geneoInlineEditNodeId, geneoImageCropRuntime?.nodeId,
        state.geneoConnectionDraft?.nodeId, geneoPointerState?.nodeId])
        if (id) pinnedNodes.add(id);
    for (const node of geneoPointerState?.nodes || []) pinnedNodes.add(node.id);
    const draggedEdges = [scene.pointerEdge, state.selectedGeneoConnectionId, geneoPointerState?.connectionId, ...(geneoPointerState?.connectionIds || []),
        ...(geneoPointerState?.connections || []).map(entry => entry.id)];
    for (const id of draggedEdges)
    {
        if (!id) continue;
        pinnedEdges.add(id);
        const busKey = scene.busKeys?.get(id);
        if (busKey) pinnedEdges.add(busKey);
    }

    scene.cardTier = geneoCardZoomTier(canvas.k, scene.cardTier ?? 'full');
    stage.setAttribute('data-geneo-card-tier', scene.cardTier);
    geneoPresentSceneCards(scene, scene.nodes.query(visible), scene.nodes.query(near), pinnedNodes, canvas);
    geneoSyncConnectorPresentation(scene);
    const visibleEdges = scene.edges.query(visible);
    geneoPresentSceneConnectorGroups(scene, visibleEdges, scene.edges.query(near), pinnedEdges, canvas);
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

