function archiveFormatDate(value, fallback = undefined)
{
    const missing = fallback === undefined ? archiveText('dates.unknown') : fallback;
    if (value && typeof value === 'object') return formatGenealogyDateLabel(value) || missing;
    const parsed = Date.parse(value || '');
    if (!Number.isFinite(parsed)) return value || missing;
    return formatCalendarDate(parsed);
}

function archiveUniqueIds(values)
{
    return [...new Set((values || []).filter(Boolean))];
}

function restoreModalChoiceFocus({
    modal,
    selector,
    value,
    index = 0,
    fallbackSelector = 'input[type="search"]'
})
{
    requestAnimationFrame(() =>
    {
        const choices = [
            ...(
                modal?.querySelectorAll(
                    selector
                ) || []
            )
        ].filter(choice =>
            !choice.disabled
        );

        const matchingChoice =
            choices.find(choice =>
                choice.value === value
            );

        const nextChoice =
            matchingChoice
          || choices[
              Math.min(
                  Math.max(index, 0),
                  Math.max(choices.length - 1, 0)
              )
          ];

        if (nextChoice)
        {
            nextChoice.focus();
            return;
        }

        modal
            ?.querySelector(
                fallbackSelector
            )
            ?.focus();
    });
}

function archiveEventLabel(event)
{
    if (!event) return archiveText('entities.event.fallback');
    const people = (event.personIds || []).map(id => peopleDisplayPersonName(getPerson(id))).filter(Boolean);
    const title = placeInspectorEventTitle(event) || archiveText('entities.event.fallback');
    return [title, people.join(' & ')].filter(Boolean).join(' · ');
}

function archiveEventMeta(event)
{
    const date = event ? formatGenealogyDateLabel(event) : '';
    const place = event ? timelineEventPlaceDisplay(event) : '';
    return [date, place].filter(Boolean).join(' · ')
        || timelineEventField(event, 'description') || archiveText('entities.event.meta');
}

function archiveNoteIdsForFile(file)
{
    const reciprocal = (sampleData.notes || [])
        .filter(note => (note.linkedArchiveFileIds || []).includes(file.id))
        .map(note => note.id);
    return archiveUniqueIds([...(file.linkedNoteIds || []), ...reciprocal]);
}

function archiveFilesForSource(
    sourceId
)
{
    const source =
        archiveSourceById(
            sourceId
        );

    if (!source)
    {
        return [];
    }

    return sourceTargetIds(
        source.id,
        'file',
        source.projectId
    )
        .map(fileId =>
            archiveFileById(
                fileId,
                source.projectId
            )
        )
        .filter(Boolean);
}

function archiveConnectionIds(
    ownerType,
    ownerId,
    entityType
)
{
    if (ownerType === 'file')
    {
        const file =
            archiveFileById(
                ownerId
            );

        if (!file)
        {
            return [];
        }

        if (entityType === 'person')
        {
            return file.linkedPersonIds || [];
        }

        if (entityType === 'event')
        {
            return file.linkedEventIds || [];
        }

        if (entityType === 'note')
        {
            return archiveNoteIdsForFile(
                file
            );
        }

        if (entityType === 'place')
        {
            return archiveFilePlaceIds(file);
        }

        if (entityType === 'source')
        {
            return sourceIdsForTarget(
                'file',
                file.id,
                file.projectId
            );
        }
    }

    if (ownerType === 'source')
    {
        const source =
            archiveSourceById(
                ownerId
            );

        if (!source)
        {
            return [];
        }

        return sourceTargetIds(
            source.id,
            entityType,
            source.projectId
        );
    }

    return [];
}

// Interface noun forms for a linked record type (titles, counts, actions).
function archiveEntityText(type, key, options = undefined)
{
    return archiveText(`entities.${type}.${key}`, options);
}

function archiveEntityConfig(type)
{
    const projectId = currentProjectId();
    const configs = {
        person: {
            records: () => (sampleData.people || []).filter(person => !person.deleted && person.projectId === projectId),
            label: record => peopleDisplayPersonName(record) || archiveText('entities.person.fallback'),
            meta: record =>
                archiveFilePersonMeta(
                    record
                )
        },
        event: {
            records: () => (sampleData.events || []).filter(event => event.projectId === projectId),
            label: archiveEventLabel,
            meta: archiveEventMeta
        },
        note: {
            records: () => typeof getProjectNotes === 'function' ? getProjectNotes(projectId, { includeArchived: false }) : (sampleData.notes || []).filter(note => note.projectId === projectId && !note.archived),
            label: record => noteDisplayTitle(record),
            meta: record => noteExcerpt(record, 90) || archiveText('entities.note.meta')
        },
        place: {
            records: () => (sampleData.places || []).filter(place => place.projectId === projectId),
            label: record => placeLocalizedDisplayText(record) || archiveText('entities.place.fallback'),
            meta: record => (record?.alternativeNames || []).slice(0, 2).join(' · ') || archiveText('entities.place.meta')
        },
        photo: {
            records:
            () =>
                getProjectPhotos(
                    projectId
                ),

            label:
            record =>
                rpRecordPickerLabel('photo', record)
              || archiveText('entities.photo.fallback'),

            meta:
            record =>
                [
                    formatPhotoDate(
                        record
                    ),

                    record?.filename
                ]
                    .filter(Boolean)
                    .join(' · ')
              || archiveText('entities.photo.meta')
        },
        source: {
            records: archiveProjectSources,
            label: record => archiveSourceDisplayTitle(record),
            meta:
            record =>
                [
                    localizedSourceCategoryLabel(
                        record?.category,
                        ''
                    ),

                    archiveSourceDisplayField(record, 'providedBy')
                ]
                    .filter(Boolean)
                    .join(' · ')
              || archiveText('sources.record')
        },
        file: {
            records: archiveProjectFiles,
            label: record => record?.name || archiveText('files.untitled'),
            meta: record => [archiveFileTypeLabel(record), archiveFolderPath(record?.folderId)].filter(Boolean).join(' · ')
        }
    };
    return configs[type] || null;
}

function archiveConnectionRecord(
    type,
    id
)
{
    if (type === 'person')
    {
        return getPerson(
            id
        );
    }

    if (type === 'event')
    {
        return (
            sampleData.events || []
        ).find(event =>
            event.id === id
        ) || null;
    }

    if (type === 'note')
    {
        return typeof getNote
          === 'function'
            ? getNote(
                id,
                {
                    includeArchived:
                    true
                }
            )
            : (
                sampleData.notes || []
            ).find(note =>
                note.id === id
            ) || null;
    }

    if (type === 'place')
    {
        return getPlace(
            id
        );
    }

    if (type === 'photo')
    {
        return getPhoto(
            id,
            {
                projectId:
              currentProjectId()
            }
        );
    }

    if (type === 'source')
    {
        return archiveSourceById(
            id
        );
    }

    if (type === 'file')
    {
        return archiveFileById(
            id
        );
    }

    return null;
}

function archiveSyncNoteLink(
    noteId,
    entityType,
    entityId,
    shouldLink,
    changes
)
{
    if (entityType !== 'file')
    {
        return;
    }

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

    const nextIds =
        new Set(
            note.linkedArchiveFileIds
          || []
        );

    if (shouldLink)
    {
        nextIds.add(
            entityId
        );
    }
    else
    {
        nextIds.delete(
            entityId
        );
    }

    setNoteEntityLinks(
        note.id,
        'archiveFile',
        [...nextIds],
        {
            projectId:
            note.projectId,
            changes
        }
    );
}

function archiveSetConnection(
    ownerType,
    ownerId,
    entityType,
    entityId,
    shouldLink,
    changes = null
)
{
    if (!changes)
    {
        const result = archiveSetConnectionsAtomically([{ ownerType, ownerId, entityType, entityId, shouldLink }]);
        return result.ok && result.changedCount > 0;
    }

    if (
        ownerType === 'file'
        && entityType === 'source'
    )
    {
        const file =
            archiveFileById(
                ownerId
            );

        return Boolean(
            file
          && setSourceLink(
              entityId,
              'file',
              file.id,
              shouldLink,
              {
                  projectId:
                file.projectId,
                  notify: false
              }
          )
        );
    }

    if (ownerType === 'source')
    {
        const source =
            archiveSourceById(
                ownerId
            );

        if (
            !source
          || !SOURCE_LINK_TARGET_TYPES
              .includes(
                  entityType
              )
        )
        {
            return false;
        }

        return setSourceLink(
            source.id,
            entityType,
            entityId,
            shouldLink,
            {
                projectId:
              source.projectId,
                notify: false
            }
        );
    }

    if (ownerType !== 'file')
    {
        return false;
    }

    const file =
        archiveFileById(
            ownerId
        );

    const record =
        archiveConnectionRecord(
            entityType,
            entityId
        );

    if (
        !file
        || (
            shouldLink
          && !record
        )
        || (
            record?.projectId
          && file.projectId
          && record.projectId
            !== file.projectId
        )
    )
    {
        return false;
    }

    if (entityType === 'place')
    {
        const currentIds = archiveFilePlaceIds(file);
        if (!shouldLink && !currentIds.includes(entityId)) return false;
        if (!archiveSetFilePlaces(file, shouldLink
            ? [...currentIds, entityId]
            : currentIds.filter(id => id !== entityId), { notify: false })) return false;
    }
    else
    {
        const field =
            ({
                person:
              'linkedPersonIds',

                event:
              'linkedEventIds',

                note:
              'linkedNoteIds'
            })[entityType];

        if (!field)
        {
            return false;
        }

        const ids =
            new Set(
                file[field] || []
            );

        if (shouldLink)
        {
            ids.add(
                entityId
            );
        }
        else
        {
            ids.delete(
                entityId
            );
        }

        file[field] =
            [...ids];
        if (entityType === 'person' && !shouldLink && Object.hasOwn(file.personRegions || {}, entityId))
        {
            const regions = { ...file.personRegions };
            delete regions[entityId];
            file.personRegions = regions;
        }


        if (entityType === 'note')
        {
            archiveSyncNoteLink(
                entityId,
                'file',
                file.id,
                shouldLink,
                changes
            );
        }
    }

    file.updatedAt =
        new Date().toISOString();


    const savedIds =
        archiveConnectionIds(
            'file',
            file.id,
            entityType
        );

    return shouldLink
        ? savedIds.includes(
            entityId
        )
        : !savedIds.includes(
            entityId
        );
}

// Linking an event to a file or source also links the person it was chosen for,
// never every participant of the event.
function eventLinkWrites(ownerType, ownerId, { eventId, personIds = [] })
{
    return [eventId, ...personIds].map((entityId, index) => ({
        ownerType, ownerId, entityType: index ? 'person' : 'event', entityId, shouldLink: true
    }));
}

// Only real changes are written, so a file that already has the event does not gain its person,
// and removing an event leaves the people and places linked to the record.
function eventChangeWrites(ownerType, ownerId, changes)
{
    const linkedIds = new Set(archiveConnectionIds(ownerType, ownerId, 'event'));
    return changes.filter(({ eventId, linked }) => linked !== linkedIds.has(eventId))
        .flatMap(change => change.linked ? eventLinkWrites(ownerType, ownerId, change)
            : [{ ownerType, ownerId, entityType: 'event', entityId: change.eventId, shouldLink: false }]);
}

function archiveSetConnectionsAtomically(writes = [], changes = null)
{
    const pending = writes.map(write => ({
        ownerType: write?.ownerType || '',
        ownerId: String(write?.ownerId || '').trim(),
        entityType: write?.entityType || '',
        entityId: String(write?.entityId || '').trim(),
        shouldLink: write?.shouldLink !== false
    }));
    const snapshots = new Map();
    const snapshot = record =>
    {
        if (record && !snapshots.has(record)) snapshots.set(record, { ...record });
    };
    const valid = pending.every(write =>
    {
        const owner = archiveConnectionRecord(write.ownerType, write.ownerId);
        const record = archiveConnectionRecord(write.entityType, write.entityId);
        if (!owner || !write.entityType || !write.entityId || (write.shouldLink && !record)
            || (write.shouldLink && owner.projectId && record.projectId && owner.projectId !== record.projectId))
            return false;

        snapshot(owner);
        snapshot(record);
        if (write.ownerType === 'source' || (write.ownerType === 'file' && write.entityType === 'source'))
        {
            const targetType = write.ownerType === 'source' ? write.entityType : 'file';
            const targetId = write.ownerType === 'source' ? write.entityId : write.ownerId;
            for (const link of sourceLinksForTarget(targetType, targetId, owner.projectId))
                snapshot(archiveSourceById(link.sourceId, owner.projectId));
        }
        return true;
    });
    if (!valid) return { ok: false, changedCount: 0 };

    const beforeSourceLinks = sampleData.sourceLinks;
    const mutations = new Map();
    let changedCount = 0;
    let placeReferences = false;
    const restore = () =>
    {
        for (const [record, original] of snapshots)
        {
            for (const key of Object.keys(record))
                if (!Object.hasOwn(original, key)) delete record[key];
            Object.assign(record, original);
        }
        sampleData.sourceLinks = beforeSourceLinks;
    };

    const changedOwners = new Map();
    try
    {
        for (const write of pending)
        {
            const { ownerType, ownerId, entityType, entityId, shouldLink } = write;
            const wasLinked = archiveConnectionIds(ownerType, ownerId, entityType).includes(entityId);
            if (wasLinked === shouldLink) continue;
            if (!archiveSetConnection(ownerType, ownerId, entityType, entityId, shouldLink, mutations))
            {
                restore();
                return { ok: false, changedCount: 0 };
            }

            const owner = archiveConnectionRecord(ownerType, ownerId);
            const domains = ownerType === 'source' ? sourceLinkMutationDomains(entityType)
                : entityType === 'source' ? ['archive', 'sources'] : ['archive'];
            recordProjectMutation(mutations, owner?.projectId, ...domains);
            if (owner) changedOwners.set(`${ownerType}:${ownerId}`, { ownerType, ownerId, owner });
            changedCount++;
            if (entityType === 'place') placeReferences = true;
        }
    }
    catch (error)
    {
        restore();
        throw error;
    }

    if (typeof recordProjectActivity === 'function')
    {
        for (const entry of changedOwners.values())
        {
            const category = entry.ownerType === 'source' ? 'source' : 'archive-file';
            const label = entry.ownerType === 'source' ? entry.owner.title : entry.owner.name;
            recordProjectActivity({
                projectId: entry.owner.projectId,
                category,
                action: 'updated',
                module: 'Archive',
                targetId: entry.ownerId,
                targetType: category,
                label
            });
        }
    }
    if (changes)
    {
        for (const [projectId, domains] of mutations) recordProjectMutation(changes, projectId, ...domains);
    }
    else if (mutations.size) markPrototypeProjectsEdited(mutations, { placeReferences });

    return { ok: true, changedCount };
}

function archiveDocumentDateModel(file)
{
    return file?.documentDate || emptyGenealogyDate();
}

function archiveApplyDocumentPlace(
    file,
    placeId,
    relatedPlaceIds = archiveFilePlaceIds(file)
        .filter(id => id !== (file?.documentPlaceId || ''))
)
{
    const normalizedPlaceId = String(placeId || '').trim();
    file.documentPlaceId = normalizedPlaceId || null;
    file.linkedPlaceIds = archiveUniqueIds(
        relatedPlaceIds.filter(id => id && id !== normalizedPlaceId)
    );
}

// Name, document date and details are edited together in one Edit file dialog (#739), matching
// Albums' Edit photo, so the inspector underneath stays read-only and keeps its layout. Rename
// focuses the name and Edit the date. Nothing is saved unless the name and date are valid.
// Another module can edit a file in place (#1081): onSaved replaces the Archive render.
function openArchiveFileEditModal(fileId, { focus = 'name', returnFocus = null, onSaved = null } = {})
{
    const file = archiveFileById(fileId);
    if (!file) return;
    const descriptionSession = createLocalizedFieldSession('archiveFile', file, 'description', { projectId: file.projectId });
    const hasTranscript = archiveFileKind(file) === 'img';
    openModal(`<div class="modal archive-file-edit-modal" role="dialog" aria-modal="true" aria-labelledby="archiveFileEditTitle">
        <div class="modal-header">
          <div><h2 id="archiveFileEditTitle">${escapeHtml(archiveText('details.editFile'))}</h2><p data-user-content>${escapeHtml(file.name || archiveText('files.untitled'))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="archiveFileEditForm" novalidate>
          <div class="modal-body form-grid">
            <div class="field">
              <label for="archiveFileNameInput">${escapeHtml(archiveText('details.fileName'))}</label>
              <input id="archiveFileNameInput" maxlength="220" autocomplete="off" required value="${escapeHtml(file.name || '')}">
            </div>
            ${renderGenealogyDateField('archiveFileDocumentDate', archiveText('details.date'), archiveDocumentDateModel(file), {
                inputId: 'archiveFileDocumentDateInput',
                typeId: 'archiveFileDocumentDateType',
                defaultDateType: 'Exact date',
                className: 'genealogy-date-inline-range'
            })}
            <div class="field">
              <label for="archiveFileDescription">${escapeHtml(archiveText('details.description'))}</label>
              <textarea id="archiveFileDescription" maxlength="1200" placeholder="${escapeHtml(archiveText('details.addDetails'))}">${escapeHtml(descriptionSession.displayedValue || '')}</textarea>
            </div>
            ${hasTranscript ? `<div class="field">
              <label for="archiveFileTranscript">${escapeHtml(archiveText('details.transcript'))}</label>
              <textarea id="archiveFileTranscript" rows="6" placeholder="${escapeHtml(archiveText('details.addTranscript'))}">${escapeHtml(file.transcript || '')}</textarea>
            </div>` : ''}
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(archiveText('details.saveChanges'))}</button>
          </div>
        </form>
      </div>`);
    const modal = modalBackdrop.querySelector('.archive-file-edit-modal');
    bindGenealogyDateFields(modal);

    // Compare the date with the form's own first reading, so derived fields never make an
    // untouched date look changed.
    const dateKey = date => date && JSON.stringify(mediaDateFromGenealogyModel(date));
    const originalDate = dateKey(collectGenealogyDateField('archiveFileDocumentDate'));
    const readForm = () =>
    {
        const date = collectGenealogyDateField('archiveFileDocumentDate');
        const name = modal.querySelector('#archiveFileNameInput').value.trim();
        const transcript = hasTranscript ? modal.querySelector('#archiveFileTranscript').value.trim() : (file.transcript || '');
        return {
            name,
            nameChanged: name !== (file.name || ''),
            date,
            dateChanged: !date || dateKey(date) !== originalDate,
            description: resolveLocalizedFieldSession(modal.querySelector('#archiveFileDescription').value, descriptionSession,
                { clean: text => String(text ?? '').trim() }),
            transcript,
            transcriptChanged: transcript !== (file.transcript || '')
        };
    };
    const isDirty = () =>
    {
        const draft = readForm();
        return draft.nameChanged || draft.dateChanged || draft.description.changed || draft.transcriptChanged;
    };
    modalBackdrop.beforeClose = () =>
    {
        if (!modal.isConnected || !isDirty()) return true;
        openManageRelationshipsDiscardConfirm(() => closeModal({ force: true }), { message: archiveText('discard.fileDetails') });
        return false;
    };
    // The inspector re-renders on save, so return focus by id rather than by element.
    const returnId = returnFocus?.id;
    modalBackdrop.afterClose = () => returnId && document.getElementById(returnId)?.focus({ preventScroll: true });

    modal.querySelector('#archiveFileEditForm').addEventListener('submit', event =>
    {
        event.preventDefault();
        saveArchiveFileEdit(file, readForm(), modal, onSaved);
    });
    requestAnimationFrame(() =>
    {
        const field = modal.querySelector(focus === 'date' ? '#archiveFileDocumentDateInput' : '#archiveFileNameInput');
        field?.focus({ preventScroll: true });
        if (focus === 'name') field?.select();
    });
}

function saveArchiveFileEdit(file, draft, modal, onSaved = null)
{
    if (!draft.name)
    {
        modal.querySelector('#archiveFileNameInput')?.focus();
        showToast(archiveText('toasts.enterFileName'));
        return;
    }
    if (!draft.date)
    {
        modal.querySelector('#archiveFileDocumentDateInput')?.focus();
        showToast(archiveText('toasts.checkDate'));
        return;
    }
    if (!archiveFileById(file.id))
    {
        closeModal({ force: true });
        if (onSaved) onSaved(null);
        else renderArchive();
        return;
    }

    const changed = draft.nameChanged || draft.dateChanged || draft.description.changed || draft.transcriptChanged;
    if (draft.nameChanged) file.name = draft.name;
    // Store the canonical genealogy-date model.
    if (draft.dateChanged) file.documentDate = normalizeGenealogyDateInput(draft.date, draft.date.dateType || 'Exact date');
    if (draft.description.changed)
    {
        file.description = draft.description.value || '';
        markBuiltInSampleFieldAuthored(file, 'description');
    }
    if (draft.transcriptChanged)
    {
        if (draft.transcript) file.transcript = draft.transcript;
        else delete file.transcript;
    }
    closeModal({ force: true });
    if (!changed) return;

    file.updatedAt = new Date().toISOString();
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: file.projectId,
            category: 'archive-file',
            action: 'updated',
            module: 'Archive',
            targetId: file.id,
            targetType: 'archive-file',
            label: file.name
        });
    }
    markPrototypeSessionEdited();
    if (onSaved) onSaved(file);
    else renderArchive();
    showToast(archiveText(draft.nameChanged && !draft.dateChanged && !draft.description.changed && !draft.transcriptChanged ? 'toasts.fileRenamed' : 'toasts.fileUpdated'));
}

// Rename from a file's action menu selects the file, then opens the Edit file dialog on its name.
function beginArchiveFileRename(fileId)
{
    const file = archiveFileById(fileId);
    if (!file) return;
    state.archiveView = 'files';
    state.archiveSelectedFolderId = archiveFileFolderId(file);
    state.archiveSelectedFileId = file.id;
    state.archiveInspectorCollapsed = false;
    renderArchiveMain();
    openArchiveFileEditModal(file.id, { focus: 'name', returnFocus: document.getElementById('archiveRenameFile') });
}

