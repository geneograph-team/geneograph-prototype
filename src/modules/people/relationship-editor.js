const PARTNER_RELATIONSHIP_DEFINITIONS = Object.freeze({
    'Married': Object.freeze({ status: 'active', startTag: 'MARR', startEventType: 'Marriage', startTypeLabel: '', endTag: '', endEventType: '', endTypeLabel: '', hasEnd: false, startLabel: 'Marriage date', startPlaceLabel: 'Marriage place', showsMarriageType: true }),
    'Partner': Object.freeze({ status: 'active', startTag: 'EVEN', startEventType: 'Partnership', startTypeLabel: 'Partnership began', endTag: '', endEventType: '', endTypeLabel: '', hasEnd: false, startLabel: 'Relationship date', startPlaceLabel: 'Relationship place', showsMarriageType: false }),
    'Unmarried partner': Object.freeze({ status: 'active', startTag: 'EVEN', startEventType: 'Partnership', startTypeLabel: 'Partnership began', endTag: '', endEventType: '', endTypeLabel: '', hasEnd: false, startLabel: 'Relationship date', startPlaceLabel: 'Relationship place', showsMarriageType: false }),
    'Former partner': Object.freeze({ status: 'ended', startTag: 'EVEN', startEventType: 'Partnership', startTypeLabel: 'Partnership began', endTag: 'EVEN', endEventType: 'Partnership', endTypeLabel: 'Partnership ended', hasEnd: true, startLabel: 'From', startPlaceLabel: 'From place', endLabel: 'To', endPlaceLabel: 'To place', showsMarriageType: false }),
    'Separated': Object.freeze({ status: 'separated', startTag: 'MARR', startEventType: 'Marriage', startTypeLabel: '', endTag: 'EVEN', endEventType: 'Separation', endTypeLabel: 'Separation', hasEnd: true, startLabel: 'From', startPlaceLabel: 'From place', endLabel: 'To', endPlaceLabel: 'To place', showsMarriageType: true }),
    'Divorced': Object.freeze({ status: 'divorced', startTag: 'MARR', startEventType: 'Marriage', startTypeLabel: '', endTag: 'DIV', endEventType: 'Divorce', endTypeLabel: '', hasEnd: true, startLabel: 'From', startPlaceLabel: 'From place', endLabel: 'To', endPlaceLabel: 'To place', showsMarriageType: true }),
    'Annulled': Object.freeze({ status: 'annulled', startTag: 'MARR', startEventType: 'Marriage', startTypeLabel: '', endTag: 'ANUL', endEventType: 'Annulment', endTypeLabel: '', hasEnd: true, startLabel: 'From', startPlaceLabel: 'From place', endLabel: 'To', endPlaceLabel: 'To place', showsMarriageType: true }),
    'Engaged': Object.freeze({ status: 'active', startTag: 'ENGA', startEventType: 'Engagement', startTypeLabel: '', endTag: '', endEventType: '', endTypeLabel: '', hasEnd: false, startLabel: 'Engagement date', startPlaceLabel: 'Engagement place', showsMarriageType: false }),
    'Unknown relationship': Object.freeze({ status: 'unknown', startTag: 'EVEN', startEventType: 'Relationship', startTypeLabel: 'Relationship began', endTag: '', endEventType: '', endTypeLabel: '', hasEnd: false, startLabel: 'Relationship date', startPlaceLabel: 'Relationship place', showsMarriageType: false })
});

const ADD_PERSON_RELATIONSHIP_TYPES = Object.freeze(Object.keys(PARTNER_RELATIONSHIP_DEFINITIONS));
const ADD_PERSON_MARRIAGE_TYPES = ['Civil', 'Religious', 'Common law', 'Customary', 'Tribal custom', 'Unknown'];

const PARTNER_RELATIONSHIP_TYPE_KEYS = Object.freeze({
    'Married': 'married',
    'Partner': 'partner',
    'Unmarried partner': 'unmarriedPartner',
    'Former partner': 'formerPartner',
    'Separated': 'separated',
    'Divorced': 'divorced',
    'Annulled': 'annulled',
    'Engaged': 'engaged',
    'Unknown relationship': 'unknownRelationship'
});

const PARTNER_MARRIAGE_TYPE_KEYS = Object.freeze({
    'Civil': 'civil',
    'Religious': 'religious',
    'Common law': 'commonLaw',
    'Customary': 'customary',
    'Tribal custom': 'tribalCustom',
    'Unknown': 'unknown'
});

const PARTNER_DATE_LABEL_KEYS = Object.freeze({
    'Marriage date': 'marriageDate',
    'Marriage place': 'marriagePlace',
    'Relationship date': 'relationshipDate',
    'Relationship place': 'relationshipPlace',
    'Engagement date': 'engagementDate',
    'Engagement place': 'engagementPlace',
    'From': 'from',
    'From place': 'fromPlace',
    'To': 'to',
    'To place': 'toPlace'
});

const PEOPLE_PARENT_CHILD_TYPE_KEYS = Object.freeze({
    'Biological': 'biological',
    'Adoptive': 'adoptive',
    'Step': 'step',
    'Foster': 'foster',
    'Guardian': 'guardian',
    'Unknown parentage': 'unknownParentage'
});

function peopleParentChildTypeLabel(value)
{
    const key = PEOPLE_PARENT_CHILD_TYPE_KEYS[value];
    return key ? peopleText(`relationships.parentChildTypes.${key}`, value) : value;
}

const PEOPLE_CONNECT_REASON_KEYS = Object.freeze({
    'Names agree': 'namesAgree',
    'Dates compatible': 'datesCompatible',
    'Places agree': 'placesAgree'
});

const PEOPLE_UNKNOWN_SIBLING_LABEL_KEYS = Object.freeze({
    'Create unknown father': 'createUnknownFather',
    'Create unknown mother': 'createUnknownMother',
    'Create unknown parents': 'createUnknownParents'
});

const PEOPLE_UNKNOWN_SIBLING_HELP_KEYS = Object.freeze({
    'An unknown father will be created for both siblings.': 'unknownFatherHelp',
    'An unknown mother will be created for both siblings.': 'unknownMotherHelp',
    'Two unknown parents (father and mother) will be created for both siblings.': 'unknownParentsHelp'
});

function partnerRelationshipTypeLabel(value)
{
    const key = PARTNER_RELATIONSHIP_TYPE_KEYS[value];
    return key ? peopleText(`relationships.types.${key}`, value) : value;
}

function partnerMarriageTypeLabel(value)
{
    const key = PARTNER_MARRIAGE_TYPE_KEYS[value];
    return key ? peopleText(`relationships.marriageTypes.${key}`, value) : value;
}

function partnerRelationshipDateLabel(label)
{
    const key = PARTNER_DATE_LABEL_KEYS[label];
    return key ? peopleText(`relationships.dateLabels.${key}`, label) : label;
}

function addPersonRelationshipTypeOptions(selected = 'Married')
{
    const active = ADD_PERSON_RELATIONSHIP_TYPES.includes(selected) ? selected : 'Married';
    return ADD_PERSON_RELATIONSHIP_TYPES.map(value => `<option value="${escapeHtml(value)}" ${value === active ? 'selected' : ''}>${escapeHtml(partnerRelationshipTypeLabel(value))}</option>`).join('');
}
function partnerRelationshipDefinition(type)
{
    return PARTNER_RELATIONSHIP_DEFINITIONS[type] || PARTNER_RELATIONSHIP_DEFINITIONS['Unknown relationship'];
}
function addPersonRelationshipShowsMarriageType(type)
{
    return partnerRelationshipDefinition(String(type || '').trim()).showsMarriageType;
}
function addPersonMarriageTypeOptions(selected = 'Civil')
{
    const active = ADD_PERSON_MARRIAGE_TYPES.includes(selected) ? selected : 'Civil';
    return ADD_PERSON_MARRIAGE_TYPES.map(value => `<option value="${escapeHtml(value)}" ${value === active ? 'selected' : ''}>${escapeHtml(partnerMarriageTypeLabel(value))}</option>`).join('');
}

function relationshipEventMatches(event, tag, typeLabel = '')
{
    if (!event || event.gedcomTag !== tag) return false;
    if (tag !== 'EVEN') return true;
    return cleanEditFieldValue(event.typeLabel).toLowerCase() === cleanEditFieldValue(typeLabel).toLowerCase();
}

function partnerRelationshipManagedEvent(family, tag, typeLabel = '')
{
    return (family?.events || []).find(event => relationshipEventMatches(event, tag, typeLabel)) || null;
}

function partnerRelationshipStartEvent(family, type = familyRelationshipType(family))
{
    const definition = partnerRelationshipDefinition(type);
    const recorded = partnerRelationshipDefinition(familyRelationshipType(family));
    const event = family?.events?.find(item => item.relationshipManagedRole === 'start')
        || partnerRelationshipManagedEvent(family, recorded.startTag, recorded.startTypeLabel);
    if (event) return event;
    return createRelationshipEvent(definition.startTag, definition.startEventType, {
        id: `${family?.id || 'new-relationship'}-start`,
        typeLabel: definition.startTypeLabel,
        date: emptyGenealogyDate('Exact date')
    });
}

function partnerRelationshipEndEvent(family, type = familyRelationshipType(family))
{
    const definition = partnerRelationshipDefinition(type);
    if (!definition.hasEnd) return null;
    const managed = family?.events?.find(event => event.relationshipManagedRole === 'end');
    if (managed) return managed;
    const recorded = partnerRelationshipDefinition(familyRelationshipType(family));
    if (recorded.hasEnd)
    {
        const event = partnerRelationshipManagedEvent(family, recorded.endTag, recorded.endTypeLabel);
        if (event) return event;
    }
    return createRelationshipEvent(definition.endTag, definition.endEventType, {
        id: `${family?.id || 'new-relationship'}-end`,
        typeLabel: definition.endTypeLabel,
        date: emptyGenealogyDate('Exact date')
    });
}

function renderPartnerRelationshipDateFields({ prefix, relationshipType, family = null } = {})
{
    const definition = partnerRelationshipDefinition(relationshipType);
    const startEvent = partnerRelationshipStartEvent(family, relationshipType);
    const endEvent = partnerRelationshipEndEvent(family, relationshipType);
    const startPlace = editPlaceValue(startEvent?.placeId, startEvent?.placeText);
    const endPlace = editPlaceValue(endEvent?.placeId, endEvent?.placeText);

    return `<div class="partner-relationship-start" data-partner-relationship-start>
        ${renderGenealogyDateField(`${prefix}StartDate`, partnerRelationshipDateLabel(definition.startLabel), startEvent?.date || emptyGenealogyDate('Exact date'), {
            inputId: `${prefix}StartDateInput`, typeId: `${prefix}StartDateType`, placeholder: peopleText('facts.datePlaceholder', 'e.g. 14 Feb 1915'), defaultDateType: 'Exact date', className: 'full genealogy-date-inline-range'
        })}
        ${renderPlaceCombobox({
            id: `${prefix}StartPlace`,
            label: partnerRelationshipDateLabel(definition.startPlaceLabel),
            value: startPlace,
            selectedPlaceId: startEvent?.placeId || '',
            addressValue: startEvent?.address || '',
            placeholder: peopleText('editor.deathPlacePlaceholder', 'e.g. Meowbridge, England'),
            className: 'full',
            inputAttrs: 'data-partner-relationship-start-place',
            sampleOwnerKind: 'family',
            sampleOwner: family,
            sampleFieldPath: family && startEvent?.id ? `events.${startEvent.id}.placeText` : ''
        })}
      </div>
      <div class="partner-relationship-end" data-partner-relationship-end ${definition.hasEnd ? '' : 'hidden'}>
        ${renderGenealogyDateField(`${prefix}EndDate`, partnerRelationshipDateLabel(definition.endLabel || 'To'), endEvent?.date || emptyGenealogyDate('Exact date'), {
            inputId: `${prefix}EndDateInput`, typeId: `${prefix}EndDateType`, placeholder: peopleText('relationships.marriageDatePlaceholder', 'e.g. 12 Jun 2025'), defaultDateType: 'Exact date', className: 'full genealogy-date-inline-range'
        })}
        ${renderPlaceCombobox({
            id: `${prefix}EndPlace`,
            label: partnerRelationshipDateLabel(definition.endPlaceLabel || 'To place'),
            value: endPlace,
            selectedPlaceId: endEvent?.placeId || '',
            addressValue: endEvent?.address || '',
            placeholder: peopleText('editor.birthPlacePlaceholder', 'e.g. Pawford, England'),
            className: 'full',
            inputAttrs: 'data-partner-relationship-end-place',
            sampleOwnerKind: 'family',
            sampleOwner: family,
            sampleFieldPath: family && endEvent?.id ? `events.${endEvent.id}.placeText` : ''
        })}
      </div>`;
}

function relationshipBlockShouldShow(options = {}, editPerson = null)
{
    if (options.relativeType === 'partner') return true;
    if (options.mode === 'edit' && editPerson) return getPartnerRelationships(editPerson.id).length > 0;
    return false;
}

function renderAddPersonRelationshipCard({
    relationship = null,
    personId = '',
    partner = null,
    index = 0,
    mode = 'edit',
    initialType = 'Married',
    partnerChildrenMode = PARTNER_CHILDREN_ADD_PARENT
} = {})
{
    const relationshipType = relationship
        ? familyRelationshipType(relationship)
        : mode === 'addPartner'
            ? initialType
            : 'Partner';
    const partnerName = peopleDisplayPersonName(partner)
        || (mode === 'addPartner'
            ? peopleText('relationships.selectedPerson', 'Selected person')
            : peopleText('relationships.unknownPerson', 'Unknown person'));
    const fieldPrefix = `addPersonRelationship${index}`;
    const startEvent = partnerRelationshipStartEvent(relationship, relationshipType);
    const marriageType = startEvent?.typeLabel || 'Civil';
    const showMarriageType = addPersonRelationshipShowsMarriageType(relationshipType);
    const showPartnerUnlinkToast = Boolean(mode === 'edit' && relationship?.id && personId && partner?.id);

    return `<div class="add-person-relationship-card" data-add-person-relationship-card data-relationship-id="${escapeHtml(relationship?.id || '')}" data-partner-id="${escapeHtml(partner?.id || '')}" data-relationship-index="${index}">
        <div class="add-person-relationship-grid">
          <div class="field add-person-select-field add-person-relationship-type-field">
            <label for="${fieldPrefix}Type">${escapeHtml(peopleText('relationships.relationshipType', 'Relationship type'))}</label>
            <select class="compact-select add-person-select" id="${fieldPrefix}Type" data-add-person-relationship-type>
              ${addPersonRelationshipTypeOptions(relationshipType)}
            </select>
            <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
          </div>

          <div class="field add-person-relationship-partner-field">
            <label>${escapeHtml(peopleText('common.person', 'Person'))}</label>
            <div class="add-person-relationship-partner-shell">
              <div class="add-person-relationship-partner">
                ${renderPersonAvatar(
                    partner,
                    'small-avatar'
                )}
                <span data-user-content>${escapeHtml(partnerName)}</span>
              </div>
              ${showPartnerUnlinkToast ? `
                <button
                  class="add-person-relationship-partner-unlink"
                  type="button"
                  aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', `Unlink ${partnerName}`, { name: partnerName }))}"
                  data-add-person-unlink-partner
                  data-person-id="${escapeHtml(personId)}"
                  data-partner-id="${escapeHtml(partner?.id || '')}"
                  data-relationship-id="${escapeHtml(relationship?.id || '')}">
                  ${icon.unlink}
                </button>
              ` : ''}
            </div>
          </div>

          ${renderPartnerRelationshipDateFields({ prefix: fieldPrefix, relationshipType, family: relationship })}

          <div class="field add-person-select-field add-person-marriage-type-field" data-add-person-marriage-type-field ${showMarriageType ? '' : 'hidden'}>
            <label for="${fieldPrefix}MarriageType">${escapeHtml(peopleText('relationships.marriageType', 'Marriage type'))}</label>
            <select class="compact-select add-person-select" id="${fieldPrefix}MarriageType" data-add-person-marriage-type>
              ${addPersonMarriageTypeOptions(marriageType)}
            </select>
            <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
          </div>
          ${mode === 'addPartner'
                ? renderPartnerChildrenSelector({
                    anchorPersonId: partner?.id || '',
                    relationshipType: 'partner',
                    selectedPersonId: '',
                    selectedValue: partnerChildrenMode,
                    controlId: 'addPersonPartnerChildrenMode'
                })
                : ''}
        </div>
      </div>`;
}

function renderAddPersonRelationshipBlock(options = {}, editPerson = null)
{
    const isPartnerMode = options.relativeType === 'partner';
    const anchorPerson = isPartnerMode ? getPerson(options.personId || state.selectedPersonId) : null;
    const relationships = editPerson ? getPartnerRelationships(editPerson.id) : [];
    const cards = isPartnerMode
        ? [
            renderAddPersonRelationshipCard({
                relationship: null,
                personId: '',
                partner: anchorPerson,
                index: 0,
                mode: 'addPartner',
                initialType: options.connectionDetailType || 'Married',
                partnerChildrenMode:
                normalizePartnerChildrenMode(
                    options.partnerChildrenMode
                )
            })
        ]
        : relationships.map((relationship, index) => renderAddPersonRelationshipCard({
            relationship,
            personId: editPerson?.id || '',
            partner: getRelationshipPartner(relationship, editPerson?.id),
            index,
            mode: 'edit'
        }));

    if (!cards.length) return '';

    return `<section class="add-person-relationship-section" data-add-person-relationship-section>
        <div class="add-person-relationship-panel">
          <button class="add-person-relationship-header" type="button" data-add-person-relationship-toggle aria-expanded="true">
            <span class="add-person-relationship-header-main">
              <span class="add-person-relationship-chevron" aria-hidden="true">${icon.chevron}</span>
              <span>${escapeHtml(peopleText('relationships.relationship', 'Relationship'))}</span>
            </span>
          </button>

          <div class="add-person-relationship-body" data-add-person-relationship-body>
            ${cards.join('')}
          </div>
        </div>
      </section>`;
}

function updatePartnerRelationshipFields(
    card,
    relationshipType
)
{
    const definition =
        partnerRelationshipDefinition(
            relationshipType
        );

    const start =
        card?.querySelector(
            '[data-partner-relationship-start]'
        );

    const end =
        card?.querySelector(
            '[data-partner-relationship-end]'
        );

    const marriageTypeField =
        card?.querySelector(
            [
                '[data-add-person-marriage-type-field]',
                '[data-relationship-edit-marriage-type]'
            ].join(', ')
        );

    const startDateLabel =
        start?.querySelector(
            '.genealogy-date-field > label'
        );

    const startPlaceLabel =
        start?.querySelector(
            '.place-combobox-field > label'
        );

    const endDateLabel =
        end?.querySelector(
            '.genealogy-date-field > label'
        );

    const endPlaceLabel =
        end?.querySelector(
            '.place-combobox-field > label'
        );

    if (startDateLabel)
    {
        startDateLabel.textContent =
            partnerRelationshipDateLabel(definition.startLabel);
    }

    if (startPlaceLabel)
    {
        startPlaceLabel.textContent =
            partnerRelationshipDateLabel(definition.startPlaceLabel);
    }

    if (endDateLabel)
    {
        endDateLabel.textContent =
            partnerRelationshipDateLabel(
                definition.endLabel
            || 'To'
            );
    }

    if (endPlaceLabel)
    {
        endPlaceLabel.textContent =
            partnerRelationshipDateLabel(
                definition.endPlaceLabel
            || 'To place'
            );
    }

    if (end)
    {
        end.hidden =
            !definition.hasEnd;
    }

    if (marriageTypeField)
    {
        marriageTypeField.hidden =
            !definition.showsMarriageType;
    }
}

function partnerRelationshipDateOrderIsValid(startDate, endDate)
{
    return !genealogyDateDefinitelyAfter(startDate, endDate);
}

function updateAddPersonPartnerChildrenLabel()
{
    const selector =
        modalBackdrop?.querySelector(
            '#addPersonPartnerChildrenMode'
        );

    if (!selector) return;

    const addParentOption =
        selector.querySelector(
            `option[value="${PARTNER_CHILDREN_ADD_PARENT}"]`
        );

    if (!addParentOption) return;

    const gender =
        modalBackdrop?.querySelector('#addPersonGender')?.value
        || 'Unknown';

    addParentOption.textContent = partnerChildrenAddLabel('', gender);
}

function bindAddPersonRelationshipBlock()
{
    modalBackdrop?.querySelectorAll('[data-add-person-relationship-toggle]').forEach(button =>
    {
        if (button.dataset.relationshipToggleBound === 'true') return;
        button.dataset.relationshipToggleBound = 'true';

        const section = button.closest('[data-add-person-relationship-section]');
        const body = section?.querySelector('[data-add-person-relationship-body]');

        button.addEventListener('click', () =>
        {
            const isExpanded = button.getAttribute('aria-expanded') === 'true';
            button.setAttribute('aria-expanded', isExpanded ? 'false' : 'true');

            if (body)
            {
                body.hidden = isExpanded;
            }
            if (!isExpanded) scrollAddPersonSectionIntoView(section);
        });
    });
    modalBackdrop?.querySelectorAll('[data-add-person-relationship-card]').forEach(card =>
    {
        const familyId = card.dataset.relationshipId;
        if (familyId && typeof bindPeopleFormRegionSessions === 'function')
        {
            const family = centralFamilyRecords().find(rel => rel.id === familyId);
            if (family) bindPeopleFormRegionSessions(card, family);
        }
    });
    modalBackdrop?.querySelectorAll('[data-add-person-relationship-type]').forEach(select =>
    {
        const card = select.closest('[data-add-person-relationship-card]');

        const updateRelationshipFields = () =>
        {
            updatePartnerRelationshipFields(card, select.value);
        };

        select.addEventListener('change', updateRelationshipFields);
        updateRelationshipFields();
    });

    const partnerChildrenSelector =
        modalBackdrop?.querySelector(
            '#addPersonPartnerChildrenMode'
        );

    const addPersonGender =
        modalBackdrop?.querySelector('#addPersonGender');

    if (
        partnerChildrenSelector
        && addPersonGender
        && addPersonGender.dataset.partnerChildrenLabelBound !== 'true'
    )
    {
        addPersonGender.dataset.partnerChildrenLabelBound = 'true';

        addPersonGender.addEventListener(
            'change',
            updateAddPersonPartnerChildrenLabel
        );
    }

    updateAddPersonPartnerChildrenLabel();

    modalBackdrop
        ?.querySelectorAll(
            '[data-add-person-unlink-partner]'
        )
        .forEach(button =>
        {
            if (
                button.dataset
                    .unlinkPartnerBound === 'true'
            )
            {
                return;
            }

            button.dataset
                .unlinkPartnerBound = 'true';

            button.addEventListener(
                'click',
                event =>
                {
                    event.preventDefault();
                    event.stopPropagation();

                    const personId =
                        button.dataset.personId
                || '';

                    const partnerId =
                        button.dataset.partnerId
                || '';

                    const familyId =
                        button.dataset.relationshipId
                || '';

                    if (
                        !personId
                || !partnerId
                || !familyId
                    )
                    {
                        showToast(
                            'Relationship information is missing.'
                        );

                        return;
                    }

                    const sidebarContext =
                        state.activeModule === 'People'
                            ? state.peopleView === 'profile'
                                ? 'profile'
                                : 'people'
                            : 'tree';

                    openUnlinkRelationshipModal({
                        kind: 'partner',
                        personId,
                        relatedPersonId:
                  partnerId,
                        familyId,
                        sidebarContext
                    });
                }
            );
        });
}

function collectAddPersonRelationshipBlock()
{
    const cards = Array.from(modalBackdrop?.querySelectorAll('[data-add-person-relationship-card]') || []);
    const relationships = [];

    for (const card of cards)
    {
        const index = card.dataset.relationshipIndex || '0';
        const relationshipType = card.querySelector('[data-add-person-relationship-type]')?.value || 'Married';
        const definition = partnerRelationshipDefinition(relationshipType);
        const marriageTypeSelect = card.querySelector('[data-add-person-marriage-type]');
        const marriageType = definition.showsMarriageType
            ? marriageTypeSelect?.value || 'Civil'
            : '';

        const prefix = `addPersonRelationship${index}`;
        const startDate = collectGenealogyDateField(`${prefix}StartDate`);
        const endDate = definition.hasEnd
            ? collectGenealogyDateField(`${prefix}EndDate`)
            : emptyGenealogyDate('Exact date');

        if (!startDate || (definition.hasEnd && !endDate))
        {
            return {
                invalid: true,
                message: peopleText('relationships.checkRelationshipDates', 'Check the relationship dates before saving.')
            };
        }

        if (definition.hasEnd && !partnerRelationshipDateOrderIsValid(startDate, endDate))
        {
            return {
                invalid: true,
                message: peopleText('relationships.endDateAfterStart', 'The relationship end date must be after or equal to the start date.')
            };
        }

        const startPlace = typeof peopleReadPlaceInput === 'function'
            ? peopleReadPlaceInput('[data-partner-relationship-start-place]', card)
            : readPlaceInputValue('[data-partner-relationship-start-place]', card);
        const endPlace = definition.hasEnd
            ? (typeof peopleReadPlaceInput === 'function'
                ? peopleReadPlaceInput('[data-partner-relationship-end-place]', card)
                : readPlaceInputValue('[data-partner-relationship-end-place]', card))
            : { text: '', selectedPlaceId: '' };

        relationships.push({
            relationshipId: card.dataset.relationshipId || '',
            partnerId: card.dataset.partnerId || '',
            relationshipType,
            marriageType,
            startDate,
            startPlace,
            endDate,
            endPlace
        });
    }

    return {
        invalid: false,
        relationships
    };
}

function relationshipIdForPartners(personAId, personBId)
{
    const left = String(personAId || 'person-a').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    const right = String(personBId || 'person-b').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
    return `rel-${left}-${right}-family`;
}

function upsertManagedRelationshipEvent(relationship, role, definition, dateInput, placeInput, marriageType, options, previous)
{
    relationship.events = Array.isArray(relationship.events) ? relationship.events : [];
    const isStart = role === 'start';
    const tag = isStart ? definition.startTag : definition.endTag;
    const eventType = isStart ? definition.startEventType : definition.endEventType;
    const managedTypeLabel = isStart ? definition.startTypeLabel : definition.endTypeLabel;
    const typeLabel = tag === 'MARR' ? marriageType : managedTypeLabel;
    const previousTag = isStart ? previous?.startTag : previous?.endTag;
    const previousLabel = isStart ? previous?.startTypeLabel : previous?.endTypeLabel;
    let event = relationship.events.find(item => item.relationshipManagedRole === role)
        || (previousTag && partnerRelationshipManagedEvent(relationship, previousTag, previousLabel))
        || ((isStart || !previous || previous.hasEnd)
            && partnerRelationshipManagedEvent(relationship, tag, managedTypeLabel));
    const date = normalizeGenealogyDateInput(dateInput || {}, 'Exact date');
    const resolvedPlace = (options.resolvePlace || resolvePlaceAssignment)(placeInput, event?.placeId || '');

    if (!event)
    {
        const idBase = `${relationship.id}-${role}`;
        let id = idBase;
        for (let suffix = 2; relationship.events.some(item => item.id === id); suffix++)
            id = `${idBase}-${suffix}`;
        event = createRelationshipEvent(tag, eventType, {
            id,
            typeLabel,
            date,
            placeId: resolvedPlace.placeId,
            placeText: resolvedPlace.placeText,
            address: resolvedPlace.address
        });
        event.relationshipManagedRole = role;
        relationship.events.push(event);
    }
    else
    {
        event.eventType = eventType;
        event.gedcomTag = tag;
        event.typeLabel = typeLabel;
        event.date = date;
        event.placeId = resolvedPlace.placeId;
        event.placeText = resolvedPlace.placeText;
        event.address = resolvedPlace.address;
        event.relationshipManagedRole = role;
    }

    return event;
}

function upsertPartnerRelationshipEvents(relationship, values, options = {})
{
    const relationshipType = ADD_PERSON_RELATIONSHIP_TYPES.includes(values.relationshipType)
        ? values.relationshipType
        : 'Unknown relationship';
    const definition = partnerRelationshipDefinition(relationshipType);
    const currentStart = partnerRelationshipStartEvent(relationship);
    const marriageType = definition.showsMarriageType
        ? values.marriageType || (currentStart?.gedcomTag === 'MARR' && currentStart.typeLabel) || 'Civil'
        : '';

    const previous = PARTNER_RELATIONSHIP_DEFINITIONS[relationship.relationshipType];
    relationship.relationshipType = relationshipType;
    relationship.relationshipStatus = definition.status;

    upsertManagedRelationshipEvent(relationship, 'start', definition, values.startDate, values.startPlace, marriageType, options, previous);

    if (definition.hasEnd)
    {
        upsertManagedRelationshipEvent(relationship, 'end', definition, values.endDate, values.endPlace, marriageType, options, previous);
    }
    else
    {
        // Keep historical end events available to their evidence links.
        for (const event of relationship.events)
            if (event.relationshipManagedRole === 'end') delete event.relationshipManagedRole;
    }
}

function savePersonRelationshipBlock(personId, collected, changes)
{
    if (!collected || collected.invalid || !collected.relationships?.length) return;

    collected.relationships.forEach(values =>
    {
        const relationship = centralFamilyRecords().find(rel => rel.id === values.relationshipId && isFamilyRelationship(rel));
        if (!relationship) return;

        upsertPartnerRelationshipEvents(relationship, values);
        relationship.updatedAt = new Date().toISOString();
        if (typeof commitPeopleSampleFieldAuthored === 'function')
        {
            commitPeopleSampleFieldAuthored([values.startPlace?.resolved, values.endPlace?.resolved]);
        }
        if (changes) recordProjectMutation(changes, relationship.projectId, 'families');
    });
}

function createPersonIdFromName(firstName, lastName)
{
    const base = [firstName, lastName].filter(Boolean).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'person';
    let id = base;
    let counter = 2;
    while (getPerson(id))
    {
        id = `${base}-${counter}`;
        counter += 1;
    }
    return id;
}

function createPersonFromAddPersonModal(options = {}, additionalFacts = {}, dates = {})
{
    const projectId = requireActiveProjectId();
    if (!projectId) return null;
    const enteredFirstName = readAddPersonModalValue('#addPersonFirstName');
    const firstName = enteredFirstName || 'Unknown';
    const lastName = readAddPersonModalValue('#addPersonLastName');
    const middleName = readAddPersonModalValue('#addPersonMiddleName');
    const maidenName = readAddPersonModalValue('#addPersonMaidenName');
    const id = createPersonIdFromName( firstName, lastName);
    const genderValue = readAddPersonModalValue('#addPersonGender');
    const livingStatus = normalizeLivingStatus(readAddPersonModalValue('#addPersonLivingStatus'));
    const birthDate = dates.birth;
    const deathDate = livingStatus === 'Deceased' ? dates.death : emptyGenealogyDate('Exact date');
    const birthPlaceInput = typeof peopleReadPlaceInput === 'function'
        ? peopleReadPlaceInput('#addPersonBirthPlace', modalBackdrop)
        : null;
    const deathPlaceInput = livingStatus === 'Deceased' && typeof peopleReadPlaceInput === 'function'
        ? peopleReadPlaceInput('#addPersonDeathPlace', modalBackdrop)
        : null;
    const birthPlace = birthPlaceInput
        ? resolvePlaceAssignment(birthPlaceInput, '')
        : resolvePlaceInputSelector('#addPersonBirthPlace');
    const deathPlace = livingStatus === 'Deceased'
        ? (deathPlaceInput
            ? resolvePlaceAssignment(deathPlaceInput, '')
            : resolvePlaceInputSelector('#addPersonDeathPlace'))
        : { placeId: null, placeText: '', address: '', created: false };
    const now =
        new Date().toISOString();
    const person = {
        id,
        projectId,
        createdAt: now,
        updatedAt: now,
        names: { first: firstName, middle: middleName, last: lastName, maiden: maidenName },
        gender: genderValue === 'Male' ? 'male' : genderValue === 'Female' ? 'female' : 'unknown',
        livingStatus,
        avatarClass: genderValue === 'Female' ? 'avatar-purple' : genderValue === 'Male' ? 'avatar-green' : '',
        birth: {
            ...birthDate,
            placeId: birthPlace.placeId,
            placeText: birthPlace.placeText,
            address: birthPlace.address
        },
        death: {
            ...deathDate,

            placeId:
            deathPlace.placeId,

            placeText:
            deathPlace.placeText,

            address:
            deathPlace.address,

            reason:
            '',

            cause:
            ''
        },
        profile: { alternativeNames: null },
        attributes: [],
        events: [],
        notes: [],
        citations: [],
        meta: { updated: 'Just now', sourceStatus: 'Unsourced' }
    };

    applyAddPersonAdditionalFacts(person, additionalFacts);
    sampleData.people.push(person);
    return person;
}

function createUnknownParent(childPersonId, role)
{
    const child = getPerson(childPersonId);
    const isMother = role === 'mother';
    const now = new Date().toISOString();
    const id = createPersonIdFromName(isMother ? 'unknown-mother' : 'unknown-father', childPersonId);
    const person = {
        id,
        projectId: child.projectId,
        createdAt: now,
        updatedAt: now,
        names: { first: '', middle: '', last: '', maiden: '' },
        gender: isMother ? 'female' : 'male',
        livingStatus: 'Unknown',
        avatarClass: isMother ? 'avatar-purple' : 'avatar-green',
        birth: emptyGenealogyDate('Exact date'),
        death: emptyGenealogyDate('Exact date'),
        profile: { alternativeNames: null },
        attributes: [],
        events: [],
        notes: [],
        citations: [],
        meta: { updated: 'Just now', sourceStatus: 'Unsourced',
            placeholderRole: isMother ? 'mother' : 'father' }
    };
    sampleData.people.push(person);
    return person;
}

function relationshipRoleHintForPerson(personId)
{
    const gender = String(getPerson(personId)?.gender || '').toLowerCase();

    if (gender === 'male') return 'HUSB';
    if (gender === 'female') return 'WIFE';

    return '';
}

function parentSlotPreference(personId)
{
    const gender = String(getPerson(personId)?.gender || '').toLowerCase();

    if (gender === 'female') return 'mother';
    return 'father';
}

function uniqueFamilyId(baseId)
{
    const cleanBase = String(baseId || 'family')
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

function personDisplayName(personId)
{
    const person = getPerson(personId);
    return peopleDisplayPersonName(person) || connectPersonName(person);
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
    parentIdsForPerson(personId).forEach(parentId =>
    {
        if (!parentId || visited.has(parentId)) return;
        visited.add(parentId);
        collectAncestorIds(parentId, visited);
    });

    return visited;
}

function collectDescendantIds(personId, visited = new Set())
{
    childIdsForPerson(personId).forEach(childId =>
    {
        if (!childId || visited.has(childId)) return;
        visited.add(childId);
        collectDescendantIds(childId, visited);
    });

    return visited;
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

function validateParentEdge(parentId, childId, { allowExisting = false } = {})
{
    if (!parentId || !childId)
    {
        return {
            ok: false,
            title: peopleText('relationships.missingPerson', 'Missing person'),
            message: peopleText('relationships.selectPersonToConnect', 'Select a person to connect.')
        };
    }

    const parent = getPerson(parentId);
    const child = getPerson(childId);
    if (!parent || !child || parent.deleted || child.deleted || parent.projectId !== child.projectId || parent.projectId !== currentProjectId())
    {
        return {
            ok: false,
            title: peopleText('common.personNotFound', 'Person not found'),
            message: peopleText('common.personRecordNotFound', 'Person record not found.')
        };
    }

    if (parentId === childId)
    {
        return {
            ok: false,
            title: peopleText('relationships.invalidRelationship', 'Invalid relationship'),
            message: peopleText('relationships.cannotConnectToSelf', 'A person cannot be connected to themselves.')
        };
    }

    if (!allowExisting && hasParentChildRelationship(parentId, childId))
    {
        const parentName = personDisplayName(parentId);
        const childName = personDisplayName(childId);
        return {
            ok: false,
            title: peopleText('relationships.alreadyConnected', 'Already connected'),
            message: peopleText('relationships.alreadyParentOf', `${parentName} is already connected as a parent of ${childName}.`, { parent: parentName, child: childName })
        };
    }

    if (collectDescendantIds(childId).has(parentId))
    {
        const parentName = personDisplayName(parentId);
        const childName = personDisplayName(childId);
        return {
            ok: false,
            title: peopleText('relationships.relationshipLoop', 'Relationship loop'),
            message: peopleText('relationships.descendantCycle', `${parentName} is already a descendant of ${childName}. Connecting them as a parent would create a cycle.`, { parent: parentName, child: childName })
        };
    }

    if (collectAncestorIds(parentId).has(childId))
    {
        const parentName = personDisplayName(parentId);
        const childName = personDisplayName(childId);
        return {
            ok: false,
            title: peopleText('relationships.relationshipLoop', 'Relationship loop'),
            message: peopleText('relationships.ancestorCycle', `${childName} is already an ancestor of ${parentName}. Connecting them as a child would create a cycle.`, { parent: parentName, child: childName })
        };
    }

    return { ok: true };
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
            title: 'Missing person',
            message: 'Select a person to connect.'
        };
    }

    const personA = getPerson(personAId);
    const personB = getPerson(personBId);
    if (!personA || !personB || personA.projectId !== personB.projectId || personA.projectId !== currentProjectId())
    {
        return {
            ok: false,
            title: 'Person not found',
            message: 'Person record not found.'
        };
    }

    if (personAId === personBId)
    {
        return {
            ok: false,
            title: 'Invalid relationship',
            message: 'A person cannot be connected to themselves.'
        };
    }

    if (hasPartnerRelationship(personAId, personBId))
    {
        return {
            ok: false,
            title: 'Already connected',
            message: connectRelativeText('{first} and {second} are already connected as partners.', { first: personDisplayName(personAId), second: personDisplayName(personBId) })
        };
    }

    return { ok: true };
}

function parentWarningForConnection(parentId, childId)
{
    if (!parentId || !childId) return null;

    const existingParents = getParents(childId)
        .filter(parent => parent.id && parent.id !== parentId);

    if (!existingParents.length) return null;

    return {
        severity: 'warning',
        title: 'Warning!',
        message: connectRelativeText(existingParents.length === 1
            ? '{person} already has a recorded parent. The selected person will be connected as an additional parent.'
            : '{person} already has recorded parents. The selected person will be connected as an additional parent.', { person: personDisplayName(childId) })
    };
}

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
        ? `${names[0]} ${peopleText('common.and', 'and')} ${names[1]}`
        : names[0] || peopleText('common.family', 'Family');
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
    return peopleText(`relationships.${key}`, raw);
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
                label: peopleText(`relationships.${PEOPLE_UNKNOWN_SIBLING_LABEL_KEYS[option.label] || 'createUnknownParents'}`, option.label),
                family: null, parentIds: [], sourcePersonId: ''
            }));
        return parentFamiliesForPerson(sourcePersonId).flatMap(family =>
        {
            const parents = [familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean);
            if (!parents.length) return [];
            return [
                ...(parents.length === 2 ? [{
                    value: family.id,
                    label: `${peopleText('relationships.bothParents', 'Both parents')} — ${parentFamilyDisplayLabel(family)}`,
                    family,
                    parentIds: parents,
                    sourcePersonId
                }] : []),
                ...parents.map(parentId => ({
                    value: `${family.id}::${parentId}`,
                    label: `${peopleText('relationships.onlyParent', 'Only')} ${personDisplayName(parentId)}`,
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
                ? `${peopleText('relationships.bothParents', 'Both parents')} — ${parentFamilyDisplayLabel(family)}`
                : parentFamilyDisplayLabel(family),
            family
        }));

    return [
        ...existing,
        {
            value: SINGLE_PARENT_FAMILY_CHOICE,
            label: peopleText('relationships.onlyNamed', `${personDisplayName(parentId)} only`, { name: personDisplayName(parentId) }),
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
            title: peopleText('relationships.selectParentFamily', 'Select a parent family'),
            message: type === 'sibling'
                ? peopleText('relationships.chooseSharedParentFamily', 'Choose the parent family the siblings share.')
                : type === 'parent'
                    ? peopleText('relationships.chooseParentAloneOrPartner', 'Choose whether to connect this parent alone or with a partner.')
                    : peopleText('relationships.chooseChildFamily', 'Choose the family this child will be added to.')
        };
    }

    if (!choices.some(choice => choice.value === selected))
    {
        return {
            ok: false,
            title: peopleText('relationships.parentFamilyUnavailable', 'Parent family unavailable'),
            message: type === 'sibling'
                ? peopleText('relationships.selectedParentsUnavailable', 'The selected parents are no longer available. Choose another option.')
                : peopleText('relationships.selectedParentFamilyUnavailable', 'The selected parent family is no longer available.')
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
        ? (isSibling ? peopleText('relationships.sharedParents', 'Shared parent(s)') : peopleText('relationships.parents', 'Parents'))
        : (isSibling ? peopleText('relationships.chooseSharedParents', 'Choose shared parents') : peopleText('relationships.parents', 'Parents'));

    return `
        <section
          class="add-person-parent-family"
          data-parent-family-selector
          data-parent-family-type="${type}">

          ${showHeading ? `<h3
            class="form-section-title"
            id="${escapeHtml(headingId)}">
            ${escapeHtml(isSibling ? peopleText('relationships.sharedParents', 'Shared parent(s)') : peopleText('relationships.parents', 'Parents'))}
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
                        : `<option value="">${escapeHtml(isSibling ? peopleText('relationships.chooseSharedParents', 'Choose shared parents') : peopleText('relationships.chooseParents', 'Choose parents'))}</option>`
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
                          ${escapeHtml(peopleText('relationships.noParentFamilyAvailable', 'No parent family available'))}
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
                        ? peopleText('relationships.chooseParentAloneOrPartner', 'Choose whether to connect this parent alone or with a partner.')
                        : peopleText('relationships.chooseRecordedChildParents', 'Choose who will be recorded as this child’s parents.')
                    : selected === SINGLE_PARENT_FAMILY_CHOICE
                        ? peopleText('relationships.onlySelectedParentRecorded', 'Only the selected person will be recorded as a parent.')
                        : reconcilesExistingParent
                            ? peopleText('relationships.bothFamilyParentsRecordedKeepExisting', 'Both people in the selected family will be recorded as parents of this child. The existing parent’s relationship type will be kept.')
                            : peopleText('relationships.bothFamilyParentsRecorded', 'Both people in the selected family will be recorded as parents of this child.'))}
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
        return peopleText('relationships.addPartnerAsFather', 'Add new partner as the children\'s father');
    }

    if (role === 'mother')
    {
        return peopleText('relationships.addPartnerAsMother', 'Add new partner as the children\'s mother');
    }

    return peopleText('relationships.addPartnerAsParent', 'Add new partner as the children\'s parent');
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
          <label for="${escapeHtml(controlId)}">${escapeHtml(peopleText('relationships.existingChildren', 'Existing children'))}</label>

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
                ${escapeHtml(peopleText('relationships.keepSingleParentChildren', 'Keep the children with the single parent only'))}
              </option>
            </select>

            <span class="add-person-select-chevron" aria-hidden="true">
              ${icon.chevron}
            </span>
          </div>

          <span class="field-help">
            ${escapeHtml(peopleText('relationships.chooseNewPartnerParent', 'Choose whether the new partner becomes a parent of the existing children.'))}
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
        title: peopleText('relationships.biologicalParentUnavailable', 'Biological parent unavailable'),
        message: peopleText('relationships.biologicalParentUnavailableDesc', 'This person already has two biological parents or a biological parent of the same gender. Choose another relationship type.')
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
            title: 'Parent family unavailable',
            message: 'The selected parent family is no longer available.'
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
            title: 'Person not found',
            message: 'Person record not found.'
        };
    }

    if (parentId === childId || otherParentId === childId)
    {
        return {
            ok: false,
            title: 'Invalid relationship',
            message: 'A person cannot be connected to themselves.'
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
            title: 'Already connected',
            message: connectRelativeText('{first} and {second} are already connected as parents of {child}.', {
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

    if (retainedFamilies.length !== 1)
    {
        return {
            ok: false,
            title: 'Cannot combine parent families',
            message: connectRelativeText('{parent} is already connected to {child} in multiple families. Review existing parent links before using this family.', {
                parent: personDisplayName(retainedParentId),
                child: personDisplayName(childId)
            })
        };
    }

    const sourceFamily = retainedFamilies[0];
    if (sourceFamily.id === targetFamily.id || familyHasSecondPartner(sourceFamily, retainedParentId))
    {
        return {
            ok: false,
            title: 'Cannot combine parent families',
            message: connectRelativeText('{parent} is already connected to {child} with another parent in a separate family. Review existing parent links or connect only the new parent.', {
                parent: personDisplayName(retainedParentId),
                child: personDisplayName(childId)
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
            title: 'Cannot move child from existing family',
            message: connectRelativeText('{parent}’s existing family for {child} has recorded events, notes, or linked evidence that cannot be moved automatically. Review it or connect only the new parent.', {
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
        return { ok: false, title: 'Family cannot accept another parent',
            message: 'The selected family already has two recorded parents.' };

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
            title: 'Invalid relationship',
            message: 'A person cannot be connected as their own sibling.'
        };
    }

    const anchor = getPerson(anchorPersonId);
    const sibling = getPerson(siblingPersonId);
    if (!anchor || !sibling || anchor.projectId !== sibling.projectId
        || anchor.projectId !== currentProjectId())
        return { ok: false, title: 'Person not found', message: 'Person record not found.' };

    if (collectAncestorIds(anchorPersonId).has(siblingPersonId)
        || collectDescendantIds(anchorPersonId).has(siblingPersonId))
        return { ok: false, title: 'Relationship loop',
            message: 'An ancestor or descendant cannot also be added as a sibling.' };

    const anchorParents = parentIdsForPerson(anchorPersonId);
    const siblingParents = parentIdsForPerson(siblingPersonId);
    if (anchorParents.length && siblingParents.length)
    {
        if (anchorParents.some(id => siblingParents.includes(id)))
            return { ok: false, title: 'Already connected',
                message: 'These people already share a recorded parent.' };
        return { ok: false, title: 'Different parents',
            message: 'Both people have different recorded parents. Review their parents before connecting them as siblings.' };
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
            title: 'Parent family unavailable',
            message: 'The selected parent family does not contain the reference person.'
        };
    }

    if (choice.parentIds.every(parentId => hasParentChildRelationship(parentId, targetPersonId)))
    {
        return {
            ok: false,
            title: 'Already connected',
            message: connectRelativeText('{first} and {second} are already siblings in this family.', { first: personDisplayName(anchorPersonId), second: personDisplayName(siblingPersonId) })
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
        return { ok: false, title: 'Parent family unavailable', message: 'The selected parent family is no longer available.' };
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
        return { ok: false, title: 'Family not found', message: 'The selected family is no longer available.' };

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

function addPersonConnectionTypeFromRelativeType(relativeType)
{
    const value = String(relativeType || '').toLowerCase();

    if (['father', 'mother', 'parent'].includes(value)) return 'parent';
    if (['son', 'daughter', 'child'].includes(value)) return 'child';
    if (['brother', 'sister', 'sibling'].includes(value)) return 'sibling';
    if (['partner', 'spouse'].includes(value)) return 'partner';

    return '';
}

function addPersonCreateConnectionIntent(options = {})
{
    const relationshipType = addPersonConnectionTypeFromRelativeType(
        options.connectRelationshipType || options.relativeType
    );

    const anchorPersonId = String(
        options.connectToPersonId
          || options.anchorPersonId
          || options.personId
          || ''
    );

    return {
        shouldConnect: Boolean(options.mode !== 'edit' && relationshipType && anchorPersonId),
        anchorPersonId,
        relationshipType
    };
}

function addPersonPartnerChildrenMode(options = {})
{
    const liveValue =
        modalBackdrop
            ?.querySelector('#addPersonPartnerChildrenMode')
            ?.value;

    return normalizePartnerChildrenMode(
        liveValue || options.partnerChildrenMode
    );
}

function addPersonConnectionDetailType(options = {})
{
    const intent = addPersonCreateConnectionIntent(options);
    if (intent.relationshipType === 'partner')
        return modalBackdrop?.querySelector('[data-add-person-relationship-type]')?.value
            || options.connectionDetailType || 'Married';
    return modalBackdrop?.querySelector('#addPersonConnectionDetailType')?.value
        || options.connectionDetailType || 'Biological';
}

function addPersonParentFamilySelection(options = {})
{
    const intent = addPersonCreateConnectionIntent(options);
    if (!['child', 'sibling'].includes(intent.relationshipType)) return '';

    return modalBackdrop
        ?.querySelector('#addPersonParentFamily')
        ?.value
        || defaultParentFamilySelection(
            intent.anchorPersonId,
            intent.relationshipType,
            options.parentFamilyId
            || options.parentFamilySelection
            || ''
        );
}

function createdPersonConnectionToast(relationshipType)
{
    const keys = {
        parent: ['relationships.createdConnectedParent', 'Person created and connected as parent.'],
        child: ['relationships.createdConnectedChild', 'Person created and connected as child.'],
        sibling: ['relationships.createdConnectedSibling', 'Person created and connected as sibling.'],
        partner: ['relationships.createdConnectedPartner', 'Person created and connected as partner.']
    };
    const match = keys[relationshipType];
    return match
        ? peopleText(match[0], match[1])
        : peopleText('relationships.createdAndConnectedFallback', 'Person created and connected as relative.');
}

function applyPartnerDetailsToCreatedConnection(connectionResult, relationshipValues)
{
    if (!connectionResult?.ok || connectionResult.connectType !== 'partner') return;
    if (!connectionResult.family) return;

    const values = relationshipValues?.relationships?.[0];
    if (!values) return;

    upsertPartnerRelationshipEvents(connectionResult.family, values);

}

function addPersonDateFieldHasTypedValue(fieldId)
{
    const root = modalBackdrop?.querySelector(`[data-genealogy-date-field="${CSS.escape(fieldId)}"]`);
    if (!root) return false;

    return Boolean(
        root.querySelector('[data-genealogy-date-input]')?.value.trim()
          || root.querySelector('[data-genealogy-date-input-to]')?.value.trim()
    );
}

function addPersonPlaceFieldHasTypedValue(selector)
{
    const value = modalBackdrop?.querySelector(selector)?.value || '';
    return hasTextValue(value);
}

function addPersonFactsHaveIdentifyingValue(facts = {})
{
    if (!facts || facts.invalid) return false;

    const burialPlaceText = facts.burialPlace?.text || '';
    const education = facts.education || {};
    const educationPlaceText = education.place?.text || '';
    const work = facts.work || {};
    const baptism = facts.baptism || {};
    const baptismPlaceText = baptism.place?.text || '';
    const customFact = facts.customFact || {};
    const customFactPlaceText = customFact.place?.text || '';

    return Boolean(
        hasTextValue(facts.alternativeNames)
          || hasTextValue(burialPlaceText)
          || hasTextValue(education.institutionName)
          || hasTextValue(education.value)
          || hasTextValue(educationPlaceText)
          || hasTextValue(education.notes)
          || hasGenealogyDateValue(education.fromDate, 'Exact date')
          || hasGenealogyDateValue(education.toDate, 'Exact date')
          || hasTextValue(work.company)
          || hasTextValue(work.occupation)
          || hasTextValue(work.notes)
          || hasGenealogyDateValue(work.fromDate, 'Exact date')
          || hasGenealogyDateValue(work.toDate, 'Exact date')
          || hasTextValue(baptismPlaceText)
          || hasGenealogyDateValue(baptism.date, 'Exact date')
          || hasTextValue(customFact.value)
          || hasTextValue(customFact.notes)
          || hasTextValue(customFactPlaceText)
          || hasGenealogyDateValue(
              customFact.date,
              'Exact date'
          )
    );
}

function addPersonHasCoreIdentifyingValue()
{
    const livingStatus = normalizeLivingStatus(readAddPersonModalValue('#addPersonLivingStatus'));

    return Boolean(
        readAddPersonModalValue('#addPersonFirstName')
          || readAddPersonModalValue('#addPersonLastName')
          || readAddPersonModalValue('#addPersonMiddleName')
          || readAddPersonModalValue('#addPersonMaidenName')
          || addPersonDateFieldHasTypedValue('addPersonBirth')
          || addPersonPlaceFieldHasTypedValue('#addPersonBirthPlace')
          || (
              livingStatus === 'Deceased'
              && (
                  addPersonDateFieldHasTypedValue('addPersonDeath')
                  || addPersonPlaceFieldHasTypedValue('#addPersonDeathPlace')
              )
          )
    );
}

function focusAddPersonFirstIdentifyingField()
{
    const target = modalBackdrop?.querySelector('#addPersonFirstName')
        || modalBackdrop?.querySelector('#addPersonLastName')
        || modalBackdrop?.querySelector('#addPersonBirthDate');

    target?.focus({ preventScroll: true });
}

function validateAddPersonCreateIdentity(options = {}, additionalFacts = {})
{
    const connectionIntent = addPersonCreateConnectionIntent(options);

    if (
        connectionIntent.shouldConnect
          || addPersonHasCoreIdentifyingValue()
          || addPersonFactsHaveIdentifyingValue(additionalFacts)
    )
    {
        return { ok: true };
    }

    return {
        ok: false,
        message: 'Add a name or at least one identifying fact before creating a person.'
    };
}

function applyAddPersonAttachmentDrafts(personId, changes = null)
{
    const person =
        getPerson(personId);

    if (!person) return;

    setPersonPhotoIds(
        person.id,
        readAddPersonPhotoIds(),
        {
            rerender: false, changes
        }
    );

    const linkedFiles = new Set(
        getArchiveFilesForPerson(person.id).map(file => file.id)
    );
    const selectedFiles = new Set(readAddPersonFileIds());
    const fileWrites = [...new Set([...linkedFiles, ...selectedFiles])]
        .filter(id => linkedFiles.has(id) !== selectedFiles.has(id))
        .map(id => ({
            ownerType: 'file',
            ownerId: id,
            entityType: 'person',
            entityId: person.id,
            shouldLink: selectedFiles.has(id)
        }));

    if (fileWrites.length)
    {
        archiveSetConnectionsAtomically(fileWrites, changes);
    }

    const linkedNotes = new Set(
        getNotesForPerson(person.id, {
            projectId: person.projectId,
            includeArchived: true
        }).map(note => note.id)
    );
    const selectedNotes = new Set(readAddPersonNoteIds());

    for (const noteId of new Set([...linkedNotes, ...selectedNotes]))
    {
        if (linkedNotes.has(noteId) === selectedNotes.has(noteId)) continue;
        const note = getNote(noteId, {
            projectId: person.projectId,
            includeArchived: true
        });
        if (!note) continue;

        const personIds = new Set(note.linkedPersonIds || []);
        if (selectedNotes.has(noteId)) personIds.add(person.id);
        else personIds.delete(person.id);

        setNoteEntityLinks(note.id, 'person', [...personIds], {
            projectId: person.projectId, changes, pendingPerson: person
        });
    }
}

function commitAddPersonModalCreate(title, subtitle, options = {})
{
    const createAnother = modalBackdrop.querySelector('#addPersonCreateAnother')?.checked;
    const additionalFacts = collectAddPersonAdditionalFacts('');

    if (additionalFacts.invalid)
    {
        showToast(additionalFacts.message || peopleText('relationships.checkAdditionalFactsBeforeCreating', 'Check the additional facts before creating.'));
        return null;
    }

    const identityValidation = validateAddPersonCreateIdentity(options, additionalFacts);

    if (!identityValidation.ok)
    {
        showToast(identityValidation.message);
        focusAddPersonFirstIdentifyingField();
        return null;
    }

    const birthDate = collectGenealogyDateField('addPersonBirth');
    if (!birthDate)
    {
        showToast(peopleText('editor.checkBirthDate', 'Check the birth date before saving.'));
        modalBackdrop.querySelector('#addPersonBirthDate')?.focus({ preventScroll: true });
        return null;
    }

    const livingStatus = readAddPersonModalValue('#addPersonLivingStatus');
    const deathDate = livingStatus === 'Deceased'
        ? collectGenealogyDateField('addPersonDeath') : emptyGenealogyDate('Exact date');
    if (!deathDate)
    {
        showToast(peopleText('editor.checkDeathDate', 'Check the death date before saving.'));
        modalBackdrop.querySelector('#addPersonDeathDate')?.focus({ preventScroll: true });
        return null;
    }

    const relationshipValues = collectAddPersonRelationshipBlock();

    if (relationshipValues.invalid)
    {
        showToast(relationshipValues.message || peopleText('relationships.checkRelationshipBeforeCreating', 'Check the relationship details before creating.'));
        return null;
    }

    const connectionIntent = addPersonCreateConnectionIntent(options);
    const connectionDetailType = addPersonConnectionDetailType(options);
    const parentFamilySelection = addPersonParentFamilySelection(options);
    if (connectionIntent.shouldConnect
        && ['child', 'sibling'].includes(connectionIntent.relationshipType))
    {
        const familySelectionValidation = validateParentFamilySelection({
            anchorPersonId: connectionIntent.anchorPersonId,
            relationshipType: connectionIntent.relationshipType,
            selection: parentFamilySelection
        });

        if (!familySelectionValidation.ok)
        {
            showToast(familySelectionValidation.message);
            showAddPersonFamilyError('#addPersonParentFamily', familySelectionValidation.message);
            return null;
        }
    }

    const projectPeopleBeforeCreate = getPeople(currentProjectId()).length;
    const placesBeforeCreate = sampleData.places.length;
    const newPerson = createPersonFromAddPersonModal(options, additionalFacts, {
        birth: birthDate,
        death: deathDate
    });
    if (!newPerson) return null;
    const changes = new Map();
    recordProjectMutation(changes, newPerson.projectId, 'people');
    let connectionResult = null;

    if (connectionIntent.shouldConnect)
    {
        connectionResult = connectPeopleByRelationship({
            anchorPersonId: connectionIntent.anchorPersonId,
            relativePersonId: newPerson.id,
            relationshipType: connectionIntent.relationshipType,
            parentFamilySelection,
            detailType: connectionDetailType,
            explicitParentRole: ['father', 'mother'].includes(options.relativeType) ? options.relativeType : '',
            partnerChildrenMode:
            addPersonPartnerChildrenMode(options),
            changes
        });

        if (connectionResult.ok)
        {
            applyPartnerDetailsToCreatedConnection(connectionResult, relationshipValues);
        }
        else
        {
            const index = sampleData.people.indexOf(newPerson);
            if (index >= 0) sampleData.people.splice(index, 1);
            sampleData.places.splice(placesBeforeCreate);
            showToast(connectionResult.message || peopleText('relationships.cannotCreateRelationship', 'This relationship cannot be created.'));
            return null;
        }
    }

    const applyAttachments = () => applyAddPersonAttachmentDrafts(newPerson.id, changes);
    if (typeof withActivitySuppression === 'function') withActivitySuppression(applyAttachments);
    else applyAttachments();
    if (sampleData.places.length !== placesBeforeCreate) recordProjectMutation(changes, newPerson.projectId, 'places');
    rebuildSampleEventsAndPruneSourceLinks(changes);

    if (projectPeopleBeforeCreate === 0)
    {
        const project = validProjectById(newPerson.projectId);
        if (project)
        {
            project.defaultPersonId = newPerson.id;
            project.modifiedAt = new Date().toISOString();
            recordProjectMutation(changes, project.id, 'projects');
        }
        const treeView = treeProjectViewState(newPerson.projectId);
        treeView.focusPersonId = newPerson.id;
        treeView.recentPersonIds = [newPerson.id];
        state.treeCenterTargetId = newPerson.id;
    }

    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: newPerson.projectId,
            category: 'person',
            action: 'added',
            module: 'People',
            targetId: newPerson.id,
            targetType: 'person',
            label: formatPersonFullName(newPerson) || 'Unnamed person'
        });
    }
    if (typeof notifyProjectInsightsDirty === 'function')
        notifyProjectInsightsDirty(newPerson.projectId, { personIds: [newPerson.id] });
    markPrototypeProjectsEdited(changes);
    clearPeopleSelection();

    const selectedAfterCreateId = newPerson.id;

    state.selectedPersonId = selectedAfterCreateId;

    state.selectedPeopleId = selectedAfterCreateId;

    if (options.managerReturn) options.managerReturn.relatedPersonId = newPerson.id;
    closeModal({ force: true, skipAfterClose: Boolean(createAnother) });

    if (state.activeModule === 'Family Tree')
    {
        treeProjectViewState(newPerson.projectId).focusPersonId = newPerson.id;
        state.treeCenterTargetId = newPerson.id;
        renderFamilyTreePreserveScroll();
    }
    else
    {
        render();
    }

    if (connectionIntent.shouldConnect)
    {
        if (connectionResult?.ok)
        {
            showToast(createdPersonConnectionToast(connectionIntent.relationshipType));
        }
        else
        {
            showToast(connectionResult?.message || 'Person created, but could not connect the relationship.');
        }
    }
    else
    {
        showToast('Person created.');
    }

    if (createAnother)
    {
        requestAnimationFrame(() =>
        {
            if (connectionIntent.shouldConnect)
            {
                openAddPersonModal(title, subtitle, {
                    ...options,
                    personId: connectionIntent.anchorPersonId,
                    connectToPersonId: connectionIntent.anchorPersonId,
                    connectAfterCreate: true,
                    connectRelationshipType: connectionIntent.relationshipType,
                    parentFamilySelection
                });
            }
            else
            {
                openAddPersonModal('Add person', 'Create a new person in this project');
            }
        });
    }

    return {
        ok: true,
        person: newPerson,
        connectionResult
    };
}

function addPersonDraftMatchEvent(fieldId, placeSelector)
{
    const field = modalBackdrop?.querySelector('[data-genealogy-date-field="' + fieldId + '"]');
    const type = field?.querySelector('[data-genealogy-date-type]')?.value || 'Exact date';
    const model = readGenealogyDateModel(field);
    const parsed = parseGenealogyDateTextAsType(
        field?.querySelector('[data-genealogy-date-input]')?.value || '',
        type,
        {
            calendar: model.calendar,
            date2: field?.querySelector('[data-genealogy-date-input-to]')?.value || ''
        }
    );
    const place = modalBackdrop?.querySelector(placeSelector);
    const placeValue = place
        ? (typeof readPeopleFormControl === 'function' ? readPeopleFormControl(place).value : String(place.value ?? '').trim())
        : '';
    return {
        ...(parsed.valid ? parsed.value : emptyGenealogyDate(type)),
        placeId: place?.dataset.placeId || '',
        placeText: placeValue
    };
}

function collectAddPersonDraftForMatching()
{
    const names = {
        first: readAddPersonModalValue('#addPersonFirstName'),
        middle: readAddPersonModalValue('#addPersonMiddleName'),
        last: readAddPersonModalValue('#addPersonLastName'),
        maiden: readAddPersonModalValue('#addPersonMaidenName')
    };
    const birth = addPersonDraftMatchEvent('addPersonBirth', '#addPersonBirthPlace');
    const isDeceased = readAddPersonModalValue('#addPersonLivingStatus') === 'Deceased';
    const death = isDeceased
        ? addPersonDraftMatchEvent('addPersonDeath', '#addPersonDeathPlace')
        : emptyGenealogyDate();
    return {
        names,
        birth,
        death,
        hasSignal: Boolean(Object.values(names).some(value => value.trim())
            || birth.state === 'known' || birth.placeId || birth.placeText
            || death.state === 'known' || death.placeId || death.placeText)
    };
}

let addPersonPossibleMatchState = {
    selectedPersonId: '',
    index: null,
    indexProjectId: '',
    peopleLength: -1,
    placesLength: -1,
    refreshTimer: null,
    lastHtml: ''
};

function addPersonPossibleMatchIndex(fresh = false)
{
    const projectId = currentProjectId();
    if (!projectId) return null;
    if (fresh || !addPersonPossibleMatchState.index
        || addPersonPossibleMatchState.indexProjectId !== projectId
        || addPersonPossibleMatchState.peopleLength !== sampleData.people.length
        || addPersonPossibleMatchState.placesLength !== sampleData.places.length)
    {
        addPersonPossibleMatchState.index = PersonMatchEngine.createIndex(
            getPeople(projectId), sampleData.places, sampleData.families, projectId);
        addPersonPossibleMatchState.indexProjectId = projectId;
        addPersonPossibleMatchState.peopleLength = sampleData.people.length;
        addPersonPossibleMatchState.placesLength = sampleData.places.length;
    }
    return addPersonPossibleMatchState.index;
}

function addPersonDraftHasSearchEvidence(draft, hasFamilyContext = false)
{
    const meaningfulNames = Object.values(draft.names).filter(value => value.trim().length >= 3);
    if (meaningfulNames.length >= 2) return true;
    if (meaningfulNames.length !== 1) return false;
    const specificDate = [draft.birth, draft.death].some(date =>
        date.state === 'known' && date.first?.month && date.first?.day);
    const knownPlace = [draft.birth, draft.death].some(date =>
        Boolean(date.placeId || date.placeText));
    return Number(specificDate) + Number(knownPlace) + Number(hasFamilyContext) >= 2;
}

function findAddPersonPossibleMatches(options = {}, editPerson = null, { fresh = false } = {})
{
    const draft = collectAddPersonDraftForMatching();
    const intent = addPersonCreateConnectionIntent(options);
    if (!addPersonDraftHasSearchEvidence(draft, intent.shouldConnect)) return [];
    const index = addPersonPossibleMatchIndex(fresh);
    if (!index) return [];
    return PersonMatchEngine.search(index, draft, {
        excludeIds: [editPerson?.id || '', intent.shouldConnect ? intent.anchorPersonId : ''].filter(Boolean),
        anchorPersonId: intent.shouldConnect ? intent.anchorPersonId : '',
        relationshipType: intent.shouldConnect ? intent.relationshipType : '',
        limit: 2
    });
}

function addPersonPossibleMatchPlace(person)
{
    const birthRaw = getPlaceEventDisplay(person?.birth);
    if (birthRaw)
    {
        return peopleDisplayPlaceEvent('person', person, 'birth.placeText', person?.birth?.placeId, birthRaw);
    }
    const deathRaw = getPlaceEventDisplay(person?.death);
    if (deathRaw)
    {
        return peopleDisplayPlaceEvent('person', person, 'death.placeText', person?.death?.placeId, deathRaw);
    }
    return '';
}

function addPersonPossibleMatchMeta(person)
{
    const life =
        connectPersonLifeLine(
            person
        );

    const place =
        addPersonPossibleMatchPlace(person);

    return [
        life ? escapeHtml(life) : '',
        place ? `<span data-user-content>${escapeHtml(place)}</span>` : ''
    ]
        .filter(Boolean)
        .join('<br>');
}

function renderAddPersonPossibleMatchRow(
    item,
    {
        context = 'family-tree',
        selectedPersonId =
            addPersonPossibleMatchState
                .selectedPersonId
    } = {}
)
{
    const person = item.person;
    const selected =
        person.id === selectedPersonId;

    const selectionAttribute =
        context === 'geneograph'
            ? 'data-geneo-person-possible-match'
            : 'data-add-person-possible-match';

    const displayName = person?.meta?.placeholderRole === 'father'
        && ![person.names?.first, person.names?.middle, person.names?.last].some(Boolean)
        ? peopleText('editor.unknownFather', 'Unknown father')
        : (peopleDisplayPersonName(person) || peopleText('relationships.unknownPerson', 'Unknown person'));

    return `<button
        class="match-row is-possible-duplicate ${selected ? 'is-selected' : ''}"
        type="button"
        ${selectionAttribute}="${escapeHtml(person.id)}"
        aria-pressed="${selected ? 'true' : 'false'}">
        ${renderPersonAvatar(person, 'small-avatar')}
        <div>
          <strong data-user-content>${escapeHtml(displayName)}</strong><br>
          ${addPersonPossibleMatchMeta(person)}
          ${renderAddPersonMatchEvidence(item)}
        </div>
      </button>`;
}

function renderAddPersonMatchEvidence(item)
{
    const evidence = new Set((item.reasons || []).map(reason =>
        reason.kind === 'name'
            ? peopleText('relationships.namesAgree', 'Names agree')
            : reason.kind === 'date'
                ? peopleText('relationships.datesCompatible', 'Dates compatible')
                : reason.kind === 'place'
                    ? peopleText('relationships.placesAgree', 'Places agree')
                    : peopleText('relationships.familyConnection', 'Family connection')));
    return evidence.size
        ? '<div class="panel-muted add-person-match-evidence">' + [...evidence]
            .map(label => escapeHtml(label)).join(' · ') + '</div>'
        : '';
}

function addPersonPossibleMatchActionLabel(options = {})
{
    const connectionIntent = addPersonCreateConnectionIntent(options);
    return connectionIntent.shouldConnect
        ? peopleText('relationships.connectSelected', 'Connect selected')
        : peopleText('relationships.openSelected', 'Open selected');
}

function renderAddPersonPossibleMatchesCard(options = {}, editPerson = null)
{
    const matches = findAddPersonPossibleMatches(options, editPerson);
    const draft = collectAddPersonDraftForMatching();
    const selectedPerson = getPerson(addPersonPossibleMatchState.selectedPersonId);
    const actionLabel = addPersonPossibleMatchActionLabel(options);
    const cardHeading = `<h3>${escapeHtml(peopleText('relationships.possibleMatches', 'Possible matches'))}<br><span class="panel-muted">${escapeHtml(peopleText('relationships.similarPeopleInProject', 'Similar people in this project'))}</span></h3>`;

    if (!draft.hasSignal || !Object.values(draft.names || {})
        .some(value => value.trim().length >= 3))
    {
        return `<div class="modal-side-card" data-add-person-possible-matches data-i18n-migrated>
          ${cardHeading}
          <div class="add-person-match-empty">${escapeHtml(peopleText('relationships.enterNameToCheck', 'Enter a name to check for existing people.'))}</div>
        </div>`;
    }

    if (!matches.length)
    {
        return `<div class="modal-side-card" data-add-person-possible-matches data-i18n-migrated>
          ${cardHeading}
          <div class="add-person-match-empty">${escapeHtml(peopleText('relationships.noConvincingMatches', 'No convincing matches yet. Add another name or corroborating details.'))}</div>
        </div>`;
    }

    const selectedStillVisible = matches.some(item => item.person.id === addPersonPossibleMatchState.selectedPersonId);

    if (addPersonPossibleMatchState.selectedPersonId && !selectedStillVisible)
    {
        addPersonPossibleMatchState.selectedPersonId = '';
    }

    return `<div class="modal-side-card" data-add-person-possible-matches data-i18n-migrated>
        ${cardHeading}
        <div class="add-person-match-list">
          ${matches.map(renderAddPersonPossibleMatchRow).join('')}
        </div>
        <button
          class="button secondary add-person-match-action"
          type="button"
          data-add-person-match-action
          ${selectedPerson && selectedStillVisible ? '' : 'disabled'}>
          ${icon.link}
          <span>${escapeHtml(actionLabel)}</span>
        </button>
      </div>`;
}

let addPersonAttachmentDraftState = {
    photoIds: [],
    fileIds: [],
    noteIds: []
};

function initializeAddPersonAttachmentDraft(editPerson = null)
{
    addPersonAttachmentDraftState = {
        photoIds:
          editPerson
              ? getPhotosForPerson(editPerson.id)
                  .map(photo => photo.id)
              : [],

        fileIds:
          editPerson
              ? getArchiveFilesForPerson(editPerson.id)
                  .map(file => file.id)
              : [],

        noteIds:
          editPerson
              ? getNotesForPerson(editPerson.id, { includeArchived: true })
                  .map(note => note.id)
              : []
    };
}

function readAddPersonPhotoIds()
{
    return [
        ...addPersonAttachmentDraftState.photoIds
    ];
}

function readAddPersonFileIds()
{
    return [
        ...addPersonAttachmentDraftState.fileIds
    ];
}

function readAddPersonNoteIds()
{
    return [
        ...addPersonAttachmentDraftState.noteIds
    ];
}

function refreshAddPersonAttachmentCounts()
{
    const counts = {
        photo:
          addPersonAttachmentDraftState.photoIds.length,

        file:
          addPersonAttachmentDraftState.fileIds.length,

        note:
          addPersonAttachmentDraftState.noteIds.length
    };

    Object.entries(counts).forEach(
        ([type, count]) =>
        {
            const element =
                modalBackdrop.querySelector(
                    `[data-add-person-attachment-count="${type}"]`
                );

            if (element)
            {
                element.textContent = peopleText('directory.selectedCount', '{{count}} selected', { count });
            }
        }
    );
}

function setAddPersonPhotoDraftIds(photoIds)
{
    addPersonAttachmentDraftState.photoIds = [
        ...new Set(photoIds || [])
    ].filter(id => Boolean(getPhoto(id)));

    refreshAddPersonAttachmentCounts();
}

function setAddPersonFileDraftIds(fileIds)
{
    addPersonAttachmentDraftState.fileIds = [
        ...new Set(fileIds || [])
    ].filter(id =>
        Boolean(archiveFileById(id))
    );

    refreshAddPersonAttachmentCounts();
}

function setAddPersonNoteDraftIds(noteIds)
{
    addPersonAttachmentDraftState.noteIds = [
        ...new Set(noteIds || [])
    ].filter(id =>
        Boolean(
            getNote(id, {
                includeArchived: true
            })
        )
    );

    refreshAddPersonAttachmentCounts();
}

function renderAddPersonAttachmentSideCard()
{
    const row = ({
        type,
        title,
        iconHtml,
        extraClass = '',
        attribute
    }) =>
    {
        const count =
            addPersonAttachmentDraftState[
                `${type}Ids`
            ]?.length || 0;

        return `<button
          class="attach-row"
          type="button"
          ${attribute}>
          <div
            class="attach-icon ${escapeHtml(extraClass)}"
            aria-hidden="true">
            ${iconHtml}
          </div>

          <div>
            <strong>${escapeHtml(title)}</strong><br>

            <span
              data-add-person-attachment-count="${escapeHtml(type)}">
              ${escapeHtml(peopleText('directory.selectedCount', '{{count}} selected', { count }))}
            </span>
          </div>
        </button>`;
    };

    return `<div class="modal-side-card" data-i18n-migrated>
        <h3>${escapeHtml(peopleText('relationships.attachToThisPerson', 'Attach to this person'))}</h3>

        ${row({
            type: 'photo',
            title: peopleText('relationships.addPhotos', 'Add photos'),
            iconHtml: icon.image,
            extraClass: 'photo',
            attribute: 'data-add-person-photos'
        })}

        ${row({
            type: 'file',
            title: peopleText('relationships.addFile', 'Add file'),
            iconHtml: icon.file,
            extraClass: 'file',
            attribute: 'data-add-person-files'
        })}

        ${row({
            type: 'note',
            title: peopleText('relationships.addNote', 'Add note'),
            iconHtml: icon.note,
            extraClass: 'note',
            attribute: 'data-add-person-note'
        })}
      </div>`;
}

function refreshAddPersonPossibleMatchesCard(options = {}, editPerson = null)
{
    const container = modalBackdrop?.querySelector('[data-add-person-possible-matches]');
    if (!container) return;

    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const focusedPersonId = focused?.closest('[data-add-person-possible-match]')
        ?.dataset.addPersonPossibleMatch || '';
    const focusedAction = Boolean(focused?.matches('[data-add-person-match-action]'));
    const listScroll = container.querySelector('.add-person-match-list')?.scrollTop || 0;
    const next = renderAddPersonPossibleMatchesCard(options, editPerson);
    if (next === addPersonPossibleMatchState.lastHtml) return;

    container.outerHTML = next;
    addPersonPossibleMatchState.lastHtml = next;
    const refreshed = modalBackdrop.querySelector('[data-add-person-possible-matches]');
    bindAddPersonPossibleMatchRows(options, editPerson);

    const list = refreshed?.querySelector('.add-person-match-list');
    if (list) list.scrollTop = listScroll;
    const focusTarget = focusedPersonId
        ? refreshed?.querySelector('[data-add-person-possible-match="' + CSS.escape(focusedPersonId) + '"]')
        : focusedAction ? refreshed?.querySelector('[data-add-person-match-action]') : null;
    focusTarget?.focus({ preventScroll: true });
}

function openAddPersonPossibleMatch(personId)
{
    const person = getPerson(personId);
    if (!person) return;

    closeModal();

    state.selectedPersonId = person.id;
    state.selectedPeopleId = person.id;
    state.treeInspectorCollapsed = false;

    if (state.activeModule === 'Family Tree')
    {
        renderFamilyTreePreserveScroll();
    }
    else
    {
        render();
    }

    showToast(`Opened possible match: ${connectPersonName(person)}.`);
}

function bindAddPersonPossibleMatchRows(options = {}, editPerson = null)
{
    modalBackdrop?.querySelectorAll('[data-add-person-possible-match]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            selectAddPersonPossibleMatch(button.dataset.addPersonPossibleMatch || '', options, editPerson);
        });
    });

    modalBackdrop?.querySelector('[data-add-person-match-action]')?.addEventListener('click', () =>
    {
        commitAddPersonPossibleMatchAction(options);
    });
}

function bindAddPersonSideCards(options = {}, editPerson = null)
{
    const projectId =
        editPerson?.projectId
        || currentProjectId();

    const subjectLabel =
        formatPersonFullName(editPerson)
        || 'New person';

    modalBackdrop
        ?.querySelector('[data-add-person-photos]')
        ?.addEventListener('click', () =>
        {
            openAddPhotosForPersonDraftModal({
                projectId,
                subjectLabel,
                existingPhotoIds:
              readAddPersonPhotoIds(),

                onSave:
              (ids, context) =>
              {
                  setAddPersonPhotoDraftIds(rpApplyConnectionChanges(readAddPersonPhotoIds(), context));
                  return { ok: true };
              },

                afterSave:
              refreshAddPersonAttachmentCounts,

                suppressLinkToast:
              true
            });
        });

    modalBackdrop
        ?.querySelector('[data-add-person-files]')
        ?.addEventListener('click', () =>
        {
            openConnectedFilesModal({
                projectId,

                title:
              `Add files to ${subjectLabel}`,

                subtitle:
              'Connect existing Archive files or add new files.',

                existingFileIds:
              readAddPersonFileIds(),

                modalOpener:
              openNestedModal,

                onSave:
              (fileIds, context) =>
              {
                  setAddPersonFileDraftIds(rpApplyConnectionChanges(readAddPersonFileIds(), context));

                  return {
                      ok: true,
                      addedLinkCount:
                    context.changes.addedIds.length
                  };
              },

                afterSave:
              refreshAddPersonAttachmentCounts,

                suppressLinkToast:
              true
            });
        });

    modalBackdrop
        ?.querySelector('[data-add-person-note]')
        ?.addEventListener('click', () =>
        {
            openNoteLinkPickerModal({
                projectId,

                title:
              'Add note',

                subtitle: i18nT('shared:recordPicker.linkNotesToNamed', {
                    name: editPerson ? rpRecordPickerLabel('person', editPerson) || i18nT('shared:linkModals.unnamedPerson')
                        : i18nT('shared:recordPicker.newPerson')
                }),

                existingNoteIds:
              readAddPersonNoteIds(),

                includeArchived:
              false,

                existingStatus:
              'Already selected',

                existingMetaLabel:
              'already selected',

                createLabel:
              'Create note',

                modalOpener:
              openNestedModal,

                onCreate:
              () =>
              {
                  const note =
                      createCentralNote({
                          projectId,
                          activate: false,
                          renderAfterCreate: false,
                          focusTitleAfterCreate: false,
                          showCreatedToast: false,
                          inheritActiveContext: false,
                          inheritActiveCollection: false
                      });

                  if (!note) return;

                  setAddPersonNoteDraftIds([
                      ...readAddPersonNoteIds(),
                      note.id
                  ]);

                  showToast(
                      'Note created and selected.'
                  );
              },

                onSave:
              (noteIds, context) =>
              {
                  setAddPersonNoteDraftIds(rpApplyConnectionChanges(readAddPersonNoteIds(), context));

                  return {
                      ok: true,
                      addedLinkCount:
                    context.changes.addedIds.length
                  };
              },

                afterSave:
              refreshAddPersonAttachmentCounts,

                suppressLinkToast:
              true
            });
        });

    bindAddPersonPossibleMatchRows(options, editPerson);

    const scheduleRefresh = () =>
    {
        if (addPersonPossibleMatchState.refreshTimer)
            clearTimeout(addPersonPossibleMatchState.refreshTimer);
        addPersonPossibleMatchState.refreshTimer = setTimeout(() =>
        {
            addPersonPossibleMatchState.refreshTimer = null;
            refreshAddPersonPossibleMatchesCard(options, editPerson);
        }, 130);
    };
    const selectors = [
        '#addPersonFirstName', '#addPersonMiddleName', '#addPersonLastName', '#addPersonMaidenName',
        '#addPersonBirthDate', '#addPersonDeathDate', '#addPersonBirthDateTo', '#addPersonDeathDateTo',
        '#addPersonBirthDateType', '#addPersonDeathDateType',
        '#addPersonBirthPlace', '#addPersonDeathPlace'
    ];
    selectors.forEach(selector =>
    {
        const input = modalBackdrop?.querySelector(selector);
        if (!input) return;
        input.addEventListener('input', scheduleRefresh);
        input.addEventListener('change', scheduleRefresh);
    });
    // Calendar/structured date editor commits without a text input event.
    modalBackdrop?.querySelector('.add-person-modal')
        ?.addEventListener('genealogy-date-committed', scheduleRefresh);
    modalBackdrop?.querySelector('#addPersonStatusMenu')
        ?.addEventListener('click', event =>
        {
            if (event.target.closest('[data-status-value]')) scheduleRefresh();
        });
}

function unlinkPersonName(personOrId)
{
    const person = typeof personOrId === 'string' ? getPerson(personOrId) : personOrId;
    return peopleDisplayPersonName(person) || peopleText('relationships.unknownPerson', 'Unknown person');
}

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
        return { ok: false, message: 'Relationship information is missing.' };
    }

    const family = unlinkFindCentralFamilyForParentChild(parentId, childId, familyId);

    if (!family)
    {
        return { ok: false, message: 'Relationship record not found.' };
    }

    const children = unlinkFamilyChildrenIds(family);

    if (!children.includes(childId))
    {
        return { ok: false, message: 'This parent-child relationship has already been removed.' };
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
        message: 'Relationship unlinked.'
    };
}

function unlinkPartnerRelationship({ personAId, personBId, familyId = '', keepChildrenWithParentId = '' } = {})
{
    if (!personAId || !personBId)
    {
        return { ok: false, message: 'Relationship information is missing.' };
    }

    const family = unlinkFindCentralPartnerFamily(personAId, personBId, familyId);

    if (!family)
    {
        return { ok: false, message: 'Relationship record not found.' };
    }

    const childIds = unlinkFamilyChildrenIds(family);

    if (childIds.length)
    {
        if (![personAId, personBId].includes(keepChildrenWithParentId))
        {
            return { ok: false, message: 'Choose which parent should keep the children.' };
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
        message: 'Relationship unlinked.'
    };
}

function commitFamilyMutation(projectId, placeCreated = false, affectedPersonIds = [], affectedFamilyIds = [])
{
    const changes = new Map();
    recordProjectMutation(changes, projectId, 'families');
    if (placeCreated) recordProjectMutation(changes, currentProjectId(), 'places');
    rebuildSampleEventsAndPruneSourceLinks(changes);
    if (typeof pruneOrphanedReviewDismissals === 'function')
        pruneOrphanedReviewDismissals(projectId);
    if (typeof recordProjectActivity === 'function' && Array.isArray(affectedPersonIds))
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
    if (typeof notifyProjectInsightsDirty === 'function')
    {
        notifyProjectInsightsDirty(projectId, {
            personIds: Array.isArray(affectedPersonIds) ? affectedPersonIds.filter(Boolean) : [],
            familyIds: Array.isArray(affectedFamilyIds) ? affectedFamilyIds.filter(Boolean) : []
        });
    }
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

function buildUnlinkRelationshipContext(raw = {})
{
    const kind = String(raw.kind || '').toLowerCase();
    const personId = String(raw.personId || '');
    const relatedPersonId = String(raw.relatedPersonId || '');
    const familyId = String(raw.familyId || '');
    const sidebarContext = raw.sidebarContext || 'tree';

    if (!personId || !relatedPersonId)
    {
        return { ok: false, message: 'Relationship information is missing.' };
    }

    if (kind === 'sibling')
    {
        return {
            ok: false,
            message: 'Sibling relationships come from shared parents. Remove or edit parent-child links instead.'
        };
    }

    if (kind === 'parent')
    {
        const family = unlinkFindCentralFamilyForParentChild(relatedPersonId, personId, familyId);

        return {
            ok: Boolean(family),
            message: family ? '' : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            parentId: relatedPersonId,
            childId: personId,
            familyId: family?.id || familyId,
            childrenIds: []
        };
    }

    if (kind === 'child')
    {
        const family = unlinkFindCentralFamilyForParentChild(personId, relatedPersonId, familyId);

        return {
            ok: Boolean(family),
            message: family ? '' : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            parentId: personId,
            childId: relatedPersonId,
            familyId: family?.id || familyId,
            childrenIds: []
        };
    }

    if (kind === 'partner')
    {
        const family = unlinkFindCentralPartnerFamily(personId, relatedPersonId, familyId);
        const childrenIds = unlinkFamilyChildrenIds(family);

        return {
            ok: Boolean(family),
            message: family ? '' : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            familyId: family?.id || familyId,
            childrenIds
        };
    }

    return {
        ok: false,
        message: 'Unsupported relationship type.'
    };
}

function openManageRelationshipsDiscardConfirm(onDiscard, { message = '' } = {})
{
    if (document.getElementById('manageRelationshipsDiscardOverlay')) return;
    const bodyMessage = message || peopleText('relationships.unsavedRelationshipBody', 'Unsaved relationship changes will be lost.');
    const overlay = document.createElement('div');
    overlay.id = 'manageRelationshipsDiscardOverlay';
    overlay.className = 'add-person-mini-backdrop';
    overlay.innerHTML = `<div class="add-person-mini-card" data-i18n-migrated role="alertdialog" aria-modal="true" aria-labelledby="manageRelationshipsDiscardTitle">
        <div class="add-person-mini-head"><h3 id="manageRelationshipsDiscardTitle">${escapeHtml(peopleText('editor.discardTitle', 'Discard changes?'))}</h3><p>${escapeHtml(bodyMessage)}</p></div>
        <div class="add-person-mini-footer"><button class="button secondary" type="button" data-manage-continue-editing>${escapeHtml(peopleText('editor.continueEditing', 'Continue editing'))}</button><button class="button danger" type="button" data-manage-discard>${escapeHtml(peopleText('editor.discardChanges', 'Discard changes'))}</button></div>
      </div>`;
    const returnFocus = document.activeElement;
    document.body.appendChild(overlay);
    overlay.querySelector('[data-manage-continue-editing]').addEventListener('click', () =>
    {
        overlay.remove();
        returnFocus?.focus?.({ preventScroll: true });
    });
    overlay.querySelector('[data-manage-discard]').addEventListener('click', () =>
    {
        overlay.remove();
        onDiscard();
    });
    overlay.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopPropagation();
            overlay.querySelector('[data-manage-continue-editing]').click();
        }
        if (event.key === 'Tab')
        {
            const buttons = [...overlay.querySelectorAll('button')];
            if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1).focus(); }
            else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0].focus(); }
        }
    });
    overlay.querySelector('[data-manage-continue-editing]').focus();
}

function bindManageRelativeReturn(context)
{
    if (!context) return;
    modalBackdrop.afterClose = () =>
    {
        if (currentProjectId() !== context.projectId || !getPerson(context.personId)
            || modalBackdrop.classList.contains('open')) return;
        refreshAfterRelationshipChange(context.personId, context.sidebarContext);
        openManageRelationshipsModal(context.personId, context.sidebarContext, {
            relatedPersonId: context.relatedPersonId, focusSelection: Boolean(context.relatedPersonId)
        });
        if (!context.relatedPersonId) requestAnimationFrame(() => modalBackdrop.querySelector('[data-manage-add-relative]')?.focus());
    };
}

function openManageRelativeMenu(anchor, managerReturn)
{
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const addRelativeLabel = peopleText('relationships.addRelative', 'Add relative');
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover manage-relative-menu';
    menu.setAttribute('data-i18n-migrated', '');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', addRelativeLabel);
    menu.innerHTML = ['parent', 'partner', 'child', 'sibling'].map(type => `<button type="button" role="menuitem" data-manage-relative="${type}">${icon.people}<span>${escapeHtml(peopleText(`relationships.${type}`, capitalize(type)))}</span></button>`).join('');
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 8 < innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - menu.offsetHeight - 6)}px`;
    if (innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, addRelativeLabel);
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const type = event.target.closest('[data-manage-relative]')?.dataset.manageRelative;
        if (!type) return;
        closeMenu();
        openAddPersonModal(`Add ${type}`, '', { relativeType: type, personId: managerReturn.personId,
            connectToPersonId: managerReturn.personId, connectAfterCreate: true, connectRelationshipType: type, managerReturn });
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitem"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(); anchor.focus(); }
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
        {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
    });
    bindMenuLifecycle(anchor);
    requestAnimationFrame(() => menu.querySelector('button')?.focus());
}

function openManageRelationshipsModal(personId, sidebarContext = 'tree', returnState = {})
{
    const person = getPerson(personId);
    if (!person || person.projectId !== currentProjectId())
    {
        showToast(peopleText('common.personRecordNotFound', 'Person record not found.'));
        return;
    }

    const unnamedLabel = peopleText('directory.unnamedPerson', 'Unnamed person');
    const personDisplayLabel = peopleDisplayPersonName(person) || unnamedLabel;
    const groupTitleKey = {
        Parents: 'parents',
        Partners: 'partners',
        Children: 'children',
        Siblings: 'siblings'
    };
    const order = ['Parents', 'Partners', 'Children', 'Siblings'];
    const groups = getRelationshipGroups(personId)
        .sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title))
        .map(group => ({ ...group, items: group.items.filter(item => item.person?.projectId === person.projectId) }))
        .filter(group => group.items.length);
    const items = groups.flatMap(group => group.items);
    const keyFor = item => `${item.kind}:${item.relatedPersonId}:${item.familyId}`;
    const selected = items.find(item => keyFor(item) === returnState.selectedKey)
        || items.find(item => item.relatedPersonId === returnState.relatedPersonId) || items[0] || null;
    const selectedKey = selected ? keyFor(selected) : '';
    const editContext = selected?.kind !== 'sibling' && selected
        ? buildRelationshipEditContext({ ...selected, sidebarContext }) : null;
    const sharedParents = selected?.kind === 'sibling'
        ? getParents(selected.person.id).filter(parent => getParents(personId).some(own => own.id === parent.id))
        : [];
    const noImmediateText = peopleText('relationships.noImmediateRelationships', 'No immediate relationships recorded for this person.');
    const personList = groups.length ? groups.map(group => `<section class="manage-relationships-group">
        <h3>${escapeHtml(peopleText(`relationships.${groupTitleKey[group.title] || 'parents'}`, group.title))}<span>${group.items.length}</span></h3>
        ${group.items.map(item => {
            const itemName = peopleDisplayPersonName(item.person) || unnamedLabel;
            const itemMeta = item.kind === 'sibling'
                ? peopleText('relationships.sharedParentConnection', 'Shared parent connection')
                : translateText(item.meta || '');
            return `<button type="button" class="manage-relationships-choice ${keyFor(item) === selectedKey ? 'is-selected' : ''}" data-manage-select="${escapeHtml(keyFor(item))}" aria-current="${keyFor(item) === selectedKey ? 'true' : 'false'}">
            ${renderPersonAvatar(item.person, 'small-avatar', { element: 'span', decorative: true })}
            <span class="manage-relationships-copy"><strong data-user-content>${escapeHtml(itemName)}</strong><span>${escapeHtml(itemMeta)}</span></span>
          </button>`;
        }).join('')}
      </section>`).join('') : `<p class="panel-muted">${escapeHtml(noImmediateText)}</p>`;
    const selectedName = selected ? (peopleDisplayPersonName(selected.person) || unnamedLabel) : '';
    const selectedKindLabel = selected
        ? peopleText(`relationships.${selected.kind}`, capitalize(selected.kind))
        : '';
    const unlinkLabel = peopleText('common.unlink', 'Unlink');
    const details = selected ? `<div class="manage-relationships-detail-head">
        ${renderPersonAvatar(selected.person, 'small-avatar', { element: 'span', decorative: true })}
        <div class="manage-relationships-identity"><h3 data-user-content>${escapeHtml(selectedName)}</h3><span>${escapeHtml(selectedKindLabel)}</span></div>
        ${selected.kind === 'sibling' ? '' : `<button class="manage-relationships-unlink" type="button" data-manage-unlink aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', 'Unlink {{name}}', { name: selectedName }))}" title="${escapeHtml(unlinkLabel)}">${icon.unlink}<span>${escapeHtml(unlinkLabel)}</span></button>`}
      </div>
      ${selected.kind === 'sibling' ? `<div class="manage-relationships-sibling">
          <p>${escapeHtml(peopleText('relationships.siblingsNote', 'Siblings share at least one parent. Review a parent connection below to change this.'))}</p>
          <div class="manage-relationships-parent-actions">${sharedParents.map(parent => `<button class="button secondary" type="button" data-manage-parent-link="${escapeHtml(parent.id)}">${icon.people}<span data-user-content>${escapeHtml(peopleDisplayPersonName(parent) || unnamedLabel)}</span>${icon.chevron}</button>`).join('')}</div>
          <p class="panel-muted">${escapeHtml(peopleText('relationships.changingParentAffectsSiblings', 'Changing a parent connection may also affect other siblings.'))}</p>
        </div>` : `<div class="manage-relationships-fields form-grid">${editContext?.ok ? selected.kind === 'partner' ? renderPartnerRelationshipEditFields(editContext) : renderParentChildRelationshipEditFields(editContext) + renderTreeParentalPreferenceFields(editContext) : `<p class="panel-muted">${escapeHtml(peopleText('relationships.recordNotFound', 'Relationship record not found.'))}</p>`}</div>
        `}`
        : `<p class="panel-muted">${escapeHtml(noImmediateText)}</p>`;

    const emptyContent = `<div class="manage-relationships-empty"><h3>${escapeHtml(peopleText('relationships.noRelativesAdded', 'No relatives added yet'))}</h3><p>${escapeHtml(peopleText('relationships.addRelativeHint', 'Add a new relative or connect someone already in this project.'))}</p><div class="manage-relationships-empty-actions"><button class="button primary" type="button" data-manage-add-relative aria-haspopup="menu" aria-expanded="false">${icon.plus}<span>${escapeHtml(peopleText('relationships.addRelative', 'Add relative'))}</span></button><button class="button secondary" type="button" data-manage-connect-existing>${icon.link}<span>${escapeHtml(peopleText('relationships.connectExistingPerson', 'Connect existing person'))}</span></button></div></div>`;
    openModal(`<div class="modal manage-relationships-modal ${items.length ? '' : 'is-empty'}" data-i18n-migrated role="dialog" aria-modal="true" aria-labelledby="manageRelationshipsTitle">
        <div class="modal-header"><div><h2 id="manageRelationshipsTitle">${escapeHtml(peopleText('relationships.manageRelationships', 'Manage relationships'))}</h2><p data-user-content>${escapeHtml(personDisplayLabel)}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">${icon.close}</button></div>
        <div class="modal-body manage-relationships-body">${items.length ? `<nav class="manage-relationships-rail" aria-label="${escapeHtml(peopleText('relationships.title', 'Relationships'))}">${personList}</nav><section class="manage-relationships-detail" aria-label="${escapeHtml(peopleText('relationships.details', 'Relationship details'))}">${details}</section>` : emptyContent}</div>
        <div class="modal-footer manage-relationships-footer"><button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.done', 'Done'))}</button>${selected && selected.kind !== 'sibling' ? `<button class="button primary" type="button" data-manage-save disabled>${escapeHtml(peopleText('relationships.saveRelationship', 'Save relationship'))}</button>` : ''}</div>
      </div>`);

    const modal = modalBackdrop.querySelector('.manage-relationships-modal');
    const rail = modal.querySelector('.manage-relationships-rail');
    if (rail) rail.scrollTop = returnState.scrollTop || 0;
    const currentState = () => ({ personId, sidebarContext, selectedKey, scrollTop: rail?.scrollTop || 0 });
    const managerReturn = { personId, sidebarContext, projectId: person.projectId };
    modal.querySelector('[data-manage-add-relative]')?.addEventListener('click', event => openManageRelativeMenu(event.currentTarget, managerReturn));
    modal.querySelector('[data-manage-connect-existing]')?.addEventListener('click', () => openConnectRelativeModal(personId, { managerReturn }));
    const fields = modal.querySelector('.manage-relationships-fields');
    if (editContext?.ok && selected?.kind === 'partner') bindPartnerRelationshipEditFields(modal, editContext.family);
    const initialSnapshot = relationshipEditSnapshot(fields);
    const isDirty = () => Boolean(fields && relationshipEditSnapshot(fields) !== initialSnapshot);
    const save = modal.querySelector('[data-manage-save]');
    const updateSave = () => { if (save) save.disabled = !isDirty() || !relationshipEditFieldsValid(editContext); };
    fields?.addEventListener('input', updateSave);
    fields?.addEventListener('change', updateSave);
    const guard = action => isDirty() ? openManageRelationshipsDiscardConfirm(action) : action();
    modalBackdrop.beforeClose = () =>
    {
        if (!isDirty()) return true;
        if (document.getElementById('manageRelationshipsDiscardOverlay'))
        {
            document.querySelector('[data-manage-continue-editing]')?.click();
            return false;
        }
        openManageRelationshipsDiscardConfirm(() => closeModal({ force: true }));
        return false;
    };
    modal.querySelectorAll('[data-manage-select]').forEach(button => button.addEventListener('click', () =>
        guard(() => openManageRelationshipsModal(personId, sidebarContext, { selectedKey: button.dataset.manageSelect, scrollTop: rail.scrollTop, focusSelection: true }))));
    modal.querySelectorAll('[data-manage-parent-link]').forEach(button => button.addEventListener('click', () =>
    {
        const parent = items.find(item => item.kind === 'parent' && item.relatedPersonId === button.dataset.manageParentLink);
        if (parent) openManageRelationshipsModal(personId, sidebarContext, { selectedKey: keyFor(parent), scrollTop: rail.scrollTop, focusSelection: true });
    }));
    modal.querySelector('[data-manage-unlink]')?.addEventListener('click', () => guard(() => openUnlinkRelationshipModal({
        kind: selected.kind,
        personId,
        relatedPersonId: selected.relatedPersonId,
        familyId: selected.familyId,
        sidebarContext,
        managerReturn: currentState()
    })));
    save?.addEventListener('click', () =>
    {
        if (!relationshipEditFieldsValid(editContext) || !isDirty()) return;
        if (saveRelationshipEdit(editContext))
        {
            modalBackdrop.beforeClose = null;
            refreshAfterRelationshipChange(personId, sidebarContext);
            openManageRelationshipsModal(personId, sidebarContext, currentState());
            showToast(peopleText('relationships.relationshipUpdated', 'Relationship updated.'));
        }
    });
    if (returnState.focusSelection) requestAnimationFrame(() => modalBackdrop.querySelector(`[data-manage-select="${CSS.escape(selectedKey)}"]`)?.focus({ preventScroll: true }));
}

function renderUnlinkRelationshipChildren(context)
{
    if (context.kind !== 'partner' || !context.childrenIds.length) return '';

    const personAName = unlinkPersonName(context.personAId);
    const personBName = unlinkPersonName(context.personBId);

    return `<div class="unlink-relationship-children">
        <div class="unlink-relationship-children-title">${escapeHtml(peopleText('relationships.childrenThroughRelationship', 'Children connected through this relationship'))}</div>
        <ul class="unlink-relationship-child-list">
          ${context.childrenIds.map(childId => `<li data-user-content>${escapeHtml(unlinkPersonName(childId))}</li>`).join('')}
        </ul>

        <div class="unlink-relationship-options" role="radiogroup" aria-label="${escapeHtml(peopleText('relationships.chooseParentToKeepChildren', 'Choose parent to keep children'))}">
          <label class="unlink-relationship-option">
            <input type="radio" name="unlinkKeepChildrenWith" value="${escapeHtml(context.personAId)}">
            <span data-user-content>${escapeHtml(peopleText('relationships.keepChildrenWithPerson', 'Keep children with {{name}}', { name: personAName }))}</span>
          </label>
          <label class="unlink-relationship-option">
            <input type="radio" name="unlinkKeepChildrenWith" value="${escapeHtml(context.personBId)}">
            <span data-user-content>${escapeHtml(peopleText('relationships.keepChildrenWithPerson', 'Keep children with {{name}}', { name: personBName }))}</span>
          </label>
        </div>
      </div>`;
}

function unlinkRelationshipDescription(context)
{
    if (context.kind === 'parent')
    {
        return peopleText(
            'relationships.unlinkParentBody',
            'This will remove {{parent}} as {{child}}’s parent. Neither person will be deleted.',
            { parent: unlinkPersonName(context.parentId), child: unlinkPersonName(context.childId) }
        );
    }

    if (context.kind === 'child')
    {
        return peopleText(
            'relationships.unlinkChildBody',
            'This will remove {{child}} as {{parent}}’s child. Neither person will be deleted.',
            { child: unlinkPersonName(context.childId), parent: unlinkPersonName(context.parentId) }
        );
    }

    if (context.kind === 'partner')
    {
        const base = peopleText(
            'relationships.unlinkPartnerBody',
            'This will remove the partner relationship between {{first}} and {{second}}. Neither person will be deleted.',
            { first: unlinkPersonName(context.personAId), second: unlinkPersonName(context.personBId) }
        );

        if (context.childrenIds.length)
        {
            return `${base} ${peopleText('relationships.unlinkPartnerChildrenNote', 'Choose which parent should keep the children after unlinking.')}`;
        }

        return base;
    }

    return peopleText('relationships.unlinkDefaultBody', 'This will remove the selected relationship. No person will be deleted.');
}

function renderUnlinkRelationshipModal(context)
{
    const needsChildDecision = context.kind === 'partner' && context.childrenIds.length > 0;

    return `<div class="modal unlink-relationship-modal" data-i18n-migrated role="dialog" aria-modal="true" aria-labelledby="unlinkRelationshipTitle">
        <div class="modal-header">
          <div>
            <h2 id="unlinkRelationshipTitle">${escapeHtml(peopleText('relationships.removeConfirmTitle', 'Remove relationship?'))}</h2>
            <p>${escapeHtml(peopleText('relationships.removeConfirmBody', 'This changes the relationship only. People records will remain in the project.'))}</p>
          </div>
          <button
            class="close-button"
            type="button"
            data-close
            aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">
            ${icon.close}
          </button>
        </div>

        <div class="modal-body unlink-relationship-body">
          <div class="unlink-relationship-warning" data-user-content>
            ${escapeHtml(unlinkRelationshipDescription(context))}
          </div>

          ${renderUnlinkRelationshipChildren(context)}
        </div>

        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.cancel', 'Cancel'))}</button>
          <button class="button danger" type="button" data-confirm-unlink-relationship ${needsChildDecision ? 'disabled' : ''}>
            ${escapeHtml(peopleText('relationships.removeRelationship', 'Unlink relationship'))}
          </button>
        </div>
      </div>`;
}

function openUnlinkRelationshipModal(rawContext = {})
{
    const context = buildUnlinkRelationshipContext(rawContext);

    if (!context.ok)
    {
        showToast(context.message || peopleText('relationships.cannotUnlink', 'Relationship cannot be unlinked.'));
        return;
    }

    openModal(renderUnlinkRelationshipModal(context));
    if (rawContext.managerReturn)
    {
        context.managerReturn = rawContext.managerReturn;
        modalBackdrop.beforeClose = () =>
        {
            openManageRelationshipsModal(
                context.managerReturn.personId,
                context.managerReturn.sidebarContext,
                context.managerReturn
            );
            return false;
        };
    }
    bindUnlinkRelationshipModal(context);
}

function bindUnlinkRelationshipModal(context)
{
    const confirmButton = modalBackdrop.querySelector('[data-confirm-unlink-relationship]');
    const keepChildrenInputs = [...modalBackdrop.querySelectorAll('input[name="unlinkKeepChildrenWith"]')];

    keepChildrenInputs.forEach(input =>
    {
        input.addEventListener('change', () =>
        {
            if (confirmButton) confirmButton.disabled = false;
        });
    });

    confirmButton?.addEventListener('click', () =>
    {
        let result = null;

        if (context.managerReturn)
        {
            const latest = buildUnlinkRelationshipContext(context);
            const family = centralFamilyRecords().find(candidate => candidate.id === context.familyId);
            const childrenChanged = context.kind === 'partner'
                && JSON.stringify([...context.childrenIds].sort())
                    !== JSON.stringify([...(latest.childrenIds || [])].sort());
            if (!latest.ok || latest.familyId !== context.familyId
                || childrenChanged
                || getPerson(context.personId)?.projectId !== currentProjectId()
                || getPerson(context.relatedPersonId)?.projectId !== currentProjectId()
                || family?.projectId !== currentProjectId())
            {
                showToast(peopleText('relationships.recordNotFound', 'Relationship record not found.'));
                openManageRelationshipsModal(context.personId, context.sidebarContext, context.managerReturn);
                return;
            }
        }

        if (context.kind === 'parent' || context.kind === 'child')
        {
            result = unlinkParentChildRelationship({
                parentId: context.parentId,
                childId: context.childId,
                familyId: context.familyId
            });
        }

        if (context.kind === 'partner')
        {
            const keepChildrenWithParentId = modalBackdrop.querySelector('input[name="unlinkKeepChildrenWith"]:checked')?.value || '';

            result = unlinkPartnerRelationship({
                familyId: context.familyId,
                keepChildrenWithParentId
            });
        }

        if (!result?.ok)
        {
            showToast(result?.message || 'Relationship could not be unlinked.');
            return;
        }

        modalBackdrop.beforeClose = null;
        refreshAfterRelationshipChange(
            context.personId,
            context.sidebarContext
        );
        if (context.managerReturn)
        {
            openManageRelationshipsModal(
                context.managerReturn.personId,
                context.managerReturn.sidebarContext,
                context.managerReturn
            );
        }
    });
}

function buildRelationshipEditContext(raw = {})
{
    const kind =
        String(raw.kind || '').toLowerCase();

    const personId =
        String(raw.personId || '');

    const relatedPersonId =
        String(raw.relatedPersonId || '');

    const familyId =
        String(raw.familyId || '');

    const sidebarContext =
        raw.sidebarContext || 'tree';

    if (!personId || !relatedPersonId)
    {
        return {
            ok: false,
            message: 'Relationship information is missing.'
        };
    }

    if (kind === 'sibling')
    {
        return {
            ok: false,
            message:
            'Sibling relationships are derived from shared parents.'
        };
    }

    if (kind === 'parent')
    {
        const family =
            unlinkFindCentralFamilyForParentChild(
                relatedPersonId,
                personId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId,
            parentId: relatedPersonId,
            childId: personId
        };
    }

    if (kind === 'child')
    {
        const family =
            unlinkFindCentralFamilyForParentChild(
                personId,
                relatedPersonId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId,
            parentId: personId,
            childId: relatedPersonId
        };
    }

    if (kind === 'partner')
    {
        const family =
            unlinkFindCentralPartnerFamily(
                personId,
                relatedPersonId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId
        };
    }

    return {
        ok: false,
        message: 'Unsupported relationship type.'
    };
}

function relationshipEditPersonName(personId)
{
    return peopleDisplayPersonName(getPerson(personId))
        || peopleText('relationships.unknownPerson', 'Unknown person');
}

function treeParentalFamilyLabel(family, childId, parents)
{
    return parents.filter(Boolean).map(id => {
        const name = relationshipEditPersonName(id);
        return name + ' · ' + peopleParentChildTypeLabel(parentChildRelationshipType(family, id, childId));
    }).join(' / ');
}

function relationshipTreeParentalCandidates(projectId, childId, replacement = null)
{
    const families = centralFamilyRecords().filter(family => family.projectId === projectId && family.childIds.includes(childId))
        .map(family => family.id === replacement?.id ? replacement : family);
    return treeParentalFamilyCandidates(families, childId, family => [familyPartnerAId(family), familyPartnerBId(family)]);
}

function renderTreeParentalPreferenceFields(context)
{
    const projectId = context.family.projectId;
    const candidates = relationshipTreeParentalCandidates(projectId, context.childId);
    if (candidates.eligible.length < 2 || !candidates.eligible.some(family => family.id === context.familyId)) return '';
    const view = treeProjectViewState(projectId);
    const saved = rankTreeParentalFamily(candidates,
        candidates.forPreference(view.preferredParentalFamilies[context.childId]), view.preferAdoptiveParents);
    const selected = saved?.id === context.familyId;
    const label = treeParentalFamilyLabel(context.family, context.childId,
        [familyPartnerAId(context.family), familyPartnerBId(context.family)]);
    return `<fieldset class="manage-parental-family">
        <legend>${escapeHtml(peopleText('relationships.parentalFamily', 'Parental family'))}</legend>
        <span class="field-help" data-user-content>${escapeHtml(label)}</span>
        ${saved && !selected ? `<span class="field-help">${escapeHtml(peopleText('relationships.anotherParentalFamilyPreferred', 'Another parental family is preferred.'))}</span>` : ''}
        <label><input type="radio" name="relationshipEditParentalPreference" value="automatic" ${saved ? '' : 'checked'}> ${escapeHtml(peopleText('relationships.automatic', 'Automatic'))}</label>
        <label><input type="radio" name="relationshipEditParentalPreference" value="preferred" ${selected ? 'checked' : ''}> ${escapeHtml(peopleText('relationships.showFamilyByDefault', 'Show this family by default'))}</label>
    </fieldset>`;
}

function renderParentChildRelationshipEditFields(
    context
)
{
    const currentType = parentChildRelationshipType(
        context.family,
        context.parentId,
        context.childId
    );
    const parentName = relationshipEditPersonName(context.parentId);
    const childName = relationshipEditPersonName(context.childId);
    const description = peopleText(
        'relationships.parentChildPrompt',
        'Choose how to describe {{parent}}\'s relationship to {{child}}. They will stay connected in the Family Tree.',
        { parent: parentName, child: childName }
    );
    const fieldLabel = state.language === 'ru'
        ? peopleText('relationships.parentChildRelationshipType', 'Parent-child relationship type')
        : peopleText('relationships.relationshipType', 'Relationship type');

    return `
        <div class="field add-person-select-field">
          <label for="relationshipEditParentChildType">
            ${escapeHtml(fieldLabel)}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditParentChildType">
            ${parentChildRelationshipTypeOptions(
                currentType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>

        <div class="panel-muted" data-user-content>
          ${escapeHtml(description)}
        </div>
      `;
}

function renderPartnerRelationshipEditFields(
    context
)
{
    const family = context.family;

    const relationshipType =
        familyRelationshipType(family);

    const startEvent =
        partnerRelationshipStartEvent(
            family,
            relationshipType
        );

    const marriageType =
        startEvent.typeLabel
        || 'Civil';

    const showMarriageType =
        addPersonRelationshipShowsMarriageType(
            relationshipType
        );

    return `
        <div class="field add-person-select-field">
          <label for="relationshipEditType">
            ${escapeHtml(peopleText('relationships.relationshipType', 'Relationship type'))}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditType">
            ${addPersonRelationshipTypeOptions(
                relationshipType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>

        <div data-relationship-edit-fields>
          ${renderPartnerRelationshipDateFields({
                prefix: 'relationshipEdit',
                relationshipType,
                family
            })}
        </div>

        <div
          class="field add-person-select-field"
          data-relationship-edit-marriage-type
          ${showMarriageType ? '' : 'hidden'}>

          <label for="relationshipEditMarriageType">
            ${escapeHtml(peopleText('relationships.marriageType', 'Marriage type'))}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditMarriageType">
            ${addPersonMarriageTypeOptions(
                marriageType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>
      `;
}

function renderRelationshipEditModal(context)
{
    const personName =
        relationshipEditPersonName(context.personId);

    const relatedName =
        relationshipEditPersonName(
            context.relatedPersonId
        );

    return `
        <div
          class="modal relationship-edit-modal"
          data-i18n-migrated
          role="dialog"
          aria-modal="true"
          aria-labelledby="relationshipEditTitle">

          <div class="modal-header">
            <div>
              <h2 id="relationshipEditTitle">
                ${escapeHtml(peopleText('relationships.editRelationship', 'Edit relationship'))}
              </h2>

              <p data-user-content>
                ${escapeHtml(peopleText('relationships.personAndRelated', '{{first}} and {{second}}', { first: personName, second: relatedName }))}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(peopleText('common.close', 'Close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body form-grid">
            ${context.kind === 'partner'
                ? renderPartnerRelationshipEditFields(
                    context
                )
                : renderParentChildRelationshipEditFields(
                    context
                )}
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(peopleText('common.cancel', 'Cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-save-relationship-edit>
              ${escapeHtml(peopleText('relationships.saveRelationship', 'Save relationship'))}
            </button>
          </div>
        </div>
      `;
}

function relationshipEditSnapshot(root)
{
    if (!root) return '';
    return JSON.stringify([...root.querySelectorAll('input, select, textarea')]
        .filter(control => control.type !== 'search')
        .map(control => [control.id || control.name || '', control.value,
            control.type === 'checkbox' || control.type === 'radio' ? control.checked : null,
            control.dataset.selectedPlaceId || '']));
}

function relationshipEditFieldsValid(context)
{
    if (!context?.ok) return false;
    if (context.kind !== 'partner')
    {
        return PARENT_CHILD_RELATIONSHIP_TYPES.includes(
            modalBackdrop.querySelector('#relationshipEditParentChildType')?.value
        );
    }
    const type = modalBackdrop.querySelector('#relationshipEditType')?.value;
    if (!ADD_PERSON_RELATIONSHIP_TYPES.includes(type)) return false;
    const start = collectGenealogyDateField('relationshipEditStartDate');
    const end = partnerRelationshipDefinition(type).hasEnd
        ? collectGenealogyDateField('relationshipEditEndDate') : null;
    return Boolean(start && (!partnerRelationshipDefinition(type).hasEnd
        || (end && partnerRelationshipDateOrderIsValid(start, end))));
}

function bindPartnerRelationshipEditFields(root = modalBackdrop, family = null)
{
    bindGenealogyDateFields(root);
    bindPlaceComboboxes(root);
    bindNameAffixComboboxes(root);
    if (family && typeof bindPeopleFormRegionSessions === 'function')
    {
        bindPeopleFormRegionSessions(root, family);
    }
    const typeSelect = root.querySelector('#relationshipEditType');
    const update = () => { if (typeSelect) updatePartnerRelationshipFields(root, typeSelect.value); };
    typeSelect?.addEventListener('change', update);
    update();
}

function saveRelationshipEdit(context)
{
    const latest = buildRelationshipEditContext(context);
    const family = centralFamilyRecords().find(candidate => candidate.id === context.familyId);
    if (!latest.ok || latest.familyId !== context.familyId || family?.projectId !== currentProjectId()
        || getPerson(context.personId)?.projectId !== currentProjectId()
        || getPerson(context.relatedPersonId)?.projectId !== currentProjectId())
    {
        showToast(peopleText('relationships.recordNotFound', 'Relationship record not found.'));
        return false;
    }
    if (!relationshipEditFieldsValid(latest))
    {
        showToast(peopleText('relationships.checkBeforeSaving', 'Check the relationship details before saving.'));
        return false;
    }

    const placeCount = sampleData.places?.length || 0;
    const authoredSessions = [];
    if (latest.kind === 'partner')
    {
        const relationshipType = modalBackdrop.querySelector('#relationshipEditType').value;
        const definition = partnerRelationshipDefinition(relationshipType);
        const startPlace = typeof peopleReadPlaceInput === 'function'
            ? peopleReadPlaceInput('#relationshipEditStartPlace', modalBackdrop)
            : readPlaceInputValue('#relationshipEditStartPlace', modalBackdrop);
        const endPlace = definition.hasEnd
            ? (typeof peopleReadPlaceInput === 'function'
                ? peopleReadPlaceInput('#relationshipEditEndPlace', modalBackdrop)
                : readPlaceInputValue('#relationshipEditEndPlace', modalBackdrop))
            : { text: '', selectedPlaceId: '' };
        authoredSessions.push(startPlace?.resolved, endPlace?.resolved);
        upsertPartnerRelationshipEvents(family, {
            relationshipType,
            marriageType: addPersonRelationshipShowsMarriageType(relationshipType)
                ? modalBackdrop.querySelector('#relationshipEditMarriageType')?.value || 'Civil' : '',
            startDate: collectGenealogyDateField('relationshipEditStartDate'),
            startPlace,
            endDate: definition.hasEnd ? collectGenealogyDateField('relationshipEditEndDate') : emptyGenealogyDate('Exact date'),
            endPlace
        });
    }
    else
    {
        const type = modalBackdrop.querySelector('#relationshipEditParentChildType').value;
        if (type === 'Biological' && parentChildRelationshipType(family, latest.parentId, latest.childId) !== type
            && biologicalParentConflict(latest.parentId, latest.childId, [], '',
                parentageRoleForConnection(latest.parentId, family)))
        {
            showToast(biologicalParentageError().message);
            return false;
        }
        const preference = modalBackdrop.querySelector('input[name="relationshipEditParentalPreference"]:checked');
        const choice = preference?.value;
        const currentType = parentChildRelationshipType(family, latest.parentId, latest.childId);
        const view = ['automatic', 'preferred'].includes(choice) ? treeProjectViewState(family.projectId) : null;
        const candidates = view && relationshipTreeParentalCandidates(family.projectId, latest.childId);
        const preferred = candidates && rankTreeParentalFamily(candidates,
            candidates.forPreference(view.preferredParentalFamilies[latest.childId]), view.preferAdoptiveParents);
        const changedPreference = choice === 'automatic' ? Boolean(preferred)
            : choice === 'preferred' && preferred?.id !== family.id;
        if (changedPreference)
        {
            const replacement = currentType === type ? null : { ...family, parentChildTypes: {
                ...family.parentChildTypes, [parentChildRelationshipKey(latest.parentId, latest.childId)]: type
            } };
            const next = replacement ? relationshipTreeParentalCandidates(family.projectId, latest.childId, replacement) : candidates;
            if (choice === 'preferred' && (next.eligible.length < 2 || !next.eligible.some(candidate => candidate.id === family.id)))
            {
                showToast(peopleText('relationships.checkBeforeSaving', 'Check the relationship details before saving.'));
                return false;
            }
            const saved = new Map(Object.entries(view.preferredParentalFamilies));
            if (preference.value === 'preferred') saved.set(latest.childId, family.id);
            else saved.delete(latest.childId);
            view.preferredParentalFamilies = Object.fromEntries(saved);
            view.temporaryParentalFamilies.delete(latest.childId);
            view.parentalFamilyRevision = (view.parentalFamilyRevision || 0) + 1;
            if (currentType === type) return true;
        }
        setParentChildRelationshipType(family, latest.parentId, latest.childId, type);
    }
    family.updatedAt = new Date().toISOString();
    commitFamilyMutation(family.projectId, (sampleData.places?.length || 0) !== placeCount, [context.personId, context.relatedPersonId]);
    if (typeof commitPeopleSampleFieldAuthored === 'function')
    {
        commitPeopleSampleFieldAuthored(authoredSessions);
    }
    return true;
}

function bindRelationshipEditModal(context)
{
    if (context.kind === 'partner') bindPartnerRelationshipEditFields(modalBackdrop, context.family);

    modalBackdrop
        .querySelector(
            '[data-save-relationship-edit]'
        )
        ?.addEventListener('click', () =>
        {
            if (!saveRelationshipEdit(context)) return;
            refreshAfterRelationshipChange(
                context.personId,
                context.sidebarContext
            );

            showToast(peopleText('relationships.relationshipUpdated', 'Relationship updated.'));
        });
}

function openRelationshipEditModal(
    rawContext = {}
)
{
    const context =
        buildRelationshipEditContext(rawContext);

    if (!context.ok)
    {
        showToast(
            context.message
          || peopleText('relationships.cannotEditRelationship', 'Relationship cannot be edited.')
        );
        return;
    }

    openModal(
        renderRelationshipEditModal(context)
    );

    bindRelationshipEditModal(context);
}

