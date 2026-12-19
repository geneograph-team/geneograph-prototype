// The Places filters when nothing is chosen; Places resets to them.
const defaultPlaceFilters = Object.freeze({
    personId: '',
    surname: '',
    yearFrom: '',
    yearTo: '',
    eventType: '',
    country: '',
    mapped: 'all'
});

const state = {
    projectOpen: false,
    currentProjectId: null,
    selectedProjectId: 'whiskerfield',
    activeModule: 'Projects',
    viewMode: 'grid',
    search: '',
    openSide: 'overview',
    projectContinuation: null,
    treeZoom: 100,
    selectedPersonId: 'silver',
    treeProjectViews: {},
    treeCenterTargetId: 'silver',
    treeCenterScale: null,
    treeInspectorCollapsed: false,
    inspectorSections: {
        insights: false,
        biography: false,
        timeline: false,
        relationships: false,
        photos: false,
        archive: false,
        notes: false,
        sources: false,
        record: false
    },
    peopleView: 'directory',
    peopleSide: 'people',
    selectedPeopleId: 'silver',
    peopleSelectedIds: [],
    peopleSelectionAnchorId: '',
    peopleSearch: '',
    peoplePage: 1,
    peopleRowsPerPage: 25,
    peoplePaginationQueryKey: '',
    peopleSavedView: 'All people',
    peopleSavedViewId: '',
    peopleFilters: {
        surnames: [],
        birthPlaceIds: [],
        birthYear: {
            mode: '',
            from: '',
            to: ''
        },
        living: 'Any'
    },
    peopleVisibleColumns: null,
    peopleColumnDefaults: null,
    peoplePreviewCollapsed: false,
    peopleProfileEditTab: 'main',
    geneoView: 'home',
    geneoLibraryView: 'all',
    geneoActiveCollectionId: null,
    geneoBoardSearch: '',
    geneoBoardViewMode: 'grid',
    selectedGeneoBoardId: 'gb1',
    selectedGeneoNodeId: null,
    selectedGeneoNodeIds: [],
    selectedGeneoConnectionId: null,
    selectedGeneoConnectionIds: [],
    selectedGeneoWaypointIndex: null,
    geneoTool: 'pan',
    geneoPlacementReturnTool: null,
    geneoPersonGender: 'male',
    geneoShapeKind: 'rectangle',
    geneoConnectionDraft: null,
    geneoInlineEditNodeId: null,
    geneoInlineEditSelectAll: false,
    geneoInlineEditSurface: 'canvas',
    geneoLayerRename: null,
    geneoZoom: 40,
    geneoBoardViewports: {},
    geneoLayerSearch: '',
    geneoItemFilter: { types: [], status: 'all' },
    geneoInspectorSections: {
        canvas: {
            appearance: true,
            personCards: true
        },

        person: {
            content: true,
            familyTreeLink: true,
            card: true,
            appearance: true,
            layout: true
        },

        text: {
            content: true,
            appearance: true,
            layout: true
        },

        sticky: {
            content: true,
            appearance: true,
            layout: true
        },

        image: {
            imageSource: true,
            appearance: true,
            layout: true
        },

        panel: {
            content: true,
            appearance: true,
            layout: true
        },

        place: {
            content: true,
            appearance: true,
            layout: true
        },

        shape: {
            content: true,
            appearance: true,
            layout: true
        },

        drawing: {
            appearance: true,
            layout: true
        },

        node: {
            content: true,
            appearance: true,
            layout: true
        },

        connection: {
            connection: true,
            relationship: true,
            appearance: true
        },

        multi: {
            selection: true,
            personCards: true
        }
    },
    geneoCollapsedPanels: {},
    geneoImagePicker: {
        open: false,
        mode: 'add',
        nodeId: null,
        sourceTab: 'project',
        addView: 'results',
        albumScopeId: '',
        imageSort: 'name',
        imageFavoriteOnly: false,
        search: '',
        selectedProjectPhotoIds: [],
        uploadDrafts: [],
        addUploadsToAlbum: false,
        uploadAlbumId: '',
        uploadErrors: [],
        uploadBusy: false
    },
    albumsView: 'all',
    activeAlbumId: null,
    albumsSearch: '',
    albumsBrowserSearch: '',
    albumsFilters: { personIds: [], placeId: '', date: { mode: '', from: '', to: '' }, sourceId: '', albumIds: [], favouriteOnly: false },
    albumsViewMode: 'grid',
    albumsPage: 1,
    albumsRowsPerPage: 25,
    albumsGridWidth: 0,
    selectedPhotoId: 'photo-silver-portrait',
    selectedPhotoIds: [],
    albumsDetailCollapsed: false,
    albumsDetailSections: {
        details: true,
        albums: true,
        people: false,
        notes: false,
        sources: false,
        metadata: false
    },
    personPhotoPicker: {
        open: false,
        personId: null,
        step: 'choose',
        sourceTab: 'project',
        projectScope: 'tagged',
        search: '',
        selectedPhotoId: null,
        initialPhotoId: null,
        uploadDraft: null,
        uploadError: '',
        crop: null,
        dirty: false
    },
    archiveView: 'files',
    archiveFileLayout: 'details',
    archiveSelectedFolderId: null,
    archiveSelectedFolderItemId: null,
    archiveSelectedFileId: null,
    archiveSelectedSourceId: 'as1',
    archiveSourceExpandedGroups: {},
    archiveSelectedFileIds: [],
    archiveSelectedFolderIds: [],
    archiveSearch: '',
    archiveFileFilters: {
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
    },
    archiveFilterPresentation: 'flat',
    archiveFilterScopeFolderId: null,
    archiveSourceCategoryFilter: 'all',
    archiveSourceConnectionFilter: 'all',
    archiveSourceFavouriteOnly: false,
    archiveSourceTargetFilter: null,
    archiveInspectorCollapsed: false,
    archiveInspectorSections: {
        details: true,
        sources: false,
        people: false,
        events: false,
        notes: false,
        places: false,
        metadata: false,
        'source-details': true,
        'source-file': false,
        'source-photo': false,
        'source-person': false,
        'source-event': false,
        'source-note': false,
        'source-place': false
    },
    archiveExpandedFolders: {
        pawford: true,
        fond12: true,
        opis3: true,
        documents:
          true
    },
    archiveNavigationBackStack: [],
    archiveNavigationForwardStack: [],
    archivePendingTreeRevealId: null,
    notesView: 'all',
    notesActiveCollectionId: null,
    selectedNoteId: null,
    notesSearch: '',
    notesContext: null,
    notesMobilePane: 'browser',
    notesSaveStatus: 'Saved',

    notesRightCollapsed: true,
    notesBrowserWidth: 550,

    notesFilters: {
        recordType: 'notes',
        personIds: [],
        placeIds: [],
        sourceId: '',
        collectionIds: [],
        connections: []
    },

    notesEditorSections: {
        collections: true,
        checklist: true,
        people: false,
        places: false,
        events: false,
        photos: false,
        sources: false,
        files: false,
        related: false,
        info: false
    },
    placesView: 'all',
    placesSavedFilterId: '',
    selectedPlaceId: 'place-pawford',
    selectedPlaceReviewPairKey: '',
    placesSearch: '',
    placesReviewFocusId: '',
    placesReviewFocusGroup: '',
    placesReviewExpandedGroups: {
        invalid_coordinates: true,
        missing_coordinates: true,
        unlinked: true,
        dismissed: false
    },
    placesViewMode: 'map',
    // Routes on the Places map: where one person's ancestors were born, instead of the project's places.
    placesRoutesShown: false,
    placesInspectorCollapsed: false,
    placesInspectorSections: {
        names: true,
        events: true,
        photos: false,
        files: false,
        notes: false,
        sources: false
    },
    placesInspectorShowAllEvents: false,
    placesMapView: {
        center: null,
        zoom: PLACES_MAP_CONFIG.defaultZoom,
        userMoved: false,
        lastFitKey: ''
    },
    // Routes per project: chosen person, generations, isolated branch and selected birthplace.
    placesRoutesViews: {},
    placesMarkerColorBy: 'none',
    placesMapInfoExpanded: false,
    placesFilters: {
        ...defaultPlaceFilters
    },
    placesExpandedCountries: ['England'],
    sort: 'updated',
    sortDirection: 'descending',

    peopleSort: 'updated',
    peopleSortDirection: 'descending',

    geneoBoardSort: 'updated',
    geneoBoardSortDirection: 'descending',

    albumsSort: 'updated',
    albumsSortDirection: 'descending',

    archiveFileSort: 'name',
    archiveFileSortDirection: 'ascending',

    archiveSourceSort: 'name',
    archiveSourceSortDirection: 'ascending',

    notesSort: 'updated',
    notesSortDirection: 'descending',

    placesSort: 'name',
    placesSortDirection: 'ascending',
    topbarPopover: null,
    userSignedIn: true,
    unreadNotifications: 5,
    globalSettingsSection: 'general',
    language: initialLanguage()
};

function validProjectById(projectId)
{
    return (
        sampleData.projects || []
    ).find(project =>
        project.id === projectId
        && !project.deleted
        && project.available !== false
    ) || null;
}

function currentProjectId()
{
    const activeId =
        state.currentProjectId
        || '';

    return validProjectById(activeId)?.id || '';
}

function requireActiveProjectId()
{
    const projectId = currentProjectId();

    if (!projectId)
    {
        showToast(i18nT('notes:toasts.openProjectFirst'));
        return '';
    }

    return projectId;
}


function treeFocusContext(projectId)
{
    const peopleById = new Map(sampleData.people.map(person => [person.id, person]));
    const lookupPerson = id => peopleById.get(id);
    return { projectId, people: getPeople(projectId), lookupPerson, editRevision: prototypeSessionEditRevision };
}

function treeContextFamilies(context)
{
    return context.families ??= getTreeFamiliesFromSampleData(context.projectId, context.lookupPerson);
}

function hydrateTreeProjection(projection, context)
{
    const { projectId, lookupPerson } = context;
    const counts = new Map(projection.people.map(person => [person.id, { photos: 0, files: 0, notes: 0 }]));
    const count = (ids, field) =>
    {
        for (const id of new Set(ids))
            if (counts.has(id)) counts.get(id)[field]++;
    };
    for (const photo of getProjectPhotos(projectId))
        if (Array.isArray(photo.personIds)) count(photo.personIds, 'photos');
    for (const file of sampleData.archiveFiles || [])
        if (!file.deleted && (!file.projectId || file.projectId === projectId))
            count(file.linkedPersonIds || [], 'files');
    if (projectId === currentProjectId())
        for (const note of getProjectNotes(projectId))
            count(noteEntityLinkedIds(note, 'person').filter(id => !lookupPerson(id)?.deleted), 'notes');

    const partnerFamilies = new Map();
    for (const family of centralFamilyRecords())
    {
        const ids = [familyPartnerAId(family), familyPartnerBId(family)];
        if (!ids.every(id => id && lookupPerson(id))) continue;
        for (const id of new Set(ids))
        {
            if (!counts.has(id)) continue;
            if (!partnerFamilies.has(id)) partnerFamilies.set(id, []);
            partnerFamilies.get(id).push(family);
        }
    }
    const display = { lookupPerson, counts, partnerFamilies };
    return { ...projection, editRevision: context.editRevision,
        people: projection.people.map(person => toTreePerson(person, display)) };
}

function personById(id)
{
    const centralPerson = getPerson(id);
    if (centralPerson) return toTreePerson(centralPerson);
    const first = getPeople(currentFamilyTreeProjectId())[0];
    return first ? toTreePerson(first) : null;
}

const TREE_ANCESTOR_GENERATION_MIN = 0;
const TREE_ANCESTOR_GENERATION_MAX = 8;
const TREE_DESCENDANT_GENERATION_MIN = 0;
const TREE_DESCENDANT_GENERATION_MAX = 5;

function treeDefaultPersonId(projectId = currentFamilyTreeProjectId())
{
    const project = sampleData.projects.find(item => item.id === projectId);
    const people = getPeople(projectId);
    return people.some(person => person.id === project?.defaultPersonId)
        ? project.defaultPersonId
        : people[0]?.id || '';
}


// Tree-only palette defaults, independent of the application brand palette.
const TREE_PALETTE_DEFAULTS = Object.freeze({
    light: Object.freeze({
        '1': '#98bdeb', '2': '#e8a1b1', '3': '#97d0ad', '4': '#e5c47b',
        '5': '#91ccd6', '6': '#c6b4bf', '7': '#efb099', '8': '#c6aee2',
        '9': '#c0d8f5', '10': '#f4c8d1', '11': '#c0e3c5', '12': '#f1ddaa',
        '13': '#b9e2e9', '14': '#e0d4dc', '15': '#f8d0ba', '16': '#dfd0f0',
        'neutral': '#dfe3e8', 'descendants': '#f6e7cd', 'male': '#c1ddf8', 'female': '#ffdccb', 'unknown': '#dfe3e8'
    }),
    dark: Object.freeze({
        '1': '#334e76', '2': '#703545', '3': '#205e4f', '4': '#78591e',
        '5': '#1d5968', '6': '#59464a', '7': '#a5442e', '8': '#65427b',
        '9': '#536d94', '10': '#965367', '11': '#49795f', '12': '#88713d',
        '13': '#467b85', '14': '#80666c', '15': '#a2644b', '16': '#84628b',
        'neutral': '#656d76', 'descendants': '#c9beaa', 'male': '#8bbceb', 'female': '#f0af9d', 'unknown': '#656d76'
    })
});

function normalizeTreePalette(raw)
{
    const result = {};
    for (const theme of ['light', 'dark'])
    {
        result[theme] = {};
        for (const [key, fallback] of Object.entries(TREE_PALETTE_DEFAULTS[theme]))
        {
            const color = raw?.[theme]?.[key];
            result[theme][key] = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
                ? color.toLowerCase() : fallback;
        }
    }
    return result;
}

function resetTreePaletteColor(palette, theme, key)
{
    if (!Object.hasOwn(TREE_PALETTE_DEFAULTS, theme) || !Object.hasOwn(TREE_PALETTE_DEFAULTS[theme], key)) return;
    palette[theme][key] = TREE_PALETTE_DEFAULTS[theme][key];
}

function resetTreePaletteTheme(palette, theme)
{
    if (Object.hasOwn(TREE_PALETTE_DEFAULTS, theme)) palette[theme] = { ...TREE_PALETTE_DEFAULTS[theme] };
}

function treeDisplaySettings(projectId, raw = {})
{
    if (!raw || typeof raw !== 'object') raw = {};
    const number = (value, fallback, min, max) => typeof value === 'number' && Number.isFinite(value)
        ? clampNumber(Math.round(value), min, max) : fallback;
    const saved = raw.colors && typeof raw.colors === 'object' ? raw.colors : {};
    const hasReference = Object.hasOwn(saved, 'reference');
    const defaultId = sampleData.projects.find(project => project.id === projectId)?.defaultPersonId;
    const reference = hasReference ? saved.reference : defaultId;
    const channel = (value, choices, fallback) => choices.includes(value) ? value : fallback;
    return {
        orientation: raw.orientation === 'horizontal' ? 'horizontal' : 'vertical',
        ancestorGenerations: number(raw.ancestorGenerations, 5, TREE_ANCESTOR_GENERATION_MIN, TREE_ANCESTOR_GENERATION_MAX),
        descendantGenerations: number(raw.descendantGenerations, 3, TREE_DESCENDANT_GENERATION_MIN, TREE_DESCENDANT_GENERATION_MAX),
        preferAdoptiveParents: raw.preferAdoptiveParents === true,
        preferredParentalFamilies: Object.fromEntries(Object.entries(raw.preferredParentalFamilies || {})
            .filter(([, id]) => typeof id === 'string' && id)),
        showCousins: typeof raw.showCousins === 'boolean' ? raw.showCousins : true,
        colors: {
            reference: typeof reference === 'string' && getPerson(reference)?.projectId === projectId ? reference : '',
            preset: [2, 4, 8, 16].includes(saved.preset) ? saved.preset : 4,
            collateral: saved.collateral === true,
            fill: channel(saved.fill, ['neutral', 'gender', 'branch'], raw.colorFill === false ? 'neutral' : 'gender'),
            outline: channel(saved.outline, ['neutral', 'gender', 'branch'], 'gender'),
            connectors: channel(saved.connectors, ['neutral', 'branch'], 'neutral'),
            palette: normalizeTreePalette(saved.palette)
        }
    };
}

function setTreeOrientation(orientation)
{
    if (!['vertical', 'horizontal'].includes(orientation)) return;
    const projectId = currentFamilyTreeProjectId();
    const view = treeProjectViewState(projectId);
    if (view.orientation === orientation) return;
    captureTreeCanvasScroll(projectId);
    view.orientation = orientation;
    view.canvasScroll = null;
    state.treeCenterTargetId = '';
    state.treeCenterScale = null;
    const trace = treePerf.begin(projectId, 'orientation', view);
    renderFamilyTree(null, trace);
}

// Filters, saved People views and Tree preferences name people and places by ID. After a
// delete or merge, each ID follows the kept record or is dropped (#1042). `idMap` maps an old
// ID to the ID that replaces it, or to '' when the record is gone.
function rewriteSessionRecordReferences(projectId, kind, idMap)
{
    if (!idMap?.size) return;
    const next = id => idMap.has(id) ? idMap.get(id) : id;
    const list = ids => Array.isArray(ids) ? [...new Set(ids.map(next).filter(Boolean))] : ids;
    const one = id => typeof id === 'string' && id ? next(id) : id;
    const fields = kind === 'person'
        ? { scalars: ['relativesOf', 'personId'], lists: ['personIds'] }
        : { scalars: ['placeId'], lists: ['birthPlaceIds', 'deathPlaceIds', 'placeIds'] };
    const rewrite = filters =>
    {
        if (!filters || typeof filters !== 'object') return;
        for (const key of fields.scalars) if (Object.hasOwn(filters, key)) filters[key] = one(filters[key]) || '';
        for (const key of fields.lists) if (Object.hasOwn(filters, key)) filters[key] = list(filters[key]);
    };
    if (projectId === state.currentProjectId)
        for (const key of ['peopleFilters', 'placesFilters', 'albumsFilters', 'archiveFileFilters', 'notesFilters'])
            rewrite(state[key]);
    if (typeof peopleSavedViews !== 'undefined')
        for (const view of peopleSavedViews) if (view.projectId === projectId) rewrite(view.filters);
    const view = state.treeProjectViews?.[projectId];
    if (kind !== 'person' || !view) return;
    if (Array.isArray(view.recentPersonIds)) view.recentPersonIds = list(view.recentPersonIds);
    if (view.colors?.reference) view.colors.reference = one(view.colors.reference) || '';
    for (const holder of [view.preferredParentalFamilies, view.temporaryParentalFamilies])
    {
        // A preferred parent family belongs to the child it was chosen for.
        if (typeof holder?.delete === 'function' && typeof holder.keys === 'function') [...holder.keys()].filter(id => idMap.has(id)).forEach(id => holder.delete(id));
        else if (holder) Object.keys(holder).filter(id => idMap.has(id)).forEach(id => delete holder[id]);
    }
}

function treeProjectViewState(projectId = currentFamilyTreeProjectId())
{
    if (!state.treeProjectViews[projectId])
    {
        const defaultPersonId = treeDefaultPersonId(projectId);

        state.treeProjectViews[projectId] = {
            focusPersonId: defaultPersonId,
            ...treeDisplaySettings(projectId),
            temporaryParentalFamilies: new Map(),
            orientationBookmarks: new Map(),
            recentPersonIds:
            defaultPersonId
                ? [defaultPersonId]
                : [],
            canvasScroll: null
        };
    }

    const view = state.treeProjectViews[projectId];

    view.recentPersonIds = Array.isArray(view.recentPersonIds)
        ? view.recentPersonIds
        : [];

    return view;
}

function rememberTreeSelectedPerson(
    personId,
    projectId = currentFamilyTreeProjectId()
)
{
    const person = getPerson(personId);
    if (!person || person.projectId !== projectId) return [];

    const view = treeProjectViewState(projectId);
    view.recentPersonIds = [
        personId,
        ...view.recentPersonIds.filter(id => id !== personId)
    ]
        .filter(id =>
        {
            const candidate = getPerson(id);
            return candidate && candidate.projectId === projectId && !candidate.deleted;
        })
        .slice(0, 10);

    return view.recentPersonIds;
}

function treeRecentPeople(projectId = currentFamilyTreeProjectId())
{
    const view = treeProjectViewState(projectId);
    return view.recentPersonIds
        .map(id => getPerson(id))
        .filter(person => person && person.projectId === projectId && !person.deleted)
        .slice(0, 10);
}

function treeNavigationFocusForPerson(
    personId,
    {
        focusBranch = false,
        projectId = currentFamilyTreeProjectId(),
        preparation = {}
    } = {}
)
{
    const view = treeProjectViewState(projectId);

    if (focusBranch) return personId;
    if (treeSceneMatchesView(treeRenderRuntime, projectId, view))
        return treeRenderRuntime.scene.primaryByPerson.has(personId) ? view.focusPersonId : personId;
    const context = preparation.context ||= treeFocusContext(projectId);

    const projection = buildFamilyTreeProjection(
        context.people,
        treeContextFamilies(context),
        {
            focusPersonId: view.focusPersonId,
            ancestorGenerations: view.ancestorGenerations,
            descendantGenerations: view.descendantGenerations,
            ...treeParentalFamilyOptions(view),
            showCousins: view.showCousins
        }
    );

    if (!projection.visiblePersonIds.has(personId)) return personId;
    preparation.projection = projection;
    return projection.focusPersonId;
}

// Adding a relative keeps the focus while the new person is visible from it,
// then tries the person they were added to, then the new person.
function treeFocusAfterAddingRelative(personId, anchorPersonId, projectId)
{
    const view = treeProjectViewState(projectId);
    const preparation = {};
    const kept = treeNavigationFocusForPerson(personId, { projectId, preparation });
    if (kept !== personId) return kept;
    view.focusPersonId = anchorPersonId;
    return treeNavigationFocusForPerson(personId, { projectId, preparation });
}

function navigateFamilyTreeToPerson(
    personId,
    {
        focusBranch = false,
        center = true,
        scale = null
    } = {}
)
{
    const projectId = currentFamilyTreeProjectId();
    const person = getPerson(personId);

    if (
        state.activeModule !== 'Family Tree'
        || !person
        || person.deleted
        || person.projectId !== projectId
    )
    {
        return false;
    }

    const view = treeProjectViewState(projectId);
    const trace = treePerf.begin(projectId, focusBranch ? 'focus' : 'selection', view);
    if (!focusBranch && treePerf.measure(trace, 'navigation', () => selectVisibleTreePerson(personId, { center })))
    {
        treePerf.finish(trace, 'completed');
        return true;
    }
    const preparation = {};
    const nextFocusPersonId = treePerf.measure(trace, 'navigation', () => treeNavigationFocusForPerson(
        personId,
        {
            focusBranch,
            projectId,
            preparation
        }
    ));

    const selectionChanged =
        state.selectedPersonId !== personId;

    const focusChanged =
        view.focusPersonId !== nextFocusPersonId;

    if (!selectionChanged && !focusChanged)
    {
        if (center) centerTreeOnPerson(personId, scale);
        treePerf.finish(trace, 'unchanged');
        return false;
    }

    if (focusChanged) treePerf.kind(trace, 'focus');
    appNavigationMarkIntent();

    view.focusPersonId = nextFocusPersonId;
    state.selectedPersonId = personId;
    state.treeInspectorCollapsed = false;
    state.treeCenterTargetId = center ? personId : '';
    state.treeCenterScale = center ? scale : null;

    rememberTreeSelectedPerson(personId, projectId);

    if (center)
    {
        renderFamilyTree(null, trace, preparation);
    }
    else
    {
        renderFamilyTreePreserveScroll(trace, preparation);
    }

    return true;
}

function resolveTreeFocusPersonId(people, projectId = currentFamilyTreeProjectId())
{
    const ids = new Set((people || []).map(person => person.id));
    const view = treeProjectViewState(projectId);
    if (!ids.has(view.focusPersonId))
    {
        view.focusPersonId = ids.has(treeDefaultPersonId(projectId))
            ? treeDefaultPersonId(projectId)
            : people?.[0]?.id || '';
    }
    return view.focusPersonId;
}

// People's person inspector and editors reach the Family Tree view only through these core
// entry points, so People never calls Family Tree internals (#990).
function focusTreePersonAtFullScale(personId)
{
    const runtime = treeRenderRuntime;
    if (!runtime?.scene || !personId) return;
    if (treeProjectViewState(runtime.projectId).focusPersonId === personId) centerTreeOnPerson(personId, 1);
    else setTreeFocusPerson(personId, { scale: 1 });
}

function captureFamilyTreeCamera()
{
    return state.activeModule === 'Family Tree' ? captureTreeCanvasScroll(currentProjectId()) : null;
}

function restoreFamilyTreeCamera(bookmark)
{
    if (bookmark && state.activeModule === 'Family Tree') restoreTreeCanvasScroll(bookmark);
}

function setTreeFocusPerson(personId, { center = true, scale = null } = {})
{
    return navigateFamilyTreeToPerson(
        personId,
        {
            focusBranch: true,
            center,
            scale
        }
    );
}

function deriveTreeBranchRoles(
    people,
    families,
    focusPersonId,
    visiblePersonIds = null
)
{
    const projectPersonIds = new Set((people || []).map(person => person.id));
    const visibleIds = visiblePersonIds instanceof Set
        ? new Set([...visiblePersonIds].filter(id => projectPersonIds.has(id)))
        : new Set(projectPersonIds);
    const parentFamiliesByChild = new Map();

    (families || []).forEach(family =>
    {
        const children = (family.children || []).filter(id => projectPersonIds.has(id));

        children.forEach(childId =>
        {
            if (!parentFamiliesByChild.has(childId)) parentFamiliesByChild.set(childId, []);
            parentFamiliesByChild.get(childId).push(family);
        });
    });

    const collectRelatives = (startId, nextIds) =>
    {
        const collected = new Set();
        const queue = startId ? [startId] : [];
        const visited = new Set(queue);
        while (queue.length)
        {
            const personId = queue.shift();
            nextIds(personId).forEach(relativeId =>
            {
                if (!projectPersonIds.has(relativeId) || visited.has(relativeId)) return;
                visited.add(relativeId);
                collected.add(relativeId);
                queue.push(relativeId);
            });
        }
        return collected;
    };

    const directAncestorIds = collectRelatives(focusPersonId, personId =>
        (parentFamiliesByChild.get(personId) || [])
            .flatMap(family => [family.left, family.right])
            .filter(Boolean)
    );
    const placeholderPersonIds = new Set([focusPersonId, ...directAncestorIds]);
    [...placeholderPersonIds].forEach(id =>
    {
        if (!visibleIds.has(id)) placeholderPersonIds.delete(id);
    });

    // Every visible person can become the focus.
    // The current focus already has its in-card focus badge.
    const focusActionPersonIds = new Set(
        [...visibleIds].filter(id => id !== focusPersonId)
    );

    const parentPresenceByPerson = new Map();
    placeholderPersonIds.forEach(personId =>
    {
        const parentFamilies = parentFamiliesByChild.get(personId) || [];
        parentPresenceByPerson.set(personId, {
            father: parentFamilies.some(family => Boolean(family.left)),
            mother: parentFamilies.some(family => Boolean(family.right))
        });
    });

    return {
        focusActionPersonIds,
        parentPresenceByPerson
    };
}

function treeParentalFamilyOptions(view)
{
    return {
        preferAdoptiveParents: view.preferAdoptiveParents,
        preferredParentalFamilies: view.preferredParentalFamilies,
        temporaryParentalFamilies: view.temporaryParentalFamilies
    };
}

function treeParentalFamilyCandidates(families, childId, parentsOf = family => [family.left, family.right])
{
    const links = new Map(families.map(family => [family.id, new Map(parentsOf(family).filter(Boolean)
        .map(parent => [parent, family.parentChildTypes ? parentChildRelationshipType(family, parent, childId) : 'Unknown parentage']))]));
    const contains = (candidate, subset) => subset.size > 0 && candidate.size > subset.size
        && [...subset].every(([parent, type]) => candidate.get(parent) === type);
    const eligible = families.filter(family => !families.some(other => contains(links.get(other.id), links.get(family.id))));
    return {
        eligible,
        links,
        forPreference(id)
        {
            if (!links.has(id)) return [];
            return eligible.filter(family => family.id === id || contains(links.get(family.id), links.get(id)));
        }
    };
}

function rankTreeParentalFamily(candidates, families, preferAdoptive)
{
    const rank = family =>
    {
        const types = [...candidates.links.get(family.id).values()];
        if (preferAdoptive && types.length && types.every(type => type === 'Adoptive')) return 0;
        if (types.length && types.every(type => type === 'Biological')) return 1;
        return types.includes('Biological') ? 2 : 3;
    };
    return families.reduce((best, family) => !best || rank(family) < rank(best) ? family : best, null);
}

function selectTreeParentalFamily(families, childId, options, viaParent = null,
    candidates = treeParentalFamilyCandidates(families, childId))
{
    const temporary = options.temporaryParentalFamilies?.get(childId);
    const saved = Object.hasOwn(options.preferredParentalFamilies || {}, childId)
        ? options.preferredParentalFamilies[childId] : null;
    for (const id of [temporary, saved])
    {
        const family = id && rankTreeParentalFamily(candidates, candidates.forPreference(id), options.preferAdoptiveParents);
        if (family) return family;
    }
    const throughParent = viaParent && candidates.eligible.filter(family => candidates.links.get(family.id).has(viaParent));
    return rankTreeParentalFamily(candidates, throughParent?.length ? throughParent : candidates.eligible, options.preferAdoptiveParents);
}

function buildFamilyTreeProjection(people, families, options = {})
{
    const peopleById = new Map((people || []).map(person => [person.id, person]));
    const familyById = new Map((families || []).map(family => [family.id, family]));
    const parentFamiliesByChild = new Map();
    const childFamiliesByParent = new Map();

    familyById.forEach(family =>
    {
        (family.children || []).forEach(childId =>
        {
            if (!parentFamiliesByChild.has(childId)) parentFamiliesByChild.set(childId, []);
            parentFamiliesByChild.get(childId).push(family);
        });
        [family.left, family.right].filter(Boolean).forEach(parentId =>
        {
            if (!childFamiliesByParent.has(parentId)) childFamiliesByParent.set(parentId, []);
            childFamiliesByParent.get(parentId).push(family);
        });
    });

    const focusPersonId = peopleById.has(options.focusPersonId)
        ? options.focusPersonId
        : people?.[0]?.id || '';
    const ancestorGenerations = clampNumber(
        Number(options.ancestorGenerations) || 0,
        TREE_ANCESTOR_GENERATION_MIN,
        TREE_ANCESTOR_GENERATION_MAX
    );
    const descendantGenerations = clampNumber(
        Number(options.descendantGenerations) || 0,
        TREE_DESCENDANT_GENERATION_MIN,
        TREE_DESCENDANT_GENERATION_MAX
    );
    const visiblePersonIds = new Set(focusPersonId ? [focusPersonId] : []);
    const visibleFamilyIds = new Set();

    const candidatesByChild = new Map();
    const candidatesFor = child =>
    {
        if (!candidatesByChild.has(child))
            candidatesByChild.set(child, treeParentalFamilyCandidates(parentFamiliesByChild.get(child) || [], child));
        return candidatesByChild.get(child);
    };
    const defaults = new Map();
    const selectParentFamily = (child, viaParent) =>
    {
        const candidates = parentFamiliesByChild.get(child) || [];
        if (candidates.length < 2) return candidates[0] || null;
        if (viaParent) return selectTreeParentalFamily(candidates, child, options, viaParent, candidatesFor(child));
        if (!defaults.has(child)) defaults.set(child, selectTreeParentalFamily(candidates, child, options, null, candidatesFor(child)));
        return defaults.get(child);
    };
    const selectedParents = new Map();
    const familyChildren = new Map();
    const includeFamily = (family, children = family.children || [], viaParent = null, follow = false) =>
    {
        const selected = children.filter(childId =>
        {
            if (selectParentFamily(childId, childId === focusPersonId ? null : viaParent) !== family) return false;
            const recorded = selectedParents.get(childId);
            if (recorded?.has(family.id)) return true;
            if (recorded?.size && (!follow || childId === focusPersonId
                || [...recorded].some(id =>
                {
                    const previous = familyById.get(id);
                    return [previous.left, previous.right].includes(viaParent);
                }))) return false;
            if (!recorded) selectedParents.set(childId, new Set());
            selectedParents.get(childId).add(family.id);
            return true;
        });
        if (!selected.length && (!family.left || !family.right)) return selected;
        visibleFamilyIds.add(family.id);
        [family.left, family.right].filter(Boolean).forEach(id => visiblePersonIds.add(id));
        if (!familyChildren.has(family.id)) familyChildren.set(family.id, new Set());
        for (const childId of selected)
        {
            visiblePersonIds.add(childId);
            familyChildren.get(family.id).add(childId);
        }
        return selected;
    };

    let ancestorFrontier = focusPersonId ? [focusPersonId] : [];
    for (let depth = 1; depth <= ancestorGenerations && ancestorFrontier.length; depth += 1)
    {
        const next = [];
        ancestorFrontier.forEach(childId =>
        {
            const family = selectParentFamily(childId);
            if (!family) return;
            includeFamily(family, depth === 1 ? family.children : [childId]);
            [family.left, family.right].filter(Boolean).forEach(parentId => next.push(parentId));
        });
        ancestorFrontier = [...new Set(next)];
    }

    const roots = new Set(focusPersonId ? [focusPersonId] : []);
    const ownFamilies = [selectParentFamily(focusPersonId)].filter(Boolean);
    const recordedParents = new Set(ownFamilies.flatMap(family => [family.left, family.right])
        .filter(id => peopleById.has(id)));
    const siblingRoots = new Set();
    if (ancestorGenerations >= 1)
    {
        const siblingFamilies = new Set(ownFamilies);
        for (const parentId of recordedParents)
            for (const family of childFamiliesByParent.get(parentId) || []) siblingFamilies.add(family);
        for (const family of siblingFamilies)
        {
            const viaParent = [family.left, family.right].find(id => recordedParents.has(id));
            for (const id of includeFamily(family, family.children, viaParent))
                if (id !== focusPersonId && peopleById.has(id)) siblingRoots.add(id);
        }
    }

    if (options.showCousins && ancestorGenerations >= 2)
    {
        for (const parentId of recordedParents)
            for (const family of [selectParentFamily(parentId)].filter(Boolean))
            {
                for (const id of includeFamily(family))
                    if (id !== parentId && peopleById.has(id)) roots.add(id);
            }
    }

    // Seed all roots at the same distance so the first visit always has the
    // largest remaining budget. Partners are admitted without joining the queue.
    const siblingOnly = new Set([...siblingRoots].filter(id => !roots.has(id)));
    for (const id of siblingRoots) roots.add(id);
    let frontier = [...roots];
    const visited = new Set(frontier);
    for (let depth = 0; frontier.length && (depth === 0 || depth < descendantGenerations); depth++)
    {
        const next = [];
        for (const parentId of frontier)
            for (const family of childFamiliesByParent.get(parentId) || [])
            {
                const children = (family.children || []).filter(id => peopleById.has(id));
                if (depth === 0 && siblingOnly.has(parentId) && !children.length
                    && ![family.left, family.right].some(id => id !== parentId && peopleById.has(id))) continue;
                for (const childId of includeFamily(family, depth < descendantGenerations ? children : [], parentId, true))
                {
                    if (visited.has(childId)) continue;
                    visited.add(childId);
                    next.push(childId);
                }
            }
        frontier = next;
    }

    // An already visible household can explain an otherwise unshown biological
    // link without expanding either the ancestry or descendant depth.
    for (const [childId, selected] of selectedParents)
    {
        if ((parentFamiliesByChild.get(childId)?.length || 0) < 2) continue;
        const primary = familyById.get(selected.values().next().value);
        const primaryParents = [primary.left, primary.right].filter(Boolean);
        const biologicalParents = family => [family.left, family.right].filter(id => id
            && family.parentChildTypes && parentChildRelationshipType(family, id, childId) === 'Biological');
        const represented = new Set([...selected].flatMap(id => biologicalParents(familyById.get(id))));
        for (const alternative of candidatesFor(childId).eligible)
        {
            if (selected.has(alternative.id) || !visibleFamilyIds.has(alternative.id)
                || !primaryParents.some(id => id === alternative.left || id === alternative.right)) continue;
            const addedParents = biologicalParents(alternative).filter(id => !primaryParents.includes(id) && !represented.has(id));
            if (!addedParents.length) continue;
            familyChildren.get(alternative.id).add(childId);
            selected.add(alternative.id);
            for (const id of addedParents) represented.add(id);
        }
    }

    const projectedFamilies = (families || [])
        .filter(family => visibleFamilyIds.has(family.id))
        .map(family => ({
            ...family,
            recordedChildCount: (family.children || []).length,
            children: (family.children || []).filter(childId => familyChildren.get(family.id).has(childId))
        }));
    const coherentPersonIds = new Set(visiblePersonIds);
    projectedFamilies.forEach(family =>
    {
        [family.left, family.right, ...(family.children || [])]
            .filter(Boolean)
            .forEach(id => coherentPersonIds.add(id));
    });

    const branchRoles = deriveTreeBranchRoles(
        people,
        families.map(family => ({ ...family, children: family.children.filter(id => selectParentFamily(id) === family) })),
        focusPersonId,
        coherentPersonIds
    );

    return {
        focusPersonId,
        people: (people || []).filter(person => coherentPersonIds.has(person.id)),
        families: projectedFamilies,
        parentalFamiliesByChild: new Map([...coherentPersonIds].flatMap(id =>
        {
            if ((parentFamiliesByChild.get(id)?.length || 0) < 2) return [];
            const options = candidatesFor(id).eligible;
            return options.length > 1 ? [[id, options]] : [];
        })),
        selectedParents,
        visiblePersonIds: coherentPersonIds,
        visibleFamilyIds,
        branchRoles: { ...branchRoles, ancestorGenerations,
            recordedParentFamilyCountByPerson: new Map([...coherentPersonIds].map(id => [id, (parentFamiliesByChild.get(id) || []).length])) }
    };
}

const topbar = document.getElementById('topbar');
const sidebar = document.getElementById('sidebar');
const main = document.getElementById('main');
const modalBackdrop = document.getElementById('modalBackdrop');
const toast = document.getElementById('toast');
const workspace = document.querySelector('.workspace');

// Sample notifications name what to check; the shell reads their counts and
// labels from live project data and hides any that no longer apply.
sampleData.notifications = [['whiskerfield', 'wf-', 'wf-note-mum-born', 'wf-source-nora'], ['p1', '', 'note-rupert-death', 'as4']]
    .flatMap(([projectId, prefix, noteId, sourceId]) => [
        { id: prefix + 'unsorted-photos', kind: 'unsortedPhotos', icon: icon.image },
        { id: prefix + 'places-review', kind: 'placesReview', icon: icon.mapPin },
        { id: prefix + 'note-next-step', kind: 'noteNextStep', noteId, icon: icon.checklist },
        { id: prefix + 'new-source', kind: 'newSource', sourceId, icon: icon.archive }
    ].map(notification => ({ ...notification, projectId })));

sampleData.activity = [
    { id: 'wf-seed-act-1', seq: 101, projectId: 'whiskerfield', category: 'person', action: 'added', module: 'People', targetId: 'wf-barnaby', targetType: 'person', labelSnapshot: 'Barnaby Whiskerfield', occurredAt: '2026-05-05T12:15:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-2', seq: 102, projectId: 'whiskerfield', category: 'place', action: 'added', module: 'Places', targetId: 'wf-place-old-cattery', targetType: 'place', labelSnapshot: 'Old Cattery, North Yorkshire, England', occurredAt: '2026-05-12T12:10:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-3', seq: 103, projectId: 'whiskerfield', category: 'archive-folder', action: 'created', module: 'Archive', targetId: 'wf-folder-records', targetType: 'archive-folder', labelSnapshot: 'Family records', occurredAt: '2026-05-20T12:00:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-4', seq: 104, projectId: 'whiskerfield', category: 'source', action: 'created', module: 'Archive', targetId: 'wf-source-archive', targetType: 'source', labelSnapshot: 'Pawford County Archive — registers', occurredAt: '2026-05-24T12:20:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-5', seq: 105, projectId: 'whiskerfield', category: 'archive-file', action: 'added', module: 'Archive', targetId: 'wf-file-register-2004', targetType: 'archive-file', labelSnapshot: 'pawford-household-register-2004.jpg', occurredAt: '2026-06-02T12:05:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-6', seq: 106, projectId: 'whiskerfield', category: 'note-collection', action: 'created', module: 'Notes', targetId: 'wf-note-col-sources', targetType: 'note-collection', labelSnapshot: 'What the papers say', occurredAt: '2026-06-06T08:30:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-7', seq: 107, projectId: 'whiskerfield', category: 'album', action: 'created', module: 'Albums', targetId: 'wf-al-box', targetType: 'album', labelSnapshot: 'The box under the stairs', occurredAt: '2026-07-26T21:00:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-8', seq: 108, projectId: 'whiskerfield', category: 'person', action: 'added', module: 'People', targetId: 'wf-william', targetType: 'person', labelSnapshot: 'William Hartley', occurredAt: '2026-08-02T11:40:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-9', seq: 109, projectId: 'whiskerfield', category: 'note', action: 'created', module: 'Notes', targetId: 'wf-note-names-on-the-back', targetType: 'note', labelSnapshot: 'The names on the back', occurredAt: '2026-09-06T09:00:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-10', seq: 110, projectId: 'whiskerfield', category: 'archive-file', action: 'linked', module: 'Archive', targetId: 'wf-file-residents-1912', targetType: 'archive-file', labelSnapshot: 'pawford-residents-1912.jpg', occurredAt: '2026-10-11T16:05:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-11', seq: 111, projectId: 'whiskerfield', category: 'note', action: 'updated', module: 'Notes', targetId: 'wf-note-felix', targetType: 'note', labelSnapshot: 'Where did Felix go?', occurredAt: '2026-11-08T12:10:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-12', seq: 112, projectId: 'whiskerfield', category: 'person', action: 'updated', module: 'People', targetId: 'wf-daisy', targetType: 'person', labelSnapshot: 'Daisy Whiskerfield', occurredAt: '2026-11-22T16:45:00Z', provenance: 'sample' },
    { id: 'wf-seed-act-13', seq: 113, projectId: 'whiskerfield', category: 'board', action: 'updated', module: 'Geneograph', targetId: 'wf-board-names', targetType: 'board', boardId: 'wf-board-names', labelSnapshot: 'The names on the back', occurredAt: '2026-12-06T17:20:00Z', provenance: 'sample' },
    // Authored Whiskerfield sample research history (session-only metadata, not historical evidence).
    { id: 'seed-act-1', seq: 1, projectId: 'p1', category: 'person', action: 'added', module: 'People', targetId: 'barnaby', targetType: 'person', labelSnapshot: 'Barnaby Whiskerfield', occurredAt: '2026-05-05T12:15:00Z', provenance: 'sample' },
    { id: 'seed-act-2', seq: 2, projectId: 'p1', category: 'place', action: 'added', module: 'Places', targetId: 'place-old-cattery', targetType: 'place', labelSnapshot: 'Old Cattery, North Yorkshire, England', occurredAt: '2026-05-07T12:10:00Z', provenance: 'sample' },
    { id: 'seed-act-3', seq: 3, projectId: 'p1', category: 'archive-folder', action: 'created', module: 'Archive', targetId: 'pawford', targetType: 'archive-folder', labelSnapshot: 'Family records', occurredAt: '2026-05-09T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-4', seq: 4, projectId: 'p1', category: 'source', action: 'created', module: 'Archive', targetId: 'as1', targetType: 'source', labelSnapshot: 'Pawford County Archive — parish and household registers', occurredAt: '2026-05-11T12:20:00Z', provenance: 'sample' },
    { id: 'seed-act-5', seq: 5, projectId: 'p1', category: 'archive-file', action: 'added', module: 'Archive', targetId: 'af1', targetType: 'archive-file', labelSnapshot: 'pawford_household_register_2004.png', occurredAt: '2026-05-13T12:05:00Z', provenance: 'sample' },
    { id: 'seed-act-6', seq: 6, projectId: 'p1', category: 'archive-file', action: 'added', module: 'Archive', targetId: 'af3', targetType: 'archive-file', labelSnapshot: 'pawford_register_index_page_12.png', occurredAt: '2026-05-13T12:40:00Z', provenance: 'sample' },
    { id: 'seed-act-7', seq: 7, projectId: 'p1', category: 'archive-file', action: 'linked', module: 'Archive', targetId: 'af1', targetType: 'archive-file', labelSnapshot: 'pawford_household_register_2004.png', occurredAt: '2026-05-15T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-8', seq: 8, projectId: 'p1', category: 'note-collection', action: 'created', module: 'Notes', targetId: 'note-col-pawford', targetType: 'note-collection', labelSnapshot: 'Pawford research', occurredAt: '2026-05-17T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-9', seq: 9, projectId: 'p1', category: 'note', action: 'created', module: 'Notes', targetId: 'note-daisy-parentage', targetType: 'note', labelSnapshot: 'Daisy’s birth extract: name and place to verify', occurredAt: '2026-05-19T12:15:00Z', provenance: 'sample' },
    { id: 'seed-act-10', seq: 10, projectId: 'p1', category: 'note', action: 'updated', module: 'Notes', targetId: 'note-pawford-household', targetType: 'note', labelSnapshot: 'Pawford register index, 2004', occurredAt: '2026-05-20T12:10:00Z', provenance: 'sample' },
    { id: 'seed-act-11', seq: 11, projectId: 'p1', category: 'album', action: 'created', module: 'Albums', targetId: 'al-family', targetType: 'album', labelSnapshot: 'Family photos', occurredAt: '2026-05-21T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-12', seq: 12, projectId: 'p1', category: 'place', action: 'updated', module: 'Places', targetId: 'place-pawford', targetType: 'place', labelSnapshot: 'Pawford, North Yorkshire, England', occurredAt: '2026-05-22T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-13', seq: 13, projectId: 'p1', category: 'board', action: 'updated', module: 'Geneograph', targetId: 'gb1', targetType: 'board', boardId: 'gb1', labelSnapshot: 'Whiskerfield tree research', occurredAt: '2026-05-23T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-14', seq: 14, projectId: 'p1', category: 'person', action: 'updated', module: 'People', targetId: 'luna', targetType: 'person', labelSnapshot: 'Luna Whiskerfield', occurredAt: '2026-05-24T12:00:00Z', provenance: 'sample' },
    { id: 'seed-act-15', seq: 15, projectId: 'p1', category: 'person', action: 'updated', module: 'People', targetId: 'silver', targetType: 'person', labelSnapshot: 'Silver Whiskerfield', occurredAt: '2026-05-24T12:30:00Z', provenance: 'sample' },
    { id: 'seed-act-16', seq: 16, projectId: 'p1', category: 'photo', action: 'added', module: 'Albums', targetId: 'photo-silver-portrait', targetType: 'photo', labelSnapshot: 'Silver portrait', occurredAt: '2026-05-25T12:10:00Z', provenance: 'sample' },
    { id: 'seed-act-17', seq: 17, projectId: 'p1', category: 'photo', action: 'added', module: 'Albums', targetId: 'photo-family-table', targetType: 'photo', labelSnapshot: 'Family table', occurredAt: '2026-05-25T12:20:00Z', provenance: 'sample' },
    { id: 'seed-act-18', seq: 18, projectId: 'p1', category: 'photo', action: 'added', module: 'Albums', targetId: 'photo-luna-portrait', targetType: 'photo', labelSnapshot: 'Luna portrait', occurredAt: '2026-05-25T12:30:00Z', provenance: 'sample' }
];
