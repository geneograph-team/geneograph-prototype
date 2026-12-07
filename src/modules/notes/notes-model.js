let runtimeIdSequence = 0;

function createRuntimeId(
    prefix
)
{
    runtimeIdSequence += 1;

    const randomPart =
        typeof crypto !== 'undefined'
        && typeof crypto.randomUUID
          === 'function'
            ? crypto.randomUUID()
                .replaceAll('-', '')
                .slice(0, 10)
            : Math.random()
                .toString(36)
                .slice(2, 12);

    return `${prefix}-${
        Date.now().toString(36)
    }-${runtimeIdSequence.toString(36)}-${
        randomPart
    }`;
}

function noteTimestamp(
    note,
    field = 'updatedAt'
)
{
    const timestamp =
        Date.parse(
            note?.[field] || ''
        );

    return Number.isFinite(timestamp)
        ? timestamp
        : 0;
}

function getProjectNotes(
    projectId =
        currentProjectId(),
    {
        includeArchived = false
    } = {}
)
{
    return (
        sampleData.notes || []
    )
        .filter(note =>
            note.projectId
            === projectId
          && (
              includeArchived
            || !note.archived
          )
        )
        .slice()
        .sort(
            (first, second) =>
                noteTimestamp(
                    second,
                    'updatedAt'
                )
            - noteTimestamp(
                first,
                'updatedAt'
            )
        );
}

function getNote(
    noteId,
    {
        projectId =
            currentProjectId(),
        includeArchived = true
    } = {}
)
{
    const note =
        (
            sampleData.notes || []
        ).find(
            item =>
                item.id === noteId
        )
        || null;

    if (
        !note
        || (
            projectId
          && note.projectId
            !== projectId
        )
        || (
            !includeArchived
          && note.archived
        )
    )
    {
        return null;
    }

    return note;
}

function getProjectNoteCollections(
    projectId =
        currentProjectId()
)
{
    return (
        sampleData.noteCollections
        || []
    ).filter(
        collection =>
            collection.projectId
            === projectId
    );
}

function getNoteCollection(
    collectionId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const collection =
        (
            sampleData.noteCollections
          || []
        ).find(
            item =>
                item.id
              === collectionId
        )
        || null;

    if (
        !collection
        || (
            projectId
          && collection.projectId
            !== projectId
        )
    )
    {
        return null;
    }

    return collection;
}

function getCollectionsForNote(
    noteId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived: true
            }
        );

    if (!note)
    {
        return [];
    }

    return (
        note.collectionIds || []
    )
        .map(collectionId =>
            getNoteCollection(
                collectionId,
                {
                    projectId:
                note.projectId
                }
            )
        )
        .filter(Boolean);
}

function getNotesForCollection(
    collectionId,
    {
        projectId =
            currentProjectId(),
        includeArchived = false
    } = {}
)
{
    const collection =
        getNoteCollection(
            collectionId,
            {
                projectId
            }
        );

    if (!collection)
    {
        return [];
    }

    return getProjectNotes(
        collection.projectId,
        {
            includeArchived
        }
    ).filter(note =>
        (
            note.collectionIds || []
        ).includes(
            collection.id
        )
    );
}

const NOTE_ENTITY_TYPES =
    Object.freeze({
        person: Object.freeze({
            field:
            'linkedPersonIds',

            sectionKey:
            'people',

            iconSvg:
            icon.people,

            chipTone:
            'people',

            contextLabel:
            'Person',

            title:
            'People',

            singular:
            'person',

            plural:
            'people',

            records:
            projectId =>
                (
                    sampleData.people || []
                ).filter(
                    person =>
                        person.projectId
                    === projectId
                  && !person.deleted
                ),

            label:
            record =>
                personResourceDisplayName(
                    record
                )
              || 'Unnamed person',

            meta:
            record =>
            {
                const dates = [
                    formatGenealogyDateLabel(
                        record.birth
                    ),

                    formatGenealogyDateLabel(
                        record.death
                    )
                ]
                    .filter(Boolean)
                    .join(' – ');

                return (
                    dates
                || 'Person record'
                );
            },

            open:
            record =>
            {
                openPlaceInspectorPerson(
                    record.id
                );
            }
        }),

        place: Object.freeze({
            field:
            'linkedPlaceIds',

            sectionKey:
            'places',

            iconSvg:
            icon.mapPin,

            chipTone:
            'places',

            contextLabel:
            'Place',

            title:
            'Places',

            singular:
            'place',

            plural:
            'places',

            records:
            projectId =>
                (
                    sampleData.places || []
                ).filter(
                    place =>
                        place.projectId
                    === projectId
                ),

            label:
            record =>
                placeDisplayText(
                    record
                )
              || 'Unnamed place',

            meta:
            () =>
                'Place record',

            open:
            record =>
            {
                state.activeModule =
                    'Places';

                state.placesView =
                    'all';

                state.selectedPlaceId =
                    record.id;

                state.placesInspectorCollapsed =
                    false;

                render();
            }
        }),

        event: Object.freeze({
            field:
            'linkedEventIds',

            sectionKey:
            'events',

            iconSvg:
            icon.calendar,

            chipTone:
            'events',

            contextLabel:
            'Event',

            title:
            'Events',

            singular:
            'event',

            plural:
            'events',

            records:
            projectId =>
                (
                    sampleData.events || []
                ).filter(
                    event =>
                        event.projectId
                    === projectId
                ),

            label:
            record =>
                record.title
              || record.typeLabel
              || record.type
              || 'Event',

            meta:
            record =>
                [
                    timelineDateLabel(
                        record
                    ),

                    record.placeId
                        ? getPlaceDisplay(
                            record.placeId
                        )
                        : record.placeText
                ]
                    .filter(Boolean)
                    .join(' · ')
              || 'Event record',

            open:
            record =>
            {
                const owner =
                    placeInspectorEventOwnerIds(
                        record
                    )
                        .map(personId =>
                            getPerson(
                                personId
                            )
                        )
                        .find(person =>
                            person
                    && !person.deleted
                    && (
                        !record.projectId
                      || person.projectId
                        === record.projectId
                    )
                        );

                if (!owner)
                {
                    showToast(
                        'This event has no valid person owner.'
                    );

                    return;
                }

                openPlaceInspectorPerson(
                    owner.id
                );
            }
        }),

        photo: Object.freeze({
            field:
            'linkedPhotoIds',

            sectionKey:
            'photos',

            iconSvg:
            icon.image,

            chipTone:
            'photos',

            contextLabel:
            'Photo',

            title:
            'Photos',

            singular:
            'photo',

            plural:
            'photos',

            records:
            projectId =>
                getProjectPhotos(
                    projectId
                ),

            label:
            record =>
                record.title
              || record.filename
              || 'Untitled photo',

            meta:
            record =>
                [
                    formatPhotoDate(
                        record
                    ),

                    getPlaceDisplay(
                        record.placeId
                    )
                || record.placeText
                ]
                    .filter(Boolean)
                    .join(' · ')
              || 'Photo',

            open:
            record =>
            {
                openAlbumsForPhoto(
                    record.id
                );
            }
        }),

        source: Object.freeze({
            field:
            null,

            sectionKey:
            'sources',

            iconSvg:
            icon.archive,

            chipTone:
            'sources',

            contextLabel:
            'Source',

            title:
            'Sources',

            singular:
            'source',

            plural:
            'sources',

            records:
            projectId =>
                (
                    sampleData.sources || []
                ).filter(
                    source =>
                        source.projectId
                    === projectId
                ),

            label:
            record =>
                record.title
              || record.name
              || record.citation
              || record.id,

            meta:
            record =>
                [
                    record.providedBy,
                    record.reference
                ]
                    .filter(Boolean)
                    .join(' · ')
              || 'Source record',

            open:
            record =>
            {
                state.activeModule =
                    'Archive';

                state.archiveView =
                    'sources';

                state.archiveSelectedSourceId =
                    record.id;

                state.archiveInspectorCollapsed =
                    false;

                render();
            }
        }),

        archiveFile: Object.freeze({
            field:
            'linkedArchiveFileIds',

            sectionKey:
            'files',

            iconSvg:
            icon.file,

            chipTone:
            'files',

            contextLabel:
            'File',

            title:
            'Archive',

            singular:
            'file',

            plural:
            'files',

            records:
            projectId =>
                (
                    sampleData.archiveFiles
                || []
                ).filter(
                    file =>
                        !file.deleted
                  && (
                      !file.projectId
                    || file.projectId
                      === projectId
                  )
                ),

            label:
            record =>
                record.name
              || record.title
              || record.id,

            meta:
            record =>
                record.type
              || record.kind
              || 'Archive file',

            open:
            record =>
            {
                openPlaceInspectorArchiveFile(
                    record.id
                );
            }
        })
    });

function getNoteEntityConfig(
    type
)
{
    return (
        NOTE_ENTITY_TYPES[type]
        || null
    );
}

function noteEntityLinkedIds(
    note,
    type
)
{
    const config =
        getNoteEntityConfig(
            type
        );

    if (!note || !config)
    {
        return [];
    }

    if (type === 'source')
    {
        return sourceIdsForTarget(
            'note',
            note.id,
            note.projectId
        );
    }

    return normalizeCentralNoteIdArray(
        note[config.field] || []
    );
}

function noteEntityRecordsForNote(
    note,
    type
)
{
    if (
        !note
        || !getNoteEntityConfig(type)
    )
    {
        return [];
    }

    return noteEntityLinkedIds(
        note,
        type
    )
        .map(id =>
            noteEntityById(
                type,
                id,
                note.projectId
            )
        )
        .filter(Boolean);
}

function noteEntityRecords(
    type,
    projectId =
        currentProjectId()
)
{
    const config =
        getNoteEntityConfig(type);

    if (!config)
    {
        return [];
    }

    return config
        .records(projectId)
        .slice()
        .sort(
            (
                first,
                second
            ) =>
                config
                    .label(first)
                    .localeCompare(
                        config.label(second)
                    )
        );
}

function noteEntityById(
    type,
    id,
    projectId =
        currentProjectId()
)
{
    if (!id)
    {
        return null;
    }

    const config =
        getNoteEntityConfig(type);

    if (!config)
    {
        return null;
    }

    return (
        config
            .records(projectId)
            .find(
                record =>
                    record.id === id
            )
        || null
    );
}

function noteEntityLabel(
    type,
    record
)
{
    const config =
        getNoteEntityConfig(type);

    return (
        config && record
            ? config.label(record)
            : ''
    );
}

function noteEntityMeta(
    type,
    record
)
{
    const config =
        getNoteEntityConfig(type);

    return (
        config && record
            ? config.meta(record)
            : ''
    );
}

function openNoteEntity(
    type,
    record
)
{
    const config =
        getNoteEntityConfig(type);

    if (!config || !record)
    {
        return;
    }

    config.open(record);
}

function getNotesForEntity(
    type,
    id,
    {
        projectId =
            currentProjectId(),

        includeArchived =
            false
    } = {}
)
{
    const record =
        noteEntityById(
            type,
            id,
            projectId
        );

    if (!record)
    {
        return [];
    }

    return getProjectNotes(
        projectId,
        {
            includeArchived
        }
    ).filter(note =>
        noteEntityLinkedIds(
            note,
            type
        ).includes(
            id
        )
    );
}

function getNotesForPhoto(
    photoId,
    options = {}
)
{
    return getNotesForEntity(
        'photo',
        photoId,
        options
    );
}

function getPhotosForNote(
    noteId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived: true
            }
        );

    if (!note)
    {
        return [];
    }

    return (
        note.linkedPhotoIds || []
    )
        .map(photoId =>
            getPhoto(
                photoId,
                {
                    projectId:
                note.projectId
                }
            )
        )
        .filter(Boolean);
}

/*
      Shared mutation path for every
      Note-to-entity relationship.
    */
function setNoteEntityLinks(
    noteId,
    type,
    linkedIds,
    {
        projectId =
            currentProjectId(),

        touchUpdatedAt =
            true,

        refreshPreview =
            true,
        changes = null,
        pendingPerson = null
    } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived:
              true
            }
        );

    const config =
        getNoteEntityConfig(
            type
        );

    if (!note || !config)
    {
        return null;
    }

    // Validation only needs membership, not sorted display labels.
    const validIds = type === 'person'
        ? projectPeopleIndex(acquireProjectReadModel(note.projectId)).eligibleById
        : new Set(noteEntityRecords(type, note.projectId).map(record => record.id));

    const nextIds =
        normalizeCentralNoteIdArray(
            linkedIds
        ).filter(id =>
            validIds.has(id) || (type === 'person' && pendingPerson?.id === id
                && pendingPerson.projectId === note.projectId && !pendingPerson.deleted)
        );

    const currentIds =
        noteEntityLinkedIds(
            note,
            type
        );

    const unchanged =
        nextIds.length
          === currentIds.length
        && nextIds.every(
            (
                id,
                index
            ) =>
                id === currentIds[index]
        );

    if (unchanged)
    {
        return note;
    }

    if (type === 'source')
    {
        const savedIds =
            setSourceIdsForTarget(
                'note',
                note.id,
                nextIds,
                {
                    projectId:
                note.projectId,
                    notify: false
                }
            );

        if (!savedIds)
        {
            return null;
        }
    }
    else
    {
        note[config.field] =
            nextIds;
    }

    if (touchUpdatedAt)
    {
        const domains = type === 'source' ? ['notes', 'sources'] : ['notes'];
        const placeReferences = type === 'place';
        if (changes)
        {
            note.updatedAt = new Date().toISOString();
            recordProjectMutation(changes, note.projectId, ...domains);
        }
        else if (
            state.activeModule === 'Notes'
          && state.selectedNoteId
            === note.id
        )
        {
            touchNote(
                note,
                {
                    refreshPreview, domains, placeReferences
                }
            );
        }
        else
        {
            note.updatedAt =
                new Date().toISOString();
            if (typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId: note.projectId,
                    category: 'note',
                    action: 'updated',
                    module: 'Notes',
                    targetId: note.id,
                    targetType: 'note',
                    label: note.title || 'Untitled note',
                    labelKey: note.title ? '' : 'Untitled note'
                });
            }
            markPrototypeSessionEdited(note.projectId, domains, { placeReferences });
        }
    }

    return note;
}

function setNotePhotoLinks(
    noteId,
    photoIds,
    options = {}
)
{
    return setNoteEntityLinks(
        noteId,
        'photo',
        photoIds,
        options
    );
}

function removePhotosFromAllNotes(
    photoIds
)
{
    const ids =
        new Set(
            (
                Array.isArray(photoIds)
                    ? photoIds
                    : [photoIds]
            ).filter(Boolean)
        );

    if (!ids.size)
    {
        return;
    }

    const now =
        new Date()
            .toISOString();

    sampleData.notes.forEach(
        note =>
        {
            const current =
                note.linkedPhotoIds || [];

            const next =
                current.filter(
                    photoId =>
                        !ids.has(photoId)
                );

            if (
                next.length
              === current.length
            )
            {
                return;
            }

            note.linkedPhotoIds =
                next;

            note.updatedAt =
                now;
        }
    );
}

function clearNotesContext()
{
    state.notesContext =
        null;
}

function setNotesContext(
    type,
    id,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const record =
        noteEntityById(
            type,
            id,
            projectId
        );

    if (!record)
    {
        clearNotesContext();

        return null;
    }

    state.notesContext = {
        type,
        id:
          record.id,

        projectId
    };

    return record;
}

function activeNotesContext()
{
    const context =
        state.notesContext;

    if (!context)
    {
        return null;
    }

    if (
        context.projectId
          !== currentProjectId()
    )
    {
        clearNotesContext();

        return null;
    }

    const config =
        getNoteEntityConfig(
            context.type
        );

    const record =
        noteEntityById(
            context.type,
            context.id,
            context.projectId
        );

    if (!config || !record)
    {
        clearNotesContext();

        return null;
    }

    return {
        ...context,

        field:
          config.field,

        label:
          config.contextLabel,

        name:
          config.label(record),

        record
    };
}

function getNotesForContext(
    type,
    id,
    options = {}
)
{
    return getNotesForEntity(
        type,
        id,
        options
    );
}

function openNotesForContext(
    type,
    id
)
{
    const record =
        setNotesContext(
            type,
            id
        );

    if (!record)
    {
        return;
    }

    state.activeModule =
        'Notes';

    state.notesView =
        'all';

    state.notesActiveCollectionId =
        null;

    state.selectedNoteId =
        null;

    state.notesSearch =
        '';

    state.notesRightCollapsed =
        true;

    render();
}

function openCentralNoteFromContext(
    noteId,
    {
        type = '',
        id = ''
    } = {}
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

    appNavigationMarkIntent();

    state.activeModule =
        'Notes';

    clearNotesContext();

    const config =
        getNoteEntityConfig(type);

    if (
        config
        && id
        && noteEntityLinkedIds(
            note,
            type
        ).includes(id)
    )
    {
        setNotesContext(
            type,
            id,
            {
                projectId:
              note.projectId
            }
        );
    }

    state.notesView =
        note.archived
            ? 'archived'
            : 'all';

    state.notesActiveCollectionId =
        null;

    state.selectedNoteId =
        note.id;

    state.notesSearch =
        '';

    state.notesRightCollapsed =
        false;

    state.notesMobilePane =
        'editor';

    render();
}

function openNewNoteForContext(
    type,
    id
)
{
    const record =
        noteEntityById(
            type,
            id
        );

    if (!record)
    {
        return null;
    }

    return createCentralNote({
        contextType:
          type,

        contextId:
          record.id
    });
}


function getRelatedNotes(
    noteId,
    {
        projectId =
            currentProjectId(),
        includeArchived = false
    } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived: true
            }
        );

    if (!note)
    {
        return [];
    }

    const relatedIds =
        new Set(
            note.relatedNoteIds || []
        );

    return getProjectNotes(
        note.projectId,
        {
            includeArchived
        }
    ).filter(relatedNote =>
        relatedIds.has(
            relatedNote.id
        )
    );
}

function noteExcerpt(
    note,
    maxLength = 160
)
{
    const text =
        String(
            localizedNoteBodyText(note?.body || '', note?.projectId, note)
        )
            .replace(/\s+/g, ' ')
            .trim();

    if (
        !text
        || text.length <= maxLength
    )
    {
        return text;
    }

    const draft =
        text.slice(
            0,
            maxLength + 1
        );

    const boundary =
        draft.lastIndexOf(' ');

    const clipped =
        boundary > maxLength * 0.65
            ? draft.slice(0, boundary)
            : draft.slice(0, maxLength);

    return `${clipped.trim()}…`;
}

function noteExternalEntityCount(
    note
)
{
    return Object.keys(
        NOTE_ENTITY_TYPES
    ).reduce(
        (
            total,
            type
        ) =>
            total
          + new Set(
              noteEntityLinkedIds(
                  note,
                  type
              )
          ).size,

        0
    );
}

function formatNoteUpdatedAt(
    note
)
{
    const timestamp =
        Date.parse(
            note?.updatedAt || ''
        );

    if (
        !Number.isFinite(timestamp)
    )
    {
        return 'Unknown date';
    }

    return new Intl.DateTimeFormat(
        state.language === 'ru' ? 'ru-RU' : 'en-GB',
        {
            dateStyle: 'medium'
        }
    ).format(
        new Date(timestamp)
    );
}

function applyNotesBulkCollections(notes, decisions, projectId)
{
    const validIds = new Set(getProjectNoteCollections(projectId).map(collection => collection.id));
    let changed = 0, added = 0, removed = 0;
    const timestamp = new Date().toISOString();
    for (const note of notes)
    {
        if (note.projectId !== projectId) continue;
        const ids = new Set(note.collectionIds);
        let dirty = false;
        for (const [id, linked] of decisions)
        {
            if (!validIds.has(id)) continue;
            if (linked && !ids.has(id)) { ids.add(id); added++; dirty = true; }
            else if (!linked && ids.delete(id)) { removed++; dirty = true; }
        }
        if (!dirty) continue;
        note.collectionIds = [...ids];
        note.updatedAt = timestamp;
        changed++;
    }
    return { changed, added, removed };
}

function setNoteCollections(
    noteId,
    collectionIds,
    {
        projectId =
            currentProjectId(),
        touchUpdatedAt = true
    } = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId,
                includeArchived: true
            }
        );

    if (!note)
    {
        return null;
    }

    const validCollectionIds =
        new Set(
            getProjectNoteCollections(
                note.projectId
            ).map(
                collection =>
                    collection.id
            )
        );

    const nextCollectionIds =
        normalizeCentralNoteIdArray(
            Array.isArray(collectionIds)
                ? collectionIds
                : []
        ).filter(collectionId =>
            validCollectionIds.has(
                collectionId
            )
        );

    const unchanged =
        nextCollectionIds.length
          === note.collectionIds.length
        && nextCollectionIds.every(
            (
                collectionId,
                index
            ) =>
                collectionId
              === note.collectionIds[
                  index
              ]
        );

    if (unchanged)
    {
        return note;
    }

    note.collectionIds =
        nextCollectionIds;
    if (touchUpdatedAt)
    {
        note.updatedAt =
            new Date().toISOString();
        if (typeof recordProjectActivity === 'function')
        {
            recordProjectActivity({
                projectId: note.projectId,
                category: 'note',
                action: 'updated',
                module: 'Notes',
                targetId: note.id,
                targetType: 'note',
                label: note.title || 'Untitled note',
                labelKey: note.title ? '' : 'Untitled note'
            });
        }
        markPrototypeSessionEdited(note.projectId, ['notes'], { placeReferences: false });
    }

    return note;
}

function removeNoteFromCollection(
    noteId,
    collectionId,
    options = {}
)
{
    const note =
        getNote(
            noteId,
            {
                projectId:
              options.projectId
              || currentProjectId(),
                includeArchived: true
            }
        );

    if (!note)
    {
        return null;
    }

    return setNoteCollections(
        note.id,
        note.collectionIds.filter(
            id =>
                id !== collectionId
        ),
        options
    );
}

function rememberNotesEditorContent(note)
{
    notesRichTextRuntime.content = { note, body: note.body, delta: note.bodyDelta, format: note.bodyFormat, language: state.language };
}

function notesEditorContentMatches(note)
{
    const content = notesRichTextRuntime.content;
    return content?.note === note && content.body === note.body && content.delta === note.bodyDelta
        && content.format === note.bodyFormat && content.language === state.language;
}

function bindNotesHistoryControls(instance, toolbar)
{
    const undo = toolbar.querySelector('[data-notes-history="undo"]');
    const redo = toolbar.querySelector('[data-notes-history="redo"]');
    if (!undo || !redo) return () => {};
    const sync = () =>
    {
        const active = notesRichTextRuntime.instance === instance;
        undo.disabled = !active || !instance.history.stack.undo.length;
        redo.disabled = !active || !instance.history.stack.redo.length;
    };
    const preserveSelection = event => event.preventDefault();
    const invoke = kind =>
    {
        if (notesRichTextRuntime.instance !== instance || !instance.history.stack[kind].length) return;
        instance.history[kind]();
        sync();
    };
    const undoClick = () => invoke('undo');
    const redoClick = () => invoke('redo');
    undo.addEventListener('mousedown', preserveSelection);
    redo.addEventListener('mousedown', preserveSelection);
    undo.addEventListener('click', undoClick);
    redo.addEventListener('click', redoClick);
    // Quill History processes editor-change before text-change; stack state is then current.
    instance.on('text-change', sync);
    sync();
    return () =>
    {
        instance.off('text-change', sync);
        undo.removeEventListener('mousedown', preserveSelection);
        redo.removeEventListener('mousedown', preserveSelection);
        undo.removeEventListener('click', undoClick);
        redo.removeEventListener('click', redoClick);
        undo.disabled = redo.disabled = true;
    };
}

function destroyNotesRichTextEditor()
{
    if (typeof closeGeneoRichTextColorPicker === 'function')
        closeGeneoRichTextColorPicker(notesRichTextRuntime.instance);
    notesRichTextRuntime.historyCleanup?.();
    notesRichTextRuntime.historyCleanup = null;
    notesRichTextRuntime.content = null;
    notesRichTextRuntime.localizedBodySession = null;
    const instance =
        notesRichTextRuntime
            .instance;

    if (
        instance
        && notesRichTextRuntime
            .textChangeHandler
    )
    {
        instance.off(
            'text-change',
            notesRichTextRuntime
                .textChangeHandler
        );
    }

    if (
        instance
        && notesRichTextRuntime
            .selectionChangeHandler
    )
    {
        instance.off(
            'selection-change',
            notesRichTextRuntime
                .selectionChangeHandler
        );
    }

    notesRichTextRuntime.instance =
        null;

    notesRichTextRuntime.noteId =
        '';

    notesRichTextRuntime.toolbarElement =
        null;

    notesRichTextRuntime.editorElement =
        null;

    notesRichTextRuntime.fallbackElement =
        null;

    notesRichTextRuntime.textChangeHandler =
        null;

    notesRichTextRuntime.selectionChangeHandler =
        null;

    notesRichTextRuntime.lastSelection =
        null;

    notesRichTextRuntime.initializing =
        false;

    notesRichTextRuntime.fallbackActive =
        false;
}

function plainTextFromQuill(
    instance
)
{
    if (!instance)
    {
        return '';
    }

    const text =
        String(
            instance.getText() || ''
        );

    return text.endsWith('\n')
        ? text.slice(0, -1)
        : text;
}

// Use Quill's original palette and formatting/history API, with the
// shared confirmation transaction rather than immediate native picking.
function bindRichTextColorPickers(instance, toolbar)
{
    for (const [format, label, defaultColor, resetLabel] of [
        ['color', 'Text color', '#000000', 'Default text color'],
        ['background', 'Highlight color', '#FFFFFF', 'No highlight']
    ])
    {
        const picker = toolbar.querySelector('.ql-picker.ql-' + format);
        const opener = picker?.querySelector('.ql-picker-label');
        if (!opener) continue;
        const palette = [...picker.querySelectorAll('.ql-picker-item')]
            .map(item => item.dataset.value)
            .filter(value => /^#[0-9a-f]{6}$/i.test(value || ''))
            .map(color => ({ color: color.toUpperCase(), name: color.toUpperCase() }));
        if (!palette.length) continue;
        opener.setAttribute('aria-controls', 'geneoPaintPopover');
        const open = event =>
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (geneoPaintRuntime.opener === opener && geneoPaintRuntime.popover)
            {
                closeGeneoPaintPopover();
                return;
            }
            if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
            const range = instance.getSelection(true);
            if (!range) return;
            const value = instance.getFormat(range.index, range.length)[format];
            const contents = JSON.stringify(instance.getContents());
            const formatAtOpen = JSON.stringify(value);
            const isCurrent = () =>
            {
                if (!opener.isConnected || !instance.root.isConnected
                    || contents !== JSON.stringify(instance.getContents())
                    || formatAtOpen !== JSON.stringify(instance.getFormat(range.index, range.length)[format])) return false;
                const current = instance.getSelection();
                return !current || (current.index === range.index && current.length === range.length);
            };
            openGeneoDraftColorPicker({
                id: toolbar.id + '-' + format, label: t(label), defaultColor,
                color: Array.isArray(value) ? value[0] : value,
                palette, resetLabel, resetActive: !value, mixed: Array.isArray(value), editor: instance, isCurrent,
                onApply: next =>
                {
                    if (!isCurrent()) return;
                    const history = instance.getModule('history');
                    history?.cutoff();
                    instance.setSelection(range.index, range.length, 'silent');
                    instance.format(format, next, 'user');
                    history?.cutoff();
                }
            }, opener);
        };
        // Quill's label normally opens its palette on mousedown. Consume
        // this path before its listener while retaining the text range.
        opener.addEventListener('mousedown', event =>
        {
            event.preventDefault();
            event.stopImmediatePropagation();
        }, true);
        opener.addEventListener('click', open, true);
        opener.addEventListener('keydown', event =>
        {
            if (event.key === 'Enter' || event.key === ' ') open(event);
        }, true);
    }
}

function createRichTextQuill({
    editorHost,
    toolbar,
    bounds,
    placeholder =
        'Start writing…',

    toolbarLabel =
        'Text formatting',

    editorLabel =
        'Rich text'
})
{
    if (
        !editorHost
        || !toolbar
        || typeof window.Quill
          !== 'function'
    )
    {
        return null;
    }

    const instance =
        new window.Quill(
            editorHost,
            {
                theme: 'snow',

                placeholder: t(placeholder),

                bounds,

                formats: [
                    'header',
                    'size',

                    'bold',
                    'italic',
                    'underline',
                    'strike',

                    'color',
                    'background',

                    'blockquote',
                    'list',
                    'align',
                    'indent',

                    'link'
                ],

                modules: {
                    toolbar: {
                        container:
                  toolbar
                    },

                    history: {
                        delay: 1000,
                        maxStack: 100,
                        userOnly: true
                    }
                }
            }
        );

    prepareRichTextAccessibility(
        instance,
        toolbar,
        {
            toolbarLabel,
            editorLabel
        }
    );

    configureRichTextLinkControl(
        instance
    );
    bindRichTextColorPickers(instance, toolbar);

    return instance;
}

function prepareRichTextAccessibility(
    instance,
    toolbar,
    {
        toolbarLabel =
            'Text formatting',

        editorLabel =
            'Rich text'
    } = {}
)
{
    if (!instance || !toolbar)
    {
        return;
    }

    toolbar.setAttribute(
        'role',
        'toolbar'
    );

    toolbar.setAttribute(
        'aria-label',
        toolbarLabel
    );

    const controlLabels = [
        [
            'button.ql-bold',
            'Bold'
        ],

        [
            'button.ql-italic',
            'Italic'
        ],

        [
            'button.ql-underline',
            'Underline'
        ],

        [
            'button.ql-strike',
            'Strikethrough'
        ],

        [
            'button.ql-list[value="bullet"]',
            'Bulleted list'
        ],

        [
            'button.ql-list[value="ordered"]',
            'Numbered list'
        ],

        [
            'button.ql-indent[value="-1"]',
            'Decrease indent'
        ],

        [
            'button.ql-indent[value="+1"]',
            'Increase indent'
        ],

        [
            'button.ql-blockquote',
            'Block quote'
        ],

        [
            'button.ql-link',
            'Link'
        ],

        [
            'button.ql-clean',
            'Clear formatting'
        ]
    ];

    controlLabels.forEach(([
        selector,
        label
    ]) =>
    {
        const control =
            toolbar.querySelector(
                selector
            );

        if (!control)
        {
            return;
        }

        control.setAttribute(
            'aria-label',
            label
        );

        control.setAttribute(
            'title',
            label
        );
    });

    const pickerLabels = [
        [
            '.ql-picker.ql-header',
            'Text style'
        ],

        [
            '.ql-picker.ql-size',
            'Font size'
        ],

        [
            '.ql-picker.ql-color',
            'Text color'
        ],

        [
            '.ql-picker.ql-background',
            'Highlight color'
        ],

        [
            '.ql-picker.ql-align',
            'Alignment'
        ]
    ];

    pickerLabels.forEach(([
        selector,
        label
    ]) =>
    {
        const picker =
            toolbar.querySelector(
                selector
            );

        const pickerLabel =
            picker?.querySelector(
                '.ql-picker-label'
            );

        if (!pickerLabel)
        {
            return;
        }

        pickerLabel.setAttribute(
            'aria-label',
            label
        );

        pickerLabel.setAttribute(
            'title',
            label
        );
    });

    const sizeLabels = {
        small: 'Small',
        large: 'Large',
        huge: 'Huge'
    };

    toolbar
        .querySelectorAll(
            '.ql-picker.ql-size .ql-picker-item'
        )
        .forEach(item =>
        {
            const value =
                item.dataset.value || '';

            const label =
                sizeLabels[value]
            || 'Normal';

            item.setAttribute(
                'aria-label',
                label
            );

            item.setAttribute(
                'title',
                label
            );
        });

    const alignmentLabels = {
        center: 'Center',
        right: 'Right',
        justify: 'Justify'
    };

    toolbar
        .querySelectorAll(
            '.ql-picker.ql-align .ql-picker-item'
        )
        .forEach(item =>
        {
            const value =
                item.dataset.value || '';

            const label =
                alignmentLabels[value]
            || 'Left';

            item.setAttribute(
                'aria-label',
                label
            );

            item.setAttribute(
                'title',
                label
            );
        });

    [
        [
            '.ql-picker.ql-color',
            'Text color',
            'Default text color'
        ],

        [
            '.ql-picker.ql-background',
            'Highlight',
            'No highlight'
        ]
    ].forEach(([
        selector,
        prefix,
        defaultLabel
    ]) =>
    {
        toolbar
            .querySelectorAll(
                `${selector} .ql-picker-item`
            )
            .forEach(item =>
            {
                const value =
                    item.dataset.value || '';

                const label =
                    value
                        ? `${prefix} ${value}`
                        : defaultLabel;

                item.setAttribute(
                    'aria-label',
                    label
                );

                item.setAttribute(
                    'title',
                    label
                );
            });
    });

    instance.root.setAttribute(
        'aria-label',
        editorLabel
    );

    instance.root.setAttribute(
        'aria-multiline',
        'true'
    );

    instance.root.setAttribute(
        'spellcheck',
        'true'
    );
}

function configureRichTextLinkControl(
    instance
)
{
    if (!instance)
    {
        return;
    }

    const toolbarModule =
        instance.getModule(
            'toolbar'
        );

    const tooltip =
        instance.theme
            ?.tooltip;

    if (
        !toolbarModule
        || !tooltip
    )
    {
        return;
    }

    const getLinkInput =
        () =>
            tooltip.textbox
          || tooltip.root
              ?.querySelector(
                  'input[type="text"]'
              )
          || null;

    const prepareLinkInput =
        () =>
        {
            const input =
                getLinkInput();

            if (!input)
            {
                return null;
            }

            input.placeholder =
                'Paste or enter a URL';

            input.setAttribute(
                'aria-label',
                'Link URL'
            );

            input.setAttribute(
                'autocomplete',
                'url'
            );

            input.setAttribute(
                'inputmode',
                'url'
            );

            return input;
        };

    /*
        Override Quill Snow's default handler.

        The standard handler copies selected
        editor text into the URL input. For
        GeneoGraph, new links should begin with
        an empty URL field.
      */
    toolbarModule.addHandler(
        'link',
        value =>
        {
            /*
            Quill passes false when the active
            Link button is clicked. Preserve
            the normal unlink behaviour.
          */
            if (!value)
            {
                instance.format(
                    'link',
                    false,
                    'user'
                );

                return;
            }

            /*
            focus=true restores Quill's saved
            selection after the toolbar button
            receives focus.
          */
            const range =
                instance.getSelection(
                    true
                );

            if (
                !range
            || range.length === 0
            )
            {
                showToast(
                    'Select text before adding a link.'
                );

                return;
            }

            /*
            Open Quill's normal link editor,
            but pass an empty preview value
            instead of the selected word.
          */
            tooltip.edit(
                'link',
                ''
            );

            const input =
                prepareLinkInput();

            if (!input)
            {
                return;
            }

            input.value =
                '';

            requestAnimationFrame(
                () =>
                {
                    input.focus();

                    if (
                        typeof input
                            .setSelectionRange
                  === 'function'
                    )
                    {
                        input.setSelectionRange(
                            0,
                            0
                        );
                    }
                }
            );
        }
    );

    prepareLinkInput();
}

function bindNotesBodyFallback(
    note,
    {
        announce = true
    } = {}
)
{
    const shell =
        main.querySelector(
            '.notes-rich-editor-shell'
        );

    const toolbar =
        main.querySelector(
            '#notesRichTextToolbar'
        );

    const editorHost =
        main.querySelector(
            '#notesRichTextEditor'
        );

    const textarea =
        main.querySelector(
            '#notesBodyInput'
        );

    if (!textarea)
    {
        return;
    }

    toolbar?.setAttribute(
        'hidden',
        ''
    );

    editorHost?.setAttribute(
        'hidden',
        ''
    );

    textarea.hidden =
        false;

    const bodySession =
        createLocalizedFieldSession(
            'note',
            note,
            'body',
            {
                projectId: note?.projectId,
                multiline: true
            }
        );

    textarea.value =
        bodySession.displayedValue;

    shell?.classList.add(
        'is-fallback'
    );

    notesRichTextRuntime.fallbackActive =
        true;

    notesRichTextRuntime.noteId =
        note?.id || '';

    notesRichTextRuntime.fallbackElement =
        textarea;

    notesRichTextRuntime.localizedBodySession =
        bodySession.isLocalizedSample
            ? { noteId: note?.id || '', displayedText: bodySession.displayedValue }
            : null;
    rememberNotesEditorContent(note);

    textarea.addEventListener(
        'input',
        event =>
        {
            if (notesRichTextRuntime.fallbackElement !== textarea) return;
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
                return;
            }

            const localizedSession =
                notesRichTextRuntime.localizedBodySession;
            const displayedText = localizedSession?.noteId === currentNote.id
                ? localizedSession.displayedText : String(currentNote.body || '');
            if (event.currentTarget.value === displayedText)
            {
                autoSizeNoteBody(event.currentTarget);
                return;
            }

            currentNote.body =
                event.currentTarget.value;

            currentNote.bodyDelta =
                null;

            currentNote.bodyFormat =
                '';

            markBuiltInSampleFieldAuthored(currentNote, 'body');
            notesRichTextRuntime.localizedBodySession = null;

            autoSizeNoteBody(event.currentTarget);
            rememberNotesEditorContent(currentNote);
            touchNote(currentNote, { bodyOnly: true });
        }
    );

    autoSizeNoteBody(
        textarea
    );

    if (
        announce
        && !notesRichTextRuntime
            .fallbackToastShown
    )
    {
        notesRichTextRuntime.fallbackToastShown =
            true;

        showToast(
            'Rich text is unavailable. Note opened in plain-text mode.'
        );
    }
}

function initializeNotesRichTextEditor(note)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Notes')) return initializeNotesRichTextEditorWithDiagnosticsBody(note);
    const trace = appPerf.currentDetailed('Notes');
    if (!trace) return appPerf.run('Notes', 'editor', () =>
        appPerf.measure(appPerf.currentDetailed('Notes'), 'editor', () => initializeNotesRichTextEditorWithDiagnosticsBody(note)));
    const result = appPerf.measure(trace, 'editor', () => initializeNotesRichTextEditorWithDiagnosticsBody(note));
    return result;
}

function initializeNotesRichTextEditorWithDiagnosticsBody(
    note
)
{
    if (!note)
    {
        return;
    }

    const shell =
        main.querySelector(
            '.notes-rich-editor-shell'
        );

    const toolbar =
        main.querySelector(
            '#notesRichTextToolbar'
        );

    const editorHost =
        main.querySelector(
            '#notesRichTextEditor'
        );

    const fallback =
        main.querySelector(
            '#notesBodyInput'
        );

    if (
        !shell
        || !toolbar
        || !editorHost
        || !fallback
    )
    {
        return;
    }

    if (
        typeof window.Quill
          !== 'function'
    )
    {
        bindNotesBodyFallback(
            note
        );

        return;
    }

    notesRichTextRuntime.initializing =
        true;

    try
    {
        toolbar.hidden =
            false;

        editorHost.hidden =
            false;

        fallback.hidden =
            true;

        shell.classList.remove(
            'is-fallback'
        );

        const instance =
            createRichTextQuill({
                editorHost,
                toolbar,
                bounds: shell,

                placeholder:
              'Start writing…',

                toolbarLabel:
              'Note formatting',

                editorLabel:
              'Note body'
            });

        if (!instance)
        {
            bindNotesBodyFallback(
                note
            );

            notesRichTextRuntime.initializing =
                false;

            return;
        }

        const storedDelta =
            cloneRichTextDelta(
                note.bodyDelta
            );

        const isLocalizedSample =
            state.language === 'ru'
            && isUnchangedBuiltInSampleField('note', note, 'body', note.projectId);

        if (storedDelta)
        {
            instance.setContents(
                isLocalizedSample
                    ? localizedNoteBodyDelta(storedDelta, note.projectId, note)
                    : storedDelta,
                'silent'
            );
        }
        else
        {
            instance.setText(
                isLocalizedSample
                    ? localizedNoteBodyText(note.body, note.projectId, note)
                    : String(note.body || ''),
                'silent'
            );
        }

        instance.history.clear();

        notesRichTextRuntime.instance =
            instance;

        notesRichTextRuntime.noteId =
            note.id;

        notesRichTextRuntime.toolbarElement =
            toolbar;

        notesRichTextRuntime.editorElement =
            editorHost;

        notesRichTextRuntime.fallbackElement =
            fallback;

        notesRichTextRuntime.fallbackActive =
            false;

        const canonicalPlain =
            storedDelta
                ? plainTextFromRichTextDelta(storedDelta)
                : String(note.body || '');
        const displayedPlain =
            plainTextFromQuill(instance);
        notesRichTextRuntime.localizedBodySession =
            isLocalizedSample && displayedPlain !== canonicalPlain
                ? { noteId: note.id, displayedText: displayedPlain }
                : null;
        rememberNotesEditorContent(note);

        let restoringLocalizedFormatting = false;
        const textChangeHandler = (
            delta,
            oldDelta,
            source
        ) =>
        {
            if (
                source !== 'user'
            || restoringLocalizedFormatting
            || notesRichTextRuntime
                .instance !== instance
            || notesRichTextRuntime
                .noteId !== note.id
            )
            {
                return;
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
                return;
            }

            const currentPlain = plainTextFromQuill(instance);
            const nextDelta = normalizeRichTextDelta(instance.getContents());
            if (oldDelta && richTextDeltasEqual(oldDelta, nextDelta)) return;

            const localizedSession = notesRichTextRuntime.localizedBodySession;
            const rawCanonicalText = String(currentNote.body || '');
            const baseCanonicalDelta = currentNote.bodyDelta || {
                ops: [{ insert: rawCanonicalText.endsWith('\n') ? rawCanonicalText : `${rawCanonicalText}\n` }]
            };
            const saveBody = (bodyDelta, body, textChanged) =>
            {
                currentNote.bodyDelta = bodyDelta;
                currentNote.bodyFormat = bodyDelta ? 'quill-delta-v1' : '';
                currentNote.body = body;
                if (textChanged)
                {
                    markBuiltInSampleFieldAuthored(currentNote, 'body');
                    notesRichTextRuntime.localizedBodySession = null;
                }
                rememberNotesEditorContent(currentNote);
                touchNote(currentNote, { bodyOnly: true });
            };

            if (localizedSession?.noteId === currentNote.id && currentPlain === localizedSession.displayedText)
            {
                const nextCanonicalDelta = normalizeRichTextDelta(
                    transferLocalizedRichTextFormatting(baseCanonicalDelta, nextDelta)
                );
                // Keep formatting operations separate in the existing Quill history,
                // so declining an ambiguous format can undo only that operation.
                instance.history.cutoff?.();
                if (nextCanonicalDelta)
                {
                    if (!richTextDeltasEqual(baseCanonicalDelta, nextCanonicalDelta))
                        saveBody(nextCanonicalDelta, rawCanonicalText, false);
                    return;
                }

                // There is no exact canonical range for partial translated text.
                // Keep the original data until the user explicitly adopts the
                // formatted translation as their actual note body.
                const previousDelta = normalizeRichTextDelta(oldDelta)
                    || localizedNoteBodyDelta(baseCanonicalDelta, currentNote.projectId, currentNote);
                const isCurrent = () =>
                    notesRichTextRuntime.instance === instance
                    && notesRichTextRuntime.localizedBodySession === localizedSession
                    && state.activeModule === 'Notes'
                    && currentProjectId() === currentNote.projectId
                    && getNote(currentNote.id, { projectId: currentNote.projectId, includeArchived: true }) === currentNote
                    && notesEditorContentMatches(currentNote)
                    && richTextDeltasEqual(instance.getContents(), nextDelta);

                let adopt = false;
                openModal(`<div class="modal" data-i18n-migrated role="dialog" aria-modal="true" aria-labelledby="notesLocalizedFormattingTitle">
                    <div class="modal-header"><h2 id="notesLocalizedFormattingTitle">${escapeHtml(i18nT('shared:localizedNoteFormatting.title'))}</h2></div>
                    <div class="modal-body"><p>${escapeHtml(i18nT('shared:localizedNoteFormatting.message'))}</p></div>
                    <div class="modal-footer">
                        <button class="button secondary" type="button" data-close data-modal-initial-focus>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                        <button class="button primary" type="button" data-notes-adopt-localized-formatting>${escapeHtml(i18nT('shared:localizedNoteFormatting.adopt'))}</button>
                    </div></div>`);
                modalBackdrop.querySelector('[data-notes-adopt-localized-formatting]')?.addEventListener('click', () =>
                {
                    adopt = true;
                    closeModal();
                });
                modalBackdrop.afterClose = () =>
                {
                    if (!isCurrent()) return;
                    if (adopt)
                    {
                        saveBody(nextDelta, currentPlain, true);
                    }
                    else
                    {
                        restoringLocalizedFormatting = true;
                        try
                        {
                            instance.history.undo();
                            if (!richTextDeltasEqual(instance.getContents(), previousDelta))
                                instance.setContents(previousDelta, 'api');
                        }
                        finally
                        {
                            restoringLocalizedFormatting = false;
                        }
                    }
                    instance.history.cutoff?.();
                };
                return;
            }

            // Formatting in the canonical language (or on untranslated text)
            // must not change the sample field's authored-text provenance.
            const textChanged = localizedSession?.noteId === currentNote.id
                ? currentPlain !== localizedSession.displayedText
                : currentPlain !== rawCanonicalText;
            if (!textChanged && richTextDeltasEqual(baseCanonicalDelta, nextDelta)) return;
            saveBody(nextDelta, currentPlain, textChanged);
        };

        const selectionChangeHandler =
            range =>
            {
                notesRichTextRuntime.lastSelection =
                    range
                        ? {
                            index:
                      range.index,

                            length:
                      range.length
                        }
                        : null;
            };

        notesRichTextRuntime.textChangeHandler =
            textChangeHandler;

        notesRichTextRuntime.selectionChangeHandler =
            selectionChangeHandler;

        instance.on(
            'text-change',
            textChangeHandler
        );

        instance.on(
            'selection-change',
            selectionChangeHandler
        );

        notesRichTextRuntime.historyCleanup = bindNotesHistoryControls(instance, toolbar);
        notesRichTextRuntime.initializing =
            false;
    }
    catch (error)
    {
        console.warn(
            '[Notes rich text]',
            error
        );

        destroyNotesRichTextEditor();

        bindNotesBodyFallback(
            note
        );
    }
}

