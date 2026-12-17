/* Choose one person (#986): Places origins and the Sync review's "Link to a different person".
   Candidates keep the caller's order; each is { id, describe(), searchFields(), unavailable }.
   Opens over the dialog that is open, if any, and returns to it when closed. */
function openSinglePersonPicker({ subtitle, candidates, onSelect, currentId = '' })
{
    const ordered = candidates.filter(item => !item.unavailable).concat(candidates.filter(item => item.unavailable));
    const byId = new Map(ordered.map(item => [String(item.id), item]));
    const details = new Map();
    const detail = item => { if (!details.has(item.id)) details.set(item.id, item.describe ? { ...item, ...item.describe() } : item); return details.get(item.id); };
    const haystacks = new Map();
    let chosen = '';
    return openResourcePicker({
        kind: 'people', mode: 'choose', sortable: false, projectId: currentProjectId(), subtitle,
        heading: i18nT('shared:linkModals.selectPerson'), saveLabel: i18nT('shared:linkModals.selectPerson'),
        existingIds: currentId && byId.has(String(currentId)) ? [String(currentId)] : [],
        records: () => ordered,
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allPeople') }],
        name: item => detail(item).name,
        search: query =>
        {
            const tokens = personSearchTokens(query);
            const scores = new Map();
            for (const item of ordered)
            {
                if (!haystacks.has(item.id))
                {
                    const fields = item.searchFields ? item.searchFields() : detail(item);
                    haystacks.set(item.id, personSearchHaystack(fields.avatar, [fields.name, fields.dates, fields.searchText]));
                }
                if (personSearchMatches(tokens, haystacks.get(item.id))) scores.set(String(item.id), 1);
            }
            return scores;
        },
        describe: item => ({ title: detail(item).name, description: detail(item).dates || i18nT('shared:linkModals.datesUnknown'),
            imageHtml: renderPersonAvatar(detail(item).avatar, 'rp-person-avatar', { element: 'span' }) }),
        unavailable: item => item.unavailable || '',
        commit: ids => { chosen = ids[0] || ''; return Boolean(chosen && byId.has(chosen) && !byId.get(chosen).unavailable); },
        afterCommit: () => onSelect(chosen)
    }, { modalOpener: openNestedModal });
}

function openNotesPeopleModal()
{
    const note = selectedNote();
    if (!note) return;
    const linked = note.linkedPersonIds || [];
    const photoPeople = getPhotosForNote(note.id, { projectId: note.projectId }).flatMap(photo => photo.personIds || []);
    rpOpenPeoplePicker({
        projectId: note.projectId,
        subtitle: note.title ? localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId }) : i18nT('shared:recordPicker.untitledNote'),
        existingIds: linked,
        // People in the note's photos and the close family of its people.
        suggestedIds: [...photoPeople, ...rpCloseFamilyIds(linked)],
        validate: () => Boolean(getNote(note.id, { projectId: note.projectId, includeArchived: true })) || i18nT('shared:linkModals.noteUnavailable'),
        onSave: nextPersonIds => Boolean(setNoteEntityLinks(note.id, 'person', nextPersonIds, { projectId: note.projectId })),
        afterSave: renderNotesPreservingInteraction
    });
}

// One viewable image opens the dialog where people are marked on the image; other files and
// several files use the shared people picker.
function openArchiveFilesPeopleModal(fileIds)
{
    const files = archiveFilesForLinkAction(fileIds);
    if (!files.length) return;
    if (files.length === 1 && archiveFileKind(files[0]) === 'img' && archiveCanViewFile(files[0]))
    {
        openArchiveImagePeopleModal(files[0].id, { mode: 'tag' });
        return;
    }
    rpOpenArchiveResourcePicker({ ownerType: 'file', ownerIds: files.map(file => file.id), entityType: 'person',
        suggestedIds: archiveUniqueIds(files.flatMap(archiveFileSuggestedPersonIds)) });
}

function openArchiveFilePeopleModal(fileId)
{
    openArchiveFilesPeopleModal([fileId]);
}

function openNotesPhotosModal()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const noteTitle = note.title
        ? localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
        : i18nT('shared:recordPicker.untitledNote');
    openPhotoLinkModal({
        projectId:
          note.projectId,

        title:
          i18nT('shared:linkModals.addPhotosToNote'),

        targetLabel: noteTitle,

        description:
          i18nT('shared:linkModals.photosNoteDescription', { title: noteTitle }),

        ownerLabel:
          i18nT('shared:linkModals.thisNoteOwner'),

        initiallyLinkedPhotoIds:
          getPhotosForNote(
              note.id,
              {
                  projectId:
                note.projectId
              }
          ).map(photo =>
              photo.id
          ),

        uploadDraftIdPrefix:
          'note-photo-upload-draft',

        uploadedPhotoIdPrefix:
          `photo-note-${note.id}`,

        onSave:
          (addedIds, context) =>
          {
              if (context?.changes)
              {
                  const current = getNote(note.id, { projectId: note.projectId, includeArchived: true });
                  return Boolean(current && setNotePhotoLinks(current.id,
                      rpApplyConnectionChanges(current.linkedPhotoIds || [], context), { projectId: current.projectId }));
              }
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  return false;
              }

              const nextIds =
                  archiveUniqueIds([
                      ...(
                          currentNote
                              .linkedPhotoIds
                  || []
                      ),

                      ...addedIds
                  ]);

              const savedNote =
                  setNotePhotoLinks(
                      currentNote.id,
                      nextIds,
                      {
                          projectId:
                    currentNote.projectId
                      }
                  );

              return Boolean(
                  savedNote
              )
            && addedIds.every(
                photoId =>
                    (
                        savedNote.linkedPhotoIds
                  || []
                    ).includes(
                        photoId
                    )
            );
          },

        afterSave:
          renderNotesPreservingInteraction,

    });
}


// Link events through the people they belong to (#986). "Linked events" opens first and lists
// every event already linked; picking a person shows that person's events. The header, footer
// and unsaved-changes warning match the shared picker. onSave receives
// [{ eventId, linked, personIds }], where personIds are the people a new event was chosen under.
function openEventLinkModal({ projectId, subtitle = '', initiallyLinkedEventIds = [], partialEventIds = [],
    primaryPersonIds = [], secondaryPersonIds = [], onSave, afterSave = () => {}, autoFocusSearch = true } = {})
{
    if (!projectId || typeof onSave !== 'function') return;
    const personName = person => peopleDisplayPersonName(person);
    const normalize = value => String(value || '').trim().toLowerCase();
    const people = getPeople(projectId).filter(person => person?.id && !person.deleted && person.projectId === projectId);
    const peopleById = new Map(people.map(person => [person.id, person]));

    // Events without a valid person owner are left out.
    const eventsById = new Map();
    const ownersById = new Map();
    const eventsByPersonId = new Map();
    for (const event of noteEntityRecords('event', projectId))
    {
        const owners = event?.id ? placeInspectorEventOwnerIds(event).filter(id => peopleById.has(id)) : [];
        if (!owners.length) continue;
        eventsById.set(event.id, event);
        ownersById.set(event.id, owners);
        owners.forEach(id => (eventsByPersonId.get(id) || eventsByPersonId.set(id, []).get(id)).push(event));
    }
    const byDate = (first, second) => placeInspectorEventSortValue(first) - placeInspectorEventSortValue(second)
        || placeInspectorEventLabel(first).localeCompare(placeInspectorEventLabel(second));
    eventsByPersonId.forEach(list => list.sort(byDate));
    const personEvents = personId => eventsByPersonId.get(personId) || [];

    const initiallyLinkedIds = new Set(initiallyLinkedEventIds.filter(id => eventsById.has(id)));
    // Linked to only some of the records being edited.
    const partialIds = new Set(partialEventIds.filter(id => eventsById.has(id) && !initiallyLinkedIds.has(id)));
    // Linked and newly ticked events. An event stays here after it is unticked, until the dialog closes.
    const linkedEvents = [...initiallyLinkedIds, ...partialIds].map(id => eventsById.get(id)).sort(byDate);

    // Events the user changed. A new link keeps the people it was chosen for;
    // untouched events have no entry, so saving leaves them alone.
    const decisions = new Map();
    const eventIsLinked = (eventId, personId) =>
    {
        const decision = decisions.get(eventId);
        if (!decision) return initiallyLinkedIds.has(eventId);
        return decision.linked && (partialIds.has(eventId) || initiallyLinkedIds.has(eventId) || decision.personIds.has(personId));
    };
    // `whole` is a row of Linked events, which speaks for the event under every person it was ticked for.
    const decideEvent = (eventId, personId, linked, whole = false) =>
    {
        if (initiallyLinkedIds.has(eventId))
        {
            if (linked) decisions.delete(eventId);
            else decisions.set(eventId, { linked: false, personIds: new Set() });
            return;
        }
        if (partialIds.has(eventId))
        {
            // Mixed, then linked to all, then removed from all, then mixed again.
            if (linked && decisions.get(eventId)?.linked === false) decisions.delete(eventId);
            else decisions.set(eventId, { linked, personIds: new Set() });
            return;
        }
        if (whole && !linked)
        {
            decisions.delete(eventId);
            return;
        }
        const personIds = new Set(decisions.get(eventId)?.personIds);
        if (linked && !linkedEvents.includes(eventsById.get(eventId)))
        {
            linkedEvents.push(eventsById.get(eventId));
            linkedEvents.sort(byDate);
        }
        if (linked) personIds.add(personId);
        else personIds.delete(personId);
        if (personIds.size) decisions.set(eventId, { linked: true, personIds });
        else decisions.delete(eventId);
    };

    const personSearchText = person => personSearchHaystack(person, [personName(person),
        albumPhotoPersonDates(person), getPlaceEventDisplay(person?.birth), getPlaceEventDisplay(person?.death)]);
    const eventSearchText = (event, personId) =>
    {
        const presentation = placeInspectorEventPresentation(event, personId);
        return normalize([presentation.title, presentation.date, presentation.relationship, getPlaceEventDisplay(event),
            timelineEventPlaceDisplay(event), event?.title, event?.type, event?.typeLabel, event?.eventType, event?.description,
            event?.notes, event?.address, ...eventParticipantPeople(event, personId).map(personName)].filter(Boolean).join(' '));
    };
    const eventMatches = (event, personId, query, tokens) => eventSearchText(event, personId).includes(query)
        || eventParticipantPeople(event, personId).some(related => personSearchMatches(tokens, personSearchHaystack(related)));

    const linkedOwnerIds = new Set(linkedEvents.flatMap(event => ownersById.get(event.id)));
    const primary = new Set(primaryPersonIds.filter(id => peopleById.has(id)));
    const secondary = new Set(secondaryPersonIds.filter(id => peopleById.has(id)));
    const priority = id => primary.has(id) ? 0 : secondary.has(id) ? 1 : linkedOwnerIds.has(id) ? 2 : 3;

    let query = '';
    // The open view: LINKED for "Linked events", a person id, or '' for none.
    const LINKED = ':linked';
    let activeId = linkedEvents.length ? LINKED : [...primary, ...secondary, ...linkedOwnerIds][0] || '';
    let mobilePane = activeId ? 'events' : 'people';

    const candidatePeople = () =>
    {
        const normalized = normalize(query);
        const tokens = personSearchTokens(query);
        return people.map(person =>
        {
            const allEvents = personEvents(person.id);
            const personMatched = Boolean(tokens.length && personSearchMatches(tokens, personSearchText(person)));
            const matchingEvents = normalized ? allEvents.filter(event => eventMatches(event, person.id, normalized, tokens)) : allEvents;
            if (normalized && !personMatched && !matchingEvents.length) return null;
            const name = normalize(personName(person));
            const matchRank = !normalized ? 0 : name === normalized ? 0 : name.startsWith(normalized) ? 1 : personMatched ? 2 : 3;
            return { person, allEvents, matchingEvents, personMatched, matchRank, priority: priority(person.id) };
        }).filter(Boolean).sort((first, second) => first.matchRank - second.matchRank || first.priority - second.priority
            || personName(first.person).localeCompare(personName(second.person)));
    };
    const visibleLinkedEvents = () =>
    {
        const normalized = normalize(query);
        const tokens = personSearchTokens(query);
        if (!normalized) return linkedEvents;
        return linkedEvents.filter(event => ownersById.get(event.id).some(ownerId =>
            personSearchMatches(tokens, personSearchText(peopleById.get(ownerId))) || eventMatches(event, ownerId, normalized, tokens)));
    };
    const visibleEventsForPerson = person =>
    {
        const tokens = personSearchTokens(query);
        if (!tokens.length || personSearchMatches(tokens, personSearchText(person))) return personEvents(person.id);
        return personEvents(person.id).filter(event => eventMatches(event, person.id, normalize(query), tokens));
    };

    const emptyHtml = (title, body, clear) => `<div class="notes-event-empty"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span>${clear
        ? `<button class="button secondary" type="button" data-notes-event-clear-search>${escapeHtml(i18nT('shared:linkModals.clearSearch'))}</button>` : ''}</div>`;
    const entryHtml = ({ id, avatar, name, dates, count, label }) =>
    {
        const active = id === activeId;
        return `<button class="notes-event-person-result ${active ? 'active' : ''}" type="button" data-notes-event-person="${escapeHtml(id)}"
            aria-pressed="${active}" aria-label="${escapeHtml(label)}">${avatar}<span class="notes-event-person-copy">
            <strong data-user-content>${escapeHtml(name)}</strong>${dates ? `<span data-user-content>${escapeHtml(dates)}</span>` : ''}
            <span class="notes-event-person-count">${escapeHtml(count)}</span></span>
            <span class="notes-event-person-chevron" aria-hidden="true">${icon.chevron}</span></button>`;
    };
    const renderPeople = candidates =>
    {
        const searching = Boolean(normalize(query));
        const linked = visibleLinkedEvents();
        const linkedEntry = linkedEvents.length && (!searching || linked.length) ? entryHtml({ id: LINKED,
            avatar: `<span class="notes-event-person-avatar notes-event-linked-icon" aria-hidden="true">${icon.link}</span>`,
            name: i18nT('shared:linkModals.linkedEvents'), count: i18nT('shared:linkModals.personEventCount', { count: linked.length }),
            label: i18nT('shared:linkModals.linkedEvents') }) : '';
        if (!candidates.length) return linkedEntry + emptyHtml(
            i18nT(people.length ? 'shared:linkModals.noPeopleMatchSearch' : 'shared:linkModals.noPeopleInProjectYet'),
            i18nT(people.length ? 'shared:linkModals.tryAnotherEventSearch' : 'shared:linkModals.addPersonBeforeEvents'), people.length > 0);
        return linkedEntry + candidates.map(({ person, allEvents, matchingEvents, personMatched }) =>
        {
            const eventsOnly = searching && !personMatched;
            const linkedCount = personEvents(person.id).filter(event => eventIsLinked(event.id, person.id)).length;
            const count = [i18nT(eventsOnly ? 'shared:linkModals.personMatchingEventCount' : 'shared:linkModals.personEventCount',
                { count: eventsOnly ? matchingEvents.length : allEvents.length }),
            linkedCount ? i18nT('shared:linkModals.linkedCount', { count: linkedCount }) : ''].filter(Boolean).join(' · ');
            const name = personName(person);
            return entryHtml({ id: person.id, avatar: renderPersonAvatar(person, 'notes-event-person-avatar', { element: 'span' }), name,
                dates: albumPhotoPersonDates(person) || i18nT('shared:linkModals.datesUnknown'), count,
                label: i18nT('shared:linkModals.viewEventsFor', { name }) });
        }).join('');
    };

    // In "Linked events" a row speaks for the event's first owner and names all its owners.
    const renderEventRow = (event, personId, showOwners) =>
    {
        const presentation = placeInspectorEventPresentation(event, personId);
        const place = timelineEventPlaceDisplay(event);
        const linked = eventIsLinked(event.id, personId);
        const partial = partialIds.has(event.id) && !decisions.has(event.id);
        const notice = partial ? i18nT('shared:linkModals.partlyAdded')
            : linked && initiallyLinkedIds.has(event.id) && !showOwners ? i18nT('shared:linkModals.alreadyAdded') : '';
        const owners = showOwners ? ownersById.get(event.id).map(id => personName(peopleById.get(id))).join(', ') : '';
        return `<label class="notes-event-result ${linked ? 'is-selected' : ''}">
            <span class="notes-event-result-icon" aria-hidden="true">${timelineEventIcon(event)}</span>
            <span class="notes-event-result-copy"><strong data-user-content>${escapeHtml(presentation.title)}</strong>
              ${owners ? `<span class="notes-event-result-owners" data-user-content>${escapeHtml(owners)}</span>` : ''}
              <span class="notes-event-result-date">${escapeHtml(presentation.date || i18nT('shared:linkModals.dateUnknown'))}</span>
              ${place ? `<span data-user-content>${escapeHtml(place)}</span>` : ''}
              ${presentation.relationship ? `<span class="notes-event-result-relationship">${presentation.participants
                ? renderEventParticipants(presentation.relationship) : escapeHtml(presentation.relationship)}</span>` : ''}</span>
            <span class="notes-event-result-end">${notice ? `<span class="notes-event-already-added">${escapeHtml(notice)}</span>` : ''}
              <input type="checkbox" value="${escapeHtml(event.id)}" data-notes-event-choice data-notes-event-choice-person="${escapeHtml(personId)}"
                ${partial ? 'data-notes-event-partial' : ''} aria-label="${escapeHtml(presentation.title)}" ${linked ? 'checked' : ''}></span>
          </label>`;
    };
    const timelineHtml = ({ avatar, name, dates, meta, rows, empty }) => `<div class="notes-event-person-header">
            <button class="button secondary compact notes-event-back" type="button" data-notes-event-back>${icon.chevron}${escapeHtml(i18nT('shared:linkModals.peopleSection'))}</button>
            ${avatar}<span class="notes-event-active-copy"><strong data-user-content>${escapeHtml(name)}</strong>
            ${dates ? `<span data-user-content>${escapeHtml(dates)}</span>` : ''}<span>${escapeHtml(meta)}</span></span></div>
          <div class="notes-event-results">${rows || empty}</div>`;
    const renderTimeline = () =>
    {
        if (activeId === LINKED)
        {
            const events = visibleLinkedEvents();
            return timelineHtml({ avatar: `<span class="notes-event-active-avatar notes-event-linked-icon" aria-hidden="true">${icon.link}</span>`,
                name: i18nT('shared:linkModals.linkedEvents'), meta: i18nT('shared:linkModals.personEventCount', { count: events.length }),
                // A newly ticked event speaks for the person it was ticked for.
                rows: events.map(event => renderEventRow(event, [...(decisions.get(event.id)?.personIds || [])][0]
                    || ownersById.get(event.id)[0], true)).join(''),
                empty: emptyHtml(i18nT('shared:linkModals.noEventsMatchSearch'), i18nT('shared:linkModals.tryAnotherEventSearch'), true) });
        }
        const person = peopleById.get(activeId);
        if (!person) return `<div class="notes-event-timeline-empty"><span class="notes-event-timeline-empty-icon" aria-hidden="true">${icon.calendar}</span>
            <strong>${escapeHtml(i18nT('shared:linkModals.selectPersonTitle'))}</strong><span>${escapeHtml(i18nT('shared:linkModals.choosePersonViewEvents'))}</span></div>`;
        const name = personName(person);
        const all = personEvents(person.id);
        const visible = visibleEventsForPerson(person);
        return timelineHtml({ avatar: renderPersonAvatar(person, 'notes-event-active-avatar', { element: 'span' }), name,
            dates: albumPhotoPersonDates(person) || i18nT('shared:linkModals.datesUnknown'),
            meta: visible.length === all.length ? i18nT('shared:linkModals.recordedEventCount', { count: all.length })
                : i18nT('shared:linkModals.matchingOfRecordedEvents', { matched: visible.length, count: all.length }),
            rows: visible.map(event => renderEventRow(event, person.id, false)).join(''),
            empty: emptyHtml(i18nT('shared:linkModals.noEventsRecordedFor', { name }), i18nT('shared:linkModals.noEventsCreateHint'), false) });
    };

    openModal(`<div class="modal notes-events-modal" role="dialog" aria-modal="true" aria-labelledby="notesEventsTitle">
        <div class="modal-header"><div><h2 id="notesEventsTitle" tabindex="-1">${escapeHtml(i18nT('shared:picker.titles.events'))}</h2>
          ${subtitle ? `<p data-user-content>${escapeHtml(subtitle)}</p>` : ''}</div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="notes-event-picker-body"><div class="notes-event-picker-grid">
          <section class="notes-event-person-pane" aria-label="${escapeHtml(i18nT('shared:linkModals.peopleSection'))}">
            <label class="app-search-field notes-event-search-field">${icon.search}<input type="search" data-notes-event-search autocomplete="off"
              aria-label="${escapeHtml(i18nT('shared:linkModals.searchEventPersonPlaceholder'))}" placeholder="${escapeHtml(i18nT('shared:linkModals.searchEventPersonPlaceholder'))}"></label>
            <div class="notes-event-person-results" data-notes-event-person-results></div>
          </section>
          <section class="notes-event-timeline-pane" data-notes-event-timeline aria-label="${escapeHtml(i18nT('shared:linkModals.personEventsSection'))}"></section>
        </div></div>
        <div class="modal-footer notes-event-picker-footer">
          <span class="notes-event-selection-count" data-notes-event-count aria-live="polite"></span>
          <div class="notes-event-footer-actions">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="button" data-notes-event-save disabled>${escapeHtml(i18nT('shared:picker.saveChanges'))}</button>
          </div></div></div>`);
    const modal = modalBackdrop.querySelector('.notes-events-modal');
    if (!modal) return;
    const searchInput = modal.querySelector('[data-notes-event-search]');
    const peopleHost = modal.querySelector('[data-notes-event-person-results]');
    const timelineHost = modal.querySelector('[data-notes-event-timeline]');
    const countElement = modal.querySelector('[data-notes-event-count]');
    const saveButton = modal.querySelector('[data-notes-event-save]');

    const refresh = () =>
    {
        const candidates = candidatePeople();
        if (activeId && activeId !== LINKED && !candidates.some(candidate => candidate.person.id === activeId))
        {
            activeId = '';
            mobilePane = 'people';
        }
        modal.classList.toggle('is-showing-events', mobilePane === 'events');
        modal.classList.toggle('is-showing-people', mobilePane === 'people');
        peopleHost.innerHTML = renderPeople(candidates);
        timelineHost.innerHTML = renderTimeline();
        timelineHost.querySelectorAll('[data-notes-event-partial]').forEach(input => { input.indeterminate = true; });
        const added = [...decisions.values()].filter(decision => decision.linked).length;
        countElement.textContent = decisions.size ? i18nT('shared:picker.changesSummary', { added, removed: decisions.size - added }) : '';
        saveButton.disabled = !decisions.size;
    };
    modalBackdrop.beforeClose = () =>
    {
        if (!decisions.size) return true;
        rpConfirmDiscard({ title: i18nT('shared:picker.discardConnectionTitle'), message: i18nT('shared:picker.discardConnectionMessage'),
            onDiscard: () => closeModal({ force: true }) });
        return false;
    };

    searchInput.addEventListener('input', event =>
    {
        query = event.currentTarget.value;
        mobilePane = 'people';
        refresh();
    });
    modal.addEventListener('change', event =>
    {
        const input = event.target.closest('[data-notes-event-choice]');
        if (!input) return;
        const index = [...modal.querySelectorAll('[data-notes-event-choice]')].indexOf(input);
        decideEvent(input.value, input.dataset.notesEventChoicePerson, input.checked, activeId === LINKED);
        // Ticking keeps the event list where it was.
        const scroller = timelineHost.querySelector('.notes-event-results');
        const scrollTop = scroller?.scrollTop || 0;
        refresh();
        const nextScroller = timelineHost.querySelector('.notes-event-results');
        if (nextScroller) nextScroller.scrollTop = scrollTop;
        restoreModalChoiceFocus({ modal, selector: '[data-notes-event-choice]', value: input.value, index, fallbackSelector: '[data-notes-event-search]' });
    });
    modal.addEventListener('click', event =>
    {
        const entry = event.target.closest('[data-notes-event-person]');
        if (entry)
        {
            activeId = entry.dataset.notesEventPerson;
            mobilePane = 'events';
            refresh();
            return;
        }
        if (event.target.closest('[data-notes-event-back]'))
        {
            mobilePane = 'people';
            refresh();
            requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
            return;
        }
        if (event.target.closest('[data-notes-event-clear-search]'))
        {
            query = searchInput.value = '';
            refresh();
            searchInput.focus({ preventScroll: true });
            return;
        }
        if (!event.target.closest('[data-notes-event-save]') || !decisions.size) return;
        if (currentProjectId() !== projectId) { showToast(i18nT('shared:picker.destinationUnavailable')); return; }
        const changes = [...decisions].map(([eventId, { linked, personIds }]) => ({ eventId, linked, personIds: [...personIds] }));
        if (onSave(changes) === false) return;
        closeModal({ force: true });
        afterSave();
        const added = changes.filter(change => change.linked).length;
        const message = rpLinkChangeMessage('events', added, changes.length - added);
        if (message) showToast(message);
    });

    refresh();
    requestAnimationFrame(() =>
    {
        if (autoFocusSearch && (window.innerWidth > BREAKPOINTS.narrow || mobilePane === 'people')) searchInput.focus({ preventScroll: true });
        else modal.querySelector('#notesEventsTitle').focus({ preventScroll: true });
    });
}

function openNotesEventsModal()
{
    const note =
        selectedNote();

    if (!note)
    {
        return;
    }

    const secondaryPersonIds =
        getPhotosForNote(
            note.id,
            {
                projectId:
              note.projectId
            }
        )
            .flatMap(photo =>
                photo.personIds
            || []
            );

    openEventLinkModal({
        projectId:
          note.projectId,

        subtitle:
          note.title
              ? localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
              : i18nT('shared:recordPicker.untitledNote'),

        initiallyLinkedEventIds:
          note.linkedEventIds
          || [],

        primaryPersonIds:
          note.linkedPersonIds
          || [],

        secondaryPersonIds,

        onSave:
          changes =>
          {
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  showToast(
                      i18nT('shared:linkModals.noteUnavailable')
                  );

                  return false;
              }

              const { projectId } = currentNote;
              const added = changes.filter(change => change.linked);
              if (!added.every(({ eventId }) => noteEntityById('event', eventId, projectId)))
              {
                  showToast(i18nT('shared:picker.itemSelectionUnavailable'));
                  return false;
              }

              // As with files and sources, a new event also links the person it was chosen for,
              // and removing an event leaves the note's people and places linked.
              const removedIds = new Set(changes.filter(change => !change.linked).map(change => change.eventId));
              setNoteEntityLinks(currentNote.id, 'event', archiveUniqueIds([
                  ...(currentNote.linkedEventIds || []).filter(eventId => !removedIds.has(eventId)),
                  ...added.map(change => change.eventId)]), { projectId });
              setNoteEntityLinks(currentNote.id, 'person', archiveUniqueIds([
                  ...(currentNote.linkedPersonIds || []), ...added.flatMap(change => change.personIds)]), { projectId });

              return true;
          },

        afterSave:
          renderNotesPreservingInteraction,

    });
}

function openArchiveFilesEventsModal(
    fileIds
)
{
    const files =
        archiveFilesForLinkAction(
            fileIds
        );

    if (!files.length)
    {
        return;
    }

    const ids =
        files.map(file =>
            file.id
        );

    const singleFile =
        files.length === 1
            ? files[0]
            : null;

    const primaryPersonIds =
        archiveUniqueIds(
            files.flatMap(file =>
                file.linkedPersonIds
            || []
            )
        );

    const secondaryPersonIds =
        archiveUniqueIds(
            files.flatMap(file =>
                sourceIdsForTarget(
                    'file',
                    file.id,
                    file.projectId
                ).flatMap(sourceId =>
                    sourceTargetIds(
                        sourceId,
                        'person',
                        file.projectId
                    )
                )
            )
        );

    const initiallyLinkedEventIds =
        archiveCommonFileConnectionIds(
            files,
            'event'
        );

    const partialEventIds =
        archiveUniqueIds(files.flatMap(file => file.linkedEventIds || []))
            .filter(eventId => !initiallyLinkedEventIds.includes(eventId));

    openEventLinkModal({
        projectId:
          files[0].projectId
          || currentProjectId(),

        autoFocusSearch:
          false,

        subtitle:
          archiveBulkLinkSubtitle(
              files
          ),

        initiallyLinkedEventIds,

        partialEventIds,

        primaryPersonIds,

        secondaryPersonIds,

        onSave:
          changes =>
          {
              if (!ids.every(fileId => archiveFileById(fileId)))
              {
                  showToast(i18nT('shared:linkModals.fileUnavailable'));
                  return false;
              }
              const result = archiveSetConnectionsAtomically(
                  ids.flatMap(fileId => eventChangeWrites('file', fileId, changes)));
              if (!result.ok)
              {
                  showToast(i18nT('shared:picker.saveLinksFailed'));
                  return false;
              }
              return result;
          },

        afterSave:
          singleFile
              ? renderArchive
              : () =>
              {
                  finishArchiveBulkLinkAction(
                      ids
                  );
              },

    });
}

function openArchiveFileEventsModal(
    fileId
)
{
    openArchiveFilesEventsModal(
        [
            fileId
        ]
    );
}

function openNoteFilesModal(
    noteId =
        state.selectedNoteId
)
{
    const note =
        getNote(
            noteId,
            {
                includeArchived:
              true
            }
        );

    if (!note)
    {
        return;
    }

    const title =
        note.title
            ? localizedBuiltInSampleField('note', note, 'title', { projectId: note.projectId })
            : i18nT('shared:recordPicker.untitledNote');

    openConnectedFilesModal({
        projectId:
          note.projectId
          || currentProjectId(),

        title:
          i18nT('shared:linkModals.addFiles'),

        subtitle:
          title,

        existingFileIds:
          note.linkedArchiveFileIds
          || [],

        onSave:
          (fileIds, context) =>
          {
              if (context?.changes)
              {
                  const current = getNote(note.id, { projectId: note.projectId, includeArchived: true });
                  return Boolean(current && setNoteEntityLinks(current.id, 'archiveFile',
                      rpApplyConnectionChanges(current.linkedArchiveFileIds || [], context), { projectId: current.projectId }));
              }
              const currentNote =
                  getNote(
                      note.id,
                      {
                          projectId:
                    note.projectId,

                          includeArchived:
                    true
                      }
                  );

              if (!currentNote)
              {
                  return {
                      ok:
                  false
                  };
              }

              const nextIds =
                  archiveUniqueIds([
                      ...(
                          currentNote
                              .linkedArchiveFileIds
                  || []
                      ),

                      ...fileIds
                  ]);

              setNoteEntityLinks(
                  currentNote.id,
                  'archiveFile',
                  nextIds,
                  {
                      projectId:
                  currentNote.projectId
                  }
              );

              const saved =
                  fileIds.every(fileId =>
                      (
                          currentNote
                              .linkedArchiveFileIds
                  || []
                      ).includes(
                          fileId
                      )
                  );

              return {
                  ok:
                saved,

                  changedCount:
                saved
                    ? fileIds.length
                    : 0
              };
          },

        afterSave:
          () =>
          {
              renderNotesPreservingInteraction();
          },


        autoFocusSearch:
          false
    });
}
