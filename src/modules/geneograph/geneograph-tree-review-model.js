// Review plans operate only on detached records. Live writes happen in the transaction below.
let geneoTreeImportDraft = null;

const GENEO_REVIEW_FACTS = [
    ['names.first', 'First name'], ['names.middle', 'Middle name'],
    ['names.last', 'Last name'], ['names.maiden', 'Maiden name'],
    ['gender', 'Gender'], ['livingStatus', 'Living status'],
    ['birth.date', 'Birth date'], ['birth.place', 'Birth place'],
    ['death.date', 'Death date'], ['death.place', 'Death place']
];

function geneoReviewEqual(left, right)
{
    if (left === right) return true;
    const stable = value =>
    {
        if (Array.isArray(value)) return value.map(stable);
        if (value && typeof value === 'object')
        {
            if (value.first && value.dateType)
                value = Object.fromEntries(Object.entries(value).filter(([key]) => !['date', 'dateLabel', 'sortDate', 'date2', 'date2Label', 'sortDate2', 'originalText'].includes(key)));
            return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, stable(value[key])]));
        }
        return value ?? null;
    };
    return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

function geneoReviewFact(person, key)
{
    if (!person) return undefined;
    if (key.startsWith('names.')) return person.names?.[key.slice(6)] || '';
    if (!key.includes('.')) return person[key] || (key === 'gender' ? 'unknown' : 'Unknown');
    const [vital, part] = key.split('.');
    const value = person[vital] || emptyGenealogyDate('Exact date');
    if (part === 'place') return { placeId: value.placeId || null, placeText: value.placeText || '', address: value.address || '' };
    const date = normalizeGenealogyDateInput(structuredClone(value), 'Exact date');
    return Object.fromEntries(['state', 'dateType', 'calendar', 'first', 'second', 'originalText'].map(field => [field, date[field]]));
}

function geneoReviewFactEmpty(value)
{
    if (value?.state) return value.state === 'empty';
    if (value?.dateType === 'Unknown') return false;
    if (value && typeof value === 'object')
        return !Object.entries(value).some(([key, item]) => !['dateType', 'calendar', 'dateKind'].includes(key) && Boolean(item));
    return value === '' || value === null;
}

function geneoReviewFactText(person, key)
{
    const value = geneoReviewFact(person, key);
    if (value === undefined) return t('Unavailable');
    if (geneoReviewFactEmpty(value)) return t('Empty');
    if (value?.state === 'unknown' || value?.dateType === 'Unknown') return t('Unknown');
    if (key.endsWith('.date')) return formatGenealogyDateLabel(person[key.split('.')[0]]) || t('Empty');
    if (key.endsWith('.place')) return geneoPersonPlaceLabel(person[key.split('.')[0]]) || t('Empty');
    if (key === 'gender') return t({ male: 'Male', female: 'Female', unknown: 'Unknown' }[value] || String(value));
    return t(String(value));
}

function geneoReviewFactEquals(key, left, right)
{
    if (key.endsWith('.place') && left?.placeId && left.placeId === right?.placeId)
        return left.address === right.address;
    return geneoReviewEqual(left, right);
}

function geneoTreeImportFields(boardPerson, treePerson)
{
    return GENEO_REVIEW_FACTS.filter(([key]) => !geneoReviewFactEquals(key, geneoReviewFact(boardPerson, key), geneoReviewFact(treePerson, key)))
        .map(([key, label]) => [key, label, geneoReviewFactText(boardPerson, key), geneoReviewFactText(treePerson, key)]);
}

function geneoReviewSetFact(target, key, value)
{
    if (key.startsWith('names.'))
    {
        target.names = target.names || {};
        target.names[key.slice(6)] = value;
        clearNamedPersonPlaceholderRole(target);
    }
    else if (!key.includes('.')) target[key] = value;
    else
    {
        const [vital, part] = key.split('.');
        const existing = target[vital] || emptyGenealogyDate('Exact date');
        target[vital] = normalizeGenealogyDateInput({ ...structuredClone(existing), ...structuredClone(value) });
    }
}

function geneoTreeImportNewPerson(person, id, projectId)
{
    const names = normalizeGeneographPersonNames(person);
    return { id, projectId, names,
        gender: person.gender || 'unknown', livingStatus: person.livingStatus || 'Unknown', avatarClass: '',
        birth: structuredClone(person.birth || emptyGenealogyDate('Exact date')),
        death: structuredClone(person.death || emptyGenealogyDate('Exact date')),
        profile: { alternativeNames: null }, attributes: [], events: [], notes: [], citations: [],
        meta: { updated: 'Just now', sourceStatus: 'Unsourced' } };
}

function geneoTreeImportRelations(diagram, ids)
{
    const relations = [];
    for (const family of diagram.families)
    {
        const parents = family.partnerIds.filter(id => ids.has(id));
        if (parents.length === 2) relations.push({ id: `${family.id}:partner`, type: 'partner', ids: parents, familyId: family.id });
        for (const child of family.children)
            if (ids.has(child.personId) && parents.length)
                for (const parent of parents)
                    relations.push({ id: `${family.id}:child:${child.personId}:parent:${parent}`, type: 'child', ids: [parent, child.personId], familyId: family.id });
    }
    for (const connection of diagram.connections.filter(item => item.kind === 'family-sibling'))
    {
        const people = [connection.source?.nodeId, connection.target?.nodeId]
            .map(id => diagram.nodes.find(node => node.id === id)?.personId).filter(id => ids.has(id));
        if (people.length === 2) relations.push({ id: connection.id, type: 'sibling', ids: people });
    }
    return relations;
}

function geneoReviewGraph(diagram)
{
    const graph = new Map(diagram.people.map(person => [person.id, []]));
    const join = (from, to, role, qualifier = '') =>
    {
        if (graph.has(from) && graph.has(to) && from !== to && !graph.get(from).some(edge => edge.id === to && edge.role === role))
            graph.get(from).push({ id: to, role, qualifier });
    };
    for (const family of diagram.families)
    {
        for (const parent of family.partnerIds)
        {
            for (const other of family.partnerIds) join(parent, other, 'Partners', family.relationshipType);
            for (const child of family.children)
            {
                join(parent, child.personId, 'Children', child.parentageType);
                join(child.personId, parent, 'Parents', child.parentageType);
            }
        }
        for (const child of family.children)
            for (const other of family.children) join(child.personId, other.personId, 'Siblings');
    }
    for (const relation of geneoTreeImportRelations(diagram, new Set(graph.keys())).filter(item => item.type === 'sibling'))
    {
        join(relation.ids[0], relation.ids[1], 'Siblings');
        join(relation.ids[1], relation.ids[0], 'Siblings');
    }
    return graph;
}

function geneoReviewRoles(diagram, anchorId)
{
    const graph = geneoReviewGraph(diagram);
    const roles = new Map([[anchorId, { group: 'Anchor person', path: [] }]]);
    const queue = [anchorId];
    while (queue.length)
    {
        const from = queue.shift();
        for (const edge of graph.get(from) || [])
        {
            if (roles.has(edge.id)) continue;
            const path = [...roles.get(from).path, { ...edge, from }];
            roles.set(edge.id, { group: path.length === 1 ? edge.role : 'Extended family', path });
            queue.push(edge.id);
        }
    }
    return roles;
}

function geneoTreeImportGroup(diagram, anchorId)
{
    const roles = geneoReviewRoles(diagram, anchorId);
    return diagram.people.filter(person => roles.has(person.id));
}

function geneoReviewParents(families, childId)
{
    return new Set(families.filter(family => (family.childIds || []).includes(childId))
        .flatMap(family => [familyPartnerAId(family), familyPartnerBId(family)]).filter(Boolean));
}

function geneoReviewMatchNames(read)
{
    return read.read('people:geneo-match-names', ['people'], () =>
    {
        const display = new Map(), first = new Map();
        const append = (index, key, person) =>
        {
            if (!index.has(key)) index.set(key, []);
            index.get(key).push(person);
        };
        for (const person of projectPeopleIndex(read).eligible)
        {
            append(display, connectPersonName(person).toLocaleLowerCase(), person);
            const given = person.names?.first?.trim().toLocaleLowerCase();
            if (given) append(first, given, person);
        }
        return { display, first, births: new Map() };
    }, [state.language]);
}

function geneoTreeImportMatches(person, projectId, draft = geneoTreeImportDraft, { evaluateEligibility = true, eligibleOnly = false } = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft, { evaluateEligibility, eligibleOnly });
    return appPerf.geneoMeasure('matching', () => geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft, { evaluateEligibility, eligibleOnly }));
}

function geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft = geneoTreeImportDraft, { evaluateEligibility = true, eligibleOnly = false } = {})
{
    const names = normalizeGeneographPersonNames(person);
    const name = geneoPersonDisplayName(person).toLocaleLowerCase();
    const graph = draft ? (draft.matchGraph ||= geneoReviewGraph(draft.diagram)) : new Map();
    const read = acquireProjectReadModel(projectId);
    const people = projectPeopleIndex(read);
    let familyIndex;
    const familyMemberships = () => familyIndex ||= projectFamilyIndex(read);
    const parentIds = id => geneoReviewParents(
        familyMemberships().parentFamilies(id).filter(family => family.projectId === projectId), id);
    const relatives = (graph.get(person.id) || []).flatMap(edge =>
    {
        const id = draft?.choices.get(edge.id);
        if (!id || ['skip', 'create', 'unlink'].includes(id)) return [];
        return [{ id, role: edge.role, name: connectPersonName(people.rawById.get(id)),
            parents: edge.role === 'Parents' || edge.role === 'Partners' ? null : parentIds(id) }];
    });
    const birth = geneoReviewFact(person, 'birth.date');
    let candidates = people.eligible;
    const index = eligibleOnly ? geneoReviewMatchNames(read) : null;
    if (index)
    {
        // Eligibility requires an exact display name or a matching given name.
        const shortlist = new Set([...(index.display.get(name) || []), ...(index.first.get(names.first.trim().toLocaleLowerCase()) || [])]);
        // Preserve the original candidate order for equal scores and display names.
        candidates = shortlist.size > 1 ? candidates.filter(candidate => shortlist.has(candidate)) : [...shortlist];
    }
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'recordsScanned', candidates.length, true);
    return candidates.map(candidate =>
    {
        const displayName = connectPersonName(candidate);
        const compatibleName = Boolean(names.first || names.last) && (displayName.toLocaleLowerCase() === name
            || Boolean(names.first && names.last && candidate.names?.first?.toLocaleLowerCase() === names.first.toLocaleLowerCase()
                && candidate.names?.last?.toLocaleLowerCase() === names.last.toLocaleLowerCase()));
        const givenNameAgrees = Boolean(names.first) && names.first.trim().toLocaleLowerCase() === candidate.names?.first?.trim().toLocaleLowerCase();
        if (eligibleOnly && !compatibleName && (!givenNameAgrees || !birth.first?.year)) return null;
        const statusConflict = evaluateEligibility && (
            person.gender !== 'unknown' && candidate.gender !== 'unknown' && person.gender !== candidate.gender
            || person.livingStatus !== 'Unknown' && candidate.livingStatus !== 'Unknown' && person.livingStatus !== candidate.livingStatus);
        if (eligibleOnly && statusConflict) return null;
        if (index && !index.births.has(candidate)) index.births.set(candidate, geneoReviewFact(candidate, 'birth.date'));
        const otherBirth = index ? index.births.get(candidate) : geneoReviewFact(candidate, 'birth.date');
        const recordedBirth = !geneoReviewFactEmpty(birth) && !geneoReviewFactEmpty(otherBirth);
        const birthAgrees = recordedBirth && Boolean(birth.first?.year && otherBirth.first?.year) && genealogyDatesCompatible(birth, otherBirth);
        if (eligibleOnly && !compatibleName && !birthAgrees) return null;
        const birthConflict = () => recordedBirth && !genealogyDatesCompatible(birth, otherBirth);
        const deathConflict = () =>
        {
            const death = geneoReviewFact(person, 'death.date');
            if (geneoReviewFactEmpty(death)) return false;
            const otherDeath = geneoReviewFact(candidate, 'death.date');
            return !geneoReviewFactEmpty(otherDeath) && !genealogyDatesCompatible(death, otherDeath);
        };
        const vitalConflict = evaluateEligibility && (statusConflict || birthConflict() || deathConflict());
        if (eligibleOnly && vitalConflict) return null;
        const context = [];
        let candidateParents;
        for (const relative of relatives)
        {
            const related = relative.role === 'Parents' ? (candidateParents ||= parentIds(candidate.id)).has(relative.id)
                : relative.role === 'Children' ? relative.parents.has(candidate.id)
                    : relative.role === 'Partners' ? familyMemberships().partnerFamilies(candidate.id).some(family =>
                        family.projectId === projectId && familyIncludesPerson(family, relative.id))
                        : [...(candidateParents ||= parentIds(candidate.id))].some(id => relative.parents.has(id));
            if (related) context.push(relative.name);
        }
        const score = context.length * 200 + (compatibleName ? 100 : 0) + (birthAgrees ? 40 : 0)
            + (names.last && candidate.names?.last === names.last ? 10 : 0);
        const eligible = evaluateEligibility && !vitalConflict && (compatibleName || givenNameAgrees && birthAgrees);
        return { person: candidate, displayName, score, context, eligible, strong: eligible && context.length > 0 && compatibleName && birthAgrees };
    }).filter(match => !eligibleOnly || match?.eligible).sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
}

function geneoReviewFamilyParents(family)
{
    return [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
}

function geneoReviewAutomaticParentLink(draft, relation, personId)
{
    if (relation.origin === 'tree' || relation.type !== 'child') return false;
    const missing = [];
    for (const id of relation.ids)
    {
        const person = draft.people.find(item => item.id === id);
        if (!person) return false;
        const tree = getPerson(person.treePersonId);
        if (!tree || tree.deleted || tree.projectId !== draft.projectId) missing.push(id);
        else if (draft.choices.get(id) !== tree.id) return false;
    }
    return missing.length === 1 && (!personId || missing[0] === personId);
}

function geneoReviewBoardSiblings(families, ids)
{
    if (families.some(family => ids.every(id => family.children.some(child => child.personId === id)))) return true;
    const parents = ids.map(id => new Set(families.filter(family => family.children.some(child => child.personId === id)).flatMap(family => family.partnerIds)));
    return parents.length === 2 && [...parents[0]].some(id => parents[1].has(id));
}

function geneoReviewCoalesceBoardParents(draft, projected, mapping, treeFamily, read)
{
    const treeParents = geneoReviewFamilyParents(treeFamily);
    if (treeParents.length !== 2) return;
    const parents = treeParents.map(id => [...mapping].find(([, treeId]) => treeId === id)?.[0]);
    if (parents.some(id => !id)) return;
    const families = projected['board.families'];
    const candidates = families.filter(family => family.partnerIds.length === 1 && parents.includes(family.partnerIds[0])
        && family.children.length && family.children.every(child => (treeFamily.childIds || []).includes(mapping.get(child.personId)))
        && !family.events?.length && ['Unknown relationship', ''].includes(family.relationshipType || ''));
    const first = candidates.find(family => family.partnerIds[0] === parents[0]);
    const second = candidates.find(family => family.partnerIds[0] === parents[1] && first
        && geneoReviewEqual(family.children.map(child => child.personId).sort(), first.children.map(child => child.personId).sort()));
    if (!first || !second) return;
    for (const family of [first, second]) read('board.families', family.id);
    first.partnerIds = parents;
    for (const child of first.children)
    {
        const other = second.children.find(item => item.personId === child.personId);
        child.parentChildTypes = { ...child.parentChildTypes,
            [parents[0]]: geneoBoardParentageValue(geneoReviewParentType(first, child, parents[0])),
            [parents[1]]: geneoBoardParentageValue(geneoReviewParentType(second, other, parents[1])) };
    }
    geneoReviewCopyRelationship(treeFamily, first);
    families.splice(families.indexOf(second), 1);
    const connections = projected['board.connections'];
    const childNodes = new Set();
    projected['board.connections'] = connections.filter(connection =>
    {
        if (![first.id, second.id].includes(connection.familyId)) return true;
        read('board.connections', connection.id);
        connection.familyId = first.id;
        if (connection.kind !== 'family-child') return true;
        connection.source = { familyId: first.id, port: 'bottom' };
        if (childNodes.has(connection.target.nodeId)) return false;
        childNodes.add(connection.target.nodeId);
        return true;
    });
    const nodes = parents.map(id => projected['board.nodes'].find(node => node.personId === id));
    if (nodes.some(node => !node)) return;
    const [left, right] = nodes.sort((a, b) => a.x - b.x);
    projected['board.connections'].push({ id: draft.treeConnectionIds.get(`tree:${treeFamily.id}:partner`), kind: 'family-partner', familyId: first.id,
        source: { nodeId: left.id, port: 'right' }, target: { nodeId: right.id, port: 'left' }, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
}

function geneoReviewAllRelations(draft)
{
    const relations = [...draft.relations];
    const boardByTree = new Map(draft.people.map(person => [draft.choices.get(person.id), person.id])
        .filter(([id]) => id && !['create', 'skip', 'unlink'].includes(id) && sampleData.people.some(person => person.id === id && !person.deleted && person.projectId === draft.projectId)));
    for (const family of sampleData.families.filter(item => item.projectId === draft.projectId))
    {
        const parents = geneoReviewFamilyParents(family);
        const children = family.childIds || [];
        if (!parents.length || ![...parents, ...children].some(id => boardByTree.has(id))) continue;
        const boardId = id => boardByTree.get(id) || geneoReviewTreeBoardPerson(draft, id)?.id;
        const boardParents = parents.map(boardId);
        if (boardParents.some(id => !id)) continue;
        geneoReviewPrepareFamilyIds(draft, family.id);
        for (const child of children.filter(id => boardByTree.has(id)))
        {
            for (const sibling of children.filter(id => id !== child && boardId(id)))
            {
                const key = `tree:${family.id}:sibling:${[child, sibling].sort().join(':')}`;
                const ids = [boardId(child), boardId(sibling)];
                if (!relations.some(relation => relation.id === key || relation.type === 'sibling' && geneoReviewEqual([...relation.ids].sort(), [...ids].sort())))
                    relations.push({ id: key, type: 'sibling', ids, treeIds: [child, sibling], treeFamilyId: family.id, origin: 'tree' });
            }
        }
        if (parents.length === 2 && !relations.some(relation => relation.type === 'partner' && geneoReviewEqual([...relation.ids].sort(), [...boardParents].sort())))
        {
            if (parents.some(id => boardByTree.has(id)))
                relations.push({ id: `tree:${family.id}:partner`, type: 'partner', ids: boardParents, treeIds: parents, treeFamilyId: family.id, origin: 'tree' });
        }
        for (const childId of children)
        {
            const child = boardId(childId);
            if (!child || ![...parents, childId].some(id => boardByTree.has(id))) continue;
            for (const parent of parents)
            {
                const ids = [boardId(parent), child];
                if (!boardByTree.has(parent) && !boardByTree.has(childId)) continue;
                if (relations.some(relation => relation.type === 'child' && relation.ids.at(-1) === child && relation.ids[0] === ids[0])) continue;
                relations.push({ id: `tree:${family.id}:child:${childId}:parent:${parent}`, type: 'child', ids,
                    treeIds: [parent, childId], treeFamilyId: family.id, origin: 'tree' });
            }
        }
    }
    return relations;
}

function geneoReviewMarriageType(family)
{
    const start = partnerRelationshipStartEvent(family, familyRelationshipType(family));
    const recorded = String(start?.typeLabel || '').trim();
    const eventType = start?.gedcomTag === 'MARR'
        && ADD_PERSON_MARRIAGE_TYPES.find(type => type.toLowerCase() === recorded.toLowerCase());
    return eventType || '';
}

function geneoReviewRelationshipData(family)
{
    if (!family) return null;
    const type = family.relationshipType || 'Unknown relationship';
    const start = partnerRelationshipStartEvent(family, type);
    const end = partnerRelationshipEndEvent(family, type);
    const events = (family.events || []).filter(event => event === start || event === end
        || event.relationshipManagedRole || ['MARR', 'ENGA', 'DIV', 'ANUL'].includes(event.gedcomTag));
    return { relationshipType: type, relationshipStatus: family.relationshipStatus || partnerRelationshipDefinition(type).status,
        events: events.map(event => ({
            gedcomTag: event.gedcomTag, eventType: event.eventType || '', typeLabel: event.typeLabel || '',
            date: normalizeGenealogyDateInput(structuredClone(event.date)),
            placeId: event.placeId || null, placeText: event.placeText || '', address: event.address || '',
            relationshipManagedRole: event.relationshipManagedRole || (event === start ? 'start' : event === end ? 'end' : '')
        })) };
}

function geneoReviewCopyRelationship(from, to)
{
    const data = geneoReviewRelationshipData(from);
    const events = data.events;
    delete data.events;
    const previous = to.events || [];
    const start = partnerRelationshipStartEvent(to);
    const end = partnerRelationshipEndEvent(to);
    const hasCurrentEnd = partnerRelationshipDefinition(data.relationshipType).hasEnd;
    const roleOf = event =>
    {
        const role = event.relationshipManagedRole || (event === start ? 'start' : event === end ? 'end' : '');
        return role === 'end' && !hasCurrentEnd ? '' : role;
    };
    Object.assign(to, structuredClone(data));
    const available = new Set(previous);
    const usedIds = new Set(previous.map(event => event.id));
    const copied = events.map((event, index) =>
    {
        const candidates = [...available].filter(item => roleOf(item) === event.relationshipManagedRole);
        const existing = event.relationshipManagedRole ? candidates[0] : candidates.find(item =>
            item.gedcomTag === event.gedcomTag && item.typeLabel === event.typeLabel
            && geneoReviewEqual(normalizeGenealogyDateInput(item.date), event.date)
            && (item.placeId || null) === event.placeId && (item.placeText || '') === event.placeText
            && (item.address || '') === event.address);
        if (existing)
        {
            available.delete(existing);
            return { ...structuredClone(existing), ...structuredClone(event), id: existing.id };
        }
        const base = to.id + '-review-' + (event.relationshipManagedRole || index);
        let id = base;
        for (let suffix = 2; usedIds.has(id); suffix++) id = base + '-' + suffix;
        usedIds.add(id);
        return { ...structuredClone(event), id };
    });
    to.events = [...available, ...copied];
    if (!hasCurrentEnd)
        for (const event of to.events)
            if (event.relationshipManagedRole === 'end') delete event.relationshipManagedRole;
}

function geneoReviewRelationshipFields(relation, boardFamily, treeFamily, treeIds)
{
    const rows = [];
    const add = (key, label, board, tree, write, options = {}) =>
    {
        if (geneoReviewEqual(board, tree)) return;
        const format = options.format || (value => value ? t(value) : t('Empty'));
        rows.push({ key: JSON.stringify([treeFamily.id, key]), label, board, tree,
            boardText: format(board), treeText: format(tree), write, ...options });
    };
    if (relation.type === 'child')
    {
        const childId = relation.ids.at(-1);
        const child = boardFamily.children.find(item => item.personId === childId);
        relation.ids.slice(0, -1).forEach((boardId, index) =>
        {
            const parentId = treeIds[index];
            const treeChildId = treeIds.at(-1);
            const boardType = geneoReviewParentType(boardFamily, child, boardId);
            const treeType = parentChildRelationshipType(treeFamily, parentId, treeChildId);
            add(['parentage', boardId, parentId, treeChildId], 'Parentage type', boardType, treeType, (target, value, direction) =>
            {
                if (direction === 'tree')
                {
                    const membership = target.children.find(item => item.personId === childId);
                    (membership.parentChildTypes ||= {})[boardId] = geneoBoardParentageValue(value);
                }
                else (target.parentChildTypes ||= {})[parentChildRelationshipKey(parentId, treeChildId)] = value;
            }, { context: connectPersonName(getPerson(parentId)),
                boardBlocked: !boardType });
        });
        return rows;
    }
    if (relation.type !== 'partner') return rows;
    const fields = [['relationshipType', 'Relationship type'], ['relationshipStatus', 'Relationship status']];
    const valueOf = (family, key) => key === 'relationshipType' ? familyRelationshipType(family)
        : family.relationshipStatus || partnerRelationshipDefinition(familyRelationshipType(family)).status;
    for (const [key, label] of fields)
        add(key, label, valueOf(boardFamily, key), valueOf(treeFamily, key), (target, value) => { target[key] = value; });

    const eventsByRole = family =>
    {
        const type = familyRelationshipType(family);
        const start = partnerRelationshipStartEvent(family, type);
        const end = partnerRelationshipEndEvent(family, type);
        const groups = new Map();
        const append = (key, event, index) =>
        {
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push({ event, index });
        };
        for (const [index, event] of (family.events || []).entries())
        {
            const key = event.relationshipManagedRole || (event.id && event.id === start?.id ? 'start'
                : event.id && event.id === end?.id ? 'end' : event.gedcomTag);
            append(key, event, index);
        }
        return groups;
    };
    const boardEvents = eventsByRole(boardFamily);
    const treeEvents = eventsByRole(treeFamily);
    const place = event => ({ placeId: event.placeId || null, placeText: event.placeText || '' });
    const eventFields = [
        ['date', 'Date', event => normalizeGenealogyDateInput(event.date ?? emptyGenealogyDate('Exact date')), value => formatGenealogyDateLabel(value) || t('Empty')],
        ['place', 'Place', place, value => getPlaceDisplay(value?.placeId) || value?.placeText || t('Empty')],
        ['address', 'Address'], ['confidence', 'Confidence'], ['description', 'Description'], ['notes', 'Notes']
    ];
    const eventName = event =>
    {
        const tag = event?.gedcomTag;
        const known = { MARR: 'Marriage', DIV: 'Divorce', ENGA: 'Engagement', ANUL: 'Annulment' };
        if (known[tag]) return known[tag];
        const label = event?.typeLabel || event?.eventType;
        return label && (label.toUpperCase() !== tag || label !== tag) ? label : 'Relationship event';
    };
    for (const role of new Set([...boardEvents.keys(), ...treeEvents.keys()]))
    {
        const left = boardEvents.get(role) || [];
        const right = treeEvents.get(role) || [];
        const context = t(eventName((left[0] || right[0]).event));
        if (left.length > 1 || right.length > 1)
        {
            const content = entries => entries.map(({ event }) => Object.fromEntries(eventFields.map(([key, , get]) => [key, get ? get(event) : event[key] || ''])));
            add([role, 'ambiguous'], 'Multiple matching events', content(left), content(right), null,
                { context, reason: 'More than one event matches. Choose the correct event in the original record.', boardBlocked: true, treeBlocked: true, format: value => String(value.length) });
            continue;
        }
        const a = left[0], b = right[0];
        const name = eventName((a || b).event);
        const differentEvents = a && b && eventName(a.event) !== eventName(b.event);
        const hasDetails = ({ event }) => eventFields.some(([key, , get, format]) =>
        {
            const value = get ? get(event) : event[key];
            return format ? format(value) !== t('Empty') : Boolean(value);
        });
        if (differentEvents && (hasDetails(a) || hasDetails(b)))
            add([role, 'event-kind'], 'Relationship event', eventName(a.event), eventName(b.event), null,
                { reason: 'The two records contain different relationship events.', boardBlocked: true, treeBlocked: true });
        const lone = a || b;
        const targetFamily = a ? treeFamily : boardFamily;
        const tag = lone.event.gedcomTag;
        const eventId = a && tag === 'MARR' ? `${targetFamily.id}-marriage-derived` : `${targetFamily.id}-sync-${role}`;
        const canInitialize = (!a || !b) && ['MARR', 'DIV', 'ENGA', 'ANUL'].includes(tag)
            && !targetFamily.events?.some(event => event.id === eventId);
        const fieldsForEvent = tag === 'MARR'
            ? [['typeLabel', 'Marriage type'], ...eventFields] : eventFields;
        for (const [key, label, get = event => event[key] || '', format] of fieldsForEvent)
        {
            const aValue = get(a?.event || {});
            const bValue = get(b?.event || {});
            if (key === 'place' && aValue.placeId && aValue.placeId === bValue.placeId) continue;
            const displayLabel = key === 'typeLabel' ? t(label)
                : ['Marriage', 'Divorce', 'Engagement', 'Annulment'].includes(name) && ['date', 'place'].includes(key)
                ? t(name + ' ' + key) : [context, t(label)].join(' · ');
            add([role, a?.event.id || '', b?.event.id || '', key], label, aValue, bValue, (target, value, direction) =>
            {
                const destination = direction === 'tree' ? a : b;
                let event = destination ? target.events[destination.index] : target.events?.find(item => item.id === eventId);
                if (!event)
                {
                    event = { id: eventId, gedcomTag: tag, eventType: name, date: emptyGenealogyDate('Exact date'),
                        relationshipManagedRole: ['start', 'end'].includes(role) ? role : '' };
                    (target.events ||= []).push(event);
                }
                if (key === 'place') Object.assign(event, structuredClone(value));
                else
                {
                    event[key] = structuredClone(value);
                }
            }, { context, displayLabel, format: format || (value => value ? t(String(value)) : t('Empty')), boardBlocked: !a || differentEvents || (!b && !canInitialize),
                treeBlocked: !b || differentEvents || (!a && !canInitialize),
                reason: differentEvents ? 'The two records contain different relationship events.'
                    : !a || !b ? (a ? 'This event is missing in Family Tree.' : 'This event is missing on the board.')
                    : 'This event is stored with other relationship details.',
                clear: value => key === 'date' ? !formatGenealogyDateLabel(value) : key === 'place' ? !value.placeId && !value.placeText : !value });
        }
    }
    return rows;
}

function geneoReviewParentType(family, child, parentId = '')
{
    const recorded = child.parentChildTypes?.[parentId] || family.parentChildTypes?.[`${parentId}|${child.personId}`] || child.parentageType;
    const type = PARENT_CHILD_RELATIONSHIP_TYPES.find(value => value.toLowerCase() === String(recorded || '').toLowerCase());
    return type || (!recorded || recorded === 'unknown' ? 'Unknown parentage' : null);
}

function geneoReviewNewFamily(id, projectId, parents)
{
    const [a = '', b = ''] = parents;
    return { id, projectId, type: 'family', partnerAId: a, partnerBId: b,
        relationshipType: 'Unknown relationship', relationshipStatus: 'unknown',
        childIds: [], parentChildTypes: {}, events: [], attributes: [], notes: [], citations: [], mediaIds: [] };
}

function geneoReviewValidatePerson(person, projectId)
{
    if (!person || !['male', 'female', 'unknown'].includes(person.gender) || !['Living', 'Deceased', 'Unknown'].includes(person.livingStatus))
        return 'The resulting person contains an invalid value.';
    for (const key of ['birth', 'death'])
    {
        const vital = person[key] || {};
        if (vital.placeId && !(sampleData.places || []).some(place => place.id === vital.placeId && place.projectId === projectId))
            return 'A selected place is unavailable in this project.';
        const normalized = normalizeGenealogyDateInput(vital);
        const text = formatGenealogyDateLabel(normalized);
        if (normalized.state === 'unparsed')
            return 'A selected date is invalid. Edit the person before applying it.';
        if (key === 'death' && text && person.livingStatus !== 'Deceased')
            return 'Choose Deceased before copying a recorded death date.';
    }
    return '';
}

function geneoReviewCollection(key, board)
{
    return key.startsWith('board.') ? board.diagram[key.slice(6)] : sampleData[key];
}

function geneoReviewRecordSnapshot(board)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoReviewRecordSnapshotWithDiagnosticsBody(board);
    return appPerf.geneoMeasure('snapshot', () => geneoReviewRecordSnapshotWithDiagnosticsBody(board), 'syncRefresh');
}

function geneoReviewRecordSnapshotWithDiagnosticsBody(board)
{
    const records = new Map();
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    for (const key of ['people', 'families', 'events', 'archiveFiles', 'notes', 'sourceLinks', 'board.people', 'board.families', 'board.connections', 'board.nodes'])
    {
        const collection = geneoReviewCollection(key, board) || [];
        if (trace) appPerf.count(trace, 'snapshotRecords', collection.length, true);
        for (const record of collection) records.set(`${key}:${record.id}`, structuredClone(record));
    }
    return records;
}

function geneoReviewDraft(board, anchorId)
{
    const diagram = structuredClone(board.diagram);
    const represented = new Set(diagram.nodes.filter(node => node.type === 'person').map(node => node.personId));
    const people = diagram.people.filter(person => represented.has(person.id));
    const draft = { boardId: board.id, projectId: board.projectId, diagram, people, anchorId, activePersonId: anchorId,
        scope: 'board', search: '', status: 'all', summaryOpen: false, mobileDetail: false,
        baseline: geneoReviewRecordSnapshot(board), choices: new Map(people.map(person =>
        {
            const tree = getPerson(person.treePersonId);
            return [person.id, tree && !tree.deleted && tree.projectId === board.projectId ? tree.id : 'skip'];
        })),
        fields: new Map(), relationshipFields: new Map(), relations: geneoTreeImportRelations(diagram, represented), relationChoices: new Map(),
        siblingFamilies: new Map(), siblingFamilyIds: new Map(people.map(person => [person.id, createRuntimeId('family')])),
        parentTypes: new Map(),
        transferTypes: new Map(), treeParentChoices: new Map(), treeFamilyChoices: new Map(), relativeTargets: new Map(),
        newIds: new Map(people.map(person => [person.id, createRuntimeId('person')])),
        familyIds: new Map(diagram.families.flatMap(family => [family.id, ...family.partnerIds.map(id => JSON.stringify([family.id, id]))]).map(id => [id, createRuntimeId('family')])), boardLinkMoves: new Map(), error: '' };
    geneoReviewPrepareTreeRelationIds(draft);
    return draft;
}

function geneoReviewPrepareTreeRelationIds(draft)
{
    draft.treeFamilyIds = new Map();
    draft.treeSubsetFamilyIds = new Map();
    draft.treeConnectionIds = new Map();
    draft.matchGraph = null;
    const previousPeople = draft.treeBoardPeople;
    draft.treeBoardPeople = new Map();
    draft.treePersonIds = new Map([...(draft.treePersonIds || []),
        ...[...(previousPeople || [])].map(([id, person]) => [id, person.id])]);
    draft.treeNodeIds ||= new Map();
    draft.boardPeopleByTreeId = new Map();
    for (const person of draft.diagram.people)
        if (person.treePersonId && !draft.boardPeopleByTreeId.has(person.treePersonId))
            draft.boardPeopleByTreeId.set(person.treePersonId, person);
}

function geneoReviewPrepareFamilyIds(draft, familyId)
{
    if (draft.treeFamilyIds.has(familyId)) return;
    const family = draft.baseline.get(`families:${familyId}`);
    if (!family || family.projectId !== draft.projectId) return;
    const parents = geneoReviewFamilyParents(family);
    draft.treeFamilyIds.set(familyId, createRuntimeId('geneo-family'));
    for (const parent of parents) draft.treeSubsetFamilyIds.set(`${familyId}|${parent}`, createRuntimeId('geneo-family'));
    draft.treeConnectionIds.set(`tree:${familyId}:partner`, createRuntimeId('geneo-connection'));
    for (const childId of family.childIds || [])
    {
        draft.treeConnectionIds.set(`tree:${familyId}:child:${childId}`, createRuntimeId('geneo-connection'));
        for (const parent of parents)
            draft.treeConnectionIds.set(`tree:${familyId}:child:${childId}:parent:${parent}`, createRuntimeId('geneo-connection'));
        for (const sibling of family.childIds)
        {
            if (sibling === childId) continue;
            const key = `tree:${familyId}:sibling:${[childId, sibling].sort().join(':')}`;
            if (!draft.treeConnectionIds.has(key)) draft.treeConnectionIds.set(key, createRuntimeId('geneo-connection'));
            if (!draft.treeSubsetFamilyIds.has(key)) draft.treeSubsetFamilyIds.set(key, createRuntimeId('geneo-family'));
        }
    }
}

function geneoReviewTreeBoardPerson(draft, treeId)
{
    const person = draft.baseline.get(`people:${treeId}`);
    if (!person || person.deleted || person.projectId !== draft.projectId) return null;
    if (!draft.treeBoardPeople.has(treeId))
    {
        const existing = draft.boardPeopleByTreeId.get(treeId);
        const boardPerson = existing ? structuredClone(existing) : createGeneographLinkedBoardPerson(person, draft.projectId);
        if (!existing && draft.treePersonIds.has(treeId)) boardPerson.id = draft.treePersonIds.get(treeId);
        draft.treeBoardPeople.set(treeId, boardPerson);
        if (!draft.treeNodeIds.has(treeId)) draft.treeNodeIds.set(treeId, createRuntimeId('geneo-node'));
    }
    return draft.treeBoardPeople.get(treeId);
}

function geneoReviewPersonById(draft, id)
{
    return draft.people.find(person => person.id === id) || [...(draft.treeBoardPeople?.values() || [])].find(person => person.id === id);
}

function geneoReviewTreeFamilyCandidates(draft, relation)
{
    const ids = relation.treeIds || relation.ids.map(id => draft.relativeTargets?.get(`${relation.id}|${id}`) || draft.choices.get(id));
    if (ids.some(id => !id || ['create', 'skip', 'unlink'].includes(id))) return [];
    const parents = relation.type === 'child' ? ids.slice(0, -1) : ids;
    const candidates = sampleData.families.filter(family => family.projectId === draft.projectId
        && (relation.type === 'child' ? (family.childIds || []).includes(ids.at(-1)) && parents.every(parent => geneoReviewFamilyParents(family).includes(parent))
            : geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parents].sort())));
    if (relation.type !== 'child' || candidates.length) return candidates;
    return sampleData.families.filter(family => family.projectId === draft.projectId
        && geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parents].sort()));
}

function geneoReviewPlaceTreeCard(draft, diagram, person, relation, treeId, owner)
{
    if (diagram.nodes.some(node => node.type === 'person' && node.personId === person.id)) return;
    const defaults = geneoNodeDefaults('person');
    const style = diagram.personCardDefaults.style;
    const size = GENEO_PERSON_CARD_GEOMETRY[style] || GENEO_PERSON_CARD_GEOMETRY.standard;
    const palette = diagram.cardAppearanceDefaults[diagram.canvas.colorPersonCardsByGender ? person.gender : 'neutral'] || diagram.cardAppearanceDefaults.neutral;
    const anchor = diagram.nodes.find(node => node.type === 'person' && relation.ids.includes(node.personId) && node.personId !== person.id)
        || diagram.nodes.find(node => node.type === 'person' && node.personId === owner);
    const isChild = relation.type === 'child' && relation.ids.at(-1) === person.id;
    let x = anchor ? anchor.x + (relation.type === 'partner' ? anchor.width + 80 : 0) : 0;
    let y = anchor ? anchor.y + (relation.type === 'child' ? isChild ? anchor.height + 100 : -size.height - 100 : 0) : 0;
    if (diagram.canvas.snapToGrid) { x = Math.round(x / 20) * 20; y = Math.round(y / 20) * 20; }
    const startX = x;
    const startY = y;
    let available = false;
    for (let attempt = 0; attempt < 10000; attempt++)
    {
        const collision = Math.abs(x) + size.width > GENEO_WORLD_LIMIT || Math.abs(y) + size.height > GENEO_WORLD_LIMIT || diagram.nodes.some(node => node.visible !== false && node.type !== 'panel'
            && x < node.x + node.width + 20 && x + size.width + 20 > node.x && y < node.y + node.height + 20 && y + size.height + 20 > node.y);
        if (!collision) { available = true; break; }
        x = startX + (Math.floor(attempt / 2) % 10 + 1) * (size.width + 80) * (attempt % 2 ? -1 : 1);
        y = startY + Math.floor(attempt / 20) * (size.height + 80) * (relation.type === 'child' && !isChild ? -1 : 1);
    }
    if (!available) return false;
    const node = { id: draft.treeNodeIds.get(treeId), type: 'person', personId: person.id, x, y,
        width: size.width, height: size.height, parentPanelId: null, order: Math.max(0, ...diagram.nodes.map(item => item.order || 0)) + 1,
        visible: true, locked: false, personCard: { heightMode: 'auto' }, appearance: { ...structuredClone(defaults.appearance),
            strokeWidth: palette.strokeWidth, strokePattern: palette.strokePattern, cornerRadius: palette.cornerRadius } };
    node.name = '';
    node.personCard = normalizeGeneographPersonCardOverrides(node.personCard, 'manual', style);
    node.appearance = geneoAppearance(node.appearance, defaults.appearance, 'person');
    ensureGeneographPersonCardSize(node, diagram);
    diagram.nodes.push(node);
    return true;
}

function geneoReviewApplyTransferType(draft, relation, destination)
{
    const value = draft.transferTypes?.get(relation.id);
    if (!value || relation.type !== 'partner') return;
    const start = partnerRelationshipStartEvent(destination, destination.relationshipType);
    const end = partnerRelationshipEndEvent(destination, destination.relationshipType);
    upsertPartnerRelationshipEvents(destination, { relationshipType: value, marriageType: geneoReviewMarriageType(destination),
        startDate: start?.date, endDate: end?.date, startPlace: { text: start?.placeText || '', selectedPlaceId: start?.placeId || '', address: start?.address || '' },
        endPlace: { text: end?.placeText || '', selectedPlaceId: end?.placeId || '', address: end?.address || '' } },
    { resolvePlace: place => ({ placeId: place.selectedPlaceId || null, placeText: place.text || '', address: place.address || '' }) });
}

function geneoTreeImportPreview(draft)
{
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    const result = { patches: [], operations: [], errors: [], statuses: new Map(), mapping: new Map(), relationshipFields: new Map(), relations: geneoReviewAllRelations(draft) };
    const fail = (message, personId = '', relationId = '') => result.errors.push({ message: t(message), personId, relationId });
    if (!board || board.projectId !== currentProjectId())
    {
        fail('The board is no longer available.');
        return { ...result, error: result.errors[0].message };
    }
    const projected = { people: [...sampleData.people], families: [...sampleData.families],
        'board.people': structuredClone(board.diagram.people), 'board.families': structuredClone(board.diagram.families),
        'board.connections': structuredClone(board.diagram.connections), 'board.nodes': structuredClone(board.diagram.nodes) };
    // Canonical records are shared for reads and detached at the actual write site.
    const owned = new WeakSet();
    const appendRecord = (key, record) =>
    {
        projected[key].push(record);
        owned.add(record);
        return record;
    };
    const writableRecord = (key, record) =>
    {
        if (owned.has(record)) return record;
        const detached = structuredClone(record);
        projected[key][projected[key].indexOf(record)] = detached;
        owned.add(detached);
        return detached;
    };
    const touchedPeople = new Set();
    const touchedFamilies = new Set();
    const fieldFamilies = new Map();
    const relationshipDateChecks = new Map();
    const reads = new Set();
    const read = (key, id) =>
    {
        if (!id) return;
        const token = `${key}:${id}`;
        if (reads.has(token)) return;
        reads.add(token);
        const before = draft.baseline.get(token) || null;
        const current = geneoReviewCollection(key, board)?.find(record => record.id === id) || null;
        if (!geneoReviewEqual(before, current)) fail('A reviewed record changed. Refresh the review to keep your choices and compare the latest values.');
    };
    const operation = (personId, type, label, extras = {}) => result.operations.push({ personId, type, label, ...extras });
    const used = new Map();
    for (const person of board.diagram.people)
    {
        const chosen = draft.choices.has(person.id) ? draft.choices.get(person.id) : person.treePersonId;
        const treeId = chosen === 'create' ? draft.newIds.get(person.id) : chosen && !['skip', 'unlink'].includes(chosen) ? chosen : '';
        if (!treeId) continue;
        if (chosen !== 'create' && !sampleData.people.some(item => item.id === treeId && !item.deleted && item.projectId === draft.projectId))
        {
            if (draft.fields.get(person.id)?.size || treeId !== person.treePersonId
                || draft.relations.some(relation => relation.ids.includes(person.id) && draft.relationChoices.has(relation.id)))
                fail('Choose an available person in this project.', person.id);
            continue;
        }
        if (used.has(treeId) && used.get(treeId) !== person.id)
            fail('This Tree person is already represented on the board. Locate the existing person instead.', person.id);
        used.set(treeId, person.id);
        result.mapping.set(person.id, treeId);
    }
    for (const person of draft.people)
    {
        const choice = draft.choices.get(person.id);
        const treeId = result.mapping.get(person.id);
        const fields = draft.fields.get(person.id) || new Map();
        const changedIdentity = choice === 'create' || choice === 'unlink' && Boolean(person.treePersonId) || Boolean(treeId && treeId !== person.treePersonId);
        if (!changedIdentity && !fields.size) continue;
        read('board.people', person.id);
        const boardPerson = projected['board.people'].find(record => record.id === person.id);
        if (!boardPerson) { fail('Reviewed person is no longer available.', person.id); continue; }
        if (choice === 'unlink')
        {
            if (fields.size || draft.relations.some(relation => relation.ids.includes(person.id) && draft.relationChoices.has(relation.id)))
            { fail('Remove this person’s selected transfers before unlinking, or keep the link.', person.id); continue; }
            boardPerson.treePersonId = null;
            boardPerson.syncState = 'local';
            operation(person.id, 'identity', 'Unlink from Family Tree');
            continue;
        }
        let tree = projected.people.find(record => record.id === treeId && !record.deleted && record.projectId === draft.projectId);
        if (choice === 'create')
        {
            if (projected.people.some(record => record.id === treeId)) { fail('A new person ID is already in use.', person.id); continue; }
            tree = geneoTreeImportNewPerson(boardPerson, treeId, draft.projectId);
            appendRecord('people', tree);
            touchedPeople.add(treeId);
            operation(person.id, 'identity', 'Create in Tree');
        }
        else
        {
            read('people', treeId);
            if (!tree) { fail('Choose an available person in this project.', person.id); continue; }
            if (changedIdentity) operation(person.id, 'identity', 'Link existing');
        }
        if (!tree) continue;
        if (changedIdentity) boardPerson.treePersonId = treeId;
        for (const [key, source] of fields)
        {
            if (!GENEO_REVIEW_FACTS.some(([field]) => field === key) || !['board', 'tree'].includes(source))
            { fail('The selected fact is unavailable.', person.id); continue; }
            read('people', treeId);
            const originalTree = sampleData.people.find(record => record.id === treeId);
            const from = source === 'board' ? person : originalTree;
            if (!from) { fail('The selected fact is unavailable.', person.id); continue; }
            const value = geneoReviewFact(from, key);
            const target = source === 'board' ? tree : boardPerson;
            if (geneoReviewFactEquals(key, value, geneoReviewFact(target, key))) continue;
            if (source === 'board') tree = writableRecord('people', tree);
            geneoReviewSetFact(source === 'board' ? tree : target, key, value);
            if (source === 'board') touchedPeople.add(treeId);
            operation(person.id, 'fact', GENEO_REVIEW_FACTS.find(([field]) => field === key)[1],
                { key, source, clear: geneoReviewFactEmpty(value), value: geneoReviewFactText(from, key), destination: source === 'board' ? 'In Family Tree' : 'On board' });
        }
        boardPerson.syncState = geneoTreeImportFields(boardPerson, tree).length ? 'modified' : 'linked';
        boardPerson.names = normalizeGeneographPersonNames(boardPerson);
        if (!String(tree.names?.first || '').trim() && !String(tree.names?.last || '').trim())
            fail('A person must have a first name or surname.', person.id);
        if (!boardPerson.names.first && !boardPerson.names.last) fail('A person must have a first name or surname.', person.id);
        for (const target of [tree, boardPerson])
        {
            const error = geneoReviewValidatePerson(target, draft.projectId);
            if (error) fail(error, person.id);
        }
    }
    for (const originalRelation of result.relations)
    {
        let relation = originalRelation;
        const owner = draft.relationReviewers?.get(relation.id) || (relation.ids.includes(draft.anchorId) ? draft.anchorId
            : relation.ids.find(id => draft.people.some(person => person.id === id)) || draft.anchorId);
        const automatic = geneoReviewAutomaticParentLink(draft, relation) && relation.ids.some(id => draft.choices.get(id) === 'create');
        const decision = automatic ? 'board' : draft.relationChoices.get(relation.id);
        const configuredType = draft.transferTypes?.get(relation.id);
        if (decision && configuredType && !(relation.type === 'partner' ? ADD_PERSON_RELATIONSHIP_TYPES : PARENT_CHILD_RELATIONSHIP_TYPES).includes(configuredType))
        { fail('The selected relationship choice is unavailable.', owner, relation.id); continue; }
        const clears = [];
        let ids = relation.ids.map(id => result.mapping.get(id));
        if (relation.origin === 'tree')
        {
            const siblingExists = relation.type === 'sibling' && geneoReviewBoardSiblings(projected['board.families'], relation.ids);
            if (siblingExists && !decision) { result.statuses.set(relation.id, 'Same relationship'); continue; }
            result.statuses.set(relation.id, 'Not connected on board');
            if (!decision) continue;
            if (relation.treeIds)
            {
                if (relation.type === 'child' && relation.treeIds.length > 2)
                {
                    const missingParent = relation.treeIds.slice(0, -1).some(id => !projected['board.nodes'].some(node => node.personId === geneoReviewTreeBoardPerson(draft, id)?.id)
                        && ![...result.mapping].some(([personId, treeId]) => treeId === id && projected['board.nodes'].some(node => node.personId === personId)));
                    const selected = draft.treeParentChoices?.get(relation.id);
                    if (missingParent && !selected)
                    { fail('Choose the parents to include on the board.', owner, relation.id); continue; }
                    if (selected && selected !== 'all')
                    {
                        const index = relation.treeIds.indexOf(selected);
                        if (index < 0 || index === relation.treeIds.length - 1)
                        { fail('Choose the parents to include on the board.', owner, relation.id); continue; }
                        relation = { ...relation, ids: [relation.ids[index], relation.ids.at(-1)], treeIds: [selected, relation.treeIds.at(-1)] };
                    }
                }
                for (let index = 0; index < relation.treeIds.length; index++)
                {
                    const treeId = relation.treeIds[index];
                    const personId = relation.ids[index];
                    read('people', treeId);
                    const tree = projected.people.find(person => person.id === treeId && person.projectId === draft.projectId && !person.deleted);
                    if (!tree) { fail('Choose an available person in this project.', owner, relation.id); continue; }
                    const mapped = [...result.mapping].find(([, value]) => value === treeId)?.[0];
                    if (mapped && mapped !== personId)
                    { relation = { ...relation, ids: relation.ids.map((id, slot) => slot === index ? mapped : id) }; continue; }
                    if (draft.choices.get(personId) === 'unlink')
                    { fail('Keep this person linked before adding their Tree relationship.', personId, relation.id); continue; }
                    let person = projected['board.people'].find(item => item.id === personId);
                    if (!person)
                    {
                        person = structuredClone(geneoReviewTreeBoardPerson(draft, treeId));
                        projected['board.people'].push(person);
                    }
                    const noCard = !projected['board.nodes'].some(node => node.personId === personId);
                    if (noCard)
                    {
                        const diagram = { ...board.diagram, people: projected['board.people'], nodes: projected['board.nodes'], families: projected['board.families'], connections: projected['board.connections'] };
                        if (!geneoReviewPlaceTreeCard(draft, diagram, person, relation, treeId, owner))
                        { fail('There is no clear space for this card. Make room on the board and try again.', owner, relation.id); continue; }
                        operation(owner, 'boardPerson', 'Add person to board', { addedPersonId: person.id, treeId, relationId: relation.id });
                    }
                    result.mapping.set(personId, treeId);
                }
                ids = relation.ids.map(id => result.mapping.get(id));
            }
            if (decision !== 'tree' || !ids.every(Boolean))
            { fail('Choose a Family Tree record for each person in this relationship.', relation.ids.at(-1), relation.id); continue; }
            if (relation.ids.some(id => !projected['board.nodes'].some(node => node.type === 'person' && node.personId === id)))
            { fail('There is no clear space for this card. Make room on the board and try again.', owner, relation.id); continue; }
            const treeFamily = projected.families.find(family => family.id === relation.treeFamilyId);
            if (!treeFamily || !draft.treeFamilyIds?.has(treeFamily.id) || !draft.treeConnectionIds?.has(relation.id))
            { fail('A reviewed record changed. Refresh the review to keep your choices and compare the latest values.'); continue; }
            read('families', treeFamily.id);
            for (const id of relation.ids) { read('board.people', id); read('people', result.mapping.get(id)); }
            if (relation.type === 'sibling')
            {
                let family = projected['board.families'].find(item => !item.partnerIds.length && item.children.some(child => relation.ids.includes(child.personId)));
                if (!family)
                {
                    family = { id: draft.treeSubsetFamilyIds.get(relation.id), partnerIds: [], children: [], relationshipType: 'Sibling relationship', relationshipStatus: 'active', events: [] };
                    projected['board.families'].push(family);
                }
                for (let index = 0; index < relation.ids.length; index++)
                {
                    if (family.children.some(child => child.personId === relation.ids[index])) continue;
                    const types = geneoReviewFamilyParents(treeFamily).map(parent => parentChildRelationshipType(treeFamily, parent, ids[index]));
                    const type = draft.transferTypes.get(relation.id) || (new Set(types).size === 1 ? types[0] : '');
                    if (!type) fail('Choose relationship type', owner, relation.id);
                    else family.children.push({ personId: relation.ids[index], parentageType: geneoBoardParentageValue(type) });
                }
                const [first, second] = relation.ids.map(id => projected['board.nodes'].find(node => node.personId === id));
                projected['board.connections'].push({ id: draft.treeConnectionIds.get(relation.id), kind: 'family-sibling', familyId: family.id,
                    source: { nodeId: first.id, port: 'top' }, target: { nodeId: second.id, port: 'top' }, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
                operation(owner, 'relationship', 'Family connections',
                    { relationId: relation.id, ids: relation.ids, source: 'tree', clears });
                continue;
            }
            const parents = relation.type === 'child' ? relation.ids.slice(0, -1) : relation.ids;
            let family = projected['board.families'].find(item => geneoReviewEqual([...item.partnerIds].sort(), [...parents].sort()));
            if (!family)
            {
                family = { id: parents.length === 1 ? draft.treeSubsetFamilyIds.get(`${treeFamily.id}|${ids[0]}`) || draft.treeFamilyIds.get(treeFamily.id) : draft.treeFamilyIds.get(treeFamily.id), partnerIds: [...parents], children: [],
                    relationshipType: 'Unknown relationship', relationshipStatus: 'unknown', events: [] };
                projected['board.families'].push(family);
            }
            else read('board.families', family.id);
            const nodeFor = id => projected['board.nodes'].find(node => node.type === 'person' && node.personId === id);
            let source, target;
            if (relation.type === 'partner')
            {
                if (!board.diagram.families.some(item => item.id === family.id))
                {
                    geneoReviewCopyRelationship(treeFamily, family);
                    geneoReviewApplyTransferType(draft, relation, family);
                }
                const [first, second] = parents.map(nodeFor).sort((a, b) => a.x - b.x);
                source = { nodeId: first.id, port: 'right' }; target = { nodeId: second.id, port: 'left' };
            }
            else
            {
                if (parents.length === 2 && !projected['board.connections'].some(connection => connection.kind === 'family-partner' && connection.familyId === family.id))
                {
                    if (draft.treeParentChoices?.get(relation.id) !== 'all')
                    { fail('Choose the parents to include on the board.', owner, relation.id); continue; }
                    const [first, second] = parents.map(nodeFor).sort((a, b) => a.x - b.x);
                    if (!board.diagram.families.some(item => item.id === family.id)) geneoReviewCopyRelationship(treeFamily, family);
                    projected['board.connections'].push({ id: draft.treeConnectionIds.get(`tree:${treeFamily.id}:partner`), kind: 'family-partner', familyId: family.id,
                        source: { nodeId: first.id, port: 'right' }, target: { nodeId: second.id, port: 'left' }, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
                }
                const types = ids.slice(0, -1).map(id => draft.transferTypes?.get(relation.id) || parentChildRelationshipType(treeFamily, id, ids.at(-1)));
                if (projected['board.families'].some(other => other.id !== family.id && other.children.some(child => child.personId === relation.ids.at(-1))
                    && other.partnerIds.some(parent => parents.includes(parent))))
                { fail('A parent link already exists on the board. Review it separately instead of replacing its family.', relation.ids.at(-1), relation.id); continue; }
                const childId = relation.ids.at(-1);
                if (!family.children.some(child => child.personId === childId))
                    family.children.push({ personId: childId, parentageType: geneoBoardParentageValue(types[0]),
                        parentChildTypes: Object.fromEntries(parents.map((parent, index) =>
                            [parent, geneoBoardParentageValue(types[index])])) });
                source = parents.length === 2 ? { familyId: family.id, port: 'bottom' } : { nodeId: nodeFor(parents[0]).id, port: 'bottom' };
                target = { nodeId: nodeFor(relation.ids.at(-1)).id, port: 'top' };
            }
            if (!projected['board.connections'].some(connection => connection.kind === (relation.type === 'partner' ? 'family-partner' : 'family-child') && connection.familyId === family.id && (relation.type === 'partner' || connection.target.nodeId === target.nodeId)))
                projected['board.connections'].push({ id: draft.treeConnectionIds.get(relation.id), kind: relation.type === 'partner' ? 'family-partner' : 'family-child',
                    familyId: family.id, source, target, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
            const representedChild = draft.people.some(person => person.id === relation.ids.at(-1));
            operation(representedChild ? relation.ids.at(-1) : owner, 'relationship', 'Family connections', { relationId: relation.id, ids: relation.ids, source: 'tree', clears });
            continue;
        }
        const source = draft.diagram.families.find(family => family.id === relation.familyId);
        const parentIds = relation.type === 'child' ? ids.slice(0, -1) : ids;
        const sameParents = family => geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parentIds].sort());
        const exactFamilies = relation.type === 'sibling' || !ids.every(Boolean) ? [] : projected.families.filter(family => family.projectId === draft.projectId && sameParents(family));
        const connectedFamilies = relation.type === 'child' && ids.every(Boolean)
            ? projected.families.filter(family => family.projectId === draft.projectId && (family.childIds || []).includes(ids.at(-1))
                && parentIds.every(id => geneoReviewFamilyParents(family).includes(id))) : exactFamilies;
        const exactCandidates = connectedFamilies.length ? connectedFamilies : exactFamilies;
        const selectedFamily = exactCandidates.find(family => family.id === draft.treeFamilyChoices?.get(relation.id));
        if (exactCandidates.length > 1 && !selectedFamily && relation.type === 'child')
        {
            const message = 'Choose the parent family to update.';
            result.statuses.set(relation.id, message);
            if (decision || draft.relationshipFields.has(relation.id)) fail(message, relation.ids.at(-1), relation.id);
            continue;
        }
        if (exactCandidates.length > 1 && !selectedFamily)
        {
            const message = 'More than one Family Tree family matches these people. Review the families in Family Tree.';
            result.relationshipFields.set(relation.id, []);
            result.statuses.set(relation.id, message);
            if (decision || draft.relationshipFields.has(relation.id)) fail(message, relation.ids.at(-1), relation.id);
            continue;
        }
        let target = selectedFamily || exactCandidates[0] || null;
        let ambiguousFamily = false;
        if (!target && relation.type === 'child')
        {
            const candidates = projected.families.filter(family => family.projectId === draft.projectId && (family.childIds || []).includes(ids.at(-1))
                && parentIds.every(id => geneoReviewFamilyParents(family).includes(id)));
            target = candidates.length === 1 ? candidates[0] : candidates.find(family => family.id === draft.treeFamilyChoices?.get(relation.id)) || null;
            ambiguousFamily = candidates.length > 1 && !target;
        }
        const complete = ids.every(Boolean);
        const connectionExists = target && (relation.type !== 'child' || (target.childIds || []).includes(ids.at(-1)));
        const storedTreeFamily = target && sampleData.families.find(family => family.id === target.id);
        if (complete && source && connectionExists && storedTreeFamily)
        {
            const fields = geneoReviewRelationshipFields(relation, source, storedTreeFamily, ids);
            result.relationshipFields.set(relation.id, fields);
            const decisions = draft.relationshipFields.get(relation.id) || new Map();
            result.statuses.set(relation.id, fields.length ? 'Relationship differs' : 'Same relationship');
            if (!decisions.size) continue;
            read('board.families', source.id);
            read('families', target.id);
            for (const id of relation.ids) { read('board.people', id); read('people', result.mapping.get(id)); }
            const boardFamily = projected['board.families'].find(family => family.id === source.id);
            for (const field of fields)
            {
                const direction = decisions.get(field.key);
                if (!direction) continue;
                if (!['board', 'tree'].includes(direction) || !field.write || field[direction + 'Blocked'])
                {
                    fail('This relationship field cannot be copied independently.', relation.ids.at(-1), relation.id);
                    continue;
                }
                const value = field[direction];
                if (direction === 'board') target = writableRecord('families', target);
                const destination = direction === 'board' ? target : boardFamily;
                field.write(destination, value, direction);
                if (direction === 'board') fieldFamilies.set(target.id, relation);
                if (field.label === 'Date') relationshipDateChecks.set(destination, relation);
                operation(relation.ids.at(-1), 'relationshipField', field.label, { relationId: relation.id,
                    ids: relation.ids, source: direction, context: field.context, displayLabel: field.displayLabel, value: field[direction + 'Text'],
                    clear: field.clear ? field.clear(value) : !value });
            }
            continue;
        }
        const matches = relation.type === 'sibling' && complete && geneoReviewBoardSiblings(projected.families.filter(family => family.projectId === draft.projectId).map(family => ({
            partnerIds: geneoReviewFamilyParents(family), children: (family.childIds || []).map(personId => ({ personId }))
        })), ids);
        result.statuses.set(relation.id, matches ? 'Same relationship' : !complete ? 'Resolve identities first' : 'Not connected in Tree');
        if (!decision || matches) continue;
        if (ambiguousFamily) { fail('Choose the parent family to update.', relation.ids.at(-1), relation.id); continue; }
        if (!complete) { fail('Choose a Family Tree record for each person in this relationship.', relation.ids.at(-1), relation.id); continue; }
        if (decision !== 'board' || connectionExists)
        { fail('The selected relationship choice is unavailable.', relation.ids.at(-1), relation.id); continue; }
        for (const id of relation.ids) { read('board.people', id); read('people', result.mapping.get(id)); }
        if (source) read('board.families', source.id);
        if (target) read('families', target.id);
        if (relation.type === 'sibling')
        {
            const [familyId, onlyParent = ''] = (draft.siblingFamilies.get(relation.id) || '').split('::');
            const parentFamily = projected.families.find(family => family.id === familyId && family.projectId === draft.projectId);
            target = parentFamily;
            if (!target || !(target.childIds || []).some(id => ids.includes(id)))
            { fail('Choose the recorded parent family for these siblings.', relation.ids.at(-1), relation.id); continue; }
            read('families', target.id);
            if (decision !== 'board') { fail('Choose the board relationship to add this sibling.', relation.ids.at(-1), relation.id); continue; }
            if (onlyParent)
            {
                if (!geneoReviewFamilyParents(parentFamily).includes(onlyParent))
                { fail('Choose the recorded parent family for these siblings.', relation.ids.at(-1), relation.id); continue; }
                target = projected.families.find(family => family.projectId === draft.projectId
                    && geneoReviewEqual(geneoReviewFamilyParents(family), [onlyParent]));
                if (!target)
                {
                    target = geneoReviewNewFamily(draft.siblingFamilyIds.get(relation.ids.at(-1)), draft.projectId, [onlyParent]);
                    appendRecord('families', target);
                }
                else read('families', target.id);
                target = writableRecord('families', target);
                for (const childId of ids.filter(id => (parentFamily.childIds || []).includes(id)))
                {
                    if ((target.childIds || []).includes(childId)) continue;
                    target.childIds.push(childId);

                    target.parentChildTypes = target.parentChildTypes || {};
                    target.parentChildTypes[`${onlyParent}|${childId}`] = parentChildRelationshipType(parentFamily, onlyParent, childId);
                }
                touchedFamilies.add(target.id);
            }
            const other = ids.find(id => !(target.childIds || []).includes(id));
            if (other)
            {
                const selectedParents = geneoReviewFamilyParents(target);
                if (!selectedParents.length) { fail('The selected family has no recorded parents.', relation.ids.at(-1), relation.id); continue; }
                target = writableRecord('families', target);
                target.childIds = [...new Set([...(target.childIds || []), other])];

                target.parentChildTypes = target.parentChildTypes || {};
                const connection = draft.diagram.connections.find(item => item.id === relation.id);
                const type = draft.transferTypes?.get(relation.id) || draft.parentTypes.get(relation.id) || PARENT_CHILD_RELATIONSHIP_TYPES.find(item => item.toLowerCase() === String(connection?.parentageType || '').toLowerCase());
                if (!type) { fail('The recorded parentage type is unavailable.', relation.ids.at(-1), relation.id); continue; }
                for (const parent of selectedParents) target.parentChildTypes[`${parent}|${other}`] = type;
                touchedFamilies.add(target.id);
            }
        }
        else if (decision === 'board')
        {
            if (!target)
            {
                const key = relation.type === 'child' ? JSON.stringify([source.id, relation.ids[0]]) : source.id;
                const id = draft.familyIds.get(key);
                target = projected.families.find(family => family.id === id);
                if (!target)
                {
                    target = geneoReviewNewFamily(id, draft.projectId, parentIds);
                    appendRecord('families', target);
                }
            }
            target = writableRecord('families', target);
            if (relation.type === 'partner')
            {
                const type = source.relationshipType || 'Unknown relationship';
                const start = partnerRelationshipStartEvent(source, type);
                const end = partnerRelationshipEndEvent(source, type);
                if (end && !partnerRelationshipDateOrderIsValid(start?.date, end.date))
                    fail('The relationship end date must be after or equal to the start date.', relation.ids.at(-1), relation.id);
                geneoReviewCopyRelationship(source, target);
                geneoReviewApplyTransferType(draft, relation, target);
            }
            else
            {
                const childId = ids.at(-1);
                target.childIds = [...new Set([...(target.childIds || []), childId])];

                target.parentChildTypes = target.parentChildTypes || {};
                const child = source.children.find(item => item.personId === relation.ids.at(-1));
                parentIds.forEach((parentId, index) =>
                {
                    const type = draft.transferTypes?.get(relation.id) || draft.parentTypes.get(relation.id) || geneoReviewParentType(source, child, relation.ids[index]);
                    if (!type) fail('The recorded parentage type is unavailable.', relation.ids.at(-1), relation.id);
                    else target.parentChildTypes[`${parentId}|${childId}`] = type;
                });
            }
            touchedFamilies.add(target.id);
        }
        else { fail('The selected relationship choice is unavailable.'); continue; }
        operation(relation.ids.at(-1), 'relationship', 'Family connections', { relationId: relation.id, ids: relation.ids, source: decision, clears });
    }
    for (const [id, choices] of draft.relationshipFields)
    {
        const fields = result.relationshipFields.get(id) || [];
        if ([...choices.keys()].some(key => !fields.some(field => field.key === key)))
        {
            const relation = result.relations.find(item => item.id === id);
            fail('A relationship field changed. Clear its selection and review the latest values.', relation?.ids.at(-1) || draft.anchorId, id);
        }
    }
    for (const [family, relation] of relationshipDateChecks)
    {
        const start = partnerRelationshipStartEvent(family);
        const end = partnerRelationshipEndEvent(family);
        if (end && !partnerRelationshipDateOrderIsValid(start?.date, end.date))
            fail('The relationship end date must be after or equal to the start date.', relation.ids.at(-1), relation.id);
    }
    const importedFamilies = new Set(result.relations.filter(relation => relation.origin === 'tree'
        && relation.type === 'child' && draft.relationChoices.get(relation.id) === 'tree').map(relation => relation.treeFamilyId));
    for (const id of importedFamilies)
    {
        const family = projected.families.find(item => item.id === id);
        if (family) geneoReviewCoalesceBoardParents(draft, projected, result.mapping, family, read);
    }
    // Validate the projected ancestry, including existing links, without invoking live mutators.
    const ancestry = new Map();
    for (const family of touchedFamilies.size ? projected.families.filter(item => item.projectId === draft.projectId) : [])
    {
        for (const child of family.childIds || [])
        {
            if (!ancestry.has(child)) ancestry.set(child, new Set());
            for (const parent of geneoReviewFamilyParents(family)) ancestry.get(child).add(parent);
        }
    }
    if (touchedFamilies.size && projectParentCycle(
        new Map(projected.people.filter(person => person.projectId === draft.projectId).map(person => [person.id, person])),
        projected.families.filter(family => family.projectId === draft.projectId),
        geneoReviewFamilyParents, family => family.childIds
    )) fail('This connection would create a relationship loop.');
    const boardAncestors = new Map(projected['board.people'].map(person => [person.id, new Set()]));
    for (const family of projected['board.families'])
        for (const child of family.children)
            for (const parent of family.partnerIds) boardAncestors.get(child.personId)?.add(parent);
    if (result.operations.some(item => item.type === 'relationship' && item.source === 'tree')
        && projectParentCycle(boardAncestors, projected['board.families'],
            family => family.partnerIds, family => family.children.map(child => child.personId)))
        fail('This connection would create a relationship loop.');
    const hasAncestor = (graph, id, ancestor, seen = new Set()) =>
    {
        if (seen.has(id)) return false;
        seen.add(id);
        return [...(graph.get(id) || [])].some(parent => parent === ancestor || hasAncestor(graph, parent, ancestor, seen));
    };
    for (const family of projected.families.filter(item => touchedFamilies.has(item.id)))
    {
        const [a, b] = geneoReviewFamilyParents(family);
        if (a && b && (hasAncestor(ancestry, a, b) || hasAncestor(ancestry, b, a))) fail('Direct ancestors cannot be partners.');
    }
    for (const relation of result.relations.filter(item => item.origin === 'tree' && ['partner', 'sibling'].includes(item.type) && draft.relationChoices.get(item.id) === 'tree'))
    {
        const [a, b] = relation.ids;
        if (hasAncestor(boardAncestors, a, b) || hasAncestor(boardAncestors, b, a)) fail(relation.type === 'partner' ? 'Direct ancestors cannot be partners.' : 'Direct ancestors cannot be siblings.');
    }
    for (const family of projected.families.filter(item => touchedFamilies.has(item.id) || fieldFamilies.has(item.id)))
    {
        for (const id of [...geneoReviewFamilyParents(family), ...(family.childIds || [])])
        {
            const person = projected.people.find(item => item.id === id && !item.deleted && item.projectId === draft.projectId);
            if (!person) fail('Choose an available person in this project.');
            if (touchedFamilies.has(family.id)) touchedPeople.add(id);
        }
        for (const child of family.childIds || [])
        {
            const biological = new Set(projected.families.filter(item => item.projectId === draft.projectId && (item.childIds || []).includes(child))
                .flatMap(item => geneoReviewFamilyParents(item).filter(parent => parentChildRelationshipType(item, parent, child) === 'Biological')));
            const genders = [...biological].map(id => projected.people.find(person => person.id === id)?.gender);
            if (biological.size > 2 || genders.filter(gender => gender === 'male').length > 1 || genders.filter(gender => gender === 'female').length > 1)
                fail('The biological parents conflict with an existing parent family. Review the parentage type.');
        }
    }
    const affectedEvent = event => touchedFamilies.has(event.familyId) || (!fieldFamilies.has(event.familyId)
        && [...(event.personIds || []), ...(event.relatedPersonIds || [])].some(id => touchedPeople.has(id)));
    if (touchedPeople.size || touchedFamilies.size)
    {
        const rebuilt = buildSampleEvents({ people: structuredClone(projected.people), families: structuredClone(projected.families), places: sampleData.places });
        projected.events = [...sampleData.events.filter(event => !affectedEvent(event)), ...rebuilt.filter(affectedEvent)];
        const eventProjects = new Map(projected.events.map(event => [event.id, event.projectId]));
        const removed = new Set(sampleData.events.filter(event => affectedEvent(event) && !eventProjects.has(event.id)).map(event => event.id));
        projected.archiveFiles = projectEventReferences(sampleData.archiveFiles, eventProjects);
        projected.notes = projectEventReferences(sampleData.notes, eventProjects);
        projected.sourceLinks = (sampleData.sourceLinks || []).filter(link => !(link.targetType === 'event' && removed.has(link.targetId)));
    }
    if (fieldFamilies.size)
    {
        const build = (people, families) => buildSampleEvents({ people: structuredClone(people), families: structuredClone(families), places: sampleData.places });
        const before = build(sampleData.people, sampleData.families);
        const after = build(projected.people, projected.families);
        projected.events ||= [...sampleData.events];
        for (const [familyId, relation] of fieldFamilies)
        {
            const oldEvents = before.filter(event => event.familyId === familyId);
            const newEvents = after.filter(event => event.familyId === familyId);
            if (oldEvents.some(event => !newEvents.some(item => item.id === event.id)))
            {
                fail('This relationship field cannot be copied independently.', relation.ids.at(-1), relation.id);
                continue;
            }
            for (const event of newEvents)
                if (!oldEvents.some(item => item.id === event.id) && !projected.events.some(item => item.id === event.id)) projected.events.push(event);
            projected.events = projected.events.map(event =>
            {
                if (event.familyId !== familyId) return event;
                const oldEvent = oldEvents.find(item => item.id === event.id);
                const newEvent = newEvents.find(item => item.id === event.id);
                if (!oldEvent || !newEvent) return event;
                const updated = { ...event };
                for (const key of new Set([...Object.keys(oldEvent), ...Object.keys(newEvent)]))
                    if (!geneoReviewEqual(oldEvent[key], newEvent[key])) updated[key] = newEvent[key];
                return updated;
            });
        }
    }
    for (const [key, after] of Object.entries(projected))
    {
        const before = geneoReviewCollection(key, board) || [];
        const changed = key === 'people' ? touchedPeople
            : key === 'families' ? new Set([...touchedFamilies, ...fieldFamilies.keys()]) : null;
        if (changed && !changed.size) continue;
        const byId = records =>
        {
            const index = new Map();
            for (const record of records) if ((!changed || changed.has(record.id)) && !index.has(record.id)) index.set(record.id, record);
            return index;
        };
        const previous = byId(before);
        const next = byId(after);
        const ids = new Set([...previous.keys(), ...next.keys()]);
        for (const id of ids)
        {
            const left = previous.get(id) || null;
            const right = next.get(id) || null;
            if (geneoReviewEqual(left, right)) continue;
            read(key, id);
            result.patches.push({ key, id, before: structuredClone(left), after: structuredClone(right) });
        }
    }
    result.error = result.errors[0]?.message || '';
    return result;
}

function geneoReviewPatchesSafe(board, patches, expected = 'before')
{
    return patches.every(patch => geneoReviewEqual(geneoReviewCollection(patch.key, board)?.find(item => item.id === patch.id) || null, patch[expected]));
}

function geneoReviewReplaceRecord(record, value)
{
    for (const key of Object.keys(record)) if (!(key in value)) delete record[key];
    Object.assign(record, structuredClone(value));
}

function geneoReviewWritePatches(board, patches, side, rollback)
{
    for (const patch of patches)
    {
        const collection = geneoReviewCollection(patch.key, board);
        const index = collection.findIndex(item => item.id === patch.id);
        const value = patch[side];
        if (!value && index >= 0)
        {
            const existing = collection[index];
            collection.splice(index, 1);
            if (rollback) rollback.push(() => collection.splice(index, 0, existing));
        }
        else if (value && index < 0)
        {
            const position = collection.length;
            collection.push(structuredClone(value));
            if (rollback) rollback.push(() => collection.splice(position, 1));
        }
        else if (value)
        {
            const existing = collection[index];
            if (rollback) rollback.push(() => geneoReviewReplaceRecord(existing, patch.before));
            geneoReviewReplaceRecord(existing, value);
        }
    }
}

function geneoReviewHistoryCanRestore(entry)
{
    const board = selectedGeneographBoard();
    if (!board || board.id !== entry.boardId || !geneoReviewPatchesSafe(board, entry.patches, entry.side === 'before' ? 'after' : 'before')) return false;
    const deleting = entry.patches.filter(patch => !patch[entry.side]);
    for (const patch of deleting)
    {
        const allowed = new Set(entry.patches.map(item => `${item.key}:${item.id}`));
        for (const key of ['people', 'families', 'events', 'archiveFiles', 'sourceLinks', 'media', 'notes', 'places', 'sources', 'board.people', 'board.families', 'board.connections', 'board.nodes'])
        {
            for (const record of geneoReviewCollection(key, board) || [])
                if (!allowed.has(`${key}:${record.id}`) && JSON.stringify(record).includes(JSON.stringify(patch.id))) return false;
        }
        if (patch.key === 'people' && sampleData.placeSavedFilters?.some(filter =>
            filter.projectId === board.projectId && filter.filters?.personId === patch.id)) return false;
        if (patch.key === 'people' && sampleData.boards?.some(other => other.id !== board.id && other.diagram?.people.some(person => person.treePersonId === patch.id))) return false;
        if (patch.key === 'people' && board.diagram.people.some(person => person.treePersonId === patch.id && !allowed.has(`board.people:${person.id}`))) return false;
    }
    return true;
}

function geneoReviewRestoreHistory(entry)
{
    if (!geneoReviewHistoryCanRestore(entry)) return false;
    const board = selectedGeneographBoard();
    geneoReviewWritePatches(board, entry.patches, entry.side);
    touchGeneographBoard(board, geneoReviewMutationDomains(entry.patches));
    return true;
}

function geneoReviewMutationDomains(patches)
{
    const changes = new Map();
    const domains = { people: 'people', families: 'families', events: 'events',
        archiveFiles: 'archive', notes: 'notes', sourceLinks: 'sources' };
    for (const patch of patches)
    {
        if (patch.key.startsWith('board.')) continue;
        const domain = domains[patch.key];
        for (const record of [patch.before, patch.after])
            if (record) recordProjectMutation(changes, domain ? record.projectId : undefined, domain || 'boards');
    }
    return changes;
}

function geneoTreeImportCommit()
{
    if (typeof appPerf !== 'undefined' && appPerf.enabled('Geneograph'))
        return appPerf.run('Geneograph', 'mutation', geneoTreeImportCommitBody, 'syncApply');
    return geneoTreeImportCommitBody();
}

function geneoTreeImportCommitBody()
{
    const draft = geneoTreeImportDraft;
    if (!draft) return false;
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    const prepare = () => geneoTreeImportPreview(draft);
    const plan = trace ? appPerf.measure(trace, 'projection', prepare) : prepare();
    if (plan.error) { draft.error = plan.error; geneoTreeImportRender(); return false; }
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    if (!geneoReviewPatchesSafe(board, plan.patches)) return false;
    const modifiedAt = board.modifiedAt;
    const history = { ...geneoHistoryRuntime, undo: [...geneoHistoryRuntime.undo], redo: [...geneoHistoryRuntime.redo] };
    const rollback = [];
    try
    {
        const write = () => geneoReviewWritePatches(board, plan.patches, 'after', rollback);
        if (trace) appPerf.measure(trace, 'evidence', write);
        else write();
        if (plan.patches.length)
            geneoPushHistorySnapshot(JSON.stringify({ geneoReviewHistory: true, boardId: board.id, side: 'before', patches: plan.patches }));
        touchGeneographBoard(board, geneoReviewMutationDomains(plan.patches));
    }
    catch (error)
    {
        for (const restore of rollback.reverse()) restore();
        geneoHistoryRuntime = history;
        board.modifiedAt = modifiedAt;
        draft.error = t('No changes were applied. Review your choices and try again.');
        geneoTreeImportRender();
        return false;
    }
    geneoTreeImportDraft = null;
    closeModal();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    showToast('Reviewed changes applied.');
    return true;
}
