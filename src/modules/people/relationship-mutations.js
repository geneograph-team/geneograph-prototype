// Relationship mutations: parentage planning, family write snapshots, plan application and connections.

// Validate all proposed edges before changing any family membership.
function parentageRoleForConnection(parentId, family = null, explicitRole = '')
{
    return explicitRole || familyPartnerRole(family, parentId, { explicitOnly: true })
        || ({ HUSB: 'father', WIFE: 'mother' })[relationshipRoleHintForPerson(parentId)] || '';
}

function plannedParentageEdge(parentId, childId, type, family = null, explicitRole = '')
{
    return { parentId, childId, type, role: parentageRoleForConnection(parentId, family, explicitRole) };
}

function biologicalParentageError()
{
    return {
        ok: false,
        biologicalConflict: true,
        title: peopleText('relationships.biologicalParentUnavailable'),
        message: peopleText('relationships.biologicalParentUnavailableDesc')
    };
}

function parentChildFamilies(parentId, childId)
{
    return parentFamiliesForPerson(childId)
        .filter(family => familyIncludesPerson(family, parentId));
}

function familyHasAuthoredPayload(family)
{
    return Boolean(
        unlinkFamilyHasPayload(family)
          || String(family?.importedRestriction || '').trim()
    );
}

function familyHasInboundReferences(family, { movedChildId = '', checkWholeFamily = true } = {})
{
    if (!family?.id) return false;
    const matchesProject = record => !family.projectId || !record?.projectId || record.projectId === family.projectId;
    const affectedEventIds = new Set();

    if (movedChildId)
    {
        affectedEventIds.add(`event-${family.id}-${movedChildId}-child-birth`);
    }
    if (checkWholeFamily)
    {
        for (const childId of unlinkFamilyChildrenIds(family))
        {
            affectedEventIds.add(`event-${family.id}-${childId}-child-birth`);
        }
    }
    for (const event of family.events || [])
    {
        if (event?.id) affectedEventIds.add(`event-${family.id}-${event.id}`);
    }
    for (const event of sampleData.events || [])
    {
        if (event?.id && event.familyId === family.id && matchesProject(event))
        {
            affectedEventIds.add(event.id);
        }
    }

    for (const link of sampleData.sourceLinks || [])
    {
        if (!matchesProject(link)) continue;
        if ((link.targetType === 'event' && affectedEventIds.has(link.targetId))
            || (link.targetType === 'family' && link.targetId === family.id))
        {
            return true;
        }
    }

    for (const file of sampleData.archiveFiles || [])
    {
        if (!matchesProject(file)) continue;
        if ((file.linkedEventIds || []).some(id => affectedEventIds.has(id))) return true;
    }

    for (const note of sampleData.notes || [])
    {
        if (!matchesProject(note)) continue;
        if ((note.linkedEventIds || []).some(id => affectedEventIds.has(id))) return true;
    }

    for (const link of sampleData.links || [])
    {
        if (!matchesProject(link)) continue;
        const fromFamily = link.fromType === 'family' && link.fromId === family.id;
        const toFamily = link.toType === 'family' && link.toId === family.id;
        const fromEvent = link.fromType === 'event' && affectedEventIds.has(link.fromId);
        const toEvent = link.toType === 'event' && affectedEventIds.has(link.toId);
        if (fromFamily || toFamily || fromEvent || toEvent) return true;
    }

    for (const dismissal of sampleData.reviewDismissals || [])
    {
        if (!matchesProject(dismissal)) continue;
        const refs = dismissal?.targetRefs;
        if ((refs?.eventIds || []).some(id => affectedEventIds.has(id))) return true;
        if ((refs?.familyIds || []).includes(family.id))
        {
            const personIds = refs?.personIds || [];
            if (checkWholeFamily || !movedChildId || !personIds.length || personIds.includes(movedChildId))
            {
                return true;
            }
        }
    }

    return false;
}

function validateRetainedParentEdge(parentId, childId)
{
    return validateParentEdge(parentId, childId, { allowExisting: true });
}

function validatePlannedParentage(edges, { excludedFamilyIds = null, allowExistingParentIds = null } = {})
{
    for (const edge of edges)
    {
        const { parentId, childId, type, role } = edge;
        const validation = edge.retained || allowExistingParentIds?.has?.(parentId)
            ? validateRetainedParentEdge(parentId, childId)
            : validateParentChildConnection(parentId, childId);
        if (!validation.ok) return validation;
        if (type === 'Biological' && biologicalParentConflict(parentId, childId,
            edges.filter(other => other !== edge && other.childId === childId && other.type === 'Biological')
                .map(other => other.parentId), '', role, edges, excludedFamilyIds))
            return biologicalParentageError();
    }
    return { ok: true };
}

function planParentChildFamilyConnection({
    parentId,
    childId,
    relationshipType,
    parentFamilySelection = '',
    detailType = 'Biological'
} = {})
{
    const familySelection = String(parentFamilySelection || '');
    const selectionValidation = validateParentFamilySelection({
        anchorPersonId: relationshipType === 'parent' ? childId : parentId,
        relationshipType,
        selection: familySelection,
        otherPersonId: relationshipType === 'parent' ? parentId : ''
    });
    if (!selectionValidation.ok) return selectionValidation;

    const normalizedType = PARENT_CHILD_RELATIONSHIP_TYPES.includes(detailType) ? detailType : 'Biological';

    if (familySelection === SINGLE_PARENT_FAMILY_CHOICE)
    {
        const edges = [plannedParentageEdge(parentId, childId, normalizedType, null)];
        const check = validatePlannedParentage(edges);
        if (!check.ok) return check;
        return {
            ok: true,
            mode: 'single-parent',
            parentId,
            childId,
            detailType: normalizedType,
            targetFamily: null,
            sourceFamily: null,
            removeSourceFamily: false,
            retainedParentId: '',
            newParentId: parentId,
            edges
        };
    }

    const targetFamily = partnerFamiliesForPerson(parentId).find(item => item.id === familySelection);
    const otherParentId = targetFamily ? familyPartnerId(targetFamily, parentId) : '';
    const parent = getPerson(parentId);
    const child = getPerson(childId);
    const otherParent = getPerson(otherParentId);
    const activeProjectId = currentProjectId();

    if (!targetFamily || !otherParentId || otherParentId === parentId)
    {
        return {
            ok: false,
            title: peopleText('relationships.parentFamilyUnavailable'),
            message: peopleText('relationships.selectedParentFamilyUnavailable')
        };
    }

    if (!parent || !child || !otherParent
        || parent.deleted || child.deleted || otherParent.deleted
        || parent.projectId !== activeProjectId
        || child.projectId !== activeProjectId
        || otherParent.projectId !== activeProjectId)
    {
        return {
            ok: false,
            title: peopleText('common.personNotFound'),
            message: peopleText('common.personRecordNotFound')
        };
    }

    if (parentId === childId || otherParentId === childId)
    {
        return {
            ok: false,
            title: peopleText('relationships.invalidRelationship'),
            message: peopleText('relationships.cannotConnectToSelf')
        };
    }

    const parentFamilies = parentChildFamilies(parentId, childId);
    const otherFamilies = parentChildFamilies(otherParentId, childId);
    const parentConnected = parentFamilies.length > 0;
    const otherConnected = otherFamilies.length > 0;

    if (parentConnected && otherConnected)
    {
        return {
            ok: false,
            title: peopleText('relationships.alreadyConnected'),
            message: peopleText('relationships.alreadyParentsOf', {
                first: personDisplayName(parentId),
                second: personDisplayName(otherParentId),
                child: personDisplayName(childId)
            })
        };
    }

    if (!parentConnected && !otherConnected)
    {
        const edges = [
            plannedParentageEdge(parentId, childId, normalizedType, targetFamily),
            plannedParentageEdge(otherParentId, childId, normalizedType, targetFamily)
        ];
        const check = validatePlannedParentage(edges);
        if (!check.ok) return check;
        return {
            ok: true,
            mode: 'add-two-parent',
            parentId,
            childId,
            detailType: normalizedType,
            targetFamily,
            sourceFamily: null,
            removeSourceFamily: false,
            retainedParentId: '',
            newParentId: parentId,
            edges
        };
    }

    const retainedParentId = parentConnected ? parentId : otherParentId;
    const newParentId = parentConnected ? otherParentId : parentId;
    const retainedFamilies = parentConnected ? parentFamilies : otherFamilies;

    const retainedParent = parentConnected ? parent : otherParent;

    if (retainedFamilies.length !== 1)
    {
        return {
            ok: false,
            title: peopleText('relationships.cannotCombineParentFamilies'),
            message: peopleText('relationships.parentInMultipleFamilies', {
                parent: personDisplayName(retainedParentId),
                child: personDisplayName(childId),
                ...personGenderContext(retainedParent.gender)
            })
        };
    }

    const sourceFamily = retainedFamilies[0];
    if (sourceFamily.id === targetFamily.id || familyHasSecondPartner(sourceFamily, retainedParentId))
    {
        return {
            ok: false,
            title: peopleText('relationships.cannotCombineParentFamilies'),
            message: peopleText('relationships.parentInSeparateFamily', {
                parent: personDisplayName(retainedParentId),
                child: personDisplayName(childId),
                ...personGenderContext(retainedParent.gender)
            })
        };
    }

    const remainingChildren = unlinkFamilyChildrenIds(sourceFamily).filter(id => id !== childId);
    const removeSourceFamily = remainingChildren.length === 0;
    if (familyHasAuthoredPayload(sourceFamily)
        || familyHasInboundReferences(sourceFamily, {
            movedChildId: childId,
            checkWholeFamily: removeSourceFamily
        }))
    {
        return {
            ok: false,
            title: peopleText('relationships.cannotMoveChild'),
            message: peopleText('relationships.existingFamilyCannotMove', {
                parent: personDisplayName(retainedParentId),
                child: personDisplayName(childId)
            })
        };
    }

    const retainedType = parentChildRelationshipType(sourceFamily, retainedParentId, childId);
    const retainedEdge = plannedParentageEdge(retainedParentId, childId, retainedType, targetFamily);
    const newEdge = plannedParentageEdge(newParentId, childId, normalizedType, targetFamily);
    const check = validatePlannedParentage([retainedEdge, newEdge], {
        excludedFamilyIds: new Set([sourceFamily.id]),
        allowExistingParentIds: new Set([retainedParentId])
    });
    if (!check.ok) return check;

    return {
        ok: true,
        mode: 'reconcile-single-parent',
        parentId,
        childId,
        detailType: normalizedType,
        targetFamily,
        sourceFamily,
        removeSourceFamily,
        retainedParentId,
        newParentId,
        retainedType,
        edges: [retainedEdge, newEdge]
    };
}

function snapshotFamilyWriteState(family)
{
    if (!family) return null;
    return {
        hasChildIds: Object.hasOwn(family, 'childIds'),
        childIds: Array.isArray(family.childIds) ? family.childIds.slice() : family.childIds,
        hasParentChildTypes: Object.hasOwn(family, 'parentChildTypes'),
        parentChildTypes: family.parentChildTypes && typeof family.parentChildTypes === 'object'
            ? { ...family.parentChildTypes }
            : family.parentChildTypes,
        hasUpdatedAt: Object.hasOwn(family, 'updatedAt'),
        updatedAt: family.updatedAt,
        partnerFields: ['partnerAId', 'partnerBId', 'partnerARoleHint', 'partnerBRoleHint'].map(key =>
            ({ key, present: Object.hasOwn(family, key), value: family[key] }))
    };
}

function restoreFamilyWriteState(family, snapshot)
{
    if (!family || !snapshot) return;
    try
    {
        if (snapshot.hasChildIds) family.childIds = Array.isArray(snapshot.childIds) ? snapshot.childIds.slice() : snapshot.childIds;
        else delete family.childIds;
    }
    catch {}
    try
    {
        if (snapshot.hasParentChildTypes)
        {
            family.parentChildTypes = snapshot.parentChildTypes && typeof snapshot.parentChildTypes === 'object'
                ? { ...snapshot.parentChildTypes }
                : snapshot.parentChildTypes;
        }
        else delete family.parentChildTypes;
    }
    catch {}
    try
    {
        if (snapshot.hasUpdatedAt) family.updatedAt = snapshot.updatedAt;
        else delete family.updatedAt;
    }
    catch {}
    for (const { key, present, value } of snapshot.partnerFields)
    {
        try
        {
            if (present) family[key] = value;
            else delete family[key];
        }
        catch {}
    }
}

function applyParentChildFamilyPlan(plan)
{
    if (!plan?.ok) return plan;

    const warning = parentWarningForConnection(plan.newParentId || plan.parentId, plan.childId);
    const now = new Date().toISOString();
    const families = centralFamilyRecords();
    const familiesSnapshot = families.slice();
    const targetSnapshot = snapshotFamilyWriteState(plan.targetFamily);
    const sourceSnapshot = snapshotFamilyWriteState(plan.sourceFamily);
    const singleCandidates = plan.mode === 'single-parent'
        ? partnerFamiliesForPerson(plan.parentId).filter(family => !familyHasSecondPartner(family, plan.parentId))
        : [];
    const existingSingleFamily = singleCandidates.length === 1 ? singleCandidates[0] : null;
    const existingSingleSnapshot = snapshotFamilyWriteState(existingSingleFamily);

    const rollback = () =>
    {
        try
        {
            families.length = 0;
            families.push(...familiesSnapshot);
        }
        catch {}
        restoreFamilyWriteState(existingSingleFamily, existingSingleSnapshot);
        restoreFamilyWriteState(plan.targetFamily, targetSnapshot);
        restoreFamilyWriteState(plan.sourceFamily, sourceSnapshot);
    };

    try
    {
        if (plan.mode === 'single-parent')
        {
            const family = findOrCreateSingleParentFamily(plan.parentId);
            unlinkSetFamilyChildren(family, [...unlinkFamilyChildrenIds(family), plan.childId]);
            setParentChildRelationshipType(family, plan.parentId, plan.childId, plan.detailType);
            family.updatedAt = now;
            return {
                ok: true,
                family,
                relationshipType: 'parentChild',
                warning
            };
        }

        const family = plan.targetFamily;
        unlinkSetFamilyChildren(family, [...unlinkFamilyChildrenIds(family), plan.childId]);
        for (const edge of plan.edges)
        {
            setParentChildRelationshipType(family, edge.parentId, edge.childId, edge.type);
        }
        family.updatedAt = now;

        if (plan.mode === 'reconcile-single-parent')
        {
            const remaining = unlinkFamilyChildrenIds(plan.sourceFamily).filter(id => id !== plan.childId);
            unlinkSetFamilyChildren(plan.sourceFamily, remaining);
            removeParentChildRelationshipType(plan.sourceFamily, plan.retainedParentId, plan.childId);
            if (plan.removeSourceFamily)
            {
                if (!unlinkRemoveFamilyById(plan.sourceFamily.id))
                {
                    throw new Error('Could not remove empty source family.');
                }
            }
            else
            {
                plan.sourceFamily.updatedAt = now;
            }
        }

        return {
            ok: true,
            family,
            sourceFamily: plan.sourceFamily || null,
            removedSourceFamily: Boolean(plan.removeSourceFamily),
            relationshipType: 'parentChild',
            warning
        };
    }
    catch (error)
    {
        rollback();
        throw error;
    }
}

// Retain the existing unique-family Add parent behavior. Multiple eligible
// families require a separate parent-only family rather than a guessed one.
function parentCreationFamily(parentId, childId)
{
    const matches = parentFamiliesForPerson(childId).filter(family => familyCanAcceptParent(family, parentId));
    return matches.length === 1 ? matches[0] : null;
}

function inheritedParentageEdges(family, existingParentId, newParentId, selectedChildId = '', selectedType = '', explicitRole = '')
{
    return unlinkFamilyChildrenIds(family).map(childId => plannedParentageEdge(newParentId, childId,
        childId === selectedChildId ? selectedType : parentChildRelationshipType(family, existingParentId, childId),
        null, explicitRole));
}

function planPartnerAttachment(family, existingParentId, newParentId)
{
    const draft = { ...family };
    if (!assignParentToFamily(draft, newParentId))
        return { ok: false, title: peopleText('relationships.familyCannotAcceptParent'),
            message: peopleText('relationships.familyHasTwoParents') };

    const targetRole = familyPartnerRole(draft, newParentId, { explicitOnly: true });
    const movesByFamily = new Map();
    const edges = inheritedParentageEdges(family, existingParentId, newParentId).map(edge =>
    {
        const sources = parentChildFamilies(newParentId, edge.childId);
        const biologicalFamily = sources.find(other =>
            parentChildRelationshipType(other, newParentId, edge.childId) === 'Biological');
        if (!biologicalFamily) return edge;

        // A genuine alternate household or an evidence-bearing/ambiguous
        // source remains a separate record. Only move a redundant solo link.
        const source = sources.length === 1 ? biologicalFamily : null;
        const sourceRole = source && familyPartnerRole(source, newParentId, { explicitOnly: true });
        if (source && source.projectId === family.projectId && !familyHasSecondPartner(source, newParentId)
            && (!sourceRole || sourceRole === targetRole)
            && !familyHasAuthoredPayload(source)
            && !familyHasInboundReferences(source, { movedChildId: edge.childId, checkWholeFamily: false }))
        {
            if (!movesByFamily.has(source)) movesByFamily.set(source, []);
            movesByFamily.get(source).push(edge.childId);
        }

        return { ...plannedParentageEdge(newParentId, edge.childId, 'Biological', draft), retained: true };
    });

    const validation = validatePlannedParentage(edges);
    if (!validation.ok) return validation;

    const reconciliations = [];
    for (const [source, childIds] of movesByFamily)
    {
        const removeSource = unlinkFamilyChildrenIds(source).every(id => childIds.includes(id));
        if (removeSource && familyHasInboundReferences(source, { checkWholeFamily: true })) continue;
        reconciliations.push({ source, childIds, removeSource });
    }
    return { ok: true, edges, reconciliations };
}

function applyPartnerAttachment(family, newParentId, plan)
{
    const families = centralFamilyRecords();
    const familiesSnapshot = families.slice();
    const snapshots = new Map([family, ...plan.reconciliations.map(move => move.source)]
        .map(record => [record, snapshotFamilyWriteState(record)]));
    const now = new Date().toISOString();
    try
    {
        if (!assignParentToFamily(family, newParentId))
            throw new Error('Could not assign partner to selected family.');

        for (const edge of plan.edges)
            setParentChildRelationshipType(family, edge.parentId, edge.childId, edge.type);
        family.updatedAt = now;

        for (const { source, childIds, removeSource } of plan.reconciliations)
        {
            unlinkSetFamilyChildren(source, unlinkFamilyChildrenIds(source).filter(id => !childIds.includes(id)));
            for (const childId of childIds)
                removeParentChildRelationshipType(source, newParentId, childId);
            if (removeSource)
            {
                if (!unlinkRemoveFamilyById(source.id)) throw new Error('Could not remove empty source family.');
            }
            else source.updatedAt = now;
        }

        return {
            ok: true,
            family,
            relationshipType: 'partner',
            warning: null,
            reused: true,
            inheritedChildren: true,
            reconciledFamilyIds: plan.reconciliations.map(move => move.source.id),
            reconciledChildIds: plan.reconciliations.flatMap(move => move.childIds)
        };
    }
    catch (error)
    {
        try
        {
            families.length = 0;
            families.push(...familiesSnapshot);
        }
        catch {}
        for (const [record, snapshot] of snapshots) restoreFamilyWriteState(record, snapshot);
        throw error;
    }
}

function validateRelationshipConnection({
    anchorPersonId,
    relativePersonId,
    relationshipType,
    parentFamilySelection = '',
    detailType = 'Biological',
    explicitParentRole = '',
    partnerChildrenMode = PARTNER_CHILDREN_ADD_PARENT
} = {})
{
    const pair = connectionPairForRelationship(anchorPersonId, relativePersonId, relationshipType);

    if (pair.type === 'parent' || pair.type === 'child')
    {
        const { parentId, childId } = pair;
        if (pair.type === 'parent' && !parentFamilySelection)
        {
            const family = parentCreationFamily(parentId, childId);
            const existingParent = family && [familyPartnerAId(family), familyPartnerBId(family)].find(Boolean);
            return validatePlannedParentage(family
                ? inheritedParentageEdges(family, existingParent, parentId, childId, detailType, explicitParentRole)
                : [plannedParentageEdge(parentId, childId, detailType, null, explicitParentRole)]);
        }
        return planParentChildFamilyConnection({
            parentId,
            childId,
            relationshipType: pair.type,
            parentFamilySelection,
            detailType
        });
    }

    if (pair.type === 'sibling')
        return validateSiblingConnection(pair.anchorPersonId, pair.siblingPersonId, parentFamilySelection, detailType);

    const validation = validatePartnerConnection(pair.personAId, pair.personBId);
    if (!validation.ok) return validation;
    const family = normalizePartnerChildrenMode(partnerChildrenMode) === PARTNER_CHILDREN_ADD_PARENT
        ? singleParentFamilyWithChildrenForPerson(pair.personAId) : null;
    return family ? planPartnerAttachment(family, pair.personAId, pair.personBId) : validation;
}

// The type a new parent link gets when the user picks none: biological, or unknown
// when only the recorded biological parents stand in the way.
function defaultParentageType(connection)
{
    return validateRelationshipConnection({ ...connection, detailType: 'Biological' }).biologicalConflict
        && validateRelationshipConnection({ ...connection, detailType: 'Unknown parentage' }).ok
        ? 'Unknown parentage' : 'Biological';
}

function relationshipWarningForConnection({ anchorPersonId, relativePersonId, relationshipType } = {})
{
    const pair = connectionPairForRelationship(anchorPersonId, relativePersonId, relationshipType);

    if (pair.type === 'parent' || pair.type === 'child')
    {
        return parentWarningForConnection(pair.parentId, pair.childId);
    }

    return null;
}

function familyCanAcceptParent(family, parentId)
{
    if (!family) return false;
    if (familyIncludesPerson(family, parentId)) return true;

    const preferredSlot = parentSlotPreference(parentId);

    if (preferredSlot === 'mother' && !familyPartnerBId(family)) return true;
    if (preferredSlot === 'father' && !familyPartnerAId(family)) return true;

    return !familyPartnerAId(family) || !familyPartnerBId(family);
}

function assignParentToFamily(family, parentId, explicitRole = '')
{
    if (!family || !parentId) return false;
    if (familyIncludesPerson(family, parentId)) return true;

    const roleHint = explicitRole === 'father' ? 'HUSB' : explicitRole === 'mother' ? 'WIFE'
        : relationshipRoleHintForPerson(parentId);
    const preferredSlot = roleHint === 'WIFE' ? 'mother' : roleHint === 'HUSB' ? 'father' : parentSlotPreference(parentId);

    if (preferredSlot === 'mother' && !familyPartnerBId(family))
    {
        family.partnerBId = parentId;


        family.partnerBRoleHint = roleHint;
        return true;
    }

    if (preferredSlot === 'father' && !familyPartnerAId(family))
    {
        family.partnerAId = parentId;


        family.partnerARoleHint = roleHint;
        return true;
    }

    if (!familyPartnerAId(family))
    {
        family.partnerAId = parentId;


        family.partnerARoleHint = roleHint;
        return true;
    }

    if (!familyPartnerBId(family))
    {
        family.partnerBId = parentId;


        family.partnerBRoleHint = roleHint;
        return true;
    }

    return false;
}

function createParentChildFamily(parentId, childId, explicitRole = '')
{
    const parent = getPerson(parentId);
    const child = getPerson(childId);
    const projectId = child?.projectId || parent?.projectId || currentProjectId();

    const family = {
        id: uniqueFamilyId(`fam-${parentId}-${childId}-parent`),
        projectId,
        type: 'family',
        partnerAId: '',
        partnerBId: '',
        partnerARoleHint: '',
        partnerBRoleHint: '',
        relationshipType: 'Unknown relationship',
        relationshipStatus: 'active',
        childIds: [childId],
        events: [],
        attributes: [],
        notes: [],
        citations: [],
        mediaIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    assignParentToFamily(family, parentId, explicitRole);
    centralFamilyRecords().push(family);

    return family;
}

function findOrCreateSingleParentFamily(parentId)
{
    const matches = partnerFamiliesForPerson(parentId).filter(family =>
        !familyHasSecondPartner(family, parentId)
    );
    if (matches.length === 1) return matches[0];

    const parent = getPerson(parentId);
    const family = {
        id: uniqueFamilyId(`fam-${parentId}-single-parent`),
        projectId: parent?.projectId || currentProjectId(),
        type: 'family',
        partnerAId: '',
        partnerBId: '',
        partnerARoleHint: '',
        partnerBRoleHint: '',
        relationshipType: 'Unknown relationship',
        relationshipStatus: 'active',
        childIds: [],
        events: [],
        attributes: [],
        notes: [],
        citations: [],
        mediaIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    assignParentToFamily(family, parentId);
    centralFamilyRecords().push(family);
    return family;
}

function validateSiblingConnection(anchorPersonId, siblingPersonId, familyId, detailType = 'Biological')
{
    if (!anchorPersonId || !siblingPersonId || anchorPersonId === siblingPersonId)
    {
        return {
            ok: false,
            title: peopleText('relationships.invalidRelationship'),
            message: peopleText('relationships.cannotBeOwnSibling')
        };
    }

    const anchor = getPerson(anchorPersonId);
    const sibling = getPerson(siblingPersonId);
    if (!anchor || !sibling || anchor.projectId !== sibling.projectId
        || anchor.projectId !== currentProjectId())
        return { ok: false, title: peopleText('common.personNotFound'), message: peopleText('common.personRecordNotFound') };

    if (collectAncestorIds(anchorPersonId).has(siblingPersonId)
        || collectDescendantIds(anchorPersonId).has(siblingPersonId))
        return { ok: false, title: peopleText('relationships.relationshipLoop'),
            message: peopleText('relationships.siblingLoop') };

    const anchorParents = parentIdsForPerson(anchorPersonId);
    const siblingParents = parentIdsForPerson(siblingPersonId);
    if (anchorParents.length && siblingParents.length)
    {
        if (anchorParents.some(id => siblingParents.includes(id)))
            return { ok: false, title: peopleText('relationships.alreadyConnected'),
                message: peopleText('relationships.alreadyShareParent') };
        return { ok: false, title: peopleText('relationships.differentParents'),
            message: peopleText('relationships.differentRecordedParents') };
    }

    const selectionValidation = validateParentFamilySelection({
        anchorPersonId,
        relationshipType: 'sibling',
        selection: familyId,
        otherPersonId: siblingPersonId
    });

    if (!selectionValidation.ok) return selectionValidation;

    const choice = parentFamilyChoices(anchorPersonId, 'sibling', siblingPersonId)
        .find(candidate => candidate.value === familyId);
    const unknownParentChoice = unknownSiblingParentChoice(choice?.value);
    if (unknownParentChoice)
        return { ok: true, unknownParentRoles: unknownParentChoice.roles, choice };
    const family = choice?.family;
    const sourcePersonId = choice?.sourcePersonId;
    const targetPersonId = sourcePersonId === anchorPersonId ? siblingPersonId : anchorPersonId;
    if (!family || !unlinkFamilyChildrenIds(family).includes(sourcePersonId))
    {
        return {
            ok: false,
            title: peopleText('relationships.parentFamilyUnavailable'),
            message: peopleText('relationships.parentFamilyMissingReference')
        };
    }

    if (choice.parentIds.every(parentId => hasParentChildRelationship(parentId, targetPersonId)))
    {
        return {
            ok: false,
            title: peopleText('relationships.alreadyConnected'),
            message: peopleText('relationships.alreadySiblingsInFamily', { first: personDisplayName(anchorPersonId), second: personDisplayName(siblingPersonId) })
        };
    }

    const validation = validatePlannedParentage(choice.parentIds.map(parentId =>
        plannedParentageEdge(parentId, targetPersonId, detailType, family)));
    if (!validation.ok) return validation;

    return { ok: true, family, choice, sourcePersonId, targetPersonId };
}

function connectSiblingsThroughFamily(anchorPersonId, siblingPersonId, familyId, detailType = 'Biological')
{
    const validation = validateSiblingConnection(
        anchorPersonId,
        siblingPersonId,
        familyId,
        detailType
    );

    if (!validation.ok) return validation;

    if (validation.unknownParentRoles)
    {
        const parents = validation.unknownParentRoles.map(role =>
            createUnknownParent(anchorPersonId, role));
        const family = createParentChildFamily(parents[0].id, anchorPersonId);
        parents.slice(1).forEach(parent => assignParentToFamily(family, parent.id));
        unlinkSetFamilyChildren(family, [anchorPersonId, siblingPersonId]);
        parents.forEach(parent =>
        {
            setParentChildRelationshipType(family, parent.id, anchorPersonId, detailType);
            setParentChildRelationshipType(family, parent.id, siblingPersonId, detailType);
        });
        return { ok: true, family, relationshipType: 'sibling', warning: null };
    }

    const { sourcePersonId, targetPersonId } = validation;
    const [selectedParentId] = validation.choice.parentIds;
    const isolateParent = validation.choice.parentIds.length === 1
        && familyHasSecondPartner(validation.family, selectedParentId);
    const family = isolateParent
        ? createParentChildFamily(selectedParentId, sourcePersonId)
        : validation.family;
    if (isolateParent)
    {
        const role = familyPartnerRole(validation.family, selectedParentId, { explicitOnly: true });
        const hint = role === 'father' ? 'HUSB' : role === 'mother' ? 'WIFE' : '';
        if (familyPartnerAId(family) === selectedParentId) family.partnerARoleHint = hint;
        else family.partnerBRoleHint = hint;
    }
    if (validation.choice.parentIds.length === 1)
    {
        const parentId = validation.choice.parentIds[0];
        const sourceType = parentChildRelationshipType(validation.family, parentId, sourcePersonId);
        unlinkSetFamilyChildren(family, [...unlinkFamilyChildrenIds(family), sourcePersonId]);
        if (!Object.hasOwn(family.parentChildTypes || {}, parentChildRelationshipKey(parentId, sourcePersonId)))
            setParentChildRelationshipType(family, parentId, sourcePersonId, sourceType);
    }
    unlinkSetFamilyChildren(family, [
        ...unlinkFamilyChildrenIds(family),
        targetPersonId
    ]);
    validation.choice.parentIds.forEach(parentId =>
    {
        setParentChildRelationshipType(family, parentId, targetPersonId, detailType);
    });
    family.updatedAt = new Date().toISOString();

    return {
        ok: true,
        family,
        relationshipType: 'sibling',
        warning: null
    };
}

function connectParentToChild(parentId, childId, explicitRole = '', detailType = 'Biological')
{
    let family = parentCreationFamily(parentId, childId);
    const existingParent = family && [familyPartnerAId(family), familyPartnerBId(family)].find(Boolean);
    const edges = family
        ? inheritedParentageEdges(family, existingParent, parentId, childId, detailType, explicitRole)
        : [plannedParentageEdge(parentId, childId, detailType, null, explicitRole)];
    const validation = validatePlannedParentage(edges);
    if (!validation.ok) return validation;
    const warning = parentWarningForConnection(parentId, childId);
    if (!family) family = createParentChildFamily(parentId, childId, explicitRole);
    else if (!assignParentToFamily(family, parentId, explicitRole))
        return { ok: false, title: peopleText('relationships.parentFamilyUnavailable'), message: peopleText('relationships.selectedParentFamilyUnavailable') };
    for (const edge of edges)
        setParentChildRelationshipType(family, edge.parentId, edge.childId, edge.type);
    family.updatedAt = new Date().toISOString();
    return { ok: true, family, relationshipType: 'parentChild', warning };
}

function getPartnerRelationshipBetween(personAId, personBId)
{
    return centralFamilyRecords().find(family =>
    {
        const a = familyPartnerAId(family);
        const b = familyPartnerBId(family);

        return (a === personAId && b === personBId) || (a === personBId && b === personAId);
    }) || null;
}

function connectPartners(personAId, personBId, options = {})
{
    const validation =
        validatePartnerConnection(personAId, personBId);

    if (!validation.ok)
    {
        return validation;
    }

    const personA = getPerson(personAId);
    const personB = getPerson(personBId);

    const existingChildrenFamilyId =
        String(options.existingChildrenFamilyId || '');

    const existingChildrenFamily = existingChildrenFamilyId
        ? centralFamilyRecords().find(family =>
            family.id === existingChildrenFamilyId && family.projectId === personA.projectId
              && familyIncludesPerson(family, personAId)
              && !familyHasSecondPartner(family, personAId)
              && unlinkFamilyChildrenIds(family).length > 0
        )
        : null;

    if (existingChildrenFamilyId && !existingChildrenFamily)
        return { ok: false, title: peopleText('relationships.familyNotFound'), message: peopleText('relationships.selectedFamilyUnavailable') };

    if (existingChildrenFamily)
    {
        const plan = planPartnerAttachment(existingChildrenFamily, personAId, personBId);
        return plan.ok ? applyPartnerAttachment(existingChildrenFamily, personBId, plan) : plan;
    }

    const id =
        uniqueFamilyId(
            relationshipIdForPartners(personAId, personBId)
        );

    const family = {
        id,
        projectId:
          personA.projectId
          || personB.projectId
          || currentProjectId(),
        type: 'family',
        gedcomXref:
          `@F${id.replace(/[^a-z0-9]/gi, '').toUpperCase()}@`,
        partnerAId: personAId,
        partnerBId: personBId,
        partnerARoleHint:
          relationshipRoleHintForPerson(personAId),
        partnerBRoleHint:
          relationshipRoleHintForPerson(personBId),
        relationshipType: 'Married',
        relationshipStatus: 'active',
        childIds: [],
        events: [],
        attributes: [],
        notes: [],
        citations: [],
        mediaIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };

    centralFamilyRecords().push(family);

    return {
        ok: true,
        family,
        relationshipType: 'partner',
        warning: null
    };
}

function connectPeopleByRelationship({
    anchorPersonId,
    relativePersonId,
    relationshipType,
    parentFamilySelection = '',
    detailType = '',
    explicitParentRole = '',
    partnerChildrenMode = PARTNER_CHILDREN_ADD_PARENT,
    changes = null
} = {})
{
    const anchorId = String(anchorPersonId || '');
    const relativeId = String(relativePersonId || '');
    const type =
        normalizeConnectRelationshipType(relationshipType);

    const normalizedPartnerChildrenMode =
        normalizePartnerChildrenMode(partnerChildrenMode);
    const effectiveDetailType = type === 'partner'
        ? ADD_PERSON_RELATIONSHIP_TYPES.includes(detailType) ? detailType : 'Married'
        : PARENT_CHILD_RELATIONSHIP_TYPES.includes(detailType) ? detailType : 'Biological';

    const validation = validateRelationshipConnection({
        anchorPersonId: anchorId,
        relativePersonId: relativeId,
        relationshipType: type,
        parentFamilySelection,
        detailType: effectiveDetailType,
        explicitParentRole,
        partnerChildrenMode: normalizedPartnerChildrenMode
    });

    if (!validation.ok)
    {
        return validation;
    }

    let result;

    if (type === 'parent')
    {
        result = parentFamilySelection
            ? applyParentChildFamilyPlan(validation)
            : connectParentToChild(relativeId, anchorId, explicitParentRole, effectiveDetailType);
    }
    else if (type === 'child')
    {
        result = applyParentChildFamilyPlan(validation);
    }
    else if (type === 'sibling')
    {
        result = connectSiblingsThroughFamily(
            anchorId,
            relativeId,
            parentFamilySelection,
            effectiveDetailType
        );
    }
    else
    {
        const existingChildrenFamily =
            normalizedPartnerChildrenMode ===
            PARTNER_CHILDREN_ADD_PARENT
                ? singleParentFamilyWithChildrenForPerson(anchorId)
                : null;

        result = connectPartners(
            anchorId,
            relativeId,
            {
                existingChildrenFamilyId:
              existingChildrenFamily?.id || ''
            }
        );
    }

    if (!result.ok) return result;

    if (type === 'parent' && !parentFamilySelection)
    {
        const parentId = relativeId;
        const childId = anchorId;
        const key = parentChildRelationshipKey(parentId, childId);
        if (!Object.hasOwn(result.family.parentChildTypes || {}, key))
        {
            setParentChildRelationshipType(result.family, parentId, childId, effectiveDetailType);
        }
    }
    if (type === 'partner')
    {
        result.family.relationshipType = effectiveDetailType;
        result.family.relationshipStatus = partnerRelationshipDefinition(effectiveDetailType).status;

    }

    const affectedPersonIds = [anchorId, relativeId, validation.retainedParentId, validation.newParentId,
        ...(result.reconciledChildIds || [])].filter(Boolean);
    const affectedFamilyIds = [result.family?.id, validation.sourceFamily?.id,
        ...(result.reconciledFamilyIds || [])].filter(Boolean);
    if (changes) recordProjectMutation(changes, result.family?.projectId, 'families');
    else commitFamilyMutation(result.family?.projectId, false, affectedPersonIds, affectedFamilyIds);

    return {
        ...result,
        anchorPersonId: anchorId,
        relativePersonId: relativeId,
        connectType: type,
        partnerChildrenMode:
          type === 'partner'
              ? normalizedPartnerChildrenMode
              : ''
    };
}
