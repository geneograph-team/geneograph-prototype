/*
 * Places Routes: where a person's ancestors were born.
 * Walks recorded parentage from one person, takes each ancestor's birth place
 * (else baptism) and joins parent to child. Lines follow recorded families
 * only; parentage is never inferred. This file renders nothing.
 */

// Deeper trees are cut here; 2^10 ancestors is already past any readable map.
const PLACES_ROUTES_MAX_GENERATIONS = 10;
const PLACES_ROUTES_DEFAULT_GENERATIONS = 4;
// Birthplaces this close together read as one area in the highlights.
const PLACES_ROUTES_LOCAL_KM = 50;

function placesPersonInProject(personId, projectId)
{
    const person = getPerson(personId);
    return person && !person.deleted && person.projectId === projectId ? person : null;
}

// Events by person, derived once per events revision.
function placesEventsByPerson(projectId)
{
    return acquireProjectReadModel(projectId).read('places:events-by-person', ['people', 'events'], () =>
    {
        const byPerson = new Map();
        (sampleData.events || []).forEach(event =>
        {
            if (event?.projectId !== projectId || !Array.isArray(event.personIds)) return;
            for (const personId of new Set(event.personIds))
            {
                if (!byPerson.has(personId)) byPerson.set(personId, []);
                byPerson.get(personId).push(event);
            }
        });
        return { byPerson };
    }, [sampleData.events]);
}

function placesRoutesView(projectId = currentProjectId())
{
    if (!state.placesRoutesViews[projectId])
        state.placesRoutesViews[projectId] = { personId: '', generations: 0, branch: 0, placeId: '' };
    const view = state.placesRoutesViews[projectId];
    if (view.personId && !placesPersonInProject(view.personId, projectId)) view.personId = '';
    return view;
}

// The person Routes starts from: the one chosen here, else the Family Tree focus person.
function placesRoutesPersonId(projectId = currentProjectId())
{
    const view = placesRoutesView(projectId);
    if (view.personId) return view.personId;
    const people = getPeople(projectId).filter(person => person && !person.deleted);
    const focusId = typeof resolveTreeFocusPersonId === 'function' ? resolveTreeFocusPersonId(people, projectId) : '';
    return placesPersonInProject(focusId, projectId) ? focusId : people[0]?.id || '';
}

// Birth place, else baptism place, of a person's own events; mapped places win.
function placesRoutesBirth(personId, byPerson, projectId)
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

function placesRoutesParents(personId, projectId)
{
    const order = { father: 0, mother: 1 };
    return getParents(personId)
        .filter(parent => placesPersonInProject(parent.id, projectId))
        .map((parent, index) => ({ id: parent.id, role: parent.parentRole === 'father' || parent.parentRole === 'mother' ? parent.parentRole : 'parent', index }))
        .sort((left, right) => (order[left.role] ?? 2) - (order[right.role] ?? 2) || left.index - right.index);
}

// Every recorded ancestor up to the generation cap, breadth first. A person
// reached twice (pedigree collapse) keeps its first position but every
// parent-child link is kept as a line.
function derivePlacesRoutesTree(personId, projectId)
{
    const { byPerson } = placesEventsByPerson(projectId);
    const nodes = new Map();
    const edges = [];
    const branches = [];
    const add = (id, generation, branch, childId, roles) =>
    {
        const birth = placesRoutesBirth(id, byPerson, projectId);
        const node = { personId: id, generation, branch, childId, roles, ...birth };
        nodes.set(id, node);
        return node;
    };
    if (!placesPersonInProject(personId, projectId))
        return { personId: '', nodes, edges, branches, maxGeneration: 0 };
    let level = [add(personId, 0, 0, '', [])];
    for (let generation = 1; generation <= PLACES_ROUTES_MAX_GENERATIONS && level.length; generation++)
    {
        const next = [];
        for (const child of level)
            for (const parent of placesRoutesParents(child.personId, projectId))
            {
                const known = nodes.get(parent.id);
                edges.push({ parentId: parent.id, childId: child.personId, generation: known?.generation ?? generation });
                if (known) continue;
                const roles = [...child.roles, parent.role];
                let branch = child.branch;
                if (generation === 2)
                {
                    branches.push({ slot: String(branches.length % PLACE_COLOR_SLOTS.length + 1), personId: parent.id, roles });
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
function derivePlacesRoutes(personId, projectId = currentProjectId())
{
    const cache = acquireProjectReadModel(projectId).read('places:routes', ['people', 'families', 'events', 'places'],
        () => new Map(), [sampleData.events]);
    if (!cache.has(personId)) cache.set(personId, derivePlacesRoutesTree(personId, projectId));
    return cache.get(personId);
}

function placesRoutesGenerations(tree, view = placesRoutesView())
{
    const deepest = Math.max(1, tree.maxGeneration);
    const wanted = view.generations || PLACES_ROUTES_DEFAULT_GENERATIONS;
    return Math.min(deepest, Math.max(1, wanted));
}

// The nearest descendant on the line with a mapped birthplace, and whether
// an ancestor without one was skipped on the way.
function placesRoutesMappedChild(tree, childId)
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
function placesRoutesLayout(tree, generations)
{
    const ancestors = [...tree.nodes.values()].filter(node => node.generation >= 1 && node.generation <= generations);
    const focus = tree.nodes.get(tree.personId) || null;
    const lines = [];
    for (const edge of tree.edges)
    {
        const parent = tree.nodes.get(edge.parentId);
        if (!parent?.mapped || parent.generation > generations) continue;
        const { node: child, skipped } = placesRoutesMappedChild(tree, edge.childId);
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

function placesRoutesBranchSlot(tree, branch)
{
    return tree.branches[branch - 1]?.slot || 'neutral';
}

function placesRoutesLatLng(node)
{
    const point = placeLatLng(node.place);
    return point ? { lat: Number(point[0]), lng: Number(point[1]) } : null;
}

function placesRoutesDistanceKm(one, two)
{
    const meters = placeDistanceMeters(placesRoutesLatLng(one), placesRoutesLatLng(two));
    return Number.isFinite(meters) ? meters / 1000 : null;
}

// A rounded distance for prose: whole kilometres below 10, then tens.
function placesRoutesRoundKm(km)
{
    return km < 10 ? Math.max(1, Math.ceil(km)) : Math.round(km / 10) * 10;
}

// Plain findings, most telling first, worked out from birthplaces only.
function placesRoutesHighlights(tree, layout)
{
    const found = [];
    const focus = layout.focus?.mapped ? layout.focus : null;
    if (focus && layout.mapped.length)
    {
        const distances = layout.mapped.map(node => ({ node, km: placesRoutesDistanceKm(focus, node) }))
            .filter(item => Number.isFinite(item.km));
        const farthest = distances.sort((left, right) => right.km - left.km)[0];
        if (farthest && farthest.km < 1)
            found.push({ key: 'samePlace', count: layout.mapped.length, place: focus.place });
        else if (farthest && farthest.km <= PLACES_ROUTES_LOCAL_KM)
            found.push({ key: 'allNear', count: layout.mapped.length, km: placesRoutesRoundKm(farthest.km), place: focus.place });
        else if (farthest)
        {
            const local = tree.branches.map((branch, index) =>
            {
                const root = tree.nodes.get(branch.personId);
                const members = layout.mapped.filter(node => node.branch === index + 1);
                const spread = root?.mapped ? Math.max(0, ...members.map(node => placesRoutesDistanceKm(root, node) || 0)) : Infinity;
                const generations = new Set(members.map(node => node.generation)).size;
                return { root, members, spread, generations };
            }).find(item => item.root?.mapped && item.generations >= 2 && item.members.length >= 3 && item.spread <= PLACES_ROUTES_LOCAL_KM);
            if (local) found.push({ key: 'branchNear', personId: local.root.personId, km: placesRoutesRoundKm(Math.max(1, local.spread)),
                place: local.root.place, generations: local.generations });
            found.push({ key: 'farthest', place: farthest.node.place, km: placesRoutesRoundKm(farthest.km), personId: farthest.node.personId });
        }
    }
    const countries = [...new Set(layout.mapped.map(node => placeCountryId(node.place)))].filter(id => id !== 'unknown');
    if (countries.length > 1) found.push({ key: 'countries', countries });
    return found;
}
