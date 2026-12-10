function bindPlaceListRows(root, { showOnMapOnDoubleClick = false } = {})
{
    root.querySelectorAll('.places-list-panel [data-place-id]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            if (event.target.closest('button,input,select,a')) return;
            selectPlace(row.dataset.placeId, { focusMap: false });
        });
        row.addEventListener('keydown', event =>
        {
            if (!['Enter', ' '].includes(event.key) || event.target.closest('button,input,select,a')) return;
            event.preventDefault();
            selectPlace(row.dataset.placeId, { focusMap: false });
        });
        if (showOnMapOnDoubleClick)
        {
            row.addEventListener('dblclick', event =>
            {
                if (event.target.closest('button,input,select,a')) return;
                showPlaceOnMap(row.dataset.placeId);
            });
        }
    });
}

function bindPlaceListMenus(root)
{
    root.querySelectorAll('.places-list-panel [data-place-menu]').forEach(button =>
    {
        button.addEventListener('click', event =>
        {
            event.stopPropagation();
            openPlaceActionsMenu(button.dataset.placeMenu, button);
        });
    });
}

function bindPlacesListContent(root)
{
    bindPlaceListRows(root, { showOnMapOnDoubleClick: state.placesViewMode === 'list' });
    bindPlaceListMenus(root);
    root.querySelectorAll('[data-place-review-link]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        openPlacesNeedsReview(button.dataset.placeReviewLink);
    }));
}

function bindPlacesControls(list)
{
    bindSearchInput(
        main,
        '#placesSearch',
        'placesSearch',
        renderPlaces
    );
    main.querySelector('#placesAddPlace')?.addEventListener('click', () => openPlaceModal());
    main.querySelector('#placesMobileAddPlace')?.addEventListener('click', () => openPlaceModal());
    main.querySelector('#placesFilterButton')?.addEventListener('click', event =>
    {
        openPlacesFilterModal(event.currentTarget);
    });
    bindAppSortControl(main, {
        id: 'placesSort',
        options: APP_SORT_OPTIONS.places,
        getField: () => state.placesSort,
        getDirection: () =>
            state.placesSortDirection,

        onChange: ({
            field,
            direction
        }) =>
        {
            state.placesSort = field;
            state.placesSortDirection =
                direction;

            renderPlacesMain();
        }
    });
    main
        .querySelector(
            '#placesClearFilters'
        )
        ?.addEventListener(
            'click',
            clearPlaceFilters
        );

    main
        .querySelector(
            '#placesSaveFilter'
        )
        ?.addEventListener(
            'click',
            openSaveCurrentPlaceFilterModal
        );

    main
        .querySelectorAll(
            '[data-places-remove-filter]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    removePlaceFilter(
                        button.dataset
                            .placesRemoveFilter
                    );
                }
            );
        });
    main.querySelectorAll('[data-places-mode]').forEach(button => button.addEventListener('click', () =>
    {
        if (placesMapRuntime.mode !== 'browse') cancelPlacesMapEditing();
        const nextMode = button.dataset.placesMode;
        if (nextMode === 'map' && state.placesViewMode !== 'map')
        {
            const selected = getPlace(state.selectedPlaceId);
            placesMapRuntime.pendingFocusPlaceId =
                placeHasCoordinates(selected) ? selected.id : null;
        }
        state.placesViewMode = nextMode;
        if (state.placesViewMode === 'list') destroyPlacesMap();
        renderPlacesMain();
    }));
    bindPlacesListContent(main);
    main
        .querySelector(
            '#placesRouteMenu'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                openPlacesRouteMenu(
                    event.currentTarget
                );
            }
        );
    main.querySelector('[data-route-change]')?.addEventListener('click', event =>
    {
        openPlacesRouteMenu(event.currentTarget);
    });
    main.querySelector('[data-route-panel-clear]')?.addEventListener('click', () =>
    {
        clearPlacesRoute();
        renderPlacesMain();
    });
    bindPlacesInspectorControls(main.querySelector('[data-places-inspector]') || main);
    if (state.placesViewMode === 'map')
    {
        bindPlacesMapEditingControls();
        main.querySelector('[data-map-zoom-in]')?.addEventListener('click', () => placesMapRuntime.map?.zoomIn());
        main.querySelector('[data-map-zoom-out]')?.addEventListener('click', () => placesMapRuntime.map?.zoomOut());
        main.querySelector('[data-map-fit]')?.addEventListener('click', () =>
        {
            const selected = getPlace(state.selectedPlaceId);
            if (placesMapReady() && placeHasCoordinates(selected))
            {
                updatePlacesMapSelection(selected.id, { focusMap: true });
            }
        });
    }
    bindToasts(main);
}

function openPlacesFilterModal(anchor)
{
    closeMenu();
    openSharedFilterModal({
        id: 'placesFilterModal',
        title: placesText('filters.title'),
        intro: placesText('filters.intro'),
        schema: placeFilterSchema,
        values: placeFilterFieldValues(),
        prefix: 'places-modal-filter',
        className: 'places-filter-modal',
        anchor,
        onApply: values =>
        {
            state.placesFilters = placeFiltersFromFieldValues(values);
            state.placesSavedFilterId = '';
            renderPlaces();
        }
    });
}

function openPlaceActionsMenu(
    placeId,
    anchor
)
{
    const place =
        getPlace(placeId);

    if (
        !place
        || !anchor
    )
    {
        return;
    }

    closeMenu();

    const menu =
        document.createElement(
            'div'
        );

    menu.className =
        'menu-popover app-action-menu';

    menu.id =
        'projectMenu';

    const hasCoordinates =
        placeHasCoordinates(
            place
        );

    menu.innerHTML = `<button type="button" data-action="map">${escapeHtml(placesText('menu.showOnMap'))}</button>
        <button type="button" data-action="edit">${escapeHtml(placesText('menu.edit'))}</button>
        <button type="button" data-action="canvas">${escapeHtml(placesText('menu.addToCanvas'))}</button>
        ${hasCoordinates ? `<button type="button" data-action="copy-coordinates">${escapeHtml(placesText('menu.copyCoordinates'))}</button>` : ''}
        <button class="danger" type="button" data-action="delete">${escapeHtml(placesText('menu.delete'))}</button>`;

    document.body.appendChild(
        menu
    );
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        async event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-action]'
                    )
                    ?.dataset
                    .action;

            if (!action)
            {
                return;
            }

            if (action === 'map')
            {
                showPlaceOnMap(
                    place.id
                );

                return;
            }

            if (action === 'edit')
            {
                closeMenu();

                openPlaceModal(
                    place.id
                );

                return;
            }

            if (action === 'canvas')
            {
                closeMenu();
                openGeneographBoardChooser(geneoPlaceTransferItems([place.id]));
                return;
            }

            if (action === 'delete')
            {
                closeMenu();

                openDeletePlaceModal(
                    place.id
                );

                return;
            }

            if (
                action
              === 'copy-coordinates'
            )
            {
                const coordinates =
                    formatPlaceCoordinates(
                        place
                    );

                closeMenu();

                try
                {
                    await navigator
                        .clipboard
                        .writeText(
                            coordinates
                        );

                    showToast(placesText('toasts.coordinatesCopied'));
                }
                catch
                {
                    showToast(
                        coordinates
                    );
                }
            }
        }
    );

    bindMenuLifecycle(anchor);
}

