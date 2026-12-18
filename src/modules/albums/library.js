// The empty-state wording for the current view. An album without photos shows
// its own description, which no longer has a page title to sit under.
function albumContext()
{
    if (state.albumsView === 'album')
    {
        const album = getProjectAlbums().find(item => item.id === state.activeAlbumId);
        return {
            description: albumDisplayField(album, 'description'),
            empty: albumsText('views.album.empty')
        };
    }
    const view = state.albumsView === 'favorites' || state.albumsView === 'unassigned' ? state.albumsView : 'all';
    return { description: '', empty: albumsText(`views.${view}.empty`) };
}

// Search matches the stored text and, for unchanged sample records, its displayed translation.
function photoSearchText(photo)
{
    const albums = getProjectAlbums(photo.projectId);
    return [
        ...photoSearchFields(photo),
        ...getPhotoPeople(photo).map(person => formatPersonFullName(person) || ''),
        ...(photo.albumIds || []).flatMap(albumId => albumSearchNames(albums.find(album => album.id === albumId)))
    ].join(' ').toLowerCase();
}

function photoSearchFields(photo)
{
    const place = photo.placeId ? getPlace(photo.placeId) : null;
    return [photo.title, photo.filename, photo.caption, photo.placeText, place?.name || '',
        photoDisplayField(photo, 'title'), photoDisplayField(photo, 'caption'), photoDisplayField(photo, 'placeText'),
        place ? placeLocalizedDisplayText(place) : ''];
}

function albumSearchNames(album)
{
    return album ? [album.name || '', albumDisplayField(album, 'name')] : [];
}

function albumPhotoSearchIndex(projectId)
{
    const context = acquireProjectReadModel(projectId);
    return context.read('albums:photo-search', ['media', 'albums', 'people', 'places'], id =>
    {
        const people = projectPeopleIndex(context).rawById;
        const albums = new Map(getProjectAlbums(id).map(album => [album.id, albumSearchNames(album).join(' ')]));
        const peopleText = new Map();
        const prepared = new WeakMap();
        return photo =>
        {
            if (prepared.has(photo)) return prepared.get(photo);
            const linked = [...new Set(photo.personIds || [])].flatMap(personId =>
            {
                const person = people.get(personId);
                if (!person) return [];
                if (!peopleText.has(personId)) peopleText.set(personId, {
                    name: formatPersonFullName(person) || '', haystack: personSearchHaystack(person)
                });
                return [peopleText.get(personId)];
            });
            const result = { text: [...photoSearchFields(photo),
                ...linked.map(person => person.name), ...(photo.albumIds || []).map(albumId => albums.get(albumId) || '')
            ].join(' ').toLowerCase(), linked };
            prepared.set(photo, result);
            return result;
        };
    }, [state.language]);
}

function photoMatchesSearch(photo, query, tokens, prepare)
{
    if (!query) return true;
    if (!prepare) return photoSearchText(photo).includes(query)
        || getPhotoPeople(photo).some(person => personSearchMatches(tokens, personSearchHaystack(person)));
    const entry = prepare(photo);
    return entry.text.includes(query) || entry.linked.some(person => personSearchMatches(tokens, person.haystack));
}

function filteredAlbumPhotos()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Albums')) return filteredAlbumPhotosWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Albums');
    if (!trace) return filteredAlbumPhotosWithDiagnosticsBody();
    const result = appPerf.phase(trace, 'query', () => filteredAlbumPhotosWithDiagnosticsBody());
    appPerf.count(trace, 'recordsMatched', result.length, true);
    return result;
}

// "Known date" keeps photos with a known date, as before; a year range matches overlapping dates.
function albumsPhotoMatchesDateFilter(photo, range)
{
    const date = photoDateModel(photo);
    if (range.mode === 'known') return date.state === 'known';
    if (range.mode === 'unknown') return date.state !== 'known';
    return date.state === 'known' && genealogyDateMatchesYearFilter(date, range);
}

function filteredAlbumPhotosWithDiagnosticsBody()
{
    const photos = matchingAlbumPhotos(state.albumsFilters);
    return sortAlbumPhotos(photos);
}

function matchingAlbumPhotos(criteria)
{
    let photos =
        getProjectPhotos(
            currentProjectId()
        );

    if (
        state.albumsView === 'album'
    )
    {
        photos =
            photos.filter(
                photo =>
                    (
                        photo.albumIds || []
                    ).includes(
                        state.activeAlbumId
                    )
            );
    }
    else if (
        state.albumsView
          === 'favorites'
    )
    {
        photos =
            photos.filter(
                photo =>
                    photo.favorite
            );
    }
    else if (
        state.albumsView
          === 'unassigned'
    )
    {
        photos =
            photos.filter(
                photo =>
                    !(
                        photo.albumIds || []
                    ).length
            );
    }

    const query =
        String(
            state.albumsSearch || ''
        )
            .trim()
            .toLowerCase();

    if (query)
    {
        const tokens = personSearchTokens(query);
        const prepare = albumPhotoSearchIndex(currentProjectId());
        photos = photos.filter(photo => photoMatchesSearch(photo, query, tokens, prepare));
    }

    const filters = albumsFiltersWithDefaults(criteria);
    if (filters.sourceId)
    {
        const linkedPhotoIds = new Set(
            archiveSourceConnectionRecords(archiveSourceById(filters.sourceId), 'photo').map(photo => photo.id));
        photos = photos.filter(photo => linkedPhotoIds.has(photo.id));
    }
    // Any of the chosen people; "none" keeps photos with nobody tagged.
    if (filters.personIds.length)
    {
        const personIds = new Set(filters.personIds);
        photos = photos.filter(photo =>
        {
            const tagged = photo.personIds || [];
            return tagged.length ? tagged.some(id => personIds.has(id)) : personIds.has('none');
        });
    }
    if (filters.placeId === 'none')
        photos = photos.filter(photo => !photo.placeId && !photo.placeText);
    else if (filters.placeId)
        photos = photos.filter(photo => photo.placeId === filters.placeId);
    if (filters.albumIds.length)
    {
        const albumIds = new Set(filters.albumIds);
        photos = photos.filter(photo => (photo.albumIds || []).some(id => albumIds.has(id)));
    }
    if (filters.favouriteOnly)
        photos = photos.filter(photo => photo.favorite);
    if (filters.date.mode)
        photos = photos.filter(photo => albumsPhotoMatchesDateFilter(photo, filters.date));
    return photos;
}

function sortAlbumPhotos(photos)
{
    return appSortRecords(photos, {
        field:
          state.albumsSort,

        direction:
          state.albumsSortDirection,

        extractors: {
            photoName: {
                type: 'text',
                get: photo =>
                    photoDisplayTitle(photo)
            },

            updated: {
                type: 'number',
                get: photo =>
                    appSortTimestamp(
                        photo.updatedAt
                    )
            },

            added: {
                type: 'number',
                get: photo =>
                    appSortTimestamp(
                        photo.createdAt
                    )
            }
        },

        getFallback:
          photo =>
              photoDisplayTitle(photo)
    });
}

const ALBUMS_ROWS_PER_PAGE_OPTIONS =
    Object.freeze([
        10,
        25,
        50,
        100
    ]);

function normalizeAlbumsRowsPerPage(
    value = state.albumsRowsPerPage
)
{
    const parsedValue =
        Number(value);

    return ALBUMS_ROWS_PER_PAGE_OPTIONS
        .includes(parsedValue)
        ? parsedValue
        : 25;
}

function resetAlbumsPage()
{
    state.albumsPage = 1;
}

function getAlbumsPagination(
    totalCount
)
{
    const total =
        Math.max(
            0,
            Number(totalCount) || 0
        );

    const rowsPerPage =
        normalizeAlbumsRowsPerPage();

    state.albumsRowsPerPage =
        rowsPerPage;

    const totalPages =
        Math.max(
            1,
            Math.ceil(
                total / rowsPerPage
            )
        );

    const currentPage =
        Math.min(
            totalPages,
            Math.max(
                1,
                Math.trunc(
                    Number(state.albumsPage)
              || 1
                )
            )
        );

    /*
      * Clamp the stored page when deletions or filters
      * reduce the number of available pages.
      */
    state.albumsPage =
        currentPage;

    const startIndex =
        total
            ? (
                currentPage - 1
            ) * rowsPerPage
            : 0;

    const endIndex =
        Math.min(
            startIndex + rowsPerPage,
            total
        );

    return {
        totalCount:
          total,

        rowsPerPage,

        totalPages,

        currentPage,

        startIndex,

        endIndex,

        firstVisible:
          total
              ? startIndex + 1
              : 0,

        lastVisible:
          total
              ? endIndex
              : 0
    };
}

function getAlbumsListPage(
    photos = filteredAlbumPhotos()
)
{
    const source =
        Array.isArray(photos)
            ? photos
            : [];

    const pagination =
        getAlbumsPagination(
            source.length
        );

    return {
        pagination,

        photos:
          source.slice(
              pagination.startIndex,
              pagination.endIndex
          )
    };
}

function currentAlbumsPagePhotos(photos = filteredAlbumPhotos())
{
    /*
      * Grid view remains unpaginated.
      */
    if (
        state.albumsViewMode !== 'list'
    )
    {
        return photos;
    }

    return getAlbumsListPage(
        photos
    ).photos;
}

function ensureSelectedAlbumPhotoOnListPage(photos)
{
    if (
        state.albumsViewMode !== 'list'
    )
    {
        return;
    }

    const pagePhotos =
        currentAlbumsPagePhotos(photos);

    const selectedIsOnPage =
        pagePhotos.some(photo =>
            photo.id === state.selectedPhotoId
        );

    if (selectedIsOnPage)
    {
        return;
    }

    const nextPhotoId =
        pagePhotos[0]?.id
        || null;

    state.selectedPhotoId =
        nextPhotoId;
}

function renderAlbumsPagination(pagination)
{
    if (pagination.totalPages <= 1) return '';
    // Reuse the pure People page-token helper.
    const tokens = peoplePaginationTokens(pagination.currentPage, pagination.totalPages);
    return `<nav class="pagination" aria-label="${escapeHtml(albumsText('list.pages'))}">
          <button class="page-button icon-rotate-left" type="button" data-albums-page="${pagination.currentPage - 1}"
            aria-label="${escapeHtml(albumsText('list.previousPage'))}" ${pagination.currentPage === 1 ? 'disabled' : ''}>${icon.chevron}</button>
          ${tokens.map((token, index) => token === 'ellipsis'
            ? `<span class="pagination-ellipsis" aria-hidden="true" data-pagination-gap="${index}">…</span>`
            : `<button class="page-button ${token === pagination.currentPage ? 'active' : ''}" type="button" data-albums-page="${token}"
                aria-label="${escapeHtml(albumsText('list.goToPage', { page: token }))}" ${token === pagination.currentPage ? 'aria-current="page"' : ''}>${token}</button>`).join('')}
          <button class="page-button" type="button" data-albums-page="${pagination.currentPage + 1}"
            aria-label="${escapeHtml(albumsText('list.nextPage'))}" ${pagination.currentPage === pagination.totalPages ? 'disabled' : ''}>${icon.chevron}</button>
        </nav>`;
}

function renderAlbumsListFooter(pagination)
{
    const range = pagination.totalCount ? `${pagination.firstVisible}–${pagination.lastVisible}` : '0';
    return `<div class="table-footer people-table-footer albums-list-footer">
          <span class="people-table-footer-summary" aria-live="polite">${escapeHtml(albumsText('list.showing', { range, count: pagination.totalCount }))}</span>
          ${renderAlbumsPagination(pagination)}
          <label class="people-rows-per-page" for="albumsRowsPerPage">
            <span class="people-rows-per-page-label">${escapeHtml(albumsText('list.rowsPerPage'))}</span>
            <span class="common-select-shell people-rows-select-shell">
              <select class="common-select people-rows-select" id="albumsRowsPerPage" aria-label="${escapeHtml(albumsText('list.rowsPerPage'))}">
                ${ALBUMS_ROWS_PER_PAGE_OPTIONS.map(option =>
                    `<option value="${option}" ${pagination.rowsPerPage === option ? 'selected' : ''}>${option}</option>`).join('')}
              </select>
              <span class="common-select-chevron people-rows-select-chevron" aria-hidden="true">${icon.chevron}</span>
            </span>
          </label>
        </div>`;
}

function ensureSelectedAlbumPhoto(visible = filteredAlbumPhotos())
{

    const currentIsVisible =
        visible.some(
            photo =>
                photo.id === state.selectedPhotoId
        );

    if (!currentIsVisible)
    {
        const nextPhotoId =
            visible[0]?.id
          || null;

        state.selectedPhotoId =
            nextPhotoId;
    }

    const visibleIds =
        new Set(
            visible.map(photo => photo.id)
        );

    state.selectedPhotoIds =
        (state.selectedPhotoIds || [])
            .filter(
                id => visibleIds.has(id)
            );
}

function albumFilterCount(
    filters = state.albumsFilters
)
{
    const normalized =
        albumsFiltersWithDefaults(
            filters
        );

    return albumsFilterSchema
        .filter(definition =>
            sharedFilterValueIsActive(
                definition,
                normalized[
                    definition.key
                ]
            )
        )
        .length;
}

function albumsHaveActiveQuery()
{
    return Boolean(String(state.albumsSearch || '').trim() || albumFilterCount());
}

let albumsGridResizeObserver = null;
let albumsGridCardObserver = null;
let albumsGridResizeFrame = null;
let albumsGridHydrationFrame = null;
const albumsGridMountedLimit = 128;
const albumsGridHydrationBatch = 6;

function disconnectAlbumsGridResizeObserver()
{
    albumsGridCardObserver?.disconnect();
    albumsGridCardObserver = null;
    if (albumsGridHydrationFrame !== null) cancelAnimationFrame(albumsGridHydrationFrame);
    albumsGridHydrationFrame = null;
    albumsGridResizeObserver?.disconnect();
    albumsGridResizeObserver = null;
    if (albumsGridResizeFrame !== null)
    {
        cancelAnimationFrame(albumsGridResizeFrame);
        albumsGridResizeFrame = null;
    }
}

function updateAlbumsGridLayout()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Albums')) return updateAlbumsGridLayoutWithDiagnosticsBody();
    return appPerf.run('Albums', 'resize', () => albumsPhase('layoutReadsWrites', updateAlbumsGridLayoutWithDiagnosticsBody));
}

function updateAlbumsGridLayoutWithDiagnosticsBody()
{
    if (state.activeModule !== 'Albums' || state.albumsViewMode !== 'grid') return;
    const content = main.querySelector('.albums-content');
    const grid = content?.querySelector('[data-albums-justified-grid]');
    if (!grid?.albumsPhotos?.length) return;
    const cards = new Map([...grid.querySelectorAll('[data-photo-id]')].map(card => [card.dataset.photoId, card]));
    const focused = grid.contains(document.activeElement) ? document.activeElement : null;
    const fragment = document.createDocumentFragment();
    for (const row of buildJustifiedPhotoRows(grid.albumsPhotos, state.albumsGridWidth))
    {
        const element = document.createElement('div');
        element.className = 'albums-justified-row ' + (row.justified ? 'is-justified' : 'is-incomplete');
        element.style.setProperty('--albums-row-preview-height', row.height + 'px');
        for (const { photo, width } of row.items)
        {
            const card = cards.get(photo.id);
            card.style.setProperty('--albums-card-width', width + 'px');
            element.append(card);
        }
        fragment.append(element);
    }
    grid.classList.remove('is-measuring');
    grid.replaceChildren(fragment);
    focused?.focus({ preventScroll: true });
}

function bindAlbumsGridResizeObserver(photos)
{
    disconnectAlbumsGridResizeObserver();
    if (state.activeModule !== 'Albums' || state.albumsViewMode !== 'grid') return;
    const content = main.querySelector('.albums-content');
    const grid = content?.querySelector('[data-albums-justified-grid]');
    if (!grid) return;
    grid.albumsPhotos = photos;
    const byId = new Map(photos.map(photo => [photo.id, photo]));
    grid.albumsPhotosById = byId;
    if (!grid.albumsFocusBound)
    {
        grid.albumsFocusBound = true;
        grid.addEventListener('focusin', event =>
        {
            const card = event.target.closest('[data-photo-id]');
            if (!card) return;
            if (!card.albumsHydrated) observeAlbumsHydration(grid, () => hydrateAlbumsGridCard(grid, card));
            touchAlbumsGridCard(grid, card);
            albumsPreviewRuntime.prioritize(card.querySelector('[data-albums-preview-host]'));
        });
    }
    const cards = grid.querySelectorAll('[data-photo-id]');
    const needsHydration = new Set();
    const scheduleHydration = () =>
    {
        if (!needsHydration.size || albumsGridHydrationFrame !== null) return;
        albumsGridHydrationFrame = requestAnimationFrame(() =>
        {
            albumsGridHydrationFrame = null;
            if (!grid.isConnected || state.activeModule !== 'Albums') return;
            observeAlbumsHydration(grid, () =>
            {
                for (const card of [...needsHydration].slice(0, albumsGridHydrationBatch))
                {
                    needsHydration.delete(card);
                    if (card.albumsGridNear && !hydrateAlbumsGridCard(grid, card))
                    {
                        needsHydration.add(card);
                        return;
                    }
                }
                scheduleHydration();
            });
        });
    };
    if (typeof IntersectionObserver === 'function')
    {
        const observer = new IntersectionObserver(entries =>
        {
            if (albumsGridCardObserver !== observer || !grid.isConnected || state.activeModule !== 'Albums') return;
            for (const entry of entries)
            {
                const card = entry.target;
                card.albumsGridNear = entry.isIntersecting;
                if (entry.isIntersecting)
                {
                    if (card.albumsHydrated) touchAlbumsGridCard(grid, card);
                    else needsHydration.add(card);
                }
                else needsHydration.delete(card);
            }
            scheduleHydration();
        }, { rootMargin: '350px 0px' });
        albumsGridCardObserver = observer;
        cards.forEach(card => observer.observe(card));
    }
    else cards.forEach(card => hydrateAlbumsGridCard(grid, card));

    albumsGridResizeObserver = new ResizeObserver(entries =>
    {
        const width = entries[0]?.contentRect?.width;
        if (!Number.isFinite(width) || width <= 0) return;
        if (Math.abs(width - Number(state.albumsGridWidth || 0)) < 1.5) return;
        if (albumsGridResizeFrame !== null) cancelAnimationFrame(albumsGridResizeFrame);
        albumsGridResizeFrame = requestAnimationFrame(() =>
        {
            albumsGridResizeFrame = null;
            state.albumsGridWidth = width;
            updateAlbumsGridLayout();
        });
    });

    albumsGridResizeObserver.observe(content);
}

function observeAlbumsHydration(grid, run)
{
    return albumsAction('gridHydrate', () =>
    {
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
        if (trace) appPerf.albumsContext(trace, 'hydrate', grid.albumsPhotos?.length);
        return albumsPhase('mount', run);
    });
}

function touchAlbumsGridCard(grid, card)
{
    if (!card.albumsHydrated) return;
    const mounted = grid.albumsHydratedCards ??= new Set();
    mounted.delete(card);
    mounted.add(card);
}

function dehydrateAlbumsGridCard(card)
{
    if (!card.albumsHydrated) return;
    card.albumsHydrated = false;
    card.closest('[data-albums-justified-grid]')?.albumsHydratedCards?.delete(card);
    const preview = card.querySelector('[data-albums-preview-host]');
    if (preview) albumsPreviewRuntime.forget(preview);
    card.replaceChildren(Object.assign(document.createElement('div'), { className: 'albums-thumb' }));
}

function hydrateAlbumsGridCard(grid, card)
{
    if (card.albumsHydrated) return true;
    const photo = grid.albumsPhotosById?.get(card.dataset.photoId);
    if (!photo) return true;
    const mounted = grid.albumsHydratedCards ??= new Set();
    if (mounted.size >= albumsGridMountedLimit)
    {
        const victim = [...mounted].find(item => !item.albumsGridNear && !item.contains(document.activeElement));
        if (!victim) return false;
        dehydrateAlbumsGridCard(victim);
    }
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    const render = () => renderAlbumsPhotoCard(photo, new Set(state.selectedPhotoIds));
    const markup = trace ? appPerf.phase(trace, 'imageMarkup', render) : render();
    const mount = () =>
    {
        const template = document.createElement('template');
        template.innerHTML = markup;
        card.replaceChildren(...template.content.firstElementChild.childNodes);
    };
    if (trace)
    {
        appPerf.phase(trace, 'dom', mount);
        appPerf.count(trace, 'recordsRendered', 1, true);
    }
    else mount();
    card.albumsHydrated = true;
    touchAlbumsGridCard(grid, card);
    mountAlbumsPreviews(card, grid.albumsPhotosById);
    albumsPhase('binding', () =>
    {
        bindAlbumsCardControls(card);
        card.querySelector('[data-mobile-open-details]')?.addEventListener('click', () => openMobileSurface('details'));
    });
    return true;
}

function syncAlbumsGridSelection(grid, changedPhotoId)
{
    const selected = new Set(state.selectedPhotoIds);
    grid.classList.toggle('is-selecting', selected.size > 0);
    for (const card of grid.querySelectorAll('[data-photo-id]'))
    {
        const id = card.dataset.photoId;
        const detail = id === state.selectedPhotoId;
        const checked = selected.has(id);
        const changed = card.classList.contains('selected-detail') !== detail || card.classList.contains('is-checked') !== checked;
        if (changed) syncAlbumsCardSelection(card, checked, detail);
        if (id === changedPhotoId)
        {
            const photo = grid.albumsPhotosById?.get(id);
            if (photo) card.setAttribute('aria-label', photoDisplayTitle(photo));
        }
        if (card.albumsHydrated && id === changedPhotoId)
        {
            dehydrateAlbumsGridCard(card);
            hydrateAlbumsGridCard(grid, card);
        }
    }
}

function renderAlbumsPreserveViewport({
    focusPhotoId = '',
    focusTarget = '', reuseGrid = false, refreshPhotoId = '', interaction = ''
} = {})
{
    const toolbarModeChanged = interaction === 'selection' && albumsToolbarModeChanged();
    if (interaction && !toolbarModeChanged && refreshAlbumsRetainedPresentation(interaction, refreshPhotoId, focusPhotoId, focusTarget)) return;
    if (toolbarModeChanged) reuseGrid = true;

    const scrollSelector =
        innerWidth <= BREAKPOINTS.tablet
            ? '.albums-main'
            : '.albums-content';

    const content =
        main.querySelector(scrollSelector);

    const detail =
        main.querySelector(
            '.albums-detail'
        );

    const detailScrollTop =
        detail?.scrollTop || 0;

    const scrollTop =
        content?.scrollTop || 0;

    const scrollLeft =
        content?.scrollLeft || 0;

    renderAlbums({ reuseGrid, refreshPhotoId });
    const nextContent = main.querySelector(scrollSelector);

    requestAnimationFrame(() =>
    {
        if (!nextContent?.isConnected || main.querySelector(scrollSelector) !== nextContent) return;
        albumsAction('viewportRestore', () => albumsPhase('viewport', restoreViewport));
    });

    function restoreViewport()
    {
        if (nextContent)
        {
            const maximumTop =
                Math.max(
                    0,
                    nextContent.scrollHeight
              - nextContent.clientHeight
                );

            const nextDetail =
                main.querySelector(
                    '.albums-detail'
                );

            if (nextDetail)
            {
                const maximumDetailTop =
                    Math.max(
                        0,
                        nextDetail.scrollHeight
              - nextDetail.clientHeight
                    );

                nextDetail.scrollTop =
                    Math.min(
                        detailScrollTop,
                        maximumDetailTop
                    );
            }

            const maximumLeft =
                Math.max(
                    0,
                    nextContent.scrollWidth
              - nextContent.clientWidth
                );

            nextContent.scrollTop =
                Math.min(
                    scrollTop,
                    maximumTop
                );

            nextContent.scrollLeft =
                Math.min(
                    scrollLeft,
                    maximumLeft
                );
        }

        if (!focusPhotoId)
        {
            return;
        }

        const escapedPhotoId = CSS.escape(focusPhotoId);
        const card = main.querySelector(`[data-albums-justified-grid] [data-photo-id="${escapedPhotoId}"]`);
        if (card && !card.albumsHydrated)
        {
            const grid = card.closest('[data-albums-justified-grid]');
            observeAlbumsHydration(grid, () => hydrateAlbumsGridCard(grid, card));
        }

        const focusSelectors = {
            card:
            `[data-photo-id="${escapedPhotoId}"]`,

            selection:
            `[data-photo-check="${escapedPhotoId}"]`,

            favorite:
            `.albums-main [data-photo-fav="${escapedPhotoId}"]`,

            favoriteDetail:
            `.albums-detail [data-photo-fav="${escapedPhotoId}"]`
        };

        const selector =
            focusSelectors[focusTarget]
          || focusSelectors.card;

        main
            .querySelector(selector)
            ?.focus({
                preventScroll: true
            });
    }
}


function renderAlbumsBreadcrumbs()
{
    // All photos is the root view; a one-item breadcrumb adds no navigation.
    if (state.albumsView === 'all') return '';
    const segments = [{ view: 'all', label: albumsText('nav.allPhotos') }];
    if (state.albumsView === 'albums' || state.albumsView === 'album')
        segments.push({ view: 'albums', label: albumsText('nav.albums') });
    if (state.albumsView === 'album')
    {
        const album = getProjectAlbums().find(item => item.id === state.activeAlbumId);
        segments.push({ view: 'album', label: albumDisplayField(album, 'name') || albumsText('views.album.title') });
    }
    else if (state.albumsView === 'favorites') segments.push({ view: 'favorites', label: albumsText('nav.favourites') });
    else if (state.albumsView === 'unassigned') segments.push({ view: 'unassigned', label: albumsText('nav.unassigned') });

    return `<nav class="albums-breadcrumbs" aria-label="${escapeHtml(albumsText('nav.path'))}">
        <span class="albums-breadcrumb-leading-icon" aria-hidden="true">${icon.image}</span>
        <ol>
          ${segments.map((segment, index) =>
          {
              const label = escapeHtml(segment.label);
              const current = index === segments.length - 1;
              return `<li class="albums-breadcrumb-item ${current ? 'is-current' : ''}">
                  ${index ? `<span class="albums-breadcrumb-separator" aria-hidden="true">${icon.chevron}</span>` : ''}
                  ${current
                    ? `<span class="albums-breadcrumb-current" aria-current="page" title="${label}">${label}</span>`
                    : `<button type="button" data-albums-breadcrumb="${segment.view}" title="${label}">${label}</button>`}
                </li>`;
          }).join('')}
        </ol>
      </nav>`;
}

// Folder-pocket album art (#644): the folder back and tab, the cover photo through the shared
// derived preview, then the front flap over its lower part. An empty album shows a plain folder.
function renderAlbumFolderArt(photo, className = '')
{
    return `<span class="albums-folder-pocket ${photo ? 'has-cover' : 'is-empty'} ${className}" aria-hidden="true">
        <svg class="albums-folder-back" viewBox="0 0 104 92" preserveAspectRatio="none" focusable="false"><path d="M0 7a7 7 0 0 1 7-7h24.5a7 7 0 0 1 5 2.1l5.8 6a7 7 0 0 0 5 2.1H97a7 7 0 0 1 7 7V85a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7Z"/></svg>
        ${photo ? renderAlbumsPreviewHost(photo, { className: 'albums-folder-cover', layout: 'list', label: '' }) : ''}
        <span class="albums-folder-front"></span>
      </span>`;
}

function renderAlbumsFolderTile(album, secondary)
{
    const covers = [secondary, getAlbumPreviewPhoto(album.id)].filter(Boolean).map(photo =>
        `<span class="media-folder-cover">${renderAlbumsPreviewHost(photo, { layout: 'list', label: '' })}</span>`
    ).join('');
    const count = getAlbumPhotoCount(album.id);
    const displayName = albumDisplayField(album, 'name');
    const name = escapeHtml(displayName);
    return `<button class="albums-folder-tile" type="button"
        data-albums-browser-open="${escapeHtml(album.id)}"
        title="${name}"
        aria-label="${escapeHtml(albumsText('browser.openAlbum', { name: displayName }))}">
        <span class="albums-folder-art" aria-hidden="true"><span class="media-folder-stack">${covers}</span></span>
        <span class="albums-folder-caption">
          <strong title="${name}" data-user-content>${name}</strong>
          <small>${escapeHtml(albumsText('browser.photoCount', { count }))}</small>
        </span>
      </button>`;
}

function renderAlbumsBrowser()
{
    const albums = getProjectAlbums();
    const query = String(state.albumsBrowserSearch || '').trim().toLocaleLowerCase();
    const searchText = album => albumSearchNames(album).join(' ').toLocaleLowerCase();
    // One pass over indexed memberships, with the chosen cover always in front.
    const secondary = new Map();
    const media = projectMediaAlbumReadIndex();
    if (media) for (const photo of media.photosById.values())
    {
        for (const id of photo.albumIds || [])
        {
            if (!secondary.has(id) && media.previewByAlbumId.get(id) !== photo) secondary.set(id, photo);
        }
    }
    const matchingCount = albums.filter(album => searchText(album).includes(query)).length;
    return `<div class="albums-toolbar albums-browser-toolbar module-toolbar" aria-label="${escapeHtml(albumsText('browser.search'))}">
        ${renderModuleSearchToggle({ inputId: 'albumsBrowserSearch', label: albumsText('browser.search'), hasQuery: Boolean(query) })}
        <label class="app-search-field" aria-label="${escapeHtml(albumsText('browser.search'))}">
          ${icon.search}
          <input id="albumsBrowserSearch" type="search"
            value="${escapeHtml(state.albumsBrowserSearch || '')}"
            placeholder="${escapeHtml(albumsText('browser.search'))}">
        </label>
        ${renderModuleSearchClose()}
        <div class="module-toolbar-actions">
          <button class="button primary module-toolbar-primary" type="button" id="albumsBrowserNew" title="${escapeHtml(albumsText('browser.newAlbum'))}">
            ${icon.plus}<span class="module-toolbar-label">${escapeHtml(albumsText('browser.newAlbum'))}</span>
          </button>
        </div>
      </div>
      ${renderAlbumsBreadcrumbs()}
      <div class="albums-content albums-folders-content">
        ${albums.length
            ? `<div class="albums-folder-grid" role="list">
                ${albums.map(album =>
                    `<div role="listitem" data-albums-browser-name="${escapeHtml(searchText(album))}"
                      ${searchText(album).includes(query) ? '' : 'hidden'}>
                      ${renderAlbumsFolderTile(album, secondary.get(album.id))}
                      <button type="button" class="albums-folder-more" data-albums-browser-menu="${escapeHtml(album.id)}"
                        aria-label="${escapeHtml(albumsText('nav.albumActions', { name: albumDisplayField(album, 'name') }))}" aria-haspopup="menu">${icon.more}</button>
                    </div>`
                ).join('')}
              </div>
              <p class="albums-browser-no-matches" role="status"
                data-albums-browser-no-matches ${matchingCount ? 'hidden' : ''}>
                ${escapeHtml(albumsText('browser.noMatches'))}
              </p>`
            : `<div class="albums-empty">
                <div class="albums-empty-card">
                  ${icon.folderyellow}
                  <h2>${escapeHtml(albumsText('browser.emptyTitle'))}</h2>
                  <p>${escapeHtml(albumsText('browser.emptyBody'))}</p>
                  <button class="button primary" type="button" id="albumsBrowserEmptyNew">
                    ${icon.plus}<span>${escapeHtml(albumsText('browser.newAlbum'))}</span>
                  </button>
                </div>
              </div>`}
      </div>`;
}

function albumsAction(kind, run)
{
    return typeof appPerf === 'undefined' || !appPerf.enabled('Albums') ? run() : appPerf.run('Albums', kind, run);
}

function albumsPhase(stage, run)
{
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    return trace ? appPerf.phase(trace, stage, run) : run();
}

function renderAlbums(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Albums')) return renderAlbumsWithDiagnosticsBody(...args);
    return appPerf.run('Albums', 'render', () => renderAlbumsWithDiagnosticsBody(...args));
}

function renderAlbumsWithDiagnosticsBody({ reuseGrid = false, refreshPhotoId = '' } = {})
{
    appNavigationObserve();
    albumsPreviewRuntime.lifecycle();
    disconnectAlbumsGridResizeObserver();

    if (state.albumsView === 'album'
        && !getProjectAlbums().some(album => album.id === state.activeAlbumId))
    {
        state.albumsView = 'albums';
        state.activeAlbumId = null;
    }

    const scrollKey =
        `${state.albumsView}:${state.activeAlbumId || ''}`;
    const previousMain =
        main.querySelector('.albums-main');
    const previousDetailScrollTop = main.querySelector('.albums-detail')?.scrollTop || 0;
    const mobileScrollTop =
        innerWidth <= BREAKPOINTS.tablet
        && previousMain?.dataset.albumsScrollKey === scrollKey
            ? previousMain.scrollTop
            : 0;

    const photos = state.albumsView === 'albums' ? [] : filteredAlbumPhotos();
    if (state.albumsView !== 'albums')
    {
        ensureSelectedAlbumPhoto(photos);
        ensureSelectedAlbumPhotoOnListPage(photos);
    }
    const existingGrid = reuseGrid && state.albumsViewMode === 'grid' ? main.querySelector('[data-albums-justified-grid]') : null;
    const previous = existingGrid?.albumsPhotos;
    const sameOrder = previous?.length === photos.length && photos.every((photo, index) => photo === previous[index]);
    const sameMembers = previous?.length === photos.length && state.albumsGridWidth > 0
        && photos.every(photo => existingGrid.albumsPhotosById?.get(photo.id) === photo);
    const retainedGrid = sameOrder || sameMembers ? existingGrid : null;

    const selectedPhoto = state.albumsView === 'albums'
        ? null
        : getPhoto(
            state.selectedPhotoId,
            {
                projectId:
              currentProjectId()
            }
        );

    const shellClasses = [
        'albums-shell',

        state.albumsView === 'albums' ? 'album-browser' : '',

        selectedPhoto
        && state.albumsDetailCollapsed
            ? 'detail-collapsed'
            : '',

        !selectedPhoto
            ? 'no-detail'
            : ''
    ]
        .filter(Boolean)
        .join(' ');

    /*
        Generate both panes before modifying the DOM.

        If a rendering function throws, the existing
        workspace stays intact instead of showing a
        new sidebar beside stale module content.
      */
    const nextSidebarMarkup = albumsPhase('markup', renderAlbumsSidebar);
    const mainMarkup = albumsPhase('markup', () => renderAlbumsMainMarkup(photos, retainedGrid));
    const detailMarkup = albumsPhase('inspector', () => !selectedPhoto ? ''
        : state.albumsDetailCollapsed ? renderAlbumsDetailCollapsed() : renderAlbumsDetailPane());

    const nextMainMarkup = `
        <div class="${shellClasses}">
          <section class="albums-main" tabindex="-1" data-albums-scroll-key="${escapeHtml(scrollKey)}">
            ${mainMarkup}
          </section>

          ${detailMarkup}
        </div>
      `;

    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    if (trace) appPerf.albumsContext(trace, retainedGrid ? 'partial' : 'full', photos.length,
        state.albumsView === 'albums' ? undefined : state.albumsViewMode === 'grid' ? photos.length : currentAlbumsPagePhotos(photos).length);
    albumsPhase('domReplace', () =>
    {
        sidebar.innerHTML = nextSidebarMarkup;
        replaceSharedSearchMarkup(main, nextMainMarkup);
    });
    main.querySelector('.albums-shell').albumsPresentation = { photos, selectedId: selectedPhoto?.id,
        projectId: currentProjectId(), view: state.albumsView, albumId: state.activeAlbumId, mode: state.albumsViewMode };
    if (retainedGrid) albumsPhase('retainedNodes', () =>
    {
        main.querySelector('[data-albums-grid-replacement]').replaceWith(retainedGrid);
        retainedGrid.albumsPhotos = photos;
        if (!sameOrder) updateAlbumsGridLayoutWithDiagnosticsBody();
        syncAlbumsGridSelection(retainedGrid, refreshPhotoId);
    });
    albumsPhase('viewport', () =>
    {
        const nextDetail = main.querySelector('.albums-detail');
        if (nextDetail) nextDetail.scrollTop = previousDetailScrollTop;
        if (innerWidth <= BREAKPOINTS.tablet && mobileScrollTop)
            main.querySelector('.albums-main').scrollTop = mobileScrollTop;
    });
    albumsPhase('binding', () =>
    {
        bindAlbumsSidebar();
        bindAlbumsControls(photos);
    });
    albumsPhase('observers', () => bindAlbumsGridResizeObserver(photos));
    albumsPreviewRuntime.prune();
    if (state.albumsView === 'albums')
        mountAlbumsPreviews(main.querySelector('.albums-main'));
    else if (!retainedGrid && state.albumsViewMode === 'list')
        mountAlbumsPreviews(main, new Map(currentAlbumsPagePhotos(photos).map(photo => [photo.id, photo])));
    else
    {
        const detail = main.querySelector('.albums-detail');
        if (detail) mountAlbumsPreviews(detail);
    }
    if (trace) appPerf.pruneAlbumImageObservations();
    albumsKeyboardReady();
}

function renderAlbumsSidebar()
{
    const projectAlbums = getProjectAlbums();
    const viewLink = (view, iconHtml, key) => `<button class="side-link ${state.albumsView === view ? 'active' : ''}" type="button" data-albums-view="${view}">
                ${iconHtml}<span>${escapeHtml(albumsText(key))}</span>
              </button>`;
    return `<nav class="albums-sidebar" aria-label="${escapeHtml(albumsText('nav.label'))}">
          <div data-albums-tour-target="navigation">
            <div class="side-section-title">${escapeHtml(albumsText('nav.navigation'))}</div>
            <div class="side-nav">
              ${viewLink('all', icon.image, 'nav.allPhotos')}
              ${viewLink('favorites', icon.star, 'nav.favourites')}
              ${viewLink('albums', icon.folder, 'nav.albums')}
              ${viewLink('unassigned', icon.folder, 'nav.unassigned')}
            </div>
          </div>

          <div data-albums-tour-target="albums">
            <div class="side-section-title with-add">
              <span>${escapeHtml(albumsText('nav.albums'))}</span>
              <button class="side-add-button" type="button" id="albumsNewAlbum"
                aria-label="${escapeHtml(albumsText('nav.createAlbum'))}" title="${escapeHtml(albumsText('nav.createAlbum'))}">${icon.plus}</button>
            </div>
            <div class="side-nav">
              ${projectAlbums.length ? projectAlbums.map(album =>
              {
                  const name = albumDisplayField(album, 'name');
                  const isActive = state.albumsView === 'album' && state.activeAlbumId === album.id;
                  return `<div class="sidebar-entity-row ${isActive ? 'active' : ''}">
                      <button class="sidebar-entity-main" type="button" data-album-open="${escapeHtml(album.id)}" title="${escapeHtml(name)}">
                        ${icon.folder}
                        <span class="sidebar-entity-name" data-user-content>${escapeHtml(name)}</span>
                      </button>
                      <button class="more-button sidebar-entity-more" type="button" data-album-menu="${escapeHtml(album.id)}"
                        aria-label="${escapeHtml(albumsText('nav.albumActions', { name }))}" aria-haspopup="menu">${icon.more}</button>
                    </div>`;
              }).join('') : `<div class="sidebar-entity-empty">${escapeHtml(albumsText('nav.noAlbums'))}</div>`}
            </div>
          </div>

          <div class="tip-card albums-sidebar-tip">
            <div class="tip-title">${icon.tip}<span>${escapeHtml(albumsText('nav.tipTitle'))}</span></div>
            <p>${escapeHtml(albumsText('nav.tipBody'))}</p>
            <button class="text-action tip-link" type="button" ${unavailableActionAttributes(albumsText('nav.learnMoreUnavailable'))}>
              <span class="tip-link-text">${escapeHtml(albumsText('nav.learnMore'))}</span>
              <span class="tip-link-icon" aria-hidden="true">${icon.openlink}</span>
            </button>
          </div>
        </nav>`;
}

function renderAlbumsMainMarkup(photos = filteredAlbumPhotos(), retainedGrid = null)
{
    if (state.albumsView === 'albums') return renderAlbumsBrowser();
    const context = albumContext();
    const activeFilterCount = albumFilterCount();
    const activeFilters = renderAlbumsActiveFilterbar();
    const listPage = state.albumsViewMode === 'list' ? getAlbumsListPage(photos) : null;
    const visiblePhotos = listPage ? listPage.photos : photos;
    const modeButton = (mode, iconHtml, key) => `<button class="toolbar-button albums-view-button ${state.albumsViewMode === mode ? 'active' : ''}" type="button"
              data-albums-mode="${mode}" aria-label="${escapeHtml(albumsText(key))}" aria-pressed="${state.albumsViewMode === mode}">${iconHtml}</button>`;
    return `<div class="albums-toolbar-slot">${state.selectedPhotoIds.length ? renderAlbumsSelectionBar(photos) : `
      <div class="albums-toolbar module-toolbar" aria-label="${escapeHtml(albumsText('toolbar.label'))}">
        ${renderModuleSearchToggle({ inputId: 'albumsSearch', label: albumsText('toolbar.search'), hasQuery: Boolean(String(state.albumsSearch || '').trim()) })}
        <label class="app-search-field" aria-label="${escapeHtml(albumsText('toolbar.search'))}">
          ${icon.search}
          <input id="albumsSearch" type="search" value="${escapeHtml(state.albumsSearch || '')}"
            placeholder="${escapeHtml(albumsText('toolbar.searchPlaceholder'))}">
        </label>
        ${renderModuleSearchClose()}
        ${renderModuleFilterButton({
              id: 'albumsFilterButton',
              count: activeFilterCount,
              ariaLabel: albumsText('toolbar.openFilters'),
              activeAriaLabel: albumsText('toolbar.filtersActive', { count: activeFilterCount })
          })}
        ${renderAppSortControl({
              id: 'albumsSort',
              field: state.albumsSort,
              direction: state.albumsSortDirection,
              ariaLabel: albumsText('toolbar.sort'),
              options: APP_SORT_OPTIONS.albums
          })}
        <div class="albums-view-switch module-view-switch" role="group" aria-label="${escapeHtml(albumsText('toolbar.viewMode'))}">
          ${modeButton('grid', icon.grid, 'toolbar.gridView')}
          ${modeButton('list', icon.list, 'toolbar.listView')}
        </div>
        <div class="module-toolbar-actions">
          <button class="button primary module-toolbar-primary" type="button" id="albumsAddPhotos" aria-label="${escapeHtml(albumsText('toolbar.addPhotos'))}" title="${escapeHtml(albumsText('toolbar.addPhotos'))}">
            ${icon.plus}<span class="module-toolbar-label">${escapeHtml(albumsText('toolbar.addPhotos'))}</span>
          </button>
        </div>
      </div>`}</div>
      <div data-albums-selection-chrome>${renderAlbumsBreadcrumbs()}</div>
      ${activeFilters}
      <div class="albums-content">
        ${photos.length
            ? state.albumsViewMode === 'list'
                ? renderAlbumsList(visiblePhotos)
                : retainedGrid ? '<div data-albums-grid-replacement></div>' : renderAlbumsGrid(photos)
            : renderAlbumsEmpty(context)}
      </div>
      ${listPage && photos.length ? renderAlbumsListFooter(listPage.pagination) : ''}`;
}

// Selecting photos swaps the search/filter/sort row for the bulk toolbar and back (#661).
function albumsToolbarModeChanged()
{
    return Boolean(main.querySelector('.albums-shell .albums-selection-bar')) !== state.selectedPhotoIds.length > 0;
}

function syncAlbumsCardSelection(card, checked, shownInInspector)
{
    card.classList.toggle('selected-detail', shownInInspector);
    card.classList.toggle('is-checked', checked);
    card.setAttribute('aria-selected', String(checked));
    const check = card.querySelector('[data-photo-check]');
    if (!check) return;
    const title = card.querySelector('.albums-card-title, .albums-list-title strong')?.textContent.trim()
        || card.getAttribute('aria-label') || '';
    check.setAttribute('aria-label', albumsSelectLabel(checked, title));
    if (check.type === 'checkbox') check.checked = checked;
    else
    {
        check.setAttribute('aria-pressed', String(checked));
        check.innerHTML = checked ? icon.check : '';
    }
}

function refreshAlbumsRetainedPresentation(interaction, photoId, focusId, focusTarget)
{
    const shell = main.querySelector('.albums-shell');
    const presentation = shell?.albumsPresentation;
    const chrome = shell?.querySelector('[data-albums-selection-chrome]');
    if (!presentation || !chrome
        || presentation.projectId !== currentProjectId() || presentation.view !== state.albumsView
        || presentation.albumId !== state.activeAlbumId || presentation.mode !== state.albumsViewMode
        || interaction === 'favorite' && (state.albumsView === 'favorites' || state.albumsFilters?.favouriteOnly)) return false;

    const photos = presentation.photos;
    const visible = state.albumsViewMode === 'list' ? currentAlbumsPagePhotos(photos) : photos;
    const selected = new Set(state.selectedPhotoIds);
    const replaceInspector = interaction === 'inspector' || presentation.selectedId !== state.selectedPhotoId;
    const currentDetail = shell.querySelector('.albums-detail');
    const selectedPhoto = replaceInspector ? visible.find(photo => photo.id === state.selectedPhotoId) : null;
    if (replaceInspector && !selectedPhoto) return false;

    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Albums');
    if (trace) appPerf.albumsContext(trace, 'partial', photos.length, visible.length);
    const inspectorMarkup = replaceInspector ? albumsPhase('inspector', () =>
        state.albumsDetailCollapsed ? renderAlbumsDetailCollapsed() : renderAlbumsDetailPane()) : '';
    albumsPhase('retainedNodes', () =>
    {
        if (interaction === 'selection')
        {
            const grid = shell.querySelector('[data-albums-justified-grid]');
            grid?.classList.toggle('is-selecting', selected.size > 0);
            for (const card of shell.querySelectorAll('[data-photo-id]'))
            {
                const id = card.dataset.photoId;
                const checked = selected.has(id);
                const current = id === state.selectedPhotoId;
                if (card.classList.contains('selected-detail') !== current || card.classList.contains('is-checked') !== checked)
                    syncAlbumsCardSelection(card, checked, current);
            }
            syncAlbumsListSelectionHeader(shell, photos);
            const copy = shell.querySelector('.albums-selection-copy');
            if (copy) copy.textContent = albumsText('selection.count', { count: selected.size });
            syncAlbumsSelectAllButton(shell, photos);
            fitModuleToolbar(shell.querySelector('.albums-selection-bar'));
        }
        if (interaction === 'favorite')
        {
            const photo = getPhoto(photoId, { projectId: presentation.projectId });
            if (photo) shell.querySelectorAll(`[data-photo-fav="${CSS.escape(photoId)}"]`).forEach(button =>
            {
                const label = albumsFavouriteLabel(photo);
                button.classList.toggle('active', Boolean(photo.favorite));
                button.setAttribute('aria-pressed', String(Boolean(photo.favorite)));
                button.setAttribute('aria-label', label);
                if (button.hasAttribute('title')) button.title = label;
            });
        }
        if (replaceInspector)
        {
            const scrollTop = currentDetail?.scrollTop || 0;
            const restoreToggle = document.activeElement?.matches('[data-albums-detail-toggle]');
            const template = document.createElement('template');
            template.innerHTML = inspectorMarkup.trim();
            const detail = template.content.firstElementChild;
            if (currentDetail) currentDetail.replaceWith(detail);
            else shell.append(detail);
            shell.classList.remove('no-detail');
            shell.classList.toggle('detail-collapsed', state.albumsDetailCollapsed);
            presentation.selectedId = state.selectedPhotoId;
            detail.scrollTop = scrollTop;
            albumsPhase('binding', () =>
            {
                bindAlbumsCardControls(detail);
                bindAlbumsDetailControls(detail);
            });
            albumsPreviewRuntime.prune();
            mountAlbumsPreviews(detail);
            if (restoreToggle) detail.querySelector('[data-albums-detail-toggle]')?.focus({ preventScroll: true });
        }
    });
    if (focusId && interaction !== 'favorite')
    {
        const escaped = CSS.escape(focusId);
        const selector = focusTarget === 'selection' ? `[data-photo-check="${escaped}"]` : `[data-photo-id="${escaped}"]`;
        shell.querySelector(selector)?.focus({ preventScroll: true });
    }
    return true;
}

// Grid Select all only adds; it hides once every photo in the grid is selected (#662).
function syncAlbumsSelectAllButton(root, photos)
{
    const button = root.querySelector('#albumsSelectAll');
    if (!button) return;
    const hide = albumsVisibleSelectionState(photos).allVisibleSelected;
    if (hide && button === document.activeElement) root.querySelector('#albumsAddSelectedToAlbum')?.focus({ preventScroll: true });
    button.hidden = hide;
}

function renderAlbumsSelectionBar(photos)
{
    const count = state.selectedPhotoIds.length;
    const allSelected = albumsVisibleSelectionState(photos).allVisibleSelected;
    const action = (id, artwork, key, role = 'secondary') =>
    {
        const label = escapeHtml(albumsText(key));
        return `<button class="button ${role === 'primary' ? 'danger' : 'secondary'} module-toolbar-${role}" type="button" id="${id}" aria-label="${label}" title="${label}">${artwork}<span class="module-toolbar-label">${label}</span></button>`;
    };
    // Folds its labels like a module toolbar, Delete last, to stay on one row.
    return `<div class="module-toolbar module-toolbar-inline bulk-toolbar albums-selection-bar" role="group" aria-label="${escapeHtml(i18nT('shared:bulk.actionsLabel'))}">
          <strong class="bulk-toolbar-summary albums-selection-copy">${escapeHtml(albumsText('selection.count', { count }))}</strong>
          <div class="bulk-toolbar-actions albums-selection-actions">
            ${state.albumsViewMode === 'list' ? '' : `<button class="button secondary" type="button" id="albumsSelectAll"${allSelected ? ' hidden' : ''}>${escapeHtml(albumsText('selection.selectAll'))}</button>`}
            ${action('albumsAddSelectedToAlbum', icon.folder, 'selection.addToAlbum')}
            ${action('albumsAddSelectedToCanvas', icon.whiteboard, 'selection.addToCanvas')}
            ${state.albumsView === 'album' ? action('albumsRemoveFromCurrent', icon.minus, 'selection.removeFromAlbum') : ''}
            ${action('albumsDeleteSelected', icon.trash, 'selection.delete', 'primary')}
            ${action('albumsCancelSelection', icon.close, 'selection.clear')}
          </div>
        </div>`;
}

function renderAlbumsPhotoCardShell(photo, selectedIds, width = 0)
{
    const selected = selectedIds.has(photo.id);
    const widthStyle = width > 0 ? ` style="--albums-card-width:${width}px"` : '';
    return `<article class="album-photo-card ${state.selectedPhotoId === photo.id ? 'selected-detail' : ''} ${selected ? 'is-checked' : ''}"${widthStyle}
        tabindex="0" data-photo-id="${escapeHtml(photo.id)}" aria-label="${escapeHtml(photoDisplayTitle(photo))}" aria-selected="${selected}"><div class="albums-thumb"></div></article>`;
}

function albumsFavouriteLabel(photo)
{
    return albumsText(photo.favorite ? 'card.removeFavourite' : 'card.markFavourite');
}

function albumsSelectLabel(selected, title)
{
    return albumsText(selected ? 'selection.deselectNamed' : 'selection.selectNamed', { name: title });
}

function renderAlbumsPhotoCard(photo, selectedIds, width = 0)
{
    const people = projectPeopleIndex(acquireProjectReadModel(photo.projectId)).rawById;
    const names = [...new Set(photo.personIds || [])].map(id => people.get(id)).filter(Boolean)
        .map(person => peopleDisplayPersonName(person))
        .filter(Boolean);
    const selected = selectedIds.has(photo.id);
    const title = photoDisplayTitle(photo);
    const widthStyle = width > 0 ? ` style="--albums-card-width:${width}px"` : '';

    return `<article class="album-photo-card ${state.selectedPhotoId === photo.id ? 'selected-detail' : ''} ${selected ? 'is-checked' : ''}"${widthStyle} tabindex="0" data-photo-id="${escapeHtml(photo.id)}" aria-selected="${selected}">
        <div class="albums-thumb">
          ${renderAlbumsPreviewHost(photo, { label: title })}
          <button class="albums-check" type="button" data-photo-check="${escapeHtml(photo.id)}" aria-pressed="${selected}"
            aria-label="${escapeHtml(albumsSelectLabel(selected, title))}">${selected ? icon.check : ''}</button>
          <button class="albums-fav-button favourite-toggle ${photo.favorite ? 'active' : ''}" type="button" data-photo-fav="${escapeHtml(photo.id)}"
            aria-pressed="${photo.favorite}" aria-label="${escapeHtml(albumsFavouriteLabel(photo))}">${icon.star}</button>
        </div>
        <div class="albums-card-body">
          <strong class="albums-card-title" title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</strong>
          <span class="albums-card-people" data-user-content>${escapeHtml(names.join(', ') || albumsText('card.noPeopleTagged'))}</span>
          <div class="albums-card-footer">
            <span>${escapeHtml(formatPhotoDate(photo))}</span>
            ${state.selectedPhotoId === photo.id ? `<button class="mobile-item-details" type="button" data-mobile-open-details>${icon.info}<span>${escapeHtml(albumsText('card.details'))}</span></button>` : ''}
            <button class="albums-card-more" type="button" data-photo-more="${escapeHtml(photo.id)}"
              aria-label="${escapeHtml(albumsText('card.actionsNamed', { name: title }))}">${icon.more}</button>
          </div>
        </div>
      </article>`;
}

function renderAlbumsGrid(photos)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Albums')) return renderAlbumsGridWithDiagnosticsBody(photos);
    const trace = appPerf.currentDetailed('Albums');
    if (!trace) return renderAlbumsGridWithDiagnosticsBody(photos);
    const result = appPerf.measure(trace, 'markup', () => renderAlbumsGridWithDiagnosticsBody(photos));
    appPerf.count(trace, 'placeholders', photos.length, true);
    return result;
}

function renderAlbumsGridWithDiagnosticsBody(photos)
{
    const selectedIds = new Set(state.selectedPhotoIds || []);
    const selectionClass = selectedIds.size ? ' is-selecting' : '';
    const measuredWidth = Number(state.albumsGridWidth);
    const hasMeasuredWidth = Number.isFinite(measuredWidth) && measuredWidth > 0;

    if (!hasMeasuredWidth)
    {
        return `<div class="albums-justified-grid is-measuring${selectionClass}" data-albums-justified-grid><div class="albums-justified-row">${photos.map(photo => renderAlbumsPhotoCardShell(photo, selectedIds)).join('')}</div></div>`;
    }

    const rows = buildJustifiedPhotoRows(photos, measuredWidth);
    return `<div class="albums-justified-grid${selectionClass}" data-albums-justified-grid>${rows.map(row => `<div class="albums-justified-row ${row.justified ? 'is-justified' : 'is-incomplete'}" style="--albums-row-preview-height:${row.height}px">${row.items.map(item => renderAlbumsPhotoCardShell(item.photo, selectedIds, item.width)).join('')}</div>`).join('')}</div>`;
}

function renderAlbumsList(photos)
{
    const selectedIds = new Set(state.selectedPhotoIds || []);
    const header = `<div class="albums-list-row header" role="row">
          <input class="albums-select-checkbox" type="checkbox" data-albums-select-visible aria-label="${escapeHtml(albumsText('selection.selectAllVisible'))}">
          <span class="albums-mobile-select-all">${escapeHtml(albumsText('selection.selectAllVisible'))}</span>
          <span class="albums-list-photo-heading" role="columnheader" aria-colspan="2">${escapeHtml(albumsText('list.photo'))}</span>
          <span role="columnheader">${escapeHtml(albumsText('list.people'))}</span>
          <span role="columnheader">${escapeHtml(albumsText('list.date'))}</span>
          <span role="columnheader">${escapeHtml(albumsText('list.place'))}</span>
          <span class="albums-list-favourite-heading" role="columnheader" aria-label="${escapeHtml(albumsText('list.favourite'))}" title="${escapeHtml(albumsText('list.favourite'))}">${icon.star}</span>
          <span role="columnheader" aria-label="${escapeHtml(albumsText('list.actions'))}"></span>
        </div>`;

    const rows = photos.map(photo =>
    {
        const selected = selectedIds.has(photo.id);
        const title = photoDisplayTitle(photo) || albumsText('photo.untitled');
        const people = getPhotoPeople(photo).map(person => peopleDisplayPersonName(person)).filter(Boolean).join(', ')
            || albumsText('list.noPeople');
        const favoriteLabel = albumsFavouriteLabel(photo);
        return `<div class="albums-list-row ${state.selectedPhotoId === photo.id ? 'selected-detail' : ''} ${selected ? 'is-checked' : ''}"
              role="row" tabindex="0" data-photo-id="${escapeHtml(photo.id)}" aria-selected="${selected ? 'true' : 'false'}">
              <input class="albums-select-checkbox" type="checkbox" data-photo-check="${escapeHtml(photo.id)}"
                aria-label="${escapeHtml(albumsSelectLabel(selected, title))}" ${selected ? 'checked' : ''}>
              <span class="albums-list-thumb" role="cell">${renderAlbumsPreviewHost(photo, { layout: 'list', label: title })}</span>
              <span class="albums-list-title" role="cell">
                <strong title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</strong>
                <span>${escapeHtml(formatMediaBytes(photo.sizeBytes))}</span>
              </span>
              <span class="albums-list-people" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(albumsText('list.people'))}</span><span data-user-content>${escapeHtml(people)}</span></span>
              <span class="albums-list-date" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(albumsText('list.date'))}</span><span>${escapeHtml(formatPhotoDate(photo))}</span></span>
              <span class="albums-list-place" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(albumsText('list.place'))}</span><span data-user-content>${escapeHtml(
                    photoDisplayPlace(photo) || albumsText('list.unknownPlace'))}</span></span>
              <button class="albums-list-favourite favourite-toggle ${photo.favorite ? 'active' : ''}" type="button" data-photo-fav="${escapeHtml(photo.id)}"
                aria-pressed="${photo.favorite ? 'true' : 'false'}" aria-label="${escapeHtml(favoriteLabel)}" title="${escapeHtml(favoriteLabel)}">${icon.star}</button>
              <button class="albums-row-more" type="button" data-photo-more="${escapeHtml(photo.id)}"
                aria-label="${escapeHtml(albumsText('card.actionsNamed', { name: title }))}" aria-haspopup="menu">${icon.more}</button>
            </div>`;
    }).join('');

    return `<div class="albums-list" role="table" aria-label="${escapeHtml(albumsText('list.label'))}">${header}${rows}</div>`;
}

function renderAlbumsEmpty(context)
{
    const filtered = albumsHaveActiveQuery();
    return `<div class="albums-empty">
          <div class="albums-empty-card">
            ${icon.image}
            <h2>${escapeHtml(context.empty)}</h2>
            <p${!filtered && context.description ? ' data-user-content' : ''}>${escapeHtml(filtered ? albumsText('empty.filtered') : context.description || albumsText('empty.unfiltered'))}</p>
            ${filtered
                ? `<button class="button secondary" type="button" id="albumsEmptyClear">${escapeHtml(albumsText('empty.clear'))}</button>`
                : `<button class="button primary" type="button" id="albumsEmptyAction">${escapeHtml(albumsText('toolbar.addPhotos'))}</button>`}
          </div>
        </div>`;
}

