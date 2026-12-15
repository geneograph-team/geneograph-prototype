// Derived, project-scoped retrieval for Add person possible matches. The
// identity rules themselves live in PersonIdentity. Never changes records.
const PersonMatchEngine = (() =>
{
    const MAX_EVALUATED = 400;
    const NAME_ROLES = ['first', 'middle', 'last', 'maiden'];
    const PREFIX_LENGTH = 3;

    function grams(key)
    {
        if (key.length < 4) return [];
        const result = new Set();
        for (let i = 0; i <= key.length - 3; i += 1) result.add(key.slice(i, i + 3));
        return [...result];
    }

    function relationshipIndex(families)
    {
        const related = new Map();
        const add = (personId, kind, targetId) =>
        {
            if (!personId || !targetId || personId === targetId) return;
            if (!related.has(personId)) related.set(personId, { parent: new Set(), child: new Set(), sibling: new Set(), partner: new Set() });
            related.get(personId)[kind].add(targetId);
        };
        for (const family of families)
        {
            const parents = [...new Set([family.partnerAId, family.partnerBId].filter(Boolean))];
            const children = [...new Set(family.childIds || [])];
            if (parents.length === 2)
            {
                add(parents[0], 'partner', parents[1]);
                add(parents[1], 'partner', parents[0]);
            }
            for (const parent of parents) for (const child of children)
            {
                add(parent, 'child', child);
                add(child, 'parent', parent);
            }
            for (const child of children) for (const sibling of children) add(child, 'sibling', sibling);
        }
        return related;
    }

    // shownNames holds the name segments as displayed, which differ from the
    // saved ones for translated sample people.
    function preparePerson(person, shownNames = {})
    {
        return { id: person.id, person, names: PersonIdentity.nameSets(person, shownNames),
            birth: person.birth, death: person.death };
    }

    function createIndex(people, places, families, projectId, { shownNames = () => ({}) } = {})
    {
        const placeMap = new Map((places || []).filter(place => place.projectId === projectId).map(place => [place.id, place]));
        const entries = new Map();
        const byName = new Map();
        const byGram = new Map();
        const byPrefix = new Map();
        const add = (map, key, id) =>
        {
            if (!map.has(key)) map.set(key, new Set());
            map.get(key).add(id);
        };
        for (const person of people || [])
        {
            if (!person?.id || person.projectId !== projectId || person.deleted) continue;
            const entry = preparePerson(person, shownNames(person));
            entries.set(person.id, entry);
            // Every word is indexed too, so the first word of a compound
            // first name and later given names are found.
            const tokens = new Set(Object.values(entry.names).flat()
                .flatMap(value => [PersonIdentity.nameKey(value), ...PersonIdentity.words(value)])
                .filter(PersonIdentity.meaningfulName));
            for (const token of tokens)
            {
                add(byName, token, person.id);
                if (token.length >= PREFIX_LENGTH) add(byPrefix, token.slice(0, PREFIX_LENGTH), person.id);
                for (const gram of grams(token)) add(byGram, gram, person.id);
            }
        }
        return { projectId, entries, byName, byGram, byPrefix, places: placeMap,
            relationships: relationshipIndex((families || []).filter(family => family.projectId === projectId)) };
    }

    // Exact names first, then spelling variants (shared trigrams), then
    // names that begin with what is typed.
    function candidateIds(index, draft)
    {
        const counts = new Map();
        for (const role of NAME_ROLES)
        {
            const value = draft.names?.[role];
            if (!PersonIdentity.meaningfulName(value)) continue;
            const hits = new Map();
            const words = PersonIdentity.words(value);
            const lookups = [...new Set([PersonIdentity.nameKey(value), ...(role === 'first' ? words.slice(0, 1) : [])])]
                .filter(PersonIdentity.meaningfulName);
            for (const key of lookups)
            {
                const exact = index.byName.get(key);
                for (const id of exact || []) hits.set(id, 10);
                if (exact?.size) continue;
                const gramHits = new Map();
                for (const gram of grams(key)) for (const id of index.byGram.get(gram) || [])
                    gramHits.set(id, (gramHits.get(id) || 0) + 1);
                for (const [id, count] of gramHits)
                    if (count >= 2 && !hits.has(id)) hits.set(id, 1 + count);
                if (key.length >= PREFIX_LENGTH)
                    for (const id of index.byPrefix.get(key.slice(0, PREFIX_LENGTH)) || [])
                        if (!hits.has(id)) hits.set(id, 1);
            }
            for (const [id, strength] of hits) counts.set(id, (counts.get(id) || 0) + strength);
        }
        const relevance = id =>
        {
            const entry = index.entries.get(id);
            if (!entry) return 0;
            let bonus = 0;
            if (draft.birth?.placeId && draft.birth.placeId === entry.birth?.placeId) bonus += 15;
            const day = draft.birth?.first?.day;
            const month = draft.birth?.first?.month;
            if (day && month && day === entry.birth?.first?.day && month === entry.birth?.first?.month) bonus += 15;
            return bonus;
        };
        return [...counts].sort((a, b) => b[1] + relevance(b[0]) - a[1] - relevance(a[0])
            || a[0].localeCompare(b[0])).slice(0, MAX_EVALUATED).map(item => item[0]);
    }

    // A future SQL adapter can prepare candidate projections, then reuse
    // this ranking without the in-memory retrieval index.
    function rankCandidates(entries, draft, options = {})
    {
        // A SQL-backed candidate source must always supply the project scope.
        if (!options.projectId) return [];
        if (!NAME_ROLES.some(role => PersonIdentity.meaningfulName(draft.names?.[role]))) return [];
        const context = {
            places: options.places || new Map(),
            relationships: options.relationships || new Map(),
            anchorPersonId: options.anchorPersonId || '',
            relationshipType: options.relationshipType || ''
        };
        const excluded = new Set(options.excludeIds || []);
        const results = [];
        for (const entry of entries)
        {
            if (!entry || excluded.has(entry.id) || entry.person.deleted
                || entry.person.projectId !== options.projectId) continue;
            const match = PersonIdentity.matchDraft(entry, draft, context);
            if (match) results.push({ personId: entry.id, person: entry.person, ...match });
        }
        // Equal scores: a prefix closest to the whole surname, then the name.
        const surnameLength = row => (row.person.names?.last || '').length || Infinity;
        return results.sort((a, b) => b.score - a.score || surnameLength(a) - surnameLength(b)
            || a.personId.localeCompare(b.personId))
            .slice(0, Math.max(1, options.limit || 3));
    }

    function search(index, draft, options = {})
    {
        return rankCandidates(candidateIds(index, draft).map(id => index.entries.get(id)), draft, {
            ...options,
            projectId: index.projectId,
            places: index.places,
            relationships: index.relationships
        });
    }

    return { preparePerson, createIndex, rankCandidates, search };
})();
