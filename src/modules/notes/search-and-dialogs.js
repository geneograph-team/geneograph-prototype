// Event titles stay searchable by the stored text as well as the displayed one.
function noteEntitySearchLabel(type, record)
{
    const label = noteEntityLabel(type, record);
    return type === 'event' && record.title && record.title !== label ? `${record.title} ${label}` : label;
}

function notesSearchResources(projectId)
{
    const context = acquireProjectReadModel(projectId);
    return context.read('notes:search-resources', ['people', 'families', 'places', 'events', 'media', 'archive', 'sources'], id =>
    {
        const records = new Map(), descriptions = new Map();
        return (type, ids) =>
        {
            if (!ids.length) return [];
            if (!records.has(type))
            {
                const indexed = new Map();
                const source = type === 'person' ? projectPeopleIndex(context).eligible : getNoteEntityConfig(type).records(id);
                for (const record of source) if (!indexed.has(record.id)) indexed.set(record.id, record);
                records.set(type, indexed);
                descriptions.set(type, new Map());
            }
            const index = records.get(type);
            const text = descriptions.get(type);
            return ids.flatMap(recordId =>
            {
                const record = index.get(recordId);
                if (!record) return [];
                if (!text.has(recordId)) text.set(recordId, {
                    label: noteEntitySearchLabel(type, record), meta: noteEntityMeta(type, record),
                    person: type === 'person' ? personSearchHaystack(record) : null
                });
                return [text.get(recordId)];
            });
        };
    }, [state.language]);
}

function notesSearchContext(projectId)
{
    const describe = notesSearchResources(projectId);
    const sourcesByNote = new Map();
    for (const link of sourceLinksForProject(projectId))
    {
        if (link.targetType !== 'note') continue;
        if (!sourcesByNote.has(link.targetId)) sourcesByNote.set(link.targetId, []);
        sourcesByNote.get(link.targetId).push(link.sourceId);
    }
    const collections = new Map(getProjectNoteCollections(projectId).map(record => [record.id, record]));
    const notes = new Map(getProjectNotes(projectId, { includeArchived: true }).map((record, order) => [record.id, { record, order }]));
    return {
        resources: (note, type) => describe(type, type === 'source'
            ? archiveUniqueIds(sourcesByNote.get(note.id)) : noteEntityLinkedIds(note, type)),
        collections: note => (note.collectionIds || []).flatMap(id => collections.has(id) ? [collections.get(id)] : []),
        related: note => [...new Set(note.relatedNoteIds || [])].flatMap(id => notes.has(id) ? [notes.get(id)] : [])
            .sort((a, b) => a.order - b.order).map(({ record }) => record)
    };
}

function noteSearchText(
    note, projection
)
{
    const collectionText =
        (projection ? projection.collections(note) : getCollectionsForNote(note.id, { projectId: note.projectId }))
            .flatMap(
                collection =>
                    [collection.name, noteCollectionDisplayName(collection)]
            )
            .join(' ');

    const checklistText =
        (note.checklist || [])
            .flatMap(item => [item.text, noteChecklistItemDisplayText(note, item)])
            .join(' ');

    const tagText =
        (note.tags || [])
            .join(' ');

    const linkedText =
        Object.keys(
            NOTE_ENTITY_TYPES
        )
            .flatMap(type =>
                projection ? projection.resources(note, type).flatMap(record => [record.label, record.meta])
                    : noteEntityRecordsForNote(note, type).flatMap(record => [noteEntitySearchLabel(type, record), noteEntityMeta(type, record)])
            )
            .filter(Boolean)
            .join(' ');

    const relatedText =
        (projection ? projection.related(note) : getRelatedNotes(note.id, { projectId: note.projectId, includeArchived: true }))
            .flatMap(related =>
                [related.title, noteDisplayTitle(related)]
            )
            .join(' ');

    // Search matches both the stored text and the text shown in the current language.
    return [
        note.title,
        noteDisplayTitle(note),
        note.body,
        localizedNoteBodyText(note.body, note.projectId, note),
        tagText,
        collectionText,
        checklistText,
        linkedText,
        relatedText
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
}

function filteredNotes()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Notes')) return filteredNotesWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Notes');
    if (!trace) return filteredNotesWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'query', () => filteredNotesWithDiagnosticsBody());
    appPerf.count(trace, 'recordsMatched', result.length, true);
    return result;
}

function matchingNotes(filters)
{
    const projectId =
        currentProjectId();

    const query =
        String(
            state.notesSearch || ''
        )
            .trim()
            .toLowerCase();

    if (notesBiographiesView())
        return filteredNotesBiographies(projectId, filters, activeNotesContext(), query);

    let list;

    if (
        state.notesView === 'archived'
    )
    {
        list =
            getProjectNotes(
                projectId,
                {
                    includeArchived: true
                }
            ).filter(
                note => note.archived
            );
    }
    else if (
        state.notesView === 'collection'
    )
    {
        list =
            getNotesForCollection(
                state.notesActiveCollectionId,
                {
                    projectId,
                    includeArchived: false
                }
            );
    }
    else
    {
        list =
            getProjectNotes(
                projectId
            );

        if (
            state.notesView === 'favorites'
        )
        {
            list =
                list.filter(
                    note => note.favorite
                );
        }
    }

    const context =
        activeNotesContext();

    if (context)
    {
        const linkedNoteIds =
            new Set(
                getNotesForContext(
                    context.type,
                    context.id,
                    {
                        projectId,

                        includeArchived:
                  state.notesView
                    === 'archived'
                    }
                ).map(
                    note => note.id
                )
            );

        list =
            list.filter(note =>
                linkedNoteIds.has(
                    note.id
                )
            );
    }

    list = list.filter(note => noteMatchesNotesFilters(note, filters, projectId));

    if (query)
    {
        const tokens = personSearchTokens(query);
        const projection = notesSearchContext(projectId);
        list = list.filter(note => noteSearchText(note, projection).includes(query)
            || projection.resources(note, 'person').some(({ person }) => personSearchMatches(tokens, person)));
    }
    return list;
}

function filteredNotesWithDiagnosticsBody()
{
    const list =
        appSortRecords(matchingNotes(notesFiltersWithDefaults()), {
            field:
            state.notesSort,

            direction:
            state.notesSortDirection,

            extractors: {
                name: {
                    type: 'text',
                    get: note =>
                        notesEntryTitle(note)
                },

                updated: {
                    type: 'number',
                    get: note =>
                        appSortTimestamp(
                            note.updatedAt
                        )
                },

                created: {
                    type: 'number',
                    get: note =>
                        appSortTimestamp(
                            note.createdAt
                        )
                }
            },

            getFallback:
            note => notesEntryTitle(note)
        });

    return list;
}

function ensureNotesSelection(list)
{
    if (!list.some(n => n.id === state.selectedNoteId))
    {
        state.selectedNoteId = null;
        state.notesRightCollapsed = true;
    }
}
function selectedNote()
{
    return getNote(
        state.selectedNoteId,
        {
            includeArchived: true
        }
    );
}

function collectionName(
    collectionId
)
{
    const collection = getNoteCollection(collectionId);
    return collection
        ? noteCollectionDisplayName(collection)
        : notesText('collections.noCollection');
}

function deleteNotesRecords(noteIds, projectId = currentProjectId())
{
    if (!projectId || currentProjectId() !== projectId) return 0;
    const requested = new Set(noteIds);
    const deletedNotes = sampleData.notes.filter(note =>
        note.projectId === projectId && requested.has(note.id));
    const ids = new Set(deletedNotes.map(note => note.id));
    if (!ids.size) return 0;

    sampleData.sourceLinks = (sampleData.sourceLinks || []).filter(link =>
        !(link.projectId === projectId && link.targetType === 'note' && ids.has(link.targetId)));
    // Linked stickies stay on their canvases with their own text (#756).
    geneoKeepNoteStickiesOnBoards([...ids], projectId);
    sampleData.notes = sampleData.notes.filter(note => note.projectId !== projectId || !ids.has(note.id));
    if (typeof recordProjectActivity === 'function')
    {
        deletedNotes.forEach(note =>
        {
            recordProjectActivity({
                projectId,
                category: 'note',
                action: 'deleted',
                module: 'Notes',
                targetId: note.id,
                targetType: 'note',
                label: note.title || 'Untitled note',
                labelKey: note.title ? '' : 'untitledNote'
            });
        });
    }
    for (const note of sampleData.notes)
    {
        if (note.projectId !== projectId || !note.relatedNoteIds?.some(id => ids.has(id))) continue;
        note.relatedNoteIds = note.relatedNoteIds.filter(id => !ids.has(id));
    }
    let touchedArchive = false;
    for (const file of sampleData.archiveFiles || [])
    {
        if (file.projectId !== projectId || !file.linkedNoteIds?.some(id => ids.has(id))) continue;
        file.linkedNoteIds = file.linkedNoteIds.filter(id => !ids.has(id));
        touchedArchive = true;
    }
    sampleData.links = (sampleData.links || []).filter(link =>
    {
        if (link.projectId && link.projectId !== projectId) return true;
        return !((link.sourceType === 'note' && ids.has(link.sourceId)) ||
            (link.fromType === 'note' && ids.has(link.fromId)) ||
            (link.targetType === 'note' && ids.has(link.targetId)) ||
            (link.toType === 'note' && ids.has(link.toId)));
    });
    for (const id of ids) notesBulkSelection.ids.delete(id);
    if (ids.has(state.selectedNoteId))
    {
        state.selectedNoteId = null;
        state.notesRightCollapsed = true;
        state.notesMobilePane = 'browser';
    }
    markPrototypeSessionEdited(projectId, touchedArchive ? ['notes', 'sources', 'boards', 'archive'] : ['notes', 'sources', 'boards'], { placeReferences: true });
    return ids.size;
}

// The delete confirmations say how many boards keep a sticky copy (#756).
function notesDeleteBoardCopiesMarkup(noteIds, projectId)
{
    const count = geneoBoardsWithNoteStickies(noteIds, projectId).length;
    return count ? `<span>${escapeHtml(notesText('delete.boardCopies', { count }))}</span>` : '';
}

function deleteNotePermanently(noteId, projectId = currentProjectId())
{
    if (!deleteNotesRecords([noteId], projectId)) return;
    closeModal();
    renderNotesPreservingInteraction();
    showToast(notesText('toasts.noteDeleted'));
}

function openDeleteNoteModal(
    noteId
)
{
    const note =
        getNote(
            noteId,
            {
                includeArchived: true
            }
        );

    if (!note)
    {
        return;
    }

    openModal(`
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteNoteTitle"
>

          <div class="modal-header">
            <div>
              <h2 id="deleteNoteTitle">
                ${escapeHtml(notesText('delete.title'))}
              </h2>

              <p data-user-content>${escapeHtml(noteDisplayTitle(note))}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">

              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            ${renderDeleteWarning(
                `<span>${escapeHtml(notesText('delete.links'))}</span>`
                + notesDeleteBoardCopiesMarkup([note.id], note.projectId))}
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close
              data-modal-initial-focus>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              id="notesConfirmDelete">
              ${escapeHtml(i18nT('common:delete.confirm'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '#notesConfirmDelete'
        )
        ?.addEventListener(
            'click',
            () =>
                deleteNotePermanently(
                    noteId, note.projectId
                )
        );
}

function openNotesMenu(
    noteId,
    anchor
)
{
    closeMenu();

    const note =
        getNote(
            noteId,
            {
                includeArchived:
              true
            }
        );

    if (!note)
    {
        return;
    }

    const menu =
        document.createElement(
            'div'
        );

    menu.className =
        'menu-popover app-action-menu';

    menu.id =
        'projectMenu';


    // The editor header shows collection, canvas and favourite directly; other menus list them first (#819).
    const inEditorHeader = anchor?.id === 'notesEditorMenuButton';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([
        !inEditorHeader && { items: [
            { action: 'add-to-collection', icon: icon.folder, text: notesText('collections.addTo') },
            { action: 'canvas', icon: icon.whiteboard, text: notesText('actions.addToCanvas') },
            { action: 'favorite', icon: icon.star, text: notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite') }
        ] },
        { items: [{ action: 'duplicate', icon: icon.copy, text: notesText('actions.duplicate') }] },
        { items: [
            { action: 'archive', icon: icon.archive, text: notesText(note.archived ? 'actions.unarchive' : 'actions.archive') },
            { action: 'delete', icon: icon.trash, text: notesText('actions.delete'), danger: true }
        ] }
    ], 'data-action');

    document.body.appendChild(
        menu
    );
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-action]'
                    )
                    ?.dataset.action;

            if (!action)
            {
                return;
            }

            if (
                action === 'add-to-collection'
            )
            {
                closeMenu();

                /*
            * Restore focus to the persistent menu trigger
            * before opening the modal. openModal() can then
            * preserve the correct focus-return target instead
            * of capturing a menu item that has been removed.
            */
                anchor?.focus({
                    preventScroll: true
                });

                openNoteCollectionsModal(
                    note.id
                );

                return;
            }

            if (action === 'delete')
            {
                openDeleteNoteModal(
                    note.id
                );
                return;
            }

            if (action === 'canvas')
            {
                closeMenu();
                anchor?.focus({ preventScroll: true });
                openGeneographBoardChooser(geneoNoteTransferItems([note.id]));
                return;
            }

            if (action === 'favorite')
            {
                note.favorite =
                    !note.favorite;

                touchNote(note, { recordActivity: false });

                showToast(
                    notesText(note.favorite ? 'toasts.favoriteAdded' : 'toasts.favoriteRemoved')
                );
            }

            if (action === 'archive')
            {
                note.archived =
                    !note.archived;

                touchNote(note, { recordActivity: false });

                state.notesView =
                    note.archived
                        ? 'archived'
                        : 'all';

                state.notesActiveCollectionId =
                    null;

                showToast(
                    notesText(note.archived ? 'toasts.archived' : 'toasts.unarchived')
                );
            }

            if (action === 'duplicate')
            {
                duplicateCentralNote(
                    note.id
                );

                showToast(
                    notesText('toasts.duplicated')
                );
            }

            closeMenu();
            renderNotesPreservingInteraction();
        }
    );

    bindMenuLifecycle(
        anchor
    );
}

function openNotesCollectionMenu(
    collectionId,
    anchor
)
{
    closeMenu();

    const collection =
        getNoteCollection(
            collectionId
        );

    if (!collection)
    {
        return;
    }

    const menu =
        document.createElement('div');

    menu.className =
        'menu-popover app-action-menu';

    menu.id =
        'projectMenu';


    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([{ items: [
        { action: 'edit', icon: icon.edit, text: notesText('collections.edit') },
        { action: 'delete', icon: icon.trash, text: notesText('collections.delete'), danger: true }
    ] }], 'data-action');

    document.body.appendChild(
        menu
    );
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-action]'
                    )
                    ?.dataset.action;

            if (!action)
            {
                return;
            }

            if (action === 'edit')
            {
                openEditCollectionModal(
                    collectionId
                );

                return;
            }

            if (action === 'delete')
            {
                openDeleteCollectionModal(
                    collectionId
                );
            }
        }
    );

    bindMenuLifecycle(anchor);
}

function renderNotesCollectionModal({
    titleId,
    title,
    intro,
    formId,
    nameId,
    descriptionId,
    name = '',
    description = '',
    submitLabel
})
{
    return `
        <div
          class="modal notes-collection-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="${titleId}"
>

          <div class="modal-header">
            <div>
              <h2 id="${titleId}">
                ${escapeHtml(title)}
              </h2>

              <p>
                ${escapeHtml(intro)}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">
              ${icon.close}
            </button>
          </div>

          <form
            class="notes-collection-form"
            id="${formId}">

            <div class="modal-body form-grid">
              <div class="field">
                <label for="${nameId}">
                  ${escapeHtml(notesText('collections.nameLabel'))}
                </label>

                <input
                  id="${nameId}"
                  type="text"
                  required
                  maxlength="120"
                  autocomplete="off"
                  value="${escapeHtml(name)}"
                  data-user-content
                  placeholder="${escapeHtml(notesText('collections.namePlaceholder'))}">
              </div>

              <div class="field">
                <label for="${descriptionId}">
                  ${escapeHtml(notesText('collections.descriptionLabel'))}
                </label>

                <textarea
                  id="${descriptionId}"
                  rows="4"
                  maxlength="500"
                  data-user-content
                  placeholder="${escapeHtml(notesText('collections.descriptionPlaceholder'))}">${escapeHtml(
                        description
                    )}</textarea>
              </div>
            </div>

            <div class="modal-footer">
              <button
                class="button secondary"
                type="button"
                data-close>
                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="button primary"
                type="submit">
                ${escapeHtml(submitLabel)}
              </button>
            </div>
          </form>
        </div>
      `;
}

function openEditCollectionModal(
    collectionId
)
{
    const collection =
        getNoteCollection(
            collectionId
        );

    if (!collection)
    {
        return;
    }

    // Sample names shown in translation keep their canonical values until changed.
    const nameSession =
        createLocalizedFieldSession('noteCollection', collection, 'name', { projectId: collection.projectId });
    const descriptionSession =
        createLocalizedFieldSession('noteCollection', collection, 'description', { projectId: collection.projectId });

    openModal(
        renderNotesCollectionModal({
            titleId:
            'editCollectionTitle',

            title:
            notesText('collections.edit'),

            intro:
            notesText('collections.editIntro'),

            formId:
            'notesEditCollectionForm',

            nameId:
            'notesEditCollectionName',

            descriptionId:
            'notesEditCollectionDescription',

            name:
            nameSession.displayedValue,

            description:
            descriptionSession.displayedValue,

            submitLabel:
            notesText('collections.saveChanges')
        })
    );

    const form =
        modalBackdrop.querySelector(
            '#notesEditCollectionForm'
        );

    const nameInput =
        modalBackdrop.querySelector(
            '#notesEditCollectionName'
        );

    const descriptionInput =
        modalBackdrop.querySelector(
            '#notesEditCollectionDescription'
        );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const clean = text => String(text ?? '').trim();
            const resolvedName =
                resolveLocalizedFieldSession(nameInput?.value, nameSession, { clean });
            const resolvedDescription =
                resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
            const name = resolvedName.value;

            if (!name)
            {
                nameInput?.focus();

                showToast(
                    notesText('collections.nameRequired')
                );

                return;
            }

            const previousName = collection.name || '';
            collection.name = name;
            collection.description =
                resolvedDescription.value;
            if (resolvedName.changed) markBuiltInSampleFieldAuthored(collection, 'name');
            if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(collection, 'description');
            if (previousName !== name && typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId: collection.projectId,
                    category: 'note-collection',
                    action: 'renamed',
                    module: 'Notes',
                    targetId: collection.id,
                    targetType: 'note-collection',
                    label: collection.name
                });
            }

            closeModal();
            renderNotes();

            showToast(
                notesText('toasts.collectionUpdated')
            );
        }
    );

    requestAnimationFrame(() =>
    {
        nameInput?.focus();
        nameInput?.select();
    });
}

function openDeleteCollectionModal(
    collectionId
)
{
    const collection =
        getNoteCollection(
            collectionId
        );

    if (!collection)
    {
        return;
    }

    const affectedNotes =
        getNotesForCollection(
            collection.id,
            {
                projectId:
              collection.projectId,

                includeArchived:
              true
            }
        );

    openModal(`
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteCollectionTitle"
>

          <div class="modal-header">
            <div>
              <h2 id="deleteCollectionTitle">
                ${escapeHtml(notesText('collections.deleteTitle'))}
              </h2>

              <p data-user-content>${escapeHtml(noteCollectionDisplayName(collection))}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            ${renderDeleteWarning(
                `<span>${escapeHtml(notesText('collections.deleteBody'))}</span>`
                + `<span>${escapeHtml(notesText('collections.deleteKeeps', { count: affectedNotes.length }))}</span>`)}
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              id="notesConfirmDeleteCollection">
              ${escapeHtml(i18nT('common:delete.confirm'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '#notesConfirmDeleteCollection'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                affectedNotes.forEach(note =>
                {
                    removeNoteFromCollection(
                        note.id,
                        collection.id,
                        {
                            projectId:
                    collection.projectId,

                            touchUpdatedAt:
                    false
                        }
                    );
                });

                const index =
                    sampleData.noteCollections
                        .findIndex(
                            item =>
                                item.id
                      === collection.id
                        );

                if (index >= 0)
                {
                    sampleData.noteCollections
                        .splice(index, 1);
                    markPrototypeSessionEdited(collection.projectId, ['notes'], { placeReferences: false });
                    if (typeof recordProjectActivity === 'function')
                    {
                        recordProjectActivity({
                            projectId: collection.projectId,
                            category: 'note-collection',
                            action: 'deleted',
                            module: 'Notes',
                            targetId: collection.id,
                            targetType: 'note-collection',
                            label: collection.name
                        });
                    }
                }

                if (
                    state.notesActiveCollectionId
                === collection.id
                )
                {
                    state.notesView =
                        'all';

                    state.notesActiveCollectionId =
                        null;
                }

                closeModal();
                renderNotes();

                showToast(
                    notesText('toasts.collectionDeleted')
                );
            }
        );
}

function resolveNoteCreationContext(
    {
        contextType = '',
        contextId = '',
        allowActiveContext = true,
        projectId = currentProjectId()
    } = {}
)
{
    const explicit =
        contextType && contextId
            ? {
                type: contextType,
                id: contextId
            }
            : null;

    const requested =
        explicit
        || (
            allowActiveContext
                ? activeNotesContext()
                : null
        );

    if (!requested)
    {
        return null;
    }

    const record =
        noteEntityById(
            requested.type,
            requested.id,
            projectId
        );

    return record
        ? {
            type: requested.type,
            id: record.id
        }
        : null;
}

// A note made with Add note is discarded when you leave it without writing
// anything, so no empty "Untitled note" is left behind (#834).
let notesUntouchedNewNote = null;

function notesContentFingerprint(note)
{
    return JSON.stringify([note.title, note.body, note.checklist, note.collectionIds, note.favorite, note.archived,
        note.linkedPersonIds, note.linkedPlaceIds, note.linkedEventIds, note.linkedPhotoIds,
        note.linkedArchiveFileIds, note.relatedNoteIds]);
}

// Runs on every Notes render and when leaving Notes; it acts only once the new
// note is no longer the open note.
function discardUntouchedNewNote()
{
    const draft = notesUntouchedNewNote;
    if (!draft || (state.activeModule === 'Notes' && state.selectedNoteId === draft.id)) return;
    notesUntouchedNewNote = null;
    const note = (sampleData.notes || []).find(record => record.id === draft.id);
    if (!note || notesContentFingerprint(note) !== draft.fingerprint || currentProjectId() !== draft.projectId) return;
    withActivitySuppression(() => deleteNotesRecords([draft.id], draft.projectId));
    sampleData.activity = (sampleData.activity || []).filter(event =>
        !(event.targetType === 'note' && event.targetId === draft.id));
}

function createCentralNote(
    {
        contextType = '',
        contextId = '',
        collectionIds = null,
        title = '',
        projectId = currentProjectId(),
        inheritActiveContext = true,
        inheritActiveCollection = true,
        activate = true,
        renderAfterCreate = true,
        focusTitleAfterCreate = true,
        showCreatedToast = true,
        discardIfUntouched = false
    } = {}
)
{
    const ownerProjectId = validProjectById(projectId)?.id || '';
    if (!ownerProjectId)
    {
        showToast(notesText('toasts.openProjectFirst'));
        return null;
    }
    const previousActiveModule =
        state.activeModule;
    const creationContext =
        resolveNoteCreationContext({
            contextType,
            contextId,
            allowActiveContext:
            inheritActiveContext,
            projectId: ownerProjectId
        });

    const inheritedCollectionId =
        inheritActiveCollection
        && !Array.isArray(collectionIds)
        && !contextType
        && state.activeModule === 'Notes'
        && state.notesView === 'collection'
        && Boolean(
            getNoteCollection(
                state.notesActiveCollectionId
            )
        )
            ? state.notesActiveCollectionId
            : null;

    const initialCollectionIds =
        Array.isArray(collectionIds)
            ? collectionIds
            : (
                inheritedCollectionId
                    ? [inheritedCollectionId]
                    : []
            );

    const now =
        new Date().toISOString();

    const record = {
        id:
          createRuntimeId('note'),

        projectId: ownerProjectId,

        title:
          String(title || '').trim(),

        body:
          '',

        bodyDelta:
          null,

        bodyFormat:
          '',

        collectionIds:
          initialCollectionIds,

        favorite:
          false,

        archived:
          false,

        tags:
          [],

        checklist:
          [],

        linkedPersonIds:
          [],

        linkedPlaceIds:
          [],

        linkedEventIds:
          [],

        linkedPhotoIds:
          [],

        linkedArchiveFileIds:
          [],

        relatedNoteIds:
          [],

        createdAt:
          now,

        updatedAt:
          now
    };

    const newNote =
        normalizeCentralNoteRecord(
            record
        );

    sampleData.notes.unshift(
        newNote
    );
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: newNote.projectId,
            category: 'note',
            action: 'created',
            module: 'Notes',
            targetId: newNote.id,
            targetType: 'note',
            label: newNote.title || 'Untitled note',
            labelKey: newNote.title ? '' : 'untitledNote'
        });
    }
    markPrototypeSessionEdited();

    if (creationContext)
    {
        setNoteEntityLinks(
            newNote.id,
            creationContext.type,
            [
                creationContext.id
            ],
            {
                projectId:
              newNote.projectId,

                touchUpdatedAt:
              false
            }
        );
    }

    notesUntouchedNewNote = discardIfUntouched && activate
        ? { id: newNote.id, projectId: newNote.projectId, fingerprint: notesContentFingerprint(newNote) }
        : null;

    if (activate)
    {
        state.activeModule =
            'Notes';

        clearNotesContext();

        if (creationContext)
        {
            setNotesContext(
                creationContext.type,
                creationContext.id,
                {
                    projectId:
                newNote.projectId
                }
            );
        }

        state.notesView =
            inheritedCollectionId
                ? 'collection'
                : 'all';

        state.notesActiveCollectionId =
            inheritedCollectionId;

        state.selectedNoteId =
            newNote.id;

        state.notesRightCollapsed =
            false;

        state.notesMobilePane =
            'editor';

        state.notesSaveStatus =
            'Saved';

        state.notesFilters = { ...defaultNotesFilters };
    }

    if (renderAfterCreate)
    {
        /*
          Entering Notes from another module requires
          a full render so the global module navigation
          receives the correct active state.

          Creating a Note while already inside Notes can
          use the smaller module-only render.
        */
        if (
            activate
          && previousActiveModule
            !== 'Notes'
        )
        {
            render();
        }
        else if (
            state.activeModule
            === 'Notes'
        )
        {
            renderNotes();
        }

        if (
            activate
          && focusTitleAfterCreate
        )
        {
            requestAnimationFrame(() =>
            {
                const titleInput =
                    main.querySelector(
                        '#notesTitleInput'
                    );

                titleInput?.focus();
                titleInput?.select();
            });
        }

        if (
            activate
          && showCreatedToast
        )
        {
            showToast(
                notesText('toasts.created')
            );
        }
    }

    return newNote;
}

function openNewCollectionModal()
{
    openModal(
        renderNotesCollectionModal({
            titleId:
            'newCollectionTitle',

            title:
            notesText('collections.create'),

            intro:
            notesText('collections.createIntro'),

            formId:
            'notesCollectionForm',

            nameId:
            'notesCollectionName',

            descriptionId:
            'notesCollectionDescription',

            submitLabel:
            notesText('collections.create')
        })
    );

    const form =
        modalBackdrop.querySelector(
            '#notesCollectionForm'
        );

    const nameInput =
        modalBackdrop.querySelector(
            '#notesCollectionName'
        );

    const descriptionInput =
        modalBackdrop.querySelector(
            '#notesCollectionDescription'
        );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const name =
                nameInput?.value.trim()
            || '';

            const description =
                descriptionInput?.value.trim()
            || '';

            if (!name)
            {
                nameInput?.focus();

                showToast(
                    notesText('collections.nameRequired')
                );
                return;
            }

            const id =
                createRuntimeId('note-col');

            const activeProjectId = currentProjectId();
            sampleData.noteCollections.push({
                id,

                projectId:
              activeProjectId,

                name,
                description
            });
            if (typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId: activeProjectId,
                    category: 'note-collection',
                    action: 'created',
                    module: 'Notes',
                    targetId: id,
                    targetType: 'note-collection',
                    label: name
                });
            }

            state.notesView =
                'collection';

            state.notesActiveCollectionId =
                id;

            closeModal();
            renderNotes();

            showToast(
                notesText('toasts.collectionCreated')
            );
        }
    );

    requestAnimationFrame(() =>
    {
        nameInput?.focus();
    });
}

// Edit note (#1081): title and body in a dialog, so another module, such as a People profile,
// edits a note in place. Checklist, collections and links stay as they are; Notes edits those.
function openNoteEditModal(noteId, { projectId = currentProjectId(), onSaved = null } = {})
{
    const note = getNote(noteId, { projectId, includeArchived: true });
    if (!note) return false;
    const titleSession = createLocalizedFieldSession('note', note, 'title', { projectId: note.projectId });
    const bodySession = createLocalizedFieldSession('note', note, 'body', { projectId: note.projectId, multiline: true });
    const richText = typeof window.Quill === 'function';
    openModal(`<div class="modal note-edit-modal" role="dialog" aria-modal="true" aria-labelledby="noteEditTitle">
        <div class="modal-header">
          <div><h2 id="noteEditTitle">${escapeHtml(notesText('editDialog.title'))}</h2><p data-user-content>${escapeHtml(noteDisplayTitle(note))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="noteEditForm" novalidate>
          <div class="modal-body form-grid">
            <div class="field">
              <label for="noteEditTitleInput">${escapeHtml(notesText('editor.title'))}</label>
              <input id="noteEditTitleInput" maxlength="500" autocomplete="off" data-user-content
                value="${escapeHtml(titleSession.displayedValue)}" placeholder="${escapeHtml(notesText('untitledNote'))}">
            </div>
            <div class="field">
              <label for="noteEditBodyInput" id="noteEditBodyLabel">${escapeHtml(notesText('editor.body'))}</label>
              <div class="notes-rich-editor-shell">
                ${richText ? renderRichTextToolbar({ id: 'noteEditToolbar', ariaLabel: notesText('editor.formatting'), historyControls: true }) : ''}
                <div data-note-edit-rich aria-labelledby="noteEditBodyLabel"${richText ? '' : ' hidden'}></div>
                <textarea class="notes-body-input" id="noteEditBodyInput" rows="10" data-user-content
                  placeholder="${escapeHtml(notesText('editor.bodyPlaceholder'))}"${richText ? ' hidden' : ''}>${escapeHtml(bodySession.displayedValue)}</textarea>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(notesText('editDialog.save'))}</button>
          </div>
        </form>
      </div>`);
    const modal = modalBackdrop.querySelector('.note-edit-modal');
    const titleInput = modal.querySelector('#noteEditTitleInput');
    const textarea = modal.querySelector('#noteEditBodyInput');
    const toolbar = modal.querySelector('#noteEditToolbar');
    const editor = richText ? createRichTextQuill({
        editorHost: modal.querySelector('[data-note-edit-rich]'), toolbar, bounds: modal.querySelector('.notes-rich-editor-shell'),
        placeholder: notesText('editor.bodyPlaceholder'), toolbarLabel: notesText('editor.formatting'), editorLabel: notesText('editor.body')
    }) : null;
    let displayedDelta = null;
    let historyCleanup = null;
    if (editor)
    {
        // Show the body as the Notes editor does: unchanged sample text in the interface language.
        if (note.bodyDelta) editor.setContents(cloneRichTextDelta(localizedNoteBodyDelta(note.bodyDelta, note.projectId, note)), 'silent');
        else editor.setText(bodySession.displayedValue, 'silent');
        editor.history.clear();
        linkPastedRichTextAddresses(editor);
        historyCleanup = bindNotesHistoryControls(editor, toolbar, () => editor.root.isConnected);
        displayedDelta = normalizeRichTextDelta(editor.getContents());
        modal.querySelector('#noteEditBodyLabel').addEventListener('click', event =>
        {
            event.preventDefault();
            editor.focus();
        });
    }
    else if (toolbar) toolbar.hidden = true;
    modalBackdrop.onCleanup = () =>
    {
        historyCleanup?.();
        if (editor && typeof closeGeneoRichTextColorPicker === 'function') closeGeneoRichTextColorPicker(editor);
        return null;
    };

    const readForm = () => ({
        title: resolveLocalizedFieldSession(titleInput.value, titleSession, { clean: text => String(text ?? '').trim() }),
        body: noteEditBodyChange(note, editor
            ? { delta: normalizeRichTextDelta(editor.getContents()), text: plainTextFromQuill(editor), displayedDelta, displayedText: bodySession.displayedValue }
            : { delta: null, text: textarea.value, displayedText: bodySession.displayedValue })
    });
    modalBackdrop.beforeClose = () =>
    {
        if (!modal.isConnected) return true;
        const draft = readForm();
        if (!draft.title.changed && !draft.body) return true;
        openDiscardChangesConfirm({ message: notesText('editDialog.discardBody'), onDiscard: () => closeModal({ force: true }) });
        return false;
    };
    modal.querySelector('#noteEditForm').addEventListener('submit', event =>
    {
        event.preventDefault();
        const current = getNote(note.id, { projectId: note.projectId, includeArchived: true });
        if (current !== note)
        {
            closeModal({ force: true });
            showToast(notesText('toasts.noteNotFound'));
            onSaved?.(null);
            return;
        }
        const changed = saveNoteEditDraft(note, readForm());
        closeModal({ force: true });
        if (!changed) return;
        touchNote(note);
        onSaved?.(note);
        showToast(notesText('editDialog.saved'));
    });
    requestAnimationFrame(() =>
    {
        titleInput.focus({ preventScroll: true });
        titleInput.select();
    });
    return true;
}

// What Edit note would store for the body, or null when it is unchanged. Formatting a translated
// sample keeps its original text when the formatting maps exactly, like the Notes editor; otherwise
// the text as shown becomes the user's own. Without rich text the body is plain, as in Notes.
function noteEditBodyChange(note, { delta, text, displayedDelta = null, displayedText })
{
    if (!delta) return text === displayedText ? null : { delta: null, text, textChanged: true };
    if (richTextDeltasEqual(delta, displayedDelta)) return null;
    const rawText = String(note.body || '');
    const canonicalText = note.bodyDelta ? plainTextFromRichTextDelta(note.bodyDelta) : rawText;
    if (text !== displayedText) return { delta, text, textChanged: true };
    if (displayedText === canonicalText) return { delta, text, textChanged: false };
    const base = note.bodyDelta || { ops: [{ insert: rawText.endsWith('\n') ? rawText : `${rawText}\n` }] };
    const canonical = transferLocalizedRichTextFormatting(base, delta);
    return canonical
        ? { delta: normalizeRichTextDelta(canonical), text: rawText, textChanged: false }
        : { delta, text, textChanged: true };
}

// Writes an Edit note draft. Returns whether the title or body changed.
function saveNoteEditDraft(note, { title, body })
{
    const before = JSON.stringify([note.title || '', note.body || '', note.bodyDelta || null]);
    if (title.changed)
    {
        note.title = title.value || '';
        markBuiltInSampleFieldAuthored(note, 'title');
    }
    if (body) setNoteBody(note, body.delta, body.text, body.textChanged);
    return JSON.stringify([note.title || '', note.body || '', note.bodyDelta || null]) !== before;
}
