// Parentage rules shared by relationship editing, detached project validation and
// Geneograph tree review. Callers supply their own records, graph accessors and
// messages; this owner decides which parent edges are allowed and in what order.

// A person cannot be their own parent.
function isSelfParentage(parentId, childId)
{
    return parentId === childId;
}

// Every person reachable from personId by repeatedly following nextIds
// (parents for ancestry, children for descent), excluding personId itself
// unless a cycle returns to it.
function collectParentageReachable(personId, nextIds, visited = new Set())
{
    nextIds(personId).forEach(nextId =>
    {
        if (!nextId || visited.has(nextId)) return;
        visited.add(nextId);
        collectParentageReachable(nextId, nextIds, visited);
    });
    return visited;
}

// Returns the first rule a proposed parent edge breaks, or '' when it is allowed.
// The checks run in this order:
// 1. Both IDs are given.
// 2. Both people are available: they exist, are not deleted and are in the graph's project.
// 3. The edge is not self-parentage.
// 4. A new edge is not already present. Retained edges set allowExisting.
// 5. The parent is not a descendant of the child.
// 6. The child is not an ancestor of the parent.
// The graph supplies person(id), projectId, hasEdge(parentId, childId),
// parentIds(id) and childIds(id).
function parentageEdgeIssue(parentId, childId, graph, { allowExisting = false } = {})
{
    if (!parentId || !childId) return 'missing-person';
    const parent = graph.person(parentId);
    const child = graph.person(childId);
    if (!parent || !child || parent.deleted || child.deleted
        || parent.projectId !== child.projectId || parent.projectId !== graph.projectId)
        return 'person-unavailable';
    if (isSelfParentage(parentId, childId)) return 'self';
    if (!allowExisting && graph.hasEdge(parentId, childId)) return 'already-connected';
    if (collectParentageReachable(childId, graph.childIds).has(parentId)) return 'descendant-cycle';
    if (collectParentageReachable(parentId, graph.parentIds).has(childId)) return 'ancestor-cycle';
    return '';
}

// Detects a parent cycle across whole family collections with Kahn's algorithm.
// Returns a person on or below a cycle, or undefined when the parentage is acyclic.
// Only people in the `people` map count; parentsFor and childrenFor read one family.
function projectParentCycle(people, families, parentsFor, childrenFor)
{
    const childrenByParent = new Map();
    const parentCounts = new Map();
    for (const family of families)
    {
        const childIds = childrenFor(family);
        for (const parentId of parentsFor(family).filter(id => people.has(id)))
        {
            if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, new Set());
            const children = childrenByParent.get(parentId);
            for (const childId of childIds)
            {
                if (!people.has(childId) || children.has(childId)) continue;
                children.add(childId);
                parentCounts.set(childId, (parentCounts.get(childId) || 0) + 1);
            }
        }
    }
    const roots = [...people.keys()].filter(id => !parentCounts.has(id));
    for (let i = 0; i < roots.length; i++)
    {
        for (const childId of childrenByParent.get(roots[i]) || [])
        {
            const count = parentCounts.get(childId) - 1;
            if (count) parentCounts.set(childId, count);
            else
            {
                parentCounts.delete(childId);
                roots.push(childId);
            }
        }
    }
    return parentCounts.keys().next().value;
}
