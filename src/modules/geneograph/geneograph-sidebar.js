function renderGeneographEditorSidebar(board, { listOnly = false } = {})
{
    const diagram = board.diagram;
    const query = state.geneoLayerSearch.trim().toLowerCase();
    const tokens = personSearchTokens(state.geneoLayerSearch);
    const peopleById = new Map(diagram.people.map(person => [person.id, person]));
    const nodesById = new Map(diagram.nodes.map(node => [node.id, node]));
    const childrenByParent = new Map();
    const ownerIndexes = { nodes: nodesById, families: new Map(diagram.families.map(family => [family.id, family])), personNodes: new Map() };
    for (const node of diagram.nodes)
    {
        if (node.type === 'person' && !ownerIndexes.personNodes.has(node.personId)) ownerIndexes.personNodes.set(node.personId, node);
        if (!node.parentPanelId) continue;
        if (!childrenByParent.has(node.parentPanelId)) childrenByParent.set(node.parentPanelId, []);
        childrenByParent.get(node.parentPanelId).push(node);
    }
    const selectedIds = geneoSelectedNodeIdSet();
    const selectedConnectionIds = geneoSelectedConnectionIdSet();
    const matches = node => geneoItemFilterMatches(node.type, geneoNodeEffectiveVisible(node), selectedIds.has(node.id))
        && (!query || (node.type === 'person'
            ? personSearchMatches(tokens, personSearchHaystack(peopleById.get(node.personId),
                [geneoNodeTitle(node), node.type, geneoNodeTypeLabel(node.type), node.visible === false ? geneoText('sidebar.hidden') : '']))
            : `${geneoNodeTitle(node)} ${node.type} ${geneoNodeTypeLabel(node.type)} ${node.visible === false ? geneoText('sidebar.hidden') : ''}`.toLowerCase().includes(query)));
    const connections = diagram.connections.filter(connection =>
    {
        if (!geneoItemFilterMatches(connection.kind, geneoConnectionEffectiveVisible(connection), selectedConnectionIds.has(connection.id))) return false;
        if (!query) return true;
        const names = `${geneoConnectionLabel(connection)} ${geneoDefaultConnectionLabel(connection)} ${geneoConnectionKindLabel(connection)} ${connection.kind} ${connection.visible === false ? geneoText('sidebar.hidden') : ''}`;
        return names.toLowerCase().includes(query);
    });
    const filter = state.geneoItemFilter || { types: [], status: 'all' };
    const filterActive = filter.types.length || filter.status !== 'all';
    const ownedConnections = new Map();
    const orphanConnections = [];
    const visibleIds = new Set(diagram.nodes.filter(matches).map(node => node.id));
    connections.forEach(connection =>
    {
        const owner = geneoSidebarConnectionOwner(connection, diagram, ownerIndexes);
        if (!owner) { orphanConnections.push(connection); return; }
        if (!ownedConnections.has(owner)) ownedConnections.set(owner, []);
        ownedConnections.get(owner).push(connection);
        visibleIds.add(owner);
    });
    [...visibleIds].forEach(id =>
    {
        let node = nodesById.get(id);
        const seen = new Set();
        while (node?.parentPanelId && !seen.has(node.parentPanelId))
        { seen.add(node.parentPanelId); visibleIds.add(node.parentPanelId); node = nodesById.get(node.parentPanelId); }
    });
    const rootItems = diagram.nodes.filter(node => !node.parentPanelId && visibleIds.has(node.id)).sort((a, b) => b.order - a.order);
    // People who share a display name (often unnamed relatives known only by
    // surname) get a sex and life-dates hint so their rows can be told apart.
    const personTitleCounts = new Map();
    diagram.nodes.forEach(node =>
    {
        if (node.type !== 'person' || normalizeGeneographLayerName(node.name)) return;
        const title = geneoNodeTitle(node);
        personTitleCounts.set(title, (personTitleCounts.get(title) || 0) + 1);
    });
    const personHint = node =>
    {
        if (node.type !== 'person' || normalizeGeneographLayerName(node.name)
            || (personTitleCounts.get(geneoNodeTitle(node)) || 0) < 2) return '';
        const person = peopleById.get(node.personId);
        const sex = ['male', 'female'].includes(person?.gender) ? i18nT('people:common.' + person.gender) : '';
        const life = geneoPersonCardLifeSpan(person) || geneoLivingStatusLabel(person?.livingStatus);
        return [sex, life].filter(Boolean).join(' · ');
    };
    const row = (
        node,
        depth = 0
    ) =>
    {
        const displayName =
            geneoNodeTitle(node);
        const hint = personHint(node);

        const renaming =
            geneoLayerRenameMatches(
                'node',
                node.id
            );

        return `
          <div
            class="geneo-layer-row ${
                selectedIds.has(node.id)
                    ? 'selected'
                    : ''
            }"
            style="--layer-depth:${depth}"
            data-geneo-layer-type="${escapeHtml(node.type)}"
            data-geneo-layer="${
                escapeHtml(node.id)
            }"
            draggable="${!renaming && !geneoNodeEffectiveLocked(node)}"
            tabindex="${renaming ? -1 : 0}">
            <span class="geneo-layer-icon">
              ${geneoNodeIcon(node.type)}
            </span>

            ${
                hint
                    ? `<span class="geneo-layer-identity">${renderGeneographLayerNameCell('node', node.id, displayName)}<span class="geneo-layer-subtitle" title="${escapeHtml(hint)}">${escapeHtml(hint)}</span></span>`
                    : renderGeneographLayerNameCell(
                        'node',
                        node.id,
                        displayName
                    )
            }

            <span class="geneo-layer-actions">
              <button class="geneo-layer-toggle" type="button" data-geneo-locate-node="${escapeHtml(node.id)}" ${geneoNodeEffectiveVisible(node) ? '' : 'disabled'} aria-label="${escapeHtml(`${geneoText('sidebar.locateOnCanvas')}: ${displayName}`)}" title="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}">${icon.mapCenter}</button>

            <button
              class="geneo-layer-toggle"
              type="button"
              data-geneo-toggle-visible="${
                    escapeHtml(node.id)
                }"
              aria-label="${escapeHtml(`${geneoText(node.visible ? 'objectMenu.actions.hide' : 'objectMenu.actions.show')}: ${displayName}`)}">
              ${
                    node.visible
                        ? icon.eye
                        : icon.eyeOff
                }
            </button>

            <button
              class="geneo-layer-toggle"
              type="button"
              data-geneo-toggle-lock="${
                    escapeHtml(node.id)
                }"
              aria-label="${escapeHtml(`${geneoText(node.locked ? 'objectMenu.actions.unlock' : 'objectMenu.actions.lock')}: ${displayName}`)}">
              ${
                    node.locked
                        ? icon.lock
                        : icon.unlock
                }
            </button>
            </span>
          </div>
        `;
    };
    const connectionRow =
        (connection, depth = 1) =>
        {
            const displayName =
                geneoConnectionLabel(
                    connection
                );

            const renaming =
                geneoLayerRenameMatches(
                    'connection',
                    connection.id
                );

            return `
          <div
            class="geneo-layer-row ${
                selectedConnectionIds.has(
                    connection.id
                )
                    ? 'selected'
                    : ''
            }"
            style="--layer-depth:${depth}"
            draggable="false"
            data-geneo-layer-connection="${
                escapeHtml(connection.id)
            }"
            tabindex="${renaming ? -1 : 0}">
            <span class="geneo-layer-icon">
              ${icon.link}
            </span>

            <span class="geneo-layer-identity">
              ${renderGeneographLayerNameCell('connection', connection.id, displayName)}
              <span class="geneo-layer-subtitle" title="${escapeHtml(geneoDefaultConnectionLabel(connection))}">${escapeHtml(normalizeGeneographLayerName(connection.name) ? geneoDefaultConnectionLabel(connection) : geneoConnectionKindLabel(connection))}</span>
            </span>
            <span class="geneo-layer-paint-status" data-geneo-connection-paint-status ${connection.visible === false || geneoEffectiveConnectionStyle(connection).line.enabled ? 'hidden' : ''}>${escapeHtml(geneoText('sidebar.noStroke'))}</span>
            <span class="geneo-layer-actions">
              <button class="geneo-layer-toggle" type="button" data-geneo-locate-connection="${escapeHtml(connection.id)}" ${geneoConnectionEffectiveVisible(connection) ? '' : 'disabled'} aria-label="${escapeHtml(`${geneoText('sidebar.locateOnCanvas')}: ${displayName}`)}" title="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}">${icon.mapCenter}</button>
              <button class="geneo-layer-toggle" type="button" data-geneo-toggle-connection-visible="${escapeHtml(connection.id)}" aria-label="${escapeHtml(`${geneoText(connection.visible === false ? 'objectMenu.actions.show' : 'objectMenu.actions.hide')}: ${displayName}`)}" title="${escapeHtml(geneoText(connection.visible === false ? 'objectMenu.actions.show' : 'objectMenu.actions.hide'))}">${connection.visible === false ? icon.eyeOff : icon.eye}</button>
            </span>
          </div>
        `;
        };
    if (!geneoConnectionDisclosureState.has(board.id)) geneoConnectionDisclosureState.set(board.id, new Set());
    const expanded = geneoConnectionDisclosureState.get(board.id);
    const previousConnectionSelection = geneoConnectionDisclosureSelection.get(board.id) || new Set();
    geneoConnectionDisclosureSelection.set(board.id, new Set(selectedConnectionIds));
    connections.filter(connection => selectedConnectionIds.has(connection.id) && !previousConnectionSelection.has(connection.id)).forEach(connection =>
    {
        let owner = nodesById.get(geneoSidebarConnectionOwner(connection, diagram, ownerIndexes));
        const seen = new Set();
        while (owner && !seen.has(owner.id))
        {
            seen.add(owner.id);
            expanded.add(owner.id);
            if (owner.type === 'panel') state.geneoCollapsedPanels[owner.id] = false;
            owner = nodesById.get(owner.parentPanelId);
        }
    });
    const autoExpandConnections = (Boolean(query) || Boolean(filterActive)) && connections.length <= 80;
    const renderBlock = (node, depth = 0) =>
    {
        const children = (childrenByParent.get(node.id) || []).filter(child => visibleIds.has(child.id)).sort((a, b) => b.order - a.order);
        const links = ownedConnections.get(node.id) || [];
        const expandable = children.length || links.length;
        const collapsed = node.type === 'panel'
            ? (!query && !filterActive && Boolean(state.geneoCollapsedPanels[node.id]))
            : (!autoExpandConnections && !expanded.has(node.id));
        return `<div class="geneo-item-block" data-geneo-layer-block="${escapeHtml(node.id)}">${expandable ? `<div class="geneo-layer-panel-head" style="--layer-depth:${depth}"><button class="geneo-layer-disclosure" type="button" ${node.type === 'panel' ? 'data-geneo-collapse-panel' : 'data-geneo-collapse-connections'}="${escapeHtml(node.id)}" aria-label="${escapeHtml(geneoNodeTitle(node))}" aria-expanded="${!collapsed}">${icon.chevron}</button>${row(node, depth)}</div>` : row(node, depth)}${collapsed ? '' : children.map(child => renderBlock(child, depth + 1)).join('') + links.map(connection => connectionRow(connection, depth + 1)).join('')}</div>`;
    };
    const itemsMarkup = rootItems.map(node => renderBlock(node)).join('') + (orphanConnections.length ? `<div class="geneo-other-connections"><div class="geneo-context-heading">${escapeHtml(geneoText('sidebar.otherConnections'))}</div>${orphanConnections.map(connection => connectionRow(connection, 0)).join('')}</div>` : '');
    const listInnerMarkup = `${itemsMarkup}${!rootItems.length && !orphanConnections.length ? `<div class="geneo-item-empty">${escapeHtml(geneoText(diagram.nodes.length || diagram.connections.length ? 'sidebar.noMatchingItems' : 'sidebar.noItems'))}${(diagram.nodes.length || diagram.connections.length) && (query || filterActive) ? `<button type="button" data-geneo-item-filter-clear>${escapeHtml(geneoText('sidebar.clearSearchAndFilters'))}</button>` : ''}</div>` : ''}`;
    const existingList = listOnly ? sidebar.querySelector('.geneo-layer-list') : null;
    if (existingList)
    {
        existingList.innerHTML = listInnerMarkup;
        sidebar.querySelector('[data-geneo-item-filter-trigger]')?.classList?.toggle('active', Boolean(filterActive));
        return;
    }
    sidebar.innerHTML = `<nav class="geneo-sidebar geneo-board-panel" aria-label="${escapeHtml(geneoText('sidebar.boardNavigation'))}">
        <section class="geneo-sidebar-section navigation"><button class="geneo-skip-to-tools" type="button" data-geneo-skip-to-tools>${escapeHtml(geneoText('sidebar.skipToTools'))}</button><div class="side-section-title">${escapeHtml(i18nT('common:modules.navigation'))}</div><div class="side-nav">${renderGeneoAllBoardsNavigationButton({ editor: true })}</div></section>
        <section class="geneo-sidebar-section geneo-layers"><div class="side-section-title">${escapeHtml(geneoText('sidebar.boardItems'))}</div><div class="geneo-sidebar-section-body"><div class="geneo-layer-tools"><input class="geneo-object-search" id="geneoLayerSearch" type="search" aria-label="${escapeHtml(geneoText('sidebar.searchBoardItems'))}" placeholder="${escapeHtml(geneoText('sidebar.searchBoardItems'))}" value="${escapeHtml(state.geneoLayerSearch)}"><button class="geneo-item-filter-trigger ${filterActive ? 'active' : ''}" type="button" data-geneo-item-filter-trigger aria-label="${escapeHtml(geneoText('sidebar.filterItems'))}" title="${escapeHtml(geneoText('sidebar.filterItems'))}" aria-expanded="${Boolean(state.geneoItemFilterOpen)}" aria-controls="geneoItemFilterMenu">${icon.filter}</button><div id="geneoItemFilterMenu">${renderGeneoItemFilterMenu()}</div></div><div class="geneo-layer-list">${listInnerMarkup}</div></div></section>
      </nav>`;
}

function geneoConnectionEndpointNames(reference)
{
    return [...new Set(geneoConnectionReferenceNodes(reference)
        .map(node => geneoNodeTitle(node)))];
}

function geneoConnectionKindLabel(connection)
{
    const kind = ['family-partner', 'family-child', 'family-sibling'].includes(connection?.kind) ? connection.kind : 'visual';
    return geneoText('itemFilter.types.' + kind);
}

function geneoDefaultConnectionLabel(connection)
{
    const source = geneoConnectionEndpointNames(connection.source);
    const target = geneoConnectionEndpointNames(connection.target);
    if (!source.length || !target.length) return geneoConnectionKindLabel(connection);
    if (connection.kind === 'family-child')
        return geneoText('connections.childOfParents', { count: source.length, child: target.join(' & '), parents: source.join(' & ') });
    return `${source.join(' & ')} - ${target.join(' & ')}`;
}

function geneoConnectionLabel(
    connection
)
{
    return (
        normalizeGeneographLayerName(
            connection?.name
        )
        || geneoDefaultConnectionLabel(
            connection
        )
    );
}

function getGeneographRenameEntity(
    entityType,
    entityId
)
{
    if (entityType === 'node')
    {
        return getGeneographNode(entityId);
    }

    if (entityType === 'connection')
    {
        return getGeneographConnection(
            entityId
        );
    }

    return null;
}

function geneoRenameEntityDisplayName(
    entityType,
    entity
)
{
    return entityType === 'node'
        ? geneoNodeTitle(entity)
        : geneoConnectionLabel(entity);
}

function geneoLayerRenameMatches(
    entityType,
    entityId
)
{
    return Boolean(
        state.geneoLayerRename
        && state.geneoLayerRename.entityType
          === entityType
        && state.geneoLayerRename.entityId
          === entityId
    );
}

function renameGeneographEntity(
    entityType,
    entityId,
    value
)
{
    const entity =
        getGeneographRenameEntity(
            entityType,
            entityId
        );

    if (!entity) return false;

    // A linked sticky's name is its note title (#25).
    if (entityType === 'node' && geneoLinkedNote(entity))
    {
        const title = String(value ?? '').trim();
        return Boolean(title) && geneoEditLinkedNote(entity, { title });
    }

    const currentName =
        normalizeGeneographLayerName(
            entity.name
        );

    const nextName =
        normalizeGeneographLayerName(
            value
        );

    if (currentName === nextName)
    {
        return false;
    }

    geneoPushHistory();

    entity.name = nextName;

    touchGeneographBoard();

    return true;
}

function focusGeneographLayerRow(
    entityType,
    entityId
)
{
    const attribute =
        entityType === 'node'
            ? 'data-geneo-layer'
            : 'data-geneo-layer-connection';

    const selector =
        `[${attribute}="${
            CSS.escape(String(entityId))
        }"]`;

    sidebar
        .querySelector(selector)
        ?.focus({
            preventScroll: true
        });
}

function beginGeneographLayerRename(
    entityType,
    entityId
)
{
    const entity =
        getGeneographRenameEntity(
            entityType,
            entityId
        );

    if (!entity) return;

    if (entityType === 'node')
    {
        selectGeneographNode(entityId);
    }
    else
    {
        selectGeneographConnection(
            entityId
        );
    }

    const originalName =
        normalizeGeneographLayerName(
            entity.name
        );

    const initialDisplay =
        normalizeGeneographLayerName(
            geneoRenameEntityDisplayName(
                entityType,
                entity
            )
        );

    state.geneoLayerRename = {
        entityType,
        entityId,
        originalName,
        initialDisplay,
        draft: initialDisplay
    };

    renderGeneographEditorPreserveScroll();

    requestAnimationFrame(() =>
    {
        const input =
            sidebar.querySelector(
                '[data-geneo-layer-rename-input]'
            );

        if (!input) return;

        input.focus({
            preventScroll: true
        });

        input.select();
    });
}

function finishGeneographLayerRename({
    cancel = false,
    value = '',
    restoreFocus = true
} = {})
{
    const rename =
        state.geneoLayerRename;

    if (!rename) return;

    const {
        entityType,
        entityId,
        originalName,
        initialDisplay
    } = rename;

    state.geneoLayerRename = null;

    if (!cancel)
    {
        const submittedName =
            normalizeGeneographLayerName(
                value
            );

        /*
        * Pressing Enter without editing an
        * automatic fallback should not freeze
        * that fallback as a custom name.
        */
        const nextName =
            submittedName === initialDisplay
                ? originalName
                : submittedName;

        renameGeneographEntity(
            entityType,
            entityId,
            nextName
        );
    }

    renderGeneographEditorPreserveScroll();

    if (!restoreFocus) return;

    requestAnimationFrame(() =>
    {
        focusGeneographLayerRow(
            entityType,
            entityId
        );
    });
}

function renderGeneographLayerNameCell(
    entityType,
    entityId,
    displayName
)
{
    const localizedDisplayName = displayName;

    if (
        geneoLayerRenameMatches(
            entityType,
            entityId
        )
    )
    {
        return `
          <input
            class="geneo-layer-name-input"
            type="text"
            maxlength="${GENEO_LAYER_NAME_LIMIT}"
            value="${
                escapeHtml(
                    state.geneoLayerRename.draft
                )
            }"
            data-geneo-layer-rename-input
            data-geneo-rename-type="${
                escapeHtml(entityType)
            }"
            data-geneo-rename-id="${
                escapeHtml(entityId)
            }"
            data-user-content
            aria-label="${escapeHtml(geneoText(entityType === 'node' ? 'inspector.renameLayer' : 'sidebar.renameConnection'))}">
        `;
    }

    return `
        <span
          class="name"
          data-geneo-layer-rename-handle
          data-user-content
          title="${escapeHtml(localizedDisplayName)}">
          ${escapeHtml(localizedDisplayName)}
        </span>
      `;
}

function geneoRelationshipForFamily(family)
{
    return { relationship: family, central: false };
}

function geneoResolveBoardPersonPlace(value)
{
    const text = String(value?.text ?? value ?? '').trim();
    const projectId = selectedGeneographBoard()?.projectId || currentProjectId();
    const selected = text && (sampleData.places || []).find(place => place.id === value?.selectedPlaceId && place.projectId === projectId);
    const place = selected || (text ? findExactPlaceMatch(text, projectId) : null);
    return { placeId: place?.id || null, placeText: text, address: value?.address || '', created: false };
}

function geneoEffectiveShowRelationshipDates(connection, diagram = selectedGeneographDiagram())
{
    return connection?.showRelationshipDates ?? diagram?.connectionDefaults?.showRelationshipDates ?? false;
}

function geneoPartnerRelationshipDateLabel(connection)
{
    if (connection?.kind !== 'family-partner' || !geneoEffectiveShowRelationshipDates(connection)) return '';
    const family = getGeneographFamily(connection.familyId);
    const relationship = geneoRelationshipForFamily(family).relationship;
    return partnerRelationshipDateSummary(relationship).rangeLabel || '';
}

function renderGeneographRelationshipDateLabel(connection, points)
{
    const label = geneoPartnerRelationshipDateLabel(connection);
    const midpoint = label ? geneoPolylineMidpoint(points) : null;
    if (!midpoint) return '';
    const width = Math.max(72, Math.min(260, label.length * 7 + 20));
    return `<g class="geneo-relationship-date" transform="translate(${midpoint.x} ${midpoint.y - 18})" aria-label="${escapeHtml(geneoText('connect.relationshipDate', { date: label }))}"><rect x="${-width / 2}" y="-13" width="${width}" height="24" rx="4"></rect><text text-anchor="middle" dominant-baseline="middle">${escapeHtml(label)}</text></g>`;
}

function geneoRgbToHsv({ r, g, b })
{
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const delta = maximum - minimum;
    let hue = 0;
    if (delta)
    {
        if (maximum === red) hue = 60 * (((green - blue) / delta) % 6);
        else if (maximum === green) hue = 60 * ((blue - red) / delta + 2);
        else hue = 60 * ((red - green) / delta + 4);
    }
    if (hue < 0) hue += 360;
    return {
        h: hue,
        s: maximum ? delta / maximum * 100 : 0,
        v: maximum * 100
    };
}

function geneoHsvToHex({ h, s, v })
{
    const hue = ((geneoNumber(h, 0) % 360) + 360) % 360;
    const saturation = geneoNumber(s, 0, 0, 100) / 100;
    const value = geneoNumber(v, 0, 0, 100) / 100;
    const chroma = value * saturation;
    const x = chroma * (1 - Math.abs((hue / 60) % 2 - 1));
    const offset = value - chroma;
    let channels = [0, 0, 0];
    if (hue < 60) channels = [chroma, x, 0];
    else if (hue < 120) channels = [x, chroma, 0];
    else if (hue < 180) channels = [0, chroma, x];
    else if (hue < 240) channels = [0, x, chroma];
    else if (hue < 300) channels = [x, 0, chroma];
    else channels = [chroma, 0, x];
    return `#${channels.map(channel => Math.round((channel + offset) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function geneoPaintTargetKey(target)
{
    return target ? `${target.scope}:${target.id || 'canvas'}:${target.property}` : '';
}

function geneoBulkPaintScope(scope)
{
    return ['person-multi', 'node-multi', 'connection-multi'].includes(scope);
}

function geneoBulkPaintValue(target, item)
{
    return target.scope === 'connection-multi' ? geneoEffectiveConnectionStyle(item).line
        : target.scope === 'person-multi' ? geneoResolveVisibleNodeAppearance(item)[target.property]
            : geneoBulkNodeValue(item, target.property);
}

function geneoBulkPaintTarget(scope, property)
{
    const connections = scope === 'connection-multi';
    const items = connections ? selectedGeneographConnections() : selectedGeneographNodes();
    if (!items.length || (connections && property !== 'line')
        || (!connections && (!['fill', 'stroke', 'text'].includes(property)
            || items.some(node => scope === 'person-multi' ? node.type !== 'person'
                : !geneoBulkNodeSupports(node, property))))) return null;
    const subject = connections ? 'connection' : geneoPaintSubject(property, items.map(item => item.type));
    const target = { scope, id: '', property, items, subject, label: connections ? geneoText('sidebar.connectionColor') : geneoPaintSubjectLabel(subject),
        supportsOpacity: true, supportsNone: property !== 'text', resettable: false,
        defaultPaint: connections ? selectedGeneographDiagram().connectionDefaults.line
            : { color: '#FFFFFF', opacity: 100, enabled: true } };
    const values = items.map(item => geneoBulkPaintValue(target, item));
    const shared = field => values.every(value => value[field] === values[0][field]) ? values[0][field] : null;
    target.mixed = { color: shared('color') === null, opacity: shared('opacity') === null,
        enabled: shared('enabled') === null };
    target.paint = { color: shared('color') || target.defaultPaint.color,
        opacity: shared('opacity') ?? 100, enabled: shared('enabled') ?? true };
    return target;
}

function geneoApplyBulkPaintChanges(target, changes)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram) return;
    target.items.forEach(item =>
    {
        for (const [field, value] of Object.entries(changes))
        {
            if (target.scope !== 'connection-multi')
            {
                geneoUpdateBulkNodeAppearance(item, target.property, field, value, diagram);
                continue;
            }
            const line = { ...geneoEffectiveConnectionStyle(item).line, [field]: value };
            item.style ||= {};
            if (['color', 'opacity', 'enabled'].every(key => line[key] === diagram.connectionDefaults.line[key]))
                delete item.style.line;
            else item.style.line = line;
        }
    });
}

function geneoRestoreBulkPaintItems(interaction)
{
    interaction.beforeItems.forEach(({ id, appearance, style }) =>
    {
        if (appearance)
        {
            const node = getGeneographNode(id);
            if (node) node.appearance = structuredClone(appearance);
        }
        else
        {
            const connection = getGeneographConnection(id);
            if (connection) connection.style = structuredClone(style);
        }
    });
}

function resolveGeneoPaintTarget(reference)
{
    if (!reference) return null;
    const { scope, id = '', property } = reference;
    if (scope === 'draft-color')
    {
        const target = geneoPaintRuntime.draftTarget;
        return target?.id === id && property === 'color' ? target : null;
    }
    if (geneoBulkPaintScope(scope)) return geneoBulkPaintTarget(scope, property);
    if (scope === 'creation-tool' && ['drawing', 'shape'].includes(id) && ['fill', 'stroke'].includes(property))
    {
        const appearance = geneoCreationToolSettings(id).appearance;
        if (id === 'drawing' && property === 'fill') return null;
        const subject = geneoPaintSubject(property, [id]);
        return { scope, id, property, subject, label: geneoPaintSubjectLabel(subject), paint: appearance[property],
            supportsOpacity: true, supportsNone: true, resettable: false,
            defaultPaint: geneoNodeDefaults(id).appearance[property] };
    }
    if (scope === 'connection-default' && property === 'line')
    {
        const line = selectedGeneographDiagram()?.connectionDefaults?.line;
        if (!line) return null;
        return { scope, id, property, subject: 'connection', label: geneoText('sidebar.connectionColor'), paint: line,
            supportsOpacity: true, supportsNone: false, resettable: false,
            defaultPaint: geneoDefaultConnectionStyle().line };
    }
    if (scope === 'connection-tool' && property === 'line')
    {
        geneoPaintRuntime.toolPaint ||= { ...geneoConnectionToolStyle().line };
        return { scope, id, property, subject: 'connection', label: geneoText('sidebar.connectionColor'), paint: geneoPaintRuntime.toolPaint,
            supportsOpacity: true, supportsNone: false, resettable: false,
            defaultPaint: selectedGeneographDiagram().connectionDefaults.line };
    }
    if (scope === 'card-default')
    {
        const appearance = selectedGeneographDiagram()?.cardAppearanceDefaults?.[id];
        if (!appearance || !['fill', 'stroke', 'text'].includes(property)) return null;
        const subject = geneoPaintSubject(property, ['person']);
        return {
            scope, id, property, subject, label: geneoPaintSubjectLabel(subject),
            paint: appearance[property],
            supportsOpacity: true, supportsNone: property !== 'text', resettable: false,
            defaultPaint: geneoDefaultCardAppearances()[id][property]
        };
    }
    if (scope === 'canvas')
    {
        const canvas = selectedGeneographDiagram()?.canvas;
        if (!canvas || property !== 'background') return null;
        return {
            scope, id: selectedGeneographBoard()?.id || '', property,
            subject: 'background', label: geneoPaintSubjectLabel('background'), paint: canvas.backgroundPaint,
            supportsOpacity: false, supportsNone: false, resettable: false,
            defaultPaint: { color: geneoDefaultCanvasColor(), opacity: 100, enabled: true }
        };
    }
    if (scope === 'connection')
    {
        const connection = getGeneographConnection(id);
        if (!connection || property !== 'line') return null;
        return {
            scope, id, property, entity: connection,
            subject: 'connection', label: geneoText('sidebar.connectionColor'), paint: connection.style.line || { ...geneoEffectiveConnectionStyle(connection).line },
            supportsOpacity: true, supportsNone: true, resettable: true,
            defaultPaint: selectedGeneographDiagram().connectionDefaults.line
        };
    }
    if (scope !== 'node') return null;
    const node = getGeneographNode(id);
    if (!node || !['fill', 'stroke', 'text'].includes(property)) return null;
    const applicable =
        property === 'text'
            ? node.type !== 'image'
            : property !== 'fill' || node.type !== 'image';
    if (!applicable) return null;
    const defaults = geneoNodeDefaults(node.type).appearance;
    const subject = property === 'fill'
        ? node.type === 'text' ? 'background' : 'fill'
        : property === 'text'
            ? node.type === 'panel' ? 'titleText' : 'text'
            : geneoPaintSubject(property, [node.type]);
    const person = node.type === 'person';
    const inheritedPaint = person ? geneoPersonGenderAppearance(node)?.[property] : null;
    const effectivePaint = person ? geneoResolveVisibleNodeAppearance(node)?.[property] : null;
    const hasPaintOverride = person && node.appearance.paintOverrides?.[property] === true;
    return {
        scope, id, property, entity: node,
        subject,
        label: geneoPaintSubjectLabel(subject),
        // The inspector reads the same effective paint as the canvas.
        // Do not expose an inherited preset for mutation: edits must be
        // written as an individual node override instead.
        paint: person && !hasPaintOverride ? structuredClone(effectivePaint) : node.appearance[property],
        supportsOpacity: true,
        // An image also has a photo opacity, so its border opacity is spelled out.
        opacityLabel: node.type === 'image' ? geneoText('inspector.borderOpacity') : '',
        supportsNone: property !== 'text',
        resettable: property === 'text',
        defaultPaint: inheritedPaint || defaults[property]
    };
}

function geneoPaintReferenceFromElement(element)
{
    const host = element?.closest?.('[data-geneo-paint-scope]');
    if (!host) return null;
    return {
        scope: host.dataset.geneoPaintScope,
        id: host.dataset.geneoPaintId || '',
        property: host.dataset.geneoPaintProperty
    };
}

function geneoPaintDataAttributes(target)
{
    return `data-geneo-paint-scope="${escapeHtml(target.scope)}" data-geneo-paint-id="${escapeHtml(target.id || '')}" data-geneo-paint-property="${escapeHtml(target.property)}"`;
}

function geneoPaintSwatchStyle(paint)
{
    return `--geneo-paint-color:${normalizeGeneoHexColor(paint.color)};--geneo-paint-rendered:${geneoPaintCssColor({ ...paint, enabled: true })}`;
}

// Remove, restore and reset phrases are per subject so they can inflect.
function geneoPaintActionLabel(target, action)
{
    return target.subject
        ? geneoText(`paint.${action}Subject.${target.subject}`)
        : `${geneoText('paint.' + action)}: ${target.label}`;
}

function geneoPaintSwatchLabel(target, paint)
{
    return geneoText('paint.editColor', {
        label: target.label,
        value: paint.enabled
            ? geneoText('paint.colorValue', { color: paint.color, opacity: paint.opacity })
            : geneoText('sidebar.none')
    });
}

function renderGeneoOpacityRow(label, field)
{
    return `<div class="geneo-person-card-radius-row geneo-node-radius-row"><div class="geneo-field"><span class="geneo-setting-label">${escapeHtml(label)}</span><span class="geneo-selection-help">0–100%</span></div>${field}</div>`;
}

function renderGeneoPaintControl(reference)
{
    const target = resolveGeneoPaintTarget(reference);
    if (!target) return '';

    const paint = target.paint;
    const disabled = !paint.enabled;
    const opacityInput = `<input type="number" min="0" max="100" step="1" value="${paint.opacity}"
        data-geneo-paint-opacity-number ${disabled ? 'disabled' : ''}
        aria-label="${escapeHtml(target.opacityLabel || geneoText('paint.opacityOf', { label: target.label }))}">`;
    const opacityField = `<label class="geneo-paint-opacity-number">${opacityInput}<span aria-hidden="true">%</span></label>`;
    const inlineOpacity = target.supportsOpacity && !target.opacityLabel;

    const action = target.supportsNone
        ? `
          <button
            class="geneo-paint-action"
            type="button"
            data-geneo-paint-toggle
            aria-label="${escapeHtml(geneoPaintActionLabel(target, disabled ? 'restore' : 'remove'))}">
            ${escapeHtml(geneoText(disabled ? 'paint.restore' : 'paint.remove'))}
          </button>
        `
        : target.resettable
            ? `
            <button
              class="geneo-paint-action"
              type="button"
              data-geneo-paint-reset
              aria-label="${escapeHtml(geneoPaintActionLabel(target, 'reset'))}">
              ${escapeHtml(geneoText('paint.reset'))}
            </button>
          `
            : '';

    return `
        <div
          class="geneo-paint-row ${disabled ? 'is-none' : ''}"
          ${geneoPaintDataAttributes(target)}>

          <div class="geneo-paint-row-heading">
            <div class="geneo-paint-heading-copy">
              <span class="geneo-paint-label">
                ${escapeHtml(target.label)}
              </span>

              <span
                class="geneo-paint-state"
                data-geneo-paint-state
                ${disabled ? '' : 'hidden'}>
                ${escapeHtml(geneoText('sidebar.none'))}
              </span>
            </div>

            ${action}
          </div>

          <div class="geneo-paint-controls ${inlineOpacity ? '' : 'is-color-only'}">
            <button
              class="geneo-paint-swatch"
              type="button"
              data-geneo-paint-open
              style="${geneoPaintSwatchStyle(paint)}"
              aria-label="${escapeHtml(geneoPaintSwatchLabel(target, paint))}"
              aria-expanded="false"
              aria-controls="geneoPaintPopover"
              ${disabled ? 'disabled' : ''}>
              <span aria-hidden="true"></span>
            </button>

            <input
              class="geneo-paint-hex"
              type="text"
              value="${escapeHtml(paint.color)}"
              maxlength="7"
              spellcheck="false"
              autocomplete="off"
              data-geneo-paint-hex
              aria-label="${escapeHtml(geneoText('paint.hexColorOf', { label: target.label }))}"
              ${disabled ? 'disabled' : ''}>

            ${inlineOpacity ? opacityField : ''}
          </div>
          ${target.opacityLabel ? renderGeneoOpacityRow(target.opacityLabel, opacityField) : ''}
        </div>
      `;
}

function geneoCompositeRgb(foreground, background, alpha)
{
    const amount = geneoNumber(alpha, 1, 0, 1);
    return {
        r: Math.round(foreground.r * amount + background.r * (1 - amount)),
        g: Math.round(foreground.g * amount + background.g * (1 - amount)),
        b: Math.round(foreground.b * amount + background.b * (1 - amount))
    };
}

function geneoRelativeLuminance(rgb)
{
    const channel = value =>
    {
        const normalized = value / 255;
        return normalized <= .03928 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
    };
    return .2126 * channel(rgb.r) + .7152 * channel(rgb.g) + .0722 * channel(rgb.b);
}

function geneoContrastRatio(first, second)
{
    const light = Math.max(geneoRelativeLuminance(first), geneoRelativeLuminance(second));
    const dark = Math.min(geneoRelativeLuminance(first), geneoRelativeLuminance(second));
    return (light + .05) / (dark + .05);
}

function geneoRgbHex(rgb)
{
    return '#' + [rgb.r, rgb.g, rgb.b].map(value => value.toString(16).padStart(2, '0')).join('');
}

function geneoPersonEffectiveBackground(fill, diagram)
{
    const canvas = geneoHexToRgb(diagram?.canvas?.backgroundPaint?.color || geneoDefaultCanvasColor());
    return geneoRgbHex(fill?.enabled
        ? geneoCompositeRgb(geneoHexToRgb(fill.color), canvas, fill.opacity / 100)
        : canvas);
}

function geneoReadableInheritedText(text, fill, diagram)
{
    if (!text?.enabled) return text;
    const background = geneoPersonEffectiveBackground(fill, diagram);
    const composed = geneoCompositeRgb(geneoHexToRgb(text.color), geneoHexToRgb(background), text.opacity / 100);
    if (treePaletteContrast(geneoRgbHex(composed), background) >= 4.5) return text;
    return { ...text, color: treePaletteLabelInk(background).toUpperCase() };
}

function geneoPersonSecondaryInk(appearance, diagram, chart = false)
{
    const text = appearance.text;
    if (chart && appearance.inheritedText && text?.enabled && text.opacity === 100)
    {
        const background = geneoPersonEffectiveBackground(appearance.fill, diagram);
        return treeCardSecondaryInk(background, text.color);
    }
    return geneoPaintCssColor(text);
}

function geneoPersonActionInks(appearance, diagram)
{
    const background = geneoPersonEffectiveBackground(appearance.fill, diagram);
    const ink = treePaletteLabelInk(background);
    return { normal: ink, hover: ink };
}

function geneoPersonAvatarPaint(appearance, diagram)
{
    const background = geneoPersonEffectiveBackground(appearance.fill, diagram);
    const category = appearance.gender || 'neutral';
    const tones = geneoSharedPaletteTones(category);
    if (background.toLowerCase() === tones.detail.toLowerCase())
        return { fill: tones.avatar, ink: tones.ink };

    // Custom, disabled or translucent paints are not rewritten. Derive a
    // decorative tile from the actually visible background instead.
    const lab = treePaletteLab(background);
    const lightness = Math.max(0.12, Math.min(0.96, lab[0] + (lab[0] >= 0.58 ? -0.15 : 0.19)));
    const fill = treePaletteTone(lab, lightness, 1, 0.16);
    return { fill, ink: treePaletteLabelInk(fill) };
}

function geneoPersonGenderAppearance(
    node,
    diagram =
        selectedGeneographDiagram(),
    personOverride = undefined
)
{
    if (node?.type !== 'person')
    {
        return null;
    }

    const person = personOverride === undefined
        ? (
            diagram.people || []
        ).find(
            item =>
                item.id === node.personId
        ) : personOverride;

    const gender = diagram?.canvas?.colorPersonCardsByGender
        ? ['male', 'female'].includes(person?.gender) ? person.gender : 'unknown'
        : 'neutral';
    const appearance = diagram?.cardAppearanceDefaults?.[gender]
        || geneoDefaultCardAppearances()[gender];
    return { gender: gender === 'neutral' ? '' : gender, ...appearance };
}

function geneoCardAppearanceForNode(node, diagram = selectedGeneographDiagram(), personOverride = undefined)
{
    return geneoPersonGenderAppearance(node, diagram, personOverride);
}

function geneoResolveVisibleNodeAppearance(
    node,
    diagram =
        selectedGeneographDiagram(),
    personOverride = undefined
)
{
    const savedAppearance =
        node?.appearance || {};

    const genderAppearance =
        geneoPersonGenderAppearance(
            node,
            diagram,
            personOverride
        );

    if (!genderAppearance)
    {
        return {
            gender: '',
            fill:
            savedAppearance.fill,
            stroke:
            savedAppearance.stroke,
            text:
            savedAppearance.text,
            strokeWidth: savedAppearance.strokeWidth,
            strokePattern: savedAppearance.strokePattern
        };
    }

    const paintOverrides =
        savedAppearance.paintOverrides
        && typeof savedAppearance
            .paintOverrides === 'object'
            ? savedAppearance
                .paintOverrides
            : {};

    const resolvePaint =
        property =>
            paintOverrides[property]
          === true
                ? savedAppearance[property]
                : genderAppearance[property];

    const fill = resolvePaint('fill');
    const text = resolvePaint('text');
    const inheritedText = paintOverrides.text !== true && genderAppearance.paintOverrides?.text !== true;
    return {
        gender:
          genderAppearance.gender,

        fill,

        stroke:
          resolvePaint('stroke'),

        text: inheritedText ? geneoReadableInheritedText(text, fill, diagram) : text,
        inheritedText,
        strokeWidth: savedAppearance.styleOverrides?.strokeWidth
            ? savedAppearance.strokeWidth : genderAppearance.strokeWidth,
        strokePattern: savedAppearance.styleOverrides?.strokePattern
            ? savedAppearance.strokePattern : genderAppearance.strokePattern
    };
}

function geneoTextContrastRatio(
    node
)
{
    if (
        !node
        || node.type === 'image'
    )
    {
        return null;
    }

    const diagram =
        selectedGeneographDiagram();

    const canvasPaint =
        diagram?.canvas
            ?.backgroundPaint;

    const canvasRgb =
        geneoHexToRgb(
            canvasPaint?.color
          || '#0F1413'
        );

    const visibleAppearance =
        geneoResolveVisibleNodeAppearance(
            node,
            diagram
        );

    const fill =
        visibleAppearance.fill;

    const text =
        visibleAppearance.text;

    const background =
        fill?.enabled
            ? geneoCompositeRgb(
                geneoHexToRgb(
                    fill.color
                ),
                canvasRgb,
                fill.opacity / 100
            )
            : canvasRgb;

    const visibleText =
        geneoCompositeRgb(
            geneoHexToRgb(
                text.color
            ),
            background,
            text.opacity / 100
        );

    return geneoContrastRatio(
        visibleText,
        background
    );
}

function renderGeneoContrastWarning(node)
{
    const ratio = geneoTextContrastRatio(node);
    const warning = Number.isFinite(ratio) && ratio < 4.5;
    return `<p class="geneo-contrast-warning" data-geneo-contrast-warning ${warning ? '' : 'hidden'}>${icon.warning}<span><strong>${escapeHtml(geneoText('sidebar.lowTextContrast'))}</strong> <span data-geneo-contrast-ratio>(${Number.isFinite(ratio) ? ratio.toFixed(1) : '0.0'}:1).</span> ${escapeHtml(geneoText('sidebar.considerAClearerTextOrFill'))}</span></p>`;
}

function geneoPaintTargetMatches(element, target)
{
    const reference = geneoPaintReferenceFromElement(element);
    return geneoPaintTargetKey(reference) === geneoPaintTargetKey(target);
}

function geneoUpdatePersonPaintVariables(element, visible, diagram)
{
    const avatar = geneoPersonAvatarPaint(visible, diagram);
    element.style.setProperty('--geneo-person-avatar-bg', avatar.fill);
    element.style.setProperty('--geneo-person-avatar-ink', avatar.ink);
    element.style.setProperty('--geneo-person-secondary-ink', geneoPersonSecondaryInk(visible, diagram, geneoIsChartLayoutStyle(element.dataset.geneoPersonCardStyle)));
    const actionInks = geneoPersonActionInks(visible, diagram);
    element.style.setProperty('--geneo-person-action-ink', actionInks.normal);
    element.style.setProperty('--geneo-person-action-hover-ink', actionInks.hover);
}

function geneoApplyLiveNodePaint(node, element, diagram = selectedGeneographDiagram())
{
    if (!element || !node) return;
    const visible = geneoResolveVisibleNodeAppearance(node, diagram);
    const { fill, stroke, text } = visible;
    const style = element.style;
    const pattern = (visible.strokePattern || node.appearance.strokePattern) === 'dashed' ? 'dashed' : 'solid';
    style.setProperty('--geneo-node-bg', geneoPaintCssColor(fill));
    style.setProperty('--geneo-node-gap-bg', geneoPersonActionGapColor(fill));
    style.setProperty('--geneo-node-stroke', geneoPaintCssColor(stroke));
    style.setProperty('--geneo-node-stroke-style', stroke?.enabled ? pattern : 'none');
    style.setProperty('--geneo-node-stroke-width', `${visible.strokeWidth ?? node.appearance.strokeWidth}px`);
    style.setProperty('--geneo-node-text', geneoPaintCssColor(text));
    element.classList.toggle('stroke-solid', Boolean(stroke?.enabled) && pattern === 'solid');
    element.classList.toggle('stroke-dashed', Boolean(stroke?.enabled) && pattern === 'dashed');
    element.classList.toggle('stroke-none', !stroke?.enabled);
    const shadow = geneoEffectiveNodeShadow(node, diagram, fill);
    element.classList.toggle('geneo-shadow-on', Boolean(shadow));
    element.classList.toggle('geneo-shadow-off', !shadow);
    if (node.type === 'person') geneoUpdatePersonPaintVariables(element, visible, diagram);
    if (node.type === 'sticky') element.classList.toggle('has-paper-fill', Boolean(fill?.enabled && fill.opacity > 0));
}

function geneoInvalidateSceneNodePaint(nodeIds)
{
    const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
    if (!scene) return;
    const ids = (Array.isArray(nodeIds) ? nodeIds : [nodeIds]).filter(Boolean);
    if (!ids.length) return;
    for (const id of ids)
    {
        scene.cardPaintCache?.delete(id);
    }
    if (typeof GeneoPixiRenderer !== 'undefined')
    {
        GeneoPixiRenderer.markNodesDirty(scene, ids);
    }
    scene.objectGeometryRevision = (scene.objectGeometryRevision || 0) + 1;
    scene.lastPublishedSig = null;
    scene.lastCardsPlanKey = null;
    scene.frame?.request?.();
}

function applyGeneoPaintTargetToDom(reference, { invalidateScene = true } = {})
{
    const target = resolveGeneoPaintTarget(reference);
    if (!target) return;
    if (target.scope === 'card-default')
    {
        const personNodes = selectedGeneographDiagram()?.nodes.filter(node => node.type === 'person') || [];
        personNodes.forEach(node =>
        {
            const element = main.querySelector(`[data-geneo-node="${CSS.escape(node.id)}"]`);
            if (!element) return;
            const visible = geneoResolveVisibleNodeAppearance(node);
            element.style.setProperty('--geneo-node-bg', geneoPaintCssColor(visible.fill));
            element.style.setProperty('--geneo-node-gap-bg', geneoPersonActionGapColor(visible.fill));
            element.style.setProperty('--geneo-node-stroke', geneoPaintCssColor(visible.stroke));
            element.style.setProperty('--geneo-node-text', geneoPaintCssColor(visible.text));
            geneoUpdatePersonPaintVariables(element, visible, selectedGeneographDiagram());
            element.style.setProperty('--geneo-node-stroke-style', visible.stroke?.enabled ? visible.strokePattern : 'none');
            element.style.setProperty('--geneo-node-stroke-width', `${visible.strokeWidth}px`);
        });
        if (invalidateScene) geneoInvalidateSceneNodePaint(personNodes.map(node => node.id));
    }
    else if (target.scope === 'node')
    {
        const element = main.querySelector(`[data-geneo-node="${CSS.escape(target.id)}"]`);
        geneoApplyLiveNodePaint(target.entity, element);
        if (invalidateScene) geneoInvalidateSceneNodePaint([target.id]);
    }
    else if (target.scope === 'connection-default')
    {
        main.querySelectorAll('[data-geneo-connection-group]').forEach(group =>
        {
            const connection = getGeneographConnection(group.dataset.geneoConnectionGroup);
            if (!connection || connection.style?.line) return;
            const color = geneoPaintCssColor(target.paint);
            group.querySelector('.geneo-connection-line')?.setAttribute('stroke', color);
            group.querySelector('marker path')?.setAttribute('fill', color);
        });
        refreshGeneoConnectionToolUi();
    }
    else if (target.scope === 'connection')
    {
        const group = main.querySelector(`[data-geneo-connection-group="${CSS.escape(target.id)}"]`);
        group?.classList.toggle('no-stroke', !target.paint.enabled);
        group?.querySelector('.geneo-connection-line')?.setAttribute('stroke', geneoPaintCssColor(target.paint));
        group?.querySelector('marker path')?.setAttribute('fill', geneoPaintCssColor(target.paint));
        const status = sidebar.querySelector(`[data-geneo-layer-connection="${CSS.escape(target.id)}"] [data-geneo-connection-paint-status]`);
        if (status) status.hidden = target.paint.enabled;
    }
    else
    {
        main.querySelector('[data-geneo-canvas-viewport]')?.style.setProperty('--geneo-canvas-background', geneoPaintCssColor(target.paint));
        const diagram = selectedGeneographDiagram();
        const personIds = [];
        for (const node of diagram?.nodes || [])
        {
            if (node.type !== 'person') continue;
            personIds.push(node.id);
            const element = main.querySelector(`[data-geneo-node="${CSS.escape(node.id)}"]`);
            if (!element) continue;
            const visible = geneoResolveVisibleNodeAppearance(node, diagram);
            element.style.setProperty('--geneo-node-text', geneoPaintCssColor(visible.text));
            geneoUpdatePersonPaintVariables(element, visible, diagram);
        }
        if (invalidateScene) geneoInvalidateSceneNodePaint(personIds);
    }
}

function updateGeneoContrastWarning()
{
    const node = selectedGeneographNode();
    const warning = main.querySelector('[data-geneo-contrast-warning]');
    if (!warning || !node) return;
    const ratio = geneoTextContrastRatio(node);
    const visible = Number.isFinite(ratio) && ratio < 4.5;
    warning.hidden = !visible;
    const ratioCopy = warning.querySelector('[data-geneo-contrast-ratio]');
    if (ratioCopy) ratioCopy.textContent = `(${Number.isFinite(ratio) ? ratio.toFixed(1) : '0.0'}:1).`;
}

function refreshGeneoResolvedTextRows()
{
    const seen = new Set();
    for (const row of main.querySelectorAll('[data-geneo-paint-scope]'))
    {
        const reference = geneoPaintReferenceFromElement(row);
        if (reference?.property !== 'text' || !['node', 'person-multi', 'node-multi'].includes(reference.scope)) continue;
        if (reference.scope === 'node' && getGeneographNode(reference.id)?.type !== 'person') continue;
        const key = geneoPaintTargetKey(reference);
        if (seen.has(key)) continue;
        seen.add(key);
        syncGeneoPaintUi(reference, null, false);
    }
}

function syncGeneoPaintUi(reference, sourceInput = null, applyToDom = true)
{
    const target = resolveGeneoPaintTarget(reference);
    if (!target) return;
    if (target.scope === 'draft-color')
    {
        target.onChange(target.paint.color);
        syncGeneoPaintPopover(target, sourceInput);
        return;
    }
    if (geneoBulkPaintScope(target.scope))
    {
        main.querySelectorAll('[data-geneo-paint-scope]').forEach(row =>
        {
            if (!geneoPaintTargetMatches(row, target)) return;
            row.classList.toggle('is-none', target.paint.enabled === false && !target.mixed.enabled);
            const swatch = row.querySelector('[data-geneo-paint-open]');
            if (swatch)
            {
                swatch.classList.toggle('is-mixed', target.mixed.color);
                swatch.style.cssText = geneoPaintSwatchStyle(target.paint);
                swatch.title = target.mixed.color ? geneoText('sidebar.mixed') : target.paint.color;
                swatch.disabled = target.paint.enabled === false && !target.mixed.enabled;
            }
            const hex = row.querySelector('.geneo-paint-hex');
            if (hex)
            {
                if (hex !== sourceInput) hex.value = target.mixed.color ? '' : target.paint.color;
                hex.disabled = target.paint.enabled === false && !target.mixed.enabled;
            }
            const opacity = row.querySelector('.geneo-paint-opacity-number input');
            if (opacity)
            {
                if (opacity !== sourceInput) opacity.value = target.mixed.opacity ? '' : target.paint.opacity;
                opacity.disabled = target.paint.enabled === false && !target.mixed.enabled;
            }
            const state = row.querySelector('.geneo-paint-state');
            if (state) state.textContent = target.mixed.enabled ? geneoText('sidebar.mixed')
                : target.paint.enabled ? '' : geneoText('sidebar.none');
            const action = row.querySelector('.geneo-paint-action');
            if (action) action.textContent = geneoText(target.paint.enabled === false && !target.mixed.enabled ? 'paint.restore' : 'paint.remove');
        });
        if (applyToDom)
        {
            target.items.forEach(item => applyGeneoPaintTargetToDom({
                scope: target.scope === 'connection-multi' ? 'connection' : 'node', id: item.id,
                property: target.property
            }, { invalidateScene: false }));
            if (target.scope !== 'connection-multi')
            {
                geneoInvalidateSceneNodePaint(target.items.map(item => item.id));
            }
            if (target.property === 'fill') refreshGeneoResolvedTextRows();
        }
        syncGeneoPaintPopover(target, sourceInput);
        return;
    }
    if (target.scope === 'creation-tool')
    {
        refreshGeneoCreationToolUi(target.id);
        syncGeneoPaintPopover(target, sourceInput);
        return;
    }
    if (target.scope === 'connection-tool')
    {
        refreshGeneoConnectionToolUi();
        syncGeneoPaintPopover(target, sourceInput);
        return;
    }
    document.querySelectorAll('[data-geneo-paint-scope]').forEach(row =>
    {
        if (!geneoPaintTargetMatches(row, target)) return;
        row.classList.toggle('is-none', !target.paint.enabled);
        const stateLabel = row.querySelector('[data-geneo-paint-state]');
        if (stateLabel) stateLabel.hidden = target.paint.enabled;
        const swatch = row.querySelector('[data-geneo-paint-open]');

        if (swatch)
        {
            swatch.setAttribute(
                'style',
                geneoPaintSwatchStyle(target.paint)
            );

            swatch.setAttribute(
                'aria-label',
                geneoPaintSwatchLabel(target, target.paint)
            );

            swatch.disabled = !target.paint.enabled;

            if (!target.paint.enabled)
            {
                swatch.setAttribute('aria-expanded', 'false');
            }
        }

        const hex = row.querySelector('[data-geneo-paint-hex]');

        if (hex && hex !== sourceInput)
        {
            hex.value = target.paint.color;
        }

        if (hex)
        {
            hex.disabled = !target.paint.enabled;
        }

        const opacity = row.querySelector(
            '[data-geneo-paint-opacity-number]'
        );

        if (opacity && opacity !== sourceInput)
        {
            opacity.value = target.paint.opacity;
        }

        if (opacity)
        {
            opacity.disabled = !target.paint.enabled;
        }

        const toggle = row.querySelector('[data-geneo-paint-toggle]');

        if (toggle)
        {
            const isPopover = row.classList.contains(
                'geneo-paint-popover'
            );

            const action = target.paint.enabled ? 'remove' : 'restore';

            toggle.textContent = isPopover
                ? geneoPaintActionLabel(target, action)
                : geneoText('paint.' + action);

            toggle.setAttribute(
                'aria-label',
                geneoPaintActionLabel(target, action)
            );
        }
    });
    if (target.scope === 'node' && target.property === 'stroke')
    {
        const pattern = main.querySelector('[data-geneo-stroke-pattern="node"]');
        if (pattern) pattern.disabled = !target.paint.enabled;
    }
    if (target.scope === 'connection')
    {
        const pattern = main.querySelector('[data-geneo-connection-inspector-pattern]');
        if (pattern) pattern.disabled = !target.paint.enabled;
    }
    if (applyToDom)
    {
        applyGeneoPaintTargetToDom(target);
        if (target.property === 'fill' || target.scope === 'canvas') refreshGeneoResolvedTextRows();
        updateGeneoContrastWarning();
    }
    syncGeneoPaintPopover(target, sourceInput);
}

function geneoPaintOverrideState(
    target
)
{
    if (target?.scope === 'creation-tool') return geneoCreationToolSettings(target.id).appearance.paintOverrides?.[target.property] === true;
    if (target?.scope === 'canvas') return selectedGeneographDiagram()?.canvas?.backgroundOverride === true;
    if (target?.scope === 'card-default') return selectedGeneographDiagram()?.cardAppearanceDefaults?.[target.id]?.paintOverrides?.[target.property] === true;
    if (target?.scope === 'connection-default') return selectedGeneographDiagram()?.connectionDefaults?.lineOverride === true;
    if (target?.scope === 'connection-tool') return Boolean(geneoConnectionToolRuntime.overrides.line);
    if (target?.scope === 'connection') return Boolean(target.entity?.style?.line);
    if (
        target?.scope !== 'node'
        || ![
            'fill',
            'stroke',
            'text'
        ].includes(
            target.property
        )
    )
    {
        return false;
    }

    return target.entity
        .appearance
        ?.paintOverrides
        ?.[target.property]
        === true;
}

function setGeneoPaintOverrideState(
    target,
    overridden
)
{
    if (target?.scope === 'creation-tool')
    {
        const appearance = geneoCreationToolSettings(target.id).appearance;
        appearance.paintOverrides ||= { fill: false, stroke: false, text: false };
        appearance.paintOverrides[target.property] = Boolean(overridden);
        return true;
    }
    if (target?.scope === 'canvas')
    {
        selectedGeneographDiagram().canvas.backgroundOverride = Boolean(overridden);
        return true;
    }
    if (target?.scope === 'card-default')
    {
        const appearance = selectedGeneographDiagram().cardAppearanceDefaults[target.id];
        appearance.paintOverrides ||= { fill: false, stroke: false, text: false };
        appearance.paintOverrides[target.property] = Boolean(overridden);
        return true;
    }
    if (target?.scope === 'connection-default')
    {
        selectedGeneographDiagram().connectionDefaults.lineOverride = Boolean(overridden);
        return true;
    }
    if (target?.scope === 'connection-tool')
    {
        const defaults = selectedGeneographDiagram().connectionDefaults.line;
        if (overridden && JSON.stringify(target.paint) !== JSON.stringify(defaults))
            geneoConnectionToolRuntime.overrides.line = { ...target.paint };
        else delete geneoConnectionToolRuntime.overrides.line;
        return true;
    }
    if (target?.scope === 'connection')
    {
        target.entity.style ||= {};
        if (overridden) target.entity.style.line = { ...target.paint };
        else delete target.entity.style.line;
        return true;
    }
    if (
        target?.scope !== 'node'
        || ![
            'fill',
            'stroke',
            'text'
        ].includes(
            target.property
        )
    )
    {
        return false;
    }

    const appearance =
        target.entity.appearance;

    // A person may display the board's gender preset while keeping a
    // different saved paint. Copy the edited effective value onto the node;
    // never mutate the board preset (or discard another card's inheritance).
    if (target.entity.type === 'person')
    {
        appearance[target.property] = Boolean(overridden)
            ? structuredClone(target.paint)
            : structuredClone(geneoPersonGenderAppearance(target.entity)?.[target.property]);
    }

    const previous =
        appearance.paintOverrides
            ?.[target.property]
        === true;

    const next =
        Boolean(overridden);

    appearance.paintOverrides = {
        fill:
          appearance.paintOverrides
              ?.fill === true,

        stroke:
          appearance.paintOverrides
              ?.stroke === true,

        text:
          appearance.paintOverrides
              ?.text === true,

        [target.property]:
          next
    };

    return previous !== next;
}

function beginGeneoPaintInteraction(
    reference
)
{
    const target =
        resolveGeneoPaintTarget(
            reference
        );

    if (!target)
    {
        return null;
    }

    if (
        geneoPaintRuntime.interaction
    )
    {
        commitGeneoPaintInteraction();
    }

    geneoPaintRuntime.interaction = {
        key:
          geneoPaintTargetKey(
              target
          ),

        reference: {
            scope: target.scope,
            id: target.id,
            property: target.property
        },

        beforeDiagram:
          target.scope === 'draft-color' ? null : geneoSnapshot(),

        beforePaint:
          structuredClone(
              target.paint
          ),

        // Required to cancel a preview without changing an inherited
        // node's dormant, saved paint or its override provenance.
        beforeStoredPaint: target.scope === 'node' && target.entity.type === 'person'
            ? structuredClone(target.entity.appearance[target.property]) : null,

        beforeOverride:
          geneoPaintOverrideState(
              target
          ),

        lastValidPaint:
          structuredClone(
              target.paint
          )
    };

    if (geneoBulkPaintScope(target.scope))
    {
        geneoPaintRuntime.interaction.beforeItems = target.items.map(item => ({
            id: item.id,
            appearance: target.scope === 'connection-multi' ? null : structuredClone(item.appearance),
            style: target.scope === 'connection-multi' ? structuredClone(item.style) : null
        }));
    }

    return target;
}

function previewGeneoPaint(
    reference,
    changes,
    sourceInput = null
)
{
    const target =
        resolveGeneoPaintTarget(
            reference
        );

    if (
        !target
        || (
            !target.paint.enabled
          && !(
              'enabled' in changes
          )
        )
    )
    {
        return false;
    }

    if (geneoBulkPaintScope(target.scope))
    {
        const normalized = { ...changes };
        if ('color' in normalized) normalized.color = normalizeGeneoHexColor(normalized.color);
        if ('opacity' in normalized) normalized.opacity = Math.round(geneoNumber(normalized.opacity, 100, 0, 100));
        geneoApplyBulkPaintChanges(target, normalized);
        syncGeneoPaintUi(target, sourceInput);
        return true;
    }

    const beforePaint = JSON.stringify(target.paint);
    Object.assign(
        target.paint,
        changes
    );

    target.paint.color =
        normalizeGeneoHexColor(
            target.paint.color,
            target.defaultPaint.color
        );

    target.paint.opacity =
        Math.round(
            geneoNumber(
                target.paint.opacity,
                100,
                0,
                100
            )
        );

    if (!target.supportsNone)
    {
        target.paint.enabled = true;
    }

    if (target.scope === 'node' && target.entity.type === 'person'
        && beforePaint === JSON.stringify(target.paint)) return false;

    /* A direct paint edit creates an individual override. */
    setGeneoPaintOverrideState(
        target,
        true
    );

    const interaction =
        geneoPaintRuntime.interaction;

    if (
        interaction?.key
        === geneoPaintTargetKey(
            target
        )
    )
    {
        interaction.lastValidPaint =
            structuredClone(
                target.paint
            );
    }

    syncGeneoPaintUi(
        target,
        sourceInput
    );

    return true;
}

function commitGeneoPaintInteraction()
{
    const interaction =
        geneoPaintRuntime.interaction;

    if (!interaction)
    {
        return false;
    }

    geneoPaintRuntime.interaction =
        null;

    const target =
        resolveGeneoPaintTarget(
            interaction.reference
        );

    if (!target)
    {
        return false;
    }

    if (geneoBulkPaintScope(target.scope))
    {
        if (geneoSnapshot() === interaction.beforeDiagram) return false;
        geneoPushHistorySnapshot(interaction.beforeDiagram);
        touchGeneographBoard();
        return true;
    }

    const paintChanged =
        JSON.stringify(
            interaction.beforePaint
        )
        !== JSON.stringify(
            target.paint
        );

    const overrideChanged =
        interaction.beforeOverride
        !== geneoPaintOverrideState(
            target
        );

    if (
        !paintChanged
        && !overrideChanged
    )
    {
        return false;
    }

    if (!['connection-tool', 'creation-tool', 'draft-color'].includes(target.scope))
    {
        geneoPushHistorySnapshot(interaction.beforeDiagram);
        touchGeneographBoard();
    }

    return true;
}

function cancelGeneoPaintInteraction()
{
    const interaction =
        geneoPaintRuntime.interaction;

    if (!interaction)
    {
        return false;
    }

    geneoPaintRuntime.interaction =
        null;

    const target =
        resolveGeneoPaintTarget(
            interaction.reference
        );

    if (!target)
    {
        return false;
    }

    if (geneoBulkPaintScope(target.scope))
    {
        geneoRestoreBulkPaintItems(interaction);
        syncGeneoPaintUi(target);
        return true;
    }

    if (target.scope === 'node' && target.entity.type === 'person')
    {
        // Restore the actual serialized node state, not the inherited
        // display value that was captured when the interaction began.
        target.entity.appearance.paintOverrides ||= {};
        target.entity.appearance.paintOverrides[target.property] = interaction.beforeOverride;
        target.entity.appearance[target.property] = structuredClone(interaction.beforeStoredPaint);
    }
    else
    {
        Object.assign(target.paint, structuredClone(interaction.beforePaint));
        setGeneoPaintOverrideState(target, interaction.beforeOverride);
    }

    syncGeneoPaintUi(
        target
    );

    return true;
}

function restoreLastValidGeneoPaintInteraction(sourceInput = null)
{
    const interaction = geneoPaintRuntime.interaction;
    if (!interaction) return false;
    const target = resolveGeneoPaintTarget(interaction.reference);
    if (!target) return false;
    if (geneoBulkPaintScope(target.scope))
    {
        syncGeneoPaintUi(target, sourceInput);
        return true;
    }
    Object.assign(target.paint, structuredClone(interaction.lastValidPaint));
    if (target.scope === 'connection') setGeneoPaintOverrideState(target, interaction.beforeOverride);
    syncGeneoPaintUi(target, sourceInput);
    return true;
}

function commitGeneoPaintAction(
    reference,
    update,
    {
        resetOverride = false,
        field = null
    } = {}
)
{
    const target =
        resolveGeneoPaintTarget(
            reference
        );

    if (!target)
    {
        return false;
    }

    if (geneoBulkPaintScope(target.scope))
    {
        const beforeDiagram = geneoSnapshot();
        const beforePaint = { ...target.paint };
        update(target);
        const changes = {};
        for (const key of ['color', 'opacity', 'enabled'])
        {
            if (target.paint[key] !== beforePaint[key] || (key === field && target.mixed[key]))
                changes[key] = target.paint[key];
        }
        if (!Object.keys(changes).length) return false;
        geneoApplyBulkPaintChanges(target, changes);
        if (geneoSnapshot() === beforeDiagram) return false;
        geneoPushHistorySnapshot(beforeDiagram);
        touchGeneographBoard();
        syncGeneoPaintUi(target);
        return true;
    }

    const beforeDiagram =
        target.scope === 'draft-color' ? null : geneoSnapshot();

    const beforePaint =
        JSON.stringify(
            target.paint
        );

    const beforeOverride =
        geneoPaintOverrideState(
            target
        );

    update(target);

    target.paint.color =
        normalizeGeneoHexColor(
            target.paint.color,
            target.defaultPaint.color
        );

    target.paint.opacity =
        Math.round(
            geneoNumber(
                target.paint.opacity,
                100,
                0,
                100
            )
        );

    if (!target.supportsNone)
    {
        target.paint.enabled = true;
    }

    // Reapplying an inherited value is not a customization. A reset may
    // still need to clear an existing override even when colors match.
    if (target.scope === 'node' && target.entity.type === 'person'
        && beforePaint === JSON.stringify(target.paint)
        && (!resetOverride || !beforeOverride)) return false;

    setGeneoPaintOverrideState(
        target,
        !resetOverride
    );

    const paintChanged =
        beforePaint
        !== JSON.stringify(
            target.paint
        );

    const overrideChanged =
        beforeOverride
        !== geneoPaintOverrideState(
            target
        );

    if (
        !paintChanged
        && !overrideChanged
    )
    {
        return false;
    }

    if (!['connection-tool', 'creation-tool', 'draft-color'].includes(target.scope))
    {
        geneoPushHistorySnapshot(beforeDiagram);
        touchGeneographBoard();
    }

    syncGeneoPaintUi(
        target
    );

    return true;
}

// Popovers edit detached paint; inline inspector inputs retain their
// existing interaction and history lifecycle.
function createGeneoPaintDraft(target)
{
    const external = target.scope === 'draft-color';
    return {
        reference: { scope: target.scope, id: target.id, property: target.property },
        target: { ...target, paint: structuredClone(target.paint),
            defaultPaint: structuredClone(target.defaultPaint), mixed: { ...target.mixed } },
        initialPaint: structuredClone(target.paint), initialMixed: { ...target.mixed },
        initialReset: Boolean(target.resetActive), initialOverride: geneoPaintOverrideState(target),
        owner: external ? target : target.entity, items: target.items ? [...target.items] : null,
        projectId: currentProjectId(), module: state.activeModule,
        diagram: external ? null : selectedGeneographDiagram(),
        snapshot: external ? null : geneoSnapshot(),
        signature: geneoPaintDraftSignature(target), touched: new Set(), invalid: new Set(), reset: false
    };
}

function geneoPaintDraftSignature(target)
{
    const paint = target.scope === 'connection-tool' ? geneoConnectionToolStyle().line : target.paint;
    return JSON.stringify([paint, target.mixed, target.defaultPaint, geneoPaintOverrideState(target)]);
}

function geneoPaintDraftIsCurrent(draft, target)
{
    if (!draft || !target || currentProjectId() !== draft.projectId || state.activeModule !== draft.module
        || geneoPaintTargetKey(target) !== geneoPaintTargetKey(draft.reference)
        || draft.signature !== geneoPaintDraftSignature(target)) return false;
    if (target.scope === 'draft-color')
        return target === draft.owner && (!target.isCurrent || target.isCurrent());
    if (selectedGeneographDiagram() !== draft.diagram || target.entity !== draft.owner
        || geneoSnapshot() !== draft.snapshot) return false;
    return !draft.items || (target.items?.length === draft.items.length
        && draft.items.every(item => target.items.includes(item)));
}

function geneoPaintPopoverTarget(reference)
{
    const draft = geneoPaintRuntime.draft;
    return draft && geneoPaintTargetKey(reference) === geneoPaintTargetKey(draft.reference)
        ? draft.target : resolveGeneoPaintTarget(reference);
}

function stageGeneoPaintDraft(draft, changes, { reset = false } = {})
{
    if (!draft) return false;
    const target = draft.target;
    if (reset && !target.resettable) return false;
    if (reset) changes = { ...target.defaultPaint, enabled: true };
    for (const [field, value] of Object.entries(changes))
    {
        if (field === 'color' && !/^#?[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(String(value))) return false;
        if (field === 'opacity' && (!Number.isInteger(value) || value < 0 || value > 100)) return false;
        if (field === 'enabled' && typeof value !== 'boolean') return false;
        if (!['color', 'opacity', 'enabled'].includes(field)) return false;
    }
    for (const [field, value] of Object.entries(changes))
    {
        if (field === 'opacity' && !target.supportsOpacity && !reset) continue;
        if (field === 'enabled' && !target.supportsNone && !reset) continue;
        target.paint[field] = field === 'color' ? normalizeGeneoHexColor(value) : value;
        target.mixed[field] = false;
        draft.touched.add(field);
        draft.invalid.delete(field);
    }
    // Removal remains a valid choice; discard unparseable input, not the
    // last valid staged paint.
    if (!target.paint.enabled) draft.invalid.clear();
    draft.reset = reset;
    target.resetActive = reset;
    return true;
}

function geneoPaintDraftChanges(draft)
{
    return Object.fromEntries([...draft.touched].filter(field =>
        draft.initialMixed[field] || draft.target.paint[field] !== draft.initialPaint[field])
        .map(field => [field, draft.target.paint[field]]));
}

function commitGeneoPaintDraft(draft, target)
{
    if (!draft || draft.invalid.size || !target) return false;
    const changes = geneoPaintDraftChanges(draft);
    const changed = Object.keys(changes).length > 0;
    if (target.scope === 'draft-color')
    {
        const resetChanged = target.richText && draft.touched.size && draft.reset !== draft.initialReset;
        if (!changed && !resetChanged) return false;
        if (target.onApply) target.onApply(draft.reset ? false : draft.target.paint.color);
        else target.onChange(draft.target.paint.color);
        return true;
    }
    if (draft.reset && !draft.initialOverride) return false;
    if (!changed && !(draft.reset && draft.initialOverride)) return false;
    if (geneoBulkPaintScope(target.scope))
    {
        const before = geneoSnapshot();
        // Keep untouched mixed fields and unchanged items' inheritance.
        for (const item of target.items)
        {
            const paint = geneoBulkPaintValue(target, item);
            const itemChanges = Object.fromEntries(Object.entries(changes).filter(([field, value]) => paint[field] !== value));
            if (Object.keys(itemChanges).length)
                geneoApplyBulkPaintChanges({ ...target, items: [item] }, itemChanges);
        }
        if (geneoSnapshot() === before) return false;
        geneoPushHistorySnapshot(before);
        touchGeneographBoard();
        syncGeneoPaintUi(target);
        return true;
    }
    return commitGeneoPaintAction(draft.reference, current => Object.assign(current.paint,
        draft.reset ? draft.target.paint : changes), { resetOverride: draft.reset });
}

// A paint draft has a separate, presentation-only projection. Canonical
// reads (including history, exports and validation) keep their original data.
function geneoBuildPaintPresentation(draft, target)
{
    const diagram = draft.diagram;
    const changes = geneoPaintDraftChanges(draft);
    const presentation = { diagram, nodes: new Map(), toolPaint: null };
    if (!diagram || target.scope === 'draft-color'
        || (!Object.keys(changes).length && !(draft.reset && draft.initialOverride))) return presentation;
    const { scope, property, id } = target;
    const nodePreview = (node, paint, reset = false) =>
    {
        const appearance = { ...node.appearance,
            paintOverrides: { ...node.appearance.paintOverrides, [property]: !reset },
            [property]: { ...paint } };
        return { ...node, appearance };
    };
    const connectionPreview = (connection, paint, reset = false) =>
    {
        const style = { ...connection.style };
        if (reset) delete style.line;
        else style.line = { ...paint };
        return { ...connection, style };
    };
    const paint = draft.target.paint;
    if (geneoBulkPaintScope(scope))
    {
        const replacements = new Map();
        for (const item of target.items)
        {
            const original = geneoBulkPaintValue(target, item);
            if (!Object.entries(changes).some(([field, value]) => original[field] !== value)) continue;
            const next = { ...original, ...changes };
            if (scope === 'connection-multi')
                replacements.set(item.id, connectionPreview(item, next));
            else presentation.nodes.set(item.id, nodePreview(item, next));
        }
        if (replacements.size)
            presentation.diagram = { ...diagram, connections: diagram.connections.map(item => replacements.get(item.id) || item) };
    }
    else if (scope === 'node')
    {
        presentation.nodes.set(target.entity.id, nodePreview(target.entity,
            draft.reset && target.entity.type === 'person'
                ? geneoPersonGenderAppearance(target.entity, diagram)[property] : paint, draft.reset));
    }
    else if (scope === 'connection')
    {
        presentation.diagram = { ...diagram, connections: diagram.connections.map(item =>
            item === target.entity ? connectionPreview(item, paint, draft.reset) : item) };
    }
    else if (scope === 'canvas')
        presentation.diagram = { ...diagram, canvas: { ...diagram.canvas, backgroundPaint: { ...paint } } };
    else if (scope === 'card-default')
    {
        const appearance = diagram.cardAppearanceDefaults[id];
        presentation.diagram = { ...diagram, cardAppearanceDefaults: { ...diagram.cardAppearanceDefaults,
            [id]: { ...appearance, [property]: { ...paint },
                paintOverrides: { ...appearance.paintOverrides, [property]: true } } } };
    }
    else if (scope === 'connection-default')
        presentation.diagram = { ...diagram, connectionDefaults: { ...diagram.connectionDefaults, line: { ...paint } } };
    else if (scope === 'creation-tool' || scope === 'connection-tool')
        presentation.toolPaint = { ...paint };
    return presentation;
}

function geneoPaintPresentationFor(diagram)
{
    const draft = typeof geneoPaintRuntime === 'undefined' ? null : geneoPaintRuntime.draft;
    return draft?.presentation && draft.diagram === diagram
        && geneoPaintRuntime.opener?.isConnected && state.activeModule === draft.module
        && currentProjectId() === draft.projectId ? draft.presentation : null;
}

function geneoRefreshPaintToolPresentation(draft, presentation)
{
    if (draft.reference.scope === 'creation-tool')
        refreshGeneoCreationToolUi(draft.reference.id, presentation?.toolPaint
            ? { property: draft.reference.property, paint: presentation.toolPaint } : null);
    else if (draft.reference.scope === 'connection-tool')
        refreshGeneoConnectionToolUi(presentation?.toolPaint || null);
}

// Called once per scene frame when the picker changes, and once after close.
// Invalidate descriptors and retained graphics, including offscreen views,
// so crossing a semantic tier cannot expose stale colors.
function geneoRefreshDraftPaintPresentation(draft, scene)
{
    if (!draft || scene?.diagram !== draft.diagram) return;
    const presentation = geneoPaintPresentationFor(scene.diagram);
    const diagram = presentation?.diagram || scene.diagram;
    const { scope, id } = draft.reference;
    const affected = scope === 'node' ? [id]
        : ['node-multi', 'person-multi'].includes(scope) ? draft.items.map(item => item.id)
        : ['canvas', 'card-default'].includes(scope)
            ? scene.diagram.nodes.filter(node => node.type === 'person').map(node => node.id) : [];
    for (const key of affected)
    {
        scene.cardPaintCache?.delete(key);
        const node = scene.nodeById.get(key);
        const card = scene.cards.get(key);
        if (node && card) geneoApplyLiveNodePaint(presentation?.nodes.get(key) || node, card, diagram);
    }
    if (affected.length)
    {
        if (typeof GeneoPixiRenderer !== 'undefined') GeneoPixiRenderer.markNodesDirty(scene, affected);
        scene.objectGeometryRevision = (scene.objectGeometryRevision || 0) + 1;
    }
    if (scope === 'canvas')
        main.querySelector('[data-geneo-canvas-viewport]')?.style.setProperty(
            '--geneo-canvas-background', geneoPaintCssColor(diagram.canvas.backgroundPaint));
    if (['connection', 'connection-multi', 'connection-default'].includes(scope))
    {
        const svg = scene.svg || scene.stage.querySelector('.geneo-connections');
        if (svg) renderGeneographConnectors(svg);
    }
    if (scope === 'connection-default') refreshGeneoConnectionToolUi(
        presentation && !geneoConnectionToolRuntime.overrides.line ? diagram.connectionDefaults.line : null);
    draft.previewDirty = false;
}

function updateGeneoPaintDraft(reference, changes, sourceInput = null, options = {})
{
    const draft = geneoPaintRuntime.draft;
    if (!draft || geneoPaintTargetKey(reference) !== geneoPaintTargetKey(draft.reference)
        || !stageGeneoPaintDraft(draft, changes, options)) return false;
    syncGeneoPaintPopover(reference, sourceInput);
    if (draft.target.scope !== 'draft-color')
    {
        const target = resolveGeneoPaintTarget(draft.reference);
        // Full snapshot freshness is checked on Apply, not on every slider
        // movement. Preview never writes to the original records.
        if (!target || selectedGeneographDiagram() !== draft.diagram
            || state.activeModule !== draft.module || currentProjectId() !== draft.projectId
            || target.entity !== draft.owner
            || (draft.items && (target.items?.length !== draft.items.length
                || !draft.items.every(item => target.items.includes(item)))))
        {
            closeGeneoPaintPopover({ restoreFocus: false });
            return false;
        }
        draft.presentation = geneoBuildPaintPresentation(draft, target);
        draft.previewDirty = true;
        geneoRefreshPaintToolPresentation(draft, draft.presentation);
        geneoRequestSceneVisibility();
    }
    return true;
}

function renderGeneoPaintPopover(reference)
{
    const target = geneoPaintPopoverTarget(reference);
    if (!target) return '';
    const paint = target.paint;
    const hsv = geneoRgbToHsv(geneoHexToRgb(paint.color));
    geneoPaintRuntime.hsv = hsv;
    const disabled = !paint.enabled;
    return `<div class="geneo-paint-popover" id="geneoPaintPopover" role="dialog" aria-modal="false" aria-labelledby="geneoPaintPopoverTitle" ${geneoPaintDataAttributes(target)}>
        <div class="geneo-paint-popover-header"><strong id="geneoPaintPopoverTitle">${escapeHtml(target.label)}</strong><button type="button" data-geneo-paint-close aria-label="${escapeHtml(geneoText('paint.closePicker', { label: target.label }))}">${icon.close}</button></div>
        <div class="geneo-paint-popover-body">
          ${target.paletteOnly ? '' : `<div class="geneo-paint-sv" tabindex="0" role="slider" aria-label="${escapeHtml(geneoText('paint.saturationOf', { label: target.label }))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(hsv.v)}" aria-valuetext="${escapeHtml(geneoText('paint.saturationValue', { saturation: Math.round(hsv.s), brightness: Math.round(hsv.v) }))}" data-geneo-paint-sv style="--geneo-hue:${Math.round(hsv.h)}"><span style="left:${hsv.s}%;top:${100 - hsv.v}%" ${target.mixed?.color ? 'hidden' : ''} aria-hidden="true"></span></div>
          <label class="geneo-paint-slider-row"><span>${escapeHtml(geneoText('paint.hue'))}</span><input type="range" min="0" max="359" step="1" value="${Math.round(hsv.h)}" data-geneo-paint-hue ${disabled ? 'disabled' : ''}></label>
          ${target.supportsOpacity ? `<label class="geneo-paint-slider-row"><span>${escapeHtml(geneoText('inspector.opacity'))}</span><input class="geneo-paint-alpha" type="range" min="0" max="100" step="1" value="${paint.opacity}" data-geneo-paint-opacity style="--geneo-paint-color:${paint.color};--geneo-paint-opacity:${paint.opacity}%" ${disabled ? 'disabled' : ''}></label>` : ''}
          <div class="geneo-paint-popover-fields${target.supportsOpacity ? '' : ' is-color-only'}"><label><span>${escapeHtml(geneoText('paint.hex'))}</span><input type="text" maxlength="7" value="${target.mixed?.color ? '' : paint.color}" placeholder="${target.mixed?.color ? escapeHtml(geneoText('sidebar.mixed')) : ''}" spellcheck="false" autocomplete="off" data-geneo-paint-hex ${disabled ? 'disabled' : ''}></label>${target.supportsOpacity ? `<label><span>${escapeHtml(geneoText('inspector.opacity'))}</span><span class="geneo-paint-percent-input"><input type="number" min="0" max="100" step="1" value="${target.mixed?.opacity ? '' : paint.opacity}" placeholder="${target.mixed?.opacity ? escapeHtml(geneoText('sidebar.mixed')) : ''}" data-geneo-paint-opacity-number ${disabled ? 'disabled' : ''}><span aria-hidden="true">%</span></span></label>` : ''}</div>
          `}
            ${
                target.supportsNone
                    ? `
                  <button
                    class="geneo-paint-none"
                    type="button"
                    data-geneo-paint-toggle>
                    ${escapeHtml(geneoPaintActionLabel(target, disabled ? 'restore' : 'remove'))}
                  </button>
                `
                    : target.resettable
                        ? `
                    <button
                      class="geneo-paint-none"
                      type="button"
                      data-geneo-paint-reset>
                      ${escapeHtml(target.resetLabel || geneoText('editor.resetToDefault'))}
                    </button>
                  `
                        : ''
            }
          <div
            class="geneo-paint-suggestions ${target.paletteOnly ? 'is-rich-text-palette' : ''}"
            role="group"
            aria-label="${escapeHtml(target.paletteOnly ? target.label : geneoText('sidebar.suggestedBoardColors'))}">
            ${
                (target.paletteOnly ? [{ name: '', items: target.palette }] : geneoBoardColorGroups()).map((group, index) =>
                    `<div class="geneo-paint-suggestion-group ${index === 0 ? 'is-wide' : ''}">`
                    + (group.name ? `<span class="geneo-paint-group-label" title="${escapeHtml(group.name)}">${escapeHtml(group.name)}</span>` : '')
                    + '<div class="geneo-paint-suggestion-grid">' + group.items.map(item =>
                {
                    const selected = !target.resetActive && !target.mixed?.color &&
                        normalizeGeneoHexColor(item.color)
                  === normalizeGeneoHexColor(paint.color);

                    return `
                  <button
                    type="button"
                    data-geneo-paint-suggestion="${item.color}"
                    style="--geneo-suggestion:${item.color}"
                    aria-label="${escapeHtml(
                        `${item.name}, ${item.color}`
                    )}"
                    aria-pressed="${selected}"
                    title="${escapeHtml(
                        `${item.name} · ${item.color}`
                    )}"
                    ${disabled ? 'disabled' : ''}>
                  </button>
                `;
                }).join('') + '</div></div>').join('')
            }
          </div>

          <div class="geneo-paint-popover-footer">
            <div class="geneo-paint-popover-actions">
                <button class="button secondary" type="button" data-geneo-paint-cancel>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                <button class="button primary" type="button" data-geneo-paint-apply>${escapeHtml(geneoText('paint.apply'))}</button>
            </div>
          </div>
        </div>
      </div>`;
}

function positionGeneoPaintPopover()
{
    const { popover, opener } = geneoPaintRuntime;
    const inspector = main.querySelector('.geneo-inspector:not(.collapsed)');
    if (!popover || !opener?.isConnected) return;
    if (['connection-tool', 'creation-tool', 'draft-color'].includes(geneoPaintRuntime.target?.scope))
    {
        const rect = opener.getBoundingClientRect();
        const width = Math.min(360, window.innerWidth - 24);
        const height = Math.min(popover.scrollHeight, window.innerHeight - 24);
        popover.style.width = `${width}px`;
        popover.style.maxHeight = `${window.innerHeight - 24}px`;
        popover.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`;
        popover.style.top = `${rect.bottom + height + 6 <= window.innerHeight - 12 ? rect.bottom + 6 : Math.max(12, rect.top - height - 6)}px`;
        return;
    }
    if (!inspector) return;
    const inspectorRect = inspector.getBoundingClientRect();
    const openerRect = opener.getBoundingClientRect();
    const margin = 8;
    const width = Math.max(0, Math.min(360, inspectorRect.width - margin * 2, window.innerWidth - margin * 2));
    popover.style.width = `${width}px`;
    popover.style.maxHeight = `${Math.max(0, Math.min(inspectorRect.height, window.innerHeight) - margin * 2)}px`;
    const measuredHeight = Math.min(popover.scrollHeight, inspectorRect.height - margin * 2);
    const below = openerRect.bottom + 6;
    const above = openerRect.top - measuredHeight - 6;
    const top = below + measuredHeight <= inspectorRect.bottom - margin
        ? below
        : Math.max(inspectorRect.top + margin, above);
    popover.style.left = `${Math.max(inspectorRect.left + margin, Math.min(openerRect.right - width, inspectorRect.right - width - margin))}px`;
    popover.style.top = `${top}px`;
}

function syncGeneoPaintPopover(reference, sourceInput = null)
{
    const popover = geneoPaintRuntime.popover;
    const target = geneoPaintPopoverTarget(reference);
    const draft = geneoPaintRuntime.draft;
    if (!popover || !target || geneoPaintTargetKey(target) !== geneoPaintTargetKey(geneoPaintRuntime.target)) return;
    const hsv = geneoRgbToHsv(geneoHexToRgb(target.paint.color));
    geneoPaintRuntime.hsv = hsv;
    popover.classList.toggle('is-none', !target.paint.enabled);
    const sv = popover.querySelector('[data-geneo-paint-sv]');
    if (sv)
    {
        sv.style.setProperty('--geneo-hue', Math.round(hsv.h));
        sv.setAttribute('aria-valuenow', Math.round(hsv.v));
        sv.setAttribute('aria-valuetext', `Saturation ${Math.round(hsv.s)}%, brightness ${Math.round(hsv.v)}%`);
        const marker = sv.querySelector('span');
        if (marker)
        {
            marker.hidden = Boolean(target.mixed?.color);
            marker.style.left = `${hsv.s}%`; marker.style.top = `${100 - hsv.v}%`;
        }
    }
    const hue = popover.querySelector('[data-geneo-paint-hue]');
    if (hue && hue !== sourceInput) hue.value = Math.round(hsv.h);
    const alpha = popover.querySelector('[data-geneo-paint-opacity]');
    if (alpha && alpha !== sourceInput) alpha.value = target.paint.opacity;
    if (alpha)
    {
        alpha.style.setProperty(
            '--geneo-paint-color',
            target.paint.color
        );

        alpha.style.setProperty(
            '--geneo-paint-opacity',
            `${target.paint.opacity}%`
        );
    }
    const hex = popover.querySelector('[data-geneo-paint-hex]');
    if (hex && hex !== sourceInput && !draft?.invalid.has('color')) hex.value = target.mixed?.color ? '' : target.paint.color;
    const number = popover.querySelector('[data-geneo-paint-opacity-number]');
    if (number && number !== sourceInput && !draft?.invalid.has('opacity')) number.value = target.mixed?.opacity ? '' : target.paint.opacity;
    for (const [input, field] of [[hex, 'color'], [number, 'opacity']])
    {
        if (!input) continue;
        const invalid = Boolean(draft?.invalid.has(field));
        input.classList.toggle('invalid', invalid);
        input.setAttribute('aria-invalid', String(invalid));
        input.placeholder = target.mixed?.[field] ? geneoText('sidebar.mixed') : '';
    }
    const apply = popover.querySelector('[data-geneo-paint-apply]');
    if (apply) apply.disabled = Boolean(draft?.invalid.size);
    if (target.richText)
        popover.querySelector('[data-geneo-paint-reset]')?.setAttribute('aria-pressed', String(Boolean(target.resetActive)));
    popover.querySelectorAll('input, [data-geneo-paint-suggestion]').forEach(control =>
    {
        if (!control.matches('[data-geneo-paint-close]')) control.disabled = !target.paint.enabled;
    });
    const selectedColor = normalizeGeneoHexColor(
        target.paint.color
    );

    popover
        .querySelectorAll('[data-geneo-paint-suggestion]')
        .forEach(button =>
        {
            const selected = !target.resetActive && !target.mixed?.color &&
                normalizeGeneoHexColor(
                    button.dataset.geneoPaintSuggestion
                ) === selectedColor;

            button.setAttribute(
                'aria-pressed',
                String(selected)
            );
        });

    const toggle = popover.querySelector(
        '[data-geneo-paint-toggle]'
    );

    if (toggle)
    {
        const action = target.paint.enabled ? 'remove' : 'restore';
        toggle.textContent = geneoPaintActionLabel(target, action);
        toggle.setAttribute('aria-label', geneoPaintActionLabel(target, action));
    }
}

function closeGeneoPaintPopover({ commit = false, restoreFocus = true } = {})
{
    const { opener, popover, controller, draft } = geneoPaintRuntime;
    if (!popover) return false;
    if (commit && draft?.invalid.size) return false;
    const target = commit && opener?.isConnected ? resolveGeneoPaintTarget(draft?.reference) : null;
    const apply = Boolean(target && geneoPaintDraftIsCurrent(draft, target));
    const inspector = main.querySelector('.geneo-inspector:not(.collapsed)');
    const scrollTop = inspector?.scrollTop ?? null;
    // Dispose first: Apply callbacks can synchronously rerender or destroy
    // the editor and must not re-enter the old transaction.
    controller?.abort();
    popover.remove();
    opener?.setAttribute('aria-expanded', 'false');
    geneoPaintRuntime = createGeneoPaintRuntime();
    const changed = apply ? commitGeneoPaintDraft(draft, target) : false;
    if (draft?.presentation && draft.diagram === selectedGeneographDiagram()
        && state.activeModule === draft.module && currentProjectId() === draft.projectId)
    {
        geneoRefreshPaintToolPresentation(draft, null);
        const scene = geneoSceneCurrent();
        if (scene)
        {
            geneoRefreshDraftPaintPresentation(draft, scene);
            scene.frame.flush();
        }
    }
    if (scrollTop !== null && inspector?.isConnected) inspector.scrollTop = scrollTop;
    if (restoreFocus && !(changed && target?.richText) && opener?.isConnected)
    {
        const fallback = opener.closest('[data-geneo-paint-scope]')?.querySelector(
            '[data-geneo-paint-toggle], [data-geneo-person-multi-paint-toggle], [data-geneo-bulk-paint-toggle], [data-geneo-connection-multi-paint-toggle]');
        (opener.disabled ? fallback : opener)?.focus({ preventScroll: true });
    }
    return changed;
}

function updateGeneoPaintFromSv(event, reference, element)
{
    const rect = element.getBoundingClientRect();
    const saturation = geneoNumber((event.clientX - rect.left) / rect.width * 100, 0, 0, 100);
    const value = geneoNumber((rect.bottom - event.clientY) / rect.height * 100, 0, 0, 100);
    const hsv = { ...(geneoPaintRuntime.hsv || { h: 0 }), s: saturation, v: value };
    geneoPaintRuntime.hsv = hsv;
    updateGeneoPaintDraft(reference, { color: geneoHsvToHex(hsv) });
}

function bindGeneoPaintDraftInput(input, reference, field)
{
    if (!input) return;
    input.addEventListener('input', () =>
    {
        const draft = geneoPaintRuntime.draft;
        if (!draft) return;
        const raw = input.value.trim();
        const valid = field === 'color' ? /^#?[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(raw)
            : raw !== '' && Number.isInteger(Number(raw)) && Number(raw) >= 0 && Number(raw) <= 100;
        if (!valid)
        {
            draft.invalid.add(field);
            syncGeneoPaintPopover(reference, input);
            return;
        }
        updateGeneoPaintDraft(reference, { [field]: field === 'color' ? raw : Number(raw) }, input);
    });
    input.addEventListener('blur', () => syncGeneoPaintPopover(reference));
    input.addEventListener('keydown', event =>
    {
        if (event.key === 'Enter')
        {
            event.preventDefault();
            input.blur();
        }
    });
}

function bindGeneoPaintPopover(reference)
{
    const popover = geneoPaintRuntime.popover;
    if (!popover) return;
    const sv = popover.querySelector('[data-geneo-paint-sv]');
    sv?.addEventListener('pointerdown', event =>
    {
        if (!geneoPaintPopoverTarget(reference)?.paint.enabled) return;
        event.preventDefault();
        sv.setPointerCapture(event.pointerId);
        updateGeneoPaintFromSv(event, reference, sv);
    });
    sv?.addEventListener('pointermove', event =>
    {
        if (sv.hasPointerCapture(event.pointerId)) updateGeneoPaintFromSv(event, reference, sv);
    });
    sv?.addEventListener('pointerup', event =>
    {
        if (sv.hasPointerCapture(event.pointerId)) sv.releasePointerCapture(event.pointerId);
    });
    sv?.addEventListener('keydown', event =>
    {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
        if (!geneoPaintPopoverTarget(reference)?.paint.enabled) return;
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        const hsv = { ...geneoPaintRuntime.hsv };
        if (event.key === 'ArrowLeft') hsv.s = Math.max(0, hsv.s - amount);
        if (event.key === 'ArrowRight') hsv.s = Math.min(100, hsv.s + amount);
        if (event.key === 'ArrowDown') hsv.v = Math.max(0, hsv.v - amount);
        if (event.key === 'ArrowUp') hsv.v = Math.min(100, hsv.v + amount);
        geneoPaintRuntime.hsv = hsv;
        updateGeneoPaintDraft(reference, { color: geneoHsvToHex(hsv) });
    });
    const hue = popover.querySelector('[data-geneo-paint-hue]');
    hue?.addEventListener('input', () =>
    {
        const hsv = { ...geneoPaintRuntime.hsv, h: Number(hue.value) };
        geneoPaintRuntime.hsv = hsv;
        updateGeneoPaintDraft(reference, { color: geneoHsvToHex(hsv) }, hue);
    });
    const opacity = popover.querySelector('[data-geneo-paint-opacity]');
    opacity?.addEventListener('input', () => updateGeneoPaintDraft(reference, { opacity: Number(opacity.value) }, opacity));
    bindGeneoPaintDraftInput(popover.querySelector('[data-geneo-paint-hex]'), reference, 'color');
    bindGeneoPaintDraftInput(popover.querySelector('[data-geneo-paint-opacity-number]'), reference, 'opacity');
    popover.querySelectorAll('[data-geneo-paint-suggestion]').forEach(button => button.addEventListener('click', () =>
        updateGeneoPaintDraft(reference, { color: button.dataset.geneoPaintSuggestion })));
    popover.querySelector('[data-geneo-paint-toggle]')?.addEventListener('click', () =>
    {
        const target = geneoPaintPopoverTarget(reference);
        if (target) updateGeneoPaintDraft(reference, { enabled: !target.paint.enabled });
    });
    popover.querySelector('[data-geneo-paint-reset]')?.addEventListener('click', () =>
        updateGeneoPaintDraft(reference, {}, null, { reset: true }));
    popover.querySelector('[data-geneo-paint-close]')?.addEventListener('click', () => closeGeneoPaintPopover());
    popover.querySelector('[data-geneo-paint-cancel]')?.addEventListener('click', () => closeGeneoPaintPopover());
    popover.querySelector('[data-geneo-paint-apply]')?.addEventListener('click', () => closeGeneoPaintPopover({ commit: true }));
}

function bindGeneoPaintTextInput(input, reference, type)
{
    if (!input) return;
    input.addEventListener('focus', () => beginGeneoPaintInteraction(reference));
    input.addEventListener('input', () =>
    {
        if (!geneoPaintRuntime.interaction) beginGeneoPaintInteraction(reference);
        if (type === 'hex')
        {
            const valid = /^#?[0-9a-f]{3}$/i.test(input.value.trim()) || /^#?[0-9a-f]{6}$/i.test(input.value.trim());
            input.classList.toggle('invalid', !valid);
            input.setAttribute('aria-invalid', String(!valid));
            if (valid) previewGeneoPaint(reference, { color: normalizeGeneoHexColor(input.value) }, input);
        }
        else if (input.value.trim() !== '' && Number.isFinite(Number(input.value)))
        {
            previewGeneoPaint(reference, { opacity: Math.round(geneoNumber(input.value, 100, 0, 100)) }, input);
        }
    });
    input.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault();
            cancelGeneoPaintInteraction();
            input.classList.remove('invalid');
            input.setAttribute('aria-invalid', 'false');
            const target = resolveGeneoPaintTarget(reference);
            if (target) input.value = target.mixed?.[type === 'hex' ? 'color' : 'opacity'] ? ''
                : type === 'hex' ? target.paint.color : target.paint.opacity;
            input.select();
        }
        else if (event.key === 'Enter')
        {
            event.preventDefault();
            input.blur();
        }
    });
    input.addEventListener('blur', () =>
    {
        if (type === 'hex' && input.classList.contains('invalid')) restoreLastValidGeneoPaintInteraction(input);
        if (type === 'opacity' && input.value.trim() === '') restoreLastValidGeneoPaintInteraction(input);
        const target = resolveGeneoPaintTarget(reference);
        if (target) input.value = target.mixed?.[type === 'hex' ? 'color' : 'opacity'] ? ''
            : type === 'hex' ? target.paint.color : target.paint.opacity;
        input.classList.remove('invalid');
        input.setAttribute('aria-invalid', 'false');
        commitGeneoPaintInteraction();
    });
}

// Tree settings and Quill use caller-owned color-only targets.
function openGeneoDraftColorPicker({ id, label, color, defaultColor, onChange,
    onApply, isCurrent, palette = null, resetLabel, resetActive = false, mixed = false, editor = null }, opener)
{
    if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
    geneoPaintRuntime.draftTarget = {
        scope: 'draft-color', id, property: 'color', label, onChange, onApply, isCurrent,
        paint: { color: normalizeGeneoHexColor(color, defaultColor), opacity: 100, enabled: true },
        defaultPaint: { color: normalizeGeneoHexColor(defaultColor), opacity: 100, enabled: true },
        supportsOpacity: false, supportsNone: false, resettable: true,
        paletteOnly: Boolean(palette), palette, resetLabel, resetActive, mixed: { color: mixed },
        richText: Boolean(editor), editor
    };
    openGeneoPaintPopover(geneoPaintRuntime.draftTarget, opener);
}

function closeGeneoRichTextColorPicker(editor)
{
    if (editor && geneoPaintRuntime.draftTarget?.editor === editor)
        closeGeneoPaintPopover({ restoreFocus: false });
}

function closeGeneoDraftColorPicker(options = {})
{
    if (geneoPaintRuntime.target?.scope === 'draft-color')
        closeGeneoPaintPopover(options);
}

function openGeneoPaintPopover(reference, opener)
{
    if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
    const target = resolveGeneoPaintTarget(reference);
    const inspector = main.querySelector('.geneo-inspector:not(.collapsed)');
    if (!target || (!['connection-tool', 'creation-tool', 'draft-color'].includes(target.scope) && !inspector) || !opener) return;
    if (geneoPaintRuntime.interaction) commitGeneoPaintInteraction();
    const scrollTop = inspector?.scrollTop;
    geneoPaintRuntime.draft = createGeneoPaintDraft(target);
    const wrapper = document.createElement('div');
    wrapper.innerHTML = renderGeneoPaintPopover(target).trim();
    const popover = wrapper.firstElementChild;
    const draft = target.scope === 'draft-color';
    (draft && modalBackdrop.contains(opener) ? modalBackdrop : document.body).appendChild(popover);
    const controller = new AbortController();
    geneoPaintRuntime.target = { scope: target.scope, id: target.id, property: target.property };
    geneoPaintRuntime.opener = opener;
    geneoPaintRuntime.popover = popover;
    geneoPaintRuntime.controller = controller;
    opener.setAttribute('aria-expanded', 'true');
    bindGeneoPaintPopover(geneoPaintRuntime.target);
    syncGeneoPaintPopover(geneoPaintRuntime.target);
    positionGeneoPaintPopover();
    if (inspector && scrollTop !== undefined) inspector.scrollTop = scrollTop;
    (popover.querySelector('[data-geneo-paint-sv]')
        || popover.querySelector('[data-geneo-paint-suggestion][aria-pressed="true"]')
        || popover.querySelector('[data-geneo-paint-suggestion]')
        || popover.querySelector('[data-geneo-paint-cancel]'))?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', event =>
    {
        if (popover.contains(event.target) || opener.contains(event.target)) return;
        closeGeneoPaintPopover({ restoreFocus: false });
    }, { capture: true, signal: controller.signal });
    document.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        closeGeneoPaintPopover();
    }, { capture: true, signal: controller.signal });
    (draft ? opener.closest('.tree-settings-panel') : inspector)?.addEventListener('scroll', positionGeneoPaintPopover, { passive: true, signal: controller.signal });
    window.addEventListener('resize', positionGeneoPaintPopover, { passive: true, signal: controller.signal });
}

function bindGeneoPaintControls(root = main)
{
    root.querySelectorAll('[data-geneo-paint-scope]').forEach(row =>
    {
        const reference = geneoPaintReferenceFromElement(row);
        row.querySelector('[data-geneo-paint-open]')?.addEventListener('click', event => openGeneoPaintPopover(reference, event.currentTarget));
        bindGeneoPaintTextInput(row.querySelector('[data-geneo-paint-hex]'), reference, 'hex');
        bindGeneoPaintTextInput(row.querySelector('[data-geneo-paint-opacity-number]'), reference, 'opacity');
        row.querySelector('[data-geneo-paint-toggle]')?.addEventListener('click', () =>
        {
            commitGeneoPaintAction(reference, target =>
            {
                target.paint.enabled = !target.paint.enabled;
            });
        });
        row
            .querySelector(
                '[data-geneo-paint-reset]'
            )
            ?.addEventListener(
                'click',
                () =>
                {
                    commitGeneoPaintAction(
                        reference,

                        target =>
                        {
                            Object.assign(
                                target.paint,
                                structuredClone(
                                    target.defaultPaint
                                ),
                                {
                                    enabled: true
                                }
                            );
                        },

                        {
                            resetOverride: true
                        }
                    );
                }
            );
    });
}

