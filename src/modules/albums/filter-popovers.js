function renderAlbumsActiveFilterbar()
{
    const filters = state.albumsFilters || defaultAlbumFilters;
    // [key, label, authored record label]
    const chips = [];
    if (filters.sourceId)
        chips.push(['sourceId', rpRecordPickerLabel('source', archiveSourceById(filters.sourceId)) || albumsText('filters.source'), true]);
    if (filters.personId)
        chips.push(['personId', filters.personId === 'none'
            ? albumsText('filters.noPeopleTagged')
            : rpRecordPickerLabel('person', getPerson(filters.personId)) || getPersonDisplayName(filters.personId), filters.personId !== 'none']);
    if (filters.placeId)
        chips.push(['placeId', filters.placeId === 'none'
            ? albumsText('filters.noKnownPlace')
            : rpRecordPickerLabel('place', getPlace(filters.placeId)) || getPlaceDisplay(filters.placeId), filters.placeId !== 'none']);
    if (filters.dateRange)
        chips.push(['dateRange', albumsText(filters.dateRange === 'dated' ? 'filters.knownDate' : 'filters.unknownDate'), false]);
    if (filters.favouriteOnly)
        chips.push(['favouriteOnly', albumsText('filters.favouritesOnly'), false]);
    if (!chips.length) return '';

    const chipMarkup = chips.map(([key, label, authored]) => `<span class="filter-chip active-filter-chip">
            <span class="active-filter-chip-copy"${authored ? ' data-user-content' : ''}>${escapeHtml(label)}</span>
            <button class="active-filter-chip-remove" type="button" data-albums-remove-filter="${escapeHtml(key)}"
              aria-label="${escapeHtml(sharedFilterRemoveValueLabel(label))}" title="${escapeHtml(albumsText('filters.remove'))}">${icon.close}</button>
          </span>`).join('');

    return `<div class="albums-active-filterbar" data-i18n-migrated aria-label="${escapeHtml(albumsText('filters.active'))}">
          ${chipMarkup}
          <span class="active-filter-actions">
            <button class="text-action" type="button" id="albumsClearFilters">${escapeHtml(albumsText('filters.clearAll'))}</button>
          </span>
        </div>`;
}

let albumsFilterReturnFocus =
    null;

function closeAlbumsFilterPopover({
    restoreFocus = false
} = {})
{
    const popover = document.getElementById('albumsFilterPopover');
    abortPopoverDismissLifecycle(popover);
    popover?.remove();
    document.getElementById('albumsFilterButton')?.setAttribute('aria-expanded', 'false');

    if (
        restoreFocus
        && albumsFilterReturnFocus
            ?.isConnected
    )
    {
        albumsFilterReturnFocus.focus({
            preventScroll:
            true
        });
    }

    albumsFilterReturnFocus =
        null;
}

function openAlbumsFilterPopover(
    anchor
)
{
    if (document.getElementById('albumsFilterPopover'))
    {
        closeAlbumsFilterPopover();
        return;
    }
    closeAlbumsFilterPopover();
    closePeopleFilterPopover();
    closeMenu();

    albumsFilterReturnFocus =
        anchor;
    anchor.setAttribute('aria-expanded', 'true');

    const filters =
        albumsFiltersWithDefaults();

    const popover =
        document.createElement(
            'div'
        );

    popover.className =
        'shared-filter-panel albums-shared-filter-popover';

    popover.id =
        'albumsFilterPopover';

    popover.setAttribute(
        'role',
        'dialog'
    );

    popover.setAttribute('aria-label', albumsText('filters.title'));
    popover.innerHTML = `<div class="shared-filter-panel-header" data-i18n-migrated>
          <div>
            <h3>${escapeHtml(albumsText('filters.title'))}</h3>
            <p>${escapeHtml(albumsText('filters.intro'))}</p>
          </div>
          <button class="control-icon-button shared-filter-panel-close" type="button"
            aria-label="${escapeHtml(i18nT('common:actions.close'))}" data-albums-filter-close>${icon.close}</button>
        </div>
        <div class="shared-filter-panel-body">${renderAlbumsFilterFields(filters, 'albums-popover-filter')}</div>
        <div class="shared-filter-panel-footer" data-i18n-migrated>
          <button class="text-action" type="button" data-albums-filter-reset>${escapeHtml(albumsText('filters.clear'))}</button>
          <div class="shared-filter-panel-actions">
            <button class="button secondary" type="button" data-albums-filter-cancel>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="button" data-albums-filter-apply>${escapeHtml(albumsText('filters.apply'))}</button>
          </div>
        </div>`;

    document.body.appendChild(popover);
    // Shared filter field builders still carry legacy static text (#309).
    localizeUI(popover);

    const controller =
        bindAlbumsFilterFields(
            popover,
            filters,
            'albums-popover-filter'
        );

    popover
        .querySelector(
            '[data-albums-filter-reset]'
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
            '[data-albums-filter-close]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closeAlbumsFilterPopover({
                    restoreFocus:
                true
                });
            }
        );

    popover
        .querySelector(
            '[data-albums-filter-cancel]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closeAlbumsFilterPopover({
                    restoreFocus:
                true
                });
            }
        );

    popover
        .querySelector(
            '[data-albums-filter-apply]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                state.albumsFilters =
                    controller?.getValues()
              || albumsFiltersWithDefaults();

                resetAlbumsPage();

                closeAlbumsFilterPopover();

                albumsAction('filter', renderAlbums);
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
                    '[data-albums-filter-close]'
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
        closeAlbumsFilterPopover,
        {
            listenEscape: true,
            triggerSelector: '#albumsFilterButton'
        }
    );
}

function removeAlbumFilter(
    key
)
{
    const definition =
        sharedFilterDefinitionByKey(
            albumsFilterSchema,
            key
        );

    if (!definition)
    {
        return;
    }

    const filters =
        albumsFiltersWithDefaults();

    filters[key] =
        definition.control
          === 'boolean'
            ? false
            : definition.defaultValue
              ?? '';

    state.albumsFilters =
        filters;

    resetAlbumsPage();
    albumsAction('filter', renderAlbums);
}

function clearAlbumFilters()
{
    state.albumsFilters =
        albumsFiltersWithDefaults(
            defaultAlbumFilters
        );

    resetAlbumsPage();
    albumsAction('filter', renderAlbums);
}

