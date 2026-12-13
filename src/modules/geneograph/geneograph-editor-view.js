function syncGeneographPersonCardTextFit(root = main, zoom = state.geneoZoom / 100, articles = null)
{
    const gap = Math.max(.5, zoom);
    const selector = '.geneo-node-person .geneo-person-node-content:not(.geneo-chart-card-content)';
    const cards = articles ? articles.flatMap(article => [...article.querySelectorAll(selector)]) : [...root.querySelectorAll(selector)];
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'cardFitCandidates', cards.length, true);
    for (const content of cards)
    {
        content.classList.remove('geneo-person-hide-status', 'geneo-person-hide-death',
            'geneo-person-hide-events', 'geneo-person-clamp-name', 'geneo-person-hide-life');
    }
    const measure = cards.map(content =>
    {
        const card = content.closest('.geneo-node-person');
        const identity = content.querySelector('.geneo-person-identity-block');
        const life = content.querySelector('.geneo-person-life');
        if (!card || !identity || !life) return null;

        const visible = element => Boolean(element?.getClientRects().length);
        const fits = () =>
        {
            if (trace) appPerf.count(trace, 'cardFitMeasurements', 1, true);
            const cardRect = card.getBoundingClientRect();
            const lifeRect = life.getBoundingClientRect();
            if (identity.getBoundingClientRect().bottom > lifeRect.top + gap
                || lifeRect.bottom > cardRect.bottom + gap) return false;
            const rows = [...life.querySelectorAll('.geneo-person-life-event')].filter(visible);
            const status = life.querySelector('.geneo-person-status');
            const children = [...rows, ...life.querySelectorAll('.geneo-person-life-span, .geneo-person-life-summary')]
                .filter(visible);
            if (children.some(child => child.getBoundingClientRect().bottom > Math.min(lifeRect.bottom, cardRect.bottom) + gap))
                return false;
            if (rows.length > 1 && rows[0].getBoundingClientRect().bottom + gap > rows[1].getBoundingClientRect().top)
                return false;
            if (visible(status))
            {
                const statusRect = status.getBoundingClientRect();
                if (statusRect.bottom > Math.min(lifeRect.bottom, cardRect.bottom) + gap
                    || children.some(child => child.getBoundingClientRect().bottom + gap > statusRect.top)) return false;
            }
            return true;
        };

        return { content, life, fits };
    }).filter(Boolean);

    // Measure the cards together before changing classes for the next fit pass.
    let pending = measure.filter(card => !card.fits());
    const passes = [
        ['geneo-person-hide-death', life => life.querySelectorAll('.geneo-person-life-event').length > 1],
        ['geneo-person-hide-events', life => life.querySelector('.geneo-person-life-events')],
        ['geneo-person-clamp-name', () => true],
        ['geneo-person-hide-status', life => life.querySelector('.geneo-person-status')?.getClientRects().length]
    ];
    for (const [className, applies] of passes)
    {
        if (!pending.length) break;
        const changed = pending.filter(({ life }) => applies(life));
        for (const { content } of changed) content.classList.add(className);
        if (changed.length)
        {
            if (trace) appPerf.count(trace, 'cardFitPasses', 1, true);
            pending = pending.filter(card => !card.fits());
        }
    }
    for (const { content } of pending) content.classList.add('geneo-person-hide-life');
}

const geneoFullscreenRuntime = {
    requested: false,
    exitAfterEnter: false
};

function isGeneographFullscreenActive()
{
    return geneoFullscreenRuntime.requested
        && document.fullscreenElement === document.documentElement
        && state.activeModule === 'Geneograph'
        && state.geneoView === 'board';
}

function updateGeneographFullscreenButton()
{
    const button = main.querySelector('[data-geneo-fullscreen]');
    if (!button) return;
    const active = isGeneographFullscreenActive();
    const label = geneoText(active ? 'editor.exitFullScreen' : 'editor.enterFullScreen');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(active));
    button.innerHTML = active ? icon.fullscreenExit : icon.expand;
}

// One control hides the board sidebar and the inspector and brings both
// back, leaving the canvas the whole width.
function geneographPanelsLabel()
{
    return geneoText(state.geneoPanelsHidden ? 'editor.showPanels' : 'editor.hidePanels');
}

function renderGeneographPanelsButton()
{
    const label = escapeHtml(geneographPanelsLabel());
    return `<button class="geneo-zoom-button zoom-button" type="button" data-geneo-panels aria-label="${label}" title="${label}" aria-pressed="${state.geneoPanelsHidden ? 'true' : 'false'}">${icon.sidebar}</button>`;
}

function toggleGeneographPanels()
{
    state.geneoPanelsHidden = !state.geneoPanelsHidden;
    document.documentElement.classList.toggle('geneo-panels-hidden', state.geneoPanelsHidden);
    const button = main.querySelector('[data-geneo-panels]');
    if (button)
    {
        const label = geneographPanelsLabel();
        button.setAttribute('aria-label', label);
        button.title = label;
        button.setAttribute('aria-pressed', String(state.geneoPanelsHidden));
    }
    if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
}

function updateGeneographFocusButton()
{
    const button = main.querySelector('[data-geneo-focus]');
    if (!button) return;
    button.disabled = typeof geneoSelectionFocusCenter === 'function' ? !geneoSelectionFocusCenter() : true;
}

async function toggleGeneographFullscreen()
{
    if (geneoFullscreenRuntime.requested && document.fullscreenElement === document.documentElement)
    {
        await document.exitFullscreen();
        return;
    }
    if (!document.documentElement.requestFullscreen) return;
    geneoFullscreenRuntime.requested = true;
    try
    {
        await document.documentElement.requestFullscreen();
    }
    catch
    {
        geneoFullscreenRuntime.requested = false;
        geneoFullscreenRuntime.exitAfterEnter = false;
        updateGeneographFullscreenButton();
    }
}

function exitGeneographFullscreen()
{
    if (!geneoFullscreenRuntime.requested) return;
    if (document.fullscreenElement === document.documentElement)
    {
        document.exitFullscreen().catch(() => {});
    }
    else
    {
        geneoFullscreenRuntime.exitAfterEnter = true;
    }
}

document.addEventListener('fullscreenchange', () =>
{
    if (geneoFullscreenRuntime.requested
        && document.fullscreenElement === document.documentElement
        && (geneoFullscreenRuntime.exitAfterEnter || state.activeModule !== 'Geneograph' || state.geneoView !== 'board'))
    {
        document.exitFullscreen().catch(() => {});
        return;
    }
    const active = isGeneographFullscreenActive();
    document.documentElement.classList.toggle('geneo-fullscreen', active);
    if (!active)
    {
        geneoFullscreenRuntime.requested = false;
        geneoFullscreenRuntime.exitAfterEnter = false;
    }
    updateGeneographFullscreenButton();
    if (state.activeModule === 'Geneograph' && state.geneoView === 'board')
    {
        if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
        if (typeof scheduleGeneographBoundsShrink === 'function') scheduleGeneographBoundsShrink();
    }
});

function renderGeneographEditor(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Geneograph')) return renderGeneographEditorWithDiagnosticsBody(...args);
    return appPerf.run('Geneograph', 'boardRender', () => renderGeneographEditorWithDiagnosticsBody(...args));
}

function renderGeneographEditorWithDiagnosticsBody({ viewportCenter = null } = {})
{
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    geneoClearAlignmentGuides();
    if (geneoImageCropRuntime?.boardId !== selectedGeneographBoard()?.id) geneoImageCropRuntime = null;
    if (geneoImageCropRuntime && !resolveGeneographImageSource(getGeneographNode(geneoImageCropRuntime.nodeId)).available)
        geneoImageCropRuntime = null;
    if (geneoCtrlSelectPressed && (geneoCtrlSelectContext?.tool !== state.geneoTool
        || geneoCtrlSelectContext?.boardId !== selectedGeneographBoard()?.id))
        setGeneoCtrlSelectPressed(false);
    closeGeneographObjectContextMenu();
    const richTextDraft = captureGeneographRichTextDraft();
    destroyGeneographRichTextEditor();
    if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
    const measure = (stage, fn) => trace ? appPerf.phase(trace, stage, fn) : fn();
    measure('normalization', () => { normalizeGeneographRuntimeData(); pruneGeneographSelection(); });
    if (
        state.geneoLayerRename
        && !getGeneographRenameEntity(
            state.geneoLayerRename.entityType,
            state.geneoLayerRename.entityId
        )
    )
    {
        state.geneoLayerRename = null;
    }
    measure('history', geneoEnsureHistory);
    const board = selectedGeneographBoard();
    if (!board)
    {
        state.geneoView = 'home'; renderGeneographHome(); return;
    }
    const zoom = Math.max(.03, Math.min(1.8, state.geneoZoom / 100));
    measure('sidebar', () => renderGeneographEditorSidebar(board));
    const diagram = board.diagram;
    const bounds = measure('viewport', () => geneoDerivedCanvasBounds(diagram));
    geneoCanvasRuntime.bounds = bounds;
    const gridStep = geneoGridStep();
    const gridOriginX = geneoGridOrigin(bounds.left, zoom, gridStep);
    const gridOriginY = geneoGridOrigin(bounds.top, zoom, gridStep);
    const stageClasses = [
        'geneo-canvas-stage',
        geneoEffectiveCanvasTool() === 'select' && state.geneoTool !== 'select' ? 'temporary-select-tool' : '',
        state.geneoTool === 'connect' ? 'connection-tool' : '',
        state.geneoTool === 'panel'
            ? 'panel-tool'
            : '',
        state.geneoTool === 'sticky'
            ? 'sticky-tool'
            : '',
        state.geneoTool === 'text'
            ? 'text-tool'
            : '',
        state.geneoTool === 'shape'
            ? 'shape-tool'
            : '',
        state.geneoTool === 'pencil'
            ? 'pencil-tool'
            : '',
        state.geneoConnectionDraft ? 'is-connecting' : '',
        diagram.canvas.alwaysShowSockets ? 'show-sockets' : ''
    ].filter(Boolean).join(' ');
    geneoCanvasRuntime.suppressEdgeExpansion = true;
    const markup = () => `<section class="geneo-editor">
      <div
        class="geneo-editor-toolbar"
        role="toolbar"
        aria-label="${
            escapeHtml(
                geneoText('editor.geneographBoardTools')
            )
        }"
        data-toolbar-density="expanded">

        <div class="geneo-editor-toolbar-left">
          <div
            class="geneo-history-group"
            role="group"
            aria-label="${escapeHtml(geneoText('editor.history'))}">

            <button
              class="geneo-toolbar-button geneo-icon-button"
              type="button"
              data-geneo-undo
              aria-label="${escapeHtml(geneoText('editor.undo'))}"
              title="${escapeHtml(geneoText('editor.undo'))}"
              ${
                    geneoHistoryRuntime.undo.length
                        ? ''
                        : 'disabled'
                }>

              ${icon.undo}
            </button>

            <button
              class="geneo-toolbar-button geneo-icon-button"
              type="button"
              data-geneo-redo
              aria-label="${escapeHtml(geneoText('editor.redo'))}"
              title="${escapeHtml(geneoText('editor.redo'))}"
              ${
                    geneoHistoryRuntime.redo.length
                        ? ''
                        : 'disabled'
                }>

              ${icon.redo}
            </button>
          </div>

          <div
            class="geneo-tool-group${['select', 'pan', 'pencil'].includes(state.geneoTool) ? '' : ' is-icon-only'}"
            role="group"
            aria-label="${
                escapeHtml(geneoText('editor.workingMode'))
            }">

            ${
                renderGeneoModeTool(
                    'select',
                    icon.cursorSelect,
                    geneoText('editor.select')
                )
            }

            ${
                renderGeneoModeTool(
                    'pan',
                    icon.pan,
                    geneoText('editor.pan')
                )
            }

            ${
                renderGeneoModeTool(
                    'pencil',
                    icon.edit,
                    geneoText('editor.pencil')
                )
            }
          </div>

          ${renderGeneoConnectionSplitTool()}

          <div
            class="geneo-toolbar-objects"
            aria-label="${
                escapeHtml(geneoText('editor.addObjects'))
            }">

            ${
                renderGeneoPersonSplitTool()
            }

            ${
                renderGeneoToolbarObjectButton(
                    'place',
                    icon.mapPin,
                    geneoText('node.place')
                )
            }

            ${
                renderGeneoToolbarObjectButton(
                    'image',
                    icon.image,
                    geneoText('node.image')
                )
            }

            ${
                renderGeneoToolbarObjectButton(
                    'panel',
                    icon.panel,
                    geneoText('node.panel')
                )
            }

            ${renderGeneoContentSplitTool()}

            ${renderGeneoShapeSplitTool()}
          </div>
        </div>

        <div class="geneo-editor-toolbar-right">
          <button
            class="geneo-toolbar-button"
            type="button"
            data-geneo-toolbar-item="export"
            data-geneo-export
            aria-label="${
                escapeHtml(geneoText('editor.exportBoard'))
            }"
            title="${
                escapeHtml(geneoText('editor.exportBoard'))
            }">

            ${icon.export}
            <span>${escapeHtml(geneoText('editor.export'))}</span>
          </button>

          <button
            class="geneo-toolbar-button geneo-icon-button geneo-toolbar-overflow"
            type="button"
            data-geneo-toolbar-overflow
            aria-label="${
                escapeHtml(geneoText('editor.moreBoardTools'))
            }"
            title="${
                escapeHtml(geneoText('editor.moreBoardTools'))
            }"
            aria-haspopup="menu"
            aria-expanded="false">

            ${icon.more}
          </button>
        </div>
      </div>
        ${renderGeneoConnectionToolPanel()}
        ${renderGeneoCreationToolPanel('drawing')}
        ${renderGeneoCreationToolPanel('shape')}
        <div class="geneo-editor-main ${state.geneoInspectorCollapsed ? 'inspector-collapsed' : ''}"><div class="geneo-canvas-viewport" data-geneo-canvas-viewport style="--geneo-canvas-background:${escapeHtml(geneoPaintCssColor(diagram.canvas.backgroundPaint))}"><div class="geneo-canvas-wrap" data-geneo-canvas-wrap><div class="geneo-board-space pattern-${escapeHtml(diagram.canvas.backgroundPattern)}" style="width:${bounds.width * zoom}px;height:${bounds.height * zoom}px;background-size:${GENEO_GRID_SIZE * zoom * gridStep}px ${GENEO_GRID_SIZE * zoom * gridStep}px;background-position:${gridOriginX}px ${gridOriginY}px"><div class="${stageClasses}" data-geneo-stage style="width:${bounds.width}px;height:${bounds.height}px;transform:scale(${zoom})">
          ${renderGeneographConnectors()}<div class="geneo-panel-draft" data-geneo-panel-draft hidden><span data-geneo-panel-draft-size></span></div><div class="geneo-selection-marquee" data-geneo-marquee hidden></div><div class="geneo-alignment-guides" aria-hidden="true"><div class="geneo-alignment-guide vertical" data-geneo-align-x hidden></div><div class="geneo-alignment-guide horizontal" data-geneo-align-y hidden></div></div>
          </div></div></div><div class="geneo-zoom-overlay canvas-zoom"><button class="geneo-zoom-button zoom-button" type="button" data-geneo-zoom="out" aria-label="${escapeHtml(geneoText('editor.zoomOut'))}" title="${escapeHtml(geneoText('editor.zoomOut'))}">${icon.zoomOut}</button><span class="geneo-zoom-value zoom-value">${geneoDisplayZoom()}%</span><button class="geneo-zoom-button zoom-button" type="button" data-geneo-zoom="in" aria-label="${escapeHtml(geneoText('editor.zoomIn'))}" title="${escapeHtml(geneoText('editor.zoomIn'))}">${icon.zoomIn}</button><button class="geneo-zoom-button zoom-button" type="button" data-geneo-zoom="fit" aria-label="${escapeHtml(geneoText('editor.fitBoard'))}" title="${escapeHtml(geneoText('editor.fitBoard'))}">${icon.fitView}</button><button class="geneo-zoom-button zoom-button" type="button" data-geneo-zoom="center" aria-label="${escapeHtml(geneoText('editor.centerBoard'))}" title="${escapeHtml(geneoText('editor.centerBoard'))}">${icon.home}</button><button class="geneo-zoom-button zoom-button" type="button" data-geneo-focus ${geneoSelectionFocusCenter(diagram) ? '' : 'disabled'} aria-label="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}" title="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}">${icon.mapCenter}</button>${renderGeneographPanelsButton()}<button class="geneo-zoom-button zoom-button" type="button" data-geneo-fullscreen aria-label="${escapeHtml(geneoText(isGeneographFullscreenActive() ? 'editor.exitFullScreen' : 'editor.enterFullScreen'))}" title="${escapeHtml(geneoText(isGeneographFullscreenActive() ? 'editor.exitFullScreen' : 'editor.enterFullScreen'))}" aria-pressed="${isGeneographFullscreenActive() ? 'true' : 'false'}">${isGeneographFullscreenActive() ? icon.fullscreenExit : icon.expand}</button></div></div>${renderGeneographInspector()}</div>
          </section>`;
    const html = measure('markup', markup);
    const mount = () => { main.innerHTML = html; };
    measure('dom', mount);

    if (trace)
    {
        appPerf.count(trace, 'boardObjects', diagram.nodes.length);
        appPerf.count(trace, 'boardPeople', diagram.people.length);
        appPerf.count(trace, 'boardFamilies', diagram.families.length);
        appPerf.count(trace, 'boardConnections', diagram.connections.length);
        appPerf.count(trace, 'edges', diagram.connections.length);
    }

    measure('binding', bindGeneographEditor);
    const stage = main.querySelector('[data-geneo-stage]');
    rememberGeneographSelection(stage, diagram);
    if (viewportCenter) restoreGeneographViewportCenter(viewportCenter);
    measure('viewport', () => geneoMountSceneVisibility(stage, diagram));
    if (geneoImageCropRuntime) requestAnimationFrame(geneoPositionImageCropToolbar);
    ensureGeneographKeyboardBinding();
    const editingNode =
        getGeneographNode(
            state.geneoInlineEditNodeId
        );

    if (
        isGeneographRichTextNode(
            editingNode
        )
    )
    {
        const matchingDraft =
            richTextDraft?.nodeId
            === editingNode.id
                ? richTextDraft
                : null;

        requestAnimationFrame(
            () =>
            {
                initializeGeneographRichTextEditor(
                    editingNode,
                    {
                        draft:
                  matchingDraft
                    }
                );
            }
        );
    }
}

const geneoPresentedSelections = new WeakMap();

function refreshGeneographSelection(action, { force = false } = {})
{
    const refresh = () =>
    {
        const board = selectedGeneographBoard();
        const stage = main.querySelector('[data-geneo-stage]');
        const inspector = main.querySelector('.geneo-inspector');
        const previous = geneoPresentedSelections.get(stage);
        if (!board || !stage || !inspector || board.diagram !== previous?.diagram || state.geneoInlineEditNodeId
            || geneoImageCropRuntime || stage.querySelector('[data-geneo-image-crop-toolbar]'))
        {
            renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
            return;
        }

        const nodes = geneoSelectedNodeIdSet();
        const connections = geneoSelectedConnectionIdSet();
        const primary = state.selectedGeneoNodeId;
        const connection = state.selectedGeneoConnectionId;
        const waypoint = state.selectedGeneoWaypointIndex;
        const differs = (left, right) => left.size !== right.size || [...left].some(id => !right.has(id));
        const connectionsChanged = differs(connections, previous.connections);
        const nodesChanged = differs(nodes, previous.nodes);
        if (!force && !nodesChanged && !connectionsChanged && primary === previous.primary
            && connection === previous.connection && waypoint === previous.waypoint) return;

        const measure = (stageName, fn) => typeof appPerf === 'undefined' || !appPerf.geneoMeasure
            ? fn() : appPerf.geneoMeasure(stageName, fn);
        const focused = document.activeElement;
        const inspectorScroll = !state.geneoInspectorCollapsed ? inspector.scrollTop : 0;
        const sidebarEl = sidebar.querySelector('.geneo-sidebar');
        const sidebarScroll = sidebarEl?.scrollTop || 0;
        closeGeneographObjectContextMenu();
        if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
        if (force || nodesChanged)
        {
            const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
            if (!force && scene?.cards && previous.nodes)
            {
                for (const id of previous.nodes)
                    if (!nodes.has(id)) scene.cards.get(id)?.classList.remove('selected');
                for (const id of nodes)
                    if (!previous.nodes.has(id)) scene.cards.get(id)?.classList.add('selected');
            }
            else
            {
                for (const card of stage.querySelectorAll('article[data-geneo-node]'))
                    card.classList.toggle('selected', nodes.has(card.dataset.geneoNode));
            }
        }

        const resizeId = nodes.size === 1 && !connections.size ? primary : null;
        if (force || resizeId !== previous.resizeId)
        {
            stage.querySelectorAll('[data-geneo-resize]').forEach(handle => handle.remove());
            const card = resizeId && stage.querySelector(`article[data-geneo-node="${CSS.escape(resizeId)}"]`);
            if (card)
                card.insertAdjacentHTML('beforeend', renderGeneographResizeHandles(getGeneographNode(resizeId)));
        }
        if (force || connectionsChanged || connection !== previous.connection || waypoint !== previous.waypoint)
        {
            measure('connectors', () =>
            {
                const presented = force ? new Set([...stage.querySelectorAll('[data-geneo-connection-group].selected')]
                    .map(group => group.dataset.geneoConnectionGroup)) : previous.connections;
                refreshGeneographConnectionSelection(stage, board.diagram, connections, presented, { force });
            });
        }

        measure('sidebar', () =>
        {
            const needConnections = force || connectionsChanged;
            const addedConnections = needConnections ? [...connections].filter(id => !previous.connections.has(id)) : [];
            const connectionRows = (needConnections || state.geneoItemFilter?.status === 'selected')
                ? [...sidebar.querySelectorAll('[data-geneo-layer-connection]')] : [];
            const existingConnections = addedConnections.length > 0 && addedConnections.length <= 20
                ? new Set(connectionRows.map(row => row.dataset.geneoLayerConnection)) : null;
            const needsDisclosure = Boolean(existingConnections && addedConnections.some(id => !existingConnections.has(id)));
            if (state.geneoItemFilter?.status === 'selected' || needsDisclosure)
            {
                const layer = focused?.closest('[data-geneo-layer], [data-geneo-layer-connection]');
                const searches = focused === sidebar.querySelector('#geneoLayerSearch');
                renderGeneographEditorSidebar(board, { listOnly: true });
                bindGeneographSidebarControls({ listOnly: true });
                if (sidebarScroll) sidebar.querySelector('.geneo-sidebar').scrollTop = sidebarScroll;
                for (const attribute of ['data-geneo-layer', 'data-geneo-layer-connection'])
                    if (layer?.hasAttribute(attribute))
                        sidebar.querySelector(`[${attribute}="${CSS.escape(layer.getAttribute(attribute))}"]`)?.focus({ preventScroll: true });
                if (searches) sidebar.querySelector('#geneoLayerSearch')?.focus({ preventScroll: true });
            }
            else
            {
                if (force || nodesChanged)
                {
                    for (const row of sidebar.querySelectorAll('[data-geneo-layer]'))
                        row.classList.toggle('selected', nodes.has(row.dataset.geneoLayer));
                }
                if (needConnections)
                {
                    for (const row of connectionRows)
                        row.classList.toggle('selected', connections.has(row.dataset.geneoLayerConnection));
                    geneoConnectionDisclosureSelection.set(board.id, new Set(connections));
                }
            }
        });
        if (!state.geneoInspectorCollapsed)
        {
            const markup = measure('markup', () => renderGeneographInspector());
            const next = measure('dom', () =>
            {
                inspector.outerHTML = markup;
                return main.querySelector('.geneo-inspector');
            });
            measure('binding', () => bindGeneographEditor(next));
            if (inspectorScroll) next.scrollTop = inspectorScroll;
            if (focused === inspector && next.hasAttribute('tabindex')) next.focus({ preventScroll: true });
        }
        if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
        rememberGeneographSelection(stage, board.diagram);
        if (typeof updateGeneographFocusButton === 'function') updateGeneographFocusButton();
        if ((force || nodesChanged || connectionsChanged || primary !== previous.primary)
            && typeof geneoRefreshSceneSelection === 'function')
            measure('scene', () => geneoRefreshSceneSelection());
    };
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return refresh();
    return appPerf.geneoAction(action, refresh);
}

function toggleGeneographInspector()
{
    const toggle = () =>
    {
        const board = selectedGeneographBoard();
        const editorMain = main.querySelector('.geneo-editor-main');
        const inspector = editorMain?.querySelector('.geneo-inspector');
        if (!board || !editorMain || !inspector)
        {
            state.geneoInspectorCollapsed = !state.geneoInspectorCollapsed;
            renderGeneographEditorPreserveScroll({ action: 'inspectorToggle' });
            return;
        }
        const focused = document.activeElement;
        const focusToggle = Boolean(focused?.closest?.('[data-geneo-inspector-toggle]'));
        if (typeof geneoPaintRuntime !== 'undefined' && geneoPaintRuntime.popover && typeof closeGeneoPaintPopover === 'function')
            closeGeneoPaintPopover({ restoreFocus: false });
        state.geneoInspectorCollapsed = !state.geneoInspectorCollapsed;
        editorMain.classList.toggle('inspector-collapsed', state.geneoInspectorCollapsed);
        inspector.outerHTML = renderGeneographInspector();
        const next = editorMain.querySelector('.geneo-inspector');
        if (next)
        {
            bindGeneographEditor(next);
        }
        if (focusToggle) next?.querySelector('[data-geneo-inspector-toggle]')?.focus({ preventScroll: true });
        if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
        if (typeof geneoImageCropRuntime !== 'undefined' && geneoImageCropRuntime && typeof geneoPositionImageCropToolbar === 'function')
            requestAnimationFrame(geneoPositionImageCropToolbar);
    };
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return toggle();
    return appPerf.geneoAction('inspectorToggle', toggle);
}

function refreshGeneographRouteInspector(connectionId)
{
    const inspector = main.querySelector('.geneo-inspector');
    if (!inspector || inspector.dataset.geneoInspectorConnection !== connectionId) return;
    const routing = inspector.querySelector('[data-geneo-connection-routing]');
    const connection = getGeneographConnection(connectionId);
    if (routing && connection) routing.value = connection.route.mode;
}

function rememberGeneographSelection(stage, diagram)
{
    const nodes = geneoSelectedNodeIdSet();
    const connections = geneoSelectedConnectionIdSet();
    geneoPresentedSelections.set(stage, { diagram, nodes, connections,
        primary: state.selectedGeneoNodeId, connection: state.selectedGeneoConnectionId,
        waypoint: state.selectedGeneoWaypointIndex,
        resizeId: nodes.size === 1 && !connections.size ? state.selectedGeneoNodeId : null });
}

function refreshGeneographConnectionSelection(stage, diagram, selected, previous, { force = false } = {})
{
    const svg = stage.querySelector('.geneo-connections');
    if (!svg) return;
    const groups = new Map([...svg.querySelectorAll('[data-geneo-connection-group]')]
        .map(group => [group.dataset.geneoConnectionGroup, group]));
    const added = [...selected].filter(id => force || !previous.has(id));
    const removed = [...previous].filter(id => !selected.has(id));
    for (const id of removed)
    {
        const group = groups.get(id);
        group?.classList.remove('selected');
        group?.querySelectorAll('[data-geneo-segment], [data-geneo-waypoint]').forEach(control => control.remove());
    }
    const addedGroups = added.filter(id => groups.has(id));
    const routes = addedGroups.length ? geneoFamilyChildBusGroups(diagram) : null;
    for (const id of addedGroups)
    {
        const group = groups.get(id);
        const connection = getGeneographConnection(id);
        const { segments, waypoints } = renderGeneographConnectionSelectionControls(connection,
            geneoConnectionPoints(connection, routes), geneoEffectiveConnectionStyle(connection, diagram), routes.byConnection.get(id));
        group.classList.add('selected');
        group.querySelectorAll('[data-geneo-segment], [data-geneo-waypoint]').forEach(control => control.remove());
        group.querySelector('.geneo-connection-line').insertAdjacentHTML('beforebegin', segments);
        const junction = group.querySelector('.geneo-family-junction');
        if (junction) junction.insertAdjacentHTML('beforebegin', waypoints);
        else group.insertAdjacentHTML('beforeend', waypoints);
        bindGeneographConnectionSelectionControls(group);
    }
    for (const point of svg.querySelectorAll('[data-geneo-waypoint]'))
        point.classList.toggle('selected', point.dataset.geneoConnection === state.selectedGeneoConnectionId
            && Number(point.dataset.geneoWaypoint) === state.selectedGeneoWaypointIndex);
    for (const bus of svg.querySelectorAll('[data-geneo-family-bus-group]'))
        bus.classList.toggle('selected', bus.dataset.geneoFamilyBusGroup.split(',').every(id => selected.has(id)));
    if (!groups.size || (!addedGroups.length && !removed.length)) return;
    const rank = connection => connection.kind === 'family-partner' ? 2 : selected.has(connection.id) ? 1 : 0;
    const ordered = diagram.connections.filter(connection => groups.has(connection.id))
        .sort((first, second) => rank(first) - rank(second));
    const lastGroup = [...groups.values()].at(-1);
    let reference = lastGroup?.nextSibling || null;
    for (const { id } of ordered.reverse())
    {
        const group = groups.get(id);
        const nextElement = reference?.nodeType === 1 ? reference : reference?.nextElementSibling ?? null;
        if (group.nextElementSibling !== nextElement)
            svg.insertBefore(group, reference);
        reference = group;
    }
}

function renderGeneographEditorPreserveScroll(options = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return renderGeneographEditorPreserveScrollBody(options);
    return appPerf.geneoAction(options.action, () => renderGeneographEditorPreserveScrollBody(options));
}

function renderGeneographEditorPreserveScrollBody({
    preserveInspectorScroll = false,
    preserveSidebarScroll = false
} = {})
{
    const center = geneoCurrentViewportCenter();

    const inspectorScrollTop = preserveInspectorScroll
        ? (
            main.querySelector(
                '.geneo-inspector:not(.collapsed)'
            )?.scrollTop ?? null
        )
        : null;
    const sidebarScrollTop = preserveSidebarScroll
        ? sidebar.querySelector('.geneo-sidebar')?.scrollTop ?? null
        : null;

    renderGeneographEditor({ viewportCenter: center });

    scheduleGeneographViewportRestore(center, () =>
    {
        if (inspectorScrollTop !== null)
        {
            const inspector = main.querySelector(
                '.geneo-inspector:not(.collapsed)'
            );

            if (inspector)
            {
                const maximumScrollTop = Math.max(
                    0,
                    inspector.scrollHeight - inspector.clientHeight
                );

                inspector.scrollTop = Math.min(
                    inspectorScrollTop,
                    maximumScrollTop
                );
            }
        }

        if (sidebarScrollTop !== null)
        {
            const geneoSidebar = sidebar.querySelector('.geneo-sidebar');
            if (geneoSidebar)
            {
                geneoSidebar.scrollTop = Math.min(
                    sidebarScrollTop,
                    Math.max(0, geneoSidebar.scrollHeight - geneoSidebar.clientHeight)
                );
            }
        }
        if (geneoImageCropRuntime) geneoPositionImageCropToolbar();
    });
}

function geneoNodeCenter(
    node
)
{
    if (!node)
    {
        return null;
    }

    return {
        x:
          node.x
          + node.width / 2,

        y:
          node.y
          + node.height / 2
    };
}

function renderGeneographEditorPreserveCenter(center = null)
{
    const point = center || geneoCurrentViewportCenter();
    renderGeneographEditor({ viewportCenter: point });
    scheduleGeneographViewportRestore(point);
}

function updateGeneographUndoRedoDisabled()
{
    const undo = main.querySelector('[data-geneo-undo]');
    const redo = main.querySelector('[data-geneo-redo]');
    if (undo) undo.disabled = !geneoHistoryRuntime.undo.length;
    if (redo) redo.disabled = !geneoHistoryRuntime.redo.length;
}

function refreshGeneographInspectorOnly(editorMain = main.querySelector('.geneo-editor-main'))
{
    const inspector = editorMain?.querySelector('.geneo-inspector');
    if (!inspector || state.geneoInspectorCollapsed) return;
    if (typeof geneoPaintRuntime !== 'undefined' && geneoPaintRuntime.popover && typeof closeGeneoPaintPopover === 'function')
        closeGeneoPaintPopover({ restoreFocus: false });
    const measure = (stageName, fn) => typeof appPerf === 'undefined' || !appPerf.geneoMeasure
        ? fn() : appPerf.geneoMeasure(stageName, fn);
    const focused = document.activeElement;
    const inspectorScroll = inspector.scrollTop || 0;
    const focusAttr = focused?.closest?.('.geneo-inspector') === inspector
        ? ['data-geneo-layout', 'data-geneo-stroke-pattern', 'data-geneo-stroke-width',
            'data-geneo-node-corner-radius', 'data-geneo-image-opacity', 'data-geneo-node-font-size', 'data-geneo-place-icon',
            'data-geneo-bulk-appearance', 'data-geneo-connection-radius', 'data-geneo-connection-routing',
            'data-geneo-shadow', 'data-geneo-sockets', 'data-geneo-snap', 'data-geneo-object-highlight',
            'data-geneo-inspector-shape-kind', 'data-geneo-bulk-shape-kind', 'data-geneo-show-relationship-dates']
            .find(attr => focused.hasAttribute?.(attr))
        : null;
    const focusVal = focusAttr ? focused.getAttribute(focusAttr) : null;
    const markup = measure('markup', () => renderGeneographInspector());
    const next = measure('dom', () =>
    {
        inspector.outerHTML = markup;
        return editorMain.querySelector('.geneo-inspector');
    });
    if (!next) return;
    if (typeof bindGeneographEditor === 'function') measure('binding', () => bindGeneographEditor(next));
    if (inspectorScroll) next.scrollTop = inspectorScroll;
    if (focusAttr)
    {
        const selector = focusVal ? `[${focusAttr}="${CSS.escape(focusVal)}"]` : `[${focusAttr}]`;
        next.querySelector(selector)?.focus({ preventScroll: true });
    }
}

function refreshGeneographSidebarOnly({ action = 'layerFilter', preserveFocusSelector = null, caretEnd = false, listOnly = false } = {})
{
    const run = () =>
    {
        const board = selectedGeneographBoard();
        const sidebarEl = sidebar?.querySelector('.geneo-sidebar');
        if (!board || !sidebarEl)
        {
            renderGeneographEditorPreserveScroll({ action, preserveSidebarScroll: true });
            return;
        }
        const sidebarScroll = sidebarEl.scrollTop || 0;
        renderGeneographEditorSidebar(board, { listOnly });
        bindGeneographSidebarControls({ listOnly });
        const nextSidebar = sidebar.querySelector('.geneo-sidebar');
        if (sidebarScroll && nextSidebar) nextSidebar.scrollTop = sidebarScroll;
        if (!listOnly && preserveFocusSelector)
        {
            const target = sidebar.querySelector(preserveFocusSelector);
            if (target)
            {
                target.focus({ preventScroll: true });
                if (caretEnd && typeof target.setSelectionRange === 'function')
                    target.setSelectionRange(target.value.length, target.value.length);
            }
        }
    };
    if (action && typeof appPerf !== 'undefined' && appPerf.geneoAction) return appPerf.geneoAction(action, run);
    return run();
}

function refreshGeneographToolChrome({ action = 'toolSwitch' } = {})
{
    const run = () =>
    {
        const board = selectedGeneographBoard();
        const editor = main.querySelector('.geneo-editor');
        const editorMain = editor?.querySelector('.geneo-editor-main');
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        if (!board || !editor || !editorMain || !scene)
        {
            renderGeneographEditorPreserveScroll({ action });
            return;
        }
        if (typeof geneoClearAlignmentGuides === 'function') geneoClearAlignmentGuides();
        editor.querySelector('.geneo-tool-group')?.classList.toggle('is-icon-only', !['select', 'pan', 'pencil'].includes(state.geneoTool));
        for (const button of editor.querySelectorAll('[data-geneo-tool]'))
        {
            const active = button.dataset.geneoTool === state.geneoTool;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        for (const button of editor.querySelectorAll('[data-geneo-placement-tool]'))
        {
            const active = button.dataset.geneoPlacementTool === state.geneoTool;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        const connSplit = editor.querySelector('[data-tool-split="connection"]');
        const connActive = state.geneoTool === 'connect';
        connSplit?.classList.toggle('active', connActive);
        connSplit?.querySelector('[data-geneo-connection-main]')?.setAttribute('aria-pressed', connActive ? 'true' : 'false');
        const contentSplit = editor.querySelector('[data-tool-split="content"]');
        const contentActive = ['sticky', 'text'].includes(state.geneoTool);
        contentSplit?.classList.toggle('active', contentActive);
        contentSplit?.querySelector('[data-geneo-content-main]')?.setAttribute('aria-pressed', contentActive ? 'true' : 'false');
        const shapeSplit = editor.querySelector('[data-tool-split="shape"]');
        const shapeActive = state.geneoTool === 'shape';
        shapeSplit?.classList.toggle('active', shapeActive);
        shapeSplit?.querySelector('[data-geneo-shape-main]')?.setAttribute('aria-pressed', shapeActive ? 'true' : 'false');

        const stage = editorMain.querySelector('[data-geneo-stage]');
        if (stage)
        {
            stage.classList.toggle('temporary-select-tool', geneoEffectiveCanvasTool() === 'select' && state.geneoTool !== 'select');
            stage.classList.toggle('connection-tool', state.geneoTool === 'connect');
            stage.classList.toggle('panel-tool', state.geneoTool === 'panel');
            stage.classList.toggle('sticky-tool', state.geneoTool === 'sticky');
            stage.classList.toggle('text-tool', state.geneoTool === 'text');
            stage.classList.toggle('shape-tool', state.geneoTool === 'shape');
            stage.classList.toggle('pencil-tool', state.geneoTool === 'pencil');
            stage.classList.toggle('is-connecting', Boolean(state.geneoConnectionDraft));
            stage.classList.toggle('show-sockets', Boolean(board.diagram?.canvas?.alwaysShowSockets));
        }
        editor.querySelectorAll('[data-geneo-connection-panel], [data-geneo-creation-panel]').forEach(panel => panel.remove());
        const panelsMarkup = [
            renderGeneoConnectionToolPanel(),
            renderGeneoCreationToolPanel('drawing'),
            renderGeneoCreationToolPanel('shape')
        ].join('');
        if (panelsMarkup)
        {
            editorMain.insertAdjacentHTML('beforebegin', panelsMarkup);
            editor.querySelectorAll('[data-geneo-connection-panel]').forEach(panel => bindGeneoConnectionControls(panel));
            if (editor.querySelector('[data-geneo-creation-panel]')) bindGeneoCreationToolControls();
        }
        updateGeneographUndoRedoDisabled();
        if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
    };
    if (action && typeof appPerf !== 'undefined' && appPerf.geneoAction) return appPerf.geneoAction(action, run);
    return run();
}

function refreshGeneographNodesRetained(nodes, { action = 'editorEdit', rebuildConnectors = false, refreshSidebar = false, refreshInspector = true } = {})
{
    const run = () =>
    {
        const board = selectedGeneographBoard();
        const editorMain = main.querySelector('.geneo-editor-main');
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        const bounds = geneoCanvasRuntime.bounds;
        const nodeList = (Array.isArray(nodes) ? nodes : [nodes]).filter(Boolean);
        // A new font size, icon or outline can change the size of a place card.
        if (nodeList.filter(geneoFitPlaceCard).length) rebuildConnectors = true;
        if (!board || !editorMain || !scene || !bounds || nodeList.some(node =>
            node.x < bounds.left || node.y < bounds.top || node.x + node.width > bounds.right || node.y + node.height > bounds.bottom))
        {
            renderGeneographEditorPreserveScroll({ action, preserveInspectorScroll: true, preserveSidebarScroll: refreshSidebar });
            return;
        }
        const selected = geneoSelectedNodeIdSet();
        const selectedConns = geneoSelectedConnectionIdSet();
        const resizeId = selected.size === 1 && !selectedConns.size ? state.selectedGeneoNodeId : null;
        const patchedCards = [];
        for (const node of nodeList)
        {
            const card = scene.cards?.get(node.id);
            if (!card) continue;
            if (!geneoNodeEffectiveVisible(node))
            {
                card.remove();
                scene.cards.delete(node.id);
                continue;
            }
            const template = document.createElement('template');
            template.innerHTML = renderGeneographObject(node).trim();
            const replacement = template.content.firstElementChild;
            if (!replacement) continue;
            if (card.hasAttribute('data-geneo-canvas-overlay')) replacement.setAttribute('data-geneo-canvas-overlay', '');
            if (card.hasAttribute('data-geneo-pinned-card')) replacement.setAttribute('data-geneo-pinned-card', '');
            card.replaceWith(replacement);
            scene.cards.set(node.id, replacement);
            if (resizeId === node.id)
                replacement.insertAdjacentHTML('beforeend', renderGeneographResizeHandles(node));
            if (typeof bindGeneographCanvasObjects === 'function')
                bindGeneographCanvasObjects(replacement);
            patchedCards.push(replacement);
        }
        if (patchedCards.length && typeof syncGeneographPersonCardTextFit === 'function')
            syncGeneographPersonCardTextFit(scene.stage, state.geneoZoom / 100, patchedCards);
        if (typeof geneoUpdateSceneGeometry === 'function') geneoUpdateSceneGeometry(nodeList);
        if (rebuildConnectors && typeof renderGeneographConnectors === 'function')
        {
            const svg = scene.svg || editorMain.querySelector('.geneo-connections');
            if (svg) renderGeneographConnectors(svg, { affectedNodeIds: new Set(nodeList.map(node => node.id)) });
        }
        if (refreshInspector) refreshGeneographInspectorOnly(editorMain);
        if (refreshSidebar) refreshGeneographSidebarOnly({ action: null });
        if (scene.stage) rememberGeneographSelection(scene.stage, board.diagram);
        if (typeof updateGeneographFocusButton === 'function') updateGeneographFocusButton();
        updateGeneographUndoRedoDisabled();
    };
    if (action && typeof appPerf !== 'undefined' && appPerf.geneoAction) return appPerf.geneoAction(action, run);
    return run();
}

function refreshGeneographConnectionsRetained(connections = [], { action = 'editorEdit', refreshInspector = true, refreshSidebar = false } = {})
{
    const run = () =>
    {
        const board = selectedGeneographBoard();
        const editorMain = main.querySelector('.geneo-editor-main');
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        const svg = scene?.svg || editorMain?.querySelector('.geneo-connections');
        if (!board || !editorMain || !scene || !svg)
        {
            renderGeneographEditorPreserveScroll({ action, preserveInspectorScroll: true, preserveSidebarScroll: refreshSidebar });
            return;
        }
        renderGeneographConnectors(svg);
        refreshGeneographConnectionSelection(scene.stage, board.diagram, geneoSelectedConnectionIdSet(), new Set(), { force: true });
        if (refreshInspector) refreshGeneographInspectorOnly(editorMain);
        if (refreshSidebar) refreshGeneographSidebarOnly({ action: null });
        rememberGeneographSelection(scene.stage, board.diagram);
        if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
        updateGeneographUndoRedoDisabled();
    };
    if (action && typeof appPerf !== 'undefined' && appPerf.geneoAction) return appPerf.geneoAction(action, run);
    return run();
}

function refreshGeneographCanvasSettingRetained({ action = null, refreshInspector = true } = {})
{
    const run = () =>
    {
        const board = selectedGeneographBoard();
        const editorMain = main.querySelector('.geneo-editor-main');
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        const bounds = geneoCanvasRuntime.bounds;
        if (!board || !editorMain || !scene || !bounds)
        {
            renderGeneographEditorPreserveScroll({ action, preserveInspectorScroll: true, preserveSidebarScroll: true });
            return;
        }
        const diagram = board.diagram;
        const boardSpace = editorMain.querySelector('.geneo-board-space');
        if (boardSpace)
        {
            boardSpace.className = `geneo-board-space pattern-${diagram.canvas.backgroundPattern}`;
            const zoom = Math.max(.03, Math.min(1.8, state.geneoZoom / 100));
            const gridStep = geneoGridStep();
            boardSpace.style.setProperty('--geneo-grid-spacing', `${GENEO_GRID_SIZE * zoom * gridStep}px`);
            boardSpace.style.setProperty('--geneo-grid-origin-x', `${geneoGridOrigin(bounds.left, zoom, gridStep)}px`);
            boardSpace.style.setProperty('--geneo-grid-origin-y', `${geneoGridOrigin(bounds.top, zoom, gridStep)}px`);
        }
        scene.stage?.classList.toggle('show-sockets', Boolean(diagram.canvas.alwaysShowSockets));
        scene.cardPaintCache?.clear?.();
        if (typeof GeneoPixiRenderer !== 'undefined') GeneoPixiRenderer.markAllDirty(scene);
        scene.detailByNode?.clear();
        scene.objectGeometryRevision = (scene.objectGeometryRevision || 0) + 1;
        scene.lastPublishedSig = null;
        scene.lastCardsPlanKey = null;
        scene.lastEdgesPlanKey = null;
        const selected = geneoSelectedNodeIdSet();
        const selectedConns = geneoSelectedConnectionIdSet();
        const resizeId = selected.size === 1 && !selectedConns.size ? state.selectedGeneoNodeId : null;
        for (const [key, card] of scene.cards || [])
        {
            const node = scene.nodeById?.get(key);
            if (!node) continue;
            const template = document.createElement('template');
            template.innerHTML = renderGeneographObject(node).trim();
            const replacement = template.content.firstElementChild;
            if (!replacement) continue;
            if (card.hasAttribute('data-geneo-canvas-overlay')) replacement.setAttribute('data-geneo-canvas-overlay', '');
            if (card.hasAttribute('data-geneo-pinned-card')) replacement.setAttribute('data-geneo-pinned-card', '');
            card.replaceWith(replacement);
            scene.cards.set(key, replacement);
            if (resizeId === key)
                replacement.insertAdjacentHTML('beforeend', renderGeneographResizeHandles(node));
            if (typeof bindGeneographCanvasObjects === 'function')
                bindGeneographCanvasObjects(replacement);
        }
        if (scene.stage) rememberGeneographSelection(scene.stage, board.diagram);
        if (refreshInspector) refreshGeneographInspectorOnly(editorMain);
        if (typeof geneoRequestSceneVisibility === 'function') geneoRequestSceneVisibility();
        updateGeneographUndoRedoDisabled();
    };
    if (action && typeof appPerf !== 'undefined' && appPerf.geneoAction) return appPerf.geneoAction(action, run);
    return run();
}

function nextGeneoObjectPosition(width, height)
{
    const center = geneoCurrentViewportCenter() || geneoContentCenter();
    const baseX = center.x - width / 2;
    const baseY = center.y - height / 2;
    const nodes = selectedGeneographDiagram()?.nodes || [];
    const overlaps = candidate => nodes.some(node =>
        candidate.x < node.x + node.width + 18
        && candidate.x + width + 18 > node.x
        && candidate.y < node.y + node.height + 18
        && candidate.y + height + 18 > node.y
    );
    const offsets = [{ x: 0, y: 0 }];
    for (let ring = 1; ring <= 10; ring += 1)
    {
        const step = ring * 34;
        offsets.push(
            { x: step, y: 0 }, { x: step, y: step }, { x: 0, y: step },
            { x: -step, y: step }, { x: -step, y: 0 }, { x: -step, y: -step },
            { x: 0, y: -step }, { x: step, y: -step }
        );
    }
    const candidate = offsets.map(offset => ({
        x: baseX + offset.x,
        y: baseY + offset.y
    })).find(position => !overlaps(position));
    return candidate || { x: baseX, y: baseY };
}

function isGeneographRichTextNode(
    node
)
{
    return Boolean(
        node
        && (
            node.type === 'text'
          || node.type === 'sticky'
        )
    );
}

function geneographRichTextDisplayHtml(
    node
)
{
    const text =
        geneoNodeDisplayText(
            node
        );

    if (!text)
    {
        return `
          <span
            class="geneo-rich-text-placeholder">
            ${escapeHtml(geneoText('scene.doubleClickToEdit'))}
          </span>
        `;
    }

    const glyph = node.noteRef
        ? `<span class="geneo-note-link-glyph" aria-hidden="true">${icon.note}</span>`
        : '';

    return glyph + renderRichTextDeltaHtml(
        geneoNodeDisplayDelta(
            node
        ),

        text
    );
}

function renderGeneographRichTextInspectorContent(
    node
)
{
    const editing =
        state.geneoInlineEditNodeId
          === node.id;

    if (!editing)
    {
        return `
          <div
            class="
              geneo-rich-text-inspector-preview
              geneo-rich-text-inspector-${escapeHtml(
                    node.type
                )}
            " role="button" tabindex="0" aria-label="${escapeHtml(geneoText('editor.editText'))}" title="${escapeHtml(geneoText('editor.editText'))}" data-geneo-edit-rich-text="${escapeHtml(node.id)}">
            ${geneographRichTextDisplayHtml(
                node
            )}
          </div>
        `;
    }

    const toolbarLabel =
        geneoText(node.type === 'sticky' ? 'richText.stickyFormatting' : 'richText.textFormatting');

    return `
        <div
          class="geneo-rich-text-inspector"
          data-geneo-rich-text-inspector="${escapeHtml(
                node.id
            )}">

          <div
            class="notes-rich-editor-shell geneo-rich-text-inspector-editor-shell"
            data-geneo-inspector-rich-text-editor-shell>

            ${renderRichTextToolbar({
                id:
                'geneoInspectorRichTextToolbar',

                className:
                'geneo-rich-text-inspector-toolbar',

                ariaLabel:
                toolbarLabel
            })}

            <div
              class="geneo-rich-text-inspector-editor"
              data-geneo-inspector-rich-text-editor>
            </div>

            <textarea
              class="geneo-rich-text-inspector-fallback"
              data-geneo-inspector-rich-text-fallback
              aria-label="${escapeHtml(
                    geneoText(node.type === 'sticky' ? 'richText.stickyContent' : 'richText.textContent')
                )}"
              hidden>${escapeHtml(
                    geneoNodeDisplayText(node)
                )}</textarea>
          </div>

          <div
            class="geneo-rich-text-inspector-actions">
            <button
              class="button secondary"
              type="button"
              data-geneo-rich-text-cancel>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-geneo-rich-text-done>
              ${escapeHtml(geneoText('richText.done'))}
            </button>
          </div>
        </div>
      `;
}

function renderGeneographRichTextToolbar(
    node
)
{
    if (
        !isGeneographRichTextNode(
            node
        )
        || state.geneoInlineEditNodeId
          !== node.id
    )
    {
        return '';
    }

    return renderRichTextToolbar({
        id:
          'geneoRichTextToolbar',

        className:
          'geneo-rich-text-toolbar',

        ariaLabel:
          geneoText(node.type === 'sticky'
              ? 'richText.stickyFormatting'
              : 'richText.textFormatting')
    });
}

function captureGeneographRichTextDraft()
{
    if (
        !geneoRichTextRuntime
            .nodeId
    )
    {
        return null;
    }

    return {
        nodeId:
          geneoRichTextRuntime
              .nodeId,

        delta:
          cloneRichTextDelta(
              geneoRichTextRuntime
                  .draftDelta
          ),

        text:
          geneoRichTextRuntime
              .draftText,

        fallbackActive:
          geneoRichTextRuntime
              .fallbackActive
    };
}

function destroyGeneographRichTextEditor()
{
    Object.values(geneoRichTextRuntime.instances).forEach(closeGeneoRichTextColorPicker);
    Object.entries(
        geneoRichTextRuntime.instances
    ).forEach(([
        surface,
        instance
    ]) =>
    {
        const handler =
            geneoRichTextRuntime
                .textChangeHandlers[
                    surface
                ];

        if (
            instance
          && handler
        )
        {
            instance.off(
                'text-change',
                handler
            );
            instance.off('editor-change', syncGeneographRichTextToolbars);
        }
    });

    if (
        geneoRichTextRuntime
            .outsidePointerHandler
    )
    {
        document.removeEventListener(
            'pointerdown',
            geneoRichTextRuntime
                .outsidePointerHandler,
            true
        );
    }

    if (
        geneoRichTextRuntime
            .keydownHandler
    )
    {
        document.removeEventListener(
            'keydown',
            geneoRichTextRuntime
                .keydownHandler,
            true
        );
    }

    geneoRichTextRuntime.nodeId =
        '';

    geneoRichTextRuntime.instances = {
        canvas: null,
        inspector: null
    };

    geneoRichTextRuntime
        .textChangeHandlers = {
            canvas: null,
            inspector: null
        };

    geneoRichTextRuntime
        .fallbackElements = {
            canvas: null,
            inspector: null
        };

    geneoRichTextRuntime
        .outsidePointerHandler =
            null;

    geneoRichTextRuntime
        .keydownHandler =
            null;

    geneoRichTextRuntime.draftDelta =
        null;

    geneoRichTextRuntime.draftText =
        '';

    geneoRichTextRuntime.toolbarRange =
        { index: 0, length: 0 };

    geneoRichTextRuntime.syncing =
        false;

    geneoRichTextRuntime
        .fallbackActive =
            false;
}

function bindGeneographRichTextSessionGuards(
    node
)
{
    const selector =
        `[data-geneo-node="${
            CSS.escape(node.id)
        }"]`;

    const outsidePointerHandler =
        event =>
        {
            if (
                geneoRichTextRuntime
                    .nodeId !== node.id
            )
            {
                return;
            }

            if (
                (geneoPaintRuntime.draftTarget?.richText && geneoPaintRuntime.popover?.contains(event.target))
            || event.target.closest(
                    selector
                )
            || event.target.closest(
                '[data-geneo-rich-text-inspector]'
            )
            )
            {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            commitGeneoInlineEdit(
                false
            );
        };

    const keydownHandler =
        event =>
        {
            if (
                geneoRichTextRuntime
                    .nodeId !== node.id
            )
            {
                return;
            }

            if (geneoPaintRuntime.draftTarget?.richText && geneoPaintRuntime.popover)
            {
                if (event.key === 'Escape')
                {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    closeGeneoPaintPopover();
                    return;
                }
                if (geneoPaintRuntime.popover.contains(event.target)) return;
            }

            if (
                event.key === 'Escape'
            )
            {
                event.preventDefault();
                event.stopPropagation();

                commitGeneoInlineEdit(
                    true
                );

                return;
            }

            if (
                event.key === 'Enter'
            && (
                event.ctrlKey
              || event.metaKey
            )
            )
            {
                event.preventDefault();
                event.stopPropagation();

                commitGeneoInlineEdit(
                    false
                );
            }
        };

    geneoRichTextRuntime
        .outsidePointerHandler =
            outsidePointerHandler;

    geneoRichTextRuntime
        .keydownHandler =
            keydownHandler;

    document.addEventListener(
        'pointerdown',
        outsidePointerHandler,
        true
    );

    document.addEventListener(
        'keydown',
        keydownHandler,
        true
    );
}

// The canvas and inspector editors show one draft, but Quill empties the toolbar
// of an editor without focus, so a heading there would read as Normal. Both
// toolbars describe the last selection, whichever editor holds it.
function syncGeneographRichTextToolbars()
{
    const instances = Object.values(geneoRichTextRuntime.instances).filter(Boolean);
    const range = instances.map(instance => instance.getSelection()).find(Boolean);
    if (range) geneoRichTextRuntime.toolbarRange = range;
    instances.filter(instance => !instance.hasFocus()).forEach(instance =>
    {
        const end = Math.max(0, instance.getLength() - 1);
        const index = Math.min(geneoRichTextRuntime.toolbarRange.index, end);
        instance.getModule('toolbar').update({
            index, length: Math.min(geneoRichTextRuntime.toolbarRange.length, end - index)
        });
        instance.theme.pickers.forEach(picker => picker.update());
    });
}

function initializeGeneographRichTextEditor(
    node,
    {
        draft = null
    } = {}
)
{
    if (
        !isGeneographRichTextNode(
            node
        )
    )
    {
        return;
    }

    const nodeElement =
        main.querySelector(
            `[data-geneo-node="${
                CSS.escape(node.id)
            }"]`
        );

    const inspector =
        main.querySelector(
            `[data-geneo-rich-text-inspector="${
                CSS.escape(node.id)
            }"]`
        );

    if (!nodeElement)
    {
        return;
    }

    const matchingDraft =
        draft?.nodeId === node.id
            ? draft
            : null;

    const initialDelta =
        matchingDraft
            ? cloneRichTextDelta(
                matchingDraft.delta
            )
            : cloneRichTextDelta(
                geneoNodeDisplayDelta(node)
            );

    const initialText =
        matchingDraft
            ? String(
                matchingDraft.text || ''
            )
            : geneoNodeDisplayText(node);

    geneoRichTextRuntime.nodeId =
        node.id;

    geneoRichTextRuntime.draftDelta =
        initialDelta;

    geneoRichTextRuntime.draftText =
        initialText;

    const surfaces = [
        {
            key: 'canvas',

            shell:
            nodeElement.querySelector(
                '[data-geneo-rich-text-editor-shell]'
            ),

            toolbar:
            nodeElement.querySelector(
                '#geneoRichTextToolbar'
            ),

            editorHost:
            nodeElement.querySelector(
                '[data-geneo-rich-text-editor]'
            ),

            fallback:
            nodeElement.querySelector(
                '[data-geneo-rich-text-fallback]'
            ),

            bounds:
            nodeElement,

            editorLabel:
            geneoText(node.type === 'sticky' ? 'richText.stickyContent' : 'richText.textContent')
        },

        {
            key: 'inspector',

            shell:
            inspector?.querySelector(
                '[data-geneo-inspector-rich-text-editor-shell]'
            ),

            toolbar:
            inspector?.querySelector(
                '#geneoInspectorRichTextToolbar'
            ),

            editorHost:
            inspector?.querySelector(
                '[data-geneo-inspector-rich-text-editor]'
            ),

            fallback:
            inspector?.querySelector(
                '[data-geneo-inspector-rich-text-fallback]'
            ),

            bounds:
            inspector,

            editorLabel:
            geneoText(node.type === 'sticky' ? 'richText.stickyContent' : 'richText.textContent')
        }
    ].filter(surface =>
        surface.shell
        && surface.toolbar
        && surface.editorHost
        && surface.fallback
    );

    if (!surfaces.length)
    {
        return;
    }

    bindGeneographRichTextSessionGuards(
        node
    );

    const requestedSurface =
        state.geneoInlineEditSurface
          === 'inspector'
            ? 'inspector'
            : 'canvas';

    const center =
        geneoCurrentViewportCenter();

    /*
       * Plain-text fallback uses both surfaces
       * as synchronized views of the same draft.
       */
    if (
        typeof window.Quill
          !== 'function'
    )
    {
        geneoRichTextRuntime
            .fallbackActive =
                true;

        surfaces.forEach(surface =>
        {
            surface.toolbar.hidden =
                true;

            surface.editorHost.hidden =
                true;

            surface.fallback.hidden =
                false;

            surface.fallback.value =
                initialText;

            geneoRichTextRuntime
                .fallbackElements[
                    surface.key
                ] =
                    surface.fallback;

            surface.fallback.addEventListener(
                'focus',
                () =>
                {
                    state.geneoInlineEditSurface =
                        surface.key;
                }
            );

            surface.fallback.addEventListener(
                'input',
                () =>
                {
                    geneoRichTextRuntime
                        .draftText =
                            surface.fallback.value;

                    geneoRichTextRuntime
                        .draftDelta =
                            null;

                    Object.entries(
                        geneoRichTextRuntime
                            .fallbackElements
                    ).forEach(([
                        key,
                        element
                    ]) =>
                    {
                        if (
                            key !== surface.key
                  && element
                        )
                        {
                            element.value =
                                surface.fallback.value;
                        }
                    });
                }
            );
        });

        const target =
            geneoRichTextRuntime
                .fallbackElements[
                    requestedSurface
                ]
          || geneoRichTextRuntime
              .fallbackElements.canvas
          || geneoRichTextRuntime
              .fallbackElements.inspector;

        requestAnimationFrame(
            () =>
            {
                target?.focus({
                    preventScroll: true
                });

                if (
                    target
              && state
                  .geneoInlineEditSelectAll
                )
                {
                    target.select();
                }

                state
                    .geneoInlineEditSelectAll =
                        false;

                if (
                    requestedSurface
              === 'canvas'
              && center
                )
                {
                    scheduleGeneographViewportRestore(
                        center
                    );
                }
            }
        );

        return;
    }

    const synchronize =
        (
            sourceKey,
            sourceInstance
        ) =>
        {
            if (
                geneoRichTextRuntime.syncing
            )
            {
                return;
            }

            geneoRichTextRuntime.syncing =
                true;

            const delta =
                normalizeRichTextDelta(
                    sourceInstance
                        .getContents()
                );

            geneoRichTextRuntime
                .draftDelta =
                    delta;

            geneoRichTextRuntime
                .draftText =
                    plainTextFromQuill(
                        sourceInstance
                    );

            Object.entries(
                geneoRichTextRuntime
                    .instances
            ).forEach(([
                key,
                instance
            ]) =>
            {
                if (
                    key === sourceKey
              || !instance
                )
                {
                    return;
                }

                if (delta)
                {
                    instance.setContents(
                        delta,
                        'silent'
                    );
                }
                else
                {
                    instance.setText(
                        geneoRichTextRuntime
                            .draftText,
                        'silent'
                    );
                }
            });

            geneoRichTextRuntime.syncing =
                false;
            syncGeneographRichTextToolbars();
        };

    surfaces.forEach(surface =>
    {
        const instance =
            createRichTextQuill({
                editorHost:
              surface.editorHost,

                toolbar:
              surface.toolbar,

                bounds:
              surface.bounds,

                placeholder:
              geneoText(node.type === 'sticky' ? 'richText.stickyPlaceholder' : 'richText.textPlaceholder'),

                toolbarLabel:
              geneoText(node.type === 'sticky' ? 'richText.stickyFormatting' : 'richText.textFormatting'),

                editorLabel:
              surface.editorLabel
            });

        if (!instance)
        {
            return;
        }

        if (initialDelta)
        {
            instance.setContents(
                initialDelta,
                'silent'
            );
        }
        else
        {
            instance.setText(
                initialText,
                'silent'
            );
        }

        instance.history.clear();

        geneoRichTextRuntime
            .instances[
                surface.key
            ] =
                instance;

        const textChangeHandler =
            (
                delta,
                oldDelta,
                source
            ) =>
            {
                if (
                    source !== 'user'
              || geneoRichTextRuntime
                  .nodeId !== node.id
                )
                {
                    return;
                }

                synchronize(
                    surface.key,
                    instance
                );
            };

        geneoRichTextRuntime
            .textChangeHandlers[
                surface.key
            ] =
                textChangeHandler;

        instance.on(
            'text-change',
            textChangeHandler
        );
        instance.on('editor-change', syncGeneographRichTextToolbars);

        instance.root.addEventListener(
            'focus',
            () =>
            {
                state.geneoInlineEditSurface =
                    surface.key;
            }
        );

        surface.toolbar.addEventListener(
            'pointerdown',
            () =>
            {
                state.geneoInlineEditSurface =
                    surface.key;
                // Format the text the toolbar describes, not this editor's old caret.
                if (!instance.hasFocus())
                    instance.setSelection(geneoRichTextRuntime.toolbarRange, 'silent');
            }
        );
    });

    const targetInstance =
        geneoRichTextRuntime
            .instances[
                requestedSurface
            ]
        || geneoRichTextRuntime
            .instances.canvas
        || geneoRichTextRuntime
            .instances.inspector;

    requestAnimationFrame(
        () =>
        {
            if (!targetInstance)
            {
                return;
            }

            targetInstance.root.focus({
                preventScroll: true
            });

            const contentLength =
                Math.max(
                    0,
                    targetInstance
                        .getLength() - 1
                );

            if (
                state
                    .geneoInlineEditSelectAll
            && contentLength
            )
            {
                targetInstance.setSelection(
                    0,
                    contentLength,
                    'silent'
                );
            }
            else
            {
                targetInstance.setSelection(
                    contentLength,
                    0,
                    'silent'
                );
            }

            state
                .geneoInlineEditSelectAll =
                    false;

            /*
           * Quill's selection update occurs after
           * the board rerender. Reassert the object
           * center after that focus/selection work.
           */
            if (
                requestedSurface
            === 'canvas'
            && center
            )
            {
                scheduleGeneographViewportRestore(
                    center
                );
            }
        }
    );
}

function focusGeneographInlineEditor()
{
    const input = main.querySelector('[data-geneo-inline-input]');
    if (!input)
    {
        state.geneoInlineEditSelectAll = false;
        return;
    }
    input.focus({ preventScroll: true });
    if (state.geneoInlineEditSelectAll && typeof input.select === 'function') input.select();
    state.geneoInlineEditSelectAll = false;
}

function beginGeneographInlineEdit(
    nodeId,
    {
        selectAll = false,
        surface = 'canvas'
    } = {}
)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return beginGeneographInlineEditWithDiagnosticsBody(nodeId, { selectAll, surface });
    return appPerf.geneoAction('edit', () => beginGeneographInlineEditWithDiagnosticsBody(nodeId, { selectAll, surface }));
}

function beginGeneographInlineEditWithDiagnosticsBody(
    nodeId,
    {
        selectAll = false,
        surface = 'canvas'
    } = {}
)
{
    const node =
        getGeneographNode(
            nodeId
        );

    if (
        !node
        || ![
            'text',
            'sticky',
            'panel'
        ].includes(node.type)
    )
    {
        return;
    }

    if (
        state.geneoInlineEditNodeId
        && state.geneoInlineEditNodeId
          !== nodeId
    )
    {
        commitGeneoInlineEdit(
            false
        );
    }

    selectGeneographNode(
        nodeId
    );

    state.geneoInlineEditNodeId =
        nodeId;

    state.geneoInlineEditSelectAll =
        selectAll;

    state.geneoInlineEditSurface =
        surface === 'inspector'
            ? 'inspector'
            : 'canvas';

    renderGeneographEditorPreserveScroll({
        preserveInspectorScroll:
          true
    });

    if (node.type === 'panel')
    {
        requestAnimationFrame(
            focusGeneographInlineEditor
        );
    }
}

function addGeneographObject(
    type
)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return addGeneographObjectWithDiagnosticsBody(type);
    return appPerf.geneoAction('addObject', () => addGeneographObjectWithDiagnosticsBody(type));
}

function addGeneographObjectWithDiagnosticsBody(
    type
)
{
    cancelGeneographPencilStroke();
    if (
        !GENEO_NODE_TYPES.has(type)
    )
    {
        return;
    }

    if (
        [
            'panel',
            'sticky',
            'text',
            'shape'
        ].includes(type)
    )
    {
        activateGeneographPlacementTool(
            type
        );

        return;
    }

    const endedPlacementTool =
        [
            'panel',
            'sticky',
            'text',
            'shape'
        ].includes(state.geneoTool);

    if (endedPlacementTool)
    {
        finishGeneographPlacementTool();
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    }

    cancelGeneographConnectionDraft();

    if (type === 'person')
    {
        openAddGeneographPersonModal();
        return;
    }

    if (type === 'image')
    {
        openGeneographImagePicker();
        return;
    }

    if (type === 'place')
    {
        openGeneographPlaceModal();
    }
}

function geneoCurrentMoveTool()
{
    return ['select', 'pan'].includes(
        state.geneoTool
    )
        ? state.geneoTool
        : 'pan';
}

function finishGeneographPlacementTool()
{
    const returnTool =
        state.geneoPlacementReturnTool;

    state.geneoPlacementReturnTool =
        null;

    state.geneoTool =
        ['select', 'pan'].includes(
            returnTool
        )
            ? returnTool
            : 'pan';
}

function activateGeneographPlacementTool(
    type
)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return activateGeneographPlacementToolWithDiagnosticsBody(type);
    return appPerf.geneoAction('toolSwitch', () => activateGeneographPlacementToolWithDiagnosticsBody(type));
}

function activateGeneographPlacementToolWithDiagnosticsBody(
    type
)
{
    cancelGeneographPencilStroke();
    if (
        ![
            'panel',
            'sticky',
            'text',
            'shape'
        ].includes(type)
    )
    {
        return;
    }

    cancelGeneographConnectionDraft();

    const alreadyActive =
        state.geneoTool === type;

    if (alreadyActive)
    {
        if (type === 'sticky' || type === 'text') return;

        if (type === 'shape')
        {
            geneoCreationToolSettings('shape').panelOpen = true;
            refreshGeneographToolChrome({ action: null });
            return;
        }
        finishGeneographPlacementTool();

        refreshGeneographToolChrome({ action: null });

        return;
    }

    state.geneoPlacementReturnTool =
        geneoCurrentMoveTool();

    state.geneoTool =
        type;

    if (type === 'shape') geneoCreationToolSettings('shape').panelOpen = true;

    refreshGeneographToolChrome({ action: null });

    const instruction =
        type === 'shape'
            ? geneoText('create.shapeHint', { shape: geneoShapeDisplayLabel(geneoCreationToolSettings('shape').shapeKind) })
            : geneoText('create.' + (type === 'panel' ? 'panelHint' : type === 'sticky' ? 'stickyHint' : 'textHint'));

    showToast(
        instruction
    );
}

function geneoPanelDraftRect(start, current)
{
    const left = Math.min(start.x, current.x);
    const top = Math.min(start.y, current.y);
    const right = Math.max(start.x, current.x);
    const bottom = Math.max(start.y, current.y);

    return {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top
    };
}

function updateGeneographPanelDraftDom(start, current)
{
    const draft = main.querySelector(
        '[data-geneo-panel-draft]'
    );

    if (!draft) return;

    const bounds =
        geneoCanvasRuntime.bounds
        || {
            left: 0,
            top: 0
        };

    const rect = geneoPanelDraftRect(
        start,
        current
    );

    draft.hidden = false;
    draft.style.left = `${rect.x - bounds.left}px`;
    draft.style.top = `${rect.y - bounds.top}px`;
    draft.style.width = `${rect.width}px`;
    draft.style.height = `${rect.height}px`;

    const shapePreview = state.geneoTool === 'shape';
    draft.classList.toggle('shape-preview', shapePreview);
    if (shapePreview)
    {
        const settings = geneoCreationToolSettings('shape');
        draft.style.setProperty('--geneo-node-bg', geneoPaintCssColor(settings.appearance.fill));
        draft.style.setProperty('--geneo-node-stroke', geneoPaintCssColor(settings.appearance.stroke));
        draft.style.setProperty('--geneo-node-stroke-width', String(settings.appearance.strokeWidth));
        draft.classList.toggle('stroke-dashed', settings.appearance.strokePattern === 'dashed');
        draft.querySelector('.geneo-shape-svg')?.remove();
        draft.insertAdjacentHTML('afterbegin', renderGeneographShapeContent({
            shapeKind: settings.shapeKind, width: Math.max(1, rect.width), height: Math.max(1, rect.height),
            appearance: settings.appearance
        }));
    }

    const size = draft.querySelector(
        '[data-geneo-panel-draft-size]'
    );

    if (size)
    {
        size.textContent =
            `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    }
}

function hideGeneographPanelDraftDom()
{
    const draft = main.querySelector(
        '[data-geneo-panel-draft]'
    );

    if (draft)
    {
        draft.hidden = true;
    }
}

function geneoPointToSegmentDistance(point, start, end)
{
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (!dx && !dy) return Math.hypot(point.x - start.x, point.y - start.y);
    const ratio = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(point.x - (start.x + ratio * dx), point.y - (start.y + ratio * dy));
}

function simplifyGeneographDrawingPoints(points, tolerance)
{
    if (!Array.isArray(points) || points.length <= 2) return points ? [...points] : [];
    let farthestIndex = 0;
    let farthestDistance = 0;
    for (let index = 1; index < points.length - 1; index += 1)
    {
        const distance = geneoPointToSegmentDistance(points[index], points[0], points.at(-1));
        if (distance > farthestDistance)
        {
            farthestDistance = distance;
            farthestIndex = index;
        }
    }
    if (farthestDistance <= tolerance) return [points[0], points.at(-1)];
    const first = simplifyGeneographDrawingPoints(points.slice(0, farthestIndex + 1), tolerance);
    const second = simplifyGeneographDrawingPoints(points.slice(farthestIndex), tolerance);
    return [...first.slice(0, -1), ...second];
}

function geneoSmoothAbsolutePath(points)
{
    if (!Array.isArray(points) || points.length < 2) return '';
    const number = value => Number(value.toFixed(3));
    let path = `M ${number(points[0].x)} ${number(points[0].y)}`;
    for (let index = 1; index < points.length - 1; index += 1)
    {
        const point = points[index];
        const next = points[index + 1];
        path += ` Q ${number(point.x)} ${number(point.y)} ${number((point.x + next.x) / 2)} ${number((point.y + next.y) / 2)}`;
    }
    const last = points.at(-1);
    return `${path} L ${number(last.x)} ${number(last.y)}`;
}

function updateGeneographPencilPreview(points = [])
{
    const preview = main.querySelector('[data-geneo-pencil-preview]');
    if (!preview) return;
    const path = geneoSmoothAbsolutePath(points);
    preview.hidden = !path;
    preview.setAttribute('d', path);
}

function cancelGeneographPencilStroke()
{
    if (geneoPointerState?.kind !== 'pencil') return false;
    geneoDrawPanPending = false;
    const activeStroke = geneoPointerState;
    if (typeof appPerf !== 'undefined') appPerf.geneoGestureEnd?.('canceled');
    geneoPointerState = null;
    if (activeStroke.wrap?.hasPointerCapture?.(activeStroke.pointerId))
    {
        activeStroke.wrap.releasePointerCapture(activeStroke.pointerId);
    }
    updateGeneographPencilPreview();
    return true;
}

function createGeneographDrawingFromPoints(sourcePoints, beforeSnapshot = null)
{
    const diagram = selectedGeneographDiagram();
    const defaults = geneoNodeDefaults('drawing');
    const zoom = Math.max(.03, state.geneoZoom / 100);
    const points = simplifyGeneographDrawingPoints(sourcePoints, 1.5 / zoom);
    if (!diagram || points.length < 2) return null;
    const length = points.slice(1).reduce((total, point, index) => total + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
    if (length < 4 / zoom) return null;
    const minX = Math.min(...points.map(point => point.x));
    const maxX = Math.max(...points.map(point => point.x));
    const minY = Math.min(...points.map(point => point.y));
    const maxY = Math.max(...points.map(point => point.y));
    const width = Math.max(defaults.minWidth, maxX - minX);
    const height = Math.max(defaults.minHeight, maxY - minY);
    const x = (minX + maxX) / 2 - width / 2;
    const y = (minY + maxY) / 2 - height / 2;
    const drawing = {
        id: createRuntimeId('geneo-node'),
        type: 'drawing',
        points: points.map(point => ({
            x: geneoNumber((point.x - x) / width, 0, 0, 1),
            y: geneoNumber((point.y - y) / height, 0, 0, 1)
        })),
        x,
        y,
        width,
        height,
        parentPanelId: null,
        order: Math.max(0, ...diagram.nodes.map(item => item.order || 0)) + 1,
        visible: true,
        locked: false,
        appearance: structuredClone(geneoCreationToolSettings('drawing').appearance)
    };
    if (beforeSnapshot) geneoPushHistorySnapshot(beforeSnapshot);
    else geneoPushHistory();
    diagram.nodes.push(drawing);
    drawing.parentPanelId = geneoContainingPanelForNode(drawing)?.id || null;
    selectGeneographNode(drawing.id);
    touchGeneographBoard();
    return drawing;
}

function createGeneographPanelFromRect(rect)
{
    const diagram = selectedGeneographDiagram();
    const defaults = geneoNodeDefaults('panel');

    if (
        !diagram
        || rect.width < defaults.minWidth
        || rect.height < defaults.minHeight
    )
    {
        return null;
    }

    geneoPushHistory();

    const panel = {
        id: createRuntimeId('geneo-node'),
        type: 'panel',
        title: geneoText('node.newPanel'),
        description: '',
        x: snapGeneographCoordinate(rect.x),
        y: snapGeneographCoordinate(rect.y),
        width: rect.width,
        height: rect.height,
        parentPanelId: null,
        order:
          Math.max(
              0,
              ...diagram.nodes.map(item => item.order || 0)
          ) + 1,
        visible: true,
        locked: false,
        appearance: {
            ...defaults.appearance
        }
    };

    diagram.nodes.push(panel);

    reconcileGeneographPanelMembership(panel.id);
    selectGeneographNode(panel.id);
    touchGeneographBoard();

    return panel;
}

function createGeneographShapeFromRect(rect, { useDefaultSize = false } = {})
{
    const diagram = selectedGeneographDiagram();
    const defaults = geneoNodeDefaults('shape');
    if (!diagram || !rect) return null;
    const source = useDefaultSize
        ? {
            x: rect.x - defaults.width / 2,
            y: rect.y - defaults.height / 2,
            width: defaults.width,
            height: defaults.height
        }
        : rect;
    if (source.width < defaults.minWidth || source.height < defaults.minHeight) return null;
    const position = snapGeneographPoint({ x: source.x, y: source.y });
    const shape = {
        id: createRuntimeId('geneo-node'),
        type: 'shape',
        shapeKind: normalizeGeneographShapeKind(geneoCreationToolSettings('shape').shapeKind),
        x: position.x,
        y: position.y,
        width: Math.max(defaults.minWidth, snapGeneographCoordinate(source.width)),
        height: Math.max(defaults.minHeight, snapGeneographCoordinate(source.height)),
        parentPanelId: null,
        order: Math.max(0, ...diagram.nodes.map(item => item.order || 0)) + 1,
        visible: true,
        locked: false,
        appearance: structuredClone(geneoCreationToolSettings('shape').appearance)
    };
    geneoPushHistory();
    diagram.nodes.push(shape);
    shape.parentPanelId = geneoContainingPanelForNode(shape)?.id || null;
    selectGeneographNode(shape.id);
    touchGeneographBoard();
    return shape;
}

function createGeneographPlaceNode(placeRef)
{
    const diagram = selectedGeneographDiagram();
    const defaults = geneoNodeDefaults('place');
    if (!diagram || !placeRef) return null;
    const position = snapGeneographPoint(nextGeneoObjectPosition(defaults.width, defaults.height));
    const node = {
        id: createRuntimeId('geneo-node'),
        type: 'place',
        placeRef: structuredClone(placeRef),
        placeSizeMode: 'auto',
        x: position.x,
        y: position.y,
        width: defaults.width,
        height: defaults.height,
        parentPanelId: null,
        order: Math.max(0, ...diagram.nodes.map(item => item.order || 0)) + 1,
        visible: true,
        locked: false,
        appearance: structuredClone(defaults.appearance)
    };
    diagram.nodes.push(node);
    node.parentPanelId = geneoContainingPanelForNode(node)?.id || null;
    selectGeneographNode(node.id);
    return node;
}

