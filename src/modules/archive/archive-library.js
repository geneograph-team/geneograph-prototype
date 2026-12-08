function renderArchive(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive') || appPerf.currentDetailed('Archive')) return renderArchiveWithDiagnosticsBody(...args);
    return appPerf.run('Archive', 'render', () => renderArchiveWithDiagnosticsBody(...args));
}

function renderArchiveWithDiagnosticsBody()
{
    appNavigationObserve();
    workspace.classList.remove(
        'no-sidebar'
    );

    archivePruneNavigationHistory();
    ensureArchiveSelection();

    renderArchiveSidebar();
    renderArchiveMain();
}

function renderArchivePreservingSourceInspectorScroll()
{
    if (
        state.archiveView !== 'sources'
        || !state.archiveSelectedSourceId
    )
    {
        renderArchive();
        return;
    }

    const sourceId =
        state.archiveSelectedSourceId;

    const currentScroller =
        main.querySelector(
            '.archive-inspector-scroll'
        );

    const previousScrollTop =
        currentScroller?.scrollTop
        || 0;

    renderArchive();

    requestAnimationFrame(() =>
    {
        /*
          Do not restore an old position if rendering
          changed the selected Source or left Sources.
        */
        if (
            state.archiveView !== 'sources'
          || state.archiveSelectedSourceId
            !== sourceId
        )
        {
            return;
        }

        const nextScroller =
            main.querySelector(
                '.archive-inspector-scroll'
            );

        if (!nextScroller)
        {
            return;
        }

        const maximumScrollTop =
            Math.max(
                0,
                nextScroller.scrollHeight
              - nextScroller.clientHeight
            );

        nextScroller.scrollTop =
            Math.min(
                previousScrollTop,
                maximumScrollTop
            );
    });
}

function renderArchivePreservingFileInspectorScroll()
{
    if (
        !archiveIsLocationView(
            state.archiveView
        )
        || !state.archiveSelectedFileId
    )
    {
        renderArchive();
        return;
    }

    const fileId =
        state.archiveSelectedFileId;

    const currentScroller =
        main.querySelector(
            '.archive-inspector-scroll'
        );

    const previousScrollTop =
        currentScroller?.scrollTop
        || 0;

    renderArchive();

    requestAnimationFrame(() =>
    {
        /*
          Do not restore the previous position if the
          selected file or Archive view changed while
          the inspector was rendering.
        */
        if (
            !archiveIsLocationView(
                state.archiveView
            )
          || state.archiveSelectedFileId
            !== fileId
        )
        {
            return;
        }

        const nextScroller =
            main.querySelector(
                '.archive-inspector-scroll'
            );

        if (!nextScroller)
        {
            return;
        }

        const maximumScrollTop =
            Math.max(
                0,
                nextScroller.scrollHeight
              - nextScroller.clientHeight
            );

        nextScroller.scrollTop =
            Math.min(
                previousScrollTop,
                maximumScrollTop
            );
    });
}

function renderArchiveSidebarNavItem(
    id,
    label,
    svg
)
{
    const active =
        id === 'files'
            ? state.archiveView === 'files'
            && archiveIsRootLocation(
                state.archiveSelectedFolderId
            )
            : state.archiveView === id;

    return `
        <button
          class="
            side-link
            ${active ? 'active' : ''}
          "
          type="button"
          data-archive-view="${escapeHtml(id)}"
          aria-current="${
                active
                    ? 'page'
                    : 'false'
            }">

          ${svg}

          <span>
            ${escapeHtml(label)}
          </span>
        </button>
      `;
}

function renderArchiveFolderTree(
    parentId = null,
    depth = 0
)
{
    const folders =
        archiveFolderChildren(
            parentId
        );

    return folders
        .map(folder =>
        {
            const children =
                archiveFolderChildren(
                    folder.id
                );

            const expanded =
                Boolean(
                    state
                        .archiveExpandedFolders[
                            folder.id
                        ]
                );

            const active =
                folder.id
            === archiveNormalizeFolderId(
                state.archiveSelectedFolderId
            );

            const folderName =
                archiveFolderDisplayName(folder);

            return `
            <div
              role="treeitem"
              aria-selected="${
                    active
                        ? 'true'
                        : 'false'
                }"
              ${
                    children.length
                        ? `aria-expanded="${String(
                            expanded
                        )}"`
                        : ''
                }>

              <div
                class="
                  archive-folder-row
                  ${
                        active
                            ? 'active'
                            : ''
                    }
                "
                style="padding-left:${
                    Math.max(
                        4,
                        depth * 14 + 4
                    )
                }px">

                ${
                    children.length
                        ? `
                      <button
                        class="
                          archive-folder-toggle
                          ${
                                expanded
                                    ? 'expanded'
                                    : ''
                            }
                        "
                        type="button"
                        data-archive-toggle-folder="${escapeHtml(
                            folder.id
                        )}"
                        aria-label="${escapeHtml(archiveText(expanded ? 'library.collapseNamed' : 'library.expandNamed', { name: folderName }))}">

                        ${icon.chevron}
                      </button>
                    `
                        : `
                      <span
                        aria-hidden="true">
                      </span>
                    `
                }

                <button
                  class="
                    archive-folder-main
                  "
                  type="button"
                  data-archive-folder="${escapeHtml(
                        folder.id
                    )}"
                  title="${escapeHtml(
                        folderName
                    )}">

                  ${icon.folderyellow}

                  <span data-user-content>
                    ${escapeHtml(
                        folderName
                    )}
                  </span>
                </button>
              </div>

              ${
                    children.length
                && expanded
                        ? `
                    <div role="group">
                      ${renderArchiveFolderTree(
                            folder.id,
                            depth + 1
                        )}
                    </div>
                  `
                        : ''
                }
            </div>
          `;
        })
        .join('');
}

function archiveRevealPendingFolderInSidebar()
{
    const folderId =
        state.archivePendingTreeRevealId;

    if (!folderId)
    {
        return;
    }

    requestAnimationFrame(
        () =>
        {
            const button =
                [
                    ...sidebar.querySelectorAll(
                        '[data-archive-folder]'
                    )
                ].find(item =>
                    item.dataset
                        .archiveFolder
                === folderId
                );

            button?.scrollIntoView({
                block:
              'nearest',

                inline:
              'nearest'
            });

            state.archivePendingTreeRevealId =
                null;
        }
    );
}

function openArchiveCreateFolderFromTrigger(
    button
)
{
    const parentId =
        button?.dataset
            .archiveParentFolder
        || state.archiveSelectedFolderId;

    runAfterArchiveFileEditGuard(
        () =>
        {
            openArchiveCreateFolderModal(
                parentId
            );
        }
    );
}

function renderArchiveSidebar()
{
    const sourceView =
        state.archiveView
          === 'sources';
    sidebar.innerHTML = `
          <nav
            class="archive-sidebar"
            data-i18n-migrated
            aria-label="${escapeHtml(archiveText('nav.label'))}">

            <section class="archive-sidebar-section">
              <div class="side-section-title">
                ${escapeHtml(archiveText('nav.navigation'))}
              </div>

              <div class="side-nav">
                ${renderArchiveSidebarNavItem(
                    'files',
                    archiveText('library.allFiles'),
                    icon.folder
                )}

                ${renderArchiveSidebarNavItem(
                    'favorites',
                    archiveText('nav.favourites'),
                    icon.star
                )}

                ${renderArchiveSidebarNavItem(
                    'sources',
                    archiveText('nav.sources'),
                    icon.archive
                )}
              </div>
            </section>

            ${sourceView ? '' : `
            <section class="archive-sidebar-section archive-sidebar-tree-section">
              <div class="side-section-title with-add">
                <span>${escapeHtml(archiveText('nav.folders'))}</span>
                <button
                  class="side-add-button"
                  type="button"
                  data-archive-create-folder
                  aria-label="${escapeHtml(archiveText('actions.createFolder'))}"
                  title="${escapeHtml(archiveText('actions.createFolder'))}">
                  ${icon.plus}
                </button>
              </div>
              <div
                class="archive-folder-tree archive-sidebar-folder-tree"
                role="tree"
                aria-label="${escapeHtml(archiveText('nav.folderTree'))}">
                ${archiveFolderChildren().length
                    ? renderArchiveFolderTree()
                    : `<div class="sidebar-entity-empty">${escapeHtml(archiveText('nav.noFolders'))}</div>`}
              </div>
            </section>
            `}
          </nav>
        `;

    sidebar
        .querySelectorAll(
            '[data-archive-view]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const nextView =
                        button.dataset
                            .archiveView;

                    if (
                        nextView === 'sources'
                    )
                    {
                        runAfterArchiveFileEditGuard(
                            () =>
                            {
                                archiveRememberCurrentLocation();

                                state.archiveView =
                                    'sources';

                                state.archiveSearch =
                                    '';

                                state.archiveSelectedFileId =
                                    null;

                                state.archiveSelectedFileIds =
                                    [];

                                state.archiveInspectorCollapsed =
                                    false;
                                state.archiveSourceTargetFilter = null;
                                state.archiveSourceCategoryFilter = 'all';
                                state.archiveSourceConnectionFilter = 'all';
                                state.archiveSourceFavouriteOnly = false;
                                state.archiveSelectedSourceId = null;
                                ensureArchiveSelection();
                                renderArchive();
                            }
                        );

                        return;
                    }

                    archiveNavigateToLocation({
                        view:
                  nextView,

                        folderId:
                  null,

                        search:
                  '',

                        fileFilters: {
                            ...archiveFileFiltersWithDefaults(
                                state.archiveFileFilters
                            ),

                            favouriteOnly:
                    nextView === 'favorites'
                        },

                        filterPresentation:
                  nextView === 'favorites'
                      ? 'flat'
                      : state.archiveFilterPresentation,

                        filterScopeFolderId:
                  null,

                        selectedFileId:
                  null,

                        inspectorCollapsed:
                  false
                    });
                }
            );
        });

    sidebar
        .querySelector(
            '[data-archive-create-folder]'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                event.stopPropagation();

                openArchiveCreateFolderFromTrigger(
                    event.currentTarget
                );
            }
        );

    sidebar
        .querySelectorAll(
            '[data-archive-toggle-folder]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.stopPropagation();

                    const id =
                        button.dataset
                            .archiveToggleFolder;

                    state.archiveExpandedFolders[id] =
                        !state
                            .archiveExpandedFolders[id];

                    renderArchiveSidebar();
                }
            );
        });

    sidebar
        .querySelectorAll(
            '[data-archive-folder]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    archiveNavigateToLocation(
                        {
                            view:
                    state.archiveView
                      === 'favorites'
                        ? 'favorites'
                        : 'files',

                            folderId:
                    button.dataset
                        .archiveFolder,

                            search:
                    '',

                            searchScope:
                    'folder',

                            personFilterId:
                    '',

                            selectedFileId:
                    null,

                            inspectorCollapsed:
                    false
                        },
                        {
                            expandCurrent:
                    true
                        }
                    );
                }
            );
        });

    sidebar.querySelectorAll('[data-archive-folder]').forEach(button =>
    {
        button.addEventListener('contextmenu', event =>
        {
            if (event.target.closest('input,[contenteditable="true"]')) return;
            event.preventDefault();
            openArchiveItemActionsPopover('folder', button.dataset.archiveFolder, button,
                { x: event.clientX, y: event.clientY });
        });
    });
    if (innerWidth > 900)
    {
        sidebar.querySelectorAll('[data-archive-folder]').forEach(button =>
            archiveBindDropTarget(button, button.dataset.archiveFolder));
        archiveBindDropTarget(sidebar.querySelector('[data-archive-view="files"]'), null);
        archiveBindDragAutoscroll(sidebar.querySelector('.archive-sidebar-folder-tree'));
    }

    archiveRevealPendingFolderInSidebar();
}

function ensureArchiveVisibleSelection()
{
    if (
        state.archiveView === 'sources'
    )
    {
        const visibleSources =
            archiveFilteredSources();

        const visibleSourceIds =
            new Set(
                visibleSources.map(
                    source =>
                        source.id
                )
            );

        if (
            state.archiveSelectedSourceId
          && !visibleSourceIds.has(
              state.archiveSelectedSourceId
          )
        )
        {
            state.archiveSelectedSourceId =
                visibleSources[0]?.id
            || null;
        }

        return;
    }

    const visibleFiles =
        archiveVisibleFiles();

    const visibleFileIds =
        new Set(
            visibleFiles.map(
                file =>
                    file.id
            )
        );

    /*
        Do not retain hidden batch selections.
        Otherwise actions could affect files the
        user cannot currently see.
      */
    state.archiveSelectedFileIds =
        (
            state.archiveSelectedFileIds
          || []
        ).filter(
            fileId =>
                visibleFileIds.has(
                    fileId
                )
        );

    const visibleFolderIds = new Set(archiveVisibleChildFolders().map(folder => folder.id));
    state.archiveSelectedFolderIds = (state.archiveSelectedFolderIds || [])
        .filter(id => visibleFolderIds.has(id));

    if (
        state.archiveSelectedFileId
        && !visibleFileIds.has(
            state.archiveSelectedFileId
        )
    )
    {
        state.archiveSelectedFileId =
            null;
    }
}

let archiveSelectionAnchor = null;

function archiveVisibleMainItemKeys(root)
{
    return [...root.querySelectorAll('[data-archive-folder-row], [data-archive-file-row]')]
        .filter(row => row.getClientRects().length > 0)
        .map(row => row.dataset.archiveFolderRow
            ? `folder:${row.dataset.archiveFolderRow}`
            : `file:${row.dataset.archiveFileRow}`);
}

function archiveSelectDesktopItem(root, type, id, event)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive')) return archiveSelectDesktopItemWithDiagnosticsBody(root, type, id, event);
    return appPerf.run('Archive', 'selection', () => archiveSelectDesktopItemWithDiagnosticsBody(root, type, id, event));
}

function archiveSelectDesktopItemWithDiagnosticsBody(root, type, id, event)
{
    const key = `${type}:${id}`;
    const plain = !event.shiftKey && !event.ctrlKey && !event.metaKey;
    const selectedFiles = state.archiveSelectedFileIds || [];
    const oldFileId = state.archiveSelectedFileId;
    const oldFolderId = state.archiveSelectedFolderItemId;
    const page = root.querySelector('[data-archive-files-presentation]');
    // On desktop a zero-to-one selection does not change list composition.
    // The mobile bulk bar is generated when the mobile presentation is mounted.
    if (plain && type === 'file' && selectedFiles.length <= 1
        && !state.archiveSelectedFolderIds?.length && !archiveFileEditIsActive()
        && !state.archiveFileNameEditingId && !state.archiveInspectorCollapsed
        && page?.dataset.archiveFilesPresentation === 'desktop'
        && root === main.querySelector('.archive-shell'))
    {
        const row = root.querySelector(`[data-archive-file-row="${CSS.escape(id)}"]`);
        const inspector = root.querySelector('.archive-inspector');
        if (row && inspector && row.getClientRects().length && archiveFileById(id))
        {
            archiveSelectionAnchor = key;
            const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Archive');
            archiveDiagnosticContext(trace, 'partial');
            if (id !== oldFileId || selectedFiles[0] !== id || oldFolderId)
            {
                state.archiveSelectedFolderIds = [];
                state.archiveSelectedFolderItemId = null;
                state.archiveSelectedFileIds = [id];
                state.archiveSelectedFileId = id;
                const previous = oldFolderId ? root.querySelector(`[data-archive-folder-row="${CSS.escape(oldFolderId)}"]`)
                    : oldFileId ? root.querySelector(`[data-archive-file-row="${CSS.escape(oldFileId)}"]`) : null;
                previous?.classList.remove('selected-detail');
                if (previous?.hasAttribute('aria-current')) previous.setAttribute('aria-current', 'false');
                for (const fileId of new Set([...selectedFiles, id]))
                {
                    const checked = fileId === id;
                    const escaped = CSS.escape(fileId);
                    const item = root.querySelector(`[data-archive-file-row="${escaped}"]`);
                    if (item?.hasAttribute('aria-selected'))
                    {
                        item.classList.toggle('is-checked', checked);
                        item.setAttribute('aria-selected', String(checked));
                    }
                    for (const input of root.querySelectorAll(`[data-archive-file-checkbox="${escaped}"]`))
                        input.checked = checked;
                }
                row.classList.add('selected-detail');
                if (row.hasAttribute('aria-current')) row.setAttribute('aria-current', 'true');
                const all = Number(page.dataset.archiveResultItemCount) === 1;
                root.querySelectorAll('[data-archive-select-all]').forEach(input =>
                {
                    input.checked = all;
                    input.indeterminate = !all;
                    input.disabled = false;
                });
                const scroll = inspector.querySelector('.archive-inspector-scroll')?.scrollTop || 0;
                const markup = archiveDiagnosticMeasure(trace, 'inspector', () => renderArchiveInspector());
                archiveDiagnosticMeasure(trace, 'domReplace', () => { inspector.outerHTML = markup; });
                const next = root.querySelector('.archive-inspector');
                archiveDiagnosticMeasure(trace, 'binding', () => bindArchiveControls(next));
                const scroller = next.querySelector('.archive-inspector-scroll');
                if (scroller) scroller.scrollTop = scroll;
                appNavigationObserve();
            }
            archiveDiagnosticMounted(trace, root);
            row.focus({ preventScroll: true });
            return;
        }
    }
    const visible = archiveVisibleMainItemKeys(main.querySelector('.archive-shell') || root);
    const targetIndex = visible.indexOf(key);
    if (targetIndex < 0) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey)
    {
        resetArchiveFolderRowClick();
        archiveLastFileRowClick = { fileId: null, at: 0 };
    }

    let selected;
    if (event.shiftKey && archiveSelectionAnchor && visible.includes(archiveSelectionAnchor))
    {
        const anchorIndex = visible.indexOf(archiveSelectionAnchor);
        selected = visible.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1);
    }
    else if (event.ctrlKey || event.metaKey)
    {
        selected = [
            ...(state.archiveSelectedFolderIds || []).map(folderId => `folder:${folderId}`),
            ...(state.archiveSelectedFileIds || []).map(fileId => `file:${fileId}`)
        ].filter(item => visible.includes(item));
        selected = selected.includes(key)
            ? selected.filter(item => item !== key)
            : [...selected, key];
        archiveSelectionAnchor = key;
    }
    else
    {
        selected = [key];
        archiveSelectionAnchor = key;
    }

    state.archiveSelectedFolderIds = selected.filter(item => item.startsWith('folder:')).map(item => item.slice(7));
    state.archiveSelectedFileIds = selected.filter(item => item.startsWith('file:')).map(item => item.slice(5));
    const inspected = selected.includes(key) ? key : selected.at(-1);
    state.archiveSelectedFolderItemId = inspected?.startsWith('folder:') ? inspected.slice(7) : null;
    state.archiveSelectedFileId = inspected?.startsWith('file:') ? inspected.slice(5) : null;
    state.archiveInspectorCollapsed = false;
    renderArchiveMain();
    main.querySelector(`[data-archive-${type}-row="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}
let archiveRenderedLocationKey = null;
let archiveFilesMedia = null;

function archiveFilesPresentation()
{
    if (archiveFileEditIsActive() || state.archiveFileNameEditingId) return 'both';
    return innerWidth <= 900 ? 'mobile' : 'desktop';
}

function archiveBindResponsiveFiles()
{
    if (archiveFilesMedia || typeof matchMedia !== 'function') return;
    archiveFilesMedia = matchMedia('(max-width: 900px)');
    archiveFilesMedia.addEventListener('change', archiveRefreshResponsiveFiles);
}

function archiveRefreshResponsiveFiles()
{
    if (state.activeModule !== 'Archive' || state.archiveView === 'sources'
        || state.archiveFileLayout === 'images') return;
    const page = main.querySelector('[data-archive-files-presentation]');
    const presentation = archiveFilesPresentation();
    if (!page || page.dataset.archiveFilesPresentation === presentation
        || page.dataset.archiveFilesPresentation === 'both') return;
    // Editing/renaming renders both variants so a breakpoint never replaces an input draft.
    if (presentation === 'both') return;
    const active = document.activeElement;
    const inside = active && main.contains(active);
    const item = inside ? active.closest('[data-archive-file-row], [data-archive-folder-row], .archive-mobile-item') : null;
    const fileId = item?.dataset.archiveFileRow || item?.querySelector('[data-archive-mobile-file]')?.dataset.archiveMobileFile;
    const folderId = item?.dataset.archiveFolderRow || item?.querySelector('[data-archive-mobile-folder]')?.dataset.archiveMobileFolder;
    const attributes = inside ? [...active.attributes].filter(attribute =>
        attribute.name.startsWith('data-archive-') || attribute.name === 'id') : [];
    const focusSelector = attributes.length
        ? active.tagName.toLowerCase() + attributes.map(attribute =>
            `[${attribute.name}="${CSS.escape(attribute.value)}"]`).join('') : '';
    const oldScroll = main.querySelector('.archive-main')?.scrollTop || 0;
    if (archiveDragItem)
    {
        archiveDragItem = null;
        archiveClearDragExpandTimer();
    }
    archiveDiagnosticRun('resize', renderArchiveMain, 'full');
    if (!inside) return;
    const visible = selector => [...main.querySelectorAll(selector)].find(node => node.getClientRects().length && !node.disabled);
    const kind = fileId ? 'file' : 'folder', id = fileId || folderId;
    const next = (focusSelector && visible(focusSelector)) || (id && visible(presentation === 'mobile'
        ? `[data-archive-mobile-${kind}="${CSS.escape(id)}"]`
        : `[data-archive-${kind}-row="${CSS.escape(id)}"]`))
        || visible('[data-archive-search], [data-archive-mobile-search-open], [data-archive-layout-select]');
    next?.focus({ preventScroll: true });
    if (id && next) next.scrollIntoView({ block: 'nearest' });
    else if (oldScroll && presentation === 'desktop') main.querySelector('.archive-main').scrollTop = oldScroll;
}

function renderArchiveMain()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive')) return renderArchiveMainWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Archive');
    if (!trace) return appPerf.run('Archive', 'query', () =>
        appPerf.measure(appPerf.currentDetailed('Archive'), 'markup', () => renderArchiveMainWithDiagnosticsBody()));
    const result = appPerf.measure(trace, 'markup', () => renderArchiveMainWithDiagnosticsBody());
    return result;
}

function renderArchiveMainWithDiagnosticsBody()
{
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Archive');
    if (trace) archiveDiagnosticContext(trace, 'full');
    if (archiveDiagnosticRoot || archiveDiagnosticImages.size) archiveDiagnosticReset();
    archiveThumbnailUnmount();
    archiveThumbnailLifecycle();
    archiveImageUnmount();
    const locationKey = `${currentProjectId() || ''}:${state.archiveView}:${state.archiveSelectedFolderId || ''}`;
    if (archiveRenderedLocationKey !== null && locationKey !== archiveRenderedLocationKey)
    {
        archiveMobileSelectMode = false;
        archiveSelectionAnchor = null;
        state.archiveSelectedFileIds = [];
        state.archiveSelectedFolderIds = [];
    }
    ensureArchiveVisibleSelection();
    const previousScroll = main.querySelector('.archive-main')?.scrollTop || 0;
    const previousInspectorScroll = main.querySelector('.archive-inspector-scroll')?.scrollTop || 0;
    const previousPageScroll = document.scrollingElement?.scrollTop || 0;

    const markup = archiveDiagnosticMeasure(trace, 'markupBuild', () => `
        <div
          data-i18n-migrated
          class="
            archive-shell
            ${state.archiveFileLayout === 'images' && state.archiveView !== 'sources' ? 'archive-image-shell' : ''}

            ${
                state.archiveInspectorCollapsed
                    ? 'inspector-collapsed'
                    : ''
            }

            ${
                archiveFileEditIsActive()
                    ? 'file-editing'
                    : ''
            }
          ">

          <section
            class="archive-main"
            tabindex="-1"
            aria-label="${escapeHtml(archiveText('library.workspace'))}">

            ${
                state.archiveView
                === 'sources'
                    ? renderArchiveSourcesView()
                    : renderArchiveFilesView()
            }
          </section>

          ${
                state.archiveInspectorCollapsed
                    ? renderArchiveInspectorCollapsed()
                    : archiveDiagnosticMeasure(trace, 'inspector', () => renderArchiveInspector())
            }
        </div>
      `);

    archiveDiagnosticMeasure(trace, 'domReplace', () => { main.innerHTML = markup; });
    if (trace) archiveDiagnosticMeasure(trace, 'mount', () => archiveDiagnosticBindRoot(main.querySelector('.archive-shell')));
    archiveDiagnosticMeasure(trace, 'binding', () => bindArchiveControls());
    archiveDiagnosticMeasure(trace, 'mount', () => mountArchiveImageView());
    archiveDiagnosticMeasure(trace, 'mount', () => mountArchiveTileThumbnails(main));
    archiveBindResponsiveFiles();
    archiveDiagnosticMounted(trace, main);
    const nextInspectorScroll = main.querySelector('.archive-inspector-scroll');
    if (nextInspectorScroll) nextInspectorScroll.scrollTop = previousInspectorScroll;
    if (locationKey === archiveRenderedLocationKey)
    {
        main.querySelector('.archive-main').scrollTop = previousScroll;
        if (document.scrollingElement) document.scrollingElement.scrollTop = previousPageScroll;
    }
    archiveRenderedLocationKey = locationKey;
    if (typeof archiveKeyboardReady === 'function') archiveKeyboardReady();
}

function renderArchivePageHead({
    title,
    subtitle,
    actions = ''
})
{
    return `
        <header
          class="
            archive-page-head
          ">

          <div
            class="
              archive-page-head-copy
            ">

            <h1 class="app-page-title">
              ${escapeHtml(
                    title
                )}
            </h1>

            <p>
              ${escapeHtml(
                    subtitle
                )}
            </p>
          </div>

          ${
                actions
                    ? `
                <div
                  class="
                    archive-page-actions
                  ">

                  ${actions}
                </div>
              `
                    : ''
            }
        </header>
      `;
}

function renderArchiveFilesHeaderActions()
{
    const favoritesView =
        state.archiveView
          === 'favorites';

    return `
        ${
            favoritesView
                ? ''
                : `
              <button
                class="
                  button secondary
                "
                type="button"
                data-archive-create-folder aria-label="${escapeHtml(archiveText('actions.newFolder'))}" title="${escapeHtml(archiveText('actions.newFolder'))}">

                ${icon.folder}
                <span>${escapeHtml(archiveText('actions.newFolder'))}</span>
              </button>
            `
        }

        <button
          class="
            button primary
          "
          type="button"
          data-archive-add-files aria-label="${escapeHtml(archiveText('actions.addFiles'))}" title="${escapeHtml(archiveText('actions.addFiles'))}">

          ${icon.plus}
          <span>${escapeHtml(archiveText('actions.addFiles'))}</span>
        </button>
      `;
}

function archiveSourcesViewSubtitle()
{
    return archiveText('sources.viewSubtitle');
}

function renderArchiveSourcesHeaderActions()
{
    return `
        <button
          class="
            button primary
          "
          type="button"
          data-archive-add-source>

          ${icon.plus}
          ${escapeHtml(archiveText('actions.addSource'))}
        </button>
      `;
}

function renderArchiveLocationButton(
    action,
    label,
    modifier,
    disabled
)
{
    return `
        <button
          class="
            archive-location-button
            ${modifier}
          "
          type="button"
          data-archive-nav-${action}
          aria-label="${escapeHtml(
                label
            )}"
          title="${escapeHtml(
                label
            )}"
          ${
                disabled
                    ? 'disabled aria-disabled="true"'
                    : ''
            }>

          ${icon.arrow}
        </button>
      `;
}

function renderArchiveBreadcrumbs()
{
    const folders =
        archiveFolderAncestors(
            state.archiveSelectedFolderId
        );

    const favoritesView =
        state.archiveView
          === 'favorites';

    const rootLabel =
        archiveText(favoritesView ? 'nav.favourites' : 'library.allFiles');

    const rootCurrent =
        !folders.length;

    return `
        <nav
          class="
            archive-breadcrumbs
          "
          aria-label="${escapeHtml(archiveText('library.folderPath'))}" title="${escapeHtml(archiveFolderPath(state.archiveSelectedFolderId) || rootLabel)}">
          <details class="archive-compact-path"><summary aria-label="${escapeHtml(archiveText('library.folderPath'))}">${icon.folderyellow}</summary><div class="archive-compact-path-menu"><button type="button" data-archive-breadcrumb-root>${escapeHtml(rootLabel)}</button>${folders.map(folder => `<button type="button" data-archive-breadcrumb="${escapeHtml(folder.id)}" data-user-content>${escapeHtml(archiveFolderDisplayName(folder))}</button>`).join('')}</div></details>

          <span
            class="
              archive-breadcrumb-leading-icon
            "
            aria-hidden="true">

            ${
                favoritesView
                    ? icon.star
                    : icon.folderyellow
            }
          </span>

          <ol>
            <li
              class="
                archive-breadcrumb-item
                archive-breadcrumb-item--root
              ">

              ${
                    rootCurrent
                        ? `
                    <span
                      class="
                        archive-breadcrumb-current
                      "
                      aria-current="page"
                      title="${escapeHtml(
                            rootLabel
                        )}">

                      ${escapeHtml(
                            rootLabel
                        )}
                    </span>
                  `
                        : `
                    <button
                      type="button"
                      data-archive-breadcrumb-root
                      aria-label="${escapeHtml(archiveText('library.goToRoot', { name: rootLabel }))}"
                      title="${escapeHtml(
                            rootLabel
                        )}">

                      ${escapeHtml(
                            rootLabel
                        )}
                    </button>
                  `
                }
            </li>

            ${folders
                .map(
                    (
                        folder,
                        index
                    ) =>
                    {
                        const current =
                            index
                      === folders.length - 1;

                        const folderName =
                            archiveFolderDisplayName(folder);

                        return `
                    <li
                      class="
                        archive-breadcrumb-item
                        ${
                            current
                                ? 'archive-breadcrumb-item--current'
                                : 'archive-breadcrumb-item--middle'
                        }
                      ">

                      <span
                        class="
                          archive-breadcrumb-separator
                        "
                        aria-hidden="true">

                        ${icon.chevron}
                      </span>

                      ${
                            current
                                ? `
                            <span
                              class="
                                archive-breadcrumb-current
                              "
                              aria-current="page"
                              data-user-content
                              title="${escapeHtml(
                                    folderName
                                )}">

                              ${escapeHtml(
                                    folderName
                                )}
                            </span>
                          `
                                : `
                            <button
                              type="button"
                              data-archive-breadcrumb="${escapeHtml(
                                    folder.id
                                )}"
                              data-user-content
                              aria-label="${escapeHtml(archiveText('library.openNamed', { name: folderName }))}"
                              title="${escapeHtml(
                                    folderName
                                )}">

                              ${escapeHtml(
                                    folderName
                                )}
                            </button>
                          `
                        }
                    </li>
                  `;
                    }
                )
                .join('')}
          </ol>
        </nav>
      `;
}

function renderArchiveLocationRow()
{
    return `
        <div
          class="
            archive-location-row
          ">

          <div
            class="
              archive-location-controls
            "
            role="toolbar"
            aria-label="${escapeHtml(archiveText('library.folderNavigation'))}">

            ${renderArchiveLocationButton(
                'back',
                archiveText('library.goBack'),
                'archive-location-button--back',
                !archiveNavigationCanGoBack()
            )}

            ${renderArchiveLocationButton(
                'forward',
                archiveText('library.goForward'),
                'archive-location-button--forward',
                !archiveNavigationCanGoForward()
            )}

            ${renderArchiveLocationButton(
                'up',
                archiveText('library.goUp'),
                'archive-location-button--up',
                !archiveNavigationCanGoUp()
            )}
          </div>

          ${renderArchiveBreadcrumbs()}
        </div>
      `;
}

function renderArchiveMobileLocation()
{
    const ancestors = archiveFolderAncestors(state.archiveSelectedFolderId);
    const current = ancestors[ancestors.length - 1];
    const name = state.archiveView === 'favorites' ? archiveText('nav.favourites')
        : current ? archiveFolderDisplayName(current) : archiveText('library.allFiles');
    return `<div class="archive-mobile-location">
        <button type="button" class="archive-mobile-back" data-archive-nav-back aria-label="${escapeHtml(archiveText('library.goBack'))}" ${archiveNavigationCanGoBack() ? '' : 'disabled'}>${icon.arrow}</button>
        <div class="archive-mobile-location-name"><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong></div>
        <details class="archive-mobile-path"><summary aria-label="${escapeHtml(archiveText('library.currentFolderNamed', { name }))}" title="${escapeHtml(archiveText('library.currentFolder'))}">${icon.folder}</summary>
            <div class="archive-mobile-path-menu"><button type="button" data-archive-breadcrumb-root>${escapeHtml(archiveText('library.allFiles'))}</button>${ancestors.map(folder => `<button type="button" data-archive-breadcrumb="${escapeHtml(folder.id)}" data-user-content>${escapeHtml(archiveFolderDisplayName(folder))}</button>`).join('')}</div>
        </details>
    </div>`;
}

function renderArchiveFilterResultsBar(
    matchingCount
)
{
    if (
        !archiveFileFilteringActive()
    )
    {
        return '';
    }

    const fileLabel =
        archiveText('library.fileCount', { count: matchingCount });

    return `
        <div
          class="archive-filter-results-bar">

          <strong>
            ${escapeHtml(fileLabel)}
          </strong>

          <div
            class="archive-filter-presentation"
            role="group"
            aria-label="${escapeHtml(archiveText('library.filteredLayout'))}">

            <button
              type="button"
              class="${
                    state.archiveFilterPresentation
                  === 'flat'
                        ? 'active'
                        : ''
                }"
              data-archive-filter-presentation="flat"
              aria-pressed="${
                    state.archiveFilterPresentation
                  === 'flat'
                }">

              ${escapeHtml(archiveText('library.filesOnly'))}
            </button>

            <button
              type="button"
              class="${
                    state.archiveFilterPresentation
                  === 'folders'
                        ? 'active'
                        : ''
                }"
              data-archive-filter-presentation="folders"
              aria-pressed="${
                    state.archiveFilterPresentation
                  === 'folders'
                }">

              ${escapeHtml(archiveText('library.folderStructure'))}
            </button>
          </div>
        </div>
      `;
}

function archiveSelectedBulkItems()
{
    return {
        folders: (state.archiveSelectedFolderIds || []).map(id => archiveFolderById(id)).filter(Boolean),
        files: (state.archiveSelectedFileIds || []).map(id => archiveFileById(id)).filter(Boolean)
    };
}

function archiveBulkSelectionLabel()
{
    const { folders, files } = archiveSelectedBulkItems();
    const count = folders.length + files.length;
    const kind = folders.length && files.length ? 'items' : folders.length ? 'folders' : 'files';
    return archiveText(`bulk.selected.${kind}`, { count });
}

function renderArchiveSelectionBar(files)
{
    const { folders, files: selectedFiles } = archiveSelectedBulkItems();
    if (folders.length + selectedFiles.length < 2) return '';
    const allFavorite = [...folders, ...selectedFiles].every(item => item.favorite);
    return `<div class="archive-selection-bar"><strong>${escapeHtml(archiveBulkSelectionLabel())}</strong><div class="archive-selection-actions">
        <button class="button secondary" type="button" data-archive-selection-action="move">${escapeHtml(archiveText('actions.move'))}</button>
        <button class="button secondary" type="button" data-archive-selection-action="favorite">${escapeHtml(archiveText(allFavorite ? 'actions.removeFromFavourites' : 'actions.addToFavourites'))}</button>
        <button class="button secondary archive-selection-more" type="button" data-archive-selection-more aria-label="${escapeHtml(archiveText('actions.moreActions'))}" aria-expanded="false">${icon.more}</button>
        <button class="button ghost archive-selection-clear" type="button" data-archive-selection-action="clear" aria-label="${escapeHtml(archiveText('actions.clearSelection'))}">${icon.close}</button>
        ${!folders.length ? `<button hidden type="button" data-archive-selection-action="links">${escapeHtml(archiveText('actions.addLinks'))}</button>` : ''}
        <button hidden type="button" data-archive-selection-action="delete">${escapeHtml(archiveText('actions.deletePermanently'))}</button>
      </div></div>`;
}

function archiveSortFoldersForTable(
    folders
)
{
    return appSortRecords(folders, {
        field:
          state.archiveFileSort,

        direction:
          state.archiveFileSortDirection,

        extractors: {
            name: {
                type: 'text',
                get: folder =>
                    archiveFolderDisplayName(folder)
            },

            updated: {
                type: 'number',
                get: folder =>
                    appSortTimestamp(
                        folder.updatedAt
                || folder.createdAt
                    )
            },

            added: {
                type: 'number',
                get: folder =>
                    appSortTimestamp(
                        folder.createdAt
                    )
            },

            /*
          * All these records have the same type.
          * The fallback name determines their
          * order within the Folder group.
          */
            type: {
                type: 'text',
                get: () => 'Folder'
            }
        },

        getFallback:
          folder => archiveFolderDisplayName(folder)
    });
}

function renderArchiveTableGroupRow(
    label
)
{
    return `
        <tr
          class="
            archive-table-group-row
          ">

          <th
            scope="rowgroup"
            colspan="7">

            ${escapeHtml(
                label
            )}
          </th>
        </tr>
      `;
}

function renderArchiveFolderTableRow(
    folder,
    matchingFileCount = null
)
{
    const directFiles =
        archiveProjectFiles()
            .filter(file =>
                archiveFileFolderId(
                    file
                ) === folder.id
            )
            .length;

    const childFolders =
        archiveFolderChildren(
            folder.id
        ).length;

    const filtering =
        Number.isFinite(
            matchingFileCount
        );

    const itemCount =
        filtering
            ? matchingFileCount
            : directFiles
            + childFolders;

    const itemLabel =
        archiveText(filtering ? 'library.matchingFileCount' : 'library.itemCount', { count: itemCount });

    const folderName =
        archiveFolderDisplayName(folder);

    const detailSelected =
        state.archiveSelectedFolderItemId
          === folder.id;
    const checked = (state.archiveSelectedFolderIds || []).includes(folder.id);

    return `
        <tr
          class="
            archive-table-folder-row

            ${
                detailSelected
                    ? 'selected-detail'
                    : ''
            }
            ${checked ? 'is-checked' : ''}
          "
          data-archive-folder-row="${escapeHtml(
                folder.id
            )}"
          tabindex="0" aria-selected="${String(checked)}">

          <td class="archive-col-check"><input class="albums-select-checkbox" type="checkbox"
            data-archive-folder-checkbox="${escapeHtml(folder.id)}" ${checked ? 'checked' : ''}
            aria-label="${escapeHtml(archiveText('library.selectNamed', { name: folderName }))}"></td>

          <td>
            <div
              class="
                archive-name-cell
              ">

              ${archiveFileIcon({
                    kind:
                  'folder'
                })}

              <div
                class="
                  archive-name-copy
                ">
                <div
                  class="
                    archive-folder-name-line
                  ">

                  <strong
                    data-user-content
                    title="${escapeHtml(
                        folderName
                    )}">

                    ${escapeHtml(
                        folderName
                    )}
                  </strong>
                </div>
              </div>
              <button class="archive-mobile-open-folder" type="button" data-archive-mobile-open-folder="${escapeHtml(folder.id)}" aria-label="${escapeHtml(archiveText('library.openFolderNamed', { name: folderName }))}">${escapeHtml(archiveText('library.open'))}</button>
            </div>
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.typeLabel'))}</span>${escapeHtml(archiveText('fileTypes.folder'))}
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.sizeLabel'))}</span>${escapeHtml(
                itemLabel
            )}
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.modifiedLabel'))}</span>${escapeHtml(
                archiveFormatDate(
                    folder.updatedAt
                || folder.createdAt
                )
            )}
          </td>

          <td style="text-align:center"><button class="archive-row-icon-button ${folder.favorite ? 'active' : ''}"
            type="button" data-archive-toggle-folder-favorite="${escapeHtml(folder.id)}"
            aria-label="${escapeHtml(archiveText(folder.favorite ? 'actions.removeFromFavourites' : 'actions.addToFavourites'))}">${icon.star}</button></td>

          <td>
            <button
              class="
                archive-row-icon-button
              "
              type="button"
              data-archive-row-actions="folder"
              data-archive-row-id="${escapeHtml(
                    folder.id
                )}"
              aria-label="${escapeHtml(archiveText('actions.folderActions'))}">

              ${icon.more}
            </button>
          </td>
        </tr>
      `;
}

function archiveVisibleSelectionState(
    files =
        archiveVisibleFiles()
)
{
    const folderIds = archiveVisibleChildFolders().map(folder => folder.id);
    const fileIds = (Array.isArray(files) ? files : []).map(file => file?.id).filter(Boolean);
    const selectedFolders = new Set(state.archiveSelectedFolderIds || []);
    const selectedFiles = new Set(state.archiveSelectedFileIds || []);
    const visibleIds = [...folderIds.map(id => `folder:${id}`), ...fileIds.map(id => `file:${id}`)];
    const selectedVisibleIds = visibleIds.filter(key => {
        const [kind, id] = key.split(':');
        return kind === 'folder' ? selectedFolders.has(id) : selectedFiles.has(id);
    });

    return {
        visibleIds,

        selectedVisibleIds,

        allVisibleSelected:
          visibleIds.length > 0
          && selectedVisibleIds.length
            === visibleIds.length,

        someVisibleSelected:
          selectedVisibleIds.length > 0
    };
}

function toggleAllVisibleArchiveFiles(
    files =
        archiveVisibleFiles()
)
{
    const selection =
        archiveVisibleSelectionState(
            files
        );

    const selectedFiles = new Set(state.archiveSelectedFileIds || []);
    const selectedFolders = new Set(state.archiveSelectedFolderIds || []);

    selection.visibleIds
        .forEach(key =>
        {
            const [kind, id] = key.split(':');
            const set = kind === 'folder' ? selectedFolders : selectedFiles;
            if (selection.allVisibleSelected) set.delete(id);
            else set.add(id);
        });

    state.archiveSelectedFileIds = [...selectedFiles];
    state.archiveSelectedFolderIds = [...selectedFolders];

    renderArchiveMain();
}

function toggleArchiveFileSelection(
    fileId
)
{
    const file =
        archiveFileById(
            fileId
        );

    if (!file)
    {
        return;
    }

    const selectedIds =
        new Set(
            state.archiveSelectedFileIds
          || []
        );

    if (
        selectedIds.has(
            file.id
        )
    )
    {
        selectedIds.delete(
            file.id
        );
    }
    else
    {
        selectedIds.add(
            file.id
        );
    }

    state.archiveSelectedFileIds = [
        ...selectedIds
    ];
    archiveSelectionAnchor = `file:${file.id}`;

    /*
        Match Albums: selecting through the checkbox
        also makes that record the inspector item.
      */

    state.archiveSelectedFolderItemId = null;
    state.archiveSelectedFileId =
        file.id;

    state.archiveInspectorCollapsed =
        false;

    renderArchiveMain();
}

function toggleArchiveFolderSelection(folderId)
{
    if (!archiveFolderById(folderId)) return;
    const selected = new Set(state.archiveSelectedFolderIds || []);
    if (selected.has(folderId)) selected.delete(folderId);
    else selected.add(folderId);
    state.archiveSelectedFolderIds = [...selected];
    archiveSelectionAnchor = `folder:${folderId}`;
    state.archiveSelectedFolderItemId = folderId;
    state.archiveSelectedFileId = null;
    state.archiveInspectorCollapsed = false;
    renderArchiveMain();
}

function renderArchiveFileTableRow(
    file,
    showPath = false
)
{
    const detailSelected =
        state.archiveSelectedFileId
          === file.id;

    const checked =
        state.archiveSelectedFileIds
            .includes(
                file.id
            );

    const secondaryLabel = showPath ? archiveFolderPath(file.folderId) : '';

    return `
        <tr
          class="
            archive-table-file-row
            ${
                detailSelected
                    ? 'selected-detail'
                    : ''
            }

            ${
                checked
                    ? 'is-checked'
                    : ''
            }
          "
          data-archive-file-row="${escapeHtml(
                file.id
            )}"
          tabindex="0"
          aria-selected="${String(
                checked
            )}">

          <td
            class="
              archive-col-check
            ">

            <input
              class="
                albums-select-checkbox
              "
              type="checkbox"
              data-archive-file-checkbox="${escapeHtml(
                    file.id
                )}"
              ${
                    checked
                        ? 'checked'
                        : ''
                }
              aria-label="${escapeHtml(archiveText(checked ? 'library.deselectNamed' : 'library.selectNamed', { name: file.name }))}">
          </td>

          <td>
            <div
              class="
                archive-name-cell
              ">

              ${renderArchiveDetailsPreview(file)}

              <div
                class="
                  archive-name-copy
                ">

                <strong
                  data-user-content
                  title="${escapeHtml(
                        file.name
                    )}">

                  ${escapeHtml(
                        file.name
                    )}
                </strong>

                ${secondaryLabel ? `<span data-user-content>${escapeHtml(secondaryLabel)}</span>` : ''}
              </div>
            </div>
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.typeLabel'))}</span>${escapeHtml(
                archiveFileTypeLabel(
                    file
                )
            )}
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.sizeLabel'))}</span>${escapeHtml(
                formatMediaBytes(file.sizeBytes)
              || '—'
            )}
          </td>

          <td>
            <span class="archive-mobile-cell-label">${escapeHtml(archiveText('library.columns.modifiedLabel'))}</span>${escapeHtml(
                archiveFormatDate(
                    file.updatedAt
                )
            )}
          </td>

          <td
            style="
              text-align:
                center;
            ">

            <button
              class="
                archive-row-icon-button
                ${
                    file.favorite
                        ? 'active'
                        : ''
                }
              "
              type="button"
              data-archive-toggle-favorite="${escapeHtml(
                    file.id
                )}"
              aria-label="${escapeHtml(archiveText(file.favorite ? 'actions.removeFromFavourites' : 'actions.addToFavourites'))}">

              ${icon.star}
            </button>
          </td>

          <td>
            <button
              class="
                archive-row-icon-button
              "
              type="button"
              data-archive-row-actions="file"
              data-archive-row-id="${escapeHtml(
                    file.id
                )}"
              aria-label="${escapeHtml(archiveText('actions.fileActions'))}">

              ${icon.more}
            </button>
          </td>
        </tr>
      `;
}

function renderArchiveFileTableDesktop(
    files,
    folders,
    showPaths = false,
    matchingCountByFolder = new Map()
)
{
    const sortedFolders =
        archiveSortFoldersForTable(
            folders
        );

    const sortHeader = field => `<button type="button" class="archive-column-sort ${state.archiveFileSort === field ? 'is-active' : ''}" data-archive-column-sort="${field}" aria-label="${escapeHtml(archiveText(`library.sortBy.${field}`))}">${escapeHtml(archiveText(`library.columns.${field}`))}</button>`;

    const showGroupLabels =
        Boolean(
            sortedFolders.length
          && files.length
        );

    const folderRows = `
        ${
            showGroupLabels
                ? renderArchiveTableGroupRow(
                    archiveText('nav.folders')
                )
                : ''
        }

        ${sortedFolders
            .map(folder =>
                renderArchiveFolderTableRow(
                    folder,
                    matchingCountByFolder.has(
                        folder.id
                    )
                        ? matchingCountByFolder.get(
                            folder.id
                        )
                        : null
                )
            )
            .join('')}
      `;

    const fileRows = `
        ${
            showGroupLabels
                ? renderArchiveTableGroupRow(
                    archiveText('library.files')
                )
                : ''
        }

        ${files
            .map(file =>
                renderArchiveFileTableRow(
                    file,
                    showPaths
                )
            )
            .join('')}
      `;

    return `
        <div
          class="
            archive-table-wrap
          ">

          <table
            class="
              archive-table
            "
            aria-label="${escapeHtml(archiveText('library.filesAndFolders'))}">

            <thead>
              <tr>
                <th
                  class="
                    archive-col-check
                  ">

                <input
                  class="
                    albums-select-checkbox
                  "
                  type="checkbox"
                  data-archive-select-all
                  aria-label="${escapeHtml(archiveText('library.selectAllVisible'))}">
                <span class="archive-mobile-select-all">${escapeHtml(archiveText('library.selectAllVisible'))}</span>
                </th>

                <th
                  class="
                    archive-col-name
                  " ${state.archiveFileSort === 'name' ? `aria-sort="${state.archiveFileSortDirection === 'ascending' ? 'ascending' : 'descending'}"` : ''}>
                  ${sortHeader('name')}
                </th>

                <th
                  class="
                    archive-col-type
                  " ${state.archiveFileSort === 'type' ? `aria-sort="${state.archiveFileSortDirection === 'ascending' ? 'ascending' : 'descending'}"` : ''}>
                  ${sortHeader('type')}
                </th>

                <th
                  class="
                    archive-col-size
                  ">
                  ${escapeHtml(archiveText('library.columns.size'))}
                </th>

                <th
                  class="
                    archive-col-modified
                  " ${state.archiveFileSort === 'updated' ? `aria-sort="${state.archiveFileSortDirection === 'ascending' ? 'ascending' : 'descending'}"` : ''}>
                  ${sortHeader('updated')}
                </th>

                <th
                  class="
                    archive-col-favorite
                  "
                  aria-label="${escapeHtml(archiveText('library.favourite'))}">

                  ${icon.star}
                </th>

                <th
                  class="
                    archive-col-actions
                  ">
                </th>
              </tr>
            </thead>

            <tbody>
              ${folderRows}
              ${fileRows}
            </tbody>
          </table>
        </div>
      `;
}

function renderArchiveMobileItems(files, folders, showPaths)
{
    const selecting = archiveMobileSelectMode || state.archiveSelectedFileIds.length > 0
        || (state.archiveSelectedFolderIds || []).length > 0;
    const folderRows = folders.map(folder => {
        const checked = (state.archiveSelectedFolderIds || []).includes(folder.id);
        const folderName = archiveFolderDisplayName(folder);
        return `<li class="archive-mobile-item archive-mobile-folder ${checked ? 'is-checked' : ''}">
            ${selecting ? `<input class="albums-select-checkbox" type="checkbox" data-archive-folder-checkbox="${escapeHtml(folder.id)}" ${checked ? 'checked' : ''} aria-label="${escapeHtml(archiveText('library.selectNamed', { name: folderName }))}">` : ''}
            <button type="button" class="archive-mobile-item-main" data-archive-mobile-folder="${escapeHtml(folder.id)}" aria-current="${state.archiveSelectedFolderItemId === folder.id}" title="${escapeHtml(folderName)}">
                ${archiveFileIcon({ kind: 'folder' })}
                <span class="archive-mobile-item-copy"><strong data-user-content>${escapeHtml(folderName)}</strong>${folder.favorite ? `<small>${escapeHtml(archiveText('library.favourite'))}</small>` : ''}</span>
            </button>
            <button type="button" class="archive-mobile-item-more" data-archive-row-actions="folder" data-archive-row-id="${escapeHtml(folder.id)}" aria-label="${escapeHtml(archiveText('actions.folderActionsNamed', { name: folderName }))}">${icon.more}</button>
        </li>`;
    }).join('');
    const fileRows = files.map(file => {
        const checked = state.archiveSelectedFileIds.includes(file.id);
        const metadata = showPaths ? archiveFolderPath(file.folderId)
            : [formatMediaBytes(file.sizeBytes), archiveFormatDate(file.updatedAt || file.createdAt)].filter(Boolean).join(' · ');
        return `<li class="archive-mobile-item archive-mobile-file ${checked ? 'is-checked' : ''}">
            ${selecting ? `<input class="albums-select-checkbox" type="checkbox" data-archive-file-checkbox="${escapeHtml(file.id)}" ${checked ? 'checked' : ''} aria-label="${escapeHtml(archiveText('library.selectNamed', { name: file.name }))}">` : ''}
            <button type="button" class="archive-mobile-item-main" data-archive-mobile-file="${escapeHtml(file.id)}" aria-current="${state.archiveSelectedFileId === file.id}" title="${escapeHtml(file.name)}">
                ${state.archiveFileLayout === 'details' ? renderArchiveDetailsPreview(file) : archiveFileIcon(file)}
                <span class="archive-mobile-item-copy"><strong data-user-content>${escapeHtml(file.name)}</strong><small${showPaths ? ' data-user-content' : ''}>${escapeHtml(metadata)}</small></span>
            </button>
            <button type="button" class="archive-mobile-item-more" data-archive-row-actions="file" data-archive-row-id="${escapeHtml(file.id)}" aria-label="${escapeHtml(archiveText('actions.fileActionsNamed', { name: file.name }))}">${icon.more}</button>
        </li>`;
    }).join('');
    return `<div class="archive-mobile-items" aria-label="${escapeHtml(archiveText('library.filesAndFolders'))}">
        ${folders.length || files.length ? `<div class="archive-mobile-section-head"><button type="button" data-archive-mobile-select>${escapeHtml(selecting ? i18nT('common:actions.cancel') : archiveText('library.select'))}</button></div>${selecting ? `<label class="archive-mobile-select-all"><input type="checkbox" class="albums-select-checkbox" data-archive-select-all> ${escapeHtml(archiveText('library.selectAll'))}</label>` : ''}` : ''}
        ${folders.length ? `<section aria-label="${escapeHtml(archiveText('nav.folders'))}"><h2>${escapeHtml(archiveText('nav.folders'))}</h2><ul>${folderRows}</ul></section>` : ''}
        ${files.length ? `<section aria-label="${escapeHtml(archiveText('library.files'))}"><h2>${escapeHtml(archiveText('library.files'))}</h2><ul>${fileRows}</ul></section>` : ''}
    </div>`;
}

function renderArchiveFileTiles(files, folders)
{
    const bulkActive = (state.archiveSelectedFolderIds || []).length
        + (state.archiveSelectedFileIds || []).length > 1;
    const folderTiles = archiveSortFoldersForTable(folders).map(folder => {
        const checked = bulkActive && (state.archiveSelectedFolderIds || []).includes(folder.id);
        const folderName = archiveFolderDisplayName(folder);
        return `<div class="archive-tile archive-folder-tile ${checked ? 'is-checked' : ''} ${state.archiveSelectedFolderItemId === folder.id ? 'selected-detail' : ''}"
            data-archive-folder-row="${escapeHtml(folder.id)}" tabindex="0" aria-current="${state.archiveSelectedFolderItemId === folder.id}" aria-label="${escapeHtml(folder.favorite ? archiveText('library.favouriteNamed', { name: folderName }) : folderName)}">
            ${bulkActive ? `<input class="albums-select-checkbox archive-tile-select" type="checkbox" data-archive-folder-checkbox="${escapeHtml(folder.id)}" ${checked ? 'checked' : ''} aria-label="${escapeHtml(archiveText('library.selectNamed', { name: folderName }))}">` : ''}
            <button class="archive-row-icon-button archive-tile-more" type="button" data-archive-row-actions="folder" data-archive-row-id="${escapeHtml(folder.id)}" aria-label="${escapeHtml(archiveText('actions.folderActionsNamed', { name: folderName }))}">${icon.more}</button>
            <div class="archive-tile-art">${archiveFileIcon({ kind: 'folder' })}
                ${folder.favorite ? `<span class="archive-folder-favorite" aria-hidden="true">${icon.star}</span>` : ''}</div>
            <div class="archive-tile-copy">
                <div class="archive-tile-name-row"><strong data-user-content title="${escapeHtml(folderName)}">${escapeHtml(folderName)}</strong></div>
            </div>
        </div>`;
    }).join('');
    const fileTiles = files.map(file => {
        const checked = bulkActive && (state.archiveSelectedFileIds || []).includes(file.id);
        const preview = archiveFileKind(file) === 'img' ? ' data-archive-tile-preview' : '';
        return `<div class="archive-tile ${checked ? 'is-checked' : ''} ${state.archiveSelectedFileId === file.id ? 'selected-detail' : ''}"
            data-archive-file-row="${escapeHtml(file.id)}" tabindex="0" aria-current="${state.archiveSelectedFileId === file.id}" aria-label="${escapeHtml(file.name)}">
            ${bulkActive ? `<input class="albums-select-checkbox archive-tile-select" type="checkbox" data-archive-file-checkbox="${escapeHtml(file.id)}" ${checked ? 'checked' : ''} aria-label="${escapeHtml(archiveText('library.selectNamed', { name: file.name }))}">` : ''}
            <button class="archive-row-icon-button archive-tile-more" type="button" data-archive-row-actions="file" data-archive-row-id="${escapeHtml(file.id)}" aria-label="${escapeHtml(archiveText('actions.fileActionsNamed', { name: file.name }))}">${icon.more}</button>
            <div class="archive-tile-art"${preview}>${archiveFileIcon(file)}</div>
            <div class="archive-tile-copy">
                <div class="archive-tile-name-row"><strong data-user-content title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</strong>
                    ${file.favorite ? `<span class="archive-tile-favorite" aria-label="${escapeHtml(archiveText('library.favourite'))}">${icon.star}</span>` : ''}</div>
            </div>
        </div>`;
    }).join('');
    return `<div class="archive-tiles" aria-label="${escapeHtml(archiveText('library.filesAndFolders'))}">
        ${folders.length ? `<section><h2>${escapeHtml(archiveText('nav.folders'))}</h2><div class="archive-tile-grid archive-folder-grid">${folderTiles}</div></section>` : ''}
        ${files.length ? `<section><h2>${escapeHtml(archiveText('library.files'))}</h2><div class="archive-tile-grid">${fileTiles}</div></section>` : ''}
    </div>`;
}
function renderArchiveEmpty(
    title,
    copy,
    action = ''
)
{
    return `
        <div class="archive-empty">
          <div>
            <h2>
              ${escapeHtml(
                    title
                )}
            </h2>

            <p>
              ${escapeHtml(
                    copy
                )}
            </p>

            ${action}
          </div>
        </div>
      `;
}

function renderArchiveFileDropzone(
    folder = null
)
{
    const folderName =
        folder ? archiveFolderDisplayName(folder) : archiveText('library.allFiles');

    return `
        <button
          class="
            archive-empty
            archive-empty-dropzone
          "
          type="button"
          data-archive-empty-add-files
          aria-label="${escapeHtml(archiveText('dropzone.addFilesTo', { name: folderName }))}">

          <span
            class="
              archive-empty-dropzone-content
            ">

            <span
              class="
                archive-empty-dropzone-icon
              "
              aria-hidden="true">

              ${icon.import}
            </span>

            <strong
              class="
                archive-empty-dropzone-title
              ">

              ${escapeHtml(archiveText('dropzone.title'))}
            </strong>

            <span
              class="
                archive-empty-dropzone-copy
              ">

              ${escapeHtml(folder
                    ? archiveText('dropzone.copyFolder', { name: folderName })
                    : archiveText('dropzone.copyArchive'))}
            </span>

            <span
              class="
                button primary archive-empty-dropzone-action
              ">

              ${escapeHtml(archiveText('dropzone.choose'))}
            </span>
          </span>
        </button>
      `;
}

function renderArchiveFilesView()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive')) return renderArchiveFilesViewWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Archive');
    if (!trace) return renderArchiveFilesViewWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'detail', () => renderArchiveFilesViewWithDiagnosticsBody());
    return result;
}

function renderArchiveFilesViewWithDiagnosticsBody()
{
    const matchingFiles =
        archiveMatchingFiles();

    const files =
        archiveVisibleFiles(
            matchingFiles
        );

    const folders =
        archiveVisibleChildFolders(
            matchingFiles
        );

    const projection =
        archiveFolderMatchProjection(
            matchingFiles
        );
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Archive');
    if (trace)
    {
        appPerf.count(trace, 'archiveResultFiles', files.length);
        appPerf.count(trace, 'archiveResultFolders', folders.length);
        let images = 0, knownBytes = 0, bytes = 0;
        for (const file of files)
        {
            if (archiveFileKind(file) !== 'img') continue;
            images++;
            if (Number.isFinite(file.sizeBytes) && file.sizeBytes >= 0)
            {
                knownBytes++;
                bytes += file.sizeBytes;
            }
        }
        appPerf.count(trace, 'archiveImageCandidates', images);
        if (knownBytes)
        {
            appPerf.count(trace, 'archiveImageBytesKnown', knownBytes);
            appPerf.count(trace, 'archiveImageSourceBytes', bytes);
        }
    }

    const filtering =
        archiveFileFilteringActive();

    const flatResults =
        filtering
        && state.archiveFilterPresentation
          === 'flat';

    const currentFolder =
        archiveFolderById(
            state.archiveSelectedFolderId
        );

    const hasRows =
        files.length
        || folders.length;

    const emptyTitle =
        archiveText(flatResults ? 'empty.noFilesMatch' : 'empty.noFoldersMatch');

    const emptyCopy =
        archiveText('empty.changeFilters');

    const presentation = archiveFilesPresentation();
    return `
        <div class="archive-page archive-files-page" data-archive-files-presentation="${presentation}" data-archive-result-item-count="${files.length + folders.length}">
          <div class="archive-file-navigation">
            ${renderArchiveToolbar()}
            ${renderArchiveLocationRow()}
          </div>

          ${renderArchiveActiveFilterbar()}

          ${renderArchiveFilterResultsBar(
                matchingFiles.length
            )}

          ${renderArchiveSelectionBar(
                files
            )}

          ${presentation !== 'desktop' && (archiveMobileSelectMode || state.archiveSelectedFileIds.length || (state.archiveSelectedFolderIds || []).length) ? `<div class="archive-mobile-bulk"><strong>${escapeHtml(archiveBulkSelectionLabel())}</strong><button type="button" data-archive-mobile-bulk-actions ${state.archiveSelectedFileIds.length || (state.archiveSelectedFolderIds || []).length ? '' : 'disabled'}>${escapeHtml(archiveText('actions.actions'))}</button><button type="button" data-archive-mobile-select aria-label="${escapeHtml(i18nT('common:actions.cancel'))}">${icon.close}</button></div>` : ''}

          ${
                state.archiveFileLayout === 'images'
                    ? renderArchiveImageView(files)
                    : hasRows
                    ? `${presentation !== 'desktop' ? renderArchiveMobileItems(files, archiveSortFoldersForTable(folders), flatResults) : ''}${presentation !== 'mobile' ? (state.archiveFileLayout === 'tiles'
                        ? renderArchiveFileTiles(files, folders)
                        : renderArchiveFileTableDesktop(files, folders, flatResults, projection.matchingCountByFolder)) : ''}`
                    : filtering
                        ? renderArchiveEmpty(
                            emptyTitle,
                            emptyCopy
                        )
                        : renderArchiveFileDropzone(
                            currentFolder
                        )
            }
        </div>
      `;
}

function archiveToolbarIsSources()
{
    return state.archiveView
        === 'sources';
}

function archiveToolbarFilterCount()
{
    if (
        archiveToolbarIsSources()
    )
    {
        return [
            state.archiveSourceCategoryFilter
            && state.archiveSourceCategoryFilter
              !== 'all',

            state.archiveSourceConnectionFilter
            && state.archiveSourceConnectionFilter
              !== 'all',

            state.archiveSourceFavouriteOnly
        ]
            .filter(Boolean)
            .length;
    }

    return [
        Boolean(
            currentArchiveSourceTargetFilter()
        ),
        state.archiveSearchScope
          === 'all',

        state.archiveFileTypeFilter
          && state.archiveFileTypeFilter
            !== 'all',

        state.archiveLinkFilter
          && state.archiveLinkFilter
            !== 'all'
    ]
        .filter(Boolean)
        .length;
}

function archiveToolbarSearchPlaceholder()
{
    if (
        archiveToolbarIsSources()
    )
    {
        return archiveText('search.sources');
    }

    if (
        state.archiveView
          === 'favorites'
    )
    {
        return archiveText(state.archiveSearchScope === 'all' ? 'search.favourites' : 'search.favouritesInFolder');
    }

    return archiveText(state.archiveSearchScope === 'all' ? 'search.allFiles' : 'search.thisFolder');
}

let archiveMobileSearchOpen = false;
let archiveMobileSelectMode = false;

function renderArchiveToolbar()
{
    const sourcesView =
        archiveToolbarIsSources();

    const activeFilterCount =
        archiveToolbarFilterCount();

    const searchPlaceholder =
        archiveToolbarSearchPlaceholder();

    return `
        <div
          class="
            archive-toolbar ${sourcesView ? '' : 'archive-files-toolbar'} ${archiveMobileSearchOpen ? 'mobile-search-open' : ''}
          "
          aria-label="${escapeHtml(archiveText(sourcesView ? 'toolbar.sourceControls' : 'toolbar.fileControls'))}">

          ${sourcesView ? '' : '<div class="archive-toolbar-main">'}
          <div
            class="
              archive-toolbar-left
            ">

            ${sourcesView ? '' : `<button class="archive-mobile-search-trigger ${state.archiveSearch?.trim() ? 'has-query' : ''}" type="button" data-archive-mobile-search-open aria-expanded="${archiveMobileSearchOpen}" aria-controls="archiveSearch" aria-label="${escapeHtml(state.archiveSearch?.trim() ? archiveText('search.filesNamed', { query: state.archiveSearch.trim() }) : archiveText('search.files'))}" title="${escapeHtml(state.archiveSearch?.trim() ? archiveText('search.filesNamed', { query: state.archiveSearch.trim() }) : archiveText('search.files'))}">${icon.search}</button>`}

            <label
              class="
                app-search-field
              "
              aria-label="${escapeHtml(archiveText(sourcesView ? 'search.sourcesLabel' : 'search.files'))}">

              ${icon.search}

              <input
                id="archiveSearch"
                type="search"
                data-archive-search
                value="${escapeHtml(
                    state.archiveSearch
                  || ''
                )}"
                placeholder="${escapeHtml(
                    searchPlaceholder
                )}">
            </label>
            ${sourcesView ? '' : `<button class="archive-mobile-search-close" type="button" data-archive-mobile-search-close aria-label="${escapeHtml(i18nT('common:actions.close'))}" title="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>`}
          </div>

          <div
            class="
              archive-toolbar-right
            ">

            <button
              class="
                module-filter-button
                ${
                    activeFilterCount
                        ? 'active'
                        : ''
                }
              "
              type="button"
              id="archiveFilterButton"
              aria-label="${escapeHtml(activeFilterCount
                    ? archiveText('toolbar.filtersActive', { count: activeFilterCount })
                    : archiveText(sourcesView ? 'toolbar.openSourceFilters' : 'toolbar.openFileFilters'))}"
              aria-expanded="false">

              <span
                class="
                  module-filter-icon
                "
                aria-hidden="true">

                ${
                    activeFilterCount
                        ? icon.filterclear
                        : icon.filter
                }
              </span>

              <span>
                ${escapeHtml(archiveText('toolbar.filters'))}
              </span>

              ${
                    activeFilterCount
                        ? `
                    <span
                      class="
                        module-filter-count
                      ">

                      ${activeFilterCount}
                    </span>
                  `
                        : ''
                }
            </button>
            ${renderAppSortControl({
                id: 'archiveSort',
                field:
                sourcesView
                    ? state.archiveSourceSort
                    : state.archiveFileSort,
                direction:
                sourcesView
                    ? state.archiveSourceSortDirection
                    : state.archiveFileSortDirection,
                ariaLabel:
                archiveText(sourcesView ? 'toolbar.sortSources' : 'toolbar.sortFiles'),
                options:
                sourcesView
                    ? APP_SORT_OPTIONS.archiveSources
                    : APP_SORT_OPTIONS.archiveFiles
            })}
            ${sourcesView ? '' : `<div class="archive-layout-switch" role="group" aria-label="${escapeHtml(archiveText('toolbar.fileView'))}">
                <button class="toolbar-button archive-layout-button ${state.archiveFileLayout === 'details' ? 'active' : ''}" type="button" data-archive-file-layout="details" aria-label="${escapeHtml(archiveText('toolbar.layouts.details'))}" title="${escapeHtml(archiveText('toolbar.layouts.details'))}" aria-pressed="${state.archiveFileLayout === 'details'}">${icon.list}</button>
                <button class="toolbar-button archive-layout-button ${state.archiveFileLayout === 'tiles' ? 'active' : ''}" type="button" data-archive-file-layout="tiles" aria-label="${escapeHtml(archiveText('toolbar.layouts.tiles'))}" title="${escapeHtml(archiveText('toolbar.layouts.tiles'))}" aria-pressed="${state.archiveFileLayout === 'tiles'}">${icon.grid}</button>
                <button class="toolbar-button archive-layout-button ${state.archiveFileLayout === 'images' ? 'active' : ''}" type="button" data-archive-file-layout="images" aria-label="${escapeHtml(archiveText('toolbar.layouts.images'))}" title="${escapeHtml(archiveText('toolbar.layouts.images'))}" aria-pressed="${state.archiveFileLayout === 'images'}">${icon.archiveImages}</button>
            </div>`}
            ${sourcesView ? '' : `<label class="archive-view-picker" title="${escapeHtml(archiveText('toolbar.fileView'))}">${state.archiveFileLayout === 'images' ? icon.archiveImages : state.archiveFileLayout === 'tiles' ? icon.grid : icon.list}<select data-archive-layout-select aria-label="${escapeHtml(archiveText('toolbar.fileView'))}">${['details', 'tiles', 'images'].map(value => `<option value="${value}" ${state.archiveFileLayout === value ? 'selected' : ''}>${escapeHtml(archiveText(`toolbar.layouts.${value}`))}</option>`).join('')}</select>${icon.chevron}</label>`}
            ${sourcesView ? '' : '</div></div><div class="archive-toolbar-create">'}
            ${sourcesView ? '' : `<div class="archive-file-create-actions">${renderArchiveFilesHeaderActions()}</div>`}
            ${sourcesView ? '' : `<button class="button primary archive-mobile-add-files" type="button" data-archive-mobile-add-menu aria-label="${escapeHtml(archiveText('actions.add'))}" aria-expanded="false">${icon.plus}<span>${escapeHtml(archiveText('actions.add'))}</span></button>`}
          </div>
        </div>
      `;
}

let archiveFilterReturnFocus =
    null;

function closeArchiveFilterPopover({
    restoreFocus =
        false
} = {})
{
    const panel = document.getElementById('archiveFilterPopover');
    abortPopoverDismissLifecycle(panel);
    panel?.remove();
    document.getElementById('archiveFilterButton')?.setAttribute('aria-expanded', 'false');

    if (
        restoreFocus
        && archiveFilterReturnFocus
            ?.isConnected
    )
    {
        archiveFilterReturnFocus.focus({
            preventScroll:
            true
        });
    }

    archiveFilterReturnFocus =
        null;
}

function openArchiveFilterPopover(
    anchor
)
{
    if (document.getElementById('archiveFilterPopover'))
    {
        closeArchiveFilterPopover();
        return;
    }
    closeArchiveFilterPopover();
    closeAlbumsFilterPopover();
    closePeopleFilterPopover();
    closeMenu();

    archiveFilterReturnFocus =
        anchor;
    anchor.setAttribute('aria-expanded', 'true');

    const sourcesView =
        archiveToolbarIsSources();

    const schema =
        sourcesView
            ? archiveSourceFilterSchema
            : archiveFileFilterSchema;

    const values =
        sourcesView
            ? {
                sourceCategory:
                state.archiveSourceCategoryFilter
                || 'all',

                sourceConnections:
                state.archiveSourceConnectionFilter
                || 'all',

                sourceFavouriteOnly:
                Boolean(
                    state.archiveSourceFavouriteOnly
                )
            }
            : archiveFileFiltersWithDefaults();

    const prefix =
        sourcesView
            ? 'archive-source-filter'
            : 'archive-file-filter';

    const panel =
        document.createElement(
            'div'
        );

    panel.className =
        'shared-filter-panel archive-shared-filter-popover';

    panel.id =
        'archiveFilterPopover';

    panel.setAttribute(
        'role',
        'dialog'
    );

    panel.setAttribute(
        'aria-label',
        archiveText(sourcesView ? 'filters.titleSources' : 'filters.titleFiles')
    );

    panel.innerHTML = `
        <div class="shared-filter-panel-header" data-i18n-migrated>
          <div>
            <h3>
              ${escapeHtml(archiveText(sourcesView ? 'filters.titleSources' : 'filters.titleFiles'))}
            </h3>

            <p>
              ${escapeHtml(archiveText(sourcesView ? 'filters.introSources' : 'filters.introFiles'))}
            </p>
          </div>

          <button
            class="control-icon-button shared-filter-panel-close"
            type="button"
            aria-label="${escapeHtml(i18nT('common:actions.close'))}"
            data-archive-filter-close>

            ${icon.close}
          </button>
        </div>

        <div class="shared-filter-panel-body">
          ${renderSharedFilterFields({
                schema,
                values,
                prefix
            })}
        </div>

        <div class="shared-filter-panel-footer" data-i18n-migrated>
          <button
            class="text-action"
            type="button"
            data-archive-filter-reset>

            ${escapeHtml(archiveText('filters.clear'))}
          </button>

          <div class="shared-filter-panel-actions">
            <button
              class="button secondary"
              type="button"
              data-archive-filter-cancel>

              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-archive-filter-apply>

              ${escapeHtml(archiveText('filters.apply'))}
            </button>
          </div>
        </div>
      `;

    document.body.appendChild(
        panel
    );

    // Shared filter field builders still carry legacy static text (#309).
    localizeUI(panel);

    const controller =
        bindSharedFilterFields(
            panel,
            {
                schema,
                values,
                prefix
            }
        );

    panel
        .querySelector(
            '[data-archive-filter-reset]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                controller?.reset();
            }
        );

    panel
        .querySelector(
            '[data-archive-filter-close]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closeArchiveFilterPopover({
                    restoreFocus:
                true
                });
            }
        );

    panel
        .querySelector(
            '[data-archive-filter-cancel]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                closeArchiveFilterPopover({
                    restoreFocus:
                true
                });
            }
        );

    panel
        .querySelector(
            '[data-archive-filter-apply]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const errors =
                    controller?.getErrors()
              || [];

                if (errors.length)
                {
                    controller
                        ?.focusFirstInvalid();

                    return;
                }

                const nextValues =
                    controller?.getValues()
              || values;

                if (sourcesView)
                {
                    state.archiveSourceCategoryFilter =
                        nextValues.sourceCategory
                || 'all';

                    state.archiveSourceConnectionFilter =
                        nextValues.sourceConnections
                || 'all';

                    state.archiveSourceFavouriteOnly =
                        Boolean(
                            nextValues
                                .sourceFavouriteOnly
                        );

                    state.archiveSelectedSourceId =
                        null;
                }
                else
                {
                    const wasFiltering =
                        archiveFileFilteringActive();

                    state.archiveFileFilters =
                        archiveFileFiltersWithDefaults(
                            nextValues
                        );

                    state.archiveFilterScopeFolderId =
                        nextValues.scope === 'folder'
                            ? archiveNormalizeFolderId(
                                state.archiveSelectedFolderId
                            )
                            : null;

                    if (
                        state.archiveView
                  === 'favorites'
                && !nextValues
                    .favouriteOnly
                    )
                    {
                        state.archiveView =
                            'files';
                    }

                    /*
              * Start a newly filtered hierarchy at
              * its logical root.
              */
                    if (
                        !wasFiltering
                || state.archiveFilterPresentation
                  === 'folders'
                    )
                    {
                        state.archiveSelectedFolderId =
                            nextValues.scope === 'folder'
                                ? state
                                    .archiveFilterScopeFolderId
                                : null;
                    }

                    state.archiveSelectedFolderItemId =
                        null;

                    state.archiveSelectedFileId =
                        null;

                    state.archiveSelectedFileIds =
                        [];
                }

                closeArchiveFilterPopover();
                renderArchive();
            }
        );

    positionSharedFilterPanel(
        panel,
        anchor
    );

    requestAnimationFrame(() =>
    {
        if (window.innerWidth <= 640)
            panel.querySelector('[data-archive-filter-close]')?.focus({ preventScroll: true });
        else
            panel.querySelector('[data-shared-filter-select]')?.focus({ preventScroll: true });
    });

    bindPopoverDismissLifecycle(
        panel,
        anchor,
        closeArchiveFilterPopover,
        {
            listenEscape: true,
            triggerSelector: '#archiveFilterButton'
        }
    );
}

function archiveActiveToolbarFilters()
{
    if (
        archiveToolbarIsSources()
    )
    {
        const filters =
            [];

        const targetFilter =
            currentArchiveSourceTargetFilter();

        if (targetFilter)
        {
            filters.push({
                key:
              'sourceTarget',

                label:
              archiveText('filters.connectedTo', {
                  name: connectedSourceTargetLabel(targetFilter.targetType, targetFilter.target)
              })
            });
        }
        if (
            state.archiveSourceCategoryFilter
          && state.archiveSourceCategoryFilter
            !== 'all'
        )
        {
            filters.push({
                key:
              'sourceCategory',

                label:
              localizedSourceCategoryLabel(
                  state
                      .archiveSourceCategoryFilter
              )
            });
        }
        if (
            state.archiveSourceConnectionFilter
          && state.archiveSourceConnectionFilter
            !== 'all'
        )
        {
            filters.push({
                key:
              'sourceConnections',

                label:
              archiveText(state.archiveSourceConnectionFilter === 'linked'
                  ? 'filters.options.withConnections'
                  : 'filters.options.withoutConnections')
            });
        }
        if (
            state.archiveSourceFavouriteOnly
        )
        {
            filters.push({
                key:
              'sourceFavouriteOnly',

                label:
              archiveText('filters.favouriteSources')
            });
        }

        return filters;
    }

    const filters =
        archiveEffectiveFileFilters();

    return archiveFileFilterSchema
        .filter(definition =>
            sharedFilterValueIsActive(
                definition,
                filters[
                    definition.key
                ]
            )
        )
        .map(definition =>
        {
            let label;

            if (
                definition.control
              === 'boolean'
            )
            {
                label =
                    definition.checkboxLabel
              || definition.label;
            }
            else
            {
                label =
                    sharedFilterDisplayValue(
                        definition,
                        filters[
                            definition.key
                        ]
                    );
            }

            return {
                key:
              definition.key,

                label
            };
        });
}

function renderArchiveActiveFilterbar()
{
    const filters =
        archiveActiveToolbarFilters();

    if (!filters.length)
    {
        return '';
    }

    return `
        <div
          class="
            module-active-filterbar
          "
          aria-label="${escapeHtml(archiveText('filters.active'))}">

          ${filters
                .map(filter => `
              <span
                class="
                  filter-chip
                  active-filter-chip
                ">

                <span
                  class="
                    active-filter-chip-copy
                  "
                  ${['personIds', 'placeIds', 'sourceId', 'sourceTarget'].includes(filter.key) ? 'data-user-content' : ''}>

                  ${escapeHtml(
                        filter.label
                    )}
                </span>

                <button
                  class="
                    active-filter-chip-remove
                  "
                  type="button"
                  data-archive-remove-filter="${escapeHtml(
                        filter.key
                    )}"
                  aria-label="${escapeHtml(sharedFilterRemoveValueLabel(filter.label))}"
                  title="${escapeHtml(archiveText('filters.remove'))}">

                  ${icon.close}
                </button>
              </span>
            `)
                .join('')}

          <span
            class="
              active-filter-actions
            ">

            <button
              class="text-action"
              type="button"
              id="archiveClearFilters">

              ${escapeHtml(archiveText('filters.clearAll'))}
            </button>
          </span>
        </div>
      `;
}

function removeArchiveToolbarFilter(
    key
)
{
    if (key === 'sourceTarget')
    {
        state.archiveSourceTargetFilter =
            null;

        state.archiveSelectedSourceId =
            null;

        renderArchive();

        return;
    }
    if (
        key === 'sourceCategory'
    )
    {
        state.archiveSourceCategoryFilter =
            'all';

        state.archiveSelectedSourceId =
            null;

        renderArchive();

        return;
    }
    if (
        key === 'sourceConnections'
    )
    {
        state.archiveSourceConnectionFilter =
            'all';

        state.archiveSelectedSourceId =
            null;

        renderArchive();

        return;
    }
    if (
        key === 'sourceFavouriteOnly'
    )
    {
        state.archiveSourceFavouriteOnly =
            false;

        state.archiveSelectedSourceId =
            null;

        renderArchive();

        return;
    }

    const definition =
        sharedFilterDefinitionByKey(
            archiveFileFilterSchema,
            key
        );

    if (!definition)
    {
        return;
    }

    const defaults =
        archiveFileFiltersWithDefaults(
            {}
        );

    state.archiveFileFilters = {
        ...archiveFileFiltersWithDefaults(),
        [key]:
          defaults[key]
    };

    if (key === 'scope')
    {
        state.archiveFilterScopeFolderId =
            null;
    }

    if (
        key === 'favouriteOnly'
        && state.archiveView
          === 'favorites'
    )
    {
        state.archiveView =
            'files';
    }

    state.archiveSelectedFileId =
        null;

    state.archiveSelectedFileIds =
        [];

    renderArchive();
}

function clearArchiveToolbarFilters()
{
    if (
        archiveToolbarIsSources()
    )
    {
        state.archiveSourceCategoryFilter =
            'all';
        state.archiveSourceConnectionFilter =
            'all';
        state.archiveSourceFavouriteOnly =
            false;
        state.archiveSourceTargetFilter = null;
        state.archiveSelectedSourceId =
            null;
    }
    else
    {
        state.archiveFileFilters =
            archiveFileFiltersWithDefaults(
                {}
            );

        state.archiveFilterScopeFolderId =
            null;

        state.archiveFilterPresentation =
            'flat';

        if (
            state.archiveView
            === 'favorites'
        )
        {
            state.archiveView =
                'files';
        }

        state.archiveSelectedFileId =
            null;

        state.archiveSelectedFileIds =
            [];
    }

    renderArchive();
}

function archiveSourceConnectionCount(
    source
)
{
    if (!source)
    {
        return 0;
    }

    return sourceLinksForSource(
        source.id,
        '',
        source.projectId
    ).length;
}

function archiveSourceOriginLabel(
    source
)
{
    if (!source)
    {
        return archiveText('sources.record');
    }

    const values =
        [
            archiveSourceDisplayField(source, 'providedBy'),
            archiveSourceCustodialPlaceDisplayLabel(source)
        ]
            .map(value =>
                String(value || '').trim()
            )
            .filter(
                (
                    value,
                    index,
                    records
                ) =>
                    value
              && records.indexOf(value)
                === index
            );

    return values.join(' · ');
}

function archiveSourceWebsiteHost(
    value
)
{
    const normalized =
        String(value || '').trim();

    if (!normalized)
    {
        return '';
    }

    try
    {
        return new URL(
            normalized
        )
            .hostname
            .replace(
                /^www\./i,
                ''
            );
    }
    catch
    {
        return normalized;
    }
}

function archiveSourceReferenceLabel(
    source
)
{
    if (!source)
    {
        return '';
    }

    const values =
        [
            archiveSourceDisplayField(source, 'reference'),
            archiveSourceWebsiteHost(
                source.url
            )
        ]
            .map(value =>
                String(value || '').trim()
            )
            .filter(
                (
                    value,
                    index,
                    records
                ) =>
                    value
              && records.indexOf(value)
                === index
            );

    return values.join(' · ');
}


function archiveSourceCategoryGroups(sources)
{
    const groups = [
        ...SOURCE_CATEGORIES.map(category => ({
            key: category.value,
            label: localizedSourceCategoryLabel(category.value),
            sources: []
        })),
        { key: 'uncategorized', label: archiveText('sources.notCategorized'), sources: [] }
    ];
    const byCategory = new Map(groups.map(group => [group.key, group]));
    (sources || []).forEach(source =>
    {
        const key = SOURCE_CATEGORY_BY_VALUE.has(source.category)
            ? source.category : 'uncategorized';
        byCategory.get(key).sources.push(source);
    });
    // Preserve the shared Sort control order within each category.
    return groups.filter(group => group.sources.length > 0);
}

function archiveSourceGroupPreferences()
{
    const projectId = currentProjectId();
    const preferences = state.archiveSourceExpandedGroups;

    if (!Object.prototype.hasOwnProperty.call(preferences, projectId))
    {
        const groups = archiveSourceCategoryGroups(archiveProjectSources());
        const largest = groups.reduce((best, group) =>
            !best || group.sources.length > best.sources.length ? group : best,
        null);
        preferences[projectId] = largest ? { [largest.key]: true } : {};
    }

    return preferences[projectId];
}

function renderArchiveSourceRow(source)
{
    const selected = state.archiveSelectedSourceId === source.id;
    const title = archiveSourceDisplayTitle(source);
    const summary = [
        archiveSourceOriginLabel(source),
        archiveSourceReferenceLabel(source)
    ].filter(Boolean).join(' · ');
    const connectionCount = archiveSourceConnectionCount(source);
    const connectionsLabel = archiveText('sources.connectionsCount', { count: connectionCount });

    return `
        <div class="archive-source-entry ${selected ? 'selected-detail' : ''}"
          data-archive-source-row="${escapeHtml(source.id)}"
          role="listitem" tabindex="0" aria-label="${escapeHtml(title)}"
          ${selected ? 'aria-current="true"' : ''}>
          <div class="archive-source-entry-main">
            <strong data-user-content title="${escapeHtml(title)}">${escapeHtml(title)}</strong>
            ${summary
                ? `<span data-user-content title="${escapeHtml(summary)}">${escapeHtml(summary)}</span>`
                : ''}
          </div>
          <span class="archive-source-entry-connections"
            title="${escapeHtml(connectionsLabel)}"
            aria-label="${escapeHtml(connectionsLabel)}">
            <span>${escapeHtml(archiveText('sources.connectionsLabel'))}</span>
            <strong>${connectionCount}</strong>
          </span>
          <div class="archive-source-entry-actions">
            <button class="archive-row-icon-button ${source.favorite ? 'active' : ''}"
              type="button" data-archive-source-favorite="${escapeHtml(source.id)}"
              aria-label="${escapeHtml(archiveText(source.favorite
                  ? 'actions.removeSourceFromFavourites'
                  : 'actions.addSourceToFavourites'))}">
              ${icon.star}
            </button>
            <button class="archive-row-icon-button" type="button"
              data-archive-row-actions="source"
              data-archive-row-id="${escapeHtml(source.id)}"
              aria-label="${escapeHtml(archiveText('actions.sourceActions'))}">
              ${icon.more}
            </button>
          </div>
        </div>
      `;
}

function archiveSourceResultsNarrowed()
{
    return Boolean(
        String(state.archiveSearch || '').trim()
        || state.archiveSourceCategoryFilter !== 'all'
        || state.archiveSourceConnectionFilter !== 'all'
        || state.archiveSourceFavouriteOnly
        || state.archiveSourceTargetFilter
    );
}

function renderArchiveSourceGroups(sources)
{
    const groups = archiveSourceCategoryGroups(sources);
    const expanded = archiveSourceGroupPreferences();
    const revealing = archiveSourceResultsNarrowed();

    return `
        <div class="archive-source-groups" role="region"
          aria-label="${escapeHtml(archiveText('nav.sources'))}">
          ${groups.map(group => `
            <details class="archive-source-group"
              data-archive-source-group="${escapeHtml(group.key)}"
              ${revealing || expanded[group.key] ? 'open' : ''}>
              <summary>
                <strong>${escapeHtml(group.label)}</strong>
                <span class="archive-source-group-count">${group.sources.length}</span>
              </summary>
              <div class="archive-source-group-rows" role="list">
                ${group.sources.map(renderArchiveSourceRow).join('')}
              </div>
            </details>
          `).join('')}
        </div>
      `;
}

function renderArchiveSourcesView()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive')) return renderArchiveSourcesViewWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Archive');
    if (!trace) return renderArchiveSourcesViewWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'detail', () => renderArchiveSourcesViewWithDiagnosticsBody());
    return result;
}

function renderArchiveSourcesViewWithDiagnosticsBody()
{
    const sources =
        archiveFilteredSources();

    return `
        <div
          class="
            archive-page
          ">

          ${renderArchivePageHead({
                title:
              archiveText('nav.sources'),

                subtitle:
              archiveSourcesViewSubtitle(),

                actions:
              renderArchiveSourcesHeaderActions()
            })}

          ${renderArchiveToolbar()}

          ${renderArchiveActiveFilterbar()}

          ${
                sources.length
                    ? renderArchiveSourceGroups(
                        sources
                    )
                    : renderArchiveEmpty(
                        archiveText('empty.noSources'),

                        archiveText(state.archiveSearch ? 'empty.noSourcesSearch' : 'empty.noSourcesCreate')
                    )
            }
        </div>
      `;
}
