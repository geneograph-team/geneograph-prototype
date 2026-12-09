function centralFamilyRecords()
{
    return sampleData.families;
}

function familyPartnerAId(family)
{
    return family?.partnerAId || '';
}

function familyPartnerBId(family)
{
    return family?.partnerBId || '';
}

function familyPartnerRole(family, personId, { explicitOnly = false, lookupPerson } = {})
{
    if (!family || !personId) return '';
    const partnerA = familyPartnerAId(family);
    const partnerB = familyPartnerBId(family);
    const hint = partnerA === personId
        ? family.partnerARoleHint || ''
        : partnerB === personId
            ? family.partnerBRoleHint || ''
            : '';
    if (hint === 'HUSB') return 'father';
    if (hint === 'WIFE') return 'mother';
    if (explicitOnly) return '';
    const gender = String((lookupPerson || getPerson)(personId)?.gender || '').toLowerCase();
    if (gender === 'male') return 'father';
    if (gender === 'female') return 'mother';
    return '';
}

function familyFatherId(family, options)
{
    const ids = [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
    return ids.find(id => familyPartnerRole(family, id, options) === 'father') || '';
}

function familyMotherId(family, options)
{
    const ids = [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
    return ids.find(id => familyPartnerRole(family, id, options) === 'mother') || '';
}

function normalizedFamilyPair(family, options)
{
    const rawA = familyPartnerAId(family);
    const rawB = familyPartnerBId(family);
    let fatherId = familyFatherId(family, options);
    let motherId = familyMotherId(family, options);
    const ids = [rawA, rawB].filter(Boolean);

    // The layout has two slots. Keep both recorded parents even when their
    // roles are identical or unspecified.
    const unplaced = ids.filter(id => id !== fatherId && id !== motherId);
    if (!fatherId) fatherId = unplaced.shift();
    if (!motherId) motherId = unplaced.shift();

    return { fatherId: fatherId || '', motherId: motherId || '' };
}

function familyIncludesPerson(family, personId)
{
    return familyPartnerAId(family) === personId || familyPartnerBId(family) === personId;
}

function familyPartnerId(family, personId)
{
    return familyPartnerAId(family) === personId ? familyPartnerBId(family) : familyPartnerAId(family);
}

const PARENT_CHILD_RELATIONSHIP_TYPES = Object.freeze([
    'Biological',
    'Adoptive',
    'Step',
    'Foster',
    'Guardian',
    'Unknown parentage'
]);

function normalizeParentChildRelationshipType(
    value
)
{
    const normalized = String(value || '').trim();

    return PARENT_CHILD_RELATIONSHIP_TYPES.includes(
        normalized
    )
        ? normalized
        : 'Unknown parentage';
}

function sanitizeParentChildTypes(types)
{
    if (
        !types
        || typeof types !== 'object'
        || Array.isArray(types)
    )
    {
        return {};
    }

    return Object.fromEntries(
        Object.entries(types)
            .filter(([key]) => Boolean(key))
            .map(([key, value]) => [
                key,
                normalizeParentChildRelationshipType(value)
            ])
    );
}

function uniquePeopleById(people)
{
    const seen = new Set();

    return people.filter(person =>
    {
        if (!person?.id || seen.has(person.id))
        {
            return false;
        }

        seen.add(person.id);
        return true;
    });
}

function getParents(personId, index)
{
    const lookupPerson = index?.lookupPerson || getPerson;
    const families = index ? index.parentFamilies(personId) : centralFamilyRecords().filter(family =>
        (family.childIds || []).includes(personId));
    const parents = families
        .flatMap(family =>
            [
                familyPartnerAId(family),
                familyPartnerBId(family)
            ]
                .filter(Boolean)
                .map(parentId =>
                {
                    const parent = lookupPerson(parentId);

                    if (!parent) return null;

                    return {
                        ...parent,
                        parentRole:
                  familyPartnerRole(family, parentId, { lookupPerson })
                  || 'parent'
                    };
                })
        )
        .filter(Boolean);

    return uniquePeopleById(parents);
}

function getChildren(personId, index)
{
    const lookupPerson = index?.lookupPerson || getPerson;
    const families = index ? index.partnerFamilies(personId) : centralFamilyRecords().filter(family =>
        familyIncludesPerson(family, personId));
    const childIds = new Set(families.flatMap(family => family.childIds || []));

    return [...childIds]
        .map(childId => lookupPerson(childId))
        .filter(Boolean);
}

function isFamilyRelationship(rel)
{
    return rel?.type === 'family';
}

function relationshipPartnerAId(rel)
{
    return rel?.partnerAId || '';
}

function relationshipPartnerBId(rel)
{
    return rel?.partnerBId || '';
}

function getPartnerRelationships(personId, index)
{
    const id = String(personId || '');
    const lookupPerson = index?.lookupPerson || getPerson;
    const families = index ? index.partnerFamilies(id) : centralFamilyRecords();

    return families
        .filter(family =>
        {
            if (!familyIncludesPerson(family, id)) return false;

            const partnerId = familyPartnerId(family, id);
            return Boolean(partnerId && lookupPerson(partnerId));
        });
}

function getRelationshipPartnerId(rel, personId)
{
    return relationshipPartnerAId(rel) === personId ? relationshipPartnerBId(rel) : relationshipPartnerAId(rel);
}

function getRelationshipPartner(rel, personId)
{
    return getPerson(getRelationshipPartnerId(rel, personId));
}

// Kinship: who each person is to one reference person, computed from family links.
// The engine returns structured descriptors; formatKinshipLabel() words them through
// the catalog, so no English text is stored.

// Parent-child types that carry blood kinship, ranked for path choice.
const KINSHIP_LINEAGE_RANK = Object.freeze({ biological: 0, adoptive: 1, foster: 2 });
const KINSHIP_LINEAGES = Object.freeze(['biological', 'adoptive', 'foster']);
const KINSHIP_MAX_COUSIN = 8;

function kinshipGender(value)
{
    const gender = String(value || '').toLowerCase();
    return gender === 'male' || gender === 'female' ? gender : 'neutral';
}

function kinshipLinkLineage(family, parentId, childId)
{
    const type = normalizeParentChildRelationshipType(family?.parentChildTypes?.[`${parentId}|${childId}`]);
    return { Adoptive: 'adoptive', Foster: 'foster', Step: 'step', Guardian: 'guardian' }[type] || 'biological';
}

function kinshipPartnerStatus(family)
{
    const type = familyRelationshipType(family);
    if (String(family?.relationshipStatus || '').trim().toLowerCase() === 'ended'
        || ['Former partner', 'Separated', 'Divorced', 'Annulled'].includes(type)) return 'former';
    return type === 'Married' ? 'spouse' : 'partner';
}

// Each person's parents (with family role and lineage), children and partners.
function buildPersonRelationshipGraph(
    projectId, projectPeople = getPeople(projectId), families = centralFamilyRecords(), lookupPerson = getPerson
)
{
    const graph = new Map(projectPeople.filter(person => person?.id && !person.deleted)
        .map(person => [person.id, { parents: [], children: [], partners: [] }]));
    const seen = new Set();
    const add = (list, fromId, entry) =>
    {
        const key = `${list}|${fromId}|${entry.id}`;
        if (fromId === entry.id || !graph.has(fromId) || !graph.has(entry.id) || seen.has(key)) return;
        seen.add(key);
        graph.get(fromId)[list].push(entry);
    };
    for (const family of families)
    {
        if (!family || family.relationshipStatus === 'deleted'
            || (projectId && family.projectId && family.projectId !== projectId)) continue;
        const partnerA = familyPartnerAId(family);
        const partnerB = familyPartnerBId(family);
        if (partnerA && partnerB)
        {
            const status = kinshipPartnerStatus(family);
            add('partners', partnerA, { id: partnerB, status });
            add('partners', partnerB, { id: partnerA, status });
        }
        for (const childId of new Set(family.childIds || []))
            for (const parentId of [partnerA, partnerB].filter(Boolean))
            {
                const lineage = kinshipLinkLineage(family, parentId, childId);
                add('parents', childId, { id: parentId, lineage,
                    role: familyPartnerRole(family, parentId, { lookupPerson }) || 'parent' });
                add('children', parentId, { id: childId, lineage });
            }
    }
    return graph;
}

const kinshipBloodLinks = links => links.filter(link => link.lineage in KINSHIP_LINEAGE_RANK);

// Blood routes from the reference: generations up to the nearest common ancestor and
// down from it. Fewer generations win, then biological over adoptive over foster;
// equal routes keep graph order, so the choice is the same every time.
function kinshipBloodRoutes(graph, referenceId)
{
    const best = new Map();
    const expanded = new Set();
    const buckets = [];
    const push = route => (buckets[(route.up + route.down) * 3 + route.rank] ||= []).push(route);
    push({ id: referenceId, up: 0, down: 0, rank: 0, side: '' });
    for (let key = 0; key < buckets.length; key++)
    {
        for (const route of buckets[key] || [])
        {
            const state = `${route.down ? 'd' : 'u'}|${route.id}`;
            if (expanded.has(state)) continue;
            expanded.add(state);
            if (!best.has(route.id)) best.set(route.id, route);
            const node = graph.get(route.id);
            if (!route.down)
                for (const link of kinshipBloodLinks(node.parents))
                    push({ id: link.id, up: route.up + 1, down: 0,
                        rank: Math.max(route.rank, KINSHIP_LINEAGE_RANK[link.lineage]),
                        side: route.up ? route.side : link.role });
            for (const link of kinshipBloodLinks(node.children))
                push({ id: link.id, up: route.up, down: route.down + 1,
                    rank: Math.max(route.rank, KINSHIP_LINEAGE_RANK[link.lineage]), side: route.side });
        }
    }
    return best;
}

// Nearest ancestors of one person through blood links: id -> generations up.
function kinshipAncestors(graph, personId)
{
    const ancestors = new Map();
    let generation = [personId];
    for (let up = 1; generation.length; up++)
    {
        const next = [];
        for (const id of generation)
            for (const link of kinshipBloodLinks(graph.get(id).parents))
                if (link.id !== personId && !ancestors.has(link.id))
                {
                    ancestors.set(link.id, up);
                    next.push(link.id);
                }
        generation = next;
    }
    return ancestors;
}

function kinshipSiblingKind(graph, referenceId, personId)
{
    const parents = id => new Map(kinshipBloodLinks(graph.get(id).parents).map(link => [link.id, link.role]));
    const mine = parents(referenceId);
    const theirs = parents(personId);
    const shared = [...mine.keys()].filter(id => theirs.has(id));
    return shared.length === 1 && (mine.size > 1 || theirs.size > 1)
        ? { half: 'half', halfVia: mine.get(shared[0]) }
        : { half: 'full', halfVia: '' };
}

// Who everyone connected to the reference person is to them. Partners come first, then
// blood (closest route), in-law, step and distant; people with no connection are absent.
// Each descriptor's closeness orders the People list Relationship sort.
function buildPersonRelationshipMap(referenceId, graph, lookupPerson = getPerson)
{
    const result = new Map();
    if (!graph.has(referenceId)) return result;
    const genderOf = id => kinshipGender(lookupPerson(id)?.gender);
    const referenceGender = genderOf(referenceId);
    const set = (id, fields) =>
    {
        if (result.get(id)?.closeness <= fields.closeness) return;
        const descriptor = { gender: genderOf(id), referenceGender, ...fields };
        descriptor.key = JSON.stringify(descriptor);
        result.set(id, Object.freeze(descriptor));
    };
    const node = graph.get(referenceId);

    const blood = kinshipBloodRoutes(graph, referenceId);
    for (const [id, route] of blood)
    {
        if (id === referenceId)
        {
            set(id, { kind: 'self', closeness: 0 });
            continue;
        }
        const { up, down } = route;
        if (Math.min(up, down) - 1 > KINSHIP_MAX_COUSIN) continue;
        set(id, {
            kind: 'blood', up, down,
            side: { father: 'paternal', mother: 'maternal' }[route.side] || '',
            lineage: KINSHIP_LINEAGES[route.rank],
            ...(up === 1 && down === 1 ? kinshipSiblingKind(graph, referenceId, id) : {}),
            closeness: 10 + (up + down) * 10 + up
        });
    }

    for (const partner of node.partners)
    {
        set(partner.id, { kind: 'partner', partnerStatus: partner.status, closeness: 1 });
        // The partner's ancestors and siblings.
        const via = { kind: 'inLaw', via: 'partnerRelative', partnerGender: genderOf(partner.id),
            partnerStatus: partner.status };
        const ancestors = kinshipAncestors(graph, partner.id);
        for (const [id, up] of ancestors) set(id, { ...via, up, down: 0, closeness: 1000 + up * 10 });
        for (const parent of kinshipBloodLinks(graph.get(partner.id).parents))
            for (const sibling of kinshipBloodLinks(graph.get(parent.id).children))
                if (sibling.id !== partner.id) set(sibling.id, { ...via, up: 1, down: 1, closeness: 1015 });
    }
    // Partners of children, siblings and grandchildren; parents of children's partners.
    for (const [id, route] of blood)
    {
        const closeness = { '0|1': 1005, '1|1': 1016, '0|2': 1025 }[`${route.up}|${route.down}`];
        if (!closeness) continue;
        for (const partner of graph.get(id).partners)
        {
            set(partner.id, { kind: 'inLaw', via: 'relativePartner', up: route.up, down: route.down,
                relativeGender: genderOf(id), partnerStatus: partner.status, closeness });
            if (route.up === 0 && route.down === 1)
                for (const parent of kinshipBloodLinks(graph.get(partner.id).parents))
                    set(parent.id, { kind: 'inLaw', via: 'coParent', closeness: 1030 });
        }
    }

    // Step and guardian links, partners of parents, children of partners, and their children.
    const stepParents = new Set();
    for (const link of node.parents)
        if (link.lineage === 'step' || link.lineage === 'guardian')
        {
            set(link.id, { kind: 'step', role: link.lineage === 'step' ? 'parent' : 'guardian', closeness: 2000 });
            if (link.lineage === 'step') stepParents.add(link.id);
        }
    for (const parent of kinshipBloodLinks(node.parents))
        for (const partner of graph.get(parent.id).partners)
            if (!(blood.get(partner.id)?.up === 1 && !blood.get(partner.id).down))
            {
                set(partner.id, { kind: 'step', role: 'parent', closeness: 2000 });
                stepParents.add(partner.id);
            }
    for (const link of node.children)
        if (link.lineage === 'step' || link.lineage === 'guardian')
            set(link.id, { kind: 'step', role: link.lineage === 'step' ? 'child' : 'ward', closeness: 2001 });
    for (const partner of node.partners)
        for (const child of graph.get(partner.id).children)
            set(child.id, { kind: 'step', role: 'child', closeness: 2001 });
    for (const stepParent of stepParents)
        for (const child of graph.get(stepParent).children)
            if (child.id !== referenceId) set(child.id, { kind: 'step', role: 'sibling', closeness: 2002 });

    // Anyone else reachable through any family link.
    const queue = [referenceId];
    const reached = new Set(queue);
    for (let index = 0; index < queue.length; index++)
    {
        const { parents, children, partners } = graph.get(queue[index]);
        for (const list of [parents, children, partners])
            for (const link of list)
                if (!reached.has(link.id))
                {
                    reached.add(link.id);
                    queue.push(link.id);
                }
    }
    for (const id of reached) set(id, { kind: 'distant', closeness: 9000 });
    return result;
}

const kinshipLabelCache = new Map();

// The descriptor's label in the current language, or in lng when given.
function formatKinshipLabel(descriptor, { lng } = {})
{
    if (!descriptor) return '';
    const language = lng || (typeof state === 'undefined' ? '' : state.language || '');
    const cacheKey = `${language}|${descriptor.key}`;
    if (!kinshipLabelCache.has(cacheKey))
    {
        const label = kinshipLabelText(descriptor, lng);
        kinshipLabelCache.set(cacheKey, label.charAt(0).toLocaleUpperCase(language || undefined) + label.slice(1));
    }
    return kinshipLabelCache.get(cacheKey);
}

// Wording comes from people:relationships.kinship. A ladder (ancestor, descendant, aunt
// or uncle, niece or nephew, removal) has words for its first four steps, then a counted
// pattern whose count is the step minus the ladder's offset, so each language can count
// its own way. Cousin patterns shift the degree word per language for the same reason.
function kinshipLabelText(descriptor, lng)
{
    const t = (key, values) => i18nT(`people:relationships.kinship.${key}`, lng ? { ...values, lng } : values);
    const embed = text => text.charAt(0).toLocaleLowerCase(lng || undefined) + text.slice(1);
    const gender = descriptor.gender;
    const ladder = (term, step) => step <= 4
        ? t(`${term}.${step}.${gender}`)
        : t(`${term}.n.${gender}`, { count: step - Number(t(`${term}.offset`)) });
    const { up, down } = descriptor;

    switch (descriptor.kind)
    {
        case 'self': return t('self');
        case 'distant': return t('distant');
        case 'partner': return t(`partner.${descriptor.partnerStatus}.${gender}`);
        case 'step': return t(`step.${descriptor.role}.${gender}`);
        case 'inLaw':
            if (descriptor.via === 'coParent') return t(`inLaw.coParent.${gender}`);
            if (descriptor.via === 'relativePartner')
                return up ? t(`inLaw.siblingPartner.${descriptor.relativeGender}.${gender}`)
                    : down === 1 ? t(`inLaw.childPartner.${gender}`)
                        : t(`inLaw.grandchildPartner.${descriptor.relativeGender}.${gender}`);
            if (down) return t(`inLaw.partnerSibling.${descriptor.partnerGender}.${gender}`);
            if (up === 1) return t(`inLaw.partnerParent.${descriptor.referenceGender}.${gender}`);
            return t(`inLaw.partnerRelative.${descriptor.partnerGender}`, { relative: embed(ladder('ancestor', up)) });
    }

    let label;
    const cousin = Math.min(up, down) - 1;
    const removed = Math.abs(up - down);
    if (!down) label = up === 2 && descriptor.side ? t(`grandparentSide.${descriptor.side}.${gender}`) : ladder('ancestor', up);
    else if (!up) label = ladder('descendant', down);
    else if (up === 1 && down === 1)
        label = descriptor.half === 'half'
            ? t(`sibling.half.${['father', 'mother'].includes(descriptor.halfVia) ? descriptor.halfVia : 'parent'}.${gender}`)
            : t(`sibling.full.${gender}`);
    else if (!cousin) label = up > down ? ladder('ancestorSibling', up - 1) : ladder('siblingDescendant', down - 1);
    else
    {
        const shape = !removed ? 'same' : up < down ? 'down' : removed === 1 ? 'up1' : 'upN';
        const degree = cousin + Number(t(`cousin.${shape}.shift`));
        label = t(`cousin.${shape}.${gender}`, {
            degree: degree <= 8 ? t(`degree.${gender}.${degree}`) : t(`degree.${gender}.n`, { count: degree }),
            gap: removed ? embed(ladder(`gap.${up < down ? 'down' : 'up'}`, removed)) : ''
        });
    }
    return descriptor.lineage === 'biological'
        ? label
        : t(`qualifier.${descriptor.lineage}.${gender}`, { label: embed(label) });
}

function familyRelationshipType(family)
{
    return family?.relationshipType || 'Unknown relationship';
}

function relationshipEventByTag(rel, tag)
{
    return (rel?.events || []).find(event => event.gedcomTag === tag) || null;
}

function createRelationshipEvent(tag, eventType, values = {})
{
    const date = normalizeGenealogyDateInput(values.date || {}, 'Exact date');
    return {
        id: values.id || `event-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        eventType,
        gedcomTag: tag,
        typeLabel: values.typeLabel || '',
        date,
        placeId: cleanDatePlaceId(values.placeId),
        placeText: values.placeText || '',
        address: values.address || '',
        confidence: values.confidence || ''
    };
}

function getSiblings(personId, index, parents = getParents(personId, index))
{
    const parentIds = parents.map(parent => parent.id);
    if (!parentIds.length) return [];
    const siblingIds = new Set();
    parentIds.forEach(parentId => getChildren(parentId, index).forEach(child =>
    {
        if (child.id !== personId) siblingIds.add(child.id);
    }));
    return Array.from(siblingIds).map(index?.lookupPerson || getPerson).filter(Boolean);
}

function getEventsForPerson(personId)
{
    return sampleData.events.filter(event => event.personIds?.includes(personId));
}


