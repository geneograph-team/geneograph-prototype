// Review plans operate only on detached records. Live writes happen in the transaction below.
let geneoTreeImportDraft = null;

const GENEO_REVIEW_FACTS = [
    ['names.first', 'First name'], ['names.middle', 'Middle name'],
    ['names.last', 'Last name'], ['names.maiden', 'Maiden name'],
    ['gender', 'Gender'], ['livingStatus', 'Living status'],
    ['birth.date', 'Birth date'], ['birth.place', 'Birth place'],
    ['death.date', 'Death date'], ['death.place', 'Death place']
];

// Review descriptors (statuses, operation and field labels, event names, reasons
// and errors) stay stable English identifiers inside the plan and display
// through this enumerated catalog map. Record values use their own owners.
const GENEO_REVIEW_TEXT_KEYS = Object.freeze({
    'Unavailable': 'unavailable',
    'Needs resolution': 'needsResolution',
    'Tree record unavailable': 'treeRecordUnavailable',
    'Not linked to Family Tree': 'notLinkedToFamilyTree',
    'Same relationship': 'sameRelationship',
    'Differences to review': 'differencesToReview',
    'Changes selected': 'changesSelected',
    'No changes': 'noChanges',
    'Selected person': 'selectedPerson',
    'To review': 'toReview',
    'Not linked': 'notLinked',
    'With differences': 'withDifferences',
    'With selected changes': 'withSelectedChanges',
    'Filter review status': 'filterReviewStatus',
    'People': 'people',
    'All people': 'allPeople',
    'Family branch': 'familyBranch',
    'Review status': 'reviewStatus',
    'All statuses': 'allStatuses',
    'Clear branch filter': 'clearBranchFilter',
    'Clear status filter': 'clearStatusFilter',
    'Search board people': 'searchBoardPeople',
    'Copy to Family Tree': 'copyToFamilyTree',
    'Copy to board': 'copyToBoard',
    'Clear value': 'clearValue',
    'Facts': 'facts',
    'Create in Family Tree as a child of {names}': 'createInFamilyTreeAsA',
    'Create in Family Tree as a parent of {names}': 'createInFamilyTreeAsA2',
    'Create in Family Tree as a partner of {names}': 'createInFamilyTreeAsA3',
    'Create in Family Tree as a sibling of {names}': 'createInFamilyTreeAsA4',
    'Add as a child of {names}': 'addAsAChildOfNames',
    'Add as a parent of {names}': 'addAsAParentOfNames',
    'Connect as a partner of {names}': 'connectAsAPartnerOfNames',
    'Add as a sibling of {names}': 'addAsASiblingOfNames',
    'Link existing': 'linkExisting',
    'Link to {name}': 'linkToName',
    'Family Tree': 'familyTree',
    'On board': 'onBoard',
    'Add person to board': 'addPersonToBoard',
    'Unlink from Family Tree?': 'unlinkFromFamilyTree',
    'The board card and Family Tree person will be kept.': 'theBoardCardAndFamilyTree',
    'The link will be removed when you apply changes. Any sync changes selected for this person will be cleared.': 'theLinkWillBeRemovedWhen',
    'Unlink': 'unlink',
    'Link will be removed': 'linkWillBeRemoved',
    'Will be created in Family Tree': 'willBeCreatedInFamilyTree',
    'Undo': 'undo',
    'Back to people': 'backToPeople',
    'Change link': 'changeLink',
    'Add to Family Tree': 'addToFamilyTree',
    'Link person': 'linkPerson',
    'Move {name}’s Family Tree link from {from} to {to}.': 'moveNameSFamilyTreeLink',
    'Replace the link to {from} with a link to {to}.': 'replaceTheLinkToFromWith',
    'No differences for this person.': 'noDifferencesForThisPerson',
    'Selected changes': 'selectedChanges',
    'Review person': 'reviewPerson',
    'No changes selected': 'noChangesSelected',
    'A reviewed record changed. Refresh the review to keep your choices and compare the latest values.': 'aReviewedRecordChangedRefreshThe',
    'Create in Tree': 'createInTree',
    'Unlink from Family Tree': 'unlinkFromFamilyTree2',
    'Apply changes': 'applyChanges',
    'Choose an unlinked board person.': 'chooseAnUnlinkedBoardPerson',
    'Clear selected transfers for these people before changing the link.': 'clearSelectedTransfersForThesePeople',
    'This Tree person is already represented on the board. Locate the existing person instead.': 'thisTreePersonIsAlreadyRepresented',
    'Apply or undo the link change before syncing this relationship.': 'applyOrUndoTheLinkChange',
    'Already linked': 'alreadyLinked',
    'Choose a board person to link to {name} in Family Tree.': 'chooseABoardPersonToLink',
    'Choose a Family Tree person to link to {name}.': 'chooseAFamilyTreePersonTo',
    'Sync board and Family Tree': 'syncBoardAndFamilyTree',
    'Refresh review': 'refreshReview',
    'Clear selected changes': 'clearSelectedChanges',
    'Show selected changes': 'showSelectedChanges',
    'First name': 'firstName',
    'Middle name': 'middleName',
    'Last name': 'lastName',
    'Maiden name': 'maidenName',
    'Gender': 'gender',
    'Living status': 'livingStatus',
    'Birth date': 'birthDate',
    'Birth place': 'birthPlace',
    'Death date': 'deathDate',
    'Death place': 'deathPlace',
    'Unknown': 'unknown',
    'Empty': 'empty',
    'Partners': 'partners',
    'Children': 'children',
    'Parents': 'parents',
    'Siblings': 'siblings',
    'Anchor person': 'anchorPerson',
    'Extended family': 'extendedFamily',
    'Parentage type': 'parentageType',
    'Relationship type': 'relationshipType',
    'Relationship status': 'relationshipStatus',
    'Date': 'date',
    'Place': 'place',
    'Address': 'address',
    'Confidence': 'confidence',
    'Description': 'description',
    'Notes': 'notes',
    'Marriage': 'marriage',
    'Divorce': 'divorce',
    'Engagement': 'engagement',
    'Annulment': 'annulment',
    'Relationship event': 'relationshipEvent',
    'Multiple matching events': 'multipleMatchingEvents',
    'More than one event matches. Choose the correct event in the original record.': 'moreThanOneEventMatchesChoose',
    'The two records contain different relationship events.': 'theTwoRecordsContainDifferentRelationship',
    'Marriage type': 'marriageType',
    'This event is missing in Family Tree.': 'thisEventIsMissingInFamily',
    'This event is missing on the board.': 'thisEventIsMissingOnThe',
    'This event is stored with other relationship details.': 'thisEventIsStoredWithOther',
    'The resulting person contains an invalid value.': 'theResultingPersonContainsAnInvalid',
    'A selected place is unavailable in this project.': 'aSelectedPlaceIsUnavailableIn',
    'A selected date is invalid. Edit the person before applying it.': 'aSelectedDateIsInvalidEdit',
    'Choose Deceased before copying a recorded death date.': 'chooseDeceasedBeforeCopyingARecorded',
    'The board is no longer available.': 'theBoardIsNoLongerAvailable',
    'Choose an available person in this project.': 'chooseAnAvailablePersonInThis',
    'Reviewed person is no longer available.': 'reviewedPersonIsNoLongerAvailable',
    'Remove this person’s selected transfers before unlinking, or keep the link.': 'removeThisPersonsSelectedTransfersBefore',
    'A new person ID is already in use.': 'aNewPersonIdIsAlready',
    'The selected fact is unavailable.': 'theSelectedFactIsUnavailable',
    'In Family Tree': 'inFamilyTree',
    'A person must have a first name or surname.': 'aPersonMustHaveAFirst',
    'The selected relationship choice is unavailable.': 'theSelectedRelationshipChoiceIsUnavailable',
    'Not connected on board': 'notConnectedOnBoard',
    'Choose the parents to include on the board.': 'chooseTheParentsToIncludeOn',
    'Keep this person linked before adding their Tree relationship.': 'keepThisPersonLinkedBeforeAdding',
    'There is no clear space for this card. Make room on the board and try again.': 'thereIsNoClearSpaceFor',
    'Choose a Family Tree record for each person in this relationship.': 'chooseAFamilyTreeRecordFor',
    'Choose relationship type': 'chooseRelationshipType',
    'Family connections': 'familyConnections',
    'A parent link already exists on the board. Review it separately instead of replacing its family.': 'aParentLinkAlreadyExistsOn',
    'Choose the parent family to update.': 'chooseTheParentFamilyToUpdate',
    'More than one Family Tree family matches these people. Review the families in Family Tree.': 'moreThanOneFamilyTreeFamily',
    'Relationship differs': 'relationshipDiffers',
    'This relationship field cannot be copied independently.': 'thisRelationshipFieldCannotBeCopied',
    'Resolve identities first': 'resolveIdentitiesFirst',
    'Not connected in Tree': 'notConnectedInTree',
    'Choose the recorded parent family for these siblings.': 'chooseTheRecordedParentFamilyFor',
    'Choose the board relationship to add this sibling.': 'chooseTheBoardRelationshipToAdd',
    'The selected family has no recorded parents.': 'theSelectedFamilyHasNoRecorded',
    'The recorded parentage type is unavailable.': 'theRecordedParentageTypeIsUnavailable',
    'The relationship end date must be after or equal to the start date.': 'theRelationshipEndDateMustBe',
    'A relationship field changed. Clear its selection and review the latest values.': 'aRelationshipFieldChangedClearIts',
    'This connection would create a relationship loop.': 'thisConnectionWouldCreateARelationship',
    'Direct ancestors cannot be partners.': 'directAncestorsCannotBePartners',
    'Direct ancestors cannot be siblings.': 'directAncestorsCannotBeSiblings',
    'The biological parents conflict with an existing parent family. Review the parentage type.': 'theBiologicalParentsConflictWithAn',
    'No changes were applied. Review your choices and try again.': 'noChangesWereAppliedReviewYour',
    'Reviewed changes applied.': 'reviewedChangesApplied',
    'Use an existing person': 'useAnExistingPerson',
    'Strong match': 'strongMatch',
    'Possible match': 'possibleMatch',
    'Locate existing': 'locateExisting',
    'Create a new person': 'createANewPerson',
    'Choose a Tree record or create a new person': 'chooseATreeRecordOrCreate',
    '{count} people match: choose one or create a new person': 'peopleMatchChooseOrCreate',
    'Review in the original record': 'reviewInTheOriginalRecord',
    'Family relationships': 'familyRelationships',
    'Mother': 'mother',
    'Father': 'father',
    'Parent': 'parent',
    'Partner': 'partner',
    'Child': 'child',
    'Sibling': 'sibling',
    'Add missing relative': 'addMissingRelative',
    'Add missing connection': 'addMissingConnection',
    'Create {name} in Family Tree': 'createNameInFamilyTree',
    'Use {name} and add relationship': 'useNameAndAddRelationship',
    'Add father to board': 'addFatherToBoard',
    'Add mother to board': 'addMotherToBoard',
    'Add parent to board': 'addParentToBoard',
    'Add child to board': 'addChildToBoard',
    'Add partner to board': 'addPartnerToBoard',
    'Add sibling to board': 'addSiblingToBoard',
    'New board card': 'newBoardCard',
    'Add parent to Family Tree': 'addParentToFamilyTree',
    'Add child to Family Tree': 'addChildToFamilyTree',
    'Add partner to Family Tree': 'addPartnerToFamilyTree',
    'Add sibling to Family Tree': 'addSiblingToFamilyTree',
    'Shared parents': 'sharedParents',
    'Choose shared parents': 'chooseSharedParents',
    'Choose parents': 'chooseParents',
    'Will be connected in Family Tree': 'willBeConnectedInFamilyTree',
    'Will be updated on the board': 'willBeUpdatedOnTheBoard',
    'and': 'and',
    'Marriage date': 'marriageDate',
    'Marriage place': 'marriagePlace',
    'Divorce date': 'divorceDate',
    'Divorce place': 'divorcePlace',
    'Engagement date': 'engagementDate',
    'Engagement place': 'engagementPlace',
    'Annulment date': 'annulmentDate',
    'Annulment place': 'annulmentPlace',
    'active': 'statusActive',
    'ended': 'statusEnded',
    'separated': 'statusSeparated',
    'divorced': 'statusDivorced',
    'annulled': 'statusAnnulled',
    'unknown': 'statusUnknown'
});

function geneoReviewDisplay(text, options = undefined)
{
    const key = GENEO_REVIEW_TEXT_KEYS[text];
    return key ? geneoText(`review.${key}`, options) : String(text ?? '');
}

// Relationship and parentage values display through the People owners.
function geneoReviewValueText(value)
{
    const text = String(value ?? '');
    if (!text) return geneoReviewDisplay('Empty');
    if (Object.hasOwn(PARTNER_RELATIONSHIP_TYPE_KEYS, text)) return partnerRelationshipTypeLabel(text);
    if (Object.hasOwn(PEOPLE_PARENT_CHILD_TYPE_KEYS, text)) return peopleParentChildTypeLabel(text);
    if (Object.hasOwn(PARTNER_MARRIAGE_TYPE_KEYS, text)) return partnerMarriageTypeLabel(text);
    return geneoReviewDisplay(text);
}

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

// Display text only: an unchanged sample name segment shows its translation,
// through the board person's or the Tree person's own provenance (#937).
// Comparison and transfer keep reading the stored values.
function geneoReviewFactText(person, key, side = 'tree')
{
    const value = geneoReviewFact(person, key);
    if (value === undefined) return geneoReviewDisplay('Unavailable');
    if (geneoReviewFactEmpty(value)) return geneoReviewDisplay('Empty');
    if (key.startsWith('names.'))
    {
        const segment = key.slice(6);
        return (side === 'board' ? geneoPersonLocalizedNames(person)[segment] : peopleDisplayPersonSegment(person, segment)) || String(value);
    }
    if (value?.state === 'unknown' || value?.dateType === 'Unknown') return geneoReviewDisplay('Unknown');
    if (key.endsWith('.date')) return formatGenealogyDateLabel(person[key.split('.')[0]]) || geneoReviewDisplay('Empty');
    if (key.endsWith('.place')) return geneoPersonPlaceLabel(person[key.split('.')[0]], person, key.split('.')[0]) || geneoReviewDisplay('Empty');
    if (key === 'gender') return ['male', 'female', 'unknown'].includes(value) ? geneoGenderLabel(value) : String(value);
    if (key === 'livingStatus') return geneoLivingStatusLabel(value);
    return String(value);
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
        .map(([key, label]) => [key, label, geneoReviewFactText(boardPerson, key, 'board'), geneoReviewFactText(treePerson, key)]);
}

function geneoReviewSetFact(target, key, value)
{
    if (key.startsWith('names.'))
    {
        target.names = target.names || {};
        target.names[key.slice(6)] = value;
        clearNamedPersonPlaceholderRole(target);
        clearGeneoBoardPlaceholderRole(target);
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
        gender: person.gender || 'unknown', livingStatus: person.livingStatus || 'Unknown',
        birth: structuredClone(person.birth || emptyGenealogyDate('Exact date')),
        death: structuredClone(person.death || emptyGenealogyDate('Exact date')),
        profile: { alternativeNames: null }, attributes: [], events: [], notes: [], citations: [],
        meta: { updated: 'Just now', sourceStatus: 'Unsourced',
            ...(geneoBoardUnnamedFatherPlaceholder(person) ? { placeholderRole: 'father' } : {}) } };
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

function geneoReviewParents(families, childId)
{
    return new Set(families.filter(family => (family.childIds || []).includes(childId))
        .flatMap(family => [familyPartnerAId(family), familyPartnerBId(family)]).filter(Boolean));
}

function geneoReviewMatchNames(read)
{
    return read.read('people:geneo-match-names', ['people'], () =>
    {
        const display = new Map(), first = new Map(), order = new Map();
        const append = (index, key, person) =>
        {
            if (!index.has(key)) index.set(key, []);
            index.get(key).push(person);
        };
        for (const person of projectPeopleIndex(read).eligible)
        {
            order.set(person, order.size);
            append(display, PersonIdentity.nameKey(connectPersonName(person)), person);
            const shown = geneoReviewShownNames(person);
            for (const given of new Set([person.names?.first, shown.first].map(PersonIdentity.nameKey)))
                if (given) append(first, given, person);
        }
        return { display, first, births: new Map(), order };
    }, [state.language]);
}

// The name as shown in the current language, which differs from the saved
// one for translated sample people.
function geneoReviewShownNames(person)
{
    if (typeof peopleDisplayPersonSegment !== 'function') return {};
    return { first: peopleDisplayPersonSegment(person, 'first'), last: peopleDisplayPersonSegment(person, 'last') };
}

function geneoTreeImportMatches(person, projectId, draft = geneoTreeImportDraft, { evaluateEligibility = true, eligibleOnly = false } = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft, { evaluateEligibility, eligibleOnly });
    return appPerf.geneoMeasure('matching', () => geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft, { evaluateEligibility, eligibleOnly }));
}

function geneoTreeImportMatchesWithDiagnosticsBody(person, projectId, draft = geneoTreeImportDraft, { evaluateEligibility = true, eligibleOnly = false } = {})
{
    const names = normalizeGeneographPersonNames(person);
    const name = geneoPersonCanonicalName(person);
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
        const shortlist = new Set([...(index.display.get(PersonIdentity.nameKey(name)) || []),
            ...(index.first.get(PersonIdentity.nameKey(names.first)) || [])]);
        // Preserve the original candidate order for equal scores and display names.
        candidates = shortlist.size > 1 ? [...shortlist].sort((a, b) => (index.order.get(a) ?? 0) - (index.order.get(b) ?? 0)) : [...shortlist];
    }
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'recordsScanned', candidates.length, true);
    return candidates.map(candidate =>
    {
        const displayName = connectPersonName(candidate);
        // Exact names only (accents and ё folded), saved or as shown.
        const link = PersonIdentity.linkNames({ ...names, display: name }, candidate,
            { ...geneoReviewShownNames(candidate), display: displayName });
        const compatibleName = link.compatible;
        const givenNameAgrees = link.given;
        if (eligibleOnly && !compatibleName && (!givenNameAgrees || !birth.first?.year)) return null;
        // A different living status blocks only an automatic link.
        const statusConflict = evaluateEligibility && (PersonIdentity.genderConflict(person.gender, candidate.gender)
            || PersonIdentity.livingMismatch(person.livingStatus, candidate.livingStatus));
        if (eligibleOnly && statusConflict) return null;
        if (index && !index.births.has(candidate)) index.births.set(candidate, geneoReviewFact(candidate, 'birth.date'));
        const otherBirth = index ? index.births.get(candidate) : geneoReviewFact(candidate, 'birth.date');
        const birthGrade = PersonIdentity.compareDates(birth, otherBirth).grade;
        const birthAgrees = Boolean(birth.first?.year && otherBirth.first?.year) && PersonIdentity.agrees(birthGrade);
        if (eligibleOnly && !compatibleName && !birthAgrees) return null;
        // Dates that cannot be the same day block an automatic link.
        const disagree = grade => grade !== 'unknown' && !PersonIdentity.agrees(grade);
        const birthConflict = () => disagree(birthGrade);
        const deathConflict = () => disagree(PersonIdentity.compareDates(geneoReviewFact(person, 'death.date'),
            geneoReviewFact(candidate, 'death.date')).grade);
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

// A Family Tree family with only one of these two parents that can take the
// other: each of its children is drawn under the couple on the canvas, so the
// added parent becomes the parent of no one the canvas does not show as theirs.
function geneoReviewHalfFamily(families, projectId, parents, coupleChildren)
{
    return families.find(family => family.projectId === projectId && geneoReviewFamilyParents(family).length === 1
        && parents.includes(geneoReviewFamilyParents(family)[0])
        && (family.childIds || []).length && family.childIds.every(id => coupleChildren.has(id))) || null;
}

// Whether Sync will add this canvas parent link to the Family Tree: chosen, or
// automatic because the child is being created there.
function geneoReviewAddsParentLink(draft, relation)
{
    if (!relation) return false;
    return draft.relationChoices.get(relation.id) === 'board'
        || geneoReviewAutomaticParentLink(draft, relation) && relation.ids.some(id => draft.choices.get(id) === 'create');
}

// A canvas parent or partner link goes to the Family Tree with the people it
// joins: it is automatic when everyone in it who is not in the Family Tree yet
// is being created there. With one person missing it is automatic before they
// are created too, so their page does not list it as a choice.
function geneoReviewAutomaticParentLink(draft, relation, personId)
{
    if (relation.origin === 'tree' || !['child', 'partner'].includes(relation.type)) return false;
    const missing = [];
    for (const id of relation.ids)
    {
        const person = draft.people.find(item => item.id === id);
        if (!person) return false;
        const tree = getPerson(person.treePersonId);
        if (!tree || tree.deleted || tree.projectId !== draft.projectId) missing.push(id);
        else if (draft.choices.get(id) !== tree.id) return false;
    }
    if (missing.length === 1) return !personId || missing[0] === personId;
    return missing.length > 1 && missing.every(id => draft.choices.get(id) === 'create') && (!personId || missing.includes(personId));
}

// A tree family whose parents are both on the board after Sync draws one
// board family for the couple. One-parent families that hold only this tree
// family's children join it: their children move under the couple, so a
// partner added later connects to the children already on the board.
function geneoReviewCoalesceBoardParents(draft, projected, mapping, treeFamily, read)
{
    const treeParents = geneoReviewFamilyParents(treeFamily);
    if (treeParents.length !== 2) return;
    const parents = treeParents.map(id => [...mapping].find(([, treeId]) => treeId === id)?.[0]);
    if (parents.some(id => !id)) return;
    const families = projected['board.families'];
    const singles = families.filter(family => family.partnerIds.length === 1 && parents.includes(family.partnerIds[0])
        && family.children.length && family.children.every(child => (treeFamily.childIds || []).includes(mapping.get(child.personId)))
        && !family.events?.length && ['Unknown relationship', ''].includes(family.relationshipType || ''));
    let couple = families.find(family => geneoReviewEqual([...family.partnerIds].sort(), [...parents].sort()));
    if (!couple)
    {
        // Without a partner link, two one-parent families of the same
        // children prove the couple; one alone does not.
        const first = singles.find(family => family.partnerIds[0] === parents[0]);
        const second = singles.find(family => family.partnerIds[0] === parents[1] && first
            && geneoReviewEqual(family.children.map(child => child.personId).sort(), first.children.map(child => child.personId).sort()));
        if (!first || !second) return;
        read('board.families', first.id);
        first.partnerIds = [...parents];
        first.children = first.children.map(child => ({ ...child,
            parentChildTypes: { [parents[0]]: geneoBoardParentageValue(geneoReviewParentType(first, child, parents[0])) } }));
        geneoReviewCopyRelationship(treeFamily, first);
        couple = first;
        const nodes = parents.map(id => projected['board.nodes'].find(node => node.personId === id));
        if (nodes.every(Boolean))
        {
            const [left, right] = nodes.sort((a, b) => a.x - b.x);
            projected['board.connections'].push({ id: draft.treeConnectionIds.get(`tree:${treeFamily.id}:partner`), kind: 'family-partner', familyId: first.id,
                source: { nodeId: left.id, port: 'right' }, target: { nodeId: right.id, port: 'left' }, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
        }
    }
    else read('board.families', couple.id);
    const merged = singles.filter(family => family !== couple);
    if (!merged.length && couple.partnerIds.length === 2 && !singles.includes(couple)) return;
    const recordedType = (child, parent) =>
    {
        const treeParent = mapping.get(parent), treeChild = mapping.get(child.personId);
        const type = typeof parentChildRelationshipType === 'function' && treeParent && treeChild
            ? parentChildRelationshipType(treeFamily, treeParent, treeChild) : '';
        return type ? geneoBoardParentageValue(type) : 'unknown';
    };
    for (const family of merged)
    {
        read('board.families', family.id);
        for (const child of family.children)
        {
            let target = couple.children.find(item => item.personId === child.personId);
            if (!target)
            {
                target = { ...child, parentChildTypes: {} };
                couple.children.push(target);
            }
            target.parentChildTypes = { ...target.parentChildTypes,
                [family.partnerIds[0]]: geneoBoardParentageValue(geneoReviewParentType(family, child, family.partnerIds[0])) };
        }
        families.splice(families.indexOf(family), 1);
    }
    for (const child of couple.children)
        for (const parent of parents)
            if (!child.parentChildTypes?.[parent]) child.parentChildTypes = { ...child.parentChildTypes, [parent]: recordedType(child, parent) };
    const joined = new Set([couple.id, ...merged.map(family => family.id)]);
    const childNodes = new Map();
    const replacedBy = new Map();
    projected['board.connections'] = projected['board.connections'].filter(connection =>
    {
        if (!joined.has(connection.familyId)) return true;
        if (connection.kind !== 'family-child')
            return connection.familyId === couple.id;
        read('board.connections', connection.id);
        connection.familyId = couple.id;
        connection.source = { familyId: couple.id, port: 'bottom' };
        if (childNodes.has(connection.target.nodeId))
        {
            replacedBy.set(connection.id, childNodes.get(connection.target.nodeId));
            return false;
        }
        childNodes.set(connection.target.nodeId, connection.id);
        return true;
    });
    // Lines attached to a merged child line move to the line that stays.
    for (const connection of projected['board.connections'])
        for (const reference of [connection.source, connection.target])
        {
            if (!replacedBy.has(reference?.connectionId)) continue;
            read('board.connections', connection.id);
            reference.connectionId = replacedBy.get(reference.connectionId);
        }
}

function geneoReviewAllRelations(draft)
{
    const relations = [...draft.relations];
    const read = typeof acquireProjectReadModel === 'function' ? acquireProjectReadModel(draft.projectId) : null;
    const peopleIndex = read ? projectPeopleIndex(read) : null;
    const familyIndex = read ? projectFamilyIndex(read) : null;
    const eligibleTreePerson = id =>
    {
        if (!id || ['create', 'skip', 'unlink'].includes(id)) return false;
        const person = peopleIndex ? peopleIndex.rawById.get(id) : sampleData.people.find(item => item.id === id && item.projectId === draft.projectId);
        return Boolean(person && !person.deleted && person.projectId === draft.projectId);
    };
    const boardByTree = new Map(draft.people.map(person => [draft.choices.get(person.id), person.id]).filter(([id]) => eligibleTreePerson(id)));
    const resolvedBoardIds = new Map();
    const resolveBoardId = id =>
    {
        if (boardByTree.has(id)) return boardByTree.get(id);
        if (resolvedBoardIds.has(id)) return resolvedBoardIds.get(id);
        const resolved = geneoReviewTreeBoardPerson(draft, id)?.id || null;
        resolvedBoardIds.set(id, resolved);
        return resolved;
    };
    const sortedPairKey = ids => (ids.length === 2
        ? (ids[0] < ids[1] ? `${ids[0]}\u0000${ids[1]}` : `${ids[1]}\u0000${ids[0]}`)
        : [...ids].sort().join('\u0000'));
    const seenRelationIds = new Set();
    const seenSiblingPairs = new Set();
    const seenPartnerPairs = new Set();
    const seenChildPairs = new Set();
    for (const relation of relations)
    {
        if (relation.id) seenRelationIds.add(relation.id);
        if (relation.type === 'sibling') seenSiblingPairs.add(sortedPairKey(relation.ids));
        else if (relation.type === 'partner') seenPartnerPairs.add(sortedPairKey(relation.ids));
        else if (relation.type === 'child' && relation.ids.length >= 2)
            seenChildPairs.add(`${relation.ids[0]}\u0000${relation.ids.at(-1)}`);
    }
    const families = familyIndex ? familyIndex.families : sampleData.families.filter(item => item.projectId === draft.projectId);
    for (const family of families)
    {
        const parents = geneoReviewFamilyParents(family);
        const children = family.childIds || [];
        if (!parents.length || (!parents.some(id => boardByTree.has(id)) && !children.some(id => boardByTree.has(id)))) continue;
        const boardParents = parents.map(resolveBoardId);
        if (boardParents.some(id => !id)) continue;
        geneoReviewPrepareFamilyIds(draft, family.id);
        const parentMatched = parents.some(id => boardByTree.has(id));
        for (const child of children)
        {
            if (!boardByTree.has(child)) continue;
            const childBoardId = resolveBoardId(child);
            for (const sibling of children)
            {
                if (sibling === child) continue;
                const siblingBoardId = resolveBoardId(sibling);
                if (!siblingBoardId) continue;
                const key = `tree:${family.id}:sibling:${child < sibling ? `${child}:${sibling}` : `${sibling}:${child}`}`;
                const ids = [childBoardId, siblingBoardId];
                const pair = sortedPairKey(ids);
                if (!seenRelationIds.has(key) && !seenSiblingPairs.has(pair))
                {
                    seenRelationIds.add(key);
                    seenSiblingPairs.add(pair);
                    relations.push({ id: key, type: 'sibling', ids, treeIds: [child, sibling], treeFamilyId: family.id, origin: 'tree' });
                }
            }
        }
        if (parents.length === 2 && parentMatched)
        {
            const pair = sortedPairKey(boardParents);
            if (!seenPartnerPairs.has(pair))
            {
                seenPartnerPairs.add(pair);
                relations.push({ id: `tree:${family.id}:partner`, type: 'partner', ids: boardParents, treeIds: parents, treeFamilyId: family.id, origin: 'tree' });
            }
        }
        for (const childId of children)
        {
            const childInBoard = boardByTree.has(childId);
            if (!parentMatched && !childInBoard) continue;
            const child = resolveBoardId(childId);
            if (!child) continue;
            for (let pi = 0; pi < parents.length; pi++)
            {
                const parent = parents[pi];
                if (!boardByTree.has(parent) && !childInBoard) continue;
                const ids = [boardParents[pi], child];
                const childKey = `${ids[0]}\u0000${child}`;
                if (seenChildPairs.has(childKey)) continue;
                seenChildPairs.add(childKey);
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
        const format = options.format || geneoReviewValueText;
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
            }, { context: personDisplayName(getPerson(parentId)),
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
    const rawTextFormat = value => value ? String(value) : geneoReviewDisplay('Empty');
    const eventFields = [
        ['date', 'Date', event => normalizeGenealogyDateInput(event.date ?? emptyGenealogyDate('Exact date')), value => formatGenealogyDateLabel(value) || geneoReviewDisplay('Empty')],
        ['place', 'Place', place, value => geneoPersonPlaceLabel(value) || geneoReviewDisplay('Empty')],
        ['address', 'Address', undefined, rawTextFormat], ['confidence', 'Confidence'],
        ['description', 'Description', undefined, rawTextFormat], ['notes', 'Notes', undefined, rawTextFormat]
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
        const context = geneoReviewDisplay(eventName((left[0] || right[0]).event));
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
            return format ? format(value) !== geneoReviewDisplay('Empty') : Boolean(value);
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
            const displayLabel = key === 'typeLabel' ? geneoReviewDisplay(label)
                : ['Marriage', 'Divorce', 'Engagement', 'Annulment'].includes(name) && ['date', 'place'].includes(key)
                ? geneoReviewDisplay(`${name} ${key}`) : [context, geneoReviewDisplay(label)].join(' · ');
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
            }, { context, displayLabel, format: format || geneoReviewValueText, boardBlocked: !a || differentEvents || (!b && !canInitialize),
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

// The records the review compares, as they were when it opened. Records of the canvas are copied
// at once. Project records are copied when the review first reads them, because it needs few of
// them and a large project has tens of thousands (#921). Once the project has changed, a record
// that was not read before counts as changed and the review asks for a refresh.
const GENEO_REVIEW_BASELINE_DOMAINS = ['people', 'families', 'events', 'archive', 'notes', 'sources'];
const GENEO_REVIEW_CHANGED_RECORD = Object.freeze({ changedSinceOpening: true });

function geneoReviewRecordSnapshot(board)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoReviewRecordSnapshotWithDiagnosticsBody(board);
    return appPerf.geneoMeasure('snapshot', () => geneoReviewRecordSnapshotWithDiagnosticsBody(board), 'syncRefresh');
}

function geneoReviewRecordSnapshotWithDiagnosticsBody(board)
{
    const records = new Map();
    for (const key of ['board.people', 'board.families', 'board.connections', 'board.nodes'])
        for (const record of geneoReviewCollection(key, board) || []) records.set(`${key}:${record.id}`, structuredClone(record));
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    if (trace) appPerf.count(trace, 'snapshotRecords', records.size, true);
    return { board, records, indexes: new Map(), revision: geneoReviewBaselineRevision(board.projectId) };
}

function geneoReviewBaselineRevision(projectId)
{
    const read = acquireProjectReadModel(projectId);
    return `${read.generation}:${read.revisionToken(GENEO_REVIEW_BASELINE_DOMAINS)}`;
}

function geneoReviewBaselineRecord(draft, key, id)
{
    const { board, records, indexes, revision } = draft.baseline;
    const token = `${key}:${id}`;
    if (!records.has(token) && !key.startsWith('board.'))
    {
        if (geneoReviewBaselineRevision(board.projectId) !== revision) return GENEO_REVIEW_CHANGED_RECORD;
        if (!indexes.has(key))
            indexes.set(key, new Map((geneoReviewCollection(key, board) || [])
                .filter(record => record?.projectId === board.projectId).map(record => [record.id, record])));
        records.set(token, structuredClone(indexes.get(key).get(id) || null));
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
        if (trace) appPerf.count(trace, 'snapshotRecords', 1, true);
    }
    return records.get(token) || null;
}

function geneoReviewDraft(board, anchorId)
{
    const diagram = structuredClone(board.diagram);
    const represented = new Set(diagram.nodes.filter(node => node.type === 'person').map(node => node.personId));
    const people = diagram.people.filter(person => represented.has(person.id));
    const draft = { boardId: board.id, projectId: board.projectId, diagram, people, anchorId, activePersonId: anchorId,
        scope: 'board', search: '', type: 'all', focus: '', ticked: new Set(), bulkSide: '', bulkFilled: [], selectMode: false, personMenuOpen: false, relationshipExpanded: new Map(), summaryOpen: false, mobileDetail: false,
        recordIds: [], recordFields: new Map(), recordSignatures: new Map(),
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
    const family = geneoReviewBaselineRecord(draft, 'families', familyId);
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
    }
}

function geneoReviewEnsureSiblingIds(draft, relation)
{
    if (relation?.type !== 'sibling' || !relation.treeFamilyId || relation.treeIds?.length !== 2) return;
    const family = geneoReviewBaselineRecord(draft, 'families', relation.treeFamilyId);
    if (!family || family.projectId !== draft.projectId) return;
    const [a, b] = relation.treeIds;
    const children = family.childIds || [];
    if (!children.includes(a) || !children.includes(b)) return;
    const key = `tree:${family.id}:sibling:${a < b ? `${a}:${b}` : `${b}:${a}`}`;
    if (!draft.treeConnectionIds.has(key)) draft.treeConnectionIds.set(key, createRuntimeId('geneo-connection'));
    if (!draft.treeSubsetFamilyIds.has(key)) draft.treeSubsetFamilyIds.set(key, createRuntimeId('geneo-family'));
}

function geneoReviewTreeBoardPerson(draft, treeId)
{
    const person = geneoReviewBaselineRecord(draft, 'people', treeId);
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
    const read = typeof acquireProjectReadModel === 'function' ? acquireProjectReadModel(draft.projectId) : null;
    const families = read
        ? (parents.length ? projectFamilyIndex(read).partnerFamilies(parents[0]) : projectFamilyIndex(read).families)
        : sampleData.families.filter(family => family.projectId === draft.projectId);
    const candidates = families.filter(family => family.projectId === draft.projectId
        && (relation.type === 'child' ? (family.childIds || []).includes(ids.at(-1)) && parents.every(parent => geneoReviewFamilyParents(family).includes(parent))
            : geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parents].sort())));
    if (relation.type !== 'child' || candidates.length) return candidates;
    return families.filter(family => family.projectId === draft.projectId
        && geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parents].sort()));
}

function geneoReviewPositionIsClear(diagram, x, y, width, height)
{
    if (!Number.isFinite(x) || !Number.isFinite(y)
        || !Number.isFinite(width) || !Number.isFinite(height)) return false;
    const worldLimit = typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000;
    if (x < -worldLimit || y < -worldLimit || x + width > worldLimit || y + height > worldLimit)
        return false;
    return !(diagram?.nodes || []).some(node =>
    {
        if (!node || node.visible === false || node.type === 'panel') return false;
        const rect = typeof geneoLayoutNodeBounds === 'function'
            ? geneoLayoutNodeBounds(node)
            : { left: node.x, top: node.y, right: node.x + node.width, bottom: node.y + node.height };
        if (!rect) return false;
        return x < rect.right + 20 && x + width + 20 > rect.left
            && y < rect.bottom + 20 && y + height + 20 > rect.top;
    });
}

function geneoReviewPlaceTreeCard(draft, diagram, person, relation, treeId, owner)
{
    if (diagram.nodes.some(node => node.type === 'person' && node.personId === person.id)) return;
    const defaults = geneoNodeDefaults('person');
    const style = diagram.personCardDefaults.style;
    const palette = diagram.cardAppearanceDefaults[diagram.canvas.colorPersonCardsByGender ? person.gender : 'neutral'] || diagram.cardAppearanceDefaults.neutral;
    const node = { id: draft.treeNodeIds.get(treeId), type: 'person', personId: person.id, x: 0, y: 0,
        width: defaults.width, height: defaults.height, parentPanelId: null, order: Math.max(0, ...diagram.nodes.map(item => item.order || 0)) + 1,
        visible: true, locked: false, personCard: { heightMode: 'auto' }, appearance: { ...structuredClone(defaults.appearance),
            strokeWidth: palette.strokeWidth, strokePattern: palette.strokePattern, cornerRadius: palette.cornerRadius } };
    node.name = '';
    node.personCard = normalizeGeneographPersonCardOverrides(node.personCard, 'manual', style);
    node.appearance = geneoAppearance(node.appearance, defaults.appearance, 'person');
    // Start from the colors the board shows for this person, so the theme
    // refresh after Apply leaves the card unchanged and Undo stays available.
    for (const key of ['fill', 'stroke', 'text'])
        if (node.appearance[key] && palette?.[key]?.color) node.appearance[key].color = palette[key].color;
    ensureGeneographPersonCardSize(node, diagram);

    const preplanned = draft.syncRelativePositions?.get(treeId);
    let x, y;
    let available = false;
    if (preplanned && Number.isFinite(preplanned.x) && Number.isFinite(preplanned.y))
    {
        const px = diagram.canvas.snapToGrid ? Math.round(preplanned.x / 20) * 20 : preplanned.x;
        const py = diagram.canvas.snapToGrid ? Math.round(preplanned.y / 20) * 20 : preplanned.y;
        if (geneoReviewPositionIsClear(diagram, px, py, node.width, node.height))
        {
            x = px;
            y = py;
            available = true;
        }
    }
    if (!available)
    {
        const anchor = diagram.nodes.find(item => item.type === 'person' && relation.ids.includes(item.personId) && item.personId !== person.id)
            || diagram.nodes.find(item => item.type === 'person' && item.personId === owner);
        const isChild = relation.type === 'child' && relation.ids.at(-1) === person.id;
        x = anchor ? anchor.x + (relation.type === 'partner' ? anchor.width + 80 : 0) : 0;
        y = anchor ? anchor.y + (relation.type === 'child' ? isChild ? anchor.height + 100 : -node.height - 100 : 0) : 0;
        if (diagram.canvas.snapToGrid) { x = Math.round(x / 20) * 20; y = Math.round(y / 20) * 20; }
        // The nearest free spot to the relative, searched outward on the grid.
        const startX = x;
        const startY = y;
        const offsets = [];
        for (let dx = -60; dx <= 60; dx++) for (let dy = -60; dy <= 60; dy++) offsets.push([dx * 40, dy * 40]);
        offsets.sort((a, b) => Math.hypot(a[0], a[1] * 1.5) - Math.hypot(b[0], b[1] * 1.5));
        for (const [dx, dy] of offsets)
        {
            if (!geneoReviewPositionIsClear(diagram, startX + dx, startY + dy, node.width, node.height)) continue;
            x = startX + dx;
            y = startY + dy;
            available = true;
            break;
        }
    }
    if (!available) return false;
    node.x = x;
    node.y = y;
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

function createGeneoTreePreviewProjection(previewBuild)
{
    const { draft, board, result, fail } = previewBuild;
    const canonicalKeys = new Set(['people', 'families', 'events', 'archiveFiles', 'notes', 'sourceLinks']);
    const modelRead = typeof acquireProjectReadModel === 'function' ? acquireProjectReadModel(draft.projectId) : null;
    const peopleIndex = modelRead ? projectPeopleIndex(modelRead) : null;
    const familyIndex = modelRead ? projectFamilyIndex(modelRead) : null;
    const projected = {
        people: peopleIndex ? [...peopleIndex.rawById.values()] : sampleData.people.filter(person => person.projectId === draft.projectId),
        families: familyIndex ? [...familyIndex.families] : sampleData.families.filter(family => family.projectId === draft.projectId),
        'board.people': structuredClone(board.diagram.people), 'board.families': structuredClone(board.diagram.families),
        'board.connections': structuredClone(board.diagram.connections), 'board.nodes': structuredClone(board.diagram.nodes)
    };
    const projectedPeopleById = new Map(projected.people.map(record => [record.id, record]));
    const projectedFamiliesById = new Map();
    const projectedFamiliesByParent = new Map();
    const projectedFamiliesByChild = new Map();
    const addToIndexSet = (index, key, value) =>
    {
        if (!key) return;
        let bucket = index.get(key);
        if (!bucket) { bucket = new Set(); index.set(key, bucket); }
        bucket.add(value);
    };
    const indexProjectedFamily = family =>
    {
        if (!family) return;
        if (family.id) projectedFamiliesById.set(family.id, family);
        for (const parentId of geneoReviewFamilyParents(family)) addToIndexSet(projectedFamiliesByParent, parentId, family);
        for (const childId of family.childIds || []) addToIndexSet(projectedFamiliesByChild, childId, family);
    };
    for (const family of projected.families) indexProjectedFamily(family);
    const projectedBoardPeopleById = new Map(projected['board.people'].map(record => [record.id, record]));
    const projectedBoardFamiliesById = new Map(projected['board.families'].map(record => [record.id, record]));
    const projectedBoardNodesByPersonId = new Map();
    for (const node of projected['board.nodes'])
        if (node?.personId && !projectedBoardNodesByPersonId.has(node.personId)) projectedBoardNodesByPersonId.set(node.personId, node);
    const boardFamiliesByChild = new Map();
    const indexBoardFamilyChild = (family, childId) => addToIndexSet(boardFamiliesByChild, childId, family);
    for (const family of projected['board.families'])
        for (const child of family.children || []) indexBoardFamilyChild(family, child.personId);
    const boardSiblingsFast = ids =>
    {
        if (!ids.length) return projected['board.families'].length > 0;
        const firstFamilies = boardFamiliesByChild.get(ids[0]);
        if (!firstFamilies?.size) return false;
        for (const family of firstFamilies)
            if (ids.every(id => family.children.some(child => child.personId === id))) return true;
        if (ids.length !== 2) return false;
        const secondFamilies = boardFamiliesByChild.get(ids[1]);
        if (!secondFamilies?.size) return false;
        const firstParents = new Set();
        for (const family of firstFamilies) for (const parentId of family.partnerIds || []) firstParents.add(parentId);
        if (!firstParents.size) return false;
        for (const family of secondFamilies)
            if ((family.partnerIds || []).some(parentId => firstParents.has(parentId))) return true;
        return false;
    };
    // Canonical records are shared for reads and detached at the actual write site.
    const owned = new WeakSet();
    const appendRecord = (key, record) =>
    {
        projected[key].push(record);
        owned.add(record);
        if (key === 'people') projectedPeopleById.set(record.id, record);
        else if (key === 'families') indexProjectedFamily(record);
        return record;
    };
    const writableRecord = (key, record) =>
    {
        if (owned.has(record)) return record;
        const detached = structuredClone(record);
        const index = projected[key].indexOf(record);
        if (index >= 0) projected[key][index] = detached;
        owned.add(detached);
        if (key === 'people') projectedPeopleById.set(detached.id, detached);
        else if (key === 'families')
        {
            for (const parentId of geneoReviewFamilyParents(record)) projectedFamiliesByParent.get(parentId)?.delete(record);
            for (const childId of record.childIds || []) projectedFamiliesByChild.get(childId)?.delete(record);
            indexProjectedFamily(detached);
        }
        return detached;
    };
    const touchedPeople = new Set();
    const touchedFamilies = new Set();
    const fieldFamilies = new Map();
    const relationshipDateChecks = new Map();
    const liveCollections = new Map();
    const liveRecord = (key, id) =>
    {
        if (!id) return null;
        let byId = liveCollections.get(key);
        if (!byId)
        {
            byId = new Map();
            for (const record of geneoReviewCollection(key, board) || [])
                if (record && !byId.has(record.id)) byId.set(record.id, record);
            liveCollections.set(key, byId);
        }
        return byId.get(id) || null;
    };
    const reads = new Set();
    const read = (key, id) =>
    {
        if (!id) return;
        const token = `${key}:${id}`;
        if (reads.has(token)) return;
        reads.add(token);
        const before = geneoReviewBaselineRecord(draft, key, id);
        const current = liveRecord(key, id);
        if (!geneoReviewEqual(before, current)) fail('A reviewed record changed. Refresh the review to keep your choices and compare the latest values.');
    };
    const operation = (personId, type, label, extras = {}) => result.operations.push({ personId, type, label, ...extras });
    const draftPeopleById = new Set(draft.people.map(person => person.id));
    const draftFamiliesById = new Map((draft.diagram?.families || []).map(family => [family.id, family]));
    const draftConnectionsById = new Map((draft.diagram?.connections || []).map(connection => [connection.id, connection]));
    const boardDiagramFamilyIds = new Set((board.diagram.families || []).map(family => family.id));
    const relationsByPersonDraft = new Map();
    for (const relation of result.relations)
        for (const id of new Set(relation.ids)) addToIndexSet(relationsByPersonDraft, id, relation);
    const hasStagedRelationForPerson = id =>
    {
        const list = relationsByPersonDraft.get(id);
        if (!list) return false;
        for (const relation of list) if (draft.relationChoices.has(relation.id)) return true;
        return false;
    };
    Object.assign(previewBuild, {
        canonicalKeys,
        projected,
        projectedPeopleById,
        projectedFamiliesById,
        projectedFamiliesByParent,
        projectedFamiliesByChild,
        addToIndexSet,
        projectedBoardPeopleById,
        projectedBoardFamiliesById,
        projectedBoardNodesByPersonId,
        indexBoardFamilyChild,
        boardSiblingsFast,
        appendRecord,
        writableRecord,
        touchedPeople,
        touchedFamilies,
        fieldFamilies,
        relationshipDateChecks,
        liveRecord,
        read,
        operation,
        draftPeopleById,
        draftFamiliesById,
        draftConnectionsById,
        boardDiagramFamilyIds,
        hasStagedRelationForPerson
    });
}

function mapGeneoTreePreviewPeople(previewBuild)
{
    const {
        draft,
        board,
        result,
        fail,
        projectedPeopleById,
        projectedBoardPeopleById,
        appendRecord,
        writableRecord,
        touchedPeople,
        liveRecord,
        read,
        operation,
        hasStagedRelationForPerson
    } = previewBuild;
    const used = new Map();
    const mappingByTreeId = new Map();
    for (const person of board.diagram.people)
    {
        const chosen = draft.choices.has(person.id) ? draft.choices.get(person.id) : person.treePersonId;
        const treeId = chosen === 'create' ? draft.newIds.get(person.id) : chosen && !['skip', 'unlink'].includes(chosen) ? chosen : '';
        if (!treeId) continue;
        const treeRec = chosen === 'create' ? null : projectedPeopleById.get(treeId);
        if (chosen !== 'create' && (!treeRec || treeRec.deleted || treeRec.projectId !== draft.projectId))
        {
            if (draft.fields.get(person.id)?.size || treeId !== person.treePersonId || hasStagedRelationForPerson(person.id))
                fail('Choose an available person in this project.', person.id);
            continue;
        }
        if (used.has(treeId) && used.get(treeId) !== person.id)
            fail('This Tree person is already represented on the board. Locate the existing person instead.', person.id);
        used.set(treeId, person.id);
        result.mapping.set(person.id, treeId);
        mappingByTreeId.set(treeId, person.id);
    }
    for (const person of draft.people)
    {
        const choice = draft.choices.get(person.id);
        const treeId = result.mapping.get(person.id);
        const fields = draft.fields.get(person.id) || new Map();
        const changedIdentity = choice === 'create' || choice === 'unlink' && Boolean(person.treePersonId) || Boolean(treeId && treeId !== person.treePersonId);
        if (!changedIdentity && !fields.size) continue;
        read('board.people', person.id);
        const boardPerson = projectedBoardPeopleById.get(person.id);
        if (!boardPerson) { fail('Reviewed person is no longer available.', person.id); continue; }
        if (choice === 'unlink')
        {
            if (fields.size || hasStagedRelationForPerson(person.id))
            { fail('Remove this person’s selected transfers before unlinking, or keep the link.', person.id); continue; }
            boardPerson.treePersonId = null;
            boardPerson.syncState = 'local';
            operation(person.id, 'identity', 'Unlink from Family Tree');
            continue;
        }
        let tree = projectedPeopleById.get(treeId);
        if (tree && (tree.deleted || tree.projectId !== draft.projectId)) tree = null;
        if (choice === 'create')
        {
            if (projectedPeopleById.has(treeId) || liveRecord('people', treeId)) { fail('A new person ID is already in use.', person.id); continue; }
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
            const originalTree = liveRecord('people', treeId);
            const from = source === 'board' ? person : originalTree;
            if (!from) { fail('The selected fact is unavailable.', person.id); continue; }
            const value = geneoReviewFact(from, key);
            const target = source === 'board' ? tree : boardPerson;
            if (geneoReviewFactEquals(key, value, geneoReviewFact(target, key))) continue;
            if (source === 'board') tree = writableRecord('people', tree);
            geneoReviewSetFact(source === 'board' ? tree : target, key, value);
            if (source === 'board') touchedPeople.add(treeId);
            operation(person.id, 'fact', GENEO_REVIEW_FACTS.find(([field]) => field === key)[1],
                { key, source, clear: geneoReviewFactEmpty(value), value: geneoReviewFactText(from, key, source), destination: source === 'board' ? 'In Family Tree' : 'On board' });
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
    Object.assign(previewBuild, { mappingByTreeId });
}

function stageGeneoTreePreviewRelations(previewBuild)
{
    const {
        draft,
        board,
        result,
        fail,
        projected,
        projectedPeopleById,
        projectedFamiliesById,
        projectedFamiliesByParent,
        projectedFamiliesByChild,
        addToIndexSet,
        projectedBoardPeopleById,
        projectedBoardFamiliesById,
        projectedBoardNodesByPersonId,
        indexBoardFamilyChild,
        boardSiblingsFast,
        appendRecord,
        writableRecord,
        touchedFamilies,
        fieldFamilies,
        relationshipDateChecks,
        liveRecord,
        read,
        operation,
        draftPeopleById,
        draftFamiliesById,
        draftConnectionsById,
        boardDiagramFamilyIds,
        mappingByTreeId
    } = previewBuild;
    const personFamiliesMatched = (parentIds, childId) =>
    {
        const pool = parentIds.length ? (projectedFamiliesByParent.get(parentIds[0]) || [])
            : childId ? (projectedFamiliesByChild.get(childId) || []) : projected.families;
        return [...pool];
    };
    for (const originalRelation of result.relations)
    {
        let relation = originalRelation;
        const owner = draft.relationReviewers?.get(relation.id) || (relation.ids.includes(draft.anchorId) ? draft.anchorId
            : relation.ids.find(id => draftPeopleById.has(id)) || draft.anchorId);
        const automatic = geneoReviewAutomaticParentLink(draft, relation) && relation.ids.some(id => draft.choices.get(id) === 'create');
        const decision = automatic ? 'board' : draft.relationChoices.get(relation.id);
        const configuredType = draft.transferTypes?.get(relation.id);
        if (decision && configuredType && !(relation.type === 'partner' ? ADD_PERSON_RELATIONSHIP_TYPES : PARENT_CHILD_RELATIONSHIP_TYPES).includes(configuredType))
        { fail('The selected relationship choice is unavailable.', owner, relation.id); continue; }
        const clears = [];
        let ids = relation.ids.map(id => result.mapping.get(id));
        if (relation.origin === 'tree')
        {
            const siblingExists = relation.type === 'sibling' && boardSiblingsFast(relation.ids);
            if (siblingExists && !decision) { result.statuses.set(relation.id, 'Same relationship'); continue; }
            result.statuses.set(relation.id, 'Not connected on board');
            if (!decision) continue;
            if (relation.type === 'sibling') geneoReviewEnsureSiblingIds(draft, relation);
            if (relation.treeIds)
            {
                if (relation.type === 'child' && relation.treeIds.length > 2)
                {
                    const missingParent = relation.treeIds.slice(0, -1).some(id => !projectedBoardNodesByPersonId.has(geneoReviewTreeBoardPerson(draft, id)?.id)
                        && !projectedBoardNodesByPersonId.has(mappingByTreeId.get(id)));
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
                    const tree = projectedPeopleById.get(treeId);
                    if (!tree || tree.projectId !== draft.projectId || tree.deleted) { fail('Choose an available person in this project.', owner, relation.id); continue; }
                    const mapped = mappingByTreeId.get(treeId);
                    if (mapped && mapped !== personId)
                    { relation = { ...relation, ids: relation.ids.map((id, slot) => slot === index ? mapped : id) }; continue; }
                    if (draft.choices.get(personId) === 'unlink')
                    { fail('Keep this person linked before adding their Tree relationship.', personId, relation.id); continue; }
                    let person = projectedBoardPeopleById.get(personId);
                    if (!person)
                    {
                        person = structuredClone(geneoReviewTreeBoardPerson(draft, treeId));
                        projected['board.people'].push(person);
                        projectedBoardPeopleById.set(person.id, person);
                    }
                    const noCard = !projectedBoardNodesByPersonId.has(personId);
                    if (noCard)
                    {
                        const diagram = { ...board.diagram, people: projected['board.people'], nodes: projected['board.nodes'], families: projected['board.families'], connections: projected['board.connections'] };
                        if (!geneoReviewPlaceTreeCard(draft, diagram, person, relation, treeId, owner))
                        { fail('There is no clear space for this card. Make room on the board and try again.', owner, relation.id); continue; }
                        const createdNode = projected['board.nodes'].at(-1);
                        if (createdNode?.personId && !projectedBoardNodesByPersonId.has(createdNode.personId))
                            projectedBoardNodesByPersonId.set(createdNode.personId, createdNode);
                        operation(owner, 'boardPerson', 'Add person to board', { addedPersonId: person.id, treeId, relationId: relation.id });
                    }
                    result.mapping.set(personId, treeId);
                    mappingByTreeId.set(treeId, personId);
                }
                ids = relation.ids.map(id => result.mapping.get(id));
            }
            if (decision !== 'tree' || !ids.every(Boolean))
            { fail('Choose a Family Tree record for each person in this relationship.', relation.ids.at(-1), relation.id); continue; }
            if (relation.ids.some(id => projectedBoardNodesByPersonId.get(id)?.type !== 'person'))
            { fail('There is no clear space for this card. Make room on the board and try again.', owner, relation.id); continue; }
            const treeFamily = projectedFamiliesById.get(relation.treeFamilyId);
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
                    projectedBoardFamiliesById.set(family.id, family);
                }
                for (let index = 0; index < relation.ids.length; index++)
                {
                    if (family.children.some(child => child.personId === relation.ids[index])) continue;
                    const types = geneoReviewFamilyParents(treeFamily).map(parent => parentChildRelationshipType(treeFamily, parent, ids[index]));
                    const type = draft.transferTypes.get(relation.id) || (new Set(types).size === 1 ? types[0] : '');
                    if (!type) fail('Choose relationship type', owner, relation.id);
                    else
                    {
                        family.children.push({ personId: relation.ids[index], parentageType: geneoBoardParentageValue(type) });
                        indexBoardFamilyChild(family, relation.ids[index]);
                    }
                }
                const [first, second] = relation.ids.map(id => projectedBoardNodesByPersonId.get(id));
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
                projectedBoardFamiliesById.set(family.id, family);
            }
            else read('board.families', family.id);
            const nodeFor = id => { const n = projectedBoardNodesByPersonId.get(id); return n?.type === 'person' ? n : null; };
            let source, target;
            if (relation.type === 'partner')
            {
                if (!boardDiagramFamilyIds.has(family.id))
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
                    if (!boardDiagramFamilyIds.has(family.id)) geneoReviewCopyRelationship(treeFamily, family);
                    projected['board.connections'].push({ id: draft.treeConnectionIds.get(`tree:${treeFamily.id}:partner`), kind: 'family-partner', familyId: family.id,
                        source: { nodeId: first.id, port: 'right' }, target: { nodeId: second.id, port: 'left' }, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
                }
                const types = ids.slice(0, -1).map(id => draft.transferTypes?.get(relation.id) || parentChildRelationshipType(treeFamily, id, ids.at(-1)));
                if (projected['board.families'].some(other => other.id !== family.id && other.children.some(child => child.personId === relation.ids.at(-1))
                    && other.partnerIds.some(parent => parents.includes(parent))))
                { fail('A parent link already exists on the board. Review it separately instead of replacing its family.', relation.ids.at(-1), relation.id); continue; }
                const childId = relation.ids.at(-1);
                if (!family.children.some(child => child.personId === childId))
                {
                    family.children.push({ personId: childId, parentageType: geneoBoardParentageValue(types[0]),
                        parentChildTypes: Object.fromEntries(parents.map((parent, index) =>
                            [parent, geneoBoardParentageValue(types[index])])) });
                    indexBoardFamilyChild(family, childId);
                }
                source = parents.length === 2 ? { familyId: family.id, port: 'bottom' } : { nodeId: nodeFor(parents[0]).id, port: 'bottom' };
                target = { nodeId: nodeFor(relation.ids.at(-1)).id, port: 'top' };
            }
            if (!projected['board.connections'].some(connection => connection.kind === (relation.type === 'partner' ? 'family-partner' : 'family-child') && connection.familyId === family.id && (relation.type === 'partner' || connection.target.nodeId === target.nodeId)))
                projected['board.connections'].push({ id: draft.treeConnectionIds.get(relation.id), kind: relation.type === 'partner' ? 'family-partner' : 'family-child',
                    familyId: family.id, source, target, name: '', visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
            const representedChild = draftPeopleById.has(relation.ids.at(-1));
            operation(representedChild ? relation.ids.at(-1) : owner, 'relationship', 'Family connections', { relationId: relation.id, ids: relation.ids, source: 'tree', clears });
            continue;
        }
        const source = draftFamiliesById.get(relation.familyId);
        // A child drawn under a couple belongs to the couple's family, so each
        // parent's link looks for (or makes) one family with both parents. The
        // other parent counts when their link is also being added or the
        // Family Tree already has it.
        const treeChild = relation.type === 'child' ? ids.at(-1) : '';
        const otherParentLinked = id =>
        {
            const treeId = result.mapping.get(id);
            return Boolean(treeId) && [...(projectedFamiliesByChild.get(treeChild) || [])].some(family => geneoReviewFamilyParents(family).includes(treeId));
        };
        const boardParents = relation.type === 'child' && source
            ? source.partnerIds.filter(id => id === relation.ids[0] || result.mapping.get(id) && (otherParentLinked(id) || geneoReviewAddsParentLink(draft,
                result.relations.find(item => item.id === `${source.id}:child:${relation.ids.at(-1)}:parent:${id}`))))
            : relation.ids.slice(0, -1);
        const parentIds = relation.type === 'child' ? boardParents.map(id => result.mapping.get(id)) : ids;
        const complete = ids.every(Boolean);
        const candidatePool = relation.type === 'sibling' || !complete ? [] : personFamiliesMatched(parentIds, ids.at(-1));
        const sameParents = family => geneoReviewEqual(geneoReviewFamilyParents(family).sort(), [...parentIds].sort());
        const exactFamilies = candidatePool.filter(family => family.projectId === draft.projectId && sameParents(family));
        const connectedFamilies = relation.type === 'child' && complete
            ? candidatePool.filter(family => family.projectId === draft.projectId && (family.childIds || []).includes(ids.at(-1))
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
        if (!target && relation.type === 'child' && complete)
        {
            const candidates = (projectedFamiliesByParent.get(parentIds[0]) ? [...projectedFamiliesByParent.get(parentIds[0])] : [])
                .filter(family => family.projectId === draft.projectId && (family.childIds || []).includes(ids.at(-1))
                    && parentIds.every(id => geneoReviewFamilyParents(family).includes(id)));
            target = candidates.length === 1 ? candidates[0] : candidates.find(family => family.id === draft.treeFamilyChoices?.get(relation.id)) || null;
            ambiguousFamily = candidates.length > 1 && !target;
        }
        // The child already hangs under the other parent alone, as when one parent
        // was added in an earlier Sync: that family gains this parent instead of
        // the child getting a second family.
        const coupleChildren = new Set((source?.children || []).map(child => result.mapping.get(child.personId)).filter(Boolean));
        const halfFamily = !target && relation.type === 'child' && complete && parentIds.length === 2
            ? geneoReviewHalfFamily([...(projectedFamiliesByChild.get(treeChild) || [])], draft.projectId, parentIds.filter(id => id !== ids[0]), coupleChildren) : null;
        if (halfFamily)
        {
            result.statuses.set(relation.id, 'Not connected in Tree');
            if (!decision) continue;
            if (decision !== 'board') { fail('The selected relationship choice is unavailable.', relation.ids.at(-1), relation.id); continue; }
            const type = draft.transferTypes?.get(relation.id) || draft.parentTypes.get(relation.id)
                || geneoReviewParentType(source, source.children.find(item => item.personId === relation.ids.at(-1)), relation.ids[0]);
            if (!type) { fail('The recorded parentage type is unavailable.', relation.ids.at(-1), relation.id); continue; }
            for (const id of relation.ids) { read('board.people', id); read('people', result.mapping.get(id)); }
            read('board.families', source.id);
            read('families', halfFamily.id);
            target = writableRecord('families', halfFamily);
            if (target.partnerAId) target.partnerBId = ids[0];
            else target.partnerAId = ids[0];
            addToIndexSet(projectedFamiliesByParent, ids[0], target);
            target.parentChildTypes = { ...(target.parentChildTypes || {}), [`${ids[0]}|${treeChild}`]: type };
            geneoReviewCopyRelationship(source, target);
            touchedFamilies.add(target.id);
            operation(relation.ids.at(-1), 'relationship', 'Family connections', { relationId: relation.id, ids: relation.ids, source: decision, clears });
            continue;
        }
        const connectionExists = target && (relation.type !== 'child' || (target.childIds || []).includes(ids.at(-1)));
        // The other parent's link already put the child in this couple's family.
        const storedParents = target && liveRecord('families', target.id);
        if (connectionExists && relation.type === 'child' && boardParents.length > 1 && touchedFamilies.has(target.id)
            && !((storedParents?.childIds || []).includes(ids.at(-1)) && geneoReviewFamilyParents(storedParents).includes(ids[0])))
        {
            result.statuses.set(relation.id, 'Not connected in Tree');
            continue;
        }
        const storedTreeFamily = target && liveRecord('families', target.id);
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
            const boardFamily = projectedBoardFamiliesById.get(source.id);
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
        let matches = false;
        if (relation.type === 'sibling' && complete)
        {
            const familiesA = projectedFamiliesByChild.get(ids[0]);
            if (familiesA?.size)
            {
                for (const fam of familiesA)
                    if (ids.every(id => (fam.childIds || []).includes(id))) { matches = true; break; }
                if (!matches && ids.length === 2)
                {
                    const familiesB = projectedFamiliesByChild.get(ids[1]);
                    if (familiesB?.size)
                    {
                        const parentsA = new Set();
                        for (const fam of familiesA) for (const pid of geneoReviewFamilyParents(fam)) parentsA.add(pid);
                        for (const fam of familiesB)
                            if (geneoReviewFamilyParents(fam).some(pid => parentsA.has(pid))) { matches = true; break; }
                    }
                }
            }
        }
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
            const parentFamily = projectedFamiliesById.get(familyId);
            target = parentFamily && parentFamily.projectId === draft.projectId ? parentFamily : null;
            if (!target || !(target.childIds || []).some(id => ids.includes(id)))
            { fail('Choose the recorded parent family for these siblings.', relation.ids.at(-1), relation.id); continue; }
            read('families', target.id);
            if (decision !== 'board') { fail('Choose the board relationship to add this sibling.', relation.ids.at(-1), relation.id); continue; }
            if (onlyParent)
            {
                if (!geneoReviewFamilyParents(parentFamily).includes(onlyParent))
                { fail('Choose the recorded parent family for these siblings.', relation.ids.at(-1), relation.id); continue; }
                target = [...(projectedFamiliesByParent.get(onlyParent) || [])].find(family => family.projectId === draft.projectId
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
                    addToIndexSet(projectedFamiliesByChild, childId, target);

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
                addToIndexSet(projectedFamiliesByChild, other, target);

                target.parentChildTypes = target.parentChildTypes || {};
                const connection = draftConnectionsById.get(relation.id);
                const type = draft.transferTypes?.get(relation.id) || draft.parentTypes.get(relation.id) || PARENT_CHILD_RELATIONSHIP_TYPES.find(item => item.toLowerCase() === String(connection?.parentageType || '').toLowerCase());
                if (!type) { fail('The recorded parentage type is unavailable.', relation.ids.at(-1), relation.id); continue; }
                for (const parent of selectedParents) target.parentChildTypes[`${parent}|${other}`] = type;
                touchedFamilies.add(target.id);
            }
        }
        else if (decision === 'board')
        {
            // A couple added after one of them already has a one-parent family for
            // their child: that family gains the other partner.
            if (!target && relation.type === 'partner')
            {
                const half = geneoReviewHalfFamily(ids.flatMap(id => [...(projectedFamiliesByParent.get(id) || [])]), draft.projectId, ids, coupleChildren);
                if (half)
                {
                    read('families', half.id);
                    target = writableRecord('families', half);
                    const added = ids.find(id => !geneoReviewFamilyParents(target).includes(id));
                    if (target.partnerAId) target.partnerBId = added;
                    else target.partnerAId = added;
                    addToIndexSet(projectedFamiliesByParent, added, target);
                    const addedBoard = relation.ids[ids.indexOf(added)];
                    for (const childId of target.childIds)
                    {
                        const boardChild = [...result.mapping].find(([, treeId]) => treeId === childId)?.[0];
                        const type = geneoReviewParentType(source, source.children.find(item => item.personId === boardChild), addedBoard);
                        if (type) target.parentChildTypes = { ...(target.parentChildTypes || {}), [`${added}|${childId}`]: type };
                    }
                }
            }
            if (!target)
            {
                const key = relation.type === 'child' && boardParents.length === 1 ? JSON.stringify([source.id, relation.ids[0]]) : source.id;
                const id = draft.familyIds.get(key);
                target = projectedFamiliesById.get(id);
                if (!target)
                {
                    target = geneoReviewNewFamily(id, draft.projectId, parentIds);
                    // A couple's family made for their child keeps the couple's relationship.
                    if (relation.type === 'child' && parentIds.length === 2) geneoReviewCopyRelationship(source, target);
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
                addToIndexSet(projectedFamiliesByChild, childId, target);

                target.parentChildTypes = target.parentChildTypes || {};
                const child = source.children.find(item => item.personId === relation.ids.at(-1));
                parentIds.forEach((parentId, index) =>
                {
                    const type = draft.transferTypes?.get(relation.id) || draft.parentTypes.get(relation.id) || geneoReviewParentType(source, child, boardParents[index]);
                    if (!type) fail('The recorded parentage type is unavailable.', relation.ids.at(-1), relation.id);
                    else target.parentChildTypes[`${parentId}|${childId}`] = type;
                });
                // The child now has both parents here, so it leaves a family that
                // held it under only one of them.
                if (parentIds.length === 2)
                    for (const family of [...(projectedFamiliesByChild.get(childId) || [])])
                    {
                        const parents = geneoReviewFamilyParents(family);
                        if (family.id === target.id || parents.length !== 1 || !parentIds.includes(parents[0])) continue;
                        read('families', family.id);
                        const left = writableRecord('families', family);
                        left.childIds = left.childIds.filter(id => id !== childId);
                        delete left.parentChildTypes?.[`${parents[0]}|${childId}`];
                        projectedFamiliesByChild.get(childId)?.delete(left);
                        touchedFamilies.add(left.id);
                    }
            }
            touchedFamilies.add(target.id);
        }
        else { fail('The selected relationship choice is unavailable.'); continue; }
        operation(relation.ids.at(-1), 'relationship', 'Family connections', { relationId: relation.id, ids: relation.ids, source: decision, clears });
    }
}

function validateGeneoTreePreviewAncestry(previewBuild)
{
    const {
        draft,
        result,
        fail,
        projected,
        projectedPeopleById,
        projectedFamiliesById,
        projectedFamiliesByChild,
        touchedPeople,
        touchedFamilies,
        fieldFamilies,
        relationshipDateChecks,
        read
    } = previewBuild;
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
        && ['child', 'partner'].includes(relation.type) && draft.relationChoices.get(relation.id) === 'tree').map(relation => relation.treeFamilyId));
    for (const id of importedFamilies)
    {
        const family = projectedFamiliesById.get(id);
        if (family) geneoReviewCoalesceBoardParents(draft, projected, result.mapping, family, read);
    }
    // Validate the projected ancestry, including existing links, without invoking live mutators.
    const ancestry = new Map();
    if (touchedFamilies.size)
    {
        for (const family of projected.families)
        {
            for (const child of family.childIds || [])
            {
                if (!ancestry.has(child)) ancestry.set(child, new Set());
                for (const parent of geneoReviewFamilyParents(family)) ancestry.get(child).add(parent);
            }
        }
        if (projectParentCycle(projectedPeopleById, projected.families, geneoReviewFamilyParents, family => family.childIds))
            fail('This connection would create a relationship loop.');
    }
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
    for (const familyId of touchedFamilies)
    {
        const family = projectedFamiliesById.get(familyId);
        if (!family) continue;
        const [a, b] = geneoReviewFamilyParents(family);
        if (a && b && (hasAncestor(ancestry, a, b) || hasAncestor(ancestry, b, a))) fail('Direct ancestors cannot be partners.');
    }
    for (const relation of result.relations.filter(item => item.origin === 'tree' && ['partner', 'sibling'].includes(item.type) && draft.relationChoices.get(item.id) === 'tree'))
    {
        const [a, b] = relation.ids;
        if (hasAncestor(boardAncestors, a, b) || hasAncestor(boardAncestors, b, a)) fail(relation.type === 'partner' ? 'Direct ancestors cannot be partners.' : 'Direct ancestors cannot be siblings.');
    }
    for (const familyId of new Set([...touchedFamilies, ...fieldFamilies.keys()]))
    {
        const family = projectedFamiliesById.get(familyId);
        if (!family) continue;
        for (const id of [...geneoReviewFamilyParents(family), ...(family.childIds || [])])
        {
            const person = projectedPeopleById.get(id);
            if (!person || person.deleted || person.projectId !== draft.projectId) fail('Choose an available person in this project.');
            if (touchedFamilies.has(family.id)) touchedPeople.add(id);
        }
        for (const child of family.childIds || [])
        {
            const biological = new Set();
            for (const item of projectedFamiliesByChild.get(child) || [])
            {
                if (item.projectId !== draft.projectId) continue;
                for (const parent of geneoReviewFamilyParents(item))
                    if (parentChildRelationshipType(item, parent, child) === 'Biological') biological.add(parent);
            }
            const genders = [...biological].map(id => projectedPeopleById.get(id)?.gender);
            if (biological.size > 2 || genders.filter(gender => gender === 'male').length > 1 || genders.filter(gender => gender === 'female').length > 1)
                fail('The biological parents conflict with an existing parent family. Review the parentage type.');
        }
    }
}

function projectGeneoTreePreviewEvents(previewBuild)
{
    const {
        draft,
        fail,
        projected,
        projectedPeopleById,
        projectedFamiliesById,
        projectedFamiliesByParent,
        projectedFamiliesByChild,
        touchedPeople,
        touchedFamilies,
        fieldFamilies,
        liveRecord
    } = previewBuild;
    const projectEvents = (touchedPeople.size || touchedFamilies.size || fieldFamilies.size)
        ? sampleData.events.filter(event => event?.projectId === draft.projectId)
        : null;
    const affectedEvent = event => touchedFamilies.has(event.familyId) || (!fieldFamilies.has(event.familyId)
        && [...(event.personIds || []), ...(event.relatedPersonIds || [])].some(id => touchedPeople.has(id)));
    if (touchedPeople.size || touchedFamilies.size)
    {
        const scopedFamilyIds = new Set(touchedFamilies);
        for (const pid of touchedPeople)
        {
            for (const fam of projectedFamiliesByParent.get(pid) || []) scopedFamilyIds.add(fam.id);
            for (const fam of projectedFamiliesByChild.get(pid) || []) scopedFamilyIds.add(fam.id);
        }
        const scopedPersonIds = new Set(touchedPeople);
        const scopedFamilies = [];
        for (const fid of scopedFamilyIds)
        {
            const fam = projectedFamiliesById.get(fid);
            if (!fam) continue;
            scopedFamilies.push(structuredClone(fam));
            for (const pid of geneoReviewFamilyParents(fam)) scopedPersonIds.add(pid);
            for (const cid of fam.childIds || []) scopedPersonIds.add(cid);
        }
        const scopedPeople = [];
        for (const pid of scopedPersonIds)
        {
            const person = projectedPeopleById.get(pid);
            if (person) scopedPeople.push(structuredClone(person));
        }
        const rebuilt = buildSampleEvents({ people: scopedPeople, families: scopedFamilies, places: sampleData.places });
        projected.events = [...projectEvents.filter(event => !affectedEvent(event)), ...rebuilt.filter(affectedEvent)];
        const eventProjects = new Map(projected.events.map(event => [event.id, event.projectId]));
        const removed = new Set(projectEvents.filter(event => affectedEvent(event) && !eventProjects.has(event.id)).map(event => event.id));
        const projectArchiveFiles = (sampleData.archiveFiles || []).filter(record => record?.projectId === draft.projectId);
        const projectNotes = (sampleData.notes || []).filter(record => record?.projectId === draft.projectId);
        const projectSourceLinks = (sampleData.sourceLinks || []).filter(record => record?.projectId === draft.projectId);
        projected.archiveFiles = projectEventReferences(projectArchiveFiles, eventProjects);
        projected.notes = projectEventReferences(projectNotes, eventProjects);
        projected.sourceLinks = projectSourceLinks.filter(link => !(link.targetType === 'event' && removed.has(link.targetId)));
    }
    if (fieldFamilies.size)
    {
        const fieldFamilyIds = [...fieldFamilies.keys()];
        const beforePeople = [];
        const beforeFamilies = [];
        const afterPeople = [];
        const afterFamilies = [];
        const seenBeforePeople = new Set();
        const seenAfterPeople = new Set();
        for (const fid of fieldFamilyIds)
        {
            const rawFam = liveRecord('families', fid);
            if (rawFam)
            {
                beforeFamilies.push(structuredClone(rawFam));
                for (const pid of geneoReviewFamilyParents(rawFam))
                {
                    if (seenBeforePeople.has(pid)) continue;
                    seenBeforePeople.add(pid);
                    const p = liveRecord('people', pid);
                    if (p) beforePeople.push(structuredClone(p));
                }
            }
            const nextFam = projectedFamiliesById.get(fid);
            if (nextFam)
            {
                afterFamilies.push(structuredClone(nextFam));
                for (const pid of geneoReviewFamilyParents(nextFam))
                {
                    if (seenAfterPeople.has(pid)) continue;
                    seenAfterPeople.add(pid);
                    const p = projectedPeopleById.get(pid);
                    if (p) afterPeople.push(structuredClone(p));
                }
            }
        }
        const before = buildSampleEvents({ people: beforePeople, families: beforeFamilies, places: sampleData.places });
        const after = buildSampleEvents({ people: afterPeople, families: afterFamilies, places: sampleData.places });
        projected.events ||= [...projectEvents];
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
}

function collectGeneoTreePreviewPatches(previewBuild)
{
    const {
        draft,
        board,
        result,
        canonicalKeys,
        projected,
        touchedPeople,
        touchedFamilies,
        fieldFamilies,
        read
    } = previewBuild;
    for (const [key, after] of Object.entries(projected))
    {
        const rawBefore = geneoReviewCollection(key, board) || [];
        const before = canonicalKeys.has(key) ? rawBefore.filter(record => record?.projectId === draft.projectId) : rawBefore;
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
}

function indexGeneoTreePreviewResult(previewBuild)
{
    const { result } = previewBuild;
    const errorsByPerson = new Map();
    const errorsByRelation = new Map();
    const errorRelationIds = new Set();
    for (const error of result.errors)
    {
        if (error.personId)
        {
            if (!errorsByPerson.has(error.personId)) errorsByPerson.set(error.personId, []);
            errorsByPerson.get(error.personId).push(error);
        }
        if (error.relationId)
        {
            errorRelationIds.add(error.relationId);
            if (!errorsByRelation.has(error.relationId)) errorsByRelation.set(error.relationId, error);
        }
    }
    const operationsByPerson = new Map();
    const operationsWithConnectionsByPerson = new Map();
    const stagedPeople = new Set();
    const appendOp = (map, id, op) =>
    {
        if (!id) return;
        let list = map.get(id);
        if (!list) { list = []; map.set(id, list); }
        list.push(op);
    };
    for (const op of result.operations)
    {
        if (op.personId)
        {
            stagedPeople.add(op.personId);
            appendOp(operationsByPerson, op.personId, op);
            appendOp(operationsWithConnectionsByPerson, op.personId, op);
        }
        for (const id of op.ids || [])
        {
            stagedPeople.add(id);
            if (id !== op.personId) appendOp(operationsWithConnectionsByPerson, id, op);
        }
    }
    const relationsById = new Map();
    const relationsByPerson = new Map();
    for (const relation of result.relations)
    {
        if (relation.id) relationsById.set(relation.id, relation);
        for (const id of new Set(relation.ids))
        {
            if (!relationsByPerson.has(id)) relationsByPerson.set(id, []);
            relationsByPerson.get(id).push(relation);
        }
    }
    result.index = {
        errorsByPerson,
        errorsByRelation,
        errorRelationIds,
        operationsByPerson,
        operationsWithConnectionsByPerson,
        stagedPeople,
        relationsById,
        relationsByPerson
    };
    result.error = result.errors[0]?.message || '';
}

function geneoTreeImportPreview(draft)
{
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    const result = { patches: [], operations: [], errors: [], statuses: new Map(), mapping: new Map(), relationshipFields: new Map(), relations: geneoReviewAllRelations(draft) };
    const fail = (message, personId = '', relationId = '') => result.errors.push({ message: geneoReviewDisplay(message), code: message, personId, relationId });
    if (!board || board.projectId !== currentProjectId())
    {
        fail('The board is no longer available.');
        return { ...result, error: result.errors[0].message };
    }
    const previewBuild = { draft, board, result, fail };
    createGeneoTreePreviewProjection(previewBuild);
    mapGeneoTreePreviewPeople(previewBuild);
    stageGeneoTreePreviewRelations(previewBuild);
    validateGeneoTreePreviewAncestry(previewBuild);
    projectGeneoTreePreviewEvents(previewBuild);
    collectGeneoTreePreviewPatches(previewBuild);
    stageGeneoSyncRecordPreview(previewBuild);
    indexGeneoTreePreviewResult(previewBuild);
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
        archiveFiles: 'archive', notes: 'notes', places: 'places', sourceLinks: 'sources' };
    for (const patch of patches)
    {
        if (patch.key.startsWith('board.')) continue;
        const domain = domains[patch.key];
        for (const record of [patch.before, patch.after])
            if (record) recordProjectMutation(changes, domain ? record.projectId : undefined, domain || 'boards');
    }
    return changes;
}

function geneoReviewDraftSignature(draft)
{
    if (!draft) return '';
    const mapEntries = map => map instanceof Map
        ? [...map.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))
            .map(([k, v]) => [k, v instanceof Map ? mapEntries(v) : v])
        : [];
    return JSON.stringify([
        draft.boardId || '',
        draft.projectId || '',
        mapEntries(draft.choices),
        mapEntries(draft.fields),
        mapEntries(draft.relationChoices),
        mapEntries(draft.relationshipFields),
        mapEntries(draft.transferTypes),
        mapEntries(draft.treeParentChoices),
        mapEntries(draft.treeFamilyChoices),
        mapEntries(draft.relativeTargets),
        mapEntries(draft.boardLinkMoves),
        mapEntries(draft.recordFields)
    ]);
}

async function geneoTreeImportApply()
{
    const draft = geneoTreeImportDraft;
    if (!draft || draft.applying) return false;
    draft.applying = true;
    draft.syncRelativePositions = null;
    const abort = typeof AbortController === 'function' ? new AbortController() : null;
    draft.applyAbort = abort;
    try
    {
        const preview = geneoTreeImportPreview(draft);
        if (preview.error) return geneoTreeImportCommit();
        const newNodePatches = (preview.patches || []).filter(patch =>
            patch.key === 'board.nodes' && !patch.before && patch.after?.type === 'person');
        if (newNodePatches.length >= 1 && typeof geneoPlanSyncRelativeLayout === 'function'
            && typeof geneoExtractBoardFamilyGraph === 'function')
        {
            const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
            if (!board || board.projectId !== currentProjectId()) return false;
            const snapshotModifiedAt = board.modifiedAt;
            const snapshotDiagram = board.diagram;
            const snapshotSignature = geneoReviewDraftSignature(draft);
            const snapshotGeneration = typeof acquireProjectReadModel === 'function'
                ? acquireProjectReadModel(draft.projectId)?.generation
                : null;
            const applyPatchMap = (collection, key) =>
            {
                const byId = new Map((collection || []).map(item => [item.id, item]));
                for (const patch of preview.patches)
                {
                    if (patch.key !== key) continue;
                    if (patch.after) byId.set(patch.id, patch.after);
                    else byId.delete(patch.id);
                }
                return [...byId.values()];
            };
            const projectedNodes = applyPatchMap(board.diagram.nodes, 'board.nodes');
            const projectedFamilies = applyPatchMap(board.diagram.families, 'board.families');
            const projectedConnections = applyPatchMap(board.diagram.connections, 'board.connections');
            const projectedPersonNodes = projectedNodes.filter(node => node?.type === 'person');
            const projectedPeople = new Map(applyPatchMap(board.diagram.people, 'board.people').map(person => [person.id, person]));
            const { units } = geneoExtractBoardFamilyGraph(projectedPersonNodes, {
                nodes: projectedNodes,
                families: projectedFamilies,
                connections: projectedConnections
            });
            const newNodes = newNodePatches.map(patch => patch.after);
            const newIdSet = new Set(newNodes.map(node => node.id));
            const anchorNodes = (board.diagram.nodes || []).filter(node => !newIdSet.has(node.id) && node?.type === 'person');
            const existingObstacles = (board.diagram.nodes || []).filter(node => !newIdSet.has(node.id) && node?.visible !== false);
            const planOutcome = await geneoPlanSyncRelativeLayout({
                newNodes,
                anchorNodes,
                familyUnits: units,
                existingObstacles,
                snapToGrid: Boolean(board.diagram.canvas?.snapToGrid),
                owner: 'geneo-sync-relatives',
                signal: abort?.signal,
                genderOf: node => projectedPeople.get(node.personId)?.gender
            });

            const liveBoard = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
            const liveGeneration = typeof acquireProjectReadModel === 'function'
                ? acquireProjectReadModel(draft.projectId)?.generation
                : null;
            const current = geneoTreeImportDraft === draft
                && !abort?.signal?.aborted
                && currentProjectId() === draft.projectId
                && liveBoard
                && liveBoard.diagram === snapshotDiagram
                && liveBoard.modifiedAt === snapshotModifiedAt
                && geneoReviewDraftSignature(draft) === snapshotSignature
                && (snapshotGeneration === null || liveGeneration === snapshotGeneration);
            if (!current || planOutcome?.status === 'aborted') return false;

            const positions = planOutcome?.status === 'ok' ? planOutcome.positions : (planOutcome instanceof Map ? planOutcome : null);
            if (positions?.size === newNodes.length)
            {
                const treeIdByNodeId = new Map([...(draft.treeNodeIds || [])].map(([tid, nid]) => [nid, tid]));
                const mappedPositions = new Map();
                for (const node of newNodes)
                {
                    const treeId = treeIdByNodeId.get(node.id);
                    const pt = positions.get(node.id);
                    if (treeId && pt && Number.isFinite(pt.x) && Number.isFinite(pt.y))
                        mappedPositions.set(treeId, pt);
                }
                if (mappedPositions.size === newNodes.length)
                {
                    draft.syncRelativePositions = mappedPositions;
                    draft.preview = null;
                }
            }
        }
        if (geneoTreeImportDraft !== draft || abort?.signal?.aborted) return false;
        return geneoTreeImportCommit();
    }
    finally
    {
        if (geneoTreeImportDraft === draft)
        {
            draft.syncRelativePositions = null;
            draft.applyAbort = null;
            draft.applying = false;
        }
    }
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
    const plan = trace ? appPerf.phase(trace, 'projection', prepare) : prepare();
    if (plan.error) { draft.error = plan.error; geneoTreeImportRender(); return false; }
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    if (!geneoReviewPatchesSafe(board, plan.patches)) return false;
    const modifiedAt = board.modifiedAt;
    const history = { ...geneoHistoryRuntime, undo: [...geneoHistoryRuntime.undo], redo: [...geneoHistoryRuntime.redo] };
    const rollback = [];
    try
    {
        const applySync = () =>
        {
            const write = () => geneoReviewWritePatches(board, plan.patches, 'after', rollback);
            if (trace) appPerf.phase(trace, 'evidence', write);
            else write();
            if (plan.patches.length)
                geneoPushHistorySnapshot(JSON.stringify({ geneoReviewHistory: true, boardId: board.id, side: 'before', patches: plan.patches }));
            geneoSyncRecordAfterWrite(plan.recordWrites);
            touchGeneographBoard(board, geneoReviewMutationDomains(plan.patches), { recordActivity: false });
        };
        if (typeof withActivitySuppression === 'function') withActivitySuppression(applySync);
        else applySync();
    }
    catch (error)
    {
        for (const restore of rollback.reverse()) restore();
        geneoHistoryRuntime = history;
        board.modifiedAt = modifiedAt;
        draft.error = geneoReviewDisplay('No changes were applied. Review your choices and try again.');
        geneoTreeImportRender();
        return false;
    }
    if (plan.patches.length && typeof recordProjectActivity === 'function')
    {
        const touchesTree = plan.patches.some(patch => !patch.key.startsWith('board.'));
        const touchesBoard = plan.patches.some(patch => patch.key.startsWith('board.'));
        const direction = touchesTree && touchesBoard
            ? 'both'
            : touchesTree
                ? 'board-to-tree'
                : 'tree-to-board';
        recordProjectActivity({
            projectId: board.projectId,
            special: true,
            type: 'tree-geneograph-sync',
            module: 'Geneograph',
            targetId: board.id,
            targetType: 'board',
            boardId: board.id,
            label: board.title,
            meta: { direction }
        });
    }
    geneoTreeImportDraft = null;
    closeModal();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    showToast(geneoReviewDisplay('Reviewed changes applied.'));
    return true;
}
