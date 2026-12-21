function openDeletePeopleConfirm(personIds)
{
    const requestedIds = [...new Set(Array.isArray(personIds) ? personIds.filter(Boolean) : [])];
    const validPeople = requestedIds
        .map(personId => getPerson(personId))
        .filter(Boolean);

    if (!validPeople.length) return;

    const validIds = validPeople.map(person => person.id);
    const count = validPeople.length;
    const visibleNames = validPeople.slice(0, 5)
        .map(person => `<li data-user-content>${escapeHtml(peopleDisplayPersonName(person))}</li>`)
        .join('');
    const remaining = count - 5;

    const heading = count === 1
        ? peopleText('directory.deletePersonTitle')
        : peopleText('directory.deleteConfirmTitle', { count });
    const warning = count === 1
        ? peopleText('directory.deleteSingleWarning')
        : peopleText('directory.deleteMultipleWarning');
    const remainingLabel = remaining > 0
        ? peopleText('directory.andMore', { count: remaining })
        : '';

    openModal(`<div class="modal modal-sheet" role="dialog" aria-modal="true" aria-labelledby="deletePeopleTitle"><div class="modal-header"><div><h2 id="deletePeopleTitle">${escapeHtml(heading)}</h2></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button></div><div class="modal-body"><div class="people-delete-confirm-copy">${renderDeleteWarning(`<span>${escapeHtml(warning)}</span>`)}<ul>${visibleNames}</ul>${remaining > 0 ? `<p class="people-delete-remaining">${escapeHtml(remainingLabel)}</p>` : ''}<p>${escapeHtml(peopleText('directory.deleteConfirmBody'))}</p></div></div><div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.cancel'))}</button><button class="button danger" type="button" data-confirm-delete-people>${escapeHtml(i18nT('common:delete.confirm'))}</button></div></div>`);

    modalBackdrop.querySelector('[data-confirm-delete-people]')
        ?.addEventListener('click', () => deletePeopleRecords(validIds));
}

function deletePeopleRecords(personIds)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('People')) return deletePeopleRecordsWithDiagnosticsBody(personIds);
    return appPerf.run('People', 'mutation', () => deletePeopleRecordsWithDiagnosticsBody(personIds));
}

function deletePeopleRecordsWithDiagnosticsBody(personIds)
{
    const requestedIds = [...new Set(Array.isArray(personIds) ? personIds.filter(Boolean) : [])];
    const validIds = requestedIds.filter(personId => Boolean(getPerson(personId)));
    if (!validIds.length) return;
    const deletedPeople = validIds.map(personId =>
    {
        const target = getPerson(personId);
        if (!target) return null;
        const label = projectActivityPersonLabelInfo(target);
        return { id: target.id, projectId: target.projectId, label: label.name, labelKey: label.labelKey };
    }).filter(Boolean);

    const deletedIds = new Set(validIds);
    removeSourceLinksForTargets(
        'person',
        [...deletedIds]
    );
    const now = new Date().toISOString();
    sampleData.media.forEach(photo =>
    {
        const nextPersonIds = (photo.personIds || []).filter(personId => !deletedIds.has(personId));
        if (nextPersonIds.length !== (photo.personIds || []).length)
        {
            photo.personIds = nextPersonIds;
            photo.updatedAt = now;
        }
        if (photo.personRegions && Object.keys(photo.personRegions).some(id => deletedIds.has(id)))
        {
            photo.personRegions = Object.fromEntries(Object.entries(photo.personRegions).filter(([id]) => !deletedIds.has(id)));
            photo.updatedAt = now;
        }
    });

    for (const records of [sampleData.archiveFiles, sampleData.notes])
    {
        for (const record of records)
        {
            if (!record.linkedPersonIds?.some(id => deletedIds.has(id))) continue;
            record.linkedPersonIds = record.linkedPersonIds.filter(id => !deletedIds.has(id));
            record.updatedAt = now;
        }
    }
    for (const file of sampleData.archiveFiles)
    {
        if (!file.personRegions || !Object.keys(file.personRegions).some(id => deletedIds.has(id))) continue;
        file.personRegions = Object.fromEntries(Object.entries(file.personRegions).filter(([id]) => !deletedIds.has(id)));
        file.updatedAt = now;
    }
    const unlinkedBoards = new Set();
    for (const board of sampleData.boards)
    {
        for (const person of board.diagram.people)
        {
            if (!deletedIds.has(person.treePersonId)) continue;
            person.treePersonId = null;
            person.syncState = 'local';
            board.modifiedAt = now;
            unlinkedBoards.add(board);
        }
    }
    if (typeof geneoForgetBoardHistory === 'function') geneoForgetBoardHistory(unlinkedBoards);

    sampleData.people = sampleData.people.filter(person => !deletedIds.has(person.id));

    for (const filter of sampleData.placeSavedFilters)
    {
        if (deletedIds.has(filter.filters?.personId)) filter.filters.personId = '';
    }

    sampleData.projects.forEach(project =>
    {
        if (!deletedIds.has(project.defaultPersonId)) return;
        project.defaultPersonId = getPeople(project.id)[0]?.id || '';
    });

    if (typeof rewriteSessionRecordReferences === 'function')
        for (const projectId of new Set(deletedPeople.map(item => item.projectId)))
            rewriteSessionRecordReferences(projectId, 'person',
                new Map(deletedPeople.filter(item => item.projectId === projectId).map(item => [item.id, ''])));
    Object.entries(state.treeProjectViews || {}).forEach(
        ([projectId, view]) =>
        {
            if (deletedIds.has(view.focusPersonId))
            {
                view.focusPersonId = treeDefaultPersonId(projectId);
            }

        }
    );

    // Only families a deleted person belonged to change. One partner is enough for a
    // valid family; without a partner the record is invalid and goes too.
    const endedPartnerships = [];
    for (const family of [...centralFamilyRecords()])
    {
        const childIds = unlinkFamilyChildrenIds(family);
        const removedPartnerA = deletedIds.has(family.partnerAId);
        const removedPartnerB = deletedIds.has(family.partnerBId);
        const removedChild = childIds.some(personId => deletedIds.has(personId));
        if (!removedPartnerA && !removedPartnerB && !removedChild) continue;

        if (removedPartnerA) family.partnerAId = family.partnerARoleHint = '';
        if (removedPartnerB) family.partnerBId = family.partnerBRoleHint = '';
        unlinkSetFamilyChildren(family, childIds.filter(personId => !deletedIds.has(personId)));
        family.parentChildTypes = Object.fromEntries(
            Object.entries(sanitizeParentChildTypes(family.parentChildTypes))
                .filter(([key]) => !key.split('|').some(personId => deletedIds.has(personId)))
        );

        if (!familyPartnerAId(family) && !familyPartnerBId(family)) unlinkRemoveFamilyById(family.id);
        // As when removing a partnership: the survivor keeps the children, never the couple's
        // events, so a later partner cannot inherit them.
        else if (removedPartnerA || removedPartnerB)
        {
            unlinkEndFamilyPartnership(family, now);
            endedPartnerships.push(family);
        }
        // As when unlinking: a one-parent family that lost its last child and records nothing else.
        else unlinkRemoveFamilyIfEmptyAndOrphaned(family);
    }

    sampleData.links = (sampleData.links || []).filter(link =>
        !(link.fromType === 'person' && deletedIds.has(link.fromId))
        && !(link.toType === 'person' && deletedIds.has(link.toId))
    );

    clearPeopleSelection();
    const fallbackId = treeDefaultPersonId(currentProjectId());
    if (!getPerson(state.selectedPeopleId)) state.selectedPeopleId = fallbackId;
    if (!getPerson(state.selectedPersonId)) state.selectedPersonId = fallbackId;
    if (deletedIds.has(state.treeCenterTargetId)) state.treeCenterTargetId = fallbackId;

    rebuildSampleEventsAndPruneSourceLinks();
    for (const projectId of new Set(deletedPeople.map(entry => entry.projectId)))
        pruneOrphanedReviewDismissals(projectId);
    // Once the couple's timeline rows are gone, a childless family that records nothing else
    // goes too. With one partner and no children it has no timeline rows of its own.
    endedPartnerships.forEach(unlinkRemoveFamilyIfEmptyAndOrphaned);
    deletedPeople.forEach(entry =>
    {
        recordProjectActivity({
            projectId: entry.projectId,
            category: 'person',
            action: 'deleted',
            module: 'People',
            targetId: entry.id,
            targetType: 'person',
            label: entry.label,
            labelKey: entry.labelKey
        });
    });
    for (const projectId of new Set(deletedPeople.map(entry => entry.projectId)))
    {
        notifyProjectInsightsDirty(projectId, {
            personIds: deletedPeople.filter(e => e.projectId === projectId).map(e => e.id)
        });
    }
    markPrototypeSessionEdited();
    closeModal();
    render();
    showToast(validIds.length === 1
        ? peopleText('directory.personDeleted')
        : peopleText('directory.peopleDeleted', { count: validIds.length }));
}
// Leaves the profile for the list it was opened from, with its search and
// filters kept. Back returns to the profile.
function closePeopleProfile()
{
    appNavigationMarkIntent();
    state.peopleView = 'directory';
    if (!['review', 'relationships'].includes(state.peopleSide)) state.peopleSide = 'people';
    renderPeople();
    renderTopbar();
}

function bindPeopleToolbarControls(root = main)
{
    bindSearchInput(root, '#peopleSearch', 'peopleSearch', () =>
    {
        clearPeopleSelection();
        renderPeople('search');
    });
    bindAppSortControl(root, {
        id: 'peopleSort',
        options: APP_SORT_OPTIONS.people,
        getField: () => state.peopleSort,
        getDirection: () =>
            state.peopleSortDirection,

        onChange: ({
            field,
            direction
        }) =>
        {
            state.peopleSort = field;
            state.peopleSortDirection =
                direction;

            renderPeople('sort');
        }
    });
    root.querySelector('#peopleColumnsButton')?.addEventListener('click', openPeopleColumnsModal);
    root.querySelector('#peopleFilterButton')?.addEventListener('click', event => openPeopleFilterModal(event.currentTarget));
    root.querySelector('#peopleClearFilters')?.addEventListener('click', clearPeopleFilters);
    root.querySelector('#peopleSaveView')?.addEventListener('click', openSavePeopleViewModal);
    root.querySelectorAll('[data-people-remove-filter]').forEach(button =>
    {
        button.addEventListener('click', () => removePeopleFilter(button.dataset.peopleRemoveFilter));
    });
    root.querySelector('#addPeoplePerson')?.addEventListener('click', () => openAddPersonModal());
    root.querySelector('[data-people-bulk-add-board]')?.addEventListener('click', () => openGeneographBoardChooser(geneoPeopleTransferItems(state.peopleSelectedIds)));
    root.querySelector('[data-people-bulk-delete]')?.addEventListener('click', () => openDeletePeopleConfirm(state.peopleSelectedIds));
    root.querySelector('[data-people-bulk-clear]')?.addEventListener('click', () =>
    {
        clearPeopleSelection();
        refreshPeopleSelectionControls();
        main.querySelector('#peopleSearch')?.focus({ preventScroll: true });
    });
}

function refreshPeopleSelectionControls()
{
    const selectedIds = peopleSelectedIdSet();
    const checkboxes = [...main.querySelectorAll('[data-people-select-id]')];
    const visibleIds = new Set(checkboxes.map(checkbox => checkbox.dataset.peopleSelectId));
    const visibleSelected = [...visibleIds].filter(id => selectedIds.has(id)).length;

    for (const checkbox of checkboxes)
    {
        checkbox.checked = selectedIds.has(checkbox.dataset.peopleSelectId);
        checkbox.closest('[data-people-row]')?.classList.toggle('is-selected', checkbox.checked);
    }

    main.querySelectorAll('[data-people-select-visible]').forEach(checkbox =>
    {
        checkbox.checked = visibleIds.size > 0 && visibleSelected === visibleIds.size;
        checkbox.indeterminate = visibleSelected > 0 && !checkbox.checked;
        checkbox.disabled = visibleIds.size === 0;
    });

    const slot = main.querySelector('.people-toolbar-slot');
    const summary = slot?.querySelector('.bulk-toolbar-summary');
    if (selectedIds.size && summary)
    {
        syncBulkToolbarSummary(summary.closest('.bulk-toolbar'), selectedIds.size);
    }
    else if (slot && Boolean(summary) !== Boolean(selectedIds.size))
    {
        slot.innerHTML = selectedIds.size ? renderPeopleBulkToolbar() : renderPeopleNormalToolbar();
        bindPeopleToolbarControls(slot);
    }
}

function bindPeopleSelectionControls(rows)
{
    const selectionState = peopleVisibleSelectionState(rows);
    main.querySelectorAll('[data-people-select-visible]').forEach(headerCheckbox =>
    {
        headerCheckbox.checked = selectionState.allVisibleSelected;
        headerCheckbox.indeterminate = selectionState.someVisibleSelected && !selectionState.allVisibleSelected;
        headerCheckbox.disabled = selectionState.visibleIds.length === 0;
        headerCheckbox.addEventListener('click', event =>
        {
            event.stopPropagation();
            const { visibleIds, allVisibleSelected } = peopleVisibleSelectionState(rows);
            const selectedIds = peopleSelectedIdSet();
            visibleIds.forEach(personId =>
            {
                if (allVisibleSelected) selectedIds.delete(personId);
                else selectedIds.add(personId);
            });
            setPeopleSelection([...selectedIds]);
            refreshPeopleSelectionControls();
        });
    });

    main.querySelectorAll('[data-people-select-id]').forEach(checkbox =>
    {
        checkbox.addEventListener('click', event =>
        {
            event.stopPropagation();
            const personId = checkbox.dataset.peopleSelectId;
            togglePeopleSelection(personId, { shiftKey: event.shiftKey, rows });
            refreshPeopleSelectionControls();
            previewPeoplePerson(personId);
        });
    });
}

function updatePeoplePreviewRows(
    personId
)
{
    main
        .querySelectorAll(
            '[data-people-row]'
        )
        .forEach(row =>
        {
            const isPreviewed =
                row.dataset.peopleRow
            === personId;

            row.classList.toggle(
                'is-previewed',
                isPreviewed
            );

            if (isPreviewed)
            {
                row.setAttribute(
                    'aria-current',
                    'true'
                );
            }
            else
            {
                row.removeAttribute(
                    'aria-current'
                );
            }
        });
}

function previewPeoplePerson(personId)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('People')) return previewPeoplePersonWithDiagnosticsBody(personId);
    return appPerf.run('People', 'selection', () => previewPeoplePersonWithDiagnosticsBody(personId));
}

function previewPeoplePersonWithDiagnosticsBody(
    personId
)
{
    if (!peopleProfilePerson(personId)) return;

    if (
        state.selectedPeopleId
        === personId
    )
    {
        return;
    }

    state.selectedPeopleId =
        personId;

    state.selectedPersonId =
        personId;

    resetPersonSidebarSections();

    /*
      * Update only the row preview styling.
      * The table DOM and its scroll position
      * remain untouched.
      */
    updatePeoplePreviewRows(
        personId
    );

    /*
      * Replace only the right-side panel.
      * A different person's panel begins
      * at the top.
      */
    rerenderPersonSidebarContext(
        'people',
        {
            preserveScroll: false
        }
    );
}

function bindPeopleTableNavigation(
    rows
)
{
    main
        .querySelectorAll(
            '[data-people-row]'
        )
        .forEach(row =>
        {
            const previewPerson = () =>
            {
                previewPeoplePerson(
                    row.dataset.peopleRow
                );
            };

            row.addEventListener(
                'click',
                event =>
                {
                    if (
                        event.target.closest(
                            [
                                'button',
                                'input',
                                'select',
                                'a',
                                '[data-people-select-id]'
                            ].join(',')
                        )
                    )
                    {
                        return;
                    }

                    previewPerson();
                }
            );

            // Double-clicking the row itself opens the profile, whatever state
            // the details panel is in (#1076). Controls in the row keep their
            // own action, and a modified click stays a selection gesture.
            row.addEventListener('dblclick', event =>
            {
                if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
                if (event.target.closest('button, a, input, select, textarea, label, [role="menuitem"], .people-select-column, .people-actions-column')) return;
                openPeopleProfileFromRow(row.dataset.peopleRow);
            });

            row.addEventListener(
                'keydown',
                event =>
                {
                    if (
                        event.target !== row
                || event.key !== 'Enter'
                    )
                    {
                        return;
                    }

                    event.preventDefault();

                    previewPerson();
                }
            );
        });
}

function bindPeopleRowActions(rows)
{
    main.querySelectorAll('[data-people-open-profile]').forEach(button => button.addEventListener('click', () => openPeopleProfileFromRow(button.dataset.peopleOpenProfile)));
    main.querySelectorAll('[data-people-row-menu]').forEach(button =>
    {
        button.addEventListener('click', event =>
        {
            event.stopPropagation();
            openPeopleActionsMenu(button.dataset.peopleRowMenu, button, { includeProfile: true });
        });
    });
}

function bindPeoplePaginationControls()
{
    const pageSizeSelect = main.querySelector('#peopleRowsPerPage');
    if (pageSizeSelect) bindPageSizeControl(pageSizeSelect, main);
    main
        .querySelectorAll(
            '[data-people-page]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    if (
                        button.disabled
                    )
                    {
                        return;
                    }

                    const nextPage =
                        Number(
                            button.dataset
                                .peoplePage
                        );

                    if (
                        !Number.isInteger(
                            nextPage
                        )
                || nextPage < 1
                    )
                    {
                        return;
                    }

                    state.peoplePage =
                        nextPage;

                    renderPeople('page');
                }
            );
        });

    main
        .querySelector(
            '#peopleRowsPerPage'
        )
        ?.addEventListener(
            'change',
            event =>
            {
                const rowsPerPage =
                    normalizePeopleRowsPerPage(
                        event.currentTarget.value
                    );

                state.peopleRowsPerPage =
                    rowsPerPage;

                /*
            * Reset to page 1 because the previous page number
            * may represent a completely different item range.
            */
                state.peoplePage = 1;

                renderPeople('page');
            }
        );
}

function bindPeopleControls(
    rows
)
{
    main.querySelector('[data-people-add-first]')?.addEventListener('click', () => openAddPersonModal());
    // Clear search keeps the filters; Reset filters keeps the search and leaves the
    // saved filter itself untouched, returning to All people.
    main.querySelector('[data-people-empty-clear-search]')?.addEventListener('click', () =>
    {
        state.peopleSearch = '';
        state.peoplePage = 1;
        renderPeople();
        main.querySelector('#peopleSearch')?.focus({ preventScroll: true });
    });
    main.querySelector('[data-people-empty-reset-filters]')?.addEventListener('click', () =>
    {
        state.peopleFilters = peopleFiltersWithDefaults(defaultPeopleFilters);
        state.peopleSavedViewId = '';
        state.peopleSavedView = 'All people';
        state.peoplePage = 1;
        renderPeople();
        main.querySelector('#peopleFilterButton')?.focus({ preventScroll: true });
    });
    bindPeopleSidebar(main);

    bindPeopleToolbarControls();
    initializePeopleTableColumns();

    bindPeoplePaginationControls();

    bindPeopleSelectionControls(
        rows
    );

    bindPeopleTableNavigation(
        rows
    );

    bindPeopleRowActions(
        rows
    );

    bindPersonSidebar(
        main,
        'people'
    );

    bindToasts(main);
}

function bindPeopleSidebar(root)
{
    root.querySelectorAll('[data-saved-view]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            applyPeopleSavedView(button.dataset.savedView);
        });
    });

    root.querySelectorAll('[data-saved-view-menu]').forEach(button =>
    {
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();

            openPeopleSavedViewMenu(
                button.dataset.savedViewMenu,
                button
            );
        });
    });

    root
        .querySelector('#peopleSidebarSaveView')
        ?.addEventListener('click', openCreatePeopleFilterModal);

    root
        .querySelectorAll('[data-people-side]')
        .forEach(button => button.addEventListener('click', () =>
        {
            const targetSide = button.dataset.peopleSide || 'people';
            clearPeopleSelection();
            state.peopleView = 'directory';
            state.peopleSide = targetSide;
            if (targetSide === 'people')
            {
                state.peopleSavedViewId = '';
                state.peopleSavedView = 'All people';
                state.peopleFilters =
                    peopleFiltersWithDefaults(
                        defaultPeopleFilters
                    );
            }

            renderPeople();
            renderTopbar();
        }));

    root
        .querySelector('[data-open-profile]')
        ?.addEventListener('click', () =>
        {
            appNavigationMarkIntent();
            clearPeopleSelection();
            state.peopleView = 'profile';
            renderPeople();
            renderTopbar();
        });

    root.querySelectorAll('[data-placeholder-view]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            showToast(
                `${button.dataset.placeholderView} will be built in a later People iteration.`
            );
        });
    });

    bindToasts(root);
}

function connectedSourceFilterOptions()
{
    return archiveProjectSources()
        .map(source => ({
            value: source.id,
            label: source.title || source.id,
            recordKind: 'source', records: [source]
        }))
        .sort((a, b) =>
            a.label.localeCompare(
                b.label,
                i18nLanguage()
            )
        );
}

