function albumsDetailSectionIsOpen(id)
{
    return state.albumsDetailSections?.[id] !== false;
}

function renderAlbumsDetailSection(
    id,
    title,
    content,
    actionHtml = '',
    meta = ''
)
{
    return renderInspectorSection(
        id,
        title,
        meta,
        content,
        actionHtml,
        {
            inlineAction:
            Boolean(actionHtml),

            alwaysShowAction:
            true,

            open:
            albumsDetailSectionIsOpen(
                id
            ),

            toggleAttribute:
            'data-albums-section-toggle',

            sectionId:
            `albums-detail-section-${id}`
        }
    );
}

function albumPhotoEditDraftFromPhoto(photo)
{
    return {
        photoId: photo.id,

        date: {
            ...photoDateModel(photo)
        },

        placeId:
          photo.placeId
          || '',

        placeText:
          photo.placeText
          || '',

        caption:
          photo.caption
          || ''
    };
}

function normalizedAlbumPhotoEditDraft(draft)
{
    return {
        date:
          mediaDateFromGenealogyModel(
              draft?.date || {}
          ),

        placeId:
          String(draft?.placeId || ''),

        placeText:
          String(draft?.placeText || '')
              .trim(),

        caption:
          String(draft?.caption || '')
              .trim()
    };
}

// Displayed sample values are compared with the record so an unchanged field keeps its
// canonical text; only a real edit is committed (and later marked authored).
function albumsPhotoCaptionSession(photo)
{
    return createLocalizedFieldSession('photo', photo, 'caption', { projectId: photo.projectId, multiline: true });
}

function albumsDraftPlaceDisplay(photo, draft)
{
    if ((draft.placeId || '') === (photo.placeId || '') && (draft.placeText || '') === (photo.placeText || ''))
        return photoDisplayPlace(photo);
    const place = draft.placeId ? getPlace(draft.placeId) : null;
    return place ? placeLocalizedDisplayText(place) : draft.placeText || '';
}

function collectAlbumsPhotoEditDraft()
{
    if (!state.albumsDetailEditing) return null;
    const photo = getPhoto(state.selectedPhotoId, { projectId: currentProjectId() });
    if (!photo) return null;
    const date = collectGenealogyDateField('albumPhotoDate');
    if (!date) return null;

    const place = readPlaceInputValue('#albumPhotoPlace', main) || { text: '', selectedPlaceId: '' };
    const placeUnchanged = (place.selectedPlaceId || '') === (photo.placeId || '')
        && cleanEditFieldValue(place.text) === cleanEditFieldValue(photoDisplayPlace(photo));
    const selectedPlace = place.selectedPlaceId ? getPlace(place.selectedPlaceId) : null;
    const caption = resolveLocalizedFieldSession(main.querySelector('#albumPhotoCaption')?.value,
        albumsPhotoCaptionSession(photo), { clean: value => String(value ?? '').trim() });

    return {
        photoId: state.selectedPhotoId,
        date,
        placeId: placeUnchanged ? photo.placeId || '' : place.selectedPlaceId || '',
        placeText: placeUnchanged
            ? photo.placeText || ''
            : selectedPlace && placeTextMatches(selectedPlace, place.text)
                ? state.albumsDetailEditOriginal?.placeText || ''
                : place.text || '',
        placeChanged: !placeUnchanged,
        caption: caption.value,
        captionChanged: caption.changed
    };
}

function syncAlbumsPhotoEditDraftFromPane()
{
    const draft =
        collectAlbumsPhotoEditDraft();

    if (draft)
    {
        state.albumsDetailDraft = draft;
    }
}

function albumsPhotoEditIsDirty()
{
    if (
        !state.albumsDetailEditing
        || !state.albumsDetailEditOriginal
    )
    {
        return false;
    }

    const current =
        collectAlbumsPhotoEditDraft()
        || state.albumsDetailDraft;

    if (!current)
    {
        return true;
    }

    return JSON.stringify(
        normalizedAlbumPhotoEditDraft(current)
    ) !== JSON.stringify(
        normalizedAlbumPhotoEditDraft(
            state.albumsDetailEditOriginal
        )
    );
}

function resetAlbumsPhotoEditState()
{
    state.albumsDetailEditing = false;
    state.albumsDetailEditOriginal = null;
    state.albumsDetailDraft = null;
}

function beginAlbumsPhotoEdit()
{
    const photo = getPhoto(
        state.selectedPhotoId,
        {
            projectId: currentProjectId()
        }
    );

    if (!photo)
    {
        return;
    }

    const draft =
        albumPhotoEditDraftFromPhoto(photo);

    state.albumsDetailEditing = true;
    state.albumsDetailEditOriginal = {
        ...draft,
        date: { ...draft.date }
    };
    state.albumsDetailDraft = {
        ...draft,
        date: { ...draft.date }
    };

    state.albumsDetailSections.details =
        true;

    renderAlbumsPreserveViewport({ reuseGrid: true });
    requestAnimationFrame(() => main.querySelector('#albumPhotoDateInput')?.focus({ preventScroll: true }));
}

function cancelAlbumsPhotoEdit()
{
    runAfterAlbumsPhotoEditGuard(() =>
    {
        resetAlbumsPhotoEditState();
        renderAlbumsPreserveViewport({ reuseGrid: true });
        requestAnimationFrame(() => main.querySelector('#albumsEditPhoto')?.focus({ preventScroll: true }));
    });
}

function saveAlbumsPhotoEdit()
{
    return albumsAction('mutation', saveAlbumsPhotoEditBody);
}

function saveAlbumsPhotoEditBody()
{
    const photo = getPhoto(state.selectedPhotoId, { projectId: currentProjectId() });
    if (!photo)
    {
        resetAlbumsPhotoEditState();
        renderAlbums();
        return;
    }

    const draft = collectAlbumsPhotoEditDraft();
    if (!draft)
    {
        showToast(albumsText('detail.checkDate'), { translated: true });
        return;
    }

    const beforeSnapshot = JSON.stringify([photo.date, photo.placeId || null, photo.placeText || '', photo.caption || '']);
    photo.date = mediaDateFromGenealogyModel(draft.date);
    if (draft.placeChanged)
    {
        const placeInput = readPlaceInputValue('#albumPhotoPlace', main);
        const place = resolvePlaceInputValue(
            placeInput.text,
            placeInput.selectedPlaceId,
            placeInput.address,
            { projectId: placeInput.projectId, coordinates: placeInput.coordinates }
        );
        photo.placeId = place.placeId || null;
        photo.placeText = place.placeText || '';
        markBuiltInSampleFieldAuthored(photo, 'placeText');
    }
    if (draft.captionChanged)
    {
        photo.caption = draft.caption || '';
        markBuiltInSampleFieldAuthored(photo, 'caption');
    }

    photo.updatedAt = new Date().toISOString();
    const afterSnapshot = JSON.stringify([photo.date, photo.placeId || null, photo.placeText || '', photo.caption || '']);
    if (beforeSnapshot !== afterSnapshot && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: photo.projectId,
            category: 'photo',
            action: 'updated',
            module: 'Albums',
            targetId: photo.id,
            targetType: 'photo',
            label: photo.title || photo.filename || 'Photo'
        });
    }
    markPrototypeSessionEdited();

    resetAlbumsPhotoEditState();
    renderAlbumsPreserveViewport({ reuseGrid: true, refreshPhotoId: photo.id });
    requestAnimationFrame(() => main.querySelector('#albumsEditPhoto')?.focus({ preventScroll: true }));
    showToast(albumsText('detail.photoUpdated'), { translated: true });
}

function albumsDiscardModal(id, titleKey, bodyKey, confirmAttr)
{
    openModal(`<div class="modal" data-i18n-migrated role="dialog" aria-modal="true" aria-labelledby="${id}">
        <div class="modal-header"><div><h2 id="${id}">${escapeHtml(albumsText(titleKey))}</h2><p>${escapeHtml(albumsText(bodyKey))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(albumsText('dialogs.close'))}">${icon.close}</button></div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(albumsText('detail.continueEditing'))}</button>
          <button class="button danger" type="button" ${confirmAttr}>${escapeHtml(albumsText('detail.discardChanges'))}</button></div>
      </div>`);
}

function runAfterAlbumsPhotoEditGuard(action)
{
    if (state.albumsNameEditingId)
    {
        const photo = getPhoto(state.albumsNameEditingId, { projectId: currentProjectId() });
        const input = main.querySelector('#albumsPhotoNameInput');
        if (photo && input && resolveLocalizedFieldSession(input.value, albumsPhotoTitleSession(photo), { clean: value => value.trim() }).changed)
        {
            albumsDiscardModal('discardPhotoNameTitle', 'detail.discardNameTitle', 'detail.discardNameBody', 'data-discard-photo-name');
            modalBackdrop.querySelector('[data-discard-photo-name]')?.addEventListener('click', () =>
            {
                closeModal();
                state.albumsNameEditingId = '';
                action();
            });
            return;
        }
        state.albumsNameEditingId = '';
        action();
        return;
    }
    if (!state.albumsDetailEditing)
    {
        action();
        return;
    }
    if (!albumsPhotoEditIsDirty())
    {
        resetAlbumsPhotoEditState();
        action();
        return;
    }

    albumsDiscardModal('discardPhotoEditTitle', 'detail.discardEditTitle', 'detail.discardEditBody', 'data-discard-photo-edit');
    modalBackdrop.querySelector('[data-discard-photo-edit]')?.addEventListener('click', () =>
    {
        closeModal();
        resetAlbumsPhotoEditState();
        action();
    });
}

// The rename field shows the displayed title (or file name when untitled).
function albumsPhotoTitleSession(photo)
{
    const session = createLocalizedFieldSession('photo', photo, 'title', { projectId: photo.projectId });
    if (session.originalValue) return session;
    return { ...session, originalValue: photo.filename || '', displayedValue: photo.filename || '', isLocalizedSample: false };
}

function beginAlbumsPhotoRename()
{
    const photo = getPhoto(state.selectedPhotoId, { projectId: currentProjectId() });
    if (!photo) return;
    state.albumsNameEditingId = photo.id;
    renderAlbums();
    requestAnimationFrame(() => main.querySelector('#albumsPhotoNameInput')?.focus({ preventScroll: true }));
}

function saveAlbumsPhotoRename()
{
    const photo = getPhoto(state.albumsNameEditingId, { projectId: currentProjectId() });
    const input = main.querySelector('#albumsPhotoNameInput');
    const resolved = photo ? resolveLocalizedFieldSession(input?.value, albumsPhotoTitleSession(photo), { clean: value => value.trim() }) : null;
    if (!photo || !resolved.value)
    {
        input?.focus();
        showToast(albumsText('detail.enterName'), { translated: true });
        return;
    }
    const previousTitle = photo.title || '';
    photo.title = resolved.value;
    if (resolved.changed) markBuiltInSampleFieldAuthored(photo, 'title');
    photo.updatedAt = new Date().toISOString();
    if (previousTitle !== photo.title && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: photo.projectId,
            category: 'photo',
            action: 'updated',
            module: 'Albums',
            targetId: photo.id,
            targetType: 'photo',
            label: photo.title || photo.filename || 'Photo'
        });
    }
    markPrototypeSessionEdited();
    state.albumsNameEditingId = '';
    renderAlbums();
    requestAnimationFrame(() => main.querySelector('#albumsRenamePhoto')?.focus({ preventScroll: true }));
    showToast(albumsText('detail.photoUpdated'), { translated: true });
}

function knownPersonDateLabel(value)
{
    const label =
        cleanGenealogyDateText(
            formatGenealogyDateLabel(value)
        );

    if (
        !label
        || /^unknown/i.test(label)
    )
    {
        return '';
    }

    return label;
}

function albumPhotoPersonDates(person)
{
    const birth = knownPersonDateLabel(person?.birth);
    const death = knownPersonDateLabel(person?.death);
    const status = normalizeLivingStatus(person?.livingStatus);
    if (birth && death) return `${birth} – ${death}`;
    if (birth && status === 'Living') return albumsText('people.bornLiving', { birth });
    if (birth) return albumsText('people.born', { date: birth });
    if (death) return albumsText('people.died', { date: death });
    return albumsText('people.datesUnknown');
}

function formatMediaFileType(photo)
{
    const subtype = String(photo?.mimeType || '').split('/').pop().toLowerCase();
    const labels = { jpeg: 'JPEG', jpg: 'JPEG', png: 'PNG', gif: 'GIF', webp: 'WebP', tiff: 'TIFF', heic: 'HEIC' };
    return labels[subtype] || subtype.toUpperCase() || albumsText('metadata.unknown');
}

function renderAlbumsPhotoToolbar(photo, editing)
{
    const collapseButton = `<button class="people-collapse-button people-sidebar-toggle-icon albums-detail-collapse" type="button"
          data-albums-detail-toggle aria-label="${escapeHtml(albumsText('detail.collapse'))}">${icon.doublechevronSidebar}</button>`;
    if (editing) return `<div class="albums-detail-toolbar">${collapseButton}</div>`;
    const favouriteLabel = albumsFavouriteLabel(photo);
    return `<div class="albums-detail-toolbar">
          ${collapseButton}
          <span class="albums-detail-toolbar-spacer"></span>
          <button class="albums-detail-action ${photo.favorite ? 'active' : ''}" type="button" data-photo-fav="${escapeHtml(photo.id)}"
            aria-label="${escapeHtml(favouriteLabel)}" aria-pressed="${photo.favorite}" title="${escapeHtml(favouriteLabel)}">${icon.star}</button>
          <button class="albums-detail-action" type="button" id="albumsInspectorMore"
            aria-label="${escapeHtml(albumsText('detail.moreActions'))}" aria-haspopup="menu">${icon.more}</button>
        </div>`;
}

function renderAlbumsPhotoHero(photo, editing)
{
    const summaryHtml = `<p class="albums-detail-summary">${escapeHtml(`${photo.width || 0} × ${photo.height || 0} · ${formatMediaBytes(photo.sizeBytes)}`)}</p>`;
    const title = photoDisplayTitle(photo) || albumsText('photo.untitled');
    return `<div class="albums-detail-hero">
          <button class="albums-detail-preview-button" type="button" data-photo-open="${escapeHtml(photo.id)}"
            aria-label="${escapeHtml(albumsText('detail.openFullPreview', { name: title }))}">
            ${renderAlbumsPreviewHost(photo, { className: 'albums-detail-preview', layout: 'detail', label: title })}
            <span class="albums-face-highlight" data-albums-face-highlight hidden aria-hidden="true"></span>
          </button>
          <button class="button secondary albums-detail-open" type="button" data-photo-open="${escapeHtml(photo.id)}">${escapeHtml(albumsText('detail.openPreview'))}</button>
          <div class="albums-detail-identity">
            ${state.albumsNameEditingId === photo.id ? `
              <div class="inspector-name-editor">
                <input id="albumsPhotoNameInput" maxlength="180" aria-label="${escapeHtml(albumsText('detail.photoName'))}" value="${escapeHtml(albumsPhotoTitleSession(photo).displayedValue)}">
                <div class="inspector-name-editor-footer">${summaryHtml}<div class="inspector-name-editor-actions">
                  <button class="inspector-name-edit-button inspector-name-save" type="button" id="albumsSavePhotoName">${icon.check}<span>${escapeHtml(albumsText('detail.save'))}</span></button>
                  <button class="inspector-name-edit-button inspector-name-cancel" type="button" id="albumsCancelPhotoName">${icon.close}<span>${escapeHtml(albumsText('detail.cancel'))}</span></button>
                </div></div>
              </div>` : `
              <div class="inspector-name-heading"><h2 title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</h2><button class="inspector-name-command" type="button" id="albumsRenamePhoto" aria-label="${escapeHtml(albumsText('detail.rename'))}" title="${escapeHtml(albumsText('detail.rename'))}">${icon.edit}</button></div>${summaryHtml}`}
          </div>
        </div>`;
}

function renderAlbumsPhotoDetails(photo, editing)
{
    if (editing)
    {
        const draft = state.albumsDetailDraft || albumPhotoEditDraftFromPhoto(photo);
        const captionSession = albumsPhotoCaptionSession(photo);
        const caption = draft.caption === captionSession.originalValue ? captionSession.displayedValue : draft.caption || '';
        return `<div class="albums-form-grid">
            ${renderGenealogyDateField('albumPhotoDate', albumsText('detail.date'), draft.date, {
                inputId: 'albumPhotoDateInput',
                typeId: 'albumPhotoDateType',
                defaultDateType: 'Exact date',
                className: 'genealogy-date-inline-range'
            })}
            ${renderPlaceCombobox({
                id: 'albumPhotoPlace',
                label: albumsText('detail.place'),
                value: albumsDraftPlaceDisplay(photo, draft),
                selectedPlaceId: draft.placeId || '',
                showAddress: false,
                className: 'full'
            })}
            <div class="albums-field">
              <label for="albumPhotoCaption">${escapeHtml(albumsText('detail.details'))}</label>
              <textarea id="albumPhotoCaption" maxlength="500" placeholder="${escapeHtml(albumsText('detail.addDetails'))}">${escapeHtml(caption)}</textarea>
            </div>
            <div class="details-edit-actions">
              <button class="button secondary" type="button" id="albumsCancelPhotoEdit">${escapeHtml(albumsText('detail.cancel'))}</button>
              <button class="button primary" type="button" id="albumsSavePhotoEdit">${escapeHtml(albumsText('detail.saveChanges'))}</button>
            </div>
          </div>`;
    }

    const caption = String(photoDisplayField(photo, 'caption') || '').trim();
    const row = (label, value, className = '', authored = false) => `<div class="albums-detail-read-row">
            <dt>${escapeHtml(label)}</dt>
            <dd${className ? ` class="${className}"` : ''}${authored ? ' data-user-content' : ''}>${escapeHtml(value)}</dd>
          </div>`;
    return `<dl class="albums-detail-read-list">
          ${row(albumsText('detail.date'), formatPhotoDate(photo))}
          ${row(albumsText('detail.place'), photoDisplayPlace(photo) || albumsText('detail.unknownPlace'), '', true)}
          ${row(albumsText('detail.details'), caption || albumsText('detail.notRecorded'), 'albums-detail-read-caption', Boolean(caption))}
        </dl>`;
}

function renderAlbumsPhotoPeople(photo, readOnly)
{
    const people = getPhotoPeople(photo);
    if (!people.length) return renderInspectorSectionEmpty(albumsText('detail.noPeople'));
    return `<div class="relationship-list">
          ${people.map(person =>
          {
              const name = peopleDisplayPersonName(person) || albumsText('people.unnamed');
              const mainContent = `${renderPersonAvatar(person, 'small-avatar', { element: 'span' })}
                <span class="relation-row-copy"><strong data-user-content>${escapeHtml(name)}</strong><span>${escapeHtml(albumPhotoPersonDates(person))}</span></span>`;
              return `<div class="relation-row" data-albums-person-region="${escapeHtml(person.id)}">
                ${readOnly
                    ? `<div class="relation-row-main">${mainContent}</div>`
                    : `<button class="relation-row-main" type="button" data-photo-person-open="${escapeHtml(person.id)}"
                        aria-label="${escapeHtml(albumsText('people.openProfile', { name }))}">${mainContent}</button>`}
                ${readOnly ? '' : `<div class="relation-actions"><button class="relation-action-button" type="button" data-albums-photo-person-menu="${escapeHtml(person.id)}"
                    aria-label="${escapeHtml(albumsText('card.actionsNamed', { name }))}" aria-haspopup="menu">${icon.more}</button></div>`}
              </div>`;
          }).join('')}
        </div>`;
}

function renderAlbumsPhotoAlbums(photo, readOnly)
{
    const projectAlbums = getProjectAlbums(photo.projectId);
    const albums = (photo.albumIds || []).map(id => projectAlbums.find(album => album.id === id))
        .filter(album => album?.name);
    if (!albums.length) return renderInspectorSectionEmpty(albumsText('detail.noAlbums'));
    return `<div class="albums-inspector-list">
          ${albums.map(album =>
          {
              const name = albumDisplayField(album, 'name');
              const label = `${icon.folder}<span class="albums-inspector-row-name" data-user-content>${escapeHtml(name)}</span>`;
              return `<div class="albums-inspector-row">
                ${readOnly
                    ? `<div class="albums-inspector-row-main">${label}</div>`
                    : `<button class="albums-inspector-row-main" type="button" data-photo-album-open="${escapeHtml(album.id)}"
                        aria-label="${escapeHtml(albumsText('browser.openAlbum', { name }))}">${label}</button>
                      <button class="albums-inspector-remove" type="button" data-photo-remove-album="${escapeHtml(album.id)}"
                        aria-label="${escapeHtml(albumsText('detail.removeFromNamedAlbum', { name }))}" title="${escapeHtml(albumsText('selection.removeFromAlbum'))}">${icon.close}</button>`}
              </div>`;
          }).join('')}
        </div>`;
}

function renderConnectedNotesFooter({ contextType, contextId, count })
{
    if (!contextId || !count) return '';
    return `<div class="panel-section-footer" data-i18n-migrated>
          <button class="panel-section-view-all" type="button" data-connected-notes-view-all
            data-notes-context-type="${escapeHtml(contextType)}" data-notes-context-id="${escapeHtml(contextId)}">
            <span>${escapeHtml(notesText('connected.viewAll', { count }))}</span>
            <span class="panel-section-view-all-icon" aria-hidden="true">${icon.chevron}</span>
          </button>
        </div>`;
}

function bindConnectedNotesFooters(root)
{
    root?.querySelectorAll('[data-connected-notes-view-all]')
        .forEach(button =>
        {
            button.onclick = event =>
            {
                event.preventDefault();
                event.stopPropagation();

                openNotesForContext(
                    button.dataset.notesContextType,
                    button.dataset.notesContextId
                );
            };
        });
}

function renderAlbumsPhotoNotes(photo, notes = getNotesForPhoto(photo.id, { projectId: photo.projectId, includeArchived: false }))
{
    if (!notes.length) return renderInspectorSectionEmpty(albumsText('detail.noNotes'));
    const items = renderConnectedNoteList({
        notes,
        contextType: 'photo',
        contextId: photo.id,
        limit: RIGHT_SIDEBAR_LIMITS.notes,
        emptyText: albumsText('detail.noNotes'),
        allowUnlink: true
    });
    return `${items}${renderConnectedNotesFooter({ contextType: 'photo', contextId: photo.id, count: notes.length })}`;
}

function openAlbumsPhotoNotesModal(
    photoId =
        state.selectedPhotoId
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

    /*
        Albums currently exposes only active Notes
        for normal linking. Archived Note links are
        preserved because this modal is additive and
        never removes existing relationships.
      */
    const existingNoteIds =
        getNotesForPhoto(
            photo.id,
            {
                projectId:
              photo.projectId,

                includeArchived:
              false
            }
        ).map(note =>
            note.id
        );

    const photoLabel = photoDisplayTitle(photo)
        || i18nT('shared:mediaPicker.untitledPhoto');

    openNoteLinkPickerModal({
        projectId:
          photo.projectId,

        title:
          'Add note',

        subtitle: i18nT('shared:recordPicker.linkNotesToNamed', { name: photoLabel }),

        existingNoteIds,

        /*
          Preserve the current Albums rule:
          archived Notes are not offered for
          new photo links.
        */
        includeArchived:
          false,

        existingStatus:
          'Already linked',

        existingMetaLabel:
          'already linked',

        createLabel:
          'Create linked note',

        /*
          Retains the existing Albums capability
          to create a new Note already connected
          to the selected photo.
        */
        onCreate:
          () =>
              openNewNoteForContext(
                  'photo',
                  photo.id
              ),

        onSave:
          selectedNoteIds =>
          {
              const currentPhoto =
                  getPhoto(
                      photo.id,
                      {
                          projectId:
                    photo.projectId
                      }
                  );

              if (!currentPhoto)
              {
                  return false;
              }

              selectedNoteIds.forEach(
                  noteId =>
                  {
                      const note =
                          getNote(
                              noteId,
                              {
                                  projectId:
                        photo.projectId,

                                  includeArchived:
                        false
                              }
                          );

                      if (!note)
                      {
                          return;
                      }

                      setNotePhotoLinks(
                          note.id,
                          [
                              ...new Set([
                                  ...(
                                      note.linkedPhotoIds
                        || []
                                  ),

                                  photo.id
                              ])
                          ],
                          {
                              projectId:
                      photo.projectId
                          }
                      );
                  }
              );

              return true;
          },

        afterSave:
          renderAlbumsPreserveViewport,
    });
}

function renderAlbumsPhotoSources(photo)
{
    return renderConnectedSourceList({
        targetType: 'photo',
        targetId: photo.id,
        projectId: photo.projectId,
        limit: RIGHT_SIDEBAR_LIMITS.sources,
        emptyText: albumsText('detail.noSources')
    });
}

function renderAlbumsPhotoMetadata(photo)
{
    const rows = [
        ['metadata.fileName', photo.filename || albumsText('metadata.unknown')],
        ['metadata.fileFormat', formatMediaFileType(photo)],
        ['metadata.dimensions', `${photo.width || 0} × ${photo.height || 0}`],
        ['metadata.fileSize', formatMediaBytes(photo.sizeBytes)],
        ['metadata.added', formatMediaTimestamp(photo.createdAt)],
        ['metadata.modified', formatMediaTimestamp(photo.updatedAt)]
    ];
    return `<div class="albums-metadata-list">
          ${rows.map(([key, value]) => `<div class="albums-metadata-row"><span>${escapeHtml(albumsText(key))}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}
        </div>`;
}

function renderAlbumsDetailCollapsed()
{
    return `<aside class="albums-detail collapsed" data-i18n-migrated aria-label="${escapeHtml(albumsText('detail.collapsedLabel'))}">
          <button class="people-collapse-button person-sidebar-restore-button albums-detail-restore sidebar-toggle-icon sidebar-toggle-icon-restore"
            type="button" data-albums-detail-toggle aria-label="${escapeHtml(albumsText('detail.show'))}">${icon.doublechevronSidebar}</button>
        </aside>`;
}

function renderAlbumsDetailPane()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Albums')) return renderAlbumsDetailPaneWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Albums');
    if (!trace) return appPerf.run('Albums', 'selection', () =>
        appPerf.measure(appPerf.currentDetailed('Albums'), 'evidence', () => renderAlbumsDetailPaneWithDiagnosticsBody()));
    const result = appPerf.measure(trace, 'evidence', () => renderAlbumsDetailPaneWithDiagnosticsBody());
    return result;
}

function renderAlbumsDetailPaneWithDiagnosticsBody()
{
    const photo = getPhoto(state.selectedPhotoId, { projectId: currentProjectId() });
    if (!photo) return '';
    if (state.albumsDetailEditing && state.albumsDetailDraft?.photoId !== photo.id) resetAlbumsPhotoEditState();

    const editing = state.albumsDetailEditing && state.albumsDetailDraft?.photoId === photo.id;
    const photoNotes = getNotesForPhoto(photo.id, { projectId: photo.projectId, includeArchived: false });
    const photoSources = sourcesForTarget('photo', photo.id, photo.projectId);
    const peopleCount = getPhotoPeople(photo).length;
    const albumCount = (photo.albumIds || []).filter(id => getAlbumName(id)).length;
    const action = (id, iconHtml, key) => editing ? ''
        : `<button class="panel-action" type="button" id="${id}">${renderPanelButtonLabel(iconHtml, albumsText(key))}</button>`;

    return `<aside class="albums-detail ${editing ? 'is-editing' : ''}" data-i18n-migrated aria-label="${escapeHtml(albumsText('detail.label'))}"
          ${editing ? 'data-albums-photo-edit-root' : ''}>
          ${renderAlbumsPhotoToolbar(photo, editing)}
          ${renderAlbumsPhotoHero(photo, editing)}
          ${renderAlbumsDetailSection('details', albumsText('detail.details'), renderAlbumsPhotoDetails(photo, editing),
                editing ? '' : `<button class="panel-action" type="button" id="albumsEditPhoto">${renderPanelButtonLabel(icon.edit, albumsText('detail.edit'))}</button>`)}
          ${renderAlbumsDetailSection('albums', albumsText('nav.albums'), renderAlbumsPhotoAlbums(photo, editing),
                action('albumsLinkAlbum', icon.plus, 'selection.addToAlbum'), albumsText('counts.album', { count: albumCount }))}
          ${renderAlbumsDetailSection('people', albumsText('list.people'), renderAlbumsPhotoPeople(photo, editing),
                action('albumsTagPeople', icon.plus, 'detail.tagPerson'), albumsText('counts.person', { count: peopleCount }))}
          ${renderAlbumsDetailSection('notes', albumsText('detail.notes'), renderAlbumsPhotoNotes(photo, photoNotes),
                action('albumsManagePhotoNotes', icon.plus, 'detail.addNote'), albumsText('counts.note', { count: photoNotes.length }))}
          ${renderAlbumsDetailSection('sources', albumsText('detail.sources'), renderAlbumsPhotoSources(photo),
                action('albumsManagePhotoSources', icon.plus, 'detail.addSource'), albumsText('counts.source', { count: photoSources.length }))}
          ${renderAlbumsDetailSection('metadata', albumsText('metadata.title'), renderAlbumsPhotoMetadata(photo))}
          <div class="albums-face-floating-preview" data-albums-face-floating hidden aria-hidden="true">
            ${renderAlbumsPreviewHost(photo, { className: 'albums-detail-preview', layout: 'detail' })}
            <span class="albums-face-highlight" data-albums-face-highlight></span>
          </div>
        </aside>`;
}

