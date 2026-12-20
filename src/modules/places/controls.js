function bindPlaceListRows(root, { showOnMapOnDoubleClick = false } = {})
{
    root.querySelectorAll('.places-list-panel [data-place-id]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            if (event.target.closest('button,input,select,a')) return;
            selectPlace(row.dataset.placeId, { focusMap: false });
            // Phones open the place's details, as a tap opens a photo or a file.
            if (innerWidth <= BREAKPOINTS.narrow) openMobileSurface('details');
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
        // Routes is a map; the list always shows the project's places.
        if (state.placesViewMode === 'list') state.placesRoutesShown = false;
        if (state.placesViewMode === 'list') destroyPlacesMap();
        renderPlacesMain();
    }));
    bindPlacesListContent(main);
    bindPlacesMapLegend(main.querySelector('#placesMapInfoPanel'));
    bindPlacesInspectorControls(main.querySelector('[data-places-inspector]') || main);
    bindPlacesRoutesToggle(main);
    bindPlacesRoutesControls(main.querySelector('[data-places-inspector]'));
    if (state.placesViewMode === 'map')
    {
        bindPlacesMapEditingControls();
        main.querySelector('[data-map-zoom-in]')?.addEventListener('click', () => placesMapRuntime.map?.zoomIn());
        main.querySelector('[data-map-zoom-out]')?.addEventListener('click', () => placesMapRuntime.map?.zoomOut());
        main.querySelector('[data-map-fit]')?.addEventListener('click', () =>
        {
            if (placesRoutesActive())
            {
                fitPlacesMap(placesRoutesPlaces());
                return;
            }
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
        applyLabel: criteria => sharedFilterText('showMatches', { count: matchingPlaces(placeFiltersFromFieldValues(criteria)).length }),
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

    // The inspector header shows Show on map, Add to canvas and Edit directly; other menus list them first (#819).
    const inInspector = Boolean(anchor.closest('.places-inspector-toolbar'));
    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([
        !inInspector && { items: [
            { action: 'map', icon: icon.mapPin, text: placesText('menu.showOnMap') },
            { action: 'canvas', icon: icon.whiteboard, text: placesText('menu.addToCanvas') },
            { action: 'edit', icon: icon.edit, text: placesText('menu.edit') }
        ] },
        { items: [hasCoordinates && { action: 'copy-coordinates', icon: icon.copy, text: placesText('menu.copyCoordinates') }] },
        { items: [{ action: 'delete', icon: icon.trash, text: placesText('menu.delete'), danger: true }] }
    ], 'data-action');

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

