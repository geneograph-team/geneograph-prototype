let notesEditorScrollMemory = null;
let notesBrowserScrollMemory = null;
let notesCollectionRowsObserver = null;

function renderNotes(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Notes')) return renderNotesWithDiagnosticsBody(...args);
    return appPerf.run('Notes', 'render', () => renderNotesWithDiagnosticsBody(...args));
}

function renderNotesWithDiagnosticsBody()
{
    appNavigationObserve();
    disconnectNotesCollectionRowsObserver();

    const validNotesViews =
        new Set([
            'all',
            'favorites',
            'archived',
            'collection'
        ]);

    if (
        !validNotesViews.has(
            state.notesView
        )
    )
    {
        state.notesView =
            'all';

        state.notesActiveCollectionId =
            null;
    }

    if (
        state.notesView === 'collection'
        && !getNoteCollection(
            state.notesActiveCollectionId
        )
    )
    {
        state.notesView =
            'all';

        state.notesActiveCollectionId =
            null;
    }

    workspace.classList.remove(
        'no-sidebar'
    );

    renderNotesSidebar();

    const list =
        filteredNotes();

    reconcileNotesBulkSelection(list);
    ensureNotesSelection(list);

    const selected =
        selectedNote();

    const editorOpen =
        Boolean(
            selected
          && !state.notesRightCollapsed
        );

    state.notesSaveStatus = notesSaveStatusFor(editorOpen ? selected : null);

    const shellClasses = [
        'notes-shell',

        editorOpen
            ? 'editor-open'
            : '',

        state.notesRightCollapsed
        && selected
            ? 'right-collapsed'
            : '',

        `notes-mobile-${
            state.notesMobilePane
            === 'editor'
                ? 'editor'
                : 'browser'
        }`
    ]
        .filter(Boolean)
        .join(' ');

    const width =
        Math.max(
            360,
            Math.min(
                600,
                Number(
                    state.notesBrowserWidth
                ) || 440
            )
        );

    const markup = `
        <div
          class="${shellClasses}"
          style="
            --notes-browser-width:
              ${width}px;
          ">

          ${renderNotesBrowserPane(
                list
            )}

          ${renderNotesRightPanel(
                selected
            )}
        </div>
      `;

    const reused = replaceNotesMarkup(markup, editorOpen ? selected : null);
    bindNotesControls();
    observeNotesCollectionRows();

    if (editorOpen && !reused)
    {
        initializeNotesRichTextEditor(
            selected
        );
    }
}

function replaceNotesMarkup(markup, note)
{
    const runtime = notesRichTextRuntime;
    const editor = runtime.editorElement || runtime.fallbackElement;
    if (note && editor && main.contains(editor) && notesEditorContentMatches(note))
    {
        const template = document.createElement('template');
        template.innerHTML = markup;
        const selectors = ['.notes-browser-pane', '#notesResizer', '.notes-editor-header', '.notes-editor-sections'];
        const sections = selectors.map(selector => [main.querySelector(selector), template.content.querySelector(selector)]);
        const shell = main.querySelector('.notes-shell');
        const nextShell = template.content.querySelector('.notes-shell');
        if (shell && nextShell && sections.every(([current, next]) => current && next))
        {
            shell.className = nextShell.className;
            shell.style.cssText = nextShell.style.cssText;
            for (const [current, next] of sections)
            {
                if (!replaceSharedSearchBranch(current, next)) current.replaceWith(next);
            }
            return true;
        }
    }

    destroyNotesRichTextEditor();
    replaceSharedSearchMarkup(main, markup);
    return false;
}

function renderNotesSidebar()
{
    const item = (
        view,
        label,
        svg
    ) => `
        <button
          class="side-link ${
                state.notesView === view
                    ? 'active'
                    : ''
            }"
          type="button"
          data-notes-view="${view}">

          ${svg}

          <span>${escapeHtml(label)}</span>
        </button>
      `;

    const collectionRows =
        getProjectNoteCollections()
            .map(collection =>
            {
                const active =
                    state.notesView
                === 'collection'
              && state
                  .notesActiveCollectionId
                === collection.id;

                return `
              <div
                class="
                  sidebar-entity-row
                  ${active ? 'active' : ''}
                ">

                <button
                  class="sidebar-entity-main"
                  type="button"
                  data-notes-collection="${escapeHtml(
                        collection.id
                    )}"
                  title="${escapeHtml(
                        noteCollectionDisplayName(collection)
                    )}">

                  ${icon.folder}

                  <span class="sidebar-entity-name" data-user-content>
                    ${escapeHtml(
                        noteCollectionDisplayName(collection)
                    )}
                  </span>
                </button>

                <button
                  class="
                    more-button
                    sidebar-entity-more
                  "
                  type="button"
                  data-notes-collection-menu="${escapeHtml(
                        collection.id
                    )}"
                  aria-label="${escapeHtml(notesText('nav.collectionActions', {
                        name: noteCollectionDisplayName(collection)
                    }))}"
                  aria-haspopup="menu">

                  ${icon.more}
                </button>
              </div>
            `;
            })
            .join('');

    sidebar.innerHTML = `
        <nav
          class="notes-sidebar"
          aria-label="${escapeHtml(notesText('nav.label'))}"
          data-i18n-migrated>

          <div data-notes-tour-target="navigation">
            <div class="side-section-title">
              ${escapeHtml(notesText('nav.navigation'))}
            </div>

            <div class="side-nav">
              ${item(
                    'all',
                    notesText('views.all'),
                    icon.note
                )}

              ${item(
                    'favorites',
                    notesText('views.favorites'),
                    icon.star
                )}

              ${item(
                    'archived',
                    notesText('views.archived'),
                    icon.archive
                )}
            </div>
          </div>

          <div data-notes-tour-target="collections">
            <div
              class="
                side-section-title
                with-add
              ">

              <span>${escapeHtml(notesText('nav.collections'))}</span>

              <button
                class="side-add-button"
                type="button"
                id="notesAddCollection"
                aria-label="${escapeHtml(notesText('collections.create'))}"
                title="${escapeHtml(notesText('collections.create'))}">

                ${icon.plus}
              </button>
            </div>

            <div class="side-nav">
              ${collectionRows || `<div class="sidebar-entity-empty">${escapeHtml(notesText('nav.noCollections'))}</div>`}
            </div>
          </div>

          <div class="notes-sidebar-tip">
            <div class="tip-card">
              <div class="tip-title">
                ${icon.tip}
                <span>${escapeHtml(notesText('tip.title'))}</span>
              </div>

              <p>
                ${escapeHtml(notesText('tip.body'))}
              </p>

              <button
                class="text-action tip-link"
                type="button"
                data-notes-tip>
                <span class="tip-link-text">
                  ${escapeHtml(notesText('tip.learnMore'))}
                </span>
                <span
                  class="tip-link-icon"
                  aria-hidden="true">
                  ${icon.openlink}
                </span>
              </button>
            </div>
          </div>
        </nav>
      `;

    bindNotesSidebarControls(
        sidebar
    );
}

function renderNotesContextFilterBar()
{
    const context =
        activeNotesContext();

    if (!context)
    {
        return '';
    }

    return `
        <div
          class="resource-person-filterbar"
          aria-label="${escapeHtml(notesText('filters.activeContext'))}"
          data-i18n-migrated>

          <span
            class="
              filter-chip
              active-filter-chip
            ">

            <span
              class="
                active-filter-chip-copy
              ">
              <strong>
                ${escapeHtml(notesText('filters.contextLabel', { label: context.label }))}
              </strong>

              <span data-user-content>${escapeHtml(
                    context.name
                )}</span>
            </span>

            <button
              class="
                active-filter-chip-remove
              "
              type="button"
              data-clear-notes-context-filter
              aria-label="${escapeHtml(notesText('filters.removeContext', {
                    label: context.label,
                    name: context.name
                }))}"
              title="${escapeHtml(notesText('filters.remove'))}">

              ${icon.close}
            </button>
          </span>
        </div>
      `;
}

function renderNotesBrowserPane(
    list
)
{
    const browserSubtitle =
        notesBrowserSubtitle();
    const filterCount =
        notesFilterCount();

    return `
        <section
          class="notes-browser-pane${notesBulkSelection.ids.size ? ' has-bulk-selection' : ''}"
          aria-label="${escapeHtml(notesText('browser.label'))}">

          <header class="notes-browser-header" data-i18n-migrated>
            <div class="notes-browser-top">
              <div class="notes-browser-title">
                <h1 class="app-page-title"${state.notesView === 'collection' ? ' data-user-content' : ''}>
                  ${escapeHtml(
                        notesTitle()
                    )}
                </h1>

                <p class="notes-browser-subtitle">
                  ${escapeHtml(
                        browserSubtitle
                    )}
                </p>
              </div>

              <div class="notes-browser-actions">
                <button
                  class="button primary"
                  type="button"
                  id="notesNewNoteButton">
                  ${icon.plus}
                  ${escapeHtml(notesText('actions.addNote'))}
                </button>
              </div>

            ${renderNotesContextFilterBar()}

            <div class="notes-toolbar-line ${state.notesMobileSearchOpen ? 'search-open' : ''}">
              <button class="notes-mobile-search-toggle notes-control-button" type="button" id="notesMobileSearchToggle" aria-label="${escapeHtml(notesText('browser.search'))}" title="${escapeHtml(notesText('browser.search'))}">
                ${icon.search}
              </button>
              <div class="notes-toolbar-search">
                <label
                  class="app-search-field"
                  aria-label="${escapeHtml(notesText('browser.search'))}">

                  ${icon.search}

                  <input
                    id="notesSearch"
                    type="search"
                    placeholder="${escapeHtml(notesText('browser.searchPlaceholder'))}"
                    value="${escapeHtml(
                        state.notesSearch
                    )}">
                </label>
              </div>

              <div class="notes-toolbar-actions">
              <button
                class="
                  module-filter-button
                  notes-filter-button
                  ${
                        filterCount
                            ? 'active'
                            : ''
                    }
                "
                type="button"
                id="notesFilterButton"
                aria-haspopup="menu"
                aria-expanded="false"
                aria-label="${escapeHtml(
                    filterCount
                        ? notesText('filters.buttonActive', { count: filterCount })
                        : notesText('filters.button')
                )}"
                title="${escapeHtml(notesText('filters.button'))}">

                <span
                  class="module-filter-icon"
                  aria-hidden="true">

                  ${
                        filterCount
                            ? icon.filterclear
                            : icon.filter
                    }
                </span>

                <span class="notes-control-label">
                  ${escapeHtml(notesText('filters.short'))}
                </span>

                ${
                    filterCount
                        ? `
                      <span class="module-filter-count">
                        ${filterCount}
                      </span>
                    `
                        : ''
                }
              </button>
              ${renderAppSortControl({
                    id: 'notesSort',
                    field: state.notesSort,
                    direction: state.notesSortDirection,
                    ariaLabel: notesText('browser.sort'),
                    options: APP_SORT_OPTIONS.notes
                })}
              </div>

              <button class="notes-mobile-search-close notes-control-button" type="button" id="notesMobileSearchClose" aria-label="${escapeHtml(notesText('browser.closeSearch'))}" title="${escapeHtml(notesText('browser.closeSearch'))}">
                ${icon.close}
              </button>

              <button class="button primary notes-mobile-add" type="button" id="notesMobileNewNoteButton" aria-label="${escapeHtml(notesText('actions.addNote'))}" title="${escapeHtml(notesText('actions.addNote'))}">
                ${icon.plus}
                <span class="notes-mobile-add-full">${escapeHtml(notesText('actions.addNote'))}</span>
                <span class="notes-mobile-add-short">${escapeHtml(notesText('actions.addShort'))}</span>
              </button>
            </div>

            ${renderNotesActiveFilters()}
            ${renderNotesBulkBar()}
          </header>

          <div class="notes-browser-scroll" data-i18n-migrated>
            ${
                list.length
                    ? renderNotesListView(
                        list
                    )
                    : renderNotesBrowserEmpty()
            }
          </div>
        </section>
      `;
}

function notesBrowserSubtitle()
{
    return notesText('browser.subtitle');
}

function formatNoteCollectionSummary(
    note
)
{
    const collections =
        getCollectionsForNote(
            note.id,
            {
                projectId:
              note.projectId
            }
        );

    if (!collections.length)
    {
        return notesText('collections.none');
    }

    const visibleNames =
        collections
            .slice(0, 2)
            .map(noteCollectionDisplayName);

    const hiddenCount =
        collections.length
        - visibleNames.length;

    return [
        visibleNames.join(' · '),

        hiddenCount > 0
            ? `+${hiddenCount}`
            : ''
    ]
        .filter(Boolean)
        .join(' · ');
}

function formatNoteRelativeUpdatedAt(
    note
)
{
    const timestamp =
        Date.parse(
            note?.updatedAt || ''
        );

    if (
        !Number.isFinite(
            timestamp
        )
    )
    {
        return notesText('dates.updatedUnknown');
    }

    const date =
        new Date(timestamp);

    const now =
        new Date();

    const noteDay =
        new Date(
            date.getFullYear(),
            date.getMonth(),
            date.getDate()
        );

    const today =
        new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate()
        );

    const dayDifference =
        Math.round(
            (
                today.getTime()
            - noteDay.getTime()
            )
          / 86400000
        );

    if (dayDifference === 0)
    {
        return notesText('dates.updatedToday');
    }

    if (dayDifference === 1)
    {
        return notesText('dates.updatedYesterday');
    }

    return notesText('dates.updatedOn', { date: formatNoteUpdatedAt(note) });
}

function noteEntityCountItems(
    note
)
{
    return Object.entries(
        NOTE_ENTITY_TYPES
    )
        .map(([
            type,
            config
        ]) => ({
            type,
            config,

            count:
            new Set(
                noteEntityLinkedIds(
                    note,
                    type
                )
            ).size
        }))
        .filter(
            item =>
                item.count > 0
        );
}

function renderNoteBrowserCollectionChips(
    note
)
{
    const collections =
        getCollectionsForNote(
            note.id,
            {
                projectId:
              note.projectId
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
              title="${escapeHtml(notesText('collections.noneAssigned'))}">

              ${escapeHtml(notesText('collections.noCollection'))}
            </span>
          </div>
        `;
    }

    return collections.map(collection => `
          <span class="notes-row-collection-chip" title="${escapeHtml(noteCollectionDisplayName(collection))}">
            <span data-user-content>${escapeHtml(noteCollectionDisplayName(collection))}</span>
          </span>
        `).join('') + '<span class="notes-row-collection-chip" data-notes-collection-overflow hidden></span>';
}

function disconnectNotesCollectionRowsObserver()
{
    notesCollectionRowsObserver?.disconnect();
    notesCollectionRowsObserver = null;
}

function observeNotesCollectionRows()
{
    const rows = main.querySelectorAll('.notes-row-collections:has([data-notes-collection-overflow])');
    if (!rows.length) return;

    const observer = new ResizeObserver(entries =>
    {
        entries.forEach(({ target }) => fitNotesCollectionRow(target));
    });
    notesCollectionRowsObserver = observer;
    rows.forEach(row => observer.observe(row));
    document.fonts.ready.then(() =>
    {
        if (notesCollectionRowsObserver === observer) rows.forEach(fitNotesCollectionRow);
    });
}

function fitNotesCollectionRow(row)
{
    const available = row.getBoundingClientRect().width;
    if (!available) return;

    const overflow = row.lastElementChild;
    const chips = Array.from(row.children).slice(0, -1);
    chips.forEach(chip => { chip.hidden = false; });

    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const widths = chips.map(chip => chip.getBoundingClientRect().width);
    let used = widths.reduce((total, width) => total + width, 0) + gap * (chips.length - 1);
    let visible = chips.length;
    if (used > available)
    {
        overflow.hidden = false;
        do
        {
            visible--;
            used -= widths[visible] + (visible ? gap : 0);
            overflow.textContent = '+' + (chips.length - visible);
        }
        while (visible && used + gap + overflow.getBoundingClientRect().width > available);
    }

    const hidden = chips.slice(visible);
    hidden.forEach(chip => { chip.hidden = true; });
    overflow.hidden = !hidden.length;
    overflow.title = hidden.map(chip => chip.title).join(', ');
}

function noteBrowserMetadata(
    note
)
{
    return formatNoteRelativeUpdatedAt(note);
}

const defaultNotesFilters = Object.freeze({
    personId: '',
    placeId: '',
    sourceId: '',
    hasNotes: false,
    hasPhotos: false,
    hasFiles: false,
    hasEvents: false,
    noCollections: false
});

function notesFilterEntityOptions(type)
{
    const projectId = currentProjectId();
    const entities = type === 'person'
        ? getPeople(projectId)
        : (sampleData.places || []).filter(place => place.projectId === projectId);

    return entities
        .map(entity => ({
            value: entity.id,
            person: type === 'person' ? entity : undefined,
            recordKind: type, records: [entity],
            label: type === 'person'
                ? peopleDisplayPersonName(entity)
                : placeLocalizedDisplayText(entity)
        }))
        .sort((left, right) => left.label.localeCompare(
            right.label,
            state.language === 'ru' ? 'ru' : 'en'
        ));
}

// Labels resolve at render time so the schema follows the current language.
const notesFilterField = (definition, placeholder = '') => Object.freeze({
    ...definition,
    get label() { return notesText(`filters.fields.${definition.key}`); },
    ...(placeholder ? { get placeholder() { return notesText(`filters.fields.${placeholder}`); } } : {})
});

const notesFilterSchema = Object.freeze([
    notesFilterField({ key: 'personId', control: 'combobox', multiple: false, personSearch: true,
        layout: 'full', defaultValue: '',
        getOptions: () => notesFilterEntityOptions('person') }, 'searchPeople'),
    notesFilterField({ key: 'placeId', control: 'combobox', multiple: false,
        layout: 'full', defaultValue: '',
        getOptions: () => notesFilterEntityOptions('place') }, 'searchPlaces'),
    notesFilterField({ key: 'sourceId', control: 'combobox', multiple: false,
        layout: 'full', defaultValue: '',
        getOptions: connectedSourceFilterOptions }, 'searchSources'),
    notesFilterField({ key: 'hasNotes', control: 'boolean', defaultValue: false }),
    notesFilterField({ key: 'hasPhotos', control: 'boolean', defaultValue: false }),
    notesFilterField({ key: 'hasFiles', control: 'boolean', defaultValue: false }),
    notesFilterField({ key: 'hasEvents', control: 'boolean', defaultValue: false }),
    notesFilterField({ key: 'noCollections', control: 'boolean', defaultValue: false })
]);

function notesFiltersWithDefaults(filters = state.notesFilters)
{
    return cloneSharedFilterValues(notesFilterSchema, {
        ...defaultNotesFilters,
        ...(filters || {})
    });
}

function noteMatchesNotesFilters(note, filters, projectId)
{
    if (filters.personId && !(note.linkedPersonIds || []).includes(filters.personId))
    {
        return false;
    }

    if (filters.placeId && !(note.linkedPlaceIds || []).includes(filters.placeId))
    {
        return false;
    }

    if (filters.sourceId && !sourceIdsForTarget('note', note.id, projectId).includes(filters.sourceId))
    {
        return false;
    }

    return !(
        (filters.hasNotes && !(note.relatedNoteIds || []).length)
        || (filters.hasPhotos && !(note.linkedPhotoIds || []).length)
        || (filters.hasFiles && !(note.linkedArchiveFileIds || []).length)
        || (filters.hasEvents && !(note.linkedEventIds || []).length)
        || (filters.noCollections && (note.collectionIds || []).length)
    );
}

function notesFilterCount()
{
    return Object.values(notesFiltersWithDefaults()).filter(Boolean).length;
}

function notesActiveFilterDescriptors()
{
    const filters = notesFiltersWithDefaults();

    return notesFilterSchema
        .filter(definition => Boolean(filters[definition.key]))
        .map(definition => {
            const value = filters[definition.key];
            const option = definition.control === 'combobox'
                ? sharedFilterOptions(definition).find(item => item.value === value)
                : null;

            return {
                key: definition.key,
                authored: Boolean(option),
                label: option ? sharedFilterOptionDisplayLabel(definition, option) : definition.label
            };
        });
}

function renderNotesActiveFilters()
{
    const filters =
        notesActiveFilterDescriptors();

    if (!filters.length)
    {
        return '';
    }

    return `
        <div
          class="notes-active-filters"
          aria-label="${escapeHtml(notesText('filters.active'))}">

          ${filters
                .map(filter => `
              <button
                class="notes-active-filter-chip"
                type="button"
                data-clear-notes-filter="${escapeHtml(
                    filter.key
                )}"
                aria-label="${escapeHtml(filter.authored
                    ? sharedFilterRemoveValueLabel(filter.label) : notesText('filters.removeNamed', { label: filter.label }))}">
                ${filter.authored
                    ? `<span data-user-content>${escapeHtml(filter.label)}</span>`
                    : escapeHtml(filter.label)}
                ${icon.close}
              </button>
            `)
                .join('')}
        </div>
      `;
}

function openNotesFilterMenu(anchor)
{
    if (document.getElementById('projectMenu')?.classList.contains('notes-filter-popover'))
    {
        closeMenu();
        return;
    }

    closeMenu();

    const rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'notes-filter-popover';
    menu.id = 'projectMenu';
    menu.innerHTML = `
        <div class="notes-filter-popover-head" data-i18n-migrated>
          <strong>${escapeHtml(notesText('filters.button'))}</strong>
          <span>${escapeHtml(notesText('filters.popoverHint'))}</span>
        </div>
        <div class="notes-filter-popover-body">
          ${renderSharedFilterFields({
              schema: notesFilterSchema,
              values: notesFiltersWithDefaults(),
              prefix: 'notes-popover-filter'
          })}
        </div>
        <div class="notes-filter-popover-footer" data-i18n-migrated>
          <button class="button secondary" type="button" data-notes-filter-reset>${escapeHtml(notesText('filters.reset'))}</button>
          <button class="button primary" type="button" data-notes-filter-apply>${escapeHtml(notesText('filters.apply'))}</button>
        </div>
    `;

    document.body.appendChild(menu);
    // The shared filter field builders still translate their own chrome (#309 shared filters).
    localizeUI(menu);
    anchor.setAttribute('aria-expanded', 'true');

    const controller = bindSharedFilterFields(menu, {
        schema: notesFilterSchema,
        values: notesFiltersWithDefaults(),
        prefix: 'notes-popover-filter'
    });

    const menuRect = menu.getBoundingClientRect();
    const gap = 6;
    const inset = 12;
    const below = Math.max(0, window.innerHeight - rect.bottom - gap - inset);
    const above = Math.max(0, rect.top - gap - inset);
    const placeBelow = menuRect.height <= below || below >= above;
    const available = placeBelow ? below : above;
    if (menuRect.height > available) menu.style.maxHeight = `${available}px`;
    menu.style.left = `${Math.max(inset, Math.min(window.innerWidth - menuRect.width - inset,
        rect.right - menuRect.width))}px`;
    menu.style.top = `${placeBelow ? rect.bottom + gap : rect.top - gap - menu.offsetHeight}px`;

    menu.querySelector('[data-notes-filter-reset]')?.addEventListener('click', () =>
    {
        state.notesFilters = { ...defaultNotesFilters };
        closeMenu();
        renderNotes();
    });

    menu.querySelector('[data-notes-filter-apply]')?.addEventListener('click', () =>
    {
        state.notesFilters = controller?.getValues() || notesFiltersWithDefaults();
        closeMenu();
        renderNotes();
    });

    bindMenuLifecycle(anchor);
}

function formatConnectedNoteMetadata(
    note
)
{
    return [
        formatNoteCollectionSummary(
            note
        ),

        formatNoteRelativeUpdatedAt(
            note
        )
    ]
        .filter(Boolean)
        .join(' · ');
}

function renderConnectedNoteList({
    notes = [],

    contextType = '',

    contextId = '',

    limit = CONNECTED_NOTES_PREVIEW_LIMIT,

    emptyText =
        notesText('connected.empty'),

    allowUnlink =
        true
})
{
    const visible = notes.slice(0, limit);

    if (!visible.length)
    {
        return `
          <div class="connected-note-empty">
            ${escapeHtml(
                emptyText
            )}
          </div>
        `;
    }

    const contextConfig =
        getNoteEntityConfig(
            contextType
        );

    const unlinkSupported =
        Boolean(
            allowUnlink
          && contextId
          && contextConfig
        );

    return `
        <div class="relationship-list notes-related-list connected-note-list" data-i18n-migrated>
          ${visible.map(note => renderRelatedNoteRelationItem({
              note,
              openAttributes: `
                data-connected-note-id="${escapeHtml(note.id)}"
                data-connected-note-context-type="${escapeHtml(contextType)}"
                data-connected-note-context-id="${escapeHtml(contextId)}"
              `,
              removeAttributes: unlinkSupported ? `
                data-connected-note-unlink="${escapeHtml(note.id)}"
                data-connected-note-context-type="${escapeHtml(contextType)}"
                data-connected-note-context-id="${escapeHtml(contextId)}"
              ` : ''
          })).join('')}
        </div>
      `;
}

function connectedNoteContextRecord(
    contextType,
    contextId,
    projectId
)
{
    return noteEntityById(
        contextType,
        contextId,
        projectId
    );
}

function connectedNoteContextName(
    contextType,
    record
)
{
    return (
        noteEntityLabel(
            contextType,
            record
        )
        || notesText('connected.thisItem')
    );
}

function unlinkConnectedNote({
    noteId,
    contextType,
    contextId
})
{
    const note =
        getNote(
            noteId,
            {
                projectId:
              currentProjectId(),

                includeArchived:
              true
            }
        );

    const config =
        getNoteEntityConfig(
            contextType
        );

    if (
        !note
        || !config
        || !contextId
    )
    {
        return false;
    }

    const currentIds =
        Array.isArray(
            note[
                config.field
            ]
        )
            ? note[
                config.field
            ]
            : [];

    if (
        !currentIds.includes(
            contextId
        )
    )
    {
        return false;
    }

    const updatedNote =
        setNoteEntityLinks(
            note.id,
            contextType,
            currentIds.filter(
                id =>
                    id !== contextId
            ),
            {
                projectId:
              note.projectId
            }
        );

    return Boolean(
        updatedNote
    );
}

function openConnectedNoteUnlinkConfirm({
    noteId,
    contextType,
    contextId,
    onUnlinked =
        null
})
{
    const contextConfig =
        getNoteEntityConfig(
            contextType
        );

    if (
        !contextConfig
        || !contextId
    )
    {
        return;
    }
    const note =
        getNote(
            noteId,
            {
                projectId:
              currentProjectId(),

                includeArchived:
              true
            }
        );

    if (!note)
    {
        showToast(
            notesText('toasts.noteNotFound'),
            { translated: true }
        );

        return;
    }

    const config =
        getNoteEntityConfig(
            contextType
        );

    const linkedIds =
        config
            ? note[
                config.field
            ] || []
            : [];

    if (
        !config
        || !linkedIds.includes(
            contextId
        )
    )
    {
        showToast(
            notesText('toasts.noLongerLinked'),
            { translated: true }
        );

        return;
    }

    const contextRecord =
        connectedNoteContextRecord(
            contextType,
            contextId,
            note.projectId
        );

    if (!contextRecord)
    {
        showToast(
            notesText('toasts.linkedRecordNotFound'),
            { translated: true }
        );

        return;
    }

    const noteTitle =
        noteDisplayTitle(note);

    const contextName =
        connectedNoteContextName(
            contextType,
            contextRecord
        );
    openModal(`
        <div
          class="
            modal
            connected-note-unlink-modal
          "
          role="dialog"
          aria-modal="true"
          aria-labelledby="connectedNoteUnlinkTitle"
          data-i18n-migrated>

          <div class="modal-header">
            <div>
              <h2 id="connectedNoteUnlinkTitle">
                ${escapeHtml(noteEntityText(contextType, 'unlinkTitle'))}
              </h2>

              <p data-user-content>
                ${escapeHtml(
                    noteTitle
                )}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(notesText('connected.closeUnlink'))}">

              ${icon.close}
            </button>
          </div>

          <div
            class="
              modal-body
              unlink-relationship-body
            ">

            <div
              class="
                unlink-relationship-warning
                connected-note-unlink-warning
              ">

              <strong>
                ${escapeHtml(notesText('connected.notDeleted'))}
              </strong>

              <span>
                ${escapeHtml(notesText('connected.unlinkBody', { note: noteTitle, record: contextName }))}
              </span>
            </div>
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button danger"
              type="button"
              data-confirm-connected-note-unlink>
              ${escapeHtml(notesText('connected.unlink'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '[data-confirm-connected-note-unlink]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const unlinked =
                    unlinkConnectedNote({
                        noteId:
                  note.id,

                        contextType,

                        contextId
                    });

                /*
              Close first so the modal can return
              focus before the sidebar is rerendered.
              The module callback then establishes
              the final stable focus target.
            */
                closeModal();

                if (!unlinked)
                {
                    showToast(
                        notesText('toasts.unlinkFailed'),
                        { translated: true }
                    );

                    return;
                }

                onUnlinked?.({
                    noteId:
                note.id,

                    contextType,

                    contextId
                });

                showToast(
                    noteEntityText(contextType, 'unlinked'),
                    { translated: true }
                );
            }
        );
}

function bindConnectedNoteLinks(
    root,
    {
        onUnlinked =
            null
    } = {}
)
{
    root
        .querySelectorAll(
            '[data-connected-note-id]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    openCentralNoteFromContext(
                        button.dataset
                            .connectedNoteId,

                        {
                            type:
                    button.dataset
                        .connectedNoteContextType
                    || '',

                            id:
                    button.dataset
                        .connectedNoteContextId
                    || ''
                        }
                    );
                }
            );
        });

    root
        .querySelectorAll(
            '[data-connected-note-unlink]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.preventDefault();
                    event.stopPropagation();

                    openConnectedNoteUnlinkConfirm({
                        noteId:
                  button.dataset
                      .connectedNoteUnlink,

                        contextType:
                  button.dataset
                      .connectedNoteContextType
                  || '',

                        contextId:
                  button.dataset
                      .connectedNoteContextId
                  || '',

                        onUnlinked:
                  payload =>
                  {
                      if (
                          typeof onUnlinked
                      === 'function'
                      )
                      {
                          onUnlinked(
                              payload
                          );

                          return;
                      }

                      /*
                      Shared fallback for modules that use
                      connected Note rows but do not yet have
                      a viewport-preserving local renderer.
                    */
                      render();
                  }
                    });
                }
            );
        });
}

function renderNotesListView(
    list
)
{
    return `
        <div
          class="notes-list"
          role="list">

          ${list
                .map(
                    renderNoteListRow
                )
                .join('')}
        </div>
      `;
}

function renderNoteListRow(
    note
)
{
    const selected =
        note.id
          === state.selectedNoteId;

    const metadata =
        noteBrowserMetadata(
            note
        );

    return `
        <article
          class="notes-row ${
                selected ? 'active' : ''
            } ${notesBulkSelection.ids.has(note.id) ? 'bulk-selected' : ''}"
          role="listitem"
          data-note-id="${escapeHtml(
                note.id
            )}">

          <label class="checkbox-row notes-row-checkbox">
            <input type="checkbox" data-note-bulk="${escapeHtml(note.id)}" ${notesBulkSelection.ids.has(note.id) ? 'checked' : ''}
              aria-label="${escapeHtml(notesText('browser.selectNote', { title: noteDisplayTitle(note) }))}">
          </label>

          <button
            class="notes-row-open"
            type="button"
            data-note-row="${escapeHtml(
                note.id
            )}"
            ${
                selected
                    ? 'aria-current="true"'
                    : ''
            }>
            <span
              class="notes-row-title"
              data-user-content
              title="${escapeHtml(
                    noteDisplayTitle(note)
                )}">
              ${escapeHtml(
                    noteDisplayTitle(note)
                )}
            </span>

            ${noteExcerptMarkup(note, 180, 'notes-row-excerpt')}

            <span class="notes-row-footer">
              <span class="notes-row-collections">
                ${renderNoteBrowserCollectionChips(
                    note
                )}
              </span>

              <span
                class="notes-row-metadata"
                title="${escapeHtml(
                    metadata
                )}">
                ${escapeHtml(
                    metadata
                )}
              </span>
            </span>
          </button>

          <button
            class="notes-row-favorite ${
                note.favorite ? 'active' : ''
            }"
            type="button"
            data-note-favorite="${escapeHtml(
                note.id
            )}"
            aria-pressed="${note.favorite}"
            aria-label="${escapeHtml(notesText(
                note.favorite ? 'actions.unfavoriteNamed' : 'actions.favoriteNamed',
                { title: noteDisplayTitle(note) }
            ))}"
            title="${escapeHtml(notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite'))}">
            ${icon.star}
          </button>

          <button
            class="notes-row-menu"
            type="button"
            aria-haspopup="menu"
            data-note-menu="${escapeHtml(
                note.id
            )}"
            aria-label="${escapeHtml(notesText('actions.moreFor', { title: noteDisplayTitle(note) }))}">
            ${icon.more}
          </button>
        </article>
      `;
}

function renderNotesBrowserEmpty()
{
    if (
        state.notesSearch.trim()
    )
    {
        return `
          <div class="notes-empty">
            <div class="notes-empty-card">
              <h2>${escapeHtml(notesText('empty.noResults'))}</h2>

              <p>
                ${escapeHtml(notesText('empty.noResultsBody'))}
              </p>

              <button
                class="button secondary"
                type="button"
                id="notesClearSearch">
                ${escapeHtml(notesText('empty.clearSearch'))}
              </button>
            </div>
          </div>
        `;
    }

    const copy =
        state.notesView === 'archived'
            ? [
                notesText('empty.noArchived'),
                notesText('empty.noArchivedBody')
            ]
            : [
                notesText('empty.noNotes'),
                notesText('empty.noNotesBody')
            ];

    return `
        <div class="notes-empty">
          <div class="notes-empty-card">
            ${icon.note}
            <h2>${escapeHtml(copy[0])}</h2>
            <p>${escapeHtml(copy[1])}</p>
            ${state.notesView === 'archived' ? '' : `<button class="button primary" type="button" id="notesEmptyCreate">${icon.plus} ${escapeHtml(notesText('actions.addNote'))}</button>`}
          </div>
        </div>
      `;
}

function renderNotesRightPanel(
    note
)
{
    if (!note)
    {
        return '';
    }

    if (
        state.notesRightCollapsed
    )
    {
        return `
          <aside
            class="notes-right-rail"
            aria-label="${escapeHtml(notesText('editor.collapsedLabel'))}"
            data-i18n-migrated>
            <button
              class="notes-editor-restore"
              type="button"
              id="notesToggleRight"
              aria-expanded="false"
              aria-controls="notesRightPane"
              aria-label="${escapeHtml(notesText('editor.show'))}"
              title="${escapeHtml(notesText('editor.show'))}">
              ${icon.doublechevronSidebar}
            </button>
          </aside>
        `;
    }

    return `
        <div
          class="notes-resizer"
          id="notesResizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="${escapeHtml(notesText('browser.resize'))}"
          aria-valuemin="360"
          aria-valuemax="600"
          aria-valuenow="${Math.round(
                state.notesBrowserWidth
            || 440
            )}"
          tabindex="0">
        </div>

        <aside
          class="notes-right-pane"
          id="notesRightPane"
          aria-label="${escapeHtml(notesText('editor.label'))}">
          ${renderNoteEditorContent(
                note
            )}
        </aside>
      `;
}


function noteEditorSectionIsOpen(
    id
)
{
    return (
        state.notesEditorSections?.[
            id
        ] !== false
    );
}

function renderNoteEditorSection({
    id,
    title,
    meta = '',
    action = '',
    body
})
{
    return `
        <div
          class="notes-panel-section"
          data-note-editor-section="${escapeHtml(
                id
            )}">
          ${renderInspectorSection(
                id,
                title,
                meta,
                body,
                action,
                {
                    open:
                noteEditorSectionIsOpen(
                    id
                ),

                    toggleAttribute:
                'data-note-editor-section-toggle',

                    sectionId:
                `noteEditorSection-${
                    id
                }`,

                    inlineAction:
                Boolean(action),

                    alwaysShowAction:
                Boolean(action)
                }
            )}
        </div>
      `;
}

function renderNoteSummaryChips(
    note
)
{
    const NOTE_SUMMARY_CHIP_ORDER =
        Object.freeze([
            'people',
            'events',
            'photos',
            'files',
            'related',
            'places',
            'sources'
        ]);
    const items =
        noteEntityCountItems(
            note
        )
            .map(item => ({
                sectionKey:
              item.config.sectionKey,

                tone:
              item.config.chipTone,

                count:
              item.count,

                label:
              noteEntityText(item.type, 'count', { count: item.count })
            }));

    const relatedCount =
        new Set(
            note.relatedNoteIds || []
        ).size;

    if (relatedCount)
    {
        items.push({
            sectionKey:
            'related',

            tone:
            'notes',

            count:
            relatedCount,

            label:
            noteEntityText('related', 'count', { count: relatedCount })
        });
    }

    items.sort(
        (
            first,
            second
        ) =>
        {
            const firstIndex =
                NOTE_SUMMARY_CHIP_ORDER
                    .indexOf(
                        first.sectionKey
                    );

            const secondIndex =
                NOTE_SUMMARY_CHIP_ORDER
                    .indexOf(
                        second.sectionKey
                    );

            return (
                (
                    firstIndex === -1
                        ? NOTE_SUMMARY_CHIP_ORDER
                            .length
                        : firstIndex
                )
            -
            (
                secondIndex === -1
                    ? NOTE_SUMMARY_CHIP_ORDER
                        .length
                    : secondIndex
            )
            );
        }
    );

    if (!items.length)
    {
        return '';
    }

    return `
        <div
          class="notes-summary-chips app-chip-row"
          aria-label="${escapeHtml(notesText('editor.connections'))}">
          ${items
                .map(item => `
              <button
                class="
                  app-chip
                  app-chip--${escapeHtml(
                        item.tone
                    )}
                "
                type="button"
                data-note-summary-section="${escapeHtml(
                    item.sectionKey
                )}"
                aria-label="${escapeHtml(notesText('editor.showSection', { label: item.label }))}">
                ${escapeHtml(
                    item.label
                )}
              </button>
            `)
                .join('')}
        </div>
      `;
}

function noteBodyWordCount(
    note
)
{
    const body =
        String(
            note?.body || ''
        )
            .trim();

    return body
        ? body
            .split(/\s+/)
            .length
        : 0;
}

function formatNoteInfoDate(
    value
)
{
    const timestamp =
        Date.parse(
            value || ''
        );

    if (
        !Number.isFinite(
            timestamp
        )
    )
    {
        return notesText('dates.unknown');
    }

    return new Intl
        .DateTimeFormat(
            state.language === 'ru' ? 'ru-RU' : 'en-GB',
            {
                dateStyle:
              'medium',

                timeStyle:
              'short'
            }
        )
        .format(
            new Date(
                timestamp
            )
        );
}

function renderNoteEditorContent(
    note
)
{
    /*
        Do not derive visual order from the property
        order of NOTE_ENTITY_TYPES. The data registry
        and the editor layout serve different purposes.
      */
    const primaryLinkedSections =
        [
            'person',
            'event',
            'photo',
            'archiveFile'
        ]
            .map(type =>
                renderNoteLinkedEntitySection(
                    note,
                    type
                )
            )
            .join('');

    const secondaryLinkedSections =
        [
            'place',
            'source'
        ]
            .map(type =>
                renderNoteLinkedEntitySection(
                    note,
                    type
                )
            )
            .join('');

    return `
        <article class="notes-editor-card">
          <header class="notes-editor-header" data-i18n-migrated>
            <div class="notes-editor-topline">
              <div class="notes-editor-navigation">
                <button
                  class="notes-editor-back"
                  type="button"
                  id="notesBackToBrowser"
                  aria-label="${escapeHtml(notesText('editor.back'))}"
                  title="${escapeHtml(notesText('editor.back'))}">
                  ${icon.arrow}
                </button>

                <button
                  class="notes-editor-collapse"
                  type="button"
                  id="notesToggleRight"
                  aria-expanded="true"
                  aria-controls="notesRightPane"
                  aria-label="${escapeHtml(notesText('editor.collapse'))}"
                  title="${escapeHtml(notesText('editor.collapse'))}">
                  ${icon.doublechevronSidebar}
                </button>
              </div>

              <div class="notes-editor-actions">
                <span
                  class="notes-save-status ${
                        state.notesSaveStatus
                            .toLowerCase()
                    }"
                  id="notesSaveStatus"
                  role="status"
                  aria-live="polite">
                  ${escapeHtml(notesSaveStatusLabel(state.notesSaveStatus))}
                </span>

                <button
                  class="control-icon-button notes-icon-button ${
                        note.favorite
                            ? 'active'
                            : ''
                    }"
                  type="button"
                  id="notesFavoriteButton"
                  aria-pressed="${note.favorite}"
                  aria-label="${escapeHtml(notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite'))}"
                  title="${escapeHtml(notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite'))}">
                  ${icon.star}
                </button>

                <button
                  class="control-icon-button notes-icon-button"
                  type="button"
                  id="notesEditorMenuButton"
                  aria-haspopup="menu"
                  aria-label="${escapeHtml(notesText('editor.moreActions'))}"
                  title="${escapeHtml(notesText('editor.moreActions'))}">
                  ${icon.more}
                </button>
              </div>
            </div>

            <input
              class="notes-title-input"
              id="notesTitleInput"
              data-user-content
              value="${escapeHtml(
                    localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
                )}"
              placeholder="${escapeHtml(notesText('untitledNote'))}"
              aria-label="${escapeHtml(notesText('editor.title'))}">

            ${renderNoteSummaryChips(
                note
            )}
          </header>

          <div class="notes-editor-body">
            <div class="notes-editor-writing">
              <div class="notes-rich-editor-shell" data-i18n-migrated>
                <span
                  class="notes-rich-editor-label"
                  id="notesBodyLabel">
                  ${escapeHtml(notesText('editor.body'))}
                </span>

                ${renderRichTextToolbar({
                    id:
                    'notesRichTextToolbar',

                    ariaLabel:
                    notesText('editor.formatting'),
                    historyControls: true
                })}

                <div
                  id="notesRichTextEditor"
                  aria-labelledby="notesBodyLabel">
                </div>

                <textarea
                  class="notes-body-input"
                  id="notesBodyInput"
                  data-source-value="${escapeHtml(note.body)}"
                  data-user-content
                  aria-label="${escapeHtml(notesText('editor.body'))}"
                  placeholder="${escapeHtml(notesText('editor.bodyPlaceholder'))}"
                  hidden>${escapeHtml(
                        localizedNoteBodyText(note.body, note.projectId, note)
                    )}</textarea>
              </div>
            </div>

            <div class="notes-editor-sections" data-i18n-migrated>
              ${renderNoteCollectionsSection(
                    note
                )}

              ${renderNoteChecklistSection(
                    note
                )}

              ${primaryLinkedSections}

              ${renderNoteRelatedSection(
                    note
                )}

              ${secondaryLinkedSections}

              ${renderNoteInfoSection(
                    note
                )}
            </div>
          </div>
        </article>
      `;
}

function renderNoteCollectionsSection(
    note
)
{
    const collections =
        getCollectionsForNote(
            note.id,
            {
                projectId:
              note.projectId
            }
        );

    const rows =
        collections.length
            ? `
            <div class="notes-collection-assignment-list">
              ${collections
                    .map(collection => `
                  <div class="notes-collection-assignment">
                    ${icon.folder}

                    <span
                      class="notes-collection-assignment-name"
                      data-user-content
                      title="${escapeHtml(
                            noteCollectionDisplayName(collection)
                        )}">
                      ${escapeHtml(
                            noteCollectionDisplayName(collection)
                        )}
                    </span>

                    <button
                      class="notes-collection-remove"
                      type="button"
                      data-note-remove-collection="${escapeHtml(
                            collection.id
                        )}"
                      aria-label="${escapeHtml(notesText('collections.removeNamed', {
                            name: noteCollectionDisplayName(collection)
                        }))}"
                      title="${escapeHtml(notesText('collections.remove'))}">
                      ${icon.close}
                    </button>
                  </div>
                `)
                    .join('')}
            </div>
          `
            : `
            <span class="notes-section-empty">
              ${escapeHtml(notesText('collections.emptyNote'))}
            </span>
          `;

    return renderNoteEditorSection({
        id:
          'collections',

        title:
          notesText('nav.collections'),

        meta:
          notesText('collections.count', { count: collections.length }),

        action: `
          <button
            class="panel-action"
            type="button"
            id="notesManageCollections"
            aria-label="${escapeHtml(notesText('collections.addTo'))}">
            <span class="panel-button-label">
              <span class="panel-button-icon" aria-hidden="true">${icon.plus}</span>
              <span class="panel-button-text notes-collection-add-full">${escapeHtml(notesText('collections.addTo'))}</span>
              <span class="panel-button-text notes-collection-add-short">${escapeHtml(notesText('actions.addShort'))}</span>
            </span>
          </button>
        `,

        body:
          rows
    });
}


function renderNoteChecklistSection(
    note
)
{
    const items =
        note.checklist || [];

    const completed =
        items.filter(
            item => item.done
        ).length;

    const rows =
        items.length
            ? `
            <div class="notes-checklist-list">
              ${items
                    .map(item => `
                  <div
                    class="notes-checklist-row ${
                        item.done
                            ? 'done'
                            : ''
                    }">
                    <input
                      type="checkbox"
                      data-note-checklist-toggle="${escapeHtml(
                            item.id
                        )}"
                      aria-label="${escapeHtml(notesText('checklist.complete', {
                            text: noteChecklistItemDisplayText(note, item)
                        }))}"
                      ${
                            item.done
                                ? 'checked'
                                : ''
                        }>

                    <input
                      class="notes-checklist-text"
                      type="text"
                      maxlength="240"
                      data-note-checklist-text="${escapeHtml(
                            item.id
                        )}"
                      data-user-content
                      value="${escapeHtml(
                            noteChecklistItemDisplayText(note, item)
                        )}"
                      aria-label="${escapeHtml(notesText('checklist.item'))}">

                    <button
                      class="notes-checklist-delete"
                      type="button"
                      data-note-checklist-delete="${escapeHtml(
                            item.id
                        )}"
                      aria-label="${escapeHtml(notesText('checklist.delete'))}"
                      title="${escapeHtml(notesText('checklist.delete'))}">
                      ${icon.trash}
                    </button>
                  </div>
                `)
                    .join('')}
            </div>
          `
            : `
            <span class="notes-section-empty">
              ${escapeHtml(notesText('checklist.empty'))}
            </span>
          `;

    return renderNoteEditorSection({
        id:
          'checklist',

        title:
          notesText('checklist.title'),

        meta:
          items.length
              ? notesText('checklist.progress', { completed, count: items.length })
              : notesText('checklist.noItems'),

        action: `
          <button
            class="panel-action"
            type="button"
            id="notesAddChecklistItem">
            ${renderPanelButtonLabel(
                icon.plus,
                notesText('checklist.add')
            )}
          </button>
        `,

        body:
          rows
    });
}

function eventRelationItemModel(
    event
)
{
    if (!event)
    {
        return null;
    }

    const owner =
        placeInspectorEventOwnerIds(
            event
        )
            .map(personId =>
                getPerson(
                    personId
                )
            )
            .find(person =>
                person
            && !person.deleted
            && (
                !event.projectId
              || person.projectId
                === event.projectId
            )
            );

    /*
        Events without a valid owner cannot use
        the Notes event-row presentation.
      */
    if (!owner)
    {
        return null;
    }

    const ownerName =
        peopleDisplayPersonName(owner)
        || noteEntityText('person', 'unnamed');

    const presentation =
        placeInspectorEventPresentation(
            event,
            owner.id
        );

    const eventTitle =
        presentation.title
        || placeInspectorEventLabel(
            event
        )
        || noteEntityText('event', 'contextLabel');

    const eventDate =
        presentation.date
        || notesText('events.dateUnknown');

    const eventPlace =
        peopleDisplayPlaceEvent('event', event, 'placeText', event.placeId, event.placeText);

    const datePlaceLabel =
        [
            eventDate,
            eventPlace
        ]
            .filter(Boolean)
            .join(' · ');

    const relatedPeople =
        placeInspectorEventRelatedPeople(
            event,
            owner.id
        );

    let relationshipLabel =
        '';

    if (
        event.type
          === 'childBirth'
    )
    {
        relationshipLabel =
            presentation.relationship
          || '';
    }
    else if (
        relatedPeople.length === 1
    )
    {
        relationshipLabel =
            notesText('events.with', {
                name: peopleDisplayPersonName(relatedPeople[0])
                    || notesText('events.anotherPerson')
            });
    }
    else if (
        relatedPeople.length > 1
    )
    {
        relationshipLabel =
            notesText('events.withMore', {
                name: peopleDisplayPersonName(relatedPeople[0])
                    || notesText('events.anotherPerson'),
                count: relatedPeople.length - 1
            });
    }
    else
    {
        relationshipLabel =
            presentation.relationship
          || '';
    }

    return {
        owner,
        ownerName,
        eventTitle,
        datePlaceLabel,
        relationshipLabel
    };
}

function renderEventRelationItem({
    event,
    openAttributes =
        '',
    removeAttributes =
        '',
    removeContextLabel =
        'item',
    readOnly =
        false
} = {})
{
    const model =
        eventRelationItemModel(
            event
        );

    if (!model)
    {
        return '';
    }

    const {
        owner,
        ownerName,
        eventTitle,
        datePlaceLabel,
        relationshipLabel
    } = model;

    const content = `
        <span
          class="
            notes-event-avatar
          "
          aria-hidden="true">

          ${renderPersonAvatar(
                owner,
                'small-avatar notes-event-owner-avatar',
                {
                    element:
                'span',

                    attrs:
                'aria-hidden="true"'
                }
            )}

          <span
            class="
              notes-event-avatar-badge
            ">

            ${timelineEventIcon(
                event
            )}
          </span>
        </span>

        <span
          class="
            notes-event-copy
          ">

          <span
            class="
              notes-event-owner
            "
            data-user-content>

            ${escapeHtml(
                ownerName
            )}
          </span>

          <strong
            class="
              notes-event-title
            "
            data-i18n-legacy>

            ${escapeHtml(
                eventTitle
            )}
          </strong>

          <span
            class="
              notes-event-date-place
            ">

            ${escapeHtml(
                datePlaceLabel
            )}
          </span>

          ${
                relationshipLabel
                    ? `
                <span
                  class="
                    notes-event-relationship
                  "
                  data-i18n-legacy>

                  ${escapeHtml(
                        relationshipLabel
                    )}
                </span>
              `
                    : ''
            }
        </span>
      `;

    return `
        <div
          class="
            relation-row
            notes-event-item
          "
          data-i18n-migrated>

          ${
                readOnly
                    ? `
                <div
                  class="
                    relation-row-main
                    notes-event-main
                  ">

                  ${content}
                </div>
              `
                    : `
                <button
                  class="
                    relation-row-main
                    notes-event-main
                  "
                  type="button"
                  ${openAttributes}
                  aria-label="${escapeHtml(notesText('events.openFor', { title: eventTitle, name: ownerName }))}">

                  ${content}
                </button>
              `
            }

          ${
                !readOnly
            && removeAttributes
                    ? `
                <div
                  class="
                    relation-actions
                  ">

                  <button
                    class="
                      relation-action-button
                      danger
                    "
                    type="button"
                    ${removeAttributes}
                    aria-label="${escapeHtml(notesText('actions.unlinkNamed', { name: eventTitle }))}"
                    title="${escapeHtml(notesText('actions.unlink'))}">

                    ${icon.unlink}
                  </button>
                </div>
              `
                    : ''
            }
        </div>
      `;
}

// Wraps markup from an owner that still depends on the legacy DOM translator.
function notesLegacyIsland(markup)
{
    return `<div class="notes-legacy-island" data-i18n-legacy>${markup}</div>`;
}

function renderNoteLinkedRecordRows(
    type,
    config,
    records,
    noteId =
        ''
)
{
    if (type === 'person')
    {
        return `
          <div
            class="
              relationship-list
              notes-people-list
            ">
            ${records
                .map(person =>
                {
                    const name =
                        peopleDisplayPersonName(person)
                  || noteEntityText('person', 'unnamed');

                    return `
                  <div class="relation-row">
                    <button
                      class="relation-row-main"
                      type="button"
                      data-note-linked-open
                      data-note-linked-type="person"
                      data-note-linked-id="${escapeHtml(
                            person.id
                        )}"
                      aria-label="${escapeHtml(notesText('linked.openProfile', { name }))}">

                      ${renderPersonAvatar(
                            person,
                            'small-avatar',
                            {
                                element: 'span'
                            }
                        )}

                      <span class="relation-row-copy">
                        <strong data-user-content>
                          ${escapeHtml(
                                name
                            )}
                        </strong>

                        <span>
                          ${escapeHtml(
                                albumPhotoPersonDates(
                                    person
                                )
                            )}
                        </span>
                      </span>
                    </button>

                    <div class="relation-actions">
                      <button
                        class="
                          relation-action-button
                          danger
                        "
                        type="button"
                        data-note-linked-remove
                        data-note-linked-type="person"
                        data-note-linked-id="${escapeHtml(
                            person.id
                        )}"
                        aria-label="${escapeHtml(notesText('actions.unlinkNamed', { name }))}"
                        title="${escapeHtml(notesText('actions.unlink'))}">

                        ${icon.unlink}
                      </button>
                    </div>
                  </div>
                `;
                })
                .join('')}
          </div>
        `;
    }

    if (type === 'place')
    {
        return `
          <div
            class="
              relationship-list
              notes-place-list
            ">

            ${records
                .map(place =>
                {
                    const displayPlace = { ...place, name: placeLocalizedDisplayText(place) };

                    const primaryName =
                        placePrimaryName(
                            displayPlace
                        )
                  || noteEntityText('place', 'unnamed');

                    const secondaryName =
                        placeSecondaryName(
                            displayPlace
                        );

                    return `
                  <div
                    class="
                      relation-row
                      notes-place-item
                    ">

                    <button
                      class="
                        relation-row-main
                        notes-place-main
                      "
                      type="button"
                      data-note-linked-open
                      data-note-linked-type="place"
                      data-note-linked-id="${escapeHtml(
                            place.id
                        )}"
                      aria-label="${escapeHtml(notesText('linked.openPlace', { name: primaryName }))}">

                      <span
                        class="notes-place-icon"
                        aria-hidden="true">

                        ${icon.mapPin}
                      </span>

                      <span class="notes-place-copy">

                        <strong data-user-content>
                          ${escapeHtml(
                                primaryName
                            )}
                        </strong>

                        ${secondaryName
                            ? `<span class="notes-place-secondary" data-user-content>${escapeHtml(secondaryName)}</span>`
                            : `<span class="notes-place-secondary">${escapeHtml(notesText('linked.noBroaderPlace'))}</span>`}

                      </span>
                    </button>

                    <div class="relation-actions">
                      <button
                        class="
                          relation-action-button
                          danger
                        "
                        type="button"
                        data-note-linked-remove
                        data-note-linked-type="place"
                        data-note-linked-id="${escapeHtml(
                            place.id
                        )}"
                        aria-label="${escapeHtml(notesText('actions.unlinkNamed', { name: primaryName }))}"
                        title="${escapeHtml(notesText('actions.unlink'))}">

                        ${icon.unlink}
                      </button>
                    </div>
                  </div>
                `;
                })
                .join('')}
          </div>
        `;
    }

    if (
        type === 'event'
    )
    {
        return `
          <div
            class="
              relationship-list
              notes-event-list
            ">

            ${records
                .map(event =>
                    renderEventRelationItem({
                        event,

                        openAttributes:
                    `
                      data-note-linked-open
                      data-note-linked-type="event"
                      data-note-linked-id="${escapeHtml(
                            event.id
                        )}"
                    `,

                        removeAttributes:
                    `
                      data-note-linked-remove
                      data-note-linked-type="event"
                      data-note-linked-id="${escapeHtml(
                            event.id
                        )}"
                    `,

                        removeContextLabel:
                    'note'
                    })
                )
                .join('')}
          </div>
        `;
    }

    // Archive-owned connected lists still use the legacy translator (#671).
    if (
        type === 'archiveFile'
    )
    {
        return notesLegacyIsland(renderConnectedFileList({
            files:
            records,

            limit: RIGHT_SIDEBAR_LIMITS.files,

            contextType:
            'note',

            contextId:
            noteId,

            emptyText:
            noteEntityText('archiveFile', 'empty')
        }));
    }

    if (
        type === 'source'
    )
    {
        const note =
            getNote(
                noteId,
                {
                    includeArchived:
                true
                }
            );

        return notesLegacyIsland(renderConnectedSourceList({
            targetType:
            'note',

            targetId:
            noteId,

            projectId:
            note?.projectId
            || records[0]?.projectId
            || currentProjectId(),

            sources:
            records,

            limit:
            RIGHT_SIDEBAR_LIMITS.sources,

            emptyText:
            noteEntityText('source', 'empty')
        }));
    }

    return `
        <div class="notes-linked-list">
          ${records
                .map(record => `
              <div class="notes-linked-row">
                <button
                  class="notes-linked-main"
                  type="button"
                  data-note-linked-open
                  data-note-linked-type="${escapeHtml(
                        type
                    )}"
                  data-note-linked-id="${escapeHtml(
                        record.id
                    )}">

                  <strong data-user-content>
                    ${escapeHtml(
                        noteEntityLabel(
                            type,
                            record
                        )
                    )}
                  </strong>

                  <span data-user-content>
                    ${escapeHtml(
                        noteEntityMeta(
                            type,
                            record
                        )
                    )}
                  </span>
                </button>

                <div class="notes-linked-actions">
                  <button
                    class="
                      notes-linked-action
                      danger
                    "
                    type="button"
                    data-note-linked-remove
                    data-note-linked-type="${escapeHtml(
                        type
                    )}"
                    data-note-linked-id="${escapeHtml(
                        record.id
                    )}"
                    aria-label="${escapeHtml(noteEntityText(type, 'removeLink'))}"
                    title="${escapeHtml(notesText('linked.removeLink'))}">

                    ${icon.close}
                  </button>
                </div>
              </div>
            `)
                .join('')}
        </div>
      `;
}

function renderNoteLinkedPhotoGrid(
    records
)
{
    return `
        <div
          class="
            connected-photo-grid
            notes-linked-photo-grid
          ">

          ${records
                .map(photo =>
                {
                    const label =
                        noteEntityLabel(
                            'photo',
                            photo
                        );

                    return `
                <div class="person-connected-photo-item">
                  <button
                    class="connected-photo-button"
                    type="button"
                    data-note-linked-open
                    data-note-linked-type="photo"
                    data-note-linked-id="${escapeHtml(
                        photo.id
                    )}"
                    title="${escapeHtml(
                        label
                    )}"
                    aria-label="${escapeHtml(notesText('linked.openPhoto', { name: label }))}">

                    ${renderPhotoThumbnail(
                        photo,
                        {
                            label
                        }
                    )}
                  </button>

                  <button
                    class="connected-photo-unlink"
                    type="button"
                    data-note-linked-remove
                    data-note-linked-type="photo"
                    data-note-linked-id="${escapeHtml(
                        photo.id
                    )}"
                    aria-label="${escapeHtml(notesText('actions.unlinkNamed', { name: label }))}"
                    title="${escapeHtml(notesText('actions.unlink'))}">

                    ${icon.unlink}
                  </button>
                </div>
              `;
                })
                .join('')}
        </div>
      `;
}

function renderNoteLinkedEntitySection(
    note,
    type
)
{
    const config =
        getNoteEntityConfig(
            type
        );

    if (!config)
    {
        return '';
    }

    const records =
        noteEntityRecordsForNote(
            note,
            type
        );

    const countLabel =
        noteEntityText(type, 'count', { count: records.length });

    const rows =
        type === 'source'
            ? notesLegacyIsland(renderConnectedSourceList({
                targetType:
                'note',

                targetId:
                note.id,

                projectId:
                note.projectId,

                sources:
                records,

                limit: RIGHT_SIDEBAR_LIMITS.sources,

                emptyText:
                noteEntityText('source', 'empty')
            }))
            : records.length
                ? (
                    type === 'photo'
                        ? renderNoteLinkedPhotoGrid(
                            records
                        )
                        : renderNoteLinkedRecordRows(
                            type,
                            config,
                            records,
                            note.id
                        )
                )
                : `
              <span class="notes-section-empty">
                ${escapeHtml(noteEntityText(type, 'empty'))}
              </span>
            `;

    return renderNoteEditorSection({
        id:
          config.sectionKey,

        title:
          noteEntityText(type, 'title'),

        meta:
          countLabel,

        action: `
          <button
            class="panel-action"
            type="button"
            data-note-manage-links="${escapeHtml(
                type
            )}">

            ${renderPanelButtonLabel(
                icon.plus,
                noteEntityText(type, 'add')
            )}
          </button>
        `,

        body:
          rows
    });
}

function renderRelatedNoteIcon(
    className = ''
)
{
    return `
        <span
          class="notes-related-icon ${escapeHtml(
                className
            )}"
          aria-hidden="true">

          <span class="notes-related-icon-document">
            ${icon.note}
          </span>

          <span class="notes-related-icon-link">
            ${icon.link}
          </span>
        </span>
      `;
}

function renderRelatedNoteRelationItem({
    note,
    openAttributes =
        '',
    removeAttributes =
        '',
    removeContextLabel =
        'item',
    readOnly =
        false
} = {})
{
    if (!note)
    {
        return '';
    }

    const title =
        noteDisplayTitle(note);
    const metadata =
        relatedNotePermanentMetadata(
            note
        );

    const content = `
        ${renderRelatedNoteIcon()}

        <span
          class="
            notes-related-copy
          ">

          <span
            class="
              notes-related-title-line
            ">

            <strong
              class="
                notes-related-title
              "
              data-user-content
              title="${escapeHtml(title)}">

              ${escapeHtml(
                    title
                )}
            </strong>

            ${
                note.archived
                    ? `
                  <span
                    class="
                      notes-related-archived-badge
                    ">

                    ${escapeHtml(notesText('related.archivedBadge'))}
                  </span>
                `
                    : ''
            }
          </span>

          ${noteExcerptMarkup(note, 120, 'notes-related-excerpt')}

          <span
            class="
              notes-related-meta
            "
            title="${escapeHtml(metadata)}">

            ${escapeHtml(
                metadata
            )}
          </span>
        </span>
      `;

    return `
        <div
          class="
            relation-row
            notes-related-item
          "
          data-i18n-migrated>

          ${
                readOnly
                    ? `
                <div
                  class="
                    relation-row-main
                    notes-related-main
                  ">

                  ${content}
                </div>
              `
                    : `
                <button
                  class="
                    relation-row-main
                    notes-related-main
                  "
                  type="button"
                  ${openAttributes}
                  aria-label="${escapeHtml(notesText('related.open', { title }))}">

                  ${content}
                </button>
              `
            }

          ${
                !readOnly
            && removeAttributes
                    ? `
                <div
                  class="
                    relation-actions
                  ">

                  <button
                    class="
                      relation-action-button
                      danger
                    "
                    type="button"
                    ${removeAttributes}
                    aria-label="${escapeHtml(notesText('actions.unlinkNamed', { name: title }))}"
                    title="${escapeHtml(notesText('actions.unlink'))}">

                    ${icon.unlink}
                  </button>
                </div>
              `
                    : ''
            }
        </div>
      `;
}

function relatedNotePermanentMetadata(
    note
)
{
    return formatConnectedNoteMetadata(note);
}

function renderNoteRelatedSection(
    note
)
{
    const related =
        getRelatedNotes(
            note.id,
            {
                projectId:
              note.projectId,

                includeArchived:
              true
            }
        )
            .slice()
            .sort((first, second) =>
                Number(Boolean(first.archived))
            - Number(Boolean(second.archived))
            || String(first.title || '')
                .localeCompare(
                    String(second.title || '')
                )
            );

    const rows =
        related.length
            ? `
            <div
              class="
                relationship-list
                notes-related-list
              ">
              ${related
                    .slice(0, RIGHT_SIDEBAR_LIMITS.notes)
                    .map(item =>
                        renderRelatedNoteRelationItem({
                            note:
                      item,

                            openAttributes:
                      `
                        data-note-related-open="${escapeHtml(
                            item.id
                        )}"
                      `,

                            removeAttributes:
                      `
                        data-note-related-remove="${escapeHtml(
                            item.id
                        )}"
                      `,

                            removeContextLabel:
                      'note'
                        })
                    )
                    .join('')}
            </div>
          `
            : `
            <span class="notes-section-empty">
              ${escapeHtml(notesText('related.empty'))}
            </span>
          `;

    return renderNoteEditorSection({
        id:
          'related',

        title:
          notesText('related.title'),

        meta:
          noteEntityText('related', 'count', { count: related.length }),

        action: `
          <button
            class="panel-action"
            type="button"
            id="notesManageRelated">

            ${renderPanelButtonLabel(
                icon.plus,
                notesText('actions.addNote')
            )}
          </button>
        `,

        body:
          rows
    });
}

function renderNoteInfoSection(
    note
)
{
    const body =
        String(
            note.body || ''
        );

    return renderNoteEditorSection({
        id:
          'info',

        title:
          notesText('info.title'),

        body: `
          <div class="notes-info-grid">
            <div class="notes-info-row">
              <span>${escapeHtml(notesText('info.created'))}</span>
              <strong>
                ${escapeHtml(
                    formatNoteInfoDate(
                        note.createdAt
                    )
                )}
              </strong>
            </div>

            <div class="notes-info-row">
              <span>${escapeHtml(notesText('info.updated'))}</span>
              <strong>
                ${escapeHtml(
                    formatNoteInfoDate(
                        note.updatedAt
                    )
                )}
              </strong>
            </div>

            <div class="notes-info-row">
              <span>${escapeHtml(notesText('info.words'))}</span>
              <strong>
                ${noteBodyWordCount(
                    note
                )}
              </strong>
            </div>

            <div class="notes-info-row">
              <span>${escapeHtml(notesText('info.characters'))}</span>
              <strong>
                ${body.length}
              </strong>
            </div>
          </div>
        `
    });
}

