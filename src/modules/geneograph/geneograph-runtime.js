const GENEO_WORLD_LIMIT = 1000000;
const GENEO_CANVAS_MARGIN = 900;
const GENEO_CANVAS_EDGE_THRESHOLD = 160;
const GENEO_CANVAS_EXPANSION = 1200;
const GENEO_CANVAS_EXPANSION_STEP_MULTIPLE = 100;
const GENEO_ZOOM_SETTLE_MS = 140;
const GENEO_BOUNDS_SHRINK_IDLE_MS = 220;

function createGeneoCanvasRuntime(boardId = '')
{
    return {
        boardId,
        objectHighlight: 'none',
        bounds: null,
        connectionClick: null,
        connectionPreviewPoint: null,
        connectionPreviewFrame: null,
        zoomFrame: null,
        zoomDelta: 0,
        zoomClientX: 0,
        zoomClientY: 0,
        zoomSettleTimer: null,
        activeZoomCamera: null,
        edgeExpansionFrame: null,
        boundsShrinkTimer: null,
        viewportReleaseFrame: null,
        viewportRestoreToken: 0,
        pendingEdgeExpansion: false,
        suppressEdgeExpansion: false,
        zooming: false,
        suppressNodeClick: false,
        autoPersonHeightSignatures:
          new Map()
    };
}

function clearGeneographZoomSettle(runtime)
{
    if (runtime?.zoomSettleTimer != null)
    {
        clearTimeout(runtime.zoomSettleTimer);
        runtime.zoomSettleTimer = null;
    }
}

function clearGeneographBoundsShrink(runtime)
{
    if (runtime?.boundsShrinkTimer != null)
    {
        clearTimeout(runtime.boundsShrinkTimer);
        runtime.boundsShrinkTimer = null;
    }
}

function cancelGeneographZoomFrame()
{
    if (typeof geneoDisposeSceneVisibility === 'function') geneoDisposeSceneVisibility();
    geneoCanvasRuntime.zoomFrame?.cancel();
    geneoCanvasRuntime.zoomDelta = 0;
    const active = geneoCanvasRuntime.activeZoomCamera;
    if (active && typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.())
        appPerf.geneoCameraSample?.('cancel', { before: active, zoomSeq: active.zoomSeq });
    geneoCanvasRuntime.activeZoomCamera = null;
    geneoCanvasRuntime.pendingPanDiagnostic = null;
    clearGeneographZoomSettle(geneoCanvasRuntime);
    clearGeneographBoundsShrink(geneoCanvasRuntime);
    if (geneoCanvasRuntime.edgeExpansionFrame)
    {
        cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
        geneoCanvasRuntime.edgeExpansionFrame = null;
    }
    geneoCanvasRuntime.zooming = false;
    geneoCanvasRuntime.suppressEdgeExpansion = false;
}

function finishGeneographZoom(runtime)
{
    if (!runtime) return;
    clearGeneographZoomSettle(runtime);
    runtime.zooming = false;
    runtime.suppressEdgeExpansion = false;
    const publishedViewport = typeof settleGeneographZoomCamera === 'function' && settleGeneographZoomCamera(runtime);
    if (!publishedViewport && typeof captureGeneographViewport === 'function') captureGeneographViewport();
    const idlePointer = typeof geneoPointerState === 'undefined' || !geneoPointerState;
    if (runtime.pendingEdgeExpansion
        && (idlePointer || geneoPointerState.kind === 'pan')
        && typeof expandGeneographCanvasNearEdge === 'function')
    {
        runtime.pendingEdgeExpansion = false;
        expandGeneographCanvasNearEdge();
    }
    else if (idlePointer && typeof shrinkGeneographCanvasBounds === 'function')
    {
        shrinkGeneographCanvasBounds();
    }
    if (!publishedViewport) runtime.sceneVisibility?.frame?.request();
}

function scheduleGeneographZoomSettle(runtime)
{
    if (!runtime) return;
    clearGeneographZoomSettle(runtime);
    runtime.zoomSettleTimer = setTimeout(() =>
    {
        runtime.zoomSettleTimer = null;
        if (geneoCanvasRuntime === runtime) finishGeneographZoom(runtime);
    }, GENEO_ZOOM_SETTLE_MS);
}

function createGeneoPaintRuntime()
{
    return {
        target: null,
        opener: null,
        popover: null,
        controller: null,
        interaction: null,
        hsv: null,
        invalidHex: false
    };
}

