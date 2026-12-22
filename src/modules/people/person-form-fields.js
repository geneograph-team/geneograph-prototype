function cleanEditFieldValue(value)
{
    const text = String(value || '').trim();

    if (!text) return '';
    if (text === '-' || text === '—') return '';
    if (text.toLowerCase() === 'unknown') return '';

    return text;
}

// An editor field shows what is recorded, so saving keeps it. A recorded "Unknown" or "-" is a
// value, unlike the display placeholders cleanEditFieldValue hides.
function editFieldRecordedValue(value)
{
    return String(value ?? '').trim();
}

// Identity and life events of the tree and canvas person windows. nameAttrs(segment) and
// place(vital) supply what differs; afterIdentity goes between the two sections.
function renderPersonBasicFields({ gender, status, names, birth, death, place, nameAttrs = () => '',
    focusName = true, afterIdentity = '' })
{
    const nameField = (segment, id, label, placeholder, { attrs = '', fieldAttrs = 'class="field"' } = {}) => `<div ${fieldAttrs}>
                <label for="${id}">${escapeHtml(peopleText(label))}</label>
                <input id="${id}"${nameAttrs(segment)} value="${escapeHtml(names[segment])}" placeholder="${escapeHtml(peopleText(placeholder))}"${attrs}>
              </div>`;
    const vitalFields = (vital, id, value) => `${renderGenealogyDateField(id, peopleText(`profile.${vital}Date`), value, {
        inputId: id + 'Date',
        typeId: id + 'DateType',
        placeholder: peopleText(`editor.${vital}DatePlaceholder`),
        defaultDateType: 'Exact date',
        className: 'genealogy-date-inline-range'
    })}
              ${renderPlaceCombobox({
                    id: id + 'Place',
                    label: peopleText(`common.${vital}Place`),
                    placeholder: peopleText(`editor.${vital}PlacePlaceholder`),
                    ...place(vital)
                })}`;

    return `<section><h3 class="form-section-title">${escapeHtml(peopleText('editor.identity'))}</h3><div class="two-col-form add-person-demographics">
              <div class="field add-person-select-field">
                <label for="addPersonGender">${escapeHtml(peopleText('common.gender'))}</label>
                <select class="compact-select add-person-select" id="addPersonGender">
                  ${['Male', 'Female', 'Unknown'].map(value => `<option value="${value}" ${gender === value ? 'selected' : ''}>${escapeHtml(peopleText('common.' + value.toLowerCase()))}</option>`).join('')}
                </select>
                <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>
              <div class="field add-person-status-field"><label>${escapeHtml(peopleText('editor.livingStatus'))}</label><button class="add-person-status-button" type="button" id="addPersonStatusButton" aria-haspopup="listbox" aria-expanded="false"><span class="add-person-status-current"><span class="add-person-status-dot ${statusDotClass(status)}"></span><span id="addPersonStatusLabel">${escapeHtml(peopleLivingStatusLabel(status, gender.toLowerCase()))}</span></span><span class="add-person-status-chevron" aria-hidden="true">${icon.chevron}</span></button><input type="hidden" id="addPersonLivingStatus" value="${escapeHtml(status)}"><div class="add-person-status-menu" id="addPersonStatusMenu" role="listbox" hidden>${['Living', 'Deceased', 'Unknown'].map(value => `<button class="add-person-status-option ${value === status ? 'active' : ''}" type="button" role="option" aria-selected="${value === status ? 'true' : 'false'}" data-status-value="${value}"><span><span class="add-person-status-dot ${statusDotClass(value)}"></span><span data-status-text>${escapeHtml(peopleLivingStatusLabel(value, gender.toLowerCase()))}</span></span><span data-status-check>${value === status ? icon.check : ''}</span></button>`).join('')}</div></div>
            </div><div class="two-col-form add-person-name-fields">
              ${nameField('first', 'addPersonFirstName', 'editor.firstName', 'editor.firstNamePlaceholder', { attrs: focusName ? ' data-modal-initial-focus' : '' })}
              ${nameField('middle', 'addPersonMiddleName', 'editor.middleNamePatronym', 'editor.middleNamePlaceholder')}
              ${nameField('last', 'addPersonLastName', 'editor.lastName', 'editor.lastNamePlaceholder')}
              ${nameField('maiden', 'addPersonMaidenName', 'editor.maidenName', 'editor.maidenNamePlaceholder',
                  { fieldAttrs: 'class="field add-person-conditional-field" data-add-person-maiden-name' })}
            </div></section>
          ${afterIdentity}
          <section>
            <h3 class="form-section-title">${escapeHtml(peopleText('editor.lifeEvents'))}</h3>
            <div class="add-person-life-grid">
              <div class="add-person-life-event-block">
                ${vitalFields('birth', 'addPersonBirth', birth)}
                <div class="add-person-life-event-block add-person-death-fields" data-add-person-death-fields>
                  ${vitalFields('death', 'addPersonDeath', death)}
                </div>
              </div>
            </div>
          </section>`;
}

function renderPersonCreateAnother()
{
    return `<label class="checkbox-row add-person-repeat">
                <input type="checkbox" id="addPersonCreateAnother">
                <span>
                  ${escapeHtml(peopleText('editor.createAndAddAnother'))}<br>
                  <span class="panel-muted">${escapeHtml(peopleText('editor.addAndReopen'))}</span>
                </span>
              </label>`;
}

const RELIGION_VALUES = Object.freeze([
    'Unknown',
    'Orthodox',
    'Catholic',
    'Jewish',
    'Muslim',
    'Other'
]);

const DEFAULT_RELIGION = 'Unknown';

function normalizeReligionValue(value)
{
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
    )
    {
        return DEFAULT_RELIGION;
    }

    const text = String(value).trim();

    if (
        !text
        || text === '-'
        || text === '—'
    )
    {
        return DEFAULT_RELIGION;
    }

    const canonicalValue = RELIGION_VALUES.find(
        option =>
            option.toLowerCase() === text.toLowerCase()
    );

    /*
      * Preserve imported or legacy values that are not yet
      * part of the predefined option list.
      */
    return canonicalValue || text;
}

function religionFieldOptions(selectedValue)
{
    const selected =
        normalizeReligionValue(selectedValue);

    return RELIGION_VALUES.includes(selected)
        ? [...RELIGION_VALUES]
        : [selected, ...RELIGION_VALUES];
}

const peopleLocalizedControlSessions = new WeakMap();

// Editor session for one People field. The rendered value is the canonical value,
// or its sample translation when it is an unchanged built-in sample field; an
// unchanged save then restores the canonical value (resolveLocalizedFieldSession).
function createPeopleFormFieldSession(kind, record, fieldPath, rawValue = '')
{
    const originalValue = String(rawValue ?? '');
    const displayedValue = record && fieldPath && originalValue
        ? localizedBuiltInSampleField(kind, record, fieldPath, { projectId: record.projectId, currentValue: originalValue })
        : originalValue;
    return {
        kind,
        record: record || null,
        fieldName: fieldPath || '',
        originalValue,
        displayedValue,
        isLocalizedSample: displayedValue !== originalValue
    };
}

function bindPeopleFormControlSession(control, kind, record, fieldPath, rawValue = '')
{
    if (!control) return null;
    const session = createPeopleFormFieldSession(kind, record, fieldPath, rawValue);
    peopleLocalizedControlSessions.set(control, session);
    return session;
}

// Reads a People form control. A bound sample-field session restores the canonical
// value on an unchanged save; otherwise the entered text is authored as typed.
function readPeopleFormControl(control, clean = value => String(value ?? '').trim())
{
    if (!control) return { value: '', changed: false, session: null };
    const session = peopleLocalizedControlSessions.get(control) || null;
    if (session) return { ...resolveLocalizedFieldSession(control.value, session, { clean }), session };
    return { value: clean(control.value ?? ''), changed: true, session: null };
}

function commitPeopleSampleFieldAuthored(resolvedList)
{
    if (typeof markBuiltInSampleFieldAuthored !== 'function' || !Array.isArray(resolvedList)) return;
    for (const item of resolvedList)
    {
        if (item?.changed && item.session?.kind && item.session.kind !== 'place'
            && item.session?.record && item.session?.fieldName)
        {
            markBuiltInSampleFieldAuthored(item.session.record, item.session.fieldName);
        }
    }
}

// Controls render the displayed text, so a session starts from the stored value;
// the control value is only used for a field the record does not hold yet.
function peopleStoredControlValue(record, kind, fieldPath, control)
{
    const stored = readSampleRecordField(record, fieldPath, kind);
    return stored === '' || stored == null ? control.value : String(stored);
}

function bindPeopleFormRegionSessions(root, person)
{
    if (!root || !person) return;
    root.querySelectorAll('[data-sample-field]').forEach(control =>
    {
        const fieldPath = control.dataset.sampleField;
        const kind = control.dataset.sampleKind || 'person';
        if (fieldPath)
        {
            bindPeopleFormControlSession(control, kind, person, fieldPath, peopleStoredControlValue(person, kind, fieldPath, control));
        }
    });
    root.querySelectorAll('[data-place-input]').forEach(input =>
    {
        const placeId = input.dataset.placeId || '';
        const place = placeId ? getPlace(placeId) : null;
        if (place)
        {
            bindPeopleFormControlSession(input, 'place', place, 'name', place.name || input.value);
            return;
        }
        const fieldPath = input.dataset.sampleField;
        if (fieldPath)
        {
            const kind = input.dataset.sampleKind || 'person';
            bindPeopleFormControlSession(input, kind, person, fieldPath, peopleStoredControlValue(person, kind, fieldPath, input));
        }
    });
}

function peopleReadPlaceInput(selector, root = document)
{
    const input = root?.querySelector(selector);
    const resolved = readPeopleFormControl(input, value => String(value ?? '').trim());
    const addressInput = input?.closest('[data-place-combobox]')?.querySelector('[data-place-address]');
    let coordinates = null;
    try { coordinates = JSON.parse(input?.dataset.placeCoordinates || 'null'); } catch (_) {}
    return {
        text: resolved.value,
        resolved,
        selectedPlaceId: input?.dataset.placeId || '',
        coordinates,
        projectId: input?.dataset.placeProjectId || currentProjectId(),
        address: String(addressInput?.value ?? '').trim()
    };
}

function renderReligionField({
    id,
    value = DEFAULT_RELIGION,
    className = '',
    label = ''
} = {})
{
    if (!id) return '';

    const selected = normalizeReligionValue(value);
    const options = religionFieldOptions(selected);
    const fieldLabel = label || peopleText('facts.religion');

    const fieldClass = [
        'field',
        className
    ].filter(Boolean).join(' ');

    return `
        <div class="${escapeHtml(fieldClass)}">
          <label for="${escapeHtml(id)}">
            ${escapeHtml(fieldLabel)}
          </label>

          <div class="common-select-shell">
            <select
              class="compact-select common-select"
              id="${escapeHtml(id)}">

              ${options.map(option =>
              {
                  const optionLabel = RELIGION_VALUES.includes(option)
                      ? peopleText(`facts.religions.${option.toLowerCase()}`, { defaultValue: option })
                      : option;
                  return `
                <option
                  value="${escapeHtml(option)}"
                  ${option === selected ? 'selected' : ''}>
                  ${escapeHtml(optionLabel)}
                </option>
              `;
              }).join('')}
            </select>

            <span
              class="common-select-chevron"
              aria-hidden="true">
              ${icon.chevron}
            </span>
          </div>
        </div>
      `;
}

function readReligionField(
    root,
    fieldId
)
{
    if (!root || !fieldId)
    {
        return DEFAULT_RELIGION;
    }

    const field = root.querySelector(
        `#${CSS.escape(fieldId)}`
    );

    return normalizeReligionValue(field?.value);
}

function genderLabelFromPerson(person)
{
    const gender = String(person?.gender || '').toLowerCase();

    if (gender === 'male') return 'Male';
    if (gender === 'female') return 'Female';

    return 'Unknown';
}

function editDateValue(event)
{
    return formatGenealogyDateLabel(event);
}

function formatPersonBurialPlaceValue(person)
{
    const burial = resolvePersonBurialRecord(person);
    if (!burial.ambiguous) return placeInputDisplayValue(burial.placeId, burial.placeText);
    return [...new Set((burial.displayPlaces || [])
        .map(item => placeInputDisplayValue(item.placeId, item.placeText))
        .filter(Boolean))].join('; ');
}

function editPersonFormValues(person)
{
    const burial = resolvePersonBurialRecord(person);
    return {
        firstName: cleanEditFieldValue(person?.names?.first),
        lastName: cleanEditFieldValue(person?.names?.last),
        middleName: cleanEditFieldValue(person?.names?.middle),
        maidenName: cleanEditFieldValue(person?.names?.maiden),

        gender: genderLabelFromPerson(person),
        livingStatus: normalizeLivingStatus(person?.livingStatus),

        birthDate: editDateValue(person?.birth),
        birthPlace: placeInputDisplayValue(person?.birth?.placeId, person?.birth?.placeText),

        deathDate: editDateValue(person?.death),
        deathPlace: placeInputDisplayValue(person?.death?.placeId, person?.death?.placeText),
        deathReason: editFieldRecordedValue(person?.death?.cause),
        burialPlace: burial.ambiguous ? '' : placeInputDisplayValue(burial.placeId, burial.placeText)
    };
}

function renderPlaceCombobox({
    id,
    label,
    value = '',
    selectedPlaceId = '',
    addressValue = '',
    showAddress = true,
    placeholder = 'Search or type a place',
    className = '',
    inputAttrs = '',
    createOptionLabel = 'Create place from entered text',
    sampleOwnerKind = '',
    sampleOwner = null,
    sampleFieldPath = ''
} = {})
{
    const listId =
        `${id}PlaceList`;

    const addressFieldsId =
        `${id}AddressFields`;

    const hasAddress =
        Boolean(
            String(addressValue || '').trim()
        );

    const addressAction =
        hasAddress
            ? peopleText('facts.removeAddress')
            : peopleText('facts.addAddress');

    const resolvedCreateLabel = createOptionLabel === 'Create place from entered text'
        ? peopleText('facts.createPlaceFromText')
        : createOptionLabel;

    const resolvedPlaceholder = placeholder === 'Search or type a place'
        ? peopleText('facts.placeSearchPlaceholder')
        : placeholder;

    const selectedPlace = selectedPlaceId ? getPlace(selectedPlaceId) : null;
    const placeSession = selectedPlace
        ? createPeopleFormFieldSession('place', selectedPlace, 'name', value || selectedPlace.name || '')
        : (sampleOwner && sampleFieldPath
            ? createPeopleFormFieldSession(sampleOwnerKind || 'person', sampleOwner, sampleFieldPath, value)
            : null);
    const renderedValue = placeSession ? placeSession.displayedValue : String(value ?? '');
    const sampleAttrs = sampleOwner && sampleFieldPath
        ? ` data-sample-kind="${escapeHtml(sampleOwnerKind || 'person')}" data-sample-field="${escapeHtml(sampleFieldPath)}"`
        : '';

    return `<div class="field place-combobox-field ${escapeHtml(className)}" data-place-combobox data-place-create-label="${escapeHtml(resolvedCreateLabel)}">
        <label for="${escapeHtml(id)}">${escapeHtml(label)}</label>

        <div class="place-combobox-shell">
          <input
            id="${escapeHtml(id)}"
            value="${escapeHtml(renderedValue)}"
            placeholder="${escapeHtml(resolvedPlaceholder)}"
            autocomplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="false"
            aria-controls="${escapeHtml(listId)}"
            data-place-input
            data-place-id="${escapeHtml(selectedPlaceId || '')}"${sampleAttrs}
            ${inputAttrs}>

          <div
            class="place-combobox-list"
            id="${escapeHtml(listId)}"
            role="listbox"
            hidden>
          </div>
        </div>

        ${showAddress ? `
          <div
            class="place-address-disclosure ${hasAddress ? 'has-address' : ''}"
            data-place-address-disclosure>

            <button
              class="place-address-toggle ${hasAddress ? 'is-remove' : ''}"
              type="button"
              data-place-address-toggle
              aria-expanded="${hasAddress ? 'true' : 'false'}"
              aria-controls="${escapeHtml(addressFieldsId)}">

              <span data-place-address-toggle-label>
                ${escapeHtml(addressAction)}
              </span>
            </button>

            <div
              class="place-address-fields"
              id="${escapeHtml(addressFieldsId)}"
              data-place-address-fields
              ${hasAddress ? '' : 'hidden'}>

              <label for="${escapeHtml(id)}Address">
                ${escapeHtml(peopleText('facts.address'))}
              </label>

              <input
                id="${escapeHtml(id)}Address"
                data-place-address
                value="${escapeHtml(addressValue)}"
                placeholder="${escapeHtml(peopleText('facts.placeDetailPlaceholder'))}">
            </div>
          </div>
        ` : ''}
      </div>`;
}

function peopleInstitutionTypeLabel(value)
{
    const keyMap = {
        Unknown: 'unknown',
        School: 'school',
        University: 'university',
        College: 'college',
        Seminary: 'seminary',
        Apprenticeship: 'apprenticeship',
        'Private tutoring': 'privateTutoring',
        'Military academy': 'militaryAcademy',
        'Religious instruction': 'religiousInstruction',
        'Home education': 'homeEducation',
        Other: 'other'
    };
    const key = keyMap[value];
    return key ? peopleText(`facts.institutionTypes.${key}`, { defaultValue: value }) : value;
}

function educationInstitutionTypeOptions(selected = '')
{
    const options = [
        'Unknown',
        'School',
        'University',
        'College',
        'Seminary',
        'Apprenticeship',
        'Private tutoring',
        'Military academy',
        'Religious instruction',
        'Home education',
        'Other'
    ];

    const current = String(selected || '').trim();
    if (current && !options.includes(current)) options.push(current);

    return `<option value="" disabled ${current ? '' : 'selected'}>${escapeHtml(peopleText('facts.selectInstitutionType'))}</option>`
        + options
            .map(value => `<option value="${escapeHtml(value)}" ${value === current ? 'selected' : ''}>${escapeHtml(peopleInstitutionTypeLabel(value))}</option>`)
            .join('');
}

function educationValueLabel(attribute)
{
    const value = cleanEditFieldValue(attribute?.value);
    return value && value !== 'Education' ? value : '';
}

function educationInstitutionLabel(attribute)
{
    return cleanEditFieldValue(attribute?.institutionName);
}

function educationInstitutionTypeLabel(attribute)
{
    return cleanEditFieldValue(attribute?.institutionType);
}

function educationPrimaryLabel(attribute)
{
    return educationInstitutionLabel(attribute)
        || educationValueLabel(attribute)
        || 'Education';
}

function educationTimelineDescription(attribute)
{
    const primary = educationPrimaryLabel(attribute);
    const credential = educationValueLabel(attribute);

    if (credential && credential !== primary)
    {
        return `${primary} - ${credential}`;
    }

    return primary;
}

function renderCustomFactFields(
    idPrefix,
    fact = null,
    ownerPerson = null
)
{
    const factId = fact?.id || '';
    const type = createPeopleFormFieldSession(
        'person', ownerPerson, factId ? `attributes.${factId}.type` : '', cleanEditFieldValue(fact?.type)
    ).displayedValue;

    const value = createPeopleFormFieldSession(
        'person', ownerPerson, factId ? `attributes.${factId}.value` : '', cleanEditFieldValue(fact?.value)
    ).displayedValue;

    const notes = createPeopleFormFieldSession(
        'person', ownerPerson, factId ? `attributes.${factId}.notes` : '', cleanEditFieldValue(fact?.notes)
    ).displayedValue;

    const date =
        fact?.date
          || emptyGenealogyDate('Exact date');

    const sampleAttr = prop => factId ? ` data-sample-field="attributes.${escapeHtml(factId)}.${prop}"` : '';

    return `
        <div
          class="field full custom-fact-field"
          data-custom-fact-field="type">

          <label for="${escapeHtml(idPrefix)}Type">
            ${escapeHtml(peopleText('facts.factName'))} <span class="custom-fact-required" aria-hidden="true">*</span>
          </label>

          <input
            id="${escapeHtml(idPrefix)}Type"
            value="${escapeHtml(type)}"${sampleAttr('type')}
            placeholder="${escapeHtml(peopleText('facts.customFactPlaceholder'))}"
            aria-required="true"
            aria-describedby="
              ${escapeHtml(idPrefix)}TypeHelp
              ${escapeHtml(idPrefix)}TypeError
            ">

          <div
            class="custom-fact-help"
            id="${escapeHtml(idPrefix)}TypeHelp">
            ${escapeHtml(peopleText('facts.factRequiredHelp'))}
          </div>

          <div
            class="custom-fact-error"
            id="${escapeHtml(idPrefix)}TypeError"
            aria-live="polite">
          </div>
        </div>

        <div
          class="field full custom-fact-field"
          data-custom-fact-field="content">

          <label for="${escapeHtml(idPrefix)}Value">
            ${escapeHtml(peopleText('facts.factDetails'))}
          </label>

          <input
            id="${escapeHtml(idPrefix)}Value"
            value="${escapeHtml(value)}"${sampleAttr('value')}
            placeholder="${escapeHtml(peopleText('facts.additionalFactPlaceholder'))}"
            aria-describedby="${escapeHtml(idPrefix)}ContentError">

          <div
            class="custom-fact-error"
            id="${escapeHtml(idPrefix)}ContentError"
            aria-live="polite">
          </div>
        </div>

        ${renderGenealogyDateField(
            `${idPrefix}Date`,
            peopleText('facts.dateOrPeriod'),
            date,
            {
                inputId: `${idPrefix}DateInput`,
                typeId: `${idPrefix}DateType`,
                defaultDateType: 'Exact date',
                placeholder: peopleText('facts.datePlaceholder'),
                className:
              'full genealogy-date-inline-range'
            }
        )}

        ${renderPlaceCombobox({
            id: `${idPrefix}Place`,
            label: peopleText('common.place'),
            value: placeInputDisplayValue(
                fact?.placeId,
                fact?.placeText
            ),
            selectedPlaceId:
            fact?.placeId || '',
            addressValue: fact?.address || '',
            placeholder: peopleText('facts.placeSearchPlaceholder'),
            className: 'full',
            sampleOwnerKind: 'person',
            sampleOwner: ownerPerson,
            sampleFieldPath: factId ? `attributes.${factId}.placeText` : ''
        })}

        <div class="field full">
          <label for="${escapeHtml(idPrefix)}Notes">
            ${escapeHtml(peopleText('facts.notes'))}
          </label>

          <textarea
            id="${escapeHtml(idPrefix)}Notes"${sampleAttr('notes')}
            placeholder="${escapeHtml(peopleText('facts.researchContext'))}">${escapeHtml(notes)}</textarea>
        </div>`;
}

function addPersonFactDefinitions()
{
    return [
        { id: 'prefix', label: peopleText('facts.prefix'), icon: icon.info || icon.plus },
        { id: 'suffix', label: peopleText('facts.suffix'), icon: icon.info || icon.plus },
        { id: 'causeOfDeath', label: peopleText('facts.causeOfDeath'), icon: icon.death || icon.plus },
        { id: 'burialPlace', label: peopleText('facts.burialPlace'), icon: icon.mapPin || icon.plus },
        { id: 'education', label: peopleText('facts.education'), icon: icon.education || icon.plus },
        { id: 'occupation', label: peopleText('facts.occupation'), icon: icon.work || icon.placeholder || icon.plus },
        { id: 'religion', label: peopleText('facts.religion'), icon: icon.religion || icon.plus },
        { id: 'baptism', label: peopleText('facts.baptism'), icon: icon.baptism || icon.plus },
        { id: 'customFact', label: peopleText('facts.customFact'), icon: icon.info || icon.plus },
        { id: 'alternativeNames', label: peopleText('facts.alternativeNames'), icon: icon.people || icon.plus }
    ];
}

function addPersonAddedFactsFromPerson(person)
{
    if (!person) return [];
    const details = peopleProfileDetailsFor({ id: person.id });
    const facts = [];
    if (editFieldRecordedValue(person.names?.prefix || details.prefix)) facts.push('prefix');
    if (editFieldRecordedValue(person.names?.suffix || details.suffix)) facts.push('suffix');
    if (editFieldRecordedValue(person.death?.cause)) facts.push('causeOfDeath');
    const existingBurial = resolvePersonBurialRecord(person);
    if (existingBurial.hasData && !existingBurial.ambiguous) facts.push('burialPlace');
    if (editFieldRecordedValue(person.profile?.alternativeNames || details.alternativeNames)) facts.push('alternativeNames');
    if (person.attributes.some(record => record.tag === 'EDUC')) facts.push('education');
    if (person.attributes.some(record => record.tag === 'OCCU')) facts.push('occupation');
    if (personHasReligionFact(person)) facts.push('religion');
    if (personHasBaptismFact(person)) facts.push('baptism');
    if (personAttributeByTag(person, 'FACT'))
    {
        facts.push('customFact');
    }

    const allowed = new Set(addPersonFactDefinitions().map(fact => fact.id));
    return [...new Set(facts)].filter(factId => allowed.has(factId));
}

function addPersonFactDefinition(factId)
{
    return addPersonFactDefinitions().find(fact => fact.id === factId) || addPersonFactDefinitions()[0];
}

function addPersonFactCardHtml(factId, person = null)
{
    if (REPEATABLE_PERSON_FACTS[factId]) return renderRepeatableFactList(person, REPEATABLE_PERSON_FACTS[factId]);
    const definition = addPersonFactDefinition(factId) || {
        id: factId,
        label: peopleText('facts.additionalFact'),
        icon: icon.info
    };
    const centralPerson = person;
    const details = centralPerson ? peopleProfileDetailsFor({ id: centralPerson.id }) : defaultPeopleProfileDetails();
    const death = centralPerson?.death || {};
    const baptism = centralPerson ? personEventByTag(centralPerson, 'BAPM') : null;
    const prefixValue = editFieldRecordedValue(centralPerson?.names?.prefix || details.prefix);
    const suffixValue = editFieldRecordedValue(centralPerson?.names?.suffix || details.suffix);
    const removeLabel = peopleText('facts.removeFact');
    const header = `<div class="add-person-fact-card-header"><div class="add-person-fact-card-title"><span class="fact-button-icon" aria-hidden="true">${definition.icon}</span><span>${escapeHtml(definition.label)}</span></div><button class="add-person-fact-remove" type="button" data-add-person-remove-fact="${escapeHtml(factId)}" aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(removeLabel)}">${icon.trash}</button></div>`;
    const fieldWrap = content => `<div class="add-person-fact-card" data-add-person-fact-card="${escapeHtml(factId)}">${header}<div class="add-person-fact-grid">${content}</div></div>`;
    if (factId === 'prefix')
    {
        const prefixDisplay = createPeopleFormFieldSession('person', centralPerson, 'names.prefix', prefixValue).displayedValue;
        return fieldWrap(renderNameAffixCombobox({
            id: 'addPersonFactPrefix',
            label: peopleText('facts.prefix'),
            value: prefixValue,
            displayValue: prefixDisplay,
            kind: 'prefix',
            className: 'full',
            inputAttrs: centralPerson ? 'data-sample-field="names.prefix"' : ''
        }));
    }
    if (factId === 'suffix')
    {
        const suffixDisplay = createPeopleFormFieldSession('person', centralPerson, 'names.suffix', suffixValue).displayedValue;
        return fieldWrap(renderNameAffixCombobox({
            id: 'addPersonFactSuffix',
            label: peopleText('facts.suffix'),
            value: suffixValue,
            displayValue: suffixDisplay,
            kind: 'suffix',
            className: 'full',
            inputAttrs: centralPerson ? 'data-sample-field="names.suffix"' : ''
        }));
    }
    if (factId === 'causeOfDeath')
    {
        const causeDisplay = createPeopleFormFieldSession('person', centralPerson, 'death.cause', editFieldRecordedValue(death.cause)).displayedValue;
        return fieldWrap(`<div class="field full"><label for="addPersonFactCauseOfDeath">${escapeHtml(peopleText('facts.causeOfDeath'))}</label><input id="addPersonFactCauseOfDeath"${centralPerson ? ' data-sample-field="death.cause"' : ''} value="${escapeHtml(causeDisplay)}" placeholder="${escapeHtml(peopleText('facts.causeOrReason'))}"></div>`);
    }
    if (factId === 'burialPlace')
    {
        const burial = resolvePersonBurialRecord(centralPerson);
        return fieldWrap(renderGenealogyDateField('addPersonBurial', peopleText('facts.burialDate'), burial.date, { className: 'full genealogy-date-inline-range' }) + renderPlaceCombobox({
            id: 'addPersonFactBurialPlace',
            label: peopleText('facts.burialPlace'),
            value: placeInputDisplayValue(burial.placeId, burial.placeText),
            selectedPlaceId: burial.placeId || '',
            addressValue: burial.address || '',
            placeholder: peopleText('facts.baptismPlacePlaceholder'),
            className: 'full',
            sampleOwnerKind: 'person',
            sampleOwner: centralPerson,
            sampleFieldPath: burial.eventId ? `events.${burial.eventId}.placeText` : ''
        }));
    }
    if (factId === 'religion')
    {
        return fieldWrap(
            renderReligionField({
                id: 'addPersonFactReligion',
                value: details.religion,
                className: 'full'
            })
        );
    }
    if (factId === 'baptism')
    {
        return fieldWrap(`${renderGenealogyDateField('addPersonFactBaptism', peopleText('facts.baptismDate'), details.baptismDate, {
            inputId: 'addPersonFactBaptismDate',
            typeId: 'addPersonFactBaptismDateType',
            className: 'full genealogy-date-inline-range',
            defaultDateType: 'Exact date',
            placeholder: peopleText('facts.datePlaceholder')
        })}
          ${renderPlaceCombobox({
            id: 'addPersonFactBaptismPlace',
            label: peopleText('facts.baptismPlace'),
            value: placeInputDisplayValue(baptism?.placeId, baptism?.placeText || details.baptismPlace),
            selectedPlaceId: baptism?.placeId || '',
            addressValue: baptism?.address || '',
            placeholder: peopleText('facts.placeSearchPlaceholder'),
            className: 'full',
            sampleOwnerKind: 'person',
            sampleOwner: centralPerson,
            sampleFieldPath: baptism?.id ? `events.${baptism.id}.placeText` : ''
        })}`);
    }
    const altDisplay = createPeopleFormFieldSession('person', centralPerson, 'profile.alternativeNames', details.alternativeNames || '').displayedValue;
    return fieldWrap(`<div class="field full"><label for="addPersonFactAlternativeNames">${escapeHtml(peopleText('facts.alternativeNames'))}</label><input id="addPersonFactAlternativeNames"${centralPerson ? ' data-sample-field="profile.alternativeNames"' : ''} value="${escapeHtml(altDisplay)}" placeholder="${escapeHtml(peopleText('facts.nicknameHint'))}"></div>`);
}

function formatAddPersonFactSummary(count)
{
    const numericCount = Number(count);

    const normalizedCount =
        Number.isFinite(numericCount)
            ? Math.max(0, Math.trunc(numericCount))
            : 0;

    return normalizedCount
        ? peopleText('facts.addedCount', { count: normalizedCount })
        : peopleText('facts.optional');
}

function renderAddPersonAdditionalFacts(person = null)
{
    const activeFacts = addPersonAddedFactsFromPerson(person);
    const expanded = activeFacts.length > 0;
    const definitions = addPersonFactDefinitions();
    const repeatableActions = {
        education: peopleText('facts.addEducation'),
        occupation: peopleText('facts.addOccupation'),
        customFact: peopleText('facts.addCustomFact')
    };
    const countFor = factId => person?.attributes?.filter(record => record.tag === REPEATABLE_PERSON_FACTS[factId]).length || 0;
    const addedCount = activeFacts.reduce((total, factId) => total + (REPEATABLE_PERSON_FACTS[factId] ? countFor(factId) : 1), 0);
    return `<section class="add-person-additional-section">
        <div class="add-person-facts-section" data-add-person-facts>
          <button class="add-person-facts-header" type="button" data-add-person-facts-toggle aria-expanded="${expanded ? 'true' : 'false'}">
            <span class="add-person-facts-header-main"><span class="add-person-facts-chevron" aria-hidden="true">${icon.chevron}</span><span>${escapeHtml(peopleText('facts.additionalFacts'))}</span></span>
            <span class="add-person-facts-meta" data-add-person-facts-count>${escapeHtml(formatAddPersonFactSummary(addedCount))}</span>
          </button>
          <div class="add-person-facts-body" data-add-person-facts-body ${expanded ? '' : 'hidden'}>
            <div class="fact-buttons" data-add-person-fact-buttons>
              ${definitions.map(fact => {
                const repeatable = Boolean(REPEATABLE_PERSON_FACTS[fact.id]);
                const count = repeatable ? countFor(fact.id) : 0;
                const added = activeFacts.includes(fact.id);
                const id = escapeHtml(fact.id);
                const button = `<button class="fact-button${added ? ' is-added' : ''}" type="button" data-add-person-add-fact="${id}">
                    <span class="fact-button-icon" aria-hidden="true">${fact.icon}</span>
                    <span data-fact-label>${escapeHtml(fact.label)}</span>
                    ${repeatable ? `<span class="fact-button-count" data-fact-entry-count>${count}</span>` : ''}
                </button>`;
                if (!repeatable) return button;
                const action = escapeHtml(repeatableActions[fact.id]);
                return `<div class="fact-button-repeatable">${button}
                    <button class="fact-button fact-button-plus" type="button" data-add-person-repeat-fact="${id}" aria-label="${action}" title="${action}" ${count ? '' : 'hidden'}>${icon.plus}</button>
                </div>`;
              }).join('')}
            </div>
            <div class="add-person-facts-added" data-add-person-facts-added>${activeFacts.map(factId => addPersonFactCardHtml(factId, person)).join('')}</div>
          </div>
        </div>
      </section>`;
}


