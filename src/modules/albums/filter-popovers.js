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

    return `<div class="albums-active-filterbar" aria-label="${escapeHtml(albumsText('filters.active'))}">
          ${chipMarkup}
          <span class="active-filter-actions">
            <button class="text-action" type="button" id="albumsClearFilters">${escapeHtml(sharedFilterText('resetFilters'))}</button>
          </span>
        </div>`;
}

function openAlbumsFilterModal(anchor)
{
    closeMenu();
    openSharedFilterModal({
        id: 'albumsFilterModal',
        title: albumsText('filters.title'),
        intro: albumsText('filters.intro'),
        schema: albumsFilterSchema,
        values: albumsFiltersWithDefaults(),
        prefix: 'albums-modal-filter',
        className: 'albums-filter-modal',
        anchor,
        onApply: filters =>
        {
            state.albumsFilters = albumsFiltersWithDefaults(filters);
            resetAlbumsPage();
            albumsAction('filter', renderAlbums);
        }
    });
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

