function openPhotoLightbox(photoId)
{
    openPhotoPeopleModal(photoId, { mode: 'preview' });
}

let albumsShowMarkedAreas = true;
let albumsPhotoEscapeCleanup = null;

function openPhotoPeopleModal(photoId, options = {})
{
    openUnifiedImagePeopleModal(photoId, options);
}

function albumTagPeopleSearch(projectId)
{
    const context = acquireProjectReadModel(projectId);
    return context.read('people:album-tag-search', ['people', 'places'], () =>
        projectPeopleIndex(context).eligible.map(person =>
        {
            const name = connectPersonName(person);
            return { person, name, display: peopleDisplayPersonName(person), normalized: normalizePersonSearch(name),
                parts: [person.names?.first, person.names?.middle, person.names?.last, person.names?.maiden].filter(Boolean).map(normalizePersonSearch),
                birth: getPlaceEventDisplay(person.birth), death: getPlaceEventDisplay(person.death) };
        }), [state.language]);
}

function albumTagPhotoScores(photo, selectedIds, archiveMode)
{
    const context = acquireProjectReadModel(photo.projectId);
    const photos = context.read('albums:tag-memberships', ['media', 'albums'], id => getProjectPhotos(id).map(item =>
        ({ id: item.id, albums: item.albumIds || [], people: new Set(item.personIds || []) })));
    const counts = new Map(), suggestions = new Map();
    const albums = new Set(photo.albumIds || []);
    for (const item of photos)
    {
        const relevant = !archiveMode && item.id !== photo.id;
        const shared = relevant && item.albums.some(id => albums.has(id));
        const coTagged = relevant && [...item.people].some(id => selectedIds.has(id));
        for (const id of item.people)
        {
            counts.set(id, (counts.get(id) || 0) + 1);
            if (relevant) suggestions.set(id, (suggestions.get(id) || 0) + 1 + (shared ? 100 : 0) + (coTagged ? 1000 : 0));
        }
    }
    return { counts, suggestions };
}

function rankAlbumTagCandidates(photo, selectedIds, archiveMode, query)
{
    const tokens = personSearchTokens(query);
    const text = tokens.join(' ');
    const entries = albumTagPeopleSearch(photo.projectId);
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    if (trace) appPerf.count(trace, 'recordsScanned', entries.length);
    const { counts, suggestions } = albumTagPhotoScores(photo, selectedIds, archiveMode);
    const ranked = [];
    const place = String(photoDisplayPlace(photo) || '').toLowerCase();
    for (const entry of entries)
    {
        const { person, name, normalized, parts, birth, death } = entry;
        if (selectedIds.has(person.id)) continue;
        let score;
        if (tokens.length)
        {
            entry.haystack ??= personSearchHaystack(person, [name, entry.display, albumPhotoPersonDates(person), birth, death]);
            if (!personSearchMatches(tokens, entry.haystack)) continue;
            const match = normalized === text ? 500 : normalized.startsWith(text) ? 400
                : parts.some(part => part.startsWith(text)) ? 300 : normalized.includes(text) ? 200 : 100;
            score = match + Math.min(counts.get(person.id) || 0, 50);
        }
        else
        {
            score = (suggestions.get(person.id) || 0)
                + (place && [birth, death].some(value => String(value).toLowerCase() === place) ? 50 : 0);
        }
        ranked.push({ person, name, score });
    }
    ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return ranked.map(item => item.person);
}
function albumTagCandidateResults(photo, selectedIds, archiveMode, query)
{
    const ranked = rankAlbumTagCandidates(photo, selectedIds, archiveMode, query);
    return { shown: ranked.slice(0, query.trim() ? 50 : 20), total: ranked.length };
}

function openUnifiedImagePeopleModal(photoId, { mode = 'tag', activePersonId = null, archiveFile = null, imageSrc = null, onClose = null } = {})
{
    const entryFocus = document.activeElement;
    const sidebarTrigger = entryFocus?.matches('#albumsTagPeople') ? '#albumsTagPeople'
        : entryFocus?.matches('[data-archive-add-file-person]') ? '[data-archive-add-file-person]' : '';
    albumsPhotoEscapeCleanup?.();
    albumsPhotoEscapeCleanup = null;
    const archiveMode = Boolean(archiveFile);
    const photo = archiveMode ? {
        id: archiveFile.id,
        projectId: archiveFile.projectId,
        personIds: archiveFile.linkedPersonIds || [],
        personRegions: archiveFile.personRegions || {},
        src: imageSrc || archiveImageSource(archiveFile),
        title: archiveFileDisplayField(archiveFile, 'name'),
        caption: archiveFileDisplayField(archiveFile, 'description') || ''
    } : getPhoto(
        photoId,
        {
            projectId: currentProjectId()
        }
    );

    if (!photo) return;
    const photoTitle = (archiveMode ? photo.title : photoDisplayTitle(photo)) || albumsText('photo.untitled');
    const photoCaption = archiveMode ? photo.caption : photoDisplayField(photo, 'caption');

    const savePeople = ids => {
        if (currentProjectId() !== photo.projectId) return false;
        if (archiveMode) return setArchiveFileConnectionIds(photo.id, 'person', ids);
        return setPhotoPersonIds(photo.id, ids, { rerender: false });
    };
    const saveRegion = (personId, region) => {
        if (currentProjectId() !== photo.projectId) return false;
        if (archiveMode) {
            const file = archiveFileById(photo.id);
            if (!file) return false;
            const next = { ...(file.personRegions || {}) };
            if (region) next[personId] = region;
            else delete next[personId];
            file.personRegions = next;
            markPrototypeSessionEdited(file.projectId, ['archive'], { placeReferences: false });
            return true;
        }
        return setPhotoPersonRegion(photo, personId, region);
    };
    const refreshOwner = () => archiveMode ? renderArchivePreservingFileInspectorScroll()
        : state.activeModule === 'Albums' ? renderAlbumsPreserveViewport({ reuseGrid: true, refreshPhotoId: photo.id }) : render();
    const markedAreasVisible = () => archiveMode ? archiveShowMarkedAreas : albumsShowMarkedAreas;

    const selectedIds = new Set(
        [
            ...new Set(
                photo.personIds || []
            )
        ].filter(personId =>
            getPerson(personId)?.projectId
            === photo.projectId
        )
    );

    const regions = { ...(photo.personRegions || {}) };
    let activeRegionPersonId = selectedIds.has(activePersonId)
        ? activePersonId
        : null;

    let query = '';
    let modalMode = activeRegionPersonId ? 'preview' : mode;
    let taggingReturn = modalMode === 'tag' ? 'close' : 'preview';
    let highlightedPersonId = null;
    let imageLoadError = false;

    const personName = person => personDisplayName(person);

    openModal(`
        <div
          class="
            modal
            photo-people-modal
            albums-tag-people-modal
            albums-lightbox-modal
            ${archiveMode ? 'archive-unified-image-modal' : ''}
          "

          role="dialog"
          aria-modal="true"
          aria-labelledby="
            photoPeopleTitle
          ">

          <div class="modal-header">
            <div>
              <h2 id="photoPeopleTitle" data-user-content>${escapeHtml(photoTitle)}</h2>
              <p>${escapeHtml(archiveMode ? albumsText('lightbox.image') : formatPhotoDate(photo))}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(albumsText('lightbox.close'))}">
              ${icon.close}
            </button>
          </div>

          <div
            class="
              photo-people-body
            ">
            <div class="photo-people-sidebar">
            <section class="albums-unified-preview" data-albums-preview-panel></section>
            <div class="photo-people-search-head"><h3>${escapeHtml(albumsText('lightbox.tagPerson'))}</h3></div>
            <div
              class="
                field
                photo-people-search-field
              ">
              <div
                class="search-input app-search-field">
                ${icon.search}

                <input
                  id="photoPeopleSearch"
                  type="search"
                  data-photo-people-search aria-label="${escapeHtml(albumsText('lightbox.searchPeople'))}" placeholder="${escapeHtml(albumsText('lightbox.searchPeoplePlaceholder'))}" autocomplete="off">
              </div>
            </div>

            <section
              class="
                photo-people-results-panel
              ">

              <div
                class="
                  photo-people-results-head
                ">
                <strong
                  data-photo-people-results-title>
                </strong>
                <span data-photo-people-results-status role="status"></span>

              </div>

              <div
                class="
                  photo-people-results
                "
                data-photo-people-choices>
              </div>
            </section>
            </div>

            <section class="photo-people-workspace" aria-label="${escapeHtml(albumsText('lightbox.workspace'))}">
              <div class="photo-people-region-panel" data-photo-people-region-panel></div>
              <div class="albums-unified-preview-stage" data-albums-preview-stage></div>
              ${archiveMode && !photoCaption ? '' : photoCaption ? `<p class="albums-lightbox-caption" data-user-content>${escapeHtml(photoCaption)}</p>` : `<p class="albums-lightbox-caption">${escapeHtml(albumsText('lightbox.noCaption'))}</p>`}
            </section>
          </div>

          <div
            class="
              modal-footer
              photo-people-footer
            ">

            <button type="button" class="button secondary albums-full-preview" data-albums-full-preview>${escapeHtml(albumsText('lightbox.backToPhoto'))}</button>
            <div class="albums-preview-footer-tools">
              <button type="button" class="button primary albums-lightbox-tag" data-lightbox-tag>${icon.plus}<span>${escapeHtml(albumsText(archiveMode ? 'lightbox.tagPersonAction' : 'lightbox.tagPeople'))}</span></button>
              <label class="albums-marked-toggle"><input type="checkbox" data-albums-show-marked ${markedAreasVisible() ? 'checked' : ''}><span>${escapeHtml(albumsText('lightbox.showMarkedAreas'))}</span></label>
            </div>
            <div
              class="
                photo-people-footer-actions
              ">
              <button type="button" class="button secondary albums-search-cancel" data-albums-search-back>${escapeHtml(i18nT('common:actions.cancel'))}</button>
              <button type="button" class="button secondary albums-preview-done" data-close>${escapeHtml(i18nT('shared:picker.done'))}</button>
            </div>
          </div>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.photo-people-modal'
        );

    if (!modal) return;

    const imageView = { zoom: 1, x: 0, y: 0, drawing: false, space: false, pointers: new Map(), drag: null, regionDrag: null };
    const zoomOut = i18nT('shared:mediaPicker.zoomOut');
    const zoomIn = i18nT('shared:mediaPicker.zoomIn');
    const fitImage = albumsText('lightbox.fitImage');
    const viewTools = `<div class="photo-image-tools" role="toolbar" aria-label="${escapeHtml(albumsText('lightbox.imageView'))}">
        <button type="button" data-image-zoom-out title="${escapeHtml(zoomOut)}" aria-label="${escapeHtml(zoomOut)}">${icon.zoomOut}</button>
        <output data-image-zoom aria-live="polite">100%</output>
        <button type="button" data-image-zoom-in title="${escapeHtml(zoomIn)}" aria-label="${escapeHtml(zoomIn)}">${icon.zoomIn}</button>
        <button type="button" data-image-fit title="${escapeHtml(fitImage)}" aria-label="${escapeHtml(fitImage)}">${escapeHtml(i18nT('shared:mediaPicker.fit'))}</button>
    </div>`;
    const imageViewport = () => modal.querySelector('[data-image-viewport]');
    const imagePoint = (clientX, clientY) => {
        const rect = imageViewport()?.querySelector('[data-image-surface]')?.getBoundingClientRect();
        return rect?.width && rect?.height ? { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height } : null;
    };
    const imagePixel = () => {
        const image = imageViewport()?.querySelector('[data-image-surface] img');
        return { width: 1 / Math.max(1, image?.naturalWidth || 1), height: 1 / Math.max(1, image?.naturalHeight || 1) };
    };
    const projectImageRegions = () => {
        const viewport = imageViewport();
        const rect = viewport?.querySelector('[data-image-surface]')?.getBoundingClientRect();
        if (!rect) return;
        const bounds = viewport.getBoundingClientRect();
        viewport.querySelectorAll('[data-image-region]').forEach(box => {
            const id = box.dataset.imageRegion;
            const region = normalizeFaceRegion(regions[id]);
            if (!region) { box.hidden = true; return; }
            box.hidden = false;
            Object.assign(box.style, {
                left: `${rect.left - bounds.left + region.x * rect.width}px`,
                top: `${rect.top - bounds.top + region.y * rect.height}px`,
                width: `${region.width * rect.width}px`,
                height: `${region.height * rect.height}px`
            });
            const label = box.querySelector('.face-region-name, .albums-lightbox-face-name');
            if (label) {
                label.style.left = '0px';
                const display = label.style.display;
                const visibility = label.style.visibility;
                label.style.display = 'block';
                label.style.visibility = 'hidden';
                const labelWidth = label.getBoundingClientRect().width;
                label.style.display = display;
                label.style.visibility = visibility;
                const left = rect.left - bounds.left + region.x * rect.width;
                const top = rect.top - bounds.top + (region.y + region.height) * rect.height;
                label.style.left = `${Math.max(-left + 4, Math.min(0, bounds.width - left - labelWidth - 4))}px`;
                box.classList.toggle('label-above', top + 42 > bounds.height);
            }
            const handle = box.querySelector('[data-face-region-resize]');
            if (handle) {
                const left = rect.left - bounds.left + (region.x + region.width) * rect.width;
                const top = rect.top - bounds.top + (region.y + region.height) * rect.height;
                handle.style.left = `${left + 34 <= bounds.width ? region.width * rect.width + 6 : -34}px`;
                handle.style.top = `${top + 34 <= bounds.height ? region.height * rect.height + 6 : -34}px`;
            }
        });
    };
    const syncImageMode = () => {
        const viewport = imageViewport();
        if (!viewport) return;
        viewport.classList.toggle('is-panning', imageView.space || (imageView.zoom > 1 && !imageView.drawing));
        viewport.classList.toggle('is-drawing', imageView.drawing);
        const mark = modal.querySelector('[data-photo-people-add-region]');
        if (mark) mark.setAttribute('aria-pressed', String(imageView.drawing));
    };
    const syncImageView = () => {
        const viewport = imageViewport();
        const surface = viewport?.querySelector('[data-image-surface]');
        const image = surface?.querySelector('img');
        if (!image?.naturalWidth || !image.naturalHeight) return;
        const bounds = viewport.getBoundingClientRect();
        const fit = Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
        if (!Number.isFinite(fit) || fit <= 0) return;
        const width = image.naturalWidth * fit;
        const height = image.naturalHeight * fit;
        imageView.x = Math.max(-Math.max(0, (width * imageView.zoom - bounds.width) / 2), Math.min(Math.max(0, (width * imageView.zoom - bounds.width) / 2), imageView.x));
        imageView.y = Math.max(-Math.max(0, (height * imageView.zoom - bounds.height) / 2), Math.min(Math.max(0, (height * imageView.zoom - bounds.height) / 2), imageView.y));
        surface.style.width = `${width}px`;
        surface.style.height = `${height}px`;
        surface.style.transform = `translate(-50%, -50%) translate(${imageView.x}px, ${imageView.y}px) scale(${imageView.zoom})`;
        modal.querySelector('[data-image-zoom]').textContent = `${Math.round(imageView.zoom * 100)}%`;
        syncImageMode();
        projectImageRegions();
    };
    const zoomImage = (next, clientX, clientY) => {
        const viewport = imageViewport();
        if (!viewport) return;
        const bounds = viewport.getBoundingClientRect();
        const zoom = Math.max(1, Math.min(8, next));
        const cx = clientX - bounds.left - bounds.width / 2;
        const cy = clientY - bounds.top - bounds.height / 2;
        const ratio = zoom / imageView.zoom;
        imageView.x = cx - (cx - imageView.x) * ratio;
        imageView.y = cy - (cy - imageView.y) * ratio;
        imageView.zoom = zoom;
        if (zoom === 1) { imageView.x = imageView.y = 0; imageView.drawing = false; }
        syncImageView();
    };
    const fitImageView = () => { imageView.zoom = 1; imageView.x = imageView.y = 0; imageView.drawing = false; syncImageView(); };
    const viewResize = new ResizeObserver(syncImageView);
    const bindImageView = () => {
        const viewport = imageViewport();
        if (!viewport) return;
        viewResize.disconnect();
        viewResize.observe(viewport);
        const image = viewport.querySelector('img');
        if (image?.complete) syncImageView();
        else image?.addEventListener('load', syncImageView, { once: true });
    };
    modal.addEventListener('wheel', event => {
        if (!event.target.closest('[data-image-viewport]')) return;
        event.preventDefault();
        if (imageView.regionDrag) return;
        zoomImage(imageView.zoom * Math.exp(-event.deltaY * 0.002), event.clientX, event.clientY);
    }, { passive: false });
    modal.addEventListener('pointerdown', event => {
        const viewport = event.target.closest('[data-image-viewport]');
        if (!viewport || event.target.closest('.photo-image-tools')) return;
        if (event.pointerType === 'touch') {
            imageView.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (imageView.pointers.size === 2) {
                const firstId = [...imageView.pointers.keys()][0];
                if (imageView.regionDrag) {
                    const previous = imageView.regionDrag.previous;
                    if (previous) regions[activeRegionPersonId] = previous;
                    else delete regions[activeRegionPersonId];
                    imageView.regionDrag = null;
                    imageView.drawing = false;
                    projectImageRegions();
                    syncImageMode();
                }
                const points = [...imageView.pointers.values()];
                imageView.pinch = { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom: imageView.zoom };
            }
        }
        const activeBox = event.target.closest('[data-face-region-box]');
        const otherBox = event.target.closest('[data-face-region-other], [data-lightbox-face]');
        const forcePan = event.button === 1 || imageView.space || imageView.pointers.size > 1;
        const canEdit = modalMode === 'preview' && selectedIds.has(activeRegionPersonId);
        if (!forcePan && canEdit && !otherBox && (activeBox || imageView.zoom === 1 || imageView.drawing)) {
            const point = imagePoint(event.clientX, event.clientY);
            if (!point) return;
            const current = normalizeFaceRegion(regions[activeRegionPersonId]);
            const mode = event.target.closest('[data-face-region-resize]') ? 'resize' : activeBox ? 'move' : 'draw';
            imageView.regionDrag = { id: event.pointerId, mode, point, start: current, previous: current, moved: false };
            if (mode === 'draw') {
                const pixel = imagePixel();
                regions[activeRegionPersonId] = normalizeFaceRegion({ x: point.x, y: point.y, width: pixel.width, height: pixel.height });
            }
            projectImageRegions();
            viewport.setPointerCapture(event.pointerId);
            event.preventDefault();
            event.stopPropagation();
            return;
        }
        if (!forcePan && !(imageView.zoom > 1 && !otherBox)) return;
        event.preventDefault();
        event.stopPropagation();
        imageView.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        viewport.setPointerCapture(event.pointerId);
    }, true);
    modal.addEventListener('pointermove', event => {
        if (!imageView.pointers.has(event.pointerId) && imageView.drag?.id !== event.pointerId && imageView.regionDrag?.id !== event.pointerId) return;
        if (imageView.pointers.has(event.pointerId)) imageView.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (imageView.pointers.size === 2 && imageView.pinch) {
            const points = [...imageView.pointers.values()];
            const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
            zoomImage(imageView.zoom * distance / (imageView.pinch.distance || distance), (points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2);
            imageView.pinch.distance = distance;
            return;
        }
        if (imageView.regionDrag?.id === event.pointerId) {
            const drag = imageView.regionDrag;
            const point = imagePoint(event.clientX, event.clientY);
            if (!point) return;
            const pixel = imagePixel();
            drag.moved ||= Math.abs(point.x - drag.point.x) >= pixel.width && Math.abs(point.y - drag.point.y) >= pixel.height;
            const start = drag.start || FACE_REGION_DEFAULT;
            const next = drag.mode === 'move' ? { ...start, x: start.x + point.x - drag.point.x, y: start.y + point.y - drag.point.y }
                : drag.mode === 'resize' ? { ...start, width: Math.max(pixel.width, point.x - start.x), height: Math.max(pixel.height, point.y - start.y) }
                : { x: Math.min(drag.point.x, point.x), y: Math.min(drag.point.y, point.y), width: Math.max(pixel.width, Math.abs(point.x - drag.point.x)), height: Math.max(pixel.height, Math.abs(point.y - drag.point.y)) };
            regions[activeRegionPersonId] = normalizeFaceRegion(next);
            projectImageRegions();
            return;
        }
        if (!imageView.drag || imageView.drag.id !== event.pointerId) return;
        imageView.x += event.clientX - imageView.drag.x;
        imageView.y += event.clientY - imageView.drag.y;
        imageView.drag.x = event.clientX;
        imageView.drag.y = event.clientY;
        syncImageView();
    });
    const endImagePointer = event => {
        if (imageView.regionDrag?.id === event.pointerId) {
            const drag = imageView.regionDrag;
            imageView.regionDrag = null;
            imageView.drawing = false;
            if (event.type === 'pointercancel') {
                if (drag.previous) regions[activeRegionPersonId] = drag.previous;
                else delete regions[activeRegionPersonId];
                projectImageRegions();
            } else if (drag.moved || drag.mode !== 'draw') commitRegion();
            else {
                if (drag.previous) regions[activeRegionPersonId] = drag.previous;
                else delete regions[activeRegionPersonId];
                projectImageRegions();
            }
            syncImageMode();
        }
        imageView.pointers.delete(event.pointerId);
        if (imageView.pointers.size < 2) imageView.pinch = null;
        if (imageView.drag?.id === event.pointerId) imageView.drag = null;
    };
    modal.addEventListener('pointerup', endImagePointer);
    modal.addEventListener('pointercancel', endImagePointer);
    const imageKeyDown = event => {
        if (event.code === 'Space' && !/^(INPUT|TEXTAREA)$/.test(event.target.tagName)) {
            imageView.space = true;
            syncImageView();
            if (event.target.closest('[data-image-viewport]')) event.preventDefault();
        }
    };
    const imageKeyUp = event => { if (event.code === 'Space') { imageView.space = false; syncImageView(); } };
    window.addEventListener('keydown', imageKeyDown);
    window.addEventListener('keyup', imageKeyUp);

    const renderPersonRow = (person, tagged) => {
        const id = escapeHtml(person.id);
        const name = personName(person);
        const status = tagged ? albumsText(normalizeFaceRegion(regions[person.id]) ? 'lightbox.markedArea' : 'lightbox.noArea') : albumPhotoPersonDates(person);
        return `<div class="albums-unified-person-row${activeRegionPersonId === person.id && modalMode === 'preview' ? ' is-active' : ''}">
            <button type="button" class="albums-unified-person-main" ${tagged ? `data-lightbox-person="${id}" data-photo-people-region="${id}" aria-pressed="${activeRegionPersonId === person.id}"` : `data-photo-people-choice="${id}"`} aria-label="${escapeHtml(name)}">
                ${renderPersonAvatar(person, 'small-avatar', { element: 'span' })}
                <span class="albums-unified-person-copy"><strong data-user-content>${escapeHtml(name)}</strong><small>${escapeHtml(status)}</small></span>
            </button>
            <button type="button" class="albums-unified-person-action" ${tagged ? `data-photo-people-remove="${id}" aria-label="${escapeHtml(albumsText('lightbox.removeTagNamed', { name }))}"` : `data-photo-people-choice="${id}" aria-label="${escapeHtml(albumsText('lightbox.tagNamed', { name }))}"`}>${tagged ? icon.close : icon.plus}</button>
        </div>`;
    };
    const previewRows = () => {
        const people = [...selectedIds].map(getPerson).filter(person => person?.projectId === photo.projectId);
        return [true, false].map(marked => {
            const group = people.filter(person => Boolean(normalizeFaceRegion(regions[person.id])) === marked);
            if (!group.length) return '';
            return `<div class="albums-unified-group"><strong>${escapeHtml(albumsText(marked ? 'lightbox.markedArea' : 'lightbox.noArea'))}</strong><div class="albums-unified-group-list">${group.map(person => renderPersonRow(person, true)).join('')}</div></div>`;
        }).join('') || `<p class="albums-lightbox-empty">${escapeHtml(albumsText(archiveMode ? 'lightbox.noPeopleFile' : 'lightbox.noPeople'))}</p>`;
    };
    const commitRegion = ({ keyboard = false } = {}) => {
        if (!selectedIds.has(activeRegionPersonId)) return;
        saveRegion(activeRegionPersonId, regions[activeRegionPersonId] || null);
        refreshOwner();
        if (!keyboard) {
            refresh();
            modal.querySelector('[data-face-region-box]')?.focus({ preventScroll: true });
        }
    };
    const refreshPreview = () => {
        modal.classList.toggle('is-preview', modalMode === 'preview');
        modal.classList.toggle('is-tagging', modalMode === 'tag');
        modal.querySelector('[data-albums-preview-panel]').innerHTML = `<button type="button" class="button secondary albums-search-people" data-albums-search-people>${icon.search}<span>${escapeHtml(albumsText('lightbox.searchPeople'))}</span></button><div class="albums-lightbox-people-header"><h3>${escapeHtml(albumsText('lightbox.taggedPeople'))}</h3><span>${selectedIds.size}</span></div><div class="albums-lightbox-people-list">${previewRows()}</div>`;
        const stage = modal.querySelector('[data-albums-preview-stage]');
        const active = modalMode === 'preview' && selectedIds.has(activeRegionPersonId);
        const imageContent = imageLoadError
            ? `<p class="photo-people-image-error" role="alert">${escapeHtml(albumsText('lightbox.imageError'))}</p>`
            : active && photo.src
            ? `<div class="face-region-selector" data-face-region-selector><img src="${escapeHtml(photo.src)}" alt="" draggable="false"></div>`
            : photo.src ? `<div class="albums-lightbox-image-wrap"><img class="albums-lightbox-image" src="${escapeHtml(photo.src)}" alt="${escapeHtml(photoTitle)}" draggable="false"></div>`
            : renderPhotoThumbnail(photo, { className: 'albums-lightbox-photo', label: photoTitle });
        const regionBoxes = [...selectedIds].map(id => {
            const region = normalizeFaceRegion(regions[id]);
            if (!region && !(active && id === activeRegionPersonId)) return '';
            const name = escapeHtml(personName(getPerson(id)));
            if (active && id === activeRegionPersonId) return `<div class="face-region-box" data-face-region-box data-image-region="${escapeHtml(id)}" tabindex="0" role="group" aria-label="${escapeHtml(albumsText('faceRegion.pixelBox'))}"><span class="face-region-name" data-user-content>${name}</span><span class="face-region-handle" data-face-region-resize aria-hidden="true"></span></div>`;
            if (active) return `<span class="face-region-other${!markedAreasVisible() && highlightedPersonId !== id ? ' is-concealed' : ''}" data-face-region-other data-image-region="${escapeHtml(id)}" data-person-id="${escapeHtml(id)}" tabindex="0" role="button" aria-label="${name}"><span class="face-region-name" data-user-content>${name}</span></span>`;
            return `<span class="albums-lightbox-face${highlightedPersonId === id ? ' is-active' : ''}${!markedAreasVisible() && highlightedPersonId !== id ? ' is-concealed' : ''}" data-lightbox-face="${escapeHtml(id)}" data-image-region="${escapeHtml(id)}" role="button" tabindex="0" aria-label="${name}"><span class="albums-lightbox-face-name" data-lightbox-face-name data-user-content>${name}</span></span>`;
        }).join('');
        stage.innerHTML = photo.src && !imageLoadError
            ? `<div class="photo-image-viewport" data-image-viewport tabindex="-1"><div class="photo-image-surface" data-image-surface>${imageContent}</div><div class="photo-image-regions" data-image-regions>${regionBoxes}</div>${viewTools}</div>`
            : imageContent;
        bindImageView();
        syncImageMode();
        if (archiveMode) {
            stage.querySelector('img')?.addEventListener('error', () => {
                if (!modal.isConnected) return;
                imageLoadError = true;
                refresh();
            }, { once: true });
        }
        modal.classList.toggle('is-searching', modalMode === 'tag');
    };
    const highlightPerson = id => {
        highlightedPersonId = id;
        modal.querySelectorAll('.albums-unified-person-row').forEach(row => row.classList.toggle('is-hovered', row.querySelector('[data-lightbox-person]')?.dataset.lightboxPerson === id));
        modal.querySelectorAll('[data-lightbox-face]').forEach(box => {
            const active = box.dataset.lightboxFace === id;
            box.classList.toggle('is-concealed', !markedAreasVisible() && !active);
            box.classList.toggle('is-active', active);
        });
        modal.querySelectorAll('[data-face-region-other][data-person-id]').forEach(box => {
            const active = box.dataset.personId === id;
            box.classList.toggle('is-hovered', active);
            box.classList.toggle('is-concealed', !markedAreasVisible() && !active);
        });
        modal.querySelector('[data-face-region-box]')?.classList.toggle('is-hovered', Boolean(id && id === activeRegionPersonId));
    };

    const choices = modal.querySelector('[data-photo-people-choices]');
    const refreshCandidates = () =>
    {
        if (modalMode !== 'tag') return;
        const searching = Boolean(query.trim());
        const prepare = () => albumTagCandidateResults(photo, selectedIds, archiveMode, query);
        const render = trace =>
        {
            const { shown, total } = trace ? appPerf.measure(trace, 'query', prepare) : prepare();
            const status = modal.querySelector('[data-photo-people-results-status]');
            modal.querySelector('[data-photo-people-results-title]').textContent = albumsText(searching ? 'lightbox.matchingPeople' : 'lightbox.suggestedPeople');
            status.textContent = searching && total > shown.length
                ? albumsText('lightbox.showingMatches', { shown: shown.length, total, count: total })
                : '';
            choices.innerHTML = shown.length
                ? shown.map(person => renderPersonRow(person, false)).join('')
                : `<div class="photo-people-empty">${escapeHtml(albumsText(searching ? 'lightbox.noMatchingPeople' : 'lightbox.noPeopleAvailable'))}</div>`;
            choices.scrollTop = 0;
            if (trace)
            {
                appPerf.count(trace, 'recordsMatched', total);
                appPerf.count(trace, 'recordsRendered', shown.length);
            }
        };
        if (typeof appPerf !== 'undefined' && appPerf.enabled('Albums'))
            appPerf.run('Albums', 'picker', () => render(appPerf.currentDetailed('Albums')));
        else render();
    };

    const refresh = () =>
    {
        refreshPreview();
        const regionPanel = modal.querySelector('[data-photo-people-region-panel]');
        const activePerson = selectedIds.has(activeRegionPersonId) ? getPerson(activeRegionPersonId) : null;
        regionPanel.hidden = modalMode !== 'preview' || !activePerson;
        regionPanel.innerHTML = activePerson ? `<div class="photo-people-region-heading">
            <div class="photo-people-region-title"><strong>${escapeHtml(albumsText('lightbox.markArea'))}</strong><span data-user-content>${escapeHtml(personName(activePerson))}</span></div>
            <div class="photo-people-region-actions">
              ${archiveMode ? '' : `<label class="photo-people-primary-choice" title="${!regions[activePerson.id] ? escapeHtml(albumsText('lightbox.selectAreaFirst')) : ''}"><input type="checkbox" data-photo-people-primary ${activePerson.primaryPhotoId === photo.id ? 'checked' : ''} ${!regions[activePerson.id] && activePerson.primaryPhotoId !== photo.id ? 'disabled' : ''}> ${escapeHtml(albumsText('lightbox.useAsProfilePhoto'))}</label>`}
              ${photo.src && !imageLoadError ? `<button class="button secondary" type="button" ${regions[activePerson.id] ? 'data-photo-people-clear-region' : 'data-photo-people-add-region'}>${escapeHtml(albumsText(regions[activePerson.id] ? 'lightbox.clearArea' : 'lightbox.markArea'))}</button>` : ''}
            </div>
          </div>` : '';

        refreshCandidates();

        highlightPerson(highlightedPersonId);
    };

    const confirmPreviewRemoval = personId => {
        if (document.getElementById('photoPeoplePreviewRemovalOverlay')) return;
        const person = getPerson(personId);
        if (!person) return;
        const isPrimary = !archiveMode && person.primaryPhotoId === photo.id;
        const overlay = document.createElement('div');
        overlay.id = 'photoPeoplePreviewRemovalOverlay';
        overlay.className = 'add-person-mini-backdrop';
        overlay.innerHTML = `<div class="add-person-mini-card" role="alertdialog" aria-modal="true" aria-labelledby="photoPeoplePreviewRemovalTitle">
            <div class="add-person-mini-head"><h3 id="photoPeoplePreviewRemovalTitle">${escapeHtml(albumsText('lightbox.removeTagTitle'))}</h3></div>
            <div class="add-person-mini-body"><p>${escapeHtml(albumsText('lightbox.removeTagQuestion', { name: personName(person) }))}</p>
            ${isPrimary ? `<p>${escapeHtml(albumsText('lightbox.removeTagPrimary'))}</p>` : ''}</div>
            <div class="add-person-mini-footer"><button type="button" class="button secondary" data-keep>${escapeHtml(i18nT('common:actions.cancel'))}</button><button type="button" class="button danger" data-remove>${escapeHtml(albumsText('lightbox.removeTag'))}</button></div>
        </div>`;
        const close = () => {
            overlay.remove();
            modal.querySelector(`[data-photo-people-remove="${CSS.escape(personId)}"]`)?.focus({ preventScroll: true });
        };
        overlay.addEventListener('click', event => {
            if (event.target === overlay || event.target.closest('[data-keep]')) close();
            if (event.target.closest('[data-remove]')) {
                overlay.remove();
                selectedIds.delete(personId);
                if (!savePeople([...selectedIds])) {
                    selectedIds.add(personId);
                    showToast(albumsText('toasts.linkNotSaved'));
                    refresh();
                    return;
                }
                delete regions[personId];
                if (activeRegionPersonId === personId) activeRegionPersonId = null;
                refreshOwner();
                refresh();
                modal.querySelector('[data-lightbox-tag]')?.focus({ preventScroll: true });
            }
        });
        overlay.addEventListener('keydown', event => {
            if (event.key === 'Escape') { event.stopPropagation(); close(); }
        });
        document.body.appendChild(overlay);
        overlay.querySelector('[data-keep]')?.focus();
    };

    const openFullPreview = () =>
    {
        query = '';
        modal.querySelector('[data-photo-people-search]').value = '';
        modalMode = 'preview';
    };
    const returnFromSearch = () => {
        if (taggingReturn === 'close')
        {
            closeModal();
            return;
        }
        modalMode = 'preview';
        refresh();
        modal.querySelector('.photo-people-body').scrollTop = 0;
        modal.querySelector(innerWidth <= 760 ? '[data-close]' : '[data-lightbox-tag]')?.focus({ preventScroll: true });
    };
    const focusActiveArea = () => {
        modal.querySelector('.photo-people-body').scrollTop = 0;
        (modal.querySelector('[data-face-region-box]') || modal.querySelector('[data-photo-people-add-region]')
            || modal.querySelector('[data-photo-people-clear-region]'))
            ?.focus({ preventScroll: true });
    };
    const onSearchEscape = event => {
        if (event.key !== 'Escape' || !modal.isConnected || (modalMode !== 'tag' && !imageView.drawing)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (imageView.drawing) { imageView.drawing = false; syncImageMode(); }
        else returnFromSearch();
    };
    const observer = new MutationObserver(() => {
        if (!modal.isConnected) cleanupEscape();
    });
    const cleanupEscape = () => {
        window.removeEventListener('keydown', onSearchEscape, true);
        window.removeEventListener('keydown', imageKeyDown);
        window.removeEventListener('keyup', imageKeyUp);
        viewResize.disconnect();
        observer.disconnect();
        onClose?.();
        if (sidebarTrigger) requestAnimationFrame(() =>
        {
            if (!modalBackdrop.classList.contains('open'))
                (entryFocus?.isConnected ? entryFocus : main.querySelector(sidebarTrigger))?.focus({ preventScroll: true });
        });
        if (albumsPhotoEscapeCleanup === cleanupEscape) albumsPhotoEscapeCleanup = null;
    };
    observer.observe(modalBackdrop, { childList: true });
    window.addEventListener('keydown', onSearchEscape, true);
    albumsPhotoEscapeCleanup = cleanupEscape;
    modalBackdrop.beforeClose = () => {
        cleanupEscape();
        return true;
    };

    modal
        .querySelector(
            '[data-photo-people-search]'
        )
        ?.addEventListener(
            'input',
            event =>
            {
                query =
                    event.currentTarget.value;

                refreshCandidates();
            }
        );

    modal.addEventListener(
        'change',
        event =>
        {
            if (event.target.matches('[data-albums-show-marked]')) {
                if (archiveMode) archiveShowMarkedAreas = event.target.checked;
                else albumsShowMarkedAreas = event.target.checked;
                highlightPerson(highlightedPersonId);
                return;
            }
            if (event.target.matches('[data-photo-people-primary]'))
            {
                const person = getPerson(activeRegionPersonId);
                if (!person || !selectedIds.has(person.id)) return;
                if (event.target.checked) {
                    if (!normalizeFaceRegion(regions[person.id])) {
                        event.target.checked = false;
                        return;
                    }
                    setPersonPrimaryPhoto(person.id, photo.id, null, { rerender: false, notify: false });
                } else if (person.primaryPhotoId === photo.id) {
                    person.primaryPhotoId = '';
                    person.primaryPhotoCrop = null;
                    markPersonUpdated(person, undefined, ['people']);
                    if (typeof recordProjectActivity === 'function')
                    {
                        recordProjectActivity({
                            projectId: person.projectId,
                            category: 'person',
                            action: 'updated',
                            module: 'People',
                            targetId: person.id,
                            targetType: 'person',
                            label: formatPersonFullName(person) || 'Unknown'
                        });
                    }
                }
                refreshOwner();
                return;
            }
        }
    );

    modal.addEventListener(
        'click',
        event =>
        {
            if (event.target.closest('[data-image-zoom-out], [data-image-zoom-in], [data-image-fit]')) {
                const viewport = imageViewport();
                if (!viewport) return;
                const bounds = viewport.getBoundingClientRect();
                const cx = bounds.left + bounds.width / 2;
                const cy = bounds.top + bounds.height / 2;
                if (event.target.closest('[data-image-zoom-out]')) zoomImage(imageView.zoom / 1.25, cx, cy);
                else if (event.target.closest('[data-image-zoom-in]')) zoomImage(imageView.zoom * 1.25, cx, cy);
                else fitImageView();
                return;
            }
            if (event.target.closest('[data-lightbox-tag]')) {
                taggingReturn = 'preview';
                modalMode = 'tag';
                refresh();
                modal.querySelector('[data-photo-people-search]')?.focus({ preventScroll: true });
                return;
            }
            if (event.target.closest('[data-albums-full-preview]'))
            {
                openFullPreview();
                refresh();
                modal.querySelector('.photo-people-body').scrollTop = 0;
                modal.querySelector('[data-lightbox-tag]')?.focus({ preventScroll: true });
                return;
            }
            if (event.target.closest('[data-albums-search-back]')) {
                returnFromSearch();
                return;
            }
            if (event.target.closest('[data-albums-search-people]')) {
                taggingReturn = 'preview';
                modalMode = 'tag';
                refresh();
                modal.querySelector('[data-photo-people-search]')?.focus({ preventScroll: true });
                return;
            }
            const choice = event.target.closest('[data-photo-people-choice]');
            if (choice)
            {
                const personId = choice.dataset.photoPeopleChoice;
                const person = getPerson(personId);
                if (!person || person.deleted || person.projectId !== photo.projectId || selectedIds.has(personId)) return;
                selectedIds.add(personId);
                if (!savePeople([...selectedIds])) {
                    selectedIds.delete(personId);
                    showToast(albumsText('toasts.linkNotSaved'));
                    return;
                }
                activeRegionPersonId = personId;
                highlightedPersonId = null;
                modalMode = 'preview';
                refreshOwner();
                refresh();
                showToast(rpLinkedCountMessage('people', 1));
                focusActiveArea();
                return;
            }
            const remove =
                event.target.closest(
                    '[data-photo-people-remove]'
                );

            if (remove)
            {
                confirmPreviewRemoval(remove.dataset.photoPeopleRemove);
                return;
            }
            const regionButton = event.target.closest('[data-photo-people-region]');
            const otherRegion = event.target.closest('[data-face-region-other][data-person-id]');
            const previewRegion = event.target.closest('[data-lightbox-face]');
            if (otherRegion || previewRegion) {
                if (modalMode === 'tag') openFullPreview();
                activeRegionPersonId = otherRegion?.dataset.personId || previewRegion.dataset.lightboxFace;
                highlightedPersonId = null;
                refresh();
                focusActiveArea();
                return;
            }
            if (regionButton)
            {
                activeRegionPersonId = activeRegionPersonId === regionButton.dataset.photoPeopleRegion
                    ? null : regionButton.dataset.photoPeopleRegion;
                highlightedPersonId = null;
                refresh();
                if (activeRegionPersonId) focusActiveArea();
                else modal.querySelector('[data-lightbox-tag]')?.focus({ preventScroll: true });
                return;
            }
            if (event.target.closest('[data-photo-people-clear-region]'))
            {
                delete regions[activeRegionPersonId];
                saveRegion(activeRegionPersonId, null);
                refreshOwner();
                refresh();
                modal.querySelector(`[data-photo-people-region="${CSS.escape(activeRegionPersonId)}"]`)?.focus();
                return;
            }
            if (event.target.closest('[data-photo-people-add-region]'))
            {
                if (imageView.zoom > 1 && event.detail !== 0) {
                    imageView.drawing = true;
                    syncImageMode();
                    imageViewport()?.focus({ preventScroll: true });
                    return;
                }
                regions[activeRegionPersonId] = { ...FACE_REGION_DEFAULT };
                saveRegion(activeRegionPersonId, regions[activeRegionPersonId]);
                refreshOwner();
                refresh();
                modal.querySelector('[data-face-region-box]')?.focus();
                return;
            }
        }
    );

    const highlightedTarget = target => target.closest?.('[data-lightbox-person], [data-lightbox-face], [data-face-region-other][data-person-id], [data-face-region-box]');
    const targetPersonId = target => target.dataset.lightboxPerson || target.dataset.lightboxFace || target.dataset.personId || (target.matches('[data-face-region-box]') ? activeRegionPersonId : null);
    modal.addEventListener('pointerover', event => {
        const target = highlightedTarget(event.target);
        if (target) highlightPerson(targetPersonId(target));
    });
    modal.addEventListener('pointerout', event => {
        const target = highlightedTarget(event.target);
        if (target && !target.contains(event.relatedTarget) && !target.matches(':focus')) highlightPerson(null);
    });
    modal.addEventListener('focusin', event => {
        const target = highlightedTarget(event.target);
        if (target) highlightPerson(targetPersonId(target));
    });
    modal.addEventListener('focusout', event => {
        const target = highlightedTarget(event.target);
        if (target && !target.matches(':hover')) highlightPerson(null);
    });
    modal.addEventListener('keydown', event => {
        if (event.target.matches('[data-face-region-box]') && event.key.startsWith('Arrow')) {
            const region = normalizeFaceRegion(regions[activeRegionPersonId]);
            if (!region) return;
            const pixel = imagePixel();
            const stepX = event.altKey ? pixel.width : event.ctrlKey ? .01 : .025;
            const stepY = event.altKey ? pixel.height : event.ctrlKey ? .01 : .025;
            const dx = event.key === 'ArrowLeft' ? -stepX : event.key === 'ArrowRight' ? stepX : 0;
            const dy = event.key === 'ArrowUp' ? -stepY : event.key === 'ArrowDown' ? stepY : 0;
            regions[activeRegionPersonId] = normalizeFaceRegion(event.shiftKey
                ? { ...region, width: Math.max(pixel.width, region.width + dx), height: Math.max(pixel.height, region.height + dy) }
                : { ...region, x: region.x + dx, y: region.y + dy });
            projectImageRegions();
            commitRegion({ keyboard: true });
            event.preventDefault();
            return;
        }
        const region = event.target.closest('[data-face-region-other][data-person-id], [data-lightbox-face]');
        if (region && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            region.click();
        }
    });

    refresh();

    const initialFocus = modal.querySelector(
        modalMode === 'preview' && activeRegionPersonId
            ? regions[activeRegionPersonId] ? '[data-face-region-box]' : '[data-photo-people-add-region]'
            : modalMode === 'preview' || innerWidth <= 900
                ? '[data-close]'
                : '[data-photo-people-search]'
    );
    initialFocus?.setAttribute('data-modal-initial-focus', '');
    initialFocus?.focus({
            preventScroll: true
        });
}

function bindPersonPhotoUnlinkButtons(
    root
)
{
    root
        ?.querySelectorAll(
            '[data-person-photo-unlink]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.preventDefault();
                    event.stopPropagation();

                    const photoId =
                        button.dataset
                            .personPhotoUnlink;

                    const personId =
                        button.dataset
                            .personPhotoUnlinkPerson;

                    if (!photoId || !personId)
                    {
                        return;
                    }

                    removePhotoPersonTag(
                        photoId,
                        personId
                    );
                }
            );
        });
}

function openPhotoUnlinkConfirm({
    photo,
    contextLabel,
    primaryPhoto = false,
    onConfirm,
    onCancel = null,
    modalOpener = openModal
})
{
    if (!photo || typeof onConfirm !== 'function') return;
    const photoLabel = photoDisplayTitle(photo) || photo.name || albumsText('photo.untitled');
    modalOpener(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="photoUnlinkTitle">
        <div class="modal-header">
          <div>
            <h2 id="photoUnlinkTitle">${escapeHtml(albumsText('unlink.title'))}</h2>
            <p data-user-content>${escapeHtml(photoLabel)}</p>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body">
          <p>${escapeHtml(albumsText('unlink.body', { name: contextLabel }))}</p>
          ${primaryPhoto ? `<p><strong>${escapeHtml(albumsText('unlink.primary'))}</strong></p>` : ''}
        </div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button danger" type="button" data-confirm-photo-unlink>${escapeHtml(albumsText('unlink.confirm'))}</button>
        </div>
      </div>`);

    const confirmation = modalBackdrop.querySelector('[data-confirm-photo-unlink]')?.closest('.modal');
    let confirmed = false;
    if (onCancel && confirmation)
    {
        const observer = new MutationObserver(() =>
        {
            if (confirmation.isConnected) return;
            observer.disconnect();
            if (!confirmed) onCancel();
        });
        observer.observe(modalBackdrop, { childList: true, subtree: true });
    }
    modalBackdrop
        .querySelector('[data-confirm-photo-unlink]')
        ?.addEventListener('click', event =>
        {
            event.currentTarget.disabled = true;
            confirmed = true;
            closeModal();
            onConfirm();
        }, { once: true });
}

function removePhotoPersonTag(photoId, personId)
{
    const photo = getPhoto(photoId);
    const person = getPerson(personId);

    if (!photo || !person) return;

    openPhotoUnlinkConfirm({
        photo,

        contextLabel: peopleDisplayPersonName(person) || person.name || albumsText('avatar.person'),

        primaryPhoto: person.primaryPhotoId === photo.id,

        onConfirm: () =>
        {
            const currentPhoto = getPhoto(photoId);
            const currentPerson = getPerson(personId);

            if (!currentPhoto || !currentPerson) return;

            const removed = setPhotoPersonIds(
                currentPhoto.id,
                (currentPhoto.personIds || []).filter(
                    id => id !== personId
                ),
                { rerender: false }
            );

            if (!removed) return;

            renderAfterPersonConnectedResourcesChanged();
            showToast(albumsText('toasts.personTagRemoved'));
        }
    });
}

function toggleAlbumPhotoFavourite(...args)
{
    return albumsAction('favorite', () => toggleAlbumPhotoFavouriteBody(...args));
}

function toggleAlbumPhotoFavouriteBody(
    photoId,
    {
        focusTarget = 'favorite'
    } = {}
)
{
    const photo =
        getPhoto(
            photoId,
            {
                projectId:
              currentProjectId()
            }
        );

    if (!photo)
    {
        return;
    }

    photo.favorite =
        !photo.favorite;
    photo.favoriteUpdatedAt =
        new Date().toISOString();
    markPrototypeSessionEdited(photo.projectId, ['media'], { placeReferences: false });

    renderAlbumsPreserveViewport({
        focusPhotoId: photo.id,
        focusTarget, reuseGrid: true, refreshPhotoId: photo.id, interaction: 'favorite'
    });
}

function togglePhotoSelection(
    photoId
)
{
    const selected =
        new Set(
            state.selectedPhotoIds || []
        );

    selected.has(photoId)
        ? selected.delete(photoId)
        : selected.add(photoId);

    state.selectedPhotoIds = [
        ...selected
    ];

    state.selectedPhotoId =
        photoId;

    renderAlbumsPreserveViewport({
        focusPhotoId: photoId,
        focusTarget: 'selection', reuseGrid: true, interaction: 'selection'
    });
}

function albumsVisibleSelectionState(photos = currentAlbumsPagePhotos())
{
    const visibleIds = (Array.isArray(photos) ? photos : [])
        .map(photo => photo?.id)
        .filter(Boolean);
    const selectedIds = new Set(state.selectedPhotoIds || []);
    const selectedVisibleIds = visibleIds.filter(id => selectedIds.has(id));

    return {
        visibleIds,
        selectedVisibleIds,
        allVisibleSelected: visibleIds.length > 0
          && selectedVisibleIds.length === visibleIds.length,
        someVisibleSelected: selectedVisibleIds.length > 0
    };
}

function toggleAllVisibleAlbumPhotos(photos)
{
    return albumsAction('multiSelection', () => toggleAllVisibleAlbumPhotosBody(photos));
}

// The grid toolbar's Select all only adds; Clear is the explicit reset (#662).
function selectAllVisibleAlbumPhotos()
{
    return albumsAction('multiSelection', () => toggleAllVisibleAlbumPhotosBody(undefined, { selectOnly: true }));
}

function toggleAllVisibleAlbumPhotosBody(photos = currentAlbumsPagePhotos(), { selectOnly = false } = {})
{
    const selection = albumsVisibleSelectionState(photos);
    const selectedIds = new Set(state.selectedPhotoIds || []);

    selection.visibleIds.forEach(id =>
    {
        if (selection.allVisibleSelected && !selectOnly)
        {
            selectedIds.delete(id);
        }
        else
        {
            selectedIds.add(id);
        }
    });

    state.selectedPhotoIds = [...selectedIds];
    renderAlbumsPreserveViewport({ interaction: 'selection' });
}

function clearAlbumSelection(
    rerender = true
)
{
    state.selectedPhotoIds = [];

    if (rerender)
    {
        renderAlbumsPreserveViewport({ interaction: 'selection' });
    }
}

function getAlbumMutationPhotos(
    photoIds
)
{
    const ids =
        new Set(
            (
                Array.isArray(photoIds)
                    ? photoIds
                    : [photoIds]
            ).filter(Boolean)
        );

    return sampleData.media.filter(
        photo =>
            ids.has(photo.id)
          && photo.projectId
            === currentProjectId()
    );
}

function deletePhotosPermanently(
    photoIds
)
{
    const photos =
        getAlbumMutationPhotos(
            photoIds
        );

    if (!photos.length)
    {
        return;
    }

    const ids =
        new Set(
            photos.map(
                photo =>
                    photo.id
            )
        );

    const retainedImages = [];
    const photosById = new Map(photos.map(photo => [photo.id, photo]));
    for (const board of sampleData.boards)
    {
        const assetsByPhoto = new Map();
        for (const node of board.diagram.nodes)
        {
            if (node.type !== 'image' || node.imageRef?.scope !== 'project') continue;
            const photo = photosById.get(node.imageRef.id);
            if (!photo || photo.projectId !== board.projectId) continue;
            let asset = assetsByPhoto.get(photo.id);
            if (!asset)
            {
                asset = normalizeGeneographBoardAsset({
                    ...photo, id: createRuntimeId('geneo-asset'), displayName: photo.title
                });
                if (!asset?.src)
                {
                    showToast(albumsText('toasts.linkedPhotoUnavailable'));
                    return;
                }
                assetsByPhoto.set(photo.id, asset);
            }
            retainedImages.push({ board, node, asset });
        }
    }
    for (const { board, node, asset } of retainedImages)
    {
        if (!board.diagram.assets.some(item => item.id === asset.id)) board.diagram.assets.push(asset);
        node.imageRef = { scope: 'board', id: asset.id };
        board.modifiedAt = new Date().toISOString();
    }

    for (const board of sampleData.boards)
    {
        let changed = false;
        for (const person of board.diagram.people)
        {
            if (!ids.has(person.photoId)) continue;
            person.photoId = null;
            if (!person.photoAssetId)
            {
                person.photoCrop = null;
                person.photoRegion = null;
            }
            changed = true;
        }
        if (changed) board.modifiedAt = new Date().toISOString();
    }

    // A deleted photo stops being any album's cover; the album falls back to automatic.
    new Set(photos.map(photo => photo.projectId))
        .forEach(projectId => clearAlbumCoversForPhotos(projectId, ids));

    sampleData.projects.forEach(project =>
    {
        if (!ids.has(project.coverPhotoId)) return;
        project.cover = 'paper';
        project.coverPhotoId = '';
        project.coverImageSrc = '';
        project.modifiedAt = new Date().toISOString();
    });

    sampleData.people.forEach(
        person =>
        {
            if (
                ids.has(
                    person.primaryPhotoId
                )
            )
            {
                person.primaryPhotoId =
                    '';

                person.primaryPhotoCrop =
                    null;
            }

            if (Array.isArray(person.mediaIds))
                person.mediaIds = person.mediaIds.filter(id => !ids.has(id));

            (
                person.events || []
            ).forEach(event =>
            {
                event.mediaIds =
                    (
                        event.mediaIds || []
                    ).filter(
                        mediaId =>
                            !ids.has(mediaId)
                    );
            });

            (
                person.attributes || []
            ).forEach(attribute =>
            {
                attribute.mediaIds =
                    (
                        attribute.mediaIds
                || []
                    ).filter(
                        mediaId =>
                            !ids.has(mediaId)
                    );
            });
        }
    );

    removeSourceLinksForTargets(
        'photo',
        [...ids]
    );

    centralFamilyRecords()
        .forEach(family =>
        {
            if (Array.isArray(family.mediaIds))
                family.mediaIds = family.mediaIds.filter(id => !ids.has(id));

            (
                family.events || []
            ).forEach(event =>
            {
                event.mediaIds =
                    (
                        event.mediaIds || []
                    ).filter(
                        mediaId =>
                            !ids.has(mediaId)
                    );
            });

            (
                family.attributes || []
            ).forEach(attribute =>
            {
                attribute.mediaIds =
                    (
                        attribute.mediaIds
                || []
                    ).filter(
                        mediaId =>
                            !ids.has(mediaId)
                    );
            });
        });

    (
        sampleData.events || []
    ).forEach(event =>
    {
        event.mediaIds =
            (
                event.mediaIds || []
            ).filter(
                mediaId =>
                    !ids.has(mediaId)
            );
    });

    sampleData.links =
        (
            sampleData.links || []
        ).filter(link =>
        {
            const mediaSource =
                (
                    link.sourceType
                === 'media'
              && ids.has(
                  link.sourceId
              )
                )
            || (
                link.fromType
                === 'media'
              && ids.has(
                  link.fromId
              )
            );

            const mediaTarget =
                (
                    link.targetType
                === 'media'
              && ids.has(
                  link.targetId
              )
                )
            || (
                link.toType
                === 'media'
              && ids.has(
                  link.toId
              )
            );

            return (
                !mediaSource
            && !mediaTarget
            );
        });

    removePhotosFromAllNotes(
        [...ids]
    );

    for (
        let index =
            sampleData.media.length - 1;
        index >= 0;
        index -= 1
    )
    {
        if (
            ids.has(
                sampleData.media[index].id
            )
        )
        {
            sampleData.media.splice(
                index,
                1
            );
        }
    }

    state.selectedPhotoIds =
        (
            state.selectedPhotoIds || []
        ).filter(
            photoId =>
                !ids.has(photoId)
        );

    if (
        ids.has(
            state.selectedPhotoId
        )
    )
    {
        state.selectedPhotoId =
            null;
    }

    if (
        state.personPhotoPicker
    )
    {
        if (
            ids.has(
                state.personPhotoPicker
                    .selectedPhotoId
            )
        )
        {
            state.personPhotoPicker
                .selectedPhotoId =
                    null;
        }

        if (
            ids.has(
                state.personPhotoPicker
                    .initialPhotoId
            )
        )
        {
            state.personPhotoPicker
                .initialPhotoId =
                    null;
        }
    }

    sampleData.events =
        rebuildSampleEventsAndPruneSourceLinks();
    if (typeof recordProjectActivity === 'function')
    {
        photos.forEach(photo =>
        {
            recordProjectActivity({
                projectId: photo.projectId,
                category: 'photo',
                action: 'deleted',
                module: 'Albums',
                targetId: photo.id,
                targetType: 'photo',
                label: photo.title || photo.filename || 'Photo'
            });
        });
    }
    markPrototypeSessionEdited();

    ensureSelectedAlbumPhoto();
    renderAlbums();

    showToast(albumsText('toasts.photosDeleted', { count: photos.length }));
}

function openDeletePhotoConfirm(photoIds)
{
    const photos = getAlbumMutationPhotos(photoIds);
    if (!photos.length) return;
    const ids = photos.map(photo => photo.id);
    const count = photos.length;
    const subject = count === 1
        ? `<strong data-user-content>${escapeHtml(photoDisplayTitle(photos[0]) || albumsText('photo.untitled'))}</strong>`
        : `<strong>${escapeHtml(albumsText('deletePhotos.selected', { count }))}</strong>`;

    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="deletePhotoTitle">
        <div class="modal-header">
          <div>
            <h2 id="deletePhotoTitle">${escapeHtml(albumsText('deletePhotos.title', { count }))}</h2>
            <p>${escapeHtml(albumsText('deletePhotos.cannotUndo'))}</p>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body">
          <div class="albums-delete-copy">
            ${subject}
            <p>${escapeHtml(albumsText('deletePhotos.body', { count }))}</p>
            <p>${escapeHtml(albumsText('deletePhotos.primaryCleared'))}</p>
          </div>
        </div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button danger" type="button" data-confirm-photo-delete>${escapeHtml(albumsText('deletePhotos.confirm'))}</button>
        </div>
      </div>`);

    modalBackdrop.querySelector('[data-confirm-photo-delete]')?.addEventListener('click', () =>
    {
        closeModal();
        deletePhotosPermanently(ids);
    });
}

function openAlbumPhotoMenu(
    photoId,
    anchor
)
{
    const photo =
        getPhoto(
            photoId,
            {
                projectId:
              currentProjectId()
            }
        );

    if (!photo || !anchor)
    {
        return;
    }

    const inCurrentAlbum = state.albumsView === 'album' && (photo.albumIds || []).includes(state.activeAlbumId);
    const currentAlbum = inCurrentAlbum ? getProjectAlbums().find(album => album.id === state.activeAlbumId) : null;
    const isAlbumCover = Boolean(currentAlbum && albumHasCustomCover(currentAlbum) && currentAlbum.coverPhotoId === photo.id);

    mountAlbumsActionMenu(
        anchor,
        renderActionMenuGroups([
            {
                items: [
                    { action: 'open', text: albumsText('photoMenu.open'), icon: icon.eye },
                    { action: 'edit', text: albumsText('detail.editPhoto'), icon: icon.edit },
                    { action: 'people', text: albumsText('lightbox.tagPeople'), icon: icon.people },
                    { action: 'favorite', text: albumsText(photo.favorite ? 'card.removeFavourite' : 'card.markFavourite'), icon: icon.star }
                ]
            },
            {
                items: [
                    { action: 'album', text: albumsText('selection.addToAlbum'), icon: icon.folder },
                    { action: 'canvas', text: albumsText('selection.addToCanvas'), icon: icon.whiteboard }
                ]
            },
            {
                label: albumsText('photoMenu.inThisAlbum'),
                items: currentAlbum ? [
                    { action: 'album-cover', text: albumsText(isAlbumCover ? 'cover.stop' : 'cover.make'), icon: icon.image },
                    { action: 'remove-album', text: albumsText('selection.removeFromAlbum'), icon: icon.minus }
                ] : []
            },
            { items: [{ action: 'delete', text: albumsText('photoMenu.delete'), icon: icon.trash, danger: true }] }
        ], 'data-photo-action'),
        'data-photo-action',
        action =>
        {
            if (action === 'open')
            {
                openPhotoLightbox(
                    photo.id
                );

                return;
            }

            // Edit selects the photo first, as the Edit photo dialog edits the selected one.
            if (action === 'edit')
            {
                if (state.selectedPhotoId !== photo.id)
                {
                    state.selectedPhotoId = photo.id;
                    renderAlbumsPreserveViewport({ interaction: 'selection', reuseGrid: true });
                }
                openAlbumsPhotoEditModal({ returnFocus: anchor.isConnected ? anchor : null });
                return;
            }

            if (
                action === 'favorite'
            )
            {
                toggleAlbumPhotoFavourite(
                    photo.id
                );

                return;
            }

            if (action === 'people')
            {
                openPhotoPeopleModal(
                    photo.id
                );

                return;
            }

            if (action === 'album')
            {
                state.selectedPhotoIds = [
                    photo.id
                ];

                openAddToAlbumModal();

                return;
            }

            if (action === 'canvas')
            {
                openGeneographBoardChooser(geneoPhotoTransferItems([photo.id]));
                return;
            }

            // Applies at once (#644); a photo is the cover only of the album it is in.
            if (action === 'album-cover')
            {
                if (!setAlbumCoverPhoto(currentAlbum.id, isAlbumCover ? '' : photo.id)) return;
                renderAlbumsPreserveViewport({ reuseGrid: true });
                showToast(albumsText('toasts.albumCoverUpdated'));
                return;
            }

            if (action === 'remove-album')
            {
                openRemovePhotosFromAlbumConfirm([photo.id], state.activeAlbumId);
                return;
            }

            if (action === 'delete')
            {
                openDeletePhotoConfirm([
                    photo.id
                ]);
            }
        },
        'albums-photo-action-menu'
    );
}

function mountAlbumsActionMenu(
    anchor,
    markup,
    attributeName,
    onAction,
    className = ''
)
{
    closeMenu();

    const menu =
        document.createElement('div');

    menu.className =
        `menu-popover app-action-menu ${className}`.trim();
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');

    menu.innerHTML = markup;

    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const target =
                event.target.closest(
                    `[${attributeName}]`
                );

            const action =
                target?.getAttribute(
                    attributeName
                );

            if (!action) return;

            anchor.focus({ preventScroll: true });
            closeMenu();
            onAction(action);
        }
    );

    setTimeout(() =>
    {
        document.addEventListener(
            'click',
            closeMenu
        );

        document.addEventListener(
            'scroll',
            closeMenu,
            true
        );
    }, 0);
}

function openAlbumsInspectorMenu(
    photoId,
    anchor
)
{
    const photo =
        getPhoto(
            photoId,
            {
                projectId:
              currentProjectId()
            }
        );

    if (!photo)
    {
        return;
    }

    mountAlbumsActionMenu(
        anchor,
        renderActionMenuGroups([
            {
                items: [
                    { action: 'edit', text: albumsText('detail.editPhoto'), icon: icon.edit },
                    { action: 'save-copy', text: albumsText('photoMenu.saveCopy'), icon: icon.download }
                ]
            },
            {
                items: [
                    { action: 'album', text: albumsText('selection.addToAlbum'), icon: icon.folder },
                    { action: 'canvas', text: albumsText('selection.addToCanvas'), icon: icon.whiteboard }
                ]
            },
            { items: [{ action: 'delete', text: albumsText('photoMenu.delete'), icon: icon.trash, danger: true }] }
        ], 'data-albums-inspector-action'),
        'data-albums-inspector-action',
        action =>
        {
            if (action === 'edit')
            {
                openAlbumsPhotoEditModal({ returnFocus: anchor });
                return;
            }

            if (
                action === 'save-copy'
            )
            {
                showToast(albumsText('toasts.saveCopyUnavailable'));

                return;
            }

            if (action === 'album')
            {
                state.selectedPhotoIds = [
                    photo.id
                ];

                openAddToAlbumModal();

                return;
            }

            if (action === 'canvas')
            {
                openGeneographBoardChooser(geneoPhotoTransferItems([photo.id]));
                return;
            }

            if (action === 'delete')
            {
                openDeletePhotoConfirm([
                    photo.id
                ]);
            }
        }
    );
}

function clearPersonPrimaryPhoto(
    personId,
    photoId
)
{
    const person =
        getPerson(personId);

    if (
        !person
        || person.primaryPhotoId
          !== photoId
    )
    {
        return;
    }

    person.primaryPhotoId = '';
    person.primaryPhotoCrop = null;

    renderAlbums();
    showToast(albumsText('toasts.primaryPhotoRemoved'));
}

function openAlbumsPhotoPersonMenu(
    photoId,
    personId,
    anchor
)
{
    const photo =
        getPhoto(photoId);

    const person =
        getPerson(personId);

    if (!photo || !person)
    {
        return;
    }

    const isPrimary =
        person.primaryPhotoId
          === photo.id;

    const needsFaceRegion = (photo.personIds || []).includes(person.id)
        && !photoPersonRegion(photo, person.id);

    mountAlbumsActionMenu(
        anchor,
        `<button type="button" role="menuitem" data-albums-person-action="tree">${escapeHtml(albumsText('personMenu.showInTree'))}</button>
        <button type="button" role="menuitem" data-albums-person-action="profile">${escapeHtml(albumsText('personMenu.openProfile'))}</button>
        ${needsFaceRegion ? `<button type="button" role="menuitem" data-albums-person-action="select-face">${escapeHtml(albumsText('personMenu.selectFace'))}</button>` : ''}
        <button type="button" role="menuitem" data-albums-person-action="primary">${escapeHtml(albumsText(isPrimary ? 'personMenu.removePrimary' : 'personMenu.usePrimary'))}</button>
        <button class="danger" type="button" role="menuitem" data-albums-person-action="remove">${escapeHtml(albumsText('lightbox.removeTag'))}</button>`,
        'data-albums-person-action',
        action =>
        {
            if (action === 'tree')
            {
                showPersonInFamilyTree(
                    person.id
                );
            }

            if (action === 'profile')
            {
                openPeopleProfileFromRow(
                    person.id
                );
            }

            if (action === 'select-face')
            {
                openPhotoPeopleModal(photo.id, { activePersonId: person.id });
            }

            if (action === 'primary')
            {
                if (isPrimary)
                {
                    clearPersonPrimaryPhoto(
                        person.id,
                        photo.id
                    );
                }
                else
                {
                    openPersonPhotoAdjuster(
                        person.id,
                        photo.id
                    );
                }
            }

            if (action === 'remove')
            {
                removePhotoPersonTag(
                    photo.id,
                    person.id
                );
            }
        }
    );
}

