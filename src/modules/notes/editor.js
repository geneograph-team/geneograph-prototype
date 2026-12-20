function openCentralNoteInEditor(noteId)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Notes')) return openCentralNoteInEditorWithDiagnosticsBody(noteId);
    return appPerf.run('Notes', 'selection', () => openCentralNoteInEditorWithDiagnosticsBody(noteId));
}

function openCentralNoteInEditorWithDiagnosticsBody(
    noteId
)
{
    openCentralNoteFromContext(
        noteId
    );
}

function openNoteLinkedEntity(
    type,
    id
)
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const record =
        noteEntityById(
            type,
            id,
            note.projectId
        );

    if (!record)
    {
        return;
    }

    openNoteEntity(
        type,
        record,
        { linkedPersonIds: note.linkedPersonIds || [] }
    );
}

function bindNotesSidebarControls(
    root
)
{
    root
        .querySelector(
            '#notesAddCollection'
        )
        ?.addEventListener(
            'click',
            openNewCollectionModal
        );

    root
        .querySelectorAll(
            '[data-notes-view]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    clearNotesContext();

                    state.notesView =
                        button.dataset.notesView;

                    state.notesActiveCollectionId =
                        null;

                    state.selectedNoteId =
                        null;

                    state.notesRightCollapsed =
                        true;

                    state.notesMobilePane =
                        'browser';

                    renderNotes();
                }
            );
        });

    root
        .querySelectorAll(
            '[data-notes-collection]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    clearNotesContext();

                    state.notesView =
                        'collection';

                    state.notesActiveCollectionId =
                        button.dataset
                            .notesCollection;

                    state.selectedNoteId =
                        null;

                    state.notesRightCollapsed =
                        true;

                    state.notesMobilePane =
                        'browser';

                    renderNotes();
                }
            );
        });

    root
        .querySelectorAll(
            '[data-notes-collection-menu]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openNotesCollectionMenu(
                        button.dataset
                            .notesCollectionMenu,
                        button
                    );
                }
            );
        });

    root
        .querySelector(
            '[data-notes-tip]'
        )
        ?.addEventListener(
            'click',
            () =>
                showToast(
                    notesText('tip.toast')
                )
        );
}

function touchNote(
    note,
    {
        refreshPreview = true, bodyOnly = false, domains = ['notes'], placeReferences = false, recordActivity = true, notify = true
    } = {}
)
{
    if (!note)
    {
        return null;
    }

    note.updatedAt =
        new Date().toISOString();
    if (recordActivity && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: note.projectId,
            category: 'note',
            action: 'updated',
            module: 'Notes',
            targetId: note.id,
            targetType: 'note',
            label: note.title || 'Untitled note',
            labelKey: note.title ? '' : 'untitledNote'
        });
    }
    if (notify) markPrototypeSessionEdited(note.projectId, domains, { placeReferences });

    if (refreshPreview)
    {
        refreshNoteBrowserRow(note, { bodyOnly });
    }

    if (state.activeModule === 'Notes' && selectedNote() === note)
    {
        clearTimeout(touchNote.savedTimer);
        const pending = { note };
        touchNote.pendingSave = pending;
        setNotesSaveStatus('Saving');
        touchNote.savedTimer = setTimeout(() =>
        {
            if (touchNote.pendingSave !== pending) return;
            touchNote.pendingSave = null;
            touchNote.savedTimer = null;
            if (state.activeModule === 'Notes' && selectedNote() === note)
                setNotesSaveStatus('Saved');
        }, 450);
    }

    return note;
}


// Notes edits are committed immediately; the timer is only visual feedback.
// The status is a stable code ('Saving', 'Saved', 'Error'); the label is localized.
function notesSaveStatusFor(note)
{
    return note && touchNote.pendingSave?.note === note ? 'Saving' : 'Saved';
}

function notesSaveStatusLabel(status)
{
    return notesText(`saveStatus.${String(status || 'Saved').toLowerCase()}`);
}

function setNotesSaveStatus(
    status
)
{
    state.notesSaveStatus =
        status;

    const element =
        main.querySelector(
            '#notesSaveStatus'
        );

    if (!element)
    {
        return;
    }

    element.textContent =
        notesSaveStatusLabel(status);

    element.classList.toggle(
        'saving',
        status === 'Saving'
    );

    element.classList.toggle(
        'error',
        status === 'Error'
    );
}

function autoSizeNoteBody(
    textarea
)
{
    if (!textarea)
    {
        return;
    }

    textarea.style.height =
        'auto';

    const minimumHeight =
        Number.parseFloat(
            getComputedStyle(
                textarea
            ).minHeight
        ) || 160;

    textarea.style.height =
        `${Math.max(
            minimumHeight,
            textarea.scrollHeight
        )}px`;
}

function refreshNoteBrowserRow(
    note, { bodyOnly = false } = {}
)
{
    const row =
        main.querySelector(
            `[data-note-id="${
                CSS.escape(note.id)
            }"]`
        );

    if (!row)
    {
        return;
    }

    const title =
        row.querySelector(
            '.notes-row-title'
        );

    const excerpt =
        row.querySelector(
            '.notes-row-excerpt'
        );

    const metadata =
        row.querySelector(
            '.notes-row-metadata'
        );

    if (title)
    {
        title.textContent =
            noteDisplayTitle(note);

        title.title =
            title.textContent;
    }

    if (excerpt)
    {
        excerpt.outerHTML =
            noteExcerptMarkup(note, NOTES_ROW_EXCERPT_LENGTH, 'notes-row-excerpt');
    }

    if (metadata)
    {
        const value =
            noteBrowserMetadata(
                note
            );

        metadata.textContent =
            value;

        metadata.title =
            value;
    }

    if (bodyOnly) return;

    const collections = row.querySelector('.notes-row-collections');
    const favorite = row.querySelector('[data-note-favorite]');
    const menu = row.querySelector('[data-note-menu]');

    if (collections)
    {
        collections.innerHTML =
            renderNoteBrowserCollectionChips(
                note
            );
    }


    if (favorite)
    {
        favorite.classList.toggle(
            'active',
            note.favorite
        );

        favorite.setAttribute(
            'aria-pressed',
            String(note.favorite)
        );

        favorite.setAttribute(
            'aria-label',
            notesText(note.favorite ? 'actions.unfavoriteNamed' : 'actions.favoriteNamed', { title: noteDisplayTitle(note) })
        );

        favorite.setAttribute(
            'title',
            notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite')
        );
    }

    if (menu)
    {
        menu.setAttribute(
            'aria-label',
            notesText('actions.moreFor', { title: noteDisplayTitle(note) })
        );
    }
}

function captureNotesInteractionState()
{
    const editor =
        main.querySelector(
            '.notes-right-pane'
        );

    const browser =
        notesBrowserScroller();

    const richTextInstance =
        notesRichTextRuntime
            .instance;

    const richTextRange =
        richTextInstance
        && notesRichTextRuntime
            .noteId
        && richTextInstance.hasFocus()
            ? richTextInstance
                .getSelection()
            : null;

    const richText =
        richTextRange
            ? {
                noteId:
                notesRichTextRuntime
                    .noteId,

                index:
                richTextRange.index,

                length:
                richTextRange.length,

                hadFocus:
                true
            }
            : null;

    const active =
        document.activeElement;

    const activeIsRichText =
        Boolean(
            richTextInstance
          && active
          && (
              active
              === richTextInstance.root
            || richTextInstance.root
                .contains(active)
          )
        );

    const focus =
        !activeIsRichText
        && active
        && main.contains(active)
            ? {
                id:
                active.id || '',

                checklistText:
                active.dataset
                    ?.noteChecklistText
                || '',

                selectionStart:
                typeof active.selectionStart
                  === 'number'
                    ? active.selectionStart
                    : null,

                selectionEnd:
                typeof active.selectionEnd
                  === 'number'
                    ? active.selectionEnd
                    : null
            }
            : null;

    return {
        editorScrollTop:
          editor?.scrollTop || 0,

        browserScrollTop:
          browser?.scrollTop || 0,

        richText,
        focus
    };
}

function restoreNotesInteractionState(
    snapshot,
    {
        focusSelector = '',
        select = false
    } = {}
)
{
    const editor =
        main.querySelector(
            '.notes-right-pane'
        );

    const browser =
        notesBrowserScroller();

    const editorScrollTop =
        snapshot?.editorScrollTop
        || 0;

    if (editor)
    {
        editor.scrollTop =
            editorScrollTop;
    }

    if (browser)
    {
        browser.scrollTop =
            snapshot?.browserScrollTop
          || 0;
        syncNotesListWindow();
    }

    let explicitTarget =
        focusSelector
            ? main.querySelector(
                focusSelector
            )
            : null;
    // An action taken from the bulk bar's More menu returns there.
    if (explicitTarget?.id.startsWith('notesBulk-') && !explicitTarget.closest('[hidden]')
        && !explicitTarget.getClientRects().length)
        explicitTarget = main.querySelector('#notesBulk-more');

    if (explicitTarget && !explicitTarget.closest('[hidden]'))
    {
        explicitTarget.focus({
            preventScroll: true
        });

        if (
            select
          && typeof explicitTarget.select
            === 'function'
        )
        {
            explicitTarget.select();
        }

        if (editor)
        {
            editor.scrollTop =
                editorScrollTop;
        }

        return;
    }

    const richText =
        snapshot?.richText;

    const richTextInstance =
        notesRichTextRuntime
            .instance;

    if (
        richText?.hadFocus
        && richTextInstance
        && richText.noteId
          === notesRichTextRuntime
              .noteId
    )
    {
        const documentLength =
            Math.max(
                1,
                richTextInstance
                    .getLength()
            );

        const maximumIndex =
            Math.max(
                0,
                documentLength - 1
            );

        const index =
            Math.max(
                0,
                Math.min(
                    Number(
                        richText.index
                    ) || 0,
                    maximumIndex
                )
            );

        const length =
            Math.max(
                0,
                Math.min(
                    Number(
                        richText.length
                    ) || 0,
                    maximumIndex - index
                )
            );

        richTextInstance.focus({
            preventScroll: true
        });

        richTextInstance.setSelection(
            index,
            length,
            'silent'
        );

        if (editor)
        {
            editor.scrollTop =
                editorScrollTop;
        }

        return;
    }

    let target =
        null;

    if (snapshot?.focus)
    {
        if (snapshot.focus.id)
        {
            target =
                main.querySelector(
                    `#${CSS.escape(
                        snapshot.focus.id
                    )}`
                );
        }
        else if (
            snapshot.focus
                .checklistText
        )
        {
            target =
                main.querySelector(
                    `[data-note-checklist-text="${
                        CSS.escape(
                            snapshot.focus
                                .checklistText
                        )
                    }"]`
                );
        }
    }

    if (snapshot?.focus?.id?.startsWith('notesBulk-') && (!target || target.closest('[hidden]')))
        target = main.querySelector('[data-note-bulk]') || main.querySelector('#notesSearch');
    if (!target) return;

    target.focus({
        preventScroll: true
    });

    if (
        select
        && typeof target.select
          === 'function'
    )
    {
        target.select();
    }
    else if (
        snapshot?.focus
        && typeof target.setSelectionRange
          === 'function'
        && snapshot.focus
            .selectionStart !== null
    )
    {
        target.setSelectionRange(
            snapshot.focus.selectionStart,
            snapshot.focus.selectionEnd
        );
    }

    if (editor)
    {
        editor.scrollTop =
            editorScrollTop;
    }
}

function renderNotesPreservingInteraction(
    options = {}
)
{
    const snapshot =
        captureNotesInteractionState();
    const mobileBrowser =
        window.matchMedia(`(max-width: ${BREAKPOINTS.tablet}px)`).matches
            ? main.querySelector('.notes-browser-pane')
            : null;
    const browserKey = [
        currentProjectId(),
        state.notesView,
        state.notesActiveCollectionId || '',
        state.notesSearch
    ].join('|');
    const editor =
        main.querySelector('.notes-right-pane');
    const noteId =
        state.selectedNoteId;

    if (editor?.getClientRects().length && noteId)
    {
        notesEditorScrollMemory = {
            noteId,
            top: snapshot.editorScrollTop
        };
    }
    else if (noteId && notesEditorScrollMemory?.noteId === noteId)
    {
        snapshot.editorScrollTop =
            notesEditorScrollMemory.top;
    }

    if (mobileBrowser?.getClientRects().length)
    {
        notesBrowserScrollMemory = {
            key: browserKey,
            top: snapshot.browserScrollTop
        };
    }
    else if (mobileBrowser && notesBrowserScrollMemory?.key === browserKey)
    {
        snapshot.browserScrollTop =
            notesBrowserScrollMemory.top;
    }

    notesListWindow.keepStart = true;
    try { renderNotes(); }
    finally { notesListWindow.keepStart = false; }

    const renderedResults = main.querySelector('.notes-browser-scroll');
    requestAnimationFrame(() =>
    {
        if (state.activeModule === 'Notes' && main.querySelector('.notes-browser-scroll') === renderedResults)
            restoreNotesInteractionState(snapshot, options);
    });
}

function updateRelatedNoteLinks(
    noteId,
    relatedIds
)
{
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
        return null;
    }

    const validIds =
        normalizeCentralNoteIdArray(
            relatedIds
        ).filter(id =>
        {
            const related =
                getNote(
                    id,
                    {
                        projectId:
                  note.projectId,

                        includeArchived:
                  true
                    }
                );

            return Boolean(
                related
            && related.id !== note.id
            );
        });

    const previousIds =
        normalizeCentralNoteIdArray(
            note.relatedNoteIds || []
        );

    const previous =
        new Set(
            previousIds
        );

    const next =
        new Set(validIds);

    const ownChanged =
        previousIds.length !== validIds.length
        || previousIds.some((id, index) => id !== validIds[index]);
    let counterpartChanged = false;

    previous.forEach(id =>
    {
        if (next.has(id))
        {
            return;
        }

        const related =
            getNote(
                id,
                {
                    projectId:
                note.projectId,

                    includeArchived:
                true
                }
            );

        if (related && (related.relatedNoteIds || []).includes(note.id))
        {
            related.relatedNoteIds =
                related.relatedNoteIds
                    .filter(
                        itemId =>
                            itemId !== note.id
                    );

            counterpartChanged = true;
            touchNote(
                related,
                {
                    refreshPreview: false,
                    notify: false
                }
            );
        }
    });

    next.forEach(id =>
    {
        const related =
            getNote(
                id,
                {
                    projectId:
                note.projectId,

                    includeArchived:
                true
                }
            );

        if (
            related
          && !(related.relatedNoteIds || [])
              .includes(note.id)
        )
        {
            related.relatedNoteIds = [
                ...(related.relatedNoteIds || []),
                note.id
            ];

            related.relatedNoteIds =
                normalizeCentralNoteIdArray(
                    related.relatedNoteIds
                );

            counterpartChanged = true;
            touchNote(
                related,
                {
                    refreshPreview: false,
                    notify: false
                }
            );
        }
    });

    // Touch the owner only when its own list changed; repaired backlinks alone
    // commit as one notes edit.
    if (ownChanged)
    {
        note.relatedNoteIds =
            validIds;

        touchNote(note);
    }
    else if (counterpartChanged)
    {
        markPrototypeSessionEdited(note.projectId, ['notes'], { placeReferences: false });
    }

    return note;
}

function duplicateCentralNote(
    noteId, { projectId = currentProjectId(), batch = false } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived:
              true
            }
        );

    if (!note)
    {
        return null;
    }

    const now =
        new Date().toISOString();

    const copiedSourceIds =
        noteEntityLinkedIds(
            note,
            'source'
        );

    const copy =
        normalizeCentralNoteRecord({
            ...note,

            id:
            createRuntimeId(
                'note'
            ),

            // A copy is a new authored note, so it keeps the text as displayed now (#734):
            // translated sample title, body and checklist, otherwise the stored values.
            title:
            notesText('duplicateTitle', {
                title: localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
            }),

            body:
            localizedNoteBodyText(note.body, note.projectId, note),

            bodyDelta:
            cloneRichTextDelta(
                localizedNoteBodyDelta(note.bodyDelta, note.projectId, note)
            ),

            bodyFormat:
            note.bodyDelta
                ? 'quill-delta-v1'
                : '',

            collectionIds: [
                ...note.collectionIds
            ],

            favorite:
            false,

            archived:
            false,

            checklist:
            note.checklist.map(
                item => ({
                    ...item,

                    text: noteChecklistItemDisplayText(note, item),

                    id:
                  createRuntimeId(
                      'note-check'
                  )
                })
            ),

            linkedPersonIds: [
                ...note.linkedPersonIds
            ],

            linkedPlaceIds: [
                ...note.linkedPlaceIds
            ],

            linkedEventIds: [
                ...note.linkedEventIds
            ],

            linkedPhotoIds: [
                ...note.linkedPhotoIds
            ],

            linkedArchiveFileIds: [
                ...note.linkedArchiveFileIds
            ],

            relatedNoteIds:
            [],

            createdAt:
            now,

            updatedAt:
            now
        });

    sampleData.notes.unshift(
        copy
    );
    setNoteEntityLinks(
        copy.id,
        'source',
        copiedSourceIds,
        {
            projectId:
            copy.projectId,

            touchUpdatedAt:
            false
        }
    );
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: copy.projectId,
            category: 'note',
            action: 'created',
            module: 'Notes',
            targetId: copy.id,
            targetType: 'note',
            label: copy.title || 'Untitled note',
            labelKey: copy.title ? '' : 'untitledNote'
        });
    }
    if (batch) return copy;
    markPrototypeSessionEdited(copy.projectId, copiedSourceIds.length ? ['notes', 'sources'] : ['notes'],
        { placeReferences: copy.linkedPlaceIds.length > 0 });

    state.notesView =
        'all';

    state.notesActiveCollectionId =
        null;

    state.selectedNoteId =
        copy.id;

    state.notesRightCollapsed =
        false;

    state.notesMobilePane =
        'editor';

    state.notesSaveStatus =
        'Saved';

    return copy;
}

// Transient selection is independent of the note open in the editor.
const notesBulkSelection = { context: '', generation: 0, ids: new Set(), order: [], anchor: null };

function notesBulkContext()
{
    const context = state.notesContext;
    return JSON.stringify([currentProjectId(), state.notesView, state.notesActiveCollectionId || '',
        context?.type || '', context?.id || '']);
}

function clearNotesBulkSelection()
{
    notesBulkSelection.context = '';
    notesBulkSelection.generation++;
    notesBulkSelection.ids.clear();
    notesBulkSelection.order = [];
    notesBulkSelection.anchor = null;
}

function reconcileNotesBulkSelection(list)
{
    const context = notesBulkContext();
    if (notesBulkSelection.context !== context) clearNotesBulkSelection();
    notesBulkSelection.context = context;
    notesBulkSelection.order = list.filter(note => !note.person).map(note => note.id);
    const visible = new Set(notesBulkSelection.order);
    for (const id of notesBulkSelection.ids)
        if (!visible.has(id)) notesBulkSelection.ids.delete(id);
    if (!visible.has(notesBulkSelection.anchor)) notesBulkSelection.anchor = null;
}

function toggleNotesBulkSelection(id, checked, range = false)
{
    const order = notesBulkSelection.order;
    const index = order.indexOf(id);
    if (index < 0) return;
    const anchor = order.indexOf(notesBulkSelection.anchor);
    const ids = range && anchor >= 0
        ? order.slice(Math.min(index, anchor), Math.max(index, anchor) + 1) : [id];
    for (const item of ids)
        if (checked) notesBulkSelection.ids.add(item);
        else notesBulkSelection.ids.delete(item);
    notesBulkSelection.anchor = id;
}

function selectAllNotesBulk(checked)
{
    notesBulkSelection.ids = new Set(checked ? notesBulkSelection.order : []);
    notesBulkSelection.anchor = null;
}

function captureNotesBulkAction()
{
    return { projectId: currentProjectId(), context: notesBulkContext(), generation: notesBulkSelection.generation,
        ids: notesBulkSelection.order.filter(id => notesBulkSelection.ids.has(id)) };
}

// Reject a stale action as a whole rather than mutating a newly hidden subset.
function resolveNotesBulkAction(action)
{
    if (!action?.projectId || state.activeModule !== 'Notes' ||
        currentProjectId() !== action.projectId || notesBulkContext() !== action.context ||
        notesBulkSelection.generation !== action.generation || !action.ids.length) return null;
    const visible = new Map(filteredNotes().map(note => [note.id, note]));
    const notes = [...new Set(action.ids)].map(id => visible.get(id));
    return notes.length && notes.every(note => note?.projectId === action.projectId) ? notes : null;
}

function notesBulkUnavailable()
{
    showToast(notesText('bulk.unavailable'));
}

function notesBulkCountText(count)
{
    return notesText('bulk.selected', { count });
}

// Bulk actions replace the search/filter/sort row while notes are selected (#661). Every action
// is its own button; labels fold to icons (with an accessible name) as the module toolbar's do.
// When the icons do not fit either, all but Delete and Clear move into a More menu.
const NOTES_BULK_ACTIONS = [['favorite', 'star', 'favoriteAdd'], ['collection', 'folder'], ['archive', 'archive', 'archiveAdd'],
    ['duplicate', 'copy'], ['canvas', 'whiteboard'], ['delete', 'trash'], ['clear', 'close']];

function renderNotesBulkBar()
{
    const button = ([action, artwork, labelKey = action]) =>
        renderBulkToolbarAction({
            attribute: 'id="notesBulk-' + action + '" data-notes-bulk-action="' + action + '"',
            artwork: icon[artwork], label: notesText('bulk.actions.' + labelKey), destructive: action === 'delete'
        });
    const moreLabel = escapeHtml(notesText('bulk.actions.more'));
    const more = '<button class="button secondary" type="button" id="notesBulk-more" aria-haspopup="menu" aria-expanded="false" aria-label="' +
        moreLabel + '" title="' + moreLabel + '">' + icon.more + '</button>';
    const fixed = ['delete', 'clear'];
    return '<div class="module-toolbar bulk-toolbar notes-bulk-bar" role="group" aria-label="' + escapeHtml(i18nT('shared:bulk.actionsLabel')) +
        '" data-notes-bulk-bar' + (notesBulkSelection.ids.size ? '' : ' hidden') +
        '><div class="notes-bulk-lead"><label class="checkbox-row notes-bulk-checkbox"><input type="checkbox" data-notes-bulk-all aria-label="' +
        escapeHtml(notesText('bulk.selectAll')) + '"></label><strong class="bulk-toolbar-summary" data-notes-bulk-count role="status">' +
        escapeHtml(notesBulkCountText(notesBulkSelection.ids.size)) + '</strong></div><div class="bulk-toolbar-actions">' +
        NOTES_BULK_ACTIONS.filter(([action]) => !fixed.includes(action)).map(button).join('') + more +
        NOTES_BULK_ACTIONS.filter(([action]) => fixed.includes(action)).map(button).join('') + '</div></div>';
}

// Lists the actions the bar has no room for, with the labels their buttons carry now.
function openNotesBulkMoreMenu(bar, anchor)
{
    const wasOpen = anchor.getAttribute('aria-expanded') === 'true' && Boolean(document.getElementById('projectMenu'));
    closeMenu();
    if (wasOpen) return;
    const items = NOTES_BULK_ACTIONS.map(([action, artwork]) => ({ action, artwork, button: bar.querySelector('#notesBulk-' + action) }))
        .filter(({ button }) => button && !button.getClientRects().length)
        .map(({ action, artwork, button }) => ({ action, icon: icon[artwork], text: button.title }));
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover app-action-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', anchor.title);
    menu.innerHTML = renderActionMenuGroups([{ items }], 'data-notes-bulk-choice');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);
    menu.addEventListener('click', event =>
    {
        const choice = event.target.closest('[data-notes-bulk-choice]')?.dataset.notesBulkChoice;
        if (!choice) return;
        closeMenu();
        openNotesBulkAction(choice, anchor);
    });
    bindMenuLifecycle(anchor);
}

// Favourite and Archive are direct toggles (#733): set the flag on the notes that lack it, or
// clear it from all when every selected note already has it.
function notesBulkToggleOperation(kind, notes)
{
    const field = kind === 'favorite' ? 'favorite' : 'archived';
    const missing = notes.filter(note => !note[field]).length;
    return { operation: kind + (missing ? '-add' : '-remove'), count: missing || notes.length, on: !missing };
}

function syncNotesBulkToggleButtons(bar)
{
    const notes = [...notesBulkSelection.ids].map(id => getNote(id, { includeArchived: true })).filter(Boolean);
    if (!notes.length) return;
    const setLabel = (button, label) =>
    {
        button.setAttribute('aria-label', label);
        button.title = label;
        const text = button.querySelector?.('.module-toolbar-label');
        if (text) text.textContent = label;
    };
    ['favorite', 'archive'].forEach(kind =>
    {
        const button = bar.querySelector('#notesBulk-' + kind);
        if (!button) return;
        const { on } = notesBulkToggleOperation(kind, notes);
        setLabel(button, notesText('bulk.actions.' + kind + (on ? 'Remove' : 'Add')));
        button.setAttribute('aria-pressed', String(on));
    });
}

function syncNotesBulkControls(root = main)
{
    const bar = root.querySelector('[data-notes-bulk-bar]');
    if (!bar) return;
    const count = notesBulkSelection.ids.size;
    syncNotesBulkToggleButtons(bar);
    root.querySelector('.notes-browser-pane')?.classList.toggle('has-bulk-selection', count > 0);
    bar.hidden = !count;
    bar.querySelector('[data-notes-bulk-count]').textContent = notesBulkCountText(count);
    if (count) fitModuleToolbar(bar);
    const all = bar.querySelector('[data-notes-bulk-all]');
    all.checked = count > 0 && count === notesBulkSelection.order.length;
    all.indeterminate = count > 0 && !all.checked;
    root.querySelectorAll('[data-note-bulk]').forEach(input =>
    {
        const checked = notesBulkSelection.ids.has(input.dataset.noteBulk);
        input.checked = checked;
        input.closest('.notes-row')?.classList.toggle('bulk-selected', checked);
    });
}

// The selected notes of a long list may be scrolled out of the page.
function firstNotesBulkCheckbox(pane)
{
    return pane.querySelector('[data-note-bulk]:checked') || pane.querySelector('[data-note-bulk]');
}

function bindNotesBulkControls(root = main)
{
    const pane = root.querySelector('.notes-browser-pane');
    if (!pane) return;
    const bar = pane.querySelector('[data-notes-bulk-bar]');
    if (!bar) return;
    bar.querySelector('[data-notes-bulk-all]').addEventListener('change', event =>
    {
        const previous = pane.querySelector('[data-note-bulk]');
        selectAllNotesBulk(event.target.checked);
        syncNotesBulkControls(root);
        if (!notesBulkSelection.ids.size) previous?.focus({ preventScroll: true });
    });
    bar.querySelector('#notesBulk-more').addEventListener('click', event => openNotesBulkMoreMenu(bar, event.currentTarget));
    bar.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-notes-bulk-action]');
        if (!button) return;
        if (button.dataset.notesBulkAction === 'clear')
        {
            const previous = firstNotesBulkCheckbox(pane);
            selectAllNotesBulk(false);
            syncNotesBulkControls(root);
            previous?.focus({ preventScroll: true });
        }
        else openNotesBulkAction(button.dataset.notesBulkAction, button);
    });
    pane.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape' || !notesBulkSelection.ids.size || event.defaultPrevented ||
            modalBackdrop.classList.contains('open') || document.getElementById('projectMenu') ||
            event.target.matches('input:not([type=checkbox]), textarea, select, [contenteditable]')) return;
        const previous = firstNotesBulkCheckbox(pane);
        const focusWasInBar = bar.contains(document.activeElement);
        selectAllNotesBulk(false);
        syncNotesBulkControls(root);
        if (focusWasInBar) previous?.focus({ preventScroll: true });
        event.preventDefault();
        event.stopPropagation();
    });
    syncNotesBulkControls(root);
}

function openNotesBulkAction(kind, anchor)
{
    const action = captureNotesBulkAction();
    const notes = resolveNotesBulkAction(action);
    if (!notes) return notesBulkUnavailable();
    closeMenu();
    if (kind === 'collection') return openNoteCollectionsModal(action.ids, action);
    if (kind === 'favorite' || kind === 'archive')
        return applyNotesBulkAction(action, notesBulkToggleOperation(kind, notes).operation, '#notesBulk-' + kind);
    if (kind === 'delete') return openNotesBulkDeleteConfirm(action);
    if (kind === 'canvas') return openGeneographBoardChooser(geneoNoteTransferItems(notes.map(note => note.id)));
    if (kind === 'duplicate') return applyNotesBulkAction(action, 'duplicate', '#notesBulk-duplicate');
}

function applyNotesBulkAction(action, operation, focusSelector = '#notesBulk-duplicate')
{
    const notes = resolveNotesBulkAction(action);
    if (!notes) return notesBulkUnavailable();
    let changed = 0;
    let domains = ['notes'];
    let placeReferences = false;
    const timestamp = new Date().toISOString();
    if (operation === 'duplicate')
    {
        for (const note of notes)
        {
            const copy = duplicateCentralNote(note.id, { projectId: action.projectId, batch: true });
            if (!copy) continue;
            changed++;
            placeReferences ||= copy.linkedPlaceIds.length > 0;
        }
        domains = ['notes', 'sources'];
    }
    else
    {
        const fields = { 'favorite-add': ['favorite', true], 'favorite-remove': ['favorite', false],
            'archive-add': ['archived', true], 'archive-remove': ['archived', false] };
        const field = fields[operation];
        if (!field) return;
        for (const note of notes)
        {
            if (note[field[0]] === field[1]) continue;
            note[field[0]] = field[1];
            note.updatedAt = timestamp;
            changed++;
        }
    }
    if (changed)
    {
        markPrototypeSessionEdited(action.projectId, domains, { placeReferences });
        renderNotesPreservingInteraction({ focusSelector });
    }
    showToast(notesText('bulk.affected', { count: changed }));
}

function openNotesBulkDeleteConfirm(action)
{
    const notes = resolveNotesBulkAction(action);
    if (!notes) return notesBulkUnavailable();
    const count = notes.length;
    openModal('<div class="modal modal-sheet" role="dialog" aria-modal="true" aria-labelledby="notesBulkDeleteTitle">' +
        '<div class="modal-header"><div><h2 id="notesBulkDeleteTitle">' +
        escapeHtml(count === 1 ? notesText('delete.title') : notesText('bulk.deleteTitle', { count })) + '</h2></div>' +
        '<button class="close-button" type="button" data-close aria-label="' + escapeHtml(i18nT('common:actions.close')) + '">' + icon.close + '</button></div>' +
        '<div class="modal-body">' + renderDeleteWarning('<span>' + escapeHtml(notesText('bulk.deleteBody')) + '</span>' +
        notesDeleteBoardCopiesMarkup(notes.map(note => note.id), action.projectId)) + '</div>' +
        '<div class="modal-footer"><button type="button" class="button secondary" data-close data-modal-initial-focus>' +
        escapeHtml(i18nT('common:actions.cancel')) + '</button><button type="button" class="button danger" data-notes-bulk-delete-confirm>' +
        escapeHtml(i18nT('common:delete.confirm')) + '</button></div></div>');
    modalBackdrop.querySelector('[data-notes-bulk-delete-confirm]')?.addEventListener('click', () =>
    {
        const current = resolveNotesBulkAction(action);
        if (!current) return notesBulkUnavailable();
        const deleted = deleteNotesRecords(current.map(note => note.id), action.projectId);
        closeModal();
        renderNotesPreservingInteraction({ focusSelector: '#notesSearch' });
        showToast(notesText('bulk.deleted', { count: deleted }));
    });
}

function bindNotesBrowserControls()
{
    bindNotesBulkControls();
    bindSearchInput(
        main,
        '#notesSearch',
        'notesSearch',
        renderNotes
    );

    main
        .querySelector(
            '[data-clear-notes-context-filter]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                clearNotesContext();
                state.selectedNoteId =
                    null;
                state.notesRightCollapsed =
                    true;
                state.notesMobilePane =
                    'browser';
                renderNotes();
            }
        );

    main
        .querySelector(
            '#notesFilterButton'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                event.stopPropagation();
                openNotesFilterModal(
                    event.currentTarget
                );
            }
        );
    bindAppSortControl(main, {
        id: 'notesSort',
        options: APP_SORT_OPTIONS.notes,
        getField: () => state.notesSort,
        getDirection: () =>
            state.notesSortDirection,

        onChange: ({
            field,
            direction
        }) =>
        {
            state.notesSort = field;
            state.notesSortDirection =
                direction;

            renderNotes();
        }
    });
    main
        .querySelectorAll(
            '[data-clear-notes-filter]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const key = button.dataset.clearNotesFilter;
                    const value = button.dataset.clearNotesFilterValue;
                    const definition = notesFilterSchema.find(item => item.key === key);
                    if (!definition) return;
                    const filters = notesFiltersWithDefaults();
                    filters[key] = definition.multiple && value
                        ? filters[key].filter(item => item !== value)
                        : cloneSharedFilterValues([definition], {})[key];
                    state.notesFilters = filters;
                    renderNotes();
                }
            );
        });

    main
        .querySelector(
            '#notesClearSearch'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                state.notesSearch =
                    '';
                renderNotes();
            }
        );

    main
        .querySelector(
            '#notesNewNoteButton'
        )
        ?.addEventListener(
            'click',
            () =>
                createCentralNote({ discardIfUntouched: true })
        );

    main.querySelector('#notesEmptyCreate')?.addEventListener('click', () => createCentralNote({ discardIfUntouched: true }));

    main.querySelector('.notes-list')?.addEventListener('click', handleNotesListClick);
    // Scroll events do not bubble, and the pane or the list inside it scrolls by width.
    main.querySelector('.notes-browser-pane')?.addEventListener('scroll', syncNotesListWindow, { capture: true, passive: true });
}

// One listener serves every row, because a long list adds and removes rows while it scrolls.
function handleNotesListClick(event)
{
    const control = event.target.closest('[data-note-bulk], [data-note-row], [data-note-favorite], [data-note-menu]');
    if (!control) return;
    const { noteBulk, noteRow, noteFavorite, noteMenu } = control.dataset;
    if (noteRow)
    {
        appNavigationMarkIntent();
        state.selectedNoteId = noteRow;
        state.notesRightCollapsed = false;
        state.notesMobilePane = 'editor';
        state.notesSaveStatus = 'Saved';
        renderNotesPreservingInteraction();
        return;
    }

    event.stopPropagation();
    if (noteBulk)
    {
        toggleNotesBulkSelection(noteBulk, control.checked, event.shiftKey);
        syncNotesBulkControls();
    }
    else if (noteMenu) openNotesMenu(noteMenu, control);
    else
    {
        const note = getNote(noteFavorite, { includeArchived: true });
        if (!note) return;
        note.favorite = !note.favorite;
        touchNote(note);
        renderNotesPreservingInteraction();
        showToast(notesText(note.favorite ? 'toasts.favoriteAdded' : 'toasts.favoriteRemoved'));
    }
}

function bindNotesSplitPaneControls()
{
    // The collapsed editor rail's star toggles the selected note like the editor's own.
    main.querySelector('#notesRailFavorite')?.addEventListener('click', () =>
    {
        const note = selectedNote();
        if (!note) return;
        note.favorite = !note.favorite;
        touchNote(note, { recordActivity: false });
        renderNotesPreservingInteraction();
        showToast(notesText(note.favorite ? 'toasts.favoriteAdded' : 'toasts.favoriteRemoved'));
    });

    // The header's back arrow, and on phones the Close bar at the bottom.
    main.querySelectorAll('#notesBackToBrowser, [data-notes-editor-close]').forEach(button =>
        button.addEventListener('click', () =>
        {
            state.notesMobilePane = 'browser';
            renderNotesPreservingInteraction();
        }));

    main
        .querySelector(
            '#notesToggleRight'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                state.notesRightCollapsed =
                    !state.notesRightCollapsed;

                if (
                    !state.notesRightCollapsed
                )
                {
                    state.notesMobilePane =
                        'editor';
                }

                renderNotesPreservingInteraction();
            }
        );

    const resizer =
        main.querySelector(
            '#notesResizer'
        );

    if (!resizer)
    {
        return;
    }

    let startX = 0;
    let startWidth = 0;

    const setBrowserWidth =
        value =>
        {
            const next =
                Math.max(
                    360,
                    Math.min(
                        600,
                        value
                    )
                );

            state.notesBrowserWidth =
                next;

            main
                .querySelector(
                    '.notes-shell'
                )
                ?.style.setProperty(
                    '--notes-browser-width',
                    `${next}px`
                );

            resizer.setAttribute(
                'aria-valuenow',
                String(
                    Math.round(next)
                )
            );
        };

    const move = event =>
    {
        setBrowserWidth(
            startWidth
          + event.clientX
          - startX
        );
    };

    const stop = event =>
    {
        resizer.classList.remove(
            'dragging'
        );
        resizer
            .releasePointerCapture
            ?.(
                event.pointerId
            );
        resizer.removeEventListener(
            'pointermove',
            move
        );
        resizer.removeEventListener(
            'pointerup',
            stop
        );
        resizer.removeEventListener(
            'pointercancel',
            stop
        );
    };

    resizer.addEventListener(
        'pointerdown',
        event =>
        {
            event.preventDefault();
            startX = event.clientX;
            startWidth =
                Math.max(
                    320,
                    Math.min(
                        520,
                        Number(
                            state.notesBrowserWidth
                        ) || 360
                    )
                );
            resizer.classList.add(
                'dragging'
            );
            resizer
                .setPointerCapture
                ?.(
                    event.pointerId
                );
            resizer.addEventListener(
                'pointermove',
                move
            );
            resizer.addEventListener(
                'pointerup',
                stop
            );
            resizer.addEventListener(
                'pointercancel',
                stop
            );
        }
    );

    resizer.addEventListener(
        'keydown',
        event =>
        {
            if (
                ![
                    'ArrowLeft',
                    'ArrowRight'
                ].includes(event.key)
            )
            {
                return;
            }

            event.preventDefault();

            setBrowserWidth(
                (
                    Number(
                        state.notesBrowserWidth
                    ) || 440
                )
            + (
                event.key
                  === 'ArrowRight'
                    ? 24
                    : -24
            )
            );
        }
    );
}


function bindNoteTitleAndHeaderControls(note)
{

    bindConnectedFileLinks(
        main,
        {
            onUnlinked:
            ({
                contextType
            }) =>
            {
                if (
                    contextType
                !== 'note'
                )
                {
                    return;
                }

                renderNotesPreservingInteraction();
            },
            onOpen: fileId => openNoteLinkedPreview(note, 'archiveFile', fileId)
        }
    );
    bindConnectedSourceLinks(
        main,
        {
            onUnlinked:
            ({
                targetType,
                targetId
            }) =>
            {
                if (
                    targetType !== 'note'
                || targetId !== note.id
                )
                {
                    return;
                }

                renderNotesPreservingInteraction();
            },
            onOpen: sourceId => openNoteLinkedPreview(note, 'source', sourceId)
        }
    );
    const titleInput =
        main.querySelector(
            '#notesTitleInput'
        );

    // A sample title shown in translation keeps its canonical value until the
    // text actually changes; typing the displayed text back restores it.
    const titleSession =
        createLocalizedFieldSession('note', note, 'title', { projectId: note.projectId });
    const resolveTitle = value =>
        resolveLocalizedFieldSession(value, titleSession, { clean: text => String(text ?? '').trim() });

    // The title wraps like text but stays one line: Enter is ignored and pasted
    // line breaks become spaces.
    titleInput?.addEventListener('keydown', event =>
    {
        if (event.key === 'Enter') event.preventDefault();
    });

    titleInput
        ?.addEventListener(
            'input',
            event =>
            {
                if (/[\r\n]/.test(event.target.value))
                {
                    const caret = event.target.selectionStart;
                    event.target.value = event.target.value.replace(/\r\n?|\n/g, ' ');
                    event.target.setSelectionRange(caret, caret);
                }
                const resolved = resolveTitle(event.target.value);
                if (note.title === resolved.value) return;
                note.title = resolved.value;
                touchNote(note);
            }
        );

    titleInput
        ?.addEventListener(
            'blur',
            event =>
            {
                const resolved = resolveTitle(event.target.value);
                // An empty title stays empty: every language shows its own "Untitled note".
                const title = resolved.value || '';
                if (resolved.changed) markBuiltInSampleFieldAuthored(note, 'title');
                const changed = note.title !== title;
                note.title = title;
                event.target.value = title ? noteDisplayTitle(note) : '';
                if (changed) touchNote(note);
            }
        );

    main
        .querySelector(
            '#notesFavoriteButton'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                note.favorite =
                    !note.favorite;
                touchNote(note, { recordActivity: false });
                renderNotesPreservingInteraction();
                showToast(
                    notesText(note.favorite ? 'toasts.favoriteAdded' : 'toasts.favoriteRemoved')
                );
            }
        );

    main.querySelector('#notesAddToCollection')?.addEventListener('click', () => openNoteCollectionsModal(note.id));
    main.querySelector('#notesAddToCanvas')?.addEventListener('click', () =>
        openGeneographBoardChooser(geneoNoteTransferItems([note.id])));

    main
        .querySelector(
            '#notesEditorMenuButton'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                event.stopPropagation();
                openNotesMenu(
                    note.id,
                    event.currentTarget
                );
            }
        );

    main
        .querySelector(
            '#notesManageCollections'
        )
        ?.addEventListener(
            'click',
            () =>
                openNoteCollectionsModal(
                    note.id
                )
        );
}

function bindNoteChecklistAdding(note)
{

    main
        .querySelectorAll(
            '[data-note-remove-collection]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    removeNoteFromCollection(
                        note.id,
                        button.dataset
                            .noteRemoveCollection,
                        {
                            projectId:
                    note.projectId
                        }
                    );
                    renderNotesPreservingInteraction();
                    showToast(
                        notesText('toasts.removedFromCollection')
                    );
                }
            );
        });

    main
        .querySelector(
            '#notesAddChecklistItem'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const itemId =
                    createRuntimeId(
                        'note-check'
                    );

                note.checklist.push({
                    id:
                itemId,
                    text:
                notesText('checklist.newItem'),
                    done:
                false
                });

                touchNote(note);
                renderNotesPreservingInteraction({
                    focusSelector:
                `[data-note-checklist-text="${
                    CSS.escape(itemId)
                }"]`,
                    select:
                true
                });
            }
        );

    main
        .querySelectorAll(
            '[data-note-checklist-toggle]'
        )
        .forEach(input =>
        {
            input.addEventListener(
                'change',
                () =>
                {
                    const item =
                        note.checklist.find(
                            checklistItem =>
                                checklistItem.id
                    === input.dataset
                        .noteChecklistToggle
                        );

                    if (!item)
                    {
                        return;
                    }

                    item.done =
                        input.checked;
                    touchNote(note);
                    renderNotesPreservingInteraction();
                }
            );
        });
}

function bindNoteChecklistEditing(note)
{

    main
        .querySelectorAll(
            '[data-note-checklist-text]'
        )
        .forEach(input =>
        {
            const originalText =
                input.value;
            const itemId =
                input.dataset.noteChecklistText;
            // Checklist items keep their identity; a sample item shown in translation
            // keeps its canonical text until the user actually changes it.
            const textSession =
                createLocalizedFieldSession('note', note, `checklist.${itemId}.text`, { projectId: note.projectId });

            input.addEventListener(
                'change',
                () =>
                {
                    const item =
                        note.checklist.find(
                            checklistItem =>
                                checklistItem.id
                    === itemId
                        );

                    if (!item)
                    {
                        return;
                    }

                    const resolved =
                        resolveLocalizedFieldSession(input.value, textSession, {
                            clean: text => String(text ?? '').trim()
                        });

                    if (!resolved.value)
                    {
                        input.value =
                            noteChecklistItemDisplayText(note, item)
                  || originalText;
                        return;
                    }

                    if (resolved.changed) markBuiltInSampleFieldAuthored(note, `checklist.${itemId}.text`);
                    const changed = item.text !== resolved.value;
                    item.text = resolved.value;
                    input.value =
                        noteChecklistItemDisplayText(note, item);
                    if (changed) touchNote(note);
                }
            );

            input.addEventListener(
                'keydown',
                event =>
                {
                    if (event.key === 'Enter')
                    {
                        event.preventDefault();
                        input.blur();
                    }

                    if (event.key === 'Escape')
                    {
                        input.value =
                            originalText;
                        input.blur();
                    }
                }
            );
        });

    main
        .querySelectorAll(
            '[data-note-checklist-delete]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    note.checklist =
                        note.checklist.filter(
                            item =>
                                item.id
                    !== button.dataset
                        .noteChecklistDelete
                        );
                    touchNote(note);
                    renderNotesPreservingInteraction();
                }
            );
        });

    main
        .querySelectorAll(
            '[data-note-editor-section-toggle]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const sectionKey =
                        button.dataset
                            .noteEditorSectionToggle;

                    state.notesEditorSections[
                        sectionKey
                    ] =
                        !noteEditorSectionIsOpen(
                            sectionKey
                        );

                    renderNotesPreservingInteraction({
                        focusSelector:
                  `[data-note-editor-section-toggle="${
                      CSS.escape(
                          sectionKey
                      )
                  }"]`
                    });
                }
            );
        });
}

function bindNoteSectionsAndLinks(note)
{

    main
        .querySelectorAll(
            '[data-note-summary-section]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const sectionKey =
                        button.dataset
                            .noteSummarySection;

                    if (!sectionKey)
                    {
                        return;
                    }

                    state.notesEditorSections[
                        sectionKey
                    ] =
                        true;

                    const escapedSectionKey =
                        CSS.escape(
                            sectionKey
                        );

                    renderNotesPreservingInteraction({
                        focusSelector:
                    `[data-note-editor-section-toggle="${escapedSectionKey}"]`
                    });

                    /*
                  renderNotesPreservingInteraction()
                  registers its restoration callback
                  first. This callback is registered
                  afterward, so it runs after the
                  previous scroll position and focus
                  have been restored.
                */
                    requestAnimationFrame(
                        () =>
                        {
                            const editorPane =
                                main.querySelector(
                                    '.notes-right-pane'
                                );

                            const section =
                                editorPane
                                    ?.querySelector(
                                        `[data-note-editor-section="${escapedSectionKey}"]`
                                    );

                            if (
                                !editorPane
                      || !section
                            )
                            {
                                return;
                            }

                            const stickyHeader =
                                editorPane.querySelector(
                                    '.notes-editor-header'
                                );

                            const headerHeight =
                                stickyHeader
                                    ?.getBoundingClientRect()
                                    .height
                      || 0;

                            /*
                      Leave a small visible gap below
                      the sticky Note header.
                    */
                            const scrollOffset =
                                Math.ceil(
                                    headerHeight
                                )
                      + 12;

                            section.style
                                .scrollMarginTop =
                                    `${scrollOffset}px`;

                            section.scrollIntoView({
                                block:
                        'start',

                                inline:
                        'nearest',

                                behavior:
                        'smooth'
                            });
                        }
                    );
                }
            );
        });

    main
        .querySelectorAll(
            '[data-note-manage-links]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () => openNotesLinkEntityModal(button.dataset.noteManageLinks)
            );
        });

    main
        .querySelectorAll(
            '[data-note-linked-open]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const { noteLinkedType, noteLinkedId } = button.dataset;
                    const note = selectedNote();
                    if (noteLinkedType === 'photo' && note) openNoteLinkedPreview(note, 'photo', noteLinkedId);
                    else openNoteLinkedEntity(noteLinkedType, noteLinkedId);
                }
            );
        });
}

function bindNoteRelatedControls(note)
{

    main
        .querySelectorAll('[data-note-linked-remove]')
        .forEach(button =>
        {
            button.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();

                unlinkNoteEntity(note, button.dataset.noteLinkedType, button.dataset.noteLinkedId);
            });
        });

    main
        .querySelector(
            '#notesManageRelated'
        )
        ?.addEventListener(
            'click',
            openNotesRelatedModal
        );

    main
        .querySelectorAll(
            '[data-note-related-open]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () => openNoteLinkedPreview(note, 'related', button.dataset.noteRelatedOpen)
            );
        });

    main
        .querySelectorAll(
            '[data-note-related-remove]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () => unlinkRelatedNote(note, button.dataset.noteRelatedRemove)
            );
        });
}

function unlinkNoteEntity(note, type, id)
{
    if (!getNoteEntityConfig(type)) return;
    const unlink = () =>
    {
        setNoteEntityLinks(
            note.id,
            type,
            noteEntityLinkedIds(note, type).filter(linkedId => linkedId !== id),
            { projectId: note.projectId }
        );
        renderNotesPreservingInteraction();
        showToast(notesText('toasts.linkRemoved'));
    };
    if (type === 'photo')
    {
        const photo = getPhoto(id);
        if (!photo) return;
        openPhotoUnlinkConfirm({ photo, contextLabel: noteDisplayTitle(note), onConfirm: unlink });
        return;
    }
    const record = noteEntityById(type, id, note.projectId);
    if (!record) return;
    const noteTitle = noteDisplayTitle(note);
    // An event is named as in its row, from the side of a person the note links.
    const recordName = (type === 'event' && eventRelationItemModel(record, note.linkedPersonIds)?.eventTitle)
        || connectedNoteContextName(type, record);
    openUnlinkConfirm({
        subject: recordName,
        kept: notesText('connected.notDeleted'),
        details: [notesText('connected.unlinkBody', { note: noteTitle, record: recordName })],
        onConfirm: () =>
        {
            closeModal();
            unlink();
        }
    });
}

function unlinkRelatedNote(note, relatedId)
{
    const related = getNote(relatedId, { projectId: note.projectId, includeArchived: true });
    if (!related) return;
    const noteTitle = noteDisplayTitle(note);
    const relatedTitle = noteDisplayTitle(related);
    openUnlinkConfirm({
        subject: relatedTitle,
        kept: notesText('connected.relatedNotDeleted'),
        details: [notesText('connected.relatedUnlinkBody', { note: noteTitle, related: relatedTitle })],
        onConfirm: () =>
        {
            closeModal();
            updateRelatedNoteLinks(note.id, note.relatedNoteIds.filter(id => id !== relatedId));
            renderNotesPreservingInteraction();
            showToast(notesText('toasts.relatedRemoved'));
        }
    });
}

// In-context, read-only previews of a note's linked photos, files, sources and related
// notes (#738). The shared viewer steps through the same section in sidebar order; Open
// leaves Notes and Unlink uses the section's own confirmation. The editor, its draft and
// scroll are untouched, and the dialog returns focus to the row when it closes.
const noteLinkedPreviewKinds = { photo: 'photos', archiveFile: 'archive', source: 'sources', related: 'notes' };

function noteLinkedPreviewItems(note, type)
{
    const records = type === 'related' ? sortedRelatedNotes(note) : noteEntityRecordsForNote(note, type);
    return records.map(record => recordPreviewItem(noteLinkedPreviewKinds[type], record)).filter(Boolean);
}

function noteLinkedPreviewActions(note, type)
{
    const kind = noteLinkedPreviewKinds[type];
    const refresh = () => renderNotesPreservingInteraction();
    const open = {
        photo: id => openAlbumsForPhoto(id),
        archiveFile: id => openFamilyArchiveItem(id),
        source: id => openConnectedSource(id, note.projectId),
        related: id => openCentralNoteInEditor(id)
    }[type];
    const unlink = {
        photo: id => unlinkNoteEntity(note, 'photo', id),
        archiveFile: id => openConnectedFileUnlinkConfirm({ fileId: id, contextType: 'note', contextId: note.id, onUnlinked: refresh }),
        source: id => openConnectedSourceUnlinkConfirm({ sourceId: id, targetType: 'note', targetId: note.id, projectId: note.projectId, onUnlinked: refresh }),
        related: id => unlinkRelatedNote(note, id)
    }[type];
    return [
        { id: 'open', label: type === 'related' ? notesText('preview.openNote') : recordPreviewOpenLabel(kind), icon: 'openlink', run: item => open(item.id) },
        { id: 'unlink', label: i18nT('common:links.remove'), icon: 'unlink', run: item => unlink(item.id) }
    ];
}

function openNoteLinkedPreview(note, type, id)
{
    const items = noteLinkedPreviewItems(note, type);
    const index = items.findIndex(item => item.id === id);
    if (index < 0)
    {
        showToast(recordPreviewText('recordUnavailable'));
        return;
    }
    openRecordPreviewViewer({
        kind: noteLinkedPreviewKinds[type], items, index, projectId: note.projectId,
        actions: () => noteLinkedPreviewActions(note, type)
    });
}

function bindNoteEditorControls()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }
    bindNoteTitleAndHeaderControls(note);
    bindNoteChecklistAdding(note);
    bindNoteChecklistEditing(note);
    bindNoteSectionsAndLinks(note);
    bindNoteRelatedControls(note);
}

function bindNotesControls()
{
    bindToasts(main);
    bindNotesBrowserControls();
    bindNotesSplitPaneControls();
    bindNoteEditorControls();
    bindNotesBiographyPane();
}


