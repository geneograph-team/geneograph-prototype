// Possible matches for the tree and canvas person windows, and the attachment side cards.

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

let addPersonPossibleMatchState = newPersonPossibleMatchState();

// The open window describes its own panel in context: projectId, the person a relative
// is added to (anchorPersonId, relationshipType), texts, showNameEvidence,
// onSelect(personId) and onConfirm().
function newPersonPossibleMatchState(context = null)
{
    return {
        context,
        selectedPersonId: '',
        index: null,
        peopleLength: -1,
        placesLength: -1,
        refreshTimer: null,
        lastHtml: ''
    };
}

function resetPersonPossibleMatches(context = null)
{
    clearTimeout(addPersonPossibleMatchState.refreshTimer);
    addPersonPossibleMatchState = newPersonPossibleMatchState(context);
}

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

function personPossibleMatchIndex(fresh = false)
{
    const matchState = addPersonPossibleMatchState;
    if (!matchState.context?.projectId) return null;
    if (fresh || !matchState.index
        || matchState.peopleLength !== sampleData.people.length
        || matchState.placesLength !== sampleData.places.length)
    {
        matchState.index = createPersonMatchIndex(matchState.context.projectId);
        matchState.peopleLength = sampleData.people.length;
        matchState.placesLength = sampleData.places.length;
    }
    return matchState.index;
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

function findPersonPossibleMatches(draft = collectAddPersonDraftForMatching(), { fresh = false } = {})
{
    const context = addPersonPossibleMatchState.context;
    if (!context || !addPersonDraftHasSearchEvidence(draft, Boolean(context.anchorPersonId))) return [];
    const index = personPossibleMatchIndex(fresh);
    if (!index) return [];
    return PersonMatchEngine.search(index, draft, {
        excludeIds: [context.anchorPersonId].filter(Boolean),
        anchorPersonId: context.anchorPersonId,
        relationshipType: context.relationshipType,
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

function renderPersonPossibleMatchRow(item)
{
    const person = item.person;
    const { context, selectedPersonId } = addPersonPossibleMatchState;
    const selected = person.id === selectedPersonId;

    return `<button
        class="match-row is-possible-duplicate ${selected ? 'is-selected' : ''}"
        type="button"
        data-person-possible-match="${escapeHtml(person.id)}"
        aria-pressed="${selected ? 'true' : 'false'}">
        ${renderPersonAvatar(person, 'small-avatar')}
        <div>
          <strong data-user-content>${escapeHtml(peopleDisplayPersonName(person))}</strong><br>
          ${addPersonPossibleMatchMeta(person)}
          ${renderPersonMatchEvidence(item, context.showNameEvidence)}
        </div>
      </button>`;
}

// Canvas cards leave out the name label: a match always starts from the name.
function renderPersonMatchEvidence(item, showNames)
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

// The first render comes before the window is in the page, so it has no draft to read.
function renderPersonPossibleMatchesCard({ initial = false } = {})
{
    const matchState = addPersonPossibleMatchState;
    const { texts } = matchState.context;
    const draft = initial ? null : collectAddPersonDraftForMatching();
    const hasName = Boolean(draft) && Object.values(draft.names).some(value => value.trim().length >= 3);
    const matches = hasName ? findPersonPossibleMatches(draft) : [];
    if (!matches.some(item => item.person.id === matchState.selectedPersonId)) matchState.selectedPersonId = '';

    const body = matches.length
        ? `<div class="add-person-match-list">
          ${matches.map(renderPersonPossibleMatchRow).join('')}
        </div>
        <button
          class="button secondary add-person-match-action"
          type="button"
          data-person-match-action
          ${matchState.selectedPersonId ? '' : 'disabled'}>
          ${icon.link}
          <span>${escapeHtml(texts.action)}</span>
        </button>`
        : `<div class="add-person-match-empty">${escapeHtml(hasName ? texts.noMatches : texts.enterName)}</div>`;

    return `<div class="modal-side-card" data-person-possible-matches aria-live="polite">
        <h3>${escapeHtml(peopleText('relationships.possibleMatches'))}<br><span class="panel-muted">${escapeHtml(texts.subtitle)}</span></h3>
        ${body}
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

function refreshPersonPossibleMatches()
{
    const container = modalBackdrop?.querySelector('[data-person-possible-matches]');
    if (!container) return;

    const focused = container.contains(document.activeElement) ? document.activeElement : null;
    const focusedPersonId = focused?.closest('[data-person-possible-match]')?.dataset.personPossibleMatch || '';
    const focusedAction = Boolean(focused?.matches('[data-person-match-action]'));
    const listScroll = container.querySelector('.add-person-match-list')?.scrollTop || 0;
    const next = renderPersonPossibleMatchesCard();
    if (next === addPersonPossibleMatchState.lastHtml) return;

    container.outerHTML = next;
    addPersonPossibleMatchState.lastHtml = next;
    const refreshed = modalBackdrop.querySelector('[data-person-possible-matches]');
    bindPersonPossibleMatchRows();

    const list = refreshed?.querySelector('.add-person-match-list');
    if (list) list.scrollTop = listScroll;
    const focusTarget = focusedPersonId
        ? refreshed?.querySelector('[data-person-possible-match="' + CSS.escape(focusedPersonId) + '"]')
        : focusedAction ? refreshed?.querySelector('[data-person-match-action]') : null;
    focusTarget?.focus({ preventScroll: true });
}

function bindPersonPossibleMatchRows()
{
    modalBackdrop?.querySelectorAll('[data-person-possible-match]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            const personId = button.dataset.personPossibleMatch || '';
            addPersonPossibleMatchState.selectedPersonId = personId;
            refreshPersonPossibleMatches();
            addPersonPossibleMatchState.context.onSelect?.(personId);
        });
    });

    modalBackdrop?.querySelector('[data-person-match-action]')
        ?.addEventListener('click', () => addPersonPossibleMatchState.context.onConfirm());
}

// Matches follow the name, date and place fields after a short pause in typing.
function bindPersonPossibleMatches()
{
    bindPersonPossibleMatchRows();

    const scheduleRefresh = () =>
    {
        clearTimeout(addPersonPossibleMatchState.refreshTimer);
        addPersonPossibleMatchState.refreshTimer = setTimeout(refreshPersonPossibleMatches, 130);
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
        input?.addEventListener('input', scheduleRefresh);
        input?.addEventListener('change', scheduleRefresh);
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

function bindAddPersonSideCards(editPerson = null)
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
}
