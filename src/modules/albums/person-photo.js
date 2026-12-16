const PHOTO_UPLOAD_MAX_BYTES = FILE_UPLOAD_MAX_BYTES;
const PHOTO_UPLOAD_ALLOWED_TYPES = Object.freeze(fileFormatMimeTypes('image'));

let nextPersonPhotoUploadRequestId = 0;

function resetPersonPhotoPickerState()
{
    state.personPhotoPicker = {
        open: false,
        personId: null,
        step: 'choose',
        sourceTab: 'project',
        projectScope: 'tagged',
        filters: { favorite: false, person: '', tagged: true },
        sort: 'name',
        search: '',
        selectedPhotoId: null,
        initialPhotoId: null,
        uploadDraft: null,
        uploadError: '',
        uploadToken: ++nextPersonPhotoUploadRequestId,
        region: null,
        dirty: false
    };
}

function personPhotoPickerPerson()
{
    return getPerson(state.personPhotoPicker?.personId) || null;
}

function personPhotoUploadDraftAsPhoto(draft = state.personPhotoPicker?.uploadDraft)
{
    if (!draft) return null;
    return {
        id: 'person-photo-upload-draft',
        projectId: personPhotoPickerPerson()?.projectId || '',
        kind: 'photo',
        title: draft.filename,
        filename: draft.filename,
        src: draft.src,
        mimeType: draft.mimeType,
        width: draft.width,
        height: draft.height,
        sizeBytes: draft.sizeBytes,

        personIds: [],
        albumIds: [],
        date: emptyGenealogyDate('Exact date'),
        placeId: null,
        placeText: '',
        address: '',
        caption: '',
        favorite: false,
        createdAt: '',
        updatedAt: ''
    };
}

function personPhotoPickerSourcePhoto()
{
    if (state.personPhotoPicker.sourceTab === 'upload')
    {
        return personPhotoUploadDraftAsPhoto();
    }
    const person = personPhotoPickerPerson();
    return getPhoto(state.personPhotoPicker.selectedPhotoId, {
        projectId: person?.projectId || ''
    });
}

function personPhotoPickerProjectPhotos()
{
    const person =
        personPhotoPickerPerson();

    if (!person)
    {
        return [];
    }

    const query =
        state.personPhotoPicker
            .search
            .trim()
            .toLowerCase();

    const tokens = personSearchTokens(query);
    const filters = state.personPhotoPicker.filters || {};
    return getProjectPhotos(
        person.projectId
    ).filter(photo =>
    {
        if (photo.id === person.primaryPhotoId) return true;
        return (!filters.tagged || photoIsTaggedWithPerson(photo, person))
            && (!filters.favorite || photo.favorite)
            && (!filters.person || getPhotoPeople(photo).some(linked => linked.id === filters.person))
            && photoMatchesSearch(photo, query, tokens);
    }).sort((a, b) => state.personPhotoPicker.sort === 'updated'
        ? String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
        : state.personPhotoPicker.sort === 'date'
            ? String(formatPhotoDate(b)).localeCompare(String(formatPhotoDate(a)))
            : (a.title || a.filename || '').localeCompare(b.title || b.filename || '', i18nLanguage()));
}

function personPhotoPickerHasSource()
{
    return Boolean(personPhotoPickerSourcePhoto());
}

function renderPersonPhotoCandidate(photo, person)
{
    const selected = photo.id === state.personPhotoPicker.selectedPhotoId;
    const current = photo.id === person.primaryPhotoId;
    const tagged = photoIsTaggedWithPerson(photo, person);
    const title = photoDisplayTitle(photo);
    const caption = photoDisplayField(photo, 'caption');
    return `<article class="rp-record ${selected ? 'is-selected' : ''}"><button class="rp-record-select" type="button" data-person-photo-candidate="${escapeHtml(photo.id)}" aria-pressed="${selected}" aria-label="${escapeHtml(title)}">
        <span class="rp-thumbnail">${renderPhotoThumbnail(photo, { label: title })}</span>
        <span class="rp-record-copy"><strong title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</strong>
          ${caption ? `<span class="rp-description" data-user-content>${escapeHtml(caption)}</span>` : ''}
          ${current ? `<small>${escapeHtml(albumsText('personPhoto.currentPhoto'))}</small>` : ''}
          ${tagged ? '' : `<small>${escapeHtml(albumsText('personPhoto.notTagged'))}</small>`}</span>
        <span class="rp-selection-mark" aria-hidden="true">${icon.check}</span>
      </button></article>`;
}

function renderPersonPhotoProjectResults()
{
    const person = personPhotoPickerPerson();
    if (!person) return '';
    const allProjectPhotos = getProjectPhotos(person.projectId);
    const photos = personPhotoPickerProjectPhotos();
    const selectedPhoto = getPhoto(state.personPhotoPicker.selectedPhotoId, {
        projectId: person.projectId
    });
    const selectedIsUntagged = selectedPhoto
        && !photoIsTaggedWithPerson(selectedPhoto, person);
    const uploadButton = `<button class="button primary" type="button" data-person-photo-show-upload>${escapeHtml(albumsText('personPhoto.uploadNew'))}</button>`;
    const personName = peopleDisplayPersonName(person) || albumsText('personPhoto.thisPerson');

    if (!allProjectPhotos.length)
    {
        return `<div class="person-photo-empty"><div>
          <strong>${escapeHtml(albumsText('personPhoto.uploadFirst'))}</strong>
          ${uploadButton}
        </div></div>`;
    }

    if (!photos.length)
    {
        const hasSearch = Boolean(state.personPhotoPicker.search.trim());
        const taggedScope = Boolean(state.personPhotoPicker.filters?.tagged);
        const message = !hasSearch && taggedScope
            ? albumsText('personPhoto.noneTagged', { name: personName })
            : albumsText('personPhoto.noMatches');
        return `<div class="person-photo-empty"><div>
          <strong>${escapeHtml(message)}</strong>
          <div class="person-photo-empty-actions">
            ${hasSearch ? `<button class="button secondary" type="button" data-person-photo-clear-search>${escapeHtml(albumsText('personPhoto.clearSearch'))}</button>` : ''}
            ${taggedScope ? `<button class="button secondary" type="button" data-person-photo-browse-all>${escapeHtml(albumsText('personPhoto.browseAll'))}</button>` : ''}
            ${uploadButton}
          </div>
        </div></div>`;
    }

    return `${selectedIsUntagged ? renderInlineNotice(albumsText('personPhoto.willBeTagged', { name: personName })) : ''}
        <div class="rp-results rp-photo-grid">${photos.map(photo => renderPersonPhotoCandidate(photo, person)).join('')}</div>`;
}

function renderPersonPhotoUploadPanel()
{
    const draftPhoto = personPhotoUploadDraftAsPhoto();
    const maxMegabytes = Math.round(PHOTO_UPLOAD_MAX_BYTES / (1024 * 1024));
    return `<div class="person-photo-upload-dropzone upload-dropzone" data-person-photo-dropzone>
        <input type="file" accept="${PHOTO_UPLOAD_ALLOWED_TYPES.join(',')}" data-person-photo-file hidden>
        ${draftPhoto ? `<div class="person-photo-upload-preview">
          <div class="person-photo-upload-thumb">${renderPhotoThumbnail(draftPhoto, { label: draftPhoto.filename })}</div>
          <div class="person-photo-upload-copy">
            <strong data-user-content>${escapeHtml(draftPhoto.filename)}</strong>
            <span class="muted">${escapeHtml(`${draftPhoto.width} × ${draftPhoto.height} · ${formatMediaBytes(draftPhoto.sizeBytes)}`)}</span>
            <button class="button secondary" type="button" data-person-photo-choose-file>${escapeHtml(albumsText('personPhoto.chooseDifferent'))}</button>
          </div>
        </div>` : `<div class="person-photo-upload-prompt">
          ${icon.import}
          <strong>${escapeHtml(albumsText('personPhoto.dropHere'))}</strong>
          <p>${escapeHtml(albumsText('personPhoto.uploadLimit', { mb: maxMegabytes }))}</p>
          <button class="button primary" type="button" data-person-photo-choose-file>${escapeHtml(albumsText('personPhoto.choosePhoto'))}</button>
        </div>`}
      </div>
      ${state.personPhotoPicker.uploadError ? `<div class="person-photo-upload-error" role="alert">${escapeHtml(state.personPhotoPicker.uploadError)}</div>` : ''}`;
}

function renderPersonPhotoRegionMedia(
    photo,
    region,
    className = ''
)
{
    scheduleFaceRegionPosition();
    return `
        <span
          class="person-photo-region-preview ${
                escapeHtml(className)
            }"
          data-face-region-media data-face-region="${faceRegionAttribute(region)}">
          ${photo.src ? `<img src="${escapeHtml(photo.src)}" alt="" draggable="false">` : renderPhotoThumbnail(photo)}
        </span>
      `;
}

// Labels and names arrive display-ready from callers; defaults are keyed here.
function renderFaceRegionSelector(photo, region, label = albumsText('faceRegion.select'), otherRegions = [], boxLabel = albumsText('faceRegion.box'), activeName = '')
{
    const rect = normalizeFaceRegion(region, FACE_REGION_MIN);
    const aspect = (Number(photo.width) || 1) / (Number(photo.height) || 1);
    return `<div class="face-region-selector" data-face-region-selector style="--photo-aspect:${aspect};aspect-ratio:${aspect};width:min(100%,calc(52vh * ${aspect}),${520 * aspect}px)" aria-label="${escapeHtml(label)}">
        ${photo.src ? `<img src="${escapeHtml(photo.src)}" alt="" draggable="false">` : renderPhotoThumbnail(photo)}
        ${otherRegions.map(({ region: other, name, personId }) => {
            const bounds = normalizeFaceRegion(other, FACE_REGION_MIN);
            return bounds ? `<span class="face-region-other${bounds.y + bounds.height > .8 ? ' label-above' : ''}" data-face-region-other ${personId ? `data-person-id="${escapeHtml(personId)}" tabindex="0" role="button" aria-label="${escapeHtml(name)}"` : 'aria-hidden="true"'} title="${escapeHtml(name)}" style="left:${bounds.x * 100}%;top:${bounds.y * 100}%;width:${bounds.width * 100}%;height:${bounds.height * 100}%">${personId ? `<span class="face-region-name" data-user-content>${escapeHtml(name)}</span>` : ''}</span>` : '';
        }).join('')}
        ${rect ? `<div class="face-region-box${rect.y + rect.height > .8 ? ' label-above' : ''}" data-face-region-box tabindex="0" role="group" aria-label="${escapeHtml(boxLabel)}" style="left:${rect.x * 100}%;top:${rect.y * 100}%;width:${rect.width * 100}%;height:${rect.height * 100}%">${activeName ? `<span class="face-region-name" data-user-content>${escapeHtml(activeName)}</span>` : ''}<span class="face-region-handle" data-face-region-resize aria-hidden="true"></span></div>` : ''}
      </div>`;
}

function bindFaceRegionSelector(root, getRegion, setRegion, boxLabel = albumsText('faceRegion.box'), onCommit = null)
{
    const stage = root.querySelector('[data-face-region-selector]');
    if (!stage) return;
    let drag = null;
    const update = region =>
    {
        let normalized = normalizeFaceRegion(region, FACE_REGION_MIN);
        normalized = normalizeFaceRegion(setRegion(normalized) || normalized, FACE_REGION_MIN);
        let box = stage.querySelector('[data-face-region-box]');
        if (!box && normalized)
        {
            box = document.createElement('div');
            box.className = 'face-region-box';
            box.dataset.faceRegionBox = '';
            box.tabIndex = 0;
            box.setAttribute('role', 'group');
            box.setAttribute('aria-label', boxLabel);
            box.innerHTML = '<span class="face-region-handle" data-face-region-resize aria-hidden="true"></span>';
            stage.appendChild(box);
        }
        if (box && normalized)
        {
            Object.assign(box.style, {
                left: `${normalized.x * 100}%`, top: `${normalized.y * 100}%`,
                width: `${normalized.width * 100}%`, height: `${normalized.height * 100}%`
            });
        }
        else if (box) box.remove();
    };
    stage.addEventListener('pointerdown', event =>
    {
        if (event.button !== 0 || event.target.closest('[data-face-region-other]')) return;
        const bounds = stage.getBoundingClientRect();
        const box = event.target.closest('[data-face-region-box]');
        const current = getRegion();
        const mode = event.target.closest('[data-face-region-resize]') ? 'resize' : box ? 'move' : 'draw';
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        drag = { mode, x, y, start: current || FACE_REGION_DEFAULT, previous: current };
        if (mode === 'draw') update({ x, y, width: FACE_REGION_MIN, height: FACE_REGION_MIN });
        stage.setPointerCapture(event.pointerId);
        event.preventDefault();
    });
    stage.addEventListener('pointermove', event =>
    {
        if (!drag) return;
        const bounds = stage.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        if (drag.mode === 'move') update({ ...drag.start, x: drag.start.x + x - drag.x, y: drag.start.y + y - drag.y });
        else if (drag.mode === 'resize') update({ ...drag.start, width: x - drag.start.x, height: y - drag.start.y });
        else update({ x: Math.min(drag.x, x), y: Math.min(drag.y, y), width: Math.abs(x - drag.x), height: Math.abs(y - drag.y) });
    });
    const finish = event =>
    {
        if (!drag) return;
        const gesture = drag;
        drag = null;
        if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
        if (event.type === 'pointercancel') update(gesture.previous);
        else onCommit?.({ keyboard: false });
    };
    stage.addEventListener('pointerup', finish);
    stage.addEventListener('pointercancel', finish);
    stage.addEventListener('keydown', event =>
    {
        if (!event.target.matches('[data-face-region-box]') || !event.key.startsWith('Arrow')) return;
        const rect = getRegion();
        if (!rect) return;
        const step = event.ctrlKey ? 0.01 : 0.025;
        const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        update(event.shiftKey ? { ...rect, width: rect.width + dx, height: rect.height + dy } : { ...rect, x: rect.x + dx, y: rect.y + dy });
        onCommit?.({ keyboard: true });
        event.preventDefault();
    });
}

function renderPersonPhotoAdjustStage()
{
    const photo = personPhotoPickerSourcePhoto();
    if (!photo) return `<div class="panel-muted">${escapeHtml(albumsText('personPhoto.selectedUnavailable'))}</div>`;
    const region = normalizeFaceRegion(state.personPhotoPicker.region, FACE_REGION_MIN) || FACE_REGION_DEFAULT;
    return `<div class="person-photo-adjust-layout">
        <div class="person-photo-crop-column">
          ${renderFaceRegionSelector(photo, region)}
          <p class="person-photo-crop-hint">${escapeHtml(albumsText('personPhoto.cropHint'))}</p>
          <button class="person-photo-tool-button" type="button" data-person-photo-reset>${escapeHtml(albumsText('personPhoto.resetArea'))}</button>
        </div>
        <aside class="person-photo-preview-column" aria-label="${escapeHtml(albumsText('personPhoto.previews'))}">
          <div class="person-photo-preview-card"><strong>${escapeHtml(albumsText('personPhoto.treePreview'))}</strong><div class="person-photo-preview-avatar tree">${renderPersonPhotoRegionMedia(photo, region)}</div></div>
          <div class="person-photo-preview-card"><strong>${escapeHtml(albumsText('personPhoto.profilePreview'))}</strong><div class="person-photo-preview-avatar profile">${renderPersonPhotoRegionMedia(photo, region)}</div></div>
        </aside>
      </div>`;
}

function renderPersonPhotoSharedChooseModal(person)
{
    const picker = state.personPhotoPicker;
    const upload = picker.sourceTab === 'upload';
    const filters = picker.filters || { favorite: false, person: '', tagged: true };
    const pickerText = key => i18nT(`shared:picker.${key}`);
    const uploadLabel = i18nT('shared:mediaPicker.uploadPhotos');
    openModal(`<section class="modal resource-picker person-photo-shared-modal ${upload ? `rp-upload-staging ${picker.uploadDraft ? 'has-items' : ''}` : ''}"
      data-resource-picker="photos" data-person-photo-picker role="dialog" aria-modal="true" aria-labelledby="personPhotoPickerTitle">
      ${renderPersonPhotoPickerHeader(person)}
      <div class="rp-toolbar">
        <button class="button secondary" type="button" data-person-photo-tab="project">${icon.folder}<span>${escapeHtml(pickerText('browse'))}</span></button>
        <label class="app-search-field rp-search">${icon.search}<input type="search" data-person-photo-search value="${escapeHtml(picker.search)}" aria-label="${escapeHtml(pickerText('search'))}" placeholder="${escapeHtml(pickerText('search'))}"></label>
        <button class="icon-button ${filters.tagged ? 'is-active' : ''}" type="button" data-person-photo-filter-button aria-label="${escapeHtml(pickerText('filters'))}" aria-expanded="false" aria-pressed="${Boolean(filters.tagged)}" title="${escapeHtml(pickerText('filters'))}">${icon.filter}</button>
        <div class="rp-sort">${icon.sortLines}<select data-person-photo-sort aria-label="${escapeHtml(pickerText('sort'))}">
          <option value="name" ${picker.sort === 'name' ? 'selected' : ''}>${escapeHtml(pickerText('sortName'))}</option>
          <option value="updated" ${picker.sort === 'updated' ? 'selected' : ''}>${escapeHtml(pickerText('sortUpdated'))}</option>
          <option value="date" ${picker.sort === 'date' ? 'selected' : ''}>${escapeHtml(pickerText('sortPhotoDate'))}</option>
        </select><span class="rp-sort-chevron" aria-hidden="true">${icon.chevron}</span></div>
        <button class="button secondary rp-create" type="button" data-person-photo-show-upload>${icon.plus}<span>${escapeHtml(uploadLabel)}</span></button>
      </div>
      <nav class="rp-path" aria-label="${escapeHtml(pickerText('location'))}"><span class="rp-path-icon" aria-hidden="true">${icon.folder}</span><span aria-current="page">${escapeHtml(upload ? uploadLabel : i18nT('shared:mediaPicker.allPhotos'))}</span></nav>
      <div class="rp-content" tabindex="-1">${upload ? renderPersonPhotoUploadPanel() : `<div data-person-photo-project-results>${renderPersonPhotoProjectResults()}</div>`}</div>
      <footer class="modal-footer"><div>${person.primaryPhotoId ? `<button class="button secondary" type="button" data-person-photo-remove-current>${escapeHtml(albumsText('personPhoto.removeCurrent'))}</button>` : ''}</div>
        <div class="modal-footer-actions"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button primary" type="button" data-person-photo-continue ${personPhotoPickerHasSource() ? '' : 'disabled'}>${escapeHtml(albumsText('personPhoto.continue'))}</button></div></footer>
    </section>`);
    rpEnhanceSortControl(modalBackdrop.querySelector('.person-photo-shared-modal'), '[data-person-photo-sort]');
    bindPersonPhotoPickerModal();
    const root = modalBackdrop.querySelector('.person-photo-shared-modal');
    root.querySelector('[data-person-photo-filter-button]').addEventListener('click', () =>
    {
        const existing = root.querySelector('.rp-filter-panel');
        if (existing) { existing.remove(); return; }
        const panel = document.createElement('section');
        panel.className = 'rp-filter-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', pickerText('filters'));
        const schema = rpPhotoFilterSchema(person.projectId, { tagged: true });
        panel.innerHTML = rpFilterPanelMarkup(schema, filters, 'person-photo-filter');
        root.append(panel);
        const trigger = root.querySelector('[data-person-photo-filter-button]');
        const bounds = root.getBoundingClientRect();
        const target = trigger.getBoundingClientRect();
        panel.style.top = `${target.bottom - bounds.top + 8}px`;
        panel.style.right = bounds.width <= 600 ? '12px' : '24px';
        panel.style.maxHeight = `${Math.max(180, bounds.bottom - target.bottom - 100)}px`;
        trigger.setAttribute('aria-expanded', 'true');
        bindSharedFilterFields(panel, { schema, values: filters, prefix: 'person-photo-filter', onChange: values =>
        {
            picker.filters = values;
            trigger.classList.toggle('is-active', Boolean(values.tagged));
            trigger.setAttribute('aria-pressed', String(Boolean(values.tagged)));
            updatePersonPhotoProjectResults();
        } });
        panel.querySelector('[data-rp-action="reset-filters"]').addEventListener('click', () =>
        {
            picker.filters = { favorite: false, person: '', tagged: false };
            trigger.classList.remove('is-active');
            trigger.setAttribute('aria-pressed', 'false');
            panel.remove();
            trigger.setAttribute('aria-expanded', 'false');
            updatePersonPhotoProjectResults();
        });
        panel.querySelector('[data-rp-action="close-filters"]').addEventListener('click', () =>
        {
            panel.remove();
            trigger.setAttribute('aria-expanded', 'false');
            trigger.focus();
        });
        panel.addEventListener('keydown', event =>
        {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            panel.remove(); trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
        });
        rpFocusFilterPanel(panel);
    });
    root.addEventListener('pointerdown', event =>
    {
        if (event.target.closest('.rp-filter-panel,[data-person-photo-filter-button]')) return;
        root.querySelector('.rp-filter-panel')?.remove();
        root.querySelector('[data-person-photo-filter-button]').setAttribute('aria-expanded', 'false');
    });
}

function renderPersonPhotoPickerHeader(person)
{
    const name = peopleDisplayPersonName(person) || albumsText('avatar.person');
    return `<header class="modal-header"><div><h2 id="personPhotoPickerTitle">${escapeHtml(albumsText('personPhoto.title', { name }))}</h2>
        <p>${escapeHtml(albumsText('personPhoto.subtitle'))}</p></div>
        <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></header>`;
}

function renderPersonPhotoPickerModal()
{
    const person = personPhotoPickerPerson();
    if (!person) return;
    if (state.personPhotoPicker.step !== 'adjust')
    {
        renderPersonPhotoSharedChooseModal(person);
        return;
    }
    const stepLabel = albumsText('personPhoto.adjustPhoto');
    openModal(`<div class="modal person-photo-picker-modal" data-person-photo-picker
        role="dialog" aria-modal="true" aria-labelledby="personPhotoPickerTitle">
        ${renderPersonPhotoPickerHeader(person)}
        <div class="modal-body person-photo-picker-body">
          <div class="person-photo-picker-step" aria-label="${escapeHtml(stepLabel)}">${escapeHtml(stepLabel)}</div>
          ${renderPersonPhotoAdjustStage()}
        </div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-person-photo-back>${escapeHtml(albumsText('personPhoto.back'))}</button>
          <div class="modal-footer-actions">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="button" data-person-photo-use>${escapeHtml(albumsText('personPhoto.usePhoto'))}</button>
          </div>
        </div>
      </div>`);
    bindPersonPhotoPickerModal();
}

function bindPersonPhotoProjectResultActions(root = modalBackdrop)
{
    root.querySelectorAll('[data-person-photo-candidate]').forEach(button => button.addEventListener('click', () =>
    {
        const nextId = button.dataset.personPhotoCandidate;
        if (nextId !== state.personPhotoPicker.selectedPhotoId)
        {
            state.personPhotoPicker.selectedPhotoId = nextId;
            state.personPhotoPicker.uploadToken = ++nextPersonPhotoUploadRequestId;
            if (nextId !== state.personPhotoPicker.initialPhotoId) state.personPhotoPicker.dirty = true;
        }
        updatePersonPhotoProjectResults();
        const continueButton = modalBackdrop.querySelector('[data-person-photo-continue]');
        if (continueButton) continueButton.disabled = !personPhotoPickerHasSource();
        modalBackdrop.querySelector(`[data-person-photo-candidate="${CSS.escape(nextId)}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelector('[data-person-photo-clear-search]')?.addEventListener('click', () =>
    {
        state.personPhotoPicker.search = '';
        renderPersonPhotoPickerModal();
    });
    root.querySelectorAll('[data-person-photo-browse-all]').forEach(button => button.addEventListener('click', () =>
    {
        state.personPhotoPicker.sourceTab = 'project';
        state.personPhotoPicker.projectScope = 'all';
        state.personPhotoPicker.filters = { favorite: false, person: '', tagged: false };
        state.personPhotoPicker.search = '';
        renderPersonPhotoPickerModal();
    }));
    root.querySelectorAll('[data-person-photo-show-upload]').forEach(button => button.addEventListener('click', () =>
    {
        state.personPhotoPicker.sourceTab = 'upload';
        renderPersonPhotoPickerModal();
    }));
}

function updatePersonPhotoProjectResults()
{
    const host = modalBackdrop.querySelector('[data-person-photo-project-results]');
    if (!host) return;
    host.innerHTML = renderPersonPhotoProjectResults();
    bindPersonPhotoProjectResultActions(host);
}

function readPersonPhotoFile(file)
{
    return new Promise((resolve, reject) =>
    {
        const reader = new FileReader();
        reader.addEventListener('load', () => resolve(String(reader.result || '')));
        reader.addEventListener('error', () => reject(new Error(i18nT('shared:upload.fileUnreadable'))));
        reader.readAsDataURL(file);
    });
}

function loadPersonPhotoDimensions(src)
{
    return new Promise((resolve, reject) =>
    {
        const image = new Image();
        image.addEventListener('load', () => resolve({ width: image.naturalWidth, height: image.naturalHeight }));
        image.addEventListener('error', () => reject(new Error(i18nT('shared:upload.fileNotImage'))));
        image.src = src;
    });
}

async function processPersonPhotoUpload(file)
{
    const picker = state.personPhotoPicker;
    if (!picker?.open || !file) return;
    const pickerPersonId = picker.personId;
    const uploadToken = picker.uploadToken = ++nextPersonPhotoUploadRequestId;
    picker.uploadError = '';
    if (!PHOTO_UPLOAD_ALLOWED_TYPES.includes(file.type))
    {
        picker.uploadError = albumsText('personPhoto.unsupportedType');
        renderPersonPhotoPickerModal();
        return;
    }
    if (file.size > PHOTO_UPLOAD_MAX_BYTES)
    {
        picker.uploadError = albumsText('personPhoto.tooLarge', { mb: Math.round(PHOTO_UPLOAD_MAX_BYTES / (1024 * 1024)) });
        renderPersonPhotoPickerModal();
        return;
    }
    try
    {
        const draft = await createPhotoUploadDraft(file);
        if (state.personPhotoPicker !== picker || !picker.open || picker.personId !== pickerPersonId
            || picker.uploadToken !== uploadToken)
        {
            if (typeof revokePersonPhotoDraftUrl === 'function') revokePersonPhotoDraftUrl(draft);
            else if (draft?.src && /^blob:/i.test(draft.src) && typeof URL?.revokeObjectURL === 'function')
                URL.revokeObjectURL(draft.src);
            return;
        }
        picker.uploadDraft = draft;
        picker.selectedPhotoId = null;
        picker.uploadError = '';
        picker.dirty = true;
    }
    catch (error)
    {
        if (state.personPhotoPicker !== picker || !picker.open || picker.personId !== pickerPersonId
            || picker.uploadToken !== uploadToken) return;
        picker.uploadDraft = null;
        picker.uploadError = albumsText('personPhoto.cannotRead');
    }
    renderPersonPhotoPickerModal();
}

function initializePersonPhotoRegion()
{
    const person = personPhotoPickerPerson();
    const source = personPhotoPickerSourcePhoto();
    if (!person || !source) return false;
    state.personPhotoPicker.region = normalizeFaceRegion(photoPersonRegion(source, person.id), FACE_REGION_MIN) || { ...FACE_REGION_DEFAULT };
    state.personPhotoPicker.step = 'adjust';
    return true;
}

function photoUploadFileSignature(
    file
)
{
    return [
        file?.name || '',
        file?.size || 0,
        file?.type || '',
        file?.lastModified || 0
    ].join(':');
}

// Upload validation errors carry a stable `code` for callers that show their
// own copy; the message is already localized for callers that show it as is.
function photoUploadDraftError(code, key, options)
{
    const error = new Error(i18nT(`shared:upload.${key}`, options));
    error.code = code;
    return error;
}

async function createPhotoUploadDraft(
    file,
    {
        idPrefix =
            'photo-upload-draft'
    } = {}
)
{
    const fileName =
        file.name || i18nT('shared:mediaPicker.untitledFile');

    if (
        !PHOTO_UPLOAD_ALLOWED_TYPES
            .includes(file.type)
    )
    {
        throw photoUploadDraftError('unsupported-type', 'fileUnsupportedType', { name: fileName });
    }

    if (
        file.size
          > PHOTO_UPLOAD_MAX_BYTES
    )
    {
        throw photoUploadDraftError('too-large', 'fileTooLarge', {
            name: fileName,
            mb: Math.round(PHOTO_UPLOAD_MAX_BYTES / (1024 * 1024))
        });
    }

    const src = await readPersonPhotoFile(file);
    const dimensions = await inspectUploadImage(file, { src, maxBytes: PHOTO_UPLOAD_MAX_BYTES });

    if (
        !dimensions.width
        || !dimensions.height
    )
    {
        throw photoUploadDraftError('invalid-dimensions', 'fileInvalidDimensions', { name: fileName });
    }

    return {
        id:
          `${idPrefix}-${
              Date.now()
          }-${
              Math.random()
                  .toString(36)
                  .slice(2, 9)
          }`,

        signature:
          photoUploadFileSignature(
              file
          ),

        file,
        src,

        filename:
          file.name
          || 'Uploaded photo',

        mimeType:
          file.type,

        width:
          dimensions.width,

        height:
          dimensions.height,

        sizeBytes:
          file.size
    };
}

function photoUploadDraftIsValid(
    draft
)
{
    return Boolean(
        draft
        && PHOTO_UPLOAD_ALLOWED_TYPES
            .includes(
                draft.mimeType
            )
        && Number(
            draft.sizeBytes
        ) <= PHOTO_UPLOAD_MAX_BYTES
        && Number(
            draft.width
        ) > 0
        && Number(
            draft.height
        ) > 0
        && draft.src
    );
}

function uniquePhotoUploadId(
    prefix =
        'photo-upload'
)
{
    const safePrefix =
        String(prefix)
            .replace(
                /[^a-z0-9_-]+/gi,
                '-'
            );

    const base =
        `${safePrefix}-${Date.now()}`;

    let id = base;
    let suffix = 2;

    while (getPhoto(id))
    {
        id =
            `${base}-${suffix}`;

        suffix += 1;
    }

    return id;
}

function createMediaFromPhotoUpload({
    projectId,
    draft,
    personIds = [],
    changes = null,
    idPrefix =
        'photo-upload'
})
{
    if (
        !projectId
        || !photoUploadDraftIsValid(
            draft
        )
    )
    {
        return null;
    }

    const now =
        new Date()
            .toISOString();

    const title =
        String(
            draft.filename
          || 'Uploaded photo'
        )
            .replace(
                /\.[^.]+$/,
                ''
            )
        || 'Uploaded photo';

    const photo = {
        id:
          uniquePhotoUploadId(
              idPrefix
          ),

        projectId,
        kind:
          'photo',

        title,

        filename:
          draft.filename,

        src:
          draft.src,

        mimeType:
          draft.mimeType,

        width:
          draft.width,

        height:
          draft.height,

        sizeBytes:
          draft.sizeBytes,



        personIds:
          [
              ...new Set(
                  personIds
              )
          ].filter(personId =>
              getPerson(personId)
                  ?.projectId
              === projectId
          ),

        albumIds:
          [],

        date:
          emptyGenealogyDate(
              'Exact date'
          ),

        placeId:
          null,

        placeText:
          '',

        caption:
          '',

        favorite:
          false,

        createdAt:
          now,

        updatedAt:
          now
    };

    sampleData.media.push(
        photo
    );
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId,
            category: 'photo',
            action: 'added',
            module: 'Albums',
            targetId: photo.id,
            targetType: 'photo',
            label: photo.title || photo.filename || 'Photo'
        });
    }
    if (changes) recordProjectMutation(changes, projectId, 'media');
    else markPrototypeSessionEdited(projectId, ['media'], { placeReferences: false });

    return photo;
}

function ensurePhotoPersonTag(photo, person)
{
    photo.personIds = [...new Set([...(photo.personIds || []), person.id])]
        .filter(personId => getPerson(personId)?.projectId === photo.projectId);
    photo.updatedAt = new Date().toISOString();
}

function renderAfterPersonConnectedResourcesChanged()
{
    if (
        state.activeModule
        === 'Family Tree'
    )
    {
        /*
        * Only the person inspector changed.
        * Preserve the tree canvas and its
        * current viewport.
        */
        rerenderPersonSidebarContext(
            'tree'
        );

        return;
    }

    if (
        state.activeModule
        === 'People'
    )
    {
        if (
            state.peopleView
          === 'profile'
        )
        {
            /*
          * Profile needs its Photos card and
          * count rebuilt, but its page scroll
          * should remain stable.
          */
            const scrollTop =
                main.scrollTop;

            renderPeople();

            requestAnimationFrame(() =>
            {
                main.scrollTop =
                    scrollTop;
            });

            return;
        }

        /*
        * In the People directory, only the
        * right-side inspector needs updating.
        * Keeping the directory DOM intact also
        * preserves table scroll and focus.
        */
        rerenderPersonSidebarContext(
            'people'
        );

        return;
    }

    render();
}

function renderAfterPersonPrimaryPhotoChange()
{
    if (state.activeModule === 'Family Tree')
    {
        renderFamilyTreePreserveScroll();
        return;
    }
    if (state.activeModule === 'People')
    {
        const mainScrollTop = main.scrollTop;
        const tableWrap = main.querySelector('.people-table-wrap');
        const tableScrollTop = tableWrap?.scrollTop || 0;
        const tableScrollLeft = tableWrap?.scrollLeft || 0;
        renderPeople();
        requestAnimationFrame(() =>
        {
            main.scrollTop = mainScrollTop;
            const nextTableWrap = main.querySelector('.people-table-wrap');
            if (nextTableWrap)
            {
                nextTableWrap.scrollTop = tableScrollTop;
                nextTableWrap.scrollLeft = tableScrollLeft;
            }
        });
        return;
    }
    if (state.activeModule === 'Albums')
    {
        const mainScrollTop =
            main.scrollTop;

        const detailPane =
            main.querySelector(
                '.albums-detail'
            );

        const detailScrollTop =
            detailPane?.scrollTop
          || 0;

        renderAlbums();

        requestAnimationFrame(() =>
        {
            main.scrollTop =
                mainScrollTop;

            const nextDetailPane =
                main.querySelector(
                    '.albums-detail'
                );

            if (nextDetailPane)
            {
                nextDetailPane.scrollTop =
                    detailScrollTop;
            }
        });

        return;
    }
    render();
}

function applyPersonPrimaryPhoto({ personId, existingPhotoId = '', uploadDraft = null, region = null } = {})
{
    const person = getPerson(personId);
    if (!person) return false;
    const changes = new Map();
    let photo = null;
    if (uploadDraft)
    {
        if (
            !photoUploadDraftIsValid(
                uploadDraft
            )
        )
        {
            state.personPhotoPicker
                .uploadError =
                    albumsText('personPhoto.uploadInvalid');

            state.personPhotoPicker.step =
                'choose';

            state.personPhotoPicker
                .sourceTab =
                    'upload';

            renderPersonPhotoPickerModal();

            return false;
        }

        photo =
            createMediaFromPhotoUpload({
                projectId:
              person.projectId,

                draft:
              uploadDraft,
                changes,

                personIds: [
                    person.id
                ],

                idPrefix:
              `photo-${person.id}`
            });
    }
    else
    {
        photo =
            getPhoto(
                existingPhotoId,
                {
                    projectId:
                person.projectId
                }
            );
    }
    if (!photo) return false;
    ensurePhotoPersonTag(photo, person);
    setPhotoPersonRegion(photo, person.id, region, changes);
    setPersonPrimaryPhoto(person.id, photo.id, null, { rerender: false, notify: false, changes });
    markPrototypeProjectsEdited(changes, { placeReferences: false });
    const name = peopleDisplayPersonName(person) || albumsText('avatar.person');
    resetPersonPhotoPickerState();
    closeModal({ force: true });
    renderAfterPersonPrimaryPhotoChange();
    showToast(albumsText('toasts.profilePhotoUpdated', { name }));
    return true;
}

function removeCurrentPersonPhoto()
{
    const person = personPhotoPickerPerson();
    if (!person?.primaryPhotoId) return;
    const name = peopleDisplayPersonName(person) || albumsText('avatar.person');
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
    resetPersonPhotoPickerState();
    closeModal({ force: true });
    renderAfterPersonPrimaryPhotoChange();
    showToast(albumsText('toasts.profilePhotoRemoved', { name }));
}

function openPersonPhotoDiscardConfirm()
{
    if (
        document.getElementById(
            'personPhotoDiscardOverlay'
        )
    )
    {
        return;
    }

    const overlay =
        document.createElement('div');

    overlay.className =
        'add-person-mini-backdrop';

    overlay.id =
        'personPhotoDiscardOverlay';

    overlay.dataset.modalOverlay = '';

    overlay.innerHTML = `
        <div class="add-person-mini-card" role="alertdialog" aria-modal="true" aria-labelledby="personPhotoDiscardTitle">
          <div class="add-person-mini-head">
            <div>
              <h3 id="personPhotoDiscardTitle">${escapeHtml(peopleText('editor.photoDiscardTitle'))}</h3>
              <p>${escapeHtml(peopleText('editor.photoDiscardBody'))}</p>
            </div>
          </div>

          <div class="add-person-mini-footer">
            <button class="button secondary" type="button" data-person-photo-continue-editing data-modal-overlay-cancel>${escapeHtml(peopleText('editor.continueEditing'))}</button>
            <button class="button danger" type="button" data-person-photo-discard>${escapeHtml(peopleText('editor.discardChanges'))}</button>
          </div>
        </div>
      `;

    let backdropDismissBinding = null;

    const removeOverlay = () =>
    {
        backdropDismissBinding?.destroy();
        backdropDismissBinding = null;
        overlay.remove();
    };

    document.body.appendChild(overlay);

    backdropDismissBinding =
        bindIntentionalBackdropDismiss(
            overlay,
            removeOverlay
        );

    overlay
        .querySelector(
            '[data-person-photo-continue-editing]'
        )
        ?.addEventListener(
            'click',
            removeOverlay
        );

    overlay
        .querySelector(
            '[data-person-photo-discard]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                removeOverlay();
                resetPersonPhotoPickerState();
                closeModal({
                    force: true
                });
            }
        );

    overlay
        .querySelector(
            '[data-person-photo-continue-editing]'
        )
        ?.focus();
}

function bindPersonPhotoPickerModal()
{
    // Unsaved choices ask before the picker closes; closing resets it.
    modalBackdrop.beforeClose = () =>
    {
        if (!state.personPhotoPicker.dirty) return true;
        openPersonPhotoDiscardConfirm();
        return false;
    };
    modalBackdrop.onCleanup = resetPersonPhotoPickerState;
    modalBackdrop.querySelectorAll('[data-person-photo-tab]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            state.personPhotoPicker.sourceTab = button.dataset.personPhotoTab;
            state.personPhotoPicker.uploadError = '';
            renderPersonPhotoPickerModal();
        });
        button.addEventListener('keydown', event =>
        {
            if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            state.personPhotoPicker.sourceTab = state.personPhotoPicker.sourceTab === 'project' ? 'upload' : 'project';
            renderPersonPhotoPickerModal();
            modalBackdrop.querySelector(`[data-person-photo-tab="${state.personPhotoPicker.sourceTab}"]`)?.focus();
        });
    });
    modalBackdrop.querySelector('[data-person-photo-search]')?.addEventListener('input', event =>
    {
        state.personPhotoPicker.search = event.target.value;
        updatePersonPhotoProjectResults();
    });
    modalBackdrop.querySelector('[data-person-photo-sort]')?.addEventListener('change', event =>
    {
        state.personPhotoPicker.sort = event.target.value;
        updatePersonPhotoProjectResults();
    });
    bindPersonPhotoProjectResultActions(modalBackdrop);
    const fileInput = modalBackdrop.querySelector('[data-person-photo-file]');
    modalBackdrop.querySelector('[data-person-photo-choose-file]')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', () => processPersonPhotoUpload(fileInput.files?.[0]));
    const dropzone = modalBackdrop.querySelector('[data-person-photo-dropzone]');
    if (dropzone)
    {
        ['dragenter', 'dragover'].forEach(type => dropzone.addEventListener(type, event =>
        {
            event.preventDefault();
            dropzone.classList.add('is-dragging');
        }));
        ['dragleave', 'drop'].forEach(type => dropzone.addEventListener(type, event =>
        {
            event.preventDefault();
            dropzone.classList.remove('is-dragging');
        }));
        dropzone.addEventListener('drop', event => processPersonPhotoUpload(event.dataTransfer?.files?.[0]));
    }
    modalBackdrop.querySelector('[data-person-photo-continue]')?.addEventListener('click', () =>
    {
        if (!initializePersonPhotoRegion()) return;
        renderPersonPhotoPickerModal();
    });
    modalBackdrop.querySelector('[data-person-photo-back]')?.addEventListener('click', () =>
    {
        state.personPhotoPicker.step = 'choose';
        renderPersonPhotoPickerModal();
    });
    modalBackdrop.querySelector('[data-person-photo-reset]')?.addEventListener('click', () =>
    {
        state.personPhotoPicker.region = { ...FACE_REGION_DEFAULT };
        renderPersonPhotoPickerModal();
    });
    modalBackdrop.querySelector('[data-person-photo-use]')?.addEventListener('click', () =>
    {
        const uploadDraft = state.personPhotoPicker.sourceTab === 'upload'
            ? state.personPhotoPicker.uploadDraft
            : null;
        applyPersonPrimaryPhoto({
            personId: state.personPhotoPicker.personId,
            existingPhotoId: uploadDraft ? '' : state.personPhotoPicker.selectedPhotoId,
            uploadDraft,
            region: state.personPhotoPicker.region
        });
    });
    modalBackdrop.querySelector('[data-person-photo-remove-current]')?.addEventListener('click', removeCurrentPersonPhoto);
    bindFaceRegionSelector(modalBackdrop,
        () => state.personPhotoPicker.region,
        region =>
        {
            state.personPhotoPicker.region = region;
            state.personPhotoPicker.dirty = true;
            modalBackdrop.querySelectorAll('.person-photo-region-preview').forEach(preview =>
            {
                preview.dataset.faceRegion = JSON.stringify(region);
                positionFaceRegionMedia(preview);
            });
        });
}

function openPersonPhotoPicker(personId)
{
    const person = getPerson(personId);
    if (!person) return;
    const projectPhotos = getProjectPhotos(person.projectId);
    const hasTaggedPhotos = projectPhotos.some(photo => photoIsTaggedWithPerson(photo, person));
    const activePrimary = getPhoto(person.primaryPhotoId, { projectId: person.projectId });
    resetPersonPhotoPickerState();
    Object.assign(state.personPhotoPicker, {
        open: true,
        personId: person.id,
        sourceTab: projectPhotos.length ? 'project' : 'upload',
        projectScope: hasTaggedPhotos ? 'tagged' : 'all',
        filters: { favorite: false, person: '', tagged: hasTaggedPhotos },
        selectedPhotoId: activePrimary?.id || null,
        initialPhotoId: person.primaryPhotoId || null,
        region: photoPersonRegion(activePrimary, person.id)
    });
    renderPersonPhotoPickerModal();
}

function openPersonPhotoAdjuster(
    personId,
    photoId
)
{
    const person =
        getPerson(personId);

    const photo = getPhoto(
        photoId,
        {
            projectId:
            person?.projectId || ''
        }
    );

    const isValidRelationship =
        Boolean(
            person
          && photo
          && photo.projectId
            === person.projectId
          && (
              photo.personIds || []
          ).includes(person.id)
        );

    if (!isValidRelationship)
    {
        showToast(albumsText('toasts.photoUnavailableForPerson'));

        return false;
    }

    resetPersonPhotoPickerState();

    Object.assign(
        state.personPhotoPicker,
        {
            open: true,
            personId: person.id,
            step: 'choose',
            sourceTab: 'project',
            projectScope: 'tagged',
            search: '',
            selectedPhotoId: photo.id,
            initialPhotoId:
            person.primaryPhotoId
            || null,
            uploadDraft: null,
            uploadError: '',
            dirty:
            photo.id
            !== person.primaryPhotoId
        }
    );

    if (!initializePersonPhotoRegion())
    {
        resetPersonPhotoPickerState();

        showToast(albumsText('toasts.photoCouldNotPrepare'));

        return false;
    }

    renderPersonPhotoPickerModal();

    return true;
}

