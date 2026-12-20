// One read-only image preview with zoom (#1082): a header with optional title and date, a
// fitted image with Zoom out, Fit and Zoom in, and the caller's content below. The
// Resource Picker and the full record viewer use it; editors and tagging viewers keep
// their own media viewer.
const mediaZoomPreviewStep = 1.25;
const mediaZoomPreviewMinimum = 0.1;
const mediaZoomPreviewMaximum = 4;

// html holds one image frame: an element whose only image is the photo, or a
// missing-image fallback. The title is left out where the host already shows it.
function renderMediaZoomPreview(html, { title = '', meta = '' } = {})
{
    const text = key => escapeHtml(i18nT(`shared:mediaPicker.${key}`));
    return `<section class="media-zoom-preview"${title ? ` aria-label="${escapeHtml(title)}"` : ''}>
        <header class="media-zoom-preview-header"><div class="media-zoom-preview-identity">${title ? `<h3 data-user-content>${escapeHtml(title)}</h3>` : ''}${meta ? `<p>${escapeHtml(meta)}</p>` : ''}</div>
        <div class="media-zoom-preview-tools" role="toolbar" aria-label="${text('zoom')}">
            <button type="button" class="control-icon-button" data-media-zoom="out" aria-label="${text('zoomOut')}" title="${text('zoomOut')}">${icon.zoomOut}</button>
            <button type="button" class="button secondary" data-media-zoom="fit">${text('fit')}</button>
            <button type="button" class="control-icon-button" data-media-zoom="in" aria-label="${text('zoomIn')}" title="${text('zoomIn')}">${icon.zoomIn}</button>
        </div></header>
        <div class="media-zoom-preview-stage" data-media-zoom-stage>${html}</div>
    </section>`;
}

// The zoom that follows a button press. scale is the image's size against its natural
// size, or null at Fit; fit is the scale Fit shows. Zooming starts from what is shown.
function mediaZoomPreviewNextScale(action, scale, fit)
{
    if (action === 'fit') return null;
    const shown = scale ?? fit;
    const next = action === 'in' ? shown * mediaZoomPreviewStep : shown / mediaZoomPreviewStep;
    return Math.min(mediaZoomPreviewMaximum, Math.max(Math.min(mediaZoomPreviewMinimum, fit), next));
}

// Sizes the frame in pixels: a percentage height inside the stage's grid resolves
// against the image itself, which overflowed and cut the photo off (#1082). A zoomed
// image larger than the stage grows the frame, so the stage scrolls over all of it.
// Each render binds a new preview, so a new record starts at Fit; the observer stops
// with the stage it watches.
function bindMediaZoomPreview(root)
{
    const stage = root.querySelector('[data-media-zoom-stage]');
    const image = stage?.querySelector('img');
    if (!image) return;
    const frame = image.parentElement;
    Object.assign(frame.style, { position: 'relative', display: 'grid', placeItems: 'center', overflow: 'visible' });
    Object.assign(image.style, { position: 'static', objectFit: 'contain', transform: 'none' });
    let scale = null;
    const fitScale = () => image.naturalWidth && image.naturalHeight
        ? Math.min(1, stage.clientWidth / image.naturalWidth, stage.clientHeight / image.naturalHeight)
        : 1;
    const update = () =>
    {
        if (!stage.isConnected) return;
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        const zoomed = scale !== null && image.naturalWidth > 0;
        const imageWidth = zoomed ? image.naturalWidth * scale : 0;
        const imageHeight = zoomed ? image.naturalHeight * scale : 0;
        Object.assign(image.style, {
            width: zoomed ? `${imageWidth}px` : 'auto',
            height: zoomed ? `${imageHeight}px` : 'auto',
            maxWidth: zoomed ? 'none' : `${width}px`,
            maxHeight: zoomed ? 'none' : `${height}px`
        });
        frame.style.width = `${Math.max(width, imageWidth)}px`;
        frame.style.height = `${Math.max(height, imageHeight)}px`;
    };
    image.addEventListener('load', update);
    new ResizeObserver(update).observe(stage);
    root.querySelectorAll('[data-media-zoom]').forEach(button => button.addEventListener('click', () =>
    {
        scale = mediaZoomPreviewNextScale(button.dataset.mediaZoom, scale, fitScale());
        update();
    }));
    update();
}
