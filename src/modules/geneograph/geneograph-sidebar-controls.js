// Geneograph sidebar controls: layers, search and board panels.

let geneoLayerSearchTimer = null;

// Leaves the open canvas for the canvas library, in the collection it was opened
// from. The canvas keeps its view, and Back returns to it.
function openGeneographLibrary()
{
    if (typeof appPerf !== 'undefined') appPerf.geneoGestureEnd?.('canceled');
    appNavigationMarkIntent();
    captureGeneographViewport();
    cancelGeneographConnectionDraft();
    state.geneoView = 'home';
    selectGeneographCanvas();
    render();
}

function bindGeneographSidebarControls({ listOnly = false } = {})
{
    geneoCancelLayerDrag();
    if (!listOnly)
    {
        const layerList = sidebar.querySelector('.geneo-layer-list');
        layerList?.addEventListener('dragover', event =>
        {
            if (!geneoLayerDrag) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = geneoUpdateLayerDrop(event.clientX, event.clientY) ? 'move' : 'none';
        });
        layerList?.addEventListener('drop', event =>
        {
            if (!geneoLayerDrag) return;
            event.preventDefault(); geneoUpdateLayerDrop(event.clientX, event.clientY); geneoFinishLayerDrop();
        });
        layerList?.addEventListener('dragleave', event =>
        {
            if (geneoLayerDrag && !layerList.contains(event.relatedTarget))
            {
                geneoLayerDrag.targetId = '';
                layerList.querySelectorAll('.layer-drop-before, .layer-drop-after').forEach(element => element.classList.remove('layer-drop-before', 'layer-drop-after'));
            }
        });
    }
    if (
        !sidebar.dataset
            .geneoLayerRenameBound
    )
    {
        sidebar.dataset
            .geneoLayerRenameBound = 'true';

        /*
        * The sidebar contents are replaced after
        * selection. Detect the second mouse press
        * from the persistent sidebar element.
        */
        sidebar.addEventListener(
            'mousedown',
            event =>
            {
                if (
                    event.button !== 0
              || event.detail !== 2
                )
                {
                    return;
                }

                const handle =
                    event.target.closest?.(
                        '[data-geneo-layer-rename-handle]'
                    );

                if (!handle) return;

                const nodeRow =
                    handle.closest(
                        '[data-geneo-layer]'
                    );

                const connectionRow =
                    handle.closest(
                        '[data-geneo-layer-connection]'
                    );

                if (!nodeRow && !connectionRow)
                {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();

                if (nodeRow)
                {
                    beginGeneographLayerRename(
                        'node',
                        nodeRow.dataset.geneoLayer
                    );
                }
                else
                {
                    beginGeneographLayerRename(
                        'connection',
                        connectionRow.dataset
                            .geneoLayerConnection
                    );
                }
            },
            true
        );
    }
    if (!listOnly)
    {
        sidebar.querySelector('[data-geneo-skip-to-tools]')?.addEventListener('click', focusGeneographToolbar);
        sidebar.querySelector('[data-geneo-all-boards]')?.addEventListener('click', openGeneographLibrary);
        sidebar.querySelector('[data-geneo-item-filter-trigger]')?.addEventListener('click', event =>
        {
            state.geneoItemFilterOpen = !state.geneoItemFilterOpen;
            const menu = sidebar.querySelector('[data-geneo-item-filter-menu]');
            if (menu) menu.hidden = !state.geneoItemFilterOpen;
            event.currentTarget.setAttribute('aria-expanded', String(state.geneoItemFilterOpen));
            if (state.geneoItemFilterOpen) menu?.querySelector('input')?.focus();
        });
        sidebar.querySelectorAll('[data-geneo-item-filter-type]').forEach(input => input.addEventListener('change', () =>
        {
            state.geneoItemFilter.types = [...sidebar.querySelectorAll('[data-geneo-item-filter-type]:checked')]
                .map(item => item.dataset.geneoItemFilterType);
            refreshGeneographSidebarOnly({
                action: 'layerFilter',
                preserveFocusSelector: `[data-geneo-item-filter-type="${input.dataset.geneoItemFilterType}"]`
            });
        }));
        sidebar.querySelectorAll('[data-geneo-item-filter-status]').forEach(input => input.addEventListener('change', () =>
        {
            state.geneoItemFilter.status = input.dataset.geneoItemFilterStatus;
            refreshGeneographSidebarOnly({
                action: 'layerFilter',
                preserveFocusSelector: `[data-geneo-item-filter-status="${input.dataset.geneoItemFilterStatus}"]`
            });
        }));
        if (!sidebar.dataset.geneoItemFilterDismissBound)
        {
            sidebar.dataset.geneoItemFilterDismissBound = 'true';
            document.addEventListener('pointerdown', event =>
            {
                if (!state.geneoItemFilterOpen || event.target.closest?.('[data-geneo-item-filter-trigger], [data-geneo-item-filter-menu]')) return;
                state.geneoItemFilterOpen = false;
                const menu = sidebar.querySelector('[data-geneo-item-filter-menu]');
                if (menu) menu.hidden = true;
                sidebar.querySelector('[data-geneo-item-filter-trigger]')?.setAttribute('aria-expanded', 'false');
            });
            document.addEventListener('keydown', event =>
            {
                if (event.key !== 'Escape' || !state.geneoItemFilterOpen) return;
                event.preventDefault();
                state.geneoItemFilterOpen = false;
                const menu = sidebar.querySelector('[data-geneo-item-filter-menu]');
                if (menu) menu.hidden = true;
                const trigger = sidebar.querySelector('[data-geneo-item-filter-trigger]');
                trigger?.setAttribute('aria-expanded', 'false');
                trigger?.focus({ preventScroll: true });
            });
        }
        sidebar.querySelector('#geneoLayerSearch')?.addEventListener('input', event =>
        {
            state.geneoLayerSearch = event.target.value;
            if (geneoLayerSearchTimer) clearTimeout(geneoLayerSearchTimer);
            const run = () =>
            {
                geneoLayerSearchTimer = null;
                refreshGeneographSidebarOnly({ action: 'layerSearch', listOnly: true });
            };
            if (!state.geneoLayerSearch) run();
            else geneoLayerSearchTimer = setTimeout(run, 120);
        });
    }
    sidebar.querySelectorAll('[data-geneo-item-filter-clear]').forEach(button => button.addEventListener('click', () =>
    {
        if (geneoLayerSearchTimer) { clearTimeout(geneoLayerSearchTimer); geneoLayerSearchTimer = null; }
        state.geneoItemFilter = { types: [], status: 'all' };
        state.geneoLayerSearch = '';
        state.geneoItemFilterOpen = false;
        refreshGeneographSidebarOnly({
            action: 'layerFilter',
            preserveFocusSelector: '#geneoLayerSearch'
        });
    }));
}

// Rows come and go while the list is scrolled, so each group is bound when it is added.
function bindGeneographLayerRows(root)
{
    root.querySelectorAll('[data-geneo-layer-connection]').forEach(row => row.addEventListener('dragstart', event => event.preventDefault()));
    root.querySelectorAll('[data-geneo-collapse-connections]').forEach(button => button.addEventListener('click', () =>
    {
        const expanded = geneoConnectionDisclosureState.get(selectedGeneographBoard().id);
        const id = button.dataset.geneoCollapseConnections;
        if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
        refreshGeneographSidebarOnly({ action: null, preserveFocusSelector: `[data-geneo-collapse-connections="${CSS.escape(id)}"]` });
    }));
    root
        .querySelectorAll(
            '[data-geneo-layer]'
        )
        .forEach(row =>
        {
            row.addEventListener(
                'click',
                event =>
                {
                    if (
                        event.target.closest(
                            'button,input'
                        )
                    )
                    {
                        return;
                    }

                    const nodeId = row.dataset.geneoLayer;
                    const boardId = selectedGeneographBoard()?.id;
                    if (event.shiftKey && !event.ctrlKey && !event.metaKey)
                    {
                        const displayedIds = geneoLayerList.items
                            .filter(item => item.kind === 'node').map(item => item.id);
                        const anchorId = geneoLayerRangeAnchor?.boardId === boardId
                            ? geneoLayerRangeAnchor.nodeId : null;
                        setGeneographNodeSelection(geneoLayerRangeIds(displayedIds, anchorId, nodeId), nodeId);
                        if (!displayedIds.includes(anchorId)) geneoLayerRangeAnchor = { boardId, nodeId };
                    }
                    else
                    {
                        selectGeneographNode(nodeId, { toggle: event.ctrlKey || event.metaKey });
                        if (!event.ctrlKey && !event.metaKey) geneoLayerRangeAnchor = { boardId, nodeId };
                    }
                    refreshGeneographSelection('layerSelection');
                }
            );

            row.addEventListener(
                'keydown',
                event =>
                {
                    if (
                        event.target.closest('button,input')
                    )
                    {
                        return;
                    }

                    if (event.key === 'F2')
                    {
                        event.preventDefault();

                        beginGeneographLayerRename(
                            'node',
                            row.dataset.geneoLayer
                        );

                        return;
                    }

                    if (
                        event.key !== 'Enter'
                && event.key !== ' '
                    )
                    {
                        return;
                    }

                    event.preventDefault();

                    selectGeneographNode(
                        row.dataset.geneoLayer,
                        {
                            toggle:
                    event.shiftKey
                    || event.ctrlKey
                    || event.metaKey
                        }
                    );

                    refreshGeneographSelection('layerSelection');
                }
            );

            bindGeneoLayerRow(row);
        });
    root
        .querySelectorAll(
            '[data-geneo-layer-connection]'
        )
        .forEach(row =>
        {
            bindGeneoConnectionContextMenu(row, 'sidebar');
            row.addEventListener(
                'click',
                event =>
                {
                    if (
                        event.target.closest('button,input')
                    )
                    {
                        return;
                    }

                    selectGeneographConnection(
                        row.dataset
                            .geneoLayerConnection,
                        null,
                        {
                            toggle:
                    event.shiftKey
                    || event.ctrlKey
                    || event.metaKey
                        }
                    );

                    refreshGeneographSelection('layerSelection');
                }
            );

            row.addEventListener(
                'keydown',
                event =>
                {
                    if (
                        event.target.closest('button,input')
                    )
                    {
                        return;
                    }

                    if (event.key === 'F2')
                    {
                        event.preventDefault();

                        beginGeneographLayerRename(
                            'connection',
                            row.dataset
                                .geneoLayerConnection
                        );

                        return;
                    }

                    if (
                        event.key !== 'Enter'
                && event.key !== ' '
                    )
                    {
                        return;
                    }

                    event.preventDefault();

                    selectGeneographConnection(
                        row.dataset
                            .geneoLayerConnection
                    );

                    refreshGeneographSelection('layerSelection');
                }
            );
        });
    root.querySelectorAll('[data-geneo-toggle-connection-visible]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        const connection = getGeneographConnection(button.dataset.geneoToggleConnectionVisible);
        if (!connection) return;
        geneoPushHistory();
        connection.visible = connection.visible === false;
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll({ preserveSidebarScroll: true });
    }));
    root.querySelectorAll('[data-geneo-locate-node]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        const node = getGeneographNode(button.dataset.geneoLocateNode);
        if (!node || !geneoNodeEffectiveVisible(node)) return;
        const center = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
        selectGeneographNode(node.id);
        renderGeneographEditorPreserveScroll({ preserveSidebarScroll: true });
        scheduleGeneographViewportRestore(center);
    }));
    root.querySelectorAll('[data-geneo-locate-connection]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        const connection = getGeneographConnection(button.dataset.geneoLocateConnection);
        if (!connection || !geneoConnectionEffectiveVisible(connection)) return;
        const points = geneoConnectionPoints(connection);
        const center = points.length ? {
            x: (Math.min(...points.map(point => point.x)) + Math.max(...points.map(point => point.x))) / 2,
            y: (Math.min(...points.map(point => point.y)) + Math.max(...points.map(point => point.y))) / 2
        } : null;
        selectGeneographConnection(connection.id);
        renderGeneographEditorPreserveScroll({ preserveSidebarScroll: true });
        scheduleGeneographViewportRestore(center);
    }));
    root.querySelectorAll('[data-geneo-toggle-visible]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation(); const node = getGeneographNode(button.dataset.geneoToggleVisible); if (node)
        {
            geneoPushHistory(); node.visible = !node.visible; touchGeneographBoard();
            refreshGeneographNodesRetained([node], { action: 'layerVisibility', rebuildConnectors: true, refreshSidebar: true });
        }
    }));
    root.querySelectorAll('[data-geneo-toggle-lock]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation(); const node = getGeneographNode(button.dataset.geneoToggleLock); if (node)
        {
            geneoPushHistory(); node.locked = !node.locked; touchGeneographBoard();
            refreshGeneographNodesRetained([node], { action: 'layerLock', refreshSidebar: true });
        }
    }));
    root.querySelectorAll('[data-geneo-collapse-panel]').forEach(button => button.addEventListener('click', () =>
    {
        const id = button.dataset.geneoCollapsePanel; state.geneoCollapsedPanels[id] = !state.geneoCollapsedPanels[id];
        refreshGeneographSidebarOnly({ action: 'panelCollapse', preserveFocusSelector: `[data-geneo-collapse-panel="${CSS.escape(id)}"]` });
    }));
    const renameInput =
        root.querySelector(
            '[data-geneo-layer-rename-input]'
        );

    if (renameInput)
    {
        renameInput.addEventListener(
            'input',
            event =>
            {
                const rename =
                    state.geneoLayerRename;

                if (!rename) return;

                if (
                    rename.entityType
                !== event.target.dataset
                    .geneoRenameType
              || rename.entityId
                !== event.target.dataset
                    .geneoRenameId
                )
                {
                    return;
                }

                rename.draft =
                    event.target.value;
            }
        );

        renameInput.addEventListener(
            'keydown',
            event =>
            {
                if (event.key === 'Enter')
                {
                    event.preventDefault();
                    event.stopPropagation();

                    finishGeneographLayerRename({
                        value: event.target.value,
                        restoreFocus: true
                    });

                    return;
                }

                if (event.key === 'Escape')
                {
                    event.preventDefault();
                    event.stopPropagation();

                    finishGeneographLayerRename({
                        cancel: true,
                        restoreFocus: true
                    });
                }
            }
        );

        renameInput.addEventListener(
            'blur',
            event =>
            {
                const value =
                    event.target.value;

                const entityType =
                    event.target.dataset
                        .geneoRenameType;

                const entityId =
                    event.target.dataset
                        .geneoRenameId;

                setTimeout(() =>
                {
                    if (
                        !geneoLayerRenameMatches(
                            entityType,
                            entityId
                        )
                    )
                    {
                        return;
                    }

                    finishGeneographLayerRename({
                        value,
                        restoreFocus: false
                    });
                }, 0);
            }
        );
    }
}
