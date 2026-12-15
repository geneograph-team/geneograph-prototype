/*
 * Places Origins: where a person's ancestors were born.
 * Walks recorded parentage from one person, takes each ancestor's birth place
 * (else baptism) and joins parent to child. Lines follow recorded families
 * only; parentage is never inferred. This file renders nothing.
 */

// Deeper trees are cut here; 2^10 ancestors is already past any readable map.
const PLACES_ORIGINS_MAX_GENERATIONS = 10;
const PLACES_ORIGINS_DEFAULT_GENERATIONS = 4;
// Birthplaces this close together read as one area in the highlights.
const PLACES_ORIGINS_LOCAL_KM = 50;

function placesOriginsView(projectId = currentProjectId())
{
    if (!state.placesOriginsViews[projectId])
        state.placesOriginsViews[projectId] = { personId: '', generations: 0, branch: 0, placeId: '' };
    const view = state.placesOriginsViews[projectId];
    if (view.personId && !placeJourneyPersonInProject(view.personId, projectId)) view.personId = '';
    return view;
}

// The person Origins starts from: the one chosen here, else the Family Tree focus person.
function placesOriginsPersonId(projectId = currentProjectId())
{
    const view = placesOriginsView(projectId);
    if (view.personId) return view.personId;
    const people = getPeople(projectId).filter(person => person && !person.deleted);
    const focusId = typeof resolveTreeFocusPersonId === 'function' ? resolveTreeFocusPersonId(people, projectId) : '';
    return placeJourneyPersonInProject(focusId, projectId) ? focusId : people[0]?.id || '';
}

// Birth place, else baptism place, of a person's own events; mapped places win.
function placesOriginsBirth(personId, byPerson, projectId)
{
    const own = (byPerson.get(personId) || []).filter(event => event.personIds?.[0] === personId);
    const candidates = ['birth', 'baptism'].map(type => own.find(event => event.type === type)).filter(Boolean)
        .map(event =>
        {
            const place = getPlace(event.placeId);
            const valid = Boolean(place && place.projectId === projectId);
            const year = normalizeGenealogyDateInput(event).first?.year;
            return { event, place: valid ? place : null, mapped: valid && placeHasCoordinates(place),
                year: Number.isFinite(Number(year)) && year !== null ? Number(year) : null };
        });
    return candidates.find(item => item.mapped) || candidates[0] || { event: null, place: null, mapped: false, year: null };
}

function placesOriginsParents(personId, projectId)
{
    const order = { father: 0, mother: 1 };
    return getParents(personId)
        .filter(parent => placeJourneyPersonInProject(parent.id, projectId))
        .map((parent, index) => ({ id: parent.id, role: parent.parentRole === 'father' || parent.parentRole === 'mother' ? parent.parentRole : 'parent', index }))
        .sort((left, right) => (order[left.role] ?? 2) - (order[right.role] ?? 2) || left.index - right.index);
}

// Every recorded ancestor up to the generation cap, breadth first. A person
// reached twice (pedigree collapse) keeps its first position but every
// parent-child link is kept as a line.
function derivePlacesOriginsTree(personId, projectId)
{
    const { byPerson } = projectRouteEventsByPerson(projectId);
    const nodes = new Map();
    const edges = [];
    const branches = [];
    const add = (id, generation, branch, childId, roles) =>
    {
        const birth = placesOriginsBirth(id, byPerson, projectId);
        const node = { personId: id, generation, branch, childId, roles, ...birth };
        nodes.set(id, node);
        return node;
    };
    if (!placeJourneyPersonInProject(personId, projectId))
        return { personId: '', nodes, edges, branches, maxGeneration: 0 };
    let level = [add(personId, 0, 0, '', [])];
    for (let generation = 1; generation <= PLACES_ORIGINS_MAX_GENERATIONS && level.length; generation++)
    {
        const next = [];
        for (const child of level)
            for (const parent of placesOriginsParents(child.personId, projectId))
            {
                const known = nodes.get(parent.id);
                edges.push({ parentId: parent.id, childId: child.personId, generation: known?.generation ?? generation });
                if (known) continue;
                const roles = [...child.roles, parent.role];
                let branch = child.branch;
                if (generation === 2)
                {
                    branches.push({ slot: String(branches.length % PLACE_JOURNEY_COLOR_SLOTS.length + 1), personId: parent.id, roles });
                    branch = branches.length;
                }
                next.push(add(parent.id, generation, branch, child.personId, roles));
            }
        level = next;
    }
    const maxGeneration = Math.max(0, ...[...nodes.values()].map(node => node.generation));
    return { personId, nodes, edges, branches, maxGeneration };
}

// One derived tree per starting person, kept until people, families, events or places change.
function derivePlacesOrigins(personId, projectId = currentProjectId())
{
    const cache = acquireProjectReadModel(projectId).read('places:origins', ['people', 'families', 'events', 'places'],
        () => new Map(), [sampleData.events]);
    if (!cache.has(personId)) cache.set(personId, derivePlacesOriginsTree(personId, projectId));
    return cache.get(personId);
}

function placesOriginsGenerations(tree, view = placesOriginsView())
{
    const deepest = Math.max(1, tree.maxGeneration);
    const wanted = view.generations || PLACES_ORIGINS_DEFAULT_GENERATIONS;
    return Math.min(deepest, Math.max(1, wanted));
}

// The nearest descendant on the line with a mapped birthplace, and whether
// an ancestor without one was skipped on the way.
function placesOriginsMappedChild(tree, childId)
{
    let current = tree.nodes.get(childId);
    let skipped = false;
    while (current && !current.mapped)
    {
        skipped = true;
        current = tree.nodes.get(current.childId);
    }
    return { node: current || null, skipped };
}

// What the map and the panel show for a number of generations.
function placesOriginsLayout(tree, generations)
{
    const ancestors = [...tree.nodes.values()].filter(node => node.generation >= 1 && node.generation <= generations);
    const focus = tree.nodes.get(tree.personId) || null;
    const lines = [];
    for (const edge of tree.edges)
    {
        const parent = tree.nodes.get(edge.parentId);
        if (!parent?.mapped || parent.generation > generations) continue;
        const { node: child, skipped } = placesOriginsMappedChild(tree, edge.childId);
        if (!child || child.place.id === parent.place.id) continue;
        lines.push({ from: parent, to: child, branch: parent.branch, skipped });
    }
    const byPlace = new Map();
    for (const node of [focus, ...ancestors])
    {
        if (!node?.mapped) continue;
        if (!byPlace.has(node.place.id)) byPlace.set(node.place.id, { place: node.place, people: [] });
        byPlace.get(node.place.id).people.push(node);
    }
    return {
        focus,
        ancestors,
        mapped: ancestors.filter(node => node.mapped),
        missing: ancestors.filter(node => !node.mapped),
        lines,
        byPlace
    };
}

function placesOriginsBranchSlot(tree, branch)
{
    return tree.branches[branch - 1]?.slot || 'neutral';
}

function placesOriginsLatLng(node)
{
    const point = placeLatLng(node.place);
    return point ? { lat: Number(point[0]), lng: Number(point[1]) } : null;
}

function placesOriginsDistanceKm(one, two)
{
    const meters = placeDistanceMeters(placesOriginsLatLng(one), placesOriginsLatLng(two));
    return Number.isFinite(meters) ? meters / 1000 : null;
}

// A rounded distance for prose: whole kilometres below 10, then tens.
function placesOriginsRoundKm(km)
{
    return km < 10 ? Math.max(1, Math.ceil(km)) : Math.round(km / 10) * 10;
}

// Countries of mapped birthplaces per generation, in first-seen order.
function placesOriginsCountriesByGeneration(layout, generations)
{
    const rows = [];
    for (let generation = 1; generation <= generations; generation++)
    {
        const counts = new Map();
        let unknown = 0;
        for (const node of layout.ancestors)
        {
            if (node.generation !== generation) continue;
            if (!node.mapped) { unknown++; continue; }
            const id = placeCountryId(node.place);
            counts.set(id, (counts.get(id) || 0) + 1);
        }
        rows.push({ generation, countries: [...counts].map(([id, count]) => ({ id, count })), unknown });
    }
    return rows;
}

// Up to three plain findings, worked out from birthplaces and recorded years only.
function placesOriginsHighlights(tree, layout)
{
    const found = [];
    const focus = layout.focus?.mapped ? layout.focus : null;
    if (focus && layout.mapped.length)
    {
        const distances = layout.mapped.map(node => ({ node, km: placesOriginsDistanceKm(focus, node) }))
            .filter(item => Number.isFinite(item.km));
        const farthest = distances.sort((left, right) => right.km - left.km)[0];
        if (farthest && farthest.km <= PLACES_ORIGINS_LOCAL_KM)
            found.push({ key: 'allNear', count: layout.mapped.length, km: placesOriginsRoundKm(farthest.km), place: focus.place });
        else if (farthest)
        {
            const local = tree.branches.map((branch, index) =>
            {
                const root = tree.nodes.get(branch.personId);
                const members = layout.mapped.filter(node => node.branch === index + 1);
                const spread = root?.mapped ? Math.max(0, ...members.map(node => placesOriginsDistanceKm(root, node) || 0)) : Infinity;
                const generations = new Set(members.map(node => node.generation)).size;
                return { root, members, spread, generations };
            }).find(item => item.root?.mapped && item.generations >= 2 && item.members.length >= 3 && item.spread <= PLACES_ORIGINS_LOCAL_KM);
            if (local) found.push({ key: 'branchNear', personId: local.root.personId, km: placesOriginsRoundKm(Math.max(1, local.spread)),
                place: local.root.place, generations: local.generations });
            found.push({ key: 'farthest', place: farthest.node.place, km: placesOriginsRoundKm(farthest.km), personId: farthest.node.personId });
        }
    }
    const countries = [...new Set(layout.mapped.map(node => placeCountryId(node.place)))].filter(id => id !== 'unknown');
    if (countries.length > 1) found.push({ key: 'countries', countries });
    const skipped = layout.lines.find(line => line.skipped);
    if (skipped)
    {
        let gap = tree.nodes.get(skipped.from.childId);
        while (gap?.mapped) gap = tree.nodes.get(gap.childId);
        if (gap) found.push({ key: 'gap', personId: gap.personId });
    }
    return found.slice(0, 3);
}
