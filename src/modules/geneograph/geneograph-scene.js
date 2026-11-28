// Stage 2 keeps editable DOM alive while culling offscreen paint. Scene keys
// refer to model records; camera projection never depends on mounted geometry.
const GENEO_SCENE_OVERSCAN = 240;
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

function geneoDenseEdgeStrokePrefix(groups, visible, strokes, pinned)
{
    const prefix = [];
    for (const group of groups)
    {
        const key = geneoConnectorGroupKey(group);
        if (!visible.has(key)) continue;
        const stroke = strokes.get(key);
        // Canvas is below SVG in the same stacking plane. Only transfer the
        // bottom run so styled, focused and editing paths keep their order.
        if (!stroke || pinned.has(key) || group.classList.contains('selected')) break;
        prefix.push({ group, stroke });
    }
    return prefix;
}

function geneoPresentDenseEdges(scene, camera, visible, pinned)
{
    scene.denseEdges = geneoUseDenseEdgeCanvas(visible.size, scene.denseEdges);
    scene.edgeZoomMode = geneoEdgeZoomMode(camera.k, scene.edgeZoomMode ?? 'svg');
    const prefix = (scene.denseEdges || scene.edgeZoomMode === 'canvas') && typeof Path2D === 'function' && scene.svg
        ? geneoDenseEdgeStrokePrefix(scene.svg.children, visible, scene.strokes, pinned) : [];
    let canvas = scene.edgeCanvas;
    if (prefix.length && !canvas)
    {
        canvas = document.createElement('canvas');
        canvas.className = 'geneo-edge-canvas';
        canvas.hidden = true;
        canvas.setAttribute('aria-hidden', 'true');
        scene.stage.insertBefore(canvas, scene.svg);
        scene.edgeCanvas = canvas;
    }
    const context = prefix.length ? canvas.getContext('2d') : null;
    if (context)
    {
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
        context.lineCap = context.lineJoin = 'round';
        for (const { stroke } of prefix)
        {
            context.strokeStyle = stroke.color;
            context.lineWidth = stroke.width;
            context.setLineDash(stroke.dash ? stroke.dash.split(' ').map(Number) : []);
            context.stroke(stroke.canvasPath ??= new Path2D(stroke.path));
        }
    }
    // Publish readiness in the same callback that updates the backing pixels.
    const next = new Set(context ? prefix.map(({ group }) => group) : []);
    for (const group of scene.canvasEdgeGroups || [])
        if (!next.has(group)) group.removeAttribute('data-geneo-canvas-stroke');
    for (const group of next)
        if (!scene.canvasEdgeGroups?.has(group)) group.setAttribute('data-geneo-canvas-stroke', '');
    scene.canvasEdgeGroups = next;
    if (canvas) canvas.hidden = !context;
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
                    replacement.toggleAttribute('data-geneo-culled', group.hasAttribute('data-geneo-culled'));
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
    const scene = { stage, diagram, wrap, svg: null,
        nodes: createSceneVisibility(diagram.nodes.map(geneoSceneNodeEntry)),
        edges: createSceneVisibility(), edgeBounds: new Map(),
        cards: new Map([...stage.querySelectorAll('article[data-geneo-node]')].map(card => [card.dataset.geneoNode, card])),
        shownNodes: null, shownEdges: null };
    runtime.sceneVisibility = scene;
    scene.frame = createSceneFrame(() =>
    {
        if (geneoCanvasRuntime === runtime && runtime.sceneVisibility === scene && stage.isConnected)
            geneoPresentSceneVisibility(scene);
    });
    scene.request = () => scene.frame.request();
    wrap.addEventListener('scroll', scene.request, { passive: true });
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
    scene.edgeCanvas?.remove();
    for (const group of scene.canvasEdgeGroups || []) group.removeAttribute('data-geneo-canvas-stroke');
    scene.wrap.removeEventListener('scroll', scene.request);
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
    if (scene?.canvasEdgeGroups?.size) scene.frame.flush();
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

function geneoPresentSceneVisibility(scene)
{
    const runtime = geneoCanvasRuntime;
    const { stage, wrap } = scene;
    const bounds = runtime.bounds;
    if (!bounds) return;
    const svg = stage.querySelector('.geneo-connections');
    if (scene.svg !== svg || scene.connectionEntries !== runtime.sceneConnectionEntries)
    {
        scene.svg = svg;
        scene.connectionEntries = runtime.sceneConnectionEntries;
        geneoSyncSceneConnectionIndex(scene, runtime.sceneConnectionEntries);
        scene.strokes = new Map((runtime.sceneConnectionEntries || []).filter(entry => entry.stroke)
            .map(entry => [entry.key, entry.stroke]));
        scene.paths = new Map([...svg?.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]') || []]
            .map(group => [geneoConnectorGroupKey(group), group]));
        scene.busKeys = new Map();
        for (const [key, group] of scene.paths)
            for (const id of group.dataset.geneoFamilyBusGroup?.split(',') || [])
                scene.busKeys.set(id, key);
        scene.shownEdges = null;
    }
    if (!wrap.clientWidth || !wrap.clientHeight)
    {
        // An inactive layout is neither a valid viewport nor a reason to
        // change a focused element's visibility.
        return;
    }
    const canvas = geneoScrollCamera(wrap, bounds, state.geneoZoom / 100);
    const near = sceneViewport(canvas, wrap.clientWidth, wrap.clientHeight, GENEO_SCENE_OVERSCAN);
    const nodes = new Set(scene.nodes.query(near).map(entry => entry.key));
    const edges = new Set(scene.edges.query(near).map(entry => entry.key));
    const pinnedEdges = new Set();
    const focused = document.activeElement;
    const card = focused?.closest('article[data-geneo-node]');
    const path = focused?.closest('[data-geneo-connection-group], [data-geneo-family-bus-group]');
    if (card && stage.contains(card)) nodes.add(card.dataset.geneoNode);
    if (path && stage.contains(path))
        pinnedEdges.add(geneoConnectorGroupKey(path));
    for (const id of [state.geneoInlineEditNodeId, geneoImageCropRuntime?.nodeId,
        state.geneoConnectionDraft?.nodeId, geneoPointerState?.nodeId])
        if (id) nodes.add(id);
    for (const node of geneoPointerState?.nodes || []) nodes.add(node.id);
    const draggedEdges = [geneoPointerState?.connectionId, ...(geneoPointerState?.connectionIds || []),
        ...(geneoPointerState?.connections || []).map(entry => entry.id)];
    for (const id of draggedEdges)
    {
        if (!id) continue;
        pinnedEdges.add(id);
        const busKey = scene.busKeys?.get(id);
        if (busKey) pinnedEdges.add(busKey);
    }
    for (const id of pinnedEdges) edges.add(id);

    scene.shownNodes = geneoApplySceneCulling(scene.cards, nodes, scene.shownNodes);
    scene.shownEdges = geneoApplySceneCulling(scene.paths, edges, scene.shownEdges);
    const visibleEdges = scene.edges.query(sceneViewport(canvas, wrap.clientWidth, wrap.clientHeight));
    geneoPresentDenseEdges(scene, canvas, new Set(visibleEdges.map(entry => entry.key)), pinnedEdges);
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace)
    {
        appPerf.count(trace, 'sceneAdmittedCards', [...nodes].filter(key => scene.cards.has(key)).length);
        appPerf.count(trace, 'sceneAdmittedConnectorGroups', [...edges].filter(key => scene.paths?.has(key)).length);
        appPerf.count(trace, 'sceneCanvasConnectorStrokes', scene.canvasEdgeGroups.size);
    }
}

function geneoApplySceneCulling(elements, next, previous)
{
    if (!previous)
    {
        for (const [key, element] of elements || [])
            element.toggleAttribute('data-geneo-culled', !next.has(key));
    }
    else
    {
        for (const key of previous)
            if (!next.has(key)) elements.get(key)?.setAttribute('data-geneo-culled', '');
        for (const key of next)
            if (!previous.has(key)) elements.get(key)?.removeAttribute('data-geneo-culled');
    }
    return next;
}
