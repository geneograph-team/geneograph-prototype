// Project continuation, activation, module navigation and the start-page project list.

function formatProjectCount(count)
{
    const value = Number.isFinite(Number(count)) ? Number(count) : 0;
    return i18nT('projects:library.projectCount', { count: value });
}

function projectModuleIcon(moduleName)
{
    if (moduleName === 'Projects') return icon.home;
    if (moduleName === 'Family Tree') return icon.tree;
    if (moduleName === 'People') return icon.people;
    if (moduleName === 'Geneograph') return icon.whiteboard;
    if (moduleName === 'Albums') return icon.image;
    if (moduleName === 'Archive') return icon.file;
    if (moduleName === 'Notes') return icon.note;
    if (moduleName === 'Places') return icon.mapPin;
    if (moduleName === 'Publish') return icon.export;
    return icon.home;
}

const PROJECT_CONTINUATION_STORAGE_KEY = 'geneograph.projectContinuation';

function normalizeProjectContinuation(value)
{
    if (!value || typeof value !== 'object') return null;
    const project = sampleData.projects.find(item => item.id === value.projectId && !item.deleted && item.available !== false);
    const moduleName = value.module === 'Projects' || modules.includes(value.module) ? value.module : '';
    const openedAt = Date.parse(value.openedAt || '');
    if (!project || !moduleName || !Number.isFinite(openedAt)) return null;
    return { projectId: project.id, module: moduleName, openedAt: new Date(openedAt).toISOString() };
}

function clearProjectContinuation()
{
    state.projectContinuation = null;
    try
    {
        localStorage.removeItem(PROJECT_CONTINUATION_STORAGE_KEY);
    }
    catch (error)
    {}
}

function readProjectContinuation()
{
    let storedValue = null;
    try
    {
        storedValue = localStorage.getItem(PROJECT_CONTINUATION_STORAGE_KEY);
    }
    catch (error)
    {}
    if (storedValue == null)
    {
        const fallback = normalizeProjectContinuation(sampleData.projectContinuation);
        if (fallback)
        {
            try
            {
                localStorage.setItem(PROJECT_CONTINUATION_STORAGE_KEY, JSON.stringify(fallback));
            }
            catch (error)
            {}
        }
        return fallback;
    }
    try
    {
        const normalized = normalizeProjectContinuation(JSON.parse(storedValue));
        if (!normalized) clearProjectContinuation();
        return normalized;
    }
    catch (error)
    {
        clearProjectContinuation();
        return null;
    }
}

function persistProjectContinuation(value)
{
    const normalized = normalizeProjectContinuation(value);
    if (!normalized)
    {
        clearProjectContinuation();
        return null;
    }
    state.projectContinuation = normalized;
    try
    {
        localStorage.setItem(PROJECT_CONTINUATION_STORAGE_KEY, JSON.stringify(normalized));
    }
    catch (error)
    {}
    return normalized;
}

function resolveProjectContinuation()
{
    const normalized = normalizeProjectContinuation(state.projectContinuation);
    if (!normalized)
    {
        if (state.projectContinuation) clearProjectContinuation();
        return null;
    }
    const project = sampleData.projects.find(item => item.id === normalized.projectId);
    return { ...normalized, project, icon: projectModuleIcon(normalized.module) };
}

function formatContinuationOpenedAt(value)
{
    return formatProjectDateLabel(value, 'lastOpened');
}

function resetProjectModuleState(projectId)
{
    const people = getPeople(projectId);
    const firstPersonId = people[0]?.id || '';
    const firstPhotoId = getProjectPhotos(projectId)[0]?.id || '';
    const firstPlaceId = projectPlaces(projectId)[0]?.id || null;

    clearPeopleSelection();
    state.selectedPeopleId = firstPersonId;
    state.peopleView = 'directory';
    state.peopleSide = 'people';
    state.peopleSelectedIds = [];
    state.peopleSelectionAnchorId = '';
    state.peopleSearch = '';
    state.peoplePage = 1;
    state.peoplePaginationQueryKey = '';
    state.peopleSavedView = 'All people';
    state.peopleSavedViewId = '';
    state.peopleFilters = {
        surnames: [],
        birthPlaceIds: [],
        birthYear: { mode: '', from: '', to: '' },
        living: 'Any'
    };

    const treeView = treeProjectViewState(projectId);
    const defaultPersonId = treeDefaultPersonId(projectId);
    state.selectedPersonId = defaultPersonId;
    state.treeCenterTargetId = defaultPersonId;
    treeView.focusPersonId = defaultPersonId;
    treeView.recentPersonIds = defaultPersonId ? [defaultPersonId] : [];

    cancelGeneographPencilStroke?.();
    clearGeneographConnectionClick?.();
    state.geneoView = 'home';
    state.geneoLibraryView = 'all';
    state.geneoActiveCollectionId = null;
    state.geneoBoardSearch = '';
    state.selectedGeneoBoardId = null;
    state.selectedGeneoNodeId = null;
    state.selectedGeneoNodeIds = [];
    state.selectedGeneoConnectionId = null;
    state.selectedGeneoConnectionIds = [];
    state.selectedGeneoWaypointIndex = null;
    state.geneoConnectionDraft = null;
    state.geneoInlineEditNodeId = null;
    state.geneoLayerSearch = '';
    state.geneoTool = 'pan';

    state.albumsView = 'all';
    state.activeAlbumId = null;
    state.albumsSearch = '';
    state.albumsFilters = {
        personId: '',
        placeId: '',
        dateRange: '',
        favouriteOnly: false
    };
    state.albumsPage = 1;
    state.selectedPhotoId = firstPhotoId;
    state.selectedPhotoIds = [];
    state.albumsDetailEditing = false;
    state.albumsDetailEditOriginal = null;
    state.albumsDetailDraft = null;

    state.archiveView = 'files';
    resetArchiveImageSession();
    state.archiveFileLayout = 'details';
    state.archiveSelectedFolderId = null;
    state.archiveSelectedFolderItemId = null;
    state.archiveSelectedFileId = null;
    state.archiveSelectedSourceId = null;
    state.archiveSelectedFileIds = [];
    state.archiveSelectedFolderIds = [];
    state.archiveSearch = '';
    state.archiveFileFilters = {
        scope: 'all',
        fileType: 'all',
        connections: 'all',
        personIds: [],
        placeIds: [],
        documentYears: {
            mode: '',
            from: '',
            to: ''
        },
        favouriteOnly: false
    };

    state.archiveFilterPresentation = 'flat';
    state.archiveFilterScopeFolderId = null;
    state.archiveSourceCategoryFilter = 'all';
    state.archiveSourceConnectionFilter = 'all';
    state.archiveSourceFavouriteOnly = false;
    state.archiveSourceTargetFilter = null;
    state.archiveFileEditing = false;
    state.archiveFileEditOriginal = null;
    state.archiveFileEditDraft = null;
    state.archiveExpandedFolders = {};
    state.archiveNavigationBackStack = [];
    state.archiveNavigationForwardStack = [];
    state.archivePendingTreeRevealId = null;

    clearNotesContext();
    clearNotesBulkSelection();
    state.notesView = 'all';
    state.notesActiveCollectionId = null;
    state.selectedNoteId = null;
    state.notesSearch = '';
    state.notesRightCollapsed = true;
    state.notesMobilePane = 'browser';
    state.notesSaveStatus = 'Saved';
    state.notesFilters = {
        ...defaultNotesFilters
    };

    state.placesView = 'all';
    state.placesSavedFilterId = '';
    state.placesFilters = { ...defaultPlaceFilters };
    state.placesSearch = '';
    state.placesReviewFocusId = '';
    state.selectedPlaceId = firstPlaceId;
    clearPlacesRoute();
    state.placesMapView = {
        center: null,
        zoom: PLACES_MAP_CONFIG.defaultZoom,
        userMoved: false,
        lastFitKey: ''
    };

    state.publishView = 'home';
    state.publishSide = 'drafts';
    state.publishSearch = '';
    state.publishSelectedDraftId = null;
    state.publishWizardStep = 'type';
    state.publishOutputType = 'report';
    state.publishScopeMode = 'person';
    state.publishFocusPersonId = firstPersonId;
    state.publishGenerations = 4;
    state.publishFormat = 'PDF';
    state.unreadNotifications = projectNotifications(projectId).length;
}

function activateProject(projectId, options)
{
    if (typeof appPerf === 'undefined') return activateProjectWithDiagnosticsBody(projectId, options);
    const target = appPerf.modules.includes(options?.moduleName) ? options.moduleName : 'Projects';
    if (!appPerf.enabled('Projects') && !appPerf.enabled(target))
        return activateProjectWithDiagnosticsBody(projectId, options);
    const kind = target === 'Albums' ? 'moduleEntry' : 'navigation';
    const invoke = () => appPerf.run(target, kind, () => activateProjectWithDiagnosticsBody(projectId, options));
    if (!state.projectOpen || state.currentProjectId !== projectId)
        return appPerf.run('Projects', 'activation', invoke);
    return invoke();
}

function activateProjectWithDiagnosticsBody(projectId, {
    moduleName = 'Projects',
    renderNow = true,
    reset = true
} = {})
{
    const project = validProjectById(projectId);
    const nextModule = moduleName === 'Projects' || modules.includes(moduleName)
        ? moduleName
        : 'Projects';

    if (!project) return false;

    // First activation is the only data-generation boundary. This runs
    // before resetting views or rendering, so consumers see a complete graph.
    if (!ensureFamilyTreeStressTestProjectLoaded(project.id)) return false;

    const projectChanged = state.currentProjectId !== project.id;
    const projectReopened = projectChanged || !state.projectOpen;
    if (
        state.activeModule === 'Geneograph'
        && state.geneoView === 'board'
        && (nextModule !== 'Geneograph' || projectChanged)
    )
    {
        captureGeneographViewport();
    }

    const leavingFamilyTree =
        state.activeModule
          === 'Family Tree'
        && (
            nextModule
            !== 'Family Tree'
          || projectChanged
        );

    if (leavingFamilyTree)
    {
        captureTreeCanvasScroll(
            state.currentProjectId
        );
    }

    closeMenu();
    state.projectOpen = true;
    state.currentProjectId = project.id;
    setProjectReadModelActive(project.id);
    state.selectedProjectId = project.id;

    if (projectReopened)
    {
        const view = treeProjectViewState(project.id);
        view.temporaryParentalFamilies.clear();
        view.parentalFamilyRevision = (view.parentalFamilyRevision || 0) + 1;
    }
    if (reset && projectChanged)
    {
        resetProjectModuleState(project.id);
    }
    else if (projectChanged)
    {
        state.peopleSearch = '';
        state.peopleFilters = peopleFiltersWithDefaults(defaultPeopleFilters);
        state.peopleSavedViewId = '';
        state.peopleSavedView = 'All people';
        state.peoplePage = 1;
        state.peoplePaginationQueryKey = '';
        state.peopleSelectedIds = [];
        state.peopleSelectionAnchorId = '';
    }

    state.activeModule = nextModule;
    if (nextModule === 'Projects') state.openSide = 'overview';
    persistProjectContinuation({
        projectId: project.id,
        module: nextModule,
        openedAt: new Date().toISOString()
    });

    if (renderNow) render();
    return true;
}

function navigateToProjectModuleCommit(projectId, moduleName = 'Projects')
{
    const activated = activateProject(projectId, { moduleName });
    if (activated && moduleName === 'Archive' && typeof archiveKeyboardReady === 'function') archiveKeyboardReady(true);
    if (activated && moduleName === 'Albums') albumsKeyboardReady(true);
    return activated;
}

function runAfterWorkspaceLeaveGuard(
    action,
    {
        nextProjectId = currentProjectId(),
        nextModule = state.activeModule,
        alwaysCheckModuleGuards = false
    } = {}
)
{
    if (state.activeModule === 'Projects' && state.openSide === 'settings')
    {
        runAfterProjectSettingsGuard(action);
        return true;
    }

    const leavingArchive =
        state.activeModule === 'Archive'
        && state.archiveFileEditing
        && (alwaysCheckModuleGuards || nextProjectId !== currentProjectId() || nextModule !== 'Archive')
        && typeof runAfterArchiveFileEditGuard === 'function';
    if (leavingArchive)
    {
        runAfterArchiveFileEditGuard(action);
        return true;
    }

    const leavingAlbums =
        state.activeModule === 'Albums'
        && (state.albumsNameEditingId || state.albumsDetailEditing)
        && (alwaysCheckModuleGuards || nextProjectId !== currentProjectId() || nextModule !== 'Albums')
        && typeof runAfterAlbumsPhotoEditGuard === 'function';
    if (leavingAlbums)
    {
        runAfterAlbumsPhotoEditGuard(action);
        return true;
    }

    action();
    return false;
}

function navigateToProjectModule(
    projectId,
    moduleName = 'Projects'
)
{
    let result = true;
    runAfterWorkspaceLeaveGuard(
        () =>
        {
            result = navigateToProjectModuleCommit(
                projectId,
                moduleName
            );
        },
        {
            nextProjectId: projectId,
            nextModule: moduleName
        }
    );
    return result;
}

function filteredProjects()
{
    const peopleCounts =
        new Map(
            sampleData.projects.map(
                project => [
                    project.id,
                    getProjectPeopleCount(
                        project.id
                    )
                ]
            )
        );

    let list = [
        ...sampleData.projects
    ];

    const query =
        state.search
            .trim()
            .toLowerCase();

    if (query)
    {
        list =
            list.filter(project =>
                `${
                    project.name
                } ${
                    project.status
                } ${
                    project.desc
                }`
                    .toLowerCase()
                    .includes(query)
            );
    }

    return appSortRecords(list, {
        field:
          state.sort,

        direction:
          state.sortDirection,

        extractors: {
            name: {
                type: 'text',
                get: project =>
                    project.name
            },

            updated: {
                type: 'number',
                get:
              projectModifiedTimestamp
            },

            created: {
                type: 'number',
                get:
              projectCreatedTimestamp
            },

            people: {
                type: 'number',
                get: project =>
                    peopleCounts.get(
                        project.id
                    ) ?? 0
            }
        },

        getFallback:
          project => project.name
    });
}

function bindStartupCreateTile()
{
    main.querySelector('[data-startup-create]')?.addEventListener('click', openCreateModal);
}

function bindProjectControls()
{
    bindSearchInput(main, '#projectSearch', 'search', renderStartup);
    bindAppSortControl(main, {
        id: 'sortProjects',
        options: APP_SORT_OPTIONS.projects,
        getField: () => state.sort,
        getDirection: () =>
            state.sortDirection,

        onChange: ({
            field,
            direction
        }) =>
        {
            state.sort = field;
            state.sortDirection = direction;
            renderStartup();
        }
    });
    main.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () =>
    {
        state.viewMode = button.dataset.view; renderStartup();
    }));
    main.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', e =>
    {
        e.stopPropagation(); openProject(button.dataset.open);
    }));
    main.querySelectorAll('[data-menu]').forEach(button => button.addEventListener('click', e =>
    {
        e.stopPropagation(); openProjectMenu(button.dataset.menu, button);
    }));
    main.querySelector('[data-continue-project]')?.addEventListener('click', event =>
    {
        const button = event.currentTarget;
        navigateToProjectModule(button.dataset.continueProject, button.dataset.continueModule);
    });
    main.querySelector('[data-clear-project-search]')?.addEventListener('click', () =>
    {
        state.search = '';
        renderStartup();
        restoreSearchInputFocus('#projectSearch');
    });
    main.querySelector('[data-startup-empty-create]')?.addEventListener('click', openCreateModal);
    main.querySelector('[data-startup-empty-import]')?.addEventListener('click', () => openImportModal());
    bindStartupCreateTile();
    bindToasts(main);
}

function openProject(id)
{
    navigateToProjectModule(id, 'Projects');
}

function currentProject()
{
    return validProjectById(state.currentProjectId);
}

function uniqueProjectId()
{
    const base = `project-${Date.now().toString(36)}`;
    let candidate = base;
    let suffix = 2;
    while (sampleData.projects.some(project => project.id === candidate))
    {
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
    return candidate;
}
