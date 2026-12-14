// Add person: possible matches and the attachment side cards.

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
        ? (readPeopleFormControl(place).value)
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

// Match index for both Add person dialogs. People are found by their saved name
// and by the name shown in the current language.
function createPersonMatchIndex(projectId)
{
    return PersonMatchEngine.createIndex(
        getPeople(projectId), sampleData.places, sampleData.families, projectId, {
            shownNames: person => Object.fromEntries(['first', 'middle', 'last', 'maiden']
                .map(segment => [segment, peopleDisplayPersonSegment(person, segment)]))
        });
}

function addPersonPossibleMatchIndex(fresh = false)
{
    const projectId = currentProjectId();
    if (!projectId) return null;
    if (fresh || !addPersonPossibleMatchState.index
        || addPersonPossibleMatchState.indexProjectId !== projectId
        || addPersonPossibleMatchState.peopleLength !== sampleData.people.length
        || addPersonPossibleMatchState.placesLength !== sampleData.places.length)
    {
        addPersonPossibleMatchState.index = createPersonMatchIndex(projectId);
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
    return personEventPlaceDisplay(person, 'birth') || personEventPlaceDisplay(person, 'death');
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

    const displayName = peopleDisplayPersonName(person);

    return `<button
        class="match-row is-possible-duplicate ${selected ? 'is-selected' : ''}"
        type="button"
        ${selectionAttribute}="${escapeHtml(person.id)}"
        aria-pressed="${selected ? 'true' : 'false'}">
        ${renderPersonAvatar(person, 'small-avatar')}
        <div>
          <strong data-user-content>${escapeHtml(displayName)}</strong><br>
          ${addPersonPossibleMatchMeta(person)}
          ${renderAddPersonMatchEvidence(item, { showNames: context !== 'geneograph' })}
        </div>
      </button>`;
}

// Geneograph cards leave out the name label: a match always starts from the name.
function renderAddPersonMatchEvidence(item, { showNames = true } = {})
{
    const reasons = (item.reasons || []).filter(reason => showNames || reason.kind !== 'name');
    const evidence = new Set(reasons.map(reason =>
        reason.kind === 'name'
            ? peopleText('relationships.namesAgree')
            : reason.kind === 'date'
                ? peopleText('relationships.datesCompatible')
                : reason.kind === 'place'
                    ? peopleText('relationships.placesAgree')
                    : peopleText('relationships.familyConnection')));
    return evidence.size
        ? '<div class="panel-muted add-person-match-evidence">' + [...evidence]
            .map(label => escapeHtml(label)).join(' · ') + '</div>'
        : '';
}

function addPersonPossibleMatchActionLabel(options = {})
{
    const connectionIntent = addPersonCreateConnectionIntent(options);
    return connectionIntent.shouldConnect
        ? peopleText('relationships.connectSelected')
        : peopleText('relationships.openSelected');
}

function renderAddPersonPossibleMatchesCard(options = {}, editPerson = null)
{
    const matches = findAddPersonPossibleMatches(options, editPerson);
    const draft = collectAddPersonDraftForMatching();
    const selectedPerson = getPerson(addPersonPossibleMatchState.selectedPersonId);
    const actionLabel = addPersonPossibleMatchActionLabel(options);
    const cardHeading = `<h3>${escapeHtml(peopleText('relationships.possibleMatches'))}<br><span class="panel-muted">${escapeHtml(peopleText('relationships.similarPeopleInProject'))}</span></h3>`;

    if (!draft.hasSignal || !Object.values(draft.names || {})
        .some(value => value.trim().length >= 3))
    {
        return `<div class="modal-side-card" data-add-person-possible-matches>
          ${cardHeading}
          <div class="add-person-match-empty">${escapeHtml(peopleText('relationships.enterNameToCheck'))}</div>
        </div>`;
    }

    if (!matches.length)
    {
        return `<div class="modal-side-card" data-add-person-possible-matches>
          ${cardHeading}
          <div class="add-person-match-empty">${escapeHtml(peopleText('relationships.noConvincingMatches'))}</div>
        </div>`;
    }

    const selectedStillVisible = matches.some(item => item.person.id === addPersonPossibleMatchState.selectedPersonId);

    if (addPersonPossibleMatchState.selectedPersonId && !selectedStillVisible)
    {
        addPersonPossibleMatchState.selectedPersonId = '';
    }

    return `<div class="modal-side-card" data-add-person-possible-matches>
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
                element.textContent = peopleText('directory.selectedCount', { count });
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
              ${escapeHtml(peopleText('directory.selectedCount', { count }))}
            </span>
          </div>
        </button>`;
    };

    return `<div class="modal-side-card">
        <h3>${escapeHtml(peopleText('relationships.attachToThisPerson'))}</h3>

        ${row({
            type: 'photo',
            title: peopleText('relationships.addPhotos'),
            iconHtml: icon.image,
            extraClass: 'photo',
            attribute: 'data-add-person-photos'
        })}

        ${row({
            type: 'file',
            title: peopleText('relationships.addFile'),
            iconHtml: icon.file,
            extraClass: 'file',
            attribute: 'data-add-person-files'
        })}

        ${row({
            type: 'note',
            title: peopleText('relationships.addNote'),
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

    showToast(peopleText('editor.openedPossibleMatch', { name: personDisplayName(person) }));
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
                    name: editPerson ? rpRecordPickerLabel('person', editPerson)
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

                  showToast(peopleText('relationships.noteCreatedAndSelected'));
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
