// Albums photos open in the shared media viewer (#909). It browses the photos the grid or list
// shows now, in their order, and keeps the photo's people, areas and description here.
function albumsMediaViewerItem(photo)
{
    const current = () => getPhoto(photo.id, { projectId: photo.projectId }) || photo;
    return {
        id: photo.id,
        projectId: photo.projectId,
        kind: 'photo',
        title: () => photoDisplayTitle(current()) || albumsText('photo.untitled'),
        subtitle: () => [photoDateModel(current()).first ? formatPhotoDate(current()) : '', photoDisplayPlace(current())].filter(Boolean).join(' · '),
        caption: () => photoDisplayField(current(), 'caption'),
        src: () => current().src || '',
        personIds: () => current().personIds || [],
        region: personId => photoPersonRegion(current(), personId),
        savePeople: ids => currentProjectId() === photo.projectId && setPhotoPersonIds(photo.id, ids, { rerender: false }),
        saveRegion: (personId, region) => currentProjectId() === photo.projectId && setPhotoPersonRegion(current(), personId, region),
        candidates: (selectedIds, query) => albumTagCandidateResults(current(), selectedIds, false, query),
        refreshOwner: () => state.activeModule === 'Albums'
            ? renderAlbumsPreserveViewport({ reuseGrid: true, refreshPhotoId: photo.id }) : render(),
        thumbnail: element =>
        {
            element.innerHTML = renderAlbumsPreviewHost(current(), { layout: 'list', label: '' });
            const host = element.firstElementChild;
            if (host) albumsPreviewRuntime.track(host, current(), 'list');
        },
        forgetThumbnail: element => { if (element.firstElementChild) albumsPreviewRuntime.forget(element.firstElementChild); },
        text: {
            label: mediaViewerText('description'),
            hint: mediaViewerText('descriptionHint'),
            read: () => albumsPhotoCaptionSession(current()).displayedValue || '',
            save: value =>
            {
                const target = current();
                if (currentProjectId() !== target.projectId || !getPhoto(target.id, { projectId: target.projectId })) return false;
                const draft = resolveLocalizedFieldSession(value, albumsPhotoCaptionSession(target), { clean: text => String(text ?? '').trim() });
                if (!draft.changed) return true;
                target.caption = draft.value || '';
                markBuiltInSampleFieldAuthored(target, 'caption');
                target.updatedAt = new Date().toISOString();
                recordProjectActivity({ projectId: target.projectId, category: 'photo', action: 'updated', module: 'Albums',
                    targetId: target.id, targetType: 'photo', label: target.title || target.filename || 'Photo' });
                markPrototypeSessionEdited(target.projectId, ['media'], { placeReferences: false });
                return true;
            }
        },
        primaryPhoto: {
            isPrimary: person => person.primaryPhotoId === photo.id,
            set: person => setPersonPrimaryPhoto(person.id, photo.id, null, { rerender: false, notify: false }),
            clear: person =>
            {
                if (person.primaryPhotoId !== photo.id) return;
                person.primaryPhotoId = '';
                person.primaryPhotoCrop = null;
                markPersonUpdated(person, undefined, ['people']);
                recordProjectActivity({ projectId: person.projectId, category: 'person', action: 'updated', module: 'People',
                    targetId: person.id, targetType: 'person', label: formatPersonFullName(person) || 'Unknown' });
            }
        }
    };
}

// start: 'view' opens the photo to look at, 'tag' starts tagging; personId selects that person's area.
function openPhotoPeopleModal(photoId, { start = 'tag', personId = '' } = {})
{
    const photo = getPhoto(photoId, { projectId: currentProjectId() });
    if (!photo) return;
    const listed = state.activeModule === 'Albums' ? filteredAlbumPhotos() : [];
    const photos = listed.some(item => item.id === photo.id) ? listed : [photo];
    openMediaViewer({
        items: photos.map(albumsMediaViewerItem),
        index: photos.findIndex(item => item.id === photo.id),
        start,
        personId
    });
}

function openPhotoLightbox(photoId)
{
    openPhotoPeopleModal(photoId, { start: 'view' });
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
    const entries = projectPersonSearch(acquireProjectReadModel(photo.projectId));
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    if (trace) appPerf.count(trace, 'recordsScanned', entries.length);
    const { counts, suggestions } = albumTagPhotoScores(photo, selectedIds, archiveMode);
    const ranked = [];
    const place = String(photoDisplayPlace(photo) || '').toLowerCase();
    for (const entry of entries)
    {
        const { person, name } = entry;
        if (selectedIds.has(person.id)) continue;
        let score;
        if (tokens.length)
        {
            score = personSearchScore(entry, tokens);
            if (!score) continue;
            score += Math.min(counts.get(person.id) || 0, 50);
        }
        else
        {
            score = (suggestions.get(person.id) || 0)
                + (place && [person.birth, person.death].some(event =>
                    String(getPlaceEventDisplay(event)).toLowerCase() === place) ? 50 : 0);
        }
        ranked.push({ person, name, score });
    }
    ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return ranked.map(item => item.person);
}
function albumTagCandidateResults(photo, selectedIds, archiveMode, query)
{
    const ranked = rankAlbumTagCandidates(photo, selectedIds, archiveMode, query);
    prepareProjectPersonSearch(photo.projectId);
    return { shown: ranked.slice(0, query.trim() ? 10 : 8), total: ranked.length };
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
    openUnlinkConfirm({
        subject: photoLabel,
        kept: albumsText('unlink.notDeleted'),
        details: [albumsText('unlink.body', { name: contextLabel }), primaryPhoto && albumsText('unlink.primary')],
        modalOpener,
        onCancel,
        onConfirm: button =>
        {
            button.disabled = true;
            closeModal();
            onConfirm();
        }
    });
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
    photo.updatedAt =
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
    const unlinkedBoards = new Set();
    for (const { board, node, asset } of retainedImages)
    {
        if (!board.diagram.assets.some(item => item.id === asset.id)) board.diagram.assets.push(asset);
        node.imageRef = { scope: 'board', id: asset.id };
        board.modifiedAt = new Date().toISOString();
        unlinkedBoards.add(board);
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
        if (!changed) continue;
        board.modifiedAt = new Date().toISOString();
        unlinkedBoards.add(board);
    }
    if (typeof geneoForgetBoardHistory === 'function') geneoForgetBoardHistory(unlinkedBoards);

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
        ? `<p data-user-content>${escapeHtml(photoDisplayTitle(photos[0]) || albumsText('photo.untitled'))}</p>`
        : '';

    openModal(`<div class="modal modal-sheet" role="dialog" aria-modal="true" aria-labelledby="deletePhotoTitle">
        <div class="modal-header">
          <div>
            <h2 id="deletePhotoTitle">${escapeHtml(count === 1 ? albumsText('deletePhotos.titleSingle') : albumsText('deletePhotos.title', { count }))}</h2>
            ${subject}
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body">
          ${renderDeleteWarning(`<span>${escapeHtml(albumsText('deletePhotos.body', { count }))}</span>
            <span>${escapeHtml(albumsText('deletePhotos.primaryCleared'))}</span>`)}
        </div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button danger" type="button" data-confirm-photo-delete>${escapeHtml(i18nT('common:delete.confirm'))}</button>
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
            { items: [{ action: 'open', text: albumsText('photoMenu.open'), icon: icon.eye }] },
            // The side panel header's actions, in its order (#819).
            {
                items: [
                    { action: 'album', text: albumsText('selection.addToAlbum'), icon: icon.folder },
                    { action: 'canvas', text: albumsText('selection.addToCanvas'), icon: icon.whiteboard },
                    { action: 'favorite', text: albumsFavouriteLabel(photo), icon: icon.star },
                    { action: 'edit', text: albumsText('detail.editPhoto'), icon: icon.edit }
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

            runAlbumsInspectorAction(action, photo, anchor);
        },
        'albums-photo-action-menu'
    );
}

function mountAlbumsActionMenu(
    anchor,
    markup,
    attributeName,
    onAction,
    className = '',
    container = document.body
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

    container.appendChild(menu);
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

            closeMenu();
            onAction(action);
        }
    );

    bindMenuLifecycle(anchor);
}

// Header actions and the inspector menu share one handler, so a header
// icon behaves exactly as the menu item it replaced.
function runAlbumsInspectorAction(action, photo, anchor)
{
    if (action === 'album')
    {
        state.selectedPhotoIds = [photo.id];
        openAddToAlbumModal();
        return;
    }
    if (action === 'canvas')
    {
        openGeneographBoardChooser(geneoPhotoTransferItems([photo.id]));
        return;
    }
    if (action === 'delete') openDeletePhotoConfirm([photo.id]);
}

function albumsInspectorPhoto(photoId)
{
    return getPhoto(photoId, { projectId: currentProjectId() });
}

function openAlbumsInspectorMenu(photoId, anchor)
{
    const photo = albumsInspectorPhoto(photoId);
    if (!photo) return;
    mountAlbumsActionMenu(
        anchor,
        renderActionMenuGroups([
            { items: [{ action: 'delete', text: albumsText('photoMenu.delete'), icon: icon.trash, danger: true }] }
        ], 'data-albums-inspector-action'),
        'data-albums-inspector-action',
        action => runAlbumsInspectorAction(action, photo, anchor)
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
    // The same edit marking as choosing a primary photo.
    markPersonUpdated(person, undefined, ['people']);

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
        renderActionMenuGroups([
            { items: [
                { action: 'tree', icon: icon.tree, text: albumsText('personMenu.showInTree') },
                { action: 'profile', icon: icon.profile, text: albumsText('personMenu.openProfile') }
            ] },
            { items: [
                needsFaceRegion && { action: 'select-face', icon: icon.focus, text: albumsText('personMenu.selectFace') },
                { action: 'primary', icon: icon.camera, text: albumsText(isPrimary ? 'personMenu.removePrimary' : 'personMenu.usePrimary') }
            ] },
            { items: [{ action: 'remove', icon: icon.unlink, text: mediaViewerText('removeTag'), danger: true }] }
        ], 'data-albums-person-action'),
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
                openPhotoPeopleModal(photo.id, { start: 'view', personId: person.id });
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

