// Relationship family choices: parent family options, the parent family and partner children selectors.

const SINGLE_PARENT_FAMILY_CHOICE = '__single_parent__';

function activeProjectFamiliesForPerson(personId)
{
    const person = getPerson(personId);
    const projectId = person?.projectId || currentProjectId();

    return centralFamilyRecords().filter(family =>
        family
          && family.projectId === projectId
          && family.relationshipStatus !== 'deleted'
    );
}

function partnerFamiliesForPerson(personId)
{
    return activeProjectFamiliesForPerson(personId)
        .filter(family => familyIncludesPerson(family, personId));
}

function parentFamiliesForPerson(personId)
{
    return activeProjectFamiliesForPerson(personId)
        .filter(family => unlinkFamilyChildrenIds(family).includes(personId));
}

function familyHasSecondPartner(family, personId)
{
    return Boolean(familyPartnerId(family, personId));
}

function parentFamilyDisplayLabel(family)
{
    const names = [
        familyPartnerAId(family),
        familyPartnerBId(family)
    ]
        .filter(Boolean)
        .map(personDisplayName)
        .filter(Boolean);

    return names.length > 1
        ? `${names[0]} ${peopleText('common.and')} ${names[1]}`
        : names[0] || peopleText('common.family');
}

const UNKNOWN_FATHER_FAMILY_CHOICE = '__unknown_father__';
const UNKNOWN_MOTHER_FAMILY_CHOICE = '__unknown_mother__';
const UNKNOWN_PARENTS_FAMILY_CHOICE = '__unknown_parents__';
const UNKNOWN_SIBLING_PARENT_OPTIONS = Object.freeze([
    { value: UNKNOWN_FATHER_FAMILY_CHOICE, label: 'Create unknown father',
        help: 'An unknown father will be created for both siblings.', roles: ['father'] },
    { value: UNKNOWN_MOTHER_FAMILY_CHOICE, label: 'Create unknown mother',
        help: 'An unknown mother will be created for both siblings.', roles: ['mother'] },
    { value: UNKNOWN_PARENTS_FAMILY_CHOICE, label: 'Create unknown parents',
        help: 'Two unknown parents (father and mother) will be created for both siblings.', roles: ['father', 'mother'] }
]);

function unknownSiblingParentChoice(selection)
{
    return UNKNOWN_SIBLING_PARENT_OPTIONS.find(option => option.value === selection) || null;
}

function siblingParentSelectionHelp(selection)
{
    const raw = unknownSiblingParentChoice(selection)?.help
        || 'The siblings will share the selected parent or parents.';
    const key = PEOPLE_UNKNOWN_SIBLING_HELP_KEYS[raw] || 'siblingsShareSelectedHelp';
    return peopleText(`relationships.${key}`, { defaultValue: raw });
}

function updateSiblingParentSelectionHelp(select)
{
    const section = select?.closest('[data-parent-family-selector]');
    if (!section || section.dataset.parentFamilyType !== 'sibling') return;
    const help = section.querySelector('[data-parent-family-help]');
    if (help) help.textContent = siblingParentSelectionHelp(select.value);
}

function parentFamilyChoices(anchorPersonId, relationshipType, otherPersonId = '')
{
    const type = normalizeConnectRelationshipType(relationshipType);

    if (type === 'sibling')
    {
        const anchorParents = parentIdsForPerson(anchorPersonId);
        const otherParents = otherPersonId ? parentIdsForPerson(otherPersonId) : [];
        if (anchorParents.length && otherParents.length) return [];
        const sourcePersonId = anchorParents.length ? anchorPersonId : otherParents.length ? otherPersonId : '';
        if (!sourcePersonId)
            return UNKNOWN_SIBLING_PARENT_OPTIONS.map(option => ({
                value: option.value,
                label: peopleText(`relationships.${PEOPLE_UNKNOWN_SIBLING_LABEL_KEYS[option.label] || 'createUnknownParents'}`, { defaultValue: option.label }),
                family: null, parentIds: [], sourcePersonId: ''
            }));
        return parentFamiliesForPerson(sourcePersonId).flatMap(family =>
        {
            const parents = [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
            if (!parents.length) return [];
            return [
                ...(parents.length === 2 ? [{
                    value: family.id,
                    label: `${peopleText('relationships.bothParents')} — ${parentFamilyDisplayLabel(family)}`,
                    family,
                    parentIds: parents,
                    sourcePersonId
                }] : []),
                ...parents.map(parentId => ({
                    value: `${family.id}::${parentId}`,
                    label: `${peopleText('relationships.onlyParent')} ${personDisplayName(parentId)}`,
                    family,
                    parentIds: [parentId],
                    sourcePersonId
                }))
            ];
        });
    }

    if (!['parent', 'child'].includes(type)) return [];

    // For Parent, the anchor is the child and the selected person is the parent.
    const parentId = type === 'parent' ? otherPersonId : anchorPersonId;
    if (!parentId || !getPerson(parentId)) return [];

    const existing = partnerFamiliesForPerson(parentId)
        .filter(family => familyHasSecondPartner(family, parentId))
        .map(family => ({
            value: family.id,
            label: type === 'parent'
                ? `${peopleText('relationships.bothParents')} — ${parentFamilyDisplayLabel(family)}`
                : parentFamilyDisplayLabel(family),
            family
        }));

    return [
        ...existing,
        {
            value: SINGLE_PARENT_FAMILY_CHOICE,
            label: peopleText('relationships.onlyNamed', { name: personDisplayName(parentId) }),
            family: null
        }
    ];
}

function defaultParentFamilySelection(
    anchorPersonId,
    relationshipType,
    preferredFamilyId = '',
    otherPersonId = ''
)
{
    const type = normalizeConnectRelationshipType(relationshipType);
    const choices = parentFamilyChoices(anchorPersonId, type, otherPersonId);
    const preferred = String(preferredFamilyId || '');

    if (choices.some(choice => choice.value === preferred))
    {
        return preferred;
    }

    if (type === 'sibling')
    {
        if (choices.some(choice => unknownSiblingParentChoice(choice.value)))
            return UNKNOWN_FATHER_FAMILY_CHOICE;
        if (choices.length === 1) return choices[0].value;
        const families = new Set(choices.map(choice => choice.family.id));
        return families.size === 1 ? choices[0].value : '';
    }

    const partnerChoices = choices.filter(choice =>
        choice.value !== SINGLE_PARENT_FAMILY_CHOICE
    );

    // Default to both parents only when the eligible partner family is unique.
    // With multiple families, require the researcher to choose explicitly.
    if (type === 'parent') return partnerChoices.length === 1
        ? partnerChoices[0].value
        : partnerChoices.length ? '' : choices[0]?.value || '';

    if (partnerChoices.length === 1)
    {
        return partnerChoices[0].value;
    }

    if (!partnerChoices.length)
    {
        return SINGLE_PARENT_FAMILY_CHOICE;
    }

    return '';
}

function validateParentFamilySelection({
    anchorPersonId,
    relationshipType,
    selection,
    otherPersonId = ''
} = {})
{
    const type = normalizeConnectRelationshipType(relationshipType);

    if (!['parent', 'child', 'sibling'].includes(type))
    {
        return { ok: true };
    }

    const choices = parentFamilyChoices(anchorPersonId, type, otherPersonId);
    const selected = String(selection || '');

    if (!selected)
    {
        return {
            ok: false,
            title: peopleText('relationships.selectParentFamily'),
            message: type === 'sibling'
                ? peopleText('relationships.chooseSharedParentFamily')
                : type === 'parent'
                    ? peopleText('relationships.chooseParentAloneOrPartner')
                    : peopleText('relationships.chooseChildFamily')
        };
    }

    if (!choices.some(choice => choice.value === selected))
    {
        return {
            ok: false,
            title: peopleText('relationships.parentFamilyUnavailable'),
            message: type === 'sibling'
                ? peopleText('relationships.selectedParentsUnavailable')
                : peopleText('relationships.selectedParentFamilyUnavailable')
        };
    }

    return { ok: true };
}

function renderParentFamilySelector({
    anchorPersonId,
    relationshipType,
    otherPersonId = '',
    selectedValue = '',
    controlId = 'addPersonParentFamily',
    showSelectionLabel = true,
    showHeading = true,
    reconcilesExistingParent = false
} = {})
{
    const type =
        normalizeConnectRelationshipType(
            relationshipType
        );

    if (!['parent', 'child', 'sibling'].includes(type))
    {
        return '';
    }

    const choices =
        parentFamilyChoices(
            anchorPersonId,
            type,
            otherPersonId
        );

    const selected =
        selectedValue
        || defaultParentFamilySelection(
            anchorPersonId,
            type,
            '',
            otherPersonId
        );

    const isSibling =
        type === 'sibling';

    const headingId =
        `${controlId}Heading`;

    const selectionLabel = showHeading
        ? (isSibling ? peopleText('relationships.sharedParents') : peopleText('relationships.parents'))
        : (isSibling ? peopleText('relationships.chooseSharedParents') : peopleText('relationships.parents'));

    return `
        <section
          class="add-person-parent-family"
          data-parent-family-selector
          data-parent-family-type="${type}">

          ${showHeading ? `<h3
            class="form-section-title"
            id="${escapeHtml(headingId)}">
            ${escapeHtml(isSibling ? peopleText('relationships.sharedParents') : peopleText('relationships.parents'))}
          </h3>` : ''}

          <div class="field">
            ${
                showSelectionLabel
                    ? `
                  <label for="${escapeHtml(controlId)}">
                    ${escapeHtml(selectionLabel)}
                  </label>
                `
                    : ''
            }

            <div class="add-person-select-field">
              <select
                class="compact-select add-person-select"
                id="${escapeHtml(controlId)}"
                data-parent-family-selection
                ${
                    showSelectionLabel
                        ? ''
                        : `aria-labelledby="${escapeHtml(headingId)}"`
                }
                ${choices.length ? '' : 'disabled'}>

                ${
                    selected
                        ? ''
                        : `<option value="">${escapeHtml(isSibling ? peopleText('relationships.chooseSharedParents') : peopleText('relationships.chooseParents'))}</option>`
                }

                ${
                    choices.length
                        ? choices
                            .map(choice => `
                          <option
                            value="${escapeHtml(choice.value)}"
                            ${
                                choice.value === selected
                                    ? 'selected'
                                    : ''
                            }>
                            ${escapeHtml(choice.label)}
                          </option>
                        `)
                            .join('')
                        : `
                        <option value="">
                          ${escapeHtml(peopleText('relationships.noParentFamilyAvailable'))}
                        </option>
                      `
                }
              </select>

              <span
                class="add-person-select-chevron"
                aria-hidden="true">
                ${icon.chevron}
              </span>
              ${showHeading ? '' : '<span class="add-person-family-error" data-add-person-family-error hidden></span>'}
            </div>

            <span class="field-help" data-parent-family-help>
              ${isSibling
                ? escapeHtml(siblingParentSelectionHelp(selected))
                : escapeHtml(!selected
                    ? type === 'parent'
                        ? peopleText('relationships.chooseParentAloneOrPartner')
                        : peopleText('relationships.chooseRecordedChildParents')
                    : selected === SINGLE_PARENT_FAMILY_CHOICE
                        ? peopleText('relationships.onlySelectedParentRecorded')
                        : reconcilesExistingParent
                            ? peopleText('relationships.bothFamilyParentsRecordedKeepExisting')
                            : peopleText('relationships.bothFamilyParentsRecorded'))}
            </span>
          </div>
        </section>
      `;
}

const PARTNER_CHILDREN_ADD_PARENT = 'add-parent';
const PARTNER_CHILDREN_KEEP_SINGLE = 'keep-single-parent';

function normalizePartnerChildrenMode(value)
{
    return value === PARTNER_CHILDREN_KEEP_SINGLE
        ? PARTNER_CHILDREN_KEEP_SINGLE
        : PARTNER_CHILDREN_ADD_PARENT;
}

function singleParentFamilyWithChildrenForPerson(personId)
{
    const matches = partnerFamiliesForPerson(personId).filter(family =>
        !familyHasSecondPartner(family, personId)
        && unlinkFamilyChildrenIds(family).length > 0
    );
    return matches.length === 1 ? matches[0] : null;
}

function partnerChildrenParentRole(personId)
{
    const gender = String(getPerson(personId)?.gender || '').toLowerCase();

    if (gender === 'male') return 'father';
    if (gender === 'female') return 'mother';

    return 'parent';
}

function partnerChildrenAddLabel(
    selectedPersonId = '',
    genderValue = ''
)
{
    const normalizedGender =
        String(genderValue || '').trim().toLowerCase();

    const role = selectedPersonId
        ? partnerChildrenParentRole(selectedPersonId)
        : normalizedGender === 'male'
            ? 'father'
            : normalizedGender === 'female'
                ? 'mother'
                : 'parent';

    if (role === 'father')
    {
        return peopleText('relationships.addPartnerAsFather');
    }

    if (role === 'mother')
    {
        return peopleText('relationships.addPartnerAsMother');
    }

    return peopleText('relationships.addPartnerAsParent');
}

function renderPartnerChildrenSelector({
    anchorPersonId,
    relationshipType,
    selectedPersonId = '',
    selectedValue = PARTNER_CHILDREN_ADD_PARENT,
    controlId = 'connectPersonPartnerChildrenMode'
} = {})
{
    const type = normalizeConnectRelationshipType(relationshipType);
    const singleParentFamily =
        singleParentFamilyWithChildrenForPerson(anchorPersonId);

    if (type !== 'partner' || !singleParentFamily)
    {
        return '';
    }

    const selectedMode =
        normalizePartnerChildrenMode(selectedValue);

    const addParentLabel =
        partnerChildrenAddLabel(selectedPersonId);

    return `<div class="connect-partner-children-selector" data-partner-children-selector>
        <div class="field">
          <label for="${escapeHtml(controlId)}">${escapeHtml(peopleText('relationships.existingChildren'))}</label>

          <div class="add-person-select-field">
            <select
              class="compact-select add-person-select"
              id="${escapeHtml(controlId)}"
              data-partner-children-mode>
              <option
                value="${PARTNER_CHILDREN_ADD_PARENT}"
                ${selectedMode === PARTNER_CHILDREN_ADD_PARENT ? 'selected' : ''}>
                ${escapeHtml(addParentLabel)}
              </option>

              <option
                value="${PARTNER_CHILDREN_KEEP_SINGLE}"
                ${selectedMode === PARTNER_CHILDREN_KEEP_SINGLE ? 'selected' : ''}>
                ${escapeHtml(peopleText('relationships.keepSingleParentChildren'))}
              </option>
            </select>

            <span class="add-person-select-chevron" aria-hidden="true">
              ${icon.chevron}
            </span>
          </div>

          <span class="field-help">
            ${escapeHtml(peopleText('relationships.chooseNewPartnerParent'))}
          </span>
        </div>
      </div>`;
}

function connectionPairForRelationship(anchorPersonId, relativePersonId, relationshipType)
{
    const anchorId = String(anchorPersonId || '');
    const relativeId = String(relativePersonId || '');
    const type = normalizeConnectRelationshipType(relationshipType);

    if (type === 'parent')
    {
        return {
            type,
            parentId: relativeId,
            childId: anchorId
        };
    }

    if (type === 'child')
    {
        return {
            type,
            parentId: anchorId,
            childId: relativeId
        };
    }

    if (type === 'sibling')
    {
        return {
            type,
            anchorPersonId: anchorId,
            siblingPersonId: relativeId
        };
    }

    return {
        type,
        personAId: anchorId,
        personBId: relativeId
    };
}
