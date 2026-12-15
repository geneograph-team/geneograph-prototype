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
    const livingStatus = readAddPersonModalValue('#addPersonLivingStatus');
    const isDeceased = livingStatus === 'Deceased';
    const death = isDeceased
        ? addPersonDraftMatchEvent('addPersonDeath', '#addPersonDeathPlace')
        : emptyGenealogyDate();
    // The form starts as Living, so living status counts only once chosen.
    return {
        names,
        birth,
        death,
        gender: readAddPersonModalValue('#addPersonGender'),
        livingStatus: addPersonPossibleMatchState.livingStatusChosen ? livingStatus : ''
    };
}

let addPersonPossibleMatchState = newPersonPossibleMatchState();

// The open window describes its own panel in context: projectId, the person a relative
// is added to (anchorPersonId, relationshipType), texts, onSelect(personId) and onConfirm().
function newPersonPossibleMatchState(context = null)
{
    return {
        context,
        selectedPersonId: '',
        index: null,
        peopleLength: -1,
        placesLength: -1,
        refreshTimer: null,
        lastHtml: '',
        livingStatusChosen: false,
        showMore: false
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

// Three possible matches show at first; Show more reveals up to five more.
const PERSON_POSSIBLE_MATCHES_SHOWN = 3;
const PERSON_POSSIBLE_MATCHES_MAX = 8;

function findPersonPossibleMatches(draft = collectAddPersonDraftForMatching(), { fresh = false } = {})
{
    const context = addPersonPossibleMatchState.context;
    if (!context) return [];
    const index = personPossibleMatchIndex(fresh);
    if (!index) return [];
    return PersonMatchEngine.search(index, draft, {
        excludeIds: [context.anchorPersonId].filter(Boolean),
        anchorPersonId: context.anchorPersonId,
        relationshipType: context.relationshipType,
        limit: PERSON_POSSIBLE_MATCHES_MAX
    });
}

function renderPersonPossibleMatchRow(item)
{
    const person = item.person;
    const selected = person.id === addPersonPossibleMatchState.selectedPersonId;
    const name = peopleDisplayPersonName(person);

    return `<div class="add-person-match ${selected ? 'is-selected' : ''}">
        <button
          class="add-person-match-select"
          type="button"
          data-person-possible-match="${escapeHtml(person.id)}"
          aria-pressed="${selected ? 'true' : 'false'}">
          ${renderPersonAvatar(person, 'small-avatar', { element: 'span' })}
          <strong title="${escapeHtml(name)}" data-user-content>${escapeHtml(name)}</strong>
          <span class="add-person-match-dates">${escapeHtml(connectPersonLifeLine(person))}</span>
        </button>
        <button
          class="control-icon-button add-person-match-preview"
          type="button"
          data-person-match-preview="${escapeHtml(person.id)}"
          aria-label="${escapeHtml(peopleText('relationships.matchPreview.show', { name }))}"
          title="${escapeHtml(peopleText('profile.preview'))}">${icon.eye}</button>
      </div>`;
}

// Dates agree when no part entered in the form differs from the saved date.
// Ranges and approximate dates rely on the match engine's comparison.
function personMatchDatesAgree(entered, saved)
{
    const exact = [entered, saved].every(date => (date.dateType || 'Exact date') === 'Exact date');
    if (!exact) return true;
    return (entered.calendar || 'Gregorian') === (saved.calendar || 'Gregorian')
        && ['year', 'month', 'day'].every(part =>
            !entered.first?.[part] || !saved.first?.[part] || entered.first[part] === saved.first[part]);
}

// The saved person beside what the form holds: each row is marked as matching or
// shows the differing entry. Fields left empty in the form get neither.
function personMatchPreviewRows({ person, reasons }, draft)
{
    const hasReason = (kind, field) => reasons.some(reason =>
        reason.kind === kind && reason.field === field && reason.exact !== false);
    const compare = (label, saved, entered, agrees) =>
    {
        if (!saved) return [label, ''];
        const matches = entered && (agrees || entered.toLowerCase() === saved.toLowerCase());
        return [label, '<span data-user-content>' + escapeHtml(saved) + '</span>' + (!entered ? ''
            : matches
                ? '<span class="person-match-agrees">' + icon.check
                    + escapeHtml(peopleText('relationships.matchPreview.matches')) + '</span>'
                : '<small class="person-match-entered" data-user-content>'
                    + escapeHtml(peopleText('relationships.matchPreview.entered', { value: entered })) + '</small>')];
    };
    const event = (key, dateLabel, placeLabel) => [
        compare(dateLabel, formatGenealogyDateLabel(person[key]), formatGenealogyDateLabel(draft[key]),
            hasReason('date', key) && personMatchDatesAgree(draft[key], person[key])),
        compare(placeLabel, personEventPlaceDisplay(person, key), (draft[key].placeText || '').trim(), hasReason('place', key))
    ];
    const people = (label, relatives) =>
    {
        const names = [...new Set(relatives.filter(Boolean))].map(personDisplayName).join(', ');
        return [label, names && '<span data-user-content>' + escapeHtml(names) + '</span>'];
    };
    const enteredNames = ['first', 'middle', 'last'].filter(role => draft.names[role].trim());
    const partners = getPartnerRelationships(person.id).map(family => getPerson(familyPartnerId(family, person.id)));
    const children = getChildren(person.id);

    return [
        compare(peopleText('common.name'), peopleDisplayPersonName(person), composePersonDisplayName(draft.names),
            enteredNames.every(role => hasReason('name', role))),
        compare(peopleText('editor.maidenName'), peopleDisplayPersonSegment(person, 'maiden'),
            draft.names.maiden.trim(), hasReason('name', 'maiden')),
        ...event('birth', peopleText('profile.birthDate'), peopleText('common.birthPlace')),
        ...event('death', peopleText('profile.deathDate'), peopleText('common.deathPlace')),
        people(peopleText('relationships.parents'), getParents(person.id)),
        people(peopleText(partners.length > 1 ? 'relationships.partners' : 'relationships.partner'), partners),
        people(peopleText(children.length > 1 ? 'relationships.children' : 'relationships.child'), children)
    ];
}

// Opens over the form, which stays untouched underneath, so the form is read first.
function openPersonPossibleMatchPreview(personId)
{
    const { context } = addPersonPossibleMatchState;
    const draft = collectAddPersonDraftForMatching();
    const item = findPersonPossibleMatches(draft).find(match => match.personId === personId);
    if (!item)
    {
        refreshPersonPossibleMatches();
        return;
    }

    openNestedModal(`<section class="modal person-match-preview" role="dialog" aria-modal="true" aria-labelledby="personMatchPreviewTitle">
        <header class="modal-header">
          ${renderPersonAvatar(item.person, 'small-avatar')}
          <div>
            <h2 id="personMatchPreviewTitle" data-user-content>${escapeHtml(peopleDisplayPersonName(item.person))}</h2>
            <p>${escapeHtml(connectPersonLifeLine(item.person))}</p>
          </div>
        </header>
        <div class="modal-body">${renderRecordPreviewDetails(personMatchPreviewRows(item, draft))}</div>
        <footer class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:nav.back'))}</button>
          <button class="button primary" type="button" data-person-match-preview-confirm>${escapeHtml(context.texts.confirm)}</button>
        </footer>
      </section>`);
    modalBackdrop.querySelector('[data-person-match-preview-confirm]').addEventListener('click', () =>
    {
        closeModal();
        selectPersonPossibleMatch(personId);
        // After the form takes focus back, so a prompt opened by the action keeps its own.
        requestAnimationFrame(() => context.onConfirm());
    });
}

// The first render comes before the window is in the page, so it has no draft to read.
function renderPersonPossibleMatchesCard({ initial = false } = {})
{
    const matchState = addPersonPossibleMatchState;
    const { texts } = matchState.context;
    const draft = initial ? null : collectAddPersonDraftForMatching();
    const hasName = Boolean(draft) && Object.values(draft.names).some(PersonIdentity.meaningfulName);
    const matches = hasName ? findPersonPossibleMatches(draft) : [];
    if (!matches.some(item => item.person.id === matchState.selectedPersonId)) matchState.selectedPersonId = '';
    const selectedIndex = matches.findIndex(item => item.person.id === matchState.selectedPersonId);
    if (selectedIndex >= PERSON_POSSIBLE_MATCHES_SHOWN) matchState.showMore = true;
    if (!matches.length) matchState.showMore = false;
    const shown = matchState.showMore ? matches : matches.slice(0, PERSON_POSSIBLE_MATCHES_SHOWN);

    const body = matches.length
        ? `<div class="add-person-match-list">
          ${shown.map(renderPersonPossibleMatchRow).join('')}
        </div>
        ${shown.length < matches.length ? `<button
          class="button ghost add-person-match-more"
          type="button"
          data-person-match-more>
          ${escapeHtml(peopleText('common.showMore'))}
        </button>` : ''}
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
    const focusSelector = focused?.matches('[data-person-possible-match]')
        ? '[data-person-possible-match="' + CSS.escape(focused.dataset.personPossibleMatch) + '"]'
        : focused?.matches('[data-person-match-preview]')
            ? '[data-person-match-preview="' + CSS.escape(focused.dataset.personMatchPreview) + '"]'
            : focused?.matches('[data-person-match-action]') ? '[data-person-match-action]' : '';
    const listScroll = container.querySelector('.add-person-match-list')?.scrollTop || 0;
    const next = renderPersonPossibleMatchesCard();
    if (next === addPersonPossibleMatchState.lastHtml) return;

    container.outerHTML = next;
    addPersonPossibleMatchState.lastHtml = next;
    const refreshed = modalBackdrop.querySelector('[data-person-possible-matches]');
    bindPersonPossibleMatchRows();

    const list = refreshed?.querySelector('.add-person-match-list');
    if (list) list.scrollTop = listScroll;
    if (focusSelector) refreshed?.querySelector(focusSelector)?.focus({ preventScroll: true });
}

function selectPersonPossibleMatch(personId)
{
    addPersonPossibleMatchState.selectedPersonId = personId;
    refreshPersonPossibleMatches();
    addPersonPossibleMatchState.context.onSelect?.(personId);
}

function bindPersonPossibleMatchRows()
{
    modalBackdrop?.querySelectorAll('[data-person-possible-match]').forEach(button =>
    {
        button.addEventListener('click', () => selectPersonPossibleMatch(button.dataset.personPossibleMatch));
    });

    modalBackdrop?.querySelectorAll('[data-person-match-preview]').forEach(button =>
    {
        button.addEventListener('click', () => openPersonPossibleMatchPreview(button.dataset.personMatchPreview));
    });

    modalBackdrop?.querySelector('[data-person-match-action]')
        ?.addEventListener('click', () => addPersonPossibleMatchState.context.onConfirm());

    modalBackdrop?.querySelector('[data-person-match-more]')?.addEventListener('click', () =>
    {
        addPersonPossibleMatchState.showMore = true;
        refreshPersonPossibleMatches();
        modalBackdrop.querySelectorAll('[data-person-possible-match]')[PERSON_POSSIBLE_MATCHES_SHOWN]
            ?.focus({ preventScroll: true });
    });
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
        '#addPersonGender', '#addPersonFirstName', '#addPersonMiddleName', '#addPersonLastName', '#addPersonMaidenName',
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
            if (!event.target.closest('[data-status-value]')) return;
            addPersonPossibleMatchState.livingStatusChosen = true;
            scheduleRefresh();
        });
}

function openAddPersonPossibleMatch(personId)
{
    const person = getPerson(personId);
    if (!person) return;
    // With unsaved changes the person opens only once the user discards them.
    if (modalBackdrop.beforeClose?.(() => showAddPersonPossibleMatch(person)) === false) return;

    closeModal({ force: true });
    showAddPersonPossibleMatch(person);
}

function showAddPersonPossibleMatch(person)
{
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
