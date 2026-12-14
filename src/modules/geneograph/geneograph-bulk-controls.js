// Geneograph bulk controls: organize, arrange and generic multi-selection.

let geneoOrganizeBusy = false;

async function geneoApplyOrganizeSelection(nodes)
{
    if (geneoOrganizeBusy) return;
    const board = selectedGeneographBoard();
    const diagram = selectedGeneographDiagram();
    if (!board || !diagram) return;
    const roots = geneoBulkArrangeRoots(nodes);
    const personCards = roots.filter(node => node.type === 'person');
    if (!geneoCanOrganizeSelection(personCards, diagram)) return;

    const snapshot = {
        boardId: board.id,
        projectId: board.projectId,
        diagram,
        modifiedAt: board.modifiedAt,
        nodeIds: new Set(personCards.map(node => node.id))
    };
    // Lines that would cross the board get a linked duplicate card instead.
    let order = Math.max(0, ...diagram.nodes.map(node => node.order || 0));
    const split = geneoSplitFamilyOccurrences(personCards, geneoExtractBoardFamilyGraph(personCards, diagram).units,
        source => ({ ...structuredClone(source), id: createRuntimeId('geneo-node'), order: ++order }));
    const originX = Math.min(...personCards.map(node => node.x));
    const originY = Math.min(...personCards.map(node => node.y));

    geneoOrganizeBusy = true;
    let plan;
    try
    {
        plan = await geneoPlanBoardFamilyLayout({
            personNodes: split.nodes,
            familyUnits: split.units,
            originX,
            originY,
            snapToGrid: diagram.canvas.snapToGrid,
            owner: 'geneo-organize',
            genderOf: node => diagram.people.find(person => person.id === node.personId)?.gender
        });
    }
    catch (error)
    {
        console.error('Geneograph Organize layout failed:', error);
        geneoToast('controls.couldNotArrangeSelectedPeopleTry');
        return;
    }
    finally
    {
        geneoOrganizeBusy = false;
    }

    const liveBoard = selectedGeneographBoard();
    const liveDiagram = selectedGeneographDiagram();
    if (!liveBoard || liveBoard.id !== snapshot.boardId || currentProjectId() !== snapshot.projectId
        || liveDiagram !== snapshot.diagram || liveBoard.modifiedAt !== snapshot.modifiedAt) return;

    const liveCards = personCards.map(card => getGeneographNode(card.id))
        .filter(node => node && node.type === 'person' && !geneoNodeEffectiveLocked(node));
    if (liveCards.length !== snapshot.nodeIds.size) return;

    const duplicates = split.duplicates.map(item => item.node);
    for (const node of [...liveCards, ...duplicates])
    {
        const target = plan?.positions?.get(node.id);
        if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return;
    }

    if (typeof geneoValidateLayoutPlacement === 'function')
    {
        const plannedRects = [...liveCards, ...duplicates].map(node =>
        {
            const target = plan.positions.get(node.id);
            return {
                id: node.id,
                left: target.x,
                top: target.y,
                right: target.x + (Number(node.width) || 220),
                bottom: target.y + (Number(node.height) || 100)
            };
        });
        if (!geneoValidateLayoutPlacement(plannedRects).valid)
        {
            geneoToast('controls.couldNotArrangeSelectedObjectsWithin');
            return;
        }
    }

    geneoPushHistory();
    liveDiagram.nodes.push(...duplicates);
    for (const node of [...liveCards, ...duplicates])
    {
        const target = plan.positions.get(node.id);
        node.x = target.x;
        node.y = target.y;
        snapshot.nodeIds.add(node.id);
    }
    // A duplicate takes over its person's lines in the family it stands in.
    for (const { node, sourceId, unitId } of split.duplicates)
    {
        for (const connection of liveDiagram.connections)
        {
            if ((connection.familyId || connection.id) !== unitId) continue;
            if (connection.source?.nodeId === sourceId) connection.source = { ...connection.source, nodeId: node.id };
            if (connection.target?.nodeId === sourceId) connection.target = { ...connection.target, nodeId: node.id };
        }
    }
    // A repeated family gets its own board family above the children moved
    // to it, joined to the copies of its parents.
    for (const unit of split.units.filter(item => item.familyCopyOf))
    {
        const copyOf = new Map(split.duplicates.filter(item => item.unitId === unit.id)
            .map(item => [item.sourceId, item.node.id]));
        const moved = new Set(unit.childNodeIds);
        const movedPeople = new Set(unit.childNodeIds.map(id => getGeneographNode(id)?.personId));
        const family = liveDiagram.families.find(item => item.id === unit.familyCopyOf);
        let familyId = unit.familyCopyOf;
        if (family)
        {
            const occurrence = { ...structuredClone(family), id: createRuntimeId('geneo-family'),
                children: family.children.filter(child => movedPeople.has(child.personId)) };
            family.children = family.children.filter(child => !movedPeople.has(child.personId));
            liveDiagram.families.push(occurrence);
            familyId = occurrence.id;
            const parents = unit.partnerNodeIds.map(id => getGeneographNode(id)).filter(Boolean).sort((a, b) => a.x - b.x);
            if (parents.length === 2)
                liveDiagram.connections.push(geneoCreateConnection('family-partner',
                    { nodeId: parents[0].id, port: 'right' }, { nodeId: parents[1].id, port: 'left' }, occurrence.id));
        }
        for (const connection of liveDiagram.connections)
        {
            if (connection.kind !== 'family-child' || (connection.familyId || connection.id) !== unit.familyCopyOf
                || !moved.has(connection.target?.nodeId)) continue;
            connection.familyId = familyId;
            connection.source = connection.source?.familyId
                ? { ...connection.source, familyId }
                : { ...connection.source, nodeId: copyOf.get(connection.source?.nodeId) || connection.source?.nodeId };
        }
    }
    liveDiagram.connections.forEach(connection =>
    {
        const endpoints = [
            ...geneoConnectionReferenceNodes(connection.source),
            ...geneoConnectionReferenceNodes(connection.target)
        ];
        if (!endpoints.length || !endpoints.every(ep => snapshot.nodeIds.has(ep.id))) return;
        connection.route = { mode: 'auto', waypoints: [] };
        if (typeof geneoNormalizeAutomaticConnectionPorts === 'function')
            geneoNormalizeAutomaticConnectionPorts(connection, liveDiagram);
    });
    touchGeneographBoard();
    if (duplicates.length) renderGeneographEditorPreserveScroll();
    else refreshGeneographNodesRetained(liveCards, { rebuildConnectors: true });
}

function geneoApplyBulkArrangement(nodes, command)
{
    if (command === 'organize')
    {
        geneoApplyOrganizeSelection(nodes);
        return;
    }
    const roots = geneoBulkArrangeRoots(nodes);
    if (roots.length < 2) return;
    const diagram = selectedGeneographDiagram();
    const moves = new Map();
    if (command === 'distributeGrid')
    {
        const gridDeltas = geneoPlanDistributeGrid(roots, diagram);
        const unitRects = [];
        const nodeRects = [];
        const worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000;
        const rectFor = (member, dx, dy) =>
        {
            const base = typeof geneoLayoutNodeBounds === 'function'
                ? geneoLayoutNodeBounds(member)
                : { left: member.x, top: member.y, right: member.x + member.width, bottom: member.y + member.height };
            return base ? {
                id: member.id,
                left: base.left + dx,
                top: base.top + dy,
                right: base.right + dx,
                bottom: base.bottom + dy
            } : null;
        };
        for (const root of roots)
        {
            const delta = gridDeltas.get(root.id);
            const dx = delta?.dx || 0;
            const dy = delta?.dy || 0;
            let uLeft = Infinity, uTop = Infinity, uRight = -Infinity, uBottom = -Infinity;
            geneoObjectGroupNodes([root.id]).forEach(node =>
            {
                const unlocked = !geneoNodeEffectiveLocked(node);
                const shifted = rectFor(node, unlocked ? dx : 0, unlocked ? dy : 0);
                if (shifted)
                {
                    nodeRects.push(shifted);
                    uLeft = Math.min(uLeft, shifted.left);
                    uTop = Math.min(uTop, shifted.top);
                    uRight = Math.max(uRight, shifted.right);
                    uBottom = Math.max(uBottom, shifted.bottom);
                }
                if (unlocked && (dx || dy)) moves.set(node.id, { dx, dy });
            });
            if (Number.isFinite(uLeft)) unitRects.push({ id: root.id, left: uLeft, top: uTop, right: uRight, bottom: uBottom });
        }
        const invalidNode = nodeRects.some(r =>
            !Number.isFinite(r.left) || !Number.isFinite(r.top)
            || !Number.isFinite(r.right) || !Number.isFinite(r.bottom)
            || r.left < -worldLimit || r.top < -worldLimit
            || r.right > worldLimit || r.bottom > worldLimit);
        const unitsValid = typeof geneoValidateLayoutPlacement === 'function'
            ? geneoValidateLayoutPlacement(unitRects, { worldLimit }).valid
            : true;
        if (invalidNode || !unitsValid)
        {
            geneoToast('controls.couldNotArrangeSelectedObjectsWithin');
            return;
        }
    }
    else
    {
        const x = command === 'distributeX' || ['left', 'centerX', 'right'].includes(command);
        const ordered = [...roots].sort((a, b) => (x ? a.x - b.x : a.y - b.y));
        const first = ordered[0];
        const last = ordered.at(-1);
        const position = new Map();
        if (command.startsWith('distribute'))
        {
            const start = x ? first.x : first.y;
            const end = x ? last.x + last.width : last.y + last.height;
            const total = ordered.reduce((sum, node) => sum + (x ? node.width : node.height), 0);
            const gap = Math.max(20, (end - start - total) / (ordered.length - 1));
            let cursor = start;
            ordered.forEach((node, index) =>
            {
                if (index > 0) position.set(node.id, cursor);
                cursor += (x ? node.width : node.height) + gap;
            });
        }
        else
        {
            const left = Math.min(...roots.map(node => node.x));
            const right = Math.max(...roots.map(node => node.x + node.width));
            const top = Math.min(...roots.map(node => node.y));
            const bottom = Math.max(...roots.map(node => node.y + node.height));
            roots.forEach(node => position.set(node.id, ({
                left, centerX: (left + right - node.width) / 2, right: right - node.width,
                top, centerY: (top + bottom - node.height) / 2, bottom: bottom - node.height
            })[command]));
        }
        roots.forEach(root =>
        {
            const target = position.get(root.id);
            if (target === undefined) return;
            const dx = x ? target - root.x : 0;
            const dy = x ? 0 : target - root.y;
            if (!dx && !dy) return;
            geneoObjectGroupNodes([root.id]).forEach(node =>
            {
                if (!geneoNodeEffectiveLocked(node)) moves.set(node.id, { dx, dy });
            });
        });
    }
    if (!moves.size) return;
    geneoPushHistory();
    diagram.connections.forEach(connection =>
    {
        if (connection.route?.mode !== 'manual') return;
        const sourceNodes = geneoConnectionReferenceNodes(connection.source);
        const targetNodes = geneoConnectionReferenceNodes(connection.target);
        const endpoints = [...sourceNodes, ...targetNodes];
        if (!endpoints.length || !endpoints.every(node => moves.has(node.id))) return;
        const delta = moves.get(endpoints[0].id);
        if (!endpoints.every(node => moves.get(node.id).dx === delta.dx && moves.get(node.id).dy === delta.dy)) return;
        connection.route.waypoints.forEach(point => { point.x += delta.dx; point.y += delta.dy; });
    });
    const moved = [];
    moves.forEach(({ dx, dy }, id) =>
    {
        const node = getGeneographNode(id);
        node.x += dx;
        node.y += dy;
        moved.push(node);
    });
    touchGeneographBoard();
    refreshGeneographNodesRetained(moved, { rebuildConnectors: true });
}

function bindGeneographGenericBulkControls(root = main)
{
    const selected = () => selectedGeneographNodes();
    const commitAppearance = (property, field, value) =>
    {
        const nodes = selected();
        const diagram = selectedGeneographDiagram();
        if (!diagram || !nodes.length || nodes.some(node => !geneoBulkNodeSupports(node, property))) return;
        if (nodes.every(node => geneoBulkNodeValue(node, property, field) === value)) return;
        geneoPushHistory();
        nodes.forEach(node => geneoUpdateBulkNodeAppearance(node, property, field, value, diagram));
        touchGeneographBoard();
        refreshGeneographNodesRetained(nodes);
    };
    root.querySelectorAll('[data-geneo-bulk-paint-hex]').forEach(input => input.addEventListener('change', () =>
    {
        if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(input.value.trim()))
        {
            input.setCustomValidity(geneoText('controls.enterAValidHexColor'));
            input.reportValidity();
            return;
        }
        input.setCustomValidity('');
        commitAppearance(input.dataset.geneoBulkPaintHex, 'color', normalizeGeneoHexColor(input.value));
    }));
    root.querySelectorAll('[data-geneo-bulk-paint-opacity]').forEach(input => input.addEventListener('change', () =>
    {
        if (input.value.trim() === '' || !input.checkValidity()) { input.reportValidity(); return; }
        commitAppearance(input.dataset.geneoBulkPaintOpacity, 'opacity', Number(input.value));
    }));
    root.querySelectorAll('[data-geneo-bulk-paint-toggle]').forEach(button => button.addEventListener('click', () =>
    {
        const property = button.dataset.geneoBulkPaintToggle;
        commitAppearance(property, 'enabled', selected().every(node =>
            geneoBulkNodeValue(node, property, 'enabled') === false));
    }));
    const bulkIcon = root.querySelector('[data-geneo-bulk-appearance="showIcon"]');
    if (bulkIcon) bulkIcon.indeterminate = bulkIcon.dataset.mixed === 'true';
    root.querySelectorAll('[data-geneo-bulk-appearance]').forEach(input => input.addEventListener('change', () =>
    {
        const property = input.dataset.geneoBulkAppearance;
        if (property === 'showIcon')
        {
            commitAppearance(property, '', input.checked);
            return;
        }
        if (property === 'strokePattern')
        {
            if (GENEO_LINE_PATTERNS.includes(input.value)) commitAppearance(property, '', input.value);
            return;
        }
        if (input.value.trim() === '' || !input.checkValidity()) { input.reportValidity(); return; }
        commitAppearance(property, '', Number(input.value));
    }));
    root.querySelector('[data-geneo-bulk-shape-kind]')?.addEventListener('change', event =>
    {
        const nodes = selected();
        const kind = event.currentTarget.value;
        if (!nodes.length || !nodes.every(node => node.type === 'shape')
            || !GENEO_SHAPE_KINDS.some(shape => shape.id === kind)
            || nodes.every(node => node.shapeKind === kind)) return;
        geneoPushHistory();
        nodes.forEach(node => { node.shapeKind = kind; });
        touchGeneographBoard();
        refreshGeneographNodesRetained(nodes);
    });
    root.querySelector('[data-geneo-bulk-node-reset]')?.addEventListener('click', () =>
    {
        const nodes = selected();
        if (!nodes.length || !nodes.some(geneoBulkNodeAppearanceIsDefault)) return;
        geneoPushHistory();
        const diagram = selectedGeneographDiagram();
        nodes.forEach(node => geneoResetBulkNodeAppearance(node, diagram));
        touchGeneographBoard();
        refreshGeneographNodesRetained(nodes);
    });
    root.querySelectorAll('[data-geneo-bulk-arrange]').forEach(button => button.addEventListener('click', () =>
        geneoApplyBulkArrangement(selected(), button.dataset.geneoBulkArrange)));
    root.querySelectorAll('[data-geneo-bulk-action]').forEach(button => button.addEventListener('click', () =>
    {
        const action = button.dataset.geneoBulkAction;
        const nodes = selected();
        const connections = selectedGeneographConnections();
        const targets = action === 'lock' || action === 'unlock' ? geneoObjectGroupNodes()
            : [...geneoObjectGroupNodes(), ...connections];
        const property = action === 'show' || action === 'hide' ? 'visible' : 'locked';
        const value = action === 'show' || action === 'lock';
        if ((!nodes.length && !connections.length) || !targets.length
            || targets.every(item => item[property] === value)) return;
        geneoPushHistory();
        targets.forEach(item => { item[property] = value; });
        touchGeneographBoard();
        const groupNodes = geneoObjectGroupNodes();
        if (connections.length || property === 'visible')
            refreshGeneographConnectionsRetained(connections, { refreshSidebar: true });
        if (groupNodes.length)
            refreshGeneographNodesRetained(groupNodes, { rebuildConnectors: property === 'visible', refreshSidebar: !connections.length });
    }));
}
