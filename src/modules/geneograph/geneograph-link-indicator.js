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

// Whether a linked person's family differs between the canvas and the Family
// Tree, as the Sync dialog counts it: a canvas partner, parent or child the
// Family Tree does not connect, a partner relationship with other details, or
// a Family Tree partner, parent or child who is not linked on the canvas.
function geneoPersonFamilyDiffers(diagram, person, treeId, linkedTreeIds, familyIndex)
{
    const treeOf = id => linkedTreeIds.get(id) || '';
    const treeFamilies = [...familyIndex.partnerFamilies(treeId), ...familyIndex.parentFamilies(treeId)];
    const connected = (parents, child) => treeFamilies.some(family => (family.childIds || []).includes(child)
        && parents.every(id => geneoReviewFamilyParents(family).includes(id)));
    for (const family of diagram.families)
    {
        if (family.partnerIds.includes(person.id))
        {
            const other = family.partnerIds.find(id => id !== person.id);
            if (other)
            {
                const otherTree = treeOf(other);
                const treeFamily = otherTree && treeFamilies.find(item => geneoReviewEqual(geneoReviewFamilyParents(item).sort(), [treeId, otherTree].sort()));
                if (!treeFamily || geneoReviewRelationshipFields({ type: 'partner', ids: [person.id, other] }, family, treeFamily, [treeId, otherTree]).length) return true;
            }
            if (family.children.some(child => !treeOf(child.personId) || !connected([treeId], treeOf(child.personId)))) return true;
        }
        if (family.children.some(child => child.personId === person.id)
            && family.partnerIds.some(id => !treeOf(id) || !connected([treeOf(id)], treeId))) return true;
    }
    const onCanvas = new Set(linkedTreeIds.values());
    return treeFamilies.some(family => [...geneoReviewFamilyParents(family), ...(family.childIds || [])]
        .some(id => id !== treeId && !onCanvas.has(id)));
}

// How many linked people, place cards and note stickies on the canvas differ
// from their project records, for the toolbar's Sync button (#908). People
// count their family as well as their own details, as the Sync dialog does.
function geneographSyncDifferenceCount(board = selectedGeneographBoard())
{
    if (!board) return 0;
    const read = acquireProjectReadModel(board.projectId);
    const people = projectPeopleIndex(read).eligibleById;
    const familyIndex = projectFamilyIndex(read);
    const boardPeople = new Map(board.diagram.people.map(person => [person.id, person]));
    const represented = new Set(board.diagram.nodes.filter(node => node.type === 'person').map(node => node.personId));
    const linkedTreeIds = new Map(board.diagram.people.filter(person => represented.has(person.id) && people.has(person.treePersonId))
        .map(person => [person.id, person.treePersonId]));
    return board.diagram.nodes.filter(node =>
    {
        if (node.type === 'person')
        {
            const person = boardPeople.get(node.personId);
            const tree = person?.treePersonId ? people.get(person.treePersonId) : null;
            return Boolean(tree) && (geneoPersonDiffersFromTree(person, tree)
                || geneoPersonFamilyDiffers(board.diagram, person, tree.id, linkedTreeIds, familyIndex));
        }
        if (node.type === 'place') return node.placeRef?.scope === 'project' && resolveGeneographPlace(node, board).differences.length > 0;
        if (node.type !== 'sticky') return false;
        const note = geneoLinkedNote(node, board);
        return Boolean(note) && geneoNoteDifferences(node, note).length > 0;
    }).length;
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
