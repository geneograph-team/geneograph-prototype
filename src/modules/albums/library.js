function albumContext()
{
    if (
        state.albumsView === 'album'
    )
    {
        const album =
            getProjectAlbums()
                .find(
                    item =>
                        item.id
                  === state.activeAlbumId
                );

        return {
            title:
            album?.name
            || 'Album',

            subtitle:
            album?.description
            || 'Album photos',

            empty:
            'This album has no photos yet.'
        };
    }

    const contexts = {
        favorites: {
            title:
            'Favourites',

            subtitle:
            'Photos marked as favourites.',

            empty:
            'No favorite photos yet.'
        },

        unassigned: {
            title:
            'Not in an album',

            subtitle:
            'Photos waiting to be organized.',

            empty:
            'Every active photo belongs to an album.'
        }
    };

    return (
        contexts[state.albumsView]
        || {
            title:
            'All photos',

            subtitle:
            'Your photos and visual memories.',

            empty:
            'No photos match this view.'
        }
    );
}

function photoSearchText(photo)
{
    return [
        photo.title,
        photo.filename,
        photo.caption,
        photo.placeText,
        getPlaceDisplay(photo.placeId),
        ...getPhotoPeople(photo).map(person => formatPersonFullName(person) || ''),
        ...(photo.albumIds || []).map(getAlbumName)
    ].join(' ').toLowerCase();
}

function albumPhotoSearchIndex(projectId)
{
    const context = acquireProjectReadModel(projectId);
    return context.read('albums:photo-search', ['media', 'albums', 'people', 'places'], id =>
    {
        const people = projectPeopleIndex(context).rawById;
        const albums = new Map(getProjectAlbums(id).map(album => [album.id, album.name]));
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
            const result = { text: [photo.title, photo.filename, photo.caption, photo.placeText, getPlaceDisplay(photo.placeId),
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

function filteredAlbumPhotosWithDiagnosticsBody()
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

    const filters =
        state.albumsFilters
        || defaultAlbumFilters;
    if (filters.sourceId)
    {
        const linkedPhotoIds = new Set(
            archiveSourceConnectionRecords(
                archiveSourceById(filters.sourceId),
                'photo'
            ).map(photo => photo.id)
        );

        photos = photos.filter(photo =>
            linkedPhotoIds.has(photo.id)
        );
    }
    if (
        filters.personId === 'none'
    )
    {
        photos =
            photos.filter(
                photo =>
                    !(
                        photo.personIds || []
                    ).length
            );
    }
    else if (
        filters.personId
    )
    {
        photos =
            photos.filter(
                photo =>
                    (
                        photo.personIds || []
                    ).includes(
                        filters.personId
                    )
            );
    }

    if (
        filters.placeId === 'none'
    )
    {
        photos =
            photos.filter(
                photo =>
                    !photo.placeId
              && !photo.placeText
            );
    }
    else if (
        filters.placeId
    )
    {
        photos =
            photos.filter(
                photo =>
                    photo.placeId
                === filters.placeId
            );
    }

    if (
        filters.favouriteOnly
    )
    {
        photos =
            photos.filter(
                photo =>
                    photo.favorite
            );
    }

    if (
        filters.dateRange
          === 'dated'
    )
    {
        photos =
            photos.filter(
                photo =>
                    photoDateModel(photo).state === 'known'
            );
    }

    if (
        filters.dateRange
          === 'unknown'
    )
    {
        photos =
            photos.filter(
                photo =>
                    photoDateModel(photo).state !== 'known'
            );
    }
    return appSortRecords(photos, {
        field:
          state.albumsSort,

        direction:
          state.albumsSortDirection,

        extractors: {
            photoName: {
                type: 'text',
                get: photo =>
                    photo.title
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
              photo.title
            || photo.filename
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
        : 10;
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

    if (
        nextPhotoId
          !== state.selectedPhotoId
    )
    {
        resetAlbumsPhotoEditState();
    }

    state.selectedPhotoId =
        nextPhotoId;
}

function renderAlbumsPagination(
    pagination
)
{
    if (
        pagination.totalPages <= 1
    )
    {
        return '';
    }

    /*
      * Reuse the existing pure page-token helper.
      * Do not rename or modify the People implementation.
      */
    const tokens =
        peoplePaginationTokens(
            pagination.currentPage,
            pagination.totalPages
        );

    return `
        <nav
          class="pagination"
          aria-label="Photo pages">

          <button
            class="
              page-button
              icon-rotate-left
            "
            type="button"
            data-albums-page="${
                pagination.currentPage - 1
            }"
            aria-label="Previous page"
            ${
                pagination.currentPage === 1
                    ? 'disabled'
                    : ''
            }>
            ${icon.chevron}
          </button>

          ${tokens.map(
                (token, index) =>
                {
                    if (
                        token === 'ellipsis'
                    )
                    {
                        return `
                  <span
                    class="pagination-ellipsis"
                    aria-hidden="true"
                    data-pagination-gap="${
                        index
                    }">
                    …
                  </span>
                `;
                    }

                    const active =
                        token
                  === pagination.currentPage;

                    return `
                <button
                  class="
                    page-button
                    ${active ? 'active' : ''}
                  "
                  type="button"
                  data-albums-page="${token}"
                  aria-label="Go to page ${token}"
                  ${
                        active
                            ? 'aria-current="page"'
                            : ''
                    }>
                  ${token}
                </button>
              `;
                }
            ).join('')}

          <button
            class="page-button"
            type="button"
            data-albums-page="${
                pagination.currentPage + 1
            }"
            aria-label="Next page"
            ${
                pagination.currentPage
                === pagination.totalPages
                    ? 'disabled'
                    : ''
            }>
            ${icon.chevron}
          </button>
        </nav>
      `;
}

function renderAlbumsListFooter(
    pagination
)
{
    const rangeLabel =
        pagination.totalCount
            ? `${
                pagination.firstVisible
            }–${
                pagination.lastVisible
            }`
            : '0';

    const noun =
        pagination.totalCount === 1
            ? 'photo'
            : 'photos';

    return `
        <div
          class="
            table-footer
            people-table-footer
            albums-list-footer
          ">

          <span
            class="people-table-footer-summary"
            aria-live="polite">
            Showing ${rangeLabel}
            of ${pagination.totalCount}
            ${noun}
          </span>

          ${renderAlbumsPagination(
                pagination
            )}

          <label
            class="people-rows-per-page"
            for="albumsRowsPerPage">

            <span
              class="people-rows-per-page-label">
              Rows per page
            </span>

            <span
              class="
                common-select-shell
                people-rows-select-shell
              ">

              <select
                class="
                  common-select
                  people-rows-select
                "
                id="albumsRowsPerPage"
                aria-label="Rows per page">

                ${ALBUMS_ROWS_PER_PAGE_OPTIONS
                    .map(option => `
                    <option
                      value="${option}"
                      ${
                            pagination.rowsPerPage
                          === option
                                ? 'selected'
                                : ''
                        }>
                      ${option}
                    </option>
                  `)
                    .join('')}
              </select>

              <span
                class="
                  common-select-chevron
                  people-rows-select-chevron
                "
                aria-hidden="true">
                ${icon.chevron}
              </span>
            </span>
          </label>
        </div>
      `;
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

        if (
            nextPhotoId
          !== state.selectedPhotoId
        )
        {
            resetAlbumsPhotoEditState();
        }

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
    albumsPhase('localization', () => localizeUI(card));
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
            if (photo) card.setAttribute('aria-label', photo.title || photo.filename || '');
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
    if (interaction && refreshAlbumsRetainedPresentation(interaction, refreshPhotoId, focusPhotoId, focusTarget)) return;

    const scrollSelector =
        innerWidth <= 900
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
    const segments = [{ view: 'all', label: t('All photos') }];
    if (state.albumsView === 'albums' || state.albumsView === 'album')
    {
        segments.push({ view: 'albums', label: t('Albums') });
    }
    if (state.albumsView === 'album')
    {
        const album = getProjectAlbums().find(item => item.id === state.activeAlbumId);
        segments.push({ view: 'album', label: album?.name || t('Album') });
    }
    else if (state.albumsView === 'favorites')
    {
        segments.push({ view: 'favorites', label: t('Favourites') });
    }
    else if (state.albumsView === 'unassigned')
    {
        segments.push({ view: 'unassigned', label: t('Not in an album') });
    }

    return `<nav class="albums-breadcrumbs" aria-label="${escapeHtml(t('Album path'))}">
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

function renderAlbumsFolderTile(album)
{
    const count = getAlbumPhotoCount(album.id);
    const name = escapeHtml(album.name);
    return `<button class="albums-folder-tile" type="button"
        data-albums-browser-open="${escapeHtml(album.id)}"
        title="${name}"
        aria-label="${escapeHtml(t('Open album') + ': ' + album.name)}">
        <span class="albums-folder-art" aria-hidden="true">${icon.folderyellow}</span>
        <span class="albums-folder-caption">
          <strong title="${name}">${name}</strong>
          <small>${escapeHtml(t('Photos'))}: ${count}</small>
        </span>
      </button>`;
}

function renderAlbumsBrowser()
{
    const albums = getProjectAlbums();
    const query = String(state.albumsBrowserSearch || '').trim().toLocaleLowerCase();
    const matchingCount = albums.filter(album =>
        album.name.toLocaleLowerCase().includes(query)
    ).length;
    return `<header class="albums-header">
        <div class="albums-title">
          <h1 class="app-page-title">${escapeHtml(t('Albums'))}</h1>
          <p>${escapeHtml(t('Browse your albums.'))}</p>
        </div>
        <div class="albums-header-actions">
          <button class="button primary" type="button" id="albumsBrowserNew">
            ${icon.plus}<span>${escapeHtml(t('New album'))}</span>
          </button>
        </div>
      </header>
      <div class="albums-toolbar albums-browser-toolbar" aria-label="${escapeHtml(t('Search albums'))}">
        <div class="albums-toolbar-left">
          <label class="app-search-field" aria-label="${escapeHtml(t('Search albums'))}">
            ${icon.search}
            <input id="albumsBrowserSearch" type="search"
              value="${escapeHtml(state.albumsBrowserSearch || '')}"
              placeholder="${escapeHtml(t('Search albums'))}">
          </label>
        </div>
      </div>
      ${renderAlbumsBreadcrumbs()}
      <div class="albums-content albums-folders-content">
        ${albums.length
            ? `<div class="albums-folder-grid" role="list">
                ${albums.map(album =>
                    `<div role="listitem" data-albums-browser-name="${escapeHtml(album.name)}"
                      ${album.name.toLocaleLowerCase().includes(query) ? '' : 'hidden'}>
                      ${renderAlbumsFolderTile(album)}
                    </div>`
                ).join('')}
              </div>
              <p class="albums-browser-no-matches" role="status"
                data-albums-browser-no-matches ${matchingCount ? 'hidden' : ''}>
                ${escapeHtml(t('No albums match your search.'))}
              </p>`
            : `<div class="albums-empty">
                <div class="albums-empty-card">
                  ${icon.folderyellow}
                  <h2>${escapeHtml(t('No albums yet'))}</h2>
                  <p>${escapeHtml(t('Create your first album to start organizing photos.'))}</p>
                  <button class="button primary" type="button" id="albumsBrowserEmptyNew">
                    ${icon.plus}<span>${escapeHtml(t('New album'))}</span>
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
        innerWidth <= 900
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

    if (!selectedPhoto)
    {
        resetAlbumsPhotoEditState();
        state.albumsNameEditingId = '';
    }

    const shellClasses = [
        'albums-shell',

        state.albumsView === 'albums' ? 'album-browser' : '',

        selectedPhoto
        && state.albumsDetailCollapsed
            ? 'detail-collapsed'
            : '',

        !selectedPhoto
            ? 'no-detail'
            : '',

        state.albumsDetailEditing
            ? 'photo-editing'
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
        if (innerWidth <= 900 && mobileScrollTop)
            main.querySelector('.albums-main').scrollTop = mobileScrollTop;
    });
    albumsPhase('binding', () =>
    {
        bindAlbumsSidebar();
        bindAlbumsControls(photos);
    });
    albumsPhase('observers', () => bindAlbumsGridResizeObserver(photos));
    albumsPreviewRuntime.prune();
    if (!retainedGrid && state.albumsViewMode === 'list')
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
    const projectAlbums =
        getProjectAlbums();

    return `
        <nav
          class="albums-sidebar"
          aria-label="Albums navigation">

          <div data-albums-tour-target="navigation">
            <div class="side-section-title">
              Navigation
            </div>

            <div class="side-nav">
              <button
                class="side-link ${
                    state.albumsView === 'all'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-albums-view="all">

                ${icon.image}
                <span>All photos</span>
              </button>

              <button
                class="side-link ${
                    state.albumsView === 'favorites'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-albums-view="favorites">

                ${icon.star}
                <span>Favourites</span>
              </button>

              <button
                class="side-link ${state.albumsView === 'albums' ? 'active' : ''}"
                type="button"
                data-albums-view="albums">
                ${icon.folder}
                <span>${escapeHtml(t('Albums'))}</span>
              </button>

              <button
                class="side-link ${
                    state.albumsView === 'unassigned'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-albums-view="unassigned">

                ${icon.folder}
                <span>Not in an album</span>
              </button>
            </div>
          </div>

          <div data-albums-tour-target="albums">
            <div
              class="
                side-section-title
                with-add
              ">

              <span>${escapeHtml(t('Albums'))}</span>

              <button
                class="side-add-button"
                type="button"
                id="albumsNewAlbum"
                aria-label="Create album"
                title="Create album">

                ${icon.plus}
              </button>
            </div>

            <div class="side-nav">
              ${projectAlbums.length ? projectAlbums
                    .map(album =>
                    {
                        const isActive =
                            state.albumsView
                      === 'album'
                    && state.activeAlbumId
                      === album.id;

                        return `
                    <div
                      class="
                        sidebar-entity-row
                        ${
                            isActive
                                ? 'active'
                                : ''
                        }
                      ">

                      <button
                        class="
                          sidebar-entity-main
                        "
                        type="button"
                        data-album-open="${escapeHtml(
                            album.id
                        )}"
                        title="${escapeHtml(
                            album.name
                        )}">

                        ${icon.folder}

                        <span
                          class="
                            sidebar-entity-name
                          ">
                          ${escapeHtml(
                                album.name
                            )}
                        </span>
                      </button>

                      <button
                        class="
                          more-button
                          sidebar-entity-more
                        "
                        type="button"
                        data-album-menu="${escapeHtml(
                            album.id
                        )}"
                        aria-label="Actions for ${escapeHtml(
                            album.name
                        )}"
                        aria-haspopup="menu">

                        ${icon.more}
                      </button>
                    </div>
                  `;
                    })
                    .join('') : `<div class="sidebar-entity-empty">${escapeHtml(t('No albums yet'))}</div>`}
            </div>
          </div>

          <div class="tip-card albums-sidebar-tip">
            <div class="tip-title">
              ${icon.tip}
              <span>Tip of the day</span>
            </div>

            <p>
              Add people, dates, and places
              as you identify them. Even
              partial details make photos
              easier to find later.
            </p>

            <button
              class="text-action tip-link"
              type="button"
              data-toast="More photo organization guidance will be added later.">

              <span class="tip-link-text">
                Learn more
              </span>

              <span
                class="tip-link-icon"
                aria-hidden="true">

                ${icon.openlink}
              </span>
            </button>
          </div>
        </nav>
      `;
}

function renderAlbumsMainMarkup(photos = filteredAlbumPhotos(), retainedGrid = null)
{
    if (state.albumsView === 'albums') return renderAlbumsBrowser();
    const context = albumContext();
    const activeFilterCount = albumFilterCount();
    const activeFilters = renderAlbumsActiveFilterbar();
    const listPage =
        state.albumsViewMode === 'list'
            ? getAlbumsListPage(photos)
            : null;
    const visiblePhotos =
        listPage
            ? listPage.photos
            : photos;
    return `<header class="albums-header">
        <div class="albums-title"><h1 class="app-page-title">${escapeHtml(context.title)}</h1><p>${escapeHtml(context.subtitle)}</p></div>
        <div class="albums-header-actions">
          <button
            class="button primary"
            type="button"
            id="albumsAddPhotos"
            aria-label="Add photos"
            title="Add photos">

            ${icon.plus}
            <span>Add photos</span>
          </button>
        </div>
      </header>
      <div
        class="albums-toolbar"
        aria-label="Photo controls">

        <div class="albums-toolbar-left">
          <label
            class="app-search-field"
            aria-label="Search photos">
            ${icon.search}

            <input
              id="albumsSearch"
              type="search"
              value="${escapeHtml(state.albumsSearch || '')}"
              placeholder="Search photos...">
          </label>
          <button class="button primary albums-mobile-add-photos" type="button" id="albumsMobileAddPhotos" aria-label="${escapeHtml(t('Add photos'))}" title="${escapeHtml(t('Add photos'))}">
            ${icon.plus}<span class="albums-add-label-full">${escapeHtml(t('Add photos'))}</span><span class="albums-add-label-short">${escapeHtml(t('Add'))}</span>
          </button>
        </div>

        <div class="albums-toolbar-right">
          <button
            class="albums-filter-button ${
                activeFilterCount ? 'active' : ''
            }"
            type="button"
            id="albumsFilterButton"
            aria-label="${
                activeFilterCount
                    ? `Filters, ${activeFilterCount} active`
                    : 'Open photo filters'
            }"
            aria-expanded="false">
            <span
              class="albums-filter-icon"
              aria-hidden="true">
              ${
                    activeFilterCount
                        ? icon.filterclear
                        : icon.filter
                }
            </span>

            <span>Filters</span>

            ${
                activeFilterCount
                    ? `<span class="albums-filter-count">
                    ${activeFilterCount}
                  </span>`
                    : ''
            }
          </button>
          ${renderAppSortControl({
                id: 'albumsSort',
                field: state.albumsSort,
                direction: state.albumsSortDirection,
                ariaLabel: 'Sort photos',
                options: APP_SORT_OPTIONS.albums
            })}
          <div
            class="albums-view-switch"
            role="group"
            aria-label="View mode">

            <button
              class="toolbar-button albums-view-button ${
                    state.albumsViewMode === 'grid'
                        ? 'active'
                        : ''
                }"
              type="button"
              data-albums-mode="grid"
              aria-label="Grid view"
              aria-pressed="${
                    state.albumsViewMode === 'grid'
                }">
              ${icon.grid}
            </button>

            <button
              class="toolbar-button albums-view-button ${
                    state.albumsViewMode === 'list'
                        ? 'active'
                        : ''
                }"
              type="button"
              data-albums-mode="list"
              aria-label="List view"
              aria-pressed="${
                    state.albumsViewMode === 'list'
                }">
              ${icon.list}
            </button>
          </div>
        </div>
      </div>
      <div data-albums-selection-chrome>${renderAlbumsSelectionChrome()}</div>
      ${activeFilters}
      <div class="albums-content">
        ${
            photos.length
                ? state.albumsViewMode === 'list'
                    ? renderAlbumsList(
                        visiblePhotos
                    )
                    : retainedGrid ? '<div data-albums-grid-replacement></div>' : renderAlbumsGrid(photos)
                : renderAlbumsEmpty(
                    context
                )
        }
      </div>
        ${
            listPage
          && photos.length
                ? renderAlbumsListFooter(
                    listPage.pagination
                )
                : ''
        }
      `;
}

function renderAlbumsSelectionChrome()
{
    return state.selectedPhotoIds.length ? renderAlbumsSelectionBar() : renderAlbumsBreadcrumbs();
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
    check.setAttribute('aria-label', (t(checked ? 'Deselect' : 'Select') + ' ' + title).trim());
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
    if (!presentation || !chrome || state.albumsDetailEditing || state.albumsNameEditingId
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
            const copy = chrome.querySelector('.albums-selection-copy');
            if (copy && selected.size)
            {
                copy.textContent = `${selected.size} selected`;
                localizeUI(copy);
            }
            else if (Boolean(copy) !== Boolean(selected.size))
            {
                const restoreFocus = chrome.contains(document.activeElement);
                chrome.innerHTML = renderAlbumsSelectionChrome();
                bindAlbumsSelectionChrome(chrome);
                localizeUI(chrome);
                if (restoreFocus) shell.querySelector('#albumsSearch')?.focus({ preventScroll: true });
            }
        }
        if (interaction === 'favorite')
        {
            const photo = getPhoto(photoId, { projectId: presentation.projectId });
            if (photo) shell.querySelectorAll(`[data-photo-fav="${CSS.escape(photoId)}"]`).forEach(button =>
            {
                const label = t(photo.favorite ? 'Remove from favourites'
                    : button.classList.contains('albums-list-favourite') ? 'Mark as favourite' : 'Mark as favorite');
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
            albumsPhase('localization', () => localizeUI(detail));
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

function renderAlbumsSelectionBar()
{
    const count =
        state.selectedPhotoIds.length;

    const selectAllAction =
        state.albumsViewMode
          === 'list'
            ? ''
            : `
              <button
                class="button secondary"
                type="button"
                id="albumsSelectAll">
                ${escapeHtml(t('Select all'))}
              </button>
            `;

    return `
        <div class="albums-selection-bar">
          <span class="albums-selection-copy">
            ${count} selected
          </span>

          <div class="albums-selection-actions">
            ${selectAllAction}

            <button
              class="button secondary"
              type="button"
              id="albumsAddSelectedToAlbum">
              Add to album
            </button>

            ${
                state.albumsView === 'album'
                    ? `
                  <button
                    class="button secondary"
                    type="button"
                    id="albumsRemoveFromCurrent">
                    Remove from album
                  </button>
                `
                    : ''
            }

            <button
              class="button danger"
              type="button"
              id="albumsDeleteSelected">
              Delete
            </button>

            <button
              class="button secondary"
              type="button"
              id="albumsCancelSelection">
              ${escapeHtml(t('Clear'))}
            </button>
          </div>
        </div>
      `;
}

function renderAlbumsPhotoCardShell(photo, selectedIds, width = 0)
{
    const selected = selectedIds.has(photo.id);
    const widthStyle = width > 0 ? ` style="--albums-card-width:${width}px"` : '';
    return `<article class="album-photo-card ${state.selectedPhotoId === photo.id ? 'selected-detail' : ''} ${selected ? 'is-checked' : ''}"${widthStyle}
        tabindex="0" data-photo-id="${escapeHtml(photo.id)}" aria-label="${escapeHtml(photo.title || photo.filename)}" aria-selected="${selected}"><div class="albums-thumb"></div></article>`;
}

function renderAlbumsPhotoCard(photo, selectedIds, width = 0)
{
    const people = projectPeopleIndex(acquireProjectReadModel(photo.projectId)).rawById;
    const names = [...new Set(photo.personIds || [])].map(id => people.get(id)).filter(Boolean)
        .map(person => formatPersonFullName(person))
        .filter(Boolean);
    const selected = selectedIds.has(photo.id);
    const widthStyle = width > 0
        ? ` style="--albums-card-width:${width}px"`
        : '';

    return `<article class="album-photo-card ${state.selectedPhotoId === photo.id ? 'selected-detail' : ''} ${selected ? 'is-checked' : ''}"${widthStyle} tabindex="0" data-photo-id="${escapeHtml(photo.id)}" aria-selected="${selected}">
        <div class="albums-thumb">
          ${renderAlbumsPreviewHost(photo)}

          <button
            class="albums-check"
            type="button"
            data-photo-check="${escapeHtml(
                photo.id
            )}"
            aria-pressed="${selected}"
            aria-label="${
                selected
                    ? 'Deselect'
                    : 'Select'
            } ${escapeHtml(
                photo.title
            )}">

            ${
                selected
                    ? icon.check
                    : ''
            }
          </button>

          <button
            class="
              albums-fav-button
              ${
                    photo.favorite
                        ? 'active'
                        : ''
                }
            "
            type="button"
            data-photo-fav="${escapeHtml(
                photo.id
            )}"
            aria-pressed="${photo.favorite}"
            aria-label="${
                photo.favorite
                    ? 'Remove from favourites'
                    : 'Mark as favorite'
            }">

            ${icon.star}
          </button>
        </div>
        <div class="albums-card-body">
          <strong
            class="albums-card-title"
            title="${escapeHtml(
                photo.title || photo.filename
            )}">
            ${escapeHtml(
                photo.title || photo.filename
            )}
          </strong>

          <span class="albums-card-people">
            ${escapeHtml(
                names.join(', ')
              || 'No people tagged'
            )}
          </span>

          <div class="albums-card-footer">
            <span>
              ${escapeHtml(
                    formatPhotoDate(photo)
                )}
            </span>

            ${state.selectedPhotoId === photo.id ? `<button class="mobile-item-details" type="button" data-mobile-open-details>${icon.info}<span>${escapeHtml(t('Details'))}</span></button>` : ''}

            <button
              class="albums-card-more"
              type="button"
              data-photo-more="${escapeHtml(
                    photo.id
                )}"
              aria-label="Photo actions">
              ${icon.more}
            </button>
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
    const selectedIds =
        new Set(
            state.selectedPhotoIds || []
        );

    const header = `
        <div
          class="
            albums-list-row
            header
          "
          role="row">

          <input
            class="
              albums-select-checkbox
            "
            type="checkbox"
            data-albums-select-visible
            aria-label="
              Select all visible photos
            ">

          <span class="albums-mobile-select-all">${escapeHtml(t('Select all visible photos'))}</span>

          <span class="albums-list-photo-heading" role="columnheader" aria-colspan="2">Photo</span>
          <span role="columnheader">People</span>
          <span role="columnheader">Date</span>
          <span role="columnheader">Place</span>

          <span
            class="
              albums-list-favourite-heading
            "
            role="columnheader"
            aria-label="Favorite"
            title="Favorite">
            ${icon.star}
          </span>

          <span
            role="columnheader"
            aria-label="Actions">
          </span>
        </div>
      `;

    const rows =
        photos.map(photo =>
        {
            const selected =
                selectedIds.has(
                    photo.id
                );

            const title =
                photo.title
            || photo.filename
            || 'Untitled photo';

            const people =
                getPhotoPeople(photo)
                    .map(person =>
                        formatPersonFullName(person)
                    )
                    .filter(Boolean)
                    .join(', ')
            || 'No people';

            const favoriteLabel =
                photo.favorite
                    ? 'Remove from favourites'
                    : 'Mark as favourite';

            const favoriteControl = `
            <button
              class="
                albums-list-favourite
                ${
                    photo.favorite
                        ? 'active'
                        : ''
                }
              "
              type="button"
              data-photo-fav="${
                    escapeHtml(photo.id)
                }"
              aria-pressed="${
                    photo.favorite
                        ? 'true'
                        : 'false'
                }"
              aria-label="${
                    escapeHtml(
                        favoriteLabel
                    )
                }"
              title="${
                    escapeHtml(
                        favoriteLabel
                    )
                }">
              ${icon.star}
            </button>
          `;

            return `
            <div
              class="
                albums-list-row
                ${
                    state.selectedPhotoId
                    === photo.id
                        ? 'selected-detail'
                        : ''
                }
                ${
                    selected
                        ? 'is-checked'
                        : ''
                }
              "
              role="row"
              tabindex="0"
              data-photo-id="${
                    escapeHtml(photo.id)
                }"
              aria-selected="${
                    selected
                        ? 'true'
                        : 'false'
                }">

              <input
                class="
                  albums-select-checkbox
                "
                type="checkbox"
                data-photo-check="${
                    escapeHtml(photo.id)
                }"
                aria-label="${
                    escapeHtml(
                        `${
                            selected
                                ? 'Deselect'
                                : 'Select'
                        } ${title}`
                    )
                }"
                ${
                    selected
                        ? 'checked'
                        : ''
                }>

              <span
                class="
                  albums-list-thumb
                " role="cell">
                ${renderAlbumsPreviewHost(photo, { layout: 'list', label: title })}
              </span>

              <span
                class="
                  albums-list-title
                " role="cell">
                <strong title="${escapeHtml(title)}">
                  ${escapeHtml(title)}
                </strong>

                <span>
                  ${escapeHtml(
                        formatMediaBytes(
                            photo.sizeBytes
                        )
                    )}
                </span>
              </span>

              <span class="albums-list-people" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(t('People'))}</span><span>${escapeHtml(people)}</span></span>

              <span class="albums-list-date" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(t('Date'))}</span><span>${escapeHtml(
                    formatPhotoDate(photo)
                )}</span></span>

              <span class="albums-list-place" role="cell"><span class="albums-mobile-cell-label">${escapeHtml(t('Place'))}</span><span>${escapeHtml(
                    getPlaceDisplay(
                        photo.placeId
                    )
                  || photo.placeText
                  || 'Unknown'
                )}</span></span>

              ${favoriteControl}

              <button
                class="albums-row-more"
                type="button"
                data-photo-more="${
                    escapeHtml(photo.id)
                }"
                aria-label="${
                    escapeHtml(
                        `Actions for ${title}`
                    )
                }"
                aria-haspopup="menu">
                ${icon.more}
              </button>
            </div>
          `;
        }).join('');

    return `
        <div
          class="albums-list"
          role="table"
          aria-label="Photos">
          ${header}
          ${rows}
        </div>
      `;
}

function renderAlbumsEmpty(
    context
)
{
    const filtered =
        albumsHaveActiveQuery();

    const copy =
        filtered
            ? 'Try a different search or clear the active filters.'
            : 'Add a photo to begin organizing this collection.';

    const action =
        filtered
            ? `
            <button
              class="button secondary"
              type="button"
              id="albumsEmptyClear">
              Clear search and filters
            </button>
          `
            : `
            <button
              class="button primary"
              type="button"
              id="albumsEmptyAction">
              Add photos
            </button>
          `;

    return `
        <div class="albums-empty">
          <div class="albums-empty-card">
            ${icon.image}

            <h2>
              ${escapeHtml(
                    context.empty
                )}
            </h2>

            <p>
              ${escapeHtml(copy)}
            </p>

            ${action}
          </div>
        </div>
      `;
}

