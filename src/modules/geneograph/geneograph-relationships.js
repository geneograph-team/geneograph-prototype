function findGeneographFamilyForPartners(firstPersonId, secondPersonId)
{
    return selectedGeneographDiagram()?.families.find(family => family.partnerIds.length === 2 && family.partnerIds.includes(firstPersonId) && family.partnerIds.includes(secondPersonId)) || null;
}

function geneoPersonIdForNode(nodeId)
{
    const node = getGeneographNode(nodeId); return node?.type === 'person' ? node.personId : null;
}

function geneoHasAncestor(ancestorId, personId, seen = new Set())
{
    if (ancestorId === personId) return true;
    if (seen.has(personId)) return false;
    seen.add(personId);
    const parentFamilies = selectedGeneographDiagram().families.filter(family => family.children.some(child => child.personId === personId));
    return parentFamilies.some(family => family.partnerIds.some(parentId => geneoHasAncestor(ancestorId, parentId, seen)));
}

function geneoSiblingFamilyForPerson(personId)
{
    const diagram = selectedGeneographDiagram();
    return diagram?.families.find(family =>
        family.partnerIds.length === 0
        && family.children.some(child => child.personId === personId)
        && diagram.connections.some(connection => connection.kind === 'family-sibling' && connection.familyId === family.id)
    ) || null;
}

function geneoEnsureSiblingFamily(firstPersonId, secondPersonId)
{
    const diagram = selectedGeneographDiagram();
    const firstFamily = geneoSiblingFamilyForPerson(firstPersonId);
    const secondFamily = geneoSiblingFamilyForPerson(secondPersonId);
    let family = firstFamily || secondFamily;
    if (!family)
    {
        family = {
            id: createRuntimeId('geneo-family'),
            partnerIds: [],
            children: [],
            relationshipType: 'Sibling relationship',
            relationshipStatus: 'active',
           
            events: []
        };
        diagram.families.push(family);
    }
    if (firstFamily && secondFamily && firstFamily.id !== secondFamily.id)
    {
        secondFamily.children.forEach(child =>
        {
            if (!firstFamily.children.some(item => item.personId === child.personId)) firstFamily.children.push({ ...child });
        });
        diagram.connections.forEach(connection =>
        {
            if (connection.kind === 'family-sibling' && connection.familyId === secondFamily.id) connection.familyId = firstFamily.id;
        });
        diagram.families = diagram.families.filter(item => item.id !== secondFamily.id);
        family = firstFamily;
    }
    [firstPersonId, secondPersonId].forEach(personId =>
    {
        if (!family.children.some(child => child.personId === personId)) family.children.push({ personId, parentageType: 'unknown' });
    });
    return family;
}

function createGeneographSiblingRelationship(firstPersonId, secondPersonId, source, target)
{
    const family = geneoEnsureSiblingFamily(firstPersonId, secondPersonId);
    selectedGeneographDiagram().connections.push(geneoCreateConnection('family-sibling', source, target, family.id));
    return family;
}

function rebuildGeneographSiblingFamily(familyId)
{
    geneoRebuildSiblingFamily(selectedGeneographDiagram(), familyId);
}

// The sibling family of a diagram lists exactly the people its sibling lines join.
function geneoRebuildSiblingFamily(diagram, familyId)
{
    const family = diagram?.families.find(item => item.id === familyId);
    if (!diagram || !family) return;
    const siblingConnections = diagram.connections.filter(connection => connection.kind === 'family-sibling' && connection.familyId === familyId);
    if (!siblingConnections.length)
    {
        diagram.families = diagram.families.filter(item => item.id !== familyId);
        return;
    }
    const personIds = new Set();
    siblingConnections.forEach(connection =>
    {
        [connection.source?.nodeId, connection.target?.nodeId].forEach(nodeId =>
        {
            const node = diagram.nodes.find(item => item.id === nodeId);
            const personId = node?.type === 'person' ? node.personId : null;
            if (personId) personIds.add(personId);
        });
    });
    family.children = [...personIds].map(personId => ({ personId, parentageType: 'unknown' }));
}

// A visual line ends on a card or on another line. A couple's point stands for their partner line.
function geneoVisualConnectionResult(source, target)
{
    const [from, to] = [source, target].map(reference => reference.familyId
        ? { connectionId: geneoPartnerConnectionForFamily(reference.familyId)?.id } : reference);
    if ([from, to].some(reference => !getGeneographNode(reference.nodeId) && !getGeneographConnection(reference.connectionId)))
        return { valid: false, reason: geneoText('connect.reasons.cannotConnect') };
    if (from.connectionId && from.connectionId === to.connectionId)
        return { valid: false, reason: geneoText('connect.reasons.selfConnection') };
    return { valid: true, kind: 'visual', source: from, target: to };
}

const geneoConnectionLookup = { personIdForNode: nodeId => geneoPersonIdForNode(nodeId),
    hasAncestor: (ancestorId, personId) => geneoHasAncestor(ancestorId, personId) };

// The same answers from maps, for checking many connection points at once. It holds
// only while the diagram's people, cards and families stay unchanged.
function geneoIndexedConnectionLookup(diagram)
{
    const personByNode = new Map(diagram.nodes.map(node => [node.id, node.type === 'person' ? node.personId : null]));
    const parentsByChild = new Map();
    for (const family of diagram.families)
        for (const { personId } of family.children)
            parentsByChild.set(personId, [...parentsByChild.get(personId) || [], ...family.partnerIds]);
    const hasAncestor = (ancestorId, personId, seen = new Set()) =>
    {
        if (ancestorId === personId) return true;
        if (seen.has(personId)) return false;
        seen.add(personId);
        return (parentsByChild.get(personId) || []).some(parentId => hasAncestor(ancestorId, parentId, seen));
    };
    return { personIdForNode: nodeId => personByNode.get(nodeId) || null, hasAncestor };
}

function canCreateGeneographConnection(source, target, purpose = 'automatic', { personIdForNode, hasAncestor } = geneoConnectionLookup)
{
    if (!source || !target) return { valid: false, reason: geneoText('connect.reasons.chooseTwoPoints') };
    if (source.nodeId && source.nodeId === target.nodeId) return { valid: false, reason: geneoText('connect.reasons.selfConnection') };
    if (purpose === 'visual' || source.connectionId || target.connectionId) return geneoVisualConnectionResult(source, target);
    const sourcePersonId = personIdForNode(source.nodeId); const targetPersonId = personIdForNode(target.nodeId);
    if (source.familyId && targetPersonId && target.port === 'top')
    {
        const family = getGeneographFamily(source.familyId);
        if (!family) return { valid: false, reason: geneoText('connect.reasons.familyUnavailable') };
        if (family.children.some(child => child.personId === targetPersonId)) return { valid: false, reason: geneoText('connect.reasons.childInFamily') };
        if (family.partnerIds.some(parentId => hasAncestor(targetPersonId, parentId))) return { valid: false, reason: geneoText('connect.reasons.ancestryCycle') };
        return { valid: true, kind: 'family-child', familyId: source.familyId, childPersonId: targetPersonId, childReference: target };
    }
    if (target.familyId && sourcePersonId && source.port === 'top')
    {
        const family = getGeneographFamily(target.familyId);
        if (!family) return { valid: false, reason: geneoText('connect.reasons.familyUnavailable') };
        if (family.children.some(child => child.personId === sourcePersonId)) return { valid: false, reason: geneoText('connect.reasons.childInFamily') };
        if (family.partnerIds.some(parentId => hasAncestor(sourcePersonId, parentId))) return { valid: false, reason: geneoText('connect.reasons.ancestryCycle') };
        return { valid: true, kind: 'family-child', familyId: target.familyId, childPersonId: sourcePersonId, childReference: source };
    }
    if (sourcePersonId && targetPersonId)
    {
        if (source.port === 'top' && target.port === 'top')
        {
            if (hasAncestor(sourcePersonId, targetPersonId) || hasAncestor(targetPersonId, sourcePersonId)) return { valid: false, reason: geneoText('connect.reasons.ancestorsNotSiblings') };
            const sourceFamily = geneoSiblingFamilyForPerson(sourcePersonId);
            const targetFamily = geneoSiblingFamilyForPerson(targetPersonId);
            if (sourceFamily && targetFamily && sourceFamily.id === targetFamily.id) return { valid: false, reason: geneoText('connect.reasons.siblingExists') };
            return { valid: true, kind: 'family-sibling', sourcePersonId, targetPersonId };
        }
        const horizontal = ['left', 'right'].includes(source.port) && ['left', 'right'].includes(target.port) && source.port !== target.port;
        if (horizontal)
        {
            if (hasAncestor(sourcePersonId, targetPersonId) || hasAncestor(targetPersonId, sourcePersonId)) return { valid: false, reason: geneoText('connect.reasons.ancestorsNotPartners') };
            if (findGeneographFamilyForPartners(sourcePersonId, targetPersonId)) return { valid: false, reason: geneoText('connect.reasons.partnerExists') };
            return { valid: true, kind: 'family-partner', sourcePersonId, targetPersonId };
        }
        const sourceIsParent = source.port === 'bottom' && target.port === 'top';
        const targetIsParent = target.port === 'bottom' && source.port === 'top';
        if (sourceIsParent || targetIsParent)
        {
            const parentPersonId = sourceIsParent ? sourcePersonId : targetPersonId; const childPersonId = sourceIsParent ? targetPersonId : sourcePersonId;
            if (hasAncestor(childPersonId, parentPersonId)) return { valid: false, reason: geneoText('connect.reasons.ancestryCycle') };
            if (selectedGeneographDiagram().families.some(family => family.partnerIds.includes(parentPersonId) && family.children.some(child => child.personId === childPersonId))) return { valid: false, reason: geneoText('connect.reasons.parentChildExists') };
            return {
                valid: true,
                kind: 'family-child',
                parentPersonId,
                childPersonId,
                parentReference: sourceIsParent ? source : target,
                childReference: sourceIsParent ? target : source
            };
        }
        return { valid: false, reason: geneoText('connect.reasons.usePorts') };
    }
    return geneoVisualConnectionResult(source, target);
}

function geneoEnsurePartnerFamily(firstPersonId, secondPersonId)
{
    const diagram = selectedGeneographDiagram();
    let family = findGeneographFamilyForPartners(firstPersonId, secondPersonId);
    if (!family)
    {
        family = { id: createRuntimeId('geneo-family'), partnerIds: [firstPersonId, secondPersonId], children: [], relationshipType: 'Married', relationshipStatus: 'active', events: [] };
        family.events.push(createRelationshipEvent('MARR', 'Marriage', { id: family.id + '-start', typeLabel: 'Civil' }));
        diagram.families.push(family);
    }
    return family;
}

function createGeneographPartnerRelationship(firstPersonId, secondPersonId, source, target)
{
    const diagram = selectedGeneographDiagram();
    const family = geneoEnsurePartnerFamily(firstPersonId, secondPersonId);
    if (!diagram.connections.some(item => item.kind === 'family-partner' && item.familyId === family.id)) diagram.connections.push(geneoCreateConnection('family-partner', source, target, family.id));
    return family;
}

function geneoBoardParentageValue(type)
{
    return !type || type === 'Unknown parentage' ? 'unknown' : type.toLowerCase();
}

function geneoChildParentageType(child, parentId)
{
    return child?.parentChildTypes?.[parentId] || child?.parentageType || 'unknown';
}

// Parents recorded as biological for this child in any family on the canvas.
function geneoBiologicalParentIds(childId)
{
    return [...new Set(selectedGeneographDiagram().families.flatMap(family =>
    {
        const child = family.children.find(item => item.personId === childId);
        return child ? family.partnerIds.filter(id => geneoChildParentageType(child, id) === 'biological') : [];
    }))];
}

// A couple records a type for each parent; parentageType then repeats the first parent's type.
function setGeneographParentageType(family, childId, parentId, type)
{
    const child = family.children.find(item => item.personId === childId);
    const value = geneoBoardParentageValue(type);
    if (!child || !family.partnerIds.includes(parentId) || geneoChildParentageType(child, parentId) === value) return false;
    if (family.partnerIds.length === 1)
    {
        child.parentageType = value;
        delete child.parentChildTypes;
        return true;
    }
    child.parentChildTypes = Object.fromEntries(family.partnerIds.map(id =>
        [id, id === parentId ? value : geneoChildParentageType(child, id)]));
    child.parentageType = child.parentChildTypes[family.partnerIds[0]];
    return true;
}

// New parent links start as biological. A parent who cannot be the child's biological
// parent stays unknown. Returns whether any did.
function geneoSetDefaultParentage(family, childId)
{
    let parentageUnknown = false;
    for (const parentId of family.partnerIds)
    {
        if (geneoBiologicalParentText(childId, getGeneographPerson(parentId)?.gender, parentId)) parentageUnknown = true;
        else setGeneographParentageType(family, childId, parentId, 'Biological');
    }
    return parentageUnknown;
}

// Returns whether a new parent link had to stay unknown.
function addGeneographChildToFamily(familyId, childPersonId, target)
{
    const diagram = selectedGeneographDiagram(); const family = getGeneographFamily(familyId); if (!family) return false;
    const added = !family.children.some(child => child.personId === childPersonId);
    if (added) family.children.push({ personId: childPersonId, parentageType: 'unknown' });
    if (!diagram.connections.some(item => item.kind === 'family-child' && item.familyId === familyId && item.target.nodeId === target.nodeId)) diagram.connections.push(geneoCreateConnection('family-child', { familyId, port: 'bottom' }, target, familyId));
    return added && geneoSetDefaultParentage(family, childPersonId);
}

function geneoEnsureSingleParentFamily(parentPersonId)
{
    const diagram = selectedGeneographDiagram();
    let family = diagram.families.find(item => item.partnerIds.length === 1 && item.partnerIds[0] === parentPersonId);
    if (!family)
    {
        family = { id: createRuntimeId('geneo-family'), partnerIds: [parentPersonId], children: [], relationshipType: 'Unknown relationship', relationshipStatus: 'active', events: [] }; diagram.families.push(family);
    }
    return family;
}

function createGeneographParentChildRelationship(parentPersonId, childPersonId, source, target)
{
    const diagram = selectedGeneographDiagram();
    const family = geneoEnsureSingleParentFamily(parentPersonId);
    const parentageUnknown = addGeneographChildToFamily(family.id, childPersonId, target);
    const connection = diagram.connections.find(item => item.kind === 'family-child' && item.familyId === family.id && item.target.nodeId === target.nodeId);
    if (connection && !connection.source.nodeId) connection.source = { ...source };
    return { family, parentageUnknown };
}

function geneoCreateConnection(kind, source, target, familyId = null)
{
    geneoConnectionToolStyle();
    const overrides = { ...geneoConnectionToolRuntime.overrides };
    if (overrides.line) overrides.line = { ...overrides.line };
    if (kind !== 'visual') delete overrides.arrows;
    return { id: createRuntimeId('geneo-connection'), kind, familyId, source: { ...source }, target: { ...target }, visible: true, style: overrides, route: { mode: 'auto', waypoints: [] } };
}

// Returns false when nothing was connected, otherwise whether new parentage had to stay unknown.
function commitGeneographConnection(source, target)
{
    const result = canCreateGeneographConnection(source, target, geneoConnectionToolRuntime.purpose); if (!result.valid)
    {
        geneoConnectionToolRuntime.offerVisual = geneoConnectionToolRuntime.purpose !== 'visual'
            && canCreateGeneographConnection(source, target, 'visual').valid;
        showToast(result.reason); return false;
    }
    const diagram = selectedGeneographDiagram();
    const duplicate = geneoConnectionCandidateExists(result.source || source, result.target || target, result.kind);
    if (duplicate)
    {
        geneoToast('connect.exists'); return false;
    }
    geneoPushHistory();
    let parentageUnknown = false;
    if (result.kind === 'family-partner') createGeneographPartnerRelationship(result.sourcePersonId, result.targetPersonId, source, target);
    else if (result.kind === 'family-sibling') createGeneographSiblingRelationship(result.sourcePersonId, result.targetPersonId, source, target);
    else if (result.kind === 'family-child' && result.familyId) parentageUnknown = addGeneographChildToFamily(result.familyId, result.childPersonId, result.childReference);
    else if (result.kind === 'family-child') ({ parentageUnknown } = createGeneographParentChildRelationship(result.parentPersonId, result.childPersonId, result.parentReference, result.childReference));
    else diagram.connections.push(geneoCreateConnection('visual', result.source, result.target));
    touchGeneographBoard(); return { parentageUnknown };
}

// Turns family lines into visual ones that look the same.
function makeGeneographConnectionsVisual(connections)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram) return;
    const routes = geneoFamilyChildBusGroups();
    const result = geneoConvertLinesToVisual(diagram, connections,
        { measure: connection => geneoConnectionPoints(connection, routes), beforeChange: geneoPushHistory });
    if (result.error) { geneoToast(result.error); return; }
    if (!result.plans.length) return;
    // A family line may go around cards where a visual one would not: keep its drawn route.
    const visualRoutes = geneoFamilyChildBusGroups();
    for (const { connection, points } of result.plans)
    {
        const drawn = geneoConnectionPoints(connection, visualRoutes);
        if (drawn.length === points.length && drawn.every((point, index) =>
            Math.hypot(point.x - points[index].x, point.y - points[index].y) < 1)) continue;
        connection.route = { mode: 'manual', waypoints: points.slice(1, -1).map(point => ({ ...point })) };
    }
    if (result.alsoConverted) geneoToast('makeVisual.attachedToo', { count: result.alsoConverted });
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

// Turns family lines of a diagram into visual ones, with no history or drawing, so
// Sync can do the same on the canvas it is about to save. A partner line takes the
// rest of its family with it: a line attached to a visual line is visual. Lines of
// a couple then start from the middle of the line between the parents.
// `measure` records each line's points before it changes; `beforeChange` runs once
// the lines are known to convert. Returns the converted lines, or why it cannot.
function geneoConvertLinesToVisual(diagram, connections, { measure = null, beforeChange = null } = {})
{
    const selectedIds = new Set(connections.filter(connection => connection.kind !== 'visual').map(connection => connection.id));
    if (!selectedIds.size) return { plans: [], alsoConverted: 0 };
    const coupleIds = new Set(connections.filter(connection => connection.kind === 'family-partner' && connection.familyId)
        .map(connection => connection.familyId));
    const converted = diagram.connections.filter(connection => selectedIds.has(connection.id)
        || connection.kind !== 'visual' && coupleIds.has(connection.familyId));
    const nodeById = id => diagram.nodes.find(node => node.id === id) || null;
    const personIdForNode = id => { const node = nodeById(id); return node?.type === 'person' ? node.personId : null; };
    const visualEnd = reference =>
    {
        if (!reference.familyId) return { ...reference };
        const couple = geneoPartnerLine(diagram, reference.familyId);
        if (couple) return { connectionId: couple.id };
        const parents = geneoFamilyPartnerNodes(diagram.families.find(family => family.id === reference.familyId), diagram);
        return parents.length === 1 ? { nodeId: parents[0].id, port: 'bottom' } : null;
    };
    const plans = converted.map(connection =>
    {
        const ends = geneoConnectionEnds(connection, nodeById);
        return { connection, familyId: connection.familyId, kind: connection.kind, points: measure ? measure(connection) : null,
            source: visualEnd(ends.source), target: visualEnd(ends.target) };
    });
    if (plans.some(plan => !plan.source || !plan.target)) return { error: 'makeVisual.needsParent' };
    const exists = (source, target) => diagram.connections.some(connection => connection.kind === 'visual'
        && (geneoConnectionReferencesMatch(connection.source, source) && geneoConnectionReferencesMatch(connection.target, target)
        || geneoConnectionReferencesMatch(connection.source, target) && geneoConnectionReferencesMatch(connection.target, source)));
    if (plans.some(plan => exists(plan.source, plan.target))) return { error: 'connect.exists' };
    beforeChange?.();
    for (const { connection, kind, familyId, source, target } of plans)
    {
        Object.assign(connection, { kind: 'visual', familyId: null, source, target });
        if (kind === 'family-child' && familyId) connection.branchId = familyId;
        if (diagram.connectionDefaults?.arrows !== 'none') connection.style = { ...connection.style, arrows: 'none' };
        delete connection.showRelationshipDates;
    }
    diagram.families = diagram.families.filter(family => !coupleIds.has(family.id));
    for (const family of diagram.families)
    {
        const childIds = new Set(plans.filter(plan => plan.kind === 'family-child' && plan.familyId === family.id)
            .map(plan => personIdForNode(plan.target.nodeId)));
        if (!childIds.size) continue;
        diagram.connections.filter(connection => connection.kind === 'family-child' && connection.familyId === family.id)
            .forEach(connection => childIds.delete(personIdForNode(connection.target.nodeId)));
        family.children = family.children.filter(child => !childIds.has(child.personId));
    }
    new Set(plans.filter(plan => plan.kind === 'family-sibling').map(plan => plan.familyId))
        .forEach(familyId => geneoRebuildSiblingFamily(diagram, familyId));
    return { plans, alsoConverted: plans.length - selectedIds.size };
}

function geneoConnectionPersonNodes(connection)
{
    return [connection?.source, connection?.target].map(reference => getGeneographNode(reference?.nodeId))
        .filter(node => node?.type === 'person');
}

// The two people a line joins: one line between two different people's cards.
function geneoConnectionCouple(connection)
{
    const nodes = geneoConnectionPersonNodes(connection);
    return ['visual', 'family-partner'].includes(connection?.kind) && nodes.length === 2
        && nodes[0].personId !== nodes[1].personId ? nodes : null;
}

// Every family meaning the selected visual lines can have. A choice names the
// line between two parents or the parent's card, and each child's line and card.
function geneoFamilyLineChoices(connections)
{
    if (!connections.length || connections.some(connection => connection.kind !== 'visual')) return [];
    const diagram = selectedGeneographDiagram();
    const fullName = node => geneoPersonDisplayName(getGeneographPerson(node.personId) || {});
    const people = connections.flatMap(geneoConnectionPersonNodes);
    // People with the same name are told apart by gender.
    const name = node => people.some(other => other.personId !== node.personId && fullName(other) === fullName(node))
        ? `${fullName(node)} (${geneoGenderLabel(getGeneographPerson(node.personId)?.gender)})` : fullName(node);
    const names = nodes => new Intl.ListFormat(i18nLanguage(), { type: 'conjunction' }).format(nodes.map(name));
    const childOf = (connection, couple) =>
    {
        const [node] = geneoConnectionPersonNodes(connection);
        return node && !couple.some(parent => parent.personId === node.personId) ? { connection, node } : null;
    };
    const attachedTo = host => connection => connection.kind === 'visual'
        && [connection.source, connection.target].some(reference => reference?.connectionId === host.id);
    const reasonFor = (kind, parents, children = []) =>
    {
        const check = (source, target) => canCreateGeneographConnection(source, target).reason || '';
        const [first, second] = parents;
        if (kind === 'partners' || kind === 'siblings')
        {
            const ports = kind === 'partners' ? ['right', 'left'] : ['top', 'top'];
            const reason = check({ nodeId: first.id, port: ports[0] }, { nodeId: second.id, port: ports[1] });
            if (reason) return reason;
        }
        for (const { node } of children)
            for (const parent of parents)
            {
                const reason = check({ nodeId: parent.id, port: 'bottom' }, { nodeId: node.id, port: 'top' });
                if (reason) return reason;
            }
        return '';
    };
    const uniqueChildren = children => new Set(children.map(child => child.node.personId)).size === children.length;
    const coupleChoice = (host, children) =>
    {
        const parents = geneoConnectionCouple(host);
        const convertsHost = host.kind === 'visual';
        return { kind: 'child', host, parents, children,
            label: geneoText('makeFamily.couple', { parents: names(parents), children: names(children.map(child => child.node)), count: children.length }),
            note: convertsHost ? geneoText('makeFamily.coupleToo', { parents: names(parents) }) : '',
            reason: reasonFor(convertsHost ? 'partners' : 'child', parents, children) };
    };
    const parentChoice = (parent, children) => ({ kind: 'child', parents: [parent], children,
        label: geneoText('makeFamily.parent', { parent: name(parent), children: names(children.map(child => child.node)), count: children.length }),
        reason: reasonFor('child', [parent], children) });

    // Lines to children of one couple, with or without the line between the parents.
    const selected = new Set(connections);
    const hosts = new Set(connections.flatMap(connection => [connection.source?.connectionId, connection.target?.connectionId].filter(Boolean)));
    if (hosts.size)
    {
        const host = hosts.size === 1 ? getGeneographConnection([...hosts][0]) : null;
        const couple = geneoConnectionCouple(host);
        if (!couple) return [];
        const lines = connections.filter(connection => connection !== host);
        const children = lines.map(connection => childOf(connection, couple));
        return children.every(Boolean) && uniqueChildren(children) ? [coupleChoice(host, children)] : [];
    }
    const couples = connections.map(geneoConnectionCouple);
    if (!couples.every(Boolean)) return [];
    if (connections.length === 1)
    {
        const [connection] = connections;
        const [first, second] = couples[0];
        const pair = kind => ({ kind, host: connection, parents: [first, second], children: [],
            label: geneoText(`makeFamily.${kind}`, { names: names([first, second]) }), reason: reasonFor(kind, [first, second]) });
        const children = diagram.connections.filter(attachedTo(connection)).map(item => childOf(item, couples[0])).filter(Boolean);
        return [pair('partners'),
            ...(children.length && uniqueChildren(children) ? [{ ...coupleChoice(connection, children), note: '',
                label: geneoText('makeFamily.partnersWithChildren', { parents: names([first, second]),
                    children: names(children.map(child => child.node)), count: children.length }) }] : []),
            parentChoice(first, [{ connection, node: second }]),
            parentChoice(second, [{ connection, node: first }]),
            pair('siblings')];
    }
    // A shared line from one parent's card.
    const parent = couples[0].find(node => couples.every(couple => couple.includes(node)));
    const children = parent ? couples.map((couple, index) => ({ connection: connections[index], node: couple.find(node => node !== parent) })) : [];
    return parent && selected.size === children.length && uniqueChildren(children) ? [parentChoice(parent, children)] : [];
}

// Gives visual lines the chosen family meaning. Ends move to the card sides a
// family line uses; a drawn route stays only when its ends did not have to move.
function makeGeneographConnectionsFamily(choice)
{
    if (!choice || choice.reason) return false;
    const { kind, host, parents, children } = choice;
    geneoPushHistory();
    const convert = (connection, nextKind, familyId, source, target) =>
    {
        const samePort = (before, after) => before?.nodeId === after.nodeId && before?.port === after.port
            || Boolean(after.familyId && before?.connectionId && before.at === undefined);
        const reversed = connection.target?.nodeId === source.nodeId && Boolean(source.nodeId)
            || Boolean(source.familyId && connection.target?.connectionId);
        const [from, to] = reversed ? [connection.target, connection.source] : [connection.source, connection.target];
        if (!samePort(from, source) || !samePort(to, target)) connection.route = { mode: 'auto', waypoints: [] };
        else if (reversed) connection.route.waypoints.reverse();
        Object.assign(connection, { kind: nextKind, familyId, source, target });
        delete connection.branchId;
        delete connection.style.arrows;
    };
    const [first, second] = parents;
    let family = null;
    if (host?.kind === 'visual')
    {
        const [left, right] = first.x + first.width / 2 <= second.x + second.width / 2 ? [first, second] : [second, first];
        if (kind === 'siblings')
            convert(host, 'family-sibling', geneoEnsureSiblingFamily(first.personId, second.personId).id,
                { nodeId: first.id, port: 'top' }, { nodeId: second.id, port: 'top' });
        else
        {
            family = geneoEnsurePartnerFamily(left.personId, right.personId);
            convert(host, 'family-partner', family.id, { nodeId: left.id, port: 'right' }, { nodeId: right.id, port: 'left' });
        }
    }
    else if (host) family = getGeneographFamily(host.familyId);
    let parentageUnknown = false;
    if (children.length)
    {
        family ||= geneoEnsureSingleParentFamily(first.personId);
        for (const { connection, node } of children)
        {
            convert(connection, 'family-child', family.id,
                host ? { familyId: family.id, port: 'bottom' } : { nodeId: first.id, port: 'bottom' }, { nodeId: node.id, port: 'top' });
            family.children.push({ personId: node.personId, parentageType: 'unknown' });
            if (geneoSetDefaultParentage(family, node.personId)) parentageUnknown = true;
        }
    }
    if (parentageUnknown) showToast(peopleText('relationships.parentageUnknown'));
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    return true;
}

// Lines cannot stay attached to a line that is gone. Returns how many were removed.
function geneoRemoveUnattachedLines(diagram)
{
    const total = diagram.connections.length;
    for (let size = -1; size !== diagram.connections.length;)
    {
        size = diagram.connections.length;
        const ids = new Set(diagram.connections.map(connection => connection.id));
        diagram.connections = diagram.connections.filter(connection => [connection.source, connection.target]
            .every(reference => !reference?.connectionId || ids.has(reference.connectionId)));
    }
    return total - diagram.connections.length;
}

// A child whose last line to the family is gone leaves it. Another card of the child may keep one.
function geneoDetachUnlinkedChild(diagram, familyId, childId)
{
    const family = diagram.families.find(item => item.id === familyId);
    if (!family || diagram.connections.some(item => item.kind === 'family-child' && item.familyId === familyId
        && geneoPersonIdForNode(item.target.nodeId) === childId)) return;
    family.children = family.children.filter(child => child.personId !== childId);
}

function removeGeneographRelationship(connectionId)
{
    const diagram = selectedGeneographDiagram(); const connection = getGeneographConnection(connectionId); if (!connection) return;
    diagram.connections = diagram.connections.filter(item => item.id !== connectionId);
    if (connection.kind === 'family-partner' && connection.familyId)
    {
        const family = getGeneographFamily(connection.familyId);
        diagram.connections = diagram.connections.filter(item => item.familyId !== connection.familyId);
        diagram.families = diagram.families.filter(item => item.id !== connection.familyId);
    }
    else if (connection.kind === 'family-child' && connection.familyId)
    {
        const family = getGeneographFamily(connection.familyId); const childId = geneoPersonIdForNode(connection.target.nodeId);
        if (family && childId) geneoDetachUnlinkedChild(diagram, family.id, childId);
        if (family && !family.partnerIds.length && !family.children.length) diagram.families = diagram.families.filter(item => item.id !== family.id);
    }
    else if (connection.kind === 'family-sibling' && connection.familyId)
    {
        rebuildGeneographSiblingFamily(connection.familyId);
    }
}

function geneoObjectGroupNodes(nodeIds = [...geneoSelectedNodeIdSet()])
{
    const diagram = selectedGeneographDiagram();
    if (!diagram) return [];
    const included = new Set(nodeIds);
    let changed = true;
    while (changed)
    {
        changed = false;
        diagram.nodes.forEach(node =>
        {
            if (node.parentPanelId && included.has(node.parentPanelId) && !included.has(node.id))
            {
                included.add(node.id);
                changed = true;
            }
        });
    }
    return diagram.nodes.filter(node => included.has(node.id));
}

// Lines among copied cards come with them, with the families they draw (#935):
// a line whose cards, couple or host line are all copied. Each family keeps only
// the members its copied lines join, so no copy refers to a card left behind.
function geneoSnapshotConnections(diagram, nodes)
{
    const nodeIds = new Set(nodes.map(node => node.id));
    const personOf = new Map(nodes.filter(node => node.type === 'person').map(node => [node.id, node.personId]));
    let connections = diagram.connections.filter(connection =>
        geneoReferenceMovesWithNodes(connection.source, nodeIds) && geneoReferenceMovesWithNodes(connection.target, nodeIds));
    const joined = new Map();
    const join = (familyId, role, personId) =>
    {
        if (!familyId || !personId) return;
        if (!joined.has(familyId)) joined.set(familyId, { partners: new Set(), children: new Set() });
        joined.get(familyId)[role].add(personId);
    };
    for (const connection of connections)
    {
        const { familyId, source, target } = connection;
        if (connection.kind === 'family-partner')
        {
            join(familyId, 'partners', personOf.get(source.nodeId));
            join(familyId, 'partners', personOf.get(target.nodeId));
        }
        else if (connection.kind === 'family-child')
        {
            const parents = source.familyId
                ? geneoFamilyPartnerNodes(getGeneographFamily(source.familyId), diagram) : [getGeneographNode(source.nodeId)];
            parents.forEach(node => join(familyId, 'partners', personOf.get(node?.id)));
            join(familyId, 'children', personOf.get(target.nodeId));
        }
        else if (connection.kind === 'family-sibling')
        {
            join(familyId, 'children', personOf.get(source.nodeId));
            join(familyId, 'children', personOf.get(target.nodeId));
        }
    }
    const families = diagram.families.filter(family => joined.has(family.id)).map(family =>
    {
        const { partners, children } = joined.get(family.id);
        return geneoKeepFamilyMembers(structuredClone(family), personId => partners.has(personId) || children.has(personId));
    }).filter(geneoFamilyStands);
    const familyIds = new Set(families.map(family => family.id));
    connections = connections.filter(connection => !connection.familyId || familyIds.has(connection.familyId));
    const resolvable = geneoResolvableConnectionIds(connections, nodeIds, familyIds);
    return { families, connections: connections.filter(connection => resolvable.has(connection.id)) };
}

function geneoObjectSnapshot(nodes)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || !nodes.length) return null;
    const personIds = new Set(nodes.filter(node => node.type === 'person').map(node => node.personId));
    const assetIds = new Set(nodes.filter(node => node.type === 'image' && node.imageRef?.scope === 'board').map(node => node.imageRef.id));
    diagram.people.forEach(person =>
    {
        if (personIds.has(person.id) && person.photoAssetId) assetIds.add(person.photoAssetId);
    });
    return structuredClone({
        boardId: selectedGeneographBoard().id,
        nodes,
        people: diagram.people.filter(person => personIds.has(person.id)),
        assets: (diagram.assets || []).filter(asset => assetIds.has(asset.id)),
        ...geneoSnapshotConnections(diagram, nodes),
        pasteCount: 0
    });
}

function copyGeneographSelection()
{
    const snapshot = geneoObjectSnapshot(geneoObjectGroupNodes());
    if (!snapshot) return false;
    geneoObjectClipboard = { ...snapshot, mode: 'copy' };
    return true;
}

// Keeps the family members `keep` accepts, with their parentage to the parents that stay.
function geneoKeepFamilyMembers(family, keep)
{
    family.partnerIds = family.partnerIds.filter(keep);
    family.children = family.children.filter(child => keep(child.personId));
    for (const child of family.children)
    {
        if (!child.parentChildTypes) continue;
        for (const parentId of Object.keys(child.parentChildTypes))
            if (!family.partnerIds.includes(parentId)) delete child.parentChildTypes[parentId];
        if (family.partnerIds.length === 1)
        {
            child.parentageType = child.parentChildTypes[family.partnerIds[0]] || child.parentageType;
            delete child.parentChildTypes;
        }
        else if (!Object.keys(child.parentChildTypes).length) delete child.parentChildTypes;
    }
    return family;
}

// A family with no parents left stands only as siblings.
function geneoFamilyStands(family)
{
    return family.partnerIds.length > 0 || family.relationshipType === 'Sibling relationship' && family.children.length > 0;
}

// People whose last card was deleted leave their families; a person with another card stays.
function geneoDetachPeopleWithoutCards(diagram, deletedPersonIds)
{
    const personIds = new Set(deletedPersonIds);
    diagram.nodes.forEach(node => { if (node.type === 'person') personIds.delete(node.personId); });
    if (!personIds.size) return;
    diagram.families = diagram.families.filter(family =>
        geneoFamilyStands(geneoKeepFamilyMembers(family, personId => !personIds.has(personId))));
    const familyIds = new Set(diagram.families.map(family => family.id));
    diagram.connections = diagram.connections.filter(connection =>
        !connection.familyId || familyIds.has(connection.familyId));
}

function cutGeneographSelection()
{
    const selected = geneoObjectGroupNodes();
    const nodes = selected.filter(node => !geneoNodeEffectiveLocked(node));
    const snapshot = geneoObjectSnapshot(nodes);
    if (!snapshot)
    {
        if (selected.length) geneoToast('objectMenu.unlockToRemove');
        return false;
    }
    geneoObjectClipboard = { ...snapshot, mode: 'cut' };
    setGeneographNodeSelection(nodes.map(node => node.id));
    deleteGeneographSelection();
    return true;
}

// A copied person no longer has the Tree link or the sample record that gave
// the card its translated names, places and Tree portrait, so the copy keeps
// what the original showed (#934). The original is unchanged.
function geneoDetachedPersonCopy(person)
{
    const copy = structuredClone(person);
    copy.names = geneoPersonLocalizedNames(person);
    for (const key of ['birth', 'death'])
        if (copy[key]?.placeText && !copy[key].placeId) copy[key].placeText = geneoPersonPlaceLabel(person[key], person, key);
    const avatar = geneoPersonAvatarModel(person);
    if (!avatar.hasBoardPhoto && avatar.primaryPhotoId)
    {
        copy.photoId = avatar.primaryPhotoId;
        copy.photoRegion = avatar.photoRegion;
        copy.photoCrop = avatar.photoRegion ? null : structuredClone(avatar.primaryPhotoCrop || null);
    }
    return copy;
}

function pasteGeneographObjects(snapshot = geneoObjectClipboard, { duplicate = false } = {})
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || !snapshot?.nodes?.length || snapshot.boardId !== selectedGeneographBoard()?.id) return false;
    const cut = snapshot.mode === 'cut' && !duplicate;
    if (cut && snapshot.nodes.some(node => diagram.nodes.some(existing => existing.id === node.id
        || node.type === 'person' && existing.type === 'person' && existing.personId === node.personId)))
    {
        geneoObjectClipboard = null;
        geneoToast('clipboard.cutAlreadyOnBoard');
        return false;
    }
    if (cut && snapshot.people.some(person => !diagram.people.some(item => item.id === person.id)))
    {
        geneoObjectClipboard = null;
        geneoToast('clipboard.cutUnavailable');
        return false;
    }
    const assetIds = new Set((diagram.assets || []).map(asset => asset.id));
    const missingAssets = snapshot.assets.filter(asset => !assetIds.has(asset.id));
    const personMap = new Map();
    const nodeMap = new Map(snapshot.nodes.map(node => [node.id, createRuntimeId('geneo-node')]));
    const minX = Math.min(...snapshot.nodes.map(node => node.x));
    const minY = Math.min(...snapshot.nodes.map(node => node.y));
    const maxX = Math.max(...snapshot.nodes.map(node => node.x + node.width));
    const maxY = Math.max(...snapshot.nodes.map(node => node.y + node.height));
    const center = geneoCurrentViewportCenter() || geneoContentCenter();
    const offset = duplicate ? 24 : (snapshot.pasteCount || 0) * 24;
    const dx = duplicate ? 24 : center.x - (minX + maxX) / 2 + offset;
    const dy = duplicate ? 24 : center.y - (minY + maxY) / 2 + offset;
    const nextOrder = Math.max(0, ...diagram.nodes.map(node => node.order || 0));

    geneoPushHistory();
    if (missingAssets.length) diagram.assets.push(...structuredClone(missingAssets));
    if (!cut)
    {
        snapshot.people.forEach(person =>
        {
            const id = createRuntimeId('geneo-person');
            personMap.set(person.id, id);
            diagram.people.push({ ...geneoDetachedPersonCopy(person), id, treePersonId: null, syncState: 'local' });
        });
    }
    const familyMap = new Map(snapshot.families.map(family => [family.id, createRuntimeId('geneo-family')]));
    const connectionMap = new Map(snapshot.connections.map(connection => [connection.id, createRuntimeId('geneo-connection')]));
    const personOf = id => personMap.get(id) || id;
    const moved = (value, delta) => geneoNumber(value + delta, value, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
    diagram.families.push(...snapshot.families.map(family => ({
        ...structuredClone(family),
        id: familyMap.get(family.id),
        partnerIds: family.partnerIds.map(personOf),
        children: family.children.map(child => ({
            ...structuredClone(child),
            personId: personOf(child.personId),
            ...(child.parentChildTypes ? { parentChildTypes: Object.fromEntries(Object.entries(child.parentChildTypes)
                .map(([parentId, type]) => [personOf(parentId), type])) } : {})
        }))
    })));
    const reference = end => end.nodeId ? { ...end, nodeId: nodeMap.get(end.nodeId) }
        : end.familyId ? { ...end, familyId: familyMap.get(end.familyId) } : { ...end, connectionId: connectionMap.get(end.connectionId) };
    const pastedConnections = snapshot.connections.map(connection => ({
        ...structuredClone(connection),
        id: connectionMap.get(connection.id),
        familyId: familyMap.get(connection.familyId) || null,
        ...(connection.branchId ? { branchId: familyMap.get(connection.branchId) || connection.branchId } : {}),
        source: reference(connection.source),
        target: reference(connection.target),
        route: {
            ...structuredClone(connection.route),
            waypoints: connection.route.waypoints.map(point => ({ x: moved(point.x, dx), y: moved(point.y, dy) })),
            ...(Number.isFinite(connection.route.railY) ? { railY: moved(connection.route.railY, dy) } : {})
        }
    }));
    const pastedNodes = snapshot.nodes.map((node, index) => ({
        ...structuredClone(node),
        id: nodeMap.get(node.id),
        personId: node.type === 'person' ? (personMap.get(node.personId) || node.personId) : node.personId,
        parentPanelId: nodeMap.get(node.parentPanelId) || null,
        x: moved(node.x, dx),
        y: moved(node.y, dy),
        order: nextOrder + index + 1
    }));
    diagram.nodes.push(...pastedNodes);
    diagram.connections.push(...pastedConnections);
    setGeneographNodeSelection(pastedNodes.map(node => node.id), pastedNodes.at(-1)?.id);
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll();
    if (cut) geneoObjectClipboard = null;
    else if (!duplicate) snapshot.pasteCount += 1;
    return true;
}

function duplicateGeneographSelection()
{
    const snapshot = geneoObjectSnapshot(geneoObjectGroupNodes());
    return snapshot ? pasteGeneographObjects({ ...snapshot, mode: 'copy' }, { duplicate: true }) : false;
}

function geneoSetSelectedObjectsProperty(property, value)
{
    const nodes = geneoObjectGroupNodes();
    // Connections can be hidden but not locked.
    const changed = [...nodes, ...(property === 'visible' ? selectedGeneographConnections() : [])]
        .filter(item => item[property] !== value);
    if (!changed.length) return;
    geneoPushHistory();
    changed.forEach(item => { item[property] = value; });
    if (nodes.length && property === 'visible' && !value) selectGeneographCanvas();
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveSidebarScroll: true });
}

