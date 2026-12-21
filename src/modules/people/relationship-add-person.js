// Add person: connection intent, identity checks, attachment drafts and the create commit.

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

// The relationship type to save: the picked one, or the default for these two people.
// parentageUnknown tells that a new parent link could not default to biological.
function addPersonConnectionDetail(options, connection)
{
    const detailType = addPersonConnectionDetailType(options);
    if (connection.relationshipType === 'partner'
        || modalBackdrop.querySelector('#addPersonConnectionDetailType')?.dataset.chosen
        || connection.relationshipType === 'sibling' && unknownSiblingParentChoice(connection.parentFamilySelection))
        return { detailType, parentageUnknown: false };
    const defaultType = defaultParentageType(connection);
    return { detailType: defaultType, parentageUnknown: defaultType !== 'Biological' };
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
        ? peopleText(match[0], { defaultValue: match[1] })
        : peopleText('relationships.createdAndConnectedFallback');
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
        message: peopleText('editor.identifyingFactRequired')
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

// Records a person just created from the Add person fields: new places, rebuilt events, the
// first person of a project as its default, activity and the saved-edits marker. The Add
// person window and the media viewer both create people this way.
function recordAddedPerson(newPerson, changes, { placesBefore, peopleBefore })
{
    if (sampleData.places.length !== placesBefore) recordProjectMutation(changes, newPerson.projectId, 'places');
    rebuildSampleEventsAndPruneSourceLinks(changes);

    if (peopleBefore === 0)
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

    recordProjectActivity({
        projectId: newPerson.projectId,
        category: 'person',
        action: 'added',
        module: 'People',
        targetId: newPerson.id,
        targetType: 'person',
    });
    notifyProjectInsightsDirty(newPerson.projectId, { personIds: [newPerson.id] });
    markPrototypeProjectsEdited(changes);
}

function commitAddPersonModalCreate(options = {})
{
    const createAnother = modalBackdrop.querySelector('#addPersonCreateAnother')?.checked;
    const additionalFacts = collectAddPersonAdditionalFacts('');

    if (additionalFacts.invalid)
    {
        showAddPersonDateError(additionalFacts.message || peopleText('relationships.checkAdditionalFactsBeforeCreating'));
        return null;
    }

    const identityValidation = validateAddPersonCreateIdentity(options, additionalFacts);

    if (!identityValidation.ok)
    {
        showAddPersonFieldError('#addPersonFirstName', identityValidation.message);
        return null;
    }

    const birthDate = collectGenealogyDateField('addPersonBirth');
    if (!birthDate)
    {
        showAddPersonDateError(peopleText('editor.checkBirthDate'));
        return null;
    }

    const livingStatus = readAddPersonModalValue('#addPersonLivingStatus');
    const deathDate = livingStatus === 'Deceased'
        ? collectGenealogyDateField('addPersonDeath') : emptyGenealogyDate('Exact date');
    if (!deathDate)
    {
        showAddPersonDateError(peopleText('editor.checkDeathDate'));
        return null;
    }

    const relationshipValues = collectAddPersonRelationshipBlock();

    if (relationshipValues.invalid)
    {
        showAddPersonDateError(relationshipValues.message || peopleText('relationships.checkRelationshipBeforeCreating'));
        return null;
    }

    const connectionIntent = addPersonCreateConnectionIntent(options);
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
            showAddPersonFieldError('#addPersonParentFamily', familySelectionValidation.message);
            return null;
        }
    }

    const projectPeopleBeforeCreate = getPeople(currentProjectId()).length;
    const placesBeforeCreate = sampleData.places.length;
    // A refused connection or a failed step leaves the project as it was (#1039).
    const restoreRecords = peopleSaveCheckpoint(connectionIntent.anchorPersonId || '', currentProjectId());
    const changes = new Map();
    let newPerson = null;
    let connectionResult = null;
    let parentageUnknown = false;
    try
    {
        newPerson = createPersonFromAddPersonModal(options, additionalFacts, {
            birth: birthDate,
            death: deathDate
        });
        if (!newPerson)
        {
            restoreRecords();
            return null;
        }
        recordProjectMutation(changes, newPerson.projectId, 'people');

        if (connectionIntent.shouldConnect)
        {
            const connection = {
                anchorPersonId: connectionIntent.anchorPersonId,
                relativePersonId: newPerson.id,
                relationshipType: connectionIntent.relationshipType,
                parentFamilySelection,
                explicitParentRole: ['father', 'mother'].includes(options.relativeType) ? options.relativeType : '',
                partnerChildrenMode: addPersonPartnerChildrenMode(options)
            };
            const detail = addPersonConnectionDetail(options, connection);
            parentageUnknown = detail.parentageUnknown;
            connectionResult = connectPeopleByRelationship({ ...connection, detailType: detail.detailType, changes });

            if (connectionResult.ok)
            {
                applyPartnerDetailsToCreatedConnection(connectionResult, relationshipValues);
            }
            else
            {
                restoreRecords();
                showAddPersonFieldError('#addPersonConnectionDetailType',
                    modalBackdrop.querySelector('[data-biological-parent-note]:not([hidden])')?.textContent
                    || connectionResult.message || peopleText('relationships.cannotCreateRelationship'));
                return null;
            }
        }

        const applyAttachments = () => applyAddPersonAttachmentDrafts(newPerson.id, changes);
        withActivitySuppression(applyAttachments);
        recordAddedPerson(newPerson, changes, { placesBefore: placesBeforeCreate, peopleBefore: projectPeopleBeforeCreate });
    }
    catch (error)
    {
        restoreRecords();
        console.error(error);
        showAddPersonDateError(peopleText('editor.personNotAdded'));
        return null;
    }
    clearPeopleSelection();

    const selectedAfterCreateId = newPerson.id;

    state.selectedPersonId = selectedAfterCreateId;

    state.selectedPeopleId = selectedAfterCreateId;

    if (options.managerReturn) options.managerReturn.relatedPersonId = newPerson.id;
    closeModal({ force: true, skipAfterClose: Boolean(createAnother) });

    if (state.activeModule === 'Family Tree')
    {
        treeProjectViewState(newPerson.projectId).focusPersonId = connectionResult?.ok
            ? treeFocusAfterAddingRelative(newPerson.id, connectionIntent.anchorPersonId, newPerson.projectId)
            : newPerson.id;
        state.treeCenterTargetId = newPerson.id;
        state.treeInspectorCollapsed = false;
    }
    renderActiveModulePreservingView();

    if (connectionIntent.shouldConnect)
    {
        if (connectionResult?.ok)
        {
            showConnectionToast(createdPersonConnectionToast(connectionIntent.relationshipType), parentageUnknown);
        }
        else
        {
            showToast(connectionResult?.message || peopleText('editor.createdButNotConnected'));
        }
    }
    else
    {
        showToast(peopleText('editor.personCreated'));
    }

    if (createAnother)
    {
        requestAnimationFrame(() =>
        {
            if (connectionIntent.shouldConnect)
            {
                openAddPersonModal({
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
                openAddPersonModal();
            }
        });
    }

    return {
        ok: true,
        person: newPerson,
        connectionResult
    };
}
