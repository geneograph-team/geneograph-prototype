let treeRenderRuntime = null;

function treeDetailLevel(scale = treeRenderRuntime?.transform.k ?? state.treeZoom / 100)
{
    return scenePersonCardDetail(TREE_CARD_W * scale, TREE_CARD_H * scale);
}

function requestTreeViewport(runtime)
{
    runtime.viewportFrame.request();
}

function flushTreeViewport(runtime)
{
    runtime.viewportFrame.flush();
}

function setTreeViewport(runtime, x, y, k)
{
    if (![x, y, k].every(Number.isFinite) || k <= 0) return;
    d3.select(runtime.canvas).call(runtime.behavior.transform, d3.zoomIdentity.translate(x, y).scale(k));
}

function cancelTreePerformanceGesture(runtime)
{
    treePerf.finish(runtime.performanceGesture?.trace, 'canceled');
    runtime.performanceGesture = null;
}

function startTreePerformanceGesture(runtime, source)
{
    cancelTreePerformanceGesture(runtime);
    const trace = treePerf.begin(runtime.projectId, source.type === 'wheel' ? 'zoom' : 'pan',
        treeProjectViewState(runtime.projectId));
    if (trace)
    {
        runtime.performanceGesture = {
            trace, input: source.type,
            wheelEvent: source.type === 'wheel' ? source : null, endEvent: null
        };
    }
}

function rememberTreePerformanceGestureEnd(runtime, source)
{
    const gesture = runtime.performanceGesture;
    if (!gesture) return;
    const matches = source.type === 'mouseup' && gesture.input === 'mousedown'
        || (source.type === 'touchend' || source.type === 'touchcancel') && gesture.input === 'touchstart';
    if (matches) gesture.endEvent = source;
}

function finishTreePerformanceGesture(runtime, source)
{
    const gesture = runtime.performanceGesture;
    // D3 may deliver a superseded wheel gesture's idle callback during a
    // fresh drag. Match the original native event, not just the canvas.
    if (!source || !gesture || (gesture.wheelEvent !== source && gesture.endEvent !== source)) return;
    runtime.performanceGesture = null;
    treePerf.finish(gesture.trace, source.type === 'touchcancel' ? 'canceled' : 'completed');
}

function bindTreeViewport(runtime)
{
    const { canvas } = runtime;
    runtime.transform = d3.zoomIdentity.scale(state.treeZoom / 100);
    runtime.viewportFrame = createSceneFrame(() =>
    {
        if (treeRenderRuntime === runtime) renderTreeViewport(runtime);
    });
    const rememberEnd = event =>
    {
        rememberTreePerformanceGestureEnd(runtime, event);
        if (event.type === 'mouseup' && runtime.dragWindow === event.view)
        {
            runtime.dragWindow = null;
            canvas.classList.remove('is-panning');
        }
        if (event.type !== 'mouseup' && !event.touches.length && !runtime.dragWindow)
            canvas.classList.remove('is-panning');
    };
    const endOptions = { capture: true, signal: runtime.controller.signal };
    canvas.ownerDocument.defaultView.addEventListener('mouseup', rememberEnd, endOptions);
    canvas.addEventListener('touchend', rememberEnd, endOptions);
    canvas.addEventListener('touchcancel', rememberEnd, endOptions);
    runtime.behavior = d3.zoom()
        .extent(() => [[0, 0], [canvas.clientWidth, canvas.clientHeight]])
        .scaleExtent([.03, 1.8])
        .touchable(() => true)
        .clickDistance(5)
        .filter(event => !!runtime.scene && !event.button
            && !event.target.closest('input, select, textarea, .tree-layout-status, [contenteditable="true"]')
            && (event.type === 'wheel' || !event.target.closest('button, a'))
            && (!event.ctrlKey || event.type === 'wheel'))
        .on('start.tree', event =>
        {
            if (event.sourceEvent)
            {
                startTreePerformanceGesture(runtime, event.sourceEvent);
                closeMenu();
            }
            if (event.sourceEvent?.type === 'mousedown') runtime.dragWindow = event.sourceEvent.view;
            if (event.sourceEvent && event.sourceEvent.type !== 'wheel') canvas.classList.add('is-panning');
        })
        .on('zoom.tree', event =>
        {
            if (runtime !== treeRenderRuntime) return;
            if (runtime.performanceGesture && event.sourceEvent?.type === 'wheel')
                runtime.performanceGesture.wheelEvent = event.sourceEvent;
            runtime.transform = event.transform;
            state.treeZoom = 100 * event.transform.k;
            requestTreeViewport(runtime);
        })
        .on('end.tree', event => finishTreePerformanceGesture(runtime, event.sourceEvent));
    d3.select(canvas).call(runtime.behavior).on('dblclick.zoom', null);
    setTreeViewport(runtime, 0, 0, runtime.transform.k);
    let width = canvas.clientWidth, height = canvas.clientHeight;
    runtime.resize = new ResizeObserver(() =>
    {
        const size = [canvas.clientWidth, canvas.clientHeight];
        if (width === size[0] && height === size[1]) return;
        const { x, y, k } = runtime.transform;
        setTreeViewport(runtime, x + (size[0] - width) / 2, y + (size[1] - height) / 2, k);
        if (runtime.scene) updateTreeViewportLimits(runtime);
        [width, height] = size;
    });
    runtime.resize.observe(canvas);
}

function disposeTreeRenderer()
{
    const runtime = treeRenderRuntime;
    if (!runtime) return;
    treeRenderRuntime = null;
    cancelTreePerformanceGesture(runtime);
    clearTreePortraits(runtime);
    runtime.portraitCache?.dispose();
    runtime.identityNameFitter?.dispose();
    runtime.resize.disconnect();
    runtime.viewportFrame.cancel();
    runtime.controller.abort();
    d3.select(runtime.canvas).on('.zoom', null).interrupt();
    runtime.behavior.on('.tree', null);
    if (runtime.dragWindow)
    {
        d3.select(runtime.dragWindow).on('mousemove.zoom mouseup.zoom', null);
        d3.dragEnable(runtime.dragWindow, true);
    }
    runtime.shell.remove();
}

function treeSceneFit(runtime)
{
    return sceneFit(runtime.scene.bounds, runtime.canvas.clientWidth, runtime.canvas.clientHeight,
        { bottom: SCENE_ZOOM_BAR_SPACE, maxScale: 1 });
}

// Fit: the whole visible tree inside the canvas, above the zoom bar.
function fitTreeViewport()
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene) return;
    const { x, y, k } = updateTreeViewportLimits(runtime);
    setTreeViewport(runtime, x, y, k);
    flushTreeViewport(runtime);
}

// Centers these cards together above the zoom bar, zooming out only when they do not fit.
function showTreeOccurrences(runtime, entries)
{
    const boxes = entries.filter(Boolean).map(entry => entry.bounds);
    if (!boxes.length) return;
    const bounds = { left: Math.min(...boxes.map(box => box.left)), right: Math.max(...boxes.map(box => box.right)),
        top: Math.min(...boxes.map(box => box.top)), bottom: Math.max(...boxes.map(box => box.bottom)) };
    const { x, y, k } = sceneFit(bounds, runtime.canvas.clientWidth, runtime.canvas.clientHeight,
        { bottom: SCENE_ZOOM_BAR_SPACE, maxScale: runtime.transform.k });
    setTreeViewport(runtime, x, y, k);
}

// The first view of a tree: the focus person at 100%, or on narrow screens the
// whole tree when it stays readable and the focus person at that scale otherwise.
function openTreeViewport(runtime, personId)
{
    const entry = runtime.scene.primaryByPerson.get(personId);
    const narrow = window.innerWidth <= 900;
    const fit = treeSceneFit(runtime);
    if (narrow && fit.k >= SCENE_READABLE_SCALE) setTreeViewport(runtime, fit.x, fit.y, fit.k);
    else
    {
        centerTreeOnOccurrence(entry, false, narrow ? SCENE_READABLE_SCALE : null);
        clearTreeViewportEdges(runtime);
    }
}

// Moves the view up or down by the least that keeps Focus controls whole at the
// top edge and cards out from under the zoom bar.
function clearTreeViewportEdges(runtime)
{
    const { x, y, k } = runtime.transform;
    const { canvas, scene } = runtime;
    const reach = 200;
    const canvasRect = canvas.getBoundingClientRect();
    const barRect = canvas.querySelector('.tree-zoom').getBoundingClientRect();
    const bar = { left: barRect.left - canvasRect.left, right: barRect.right - canvasRect.left,
        top: barRect.top - canvasRect.top, bottom: barRect.bottom - canvasRect.top };
    const near = entries => entries.map(({ bounds }) => ({ left: bounds.left * k + x, right: bounds.right * k + x,
        top: bounds.top * k + y, bottom: bounds.bottom * k + y }));
    const controls = near(scene.controls).filter(box => box.right > 0 && box.left < canvasRect.width
        && box.bottom > -reach && box.top < reach);
    const cards = near(scene.cards).filter(box => box.right > bar.left && box.left < bar.right
        && box.bottom > bar.top - reach && box.top < bar.bottom + reach);
    const hidden = shift => controls.filter(box => box.top + shift < 0 && box.bottom + shift > 0).length
        + cards.filter(box => box.bottom + shift > bar.top && box.top + shift < bar.bottom).length;
    let best = 0, least = hidden(0);
    for (let step = 4; step <= reach && least; step += 4)
        for (const shift of [step, -step])
        {
            const count = hidden(shift);
            if (count < least) { least = count; best = shift; }
        }
    if (best) setTreeViewport(runtime, x, y + best, k);
}

function updateTreeViewportLimits(runtime)
{
    const fit = treeSceneFit(runtime);
    runtime.behavior.scaleExtent([Math.min(.03, fit.k, runtime.transform.k), 1.8]);
    return fit;
}

// Home: the project's default person becomes the focus person, centered at 100%.
function resetTreeViewportHome()
{
    const runtime = treeRenderRuntime;
    if (runtime?.scene) focusTreePersonAtFullScale(treeDefaultPersonId(runtime.projectId));
}

// The inspector's and the toolbar's Focus make a person the focus person, or
// center them when they already are, always at 100%.
function focusTreePersonAtFullScale(personId)
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene || !personId) return;
    if (treeProjectViewState(runtime.projectId).focusPersonId === personId) centerTreeOnPerson(personId, 1);
    else setTreeFocusPerson(personId, { scale: 1 });
}

function zoomTreeViewport(factor)
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene) return;
    d3.select(runtime.canvas).call(runtime.behavior.scaleBy, factor);
}

// `scale` sets the zoom as well; null keeps the current one.
function centerTreeOnOccurrence(entry, immediate = true, scale = null)
{
    const runtime = treeRenderRuntime;
    if (!runtime || !entry) return;
    const { left, right, top, bottom } = entry.bounds;
    const k = scale ?? runtime.transform.k;
    setTreeViewport(runtime, (runtime.canvas.clientWidth - (left + right) * k) / 2,
        (runtime.canvas.clientHeight - (top + bottom) * k) / 2, k);
    if (immediate) flushTreeViewport(runtime);
}

function centerTreeOnPerson(personId = treeProjectViewState().focusPersonId, scale = null)
{
    centerTreeOnOccurrence(treeRenderRuntime?.scene?.primaryByPerson.get(personId), true, scale);
}

function getTreeCanvasScroll()
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene) return null;
    const { x, y, k } = runtime.transform;
    return { left: -x, top: -y, scale: k, key: runtime.request?.key };
}

function captureTreeCanvasScroll(projectId = currentFamilyTreeProjectId())
{
    if (!projectId || treeRenderRuntime?.projectId !== projectId) return null;
    const bookmark = getTreeCanvasScroll();
    if (bookmark)
    {
        const view = treeProjectViewState(projectId);
        view.canvasScroll = bookmark;
        view.orientationBookmarks.set(treeRenderRuntime.request.orientation, bookmark);
    }
    return bookmark;
}

function restoreTreeCanvasScroll(bookmark)
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene || !bookmark || bookmark.key !== runtime.request?.key) return;
    setTreeViewport(runtime, -bookmark.left, -bookmark.top, bookmark.scale || state.treeZoom / 100);
}
