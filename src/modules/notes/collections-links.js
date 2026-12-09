function createNoteCollectionsPickerState(picker)
{
    const { bulk, notes } = picker;
    const note = notes[0];
    const projectId = note.projectId;
    const pendingCollections = [];
    const membershipCounts = new Map();
    for (const item of notes)
        for (const id of new Set(item.collectionIds || []))
            membershipCounts.set(id, (membershipCounts.get(id) || 0) + 1);
    const membershipCount = id => membershipCounts.get(id) || 0;

    const pickerState = {
        query: '',
        createMode: false,
        createdCollectionId: ''
    };

    const assignedCollectionIds = new Set((note.collectionIds || []).filter(id => membershipCount(id) === notes.length));

    const selectedCollectionIds =
        new Set(assignedCollectionIds);
    const collectionDecisions = new Map();

    const createDraft = {
        name: '',
        description: ''
    };

    const allCollections = () =>
        [...getProjectNoteCollections(projectId), ...pendingCollections];

    const collectionDescription =
        collection =>
            localizedBuiltInSampleField('noteCollection', collection, 'description', { projectId });

    const collectionSearchText =
        collection =>
            [collection.name, noteCollectionDisplayName(collection), collection.description, collectionDescription(collection)]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

    const visibleCollections = () =>
    {
        const normalizedQuery =
            pickerState.query
                .trim()
                .toLowerCase();

        if (!normalizedQuery)
        {
            return allCollections();
        }

        return allCollections()
            .filter(collection =>
                collection.id === pickerState.createdCollectionId || collectionSearchText(
                    collection
                ).includes(
                    normalizedQuery
                )
            );
    };

    const selectionLabel = () =>
        notesText('collections.picker.changes', { count: collectionDecisions.size });
    const renderCollectionRow =
        collection =>
        {
            const alreadyAssigned =
                assignedCollectionIds.has(
                    collection.id
                );

            const selected =
                selectedCollectionIds.has(
                    collection.id
                );

            const memberCount = membershipCount(collection.id);
            const partial = bulk && !collectionDecisions.has(collection.id) && memberCount > 0 && memberCount < notes.length;

            return `
            <label
              class="
                album-picker-result
                ${
                    selected
                        ? 'is-selected'
                        : ''
                }
                ${
                    alreadyAssigned
                        ? 'is-complete'
                        : ''
                }
              "
              data-note-collection-picker-row="${escapeHtml(
                    collection.id
                )}">

              <span class="album-picker-cover">
                ${icon.folder}
              </span>

              <span class="album-picker-copy">
                <strong data-user-content>
                  ${escapeHtml(
                        noteCollectionDisplayName(collection)
                    )}
                </strong>

                ${collectionDescription(collection)
                    ? `<span class="album-picker-description" data-user-content>${escapeHtml(collectionDescription(collection))}</span>`
                    : ''}
              </span>

              <input
                type="checkbox"
                value="${escapeHtml(
                    collection.id
                )}"
                data-note-collection-picker-choice ${partial ? 'data-notes-membership-partial' : ''}
                ${
                    selected
                        ? 'checked'
                        : ''
                }
                ${
                    !bulk && alreadyAssigned
                        ? 'disabled'
                        : ''
                }
                aria-label="${escapeHtml(noteCollectionDisplayName(collection))}">
            </label>
          `;
        };
    Object.assign(picker, {
        note,
        projectId,
        pendingCollections,
        membershipCount,
        pickerState,
        selectedCollectionIds,
        collectionDecisions,
        createDraft,
        allCollections,
        visibleCollections,
        selectionLabel,
        renderCollectionRow
    });
}

function createNoteCollectionsPickerResults(picker)
{
    const { pickerState, visibleCollections, renderCollectionRow } = picker;

    const renderResults = () =>
    {
        const collections =
            visibleCollections();

        if (collections.length)
        {
            return collections
                .map(
                    renderCollectionRow
                )
                .join('');
        }

        if (pickerState.query.trim())
        {
            return `
            <div class="album-picker-empty">
              <div class="album-picker-empty-card">
                <strong>
                  ${escapeHtml(notesText('collections.picker.noMatches'))}
                </strong>

                <p>
                  ${escapeHtml(notesText('collections.picker.noMatchesBody'))}
                </p>

                <div class="album-picker-empty-actions">
                  <button
                    class="button secondary"
                    type="button"
                    data-note-collection-picker-clear-search>
                    ${escapeHtml(notesText('empty.clearSearch'))}
                  </button>

                  <button
                    class="button primary"
                    type="button"
                    data-note-collection-picker-create>
                    ${escapeHtml(notesText('collections.create'))}
                  </button>
                </div>
              </div>
            </div>
          `;
        }

        return `
          <div class="album-picker-empty">
            <div class="album-picker-empty-card">
              <strong>
                ${escapeHtml(notesText('nav.noCollections'))}
              </strong>

              <p>
                ${escapeHtml(notesText('collections.picker.emptyBody'))}
              </p>

              <button
                class="button primary"
                type="button"
                data-note-collection-picker-create>
                ${escapeHtml(notesText('collections.create'))}
              </button>
            </div>
          </div>
        `;
    };
    Object.assign(picker, { renderResults });
}

function openNoteCollectionsPickerMarkup(picker)
{
    const { bulk, notes, note } = picker;

    openModal(`
        <div
          class="
            modal
            photo-people-modal
            album-picker-modal
            note-collection-picker-modal
          "
          role="dialog"
          aria-modal="true"
          aria-labelledby="noteCollectionPickerTitle"
>

          <div class="modal-header">
            <div>
              <h2 id="noteCollectionPickerTitle">
                ${escapeHtml(notesText(bulk ? 'bulk.actions.collection' : 'collections.addTo'))}
              </h2>

              <p${bulk ? '' : ' data-user-content'}>
                ${escapeHtml(bulk ? notesBulkCountText(notes.length) : noteDisplayTitle(note))}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(notesText('collections.picker.close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="album-picker-body">

            <div
              class="album-picker-browse"
              data-note-collection-picker-browse>

              <div
                class="
                  field
                  photo-people-search-field
                  album-picker-search
                ">

                <label for="noteCollectionPickerSearch">
                  ${escapeHtml(notesText('collections.picker.find'))}
                </label>

                <div class="search-input">
                  ${icon.search}

                  <input
                    id="noteCollectionPickerSearch"
                    type="search"
                    data-note-collection-picker-search
                    placeholder="${escapeHtml(notesText('collections.picker.search'))}"
                    autocomplete="off">
                </div>
              </div>

              <section class="album-picker-results-panel">

                <div class="album-picker-results-head">
                  <button
                    class="
                      button
                      secondary
                      album-picker-new-button
                    "
                    type="button"
                    data-note-collection-picker-create>

                    ${icon.plus}
                    ${escapeHtml(notesText('collections.picker.new'))}
                  </button>
                </div>

                <div
                  class="
                    photo-people-results
                    album-picker-results
                  "
                  data-note-collection-picker-results>
                </div>
              </section>
            </div>

            <form
              id="noteCollectionPickerCreateForm"
              class="album-picker-create"
              data-note-collection-picker-create-form
              hidden>

              <div class="album-picker-create-copy">
                <strong>
                  ${escapeHtml(notesText('collections.picker.createTitle'))}
                </strong>

                <span>
                  ${escapeHtml(notesText('collections.picker.createBody'))}
                </span>
              </div>

              <div class="album-picker-create-fields">

                <div class="field">
                  <label for="noteCollectionPickerName">
                    ${escapeHtml(notesText('collections.nameLabel'))}
                  </label>

                  <input
                    id="noteCollectionPickerName"
                    type="text"
                    maxlength="120"
                    data-note-collection-picker-name
                    required
                    autocomplete="off">
                </div>

                <div class="field">
                  <label
                    for="noteCollectionPickerDescription">
                    ${escapeHtml(notesText('collections.descriptionLabel'))}
                  </label>

                  <textarea
                    id="noteCollectionPickerDescription"
                    maxlength="500"
                    data-note-collection-picker-description
                    data-user-content
                    placeholder="${escapeHtml(notesText('collections.descriptionPlaceholder'))}"></textarea>
                </div>
              </div>
            </form>
          </div>

          <div
            class="
              modal-footer
              photo-people-footer
              album-picker-footer
            ">

            <span
              class="photo-people-selection-count"
              data-note-collection-picker-count>
            </span>

            <div
              class="album-picker-footer-actions"
              data-note-collection-picker-footer-actions>
            </div>
          </div>
        </div>
      `);
}

function findNoteCollectionsPickerElements(picker)
{
    const { pickerState, collectionDecisions, createDraft, selectionLabel, modal } = picker;

    rpInitMembershipPicker(modal);

    const browsePanel =
        modal.querySelector(
            '[data-note-collection-picker-browse]'
        );

    const createPanel =
        modal.querySelector(
            '[data-note-collection-picker-create-form]'
        );

    const resultsHost =
        modal.querySelector(
            '[data-note-collection-picker-results]'
        );

    const countElement =
        modal.querySelector(
            '[data-note-collection-picker-count]'
        );

    const footerActions =
        modal.querySelector(
            '[data-note-collection-picker-footer-actions]'
        );

    const searchInput =
        modal.querySelector(
            '[data-note-collection-picker-search]'
        );

    const nameInput =
        modal.querySelector(
            '[data-note-collection-picker-name]'
        );

    const descriptionInput =
        modal.querySelector(
            '[data-note-collection-picker-description]'
        );

    const refreshFooter = () =>
    {
        if (
            !countElement
          || !footerActions
        )
        {
            return;
        }

        if (pickerState.createMode)
        {
            countElement.textContent = '';

            footerActions.innerHTML = `
            <button
              class="button secondary"
              type="button"
              data-note-collection-picker-back>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="
                button
                primary
                album-picker-save
              "
              type="submit"
              form="noteCollectionPickerCreateForm"
              ${
                    createDraft.name.trim()
                        ? ''
                        : 'disabled'
                }>
              ${escapeHtml(
                    notesText('collections.picker.createAndSelect')
                )}
            </button>
          `;

            return;
        }

        countElement.textContent =
            selectionLabel();

        footerActions.innerHTML = `
          <button
            class="button secondary"
            type="button"
            data-note-collection-picker-cancel>
            ${escapeHtml(i18nT('common:actions.cancel'))}
          </button>

          <button
            class="
              button
              primary
              album-picker-save
            "
            type="button"
            data-note-collection-picker-save
            ${
                collectionDecisions.size
                    ? ''
                    : 'disabled'
            }>
            ${escapeHtml(
                notesText('collections.saveChanges')
            )}
          </button>
        `;
    };
    Object.assign(picker, {
        browsePanel,
        createPanel,
        resultsHost,
        searchInput,
        nameInput,
        descriptionInput,
        refreshFooter
    });
}

function bindNoteCollectionsPickerInputs(picker)
{
    const {
        bulk,
        notes,
        membershipCount,
        pickerState,
        createDraft,
        renderResults,
        modal,
        browsePanel,
        createPanel,
        resultsHost,
        searchInput,
        nameInput,
        descriptionInput,
        refreshFooter
    } = picker;

    const refreshResults = () =>
    {
        if (resultsHost)
        {
            resultsHost.innerHTML =
                renderResults();

            rpRefreshMembershipRows(resultsHost);
            if (bulk) resultsHost.querySelectorAll('[data-note-collection-picker-choice]').forEach(input =>
            {
                input.indeterminate = input.hasAttribute('data-notes-membership-partial');
                const row = input.closest('.album-picker-result');
                const detail = document.createElement('span');
                detail.className = 'album-picker-description';
                const count = membershipCount(input.value);
                detail.textContent = notesText('collections.picker.assigned', { count, total: notes.length });
                row?.querySelector('.album-picker-copy')?.append(detail);
                input.setAttribute('aria-label', (row?.querySelector('strong')?.textContent.trim() || '') + ': ' + detail.textContent);
            });
        }

        refreshFooter();
    };

    const showBrowse = () =>
    {
        pickerState.createMode = false;

        browsePanel.hidden =
            false;

        createPanel.hidden =
            true;

        refreshResults();

        requestAnimationFrame(
            () =>
            {
                modal.querySelector('.album-picker-new-button')?.focus({
                    preventScroll: true
                });
            }
        );
    };

    const showCreate = () =>
    {
        pickerState.createMode = true;

        browsePanel.hidden =
            true;

        createPanel.hidden =
            false;

        if (nameInput)
        {
            nameInput.value =
                createDraft.name;
        }

        if (descriptionInput)
        {
            descriptionInput.value =
                createDraft.description;
        }

        refreshFooter();

        requestAnimationFrame(
            () =>
            {
                nameInput?.focus({
                    preventScroll: true
                });
            }
        );
    };

    const requestReturn = rpMembershipReturn(modal, { isCreating: () => pickerState.createMode,
        isDirty: () => Boolean(createDraft.name.trim() || createDraft.description.trim()), returnToResults: () =>
        {
            createDraft.name = ''; createDraft.description = '';
            showBrowse();
        } });

    searchInput?.addEventListener(
        'input',
        event =>
        {
            pickerState.query =
                event.currentTarget.value;

            refreshResults();
        }
    );

    nameInput?.addEventListener(
        'input',
        event =>
        {
            createDraft.name =
                event.currentTarget.value;

            refreshFooter();
        }
    );

    descriptionInput?.addEventListener(
        'input',
        event =>
        {
            createDraft.description =
                event.currentTarget.value;
        }
    );
    Object.assign(picker, { refreshResults, showBrowse, showCreate, requestReturn });
}

function bindNoteCollectionsPickerSubmitAndChange(picker)
{
    const {
        bulk,
        notes,
        projectId,
        pendingCollections,
        membershipCount,
        pickerState,
        selectedCollectionIds,
        collectionDecisions,
        createDraft,
        allCollections,
        modal,
        createPanel,
        resultsHost,
        nameInput,
        refreshResults,
        showBrowse
    } = picker;

    createPanel?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const name =
                createDraft.name.trim();

            if (!name)
            {
                nameInput?.focus();
                return;
            }

            const duplicate =
                allCollections()
                    .some(collection =>
                        [collection.name, noteCollectionDisplayName(collection)]
                            .some(value => String(value || '').trim().toLowerCase() === name.toLowerCase())
                    );

            if (duplicate)
            {
                showToast(
                    notesText('collections.duplicateName')
                );

                nameInput?.focus();
                return;
            }

            const collection = {
                id:
              createRuntimeId(
                  'note-col'
              ),

                projectId,

                name,

                description:
              createDraft.description
                  .trim()
            };

            if (bulk) pendingCollections.push(collection);
            else sampleData.noteCollections.push(collection);

            selectedCollectionIds.add(
                collection.id
            );

            pickerState.createdCollectionId = collection.id;
            collectionDecisions.set(collection.id, true);
            createDraft.name = '';
            createDraft.description = '';

            showBrowse();

            requestAnimationFrame(
                () =>
                {
                    modal
                        .querySelector(
                            `[data-note-collection-picker-row="${
                                CSS.escape(
                                    collection.id
                                )
                            }"]`
                        )
                        ?.scrollIntoView({
                            block: 'nearest'
                        });
                }
            );
        }
    );

    modal.addEventListener(
        'change',
        event =>
        {
            const checkbox =
                event.target.closest(
                    '[data-note-collection-picker-choice]'
                );

            if (!checkbox)
            {
                return;
            }

            const collectionId =
                checkbox.value;

            if (checkbox.checked)
            {
                selectedCollectionIds.add(
                    collectionId
                );
            }
            else
            {
                selectedCollectionIds.delete(
                    collectionId
                );
            }

            const initialCount = membershipCount(collectionId);
            if ((checkbox.checked && initialCount === notes.length) || (!checkbox.checked && initialCount === 0))
                collectionDecisions.delete(collectionId);
            else collectionDecisions.set(collectionId, checkbox.checked);

            refreshResults();
            resultsHost?.querySelector('[data-note-collection-picker-choice][value="' + CSS.escape(collectionId) + '"]')?.focus({ preventScroll: true });
        }
    );
}

function bindNoteCollectionsPickerClicks(picker)
{
    const {
        bulkAction,
        bulk,
        note,
        projectId,
        pendingCollections,
        pickerState,
        collectionDecisions,
        allCollections,
        modal,
        searchInput,
        refreshResults,
        showCreate,
        requestReturn
    } = picker;

    modal.addEventListener(
        'click',
        event =>
        {
            if (
                event.target.closest(
                    '[data-note-collection-picker-cancel]'
                )
            )
            {
                closeModal();
                return;
            }
            if (
                event.target.closest(
                    '[data-note-collection-picker-create]'
                )
            )
            {
                showCreate();
                return;
            }

            if (
                event.target.closest(
                    '[data-note-collection-picker-back]'
                )
            )
            {
                requestReturn();
                return;
            }

            if (
                event.target.closest(
                    '[data-note-collection-picker-clear-search]'
                )
            )
            {
                pickerState.query = '';

                if (searchInput)
                {
                    searchInput.value = '';
                }

                refreshResults();

                searchInput?.focus({
                    preventScroll: true
                });

                return;
            }

            if (
                event.target.closest(
                    '[data-note-collection-picker-save]'
                )
            )
            {
                if (!collectionDecisions.size)
                {
                    return;
                }

                const currentNotes = bulk ? resolveNotesBulkAction(bulkAction) : [getNote(note.id, { projectId, includeArchived: true })];
                if (currentProjectId() !== projectId || !currentNotes?.length || !currentNotes[0]
                    || [...collectionDecisions.keys()].some(id => !allCollections().some(collection => collection.id === id)))
                { notesBulkUnavailable(); return; }
                if (bulk)
                {
                    // Only explicitly chosen new collections are committed. Cancel never creates them.
                    const newCollections = pendingCollections.filter(collection => collectionDecisions.get(collection.id) === true);
                    sampleData.noteCollections.push(...newCollections);
                    if (typeof recordProjectActivity === 'function')
                    {
                        newCollections.forEach(collection =>
                        {
                            recordProjectActivity({
                                projectId,
                                category: 'note-collection',
                                action: 'created',
                                module: 'Notes',
                                targetId: collection.id,
                                targetType: 'note-collection',
                                label: collection.name
                            });
                        });
                    }
                    const result = applyNotesBulkCollections(currentNotes, collectionDecisions, projectId);
                    if (result.changed || newCollections.length)
                        markPrototypeSessionEdited(projectId, ['notes'], { placeReferences: false });
                    closeModal();
                    renderNotesPreservingInteraction({ focusSelector: '#notesBulk-collection' });
                    showToast(notesText('bulk.affected', { count: result.changed }));
                    return;
                }
                const currentNote = currentNotes[0];
                const nextIds = new Set(currentNote.collectionIds || []);
                collectionDecisions.forEach((linked, id) => linked ? nextIds.add(id) : nextIds.delete(id));
                const saved = setNoteCollections(
                    note.id,
                    [...nextIds],
                    {
                        projectId
                    }
                );
                if (!saved) return;

                closeModal();

                renderNotesPreservingInteraction();

                const added = [...collectionDecisions.values()].filter(Boolean).length;
                const removed = collectionDecisions.size - added;
                const message = rpLinkChangeMessage('collections', added, removed);
                if (message) showToast(message);
            }
        }
    );

    refreshResults();
}

function openNoteCollectionsModal(
    noteId, bulkAction = null
)
{
    const bulk = Array.isArray(noteId);
    const notes = bulk ? resolveNotesBulkAction(bulkAction) : [getNote(noteId, { includeArchived: true })];
    if (!notes?.length || !notes[0]) return;
    const picker = { bulkAction, bulk, notes };
    createNoteCollectionsPickerState(picker);
    createNoteCollectionsPickerResults(picker);
    openNoteCollectionsPickerMarkup(picker);

    const modal =
        modalBackdrop.querySelector(
            '.note-collection-picker-modal'
        );

    if (!modal)
    {
        return;
    }
    Object.assign(picker, { modal });
    findNoteCollectionsPickerElements(picker);
    bindNoteCollectionsPickerInputs(picker);
    bindNoteCollectionsPickerSubmitAndChange(picker);
    bindNoteCollectionsPickerClicks(picker);
}

function addNotesPlaceIdsFromRecord(
    record,
    target
)
{
    if (
        !record
        || !target
    )
    {
        return;
    }

    [
        record.placeId,
        record.birthPlaceId,
        record.deathPlaceId
    ]
        .filter(Boolean)
        .forEach(placeId =>
            target.add(placeId)
        );

    if (
        Array.isArray(
            record.placeIds
        )
    )
    {
        record.placeIds
            .filter(Boolean)
            .forEach(placeId =>
                target.add(placeId)
            );
    }
}

function notesSuggestedPlaceIds(
    note
)
{
    const placeIds =
        new Set();

    if (!note)
    {
        return placeIds;
    }

    (
        note.linkedPersonIds || []
    )
        .map(personId =>
            noteEntityById(
                'person',
                personId,
                note.projectId
            )
        )
        .filter(Boolean)
        .forEach(person =>
        {
            addNotesPlaceIdsFromRecord(
                person,
                placeIds
            );

            addNotesPlaceIdsFromRecord(
                person.birth,
                placeIds
            );

            addNotesPlaceIdsFromRecord(
                person.death,
                placeIds
            );

            (
                person.events || []
            ).forEach(event =>
                addNotesPlaceIdsFromRecord(
                    event,
                    placeIds
                )
            );

            (
                person.attributes || []
            ).forEach(attribute =>
                addNotesPlaceIdsFromRecord(
                    attribute,
                    placeIds
                )
            );
        });

    (
        note.linkedEventIds || []
    )
        .map(eventId =>
            noteEntityById(
                'event',
                eventId,
                note.projectId
            )
        )
        .filter(Boolean)
        .forEach(event =>
            addNotesPlaceIdsFromRecord(
                event,
                placeIds
            )
        );

    getPhotosForNote(
        note.id,
        {
            projectId:
            note.projectId
        }
    ).forEach(photo =>
        addNotesPlaceIdsFromRecord(
            photo,
            placeIds
        )
    );

    [
        [
            'source',
            noteEntityLinkedIds(
                note,
                'source'
            )
        ],
        [
            'archiveFile',
            note.linkedArchiveFileIds
        ]
    ].forEach(
        (
            [
                type,
                recordIds
            ]
        ) =>
        {
            (
                recordIds || []
            )
                .map(recordId =>
                    noteEntityById(
                        type,
                        recordId,
                        note.projectId
                    )
                )
                .filter(Boolean)
                .forEach(record =>
                    addNotesPlaceIdsFromRecord(
                        record,
                        placeIds
                    )
                );
        }
    );

    return placeIds;
}

function setArchiveFileConnectionIds(
    fileId,
    entityType,
    nextIds
)
{
    const file =
        archiveFileById(
            fileId
        );

    if (!file)
    {
        return false;
    }

    if (
        ![
            'person',
            'event',
            'note',
            'source',
            'place'
        ].includes(entityType)
    )
    {
        return false;
    }

    const currentIds =
        new Set(
            archiveConnectionIds(
                'file',
                file.id,
                entityType
            )
        );

    const normalizedNextIdList =
        archiveUniqueIds(
            nextIds
        );

    const nextRecords =
        normalizedNextIdList.map(id =>
            archiveConnectionRecord(
                entityType,
                id
            )
        );

    if (
        nextRecords.some(record =>
            !record
          || (
              file.projectId
            && record.projectId
            && file.projectId
              !== record.projectId
          )
        )
    )
    {
        return false;
    }

    const normalizedNextIds =
        new Set(
            normalizedNextIdList
        );

    if (
        entityType === 'place'
        && normalizedNextIds.size > 1
    )
    {
        return false;
    }

    const writes = [
        ...[...currentIds]
            .filter(recordId =>
                !normalizedNextIds.has(
                    recordId
                )
            )
            .map(recordId => ({
                ownerType: 'file',
                ownerId: file.id,
                entityType,
                entityId: recordId,
                shouldLink: false
            })),

        ...[...normalizedNextIds]
            .filter(recordId =>
                !currentIds.has(
                    recordId
                )
            )
            .map(recordId => ({
                ownerType: 'file',
                ownerId: file.id,
                entityType,
                entityId: recordId,
                shouldLink: true
            }))
    ];

    const changes = new Map();
    const committed =
        archiveSetConnectionsAtomically(
            writes, changes
        );

    if (!committed.ok)
    {
        return false;
    }

    const savedIds =
        new Set(
            archiveConnectionIds(
                'file',
                file.id,
                entityType
            )
        );

    const saved =
        savedIds.size === normalizedNextIds.size
        && [...normalizedNextIds].every(id => savedIds.has(id));

    if (saved && entityType === 'person'
        && Object.keys(file.personRegions || {}).some(id => !savedIds.has(id)))
    {
        file.personRegions = Object.fromEntries(
            Object.entries(file.personRegions).filter(([personId]) => savedIds.has(personId))
        );
        recordProjectMutation(changes, file.projectId, 'archive');
    }
    markPrototypeProjectsEdited(changes, { placeReferences: entityType === 'place' });

    return saved;
}

function archiveFileSuggestedPersonIds(
    file
)
{
    if (!file)
    {
        return [];
    }

    const eventPersonIds =
        (
            file.linkedEventIds
          || []
        ).flatMap(eventId =>
        {
            const event =
                archiveConnectionRecord(
                    'event',
                    eventId
                );

            return placeInspectorEventOwnerIds(
                event
            );
        });

    const sourcePersonIds =
        sourceIdsForTarget(
            'file',
            file.id,
            file.projectId
        ).flatMap(sourceId =>
            sourceTargetIds(
                sourceId,
                'person',
                file.projectId
            )
        );

    return archiveUniqueIds([
        ...eventPersonIds,
        ...sourcePersonIds
    ]);
}

