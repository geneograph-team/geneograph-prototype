// Geneograph canvas controls: intentional clicks, connection and creation tools, canvas objects and marquee.

const GENEO_CANVAS_CLICK_DRAG_THRESHOLD = 6;

const GENEO_CANVAS_INTERACTIVE_SELECTOR = [
    'button',
    'input',
    'textarea',
    'select',
    'a',
    '[contenteditable]',
    '.rich-text-toolbar',
    '.ql-tooltip',
    '[data-geneo-node]',
    '.geneo-connection-hit',
    '.geneo-segment-hit',
    '[data-geneo-waypoint]',
    '[data-geneo-family-junction]'
].join(',');

function geneographCanvasTargetIsInteractive(
    target
)
{
    const element =
        target instanceof Element
            ? target
            : target?.parentElement || null;

    return Boolean(
        element?.closest(
            GENEO_CANVAS_INTERACTIVE_SELECTOR
        )
    );
}

function bindGeneographIntentionalCanvasClick(
    wrap
)
{
    if (!wrap) return;

    const thresholdSquared =
        GENEO_CANVAS_CLICK_DRAG_THRESHOLD
        * GENEO_CANVAS_CLICK_DRAG_THRESHOLD;

    let gesture = null;
    let allowNextCanvasClick = false;

    const removeWindowListeners = () =>
    {
        window.removeEventListener(
            'pointermove',
            handlePointerMove,
            true
        );

        window.removeEventListener(
            'pointerup',
            handlePointerUp,
            true
        );

        window.removeEventListener(
            'pointercancel',
            handlePointerCancel,
            true
        );
    };

    const resetGesture = () =>
    {
        gesture = null;
        removeWindowListeners();
    };

    const handlePointerMove = event =>
    {
        if (
            !gesture ||
          event.pointerId !== gesture.pointerId
        )
        {
            return;
        }

        const deltaX =
            event.clientX - gesture.startX;

        const deltaY =
            event.clientY - gesture.startY;

        if (
            deltaX * deltaX + deltaY * deltaY >
          thresholdSquared
        )
        {
            gesture.moved = true;
        }
    };

    const finishPointerGesture = (
        event,
        cancelled = false
    ) =>
    {
        if (
            !gesture ||
          event.pointerId !== gesture.pointerId
        )
        {
            return;
        }

        const deltaX =
            event.clientX - gesture.startX;

        const deltaY =
            event.clientY - gesture.startY;

        const exceededThreshold =
            gesture.moved ||
          deltaX * deltaX + deltaY * deltaY >
            thresholdSquared;

        allowNextCanvasClick =
            !cancelled &&
          !gesture.modified &&
          gesture.startedOnEmptyCanvas &&
          !geneographCanvasTargetIsInteractive(
              event.target
          ) &&
          !exceededThreshold;

        resetGesture();
    };

    function handlePointerUp(event)
    {
        finishPointerGesture(
            event,
            false
        );
    }

    function handlePointerCancel(event)
    {
        finishPointerGesture(
            event,
            true
        );
    }

    /*
       * Capture phase records the true pointer origin before
       * a node, Quill, or another board control can stop the
       * event from propagating.
       */
    wrap.addEventListener(
        'pointerdown',
        event =>
        {
            allowNextCanvasClick = false;
            resetGesture();

            if (
                event.button !== 0 ||
            event.isPrimary === false
            )
            {
                return;
            }

            gesture = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startY: event.clientY,
                modified: event.shiftKey || event.ctrlKey || event.metaKey,
                startedOnEmptyCanvas:
              !geneographCanvasTargetIsInteractive(
                  event.target
              ),
                moved: false
            };

            /*
           * Window listeners let the gesture finish safely
           * even when the pointer leaves the original node.
           * They do not prevent defaults or capture the pointer.
           */
            window.addEventListener(
                'pointermove',
                handlePointerMove,
                true
            );

            window.addEventListener(
                'pointerup',
                handlePointerUp,
                true
            );

            window.addEventListener(
                'pointercancel',
                handlePointerCancel,
                true
            );
        },
        true
    );

    wrap.addEventListener(
        'click',
        event =>
        {
            const intentionalCanvasClick =
                allowNextCanvasClick;

            /*
           * Consume the authorization once. A later synthetic
           * or unrelated click must not inherit it.
           */
            allowNextCanvasClick = false;

            if (
                !intentionalCanvasClick ||
            geneoCanvasRuntime.suppressNodeClick ||
            geneographCanvasTargetIsInteractive(
                event.target
            )
            )
            {
                return;
            }

            if (geneoImageCropRuntime)
            {
                if (event.detail === 2)
                {
                    event.preventDefault();
                    geneoFinishImageCrop(true, { restoreFocus: false });
                }
                return;
            }

            if (
                geneoEffectiveCanvasTool() === 'connect'
            )
            {
            /*
             * Preserve the existing connect-mode behavior:
             * the first empty-canvas click remains inert and
             * the second click in a double-click exits to Pan.
             */
                if (event.detail !== 2)
                {
                    return;
                }

                event.preventDefault();

                exitGeneographConnectionTool();
                return;
            }

            if (event.ctrlKey || event.metaKey || event.shiftKey)
            {
                return;
            }

            const hadSelection =
                Boolean(
                    state.selectedGeneoNodeId
              || state.selectedGeneoConnectionId
              || state.selectedGeneoNodeIds
                  .length
              || state
                  .selectedGeneoConnectionIds
                  .length
              || Number.isInteger(
                  state.selectedGeneoWaypointIndex
              )
                );

            const hadConnectionDraft =
                Boolean(
                    state.geneoConnectionDraft
                );

            selectGeneographCanvas();
            cancelGeneographConnectionDraft();

            /*
           * Clicking an already selected Canvas is a no-op.
           * Avoid recreating the inspector and losing its
           * current scroll position.
           */
            if (
                !hadSelection
            && !hadConnectionDraft
            )
            {
                return;
            }

            if (hadConnectionDraft) refreshGeneographToolChrome({ action: null });
            refreshGeneographSelection('canvasSelection', { force: hadConnectionDraft });
        }
    );
}

function refreshGeneoConnectionToolUi(previewPaint = null)
{
    const currentStyle = geneoConnectionToolStyle();
    const style = previewPaint ? { ...currentStyle, line: previewPaint } : currentStyle;
    const panel = main.querySelector('[data-geneo-connection-panel]');
    const pattern = panel?.querySelector('[data-geneo-connection-tool-pattern]');
    const arrows = panel?.querySelector('[data-geneo-connection-tool-arrows]');
    const swatch = panel?.querySelector('[data-geneo-connection-tool-swatch]');
    const width = panel?.querySelector('[data-geneo-connection-tool-width]');
    if (pattern)
    {
        pattern.querySelector('.geneo-line-sample')?.replaceWith(...new DOMParser().parseFromString(renderGeneoConnectionLineSample(style.pattern), 'text/html').body.children);
        pattern.title = geneoPatternLabel(style.pattern);
        pattern.setAttribute('aria-label', `${geneoText('controls.pattern')}: ${pattern.title}`);
    }
    if (arrows)
    {
        arrows.querySelector('.geneo-line-sample')?.replaceWith(...new DOMParser().parseFromString(renderGeneoConnectionArrowSample(style.arrows), 'text/html').body.children);
        arrows.title = `${geneoText('controls.arrowheads')}: ${geneoArrowLabel(style.arrows)}`;
        arrows.setAttribute('aria-label', arrows.title);
    }
    if (swatch)
    {
        swatch.setAttribute('style', geneoPaintSwatchStyle(style.line));
        swatch.setAttribute('aria-label', `${geneoText('sidebar.connectionColor')}: ${style.line.color}`);
    }
    if (width) width.value = style.width;
    const mainButton = main.querySelector('[data-geneo-connection-main]');
    if (mainButton)
    {
        const title = `${geneoText('controls.connect')}: ${geneoPatternLabel(style.pattern)}`;
        mainButton.title = title;
        mainButton.setAttribute('aria-label', title);
    }
    const preview = main.querySelector('[data-geneo-connection-preview]');
    if (preview)
    {
        preview.style.stroke = geneoPaintCssColor(style.line);
        preview.style.strokeWidth = String(style.width);
        preview.style.strokeDasharray = geneoConnectionDashArray(style.pattern, style.width) || 'none';
        for (const end of ['start', 'end'])
        {
            const active = style.arrows === end || style.arrows === 'both';
            if (active) preview.setAttribute(`marker-${end}`, 'url(#geneo-preview-arrow)');
            else preview.removeAttribute(`marker-${end}`);
        }
        main.querySelector('#geneo-preview-arrow path')?.setAttribute('fill', geneoPaintCssColor(style.line));
    }
}

function refreshGeneoCreationToolUi(tool, previewPaint = null)
{
    const settings = geneoCreationToolSettings(tool);
    const appearance = previewPaint ? { ...settings.appearance, [previewPaint.property]: previewPaint.paint } : settings.appearance;
    const panel = main.querySelector(`[data-geneo-creation-panel="${tool}"]`);
    panel?.querySelectorAll('[data-geneo-creation-swatch]').forEach(swatch =>
    {
        const property = swatch.dataset.geneoCreationSwatch;
        const paint = appearance[property];
        swatch.setAttribute('style', geneoPaintSwatchStyle(paint));
        swatch.classList.toggle('is-none', !paint.enabled);
        swatch.setAttribute('aria-label', `${geneoPaintSubjectLabel(property)}: ${paint.enabled ? paint.color : geneoText('sidebar.none')}`);
    });
    const width = panel?.querySelector('[data-geneo-creation-width]');
    if (width) width.value = appearance.strokeWidth;
    const pattern = panel?.querySelector('[data-geneo-creation-pattern]');
    if (pattern)
    {
        pattern.querySelector('.geneo-line-sample')?.replaceWith(...new DOMParser().parseFromString(renderGeneoConnectionLineSample(appearance.strokePattern), 'text/html').body.children);
        pattern.setAttribute('aria-label', `${geneoText('controls.pattern')}: ${geneoPatternLabel(appearance.strokePattern)}`);
    }
    const preview = main.querySelector('[data-geneo-pencil-preview]');
    if (tool === 'drawing' && preview)
    {
        preview.style.stroke = geneoPaintCssColor(appearance.stroke);
        preview.style.strokeWidth = String(appearance.strokeWidth);
        preview.style.strokeDasharray = appearance.strokePattern === 'dashed' ? '8 7' : 'none';
    }
}

function openGeneoCreationPatternMenu(anchor, tool)
{
    if (!(anchor instanceof HTMLElement) || closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const pattern = geneoCreationToolSettings(tool).appearance.strokePattern;
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover tool-options-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('controls.strokePattern'));
    menu.innerHTML = ['solid', 'dashed'].map(value => `<button type="button" role="menuitemradio" aria-label="${escapeHtml(geneoPatternLabel(value))}" aria-checked="${pattern === value}" data-geneo-creation-pattern-option="${value}">${renderGeneoConnectionLineSample(value)}</button>`).join('');
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 7 <= window.innerHeight - 12 ? rect.bottom + 7 : Math.max(12, rect.top - menu.offsetHeight - 7)}px`;
    if (window.innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, geneoText('controls.strokePattern'));
    menu.addEventListener('click', event =>
    {
        const option = event.target.closest('[data-geneo-creation-pattern-option]');
        if (!option) return;
        geneoCreationToolSettings(tool).appearance.strokePattern = option.dataset.geneoCreationPatternOption;
        closeMenu();
        refreshGeneoCreationToolUi(tool);
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopPropagation(); closeMenu(); anchor.focus({ preventScroll: true });
        }
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
        {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus({ preventScroll: true });
        }
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: anchor.closest('[data-geneo-creation-panel]') });
    menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
}

function bindGeneoConnectionControls(root = main)
{
    const toolPanel = root.matches?.('[data-geneo-connection-panel]') ? root : root.querySelector('[data-geneo-connection-panel]');
    const connectButton = main.querySelector('[data-geneo-connection-main]');
    const editor = main.querySelector('.geneo-editor');
    if (toolPanel && connectButton && editor && window.innerWidth > 900)
    {
        const left = connectButton.getBoundingClientRect().left - editor.getBoundingClientRect().left;
        toolPanel.style.left = `${Math.max(12, Math.min(left, editor.clientWidth - toolPanel.offsetWidth - 12))}px`;
    }
    root.querySelectorAll('[data-geneo-connection-fields]').forEach(group =>
    {
        const scope = group.dataset.geneoConnectionFields;
        if (scope !== 'default') return;
        const prefix = `[data-geneo-connection-${scope}-`;
        const commit = (key, value) =>
        {
            const diagram = selectedGeneographDiagram();
            if (!diagram) return;
            if (scope === 'default')
            {
                const current = key === 'line' ? diagram.connectionDefaults.line.color : diagram.connectionDefaults[key];
                const next = key === 'line' ? value.color : value;
                if (current === next) return;
                geneoPushHistory();
                if (key === 'line') diagram.connectionDefaults.line = value;
                else diagram.connectionDefaults[key] = value;
                touchGeneographBoard();
            }
            else
            {
                geneoConnectionToolStyle();
                const defaultValue = key === 'line' ? diagram.connectionDefaults.line.color : diagram.connectionDefaults[key];
                const next = key === 'line' ? value.color : value;
                if (next === defaultValue) delete geneoConnectionToolRuntime.overrides[key];
                else geneoConnectionToolRuntime.overrides[key] = value;
            }
            if (scope === 'default') requestAnimationFrame(() => renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true }));
            else refreshGeneoConnectionToolUi();
        };
        group.querySelector(`${prefix}width]`)?.addEventListener('change', event => commit('width', Math.round(geneoNumber(event.target.value, 2, 1, 12))));
        group.querySelector(`${prefix}radius]`)?.addEventListener('change', event => commit('cornerRadius', Math.round(geneoNumber(event.target.value, 0, 0, 32))));
        group.querySelector(`${prefix}dates]`)?.addEventListener('change', event => commit('showRelationshipDates', event.target.checked));
        group.querySelector(`${prefix}pattern]`)?.addEventListener('click', event => openGeneoConnectionStyleMenu(event.currentTarget, 'pattern', 'default'));
        group.querySelectorAll(`${prefix}arrows]`).forEach(input => input.addEventListener('change', () => { if (input.checked) commit('arrows', input.value); }));
    });
    root.querySelector('[data-geneo-connection-tool-pattern]')?.addEventListener('click', event => openGeneoConnectionStyleMenu(event.currentTarget));
    root.querySelector('[data-geneo-connection-inspector-pattern]')?.addEventListener('click', event => openGeneoConnectionStyleMenu(event.currentTarget, 'pattern', 'connection'));
    root.querySelector('[data-geneo-connection-multi-pattern]')?.addEventListener('click', event => openGeneoConnectionStyleMenu(event.currentTarget, 'pattern', 'multi'));
    root.querySelector('[data-geneo-connection-multi-width]')?.addEventListener('change', event =>
    {
        const input = event.currentTarget;
        if (input.value.trim() === '' || !input.checkValidity()) { input.reportValidity(); return; }
        geneoCommitMultiConnectionAppearance('width', Number(input.value));
    });
    root.querySelector('[data-geneo-connection-multi-radius]')?.addEventListener('change', event =>
    {
        const input = event.currentTarget;
        if (input.value.trim() === '' || !input.checkValidity()) { input.reportValidity(); return; }
        geneoCommitMultiConnectionAppearance('cornerRadius', Number(input.value));
    });
    root.querySelector('[data-geneo-connection-multi-hex]')?.addEventListener('change', event =>
    {
        const input = event.currentTarget;
        if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(input.value.trim()))
        {
            input.setCustomValidity(geneoText('controls.enterAValidHexColor'));
            input.reportValidity();
            return;
        }
        input.setCustomValidity('');
        geneoCommitMultiConnectionPaint('color', normalizeGeneoHexColor(input.value));
    });
    root.querySelector('[data-geneo-connection-multi-opacity]')?.addEventListener('change', event =>
    {
        const input = event.currentTarget;
        if (input.value.trim() === '' || !input.checkValidity()) { input.reportValidity(); return; }
        geneoCommitMultiConnectionPaint('opacity', Number(input.value));
    });
    root.querySelector('[data-geneo-connection-multi-paint-toggle]')?.addEventListener('click', () =>
    {
        const connections = selectedGeneographConnections();
        geneoCommitMultiConnectionPaint('enabled', connections.every(connection =>
            geneoEffectiveConnectionStyle(connection).line.enabled === false));
    });
    root.querySelectorAll('[data-geneo-connection-multi-arrows]').forEach(input => input.addEventListener('change', () =>
    {
        if (input.checked) geneoCommitMultiConnectionAppearance('arrows', input.value);
    }));
    const dateToggle = root.querySelector('[data-geneo-connection-multi-dates]');
    if (dateToggle)
    {
        dateToggle.indeterminate = dateToggle.dataset.mixed === 'true';
        dateToggle.addEventListener('change', () => geneoCommitMultiConnectionAppearance('showRelationshipDates', dateToggle.checked));
    }
    root.querySelector('[data-geneo-make-visual]')?.addEventListener('click', () => openGeneoMakeVisualConfirmation(selectedGeneographConnection()));
    root.querySelector('[data-geneo-connection-purpose]')?.addEventListener('click', event => openGeneoConnectionPurposeMenu(event.currentTarget));
    root.querySelector('[data-geneo-connection-tool-arrows]')?.addEventListener('click', event => openGeneoConnectionStyleMenu(event.currentTarget, 'arrows'));
    root.querySelector('[data-geneo-connection-tool-swatch]')?.addEventListener('click', event => openGeneoPaintPopover({ scope: 'connection-tool', property: 'line' }, event.currentTarget));
    root.querySelector('[data-geneo-connection-tool-width]')?.addEventListener('change', event =>
    {
        const width = Math.round(geneoNumber(event.target.value, 2, 1, 12));
        const defaults = selectedGeneographDiagram().connectionDefaults;
        if (width === defaults.width) delete geneoConnectionToolRuntime.overrides.width;
        else geneoConnectionToolRuntime.overrides.width = width;
        refreshGeneoConnectionToolUi();
    });
    root.querySelector('[data-geneo-connection-panel-close]')?.addEventListener('click', () =>
    {
        geneoConnectionToolRuntime.panelOpen = false;
        refreshGeneographToolChrome();
        main.querySelector('[data-geneo-connection-main]')?.focus({ preventScroll: true });
    });
    root.querySelector('[data-geneo-connection-tool-reset]')?.addEventListener('click', () =>
    {
        if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
        geneoConnectionToolRuntime.overrides = {};
        refreshGeneoConnectionToolUi();
    });
    root.querySelectorAll('[data-geneo-connection-arrows]').forEach(input => input.addEventListener('change', () =>
    {
        const connection = selectedGeneographConnection();
        if (!connection || connection.kind !== 'visual' || !input.checked) return;
        if (geneoEffectiveConnectionStyle(connection).arrows === input.value) return;
        geneoPushHistory();
        if (input.value === selectedGeneographDiagram().connectionDefaults.arrows) delete connection.style.arrows;
        else connection.style.arrows = input.value;
        touchGeneographBoard();
        refreshGeneographConnectionsRetained([connection]);
    }));
    root.querySelector('[data-geneo-connection-radius]')?.addEventListener('change', event =>
    {
        const connection = selectedGeneographConnection();
        if (!connection) return;
        const radius = Math.round(geneoNumber(event.target.value,
            geneoEffectiveConnectionStyle(connection).cornerRadius, 0, 32));
        if (radius === geneoEffectiveConnectionStyle(connection).cornerRadius) return;
        geneoPushHistory();
        if (radius === selectedGeneographDiagram().connectionDefaults.cornerRadius)
            delete connection.style.cornerRadius;
        else connection.style.cornerRadius = radius;
        touchGeneographBoard();
        refreshGeneographConnectionsRetained([connection]);
    });
    root.querySelector('[data-geneo-connection-reset-default]')?.addEventListener('click', () =>
    {
        const connection = selectedGeneographConnection();
        if (!connection || (!Object.keys(connection.style || {}).length && connection.showRelationshipDates === undefined)) return;
        geneoPushHistory();
        connection.style = {};
        delete connection.showRelationshipDates;
        touchGeneographBoard();
        refreshGeneographConnectionsRetained([connection]);
    });
    root.querySelector('[data-geneo-connection-multi-reset-default]')?.addEventListener('click', () =>
    {
        const connections = selectedGeneographConnections();
        if (!connections.length
            || !connections.some(connection => Object.keys(connection.style || {}).length || connection.showRelationshipDates !== undefined)) return;
        geneoPushHistory();
        connections.forEach(connection => { connection.style = {}; delete connection.showRelationshipDates; });
        touchGeneographBoard();
        refreshGeneographConnectionsRetained(connections);
    });
}

function bindGeneoCreationToolControls()
{
    const editor = main.querySelector('.geneo-editor');
    main.querySelectorAll('[data-geneo-creation-panel]').forEach(panel =>
    {
        const tool = panel.dataset.geneoCreationPanel;
        const anchor = main.querySelector(tool === 'drawing' ? '[data-geneo-tool="pencil"]' : '[data-geneo-shape-main]');
        if (editor && anchor && window.innerWidth > 900)
        {
            const left = anchor.getBoundingClientRect().left - editor.getBoundingClientRect().left;
            panel.style.left = `${Math.max(12, Math.min(left, editor.clientWidth - panel.offsetWidth - 12))}px`;
        }
        panel.querySelectorAll('[data-geneo-creation-swatch]').forEach(swatch => swatch.addEventListener('click', () =>
            openGeneoPaintPopover({ scope: 'creation-tool', id: tool, property: swatch.dataset.geneoCreationSwatch }, swatch)));
        panel.querySelector('[data-geneo-creation-width]')?.addEventListener('change', event =>
        {
            const appearance = geneoCreationToolSettings(tool).appearance;
            appearance.strokeWidth = Math.round(geneoNumber(event.target.value, appearance.strokeWidth, 1, 12));
            refreshGeneoCreationToolUi(tool);
        });
        panel.querySelector('[data-geneo-creation-pattern]')?.addEventListener('click', event =>
            openGeneoCreationPatternMenu(event.currentTarget, tool));
        panel.querySelector('[data-geneo-creation-shape-kind]')?.addEventListener('click', event =>
            openGeneoShapeMenu(event.currentTarget));
        panel.querySelector('[data-geneo-creation-reset]')?.addEventListener('click', () =>
        {
            if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
            const settings = geneoCreationToolSettings(tool);
            settings.appearance = structuredClone(geneoNodeDefaults(tool).appearance);
            if (tool === 'shape') settings.shapeKind = 'rectangle';
            refreshGeneographToolChrome();
        });
        panel.querySelector('[data-geneo-creation-close]')?.addEventListener('click', () =>
        {
            geneoCreationToolSettings(tool).panelOpen = false;
            refreshGeneographToolChrome();
        });
    });
    refreshGeneoCreationToolUi('drawing');
}

function bindGeneographConnectionSelectionControls(root)
{
    root.querySelectorAll('[data-geneo-waypoint]').forEach(point =>
    {
        point.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (event.ctrlKey || event.metaKey)
            {
                handleGeneographConnectionClick(event, point);
                return;
            }
            selectGeneographConnection(point.dataset.geneoConnection, Number(point.dataset.geneoWaypoint));
            refreshGeneographSelection('connectionSelection');
        }); point.addEventListener('pointerdown', event =>
        {
            if (event.button !== 0) return;
            event.preventDefault(); event.stopPropagation(); clearGeneographConnectionClick();
            if (event.ctrlKey || event.metaKey) return;
            selectGeneographConnection(point.dataset.geneoConnection, Number(point.dataset.geneoWaypoint));
            geneoPointerState = { kind: 'waypoint', pointerId: event.pointerId, connectionId: point.dataset.geneoConnection,
                index: Number(point.dataset.geneoWaypoint), beforeSnapshot: geneoSnapshot(), deferredHistory: true, moved: false };
        });
    });
    root.querySelectorAll('[data-geneo-segment]').forEach(segment => segment.addEventListener('pointerdown', event =>
    {
        if (event.button !== 0) return;
        event.preventDefault(); event.stopPropagation();
        if (event.ctrlKey || event.metaKey) return;
        const connection = getGeneographConnection(segment.dataset.geneoConnection); if (!connection) return; const index = Number(segment.dataset.geneoSegment); const points = geneoConnectionPoints(connection);
        if (geneoEffectiveCanvasTool() === 'pan' && !geneoSelectedConnectionIdSet().has(connection.id))
        {
            startGeneographPanGesture(event);
            return;
        }
        if (geneoSelectedConnectionIdSet().has(connection.id)
            && selectedGeneographNodes().length + selectedGeneographConnections().length > 1
            && startGeneographSelectedConnectionDrag(event, connection)) return;
        if (index < 1 || index >= points.length - 2) return;
        const previousRoute = connection.route.mode !== 'manual' ? connection.route : null;
        const route = previousRoute ? { mode: 'manual', waypoints: points.slice(1, -1).map(snapGeneographPoint) } : connection.route;
        const firstWaypoint = index - 1, secondWaypoint = index;
        const first = route.waypoints[firstWaypoint], second = route.waypoints[secondWaypoint];
        if (!first || !second) return;
        const beforeSnapshot = geneoSnapshot();
        connection.route = route;
        geneoPointerState = { kind: 'segment', pointerId: event.pointerId, connectionId: connection.id, previousRoute,
            beforeSnapshot, deferredHistory: true, start: geneoPointerToCanvas(event), firstWaypoint, secondWaypoint,
            first: { ...first }, second: { ...second }, vertical: Math.abs(first.x - second.x) < Math.abs(first.y - second.y), moved: false };
    }));
    root.querySelectorAll('.geneo-segment-hit').forEach(path => path.addEventListener('click', handleGeneographConnectionClick));
    root.querySelectorAll('.geneo-segment-hit, [data-geneo-waypoint]')
        .forEach(element => bindGeneoConnectionContextMenu(element));
}

function bindGeneographConnectorGroups(root)
{
    root.querySelectorAll('[data-geneo-family-junction]').forEach(junction => junction.addEventListener('click', event =>
    {
        event.stopPropagation();
        if (geneoCtrlSelectPressed) return;
        const reference = { familyId: junction.dataset.geneoFamilyJunction, port: 'bottom' };
        activateGeneographConnectionPoint(reference);
    }));
    root.querySelectorAll('.geneo-connection-hit').forEach(path => path.addEventListener('pointerdown', startGeneographConnectionDrag));
    root.querySelectorAll('.geneo-connection-hit').forEach(path => path.addEventListener('click', handleGeneographConnectionClick));
    root.querySelectorAll('.geneo-connection-hit, .geneo-family-bus-hit')
        .forEach(element => bindGeneoConnectionContextMenu(element));
    root.querySelectorAll('.geneo-connection-hit').forEach(path => path.addEventListener('keydown', event =>
    {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        const id = path.dataset.geneoConnection;
        selectGeneographConnection(id);
        refreshGeneographSelection('connectionSelection');
        root.querySelector(`[data-geneo-connection="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelectorAll('[data-geneo-family-bus]').forEach(path =>
    {
        path.addEventListener('pointerdown', path.hasAttribute('data-geneo-family-bus-rail')
            ? startGeneographFamilyBusRailDrag
            : event => event.stopPropagation());
        path.addEventListener('click', handleGeneographFamilyBusSelection);
        path.addEventListener('keydown', handleGeneographFamilyBusSelection);
    });
    bindGeneographConnectionSelectionControls(root);
}

function bindGeneographConnectionInspectorContext(root)
{
    const selector = '[data-geneo-inspector-connection]';
    const inspector = root.matches?.(selector) ? root : root.querySelector(selector);
    if (inspector) bindGeneoConnectionContextMenu(inspector, 'inspector');
}

const geneoCardCanvasActions = new WeakMap();

function bindGeneographCanvasObjects(root)
{
    root.querySelectorAll('[data-geneo-edit-person-node]').forEach(button =>
    {
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            const node = getGeneographNode(button.dataset.geneoEditPersonNode);
            if (node?.type === 'person' && getGeneographPerson(node.personId))
            {
                openGeneographPersonModal(node.personId);
            }
        });
    });
    root.querySelectorAll('[data-geneo-avatar-person]').forEach(button =>
    {
        button.addEventListener('pointerdown', event => event.stopPropagation());
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            openGeneographAvatarPicker(button.dataset.geneoAvatarPerson, {
                nodeId: button.dataset.geneoAvatarNode,
                location: button.dataset.geneoAvatarLocation
            });
        });
    });
    root
        .querySelectorAll(
            '[data-geneo-add-relative]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.preventDefault();
                    event.stopPropagation();

                    openGeneographRelativePopover(
                        button,
                        button.dataset
                            .geneoAddRelative
                    );
                }
            );
        });
    root.querySelectorAll('[data-geneo-port-node]').forEach(button => button.addEventListener('click', event =>
    {
        event.stopPropagation();
        if (geneoCtrlSelectPressed) return;
        const reference = { nodeId: button.dataset.geneoPortNode, port: button.dataset.geneoPort };
        activateGeneographConnectionPoint(reference);
    }));
    const cards = root.matches?.('article[data-geneo-node]') ? [root] : root.querySelectorAll('[data-geneo-node]');
    cards.forEach(element =>
        {
            const actions = new Map();
            geneoCardCanvasActions.set(element, actions);
            const listen = (type, handler) =>
            {
                actions.set(type, handler);
                element.addEventListener(type, handler);
            };
            const interactiveSelector =
                [
                    'button',
                    'input',
                    'textarea',
                    'select',
                    'a',
                    '[contenteditable="true"]',
                    '.rich-text-toolbar',
                    '.ql-tooltip'
                ].join(',');

            listen('contextmenu', event =>
            {
                if (event.target.closest('input,textarea,select,[contenteditable="true"],.ql-editor')) return;
                event.preventDefault();
                event.stopPropagation();
                openGeneographObjectContextMenu(element.dataset.geneoNode, event.clientX, event.clientY);
            });

            element.addEventListener('keydown', event =>
            {
                if (event.key === 'Enter' && event.target === element
                    && getGeneographNode(element.dataset.geneoNode)?.type === 'image')
                {
                    event.preventDefault();
                    geneoBeginImageCrop(getGeneographNode(element.dataset.geneoNode));
                    return;
                }
                if (event.key === 'Enter' && event.target === element
                    && geneoLinkedNote(getGeneographNode(element.dataset.geneoNode)))
                {
                    event.preventDefault();
                    openGeneographStickyNote(element.dataset.geneoNode);
                    return;
                }
                if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')
                {
                    event.preventDefault();
                    event.stopPropagation();
                    const rect = element.getBoundingClientRect();
                    openGeneographObjectContextMenu(element.dataset.geneoNode, rect.left + 12, rect.top + 12);
                }
            });

            listen(
                'pointerdown',
                event =>
                {
                    if (geneoImageCropRuntime?.nodeId === element.dataset.geneoNode)
                    {
                        const handle = event.target.closest('[data-geneo-image-crop-handle]');
                        const photoBounds = event.target.closest('.geneo-image-crop-bounds');
                        if (event.button === 0 && handle)
                        {
                            const node = getGeneographNode(element.dataset.geneoNode);
                            const source = resolveGeneographImageSource(node);
                            const metrics = geneoImageCropMetrics(node, source, geneoImageCropRuntime.draft);
                            geneoImageCropRuntime.drag = {
                                kind: 'scale', pointerId: event.pointerId,
                                handle: handle.dataset.geneoImageCropHandle,
                                clientX: event.clientX, clientY: event.clientY,
                                x: metrics.x, y: metrics.y, zoom: metrics.zoom,
                                baseWidth: metrics.width, baseHeight: metrics.height,
                                boardZoom: Math.max(.03, state.geneoZoom / 100)
                            };
                            handle.setPointerCapture(event.pointerId);
                            event.preventDefault();
                        }
                        else if (event.button === 0 && (photoBounds || event.target.closest('.geneo-image-node-media')))
                        {
                            geneoImageCropRuntime.drag = {
                                kind: 'move',
                                pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY,
                                x: geneoImageCropRuntime.draft.x, y: geneoImageCropRuntime.draft.y,
                                width: element.getBoundingClientRect().width,
                                height: element.getBoundingClientRect().height
                            };
                            (photoBounds || event.target).setPointerCapture(event.pointerId);
                            event.preventDefault();
                        }
                        event.stopPropagation();
                        return;
                    }
                    if (
                        !startGeneographResize(
                            event
                        )
                    )
                    {
                        startGeneographObjectDrag(event, element);
                    }
                }
            );

            listen(
                'click',
                event =>
                {
                    if (
                        geneoCanvasRuntime
                            .suppressNodeClick
                || event.target.closest(
                    interactiveSelector
                )
                    )
                    {
                        return;
                    }

                    const clickedNode = getGeneographNode(element.dataset.geneoNode);
                    const modified = event.shiftKey || event.ctrlKey || event.metaKey;
                    if (modified) geneoImageLastClick = null;
                    if (clickedNode?.type === 'image' && !modified)
                    {
                        if (geneoImageCropRuntime?.nodeId === clickedNode.id) return;
                        const now = performance.now();
                        if (geneoImageLastClick?.id === clickedNode.id && now - geneoImageLastClick.time < 450)
                        {
                            geneoImageLastClick = null;
                            event.preventDefault();
                            geneoBeginImageCrop(clickedNode);
                            return;
                        }
                        geneoImageLastClick = { id: clickedNode.id, time: now };
                    }
                    if (clickedNode?.type === 'panel' && geneoEffectiveCanvasTool() === 'select'
                        && !geneoPanelDirectTarget(event, element)) return;

                    selectGeneographNode(
                        element.dataset
                            .geneoNode,
                        { toggle: modified }
                    );

                    refreshGeneographSelection('canvasSelection');
                }
            );

            listen(
                'dblclick',
                event =>
                {
                    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                    if (
                        event.target.closest(
                            interactiveSelector
                        )
                    )
                    {
                        return;
                    }

                    const node =
                        getGeneographNode(
                            element.dataset
                                .geneoNode
                        );

                    if (node?.type === 'image')
                    {
                        event.preventDefault();
                        geneoBeginImageCrop(node);
                        return;
                    }

                    if (
                        node
                && [
                    'sticky',
                    'text',
                    'panel'
                ].includes(
                    node.type
                )
                    )
                    {
                        event.preventDefault();

                        beginGeneographInlineEdit(
                            node.id,
                            { selectAll: node.type === 'panel' }
                        );
                    }
                }
            );
        });
    root.querySelectorAll('[data-geneo-image-crop-handle]').forEach(handle =>
    {
        handle.addEventListener('keydown', event =>
        {
            if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const direction = ['ArrowUp', 'ArrowRight'].includes(event.key) ? 1 : -1;
            geneoScaleImageCropFromHandle(handle.dataset.geneoImageCropHandle,
                geneoImageCropRuntime.draft.zoom + direction * (event.shiftKey ? .2 : .05));
        });
    });
    root.querySelector('[data-geneo-image-crop-reset]')?.addEventListener('click', () =>
    {
        geneoImageCropRuntime.draft = { ...geneoImageCropRuntime.initial };
        geneoRefreshImageCropDom();
    });
    root.querySelector('[data-geneo-image-crop-fit]')?.addEventListener('click', () =>
    {
        geneoImageCropRuntime.draft = { zoom: 1, x: 0, y: 0 };
        geneoRefreshImageCropDom();
    });
    root.querySelector('[data-geneo-image-crop-cancel]')?.addEventListener('click', () => geneoFinishImageCrop(false));
    root.querySelector('[data-geneo-image-crop-apply]')?.addEventListener('click', () => geneoFinishImageCrop(true));
}

function geneoPrepareCanvasSelectionPointer(event)
{
    if (geneoPointerState || event.button !== 0 || event.isPrimary === false
        || state.geneoTool !== 'pan' || state.activeModule !== 'Geneograph'
        || state.geneoView !== 'board' || modalBackdrop.classList.contains('open')
        || event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;

    if (!event.ctrlKey && !event.metaKey)
    {
        setGeneoCtrlSelectPressed(false);
        return;
    }
    // Resolve a held modifier even when keydown did not reach this board.
    if (geneoEffectiveCanvasTool() !== 'select')
    {
        setGeneoCtrlSelectPressed(false);
        setGeneoCtrlSelectPressed(true);
    }
}

function geneoStartCanvasMarquee(event, panelId = null)
{
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    const previousNodes = [...geneoSelectedNodeIdSet()];
    const previousConnections = [...geneoSelectedConnectionIdSet()];
    const point = geneoPointerToCanvas(event);
    geneoPointerState = {
        kind: 'marquee',
        pointerId: event.pointerId,
        selectionBefore: { diagram: selectedGeneographDiagram(), nodes: previousNodes,
            connections: previousConnections, nodeId: state.selectedGeneoNodeId,
            connectionId: state.selectedGeneoConnectionId, waypoint: state.selectedGeneoWaypointIndex },
        start: point,
        current: point,
        baseIds: additive ? previousNodes : [],
        baseConnectionIds: additive ? previousConnections : [],
        additive,
        panelId,
        moved: false
    };
    if (!additive) setGeneographSelection();
}
