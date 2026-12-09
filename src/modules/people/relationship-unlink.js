// Relationship unlinking: family helpers, unlink mutations, family commits and refresh.

function unlinkFamilyPartnerAId(family)
{
    return familyPartnerAId(family) || '';
}

function unlinkFamilyPartnerBId(family)
{
    return familyPartnerBId(family) || '';
}

function unlinkFamilyIncludesPerson(family, personId)
{
    return Boolean(personId && (
        unlinkFamilyPartnerAId(family) === personId
          || unlinkFamilyPartnerBId(family) === personId
    ));
}

function unlinkFamilyPartnerId(family, personId)
{
    if (unlinkFamilyPartnerAId(family) === personId) return unlinkFamilyPartnerBId(family);
    if (unlinkFamilyPartnerBId(family) === personId) return unlinkFamilyPartnerAId(family);
    return '';
}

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
        && unlinkFamilyIncludesPerson(family, parentId) && unlinkFamilyChildrenIds(family).includes(childId)
    );
    return matches.length === 1 ? matches[0] : null;
}

function unlinkFindCentralPartnerFamily(personAId, personBId, preferredFamilyId = '')
{
    const matches = centralFamilyRecords().filter(family =>
        (!preferredFamilyId || family.id === preferredFamilyId)
        && unlinkFamilyIncludesPerson(family, personAId) && unlinkFamilyIncludesPerson(family, personBId)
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
    return Boolean(unlinkFamilyPartnerAId(family) && unlinkFamilyPartnerBId(family));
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
        unlinkFamilyPartnerId(family, parentId);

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
    if (!personAId || !personBId)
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
        const retainedTypes = childIds.map(childId => ({
            childId,
            type: parentChildRelationshipType(
                family,
                keepChildrenWithParentId,
                childId
            )
        }));

        const singleParentFamily =
            unlinkCreateSingleParentFamily(
                keepChildrenWithParentId,
                childIds,
                family
            );

        retainedTypes.forEach(({ childId, type }) =>
        {
            setParentChildRelationshipType(
                singleParentFamily,
                keepChildrenWithParentId,
                childId,
                type
            );
        });
    }

    unlinkRemoveFamilyById(family.id);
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
                label: formatPersonFullName(person) || 'Unnamed person'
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

    renderFamilyTreePreserveScroll();
}
