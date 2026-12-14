// Geneograph editor binding: toolbar, canvas, shadow, pointer and canvas settings.

// Starts a canvas pointer gesture for the active tool and target.
// Places a Text or Sticky node at the pointer unless a control or object is under it.
function placeGeneographRichTextFromPointer(event, canvasTool)
{
    const placementType =
        canvasTool;

    /*
   * Text and Sticky can be placed on
   * empty canvas or inside a Panel.
   * Existing objects and interaction
   * controls are not placement surfaces.
   */
    const blockedControl =
        event.target.closest(
            [
                'button',
                'input',
                'textarea',
                'select',
                'a',
                '[contenteditable="true"]',
                '.rich-text-toolbar',
                '.ql-tooltip',
                '[data-geneo-connection]',
                '.geneo-connection-hit',
                '.geneo-segment-hit',
                '[data-geneo-waypoint]',
                '[data-geneo-family-junction]'
            ].join(',')
        );

    if (blockedControl) return;

    const placement = geneoPlacementTarget(event);
    if (placement.edge || (placement.node && placement.node.type !== 'panel')) return;

    event.preventDefault();
    event.stopPropagation();

    createGeneographRichTextNodeAtPoint(
        placementType,
        geneoPointerToCanvas(
            event
        )
    );
}

// Starts a pencil stroke at the pointer unless a control is under it.
function startGeneographPencilStroke(event, wrap)
{
    if (event.target.closest([
        'button',
        'input',
        'textarea',
        'select',
        'a',
        '[contenteditable="true"]',
        '.rich-text-toolbar',
        '.ql-tooltip'
    ].join(','))) return;
    event.preventDefault();
    event.stopPropagation();
    const point = geneoPointerToCanvas(event);
    geneoPointerState = {
        kind: 'pencil',
        pointerId: event.pointerId,
        wrap,
        points: [point],
        beforeSnapshot: geneoSnapshot(),
        moved: false
    };
    wrap.setPointerCapture?.(event.pointerId);
    updateGeneographPencilPreview(geneoPointerState.points);
}

function handleGeneographCanvasPointerDown(event, wrap)
{
    if (geneoPointerState || event.button !== 0 || event.isPrimary === false)
    {
        return;
    }
    const canvasTool = geneoEffectiveCanvasTool();
    if (
        canvasTool === 'sticky'
      || canvasTool === 'text'
    )
    {
        placeGeneographRichTextFromPointer(event, canvasTool);
        return;
    }

    if (canvasTool === 'pencil')
    {
        startGeneographPencilStroke(event, wrap);
        return;
    }

    const placementNodeElement = event.target.closest('[data-geneo-node]');
    const connecting = canvasTool === 'connect';
    const placement = ['panel', 'shape'].includes(canvasTool) ? geneoPlacementTarget(event) : null;
    if (placement?.edge || (placement?.node && (canvasTool !== 'shape' || placement.node.type !== 'panel')))
        return;
    const panelInterior = canvasTool === 'select'
        && getGeneographNode(placementNodeElement?.dataset.geneoNode)?.type === 'panel'
        && !geneoPanelDirectTarget(event, placementNodeElement);
    const drawingShapeOnPanel = canvasTool === 'shape'
      && getGeneographNode(placementNodeElement?.dataset.geneoNode)?.type === 'panel';
    if (
        event.target.closest(
            [
                'button',
                'input',
                'textarea',
                'select',
                'a',
                '[contenteditable="true"]',
                '.rich-text-toolbar',
                '.ql-tooltip',
                '[data-geneo-waypoint]',
                '[data-geneo-family-junction]'
            ].join(',')
        )
      || (!connecting && event.target.closest('[data-geneo-connection]'))
      || (placementNodeElement && !panelInterior && !drawingShapeOnPanel && !connecting)
    )
    {
        return;
    }

    if (canvasTool === 'pan' || connecting)
    {
        geneoPointerState = {
            kind: 'pan',
            fromConnect: connecting,
            wrap,
            clientX: event.clientX,
            clientY: event.clientY,
            left: wrap.scrollLeft,
            top: wrap.scrollTop,
            moved: false
        };
    }
    else if (canvasTool === 'select')
    {
        geneoStartCanvasMarquee(event, panelInterior ? placementNodeElement.dataset.geneoNode : null);
    }
    else if (
        canvasTool === 'panel'
      || canvasTool === 'shape'
    )
    {
        const point = snapGeneographPoint(
            geneoPointerToCanvas(event)
        );

        geneoPointerState = {
            kind: canvasTool === 'shape' ? 'draw-shape' : 'draw-panel',
            pointerId: event.pointerId,
            start: point,
            current: point,
            moved: false
        };

        updateGeneographPanelDraftDom(
            point,
            point
        );
    }
    else
    {
        return;
    }
    event.preventDefault();
}

function bindGeneographToolbarActions(root)
{
    bindGeneographInspectorSectionToggles();

    if (root === main)
    {
        bindGeneographToolbarDensity();
        bindGeneographToolbarKeyboard();
    }

    const wrap = root.querySelector(
        '[data-geneo-canvas-wrap]'
    );
    if (root === main && !main.dataset.geneoConnectionClickBoundaryBound)
    {
        main.dataset.geneoConnectionClickBoundaryBound = 'true';
        main.addEventListener('pointerdown', event =>
        {
            if (event.target.closest('.geneo-connection-hit, .geneo-segment-hit')) return;
            if (event.target.closest('[data-geneo-stage]') && geneoSceneCurrent()?.pointerEdge) return;
            clearGeneographConnectionClick();
        }, true);
    }
    root.querySelector('[data-geneo-undo]')?.addEventListener('click', undoGeneographChange);
    root.querySelector('[data-geneo-redo]')?.addEventListener('click', redoGeneographChange);
    root
        .querySelectorAll('[data-geneo-add]')
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                addGeneographObject(
                    button.dataset.geneoAdd
                );
            });
        });
    root
        .querySelectorAll(
            '[data-geneo-edit-rich-text]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    beginGeneographInlineEdit(
                        button.dataset
                            .geneoEditRichText,
                        {
                            surface:
                    'inspector'
                        }
                    );
                }
            );
            button.addEventListener('keydown', event =>
            {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                button.click();
            });
        });

    root
        .querySelector(
            '[data-geneo-rich-text-done]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                commitGeneoInlineEdit(
                    false
                );
            }
        );

    root
        .querySelector(
            '[data-geneo-rich-text-cancel]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                commitGeneoInlineEdit(
                    true
                );
            }
        );
    root
        .querySelectorAll('[data-geneo-placement-tool]')
        .forEach(button =>
        {
            button.addEventListener('click', () =>
            {
                activateGeneographPlacementTool(
                    button.dataset.geneoPlacementTool
                );
            });
        });
    root.querySelector('[data-geneo-person-main]')?.addEventListener('click', () =>
        addGeneographObject('person'));
    const personMenuButton = root.querySelector('[data-geneo-person-menu]');
    personMenuButton?.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        openGeneoPersonGenderMenu(personMenuButton);
    });
    root
        .querySelectorAll(
            '[data-geneo-tool]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    setGeneoCtrlSelectPressed(false);
                    cancelGeneographMarquee();
                    cancelGeneographPencilStroke();
                    cancelGeneographConnectionDraft();

                    state.geneoPlacementReturnTool =
                        null;

                    state.geneoTool =
                        button.dataset.geneoTool;

                    if (state.geneoTool === 'pencil') geneoCreationToolSettings('drawing').panelOpen = true;

                    hideGeneographPanelDraftDom();

                    refreshGeneographToolChrome();
                }
            );
        });
    return { wrap };
}

function bindGeneographToolMenusAndCanvasHover(root, wrap)
{
    root
        .querySelector(
            '[data-geneo-connection-main]'
        )
        ?.addEventListener('click', event =>
        {
            activateGeneographConnectionTool();
        });
    const connectionMenuButton = root.querySelector('[data-geneo-connection-menu]');
    connectionMenuButton?.addEventListener('click', event =>
    {
        event.preventDefault();
        event.stopPropagation();
        openGeneoConnectionPurposeMenu(connectionMenuButton, true);
    });
    /*
      * Notes & text main action.
      * Repeats the last content type selected
      * from the Notes & text menu.
      */
    root
        .querySelector(
            '[data-geneo-content-main]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const kind =
                    normalizeGeneographContentKind(
                        state.geneoContentKind
                    );

                activateGeneographPlacementTool(
                    kind
                );
            }
        );

    root.querySelector('[data-geneo-existing-note]')?.addEventListener('click', () => openGeneographNotePicker());

    root.querySelectorAll('[data-geneo-mobile-content]').forEach(button =>
        button.addEventListener('click', () =>
        {
            const kind = normalizeGeneographContentKind(button.dataset.geneoMobileContent);
            state.geneoContentKind = kind;
            activateGeneographPlacementTool(kind);
        }));

    /*
      * Notes & text dropdown.
      */
    const contentMenuButton =
        root.querySelector(
            '[data-geneo-content-menu]'
        );

    contentMenuButton
        ?.addEventListener(
            'click',
            event =>
            {
                event.preventDefault();
                event.stopPropagation();

                openGeneoContentMenu(
                    contentMenuButton
                );
            }
        );

    /*
      * Shapes main action.
      * Activates the currently selected shape.
      */
    root
        .querySelector(
            '[data-geneo-shape-main]'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                if (window.innerWidth <= BREAKPOINTS.tablet) openGeneoShapeMenu(event.currentTarget);
                else activateGeneographPlacementTool('shape');
            }
        );

    /*
      * Shapes dropdown.
      */
    const shapeMenuButton =
        root.querySelector(
            '[data-geneo-shape-menu]'
        );

    shapeMenuButton
        ?.addEventListener(
            'click',
            event =>
            {
                event.preventDefault();
                event.stopPropagation();

                openGeneoShapeMenu(
                    shapeMenuButton
                );
            }
        );

    /*
      * Responsive toolbar overflow menu.
      */
    const toolbarOverflowButton =
        root.querySelector(
            '[data-geneo-toolbar-overflow]'
        );

    toolbarOverflowButton
        ?.addEventListener(
            'click',
            event =>
            {
                event.preventDefault();
                event.stopPropagation();

                openGeneoToolbarOverflowMenu(
                    toolbarOverflowButton
                );
            }
        );
    const connectionTargetSelector = '[data-geneo-port-node], [data-geneo-family-junction]';
    wrap?.addEventListener('pointerover', event =>
    {
        if (geneoCtrlSelectPressed) return;
        const target = event.target.closest?.(connectionTargetSelector);
        if (target) setGeneographConnectionHoverTarget(target);
    });
    return { connectionTargetSelector };
}

function bindGeneographCanvasAndViewControls(root, wrap, connectionTargetSelector)
{
    wrap?.addEventListener('pointerout', event =>
    {
        const target = event.target.closest?.(connectionTargetSelector);
        if (target && !target.contains(event.relatedTarget) && document.activeElement !== target)
            setGeneographConnectionHoverTarget(null);
    });
    wrap?.addEventListener('focusin', event =>
    {
        if (geneoCtrlSelectPressed) return;
        const target = event.target.closest?.(connectionTargetSelector);
        if (target) setGeneographConnectionHoverTarget(target);
    });
    wrap?.addEventListener('focusout', event =>
    {
        const target = event.target.closest?.(connectionTargetSelector);
        if (target && !target.matches(':hover')) setGeneographConnectionHoverTarget(null);
    });
    wrap?.addEventListener('scroll', updateGeneographConnectionTip, { passive: true });
    wrap?.addEventListener('contextmenu', event =>
    {
        if (geneographCanvasTargetIsInteractive(event.target)) return;
        if (state.geneoTool !== 'connect' && state.geneoTool !== 'pencil') return;
        event.preventDefault();
        event.stopPropagation();
        if (state.geneoTool === 'connect')
        {
            exitGeneographConnectionTool();
            return;
        }
        if (geneoPointerState?.kind === 'pencil')
        {
            geneoDrawPanPending = true;
            return;
        }
        updateGeneographPencilPreview();
        geneoCreationToolSettings('drawing').panelOpen = false;
        state.geneoTool = 'pan';
        setGeneoCtrlSelectPressed(false);
        refreshGeneographToolChrome();
    });
    bindGeneographCanvasObjects(root);
    bindGeneographConnectorGroups(root);
    bindGeneographConnectionInspectorContext(root);
    // Editor binding precedes scene capture registration.
    wrap?.addEventListener('pointerdown', event =>
    {
        geneoPrepareCanvasSelectionPointer(event);
        // A canvas click takes the keyboard back from the toolbar, side panels and other cards,
        // and saves an object name being edited in the inspector.
        const focused = document.activeElement;
        if (focused && !focused.contains(event.target) && (focused.matches('[data-geneo-header-name-input]')
            || !focused.closest('input,textarea,select,[contenteditable="true"]')))
            focused.blur();
        if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
        const pendingExpansion = Boolean(
            geneoCanvasRuntime.edgeExpansionFrame
          || geneoCanvasRuntime.pendingEdgeExpansion
        );
        cancelGeneographEdgeExpansion({ pending: pendingExpansion });
        cancelGeneographViewportRestore({ releaseSuppression: true });
    }, { capture: true });
    wrap?.addEventListener('click', event =>
    {
        bindGeneographIntentionalCanvasClick(
            wrap
        );
    });
    wrap?.addEventListener('pointerdown', event => handleGeneographCanvasPointerDown(event, wrap));
    wrap?.addEventListener('wheel', queueGeneographWheelZoom, { passive: false });
    wrap?.addEventListener('scroll', () =>
    {
        expandGeneographCanvasNearEdge();
        if (typeof scheduleGeneographBoundsShrink === 'function') scheduleGeneographBoundsShrink();
    }, { passive: true });
    ensureGeneographPointerBinding();
    root.querySelector('[data-geneo-inline-input]')?.addEventListener('blur', () => commitGeneoInlineEdit(false));
    root.querySelector('[data-geneo-inline-input]')?.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault(); commitGeneoInlineEdit(true);
        }
        else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey || event.target.tagName === 'INPUT'))
        {
            event.preventDefault(); commitGeneoInlineEdit(false);
        }
    });
    root.querySelectorAll('[data-geneo-zoom]').forEach(button => button.addEventListener('click', () =>
    {
        if (button.dataset.geneoZoom === 'fit')
        {
            fitGeneographViewport();
            return;
        }
        if (button.dataset.geneoZoom === 'center')
        {
            centerGeneographViewportOn(geneoContentCenter());
            return;
        }
        const nextZoom = button.dataset.geneoZoom === 'in' ? geneoNextZoom(1) : geneoNextZoom(-1);
        setGeneographZoom(nextZoom, { center: geneoCurrentViewportCenter() });
    }));
    root.querySelector('[data-geneo-focus]')?.addEventListener('click', () =>
    {
        const center = geneoSelectionFocusCenter();
        if (center) centerGeneographViewportOn(center);
    });
    root.querySelector('[data-geneo-fullscreen]')?.addEventListener('click', () =>
    {
        toggleGeneographFullscreen();
    });
    root.querySelector('[data-geneo-panels]')?.addEventListener('click', () => toggleGeneographPanels());
    root.querySelector('[data-geneo-inspector-toggle]')?.addEventListener('click', () => toggleGeneographInspector());
    root
        .querySelector(
            '[data-geneo-export]'
        )
        ?.addEventListener(
            'click',
            openGeneographExportDialog
        );
}

function bindGeneographNodeFieldsAndStroke(root)
{
    root
        .querySelectorAll('[data-geneo-node-field]')
        .forEach(input =>
        {
            /*
          * Capture the node identity while binding.
          * Do not resolve through the current selection
          * after the user starts interacting elsewhere.
          */
            const nodeId =
                state.selectedGeneoNodeId;

            input.addEventListener('change', () =>
            {
                const node =
                    getGeneographNode(nodeId);

                if (!node) return;

                const field =
                    input.dataset.geneoNodeField;

                if (!field) return;

                const nextValue =
                    geneoResolveNodeFieldEdit(node, field, input.value);

                if (node[field] === nextValue)
                {
                    return;
                }

                geneoPushHistory();

                geneoSetNodeField(node, field, nextValue);

                touchGeneographBoard();

                refreshGeneographNodesRetained([node], { refreshSidebar: field === 'label' || field === 'title' });
            });
        });
    bindGeneoPaintControls(root);
    bindGeneoConnectionControls(root);
    if (root === main) bindGeneoCreationToolControls();
    root.querySelectorAll('[data-geneo-stroke-pattern]').forEach(input =>
    {
        input.addEventListener('change', event =>
        {
            const scope = event.target.dataset.geneoStrokePattern;
            const entity = scope === 'connection' ? selectedGeneographConnection() : selectedGeneographNode();
            if (!entity) return;
            const target = scope === 'connection' ? entity.style : entity.appearance;
            const nextPattern = scope === 'connection' && GENEO_CONNECTION_PATTERNS.includes(event.target.value) ? event.target.value : event.target.value === 'dashed' ? 'dashed' : 'solid';
            const currentPattern = scope === 'connection' ? geneoEffectiveConnectionStyle(entity).pattern
                : entity.type === 'person' ? geneoResolveVisibleNodeAppearance(entity).strokePattern : target.strokePattern;
            if (currentPattern === nextPattern) return;
            geneoPushHistory();
            if (scope === 'connection')
            {
                if (nextPattern === selectedGeneographDiagram().connectionDefaults.pattern) delete target.pattern;
                else target.pattern = nextPattern;
            }
            else target.strokePattern = nextPattern;
            if (scope === 'node' && entity.type === 'person')
            {
                entity.appearance.styleOverrides ||= { strokeWidth: false, strokePattern: false };
                entity.appearance.styleOverrides.strokePattern = true;
            }
            touchGeneographBoard();
            if (scope === 'connection') refreshGeneographConnectionsRetained([entity]);
            else refreshGeneographNodesRetained([entity]);
        });
    });
    root.querySelectorAll('[data-geneo-stroke-width]').forEach(input =>
    {
        const scope = input.dataset.geneoStrokeWidth;
        const entityId = scope === 'connection'
            ? state.selectedGeneoConnectionId
            : state.selectedGeneoNodeId;
        const commitStrokeWidth = () =>
        {
            const entity = scope === 'connection'
                ? getGeneographConnection(entityId)
                : getGeneographNode(entityId);
            if (!entity) return;
            const target = scope === 'connection' ? entity.style : entity.appearance;
            const key = scope === 'connection' ? 'width' : 'strokeWidth';
            const currentWidth = scope === 'connection' ? geneoEffectiveConnectionStyle(entity).width
                : entity.type === 'person' ? geneoResolveVisibleNodeAppearance(entity).strokeWidth : target[key];
            const nextWidth = Math.round(geneoNumber(
                input.value,
                currentWidth,
                GENEO_STROKE_WIDTH_MIN,
                GENEO_STROKE_WIDTH_MAX
            ));
            input.value = nextWidth;
            if (currentWidth === nextWidth) return;
            geneoPushHistory();
            if (scope === 'connection')
            {
                if (nextWidth === selectedGeneographDiagram().connectionDefaults.width) delete target.width;
                else target.width = nextWidth;
            }
            else target[key] = nextWidth;
            if (scope === 'node' && entity.type === 'person')
            {
                entity.appearance.styleOverrides ||= { strokeWidth: false, strokePattern: false };
                entity.appearance.styleOverrides.strokeWidth = true;
            }
            touchGeneographBoard();
            if (scope === 'connection') refreshGeneographConnectionsRetained([entity]);
            else refreshGeneographNodesRetained([entity]);
        };
        input.addEventListener('change', commitStrokeWidth);
        input.addEventListener('keydown', event =>
        {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitStrokeWidth();
        });
    });
    const nodeRadiusInput = root.querySelector('[data-geneo-node-corner-radius]');
    return { nodeRadiusInput };
}

function bindGeneographNodeSliders(root, nodeRadiusInput)
{
    if (nodeRadiusInput)
    {
        const commitNodeRadius = () =>
        {
            const node = getGeneographNode(nodeRadiusInput.dataset.geneoNodeCornerRadius);
            if (!node || !Number.isFinite(node.appearance?.cornerRadius)) return;
            const radius = Math.round(geneoNumber(nodeRadiusInput.value, node.appearance.cornerRadius, 0, 32));
            nodeRadiusInput.value = radius;
            if (radius === node.appearance.cornerRadius) return;
            geneoPushHistory();
            node.appearance.cornerRadius = radius;
            touchGeneographBoard();
            refreshGeneographNodesRetained([node]);
        };
        nodeRadiusInput.addEventListener('change', commitNodeRadius);
        nodeRadiusInput.addEventListener('keydown', event =>
        {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitNodeRadius();
        });
    }
    const imageOpacityInput = root.querySelector('[data-geneo-image-opacity]');
    if (imageOpacityInput)
    {
        const commitImageOpacity = () =>
        {
            const node = getGeneographNode(imageOpacityInput.dataset.geneoImageOpacity);
            if (!node || node.type !== 'image') return;
            const opacity = Math.round(geneoNumber(imageOpacityInput.value, node.appearance.imageOpacity ?? 100, 0, 100));
            imageOpacityInput.value = opacity;
            if (opacity === (node.appearance.imageOpacity ?? 100)) return;
            geneoPushHistory();
            node.appearance.imageOpacity = opacity;
            touchGeneographBoard();
            refreshGeneographNodesRetained([node]);
        };
        imageOpacityInput.addEventListener('change', commitImageOpacity);
        imageOpacityInput.addEventListener('keydown', event =>
        {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitImageOpacity();
        });
    }
    const nodeFontSizeInput = root.querySelector('[data-geneo-node-font-size]');
    if (nodeFontSizeInput)
    {
        const commitNodeFontSize = () =>
        {
            const node = getGeneographNode(nodeFontSizeInput.dataset.geneoNodeFontSize);
            if (!node || !['text', 'sticky', 'place'].includes(node.type)) return;
            if (nodeFontSizeInput.value.trim() === '' || !nodeFontSizeInput.checkValidity())
            {
                nodeFontSizeInput.reportValidity();
                return;
            }
            const fontSize = Number(nodeFontSizeInput.value);
            if (fontSize === node.appearance.fontSize) return;
            geneoPushHistory();
            node.appearance.fontSize = fontSize;
            touchGeneographBoard();
            refreshGeneographNodesRetained([node]);
        };
        nodeFontSizeInput.addEventListener('change', commitNodeFontSize);
        nodeFontSizeInput.addEventListener('keydown', event =>
        {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            commitNodeFontSize();
        });
    }
    const placeIconInput = root.querySelector('[data-geneo-place-icon]');
    placeIconInput?.addEventListener('change', () =>
    {
        const node = getGeneographNode(placeIconInput.dataset.geneoPlaceIcon);
        if (node?.type !== 'place' || node.appearance.showIcon === placeIconInput.checked) return;
        geneoPushHistory();
        node.appearance.showIcon = placeIconInput.checked;
        touchGeneographBoard();
        refreshGeneographNodesRetained([node]);
    });
}

function bindGeneographLayoutActions(root)
{
    root
        .querySelectorAll(
            '[data-geneo-layout]'
        )
        .forEach(input =>
        {
            input.addEventListener(
                'change',
                () =>
                {
                    const node =
                        selectedGeneographNode();

                    if (!node) return;

                    const field =
                        input.dataset
                            .geneoLayout;

                    const minimumSize =
                        geneoNodeMinimumSize(
                            node,
                            node.width
                        );

                    const maximumSize =
                        geneoNodeMaximumSize(
                            node
                        );

                    const minimum =
                        field === 'width'
                            ? minimumSize.width
                            : field === 'height'
                                ? minimumSize.height
                                : -GENEO_WORLD_LIMIT;

                    const maximum =
                        field === 'width'
                            ? maximumSize.width
                            : field === 'height'
                                ? maximumSize.height
                                : GENEO_WORLD_LIMIT;

                    const nextValue =
                        geneoNumber(
                            input.value,
                            node[field],
                            minimum,
                            maximum
                        );

                    if (
                        nextValue ===
                node[field]
                    )
                    {
                        return;
                    }

                    geneoPushHistory();

                    if (
                        node.type === 'person'
                && field === 'height'
                    )
                    {
                        node.personCard.heightMode =
                            'manual';
                    }

                    if (
                        node.type === 'place'
                && [
                    'width',
                    'height'
                ].includes(field)
                    )
                    {
                        node.placeSizeMode =
                            'manual';
                    }

                    node[field] =
                        nextValue;

                    if (
                        node.type === 'panel'
                    )
                    {
                        reconcileGeneographPanelMembership(
                            node.id
                        );
                    }

                    touchGeneographBoard();

                    if (node.type === 'panel')
                    {
                        renderGeneographEditorPreserveScroll({
                            preserveInspectorScroll: true
                        });
                    }
                    else
                    {
                        refreshGeneographNodesRetained([node], { rebuildConnectors: true });
                    }
                }
            );
        });
}

function bindGeneographPersonAndPlaceActions(root)
{

    root
        .querySelector(
            '[data-geneo-place-fit-content]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const node =
                    selectedGeneographNode();

                if (
                    node?.type !== 'place'
              || geneoPlaceUsesAutoSize(node)
                )
                {
                    return;
                }

                geneoPushHistory();

                node.placeSizeMode =
                    'auto';

                touchGeneographBoard();

                renderGeneographEditorPreserveScroll({
                    preserveInspectorScroll: true,
                    preserveSidebarScroll: true
                });
            }
        );

    root.querySelector('[data-geneo-image-fit]')?.addEventListener('click', () =>
    {
        const node = selectedGeneographNode();
        if (node?.type !== 'image') return;
        const source = resolveGeneographImageSource(node);
        if (!source.available || !(source.width > 0 && source.height > 0)) return;
        const ratio = source.width / source.height;
        const minimum = geneoNodeMinimumSize(node);
        const maximum = geneoNodeMaximumSize(node);
        const width = Math.round(Math.max(minimum.width, minimum.height * ratio,
            Math.min(node.width, maximum.width, maximum.height * ratio)));
        const height = Math.round(width / ratio);
        if (node.width === width && node.height === height) return;
        geneoPushHistory();
        node.x += (node.width - width) / 2;
        node.y += (node.height - height) / 2;
        node.width = width;
        node.height = height;
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    });
    root
        .querySelector(
            '[data-geneo-person-fit-height]'
        )
        ?.addEventListener('click', () =>
        {
            const node = selectedGeneographNode();

            if (
                node?.type !== 'person'
            || node.personCard?.heightMode === 'auto'
            )
            {
                return;
            }

            geneoPushHistory();
            node.personCard.heightMode = 'auto';
            touchGeneographBoard();

            renderGeneographEditorPreserveScroll({
                preserveInspectorScroll: true,
                preserveSidebarScroll: true
            });
        });

    root.querySelector('[data-geneo-apply-gender-color]')?.addEventListener('click', () =>
    {
        const node = selectedGeneographNode();
        const diagram = selectedGeneographDiagram();
        if (node?.type !== 'person' || !diagram) return;
        geneoPushHistory();
        geneoApplyPersonGenderAppearance(node, diagram);
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
        requestAnimationFrame(() => main.querySelector('[data-geneo-apply-gender-color]')?.focus({ preventScroll: true }));
    });
    root.querySelector('[data-geneo-link-person]')?.addEventListener('click', openGeneographTreePersonPicker);
    root.querySelector('[data-geneo-import-family]')?.addEventListener('click', () => openGeneographTreeImport());
    root.querySelector('[data-geneo-edit-person]')?.addEventListener('click', () =>
    {
        const person = getGeneographPerson(selectedGeneographNode()?.personId); if (person) openGeneographPersonModal(person.id);
    });
    root
        .querySelector(
            '[data-geneo-unlink-person]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const person =
                    getGeneographPerson(
                        selectedGeneographNode()
                            ?.personId
                    );

                if (!person) return;

                geneoPushHistory();

                person.treePersonId =
                    null;

                person.syncState =
                    'local';

                touchGeneographBoard();

                renderGeneographEditorPreserveScroll({
                    preserveInspectorScroll: true,
                    preserveSidebarScroll: true
                });

                geneoToast('controls.personUnlinked');
            }
        );
    root.querySelector('[data-geneo-edit-place]')?.addEventListener('click', event => openGeneographPlaceDetailsModal(event.currentTarget.dataset.geneoEditPlace));
    root.querySelector('[data-geneo-change-place]')?.addEventListener('click', event => openGeneographPlaceModal(event.currentTarget.dataset.geneoChangePlace));
    root.querySelector('[data-geneo-sync-place]')?.addEventListener('click', event => openGeneographPlaceSyncModal(event.currentTarget.dataset.geneoSyncPlace));
    root.querySelector('[data-geneo-place-board-only]')?.addEventListener('click', event => makeGeneographPlaceBoardOnly(event.currentTarget.dataset.geneoPlaceBoardOnly));
    root.querySelector('[data-geneo-open-place]')?.addEventListener('click', event => openGeneographPlaceInPlaces(event.currentTarget.dataset.geneoOpenPlace));
    root.querySelector('[data-geneo-sync-note]')?.addEventListener('click', event => openGeneographNoteSyncModal(event.currentTarget.dataset.geneoSyncNote));
    root.querySelector('[data-geneo-open-note]')?.addEventListener('click', event => openGeneographStickyNote(event.currentTarget.dataset.geneoOpenNote));
    root.querySelector('[data-geneo-note-board-only]')?.addEventListener('click', event => makeGeneographStickyBoardOnly(event.currentTarget.dataset.geneoNoteBoardOnly));
    root.querySelector('[data-geneo-save-note]')?.addEventListener('click', event => openGeneographSaveAsNoteModal(event.currentTarget.dataset.geneoSaveNote));
}

function bindGeneographInspectorActions(root)
{
    root.querySelector('[data-geneo-inspector-shape-kind]')?.addEventListener('change', event =>
    {
        const node = selectedGeneographNode();
        const kind = event.target.value;
        if (node?.type !== 'shape' || !GENEO_SHAPE_KINDS.some(shape => shape.id === kind) || node.shapeKind === kind) return;
        geneoPushHistory();
        node.shapeKind = kind;
        touchGeneographBoard();
        refreshGeneographNodesRetained([node]);
    });
    root
        .querySelector('[data-geneo-replace-image]')
        ?.addEventListener('click', () =>
        {
            const node = selectedGeneographNode();

            if (node?.type === 'image')
            {
                openGeneographImagePicker({
                    mode: 'replace',
                    nodeId: node.id
                });
            }
        });

    root.querySelector('[data-geneo-crop-image]')?.addEventListener('click', () =>
    {
        const node = selectedGeneographNode();
        if (node?.type === 'image') geneoBeginImageCrop(node);
    });

    root.querySelector('[data-geneo-open-archive-image]')?.addEventListener('click', event =>
    {
        const fileId = event.currentTarget.dataset.geneoOpenArchiveImage;
        if (!archiveFileById(fileId, selectedGeneographBoard()?.projectId || '')) return;
        captureGeneographViewport();
        openFamilyArchiveItem(fileId);
    });

    root
        .querySelector('[data-geneo-open-project-photo]')
        ?.addEventListener('click', event =>
        {
            const photoId =
                event.currentTarget.dataset.geneoOpenProjectPhoto;

            if (getPhoto(photoId, {
                projectId: selectedGeneographBoard()?.projectId || ''
            }))
            {
                openAlbumsForPhoto(photoId);
            }
        });
    root.querySelector('[data-geneo-delete-selection]')?.addEventListener('click', deleteGeneographSelection);
    const relationshipEditor = root.querySelector('[data-geneo-relationship-editor]');
    if (relationshipEditor)
    {
        bindGenealogyDateFields(relationshipEditor);
        bindPlaceComboboxes(relationshipEditor);
        let committed = geneoRelationshipEditorFingerprint(relationshipEditor);
        const commit = () =>
        {
            const current = geneoRelationshipEditorFingerprint(relationshipEditor);
            if (current === committed) return;
            if (saveGeneographPartnerRelationship(relationshipEditor)) committed = current;
        };
        relationshipEditor.addEventListener('change', event =>
        {
            if (event.target.matches('[data-geneo-relationship-type]'))
                updatePartnerRelationshipFields(relationshipEditor, event.target.value);
            commit();
        });
        relationshipEditor.addEventListener('genealogy-date-committed', commit);
    }
    root.querySelectorAll('[data-geneo-parentage-type]').forEach(select =>
        select.addEventListener('change', () => saveGeneographParentageType(select)));
    root.querySelector('[data-geneo-show-relationship-dates]')?.addEventListener('change', event =>
    {
        const connection = selectedGeneographConnection(); if (!connection) return;
        if (geneoEffectiveShowRelationshipDates(connection) === event.target.checked) return;
        geneoPushHistory();
        if (event.target.checked === selectedGeneographDiagram().connectionDefaults.showRelationshipDates)
            delete connection.showRelationshipDates;
        else connection.showRelationshipDates = event.target.checked;
        touchGeneographBoard(); refreshGeneographConnectionsRetained([connection]);
    });
    root
        .querySelector('[data-geneo-connection-routing]')
        ?.addEventListener('change', event =>
        {
            const connection =
                selectedGeneographConnection();

            if (!connection) return;

            const automaticPoints = connection.route.mode === 'auto'
                && event.target.value === 'manual' && !connection.route.waypoints.length
                ? geneoConnectionPoints(connection) : null;
            geneoPushHistory();

            Object.assign(connection, geneoConnectionEnds(connection));
            connection.route.mode =
                event.target.value;

            if (connection.route.mode === 'manual') delete connection.route.railY;

            if (
                connection.route.mode === 'manual'
            && !connection.route.waypoints.length
            )
            {
                const points = automaticPoints ||
                    geneoConnectionPoints({
                        ...connection,
                        route: {
                            mode: 'auto',
                            waypoints: []
                        }
                    });

                connection.route.waypoints =
                    points
                        .slice(1, -1)
                        .map(snapGeneographPoint);
            }

            touchGeneographBoard();

            refreshGeneographConnectionsRetained([connection]);
        });
}

function bindGeneographCanvasSettings(root)
{

    root
        .querySelector('[data-geneo-reset-route]')
        ?.addEventListener('click', () =>
        {
            const connection =
                selectedGeneographConnection();

            if (!connection) return;

            geneoPushHistory();

            const bus = geneoFamilyChildBusGroups().byConnection.get(connection.id);
            bus?.connectionIds.forEach(id =>
            {
                const member = getGeneographConnection(id);
                if (member?.route) delete member.route.railY;
            });

            connection.route = {
                mode: 'auto',
                waypoints: []
            };

            touchGeneographBoard();

            refreshGeneographConnectionsRetained([connection]);
        });
    root.querySelectorAll('[data-geneo-background-pattern]').forEach(button => button.addEventListener('click', () => updateGeneoCanvasSetting('backgroundPattern', button.dataset.geneoBackgroundPattern)));
    root.querySelector('[data-geneo-semantic-zoom]')?.addEventListener('change', event => updateGeneoCanvasSetting('semanticZoom', event.target.checked));
    root.querySelector('[data-geneo-sockets]')?.addEventListener('change', event => updateGeneoCanvasSetting('alwaysShowSockets', event.target.checked));
    root.querySelector('[data-geneo-link-indicators]')?.addEventListener('change', event => updateGeneoCanvasSetting('linkIndicators', event.target.checked));
    root.querySelector('[data-geneo-snap]')?.addEventListener('change', event => updateGeneoCanvasSetting('snapToGrid', event.target.checked));
    root.querySelector('[data-geneo-object-highlight]')?.addEventListener('change', event => {
        geneoCanvasRuntime.objectHighlight = event.target.value;
        refreshGeneographCanvasSettingRetained();
    });
    root.querySelector('[data-geneo-person-gender-colors]')?.addEventListener('change', event => updateGeneoCanvasSetting('colorPersonCardsByGender', event.target.checked));
    const cardDefaults = selectedGeneographDiagram().cardAppearanceDefaults;
    const updateCardDefault = (gender, key, value) => {
        const appearance = cardDefaults?.[gender];
        if (!appearance || appearance[key] === value) return;
        geneoPushHistory();
        appearance[key] = value;
        if (gender === 'neutral' && key === 'cornerRadius')
            selectedGeneographDiagram().personCardDefaults.cornerRadius = value;
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    };
    root.querySelectorAll('[data-geneo-card-default-stroke-width]').forEach(input =>
        input.addEventListener('change', () => {
            const gender = input.dataset.geneoCardDefaultStrokeWidth;
            updateCardDefault(gender, 'strokeWidth', Math.round(geneoNumber(input.value, cardDefaults[gender].strokeWidth, 1, 12)));
        }));
    root.querySelectorAll('[data-geneo-card-default-stroke-pattern]').forEach(input =>
        input.addEventListener('change', () =>
            updateCardDefault(input.dataset.geneoCardDefaultStrokePattern, 'strokePattern', input.value === 'dashed' ? 'dashed' : 'solid')));
    root.querySelectorAll('[data-geneo-card-default-radius]').forEach(input =>
        input.addEventListener('change', () => {
            const gender = input.dataset.geneoCardDefaultRadius;
            updateCardDefault(gender, 'cornerRadius', Math.round(geneoNumber(input.value, cardDefaults[gender].cornerRadius, 0, 32)));
        }));
    root.querySelector('[data-geneo-settings]')?.addEventListener('click', openGeneographSettingsModal);
    root.querySelector('[data-geneo-reset-canvas-defaults]')?.addEventListener('click', () => {
        const diagram = selectedGeneographDiagram();
        if (!diagram) return;
        geneoPushHistory();
        const defaults = createEmptyGeneographDiagram();
        diagram.canvas = defaults.canvas;
        diagram.cardAppearanceDefaults = defaults.cardAppearanceDefaults;
        diagram.personCardDefaults = defaults.personCardDefaults;
        diagram.connectionDefaults = defaults.connectionDefaults;
        geneoConnectionToolRuntime.overrides = {};
        geneoCanvasRuntime.objectHighlight = 'none';
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    });
    bindGeneographInspectorNameField(root);
    bindGeneographNodeHeader(root);
    bindGeneographPersonCardControls(root);
    bindGeneographPersonMultiAppearance(root);
    bindGeneographGenericBulkControls(root);
    bindGeneographShadowControls(root);
    bindGeneographLinkIndicatorControls(root);
    if (root === main) bindGeneographSidebarControls();
    bindToasts(root);
}

function bindGeneographEditor(root = main)
{
    const { wrap } = bindGeneographToolbarActions(root);
    const { connectionTargetSelector } = bindGeneographToolMenusAndCanvasHover(root, wrap);
    bindGeneographCanvasAndViewControls(root, wrap, connectionTargetSelector);
    const { nodeRadiusInput } = bindGeneographNodeFieldsAndStroke(root);
    bindGeneographNodeSliders(root, nodeRadiusInput);
    bindGeneographLayoutActions(root);
    bindGeneographPersonAndPlaceActions(root);
    bindGeneographInspectorActions(root);
    bindGeneographCanvasSettings(root);
}

function bindGeneographShadowControls(root = main)
{
    root.querySelectorAll('[data-geneo-shadow]').forEach(input =>
    {
        if (input.dataset.mixed === 'true') input.indeterminate = true;
        input.addEventListener('change', () =>
        {
            const diagram = selectedGeneographDiagram();
            if (!diagram) return;
            const scope = input.dataset.geneoShadow;
            if (scope === 'canvas')
            {
                updateGeneoCanvasSetting('shadowEnabled', input.checked);
                return;
            }
            const nodes = scope === 'node' ? [selectedGeneographNode()].filter(Boolean)
                : selectedGeneographNodes();
            if (!nodes.length || nodes.every(node => node.appearance.shadowEnabled === input.checked)) return;
            geneoPushHistory();
            nodes.forEach(node => { node.appearance.shadowEnabled = input.checked; });
            touchGeneographBoard();
            refreshGeneographNodesRetained(nodes);
        });
    });
}

function bindGeneographLinkIndicatorControls(root = main)
{
    root.querySelectorAll('[data-geneo-link-indicator]').forEach(select => select.addEventListener('change', () =>
    {
        const value = { show: true, hide: false }[select.value] ?? null;
        const nodes = select.dataset.geneoLinkIndicator === 'node'
            ? [selectedGeneographNode()].filter(Boolean) : selectedGeneographNodes();
        if (!select.value || nodes.every(node => geneoLinkIndicatorOverride(node) === value)) return;
        geneoPushHistory();
        nodes.forEach(node => geneoSetLinkIndicatorOverride(node, value));
        touchGeneographBoard();
        refreshGeneographNodesRetained(nodes);
    }));
}

function ensureGeneographPointerBinding()
{
    if (geneoPointerBound) return;
    geneoPointerBound = true;
    window.addEventListener('pointermove', moveGeneographObject);
    window.addEventListener('pointerup', endGeneographObjectDrag);
    window.addEventListener('pointercancel', endGeneographObjectDrag);
    window.addEventListener('blur', () =>
    {
        if (cancelGeneographMarquee()) refreshGeneographSelection('canvasSelection');
    });
    document.addEventListener('selectstart', event =>
    {
        if (geneoPointerState?.kind === 'move-group' && geneoPointerState.axisLockAllowed)
            event.preventDefault();
    });
}

function updateGeneoCanvasSetting(field, value)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return updateGeneoCanvasSettingWithDiagnosticsBody(field, value);
    return appPerf.geneoAction('canvasSetting', () => updateGeneoCanvasSettingWithDiagnosticsBody(field, value));
}

function updateGeneoCanvasSettingWithDiagnosticsBody(field, value)
{
    const canvas = selectedGeneographDiagram().canvas;

    if (canvas[field] === value) return;

    geneoPushHistory();
    canvas[field] = value;
    touchGeneographBoard();

    if (field === 'semanticZoom')
    {
        geneoRequestSceneVisibility();
        return;
    }
    refreshGeneographCanvasSettingRetained();
}
