// Geneograph keyboard shortcuts.

function ensureGeneographKeyboardBinding()
{
    if (geneoKeyboardBound) return; geneoKeyboardBound = true;
    // Escape closes an open menu first. Some menus are gone by the time the main
    // handler runs, so this is noted before any of them reacts.
    let escapeClosesMenu = false;
    document.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
            escapeClosesMenu = Boolean(state.geneoItemFilterOpen || document.querySelector('#projectMenu, #relativePopover'));
    }, true);
    document.addEventListener('keydown', event =>
    {
        if (event.key === 'Shift')
        {
            geneoShiftPressed = true;
        }
        if ((event.key === 'Control' || event.key === 'Meta') && !event.repeat && state.activeModule === 'Geneograph'
            && state.geneoView === 'board' && !modalBackdrop.classList.contains('open')
            && !event.target.closest?.('input,textarea,select,[contenteditable="true"]'))
        {
            setGeneoCtrlSelectPressed(true);
        }
        if (state.activeModule !== 'Geneograph' || state.geneoView !== 'board' || modalBackdrop.classList.contains('open')) return;
        if (event.key === 'Escape' && geneoImageCropRuntime)
        {
            event.preventDefault();
            event.stopPropagation();
            geneoFinishImageCrop(false);
            return;
        }
        if (event.key === 'Enter' && geneoImageCropRuntime && !event.target.closest?.('button'))
        {
            event.preventDefault();
            geneoFinishImageCrop(true);
            return;
        }
        if (event.key === 'Escape' && event.target.closest?.('[data-geneo-connection-panel]'))
        {
            event.preventDefault();
            geneoConnectionToolRuntime.panelOpen = false;
            renderGeneographEditorPreserveScroll();
            suppressSplitFocusAfterEscape(main.querySelector('[data-geneo-connection-main]'));
            return;
        }
        const editable = event.target.closest('input,textarea,select,[contenteditable="true"]');
        if (editable) return;
        // Non-Latin layouts report their own letters; the physical key names the shortcut.
        const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey
            ? (/^[a-z]$/i.test(event.key) ? event.key : event.code.replace(/^Key/, '')).toLowerCase() : '';
        if (shortcut)
        {
            const key = shortcut;
            if (key === 'a')
            {
                event.preventDefault();
                if (geneoPointerState || geneoImageCropRuntime) return;
                selectAllGeneographObjects();
                refreshGeneographSelection('canvasSelection');
                return;
            }
            if (key === 'c' && selectedGeneographNodes().length)
            {
                event.preventDefault(); copyGeneographSelection(); return;
            }
            if (key === 'x' && selectedGeneographNodes().length)
            {
                event.preventDefault(); closeGeneographObjectContextMenu(); cutGeneographSelection(); return;
            }
            if (key === 'v' && geneoObjectClipboard?.boardId === selectedGeneographBoard()?.id)
            {
                event.preventDefault(); closeGeneographObjectContextMenu(); pasteGeneographObjects(); return;
            }
        }
        if (shortcut === 'z')
        {
            event.preventDefault(); event.shiftKey ? redoGeneographChange() : undoGeneographChange(); return;
        }
        if (shortcut === 'y')
        {
            event.preventDefault(); redoGeneographChange(); return;
        }
        if (event.key === 'Escape' && cancelGeneographMarquee())
        {
            event.preventDefault();
            refreshGeneographSelection('canvasSelection');
            return;
        }
        if (event.key === 'Escape' && (state.geneoTool === 'pencil' || geneoPointerState?.kind === 'pencil'))
        {
            event.preventDefault();
            cancelGeneographPencilStroke();
            state.geneoTool = 'pan';
            refreshGeneographToolChrome();
            return;
        }
        if (event.key === 'Escape' && geneoPointerState?.kind === 'move-group')
        {
            event.preventDefault();
            const drag = geneoPointerState;
            if (typeof appPerf !== 'undefined') appPerf.geneoGestureEnd?.('canceled');
            geneoPointerState = null;
            geneoEndSceneTranslation();
            const board = selectedGeneographBoard();
            if (board) geneoReplaceBoardDiagram(board, JSON.parse(drag.beforeSnapshot));
            if (!drag.deferredHistory)
            {
                geneoHistoryRuntime.undo.length = drag.undoLength;
                geneoHistoryRuntime.redo = drag.redo;
            }
            geneoClearAlignmentGuides();
            renderGeneographEditorPreserveScroll();
            return;
        }
        if (
            event.key === 'Escape'
          && (
              state.geneoTool === 'panel'
            || state.geneoTool === 'sticky'
            || state.geneoTool === 'text'
            || state.geneoTool === 'shape'
            || geneoPointerState?.kind
              === 'draw-panel'
            || geneoPointerState?.kind
              === 'draw-shape'
          )
        )
        {
            event.preventDefault();

            if (typeof appPerf !== 'undefined') appPerf.geneoGestureEnd?.('canceled');
            geneoPointerState = null;
            hideGeneographPanelDraftDom();

            finishGeneographPlacementTool();

            refreshGeneographToolChrome();
            return;
        }
        // One Escape leaves the Connect tool, with or without a started line (#1089).
        if (event.key === 'Escape' && state.geneoTool === 'connect' && !event.defaultPrevented && !escapeClosesMenu
            && (!geneoPointerState || geneoPointerState.kind === 'pan'))
        {
            event.preventDefault();
            exitGeneographConnectionTool();
            // A key press makes the focused point count as keyboard focus, so it would stay highlighted.
            if (document.activeElement?.matches?.('[data-geneo-port-node], [data-geneo-family-junction]'))
            {
                const connect = main.querySelector('[data-geneo-connection-main]');
                connect?.focus({ preventScroll: true });
                suppressSplitFocusAfterEscape(connect);
            }
            return;
        }
        if (event.key === 'Escape' && geneoCanvasRuntime.connectionClick)
        {
            event.preventDefault(); clearGeneographConnectionClick(); return;
        }
        if (event.key === 'Escape')
        {
            if (event.defaultPrevented || escapeClosesMenu || geneoPointerState
                || !(state.selectedGeneoNodeIds.length || state.selectedGeneoConnectionIds.length)) return;
            event.preventDefault();
            selectGeneographCanvas();
            refreshGeneographSelection('canvasSelection');
            return;
        }
        if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10')
        {
            // Focused cards, lines and rows open their own menu; this covers a selection without focus.
            if (event.target !== document.body && !event.target.closest?.('[data-geneo-canvas-wrap]')) return;
            if (openGeneographSelectionContextMenu()) event.preventDefault();
            return;
        }
        if (event.key === 'Delete' || event.key === 'Backspace')
        {
            if (Number.isInteger(state.selectedGeneoWaypointIndex))
            {
                const connection = selectedGeneographConnection(); if (connection?.route.waypoints[state.selectedGeneoWaypointIndex])
                {
                    geneoPushHistory(); connection.route.waypoints.splice(state.selectedGeneoWaypointIndex, 1); state.selectedGeneoWaypointIndex = null; touchGeneographBoard(); renderGeneographEditorPreserveScroll();
                }
            }
            else deleteGeneographSelection(); return;
        }
        // Arrows belong to the toolbar or menu that holds focus, not to the selection.
        if (event.defaultPrevented || event.target.closest?.('[role="toolbar"], [role="menu"]')) return;
        const selectedNodes = selectedGeneographNodes();
        const selectedConnections = selectedGeneographConnections();
        if ((!selectedNodes.length && !selectedConnections.length) || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
        const moving = geneoGroupMoveSnapshot(selectedNodes);
        const movingConnections = geneoConnectionMoveSnapshot(moving, selectedConnections);
        if (!moving.length && !movingConnections.length) return;
        event.preventDefault(); geneoPushHistory();
        const amount = selectedGeneographDiagram().canvas.snapToGrid
            ? GENEO_GRID_SIZE * (event.shiftKey ? 5 : 1) : event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0;
        const dy = event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0;
        applyGeneographSelectionTranslation({ nodes: moving, connections: movingConnections }, dx, dy);
        touchGeneographBoard(); renderGeneographEditorPreserveScroll();
    });
    document.addEventListener('keyup', event =>
    {
        if (event.key === 'Shift')
        {
            geneoShiftPressed = false;
        }
        if ((event.key === 'Control' || event.key === 'Meta') && !event.ctrlKey && !event.metaKey)
            setGeneoCtrlSelectPressed(false);
    });
    document.addEventListener('focusin', event =>
    {
        if (event.target.closest?.('input,textarea,select,[contenteditable="true"]')
            || modalBackdrop.contains(event.target)) setGeneoCtrlSelectPressed(false);
    });
    window.addEventListener('blur', () =>
    {
        geneoShiftPressed = false;
        setGeneoCtrlSelectPressed(false);
    });
}
