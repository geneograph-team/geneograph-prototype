// Relationship editing: vocabularies, the add-person relationship block, managed partner events and person creation.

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
    return key ? peopleText(`relationships.parentChildTypes.${key}`, { defaultValue: value }) : value;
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
    return key ? peopleText(`relationships.types.${key}`, { defaultValue: value }) : value;
}

function partnerMarriageTypeLabel(value)
{
    const key = PARTNER_MARRIAGE_TYPE_KEYS[value];
    return key ? peopleText(`relationships.marriageTypes.${key}`, { defaultValue: value }) : value;
}

function partnerRelationshipDateLabel(label)
{
    const key = PARTNER_DATE_LABEL_KEYS[label];
    return key ? peopleText(`relationships.dateLabels.${key}`, { defaultValue: label }) : label;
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
    const startPlace = placeInputDisplayValue(startEvent?.placeId, startEvent?.placeText);
    const endPlace = placeInputDisplayValue(endEvent?.placeId, endEvent?.placeText);

    return `<div class="partner-relationship-start" data-partner-relationship-start>
        ${renderGenealogyDateField(`${prefix}StartDate`, partnerRelationshipDateLabel(definition.startLabel), startEvent?.date || emptyGenealogyDate('Exact date'), {
            inputId: `${prefix}StartDateInput`, typeId: `${prefix}StartDateType`, placeholder: peopleText('facts.datePlaceholder'), defaultDateType: 'Exact date', className: 'full genealogy-date-inline-range'
        })}
        ${renderPlaceCombobox({
            id: `${prefix}StartPlace`,
            label: partnerRelationshipDateLabel(definition.startPlaceLabel),
            value: startPlace,
            selectedPlaceId: startEvent?.placeId || '',
            addressValue: startEvent?.address || '',
            placeholder: peopleText('editor.deathPlacePlaceholder'),
            className: 'full',
            inputAttrs: 'data-partner-relationship-start-place',
            sampleOwnerKind: 'family',
            sampleOwner: family,
            sampleFieldPath: family && startEvent?.id ? `events.${startEvent.id}.placeText` : ''
        })}
      </div>
      <div class="partner-relationship-end" data-partner-relationship-end ${definition.hasEnd ? '' : 'hidden'}>
        ${renderGenealogyDateField(`${prefix}EndDate`, partnerRelationshipDateLabel(definition.endLabel || 'To'), endEvent?.date || emptyGenealogyDate('Exact date'), {
            inputId: `${prefix}EndDateInput`, typeId: `${prefix}EndDateType`, placeholder: peopleText('relationships.marriageDatePlaceholder'), defaultDateType: 'Exact date', className: 'full genealogy-date-inline-range'
        })}
        ${renderPlaceCombobox({
            id: `${prefix}EndPlace`,
            label: partnerRelationshipDateLabel(definition.endPlaceLabel || 'To place'),
            value: endPlace,
            selectedPlaceId: endEvent?.placeId || '',
            addressValue: endEvent?.address || '',
            placeholder: peopleText('editor.birthPlacePlaceholder'),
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
            ? peopleText('relationships.selectedPerson')
            : peopleText('relationships.unknownPerson'));
    const fieldPrefix = `addPersonRelationship${index}`;
    const startEvent = partnerRelationshipStartEvent(relationship, relationshipType);
    const marriageType = startEvent?.typeLabel || 'Civil';
    const showMarriageType = addPersonRelationshipShowsMarriageType(relationshipType);
    const showPartnerUnlinkToast = Boolean(mode === 'edit' && relationship?.id && personId && partner?.id);

    return `<div class="add-person-relationship-card" data-add-person-relationship-card data-relationship-id="${escapeHtml(relationship?.id || '')}" data-partner-id="${escapeHtml(partner?.id || '')}" data-relationship-index="${index}">
        <div class="add-person-relationship-grid">
          <div class="field add-person-select-field add-person-relationship-type-field">
            <label for="${fieldPrefix}Type">${escapeHtml(peopleText('relationships.relationshipType'))}</label>
            <select class="compact-select add-person-select" id="${fieldPrefix}Type" data-add-person-relationship-type>
              ${addPersonRelationshipTypeOptions(relationshipType)}
            </select>
            <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
          </div>

          <div class="field add-person-relationship-partner-field">
            <label>${escapeHtml(peopleText('common.person'))}</label>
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
                  aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', { name: partnerName }))}"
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
            <label for="${fieldPrefix}MarriageType">${escapeHtml(peopleText('relationships.marriageType'))}</label>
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
              <span>${escapeHtml(peopleText('relationships.relationship'))}</span>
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
        if (familyId)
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
                        showToast(peopleText('relationships.missingInfo'));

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
                message: peopleText('relationships.checkRelationshipDates')
            };
        }

        if (definition.hasEnd && !partnerRelationshipDateOrderIsValid(startDate, endDate))
        {
            return {
                invalid: true,
                message: peopleText('relationships.endDateAfterStart')
            };
        }

        const startPlace = peopleReadPlaceInput('[data-partner-relationship-start-place]', card);
        const endPlace = definition.hasEnd
            ? (peopleReadPlaceInput('[data-partner-relationship-end-place]', card))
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
        commitPeopleSampleFieldAuthored([values.startPlace?.resolved, values.endPlace?.resolved]);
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
    // A blank name stays blank; views show unknownPersonName in the current language.
    const firstName = readAddPersonModalValue('#addPersonFirstName');
    const lastName = readAddPersonModalValue('#addPersonLastName');
    const middleName = readAddPersonModalValue('#addPersonMiddleName');
    const maidenName = readAddPersonModalValue('#addPersonMaidenName');
    const id = createPersonIdFromName( firstName, lastName);
    const genderValue = readAddPersonModalValue('#addPersonGender');
    const livingStatus = normalizeLivingStatus(readAddPersonModalValue('#addPersonLivingStatus'));
    const birthDate = dates.birth;
    const deathDate = livingStatus === 'Deceased' ? dates.death : emptyGenealogyDate('Exact date');
    const birthPlaceInput = peopleReadPlaceInput('#addPersonBirthPlace', modalBackdrop);
    const deathPlaceInput = livingStatus === 'Deceased'
        ? peopleReadPlaceInput('#addPersonDeathPlace', modalBackdrop)
        : null;
    const birthPlace = resolvePlaceAssignment(birthPlaceInput, '');
    const deathPlace = deathPlaceInput
        ? resolvePlaceAssignment(deathPlaceInput, '')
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
