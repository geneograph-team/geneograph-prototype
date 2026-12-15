let notesEditorScrollMemory = null;
let notesBrowserScrollMemory = null;
let notesCollectionRowsObserver = null;

// Only a run of rows around the visible part of a long list is in the page (#919).
// `pitch` is the estimated height of one row with its gap, measured once per list width so that
// a saved scroll position leads back to the same notes. `keepStart` is set while a render is about
// to get its scroll position back.
const NOTES_LIST_WINDOW = 100;
const NOTES_LIST_MARGIN = 20;
const notesListWindow = { notes: [], start: 0, end: 0, pitch: 165, width: 0, keepStart: false };

function renderNotes(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Notes')) return renderNotesWithDiagnosticsBody(...args);
    return appPerf.run('Notes', 'render', () => renderNotesWithDiagnosticsBody(...args));
}

function renderNotesWithDiagnosticsBody()
{
    discardUntouchedNewNote();
    appNavigationObserve();
    releaseNotesList();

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

    const note =
        selectedNote();
    const selected =
        note || selectedNotesBiography();

    const editorOpen =
        Boolean(
            selected
          && !state.notesRightCollapsed
        );

    state.notesSaveStatus = notesSaveStatusFor(editorOpen ? note : null);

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

    const reused = replaceNotesMarkup(markup, editorOpen ? note : null);
    bindNotesControls();
    observeNotesCollectionRows();
    if (!notesListWindow.keepStart) syncNotesListWindow();

    if (editorOpen && note && !reused)
    {
        initializeNotesRichTextEditor(
            note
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
>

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
>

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
    const filterCount =
        notesFilterCount();

    return `
        <section
          class="notes-browser-pane${notesBulkSelection.ids.size ? ' has-bulk-selection' : ''}"
          aria-label="${escapeHtml(notesText('browser.label'))}">

          <header class="notes-browser-header">
            ${renderNotesContextFilterBar()}

            <div class="notes-toolbar-line module-toolbar">
              ${renderModuleSearchToggle({ inputId: 'notesSearch', label: notesText('browser.search'), hasQuery: Boolean(state.notesSearch?.trim()) })}
              <label
                class="app-search-field"
                aria-label="${escapeHtml(notesText('browser.search'))}">
                ${icon.search}
                <input
                  id="notesSearch"
                  type="search"
                  placeholder="${escapeHtml(notesText('browser.searchPlaceholder'))}"
                  value="${escapeHtml(state.notesSearch)}">
              </label>
              ${renderModuleSearchClose()}
              ${renderModuleFilterButton({
                    id: 'notesFilterButton',
                    count: filterCount,
                    ariaLabel: notesText('filters.button'),
                    activeAriaLabel: notesText('filters.buttonActive', { count: filterCount }),
                    haspopup: 'menu',
                    className: 'notes-filter-button'
                })}
              ${renderAppSortControl({
                    id: 'notesSort',
                    field: state.notesSort,
                    direction: state.notesSortDirection,
                    ariaLabel: notesText('browser.sort'),
                    options: APP_SORT_OPTIONS.notes
                })}
              <div class="module-toolbar-actions">
                <button class="button primary module-toolbar-primary" type="button" id="notesNewNoteButton" aria-label="${escapeHtml(notesText('actions.addNote'))}" title="${escapeHtml(notesText('actions.addNote'))}">
                  ${icon.plus}
                  <span class="module-toolbar-label">${escapeHtml(notesText('actions.addNote'))}</span>
                </button>
              </div>
            </div>

            ${renderNotesBulkBar()}
            ${renderNotesActiveFilters()}
          </header>

          <div class="notes-browser-scroll">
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

function releaseNotesList()
{
    notesCollectionRowsObserver?.disconnect();
    notesCollectionRowsObserver = null;
    notesListWindow.notes = [];
}

function observeNotesCollectionRows()
{
    const list = main.querySelector('.notes-list');
    if (!list) return;

    const observer = new ResizeObserver(entries =>
    {
        entries.forEach(({ target }) =>
        {
            if (target !== list) fitNotesCollectionRow(target);
        });
        // A new width can change row heights or which pane scrolls.
        syncNotesListWindow();
    });
    notesCollectionRowsObserver = observer;
    observer.observe(list);
    [...list.children].forEach(observeNotesCollectionRow);
    document.fonts.ready.then(() =>
    {
        if (notesCollectionRowsObserver === observer)
            list.querySelectorAll(NOTES_FITTED_COLLECTIONS).forEach(fitNotesCollectionRow);
    });
}

const NOTES_FITTED_COLLECTIONS = '.notes-row-collections:has([data-notes-collection-overflow])';

function observeNotesCollectionRow(row)
{
    const collections = row.querySelector(NOTES_FITTED_COLLECTIONS);
    if (collections) notesCollectionRowsObserver?.observe(collections);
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
    recordType: 'notes',
    personIds: Object.freeze([]),
    placeIds: Object.freeze([]),
    sourceId: '',
    collectionIds: Object.freeze([]),
    connections: Object.freeze([])
});

// Each Connections choice keeps notes that have at least one record of that kind.
const NOTES_CONNECTION_FIELDS = Object.freeze({
    hasNotes: 'relatedNoteIds',
    hasPhotos: 'linkedPhotoIds',
    hasFiles: 'linkedArchiveFileIds',
    hasEvents: 'linkedEventIds'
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
            i18nLanguage()
        ));
}

// Labels resolve at render time so the schema follows the current language.
const notesFilterField = (definition, placeholder = '', section = '') =>
    Object.freeze(Object.defineProperties({ ...definition },
        sharedFilterTextGetters(notesText, { label: definition.key, placeholder, section })));

function notesCollectionFilterOptions()
{
    return getProjectNoteCollections(currentProjectId())
        .map(collection => ({ value: collection.id, label: noteCollectionDisplayName(collection), keywords: [collection.name] }))
        .sort((left, right) => left.label.localeCompare(right.label, i18nLanguage()));
}

const notesNoCollectionOption = () => ({ value: 'none', label: notesText('filters.fields.noCollections'), uiText: true });

// Record type, then sections: Linked records and Organisation.
const notesFilterSchema = Object.freeze([
    notesFilterField({ key: 'recordType', control: 'select', multiple: false, layout: 'full', defaultValue: 'notes', translateOptions: true,
        getOptions: () => ['notes', 'biographies', 'all']
            .map(value => ({ value, label: notesText(`filters.recordTypes.${value}`) })) }),
    notesFilterField({ key: 'personIds', control: 'combobox', multiple: true, personSearch: true,
        searchOnly: true, getOptions: () => notesFilterEntityOptions('person') }, 'searchPeople', 'sectionLinked'),
    notesFilterField({ key: 'placeIds', control: 'combobox', multiple: true,
        searchOnly: true, getOptions: () => notesFilterEntityOptions('place') }, 'searchPlaces', 'sectionLinked'),
    notesFilterField({ key: 'sourceId', control: 'combobox', multiple: false, layout: 'full',
        defaultValue: '', searchOnly: true, getOptions: connectedSourceFilterOptions }, 'searchSources', 'sectionLinked'),
    notesFilterField({ key: 'collectionIds', control: 'combobox', multiple: true, layout: 'full',
        searchOnly: true, getPinnedOptions: () => [notesNoCollectionOption()],
        getOptions: () => [notesNoCollectionOption(), ...notesCollectionFilterOptions()] }, 'searchCollections', 'sectionOrganisation'),
    notesFilterField({ key: 'connections', control: 'pills', multiple: true, layout: 'full',
        getOptions: () => Object.keys(NOTES_CONNECTION_FIELDS)
            .map(value => ({ value, label: notesText(`filters.fields.${value}`), uiText: true })) }, '', 'sectionOrganisation')
]);

function notesFiltersWithDefaults(filters = state.notesFilters)
{
    return cloneSharedFilterValues(notesFilterSchema, { ...defaultNotesFilters, ...(filters || {}) });
}

const notesAnyOf = (selected, values) => !selected.length || (values || []).some(value => selected.includes(value));

// Each field narrows the list; a multiple field matches any of its values.
function noteMatchesNotesFilters(note, filters, projectId)
{
    if (filters.recordType === 'biographies') return false;
    if (!notesAnyOf(filters.personIds, note.linkedPersonIds)) return false;
    if (!notesAnyOf(filters.placeIds, note.linkedPlaceIds)) return false;
    const collectionIds = note.collectionIds || [];
    if (filters.collectionIds.length && !filters.collectionIds.some(id =>
        id === 'none' ? !collectionIds.length : collectionIds.includes(id))) return false;
    if (filters.sourceId && !sourceIdsForTarget('note', note.id, projectId).includes(filters.sourceId)) return false;

    return filters.connections.every(key => (note[NOTES_CONNECTION_FIELDS[key]] || []).length);
}

function notesFilterCount()
{
    return notesActiveFilterDescriptors().length;
}

// One chip per active value; a multiple field gives one chip per chosen record.
function notesActiveFilterDescriptors()
{
    const filters = notesFiltersWithDefaults();
    return notesFilterSchema
        .filter(definition => sharedFilterValueIsActive(definition, filters[definition.key]))
        .flatMap(definition =>
        {
            const values = definition.multiple ? filters[definition.key] : [filters[definition.key]];
            const options = sharedFilterOptions(definition);
            return values.map(value =>
            {
                const option = options.find(item => item.value === value);
                return { key: definition.key, value, authored: Boolean(option && !option.uiText && !definition.translateOptions),
                    label: option ? sharedFilterOptionDisplayLabel(definition, option) : definition.label };
            });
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
                data-clear-notes-filter-value="${escapeHtml(filter.value)}"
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

function openNotesFilterModal(anchor)
{
    closeMenu();
    openSharedFilterModal({
        id: 'notesFilterModal',
        title: notesText('filters.button'),
        intro: notesText('filters.popoverHint'),
        schema: notesFilterSchema,
        values: notesFiltersWithDefaults(),
        prefix: 'notes-modal-filter',
        className: 'notes-filter-modal',
        anchor,
        onApply: filters =>
        {
            state.notesFilters = notesFiltersWithDefaults(filters);
            renderNotes();
        }
    });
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
        <div class="relationship-list notes-related-list connected-note-list">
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
            notesText('toasts.noteNotFound')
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
            notesText('toasts.noLongerLinked')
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
            notesText('toasts.linkedRecordNotFound')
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
>

          <div class="modal-header">
            <div>
              <h2 id="connectedNoteUnlinkTitle">
                ${escapeHtml(i18nT('common:links.removeTitle'))}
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
              ${escapeHtml(i18nT('common:links.remove'))}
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
                        notesText('toasts.unlinkFailed')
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
                    notesText('toasts.linkRemoved')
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
                    // Preview in place (#738); Open in Notes keeps the note's context.
                    const context = { type: button.dataset.connectedNoteContextType || '', id: button.dataset.connectedNoteContextId || '' };
                    openRecordPreviewFromList({
                        kind: 'notes', button, selector: '[data-connected-note-id]', idOf: row => row.dataset.connectedNoteId,
                        open: id => openCentralNoteFromContext(id, context),
                        unlinkSelector: id => `[data-connected-note-unlink="${id}"]`
                    });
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
    const view = notesListWindow;
    view.notes = list;
    view.start = view.keepStart
        ? Math.max(0, Math.min(view.start, list.length - NOTES_LIST_WINDOW))
        : 0;
    view.end = Math.min(list.length, view.start + NOTES_LIST_WINDOW);

    return `
        <div
          class="notes-list"
          role="list"
          style="padding-block: ${view.start * view.pitch}px ${(list.length - view.end) * view.pitch}px">
          ${renderNotesListRows(view.start, view.end)}
        </div>
      `;
}

function renderNotesListRows(start, end)
{
    const { notes } = notesListWindow;
    return notes.slice(start, end).map((note, index) => renderNoteListRow(
        note,
        `aria-posinset="${start + index + 1}" aria-setsize="${notes.length}"`
    )).join('');
}

// The rows to keep for the visible range [first, last): unchanged while enough rows remain on
// both sides, otherwise centred on it.
function notesListWindowStart({ start, end, total, first, last })
{
    const covered = (!start || first - NOTES_LIST_MARGIN >= start)
        && (end === total || last + NOTES_LIST_MARGIN <= end);
    if (covered) return start;
    return Math.max(0, Math.min(Math.round((first + last - NOTES_LIST_WINDOW) / 2), total - NOTES_LIST_WINDOW));
}

function notesBrowserScroller()
{
    return main.querySelector(
        window.matchMedia(`(max-width: ${BREAKPOINTS.tablet}px)`).matches
            ? '.notes-browser-pane'
            : '.notes-browser-scroll'
    );
}

function syncNotesListWindow()
{
    const view = notesListWindow;
    const total = view.notes.length;
    const list = main.querySelector('.notes-list');
    if (!list || total <= NOTES_LIST_WINDOW) return;

    const scroller = notesBrowserScroller();
    const viewport = scroller.getBoundingClientRect();
    const rowsTop = list.firstElementChild.getBoundingClientRect().top;
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    const height = list.lastElementChild.getBoundingClientRect().bottom - rowsTop + gap;
    // Nothing to measure while another mobile pane is shown.
    if (!viewport.height || height <= gap) return;

    const rowPitch = height / (view.end - view.start);
    const pitch = view.width === list.clientWidth ? view.pitch : rowPitch;
    const position = y =>
    {
        const offset = y - rowsTop;
        if (offset < 0) return view.start + offset / view.pitch;
        return offset > height ? view.end + (offset - height) / view.pitch : view.start + offset / rowPitch;
    };
    const first = Math.max(0, Math.min(total - 1, Math.floor(position(viewport.top))));
    const last = Math.max(1, Math.min(total, Math.ceil(position(viewport.bottom))));
    const start = notesListWindowStart({ ...view, total, first, last });
    view.width = list.clientWidth;
    if (start === view.start && pitch === view.pitch) return;

    const end = start + NOTES_LIST_WINDOW;
    const previous = { start: view.start, end: view.end };
    Object.assign(view, { start, end, pitch });

    const overlaps = start < previous.end && end > previous.start;
    const rows = [...list.children];
    const kept = overlaps
        ? rows.slice(Math.max(0, start - previous.start), rows.length - Math.max(0, previous.end - end))
        : [];
    // Rows that stay keep their place on screen even when the others had a different height.
    const anchor = kept[Math.max(0, Math.min(first - Math.max(start, previous.start), kept.length - 1))];
    const anchorTop = anchor?.getBoundingClientRect().top;

    const staying = new Set(kept);
    rows.forEach(row =>
    {
        if (staying.has(row)) return;
        const collections = row.querySelector('.notes-row-collections');
        if (collections) notesCollectionRowsObserver?.unobserve(collections);
        row.remove();
    });
    if (overlaps)
    {
        if (start < previous.start)
            list.insertAdjacentHTML('afterbegin', renderNotesListRows(start, previous.start));
        if (end > previous.end)
            list.insertAdjacentHTML('beforeend', renderNotesListRows(previous.end, end));
    }
    else list.innerHTML = renderNotesListRows(start, end);
    list.style.paddingBlock = `${start * pitch}px ${(total - end) * pitch}px`;
    [...list.children].forEach(row =>
    {
        if (!staying.has(row)) observeNotesCollectionRow(row);
    });

    const shift = anchor ? anchor.getBoundingClientRect().top - anchorTop : 0;
    if (Math.abs(shift) >= 1) scroller.scrollTop += shift;
}

function renderNoteListRow(
    note,
    position = ''
)
{
    if (note.person) return renderNotesBiographyRow(note, position);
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
          ${position}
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

            ${noteExcerptMarkup(note, NOTES_ROW_EXCERPT_LENGTH, 'notes-row-excerpt')}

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
            class="notes-row-favorite favourite-toggle ${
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

    const biographiesOnly = notesFiltersWithDefaults().recordType === 'biographies';
    const copy =
        biographiesOnly
            ? [notesText('empty.noBiographies'), notesText('empty.noBiographiesBody')]
            : state.notesView === 'archived'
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
            ${biographiesOnly || state.notesView === 'archived' ? '' : `<button class="button primary" type="button" id="notesEmptyCreate">${icon.plus} ${escapeHtml(notesText('actions.addNote'))}</button>`}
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
            aria-label="${escapeHtml(notesText('editor.collapsedLabel'))}">
            <button
              class="side-rail-button"
              type="button"
              id="notesToggleRight"
              aria-expanded="false"
              aria-controls="notesRightPane"
              aria-label="${escapeHtml(notesText('editor.show'))}"
              title="${escapeHtml(notesText('editor.show'))}">
              ${icon.inspector}
            </button>
            ${note.person ? '' : `
            <span class="side-rail-separator" aria-hidden="true"></span>
            <button
              class="side-rail-button side-rail-action favourite-toggle ${note.favorite ? 'active' : ''}"
              type="button"
              id="notesRailFavorite"
              aria-pressed="${note.favorite}"
              aria-label="${escapeHtml(notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite'))}"
              title="${escapeHtml(notesText(note.favorite ? 'actions.unfavorite' : 'actions.favorite'))}">
              ${icon.star}
            </button>`}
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
          ${note.person ? renderNotesBiographyPane(note) : renderNoteEditorContent(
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
            i18nLocale(),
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

function renderNotesPaneNavigation()
{
    return `<div class="notes-editor-navigation">
                <button
                  class="notes-editor-back"
                  type="button"
                  id="notesBackToBrowser"
                  aria-label="${escapeHtml(notesText('editor.back'))}"
                  title="${escapeHtml(notesText('editor.back'))}">
                  ${icon.arrow}
                </button>

                <button
                  class="notes-editor-collapse people-collapse-button people-sidebar-toggle-icon"
                  type="button"
                  id="notesToggleRight"
                  aria-expanded="true"
                  aria-controls="notesRightPane"
                  aria-label="${escapeHtml(notesText('editor.collapse'))}"
                  title="${escapeHtml(notesText('editor.collapse'))}">
                  ${icon.doublechevronSidebar}
                </button>
              </div>`;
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
          <header class="notes-editor-header">
            <div class="notes-editor-topline">
              ${renderNotesPaneNavigation()}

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

                <button class="albums-detail-action" type="button" id="notesAddToCollection"
                  aria-label="${escapeHtml(notesText('collections.addTo'))}" title="${escapeHtml(notesText('collections.addTo'))}">${icon.folder}</button>
                <button class="albums-detail-action" type="button" id="notesAddToCanvas"
                  aria-label="${escapeHtml(notesText('actions.addToCanvas'))}" title="${escapeHtml(notesText('actions.addToCanvas'))}">${icon.whiteboard}</button>

                <button
                  class="albums-detail-action notes-icon-button favourite-toggle ${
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
                  class="albums-detail-action notes-icon-button"
                  type="button"
                  id="notesEditorMenuButton"
                  aria-haspopup="menu"
                  aria-label="${escapeHtml(notesText('editor.moreActions'))}"
                  title="${escapeHtml(notesText('editor.moreActions'))}">
                  ${icon.more}
                </button>
              </div>
            </div>

            <textarea
              class="notes-title-input"
              id="notesTitleInput"
              rows="1"
              data-user-content
              placeholder="${escapeHtml(notesText('untitledNote'))}"
              aria-label="${escapeHtml(notesText('editor.title'))}">${escapeHtml(
                    localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
                )}</textarea>

            ${renderNoteSummaryChips(
                note
            )}
          </header>

          <div class="notes-editor-body">
            <div class="notes-editor-writing">
              <div class="notes-rich-editor-shell">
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

            <div class="notes-editor-sections">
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
            : renderInspectorSectionEmpty(notesText('collections.emptyNote'));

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
            : renderInspectorSectionEmpty(notesText('checklist.empty'));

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
    event,
    linkedPersonIds = []
)
{
    if (!event)
    {
        return null;
    }

    const owner =
        eventSideOwnerIds(event, linkedPersonIds)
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
        peopleDisplayPersonName(owner);

    // Notes rows summarise several participants compactly ("With A + 2 people").
    const presentation =
        placeInspectorEventPresentation(
            event,
            owner.id,
            getPerson,
            { compact: true }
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

    const relationshipLabel =
        presentation.relationship
      || '';

    return {
        owner,
        ownerName,
        eventTitle,
        datePlaceLabel,
        relationshipLabel,
        participants: presentation.participants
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
        false,
    linkedPersonIds =
        []
} = {})
{
    const model =
        eventRelationItemModel(
            event,
            linkedPersonIds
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
        relationshipLabel,
        participants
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
            ">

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
                  ">

                  ${participants
                        ? renderEventParticipants(relationshipLabel)
                        : escapeHtml(relationshipLabel)}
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
>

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
                    aria-label="${escapeHtml(i18nT('common:links.removeNamed', { name: eventTitle }))}"
                    title="${escapeHtml(i18nT('common:links.remove'))}">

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
                        peopleDisplayPersonName(person);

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
                        aria-label="${escapeHtml(i18nT('common:links.removeNamed', { name }))}"
                        title="${escapeHtml(i18nT('common:links.remove'))}">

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
                        aria-label="${escapeHtml(i18nT('common:links.removeNamed', { name: primaryName }))}"
                        title="${escapeHtml(i18nT('common:links.remove'))}">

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

                        linkedPersonIds:
                    getNote(noteId, { includeArchived: true })?.linkedPersonIds || [],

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

    if (
        type === 'archiveFile'
    )
    {
        return renderConnectedFileList({
            files:
            records,

            limit: RIGHT_SIDEBAR_LIMITS.files,

            contextType:
            'note',

            contextId:
            noteId,

            emptyText:
            noteEntityText('archiveFile', 'empty')
        });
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

        return renderConnectedSourceList({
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
        });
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
                    title="${escapeHtml(i18nT('common:links.remove'))}">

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
                    aria-label="${escapeHtml(notesText('linked.previewPhoto', { name: label }))}">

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
                    aria-label="${escapeHtml(i18nT('common:links.removeNamed', { name: label }))}"
                    title="${escapeHtml(i18nT('common:links.remove'))}">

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
            ? renderConnectedSourceList({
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
            })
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
                : renderInspectorSectionEmpty(noteEntityText(type, 'empty'));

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
>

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
                    aria-label="${escapeHtml(i18nT('common:links.removeNamed', { name: title }))}"
                    title="${escapeHtml(i18nT('common:links.remove'))}">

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

// Related notes in sidebar order: active before archived, then by title.
function sortedRelatedNotes(note)
{
    return getRelatedNotes(note.id, { projectId: note.projectId, includeArchived: true })
        .slice()
        .sort((first, second) =>
            Number(Boolean(first.archived)) - Number(Boolean(second.archived))
            || String(first.title || '').localeCompare(String(second.title || '')));
}

function renderNoteRelatedSection(
    note
)
{
    const related = sortedRelatedNotes(note);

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
            : renderInspectorSectionEmpty(notesText('related.empty'));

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

