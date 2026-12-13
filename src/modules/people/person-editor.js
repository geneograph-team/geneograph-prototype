function addPersonModalSnapshot(modal)
{
    const controls = [...modal.querySelectorAll('input, select, textarea')]
        .filter(control => control.type !== 'search' && control.id !== 'addPersonCreateAnother')
        .map(control => [control.id || control.name || '', control.type, control.value,
            control.type === 'checkbox' || control.type === 'radio' ? control.checked : null]);
    const attachments = Object.fromEntries(Object.entries(addPersonAttachmentDraftState)
        .map(([key, ids]) => [key, [...ids].sort()]));
    return JSON.stringify({ controls, attachments });
}

function openAddPersonDiscardConfirm()
{
    if (document.getElementById('addPersonDiscardOverlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'addPersonDiscardOverlay';
    overlay.className = 'add-person-mini-backdrop';
    overlay.innerHTML = `<div class="add-person-mini-card" role="alertdialog" aria-modal="true" aria-labelledby="addPersonDiscardTitle">
        <div class="add-person-mini-head"><div><h3 id="addPersonDiscardTitle">${escapeHtml(peopleText('editor.discardTitle'))}</h3>
        <p>${escapeHtml(peopleText('editor.discardBody'))}</p></div></div>
        <div class="add-person-mini-footer"><button class="button secondary" type="button" data-add-person-continue-editing>${escapeHtml(peopleText('editor.continueEditing'))}</button>
        <button class="button danger" type="button" data-add-person-discard>${escapeHtml(peopleText('editor.discardChanges'))}</button></div></div>`;
    const returnFocus = document.activeElement;
    document.body.appendChild(overlay);
    overlay.querySelector('[data-add-person-continue-editing]').addEventListener('click', () =>
    {
        overlay.remove();
        returnFocus?.focus?.({ preventScroll: true });
    });
    overlay.querySelector('[data-add-person-discard]').addEventListener('click', () =>
    {
        overlay.remove();
        closeModal({ force: true });
    });
    overlay.querySelector('[data-add-person-continue-editing]').focus();
}

const ADD_PERSON_RELATIVE_TYPES = new Set(['father', 'mother', 'parent', 'son', 'daughter', 'child',
    'brother', 'sister', 'sibling', 'partner', 'spouse']);

// The modal owns its heading so every entry point (Tree, People, Connect,
// Manage relationships) shows the same localized title and subtitle.
function addPersonModalHeading(options, editPerson)
{
    if (editPerson)
        return { title: peopleText('editor.editPerson'), subtitle: peopleDisplayPersonName(editPerson) };
    const relativeType = String(options.relativeType || '').toLowerCase();
    const anchor = ADD_PERSON_RELATIVE_TYPES.has(relativeType) ? getPerson(options.personId) : null;
    if (!anchor) return { title: peopleText('editor.addPerson'), subtitle: peopleText('editor.addPersonSubtitle') };
    return {
        title: peopleText(`editor.addRelative.${relativeType}`),
        subtitle: peopleText(`editor.addRelativeSubtitle.${relativeType}`, { name: personDisplayName(anchor) })
    };
}

function openAddPersonModal(options = {})
{
    const isEditMode = options.mode === 'edit';
    const editPerson = isEditMode ? getPerson(options.personId) : null;
    initializeAddPersonAttachmentDraft(
        editPerson
    );
    if (addPersonPossibleMatchState.refreshTimer)
        clearTimeout(addPersonPossibleMatchState.refreshTimer);
    addPersonPossibleMatchState = {
        selectedPersonId: '',
        index: null,
        indexProjectId: '',
        peopleLength: -1,
        placesLength: -1,
        refreshTimer: null,
        lastHtml: ''
    };
    const editValues = editPersonFormValues(editPerson);
    const isPartnerMode = options.relativeType === 'partner';
    const showRelationshipBlock = relationshipBlockShouldShow(options, editPerson);
    const connectionIntent = addPersonCreateConnectionIntent(options);
    const initialParentFamilySelection = defaultParentFamilySelection(
        connectionIntent.anchorPersonId,
        connectionIntent.relationshipType,
        options.parentFamilyId
          || options.parentFamilySelection
          || ''
    );
    const initialParentRole = ['father', 'mother'].includes(options.relativeType) ? options.relativeType : '';
    const initialConnectionDetailType = options.connectionDetailType
        || (connectionIntent.relationshipType === 'parent'
            && recordedBiologicalParentText(connectionIntent.anchorPersonId, getGenderForRelativeType(options.relativeType), initialParentRole)
            ? 'Adoptive'
            : connectionIntent.relationshipType === 'sibling'
            && unknownSiblingParentChoice(initialParentFamilySelection)
            ? 'Unknown parentage'
            : 'Biological');

    const anchorGender = String(getPerson(connectionIntent.anchorPersonId)?.gender || '').toLowerCase();
    const relativeGender = isPartnerMode && connectionIntent.shouldConnect
        ? anchorGender === 'male' ? 'Female' : anchorGender === 'female' ? 'Male' : 'Unknown'
        : getGenderForRelativeType(options.relativeType);

    const initialGender = options.gender
        || (isEditMode ? editValues.gender
            : !connectionIntent.shouldConnect && state.activeModule === 'People' ? 'Male' : relativeGender)
        || 'Unknown';

    const statusSuggested = !isEditMode && !options.livingStatus && connectionIntent.shouldConnect
        && suggestedRelativeLivingStatus(getPerson(connectionIntent.anchorPersonId)?.birth, connectionIntent.relationshipType) === 'Deceased';
    const initialStatus = options.livingStatus
        || (isEditMode ? editValues.livingStatus : statusSuggested ? 'Deceased' : 'Living');
    const statusLabel = status => status === 'Living'
        ? peopleText('common.living')
        : status === 'Deceased'
            ? peopleText('common.deceased')
            : peopleText('common.unknown');
    const { title: modalTitle, subtitle: modalSubtitle } = addPersonModalHeading(options, editPerson);
    const formDisplayValue = (seg, fallback) => createPeopleFormFieldSession('person', editPerson, `names.${seg}`, fallback).displayedValue;
    const nameSampleAttr = seg => isEditMode && editPerson ? ` data-sample-field="names.${seg}"` : '';
    // A new child starts with the parent's surname and a new father with the child's
    // birth surname, as an editable suggestion; nothing is stored unless the person
    // is created with it.
    const surnameAnchor = !isEditMode && connectionIntent.shouldConnect
        && (connectionIntent.relationshipType === 'child' || options.relativeType === 'father')
        ? getPerson(connectionIntent.anchorPersonId) : null;
    const surnameField = options.relativeType === 'father' && cleanEditFieldValue(surnameAnchor?.names?.maiden) ? 'maiden' : 'last';
    const suggestedLastName = surnameAnchor
        ? createPeopleFormFieldSession('person', surnameAnchor, 'names.' + surnameField,
            cleanEditFieldValue(surnameAnchor.names?.[surnameField])).displayedValue
        : '';

    openModal(`<div class="modal add-person-modal" role="dialog" aria-modal="true" aria-labelledby="addPersonTitle">
        <div class="modal-header add-person-header"><div class="add-person-icon">${icon.people}</div><div><h2 id="addPersonTitle">${escapeHtml(modalTitle)}</h2><p${isEditMode ? ' data-user-content' : ''}>${escapeHtml(modalSubtitle)}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button></div>
        <div class="modal-body add-person-grid">
          <div class="form-grid">
            <section><h3 class="form-section-title">${escapeHtml(peopleText('editor.identity'))}</h3><div class="two-col-form add-person-demographics">
              <div class="field add-person-select-field">
                <label for="addPersonGender">${escapeHtml(peopleText('common.gender'))}</label>
                <select class="compact-select add-person-select" id="addPersonGender">
                  <option value="Male" ${initialGender === 'Male' ? 'selected' : ''}>${escapeHtml(peopleText('common.male'))}</option>
                  <option value="Female" ${initialGender === 'Female' ? 'selected' : ''}>${escapeHtml(peopleText('common.female'))}</option>
                  <option value="Unknown" ${initialGender === 'Unknown' ? 'selected' : ''}>${escapeHtml(peopleText('common.unknown'))}</option>
                </select>
                <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>
              <div class="field add-person-status-field"><label>${escapeHtml(peopleText('editor.livingStatus'))}</label><button class="add-person-status-button" type="button" id="addPersonStatusButton" aria-haspopup="listbox" aria-expanded="false"><span class="add-person-status-current"><span class="add-person-status-dot ${statusDotClass(initialStatus)}"></span><span id="addPersonStatusLabel">${escapeHtml(statusLabel(initialStatus))}</span></span><span class="add-person-status-chevron" aria-hidden="true">${icon.chevron}</span></button><input type="hidden" id="addPersonLivingStatus" value="${initialStatus}"><div class="add-person-status-menu" id="addPersonStatusMenu" role="listbox" hidden>${['Living','Deceased','Unknown'].map(status => `<button class="add-person-status-option ${status === initialStatus ? 'active' : ''}" type="button" role="option" aria-selected="${status === initialStatus ? 'true' : 'false'}" data-status-value="${status}"><span><span class="add-person-status-dot ${statusDotClass(status)}"></span>${escapeHtml(statusLabel(status))}</span><span data-status-check>${status === initialStatus ? icon.check : ''}</span></button>`).join('')}</div></div>
            </div><div class="two-col-form add-person-name-fields">
              <div class="field">
                <label for="addPersonFirstName">${escapeHtml(peopleText('editor.firstName'))}</label>
                <input id="addPersonFirstName"${nameSampleAttr('first')} value="${escapeHtml(formDisplayValue('first', editValues.firstName))}" placeholder="${escapeHtml(peopleText('editor.firstNamePlaceholder'))}"${options.factTarget ? '' : ' data-modal-initial-focus'}>
              </div>

              <div class="field">
                <label for="addPersonLastName">${escapeHtml(peopleText('editor.lastName'))}</label>
                <input id="addPersonLastName"${nameSampleAttr('last')} value="${escapeHtml(formDisplayValue('last', editValues.lastName) || suggestedLastName)}" placeholder="${escapeHtml(peopleText('editor.lastNamePlaceholder'))}">
              </div>

              <div class="field">
                <label for="addPersonMiddleName">${escapeHtml(peopleText('editor.middleNamePatronym'))}</label>
                <input id="addPersonMiddleName"${nameSampleAttr('middle')} value="${escapeHtml(formDisplayValue('middle', editValues.middleName))}" placeholder="${escapeHtml(peopleText('editor.middleNamePlaceholder'))}">
              </div>

              <div class="field add-person-conditional-field" id="maidenNameField">
                <label for="addPersonMaidenName">${escapeHtml(peopleText('editor.maidenName'))}</label>
                <input id="addPersonMaidenName"${nameSampleAttr('maiden')} value="${escapeHtml(formDisplayValue('maiden', editValues.maidenName))}" placeholder="${escapeHtml(peopleText('editor.maidenNamePlaceholder'))}">
              </div>
            </div></section>
          ${!isEditMode && connectionIntent.shouldConnect && connectionIntent.relationshipType === 'parent'
        ? `<div class="field add-person-select-field">
              <label for="addPersonConnectionDetailType">${escapeHtml(parentChildRelationshipTypeFieldLabel())}</label>
              <select class="compact-select add-person-select" id="addPersonConnectionDetailType">${parentChildRelationshipTypeOptions(initialConnectionDetailType)}</select>
              <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
              <span class="add-person-field-note" data-biological-parent-note data-child-id="${escapeHtml(connectionIntent.anchorPersonId)}" data-parent-role="${escapeHtml(initialParentRole)}" role="status" hidden></span>
            </div>` : ''}
          <section>
            <h3 class="form-section-title">${escapeHtml(peopleText('editor.lifeEvents'))}</h3>
            <div class="add-person-life-grid">
              <div class="add-person-life-event-block">
                ${renderGenealogyDateField('addPersonBirth', peopleText('profile.birthDate'), editPerson?.birth || emptyGenealogyDate('Exact date'), {
                    inputId: 'addPersonBirthDate',
                    typeId: 'addPersonBirthDateType',
                    placeholder: peopleText('editor.birthDatePlaceholder'),
                    defaultDateType: 'Exact date',
                    className: 'genealogy-date-inline-range'
                })}

              ${renderPlaceCombobox({
                    id: 'addPersonBirthPlace',
                    label: peopleText('common.birthPlace'),
                    value: editValues.birthPlace,
                    selectedPlaceId: editPerson?.birth?.placeId || '',
                    addressValue: editPerson?.birth?.address || '',
                    placeholder: peopleText('editor.birthPlacePlaceholder'),
                    sampleOwnerKind: 'person',
                    sampleOwner: editPerson,
                    sampleFieldPath: editPerson ? 'birth.placeText' : ''
                })}

              <div class="add-person-life-event-block add-person-death-fields" id="deathFieldsGroup">
                ${renderGenealogyDateField('addPersonDeath', peopleText('profile.deathDate'), editPerson?.death || emptyGenealogyDate('Exact date'), {
                    inputId: 'addPersonDeathDate',
                    typeId: 'addPersonDeathDateType',
                    placeholder: peopleText('editor.deathDatePlaceholder'),
                    defaultDateType: 'Exact date',
                    className: 'genealogy-date-inline-range'
                })}

                ${renderPlaceCombobox({
                    id: 'addPersonDeathPlace',
                    label: peopleText('common.deathPlace'),
                    value: editValues.deathPlace,
                    selectedPlaceId: editPerson?.death?.placeId || '',
                    addressValue: editPerson?.death?.address || '',
                    placeholder: peopleText('editor.deathPlacePlaceholder'),
                    sampleOwnerKind: 'person',
                    sampleOwner: editPerson,
                    sampleFieldPath: editPerson ? 'death.placeText' : ''
                })}
              </div>
            </div>
          </section>
          </div>
          <aside>
            ${renderAddPersonAttachmentSideCard(editPerson)}
            ${isEditMode ? '' : renderAddPersonPossibleMatchesCard(options, editPerson)}
          </aside>
          ${!isEditMode && connectionIntent.shouldConnect && ['child', 'sibling'].includes(connectionIntent.relationshipType)
        ? `<section class="add-person-family-connection" data-add-person-family-connection>
              <div class="add-person-facts-section">
                <button class="add-person-facts-header" type="button" data-add-person-family-toggle aria-expanded="false" aria-controls="addPersonFamilyBody">
                  <span class="add-person-facts-header-main"><span class="add-person-facts-chevron" aria-hidden="true">${icon.chevron}</span><span>${escapeHtml(peopleText('editor.familyConnection'))}</span></span>
                </button>
                <div class="add-person-facts-body add-person-family-body" id="addPersonFamilyBody" data-add-person-family-body hidden>
                  <div class="field add-person-select-field">
                    <label for="addPersonConnectionDetailType">${escapeHtml(parentChildRelationshipTypeFieldLabel())}</label>
                    <select class="compact-select add-person-select" id="addPersonConnectionDetailType">${parentChildRelationshipTypeOptions(initialConnectionDetailType)}</select>
                    <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
                    <span class="add-person-field-error" hidden></span>
                  </div>
                  ${renderParentFamilySelector({
                    anchorPersonId: connectionIntent.anchorPersonId,
                    relationshipType: connectionIntent.relationshipType,
                    selectedValue: initialParentFamilySelection,
                    controlId: 'addPersonParentFamily',
                    showSelectionLabel: true,
                    showHeading: false
                  })}
                </div>
              </div>
            </section>` : ''}
          ${showRelationshipBlock ? renderAddPersonRelationshipBlock(options, editPerson) : ''}
          ${renderAddPersonAdditionalFacts(editPerson)}
        </div>
        <div class="modal-footer add-person-footer">
          <div class="add-person-footer-left">
            ${!isEditMode && ['child', 'sibling'].includes(connectionIntent.relationshipType) ? `
              <label class="checkbox-row add-person-repeat">
                <input type="checkbox" id="addPersonCreateAnother">
                <span>
                  ${escapeHtml(peopleText('editor.createAndAddAnother'))}<br>
                  <span class="panel-muted">${escapeHtml(peopleText('editor.addAndReopen'))}</span>
                </span>
              </label>
            ` : ''}
          </div>

          <div class="add-person-footer-actions">
            <button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.cancel'))}</button>
            <button class="button primary" type="button" ${isEditMode ? 'data-save-edit-person' : 'data-create-person'}>
              ${escapeHtml(isEditMode ? peopleText('editor.saveChanges') : peopleText('editor.create'))}
            </button>
          </div>
        </div>
      </div>`);
    bindAddPersonModalControls(options.mode === 'edit' ? options.personId || '' : '');
    const personModal = modalBackdrop.querySelector('.add-person-modal');
    personModal.addEventListener('input', event => clearAddPersonFieldError(event.target));
    // Enter in a text field saves, as in the canvas person window. Fields with their own
    // use for Enter (dates, suggestion lists) have already handled the event.
    personModal.addEventListener('keydown', event =>
    {
        if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || !event.target.matches('input')) return;
        event.preventDefault();
        personModal.querySelector('[data-save-edit-person], [data-create-person]').click();
    });
    personModal.addEventListener('change', event =>
    {
        clearAddPersonFieldError(event.target);
        if (event.target.matches('[data-parent-family-selection]'))
            updateSiblingParentSelectionHelp(event.target);
    });
    bindAddPersonSideCards(options, editPerson);
    bindManageRelativeReturn(options.managerReturn);
    bindRepeatableFacts(modalBackdrop.querySelector('.add-person-modal'));
    if (options.factTarget)
        focusPersonFactTarget(options.factTarget);
    updateAddPersonConditionalFields();
    const addPersonModal = modalBackdrop.querySelector('.add-person-modal');
    const initialSnapshot = addPersonModalSnapshot(addPersonModal);
    modalBackdrop.beforeClose = () =>
    {
        if (!modalBackdrop.querySelector('.add-person-modal')) return true;
        if (addPersonModalSnapshot(addPersonModal) === initialSnapshot) return true;
        openAddPersonDiscardConfirm();
        return false;
    };
    if (isEditMode)
    {
        const initialRelationships = collectAddPersonRelationshipBlock().relationships || [];
        modalBackdrop.querySelector('[data-save-edit-person]')?.addEventListener('click', () =>
        {
            saveEditPersonModalValues(options.personId, initialRelationships);
        });
    }
    else
    {
        modalBackdrop.querySelector('[data-create-person]')?.addEventListener('click', event =>
        {
            const button = event.currentTarget;
            if (button.disabled) return;

            button.disabled = true;
            const result = commitAddPersonModalCreate(options);

            if (!result?.ok && modalBackdrop.contains(button))
            {
                button.disabled = false;
            }
        });
    }
}

function selectAddPersonPossibleMatch(personId, options = {}, editPerson = null)
{
    addPersonPossibleMatchState.selectedPersonId = personId || '';
    refreshAddPersonPossibleMatchesCard(options, editPerson);
    const intent = addPersonCreateConnectionIntent(options);
    if (intent.relationshipType !== 'sibling') return;
    const selectedPersonId = addPersonPossibleMatchState.selectedPersonId;
    const selector = modalBackdrop?.querySelector('[data-parent-family-selector]');
    const currentValue = selector?.querySelector('#addPersonParentFamily')?.value || '';
    const selection = defaultParentFamilySelection(intent.anchorPersonId, 'sibling',
        currentValue, selectedPersonId);
    if (selector)
        selector.outerHTML = renderParentFamilySelector({
            anchorPersonId: intent.anchorPersonId,
            relationshipType: 'sibling',
            otherPersonId: selectedPersonId,
            selectedValue: selection,
            controlId: 'addPersonParentFamily',
            showSelectionLabel: true,
            showHeading: false
        });
    const typeSelect = modalBackdrop?.querySelector('#addPersonConnectionDetailType');
    if (!typeSelect) return;
    typeSelect.innerHTML = parentChildRelationshipTypeOptions(typeSelect.value);
}

function refreshAfterPossibleMatchConnection(anchorPersonId)
{
    closeModal({ force: true });

    state.selectedPersonId = anchorPersonId || state.selectedPersonId;
    state.selectedPeopleId = anchorPersonId || state.selectedPeopleId;
    state.treeInspectorCollapsed = false;

    if (state.activeModule === 'Family Tree')
    {
        renderFamilyTreePreserveScroll();
    }
    else
    {
        render();
    }
}

function commitAddPersonPossibleMatchAction(options = {})
{
    const selectedPerson = getPerson(addPersonPossibleMatchState.selectedPersonId);

    if (!selectedPerson)
    {
        showToast(peopleText('editor.selectPossibleMatchFirst'));
        return;
    }
    if (selectedPerson.projectId !== currentProjectId() || selectedPerson.deleted
        || !findAddPersonPossibleMatches(options, null, { fresh: true })
            .some(item => item.personId === selectedPerson.id))
    {
        addPersonPossibleMatchState.selectedPersonId = '';
        refreshAddPersonPossibleMatchesCard(options);
        showToast(peopleText('editor.selectedMatchUnavailable'));
        return;
    }

    const connectionIntent = addPersonCreateConnectionIntent(options);

    if (!connectionIntent.shouldConnect)
    {
        openAddPersonPossibleMatch(selectedPerson.id);
        return;
    }

    const relationshipValues = collectAddPersonRelationshipBlock();

    if (relationshipValues.invalid)
    {
        showToast(relationshipValues.message || peopleText('editor.checkRelationshipBeforeConnecting'));
        return;
    }

    const chosenFamily = addPersonParentFamilySelection(options);
    const familySelection = connectionIntent.relationshipType === 'sibling'
        ? defaultParentFamilySelection(connectionIntent.anchorPersonId, 'sibling',
            chosenFamily, selectedPerson.id)
        : chosenFamily;
    const result = connectPeopleByRelationship({
        anchorPersonId: connectionIntent.anchorPersonId,
        relativePersonId: selectedPerson.id,
        relationshipType: connectionIntent.relationshipType,
        parentFamilySelection: familySelection,
        detailType: modalBackdrop?.querySelector('#addPersonConnectionDetailType')?.value
            || addPersonConnectionDetailType(options),
        explicitParentRole: ['father', 'mother'].includes(options.relativeType) ? options.relativeType : '',
        partnerChildrenMode:
          addPersonPartnerChildrenMode(options)
    });

    if (!result.ok)
    {
        showToast(result.message || peopleText('editor.couldNotConnectMatch'));
        return;
    }

    applyPartnerDetailsToCreatedConnection(result, relationshipValues);

    rebuildSampleEventsAndPruneSourceLinks();
    if (options.managerReturn) options.managerReturn.relatedPersonId = selectedPerson.id;
    refreshAfterPossibleMatchConnection(connectionIntent.anchorPersonId);

    showToast(connectedRelativeToast(personDisplayName(selectedPerson), connectionIntent.relationshipType));
}

function readAddPersonModalControlResult(selector)
{
    const control = typeof modalBackdrop !== 'undefined'
        ? modalBackdrop?.querySelector?.(selector)
        : null;
    if (!control)
    {
        return { value: '', changed: false, session: null };
    }
    return readPeopleFormControl(control);
}

function readAddPersonModalValue(selector)
{
    return readAddPersonModalControlResult(selector).value;
}

function updateAddPersonFactSummary()
{
    const section =
        modalBackdrop?.querySelector(
            '[data-add-person-facts]'
        );

    if (!section) return;

    const count = section.querySelectorAll('[data-add-person-fact-card]:not([data-repeat-list]), [data-repeat-entry]').length;

    const countLabel =
        section.querySelector(
            '[data-add-person-facts-count]'
        );

    if (countLabel)
    {
        countLabel.textContent =
            formatAddPersonFactSummary(count);
    }

    section.querySelectorAll('[data-fact-entry-count]').forEach(counter =>
    {
        const button = counter.closest('[data-add-person-add-fact]');
        const factId = button.dataset.addPersonAddFact;
        const tag = REPEATABLE_PERSON_FACTS[factId];
        const entries = section.querySelectorAll(`[data-repeat-list="${tag}"] [data-repeat-entry]`).length;
        counter.textContent = entries;
        button.classList.toggle('is-added', entries > 0);
        button.nextElementSibling.hidden = entries === 0;
    });
}

function collectAddPersonActiveFactIds()
{
    const section = modalBackdrop?.querySelector('[data-add-person-facts]');
    if (!section) return [];
    return Array.from(section.querySelectorAll('[data-add-person-fact-card]'))
        .map(card => card.dataset.addPersonFactCard)
        .filter(Boolean);
}

// These facts describe events that require an explicitly deceased person.
function isDeceasedOnlyPersonFact(factId)
{
    return factId === 'causeOfDeath' || factId === 'burialPlace';
}

function updateDeceasedOnlyFactButtons()
{
    const section = modalBackdrop?.querySelector('[data-add-person-facts]');
    if (!section) return;

    const isDeceased = modalBackdrop.querySelector('#addPersonLivingStatus')?.value === 'Deceased';
    const message = peopleText('editor.deceasedRequired');

    section.querySelectorAll('[data-add-person-add-fact]').forEach(button =>
    {
        const factId = button.dataset.addPersonAddFact;
        if (!isDeceasedOnlyPersonFact(factId)) return;

        const added = Boolean(section.querySelector(`[data-add-person-fact-card="${CSS.escape(factId)}"]`));
        // Use aria-disabled while unavailable so hover and keyboard focus can show the tooltip.
        button.classList.toggle('is-added', isDeceased && added);
        if (isDeceased)
        {
            button.removeAttribute('aria-disabled');
            button.removeAttribute('title');
            button.removeAttribute('aria-label');
        }
        else
        {
            button.setAttribute('aria-disabled', 'true');
            button.title = message;
            button.setAttribute('aria-label', `${button.querySelector('[data-fact-label]').textContent.trim()}. ${message}`);
        }
    });
}

function addPersonFactToModal(factId, personId = '')
{
    if (isDeceasedOnlyPersonFact(factId)
        && modalBackdrop?.querySelector('#addPersonLivingStatus')?.value !== 'Deceased') return;
    const section = modalBackdrop?.querySelector('[data-add-person-facts]');
    const target = section?.querySelector('[data-add-person-facts-added]');
    if (REPEATABLE_PERSON_FACTS[factId] && section && target)
    {
        let list = target.querySelector(`[data-repeat-list="${REPEATABLE_PERSON_FACTS[factId]}"]`);
        if (!list)
        {
            target.insertAdjacentHTML('beforeend', renderRepeatableFactList(null, REPEATABLE_PERSON_FACTS[factId]));
            list = target.lastElementChild;
        }
        const body = section.querySelector('[data-add-person-facts-body]');
        if (body) body.hidden = false;
        section.querySelector('[data-add-person-facts-toggle]')?.setAttribute('aria-expanded', 'true');
        appendRepeatableFact(list);
        return;
    }
    if (!section || !target || target.querySelector(`[data-add-person-fact-card="${CSS.escape(factId)}"]`)) return;
    const person = personId ? getPerson(personId) : null;
    target.insertAdjacentHTML('beforeend', addPersonFactCardHtml(factId, person));
    const button = section.querySelector(`[data-add-person-add-fact="${CSS.escape(factId)}"]`);
    button?.classList.add('is-added');
    const body = section.querySelector('[data-add-person-facts-body]');
    const toggle = section.querySelector('[data-add-person-facts-toggle]');
    if (body) body.hidden = false;
    if (toggle) toggle.setAttribute('aria-expanded', 'true');
    const insertedFact = target.lastElementChild || target;
    bindGenealogyDateFields(insertedFact);
    bindPlaceComboboxes(insertedFact);
    bindNameAffixComboboxes(insertedFact);
    if (person)
    {
        bindPeopleFormRegionSessions(insertedFact, person);
    }

    updateAddPersonFactSummary();
    updateDeceasedOnlyFactButtons();
    focusAddPersonFactCard(insertedFact);
}

function removeAddPersonFactCard(section, factId)
{
    section.querySelector(`[data-add-person-fact-card="${CSS.escape(factId)}"]`)?.remove();
    const button = section.querySelector(`[data-add-person-add-fact="${CSS.escape(factId)}"]`);
    button?.classList.remove('is-added');
    updateAddPersonFactSummary();
    updateDeceasedOnlyFactButtons();
}

function confirmRemoveAddPersonFact(
    factId,
    onConfirm
)
{
    const definition =
        addPersonFactDefinition(factId);

    document
        .querySelector(
            '[data-add-person-fact-confirm]'
        )
        ?.remove();

    const backdrop =
        document.createElement('div');

    backdrop.className =
        'add-person-fact-confirm-backdrop';

    backdrop.dataset.addPersonFactConfirm =
        'true';

    backdrop.innerHTML = `
        <div class="add-person-fact-confirm-card" role="dialog" aria-modal="true" aria-labelledby="removeFactTitle">
          <div class="add-person-fact-confirm-header">
            <h3 id="removeFactTitle">${escapeHtml(peopleText('facts.removeFactTitle', { fact: definition.label }))}</h3>
            <button class="close-button" type="button" data-cancel-remove-fact aria-label="${escapeHtml(peopleText('facts.cancelRemoveFact'))}">${icon.close}</button>
          </div>

          <div class="add-person-fact-confirm-body">
            ${escapeHtml(peopleText('facts.removeFactBody', { fact: definition.label.toLowerCase() }))}
          </div>

          <div class="add-person-fact-confirm-actions">
            <button class="button secondary" type="button" data-cancel-remove-fact>${escapeHtml(peopleText('common.cancel'))}</button>
            <button class="button primary" type="button" data-confirm-remove-fact>${escapeHtml(peopleText('facts.removeFact'))}</button>
          </div>
        </div>
      `;

    let backdropDismissBinding = null;

    function handleKeydown(event)
    {
        if (event.key === 'Escape')
        {
            close();
        }
    }

    function close()
    {
        backdropDismissBinding?.destroy();
        backdropDismissBinding = null;

        document.removeEventListener(
            'keydown',
            handleKeydown
        );

        backdrop.remove();
    }

    backdrop.addEventListener(
        'click',
        event =>
        {
            if (
                event.target.closest(
                    '[data-cancel-remove-fact]'
                )
            )
            {
                close();
                return;
            }

            if (
                event.target.closest(
                    '[data-confirm-remove-fact]'
                )
            )
            {
                close();
                onConfirm?.();
            }
        }
    );

    document.addEventListener(
        'keydown',
        handleKeydown
    );

    document.body.appendChild(backdrop);

    backdropDismissBinding =
        bindIntentionalBackdropDismiss(
            backdrop,
            close
        );

    backdrop
        .querySelector(
            '[data-cancel-remove-fact]'
        )
        ?.focus({
            preventScroll: true
        });
}

function scrollAddPersonSectionIntoView(section, focusTarget = null)
{
    const body = section?.closest('.modal-body');
    if (!body) return;
    requestAnimationFrame(() =>
    {
        if (!section.isConnected) return;
        const sectionTop = section.getBoundingClientRect().top - body.getBoundingClientRect().top;
        body.scrollTo({ top: body.scrollTop + sectionTop - 12 });
        focusTarget?.focus({ preventScroll: true });
    });
}

function focusAddPersonFactCard(card)
{
    const field = card.querySelector('input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)');
    if (field) scrollAddPersonSectionIntoView(card, field);
    else
    {
        card.tabIndex = -1;
        scrollAddPersonSectionIntoView(card, card);
    }
}

function bindAddPersonAdditionalFacts(personId = '')
{
    const section = modalBackdrop?.querySelector('[data-add-person-facts]');
    if (!section) return;
    const toggle = section.querySelector('[data-add-person-facts-toggle]');
    const body = section.querySelector('[data-add-person-facts-body]');
    toggle?.addEventListener('click', () =>
    {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        if (body) body.hidden = expanded;
        if (!expanded) scrollAddPersonSectionIntoView(section);
    });
    section.querySelectorAll('[data-add-person-add-fact]').forEach(button => button.addEventListener('click', () =>
    {
        if (button.getAttribute('aria-disabled') === 'true') return;
        const factId = button.dataset.addPersonAddFact;
        const card = section.querySelector(`[data-add-person-fact-card="${CSS.escape(factId)}"]`);
        const existing = REPEATABLE_PERSON_FACTS[factId] ? card?.querySelector('[data-repeat-entry]') : card;
        if (existing) focusAddPersonFactCard(existing);
        else addPersonFactToModal(factId, personId);
    }));
    section.querySelectorAll('[data-add-person-repeat-fact]').forEach(button => button.addEventListener('click', () =>
        addPersonFactToModal(button.dataset.addPersonRepeatFact, personId)));
    section.addEventListener('click', event =>
    {
        const remove = event.target.closest('[data-add-person-remove-fact]');
        if (!remove) return;
        const factId = remove.dataset.addPersonRemoveFact;
        confirmRemoveAddPersonFact(factId, () => removeAddPersonFactCard(section, factId));
    });
    updateAddPersonFactSummary();
    updateDeceasedOnlyFactButtons();
}

function collectAddPersonAdditionalFacts(personId = '')
{
    const section = modalBackdrop?.querySelector('[data-add-person-facts]');
    const authoredSessions = [];
    const facts = {
        activeFactIds: collectAddPersonActiveFactIds(),
        targetEventId: modalBackdrop.querySelector('.add-person-modal')?.dataset.targetEventId || '',
        authoredSessions
    };
    if (!section) return facts;
    facts.repeatable = collectRepeatableFacts(section);
    facts.repeatable.tags = ['EDUC', 'OCCU', 'FACT'];
    if (facts.repeatable.invalid) return facts.repeatable;
    if (facts.repeatable.authoredSessions?.length) authoredSessions.push(...facts.repeatable.authoredSessions);
    const hasFact = factId => Boolean(section.querySelector(`[data-add-person-fact-card="${CSS.escape(factId)}"]`));
    const readFactControl = selector =>
    {
        const res = readAddPersonModalControlResult(selector);
        if (res.changed && res.session) authoredSessions.push(res);
        return res.value;
    };
    if (hasFact('prefix')) facts.prefix = readFactControl('#addPersonFactPrefix');
    if (hasFact('suffix')) facts.suffix = readFactControl('#addPersonFactSuffix');
    if (hasFact('causeOfDeath')) facts.deathReason = readFactControl('#addPersonFactCauseOfDeath');
    if (hasFact('burialPlace'))
    {
        facts.burialDate = collectGenealogyDateField('addPersonBurial');
        if (!facts.burialDate) return { invalid: true, message: peopleText('facts.checkBurialDate') };
        facts.burialPlace = peopleReadPlaceInput('#addPersonFactBurialPlace', modalBackdrop);
        if (facts.burialPlace.resolved?.changed && facts.burialPlace.resolved.session)
            authoredSessions.push(facts.burialPlace.resolved);
    }
    if (hasFact('alternativeNames')) facts.alternativeNames = readFactControl('#addPersonFactAlternativeNames');
    if (hasFact('religion'))
    {
        facts.religion = readReligionField(
            modalBackdrop,
            'addPersonFactReligion'
        );
    }
    if (hasFact('baptism'))
    {
        const baptismDate = collectGenealogyDateField('addPersonFactBaptism');
        if (!baptismDate) return { invalid: true, message: peopleText('facts.checkBaptismDate') };
        const baptismPlace = peopleReadPlaceInput('#addPersonFactBaptismPlace', modalBackdrop);
        if (baptismPlace.resolved?.changed && baptismPlace.resolved.session)
            authoredSessions.push(baptismPlace.resolved);
        facts.baptism = {
            place: baptismPlace,
            date: baptismDate
        };
    }
    return facts;
}


function applyAddPersonAdditionalFacts(person, facts = {})
{
    const active = new Set(facts.activeFactIds || []);
    const targetEvent = person.events.find(event => event.id === facts.targetEventId);
    const writeEvent = (tag, values) => targetEvent && targetEvent.gedcomTag === tag
        ? Object.assign(targetEvent, values) : upsertPersonEvent(person, tag, values);

    person.names.prefix = active.has('prefix') ? (normalizeNameSegment(facts.prefix)) : '';
    person.names.suffix = active.has('suffix') ? (normalizeNameSegment(facts.suffix)) : '';
    clearNamedPersonPlaceholderRole(person);


    if (person.livingStatus === 'Deceased' && active.has('causeOfDeath'))
    {
        person.death.cause = valueOrNull(facts.deathReason) || '';
    }
    else if (person.livingStatus === 'Deceased')
    {
        person.death.cause = '';
    }

    const existingBurial = resolvePersonBurialRecord(person, facts.targetEventId);
    const isTargetedBurial = Boolean(targetEvent && targetEvent.gedcomTag === 'BURI');
    if (person.livingStatus === 'Deceased' && (!existingBurial.ambiguous || isTargetedBurial))
    {
        const clearSingleBurial = () =>
        {
            if (isTargetedBurial)
            {
                person.events = person.events.filter(event => event.id !== targetEvent.id);
                return;
            }
            if (existingBurial.eventId)
                person.events = person.events.filter(event => event.id !== existingBurial.eventId);
        };
        if (active.has('burialPlace'))
        {
            const burialPlace = resolvePlaceAssignment(facts.burialPlace, existingBurial.placeId);
            const burialDate = genealogyDateOrNull(facts.burialDate);
            const hasBurialData = Boolean(
                burialPlace.placeId
                || hasTextValue(burialPlace.placeText)
                || hasTextValue(burialPlace.address)
                || hasGenealogyDateValue(burialDate)
            );
            if (hasBurialData || existingBurial.event)
            {
                writeEvent('BURI', { date: burialDate, placeId: burialPlace.placeId, placeText: burialPlace.placeText, address: burialPlace.address });
            }
            else
            {
                clearSingleBurial();
            }
        }
        else
        {
            clearSingleBurial();
        }
    }

    person.profile.alternativeNames = active.has('alternativeNames') ? valueOrNull(facts.alternativeNames) : null;

    applyRepeatableFacts(person, facts.repeatable);

    if (active.has('religion'))
    {
        upsertPersonAttribute(
            person,
            'RELI',
            {
                value: normalizeReligionValue(
                    facts.religion
                )
            }
        );
    }
    else
    {
        removePersonAttribute(person, 'RELI');
    }

    if (active.has('baptism') && facts.baptism)
    {
        const existingBaptism = targetEvent && targetEvent.gedcomTag === 'BAPM' ? targetEvent : personEventByTag(person, 'BAPM');
        const baptismPlace = resolvePlaceAssignment(facts.baptism.place, existingBaptism?.placeId);

        writeEvent('BAPM', {
            date: genealogyDateOrNull(facts.baptism.date, 'Exact date'),
            placeText: baptismPlace.placeText,
            placeId: baptismPlace.placeId,
            address: baptismPlace.address
        });
    }
    else
    {
        if (targetEvent && targetEvent.gedcomTag === 'BAPM') person.events = person.events.filter(event => event.id !== targetEvent.id);
        else removePersonEvent(person, 'BAPM');
    }
}
function saveEditPersonModalValues(personId, initialRelationships = [])
{
    const person = getPerson(personId);

    if (!person)
    {
        closeModal();
        showToast(peopleText('common.personRecordWasNotFound'));
        return;
    }

    const genderValue = readAddPersonModalValue('#addPersonGender');
    const livingStatus = readAddPersonModalValue('#addPersonLivingStatus');
    const additionalFacts = collectAddPersonAdditionalFacts(personId);
    if (additionalFacts.invalid)
    {
        showAddPersonDateError(additionalFacts.message || peopleText('editor.checkAdditionalFactsBeforeSaving'));
        return;
    }

    const relationshipValues = collectAddPersonRelationshipBlock();
    if (relationshipValues.invalid)
    {
        showAddPersonDateError(relationshipValues.message || peopleText('editor.checkRelationshipBeforeSaving'));
        return;
    }

    const birthDate = collectGenealogyDateField('addPersonBirth');
    if (!birthDate)
    {
        showAddPersonDateError(peopleText('editor.checkBirthDate'));
        return;
    }
    const deathDate = livingStatus === 'Deceased' ? collectGenealogyDateField('addPersonDeath') : null;
    if (livingStatus === 'Deceased' && !deathDate) return showAddPersonDateError(peopleText('editor.checkDeathDate'));

    const changes = new Map();
    const placeCount = sampleData.places.length;
    const beforePersonSnapshot = JSON.stringify([
        person.names,
        person.gender,
        person.livingStatus,
        person.birth,
        person.death,
        person.attributes,
        person.events
    ]);
    const birthPlaceInput = peopleReadPlaceInput('#addPersonBirthPlace', modalBackdrop);
    const deathPlaceInput = peopleReadPlaceInput('#addPersonDeathPlace', modalBackdrop);
    const birthPlace = resolvePlaceAssignment(birthPlaceInput, person.birth?.placeId || '');
    const deathPlace = resolvePlaceAssignment(deathPlaceInput, person.death?.placeId || '');

    const readFieldResult = selector =>
    {
        const hasControl = Boolean(typeof modalBackdrop !== 'undefined' && modalBackdrop?.querySelector?.(selector));
        if (hasControl)
        {
            return readAddPersonModalControlResult(selector);
        }
        return { value: readAddPersonModalValue(selector), changed: false, session: null };
    };
    const firstRes = readFieldResult('#addPersonFirstName');
    const lastRes = readFieldResult('#addPersonLastName');
    const middleRes = readFieldResult('#addPersonMiddleName');
    const maidenRes = readFieldResult('#addPersonMaidenName');

    person.names.first = firstRes.value;
    person.names.last = lastRes.value;
    person.names.middle = middleRes.value;
    person.names.maiden = maidenRes.value;

    if ([person.names.first, person.names.middle, person.names.last].some(Boolean)
        && person.meta?.placeholderRole === 'father')
        delete person.meta.placeholderRole;

    clearNamedPersonPlaceholderRole(person);


    person.gender = genderValue === 'Male'
        ? 'male'
        : genderValue === 'Female'
            ? 'female'
            : 'unknown';

    person.livingStatus = normalizeLivingStatus(livingStatus);

    const birthRestriction = person.birth?.importedRestriction;
    const deathRestriction = person.death?.importedRestriction;
    person.birth = {
        ...birthDate,
        placeId: birthPlace.placeId,
        placeText: birthPlace.placeText,
        address: birthPlace.address
    };

    if (person.livingStatus === 'Deceased')
    {
        person.death = {
            ...deathDate,
            placeId: deathPlace.placeId,
            placeText: deathPlace.placeText,
            address: deathPlace.address,
            cause: person.death?.cause || ''
        };
    }
    else
    {
        person.death = normalizeGenealogyDateInput(person.death);
        if (person.livingStatus === 'Living') Object.assign(person.death, emptyGenealogyDate());
    }

    if (birthRestriction) person.birth.importedRestriction = birthRestriction;
    if (deathRestriction) person.death.importedRestriction = deathRestriction;

    applyAddPersonAdditionalFacts(person, additionalFacts);
    commitPeopleSampleFieldAuthored([
        firstRes,
        lastRes,
        middleRes,
        maidenRes,
        birthPlaceInput.resolved,
        deathPlaceInput.resolved,
        ...(additionalFacts.authoredSessions || [])
    ]);
    const initialById = new Map(initialRelationships.map(values => [values.relationshipId, JSON.stringify(values)]));
    const changedRelationships = relationshipValues.relationships.filter(values =>
        initialById.get(values.relationshipId) !== JSON.stringify(values));
    const applySubMutations = () =>
    {
        savePersonRelationshipBlock(personId, {
            ...relationshipValues,
            relationships: changedRelationships
        }, changes);
        applyAddPersonAttachmentDrafts(
            personId, changes
        );
    };
    withActivitySuppression(applySubMutations);

    const attachmentsOrPlacesChanged = changes.size > 0 || sampleData.places.length !== placeCount;
    const afterPersonSnapshot = JSON.stringify([
        person.names,
        person.gender,
        person.livingStatus,
        person.birth,
        person.death,
        person.attributes,
        person.events
    ]);
    if (sampleData.places.length !== placeCount) recordProjectMutation(changes, currentProjectId(), 'places');
    updatePersonTimestamp(person);
    recordProjectMutation(changes, person.projectId, 'people');
    rebuildSampleEventsAndPruneSourceLinks(changes);
    if ((afterPersonSnapshot !== beforePersonSnapshot || changedRelationships.length > 0 || attachmentsOrPlacesChanged))
    {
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
    notifyProjectInsightsDirty(person.projectId, { personIds: [person.id] });
    markPrototypeProjectsEdited(changes);

    closeModal({ force: true });
    if (state.activeModule === 'Family Tree')
    {
        renderFamilyTreePreserveScroll();
    }
    else
    {
        render();
    }
    showToast(peopleText('editor.personUpdated'));
}

function openEditPersonModal(personId)
{
    const person = getPerson(personId);

    if (!person)
    {
        showToast(peopleText('common.personRecordWasNotFound'));
        return;
    }

    openAddPersonModal({ mode: 'edit', personId });
}

function setAddPersonFamilyExpanded(expanded)
{
    const section = modalBackdrop?.querySelector('[data-add-person-family-connection]');
    const toggle = section?.querySelector('[data-add-person-family-toggle]');
    const body = section?.querySelector('[data-add-person-family-body]');
    if (!toggle || !body) return;
    toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    body.hidden = !expanded;
}

// A rejected save marks the field, gives the reason under it and moves there.
function showAddPersonFieldError(selector, message)
{
    const control = modalBackdrop?.querySelector(selector), field = control?.closest('.field');
    if (!field) return showToast(message);
    if (control.closest('[data-add-person-family-body]')) setAddPersonFamilyExpanded(true);
    let error = field.querySelector('.add-person-field-error');
    if (!error)
    {
        error = document.createElement('span');
        error.className = 'add-person-field-error';
        field.append(error);
    }
    error.textContent = message;
    error.hidden = false;
    error.setAttribute('role', 'alert');
    control.setAttribute('aria-invalid', 'true');
    field.scrollIntoView({ block: 'center' });
    control.focus({ preventScroll: true });
}

function clearAddPersonFieldError(control)
{
    if (!control.matches('[aria-invalid="true"]')) return;
    const error = control.closest('.field')?.querySelector('.add-person-field-error');
    if (!error) return;
    error.hidden = true;
    control.removeAttribute('aria-invalid');
}

// Date fields carry their own reason; the message is for a date that is not on screen.
function showAddPersonDateError(message)
{
    const body = modalBackdrop.querySelector('.genealogy-date-field.has-error')?.closest('[data-add-person-facts-body]');
    if (body?.hidden)
    {
        body.hidden = false;
        body.parentElement.querySelector('[data-add-person-facts-toggle]')?.setAttribute('aria-expanded', 'true');
    }
    if (!revealGenealogyDateError(modalBackdrop)) showToast(message);
}

function bindAddPersonFamilyConnection()
{
    const section = modalBackdrop?.querySelector('[data-add-person-family-connection]');
    if (!section) return;
    section.querySelector('[data-add-person-family-toggle]')?.addEventListener('click', event =>
    {
        setAddPersonFamilyExpanded(event.currentTarget.getAttribute('aria-expanded') !== 'true');
    });
}

function bindAddPersonModalControls(personId = '')
{
    bindGenealogyDateFields(modalBackdrop);
    bindPlaceComboboxes(modalBackdrop);
    bindNameAffixComboboxes(modalBackdrop);
    if (personId)
    {
        const targetPerson = getPerson(personId);
        if (targetPerson) bindPeopleFormRegionSessions(modalBackdrop, targetPerson);
    }

    bindAddPersonAdditionalFacts(personId);
    bindAddPersonFamilyConnection();
    bindAddPersonRelationshipBlock();
    const gender = modalBackdrop.querySelector('#addPersonGender');
    const statusButton = modalBackdrop.querySelector('#addPersonStatusButton');
    const statusMenu = modalBackdrop.querySelector('#addPersonStatusMenu');
    gender?.addEventListener('change', updateAddPersonConditionalFields);
    statusButton?.addEventListener('click', event =>
    {
        event.stopPropagation();
        const open = statusMenu?.hidden;
        if (statusMenu) statusMenu.hidden = !open;
        statusButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    statusMenu?.querySelectorAll('[data-status-value]').forEach(button => button.addEventListener('click', () =>
    {
        const status = button.dataset.statusValue;
        modalBackdrop.querySelector('#addPersonLivingStatus').value = status;
        modalBackdrop.querySelector('#addPersonStatusLabel').textContent = status === 'Living'
            ? peopleText('common.living')
            : status === 'Deceased'
                ? peopleText('common.deceased')
                : peopleText('common.unknown');
        const dot = modalBackdrop.querySelector('.add-person-status-current .add-person-status-dot');
        if (dot) dot.className = `add-person-status-dot ${statusDotClass(status)}`;
        statusMenu.hidden = true;
        statusButton.setAttribute('aria-expanded', 'false');
        statusMenu.querySelectorAll('[data-status-value]').forEach(item =>
        {
            item.classList.toggle('active', item.dataset.statusValue === status);
            item.setAttribute('aria-selected', item.dataset.statusValue === status ? 'true' : 'false');
            const check = item.querySelector('[data-status-check]');
            if (check) check.innerHTML = item.dataset.statusValue === status ? icon.check : '';
        });
        // Another status only hides the death fields, so switching back before saving
        // brings the entered date and place back.
        updateAddPersonConditionalFields();
    }));
    modalBackdrop.querySelectorAll('[data-possible-match]').forEach(button => button.addEventListener('click', () => showToast(`Possible match selected: ${button.dataset.possibleMatch}. Connect/merge flow will be added later.`)));
}

// Says above the form's buttons, before anything is filled in, that the person already
// has a biological parent of the new parent's sex.
function updateBiologicalParentNote(gender)
{
    const note = modalBackdrop.querySelector('[data-biological-parent-note]');
    if (!note) return;
    note.textContent = recordedBiologicalParentText(note.dataset.childId, gender, note.dataset.parentRole);
    note.hidden = !note.textContent;
}

function updateAddPersonConditionalFields()
{
    const gender = modalBackdrop.querySelector('#addPersonGender')?.value || 'Unknown';
    const status = modalBackdrop.querySelector('#addPersonLivingStatus')?.value || 'Living';
    const maiden = modalBackdrop.querySelector('#maidenNameField');
    const death = modalBackdrop.querySelector('#deathFieldsGroup');
    if (maiden) maiden.hidden = gender !== 'Female';
    if (death) death.hidden = status !== 'Deceased';
    updateBiologicalParentNote(gender);
    updateDeceasedOnlyFactButtons();
}

function defaultPeopleProfileDetails()
{
    return {
        prefix: '',
        suffix: '',
        maidenName: '',
        alternativeNames: '',
        birthDateType: 'Exact date',
        deathDateType: 'Exact date',
        deathReason: '',
        burialPlace: '',
        educationInstitutionName: '',
        educationInstitutionType: '',
        educationValue: '',
        educationPlace: '',
        educationNotes: '',
        educationFromDate: emptyGenealogyDate('Exact date'),
        educationToDate: emptyGenealogyDate('Exact date'),
        workCompany: '',
        workOccupation: '',
        workNotes: '',
        workFromDate: emptyGenealogyDate('Exact date'),
        workToDate: emptyGenealogyDate('Exact date'),
        religion: '',
        baptismPlace: '',
        baptismDate: emptyGenealogyDate('Exact date')
    };
}

function valueOrNull(value)
{
    const text = String(value ?? '').trim();
    return text ? text : null;
}

function genealogyDateOrNull(value, fallbackType = 'Exact date')
{
    if (!value) return null;
    const date = normalizeGenealogyDateInput(value, fallbackType);
    return formatGenealogyDateLabel(date) ? date : null;
}

function dateForForm(value, fallbackType = 'Exact date')
{
    return normalizeGenealogyDateInput(value || emptyGenealogyDate(fallbackType), fallbackType);
}

function personAttributeByTag(person, tag)
{
    return person?.attributes?.find(attribute => attribute.tag === tag) || null;
}

function upsertPersonAttribute(person, tag, values = {})
{
    let attribute = person.attributes.find(item => item.tag === tag);
    if (!attribute)
    {
        attribute = {
            id: `${tag.toLowerCase()}-${person.id}`,
            tag,
            value: '',
            type: '',
            institutionName: '',
            institutionType: '',
            date: null,
            fromDate: null,
            toDate: null,
            placeId: null,
            placeText: '',
            notes: '',
            citations: [],
            mediaIds: []
        };
        person.attributes.push(attribute);
    }
    Object.assign(attribute, values);
    return attribute;
}

function removePersonAttribute(person, tag)
{
    person.attributes = person.attributes.filter(attribute => attribute.tag !== tag);
}

function personEventByTag(person, tag)
{
    return person?.events?.find(event => event.gedcomTag === tag) || null;
}

function upsertPersonEvent(person, tag, values = {})
{
    let event = person.events.find(item => item.gedcomTag === tag);
    if (!event)
    {
        event = {
            id: `${tag.toLowerCase()}-${person.id}`,
            gedcomTag: tag,
            date: null,
            placeId: null,
            placeText: '',
            ...(tag === 'BURI' ? {} : { notes: '' }),
            citations: [],
            mediaIds: []
        };
        person.events.push(event);
    }
    Object.assign(event, values, { gedcomTag: tag });
    return event;
}

function removePersonEvent(person, tag)
{
    person.events = person.events.filter(event => event.gedcomTag !== tag);
}

function hasTextValue(value)
{
    return value !== null && value !== undefined && String(value).trim() !== '';
}

function hasGenealogyDateValue(value, fallbackType = 'Exact date')
{
    return Boolean(value && formatGenealogyDateLabel(normalizeGenealogyDateInput(value, fallbackType)));
}

function personHasReligionFact(person)
{
    const fact = personAttributeByTag(person, 'RELI');
    return Boolean(fact && hasTextValue(fact.value));
}

function personHasBaptismFact(person)
{
    const event = personEventByTag(person, 'BAPM');
    return Boolean(event && (hasTextValue(event.placeText) || hasTextValue(event.placeId) || hasGenealogyDateValue(event.date, 'Exact date')));
}

function peopleProfileDetailsFor(person)
{
    const centralPerson = getPerson(person?.id) || person;
    if (!centralPerson) return defaultPeopleProfileDetails();

    return new Proxy({}, {
        get(_target, prop)
        {
            const education = personAttributeByTag(centralPerson, 'EDUC');
            const work = personAttributeByTag(centralPerson, 'OCCU');
            const religion = personAttributeByTag(centralPerson, 'RELI');
            const baptism = personEventByTag(centralPerson, 'BAPM');
            if (prop === 'prefix') return centralPerson.names.prefix || '';
            if (prop === 'suffix') return centralPerson.names.suffix || '';
            if (prop === 'maidenName') return centralPerson.names.maiden || '';
            if (prop === 'alternativeNames') return centralPerson.profile.alternativeNames || '';
            if (prop === 'birthDateType') return centralPerson.birth?.dateType || 'Exact date';
            if (prop === 'deathDateType') return centralPerson.death?.dateType || 'Exact date';
            if (prop === 'deathReason') return centralPerson.death?.cause || '';
            if (prop === 'burialPlace')
            {
                return formatPersonBurialPlaceValue(centralPerson);
            }
            if (prop === 'educationInstitutionName') return educationInstitutionLabel(education);
            if (prop === 'educationInstitutionType') return educationInstitutionTypeLabel(education) || 'Unknown';
            if (prop === 'educationValue') return educationValueLabel(education);
            if (prop === 'educationPlace') return placeInputDisplayValue(education?.placeId, education?.placeText);
            if (prop === 'educationNotes') return education?.notes || '';
            if (prop === 'educationFromDate') return dateForForm(education?.fromDate, 'Exact date');
            if (prop === 'educationToDate') return dateForForm(education?.toDate, 'Exact date');
            if (prop === 'workCompany') return work?.company || '';
            if (prop === 'workOccupation') return work?.value || '';
            if (prop === 'workNotes') return work?.notes || '';
            if (prop === 'workFromDate') return dateForForm(work?.fromDate, 'Exact date');
            if (prop === 'workToDate') return dateForForm(work?.toDate, 'Exact date');
            if (prop === 'religion') return religion?.value || '';
            if (prop === 'baptismPlace') return placeInputDisplayValue(baptism?.placeId, baptism?.placeText);
            if (prop === 'baptismDate') return dateForForm(baptism?.date, 'Exact date');
            return undefined;
        },
        set(_target, prop, value)
        {
            if (prop === 'prefix')
            {
                centralPerson.names.prefix = normalizeNameSegment(value); clearNamedPersonPlaceholderRole(centralPerson); return true;
            }
            if (prop === 'suffix')
            {
                centralPerson.names.suffix = normalizeNameSegment(value); clearNamedPersonPlaceholderRole(centralPerson); return true;
            }

            if (prop === 'maidenName')
            {
                centralPerson.names.maiden = valueOrNull(value) || ''; return true;
            }
            if (prop === 'alternativeNames')
            {
                centralPerson.profile.alternativeNames = valueOrNull(value); return true;
            }
            if (prop === 'birthDateType')
            {
                centralPerson.birth.dateType = value || centralPerson.birth.dateType || 'Exact date'; return true;
            }
            if (prop === 'deathDateType')
            {
                centralPerson.death.dateType = value || centralPerson.death.dateType || 'Exact date'; return true;
            }
            if (prop === 'deathReason')
            {
                centralPerson.death.cause = valueOrNull(value) || ''; return true;
            }
            if (prop === 'burialPlace')
            {
                const existingBurial = resolvePersonBurialRecord(centralPerson);
                if (existingBurial.ambiguous) return true;
                const resolved = resolvePlaceAssignment(value, existingBurial.placeId);
                const hasBurialData = Boolean(
                    resolved.placeId
                    || hasTextValue(resolved.placeText)
                    || hasTextValue(resolved.address)
                    || existingBurial.hasDate
                );
                if (hasBurialData)
                {
                    upsertPersonEvent(centralPerson, 'BURI', {
                        date: existingBurial.date,
                        placeId: resolved.placeId,
                        placeText: resolved.placeText,
                        address: resolved.address
                    });
                }
                else if (existingBurial.eventId)
                {
                    const target = existingBurial.event;
                    const derivedId = `event-${existingBurial.eventId}`;
                    const projectId = centralPerson.projectId;
                    const hasEvidence = Boolean(
                        target?.importedRestriction
                        || target?.citations?.length
                        || target?.mediaIds?.length
                        || (sampleData.sourceLinks || []).some(link => link.projectId === projectId
                            && link.targetType === 'event' && link.targetId === derivedId)
                        || (sampleData.notes || []).some(note => note.projectId === projectId
                            && Array.isArray(note.linkedEventIds) && note.linkedEventIds.includes(derivedId))
                        || (sampleData.archiveFiles || []).some(file => file.projectId === projectId
                            && Array.isArray(file.linkedEventIds) && file.linkedEventIds.includes(derivedId))
                    );
                    if (hasEvidence)
                    {
                        target.placeId = null;
                        target.placeText = '';
                        target.address = '';
                    }
                    else
                    {
                        centralPerson.events = centralPerson.events.filter(event => event.id !== existingBurial.eventId);
                    }
                }
                return true;
            }
            if (prop === 'religion')
            {
                upsertPersonAttribute(
                    centralPerson,
                    'RELI',
                    {
                        value: normalizeReligionValue(value)
                    }
                );

                return true;
            }
            if (prop === 'baptismPlace')
            {
                const event = upsertPersonEvent(centralPerson, 'BAPM');
                const resolved = resolvePlaceAssignment(value, event.placeId);
                event.placeText = resolved.placeText;
                event.placeId = resolved.placeId;
                event.address = resolved.address;
                return true;
            }
            if (prop === 'baptismDate')
            {
                upsertPersonEvent(centralPerson, 'BAPM', { date: genealogyDateOrNull(value, 'Exact date') }); return true;
            }
            return true;
        }
    });
}

function profileDetailDateLabel(input, fallback = '-')
{
    return formatGenealogyDateLabel(input) || fallback;
}

