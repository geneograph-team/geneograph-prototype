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
                const savedFilterName = placeSavedFilterDisplayField(savedFilter, 'name');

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
                  title="${escapeHtml(savedFilterName)}">

                  ${icon.folder}

                  <span class="people-saved-filter-name" data-user-content>${escapeHtml(savedFilterName)}</span>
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
                  aria-label="${escapeHtml(placesText('savedFilters.actionsFor', { name: savedFilterName }))}"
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
          data-i18n-migrated
          aria-label="${escapeHtml(placesText('sidebar.navigationLabel'))}">

          <div class="places-sidebar-section">
            <div class="side-section-title">${escapeHtml(placesText('sidebar.navigation'))}</div>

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
                <span>${escapeHtml(placesText('sidebar.allPlaces'))}</span>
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
                <span>${escapeHtml(placesText('directory.needsReview'))}</span>

                <span class="side-nav-review-count">
                  ${issueCount}
                </span>
              </button>
            </div>
          </div>

          ${typeof renderGedcomMatchingStatus === 'function'
              ? renderGedcomMatchingStatus(currentProjectId(), { placement: 'places' }) : ''}

          ${state.placesView === 'review' ? '' : `<div class="places-sidebar-section">
            <div class="side-section-title">${escapeHtml(placesText('sidebar.countries'))}</div>

            <div
              class="places-country-tree"
              aria-label="${escapeHtml(placesText('sidebar.byCountry'))}">
              ${renderPlacesCountryTree(list ?? filteredPlaces())}
            </div>
          </div>

          <div class="places-sidebar-section">
            <div
              class="
                side-section-title
                with-add
              ">

              <span>${escapeHtml(placesText('sidebar.savedFilters'))}</span>

              <button
                class="side-add-button"
                type="button"
                id="placesSavedFilterPlus"
                aria-label="${escapeHtml(placesText('sidebar.createSavedFilter'))}"
                title="${escapeHtml(placesText('sidebar.createSavedFilter'))}">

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
                    ${escapeHtml(placesText('sidebar.noSavedFilters'))}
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
          <div class="places-country-children" ${expanded ? '' : 'hidden'}>${places.map(placeDisplayRecord).sort((a, b) => a.name.localeCompare(b.name)).map(place =>
        {
            const name = placePrimaryName(place);
            return `<div class="places-country-place ${state.selectedPlaceId === place.id ? 'active' : ''}" data-place-tree-item="${escapeHtml(place.id)}"><button type="button" data-place-tree-select="${escapeHtml(place.id)}">${icon.mapPin}<span data-user-content>${escapeHtml(name)}</span></button><button class="places-row-more" type="button" data-place-menu="${escapeHtml(place.id)}" aria-label="${escapeHtml(placesText('directory.actionsFor', { name }))}">${icon.more}</button></div>`;
        }).join('')}</div>
        </div>`;
    }).join('') || `<p class="places-sidebar-empty">${escapeHtml(placesText('sidebar.noPlaces'))}</p>`;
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
                        setPlacesMapStatus('map.notOnMapTitle', 'map.notOnMapMessage');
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
        showToast(placesText('savedFilters.notFound'), { translated: true });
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

function generatePlaceSavedFilterName(filters = state.placesFilters)
{
    const entries = activePlaceFilterEntries(filters);
    if (!entries.length) return placesText('savedFilters.customName');
    return entries.slice(0, 2).map(([, , value]) => value).join(' - ');
}

// Saved filter name or description as displayed: unchanged sample text shows its translation.
function placeSavedFilterDisplayField(savedFilter, field)
{
    return localizedBuiltInSampleField('placeSavedFilter', savedFilter, field, { projectId: savedFilter?.projectId })
        || savedFilter?.[field] || '';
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
    initialFilters = defaultPlaceFilters
} = {})
{
    const isEdit = mode === 'edit';
    const existing = isEdit ? placeSavedFilterById(savedFilterId) : null;
    if (isEdit && !existing)
    {
        showToast(placesText('savedFilters.notFound'), { translated: true });
        return;
    }
    const projectId = existing?.projectId || currentProjectId();
    const nameSession = existing ? createLocalizedFieldSession('placeSavedFilter', existing, 'name', { projectId }) : null;
    const descriptionSession = existing
        ? createLocalizedFieldSession('placeSavedFilter', existing, 'description', { projectId }) : null;
    const name = nameSession ? nameSession.displayedValue : initialName;
    const description = descriptionSession ? descriptionSession.displayedValue : initialDescription;
    const filters = placeFiltersWithDefaults(existing?.filters || initialFilters);
    const text = key => escapeHtml(placesText(`savedFilters.${key}`));

    openModal(`
        <div class="modal people-saved-view-modal places-saved-filter-modal" role="dialog" aria-modal="true"
          aria-labelledby="placeSavedFilterModalTitle" data-i18n-migrated>
          <div class="modal-header">
            <div>
              <h2 id="placeSavedFilterModalTitle">${text(isEdit ? 'editTitle' : 'createTitle')}</h2>
              <p>${text(isEdit ? 'editSubtitle' : 'createSubtitle')}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(placesText('editor.close'))}">${icon.close}</button>
          </div>
          <form id="placeSavedFilterForm">
            <div class="modal-body people-saved-view-body">
              <div class="people-saved-view-identity">
                <div class="field">
                  <label for="placeSavedFilterName">${text('name')}</label>
                  <input id="placeSavedFilterName" required maxlength="80" data-user-content
                    value="${escapeHtml(name)}" placeholder="${text('namePlaceholder')}">
                </div>
                <div class="field">
                  <label for="placeSavedFilterDescription">${text('description')}</label>
                  <textarea id="placeSavedFilterDescription" data-user-content
                    placeholder="${text('descriptionPlaceholder')}">${escapeHtml(description)}</textarea>
                </div>
              </div>
              <section class="people-saved-view-filters" aria-labelledby="placeSavedFilterFieldsTitle">
                <div class="people-saved-view-section-header">
                  <div>
                    <h3 id="placeSavedFilterFieldsTitle">${text('filters')}</h3>
                    <p>${text('filtersHint')}</p>
                  </div>
                  <button class="panel-action people-saved-view-clear" type="button" data-place-saved-filter-clear>${text('clearFilters')}</button>
                </div>
                <div class="people-filter-grid">${renderPlaceFilterFields(filters, 'place-saved-filter')}</div>
                <p class="people-saved-view-error" data-place-saved-filter-error role="alert" hidden></p>
              </section>
            </div>
            <div class="modal-footer">
              <button class="button secondary" type="button" data-close>${escapeHtml(placesText('directory.cancel'))}</button>
              <button class="button primary" type="submit">${text(isEdit ? 'saveChanges' : 'createTitle')}</button>
            </div>
          </form>
        </div>
      `);

    const form = modalBackdrop.querySelector('#placeSavedFilterForm');
    const nameInput = modalBackdrop.querySelector('#placeSavedFilterName');
    const descriptionInput = modalBackdrop.querySelector('#placeSavedFilterDescription');
    nameInput?.focus();
    modalBackdrop.querySelector('[data-place-saved-filter-clear]')?.addEventListener('click', () =>
    {
        resetPlaceFilterFields(form);
        setPlaceSavedFilterModalError();
    });
    form?.addEventListener('input', () => setPlaceSavedFilterModalError());
    form?.addEventListener('change', () => setPlaceSavedFilterModalError());
    form?.addEventListener('submit', event =>
    {
        event.preventDefault();
        const clean = value => String(value ?? '').trim();
        const resolvedName = resolveLocalizedFieldSession(nameInput?.value, nameSession, { clean });
        const resolvedDescription = resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
        const submittedName = resolvedName.value;
        const submittedFilters = readPlaceFilterFields(form);
        if (!submittedName)
        {
            setPlaceSavedFilterModalError(placesText('savedFilters.nameRequired'), '#placeSavedFilterName');
            return;
        }
        const yearError = placeFilterYearError(submittedFilters);
        if (yearError)
        {
            setPlaceSavedFilterModalError(yearError, '[data-place-filter-input="yearFrom"]');
            return;
        }
        if (!hasActivePlaceFilters(submittedFilters))
        {
            setPlaceSavedFilterModalError(placesText('savedFilters.conditionRequired'), '[data-place-filter-input]');
            return;
        }
        // Compare both the stored and the displayed name so a translated sample name still counts.
        const nameKey = clean(nameInput?.value).toLowerCase();
        const duplicate = placeSavedFiltersForProject().find(savedFilter =>
            savedFilter.id !== savedFilterId
            && [savedFilter.name, placeSavedFilterDisplayField(savedFilter, 'name')]
                .some(value => clean(value).toLowerCase() === nameKey || clean(value).toLowerCase() === submittedName.toLowerCase()));
        if (duplicate)
        {
            setPlaceSavedFilterModalError(placesText('savedFilters.duplicateName'), '#placeSavedFilterName');
            return;
        }
        if (isEdit)
        {
            const wasActive = state.placesSavedFilterId === existing.id;
            existing.name = submittedName;
            existing.description = resolvedDescription.value;
            if (resolvedName.changed) markBuiltInSampleFieldAuthored(existing, 'name');
            if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(existing, 'description');
            existing.filters = { ...submittedFilters };
            existing.updatedAt = new Date().toISOString();
            if (wasActive) state.placesFilters = { ...submittedFilters };
            closeModal();
            renderPlaces();
            showToast(placesText('savedFilters.updated'), { translated: true });
            return;
        }
        const now = new Date().toISOString();
        const savedFilter = {
            id: uniquePlaceSavedFilterId(),
            projectId: currentProjectId(),
            name: submittedName,
            description: resolvedDescription.value,
            filters: { ...submittedFilters },
            createdAt: now,
            updatedAt: now
        };
        sampleData.placeSavedFilters.push(savedFilter);
        state.placesView = 'all';
        state.placesSavedFilterId = savedFilter.id;
        state.placesFilters = { ...submittedFilters };
        closeModal();
        renderPlaces();
        showToast(placesText('savedFilters.created'), { translated: true });
    });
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
        showToast(placesText('savedFilters.addFiltersFirst'), { translated: true });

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

function openPlaceSavedFilterMenu(savedFilterId, anchor)
{
    closeMenu();
    const savedFilter = placeSavedFilterById(savedFilterId);
    if (!savedFilter || !anchor) return;
    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu';
    menu.id = 'projectMenu';
    menu.dataset.i18nMigrated = '';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', placesText('savedFilters.actionsFor', { name: placeSavedFilterDisplayField(savedFilter, 'name') }));
    menu.innerHTML = `
        <button type="button" role="menuitem" data-place-saved-filter-action="edit">${escapeHtml(placesText('savedFilters.editTitle'))}</button>
        <button class="danger" type="button" role="menuitem" data-place-saved-filter-action="delete">${escapeHtml(placesText('savedFilters.delete'))}</button>
      `;
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);
    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-place-saved-filter-action]')?.dataset.placeSavedFilterAction;
        if (!action) return;
        closeMenu();
        if (action === 'edit') openEditPlaceSavedFilterModal(savedFilter.id);
        else if (action === 'delete') openDeletePlaceSavedFilterConfirm(savedFilter.id);
    });
    bindMenuLifecycle(anchor);
}

function openDeletePlaceSavedFilterConfirm(savedFilterId)
{
    const savedFilter = placeSavedFilterById(savedFilterId);
    if (!savedFilter)
    {
        showToast(placesText('savedFilters.notFound'), { translated: true });
        return;
    }
    openModal(`
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="deletePlaceSavedFilterTitle" data-i18n-migrated>
          <div class="modal-header">
            <div>
              <h2 id="deletePlaceSavedFilterTitle">${escapeHtml(placesText('savedFilters.deleteTitle'))}</h2>
              <p>${escapeHtml(placesText('savedFilters.deleteMessage'))}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(placesText('editor.close'))}">${icon.close}</button>
          </div>
          <div class="modal-body">
            <div class="people-filter-delete-copy">
              <strong data-user-content>${escapeHtml(placeSavedFilterDisplayField(savedFilter, 'name'))}</strong>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(placesText('directory.cancel'))}</button>
            <button class="button danger" type="button" id="confirmDeletePlaceSavedFilter">${escapeHtml(placesText('savedFilters.delete'))}</button>
          </div>
        </div>
      `);
    modalBackdrop.querySelector('#confirmDeletePlaceSavedFilter')?.addEventListener('click', () =>
    {
        const wasActive = state.placesSavedFilterId === savedFilter.id;
        sampleData.placeSavedFilters = (sampleData.placeSavedFilters || []).filter(item => item.id !== savedFilter.id);
        if (wasActive)
        {
            state.placesSavedFilterId = '';
            state.placesFilters = { ...defaultPlaceFilters };
            state.placesView = 'all';
        }
        closeModal();
        renderPlaces();
        showToast(placesText('savedFilters.deleted'), { translated: true });
    });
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
                    placeLocalizedDisplayText(place),
                    placeCountry(place),
                    ...placeAlternativeNames(place),
                    ...placeDisplayAlternativeNames(place)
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
                    placePrimaryName(placeDisplayRecord(place))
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
    if (state.placesSavedFilterId)
    {
        const savedFilter = placeSavedFilterById(state.placesSavedFilterId);
        return (savedFilter && placeSavedFilterDisplayField(savedFilter, 'name')) || placesText('page.savedFilter');
    }
    return placesText(hasActivePlaceFilters() ? 'page.filteredPlaces' : 'page.title');
}

function placesPageSubtitle()
{
    if (state.placesSavedFilterId)
    {
        const savedFilter = placeSavedFilterById(state.placesSavedFilterId);
        return (savedFilter && placeSavedFilterDisplayField(savedFilter, 'description'))
            || placesText('page.savedFilterSubtitle');
    }
    return placesText(hasActivePlaceFilters() ? 'page.filteredSubtitle' : 'page.subtitle');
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
        aria-label="${escapeHtml(placesText(pair ? 'directory.possibleDuplicate' : 'inspector.selectedPlace'))}" data-i18n-migrated>${pair
            ? renderPlacesDuplicateInspector(pair) : renderPlacesInspector(place, owners)}</aside>`;
}

// Search matches stored and displayed names, so either language finds a translated sample place.
function placeReviewSearchNames(place)
{
    const display = placeDisplayRecord(place);
    return [placePrimaryName(place), placeSecondaryName(place), ...placeAlternativeNames(place),
        placePrimaryName(display), placeSecondaryName(display), ...placeDisplayAlternativeNames(place)];
}

function placeReviewMatchesSearch(item, query)
{
    if (!query) return true;
    const dismissedLabel = item.dismissal ? placesText('review.dismissed') : '';
    if (item.pair)
        return [item.pair.left, item.pair.right].flatMap(placeReviewSearchNames)
            .concat(item.pair.reasons.map(placeDuplicateReasonText), placesText('directory.possibleDuplicates'),
                dismissedLabel, item.dismissal?.reason || '')
            .join(' ').toLowerCase().includes(query);
    const { place, issue, dismissal } = item;
    const label = issue.type === 'invalid_coordinates'
        ? placesText('directory.coordinatesNeedCorrection')
        : placesText(issue.type === 'unlinked' ? 'review.groups.unlinked.title' : 'review.groups.missing_coordinates.title');
    const reason = dismissal ? placeReviewDismissalReason(dismissal) : '';
    return [
        ...placeReviewSearchNames(place),
        issue.title,
        label,
        dismissedLabel,
        reason,
        reason ? placeReviewReasonDisplay(reason) : ''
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
        .sort((a, b) => placePrimaryName(placeDisplayRecord(a.place))
            .localeCompare(placePrimaryName(placeDisplayRecord(b.place))));
    const group = (key, items, { empty = true } = {}) => ({
        key,
        title: placesText(`review.groups.${key}.title`),
        description: placesText(`review.groups.${key}.description`),
        empty: empty ? placesText(`review.groups.${key}.empty`) : '',
        items
    });

    const groups = [
        group('possible_duplicates', sort(pairs.filter(item => !item.dismissal))),
        group('invalid_coordinates', sort(active.filter(item => item.issue.type === 'invalid_coordinates')), { empty: false }),
        group('missing_coordinates', sort(active.filter(item => item.issue.type === 'missing_coordinates'))),
        group('unlinked', sort(active.filter(item => item.issue.type === 'unlinked'))),
        group('dismissed', sort([...dismissed, ...pairs.filter(item => item.dismissal)]))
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
    const displayPlace = placeDisplayRecord(place);
    const placeName = escapeHtml(placePrimaryName(displayPlace));
    const linked = placeReviewConnectionTotal(place, owners);
    const selected = !state.selectedPlaceReviewPairKey && place.id === state.selectedPlaceId;
    const issueLabel = issue.type === 'invalid_coordinates'
        ? placesText('directory.coordinatesNeedCorrection')
        : placesText(issue.type === 'unlinked' ? 'review.noLinkedRecords' : 'review.noMapPosition');
    const actions = dismissal
        ? `<button class="button ghost places-review-quiet-button" type="button"
              data-place-review-edit-reason="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(placesText('directory.editReason'))}</button>
            <button class="button secondary places-review-restore-button" type="button"
              data-place-review-restore="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(placesText('review.restore'))}</button>`
        : `<button class="button ${issue.type === 'unlinked' ? 'danger' : 'secondary places-review-position-button'}" type="button"
              data-place-review-fix="${placeId}"
              data-place-review-type="${issueType}">
              <span class="places-review-position-icon" aria-hidden="true">${issue.type === 'unlinked' ? icon.trash : icon.mapPin}</span>
              <span>${escapeHtml(issue.actionLabel)}</span></button>
            <button class="button ghost places-review-quiet-button" type="button"
              data-place-review-dismiss="${placeId}"
              data-place-review-type="${issueType}">${escapeHtml(issue.type === 'unlinked' ? placesText('directory.keep') : placesText('review.dismiss'))}</button>`;
    const matching = !dismissal && issue.type === 'missing_coordinates' && typeof gedcomPlaceReviewDiagnostic === 'function'
        ? gedcomPlaceReviewDiagnostic(place) : null;
    const reason = dismissal ? placeReviewDismissalReason(dismissal) : '';
    const localizedReason = placeReviewReasonDisplay(reason);
    const reasonMarkup = dismissal
        ? `<div class="places-review-reason" data-place-review-reason-editor>
              <p data-place-review-reason-display>
                <strong>${escapeHtml(placesText('directory.dismissalReason'))}:</strong>
                ${escapeHtml(localizedReason || placesText('directory.noReasonProvided'))}
              </p>
              <form hidden data-place-review-reason-form
                data-place-review-place="${placeId}" data-place-review-type="${issueType}">
                <label for="placeReviewReason-${placeId}-${issueType}">${escapeHtml(placesText('directory.dismissalReason'))}</label>
                <textarea id="placeReviewReason-${placeId}-${issueType}" maxlength="240"
                  rows="2">${escapeHtml(localizedReason)}</textarea>
                <div class="places-review-reason-actions">
                  <button class="button primary" type="submit">${escapeHtml(placesText('directory.saveReason'))}</button>
                  <button class="button secondary" type="button" data-place-review-cancel-reason>
                    ${escapeHtml(placesText('directory.cancel'))}
                  </button>
                </div>
              </form>
            </div>`
        : '';
    return `<div class="places-list-row places-review-list-row
          ${selected ? 'active' : ''}" data-place-id="${placeId}"
          role="listitem" tabindex="0"
          aria-label="${escapeHtml(`${issueLabel}: ${placePrimaryName(displayPlace)}`)}" ${selected ? 'aria-current="true"' : ''}>
        <div class="places-review-place-info">
          <span class="places-review-item-heading">${escapeHtml(issueLabel)}</span>
          <strong data-user-content>${placeName}</strong>
          ${placeSecondaryName(displayPlace) ? `<span data-user-content>${escapeHtml(placeSecondaryName(displayPlace))}</span>` : ''}
          <small>${escapeHtml(placesText('directory.linkedRecords'))}: ${linked}</small>
          ${matching ? `<small>${escapeHtml(t(matching.label))}</small>${matching.detail ? `<small>${escapeHtml(matching.detail)}</small>` : ''}` : ''}
          ${reasonMarkup}
        </div>
        <div class="places-review-row-actions">${matching?.retry ? `<button class="button ghost places-review-quiet-button" type="button" data-place-review-retry="${placeId}">${escapeHtml(placesText('directory.retryLookup'))}</button>` : ''}${actions}${selected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(placesText('directory.details'))}">${icon.info}<span>${escapeHtml(placesText('directory.details'))}</span></button>` : ''}</div>
      </div>`;
}

function renderPlaceDuplicateReviewRow({ pair, dismissal }, owners)
{
    const placeSummary = place => {
        const coordinates = normalizePlaceCoordinates(place);
        const position = coordinates ? `${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}` : placesText('directory.noCoordinates');
        const radiusLabel = formatPlaceRadius(place.approximateRadiusMeters);
        const radius = radiusLabel ? ` · ${radiusLabel}` : '';
        const linked = placeReviewConnectionTotal(place, owners);
        const alternatives = placeDisplayAlternativeNames(place);
        return `<div class="places-review-pair-member"><strong data-user-content>${escapeHtml(placeLocalizedDisplayText(place))}</strong>
            ${alternatives.length ? `<small data-user-content>${escapeHtml(alternatives.join(', '))}</small>` : ''}
            <small>${escapeHtml(position + radius)}</small><small>${escapeHtml(placesText('directory.linkedRecords'))}: ${linked}</small></div>`;
    };
    const leftId = escapeHtml(pair.left.id);
    const rightId = escapeHtml(pair.right.id);
    const selected = state.selectedPlaceReviewPairKey === pair.key;
    const actions = dismissal
        ? `<button class="button secondary places-review-restore-button" type="button"
            data-place-pair-restore="${escapeHtml(pair.key)}">${escapeHtml(placesText('review.restore'))}</button>`
        : `<button class="button primary" type="button" data-place-pair-merge="${leftId}" data-place-pair-other="${rightId}">${escapeHtml(placesText('directory.merge'))}</button>
           <button class="button ghost" type="button" data-place-pair-dismiss="${leftId}" data-place-pair-other="${rightId}">${escapeHtml(placesText('directory.keepSeparate'))}</button>`;
    return `<div class="places-list-row places-review-list-row places-review-pair-row ${selected ? 'active' : ''}"
        role="listitem" data-place-pair-key="${escapeHtml(pair.key)}" tabindex="0"
        aria-label="${escapeHtml(`${placesText('directory.possibleDuplicate')}: ${placeLocalizedDisplayText(pair.left)} ↔ ${placeLocalizedDisplayText(pair.right)}`)}"
        ${selected ? 'aria-current="true"' : ''}>
        <div class="places-review-place-info">
          <span class="places-review-item-heading">${escapeHtml(placesText('directory.possibleDuplicate'))}</span>
          <div class="places-review-pair-names" data-user-content><strong>${escapeHtml(placeLocalizedDisplayText(pair.left))}</strong>
            <span aria-hidden="true">↔</span><strong>${escapeHtml(placeLocalizedDisplayText(pair.right))}</strong></div>
          <div class="places-review-pair-members">${placeSummary(pair.left)}${placeSummary(pair.right)}</div>
        </div>
        <div class="places-review-row-actions">${actions}${selected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(placesText('directory.details'))}">${icon.info}<span>${escapeHtml(placesText('directory.details'))}</span></button>` : ''}</div></div>`;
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
          <strong>${escapeHtml(group.title)}</strong>
          <span class="places-review-group-count ${group.key !== 'dismissed' && group.items.length > 0 ? 'is-warning' : ''}">
            ${group.items.length}
          </span>
        </summary>
        <div class="places-review-group-body">
          ${group.items.length
            ? `<p class="places-review-group-description">
                ${icon.info}
                <span>${escapeHtml(group.description)}</span>
              </p>`
            : ''}
          ${group.items.length
            ? `<div class="places-review-rows" role="list">
                ${group.items.map(item => renderPlaceReviewListRow(item, owners)).join('')}
              </div>`
            : `<p class="places-review-group-empty">${escapeHtml(group.empty)}</p>`}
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
            ${escapeHtml(placesText('directory.noMatchingReviewItems'))}. ${escapeHtml(placesText('directory.tryADifferentSearch'))}
          </p>`
        : '';

    replaceSharedSearchMarkup(main, `<div class="${placesInspectorShellClasses()}" data-i18n-migrated>
        <section class="places-main"><div class="places-review-shell">
          <header class="places-page-head places-review-head">
            <div class="places-title"><h1 class="app-page-title">${escapeHtml(placesText('directory.needsReview'))}</h1>
              <p>${escapeHtml(placesText('directory.placesWithDetailsThatMay'))}</p>
            </div>
          </header>
          <div class="places-review-controls">
            <label class="app-search-field" aria-label="${escapeHtml(placesText('directory.searchPlacesNeedingReview'))}">
              ${icon.search}<input id="placesReviewSearch" type="search"
                placeholder="${escapeHtml(placesText('directory.searchReviewItems'))}"
                value="${escapeHtml(state.placesSearch || '')}">
            </label>
          </div>
          <div class="places-review-content">
            ${noResults}
            <div class="places-list-panel places-review-list-panel"
              role="region" aria-label="${escapeHtml(placesText('directory.placesNeedingReview'))}">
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
    if (actions) actions.insertAdjacentHTML('beforeend', `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(placesText('directory.details'))}">${icon.info}<span>${escapeHtml(placesText('directory.details'))}</span></button>`);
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
        showToast(placesText('directory.reviewItemDismissed'));
    }));

    root.querySelectorAll('[data-place-review-restore]').forEach(button => button.addEventListener('click', () =>
    {
        const placeId = button.dataset.placeReviewRestore;
        const groupKey = button.dataset.placeReviewType;
        if (!restorePlaceReviewIssue(placeId, groupKey)) return;
        rerenderPlacesReviewAfterAction(placeId, groupKey);
        showToast(placesText('directory.reviewItemRestored'));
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
                && entered.trim() === placeReviewReasonDisplay(PLACE_REVIEW_DEFAULT_MISSING_REASON)
                ? PLACE_REVIEW_DEFAULT_MISSING_REASON
                : entered;
            if (!updatePlaceReviewDismissalReason(placeId, issueType, reason)) return;
            rerenderPlacesReviewAfterAction(placeId, 'dismissed');
            main.querySelector(`[data-place-review-edit-reason="${CSS.escape(placeId)}"]`)
                ?.focus({ preventScroll: true });
            showToast(placesText('directory.reviewReasonSaved'), { translated: true });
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
        <div class="${shellClasses}" data-i18n-migrated>
          <section class="places-main">
            <div class="places-page">
              <header class="places-page-head">
                <div class="places-title">
                  <h1 class="app-page-title" data-user-content>
                    ${escapeHtml(placesPageTitle())}
                  </h1>

                  <p>
                    ${escapeHtml(placesPageSubtitle())}
                  </p>
                </div>

                <div class="places-header-actions">
                  <button
                    class="button primary"
                    type="button"
                    id="placesAddPlace"
                    aria-label="${escapeHtml(placesText('editor.addPlace'))}"
                    title="${escapeHtml(placesText('editor.addPlace'))}">
                    ${icon.plus}
                    <span>${escapeHtml(placesText('editor.addPlace'))}</span>
                  </button>
                </div>
              </header>

              <div
                class="places-toolbar"
                aria-label="${escapeHtml(placesText('toolbar.controls'))}">

                <div class="places-toolbar-left">
                  <label
                    class="app-search-field"
                    aria-label="${escapeHtml(placesText('toolbar.search'))}">

                    ${icon.search}

                    <input
                      id="placesSearch"
                      type="search"
                      placeholder="${escapeHtml(placesText('toolbar.searchPlaceholder'))}"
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
                    aria-label="${escapeHtml(hasActiveFilters
                        ? placesText('toolbar.filtersActive', { count: activeFilterCount })
                        : placesText('toolbar.openFilters'))}">

                    <span
                      class="people-filter-icon"
                      aria-hidden="true">

                      ${
                            hasActiveFilters
                                ? icon.filterclear
                                : icon.filter
                        }
                    </span>

                    <span>${escapeHtml(placesText('toolbar.filters'))}</span>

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
                    aria-label="${escapeHtml(placesText('editor.addPlace'))}"
                    title="${escapeHtml(placesText('editor.addPlace'))}">
                    ${icon.plus}
                    <span class="places-mobile-add-full">${escapeHtml(placesText('editor.addPlace'))}</span>
                    <span class="places-mobile-add-short">${escapeHtml(placesText('inspector.add'))}</span>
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
                            placesText('toolbar.sort'),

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
                          aria-label="${escapeHtml(placesText('route.routeSettings'))}"
                          aria-haspopup="dialog"
                          aria-expanded="false"
                          title="${escapeHtml(placesText('route.routeSettings'))}">

                          ${icon.link}

                          <span>${escapeHtml(placesText('toolbar.routes'))}</span>
                        </button>
                      `
                            : ''
                    }

                  <div
                    class="albums-view-switch places-view-switch"
                    role="group"
                    aria-label="${escapeHtml(placesText('toolbar.viewMode'))}">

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
                      aria-label="${escapeHtml(placesText('toolbar.mapView'))}"
                      title="${escapeHtml(placesText('toolbar.mapView'))}"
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
                      aria-label="${escapeHtml(placesText('map.listView'))}"
                      title="${escapeHtml(placesText('map.listView'))}"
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
    if (!list.length)
        return `<div class="places-empty"><strong>${escapeHtml(placesText('list.emptyTitle'))}</strong><span>${escapeHtml(placesText('list.emptyMessage'))}</span></div>`;
    const linkedPeopleCounts = placeAssociationIndex().counts;
    const duplicateCounts = new Map();
    getPlaceDuplicatePairs().filter(pair => !placeDuplicateDismissal(pair)).forEach(pair =>
    {
        for (const place of [pair.left, pair.right])
            duplicateCounts.set(place.id, (duplicateCounts.get(place.id) || 0) + 1);
    });
    const head = ['place', 'country', 'map', 'linkedPeople', 'updated', 'actions']
        .map(key => `<span>${escapeHtml(placesText(`list.columns.${key}`))}</span>`).join('');
    return `
        <div class="places-list-panel">
          <div class="places-list-head">${head}</div>
          ${list.map(place =>
    {
        const linkedPeople = linkedPeopleCounts.get(place.id) || 0;
        const issueCount = getActivePlaceReviewIssues(place, owners).length + (duplicateCounts.get(place.id) || 0);
        const reviewIndicator = issueCount
            ? `<button class="places-list-review" type="button" data-place-review-link="${escapeHtml(place.id)}">${escapeHtml(issueCount > 1
                ? placesText('inspector.issueCount', { count: issueCount }) : placesText('directory.needsReview'))}</button>`
            : '';
        const signature = JSON.stringify([place.name, place.updatedAt, placeHasCoordinates(place), issueCount, linkedPeople,
            place.id === state.selectedPlaceId, state.language]);
        const display = placeDisplayRecord(place);
        const name = placePrimaryName(display);
        const mapState = escapeHtml(placesText(placeHasCoordinates(place) ? 'status.onMap' : 'status.notOnMap'));
        const details = place.id === state.selectedPlaceId
            ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(placesText('directory.details'))}">${icon.info}<span>${escapeHtml(placesText('directory.details'))}</span></button>`
            : '';
        return `<div class="places-list-row ${place.id === state.selectedPlaceId ? 'active' : ''}" data-matching-signature="${escapeHtml(signature)}" data-place-id="${escapeHtml(place.id)}" tabindex="0" role="row" aria-selected="${place.id === state.selectedPlaceId}"><div><strong data-user-content>${escapeHtml(name)}</strong><span>${escapeHtml(placeSecondaryName(display) || placesText('inspector.noBroaderPlace'))}</span><small class="places-list-mobile-status">${mapState}</small>${reviewIndicator}</div><span class="places-list-country">${escapeHtml(placeCountry(place) || placesText('inspector.unknown'))}</span><span class="places-list-map-state">${mapState}</span><span class="places-list-people"><span class="places-list-people-mobile-label">${escapeHtml(placesText('directory.linkedPeople'))}: </span>${linkedPeople}</span><span class="places-list-updated">${escapeHtml(formatPlaceUpdatedAt(place.updatedAt))}</span>${details}<button class="places-row-more" type="button" data-place-menu="${escapeHtml(place.id)}" aria-label="${escapeHtml(placesText('inspector.moreActionsFor', { name }))}" aria-haspopup="menu">${icon.more}</button></div>`;
    }).join('')}</div>`;
}

function routeExcludedReasonSummary(route)
{
    const counts = route?.excludedByReason || {};
    return ['missingDate', 'missingYear', 'missingPlace', 'missingCoordinates']
        .filter(key => counts[key] > 0)
        .map(key => placesText(`route.excluded.${key}`, { count: counts[key] }))
        .join(' · ');
}

function placesRouteExcludedHeading(route)
{
    return placesText('route.excludedHeading', { count: route.excludedCount });
}

function renderPlacesRouteSummary()
{
    if (!state.placesShowRoute) return '';
    const route = normalizePlacesRouteSelection();
    if (!route.configured) return '';
    const metrics = [
        placesRoutePopupCount(route.stops.length, 'stops'),
        placesRoutePopupCount(route.distinctPlaceCount, 'places'),
        route.mode === 'surname' ? placesRoutePopupCount(route.peopleCount, 'people') : '',
        route.dateSpan
    ].filter(Boolean).join(' - ');
    const excludedSummary = routeExcludedReasonSummary(route);
    return `
        <section class="places-route-summary ${route.available ? '' : 'is-unavailable'}" aria-live="polite" aria-label="${escapeHtml(placesText('directory.activeRoute'))}">
          <div class="places-route-summary-head">
            <div class="places-route-summary-icon" aria-hidden="true">${route.available ? icon.link : icon.warning}</div>
            <div class="places-route-summary-title">
              <strong data-user-content>${escapeHtml(route.subject)}</strong>
              <span>${escapeHtml(placesText(route.mode === 'surname' ? 'route.surnameRoute' : 'route.personRoute'))}</span>
            </div>
            <div class="places-route-summary-actions">
              <button class="places-route-change" type="button" data-route-change>${escapeHtml(placesText('directory.change'))}</button>
              <button class="places-route-clear" type="button" data-route-panel-clear aria-label="${escapeHtml(placesText('directory.clearRoute'))}" title="${escapeHtml(placesText('directory.clearRoute'))}">${icon.close}</button>
            </div>
          </div>
          ${route.available
                ? `<div class="places-route-summary-metrics">${escapeHtml(metrics)}</div>`
                : `<div class="places-route-summary-warning">${escapeHtml(placesText('directory.routeNeedsAtLeastTwo'))}</div>`}
          ${route.available && routeHasApproximateStops(route)
                ? `<div class="places-route-summary-estimate" role="note">${icon.info}
                    <span>${escapeHtml(placesText('directory.routeUsesRepresentativeCentersFor'))}</span>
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
          aria-label="${escapeHtml(placesText('map.label'))}">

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
              aria-label="${escapeHtml(placesText('map.legend'))}"
              ${
                    state.placesMapInfoExpanded
                        ? ''
                        : 'hidden'
                }>

              <strong class="places-map-legend-title">${escapeHtml(placesText('map.legend'))}</strong>

              <div class="places-map-legend-item">
                <span
                  class="places-map-legend-marker"
                  aria-hidden="true">
                </span>

                <span>${escapeHtml(placesText('map.legendPlace'))}</span>
              </div>

              <div class="places-map-legend-item">
                <span
                  class="
                    places-map-legend-marker
                    selected
                  "
                  aria-hidden="true">
                </span>

                <span>${escapeHtml(placesText('map.legendSelectedPlace'))}</span>
              </div>

              ${list.some(placeHasApproximateArea)
                    || (state.placesShowRoute && route.available && routeHasApproximateStops(route))
                ? `<div class="places-map-legend-item">
                    <span class="places-map-legend-area" aria-hidden="true"></span>
                    <span>${escapeHtml(placesText('directory.approximateLocation'))}</span>
                  </div>` : ''}

              ${state.placesShowRoute && route.available ? `
                <div class="places-map-legend-item">
                  <span class="places-map-legend-route" aria-hidden="true"></span>
                  <span>${escapeHtml(placesText(route.mode === 'surname' ? 'route.surnameRoute' : 'route.personRoute'))}</span>
                </div>` : ''}
            </div>

            <div
              class="places-map-navigation"
              aria-label="${escapeHtml(placesText('map.navigation'))}">

              <button
                type="button"
                data-map-zoom-out
                aria-label="${escapeHtml(placesText('map.zoomOut'))}"
                title="${escapeHtml(placesText('map.zoomOut'))}">
                ${icon.minus || icon.close}
              </button>

              <button
                type="button"
                data-map-zoom-in
                aria-label="${escapeHtml(placesText('map.zoomIn'))}"
                title="${escapeHtml(placesText('map.zoomIn'))}">
                ${icon.plus}
              </button>

              <button
                type="button"
                data-map-fit
                aria-label="${escapeHtml(placesText('directory.centreMapOnSelectedPlace'))}"
                title="${escapeHtml(placesText('directory.centreMapOnSelectedPlace'))}"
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
                aria-label="${escapeHtml(placesText('map.showLegend'))}"
                title="${escapeHtml(placesText('map.legend'))}"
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
                <strong data-places-coordinate-output>${escapeHtml(placesText('map.noPointSelected'))}</strong>
                <div class="places-coordinate-tools">
                  <button class="button secondary" type="button"
                    id="placesUseMapCentre"
                    aria-label="${escapeHtml(placesText('directory.useMapCentre'))}"
                    title="${escapeHtml(placesText('directory.useMapCentre'))}">
                    ${icon.mapCenter}
                  </button>
                  <button class="button secondary" type="button"
                    id="placesCopyCoordinates"
                    aria-label="${escapeHtml(placesText('directory.copyCoordinates'))}"
                    title="${escapeHtml(placesText('directory.copyCoordinates'))}" disabled>
                    ${icon.copy}
                  </button>
                </div>
              </div>
              <span data-places-map-instruction hidden></span>
            </div>

            <div class="places-map-accuracy" role="group"
              aria-label="${escapeHtml(placesText('directory.positionAccuracy'))}">
              <label>
                <input type="radio" name="placesMapLocationMode"
                  value="exact" checked>
                <span>${escapeHtml(placesText('directory.exactPoint'))}</span>
              </label>
              <label>
                <input type="radio" name="placesMapLocationMode"
                  value="approximate">
                <span>${escapeHtml(placesText('directory.approximateArea'))}</span>
              </label>
            </div>

            <label class="places-map-radius-field"
              data-places-map-radius-field hidden>
              <span>${escapeHtml(placesText('directory.radiusKm'))}</span>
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
                ${escapeHtml(placesText('directory.cancel'))}
              </button>
              <button class="button primary" type="button"
                id="placesConfirmMapEdit" disabled>
                ${escapeHtml(placesText('directory.usePosition'))}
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
            + escapeHtml(placesText('directory.noMatchingReviewItems')) + '. ' + escapeHtml(placesText('directory.tryADifferentSearch')) + '</p>' : '';
        const region = main.querySelector('.places-review-content');
        const panel = region?.querySelector('.places-review-list-panel');
        if (region && panel)
        {
            region.querySelector('.places-review-no-results')?.remove();
            if (noResults) panel.insertAdjacentHTML('beforebegin', noResults);
            patchPanel(panel, '<div class="places-list-panel places-review-list-panel" role="region" aria-label="'
                + escapeHtml(placesText('directory.placesNeedingReview')) + '">' + review.groups.map(group =>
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
