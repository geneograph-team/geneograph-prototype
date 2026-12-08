function archiveInspectorToolbarContext()
{
    if (
        state.archiveView
          === 'sources'
    )
    {
        const source =
            archiveSourceById(
                state.archiveSelectedSourceId
            );

        return source
            ? {
                type:
                'source',

                id:
                source.id,

                label:
                archiveSourceDisplayTitle(source),

                favorite:
                Boolean(
                    source.favorite
                ),

                supportsFavourite:
                true
            }
            : null;
    }

    const file =
        archiveFileById(
            state.archiveSelectedFileId
        );

    if (file)
    {
        return {
            type:
            'file',

            id:
            file.id,

            label:
            file.name
            || archiveText('fileTypes.file'),

            favorite:
            Boolean(
                file.favorite
            ),

            supportsFavourite:
            true
        };
    }

    const selectedFolder =
        archiveFolderById(
            state.archiveSelectedFolderItemId
        );

    if (selectedFolder)
    {
        return {
            type:
            'folder',

            id:
            selectedFolder.id,

            label:
            archiveFolderDisplayName(selectedFolder)
            || archiveText('fileTypes.folder'),

            folderMode:
            'selected',

            favorite:
            Boolean(selectedFolder.favorite),

            supportsFavourite:
            true
        };
    }

    const currentFolder =
        archiveFolderById(
            state.archiveSelectedFolderId
        );

    if (currentFolder)
    {
        return {
            type:
            'folder',

            id:
            currentFolder.id,

            label:
            archiveFolderDisplayName(currentFolder)
            || archiveText('fileTypes.folder'),

            folderMode:
            'current',

            favorite:
            Boolean(currentFolder.favorite),

            supportsFavourite:
            true
        };
    }

    /*
        The virtual Files root is a location, not
        a stored record, so it has no favourite or
        more-actions control.
      */

    return null;
}

function renderArchiveInspectorRenameButton(
    context
)
{
    if (
        context?.type !== 'folder'
    )
    {
        return '';
    }

    return `
        <button
          class="
            archive-inspector-action
          "
          type="button"
          data-archive-inspector-rename-folder="${escapeHtml(
                context.id
            )}"
          aria-label="${escapeHtml(archiveText('actions.renameFolder'))}"
          title="${escapeHtml(archiveText('actions.renameFolder'))}">

          ${icon.edit}
        </button>
      `;
}

function renderArchiveInspectorMoveButton(
    context
)
{
    if (
        !context
        || ![
            'file',
            'folder'
        ].includes(
            context.type
        )
    )
    {
        return '';
    }

    const moveLabel =
        archiveText(context.type === 'file' ? 'actions.moveFile' : 'actions.moveFolder');

    return `
        <button
          class="
            archive-inspector-action
          "
          type="button"
          data-archive-inspector-move="${escapeHtml(
                context.type
            )}"
          data-archive-inspector-move-id="${escapeHtml(
                context.id
            )}"
          aria-label="${escapeHtml(moveLabel)}"
          title="${escapeHtml(moveLabel)}">

          ${icon.movefolder}
        </button>
      `;
}

function renderArchiveInspectorFavouriteButton(
    context
)
{
    if (
        !context
        || !context.supportsFavourite
    )
    {
        return '';
    }

    const actionLabel =
        archiveText(context.favorite ? 'actions.removeFromFavourites' : 'actions.addToFavourites');

    const dataAttribute =
        context.type
          === 'source'
            ? `
              data-archive-source-favorite="${escapeHtml(
                    context.id
                )}"
            `
            : context.type === 'folder'
              ? `data-archive-toggle-folder-favorite="${escapeHtml(context.id)}"`
            : `
              data-archive-toggle-favorite="${escapeHtml(
                    context.id
                )}"
            `;

    return `
        <button
          class="
            archive-inspector-action
            ${
                context.favorite
                    ? 'active'
                    : ''
            }
          "
          type="button"
          ${dataAttribute}
          aria-label="${escapeHtml(
                actionLabel
            )}"
          aria-pressed="${String(
                context.favorite
            )}"
          title="${escapeHtml(
                actionLabel
            )}">

          ${icon.star}
        </button>
      `;
}

function renderArchiveInspectorToolbar()
{
    const context =
        archiveInspectorToolbarContext();

    const editing =
        context?.type === 'file'
        && archiveFileEditIsActive(
            context.id
        );

    const collapseButton = `
        <button
          class="
            people-collapse-button
            people-sidebar-toggle-icon
            archive-inspector-collapse
          "
          type="button"
          data-archive-inspector-collapse="true"
          aria-label="${escapeHtml(archiveText('inspector.collapseLabel'))}"
          title="${escapeHtml(archiveText('inspector.collapse'))}">

          ${icon.doublechevronSidebar}
        </button>
      `;

    if (editing)
    {
        return `
          <div
            class="
              archive-inspector-toolbar
            "
            role="toolbar"
            aria-label="${escapeHtml(archiveText('inspector.editFile'))}">

            ${collapseButton}
          </div>
        `;
    }

    return `
        <div
          class="
            archive-inspector-toolbar
          "
          role="toolbar"
          aria-label="${escapeHtml(archiveText('inspector.actions'))}">

          ${collapseButton}

          <span
            class="
              archive-inspector-toolbar-spacer
            "
            aria-hidden="true">
          </span>


          ${renderArchiveInspectorMoveButton(
                context
            )}

          ${renderArchiveInspectorFavouriteButton(
                context
            )}
          ${
                context
                    ? `
                <button
                  class="
                    archive-inspector-action
                  "
                  type="button"
                  data-archive-row-actions="${escapeHtml(
                        context.type
                    )}"
                  data-archive-row-id="${escapeHtml(
                        context.id
                    )}"
                  aria-label="${escapeHtml(archiveText('actions.moreActionsFor', { name: context.label }))}"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  title="${escapeHtml(archiveText('actions.moreActions'))}">

                  ${icon.more}
                </button>
              `
                    : ''
            }
        </div>
      `;
}

function renderArchiveInspectorCollapsed()
{
    return `
        <aside
          class="
            archive-inspector-collapsed
          "
          data-i18n-migrated
          aria-label="${escapeHtml(archiveText('inspector.collapsed'))}">

          <button
            class="
              people-collapse-button
              people-sidebar-toggle-icon
              archive-inspector-restore
            "
            type="button"
            data-archive-inspector-collapse="false"
            aria-label="${escapeHtml(archiveText('inspector.openLabel'))}"
            title="${escapeHtml(archiveText('inspector.open'))}">

            ${icon.doublechevronSidebar}
          </button>
        </aside>
      `;
}

function renderArchiveRootInspector()
{
    const favoritesView =
        state.archiveView
          === 'favorites';

    return renderArchiveInspectorShell({
        title:
          archiveText(favoritesView ? 'nav.favourites' : 'library.allFiles'),

        subtitle:
          archiveText('inspector.noItemSelected'),

        content:
          renderInspectorSectionEmpty(
              archiveText('inspector.selectItem')
          )
    });
}

function renderArchiveInspector()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Archive')) return renderArchiveInspectorWithDiagnosticsBody();
    const trace = appPerf.currentDetailed('Archive');
    if (!trace) return renderArchiveInspectorWithDiagnosticsBody();
    const result = appPerf.measure(trace, 'evidence', () => renderArchiveInspectorWithDiagnosticsBody());
    return result;
}

function renderArchiveInspectorWithDiagnosticsBody()
{
    if (
        state.archiveView
          === 'sources'
    )
    {
        return renderArchiveSourceInspector();
    }

    const file =
        archiveFileById(
            state.archiveSelectedFileId
        );

    if (file)
    {
        return renderArchiveFileInspector(
            file
        );
    }

    const selectedFolder =
        archiveFolderById(
            state.archiveSelectedFolderItemId
        );

    if (selectedFolder)
    {
        return renderArchiveFolderInspector(
            selectedFolder,
            {
                mode:
              'selected'
            }
        );
    }

    const currentFolder =
        archiveFolderById(
            state.archiveSelectedFolderId
        );

    return currentFolder
        ? renderArchiveFolderInspector(
            currentFolder,
            {
                mode:
                'current'
            }
        )
        : renderArchiveRootInspector();
}

function renderArchiveInspectorHeader(
    title,
    subtitle = '',
    titleAction = ''
)
{
    return `
        <div
          class="
            archive-inspector-head
          ">

          <div
            class="
              archive-inspector-head-copy
            ">

            <div class="archive-inspector-title-row">
              <h2 data-user-content>
                ${escapeHtml(title)}
              </h2>
              ${titleAction}
            </div>

            ${
                subtitle
                    ? `
                  <p>
                    ${escapeHtml(
                        subtitle
                    )}
                  </p>
                `
                    : ''
            }
          </div>
        </div>
      `;
}

function renderArchiveInspectorShell({
    content,
    title = '',
    subtitle = '',
    titleAction = '',
    showHeader = true,
    bodyClass =
        'archive-inspector-body',
    className = ''
})
{
    return `
        <aside
          class="
            archive-inspector
            ${className}
          "
          data-i18n-migrated
          aria-label="${escapeHtml(archiveText('inspector.label'))}">

          ${renderArchiveInspectorToolbar()}

          <div
            class="
              archive-inspector-scroll
            ">

            ${
                showHeader
                    ? renderArchiveInspectorHeader(
                        title,
                        subtitle,
                        titleAction
                    )
                    : ''
            }

            <div
              class="${escapeHtml(
                    bodyClass
                )}">

              ${content}
            </div>
          </div>
        </aside>
      `;
}

function renderArchivePreview(
    file
)
{
    const imageSource = archiveImageSource(file);
    if (archiveFileKind(file) !== 'img' || !imageSource) return '';
    const regions = archiveMarkedRegions(file);
    return `
          <button type="button" data-archive-open-file="${escapeHtml(file.id)}" aria-label="${escapeHtml(archiveText('actions.openFile'))}"
            class="
              archive-file-preview
            ">

            <img
              class="
                archive-file-preview-image
              "
              src="${escapeHtml(
                    imageSource
                )}"
              alt="">
            ${regions.map(({ personId, name }) => `<span class="archive-person-region-highlight" data-archive-region-box="${escapeHtml(personId)}" data-archive-region-ready="false" title="${escapeHtml(name)}" aria-hidden="true" hidden></span>`).join('')}
            <span class="archive-person-floating-preview" data-archive-person-floating hidden aria-hidden="true">
              <img class="archive-file-preview-image" src="${escapeHtml(imageSource)}" alt="">
              <span class="archive-person-region-highlight" data-archive-floating-region-highlight hidden></span>
            </span>
          </button>
        `;
}

function renderArchiveFileOpenAction(
    file
)
{
    if (!archiveCanViewFile(file)) return '';
    return `
        <button
          class="
            button
            secondary
            archive-file-open
          "
          type="button"
          data-archive-open-file="${escapeHtml(
                file.id
            )}">

          ${escapeHtml(archiveText('actions.openFile'))}
        </button>
      `;
}

function renderArchiveFileIdentity(
    file,
    editing
)
{
    const summary =
        [
            archiveFileTypeLabel(
                file
            ),

            formatMediaBytes(file.sizeBytes)
        ]
            .filter(Boolean)
            .join(' · ');
    const summaryHtml = `<p class="archive-file-summary" ${archiveFileKind(file) === 'img' ? `data-archive-image-summary data-size="${escapeHtml(formatMediaBytes(file.sizeBytes))}"` : ''} title="${escapeHtml(summary || archiveText('fileTypes.file'))}">${escapeHtml(summary || archiveText('fileTypes.file'))}</p>`;

    return `
        <div
          class="
            archive-file-identity
          ">

          ${state.archiveFileNameEditingId === file.id ? `
            <div class="inspector-name-editor">
              <input id="archiveFileNameInput" maxlength="220" aria-label="${escapeHtml(archiveText('details.fileName'))}" value="${escapeHtml(file.name || '')}">
              <div class="inspector-name-editor-footer">${summaryHtml}<div class="inspector-name-editor-actions">
                <button class="inspector-name-edit-button inspector-name-save" type="button" id="archiveSaveFileName" aria-label="${escapeHtml(i18nT('common:actions.save'))}" title="${escapeHtml(i18nT('common:actions.save'))}">${icon.check}<span>${escapeHtml(i18nT('common:actions.save'))}</span></button>
                <button class="inspector-name-edit-button inspector-name-cancel" type="button" id="archiveCancelFileName" aria-label="${escapeHtml(i18nT('common:actions.cancel'))}" title="${escapeHtml(i18nT('common:actions.cancel'))}">${icon.close}<span>${escapeHtml(i18nT('common:actions.cancel'))}</span></button>
              </div>
              </div>
            </div>` : `
            <div class="inspector-name-heading"><h2 title="${escapeHtml(file.name || archiveText('files.untitled'))}" data-user-content>${escapeHtml(file.name || archiveText('files.untitled'))}</h2><button class="inspector-name-command" type="button" id="archiveRenameFile" aria-label="${escapeHtml(archiveText('actions.renameFile'))}" title="${escapeHtml(archiveText('actions.renameFile'))}">${icon.edit}</button></div>${summaryHtml}`}
        </div>
      `;
}

function renderArchiveFileHero(
    file,
    editing
)
{
    const imageView = state.archiveFileLayout === 'images' && state.archiveView !== 'sources';
    const preview = imageView ? '' : renderArchivePreview(file);
    const openAction = imageView ? '' : renderArchiveFileOpenAction(file);
    const identity = renderArchiveFileIdentity(file, editing);
    return `
        <div
          class="
            archive-file-hero ${preview ? '' : 'no-preview'}
          ">
          ${preview}${openAction}${identity}
        </div>
      `;
}

function renderArchiveFileDetails(
    file,
    editing
)
{
    if (editing)
    {
        const draft =
            state.archiveFileEditDraft
          || archiveFileEditDraftFromFile(
              file
          );

        return `
          <div
            class="
              archive-file-form-grid
            ">
            ${renderGenealogyDateField(
                'archiveFileDocumentDate',
                archiveText('details.date'),
                draft.documentDate,
                {
                    inputId:
                  'archiveFileDocumentDateInput',

                    typeId:
                  'archiveFileDocumentDateType',

                    defaultDateType:
                  'Exact date',

                    className:
                  'genealogy-date-inline-range'
                }
            )}

            <div
              class="
                archive-file-field
              ">

              <label
                for="archiveFileDescription">

                ${escapeHtml(archiveText('details.details'))}
              </label>

              <textarea
                id="archiveFileDescription"
                maxlength="1200"
                placeholder="${escapeHtml(archiveText('details.addDetails'))}">${escapeHtml(
                    draft.description
                  || ''
                )}</textarea>
            </div>
            <div class="details-edit-actions"><button class="button secondary" type="button" id="archiveCancelFileEdit">${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button primary" type="button" id="archiveSaveFileEdit">${escapeHtml(archiveText('details.saveChanges'))}</button></div>
          </div>
        `;
    }

    const dateLabel =
        formatGenealogyDateLabel(
            archiveDocumentDateModel(
                file
            )
        )
        || archiveText('details.dateUnknown');

    const description =
        String(
            archiveFileDisplayField(file, 'description')
          || ''
        ).trim();

    return `
        <dl
          class="
            archive-file-read-list
          ">

          <div
            class="
              archive-file-read-row
            ">

            <dt>
              ${escapeHtml(archiveText('details.date'))}
            </dt>

            <dd>
              ${escapeHtml(
                    dateLabel
                )}
            </dd>
          </div>

          <div
            class="
              archive-file-read-row
            ">

            <dt>
              ${escapeHtml(archiveText('details.details'))}
            </dt>
            ${description
                ? `<dd class="archive-file-read-description" data-user-content>${escapeHtml(description)}</dd>`
                : `<dd class="archive-file-read-description">${escapeHtml(archiveText('details.noDescription'))}</dd>`}
          </div>
        </dl>
      `;
}

function archiveFilePersonMeta(
    person
)
{
    const birth =
        formatGenealogyDateLabel(
            person?.birth
        );

    const death =
        formatGenealogyDateLabel(
            person?.death
        );

    if (
        birth
        && death
    )
    {
        return `${birth} – ${death}`;
    }

    if (birth)
    {
        return archiveText('connections.born', { date: birth });
    }

    if (death)
    {
        return archiveText('connections.died', { date: death });
    }

    return archiveText('connections.personProfile');
}

function renderArchiveFileConnectionRow({
    file,
    entityType,
    record,
    leadingHtml,
    readOnly = false
})
{
    const config =
        archiveEntityConfig(
            entityType
        );

    if (
        !config
        || !record
    )
    {
        return '';
    }

    const label =
        config.label(
            record
        );

    const meta =
        entityType === 'person'
            ? archiveFilePersonMeta(
                record
            )
            : config.meta(
                record
            );

    const mainContent = `
        ${leadingHtml}

        <span
          class="
            relation-row-copy
          ">

          <strong data-user-content>
            ${escapeHtml(
                label
            )}
          </strong>

          <span>
            ${escapeHtml(
                meta
            )}
          </span>
        </span>
      `;

    return `
        <div
          class="
            relation-row
          " ${entityType === 'person' && normalizeFaceRegion(file.personRegions?.[record.id]) ? `data-archive-person-region="${escapeHtml(record.id)}"` : ''}>

          ${
                readOnly
                    ? `
                <div
                  class="
                    relation-row-main
                  " ${entityType === 'person' && normalizeFaceRegion(file.personRegions?.[record.id]) ? `tabindex="0" aria-label="${escapeHtml(label)}"` : ''}>

                  ${mainContent}
                </div>
              `
                    : `
                <button
                  class="
                    relation-row-main
                  "
                  type="button"
                  data-archive-open-connection="${escapeHtml(
                        entityType
                    )}"
                  data-archive-connection-id="${escapeHtml(
                        record.id
                    )}"
                  aria-label="${escapeHtml(archiveText('connections.openNamed', { name: label }))}">

                  ${mainContent}
                </button>
              `
            }

          ${
                readOnly
                    ? ''
                    : `
                <div
                  class="
                    relation-actions
                  ">

                  <button
                    class="
                      relation-action-button
                    "
                    type="button"
                    data-archive-unlink-owner-type="file"
                    data-archive-unlink-owner-id="${escapeHtml(
                        file.id
                    )}"
                    data-archive-unlink-type="${escapeHtml(
                        entityType
                    )}"
                    data-archive-unlink-id="${escapeHtml(
                        record.id
                    )}"
                    aria-label="${escapeHtml(archiveText('connections.unlinkNamed', { name: label }))}"
                    title="${escapeHtml(archiveText('connections.unlink'))}">

                    ${icon.unlink}
                  </button>
                </div>
              `
            }
        </div>
      `;
}

function renderArchiveFilePeople(
    file,
    readOnly
)
{
    const people =
        (
            file.linkedPersonIds
          || []
        )
            .map(id =>
                getPerson(
                    id
                )
            )
            .filter(Boolean);

    if (!people.length)
    {
        return renderInspectorSectionEmpty(
            archiveText('fileSections.noPeople')
        );
    }

    return `
        <div
          class="
            relationship-list
          ">

          ${people
                .map(person =>
                    renderArchiveFileConnectionRow({
                        file,
                        entityType:
                  'person',
                        record:
                  person,
                        leadingHtml:
                  renderPersonAvatar(
                      person,
                      'small-avatar',
                      {
                          element:
                        'span'
                      }
                  ),
                        readOnly
                    })
                )
                .join('')}
        </div>
      `;
}

function renderArchiveFilePlaces(file, readOnly)
{
    const places = archiveFilePlaceIds(file)
        .map(id => getPlace(id))
        .filter(place => place && place.projectId === file.projectId);
    if (!places.length)
        return renderInspectorSectionEmpty(archiveText('fileSections.noPlaces'));
    return `<div class="relationship-list notes-place-list archive-file-place-list">
      ${places.map(place => {
        const display = { ...place, name: placeLocalizedDisplayText(place) };
        const name = placePrimaryName(display) || display.name || archiveText('connections.unnamedPlace');
        const location = placeSecondaryName(display) || archiveText('connections.noBroaderPlace');
        return `<div class="relation-row notes-place-item">
          ${readOnly ? `<div class="relation-row-main notes-place-main">` : `<button class="relation-row-main notes-place-main" type="button" data-archive-open-connection="place" data-archive-connection-id="${escapeHtml(place.id)}" aria-label="${escapeHtml(archiveText('connections.openPlaceNamed', { name }))}">`}
            <span class="notes-place-icon" aria-hidden="true">${icon.mapPin}</span>
            <span class="notes-place-copy"><strong data-user-content>${escapeHtml(name)}</strong><span class="notes-place-secondary">${escapeHtml(location)}</span></span>
          ${readOnly ? '</div>' : '</button>'}
          ${readOnly ? '' : `<div class="relation-actions"><button class="relation-action-button" type="button" data-archive-unlink-owner-type="file" data-archive-unlink-owner-id="${escapeHtml(file.id)}" data-archive-unlink-type="place" data-archive-unlink-id="${escapeHtml(place.id)}" aria-label="${escapeHtml(archiveText('connections.unlinkNamed', { name }))}" title="${escapeHtml(archiveText('connections.unlink'))}">${icon.unlink}</button></div>`}
        </div>`;
      }).join('')}
    </div>`;
}

function archiveFileEventRecords(
    file
)
{
    return (
        file?.linkedEventIds
        || []
    )
        .map(id =>
            archiveConnectionRecord(
                'event',
                id
            )
        )
        .filter(event =>
            Boolean(
                eventRelationItemModel(
                    event
                )
            )
        );
}

function renderArchiveFileEvents(
    file,
    readOnly
)
{
    const events =
        archiveFileEventRecords(
            file
        );

    if (!events.length)
    {
        return renderInspectorSectionEmpty(
            archiveText('fileSections.noEvents')
        );
    }

    return `
        <div
          class="
            relationship-list
            notes-event-list
          ">

          ${events
                .map(event =>
                    renderEventRelationItem({
                        event,

                        openAttributes:
                  `
                    data-archive-open-connection="event"
                    data-archive-connection-id="${escapeHtml(
                        event.id
                    )}"
                  `,

                        removeAttributes:
                  `
                    data-archive-unlink-owner-type="file"
                    data-archive-unlink-owner-id="${escapeHtml(
                        file.id
                    )}"
                    data-archive-unlink-type="event"
                    data-archive-unlink-id="${escapeHtml(
                        event.id
                    )}"
                  `,

                        removeContextLabel:
                  'file',

                        readOnly
                    })
                )
                .join('')}
        </div>
      `;
}

function archiveFileNoteRecords(
    file
)
{
    return archiveNoteIdsForFile(
        file
    )
        .map(id =>
            archiveConnectionRecord(
                'note',
                id
            )
        )
        .filter(Boolean);
}

function renderArchiveFileNotes(file, readOnly)
{
    const notes = archiveFileNoteRecords(file);

    if (!notes.length)
    {
        return renderInspectorSectionEmpty(
            archiveText('fileSections.noNotes')
        );
    }

    const items = notes.slice(0, RIGHT_SIDEBAR_LIMITS.notes).map(note =>
        renderRelatedNoteRelationItem({
            note,

            openAttributes: `
            data-archive-open-connection="note"
            data-archive-connection-id="${escapeHtml(note.id)}"
          `,

            removeAttributes: `
            data-archive-unlink-owner-type="file"
            data-archive-unlink-owner-id="${escapeHtml(file.id)}"
            data-archive-unlink-type="note"
            data-archive-unlink-id="${escapeHtml(note.id)}"
          `,

            removeContextLabel: 'file',
            readOnly
        })
    ).join('');

    return `
        <div class="relationship-list notes-related-list">
          ${items}
        </div>

        ${renderConnectedNotesFooter({
            contextType: 'archiveFile',
            contextId: file.id,
            count: notes.length
        })}
      `;
}

function renderArchiveFileSources(
    file,
    readOnly
)
{
    return renderConnectedSourceList({
        targetType:
          'file',

        targetId:
          file.id,

        projectId:
          file.projectId,

        limit:
          RIGHT_SIDEBAR_LIMITS.sources,

        emptyText:
          archiveText('fileSections.noSources'),

        readOnly
    });
}

function renderArchiveFileMetadata(
    file
)
{
    const rows = [
        [
            archiveText('metadata.folder'),
            archiveFolderPath(
                file.folderId
            )
        ],

        [
            archiveText('metadata.dateAdded'),
            archiveFormatDate(
                file.addedAt
            )
        ],

        [
            archiveText('metadata.dateModified'),
            archiveFormatDate(
                file.updatedAt
            )
        ],

        file.originalName
        && file.originalName
          !== file.name
            ? [
                archiveText('metadata.originalFilename'),
                file.originalName
            ]
            : null,

        file.mimeType
            ? [
                archiveText('metadata.mimeType'),
                file.mimeType
            ]
            : null,

        [
            archiveText('metadata.fileId'),
            file.id
        ]
    ].filter(Boolean);

    return `
        <div
          class="
            archive-file-metadata-list
          ">

          ${rows
                .map(([
                    label,
                    value
                ]) => `
              <div
                class="
                  archive-file-metadata-row
                ">

                <span>
                  ${escapeHtml(
                        label
                    )}
                </span>

                <strong data-user-content>
                  ${escapeHtml(
                        value
                    || archiveText('dates.unknown')
                    )}
                </strong>
              </div>
            `)
                .join('')}
        </div>
      `;
}

function renderArchiveSourceSection(
    sectionId,
    title,
    content,
    actionHtml = '',
    meta = '',
    footerHtml = ''
)
{
    const stateKey = `source-${sectionId}`;

    return renderInspectorSection(
        stateKey,
        title,
        meta,
        content,
        actionHtml,
        {
            inlineAction: Boolean(actionHtml),
            alwaysShowAction: true,
            open: archiveInspectorSectionIsOpen(stateKey),
            toggleAttribute: 'data-archive-section-toggle',
            sectionId: `archive-source-section-${sectionId}`,
            footerHtml
        }
    );
}

function archiveSourceConnectionRecords(
    source,
    entityType
)
{
    if (!source)
    {
        return [];
    }

    if (entityType === 'file')
    {
        return archiveFilesForSource(
            source.id
        );
    }

    return archiveConnectionIds(
        'source',
        source.id,
        entityType
    )
        .map(id =>
            archiveConnectionRecord(
                entityType,
                id
            )
        )
        .filter(Boolean);
}

function renderArchiveSourceSectionAction(
    source,
    entityType
)
{
    const config =
        archiveEntityConfig(
            entityType
        );

    if (!source || !config)
    {
        return '';
    }

    return `
        <button
          class="panel-action"
          type="button"
          data-archive-add-connection="${escapeHtml(
                entityType
            )}"
          data-archive-owner-type="source"
          data-archive-owner-id="${escapeHtml(
                source.id
            )}">

          ${renderPanelButtonLabel(
                icon.plus,
                archiveEntityText(entityType, 'add')
            )}
        </button>
      `;
}

function renderArchiveSourceConnectionContent(
    source,
    entityType,
    records
)
{
    const config =
        archiveEntityConfig(
            entityType
        );

    if (!config)
    {
        return '';
    }

    const validRecords =
        (
            Array.isArray(
                records
            )
                ? records
                : []
        )
            .filter(Boolean);

    if (!validRecords.length)
    {
        return renderInspectorSectionEmpty(
            archiveEntityText(entityType, 'empty')
        );
    }

    const previewLimits = {
        photo: RIGHT_SIDEBAR_LIMITS.photos,
        file: RIGHT_SIDEBAR_LIMITS.files,
        note: RIGHT_SIDEBAR_LIMITS.notes
    };

    // Only sections with a View all action need preview limits.
    const previewLimit = previewLimits[entityType];
    const visibleRecords = previewLimit == null
        ? validRecords
        : validRecords.slice(0, previewLimit);

    const openAttributes =
        recordId => `
          data-archive-open-connection="${escapeHtml(
                entityType
            )}"
          data-archive-connection-id="${escapeHtml(
                recordId
            )}"
        `;

    const removeAttributes =
        recordId => `
          data-archive-unlink-owner-type="source"
          data-archive-unlink-owner-id="${escapeHtml(
                source.id
            )}"
          data-archive-unlink-type="${escapeHtml(
                entityType
            )}"
          data-archive-unlink-id="${escapeHtml(
                recordId
            )}"
        `;

    const renderRelationRemoveAction =
        (
            recordId,
            label
        ) => `
          <div class="relation-actions">
            <button
              class="
                relation-action-button
                danger
              "
              type="button"
              ${removeAttributes(
                    recordId
                )}
              aria-label="${escapeHtml(archiveText('connections.unlinkNamed', { name: label }))}"
              title="${escapeHtml(archiveText('connections.unlink'))}">

              ${icon.unlink}
            </button>
          </div>
        `;

    /*
        Notes uses the shared connected-file
        component for linked Archive files.
      */
    if (entityType === 'file')
    {
        return renderConnectedFileList({
            files:
            visibleRecords,

            contextType:
            'source',

            contextId:
            source.id
        });
    }

    /*
        Reuse the Notes linked-photo grid.
      */
    if (entityType === 'photo')
    {
        return `
          <div
            class="
              connected-photo-grid
            ">

            ${visibleRecords
                .map(photo =>
                {
                    const label =
                        config.label(
                            photo
                        );

                    return `
                  <div
                    class="
                      person-connected-photo-item
                      family-connected-photo-item
                    ">

                    <button
                      class="connected-photo-button"
                      type="button"
                      ${openAttributes(
                            photo.id
                        )}
                      title="${escapeHtml(
                            label
                        )}"
                      aria-label="${escapeHtml(archiveText('connections.openInAlbums', { name: label }))}">

                      ${renderPhotoThumbnail(
                            photo,
                            {
                                label
                            }
                        )}
                    </button>

                    <button
                      class="
                        connected-note-unlink
                        connected-photo-unlink
                      "
                      type="button"
                      ${removeAttributes(
                            photo.id
                        )}
                      aria-label="${escapeHtml(archiveText('connections.unlinkFromSource', { name: label }))}"
                      title="${escapeHtml(archiveText('connections.unlinkPhoto'))}">

                      ${icon.unlink}
                    </button>
                  </div>
                `;
                })
                .join('')}
          </div>
        `;
    }

    /*
        Reuse the person rows from the
        Notes right-side panel.
      */
    if (entityType === 'person')
    {
        return `
          <div
            class="
              relationship-list
              notes-people-list
            ">

            ${visibleRecords
                .map(person =>
                {
                    const name =
                        peopleDisplayPersonName(person)
                  || archiveText('connections.unnamedPerson');

                    const dates =
                        albumPhotoPersonDates(
                            person
                        )
                  || config.meta(
                      person
                  );

                    return `
                  <div class="relation-row">
                    <button
                      class="relation-row-main"
                      type="button"
                      ${openAttributes(
                            person.id
                        )}
                      aria-label="${escapeHtml(archiveText('connections.openProfileFor', { name }))}">

                      ${renderPersonAvatar(
                            person,
                            'small-avatar',
                            {
                                element:
                            'span'
                            }
                        )}

                      <span class="relation-row-copy">
                        <strong data-user-content>
                          ${escapeHtml(
                                name
                            )}
                        </strong>

                        <span>
                          ${escapeHtml(
                                dates
                            )}
                        </span>
                      </span>
                    </button>

                    ${renderRelationRemoveAction(
                        person.id,
                        name
                    )}
                  </div>
                `;
                })
                .join('')}
          </div>
        `;
    }

    /*
        renderEventRelationItem() is already
        shared by Notes and Archive.
      */
    if (entityType === 'event')
    {
        return `
          <div
            class="
              relationship-list
              notes-event-list
            ">

            ${visibleRecords
                .map(event =>
                    renderEventRelationItem({
                        event,

                        openAttributes:
                    openAttributes(
                        event.id
                    ),

                        removeAttributes:
                    removeAttributes(
                        event.id
                    ),

                        removeContextLabel:
                    'source'
                    })
                )
                .join('')}
          </div>
        `;
    }

    /*
        Related-note rows already have a
        reusable renderer.
      */
    if (entityType === 'note')
    {
        return `
          <div
            class="
              relationship-list
              notes-related-list
            ">

            ${visibleRecords
                .map(note =>
                    renderRelatedNoteRelationItem({
                        note,

                        openAttributes:
                    openAttributes(
                        note.id
                    ),

                        removeAttributes:
                    removeAttributes(
                        note.id
                    ),

                        removeContextLabel:
                    'source'
                    })
                )
                .join('')}
          </div>
        `;
    }

    /*
        Reuse the full place presentation
        from the Notes inspector.
      */
    if (entityType === 'place')
    {
        return `
          <div
            class="
              relationship-list
              notes-place-list
            ">

            ${visibleRecords
                .map(place =>
                {
                    const display = { ...place, name: placeLocalizedDisplayText(place) };
                    const primaryName =
                        placePrimaryName(
                            display
                        )
                  || display.name
                  || archiveText('connections.unnamedPlace');

                    const secondaryName =
                        placeSecondaryName(
                            display
                        )
                  || archiveText('connections.noBroaderPlace');

                    return `
                  <div
                    class="
                      relation-row
                      notes-place-item
                    ">

                    <button
                      class="
                        relation-row-main
                        notes-place-main
                      "
                      type="button"
                      ${openAttributes(
                            place.id
                        )}
                      aria-label="${escapeHtml(archiveText('connections.openPlaceNamed', { name: primaryName }))}">

                      <span
                        class="notes-place-icon"
                        aria-hidden="true">

                        ${icon.mapPin}
                      </span>

                      <span class="notes-place-copy">
                        <strong data-user-content>
                          ${escapeHtml(
                                primaryName
                            )}
                        </strong>

                        <span class="notes-place-secondary">
                          ${escapeHtml(
                                secondaryName
                            )}
                        </span>

                      </span>
                    </button>

                    ${renderRelationRemoveAction(
                        place.id,
                        primaryName
                    )}
                  </div>
                `;
                })
                .join('')}
          </div>
        `;
    }

    /*
        Safe fallback for any connection type
        added to the Source inspector later.
      */
    return `
        <div class="notes-linked-list">
          ${visibleRecords
                .map(record =>
                {
                    const label =
                        config.label(
                            record
                        );

                    const metadata =
                        config.meta(
                            record
                        );

                    return `
                <div class="notes-linked-row">
                  <button
                    class="notes-linked-main"
                    type="button"
                    ${openAttributes(
                        record.id
                    )}
                    aria-label="${escapeHtml(archiveText('connections.openNamed', { name: label }))}">

                    <strong data-user-content>
                      ${escapeHtml(
                            label
                        )}
                    </strong>

                    <span>
                      ${escapeHtml(
                            metadata
                        )}
                    </span>
                  </button>

                  <div class="notes-linked-actions">
                    <button
                      class="
                        notes-linked-action
                        danger
                      "
                      type="button"
                      ${removeAttributes(
                            record.id
                        )}
                      aria-label="${escapeHtml(archiveText('connections.removeFromSource', { name: label }))}"
                      title="${escapeHtml(archiveText('connections.removeLink'))}">

                      ${icon.close}
                    </button>
                  </div>
                </div>
              `;
                })
                .join('')}
        </div>
      `;
}

function renderSourceConnectionViewAll(source, entityType, count)
{
    if (!source?.id || !count || !['photo', 'file', 'note'].includes(entityType)) return '';

    const label = archiveEntityText(entityType, 'viewAll', { count });

    return `
        <button
          class="panel-section-view-all"
          type="button"
          data-source-connected-view-all="${escapeHtml(entityType)}"
          data-source-connected-owner="${escapeHtml(source.id)}">
          <span>${escapeHtml(label)}</span>
          <span
            class="panel-section-view-all-icon"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </button>
      `;
}

function renderArchiveSourceConnectionSection(
    source,
    entityType
)
{
    const config =
        archiveEntityConfig(
            entityType
        );

    if (!source || !config)
    {
        return '';
    }

    const records =
        archiveSourceConnectionRecords(
            source,
            entityType
        );
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Archive');
    if (trace) appPerf.count(trace, 'linkedRecords', records.length, true);
    const countLabel =
        archiveEntityText(entityType, 'count', { count: records.length });
    return renderArchiveSourceSection(
        entityType,
        archiveEntityText(entityType, 'title'),
        renderArchiveSourceConnectionContent(
            source,
            entityType,
            records
        ),
        renderArchiveSourceSectionAction(
            source,
            entityType
        ),
        countLabel,
        renderSourceConnectionViewAll(
            source,
            entityType,
            records.length
        )
    );
}

function renderArchiveSourceDetails(
    source,
    categoryLabel,
    { allowPlaceNavigation = true } = {}
)
{
    const url =
        String(
            source.url
          || ''
        ).trim();

    const rows = [
        {
            label:
            archiveText('sourceFields.category'),

            value:
            categoryLabel
            || archiveText('sources.notCategorized')
        },
        {
            label:
            archiveText('sourceFields.obtainedFrom'),

            value:
            archiveSourceDisplayField(source, 'providedBy'),

            authored:
            true
        },
        {
            label:
            archiveText('sourceFields.storedAt'),

            value:
            archiveSourceCustodialPlaceDisplayLabel(source),

            placeId:
            archiveSourceCustodialPlace(source)?.id || '',

            authored:
            true
        },
        {
            label:
            archiveText('sourceFields.whereFound'),

            value:
            archiveSourceDisplayField(source, 'reference'),

            authored:
            true
        },
        {
            label:
            archiveText('sourceFields.website'),

            value:
            url,

            isLink:
            /^https?:\/\//i.test(url),

            authored:
            true
        },
        {
            label:
            archiveText('sourceFields.accessed'),

            value:
            source.accessedDate
                ? archiveFormatDate(
                    source.accessedDate
                )
                : ''
        },
        {
            label: archiveText('sourceFields.notes'),
            value: archiveSourceDisplayField(source, 'notes'),
            isNote: true,
            authored: true
        }
    ];

    return `
        <dl
          data-i18n-migrated
          class="
            archive-file-read-list
            archive-source-read-list
          ">

          ${rows
                .filter(row => String(row.value || '').trim())
                .map(row => `
              <div class="archive-file-read-row">
                <dt>
                  ${escapeHtml(
                        row.label
                    )}
                </dt>

                <dd${row.isNote ? ' class="archive-source-notes-value"' : ''}${row.authored ? ' data-user-content' : ''}>${row.isNote
                    ? escapeHtml(row.value)
                    : `
                  ${
                        row.placeId && allowPlaceNavigation
                            ? `
                        <button
                          class="text-action"
                          type="button"
                          data-archive-open-connection="place"
                          data-archive-connection-id="${escapeHtml(row.placeId)}">
                          ${escapeHtml(row.value)}
                        </button>
                      `
                            : row.isLink
                            ? `
                        <a
                          class="
                            text-action
                            archive-source-url
                          "
                          href="${escapeHtml(
                                row.value
                            )}"
                          target="_blank"
                          rel="noopener noreferrer">

                          ${escapeHtml(
                                row.value
                            )}
                        </a>
                      `
                            : escapeHtml(
                                row.value
                            )
                    }
                `}</dd>
              </div>
            `)
                .join('')}
        </dl>
      `;
}

function openArchiveSourceFilesModal(
    sourceId
)
{
    const source =
        archiveSourceById(
            sourceId
        );

    if (!source)
    {
        return;
    }

    const existingFileIds =
        archiveFilesForSource(
            source.id
        ).map(file =>
            file.id
        );

    openConnectedFilesModal({
        projectId:
          source.projectId
          || currentProjectId(),

        title:
          archiveEntityText('file', 'add'),

        subtitle:
          archiveSourceDisplayTitle(source),

        existingFileIds,

        onSave:
          (fileIds, context) =>
          {
              if (context?.changes) return rpCommitArchivePickerChanges('source', [source.id], 'file', fileIds, context);
              const currentSource =
                  archiveSourceById(
                      source.id
                  );

              if (!currentSource)
              {
                  return {
                      ok:
                  false
                  };
              }

              const writes =
                  fileIds.map(fileId => ({
                      ownerType:
                  'source',

                      ownerId:
                  currentSource.id,

                      entityType:
                  'file',

                      entityId:
                  fileId,

                      shouldLink:
                  true
                  }));

              const committed =
                  archiveSetConnectionsAtomically(
                      writes
                  );

              return {
                  ...committed,

                  ok:
                committed.ok
                && committed.changedCount
                  === writes.length
              };
          },

        afterSave:
          renderArchivePreservingSourceInspectorScroll,
    });
}

function renderArchiveFileInspector(
    file
)
{
    if (
        state.archiveFileEditing
        && state.archiveFileEditDraft
            ?.fileId !== file.id
    )
    {
        resetArchiveFileEditState();
    }

    const editing =
        archiveFileEditIsActive(
            file.id
        );

    const peopleCount =
        (
            file.linkedPersonIds
          || []
        ).length;

    const eventCount =
        archiveFileEventRecords(
            file
        ).length;

    const noteCount =
        archiveFileNoteRecords(
            file
        ).length;

    const sourceCount =
        sourceIdsForTarget(
            'file',
            file.id,
            file.projectId
        ).length;

    const placeCount = archiveFilePlaceIds(file).length;
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Archive');
    if (trace) appPerf.count(trace, 'linkedRecords', peopleCount + eventCount + noteCount + sourceCount + placeCount, true);

    const content = `
        ${renderArchiveFileHero(
            file,
            editing
        )}

        ${renderArchiveFileSection(
            'details',
            archiveText('details.details'),
            renderArchiveFileDetails(
                file,
                editing
            ),
            editing ? '' : `<button class="panel-action" type="button" id="archiveEditFile">${renderPanelButtonLabel(icon.edit, archiveText('actions.edit'))}</button>`
        )}

        <div data-archive-file-connections>
        ${renderArchiveFileSection(
            'people',
            archiveEntityText('person', 'title'),
            renderArchiveFilePeople(
                file,
                editing
            ),
            renderArchiveFileSectionAction(
                'person',
                archiveText('fileSections.tagPerson'),
                editing
            ),
            archiveEntityText('person', 'count', { count: peopleCount })
        )}

        ${renderArchiveFileSection(
            'events',
            archiveEntityText('event', 'title'),
            renderArchiveFileEvents(
                file,
                editing
            ),
            renderArchiveFileSectionAction(
                'event',
                archiveText('fileSections.addEvent'),
                editing
            ),
            archiveEntityText('event', 'count', { count: eventCount })
        )}

        ${renderArchiveFileSection(
            'notes',
            archiveEntityText('note', 'title'),
            renderArchiveFileNotes(
                file,
                editing
            ),
            renderArchiveFileSectionAction(
                'note',
                archiveText('fileSections.addNote'),
                editing
            ),
            archiveEntityText('note', 'count', { count: noteCount })
        )}

        ${renderArchiveFileSection(
            'sources',
            archiveEntityText('source', 'title'),
            renderArchiveFileSources(
                file,
                editing
            ),
            renderArchiveFileSectionAction(
                'source',
                archiveText('fileSections.addSource'),
                editing
            ),
            archiveEntityText('source', 'count', { count: sourceCount })
        )}

        ${renderArchiveFileSection(
            'places',
            archiveEntityText('place', 'title'),
            renderArchiveFilePlaces(file, editing),
            editing ? '' : `<button class="panel-action" type="button" data-archive-add-file-place="${escapeHtml(file.id)}">${renderPanelButtonLabel(icon.plus, archiveEntityText('place', 'add'))}</button>`,
            archiveEntityText('place', 'count', { count: placeCount })
        )}
        </div>

        ${renderArchiveFileSection(
            'metadata',
            archiveText('fileSections.metadata'),
            renderArchiveFileMetadata(
                file
            )
        )}
      `;

    return renderArchiveInspectorShell({
        showHeader:
          false,

        bodyClass:
          'archive-file-inspector-content',

        className:
          editing
              ? 'is-editing'
              : '',

        content
    });
}

function archiveFolderInspectorPath(
    folder
)
{
    return archiveMoveFolderPath(
        folder?.id || null
    );
}

function renderArchiveFolderInspector(
    folder,
    {
        mode =
            'current'
    } = {}
)
{
    if (!folder)
    {
        return renderArchiveRootInspector();
    }

    const selectedFolder =
        mode === 'selected';

    const impact =
        archiveFolderImpact(
            folder.id
        );

    const directFolders =
        archiveFolderChildren(
            folder.id
        ).length;

    const directFiles =
        archiveProjectFiles()
            .filter(file =>
                archiveFileFolderId(
                    file
                ) === folder.id
            )
            .length;

    const location =
        archiveFolderInspectorPath(
            folder
        );

    const body = `
        <div
          class="
            archive-inspector-actions
            archive-folder-inspector-actions
          ">

          <button
            class="
              button secondary
            "
            type="button"
            data-archive-create-folder
            data-archive-parent-folder="${escapeHtml(
                folder.id
            )}">

            ${icon.plus}
            ${escapeHtml(archiveText('folderInspector.newSubfolder'))}
          </button>

          <button
            class="
              button secondary
            "
            type="button"
            data-archive-add-files
            data-archive-parent-folder="${escapeHtml(
                folder.id
            )}">

            ${icon.plus}
            ${escapeHtml(archiveText('folderInspector.addFile'))}
          </button>
        </div>

        <section
          class="
            archive-inspector-section
          ">

          <div
            class="
              archive-inspector-section-head
            ">

            <strong>
              ${escapeHtml(archiveText('folderInspector.details'))}
            </strong>
          </div>

          <div
            class="
              archive-inspector-section-body
            ">

          <div
            class="
              archive-kv-list
            ">

            <div
              class="
                archive-kv
              ">

              <span>
                ${escapeHtml(archiveText('folderInspector.location'))}
              </span>

              <span>
                ${escapeHtml(
                    location
                )}
              </span>
            </div>

            <div
              class="
                archive-kv
              ">

              <span>
                ${escapeHtml(archiveText('folderInspector.created'))}
              </span>

              <span>
                ${escapeHtml(
                    archiveFormatDate(
                        folder.createdAt
                    )
                )}
              </span>
            </div>

              <div
                class="
                  archive-kv
                ">

                <span>
                  ${escapeHtml(archiveText('folderInspector.folders'))}
                </span>

                <span>
                  ${directFolders}
                </span>
              </div>

              <div
                class="
                  archive-kv
                ">

                <span>
                  ${escapeHtml(archiveText('folderInspector.files'))}
                </span>

                <span>
                  ${directFiles}
                </span>
              </div>

              <div
                class="
                  archive-kv
                ">

                <span>
                  ${escapeHtml(archiveText('folderInspector.nestedFiles'))}
                </span>

                <span>
                  ${impact.files}
                </span>
              </div>
            </div>
          </div>
        </section>
      `;

    return renderArchiveInspectorShell({
        title:
          archiveFolderDisplayName(folder),

        titleAction:
          renderArchiveInspectorRenameButton({
              type: 'folder',
              id: folder.id
          }),

        subtitle:
          selectedFolder
              ? archiveText('folderInspector.selected')
              : archiveText('folderInspector.current'),

        content:
          body
    });
}

function renderArchiveSourceInspector()
{
    const source =
        archiveSourceById(
            state.archiveSelectedSourceId
        )
        || archiveFilteredSources()[0]
        || null;

    if (!source)
    {
        return renderArchiveInspectorShell({
            title:
            archiveEntityText('source', 'title'),

            subtitle:
            archiveText('sourceInspector.noneSelected'),

            content:
            renderInspectorSectionEmpty(
                archiveText('sourceInspector.selectOrCreate')
            )
        });
    }

    const categoryLabel =
        localizedSourceCategoryLabel(
            source.category
        );

    const content = `
        ${renderArchiveSourceSection(
            'details',
            archiveText('sourceInspector.details'),
            renderArchiveSourceDetails(source, categoryLabel),
            `<button class="panel-action" type="button" data-archive-edit-source-details="${escapeHtml(source.id)}">${renderPanelButtonLabel(icon.edit, archiveText('actions.edit'))}</button>`
        )}

        ${renderArchiveSourceConnectionSection(source, 'person')}
        ${renderArchiveSourceConnectionSection(source, 'event')}
        ${renderArchiveSourceConnectionSection(source, 'photo')}
        ${renderArchiveSourceConnectionSection(source, 'file')}
        ${renderArchiveSourceConnectionSection(source, 'note')}
        ${renderArchiveSourceConnectionSection(source, 'place')}
      `;

    return renderArchiveInspectorShell({
        title:
          archiveSourceDisplayTitle(source),

        bodyClass:
          'archive-source-inspector-content',

        content
    });
}

