function parentChildRelationshipKey(
    parentId,
    childId
)
{
    return `${parentId || ''}|${childId || ''}`;
}

function parentChildRelationshipType(
    family,
    parentId,
    childId
)
{
    const key = parentChildRelationshipKey(
        parentId,
        childId
    );

    return normalizeParentChildRelationshipType(
        family?.parentChildTypes?.[key]
    );
}

function parentChildRelationshipTypeFieldLabel()
{
    return peopleText('relationships.parentChildTypeField');
}

function parentChildRelationshipTypeOptions(
    selected = 'Biological'
)
{
    const active =
        normalizeParentChildRelationshipType(selected);

    return PARENT_CHILD_RELATIONSHIP_TYPES
        .map(value => `
          <option
            value="${escapeHtml(value)}"
            ${value === active ? 'selected' : ''}>
            ${escapeHtml(peopleParentChildTypeLabel(value))}
          </option>
        `)
        .join('');
}

function setParentChildRelationshipType(
    family,
    parentId,
    childId,
    value = 'Biological'
)
{
    if (!family || !parentId || !childId) return;

    const key = parentChildRelationshipKey(
        parentId,
        childId
    );

    family.parentChildTypes = {
        ...sanitizeParentChildTypes(
            family.parentChildTypes
        ),
        [key]:
          normalizeParentChildRelationshipType(value)
    };
}

function removeParentChildRelationshipType(
    family,
    parentId,
    childId
)
{
    if (!family || !parentId || !childId) return;

    const key = parentChildRelationshipKey(
        parentId,
        childId
    );

    const next = {
        ...sanitizeParentChildTypes(
            family.parentChildTypes
        )
    };

    delete next[key];
    family.parentChildTypes = next;
}

function relationGender(person)
{
    return String(person?.gender || '').toLowerCase();
}

function parentRelationLabel(person)
{
    const role = { male: 'father', female: 'mother' }[relationGender(person)] || 'parent';
    return peopleText(`relationships.relationLabels.${role}`);
}

function siblingRelationLabel(person)
{
    const role = { male: 'brother', female: 'sister' }[relationGender(person)] || 'sibling';
    return peopleText(`relationships.relationLabels.${role}`);
}

function childRelationLabel(person)
{
    const role = { male: 'son', female: 'daughter' }[relationGender(person)] || 'child';
    return peopleText(`relationships.relationLabels.${role}`);
}

function relationMeta(
    label,
    person,
    qualifier = ''
)
{
    const relationshipLabel = [
        label,
        qualifier
    ].filter(Boolean).join(' · ');

    const birth = formatGenealogyDateLabel(person?.birth);

    return [
        relationshipLabel,
        birth
    ].filter(Boolean).join(' · ');
}

function partnerRelationshipDateSummary(family)
{
    const type = familyRelationshipType(family);
    const definition = partnerRelationshipDefinition(type);
    const startEvent = partnerRelationshipStartEvent(family, type);
    const endEvent = partnerRelationshipEndEvent(family, type);
    const startLabel = formatGenealogyDateLabel(startEvent?.date);
    const endLabel = definition.hasEnd
        ? formatGenealogyDateLabel(endEvent?.date)
        : '';

    return {
        startLabel,
        endLabel,
        rangeLabel: startLabel && endLabel
            ? `${startLabel} – ${endLabel}`
            : startLabel
                ? (definition.hasEnd ? peopleText('relationships.fromDate', { date: startLabel }) : startLabel)
                : endLabel
                    ? peopleText('relationships.toDate', { date: endLabel })
                    : ''
    };
}

function partnerRelationshipMeta(family)
{
    const type = familyRelationshipType(family);
    const displayType = type === 'Unknown relationship' ? peopleText('relationships.partner') : partnerRelationshipTypeLabel(type);
    const date = partnerRelationshipDateSummary(family).rangeLabel;
    return [displayType, date].filter(Boolean).join(' · ');
}

function getRelationshipGroups(personId, index)
{
    const parents = getParents(personId, index);
    const siblings = getSiblings(personId, index, parents);
    const partnerRelationships = getPartnerRelationships(personId, index);
    const children = getChildren(personId, index);
    const findParentFamily = (parentId, childId) => unlinkFindCentralFamilyForParentChild(
        parentId, childId, '', index?.parentFamilies(childId)
    );

    return [
        {
            key: 'parents',
            title: peopleText('relationships.parents'),
            items: parents.map(parent =>
            {
                const family =
                    findParentFamily(
                        parent.id,
                        personId
                    );

                const type = parentChildRelationshipType(
                    family,
                    parent.id,
                    personId
                );

                return {
                    kind: 'parent',
                    person: parent,
                    personId,
                    relatedPersonId: parent.id,
                    familyId: family?.id || '',
                    meta: relationMeta(
                        parentRelationLabel(parent),
                        parent,
                        type === 'Biological' ? '' : peopleParentChildTypeLabel(type)
                    ),
                    canEdit: true,
                    canUnlink: true
                };
            })
        },
        {
            key: 'siblings',
            title: peopleText('relationships.siblings'),
            items: siblings.map(sibling => ({
                kind: 'sibling',
                person: sibling,
                personId,
                relatedPersonId: sibling.id,
                familyId: '',
                meta: relationMeta(
                    siblingRelationLabel(sibling),
                    sibling
                ),
                canEdit: false,
                canUnlink: false
            }))
        },
        {
            key: 'partners',
            title: peopleText('relationships.partners'),
            items: partnerRelationships
                .map(relationship =>
                {
                    const partner = (index?.lookupPerson || getPerson)(getRelationshipPartnerId(relationship, personId));

                    if (!partner) return null;

                    return {
                        kind: 'partner',
                        person: partner,
                        personId,
                        relatedPersonId: partner.id,
                        familyId: relationship.id || '',
                        meta: partnerRelationshipMeta(relationship),
                        canEdit: true,
                        canUnlink: true
                    };
                })
                .filter(Boolean)
        },
        {
            key: 'children',
            title: peopleText('relationships.children'),
            items: children.map(child =>
            {
                const family =
                    findParentFamily(
                        personId,
                        child.id
                    );

                const type = parentChildRelationshipType(
                    family,
                    personId,
                    child.id
                );

                return {
                    kind: 'child',
                    person: child,
                    personId,
                    relatedPersonId: child.id,
                    familyId: family?.id || '',
                    meta: relationMeta(
                        childRelationLabel(child),
                        child,
                        type === 'Biological' ? '' : peopleParentChildTypeLabel(type)
                    ),
                    canEdit: true,
                    canUnlink: true
                };
            })
        }
    ];
}

function renderRelation(item)
{
    const person = item?.person;

    if (!person) return '';

    const name = personDisplayName(person);
    const metaId = item.kind === 'partner' && item.meta
        ? `relation-meta-${item.personId}-${item.familyId}`
        : '';

    const actions =
        item.canEdit || item.canUnlink
            ? `
            <div
              class="relation-actions"
              aria-label="${escapeHtml(peopleText('relationships.relationshipActions'))}">

              ${item.canEdit
                    ? `
                  <button
                    class="relation-action-button"
                    type="button"
                    aria-label="${escapeHtml(peopleText('relationships.editRelationshipWith', { name }))}"
                    data-edit-relationship>
                    ${icon.edit}
                  </button>
                `
                    : ''}

              ${item.canUnlink
                    ? `
                  <button
                    class="relation-action-button danger"
                    type="button"
                    aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', { name }))}"
                    title="${escapeHtml(peopleText('relationships.removeRelationship'))}"
                    data-unlink-relationship>
                    ${icon.unlink}
                  </button>
                `
                    : ''}
            </div>
          `
            : '';

    return `
        <div
          class="relation-row"
          data-relationship-row
          data-relationship-kind="${escapeHtml(item.kind)}"
          data-relationship-person-id="${escapeHtml(item.personId)}"
          data-relationship-related-person-id="${escapeHtml(item.relatedPersonId)}"
          data-relationship-family-id="${escapeHtml(item.familyId)}">

          <button
            class="relation-row-main"
            type="button"
            data-select-relationship-person="${escapeHtml(person.id)}"
            aria-label="${escapeHtml(peopleText('relationships.selectNamed', { name }))}"
            ${metaId ? `aria-describedby="${escapeHtml(metaId)}"` : ''}>

            ${renderPersonAvatar(
                person,
                'small-avatar',
                {
                    element: 'span',
                    decorative: true
                }
            )}

            <span class="relation-row-copy">
              <strong data-user-content>${escapeHtml(name)}</strong>
              <span ${metaId ? `id="${escapeHtml(metaId)}"` : ''}>${escapeHtml(item.meta)}</span>
            </span>
          </button>

          ${actions}
        </div>
      `;
}

function renderRelationshipGroup(group)
{
    if (!group?.items?.length) return '';

    return `
        <section class="relationship-group">
          <div class="relation-group-title">
            ${escapeHtml(group.title)}
          </div>

          <div>
            ${group.items.map(renderRelation).join('')}
          </div>
        </section>
      `;
}

function relationshipCount(personId, groups = getRelationshipGroups(personId))
{
    return groups
        .reduce(
            (total, group) =>
                total + group.items.length,
            0
        );
}

function renderRelationships(personId, relationshipGroups = getRelationshipGroups(personId))
{
    const groups = relationshipGroups
        .map(renderRelationshipGroup)
        .filter(Boolean);

    if (!groups.length)
    {
        return renderInspectorSectionEmpty(peopleText('relationships.noImmediateRelationships'));
    }

    return `
        <div class="relationship-list">
          ${groups.join('')}
        </div>
      `;
}

function getGenderForRelativeType(relativeType)
{
    const map = {
        father: 'Male',
        mother: 'Female',
        son: 'Male',
        daughter: 'Female',
        brother: 'Male',
        sister: 'Female',
        parent: 'Unknown',
        child: 'Unknown',
        partner: 'Unknown'
    };

    return map[String(relativeType || '').toLowerCase()] || 'Unknown';
}

function statusDotClass(status)
{
    if (status === 'Deceased') return 'deceased';
    if (status === 'Unknown') return 'unknown';
    return 'living';
}

function normalizeLivingStatus(status)
{
    if (status === 'Deceased') return 'Deceased';
    if (status === 'Unknown') return 'Unknown';
    return 'Living';
}

function livingStatusChipTone(
    status
)
{
    const safeStatus =
        normalizeLivingStatus(
            status
        );

    if (
        safeStatus === 'Deceased'
    )
    {
        return 'app-chip--deceased';
    }

    if (
        safeStatus === 'Unknown'
    )
    {
        return 'app-chip--unknown';
    }

    return 'app-chip--living';
}

function renderLivingStatusChip(
    status,
    gender
)
{
    const safeStatus =
        normalizeLivingStatus(
            status
        );

    return `
        <span
          class="
            app-chip
            ${livingStatusChipTone(
                safeStatus
            )}
            living-status-chip
          ">

          <span
            class="
              add-person-status-dot
              ${statusDotClass(
                    safeStatus
                )}
            "
            aria-hidden="true">
          </span>

          <span>
            ${escapeHtml(
                peopleLivingStatusLabel(safeStatus, gender)
                || safeStatus
            )}
          </span>
        </span>
      `;
}

function normalizeConnectRelationshipType(type)
{
    const value = String(type || '').toLowerCase();

    if (['father', 'mother', 'parent'].includes(value)) return 'parent';
    if (['son', 'daughter', 'child'].includes(value)) return 'child';
    if (['brother', 'sister', 'sibling'].includes(value)) return 'sibling';
    if (['partner', 'spouse', 'husband', 'wife'].includes(value)) return 'partner';

    return 'parent';
}

function connectRelationshipLabel(type)
{
    return peopleText(`relationships.${normalizeConnectRelationshipType(type) || 'parent'}`);
}

function connectedRelativeToast(personName, type)
{
    return peopleText(`relationships.connectedAs.${normalizeConnectRelationshipType(type) || 'parent'}`,
        { person: personName });
}

// Canonical label for matching and sorting; display uses personDisplayName.
function connectPersonName(person)
{
    const name = formatPersonFullName(person);
    return !name || isUnnamedFatherPlaceholder(person) ? unknownPersonName(person) : name;
}

function connectPersonLifeLine(person)
{
    const birth = formatGenealogyDateLabel(person?.birth);
    const death = formatGenealogyDateLabel(person?.death);

    if (birth && death) return `${birth} – ${death}`;
    if (birth) return birth;
    if (death) return i18nT('tree:connect.died', { date: death, ...personGenderContext(person?.gender) });

    return i18nT('tree:connect.datesUnknown');
}

function connectPersonPlaceLine(person)
{
    return personEventPlaceDisplay(person, 'birth') || personEventPlaceDisplay(person, 'death');
}

function connectPersonExistingRelationships(anchorPersonId)
{
    const connected = new Map();
    const add = (personId, type) =>
    {
        if (!personId || personId === anchorPersonId) return;
        if (!connected.has(personId)) connected.set(personId, new Set());
        connected.get(personId).add(type);
    };

    getParents(anchorPersonId).forEach(person => add(person.id, 'parent'));
    getChildren(anchorPersonId).forEach(person => add(person.id, 'child'));
    getSiblings(anchorPersonId).forEach(person => add(person.id, 'sibling'));
    getPartnerRelationships(anchorPersonId).forEach(relationship =>
        add(familyPartnerId(relationship, anchorPersonId), 'partner')
    );

    return connected;
}

// searchScore is the shared person search score for the typed words (0 when nothing is typed).
function connectPersonCandidateScore(person, anchorPerson, relationshipType, searchScore)
{
    let score = searchScore ? 80 + searchScore / 10 : 0;
    const type = normalizeConnectRelationshipType(relationshipType);

    const anchorSurname = String(anchorPerson?.names?.last || '').toLowerCase();
    const personSurname = String(person?.names?.last || '').toLowerCase();

    if (anchorSurname && personSurname && anchorSurname === personSurname) score += 24;

    const anchorBirthPlace = getPlaceEventDisplay(anchorPerson?.birth).toLowerCase();
    const personBirthPlace = getPlaceEventDisplay(person?.birth).toLowerCase();

    if (anchorBirthPlace && personBirthPlace && anchorBirthPlace === personBirthPlace) score += 12;

    const gender = String(person?.gender || '').toLowerCase();

    if (type === 'parent')
    {
        const anchorSort = Number(anchorPerson?.birth?.sortDate || 0);
        const candidateSort = Number(person?.birth?.sortDate || 0);
        if (anchorSort && candidateSort && candidateSort < anchorSort) score += 18;
    }

    if (type === 'child')
    {
        const anchorSort = Number(anchorPerson?.birth?.sortDate || 0);
        const candidateSort = Number(person?.birth?.sortDate || 0);
        if (anchorSort && candidateSort && candidateSort > anchorSort) score += 18;
    }

    if (type === 'partner' && ['male', 'female', 'unknown'].includes(gender))
    {
        score += 4;
    }

    return score;
}

function connectPersonCandidates()
{
    const anchor = getPerson(connectPersonModalState.anchorPersonId);
    if (!anchor) return [];

    const tokens = personSearchTokens(connectPersonModalState.query);
    const relationshipType = connectPersonModalState.relationshipType
        ? normalizeConnectRelationshipType(connectPersonModalState.relationshipType) : '';
    const connected = connectPersonExistingRelationships(anchor.id);
    const projectId = currentProjectId();
    const collator = new Intl.Collator(state.language, { numeric: true });
    // Read through the shared person search (#989); typed words match the same text as every people picker.
    const candidates = [];
    for (const entry of projectPersonSearch(acquireProjectReadModel(projectId)))
    {
        if (entry.person.id === anchor.id || (!tokens.length && connected.has(entry.person.id))) continue;
        const searchScore = tokens.length ? personSearchScore(entry, tokens) : 0;
        if (tokens.length && !searchScore) continue;
        candidates.push({ entry, score: connectPersonCandidateScore(entry.person, anchor, relationshipType, searchScore) });
    }
    if (tokens.length) prepareProjectPersonSearch(projectId);
    return candidates.sort((a, b) => b.score - a.score || collator.compare(a.entry.name, b.entry.name))
        .slice(0, tokens.length ? 12 : relationshipType ? 3 : 12)
        .map(item => item.entry.person);
}

function connectPersonSelectedValidation()
{
    if (!connectPersonModalState.relationshipType) return { ok: false };
    if (!connectPersonModalState.selectedPersonId) return { ok: true };
    if (connectPersonModalState.relationshipType === 'parent'
        && !connectPersonModalState.parentFamilySelection)
    {
        return { ok: false, title: peopleText('relationships.selectParentFamily'),
            message: peopleText('relationships.chooseParentAloneOrPartner') };
    }

    return validateRelationshipConnection({
        anchorPersonId: connectPersonModalState.anchorPersonId,
        relativePersonId: connectPersonModalState.selectedPersonId,
        relationshipType: connectPersonModalState.relationshipType,
        parentFamilySelection: connectPersonModalState.parentFamilySelection,
        detailType: connectPersonDetailType(),
        partnerChildrenMode: connectPersonModalState.partnerChildrenMode
    });
}

function biologicalParentConflict(parentId, childId, additionalParentIds = [], genderOverride = '', explicitRole = '', proposedEdges = [], excludedFamilyIds = null)
{
    const roleFromGender = gender => ({ male: 'father', female: 'mother' })[String(gender || '').toLowerCase()] || '';
    const parents = new Map();
    for (const family of parentFamiliesForPerson(childId))
    {
        if (excludedFamilyIds?.has?.(family.id)) continue;
        for (const id of [familyPartnerAId(family), familyPartnerBId(family)])
        {
            if (!id || id === parentId || parentChildRelationshipType(family, id, childId) !== 'Biological') continue;
            if (!parents.has(id)) parents.set(id, new Set());
            const role = familyPartnerRole(family, id);
            if (role) parents.get(id).add(role);
        }
    }
    for (const id of additionalParentIds)
    {
        if (!id || id === parentId) continue;
        if (!parents.has(id)) parents.set(id, new Set());
        const edge = proposedEdges.find(item => item.parentId === id && item.childId === childId);
        const role = edge ? edge.role : roleFromGender(getPerson(id)?.gender);
        if (role) parents.get(id).add(role);
    }
    const role = explicitRole || roleFromGender(genderOverride || getPerson(parentId)?.gender);
    const gender = roleFromGender(genderOverride || getPerson(parentId)?.gender);
    return parents.size >= 2 || Boolean(role && [...parents.values()].some(roles => roles.has(role)))
        || Boolean(gender && [...parents.keys()].some(id => roleFromGender(getPerson(id)?.gender) === gender));
}

function connectPersonDetailType()
{
    const type = normalizeConnectRelationshipType(connectPersonModalState.relationshipType);
    if (connectPersonModalState.detailType) return connectPersonModalState.detailType;
    if (type === 'partner') return 'Married';
    if (type === 'sibling' && unknownSiblingParentChoice(connectPersonModalState.parentFamilySelection))
        return 'Unknown parentage';
    return 'Biological';
}

function renderConnectPersonDetailSelector()
{
    const type = normalizeConnectRelationshipType(connectPersonModalState.relationshipType);
    if (!type) return '';
    const value = connectPersonDetailType();
    const options = type === 'partner'
        ? addPersonRelationshipTypeOptions(value)
        : parentChildRelationshipTypeOptions(value);
    return `<div class="field add-person-select-field connect-person-detail-field">
      <label for="connectPersonDetailType">${escapeHtml(type === 'partner' ? peopleText('relationships.relationshipType') : parentChildRelationshipTypeFieldLabel())}</label>
      <select class="compact-select add-person-select" id="connectPersonDetailType" data-connect-detail-type>${options}</select>
      <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
    </div>`;
}

function connectPersonActiveWarning()
{
    if (!connectPersonModalState.relationshipType) return null;
    const anchor = getPerson(connectPersonModalState.anchorPersonId);
    const selected = getPerson(connectPersonModalState.selectedPersonId);
    const type = normalizeConnectRelationshipType(connectPersonModalState.relationshipType);

    if (!anchor) return null;

    if (!selected && type === 'parent' && getParents(anchor.id).length > 0)
    {
        return {
            severity: 'warning',
            title: peopleText('relationships.warningTitle'),
            message: additionalParentWarningText(anchor.id, getParents(anchor.id).length)
        };
    }

    if (!selected) return null;

    return relationshipWarningForConnection({
        anchorPersonId: anchor.id,
        relativePersonId: selected.id,
        relationshipType: type
    });
}

function connectPersonNoticeHtml(notice)
{
    if (!notice)
    {
        return `<div class="connect-person-warning" data-connect-warning hidden></div>`;
    }

    const isBlocking = notice.severity === 'blocking';

    return `<div class="connect-person-warning ${isBlocking ? 'is-blocking' : ''}" data-connect-warning>
        <div class="connect-person-warning-title">${icon.warning}<span>${escapeHtml(notice.title || peopleText('relationships.warningTitle'))}</span></div>
        <p>${escapeHtml(notice.message || '')}</p>
      </div>`;
}

function connectPersonWarningHtml()
{
    if (!connectPersonModalState.relationshipType) return '';
    const validation = connectPersonSelectedValidation();

    if (!validation.ok)
    {
        return connectPersonNoticeHtml({
            severity: 'blocking',
            title: validation.title || peopleText('relationships.cannotConnect'),
            message: validation.message || peopleText('relationships.cannotCreateRelationship')
        });
    }

    return connectPersonNoticeHtml(connectPersonActiveWarning());
}

function renderConnectPersonResult(person, connectedTypes = null)
{
    const selected = person.id === connectPersonModalState.selectedPersonId;
    const place = connectPersonPlaceLine(person);
    const connectedLabel = connectedTypes?.size
        ? i18nT('tree:connect.alreadyConnectedAs', { types: [...connectedTypes].map(connectRelationshipLabel).join(', ') })
        : '';

    return `<button class="connect-person-result ${selected ? 'is-selected' : ''}" type="button" data-connect-person-result="${escapeHtml(person.id)}" aria-pressed="${selected ? 'true' : 'false'}">
        ${renderPersonAvatar(person, 'connect-person-avatar')}
        <span class="connect-person-result-copy">
          <strong data-user-content>${escapeHtml(personDisplayName(person))}</strong>
          <span>${escapeHtml(connectPersonLifeLine(person))}</span>
          ${place ? `<span>${escapeHtml(place)}</span>` : ''}
          ${connectedLabel ? `<span class="connect-person-related-status">${escapeHtml(connectedLabel)}</span>` : ''}
        </span>
      </button>`;
}

function renderConnectPersonResults()
{
    const candidates = connectPersonCandidates();
    const connected = connectPersonExistingRelationships(connectPersonModalState.anchorPersonId);

    if (!candidates.length)
    {
        return `<div class="connect-person-empty">${escapeHtml(i18nT('tree:connect.noMatches'))}</div>`;
    }

    return `<div class="connect-person-results">
        ${candidates.map(person => renderConnectPersonResult(person, connected.get(person.id))).join('')}
      </div>`;
}

// The choices under the relationship: its kind, the partner's children, which parents and
// any warning. The Connect relative window and the media viewer's link step both show them.
function renderConnectPersonOptions()
{
    const anchor = getPerson(connectPersonModalState.anchorPersonId);
    const relationshipType = connectPersonModalState.relationshipType;
    const selectedPerson = getPerson(connectPersonModalState.selectedPersonId);
    const selectedValidation = connectPersonSelectedValidation();
    return `${renderConnectPersonDetailSelector()}

        ${relationshipType ? renderPartnerChildrenSelector({
            anchorPersonId: anchor?.id || '',
            relationshipType,
            selectedPersonId: connectPersonModalState.selectedPersonId,
            selectedValue: connectPersonModalState.partnerChildrenMode,
            controlId: 'connectPersonPartnerChildrenMode'
        }) : ''}

        ${relationshipType && (relationshipType !== 'parent' || selectedPerson)
            && (relationshipType !== 'sibling' || selectedPerson
                || parentIdsForPerson(anchor?.id || '').length)
            ? renderParentFamilySelector({
            anchorPersonId: anchor?.id || '',
            relationshipType,
            otherPersonId: selectedPerson?.id || '',
            selectedValue:
            connectPersonModalState
                .parentFamilySelection,
            controlId:
            'connectPersonParentFamily',
            showSelectionLabel:
            false,
            reconcilesExistingParent: Boolean(selectedValidation?.ok && selectedValidation?.mode === 'reconcile-single-parent')
        }) : ''}

        ${connectPersonWarningHtml()}`;
}

function renderConnectPersonModalHtml()
{
    const anchor = getPerson(connectPersonModalState.anchorPersonId);
    const anchorName = personDisplayName(anchor);
    const relationshipType = connectPersonModalState.relationshipType;
    const selectedPerson = getPerson(connectPersonModalState.selectedPersonId);
    const selectedValidation = connectPersonSelectedValidation();
    const connectDisabled = !relationshipType || !selectedPerson || !selectedValidation.ok;
    const connectHint = !relationshipType ? i18nT('tree:connect.needsRelationship')
        : !selectedPerson ? i18nT('tree:connect.needsPerson') : '';
    const resultTitle = i18nT(connectPersonModalState.query ? 'tree:toolbar.searchResults'
        : relationshipType ? 'tree:connect.suggestedMatches' : 'tree:connect.peopleInProject');

    return `<div class="modal connect-person-modal" role="dialog" aria-modal="true" aria-labelledby="connectPersonTitle">
        <div class="modal-header connect-person-header">
          <div class="connect-person-header-icon" aria-hidden="true">${icon.link}</div>
          <div>
            <h2 id="connectPersonTitle">${escapeHtml(peopleText('relationships.connectExistingPerson'))}</h2>
            <p>${escapeHtml(i18nT('tree:connect.subtitle', { person: anchorName }))}</p>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>

        <div class="connect-person-layout">
          <aside class="connect-person-left">
            <div class="field add-person-select-field">
              <label for="connectPersonRelationship">${escapeHtml(i18nT('tree:connect.selectRelationship'))}</label>
              <select class="compact-select add-person-select" id="connectPersonRelationship" data-connect-relationship>
                <option value="" ${!relationshipType ? 'selected' : ''}>${escapeHtml(i18nT('tree:connect.selectRelationship'))}</option>
                ${['parent', 'child', 'sibling', 'partner'].map(value => `<option value="${value}" ${value === relationshipType ? 'selected' : ''}>${escapeHtml(connectRelationshipLabel(value))}</option>`).join('')}
              </select>
              <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
            </div>

            ${renderConnectPersonOptions()}
          </aside>

          <section class="connect-person-main">
            <div class="field">
              <label for="connectPersonSearch">${escapeHtml(resultTitle)}</label>
              <div class="connect-person-search-shell">
                ${icon.search}
                <input id="connectPersonSearch" data-connect-search value="${escapeHtml(connectPersonModalState.query)}" placeholder="${escapeHtml(i18nT('tree:connect.searchPlaceholder'))}" autocomplete="off">
              </div>
            </div>

            <div class="connect-person-results-panel">
              ${renderConnectPersonResults()}
            </div>

            <button class="connect-person-create" type="button" data-connect-create-new ${relationshipType ? '' : 'disabled'}>
              <span class="connect-person-create-icon" aria-hidden="true">${icon.addperson}</span>
              <span class="connect-person-create-copy">
                <strong>${escapeHtml(i18nT('tree:connect.cantFind'))}</strong>
                <span>${escapeHtml(i18nT(relationshipType ? `tree:connect.createNew.${normalizeConnectRelationshipType(relationshipType)}` : 'tree:connect.createNeedsRelationship'))}</span>
              </span>
              <span class="connect-person-create-chevron" aria-hidden="true">${icon.chevron}</span>
            </button>
          </section>
        </div>

        <div class="modal-footer connect-person-footer">
          ${connectHint ? `<p class="connect-person-footer-hint" id="connectPersonHint">${escapeHtml(connectHint)}</p>` : ''}
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button primary" type="button" id="connectPersonConfirm" ${connectDisabled ? 'disabled' : ''}${connectHint ? ' aria-describedby="connectPersonHint"' : ''}>${escapeHtml(i18nT('tree:connect.connect'))}</button>
        </div>
      </div>`;
}

function refreshConnectPersonModal()
{
    const previousLayout = modalBackdrop.querySelector('.connect-person-layout');
    const scrollTop = previousLayout?.scrollTop || 0;
    const searchWasFocused = document.activeElement?.matches('[data-connect-search]');
    const selectionStart = searchWasFocused ? document.activeElement.selectionStart : null;
    modalBackdrop.innerHTML = renderConnectPersonModalHtml();
    modalBackdrop.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeModal));
    bindConnectPersonModalControls();

    const layout = modalBackdrop.querySelector('.connect-person-layout');
    if (layout) layout.scrollTop = scrollTop;
    const input = modalBackdrop.querySelector('[data-connect-search]');
    if (input && searchWasFocused)
    {
        input.focus({ preventScroll: true });
        input.setSelectionRange(selectionStart, selectionStart);
    }
}

function bindConnectPersonModalControls()
{
    const modal = modalBackdrop.querySelector('.connect-person-modal');
    if (!modal) return;
    bindManageRelativeReturn(connectPersonModalState.managerReturn);

    modal.querySelector('[data-connect-relationship]')?.addEventListener('change', event =>
    {
        connectPersonModalState.relationshipType = event.currentTarget.value
            ? normalizeConnectRelationshipType(event.currentTarget.value) : '';
        connectPersonModalState.selectedPersonId = '';
        connectPersonModalState.detailType = '';
        connectPersonModalState.partnerChildrenMode =
            PARTNER_CHILDREN_ADD_PARENT;

        connectPersonModalState.parentFamilySelection = defaultParentFamilySelection(
            connectPersonModalState.anchorPersonId,
            connectPersonModalState.relationshipType,
            connectPersonModalState.requestedParentFamilySelection
        );
        refreshConnectPersonModal();
    });

    modal.querySelector('[data-connect-detail-type]')?.addEventListener('change', event =>
    {
        connectPersonModalState.detailType = event.currentTarget.value;
        refreshConnectPersonModal();
    });

    modal.querySelector('#connectPersonParentFamily')?.addEventListener('change', event =>
    {
        connectPersonModalState.parentFamilySelection = event.currentTarget.value;
        refreshConnectPersonModal();
    });

    modal.querySelector('#connectPersonPartnerChildrenMode')
        ?.addEventListener('change', event =>
        {
            connectPersonModalState.partnerChildrenMode =
                normalizePartnerChildrenMode(event.currentTarget.value);
        });

    modal.querySelector('[data-connect-search]')?.addEventListener('input', event =>
    {
        connectPersonModalState.query = event.currentTarget.value;
        connectPersonModalState.selectedPersonId = '';
        if (connectPersonModalState.relationshipType === 'parent')
        {
            connectPersonModalState.parentFamilySelection = '';
        }
        refreshConnectPersonModal();
    });

    modal.querySelectorAll('[data-connect-person-result]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            connectPersonModalState.selectedPersonId = button.dataset.connectPersonResult || '';
            connectPersonModalState.parentFamilySelection = defaultParentFamilySelection(
                connectPersonModalState.anchorPersonId, connectPersonModalState.relationshipType, '',
                connectPersonModalState.selectedPersonId);
            refreshConnectPersonModal();
        });
    });

    modal.querySelector('[data-connect-create-new]')?.addEventListener('click', () =>
    {
        if (!connectPersonModalState.relationshipType) return;
        const anchor = getPerson(connectPersonModalState.anchorPersonId);
        const relationshipType = normalizeConnectRelationshipType(connectPersonModalState.relationshipType);
        closeModal({ skipAfterClose: true });

        openAddPersonModal(
            {
                relativeType: relationshipType,
                connectRelationshipType: relationshipType,
                connectAfterCreate: true,
                personId: anchor?.id || connectPersonModalState.anchorPersonId,
                connectToPersonId: anchor?.id || connectPersonModalState.anchorPersonId,
                parentFamilySelection: connectPersonModalState.parentFamilySelection,
                connectionDetailType: connectPersonDetailType(),
                partnerChildrenMode: connectPersonModalState.partnerChildrenMode,
                managerReturn: connectPersonModalState.managerReturn
            }
        );
    });

    modal.querySelector('#connectPersonConfirm')?.addEventListener('click', () =>
    {
        const anchor = getPerson(connectPersonModalState.anchorPersonId);
        const selected = getPerson(connectPersonModalState.selectedPersonId);

        if (!anchor || !selected || !connectPersonModalState.relationshipType) return;

        const validation = connectPersonSelectedValidation();

        if (!validation.ok)
        {
            showToast(validation.message || peopleText('relationships.cannotCreateRelationship'));
            refreshConnectPersonModal();
            return;
        }

        const result = connectPeopleByRelationship({
            anchorPersonId: anchor.id,
            relativePersonId: selected.id,
            relationshipType: connectPersonModalState.relationshipType,
            parentFamilySelection: connectPersonModalState.parentFamilySelection,
            detailType: connectPersonDetailType(),
            partnerChildrenMode: connectPersonModalState.partnerChildrenMode
        });

        if (!result.ok)
        {
            showToast(result.message || peopleText('relationships.couldNotConnect'));
            refreshConnectPersonModal();
            return;
        }

        const successMessage = connectedRelativeToast(personDisplayName(selected), connectPersonModalState.relationshipType);
        if (connectPersonModalState.managerReturn) connectPersonModalState.managerReturn.relatedPersonId = selected.id;

        closeModal();

        state.selectedPersonId = anchor.id;
        state.selectedPeopleId = anchor.id;
        state.treeInspectorCollapsed = false;

        renderActiveModulePreservingView();

        if (result.warning?.message)
        {
            showToast(`${successMessage} ${peopleText('relationships.existingParentLinksKept')}`);
        }
        else
        {
            showToast(successMessage);
        }
    });
}

function openConnectRelativeModal(anchorPersonId, options = {})
{
    const anchor = getPerson(anchorPersonId);
    if (!anchor) return;

    const relationshipType = '';

    connectPersonModalState = {
        anchorPersonId: anchor.id,
        managerReturn: options.managerReturn || null,
        relationshipType,
        detailType: '',
        query: '',
        selectedPersonId: '',
        parentFamilySelection: '',
        requestedParentFamilySelection: options.parentFamilyId || options.parentFamilySelection || '',
        partnerChildrenMode: normalizePartnerChildrenMode(
            options.partnerChildrenMode
        )
    };

    openModal(renderConnectPersonModalHtml());
    bindConnectPersonModalControls();
    if (window.innerWidth > BREAKPOINTS.tablet)
    {
        modalBackdrop.querySelector('[data-connect-search]')?.focus();
    }
}

function openRelativePopover(
    anchor,
    anchorPersonId,
    { focusTreeBranch = true } = {}
)
{
    const openPopover = document.getElementById('relativePopover');
    if (openPopover?.dataset.personId === anchorPersonId
        && (menuLifecycleAnchor === anchor || (anchor.id && menuLifecycleAnchor?.id === anchor.id)))
    {
        closeMenu();
        return;
    }
    closeMenu();

    const person =
        personById(anchorPersonId);

    if (!person || !anchor) return;

    const popover = document.createElement('div');
    popover.className = 'relative-popover';
    popover.id = 'relativePopover';
    popover.dataset.personId = anchorPersonId;

    const label = key => escapeHtml(i18nT(`tree:relative.${key}`));
    const choice = (rel, female, iconHtml) => `<button class="relative-choice${female ? ' female' : ''}" data-rel="${rel}">${iconHtml}${label(rel === 'partner' ? 'partnerSpouse' : rel)}</button>`;
    const gender = female => `<span class="gender-icon">${female ? icon.female : icon.male}</span>`;
    popover.innerHTML = `<div class="relative-popover-body"><h2>${label('newRelative')}</h2><p data-user-content>${escapeHtml(i18nT('tree:relative.toPerson', { person: personDisplayName(person) }))}</p>
        <div class="relative-group">${label('parents')}</div><div class="relative-grid">${choice('father', false, gender(false))}${choice('mother', true, gender(true))}</div>
        <div class="relative-group">${label('partner')}</div><div class="relative-grid" style="grid-template-columns:1fr">${choice('partner', false, `<span class="relative-choice-icon marriage-icon">${icon.marriage}</span>`)}</div>
        <div class="relative-group">${label('children')}</div><div class="relative-grid">${choice('son', false, gender(false))}${choice('daughter', true, gender(true))}</div>
        <div class="relative-group">${label('siblings')}</div><div class="relative-grid">${choice('brother', false, gender(false))}${choice('sister', true, gender(true))}</div>
        <button class="connect-choice" type="button" data-connect-existing><span class="connect-choice-main"><span class="connect-choice-icon">${icon.link}</span><span class="connect-choice-copy"><strong>${escapeHtml(peopleText('relationships.connectExistingPerson'))}</strong><span>${label('linkExisting')}</span></span></span><span class="connect-choice-chevron" aria-hidden="true">${icon.chevron}</span></button></div>`;

    document.body.appendChild(popover);
    if (window.innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(popover, anchor, i18nT('tree:relative.newRelative'));
    else positionRelativePopover(popover, anchor);

    popover.querySelectorAll('[data-rel]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            const rel = button.dataset.rel;
            closeMenu();
            if (focusTreeBranch) setTreeFocusPerson(person.id);
            openAddPersonModal({
                relativeType: rel,
                connectRelationshipType: addPersonConnectionTypeFromRelativeType(rel),
                connectAfterCreate: Boolean(addPersonConnectionTypeFromRelativeType(rel)),
                personId: person.id,
                connectToPersonId: person.id
            });
        });
    });

    popover.querySelector('[data-connect-existing]')?.addEventListener('click', () =>
    {
        closeMenu();
        if (focusTreeBranch) setTreeFocusPerson(person.id);
        openConnectRelativeModal(person.id, { relationshipType: 'parent' });
    });

    bindMenuLifecycle(anchor);
}
function clampNumber(value, min, max)
{
    return Math.max(min, Math.min(value, max));
}

function positionRelativePopover(popover, anchor)
{
    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const gap = 14;
    const arrowSize = 20;
    const arrowCornerPadding = 24;

    const popoverWidth = popover.offsetWidth || 360;
    const popoverHeight = popover.offsetHeight || 560;

    const anchorCenterX = rect.left + rect.width / 2;
    const anchorCenterY = rect.top + rect.height / 2;

    const spaceRight = window.innerWidth - rect.right - margin;
    const spaceLeft = rect.left - margin;

    if (spaceRight < popoverWidth + gap && spaceLeft < popoverWidth + gap)
    {
        const spaceBelow = window.innerHeight - rect.bottom - gap - margin;
        const spaceAbove = rect.top - gap - margin;
        const placeBelow = spaceBelow >= spaceAbove;
        const availableHeight = Math.max(120, placeBelow ? spaceBelow : spaceAbove);
        popover.querySelector('.relative-popover-body').style.maxHeight = `${availableHeight - 2}px`;
        popover.style.left = `${clampNumber(anchorCenterX - popoverWidth / 2, margin, window.innerWidth - popoverWidth - margin)}px`;
        popover.style.top = `${placeBelow ? rect.bottom + gap : rect.top - gap - popover.offsetHeight}px`;
        popover.dataset.arrowSide = 'none';
        return;
    }

    let left;
    let arrowSide;

    if (spaceRight >= popoverWidth + gap)
    {
        left = rect.right + gap;
        arrowSide = 'left';
    }
    else if (spaceLeft >= popoverWidth + gap)
    {
        left = rect.left - popoverWidth - gap;
        arrowSide = 'right';
    }
    else if (spaceRight >= spaceLeft)
    {
        left = clampNumber(rect.right + gap, margin, window.innerWidth - popoverWidth - margin);
        arrowSide = 'left';
    }
    else
    {
        left = clampNumber(rect.left - popoverWidth - gap, margin, window.innerWidth - popoverWidth - margin);
        arrowSide = 'right';
    }

    const preferredTop = anchorCenterY - popoverHeight / 2;
    const maxTop = Math.max(margin, window.innerHeight - popoverHeight - margin);
    const top = clampNumber(preferredTop, margin, maxTop);

    const minArrowTop = arrowCornerPadding;
    const maxArrowTop = Math.max(
        minArrowTop,
        popoverHeight - arrowSize - arrowCornerPadding
    );

    const arrowTop = clampNumber(
        anchorCenterY - top - arrowSize / 2,
        minArrowTop,
        maxArrowTop
    );

    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
    popover.dataset.arrowSide = arrowSide;
    popover.style.setProperty('--relative-popover-arrow-top', `${arrowTop}px`);
}

