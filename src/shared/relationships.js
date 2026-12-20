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
    return Boolean(personId) && (familyPartnerAId(family) === personId || familyPartnerBId(family) === personId);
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

// Routes from the reference over every family link. A route first counts the non-blood
// links it crosses (partners, step and guardian parent links), then generations, then
// lineage (biological over adoptive over foster); equal routes keep graph order, so the
// choice is the same every time. Within a segment a route climbs to the nearest common
// ancestor and then descends. Each crossing starts a new segment counted from the person
// reached (its anchor); from and hop keep the earlier segments for the chain.
function kinshipRoutes(graph, referenceId)
{
    const best = new Map();
    const expanded = new Set();
    const layers = [];
    const push = route => ((layers[route.links] ||= [])[route.generations * 3 + route.rank] ||= []).push(route);
    const segment = (id, links, generations, from, hop) =>
        ({ id, anchor: id, links, generations, up: 0, down: 0, rank: 0, side: '', from, hop });
    push(segment(referenceId, 0, 0, null, null));
    for (let links = 0; links < layers.length; links++)
        for (let key = 0; key < layers[links].length; key++)
            for (const route of layers[links][key] || [])
            {
                const state = `${route.down ? 'd' : 'u'}|${route.id}`;
                if (expanded.has(state)) continue;
                expanded.add(state);
                if (!best.has(route.id)) best.set(route.id, route);
                const node = graph.get(route.id);
                const step = (link, fields) => push({ ...route, id: link.id, generations: route.generations + 1,
                    rank: Math.max(route.rank, KINSHIP_LINEAGE_RANK[link.lineage]), ...fields });
                const cross = (id, hop) => push(segment(id, links + 1, route.generations, route, hop));
                if (!route.down)
                    for (const link of kinshipBloodLinks(node.parents))
                        step(link, { up: route.up + 1, side: route.up ? route.side : link.role });
                for (const link of kinshipBloodLinks(node.children)) step(link, { down: route.down + 1 });
                for (const partner of node.partners) cross(partner.id, { kind: 'partner', partnerStatus: partner.status });
                for (const link of node.parents)
                    if (!(link.lineage in KINSHIP_LINEAGE_RANK))
                        cross(link.id, { kind: 'step', role: link.lineage === 'step' ? 'parent' : 'guardian' });
                for (const link of node.children)
                    if (!(link.lineage in KINSHIP_LINEAGE_RANK))
                        cross(link.id, { kind: 'step', role: link.lineage === 'step' ? 'child' : 'ward' });
            }
    return best;
}

// A route's last blood segment, from its anchor to the person.
function kinshipBloodSegment(graph, route, genderOf)
{
    const { up, down } = route;
    return {
        kind: 'blood', up, down, gender: genderOf(route.id),
        side: { father: 'paternal', mother: 'maternal' }[route.side] || '',
        lineage: KINSHIP_LINEAGES[route.rank],
        ...(up === 1 && down === 1 ? kinshipSiblingKind(graph, route.anchor, route.id) : {})
    };
}

// A route as steps: blood segments and the partner or step links between them.
function kinshipChain(graph, route, genderOf)
{
    const steps = [];
    for (let item = route; item; item = item.from)
    {
        if (item.up || item.down) steps.unshift(kinshipBloodSegment(graph, item, genderOf));
        if (item.hop) steps.unshift({ ...item.hop, gender: genderOf(item.anchor) });
    }
    return steps;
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

// What one directly linked relative is to a person, as a descriptor worded like the People
// Relationship labels, but taken from the link itself so a Relationships list keeps each
// row's role: a parent or child by its parentage type (Adoptive father, Stepdaughter), a
// partner by the couple's status in that family, and a sibling by the parents the two
// share (Half-brother, Adoptive sister, Stepsister when they share no blood parent).
function kinshipLinkDescriptor(graph, personId, relation, relatedId, { family = null, lookupPerson = getPerson } = {})
{
    const node = graph.get(personId);
    if (!node || !graph.has(relatedId)) return null;
    const genderOf = id => kinshipGender(lookupPerson(id)?.gender);
    const describe = fields => kinshipDescriptor({ gender: genderOf(relatedId), referenceGender: genderOf(personId), ...fields });
    if (relation === 'partner')
        return describe({ kind: 'partner', partnerStatus: family ? kinshipPartnerStatus(family)
            : node.partners.find(link => link.id === relatedId)?.status || 'partner' });
    if (relation === 'parent' || relation === 'child')
    {
        const link = (relation === 'parent' ? node.parents : node.children).find(entry => entry.id === relatedId);
        if (!link) return null;
        if (!(link.lineage in KINSHIP_LINEAGE_RANK))
            return describe({ kind: 'step', role: link.lineage === 'step' ? relation : relation === 'parent' ? 'guardian' : 'ward' });
        return describe({ kind: 'blood', up: relation === 'parent' ? 1 : 0, down: relation === 'child' ? 1 : 0,
            side: '', lineage: link.lineage });
    }
    const bloodParents = id => new Map(kinshipBloodLinks(graph.get(id).parents).map(link => [link.id, link.lineage]));
    const theirs = bloodParents(relatedId);
    const ranks = [...bloodParents(personId)].filter(([id]) => theirs.has(id))
        .map(([id, lineage]) => Math.max(KINSHIP_LINEAGE_RANK[lineage], KINSHIP_LINEAGE_RANK[theirs.get(id)]));
    if (!ranks.length) return describe({ kind: 'step', role: 'sibling' });
    return describe({ kind: 'blood', up: 1, down: 1, side: '', lineage: KINSHIP_LINEAGES[Math.min(...ranks)],
        ...kinshipSiblingKind(graph, personId, relatedId) });
}

// Who everyone connected to the reference person is to them. Partners come first, then
// blood at any distance (closest route), named in-laws, step relations, and relatives by
// marriage with their link count and chain; people with no connection are absent.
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
        result.set(id, kinshipDescriptor({ gender: genderOf(id), referenceGender, ...fields }));
    };
    const node = graph.get(referenceId);

    const routes = kinshipRoutes(graph, referenceId);
    const blood = new Map([...routes].filter(([, route]) => !route.links));
    for (const [id, route] of blood)
    {
        if (id === referenceId)
        {
            set(id, { kind: 'self', closeness: 0 });
            continue;
        }
        set(id, { ...kinshipBloodSegment(graph, route, genderOf), closeness: 10 + (route.up + route.down) * 10 + route.up });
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

    // Anyone else, reached through partner, step or guardian links: fewest links first.
    for (const [id, route] of routes)
        if (route.links)
            set(id, { kind: 'marriage', links: route.links, chain: kinshipChain(graph, route, genderOf),
                closeness: 3000 + route.links * 1000 + Math.min(route.generations, 999) });
    return result;
}

// A frozen descriptor with its cache key, for formatKinshipLabel().
function kinshipDescriptor(fields)
{
    return Object.freeze({ ...fields, key: JSON.stringify(fields) });
}

// A line's relationship from its chain of blood segments and partner or step links,
// with the closeness buildPersonRelationshipMap gives the same relationship.
function kinshipChainDescriptor(chain, generations, gender, referenceGender)
{
    const base = { gender, referenceGender };
    const [first, second] = chain;
    const shape = chain.map(step => step.kind === 'blood' ? `${step.up}|${step.down}` : step.kind).join(',');
    const blood = first?.kind === 'blood' ? first : null;
    if (!chain.length) return kinshipDescriptor({ ...base, kind: 'self', closeness: 0 });
    if (chain.length === 1 && blood)
        return kinshipDescriptor({ ...base, ...first, closeness: 10 + (first.up + first.down) * 10 + first.up });
    if (shape === 'partner') return kinshipDescriptor({ ...base, kind: 'partner', partnerStatus: first.partnerStatus, closeness: 1 });
    if (shape === 'step')
        return kinshipDescriptor({ ...base, kind: 'step', role: first.role,
            closeness: ['parent', 'guardian'].includes(first.role) ? 2000 : 2001 });
    if (chain.length === 2 && first.kind === 'partner' && second.kind === 'blood')
    {
        const via = { kind: 'inLaw', via: 'partnerRelative', partnerGender: first.gender, partnerStatus: first.partnerStatus };
        if (!second.down) return kinshipDescriptor({ ...base, ...via, up: second.up, down: 0, closeness: 1000 + second.up * 10 });
        if (second.up === 1 && second.down === 1) return kinshipDescriptor({ ...base, ...via, up: 1, down: 1, closeness: 1015 });
        if (!second.up && second.down === 1) return kinshipDescriptor({ ...base, kind: 'step', role: 'child', closeness: 2001 });
    }
    if (chain.length === 2 && blood && second.kind === 'partner')
    {
        const closeness = { '0|1': 1005, '1|1': 1016, '0|2': 1025 }[`${blood.up}|${blood.down}`];
        if (closeness)
            return kinshipDescriptor({ ...base, kind: 'inLaw', via: 'relativePartner', up: blood.up, down: blood.down,
                relativeGender: blood.gender, partnerStatus: second.partnerStatus, closeness });
        if (blood.up === 1 && !blood.down) return kinshipDescriptor({ ...base, kind: 'step', role: 'parent', closeness: 2000 });
    }
    if (shape === '0|1,partner,1|0') return kinshipDescriptor({ ...base, kind: 'inLaw', via: 'coParent', closeness: 1030 });
    if (shape === '1|0,partner,0|1' || (shape === 'step,0|1' && first.role === 'parent'))
        return kinshipDescriptor({ ...base, kind: 'step', role: 'sibling', closeness: 2002 });
    const links = chain.filter(step => step.kind !== 'blood').length;
    return kinshipDescriptor({ ...base, kind: 'marriage', links, chain,
        closeness: 3000 + links * 1000 + Math.min(generations, 999) });
}

// Every distinct line from one person to another, closest first. Lines differ in the
// common ancestors at the top of a blood stretch (a couple counts once) or in a partner,
// step or guardian link; routes that differ only below those keep the shortest, and a
// route never visits a person twice. Each line has its relationship descriptor, its
// chain of segments and its steps person by person: up to a parent, down to a child,
// sideways between siblings (under their shared parents) or across a partner, step or
// guardian link. maxLinks bounds the non-blood links of a line, and maxLinkSteps the
// person-to-person steps of a line that crosses any; limit bounds the lines found.
function kinshipLines(graph, fromId, toId,
    { lookupPerson = getPerson, maxLinks = Infinity, maxLinkSteps = Infinity, limit = 10 } = {})
{
    if (!graph.has(fromId) || !graph.has(toId)) return [];
    const genderOf = id => kinshipGender(lookupPerson(id)?.gender);
    const isBloodChild = (parentId, childId) => kinshipBloodLinks(graph.get(parentId).children).some(link => link.id === childId);
    const isBloodParent = (childId, parentId) => kinshipBloodLinks(graph.get(childId).parents).some(link => link.id === parentId);
    const onRoute = (route, id) =>
    {
        for (let item = route; item; item = item.prev) if (item.id === id) return true;
        return false;
    };
    // A finished blood stretch is named by its top: the parents shared by the two people
    // either side of the turn, the person at the top of a climb, or the start of a descent.
    const segmentKey = route => route.down ? (route.up ? route.apex : `a${route.anchor}`) : route.up ? `a${route.id}` : '';
    // Once a route can cross no more links, it must stay in blood to the second person: down
    // only through their ancestors, up only to someone who leads to one of them.
    const targetAncestors = kinshipAncestors(graph, toId).set(toId, 0);
    const climbs = new Map();
    const climbsToTarget = id =>
    {
        if (targetAncestors.has(id)) return true;
        if (!climbs.has(id))
        {
            climbs.set(id, false);
            climbs.set(id, kinshipBloodLinks(graph.get(id).parents).some(link => climbsToTarget(link.id)));
        }
        return climbs.get(id);
    };
    const found = [];
    const finished = new Set();
    const seen = new Set();
    const expansions = new Map();
    const layers = [];
    const push = route => ((layers[route.links] ||= [])[route.generations * 3 + route.rank] ||= []).push(route);
    push({ id: fromId, prev: null, move: null, links: 0, generations: 0, rank: 0, up: 0, down: 0, side: '',
        anchor: fromId, apex: '', sig: '' });
    search: for (let links = 0; links < layers.length; links++)
        for (let key = 0; key < (layers[links]?.length || 0); key++)
            for (const route of layers[links][key] || [])
            {
                if (route.id === toId)
                {
                    const lineKey = route.sig + segmentKey(route);
                    if (!finished.has(lineKey))
                    {
                        finished.add(lineKey);
                        found.push(route);
                        if (found.length >= limit) break search;
                    }
                    continue;
                }
                const state = `${route.down ? 'd' : 'u'}|${route.id}|${route.sig}|${route.down && route.up ? route.apex : ''}`;
                const count = expansions.get(`${route.down ? 'd' : 'u'}|${route.id}`) || 0;
                if (seen.has(state) || count >= limit) continue;
                seen.add(state);
                expansions.set(`${route.down ? 'd' : 'u'}|${route.id}`, count + 1);
                const node = graph.get(route.id);
                const lastStretch = route.links >= maxLinks || route.generations + route.links + 1 >= maxLinkSteps;
                const step = (link, fields) =>
                {
                    if ((route.links && route.generations + route.links >= maxLinkSteps) || onRoute(route, link.id)) return;
                    if (lastStretch && !(fields.move === 'up' ? climbsToTarget(link.id) : targetAncestors.has(link.id))) return;
                    push({ ...route, ...fields, id: link.id, prev: route, link, generations: route.generations + 1,
                        rank: Math.max(route.rank, KINSHIP_LINEAGE_RANK[link.lineage]) });
                };
                const cross = (id, hop) =>
                {
                    if (route.links + 1 > maxLinks || route.generations + route.links >= maxLinkSteps || onRoute(route, id)) return;
                    push({ id, prev: route, move: hop.kind, link: hop, links: route.links + 1, generations: route.generations,
                        rank: 0, up: 0, down: 0, side: '', anchor: id, apex: '',
                        sig: `${route.sig}${segmentKey(route)}>${hop.kind}:${route.id}-${id};` });
                };
                if (!route.down)
                    for (const link of kinshipBloodLinks(node.parents))
                        step(link, { move: 'up', up: route.up + 1, side: route.up ? route.side : link.role });
                for (const link of kinshipBloodLinks(node.children))
                {
                    // A partner's child who is also the earlier person's child is reached directly.
                    if (route.move === 'partner' && isBloodChild(route.prev.id, link.id)) continue;
                    const apex = route.down || !route.up ? route.apex
                        : `p${kinshipBloodLinks(graph.get(route.prev.id).parents).map(item => item.id)
                            .filter(id => isBloodParent(link.id, id)).sort().join('+')}`;
                    step(link, { move: 'down', down: route.down + 1, apex });
                }
                for (const partner of node.partners)
                {
                    // A parent's partner who is also a parent of the person below is reached directly.
                    if (route.move === 'up' && isBloodParent(route.prev.id, partner.id)) continue;
                    cross(partner.id, { kind: 'partner', partnerStatus: partner.status });
                }
                for (const link of node.parents)
                    if (!(link.lineage in KINSHIP_LINEAGE_RANK))
                        cross(link.id, { kind: 'step', role: link.lineage === 'step' ? 'parent' : 'guardian' });
                for (const link of node.children)
                    if (!(link.lineage in KINSHIP_LINEAGE_RANK))
                        cross(link.id, { kind: 'step', role: link.lineage === 'step' ? 'child' : 'ward' });
            }

    const referenceGender = genderOf(fromId);
    return found.map((route, order) => ({ ...kinshipLineFromRoute(graph, route, genderOf, referenceGender), order }))
        .sort((first, second) => first.descriptor.closeness - second.descriptor.closeness
            || first.generations - second.generations || first.order - second.order)
        .map(({ order, ...line }) => Object.freeze(line));
}

// A found route as a line: its chain and descriptor, and its steps for drawing.
function kinshipLineFromRoute(graph, route, genderOf, referenceGender)
{
    const nodes = [];
    for (let item = route; item; item = item.prev) nodes.unshift(item);
    const lineageOf = link => KINSHIP_LINEAGES[KINSHIP_LINEAGE_RANK[link.lineage]];
    const chain = [];
    const arches = [];
    let segment = null;
    const closeSegment = endId =>
    {
        if (!segment || (!segment.up && !segment.down)) return;
        const { up, down, side, rank, anchor } = segment;
        const blood = {
            kind: 'blood', up, down, gender: genderOf(endId),
            side: { father: 'paternal', mother: 'maternal' }[side] || '', lineage: KINSHIP_LINEAGES[rank],
            ...(up === 1 && down === 1 ? kinshipSiblingKind(graph, anchor, endId) : {})
        };
        chain.push(blood);
        if (segment.siblingStep) arches.push({ step: segment.siblingStep, blood });
    };
    const steps = [];
    nodes.forEach((node, index) =>
    {
        if (!node.move || node.move === 'partner' || node.move === 'step')
        {
            if (node.move)
            {
                closeSegment(nodes[index - 1].id);
                chain.push({ ...node.link, gender: genderOf(node.id) });
                steps.push({ id: node.id, move: node.move, label: kinshipDescriptor(node.move === 'partner'
                    ? { kind: 'partner', partnerStatus: node.link.partnerStatus, gender: genderOf(node.id) }
                    : { kind: 'step', role: node.link.role, gender: genderOf(node.id) }) });
            }
            else steps.push({ id: node.id, move: null, label: null });
            segment = { up: 0, down: 0, side: '', rank: 0, anchor: node.id, siblingStep: null };
            return;
        }
        segment.rank = Math.max(segment.rank, KINSHIP_LINEAGE_RANK[node.link.lineage]);
        if (node.move === 'up')
        {
            if (!segment.up) segment.side = node.link.role;
            segment.up++;
            // The top of an arch is drawn as its shared parents above a sibling step.
            if (nodes[index + 1]?.move === 'down') return;
            steps.push({ id: node.id, move: 'up', label: kinshipDescriptor({ kind: 'blood', up: 1, down: 0,
                gender: genderOf(node.id), side: '', lineage: lineageOf(node.link) }) });
            return;
        }
        segment.down++;
        const turn = nodes[index - 1].move === 'up' && segment.down === 1;
        if (!turn)
        {
            steps.push({ id: node.id, move: 'down', label: kinshipDescriptor({ kind: 'blood', up: 0, down: 1,
                gender: genderOf(node.id), side: '', lineage: lineageOf(node.link) }) });
            return;
        }
        const fromId = nodes[index - 2].id;
        const shared = kinshipBloodLinks(graph.get(fromId).parents)
            .filter(link => kinshipBloodLinks(graph.get(node.id).parents).some(other => other.id === link.id));
        const rank = Math.max(KINSHIP_LINEAGE_RANK[nodes[index - 1].link.lineage], KINSHIP_LINEAGE_RANK[node.link.lineage]);
        const sibling = {
            id: node.id, move: 'sibling',
            common: shared.sort((first, second) => (first.role === 'mother') - (second.role === 'mother')).map(link => link.id),
            label: kinshipDescriptor({ kind: 'blood', up: 1, down: 1, gender: genderOf(node.id), side: '',
                lineage: KINSHIP_LINEAGES[rank], ...kinshipSiblingKind(graph, fromId, node.id) })
        };
        segment.siblingStep = sibling;
        steps.push(sibling);
    });
    closeSegment(route.id);
    // Each arch of a longer line is captioned with how its two ends are related.
    if (chain.length > 1)
        for (const { step, blood } of arches)
            if (blood.up > 1 || blood.down > 1) step.caption = kinshipDescriptor({ ...blood, referenceGender });
    return {
        descriptor: kinshipChainDescriptor(chain, route.generations, genderOf(route.id), referenceGender),
        chain: Object.freeze(chain), steps: Object.freeze(steps.map(Object.freeze)), links: route.links,
        generations: route.generations
    };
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

// What two people the same number of generations below a pair of siblings are to each
// other, as a pair: 1 is "First cousins" («Двоюродные»), 2 "Second cousins".
function formatKinshipCousinPair(cousin, { lng } = {})
{
    const t = (key, values) => i18nT(`people:relationships.kinship.cousinPair.${key}`, lng ? { ...values, lng } : values);
    const degree = cousin + Number(t('shift'));
    return degree <= 8 ? t(String(degree)) : t('n', { count: degree, ordinal: true });
}

// The route behind a relative by marriage, as plain steps such as "First cousin twice
// removed › husband › mother"; empty for every other relationship, whose label says it all.
function formatKinshipChain(descriptor, { lng } = {})
{
    if (!descriptor?.chain) return '';
    const language = lng || (typeof state === 'undefined' ? '' : state.language || '');
    const cacheKey = `${language}|chain|${descriptor.key}`;
    if (!kinshipLabelCache.has(cacheKey))
    {
        const t = (key, values) => i18nT(`people:relationships.kinship.${key}`, lng ? { ...values, lng } : values);
        const text = descriptor.chain.map((step, index) =>
        {
            const words = step.kind === 'partner'
                ? t(`chain.partner.${step.partnerStatus}.${step.gender}`)
                : kinshipLabelText(step, lng);
            return index
                ? words.charAt(0).toLocaleLowerCase(language || undefined) + words.slice(1)
                : words.charAt(0).toLocaleUpperCase(language || undefined) + words.slice(1);
        }).join(t('chain.separator'));
        kinshipLabelCache.set(cacheKey, text);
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
        case 'marriage': return descriptor.links === 1
            ? t(`marriage.one.${gender}`)
            : t(`marriage.n.${gender}`, { count: descriptor.links });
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
            degree: degree <= 8 ? t(`degree.${gender}.${degree}`) : t(`degree.${gender}.n`, { count: degree, ordinal: true }),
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
        id: values.id || createRuntimeId('event'),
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


