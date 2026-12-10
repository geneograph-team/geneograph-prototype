const defaultArchiveFileFilters =
    Object.freeze({
        scope: 'all',
        fileType: 'all',
        connections: 'all',
        sourceIds:
          Object.freeze([]),
        personIds:
          Object.freeze([]),
        placeIds:
          Object.freeze([]),
        documentYears:
          Object.freeze({
              mode:
              '',
              from:
              '',
              to:
              ''
          }),

        favouriteOnly:
          false
    });

function archiveFilePersonIds(
    file
)
{
    return archiveUniqueIds(
        file?.linkedPersonIds
        || []
    );
}

function archiveFilePlaceIds(file)
{
    return archiveUniqueIds([file?.documentPlaceId, ...(file?.linkedPlaceIds || [])].filter(Boolean));
}

function archiveSetFilePlaces(file, placeIds, { notify = true } = {})
{
    const ids = archiveUniqueIds(placeIds || []);
    if (!file || ids.some(id =>
    {
        const place = getPlace(id);
        return !place || place.projectId !== file.projectId;
    })) return false;
    const documentPlaceId = ids.includes(file.documentPlaceId) ? file.documentPlaceId : null;
    const relatedIds = ids.filter(id => id !== documentPlaceId);
    const previousRelatedIds = file.linkedPlaceIds || [];
    if ((file.documentPlaceId || null) === documentPlaceId
        && relatedIds.length === previousRelatedIds.length
        && relatedIds.every((id, index) => id === previousRelatedIds[index])) return true;

    archiveApplyDocumentPlace(file, documentPlaceId, ids);
    file.updatedAt = new Date().toISOString();
    if (notify) markPrototypeSessionEdited(file.projectId, ['archive']);
    return true;
}

function archiveFilterCollator()
{
    return new Intl.Collator(
        i18nLanguage(),
        {
            sensitivity:
            'base'
        }
    );
}

function archivePersonFilterOptions()
{
    const files =
        archiveProjectFiles();

    const counts =
        new Map();

    files.forEach(file =>
    {
        archiveFilePersonIds(
            file
        ).forEach(personId =>
        {
            counts.set(
                personId,
                (
                    counts.get(personId)
              || 0
                ) + 1
            );
        });
    });

    return getPeople(
        currentProjectId()
    )
        .filter(person =>
            counts.has(person.id)
        )
        .map(person => ({
            value:
            person.id,
            person,

            label:
            peopleDisplayPersonName(
                person
            ),
            recordKind: 'person', records: [person],

            count:
            counts.get(person.id)
            || 0
        }))
        .sort(
            (left, right) =>
                archiveFilterCollator()
                    .compare(
                        left.label,
                        right.label
                    )
        );
}

function archivePlaceFilterOptions()
{
    const files =
        archiveProjectFiles();

    const counts =
        new Map();

    files.forEach(file =>
    {
        archiveFilePlaceIds(
            file
        ).forEach(placeId =>
        {
            counts.set(
                placeId,
                (
                    counts.get(placeId)
              || 0
                ) + 1
            );
        });
    });

    return [
        ...counts.entries()
    ]
        .map(([
            placeId,
            count
        ]) =>
        {
            const place =
                getPlace(placeId);

            return {
                value:
              placeId,

                label:
              (place ? placeLocalizedDisplayText(place) : '')
              || placeId,
                recordKind: 'place', records: [place],

                /*
            * Alternative names improve searching,
            * but are not displayed or localized.
            */
                keywords:
              place?.alternativeNames
              || [],

                count
            };
        })
        .sort(
            (left, right) =>
                archiveFilterCollator()
                    .compare(
                        left.label,
                        right.label
                    )
        );
}

// Labels resolve at render time so the schema follows the current language.
const archiveFilterOption = (value, key) => Object.freeze({
    value,
    get label() { return archiveText(`filters.options.${key}`); }
});

// Object spread would read a getter once at load, so the text getters are defined, not spread.
const archiveFilterField = (definition, labelKey, extra = {}) =>
    Object.freeze(Object.defineProperties({ ...definition }, sharedFilterTextGetters(archiveText, {
        label: labelKey, placeholder: extra.placeholder, checkboxLabel: extra.checkboxLabel, section: extra.section
    })));

// Sections: File, Connections, Date.
const archiveFileFilterSchema =
    Object.freeze([
        archiveFilterField({
            key: 'scope', control: 'select', defaultValue: 'all',
            options: Object.freeze([archiveFilterOption('all', 'allArchive'), archiveFilterOption('folder', 'currentFolder')])
        }, 'location', { section: 'sectionFile' }),
        archiveFilterField({
            key: 'fileType', control: 'select', defaultValue: 'all',
            options: Object.freeze([
                archiveFilterOption('all', 'allTypes'),
                archiveFilterOption('pdf', 'pdf'),
                archiveFilterOption('img', 'images'),
                archiveFilterOption('doc', 'documents'),
                archiveFilterOption('sheet', 'spreadsheets'),
                archiveFilterOption('audio', 'audio'),
                archiveFilterOption('archive', 'archiveFiles')
            ])
        }, 'fileType', { section: 'sectionFile' }),
        archiveFilterField({ key: 'favouriteOnly', control: 'boolean', defaultValue: false },
            'favourites', { checkboxLabel: 'favouritesOnly', section: 'sectionFile' }),
        archiveFilterField({
            key: 'connections', control: 'select', defaultValue: 'all',
            options: Object.freeze([
                archiveFilterOption('all', 'allFiles'),
                archiveFilterOption('linked', 'linkedFiles'),
                archiveFilterOption('unlinked', 'unlinkedFiles')
            ])
        }, 'connections', { section: 'sectionLinks' }),
        archiveFilterField({
            key: 'sourceIds', control: 'combobox', multiple: true,
            defaultValue: Object.freeze([]), searchOnly: true, getOptions: connectedSourceFilterOptions
        }, 'sources', { placeholder: 'searchSources', section: 'sectionLinks' }),
        archiveFilterField({
            key: 'personIds', control: 'combobox', multiple: true,
            defaultValue: Object.freeze([]), personSearch: true, searchOnly: true, getOptions: archivePersonFilterOptions
        }, 'people', { placeholder: 'searchPeople', section: 'sectionLinks' }),
        archiveFilterField({
            key: 'placeIds', control: 'combobox', multiple: true,
            defaultValue: Object.freeze([]), searchOnly: true, getOptions: archivePlaceFilterOptions
        }, 'places', { placeholder: 'searchPlaces', section: 'sectionLinks' }),
        archiveFilterField({
            key: 'documentYears', control: 'year-range', knownModes: true,
            defaultValue: Object.freeze({ mode: '', from: '', to: '' })
        }, 'documentDate', { section: 'sectionDate' })
    ]);

const archiveSourceFilterSchema =
    Object.freeze([
        archiveFilterField({
            key: 'sourceCategory', control: 'select', defaultValue: 'all',
            getOptions: () => [
                { value: 'all', label: archiveText('filters.options.allSourceCategories') },
                ...SOURCE_CATEGORIES.map(category => ({
                    value: category.value,
                    label: localizedSourceCategoryLabel(category.value)
                })),
                { value: 'uncategorized', label: archiveText('sources.notCategorized') }
            ]
        }, 'sourceCategory'),
        archiveFilterField({
            key: 'sourceConnections', control: 'select', defaultValue: 'all',
            options: Object.freeze([
                archiveFilterOption('all', 'anyConnectionStatus'),
                archiveFilterOption('linked', 'withConnections'),
                archiveFilterOption('unlinked', 'withoutConnections')
            ])
        }, 'connectionStatus'),
        archiveFilterField({ key: 'sourceFavouriteOnly', control: 'boolean', defaultValue: false },
            'favourites', { checkboxLabel: 'favouriteSourcesOnly' })
    ]);

function archiveFileFiltersWithDefaults(
    filters =
        state.archiveFileFilters
)
{
    return cloneSharedFilterValues(
        archiveFileFilterSchema,
        { ...defaultArchiveFileFilters, ...(filters || {}) }
    );
}

function archiveEffectiveFileFilters()
{
    const filters =
        archiveFileFiltersWithDefaults();

    /*
      * The Favourites sidebar item is a shortcut
      * into the same predicate, not a second
      * filtering implementation.
      */
    if (
        state.archiveView
          === 'favorites'
    )
    {
        filters.favouriteOnly =
            true;
    }

    return filters;
}

function archiveFileFilteringActive(
    filters =
        archiveEffectiveFileFilters()
)
{
    const structuredFilterActive =
        archiveFileFilterSchema
            .filter(definition =>
                definition.key !== 'scope'
            )
            .some(definition =>
                sharedFilterValueIsActive(
                    definition,
                    filters[
                        definition.key
                    ]
                )
            );

    return Boolean(
        String(
            state.archiveSearch || ''
        ).trim()
        || structuredFilterActive
    );
}

const ARCHIVE_NAVIGATION_HISTORY_LIMIT =
    50;

function archiveIsLocationView(
    view
)
{
    return (
        view === 'files'
        || view === 'favorites'
    );
}

function archiveNormalizeLocationSnapshot(
    snapshot = {}
)
{
    const view =
        snapshot.view === 'favorites'
            ? 'favorites'
            : 'files';

    const selectedFile =
        archiveFileById(
            snapshot.selectedFileId
        );

    const fileFilters =
        archiveFileFiltersWithDefaults(
            snapshot.fileFilters
        );

    if (view === 'favorites')
    {
        fileFilters.favouriteOnly =
            true;
    }

    return {
        view,

        folderId:
          archiveNormalizeFolderId(
              snapshot.folderId
          ),

        search:
          String(
              snapshot.search || ''
          ),

        fileFilters,

        filterPresentation:
          snapshot.filterPresentation
            === 'folders'
              ? 'folders'
              : 'flat',

        filterScopeFolderId:
          archiveNormalizeFolderId(
              snapshot.filterScopeFolderId
          ),

        selectedFileId:
          selectedFile?.id
          || null,

        inspectorCollapsed:
          Boolean(
              snapshot.inspectorCollapsed
          ),
        fileLayout: ['details', 'tiles', 'images'].includes(snapshot.fileLayout) ? snapshot.fileLayout : 'details'
    };
}

function archiveCurrentLocationSnapshot()
{
    return archiveNormalizeLocationSnapshot({
        fileLayout: state.archiveFileLayout,
        view:
          state.archiveView,

        folderId:
          state.archiveSelectedFolderId,

        search:
          state.archiveSearch,

        fileFilters:
          state.archiveFileFilters,

        filterPresentation:
          state.archiveFilterPresentation,

        filterScopeFolderId:
          state.archiveFilterScopeFolderId,

        selectedFileId:
          state.archiveSelectedFileId,

        inspectorCollapsed:
          state.archiveInspectorCollapsed
    });
}

function archiveLocationSnapshotKey(
    snapshot
)
{
    const normalized =
        archiveNormalizeLocationSnapshot(
            snapshot
        );

    return JSON.stringify([
        normalized.view,
        normalized.folderId,
        normalized.search,
        normalized.fileFilters,
        normalized.filterPresentation,
        normalized.filterScopeFolderId,
        normalized.selectedFileId,
        normalized.inspectorCollapsed
    ]);
}

function archivePushHistoryEntry(
    stack,
    snapshot
)
{
    const normalized =
        archiveNormalizeLocationSnapshot(
            snapshot
        );

    const previous =
        stack[
            stack.length - 1
        ];

    if (
        previous
        && archiveLocationSnapshotKey(
            previous
        )
          === archiveLocationSnapshotKey(
              normalized
          )
    )
    {
        return;
    }

    stack.push(
        normalized
    );

    if (
        stack.length
          > ARCHIVE_NAVIGATION_HISTORY_LIMIT
    )
    {
        stack.splice(
            0,
            stack.length
            - ARCHIVE_NAVIGATION_HISTORY_LIMIT
        );
    }
}

function archiveRememberCurrentLocation()
{
    if (
        !archiveIsLocationView(
            state.archiveView
        )
    )
    {
        return;
    }

    archivePushHistoryEntry(
        state.archiveNavigationBackStack,
        archiveCurrentLocationSnapshot()
    );
}

function archiveApplyLocationSnapshot(
    snapshot
)
{
    const normalized =
        archiveNormalizeLocationSnapshot(
            snapshot
        );

    state.archiveView =
        normalized.view;

    state.archiveSelectedFolderId =
        normalized.folderId;

    state.archiveSearch =
        normalized.search;

    state.archiveFileFilters =
        archiveFileFiltersWithDefaults(
            normalized.fileFilters
        );

    state.archiveFilterPresentation =
        normalized.filterPresentation;

    state.archiveFilterScopeFolderId =
        normalized.filterScopeFolderId;

    state.archiveSelectedFileId =
        normalized.selectedFileId;

    state.archiveSelectedFolderItemId =
        null;

    state.archiveSelectedFileIds =
        [];

    state.archiveSelectedFolderIds =
        [];

    state.archiveInspectorCollapsed =
        normalized.inspectorCollapsed;
    state.archiveFileLayout = normalized.fileLayout;
}

function archivePrepareTreeForLocation(
    folderId,
    {
        expandCurrent =
            false
    } = {}
)
{
    const normalizedFolderId =
        archiveNormalizeFolderId(
            folderId
        );

    if (!normalizedFolderId)
    {
        state.archivePendingTreeRevealId =
            null;

        return;
    }

    const path =
        archiveFolderAncestors(
            normalizedFolderId
        );

    const foldersToExpand =
        expandCurrent
            ? path
            : path.slice(
                0,
                -1
            );

    foldersToExpand.forEach(
        folder =>
        {
            state
                .archiveExpandedFolders[
                    folder.id
                ] = true;
        }
    );

    state.archivePendingTreeRevealId =
        normalizedFolderId;
}

function archiveNavigateToLocationCommit(
    location = {},
    {
        recordHistory =
            true,

        clearForward =
            true,

        expandCurrent =
            false,

        renderMode =
            'archive'
    } = {}
)
{
    const currentIsLocation =
        archiveIsLocationView(
            state.archiveView
        );

    const current =
        archiveCurrentLocationSnapshot();

    const base =
        currentIsLocation
            ? current
            : archiveNormalizeLocationSnapshot({
                fileLayout: state.archiveFileLayout,
                view:
                location.view
                || 'files',

                folderId:
                null,

                search:
                '',

                fileFilters:
                archiveFileFiltersWithDefaults(
                    state.archiveFileFilters
                ),

                filterPresentation:
                state.archiveFilterPresentation,

                filterScopeFolderId:
                state.archiveFilterScopeFolderId,

                selectedFileId:
                null,

                inspectorCollapsed:
                false
            });

    const target =
        archiveNormalizeLocationSnapshot({
            ...base,
            ...location
        });
    if (target.fileLayout === 'images' && target.selectedFileId
        && archiveFileKind(archiveFileById(target.selectedFileId)) !== 'img')
        target.fileLayout = 'details';

    const changed =
        !currentIsLocation
        || archiveLocationSnapshotKey(
            current
        )
          !== archiveLocationSnapshotKey(
              target
          );

    if (
        recordHistory
        && currentIsLocation
        && changed
    )
    {
        archivePushHistoryEntry(
            state.archiveNavigationBackStack,
            current
        );
    }

    if (
        clearForward
        && changed
    )
    {
        state.archiveNavigationForwardStack =
            [];
    }

    archiveApplyLocationSnapshot(
        target
    );

    archivePrepareTreeForLocation(
        target.folderId,
        {
            expandCurrent
        }
    );

    ensureArchiveSelection();

    if (
        renderMode === 'app'
    )
    {
        render();
    }
    else
    {
        renderArchive();
    }
}

function archiveNavigationCanGoBack()
{
    return Boolean(
        state
            .archiveNavigationBackStack
            .length
    );
}

function archiveNavigationCanGoForward()
{
    return Boolean(
        state
            .archiveNavigationForwardStack
            .length
    );
}

function archiveNavigationCanGoUp()
{
    return Boolean(
        archiveFolderById(
            state.archiveSelectedFolderId
        )
    );
}

function archiveNavigateBackCommit()
{
    const target =
        state
            .archiveNavigationBackStack
            .pop();

    if (!target)
    {
        return;
    }

    if (
        archiveIsLocationView(
            state.archiveView
        )
    )
    {
        archivePushHistoryEntry(
            state.archiveNavigationForwardStack,
            archiveCurrentLocationSnapshot()
        );
    }

    archiveApplyLocationSnapshot(
        target
    );

    archivePrepareTreeForLocation(
        target.folderId
    );

    ensureArchiveSelection();
    renderArchive();
}

function archiveNavigateForwardCommit()
{
    const target =
        state
            .archiveNavigationForwardStack
            .pop();

    if (!target)
    {
        return;
    }

    if (
        archiveIsLocationView(
            state.archiveView
        )
    )
    {
        archivePushHistoryEntry(
            state.archiveNavigationBackStack,
            archiveCurrentLocationSnapshot()
        );
    }

    archiveApplyLocationSnapshot(
        target
    );

    archivePrepareTreeForLocation(
        target.folderId
    );

    ensureArchiveSelection();
    renderArchive();
}

function archiveNavigateUpCommit()
{
    const currentFolder =
        archiveFolderById(
            state.archiveSelectedFolderId
        );

    if (!currentFolder)
    {
        return;
    }

    const scopeRoot =
        archiveFileFilteringActive()
        && archiveEffectiveFileFilters()
            .scope === 'folder'
            ? archiveNormalizeFolderId(
                state.archiveFilterScopeFolderId
            )
            : null;

    if (
        scopeRoot
        && currentFolder.id === scopeRoot
    )
    {
        return;
    }

    archiveNavigateToLocationCommit({
        folderId:
          archiveFolderParentId(
              currentFolder
          ),

        selectedFileId:
          null,

        inspectorCollapsed:
          false
    });
}
/*
      Public navigation functions always protect
      an active file-edit draft.
    */

function archiveNavigateToLocation(
    location = {},
    options = {}
)
{
    const navigate = () => archiveNavigateToLocationCommit(location, options);
    if (typeof archiveDiagnosticRun === 'function') archiveDiagnosticRun('folderNavigation', navigate, 'full');
    else navigate();
}

function archiveNavigateBack()
{
    if (typeof archiveDiagnosticRun === 'function') archiveDiagnosticRun('folderNavigation', archiveNavigateBackCommit, 'full');
    else archiveNavigateBackCommit();
}

function archiveNavigateForward()
{
    if (typeof archiveDiagnosticRun === 'function') archiveDiagnosticRun('folderNavigation', archiveNavigateForwardCommit, 'full');
    else archiveNavigateForwardCommit();
}

function archiveNavigateUp()
{
    if (typeof archiveDiagnosticRun === 'function') archiveDiagnosticRun('folderNavigation', archiveNavigateUpCommit, 'full');
    else archiveNavigateUpCommit();
}

function selectArchiveFolderItem(
    folderId
)
{
    const folder =
        archiveFolderById(
            folderId
        );

    if (!folder)
    {
        return;
    }

    // File and folder detail selection are mutually exclusive.
    state.archiveSelectedFolderItemId = folder.id;
    state.archiveSelectedFileId = null;
    state.archiveInspectorCollapsed = false;
    renderArchiveMain();
}

function archiveOpenFolder(
    folderId
)
{
    const folder =
        archiveFolderById(
            folderId
        );

    if (!folder)
    {
        return;
    }

    archiveNavigateToLocation(
        {
            view: 'files',

            folderId:
            folder.id,

            fileFilters: state.archiveView === 'favorites'
                ? { ...archiveFileFiltersWithDefaults(), favouriteOnly: false }
                : archiveFileFiltersWithDefaults(),

            // Opening a folder keeps Folder structure only inside an active search or filter.
            filterPresentation: archiveFileFilteringActive() ? state.archiveFilterPresentation : 'flat',

            selectedFileId:
            null,

            inspectorCollapsed:
            false
        },
        {
            expandCurrent:
            true
        }
    );
}

function archivePruneNavigationHistory()
{
    const cleanStack =
        stack =>
        {
            const result = [];

            stack.forEach(
                snapshot =>
                {
                    const folderValid =
                        archiveIsRootLocation(
                            snapshot.folderId
                        )
                || Boolean(
                    archiveFolderById(
                        snapshot.folderId
                    )
                );

                    if (!folderValid)
                    {
                        return;
                    }

                    const normalized =
                        archiveNormalizeLocationSnapshot(
                            snapshot
                        );

                    const previous =
                        result[
                            result.length - 1
                        ];

                    if (
                        previous
                && archiveLocationSnapshotKey(
                    previous
                )
                  === archiveLocationSnapshotKey(
                      normalized
                  )
                    )
                    {
                        return;
                    }

                    result.push(
                        normalized
                    );
                }
            );

            return result.slice(
                -ARCHIVE_NAVIGATION_HISTORY_LIMIT
            );
        };

    state.archiveNavigationBackStack =
        cleanStack(
            state.archiveNavigationBackStack
          || []
        );

    state.archiveNavigationForwardStack =
        cleanStack(
            state.archiveNavigationForwardStack
          || []
        );
}

function openArchiveLocation(
    location,
    {
        recordHistory =
            true,

        expandCurrent =
            false
    } = {}
)
{
    state.activeModule =
        'Archive';

    archiveNavigateToLocation(
        location,
        {
            recordHistory,
            expandCurrent,
            renderMode:
            'app'
        }
    );
}

function archiveProjectFiles()
{
    const projectId = currentProjectId();
    return projectId
        ? (sampleData.archiveFiles || []).filter(file => file.projectId === projectId)
        : [];
}

function archiveProjectSources()
{
    const projectId = currentProjectId();
    return projectId
        ? (sampleData.sources || []).filter(source => source.projectId === projectId)
        : [];
}

function archiveFileKind(file)
{
    const value = String(file?.kind || file?.type || '').toLowerCase();
    if (value.includes('folder')) return 'folder';
    if (value.includes('pdf')) return 'pdf';
    if (value.includes('image') || value.includes('img') || /\.(jpg|jpeg|png|tif|tiff|webp)$/i.test(file?.name || '')) return 'img';
    if (value.includes('audio') || /\.(mp3|wav|m4a)$/i.test(file?.name || '')) return 'audio';
    if (value.includes('spreadsheet') || /\.(xlsx|xls|csv)$/i.test(file?.name || '')) return 'sheet';
    if (value.includes('document') || /\.(docx|doc|rtf|txt)$/i.test(file?.name || '')) return 'doc';
    if (/\.(zip|7z|rar)$/i.test(file?.name || '')) return 'archive';
    return 'file';
}

function archiveFileTypeLabel(file)
{
    const kind = archiveFileKind(file);
    return kind === 'file'
        ? file?.type || archiveText('fileTypes.file')
        : archiveText(`fileTypes.${kind}`);
}

function renderArchiveDetailsPreview(file)
{
    const badge = archiveFileIcon(file);
    return archiveFileKind(file) === 'img'
        ? `<span class="archive-details-preview" data-archive-details-preview="${escapeHtml(file.id)}">${badge}</span>`
        : badge;
}

function archiveFileIcon(file, formatLabel = '')
{
    const kind = archiveFileKind(file);
    if (kind === 'folder') return `<span class="archive-file-icon folder" aria-hidden="true">${icon.folderyellow}</span>`;
    // Documents and spreadsheets show their actual extension (CSV, TXT, DOCX); others keep the category badge (#721).
    const extension = String(file?.name || '').split('.').pop().toLowerCase();
    const shownExtension = ({ sheet: ['csv', 'xls', 'xlsx'], doc: ['doc', 'docx', 'rtf', 'txt'] })[kind]?.includes(extension) ? extension.toUpperCase() : '';
    const label = formatLabel || shownExtension || ({ pdf: 'PDF', img: 'IMG', audio: 'AUD', sheet: 'XLS', doc: 'DOC', archive: 'ZIP', file: 'FILE' })[kind];
    // Labels longer than three letters (DOCX, XLSX, FILE) shrink with the badge so they fit (#755).
    const longLabel = label.length > 3 ? ' is-long-label' : '';
    return `<span class="archive-file-icon ${kind}${longLabel}" aria-hidden="true"><span class="archive-file-icon-label">${escapeHtml(label)}</span></span>`;
}

function connectedFileMeta(
    file
)
{
    if (!file)
    {
        return archiveText('fileTypes.archive');
    }

    return [
        archiveFileTypeLabel(
            file
        ),

        String(
            formatMediaBytes(file.sizeBytes) || ''
        ).trim()
    ]
        .filter(Boolean)
        .join(' · ')
        || archiveText('fileTypes.archive');
}

function connectedFileContextConfig(
    contextType
)
{
    return {
        person: {
            record:
            contextId =>
                getPerson(
                    contextId
                ),

            label:
            record =>
                peopleDisplayPersonName(record)
              || archiveText('connectedFiles.thisRecord.person'),

            isLinked:
            (
                file,
                contextId
            ) =>
                archiveConnectionIds(
                    'file',
                    file.id,
                    'person'
                ).includes(
                    contextId
                ),

            unlink:
            (
                file,
                contextId
            ) =>
                archiveSetConnection(
                    'file',
                    file.id,
                    'person',
                    contextId,
                    false
                )
        },

        note: {
            record:
            contextId =>
                getNote(
                    contextId,
                    {
                        includeArchived:
                    true
                    }
                ),

            label:
            record =>
                noteDisplayTitle(record),

            isLinked:
            (
                file,
                contextId
            ) =>
                archiveConnectionIds(
                    'file',
                    file.id,
                    'note'
                ).includes(
                    contextId
                ),

            unlink:
            (
                file,
                contextId
            ) =>
                archiveSetConnection(
                    'file',
                    file.id,
                    'note',
                    contextId,
                    false
                )
        },

        place: {
            record:
            contextId =>
                getPlace(
                    contextId
                ),

            label:
            record =>
                placeLocalizedDisplayText(record)
              || archiveText('connectedFiles.thisRecord.place'),

            isLinked:
            (
                file,
                contextId
            ) =>
                archiveConnectionIds(
                    'file',
                    file.id,
                    'place'
                ).includes(
                    contextId
                ),

            unlink:
            (
                file,
                contextId
            ) =>
                archiveSetConnection(
                    'file',
                    file.id,
                    'place',
                    contextId,
                    false
                )
        },

        source: {
            record:
            contextId =>
                archiveSourceById(
                    contextId
                ),

            label:
            record =>
                archiveSourceDisplayTitle(record),

            isLinked:
            (
                file,
                contextId
            ) =>
                archiveConnectionIds(
                    'source',
                    contextId,
                    'file'
                ).includes(
                    file.id
                ),

            unlink:
            (
                file,
                contextId
            ) =>
                archiveSetConnection(
                    'source',
                    contextId,
                    'file',
                    file.id,
                    false
                )
        }
    }[
        contextType
    ] || null;
}

function renderConnectedFileItem({
    file,

    contextType =
        '',

    contextId =
        '',

    allowUnlink =
        true
} = {})
{
    if (!file)
    {
        return '';
    }

    const title =
        file.name
        || archiveFileDisplayField(file, 'title')
        || archiveText('files.untitled');

    const meta =
        connectedFileMeta(
            file
        );

    const contextConfig =
        connectedFileContextConfig(
            contextType
        );

    const unlinkSupported =
        Boolean(
            allowUnlink
          && contextId
          && contextConfig
        );

    return `
        <div
          class="
            connected-file-item

            ${
                unlinkSupported
                    ? 'can-unlink'
                    : ''
            }
          ">

          <button
            class="
              connected-file-main
            "
            type="button"
            data-connected-file-id="${escapeHtml(
                file.id
            )}"
            aria-label="${escapeHtml(archiveText('connectedFiles.openNamed', { name: title }))}">

            ${archiveFileIcon(
                file
            )}

            <span
              class="
                connected-file-copy
              ">

              <strong
                class="
                  connected-file-title
                "
                data-user-content
                title="${escapeHtml(
                    title
                )}">

                ${escapeHtml(
                    title
                )}
              </strong>

              <span
                class="
                  connected-file-meta
                "
                title="${escapeHtml(
                    meta
                )}">

                ${escapeHtml(
                    meta
                )}
              </span>
            </span>
          </button>

          ${
                unlinkSupported
                    ? `
                <button
                  class="
                    connected-file-unlink
                  "
                  type="button"
                  data-connected-file-unlink="${escapeHtml(
                        file.id
                    )}"
                  data-connected-file-context-type="${escapeHtml(
                        contextType
                    )}"
                  data-connected-file-context-id="${escapeHtml(
                        contextId
                    )}"
                  aria-label="${escapeHtml(archiveText(`connectedFiles.unlinkFrom.${contextType}`, { name: title }))}"
                  title="${escapeHtml(archiveText('connectedFiles.unlinkFile'))}">

                  ${icon.unlink}
                </button>
              `
                    : ''
            }
        </div>
      `;
}

function renderConnectedFileList({
    files =
        [],

    limit =
        null,

    emptyText =
        archiveText('connectedFiles.noFilesLinked'),

    contextType =
        '',

    contextId =
        '',

    allowUnlink =
        true
} = {})
{
    const validFiles =
        (
            Array.isArray(
                files
            )
                ? files
                : []
        )
            .filter(Boolean);

    if (!validFiles.length)
    {
        return `
          <div

            class="
              connected-file-empty
            ">

            ${escapeHtml(
                emptyText
            )}
          </div>
        `;
    }

    /*
        null means "no extra limit".
        Do not convert null to Number(null) === 0.
      */
    const hasLimit =
        limit !== null
        && limit !== undefined
        && Number.isFinite(
            Number(
                limit
            )
        )
        && Number(
            limit
        ) >= 0;

    const visibleFiles =
        hasLimit
            ? validFiles.slice(
                0,
                Number(
                    limit
                )
            )
            : validFiles;

    return `
        <div

          class="
            connected-file-list
          ">

          ${visibleFiles
                .map(file =>
                    renderConnectedFileItem({
                        file,

                        contextType,

                        contextId,

                        allowUnlink
                    })
                )
                .join('')}
        </div>
      `;
}

function connectedFileRelationshipExists({
    fileId,
    contextType,
    contextId
})
{
    const file =
        archiveFileById(
            fileId
        );

    const config =
        connectedFileContextConfig(
            contextType
        );

    if (
        !file
        || !config
        || !contextId
    )
    {
        return false;
    }

    return Boolean(
        config.isLinked(
            file,
            contextId
        )
    );
}

function unlinkConnectedFileRelationship({
    fileId,
    contextType,
    contextId
})
{
    const file =
        archiveFileById(
            fileId
        );

    const config =
        connectedFileContextConfig(
            contextType
        );

    if (
        !file
        || !config
        || !contextId
    )
    {
        return false;
    }

    if (
        !config.isLinked(
            file,
            contextId
        )
    )
    {
        return false;
    }

    return Boolean(
        config.unlink(
            file,
            contextId
        )
    );
}

function openConnectedFileUnlinkConfirm({
    fileId,
    contextType,
    contextId,
    onUnlinked =
        null
} = {})
{
    const file =
        archiveFileById(
            fileId
        );

    const config =
        connectedFileContextConfig(
            contextType
        );

    if (
        !file
        || !config
        || !contextId
    )
    {
        return;
    }

    if (
        !connectedFileRelationshipExists({
            fileId,
            contextType,
            contextId
        })
    )
    {
        showToast(archiveText('toasts.fileNoLongerLinked'));

        return;
    }

    const contextRecord =
        config.record(
            contextId
        );

    if (!contextRecord)
    {
        showToast(archiveText('toasts.linkedRecordNotFound'));

        return;
    }

    const fileName =
        file.name
        || archiveFileDisplayField(file, 'title')
        || archiveText('files.untitled');

    const contextName =
        config.label(
            contextRecord
        );

    openModal(`
        <div
          class="
            modal
            connected-file-unlink-modal
          "
          role="dialog"
          aria-modal="true"

          aria-labelledby="connectedFileUnlinkTitle">

          <div class="modal-header">
            <div>
              <h2
                id="connectedFileUnlinkTitle">

                ${escapeHtml(archiveText(`connectedFiles.unlinkTitle.${contextType}`))}
              </h2>

              <p data-user-content>
                ${escapeHtml(
                    fileName
                )}
              </p>
            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(archiveText('connectedFiles.closeUnlink'))}">

              ${icon.close}
            </button>
          </div>

          <div
            class="
              modal-body
              unlink-relationship-body
            ">

            <div
              class="
                unlink-relationship-warning
                connected-file-unlink-warning
              ">

              <strong>
                ${escapeHtml(archiveText('connectedFiles.notDeleted'))}
              </strong>

              <span>
                ${escapeHtml(archiveText('connectedFiles.unlinkWarning', { file: fileName, record: contextName }))}
              </span>
            </div>
          </div>

          <div class="modal-footer">
            <button
              class="
                button
                secondary
              "
              type="button"
              data-close>

              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="
                button
                danger
              "
              type="button"
              data-confirm-connected-file-unlink>

              ${escapeHtml(archiveText('connectedFiles.unlinkFile'))}
            </button>
          </div>
        </div>
      `);

    modalBackdrop
        .querySelector(
            '[data-confirm-connected-file-unlink]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const unlinked =
                    unlinkConnectedFileRelationship({
                        fileId:
                  file.id,

                        contextType,

                        contextId
                    });

                /*
              Match the Connected Note flow:
              close before rerendering the source
              inspector.
            */
                closeModal();

                if (!unlinked)
                {
                    showToast(archiveText('toasts.fileNotUnlinked'));

                    return;
                }

                if (
                    typeof onUnlinked
              === 'function'
                )
                {
                    onUnlinked({
                        fileId:
                  file.id,

                        contextType,

                        contextId
                    });
                }
                else
                {
                    render();
                }

                showToast(archiveText(`connectedFiles.unlinked.${contextType}`));
            }
        );
}

// A click previews the file in place (#738); onOpen(fileId) replaces that for callers with their own preview.
function bindConnectedFileLinks(
    root,
    {
        onUnlinked =
            null,
        onOpen =
            null
    } = {}
)
{
    if (!root)
    {
        return;
    }

    root
        .querySelectorAll(
            '[data-connected-file-id]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    if (onOpen) onOpen(button.dataset.connectedFileId);
                    else openRecordPreviewFromList({
                        kind: 'archive', button, selector: '[data-connected-file-id]', idOf: row => row.dataset.connectedFileId,
                        open: openFamilyArchiveItem, unlinkSelector: id => `[data-connected-file-unlink="${id}"]`
                    });
                }
            );
        });

    root
        .querySelectorAll(
            '[data-connected-file-unlink]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                event =>
                {
                    event.preventDefault();
                    event.stopPropagation();

                    openConnectedFileUnlinkConfirm({
                        fileId:
                  button.dataset
                      .connectedFileUnlink,

                        contextType:
                  button.dataset
                      .connectedFileContextType
                  || '',

                        contextId:
                  button.dataset
                      .connectedFileContextId
                  || '',

                        onUnlinked
                    });
                }
            );
        });
}

