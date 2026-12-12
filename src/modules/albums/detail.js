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

// Displayed sample values are compared with the record so an unchanged field keeps its
// canonical text; only a real edit is committed (and later marked authored).
function albumsPhotoCaptionSession(photo)
{
    return createLocalizedFieldSession('photo', photo, 'caption', { projectId: photo.projectId, multiline: true });
}

// The title field shows the displayed title (or file name when untitled).
function albumsPhotoTitleSession(photo)
{
    const session = createLocalizedFieldSession('photo', photo, 'title', { projectId: photo.projectId });
    if (session.originalValue) return session;
    return { ...session, originalValue: photo.filename || '', displayedValue: photo.filename || '', isLocalizedSample: false };
}

// Title, date, place and details are edited together in one Edit photo dialog (#658), so the
// inspector underneath stays read-only and keeps its layout. Rename focuses the title and Edit
// the date. Nothing is saved unless the title and date are valid.
function openAlbumsPhotoEditModal({ focus = 'title', returnFocus = null } = {})
{
    const photo = getPhoto(state.selectedPhotoId, { projectId: currentProjectId() });
    if (!photo) return;
    const titleSession = albumsPhotoTitleSession(photo);
    const captionSession = albumsPhotoCaptionSession(photo);
    const displayedPlace = photoDisplayPlace(photo);
    openModal(`<div class="modal albums-photo-edit-modal" role="dialog" aria-modal="true" aria-labelledby="albumsPhotoEditTitle">
        <div class="modal-header">
          <div><h2 id="albumsPhotoEditTitle">${escapeHtml(albumsText('detail.editPhoto'))}</h2><p data-user-content>${escapeHtml(photoDisplayTitle(photo) || albumsText('photo.untitled'))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="albumsPhotoEditForm" novalidate>
          <div class="modal-body form-grid">
            <div class="field">
              <label for="albumsPhotoNameInput">${escapeHtml(albumsText('detail.photoName'))}</label>
              <input id="albumsPhotoNameInput" maxlength="180" autocomplete="off" required value="${escapeHtml(titleSession.displayedValue)}">
            </div>
            ${renderGenealogyDateField('albumPhotoDate', albumsText('detail.date'), photoDateModel(photo), {
                inputId: 'albumPhotoDateInput',
                typeId: 'albumPhotoDateType',
                defaultDateType: 'Exact date',
                className: 'genealogy-date-inline-range'
            })}
            ${renderPlaceCombobox({
                id: 'albumPhotoPlace',
                label: albumsText('detail.place'),
                value: displayedPlace,
                selectedPlaceId: photo.placeId || '',
                showAddress: false,
                className: 'full'
            })}
            <div class="field">
              <label for="albumPhotoCaption">${escapeHtml(albumsText('detail.details'))}</label>
              <textarea id="albumPhotoCaption" maxlength="500" placeholder="${escapeHtml(albumsText('detail.addDetails'))}">${escapeHtml(captionSession.displayedValue)}</textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(albumsText('detail.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(albumsText('detail.saveChanges'))}</button>
          </div>
        </form>
      </div>`);
    const modal = modalBackdrop.querySelector('.albums-photo-edit-modal');
    const form = modal.querySelector('#albumsPhotoEditForm');
    bindGenealogyDateFields(modal);
    bindPlaceComboboxes(modal);

    // Compare the date with the form's own first reading, so key order or derived fields never
    // make an untouched date look changed.
    const dateKey = date => date && JSON.stringify(mediaDateFromGenealogyModel(date));
    const originalDate = dateKey(collectGenealogyDateField('albumPhotoDate'));
    const readForm = () =>
    {
        const date = collectGenealogyDateField('albumPhotoDate');
        const place = readPlaceInputValue('#albumPhotoPlace', modal) || { text: '', selectedPlaceId: '' };
        const placeChanged = (place.selectedPlaceId || '') !== (photo.placeId || '')
            || cleanEditFieldValue(place.text) !== cleanEditFieldValue(displayedPlace);
        const clean = value => String(value ?? '').trim();
        return {
            date,
            dateValue: date ? mediaDateFromGenealogyModel(date) : null,
            dateChanged: !date || dateKey(date) !== originalDate,
            place,
            placeChanged,
            title: resolveLocalizedFieldSession(modal.querySelector('#albumsPhotoNameInput').value, titleSession, { clean }),
            caption: resolveLocalizedFieldSession(modal.querySelector('#albumPhotoCaption').value, captionSession, { clean })
        };
    };
    const isDirty = () =>
    {
        const draft = readForm();
        return draft.dateChanged || draft.placeChanged || draft.title.changed || draft.caption.changed;
    };
    modalBackdrop.beforeClose = () =>
    {
        if (!modal.isConnected || !isDirty()) return true;
        openManageRelationshipsDiscardConfirm(() => closeModal({ force: true }), { message: albumsText('detail.discardEditBody') });
        return false;
    };
    // The inspector may re-render on save, so return focus by id rather than by element.
    const returnId = returnFocus?.id;
    modalBackdrop.afterClose = () => returnId && document.getElementById(returnId)?.focus({ preventScroll: true });

    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        albumsAction('mutation', () => saveAlbumsPhotoEdit(photo, readForm(), modal));
    });
    requestAnimationFrame(() =>
    {
        const field = modal.querySelector(focus === 'date' ? '#albumPhotoDateInput' : '#albumsPhotoNameInput');
        field?.focus({ preventScroll: true });
        if (focus === 'title') field?.select();
    });
}

function saveAlbumsPhotoEdit(photo, draft, modal)
{
    if (!draft.title.value)
    {
        modal.querySelector('#albumsPhotoNameInput')?.focus();
        showToast(albumsText('detail.enterName'));
        return;
    }
    if (!draft.date)
    {
        modal.querySelector('#albumPhotoDateInput')?.focus();
        showToast(albumsText('detail.checkDate'));
        return;
    }
    if (!getPhoto(photo.id, { projectId: photo.projectId }))
    {
        closeModal({ force: true });
        renderAlbums();
        return;
    }

    const snapshot = () => JSON.stringify([photo.title || '', photo.date, photo.placeId || null, photo.placeText || '', photo.caption || '']);
    const before = snapshot();
    if (draft.title.changed)
    {
        photo.title = draft.title.value;
        markBuiltInSampleFieldAuthored(photo, 'title');
    }
    if (draft.dateChanged) photo.date = draft.dateValue;
    if (draft.placeChanged)
    {
        const place = resolvePlaceInputValue(draft.place.text, draft.place.selectedPlaceId, draft.place.address,
            { projectId: draft.place.projectId, coordinates: draft.place.coordinates });
        photo.placeId = place.placeId || null;
        photo.placeText = place.placeText || '';
        markBuiltInSampleFieldAuthored(photo, 'placeText');
    }
    if (draft.caption.changed)
    {
        photo.caption = draft.caption.value || '';
        markBuiltInSampleFieldAuthored(photo, 'caption');
    }

    closeModal({ force: true });
    if (snapshot() === before) return;
    photo.updatedAt = new Date().toISOString();
    if (typeof recordProjectActivity === 'function')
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
    renderAlbumsPreserveViewport({ reuseGrid: true, refreshPhotoId: photo.id });
    showToast(albumsText('detail.photoUpdated'));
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

function renderAlbumsPhotoToolbar(photo)
{
    const collapseButton = `<button class="people-collapse-button people-sidebar-toggle-icon albums-detail-collapse" type="button"
          data-albums-detail-toggle aria-label="${escapeHtml(albumsText('detail.collapse'))}" title="${escapeHtml(albumsText('detail.collapse'))}">${icon.doublechevronSidebar}</button>`;
    const favouriteLabel = albumsFavouriteLabel(photo);
    return `<div class="albums-detail-toolbar">
          ${collapseButton}
          <span class="albums-detail-toolbar-spacer"></span>
          <button class="albums-detail-action" type="button" data-albums-header-action="album"
            aria-label="${escapeHtml(albumsText('selection.addToAlbum'))}" title="${escapeHtml(albumsText('selection.addToAlbum'))}">${icon.folder}</button>
          <button class="albums-detail-action" type="button" data-albums-header-action="canvas"
            aria-label="${escapeHtml(albumsText('selection.addToCanvas'))}" title="${escapeHtml(albumsText('selection.addToCanvas'))}">${icon.whiteboard}</button>
          <button class="albums-detail-action favourite-toggle ${photo.favorite ? 'active' : ''}" type="button" data-photo-fav="${escapeHtml(photo.id)}"
            aria-label="${escapeHtml(favouriteLabel)}" aria-pressed="${photo.favorite}" title="${escapeHtml(favouriteLabel)}">${icon.star}</button>
          <button class="albums-detail-action" type="button" id="albumsRenamePhoto"
            aria-label="${escapeHtml(albumsText('detail.editPhoto'))}" title="${escapeHtml(albumsText('detail.editPhoto'))}">${icon.edit}</button>
          <button class="albums-detail-action" type="button" id="albumsInspectorMore"
            aria-label="${escapeHtml(albumsText('detail.moreActions'))}" title="${escapeHtml(albumsText('detail.moreActions'))}" aria-haspopup="menu">${icon.more}</button>
        </div>`;
}

function renderAlbumsPhotoHero(photo)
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
            <div class="inspector-name-heading"><h2 title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</h2></div>${summaryHtml}
          </div>
        </div>`;
}

function renderAlbumsPhotoDetails(photo)
{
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

function renderAlbumsPhotoPeople(photo)
{
    const people = getPhotoPeople(photo);
    if (!people.length) return renderInspectorSectionEmpty(albumsText('detail.noPeople'));
    return `<div class="relationship-list">
          ${people.map(person =>
          {
              const name = peopleDisplayPersonName(person);
              const mainContent = `${renderPersonAvatar(person, 'small-avatar', { element: 'span' })}
                <span class="relation-row-copy"><strong data-user-content>${escapeHtml(name)}</strong><span>${escapeHtml(albumPhotoPersonDates(person))}</span></span>`;
              return `<div class="relation-row" data-albums-person-region="${escapeHtml(person.id)}">
                <button class="relation-row-main" type="button" data-photo-person-open="${escapeHtml(person.id)}"
                  aria-label="${escapeHtml(albumsText('people.openProfile', { name }))}">${mainContent}</button>
                <div class="relation-actions"><button class="relation-action-button" type="button" data-albums-photo-person-menu="${escapeHtml(person.id)}"
                  aria-label="${escapeHtml(albumsText('card.actionsNamed', { name }))}" aria-haspopup="menu">${icon.more}</button></div>
              </div>`;
          }).join('')}
        </div>`;
}

function renderAlbumsPhotoAlbums(photo)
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
                <button class="albums-inspector-row-main" type="button" data-photo-album-open="${escapeHtml(album.id)}"
                  aria-label="${escapeHtml(albumsText('browser.openAlbum', { name }))}">${label}</button>
                <button class="albums-inspector-remove" type="button" data-photo-remove-album="${escapeHtml(album.id)}"
                  aria-label="${escapeHtml(albumsText('detail.removeFromNamedAlbum', { name }))}" title="${escapeHtml(albumsText('selection.removeFromAlbum'))}">${icon.close}</button>
              </div>`;
          }).join('')}
        </div>`;
}

function renderConnectedNotesFooter({ contextType, contextId, count })
{
    if (!contextId || !count) return '';
    return `<div class="panel-section-footer">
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
    return `<aside class="albums-detail collapsed" aria-label="${escapeHtml(albumsText('detail.collapsedLabel'))}">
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
    const photoNotes = getNotesForPhoto(photo.id, { projectId: photo.projectId, includeArchived: false });
    const photoSources = sourcesForTarget('photo', photo.id, photo.projectId);
    const peopleCount = getPhotoPeople(photo).length;
    const albumCount = (photo.albumIds || []).filter(id => getAlbumName(id)).length;
    const action = (id, iconHtml, key) =>
        `<button class="panel-action" type="button" id="${id}">${renderPanelButtonLabel(iconHtml, albumsText(key))}</button>`;

    return `<aside class="albums-detail" aria-label="${escapeHtml(albumsText('detail.label'))}">
          ${renderAlbumsPhotoToolbar(photo)}
          ${renderAlbumsPhotoHero(photo)}
          ${renderAlbumsDetailSection('details', albumsText('detail.details'), renderAlbumsPhotoDetails(photo),
                `<button class="panel-action" type="button" id="albumsEditPhoto">${renderPanelButtonLabel(icon.edit, albumsText('detail.edit'))}</button>`)}
          ${renderAlbumsDetailSection('albums', albumsText('nav.albums'), renderAlbumsPhotoAlbums(photo),
                action('albumsLinkAlbum', icon.plus, 'selection.addToAlbum'), albumsText('counts.album', { count: albumCount }))}
          ${renderAlbumsDetailSection('people', albumsText('list.people'), renderAlbumsPhotoPeople(photo),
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

