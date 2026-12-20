// Geneograph viewport: canvas bounds, zoom, camera, edge expansion and centering.

// Below this zoom every object's sockets hide together, except with the Connect tool (#957).
const GENEO_SOCKET_MIN_ZOOM = .25;

// Sockets scale with the canvas but keep at least 10px on screen (14px at 70%), so they stay
// visible and alike on every object when zoomed out.
function geneoSocketScale(zoom)
{
    return Math.max(1, .7 / Math.max(.03, zoom));
}

function geneoApplySocketZoom(stage, zoom)
{
    const scale = String(Number(geneoSocketScale(zoom).toFixed(3)));
    if (stage.style.getPropertyValue('--geneo-socket-scale') !== scale) stage.style.setProperty('--geneo-socket-scale', scale);
    stage.classList.toggle('sockets-zoomed-out', zoom < GENEO_SOCKET_MIN_ZOOM - 1e-6);
}

function geneoContentBounds(diagram = selectedGeneographDiagram())
{
    const extents = [];
    (diagram?.nodes || []).forEach(node =>
    {
        extents.push({ x: node.x, y: node.y });
        extents.push({ x: node.x + node.width, y: node.y + node.height });
    });
    (diagram?.connections || []).forEach(connection =>
    {
        (connection.route?.waypoints || []).forEach(point => extents.push(point));
    });
    geneoWithDiagramIndex(() => (diagram?.families || []).forEach(family =>
    {
        if (family.partnerIds.length === 2) extents.push(geneoFamilyJunction(family.id));
    }));
    if (!extents.length) return { left: -300, top: -220, right: 300, bottom: 220, width: 600, height: 440 };
    const xs = extents.map(point => point.x);
    const ys = extents.map(point => point.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const right = Math.max(...xs);
    const bottom = Math.max(...ys);
    return { left, top, right, bottom, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

function geneoDerivedCanvasBounds(diagram = selectedGeneographDiagram())
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoCanvasRuntime.boardId !== boardId)
    {
        cancelGeneographZoomFrame();
        geneoCanvasRuntime = createGeneoCanvasRuntime(boardId);
    }
    const zoom = Math.max(.03, Math.min(1.8, state.geneoZoom / 100));
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const viewportWidth = Math.max(900, (wrap?.clientWidth || main.clientWidth || 1200) / zoom);
    const viewportHeight = Math.max(640, (wrap?.clientHeight || main.clientHeight || 760) / zoom);
    const content = geneoContentBounds(diagram);
    let left = Math.floor((content.left - GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let top = Math.floor((content.top - GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let right = Math.ceil((content.right + GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let bottom = Math.ceil((content.bottom + GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    const previous = geneoCanvasRuntime.bounds;
    if (previous)
    {
        left = Math.min(left, previous.left);
        top = Math.min(top, previous.top);
        right = Math.max(right, previous.right);
        bottom = Math.max(bottom, previous.bottom);
    }
    const minimumWidth = viewportWidth + GENEO_CANVAS_MARGIN * 2;
    const minimumHeight = viewportHeight + GENEO_CANVAS_MARGIN * 2;
    if (right - left < minimumWidth)
    {
        const extra = (minimumWidth - (right - left)) / 2;
        left -= extra;
        right += extra;
    }
    if (bottom - top < minimumHeight)
    {
        const extra = (minimumHeight - (bottom - top)) / 2;
        top -= extra;
        bottom += extra;
    }
    left = Math.max(-GENEO_WORLD_LIMIT, left);
    top = Math.max(-GENEO_WORLD_LIMIT, top);
    right = Math.min(GENEO_WORLD_LIMIT, right);
    bottom = Math.min(GENEO_WORLD_LIMIT, bottom);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function geneoCurrentViewportCenter()
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return null;
    const zoom = state.geneoZoom / 100;
    return sceneWorldPoint(geneoScrollCamera(wrap, bounds, zoom), { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 });
}

function geneoDisplayZoom()
{
    return Math.round(state.geneoZoom);
}

function geneoGridStep()
{
    return state.geneoZoom <= 15 ? 5 : state.geneoZoom <= 20 ? 2 : 1;
}

function geneoGridOrigin(bound, zoom, step)
{
    const worldStep = GENEO_GRID_SIZE * step;
    return (((-bound % worldStep) + worldStep) % worldStep) * zoom;
}

function geneoNextZoom(direction)
{
    const zoom = state.geneoZoom;
    const next = Math.round(zoom * (direction > 0 ? 1.15 : 1 / 1.15));
    return next === zoom ? zoom + direction : next;
}

function geneoSavedViewport(boardId = selectedGeneographBoard()?.id)
{
    const saved = boardId ? state.geneoBoardViewports?.[boardId] : null;
    if (!saved || !Number.isFinite(saved.center?.x) || !Number.isFinite(saved.center?.y) || !Number.isFinite(saved.zoom)) return null;
    return saved;
}

function captureGeneographViewport(boardId = selectedGeneographBoard()?.id, snapshot = null)
{
    if (!boardId) return null;
    const center = (snapshot?.center && Number.isFinite(snapshot.center.x) && Number.isFinite(snapshot.center.y))
        ? snapshot.center
        : (geneoCurrentViewportCenter() || geneoSavedViewport(boardId)?.center);
    if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return null;
    const saved = {
        center: { x: center.x, y: center.y },
        zoom: Math.max(3, Math.min(180, Math.round(state.geneoZoom)))
    };
    state.geneoBoardViewports[boardId] = saved;
    return saved;
}

function clearGeneographViewport(boardId)
{
    if (boardId && state.geneoBoardViewports) delete state.geneoBoardViewports[boardId];
}

function restoreGeneographViewportCenter(point)
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds || !point) return false;
    const zoom = state.geneoZoom / 100;
    wrap.scrollLeft = (point.x - bounds.left) * zoom - wrap.clientWidth / 2;
    wrap.scrollTop = (point.y - bounds.top) * zoom - wrap.clientHeight / 2;
    return true;
}

function cancelGeneographViewportRestore({ releaseSuppression = false } = {})
{
    if (geneoCanvasRuntime.viewportReleaseFrame)
    {
        cancelAnimationFrame(geneoCanvasRuntime.viewportReleaseFrame);
    }
    geneoCanvasRuntime.viewportReleaseFrame = null;
    geneoCanvasRuntime.viewportRestoreToken += 1;
    if (releaseSuppression) geneoCanvasRuntime.suppressEdgeExpansion = false;
}

function cancelGeneographEdgeExpansion({ pending = false } = {})
{
    if (geneoCanvasRuntime.edgeExpansionFrame)
    {
        cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
    }
    geneoCanvasRuntime.edgeExpansionFrame = null;
    if (pending) geneoCanvasRuntime.pendingEdgeExpansion = true;
}

function scheduleGeneographViewportRestore(point, afterRestore = null)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore);
    return appPerf.geneoMeasure('viewport', () => scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore));
}

function scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore = null)
{
    const boardId = selectedGeneographBoard()?.id || '';
    cancelGeneographViewportRestore();
    const token = geneoCanvasRuntime.viewportRestoreToken;
    geneoCanvasRuntime.suppressEdgeExpansion = true;

    if (
        selectedGeneographBoard()?.id !== boardId
    )
    {
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        return;
    }

    if (point && !restoreGeneographViewportCenter(point))
    {
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        return;
    }

    afterRestore?.();
    captureGeneographViewport(boardId);

    /*
       * Restoration must complete before another pointer gesture can begin.
       * A frame is used only to release edge-expansion suppression after the
       * browser has painted the already-restored viewport.
       */
    geneoCanvasRuntime.viewportReleaseFrame = requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.viewportReleaseFrame = null;
        if (
            token !== geneoCanvasRuntime.viewportRestoreToken
          || selectedGeneographBoard()?.id !== boardId
        )
        {
            return;
        }
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        if (geneoCanvasRuntime.pendingEdgeExpansion && !geneoPointerState)
        {
            geneoCanvasRuntime.pendingEdgeExpansion = false;
            expandGeneographCanvasNearEdge();
        }
        else if (!geneoPointerState && typeof shrinkGeneographCanvasBounds === 'function')
        {
            shrinkGeneographCanvasBounds();
        }
    });
}

function geneoScrollCamera(wrap, bounds, zoom)
{
    const active = geneoCanvasRuntime.activeZoomCamera;
    if (active?.wrap === wrap)
        return { x: active.x + active.scrollLeft - wrap.scrollLeft,
            y: active.y + active.scrollTop - wrap.scrollTop, k: active.k };
    return { x: -wrap.scrollLeft - bounds.left * zoom, y: -wrap.scrollTop - bounds.top * zoom, k: zoom };
}

function geneoRebasePanAfterZoom(pan, wrap, left, top)
{
    if (pan?.kind !== 'pan' || pan.wrap !== wrap) return;
    pan.clientX = pan.lastClientX ?? pan.clientX;
    pan.clientY = pan.lastClientY ?? pan.clientY;
    pan.left = left;
    pan.top = top;
}

function geneoViewportAnchorAtClient(clientX, clientY)
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return null;
    const rect = wrap.getBoundingClientRect();
    const anchorScreen = { x: clientX - rect.left, y: clientY - rect.top };
    const zoom = state.geneoZoom / 100;
    return {
        anchor: sceneWorldPoint(geneoScrollCamera(wrap, bounds, zoom), anchorScreen),
        anchorScreen,
        viewportSize: { width: wrap.clientWidth, height: wrap.clientHeight }
    };
}

function geneoViewportPointAtClient(clientX, clientY)
{
    return geneoViewportAnchorAtClient(clientX, clientY)?.anchor || null;
}

function geneoComputeEdgeExpansion(bounds, viewport, zoom, options = {})
{
    if (!bounds || !viewport) return null;
    const scale = Math.max(.03, Number(zoom) || .03);
    const clientWidth = Math.max(1, Number(viewport.clientWidth) || 0);
    const clientHeight = Math.max(1, Number(viewport.clientHeight) || 0);
    const scrollLeft = Number(viewport.scrollLeft) || 0;
    const scrollTop = Number(viewport.scrollTop) || 0;
    const targetScrollLeft = Number.isFinite(options.targetScrollLeft) ? options.targetScrollLeft : scrollLeft;
    const targetScrollTop = Number.isFinite(options.targetScrollTop) ? options.targetScrollTop : scrollTop;
    const worldLimit = Number.isFinite(options.worldLimit)
        ? options.worldLimit
        : (typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000);
    const minExpansion = Number.isFinite(options.minExpansion)
        ? options.minExpansion
        : (typeof GENEO_CANVAS_EXPANSION === 'number' ? GENEO_CANVAS_EXPANSION : 1200);
    const edgeThreshold = Number.isFinite(options.edgeThreshold)
        ? options.edgeThreshold
        : (typeof GENEO_CANVAS_EDGE_THRESHOLD === 'number' ? GENEO_CANVAS_EDGE_THRESHOLD : 160);
    const stepMultiple = Number.isFinite(options.stepMultiple) && options.stepMultiple > 0
        ? options.stepMultiple
        : (typeof GENEO_CANVAS_EXPANSION_STEP_MULTIPLE === 'number' ? GENEO_CANVAS_EXPANSION_STEP_MULTIPLE : 100);
    const ceilStep = value => Math.ceil(Math.max(0, value) / stepMultiple) * stepMultiple;

    const threshold = Math.max(edgeThreshold, Math.min(320, Math.round(Math.min(clientWidth, clientHeight) * 0.25)));
    const baseStepX = ceilStep(Math.max(minExpansion, Math.ceil((clientWidth * 0.75 + threshold) / scale)));
    const baseStepY = ceilStep(Math.max(minExpansion, Math.ceil((clientHeight * 0.75 + threshold) / scale)));
    const boardW = bounds.width * scale;
    const boardH = bounds.height * scale;

    const next = { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
    if (targetScrollLeft < threshold && next.left > -worldLimit)
    {
        const deficitWorld = targetScrollLeft < 0 ? Math.ceil((-targetScrollLeft + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepX, deficitWorld));
        next.left = Math.max(-worldLimit, next.left - grow);
    }
    if (targetScrollTop < threshold && next.top > -worldLimit)
    {
        const deficitWorld = targetScrollTop < 0 ? Math.ceil((-targetScrollTop + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepY, deficitWorld));
        next.top = Math.max(-worldLimit, next.top - grow);
    }
    if (targetScrollLeft + clientWidth > boardW - threshold && next.right < worldLimit)
    {
        const overflow = targetScrollLeft + clientWidth - boardW;
        const deficitWorld = overflow > 0 ? Math.ceil((overflow + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepX, deficitWorld));
        next.right = Math.min(worldLimit, next.right + grow);
    }
    if (targetScrollTop + clientHeight > boardH - threshold && next.bottom < worldLimit)
    {
        const overflow = targetScrollTop + clientHeight - boardH;
        const deficitWorld = overflow > 0 ? Math.ceil((overflow + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepY, deficitWorld));
        next.bottom = Math.min(worldLimit, next.bottom + grow);
    }
    if (next.left === bounds.left && next.top === bounds.top && next.right === bounds.right && next.bottom === bounds.bottom)
        return null;
    next.width = next.right - next.left;
    next.height = next.bottom - next.top;
    const deltaLeftWorld = bounds.left - next.left;
    const deltaTopWorld = bounds.top - next.top;
    return {
        next,
        deltaLeftWorld,
        deltaTopWorld,
        deltaScrollX: deltaLeftWorld * scale,
        deltaScrollY: deltaTopWorld * scale
    };
}

function geneoComputeBoundsShrink(bounds, contentBounds, viewport, zoom, options = {})
{
    if (!bounds || !contentBounds || !viewport) return null;
    const scale = Math.max(.03, Number(zoom) || .03);
    const clientWidth = Math.max(1, Number(viewport.clientWidth) || 0);
    const clientHeight = Math.max(1, Number(viewport.clientHeight) || 0);
    const scrollLeft = Number(viewport.scrollLeft) || 0;
    const scrollTop = Number(viewport.scrollTop) || 0;
    const margin = Number.isFinite(options.margin)
        ? options.margin
        : (typeof GENEO_CANVAS_MARGIN === 'number' ? GENEO_CANVAS_MARGIN : 900);
    const edgeThreshold = Number.isFinite(options.edgeThreshold)
        ? options.edgeThreshold
        : (typeof GENEO_CANVAS_EDGE_THRESHOLD === 'number' ? GENEO_CANVAS_EDGE_THRESHOLD : 160);
    const stepMultiple = Number.isFinite(options.stepMultiple) && options.stepMultiple > 0
        ? options.stepMultiple
        : (typeof GENEO_CANVAS_EXPANSION_STEP_MULTIPLE === 'number' ? GENEO_CANVAS_EXPANSION_STEP_MULTIPLE : 100);
    const ceilStep = value => Math.ceil(Math.max(0, value) / stepMultiple) * stepMultiple;

    const threshold = Math.max(edgeThreshold, Math.min(320, Math.round(Math.min(clientWidth, clientHeight) * 0.25)));
    const keepPadX = ceilStep(Math.max(margin, (threshold * 2) / scale));
    const keepPadY = ceilStep(Math.max(margin, (threshold * 2) / scale));
    const minShrinkX = Math.max(stepMultiple, ceilStep(threshold / scale));
    const minShrinkY = Math.max(stepMultiple, ceilStep(threshold / scale));

    const viewLeft = bounds.left + scrollLeft / scale;
    const viewTop = bounds.top + scrollTop / scale;
    const viewRight = viewLeft + clientWidth / scale;
    const viewBottom = viewTop + clientHeight / scale;

    const needLeft = Math.min(contentBounds.left - margin, viewLeft - keepPadX);
    const needTop = Math.min(contentBounds.top - margin, viewTop - keepPadY);
    const needRight = Math.max(contentBounds.right + margin, viewRight + keepPadX);
    const needBottom = Math.max(contentBounds.bottom + margin, viewBottom + keepPadY);

    let shrinkLeft = Math.floor(Math.max(0, needLeft - bounds.left) / stepMultiple) * stepMultiple;
    let shrinkTop = Math.floor(Math.max(0, needTop - bounds.top) / stepMultiple) * stepMultiple;
    let shrinkRight = Math.floor(Math.max(0, bounds.right - needRight) / stepMultiple) * stepMultiple;
    let shrinkBottom = Math.floor(Math.max(0, bounds.bottom - needBottom) / stepMultiple) * stepMultiple;

    if (shrinkLeft < minShrinkX) shrinkLeft = 0;
    if (shrinkTop < minShrinkY) shrinkTop = 0;
    if (shrinkRight < minShrinkX) shrinkRight = 0;
    if (shrinkBottom < minShrinkY) shrinkBottom = 0;

    const next = {
        left: bounds.left + shrinkLeft,
        top: bounds.top + shrinkTop,
        right: bounds.right - shrinkRight,
        bottom: bounds.bottom - shrinkBottom
    };
    if (next.left === bounds.left && next.top === bounds.top && next.right === bounds.right && next.bottom === bounds.bottom)
        return null;
    next.width = next.right - next.left;
    next.height = next.bottom - next.top;
    const deltaLeftWorld = bounds.left - next.left;
    const deltaTopWorld = bounds.top - next.top;
    return {
        next,
        deltaLeftWorld,
        deltaTopWorld,
        deltaScrollX: deltaLeftWorld * scale,
        deltaScrollY: deltaTopWorld * scale
    };
}

function geneoApplyCanvasBounds(expansion, options = {})
{
    if (!expansion?.next) return false;
    const runtime = geneoCanvasRuntime;
    const prev = runtime.bounds;
    const next = expansion.next;
    runtime.bounds = next;
    const wrap = options.wrap || main.querySelector('[data-geneo-canvas-wrap]');
    const scene = options.scene !== undefined
        ? options.scene
        : (typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null);
    const boardSpace = options.boardSpace || wrap?.querySelector('.geneo-board-space');
    const stage = options.stage || scene?.stage || boardSpace?.querySelector('[data-geneo-stage]');
    const svg = options.svg || scene?.svg || stage?.querySelector?.('.geneo-connections');
    const zoom = Number.isFinite(options.zoom) ? options.zoom : (state.geneoZoom / 100);
    const panState = options.panState || null;
    const applyScroll = options.applyScroll !== false;
    const flushScene = options.flushScene !== false;
    const captureViewport = options.captureViewport !== false;

    if (scene && boardSpace && stage && svg)
    {
        // Read pre-resize scroll offsets and viewport dimensions before writing
        // boardSpace dimensions to avoid clamping or forced read-after-write layout.
        const needsViewport = applyScroll || captureViewport || flushScene;
        const prevScrollLeft = needsViewport && wrap ? wrap.scrollLeft : 0;
        const prevScrollTop = needsViewport && wrap ? wrap.scrollTop : 0;
        const clientWidth = needsViewport && wrap ? wrap.clientWidth : 0;
        const clientHeight = needsViewport && wrap ? wrap.clientHeight : 0;
        // An expanding zoom publishes the final board-space dimensions and
        // background together with its new scale, not here and again below.
        if (!options.deferBoardSpaceLayout)
        {
            const gridStep = geneoGridStep();
            boardSpace.style.width = `${next.width * zoom}px`;
            boardSpace.style.height = `${next.height * zoom}px`;
            boardSpace.style.backgroundPosition = `${geneoGridOrigin(next.left, zoom, gridStep)}px ${geneoGridOrigin(next.top, zoom, gridStep)}px`;
        }
        stage.style.width = `${next.width}px`;
        stage.style.height = `${next.height}px`;
        svg.setAttribute('viewBox', `${next.left} ${next.top} ${next.width} ${next.height}`);
        let targetLeft = prevScrollLeft;
        let targetTop = prevScrollTop;
        if (prev && (next.left !== prev.left || next.top !== prev.top))
        {
            for (const [key, card] of scene.cards || [])
            {
                const node = scene.nodeById?.get(key);
                if (!node) continue;
                card.style.left = `${node.x - next.left}px`;
                card.style.top = `${node.y - next.top}px`;
            }
            if (panState && panState.kind === 'pan')
            {
                panState.left += expansion.deltaScrollX;
                panState.top += expansion.deltaScrollY;
            }
            targetLeft = (Number.isFinite(options.targetScrollLeft) ? options.targetScrollLeft : prevScrollLeft) + expansion.deltaScrollX;
            targetTop = (Number.isFinite(options.targetScrollTop) ? options.targetScrollTop : prevScrollTop) + expansion.deltaScrollY;
            if (applyScroll && wrap)
            {
                if (typeof wrap.scrollTo === 'function')
                    wrap.scrollTo({ left: targetLeft, top: targetTop, behavior: 'instant' });
                else
                {
                    wrap.scrollLeft = targetLeft;
                    wrap.scrollTop = targetTop;
                }
            }
        }
        else if (applyScroll && wrap)
        {
            if (Number.isFinite(options.targetScrollLeft)) targetLeft = options.targetScrollLeft;
            if (Number.isFinite(options.targetScrollTop)) targetTop = options.targetScrollTop;
            if (Number.isFinite(options.targetScrollLeft) && Number.isFinite(options.targetScrollTop)
                && typeof wrap.scrollTo === 'function')
                wrap.scrollTo({ left: targetLeft, top: targetTop, behavior: 'instant' });
            else
            {
                if (Number.isFinite(options.targetScrollLeft)) wrap.scrollLeft = targetLeft;
                if (Number.isFinite(options.targetScrollTop)) wrap.scrollTop = targetTop;
            }
        }
        if (!needsViewport) return true;
        const maxLeft = Math.max(0, next.width * zoom - clientWidth);
        const maxTop = Math.max(0, next.height * zoom - clientHeight);
        const clampedLeft = Math.max(0, Math.min(maxLeft, targetLeft));
        const clampedTop = Math.max(0, Math.min(maxTop, targetTop));
        const readLeft = applyScroll && wrap ? wrap.scrollLeft : clampedLeft;
        const readTop = applyScroll && wrap ? wrap.scrollTop : clampedTop;
        const actualLeft = Number.isFinite(readLeft) ? readLeft : clampedLeft;
        const actualTop = Number.isFinite(readTop) ? readTop : clampedTop;
        const viewportSnapshot = clientWidth > 0 && clientHeight > 0
            ? { clientWidth, clientHeight, scrollLeft: actualLeft, scrollTop: actualTop }
            : null;
        if (captureViewport && typeof captureGeneographViewport === 'function')
        {
            const boardId = typeof selectedGeneographBoard === 'function' ? selectedGeneographBoard()?.id : '';
            captureGeneographViewport(boardId, viewportSnapshot
                ? {
                    center: {
                        x: next.left + (actualLeft + clientWidth / 2) / zoom,
                        y: next.top + (actualTop + clientHeight / 2) / zoom
                    }
                }
                : null);
        }
        if (flushScene) scene.frame.flush(viewportSnapshot);
        return true;
    }
    if (options.center && typeof renderGeneographEditorPreserveCenter === 'function')
    {
        renderGeneographEditorPreserveCenter(options.center);
        return true;
    }
    return false;
}

function applyGeneographZoomToDom(options = {})
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const boardSpace = wrap?.querySelector('.geneo-board-space');
    const stage = boardSpace?.querySelector('[data-geneo-stage]');
    const runtime = geneoCanvasRuntime;
    let bounds = runtime.bounds;
    if (!wrap || !boardSpace || !stage || !bounds) return false;
    let viewportSnapshot = null;
    const measure = (name, fn) => typeof appPerf !== 'undefined' && appPerf.geneoMeasure
        ? appPerf.geneoMeasure(name, fn) : fn();
    if (!options.settling && (options.anchor || options.center))
    {
        const zoom = state.geneoZoom / 100;
        const clientWidth = options.viewportSize?.width ?? wrap.clientWidth;
        const clientHeight = options.viewportSize?.height ?? wrap.clientHeight;
        const scrollLeft = wrap.scrollLeft, scrollTop = wrap.scrollTop;
        const rect = options.anchor && !options.anchorScreen ? wrap.getBoundingClientRect() : null;
        const screen = options.anchor
            ? options.anchorScreen || { x: options.clientX - rect.left, y: options.clientY - rect.top }
            : { x: clientWidth / 2, y: clientHeight / 2 };
        const camera = { ...sceneAnchorTranslation(options.anchor || options.center, screen, zoom), k: zoom };
        let zoomSeq;
        if (typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.())
        {
            const active = runtime.activeZoomCamera;
            const oldScale = options.previousZoom ?? zoom;
            const before = active?.wrap === wrap
                ? { x: active.x + active.scrollLeft - scrollLeft, y: active.y + active.scrollTop - scrollTop, k: active.k }
                : { x: -scrollLeft - bounds.left * oldScale, y: -scrollTop - bounds.top * oldScale, k: oldScale };
            const anchor = options.anchor || options.center;
            const pan = typeof geneoPointerState === 'undefined' ? null : geneoPointerState;
            zoomSeq = appPerf.geneoCameraSample?.('zoom', { before, after: camera,
                expected: { x: screen.x - anchor.x * zoom, y: screen.y - anchor.y * zoom, k: zoom },
                anchor: [anchor.x, anchor.y, screen.x, screen.y], viewport: [clientWidth, clientHeight],
                scroll: [scrollLeft, scrollTop], bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
                pan: pan?.kind === 'pan' ? [pan.left, pan.top, pan.clientX, pan.clientY] : null });
        }
        const dx = camera.x + scrollLeft + bounds.left * zoom;
        const dy = camera.y + scrollTop + bounds.top * zoom;
        runtime.activeZoomCamera = { ...camera, wrap, scrollLeft, scrollTop, zoomSeq };
        measure('zoomLayout', () => measure('zoomGeometry', () =>
        {
            const gridStep = geneoGridStep();
            const spacing = GENEO_GRID_SIZE * zoom * gridStep;
            boardSpace.style.backgroundSize = `${spacing}px ${spacing}px`;
            boardSpace.style.backgroundPosition = `${geneoGridOrigin(bounds.left, zoom, gridStep) + dx}px ${geneoGridOrigin(bounds.top, zoom, gridStep) + dy}px`;
            stage.style.transform = `translate(${dx}px, ${dy}px) scale(${zoom})`;
            geneoApplySocketZoom(stage, zoom);
            const value = runtime.zoomValueEl?.isConnected ? runtime.zoomValueEl : (runtime.zoomValueEl = main.querySelector('.geneo-zoom-value'));
            if (value) value.textContent = `${geneoDisplayZoom()}%`;
        }));
        runtime.sceneVisibility?.frame.flush({ clientWidth, clientHeight, scrollLeft, scrollTop, camera });
        scheduleGeneographZoomSettle(runtime);
        return true;
    }
    const applyLayout = () =>
    {
        const zoom = state.geneoZoom / 100;
        const gridStep = geneoGridStep();
        // Read viewport geometry before writing boardSpace/stage styles to avoid
        // forcing synchronous layout inside wheel-zoom callbacks.
        const viewportWidth = options.viewportSize?.width ?? wrap.clientWidth;
        const viewportHeight = options.viewportSize?.height ?? wrap.clientHeight;
        const anchorScreen = (options.anchor || options.center)
            ? (options.anchor
                ? (options.anchorScreen || (() => { const rect = wrap.getBoundingClientRect(); return { x: options.clientX - rect.left, y: options.clientY - rect.top }; })())
                : { x: viewportWidth / 2, y: viewportHeight / 2 })
            : null;
        const translation = anchorScreen
            ? sceneAnchorTranslation(options.anchor || options.center, anchorScreen, zoom)
            : null;
        const desiredLeft = translation ? (-translation.x - bounds.left * zoom) : wrap.scrollLeft;
        const desiredTop = translation ? (-translation.y - bounds.top * zoom) : wrap.scrollTop;
        measure('zoomGeometry', () =>
        {
            if (desiredLeft < 0 || desiredTop < 0
                || desiredLeft + viewportWidth > bounds.width * zoom
                || desiredTop + viewportHeight > bounds.height * zoom)
            {
                const expansion = geneoComputeEdgeExpansion(
                    bounds,
                    { scrollLeft: desiredLeft, scrollTop: desiredTop, clientWidth: viewportWidth, clientHeight: viewportHeight },
                    zoom,
                    { targetScrollLeft: desiredLeft, targetScrollTop: desiredTop, edgeThreshold: 0 }
                );
                if (expansion)
                {
                    const scene = runtime.sceneVisibility || (typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null);
                    const svg = scene?.svg || stage.querySelector?.('.geneo-connections');
                    geneoApplyCanvasBounds(expansion, {
                        wrap,
                        boardSpace,
                        stage,
                        svg,
                        scene,
                        zoom,
                        applyScroll: false,
                        flushScene: false,
                        captureViewport: false,
                        deferBoardSpaceLayout: true
                    });
                    bounds = runtime.bounds;
                }
            }
            const gridOriginX = geneoGridOrigin(bounds.left, zoom, gridStep);
            const gridOriginY = geneoGridOrigin(bounds.top, zoom, gridStep);
            const width = `${bounds.width * zoom}px`;
            const height = `${bounds.height * zoom}px`;
            if (boardSpace.style.width !== width) boardSpace.style.width = width;
            if (boardSpace.style.height !== height) boardSpace.style.height = height;
            // Do not repeat background assignments already applied by the zoom preview.
            const spacing = GENEO_GRID_SIZE * zoom * gridStep;
            const size = `${spacing}px ${spacing}px`;
            const position = `${gridOriginX}px ${gridOriginY}px`;
            if (boardSpace.style.backgroundSize !== size) boardSpace.style.backgroundSize = size;
            if (boardSpace.style.backgroundPosition !== position) boardSpace.style.backgroundPosition = position;
            const transform = `scale(${zoom})`;
            if (stage.style.transform !== transform) stage.style.transform = transform;
            geneoApplySocketZoom(stage, zoom);
        });
        const targetScrollLeft = translation ? (-translation.x - bounds.left * zoom) : desiredLeft;
        const targetScrollTop = translation ? (-translation.y - bounds.top * zoom) : desiredTop;
        if (translation)
        {
            measure('zoomScrollWrite', () =>
            {
                if (typeof wrap.scrollTo === 'function')
                    wrap.scrollTo({ left: targetScrollLeft, top: targetScrollTop, behavior: 'instant' });
                else
                {
                    wrap.scrollLeft = targetScrollLeft;
                    wrap.scrollTop = targetScrollTop;
                }
            });
        }
        const maxScrollLeft = Math.max(0, bounds.width * zoom - viewportWidth);
        const maxScrollTop = Math.max(0, bounds.height * zoom - viewportHeight);
        const clampedLeft = Math.max(0, Math.min(maxScrollLeft, targetScrollLeft));
        const clampedTop = Math.max(0, Math.min(maxScrollTop, targetScrollTop));
        // Read actual positions once per axis; native clamping and fractional
        // rounding remain authoritative, including unanchored zoom.
        const { left: readLeft, top: readTop } = measure('zoomScrollRead', () =>
            ({ left: wrap.scrollLeft, top: wrap.scrollTop }));
        const actualLeft = Number.isFinite(readLeft) ? readLeft : clampedLeft;
        const actualTop = Number.isFinite(readTop) ? readTop : clampedTop;
        if (options.settling)
        {
            const pan = typeof geneoPointerState === 'undefined' ? null : geneoPointerState;
            geneoRebasePanAfterZoom(pan, wrap, actualLeft, actualTop);
            if (typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.()) appPerf.geneoCameraSample?.('settle', {
                before: options.previousCamera,
                after: { x: -actualLeft - bounds.left * zoom, y: -actualTop - bounds.top * zoom, k: zoom },
                expected: options.previousCamera,
                zoomSeq: options.zoomSeq,
                viewport: [viewportWidth, viewportHeight],
                scroll: [actualLeft, actualTop],
                pan: pan?.kind === 'pan' ? [pan.left, pan.top, pan.clientX, pan.clientY] : null,
                bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
                clamped: targetScrollLeft !== clampedLeft || targetScrollTop !== clampedTop
            });
        }
        const value = runtime.zoomValueEl?.isConnected ? runtime.zoomValueEl : (runtime.zoomValueEl = main.querySelector('.geneo-zoom-value'));
        const label = `${geneoDisplayZoom()}%`;
        if (value && value.textContent !== label) value.textContent = label;
        if (viewportWidth > 0 && viewportHeight > 0)
        {
            viewportSnapshot = {
                clientWidth: viewportWidth,
                clientHeight: viewportHeight,
                scrollLeft: actualLeft,
                scrollTop: actualTop
            };
        }
        const boardId = typeof selectedGeneographBoard === 'function' ? selectedGeneographBoard()?.id : '';
        const nextCenter = {
            x: bounds.left + (actualLeft + viewportWidth / 2) / zoom,
            y: bounds.top + (actualTop + viewportHeight / 2) / zoom
        };
        const prevSaved = boardId ? state.geneoBoardViewports?.[boardId] : null;
        const roundedZoom = Math.max(3, Math.min(180, Math.round(state.geneoZoom)));
        if (!prevSaved || prevSaved.zoom !== roundedZoom
            || Math.abs(prevSaved.center.x - nextCenter.x) > 0.001
            || Math.abs(prevSaved.center.y - nextCenter.y) > 0.001)
        {
            captureGeneographViewport(boardId, { center: nextCenter });
        }
    };
    measure('zoomLayout', applyLayout);
    // Publish the scene synchronously inside this frame so DOM, SVG, scroll,
    // and PixiJS always display the same camera together before paint.
    if (runtime.sceneVisibility)
    {
        runtime.sceneVisibility.frame.flush(viewportSnapshot);
    }
    if (!options.settling) scheduleGeneographZoomSettle(runtime);
    return true;
}

function settleGeneographZoomCamera(runtime)
{
    const pending = runtime.activeZoomCamera;
    if (!pending) return;
    const { wrap } = pending;
    const camera = geneoScrollCamera(wrap, runtime.bounds, pending.k);
    runtime.activeZoomCamera = null;
    if (main.querySelector('[data-geneo-canvas-wrap]') !== wrap) return;
    const publish = () => applyGeneographZoomToDom({
        anchor: sceneWorldPoint(camera, { x: 0, y: 0 }),
        anchorScreen: { x: 0, y: 0 },
        previousCamera: camera,
        zoomSeq: pending.zoomSeq,
        settling: true
    });
    return typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.()
        ? appPerf.geneoAction('zoomSettle', () => appPerf.geneoMeasure('zoomSettle', publish))
        : publish();
}

function setGeneographZoom(nextZoom, options = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return setGeneographZoomWithDiagnosticsBody(nextZoom, options);
    return appPerf.geneoAction('zoom', () => setGeneographZoomWithDiagnosticsBody(nextZoom, options));
}

function setGeneographZoomWithDiagnosticsBody(nextZoom, options = {})
{
    const zoom = Math.max(3, Math.min(180, Math.round(nextZoom)));
    if (zoom === state.geneoZoom) return false;
    const center = options.center || (!options.anchor ? geneoCurrentViewportCenter() : null);
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    cancelGeneographViewportRestore({ releaseSuppression: true });
    if (geneoCanvasRuntime.edgeExpansionFrame) cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
    geneoCanvasRuntime.edgeExpansionFrame = null;
    geneoCanvasRuntime.zooming = true;
    geneoCanvasRuntime.suppressEdgeExpansion = true;
    const previousZoom = state.geneoZoom / 100;
    state.geneoZoom = zoom;
    return applyGeneographZoomToDom({ ...options, center, previousZoom });
}

function queueGeneographWheelZoom(event)
{
    event.preventDefault();
    deferProjectInsightsForInteraction();
    const runtime = geneoCanvasRuntime;
    runtime.zoomDelta = (Number.isFinite(runtime.zoomDelta) ? runtime.zoomDelta : 0) + event.deltaY;
    runtime.zoomClientX = event.clientX;
    runtime.zoomClientY = event.clientY;
    runtime.zoomFrame ??= createSceneFrame(() =>
    {
        const delta = runtime.zoomDelta;
        runtime.zoomDelta = 0;
        if (!delta || state.activeModule !== 'Geneograph' || state.geneoView !== 'board'
            || geneoCanvasRuntime !== runtime) return;
        const { zoomClientX: clientX, zoomClientY: clientY } = runtime;
        // Wheel updates are aggregated only in Detailed mode, never one Basic row per frame.
        const apply = () =>
        {
            const anchorInfo = typeof geneoViewportAnchorAtClient === 'function'
                ? geneoViewportAnchorAtClient(clientX, clientY)
                : { anchor: geneoViewportPointAtClient(clientX, clientY) };
            return setGeneographZoomWithDiagnosticsBody(geneoNextZoom(delta < 0 ? 1 : -1),
                {
                    anchor: anchorInfo?.anchor || null,
                    anchorScreen: anchorInfo?.anchorScreen || null,
                    viewportSize: anchorInfo?.viewportSize || null,
                    clientX,
                    clientY,
                    fromWheel: true
                });
        };
        if (typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) apply();
        else appPerf.geneoGestureRun('zoom', runtime, () => state.activeModule === 'Geneograph'
            && state.geneoView === 'board' && geneoCanvasRuntime === runtime, apply, { idle: true });
    });
    runtime.zoomFrame.request();
}

function geneoContentCenter()
{
    const content = geneoContentBounds();
    return { x: (content.left + content.right) / 2, y: (content.top + content.bottom) / 2 };
}

function expandGeneographCanvasNearEdge(options = {})
{
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    const pointerBlocked = typeof geneoPointerState !== 'undefined'
        && Boolean(geneoPointerState && geneoPointerState.kind !== 'pan');
    if (
        geneoCanvasRuntime.suppressEdgeExpansion
        || geneoCanvasRuntime.zooming
        || pointerBlocked
    )
    {
        geneoCanvasRuntime.pendingEdgeExpansion = true;
        return false;
    }
    const runExpansion = (targetOverride = null) =>
    {
        if (
            geneoCanvasRuntime.suppressEdgeExpansion
          || geneoCanvasRuntime.zooming
          || (typeof geneoPointerState !== 'undefined' && Boolean(geneoPointerState && geneoPointerState.kind !== 'pan'))
        )
        {
            geneoCanvasRuntime.pendingEdgeExpansion = true;
            return false;
        }
        const wrap = main.querySelector('[data-geneo-canvas-wrap]');
        const bounds = geneoCanvasRuntime.bounds;
        if (!wrap || !bounds) return false;
        const center = geneoCurrentViewportCenter();
        const zoom = state.geneoZoom / 100;
        const expansion = geneoComputeEdgeExpansion(bounds, wrap, zoom, targetOverride || {});
        geneoCanvasRuntime.pendingEdgeExpansion = false;
        if (!expansion) return false;
        const activePan = typeof geneoPointerState !== 'undefined' && geneoPointerState?.kind === 'pan'
            ? geneoPointerState
            : null;
        return geneoApplyCanvasBounds(expansion, {
            wrap,
            zoom,
            center,
            panState: activePan,
            targetScrollLeft: targetOverride?.targetScrollLeft,
            targetScrollTop: targetOverride?.targetScrollTop,
            flushScene: true,
            captureViewport: !activePan
        });
    };
    if (options && options.immediate)
    {
        if (geneoCanvasRuntime.edgeExpansionFrame)
        {
            cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
            geneoCanvasRuntime.edgeExpansionFrame = null;
        }
        return runExpansion(options);
    }
    if (geneoCanvasRuntime.edgeExpansionFrame) return false;
    geneoCanvasRuntime.edgeExpansionFrame = requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.edgeExpansionFrame = null;
        runExpansion(null);
    });
    return false;
}

function geneoEnsurePanEdgeExpansion(panState, targetScrollLeft, targetScrollTop)
{
    if (!panState || panState.kind !== 'pan') return false;
    return expandGeneographCanvasNearEdge({
        immediate: true,
        targetScrollLeft,
        targetScrollTop
    });
}

function shrinkGeneographCanvasBounds()
{
    const runtime = geneoCanvasRuntime;
    if (!runtime || state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return false;
    if (runtime.suppressEdgeExpansion || runtime.zooming || runtime.pendingEdgeExpansion) return false;
    if (typeof geneoPointerState !== 'undefined' && geneoPointerState) return false;
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = runtime.bounds;
    const diagram = typeof selectedGeneographDiagram === 'function' ? selectedGeneographDiagram() : null;
    if (!wrap || !bounds || !diagram) return false;
    const zoom = state.geneoZoom / 100;
    const shrink = geneoComputeBoundsShrink(bounds, geneoContentBounds(diagram), wrap, zoom);
    if (!shrink) return false;
    return geneoApplyCanvasBounds(shrink, {
        wrap,
        zoom,
        flushScene: true,
        captureViewport: true
    });
}

// Grows the canvas, keeping the view still, when moved or resized objects reach past its
// edge, so finishing a drag never needs the whole editor rebuilt for that.
function geneoGrowCanvasBoundsToContent()
{
    const bounds = geneoCanvasRuntime.bounds;
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    if (!bounds || !wrap || !geneoSceneCurrent()) return false;
    const content = geneoContentBounds(selectedGeneographDiagram());
    const step = GENEO_GRID_SIZE;
    const next = {
        left: Math.min(bounds.left, Math.floor((content.left - GENEO_CANVAS_MARGIN) / step) * step),
        top: Math.min(bounds.top, Math.floor((content.top - GENEO_CANVAS_MARGIN) / step) * step),
        right: Math.max(bounds.right, Math.ceil((content.right + GENEO_CANVAS_MARGIN) / step) * step),
        bottom: Math.max(bounds.bottom, Math.ceil((content.bottom + GENEO_CANVAS_MARGIN) / step) * step)
    };
    if (next.left === bounds.left && next.top === bounds.top && next.right === bounds.right && next.bottom === bounds.bottom)
        return true;
    next.width = next.right - next.left;
    next.height = next.bottom - next.top;
    const zoom = state.geneoZoom / 100;
    const deltaLeftWorld = bounds.left - next.left;
    const deltaTopWorld = bounds.top - next.top;
    return geneoApplyCanvasBounds({ next, deltaLeftWorld, deltaTopWorld,
        deltaScrollX: deltaLeftWorld * zoom, deltaScrollY: deltaTopWorld * zoom },
    { wrap, zoom, flushScene: true, captureViewport: true });
}

function scheduleGeneographBoundsShrink(delayMs = typeof GENEO_BOUNDS_SHRINK_IDLE_MS === 'number' ? GENEO_BOUNDS_SHRINK_IDLE_MS : 220)
{
    const runtime = geneoCanvasRuntime;
    if (!runtime || state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return false;
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(runtime);
    if (runtime.suppressEdgeExpansion || runtime.zooming || runtime.pendingEdgeExpansion) return false;
    if (typeof geneoPointerState !== 'undefined' && geneoPointerState) return false;
    runtime.boundsShrinkTimer = setTimeout(() =>
    {
        runtime.boundsShrinkTimer = null;
        if (geneoCanvasRuntime === runtime) shrinkGeneographCanvasBounds();
    }, Math.max(0, Number(delayMs) || 0));
    return true;
}

// Whether Focus has a visible selected item to go to; stops at the first one.
function geneoSelectionHasFocusTarget()
{
    return geneoWithDiagramIndex(() =>
        [...geneoSelectedNodeIdSet()].some(id => geneoNodeEffectiveVisible(getGeneographNode(id)))
        || [...geneoSelectedConnectionIdSet()].some(id => geneoConnectionEffectiveVisible(getGeneographConnection(id))));
}

function geneoSelectionFocusCenter(diagram = selectedGeneographDiagram())
{
    if (!diagram) return null;
    const extents = [];
    for (const id of geneoSelectedNodeIdSet())
    {
        const node = getGeneographNode(id);
        if (!node || !geneoNodeEffectiveVisible(node)) continue;
        extents.push({ x: node.x, y: node.y });
        extents.push({ x: node.x + node.width, y: node.y + node.height });
    }
    for (const id of geneoSelectedConnectionIdSet())
    {
        const connection = getGeneographConnection(id);
        if (!connection || !geneoConnectionEffectiveVisible(connection)) continue;
        geneoConnectionPoints(connection).forEach(point => extents.push(point));
    }
    if (!extents.length) return null;
    const xs = extents.map(point => point.x);
    const ys = extents.map(point => point.y);
    return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2
    };
}

// Fits all board content, or the given items, above the zoom bar. A board opening
// for the first time and newly added items stay at a readable scale; a board that
// cannot fit at it is centered on `openingCenter`.
function fitGeneographViewport({ opening = false, openingCenter = null, nodes = null, maxScale = 1 } = {})
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    if (!wrap) return false;
    const margin = 16;
    const content = geneoContentBounds(nodes ? { nodes } : undefined);
    const fit = sceneFit(content, wrap.clientWidth, wrap.clientHeight, { margin, bottom: SCENE_ZOOM_BAR_SPACE, maxScale });
    // A phone shows fewer, larger items, so its card titles stay legible.
    const readableScale = innerWidth <= BREAKPOINTS.narrow ? SCENE_PHONE_READABLE_SCALE : SCENE_READABLE_SCALE;
    const readable = !opening || fit.k >= readableScale;
    const zoom = readable ? Math.max(3, Math.floor(fit.k * 100)) : readableScale * 100;
    const center = !readable && openingCenter
        || { x: (content.left + content.right) / 2, y: (content.top + content.bottom) / 2 };
    setGeneographZoom(zoom, { center });
    return centerGeneographViewportOn({ x: center.x, y: center.y + (SCENE_ZOOM_BAR_SPACE - margin) * 50 / zoom });
}

function centerGeneographViewportOn(point)
{
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (geneoCanvasRuntime.activeZoomCamera) finishGeneographZoom(geneoCanvasRuntime);
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    let bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return false;
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    cancelGeneographViewportRestore({ releaseSuppression: true });
    const zoom = state.geneoZoom / 100;
    const clientWidth = wrap.clientWidth;
    const clientHeight = wrap.clientHeight;
    const desiredLeft = (point.x - bounds.left) * zoom - clientWidth / 2;
    const desiredTop = (point.y - bounds.top) * zoom - clientHeight / 2;
    if (desiredLeft < 0 || desiredTop < 0
        || desiredLeft + clientWidth > bounds.width * zoom
        || desiredTop + clientHeight > bounds.height * zoom)
    {
        const expansion = geneoComputeEdgeExpansion(
            bounds,
            { scrollLeft: desiredLeft, scrollTop: desiredTop, clientWidth, clientHeight },
            zoom,
            { targetScrollLeft: desiredLeft, targetScrollTop: desiredTop, edgeThreshold: 0 }
        );
        if (expansion)
        {
            geneoApplyCanvasBounds(expansion, {
                wrap,
                zoom,
                applyScroll: false,
                flushScene: false,
                captureViewport: false
            });
            bounds = geneoCanvasRuntime.bounds;
        }
    }
    restoreGeneographViewportCenter(point);
    captureGeneographViewport();
    geneoCanvasRuntime.sceneVisibility?.frame?.flush();
    shrinkGeneographCanvasBounds();
    return true;
}
