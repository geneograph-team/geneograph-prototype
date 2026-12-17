// Notes in collections (#986): the shared picker in membership mode, with the collections the
// note is already in first. For several notes a new collection is only created on Save.
function openNoteCollectionsModal(noteId, bulkAction = null)
{
    const bulk = Array.isArray(noteId);
    const notes = bulk ? resolveNotesBulkAction(bulkAction) : [getNote(noteId, { includeArchived: true })];
    if (!notes?.length || !notes[0]) return;
    const projectId = notes[0].projectId;
    const counts = new Map();
    notes.forEach(note => new Set(note.collectionIds || []).forEach(id => counts.set(id, (counts.get(id) || 0) + 1)));
    const pending = [];
    const collections = () => [...getProjectNoteCollections(projectId), ...pending];
    const description = collection => localizedBuiltInSampleField('noteCollection', collection, 'description', { projectId });
    const known = new Set(collections().map(collection => collection.id));
    const linked = [...counts].filter(([id]) => known.has(id));
    const currentNotes = () => bulk ? resolveNotesBulkAction(bulkAction) : [getNote(notes[0].id, { projectId, includeArchived: true })];
    return openResourcePicker({
        kind: 'collections', projectId, mode: 'manage',
        subtitle: bulk ? notesBulkCountText(notes.length)
            : notes[0].title ? localizedBuiltInSampleField('note', notes[0], 'title', { projectId }) : i18nT('shared:recordPicker.untitledNote'),
        existingIds: linked.filter(([, count]) => count === notes.length).map(([id]) => id),
        partialIds: linked.filter(([, count]) => count < notes.length).map(([id]) => id),
        records: collections, name: noteCollectionDisplayName,
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allCollections') }],
        searchText: collection => [collection.name, noteCollectionDisplayName(collection), collection.description, description(collection)].filter(Boolean).join(' '),
        describe: collection => ({ title: noteCollectionDisplayName(collection), description: description(collection), icon: icon.folder }),
        createLabel: notesText('collections.picker.new'),
        create: session => session.openForm(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rpCollectionCreateTitle"><form data-rp-collection-form>
            <div class="modal-header"><div><h2 id="rpCollectionCreateTitle">${escapeHtml(notesText('collections.picker.createTitle'))}</h2><p>${escapeHtml(notesText('collections.picker.createBody'))}</p></div>
              <button type="button" class="close-button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
            <div class="modal-body form-grid">
              <div class="field"><label for="rpCollectionName">${escapeHtml(notesText('collections.nameLabel'))}</label><input id="rpCollectionName" type="text" maxlength="120" required autocomplete="off" placeholder="${escapeHtml(notesText('collections.namePlaceholder'))}"></div>
              <div class="field"><label for="rpCollectionDescription">${escapeHtml(notesText('collections.descriptionLabel'))}</label><textarea id="rpCollectionDescription" maxlength="500" data-user-content placeholder="${escapeHtml(notesText('collections.descriptionPlaceholder'))}"></textarea></div>
              <p class="rp-error" data-rp-collection-error role="alert" hidden></p>
            </div>
            <div class="modal-footer"><button type="button" class="button secondary" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
              <button type="submit" class="button primary">${escapeHtml(notesText('collections.picker.createAndSelect'))}</button></div></form></div>`, root =>
        {
            const form = root.querySelector('[data-rp-collection-form]');
            const nameField = form.querySelector('#rpCollectionName');
            const descriptionField = form.querySelector('#rpCollectionDescription');
            modalBackdrop.beforeClose = () =>
            {
                if (!nameField.value.trim() && !descriptionField.value.trim()) return true;
                rpConfirmDiscard({ title: i18nT('shared:picker.discardChangesTitle'), message: i18nT('shared:picker.discardMembershipMessage'),
                    onDiscard: () => closeModal({ force: true }) });
                return false;
            };
            form.addEventListener('submit', event =>
            {
                event.preventDefault();
                const name = nameField.value.trim();
                if (!name || currentProjectId() !== projectId) return;
                if (collections().some(collection => [collection.name, noteCollectionDisplayName(collection)]
                    .some(value => String(value || '').trim().toLowerCase() === name.toLowerCase())))
                {
                    const error = form.querySelector('[data-rp-collection-error]');
                    error.textContent = notesText('collections.duplicateName');
                    error.hidden = false;
                    nameField.focus();
                    return;
                }
                const collection = { id: createRuntimeId('note-col'), projectId, name, description: descriptionField.value.trim() };
                if (bulk) pending.push(collection);
                else sampleData.noteCollections.push(collection);
                closeModal({ force: true });
                session.selectCreated([collection.id]);
            });
        }),
        validate: () => (currentProjectId() === projectId && currentNotes()?.length && Boolean(currentNotes()[0])) || rpRecordUnavailable(),
        commit: (ids, { changes }) =>
        {
            const decisions = new Map(changes.decisions.map(choice => [choice.id, choice.linked]));
            const targets = currentNotes();
            if ([...decisions.keys()].some(id => !collections().some(collection => collection.id === id))) return false;
            if (!bulk)
            {
                const next = new Set(targets[0].collectionIds || []);
                decisions.forEach((add, id) => add ? next.add(id) : next.delete(id));
                return Boolean(setNoteCollections(targets[0].id, [...next], { projectId }));
            }
            // Only new collections that were chosen are created; Cancel never creates them.
            const created = pending.filter(collection => decisions.get(collection.id) === true);
            sampleData.noteCollections.push(...created);
            if (typeof recordProjectActivity === 'function') created.forEach(collection => recordProjectActivity({ projectId,
                category: 'note-collection', action: 'created', module: 'Notes', targetId: collection.id, targetType: 'note-collection', label: collection.name }));
            const result = applyNotesBulkCollections(targets, decisions, projectId);
            if (result.changed || created.length) markPrototypeSessionEdited(projectId, ['notes'], { placeReferences: false });
            return result;
        },
        afterCommit: (ids, result, session) =>
        {
            if (bulk)
            {
                renderNotesPreservingInteraction({ focusSelector: '#notesBulk-collection' });
                showToast(notesText('bulk.affected', { count: result.changed }));
                return;
            }
            renderNotesPreservingInteraction();
            const { addedIds, removedIds } = session.getChanges();
            const message = rpLinkChangeMessage('collections', addedIds.length, removedIds.length);
            if (message) showToast(message);
        }
    });
}

function addNotesPlaceIdsFromRecord(
    record,
    target
)
{
    if (
        !record
        || !target
    )
    {
        return;
    }

    [
        record.placeId,
        record.birthPlaceId,
        record.deathPlaceId
    ]
        .filter(Boolean)
        .forEach(placeId =>
            target.add(placeId)
        );

    if (
        Array.isArray(
            record.placeIds
        )
    )
    {
        record.placeIds
            .filter(Boolean)
            .forEach(placeId =>
                target.add(placeId)
            );
    }
}

function notesSuggestedPlaceIds(
    note
)
{
    const placeIds =
        new Set();

    if (!note)
    {
        return placeIds;
    }

    (
        note.linkedPersonIds || []
    )
        .map(personId =>
            noteEntityById(
                'person',
                personId,
                note.projectId
            )
        )
        .filter(Boolean)
        .forEach(person =>
        {
            addNotesPlaceIdsFromRecord(
                person,
                placeIds
            );

            addNotesPlaceIdsFromRecord(
                person.birth,
                placeIds
            );

            addNotesPlaceIdsFromRecord(
                person.death,
                placeIds
            );

            (
                person.events || []
            ).forEach(event =>
                addNotesPlaceIdsFromRecord(
                    event,
                    placeIds
                )
            );

            (
                person.attributes || []
            ).forEach(attribute =>
                addNotesPlaceIdsFromRecord(
                    attribute,
                    placeIds
                )
            );
        });

    (
        note.linkedEventIds || []
    )
        .map(eventId =>
            noteEntityById(
                'event',
                eventId,
                note.projectId
            )
        )
        .filter(Boolean)
        .forEach(event =>
            addNotesPlaceIdsFromRecord(
                event,
                placeIds
            )
        );

    getPhotosForNote(
        note.id,
        {
            projectId:
            note.projectId
        }
    ).forEach(photo =>
        addNotesPlaceIdsFromRecord(
            photo,
            placeIds
        )
    );

    [
        [
            'source',
            noteEntityLinkedIds(
                note,
                'source'
            )
        ],
        [
            'archiveFile',
            note.linkedArchiveFileIds
        ]
    ].forEach(
        (
            [
                type,
                recordIds
            ]
        ) =>
        {
            (
                recordIds || []
            )
                .map(recordId =>
                    noteEntityById(
                        type,
                        recordId,
                        note.projectId
                    )
                )
                .filter(Boolean)
                .forEach(record =>
                    addNotesPlaceIdsFromRecord(
                        record,
                        placeIds
                    )
                );
        }
    );

    return placeIds;
}

function setArchiveFileConnectionIds(
    fileId,
    entityType,
    nextIds
)
{
    const file =
        archiveFileById(
            fileId
        );

    if (!file)
    {
        return false;
    }

    if (
        ![
            'person',
            'event',
            'note',
            'source',
            'place'
        ].includes(entityType)
    )
    {
        return false;
    }

    const currentIds =
        new Set(
            archiveConnectionIds(
                'file',
                file.id,
                entityType
            )
        );

    const normalizedNextIdList =
        archiveUniqueIds(
            nextIds
        );

    const nextRecords =
        normalizedNextIdList.map(id =>
            archiveConnectionRecord(
                entityType,
                id
            )
        );

    if (
        nextRecords.some(record =>
            !record
          || (
              file.projectId
            && record.projectId
            && file.projectId
              !== record.projectId
          )
        )
    )
    {
        return false;
    }

    const normalizedNextIds =
        new Set(
            normalizedNextIdList
        );

    if (
        entityType === 'place'
        && normalizedNextIds.size > 1
    )
    {
        return false;
    }

    const writes = [
        ...[...currentIds]
            .filter(recordId =>
                !normalizedNextIds.has(
                    recordId
                )
            )
            .map(recordId => ({
                ownerType: 'file',
                ownerId: file.id,
                entityType,
                entityId: recordId,
                shouldLink: false
            })),

        ...[...normalizedNextIds]
            .filter(recordId =>
                !currentIds.has(
                    recordId
                )
            )
            .map(recordId => ({
                ownerType: 'file',
                ownerId: file.id,
                entityType,
                entityId: recordId,
                shouldLink: true
            }))
    ];

    const changes = new Map();
    const committed =
        archiveSetConnectionsAtomically(
            writes, changes
        );

    if (!committed.ok)
    {
        return false;
    }

    const savedIds =
        new Set(
            archiveConnectionIds(
                'file',
                file.id,
                entityType
            )
        );

    const saved =
        savedIds.size === normalizedNextIds.size
        && [...normalizedNextIds].every(id => savedIds.has(id));

    if (saved && entityType === 'person'
        && Object.keys(file.personRegions || {}).some(id => !savedIds.has(id)))
    {
        file.personRegions = Object.fromEntries(
            Object.entries(file.personRegions).filter(([personId]) => savedIds.has(personId))
        );
        recordProjectMutation(changes, file.projectId, 'archive');
    }
    markPrototypeProjectsEdited(changes, { placeReferences: entityType === 'place' });

    return saved;
}

function archiveFileSuggestedPersonIds(
    file
)
{
    if (!file)
    {
        return [];
    }

    const eventPersonIds =
        (
            file.linkedEventIds
          || []
        ).flatMap(eventId =>
        {
            const event =
                archiveConnectionRecord(
                    'event',
                    eventId
                );

            return placeInspectorEventOwnerIds(
                event
            );
        });

    const sourcePersonIds =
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
        );

    return archiveUniqueIds([
        ...eventPersonIds,
        ...sourcePersonIds
    ]);
}

