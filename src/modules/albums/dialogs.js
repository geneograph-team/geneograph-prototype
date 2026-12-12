// Album name and description fields shared by the new, edit and picker create forms.
function renderAlbumFormFields(nameId, descriptionId, { name = '', description = '', nameAttrs = '', descriptionAttrs = '' } = {})
{
    return `<div class="field">
          <label for="${nameId}">${escapeHtml(albumsText('albumForm.name'))}</label>
          <input id="${nameId}" required autocomplete="off" value="${escapeHtml(name)}" placeholder="${escapeHtml(albumsText('albumForm.namePlaceholder'))}" ${nameAttrs}>
        </div>
        <div class="field">
          <label for="${descriptionId}">${escapeHtml(albumsText('albumForm.description'))}</label>
          <textarea id="${descriptionId}" placeholder="${escapeHtml(albumsText('albumForm.descriptionPlaceholder'))}" ${descriptionAttrs}>${escapeHtml(description)}</textarea>
        </div>`;
}

function renderAlbumFormModal({ titleId, title, subtitle, formId, fields, submitLabel })
{
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
        <div class="modal-header">
          <div><h2 id="${titleId}">${escapeHtml(title)}</h2><p data-user-content>${escapeHtml(subtitle)}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="${formId}">
          <div class="modal-body form-grid">${fields}</div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(submitLabel)}</button>
          </div>
        </form>
      </div>`;
}

function openNewAlbumModal()
{
    openModal(renderAlbumFormModal({
        titleId: 'newAlbumTitle',
        title: albumsText('albumForm.newTitle'),
        subtitle: albumsText('albumForm.newSubtitle'),
        formId: 'newAlbumForm',
        fields: renderAlbumFormFields('albumName', 'albumDescription'),
        submitLabel: albumsText('nav.createAlbum')
    }));

    modalBackdrop.querySelector('#newAlbumForm')?.addEventListener('submit', event =>
    {
        event.preventDefault();
        const projectId = requireActiveProjectId();
        if (!projectId) return;
        const album = {
            id: `album-${Date.now()}`,
            projectId,
            name: modalBackdrop.querySelector('#albumName').value.trim(),
            description: modalBackdrop.querySelector('#albumDescription').value.trim(),
            createdAt: new Date().toISOString()
        };
        if (!album.name) return;

        sampleData.albums.push(album);
        if (typeof recordProjectActivity === 'function')
        {
            recordProjectActivity({
                projectId,
                category: 'album',
                action: 'created',
                module: 'Albums',
                targetId: album.id,
                targetType: 'album',
                label: album.name
            });
        }
        markPrototypeSessionEdited();
        state.albumsView = 'album';
        state.activeAlbumId = album.id;
        closeModal();
        renderAlbums();
        showToast(albumsText('toasts.albumCreated'));
    });
}

// Cover row of the Edit album dialog (#644). The choice stays a draft until Save.
function renderAlbumCoverField()
{
    return `<fieldset class="field albums-cover-field">
          <legend>${escapeHtml(albumsText('cover.label'))}</legend>
          <div class="albums-cover-row">
            <span class="albums-cover-preview" data-album-cover-preview></span>
            <div class="albums-cover-copy">
              <strong data-album-cover-mode></strong>
              <p data-album-cover-hint></p>
              <div class="albums-cover-actions">
                <button class="button secondary" type="button" data-album-cover-choose>${escapeHtml(albumsText('cover.choose'))}</button>
                <button class="button secondary" type="button" data-album-cover-automatic hidden>${escapeHtml(albumsText('cover.useAutomatic'))}</button>
              </div>
            </div>
          </div>
        </fieldset>`;
}

// Nested cover picker (#644): only this album's photos, with search and a live tile
// preview. The first tile is Automatic (''). No upload and no crop positioning.
function openAlbumCoverPicker(album, selectedPhotoId, onSelect)
{
    const projectId = album.projectId;
    let chosen = selectedPhotoId || '';
    let query = '';
    const members = () => getProjectPhotos(projectId)
        .filter(photo => (photo.albumIds || []).includes(album.id))
        .sort(compareAlbumAutomaticPreview);
    const name = albumDisplayField(album, 'name');
    const renderGrid = () =>
    {
        const needle = query.trim().toLocaleLowerCase();
        const matches = members().filter(photo => !needle
            || `${photoDisplayTitle(photo)} ${photo.title || ''} ${photo.filename || ''}`.toLocaleLowerCase().includes(needle));
        const automatic = needle ? '' : `<button type="button" class="project-cover-photo-item albums-cover-picker-automatic"
                data-album-cover-option="" aria-pressed="${String(!chosen)}">
                <span class="albums-cover-picker-art">${renderAlbumFolderArt(getAlbumAutomaticPreviewPhoto(album.id))}</span>
                <span>${escapeHtml(albumsText('cover.automatic'))}</span>
            </button>`;
        const photos = matches.map(photo =>
        {
            const title = photoDisplayTitle(photo) || albumsText('photo.untitled');
            return `<button type="button" class="project-cover-photo-item" data-album-cover-option="${escapeHtml(photo.id)}"
                aria-pressed="${String(chosen === photo.id)}" title="${escapeHtml(title)}">
                ${renderAlbumsPreviewHost(photo, { layout: 'list', label: title })}
                <span data-user-content>${escapeHtml(title)}</span>
            </button>`;
        }).join('');
        return automatic + (photos || (needle ? `<p class="project-cover-photo-empty">${escapeHtml(albumsText('cover.noMatches'))}</p>` : ''));
    };

    openNestedModal(`<div class="modal project-cover-photo-modal albums-cover-picker-modal" role="dialog" aria-modal="true" aria-labelledby="albumCoverPickerTitle">
        <div class="modal-header">
          <div><h2 id="albumCoverPickerTitle">${escapeHtml(albumsText('cover.pickerTitle'))}</h2><p data-user-content>${escapeHtml(albumsText('cover.pickerDescription', { name }))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="project-cover-photo-body">
          <div class="project-cover-photo-preview-pane albums-cover-picker-preview" role="group" aria-label="${escapeHtml(albumsText('cover.preview'))}">
            <span data-album-cover-picker-preview></span>
            <span class="albums-cover-picker-caption">
              <strong data-user-content>${escapeHtml(name)}</strong>
              <small data-album-cover-picker-mode></small>
            </span>
          </div>
          <div class="project-cover-photo-library">
            <div class="project-cover-photo-toolbar">
              <div class="app-search-field project-cover-photo-search">${icon.search}<input data-album-cover-search type="search"
                placeholder="${escapeHtml(albumsText('cover.search'))}" aria-label="${escapeHtml(albumsText('cover.search'))}" autocomplete="off"></div>
            </div>
            <div class="project-cover-photo-grid" data-album-cover-grid>${renderGrid()}</div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button primary" type="button" data-album-cover-confirm>${escapeHtml(albumsText('cover.use'))}</button>
        </div>
      </div>`);

    const modal = modalBackdrop.querySelector('.albums-cover-picker-modal');
    const grid = modal.querySelector('[data-album-cover-grid]');
    const refreshPreview = () =>
    {
        modal.querySelector('[data-album-cover-picker-preview]').innerHTML = renderAlbumFolderArt(getAlbumPreviewPhoto(album.id, chosen));
        modal.querySelector('[data-album-cover-picker-mode]').textContent = albumsText(chosen ? 'cover.chosen' : 'cover.automatic');
        mountAlbumsPreviews(modal);
    };
    const refreshGrid = () =>
    {
        grid.innerHTML = renderGrid();
        mountAlbumsPreviews(grid);
    };
    modal.querySelector('[data-album-cover-search]').addEventListener('input', event =>
    {
        query = event.target.value;
        refreshGrid();
    });
    grid.addEventListener('click', event =>
    {
        const option = event.target.closest('[data-album-cover-option]');
        if (!option) return;
        chosen = option.dataset.albumCoverOption;
        grid.querySelectorAll('[data-album-cover-option]').forEach(button =>
            button.setAttribute('aria-pressed', String(button === option)));
        refreshPreview();
    });
    modal.querySelector('[data-album-cover-confirm]').addEventListener('click', () =>
    {
        closeModal();
        onSelect(chosen);
    });
    refreshPreview();
    mountAlbumsPreviews(grid);
}

function openEditAlbumModal()
{
    const album = getProjectAlbums().find(item => item.id === state.activeAlbumId);
    if (!album) return;

    const sourceName = album.name || '';
    const nameSession = createLocalizedFieldSession('album', album, 'name', { projectId: album.projectId });
    const descriptionSession = createLocalizedFieldSession('album', album, 'description', { projectId: album.projectId, multiline: true });

    openModal(renderAlbumFormModal({
        titleId: 'editAlbumTitle',
        title: albumsText('albumForm.editTitle'),
        subtitle: nameSession.displayedValue,
        formId: 'editAlbumForm',
        fields: renderAlbumFormFields('editAlbumName', 'editAlbumDescription', {
            name: nameSession.displayedValue,
            description: descriptionSession.displayedValue
        }) + renderAlbumCoverField(),
        submitLabel: i18nT('common:actions.save')
    }));

    // '' is the automatic preview; a stale stored cover starts as automatic.
    let coverDraft = albumHasCustomCover(album) ? album.coverPhotoId : '';
    const coverField = modalBackdrop.querySelector('.albums-cover-field');
    const chooseCover = coverField.querySelector('[data-album-cover-choose]');
    const automaticCover = coverField.querySelector('[data-album-cover-automatic]');
    const refreshCover = () =>
    {
        const preview = getAlbumPreviewPhoto(album.id, coverDraft);
        coverField.querySelector('[data-album-cover-preview]').innerHTML = renderAlbumFolderArt(preview);
        coverField.querySelector('[data-album-cover-mode]').textContent = albumsText(coverDraft ? 'cover.chosen' : 'cover.automatic');
        coverField.querySelector('[data-album-cover-hint]').textContent = albumsText(
            coverDraft ? 'cover.chosenHint' : preview ? 'cover.automaticHint' : 'cover.emptyHint');
        chooseCover.disabled = !getAlbumPhotoCount(album.id);
        automaticCover.hidden = !coverDraft;
        mountAlbumsPreviews(coverField);
    };
    chooseCover.addEventListener('click', () => openAlbumCoverPicker(album, coverDraft, photoId =>
    {
        coverDraft = photoId;
        refreshCover();
    }));
    automaticCover.addEventListener('click', () =>
    {
        coverDraft = '';
        refreshCover();
        chooseCover.focus({ preventScroll: true });
    });
    refreshCover();

    modalBackdrop.querySelector('#editAlbumForm')?.addEventListener('submit', event =>
    {
        event.preventDefault();
        const clean = value => value.trim();
        const name = resolveLocalizedFieldSession(modalBackdrop.querySelector('#editAlbumName')?.value, nameSession, { clean });
        const description = resolveLocalizedFieldSession(modalBackdrop.querySelector('#editAlbumDescription')?.value, descriptionSession, { clean });

        if (name.value && name.changed)
        {
            album.name = name.value;
            markBuiltInSampleFieldAuthored(album, 'name');
        }
        if (description.changed)
        {
            album.description = description.value;
            markBuiltInSampleFieldAuthored(album, 'description');
        }
        if (coverDraft !== (albumHasCustomCover(album) ? album.coverPhotoId : ''))
        {
            if (coverDraft && albumCoverMemberPhoto(album, coverDraft)) album.coverPhotoId = coverDraft;
            else delete album.coverPhotoId;
        }
        if (album.name !== sourceName && typeof recordProjectActivity === 'function')
        {
            recordProjectActivity({
                projectId: album.projectId,
                category: 'album',
                action: 'renamed',
                module: 'Albums',
                targetId: album.id,
                targetType: 'album',
                label: album.name
            });
        }
        markPrototypeSessionEdited();
        closeModal();
        renderAlbums();
        showToast(albumsText('toasts.albumUpdated'));
    });
}

function openDeleteAlbumConfirm(albumId)
{
    const album = getProjectAlbums().find(item => item.id === albumId);
    if (!album) return;
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="deleteAlbumTitle"><div class="modal-header"><div><h2 id="deleteAlbumTitle">${escapeHtml(albumsText('deleteAlbum.title'))}</h2><p data-user-content>${escapeHtml(albumDisplayField(album, 'name'))}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div><div class="modal-body"><p>${escapeHtml(albumsText('deleteAlbum.body'))} ${escapeHtml(i18nT('common:delete.cannotUndo'))}</p></div><div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button danger" type="button" data-confirm-album-delete>${escapeHtml(i18nT('common:delete.confirm'))}</button></div></div>`);
    modalBackdrop.querySelector('[data-confirm-album-delete]')?.addEventListener('click', () =>
    {
        const albumIndex = sampleData.albums.findIndex(item => item.id === album.id);
        if (albumIndex >= 0)
        {
            sampleData.albums.splice(albumIndex, 1);
            if (typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId: album.projectId,
                    category: 'album',
                    action: 'deleted',
                    module: 'Albums',
                    targetId: album.id,
                    targetType: 'album',
                    label: album.name
                });
            }
            markPrototypeSessionEdited();
        }
        const now = new Date().toISOString();
        sampleData.media.forEach(photo =>
        {
            if (!(photo.albumIds || []).includes(album.id)) return;
            photo.albumIds = photo.albumIds.filter(id => id !== album.id);
            photo.updatedAt = now;
        });
        state.albumsView = 'all'; state.activeAlbumId = null; closeModal(); renderAlbums();
        showToast(albumsText('toasts.albumDeleted'));
    });
}

function renderAddPhotosModal(addPhotos)
{
    const {
        targetAlbumId,
        uploads,
        renderUploadTile
    } = addPhotos;
    const maxMegabytes = Math.round(PHOTO_UPLOAD_MAX_BYTES / (1024 * 1024));
    const photoCount = uploads.uploadDrafts.length;
    openModal(`<div class="modal person-photo-picker-modal person-photos-adder-modal rp-upload-staging ${photoCount ? 'has-items' : ''}"
            data-albums-photo-upload role="dialog" aria-modal="true" aria-labelledby="albumsPhotoUploadTitle">
            <div class="modal-header">
              <div>
                <h2 id="albumsPhotoUploadTitle">${escapeHtml(albumsText('toolbar.addPhotos'))}</h2>
                <p>${escapeHtml(albumsText(targetAlbumId ? 'upload.toAlbum' : 'upload.toProject'))}</p>
              </div>
              <button class="close-button" type="button" data-close aria-label="${escapeHtml(albumsText('upload.close'))}">${icon.close}</button>
            </div>
            <div class="modal-body person-photo-picker-body person-photos-adder-body">
              <div class="person-photos-adder-upload-panel">
                <div class="person-photo-upload-dropzone person-photos-adder-upload-dropzone upload-dropzone ${photoCount ? 'has-drafts' : ''}"
                  data-albums-photo-upload-dropzone role="button" tabindex="0" aria-label="${escapeHtml(i18nT('shared:mediaPicker.choosePhotos'))}">
                  <input type="file" accept="${PHOTO_UPLOAD_ALLOWED_TYPES.join(',')}" multiple data-albums-photo-upload-file hidden>
                  ${renderUploadDropzonePrompt(photoCount ? i18nT('shared:mediaPicker.addMorePhotos') : albumsText('upload.dropOrChoose'),
                    albumsText('upload.limit', { mb: maxMegabytes }))}
                </div>
                ${renderUploadErrors(uploads.errors.entries)}
                ${photoCount ? `<div class="rp-upload-tiles">${uploads.uploadDrafts.map(renderUploadTile).join('')}</div>` : ''}
              </div>
            </div>
            <div class="modal-footer person-photos-adder-footer">
              <p class="albums-photo-upload-notice">
                <span aria-hidden="true">${icon.warning}</span>
                <span>${escapeHtml(i18nT('shared:mediaPicker.temporaryFilesNotice'))}</span>
              </p>
              <div class="modal-footer-actions">
                <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                <button class="button primary" type="button" data-albums-photo-upload-save ${photoCount ? '' : 'disabled'}>${escapeHtml(albumsText('upload.add', { count: photoCount }))}</button>
              </div>
            </div>
          </div>`);
    bindAddPhotosModal(addPhotos);
}

function bindAddPhotosModal(addPhotos)
{
    const {
        uploads,
        processFiles,
        commitUploads
    } = addPhotos;
    const modal =
        modalBackdrop.querySelector(
            '[data-albums-photo-upload]'
        );

    if (!modal)
    {
        return;
    }

    const fileInput =
        modal.querySelector(
            '[data-albums-photo-upload-file]'
        );


    fileInput?.addEventListener(
        'change',
        () =>
        {
            processFiles(
                fileInput.files
            );
        }
    );

    const dropzone =
        modal.querySelector(
            '[data-albums-photo-upload-dropzone]'
        );

    if (dropzone)
    {
        bindUploadDropzoneChooser(dropzone, fileInput);
        [
            'dragenter',
            'dragover'
        ].forEach(type =>
        {
            dropzone.addEventListener(
                type,
                event =>
                {
                    event.preventDefault();

                    dropzone.classList.add(
                        'is-dragging'
                    );
                }
            );
        });

        [
            'dragleave',
            'drop'
        ].forEach(type =>
        {
            dropzone.addEventListener(
                type,
                event =>
                {
                    event.preventDefault();

                    dropzone.classList.remove(
                        'is-dragging'
                    );
                }
            );
        });

        dropzone.addEventListener(
            'drop',
            event =>
            {
                processFiles(
                    event.dataTransfer?.files
                );
            }
        );
    }

    uploads.progress = createUploadProgress(modal, fileInput, dropzone);
    modalBackdrop.beforeClose = () => !uploads.processing;
    mountUploadStagingPreviews(modal, modal, uploads.uploadDrafts);
    modal.addEventListener(
        'click',
        event =>
        {
            if (uploads.processing) return;
            if (event.target.closest('[data-upload-errors-dismiss]'))
            {
                uploads.errors.clear();
                renderAddPhotosModal(addPhotos);
                return;
            }
            const removeButton =
                event.target.closest(
                    '[data-person-photos-adder-remove-upload]'
                );

            if (removeButton)
            {
                const draftId =
                    removeButton.dataset
                        .personPhotosAdderRemoveUpload;

                uploads.uploadDrafts =
                    uploads.uploadDrafts.filter(
                        draft =>
                            draft.id !== draftId
                    );

                renderAddPhotosModal(addPhotos);
                return;
            }

            if (
                event.target.closest(
                    '[data-albums-photo-upload-save]'
                )
            )
            {
                commitUploads();
            }
        }
    );
}

function createAddPhotosModalState(addPhotos)
{
    const { projectId } = addPhotos;

    /*
      * Capture the destination when the modal
      * opens. Switching state while files are
      * being read cannot redirect the upload.
      */
    const targetAlbumId =
        state.albumsView === 'album'
        && state.activeAlbumId
        && getProjectAlbums(
            projectId
        ).some(
            album =>
                album.id
            === state.activeAlbumId
        )
            ? state.activeAlbumId
            : '';

    const uploads = {
        uploadDrafts: [],
        errors: createUploadErrorLog(),
        processing: false,
        progress: undefined
    };
    const renderDialog = () => renderAddPhotosModal(addPhotos);
    const destinationProject = validProjectById(projectId);

    const renderUploadTile = draft => `
        <article class="rp-upload-tile">
          <span class="rp-upload-tile-preview" data-upload-preview="${escapeHtml(draft.id)}">${icon.image}</span>
          <strong title="${escapeHtml(draft.filename)}">${escapeHtml(draft.filename)}</strong>
          <small>${draft.width} × ${draft.height} · ${formatMediaBytes(draft.sizeBytes)}</small>
          <button class="rp-upload-remove" type="button"
            data-person-photos-adder-remove-upload="${escapeHtml(draft.id)}"
            aria-label="${escapeHtml(i18nT('shared:mediaPicker.removeNamed', { name: draft.filename }))}">${icon.close}</button>
        </article>
      `;
    Object.assign(addPhotos, {
        uploads,
        renderDialog,
        destinationProject,
        renderUploadTile
    });
}

function createAddPhotosFileProcessor(addPhotos)
{
    const { uploads, renderDialog } = addPhotos;

    const processFiles =
        async fileList =>
        {
            if (uploads.processing)
            {
                return;
            }

            const knownSignatures =
                new Set(
                    uploads.uploadDrafts.map(
                        draft =>
                            draft.signature
                    )
                );

            const files =
                Array.from(
                    fileList || []
                ).filter(file =>
                {
                    const signature =
                        photoUploadFileSignature(
                            file
                        );

                    if (
                        knownSignatures.has(
                            signature
                        )
                    )
                    {
                        return false;
                    }

                    knownSignatures.add(
                        signature
                    );

                    return true;
                });

            if (!files.length)
            {
                return;
            }

            uploads.processing = true;
            const modal = modalBackdrop.querySelector('[data-albums-photo-upload]');
            uploads.progress.begin(i18nT('shared:mediaPicker.preparingPhotos'), files.length);
            uploadStagingSessions.get(modal)?.();
            let processed = 0, failed = 0;
            try
            {
                await uploadPaint();
                // Overlap a few original reads while shared image inspection stays serial.
                const batchSize = 4;
                for (let offset = 0; offset < files.length; offset += batchSize)
                {
                    if (!modal.isConnected) return;
                    const batch = files.slice(offset, offset + batchSize);
                    const results = await Promise.allSettled(batch.map(file =>
                        createPhotoUploadDraft(file, { idPrefix: 'albums-photo-upload-draft' })));
                    if (!modal.isConnected) return;
                    results.forEach((result, index) =>
                    {
                        if (result.status === 'fulfilled')
                        {
                            uploads.uploadDrafts.push(result.value);
                            uploads.errors.accept(batch[index]);
                        }
                        else
                        {
                            uploads.errors.reject(batch[index], result.reason);
                            failed++;
                        }
                        uploads.progress.update(++processed, failed);
                    });
                    await uploadYield();
                }
            }
            finally
            {
                uploads.processing = false;
                uploads.progress.end();
                if (modal.isConnected) renderDialog();
            }
        };
    Object.assign(addPhotos, { processFiles });
}

function createAddPhotosCommit(addPhotos)
{
    const { projectId, targetAlbumId, uploads, renderDialog, destinationProject } = addPhotos;

    const commitUploads = async () =>
    {
        if (uploads.processing || !uploads.uploadDrafts.length) return;
        if (uploads.uploadDrafts.some(draft => !photoUploadDraftIsValid(draft))
            || !destinationProject || validProjectById(projectId) !== destinationProject
            || (targetAlbumId && !getProjectAlbums(projectId).some(album => album.id === targetAlbumId)))
        {
            uploads.errors.clearCommit();
            uploads.errors.failCommit('', albumsText('upload.destinationInvalid'));
            renderDialog();
            return;
        }
        const modal = modalBackdrop.querySelector('[data-albums-photo-upload]');
        const project = validProjectById(projectId);
        uploads.processing = true;
        uploads.progress.begin(i18nT('shared:mediaPicker.addingPhotos'), uploads.uploadDrafts.length);
        uploadStagingSessions.get(modal)?.();
        const createdPhotos = [], remaining = [];
        const changes = new Map();
        uploads.errors.clearCommit();
        let processed = 0;
        try
        {
            await uploadPaint();
            for (const draft of uploads.uploadDrafts)
            {
                try
                {
                    if (validProjectById(projectId) !== project || (targetAlbumId && !getProjectAlbums(projectId).some(album => album.id === targetAlbumId)))
                        throw new Error(i18nT('shared:picker.destinationUnavailable'));
                    const photo = createMediaFromPhotoUpload({ projectId, draft, personIds: [], changes, idPrefix: 'photo-albums' });
                    if (!photo) throw new Error(i18nT('shared:mediaPicker.couldNotAddPhoto'));
                    if (targetAlbumId)
                    {
                        photo.albumIds = [...new Set([...(photo.albumIds || []), targetAlbumId])];
                        recordProjectMutation(changes, projectId, 'albums');
                    }
                    createdPhotos.push(photo);
                }
                catch (error)
                {
                    remaining.push(draft);
                    uploads.errors.failCommit(draft.filename, error);
                }
                uploads.progress.update(++processed, remaining.length);
                if (processed % uploadCommitBatchSize === 0)
                {
                    markPrototypeProjectsEdited(changes, { placeReferences: false });
                    changes.clear();
                    await uploadYield();
                }
            }
            if (createdPhotos.length && validProjectById(projectId) === project)
            {
                project.modifiedAt = new Date().toISOString();
                recordProjectMutation(changes, projectId, 'projects');
            }
            markPrototypeProjectsEdited(changes, { placeReferences: false });
            changes.clear();
            uploads.progress.finalizing();
            await uploadPaint();
            uploads.uploadDrafts = remaining;
            if (createdPhotos.length)
            {
                if (currentProjectId() === projectId && state.activeModule === 'Albums')
                {
                    state.selectedPhotoIds = [];
                    state.selectedPhotoId = createdPhotos[0].id;
                    renderAlbums();
                }
                showToast(albumsText('toasts.photosAdded', { count: createdPhotos.length }));
            }
        }
        finally
        {
            markPrototypeProjectsEdited(changes, { placeReferences: false });
            uploads.processing = false;
            uploads.progress.end();
            if (modal.isConnected)
            {
                if (remaining.length || !createdPhotos.length) renderDialog();
                else closeModal({ force: true });
            }
        }
    };
    Object.assign(addPhotos, { commitUploads });
}

function openAddPhotosModal()
{
    const projectId =
        requireActiveProjectId();

    if (!projectId)
    {
        return;
    }
    const addPhotos = { projectId };
    createAddPhotosModalState(addPhotos);
    createAddPhotosFileProcessor(addPhotos);
    createAddPhotosCommit(addPhotos);
    renderAddPhotosModal(addPhotos);
}

// Validate the full selection before mutating; publish one typed invalidation
// before any dependent album counts, previews or memberships can be read.
function applyAlbumPickerMembership(projectId, photoIds, albumDecisions)
{
    if (!projectId || currentProjectId() !== projectId || !albumDecisions.size) return false;
    const photos = photoIds.map(id => getPhoto(id, { projectId }));
    const albums = new Set(getProjectAlbums(projectId).map(album => album.id));
    if (!photos.length || photos.some(photo => !photo || photo.projectId !== projectId)
        || [...albumDecisions.keys()].some(id => !albums.has(id))) return false;
    const updatedAt = new Date().toISOString();
    let changed = false;
    for (const photo of photos)
    {
        const previous = photo.albumIds || [];
        const ids = new Set(previous);
        albumDecisions.forEach((linked, id) => linked ? ids.add(id) : ids.delete(id));
        if (previous.length === ids.size && previous.every(id => ids.has(id))) continue;
        photo.albumIds = [...ids];
        photo.updatedAt = updatedAt;
        changed = true;
    }
    if (!changed) return true;
    const removedAlbumIds = [...albumDecisions].filter(([, linked]) => !linked).map(([id]) => id);
    if (removedAlbumIds.length) clearAlbumCoversForPhotos(projectId, photoIds, removedAlbumIds);
    markPrototypeSessionEdited(projectId, ['media', 'albums'], { placeReferences: false });
    return true;
}

function openAddToAlbumModal()
{
    const projectId = currentProjectId();
    const photoIds = [...new Set(state.selectedPhotoIds || [])].filter(photoId => Boolean(getPhoto(photoId, { projectId })));
    if (!photoIds.length) return;

    let query = '';
    let createMode = false;
    const selectedAlbumIds = new Set(getProjectAlbums(projectId)
        .filter(album => getAlbumSelectedPhotoMembership(album.id, photoIds).complete).map(album => album.id));
    const albumDecisions = new Map();
    let createdAlbumId = '';
    const createDraft = { name: '', description: '' };

    const allAlbums = () => getProjectAlbums(projectId);
    const visibleAlbums = () =>
    {
        const normalizedQuery = query.trim().toLowerCase();
        if (!normalizedQuery) return allAlbums();
        return allAlbums().filter(album => album.id === createdAlbumId || albumPickerSearchText(album).includes(normalizedQuery));
    };

    const renderAlbumRow = album =>
    {
        const membership = getAlbumSelectedPhotoMembership(album.id, photoIds);
        const selected = selectedAlbumIds.has(album.id);
        const previewPhoto = getAlbumPreviewPhoto(album.id);
        const albumPhotoCount = getAlbumPhotoCount(album.id);
        const name = albumDisplayField(album, 'name') || i18nT('shared:mediaPicker.untitledAlbum');
        const description = albumDisplayField(album, 'description');
        const membershipLabel = membership.complete
            ? albumsText('picker.alreadyAdded')
            : membership.existingCount
                ? albumsText('picker.partlyAdded', { count: membership.existingCount, total: membership.selectedPhotoCount })
                : '';
        const choiceLabel = membership.complete
            ? albumsText('picker.containsAll', { name })
            : albumsText(selected ? 'picker.removeNamed' : 'picker.addNamed', { name });
        return `<label class="album-picker-result ${selected ? 'is-selected' : ''} ${membership.complete ? 'is-complete' : ''}" data-album-picker-row="${escapeHtml(album.id)}">
            <span class="album-picker-cover">${previewPhoto ? renderPhotoThumbnail(previewPhoto, { label: name }) : icon.folder}</span>
            <span class="album-picker-copy">
              <strong data-user-content>${escapeHtml(name)}</strong>
              <span class="album-picker-description"${description ? ' data-user-content' : ''}>${escapeHtml(description || i18nT('shared:picker.noDescription'))}</span>
              <span class="album-picker-meta">
                <span>${escapeHtml(albumsText('picker.photoCount', { count: albumPhotoCount }))}</span>
                ${membershipLabel ? `<span aria-hidden="true">·</span>
                  <span class="album-picker-membership ${membership.complete ? 'complete' : ''}">${escapeHtml(membershipLabel)}</span>` : ''}
              </span>
            </span>
            <input type="checkbox" value="${escapeHtml(album.id)}" data-album-picker-choice ${selected ? 'checked' : ''} ${membership.complete ? 'disabled' : ''}
              aria-label="${escapeHtml(choiceLabel)}">
          </label>`;
    };

    const renderResults = () =>
    {
        const albums = visibleAlbums();
        if (albums.length) return albums.map(renderAlbumRow).join('');
        const searching = Boolean(query.trim());
        return `<div class="album-picker-empty"><div class="album-picker-empty-card">
            <strong>${escapeHtml(albumsText(searching ? 'picker.noMatchesTitle' : 'browser.emptyTitle'))}</strong>
            <p>${escapeHtml(albumsText(searching ? 'picker.noMatchesBody' : 'picker.emptyBody'))}</p>
            ${searching
                ? `<div class="album-picker-empty-actions">
                    <button class="button secondary" type="button" data-album-picker-clear-search>${escapeHtml(albumsText('picker.clearSearch'))}</button>
                    <button class="button primary" type="button" data-album-picker-create>${escapeHtml(albumsText('nav.createAlbum'))}</button>
                  </div>`
                : `<button class="button primary" type="button" data-album-picker-create>${escapeHtml(albumsText('nav.createAlbum'))}</button>`}
          </div></div>`;
    };

    openModal(`<div class="modal photo-people-modal album-picker-modal" role="dialog" aria-modal="true" aria-labelledby="addToAlbumTitle">
          <div class="modal-header">
            <div>
              <h2 id="addToAlbumTitle">${escapeHtml(albumsText('selection.addToAlbum'))}</h2>
              <p>${escapeHtml(albumsText('picker.selectedPhotos', { count: photoIds.length }))}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(albumsText('picker.close'))}">${icon.close}</button>
          </div>
          <div class="album-picker-body">
            <div class="album-picker-browse" data-album-picker-browse>
              <div class="field photo-people-search-field album-picker-search">
                <label for="albumPickerSearch">${escapeHtml(albumsText('picker.find'))}</label>
                <div class="search-input">
                  ${icon.search}
                  <input id="albumPickerSearch" type="search" data-album-picker-search placeholder="${escapeHtml(albumsText('browser.search'))}" autocomplete="off">
                </div>
              </div>
              <section class="album-picker-results-panel">
                <div class="album-picker-results-head">
                  <div class="album-picker-results-heading">
                    <strong data-album-picker-results-title>${escapeHtml(albumsText('picker.allAlbums'))}</strong>
                    <span data-album-picker-results-meta></span>
                  </div>
                  <button class="button secondary album-picker-new-button" type="button" data-album-picker-create>${icon.plus}${escapeHtml(albumsText('browser.newAlbum'))}</button>
                </div>
                <div class="photo-people-results album-picker-results" data-album-picker-results></div>
              </section>
            </div>
            <form id="albumPickerCreateForm" class="album-picker-create" data-album-picker-create-form hidden>
              <div class="album-picker-create-copy">
                <strong>${escapeHtml(albumsText('picker.createTitle'))}</strong>
                <span>${escapeHtml(albumsText('picker.createBody'))}</span>
              </div>
              <div class="album-picker-create-fields">
                ${renderAlbumFormFields('albumPickerName', 'albumPickerDescription', { nameAttrs: 'data-album-picker-name', descriptionAttrs: 'data-album-picker-description' })}
              </div>
            </form>
          </div>
          <div class="modal-footer photo-people-footer album-picker-footer">
            <span class="photo-people-selection-count" data-album-picker-count></span>
            <div class="album-picker-footer-actions" data-album-picker-footer-actions></div>
          </div>
        </div>`);

    const modal = modalBackdrop.querySelector('.album-picker-modal');
    if (!modal) return;
    rpInitMembershipPicker(modal);

    const browsePanel = modal.querySelector('[data-album-picker-browse]');
    const createPanel = modal.querySelector('[data-album-picker-create-form]');
    const resultsHost = modal.querySelector('[data-album-picker-results]');
    const resultsTitle = modal.querySelector('[data-album-picker-results-title]');
    const resultsMeta = modal.querySelector('[data-album-picker-results-meta]');
    const countElement = modal.querySelector('[data-album-picker-count]');
    const footerActions = modal.querySelector('[data-album-picker-footer-actions]');
    const searchInput = modal.querySelector('[data-album-picker-search]');
    const nameInput = modal.querySelector('[data-album-picker-name]');
    const descriptionInput = modal.querySelector('[data-album-picker-description]');

    const refreshFooter = () =>
    {
        if (!countElement || !footerActions) return;
        if (createMode)
        {
            countElement.textContent = '';
            footerActions.innerHTML = `<button class="button secondary" type="button" data-album-picker-back>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary album-picker-save" type="submit" form="albumPickerCreateForm" data-album-picker-create-save
              ${createDraft.name.trim() ? '' : 'disabled'}>${escapeHtml(albumsText('picker.createAndSelect'))}</button>`;
            return;
        }
        countElement.textContent = rpMembershipChangeSummary(albumDecisions, 'albums');
        footerActions.innerHTML = `<button class="button secondary" type="button" data-album-picker-cancel>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button primary album-picker-save" type="button" data-album-picker-save ${albumDecisions.size ? '' : 'disabled'}>${escapeHtml(i18nT('shared:picker.saveChanges'))}</button>`;
    };

    const refreshResults = () =>
    {
        const albums = visibleAlbums();
        const total = allAlbums().length;
        const hasQuery = Boolean(query.trim());
        if (resultsTitle) resultsTitle.textContent = albumsText(hasQuery ? 'picker.searchResults' : 'picker.allAlbums');
        if (resultsMeta) resultsMeta.textContent = hasQuery
            ? albumsText('picker.matchCount', { shown: albums.length, count: total })
            : albumsText('counts.album', { count: total });
        if (resultsHost)
        {
            resultsHost.innerHTML = renderResults();
            rpRefreshMembershipRows(resultsHost);
            resultsHost.querySelectorAll('[data-album-picker-choice]').forEach(input =>
            {
                const membership = getAlbumSelectedPhotoMembership(input.value, photoIds);
                input.indeterminate = membership.existingCount > 0 && !membership.complete && !albumDecisions.has(input.value);
            });
        }
        refreshFooter();
    };

    const showBrowse = () =>
    {
        createMode = false;
        browsePanel.hidden = false;
        createPanel.hidden = true;
        refreshResults();
        requestAnimationFrame(() => modal.querySelector('.album-picker-new-button')?.focus({ preventScroll: true }));
    };

    const showCreate = () =>
    {
        createMode = true;
        browsePanel.hidden = true;
        createPanel.hidden = false;
        if (nameInput) nameInput.value = createDraft.name;
        if (descriptionInput) descriptionInput.value = createDraft.description;
        refreshFooter();
        requestAnimationFrame(() => nameInput?.focus({ preventScroll: true }));
    };

    const requestReturn = rpMembershipReturn(modal, { isCreating: () => createMode,
        isDirty: () => Boolean(createDraft.name.trim() || createDraft.description.trim()), returnToResults: () =>
        {
            createDraft.name = ''; createDraft.description = '';
            showBrowse();
        } });

    searchInput?.addEventListener('input', event =>
    {
        query = event.currentTarget.value;
        refreshResults();
    });
    nameInput?.addEventListener('input', event =>
    {
        createDraft.name = event.currentTarget.value;
        refreshFooter();
    });
    descriptionInput?.addEventListener('input', event =>
    {
        createDraft.description = event.currentTarget.value;
    });

    createPanel.addEventListener('submit', event =>
    {
        event.preventDefault();
        const name = createDraft.name.trim();
        if (!name)
        {
            nameInput?.focus();
            return;
        }
        const album = {
            id: `album-${Date.now()}`,
            projectId,
            name,
            description: createDraft.description.trim(),
            createdAt: new Date().toISOString()
        };
        sampleData.albums.push(album);
        if (typeof recordProjectActivity === 'function')
        {
            recordProjectActivity({
                projectId,
                category: 'album',
                action: 'created',
                module: 'Albums',
                targetId: album.id,
                targetType: 'album',
                label: album.name
            });
        }
        markPrototypeSessionEdited();
        selectedAlbumIds.add(album.id);
        createdAlbumId = album.id;
        albumDecisions.set(album.id, true);
        createDraft.name = '';
        createDraft.description = '';
        showBrowse();
        requestAnimationFrame(() => modal.querySelector(`[data-album-picker-row="${CSS.escape(album.id)}"]`)?.scrollIntoView({ block: 'nearest' }));
    });

    modal.addEventListener('change', event =>
    {
        const checkbox = event.target.closest('[data-album-picker-choice]');
        if (!checkbox) return;
        const albumId = checkbox.value;
        if (checkbox.checked) selectedAlbumIds.add(albumId);
        else selectedAlbumIds.delete(albumId);
        const membership = getAlbumSelectedPhotoMembership(albumId, photoIds);
        if ((checkbox.checked && membership.complete) || (!checkbox.checked && !membership.existingCount)) albumDecisions.delete(albumId);
        else albumDecisions.set(albumId, checkbox.checked);
        refreshResults();
    });

    modal.addEventListener('click', event =>
    {
        if (event.target.closest('[data-album-picker-cancel]'))
        {
            closeModal();
            return;
        }
        if (event.target.closest('[data-album-picker-create]'))
        {
            showCreate();
            return;
        }
        if (event.target.closest('[data-album-picker-back]'))
        {
            requestReturn();
            return;
        }
        if (event.target.closest('[data-album-picker-clear-search]'))
        {
            query = '';
            if (searchInput) searchInput.value = '';
            refreshResults();
            searchInput?.focus({ preventScroll: true });
            return;
        }
        if (event.target.closest('[data-album-picker-save]'))
        {
            if (!albumDecisions.size) return;
            if (!applyAlbumPickerMembership(projectId, photoIds, albumDecisions))
            {
                showToast(albumsText('toasts.recordsUnavailable'));
                return;
            }
            state.selectedPhotoIds = [];
            closeModal();
            renderAlbums();
            const added = [...albumDecisions.values()].filter(Boolean).length;
            const removed = albumDecisions.size - added;
            const message = rpLinkChangeMessage('albums', added, removed);
            if (message) showToast(message);
        }
    });

    refreshResults();
}

// The one album-membership removal path (#642, #663). Only current-project photos still
// in the album change; the photos, their other albums and their links stay. Returns the
// number of photos removed.
function removePhotosFromAlbum(projectId, photoIds, albumId)
{
    if (!projectId || !getProjectAlbums(projectId).some(album => album.id === albumId)) return 0;
    const photos = [...new Set(photoIds)].map(id => getPhoto(id, { projectId }))
        .filter(photo => photo?.projectId === projectId && (photo.albumIds || []).includes(albumId));
    if (!photos.length) return 0;
    const updatedAt = new Date().toISOString();
    for (const photo of photos)
    {
        photo.albumIds = photo.albumIds.filter(id => id !== albumId);
        photo.updatedAt = updatedAt;
        if (typeof recordProjectActivity === 'function')
            recordProjectActivity({ projectId, category: 'photo', action: 'updated', module: 'Albums',
                targetId: photo.id, targetType: 'photo', label: photo.title || photo.filename || 'Photo' });
    }
    clearAlbumCoversForPhotos(projectId, photos.map(photo => photo.id), [albumId]);
    markPrototypeSessionEdited(projectId, ['media', 'albums'], { placeReferences: false });
    return photos.length;
}

// One confirmation for removing one or many photos from an album. Cancel leaves records and
// selection unchanged; confirm re-checks eligibility before removing.
function openRemovePhotosFromAlbumConfirm(photoIds, albumId)
{
    const projectId = currentProjectId();
    const album = getProjectAlbums(projectId).find(item => item.id === albumId);
    const eligible = () => [...new Set(photoIds)].filter(id => (getPhoto(id, { projectId })?.albumIds || []).includes(albumId));
    const count = eligible().length;
    if (!album || !count) return;
    const name = albumDisplayField(album, 'name');
    const leavesCurrentView = state.albumsView === 'album' && state.activeAlbumId === album.id;
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="removePhotoAlbumTitle">
          <div class="modal-header">
            <div><h2 id="removePhotoAlbumTitle">${escapeHtml(albumsText('removeFromAlbum.title'))}</h2><p data-user-content>${escapeHtml(name)}</p></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
          </div>
          <div class="modal-body">
            <p>${escapeHtml(albumsText('removeFromAlbum.question', { name, count }))}</p>
            <p>${escapeHtml(albumsText('removeFromAlbum.remains', { count }))}</p>
            ${leavesCurrentView ? `<p>${escapeHtml(albumsText('removeFromAlbum.leavesView', { count }))}</p>` : ''}
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button danger" type="button" data-confirm-photo-album-remove>${escapeHtml(albumsText('selection.removeFromAlbum'))}</button>
          </div>
        </div>`);
    modalBackdrop.querySelector('[data-confirm-photo-album-remove]')?.addEventListener('click', () =>
    {
        closeModal();
        const ids = eligible();
        const removed = removePhotosFromAlbum(projectId, ids, album.id);
        if (!removed) return;
        state.selectedPhotoIds = (state.selectedPhotoIds || []).filter(id => !ids.includes(id));
        ensureSelectedAlbumPhoto();
        renderAlbums();
        showToast(removed === 1 ? albumsText('toasts.removedFromAlbum', { name })
            : albumsText('toasts.removedFromThisAlbum', { count: removed }));
    });
}

function removeSelectedFromCurrentAlbum()
{
    openRemovePhotosFromAlbumConfirm(state.selectedPhotoIds || [], state.activeAlbumId);
}


