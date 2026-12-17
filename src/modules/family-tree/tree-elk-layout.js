let treeElkRequest = null;
const treeElkRecentLayouts = new Map();
const TREE_ELK_RECENT_LIMIT = 8;
const TREE_ELK_RECENT_MAX_NODES = 12000;
let treeElkCacheProjectId = null;
let treeElkCacheGeneration = null;

function treeChildConnectorClass(family, childId)
{
    const base = 'tree-line descendant';
    if (!family?.parentChildTypes || !childId) return base;
    const types = [family.left, family.right].filter(Boolean)
        .map(parent => parentChildRelationshipType(family, parent, childId));
    if (types.length && types.every(type => type === 'Adoptive')) return base + ' is-adoptive';
    if (types.includes('Biological') && types.includes('Adoptive')) return base + ' is-mixed-parentage';
    return base;
}

function disposeTreeElkLayout({ retainRecent = false } = {})
{
    const previous = treeElkRequest;
    treeElkRequest = null;
    if (previous?.trace) treePerf.finish(previous.trace, 'canceled');
    previous?.cancel?.();
    if (!retainRecent)
    {
        treeElkRecentLayouts.clear();
        treeElkCacheProjectId = null;
        treeElkCacheGeneration = null;
    }
}

function treeElkCurrentProjectGeneration(projectId)
{
    return typeof acquireProjectReadModel === 'function'
        ? acquireProjectReadModel(projectId).generation
        : null;
}

function pruneTreeElkRecentLayouts()
{
    let totalNodes = 0;
    for (const entry of treeElkRecentLayouts.values())
    {
        totalNodes += entry.model?.people?.length || 0;
    }
    while (treeElkRecentLayouts.size > TREE_ELK_RECENT_LIMIT
        || (treeElkRecentLayouts.size > 1 && totalNodes > TREE_ELK_RECENT_MAX_NODES))
    {
        const oldestKey = treeElkRecentLayouts.keys().next().value;
        const oldest = treeElkRecentLayouts.get(oldestKey);
        treeElkRecentLayouts.delete(oldestKey);
        totalNodes -= oldest?.model?.people?.length || 0;
    }
}

// Derive the native ordering once per request without altering recorded membership.
function treeChronologicalFamilies(projection)
{
    const people = new Map(projection.people.map(person => [person.id, person]));
    const dates = new Map();
    function birthOrder(id)
    {
        if (!dates.has(id))
        {
            const fact = people.get(id)?.birthFact;
            dates.set(id, fact ? genealogyDateSortValue(fact) : Infinity);
        }
        return dates.get(id);
    }
    return projection.families.map(family =>
    {
        if (family.children.length < 2 || !family.children.some(id => Number.isFinite(birthOrder(id)))) return family;
        // Stable ties (including undated children) retain the recorded sequence.
        return { ...family, chronological: true, children: family.children.slice()
            .sort((a, b) => birthOrder(a) - birthOrder(b)) };
    });
}

function prepareElkTreeInput(projection, preferences, direction = 'DOWN', measure = (_, fn) => fn(),
    orderedFamilies = treeChronologicalFamilies(projection))
{
    const genderById = new Map(projection.people.map(person => [person.id, person.gender]));
    const semantic = measure('occurrences', () => projectElkTreeOccurrences(
        projection.people.map(({ id }) => ({ id })),
        projection.families.map(family => ({ id: family.id,
            parents: [family.left, family.right].filter(Boolean), children: family.children,
            recordedChildCount: family.recordedChildCount ?? family.children.length })),
        preferences, projection.focusPersonId, projection.selectedParents
    ));
    // Stable canonical context stays in the presentation. Only anonymous IDs
    // and geometry are passed into the solver frame.
    const ids = new Map(semantic.people.map((person, index) => [person.id, 'p' + index]));
    const canonicalByOccurrence = new Map(semantic.people.map(person => [person.id, person.personId]));
    const chronologicalRanks = new Map(orderedFamilies.filter(family => family.chronological)
        .map(family => [family.id, new Map(family.children.map((id, index) => [id, index]))]));
    const model = {
        ...semantic,
        people: semantic.people.map(person => ({ ...person, id: ids.get(person.id),
            gender: genderById.get(person.personId), width: TREE_CARD_W, height: TREE_CARD_H,
            recordedParentFamilyCount: projection.branchRoles.recordedParentFamilyCountByPerson?.get(person.personId),
            focusClearance: projection.branchRoles.focusActionPersonIds?.has(person.personId)
                ? TREE_FOCUS_CONTROL_H + TREE_FOCUS_CONTROL_GAP : 0 })),
        families: semantic.families.map((family, index) =>
        {
            const rank = chronologicalRanks.get(family.canonicalFamilyId);
            const children = rank ? [...family.children].sort((a, b) =>
                rank.get(canonicalByOccurrence.get(a)) - rank.get(canonicalByOccurrence.get(b))) : family.children;
            return {
                id: 'f' + index, canonicalFamilyId: family.canonicalFamilyId, familyOccurrenceId: family.familyOccurrenceId,
                parents: family.parents.map(id => ids.get(id)), children: children.map(id => ids.get(id)),
                recordedChildCount: family.recordedChildCount,
                chronological: Boolean(rank && children.length > 1)
            };
        })
    };
    const relations = new Map(model.people.map(person => [person.id, []]));
    function connect(a, b, step)
    {
        relations.get(a).push([b, step]);
        relations.get(b).push([a, -step]);
    }
    for (const family of model.families)
    {
        if (family.parents.length === 2) connect(...family.parents, 0);
        for (const child of family.children) connect(family.parents[0], child, 1);
    }
    const focus = model.people.find(person => person.personId === projection.focusPersonId && person.primary)?.id;
    model.focusId = focus;
    const generations = new Map([[focus, 0]]);
    const queue = [focus];
    for (const id of queue)
    {
        for (const [other, step] of relations.get(id))
        {
            const generation = generations.get(id) + step;
            if (!generations.has(other))
            {
                generations.set(other, generation);
                queue.push(other);
            }
            else if (generations.get(other) !== generation)
                throw new Error('Visible relationships require incompatible generations');
        }
    }
    if (generations.size !== model.people.length)
        throw new Error('The visible tree contains disconnected people');

    const parentFamilies = new Map();
    for (const family of model.families)
        for (const child of family.children)
            if (!parentFamilies.has(child)) parentFamilies.set(child, family);
    const handled = new Set();
    const occurrences = new Map(model.people.map(person => [person.id, person]));
    for (const person of model.people.slice())
    {
        if (person.occurrenceCount > 1 && (person.hasParents ? !person.expanded : !person.primary)) continue;
        const canonicalId = person.personId;
        const presence = projection.branchRoles.parentPresenceByPerson.get(canonicalId);
        const generation = generations.get(person.id) - 1;
        if (!presence || -generation > projection.branchRoles.ancestorGenerations) continue;
        const roles = ['father', 'mother'].filter(role => !presence[role]);
        if (!roles.length) continue;
        let family = parentFamilies.get(person.id);
        if (handled.has(family) || family?.parents.length === 2
            || family?.parents.some(id => occurrences.get(id)?.occurrenceCount > 1)) continue;
        if (!family)
        {
            family = { id: 'placeholder-family-' + person.id, parents: [], children: [person.id] };
            model.families.push(family);
        }
        handled.add(family);
        for (const rel of roles)
        {
            const id = person.id + '-missing-' + rel;
            generations.set(id, generation);
            family.parents[rel === 'father' ? 'unshift' : 'push'](id);
            model.people.push({ id, width: treeParentPlaceholderWidth(roles.length, direction),
                height: TREE_CARD_H,
                placeholder: { personId: canonicalId, rel } });
        }
    }
    const minimum = Math.min(...generations.values());
    for (const person of model.people) person.generation = generations.get(person.id) - minimum;
    return model;
}

// Resolve anonymous layout IDs to canonical subjects only in the application,
// never in the solver frame. Text is resolved at display time so cached layouts
// stay language-independent.
function describeElkTreeDiagnostics(model, layout, projection)
{
    const originalFamilies = new Map(projection.families.map(f => [f.id, f]));
    const occurrences = new Map(model.people.map(p => [p.id, p]));
    const families = new Map(model.families.map(f => [f.id, f]));
    const orderDetails = new Map((layout.orderDetails || []).map(d => [d.message, d]));
    const subject = id =>
    {
        const person = occurrences.get(id);
        if (person?.placeholder)
            return { personId: person.placeholder.personId, placeholderRel: person.placeholder.rel };
        return { personId: person ? person.personId : id };
    };
    const subjects = ids =>
    {
        const unique = new Map();
        for (const item of ids.map(subject))
            unique.set(item.personId + '|' + (item.placeholderRel || ''), item);
        return [...unique.values()];
    };
    const diagnostics = [];
    for (const message of layout.issues)
    {
        const order = orderDetails.get(message);
        const suffix = message.slice(message.indexOf(': ') + 2);
        const family = order ? families.get(order.familyId) : [...families.values()]
            .find(f => suffix === f.id || suffix.startsWith(f.id + ':'));
        const person = [...occurrences.keys()].find(id => suffix === id || suffix.startsWith(id + ':'));
        const group = suffix.startsWith('group:') ? layout.groups.find(g => g.id === suffix) : null;
        const ids = order?.personIds || (family ? [...family.parents, ...family.children]
            : person ? [person] : group ? layout.boxes.filter(b => b.x >= group.x && b.y >= group.y
                && b.x + b.w <= group.x + group.w + .02 && b.y + b.h <= group.y + group.h + .02).map(b => b.id) : []);
        diagnostics.push({
            subjects: subjects(ids),
            reasonKey: order ? 'orderNotAchieved' : 'unsafeRelationship',
            technical: order ? '' : message
        });
    }
    for (const item of model.deferred)
    {
        const family = originalFamilies.get(item.familyId);
        const ids = item.personId ? [item.personId] : family ? [family.left, family.right, ...family.children].filter(Boolean) : [];
        diagnostics.push({
            subjects: [...new Set(ids)].map(personId => ({ personId })),
            reasonKey: item.personId ? 'coParentOverlap' : 'siblingOverlap',
            technical: ''
        });
    }
    return diagnostics;
}

function adaptElkTreeLayout(model, layout, projection, measure = (_, fn) => fn())
{
    // Keep RIGHT as the native solver direction. Reflect only the horizontal
    // presentation, leaving cached geometry, cross-axis ordering and IDs intact.
    const horizontal = layout.direction === 'RIGHT';
    const stageWidth = Math.ceil(layout.width);
    const boxes = new Map(layout.boxes.map(box => [box.id, box]));
    const canonical = new Map(projection.people.map(person => [person.id, person]));
    const records = new Map(model.people.filter(person => !person.placeholder)
        .map(person => [person.id, canonical.get(person.personId)]));
    const positionedPeople = [];
    const parentPlaceholders = [];
    const focusControls = [];
    for (const person of model.people)
    {
        const { x: nativeX, y, w: width, h: height } = boxes.get(person.id);
        const x = horizontal ? stageWidth - (nativeX + width) : nativeX;
        if (person.placeholder)
        {
            parentPlaceholders.push({ ...person.placeholder, id: person.id, x, y, width, height });
            continue;
        }
        const record = records.get(person.id);
        const id = person.occurrenceId;
        positionedPeople.push({ ...record, id, canonicalPersonId: record.id, primary: person.primary,
            occurrenceCount: person.occurrenceCount, hasParents: person.hasParents, expanded: person.expanded,
            preferredContext: person.preferredContext, contextKey: person.contextKey,
            contextFamilyIds: person.contextFamilyIds, contextFamilyOccurrenceIds: person.contextFamilyOccurrenceIds, contextRoots: person.contextRoots,
            generation: person.generation, layoutX: x, layoutY: y, width, height });
        if (projection.branchRoles.focusActionPersonIds.has(record.id))
            focusControls.push({ personId: id, canonicalPersonId: record.id,
                x: x + width - TREE_FOCUS_CONTROL_W, y: y - TREE_FOCUS_CONTROL_H - TREE_FOCUS_CONTROL_GAP,
                width: TREE_FOCUS_CONTROL_W, height: TREE_FOCUS_CONTROL_H });
    }
    const semanticFamilies = new Map(model.families.map(family => [family.id, family]));
    const canonicalFamilies = new Map(projection.families.map(family => [family.id, family]));
    const junctions = new Map(layout.junctions.map(junction => [junction.id, junction]));
    const cross = horizontal ? 'y' : 'x';
    const extent = horizontal ? 'h' : 'w';
    const parentalControls = [];
    const appearanceByNode = new Map(model.people.map(person => [person.id, person.occurrenceId]));
    const connectorDescriptors = layout.paths.map(path =>
    {
        const occurrence = semanticFamilies.get(path.family);
        const family = canonicalFamilies.get(occurrence?.canonicalFamilyId);
        const partner = path.role === 'parent' && layout.underpasses && !path.native;
        // All visible fragments of one partnership share a single dash origin.
        // Direct pairs use the physical gap midpoint; extended pairs use their
        // existing routed junction rather than the midpoint of an obscured span.
        let dashCenter;
        if (partner && occurrence?.parents.length === 2)
        {
            const [first, second] = occurrence.parents.map(id => boxes.get(id)).sort((a, b) => a[cross] - b[cross]);
            const junction = junctions.get(path.family);
            dashCenter = path.extended && junction
                ? junction[cross] + junction[extent] / 2
                : (first[cross] + first[extent] + second[cross]) / 2;
        }
        // Reflect points in the existing descriptor pass, before path
        // serialization and the renderer's normal rounding/visibility work.
        const points = horizontal ? path.points.map(point => ({ ...point, x: stageWidth - point.x })) : path.points;
        const childId = path.role === 'child' ? records.get(path.person)?.id : undefined;
        const alternatives = projection.parentalFamiliesByChild?.get(childId);
        if (!path.native && family && alternatives?.length > 1)
        {
            const end = points.at(-1);
            const width = 40, height = 28;
            const personId = appearanceByNode.get(path.person);
            // Vertical counters share the Focus control's center line;
            // horizontal counters stay centered on the incoming connector.
            const centerOffset = horizontal ? 0 : TREE_FOCUS_CONTROL_GAP + TREE_FOCUS_CONTROL_H / 2;
            parentalControls.push({ personId, parentalFamily: family.id, alternatives, canonicalPersonId: childId,
                x: horizontal ? end.x + 4 : end.x - width / 2,
                y: end.y - centerOffset - height / 2, width, height });
        }
        return { familyId: family?.id || path.family, familyOccurrenceId: occurrence?.familyOccurrenceId || path.family, points,
            dashCenter,
            d: treeConnectorPath(points), role: partner ? 'partner' : 'descendant',
            className: partner && family ? treePartnerConnectorClass(family) : partner ? 'tree-line partner' : family?.parentChildTypes ? treeChildConnectorClass(family, childId) : 'tree-line descendant',
            childId };
    });
    const occurrenceIds = new Map(model.people.map(person => [person.id, person.occurrenceId || person.id]));
    const colorFamilies = model.families.map(family => ({
        id: family.familyOccurrenceId || family.id,
        canonicalId: family.canonicalFamilyId,
        parents: family.parents.filter(id => records.has(id)).map(id => occurrenceIds.get(id)),
        children: family.children.map(id => occurrenceIds.get(id))
    }));
    return { orientation: horizontal ? 'horizontal' : 'vertical',
        stageWidth, stageHeight: Math.ceil(layout.height), colorFamilies,
        positionedPeople, parentPlaceholders, focusControls, parentalControls, connectorDescriptors,
        diagnostics: measure('diagnostics', () => describeElkTreeDiagnostics(model, layout, projection)) };
}

function treeElkLayoutForProjection(projectId, projection, view, trace = null)
{
    const expansion = new Map(view.ancestryExpansion);
    const orientation = view.orientation === 'horizontal' ? 'horizontal' : 'vertical';
    const direction = orientation === 'horizontal' ? 'RIGHT' : 'DOWN';
    const generation = treeElkCurrentProjectGeneration(projectId);
    if (treeElkCacheProjectId === projectId && treeElkCacheGeneration === null && generation !== null)
        treeElkCacheGeneration = generation;
    if (treeElkCacheProjectId !== projectId
        || (generation !== null && treeElkCacheGeneration !== generation))
    {
        disposeTreeElkLayout();
        treeElkCacheProjectId = projectId;
        treeElkCacheGeneration = generation;
    }
    const orderedFamilies = treeChronologicalFamilies(projection);
    const key = JSON.stringify([projectId, orientation, TREE_GEOMETRY, projection.focusPersonId, view.ancestorGenerations,
        view.descendantGenerations, view.showCousins, projection.people.map(person => [person.id, person.gender]),
        projection.families.map(family => family.children), [...projection.selectedParents || []].filter(([, ids]) => ids.size > 1)
            .map(([id, contexts]) => [id, [...contexts]]),
        orderedFamilies.map(({ id, left, right, children, recordedChildCount, chronological }) =>
            [id, left, right, children, recordedChildCount, Boolean(chronological)]),
        [...projection.branchRoles.recordedParentFamilyCountByPerson || []],
        [...projection.branchRoles.parentPresenceByPerson], [...projection.branchRoles.focusActionPersonIds || []], [...expansion].sort()]);
    if (treeElkRequest?.key !== key)
    {
        disposeTreeElkLayout({ retainRecent: true });
        const cached = treeElkRecentLayouts.get(key);
        if (cached)
        {
            treeElkRecentLayouts.delete(key);
            treeElkRecentLayouts.set(key, cached);
        }
        const abort = typeof AbortController === 'function' ? new AbortController() : null;
        const request = { key, projection, orientation, ...cached, trace, abort, cancel: () => abort?.abort() };
        treeElkRequest = request;
        treePerf.cache(trace, request.geometry ? 'hit' : 'miss');
        // Defer even input errors until the pending presentation is mounted.
        if (!request.geometry) Promise.resolve().then(async () =>
        {
            try
            {
                if (treeElkRequest !== request) return;
                const measure = (stage, fn) => treePerf.measure(trace, stage, fn);
                request.model = measure('input', () => prepareElkTreeInput(projection, expansion, direction, measure, orderedFamilies));
                request.geometry = await solveElkTree(request.model.people, request.model.families, direction,
                    graph => requestElkLayout(graph, {
                        owner: 'family-tree',
                        signal: request.abort?.signal,
                        onTiming: trace ? timings => treePerf.pass(trace, timings) : null
                    }), request.model.focusId, measure);
                if (treeElkRequest !== request) return;
                // Native fallback geometry can be displayed with its diagnosis, but is not a reusable solve.
                const currentGeneration = treeElkCurrentProjectGeneration(projectId);
                if (treeElkCacheProjectId === projectId && treeElkCacheGeneration === null && currentGeneration !== null)
                    treeElkCacheGeneration = currentGeneration;
                if (Array.isArray(request.geometry.underpasses)
                    && treeElkCacheProjectId === projectId
                    && (currentGeneration === null || treeElkCacheGeneration === currentGeneration))
                {
                    treeElkRecentLayouts.set(key, { model: request.model, geometry: request.geometry });
                    pruneTreeElkRecentLayouts();
                }
            }
            catch (error)
            {
                if (treeElkRequest !== request) return;
                request.error = true;
                console.warn('ELK layout:', error.message);
            }
            if (treeElkRequest === request && state.activeModule === 'Family Tree'
                && currentFamilyTreeProjectId() === projectId)
                renderFamilyTree(request.projection, request.trace);
        });
    }
    else if (trace && treeElkRequest.trace !== trace) treePerf.cache(trace, treeElkRequest.geometry ? 'hit' : 'pending');
    treeElkRequest.projection = projection;
    const { model, geometry } = treeElkRequest;
    if (!geometry) return null;
    if (trace)
    {
        const solved = trace.cache === 'miss';
        treePerf.count(trace, 'passes', solved ? geometry.passes : 0);
        treePerf.count(trace, 'secondPass', solved && geometry.passes === 2 ? 1 : 0);
        treePerf.count(trace, 'families', model.families.length);
        treePerf.count(trace, 'edges', model.families.reduce((n, family) => n + family.parents.length + family.children.length, 0));
    }
    const measure = (stage, fn) => treePerf.measure(trace, stage, fn);
    return measure('adapter', () => adaptElkTreeLayout(model, geometry, projection, measure));
}
