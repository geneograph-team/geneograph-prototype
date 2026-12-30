function renderGeneographConnectionSelectionControls(connection, points, style, bus)
{
    const segments = !bus ? points.slice(0, -1).map((point, index) =>
            {
                const next = points[index + 1];
                if (index <= 0 || index >= points.length - 2) return '';
                const length = Math.hypot(next.x - point.x, next.y - point.y);
                if (!length) return '';
                const startCut = geneoConnectionCornerCut(points, index, style.cornerRadius);
                const endCut = geneoConnectionCornerCut(points, index + 1, style.cornerRadius);
                const startRatio = startCut / length;
                const endRatio = endCut / length;
                return `<line class="geneo-segment-hit" x1="${point.x + (next.x - point.x) * startRatio}" y1="${point.y + (next.y - point.y) * startRatio}" x2="${next.x - (next.x - point.x) * endRatio}" y2="${next.y - (next.y - point.y) * endRatio}" data-geneo-segment="${index}" data-geneo-connection="${escapeHtml(connection.id)}"></line>`;
            }).join('') : '';
    // A corner handle is a diamond, so it does not read as a round connection socket.
    const waypoints = connection.route.mode === 'manual' ? connection.route.waypoints.map((point, index) => `<path class="geneo-waypoint ${state.selectedGeneoConnectionId === connection.id && state.selectedGeneoWaypointIndex === index ? 'selected' : ''}" d="${geneoWaypointHandlePath(point)}" data-geneo-waypoint="${index}" data-geneo-connection="${escapeHtml(connection.id)}"></path>`).join('') : '';
    return { segments, waypoints };
}

function geneoWaypointHandlePath({ x, y }, half = 7)
{
    return `M${x} ${y - half}L${x + half} ${y}L${x} ${y + half}L${x - half} ${y}Z`;
}

function geneoConnectionArrowMarker(id, color)
{
    return `<defs><marker id="${escapeHtml(id)}" viewBox="0 0 8 8" markerWidth="5" markerHeight="5" refX="8" refY="4" orient="auto-start-reverse" markerUnits="strokeWidth"><path d="M0 0 L8 4 L0 8 Z" fill="${escapeHtml(color)}"></path></marker></defs>`;
}

// Tips and directions of the arrowheads a route is drawn with.
function geneoConnectionArrowheads(points, arrowStyle)
{
    const heads = [];
    for (const [style, route] of [['start', points], ['end', [...points].reverse()]])
    {
        if (![style, 'both'].includes(arrowStyle)) continue;
        const [tip] = route;
        const from = route.find(point => point.x !== tip.x || point.y !== tip.y);
        const length = from ? Math.hypot(tip.x - from.x, tip.y - from.y) : 0;
        if (length > .001) heads.push({ x: tip.x, y: tip.y, ux: (tip.x - from.x) / length, uy: (tip.y - from.y) / length });
    }
    return heads.length ? heads : null;
}

// Most lines are painted on the canvas, so the SVG of a line is built only when it is needed.
function geneoDeferConnectorMarkup(entry, render, parts)
{
    let markup = null;
    Object.defineProperty(entry, 'markup', { enumerable: true, get: () => markup ??= render(parts) });
}

function renderGeneographFamilyBusGroup({ bus, selected, trunkPath, railPath, busPath, dash, markerId })
{
    const paint = bus.style.line;
    return `<g class="geneo-connection geneo-family-bus ${selected ? 'selected' : ''} ${paint.enabled ? '' : 'no-stroke'}" data-geneo-family-bus-group="${escapeHtml(bus.connectionIds.join(','))}">${bus.arrowStart ? geneoConnectionArrowMarker(markerId, geneoPaintCssColor(paint)) : ''}
      <path class="geneo-family-bus-hit" d="${trunkPath}" data-geneo-family-bus="${escapeHtml(bus.connectionIds.join(','))}" role="button" tabindex="0" aria-label="${escapeHtml(geneoText('scene.selectFamilyConnections'))}"></path>
      <path class="geneo-family-bus-hit geneo-family-bus-rail-hit" d="${railPath}" data-geneo-family-bus="${escapeHtml(bus.connectionIds.join(','))}" data-geneo-family-bus-rail role="button" tabindex="0" aria-label="${escapeHtml(geneoText('scene.moveFamilyRail'))}"></path>
      <path class="geneo-connection-line" d="${busPath}" stroke="${escapeHtml(geneoPaintCssColor(paint))}" stroke-width="${bus.style.width}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''} ${bus.arrowStart ? `marker-start="url(#${escapeHtml(markerId)})"` : ''}></path>
      <path class="geneo-connection-selection-guide" d="${busPath}"></path>
    </g>`;
}

function renderGeneographConnectionGroup({ connection, selected, points, style, bus, path, dash, markerId, arrowStyle, dateMarkup })
{
    const linePaint = style.line;
    const marker = arrowStyle !== 'none' ? geneoConnectionArrowMarker(markerId, geneoPaintCssColor(linePaint)) : '';
    const arrowAttrs = marker ? `${['start', 'both'].includes(arrowStyle) ? `marker-start="url(#${escapeHtml(markerId)})"` : ''} ${['end', 'both'].includes(arrowStyle) ? `marker-end="url(#${escapeHtml(markerId)})"` : ''}` : '';
    const familyJunction = connection.kind === 'family-partner' && connection.familyId
        ? geneoFamilyJunction(connection.familyId)
        : null;
    const { segments, waypoints } = selected
        ? renderGeneographConnectionSelectionControls(connection, points, style, bus) : { segments: '', waypoints: '' };
    return `<g class="geneo-connection ${selected ? 'selected' : ''} ${linePaint.enabled ? '' : 'no-stroke'}" data-geneo-connection-group="${escapeHtml(connection.id)}">${marker}
    <path class="geneo-connection-hit" d="${path}" data-geneo-connection="${escapeHtml(connection.id)}" role="button" tabindex="0" aria-label="${escapeHtml(geneoConnectionLabel(connection))}"></path>
    ${segments}
    <path class="geneo-connection-line" d="${path}" stroke="${escapeHtml(geneoPaintCssColor(linePaint))}" stroke-width="${style.width}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''} ${arrowAttrs}></path>
    <path class="geneo-connection-selection-guide" d="${path}"></path>
    ${dateMarkup}
    ${waypoints}

    ${familyJunction ? `<circle class="geneo-family-junction" cx="${familyJunction.x}" cy="${familyJunction.y}" r="7" data-geneo-family-junction="${escapeHtml(connection.familyId)}" tabindex="0"><title>${escapeHtml(geneoText('scene.connectChildToFamily'))}</title></circle>` : ''}
  </g>`;
}

function renderGeneographConnectors(liveSvg = null, { publish = true, affectedNodeIds = null, collectEntries = null } = {})
{
    const render = () => geneoWithDiagramIndex(() =>
        renderGeneographConnectorsWithDiagnosticsBody(liveSvg, publish, affectedNodeIds, collectEntries));
    return typeof appPerf === 'undefined' || !appPerf.geneoMeasure ? render() : appPerf.geneoMeasure('routing', render);
}

function renderGeneographConnectorsWithDiagnosticsBody(liveSvg, publish, affectedNodeIds = null, collectEntries = null)
{
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'connectorBuilds', 1, true);
    const canonicalDiagram = selectedGeneographDiagram();
    const presentation = publish && typeof geneoPaintPresentationFor === 'function'
        ? geneoPaintPresentationFor(canonicalDiagram) : null;
    const diagram = presentation?.diagram || canonicalDiagram;
    if (!diagram) return '';
    let connectionAffected = null;
    if (publish && affectedNodeIds?.size && geneoCanvasRuntime.sceneConnectionEntries?.length)
    {
        const affectedFamilyIds = new Set();
        for (const connection of diagram.connections)
        {
            if (!connection.familyId && !connection.source?.familyId && !connection.target?.familyId) continue;
            if (affectedNodeIds.has(connection.source?.nodeId) || affectedNodeIds.has(connection.target?.nodeId))
            {
                if (connection.familyId) affectedFamilyIds.add(connection.familyId);
                if (connection.source?.familyId) affectedFamilyIds.add(connection.source.familyId);
                if (connection.target?.familyId) affectedFamilyIds.add(connection.target.familyId);
            }
        }
        connectionAffected = connection => affectedNodeIds.has(connection.source?.nodeId)
            || affectedNodeIds.has(connection.target?.nodeId)
            || (connection.familyId && affectedFamilyIds.has(connection.familyId))
            || (connection.source?.familyId && affectedFamilyIds.has(connection.source.familyId))
            || (connection.target?.familyId && affectedFamilyIds.has(connection.target.familyId));
        const affectedIds = geneoAttachedConnectionIds(diagram, diagram.connections.filter(connectionAffected).map(connection => connection.id));
        if (!affectedIds.size) return '';
        connectionAffected = connection => affectedIds.has(connection.id);
    }
    const routes = geneoFamilyChildBusGroups(diagram);
    const { buses, byConnection, laneByConnection } = routes;
    const bounds = geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(diagram);
    const selectedConnectionIds = geneoSelectedConnectionIdSet();
    const connectionPaintRank = connection => connection.kind === 'family-partner'
        ? 2
        : selectedConnectionIds.has(connection.id) ? 1 : 0;
    const visibleConnections = diagram.connections.filter(geneoConnectionEffectiveVisible);
    const merged = geneoSharedEndpointMerges(visibleConnections, routes);
    const orderedConnections = [...visibleConnections]
        .sort((first, second) =>
            connectionPaintRank(first)
          - connectionPaintRank(second)
        );
    const previousByKey = publish && affectedNodeIds?.size && geneoCanvasRuntime.sceneConnectionEntries?.length
        ? new Map(geneoCanvasRuntime.sceneConnectionEntries.map(entry => [entry.key, entry])) : null;
    const connectionById = previousByKey ? new Map(diagram.connections.map(connection => [connection.id, connection])) : null;
    const affectedKeys = previousByKey ? new Set() : null;
    // A reused route is stale once its rail lane, the line it joins or the line it is attached to moved.
    const reusableConnection = (reused, connection) => reused
        && [connection.source, connection.target].every(({ connectionId } = {}) => !connectionId
            || !connectionAffected(connectionById.get(connectionId))
                && reusableConnection(previousByKey.get(connectionId), connectionById.get(connectionId)))
        && (reused.laneY ?? null) === (laneByConnection.get(connection.id) ?? null)
        && (reused.bus?.railY ?? null) === (byConnection.get(connection.id)?.railY ?? null)
        && ![...(reused.joins || []), ...(merged.get(connection.id)?.joins || [])]
            .some(id => !connectionById.has(id) || connectionAffected(connectionById.get(id)));
    const entries = [];
    const markup = `<svg class="geneo-connections" viewBox="${bounds.left} ${bounds.top} ${bounds.width} ${bounds.height}" style="--geneo-connection-hit-width:${14 / Math.max(.03, state.geneoZoom / 100)}px;--geneo-segment-hit-width:${18 / Math.max(.03, state.geneoZoom / 100)}px" aria-label="${escapeHtml(geneoText('scene.boardConnections'))}">
        ${buses.map(bus =>
        {
            const busKey = 'bus:' + bus.connectionIds.join(',');
            if (previousByKey && !bus.connectionIds.some(id => connectionAffected(connectionById.get(id))))
            {
                const reused = previousByKey.get(busKey);
                if (reused && reused.railY === bus.railY)
                {
                    entries.push(reused);
                    return '';
                }
            }
            const trunkPath = geneoPolylinePath([bus.start, { x: bus.start.x, y: bus.railY }]);
            const leftEnds = [...bus.ends.values()].filter(point => point.x === bus.minX);
            const rightEnds = [...bus.ends.values()].filter(point => point.x === bus.maxX);
            const leftCut = leftEnds.length === 1 && bus.minX < bus.start.x
                ? Math.min(bus.style.cornerRadius, (bus.maxX - bus.minX) / 2,
                    (leftEnds[0].y - bus.railY) / 2, bus.start.x - bus.minX) : 0;
            const rightCut = rightEnds.length === 1 && bus.maxX > bus.start.x
                ? Math.min(bus.style.cornerRadius, (bus.maxX - bus.minX) / 2,
                    (rightEnds[0].y - bus.railY) / 2, bus.maxX - bus.start.x) : 0;
            const railPath = geneoPolylinePath([{ x: bus.minX + leftCut, y: bus.railY }, { x: bus.maxX - rightCut, y: bus.railY }]);
            const busPath = `${trunkPath} ${railPath}`;
            const paint = bus.style.line;
            const selected = bus.connectionIds.every(id => selectedConnectionIds.has(id));
            const entry = { key: busKey, busIds: bus.connectionIds, railPath, railY: bus.railY, segmentBounds: [
                ...geneoSceneSegmentBounds([bus.start, { x: bus.start.x, y: bus.railY }], bus.style.width),
                ...geneoSceneSegmentBounds([{ x: bus.minX, y: bus.railY }, { x: bus.maxX, y: bus.railY }], bus.style.width)
            ] };
            entries.push(entry);
            if (affectedKeys) affectedKeys.add(entry.key);
            const dash = geneoConnectionDashArray(bus.style.pattern, bus.style.width);
            const arrowStyle = bus.arrowStart ? 'start' : 'none';
            const markerId = `geneo-arrow-${bus.connectionIds[0]}-start`;
            if (paint.enabled) entry.stroke = { path: busPath, color: geneoPaintCssColor(paint), width: bus.style.width, dash, arrowStyle,
                arrows: geneoConnectionArrowheads([bus.start, { x: bus.start.x, y: bus.railY }], arrowStyle) };
            geneoDeferConnectorMarkup(entry, renderGeneographFamilyBusGroup,
                { bus, selected, trunkPath, railPath, busPath, dash, markerId });
            return publish ? '' : entry.markup;
        }).filter(() => !publish).join('')}
        ${orderedConnections.map(connection =>
        {
            const bus = byConnection.get(connection.id);
            if (previousByKey && !connectionAffected(connection))
            {
                const reused = previousByKey.get(connection.id);
                if (reusableConnection(reused, connection))
                {
                    entries.push(reused);
                    return '';
                }
            }
            const selected = selectedConnectionIds.has(connection.id);
            const points = geneoConnectionPoints(connection, routes);
            const end = points.at(-1);
            const style = geneoEffectiveConnectionStyle(connection, diagram);
            const joined = merged.get(connection.id);
            const routed = joined?.points || (bus ? [{ x: end.x, y: bus.railY }, end] : points);
            const segmentBounds = geneoSceneSegmentBounds(routed, Math.max(style.width * 5, style.cornerRadius));
            const dateMarkup = renderGeneographRelationshipDateLabel(connection, points);
            if (dateMarkup)
            {
                const midpoint = geneoPolylineMidpoint(points);
                segmentBounds.push(sceneRect(midpoint.x - 130, midpoint.y - 31, 260, 24));
            }
            const entry = { key: connection.id, connection, points, style, bus, segmentBounds,
                laneY: laneByConnection.get(connection.id) ?? null, joins: joined?.joins || null };
            entries.push(entry);
            if (affectedKeys) affectedKeys.add(entry.key);
            const busEndXs = bus ? [...bus.ends.values()].map(point => point.x) : [];
            const busCut = bus && busEndXs.filter(x => x === end.x).length === 1
                && end.x !== bus.start.x && (end.x === bus.minX || end.x === bus.maxX)
                ? Math.min(style.cornerRadius, (bus.maxX - bus.minX) / 2,
                    (end.y - bus.railY) / 2, Math.abs(end.x - bus.start.x)) : 0;
            const path = joined ? geneoRoundedPolylinePath(joined.points, style.cornerRadius)
                : bus && busCut
                ? `M ${end.x + (end.x === bus.minX ? busCut : -busCut)} ${bus.railY} Q ${end.x} ${bus.railY} ${end.x} ${bus.railY + busCut} L ${end.x} ${end.y}`
                : bus ? geneoPolylinePath([{ x: end.x, y: bus.railY }, end])
                    : geneoRoundedPolylinePath(points, style.cornerRadius);
            const linePaint = style.line;
            const dash = geneoConnectionDashArray(style.pattern, style.width);
            const markerId = `geneo-arrow-${connection.id}`;
            // A branched line points back to its source once, on the shared part.
            const arrowStyle = !bus ? style.arrows : ['end', 'both'].includes(style.arrows) ? 'end' : 'none';
            const arrows = geneoConnectionArrowheads(joined?.points || points, arrowStyle);
            if (linePaint.enabled)
                entry.stroke = { path, color: geneoPaintCssColor(linePaint), width: style.width, dash, arrows, arrowStyle };
            if (Array.isArray(collectEntries)) entry.exportStroke = entry.stroke;
            if (dateMarkup)
            {
                entry.dateLabel = {
                    text: geneoPartnerRelationshipDateLabel(connection),
                    midpoint: geneoPolylineMidpoint(points)
                };
            }
            geneoDeferConnectorMarkup(entry, renderGeneographConnectionGroup,
                { connection, selected, points, style, bus, path, dash, markerId, arrowStyle, dateMarkup });
            return publish ? '' : entry.markup;
        }).filter(() => !publish).join('')}
        ${state.geneoConnectionDraft ? renderGeneographConnectionPreview() : ''}
        <path class="geneo-pencil-preview" data-geneo-pencil-preview hidden></path>
      </svg>`;
    if (liveSvg)
    {
        const mounted = new Set([...liveSvg.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]')]
            .map(geneoConnectorGroupKey));
        geneoPatchLiveConnectorGroups(liveSvg,
            entries.filter(entry => mounted.has(entry.key) && (!affectedKeys || affectedKeys.has(entry.key))),
            geneoCanvasRuntime.sceneConnectionEntries);
    }
    if (publish) geneoRecordSceneConnections(entries);
    if (Array.isArray(collectEntries)) collectEntries.push(...entries);
    return markup;
}

function renderGeneographConnectionPreview()
{
    const style = geneoConnectionToolStyle();
    const path = geneoRoundedPolylinePath(
        geneoConnectionPreviewPoints(state.geneoConnectionDraft, geneoCanvasRuntime.connectionPreviewPoint,
            geneoCanvasRuntime.connectionHoverTarget?.reference), style.cornerRadius);
    const color = escapeHtml(geneoPaintCssColor(style.line));
    const arrow = end => [end, 'both'].includes(style.arrows) ? `marker-${end}="url(#geneo-preview-arrow)"` : '';
    return `<defs data-geneo-connection-preview-arrow><marker id="geneo-preview-arrow" viewBox="0 0 8 8" markerWidth="5" markerHeight="5" refX="8" refY="4" orient="auto-start-reverse" markerUnits="strokeWidth"><path d="M0 0 L8 4 L0 8 Z" fill="${color}"></path></marker></defs>
        <path class="geneo-connection-preview" data-geneo-connection-preview d="${path}" style="stroke:${color};stroke-width:${style.width};stroke-dasharray:${geneoConnectionDashArray(style.pattern, style.width) || 'none'}" ${arrow('start')} ${arrow('end')}></path>`;
}

function geneoPersonAvatarModel(person, board = selectedGeneographBoard())
{
    const treeCandidate =
        person?.treePersonId
            ? getPerson(person.treePersonId)
            : null;
    const treePerson = treeCandidate && !treeCandidate.deleted && treeCandidate.projectId === board?.projectId ? treeCandidate : null;

    const boardPhoto = person?.photoId
        ? getPhoto(person.photoId, { projectId: board?.projectId || '' })
        : null;
    const embeddedPhoto = person?.photoAssetId
        ? getGeneographBoardAsset(person.photoAssetId, board?.diagram)
        : null;
    const hasBoardPhoto = Boolean(boardPhoto || embeddedPhoto);
    const photoId = embeddedPhoto
        ? ''
        : boardPhoto?.id || treePerson?.primaryPhotoId || '';

    const usesTreePhoto =
        Boolean(
            treePerson
          && !hasBoardPhoto
          && photoId
          && photoId === treePerson.primaryPhotoId
        );

    const treePhoto = usesTreePhoto ? getPhoto(photoId, { projectId: board?.projectId || '' }) : null;

    const displayName =
        geneoPersonDisplayName(person);

    // A board photo keeps the card's own face region. A Tree photo uses the face
    // region marked for the person in Albums, as the Family Tree card does.
    return {
        id:
          `geneo-avatar-${person?.id || 'unknown'}`,
        projectId:
          board?.projectId
          || treePerson?.projectId
          || '',
        names: {
            ...geneoPersonDisplayNames(person, board),
            display: displayName,
            initials:
            geneoPersonInitials(person)
        },
        primaryPhotoId: photoId,
        photo: embeddedPhoto || boardPhoto || treePhoto,
        embeddedPhoto,
        primaryPhotoCrop:
          usesTreePhoto
              ? treePerson.primaryPhotoCrop
              : hasBoardPhoto ? person?.photoCrop : null,
        photoRegion: hasBoardPhoto ? normalizeFaceRegion(person?.photoRegion, FACE_REGION_MIN)
            : photoPersonRegion(treePhoto, treePerson?.id),
        hasBoardPhoto
    };
}

// The part of an avatar's photo, in its own pixels, that a frame of `aspect` shows.
function geneoAvatarSourceRect(avatar, width, height, aspect)
{
    return portraitSourceRect(width, height,
        { region: avatar.photoRegion, crop: normalizePersonPhotoCrop(avatar.primaryPhotoCrop) }, aspect);
}

function geneoPersonCardLifeSpan(
    person,
    dateFormat = 'full'
)
{
    const birth =
        geneoPersonCardVitalDateLabel(
            person?.birth,
            dateFormat
        );

    const death =
        person?.livingStatus ===
        'Deceased'
            ? geneoPersonCardVitalDateLabel(
                person?.death,
                dateFormat
            )
            : '';

    if (birth && death)
    {
        return `${birth} – ${death}`;
    }

    if (birth)
    {
        return geneoText('person.bornOn', { date: genealogyDateMidSentence(birth) });
    }

    if (death)
    {
        return geneoText('person.diedOn', { date: genealogyDateMidSentence(death) });
    }

    return '';
}

function renderGeneographPersonLifeEvent(
    label,
    event,
    shortLabel = ''
)
{
    if (
        !event
        || (
            !event.date
          && !event.place
        )
    )
    {
        return '';
    }


    return `
        <div class="geneo-person-life-event">
          <span
            class="geneo-person-life-event-kind">
            ${
                shortLabel
                    ? `<abbr title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${escapeHtml(shortLabel)}</abbr>`
                    : escapeHtml(label)
            }
          </span>

          <span
            class="geneo-person-life-event-value">
            ${
                event.date
                    ? `
                  <span
                    class="geneo-person-life-event-date"
                    title="${escapeHtml(
                        event.date
                    )}">
                    ${escapeHtml(
                        event.date
                    )}
                  </span>
                `
                    : ''
            }

            ${
                event.date
              && event.place
                    ? `
                  <span
                    class="geneo-person-life-event-separator"
                    aria-hidden="true">
                    ·
                  </span>
                `
                    : ''
            }

            ${
                event.place
                    ? `
                  <span
                    class="geneo-person-life-event-place"
                    title="${escapeHtml(
                        event.place
                    )}">
                    ${escapeHtml(
                        event.place
                    )}
                  </span>
                `
                    : ''
            }
          </span>
        </div>
      `;
}

function renderGeneographPersonAddRelativeAction(node)
{
    const displayName = geneoPersonCardViewModel(node)?.displayName
        || geneoNodeTitle(node);
    return `
        <button
          class="geneo-person-add-relative"
          type="button"
          data-geneo-add-relative="${escapeHtml(node.id)}"
          aria-label="${escapeHtml(geneoText('card.addRelativeTo', { name: displayName }))}"
          aria-haspopup="dialog"
          aria-expanded="false"
          title="${escapeHtml(geneoText('card.addRelative'))}">
          ${icon.plus}
        </button>
      `;
}

function renderGeneographPersonEditAction(node)
{
    return `
        <button
          class="geneo-person-edit-action"
          type="button"
          data-geneo-edit-person-node="${escapeHtml(node.id)}"
          aria-label="${escapeHtml(geneoText('card.editPersonDetails'))}"
          title="${escapeHtml(geneoText('card.editPersonDetails'))}">
          ${icon.edit}
        </button>
      `;
}

function renderGeneographAvatarAction(node, person, location = 'card')
{
    const avatar = geneoPersonAvatarModel(person);
    const hasPhoto = Boolean(avatar.embeddedPhoto || getPhoto(avatar.primaryPhotoId, { projectId: avatar.projectId }));
    const label = geneoText(hasPhoto ? 'card.changeAvatar' : 'card.addAvatar');
    return `<button class="person-photo-edit-button geneo-avatar-action ${location === 'inspector' ? 'in-inspector' : ''}" type="button" data-geneo-avatar-person="${escapeHtml(person.id)}" data-geneo-avatar-node="${escapeHtml(node.id)}" data-geneo-avatar-location="${location}" aria-label="${escapeHtml(`${label}: ${geneoPersonDisplayName(person)}`)}" title="${escapeHtml(label)}">${icon.camera}</button>`;
}

// Native pinned cards and snapshots consume the same measured Chart rows as Pixi.
// On the canvas Pixi paints the duplicate-card badge, so only snapshots include it.
// Offsets inside a card, rounded so that moving the card leaves them unchanged.
function geneoChartCardOffset(value)
{
    return Math.round(value * 100) / 100 + 'px';
}

function geneoChartNativeRows(info, node, snapshot = false)
{
    const badge = snapshot ? info.occurrence : null;
    const badgeHtml = badge
        ? '<span class="geneo-chart-occurrence" style="' + escapeHtml([
            'left:calc(' + (badge.x - node.x) + 'px - var(--geneo-chart-border-offset))',
            'top:calc(' + (badge.y - node.y) + 'px - var(--geneo-chart-border-offset))',
            'width:' + badge.width + 'px', 'height:' + badge.height + 'px', 'line-height:' + badge.height + 'px',
            'border-radius:' + badge.height / 2 + 'px', 'font-size:' + badge.size + 'px',
            'background:' + badge.fill, 'color:' + badge.ink, 'box-shadow:inset 0 0 0 1.5px ' + badge.line
        ].join(';')) + '">' + escapeHtml(badge.text) + '</span>'
        : '';
    const dividerHtml = info.divider
        ? '<span class="geneo-chart-divider" style="' + escapeHtml([
            'left:calc(' + geneoChartCardOffset(info.divider.x1 - node.x) + ' - var(--geneo-chart-border-offset))',
            'top:calc(' + geneoChartCardOffset(info.divider.y - node.y) + ' - var(--geneo-chart-border-offset))',
            'width:' + geneoChartCardOffset(Math.max(0, info.divider.x2 - info.divider.x1)),
            'background:' + info.divider.color
        ].join(';')) + '"></span>'
        : '';
    return dividerHtml + badgeHtml + (snapshot ? geneoExportChartRows(info.chartRows) : info.chartRows).map(row =>
    {
        const left = row.x - node.x - (row.align === 'center' ? row.available / 2 : row.align === 'right' ? row.available : 0);
        const style = [
            'left:calc(' + geneoChartCardOffset(left) + ' - var(--geneo-chart-border-offset))',
            'top:calc(' + geneoChartCardOffset(row.y - node.y - row.height / 2) + ' - var(--geneo-chart-border-offset))',
            'width:' + row.available + 'px', 'height:' + row.height + 'px',
            'font-size:' + row.size + 'px', 'font-weight:' + row.weight,
            'line-height:' + row.height + 'px', 'text-align:' + row.align, 'color:' + row.color
        ].join(';');
        return '<span class="geneo-chart-text-row" style="' + escapeHtml(style) + '">' + escapeHtml(row.text) + '</span>';
    }).join('');
}

function geneoChartNativeAvatarStyle(info, node)
{
    const corners = Array.isArray(info.avatarCorners)
        ? info.avatarCorners.map(r => r + 'px').join(' ')
        : (info.avatarRadius ?? 7) + 'px';
    return {
        'photo-x': geneoChartCardOffset(info.avatarX - node.x),
        'photo-y': geneoChartCardOffset(info.avatarY - node.y),
        'photo-size': info.avatarSize + 'px',
        'photo-height': (info.avatarHeight || info.avatarSize) + 'px',
        'photo-radius': corners,
        'initials-size': info.initialsSize + 'px'
    };
}

function geneoSyncChartNativeCard(card, node, scene, metrics)
{
    const content = card.querySelector('.geneo-chart-card-content');
    if (!node || !content) return;
    const cached = scene.cardPaintCache?.get(node.id);
    const key = [metrics.key, node.x, node.y, node.width, node.height].join('|');
    if (card.geneoChartNativeKey === key && card.geneoChartNativeDescriptor === cached) return;
    const info = cached?.personInfo?.chartRows ? cached.personInfo
        : geneoCardPaintDescriptor(node, scene.personById?.get(node.personId), scene.diagram, true, metrics.detail, metrics).personInfo;
    if (!info?.chartRows) return;
    card.geneoChartNativeKey = key;
    card.geneoChartNativeDescriptor = cached;
    // Writing the same styles again restyles the canvas page, which is slow while dragging (#920).
    const styles = { action: metrics.actions + 'px', icon: metrics.icon + 'px', ...geneoChartNativeAvatarStyle(info, node) };
    const rowsMarkup = geneoChartNativeRows(info, node);
    const applied = JSON.stringify([styles, rowsMarkup, info.showPhoto, info.initials, metrics.hideActions, metrics.actionsVisible]);
    if (content.geneoChartNativeApplied === applied) return;
    content.geneoChartNativeApplied = applied;
    if (metrics.hideActions && document.activeElement?.closest?.('.geneo-person-edit-action, .geneo-person-add-relative, .geneo-avatar-action')
        && card.contains(document.activeElement)) card.focus({ preventScroll: true });
    card.toggleAttribute('data-geneo-chart-hide-actions', metrics.hideActions);
    card.toggleAttribute('data-geneo-chart-actions-visible', metrics.actionsVisible);
    for (const [name, value] of Object.entries(styles))
        card.style.setProperty('--geneo-chart-' + name + (name === 'action' || name === 'icon' ? '-size' : ''), String(value));
    // Initial markup uses local properties for snapshots; remove them so that
    // the mounted card inherits the updated descriptor.
    for (const name of Object.keys(geneoChartNativeAvatarStyle(info, node)))
        content.style.removeProperty('--geneo-chart-' + name);
    const avatar = content.querySelector('.geneo-person-avatar');
    if (avatar)
    {
        avatar.hidden = !info.showPhoto;
        const initials = avatar.querySelector('.person-avatar-initials');
        if (initials) initials.textContent = info.initials;
    }
    const rows = content.querySelector('.geneo-chart-rows');
    if (rows) rows.innerHTML = rowsMarkup;
}

function renderGeneographPersonNode(
    node, snapshot = false
)
{
    const model =
        geneoPersonCardViewModel(
            node
        );

    const person =
        model.person;

    if (!person) return '';

    const identityTitle =
        model.maidenName
            ? `${
                model.displayName
            } (${model.maidenName})`
            : model.displayName;

    const chartInfo = geneoIsChartLayoutStyle(model.settings.style)
        ? geneoCardPaintDescriptor(node, person, selectedGeneographDiagram(), false, 'full').personInfo : null;
    const avatarModel = geneoPersonAvatarModel(person);
    if (chartInfo) avatarModel.names.initials = chartInfo.initials;
    const avatar = model.showPhoto
        ? renderPersonAvatar(avatarModel, 'geneo-person-avatar', {
            deferThumbnail: !snapshot,
            overlayHtml: renderGeneographAvatarAction(node, person)
        })
        : '';

    if (chartInfo?.chartRows)
    {
        const style = Object.entries(geneoChartNativeAvatarStyle(chartInfo, node))
            .map(([key, value]) => '--geneo-chart-' + key + ':' + value).join(';');
        return '<div class="geneo-person-node-content geneo-chart-card-content" style="' + escapeHtml(style) + '">'
            + avatar + '<div class="geneo-chart-rows" aria-hidden="true">' + geneoChartNativeRows(chartInfo, node, snapshot) + '</div></div>';
    }

    const names = geneoPersonDisplayNames(person);
    const given = names.first || model.displayName;
    const compactName = names.first && names.last ? names.first + ' ' + Array.from(names.last)[0] + '.' : given;
    const years = model.settings.fields.dates ? [geneoPersonCardVitalDateLabel(person.birth, 'years'),
        person.livingStatus === 'Deceased' ? geneoPersonCardVitalDateLabel(person.death, 'years') : ''].filter(Boolean).join(' – ') : '';
    const compactStyle = model.settings.style !== 'standard';

    const compactLife =
        [
            model.lifeSpan,
            ...(['chart', 'compact', 'portrait'].includes(model.settings.style) ? [] : [model.displayStatusLabel])
        ]
            .filter(Boolean)
            .join(' · ');

    const statusContent =
        model.displayStatus
            ? `
            <span
              class="
                geneo-person-status
                status-dot
                ${statusDotClass(
                    model.displayStatus
                )}
              ">
              ${escapeHtml(
                    model.displayStatusLabel
                )}
            </span>
          `
            : '';

    const lifeContent =
        compactStyle
            ? compactLife
                ? `
              <span class="geneo-person-life-summary" title="${escapeHtml(model.settings.style === 'portrait' ? model.portraitLifeSpan : compactLife)}">
                ${escapeHtml(model.settings.style === 'portrait'
                    ? model.portraitLifeSpan : compactLife)}
              </span>
            `
                : ''
            : `
            ${
                model.structuredLife
                    ? `
                  <div
                    class="geneo-person-life-events">
                    ${renderGeneographPersonLifeEvent(
                        i18nT('people:common.birth'),
                        model.birthEvent,
                        model.settings.style === 'standard'
                            ? geneoText('card.bornShort')
                            : ''
                    )}

                    ${renderGeneographPersonLifeEvent(
                        i18nT('people:common.death'),
                        model.deathEvent,
                        model.settings.style === 'standard'
                            ? geneoText('card.diedShort')
                            : ''
                    )}
                  </div>
                `
                    : model.lifeSpan
                        ? `
                    <span
                      class="geneo-person-life-span"
                      title="${escapeHtml(
                            model.lifeSpan
                        )}">
                      ${escapeHtml(
                            model.lifeSpan
                        )}
                    </span>
                  `
                        : ''
            }

            ${statusContent}
          `;

    return `
        <div
          class="
            geneo-person-node-content
            ${
                model.showPhoto
                    ? ''
                    : 'no-photo'
            }
          ">
          ${avatar}

          <div
            class="geneo-person-identity-block">
            <span
              class="geneo-person-name-wrap"
              title="${escapeHtml(
                    identityTitle
                )}">
              <strong
                class="geneo-person-name">
                ${escapeHtml(
                    model.displayName
                )}
              </strong>
              <strong class="geneo-semantic-name geneo-semantic-short-name">${escapeHtml(compactName)}</strong>
              <strong class="geneo-semantic-name geneo-semantic-given-name">${escapeHtml(given)}</strong>

              ${
                    model.maidenName
                        ? `
                    <span
                      class="geneo-person-maiden"
                      title="${escapeHtml(
                            geneoText('card.maidenSurname', { name: model.maidenName })
                        )}">
                      (${escapeHtml(
                            model.maidenName
                        )})
                    </span>
                  `
                        : ''
                }
            </span>
            ${years ? `<span class="geneo-semantic-years">${escapeHtml(years)}</span>` : ''}
          </div>

          ${
                lifeContent
                    ? `
                <div
                  class="geneo-person-life">
                  ${lifeContent}
                </div>
              `
                    : ''
            }

        </div>
      `;
}

function geneoRoundedPolygonPath(points, radius = 0)
{
    if (!Array.isArray(points) || points.length < 3) return '';
    const corners = points.map((point, index) =>
    {
        const previous = points[(index - 1 + points.length) % points.length];
        const next = points[(index + 1) % points.length];
        const previousLength = Math.hypot(previous.x - point.x, previous.y - point.y);
        const nextLength = Math.hypot(next.x - point.x, next.y - point.y);
        const distance = Math.max(0, Math.min(radius, previousLength / 2, nextLength / 2));
        const toward = (target, length) => ({
            x: point.x + (target.x - point.x) * (length ? distance / length : 0),
            y: point.y + (target.y - point.y) * (length ? distance / length : 0)
        });
        return {
            point,
            incoming: toward(previous, previousLength),
            outgoing: toward(next, nextLength)
        };
    });
    const number = value => Number(value.toFixed(3));
    return corners.reduce((path, corner, index) =>
    {
        const incoming = `${number(corner.incoming.x)} ${number(corner.incoming.y)}`;
        const vertex = `${number(corner.point.x)} ${number(corner.point.y)}`;
        const outgoing = `${number(corner.outgoing.x)} ${number(corner.outgoing.y)}`;
        return `${path}${index ? ' L' : 'M'} ${incoming} Q ${vertex} ${outgoing}`;
    }, '') + ' Z';
}

function renderGeneographShapeContent(node)
{
    const kind = normalizeGeneographShapeKind(node?.shapeKind);
    const width = Math.max(1, geneoNumber(node?.width, 100));
    const height = Math.max(1, geneoNumber(node?.height, 100));
    const inset = 1;
    const radius = Math.min(
        Math.round(geneoNumber(node?.appearance?.cornerRadius, 8, 0, 32)),
        Math.max(0, Math.min(width, height) / 2 - inset)
    );
    const polygonPoints = {
        diamond: [
            { x: width / 2, y: inset },
            { x: width - inset, y: height / 2 },
            { x: width / 2, y: height - inset },
            { x: inset, y: height / 2 }
        ],
        triangle: [
            { x: width / 2, y: inset },
            { x: width - inset, y: height - inset },
            { x: inset, y: height - inset }
        ],
        hexagon: [
            { x: width * .25, y: inset },
            { x: width * .75, y: inset },
            { x: width - inset, y: height / 2 },
            { x: width * .75, y: height - inset },
            { x: width * .25, y: height - inset },
            { x: inset, y: height / 2 }
        ]
    };
    const geometry = kind === 'rectangle'
        ? `<rect x="${inset}" y="${inset}" width="${Math.max(0, width - inset * 2)}" height="${Math.max(0, height - inset * 2)}" rx="${radius}" ry="${radius}"></rect>`
        : kind === 'ellipse'
            ? `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${Math.max(0, width / 2 - inset)}" ry="${Math.max(0, height / 2 - inset)}"></ellipse>`
            : `<path d="${geneoRoundedPolygonPath(polygonPoints[kind], radius)}"></path>`;
    return `<svg class="geneo-shape-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g vector-effect="non-scaling-stroke">${geometry}</g></svg>`;
}

// A page border cannot follow every line style, so a dashed outline is drawn over the item's edge.
function renderGeneoNodeOutline(node)
{
    const { width, height } = node;
    const radius = Math.min(geneoNodeCornerRadius(node), width / 2, height / 2);
    return `<svg class="geneo-node-outline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}"></rect></svg>`;
}

function geneoDrawingPath(points, width = 1, height = 1)
{
    const resolved = normalizeGeneographDrawingPoints(points).map(point => ({
        x: point.x * width,
        y: point.y * height
    }));
    if (resolved.length < 2) return '';
    const number = value => Number(value.toFixed(3));
    let path = `M ${number(resolved[0].x)} ${number(resolved[0].y)}`;
    for (let index = 1; index < resolved.length - 1; index += 1)
    {
        const point = resolved[index];
        const next = resolved[index + 1];
        path += ` Q ${number(point.x)} ${number(point.y)} ${number((point.x + next.x) / 2)} ${number((point.y + next.y) / 2)}`;
    }
    const last = resolved.at(-1);
    return `${path} L ${number(last.x)} ${number(last.y)}`;
}

function renderGeneographDrawingContent(node)
{
    const width = Math.max(1, geneoNumber(node?.width, 1));
    const height = Math.max(1, geneoNumber(node?.height, 1));
    const path = geneoDrawingPath(node?.points, width, height);
    return `<svg class="geneo-drawing-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="geneo-drawing-line" d="${path}"></path><path class="geneo-drawing-hit" d="${path}"></path></svg>`;
}

function renderGeneographPlaceContent(node)
{
    const resolved = resolveGeneographPlace(node);
    return `<div class="geneo-place-node-content" title="${escapeHtml(resolved.displayName)}">${node.appearance.showIcon === false ? '' : `<span class="geneo-place-node-icon" aria-hidden="true">${icon.mapPin}</span>`}<span class="geneo-place-node-name">${escapeHtml(resolved.displayName)}</span></div>`;
}

function renderGeneographNodeContent(
    node,
    snapshot = false
)
{
    const editing =
        !snapshot && state.geneoInlineEditNodeId
          === node.id;

    if (node.type === 'person')
    {
        return (
            renderGeneographPersonNode(
                node, snapshot
            )
        );
    }

    if (node.type === 'image')
    {
        const source =
            resolveGeneographImageSource(
                node
            );
        const editingCrop = !snapshot && geneoImageCropRuntime?.nodeId === node.id
            && geneoImageCropRuntime.boardId === selectedGeneographBoard()?.id;
        const crop = editingCrop ? geneoImageCropRuntime.draft : node.imageCrop;
        const cropStyle = crop && source.width > 0 && source.height > 0
            ? geneoImageCropStyle(node, source, crop) : '';

        const layerName =
            geneoNodeTitle(node);

        return `
          <div
            class="geneo-image-node-media ${cropStyle ? 'has-crop' : ''}"
            style="${cropStyle ? `${cropStyle};` : ''}--geneo-image-opacity: ${geneoNumber(node.appearance?.imageOpacity, 100, 0, 100) / 100};">
            ${
                source.available
                    ? renderPhotoThumbnail(
                        source.photo,
                        {
                            label:
                        layerName
                        }
                    ) + `<span class="geneo-image-missing-placeholder geneo-image-load-fallback">${icon.image}<small>${escapeHtml(geneoText('scene.imageUnavailable'))}</small></span>`
                    : `
                   <span
                     class="geneo-image-missing-placeholder">
                    ${icon.image}

                    <small>
                       ${escapeHtml(geneoText('scene.imageUnavailable'))}
                    </small>
                  </span>
                `
            }
          </div>

          <span
            class="geneo-image-layer-label"
            aria-hidden="true"
            title="${escapeHtml(
                layerName
            )}">
            ${escapeHtml(
                layerName
            )}
          </span>
        `;
    }

    if (node.type === 'shape')
    {
        return renderGeneographShapeContent(node);
    }

    if (node.type === 'place')
    {
        return renderGeneographPlaceContent(node);
    }

    if (node.type === 'drawing')
    {
        return renderGeneographDrawingContent(node);
    }

    if (
        isGeneographRichTextNode(
            node
        )
    )
    {
        if (editing)
        {
            return `
            <div
              class="
                geneo-rich-text-editor-shell
                geneo-rich-text-editor-${escapeHtml(
                    node.type
                )}
              "
              data-geneo-rich-text-editor-shell>

              <div
                class="geneo-rich-text-editor-host"
                data-geneo-rich-text-editor>
              </div>

              <textarea
                class="geneo-rich-text-fallback"
                data-geneo-rich-text-fallback
                aria-label="${escapeHtml(
                    geneoText(node.type === 'sticky'
                        ? 'scene.stickyContent'
                        : 'scene.textContent')
                )}"
                hidden>${escapeHtml(
                    node.text || ''
                )}</textarea>
            </div>
          `;
        }

        return `
          <div
            class="
              geneo-rich-text-copy
              geneo-${escapeHtml(
                    node.type
                )}-copy
              ${geneoHasFormattedText(node) ? '' : 'is-plain'}
            ">
            ${geneographRichTextDisplayHtml(
                node
            )}
          </div>
        `;
    }

    const panelTitle =
        String(
            node.title ?? ''
        ).trim();

    if (editing)
    {
        return `
          <input
            class="geneo-inline-editor"
            data-geneo-inline-input
            maxlength="160"
            value="${escapeHtml(
                geneoNodeFieldDisplayValue(node, 'title').trim()
            )}">
        `;
    }

    return panelTitle
        ? `
          <span
            class="geneo-panel-title">
            ${escapeHtml(
                geneoBoardSampleText('nodes', node, 'title', panelTitle)
            )}
          </span>
        `
        : '';
}

function renderGeneographPorts(
    node
)
{
    if (node?.type === 'drawing') return '';
    if (
        isGeneographRichTextNode(
            node
        )
        && state.geneoInlineEditNodeId
          === node.id
    )
    {
        return '';
    }

    return [
        'top',
        'right',
        'bottom',
        'left'
    ]
        .map(port => `
          <button
            class="
              geneo-port
              ${
                    state
                        .geneoConnectionDraft
                        ?.nodeId === node.id
                && state
                    .geneoConnectionDraft
                    ?.port === port
                        ? 'active'
                        : ''
                }
            "
            type="button"
            data-geneo-port="${port}"
            data-geneo-port-node="${escapeHtml(
                node.id
            )}"
            aria-label="${escapeHtml(geneoText('ports.' + port))}">
          </button>
        `)
        .join('');
}

function renderGeneographResizeHandles(
    node
)
{
    if (
        selectedGeneographNodes().length
          !== 1
        || selectedGeneographConnections()
            .length
        || state.selectedGeneoNodeId
          !== node.id
        || geneoNodeEffectiveLocked(node)
        || (
            isGeneographRichTextNode(
                node
            )
          && state.geneoInlineEditNodeId
            === node.id
        )
    )
    {
        return '';
    }

    const handles = [
        'nw',
        'ne',
        'se',
        'sw',
        'n',
        'e',
        's',
        'w'
    ];

    return handles
        .map(handle => `
          <button
            class="
              ${
                    handle.length === 1
                        ? 'geneo-resize-edge'
                        : 'geneo-resize-handle'
                }
              ${handle}
            "
            type="button"
            data-geneo-resize="${handle}"
            data-geneo-node="${escapeHtml(
                node.id
            )}"
            aria-label="${escapeHtml(
                geneoText('resize.' + handle, { name: geneoNodeTitle(node) })
            )}">
            ${handle.length === 1 ? '<span aria-hidden="true"></span><span aria-hidden="true"></span>' : ''}
          </button>
        `)
        .join('');
}

function geneoOrderedBoardNodes(nodes)
{
    const rank = node => (node.type === 'panel' ? -1000 : 0) + node.order;
    return nodes.slice().sort((first, second) => rank(first) - rank(second));
}

function geneoObjectPaintOrder(node)
{
    if (state.geneoInlineEditNodeId === node.id || geneoImageCropRuntime?.nodeId === node.id) return 1000;
    return node.type === 'panel' ? Math.max(1, Math.min(10, node.order)) : 20 + node.order;
}

// Objects that a line covers when they are on a lower layer. Cards always cover the lines behind them.
const GENEO_LINE_BACKDROP_TYPES = ['shape', 'text', 'sticky', 'image', 'drawing'];

function geneoPaintPositions(diagram)
{
    return new Map(geneoOrderedBoardNodes(diagram.nodes).map((node, index) => [node.id, index]));
}

// Lines are painted under every object except panels, but a line has the layer of the card
// it is listed under in Board items, so it covers the backdrops on lower layers (#1090).
// Maps each such line to the position of the highest backdrop it covers: it is painted
// right after that object. The canvas, clicks, exports and previews all read this order.
function geneoRaisedLines(diagram, positions = geneoPaintPositions(diagram))
{
    const raised = new Map();
    const backdrops = diagram.nodes.filter(node => GENEO_LINE_BACKDROP_TYPES.includes(node.type))
        .map(node => positions.get(node.id)).sort((first, second) => first - second);
    if (!backdrops.length || !diagram.connections.length) return raised;
    const indexes = {
        nodes: new Map(diagram.nodes.map(node => [node.id, node])),
        families: new Map(diagram.families.map(family => [family.id, family])),
        personNodes: new Map()
    };
    for (const node of diagram.nodes)
        if (node.type === 'person' && !indexes.personNodes.has(node.personId)) indexes.personNodes.set(node.personId, node);
    for (const connection of diagram.connections)
    {
        const owner = indexes.nodes.get(geneoSidebarConnectionOwner(connection, diagram, indexes));
        if (!owner || owner.type === 'panel') continue;
        const layer = positions.get(owner.id);
        let low = 0, high = backdrops.length;
        while (low < high)
        {
            const middle = (low + high) >> 1;
            if (backdrops[middle] < layer) low = middle + 1;
            else high = middle;
        }
        if (low) raised.set(connection.id, backdrops[low - 1]);
    }
    return raised;
}

// The position a line is painted after, or -1 under all objects. A shared family line
// stays as low as its lowest branch.
function geneoLinePosition(raised, entry)
{
    if (!raised?.size) return -1;
    return entry.busIds ? Math.min(...entry.busIds.map(id => raised.get(id) ?? -1)) : raised.get(entry.key) ?? -1;
}

// Objects ({ node }) and lines ({ entry }) in the order the canvas paints them.
function geneoPaintSequence(diagram, nodes, entries)
{
    const positions = geneoPaintPositions(diagram);
    const raised = geneoRaisedLines(diagram, positions);
    const lines = entries.map(entry => ({ entry, position: geneoLinePosition(raised, entry) }))
        .sort((first, second) => first.position - second.position);
    const ordered = geneoOrderedBoardNodes(nodes);
    const sequence = ordered.filter(node => node.type === 'panel').map(node => ({ node }));
    let next = 0;
    const addLinesBelow = position =>
    {
        while (next < lines.length && lines[next].position < position) sequence.push({ entry: lines[next++].entry });
    };
    for (const node of ordered)
    {
        if (node.type === 'panel') continue;
        addLinesBelow(positions.get(node.id));
        sequence.push({ node });
    }
    addLinesBelow(Infinity);
    return sequence;
}

function renderGeneographObject(node, { snapshot = false } = {})
{
    const canonicalDiagram = selectedGeneographDiagram();
    const presentation = !snapshot && typeof geneoPaintPresentationFor === 'function'
        ? geneoPaintPresentationFor(canonicalDiagram) : null;
    const diagram = presentation?.diagram || canonicalDiagram;
    node = presentation?.nodes.get(node.id) || node;
    if (
        !geneoNodeEffectiveVisible(node)
    )
    {
        return '';
    }

    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'objectsRecreated', 1, true);
    const appearance =
        node.appearance || {};

    const richEditing =
        isGeneographRichTextNode(
            node
        )
        && state.geneoInlineEditNodeId
          === node.id;

    const personSettings =
        node.type === 'person'
            ? geneoPersonCardEffectiveSettings(
                node
            )
            : null;
    const boardPerson = node.type === 'person' ? getGeneographPerson(node.personId) : null;
    const linkStatus = snapshot ? null : geneoNodeLinkStatus(node, diagram, boardPerson);
    const personCardCount = boardPerson ? geneoPersonOccurrenceCounts(selectedGeneographDiagram()).get(boardPerson.id) || 0 : 0;
    const highlight = geneoCanvasRuntime.objectHighlight || 'none';
    const dimmed = geneoCanvasObjectDimmed(node, boardPerson, highlight);
    const visibleAppearance =
        geneoResolveVisibleNodeAppearance(
            node,
            diagram
        );

    const genderColorClass =
        visibleAppearance.gender
            ? `geneo-person-gender-${
                visibleAppearance.gender
            }`
            : '';

    const visibleFill =
        visibleAppearance.fill;

    const visibleStroke =
        visibleAppearance.stroke;

    const visibleText =
        visibleAppearance.text;
    const avatarPaint = node.type === 'person' ? geneoPersonAvatarPaint(visibleAppearance, diagram) : null;
    const actionInks = avatarPaint ? geneoPersonActionInks(visibleAppearance, diagram) : null;

    const strokePattern =
        visibleAppearance.strokePattern || appearance.strokePattern || 'solid';
    const strokeWidth =
        visibleAppearance.strokeWidth ?? appearance.strokeWidth ?? GENEO_STROKE_WIDTH_MIN;

    const bounds =
        geneoCanvasRuntime.bounds
        || {
            left: 0,
            top: 0
        };

    const style = [
        `left:${node.x - bounds.left}px`,
        `top:${node.y - bounds.top}px`,
        `width:${node.width}px`,
        `height:${node.height}px`,
        `--geneo-node-bg:${geneoPaintCssColor(
            visibleFill
        )}`,
        `--geneo-node-gap-bg:${geneoPersonActionGapColor(visibleFill)}`,
        `--geneo-node-stroke:${geneoPaintCssColor(
            visibleStroke
        )}`,
        `--geneo-node-stroke-width:${strokeWidth}px`,
        `--geneo-node-stroke-style:${
            visibleStroke?.enabled
                ? 'solid'
                : 'none'
        }`,
        `--geneo-node-dash:${geneoStrokeDashArray(strokePattern, strokeWidth)}`,
        `--geneo-node-text:${geneoPaintCssColor(
            visibleText
        )}`,
        ...(avatarPaint ? [
            `--geneo-person-avatar-bg:${avatarPaint.fill}`,
            `--geneo-person-avatar-ink:${avatarPaint.ink}`,
            `--geneo-person-avatar-line:${avatarPaint.line}`,
            `--geneo-person-secondary-ink:${geneoPersonSecondaryInk(visibleAppearance, diagram, geneoIsChartLayoutStyle(personSettings?.style))}`,
            `--geneo-person-action-ink:${actionInks.normal}`,
            `--geneo-person-action-hover-ink:${actionInks.hover}`
        ] : []),
        `--geneo-node-radius:${
            geneoNodeCornerRadius(node)
        }px`,
        ...(['text', 'sticky', 'place'].includes(node.type)
            ? [`--geneo-node-font-size:${node.type === 'place'
                ? geneoPlaceCardLayout(node, resolveGeneographPlace(node).displayName).fontSize : appearance.fontSize}px`]
            : []),

        ...(
            personSettings
                ? geneoPersonCardCssVariables(
                    node,
                    personSettings
                )
                : []
        ),

        `z-index:${geneoObjectPaintOrder(node)}`
    ].join(';');

    return `
        <article
          class="
            geneo-node
            geneo-node-${node.type}
            ${geneoEffectiveNodeShadow(node, diagram, visibleFill) ? 'geneo-shadow-on' : 'geneo-shadow-off'}
            ${
                geneoSelectedNodeIdSet()
                    .has(node.id)
                    ? 'selected'
                    : ''
            }
            ${
                geneoNodeEffectiveLocked(
                    node
                )
                    ? 'locked'
                    : ''
            }
            ${
                richEditing
                    ? 'is-rich-editing'
                    : ''
            }
            ${
                node.type === 'sticky'
              && appearance.fill?.enabled
              && geneoNumber(
                  appearance.fill.opacity,
                  100,
                  0,
                  100
              ) > 0
                    ? 'has-paper-fill'
                    : ''
            }
            ${
                visibleStroke?.enabled
                    ? `stroke-${strokePattern}`
                    : 'stroke-none'
            }
            ${genderColorClass}
            ${dimmed ? 'geneo-object-dimmed' : ''}
          "
          style="${style}"
          data-geneo-node="${escapeHtml(
                node.id
            )}"
          ${node.type === 'shape' ? `data-geneo-shape-kind="${escapeHtml(normalizeGeneographShapeKind(node.shapeKind))}"` : ''}
          ${linkStatus ? `data-geneo-link-status="${linkStatus}"` : ''}
          ${
                personSettings
                    ? `
                data-geneo-person-card-style="${escapeHtml(
                    personSettings.style
                )}"
                data-geneo-person-card-align="${escapeHtml(
                    personSettings.alignment
                )}"
                data-geneo-person-card-name-align="${escapeHtml(
                    personSettings.nameAlignment
                )}"
                data-geneo-person-card-photo="${escapeHtml(
                    personSettings.photoSize
                )}"
                data-geneo-person-card-photo-align="${escapeHtml(
                    personSettings.photoAlignment
                )}"
                data-geneo-person-card-height-mode="${escapeHtml(
                    personSettings.heightMode
                )}"
              `
                    : ''
            }
          tabindex="0"
          aria-label="${escapeHtml(
                geneoNodeTitle(node)
            )}${linkStatus ? `, ${escapeHtml(geneoLinkStatusLabel(node, linkStatus))}` : ''}${boardPerson && personCardCount > 1 ? `, ${geneoText('card.occurrences', { count: personCardCount })}` : ''}">
          ${strokePattern === 'solid' || ['shape', 'drawing'].includes(node.type) ? '' : renderGeneoNodeOutline(node)}
          <div
            class="geneo-node-content">
            ${renderGeneographNodeContent(
                node,
                snapshot
            )}
          </div>

          ${!snapshot && node.type === 'image' && geneoImageCropRuntime?.nodeId === node.id
                && geneoImageCropRuntime.boardId === selectedGeneographBoard()?.id
                ? (() => { const source = resolveGeneographImageSource(node);
                    const crop = geneoImageCropRuntime.draft;
                    const cropStyle = geneoImageCropStyle(node, source, crop);
                    return `<div class="geneo-image-crop-preview" style="${cropStyle}" aria-hidden="true"><img src="${escapeHtml(source.photo.src || '')}" alt=""></div>
                    <div class="geneo-image-crop-bounds" style="${cropStyle}">
                      ${['nw', 'ne', 'se', 'sw']
                        .map(corner => `<button class="geneo-image-crop-handle ${corner}" type="button" data-geneo-image-crop-handle="${corner}" aria-label="${escapeHtml(geneoText('crop.resize.' + corner))}" title="${escapeHtml(geneoText('crop.resize.' + corner))}"></button>`).join('')}
                      ${['n', 'e', 's', 'w']
                        .map(edge => `<button class="geneo-image-crop-edge ${edge}" type="button" data-geneo-image-crop-handle="${edge}" aria-label="${escapeHtml(geneoText('crop.resize.' + edge))}" title="${escapeHtml(geneoText('crop.resize.' + edge))}"></button>`).join('')}
                    </div>
                    <div class="geneo-image-crop-toolbar" data-geneo-image-crop-toolbar>
                      <button type="button" data-geneo-image-crop-reset>${escapeHtml(geneoText('crop.reset'))}</button>
                      <button type="button" data-geneo-image-crop-fit>${escapeHtml(geneoText('crop.fit'))}</button>
                      <button type="button" data-geneo-image-crop-cancel>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                      <button type="button" data-geneo-image-crop-apply>${escapeHtml(geneoText('crop.apply'))}</button>
                    </div>`; })() : ''}

          ${
                node.type === 'person'
                    ? renderGeneographPersonAddRelativeAction(node)
                    : ''
            }

          ${
                node.type === 'person'
              && ['details', 'compact', 'chart', 'portrait'].includes(personSettings?.style)
                    ? renderGeneographPersonEditAction(node)
                    : ''
          }

          ${renderGeneographRichTextToolbar(
                node
            )}

          ${renderGeneographPorts(
                node
            )}

          ${renderGeneographResizeHandles(
                node
            )}
        </article>
      `;
}

// Node types, then connection kinds (from index 8); labels come from itemFilter.types.*.
const GENEO_ITEM_FILTER_TYPES = ['person', 'image', 'place', 'sticky', 'text', 'shape', 'drawing', 'panel',
    'family-partner', 'family-child', 'family-sibling', 'visual'];

function geneoItemFilterMatches(type, visible, selected)
{
    const filter = state.geneoItemFilter || { types: [], status: 'all' };
    return (!filter.types.length || filter.types.includes(type))
        && (filter.status !== 'hidden' || !visible)
        && (filter.status !== 'selected' || selected);
}

function renderGeneoItemFilterMenu()
{
    const filter = state.geneoItemFilter || { types: [], status: 'all' };
    return `<div class="geneo-item-filter-menu" data-geneo-item-filter-menu ${state.geneoItemFilterOpen ? '' : 'hidden'}>
        <div class="geneo-item-filter-heading">${escapeHtml(geneoText('itemFilter.itemType'))}</div>
        ${GENEO_ITEM_FILTER_TYPES.map((value, index) => `${index === 8 ? `<div class="geneo-item-filter-heading">${escapeHtml(geneoText('itemFilter.connections'))}</div>` : ''}
            <label><input type="checkbox" data-geneo-item-filter-type="${value}" ${filter.types.includes(value) ? 'checked' : ''}><span>${escapeHtml(geneoText('itemFilter.types.' + value))}</span></label>`).join('')}
        <div class="geneo-item-filter-heading">${escapeHtml(geneoText('itemFilter.showItems'))}</div>
        ${['all', 'hidden', 'selected']
            .map(value => `<label><input type="radio" name="geneoItemStatus" data-geneo-item-filter-status="${value}" ${filter.status === value ? 'checked' : ''}><span>${escapeHtml(geneoText('itemFilter.status.' + value))}</span></label>`).join('')}
        <button class="geneo-item-filter-clear" type="button" data-geneo-item-filter-clear>${escapeHtml(geneoText('itemFilter.clear'))}</button>
      </div>`;
}

const geneoConnectionDisclosureState = new Map();
const geneoConnectionDisclosureSelection = new Map();

function geneoSidebarConnectionOwner(connection, diagram, indexes = null)
{
    const reference = connection.kind === 'family-child' || connection.source?.connectionId && !connection.target?.connectionId
        ? connection.target : connection.source;
    if (reference?.connectionId)
    {
        const host = diagram.connections.find(item => item.id === reference.connectionId);
        return host ? geneoSidebarConnectionOwner(host, diagram, indexes) : '';
    }
    if (reference?.nodeId && (indexes ? indexes.nodes.has(reference.nodeId) : diagram.nodes.some(node => node.id === reference.nodeId))) return reference.nodeId;
    const familyId = reference?.familyId || connection.familyId;
    const family = indexes ? indexes.families.get(familyId) : diagram.families.find(item => item.id === familyId);
    for (const id of family?.partnerIds || [])
    {
        const node = indexes ? indexes.personNodes.get(id) : diagram.nodes.find(item => item.type === 'person' && item.personId === id);
        if (node) return node.id;
    }
    return '';
}

