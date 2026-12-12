
function renderGeneographHome(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Geneograph')) return renderGeneographHomeWithDiagnosticsBody(...args);
    return appPerf.run('Geneograph', 'render', () => renderGeneographHomeWithDiagnosticsBody(...args));
}

function renderGeneographHomeWithDiagnosticsBody()
{
    if (typeof exitGeneographFullscreen === 'function') exitGeneographFullscreen();
    cancelGeneographZoomFrame();
    cancelGeneographPencilStroke();
    const filtered =
        filteredGeneographBoards();

    const libraryContext =
        geneographLibraryContext();

    const sectionTitle =
        libraryContext.title;

    const sectionIcon =
        libraryContext.icon;

    const sectionDescription =
        libraryContext.description;

    const showRail = state.geneoLibraryView === 'all' && !state.geneoBoardSearch.trim();

    sidebar.innerHTML = `
        <nav
          class="
            geneo-sidebar
          "

          aria-label="${escapeHtml(geneoText('library.navigationLabel'))}">

          <div data-geneo-tour-target="library-navigation">
            <div
              class="
                side-section-title
              ">

              ${escapeHtml(geneoText('library.navigation'))}
            </div>

            <div class="side-nav">
              ${renderGeneoAllBoardsNavigationButton()}

              ${renderGeneoLibraryViewButton(
                    'favorites',
                    geneoText('library.views.favorites'),
                    icon.star
                )}
              ${renderGeneoLibraryViewButton(
                    'unassigned',
                    geneoText('library.views.unassigned'),
                    icon.folder
                )}

              ${renderGeneoLibraryViewButton(
                    'archived',
                    geneoText('library.views.archived'),
                    icon.archive
                )}
            </div>
          </div>

          <div data-geneo-tour-target="library-collections">
            <div
              class="
                side-section-title
                with-add
              ">

              <span>
                ${escapeHtml(geneoText('library.collections'))}
              </span>

              <button
                class="
                  side-add-button
                "
                type="button"
                data-geneo-add-collection
                aria-label="${escapeHtml(geneoText('library.createCollection'))}"
                title="${escapeHtml(geneoText('library.createCollection'))}">

                ${icon.plus}
              </button>
            </div>

            <div class="side-nav">
              ${renderGeneographCollectionSidebarRows()}
            </div>
          </div>

          <div
            class="
              geneo-sidebar-tip
            ">

            <div class="tip-card">
              <div class="tip-title">
                ${icon.tip}
                ${escapeHtml(geneoText('library.tipTitle'))}
              </div>

              <p>
                ${escapeHtml(geneoText('library.tipBody'))}
              </p>

              <button
                class="
                  text-action
                  tip-link
                "
                type="button"
                ${unavailableActionAttributes(geneoText('library.learningCenterLater'))}>

                <span
                  class="
                    tip-link-text
                  ">

                  ${escapeHtml(geneoText('library.learnMore'))}
                </span>

                <span
                  class="
                    tip-link-icon
                  "
                  aria-hidden="true">

                  ${icon.openlink}
                </span>
              </button>
            </div>
          </div>
        </nav>
      `;

    replaceSharedSearchMarkup(main, `
        <section
          class="
            geneo-home-page
          "
>

          <div class="geneo-board-toolbar module-toolbar">
            ${renderModuleSearchToggle({ inputId: 'geneoBoardSearch', label: geneoText('library.searchBoards'), hasQuery: Boolean(state.geneoBoardSearch?.trim()) })}
            <label
              class="app-search-field"
              aria-label="${escapeHtml(geneoText('library.searchBoards'))}">
              ${icon.search}
              <input
                id="geneoBoardSearch"
                type="search"
                placeholder="${escapeHtml(geneoText('library.searchBoardsPlaceholder'))}"
                value="${escapeHtml(state.geneoBoardSearch)}">
            </label>
            ${renderModuleSearchClose()}
            ${renderAppSortControl({
                  id: 'geneoBoardSort',
                  field: state.geneoBoardSort,
                  direction: state.geneoBoardSortDirection,
                  ariaLabel: geneoText('library.sortBoards'),
                  options: APP_SORT_OPTIONS.geneograph
              })}
            <div class="module-view-switch" role="group" aria-label="${escapeHtml(geneoText('library.viewMode'))}">
              <button
                class="toolbar-button ${state.geneoBoardViewMode === 'grid' ? 'active' : ''}"
                type="button"
                data-geneo-board-view="grid"
                aria-pressed="${state.geneoBoardViewMode === 'grid'}"
                aria-label="${escapeHtml(geneoText('library.gridView'))}"
                title="${escapeHtml(geneoText('library.gridView'))}">
                ${icon.grid}
              </button>
              <button
                class="toolbar-button ${state.geneoBoardViewMode === 'list' ? 'active' : ''}"
                type="button"
                data-geneo-board-view="list"
                aria-pressed="${state.geneoBoardViewMode === 'list'}"
                aria-label="${escapeHtml(geneoText('library.listView'))}"
                title="${escapeHtml(geneoText('library.listView'))}">
                ${icon.list}
              </button>
            </div>
            <div class="module-toolbar-actions">
              <button
                class="button secondary module-toolbar-secondary"
                type="button"
                data-geneo-import
                aria-label="${escapeHtml(geneoText('library.importBoard'))}"
                title="${escapeHtml(geneoText('library.importBoard'))}">
                ${icon.import}
                <span class="module-toolbar-label">${escapeHtml(geneoText('library.importBoard'))}</span>
              </button>
              <input type="file" accept=".ggboard" data-geneo-import-file hidden>
              <button
                class="button primary module-toolbar-primary"
                type="button"
                data-geneo-create
                aria-label="${escapeHtml(geneoText('library.newBoard'))}"
                title="${escapeHtml(geneoText('library.newBoard'))}">
                ${icon.plus}
                <span class="module-toolbar-label">${escapeHtml(geneoText('library.newBoard'))}</span>
              </button>
            </div>
          </div>

          ${filtered.length <= GENEO_LIBRARY_ART_MAX_CARDS ? GENEO_LIBRARY_ART_SVG : ''}

          <div class="geneo-library-layout ${showRail ? 'has-rail' : ''}">
          <div
            class="
              geneo-board-section
            ">

            <h2
              class="
                section-heading
              ">

              ${sectionIcon}

              ${escapeHtml(
                    sectionTitle
                )}

              (${filtered.length})
            </h2>

            ${
                sectionDescription
                    ? `
                  <p
                    class="
                      geneo-board-section-description
                    ">

                    ${escapeHtml(
                        sectionDescription
                    )}
                  </p>
                `
                    : ''
            }

            ${renderGeneographBoardCollection(
                filtered
            )}
          </div>
          ${showRail ? renderGeneographLibraryRail() : ''}
          </div>
        </section>
      `);

    bindGeneographHome();
}

function renderGeneoLibraryViewButton(
    view,
    label,
    iconHtml
)
{
    const active =
        state.geneoLibraryView
          === view;

    return `
        <button
          class="
            side-link
            ${active ? 'active' : ''}
          "
          type="button"
          data-geneo-library-view="${escapeHtml(
                view
            )}">

          ${iconHtml}

          <span>
            ${escapeHtml(
                label
            )}
          </span>
        </button>
      `;
}

function renderGeneoAllBoardsNavigationButton({ editor = false } = {})
{
    const active = !editor && state.geneoLibraryView === 'all';
    return `
        <button
          class="side-link ${active ? 'active' : ''}"
          type="button"
          ${editor ? 'data-geneo-all-boards' : 'data-geneo-library-view="all"'}>
          ${icon.whiteboard}
          <span>${escapeHtml(geneoText('library.allBoards'))}</span>
        </button>
      `;
}

function renderGeneographCollectionSidebarRows()
{
    const collections =
        getProjectBoardCollections();

    if (!collections.length)
    {
        return `
          <div
            class="
              geneo-collection-sidebar-empty
            ">

            ${escapeHtml(geneoText('library.noCollectionsYet'))}
          </div>
        `;
    }

    return collections
        .map(collection =>
        {
            const active =
                state.geneoLibraryView
              === 'collection'
            && state
                .geneoActiveCollectionId
              === collection.id;

            return `
            <div
              class="
                sidebar-entity-row
                ${active ? 'active' : ''}
              ">

              <button
                class="
                  sidebar-entity-main
                "
                type="button"
                data-geneo-collection="${escapeHtml(
                    collection.id
                )}"
                title="${escapeHtml(
                    geneoBoardCollectionDisplayName(collection)
                )}">

                ${icon.folder}

                <span
                  class="
                    sidebar-entity-name
                  ">

                  ${escapeHtml(
                        geneoBoardCollectionDisplayName(collection)
                    )}
                </span>
              </button>

              <button
                class="
                  more-button
                  sidebar-entity-more
                "
                type="button"
                data-geneo-collection-menu="${escapeHtml(
                    collection.id
                )}"
                aria-label="${escapeHtml(
                    geneoText('library.collectionActions', { name: geneoBoardCollectionDisplayName(collection) })
                )}"
                aria-haspopup="menu">

                ${icon.more}
              </button>
            </div>
          `;
        })
        .join('');
}

function filteredGeneographBoards()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Geneograph')) return filteredGeneographBoardsWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Geneograph');
    if (!trace) return filteredGeneographBoardsWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'query', () => filteredGeneographBoardsWithDiagnosticsBody());
    appPerf.count(trace, 'recordsMatched', result.length, true);
    return result;
}

function filteredGeneographBoardsWithDiagnosticsBody()
{
    const projectId =
        currentProjectId();

    const query =
        state.geneoBoardSearch
            .trim()
            .toLowerCase();

    let list;

    if (
        state.geneoLibraryView
          === 'archived'
    )
    {
        list =
            getProjectBoards(
                projectId,
                {
                    includeArchived:
                true
                }
            ).filter(board =>
                board.archived
            );
    }
    else if (
        state.geneoLibraryView
          === 'collection'
    )
    {
        const collection =
            activeGeneographCollection();

        list =
            collection
                ? getBoardsForCollection(
                    collection.id,
                    {
                        projectId
                    }
                )
                : [];
    }
    else
    {
        list =
            getProjectBoards(
                projectId
            );

        if (
            state.geneoLibraryView
            === 'favorites'
        )
        {
            list =
                list.filter(board =>
                    board.favorite
                );
        }

        if (
            state.geneoLibraryView
            === 'unassigned'
        )
        {
            list =
                list.filter(board =>
                    !(
                        board.collectionIds
                || []
                    ).length
                );
        }
    }

    if (query)
    {
        list =
            list.filter(board =>
                geneographBoardSearchText(
                    board
                ).includes(
                    query
                )
            );
    }
    return appSortRecords(list, {
        field:
          state.geneoBoardSort,

        direction:
          state.geneoBoardSortDirection,

        extractors: {
            name: {
                type: 'text',
                get: board =>
                    board.title
            },

            updated: {
                type: 'number',
                get:
              geneographBoardModifiedTime
            },

            created: {
                type: 'number',
                get: board =>
                    appSortTimestamp(
                        board.createdAt
                    )
            }
        },

        getFallback:
          board => board.title
    });
}

// Original decorative artwork in the spirit of the website cover: wide arcs, an
// old map and faded portraits, here tied together by canvas lines and a sticky
// note. A well-filled library leaves no room for it.
const GENEO_LIBRARY_ART_MAX_CARDS = 6;
const GENEO_LIBRARY_ART_SVG = `
    <svg class="geneo-library-art" viewBox="0 0 900 560" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">
      <defs><clipPath id="geneoLibraryArtMap"><circle cx="800" cy="670" r="290"/></clipPath></defs>
      <g class="geneo-library-art-arcs">
        <path class="is-green" d="M120 560C180 330 400 190 620 210C760 222 850 290 900 360V560Z"/>
        <path class="is-edge" d="M60 560C130 290 380 140 630 160C760 170 850 230 900 300"/>
        <circle class="is-copper" cx="610" cy="690" r="270"/>
        <circle class="is-map" cx="800" cy="670" r="290"/>
      </g>
      <g class="geneo-library-art-map" clip-path="url(#geneoLibraryArtMap)">
        <path d="M500 520L590 478L650 502L724 440L800 462L900 410M590 478L612 560M650 502L668 560M650 502L640 420M724 440L748 520L820 560M748 520L668 560M800 462L842 516L900 500M842 516L820 560M724 440L706 380"/>
        <path class="is-river" d="M560 560C600 520 650 548 690 512S752 480 786 500S850 470 900 452"/>
      </g>
      <g class="geneo-library-art-lines">
        <path d="M252 372C290 372 290 330 330 330"/>
        <path d="M434 340C486 340 470 466 520 466"/>
        <path class="is-dashed" d="M520 466C562 466 584 494 630 490"/>
      </g>
      <g class="geneo-library-art-portraits">
        <g transform="translate(146 318) rotate(-7 52 68)"><rect class="is-paper" width="104" height="136" rx="9"/><rect class="is-print" x="9" y="9" width="86" height="118" rx="5"/><path class="is-person" d="M52 30C67 30 73 42 72 56C71 74 62 86 52 86S33 74 32 56C31 42 37 30 52 30Z"/><path class="is-person" d="M20 127C22 101 36 92 52 92S82 101 84 127Z"/></g>
        <g transform="translate(330 258) rotate(6 52 68)"><rect class="is-paper" width="104" height="136" rx="9"/><rect class="is-print" x="9" y="9" width="86" height="118" rx="5"/><path class="is-person" d="M52 26C70 22 80 36 75 52C73 72 64 86 52 86S32 74 31 56C29 38 38 27 52 26Z"/><path class="is-person" d="M20 127C22 101 36 92 52 92S82 101 84 127Z"/></g>
      </g>
      <g class="geneo-library-art-note" transform="translate(632 440) rotate(4 46 46)">
        <path d="M0 0H92V66L66 92H0Z"/><path class="is-fold" d="M92 66H66V92"/><path class="is-text" d="M14 22H76M14 38H68M14 54H50"/>
      </g>
      <g class="geneo-library-art-dots"><circle cx="252" cy="372" r="5"/><circle cx="434" cy="340" r="5"/><circle cx="520" cy="466" r="5"/></g>
    </svg>`;

function renderGeneographLibraryRail()
{
    const text = (key, values) => escapeHtml(geneoText(`library.rail.${key}`, values));
    const board = resolveLastOpenedCanvas();
    const title = board ? geneoBoardDisplayTitle(board) : '';
    return `
        <aside class="geneo-library-rail" aria-label="${text('label')}">
          <section class="right-card geneo-continue" aria-labelledby="geneoContinueHeading">
            <h2 id="geneoContinueHeading">${text('continueTitle')}</h2>
            ${board ? `
              <div class="geneo-continue-preview" aria-hidden="true">${renderGeneographBoardPreview(board, 'wide')}</div>
              <div class="geneo-library-rail-body">
                <strong class="geneo-continue-title" title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</strong>
                <button class="button secondary full" type="button" data-geneo-open-board="${escapeHtml(board.id)}" aria-label="${text('continueActionFor', { title })}">
                  <span>${text('continueAction')}</span>${icon.chevron}
                </button>
              </div>` : `
              <div class="geneo-library-rail-body geneo-continue-empty">
                <span aria-hidden="true">${icon.whiteboard}</span>
                <p>${text('continueEmpty')}</p>
              </div>`}
          </section>
          <section class="right-card geneo-discover" aria-labelledby="geneoDiscoverHeading">
            <h2 id="geneoDiscoverHeading">${text('discoverTitle')}</h2>
            <div class="geneo-library-rail-body">
              <p>${text('discoverBody')}</p>
              <div class="geneo-discover-links">
                ${validProjectById(GENEO_TOUR_PROJECT_ID) ? `<button type="button" data-geneo-library-tour>${icon.compass}<span>${text('discoverTour')}</span>${icon.chevron}</button>` : ''}
                <a href="${geneographLandingUrl('help/')}" target="_blank" rel="noopener noreferrer">${icon.file}<span>${escapeHtml(i18nT('common:helpPopover.helpCenterTitle'))}</span>${icon.openlink}</a>
              </div>
            </div>
          </section>
        </aside>
      `;
}

function renderGeneographNewBoardTile()
{
    return `
        <div class="library-create-tile" data-geneo-create-tile>
          <button class="library-create-primary" type="button" data-geneo-create>
            <span class="library-create-icon" aria-hidden="true">${icon.plus}</span>
            <span class="library-create-copy"><strong>${escapeHtml(geneoText('library.newBoard'))}</strong><span>${escapeHtml(geneoText('library.newBoardHint'))}</span></span>
          </button>
          <div class="library-create-secondary">
            <button class="library-import-action" type="button" data-geneo-import>${icon.import}${escapeHtml(geneoText('library.importBoardEllipsis'))}</button>
          </div>
          <div class="library-drop-feedback" aria-hidden="true">${icon.import}<strong>${escapeHtml(geneoText('library.dropToImport'))}</strong></div>
        </div>
      `;
}

function renderGeneographBoardEmptyState()
{
    const searching = Boolean(state.geneoBoardSearch.trim());
    const view = searching ? 'search' : state.geneoLibraryView;

    return `
        <div class="geneo-board-empty">
          <div class="geneo-board-empty-card">
            ${searching ? icon.search : geneographLibraryContext().icon}
            <h2>${escapeHtml(geneoText(`library.empty.${view}`))}</h2>
            <p>${escapeHtml(geneoText(`library.empty.${view}Hint`))}</p>
            ${searching ? `<button class="button secondary" type="button" data-geneo-clear-search>${escapeHtml(geneoText('library.empty.clearSearch'))}</button>` : ''}
          </div>
        </div>
      `;
}

function renderGeneographBoardCollection(
    list
)
{
    const viewClass =
        state.geneoBoardViewMode
          === 'list'
            ? 'geneo-board-list'
            : 'geneo-board-grid';

    const showNewBoardTile =
        !state.geneoBoardSearch
            .trim()
        && [
            'all',
            'collection',
            'unassigned'
        ].includes(
            state.geneoLibraryView
        );

    if (
        !list.length
        && !showNewBoardTile
    )
    {
        return renderGeneographBoardEmptyState();
    }

    return `
        <div
          class="${viewClass}">

          ${list
                .map(
                    renderGeneographBoardCard
                )
                .join('')}

          ${
                showNewBoardTile
                    ? renderGeneographNewBoardTile()
                    : ''
            }
        </div>
      `;
}

function renderGeneographBoardCollectionChips(
    board,
    limit = 2
)
{
    const collections =
        getCollectionsForBoard(
            board.id,
            {
                projectId:
              board.projectId
            }
        );

    if (!collections.length)
    {
        return `
          <div
            class="
              geneo-board-collections
            ">

            <span
              class="
                geneo-board-collection-chip
                no-collection
              "
              title="${escapeHtml(geneoText('library.noCollectionAssigned'))}">

              ${escapeHtml(geneoText('library.noCollection'))}
            </span>
          </div>
        `;
    }

    const visible =
        collections.slice(
            0,
            limit
        );

    const hiddenCount =
        collections.length
        - visible.length;

    return `
        <div
          class="
            geneo-board-collections
          ">

          ${visible
                .map(collection => `
              <span
                class="
                  geneo-board-collection-chip
                "
                title="${escapeHtml(
                    geneoBoardCollectionDisplayName(collection)
                )}">
                ${escapeHtml(
                    geneoBoardCollectionDisplayName(collection)
                )}
              </span>
            `)
                .join('')}

          ${
                hiddenCount > 0
                    ? `
                <span
                  class="
                    geneo-board-collection-chip
                    count
                  "
                  title="${escapeHtml(geneoText('library.moreCollections', { count: hiddenCount }))}">

                  +${hiddenCount}
                </span>
              `
                    : ''
            }
        </div>
      `;
}

function renderGeneographBoardCard(
    board
)
{
    const title =
        geneoBoardDisplayTitle(board);

    const favouriteLabel =
        geneoText(board.favorite ? 'library.removeFromFavourites' : 'library.addToFavourites', { title });

    return `
        <article
          class="
            geneo-board-card
          "
          data-geneo-board-id="${escapeHtml(
                board.id
            )}">

          <div
            class="
              geneo-thumb
            ">
            ${renderGeneographBoardPreview(board, state.geneoBoardViewMode === 'list' ? 'square' : 'wide')}
            <div class="geneo-board-cover-shade"></div>
            <h3 class="geneo-board-cover-title">${escapeHtml(title)}</h3>
          </div>

          <button class="geneo-board-open-area" type="button" data-geneo-open-board="${escapeHtml(board.id)}" aria-label="${escapeHtml(geneoText('library.openBoard', { title }))}" title="${escapeHtml(title)}"></button>

          <button class="geneo-star ${board.favorite ? 'active' : ''}" type="button" data-geneo-fav="${escapeHtml(board.id)}" aria-label="${escapeHtml(favouriteLabel)}" aria-pressed="${board.favorite ? 'true' : 'false'}">${icon.star}</button>

          <button class="geneo-more" type="button" data-geneo-board-menu="${escapeHtml(board.id)}" aria-label="${escapeHtml(geneoText('library.moreActionsFor', { title }))}" aria-haspopup="menu" aria-expanded="false">${icon.more}</button>

          <div
            class="
              geneo-board-body
            ">
          <h3 title="${escapeHtml(title)}">
            ${escapeHtml(
                title
            )}
          </h3>

          ${renderGeneographBoardCollectionChips(
                board
            )}
            <div class="geneo-board-modified geneo-board-modified-list">${escapeHtml(formatProjectModified(board))}</div>
          </div>

          <div
            class="
              geneo-board-footer
            ">

            <div class="geneo-board-modified geneo-board-modified-grid" title="${escapeHtml(formatProjectModified(board))}">${escapeHtml(formatProjectModified(board))}</div>

            <button
              class="
                small-open
              "
              type="button"
              data-geneo-open-board="${escapeHtml(
                    board.id
                )}">

              ${escapeHtml(geneoText('library.open'))}
            </button>

          </div>
        </article>
      `;
}

function geneographCanvasCountLabel(count)
{
    return geneoText('library.canvasCount', { count });
}

function renderGeneographCollectionChoiceRows(
    projectId,
    selectedCollectionIds,
    query = ''
)
{
    const normalizedQuery =
        String(
            query || ''
        )
            .trim()
            .toLowerCase();

    const collections =
        getProjectBoardCollections(
            projectId
        )
            .filter(collection =>
            {
                if (!normalizedQuery)
                {
                    return true;
                }

                return geneoBoardCollectionSearchText(collection)
                    .includes(
                        normalizedQuery
                    );
            });

    if (!collections.length)
    {
        if (normalizedQuery)
        {
            return `
            <div
              class="
                album-picker-empty
              ">

              <div
                class="
                  album-picker-empty-card
                ">

                <strong>
                  ${escapeHtml(geneoText('collections.noMatch'))}
                </strong>

                <p>
                  ${escapeHtml(geneoText('collections.noMatchHint'))}
                </p>

                <button
                  class="
                    button
                    secondary
                  "
                  type="button"
                  data-geneo-collection-clear-search>

                  ${escapeHtml(geneoText('collections.clearSearch'))}
                </button>
              </div>
            </div>
          `;
        }

        return `
          <div
            class="
              album-picker-empty
            ">

            <div
              class="
                album-picker-empty-card
              ">

              <strong>
                ${escapeHtml(geneoText('library.noCollectionsYet'))}
              </strong>

              <p>
                ${escapeHtml(geneoText('collections.emptyHint'))}
              </p>

              <button
                class="
                  button
                  primary
                "
                type="button"
                data-geneo-inline-collection-toggle>

                ${escapeHtml(geneoText('library.createCollection'))}
              </button>
            </div>
          </div>
        `;
    }

    return collections
        .map(collection =>
        {
            const selected =
                selectedCollectionIds.has(
                    collection.id
                );

            return `
            <label
              class="
                album-picker-result
                ${
                    selected
                        ? 'is-selected'
                        : ''
                }
              "
              data-geneo-collection-row="${escapeHtml(
                    collection.id
                )}">

              <span
                class="
                  album-picker-copy
                ">

                <strong>
                  ${escapeHtml(
                        geneoBoardCollectionDisplayName(collection)
                    )}
                </strong>

                <span
                  class="
                    album-picker-description
                  ">
                  ${escapeHtml(
                        geneoBoardCollectionDisplayField(collection, 'description')
                    || geneoText('collections.noDescription')
                    )}
                </span>

              </span>

              <input
                type="checkbox"
                value="${escapeHtml(
                    collection.id
                )}"
                data-geneo-collection-choice
                ${
                    selected
                        ? 'checked'
                        : ''
                }
                aria-label="${escapeHtml(
                    geneoText(selected ? 'collections.removeNamed' : 'collections.addNamed',
                        { name: geneoBoardCollectionDisplayName(collection) })
                )}">
            </label>
          `;
        })
        .join('');
}

function renderGeneographCollectionChooser({
    projectId =
        currentProjectId(),

    selectedCollectionIds =
        new Set()
} = {})
{
    return `
        <section
          class="
            geneo-collection-chooser
          "

          aria-labelledby="geneoCollectionChooserLabel">

          <div
            class="
              geneo-collection-chooser-head
            ">

            <h3
              id="geneoCollectionChooserLabel">

              ${escapeHtml(geneoText('library.collections'))}
            </h3>
          </div>

          <div
            class="
              album-picker-browse
              geneo-collection-browse
            "
            data-geneo-collection-browse>

            <div class="geneo-collection-search-row">
            <div
              class="
                field
                photo-people-search-field
                album-picker-search
              ">

              <div
                class="
                  search-input
                  app-search-field
                ">

                ${icon.search}

                <input
                  id="geneoCollectionSearch"
                  type="search"
                  data-geneo-collection-search
                  aria-label="${escapeHtml(geneoText('collections.search'))}"
                  placeholder="${escapeHtml(geneoText('collections.search'))}"
                  autocomplete="off">
              </div>
            </div>

            <button
              class="button secondary geneo-collection-new-button"
              type="button"
              data-geneo-inline-collection-toggle
              aria-label="${escapeHtml(geneoText('collections.new'))}"
              title="${escapeHtml(geneoText('collections.new'))}">
              ${icon.plus}<span>${escapeHtml(geneoText('collections.new'))}</span>
            </button>
            </div>

            <section
              class="
                album-picker-results-panel
              ">

              <span class="geneo-collection-status" data-geneo-collection-results-meta role="status" aria-live="polite"></span>

              <div
                class="
                  photo-people-results
                  album-picker-results
                  geneo-collection-results
                "
                data-geneo-collection-choice-list>

                ${renderGeneographCollectionChoiceRows(
                    projectId,
                    selectedCollectionIds
                )}
              </div>
            </section>
          </div>

          <div
            class="
              album-picker-create
              geneo-collection-create-panel
            "
            data-geneo-inline-collection-panel
            hidden>

            <div
              class="
                album-picker-create-copy
              ">

              <strong>
                ${escapeHtml(geneoText('collections.createNew'))}
              </strong>

              <span>
                ${escapeHtml(geneoText('collections.createNewHint'))}
              </span>
            </div>

            <div
              class="
                album-picker-create-fields
              ">

              <div class="field">
                <label
                  for="geneoInlineCollectionName">

                  ${escapeHtml(geneoText('collections.name'))}
                </label>

                <input
                  id="geneoInlineCollectionName"
                  type="text"
                  maxlength="120"
                  data-geneo-inline-collection-name
                  autocomplete="off"
                  placeholder="${escapeHtml(geneoText('collections.namePlaceholder'))}">
              </div>

              <div class="field">
                <label
                  for="geneoInlineCollectionDescription">

                  ${escapeHtml(geneoText('collections.description'))}
                </label>

                <textarea
                  id="geneoInlineCollectionDescription"
                  rows="3"
                  maxlength="500"
                  data-geneo-inline-collection-description
                  placeholder="${escapeHtml(geneoText('collections.descriptionPlaceholder'))}"></textarea>
              </div>
            </div>

            <div
              class="
                geneo-inline-collection-actions
              ">

              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-geneo-inline-collection-cancel>

                ${escapeHtml(geneoText('collections.back'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="button"
                data-geneo-inline-collection-create>

                ${escapeHtml(geneoText('collections.createAndSelect'))}
              </button>
            </div>
          </div>
        </section>
      `;
}

function bindGeneographCollectionChooser(
    root,
    {
        projectId =
            currentProjectId(),

        selectedCollectionIds
    }
)
{
    if (
        !root
        || !selectedCollectionIds
    )
    {
        return;
    }

    let query =
        '';

    const browsePanel =
        root.querySelector(
            '[data-geneo-collection-browse]'
        );

    const createPanel =
        root.querySelector(
            '[data-geneo-inline-collection-panel]'
        );

    const resultsHost =
        root.querySelector(
            '[data-geneo-collection-choice-list]'
        );

    const resultsMeta =
        root.querySelector(
            '[data-geneo-collection-results-meta]'
        );

    const searchInput =
        root.querySelector(
            '[data-geneo-collection-search]'
        );

    const nameInput =
        root.querySelector(
            '[data-geneo-inline-collection-name]'
        );

    const descriptionInput =
        root.querySelector(
            '[data-geneo-inline-collection-description]'
        );

    const visibleCollections =
        () =>
        {
            const normalizedQuery =
                query
                    .trim()
                    .toLowerCase();

            return getProjectBoardCollections(
                projectId
            ).filter(collection =>
            {
                if (!normalizedQuery)
                {
                    return true;
                }

                return geneoBoardCollectionSearchText(collection)
                    .includes(
                        normalizedQuery
                    );
            });
        };

    const updateResultsMeta = () =>
    {
        const count = visibleCollections().length;
        const selected = selectedCollectionIds.size;

        if (resultsMeta)
        {
            resultsMeta.textContent = geneoText('collections.resultsMeta', { count, selected });
        }
    };

    const renderResults =
        () =>
        {
            if (!resultsHost)
            {
                return;
            }

            resultsHost.innerHTML =
                renderGeneographCollectionChoiceRows(
                    projectId,
                    selectedCollectionIds,
                    query
                );

            updateResultsMeta();
        };

    const showBrowse =
        () =>
        {
            if (browsePanel)
            {
                browsePanel.hidden =
                    false;
            }

            if (createPanel)
            {
                createPanel.hidden =
                    true;
            }
        };

    const showCreate =
        () =>
        {
            if (browsePanel)
            {
                browsePanel.hidden =
                    true;
            }

            if (createPanel)
            {
                createPanel.hidden =
                    false;
            }

            requestAnimationFrame(
                () =>
                    nameInput?.focus()
            );
        };

    searchInput
        ?.addEventListener(
            'input',
            event =>
            {
                query =
                    event.currentTarget
                        .value;

                renderResults();
            }
        );

    root.addEventListener(
        'change',
        event =>
        {
            const checkbox =
                event.target.closest(
                    '[data-geneo-collection-choice]'
                );

            if (!checkbox)
            {
                return;
            }

            const collectionId =
                checkbox.value;

            if (checkbox.checked)
            {
                selectedCollectionIds.add(
                    collectionId
                );
            }
            else
            {
                selectedCollectionIds.delete(
                    collectionId
                );
            }

            checkbox
                .closest(
                    '[data-geneo-collection-row]'
                )
                ?.classList.toggle(
                    'is-selected',
                    checkbox.checked
                );

            updateResultsMeta();
        }
    );

    root.addEventListener(
        'click',
        event =>
        {
            if (
                event.target.closest(
                    '[data-geneo-inline-collection-toggle]'
                )
            )
            {
                event.preventDefault();

                showCreate();

                return;
            }

            if (
                event.target.closest(
                    '[data-geneo-inline-collection-cancel]'
                )
            )
            {
                event.preventDefault();

                showBrowse();

                searchInput?.focus();

                return;
            }

            if (
                event.target.closest(
                    '[data-geneo-collection-clear-search]'
                )
            )
            {
                event.preventDefault();

                query =
                    '';

                if (searchInput)
                {
                    searchInput.value =
                        '';
                }

                renderResults();

                searchInput?.focus();

                return;
            }

            if (
                !event.target.closest(
                    '[data-geneo-inline-collection-create]'
                )
            )
            {
                return;
            }

            event.preventDefault();

            const name =
                nameInput
                    ?.value
                    .trim()
            || '';

            const description =
                descriptionInput
                    ?.value
                    .trim()
            || '';

            if (!name)
            {
                nameInput?.focus();

                geneoToast('collections.enterName');

                return;
            }

            const collection =
                createGeneographCollection({
                    name,
                    description,
                    projectId
                });

            if (!collection)
            {
                return;
            }

            selectedCollectionIds.add(
                collection.id
            );

            if (nameInput)
            {
                nameInput.value =
                    '';
            }

            if (descriptionInput)
            {
                descriptionInput.value =
                    '';
            }

            query =
                '';

            if (searchInput)
            {
                searchInput.value =
                    '';
            }

            showBrowse();

            renderResults();

            requestAnimationFrame(
                () =>
                {
                    root
                        .querySelector(
                            `[data-geneo-collection-row="${
                                CSS.escape(
                                    collection.id
                                )
                            }"]`
                        )
                        ?.scrollIntoView({
                            block:
                    'nearest'
                        });
                }
            );

            geneoToast('collections.created');
        }
    );

    renderResults();
}

function renderGeneographCollectionModal({
    titleId,
    title,
    intro,
    formId,
    nameId,
    descriptionId,
    name = '',
    description = '',
    submitLabel
})
{
    return `
        <div
          class="
            modal
            geneo-collection-modal
          "

          role="dialog"
          aria-modal="true"
          aria-labelledby="${escapeHtml(
                titleId
            )}">

          <div class="modal-header">
            <div>
              <h2
                id="${escapeHtml(
                    titleId
                )}">

                ${escapeHtml(
                    title
                )}
              </h2>

              <p>
                ${escapeHtml(
                    intro
                )}
              </p>
            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            class="
              geneo-collection-form
            "
            id="${escapeHtml(
                formId
            )}">

            <div
              class="
                modal-body
                form-grid
              ">

              <div class="field">
                <label
                  for="${escapeHtml(
                        nameId
                    )}">

                  ${escapeHtml(geneoText('collections.name'))}
                </label>

                <input
                  id="${escapeHtml(
                        nameId
                    )}"
                  type="text"
                  required
                  maxlength="120"
                  autocomplete="off"
                  value="${escapeHtml(
                        name
                    )}"
                  placeholder="${escapeHtml(geneoText('collections.namePlaceholder'))}">
              </div>

              <div class="field">
                <label
                  for="${escapeHtml(
                        descriptionId
                    )}">

                  ${escapeHtml(geneoText('collections.description'))}
                </label>

                <textarea
                  id="${escapeHtml(
                        descriptionId
                    )}"
                  rows="4"
                  maxlength="500"
                  placeholder="${escapeHtml(geneoText('collections.descriptionPlaceholder'))}">${escapeHtml(
                        description
                    )}</textarea>
              </div>
            </div>

            <div class="modal-footer">
              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-close>

                ${escapeHtml(geneoText('collections.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="submit">

                ${escapeHtml(
                    submitLabel
                )}
              </button>
            </div>
          </form>
        </div>
      `;
}

function openNewGeneographCollectionModal()
{
    openModal(
        renderGeneographCollectionModal({
            titleId:
            'newGeneographCollectionTitle',

            title:
            geneoText('library.createCollection'),

            intro:
            geneoText('collections.createIntro'),

            formId:
            'geneographCollectionForm',

            nameId:
            'geneographCollectionName',

            descriptionId:
            'geneographCollectionDescription',

            submitLabel:
            geneoText('library.createCollection')
        })
    );

    const form =
        modalBackdrop.querySelector(
            '#geneographCollectionForm'
        );

    const nameInput =
        modalBackdrop.querySelector(
            '#geneographCollectionName'
        );

    const descriptionInput =
        modalBackdrop.querySelector(
            '#geneographCollectionDescription'
        );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const name =
                nameInput
                    ?.value
                    .trim()
            || '';

            const description =
                descriptionInput
                    ?.value
                    .trim()
            || '';

            if (!name)
            {
                nameInput?.focus();

                geneoToast('collections.enterName');

                return;
            }

            const collection =
                createGeneographCollection({
                    name,
                    description
                });

            if (!collection)
            {
                return;
            }

            state.geneoLibraryView =
                'collection';

            state.geneoActiveCollectionId =
                collection.id;

            closeModal();

            renderGeneographHome();

            geneoToast('collections.created');
        }
    );

    requestAnimationFrame(
        () =>
            nameInput?.focus()
    );
}

function openEditGeneographCollectionModal(
    collectionId
)
{
    const collection =
        getBoardCollection(
            collectionId
        );

    if (!collection)
    {
        return;
    }

    const nameSession =
        createLocalizedFieldSession('boardCollection', collection, 'name', { projectId: collection.projectId });
    const descriptionSession =
        createLocalizedFieldSession('boardCollection', collection, 'description', { projectId: collection.projectId });

    openModal(
        renderGeneographCollectionModal({
            titleId:
            'editGeneographCollectionTitle',

            title:
            geneoText('collections.edit'),

            intro:
            geneoText('collections.editIntro'),

            formId:
            'geneographEditCollectionForm',

            nameId:
            'geneographEditCollectionName',

            descriptionId:
            'geneographEditCollectionDescription',

            name:
            nameSession.displayedValue,

            description:
            descriptionSession.displayedValue,

            submitLabel:
            geneoText('collections.saveChanges')
        })
    );

    const form =
        modalBackdrop.querySelector(
            '#geneographEditCollectionForm'
        );

    const nameInput =
        modalBackdrop.querySelector(
            '#geneographEditCollectionName'
        );

    const descriptionInput =
        modalBackdrop.querySelector(
            '#geneographEditCollectionDescription'
        );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const clean = value => String(value || '').trim();
            const resolvedName =
                resolveLocalizedFieldSession(nameInput?.value, nameSession, { clean });
            const resolvedDescription =
                resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
            const name = resolvedName.value;

            if (!name)
            {
                nameInput?.focus();

                geneoToast('collections.enterName');

                return;
            }

            const previousName = collection.name;
            collection.name =
                name;

            collection.description =
                resolvedDescription.value;
            if (resolvedName.changed) markBuiltInSampleFieldAuthored(collection, 'name');
            if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(collection, 'description');
            if (previousName !== name && typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId: collection.projectId,
                    category: 'board-collection',
                    action: 'renamed',
                    module: 'Geneograph',
                    targetId: collection.id,
                    targetType: 'board-collection',
                    label: collection.name
                });
            }

            closeModal();

            renderGeneographHome();

            geneoToast('collections.updated');
        }
    );

    requestAnimationFrame(
        () =>
        {
            nameInput?.focus();
            nameInput?.select();
        }
    );
}

function openDeleteGeneographCollectionModal(
    collectionId
)
{
    const collection =
        getBoardCollection(
            collectionId
        );

    if (!collection)
    {
        return;
    }

    const affectedBoards =
        getBoardsForCollection(
            collection.id,
            {
                projectId:
              collection.projectId,

                includeArchived:
              true
            }
        );
    const collectionLabel =
        geneoBoardCollectionDisplayName(collection);

    openModal(`
        <div
          class="modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteGeneographCollectionTitle">

          <div class="modal-header">
            <div>
              <h2 id="deleteGeneographCollectionTitle">
                ${escapeHtml(geneoText('collections.deleteTitle'))}
              </h2>
              <p>${escapeHtml(geneoText('collections.deleteDescription'))}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            <div class="notes-evidence-card">
              <strong>${escapeHtml(collectionLabel)}</strong>
              <p>
                ${escapeHtml(
                    geneographCanvasCountLabel(affectedBoards.length)
                )}
              </p>
              <p>${escapeHtml(geneoText('collections.deleteImpact'))}</p>
            </div>
          </div>

          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>
              ${escapeHtml(geneoText('collections.cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              id="geneographConfirmDeleteCollection">
              ${escapeHtml(i18nT('common:delete.confirm'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '#geneographConfirmDeleteCollection'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                affectedBoards.forEach(
                    board =>
                    {
                        removeBoardFromCollection(
                            board.id,
                            collection.id,
                            {
                                projectId:
                      collection.projectId,

                                touchModified:
                      false
                            }
                        );
                    }
                );

                const index =
                    sampleData
                        .boardCollections
                        .findIndex(item =>
                            item.id
                    === collection.id
                        );

                if (index >= 0)
                {
                    sampleData
                        .boardCollections
                        .splice(
                            index,
                            1
                        );
                    if (typeof recordProjectActivity === 'function')
                    {
                        recordProjectActivity({
                            projectId: collection.projectId,
                            category: 'board-collection',
                            action: 'deleted',
                            module: 'Geneograph',
                            targetId: collection.id,
                            targetType: 'board-collection',
                            label: collection.name
                        });
                    }
                }

                if (
                    state.geneoActiveCollectionId
                === collection.id
                )
                {
                    state.geneoLibraryView =
                        'all';

                    state.geneoActiveCollectionId =
                        null;
                }

                closeModal();

                renderGeneographHome();

                geneoToast('collections.deleted');
            }
        );
}

function openGeneographCollectionMenu(
    collectionId,
    anchor
)
{
    closeMenu();

    const collection =
        getBoardCollection(
            collectionId
        );

    if (
        !collection
        || !anchor
    )
    {
        return;
    }

    const menu =
        document
            .createElement(
                'div'
            );

    menu.className =
        'menu-popover app-action-menu';

    menu.id =
        'projectMenu';


    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([{ items: [
        { action: 'edit', icon: icon.edit, text: geneoText('collections.edit') },
        { action: 'delete', icon: icon.trash, text: geneoText('collections.delete'), danger: true }
    ] }], 'data-action');

    document.body.appendChild(
        menu
    );
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-action]'
                    )
                    ?.dataset.action;

            if (!action)
            {
                return;
            }

            closeMenu();

            if (
                action === 'edit'
            )
            {
                openEditGeneographCollectionModal(
                    collection.id
                );

                return;
            }

            if (
                action === 'delete'
            )
            {
                openDeleteGeneographCollectionModal(
                    collection.id
                );
            }
        }
    );

    bindMenuLifecycle(
        anchor
    );
}

function bindGeneographHome()
{
    main.querySelectorAll('[data-geneo-import]').forEach(button =>
        button.addEventListener('click', () => main.querySelector('[data-geneo-import-file]')?.click()));
    main.querySelector('[data-geneo-import-file]')?.addEventListener('change', event =>
    {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) importGeneographBoardFile(file);
    });
    const importTile = main.querySelector('[data-geneo-create-tile]');
    if (importTile)
    {
        ['dragenter', 'dragover'].forEach(type => importTile.addEventListener(type, event =>
        {
            if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
            event.preventDefault();
            event.stopPropagation();
            event.dataTransfer.dropEffect = 'copy';
            importTile.classList.add('is-dragging');
        }));
        importTile.addEventListener('dragleave', event =>
        {
            if (!importTile.contains(event.relatedTarget)) importTile.classList.remove('is-dragging');
        });
        importTile.addEventListener('drop', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            importTile.classList.remove('is-dragging');
            const file = event.dataTransfer?.files?.[0];
            if (file) importGeneographBoardFile(file);
        });
        importTile.addEventListener('dragend', () => importTile.classList.remove('is-dragging'));
    }
    main
        .querySelectorAll(
            '[data-geneo-create]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                openCreateGeneographBoardModal
            );
        });

    sidebar
        .querySelectorAll(
            '[data-geneo-library-view]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    state.geneoLibraryView =
                        button.dataset
                            .geneoLibraryView;

                    state.geneoActiveCollectionId =
                        null;

                    renderGeneographHome();
                }
            );
        });

    sidebar
        .querySelectorAll(
            '[data-geneo-collection]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    state.geneoLibraryView =
                        'collection';

                    state.geneoActiveCollectionId =
                        button.dataset
                            .geneoCollection;

                    renderGeneographHome();
                }
            );
        });

    sidebar
        .querySelector(
            '[data-geneo-add-collection]'
        )
        ?.addEventListener(
            'click',
            openNewGeneographCollectionModal
        );

    sidebar
        .querySelectorAll(
            '[data-geneo-collection-menu]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openGeneographCollectionMenu(
                        button.dataset
                            .geneoCollectionMenu,
                        button
                    );
                }
            );
        });

    bindSearchInput(
        main,
        '#geneoBoardSearch',
        'geneoBoardSearch',
        renderGeneographHome
    );
    main.querySelector('[data-geneo-library-tour]')?.addEventListener('click', () => startGeneoProductTour({ module: 'Geneograph' }));
    main.querySelector('[data-geneo-clear-search]')?.addEventListener('click', () =>
    {
        state.geneoBoardSearch = '';
        renderGeneographHome();
        const search = main.querySelector('#geneoBoardSearch');
        (search?.getClientRects().length ? search : main.querySelector('.module-toolbar button'))?.focus();
    });
    bindAppSortControl(main, {
        id: 'geneoBoardSort',
        options:
          APP_SORT_OPTIONS.geneograph,
        getField: () =>
            state.geneoBoardSort,
        getDirection: () =>
            state.geneoBoardSortDirection,

        onChange: ({
            field,
            direction
        }) =>
        {
            state.geneoBoardSort = field;
            state.geneoBoardSortDirection =
                direction;

            renderGeneographHome();
        }
    });
    main
        .querySelectorAll(
            '[data-geneo-board-view]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    state.geneoBoardViewMode =
                        button.dataset
                            .geneoBoardView;

                    renderGeneographHome();
                }
            );
        });

    main
        .querySelectorAll(
            '[data-geneo-open-board]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openGeneographBoard(
                        button.dataset
                            .geneoOpenBoard
                    );
                }
            );
        });

    main
        .querySelectorAll(
            '[data-geneo-fav]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    const board =
                        getGeneographBoard(
                            button.dataset
                                .geneoFav
                        );

                    if (board)
                    {
                        board.favorite =
                            !board.favorite;

                        touchGeneographBoard(
                            board,
                            null,
                            { recordActivity: false }
                        );
                    }

                    renderGeneographHome();
                }
            );
        });

    main
        .querySelectorAll(
            '[data-geneo-board-menu]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    openGeneographBoardMenu(
                        button.dataset
                            .geneoBoardMenu,
                        button
                    );
                }
            );
        });

    bindToasts(
        sidebar
    );
}

function openGeneographBoard(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Geneograph')) return openGeneographBoardWithDiagnosticsBody(...args);
    return appPerf.run('Geneograph', 'boardOpen', () => openGeneographBoardWithDiagnosticsBody(...args), 'boardOpen');
}

function openGeneographBoardWithDiagnosticsBody(id)
{
    appNavigationMarkIntent();
    cancelGeneographPencilStroke();
    closeGeneographObjectContextMenu();
    closeMenu();
    const previousBoard = selectedGeneographBoard();
    if (previousBoard?.id !== id) geneoObjectClipboard = null;
    if (previousBoard?.id !== id)
    {
        state.geneoLayerSearch = '';
        state.geneoItemFilter = { types: [], status: 'all' };
        state.geneoItemFilterOpen = false;
    }
    if (state.geneoView === 'board' && previousBoard?.id && previousBoard.id !== id) captureGeneographViewport(previousBoard.id);
    const savedViewport = geneoSavedViewport(id);
    state.selectedGeneoBoardId = id;
    state.geneoView = 'board';
    state.selectedGeneoNodeId = null;
    state.selectedGeneoNodeIds = [];
    state.selectedGeneoConnectionId = null;
    state.selectedGeneoConnectionIds = [];
    state.selectedGeneoWaypointIndex = null;
    cancelGeneographConnectionDraft();
    state.geneoTool = 'pan';
    state.geneoZoom = Math.max(3, Math.min(180, savedViewport?.zoom ?? 40));
    state.geneoInlineEditNodeId = null;
    state.geneoLayerRename = null;
    cancelGeneographZoomFrame();
    geneoCanvasRuntime = createGeneoCanvasRuntime(id);
    if (!savedViewport) geneoCanvasRuntime.fitOnOpen = { center: null };
    if (!savedViewport && window.innerWidth <= BREAKPOINTS.tablet)
    {
        const nodes = selectedGeneographDiagram()?.nodes || [];
        const panel = nodes.find(node => node.id === 'gn-panel') || nodes.find(node => node.type === 'panel');
        const household = panel ? nodes.filter(node => node.parentPanelId === panel.id) : [];
        const focus = household.length ? household : panel ? [panel] : [];
        geneoCanvasRuntime.fitOnOpen.center = focus.length
            ? {
                x: (Math.min(...focus.map(node => node.x)) + Math.max(...focus.map(node => node.x + node.width))) / 2,
                y: (Math.min(...focus.map(node => node.y)) + Math.max(...focus.map(node => node.y + node.height))) / 2
            }
            : null;
    }
    geneoHistoryRuntime = {
        boardId: id,
        undo: [],
        redo: []
    };
    render();
    const openedBoard = selectedGeneographBoard();
    // The product tour opens the sample canvas on its own; that is not the user's last canvas.
    if (openedBoard?.id === id && !geneoTourRuntime.active) rememberLastOpenedCanvas(openedBoard);
}

function deleteGeneographBoard(
    boardId,
    projectId = currentProjectId()
)
{
    // Recheck the project and record when confirmation is submitted.
    if (projectId !== currentProjectId()) return false;

    const board = getGeneographBoard(boardId, { projectId });
    if (!board) return false;

    const index = sampleData.boards.findIndex(item =>
        item.id === boardId && item.projectId === projectId
    );

    if (index < 0) return false;

    invalidateGeneographBoardPreview(boardId);

    const ownsEditorState =
        state.selectedGeneoBoardId === boardId
        || geneoCanvasRuntime.boardId === boardId;

    if (ownsEditorState)
    {
        geneoObjectClipboard = null;
        // Cancel pending editor interactions before removing the canvas.
        cancelGeneographPencilStroke();
        cancelGeneographConnectionDraft();
        geneoPointerState = null;

        state.selectedGeneoBoardId = null;
        state.selectedGeneoNodeId = null;
        state.selectedGeneoNodeIds = [];
        state.selectedGeneoConnectionId = null;
        state.selectedGeneoConnectionIds = [];
        state.selectedGeneoWaypointIndex = null;
        state.geneoInlineEditNodeId = null;
        state.geneoLayerRename = null;
        state.geneoTool = 'pan';

        cancelGeneographZoomFrame();
        geneoCanvasRuntime = createGeneoCanvasRuntime(null);
        geneoPaintRuntime = createGeneoPaintRuntime();
    }

    if (
        ownsEditorState
        || geneoHistoryRuntime.boardId === boardId
    )
    {
        geneoHistoryRuntime = {
            boardId: null,
            undo: [],
            redo: []
        };
    }

    clearGeneographViewport(boardId);

    // Remove the canvas container, not the records it references.
    sampleData.boards.splice(index, 1);
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId,
            category: 'board',
            action: 'deleted',
            module: 'Geneograph',
            targetId: board.id,
            targetType: 'board',
            boardId: board.id,
            label: board.title
        });
    }
    markPrototypeSessionEdited();

    return true;
}

function openDeleteGeneographBoardConfirm(boardId)
{
    const projectId = currentProjectId();
    const board = getGeneographBoard(boardId, { projectId });

    if (!board) return;

    const boardTitle =
        geneoBoardDisplayTitle(board);

    openModal(`
        <div
          class="modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="deleteGeneographBoardTitle">

          <div class="modal-header">
            <div>
              <h2 id="deleteGeneographBoardTitle">
                ${escapeHtml(geneoText('deleteBoard.title'))}
              </h2>
              <p>${escapeHtml(boardTitle)}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body">
            <p>${escapeHtml(geneoText('deleteBoard.explanation'))}</p>
            <p><strong>${escapeHtml(i18nT('common:delete.cannotUndo'))}</strong></p>
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(geneoText('collections.cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              data-confirm-geneo-board-delete>
              ${escapeHtml(i18nT('common:delete.confirm'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector('[data-confirm-geneo-board-delete]')
        ?.addEventListener('click', event =>
        {
            const button = event.currentTarget;
            button.disabled = true;

            const deleted = deleteGeneographBoard(
                boardId,
                projectId
            );

            closeModal();

            if (!deleted)
            {
                geneoToast('deleteBoard.unavailable');
                return;
            }

            // Keep the current collection/filter context.
            // Empty collections remain available.
            state.geneoView = 'home';
            renderGeneographHome();

            geneoToast('deleteBoard.deleted');
        }, { once: true });
}

function openGeneographBoardMenu(
    id,
    anchor
)
{
    closeMenu();

    const board =
        getGeneographBoard(
            id
        );

    if (
        !board
        || !anchor
    )
    {
        return;
    }

    const menu =
        document
            .createElement(
                'div'
            );

    menu.className =
        'menu-popover app-action-menu';

    menu.id =
        'projectMenu';


    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([
        { items: [{ action: 'edit', icon: icon.edit, text: geneoText('boardMenu.edit') }] },
        { items: [
            { action: 'archive', icon: icon.archive, text: geneoText(board.archived ? 'boardMenu.unarchive' : 'boardMenu.archive') },
            { action: 'delete', icon: icon.trash, text: geneoText('boardMenu.delete'), danger: true }
        ] }
    ], 'data-action');

    document.body.appendChild(
        menu
    );
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener(
        'click',
        event =>
        {
            const action =
                event.target
                    .closest(
                        '[data-action]'
                    )
                    ?.dataset.action;

            if (!action)
            {
                return;
            }

            closeMenu();

            if (
                action === 'edit'
            )
            {
                openEditGeneographBoardModal(
                    board.id
                );

                return;
            }

            if (
                action === 'archive'
            )
            {
                const nextArchived =
                    !board.archived;

                const updatedBoard =
                    setGeneographBoardArchived(
                        board.id,
                        nextArchived,
                        {
                            projectId:
                    board.projectId
                        }
                    );

                if (!updatedBoard)
                {
                    return;
                }

                state.geneoLibraryView =
                    nextArchived
                        ? 'archived'
                        : 'all';

                state.geneoActiveCollectionId =
                    null;

                renderGeneographHome();

                geneoToast(nextArchived ? 'boardMenu.archived' : 'boardMenu.unarchived');

                return;
            }
            if (action === 'delete')
            {
                openDeleteGeneographBoardConfirm(board.id);
                return;
            }
        }
    );

    bindMenuLifecycle(
        anchor
    );
}

