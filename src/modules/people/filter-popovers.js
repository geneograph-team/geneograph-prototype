function openAddFactOverlay(person)
{
    openTimelinePersonEditor({ kind: 'additionalFacts', personId: person.id });
}

function openPeopleColumnsModal()
{
    closePeopleFilterPopover();
    closeMenu();
    const wrap = main.querySelector('.people-table-wrap');
    initializePeopleTableColumns();
    const currentDefaults = () => initialPeopleColumns(wrap?.clientWidth > 0 ? wrap.clientWidth : Infinity);
    let defaults = state.peopleColumnDefaults ?? currentDefaults();
    let draft = { ...(state.peopleVisibleColumns ?? defaults) };
    const columnGroupKeyMap = {
        'Identity & personal': 'identityPersonal',
        'Life events': 'lifeEvents',
        Family: 'family',
        'Record metadata': 'recordMetadata'
    };
    const groupMarkup = peopleColumnGroups.map(([heading, definitions]) => `<fieldset class="people-columns-group">
        <legend>${escapeHtml(peopleText(`directory.columnGroups.${columnGroupKeyMap[heading] || ''}`, heading))}</legend>
        <div class="people-columns-list">${definitions.map(([key, label]) => `<label class="people-columns-option">
            <input type="checkbox" data-people-column="${key}">
            <span>${escapeHtml(peopleText(`directory.columnHeaders.${key}`, label))}</span>
        </label>`).join('')}</div>
    </fieldset>`).join('');

    openModal(`<div class="modal people-columns-modal" role="dialog" aria-modal="true" aria-labelledby="peopleColumnsTitle" data-i18n-migrated>
        <header class="modal-header">
            <div><h2 id="peopleColumnsTitle">${escapeHtml(peopleText('filters.columnsTitle', 'Columns'))}</h2>
            <p>${escapeHtml(peopleText('filters.columnsHelp', 'Column choices stay fixed until you change them. Reset uses the current table width.'))}</p></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">${icon.close}</button>
        </header>
        <div class="modal-body people-columns-body">${groupMarkup}</div>
        <footer class="modal-footer people-columns-footer">
            <button class="button secondary" type="button" data-people-columns-reset>${escapeHtml(peopleText('filters.resetDefaults', 'Reset to defaults'))}</button>
            <div class="people-columns-submit">
                <button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.cancel', 'Cancel'))}</button>
                <button class="button primary" type="button" data-people-columns-apply>${escapeHtml(peopleText('filters.applyColumns', 'Apply columns'))}</button>
            </div>
        </footer>
    </div>`);
    const modal = modalBackdrop.querySelector('.people-columns-modal');
    const inputs = [...modal.querySelectorAll('[data-people-column]')];
    const update = () =>
    {
        inputs.forEach(input => { input.checked = draft[input.dataset.peopleColumn]; });
    };
    inputs.forEach(input => input.addEventListener('change', () =>
    {
        draft[input.dataset.peopleColumn] = input.checked;
    }));
    modal.querySelector('[data-people-columns-reset]').addEventListener('click', () =>
    {
        defaults = currentDefaults();
        draft = { ...defaults };
        update();
    });
    modal.querySelector('[data-people-columns-apply]').addEventListener('click', () =>
    {
        state.peopleColumnDefaults = defaults;
        state.peopleVisibleColumns = { ...draft };
        const position = { top: wrap?.scrollTop || 0, left: wrap?.scrollLeft || 0 };
        closeModal();
        renderPeople();
        main.querySelector('.people-table-wrap')?.scrollTo(position);
        main.querySelector('#peopleColumnsButton')?.focus({ preventScroll: true });
    });
    update();
}

let peopleFilterReturnFocus =
    null;

function closePeopleFilterPopover({
    restoreFocus = false
} = {})
{
    const popover = document.getElementById('peopleFilterPopover');
    abortPopoverDismissLifecycle(popover);
    popover?.remove();
    document.getElementById('peopleFilterButton')?.setAttribute('aria-expanded', 'false');

    if (
        restoreFocus
        && peopleFilterReturnFocus
            ?.isConnected
    )
    {
        peopleFilterReturnFocus.focus({
            preventScroll:
            true
        });
    }

    peopleFilterReturnFocus =
        null;
}

function openPeopleFilterPopover(
    anchor
)
{
    if (document.getElementById('peopleFilterPopover'))
    {
        closePeopleFilterPopover();
        return;
    }
    closePeopleFilterPopover();
    closeAlbumsFilterPopover();
    closeMenu();

    peopleFilterReturnFocus =
        anchor;
    anchor.setAttribute('aria-expanded', 'true');

    const filters =
        peopleFiltersWithDefaults();

    const popover =
        document.createElement(
            'div'
        );

    popover.className =
        'shared-filter-panel people-filter-popover';

    popover.id =
        'peopleFilterPopover';

    popover.setAttribute(
        'role',
        'dialog'
    );

    popover.setAttribute(
        'aria-label',
        peopleText(
            'filters.filterPeopleTitle',
            'Filter people'
        )
    );
    popover.dataset.i18nMigrated = 'true';

    popover.innerHTML = `
        <div
          class="
            shared-filter-panel-header
          ">

          <div>
            <h3>${escapeHtml(peopleText('filters.filterPeopleTitle', 'Filter people'))}</h3>
            <p>
              ${escapeHtml(peopleText('filters.chooseOneOrMore', 'Choose one or more values.'))}
            </p>
          </div>

          <button
            class="
              control-icon-button shared-filter-panel-close
            "
            type="button"
            aria-label="${escapeHtml(peopleText('common.close', 'Close'))}"
            data-people-filter-close>

            ${icon.close}
          </button>
        </div>

        <div
          class="
            shared-filter-panel-body
          ">

          ${renderPeopleFilterFields(
                filters,
                'people-popover-filter'
            )}
        </div>

        <div
          class="
            shared-filter-panel-footer
          ">

          <button
            class="text-action"
            type="button"
            data-people-filter-reset>
            ${escapeHtml(peopleText('common.clearFilters', 'Clear filters'))}
          </button>

          <div
            class="
              shared-filter-panel-actions
            ">

            <button
              class="button secondary"
              type="button"
              data-people-filter-cancel>
              ${escapeHtml(peopleText('common.cancel', 'Cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-people-filter-apply>

              <span
                aria-live="polite"
                data-people-filter-result>
                ${escapeHtml(
                    peopleFilterApplyLabel(
                        filters
                    )
                )}
              </span>
            </button>
          </div>
        </div>
      `;

    document.body.appendChild(
        popover
    );
    const resultLabel =
        popover.querySelector(
            '[data-people-filter-result]'
        );

    const applyButton =
        popover.querySelector(
            '[data-people-filter-apply]'
        );

    let controller = null;

    const updatePeopleFilterPreview =
        nextFilters =>
        {
            if (resultLabel)
            {
                resultLabel.textContent =
                    peopleFilterApplyLabel(
                        nextFilters
                    );
            }

            if (applyButton)
            {
                applyButton.disabled =
                    Boolean(
                        (
                            controller
                                ?.getErrors()
                  || []
                        ).length
                    );
            }
        };

    controller =
        bindPeopleFilterFields(
            popover,
            filters,
            'people-popover-filter',
            updatePeopleFilterPreview
        );

    updatePeopleFilterPreview(
        controller?.getValues()
        || filters
    );

    popover
        .querySelector(
            '[data-people-filter-reset]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                controller?.reset();
            }
        );

    popover
        .querySelector(
            '[data-people-filter-close]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closePeopleFilterPopover({
                    restoreFocus:
                true
                });
            }
        );

    popover
        .querySelector(
            '[data-people-filter-cancel]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closePeopleFilterPopover({
                    restoreFocus:
                true
                });
            }
        );
    popover
        .querySelector(
            '[data-people-filter-apply]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const errors =
                    controller?.getErrors()
              || [];

                if (errors.length)
                {
                    controller
                        ?.focusFirstInvalid();

                    return;
                }

                clearPeopleSelection();

                state.peopleFilters =
                    controller?.getValues()
              || peopleFiltersWithDefaults();

                state.peopleSavedViewId =
                    '';

                state.peopleSavedView =
                    hasActivePeopleFilters()
                        ? 'Custom filters'
                        : 'All people';

                closePeopleFilterPopover();

                renderPeople('filter');
            }
        );

    positionSharedFilterPanel(
        popover,
        anchor
    );

    requestAnimationFrame(
        () =>
        {
            popover
                .querySelector(
                    '[data-people-filter-close]'
                )
                ?.focus({
                    preventScroll:
                true
                });
        }
    );

    bindPopoverDismissLifecycle(
        popover,
        anchor,
        closePeopleFilterPopover,
        {
            listenEscape: true,
            triggerSelector: '#peopleFilterButton'
        }
    );
}

function clearPeopleFilters()
{
    clearPeopleSelection();

    state.peopleFilters =
        peopleFiltersWithDefaults(
            defaultPeopleFilters
        );

    state.peopleSavedViewId =
        '';

    state.peopleSavedView =
        'All people';

    renderPeople();

    showToast(
        peopleText('filters.filtersCleared', 'People filters cleared.')
    );
}

function removePeopleFilter(
    key
)
{
    const definition =
        sharedFilterDefinitionByKey(
            peopleFilterSchema,
            key
        );

    if (!definition)
    {
        return;
    }

    clearPeopleSelection();

    state.peopleFilters =
        peopleFiltersWithDefaults();

    state.peopleFilters[key] =
        cloneSharedFilterValues(
            [definition],
            {}
        )[key];

    state.peopleSavedViewId =
        '';

    state.peopleSavedView =
        hasActivePeopleFilters()
            ? 'Custom filters'
            : 'All people';

    renderPeople();
}

function generatePeopleSavedViewName(
    filters = state.peopleFilters
)
{
    const entries = activePeopleFilterEntries(filters);

    if (!entries.length)
    {
        return 'Custom people filter';
    }

    return entries
        .slice(0, 2)
        .map(([, , value]) => value)
        .join(' - ');
}

function setPeopleSavedViewModalError(message = '', focusSelector = '')
{
    const error = modalBackdrop.querySelector(
        '[data-people-saved-view-error]'
    );

    if (error)
    {
        error.textContent = message;
        error.hidden = !message;
    }

    if (message && focusSelector)
    {
        modalBackdrop.querySelector(focusSelector)?.focus();
    }
}

function openPeopleSavedViewModal({
    mode = 'create',
    viewId = '',
    initialName = '',
    initialDescription = '',
    initialFilters = defaultPeopleFilters
} = {})
{
    const isEdit = mode === 'edit';

    const existingView = isEdit
        ? peopleProjectSavedViews().find(view => view.id === viewId)
        : null;

    if (isEdit && !existingView)
    {
        showToast(peopleText('filters.savedFilterNotFound', 'Saved filter not found.'));
        return;
    }

    const name = existingView ? peopleSavedViewText(existingView, 'name') : initialName;
    const description = existingView ? peopleSavedViewText(existingView, 'description') : initialDescription;

    const filters = peopleFiltersWithDefaults(
        existingView?.filters || initialFilters
    );

    const title = isEdit
        ? peopleText('filters.editFilter', 'Edit filter')
        : peopleText('filters.createFilterTitle', 'Create filter');
    const subtitle = isEdit
        ? peopleText('filters.editFilterSubtitle', 'Update the name, description, or filter conditions.')
        : peopleText('filters.createFilterSubtitle', 'Create a reusable filter for the People directory.');

    const submitLabel = isEdit
        ? peopleText('filters.saveChanges', 'Save changes')
        : peopleText('filters.createFilterTitle', 'Create filter');

    openModal(`
        <div
          class="modal people-saved-view-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="peopleSavedViewModalTitle"
          data-i18n-migrated>

          <div class="modal-header">
            <div>
              <h2 id="peopleSavedViewModalTitle">${escapeHtml(title)}</h2>
              <p>${escapeHtml(subtitle)}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">
              ${icon.close}
            </button>
          </div>

          <form id="peopleSavedViewForm">
            <div class="modal-body people-saved-view-body">
              <div class="people-saved-view-identity">
                <div class="field">
                  <label for="peopleSavedViewName">${escapeHtml(peopleText('common.name', 'Name'))}</label>
                  <input
                    id="peopleSavedViewName"
                    required
                    maxlength="80"
                    value="${escapeHtml(name)}"
                    placeholder="${escapeHtml(peopleText('filters.savedFilterNamePlaceholder', 'e.g. Meowbridge relatives'))}">
                </div>

                <div class="field">
                  <label for="peopleSavedViewDescription">${escapeHtml(peopleText('common.description', 'Description'))}</label>
                  <textarea
                    id="peopleSavedViewDescription"
                    placeholder="${escapeHtml(peopleText('filters.savedFilterDescPlaceholder', 'Optional description'))}">${escapeHtml(description)}</textarea>
                </div>
              </div>

              <section
                class="people-saved-view-filters"
                aria-labelledby="peopleSavedViewFiltersTitle">

                <div class="people-saved-view-section-header">
                  <div>
                    <h3 id="peopleSavedViewFiltersTitle">${escapeHtml(peopleText('common.filters', 'Filters'))}</h3>
                    <p>${escapeHtml(peopleText('filters.requireFilterCondition', 'Choose at least one condition for this saved filter.'))}</p>
                  </div>

                  <button
                    class="text-action people-saved-view-clear"
                    type="button"
                    data-people-saved-view-clear>
                    ${escapeHtml(peopleText('common.clearFilters', 'Clear filters'))}
                  </button>
                </div>

                ${renderPeopleFilterFields(
                    filters,
                    'people-saved-view-filter'
                )}

                <p
                  class="people-saved-view-error"
                  data-people-saved-view-error
                  role="alert"
                  hidden>
                </p>
              </section>
            </div>

            <div class="modal-footer">
              <button
                class="button secondary"
                type="button"
                data-close>
                ${escapeHtml(peopleText('common.cancel', 'Cancel'))}
              </button>

              <button
                class="button primary"
                type="submit">
                ${escapeHtml(submitLabel)}
              </button>
            </div>
          </form>
        </div>
      `);

    const form = modalBackdrop.querySelector('#peopleSavedViewForm');
    const nameInput = modalBackdrop.querySelector('#peopleSavedViewName');

    const savedViewFilterController =
        bindPeopleFilterFields(
            form,
            filters,
            'people-saved-view-filter',
            () =>
            {
                setPeopleSavedViewModalError();
            }
        );

    nameInput?.focus();

    modalBackdrop
        .querySelector('[data-people-saved-view-clear]')
        ?.addEventListener('click', () =>
        {
            resetPeopleFilterFields(form);
            setPeopleSavedViewModalError();
        });

    form?.addEventListener('input', () =>
    {
        setPeopleSavedViewModalError();
    });

    form?.addEventListener('change', () =>
    {
        setPeopleSavedViewModalError();
    });
    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const submittedName =
                nameInput?.value.trim()
            || '';

            const submittedDescription =
                modalBackdrop
                    .querySelector(
                        '#peopleSavedViewDescription'
                    )
                    ?.value
                    .trim()
            || '';

            const submittedFilters =
                readPeopleFilterFields(
                    form
                );

            if (!submittedName)
            {
                setPeopleSavedViewModalError(
                    'Enter a filter name.',
                    '#peopleSavedViewName'
                );

                return;
            }

            const filterErrors =
                savedViewFilterController
                    ?.getErrors()
            || [];

            if (filterErrors.length)
            {
                setPeopleSavedViewModalError(
                    filterErrors[0],
                    '[aria-invalid="true"]'
                );

                savedViewFilterController
                    ?.focusFirstInvalid();

                return;
            }

            const normalizedFilters =
                peopleFiltersWithDefaults(
                    submittedFilters
                );

            if (
                !hasActivePeopleFilters(
                    normalizedFilters
                )
            )
            {
                setPeopleSavedViewModalError(
                    peopleText('filters.chooseAtLeastOneOption', 'Choose at least one filter option.'),
                    [
                        '[data-shared-filter-input]',
                        '[data-shared-filter-year-mode]',
                        '[data-shared-filter-select]'
                    ].join(', ')
                );

                return;
            }

            const submittedNameKey = submittedName.toLowerCase();
            const duplicate =
                peopleProjectSavedViews().find(view =>
                {
                    if (view.id === viewId) return false;
                    const canonicalName = String(view.name || '').trim().toLowerCase();
                    const displayName = peopleSavedViewText(view, 'name').trim().toLowerCase();
                    return canonicalName === submittedNameKey || displayName === submittedNameKey;
                });

            if (duplicate)
            {
                setPeopleSavedViewModalError(
                    peopleText('filters.duplicateFilterName', 'A saved filter with this name already exists.'),
                    '#peopleSavedViewName'
                );

                return;
            }

            if (isEdit)
            {
                const wasActive =
                    state.peopleSavedViewId
              === existingView.id;

                existingView.name =
                    submittedName === name ? existingView.name : submittedName;

                existingView.description =
                    submittedDescription === description ? existingView.description : submittedDescription;

                existingView.filters =
                    peopleFiltersWithDefaults(
                        normalizedFilters
                    );

                if (wasActive)
                {
                    clearPeopleSelection();

                    state.peopleSavedView =
                        peopleSavedViewText(existingView, 'name');

                    state.peopleFilters =
                        peopleFiltersWithDefaults(
                            normalizedFilters
                        );
                }

                closeModal();
                renderPeople();
                showToast(
                    peopleText('filters.filterUpdated', 'Filter updated.')
                );

                return;
            }

            const id =
                `people-view-${Date.now()}`;

            const savedFilters =
                peopleFiltersWithDefaults(
                    normalizedFilters
                );

            peopleSavedViews.push({
                id,
                projectId: currentProjectId(),
                name:
              submittedName,

                description:
              submittedDescription,

                filters:
              savedFilters
            });

            clearPeopleSelection();

            state.peopleSavedViewId =
                id;

            state.peopleSavedView =
                submittedName;

            state.peopleFilters =
                peopleFiltersWithDefaults(
                    savedFilters
                );

            state.peopleView =
                'directory';

            closeModal();
            renderPeople();
            showToast(
                peopleText('filters.filterCreated', 'Filter created.')
            );
        }
    );
}

function openCreatePeopleFilterModal()
{
    openPeopleSavedViewModal({
        mode:
          'create',

        initialName:
          '',

        initialDescription:
          '',

        initialFilters:
          peopleFiltersWithDefaults(
              defaultPeopleFilters
          )
    });
}

function openSavePeopleViewModal()
{
    if (!hasActivePeopleFilters())
    {
        showToast(peopleText('filters.requireFilterBeforeSave', 'Add filters before saving a filter.'));
        return;
    }

    openPeopleSavedViewModal({
        mode: 'create',
        initialName: generatePeopleSavedViewName(),
        initialDescription: '',
        initialFilters: peopleFiltersWithDefaults()
    });
}

function openEditPeopleFilterModal(viewId)
{
    openPeopleSavedViewModal({
        mode: 'edit',
        viewId
    });
}

function openPeopleSavedViewMenu(viewId, anchor)
{
    closeMenu();
    closePeopleFilterPopover();

    const view = peopleProjectSavedViews().find(item => item.id === viewId);
    if (!view || !anchor) return;

    const viewName = peopleSavedViewText(view, 'name');
    const menu = document.createElement('div');

    menu.className = 'menu-popover app-action-menu';
    menu.id = 'projectMenu';
    menu.dataset.i18nMigrated = 'true';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `${peopleText('common.actionsFor', 'Actions for')} ${viewName}`);

    menu.innerHTML = `
        <button
          type="button"
          role="menuitem"
          data-people-saved-view-action="edit">
          ${escapeHtml(peopleText('filters.editFilter', 'Edit filter'))}
        </button>

        <button
          class="danger"
          type="button"
          role="menuitem"
          data-people-saved-view-action="delete">
          ${escapeHtml(peopleText('filters.deleteFilter', 'Delete filter'))}
        </button>
      `;

    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener('click', event =>
    {
        const actionButton = event.target.closest(
            '[data-people-saved-view-action]'
        );

        if (!actionButton) return;

        const action = actionButton.dataset.peopleSavedViewAction;

        closeMenu();

        if (action === 'edit')
        {
            openEditPeopleFilterModal(viewId);
        }

        if (action === 'delete')
        {
            openDeletePeopleFilterConfirm(viewId);
        }
    });

    menu.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape') return;

        event.preventDefault();
        closeMenu();
        anchor.focus();
    });

    bindMenuLifecycle(anchor);
}

function openDeletePeopleFilterConfirm(viewId)
{
    const view = peopleProjectSavedViews().find(item => item.id === viewId);
    if (!view)
    {
        showToast(peopleText('filters.savedFilterNotFound', 'Saved filter not found.'));
        return;
    }

    const viewName = peopleSavedViewText(view, 'name');

    openModal(`
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deletePeopleFilterTitle"
          data-i18n-migrated>

          <div class="modal-header">
            <div>
              <h2 id="deletePeopleFilterTitle">${escapeHtml(peopleText('filters.deleteFilterTitle', 'Delete filter?'))}</h2>
              <p>${escapeHtml(peopleText('filters.deleteFilterBody', 'This action cannot be undone.'))}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            <div class="people-filter-delete-copy">
              <strong data-user-content>${escapeHtml(viewName)}</strong>
              ${escapeHtml(peopleText('filters.willBeRemovedFromSavedFilters', 'will be removed from Saved filters.'))}
            </div>
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(peopleText('common.cancel', 'Cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              id="confirmDeletePeopleFilter">
              ${escapeHtml(peopleText('filters.deleteFilter', 'Delete filter'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector('#confirmDeletePeopleFilter')
        ?.addEventListener('click', () =>
        {
            deletePeopleSavedView(viewId);
        });
}

function deletePeopleSavedView(viewId)
{
    const index = peopleSavedViews.findIndex(view => view.id === viewId && view.projectId === currentProjectId());
    if (index < 0)
    {
        closeModal();
        showToast(peopleText('filters.savedFilterNotFound', 'Saved filter not found.'));
        return;
    }

    const wasActive = state.peopleSavedViewId === viewId;

    peopleSavedViews.splice(index, 1);

    if (wasActive)
    {
        clearPeopleSelection();
        state.peopleSavedViewId = '';
        state.peopleSavedView = 'All people';
        state.peopleFilters =
            peopleFiltersWithDefaults(
                defaultPeopleFilters
            );
        state.peopleView = 'directory';
    }

    closeModal();
    renderPeople();
    showToast(peopleText('filters.filterDeleted', 'Filter deleted.'));
}

function applyPeopleSavedView(
    viewId
)
{
    const view =
        peopleProjectSavedViews().find(
            item =>
                item.id === viewId
        );

    if (!view)
    {
        return;
    }

    clearPeopleSelection();

    state.peopleSavedViewId =
        view.id;

    state.peopleSavedView =
        view.name;

    state.peopleFilters =
        peopleFiltersWithDefaults(
            view.filters
        );

    state.peopleView =
        'directory';

    renderPeople();
}

function openPeopleActionsMenu(
    personId,
    anchor,
    {
        includeProfile = true, includeDefaultPerson = false
    } = {}
)
{
    const openMenu = document.getElementById('projectMenu');
    if (openMenu?.classList.contains('people-row-menu') && openMenu.dataset.personId === personId
        && (menuLifecycleAnchor === anchor || (anchor.id && menuLifecycleAnchor?.id === anchor.id)))
    {
        closeMenu();
        return;
    }
    closeMenu();
    closePeopleFilterPopover();

    const person = getPerson(personId);

    if (!person || !anchor) return;

    const isDefaultPerson = includeDefaultPerson && treeDefaultPersonId(person.projectId) === person.id;

    const menu =
        document.createElement('div');

    menu.className =
        'menu-popover app-action-menu people-row-menu';

    menu.id = 'projectMenu';
    menu.dataset.personId = personId;
    menu.dataset.i18nMigrated = 'true';

    menu.setAttribute(
        'role',
        'menu'
    );

    const personLabel = peopleDisplayPersonName(person) || peopleText('common.person', 'Person').toLowerCase();
    menu.setAttribute(
        'aria-label',
        `${peopleText('common.actionsFor', 'Actions for')} ${personLabel}`
    );

    menu.innerHTML = `
        ${includeProfile
            ? `
            <button
              type="button"
              role="menuitem"
              data-people-action="profile">
              ${escapeHtml(peopleText('review.openProfile', 'Open profile'))}
            </button>
          `
            : ''}

        <button
          type="button"
          role="menuitem"
          data-people-action="tree">
          ${escapeHtml(peopleText('profile.showInTree', 'Show in Family Tree'))}
        </button>

        ${includeDefaultPerson ? `
        <button type="button" role="menuitem" data-people-action="default-person" ${isDefaultPerson ? 'disabled' : ''}>
          ${escapeHtml(isDefaultPerson ? peopleText('filters.defaultPerson', 'Default person') : peopleText('filters.setAsDefaultPerson', 'Set as default person'))}
        </button>` : ''}
        <button
          type="button"
          role="menuitem"
          data-people-action="board">
          ${escapeHtml(peopleText('filters.addToGeneographBoard', 'Add to Geneograph board'))}
        </button>

        <button
          type="button"
          role="menuitem"
          data-people-action="relationships">
          ${escapeHtml(peopleText('relationships.manageRelationships', 'Manage relationships'))}
        </button>

        <button
          type="button"
          role="menuitem"
          class="danger"
          data-people-action="delete">
          ${escapeHtml(peopleText('directory.deletePerson', 'Delete person'))}
        </button>
      `;

    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest('[data-people-action]')
                    ?.dataset.peopleAction;

            if (!action) return;

            closeMenu();

            if (action === 'profile')
            {
                openPeopleProfileFromRow(
                    person.id
                );
            }

            if (action === 'edit')
            {
                openEditPersonModal(
                    person.id
                );
            }

            if (action === 'tree')
            {
                showPersonInFamilyTree(
                    person.id
                );
            }

            if (action === 'default-person')
            {
                const project = currentProject();
                const selected = getPerson(person.id);
                if (!project || !selected || selected.deleted || selected.projectId !== project.id
                    || treeDefaultPersonId(project.id) === selected.id) return;
                project.defaultPersonId = selected.id;
                touchProjectModified(project, ['projects']);
                showToast(peopleText('filters.defaultPersonUpdated', 'Default person updated'));
            }

            if (action === 'board')
            {
                openGeneographBoardChooser([person.id]);
            }

            if (action === 'relationships')
            {
                openManageRelationshipsModal(person.id, state.activeModule === 'Family Tree' ? 'tree' : 'people');
            }

            if (action === 'delete')
            {
                openDeletePeopleConfirm([
                    person.id
                ]);
            }
        }
    );

    bindMenuLifecycle(anchor);
}

