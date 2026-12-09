// Geneograph canvas handlers: text creation, connection clicks and family bus rails.

function createGeneographRichTextNodeAtPoint(
    type,
    point
)
{
    const diagram =
        selectedGeneographDiagram();

    if (
        !diagram
        || !point
        || ![
            'sticky',
            'text'
        ].includes(type)
    )
    {
        return null;
    }

    const defaults =
        geneoNodeDefaults(type);

    /*
       * The click represents the visual center
       * of the new object.
       */
    const position =
        snapGeneographPoint({
            x:
            point.x
            - defaults.width / 2,

            y:
            point.y
            - defaults.height / 2
        });

    const text =
        type === 'text'
            ? geneoText('node.newText')
            : '';

    const textDelta =
        type === 'text'
            ? {
                ops: [
                    {
                        insert:
                    text
                    },

                    {
                        insert: '\n',

                        attributes: {
                            header: 2
                        }
                    }
                ]
            }
            : null;

    geneoPushHistory();

    const node = {
        id:
          createRuntimeId(
              'geneo-node'
          ),

        type,

        text,
        textDelta,

        textFormat:
          textDelta
              ? 'quill-delta-v1'
              : '',

        x: position.x,
        y: position.y,

        width:
          defaults.width,

        height:
          defaults.height,

        parentPanelId: null,

        order:
          Math.max(
              0,
              ...diagram.nodes.map(
                  item =>
                      item.order || 0
              )
          ) + 1,

        visible: true,
        locked: false,

        appearance:
          structuredClone(
              defaults.appearance
          )
    };

    diagram.nodes.push(node);

    node.parentPanelId =
        geneoContainingPanelForNode(
            node
        )?.id || null;

    selectGeneographNode(
        node.id
    );

    touchGeneographBoard();

    /*
       * Placement is one-shot. Return to the
       * movement mode that was active before
       * Text/Sticky placement was armed.
       */
    finishGeneographPlacementTool();

    beginGeneographInlineEdit(
        node.id,
        {
            selectAll:
            type === 'text',

            surface:
            'canvas'
        }
    );

    return node;
}

function clearGeneographConnectionClick()
{
    geneoCanvasRuntime.connectionClick = null;
}

function handleGeneographConnectionClick(event, path = event.currentTarget)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return handleGeneographConnectionClickWithDiagnosticsBody(event, path);
    return appPerf.geneoAction('connectionSelection', () => handleGeneographConnectionClickWithDiagnosticsBody(event, path));
}

function handleGeneographConnectionClickWithDiagnosticsBody(event, path)
{
    event.stopPropagation();
    const connectionId = path?.dataset.geneoConnection || '';
    const modified = event.shiftKey || event.ctrlKey || event.metaKey;
    if (!connectionId || geneoCanvasRuntime.suppressNodeClick)
    {
        clearGeneographConnectionClick();
        return;
    }
    const segmentValue = path.matches('.geneo-segment-hit') ? Number(path.dataset.geneoSegment) : null;
    const segmentIndex = Number.isInteger(segmentValue) ? segmentValue : null;
    const previous = geneoCanvasRuntime.connectionClick;
    const now = performance.now();
    const distance = previous ? Math.hypot(event.clientX - previous.clientX, event.clientY - previous.clientY) : Infinity;
    const isDoubleClick = !modified
        && previous?.connectionId === connectionId
        && now - previous.at <= 450
        && distance <= 7;
    if (isDoubleClick)
    {
        event.preventDefault();
        const requestedSegment = Number.isInteger(segmentIndex) ? segmentIndex : previous.segmentIndex;
        const point = geneoPointerToCanvas(event);
        clearGeneographConnectionClick();
        insertGeneographWaypoint(connectionId, point, Number.isInteger(requestedSegment) ? requestedSegment : null);
        return;
    }
    geneoCanvasRuntime.connectionClick = modified ? null : {
        connectionId,
        segmentIndex,
        clientX: event.clientX,
        clientY: event.clientY,
        at: now
    };
    selectGeneographConnection(connectionId, null, { toggle: modified });
    refreshGeneographSelection('connectionSelection');
}

function handleGeneographFamilyBusSelection(event, path = event.currentTarget)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return handleGeneographFamilyBusSelectionWithDiagnosticsBody(event, path);
    return appPerf.geneoAction('connectionSelection', () => handleGeneographFamilyBusSelectionWithDiagnosticsBody(event, path));
}

function handleGeneographFamilyBusSelectionWithDiagnosticsBody(event, path)
{
    if (event.type === 'keydown' && ['ArrowUp', 'ArrowDown'].includes(event.key)
        && path.hasAttribute('data-geneo-family-bus-rail'))
    {
        event.preventDefault();
        event.stopPropagation();
        const ids = (path.dataset.geneoFamilyBus || '').split(',');
        const bus = geneoFamilyChildBusGroups().buses.find(item =>
            item.connectionIds.join(',') === ids.join(','));
        if (!bus) return;
        const step = selectedGeneographDiagram().canvas.snapToGrid ? GENEO_GRID_SIZE : 10;
        const nextY = geneoClampFamilyBusRailY(bus, bus.railY
            + (event.key === 'ArrowDown' ? step : -step));
        if (nextY === bus.railY) return;
        geneoPushHistory();
        geneoSetFamilyBusRailY(bus, nextY);
        setGeneographSelection([], ids, { connectionId: ids.at(-1) });
        touchGeneographBoard();
        renderGeneographEditorPreserveScroll();
        main.querySelector(`[data-geneo-family-bus-rail][data-geneo-family-bus="${CSS.escape(ids.join(','))}"]`)
            ?.focus({ preventScroll: true });
        return;
    }
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'click' && geneoCanvasRuntime.suppressNodeClick) return;
    const ids = (path.dataset.geneoFamilyBus || '').split(',')
        .filter(id => Boolean(getGeneographConnection(id)));
    if (!ids.length) return;
    const modified = event.shiftKey || event.ctrlKey || event.metaKey;
    if (modified)
    {
        const selected = geneoSelectedConnectionIdSet();
        const remove = ids.every(id => selected.has(id));
        ids.forEach(id => remove ? selected.delete(id) : selected.add(id));
        setGeneographSelection([...geneoSelectedNodeIdSet()], [...selected],
            { connectionId: selected.has(ids.at(-1)) ? ids.at(-1) : [...selected].at(-1) });
    }
    else setGeneographSelection([], ids, { connectionId: ids.at(-1) });
    refreshGeneographSelection('connectionSelection');
    if (event.type === 'keydown')
        main.querySelector(`${path.hasAttribute('data-geneo-family-bus-rail')
            ? '[data-geneo-family-bus-rail]' : ''}[data-geneo-family-bus="${CSS.escape(ids.join(','))}"]`)
            ?.focus({ preventScroll: true });
}

function geneoClampFamilyBusRailY(bus, value)
{
    let minimum = bus.lowerBound;
    let maximum = bus.upperBound;
    if (selectedGeneographDiagram()?.canvas.snapToGrid)
    {
        minimum = Math.ceil(minimum / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
        maximum = Math.floor(maximum / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    }
    return Math.max(minimum, Math.min(maximum,
        selectedGeneographDiagram()?.canvas.snapToGrid
            ? snapGeneographCoordinate(value) : Math.round(value)));
}

function geneoSetFamilyBusRailY(bus, value)
{
    bus.connectionIds.forEach(id =>
    {
        const connection = getGeneographConnection(id);
        if (connection?.route?.mode === 'auto') connection.route.railY = value;
    });
}

function startGeneographFamilyBusRailDrag(event, path = event.currentTarget)
{
    if (geneoPointerState || event.isPrimary === false || event.button !== 0
        || !['select', 'pan'].includes(geneoEffectiveCanvasTool())
        || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const ids = (path.dataset.geneoFamilyBus || '').split(',');
    const bus = geneoFamilyChildBusGroups().buses.find(item =>
        item.connectionIds.join(',') === ids.join(','));
    if (!bus) return;
    if (geneoEffectiveCanvasTool() === 'pan'
        && !ids.every(id => geneoSelectedConnectionIdSet().has(id)))
    {
        startGeneographPanGesture(event);
        return;
    }
    const beforeSnapshot = geneoSnapshot();
    setGeneographSelection([], ids, { connectionId: ids.at(-1) });
    geneoPointerState = {
        kind: 'family-bus-rail', pointerId: event.pointerId,
        beforeSnapshot, deferredHistory: true,
        connectionIds: ids, start: geneoPointerToCanvas(event),
        railY: bus.railY, lowerBound: bus.lowerBound, upperBound: bus.upperBound,
        moved: false
    };
    event.preventDefault();
    event.stopPropagation();
}
