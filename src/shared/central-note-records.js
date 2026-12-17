// Central note record normalization, plus the load-time runtime-data and continuation setup.

function normalizeCentralNoteTimestamp(
    value,
    fallback
)
{
    if (
        Number.isFinite(
            Date.parse(value || '')
        )
    )
    {
        return new Date(
            value
        ).toISOString();
    }

    return fallback;
}

function normalizeCentralNoteChecklist(
    note
)
{
    const source = Array.isArray(note.checklist) ? note.checklist : [];

    return source
        .map((item, index) => ({
            id:
            String(
                item?.id
              || `${note.id}-check-${index + 1}`
            ).trim(),

            text:
            String(
                item?.text || ''
            ).trim(),

            done:
            Boolean(
                item?.done
            )
        }))
        .filter(item =>
            item.id
          && item.text
        );
}

function normalizeCentralNoteRecord(
    note
)
{
    const fallbackTimestamp =
        new Date().toISOString();

    note.id =
        String(
            note.id || ''
        ).trim();

    note.projectId =
        String(
            note.projectId || ''
        ).trim();

    // An empty title stays empty; each language shows its own "Untitled note".
    note.title =
        String(
            note.title
          || ''
        ).trim();

    note.body =
        typeof note.body === 'string'
            ? note.body
            : '';

    note.bodyDelta =
        normalizeRichTextDelta(
            note.bodyDelta
        );

    if (note.bodyDelta)
    {
        note.bodyFormat =
            'quill-delta-v1';

        note.body =
            plainTextFromRichTextDelta(
                note.bodyDelta
            );
    }
    else
    {
        note.bodyDelta =
            null;

        note.bodyFormat =
            '';
    }

    note.collectionIds = normalizeCentralNoteIdArray(note.collectionIds);

    note.favorite = Boolean(note.favorite);

    note.archived =
        Boolean(
            note.archived
        );

    note.checklist =
        normalizeCentralNoteChecklist(
            note
        );

    note.linkedPersonIds = normalizeCentralNoteIdArray(note.linkedPersonIds);

    note.linkedPlaceIds =
        normalizeCentralNoteIdArray(
            note.linkedPlaceIds
        );

    note.linkedEventIds =
        normalizeCentralNoteIdArray(
            note.linkedEventIds
        );

    note.linkedPhotoIds =
        normalizeCentralNoteIdArray(
            note.linkedPhotoIds
        ).filter(photoId =>
            Boolean(
                getPhoto(
                    photoId,
                    {
                        projectId:
                  note.projectId
                    }
                )
            )
        );

    note.linkedArchiveFileIds =
        normalizeCentralNoteIdArray(
            note.linkedArchiveFileIds
        );

    note.relatedNoteIds = normalizeCentralNoteIdArray(note.relatedNoteIds);

    note.createdAt =
        normalizeCentralNoteTimestamp(
            note.createdAt,
            fallbackTimestamp
        );

    note.updatedAt =
        normalizeCentralNoteTimestamp(
            note.updatedAt,
            note.createdAt
        );

    return note;
}


function normalizeCentralRuntimeData()
{
    normalizeGeneographRuntimeData();
}

normalizeCentralRuntimeData();
state.projectContinuation = readProjectContinuation();
