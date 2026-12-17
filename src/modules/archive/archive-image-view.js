const archiveImageView = {
    projectId: null, scope: '', files: [], indices: new Map(), index: 0,
    mode: 'fit', zoom: 1, panX: .5, panY: .5, scroll: 0,
    areas: false, expanded: false, stripHidden: false, cache: new Map(),
    dispose: null, token: 0, host: null, geometry: null, hoveredPersonId: null
};

function archiveImagesActive()
{
    return state.activeModule === 'Archive' && state.archiveView !== 'sources' && state.archiveFileLayout === 'images';
}

function archiveImageUnmount()
{
    archiveImageView.dispose?.();
    archiveImageView.dispose = null;
    archiveImageView.hoveredPersonId = null;
    archiveImageView.host = null;
    archiveImageView.token++;
}

function resetArchiveImageSession()
{
    archiveImageUnmount();
    appPerf.archiveMetric('image', 'viewerCacheEvictions', archiveImageView.cache.size);
    archiveImageView.cache.forEach(entry => { entry.cancel?.(); entry.image.onload = null; entry.image.onerror = null; entry.image.src = ''; });
    Object.assign(archiveImageView, {
        projectId: currentProjectId(), scope: '', files: [], indices: new Map(), index: 0,
        mode: 'fit', zoom: 1, panX: .5, panY: .5, scroll: 0,
        areas: false, expanded: false, stripHidden: false, cache: new Map(), geometry: null
    });
    document.body.classList.remove('archive-image-expanded');
    archiveImageRecordCache();
}

function archiveImageSyncLifecycle()
{
    archiveThumbnailLifecycle();
    if (!archiveImagesActive())
    {
        archiveImageUnmount();
        archiveImageView.expanded = false;
        document.body.classList.remove('archive-image-expanded');
    }
    if (archiveImageView.projectId !== currentProjectId()) resetArchiveImageSession();
}

function archiveImageButton(action, labelKey, artwork, extra = '')
{
    const label = archiveText(`imageView.${labelKey}`);
    return `<button type="button" data-av-action="${action}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${extra}>${artwork}</button>`;
}

function renderArchiveImageView(files)
{
    const view = archiveImageView;
    if (view.projectId !== currentProjectId()) resetArchiveImageSession();
    const scope = JSON.stringify([state.archiveView, state.archiveSelectedFolderId, state.archiveSearch,
        state.archiveFileFilters, state.archiveFilterPresentation, state.archiveFilterScopeFolderId]);
    const sameScope = view.scope === scope;
    const oldIds = view.files.map(file => file.id);
    const oldIndex = view.index;
    view.files = files.filter(file => archiveFileKind(file) === 'img');
    view.indices = new Map(view.files.map((file, index) => [file.id, index]));
    view.index = view.indices.get(state.archiveSelectedFileId) ?? 0;
    if (sameScope && !view.indices.has(state.archiveSelectedFileId) && oldIds.length)
    {
        const successor = oldIds.slice(oldIndex).find(id => view.indices.has(id));
        const predecessor = oldIds.slice(0, oldIndex).reverse().find(id => view.indices.has(id));
        view.index = view.indices.get(successor || predecessor) ?? 0;
    }
    if (!sameScope) view.scroll = 0;
    view.scope = scope;
    if (view.files.length)
    {
        state.archiveSelectedFileId = view.files[view.index].id;
        state.archiveSelectedFolderItemId = null;
    }
    if (!view.files.length)
        return `<section class="archive-image-empty"><h2>${escapeHtml(archiveText('imageView.empty'))}</h2><p>${escapeHtml(archiveText('imageView.emptyHint'))}</p><button class="button secondary" type="button" data-archive-file-layout="details">${escapeHtml(archiveText('imageView.switchToDetails'))}</button></section>`;
    return `<section class="archive-image-workspace" aria-label="${escapeHtml(archiveText('imageView.workspace'))}">
        <div class="archive-image-stage" tabindex="0" role="region" aria-label="${escapeHtml(archiveText('imageView.viewer'))}">
          <div data-av-areas hidden aria-hidden="true"></div>
          <span class="media-viewer-region-name" data-av-name data-user-content hidden></span>
          <span class="archive-person-region-highlight is-active" data-av-person-region hidden aria-hidden="true"></span>
          ${archiveImageButton('previous', 'previous', icon.arrow)}${archiveImageButton('next', 'next', icon.arrow)}
          <div class="archive-image-status" data-av-status role="status"></div>
        </div>
        <div class="archive-image-tools">
          <div class="archive-image-zoom-tools">${archiveImageButton('fit', 'fit', icon.imageFit)}${archiveImageButton('width', 'fitWidth', icon.imageFitWidth)}<span class="archive-image-tool-divider"></span>${archiveImageButton('out', 'zoomOut', icon.zoomOut)}<output data-av-zoom>100%</output>${archiveImageButton('in', 'zoomIn', icon.zoomIn)}</div>
          <div class="archive-image-position"><label><span>${escapeHtml(archiveText('imageView.image'))}</span> <input data-av-position type="number" min="1" max="${view.files.length}" value="${view.index + 1}" aria-label="${escapeHtml(archiveText('imageView.imageNumber'))}"></label><span>${escapeHtml(archiveText('imageView.ofTotal', { total: view.files.length.toLocaleString(state.language) }))}</span></div>
          <div class="archive-image-actions">
            ${archiveImageTagTools(view)}
            ${archiveImageButton('details', 'details', icon.info)}${archiveImageButton('strip', 'toggleThumbnails', icon.grid, `aria-expanded="${!view.stripHidden}"`)}${archiveImageButton('expand', 'expand', icon.expand, 'aria-pressed="false"')}</div>
        </div>
        <div class="archive-image-filmstrip" data-av-strip tabindex="0" role="region" aria-label="${escapeHtml(archiveText('imageView.thumbnails'))}" ${view.stripHidden ? 'hidden' : ''}><div data-av-track></div></div>
        <span class="sr-only" data-av-announcement aria-live="polite" aria-atomic="true"></span>
      </section>`;
}

function archiveImageRecordCache()
{
    if (!appPerf.archiveDetailed()) return;
    const view = archiveImageView;
    let decoded = 0;
    for (const { image } of view.cache.values())
        if (image.complete && image.naturalWidth && image.naturalHeight)
            decoded += image.naturalWidth * image.naturalHeight * 4;
    appPerf.archiveMetric('image', 'viewerEntries', view.cache.size);
    appPerf.archiveMetric('image', 'estimatedDecodedBytes', decoded);
}

function archiveImageLoad(file)
{
    const view = archiveImageView;
    const src = archiveImageSource(file);
    const key = `${file.id}:${src}`;
    if (view.cache.has(key))
    {
        appPerf.archiveMetric('image', 'viewerCacheHits', 1);
        return view.cache.get(key).promise;
    }
    appPerf.archiveMetric('image', 'viewerCacheMisses', 1);
    const request = appPerf.archiveTaskBegin('image', 'viewerLoad', file.assetUrl ? 'original'
        : file.previewUrl ? 'preview' : file.src ? 'original' : file.thumbnailUrl ? 'thumbnail' : 'unknown');
    const image = new Image();
    image.decoding = 'async';
    const entry = { image, promise: null, cancel: null };
    entry.promise = new Promise((resolve, reject) =>
    {
        image.onload = () =>
        {
            if (appPerf.archiveTaskValid(request))
            {
                archiveImageRecordCache();
                appPerf.archiveTaskFinish(request, 'completed', image.naturalWidth, image.naturalHeight);
            }
            resolve(image);
        };
        image.onerror = () => { appPerf.archiveTaskFinish(request, 'failed'); reject(new Error('Image unavailable')); };
        entry.cancel = () => { appPerf.archiveTaskFinish(request, 'canceled'); reject(new Error('Image request cancelled')); };
        if (src) image.src = src;
        else { appPerf.archiveTaskFinish(request, 'failed'); reject(new Error('Image unavailable')); }
    });
    // Neighbour failures are represented when that image becomes active.
    entry.promise.catch(() => {});
    view.cache.set(key, entry);
    archiveImageRecordCache();
    return entry.promise;
}

function archiveImageTrimCache()
{
    const view = archiveImageView;
    const keep = new Set(view.files.slice(Math.max(0, view.index - 1), view.index + 2)
        .map(file => `${file.id}:${archiveImageSource(file)}`));
    for (const [key, entry] of view.cache)
    {
        if (keep.has(key)) continue;
        entry.cancel?.();
        entry.image.onload = null;
        entry.image.onerror = null;
        entry.image.src = '';
        view.cache.delete(key);
        appPerf.archiveMetric('image', 'viewerCacheEvictions', 1);
    }
    archiveImageRecordCache();
}

function archiveImageLayout()
{
    const view = archiveImageView;
    const stage = view.host?.querySelector('.archive-image-stage');
    const image = stage?.querySelector('[data-av-image]');
    if (!image || image.hidden || !image.naturalWidth) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const fit = Math.min((width - 24) / image.naturalWidth, (height - 24) / image.naturalHeight);
    const fitWidth = Math.max(1, width - 24) / image.naturalWidth;
    const scale = view.mode === 'fit' ? fit : view.mode === 'width' ? fitWidth : fitWidth * view.zoom;
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    const left = w <= width ? (width - w) / 2 : -(w - width) * view.panX;
    const top = h <= height ? (height - h) / 2 : -(h - height) * view.panY;
    Object.assign(image.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${left}px, ${top}px)` });
    view.geometry = { width, height, w, h, scale, fitWidth, left, top };
    Object.assign(stage.querySelector('[data-av-areas]').style, { width: image.style.width, height: image.style.height, transform: image.style.transform });
    archiveImageHighlight(view.hoveredPersonId);
    view.host.querySelector('[data-av-zoom]').value = `${Math.round(scale * 100)}%`;
    ['fit', 'width'].forEach(mode => view.host.querySelector(`[data-av-action="${mode}"]`)?.setAttribute('aria-pressed', String(view.mode === mode)));
}

function archiveImageTagTools(view)
{
    const button = (action, label, artwork, attrs) =>
        `<button type="button" class="button ghost" data-av-action="${action}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${attrs}>${artwork}<span>${escapeHtml(label)}</span></button>`;
    return button('areas', mediaViewerText('areas'), icon.eye, `aria-pressed="${view.areas}"`)
        + button('tag', mediaViewerText('tagPerson'), icon.plus, 'disabled');
}

function archiveImageAreas()
{
    const { host, files, index, areas } = archiveImageView;
    const layer = host.querySelector('[data-av-areas]');
    const file = files[index];
    layer.hidden = !areas;
    layer.innerHTML = areas ? archiveFilePersonIds(file).map(id => {
        const region = normalizeFaceRegion(file.personRegions?.[id]);
        const person = region && getPerson(id);
        if (!person || person.deleted || person.projectId !== file.projectId) return '';
        return `<span class="media-viewer-region" data-av-person="${escapeHtml(id)}" style="left:${region.x * 100}%;top:${region.y * 100}%;width:${region.width * 100}%;height:${region.height * 100}%"></span>`;
    }).join('') : '';
}

// Keep the existing inspector mounted underneath the temporary tagging surface.
function archiveImageTag()
{
    const { host, files, index, geometry } = archiveImageView;
    if (!geometry || host.querySelector('[data-av-image]').hidden) return;
    const item = archiveMediaViewerItem(files[index]);
    const stage = host.querySelector('.archive-image-stage');
    const shell = host.closest('.archive-image-shell');
    const inspector = shell?.querySelector('.archive-inspector');
    const refresh = item.refreshOwner;
    let changed = false;
    item.refreshOwner = () => { changed = true; };
    openMediaViewer({
        items: [item], start: 'tag',
        dock: {
            initialView: { mode: 'manual', scale: geometry.scale, x: geometry.left, y: geometry.top },
            mount: modal => archiveImageDock(modal, host, stage, inspector, shell)
        },
        onClose()
        {
            // Refresh the inspector and the areas only, so the image itself is never redrawn.
        if (!changed || currentProjectId() !== item.projectId) return;
        if (archiveImagesActive() && archiveImageView.host?.isConnected) archiveImageRefreshFile();
        else refresh();
        }
    });
}

function archiveImageDock(modal, host, stage, inspector, shell)
{
    const layout = () => {
        const bounds = stage.getBoundingClientRect();
        const rail = inspector?.getBoundingClientRect();
        const right = shell?.getBoundingClientRect().right || window.innerWidth;
        const left = rail?.width >= 300 ? rail.left : right - 360;
        const width = Math.min(bounds.width, left - bounds.left);
        const docked = width >= 480 && bounds.height >= 300 && window.innerWidth > BREAKPOINTS.tablet;
        modal.classList.toggle('archive-tag-dock', docked);
        if (!docked) return;
        const tools = host.querySelector('.archive-image-tools').getBoundingClientRect();
        const box = (name, x, y, w, h) => {
            for (const [key, value] of Object.entries({ x, y, w, h }))
                modal.style.setProperty('--' + name + '-' + key, value + 'px');
        };
        box('image', bounds.left, bounds.top, width, tools.bottom - bounds.top);
        box('rail', left, rail?.height ? rail.top : bounds.top, right - left, rail?.height || host.clientHeight);
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(stage);
    if (inspector) observer.observe(inspector);
    window.addEventListener('resize', layout);
    return () => {
        observer.disconnect();
        window.removeEventListener('resize', layout);
    };
}

function archiveImageHighlight(personId)
{
    const view = archiveImageView;
    view.hoveredPersonId = personId;
    const overlay = view.host?.querySelector('[data-av-person-region]');
    if (!overlay) return;
    const file = view.files[view.index];
    const label = view.host.querySelector('[data-av-name]');
    const person = personId && getPerson(personId);
    const region = person && !person.deleted && person.projectId === file?.projectId
        && normalizeFaceRegion(file?.personRegions?.[personId]);
    const image = view.host.querySelector('[data-av-image]');
    if (!personId || !region || !view.geometry || image?.hidden)
    {
        label.hidden = true;
        overlay.hidden = true;
        return;
    }
    const { left, top, w, h } = view.geometry;
    Object.assign(overlay.style, { left: `${left + region.x * w}px`, top: `${top + region.y * h}px`, width: `${region.width * w}px`, height: `${region.height * h}px` });
    overlay.hidden = false;
    const { width, height } = view.geometry;
    const bottom = top + (region.y + region.height) * h;
    const right = left + (region.x + region.width) * w;
    label.hidden = bottom <= 0 || top + region.y * h >= height || right <= 0 || left + region.x * w >= width;
    if (label.hidden) return;
    label.textContent = personDisplayName(person);
    label.style.left = Math.max(4, Math.min(width - 244, left + region.x * w)) + 'px';
    label.style.top = Math.max(4, bottom + 32 <= height ? bottom + 5 : top + region.y * h - 30) + 'px';
}

function archiveImageRenderStrip()
{
    const view = archiveImageView;
    const strip = view.host?.querySelector('[data-av-strip]');
    if (!strip || strip.hidden) return;
    const track = strip.querySelector('[data-av-track]');
    const slot = 88;
    track.style.width = `${view.files.length * slot}px`;
    const start = Math.max(0, Math.floor(strip.scrollLeft / slot) - 3);
    const end = Math.min(view.files.length, Math.ceil((strip.scrollLeft + strip.clientWidth) / slot) + 3);
    const focused = document.activeElement?.closest('[data-av-index]');
    const focusedIndex = focused && track.contains(focused) ? Number(focused.dataset.avIndex) : -1;
    const desired = new Set(Array.from({ length: end - start }, (_, index) => index + start));
    if (focusedIndex >= 0) desired.add(focusedIndex);
    track.querySelectorAll('[data-av-index]').forEach(button =>
    {
        if (!desired.has(Number(button.dataset.avIndex)))
        {
            archiveThumbnailForget(button);
            button.remove();
        }
    });
    for (const index of desired)
    {
        const file = view.files[index];
        if (!file) continue;
        let button = track.querySelector(`[data-av-index="${index}"]`);
        if (!button)
        {
            button = document.createElement('button');
            button.type = 'button';
            button.dataset.avIndex = index;
            button.style.left = `${index * slot}px`;
            button.innerHTML = `${icon.image}<span>${index + 1}</span>`;
            track.appendChild(button);
            archiveThumbnailTrack(button, file, 'image');
        }
        button.title = file.name || archiveText('imageView.image');
        button.setAttribute('aria-label', archiveText('imageView.thumbnailLabel', { index: index + 1, name: file.name || '' }));
        button.setAttribute('aria-current', String(index === view.index));
        button.tabIndex = index === view.index ? 0 : -1;
    }
}

function archiveImageRevealThumbnail()
{
    const view = archiveImageView;
    const strip = view.host?.querySelector('[data-av-strip]');
    if (!strip || strip.hidden) return;
    const left = view.index * 88;
    if (left < strip.scrollLeft || left + 88 > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = Math.max(0, left - (strip.clientWidth - 88) / 2);
    view.scroll = strip.scrollLeft;
    archiveImageRenderStrip();
}

async function archiveImageShow()
{
    const view = archiveImageView;
    const host = view.host;
    if (!host) return;
    const file = view.files[view.index];
    if (!file) return;
    const token = ++view.token;
    const image = host.querySelector('[data-av-image]');
    const status = host.querySelector('[data-av-status]');
    image.hidden = true;
    host.querySelector('[data-av-areas]').hidden = true;
    host.querySelector('[data-av-action="tag"]').disabled = true;
    archiveImageHighlight(null);
    status.textContent = archiveText('imageView.loading');
    status.hidden = false;
    host.querySelector('[data-av-position]').value = view.index + 1;
    host.querySelector('[data-av-action="previous"]').disabled = view.index === 0;
    host.querySelector('[data-av-action="next"]').disabled = view.index === view.files.length - 1;
    host.querySelector('[data-av-announcement]').textContent = archiveText('imageView.announcement', { index: view.index + 1, total: view.files.length, name: file.name });
    archiveImageRevealThumbnail();
    archiveImageTrimCache();
    for (const neighbour of [view.files[view.index - 1], view.files[view.index + 1]].filter(Boolean))
        archiveImageLoad(neighbour).catch(() => {});
    try
    {
        const loaded = await archiveImageLoad(file);
        if (token !== view.token || !host.isConnected) return;
        image.src = loaded.src;
        image.alt = file.name || archiveText('imageView.image');
        const decode = appPerf.archiveTaskBegin('image', 'decode', file.assetUrl ? 'original'
            : file.previewUrl ? 'preview' : file.src ? 'original' : file.thumbnailUrl ? 'thumbnail' : 'unknown');
        if (decode) await image.decode().then(() => appPerf.archiveTaskFinish(decode, token === view.token && host.isConnected ? 'completed' : 'canceled',
            image.naturalWidth, image.naturalHeight), () => appPerf.archiveTaskFinish(decode,
            token === view.token && host.isConnected ? 'failed' : 'canceled'));
        else await image.decode().catch(() => {});
        if (token !== view.token || !host.isConnected) return;
        image.hidden = false;
        host.querySelector('[data-av-action="tag"]').disabled = false;
        archiveImageAreas();
        status.hidden = true;
        archiveImageLayout();

    }
    catch (_)
    {
        if (token !== view.token || !host.isConnected) return;
        status.innerHTML = `<p>${escapeHtml(archiveText('imageView.loadFailed'))}</p><button type="button" class="button secondary" data-av-action="retry">${escapeHtml(archiveText('imageView.retry'))}</button>`;
    }
}

function archiveImageNavigate(index, focusThumbnail = false, focusViewer = false)
{
    const view = archiveImageView;
    if (!Number.isInteger(index) || index < 0 || index >= view.files.length || index === view.index) return;
    const id = view.files[index].id;
    const currentIndex = view.indices.get(id);
    if (currentIndex === undefined || !archiveFileById(id)) return;
    archiveDiagnosticRun('selection', () =>
    {
        view.index = currentIndex;
        state.archiveSelectedFileId = id;
        state.archiveSelectedFolderItemId = null;
        archiveImageRenderInspector();
        const restoreViewerFocus = focusViewer || Boolean(document.activeElement?.matches('.archive-image-stage > button'));
        archiveImageShow();
        if (restoreViewerFocus) view.host?.querySelector('.archive-image-stage')?.focus({ preventScroll: true });
        if (focusThumbnail) view.host?.querySelector(`[data-av-index="${view.index}"]`)?.focus({ preventScroll: true });
        archiveDiagnosticMounted(appPerf.currentDetailed('Archive'), view.host);
        appNavigationObserve();
    }, 'partial');
}

// Replaces only the inspector for the open image; the image view stays mounted.
function archiveImageRenderInspector()
{
    const view = archiveImageView;
    const inspector = main.querySelector('.archive-inspector');
    if (!inspector || !view.files[view.index]) return;
    const scroll = inspector.querySelector('.archive-inspector-scroll')?.scrollTop || 0;
    const trace = appPerf.currentDetailed('Archive');
    const markup = archiveDiagnosticMeasure(trace, 'inspector', () => renderArchiveFileInspector(view.files[view.index]));
    archiveDiagnosticMeasure(trace, 'domReplace', () => { inspector.outerHTML = markup; });
    const next = main.querySelector('.archive-inspector');
    archiveDiagnosticMeasure(trace, 'binding', () => bindArchiveControls(next));
    next.querySelector('.archive-inspector-scroll').scrollTop = scroll;
}

// After tagging, the open image's people and areas changed but the image did not.
function archiveImageRefreshFile()
{
    const view = archiveImageView;
    archiveImageRenderInspector();
    if (!view.host.querySelector('[data-av-image]').hidden) archiveImageAreas();
    archiveImageHighlight(null);
}

function archiveImageSetExpanded(expanded)
{
    archiveImageView.expanded = expanded;
    document.body.classList.toggle('archive-image-expanded', expanded);
    const button = archiveImageView.host?.querySelector('[data-av-action="expand"]');
    button?.setAttribute('aria-pressed', String(expanded));
    const label = archiveText(expanded ? 'imageView.restore' : 'imageView.expand');
    button?.setAttribute('aria-label', label);
    if (button) button.title = label;
    requestAnimationFrame(() => { archiveImageLayout(); archiveImageRevealThumbnail(); });
}

function mountArchiveImageView()
{
    archiveImageSyncLifecycle();
    const view = archiveImageView;
    const host = main.querySelector('.archive-image-workspace');
    if (!host) return;
    view.host = host;
    const strip = host.querySelector('[data-av-strip]');
    const stage = host.querySelector('.archive-image-stage');
    const image = document.createElement('img');
    image.dataset.avImage = '';
    image.alt = '';
    image.draggable = false;
    image.hidden = true;
    stage.prepend(image);
    archiveImageRenderStrip();
    strip.scrollLeft = view.scroll;
    strip.addEventListener('scroll', () => archiveDiagnosticCoalesced('scroll', () =>
    {
        view.scroll = strip.scrollLeft;
        archiveImageRenderStrip();
        archiveDiagnosticMounted(appPerf.currentDetailed('Archive'), host);
    }), { passive: true });
    host.addEventListener('click', event =>
    {
        const thumb = event.target.closest('[data-av-index]');
        if (thumb) { archiveImageNavigate(Number(thumb.dataset.avIndex)); return; }
        const action = event.target.closest('[data-av-action]')?.dataset.avAction;
        if (action === 'tag') archiveImageTag();
        if (action === 'areas')
        {
            archiveImageHighlight(null);
            view.areas = !view.areas;
            host.querySelector('[data-av-action="areas"]').setAttribute('aria-pressed', String(view.areas));
            if (!stage.querySelector('[data-av-image]').hidden) archiveImageAreas();
        }
        if (action === 'previous') archiveImageNavigate(view.index - 1, false, true);
        if (action === 'next') archiveImageNavigate(view.index + 1, false, true);
        if (action === 'fit' || action === 'width')
        {
            view.mode = action;
            view.panX = .5;
            view.panY = action === 'width' ? 0 : .5;
            archiveImageLayout();
        }
        if (action === 'in' || action === 'out') zoomBy(action === 'in' ? 1.25 : .8);
        if (action === 'expand') archiveImageSetExpanded(!view.expanded);
        if (action === 'details') openMobileSurface('details');
        if (action === 'strip')
        {
            view.stripHidden = !view.stripHidden;
            strip.hidden = view.stripHidden;
            host.querySelector('[data-av-action="strip"]').setAttribute('aria-expanded', String(!view.stripHidden));
            archiveImageRevealThumbnail();
        }
        if (action === 'retry')
        {
            const file = view.files[view.index];
            view.cache.delete(`${file.id}:${archiveImageSource(file)}`);
            archiveImageShow();
        }
    });
    const position = host.querySelector('[data-av-position]');
    const commitPosition = () =>
    {
        const value = Number(position.value);
        if (Number.isInteger(value) && value >= 1 && value <= view.files.length) archiveImageNavigate(value - 1);
        position.value = view.index + 1;
    };
    position.addEventListener('change', commitPosition);
    position.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); commitPosition(); } });
    function zoomBy(factor, anchor = null)
    {
        const geometry = view.geometry;
        if (!geometry) return;
        const point = anchor || { x: geometry.width / 2, y: geometry.height / 2 };
        const imageX = (point.x - geometry.left) / geometry.w;
        const imageY = (point.y - geometry.top) / geometry.h;
        view.zoom = Math.max(.1, Math.min(8, (view.mode === 'manual' ? view.zoom : geometry.scale / geometry.fitWidth) * factor));
        view.mode = 'manual';
        const ratio = geometry.fitWidth * view.zoom / geometry.scale;
        const w = geometry.w * ratio;
        const h = geometry.h * ratio;
        view.panX = Math.max(0, Math.min(1, (imageX * w - point.x) / Math.max(1, w - geometry.width)));
        view.panY = Math.max(0, Math.min(1, (imageY * h - point.y) / Math.max(1, h - geometry.height)));
        archiveImageLayout();
    }
    const pointers = new Map();
    let drag = null;
    stage.addEventListener('pointerover', event => {
        const area = event.target.closest('[data-av-person]');
        if (area) archiveImageHighlight(area.dataset.avPerson);
    });
    stage.addEventListener('pointerout', event => {
        if (event.target.closest('[data-av-person]')) archiveImageHighlight(null);
    });
    stage.addEventListener('pointerdown', event =>
    {
        if (event.button !== 0 || !view.geometry || event.target.closest('button')) return;
        stage.setPointerCapture(event.pointerId);
        stage.focus({ preventScroll: true });
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        drag = { x: event.clientX, y: event.clientY, panX: view.panX, panY: view.panY };
        if (pointers.size === 2)
        {
            const [a, b] = [...pointers.values()];
            drag = { ...drag, distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.geometry.scale / view.geometry.fitWidth };
        }
    });
    stage.addEventListener('pointermove', event =>
    {
        if (!pointers.has(event.pointerId) || !drag) return;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.size === 2 && drag.distance)
        {
            const [a, b] = [...pointers.values()];
            view.mode = 'manual';
            view.zoom = Math.max(.1, Math.min(8, drag.zoom * Math.hypot(a.x - b.x, a.y - b.y) / drag.distance));
        }
        else
        {
            const { w, h, width, height } = view.geometry;
            view.panX = Math.max(0, Math.min(1, drag.panX - (event.clientX - drag.x) / Math.max(1, w - width)));
            view.panY = Math.max(0, Math.min(1, drag.panY - (event.clientY - drag.y) / Math.max(1, h - height)));
        }
        archiveImageLayout();
    });
    const end = event => { pointers.delete(event.pointerId); drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', event =>
    {
        if (event.target.closest('button') || !view.geometry || image.hidden || modalBackdrop.classList.contains('open')) return;
        event.preventDefault();
        const bounds = stage.getBoundingClientRect();
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1);
        zoomBy(Math.exp(-Math.max(-200, Math.min(200, delta)) * .002), { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    }, { passive: false });
    const observer = new ResizeObserver(() => archiveDiagnosticCoalesced('resize', () =>
    {
        archiveImageLayout(); archiveImageRenderStrip();
        archiveDiagnosticMounted(appPerf.currentDetailed('Archive'), host);
    }));
    observer.observe(stage);
    observer.observe(strip);
    view.dispose = () => observer.disconnect();
    archiveImageSetExpanded(view.expanded);
    archiveImageShow();
}

document.addEventListener('keydown', event =>
{
    if (event.key !== 'Escape' || !archiveImagesActive() || !archiveImageView.expanded
        || modalBackdrop.classList.contains('open') || document.querySelector('.common-menu, .dropdown-menu')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    archiveImageSetExpanded(false);
    archiveImageView.host?.querySelector('[data-av-action="expand"]')?.focus({ preventScroll: true });
}, true);
