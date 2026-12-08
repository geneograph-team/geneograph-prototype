const REPEATABLE_PERSON_FACTS = Object.freeze({ education: 'EDUC', occupation: 'OCCU', customFact: 'FACT' });

function repeatableFactKind(tag)
{
    return Object.keys(REPEATABLE_PERSON_FACTS).find(kind => REPEATABLE_PERSON_FACTS[kind] === tag);
}

function repeatableFactLabel(tag)
{
    return tag === 'EDUC'
        ? peopleText('facts.education', 'Education')
        : tag === 'OCCU'
            ? peopleText('facts.occupation', 'Occupation')
            : peopleText('facts.customFact', 'Custom fact');
}

function renderRepeatableFactEntry(tag, record = null, ownerPerson = null)
{
    const prefix = createRuntimeId('fact-field');
    const value = record || {};
    const recordId = record?.id || '';
    const text = (key, label, multiline = false, placeholder = '') =>
    {
        const displayVal = typeof createPeopleFormFieldSession === 'function'
            ? createPeopleFormFieldSession('person', ownerPerson, recordId ? `attributes.${recordId}.${key}` : '', value[key] || '').displayedValue
            : (value[key] || '');
        const sampleAttr = recordId ? ` data-sample-field="attributes.${escapeHtml(recordId)}.${key}"` : '';
        return `<div class="field ${multiline ? 'full' : ''}"><label for="${prefix}-${key}">${escapeHtml(label)}</label>${multiline
            ? `<textarea id="${prefix}-${key}" data-repeat-field="${key}"${sampleAttr}>${escapeHtml(displayVal)}</textarea>`
            : `<input id="${prefix}-${key}" data-repeat-field="${key}"${sampleAttr} value="${escapeHtml(displayVal)}"${placeholder ? ` placeholder="${escapeHtml(placeholder)}"` : ''}>`}</div>`;
    };
    const date = (key, label) => renderGenealogyDateField(`${prefix}-${key}`, label, value[key] || emptyGenealogyDate('Exact date'), { className: 'genealogy-date-inline-range', defaultDateType: 'Exact date' });
    const place = renderPlaceCombobox({
        id: `${prefix}-place`,
        label: peopleText('common.place', 'Place'),
        value: editPlaceValue(value.placeId, value.placeText),
        selectedPlaceId: value.placeId || '',
        addressValue: value.address || '',
        placeholder: peopleText('facts.placeSearchPlaceholder', 'Search or type a place'),
        className: 'full',
        sampleOwnerKind: 'person',
        sampleOwner: ownerPerson,
        sampleFieldPath: recordId ? `attributes.${recordId}.placeText` : ''
    });
    const dates = `<div class="add-person-fact-date-row repeatable-fact-dates full"><div class="profile-edit-date-cell">${date('fromDate', peopleText('facts.startDate', 'Start date'))}</div><div class="profile-edit-date-cell">${date('toDate', peopleText('facts.endDate', 'End date'))}</div></div>`;
    const fields = tag === 'FACT' ? renderCustomFactFields(prefix, value, ownerPerson)
        : `${tag === 'EDUC'
            ? `${text('institutionName', peopleText('facts.institutionName', 'Institution name'), false, peopleText('facts.institutionPlaceholder', 'e.g. Pawford Grammar School'))}<div class="field"><label for="${prefix}-institutionType">${escapeHtml(peopleText('facts.institutionType', 'Institution type'))}</label><div class="common-select-shell"><select class="compact-select common-select" id="${prefix}-institutionType" data-repeat-field="institutionType">${educationInstitutionTypeOptions(value.institutionType || '')}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></div></div>${text('value', peopleText('facts.educationOrCredential', 'Education or credential'), false, peopleText('facts.credentialPlaceholder', 'e.g. Secondary education, BA, apprenticeship'))}`
            : `${text('company', peopleText('facts.companyName', 'Company name'), false, peopleText('facts.companyPlaceholder', 'e.g. Pawford School'))}${text('value', peopleText('facts.occupation', 'Occupation'), false, peopleText('facts.occupationPlaceholder', 'e.g. Teacher'))}`}
          ${tag === 'EDUC' ? dates + place : place + dates}${text('notes', peopleText('facts.notes', 'Notes'), true)}`;
    const removeLabel = peopleText('facts.removeFact', 'Remove fact');
    const title = `<div class="add-person-fact-card-title"><span class="fact-button-icon" aria-hidden="true">${addPersonFactDefinition(repeatableFactKind(tag)).icon}</span><span>${escapeHtml(repeatableFactLabel(tag))}</span></div>`;
    return `<section class="repeatable-fact-entry add-person-fact-card" data-repeat-entry data-repeat-id="${escapeHtml(record?.id || '')}" data-repeat-prefix="${prefix}" data-repeat-tag="${tag}">
        <div class="repeatable-fact-entry-head add-person-fact-card-header">
            ${title}<button type="button" class="add-person-fact-remove" data-repeat-remove aria-label="${escapeHtml(removeLabel)}" title="${escapeHtml(removeLabel)}">${icon.trash}</button>
        </div>
        <div class="add-person-fact-grid">${fields}</div>
        <p class="repeatable-fact-error" data-repeat-error hidden role="alert"></p>
    </section>`;
}

function renderRepeatableFactList(person, tag)
{
    const owner = getPerson(person?.id) || person || null;
    const records = (owner?.attributes || []).filter(record => record.tag === tag);
    return `<div class="repeatable-fact-list" data-repeat-list="${tag}" data-add-person-fact-card="${repeatableFactKind(tag)}">
        <div data-repeat-entries>${records.map(record => renderRepeatableFactEntry(tag, record, owner)).join('')}</div>
    </div>`;
}

function appendRepeatableFact(list)
{
    const entries = list.querySelector('[data-repeat-entries]');
    entries.insertAdjacentHTML('beforeend', renderRepeatableFactEntry(list.dataset.repeatList));
    const entry = entries.lastElementChild;
    bindGenealogyDateFields(entry); bindPlaceComboboxes(entry);
    updateAddPersonFactSummary();
    focusAddPersonFactCard(entry);
    return entry;
}

function bindRepeatableFacts(root)
{
    if (root.dataset.repeatableBound) return;
    root.dataset.repeatableBound = 'true';
    root.addEventListener('click', event =>
    {
        const remove = event.target.closest('[data-repeat-remove]');
        if (remove)
        {
            const entry = remove.closest('[data-repeat-entry]');
            const factId = repeatableFactKind(entry.dataset.repeatTag);
            entry.remove();
            updateAddPersonFactSummary();
            root.querySelector(`[data-add-person-add-fact="${CSS.escape(factId)}"]`)?.focus({ preventScroll: true });
        }
        const edit = event.target.closest('[data-person-attribute-edit]');
        if (edit) openTimelinePersonEditor({ kind: 'attribute', personId: edit.dataset.personId, recordId: edit.dataset.personAttributeEdit });
    });
}

function collectRepeatableFacts(root, tag)
{
    const rows = [];
    const authoredSessions = [];
    const lists = [...root.querySelectorAll('[data-repeat-list]')].filter(list => !tag || list.dataset.repeatList === tag);
    const readInput = input => (typeof readPeopleFormControl === 'function'
        ? readPeopleFormControl(input)
        : { value: String(input?.value ?? '').trim(), changed: false, session: null });
    for (const list of lists) for (const entry of list.querySelectorAll('[data-repeat-entry]'))
    {
        const prefix = entry.dataset.repeatPrefix;
        const recordTag = entry.dataset.repeatTag;
        const entryAuthored = [];
        const read = key =>
        {
            const input = entry.querySelector(`[data-repeat-field="${key}"]`);
            if (!input) return '';
            const res = readInput(input);
            if (res.changed && res.session) entryAuthored.push(res);
            return res.value;
        };
        const customRead = suffix =>
        {
            const input = entry.querySelector(`#${CSS.escape(prefix + suffix)}`);
            if (!input) return '';
            const res = readInput(input);
            if (res.changed && res.session) entryAuthored.push(res);
            return res.value;
        };
        const blankDate = id => {
            const field = entry.querySelector(`[data-genealogy-date-field="${id}"]`);
            return ![...field?.querySelectorAll('[data-genealogy-date-input],[data-genealogy-date-input-to]') || []].some(input => input.value.trim());
        };
        const date = id => blankDate(id) ? null : collectGenealogyDateField(id);
        const placeId = recordTag === 'FACT' ? `${prefix}Place` : `${prefix}-place`;
        const place = typeof peopleReadPlaceInput === 'function'
            ? peopleReadPlaceInput(`#${placeId}`, entry)
            : readPlaceInputValue(`#${placeId}`, entry);
        if (place.resolved?.changed && place.resolved.session) entryAuthored.push(place.resolved);
        const values = recordTag === 'FACT'
            ? { type: customRead('Type'), value: customRead('Value'), notes: customRead('Notes'), date: date(`${prefix}Date`), place }
            : { value: read('value'), notes: read('notes'),
                ...(recordTag === 'EDUC' ? { institutionName: read('institutionName'), institutionType: read('institutionType') } : { company: read('company') }),
                fromDate: date(`${prefix}-fromDate`), toDate: date(`${prefix}-toDate`), place };
        const textContent = [values.value, values.notes, values.company, values.institutionName, values.type, place.text, place.address].some(Boolean)
            || (values.institutionType && values.institutionType !== 'Unknown');
        const dateContent = recordTag === 'FACT' ? !blankDate(`${prefix}Date`) : !blankDate(`${prefix}-fromDate`) || !blankDate(`${prefix}-toDate`);
        if (!entry.dataset.repeatId && !textContent && !dateContent) continue;
        let error = '';
        if (recordTag === 'FACT' && !values.type) error = peopleText('facts.enterFactName', 'Enter a fact name.');
        if (recordTag === 'FACT' ? dateContent && !values.date
            : (!blankDate(`${prefix}-fromDate`) && !values.fromDate) || (!blankDate(`${prefix}-toDate`) && !values.toDate)) error = peopleText('facts.checkFactDates', 'Check the fact dates before saving.');
        if (recordTag !== 'FACT' && values.fromDate && values.toDate && genealogyDateDefinitelyAfter(values.fromDate, values.toDate)) error = peopleText('facts.endDateBeforeStart', 'The end date is earlier than the start date.');
        if (error)
        {
            const body = entry.closest('[data-add-person-facts-body]');
            if (body) { body.hidden = false; body.parentElement.querySelector('[data-add-person-facts-toggle]')?.setAttribute('aria-expanded', 'true'); }
            const message = entry.querySelector('[data-repeat-error]'); message.hidden = false; message.textContent = error;
            entry.scrollIntoView({ block: 'nearest' }); entry.querySelector('[aria-invalid="true"],input,select,textarea')?.focus({ preventScroll: true });
            return { invalid: true, message: error, entry, focusSelector: `[data-repeat-prefix="${prefix}"] input` };
        }
        authoredSessions.push(...entryAuthored);
        rows.push({ id: entry.dataset.repeatId || null, tag: recordTag, values });
    }
    return { rows, authoredSessions, tags: lists.map(list => list.dataset.repeatList), invalid: false };
}

function applyRepeatableFacts(person, draft)
{
    if (!draft || draft.invalid) return;
    const tags = new Set(draft.tags);
    const records = person.attributes || [];
    const retained = new Set(draft.rows.map(row => row.id).filter(Boolean));
    for (const row of draft.rows)
        if (row.id && !records.some(record => record.id === row.id && record.tag === row.tag)) throw new Error('Fact record is no longer available');
    person.attributes = records.filter(record => !tags.has(record.tag) || retained.has(record.id));
    draft.rows.forEach(row =>
    {
        let record = person.attributes.find(item => item.id === row.id);
        if (!record) { record = { id: createRuntimeId('person-fact'), tag: row.tag, citations: [], mediaIds: [] }; person.attributes.push(record); }
        const { place, ...values } = row.values;
        const resolved = resolvePlaceAssignment(place, record.placeId);
        Object.assign(record, values, { placeId: resolved.placeId, placeText: resolved.placeText, address: resolved.address });
    });
    if (typeof commitPeopleSampleFieldAuthored === 'function')
    {
        commitPeopleSampleFieldAuthored(draft.authoredSessions);
    }
}

let profileFactPersonId = null;
const profileFactRecordIds = new Map();

function renderRepeatableFactReadOnly(person, tag, preferredId = profileFactRecordIds.get(tag))
{
    const owner = getPerson(person?.id) || person;
    const emptyTextMap = {
        EDUC: [peopleText('facts.noEducationRecorded', 'No education recorded'), peopleText('facts.addEducation', 'Add education')],
        OCCU: [peopleText('facts.noOccupationsRecorded', 'No occupations recorded'), peopleText('facts.addOccupation', 'Add occupation')],
        FACT: [peopleText('facts.noCustomFactsRecorded', 'No custom facts recorded'), peopleText('facts.addCustomFact', 'Add custom fact')]
    };
    const records = (owner?.attributes || []).filter(record => record.tag === tag);
    if (!records.length)
    {
        profileFactRecordIds.delete(tag);
        const [heading, action] = emptyTextMap[tag] || [peopleText('profile.notRecorded', 'Not recorded'), peopleText('profile.addFact', 'Add fact')];
        const glyph = addPersonFactDefinition(repeatableFactKind(tag)).icon;
        return `<div class="profile-fact-empty" data-i18n-migrated>
            <span class="profile-fact-empty-icon" aria-hidden="true">${glyph}</span>
            <h4>${escapeHtml(heading)}</h4>
            <button class="button primary" type="button" data-profile-new-fact="${tag}">${icon.plus}${escapeHtml(action)}</button>
        </div>`;
    }
    const index = Math.max(0, records.findIndex(record => record.id === preferredId));
    const record = records[index];
    profileFactRecordIds.set(tag, record.id);
    const readSampleAttr = (key, raw) => typeof createPeopleFormFieldSession === 'function'
        ? createPeopleFormFieldSession('person', owner, record.id ? `attributes.${record.id}.${key}` : '', raw || '').displayedValue
        : (raw || '');
    const instTypeRaw = educationInstitutionTypeLabel(record);
    const instTypeDisplay = !instTypeRaw || instTypeRaw === 'Unknown'
        ? ''
        : (typeof peopleInstitutionTypeLabel === 'function' ? peopleInstitutionTypeLabel(instTypeRaw) : instTypeRaw);

    const fields = tag === 'EDUC'
        ? [
            [peopleText('facts.institutionName', 'Institution name'), readSampleAttr('institutionName', educationInstitutionLabel(record)), true],
            [peopleText('facts.institutionType', 'Institution type'), instTypeDisplay, false],
            [peopleText('facts.educationOrCredential', 'Education or credential'), readSampleAttr('value', educationValueLabel(record)), true]
        ]
        : tag === 'OCCU'
            ? [
                [peopleText('facts.occupation', 'Occupation'), readSampleAttr('value', record.value), true],
                [peopleText('facts.companyName', 'Company name'), readSampleAttr('company', record.company), true]
            ]
            : [[peopleText('facts.factDetails', 'Fact details'), readSampleAttr('value', record.value), true]];
    const placeDisplay = peopleDisplayPlaceEvent(
        'person',
        owner,
        record.id ? `attributes.${record.id}.placeText` : '',
        record.placeId,
        editPlaceValue(record.placeId, record.placeText)
    );
    fields.push([peopleText('common.place', 'Place'), placeDisplay, true], [peopleText('facts.address', 'Address'), record.address, true]);
    if (tag === 'FACT') fields.push([peopleText('facts.dateOrPeriod', 'Date or period'), formatGenealogyDateLabel(record.date), false]);
    else fields.push([peopleText('facts.startDate', 'Start date'), formatGenealogyDateLabel(record.fromDate), false], [peopleText('facts.endDate', 'End date'), formatGenealogyDateLabel(record.toDate), false]);
    fields.push([peopleText('facts.notes', 'Notes'), readSampleAttr('notes', record.notes), true, true]);

    const rawCustomTitle = tag === 'FACT' ? readSampleAttr('type', record.type) : '';
    const title = escapeHtml(tag === 'FACT' ? (rawCustomTitle || peopleText('facts.customFact', 'Custom fact')) : repeatableFactLabel(tag));
    const counter = peopleText('common.ofTotal', `${index + 1} of ${records.length}`, { current: index + 1, total: records.length });
    const navigation = records.length > 1 ? `<div class="profile-fact-navigation">
        <button type="button" class="control-icon-button" data-profile-fact-step="-1"
            data-profile-fact-id="${escapeHtml(records[index - 1]?.id || '')}" aria-label="${escapeHtml(peopleText('facts.previousFact', 'Previous fact'))}" ${index === 0 ? 'disabled' : ''}>${icon.chevron}</button>
        <span role="status">${escapeHtml(counter)}</span>
        <button type="button" class="control-icon-button" data-profile-fact-step="1"
            data-profile-fact-id="${escapeHtml(records[index + 1]?.id || '')}" aria-label="${escapeHtml(peopleText('facts.nextFact', 'Next fact'))}" ${index === records.length - 1 ? 'disabled' : ''}>${icon.chevron}</button>
    </div>` : '';
    return `<section class="profile-info-block repeatable-fact-summary" data-profile-fact-tag="${tag}" data-i18n-migrated>
        <header class="profile-fact-heading">
            <h4 ${tag === 'FACT' ? `data-user-content tabindex="0" title="${title}"` : ''}>${title}</h4>
            ${navigation}
        </header>
        ${fields.filter(([, value]) => value).map(([label, value, userContent, multiline]) => renderProfileInfoRow(label, value, {
            fullValue: true,
            userContent: Boolean(userContent),
            multiline: Boolean(multiline)
        })).join('')}
    </section>`;
}

function openTimelinePersonEditor(target)
{
    if (!target || !getPerson(target.personId)) return;
    const selectedPersonId = state.selectedPersonId, selectedPeopleId = state.selectedPeopleId;
    const scrollSelector = '.tree-inspector,.profile-compact-timeline-list,.profile-card-panel';
    const scrolls = [...document.querySelectorAll(scrollSelector)].map(element => ({ top: element.scrollTop, left: element.scrollLeft }));
    const mainScroll = { top: main.scrollTop, left: main.scrollLeft };
    const treeScroll = state.activeModule === 'Family Tree' ? captureTreeCanvasScroll() : null;
    openAddPersonModal('Edit person', formatPersonFullName(getPerson(target.personId)), { mode: 'edit', personId: target.personId, factTarget: target });
    modalBackdrop.afterClose = () =>
    {
        state.selectedPersonId = selectedPersonId; state.selectedPeopleId = selectedPeopleId;
        if (treeScroll) restoreTreeCanvasScroll(treeScroll);
        requestAnimationFrame(() =>
        {
            main.scrollTop = mainScroll.top; main.scrollLeft = mainScroll.left;
            document.querySelectorAll(scrollSelector).forEach((element, index) =>
            { const saved = scrolls[index]; if (saved) { element.scrollTop = saved.top; element.scrollLeft = saved.left; } });
            if (target.timelineEventId) document.querySelector(`[data-timeline-edit-fact="${CSS.escape(target.timelineEventId)}"]`)?.focus({ preventScroll: true });
        });
    };
}

function focusPersonFactTarget(target)
{
    if (!target) return;
    let field;
    if (target.kind === 'attribute' || target.kind === 'newAttribute' || target.kind === 'additionalFacts')
    {
        const record = getPerson(target.personId)?.attributes?.find(record => record.id === target.recordId);
        const tag = record?.tag || target.tag;
        const section = modalBackdrop.querySelector('[data-add-person-facts]');
        if (!section) return;
        const toggle = section.querySelector('[data-add-person-facts-toggle]');
        toggle?.setAttribute('aria-expanded', 'true');
        const body = section.querySelector('[data-add-person-facts-body]'); if (body) body.hidden = false;
        if (target.kind === 'additionalFacts') field = toggle;
        else if (target.kind === 'newAttribute')
        {
            const kind = repeatableFactKind(tag);
            const list = section.querySelector(`[data-repeat-list="${tag}"]`);
            if (!list) addPersonFactToModal(kind, target.personId);
            else appendRepeatableFact(list);
            return;
        }
        else field = modalBackdrop.querySelector(`[data-repeat-id="${CSS.escape(target.recordId)}"] input`);
    }
    else if (target.kind === 'relationship') field = modalBackdrop.querySelector(`[data-relationship-id="${CSS.escape(target.recordId)}"] select`);
    else if (target.kind === 'birth' || target.kind === 'death') field = modalBackdrop.querySelector(`[data-genealogy-date-field="addPerson${target.kind === 'birth' ? 'Birth' : 'Death'}"] [data-genealogy-date-input]`);
    else if (target.kind === 'event')
    {
        addPersonFactToModal(target.tag === 'BURI' ? 'burialPlace' : 'baptism', target.personId);
        const record = getPerson(target.personId).events.find(event => event.id === target.recordId);
        if (record)
        {
            modalBackdrop.querySelector('.add-person-modal').dataset.targetEventId = record.id;
            const dateId = target.tag === 'BURI' ? 'addPersonBurial' : 'addPersonFactBaptism';
            applyGenealogyDateToField(dateId, record.date || emptyGenealogyDate('Exact date'), { silent: true });
            const place = modalBackdrop.querySelector(target.tag === 'BURI' ? '#addPersonFactBurialPlace' : '#addPersonFactBaptismPlace');
            if (place)
            {
                place.dataset.placeId = record.placeId || '';
                place.dataset.sourceValue = editPlaceValue(record.placeId, record.placeText);
                place.value = localizedDataFieldValue(place.dataset.sourceValue);
                const address = place.closest('[data-place-combobox]')?.querySelector('[data-place-address]');
                if (address) { address.dataset.sourceValue = record.address || ''; address.value = localizedDataFieldValue(record.address || ''); }
            }
            field = modalBackdrop.querySelector(`[data-genealogy-date-field="${dateId}"] [data-genealogy-date-input]`);
        }
    }
    if (field) scrollAddPersonSectionIntoView(field.closest('[data-repeat-entry], [data-add-person-fact-card]') || field, field);
}
