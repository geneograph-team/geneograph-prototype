// Geneograph image and avatar pickers: project photos, uploads, batch placement and avatar crops.

function resetGeneographImagePickerState()
{
    geneoImageUploadRequestId += 1;

    state.geneoImagePicker = {
        open: false,
        mode: 'add',
        nodeId: null,
        personId: null,
        originNodeId: null,
        originLocation: 'card',
        step: 'choose',
        avatarRegion: null,
        sourceTab: 'project',
        addView: 'results',
        albumScopeId: '',
        imageSort: 'name',
        search: '',
        filters: { favorite: false, person: '', tagged: false },
        selectedProjectPhotoIds: [],
        uploadDrafts: [],
        addUploadsToAlbum: false,
        uploadAlbumId: '',
        uploadErrors: [],
        uploadBusy: false
    };
}

function geneoImagePickerProjectId()
{
    return selectedGeneographBoard()?.projectId || '';
}

function geneoImagePickerProjectPhotos()
{
    const projectId = geneoImagePickerProjectId();
    const query = state.geneoImagePicker.search
        .trim()
        .toLowerCase();

    const tokens = personSearchTokens(query);
    return getProjectPhotos(projectId)
        .filter(photo => !photo.deletedAt)
        .filter(photo => photoMatchesSearch(photo, query, tokens));
}

function geneoImagePickerSelectedProjectIds()
{
    return new Set(
        state.geneoImagePicker.selectedProjectPhotoIds || []
    );
}

function geneoImageUploadDraftAsPhoto(draft)
{
    if (!draft) return null;

    return {
        id: draft.id,
        kind: 'photo',
        title: geneoFilenameStem(draft.filename),
        filename: draft.filename,
        src: draft.src,
        mimeType: draft.mimeType,
        width: draft.width,
        height: draft.height,
        sizeBytes: draft.sizeBytes,

    };
}

function geneoImagePickerSelectedSources()
{
    const picker = state.geneoImagePicker;
    const projectId = geneoImagePickerProjectId();

    const projectSources = [
        ...geneoImagePickerSelectedProjectIds()
    ]
        .map(photoId =>
            getPhoto(photoId, { projectId })
        )
        .filter(photo => photo && !photo.deletedAt)
        .map(photo => ({
            scope: 'project',
            photo
        }));

    const uploadSources = (
        picker.uploadDrafts || []
    )
        .filter(photoUploadDraftIsValid)
        .map(draft => ({
            scope: 'board',
            photo: geneoImageUploadDraftAsPhoto(draft),
            draft
        }));

    /*
      * Replacement remains a single-source workflow. The active tab
      * determines whether the project photo or uploaded draft is used.
      */
    if (['replace', 'avatar'].includes(picker.mode))
    {
        return picker.sourceTab === 'upload'
            ? uploadSources.slice(0, 1)
            : projectSources.slice(0, 1);
    }

    /*
      * Add mode combines selections from both tabs so users can select
      * project photos, upload additional images, and add them together.
      */
    return [
        ...projectSources,
        ...uploadSources
    ];
}

function geneoImagePickerPendingCount()
{
    return geneoImagePickerSelectedSources().length;
}

function geneoImagePickerCountLabel(count)
{
    if (state.geneoImagePicker.mode === 'avatar') return count ? geneoText('pickers.photoSelected') : geneoText('pickers.noPhotoSelected');
    if (!count) return geneoText('pickers.noImagesSelected');

    return geneoText('imagePicker.imagesSelected', { count });
}

function geneoImagePickerActionLabel(count)
{
    if (state.geneoImagePicker.mode === 'avatar') return geneoText('pickers.adjustPhoto');
    if (state.geneoImagePicker.mode === 'replace')
    {
        return geneoText('inspector.replaceImage');
    }

    if (!count) return geneoText('pickers.addImages');

    return geneoText('imagePicker.addImages', { count });
}

function renderGeneographImageCandidate(photo)
{
    const selected =
        geneoImagePickerSelectedProjectIds().has(photo.id);

    const replacing =
        ['replace', 'avatar'].includes(state.geneoImagePicker.mode);

    const title = geneoImageRecordDisplayName(photo, null, true);

    const metadata = [
        photo.width && photo.height
            ? `${photo.width} × ${photo.height}`
            : '',
        formatPhotoDate(photo)
    ]
        .filter(Boolean)
        .join(' · ');

    const actionLabel = geneoText(replacing ? 'imagePicker.use' : selected ? 'imagePicker.deselect' : 'imagePicker.select', { name: title });

    return `
        <button
          class="
            person-photo-candidate
            person-photos-adder-candidate
          "
          type="button"
          data-geneo-image-candidate="${escapeHtml(photo.id)}"
          aria-pressed="${selected}"
          aria-label="${escapeHtml(actionLabel)}">

          <span class="person-photo-candidate-preview">
            ${renderPhotoThumbnail(photo, {
                label: title
            })}

            <span
              class="person-photos-adder-check"
              data-geneo-image-candidate-check
              ${selected ? '' : 'hidden'}
              aria-hidden="true">
              ${icon.check}
            </span>
          </span>

          <span class="person-photo-candidate-copy">
            <strong>${escapeHtml(title)}</strong>
            <span>
              ${escapeHtml(metadata || geneoText('image.projectPhoto'))}
            </span>
          </span>
        </button>
      `;
}

function renderGeneographImageProjectResults()
{
    const allPhotos = getProjectPhotos(
        geneoImagePickerProjectId()
    ).filter(photo => !photo.deletedAt);

    const photos = geneoImagePickerProjectPhotos();
    const hasSearch = Boolean(
        state.geneoImagePicker.search.trim()
    );

    if (!allPhotos.length)
    {
        return `
          <div class="person-photo-empty">
            <div>
              <strong>${escapeHtml(geneoText('imagePicker.noProjectPhotos'))}</strong>
              <span class="muted">
                ${escapeHtml(geneoText('imagePicker.uploadLocalHint'))}
              </span>
              <button
                class="button primary"
                type="button"
                data-geneo-image-show-upload>
                ${escapeHtml(geneoText('imagePicker.uploadNewImage'))}
              </button>
            </div>
          </div>
        `;
    }

    if (!photos.length)
    {
        return `
          <div class="person-photo-empty">
            <div>
              <strong>${escapeHtml(geneoText('imagePicker.noMatchingPhotos'))}</strong>

              <div class="person-photo-empty-actions">
                ${
                    hasSearch
                        ? `
                      <button
                        class="button secondary"
                        type="button"
                        data-geneo-image-clear-search>
                        ${escapeHtml(i18nT('shared:linkModals.clearSearch'))}
                      </button>
                    `
                        : ''
                }

                <button
                  class="button primary"
                  type="button"
                  data-geneo-image-show-upload>
                  ${escapeHtml(geneoText('imagePicker.uploadNewImage'))}
                </button>
              </div>
            </div>
          </div>
        `;
    }

    return `
        <div class="person-photo-candidate-grid">
          ${photos.map(renderGeneographImageCandidate).join('')}
        </div>
      `;
}

function renderGeneographImageProjectPanel()
{
    return `
        <div class="person-photo-project-panel">
          <div class="person-photo-project-controls">
            <label
              class="search-input"
              aria-label="${escapeHtml(geneoText('imagePicker.searchProjectPhotos'))}">
              ${icon.search}

              <input
                type="search"
                data-geneo-image-search
                value="${escapeHtml(state.geneoImagePicker.search)}"
                placeholder="${escapeHtml(geneoText('imagePicker.searchProjectPhotos'))}">
            </label>
          </div>

          <div
            class="person-photo-project-results"
            data-geneo-image-project-results>
            ${renderGeneographImageProjectResults()}
          </div>
        </div>
      `;
}

function renderGeneographImageUploadDraft(draft)
{
    const photo = geneoImageUploadDraftAsPhoto(draft);
    const title = draft.filename || i18nT('shared:mediaPicker.untitledPhoto');

    if (state.geneoImagePicker.mode === 'avatar')
    {
        return `<article class="person-photo-candidate person-photos-adder-upload-card">
          <span class="person-photo-candidate-preview">
            ${renderPhotoThumbnail(photo, { label: title })}
            <button class="person-photos-adder-upload-remove" type="button"
              data-geneo-image-remove-upload="${escapeHtml(draft.id)}"
              aria-label="${escapeHtml(`Remove ${title}`)}" title="${escapeHtml(geneoText('imagePicker.removeUpload'))}">${icon.close}</button>
          </span>
          <span class="person-photo-candidate-copy"><strong>${escapeHtml(title)}</strong>
            <span>${escapeHtml(`${draft.width} × ${draft.height} · ${formatMediaBytes(draft.sizeBytes)}`)}</span>
          </span>
        </article>`;
    }

    return `
        <article class="rp-upload-tile">
          <span class="rp-upload-tile-preview">
            ${renderPhotoThumbnail(photo, {
                label: title
            })}
          </span>
          <strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong>
          <small>${escapeHtml(`${draft.width} × ${draft.height} · ${formatMediaBytes(draft.sizeBytes)}`)}</small>
          <button class="rp-upload-remove" type="button"
            data-geneo-image-remove-upload="${escapeHtml(draft.id)}"
            aria-label="${escapeHtml(`${geneoText('pickers.remove')}: ${title}`)}"
            ${state.geneoImagePicker.uploadBusy ? 'disabled' : ''}>${icon.close}</button>
        </article>
      `;
}

function renderGeneographImageUploadErrors()
{
    const errors =
        state.geneoImagePicker.uploadErrors || [];

    if (!errors.length) return '';

    return `
        <div
          class="person-photos-adder-upload-errors"
          role="alert">
          <strong>
            ${
                geneoText('imagePicker.filesNotAdded', { count: errors.length })
            }
          </strong>

          <ul>
            ${errors
                .map(error => `
                <li>${escapeHtml(error)}</li>
              `)
                .join('')}
          </ul>
        </div>
      `;
}

function renderGeneographImageUploadPanel()
{
    const picker = state.geneoImagePicker;
    const drafts = picker.uploadDrafts || [];
    const replacing = ['replace', 'avatar'].includes(picker.mode);
    const adding = picker.mode === 'add';
    const albums = adding ? getProjectAlbums(geneoImagePickerProjectId()).filter(album => !album.deleted) : [];

    const maxMegabytes = Math.round(
        PHOTO_UPLOAD_MAX_BYTES / (1024 * 1024)
    );

    const promptTitle = replacing
        ? drafts.length
            ? geneoText('imagePicker.chooseDifferentImage')
            : geneoText('imagePicker.dropImage')
        : drafts.length
            ? geneoText('imagePicker.addMoreImages')
            : geneoText('imagePicker.dropImages');

    const chooseLabel = replacing
        ? drafts.length
            ? geneoText('imagePicker.chooseDifferentImage')
            : geneoText('imagePicker.chooseImage')
        : drafts.length
            ? geneoText('imagePicker.chooseMoreImages')
            : geneoText('imagePicker.chooseImages');

    if (adding || replacing)
    {
            const detail = geneoText('imagePicker.fileLimit', { mb: maxMegabytes });
        return `
          <div class="person-photo-picker-notice">${escapeHtml(adding
                ? geneoText('imagePicker.noAlbumHint')
                : geneoText('pickers.thisUploadWillBeStoredOnly'))}</div>
          <div class="person-photos-adder-upload-panel">
            <div class="person-photo-upload-dropzone person-photos-adder-upload-dropzone upload-dropzone ${drafts.length ? 'has-drafts' : ''}"
              data-geneo-image-dropzone role="button" tabindex="0" aria-label="${escapeHtml(adding ? i18nT('shared:mediaPicker.choosePhotos') : geneoText('imagePicker.chooseImage'))}">
              <input type="file" accept="${PHOTO_UPLOAD_ALLOWED_TYPES.join(',')}" ${adding ? 'multiple' : ''} data-geneo-image-file hidden>
              ${renderUploadDropzonePrompt(adding ? drafts.length ? i18nT('shared:mediaPicker.addMorePhotos') : i18nT('shared:mediaPicker.choosePhotos')
                : drafts.length ? geneoText('imagePicker.chooseDifferentImage') : geneoText('imagePicker.chooseImage'), detail)}
            </div>
            ${renderGeneographImageUploadErrors()}
            ${drafts.length ? `<div class="rp-upload-tiles" aria-label="${escapeHtml(geneoText('imagePicker.selectedImages'))}">${drafts.map(renderGeneographImageUploadDraft).join('')}</div>` : ''}
            ${adding ? `<div class="geneo-image-album-choice">
              <label><input type="checkbox" data-geneo-image-add-to-album
                ${picker.addUploadsToAlbum ? 'checked' : ''} ${albums.length ? '' : 'disabled'}>
                ${escapeHtml(geneoText('pickers.addToAlbum'))}</label>
              ${albums.length ? `<select data-geneo-image-album aria-label="${escapeHtml(geneoText('imagePicker.chooseAlbum'))}"
                ${picker.addUploadsToAlbum ? '' : 'hidden disabled'}>
                <option value="">${escapeHtml(geneoText('imagePicker.chooseAlbum'))}</option>
                ${albums.map(album => `<option value="${escapeHtml(album.id)}" ${picker.uploadAlbumId === album.id ? 'selected' : ''}>${escapeHtml(albumDisplayField(album, 'name'))}</option>`).join('')}
              </select>` : `<p>${escapeHtml(geneoText('imagePicker.createAlbumFirst'))}</p>`}
            </div>` : ''}
          </div>`;
    }

    return `
        <div class="person-photo-picker-notice">
          ${
                replacing
                    ? geneoText('pickers.thisUploadWillBeStoredOnly')
                    : geneoText('imagePicker.uploadsLocalHint')
            }
        </div>

        <div class="person-photos-adder-upload-panel">
          <div
            class="
              person-photo-upload-dropzone
              person-photos-adder-upload-dropzone
              ${drafts.length ? 'has-drafts' : ''}
            "
            data-geneo-image-dropzone>

            <input
              type="file"
              accept="${PHOTO_UPLOAD_ALLOWED_TYPES.join(',')}"
              ${replacing ? '' : 'multiple'}
              data-geneo-image-file
              hidden>

            <div class="person-photo-upload-prompt">
              ${icon.import}

              <strong>${promptTitle}</strong>

              <p>${escapeHtml(geneoText('imagePicker.fileLimit', { mb: maxMegabytes }))}</p>

              <button
                class="button primary"
                type="button"
                data-geneo-image-choose-file>
                ${chooseLabel}
              </button>
            </div>
          </div>

          ${renderGeneographImageUploadErrors()}

          ${
                drafts.length
                    ? `
                <div
                  class="
                    person-photo-candidate-grid
                    person-photos-adder-upload-grid
                  ">
                  ${drafts
                        .map(renderGeneographImageUploadDraft)
                        .join('')}
                </div>
              `
                    : ''
            }
        </div>
      `;
}

function renderGeneographAddImageResults()
{
    const picker = state.geneoImagePicker;
    const single = ['replace', 'avatar'].includes(picker.mode);
    if (single && picker.addView === 'selected' && picker.sourceTab === 'upload') return '';
    const projectId = geneoImagePickerProjectId();
    const selected = geneoImagePickerSelectedProjectIds();
    let photos = getProjectPhotos(projectId).filter(photo => !photo.deletedAt);
    if (picker.addView === 'selected') photos = photos.filter(photo => selected.has(photo.id));
    if (picker.albumScopeId) photos = photos.filter(photo => (photo.albumIds || []).includes(picker.albumScopeId));
    const filters = picker.filters || {};
    const boardPerson = picker.mode === 'avatar' ? getGeneographPerson(picker.personId) : null;
    photos = photos.filter(photo => (picker.mode === 'avatar' && photo.id === boardPerson?.photoId)
        || ((!filters.favorite || photo.favorite)
            && (!filters.person || getPhotoPeople(photo).some(person => person.id === filters.person))
            && (!filters.tagged || (boardPerson && photoIsTaggedWithPerson(photo, boardPerson.treePersonId || boardPerson.id)))));
    const query = picker.search.trim().toLowerCase();
    if (query)
    {
        const tokens = personSearchTokens(query);
        photos = photos.filter(photo => photoMatchesSearch(photo, query, tokens));
    }
    photos.sort((a, b) => picker.imageSort === 'updated'
        ? String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
        : picker.imageSort === 'date'
            ? String(formatPhotoDate(b)).localeCompare(String(formatPhotoDate(a)))
            : geneoImageRecordDisplayName(a, null, true).localeCompare(geneoImageRecordDisplayName(b, null, true), state.language === 'ru' ? 'ru' : 'en'));

    if (!photos.length)
    {
        if (picker.addView === 'selected' && picker.uploadDrafts.length) return '';
        if (picker.mode === 'add' && picker.addView === 'results')
        {
            const searching = Boolean(query || filters.favorite || filters.person || filters.tagged);
            const heading = searching
                ? i18nT('shared:picker.empty.noMatchesFound')
                : i18nT('shared:picker.empty.photos');
            const description = searching
                ? i18nT('shared:picker.empty.tryAnotherSearch')
                : i18nT('shared:picker.empty.browseOrAddItem');
            const action = searching ? 'data-geneo-image-clear-empty' : 'data-geneo-image-show-upload';
            const label = searching
                ? i18nT('shared:picker.empty.clearSearchAndFilters')
                : i18nT('shared:mediaPicker.uploadPhotos');
            return `<div class="rp-empty"><h3>${escapeHtml(heading)}</h3><p>${escapeHtml(description)}</p>
              <button type="button" class="button secondary" ${action}>${escapeHtml(label)}</button></div>`;
        }
        return `<div class="rp-empty"><p>${escapeHtml(geneoText('imagePicker.noPhotosFound'))}</p>
          ${picker.mode === 'avatar' && filters.tagged ? `<button type="button" class="button secondary" data-geneo-image-show-all>${escapeHtml(geneoText('imagePicker.showAllPhotos'))}</button>` : ''}</div>`;
    }

    return `<div class="rp-results rp-photo-grid">${photos.map(photo =>
    {
        const title = geneoImageRecordDisplayName(photo, null, true);
        const checked = selected.has(photo.id);
        const meta = picker.mode === 'avatar' && photo.id === getGeneographPerson(picker.personId)?.photoId
            ? geneoText('pickers.currentPhoto') : '';
        return `<article class="rp-record ${checked ? 'is-selected' : ''}">
          ${single ? `<button type="button" class="rp-record-select" data-geneo-image-candidate="${escapeHtml(photo.id)}" aria-pressed="${checked}" aria-label="${escapeHtml(geneoText('imagePicker.use', { name: title }))}">` : '<label class="rp-record-select">'}
            <div class="rp-thumbnail">${renderPhotoThumbnail(photo, { label: title })}</div>
            <span class="rp-record-copy"><span class="rp-record-title"><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong></span>
              ${photoDisplayField(photo, 'caption') ? `<span class="rp-description">${escapeHtml(photoDisplayField(photo, 'caption'))}</span>` : ''}
              ${meta ? `<small title="${escapeHtml(meta)}">${escapeHtml(meta)}</small>` : ''}
            </span>
            ${single ? `<span class="rp-selection-mark" data-geneo-image-candidate-check aria-hidden="true">${icon.check}</span>` : `<input type="checkbox"
              data-geneo-image-candidate="${escapeHtml(photo.id)}"
              aria-label="${escapeHtml(geneoText(checked ? 'imagePicker.deselect' : 'imagePicker.select', { name: title }))}" ${checked ? 'checked' : ''}>`}
          ${single ? '</button>' : '</label>'}
        </article>`;
    }).join('')}</div>`;
}

function renderGeneographAddImageModal({ focusSelector = '' } = {})
{
    const picker = state.geneoImagePicker;
    const replacing = picker.mode === 'replace';
    const avatarMode = picker.mode === 'avatar';
    const single = replacing || avatarMode;
    const boardPerson = avatarMode ? getGeneographPerson(picker.personId) : null;
    const count = geneoImagePickerPendingCount();
    const albumReady = !picker.addUploadsToAlbum || getProjectAlbums(geneoImagePickerProjectId())
        .some(album => album.id === picker.uploadAlbumId && !album.deleted);
    const albums = getProjectAlbums(geneoImagePickerProjectId()).filter(album => !album.deleted);
    const scope = albums.find(album => album.id === picker.albumScopeId);
    const view = picker.addView;

    openModal(`<section class="modal resource-picker geneo-image-add-modal ${view === 'upload' ? `rp-upload-staging ${picker.uploadDrafts.length ? 'has-items' : ''}` : ''}" data-resource-picker="photos"
      data-geneo-image-picker role="dialog" aria-modal="true" aria-labelledby="geneoImagePickerTitle">
      <header class="modal-header"><div><h2 id="geneoImagePickerTitle">${avatarMode ? escapeHtml(geneoText('pickers.changePhotoForName', { name: geneoPersonDisplayName(boardPerson) })) : escapeHtml(replacing ? geneoText('inspector.replaceImage') : geneoText('pickers.addImages'))}</h2>
        <p>${avatarMode ? escapeHtml(geneoText('pickers.thisPhotoWillAppearOnlyOn')) : escapeHtml(replacing ? geneoText('imagePicker.replaceDescription')
            : geneoText('pickers.selectProjectPhotosUploadNewImages'))}</p></div>
        <button type="button" class="close-button" ${avatarMode ? 'data-geneo-avatar-cancel' : 'data-close'} aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
      </header>
      <div class="rp-toolbar">
        <button type="button" class="button secondary" data-geneo-image-browse>${icon.folder}<span>${escapeHtml(i18nT('shared:picker.browse'))}</span></button>
        <label class="app-search-field rp-search">${icon.search}<input type="search" data-geneo-image-search
          value="${escapeHtml(picker.search)}" aria-label="${escapeHtml(i18nT('shared:picker.search'))}" placeholder="${escapeHtml(i18nT('shared:picker.search'))}"></label>
        <button type="button" class="icon-button ${avatarMode && picker.filters?.tagged ? 'is-active' : ''}" data-geneo-image-filters aria-label="${escapeHtml(i18nT('shared:picker.filters'))}" aria-expanded="false" aria-pressed="${Boolean(avatarMode && picker.filters?.tagged)}" title="${escapeHtml(i18nT('shared:picker.filters'))}">${icon.filter}</button>
        <div class="rp-sort">${icon.sortLines}<select data-geneo-image-sort aria-label="${escapeHtml(i18nT('shared:picker.sort'))}">
          <option value="name" ${picker.imageSort === 'name' ? 'selected' : ''}>${escapeHtml(i18nT('shared:picker.sortName'))}</option>
          <option value="updated" ${picker.imageSort === 'updated' ? 'selected' : ''}>${escapeHtml(i18nT('shared:picker.sortUpdated'))}</option>
          <option value="date" ${picker.imageSort === 'date' ? 'selected' : ''}>${escapeHtml(i18nT('shared:picker.sortPhotoDate'))}</option>
        </select><span class="rp-sort-chevron" aria-hidden="true">${icon.chevron}</span></div>
        <button type="button" class="button secondary rp-create" data-geneo-image-show-upload>${icon.plus}<span>${escapeHtml(i18nT('shared:mediaPicker.uploadPhotos'))}</span></button>
      </div>
      <nav class="rp-path" aria-label="${escapeHtml(i18nT('shared:picker.location'))}">
        <span class="rp-path-icon" aria-hidden="true">${icon.folder}</span>
        <span aria-current="page">${view === 'upload' ? escapeHtml(i18nT('shared:mediaPicker.uploadPhotos')) : view === 'browse' ? escapeHtml(i18nT('shared:picker.browse')) : view === 'selected' ? escapeHtml(i18nT('people:directory.selected')) : escapeHtml((scope && albumDisplayField(scope, 'name')) || i18nT('shared:mediaPicker.allPhotos'))}</span>
      </nav>
      <div class="rp-content" tabindex="-1">
        ${view === 'upload' ? renderGeneographImageUploadPanel()
            : view === 'browse' ? `<div class="rp-scopes"><button type="button" class="rp-scope" data-geneo-image-scope="">${icon.folder}<span>${escapeHtml(i18nT('shared:mediaPicker.allPhotos'))}</span>${icon.chevron}</button>
                ${albums.map(album => `<button type="button" class="rp-scope" data-geneo-image-scope="${escapeHtml(album.id)}">${icon.folder}<span>${escapeHtml(albumDisplayField(album, 'name'))}</span>${icon.chevron}</button>`).join('')}</div>`
            : `<div data-geneo-image-project-results>${renderGeneographAddImageResults()}</div>
                ${view === 'selected' && picker.uploadDrafts.length && (!single || picker.sourceTab === 'upload') ? `<section class="geneo-image-selected-uploads">
                  <h3>${escapeHtml(geneoText('imagePicker.uploadedImages'))}</h3>
                  <div class="rp-upload-tiles">${picker.uploadDrafts.map(renderGeneographImageUploadDraft).join('')}</div>
                </section>` : ''}`}
      </div>
      <footer class="modal-footer">
        <div class="rp-footer-left">${avatarMode && (boardPerson?.photoId || boardPerson?.photoAssetId) ? `<button type="button" class="button secondary" data-geneo-avatar-remove>${escapeHtml(geneoText('pickers.removeCurrentPhoto'))}</button>` : `<button type="button" class="rp-selected" data-geneo-image-selected ${count ? '' : 'disabled'}>${escapeHtml(i18nT('people:directory.selected'))} (${count}) ${icon.chevron}</button>`}</div>
        <div class="rp-footer-actions"><button type="button" class="button secondary" ${avatarMode ? 'data-geneo-avatar-cancel' : 'data-close'}>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button type="button" class="button primary" data-geneo-image-confirm ${count && !picker.uploadBusy && albumReady ? '' : 'disabled'}>${escapeHtml(geneoImagePickerActionLabel(count))}</button></div>
      </footer>
    </section>`);
    bindGeneographImagePickerModal();
    rpEnhanceSortControl(modalBackdrop.querySelector('.geneo-image-add-modal'), '[data-geneo-image-sort]');
    bindGeneographAddImageModal();
    if (focusSelector) requestAnimationFrame(() => modalBackdrop.querySelector(focusSelector)?.focus());
}

function renderGeneographImagePickerModal({
    focusSelector = ''
} = {})
{
    const picker = state.geneoImagePicker;
    if (!picker.open) return;
    if (picker.mode === 'add' || picker.mode === 'replace' || (picker.mode === 'avatar' && picker.step === 'choose'))
    {
        renderGeneographAddImageModal({ focusSelector });
        return;
    }
    if (picker.mode === 'avatar' && picker.step === 'adjust')
    {
        renderGeneographAvatarAdjustModal();
        return;
    }

    const replacing = ['replace', 'avatar'].includes(picker.mode);
    const avatarMode = picker.mode === 'avatar';
    const boardPerson = avatarMode ? getGeneographPerson(picker.personId) : null;
    const canRemove = Boolean(boardPerson?.photoId || boardPerson?.photoAssetId);
    const count = geneoImagePickerPendingCount();
    const albumReady = !picker.addUploadsToAlbum || (picker.uploadAlbumId &&
        getProjectAlbums(geneoImagePickerProjectId()).some(album => album.id === picker.uploadAlbumId && !album.deleted));
    const canConfirm = count > 0 && !picker.uploadBusy && albumReady;

    openModal(`
        <div
          class="
            modal
            person-photo-picker-modal
            geneo-image-picker-modal
            ${picker.mode === 'add' ? 'rp-upload-staging geneo-image-add-modal' : ''}
            ${picker.mode === 'add' && picker.uploadDrafts.length ? 'has-items' : ''}
          "
          data-geneo-image-picker

          role="dialog"
          aria-modal="true"
          aria-labelledby="geneoImagePickerTitle">

          <div class="modal-header">
            <div>
              <h2 id="geneoImagePickerTitle">
                 ${avatarMode ? escapeHtml(geneoText('pickers.changePhotoForName', { name: geneoPersonDisplayName(boardPerson) })) : replacing ? escapeHtml(geneoText('inspector.replaceImage')) : escapeHtml(geneoText('pickers.addImages'))}
              </h2>

              <p>
                ${
                    avatarMode
                        ? escapeHtml(geneoText('pickers.thisPhotoWillAppearOnlyOn'))
                        : replacing
                        ? geneoText('imagePicker.replaceDescription')
                        : escapeHtml(geneoText('pickers.selectProjectPhotosUploadNewImages'))
                }
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              ${avatarMode ? 'data-geneo-avatar-cancel' : 'data-close'}
              aria-label="${avatarMode ? escapeHtml(i18nT('common:actions.close')) : i18nT('common:actions.close')}">
              ${icon.close}
            </button>
          </div>

          <div
            class="
              modal-body
              person-photo-picker-body
            ">
            ${avatarMode ? `<div class="person-photo-picker-step" aria-label="${escapeHtml(geneoText('pickers.choosePhoto'))}">${escapeHtml(geneoText('pickers.choosePhoto'))}</div>` : ''}
            <div
              class="person-photo-picker-tabs"
              role="tablist"
              aria-label="${escapeHtml(avatarMode ? geneoText('pickers.avatarSource') : geneoText('pickers.imageSource'))}">

              <button
                class="person-photo-picker-tab"
                type="button"
                role="tab"
                data-geneo-image-tab="project"
                aria-selected="${
                    picker.sourceTab
                  === 'project'
                }">
                 ${escapeHtml(geneoText('pickers.projectPhotos'))}
              </button>

              <button
                class="person-photo-picker-tab"
                type="button"
                role="tab"
                data-geneo-image-tab="upload"
                aria-selected="${
                    picker.sourceTab
                  === 'upload'
                }">
                 ${escapeHtml(geneoText('pickers.uploadNew'))}
              </button>
            </div>

            <div
              role="tabpanel"
              aria-label="${
                    picker.sourceTab
                === 'project'
                        ? geneoText('pickers.projectPhotos')
                        : geneoText('imagePicker.uploadNewImages')
                }">
              ${
                    picker.sourceTab
                === 'project'
                        ? renderGeneographImageProjectPanel()
                        : renderGeneographImageUploadPanel()
                }
            </div>
          </div>

          <div
            class="
              modal-footer
              person-photos-adder-footer
              geneo-image-picker-footer
            "
            data-geneo-image-footer
            ${
                 count > 0 || canRemove || avatarMode || picker.mode === 'add'
                    ? ''
                    : 'hidden'
            }>

            <span
              class="person-photos-adder-count"
              data-geneo-image-count>
              ${escapeHtml(
                    geneoImagePickerCountLabel(
                        count
                    )
                )}
            </span>

            <div class="modal-footer-actions">
              ${canRemove ? `<button class="button ghost" type="button" data-geneo-avatar-remove>${escapeHtml(geneoText('pickers.removeBoardPhoto'))}</button>` : ''}
              <button
                class="button secondary"
                type="button"
                 ${avatarMode ? 'data-geneo-avatar-cancel' : 'data-close'}>
                 ${avatarMode ? escapeHtml(i18nT('common:actions.cancel')) : i18nT('common:actions.cancel')}
              </button>

              <button
                class="button primary"
                type="button"
                data-geneo-image-confirm
                ${
                    canConfirm
                        ? ''
                        : 'disabled'
                }>
                ${
                    picker.uploadBusy
                        ? geneoText('imagePicker.preparing')
                        : escapeHtml(
                            geneoImagePickerActionLabel(
                                count
                            )
                        )
                }
              </button>
            </div>
          </div>
        </div>
      `);

    bindGeneographImagePickerModal();

    if (focusSelector)
    {
        requestAnimationFrame(() =>
        {
            modalBackdrop
                .querySelector(focusSelector)
                ?.focus();
        });
    }
}

function refreshGeneographImagePickerSelectionUi()
{
    const modal = modalBackdrop.querySelector(
        '[data-geneo-image-picker]'
    );

    if (!modal) return;

    const picker = state.geneoImagePicker;
    const selectedIds =
        geneoImagePickerSelectedProjectIds();

    modal
        .querySelectorAll('[data-geneo-image-candidate]')
        .forEach(card =>
        {
            const photoId =
                card.dataset.geneoImageCandidate;

            const selected =
                selectedIds.has(photoId);

            card.setAttribute(
                'aria-pressed',
                String(selected)
            );
            card.closest('.rp-record')?.classList.toggle('is-selected', selected);

            if (card.matches('input[type="checkbox"]'))
            {
                card.checked = selected;
                card.closest('.rp-record')?.classList.toggle('is-selected', selected);
            }

            const title =
                card.querySelector(
                    '.person-photo-candidate-copy strong'
                )?.textContent
                || card.closest('.rp-record')?.querySelector('.rp-record-copy strong')?.textContent
                || 'image';

            card.setAttribute(
                'aria-label',
                ['replace', 'avatar'].includes(picker.mode)
                    ? geneoText('imagePicker.use', { name: title })
                    : geneoText(selected ? 'imagePicker.deselect' : 'imagePicker.select', { name: title })
            );

            const check = card.querySelector(
                '[data-geneo-image-candidate-check]'
            );

            if (check)
            {
                check.hidden = !selected;
            }
        });

    const count = geneoImagePickerPendingCount();

    const footer =
        modal.querySelector(
            '[data-geneo-image-footer]'
        );

    if (footer)
    {
        footer.hidden =
            count === 0 && !['avatar', 'add'].includes(picker.mode);
    }

    const countElement = modal.querySelector(
        '[data-geneo-image-count]'
    );

    if (countElement)
    {
        countElement.textContent =
            geneoImagePickerCountLabel(count);
    }

    const selectedButton = modal.querySelector('[data-geneo-image-selected]');
    if (selectedButton)
    {
        selectedButton.innerHTML = `${escapeHtml(i18nT('people:directory.selected'))} (${count}) ${icon.chevron}`;
        selectedButton.disabled = count === 0;
    }

    const confirmButton = modal.querySelector(
        '[data-geneo-image-confirm]'
    );

    if (confirmButton)
    {
        confirmButton.disabled =
            count === 0 || picker.uploadBusy || (picker.addUploadsToAlbum &&
                !getProjectAlbums(geneoImagePickerProjectId()).some(album => album.id === picker.uploadAlbumId && !album.deleted));

        confirmButton.textContent =
            picker.uploadBusy
                ? geneoText('imagePicker.preparing')
                : geneoImagePickerActionLabel(count);
    }
}

function bindGeneographImageProjectResultActions(
    root = modalBackdrop
)
{
    root
        .querySelectorAll('[data-geneo-image-candidate]')
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                const photoId =
                    button.dataset.geneoImageCandidate;

                const selectedIds =
                    geneoImagePickerSelectedProjectIds();

                if (['replace', 'avatar'].includes(state.geneoImagePicker.mode))
                {
                    selectedIds.clear();
                    selectedIds.add(photoId);
                }
                else if (selectedIds.has(photoId))
                {
                    selectedIds.delete(photoId);
                }
                else
                {
                    selectedIds.add(photoId);
                }

                state.geneoImagePicker
                    .selectedProjectPhotoIds = [
                        ...selectedIds
                    ];

                /*
            * Update the cards and footer in place. Reopening the modal
            * here would reset its internal scroll position.
            */
                refreshGeneographImagePickerSelectionUi();
            });
        });

    root
        .querySelector('[data-geneo-image-clear-search]')
        ?.addEventListener('click', () =>
        {
            state.geneoImagePicker.search = '';

            renderGeneographImagePickerModal({
                focusSelector: '[data-geneo-image-search]'
            });
        });

    root
        .querySelectorAll('[data-geneo-image-show-upload]')
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                state.geneoImagePicker.sourceTab = 'upload';
                state.geneoImagePicker.addView = 'upload';

                renderGeneographImagePickerModal({
                    focusSelector:
                '[data-geneo-image-dropzone]'
                });
            });
        });
}

function updateGeneographImageProjectResults()
{
    const host = modalBackdrop.querySelector(
        '[data-geneo-image-project-results]'
    );

    if (!host) return;

    host.innerHTML = ['add', 'replace', 'avatar'].includes(state.geneoImagePicker.mode)
        ? renderGeneographAddImageResults()
        : renderGeneographImageProjectResults();
    bindGeneographImageProjectResultActions(host);
}

async function processGeneographImageUploads(fileList)
{
    const picker = state.geneoImagePicker;

    if (!picker.open) return;

    const replacing = ['replace', 'avatar'].includes(picker.mode);

    let files = Array.from(fileList || [])
        .filter(Boolean);

    if (replacing)
    {
        files = files.slice(0, 1);
    }
    else
    {
        const knownSignatures = new Set(
            (picker.uploadDrafts || [])
                .map(draft => draft.signature)
        );

        files = files.filter(file =>
        {
            const signature =
                photoUploadFileSignature(file);

            if (knownSignatures.has(signature))
            {
                return false;
            }

            knownSignatures.add(signature);
            return true;
        });
    }

    if (!files.length) return;

    const requestId =
        ++geneoImageUploadRequestId;

    picker.uploadBusy = true;
    picker.uploadErrors = [];

    refreshGeneographImagePickerSelectionUi();

    const results = await Promise.all(
        files.map(async file =>
        {
            try
            {
                return {
                    draft: await createPhotoUploadDraft(
                        file,
                        {
                            idPrefix:
                    'geneo-image-upload-draft'
                        }
                    ),
                    error: ''
                };
            }
            catch (error)
            {
                return {
                    draft: null,
                    errorCode: error?.code || '',
                    error:
                error?.message
                || geneoText('imagePicker.fileNotRead', { name: file.name || i18nT('shared:mediaPicker.untitledFile') })
                };
            }
        })
    );

    if (
        requestId !== geneoImageUploadRequestId
        || !state.geneoImagePicker.open
    )
    {
        return;
    }

    const drafts = results
        .map(result => result.draft)
        .filter(Boolean);

    if (replacing)
    {
        /*
        * An invalid replacement should not discard a previously
        * prepared valid draft.
        */
        if (drafts.length)
        {
            picker.uploadDrafts = [drafts[0]];
        }
    }
    else
    {
        picker.uploadDrafts = [
            ...picker.uploadDrafts,
            ...drafts
        ];
    }

    picker.uploadErrors = results
        .map(result =>
        {
            if (!result.error || picker.mode !== 'avatar') return result.error;
            if (result.errorCode === 'unsupported-type') return geneoText('pickers.useAJpegPngOrWebp');
            if (result.errorCode === 'too-large') return geneoText('pickers.photoMustBeSmallerThan20');
            return geneoText('pickers.couldNotReadThisPhotoChoose');
        })
        .filter(Boolean);

    picker.uploadBusy = false;

    renderGeneographImagePickerModal({
        focusSelector: '[data-geneo-image-dropzone]'
    });
}

function geneoImageBatchLayout(
    selections,
    diagram
)
{
    const items = selections.map(selection => ({
        selection,
        size: geneoImageNodeSize(selection.photo)
    }));

    if (items.length === 1)
    {
        const { width, height } = items[0].size;

        return [{
            ...items[0],
            position:
            nextGeneoObjectPosition(width, height)
        }];
    }

    const gap = 24;
    const columns = Math.min(
        4,
        Math.ceil(Math.sqrt(items.length))
    );

    const rows = Math.ceil(
        items.length / columns
    );

    const cellWidth =
        Math.max(...items.map(item => item.size.width))
        + gap;

    const cellHeight =
        Math.max(...items.map(item => item.size.height))
        + gap;

    const center =
        geneoCurrentViewportCenter()
        || geneoContentCenter();

    const baseX =
        center.x - (columns * cellWidth - gap) / 2;

    const baseY =
        center.y - (rows * cellHeight - gap) / 2;

    const basePositions = items.map((item, index) =>
    {
        const column = index % columns;
        const row = Math.floor(index / columns);

        return {
            x:
            baseX
            + column * cellWidth
            + (cellWidth - gap - item.size.width) / 2,

            y:
            baseY
            + row * cellHeight
            + (cellHeight - gap - item.size.height) / 2
        };
    });

    const existingNodes = diagram.nodes || [];

    const overlapsExistingNode = offset =>
        basePositions.some((position, index) =>
        {
            const width = items[index].size.width;
            const height = items[index].size.height;

            const candidate = {
                x: position.x + offset.x,
                y: position.y + offset.y
            };

            return existingNodes.some(node =>
                candidate.x < node.x + node.width + 18
            && candidate.x + width + 18 > node.x
            && candidate.y < node.y + node.height + 18
            && candidate.y + height + 18 > node.y
            );
        });

    const step = Math.max(
        80,
        Math.round(
            Math.min(cellWidth, cellHeight) / 2
        )
    );

    const offsets = [{ x: 0, y: 0 }];

    for (let ring = 1; ring <= 12; ring += 1)
    {
        const distance = ring * step;

        offsets.push(
            { x: distance, y: 0 },
            { x: distance, y: distance },
            { x: 0, y: distance },
            { x: -distance, y: distance },
            { x: -distance, y: 0 },
            { x: -distance, y: -distance },
            { x: 0, y: -distance },
            { x: distance, y: -distance }
        );
    }

    const offset =
        offsets.find(candidate =>
            !overlapsExistingNode(candidate)
        )
        || offsets[0];

    return items.map((item, index) => ({
        ...item,
        position: {
            x: basePositions[index].x + offset.x,
            y: basePositions[index].y + offset.y
        }
    }));
}

function applyGeneographImagePickerSelection()
{
    const picker = state.geneoImagePicker;
    const selections =
        geneoImagePickerSelectedSources();

    const diagram =
        selectedGeneographDiagram();

    if (
        !picker.open
        || !selections.length
        || !diagram
        || picker.uploadBusy
    )
    {
        return;
    }

    const targetAlbum = picker.mode === 'add' && picker.addUploadsToAlbum
        ? getProjectAlbums(geneoImagePickerProjectId()).find(album => album.id === picker.uploadAlbumId && !album.deleted)
        : null;
    if (picker.mode === 'add' && picker.addUploadsToAlbum && !targetAlbum) return;

    if (targetAlbum)
    {
        for (const source of selections.filter(item => item.scope === 'board'))
        {
            const photo = createMediaFromPhotoUpload({
                projectId: geneoImagePickerProjectId(),
                draft: source.draft,
                idPrefix: 'geneo-album-photo'
            });
            if (!photo) return;
            photo.albumIds = [targetAlbum.id];
            source.scope = 'project';
            source.photo = photo;
        }
        touchProjectModified(sampleData.projects.find(project => project.id === geneoImagePickerProjectId()));
    }

    const replacing =
        picker.mode === 'replace';

    const existingNode = replacing
        ? getGeneographNode(picker.nodeId)
        : null;
    let focusNodeId = existingNode?.id || '';

    if (
        replacing
        && existingNode?.type !== 'image'
    )
    {
        return;
    }

    const selection = selections[0];
    const currentRef = existingNode?.imageRef;

    if (
        replacing
        && selection.scope === 'project'
        && currentRef?.scope === 'project'
        && currentRef.id === selection.photo.id
    )
    {
        resetGeneographImagePickerState();
        closeModal({ force: true });
        return;
    }

    geneoPushHistory();

    const createImageRef = source =>
    {
        if (source.scope === 'board')
        {
            const asset = createGeneographBoardAsset(
                source.draft,
                diagram
            );

            return asset
                ? {
                    scope: 'board',
                    id: asset.id
                }
                : null;
        }

        return {
            scope: 'project',
            id: source.photo.id
        };
    };

    if (replacing)
    {
        const imageRef =
            createImageRef(selection);

        if (!imageRef) return;

        existingNode.imageRef = imageRef;
        existingNode.imageCrop = null;
        delete existingNode.photoId;
        delete existingNode.title;
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        if (scene && typeof GeneoPixiRenderer !== 'undefined')
            GeneoPixiRenderer.markNodesDirty(scene, [existingNode], { invalidateMedia: true });
    }
    else
    {
        const defaults =
            geneoNodeDefaults('image');

        const layout =
            geneoImageBatchLayout(
                selections,
                diagram
            );

        let nextOrder =
            Math.max(
                0,
                ...diagram.nodes.map(
                    item => item.order || 0
                )
            );

        const addedNodeIds = [];

        layout.forEach(item =>
        {
            const imageRef =
                createImageRef(item.selection);

            if (!imageRef) return;

            nextOrder += 1;

            const node = {
                id: createRuntimeId('geneo-node'),
                type: 'image',
                imageRef,
                ...item.position,
                width: item.size.width,
                height: item.size.height,
                parentPanelId: null,
                order: nextOrder,
                visible: true,
                locked: false,
                appearance: {
                    ...defaults.appearance
                }
            };

            diagram.nodes.push(node);
            addedNodeIds.push(node.id);
        });

        if (!addedNodeIds.length) return;

        setGeneographNodeSelection(
            addedNodeIds,
            addedNodeIds.at(-1)
        );
        focusNodeId = addedNodeIds.at(-1) || '';
    }

    pruneGeneographBoardAssets(diagram);
    touchGeneographBoard();

    const addedCount = replacing
        ? 1
        : selections.length;

    const message = replacing
        ? geneoText('imagePicker.replaced')
        : geneoText('imagePicker.imagesAdded', { count: addedCount });

    resetGeneographImagePickerState();
    closeModal({ force: true });

    renderGeneographEditorPreserveScroll({
        preserveInspectorScroll: replacing
    });

    if (focusNodeId)
    {
        requestAnimationFrame(() =>
        {
            main
                .querySelector(
                    `[data-geneo-node="${CSS.escape(focusNodeId)}"]`
                )
                ?.focus({ preventScroll: true });
        });
    }

    showToast(message);
}

function bindGeneographImagePickerModal()
{
    if (state.geneoImagePicker.mode === 'avatar')
    {
        modalBackdrop.querySelectorAll('[data-geneo-avatar-cancel]').forEach(button =>
            button.addEventListener('click', cancelGeneographAvatarPicker));
        modalBackdrop.querySelector('[data-geneo-avatar-remove]')?.addEventListener('click', removeGeneographAvatarPhoto);
    }
    modalBackdrop
        .querySelectorAll('[data-geneo-image-tab]')
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                state.geneoImagePicker.sourceTab =
                    button.dataset.geneoImageTab;

                state.geneoImagePicker.uploadErrors = [];

                renderGeneographImagePickerModal({
                    focusSelector:
                `[data-geneo-image-tab="${button.dataset.geneoImageTab}"]`
                });
            });

            button.addEventListener('keydown', event =>
            {
                if (
                    !['ArrowLeft', 'ArrowRight']
                        .includes(event.key)
                )
                {
                    return;
                }

                event.preventDefault();

                state.geneoImagePicker.sourceTab =
                    state.geneoImagePicker.sourceTab === 'project'
                        ? 'upload'
                        : 'project';

                renderGeneographImagePickerModal({
                    focusSelector:
                `[data-geneo-image-tab="${state.geneoImagePicker.sourceTab}"]`
                });
            });
        });

    modalBackdrop
        .querySelector('[data-geneo-image-search]')
        ?.addEventListener('input', event =>
        {
            state.geneoImagePicker.search =
                event.target.value;

            if (['add', 'replace', 'avatar'].includes(state.geneoImagePicker.mode)
                && !['results', 'selected'].includes(state.geneoImagePicker.addView))
            {
                state.geneoImagePicker.addView = 'results';
                renderGeneographImagePickerModal({ focusSelector: '[data-geneo-image-search]' });
                return;
            }

            updateGeneographImageProjectResults();
        });

    bindGeneographImageProjectResultActions(
        modalBackdrop
    );

    const fileInput = modalBackdrop.querySelector(
        '[data-geneo-image-file]'
    );

    const albumCheckbox = modalBackdrop.querySelector('[data-geneo-image-add-to-album]');
    const albumSelect = modalBackdrop.querySelector('[data-geneo-image-album]');
    albumCheckbox?.addEventListener('change', () =>
    {
        state.geneoImagePicker.addUploadsToAlbum = albumCheckbox.checked;
        if (albumSelect)
        {
            albumSelect.hidden = !albumCheckbox.checked;
            albumSelect.disabled = !albumCheckbox.checked;
        }
        refreshGeneographImagePickerSelectionUi();
    });
    albumSelect?.addEventListener('change', () =>
    {
        state.geneoImagePicker.uploadAlbumId = albumSelect.value;
        refreshGeneographImagePickerSelectionUi();
    });

    bindUploadDropzoneChooser(modalBackdrop.querySelector('[data-geneo-image-dropzone]'), fileInput);

    modalBackdrop
        .querySelector('[data-geneo-image-choose-file]')
        ?.addEventListener('click', () =>
        {
            fileInput?.click();
        });

    fileInput?.addEventListener('change', () =>
    {
        processGeneographImageUploads(
            fileInput.files
        );
    });

    modalBackdrop
        .querySelectorAll(
            '[data-geneo-image-remove-upload]'
        )
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                const draftId =
                    button.dataset.geneoImageRemoveUpload;

                state.geneoImagePicker.uploadDrafts =
                    state.geneoImagePicker.uploadDrafts
                        .filter(draft =>
                            draft.id !== draftId
                        );

                state.geneoImagePicker.uploadErrors = [];

                renderGeneographImagePickerModal({
                    focusSelector:
                '[data-geneo-image-dropzone]'
                });
            });
        });

    const dropzone = modalBackdrop.querySelector(
        '[data-geneo-image-dropzone]'
    );

    if (dropzone)
    {
        ['dragenter', 'dragover'].forEach(type =>
        {
            dropzone.addEventListener(type, event =>
            {
                event.preventDefault();

                dropzone.classList.add(
                    'is-dragging'
                );
            });
        });

        ['dragleave', 'drop'].forEach(type =>
        {
            dropzone.addEventListener(type, event =>
            {
                event.preventDefault();

                dropzone.classList.remove(
                    'is-dragging'
                );
            });
        });

        dropzone.addEventListener('drop', event =>
        {
            processGeneographImageUploads(
                event.dataTransfer?.files
            );
        });
    }

    modalBackdrop
        .querySelector('[data-geneo-image-confirm]')
        ?.addEventListener(
            'click',
            state.geneoImagePicker.mode === 'avatar'
                ? advanceGeneographAvatarPicker
                : applyGeneographImagePickerSelection
        );
}

function bindGeneographAddImageModal()
{
    const picker = state.geneoImagePicker;
    const root = modalBackdrop.querySelector('.geneo-image-add-modal');
    root?.querySelector('[data-geneo-image-project-results]')?.addEventListener('click', event =>
    {
        if (event.target.closest('[data-geneo-image-clear-empty]'))
        {
            picker.search = '';
            picker.filters = { favorite: false, person: '', tagged: false };
            renderGeneographImagePickerModal({ focusSelector: '[data-geneo-image-search]' });
            return;
        }
        if (!event.target.closest('[data-geneo-image-show-all]')) return;
        picker.filters = { favorite: false, person: '', tagged: false };
        const trigger = root.querySelector('[data-geneo-image-filters]');
        trigger.classList.remove('is-active');
        trigger.setAttribute('aria-pressed', 'false');
        updateGeneographImageProjectResults();
    });
    root?.querySelector('[data-geneo-image-filters]')?.addEventListener('click', () =>
    {
        const existing = root.querySelector('.rp-filter-panel');
        if (existing) { existing.remove(); root.querySelector('[data-geneo-image-filters]').setAttribute('aria-expanded', 'false'); return; }
        const panel = document.createElement('section');
        panel.className = 'rp-filter-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', i18nT('shared:picker.filters'));
        panel.innerHTML = `<h3>${i18nT('shared:picker.filters')}</h3>${rpPhotoFilterFieldsMarkup(geneoImagePickerProjectId(), picker.filters, { tagged: picker.mode === 'avatar' })}
          <div class="rp-filter-actions"><button class="button secondary" type="button" data-geneo-clear-filters>${i18nT('shared:picker.clearFilters')}</button>
          <button class="button primary" type="button" data-geneo-done-filters>${i18nT('shared:picker.done')}</button></div>`;
        root.append(panel);
        const trigger = root.querySelector('[data-geneo-image-filters]');
        const bounds = root.getBoundingClientRect();
        const target = trigger.getBoundingClientRect();
        panel.style.top = `${target.bottom - bounds.top + 8}px`;
        panel.style.right = bounds.width <= 600 ? '12px' : '24px';
        panel.style.maxHeight = `${Math.max(180, bounds.bottom - target.bottom - 100)}px`;
        trigger.setAttribute('aria-expanded', 'true');
        rpBindPhotoFilterFields(panel.querySelector('.rp-photo-filters'), picker.filters, values =>
        {
            picker.filters = values;
            trigger.classList.toggle('is-active', Boolean(picker.mode === 'avatar' && values.tagged));
            trigger.setAttribute('aria-pressed', String(Boolean(picker.mode === 'avatar' && values.tagged)));
            updateGeneographImageProjectResults();
        });
        panel.querySelector('[data-geneo-clear-filters]').addEventListener('click', () =>
        {
            picker.filters = { favorite: false, person: '', tagged: false };
            trigger.classList.remove('is-active');
            trigger.setAttribute('aria-pressed', 'false');
            panel.remove(); trigger.setAttribute('aria-expanded', 'false');
            updateGeneographImageProjectResults();
        });
        panel.querySelector('[data-geneo-done-filters]').addEventListener('click', () =>
        {
            panel.remove(); trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
        });
        panel.addEventListener('keydown', event =>
        {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            panel.remove(); trigger.setAttribute('aria-expanded', 'false'); trigger.focus();
        });
        panel.querySelector('input')?.focus();
    });
    root?.addEventListener('pointerdown', event =>
    {
        if (event.target.closest('.rp-filter-panel,[data-geneo-image-filters]')) return;
        root.querySelector('.rp-filter-panel')?.remove();
        root.querySelector('[data-geneo-image-filters]').setAttribute('aria-expanded', 'false');
    });
    modalBackdrop.querySelector('[data-geneo-image-browse]')?.addEventListener('click', () =>
    {
        picker.addView = picker.addView === 'browse' ? 'results' : 'browse';
        if (['replace', 'avatar'].includes(picker.mode)) picker.sourceTab = 'project';
        renderGeneographImagePickerModal({ focusSelector: '[data-geneo-image-browse]' });
    });
    modalBackdrop.querySelector('[data-geneo-image-selected]')?.addEventListener('click', () =>
    {
        picker.addView = picker.addView === 'selected' ? 'results' : 'selected';
        renderGeneographImagePickerModal({ focusSelector: '[data-geneo-image-selected]' });
    });
    modalBackdrop.querySelectorAll('[data-geneo-image-scope]').forEach(button =>
        button.addEventListener('click', () =>
        {
            picker.albumScopeId = button.dataset.geneoImageScope;
            picker.addView = 'results';
            if (['replace', 'avatar'].includes(picker.mode)) picker.sourceTab = 'project';
            renderGeneographImagePickerModal({ focusSelector: '[data-geneo-image-search]' });
        }));
    modalBackdrop.querySelector('[data-geneo-image-sort]')?.addEventListener('change', event =>
    {
        picker.imageSort = event.target.value;
        updateGeneographImageProjectResults();
    });
}

function geneoAvatarCropToRegion(value, photo)
{
    const crop = normalizePersonPhotoCrop(value);
    const aspect = (Number(photo?.width) || 1) / (Number(photo?.height) || 1);
    const width = Math.min(1, 1 / aspect) / crop.zoom;
    const height = Math.min(1, aspect) / crop.zoom;
    return normalizeFaceRegion({
        x: .5 + (crop.centerX - .5) * width - width / 2,
        y: .5 + (crop.centerY - .5) * height - height / 2,
        width, height
    }, FACE_REGION_MIN);
}

function geneoAvatarPickerSelection()
{
    return geneoImagePickerSelectedSources()[0] || null;
}

function geneoAvatarPickerRestoreFocus(picker)
{
    if (!picker?.originNodeId) return;
    requestAnimationFrame(() => main.querySelector(
        `[data-geneo-avatar-node="${CSS.escape(picker.originNodeId)}"][data-geneo-avatar-location="${picker.originLocation}"]`
    )?.focus({ preventScroll: true }));
}

function closeGeneographAvatarPicker({ render = false } = {})
{
    const picker = { ...state.geneoImagePicker };
    resetGeneographImagePickerState();
    closeModal({ force: true });
    if (render) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    geneoAvatarPickerRestoreFocus(picker);
}

function cancelGeneographAvatarPicker()
{
    closeGeneographAvatarPicker();
}

function advanceGeneographAvatarPicker()
{
    const picker = state.geneoImagePicker;
    const selection = geneoAvatarPickerSelection();
    if (picker.mode !== 'avatar' || !selection || picker.uploadBusy) return;
    const person = getGeneographPerson(picker.personId);
    if (!person) return;
    const sameSource = selection.scope === 'project'
        ? person.photoId === selection.photo.id
        : person.photoAssetId === selection.draft?.id;
    picker.avatarRegion = sameSource
        ? normalizeFaceRegion(person.photoRegion, FACE_REGION_MIN)
            || (person.photoCrop ? geneoAvatarCropToRegion(person.photoCrop, selection.photo) : { ...FACE_REGION_DEFAULT })
        : { ...FACE_REGION_DEFAULT };
    picker.step = 'adjust';
    renderGeneographAvatarAdjustModal();
}

function renderGeneographAvatarAdjustModal()
{
    const picker = state.geneoImagePicker;
    const selection = geneoAvatarPickerSelection();
    const person = getGeneographPerson(picker.personId);
    if (!selection || !person) return;
    const photo = selection.photo;
    const region = normalizeFaceRegion(picker.avatarRegion, FACE_REGION_MIN) || { ...FACE_REGION_DEFAULT };
    picker.avatarRegion = region;
    const preview = () => renderPersonPhotoRegionMedia(photo, region);
    openModal(`<div class="modal person-photo-picker-modal geneo-avatar-picker-modal" data-geneo-image-picker data-geneo-avatar-adjust role="dialog" aria-modal="true" aria-labelledby="geneoAvatarAdjustTitle">
      <div class="modal-header"><div><h2 id="geneoAvatarAdjustTitle">${escapeHtml(geneoText('pickers.changePhotoForName', { name: geneoPersonDisplayName(person) }))}</h2><p>${escapeHtml(geneoText('pickers.thisPhotoWillAppearOnlyOn'))}</p></div>
        <button class="close-button" type="button" data-geneo-avatar-cancel aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
      <div class="modal-body person-photo-picker-body">
        <div class="person-photo-picker-step" aria-label="${escapeHtml(geneoText('pickers.adjustPhoto'))}">${escapeHtml(geneoText('pickers.adjustPhoto'))}</div>
        <div class="person-photo-adjust-layout">
          <div class="person-photo-crop-column">
            ${renderFaceRegionSelector(photo, region)}
            <p class="person-photo-crop-hint">${escapeHtml(geneoText('pickers.dragToSelectAFaceMove'))}</p>
            <button class="person-photo-tool-button" type="button" data-geneo-avatar-reset>${escapeHtml(geneoText('pickers.resetArea'))}</button>
          </div>
          <aside class="person-photo-preview-column" aria-label="${escapeHtml(geneoText('pickers.avatarPreviews'))}">
            <div class="person-photo-preview-card"><strong>${escapeHtml(geneoText('pickers.cardPreview'))}</strong><div class="person-photo-preview-avatar geneo-card">${preview()}</div></div>
            <div class="person-photo-preview-card"><strong>${escapeHtml(geneoText('pickers.inspectorPreview'))}</strong><div class="person-photo-preview-avatar geneo-inspector-preview">${preview()}</div></div>
          </aside>
        </div>
      </div>
      <div class="modal-footer"><button class="button secondary" type="button" data-geneo-avatar-back>${escapeHtml(geneoText('pickers.back'))}</button><div class="modal-footer-actions">
        <button class="button secondary" type="button" data-geneo-avatar-cancel>${escapeHtml(i18nT('common:actions.cancel'))}</button>
        <button class="button primary" type="button" data-geneo-avatar-save>${escapeHtml(geneoText('pickers.usePhoto'))}</button>
      </div></div></div>`);
    bindGeneographAvatarAdjustModal();
    requestAnimationFrame(() => modalBackdrop.querySelector('[data-face-region-box]')?.focus());
}

function bindGeneographAvatarAdjustModal()
{
    const root = modalBackdrop.querySelector('[data-geneo-avatar-adjust]');
    if (!root) return;
    bindFaceRegionSelector(root,
        () => state.geneoImagePicker.avatarRegion,
        region =>
        {
            state.geneoImagePicker.avatarRegion = region;
            root.querySelectorAll('.person-photo-region-preview').forEach(preview =>
            {
                preview.dataset.faceRegion = JSON.stringify(region);
                positionFaceRegionMedia(preview);
            });
        });
    root.querySelector('[data-geneo-avatar-reset]')?.addEventListener('click', () =>
    {
        state.geneoImagePicker.avatarRegion = { ...FACE_REGION_DEFAULT };
        renderGeneographAvatarAdjustModal();
    });
    root.querySelector('[data-geneo-avatar-back]')?.addEventListener('click', () =>
    {
        state.geneoImagePicker.step = 'choose';
        renderGeneographImagePickerModal();
    });
    root.querySelector('[data-geneo-avatar-save]')?.addEventListener('click', saveGeneographAvatarPhoto);
    root.querySelectorAll('[data-geneo-avatar-cancel]').forEach(button => button.addEventListener('click', cancelGeneographAvatarPicker));
}

function saveGeneographAvatarPhoto()
{
    const picker = state.geneoImagePicker;
    const board = selectedGeneographBoard();
    const person = getGeneographPerson(picker.personId);
    const selection = geneoAvatarPickerSelection();
    if (!board || board.id !== picker.boardId || !person || !selection || picker.step !== 'adjust') return;
    const projectPhoto = selection.scope === 'project'
        ? getPhoto(selection.photo.id, { projectId: board.projectId })
        : null;
    const existingAsset = selection.scope === 'board'
        ? getGeneographBoardAsset(selection.draft?.id, board.diagram)
        : null;
    if (selection.scope === 'project' ? !projectPhoto || projectPhoto.deletedAt : !existingAsset && !photoUploadDraftIsValid(selection.draft))
    {
        modalBackdrop.querySelector('[data-geneo-avatar-save]')?.insertAdjacentHTML('beforebegin', `<span class="geneo-avatar-error" role="alert">${escapeHtml(geneoText('pickers.thisPhotoIsNoLongerAvailable'))}</span>`);
        return;
    }
    const region = normalizeFaceRegion(picker.avatarRegion, FACE_REGION_MIN) || { ...FACE_REGION_DEFAULT };
    const unchangedSource = selection.scope === 'project'
        ? person.photoId === projectPhoto.id && !person.photoAssetId
        : person.photoAssetId === existingAsset?.id && !person.photoId;
    if (unchangedSource && !person.photoCrop
        && JSON.stringify(person.photoRegion) === JSON.stringify(region))
    {
        closeGeneographAvatarPicker();
        return;
    }
    geneoPushHistory();
    const asset = selection.scope === 'board'
        ? existingAsset || createGeneographBoardAsset(selection.draft, board.diagram)
        : null;
    person.photoId = projectPhoto?.id || null;
    person.photoAssetId = asset?.id || null;
    person.photoCrop = null;
    person.photoRegion = region;
    pruneGeneographBoardAssets(board.diagram);
    touchGeneographBoard();
    closeGeneographAvatarPicker({ render: true });
}

function removeGeneographAvatarPhoto()
{
    const picker = state.geneoImagePicker;
    const board = selectedGeneographBoard();
    const person = getGeneographPerson(picker.personId);
    if (!board || board.id !== picker.boardId || !person || (!person.photoId && !person.photoAssetId)) return;
    geneoPushHistory();
    person.photoId = null;
    person.photoAssetId = null;
    person.photoCrop = null;
    person.photoRegion = null;
    pruneGeneographBoardAssets(board.diagram);
    touchGeneographBoard();
    closeGeneographAvatarPicker({ render: true });
}

function openGeneographAvatarPicker(personId, { nodeId = null, location = 'card' } = {})
{
    const board = selectedGeneographBoard();
    const person = getGeneographPerson(personId);
    if (!board || !person) return;
    const photos = getProjectPhotos(board.projectId).filter(photo => !photo.deletedAt);
    const asset = person.photoAssetId ? getGeneographBoardAsset(person.photoAssetId, board.diagram) : null;
    resetGeneographImagePickerState();
    Object.assign(state.geneoImagePicker, {
        open: true, mode: 'avatar', boardId: board.id, personId,
        originNodeId: nodeId, originLocation: location,
        sourceTab: 'project',
        addView: 'results',
        filters: { favorite: false, person: '', tagged: photos.some(photo => photoIsTaggedWithPerson(photo, person.treePersonId || person.id)) },
        selectedProjectPhotoIds: person.photoId ? [person.photoId] : [],
        uploadDrafts: asset ? [{ ...asset }] : [],
        avatarRegion: normalizeFaceRegion(person.photoRegion, FACE_REGION_MIN)
    });
    if (!photos.length && !asset) state.geneoImagePicker.sourceTab = 'upload';
    renderGeneographImagePickerModal();
}

function openGeneographImagePicker({
    mode = 'add',
    nodeId = null
} = {})
{
    const replacing = mode === 'replace';

    const node = replacing
        ? getGeneographNode(nodeId)
        : null;

    if (
        replacing
        && node?.type !== 'image'
    )
    {
        return;
    }

    const photos = getProjectPhotos(
        geneoImagePickerProjectId()
    ).filter(photo => !photo.deletedAt);

    const currentRef = replacing
        ? normalizeGeneographImageRef(node)
        : null;

    resetGeneographImagePickerState();

    Object.assign(state.geneoImagePicker, {
        open: true,
        mode: replacing ? 'replace' : 'add',
        nodeId: replacing ? node.id : null,

        sourceTab:
          currentRef?.scope === 'project'
          || photos.length
              ? 'project'
              : 'upload',

        selectedProjectPhotoIds:
          currentRef?.scope === 'project'
              ? [currentRef.id]
              : [],

        uploadDrafts: [],
        uploadErrors: [],
        uploadBusy: false
    });

    if (replacing && state.geneoImagePicker.sourceTab === 'upload')
    {
        state.geneoImagePicker.addView = 'upload';
    }

    renderGeneographImagePickerModal();
}

function openGeneographTreePersonPicker()
{
    openGeneographTreeImport();
}
