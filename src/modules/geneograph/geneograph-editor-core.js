// Geneograph editor core: vocabularies, tool defaults, runtime state and image crop.

const GENEO_NODE_TYPES = new Set(['person', 'image', 'sticky', 'text', 'panel', 'shape', 'place', 'drawing']);
const GENEO_SHAPE_KINDS = Object.freeze(['rectangle', 'ellipse', 'diamond', 'triangle', 'hexagon'].map(id => ({ id })));
const GENEO_STROKE_WIDTH_MIN = 1;
const GENEO_STROKE_WIDTH_MAX = 12;
const GENEO_LINE_PATTERNS = ['solid', 'dashed', 'dotted', 'alternating'];
const GENEO_CONNECTION_ARROWS = ['none', 'start', 'end', 'both'];
const GENEO_NODE_TYPE_LABEL_KEYS = ['person', 'image', 'place', 'sticky', 'text', 'shape', 'drawing', 'panel'];
let geneoConnectionToolRuntime = { boardId: '', overrides: {}, panelOpen: false };
let geneoCreationToolRuntime = { boardId: '', drawing: null, shape: null };

function geneoCreationToolSettings(tool)
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoCreationToolRuntime.boardId !== boardId)
        geneoCreationToolRuntime = { boardId, drawing: null, shape: null };
    if (!geneoCreationToolRuntime[tool])
        geneoCreationToolRuntime[tool] = {
            appearance: structuredClone(geneoNodeDefaults(tool).appearance),
            panelOpen: false,
            ...(tool === 'shape' ? { shapeKind: 'rectangle' } : {})
        };
    return geneoCreationToolRuntime[tool];
}

function geneoDefaultConnectionStyle()
{
    return { line: { color: geneoThemeColor('#D9E5E1', geneoSemanticColor('--tree-connection')), opacity: 100, enabled: true }, lineOverride: false, width: 4, pattern: 'solid', arrows: 'none', cornerRadius: 8, showRelationshipDates: false };
}

function geneoNormalizeConnectionDefaults(value)
{
    const fallback = geneoDefaultConnectionStyle();
    return {
        line: normalizeGeneoPaint(value?.line, fallback.line),
        lineOverride: value?.lineOverride === true,
        width: Math.round(geneoNumber(value?.width, fallback.width, GENEO_STROKE_WIDTH_MIN, GENEO_STROKE_WIDTH_MAX)),
        pattern: GENEO_LINE_PATTERNS.includes(value?.pattern) ? value.pattern : fallback.pattern,
        arrows: GENEO_CONNECTION_ARROWS.includes(value?.arrows) ? value.arrows : fallback.arrows,
        cornerRadius: Math.round(geneoNumber(value?.cornerRadius, fallback.cornerRadius, 0, 32)),
        showRelationshipDates: typeof value?.showRelationshipDates === 'boolean'
            ? value.showRelationshipDates : fallback.showRelationshipDates
    };
}

function geneoNormalizeConnectionOverrides(value, kind = 'visual')
{
    const result = {};
    if (value?.line) result.line = normalizeGeneoPaint(value.line, geneoDefaultConnectionStyle().line);
    if (Number.isInteger(value?.width) && value.width >= GENEO_STROKE_WIDTH_MIN && value.width <= GENEO_STROKE_WIDTH_MAX) result.width = value.width;
    if (GENEO_LINE_PATTERNS.includes(value?.pattern)) result.pattern = value.pattern;
    if (kind === 'visual' && GENEO_CONNECTION_ARROWS.includes(value?.arrows)) result.arrows = value.arrows;
    if (Number.isInteger(value?.cornerRadius) && value.cornerRadius >= 0 && value.cornerRadius <= 32)
        result.cornerRadius = value.cornerRadius;
    return result;
}

function geneoEffectiveConnectionStyle(connection, diagram = selectedGeneographDiagram())
{
    const defaults = diagram?.connectionDefaults || geneoDefaultConnectionStyle();
    const overrides = connection?.style || {};
    return { ...defaults, ...overrides, arrows: connection?.kind === 'visual' ? overrides.arrows ?? defaults.arrows : 'none' };
}

function geneoConnectionToolStyle()
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoConnectionToolRuntime.boardId !== boardId) geneoConnectionToolRuntime = { boardId, overrides: {}, panelOpen: false };
    return { ...(selectedGeneographDiagram()?.connectionDefaults || geneoDefaultConnectionStyle()), ...geneoConnectionToolRuntime.overrides };
}

// Dashes of an item's outline or drawn line. Thin ones are longer than on canvas lines, so round
// line ends never close the gaps.
function geneoStrokeDash(pattern, width)
{
    if (pattern === 'dashed') return [Math.max(8, width * 4), Math.max(7, width * 3)];
    const unit = Math.max(2, width);
    return { dotted: [unit, unit * 3], alternating: [unit * 2, unit * 2, unit * 6, unit * 2] }[pattern] || [];
}

function geneoStrokeDashArray(pattern, width)
{
    return geneoStrokeDash(pattern, width).join(' ') || 'none';
}

function geneoConnectionDashArray(pattern, width)
{
    if (pattern === 'dotted') return `${width} ${width * 3}`;
    if (pattern === 'alternating') return `${width * 2} ${width * 2} ${width * 6} ${width * 2}`;
    if (pattern === 'dashed') return `${width * 4} ${width * 3}`;
    return '';
}
const GENEO_GRID_SIZE = 20;
const GENEO_TOP_ROUTE_CLEARANCE = GENEO_GRID_SIZE * 4;
const GENEO_HISTORY_LIMIT = 50;
const GENEO_LAYER_NAME_LIMIT = 80;
let geneoPointerState = null;

let geneoHistoryRuntime = {
    boardId: '',
    undo: [],
    redo: []
};
let geneoObjectClipboard = null;

let geneoToolbarResizeObserver = null;

let geneoCanvasRuntime =
    createGeneoCanvasRuntime();
let geneoPaintRuntime = createGeneoPaintRuntime();
let geneoKeyboardBound = false;
let geneoShiftPressed = false;
let geneoCtrlSelectPressed = false;
let geneoCtrlSelectContext = null;
let geneoDrawPanPending = false;
let geneoPointerBound = false;
let geneoImageUploadRequestId = 0;
let geneoImageCropRuntime = null;
let geneoImageLastClick = null;

function geneoNormalizeImageCrop(value)
{
    if (!value || typeof value !== 'object') return null;
    return {
        zoom: geneoNumber(value.zoom, 1, 1, 4),
        x: geneoNumber(value.x, 0, -1, 1),
        y: geneoNumber(value.y, 0, -1, 1)
    };
}

function geneoImageCropMetrics(node, source, crop)
{
    const ratio = source.width / source.height;
    const width = Math.max(node.width, node.height * ratio);
    const height = width / ratio;
    const zoom = crop?.zoom || 1;
    const maxX = Math.max(0, (width * zoom - node.width) / (2 * node.width));
    const maxY = Math.max(0, (height * zoom - node.height) / (2 * node.height));
    return { width, height, maxX, maxY, zoom,
        x: Math.max(-maxX, Math.min(maxX, crop?.x || 0)),
        y: Math.max(-maxY, Math.min(maxY, crop?.y || 0)) };
}

function geneoImageCropStyle(node, source, crop)
{
    const metrics = geneoImageCropMetrics(node, source, crop);
    return `--geneo-crop-width:${metrics.width}px;--geneo-crop-height:${metrics.height}px;--geneo-crop-scaled-width:${metrics.width * metrics.zoom}px;--geneo-crop-scaled-height:${metrics.height * metrics.zoom}px;--geneo-crop-x:${metrics.x * node.width}px;--geneo-crop-y:${metrics.y * node.height}px;--geneo-crop-zoom:${metrics.zoom}`;
}

function geneoRefreshImageCropDom()
{
    const runtime = geneoImageCropRuntime;
    const node = runtime && getGeneographNode(runtime.nodeId);
    if (!node) return;
    const source = resolveGeneographImageSource(node);
    const metrics = geneoImageCropMetrics(node, source, runtime.draft);
    runtime.draft.x = metrics.x;
    runtime.draft.y = metrics.y;
    const style = geneoImageCropStyle(node, source, runtime.draft);
    const element = main.querySelector(`[data-geneo-node="${CSS.escape(node.id)}"]`);
    element?.querySelectorAll('.geneo-image-node-media, .geneo-image-crop-preview, .geneo-image-crop-bounds')
        .forEach(item => item.style.cssText = style);
    geneoPositionImageCropToolbar();
}

function geneoScaleImageCropFromHandle(handle, zoom)
{
    const runtime = geneoImageCropRuntime;
    const node = runtime && getGeneographNode(runtime.nodeId);
    if (!node) return;
    const source = resolveGeneographImageSource(node);
    const metrics = geneoImageCropMetrics(node, source, runtime.draft);
    const nextZoom = geneoNumber(zoom, metrics.zoom, 1, 4);
    const delta = nextZoom - metrics.zoom;
    runtime.draft.zoom = nextZoom;
    runtime.draft.x = metrics.x + (handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0)
        * metrics.width * delta / (2 * node.width);
    runtime.draft.y = metrics.y + (handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0)
        * metrics.height * delta / (2 * node.height);
    geneoRefreshImageCropDom();
}

function geneoFinishImageCrop(apply, { render = true, restoreFocus = true } = {})
{
    const runtime = geneoImageCropRuntime;
    if (!runtime) return;
    const node = getGeneographNode(runtime.nodeId);
    if (apply && node)
    {
        const crop = geneoNormalizeImageCrop(runtime.draft);
        if (JSON.stringify(node.imageCrop || null) !== JSON.stringify(crop))
        {
            geneoPushHistory();
            node.imageCrop = crop;
            const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
            if (scene && typeof GeneoPixiRenderer !== 'undefined')
                GeneoPixiRenderer.markNodesDirty(scene, [node], { invalidateMedia: true });
            touchGeneographBoard();
        }
    }
    geneoImageCropRuntime = null;
    if (render) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    if (restoreFocus) requestAnimationFrame(() => main.querySelector(`[data-geneo-node="${CSS.escape(runtime.nodeId)}"]`)?.focus({ preventScroll: true }));
}

// Why an image cannot be cropped now, or '' when it can. Locking only protects an
// image from moving and resizing, so a locked image can still be cropped.
function geneoImageCropBlocker(node)
{
    const source = resolveGeneographImageSource(node);
    if (!source.available || !source.photo?.src) return geneoText('inspector.cropMissing');
    if (!(source.width > 0 && source.height > 0)) return geneoText('inspector.cropUnknownSize');
    return geneoNodeEffectiveVisible(node) ? '' : geneoText('inspector.cropHidden');
}

function geneoBeginImageCrop(node)
{
    if (geneoImageCropBlocker(node)) return;
    if (geneoImageCropRuntime?.nodeId === node.id)
    {
        main.querySelector('[data-geneo-image-crop-handle="se"]')?.focus({ preventScroll: true });
        return;
    }
    selectGeneographNode(node.id);
    geneoImageCropRuntime = {
        boardId: selectedGeneographBoard().id,
        nodeId: node.id,
        draft: geneoNormalizeImageCrop(node.imageCrop) || { zoom: 1, x: 0, y: 0 },
        initial: geneoNormalizeImageCrop(node.imageCrop) || { zoom: 1, x: 0, y: 0 },
        drag: null
    };
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    // The inspector and the sidebar can start a crop while the image is scrolled out of view.
    const view = main.querySelector('[data-geneo-canvas-viewport]')?.getBoundingClientRect();
    const frame = main.querySelector(`[data-geneo-node="${CSS.escape(node.id)}"]`)?.getBoundingClientRect();
    if (view && frame && (frame.right < view.left || frame.left > view.right || frame.bottom < view.top || frame.top > view.bottom))
        centerGeneographViewportOn({ x: node.x + node.width / 2, y: node.y + node.height / 2 });
    requestAnimationFrame(() => main.querySelector('[data-geneo-image-crop-handle="se"]')?.focus({ preventScroll: true }));
}

function geneoPositionImageCropToolbar()
{
    const toolbar = main.querySelector('[data-geneo-image-crop-toolbar]');
    const bounds = main.querySelector('.geneo-image-crop-bounds');
    const viewport = main.querySelector('[data-geneo-canvas-viewport]');
    const node = toolbar?.closest('[data-geneo-node]');
    if (!toolbar || !bounds || !viewport || !node) return;
    const view = viewport.getBoundingClientRect();
    const photo = bounds.getBoundingClientRect();
    const frame = node.getBoundingClientRect();
    const zoom = Math.max(.03, state.geneoZoom / 100);
    const width = toolbar.offsetWidth * zoom;
    const height = toolbar.offsetHeight * zoom;
    const centerX = Math.max(view.left + 8 + width / 2,
        Math.min(view.right - 8 - width / 2, photo.left + photo.width / 2));
    const below = photo.bottom + 8;
    const above = photo.top - height - 8;
    const top = below + height <= view.bottom - 8 ? below
        : above >= view.top + 8 ? above
            : Math.max(view.top + 8, Math.min(view.bottom - height - 8, below));
    toolbar.style.left = `${(centerX - frame.left) / zoom}px`;
    toolbar.style.top = `${(top - frame.top) / zoom}px`;
    toolbar.style.bottom = 'auto';
    toolbar.style.marginLeft = '0';
}
