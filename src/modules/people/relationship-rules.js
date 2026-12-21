// Relationship rules: parent and child lookups, parent-edge and partner validation, and parent warnings.

// Relationship display name for a person record or id.
function personDisplayName(personOrId)
{
    const person = typeof personOrId === 'string' ? getPerson(personOrId) : personOrId;
    return peopleDisplayPersonName(person);
}

function parentIdsForPerson(personId)
{
    return getParents(personId)
        .map(parent => parent.id)
        .filter(Boolean);
}

function childIdsForPerson(personId)
{
    return getChildren(personId)
        .map(child => child.id)
        .filter(Boolean);
}

function collectAncestorIds(personId, visited = new Set())
{
    return collectParentageReachable(personId, parentIdsForPerson, visited);
}

function collectDescendantIds(personId, visited = new Set())
{
    return collectParentageReachable(personId, childIdsForPerson, visited);
}

function hasParentChildRelationship(parentId, childId)
{
    return centralFamilyRecords().some(family =>
        (family.childIds || []).includes(childId)
          && familyIncludesPerson(family, parentId)
    );
}

function hasPartnerRelationship(personAId, personBId)
{
    return Boolean(getPartnerRelationshipBetween(personAId, personBId));
}

// The active project's live parentage graph for the shared parentage rules.
function relationshipParentageGraph()
{
    return {
        person: getPerson,
        projectId: currentProjectId(),
        hasEdge: hasParentChildRelationship,
        parentIds: parentIdsForPerson,
        childIds: childIdsForPerson
    };
}

// Relationship editor messages for each shared parent-edge rule.
const PARENT_EDGE_ISSUE_MESSAGES = Object.freeze({
    'missing-person': ['relationships.missingPerson', 'relationships.selectPersonToConnect'],
    'person-unavailable': ['common.personNotFound', 'common.personRecordNotFound'],
    self: ['relationships.invalidRelationship', 'relationships.cannotConnectToSelf'],
    'already-connected': ['relationships.alreadyConnected', 'relationships.alreadyParentOf'],
    'descendant-cycle': ['relationships.relationshipLoop', 'relationships.descendantCycle'],
    'ancestor-cycle': ['relationships.relationshipLoop', 'relationships.ancestorCycle']
});

function validateParentEdge(parentId, childId, { allowExisting = false } = {})
{
    const issue = parentageEdgeIssue(parentId, childId, relationshipParentageGraph(), { allowExisting });
    if (!issue) return { ok: true };
    const [titleKey, messageKey] = PARENT_EDGE_ISSUE_MESSAGES[issue];
    const names = ['already-connected', 'descendant-cycle', 'ancestor-cycle'].includes(issue)
        ? { parent: personDisplayName(parentId), child: personDisplayName(childId) }
        : undefined;
    return { ok: false, title: peopleText(titleKey), message: peopleText(messageKey, names) };
}

function validateParentChildConnection(parentId, childId)
{
    return validateParentEdge(parentId, childId, { allowExisting: false });
}

function validatePartnerConnection(personAId, personBId)
{
    if (!personAId || !personBId)
    {
        return {
            ok: false,
            title: peopleText('relationships.missingPerson'),
            message: peopleText('relationships.selectPersonToConnect')
        };
    }

    const personA = getPerson(personAId);
    const personB = getPerson(personBId);
    if (!personA || !personB || personA.projectId !== personB.projectId || personA.projectId !== currentProjectId())
    {
        return {
            ok: false,
            title: peopleText('common.personNotFound'),
            message: peopleText('common.personRecordNotFound')
        };
    }

    if (personAId === personBId)
    {
        return {
            ok: false,
            title: peopleText('relationships.invalidRelationship'),
            message: peopleText('relationships.cannotConnectToSelf')
        };
    }

    if (hasPartnerRelationship(personAId, personBId))
    {
        return {
            ok: false,
            title: peopleText('relationships.alreadyConnected'),
            message: peopleText('relationships.alreadyPartners', { first: personDisplayName(personAId), second: personDisplayName(personBId) })
        };
    }

    return { ok: true };
}

// Why a new parent of this sex cannot be biological, naming the parents already
// recorded, or an empty string when a biological parent can be added.
function recordedBiologicalParentText(childId, gender, role = '')
{
    if (!childId || !biologicalParentConflict('', childId, [], gender, role)) return '';
    const parents = getParents(childId).filter(parent => parentChildFamilies(parent.id, childId)
        .some(family => parentChildRelationshipType(family, parent.id, childId) === 'Biological'));
    return biologicalParentRecordedText(parents.map(parent => ({ name: personDisplayName(parent), gender: parent.gender })), gender);
}

// Shared by the tree and canvas person windows.
function biologicalParentRecordedText(parents, gender)
{
    const sex = String(gender || '').toLowerCase();
    const same = ['male', 'female'].includes(sex) ? parents.filter(parent => parent.gender === sex) : [];
    if (same.length) return peopleText(sex === 'male' ? 'relationships.biologicalFatherRecorded' : 'relationships.biologicalMotherRecorded', { name: same[0].name });
    return parents.length >= 2
        ? peopleText('relationships.biologicalParentsRecorded', { first: parents[0].name, second: parents[1].name }) : '';
}

// Confirms a new connection and, when its parentage could not default to biological, says why.
function showConnectionToast(message, parentageUnknown = false)
{
    if (!parentageUnknown) showToast(message);
    else showToast(`${message} ${peopleText('relationships.parentageUnknown')}`, { duration: 6200 });
}

function additionalParentWarningText(childId, parentCount)
{
    return peopleText(parentCount === 1 ? 'relationships.additionalParentWarningSingle' : 'relationships.additionalParentWarning',
        { person: personDisplayName(childId) });
}

function parentWarningForConnection(parentId, childId)
{
    if (!parentId || !childId) return null;

    const existingParents = getParents(childId)
        .filter(parent => parent.id && parent.id !== parentId);

    if (!existingParents.length) return null;

    return {
        severity: 'warning',
        title: peopleText('relationships.warningTitle'),
        message: additionalParentWarningText(childId, existingParents.length)
    };
}
