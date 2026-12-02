function renderPlaces(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return renderPlacesWithDiagnosticsBody(...args);
    return appPerf.run('Places', 'render', () => renderPlacesWithDiagnosticsBody(...args));
}

function renderPlacesWithDiagnosticsBody()
{
    invalidateLinkedPlaceDismissals([currentProjectId()]);
    appNavigationObserve();
    if (
        ![
            'all',
            'review'
        ].includes(state.placesView)
    )
    {
        state.placesView = 'all';
    }

    if (
        ![
            'map',
            'list'
        ].includes(
            state.placesViewMode
        )
    )
    {
        state.placesViewMode =
            'map';
    }

    state.placesFilters =
        placeFiltersWithDefaults();

    if (state.placesView === 'review')
    {
        destroyPlacesMap();
    }
    else state.selectedPlaceReviewPairKey = '';

    const list = filteredPlaces();
    const owners = projectPlaceReferenceOwners(currentProjectId());
    renderPlacesSidebar(list, owners);
    renderPlacesMain(list, owners);
}

function renderPlacesSidebar(list, owners)
{
    const issueCount = placeReviewPlaceCount(currentProjectId(), owners);

    const savedFilters =
        placeSavedFiltersForProject();

    const savedFilterMarkup =
        savedFilters
            .map(savedFilter =>
            {
                const active =
                    state.placesSavedFilterId
                === savedFilter.id;

                return `
              <div
                class="
                  people-saved-filter-row
                  ${active ? 'active' : ''}
                ">

                <button
                  class="
                    people-saved-filter-main
                  "
                  type="button"
                  data-place-saved-filter="${
                        escapeHtml(
                            savedFilter.id
                        )
                    }"
                  title="${
                        escapeHtml(
                            savedFilter.name
                        )
                    }">

                  ${icon.folder}

                  <span
                    class="
                      people-saved-filter-name
                    ">
                    ${
                        escapeHtml(
                            savedFilter.name
                        )
                    }
                  </span>
                </button>

                <button
                  class="
                    more-button
                    people-saved-filter-more
                  "
                  type="button"
                  data-place-saved-filter-menu="${
                        escapeHtml(
                            savedFilter.id
                        )
                    }"
                  aria-label="Actions for ${
                        escapeHtml(
                            savedFilter.name
                        )
                    }"
                  aria-haspopup="menu">

                  ${icon.more}
                </button>
              </div>
            `;
            })
            .join('');

    sidebar.innerHTML = `
        <nav
          class="places-sidebar"
          aria-label="Places navigation">

          <div class="places-sidebar-section">
            <div class="side-section-title">
              Navigation
            </div>

            <div class="side-nav places-nav">
              <button
                class="side-link ${
                    state.placesView === 'all'
                  && !state.placesSavedFilterId
                  && !hasActivePlaceFilters()
                        ? 'active'
                        : ''
                }"
                type="button"
                data-places-view="all">

                ${icon.mapPin}
                <span>All places</span>
              </button>

              <button
                class="side-link ${
                    state.placesView === 'review'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-places-view="review">

                ${icon.warning}
                <span>Needs review</span>

                <span class="side-nav-review-count">
                  ${issueCount}
                </span>
              </button>
            </div>
          </div>

          ${typeof renderGedcomMatchingStatus === 'function'
              ? renderGedcomMatchingStatus(currentProjectId(), { placement: 'places' }) : ''}

          ${state.placesView === 'review' ? '' : `<div class="places-sidebar-section">
            <div class="side-section-title">
              Countries
            </div>

            <div
              class="places-country-tree"
              aria-label="Places by country">
              ${renderPlacesCountryTree(list ?? filteredPlaces())}
            </div>
          </div>

          <div class="places-sidebar-section">
            <div
              class="
                side-section-title
                with-add
              ">

              <span>Saved filters</span>

              <button
                class="side-add-button"
                type="button"
                id="placesSavedFilterPlus"
                aria-label="Create saved filter"
                title="Create saved filter">

                ${icon.plus}
              </button>
            </div>

            <div
              class="
                side-nav
                places-saved-filter-list
              ">

              ${
                    savedFilterMarkup
                || `
                  <p
                    class="
                      places-sidebar-empty
                    ">
                    No saved filters
                  </p>
                `
                }
            </div>
          </div>`}
        </nav>
      `;

    bindPlacesSidebarControls();
    if (typeof bindGedcomMatchingStatus === 'function') bindGedcomMatchingStatus(sidebar);
}

function renderPlacesCountryTree(list = filteredPlaces())
{
    const countries = new Map();
    list.forEach(place =>
    {
        const country = placeCountryId(place);
        if (!countries.has(country)) countries.set(country, []);
        countries.get(country).push(place);
    });
    return [...countries.entries()].sort(([a], [b]) => placeCountryLabel(a).localeCompare(placeCountryLabel(b))).map(([country, places]) =>
    {
        const expanded = state.placesExpandedCountries?.some(value => placeCountryFilterId(value) === country);
        return `<div class="places-country-group">
          <button class="places-country-row" type="button" data-place-country-disclosure="${escapeHtml(country)}" aria-expanded="${expanded}"><span>${escapeHtml(placeCountryLabel(country))}</span>${icon.chevron}</button>
          <div class="places-country-children" ${expanded ? '' : 'hidden'}>${places.sort((a, b) => a.name.localeCompare(b.name)).map(place => `<div class="places-country-place ${state.selectedPlaceId === place.id ? 'active' : ''}" data-place-tree-item="${escapeHtml(place.id)}"><button type="button" data-place-tree-select="${escapeHtml(place.id)}">${icon.mapPin}<span>${escapeHtml(placePrimaryName(place))}</span></button><button class="places-row-more" type="button" data-place-menu="${escapeHtml(place.id)}" aria-label="Actions for ${escapeHtml(placePrimaryName(place))}">${icon.more}</button></div>`).join('')}</div>
        </div>`;
    }).join('') || '<p class="places-sidebar-empty">No places</p>';
}

function bindPlacesSidebarControls(root = sidebar)
{
    root
        .querySelectorAll(
            '[data-places-view]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    state.placesView =
                        button.dataset
                            .placesView;

                    state.placesSavedFilterId =
                        '';

                    state.placesFilters = {
                        ...defaultPlaceFilters
                    };

                    state.placesSearch = '';

                    renderPlaces();
                }
            );
        });

    root
        .querySelectorAll(
            '[data-place-country-disclosure]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const country =
                        button.dataset
                            .placeCountryDisclosure;

                    const expanded =
                        new Set(
                            state
                                .placesExpandedCountries?.map(placeCountryFilterId)
                  || []
                        );

                    if (expanded.has(country))
                    {
                        expanded.delete(country);
                    }
                    else
                    {
                        expanded.add(country);
                    }

                    state.placesExpandedCountries =
                        [...expanded];

                    renderPlacesSidebar();
                }
            );
        });

    root
        .querySelectorAll(
            '[data-place-tree-select]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    const mapView = state.placesViewMode === 'map';
                    if (mapView && event.detail > 1) return;

                    const placeId = button.dataset.placeTreeSelect;
                    selectPlace(placeId, { focusMap: mapView });
                    if (!mapView) return;

                    const place = getPlace(placeId);
                    if (!placeHasCoordinates(place))
                    {
                        setPlacesMapStatus(
                            'This place is not on the map',
                            'Choose Edit position to add a map point.'
                        );
                    }
                    else if (placesMapReady())
                    {
                        setPlacesMapStatus();
                    }
                }
            );

            button.addEventListener(
                'dblclick',
                () =>
                {
                    if (state.placesViewMode === 'list')
                    {
                        showPlaceOnMap(
                            button.dataset
                                .placeTreeSelect
                        );
                    }
                }
            );
        });

    root
        .querySelectorAll(
            '[data-place-menu]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openPlaceActionsMenu(
                        button.dataset
                            .placeMenu,
                        button
                    );
                }
            );
        });

    root
        .querySelectorAll(
            '[data-place-saved-filter]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    applyPlaceSavedFilter(
                        button.dataset
                            .placeSavedFilter
                    );
                }
            );
        });

    root
        .querySelectorAll(
            '[data-place-saved-filter-menu]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openPlaceSavedFilterMenu(
                        button.dataset
                            .placeSavedFilterMenu,
                        button
                    );
                }
            );
        });

    root
        .querySelector(
            '#placesSavedFilterPlus'
        )
        ?.addEventListener(
            'click',
            openCreatePlaceSavedFilterModal
        );
}

function applyPlaceSavedFilter(
    savedFilterId
)
{
    const savedFilter =
        placeSavedFilterById(
            savedFilterId
        );

    if (!savedFilter)
    {
        showToast(
            'Saved filter not found.'
        );

        return;
    }

    state.placesView =
        'all';

    state.placesSavedFilterId =
        savedFilter.id;

    state.placesFilters = {
        ...defaultPlaceFilters,
        ...savedFilter.filters
    };

    renderPlaces();
}

function generatePlaceSavedFilterName(
    filters = state.placesFilters
)
{
    const entries =
        activePlaceFilterEntries(
            filters
        );

    if (!entries.length)
    {
        return 'Custom place filter';
    }

    return entries
        .slice(0, 2)
        .map(([, , value]) =>
            value
        )
        .join(' - ');
}

function setPlaceSavedFilterModalError(
    message = '',
    focusSelector = ''
)
{
    const error =
        modalBackdrop
            .querySelector(
                '[data-place-saved-filter-error]'
            );

    if (error)
    {
        error.textContent =
            message;

        error.hidden =
            !message;
    }

    if (
        message
        && focusSelector
    )
    {
        modalBackdrop
            .querySelector(
                focusSelector
            )
            ?.focus();
    }
}

function openPlaceSavedFilterModal({
    mode = 'create',
    savedFilterId = '',
    initialName = '',
    initialDescription = '',
    initialFilters =
        defaultPlaceFilters
} = {})
{
    const isEdit =
        mode === 'edit';

    const existing =
        isEdit
            ? placeSavedFilterById(
                savedFilterId
            )
            : null;

    if (
        isEdit
        && !existing
    )
    {
        showToast(
            'Saved filter not found.'
        );

        return;
    }

    const name =
        existing?.name
        || initialName;

    const description =
        existing?.description
        || initialDescription;

    const filters =
        placeFiltersWithDefaults(
            existing?.filters
          || initialFilters
        );

    const title =
        isEdit
            ? 'Edit filter'
            : 'Create filter';

    const subtitle =
        isEdit
            ? 'Update the name, description, or filter conditions.'
            : 'Create a reusable filter for Places.';

    const submitLabel =
        isEdit
            ? 'Save changes'
            : 'Create filter';

    openModal(`
        <div
          class="
            modal
            people-saved-view-modal
            places-saved-filter-modal
          "
          role="dialog"
          aria-modal="true"
          aria-labelledby="placeSavedFilterModalTitle">

          <div class="modal-header">
            <div>
              <h2
                id="placeSavedFilterModalTitle">
                ${escapeHtml(title)}
              </h2>

              <p>
                ${escapeHtml(subtitle)}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close>
              ${icon.close}
            </button>
          </div>

          <form id="placeSavedFilterForm">
            <div
              class="
                modal-body
                people-saved-view-body
              ">

              <div
                class="
                  people-saved-view-identity
                ">

                <div class="field">
                  <label
                    for="placeSavedFilterName">
                    Name
                  </label>

                  <input
                    id="placeSavedFilterName"
                    required
                    maxlength="80"
                    value="${
                        escapeHtml(name)
                    }"
                    placeholder="e.g. Whiskerfield places">
                </div>

                <div class="field">
                  <label
                    for="placeSavedFilterDescription">
                    Description
                  </label>

                  <textarea
                    id="placeSavedFilterDescription"
                    placeholder="Optional description">${
                        escapeHtml(
                            description
                        )
                    }</textarea>
                </div>
              </div>

              <section
                class="
                  people-saved-view-filters
                "
                aria-labelledby="placeSavedFilterFieldsTitle">

                <div
                  class="
                    people-saved-view-section-header
                  ">

                  <div>
                    <h3
                      id="placeSavedFilterFieldsTitle">
                      Filters
                    </h3>

                    <p>
                      Choose at least one condition
                      for this saved filter.
                    </p>
                  </div>

                  <button
                    class="
                      panel-action
                      people-saved-view-clear
                    "
                    type="button"
                    data-place-saved-filter-clear>
                    Clear filters
                  </button>
                </div>

                <div class="people-filter-grid">
                  ${renderPlaceFilterFields(
                        filters,
                        'place-saved-filter'
                    )}
                </div>

                <p
                  class="
                    people-saved-view-error
                  "
                  data-place-saved-filter-error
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
                Cancel
              </button>

              <button
                class="button primary"
                type="submit">
                ${escapeHtml(
                    submitLabel
                )}
              </button>
            </div>
          </form>
        </div>
      `);

    const form =
        modalBackdrop
            .querySelector(
                '#placeSavedFilterForm'
            );

    const nameInput =
        modalBackdrop
            .querySelector(
                '#placeSavedFilterName'
            );

    nameInput?.focus();

    modalBackdrop
        .querySelector(
            '[data-place-saved-filter-clear]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                resetPlaceFilterFields(
                    form
                );

                setPlaceSavedFilterModalError();
            }
        );

    form?.addEventListener(
        'input',
        () =>
        {
            setPlaceSavedFilterModalError();
        }
    );

    form?.addEventListener(
        'change',
        () =>
        {
            setPlaceSavedFilterModalError();
        }
    );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const submittedName =
                nameInput
                    ?.value
                    .trim()
            || '';

            const submittedDescription =
                modalBackdrop
                    .querySelector(
                        '#placeSavedFilterDescription'
                    )
                    ?.value
                    .trim()
            || '';

            const submittedFilters =
                readPlaceFilterFields(
                    form
                );

            if (!submittedName)
            {
                setPlaceSavedFilterModalError(
                    'Enter a filter name.',
                    '#placeSavedFilterName'
                );

                return;
            }

            const yearError =
                placeFilterYearError(
                    submittedFilters
                );

            if (yearError)
            {
                setPlaceSavedFilterModalError(
                    yearError,
                    '[data-place-filter-input="yearFrom"]'
                );

                return;
            }

            if (
                !hasActivePlaceFilters(
                    submittedFilters
                )
            )
            {
                setPlaceSavedFilterModalError(
                    'Choose at least one filter option.',
                    '[data-place-filter-input]'
                );

                return;
            }

            const duplicate =
                placeSavedFiltersForProject()
                    .find(savedFilter =>
                        savedFilter.id
                  !== savedFilterId
                && savedFilter.name
                    .trim()
                    .toLowerCase()
                  === submittedName
                      .toLowerCase()
                    );

            if (duplicate)
            {
                setPlaceSavedFilterModalError(
                    'A saved filter with this name already exists.',
                    '#placeSavedFilterName'
                );

                return;
            }

            if (isEdit)
            {
                const wasActive =
                    state.placesSavedFilterId
                === existing.id;

                existing.name =
                    submittedName;

                existing.description =
                    submittedDescription;

                existing.filters = {
                    ...submittedFilters
                };

                existing.updatedAt =
                    new Date()
                        .toISOString();

                if (wasActive)
                {
                    state.placesFilters = {
                        ...submittedFilters
                    };
                }

                closeModal();
                renderPlaces();

                showToast(
                    'Filter updated.'
                );

                return;
            }

            const savedFilter = {
                id:
              uniquePlaceSavedFilterId(),

                projectId:
              currentProjectId(),

                name:
              submittedName,

                description:
              submittedDescription,

                filters: {
                    ...submittedFilters
                },

                createdAt:
              new Date()
                  .toISOString(),

                updatedAt:
              new Date()
                  .toISOString()
            };

            sampleData
                .placeSavedFilters
                .push(savedFilter);

            state.placesView =
                'all';

            state.placesSavedFilterId =
                savedFilter.id;

            state.placesFilters = {
                ...submittedFilters
            };

            closeModal();
            renderPlaces();

            showToast(
                'Filter created.'
            );
        }
    );
}

function openCreatePlaceSavedFilterModal()
{
    openPlaceSavedFilterModal({
        mode: 'create',
        initialFilters: {
            ...defaultPlaceFilters
        }
    });
}

function openSaveCurrentPlaceFilterModal()
{
    if (!hasActivePlaceFilters())
    {
        showToast(
            'Add filters before saving a filter.'
        );

        return;
    }

    openPlaceSavedFilterModal({
        mode: 'create',
        initialName:
          generatePlaceSavedFilterName(),

        initialFilters:
          placeFiltersWithDefaults()
    });
}

function openEditPlaceSavedFilterModal(
    savedFilterId
)
{
    openPlaceSavedFilterModal({
        mode: 'edit',
        savedFilterId
    });
}

function openPlaceSavedFilterMenu(
    savedFilterId,
    anchor
)
{
    closeMenu();

    const savedFilter =
        placeSavedFilterById(
            savedFilterId
        );

    if (
        !savedFilter
        || !anchor
    )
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

    menu.setAttribute(
        'role',
        'menu'
    );

    menu.setAttribute(
        'aria-label',
        `Actions for ${savedFilter.name}`
    );

    menu.innerHTML = `
        <button
          type="button"
          role="menuitem"
          data-place-saved-filter-action="edit">
          Edit filter
        </button>

        <button
          class="danger"
          type="button"
          role="menuitem"
          data-place-saved-filter-action="delete">
          Delete filter
        </button>
      `;

    document.body
        .appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-place-saved-filter-action]'
                    )
                    ?.dataset
                    .placeSavedFilterAction;

            if (!action)
            {
                return;
            }

            closeMenu();

            if (action === 'edit')
            {
                openEditPlaceSavedFilterModal(
                    savedFilter.id
                );
            }
            else if (
                action === 'delete'
            )
            {
                openDeletePlaceSavedFilterConfirm(
                    savedFilter.id
                );
            }
        }
    );

    bindMenuLifecycle(anchor);
}

function openDeletePlaceSavedFilterConfirm(
    savedFilterId
)
{
    const savedFilter =
        placeSavedFilterById(
            savedFilterId
        );

    if (!savedFilter)
    {
        showToast(
            'Saved filter not found.'
        );

        return;
    }

    openModal(`
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deletePlaceSavedFilterTitle">

          <div class="modal-header">
            <div>
              <h2
                id="deletePlaceSavedFilterTitle">
                Delete saved filter?
              </h2>

              <p>
                Places and linked records
                will not be deleted.
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close>
              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            <div class="people-filter-delete-copy">
              <strong>
                ${escapeHtml(
                    savedFilter.name
                )}
              </strong>
            </div>
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              Cancel
            </button>

            <button
              class="button danger"
              type="button"
              id="confirmDeletePlaceSavedFilter">
              Delete filter
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '#confirmDeletePlaceSavedFilter'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const wasActive =
                    state.placesSavedFilterId
                === savedFilter.id;

                sampleData
                    .placeSavedFilters =
                        (
                            sampleData
                                .placeSavedFilters
                  || []
                        )
                            .filter(item =>
                                item.id
                      !== savedFilter.id
                            );

                if (wasActive)
                {
                    state.placesSavedFilterId =
                        '';

                    state.placesFilters = {
                        ...defaultPlaceFilters
                    };

                    state.placesView =
                        'all';
                }

                closeModal();
                renderPlaces();

                showToast(
                    'Filter deleted.'
                );
            }
        );
}

function filteredPlaces()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return filteredPlacesWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Places');
    if (!trace) return filteredPlacesWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'query', () => filteredPlacesWithDiagnosticsBody());
    appPerf.count(trace, 'recordsMatched', result.length, true);
    return result;
}

function filteredPlacesWithDiagnosticsBody()
{
    let list =
        projectPlaces();

    const filters =
        placeFiltersWithDefaults();

    const query =
        String(
            state.placesSearch || ''
        )
            .trim()
            .toLowerCase();

    if (query)
    {
        list =
            list.filter(place =>
                [
                    place.name,
                    placePrimaryName(place),
                    placeSecondaryName(place),
                    placeCountry(place),
                    ...placeAlternativeNames(
                        place
                    )
                ]
                    .join(' ')
                    .toLowerCase()
                    .includes(query)
            );
    }

    const context = list.length && (filters.personId || filters.surname || filters.eventType || filters.yearFrom || filters.yearTo)
        ? createPlaceFilterContext() : null;
    list = list.filter(place => placeMatchesFilters(place, filters, context));

    return appSortRecords(list, {
        field:
          state.placesSort,

        direction:
          state.placesSortDirection,

        extractors: {
            name: {
                type: 'text',

                get: place =>
                    placePrimaryName(place)
              || place.name
            },

            updated: {
                type: 'number',

                get: place =>
                    appSortTimestamp(
                        place.updatedAt
                    )
            },

            created: {
                type: 'number',

                get: place =>
                    appSortTimestamp(
                        place.createdAt
                    )
            }
        },

        getFallback:
          place => place.name
    });
}

function placesPageTitle()
{
    if (
        state.placesSavedFilterId
    )
    {
        return (
            placeSavedFilterById(
                state.placesSavedFilterId
            )?.name
          || 'Saved filter'
        );
    }

    if (
        hasActivePlaceFilters()
    )
    {
        return 'Filtered places';
    }

    return 'Places';
}

function placesPageSubtitle()
{
    if (
        state.placesSavedFilterId
    )
    {
        const savedFilter =
            placeSavedFilterById(
                state.placesSavedFilterId
            );

        return (
            savedFilter?.description
          || 'Explore places matching this saved genealogy filter.'
        );
    }

    if (
        hasActivePlaceFilters()
    )
    {
        return 'Explore places matching the active genealogy filters.';
    }

    return 'Map and organize the places connected to your family history.';
}

function openPlacesNeedsReview(placeId)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return openPlacesNeedsReviewWithDiagnosticsBody(placeId);
    return appPerf.run('Places', 'review', () => openPlacesNeedsReviewWithDiagnosticsBody(placeId));
}

function openPlacesNeedsReviewWithDiagnosticsBody(placeId = '')
{
    state.placesView = 'review';
    state.selectedPlaceReviewPairKey = '';
    state.placesSavedFilterId = '';
    state.placesFilters = { ...defaultPlaceFilters };
    if (placeId) state.selectedPlaceId = placeId;
    state.placesReviewFocusId = placeId;
    renderPlaces();
}

function selectedPlaceFromVisibleList(list)
{
    const selected = selectedPlaceFromList(list);
    state.selectedPlaceId = selected?.id || null;
    return selected;
}

function placesInspectorShellClasses()
{
    return [
        'places-shell',
        state.placesInspectorCollapsed ? 'inspector-collapsed' : ''
    ].filter(Boolean).join(' ');
}

function renderPlacesInspectorAside(place, pair, owners)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return renderPlacesInspectorAsideWithDiagnosticsBody(place, pair, owners);
    const trace = appPerf.currentDetailed('Places');
    if (!trace) return renderPlacesInspectorAsideWithDiagnosticsBody(place, pair, owners);
    const result = appPerf.measure(trace, 'evidence', () => renderPlacesInspectorAsideWithDiagnosticsBody(place, pair, owners));
    return result;
}

function renderPlacesInspectorAsideWithDiagnosticsBody(place, pair = null, owners)
{
    return `<aside class="places-inspector ${state.placesInspectorCollapsed ? 'collapsed' : ''}" data-places-inspector
        aria-label="${escapeHtml(t(pair ? 'Possible duplicate' : 'Selected place inspector'))}">${pair
            ? renderPlacesDuplicateInspector(pair) : renderPlacesInspector(place, owners)}</aside>`;
}

function placeReviewT(key)
{
    return t(state.language === 'ru' && ['Dismiss', 'Dismissed', 'Restore'].includes(key)
        ? `Places review: ${key}` : key);
}

function placeReviewMatchesSearch(item, query)
{
    if (!query) return true;
    if (item.pair)
        return [item.pair.left, item.pair.right].flatMap(place =>
            [placePrimaryName(place), placeSecondaryName(place), ...placeAlternativeNames(place)])
            .concat(item.pair.reasons.map(t), t('Possible duplicates'), item.dismissal ? placeReviewT('Dismissed') : '', item.dismissal?.reason || '')
            .join(' ').toLowerCase().includes(query);
    const { place, issue, dismissal } = item;
    const label = issue.type === 'invalid_coordinates'
        ? t('Coordinates need correction')
        : t(issue.type === 'unlinked' ? 'Unlinked places' : 'Missing map positions');
    return [
        placePrimaryName(place),
        placeSecondaryName(place),
        ...placeAlternativeNames(place),
        t(issue.title),
        label,
        dismissal ? placeReviewT('Dismissed') : '',
        dismissal ? placeReviewDismissalReason(dismissal) : '',
        dismissal ? t(placeReviewDismissalReason(dismissal)) : ''
    ].join(' ').toLowerCase().includes(query);
}

function placesReviewGroups(owners = projectPlaceReferenceOwners(currentProjectId()))
{
    const query = String(state.placesSearch || '').trim().toLowerCase();
    const active = projectPlaces().flatMap(place => getActivePlaceReviewIssues(place, owners)
            .map(issue => ({ place, issue, dismissal: null })));
    const dismissed = getDismissedPlaceReviewItems(owners)
        .map(({ place, issue, review }) => ({
            place, issue: review, dismissal: issue
        }));
    const pairs = getPlaceDuplicatePairs().map(pair => ({
        place: pair.left, pair, issue: { type: 'possible_duplicate' },
        dismissal: placeDuplicateDismissal(pair)
    }));
    const sort = items => items
        .filter(item => placeReviewMatchesSearch(item, query))
        .sort((a, b) => placePrimaryName(a.place)
            .localeCompare(placePrimaryName(b.place)));

    const groups = [
        {
            key: 'possible_duplicates',
            title: 'Possible duplicates',
            description: 'Review these saved places before deciding whether to merge them.',
            empty: 'No possible duplicates found.',
            items: sort(pairs.filter(item => !item.dismissal))
        },
        {
            key: 'invalid_coordinates',
            title: 'Coordinates need correction',
            description: 'The saved coordinates are incomplete or outside the valid range.',
            items: sort(active.filter(item => item.issue.type === 'invalid_coordinates'))
        },
        {
            key: 'missing_coordinates',
            title: 'Missing map positions',
            description: 'These places have no identified map position. An exact position is optional.',
            empty: 'No map positions are missing.',
            items: sort(active.filter(item => item.issue.type === 'missing_coordinates'))
        },
        {
            key: 'unlinked',
            title: 'Unlinked places',
            description: 'Review places that have no linked project records.',
            empty: 'No unlinked places.',
            items: sort(active.filter(item => item.issue.type === 'unlinked'))
        },
        {
            key: 'dismissed',
            title: 'Dismissed',
            description: 'Dismissed warnings can be restored or given an updated reason.',
            empty: 'No dismissed review items.',
            items: sort([...dismissed, ...pairs.filter(item => item.dismissal)])
        }
    ];
    const dismissedGroup = groups.pop();
    const visibleGroups = groups.filter(group =>
        group.key !== 'invalid_coordinates' || group.items.length > 0);
    visibleGroups.sort((left, right) => right.items.length - left.items.length);
    visibleGroups.push(dismissedGroup);

    return { groups: visibleGroups };
}

function placeReviewConnectionTotal(place, owners)
{
    return placeLiveReferenceCount(place, owners);
}

function renderPlaceReviewListRow(item, owners)
{
    if (item.pair) return renderPlaceDuplicateReviewRow(item, owners);
    const { place, issue, dismissal } = item;
    const placeId = escapeHtml(place.id);
    const issueType = escapeHtml(issue.type);
    const placeName = escapeHtml(placePrimaryName(place));
    const linked = placeReviewConnectionTotal(place, owners);
    const selected = !state.selectedPlaceReviewPairKey && place.id === state.selectedPlaceId;
    const issueLabel = issue.type === 'invalid_coordinates'
        ? t('Coordinates need correction')
        : t(issue.type === 'unlinked' ? 'No linked records' : 'No map position');
    const actions = dismissal
        ? `<button class="button ghost places-review-quiet-button" type="button"
              data-place-review-edit-reason="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(t('Edit reason'))}</button>
            <button class="button secondary places-review-restore-button" type="button"
              data-place-review-restore="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(placeReviewT('Restore'))}</button>`
        : `<button class="button ${issue.type === 'unlinked' ? 'danger' : 'secondary places-review-position-button'}" type="button"
              data-place-review-fix="${placeId}"
              data-place-review-type="${issueType}">
              <span class="places-review-position-icon" aria-hidden="true">${issue.type === 'unlinked' ? icon.trash : icon.mapPin}</span>
              <span>${escapeHtml(t(issue.actionLabel))}</span></button>
            <button class="button ghost places-review-quiet-button" type="button"
              data-place-review-dismiss="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(issue.type === 'unlinked' ? t('Keep') : placeReviewT('Dismiss'))}</button>`;
    const matching = !dismissal && issue.type === 'missing_coordinates' && typeof gedcomPlaceReviewDiagnostic === 'function'
        ? gedcomPlaceReviewDiagnostic(place) : null;
    const reason = dismissal ? placeReviewDismissalReason(dismissal) : '';
    const localizedReason = reason === PLACE_REVIEW_DEFAULT_MISSING_REASON
        ? t(reason)
        : reason;
    const reasonMarkup = dismissal
        ? `<div class="places-review-reason" data-place-review-reason-editor>
              <p data-place-review-reason-display>
                <strong>${escapeHtml(t('Dismissal reason'))}:</strong>
                ${escapeHtml(localizedReason || t('No reason provided'))}
              </p>
              <form hidden data-place-review-reason-form
                data-place-review-place="${placeId}" data-place-review-type="${issueType}">
                <label for="placeReviewReason-${placeId}-${issueType}">${escapeHtml(t('Dismissal reason'))}</label>
                <textarea id="placeReviewReason-${placeId}-${issueType}" maxlength="240"
                  rows="2">${escapeHtml(localizedReason)}</textarea>
                <div class="places-review-reason-actions">
                  <button class="button primary" type="submit">${escapeHtml(t('Save reason'))}</button>
                  <button class="button secondary" type="button" data-place-review-cancel-reason>
                    ${escapeHtml(t('Cancel'))}
                  </button>
                </div>
              </form>
            </div>`
        : '';
    return `<div class="places-list-row places-review-list-row
          ${selected ? 'active' : ''}" data-place-id="${placeId}"
          role="listitem" tabindex="0"
          aria-label="${escapeHtml(`${issueLabel}: ${placePrimaryName(place)}`)}" ${selected ? 'aria-current="true"' : ''}>
        <div class="places-review-place-info">
          <span class="places-review-item-heading">${escapeHtml(issueLabel)}</span>
          <strong>${placeName}</strong>
          ${placeSecondaryName(place) ? `<span>${escapeHtml(placeSecondaryName(place))}</span>` : ''}
          <small>${escapeHtml(t('Linked records'))}: ${linked}</small>
          ${matching ? `<small>${escapeHtml(t(matching.label))}</small>${matching.detail ? `<small>${escapeHtml(matching.detail)}</small>` : ''}` : ''}
          ${reasonMarkup}
        </div>
        <div class="places-review-row-actions">${matching?.retry ? `<button class="button ghost places-review-quiet-button" type="button" data-place-review-retry="${placeId}">${escapeHtml(t('Retry lookup'))}</button>` : ''}${actions}${selected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>` : ''}</div>
      </div>`;
}

function renderPlaceDuplicateReviewRow({ pair, dismissal }, owners)
{
    const placeSummary = place => {
        const coordinates = normalizePlaceCoordinates(place);
        const position = coordinates ? `${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}` : t('No coordinates');
        const radiusLabel = formatPlaceRadius(place.approximateRadiusMeters);
        const radius = radiusLabel ? ` · ${radiusLabel}` : '';
        const linked = placeReviewConnectionTotal(place, owners);
        return `<div class="places-review-pair-member"><strong data-i18n-skip>${escapeHtml(place.name)}</strong>
            ${placeAlternativeNames(place).length ? `<small data-i18n-skip>${escapeHtml(placeAlternativeNames(place).join(', '))}</small>` : ''}
            <small>${escapeHtml(position + radius)}</small><small>${escapeHtml(t('Linked records'))}: ${linked}</small></div>`;
    };
    const leftId = escapeHtml(pair.left.id);
    const rightId = escapeHtml(pair.right.id);
    const selected = state.selectedPlaceReviewPairKey === pair.key;
    const actions = dismissal
        ? `<button class="button secondary places-review-restore-button" type="button"
            data-place-pair-restore="${escapeHtml(pair.key)}">${escapeHtml(placeReviewT('Restore'))}</button>`
        : `<button class="button primary" type="button" data-place-pair-merge="${leftId}" data-place-pair-other="${rightId}">${escapeHtml(t('Merge'))}</button>
           <button class="button ghost" type="button" data-place-pair-dismiss="${leftId}" data-place-pair-other="${rightId}">${escapeHtml(t('Keep separate'))}</button>`;
    return `<div class="places-list-row places-review-list-row places-review-pair-row ${selected ? 'active' : ''}"
        role="listitem" data-place-pair-key="${escapeHtml(pair.key)}" tabindex="0"
        aria-label="${escapeHtml(`${t('Possible duplicate')}: ${pair.left.name} ↔ ${pair.right.name}`)}"
        ${selected ? 'aria-current="true"' : ''}>
        <div class="places-review-place-info">
          <span class="places-review-item-heading">${escapeHtml(t('Possible duplicate'))}</span>
          <div class="places-review-pair-names" data-i18n-skip><strong>${escapeHtml(pair.left.name)}</strong>
            <span aria-hidden="true">↔</span><strong>${escapeHtml(pair.right.name)}</strong></div>
          <div class="places-review-pair-members">${placeSummary(pair.left)}${placeSummary(pair.right)}</div>
        </div>
        <div class="places-review-row-actions">${actions}${selected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>` : ''}</div></div>`;
}

function renderPlaceReviewGroup(group, query, owners)
{
    const isOpen = group.items.length > 0
        && (Boolean(query) || Boolean(state.placesReviewExpandedGroups?.[group.key]));
    const signature = JSON.stringify(group.items.map(item => item.pair
        ? [item.pair.key, item.pair.left.updatedAt, item.pair.right.updatedAt, item.dismissal?.id,
            state.selectedPlaceReviewPairKey === item.pair.key]
        : [item.place.id, item.place.updatedAt, item.issue.type, item.dismissal?.reason,
            typeof gedcomPlaceReviewDiagnostic === 'function' ? gedcomPlaceReviewDiagnostic(item.place) : null,
            !state.selectedPlaceReviewPairKey && state.selectedPlaceId === item.place.id]));
    return `<details class="places-review-group"
        data-matching-signature="${escapeHtml(signature)}"
        data-place-review-group="${group.key}" ${isOpen ? 'open' : ''}>
        <summary>
          <strong>${escapeHtml(placeReviewT(group.title))}</strong>
          <span class="places-review-group-count ${group.key !== 'dismissed' && group.items.length > 0 ? 'is-warning' : ''}">
            ${group.items.length}
          </span>
        </summary>
        <div class="places-review-group-body">
          ${group.items.length
            ? `<p class="places-review-group-description">
                ${icon.info}
                <span>${escapeHtml(t(group.description))}</span>
              </p>`
            : ''}
          ${group.items.length
            ? `<div class="places-review-rows" role="list">
                ${group.items.map(item => renderPlaceReviewListRow(item, owners)).join('')}
              </div>`
            : `<p class="places-review-group-empty">${escapeHtml(t(group.empty))}</p>`}
        </div>
      </details>`;
}

function selectedVisiblePlaceReviewPair(groups)
{
    const selected = groups.flatMap(group => group.items.filter(item => item.pair).map(item => item.pair))
        .find(pair => pair.key === state.selectedPlaceReviewPairKey) || null;
    if (!selected) state.selectedPlaceReviewPairKey = '';
    return selected;
}

function renderPlacesNeedsReviewPage(owners = projectPlaceReferenceOwners(currentProjectId()))
{
    const review = placesReviewGroups(owners);
    const query = String(state.placesSearch || '').trim();
    const selectedPair = selectedVisiblePlaceReviewPair(review.groups);
    const visiblePlaces = review.groups.flatMap(group => group.items.flatMap(item =>
        item.pair ? [item.pair.left, item.pair.right] : [item.place]));
    const selected = selectedPair ? getPlace(state.selectedPlaceId) : selectedPlaceFromVisibleList(visiblePlaces);
    const matches = review.groups.reduce((sum, group) => sum + group.items.length, 0);
    const noResults = query && !matches
        ? `<p class="places-review-no-results" role="status">
            ${escapeHtml(t('No matching review items'))}. ${escapeHtml(t('Try a different search.'))}
          </p>`
        : '';

    replaceSharedSearchMarkup(main, `<div class="${placesInspectorShellClasses()}">
        <section class="places-main"><div class="places-review-shell">
          <header class="places-page-head places-review-head">
            <div class="places-title"><h1 class="app-page-title">${escapeHtml(t('Needs review'))}</h1>
              <p>${escapeHtml(t('Places with details that may need your attention.'))}</p>
            </div>
          </header>
          <div class="places-review-controls">
            <label class="app-search-field" aria-label="${escapeHtml(t('Search places needing review'))}">
              ${icon.search}<input id="placesReviewSearch" type="search"
                placeholder="${escapeHtml(t('Search review items...'))}"
                value="${escapeHtml(state.placesSearch || '')}">
            </label>
          </div>
          <div class="places-review-content">
            ${noResults}
            <div class="places-list-panel places-review-list-panel"
              role="region" aria-label="${escapeHtml(t('Places needing review'))}">
              ${review.groups.map(group => renderPlaceReviewGroup(group, query, owners)).join('')}
            </div>
          </div>
        </div></section>
        ${renderPlacesInspectorAside(selected, selectedPair, owners)}
      </div>`);

    bindPlacesNeedsReviewControls();
    const focusId = state.placesReviewFocusId;
    state.placesReviewFocusId = '';
    if (focusId) requestAnimationFrame(() =>
    {
        const row = main.querySelector(`.places-review-list-panel [data-place-id="${CSS.escape(focusId)}"]`);
        const details = row?.closest('[data-place-review-group]');
        if (details)
        {
            details.open = true;
            state.placesReviewExpandedGroups[details.dataset.placeReviewGroup] = true;
        }
        row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        row?.focus({ preventScroll: true });
    });
}

function rerenderPlacesReviewAfterAction(focusId = '', groupKey = '', { pair = false } = {})
{
    const scrollTop = main.querySelector('.places-review-list-panel')?.scrollTop || 0;
    renderPlaces();
    const panel = main.querySelector('.places-review-list-panel');
    if (panel) panel.scrollTop = scrollTop;
    const group = groupKey && panel?.querySelector(
        `[data-place-review-group="${CSS.escape(groupKey)}"]`
    );
    const row = focusId && group?.querySelector(
        `[${pair ? 'data-place-pair-key' : 'data-place-id'}="${CSS.escape(focusId)}"]`
    );
    if (row)
    {
        group.open = true;
        state.placesReviewExpandedGroups[groupKey] = true;
    }
    (row || group?.querySelector('summary') || panel?.querySelector('summary')
        || main.querySelector('#placesReviewSearch'))?.focus({ preventScroll: true });
}

function selectPlaceReviewPair(pairKey)
{
    const row = main.querySelector(`.places-review-list-panel [data-place-pair-key="${CSS.escape(pairKey)}"]`);
    if (!row || !getPlaceDuplicatePairs().some(pair => pair.key === pairKey)) return false;
    state.selectedPlaceReviewPairKey = pairKey;
    main.querySelectorAll('[data-place-pair-key]').forEach(item =>
    {
        const active = item.dataset.placePairKey === pairKey;
        item.classList.toggle('active', active);
        if (active) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
    });
    main.querySelectorAll('.places-review-list-row[data-place-id]').forEach(item =>
    {
        item.classList.remove('active');
        item.removeAttribute('aria-current');
    });
    rerenderPlacesInspector({ preserveScroll: false });
    main.querySelectorAll('.places-review-row-actions .mobile-item-details').forEach(button => button.remove());
    const actions = row.querySelector('.places-review-row-actions');
    if (actions) actions.insertAdjacentHTML('beforeend', `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>`);
    return true;
}

function bindPlacesNeedsReviewControls(root = main)
{
    if (root === main) bindSearchInput(main, '#placesReviewSearch', 'placesSearch', renderPlaces);
    bindPlaceListRows(root);

    root.querySelectorAll('[data-place-pair-key]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            if (!event.target.closest('button,input,select,a')) selectPlaceReviewPair(row.dataset.placePairKey);
        });
        row.addEventListener('keydown', event =>
        {
            if (!['Enter', ' '].includes(event.key) || event.target.closest('button,input,select,a')) return;
            event.preventDefault();
            selectPlaceReviewPair(row.dataset.placePairKey);
        });
    });

    root.querySelectorAll('[data-place-review-group]').forEach(details =>
    {
        details.addEventListener('toggle', () =>
        {
            state.placesReviewExpandedGroups[details.dataset.placeReviewGroup] = details.open;
        });
    });

    root.querySelectorAll('[data-place-pair-merge]').forEach(button => button.addEventListener('click', () =>
        openPlaceMergeModal(button.dataset.placePairMerge, button.dataset.placePairOther)));
    root.querySelectorAll('[data-place-pair-dismiss]').forEach(button => button.addEventListener('click', () =>
    {
        const pair = getPlaceDuplicatePairs().find(item => item.key === placeDuplicatePairKey(button.dataset.placePairDismiss, button.dataset.placePairOther));
        if (dismissPlaceDuplicatePair(pair)) rerenderPlacesReviewAfterAction(pair.key, 'dismissed', { pair: true });
    }));
    root.querySelectorAll('[data-place-pair-restore]').forEach(button => button.addEventListener('click', () =>
    {
        if (restorePlaceDuplicatePair(button.dataset.placePairRestore))
            rerenderPlacesReviewAfterAction(button.dataset.placePairRestore, 'possible_duplicates', { pair: true });
    }));

    root.querySelectorAll('[data-place-review-retry]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        if (retryGedcomPlaceMatching(button.dataset.placeReviewRetry)) button.disabled = true;
    }));
    root.querySelectorAll('[data-place-review-fix]').forEach(button => button.addEventListener('click', () =>
    {
        const placeId = button.dataset.placeReviewFix;
        selectPlace(placeId, { focusMap: false });
        if (button.dataset.placeReviewType === 'unlinked') openDeletePlaceModal(placeId, { unlinkedOnly: true });
        else openPlaceModalForCoordinateReview(placeId);
    }));

    root.querySelectorAll('[data-place-review-dismiss]').forEach(button => button.addEventListener('click', () =>
    {
        const placeId = button.dataset.placeReviewDismiss;
        const groupKey = button.dataset.placeReviewType;
        if (!dismissPlaceReviewIssue(placeId, groupKey)) return;
        rerenderPlacesReviewAfterAction('', groupKey);
        showToast(t('Review item dismissed.'));
    }));

    root.querySelectorAll('[data-place-review-restore]').forEach(button => button.addEventListener('click', () =>
    {
        const placeId = button.dataset.placeReviewRestore;
        const groupKey = button.dataset.placeReviewType;
        if (!restorePlaceReviewIssue(placeId, groupKey)) return;
        rerenderPlacesReviewAfterAction(placeId, groupKey);
        showToast(t('Review item restored.'));
    }));

    root.querySelectorAll('[data-place-review-reason-editor]').forEach(editor =>
    {
        editor.addEventListener('click', event => event.stopPropagation());
        editor.addEventListener('keydown', event => event.stopPropagation());
    });
    root.querySelectorAll('[data-place-review-edit-reason]').forEach(button => button.addEventListener('click', () =>
    {
        const row = button.closest('.places-review-list-row');
        const form = row?.querySelector('[data-place-review-reason-form]');
        const display = row?.querySelector('[data-place-review-reason-display]');
        if (!form || !display) return;
        form.hidden = false;
        display.hidden = true;
        button.hidden = true;
        row.classList.add('is-editing-reason');
        row.querySelector('[data-place-review-restore]')?.setAttribute('hidden', '');
        form.querySelector('textarea')?.focus();
    }));
    root.querySelectorAll('[data-place-review-reason-form]').forEach(form =>
    {
        const cancel = () =>
        {
            form.hidden = true;
            form.closest('.places-review-list-row')?.classList.remove('is-editing-reason');
            const display = form.closest('.places-review-list-row')
                ?.querySelector('[data-place-review-reason-display]');
            if (display) display.hidden = false;
            form.closest('.places-review-list-row')
                ?.querySelector('[data-place-review-restore]')?.removeAttribute('hidden');
            const edit = form.closest('.places-review-list-row')
                ?.querySelector('[data-place-review-edit-reason]');
            if (edit)
            {
                edit.hidden = false;
                edit.focus();
            }
        };
        form.addEventListener('submit', event =>
        {
            event.preventDefault();
            const placeId = form.dataset.placeReviewPlace;
            const issueType = form.dataset.placeReviewType;
            const entered = form.querySelector('textarea')?.value || '';
            const reason = issueType === 'missing_coordinates'
                && entered.trim() === t(PLACE_REVIEW_DEFAULT_MISSING_REASON)
                ? PLACE_REVIEW_DEFAULT_MISSING_REASON
                : entered;
            if (!updatePlaceReviewDismissalReason(placeId, issueType, reason)) return;
            rerenderPlacesReviewAfterAction(placeId, 'dismissed');
            main.querySelector(`[data-place-review-edit-reason="${CSS.escape(placeId)}"]`)
                ?.focus({ preventScroll: true });
            showToast(t('Review reason saved.'));
        });
        form.querySelector('[data-place-review-cancel-reason]')
            ?.addEventListener('click', cancel);
        form.addEventListener('keydown', event =>
        {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            event.preventDefault();
            cancel();
        });
    });

    if (root === main) bindPlacesInspectorControls(main.querySelector('[data-places-inspector]') || main);
    bindToasts(root);
}

function renderPlacesMain(list, owners)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Places')) return renderPlacesMainWithDiagnosticsBody(list, owners);
    const trace = appPerf.currentDetailed('Places');
    if (!trace) return appPerf.run('Places', 'query', () =>
        appPerf.measure(appPerf.currentDetailed('Places'), 'markup', () => renderPlacesMainWithDiagnosticsBody(list, owners)));
    const result = appPerf.measure(trace, 'markup', () => renderPlacesMainWithDiagnosticsBody(list, owners));
    return result;
}

function renderPlacesMainWithDiagnosticsBody(list, owners)
{
    if (state.placesView === 'review')
    {
        renderPlacesNeedsReviewPage(owners);
        return;
    }

    list ??= filteredPlaces();
    if (list.length) owners ??= projectPlaceReferenceOwners(currentProjectId());

    const selected =
        selectedPlaceFromVisibleList(list);

    const isPlacesListView =
        state.placesViewMode === 'list';
    const activeFilterCount =
        activePlaceFilterCount();
    const hasActiveFilters =
        activeFilterCount > 0;
    const route =
        normalizePlacesRouteSelection();
    const routeIsShown =
        !isPlacesListView
        && state.placesShowRoute
        && route.configured;
    const shellClasses =
        placesInspectorShellClasses();

    const markup = `
        <div class="${shellClasses}">
          <section class="places-main">
            <div class="places-page">
              <header class="places-page-head">
                <div class="places-title">
                  <h1 class="app-page-title">
                    ${escapeHtml(placesPageTitle())}
                  </h1>

                  <p>
                    ${escapeHtml(
                        typeof placesPageSubtitle
                        === 'function'
                            ? placesPageSubtitle()
                            : 'Map and organize the places connected to your family history.'
                    )}
                  </p>
                </div>

                <div class="places-header-actions">
                  <button
                    class="button primary"
                    type="button"
                    id="placesAddPlace"
                    aria-label="Add place"
                    title="Add place">
                    ${icon.plus}
                    <span>Add place</span>
                  </button>
                </div>
              </header>

              <div
                class="places-toolbar"
                aria-label="Place controls">

                <div class="places-toolbar-left">
                  <label
                    class="app-search-field"
                    aria-label="Search places">

                    ${icon.search}

                    <input
                      id="placesSearch"
                      type="search"
                      placeholder="Search places..."
                      value="${escapeHtml(
                            state.placesSearch || ''
                        )}">
                  </label>
                </div>
                <div class="places-toolbar-right">
                  <button
                    class="
                      button
                      people-filter-button
                      places-filter-button
                      ${
                            hasActiveFilters
                                ? 'active'
                                : ''
                        }
                    "
                    type="button"
                    id="placesFilterButton"
                    aria-haspopup="dialog"
                    aria-controls="placesFilterPopover"
                    aria-expanded="false"
                    aria-label="${
                        hasActiveFilters
                            ? `Filters, ${activeFilterCount} active`
                            : 'Open place filters'
                    }">

                    <span
                      class="people-filter-icon"
                      aria-hidden="true">

                      ${
                            hasActiveFilters
                                ? icon.filterclear
                                : icon.filter
                        }
                    </span>

                    <span>Filters</span>

                    ${
                        hasActiveFilters
                            ? `
                          <span
                            class="people-filter-count">
                            ${activeFilterCount}
                          </span>
                        `
                            : ''
                    }
                  </button>
                  <button
                    class="button primary places-mobile-add"
                    type="button"
                    id="placesMobileAddPlace"
                    aria-label="Add place"
                    title="Add place">
                    ${icon.plus}
                    <span class="places-mobile-add-full">Add place</span>
                    <span class="places-mobile-add-short">Add</span>
                  </button>
                  ${
                        isPlacesListView
                            ? renderAppSortControl({
                                id:
                            'placesSort',

                                field:
                            state.placesSort,

                                direction:
                            state.placesSortDirection,

                                ariaLabel:
                            'Sort places',

                                options:
                            APP_SORT_OPTIONS.places
                            })
                            : ''
                    }
                  ${!isPlacesListView ? `
                        <button
                          class="
                            button
                            people-filter-button
                            places-route-toolbar-button
                            ${routeIsShown ? 'active' : ''}
                          "
                          type="button"
                          id="placesRouteMenu"
                          aria-label="Route settings"
                          aria-haspopup="dialog"
                          aria-expanded="false"
                          title="Route settings">

                          ${icon.link}

                          <span>Routes</span>
                        </button>
                      `
                            : ''
                    }

                  <div
                    class="albums-view-switch places-view-switch"
                    role="group"
                    aria-label="Places view mode">

                    <button
                      class="
                        toolbar-button
                        albums-view-button
                        places-view-button
                        ${
                            state.placesViewMode === 'map'
                                ? 'active'
                                : ''
                        }
                      "
                      type="button"
                      data-places-mode="map"
                      aria-label="Map view"
                      title="Map view"
                      aria-pressed="${
                            state.placesViewMode === 'map'
                        }">

                      ${icon.map}
                    </button>

                    <button
                      class="
                        toolbar-button
                        albums-view-button
                        places-view-button
                        ${
                            state.placesViewMode === 'list'
                                ? 'active'
                                : ''
                        }
                      "
                      type="button"
                      data-places-mode="list"
                      aria-label="List view"
                      title="List view"
                      aria-pressed="${
                            state.placesViewMode === 'list'
                        }">

                      ${icon.list}
                    </button>
                  </div>
                </div>
              </div>

              ${renderPlacesActiveFilters()}

              ${
                    state.placesViewMode === 'list'
                        ? renderPlacesListPanel(list, owners)
                        : `
                    <div class="places-content map">
                      ${renderPlacesMapShell(list)}
                    </div>
                  `
                }
            </div>
          </section>

          ${renderPlacesInspectorAside(selected, null, owners)}
        </div>
      `;
    replacePlacesMainMarkup(markup);
    bindPlacesControls(list);
    mountPlacesMobileDetailsClose();
    if (state.placesViewMode === 'map') schedulePlacesMapMount(list);
}

function replacePlacesMainMarkup(markup)
{
    const host = placesMapRuntime.host;
    const retain = state.placesViewMode === 'map' && placesMapRuntime.projectId === currentProjectId()
        && host && main.contains(host) && ['ready', 'loading'].includes(placesMapRuntime.status);
    if (!retain)
    {
        if (host) destroyPlacesMap();
        replaceSharedSearchMarkup(main, markup);
        return;
    }
    const oldNodes = [...main.childNodes];
    const oldStatus = main.querySelector('[data-places-map-status]');
    const template = document.createElement('template');
    template.innerHTML = markup;
    const nextHost = template.content.querySelector('#placesVectorMap');
    const nextStatus = template.content.querySelector('[data-places-map-status]');
    const retained = [[host, nextHost]];
    if (oldStatus && nextStatus) retained.push([oldStatus, nextStatus]);
    if (replaceSharedSearchBranch(main, template.content, retained)) return;
    main.append(template.content);
    if (typeof nextHost.parentNode.moveBefore === 'function')
    {
        nextHost.parentNode.moveBefore(host, nextHost);
        nextHost.remove();
    }
    else nextHost.replaceWith(host);
    if (oldStatus && nextStatus) nextStatus.replaceWith(oldStatus);
    for (const node of oldNodes) node.remove();
}

function createPlaceFilterContext()
{
    return placeAssociationIndex(currentProjectId());
}

function placeFilterDateText(value)
{
    if (
        value === null
        || value === undefined
    )
    {
        return '';
    }

    if (
        typeof value === 'string'
        || typeof value === 'number'
    )
    {
        return String(value);
    }

    return (
        formatGenealogyDateLabel(value)
        || ''
    );
}

function placeEventYearRange(event)
{
    const values = [
        event?.dateLabel,
        event?.date,
        event?.date2Label,
        event?.date2,
        event?.dateRangeLabel,
        event?.fromDate,
        event?.toDate,

        typeof formatGenealogyDateStartLabel
          === 'function'
            ? formatGenealogyDateStartLabel(
                event
            )
            : '',

        typeof formatGenealogyDateEndLabel
          === 'function'
            ? formatGenealogyDateEndLabel(
                event
            )
            : ''
    ];

    const years =
        values
            .map(placeFilterDateText)
            .flatMap(value =>
                String(value)
                    .match(
                        /\b[1-9]\d{2,3}\b/g
                    )
            || []
            )
            .map(Number)
            .filter(year =>
                Number.isInteger(year)
            && year >= 1
            && year <= 9999
            );

    if (!years.length)
    {
        return null;
    }

    return {
        from: Math.min(...years),
        to: Math.max(...years)
    };
}

function placeEventMatchesDateRange(
    event,
    filters
)
{
    const normalized =
        placeFiltersWithDefaults(filters);

    if (
        !normalized.yearFrom
        && !normalized.yearTo
    )
    {
        return true;
    }

    const range =
        placeEventYearRange(event);

    if (!range)
    {
        return false;
    }

    const filterFrom =
        normalized.yearFrom
            ? Number(normalized.yearFrom)
            : Number.NEGATIVE_INFINITY;

    const filterTo =
        normalized.yearTo
            ? Number(normalized.yearTo)
            : Number.POSITIVE_INFINITY;

    return (
        range.from <= filterTo
        && range.to >= filterFrom
    );
}

function eventLinkedPersonIds(event)
{
    return new Set([
        ...(
            Array.isArray(event?.personIds)
                ? event.personIds
                : []
        ),

        ...(
            Array.isArray(
                event?.relatedPersonIds
            )
                ? event.relatedPersonIds
                : []
        )
    ]);
}

function placeMatchesFilters(
    place,
    filters,
    context
)
{
    const normalized =
        placeFiltersWithDefaults(filters);

    if (
        normalized.country
        && placeCountryId(place)
          !== normalized.country
    )
    {
        return false;
    }

    if (
        normalized.mapped === 'mapped'
        && !placeHasCoordinates(place)
    )
    {
        return false;
    }

    if (
        normalized.mapped === 'unmapped'
        && placeHasCoordinates(place)
    )
    {
        return false;
    }

    const linkedPeople =
        context?.peopleByPlaceId
            .get(place.id)
        || [];

    const hasPersonCondition =
        Boolean(
            normalized.personId
          || normalized.surname
        );

    const matchingPeople =
        linkedPeople.filter(person =>
        {
            if (
                normalized.personId
            && person.id
              !== normalized.personId
            )
            {
                return false;
            }

            if (
                normalized.surname
            && placeFilterPersonSurname(
                person
            ).toLowerCase()
              !== normalized.surname
                  .toLowerCase()
            )
            {
                return false;
            }

            return true;
        });

    if (
        hasPersonCondition
        && !matchingPeople.length
    )
    {
        return false;
    }

    const hasEventCondition =
        Boolean(
            normalized.eventType
          || normalized.yearFrom
          || normalized.yearTo
        );

    if (hasEventCondition)
    {
        const linkedEvents =
            context?.eventsByPlaceId
                .get(place.id)
          || [];

        const matchingPersonIds =
            new Set(
                matchingPeople.map(person =>
                    person.id
                )
            );

        const eventMatches =
            linkedEvents.some(event =>
            {
                if (
                    normalized.eventType
              && event.type
                !== normalized.eventType
                )
                {
                    return false;
                }

                if (
                    !placeEventMatchesDateRange(
                        event,
                        normalized
                    )
                )
                {
                    return false;
                }

                /*
            * When person/surname and event/date
            * filters are combined, require one
            * event associated with the matching
            * person rather than unrelated records
            * at the same place.
            */
                if (
                    hasPersonCondition
                )
                {
                    const eventPeople =
                        eventLinkedPersonIds(
                            event
                        );

                    if (
                        ![
                            ...matchingPersonIds
                        ].some(personId =>
                            eventPeople.has(personId)
                        )
                    )
                    {
                        return false;
                    }
                }

                return true;
            });

        if (!eventMatches)
        {
            return false;
        }
    }

    return true;
}

function renderPlacesListPanel(list, owners = projectPlaceReferenceOwners(currentProjectId()))
{
    if (!list.length) return '<div class="places-empty"><strong>No places found</strong><span>Try clearing the search or filters.</span></div>';
    const linkedPeopleCounts = placeAssociationIndex().counts;
    const duplicateCounts = new Map();
    getPlaceDuplicatePairs().filter(pair => !placeDuplicateDismissal(pair)).forEach(pair =>
    {
        for (const place of [pair.left, pair.right])
            duplicateCounts.set(place.id, (duplicateCounts.get(place.id) || 0) + 1);
    });
    return `
        <div class="places-list-panel">

          <div class="places-list-head">
            <span>Place</span>
            <span>Country</span>
            <span>Map</span>
            <span>Linked people</span>
            <span>Updated</span>
            <span>Actions</span>
          </div>

          ${list.map(place =>
            {
                const linkedPeople = linkedPeopleCounts.get(place.id) || 0;
                const issueCount = getActivePlaceReviewIssues(place, owners).length + (duplicateCounts.get(place.id) || 0);
                const reviewIndicator = issueCount
                    ? `<button class="places-list-review" type="button" data-place-review-link="${escapeHtml(place.id)}">${issueCount > 1 ? `${issueCount} issues` : 'Needs review'}</button>`
                    : '';
                const signature = JSON.stringify([place.name, place.updatedAt, placeHasCoordinates(place), issueCount, linkedPeople,
                    place.id === state.selectedPlaceId, state.language]);
                return `<div class="places-list-row ${place.id === state.selectedPlaceId ? 'active' : ''}" data-matching-signature="${escapeHtml(signature)}" data-place-id="${escapeHtml(place.id)}" tabindex="0" role="row" aria-selected="${place.id === state.selectedPlaceId}"><div><strong>${escapeHtml(placePrimaryName(place))}</strong><span>${escapeHtml(placeSecondaryName(place) || 'No broader place recorded')}</span><small class="places-list-mobile-status">${escapeHtml(t(placeHasCoordinates(place) ? 'On map' : 'Not on map'))}</small>${reviewIndicator}</div><span class="places-list-country">${escapeHtml(placeCountry(place) || 'Unknown')}</span><span class="places-list-map-state">${escapeHtml(t(placeHasCoordinates(place) ? 'On map' : 'Not on map'))}</span><span class="places-list-people"><span class="places-list-people-mobile-label">${escapeHtml(t('Linked people'))}: </span>${linkedPeople}</span><span class="places-list-updated">${escapeHtml(formatPlaceUpdatedAt(place.updatedAt))}</span>${place.id === state.selectedPlaceId ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>` : ''}<button class="places-row-more" type="button" data-place-menu="${escapeHtml(place.id)}" aria-label="More actions for ${escapeHtml(place.name)}" aria-haspopup="menu">${icon.more}</button></div>`;
            }).join('')}</div>`;
}

function routeExcludedReasonSummary(route)
{
    const counts = route?.excludedByReason || {};
    const reasons = [
        ['missingDate', 'undated', 'Without date'],
        ['missingYear', 'without a known year', 'Without known year'],
        ['missingPlace', 'without place', 'Without place'],
        ['missingCoordinates', 'unmapped', 'Without coordinates']
    ];
    return reasons.filter(([key]) => counts[key] > 0).map(([key, english, russian]) =>
        state.language === 'ru'
            ? `${t(russian)}: ${counts[key]}`
            : `${counts[key]} ${t(english)}`
    ).join(' · ');
}

function placesRouteExcludedHeading(route)
{
    if (state.language === 'ru')
        return `${t('Excluded from route')}: ${translateCountPhrase(`${route.excludedCount} events`)}`;
    return `${route.excludedCount} ${t(route.excludedCount === 1 ? 'event excluded' : 'events excluded')}`;
}

function renderPlacesRouteSummary()
{
    if (!state.placesShowRoute) return '';
    const route = normalizePlacesRouteSelection();
    if (!route.configured) return '';
    const metrics = [
        `${route.stops.length} ${t(route.stops.length === 1 ? 'stop' : 'stops')}`,
        `${route.distinctPlaceCount} ${t(route.distinctPlaceCount === 1 ? 'place' : 'places')}`,
        route.mode === 'surname'
            ? `${route.peopleCount} ${t(route.peopleCount === 1 ? 'person' : 'people')}`
            : '',
        route.dateSpan
    ].filter(Boolean).join(' - ');
    const excludedSummary = routeExcludedReasonSummary(route);
    return `
        <section class="places-route-summary ${route.available ? '' : 'is-unavailable'}" aria-live="polite" aria-label="${escapeHtml(t('Active route'))}">
          <div class="places-route-summary-head">
            <div class="places-route-summary-icon" aria-hidden="true">${route.available ? icon.link : icon.warning}</div>
            <div class="places-route-summary-title">
              <strong>${escapeHtml(route.subject)}</strong>
              <span>${escapeHtml(t(route.mode === 'surname' ? 'Surname route' : 'Person route'))}</span>
            </div>
            <div class="places-route-summary-actions">
              <button class="places-route-change" type="button" data-route-change>${escapeHtml(t('Change'))}</button>
              <button class="places-route-clear" type="button" data-route-panel-clear aria-label="${escapeHtml(t('Clear route'))}" title="${escapeHtml(t('Clear route'))}">${icon.close}</button>
            </div>
          </div>
          ${route.available
                ? `<div class="places-route-summary-metrics">${escapeHtml(metrics)}</div>`
                : `<div class="places-route-summary-warning">${escapeHtml(t('Route needs at least two dated, mapped places.'))}</div>`}
          ${route.available && routeHasApproximateStops(route)
                ? `<div class="places-route-summary-estimate" role="note">${icon.info}
                    <span>${escapeHtml(t('Route uses representative centers for approximate stops, not measured historical travel distances.'))}</span>
                  </div>` : ''}
          ${route.excludedCount > 0
                ? `<div class="places-route-summary-excluded">${escapeHtml(placesRouteExcludedHeading(route))}${excludedSummary ? ` · ${escapeHtml(excludedSummary)}` : ''}</div>`
                : ''}
        </section>`;
}

function renderPlacesMapShell(list)
{
    const route = normalizePlacesRouteSelection();
    return `
        <section
          class="places-map-panel"
          aria-label="Places map">

          <div
            id="placesVectorMap"
            class="places-vector-map">
          </div>

          ${renderPlacesRouteSummary()}

          <div class="places-map-navigation-wrap">
            <div
              class="places-map-legend"
              id="placesMapInfoPanel"
              role="region"
              aria-label="Map legend"
              ${
                    state.placesMapInfoExpanded
                        ? ''
                        : 'hidden'
                }>

              <strong class="places-map-legend-title">
                Map legend
              </strong>

              <div class="places-map-legend-item">
                <span
                  class="places-map-legend-marker"
                  aria-hidden="true">
                </span>

                <span>Place</span>
              </div>

              <div class="places-map-legend-item">
                <span
                  class="
                    places-map-legend-marker
                    selected
                  "
                  aria-hidden="true">
                </span>

                <span>Selected place</span>
              </div>

              ${list.some(placeHasApproximateArea)
                    || (state.placesShowRoute && route.available && routeHasApproximateStops(route))
                ? `<div class="places-map-legend-item">
                    <span class="places-map-legend-area" aria-hidden="true"></span>
                    <span>${escapeHtml(t('Approximate location'))}</span>
                  </div>` : ''}

              ${state.placesShowRoute && route.available ? `
                <div class="places-map-legend-item">
                  <span class="places-map-legend-route" aria-hidden="true"></span>
                  <span>${escapeHtml(t(route.mode === 'surname' ? 'Surname route' : 'Person route'))}</span>
                </div>` : ''}
            </div>

            <div
              class="places-map-navigation"
              aria-label="Map navigation">

              <button
                type="button"
                data-map-zoom-out
                aria-label="Zoom out"
                title="Zoom out">
                ${icon.minus || icon.close}
              </button>

              <button
                type="button"
                data-map-zoom-in
                aria-label="Zoom in"
                title="Zoom in">
                ${icon.plus}
              </button>

              <button
                type="button"
                data-map-fit
                aria-label="${escapeHtml(t('Centre map on selected place'))}"
                title="${escapeHtml(t('Centre map on selected place'))}"
                disabled>
                ${icon.mapCenter}
              </button>

              <button
                class="${
                    state.placesMapInfoExpanded
                        ? 'active'
                        : ''
                }"
                type="button"
                id="placesMapInfoToggle"
                aria-label="Show map legend"
                title="Map legend"
                aria-controls="placesMapInfoPanel"
                aria-expanded="${
                    state.placesMapInfoExpanded
                }">
                ${icon.help || icon.tip}
              </button>
            </div>
          </div>

          <div
            class="places-map-status"
            data-places-map-status
            hidden>
          </div>

          <div
            class="places-coordinate-bar"
            data-places-coordinate-bar
            hidden>

            <div class="places-coordinate-summary">
              <div class="places-coordinate-value">
                <strong data-places-coordinate-output>
                  No point selected
                </strong>
                <div class="places-coordinate-tools">
                  <button class="button secondary" type="button"
                    id="placesUseMapCentre"
                    aria-label="${escapeHtml(t('Use map centre'))}"
                    title="${escapeHtml(t('Use map centre'))}">
                    ${icon.mapCenter}
                  </button>
                  <button class="button secondary" type="button"
                    id="placesCopyCoordinates"
                    aria-label="${escapeHtml(t('Copy coordinates'))}"
                    title="${escapeHtml(t('Copy coordinates'))}" disabled>
                    ${icon.copy}
                  </button>
                </div>
              </div>
              <span data-places-map-instruction hidden></span>
            </div>

            <div class="places-map-accuracy" role="group"
              aria-label="${escapeHtml(t('Position accuracy'))}">
              <label>
                <input type="radio" name="placesMapLocationMode"
                  value="exact" checked>
                <span>${escapeHtml(t('Exact point'))}</span>
              </label>
              <label>
                <input type="radio" name="placesMapLocationMode"
                  value="approximate">
                <span>${escapeHtml(t('Approximate area'))}</span>
              </label>
            </div>

            <label class="places-map-radius-field"
              data-places-map-radius-field hidden>
              <span>${escapeHtml(t('Radius (km)'))}</span>
              <input id="placesMapRadiusInput" type="text" inputmode="decimal"
                autocomplete="off" spellcheck="false" maxlength="16"
                placeholder="2.5" aria-invalid="false"
                aria-describedby="placesMapRadiusError">
              <span class="places-map-radius-error" id="placesMapRadiusError"
                role="status" hidden></span>
            </label>

            <div class="places-coordinate-actions">
              <button class="button secondary" type="button"
                id="placesCancelMapEdit">
                ${escapeHtml(t('Cancel'))}
              </button>
              <button class="button primary" type="button"
                id="placesConfirmMapEdit" disabled>
                ${escapeHtml(t('Use position'))}
              </button>
            </div>
          </div>
        </section>
      `;
}


// A matching job is independent of the currently displayed module. Only
// the active Places view receives DOM updates; all other consumers read
// freshly invalidated canonical data on their next normal render.
const placesMatchingRefresh = { projectId: null, ids: new Set(), timer: null };

function schedulePlacesMatchingRefresh(projectId, ids)
{
    if (state.activeModule !== 'Places' || currentProjectId() !== projectId) return;
    if (placesMatchingRefresh.projectId !== projectId)
    {
        placesMatchingRefresh.ids.clear();
        placesMatchingRefresh.projectId = projectId;
    }
    ids.forEach(id => placesMatchingRefresh.ids.add(id));
    if (placesMatchingRefresh.timer != null) return;
    placesMatchingRefresh.timer = setTimeout(flushPlacesMatchingRefresh, 250);
}

function flushPlacesMatchingRefresh()
{
    placesMatchingRefresh.timer = null;
    const { projectId, ids } = placesMatchingRefresh;
    if (state.activeModule !== 'Places' || currentProjectId() !== projectId)
    {
        ids.clear();
        return;
    }
    const active = document.activeElement;
    // A pending refresh must not replace any active control, draft or
    // menu anchor. Search inputs and map interactions retain their nodes.
    const inEditableRegion = active?.matches?.('input, textarea, select, [contenteditable="true"]')
        && active.closest('[data-places-inspector], .places-list-panel, .places-country-tree, .places-route-summary');
    if (modalBackdrop.classList.contains('open') || placesMapRuntime.mode !== 'browse'
        || document.querySelector('.menu-popover, #placesFilterPopover, .is-editing-reason')
        || inEditableRegion)
    {
        placesMatchingRefresh.timer = setTimeout(flushPlacesMatchingRefresh, 250);
        return;
    }
    const selectedId = state.selectedPlaceId;
    const focusRow = active?.closest?.('[data-place-id], [data-place-pair-key]');
    const focusId = focusRow?.dataset.placeId;
    const focusPair = focusRow?.dataset.placePairKey;
    const focusGroup = active?.closest?.('[data-place-review-group]')?.dataset.placeReviewGroup;
    const focusRoot = focusRow || active?.closest?.('[data-places-inspector], .places-country-tree, .places-route-summary');
    const focusRootSelector = focusRoot?.matches('[data-places-inspector]') ? '[data-places-inspector]'
        : focusRoot?.matches('.places-country-tree') ? '.places-country-tree'
        : focusRoot?.matches('.places-route-summary') ? '.places-route-summary' : '';
    const focusAttribute = active && [...(active.attributes || [])].find(attr =>
        attr.name.startsWith('data-') && !['data-matching-signature', 'data-place-id', 'data-place-pair-key'].includes(attr.name));
    const owners = projectPlaceReferenceOwners(projectId);
    const badge = sidebar.querySelector('[data-places-view="review"] .badge');
    if (badge) badge.textContent = String(placeReviewPlaceCount(projectId, owners));
    const list = filteredPlaces();
    const template = document.createElement('template');
    const patchPanel = (old, markup, bind, keyAttribute) =>
    {
        if (!old) return;
        template.innerHTML = markup;
        const next = template.content.firstElementChild;
        if (!next) return;
        if (old.className !== next.className)
        {
            old.replaceWith(next);
            bind(next);
            return;
        }
        const scrollTop = old.scrollTop;
        const oldNodes = new Map([...old.children].filter(node => node.hasAttribute(keyAttribute))
            .map(node => [node.getAttribute(keyAttribute), node]));
        const fresh = document.createElement('div');
        fresh.className = next.className;
        const ordered = [];
        for (const node of [...next.children])
        {
            const key = node.getAttribute(keyAttribute);
            if (key === null) continue; // Keep the existing list header.
            const prior = oldNodes.get(key);
            oldNodes.delete(key);
            if (prior && prior.dataset.matchingSignature === node.dataset.matchingSignature
                && (keyAttribute !== 'data-place-id' || prior.classList.contains('active') === node.classList.contains('active'))
                && (keyAttribute !== 'data-place-review-group'
                    || [...prior.querySelectorAll('.places-review-list-row.active')].map(row => row.dataset.placeId || row.dataset.placePairKey).join('|')
                        === [...node.querySelectorAll('.places-review-list-row.active')].map(row => row.dataset.placeId || row.dataset.placePairKey).join('|')))
                ordered.push(prior);
            else
            {
                prior?.remove();
                fresh.append(node);
                ordered.push(node);
            }
        }
        for (const node of oldNodes.values()) node.remove();
        bind(fresh);
        let cursor = [...old.children].find(node => node.hasAttribute(keyAttribute)) || null;
        for (const node of ordered)
        {
            if (node !== cursor) old.insertBefore(node, cursor);
            cursor = node.nextElementSibling;
        }
        old.scrollTop = scrollTop;
    };
    const replaceRegion = (old, markup, bind) =>
    {
        if (!old) return;
        const scrollTop = old.scrollTop;
        template.innerHTML = markup;
        const next = template.content.firstElementChild;
        if (!next) return;
        old.replaceWith(next);
        bind?.(next);
        next.scrollTop = scrollTop;
    };
    if (state.placesView === 'review')
    {
        const review = placesReviewGroups(owners);
        const pair = selectedVisiblePlaceReviewPair(review.groups);
        const visible = review.groups.flatMap(group => group.items.flatMap(item =>
            item.pair ? [item.pair.left, item.pair.right] : [item.place]));
        if (!pair) selectedPlaceFromVisibleList(visible);
        const query = String(state.placesSearch || '').trim();
        const matches = review.groups.reduce((sum, group) => sum + group.items.length, 0);
        const noResults = query && !matches ? '<p class="places-review-no-results" role="status">'
            + escapeHtml(t('No matching review items')) + '. ' + escapeHtml(t('Try a different search.')) + '</p>' : '';
        const region = main.querySelector('.places-review-content');
        const panel = region?.querySelector('.places-review-list-panel');
        if (region && panel)
        {
            region.querySelector('.places-review-no-results')?.remove();
            if (noResults) panel.insertAdjacentHTML('beforebegin', noResults);
            patchPanel(panel, '<div class="places-list-panel places-review-list-panel" role="region" aria-label="'
                + escapeHtml(t('Places needing review')) + '">' + review.groups.map(group =>
                    renderPlaceReviewGroup(group, query, owners)).join('') + '</div>', bindPlacesNeedsReviewControls, 'data-place-review-group');
        }
        rerenderPlacesInspector();
    }
    else
    {
        selectedPlaceFromVisibleList(list);
        const countryTree = sidebar.querySelector('.places-country-tree');
        const visibleIds = list.map(place => place.id).sort().join('|');
        const treeIds = countryTree ? [...countryTree.querySelectorAll('[data-place-tree-item]')]
            .map(row => row.dataset.placeTreeItem).sort().join('|') : '';
        if (countryTree && visibleIds !== treeIds)
        {
            countryTree.innerHTML = renderPlacesCountryTree(list);
            bindPlacesSidebarControls(countryTree);
        }
        else countryTree?.querySelectorAll('[data-place-tree-item]').forEach(row =>
            row.classList.toggle('active', row.dataset.placeTreeItem === state.selectedPlaceId));
        if (state.placesViewMode === 'list')
        {
            const panel = main.querySelector('.places-list-panel, .places-empty');
            patchPanel(panel, renderPlacesListPanel(list, owners), bindPlacesListContent, 'data-place-id');
        }
        else
        {
            if (placesMapRuntime.scheduledMount && !placesMapRuntime.host)
                schedulePlacesMapMount(list);
            else updatePlacesMapAfterMatching(list);
            if (ids.has(state.selectedPlaceId) && placesMapReady()) setPlacesMapStatus();
            const route = main.querySelector('.places-route-summary');
            if (route && state.placesShowRoute)
                replaceRegion(route, renderPlacesRouteSummary(), root =>
                {
                    root.querySelector('[data-route-change]')?.addEventListener('click', event =>
                        openPlacesRouteMenu(event.currentTarget));
                    root.querySelector('[data-route-panel-clear]')?.addEventListener('click', () =>
                    { clearPlacesRoute(); renderPlacesMain(); });
                });
        }
        // Review/duplicate indicators in the selected inspector can change
        // even when a different record acquired coordinates.
        if (selectedId !== state.selectedPlaceId || ids.size) rerenderPlacesInspector();
    }
    ids.clear();
    if (active && !active.isConnected)
    {
        const row = focusId ? main.querySelector('[data-place-id="' + CSS.escape(focusId) + '"]')
            : focusPair ? main.querySelector('[data-place-pair-key="' + CSS.escape(focusPair) + '"]') : null;
        const group = focusGroup && main.querySelector('[data-place-review-group="' + CSS.escape(focusGroup) + '"]');
        const root = row || (focusRootSelector && document.querySelector(focusRootSelector));
        const control = root && focusAttribute && root.querySelector('[' + focusAttribute.name
            + '="' + CSS.escape(focusAttribute.value) + '"]');
        (control || row || group?.querySelector?.('summary')
            || main.querySelector('[data-place-id="' + CSS.escape(state.selectedPlaceId || '') + '"]')
            || main.querySelector('#placesReviewSearch, #placesSearch'))?.focus({ preventScroll: true });
    }
}
