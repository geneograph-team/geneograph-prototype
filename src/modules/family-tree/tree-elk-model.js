// Ported from the approved standalone ELK and automatic-occurrence experiments.
function projectElkTreeOccurrences(canonicalPeople, canonicalFamilies, preferences = new Map(), focusId = null, selectedParents = null)
{
    const byId = new Map(canonicalPeople.map((p, i) => [p.id,
    {
        person: p,
        index: i
    }]));
    const familyIds = new Set(canonicalFamilies.map(f => f.id));
    if (byId.size !== canonicalPeople.length || familyIds.size !== canonicalFamilies.length || [...familyIds].some(id => byId.has(id))) throw Error('Duplicate model IDs');
    const outgoing = new Map(canonicalPeople.map(p => [p.id, new Set()]));
    const parentFamilies = new Map(canonicalPeople.map(p => [p.id, []]));
    const households = new Map(canonicalPeople.map(p => [p.id, []]));
    for (const f of canonicalFamilies)
    {
        if (!f.parents.length || f.parents.length > 2 || new Set(f.parents).size !== f.parents.length || new Set(f.children).size !== f.children.length) throw Error('Invalid family: ' + f.id);
        for (const id of [...f.parents, ...f.children])
            if (!byId.has(id)) throw Error('Unknown canonical person: ' + id);
        for (const id of f.children) parentFamilies.get(id).push(f.id);
        for (const id of f.parents)
        {
            households.get(id).push(f);
            for (const child of f.children)
                if ((selectedParents?.get(child)?.size || 0) <= 1) outgoing.get(id).add(child);
        }
    }
    // Intersect downstream reachability sets to find the visible roots that
    // would reach both contexts in an upstream walk. Memoization also rejects cycles.
    const descendants = new Map(),
        visiting = new Set();

    function reachable(id)
    {
        if (descendants.has(id)) return descendants.get(id);
        if (visiting.has(id)) throw Error('Ancestry cycle at ' + id);
        visiting.add(id);
        const result = new Set([id]);
        for (const child of outgoing.get(id))
            for (const next of reachable(child)) result.add(next);
        visiting.delete(id);
        descendants.set(id, result);
        return result;
    }
    for (const p of canonicalPeople) reachable(p.id);
    const overlaps = (a, b) => [...a].some(id => b.has(id));
    const visualFamilies = [];
    const deferred = [];
    const unrelatedBranches = (a, b) => !reachable(a).has(b) && !reachable(b).has(a);
    for (const family of canonicalFamilies)
    {
        // A child that is itself on a sibling's descendant path is ambiguous.
        // Keep the canonical family whole rather than unfolding that overlap.
        const ordered = [...family.children].sort();
        const overlap = ordered.some((child, index) => ordered.slice(index + 1)
            .some(other => !unrelatedBranches(child, other)));
        const ambiguousParents = family.parents.filter(parent => households.get(parent).some(other =>
            other !== family && other.children.some(child => family.children.includes(child))
            && JSON.stringify([...other.parents].sort()) !== JSON.stringify([...family.parents].sort())));
        const buckets = [];
        if (!overlap && !ambiguousParents.length)
        {
            for (const child of ordered)
            {
                let bucket = buckets.find(group => group.every(other => !overlaps(reachable(child), reachable(other))));
                if (!bucket) { bucket = []; buckets.push(bucket); }
                bucket.push(child);
            }
        }
        else if (ordered.length > 1)
        {
            deferred.push({ familyId: family.id, reason: 'Overlapping sibling or alternative parent contexts; retained without splitting' });
        }
        if (buckets.length < 2)
        {
            visualFamilies.push({ ...family, canonicalFamilyId: family.id, familyOccurrenceId: family.id });
            continue;
        }
        for (const children of buckets)
        {
            // Anchor the key to a reconverging branch rather than an ordinary
            // sibling that may enter or leave this visible group.
            const anchor = children.find(child => ordered.some(other =>
                !children.includes(other) && overlaps(reachable(child), reachable(other))));
            const key = 'elk-family-occurrence:' + JSON.stringify([family.id, anchor]);
            visualFamilies.push({ ...family, id: key, canonicalFamilyId: family.id, familyOccurrenceId: key,
                splitSiblings: true, children: family.children.filter(id => children.includes(id)) });
        }
    }
    for (const list of households.values()) list.length = 0;
    for (const family of visualFamilies)
        for (const parent of family.parents) households.get(parent).push(family);

    const owners = new Map();
    const overrides = new Map(),
        decisions = [],
        entries = [];
    const usedIds = new Set([...byId.keys(), ...visualFamilies.map(family => family.id)]);

    function freshId(personId, familyId)
    {
        const base = 'occ-' + encodeURIComponent(personId) + '-' + encodeURIComponent(familyId);
        let id = base,
            n = 1;
        while (usedIds.has(id)) id = base + '-' + (++n);
        usedIds.add(id);
        return id;
    }
    for (const p of canonicalPeople)
    {
        const position = byId.get(p.id).index;
        // Multiple records with the same partner stay together. Treat them as one
        // co-parent context for duplicate detection but preserve each family ID.
        const contexts = new Map();
        for (const f of households.get(p.id))
        {
            const peer = f.parents.find(id => id !== p.id) ?? null;
            const contextId = f.splitSiblings || peer === null ? f.familyOccurrenceId : peer;
            if (!contexts.has(contextId)) contexts.set(contextId,
            {
                peer,
                contextId,
                families: [],
                children: new Set(),
                descendants: new Set()
            });
            const c = contexts.get(contextId);
            c.families.push(f);
            for (const id of f.children)
            {
                c.children.add(id);
                if ((selectedParents?.get(id)?.size || 0) <= 1)
                    for (const d of reachable(id)) c.descendants.add(d);
            }
        }
        const parts = [...contexts.values()].sort((a, b) => a.contextId.localeCompare(b.contextId)),
            conflicts = new Map(parts.map(c => [c, new Set()])),
            evidence = [];
        let ambiguous = false;
        for (let i = 0; i < parts.length; i++)
            for (const b of parts.slice(i + 1))
            {
                const a = parts[i];
                if (!overlaps(a.descendants, b.descendants)) continue;
                // Shared immediate children indicate alternative parent records, not the
                // independent ancestral branches this policy is designed to unfold.
                if (overlaps(a.children, b.children) || overlaps(a.children, b.descendants) || overlaps(b.children, a.descendants))
                {
                    ambiguous = true;
                    continue;
                }
                conflicts.get(a).add(b);
                conflicts.get(b).add(a);
                evidence.push(
                {
                    families: [a.families.map(f => f.id), b.families.map(f => f.id)],
                    commonDescendants: [...a.descendants].filter(id => b.descendants.has(id)).sort()
                });
            }
        // A split family provides explicit branch ownership even if an
        // unrelated alternative household also needs a separate diagnosis.
        const siblingSplit = parts.some(context => context.families.some(family => family.splitSiblings));
        if (ambiguous)
        {
            deferred.push({
                personId: p.id,
                reason: 'Overlapping or incomplete co-parent contexts; retained without splitting',
                evidence
            });
        }
        if (!evidence.length || (ambiguous && !siblingSplit))
        {
            entries.push(
            {
                person:
                {
                    ...p,
                    personId: p.id,
                    occurrenceId: p.id,
                    primary: true,
                    occurrenceCount: 1,
                    contextFamilyIds: [...new Set(households.get(p.id).map(family => family.canonicalFamilyId))].sort()
                },
                position
            });
            continue;
        }
        // Partition conflicting partner contexts into distinct visual appearances.
        // Greedy deterministic coloring is sufficient for this bounded experiment;
        // compatible/unrelated partnerships stay together rather than multiplying cards.
        const buckets = [];
        for (const c of parts)
        {
            let bucket = buckets.find(b => b.every(other => !conflicts.get(c).has(other)));
            if (!bucket)
            {
                bucket = [];
                buckets.push(bucket);
            }
            bucket.push(c);
        }
        // Preserve the original record's relative input order at the nearest
        // co-parent context; insert other occurrences beside their own co-parent.
        // This is input ordering only, never a screen-coordinate constraint.
        const anchor = b => b.filter(c => c.peer !== null).map(c => byId.get(c.peer).index).sort((a, z) => Math.abs(a - position) - Math.abs(z - position) || a - z)[0] ?? position;
        const ranked = [...buckets].sort((a, b) => Math.abs(anchor(a) - position) - Math.abs(anchor(b) - position) || anchor(a) - anchor(b));
        const original = ranked[0];
        const appearances = [];
        const hasParents = parentFamilies.get(p.id).length > 0;
        const preferred = preferences.get(p.id);
        const exactBucket = buckets.find(bucket => bucket.some(context => context.contextId === preferred));
        const legacyBuckets = buckets.filter(bucket => bucket.some(context => context.peer === preferred));
        const preferredBucket = exactBucket || (legacyBuckets.length === 1 ? legacyBuckets[0] : null);
        const expandedBucket = preferredBucket || original;
        for (const bucket of buckets)
        {
            const fs = bucket.flatMap(context => context.families);
            const familyIds = fs.map(family => family.id).sort();
            const contextKey = JSON.stringify(bucket.filter(context => conflicts.get(context).size > 0)
                .map(context => context.contextId).sort());
            const anchorContext = bucket.find(context => conflicts.get(context).size > 0);
            const occurrenceId = 'elk-occurrence:' + JSON.stringify([p.id, contextKey]);
            const id = bucket === original ? p.id : freshId(p.id, familyIds[0]);
            if (bucket === expandedBucket) owners.set(p.id, id);
            entries.push(
            {
                person:
                {
                    ...p,
                    id,
                    personId: p.id,
                    occurrenceId,
                    primary: bucket === original,
                    occurrenceCount: buckets.length,
                    contextKey,
                    contextFamilyIds: [...new Set(fs.map(family => family.canonicalFamilyId))].sort(),
                    contextFamilyOccurrenceIds: familyIds,
                    hasParents,
                    expanded: hasParents && bucket === expandedBucket,
                    preferredPeer: anchorContext?.peer,
                    preferredContext: anchorContext?.contextId,
                    contextRoots: [...new Set(evidence.filter(item => item.families.some(group =>
                        group.some(familyId => familyIds.includes(familyId)))).flatMap(item => item.commonDescendants))].sort()
                },
                position: bucket === original ? position : anchor(bucket) + .5
            });
            appearances.push(
            {
                occurrenceId,
                familyIds,
                contextKey
            });
            for (const f of fs)
            {
                if (!overrides.has(f.id)) overrides.set(f.id, new Map());
                overrides.get(f.id).set(p.id, id);
            }
        }
        decisions.push(
        {
            personId: p.id,
            reason: 'Distinct child branches reconverge in ancestry',
            evidence,
            appearances
        });
    }
    entries.sort((a, b) => a.position - b.position || a.person.id.localeCompare(b.person.id));
    const ancestorPeople = entries.map(e => e.person);
    const ancestorFamilies = visualFamilies.map(f => (
    {
        ...f,
        parents: f.parents.map(id => overrides.get(f.id)?.get(id) ?? id),
        children: f.children.map(id => owners.get(id) ?? id)
    }));
    let splitParentalContexts = false;
    const peopleByOccurrence = new Map(ancestorPeople.map(person => [person.id, person]));
    for (const [personId, contexts] of selectedParents || [])
    {
        if (contexts.size < 2) continue;
        const incoming = ancestorFamilies.filter(family => contexts.has(family.canonicalFamilyId)
            && family.children.some(id => peopleByOccurrence.get(id)?.personId === personId));
        const first = incoming.find(family => family.canonicalFamilyId === contexts.values().next().value);
        if (!first || incoming.length < 2) continue;
        const person = peopleByOccurrence.get(first.children.find(id => peopleByOccurrence.get(id)?.personId === personId));
        const appearances = [{ occurrenceId: person.occurrenceId, familyIds: [first.canonicalFamilyId] }];
        for (const family of incoming)
        {
            if (family === first) continue;
            const id = freshId(personId, family.familyOccurrenceId);
            const key = JSON.stringify(['parental-family', personId, family.familyOccurrenceId]);
            const occurrence = { ...person, id, occurrenceId: 'elk-occurrence:' + key,
                primary: false, expanded: false, preferredContext: null, hasParents: true, contextKey: key,
                contextFamilyIds: [family.canonicalFamilyId] };
            ancestorPeople.push(occurrence);
            family.children[family.children.findIndex(child => peopleByOccurrence.get(child)?.personId === personId)] = id;
            appearances.push({ occurrenceId: occurrence.occurrenceId, familyIds: [family.canonicalFamilyId] });
        }
        const copies = ancestorPeople.filter(appearance => appearance.personId === personId);
        for (const copy of copies) copy.occurrenceCount = copies.length;
        decisions.push({ personId, reason: 'Distinct selected parental families', appearances });
        splitParentalContexts = true;
    }
    const result = resolveElkOccurrenceTopology(canonicalPeople, canonicalFamilies,
        { people: ancestorPeople, families: ancestorFamilies, decisions, deferred }, focusId, preferences, freshId, splitParentalContexts);
    const { people, families } = result;
    const canonicalByOccurrence = new Map(people.map(person => [person.id, person.personId]));
    const canonicalByFamily = new Map(canonicalFamilies.map(family => [family.id, family]));
    const memberships = new Map(canonicalFamilies.map(family => [family.id, new Set(family.children)]));
    for (const family of families)
    {
        const canonical = canonicalByFamily.get(family.canonicalFamilyId);
        const remaining = memberships.get(canonical.id);
        if (family.parents.some((id, index) => canonicalByOccurrence.get(id) !== canonical.parents[index])
            || family.children.some(id => !remaining.delete(canonicalByOccurrence.get(id))))
            throw Error('Family identity lost: ' + canonical.id);
    }
    if ([...memberships.values()].some(children => children.size))
        throw Error('Missing family child membership');
    return result;
}

function resolveElkOccurrenceTopology(canonicalPeople, canonicalFamilies, accepted, focusId, preferences, freshId, splitParentalContexts = false)
{
    if (!focusId || !canonicalPeople.some(person => person.id === focusId)) return accepted;
    const focus = accepted.people.find(person => person.primary && person.personId === focusId)?.id;
    if (!focus) return accepted;
    const acceptedGraph = elkOccurrenceIncidence(accepted.people, accepted.families, focus);
    if (!acceptedGraph.conflict && acceptedGraph.rows.size === accepted.people.length
        && acceptedGraph.cycleRank === 0 && accepted.people.length === canonicalPeople.length) return accepted;
    const directParents = new Map(canonicalPeople.map(person => [person.id, new Set()]));
    const incomingCount = new Map();
    const partnerCounts = new Map();
    const pairKey = family => JSON.stringify([...family.parents].sort());
    for (const family of canonicalFamilies)
    {
        for (const child of family.children)
        {
            incomingCount.set(child, (incomingCount.get(child) || 0) + 1);
            for (const parent of family.parents) directParents.get(child).add(parent);
        }
        if (family.parents.length === 2)
        {
            const key = pairKey(family);
            partnerCounts.set(key, (partnerCounts.get(key) || 0) + 1);
        }
    }
    const ancestors = new Map();
    function ancestry(id)
    {
        if (!ancestors.has(id))
        {
            const seen = new Set();
            const queue = [id];
            for (const person of queue)
                for (const parent of directParents.get(person))
                    if (!seen.has(parent))
                    {
                        seen.add(parent);
                        queue.push(parent);
                    }
            ancestors.set(id, seen);
        }
        return ancestors.get(id);
    }
    const direct = ancestry(focusId);
    const distinctAncestors = new Set();
    const keepDirectCollapse = [focusId, ...direct].some(id =>
        [...directParents.get(id)].some(parent =>
        {
            if (distinctAncestors.has(parent)) return true;
            distinctAncestors.add(parent);
            return false;
        }));
    direct.add(focusId);

    const candidates = canonicalFamilies.filter(family =>
        family.parents.length === 2 && partnerCounts.get(pairKey(family)) === 1 &&
        family.parents.every(id => !direct.has(id) && directParents.get(id).size > 0))
        .sort((a, b) => a.id.localeCompare(b.id));
    let selected = accepted;
    if (candidates.length)
    {
        // Direct pedigree collapse keeps its accepted context partition. For a
        // collateral loop, compare the recorded households without that partition.
        const proposed = keepDirectCollapse || splitParentalContexts
            ? { people: accepted.people.map(person => ({ ...person })),
                families: accepted.families.map(family => ({ ...family, parents: [...family.parents], children: [...family.children] })) }
            : {
                people: canonicalPeople.map(person => ({ ...person, personId: person.id, occurrenceId: person.id,
                    primary: true, occurrenceCount: 1 })),
                families: canonicalFamilies.map(family => ({ ...family, parents: [...family.parents], children: [...family.children],
                    familyOccurrenceId: family.id, canonicalFamilyId: family.id }))
            };
        const basePeople = new Map(proposed.people.map(person => [person.id, person]));
        const splits = [];
        const eligible = candidates.filter(({ parents: [a, b] }) =>
            [...ancestry(a)].some(id => ancestry(b).has(id)));
        for (const candidate of eligible.slice(0, 32))
        {
            const family = proposed.families.find(item => item.familyOccurrenceId === candidate.id);
            if (!family) continue;
            const [first, second] = family.parents;
            const graph = elkOccurrenceIncidence(proposed.people, proposed.families, focus);
            if (!graph.rows.has(first) || !graph.rows.has(second) || !graph.walk(first, family).rows.has(second)) continue;
            const id = family.parents.filter(id =>
            {
                const person = basePeople.get(id);
                return person.occurrenceCount === 1 && incomingCount.get(person.personId) === 1;
            }).sort((a, b) => graph.rows.get(b).distance - graph.rows.get(a).distance || b.localeCompare(a))[0];
            if (!id) continue;
            const person = basePeople.get(id);
            const key = JSON.stringify(['marriage', person.personId, family.familyOccurrenceId]);
            const copy = { ...person, id: freshId(person.personId, key), occurrenceId: 'elk-occurrence:' + key,
                contextKey: key, primary: false, occurrenceCount: 2 };
            person.occurrenceCount = 2;
            proposed.people.push(copy);
            basePeople.set(copy.id, copy);
            family.parents[family.parents.indexOf(id)] = copy.id;
            splits.push({ person, copy, family });
        }
        const graph = elkOccurrenceIncidence(proposed.people, proposed.families, focus);
        if (splits.length && graph.rows.size === proposed.people.length && !graph.conflict
            && (acceptedGraph.conflict || graph.cycleRank <= acceptedGraph.cycleRank))
        {
            for (const { person, copy, family } of splits)
            {
                const parents = proposed.families.filter(item => item.children.includes(person.id));
                const contexts = proposed.families.filter(item => item.parents.includes(person.id));
                person.contextKey = JSON.stringify(['ancestry', person.personId]);
                for (const [appearance, households] of [[person, contexts], [copy, [family]]])
                {
                    appearance.hasParents = parents.length > 0;
                    appearance.expanded = appearance === person && parents.length > 0;
                    appearance.contextFamilyIds = [...new Set(households.map(item => item.canonicalFamilyId))].sort();
                    appearance.contextFamilyOccurrenceIds = households.map(item => item.familyOccurrenceId).sort();
                }
                if (!parents.length) continue;
                for (const parent of parents) parent.children[parent.children.indexOf(person.id)] = copy.id;
                const transferred = elkOccurrenceIncidence(proposed.people, proposed.families, focus);
                const compatible = transferred.rows.size === proposed.people.length && !transferred.conflict;
                if (compatible)
                {
                    person.preferredContext = person.contextKey;
                    copy.preferredContext = copy.contextKey;
                }
                if (compatible && preferences.get(person.personId) === copy.contextKey)
                {
                    copy.expanded = true;
                    person.expanded = false;
                }
                else
                    for (const parent of parents) parent.children[parent.children.indexOf(copy.id)] = person.id;
            }
            selected = { ...proposed, decisions: [...(keepDirectCollapse || splitParentalContexts ? accepted.decisions : []),
                ...splits.map(({ person, copy }) => ({ personId: person.personId,
                    reason: 'Collateral marriage reconnects visible ancestry',
                    appearances: [person, copy].map(item => ({ occurrenceId: item.occurrenceId, contextKey: item.contextKey,
                        familyIds: item.contextFamilyOccurrenceIds })) }))],
                deferred: accepted.deferred };
        }
    }
    if (selected === accepted && acceptedGraph.conflict) splitElkRowContexts(selected.people, selected.families, focusId, freshId);
    return selected;
}

function elkOccurrenceIncidence(people, families, focus)
{
    const links = new Map(people.map(person => [person.id, []]));
    let edges = 0;
    for (const family of families)
    {
        const members = [...family.parents.map(id => [id, 0]), ...family.children.map(id => [id, 1])];
        edges += members.length;
        links.set(family, members);
        for (const [id, offset] of members) links.get(id).push([family, -offset]);
    }
    function walk(start, excluded)
    {
        const queue = [start], rows = new Map();
        const states = new Map([[start, { row: 0, distance: 0 }]]);
        let conflict = false;
        for (const node of queue)
        {
            const location = states.get(node);
            if (typeof node === 'string') rows.set(node, location);
            for (const [next, offset] of links.get(node) || [])
            {
                if (next === excluded) continue;
                const row = location.row + offset;
                if (!states.has(next))
                {
                    states.set(next, { row, distance: location.distance + 1 });
                    queue.push(next);
                }
                else if (states.get(next).row !== row) conflict = true;
            }
        }
        return { rows, conflict };
    }
    return { ...walk(focus), walk, cycleRank: edges - people.length - families.length + 1 };
}

function splitElkRowContexts(people, families, focusId, freshId)
{
    const focus = people.find(person => person.primary && person.personId === focusId);
    if (!focus) return;

    const byId = new Map(people.map(person => [person.id, person]));
    const memberships = new Map(people.map(person => [person.id, []]));
    for (const family of families)
        for (const [ids, offset] of [[family.parents, 0], [family.children, 1]])
            ids.forEach(id => memberships.get(id).push({ family, offset }));

    const queue = [focus.id];
    const rows = new Map([[focus.id, 0]]);
    const visitedFamilies = new Set();
    const copies = new Map();
    const affected = new Set();
    // Each household gets its row from the first path that reaches it. Keep that
    // path attached and give incompatible endpoints an appearance on the new row.
    for (const id of queue)
        for (const { family, offset } of memberships.get(id))
        {
            if (visitedFamilies.has(family)) continue;
            visitedFamilies.add(family);
            const parentRow = rows.get(id) - offset;
            for (const [ids, row] of [[family.parents, parentRow], [family.children, parentRow + 1]])
                for (let index = 0; index < ids.length; index++)
                {
                    const endpoint = ids[index];
                    if (!rows.has(endpoint))
                    {
                        rows.set(endpoint, row);
                        queue.push(endpoint);
                    }
                    if (rows.get(endpoint) === row) continue;
                    if (!copies.has(endpoint)) copies.set(endpoint, new Map());
                    const appearances = copies.get(endpoint);
                    if (!appearances.has(row))
                    {
                        const person = byId.get(endpoint);
                        const contextKey = JSON.stringify(['generation', person.occurrenceId, family.familyOccurrenceId]);
                        const copy = {
                            ...person,
                            id: freshId(person.personId, contextKey),
                            occurrenceId: 'elk-occurrence:' + contextKey,
                            contextKey,
                            primary: false,
                            preferredPeer: undefined,
                            preferredContext: undefined
                        };
                        appearances.set(row, copy);
                        people.push(copy);
                        affected.add(person.personId);
                    }
                    ids[index] = appearances.get(row).id;
                }
        }

    if (!affected.size) return;
    const counts = new Map();
    const appearances = new Map();
    for (const person of people)
        if (affected.has(person.personId))
        {
            counts.set(person.personId, (counts.get(person.personId) ?? 0) + 1);
            appearances.set(person.id, { parents: false, families: [] });
        }
    for (const family of families)
    {
        for (const id of family.children)
            if (appearances.has(id)) appearances.get(id).parents = true;
        for (const id of family.parents)
            appearances.get(id)?.families.push(family);
    }
    const withParents = new Set(people.filter(person => appearances.get(person.id)?.parents)
        .map(person => person.personId));
    for (const person of people)
    {
        const appearance = appearances.get(person.id);
        if (!appearance) continue;
        person.occurrenceCount = counts.get(person.personId);
        person.hasParents = withParents.has(person.personId);
        person.expanded = appearance.parents;
        person.contextFamilyIds = [...new Set(appearance.families.map(family => family.canonicalFamilyId))].sort();
        person.contextFamilyOccurrenceIds = appearance.families.map(family => family.familyOccurrenceId).sort();
    }
}

function collectElkPartnershipGroups(solver)
{
    const { people, families, peopleById } = solver;
    const partners = new Map(people.map(p => [p.id, new Set()]));
    for (const f of families)
        for (const a of f.parents)
            for (const b of f.parents)
                if (a !== b) partners.get(a).add(b);
    const seen = new Set(),
        groups = [],
        owner = new Map();
    for (const p of people)
    {
        if (seen.has(p.id)) continue;
        const members = [p.id];
        seen.add(p.id);
        for (const id of members)
            for (const peer of partners.get(id))
                if (!seen.has(peer))
                {
                    seen.add(peer);
                    members.push(peer);
                }
        const group = {
            id: 'group:' + p.id,
            members,
            generation: p.generation
        };
        for (const id of members)
        {
            if (peopleById.get(id).generation !== group.generation) throw Error('Incompatible generation in partnership group');
            owner.set(id, group.id);
        }
        groups.push(group);
    }
    return {
        groups,
        owner
    };
}

// One principal pair per connected group. Prefer direct ancestral households,
// then proximity to the focus and visible children; stable input order breaks ties.
// Without a supplied focus (standalone fixtures), retain the stable degree-based choice.
function selectElkPrimaryPartnerships(solver, groups)
{
    const { families, peopleById, direct, distance, familyDistance } = solver;
    const result = [];
    for (const group of groups)
    {
        const fs = families.filter(f => f.parents.length === 2 && f.parents.every(id => group.members.includes(id)));
        const counts = group.members.map(id => (
        {
            id,
            count: fs.filter(f => f.parents.includes(id)).length
        }));
        counts.sort((a, b) => b.count - a.count);
        if (!counts.length || !counts[0].count) continue;
        const primary = distance.size
            ? fs.slice().sort((a, b) => Number(direct.has(b.id)) - Number(direct.has(a.id))
                || familyDistance(a) - familyDistance(b)
                || Number(b.children.length > 0) - Number(a.children.length > 0))[0]
            : fs.find(f => f.parents.includes(counts[0].id));
        const anchor = counts.find(entry => primary.parents.includes(entry.id)).id;
        const secondary = fs.filter(f => f.id !== primary.id && f.parents.includes(anchor));
        result.push(
        {
            group: group.id,
            anchor,
            primary: primary.id,
            primaryPeople: [...primary.parents],
            orderedPeople: elkOrderedPartners(primary.parents, peopleById),
            secondary: secondary.map(f => f.id),
            secondaryPeople: [...new Set(secondary.flatMap(f => f.parents.filter(id => id !== anchor && !primary.parents.includes(id))))]
        });
    }
    return result;
}

function createElkTreeGraphShell(graphBuild)
{
    const { solver } = graphBuild;
    const {
        people,
        families,
        direction,
        nominalPartnerGap,
        secondarySpacing,
        JUNCTION,
        peopleById,
        familyById,
        placementOptions,
        parentFamilies,
        ancestryOrder
    } = solver;
    const
    {
        groups,
        owner
    } = collectElkPartnershipGroups(solver);
    const primaryPairs = selectElkPrimaryPartnerships(solver, groups);
    const incoming = direction === 'DOWN' ? 'NORTH' : 'WEST',
        outgoing = direction === 'DOWN' ? 'SOUTH' : 'EAST';
    const options = {
        'elk.algorithm': 'layered',
        // Prefer model order at the root only; compound scopes fail in ELK 0.12.1.
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.direction': direction,
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.json.shapeCoords': 'PARENT',
        'elk.json.edgeCoords': 'PARENT',
        'elk.partitioning.activate': 'true',
        'elk.layered.mergeHierarchyEdges': 'false',
        'elk.layered.mergeEdges': 'false',
        'elk.spacing.nodeNode': String(nominalPartnerGap),
        'elk.layered.spacing.nodeNodeBetweenLayers': '52',
        'elk.spacing.edgeNode': '14',
        'elk.layered.spacing.edgeNodeBetweenLayers': '14',
        'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
        'elk.spacing.edgeEdge': '10',
        'elk.padding': '[top=64,left=48,bottom=64,right=48]',
        'elk.randomSeed': '1',
        ...placementOptions
    };
    const graph = {
        id: 'root',
        layoutOptions:
        {
            ...options
        },
        children: [],
        edges: []
    };
    const nodes = new Map(),
        containers = new Map(),
        edgeInfo = new Map(),
        portOwner = new Map();
    const partition = n => ({ 'elk.partitioning.partition': String(n) });

    function leaf(id, w, h, part)
    {
        const node = {
            id,
            width: w,
            height: h,
            layoutOptions:
            {
                ...partition(part),
                'elk.portConstraints': 'FIXED_SIDE'
            },
            ports: []
        };
        nodes.set(id, node);
        return node;
    }
    Object.assign(graphBuild, {
        people,
        families,
        direction,
        nominalPartnerGap,
        secondarySpacing,
        JUNCTION,
        peopleById,
        familyById,
        placementOptions,
        parentFamilies,
        ancestryOrder,
        groups,
        owner,
        primaryPairs,
        incoming,
        outgoing,
        graph,
        nodes,
        containers,
        edgeInfo,
        portOwner,
        partition,
        leaf
    });
}

function addElkTreeGraphNodes(graphBuild)
{
    const {
        people,
        families,
        direction,
        JUNCTION,
        peopleById,
        placementOptions,
        groups,
        owner,
        graph,
        containers,
        partition,
        leaf
    } = graphBuild;
    const groupPadding = 18;
    for (const group of groups)
    {
        // Vertical missing-parent compounds and reservation nodes use the
        // visible cross-axis footprint; ELK supplies the side spacing.
        const sidePadding = direction === 'DOWN'
            && group.members.some(id => peopleById.get(id).placeholder) ? 0 : groupPadding;
        // INCLUDE_CHILDREN is inherited throughout.
        const node = {
            id: group.id,
            children: [],
            edges: [],
            layoutOptions:
            {
                ...partition(group.generation),
                // Align card starts even when ordered child ports give compounds different depths.
                'elk.alignment': direction === 'DOWN' ? 'TOP' : 'LEFT',
                'elk.partitioning.activate': 'true',
                'elk.padding': `[top=${groupPadding},left=${sidePadding},bottom=${groupPadding},right=${sidePadding}]`,
                ...placementOptions
            }
        };
        graph.children.push(node);
        containers.set(group.id, node);
    }
    for (const p of people)
    {
        const node = leaf(p.id, p.width, p.height, 0);
        containers.get(owner.get(p.id)).children.push(node);
    }
    for (const f of families)
    {
        const node = leaf(f.id, JUNCTION, JUNCTION, 1);
        owner.set(f.id, owner.get(f.parents[0]));
        containers.get(owner.get(f.id)).children.push(node);
    }
    Object.assign(graphBuild, { groupPadding });
}

function createElkTreeGraphConnectors(graphBuild)
{
    const { owner, graph, nodes, containers, edgeInfo, portOwner } = graphBuild;

    function port(nodeId, id, side, index)
    {
        const node = nodes.get(nodeId);
        if (!node.ports.some(p => p.id === id))
        {
            node.ports.push(
            {
                id,
                width: 0,
                height: 0,
                layoutOptions:
                {
                    'elk.port.side': side,
                    ...(index == null ? {} : { 'elk.port.index': String(index) })
                }
            });
            portOwner.set(id, nodeId);
        }
        return id;
    }

    function edge(f, role, person, source, target)
    {
        const id = f.id + ':' + role + ':' + person;
        const sourceGroup = owner.get(portOwner.get(source)),
            targetGroup = owner.get(portOwner.get(target));
        // Define every edge in its actual containing graph, so its local ELK
        // coordinates can be translated to the root without changing geometry.
        const container = sourceGroup === targetGroup ? containers.get(sourceGroup) : graph;
        container.edges.push(
        {
            id,
            sources: [source],
            targets: [target]
        });
        edgeInfo.set(id,
        {
            familyId: f.id,
            role,
            person,
            source,
            target,
            sourceNode: portOwner.get(source),
            targetNode: portOwner.get(target)
        });
    }
    Object.assign(graphBuild, { port, edge });
}

function planElkTreeSiblingOrders(graphBuild)
{
    const { families, peopleById, parentFamilies, ancestryOrder, groups, owner, primaryPairs } = graphBuild;
    const ordered = new Map(primaryPairs.filter(pair => pair.orderedPeople).map(pair => [pair.primary, pair.orderedPeople]));
    for (const f of families)
        if (f.parents.some(id => peopleById.get(id).placeholder))
        {
            const order = elkOrderedPartners(f.parents, peopleById);
            if (order) ordered.set(f.id, order);
        }
    const groupsById = new Map(groups.map(group => [group.id, group]));
    const groupAncestryRank = id => Math.min(...groupsById.get(id).members.map(person => ancestryOrder.get(person) ?? Infinity));
    const siblingOrders = new Map();
    for (const f of families)
    {
        if (!f.chronological || f.children.length < 2) continue;
        const childGroups = f.children.map(id => owner.get(id));
        if (new Set(childGroups).size !== childGroups.length) continue;
        // Prefer the other parental household's ancestral side, not the
        // anchored child's birth rank. Unknown or opposing anchors remain flexible.
        const left = [], right = [], independent = [];
        const ownRank = groupAncestryRank(owner.get(f.id));
        let ambiguous = false;
        for (const child of f.children)
        {
            const peers = groupsById.get(owner.get(child)).members;
            const other = [...new Set(peers.flatMap(person => parentFamilies.get(person)).filter(parent => parent !== f))];
            if (!other.length) { independent.push(child); continue; }
            const ranks = other.map(parent => groupAncestryRank(owner.get(parent.id)));
            if (ranks.every(rank => rank < ownRank)) left.push({ child, rank: Math.min(...ranks) });
            else if (Number.isFinite(ownRank) && ranks.every(rank => rank > ownRank && Number.isFinite(rank)))
                right.push({ child, rank: Math.min(...ranks) });
            else ambiguous = true;
        }
        const anchoredOrder = list => list.sort((a, b) => a.rank - b.rank).map(item => item.child);
        siblingOrders.set(f.id, { children: ambiguous ? null : [...anchoredOrder(left), ...independent, ...anchoredOrder(right)], independent });
    }
    Object.assign(graphBuild, { ordered, siblingOrders });
}

function addElkTreeGraphFamilyEdges(graphBuild)
{
    const {
        dynamicSpacings,
        people,
        families,
        direction,
        nominalPartnerGap,
        secondarySpacing,
        primaryPairs,
        incoming,
        outgoing,
        nodes,
        port,
        edge,
        ordered,
        siblingOrders
    } = graphBuild;
    for (const f of families)
    {
        const order = ordered.get(f.id);
        const childOrder = siblingOrders.get(f.id)?.children || f.children;
        const chronological = Boolean(siblingOrders.get(f.id)?.children);
        // ELK numbers fixed ports clockwise: north/east follow the visual
        // cross axis; south/west reverse it.
        if (order || chronological) nodes.get(f.id).layoutOptions['elk.portConstraints'] = 'FIXED_ORDER';
        const join = order ? null : port(f.id, f.id + ':parents', incoming,
            chronological ? (direction === 'DOWN' ? 0 : f.children.length) : null);
        const descendants = chronological ? null : port(f.id, f.id + ':children', outgoing,
            order ? (direction === 'DOWN' ? 2 : 0) : null);
        for (const parent of f.parents)
        {
            const index = order?.indexOf(parent);
            const target = join || port(f.id, f.id + ':parents:' + parent, incoming,
                direction === 'DOWN' ? index : (chronological ? f.children.length + 1 : 2) - index);
            edge(f, 'parent', parent, port(parent, parent + ':out:' + f.id, outgoing), target);
        }
        for (const [index, child] of childOrder.entries())
        {
            const source = descendants || port(f.id, f.id + ':children:' + child, outgoing,
                direction === 'DOWN' ? (order ? 2 : 1) + f.children.length - 1 - index : index);
            edge(f, 'child', child, source, port(child, child + ':in:' + f.id, incoming));
        }
    }
    // Per-element minimum node spacing: this is not a flexible maximum or
    // guaranteed descendant alignment. Test the documented IndividualSpacings string.
    const partnered = new Set(families.filter(family => family.parents.length === 2).flatMap(family => family.parents));
    for (const person of people)
    {
        const minimum = Math.max(partnered.has(person.id) ? nominalPartnerGap : 0,
            direction === 'RIGHT' ? person.focusClearance || 0 : 0);
        if (minimum) nodes.get(person.id).layoutOptions['elk.spacing.individual'] = 'spacing.nodeNode:' + minimum;
    }
    for (const pair of primaryPairs)
        for (const id of pair.secondaryPeople)
        {
            const spacing = dynamicSpacings?.get(id) ?? secondarySpacing;
            if (!Number.isFinite(spacing) || spacing < secondarySpacing || spacing > secondarySpacing + 600) throw Error('Invalid dynamic spacing: ' + id);
            nodes.get(id).layoutOptions['elk.spacing.individual'] = 'spacing.nodeNode:' + spacing;
        }
}

function orderElkTreeGraphGroups(graphBuild)
{
    const {
        peopleById,
        familyById,
        ancestryOrder,
        owner,
        primaryPairs,
        graph,
        ordered,
        siblingOrders
    } = graphBuild;
    // Stable topological preference for principal partner and parent-slot order.
    // This only changes ELK input order, never record order or card positions.
    for (const group of graph.children)
    {
        const members = group.children.filter(node => peopleById.has(node.id)).map(node => node.id);
        const constraints = [...ordered.values()].filter(ids => ids.every(id => members.includes(id)));
        const remaining = [...members], sorted = [];
        while (remaining.length)
        {
            const index = remaining.findIndex(id => !constraints.some(([a, b]) => b === id && remaining.includes(a)));
            if (index < 0) break; // Leave conflicting constraints for the existing diagnostics.
            sorted.push(remaining.splice(index, 1)[0]);
        }
        const rank = new Map([...sorted, ...remaining].map((id, i) => [id, i]));
        // Orient the junction order of a simple partnership path around its
        // principal pair. Leave the person order and all secondary placement
        // constraints unchanged. Branches, cycles and placeholders retain
        // the ordinary native preference.
        const junctionRank = new Map();
        const pair = primaryPairs.find(pair => pair.group === group.id);
        if (pair?.orderedPeople && members.length >= 4
            && members.every(id => !peopleById.get(id).placeholder))
        {
            const neighbours = new Map(members.map(id => [id, new Set()]));
            const junctions = group.children.filter(node => familyById.has(node.id));
            for (const node of junctions)
            {
                const parents = familyById.get(node.id).parents;
                if (parents.length !== 2) continue;
                const [a, b] = parents;
                neighbours.get(a).add(b);
                neighbours.get(b).add(a);
            }
            const [a, b] = pair.orderedPeople;
            if (neighbours.get(a).size === 2 && neighbours.get(b).size === 2
                && [...neighbours.values()].every(peers => peers.size <= 2))
            {
                function extend(start, previous)
                {
                    const path = [], seen = new Set([start, previous]);
                    let next = [...neighbours.get(start)].find(id => id !== previous);
                    while (next && !seen.has(next))
                    {
                        path.push(next);
                        seen.add(next);
                        const after = [...neighbours.get(next)].find(id => id !== start);
                        start = next;
                        next = after;
                    }
                    return path;
                }
                const sequence = [...extend(a, b).reverse(), a, b, ...extend(b, a)];
                if (sequence.length === members.length && new Set(sequence).size === members.length)
                {
                    const pathRank = new Map(sequence.map((id, i) => [id, i]));
                    for (const node of junctions)
                        junctionRank.set(node.id, Math.min(...familyById.get(node.id).parents.map(id => pathRank.get(id))));
                }
            }
        }
        group.children.sort((a, b) => (rank.get(a.id) ?? members.length) - (rank.get(b.id) ?? members.length)
            || (junctionRank.get(a.id) ?? 0) - (junctionRank.get(b.id) ?? 0));
    }
    // Prefer paternal-before-maternal ancestral households at the root.
    // The bottom-up sweep keeps internal ordering local while ELK can still
    // optimize the relative positions of the compound groups.
    const groupRank = group => Math.min(...group.children.map(node => ancestryOrder.get(node.id) ?? Infinity));
    graph.children.sort((a, b) => groupRank(a) - groupRank(b));
    // The existing ancestry order is the stable tie-break for compatible
    // chronological constraints on root groups. ELK still minimizes crossings.
    if (siblingOrders.size)
        graph.children = orderElkSiblingGroups(graph.children, siblingOrders, owner);
}

function addElkTreeGraphReservations(graphBuild)
{
    const { people, direction, owner, incoming, outgoing, graph, partition, groupPadding, port } = graphBuild;
    // A missing-parent slot reserves a single non-branching footprint in
    // each earlier visible generation. These are native layout constraints,
    // never people, occurrence families, or visible relationship edges.
    const reservationNodes = new Map();
    const reservationEdges = new Set();
    const reservationPorts = new Set();
    for (const person of people)
    {
        if (!person.placeholder || person.generation <= 0) continue;
        let target = port(person.id, person.id + ':reserve-in', incoming);
        reservationPorts.add(target);
        for (let generation = person.generation - 1; generation >= 0; generation--)
        {
            const id = 'reservation:' + person.id + ':' + generation;
            const out = id + ':out', input = id + ':in';
            const node = {
                id,
                // Vertical reservations match the visible slot width; side spacing is native.
                width: person.width + (direction === 'DOWN' ? 0 : 2 * groupPadding),
                height: person.height + 2 * groupPadding,
                layoutOptions:
                {
                    ...partition(generation),
                    'elk.portConstraints': 'FIXED_SIDE',
                    'elk.alignment': direction === 'DOWN' ? 'TOP' : 'LEFT'
                },
                ports: [
                    { id: input, width: 0, height: 0, layoutOptions: { 'elk.port.side': incoming } },
                    { id: out, width: 0, height: 0, layoutOptions: { 'elk.port.side': outgoing } }
                ]
            };
            reservationNodes.set(id, { owner: owner.get(person.id), generation });
            graph.children.push(node);
            const edgeId = id + ':edge';
            // Prefer straight reservation chains; native crossing minimization remains enabled.
            graph.edges.push({ id: edgeId, sources: [out], targets: [target],
                layoutOptions: { 'elk.layered.priority.straightness': '100' } });
            reservationEdges.add(edgeId);
            target = input;
        }
    }
    Object.assign(graphBuild, { reservationNodes, reservationEdges, reservationPorts });
}

function buildElkTreeGraph(solver, dynamicSpacings = null)
{
    const graphBuild = { solver, dynamicSpacings };
    createElkTreeGraphShell(graphBuild);
    const { direction, groups, owner, primaryPairs, graph, edgeInfo } = graphBuild;
    addElkTreeGraphNodes(graphBuild);
    createElkTreeGraphConnectors(graphBuild);
    planElkTreeSiblingOrders(graphBuild);
    const { ordered } = graphBuild;
    addElkTreeGraphFamilyEdges(graphBuild);
    orderElkTreeGraphGroups(graphBuild);
    addElkTreeGraphReservations(graphBuild);
    const { reservationNodes, reservationEdges, reservationPorts } = graphBuild;
    return {
        graph,
        groups,
        owner,
        reservationNodes,
        reservationEdges,
        reservationPorts,
        edgeInfo,
        direction,
        primaryPairs,
        ordered
    };
}

function flattenElkTreeLayout(solver, graph, model)
{
    const { people, families, peopleById, familyById } = solver;
    const boxes = [],
        junctions = [],
        groups = [],
        ports = [],
        paths = [],
        issues = [],
        reservations = [],
        seenEdges = new Set(),
        allShapes = new Map(),
        boxCounts = new Map(),
        junctionCounts = new Map(),
        pathsByEdgeId = new Map();
    const finite = (...values) => values.every(Number.isFinite);
    const absolute = (p, x, y) => (
    {
        x: p.x + x,
        y: p.y + y
    });

    function walk(node, ox, oy, isRoot = false)
    {
        const x = isRoot ? 0 : ox + node.x,
            y = isRoot ? 0 : oy + node.y;
        if (!finite(x, y, node.width, node.height)) throw Error('Missing ELK node geometry: ' + node.id);
        const shape = {
            id: node.id,
            x,
            y,
            w: node.width,
            h: node.height
        };
        if (model.reservationNodes.has(node.id))
        {
            reservations.push({ ...shape, ...model.reservationNodes.get(node.id) });
            return;
        }
        allShapes.set(node.id, shape);
        if (peopleById.has(node.id))
        {
            boxes.push(shape);
            boxCounts.set(node.id, (boxCounts.get(node.id) || 0) + 1);
        }
        else if (familyById.has(node.id))
        {
            junctions.push(shape);
            junctionCounts.set(node.id, (junctionCounts.get(node.id) || 0) + 1);
        }
        else if (!isRoot) groups.push(shape);
        for (const port of node.ports || [])
        {
            if (model.reservationPorts.has(port.id)) continue;
            if (!finite(port.x, port.y)) issues.push('Missing port coordinate: ' + port.id);
            else ports.push(
            {
                id: port.id,
                node: node.id,
                x: x + port.x + (port.width || 0) / 2,
                y: y + port.y + (port.height || 0) / 2
            });
        }
        for (const edge of node.edges || [])
        {
            if (model.reservationEdges.has(edge.id)) continue;
            const info = model.edgeInfo.get(edge.id);
            if (!info)
            {
                issues.push('Unexpected edge: ' + edge.id);
                continue;
            }
            if (seenEdges.has(edge.id)) issues.push('Repeated edge: ' + edge.id);
            seenEdges.add(edge.id);
            if (!edge.sections?.length)
            {
                issues.push('Missing route: ' + edge.id);
                continue;
            }
            if (JSON.stringify(edge.sources) !== JSON.stringify([info.source]) || JSON.stringify(edge.targets) !== JSON.stringify([info.target])) issues.push('Changed endpoints: ' + edge.id);
            for (const section of edge.sections)
            {
                const points = [section.startPoint, ...(section.bendPoints || []), section.endPoint];
                if (!points.every(p => p && finite(p.x, p.y)))
                {
                    issues.push('Invalid section: ' + edge.id);
                    continue;
                }
                const sectionPath = {
                    id: edge.id,
                    section: section.id,
                    family: info.familyId,
                    role: info.role,
                    person: info.person,
                    points: points.map(p => absolute(p, x, y))
                };
                paths.push(sectionPath);
                let edgePaths = pathsByEdgeId.get(edge.id);
                if (!edgePaths)
                {
                    edgePaths = [];
                    pathsByEdgeId.set(edge.id, edgePaths);
                }
                edgePaths.push(sectionPath);
            }
        }
        for (const child of node.children || []) walk(child, x, y);
    }
    walk(graph, 0, 0, true);
    if (reservations.length !== model.reservationNodes.size || new Set(reservations.map(r => r.id)).size !== reservations.length)
        issues.push('Missing or repeated reservation geometry');
    for (const id of model.edgeInfo.keys())
        if (!seenEdges.has(id)) issues.push('Missing edge: ' + id);
    for (const person of people)
        if ((boxCounts.get(person.id) || 0) !== 1) issues.push('Expected one card: ' + person.id);
    for (const family of families)
        if ((junctionCounts.get(family.id) || 0) !== 1) issues.push('Expected one junction: ' + family.id);
    const portsById = new Map(ports.map(p => [p.id, p]));
    // Endpoint/section continuity: ELK can split a single edge at hierarchy ports.
    // Check the returned polyline network rather than inventing a missing segment.
    const near = (a, b) => Math.abs(a.x - b.x) < .1 && Math.abs(a.y - b.y) < .1;
    for (const [id, info] of model.edgeInfo)
    {
        const pieces = pathsByEdgeId.get(id) || [],
            a = portsById.get(info.source),
            b = portsById.get(info.target);
        if (!a || !b || !pieces.length)
        {
            issues.push('Missing endpoint geometry: ' + id);
            continue;
        }
        const segs = pieces.map(p => [p.points[0], p.points.at(-1)]);
        let frontier = [a],
            remaining = [...segs];
        for (let i = 0; i < frontier.length; i++)
            for (let j = remaining.length - 1; j >= 0; j--)
            {
                const [u, v] = remaining[j];
                if (near(frontier[i], u) || near(frontier[i], v))
                {
                    frontier.push(u, v);
                    remaining.splice(j, 1);
                }
            }
        if (!frontier.some(p => near(p, b)) || remaining.length) issues.push('Disconnected route sections: ' + id);
    }
    return {
        boxes,
        reservations,
        junctions,
        groups,
        ports,
        paths,
        issues,
        width: graph.width,
        height: graph.height
    };
}

function elkSecondaryJunctionPosition(leftEdge, rightEdge, childCenters)
{
    const middle = (leftEdge + rightEdge) / 2;
    if (!childCenters.length) return middle;
    const target = (Math.min(...childCenters) + Math.max(...childCenters)) / 2;
    const clearance = Math.min(16, (rightEdge - leftEdge) / 2);
    return Math.max(leftEdge + clearance, Math.min(rightEdge - clearance, target));
}

function prepareElkPartnershipRouting(partnershipRouting)
{
    const { solver, raw, model } = partnershipRouting;
    const { families, familyById, nativePathIndex } = solver;
    const vertical = model.direction === 'DOWN',
        to = (p) => vertical ?
        {
            u: p.x,
            v: p.y
        } :
        {
            u: p.y,
            v: p.x
        },
        from = (p) => vertical ?
        {
            x: p.u,
            y: p.v
        } :
        {
            x: p.v,
            y: p.u
        };
    const box = b => (
    {
        id: b.id,
        u: vertical ? b.x : b.y,
        v: vertical ? b.y : b.x,
        w: vertical ? b.w : b.h,
        h: vertical ? b.h : b.w
    });
    const byId = new Map(raw.boxes.map(b => [b.id, box(b)])),
        oldJunctions = new Map(raw.junctions.map(b => [b.id, box(b)]));
    if (raw.paths !== nativePathIndex.paths)
    {
        nativePathIndex.paths = raw.paths;
        nativePathIndex.byFamily = new Map();
        for (const path of raw.paths)
        {
            if (!nativePathIndex.byFamily.has(path.family)) nativePathIndex.byFamily.set(path.family, []);
            nativePathIndex.byFamily.get(path.family).push(path);
        }
    }
    const nativePorts = new Map();
    for (const port of raw.ports)
    {
        if (!nativePorts.has(port.node)) nativePorts.set(port.node, new Map());
        const ports = nativePorts.get(port.node);
        if (!ports.has(port.id)) ports.set(port.id, port);
    }
    const paths = [],
        junctions = [],
        underpasses = [],
        issues = [...raw.issues],
        pendingChildren = [],
        junctionMoves = [];
    const secondaryFamilies = new Set((model.primaryPairs || []).flatMap(pair => pair.secondary));
    const ports = raw.ports.filter(p => !p.id.includes(':out:') && !familyById.has(p.node));
    const EPS = .02;
    const point = (u, v) => (
    {
        u,
        v
    });
    const add = (f, role, person, points, extended = false) =>
    {
        const clean = points.filter((p, i) => !i || Math.abs(p.u - points[i - 1].u) > EPS || Math.abs(p.v - points[i - 1].v) > EPS);
        if (clean.length < 2) return;
        paths.push(
        {
            id: f.id + ':' + role + ':' + person,
            section: f.id + ':' + role + ':' + person + ':' + paths.length,
            family: f.id,
            role,
            person,
            extended,
            points: clean.map(from)
        });
    };
    const fail = message =>
    {
        throw Error(message);
    };
    Object.assign(partnershipRouting, {
        families,
        nativePathIndex,
        to,
        from,
        byId,
        oldJunctions,
        nativePorts,
        paths,
        junctions,
        underpasses,
        issues,
        pendingChildren,
        junctionMoves,
        secondaryFamilies,
        ports,
        EPS,
        point,
        add,
        fail
    });
}

function routeElkPartnershipGroups(partnershipRouting)
{
    const {
        solver,
        raw,
        model,
        families,
        nativePathIndex,
        to,
        from,
        byId,
        oldJunctions,
        nativePorts,
        paths,
        junctions,
        underpasses,
        issues,
        pendingChildren,
        junctionMoves,
        secondaryFamilies,
        ports,
        EPS,
        point,
        add,
        fail
    } = partnershipRouting;
    const familiesByGroup = new Map();
    for (const family of families)
    {
        const group = model.owner.get(family.id);
        if (!familiesByGroup.has(group)) familiesByGroup.set(group, []);
        familiesByGroup.get(group).push(family);
    }
    for (const group of model.groups)
    {
        const fs = familiesByGroup.get(group.id);
        if (!fs) continue;
        const cards = group.members.map(id => byId.get(id)).sort((a, b) => a.u - b.u);
        const center = cards[0].v + cards[0].h / 2;
        if (cards.some(c => Math.abs(c.v + c.h / 2 - center) > EPS)) fail('Partnership group not aligned: ' + group.id);
        const entries = fs.map(f =>
        {
            const idx = f.parents.map(id => cards.findIndex(c => c.id === id)).sort((a, b) => a - b);
            const j = oldJunctions.get(f.id);
            if (!j) fail('Missing ELK junction: ' + f.id);
            return {
                f,
                left: idx[0],
                right: idx.at(-1),
                old: j,
                span: idx.at(-1) - idx[0]
            };
        }).sort((a, b) => a.span - b.span || a.f.id.localeCompare(b.f.id));
        const usedGaps = new Set(),
            lanes = [];
        // Allocate short direct pairs first. Extended pairs use the closest unused
        // gap to their original ELK junction and an upper parallel lane.
        for (const e of entries)
        {
            if (e.left === e.right)
            {
                const card = cards[e.left];
                e.u = card.u + card.w / 2;
                e.v = card.v + card.h;
                continue;
            }
            const candidates = [];
            for (let i = e.left; i < e.right; i++)
            {
                const a = cards[i],
                    b = cards[i + 1],
                    gap = b.u - a.u - a.w;
                if (gap >= 14) candidates.push(
                {
                    i,
                    u: (a.u + a.w + b.u) / 2,
                    used: usedGaps.has(i),
                    d: Math.abs((a.u + a.w + b.u) / 2 - (e.old.u + e.old.w / 2))
                });
            }
            candidates.sort((a, b) => Number(a.used) - Number(b.used) || a.d - b.d || a.i - b.i);
            if (!candidates.length)
            {
                issues.push('No usable inline gap: ' + e.f.id);
                e.native = true;
                continue;
            }
            const slot = candidates[0];
            usedGaps.add(slot.i);
            e.slot = slot.i;
            e.u = slot.u;
            if (secondaryFamilies.has(e.f.id) && e.f.children.length)
            {
                const childCards = e.f.children.map(id => byId.get(id));
                if (childCards.some(c => !c)) fail('Missing child card for secondary junction: ' + e.f.id);
                const centers = childCards.map(c => c.u + c.w / 2);
                const target = (Math.min(...centers) + Math.max(...centers)) / 2;
                const leftEdge = cards[slot.i].u + cards[slot.i].w,
                    rightEdge = cards[slot.i + 1].u;
                e.u = elkSecondaryJunctionPosition(leftEdge, rightEdge, centers);
                junctionMoves.push(
                {
                    family: e.f.id,
                    from: slot.u,
                    to: e.u,
                    target,
                    offsetBefore: Math.abs(slot.u - target),
                    offsetAfter: Math.abs(e.u - target)
                });
            }
            let lane = 0;
            while ((lanes[lane] || []).some(other => Math.max(e.left, other.left) < Math.min(e.right, other.right))) lane++;
            (lanes[lane] ||= []).push(e);
            e.v = center - lane * 12;
            if (cards.some(c => e.v < c.v + 7 || e.v > c.v + c.h - 7)) fail('Insufficient room for distinct inline lanes: ' + group.id);
        }
        for (const e of entries)
        {
            const
            {
                f,
                u,
                v,
                left,
                right,
                old
            } = e;
            if (e.native)
            {
                paths.push(...(nativePathIndex.byFamily.get(f.id) || []).map(path => (
                {
                    ...path,
                    native: true
                })));
                junctions.push(raw.junctions.find(junction => junction.id === f.id));
                continue;
            }
            const centerPoint = from(point(u, v));
            junctions.push(
            {
                id: f.id,
                x: centerPoint.x - 5,
                y: centerPoint.y - 5,
                w: 10,
                h: 10
            });
            // Draw each partner half-line to its own junction, clipped at unrelated
            // cards. Leave a 3px clearance rather than suggesting that an unrelated
            // card is a member of that family. No visible line goes through a card.
            for (const i of left === right ? [] : [left, right])
            {
                const card = cards[i],
                    start = i === left ? card.u + card.w : card.u;
                const lo = Math.min(start, u),
                    hi = Math.max(start, u),
                    holes = [];
                for (let k = left + 1; k < right; k++)
                {
                    const c = cards[k];
                    if (c.u >= hi || c.u + c.w <= lo) continue;
                    holes.push([Math.max(lo, c.u - 3), Math.min(hi, c.u + c.w + 3)]);
                    underpasses.push(
                    {
                        family: f.id,
                        card: c.id,
                        partner: card.id
                    });
                }
                let cursor = lo;
                for (const [a, b] of holes.sort((a, b) => a[0] - b[0]))
                {
                    if (a > cursor + EPS) add(f, 'parent', card.id, [point(cursor, v), point(a, v)], e.span > 1);
                    cursor = Math.max(cursor, b);
                }
                if (hi > cursor + EPS) add(f, 'parent', card.id, [point(cursor, v), point(hi, v)], e.span > 1);
                const pp = from(point(start, v));
                ports.push(
                {
                    id: card.id + ':inline:' + f.id,
                    node: card.id,
                    ...pp
                });
            }
            const fpaths = (nativePathIndex.byFamily.get(f.id) || []).filter(p => p.role === 'child');
            // Unified routing needs only the native endpoints, not a particular
            // bend pattern. Three or more children can have different ELK rails.
            if (raw.issues.length) fail('ELK output has unresolved geometry or endpoint issues');
            const targets = f.children.map(person =>
            {
                const port = nativePorts.get(person)?.get(person + ':in:' + f.id);
                if (!port || !fpaths.some(p => p.person === person)) fail('Missing ELK child endpoint: ' + f.id + ':' + person);
                return {
                    person,
                    target: to(port)
                };
            });
            if (!targets.length) continue;
            const nativeLevels = fpaths.flatMap(p => p.points.map(to).slice(1).flatMap((b, i) =>
            {
                const a = to(p.points[i]);
                return Math.abs(a.v - b.v) < EPS && Math.abs(a.u - b.u) > EPS ? [a.v] : [];
            })).sort((a, b) => a - b);
            const rail = nativeLevels.length ? nativeLevels[Math.floor(nativeLevels.length / 2)] : (old.v + old.h + Math.min(...targets.map(t => t.target.v))) / 2;
            pendingChildren.push(
            {
                f,
                u,
                v,
                rail,
                targets
            });
            ports.push(
            {
                id: f.id + ':inline:children',
                node: f.id,
                ...centerPoint
            });

        }
    }
}

function routeElkChildRails(partnershipRouting)
{
    const {
        solver,
        raw,
        families,
        byId,
        paths,
        junctions,
        pendingChildren,
        point,
        add,
        fail
    } = partnershipRouting;
    // Allocate all child rails for a generation band together, before drawing them.
    // The supplied person coordinates, group extents and child ports stay untouched.
    const railBands = allocateElkUnifiedRails(solver, pendingChildren, [...byId.values()]);
    for (const entry of pendingChildren)
    {
        const
        {
            f,
            u,
            v,
            rail,
            targets
        } = entry;
        for (const
            {
                person,
                target
            }
            of targets) add(f, 'child', person, [point(u, v), point(u, rail), point(target.u, rail), target]);
    }
    if (junctions.length !== families.length) fail('Missing inline family junction');
    const actual = new Set(paths.map(p => p.id));
    for (const f of families)
        for (const [role, ids] of [
                ['parent', f.parents.length === 1 ? [] : f.parents],
                ['child', f.children]
            ])
            for (const id of ids)
                if (!actual.has(f.id + ':' + role + ':' + id)) fail('Missing visible relationship: ' + f.id + ':' + id);
    const boxes = raw.boxes;
    const groups = raw.groups;
    Object.assign(partnershipRouting, { railBands, boxes, groups });
}

function inlineElkTreePartnerships(solver, raw, model)
{
    const partnershipRouting = { solver, raw, model };
    prepareElkPartnershipRouting(partnershipRouting);
    const { paths, junctions, underpasses, issues, junctionMoves, ports } = partnershipRouting;
    routeElkPartnershipGroups(partnershipRouting);
    routeElkChildRails(partnershipRouting);
    const { railBands, boxes, groups } = partnershipRouting;
    return {
        ...raw,
        boxes,
        groups,
        paths,
        junctions,
        ports,
        issues,
        underpasses,
        railBands,
        junctionMoves
    };
}

// One common rail per generation gap, with the minimum number of additional
// lanes when closed horizontal intervals conflict. The input is in cross/depth
// coordinates; all coordinates refer to the actual ELK layout, not a synthetic grid.
function allocateElkUnifiedRails(solver, entries, cards)
{
    const { peopleById } = solver;
    const bands = new Map(),
        clearance = 8,
        laneGap = 14,
        tolerance = .02;
    for (const e of entries)
    {
        const g = peopleById.get(e.f.parents[0]).generation;
        if (e.f.parents.some(id => peopleById.get(id).generation !== g) || e.f.children.some(id => peopleById.get(id).generation !== g + 1)) throw Error('Nonconsecutive generation rail: ' + e.f.id);
        const xs = [e.u, ...e.targets.map(t => t.target.u)];
        e.lo = Math.min(...xs);
        e.hi = Math.max(...xs);
        if (!bands.has(g)) bands.set(g, []);
        bands.get(g).push(e);
    }
    const cardsByGeneration = new Map();
    for (const card of cards)
    {
        const generation = peopleById.get(card.id).generation;
        if (!cardsByGeneration.has(generation)) cardsByGeneration.set(generation, []);
        cardsByGeneration.get(generation).push(card);
    }
    const summaries = [];
    for (const [g, items] of [...bands].sort((a, b) => a[0] - b[0]))
    {
        const parents = cardsByGeneration.get(g) || [];
        const children = cardsByGeneration.get(g + 1) || [];
        const low = Math.max(...parents.map(c => c.v + c.h)) + clearance;
        const high = Math.min(...children.map(c => c.v), ...items.flatMap(e => e.targets.map(t => t.target.v))) - clearance;
        if (high < low) throw Error('No shared clear rail corridor between generations ' + (g + 1) + ' and ' + (g + 2));
        // A clearance-separated interval cannot interact with any earlier
        // interval. Reuse the band levels, but order each such component locally.
        const order = [...items].sort((a, b) => a.lo - b.lo || a.hi - b.hi || a.f.id.localeCompare(b.f.id));
        const components = [];
        let rightmost = -Infinity;
        for (const entry of order)
        {
            if (rightmost + clearance <= entry.lo + tolerance) components.push([]);
            const lanes = components.at(-1);
            // Greedy interval partitioning uses the minimum number of lanes.
            const available = lanes.find(lane => lane.at(-1).hi + clearance <= entry.lo + tolerance);
            if (available) available.push(entry);
            else lanes.push([entry]);
            rightmost = Math.max(rightmost, entry.hi);
        }
        const count = Math.max(...components.map(lanes => lanes.length));
        const spacing = count > 1 ? Math.min(laneGap, (high - low) / (count - 1)) : laneGap;
        if (spacing < clearance) throw Error('Insufficient space for distinct descendant rails');
        const nativeLevels = items.map(e => e.rail).sort((a, b) => a - b);
        const preferred = nativeLevels[Math.floor(nativeLevels.length / 2)];
        const span = (count - 1) * spacing;
        const base = Math.max(low, Math.min(high - span, preferred - span / 2));
        const levels = Array.from({ length: count }, (_, index) => ({ level: base + index * spacing, families: [] }));
        let bestScore = 0;
        for (const lanes of components)
        {
            const local = orderElkRailLanes(lanes, tolerance);
            bestScore += local.score;
            // Center a smaller component near the native level using shared rails.
            const offset = Math.floor((count - lanes.length) / 2);
            for (const [index, lane] of local.order.entries())
            {
                const level = levels[offset + index];
                for (const entry of lanes[lane])
                {
                    entry.rail = level.level;
                    level.families.push(entry.f.id);
                }
            }
        }
        summaries.push(
        {
            generation: g + 1,
            nextGeneration: g + 2,
            levels,
            estimatedLaneIntersections: bestScore
        });
    }
    return summaries;
}

function orderElkRailLanes(lanes, tolerance)
{
    const count = lanes.length;
    const costs = lanes.map(() => Array(count).fill(0));
    const inSpan = (u, entry) => u >= entry.lo - tolerance && u <= entry.hi + tolerance;
    for (const [i, lane] of lanes.entries())
        for (let j = i + 1; j < count; j++)
        {
            const other = lanes[j];
            let first = 0;
            for (const a of lane)
            {
                while (first < other.length && other[first].hi < a.lo - tolerance) first++;
                for (let k = first; k < other.length && other[k].lo <= a.hi + tolerance; k++)
                {
                    const b = other[k];
                    // An upper rail meets a lower trunk or drops across a lower rail.
                    costs[i][j] += Number(inSpan(b.u, a))
                        + a.targets.filter(t => inSpan(t.target.u, b)).length;
                    costs[j][i] += Number(inSpan(a.u, b))
                        + b.targets.filter(t => inSpan(t.target.u, a)).length;
                }
            }
        }
    const order = lanes.map((_, index) => index);
    let score = order.reduce((total, i) =>
        total + order.slice(i + 1).reduce((sum, j) => sum + costs[i][j], 0), 0);
    if (!score) return { order, score };

    if (count <= 10)
    {
        // The first lane contributes its cost to every remaining lane below it.
        // Solve each subset once. Lowest original index wins ties.
        const size = 1 << count;
        const best = new Float64Array(size);
        const first = new Uint8Array(size);
        for (let mask = 1; mask < size; mask++)
        {
            best[mask] = Infinity;
            for (let i = 0; i < count; i++)
            {
                const bit = 1 << i;
                if (!(mask & bit)) continue;
                const rest = mask ^ bit;
                let cost = best[rest];
                for (let j = 0; j < count; j++)
                    if (rest & (1 << j)) cost += costs[i][j];
                if (cost >= best[mask]) continue;
                best[mask] = cost;
                first[mask] = i;
            }
        }
        score = best[size - 1];
        let mask = size - 1;
        for (let index = 0; index < count; index++)
        {
            order[index] = first[mask];
            mask ^= 1 << order[index];
        }
    }
    else
    {
        // Adjacent swaps only affect the swapped pair. Bound dense work.
        for (let pass = 0; pass < count; pass++)
        {
            let changed = false;
            for (let i = 0; i < count - 1; i++)
            {
                const a = order[i], b = order[i + 1];
                const delta = costs[b][a] - costs[a][b];
                if (delta >= 0) continue;
                [order[i], order[i + 1]] = [b, a];
                score += delta;
                changed = true;
            }
            if (!changed) break;
        }
    }
    return { order, score };
}

function planElkDynamicSpacing(solver, raw, model)
{
    const { secondarySpacing, EPS, peopleById, familyById } = solver;
    const floor = secondarySpacing,
        limit = floor + 600,
        vertical = model.direction === 'DOWN';
    const cards = new Map(raw.boxes.map(b => [b.id, b]));
    const cross = b => vertical ? b.x + b.w / 2 : b.y + b.h / 2;
    const size = b => vertical ? b.w : b.h;
    const requested = new Map(),
        entries = [];
    if (raw.issues.length) throw Error('Cannot measure incomplete first-pass ELK layout');
    for (const pair of model.primaryPairs)
    {
        const group = model.groups.find(g => g.id === pair.group);
        const anchor = cards.get(pair.anchor);
        if (!anchor || !group) throw Error('Missing first-pass partnership group');
        const groupCards = group.members.map(id => cards.get(id));
        if (groupCards.some(c => !c)) throw Error('Missing first-pass person card');
        for (const familyId of pair.secondary)
        {
            const f = familyById.get(familyId),
                id = f.parents.find(id => id !== pair.anchor),
                partner = cards.get(id);
            if (!partner || !pair.secondaryPeople.includes(id)) continue;
            const children = f.children.map(id => cards.get(id));
            if (children.some(c => !c)) throw Error('Missing first-pass child: ' + familyId);
            const x = cross(partner),
                side = Math.sign(x - cross(anchor));
            const target = children.length ? (Math.min(...children.map(cross)) + Math.max(...children.map(cross))) / 2 : null;
            const inward = side ? groupCards.filter(c => c.id !== id && side * (x - cross(c)) > EPS).sort((a, b) => Math.abs(x - cross(a)) - Math.abs(x - cross(b)))[0] : null;
            const gap = inward ? Math.abs(x - cross(inward)) - (size(partner) + size(inward)) / 2 : floor;
            const outward = target === null ? 0 : Math.max(0, side * (target - x));
            // An already adequate gap is retained; only request more if the child
            // midpoint lies farther outward. ELK may move the children as well.
            const wanted = outward > EPS ? Math.max(floor, Math.ceil(gap + outward)) : floor;
            const spacing = Math.min(limit, wanted);
            requested.set(id, Math.max(requested.get(id) || floor, spacing));
            entries.push(
            {
                family: familyId,
                partner: id,
                name: peopleById.get(id).name,
                side: side < 0 ? 'left/up' : side > 0 ? 'right/down' : 'undetermined',
                inwardNeighbour: inward?.id ?? null,
                firstPartnerCenter: x,
                firstChildMidpoint: target,
                firstInwardGap: gap,
                outwardDeficit: outward,
                requestedMinimum: spacing,
                capped: wanted > limit
            });
        }
    }
    return {
        requested,
        entries,
        changed: [...requested.values()].some(n => n > floor)
    };
}

async function solveElkTree(people, families, direction, calculate, focusId = null, measure = (_, fn) => fn())
{
    const nominalPartnerGap = treePartnerGap(direction);
    const secondarySpacing = 80;
    const JUNCTION = 12;
    const EPS = .02;
    const peopleById = new Map(people.map(person => [person.id, person]));
    const familyById = new Map(families.map(family => [family.id, family]));

    // Shared native layout settings for the root and its compound groups.
    const placementOptions = Object.freeze(
    {
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
        'elk.layered.crossingMinimization.hierarchicalSweepiness': '-1'
    });
    // Rank the visible occurrences relative to the focus, not canonical identities.
    const parentFamilies = new Map(people.map(person => [person.id, []]));
    const memberships = new Map(people.map(person => [person.id, []]));
    for (const family of families)
    {
        for (const child of family.children) parentFamilies.get(child).push(family);
        for (const id of [...family.parents, ...family.children]) memberships.get(id).push(family);
    }
    const direct = new Set(), ancestryOrder = new Map(), distance = new Map();
    if (peopleById.has(focusId))
    {
        const ancestors = [focusId], seen = new Set(ancestors);
        for (const id of ancestors)
            for (const family of parentFamilies.get(id))
            {
                direct.add(family.id);
                for (const parent of family.parents)
                    if (!seen.has(parent))
                    {
                        seen.add(parent);
                        ancestors.push(parent);
                    }
            }
        const queue = [focusId], visitedFamilies = new Set();
        distance.set(focusId, 0);
        for (const id of queue)
            for (const family of memberships.get(id))
            {
                if (visitedFamilies.has(family.id)) continue;
                visitedFamilies.add(family.id);
                for (const peer of [...family.parents, ...family.children])
                    if (!distance.has(peer))
                    {
                        distance.set(peer, distance.get(id) + 1);
                        queue.push(peer);
                    }
            }
        function visit(id)
        {
            if (ancestryOrder.has(id)) return;
            ancestryOrder.set(id, ancestryOrder.size);
            for (const family of parentFamilies.get(id))
                for (const parent of elkOrderedPartners(family.parents, peopleById) || family.parents)
                    visit(parent);
        }
        visit(focusId);
    }
    const familyDistance = family => Math.min(...family.parents.map(id => distance.get(id) ?? Infinity));

    // Translation trials keep the native sections as immutable endpoint and rail hints.
    const nativePathIndex = { paths: null, byFamily: undefined };

    const started = performance.now();
    const solver = {
        people,
        families,
        direction,
        nominalPartnerGap,
        secondarySpacing,
        JUNCTION,
        EPS,
        peopleById,
        familyById,
        placementOptions,
        parentFamilies,
        direct,
        ancestryOrder,
        distance,
        familyDistance,
        nativePathIndex
    };
    const first = measure('graph', () => buildElkTreeGraph(solver));
    const firstResult = await calculate(first.graph);
    let raw = measure('flatten', () => flattenElkTreeLayout(solver, firstResult, first));
    const spacingPlan = measure('spacing', () => planElkDynamicSpacing(solver, raw, first));
    let final = first;
    if (spacingPlan.changed)
    {
        final = measure('graph', () => buildElkTreeGraph(solver, spacingPlan.requested));
        const finalResult = await calculate(final.graph);
        raw = measure('flatten', () => flattenElkTreeLayout(solver, finalResult, final));
    }
    let layout;
    try
    {
        layout = measure('routing', () => inlineElkTreePartnerships(solver, raw, final));
    }
    catch (error)
    {
        // Keep every native relationship visible when the approved connector
        // presentation cannot represent the graph, and surface its diagnosis.
        layout = {
            ...raw,
            issues: [...raw.issues, error.message]
        };
    }
    if (layout.underpasses)
    {
        try
        {
            layout = measure('centering', () => refineElkTreeCentering(raw, final, people, families, layout,
                (...args) => measure('centeringReroute', () => inlineElkTreePartnerships(solver, ...args)), focusId));
        }
        catch (error)
        {
            // Keep the valid inline scene if refinement itself fails.
            layout = { ...layout, issues: [...layout.issues, 'Family centering refinement: ' + error.message] };
        }
    }
    const orderIssues = [];
    const orderDetails = [];
    const finalCards = new Map(layout.boxes.map(box => [box.id, box]));
    for (const [familyId, orderedPeople] of final.ordered)
    {
        const [male, female] = orderedPeople.map(id => finalCards.get(id));
        const cross = direction === 'DOWN' ? 'x' : 'y';
        if (male && female && male[cross] >= female[cross])
        {
            const message = `Principal partner order: ${familyId} (${male[cross]}, ${female[cross]})`;
            orderIssues.push(message);
            orderDetails.push({ message, familyId, personIds: orderedPeople });
        }
    }
    return {
        ...layout,
        issues: [...layout.issues, ...orderIssues],
        orderDetails,
        direction,
        elapsed: performance.now() - started,
        passes: final === first ? 1 : 2,
        spacing: spacingPlan.entries,
        primaryPairs: final.primaryPairs
    };
}
// Parent-slot roles are presentation metadata, not canonical gender changes.
function elkOrderedPartners(ids, people)
{
    if (ids.length !== 2) return null;
    const fatherSlot = ids.find(id => people.get(id).placeholder?.rel === 'father');
    const motherSlot = ids.find(id => people.get(id).placeholder?.rel === 'mother');
    if (fatherSlot) return [fatherSlot, ids.find(id => id !== fatherSlot)];
    if (motherSlot) return [ids.find(id => id !== motherSlot), motherSlot];
    const male = ids.find(id => people.get(id).gender === 'male');
    const female = ids.find(id => people.get(id).gender === 'female');
    return male && female ? [male, female] : null;
}

// Refine family group positions along the cross axis. The native solver still
// determines generations, internal geometry and model order.
// The existing inline router is the only publisher of refined connectors.
function occupyElkCenteringSlot(centering, id, owner, generation)
{
    const { occupiedByOwner, occupiedByGeneration } = centering;
    const item = { id, owner, generation };
    occupiedByOwner.get(owner).push(item);
    if (!occupiedByGeneration.has(generation)) occupiedByGeneration.set(generation, []);
    occupiedByGeneration.get(generation).push(item);
}

// The same feasible displacement interval protects every centering objective.
function elkCenteringTranslationBounds(centering, moved)
{
    const {
        axis,
        extent,
        clearanceByGroup,
        centeringState,
        occupiedByOwner,
        occupiedByGeneration
    } = centering;
    let min = -Infinity, max = Infinity;
    for (const id of moved)
        for (const item of occupiedByOwner.get(id))
        {
            const a = centeringState.shapes.get(item.id);
            min = Math.max(min, -a[axis]);
            for (const other of occupiedByGeneration.get(item.generation))
            {
                if (moved.has(other.owner)) continue;
                const b = centeringState.shapes.get(other.id);
                const before = a[axis] <= b[axis];
                const gap = before ? b[axis] - a[axis] - a[extent] : a[axis] - b[axis] - b[extent];
                const clearance = Math.max(clearanceByGroup.get(id), clearanceByGroup.get(other.owner));
                const available = gap - Math.min(clearance, Math.max(0, gap));
                if (before) max = Math.min(max, available);
                else min = Math.max(min, -available);
            }
        }
    return { min, max };
}

function tryElkCenteringTranslation(centering, moved, delta, bounds, protectedPairs, exactFamily = null)
{
    const { model, route, EPS, vertical, axis, extent, sceneExtent, errors, centeringState } = centering;
    if (delta < bounds.min - EPS || delta > bounds.max + EPS) return false;
    const translate = (shape, owner) => moved.has(owner) ? { ...shape, [axis]: shape[axis] + delta } : shape;
    const trial = {
        ...centeringState.current,
        boxes: centeringState.current.boxes.map(b => translate(b, model.owner.get(b.id))),
        groups: centeringState.current.groups.map(g => translate(g, g.id)),
        reservations: (centeringState.current.reservations || []).map(r => translate(r, r.owner)),
        junctions: centeringState.current.junctions.map(j => translate(j, model.owner.get(j.id))),
        ports: centeringState.current.ports.map(p => translate(p, model.owner.get(p.node)))
    };
    trial[sceneExtent] = Math.max(centeringState.current[sceneExtent], ...[...trial.groups, ...trial.reservations].map(g => g[axis] + g[extent] + (vertical ? 48 : 64)));
    const nextOffsets = errors(trial);
    // Ancestry-first moves must not be blocked by a secondary objective.
    // Secondary moves protect every previously measured ancestral balance.
    if ((exactFamily !== null && Math.abs(nextOffsets.get(exactFamily)) > EPS) || protectedPairs.some(p =>
        Math.abs(nextOffsets.get(p.f.id)) > Math.abs(centeringState.offsets.get(p.f.id)) + EPS)) return false;
    // Native path sections in trial are read-only depth/coverage hints for
    // inlinePartnerships. Every visible route must be reconstructed by it;
    // never publish a candidate that reuses native sections.
    let candidate;
    try
    {
        candidate = route(trial, model);
    }
    catch (error)
    {
        return false;
    }
    if (candidate.issues.length || candidate.paths.some(p => p.native)) return false;
    centeringState.conflicts ??= elkCenteringConflicts(centeringState.layout, axis);
    // Unchanged relations retain the same conflict keys and multiplicities.
    const candidateGeometry = elkCenteringGeometry(candidate);
    centeringState.conflictGeometry ??= elkCenteringGeometry(centeringState.layout);
    const affected = elkCenteringChangedIds(centeringState.conflictGeometry, candidateGeometry);
    const nextConflicts = elkCenteringConflicts(candidate, axis, affected);
    if ([...nextConflicts].some(([key, count]) => count > (centeringState.conflicts.get(key) || 0))) return false;
    centeringState.current = trial;
    centeringState.layout = candidate;
    centeringState.offsets = nextOffsets;
    for (const key of centeringState.conflicts.keys())
        if (JSON.parse(key).slice(1).some(id => affected.has(id))) centeringState.conflicts.delete(key);
    for (const [key, count] of nextConflicts) centeringState.conflicts.set(key, count);
    centeringState.conflictGeometry = candidateGeometry;
    centeringState.shapes = new Map([...centeringState.current.groups, ...centeringState.current.reservations].map(g => [g.id, g]));
    return true;
}

function elkPushableSiblingClosure(centering, candidateGroupId, anchorParentFamilyIds, anchorGroupId, excludedGroupIds)
{
    const { model, incoming, unions, groupById, protectedSpine } = centering;
    const root = groupById.get(candidateGroupId);
    const anchorGroup = groupById.get(anchorGroupId);
    if (!root || !anchorGroup || candidateGroupId === anchorGroupId
        || protectedSpine.has(candidateGroupId) || excludedGroupIds.has(candidateGroupId)
        || root.generation !== anchorGroup.generation) return null;
    if (!root.members.every(memberId =>
    {
        const parents = incoming.get(memberId) || [];
        return !parents.length || parents.every(f => anchorParentFamilyIds.has(f.id));
    })) return null;

    const closure = new Set([candidateGroupId]);
    const bfs = [candidateGroupId];
    for (const gid of bfs)
    {
        for (const fam of unions.get(gid) || [])
            for (const childId of fam.children)
            {
                const childGroupId = model.owner.get(childId);
                if (!childGroupId || closure.has(childGroupId)) continue;
                if (childGroupId === anchorGroupId || protectedSpine.has(childGroupId)
                    || excludedGroupIds.has(childGroupId)) return null;
                closure.add(childGroupId);
                bfs.push(childGroupId);
            }
    }
    for (const gid of closure)
    {
        if (gid === candidateGroupId) continue;
        const g = groupById.get(gid);
        if (!g) return null;
        for (const memberId of g.members)
            for (const parentFam of incoming.get(memberId) || [])
                if (!closure.has(model.owner.get(parentFam.id))) return null;
    }
    return closure;
}

function resolveElkPushablePlan(centering, groupId, movedMembers, rawDelta, anchorParentFamilyIds, excludedGroupIds)
{
    const {
        model,
        EPS,
        axis,
        extent,
        nominalPartnerGap,
        clearanceByGroup,
        centeringState,
        occupiedByOwner,
        occupiedByGeneration,
        groupById
    } = centering;
    const dir = Math.sign(rawDelta);
    const wanted = Math.abs(rawDelta);
    const anchorGroup = groupById.get(groupId);
    if (!dir || wanted <= EPS || !anchorGroup) return null;

    const currentBoxesById = new Map(centeringState.current.boxes.map(b => [b.id, b]));
    const anchorBoxes = anchorGroup.members.map(id => currentBoxesById.get(id)).filter(Boolean);
    const movedBoxes = anchorBoxes.filter(b => movedMembers.has(b.id));
    const stationaryMates = anchorBoxes.filter(b => !movedMembers.has(b.id));
    if (!movedBoxes.length) return null;

    const anchorEnv = centeringState.shapes.get(groupId);
    const leadPad = Math.min(...anchorBoxes.map(b => b[axis])) - anchorEnv[axis];
    const trailPad = anchorEnv[axis] + anchorEnv[extent] - Math.max(...anchorBoxes.map(b => b[axis] + b[extent]));
    const minMovedId = anchorBoxes.reduce((best, b) => !best || b[axis] < best[axis] ? b : best, null)?.id;
    const maxMovedId = anchorBoxes.reduce((best, b) => !best || b[axis] + b[extent] > best[axis] + best[extent] ? b : best, null)?.id;

    const movedShapes = movedBoxes.map(b => (
    {
        id: b.id,
        owner: groupId,
        generation: anchorGroup.generation,
        start: b[axis] - (b.id === minMovedId ? leadPad : 0),
        end: b[axis] + b[extent] + (b.id === maxMovedId ? trailPad : 0)
    }));

    let movedMagnitude = wanted;
    const shiftByGroup = new Map();

    const clampAll = overflow =>
    {
        const next = Math.max(0, movedMagnitude - overflow);
        const dropped = movedMagnitude - next;
        movedMagnitude = next;
        for (const [gid, mag] of shiftByGroup) shiftByGroup.set(gid, Math.max(0, mag - dropped));
    };

    for (let iter = 0; iter < model.groups.length + 4; iter++)
    {
        if (movedMagnitude <= EPS) return null;
        let absorbed = false;
        let clamped = false;

        if (dir < 0)
        {
            const floor = Math.min(...movedBoxes.map(b => b[axis]));
            if (movedMagnitude > floor + EPS) { clampAll(movedMagnitude - Math.max(0, floor)); clamped = true; }
        }
        for (const box of movedBoxes)
        {
            for (const mate of stationaryMates)
            {
                if (dir > 0 && mate[axis] >= box[axis] + box[extent] - EPS)
                {
                    const avail = Math.max(0, mate[axis] - box[axis] - box[extent] - nominalPartnerGap);
                    if (movedMagnitude > avail + EPS) { clampAll(movedMagnitude - avail); clamped = true; }
                }
                else if (dir < 0 && mate[axis] + mate[extent] <= box[axis] + EPS)
                {
                    const avail = Math.max(0, box[axis] - mate[axis] - mate[extent] - nominalPartnerGap);
                    if (movedMagnitude > avail + EPS) { clampAll(movedMagnitude - avail); clamped = true; }
                }
            }
        }

        const activeMoving = [...movedShapes.map(s => ({ ...s, shift: movedMagnitude }))];
        for (const [gid, mag] of shiftByGroup)
        {
            if (mag <= EPS) continue;
            for (const item of occupiedByOwner.get(gid) || [])
            {
                const s = centeringState.shapes.get(item.id);
                if (s) activeMoving.push({ id: item.id, owner: gid, generation: item.generation, start: s[axis], end: s[axis] + s[extent], shift: mag });
            }
        }

        for (const item of activeMoving)
        {
            if (dir < 0 && item.owner !== groupId && item.shift > item.start + EPS)
            {
                clampAll(item.shift - Math.max(0, item.start));
                clamped = true;
            }
            for (const other of occupiedByGeneration.get(item.generation) || [])
            {
                if (other.owner === groupId || other.owner === item.owner) continue;
                const s = centeringState.shapes.get(other.id);
                if (!s) continue;
                const oStart = s[axis], oEnd = s[axis] + s[extent];
                if (dir > 0 ? oStart < item.end - EPS : oEnd > item.start + EPS) continue;
                const gap0 = dir > 0 ? oStart - item.end : item.start - oEnd;
                const otherShift = shiftByGroup.get(other.owner) || 0;
                const currentGap = gap0 + otherShift - item.shift;
                const clr = Math.max(clearanceByGroup.get(item.owner), clearanceByGroup.get(other.owner));
                const minGap = Math.min(clr, Math.max(0, gap0));
                const deficit = minGap - currentGap;
                if (deficit <= EPS) continue;
                if (shiftByGroup.has(other.owner))
                {
                    const closure = elkPushableSiblingClosure(centering, other.owner, anchorParentFamilyIds, groupId, excludedGroupIds);
                    for (const cg of closure || [other.owner])
                        shiftByGroup.set(cg, Math.max(shiftByGroup.get(cg) || 0, otherShift + deficit));
                    absorbed = true;
                    continue;
                }
                const closure = item.generation === anchorGroup.generation
                    ? elkPushableSiblingClosure(centering, other.owner, anchorParentFamilyIds, groupId, excludedGroupIds)
                    : null;
                if (closure)
                {
                    for (const cg of closure)
                        shiftByGroup.set(cg, Math.max(shiftByGroup.get(cg) || 0, otherShift + deficit));
                    absorbed = true;
                    continue;
                }
                clampAll(deficit);
                clamped = true;
            }
            if (absorbed) break;
        }
        if (!absorbed && !clamped) break;
    }
    if (movedMagnitude <= EPS) return null;
    return { delta: dir * movedMagnitude, dir, shiftByGroup };
}

function elkRailBandMetrics(centering, candidateLayout, groupFamIds)
{
    const { families, vertical, axis, extent } = centering;
    const crossAxis = vertical ? 'y' : 'x';
    const cardsById = new Map(candidateLayout.boxes.map(b => [b.id, b]));
    const junctionById = new Map(candidateLayout.junctions.map(j => [j.id, j]));
    const spans = [];
    let misalignment = 0;
    const railLevels = new Set();
    for (const famId of groupFamIds)
    {
        const fam = families.find(f => f.id === famId);
        const j = junctionById.get(famId);
        if (!fam || !j || !fam.children.length) continue;
        const jPos = j[axis] + j[extent] / 2;
        const childCenters = fam.children.map(cid => cardsById.get(cid)).filter(Boolean).map(c => c[axis] + c[extent] / 2);
        if (!childCenters.length) continue;
        const cMin = Math.min(...childCenters), cMax = Math.max(...childCenters);
        misalignment += Math.abs(jPos - (cMin + cMax) / 2);
        spans.push({ lo: Math.min(jPos, cMin), hi: Math.max(jPos, cMax) });
        for (const path of candidateLayout.paths)
        {
            if (path.family !== famId || path.role !== 'child' || path.points.length < 3) continue;
            railLevels.add(Math.round(path.points[1][crossAxis] * 50));
        }
    }
    let overlap = 0;
    for (let i = 0; i < spans.length; i++)
        for (let k = i + 1; k < spans.length; k++)
            overlap += Math.max(0, Math.min(spans[i].hi, spans[k].hi) - Math.max(spans[i].lo, spans[k].lo) + 8);
    return { overlap, lanes: railLevels.size, misalignment };
}

function tryElkPartialGroupTranslation(centering, groupId, movedMembers, plan, protectedPairs, groupFamIds)
{
    const { model, EPS, vertical, axis, extent, sceneExtent, centeringState } = centering;
    const { delta, dir, shiftByGroup } = plan;
    const groupDelta = gid => gid === groupId ? 0 : (shiftByGroup.has(gid) ? dir * shiftByGroup.get(gid) : 0);
    const boxShift = box => movedMembers.has(box.id) ? delta : groupDelta(model.owner.get(box.id));
    const nextBoxes = centeringState.current.boxes.map(b =>
    {
        const d = boxShift(b);
        return d ? { ...b, [axis]: b[axis] + d } : b;
    });
    const origGroupBoxes = centeringState.current.boxes.filter(b => model.owner.get(b.id) === groupId);
    const origGroupEnv = centeringState.current.groups.find(g => g.id === groupId);
    const nextGroupBoxes = nextBoxes.filter(b => model.owner.get(b.id) === groupId);
    const leadPad = Math.min(...origGroupBoxes.map(b => b[axis])) - origGroupEnv[axis];
    const trailPad = origGroupEnv[axis] + origGroupEnv[extent] - Math.max(...origGroupBoxes.map(b => b[axis] + b[extent]));
    const nextStart = Math.min(...nextGroupBoxes.map(b => b[axis])) - leadPad;
    const nextEnd = Math.max(...nextGroupBoxes.map(b => b[axis] + b[extent])) + trailPad;

    const nextGroups = centeringState.current.groups.map(g =>
    {
        if (g.id === groupId) return { ...g, [axis]: nextStart, [extent]: nextEnd - nextStart };
        const d = groupDelta(g.id);
        return d ? { ...g, [axis]: g[axis] + d } : g;
    });
    const nextReservations = (centeringState.current.reservations || []).map(r =>
    {
        const d = groupDelta(r.owner);
        return d ? { ...r, [axis]: r[axis] + d } : r;
    });
    const nextJunctions = centeringState.current.junctions.map(j =>
    {
        const d = groupDelta(model.owner.get(j.id));
        return d ? { ...j, [axis]: j[axis] + d } : j;
    });
    const nextPorts = centeringState.current.ports.map(p =>
    {
        const d = movedMembers.has(p.node) ? delta : groupDelta(model.owner.get(p.node));
        return d ? { ...p, [axis]: p[axis] + d } : p;
    });
    const trial = {
        ...centeringState.current,
        boxes: nextBoxes,
        groups: nextGroups,
        reservations: nextReservations,
        junctions: nextJunctions,
        ports: nextPorts
    };
    trial[sceneExtent] = Math.max(centeringState.current[sceneExtent], ...[...trial.groups, ...trial.reservations].map(g => g[axis] + g[extent] + (vertical ? 48 : 64)));
    return tryElkCenteringSeparation(centering, trial, protectedPairs, candidate =>
    {
        const prev = elkRailBandMetrics(centering, centeringState.layout, groupFamIds);
        const next = elkRailBandMetrics(centering, candidate, groupFamIds);
        return next.overlap < prev.overlap - EPS
            || next.lanes < prev.lanes
            || (next.overlap <= prev.overlap + EPS && next.misalignment < prev.misalignment - 1);
    });
}

function tryElkCenteringSeparation(centering, trial, protectedPairs, improves)
{
    const { model, route, EPS, axis, errors, centeringState } = centering;
    const nextOffsets = errors(trial);
    if (protectedPairs.some(p => Math.abs(nextOffsets.get(p.f.id)) > Math.abs(centeringState.offsets.get(p.f.id)) + EPS)) return false;
    let candidate;
    try
    {
        candidate = route(trial, model);
    }
    catch (_error)
    {
        return false;
    }
    if (candidate.issues.length || candidate.paths.some(p => p.native) || !improves(candidate)) return false;
    centeringState.conflicts ??= elkCenteringConflicts(centeringState.layout, axis);
    const candidateGeometry = elkCenteringGeometry(candidate);
    centeringState.conflictGeometry ??= elkCenteringGeometry(centeringState.layout);
    const affected = elkCenteringChangedIds(centeringState.conflictGeometry, candidateGeometry);
    const nextConflicts = elkCenteringConflicts(candidate, axis, affected);
    if ([...nextConflicts].some(([key, count]) => count > (centeringState.conflicts.get(key) || 0))) return false;

    centeringState.current = trial;
    centeringState.layout = candidate;
    centeringState.offsets = nextOffsets;
    for (const key of centeringState.conflicts.keys())
        if (JSON.parse(key).slice(1).some(id => affected.has(id))) centeringState.conflicts.delete(key);
    for (const [key, count] of nextConflicts) centeringState.conflicts.set(key, count);
    centeringState.conflictGeometry = candidateGeometry;
    centeringState.shapes = new Map([...centeringState.current.groups, ...centeringState.current.reservations].map(g => [g.id, g]));
    return true;
}

function elkFocusedParentTopology(centering, pair)
{
    const { focusId, peopleById, incoming, unions, realPair, groupById } = centering;
    const primary = incoming.get(focusId)?.[0];
    if (!primary || incoming.get(focusId).length !== 1 || primary.id !== pair.primary
        || primary.children.length !== 1 || (primary.recordedChildCount ?? 1) !== 1
        || !pair.orderedPeople) return null;
    const slot = pair.primaryPeople.find(id => peopleById.get(id).placeholder);
    const role = peopleById.get(slot)?.placeholder?.rel;
    if (!['father', 'mother'].includes(role) || slot === pair.anchor) return null;
    const household = unions.get(pair.group);
    if (household.length !== pair.secondary.length + 1
        || groupById.get(pair.group).members.length !== household.length + 1
        || household.some(f => f !== primary && !realPair(f))) return null;
    return { primary, slot, side: role === 'mother' ? 1 : -1,
        collateral: household.filter(f => f !== primary).flatMap(f => f.children) };
}

// Reuse solved positions within equal footprints. A child compound with
// other connections or reservations stays in its native slot.
function elkFocusedParentTrial(centering, pair, topology)
{
    const {
        model,
        focusId,
        EPS,
        axis,
        extent,
        peopleById,
        incoming,
        unions,
        centeringState,
        occupiedByOwner,
        groupById
    } = centering;
    const { slot, side, collateral } = topology;
    const cards = new Map(centeringState.current.boxes.map(b => [b.id, b]));
    const center = id => cards.get(id)[axis] + cards.get(id)[extent] / 2;
    const ordered = groupById.get(pair.group).members.slice().sort((a, b) => center(a) - center(b));
    const other = ordered.filter(id => id !== pair.anchor && id !== slot);
    const desired = side > 0 ? [...other, ...pair.orderedPeople] : [...pair.orderedPeople, ...other];
    const shifts = new Map();
    for (const [index, id] of desired.entries())
    {
        const target = cards.get(ordered[index]);
        const card = cards.get(id);
        if (Math.abs(card[extent] - target[extent]) > EPS) return null;
        shifts.set(id, target[axis] - card[axis]);
    }
    const movedGroups = new Map();
    if (collateral.some(id => side * (center(focusId) - center(id)) <= EPS))
    {
        const ids = [...new Set([focusId, ...collateral])];
        if (ids.some(id =>
        {
            const group = model.owner.get(id);
            return groupById.get(group).members.length !== 1 || unions.get(group).length
                || occupiedByOwner.get(group).length !== 1 || incoming.get(id).length !== 1
                || peopleById.get(id).generation !== peopleById.get(focusId).generation;
        })) return null;
        const children = ids.sort((a, b) => center(a) - center(b));
        const reordered = children.filter(id => id !== focusId);
        if (side > 0) reordered.push(focusId);
        else reordered.unshift(focusId);
        for (const [index, id] of reordered.entries())
        {
            const group = model.owner.get(id);
            const target = centeringState.shapes.get(model.owner.get(children[index]));
            const shape = centeringState.shapes.get(group);
            if (Math.abs(shape[extent] - target[extent]) > EPS
                || Math.abs(cards.get(id)[extent] - cards.get(children[index])[extent]) > EPS) return null;
            const shift = target[axis] - shape[axis];
            shifts.set(id, shift);
            movedGroups.set(group, shift);
        }
    }
    const shift = (shape, delta) => delta ? { ...shape, [axis]: shape[axis] + delta } : shape;
    if (![...shifts.values()].some(delta => Math.abs(delta) > EPS)) return null;
    return {
        ...centeringState.current,
        boxes: centeringState.current.boxes.map(b => shift(b, shifts.get(b.id))),
        ports: centeringState.current.ports.map(p => shift(p, shifts.get(p.node))),
        groups: centeringState.current.groups.map(g => shift(g, movedGroups.get(g.id)))
    };
}

function centerElkAncestorPairs(centering)
{
    const { model, EPS, incoming, ordinary, ancestorPairs, pairs, centeringState, accepted } = centering;
    for (const pair of pairs)
    {
        const delta = -centeringState.offsets.get(pair.f.id);
        if (Math.abs(delta) <= EPS || !ordinary.has(pair.group)) continue;
        const moved = new Set([pair.group]);
        // Descendant groups with no other incoming family may follow rigidly.
        // Shared/multiple partnerships and placeholder groups stay native.
        let added = true;
        while (added)
        {
            added = false;
            for (const g of model.groups)
            {
                if (!ordinary.has(g.id) || moved.has(g.id)) continue;
                const parents = g.members.flatMap(id => incoming.get(id));
                if (parents.length && parents.every(f => moved.has(model.owner.get(f.id))))
                {
                    moved.add(g.id);
                    added = true;
                }
            }
        }
        const bounds = elkCenteringTranslationBounds(centering, moved);
        const protectedPairs = ancestorPairs.includes(pair) ? ancestorPairs : pairs;
        if (tryElkCenteringTranslation(centering, moved, delta, bounds, protectedPairs, pair.f.id)) accepted.push(pair.f.id);
    }
}

function compactElkCollateralGroups(centering)
{
    const {
        model,
        families,
        focusId,
        EPS,
        axis,
        extent,
        nominalPartnerGap,
        pairs,
        centeringState
    } = centering;

    // Freeze the accepted main branch. Compact only connected collateral groups
    // with one protected parental household and an unambiguous inward direction.
    centeringState.compacted = false;
    if (model.owner.has(focusId))
    {
        const jobs = elkCollateralCompactionJobs(model, families, focusId, centeringState.shapes, axis, extent);
        // Bound the extra routing work even for a very broad collateral tree.
        let remainingAttempts = 24;
        for (const { moved, direction, anchors } of jobs)
        {
            if (!remainingAttempts) break;
            const bounds = elkCenteringTranslationBounds(centering, moved);
            const limit = Math.min(direction > 0 ? bounds.max : -bounds.min,
                ...anchors.map(({ outer, inner }) =>
                {
                    const a = centeringState.shapes.get(outer), b = centeringState.shapes.get(inner);
                    const gap = direction > 0 ? b[axis] - a[axis] - a[extent] : a[axis] - b[axis] - b[extent];
                    return gap - nominalPartnerGap;
                }));
            if (limit <= EPS) continue;
            for (const fraction of [1, .75, .5, .25, .125])
            {
                if (!remainingAttempts || limit * fraction <= EPS) break;
                remainingAttempts--;
                if (!tryElkCenteringTranslation(centering, moved, direction * limit * fraction, bounds, pairs)) continue;
                centeringState.compacted = true;
                break;
            }
        }
    }
}

function protectElkFocusSpine(centering)
{
    const { model, focusId, incoming } = centering;
    const groupById = new Map(model.groups.map(g => [g.id, g]));
    Object.assign(centering, { groupById });
    const protectedSpine = new Set();
    Object.assign(centering, { protectedSpine });
    if (model.owner.has(focusId))
    {
        const spineQueue = [model.owner.get(focusId)];
        for (const gid of spineQueue)
        {
            if (protectedSpine.has(gid)) continue;
            protectedSpine.add(gid);
            const g = groupById.get(gid);
            if (!g) continue;
            for (const memberId of g.members)
                for (const parentFam of incoming.get(memberId) || [])
                    spineQueue.push(model.owner.get(parentFam.id));
        }
    }
    Object.assign(centering, { groupById });
}

function separateElkFocusedParents(centering)
{
    const {
        model,
        families,
        EPS,
        axis,
        extent,
        incoming,
        unions,
        pairs,
        centeringState,
        groupById
    } = centering;

    centeringState.separated = false;
    centeringState.remainingSeparationAttempts = 16;
    for (const pair of model.primaryPairs || [])
    {
        if (!centeringState.remainingSeparationAttempts || !pair.secondary.length) continue;
        const topology = elkFocusedParentTopology(centering, pair);
        if (topology)
        {
            const trial = elkFocusedParentTrial(centering, pair, topology);
            if (trial)
            {
                centeringState.remainingSeparationAttempts--;
                if (tryElkCenteringSeparation(centering, trial, pairs, candidate =>
                    candidate.underpasses.length <= centeringState.layout.underpasses.length
                    && !candidate.underpasses.some(entry => entry.family === topology.primary.id))) centeringState.separated = true;
            }
            continue;
        }
        const groupFams = (unions.get(pair.group) || []).filter(f => f.children.length);
        if (groupFams.length < 2) continue;
        const groupFamIds = new Set(groupFams.map(f => f.id));
        const initialMetrics = elkRailBandMetrics(centering, centeringState.layout, groupFamIds);
        if (initialMetrics.overlap <= EPS && initialMetrics.lanes <= 1) continue;

        const anchorParentFamilyIds = new Set((incoming.get(pair.anchor) || []).map(f => f.id));
        const excludedGroupIds = new Set(groupFams.flatMap(f => f.children.map(cid => model.owner.get(cid))).filter(Boolean));
        const group = groupById.get(pair.group);
        const familyByIdLocal = new Map(families.map(f => [f.id, f]));

        // Candidate A: slide outward secondary partners toward their disjoint child midpoint.
        for (const secFamId of pair.secondary)
        {
            if (!centeringState.remainingSeparationAttempts) break;
            const secFam = familyByIdLocal.get(secFamId);
            if (!secFam?.children.length) continue;
            const cardsById = new Map(centeringState.current.boxes.map(b => [b.id, b]));
            const secPartner = secFam.parents.find(id => id !== pair.anchor);
            const anchorBox = cardsById.get(pair.anchor), partnerBox = cardsById.get(secPartner);
            if (!anchorBox || !partnerBox) continue;
            const anchorCenter = anchorBox[axis] + anchorBox[extent] / 2;
            const partnerCenter = partnerBox[axis] + partnerBox[extent] / 2;
            const dir = Math.sign(partnerCenter - anchorCenter);
            const childCenters = secFam.children.map(cid => cardsById.get(cid)).filter(Boolean).map(c => c[axis] + c[extent] / 2);
            if (!dir || !childCenters.length) continue;
            const childMid = (Math.min(...childCenters) + Math.max(...childCenters)) / 2;
            const rawDelta = childMid - partnerCenter;
            if (dir * rawDelta <= EPS) continue;

            const movedMembers = new Set([secPartner]);
            for (const memberId of group?.members || [])
            {
                if (memberId === pair.anchor || memberId === secPartner) continue;
                const b = cardsById.get(memberId);
                if (!b) continue;
                const mCenter = b[axis] + b[extent] / 2;
                if (dir * (mCenter - partnerCenter) > EPS) movedMembers.add(memberId);
            }
            const plan = resolveElkPushablePlan(centering, pair.group, movedMembers, rawDelta, anchorParentFamilyIds, excludedGroupIds);
            if (!plan) continue;
            centeringState.remainingSeparationAttempts--;
            if (tryElkPartialGroupTranslation(centering, pair.group, movedMembers, plan, pairs, groupFamIds)) centeringState.separated = true;
        }

        // Candidate B: when secondary partners lie on one side and already cover their children,
        // slide the primary couple outward toward its own disjoint child midpoint.
        if (centeringState.remainingSeparationAttempts)
        {
            const primFam = familyByIdLocal.get(pair.primary);
            const cardsById = new Map(centeringState.current.boxes.map(b => [b.id, b]));
            const anchorBox = cardsById.get(pair.anchor);
            const secSides = pair.secondaryPeople.map(id =>
            {
                const b = cardsById.get(id);
                return b && anchorBox ? Math.sign((b[axis] + b[extent] / 2) - (anchorBox[axis] + anchorBox[extent] / 2)) : 0;
            }).filter(Boolean);
            const primBoxes = pair.primaryPeople.map(id => cardsById.get(id)).filter(Boolean);
            const primChildren = (primFam?.children || []).map(cid => cardsById.get(cid)).filter(Boolean).map(c => c[axis] + c[extent] / 2);
            if (secSides.length && secSides.every(s => s === secSides[0]) && primBoxes.length === 2 && primChildren.length)
            {
                const dir = -secSides[0];
                const primCenter = primBoxes.reduce((sum, b) => sum + b[axis] + b[extent] / 2, 0) / 2;
                const primMid = (Math.min(...primChildren) + Math.max(...primChildren)) / 2;
                const rawDelta = primMid - primCenter;
                if (dir * rawDelta > EPS)
                {
                    const movedMembers = new Set(pair.primaryPeople);
                    const plan = resolveElkPushablePlan(centering, pair.group, movedMembers, rawDelta, anchorParentFamilyIds, excludedGroupIds);
                    if (plan)
                    {
                        centeringState.remainingSeparationAttempts--;
                        if (tryElkPartialGroupTranslation(centering, pair.group, movedMembers, plan, pairs, groupFamIds)) centeringState.separated = true;
                    }
                }
            }
        }
    }
}

function refineElkTreeCentering(raw, model, people, families, baseline, route, focusId = null)
{
    const EPS = .02;
    const vertical = model.direction === 'DOWN';
    const axis = vertical ? 'x' : 'y';
    const extent = vertical ? 'w' : 'h';
    const sceneExtent = vertical ? 'width' : 'height';
    const nominalPartnerGap = treePartnerGap(model.direction);
    const peopleById = new Map(people.map(p => [p.id, p]));
    const incoming = new Map(people.map(p => [p.id, []]));
    const unions = new Map(model.groups.map(g => [g.id, []]));
    for (const family of families)
    {
        unions.get(model.owner.get(family.id)).push(family);
        for (const child of family.children) incoming.get(child).push(family);
    }
    const ordinary = new Set(model.groups.filter(g => g.members.every(id => !peopleById.get(id).placeholder)
        && g.members.length <= 2 && unions.get(g.id).length <= 1).map(g => g.id));
    const clearanceByGroup = new Map(model.groups.map(g => [g.id,
        Math.max(nominalPartnerGap, ...(vertical ? [] : g.members.map(id => peopleById.get(id).focusClearance || 0)))]));
    const realPair = f => f?.parents.length === 2 && f.parents.every(id => !peopleById.get(id).placeholder);
    const ancestorPairs = families.filter(realPair).map(f =>
    {
        const parents = f.parents.map(id => incoming.get(id));
        if (parents.some(fs => fs.length !== 1 || !realPair(fs[0]))) return null;
        const [a, b] = parents.map(fs => fs[0]);
        if (a.id === b.id) return null;
        return { f, a, b, group: model.owner.get(f.id), generation: peopleById.get(f.parents[0]).generation };
    }).filter(Boolean).sort((a, b) => a.generation - b.generation || a.f.id.localeCompare(b.f.id));
    // A sole recorded child may align its household with its parents when the
    // partner has no incoming connection in this occurrence layout. Process
    // this objective after the two-household ancestry objectives.
    const singleChildPairs = families.filter(realPair).flatMap(f =>
    {
        const group = model.owner.get(f.id);
        if (!ordinary.has(group)) return [];
        const [a, b] = f.parents.map(id => incoming.get(id));
        if (a.length + b.length !== 1) return [];
        const parent = a[0] || b[0];
        const child = f.parents[a.length ? 0 : 1];
        if (!realPair(parent) || !ordinary.has(model.owner.get(parent.id))
            || parent.children.length !== 1 || parent.children[0] !== child
            || (parent.recordedChildCount ?? parent.children.length) !== 1
            || (peopleById.get(child).recordedParentFamilyCount ?? 1) !== 1) return [];
        return [{ f, a: parent, b: parent, group, generation: peopleById.get(child).generation }];
    }).sort((a, b) => a.generation - b.generation || a.f.id.localeCompare(b.f.id));
    const pairs = [...ancestorPairs, ...singleChildPairs];
    const errors = geometry =>
    {
        const cards = new Map(geometry.boxes.map(b => [b.id, b]));
        const center = f => f.parents.reduce((sum, id) =>
        {
            const card = cards.get(id);
            return sum + card[axis] + card[extent] / 2;
        }, 0) / f.parents.length;
        return new Map(pairs.map(p => [p.f.id, center(p.f) - (center(p.a) + center(p.b)) / 2]));
    };
    // Native fallback routes cannot be reused after moving their endpoints.
    if (baseline.issues.length || baseline.paths.some(p => p.native)) return baseline;
    const centeringState = {};
    centeringState.current = raw;
    centeringState.layout = baseline;
    centeringState.offsets = errors(centeringState.current);
    const accepted = [];
    centeringState.conflicts = null;
    centeringState.conflictGeometry = null;
    // Reservations travel with their owning household and participate in the
    // same displacement bounds as ordinary compounds, at their own generation.
    const occupiedByOwner = new Map(model.groups.map(g => [g.id, []]));
    const occupiedByGeneration = new Map();
    const centering = {
        model,
        families,
        route,
        focusId,
        EPS,
        vertical,
        axis,
        extent,
        sceneExtent,
        nominalPartnerGap,
        peopleById,
        incoming,
        unions,
        clearanceByGroup,
        realPair,
        errors,
        centeringState,
        occupiedByOwner,
        occupiedByGeneration
    };
    for (const g of model.groups) occupyElkCenteringSlot(centering, g.id, g.id, g.generation);
    for (const r of raw.reservations || []) occupyElkCenteringSlot(centering, r.id, r.owner, r.generation);
    centeringState.shapes = new Map([...centeringState.current.groups, ...(centeringState.current.reservations || [])].map(g => [g.id, g]));
    Object.assign(centering, {
        model,
        families,
        focusId,
        EPS,
        incoming,
        ordinary,
        ancestorPairs,
        pairs,
        centeringState,
        accepted
    });
    centerElkAncestorPairs(centering);
    Object.assign(centering, { axis, extent, nominalPartnerGap });
    compactElkCollateralGroups(centering);
    protectElkFocusSpine(centering);
    Object.assign(centering, { unions });
    separateElkFocusedParents(centering);
    return accepted.length || centeringState.compacted || centeringState.separated ? { ...centeringState.layout, centeredFamilies: accepted } : baseline;
}

// Connected components outside the focus household, its descendants and all
// their ancestors are candidates; never shift the protected spine itself.
function elkCollateralCompactionJobs(model, families, focusId, shapes, axis, extent)
{
    const { owner, groups } = model;
    const incoming = new Map(groups.map(g => [g.id, new Set()]));
    const outgoing = new Map(groups.map(g => [g.id, new Set()]));
    const familiesByGroup = new Map(groups.map(g => [g.id, []]));
    for (const f of families)
    {
        const parent = owner.get(f.id);
        const children = [...new Set(f.children.map(child => owner.get(child)))];
        familiesByGroup.get(parent).push(children);
        for (const child of children)
        {
            incoming.get(child).add(parent);
            outgoing.get(parent).add(child);
        }
    }
    function closure(seeds, links)
    {
        const seen = new Set(seeds), queue = [...seen];
        for (const id of queue)
            for (const next of links.get(id))
                if (!seen.has(next)) { seen.add(next); queue.push(next); }
        return seen;
    }
    const protectedGroups = closure(closure([owner.get(focusId)], outgoing), incoming);
    const seen = new Set(protectedGroups);
    const jobs = [];
    for (const { id } of groups)
    {
        if (seen.has(id)) continue;
        const moved = new Set([id]), queue = [id];
        seen.add(id);
        for (const g of queue)
            for (const next of [...incoming.get(g), ...outgoing.get(g)])
                if (!seen.has(next)) { seen.add(next); moved.add(next); queue.push(next); }
        const parents = new Set([...moved].flatMap(g => [...incoming.get(g)].filter(p => protectedGroups.has(p))));
        if (parents.size !== 1) continue;
        const anchors = [];
        for (const children of familiesByGroup.get(parents.values().next().value))
        {
            for (const outer of children.filter(g => moved.has(g)))
                for (const inner of children.filter(g => protectedGroups.has(g)))
                {
                    const a = shapes.get(outer), b = shapes.get(inner);
                    const direction = a[axis] < b[axis] ? 1 : -1;
                    const gap = direction > 0 ? b[axis] - a[axis] - a[extent] : a[axis] - b[axis] - b[extent];
                    anchors.push({ outer, inner, direction, gap });
                }
        }
        if (!anchors.length || anchors.some(a => a.direction !== anchors[0].direction)) continue;
        jobs.push({ moved, direction: anchors[0].direction, anchors, gap: Math.min(...anchors.map(a => a.gap)), id });
    }
    // Move nearer siblings first, preserving their order on either side.
    return jobs.sort((a, b) => a.gap - b.gap || a.id.localeCompare(b.id));
}

// Order native input groups, not solved coordinates. Skip shared-group
// and contradictory sibling constraints; the preferred graph stays acyclic.
function orderElkSiblingGroups(nodes, siblingOrders, owner)
{
    const successors = new Map(nodes.map(node => [node.id, new Set()]));
    const predecessors = new Map(nodes.map(node => [node.id, new Set()]));
    function precedes(a, b)
    {
        const seen = new Set([b]), queue = [b];
        for (const id of queue)
        {
            if (id === a) return;
            for (const next of successors.get(id))
                if (!seen.has(next)) { seen.add(next); queue.push(next); }
        }
        successors.get(a).add(b);
        predecessors.get(b).add(a);
    }
    for (const { independent } of siblingOrders.values())
    {
        const ids = independent.map(id => owner.get(id));
        for (let index = 1; index < ids.length; index++) precedes(ids[index - 1], ids[index]);
    }
    const remaining = [...nodes], sorted = [];
    while (remaining.length)
    {
        const index = remaining.findIndex(node => !predecessors.get(node.id).size);
        const [node] = remaining.splice(index, 1);
        sorted.push(node);
        for (const id of successors.get(node.id)) predecessors.get(id).delete(node.id);
    }
    return sorted;
}

// Compare conflict multiplicity by relationship/card identity, not absolute
// coordinates: an existing crossing may translate, but no new one is allowed.
// Sweep bounding intervals on the cross axis to avoid comparing distant rails.
function elkCenteringGeometry(layout)
{
    const geometry = new Map();
    for (const item of [...layout.boxes, ...layout.paths])
    {
        if (!geometry.has(item.id)) geometry.set(item.id, []);
        geometry.get(item.id).push(item);
    }
    return geometry;
}

function elkCenteringChangedIds(previous, current)
{
    const affected = new Set();
    const same = (a, b) => a === b || (a.points && b.points
        ? a.family === b.family && a.points.length === b.points.length &&
            a.points.every((point, index) => point.x === b.points[index].x && point.y === b.points[index].y)
        : !a.points && !b.points && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);
    for (const [id, items] of current)
    {
        const old = previous.get(id);
        if (old?.length !== items.length || items.some((item, index) => !same(item, old[index]))) affected.add(id);
    }
    for (const id of previous.keys())
        if (!current.has(id)) affected.add(id);
    return affected;
}

function elkCenteringConflicts(layout, axis, affected = null)
{
    const EPS = .02;
    const conflicts = new Map();
    const items = [];
    const add = (type, ids) =>
    {
        const key = JSON.stringify([type, ...ids.sort()]);
        conflicts.set(key, (conflicts.get(key) || 0) + 1);
    };
    for (const b of layout.boxes)
        items.push({ id: b.id, card: true, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h });
    for (const p of layout.paths)
        for (let i = 1; i < p.points.length; i++)
        {
            const a = p.points[i - 1], b = p.points[i];
            const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
            const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
            if (![x0, x1, y0, y1].every(Number.isFinite) || (x1 - x0 > EPS && y1 - y0 > EPS))
            {
                if (!affected || affected.has(p.id)) add('invalid segment', [p.id]);
                continue;
            }
            if (x1 - x0 <= EPS && y1 - y0 <= EPS) continue;
            items.push({ id: p.id, family: p.family, x0, x1, y0, y1 });
        }
    const start = axis + '0', end = axis + '1';
    items.sort((a, b) => a[start] - b[start]);
    const nextAffected = affected && new Int32Array(items.length + 1);
    if (nextAffected)
    {
        nextAffected[items.length] = items.length;
        for (let i = items.length - 1; i >= 0; i--)
            nextAffected[i] = affected.has(items[i].id) ? i : nextAffected[i + 1];
    }
    for (let i = 0; i < items.length; i++)
    {
        const a = items[i];
        const next = affected && !affected.has(a.id) ? nextAffected : null;
        for (let j = next ? next[i + 1] : i + 1; j < items.length; j = next ? next[j + 1] : j + 1)
        {
            const b = items[j];
            if (b[start] > a[end] + EPS) break;
            const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
            const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
            if (x < -EPS || y < -EPS) continue;
            if (a.card && b.card)
            {
                if (x > EPS && y > EPS) add('card overlap', [a.id, b.id]);
                continue;
            }
            if (a.card || b.card)
            {
                const card = a.card ? a : b;
                const line = a.card ? b : a;
                const vertical = line.x1 - line.x0 <= EPS;
                if (vertical ? y > EPS && line.x0 > card.x0 + EPS && line.x0 < card.x1 - EPS
                    : x > EPS && line.y0 > card.y0 + EPS && line.y0 < card.y1 - EPS)
                    add('card hit', [card.id, line.id]);
                continue;
            }
            if (a.family === b.family) continue;
            const parallel = (a.x1 - a.x0 <= EPS) === (b.x1 - b.x0 <= EPS);
            if (parallel)
            {
                add(x > EPS || y > EPS ? 'coincident' : 'contact', [a.id, b.id]);
                continue;
            }
            const v = a.x1 - a.x0 <= EPS ? a : b;
            const h = v === a ? b : a;
            const interior = v.x0 > h.x0 + EPS && v.x0 < h.x1 - EPS
                && h.y0 > v.y0 + EPS && h.y0 < v.y1 - EPS;
            add(interior ? 'crossing' : 'contact', [a.id, b.id]);
        }
    }
    return conflicts;
}
