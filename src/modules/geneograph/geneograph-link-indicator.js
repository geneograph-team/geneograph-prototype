/* Link indicators: one canvas setting, per-object overrides and one status for every linkable object (#879). */
const GENEO_LINK_INDICATOR_TYPES = Object.freeze(['person', 'place', 'sticky']);

function geneoSupportsLinkIndicator(type)
{
    return GENEO_LINK_INDICATOR_TYPES.includes(type);
}

// An object stores linkIndicator only when it overrides the canvas setting.
function geneoLinkIndicatorOverride(node)
{
    return typeof node?.appearance?.linkIndicator === 'boolean' ? node.appearance.linkIndicator : null;
}

function geneoSetLinkIndicatorOverride(node, value)
{
    if (typeof value === 'boolean') node.appearance.linkIndicator = value;
    else delete node.appearance.linkIndicator;
}

function geneoShowsLinkIndicator(node, diagram)
{
    return geneoSupportsLinkIndicator(node?.type)
        && (geneoLinkIndicatorOverride(node) ?? diagram?.canvas?.linkIndicators === true);
}

const geneoPersonDifferenceCache = new WeakMap();

// Whether a board person's facts differ from the linked Tree person, by the same
// comparison as the Family Tree review. Every visible card asks this on each
// repaint, so the normalized comparison runs only after either record changes.
function geneoPersonDiffersFromTree(person, treePerson)
{
    const facts = ({ names, gender, livingStatus, birth, death }) => [names, gender, livingStatus, birth, death];
    const signature = JSON.stringify([facts(person), facts(treePerson)]);
    const cached = geneoPersonDifferenceCache.get(person);
    if (cached?.signature === signature) return cached.differs;
    const differs = GENEO_REVIEW_FACTS.some(([key]) =>
        !geneoReviewFactEquals(key, geneoReviewFact(person, key), geneoReviewFact(treePerson, key)));
    geneoPersonDifferenceCache.set(person, { signature, differs });
    return differs;
}

// The canvas families each person belongs to, built once per count instead of once per person.
function geneoSyncCanvasFamilyIndex(diagram)
{
    const partnerOf = new Map(), childOf = new Map();
    const add = (map, id, family) => { if (!map.has(id)) map.set(id, []); map.get(id).push(family); };
    for (const family of diagram.families)
    {
        for (const id of family.partnerIds) add(partnerOf, id, family);
        for (const child of family.children) add(childOf, child.personId, family);
    }
    return { partnerOf: id => partnerOf.get(id) || [], childOf: id => childOf.get(id) || [] };
}

// Whether a linked person's family differs between the canvas and the Family
// Tree, as the Sync dialog counts it: a canvas partner, parent or child the
// Family Tree does not connect, a partner relationship or parentage type with
// other details, a Family Tree partner, parent or child who is not on the
// canvas, or one who is on the canvas without a line to this person.
function geneoPersonFamilyDiffers(person, treeId, links, familyIndex, canvasFamilies)
{
    const treeOf = id => links.treeOf.get(id) || '';
    const treeFamilies = [...familyIndex.partnerFamilies(treeId), ...familyIndex.parentFamilies(treeId)];
    const treeFamilyFor = (parents, child) => treeFamilies.find(family => (family.childIds || []).includes(child)
        && parents.every(id => geneoReviewFamilyParents(family).includes(id)));
    // A canvas child line that the Family Tree lacks, or records with another parentage type.
    const childDiffers = (family, parentId, childId) =>
    {
        const parentTree = treeOf(parentId), childTree = treeOf(childId);
        const treeFamily = parentTree && childTree && treeFamilyFor([parentTree], childTree);
        return !treeFamily || geneoReviewRelationshipFields({ type: 'child', ids: [parentId, childId] }, family, treeFamily, [parentTree, childTree]).length > 0;
    };
    for (const family of canvasFamilies.partnerOf(person.id))
    {
        const other = family.partnerIds.find(id => id !== person.id);
        if (other)
        {
            const otherTree = treeOf(other);
            const treeFamily = otherTree && treeFamilies.find(item => geneoReviewEqual(geneoReviewFamilyParents(item).sort(), [treeId, otherTree].sort()));
            if (!treeFamily || geneoReviewRelationshipFields({ type: 'partner', ids: [person.id, other] }, family, treeFamily, [treeId, otherTree]).length) return true;
        }
        if (family.children.some(child => childDiffers(family, person.id, child.personId))) return true;
    }
    for (const family of canvasFamilies.childOf(person.id))
        if (family.partnerIds.some(id => childDiffers(family, id, person.id))) return true;
    const joined = (boardIds, test) => boardIds.some(id => test(id));
    return treeFamilies.some(family =>
    {
        const parents = geneoReviewFamilyParents(family);
        const isParent = parents.includes(treeId);
        return [...parents, ...(family.childIds || [])].some(id =>
        {
            if (id === treeId) return false;
            const boardIds = links.boardOf.get(id);
            if (!boardIds) return true;
            // On the canvas: the relationship needs a canvas line between the two people.
            if (parents.includes(id) && isParent)
                return !joined(boardIds, other => canvasFamilies.partnerOf(person.id).some(item => item.partnerIds.includes(other)));
            if (parents.includes(id))
                return !joined(boardIds, other => canvasFamilies.childOf(person.id).some(item => item.partnerIds.includes(other)));
            return isParent && !joined(boardIds, other => canvasFamilies.partnerOf(person.id).some(item => item.children.some(child => child.personId === other)));
        });
    });
}

const geneoSyncDifferenceCache = new WeakMap();

// How many linked people, place cards and note stickies on the canvas differ
// from their project records, for the toolbar's Sync button (#908). People
// count their family as well as their own details, as the Sync dialog does.
// The toolbar and its overflow menu ask on every render, so the count is kept
// until the canvas or the project's records change.
function geneographSyncDifferenceCount(board = selectedGeneographBoard())
{
    if (!board) return 0;
    const read = acquireProjectReadModel(board.projectId);
    const revision = read.revisionToken(['people', 'families', 'events', 'places', 'notes']);
    const key = revision === null ? null : `${board.modifiedAt}|${read.generation}:${revision}`;
    const cached = geneoSyncDifferenceCache.get(board.diagram);
    if (key && cached?.key === key) return cached.count;
    const people = projectPeopleIndex(read).eligibleById;
    const familyIndex = projectFamilyIndex(read);
    const canvasFamilies = geneoSyncCanvasFamilyIndex(board.diagram);
    const boardPeople = new Map(board.diagram.people.map(person => [person.id, person]));
    const represented = new Set(board.diagram.nodes.filter(node => node.type === 'person').map(node => node.personId));
    const links = { treeOf: new Map(), boardOf: new Map() };
    for (const person of board.diagram.people)
    {
        if (!represented.has(person.id) || !people.has(person.treePersonId)) continue;
        links.treeOf.set(person.id, person.treePersonId);
        if (!links.boardOf.has(person.treePersonId)) links.boardOf.set(person.treePersonId, []);
        links.boardOf.get(person.treePersonId).push(person.id);
    }
    const count = board.diagram.nodes.filter(node =>
    {
        if (node.type === 'person')
        {
            const person = boardPeople.get(node.personId);
            const tree = person?.treePersonId ? people.get(person.treePersonId) : null;
            return Boolean(tree) && (geneoPersonDiffersFromTree(person, tree)
                || geneoPersonFamilyDiffers(person, tree.id, links, familyIndex, canvasFamilies));
        }
        if (node.type === 'place') return node.placeRef?.scope === 'project' && resolveGeneographPlace(node, board).differences.length > 0;
        if (node.type !== 'sticky') return false;
        const note = geneoLinkedNote(node, board);
        return Boolean(note) && geneoNoteDifferences(node, note).length > 0;
    }).length;
    if (key) geneoSyncDifferenceCache.set(board.diagram, { key, count });
    return count;
}

// 'board' (canvas only), 'linked' (linked and matching), 'differs' or
// 'attention' (the linked record is unavailable); null while not shown.
function geneoNodeLinkStatus(node, diagram, person = null)
{
    if (!geneoShowsLinkIndicator(node, diagram)) return null;
    if (node.type === 'person')
    {
        if (!person) return null;
        if (!person.treePersonId) return 'board';
        const treePerson = projectPeopleIndex(acquireProjectReadModel(currentProjectId())).eligibleById.get(person.treePersonId);
        if (!treePerson) return 'attention';
        return geneoPersonDiffersFromTree(person, treePerson) ? 'differs' : 'linked';
    }
    const linked = (node.type === 'place' ? node.placeRef : node.noteRef)?.scope === 'project';
    if (!linked) return 'board';
    if (node.type === 'place')
    {
        const resolved = resolveGeneographPlace(node);
        return !resolved.linked ? 'attention' : resolved.differences.length ? 'differs' : 'linked';
    }
    const note = geneoLinkedNote(node);
    return !note ? 'attention' : geneoNoteDifferences(node, note).length ? 'differs' : 'linked';
}

// The status in words, for assistive technology.
function geneoLinkStatusLabel(node, status)
{
    const keys = {
        person: { linked: 'link.linked', differs: 'link.personDiffers' },
        place: { linked: 'link.linkedPlace', differs: 'placeSync.differs' },
        sticky: { linked: 'link.linkedNote', differs: 'noteSync.differs' }
    }[node.type];
    return geneoText({ ...keys, board: 'link.boardOnly', attention: 'link.needsAttention' }[status]);
}
