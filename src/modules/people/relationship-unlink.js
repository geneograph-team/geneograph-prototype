// Relationship unlinking: family helpers, unlink mutations, family commits and refresh.

function unlinkFamilyChildrenIds(family)
{
    return [...new Set([...(family?.childIds || [])].filter(Boolean))];
}

function unlinkSetFamilyChildren(family, childIds = [])
{
    const ids = [...new Set(childIds.filter(Boolean))];
    family.childIds = ids;

    return ids;
}

function unlinkFindCentralFamilyForParentChild(parentId, childId, preferredFamilyId = '', families = centralFamilyRecords())
{
    const matches = families.filter(family =>
        (!preferredFamilyId || family.id === preferredFamilyId)
        && familyIncludesPerson(family, parentId) && unlinkFamilyChildrenIds(family).includes(childId)
    );
    return matches.length === 1 ? matches[0] : null;
}

function unlinkFindCentralPartnerFamily(personAId, personBId, preferredFamilyId = '')
{
    const matches = centralFamilyRecords().filter(family =>
        (!preferredFamilyId || family.id === preferredFamilyId)
        && familyIncludesPerson(family, personAId) && familyIncludesPerson(family, personBId)
    );
    return matches.length === 1 ? matches[0] : null;
}

function unlinkUniqueFamilyId(base = 'family')
{
    const cleanBase = String(base || 'family')
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '') || 'family';

    let id = cleanBase;
    let counter = 2;

    while (centralFamilyRecords().some(family => family.id === id))
    {
        id = `${cleanBase}-${counter}`;
        counter += 1;
    }

    return id;
}

function unlinkCreateSingleParentFamily(parentId, childIds, sourceFamily)
{
    const usesSlotA = sourceFamily.partnerAId === parentId;
    const family = {
        id: unlinkUniqueFamilyId(`family-${parentId}-single-parent`),
        projectId: sourceFamily.projectId,
        type: 'family',


        partnerAId: usesSlotA ? parentId : '',
        partnerARoleHint: usesSlotA ? sourceFamily.partnerARoleHint || '' : '',

        partnerBId: usesSlotA ? '' : parentId,
        partnerBRoleHint: usesSlotA ? '' : sourceFamily.partnerBRoleHint || '',

        relationshipType: 'Single parent',
        relationshipStatus: 'active',
        childIds: [],
        events: [],
        attributes: [],
        notes: [],
        citations: [],
        mediaIds: [],
        parentChildTypes: {},
        gedcomXref: ''
    };

    family.gedcomXref = `@F${family.id.replace(/[^a-z0-9]/gi, '').toUpperCase()}@`;
    unlinkSetFamilyChildren(family, childIds);

    centralFamilyRecords().push(family);
    return family;
}

function unlinkFamilyHasPartnerPair(family)
{
    return Boolean(familyPartnerAId(family) && familyPartnerBId(family));
}

function unlinkFamilyHasPayload(family)
{
    return Boolean(
        (family?.events || []).length
          || (family?.attributes || []).length
          || (family?.notes || []).length
          || (family?.citations || []).length
          || (family?.mediaIds || []).length
    );
}

function unlinkRemoveFamilyById(familyId)
{
    const families = centralFamilyRecords();
    const index = families.findIndex(family => family.id === familyId);

    if (index >= 0)
    {
        families.splice(index, 1);
        return true;
    }

    return false;
}

// A recorded child count describes the children, so it stays with them; every other family
// event records the couple and ends with the partnership.
function unlinkFamilyEventOutlivesPartnership(event)
{
    return event?.gedcomTag === 'NCHI';
}

// A family left with one partner keeps its children as a single-parent family, so its ID still
// resolves in evidence linked to their births.
function unlinkEndFamilyPartnership(family, now = new Date().toISOString())
{
    family.events = (family.events || []).filter(unlinkFamilyEventOutlivesPartnership);
    family.relationshipType = 'Single parent';
    family.relationshipStatus = 'active';
    family.updatedAt = now;
}

// What removing a partnership takes with it, for the dialog: evidence linked to the couple's
// events and, when the childless record goes, its own notes, citations and media.
function unlinkPartnershipLosses(family)
{
    if (!family) return { evidence: 0, records: false };
    const childless = !unlinkFamilyChildrenIds(family).length;
    const eventIds = new Set((family.events || [])
        .filter(event => childless || !unlinkFamilyEventOutlivesPartnership(event))
        .map(event => `event-${family.id}-${event.id}`));
    const inProject = record => record?.projectId === family.projectId;
    const linked = record => inProject(record) && (record.linkedEventIds || []).some(id => eventIds.has(id));
    const evidence = (sampleData.notes || []).filter(linked).length
        + (sampleData.archiveFiles || []).filter(linked).length
        + (sampleData.sourceLinks || []).filter(link => inProject(link) && link.targetType === 'event'
            && eventIds.has(link.targetId)).length;
    const records = childless && ['notes', 'citations', 'mediaIds', 'attributes'].some(key => (family[key] || []).length > 0);
    return { evidence, records };
}

function unlinkRemoveFamilyIfEmptyAndOrphaned(family)
{
    if (!family?.id) return false;
    if (unlinkFamilyChildrenIds(family).length) return false;
    if (unlinkFamilyHasPartnerPair(family)) return false;
    if (familyHasAuthoredPayload(family)) return false;
    if (familyHasInboundReferences(family, { checkWholeFamily: true })) return false;

    return unlinkRemoveFamilyById(family.id);
}

function unlinkParentChildRelationship({ parentId, childId, familyId = '' } = {})
{
    if (!parentId || !childId)
    {
        return { ok: false, message: peopleText('relationships.missingInfo') };
    }

    const family = unlinkFindCentralFamilyForParentChild(parentId, childId, familyId);

    if (!family)
    {
        return { ok: false, message: peopleText('relationships.recordNotFound') };
    }

    const children = unlinkFamilyChildrenIds(family);

    if (!children.includes(childId))
    {
        return { ok: false, message: peopleText('relationships.parentChildAlreadyRemoved') };
    }

    const otherParentId =
        familyPartnerId(family, parentId);

    const otherParentType = otherParentId
        ? parentChildRelationshipType(
            family,
            otherParentId,
            childId
        )
        : 'Biological';

    unlinkSetFamilyChildren(
        family,
        children.filter(id => id !== childId)
    );

    /*
      * The child is no longer represented by this family,
      * so remove all connection-type keys for that child.
      */
    removeParentChildRelationshipType(
        family,
        parentId,
        childId
    );

    if (otherParentId)
    {
        removeParentChildRelationshipType(
            family,
            otherParentId,
            childId
        );

        const singleParentFamily =
            unlinkCreateSingleParentFamily(
                otherParentId,
                [childId],
                family
            );

        setParentChildRelationshipType(
            singleParentFamily,
            otherParentId,
            childId,
            otherParentType
        );
        // The child's birth now comes from the family they stay in, with its evidence.
        if (typeof retargetDerivedEventLinks === 'function')
            retargetDerivedEventLinks(family.projectId, `event-${family.id}-${childId}-child-birth`,
                `event-${singleParentFamily.id}-${childId}-child-birth`);
    }

    unlinkRemoveFamilyIfEmptyAndOrphaned(family);
    commitFamilyMutation(family.projectId, false, [parentId, childId]);

    return {
        ok: true,
        message: peopleText('relationships.relationshipUnlinked')
    };
}

function unlinkPartnerRelationship({ personAId, personBId, familyId = '', keepChildrenWithParentId = '' } = {})
{
    // A person is never their own partner, so there is no such relationship to remove.
    if (!personAId || !personBId || personAId === personBId)
    {
        return { ok: false, message: peopleText('relationships.missingInfo') };
    }

    const family = unlinkFindCentralPartnerFamily(personAId, personBId, familyId);

    if (!family)
    {
        return { ok: false, message: peopleText('relationships.recordNotFound') };
    }

    const childIds = unlinkFamilyChildrenIds(family);

    if (childIds.length)
    {
        if (![personAId, personBId].includes(keepChildrenWithParentId))
        {
            return { ok: false, message: peopleText('relationships.chooseParentToKeep') };
        }

        // The record stays as the children's single-parent family, so its ID still resolves in
        // evidence linked to their births, Tree preferences and the family's own notes and
        // citations. Only the couple's events end with the partnership.
        const removedParentId = familyPartnerId(family, keepChildrenWithParentId);
        if (family.partnerAId === removedParentId) family.partnerAId = family.partnerARoleHint = '';
        else family.partnerBId = family.partnerBRoleHint = '';
        childIds.forEach(childId => removeParentChildRelationshipType(family, removedParentId, childId));
        unlinkEndFamilyPartnership(family);
    }
    else unlinkRemoveFamilyById(family.id);

    commitFamilyMutation(family.projectId, false, [personAId, personBId]);

    return {
        ok: true,
        message: peopleText('relationships.relationshipUnlinked')
    };
}

function commitFamilyMutation(projectId, placeCreated = false, affectedPersonIds = [], affectedFamilyIds = [])
{
    const changes = new Map();
    recordProjectMutation(changes, projectId, 'families');
    if (placeCreated) recordProjectMutation(changes, currentProjectId(), 'places');
    rebuildSampleEventsAndPruneSourceLinks(changes);
    pruneOrphanedReviewDismissals(projectId);
    if (Array.isArray(affectedPersonIds))
    {
        for (const personId of new Set(affectedPersonIds.filter(Boolean)))
        {
            const person = getPerson(personId);
            if (!person || person.deleted) continue;
            recordProjectActivity({
                projectId: person.projectId,
                category: 'person',
                action: 'updated',
                module: 'People',
                targetId: person.id,
                targetType: 'person',
                label: formatPersonFullName(person) || 'Unknown'
            });
        }
    }
    notifyProjectInsightsDirty(projectId, {
        personIds: Array.isArray(affectedPersonIds) ? affectedPersonIds.filter(Boolean) : [],
        familyIds: Array.isArray(affectedFamilyIds) ? affectedFamilyIds.filter(Boolean) : []
    });
    markPrototypeProjectsEdited(changes);
}

function refreshAfterRelationshipChange(
    focusPersonId,
    context = 'tree'
)
{
    if (focusPersonId)
    {
        state.selectedPersonId = focusPersonId;

        if (
            context === 'people'
          || context === 'profile'
        )
        {
            state.selectedPeopleId = focusPersonId;
        }
    }

    closeModal();

    if (context === 'profile')
    {
        state.activeModule = 'People';
        state.peopleView = 'profile';
        state.peopleSide = 'profile';
        renderPeople();
        return;
    }

    if (context === 'people')
    {
        state.peoplePreviewCollapsed = false;
        renderPeople();
        return;
    }

    state.treeInspectorCollapsed = false;

    renderActiveModulePreservingView();
}
