// Merging two records of one person (#1041): the plan of a merge and applying it.
// planPersonMerge() only reads. It returns what would change, or the reasons why the
// records cannot be merged; mergePeople() checks the planned project on a detached
// copy and changes the project only when that copy is valid.

const PERSON_MERGE_NAME_FIELDS = Object.freeze(['prefix', 'first', 'middle', 'last', 'maiden', 'suffix']);
// Facts a person has one of, kept in the events or attributes list.
const PERSON_MERGE_SINGLE_FACTS = Object.freeze({
    baptism: Object.freeze({ list: 'events', tag: 'BAPM' }),
    burial: Object.freeze({ list: 'events', tag: 'BURI' }),
    religion: Object.freeze({ list: 'attributes', tag: 'RELI' })
});
const PERSON_MERGE_PLACE_FIELDS = Object.freeze(['placeId', 'placeText', 'address']);

// Person IDs are unique only within a project.
function personMergePerson(projectId, id)
{
    return sampleData.people.find(person => person.id === id && person.projectId === projectId) || null;
}

function personMergeFactTag(fact)
{
    return fact.gedcomTag || fact.tag;
}

function personMergeSingleFact(person, key)
{
    const { list, tag } = PERSON_MERGE_SINGLE_FACTS[key];
    return (person[list] || []).find(fact => personMergeFactTag(fact) === tag) || null;
}

// Comparison keys: equal text means the same recorded value, '' means none.
function personMergeTextKey(value)
{
    const text = String(value ?? '').trim();
    return text.toLowerCase() === 'unknown' ? '' : text;
}

function personMergeDateKey(date)
{
    const value = normalizeGenealogyDateInput(date);
    return ['known', 'unparsed'].includes(value.state) ? `${value.calendar}|${genealogyDateDisplay(value)}` : '';
}

function personMergePlaceKey(record)
{
    const name = String(getPlace(record?.placeId)?.name || record?.placeText || '').trim();
    const address = String(record?.address || '').trim();
    return name || address ? JSON.stringify([name, address]) : '';
}

// Everything a fact records apart from its ID and evidence.
function personMergeFactKey(fact)
{
    if (!fact) return '';
    const tag = personMergeFactTag(fact);
    const skipped = ['id', 'gedcomTag', 'tag', 'citations', 'mediaIds', 'importedRestriction', ...PERSON_MERGE_PLACE_FIELDS,
        ...(['BAPM', 'BURI'].includes(tag) ? ['eventType'] : [])];
    const recorded = Object.keys(fact).filter(key => !skipped.includes(key)).sort()
        .map(key => [key, ['date', 'fromDate', 'toDate'].includes(key) ? personMergeDateKey(fact[key]) : personMergeTextKey(fact[key])])
        .concat([['place', personMergePlaceKey(fact)]]).filter(([, value]) => value);
    return recorded.length ? JSON.stringify(recorded) : '';
}

function personMergeFieldValues(person)
{
    return {
        ...Object.fromEntries(PERSON_MERGE_NAME_FIELDS.map(key => [key, String(person.names?.[key] || '').trim()])),
        alternativeNames: String(person.profile?.alternativeNames || '').trim(),
        gender: personMergeTextKey(person.gender),
        livingStatus: personMergeTextKey(person.livingStatus),
        birthDate: personMergeDateKey(person.birth),
        birthPlace: personMergePlaceKey(person.birth),
        deathDate: personMergeDateKey(person.death),
        deathPlace: personMergePlaceKey(person.death),
        deathCause: String(person.death?.cause || '').trim(),
        ...Object.fromEntries(Object.keys(PERSON_MERGE_SINGLE_FACTS).map(key => [key, personMergeFactKey(personMergeSingleFact(person, key))])),
        biography: String(person.profile?.biography?.body || '').trim(),
        primaryPhoto: person.primaryPhotoId || ''
    };
}

// The single values that differ, as { key, values }, with values keyed by person ID.
// A death record outweighs "Living", so the status starts with the person who has one.
function personMergeDifferences(left, right)
{
    const values = [left, right].map(personMergeFieldValues);
    const fields = Object.keys(values[0]).filter(key => values[0][key] !== values[1][key])
        .map(key => ({ key, values: { [left.id]: values[0][key], [right.id]: values[1][key] } }));
    const status = fields.find(field => field.key === 'livingStatus');
    const deceased = status && [left, right].find((person, index) => values[index].livingStatus === 'Deceased'
        && ['deathDate', 'deathPlace', 'deathCause', 'burial'].some(key => values[index][key]));
    if (deceased) status.defaultId = deceased.id;
    return fields;
}

// The removed person's other facts, as { fact, list, sameAs }. One the kept person
// already records is folded into it (sameAs); the rest can be left out.
function personMergeFacts(keep, removed)
{
    const singles = new Set(Object.keys(PERSON_MERGE_SINGLE_FACTS).map(key => personMergeSingleFact(removed, key)));
    const identity = fact => `${personMergeFactTag(fact)}|${personMergeFactKey(fact)}`;
    return ['events', 'attributes'].flatMap(list =>
    {
        const recorded = new Map((keep[list] || []).map(fact => [identity(fact), fact.id]));
        return (removed[list] || []).filter(fact => !singles.has(fact))
            .map(fact => ({ fact, list, sameAs: recorded.get(identity(fact)) || '' }));
    });
}

function personMergeUnion(first, second)
{
    const seen = new Set();
    return [...(first || []), ...(second || [])].filter(item =>
    {
        const key = JSON.stringify(item);
        return !seen.has(key) && seen.add(key);
    });
}

// A fact that also takes the evidence stored inside its duplicate.
function personMergeFoldedFact(fact, duplicate)
{
    const merged = { ...fact };
    for (const key of ['citations', 'mediaIds'])
        if (duplicate[key]?.length) merged[key] = personMergeUnion(fact[key], duplicate[key]);
    if (!fact.importedRestriction && duplicate.importedRestriction) merged.importedRestriction = duplicate.importedRestriction;
    return merged;
}

// A birth or death record: the date of one person, the place and cause of either.
function personMergeVital(kind, keep, removed, ownerOf)
{
    const placeOwner = ownerOf(`${kind}Place`)[kind];
    const result = { ...ownerOf(`${kind}Date`)[kind] };
    for (const key of PERSON_MERGE_PLACE_FIELDS)
    {
        if (Object.hasOwn(placeOwner, key)) result[key] = placeOwner[key];
        else delete result[key];
    }
    for (const key of ['reason', 'cause', 'importedRestriction'])
    {
        const value = kind === 'death' && key === 'cause' ? ownerOf('deathCause').death.cause : keep[kind][key] || removed[kind][key];
        if (value) result[key] = value;
        else delete result[key];
    }
    return result;
}

// The merged person record. Facts are shared with the originals, never changed in them.
// `events` collects where links to timeline rows of the removed person go ('' for nowhere).
function personMergeRecord(keep, removed, facts, ownerOf, excluded, events)
{
    const person = {
        ...keep,
        names: { ...keep.names },
        gender: ownerOf('gender').gender,
        livingStatus: ownerOf('livingStatus').livingStatus,
        birth: personMergeVital('birth', keep, removed, ownerOf),
        death: personMergeVital('death', keep, removed, ownerOf),
        profile: { ...keep.profile },
        events: [...(keep.events || [])],
        attributes: [...(keep.attributes || [])],
        notes: personMergeUnion(keep.notes, removed.notes),
        citations: personMergeUnion(keep.citations, removed.citations)
    };
    for (const key of PERSON_MERGE_NAME_FIELDS)
    {
        const value = ownerOf(key).names?.[key];
        if (value || Object.hasOwn(keep.names, key)) person.names[key] = value || '';
    }
    for (const key of ['alternativeNames', 'biography'])
    {
        const value = ownerOf(key).profile?.[key];
        if (value) person.profile[key] = value;
        else if (Object.hasOwn(person.profile, key)) person.profile[key] = null;
    }
    const photoOwner = ownerOf('primaryPhoto');
    for (const key of ['primaryPhotoId', 'primaryPhotoCrop'])
    {
        if (Object.hasOwn(photoOwner, key)) person[key] = photoOwner[key];
        else delete person[key];
    }
    if (keep.mediaIds || removed.mediaIds) person.mediaIds = personMergeUnion(keep.mediaIds, removed.mediaIds);
    if (keep.importedRestriction || removed.importedRestriction)
        person.importedRestriction = keep.importedRestriction || removed.importedRestriction;
    if (keep.meta) person.meta = { ...keep.meta };
    clearNamedPersonPlaceholderRole(person);

    for (const [key, { list }] of Object.entries(PERSON_MERGE_SINGLE_FACTS))
    {
        const own = personMergeSingleFact(keep, key);
        const other = personMergeSingleFact(removed, key);
        const differs = personMergeFactKey(own) !== personMergeFactKey(other);
        const kept = differs ? ownerOf(key) === removed ? other : own
            : own && other ? personMergeFoldedFact(own, other) : own || other;
        person[list] = person[list].filter(fact => fact !== own);
        if (kept) person[list].push(kept);
        // Evidence about a baptism or burial stays with the record that remains.
        for (const fact of [own, other])
            if (fact && fact.id !== kept?.id) events.set(`event-${fact.id}`, kept ? `event-${kept.id}` : '');
    }
    for (const { fact, list, sameAs } of facts)
    {
        if (sameAs)
        {
            person[list] = person[list].map(own => own.id === sameAs ? personMergeFoldedFact(own, fact) : own);
            events.set(`event-${fact.id}`, `event-${sameAs}`);
        }
        else if (excluded.has(fact.id)) events.set(`event-${fact.id}`, '');
        else person[list].push(fact);
    }
    return person;
}

function personMergeParentType(family, parentId, childId)
{
    return normalizeParentChildRelationshipType(family.parentChildTypes?.[parentChildRelationshipKey(parentId, childId)]);
}

// Two records of one parent link: the known type, or null when they contradict.
function personMergeSharedType(first, second)
{
    if (first === second || second === 'Unknown parentage') return first;
    return first === 'Unknown parentage' ? second : null;
}

function personMergePartners(family)
{
    return [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
}

function personMergeRelationshipKnown(family)
{
    return !['Unknown relationship', 'Single parent', 'Sibling relationship'].includes(familyRelationshipType(family));
}

function personMergeBlock(plan, code, details = {})
{
    if (!plan.blockers.some(item => item.code === code && JSON.stringify(item.details) === JSON.stringify(details)))
        plan.blockers.push({ code, details });
}

function personMergeChildRow(familyId, childId)
{
    return `event-${familyId}-${childId}-child-birth`;
}

// The target family with a child of the source family, whose parents it also names.
function personMergeAddChild(plan, target, source, childId, events)
{
    const types = { ...target.parentChildTypes };
    for (const parentId of personMergePartners(source))
    {
        const type = target.childIds.includes(childId)
            ? personMergeSharedType(personMergeParentType(target, parentId, childId), personMergeParentType(source, parentId, childId))
            : personMergeParentType(source, parentId, childId);
        if (type) types[parentChildRelationshipKey(parentId, childId)] = type;
        else personMergeBlock(plan, 'parentage', { parentId, childId });
    }
    events.set(personMergeChildRow(source.id, childId), personMergeChildRow(target.id, childId));
    return { ...target, childIds: [...new Set([...target.childIds, childId])], parentChildTypes: types };
}

// A family with the kept person in place of the removed one.
function personMergeSwappedFamily(plan, family, events)
{
    const { keepId, removeId } = plan;
    const swap = id => id === removeId ? keepId : id;
    const types = {};
    for (const [key, type] of Object.entries(sanitizeParentChildTypes(family.parentChildTypes)))
    {
        const [parentId, childId] = key.split('|').map(swap);
        const next = parentChildRelationshipKey(parentId, childId);
        const shared = Object.hasOwn(types, next) ? personMergeSharedType(types[next], type) : type;
        if (shared) types[next] = shared;
        else personMergeBlock(plan, 'parentage', { parentId, childId });
    }
    if (family.childIds.includes(removeId))
        events.set(personMergeChildRow(family.id, removeId), personMergeChildRow(family.id, keepId));
    return { ...family, partnerAId: swap(familyPartnerAId(family)), partnerBId: swap(familyPartnerBId(family)),
        childIds: [...new Set(family.childIds.map(swap))], parentChildTypes: types };
}

// One partnership recorded twice, as one record: the content of whichever has its own.
function personMergeCombinedFamily(plan, target, family, spouseId, events)
{
    const content = familyHasAuthoredPayload(family) ? family
        : familyHasAuthoredPayload(target) || personMergeRelationshipKnown(target) ? target : family;
    const other = content === target ? family : target;
    if (personMergeRelationshipKnown(other) && familyRelationshipType(other) !== familyRelationshipType(content))
        plan.notes.push({ code: 'partnershipType', details: { partnerId: spouseId, type: familyRelationshipType(content) } });
    let combined = { ...target, relationshipType: content.relationshipType, relationshipStatus: content.relationshipStatus };
    if (content === family)
    {
        for (const key of ['events', 'attributes', 'notes', 'citations', 'mediaIds', 'importedRestriction', 'gedcomXref'])
            if (Object.hasOwn(family, key)) combined[key] = family[key];
        for (const event of family.events) events.set(`event-${family.id}-${event.id}`, `event-${target.id}-${event.id}`);
    }
    for (const childId of family.childIds) combined = personMergeAddChild(plan, combined, family, childId, events);
    return combined;
}

// Moves the removed person's family links to the kept person. `families` maps IDs to
// the project's families and receives the new records; `familyIds` and `events`
// collect where references to removed families and their timeline rows go.
function planPersonMergeFamilies(plan, families, familyIds, events)
{
    const { keepId, removeId } = plan;
    const familiesOf = personId => [...families.values()]
        .filter(family => familyIncludesPerson(family, personId) || family.childIds.includes(personId)).map(family => family.id);
    const moved = familiesOf(removeId);
    const own = familiesOf(keepId).filter(id => !moved.includes(id));
    const dropFamily = (family, target) =>
    {
        families.delete(family.id);
        familyIds.set(family.id, target.id);
    };
    for (const id of moved) families.set(id, personMergeSwappedFamily(plan, families.get(id), events));

    for (const id of moved)
    {
        const family = families.get(id);
        const spouseId = familyIncludesPerson(family, keepId) ? familyPartnerId(family, keepId) : '';
        const matches = spouseId ? own.map(ownId => families.get(ownId))
            .filter(item => familyIncludesPerson(item, keepId) && familyIncludesPerson(item, spouseId)) : [];
        if (!matches.length) continue;
        const target = matches.find(item => !familyHasAuthoredPayload(item) || !familyHasAuthoredPayload(family));
        if (!target)
        {
            personMergeBlock(plan, 'sharedPartner', { partnerId: spouseId });
            continue;
        }
        const combined = personMergeCombinedFamily(plan, target, family, spouseId, events);
        families.set(target.id, combined);
        dropFamily(family, combined);
        plan.combinedPartnerIds.push(spouseId);
    }

    // A parent link that both records hold through different families stays once, in
    // the family that names more of the parents.
    const foldChild = (id, ownId, childId) =>
    {
        const [first, second] = [families.get(id), families.get(ownId)];
        if (!first?.childIds.includes(childId) || !second?.childIds.includes(childId)) return;
        const [a, b] = [first, second].map(personMergePartners);
        const shared = a.filter(parentId => b.includes(parentId));
        if (childId !== keepId && !shared.includes(keepId)) return;
        for (const parentId of shared)
            if (!personMergeSharedType(personMergeParentType(first, parentId, childId), personMergeParentType(second, parentId, childId)))
                personMergeBlock(plan, 'parentage', { parentId, childId });
        const [source, target] = shared.length === a.length ? [first, second] : shared.length === b.length ? [second, first] : [];
        if (!source) return;
        families.set(target.id, personMergeAddChild(plan, target, source, childId, events));
        const rest = { ...source, childIds: source.childIds.filter(other => other !== childId),
            parentChildTypes: Object.fromEntries(Object.entries(source.parentChildTypes || {}).filter(([key]) => key.split('|')[1] !== childId)) };
        families.set(rest.id, rest);
        if (!rest.childIds.length && !familyHasAuthoredPayload(rest)
            && (!personMergeRelationshipKnown(rest) || familyRelationshipType(rest) === familyRelationshipType(target)))
            dropFamily(rest, target);
    };
    for (const id of moved)
        for (const ownId of own)
            for (const childId of families.get(id)?.childIds || []) foldChild(id, ownId, childId);
}

// The biological parents of a child when they cannot all be right: more than two, or
// two of one sex.
function personMergeParentIssue(families, childId, lookupPerson)
{
    const roles = new Map();
    for (const family of families)
    {
        if (!family.childIds.includes(childId)) continue;
        for (const parentId of personMergePartners(family))
            if (personMergeParentType(family, parentId, childId) === 'Biological')
                roles.set(parentId, familyPartnerRole(family, parentId, { lookupPerson }));
    }
    const known = [...roles.values()].filter(Boolean);
    return roles.size > 2 || new Set(known).size < known.length ? [...roles.keys()] : null;
}

function checkPersonMergeFamilies(plan, before, after, person)
{
    const { keepId, removeId } = plan;
    const people = new Map([...after.values()].flatMap(family => [...personMergePartners(family), ...family.childIds]).map(id => [id, true]));
    if (projectParentCycle(people, after.values(), personMergePartners, family => family.childIds))
        return personMergeBlock(plan, 'cycle');
    const recordedPerson = id => personMergePerson(plan.projectId, id);
    const lookupPerson = id => id === keepId ? person : recordedPerson(id);
    const children = [...after.values()].filter(family => familyIncludesPerson(family, keepId)).flatMap(family => family.childIds);
    for (const childId of new Set([keepId, ...children]))
    {
        const parentIds = personMergeParentIssue(after.values(), childId, lookupPerson);
        if (!parentIds) continue;
        // A contradiction that was already recorded is not caused by the merge.
        const recorded = childId === keepId ? [keepId, removeId] : [childId];
        if (!recorded.some(id => personMergeParentIssue(before.values(), id, recordedPerson)))
            personMergeBlock(plan, 'parents', { childId, parentIds });
    }
}

// Repoints every record that names the removed person, a removed family or a timeline
// row that changed its identity.
function planPersonMergeReferences(plan, familyIds, events)
{
    const { projectId, keepId, removeId, changed, dropped } = plan;
    const resolve = (type, id) =>
    {
        if (type === 'person') return id === removeId ? keepId : id;
        const moved = { family: familyIds, event: events }[type];
        while (moved?.has(id)) id = moved.get(id);
        return id;
    };
    const list = (ids, type) => [...new Set(ids.map(id => resolve(type, id)).filter(Boolean))];
    const rows = key => (sampleData[key] || []).filter(record => record.projectId === projectId);
    const same = (record, fields) => Object.entries(fields).every(([field, value]) => JSON.stringify(record[field]) === JSON.stringify(value));
    const change = (key, record, fields) =>
    {
        if (same(record, fields)) return;
        if (!changed.has(key)) changed.set(key, new Map());
        changed.get(key).set(record.id, { ...record, ...fields });
    };
    const regions = value =>
    {
        if (!Object.hasOwn(value, removeId)) return value;
        const { [removeId]: region, ...rest } = value;
        return { [keepId]: region, ...rest };
    };
    for (const key of ['media', 'archiveFiles', 'notes'])
        for (const record of rows(key))
        {
            const fields = {};
            for (const field of ['personIds', 'linkedPersonIds']) if (record[field]) fields[field] = list(record[field], 'person');
            if (record.linkedEventIds) fields.linkedEventIds = list(record.linkedEventIds, 'event');
            if (record.personRegions) fields.personRegions = regions(record.personRegions);
            change(key, record, fields);
        }
    for (const board of rows('boards'))
        if (board.diagram.people.some(person => person.treePersonId === removeId))
            change('boards', board, { diagram: { ...board.diagram, people: board.diagram.people.map(person =>
                person.treePersonId === removeId ? { ...person, treePersonId: keepId } : person) } });
    for (const filter of rows('placeSavedFilters'))
        if (filter.filters?.personId === removeId) change('placeSavedFilters', filter, { filters: { ...filter.filters, personId: keepId } });

    // Only records the merge repoints are compared, so unrelated duplicates stay.
    // A rewrite of null ends the record.
    const repoint = (key, identity, rewrite) =>
    {
        const seen = new Set();
        const moved = [];
        for (const record of rows(key))
        {
            const fields = rewrite(record);
            if (fields && same(record, fields)) seen.add(identity(record));
            else moved.push([record, fields]);
        }
        for (const [record, fields] of moved)
        {
            const id = fields && identity({ ...record, ...fields });
            if (id && !seen.has(id))
            {
                seen.add(id);
                change(key, record, fields);
                continue;
            }
            if (!dropped.has(key)) dropped.set(key, new Set());
            dropped.get(key).add(record.id);
        }
    };
    repoint('sourceLinks', link => JSON.stringify([link.sourceId, link.targetType, link.targetId]), link =>
    {
        const targetId = resolve(link.targetType, link.targetId);
        return targetId ? { targetId } : null;
    });
    repoint('links', link => JSON.stringify([link.fromType, link.fromId, link.toType, link.toId, link.label]), link =>
    {
        const fromId = resolve(link.fromType, link.fromId);
        const toId = resolve(link.toType, link.toId);
        const loop = link.fromType === link.toType && fromId === toId && link.fromId !== link.toId;
        return fromId && toId && !loop ? { fromId, toId } : null;
    });
    // A decision follows its records. One about the merged pair, or about a fact that
    // was left out, ends.
    repoint('reviewDismissals', entry => `${entry.ruleId}|${entry.targetKey}`, entry =>
    {
        const targetRefs = { ...entry.targetRefs };
        for (const [field, type] of [['personIds', 'person'], ['familyIds', 'family'], ['eventIds', 'event']])
        {
            if (!targetRefs[field]) continue;
            const ids = list(targetRefs[field], type);
            if (ids.length < targetRefs[field].length) return null;
            targetRefs[field] = ids;
        }
        if (entry.targetKey.startsWith('pair:'))
        {
            targetRefs.personIds = [...targetRefs.personIds].sort();
            return { targetRefs, targetKey: `pair:${targetRefs.personIds.join('|')}` };
        }
        const targetKey = entry.targetKey.split('|').map(part =>
        {
            const split = part.indexOf(':');
            const kind = part.slice(0, split);
            return `${kind}:${resolve(['family', 'event'].includes(kind) ? kind : 'person', part.slice(split + 1))}`;
        }).join('|');
        return { targetRefs, targetKey };
    });
}

// Relatives the kept person gains, as person IDs.
function personMergeNewRelatives(families, keepId, removeId)
{
    const relatives = personId =>
    {
        const parental = families.filter(family => family.childIds.includes(personId));
        const partnered = families.filter(family => familyIncludesPerson(family, personId));
        return {
            parents: parental.flatMap(personMergePartners),
            partners: partnered.map(family => familyPartnerId(family, personId)),
            children: partnered.flatMap(family => family.childIds)
        };
    };
    const own = relatives(keepId);
    return Object.fromEntries(Object.entries(relatives(removeId))
        .map(([key, ids]) => [key, [...new Set(ids)].filter(id => id && !own[key].includes(id))]));
}

// Plans a merge without changing anything. picks holds, for each differing field, the
// person whose value stays; excludedFactIds lists facts of the removed person to leave
// out. The merge is possible when blockers is empty; each is { code, details }.
function planPersonMerge(projectId, keepId, removeId, { picks = {}, excludedFactIds = [] } = {})
{
    const [keep, removed] = [keepId, removeId].map(id => personMergePerson(projectId, id));
    const plan = { projectId, keepId, removeId, blockers: [], notes: [], fields: [], facts: [], combinedPartnerIds: [],
        relatives: { parents: [], partners: [], children: [] }, changed: new Map(), dropped: new Map() };
    if (!keep || !removed || keepId === removeId || keep.deleted || removed.deleted)
    {
        personMergeBlock(plan, 'unavailable');
        return plan;
    }
    plan.fields = personMergeDifferences(keep, removed);
    plan.facts = personMergeFacts(keep, removed);

    const families = centralFamilyRecords().filter(family => family.projectId === projectId);
    for (const family of families)
    {
        const partners = [keepId, removeId].filter(id => familyIncludesPerson(family, id));
        if (partners.length === 2) personMergeBlock(plan, 'partners');
        else if (partners.length && family.childIds.includes(partners[0] === keepId ? removeId : keepId))
            personMergeBlock(plan, 'parentChild');
    }
    if (plan.blockers.length) return plan;
    plan.relatives = personMergeNewRelatives(families, keepId, removeId);

    const ownerOf = key =>
    {
        const field = plan.fields.find(item => item.key === key);
        if (field) return (picks[key] || field.defaultId || (field.values[keepId] ? keepId : removeId)) === removeId ? removed : keep;
        // The same place may be linked in one record and typed in the other.
        const vital = { birthPlace: 'birth', deathPlace: 'death' }[key];
        return vital && !keep[vital].placeId && removed[vital].placeId ? removed : keep;
    };
    const events = new Map(['birth', 'death'].map(kind => [`event-${removeId}-${kind}`, `event-${keepId}-${kind}`]));
    const person = personMergeRecord(keep, removed, plan.facts, ownerOf, new Set(excludedFactIds), events);
    const values = personMergeFieldValues(person);
    if (values.livingStatus === 'Living' && ['deathDate', 'deathPlace', 'deathCause', 'burial'].some(key => values[key]))
        personMergeBlock(plan, 'living');

    const before = new Map(families.map(family => [family.id, family]));
    const after = new Map(before);
    const familyIds = new Map();
    planPersonMergeFamilies(plan, after, familyIds, events);
    checkPersonMergeFamilies(plan, before, after, person);
    plan.changed.set('people', new Map([[keepId, person]]));
    plan.dropped.set('people', new Set([removeId]));
    plan.changed.set('families', new Map([...after].filter(([id, family]) => family !== before.get(id))));
    plan.dropped.set('families', new Set(familyIds.keys()));
    planPersonMergeReferences(plan, familyIds, events);
    return plan;
}

// The project as it would be after the merge, in the shape the project validator reads.
function personMergeDraft(plan)
{
    const project = { ...sampleData.projects.find(item => item.id === plan.projectId) };
    delete project.meta;
    if (project.defaultPersonId === plan.removeId) project.defaultPersonId = plan.keepId;
    const records = Object.fromEntries(PROJECT_DRAFT_COLLECTIONS.map(key => [key, (sampleData[key] || [])
        .filter(record => record.projectId === plan.projectId && !plan.dropped.get(key)?.has(record.id))
        .map(record => plan.changed.get(key)?.get(record.id) || record)]));
    return { project, records };
}

// Merges the people and returns { ok, blockers }. Nothing changes unless the whole
// resulting project is valid.
function mergePeople(projectId, keepId, removeId, choices = {})
{
    const plan = planPersonMerge(projectId, keepId, removeId, choices);
    if (plan.blockers.length) return { ok: false, blockers: plan.blockers };
    const now = new Date().toISOString();
    for (const key of ['people', 'families', 'media', 'archiveFiles', 'notes', 'boards'])
        for (const record of plan.changed.get(key)?.values() || []) record[key === 'boards' ? 'modifiedAt' : 'updatedAt'] = now;
    const draft = personMergeDraft(plan);
    const { errors } = prepareProjectDraft(draft.project, draft.records);
    if (errors.length)
    {
        console.warn('People were not merged:', errors);
        personMergeBlock(plan, 'invalid');
        return { ok: false, blockers: plan.blockers };
    }

    // Records keep their identity, because other views and the sample text hold them.
    const changedBoards = [];
    for (const [key, records] of plan.changed)
        for (const live of sampleData[key])
        {
            const next = live.projectId === projectId && records.get(live.id);
            if (!next) continue;
            if (key === 'boards')
            {
                for (const person of live.diagram.people) if (person.treePersonId === removeId) person.treePersonId = keepId;
                live.modifiedAt = now;
                changedBoards.push(live);
                continue;
            }
            for (const field of Object.keys(live)) if (!Object.hasOwn(next, field)) delete live[field];
            Object.assign(live, next);
        }
    for (const [key, ids] of plan.dropped)
        sampleData[key] = sampleData[key].filter(record => record.projectId !== projectId || !ids.has(record.id));
    const project = sampleData.projects.find(item => item.id === projectId);
    if (project.defaultPersonId === removeId) project.defaultPersonId = keepId;
    finishPeopleMerge(plan, changedBoards);
    return { ok: true, blockers: [] };
}

// Session state, timeline rows and notifications after the records changed.
function finishPeopleMerge({ projectId, keepId, removeId }, changedBoards)
{
    // Undo steps of these canvases still name the removed person.
    geneoForgetBoardHistory(changedBoards);
    rewriteSessionRecordReferences(projectId, 'person', new Map([[removeId, keepId]]));
    const view = state.treeProjectViews?.[projectId];
    if (view?.focusPersonId === removeId) view.focusPersonId = keepId;
    for (const key of ['selectedPeopleId', 'selectedPersonId', 'treeCenterTargetId'])
        if (state[key] === removeId) state[key] = keepId;
    clearPeopleSelection();
    rebuildSampleEventsAndPruneSourceLinks();
    pruneOrphanedReviewDismissals(projectId);
    const label = projectActivityPersonLabelInfo(personMergePerson(projectId, keepId));
    recordProjectActivity({ projectId, category: 'person', action: 'merged', module: 'People',
        targetId: keepId, targetType: 'person', label: label.name, labelKey: label.labelKey });
    notifyProjectInsightsDirty(projectId, { personIds: [keepId, removeId] });
    markPrototypeSessionEdited();
}
