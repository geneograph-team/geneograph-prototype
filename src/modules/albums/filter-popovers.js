function renderAlbumsActiveFilterbar()
{
    const filters = albumsFiltersWithDefaults(state.albumsFilters);
    // [key, label, authored record label, value] — a multiple field gives one chip per value.
    const chips = [];
    if (filters.sourceId)
        chips.push(['sourceId', rpRecordPickerLabel('source', archiveSourceById(filters.sourceId)) || albumsText('filters.source'), true]);
    filters.personIds.forEach(personId => chips.push(['personIds', personId === 'none'
        ? albumsText('filters.noPeopleTagged')
        : rpRecordPickerLabel('person', getPerson(personId)) || getPersonDisplayName(personId), personId !== 'none', personId]));
    if (filters.placeId)
        chips.push(['placeId', filters.placeId === 'none'
            ? albumsText('filters.noKnownPlace')
            : rpRecordPickerLabel('place', getPlace(filters.placeId)) || getPlaceDisplay(filters.placeId), filters.placeId !== 'none']);
    if (filters.date.mode)
        chips.push(['date', sharedFilterYearRangeLabel(filters.date), false]);
    filters.albumIds.forEach(albumId => chips.push(['albumIds',
        albumDisplayField(getProjectAlbums(currentProjectId()).find(album => album.id === albumId), 'name') || getAlbumName(albumId),
        true, albumId]));
    if (filters.favouriteOnly)
        chips.push(['favouriteOnly', albumsText('filters.favouritesOnly'), false]);
    if (!chips.length) return '';

    const chipMarkup = chips.map(([key, label, authored, value = '']) => `<span class="filter-chip active-filter-chip">
            <span class="active-filter-chip-copy"${authored ? ' data-user-content' : ''}>${escapeHtml(label)}</span>
            <button class="active-filter-chip-remove" type="button" data-albums-remove-filter="${escapeHtml(key)}"
              data-albums-remove-filter-value="${escapeHtml(value)}"
              aria-label="${escapeHtml(sharedFilterRemoveValueLabel(label))}" title="${escapeHtml(albumsText('filters.remove'))}">${icon.close}</button>
          </span>`).join('');

    return `<div class="module-active-filterbar" aria-label="${escapeHtml(albumsText('filters.active'))}">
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
        applyLabel: criteria => sharedFilterText('showMatches', { count: matchingAlbumPhotos(criteria).length }),
        anchor,
        onApply: filters =>
        {
            state.albumsFilters = albumsFiltersWithDefaults(filters);
            resetAlbumsPage();
            albumsAction('filter', renderAlbums);
        }
    });
}

// Removes one chip: a single value of a multiple field, otherwise the whole field.
function removeAlbumFilter(key, value = '')
{
    const definition = sharedFilterDefinitionByKey(albumsFilterSchema, key);
    if (!definition) return;
    const filters = albumsFiltersWithDefaults();
    filters[key] = definition.multiple && value
        ? filters[key].filter(item => item !== value)
        : cloneSharedFilterValues([definition], {})[key];
    state.albumsFilters = filters;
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

