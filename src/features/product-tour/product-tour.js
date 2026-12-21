const GENEO_TOUR_STORAGE_KEY = 'geneograph.productTour';
const GENEO_TOUR_VERSION = 2;
const GENEO_TOUR_PROJECT_ID = 'whiskerfield';
const geneoTourSteps = [
    { id: 'tour-navigation-intro', module: 'Projects', projectView: 'library', presentation: 'centered' },
    { id: 'projects-welcome', module: 'Projects', projectView: 'library', presentation: 'centered' },
    { id: 'projects-actions', module: 'Projects', projectView: 'library' },
    { id: 'projects-card', module: 'Projects', projectView: 'library' },
    { id: 'projects-hero', module: 'Projects', projectView: 'overview' },
    { id: 'projects-back', module: 'Projects', projectView: 'overview' },
    { id: 'projects-tabs', module: 'Projects', projectView: 'overview' },
    { id: 'tree-welcome', module: 'Family Tree', presentation: 'centered' },
    { id: 'tree-person-card', module: 'Family Tree' },
    { id: 'tree-focus-switch', module: 'Family Tree' },
    { id: 'tree-toolbar', module: 'Family Tree' },
    { id: 'tree-sidebar', module: 'Family Tree' },
    { id: 'tree-quick-edit-button', module: 'Family Tree' },
    { id: 'tree-quick-edit-modal', module: 'Family Tree' },
    { id: 'tree-add-relative', module: 'Family Tree' },
    { id: 'tree-sections-overview', module: 'Family Tree' },
    { id: 'tree-to-people', module: 'Family Tree' },
    { id: 'people-welcome', module: 'People', presentation: 'centered' },
    { id: 'people-navigation', module: 'People' },
    { id: 'people-table', module: 'People' },
    { id: 'people-columns', module: 'People' },
    { id: 'people-filters', module: 'People' },
    { id: 'people-save-filter', module: 'People' },
    { id: 'people-saved-filters', module: 'People' },
    { id: 'people-to-profile', module: 'People' },
    { id: 'people-profile-welcome', module: 'People', presentation: 'centered' },
    { id: 'people-profile-hero', module: 'People' },
    { id: 'people-profile-card', module: 'People' },
    { id: 'people-connected', module: 'People' },
    { id: 'people-to-geneograph', module: 'People' },
    { id: 'geneograph-welcome', module: 'Geneograph', presentation: 'centered' },
    { id: 'geneograph-navigation', module: 'Geneograph' },
    { id: 'geneograph-collections', module: 'Geneograph' },
    { id: 'geneograph-create-actions', module: 'Geneograph' },
    { id: 'geneograph-create-modal', module: 'Geneograph' },
    { id: 'geneograph-card', module: 'Geneograph' },
    { id: 'geneograph-editor-welcome', module: 'Geneograph', presentation: 'centered' },
    { id: 'geneograph-all-boards', module: 'Geneograph' },
    { id: 'geneograph-layers', module: 'Geneograph' },
    { id: 'geneograph-objects', module: 'Geneograph' },
    { id: 'geneograph-topbar', module: 'Geneograph' },
    { id: 'geneograph-modes', module: 'Geneograph' },
    { id: 'geneograph-connect', module: 'Geneograph' },
    { id: 'geneograph-person', module: 'Geneograph' },
    { id: 'geneograph-other-objects', module: 'Geneograph' },
    { id: 'geneograph-sockets-intro', module: 'Geneograph' },
    { id: 'geneograph-sockets-partners', module: 'Geneograph' },
    { id: 'geneograph-sockets-children', module: 'Geneograph' },
    { id: 'geneograph-sockets-context', module: 'Geneograph' },
    { id: 'geneograph-current-board', module: 'Geneograph' },
    { id: 'geneograph-inspector', module: 'Geneograph' },
    { id: 'geneograph-export', module: 'Geneograph' },
    { id: 'geneograph-to-albums', module: 'Geneograph' },
    { id: 'albums-welcome', module: 'Albums', presentation: 'centered' },
    { id: 'albums-photos', module: 'Albums' },
    { id: 'albums-navigation', module: 'Albums' },
    { id: 'albums-albums', module: 'Albums' },
    { id: 'albums-filters', module: 'Albums' },
    { id: 'albums-summary', module: 'Albums' },
    { id: 'albums-connections', module: 'Albums' },
    { id: 'albums-tag-person-modal', module: 'Albums' },
    { id: 'albums-add-to-album-action', module: 'Albums' },
    { id: 'albums-add-to-album', module: 'Albums' },
    { id: 'albums-to-archive', module: 'Albums' },
    { id: 'archive-welcome', module: 'Archive', presentation: 'centered' },
    { id: 'archive-navigation', module: 'Archive' },
    { id: 'archive-folders', module: 'Archive' },
    { id: 'archive-location', module: 'Archive' },
    { id: 'archive-table', module: 'Archive' },
    { id: 'archive-filters', module: 'Archive' },
    { id: 'archive-folder-actions', module: 'Archive' },
    { id: 'archive-folder-modal', module: 'Archive' },
    { id: 'archive-inspector', module: 'Archive' },
    { id: 'archive-file-actions', module: 'Archive' },
    { id: 'archive-to-notes', module: 'Archive' },
    { id: 'notes-welcome', module: 'Notes', presentation: 'centered' },
    { id: 'notes-navigation', module: 'Notes' },
    { id: 'notes-collections', module: 'Notes' },
    { id: 'notes-list-example', module: 'Notes' },
    { id: 'notes-filters', module: 'Notes' },
    { id: 'notes-editor-overview', module: 'Notes' },
    { id: 'notes-rich-text', module: 'Notes' },
    { id: 'notes-sections', module: 'Notes' },
    { id: 'notes-checklist', module: 'Notes' },
    { id: 'notes-add-actions', module: 'Notes' },
    { id: 'notes-add-events', module: 'Notes' },
    { id: 'notes-to-places', module: 'Notes' },
    { id: 'places-welcome', module: 'Places', presentation: 'centered' },
    { id: 'places-navigation', module: 'Places' },
    { id: 'places-countries', module: 'Places' },
    { id: 'places-map', module: 'Places' },
    { id: 'places-routes', module: 'Places' },
    { id: 'places-list', module: 'Places' },
    { id: 'places-filters', module: 'Places' },
    { id: 'places-save-filter', module: 'Places' },
    { id: 'places-saved-filters', module: 'Places' },
    { id: 'places-add-button', module: 'Places' },
    { id: 'places-add-modal', module: 'Places' },
    { id: 'places-add-coordinates', module: 'Places' },
    { id: 'places-add-map', module: 'Places' },
    { id: 'places-add-create', module: 'Places' },
    { id: 'places-inspector', module: 'Places' },
    { id: 'places-actions', module: 'Places' },
    { id: 'places-outro', module: 'Places' }
];
// The Quick overview (#907) plays one existing step per module, in top-bar order,
// as centred cards with their own copy under tour:overview.steps.<step id>.
const geneoTourOverviewStepIds = ['projects-tabs', 'tree-welcome', 'people-welcome', 'geneograph-editor-welcome',
    'albums-welcome', 'archive-welcome', 'notes-welcome', 'places-welcome'];
const geneoTourModules = ['Projects', 'Family Tree', 'People', 'Geneograph', 'Albums', 'Archive', 'Notes', 'Places'];
const geneoTourModuleIconNames = {
    Projects: 'home',
    'Family Tree': 'tree',
    People: 'people',
    Geneograph: 'whiteboard',
    Albums: 'image',
    Archive: 'archive',
    Notes: 'note',
    Places: 'mapPin'
};
const geneoTourLibrarySteps = new Set([
    'geneograph-welcome', 'geneograph-navigation', 'geneograph-collections',
    'geneograph-create-actions', 'geneograph-create-modal', 'geneograph-card'
]);
// Steps about the module tabs and the part of the navigation menu each one shows
// where the top bar has no tabs.
const geneoTourMenuSelectors = {
    'projects-tabs': '#mobileModuleDrawer nav',
    'tree-to-people': '#mobileModuleDrawer [data-mobile-destination="People"]',
    'people-to-geneograph': '#mobileModuleDrawer [data-mobile-destination="Geneograph"]',
    'geneograph-to-albums': '#mobileModuleDrawer [data-mobile-destination="Albums"]',
    'albums-to-archive': '#mobileModuleDrawer [data-mobile-destination="Archive"]',
    'archive-to-notes': '#mobileModuleDrawer [data-mobile-destination="Notes"]',
    'notes-to-places': '#mobileModuleDrawer [data-mobile-destination="Places"]'
};
const geneoTourOptionalTargets = new Set(['projects-actions', 'projects-back', 'projects-tabs']);
const geneoTourSeedTargets = (() =>
{
    const diagram = getGeneographBoard('wf-board-tree', { projectId: GENEO_TOUR_PROJECT_ID })?.diagram;
    if (!diagram) return {};
    const personId = treePersonId => diagram.people.find(person => person.treePersonId === treePersonId)?.id;
    const silverId = personId('wf-silver');
    const lunaId = personId('wf-luna');
    return {
        panel: diagram.nodes.find(node => node.type === 'panel')?.id,
        silver: diagram.nodes.find(node => node.type === 'person' && node.personId === silverId)?.id,
        couple: diagram.families.find(family =>
            family.partnerIds.includes(silverId) && family.partnerIds.includes(lunaId))?.id,
        image: diagram.nodes.find(node => node.type === 'image')?.id,
        note: diagram.nodes.find(node => node.type === 'sticky'
            && node.text?.startsWith('From Dad’s album'))?.id
    };
})();
// Canvas items are painted, not HTML, so the tour points at invisible markers
// that geneoTourSyncCanvasMarkers keeps over them.
const GENEO_TOUR_SOCKET_SIZE = 18;
const geneoTourMarkerSelector = key => `[data-geneo-tour-marker="${key}"]`;

const geneoTourSecondarySelectors = {
    'tour-navigation-intro': '[data-topbar-help]',
    'tree-to-people': '.tree-person-hero-profile',
    'tree-add-relative': '.tree-inspector #addRelative',
    'archive-inspector': '[data-archive-file-row="wf-file-register-2004"]',
    'archive-folder-actions': '.archive-sidebar [data-archive-create-folder]',
    'people-to-profile': '.people-layout .tree-person-hero-profile',
    'places-list': '.places-view-switch',
    'places-add-coordinates': '#modalBackdrop [data-place-coordinate-details]',
    'places-add-map': '[data-places-coordinate-bar]:not([hidden]) #placesConfirmMapEdit',
    'places-outro': '[data-topbar-help]',
    'geneograph-sockets-intro': geneoTourMarkerSelector('couple'),
    'geneograph-sockets-partners': geneoTourMarkerSelector('silver-right'),
    'geneograph-sockets-children': geneoTourMarkerSelector('silver-bottom'),
    'geneograph-sockets-context': geneoTourMarkerSelector('note'),
    'geneograph-other-objects': '#projectMenu.geneo-toolbar-overflow-menu [data-geneo-toolbar-action="image"]'
};
const geneoTourTertiarySelectors = {
    'archive-folder-actions': '.archive-folder-inspector-actions [data-archive-create-folder]',
    'geneograph-sockets-children': geneoTourMarkerSelector('couple')
};
const geneoTourQuaternarySelectors = {};

const geneoTourRuntime = {
    active: false,
    overview: false,
    chapterOnly: false,
    transitioning: false,
    index: -1,
    token: 0,
    root: null,
    target: null,
    secondaryTarget: null,
    tertiaryTarget: null,
    quaternaryTarget: null,
    fallback: false,
    optionalFallback: false,
    origin: null,
    returnFocus: null,
    observer: null,
    resizeObserver: null,
    positionFrame: 0,
    mobileScrollAdjusted: false,
    history: [],
    ownedPreview: null,
    openingPreview: false,
    geneoSocketsOrigin: null,
    peopleOrigin: null,
    albumsOrigin: null,
    albumsModalSelection: null,
    archiveOrigin: null,
    archiveOriginScroll: null,
    notesOrigin: null,
    notesOriginScroll: null,
    placesOrigin: null,
    placesOriginScroll: null,
    placesDraftCoordinates: null
};

function geneoTourWriteStatus(status)
{
    try
    {
        localStorage.setItem(GENEO_TOUR_STORAGE_KEY, JSON.stringify({ version: GENEO_TOUR_VERSION, status }));
    }
    catch (_error)
    {
        // Tour progress is optional; a blocked storage changes nothing else.
    }
}

function geneoTourCaptureOrigin()
{
    if (state.activeModule === 'Family Tree') captureTreeCanvasScroll(state.currentProjectId);
    if (state.activeModule === 'Geneograph' && state.geneoView === 'board') captureGeneographViewport();
    if (state.activeModule === 'Places') capturePlacesMapView();
    const values = structuredClone(state);
    const scroll = {};
    ['.main', '.sidebar', '.tree-inspector', '.notes-browser-pane', '.notes-browser-scroll',
        '.albums-sidebar', '.albums-main', '.albums-detail', '.archive-sidebar', '.archive-inspector-scroll',
        '.places-sidebar', '.places-inspector'].forEach(selector =>
    {
        const element = document.querySelector(selector);
        if (element) scroll[selector] = { x: element.scrollLeft, y: element.scrollTop };
    });
    scroll.page = { x: document.scrollingElement?.scrollLeft || 0,
        y: document.scrollingElement?.scrollTop || 0 };
    // The Back and Forward history belongs to the person's own navigation, not to the tour.
    const navigation = { ...appNavigation, back: [...appNavigation.back], forward: [...appNavigation.forward] };
    return { values, scroll, navigation, boardHistory: geneoHistoryRuntime,
        pageScroll: appNavigationPageScroll(state.activeModule) };
}

// Every way out of the tour leads back to the screen it was started from.
function geneoTourRestoreOrigin(origin)
{
    if (!origin) return;
    // A language picked on the intro card stays.
    Object.entries(origin.values).forEach(([key, value]) =>
    {
        if (key !== 'language') state[key] = structuredClone(value);
    });
    if (state.projectContinuation) persistProjectContinuation(state.projectContinuation);
    else clearProjectContinuation();
    Object.assign(appNavigation, origin.navigation);
    const boardId = state.activeModule === 'Geneograph' && state.geneoView === 'board' ? state.selectedGeneoBoardId : '';
    const viewport = boardId ? structuredClone(geneoSavedViewport(boardId)) : null;
    if (boardId)
    {
        // The tour opened its own canvas, so this one gets a fresh runtime and its Undo steps back.
        cancelGeneographZoomFrame();
        geneoCanvasRuntime = createGeneoCanvasRuntime(boardId);
        geneoHistoryRuntime = origin.boardHistory;
    }
    const treeCamera = state.activeModule === 'Family Tree' ? treeProjectViewState().canvasScroll : null;
    render();
    requestAnimationFrame(() =>
    {
        appNavigationRestorePageScroll(origin.pageScroll);
        Object.entries(origin.scroll).forEach(([selector, point]) =>
        {
            const element = selector === 'page' ? document.scrollingElement : document.querySelector(selector);
            if (element) element.scrollTo(point.x, point.y);
        });
        // The side panels settle in this frame and move the canvas with them, so its view comes last.
        requestAnimationFrame(() =>
        {
            if (treeCamera && state.activeModule === 'Family Tree') restoreTreeCanvasScroll(treeCamera);
            if (viewport && state.geneoView === 'board' && state.selectedGeneoBoardId === boardId
                && restoreGeneographViewportCenter(viewport.center)) captureGeneographViewport(boardId, viewport);
        });
    });
}

// The first step of a module's own chapter; the navigation intro opens the full tour only.
function geneoTourModuleIndex(module)
{
    return geneoTourSteps.findIndex(step => step.module === module && step.id !== 'tour-navigation-intro');
}

function geneoTourOverviewPosition()
{
    return geneoTourOverviewStepIds.indexOf(geneoTourSteps[geneoTourRuntime.index]?.id);
}

// The step the Next button opens: the next overview stop, or the next step of the tour.
function geneoTourNextIndex()
{
    if (!geneoTourRuntime.overview) return geneoTourRuntime.index + 1;
    const nextId = geneoTourOverviewStepIds[geneoTourOverviewPosition() + 1];
    return geneoTourSteps.findIndex(step => step.id === nextId);
}

function geneoTourStepCentered(step)
{
    return Boolean(step) && (geneoTourRuntime.overview || step.presentation === 'centered');
}

// A chapter-only tour ends with its module: true on the last step of a chapter.
function geneoTourChapterEnd()
{
    const step = geneoTourSteps[geneoTourRuntime.index];
    return geneoTourRuntime.chapterOnly && Boolean(step)
        && geneoTourSteps[geneoTourRuntime.index + 1]?.module !== step.module;
}

// The tour leaves the current workspace, so unsaved Projects settings, Archive
// file and Albums photo edits go through the same leave guards as navigation.
// overview plays the Quick overview, a module name starts at that module's first
// step or at the given step, chapterOnly offers to finish at the end of that module,
// and welcome: false starts the full tour after its own welcome card.
function startGeneoProductTour({ module = '', step = '', overview = false, welcome = true, chapterOnly = false } = {})
{
    if (geneoTourRuntime.active || modalBackdrop.classList.contains('open')) return false;
    if (!validProjectById(GENEO_TOUR_PROJECT_ID)) return false;
    let started = false;
    runAfterWorkspaceLeaveGuard(() => { started = startGeneoProductTourCommit({ module, step, overview, welcome, chapterOnly }); });
    return started;
}

function startGeneoProductTourCommit({ module, step, overview, welcome, chapterOnly })
{
    if (geneoTourRuntime.active || modalBackdrop.classList.contains('open')) return false;
    geneoTourRuntime.origin = geneoTourCaptureOrigin();
    geneoTourRuntime.returnFocus = document.querySelector('[data-topbar-help]');
    geneoTourRuntime.active = true;
    geneoTourRuntime.overview = overview;
    geneoTourRuntime.chapterOnly = chapterOnly;
    geneoTourRuntime.history = [];
    document.addEventListener('keydown', geneoTourOnKeydown, true);
    closeMenu();
    closeTopbarPopover();
    if (module || overview || !welcome)
    {
        geneoTourRuntime.index = -1;
        const firstId = overview ? geneoTourOverviewStepIds[0] : step;
        geneoTourMoveTo(firstId ? geneoTourSteps.findIndex(({ id }) => id === firstId)
            : module ? geneoTourModuleIndex(module) : 0);
        return true;
    }
    geneoTourRuntime.transitioning = true;
    state.activeModule = 'Projects';
    state.projectOpen = false;
    render();
    geneoTourRuntime.transitioning = false;
    geneoTourMoveTo(-1);
    return true;
}

// The Tip of the day at the bottom of a module's sidebar. Its button plays that module's
// chapter of the tour, from the given step if any, so without the sample project only the
// tip remains.
function renderModuleTipCard({ module, step = '', body })
{
    const link = validProjectById(GENEO_TOUR_PROJECT_ID) ? `
        <button class="text-action tip-link" type="button" data-module-tour="${escapeHtml(module)}" data-module-tour-step="${escapeHtml(step)}">
          <span class="tip-link-icon" aria-hidden="true">${icon.compass}</span>
          <span class="tip-link-text">${escapeHtml(tourText('tipLink', { module: appShellModuleLabel(module) }))}</span>
        </button>` : '';
    return `<div class="tip-card">
        <div class="tip-title">${icon.tip}<span>${escapeHtml(tourText('tipTitle'))}</span></div>
        <p>${escapeHtml(body)}</p>${link}
      </div>`;
}

document.addEventListener('click', event =>
{
    const button = event.target.closest?.('[data-module-tour]');
    if (!button) return;
    const { moduleTour: module, moduleTourStep: step } = button.dataset;
    startGeneoProductTour({ module, step, chapterOnly: true });
});

// Closing the tour returned the person to their own screen, so resuming leaves it again
// through the leave guards and remembers where they are now.
function geneoTourResume(resume)
{
    if (geneoTourRuntime.active || geneoTourRuntime.token !== resume.token
        || modalBackdrop.classList.contains('open') || !validProjectById(GENEO_TOUR_PROJECT_ID)) return false;
    let resumed = false;
    runAfterWorkspaceLeaveGuard(() => { resumed = geneoTourResumeCommit(resume); });
    return resumed;
}

function geneoTourResumeCommit({ index, history, overview, chapterOnly })
{
    if (geneoTourRuntime.active || modalBackdrop.classList.contains('open')) return false;
    geneoTourRuntime.origin = geneoTourCaptureOrigin();
    geneoTourRuntime.returnFocus = document.querySelector('[data-topbar-help]');
    geneoTourRuntime.history = [...history];
    geneoTourRuntime.overview = overview;
    geneoTourRuntime.chapterOnly = chapterOnly;
    geneoTourRuntime.index = -1;
    geneoTourRuntime.active = true;
    document.addEventListener('keydown', geneoTourOnKeydown, true);
    closeMenu();
    closeTopbarPopover();
    geneoTourMoveTo(index);
    return true;
}

function geneoTourPrepare(index)
{
    const step = geneoTourSteps[index];
    if (step.module === 'Notes' && !geneoTourRuntime.notesOrigin)
    {
        geneoTourRuntime.notesOrigin = Object.fromEntries([
            ...Object.keys(state).filter(key => key.startsWith('notes')),
            'selectedNoteId'
        ].map(key => [key, structuredClone(state[key])]));
        geneoTourRuntime.notesOriginScroll = Object.fromEntries(
            ['.main', '.notes-browser-pane', '.notes-browser-scroll', '.notes-right-pane'].map(selector =>
                [selector, document.querySelector(selector)?.scrollTop || 0]));
        geneoTourRuntime.notesOriginScroll.page = document.scrollingElement?.scrollTop || 0;
    }
    if (step.module === 'People' && !geneoTourRuntime.peopleOrigin)
    {
        geneoTourRuntime.peopleOrigin = Object.fromEntries([
            'peopleFilters', 'peopleSavedViewId', 'peopleSavedView', 'peopleSearch',
            'selectedPeopleId', 'selectedPersonId', 'peopleSelectedIds', 'peopleSelectionAnchorId',
            'peoplePage', 'peoplePaginationQueryKey', 'peopleView', 'peopleSide',
            'peoplePreviewCollapsed', 'peopleProfileEditTab'
        ].map(key => [key, structuredClone(state[key])]));
    }
    if (step.module === 'Projects' && step.projectView === 'library')
    {
        state.activeModule = 'Projects';
        state.projectOpen = false;
        state.search = '';
        render();
        return;
    }

    if (step.module === 'Family Tree' && state.activeModule === 'Family Tree' && currentProjectId() === GENEO_TOUR_PROJECT_ID)
    {
        captureTreeCanvasScroll(GENEO_TOUR_PROJECT_ID);
    }
    if (step.module === 'Albums' && !geneoTourRuntime.albumsOrigin)
    {
        geneoTourRuntime.albumsOrigin = Object.fromEntries([
            'albumsView', 'activeAlbumId', 'albumsSearch', 'albumsFilters',
            'albumsViewMode', 'selectedPhotoId', 'selectedPhotoIds',
            'albumsDetailCollapsed', 'albumsDetailSections'
        ].map(key => [key, structuredClone(state[key])]));
    }
    const placesMode = ['places-list', 'places-filters', 'places-save-filter',
        'places-saved-filters'].includes(step.id) ? 'list' : 'map';
    const keepPlacesMap = step.module === 'Places' && geneoTourRuntime.placesOrigin
        && state.activeModule === 'Places' && currentProjectId() === GENEO_TOUR_PROJECT_ID
        && placesMode === 'map' && state.placesViewMode === 'map'
        && main.querySelector('[data-places-map-status]');
    if (step.module === 'Places' && !geneoTourRuntime.placesOrigin)
    {
        if (state.activeModule === 'Places') capturePlacesMapView();
        geneoTourRuntime.placesOrigin = Object.fromEntries([
            ...Object.keys(state).filter(key => key.startsWith('places')),
            'selectedPlaceId'
        ].map(key => [key, structuredClone(state[key])]));
        geneoTourRuntime.placesOriginScroll = Object.fromEntries(
            ['.main', '.places-sidebar', '.places-inspector'].map(selector =>
                [selector, document.querySelector(selector)?.scrollTop || 0]));
    }
    if (keepPlacesMap) return;
    activateProject(GENEO_TOUR_PROJECT_ID, { moduleName: step.module, renderNow: false });
    if (step.module === 'Archive' && !geneoTourRuntime.archiveOrigin)
    {
        geneoTourRuntime.archiveOrigin = Object.fromEntries(Object.keys(state)
            .filter(key => key.startsWith('archive'))
            .map(key => [key, structuredClone(state[key])]));
        geneoTourRuntime.archiveOriginScroll = Object.fromEntries(
            ['.archive-sidebar', '.archive-inspector-scroll'].map(selector =>
                [selector, document.querySelector(selector)?.scrollTop || 0]));
    }
    if (step.module === 'Family Tree')
    {
        treeProjectViewState(GENEO_TOUR_PROJECT_ID).focusPersonId = 'wf-silver';
        state.selectedPersonId = 'wf-silver';
        state.treeInspectorCollapsed = false;
        if (step.id === 'tree-sections-overview')
        {
            ['insights', 'timeline', 'relationships', 'photos', 'archive', 'notes', 'sources', 'record']
                .forEach(section => { state.inspectorSections[section] = false; });
        }
    }
    if (step.module === 'People')
    {
        const profile = ['people-profile-welcome', 'people-profile-hero', 'people-profile-card',
            'people-connected', 'people-to-geneograph'].includes(step.id);
        state.peopleView = profile ? 'profile' : 'directory';
        state.peopleSide = profile ? 'profile' : 'people';
        state.selectedPeopleId = 'wf-silver';
        state.selectedPersonId = 'wf-silver';
        state.peopleSelectedIds = [];
        state.peopleSelectionAnchorId = '';
        state.peoplePage = 1;
        state.peoplePaginationQueryKey = '';
        state.peopleSavedView = 'All people';
        state.peopleSearch = '';
        state.peoplePreviewCollapsed = false;
        state.peopleFilters = step.id === 'people-save-filter' || step.id === 'people-saved-filters'
            ? peopleFiltersWithDefaults({ surnames: ['Whiskerfield'] })
            : peopleFiltersWithDefaults({});
        state.peopleSavedViewId = null;
    }
    if (step.module === 'Albums')
    {
        state.albumsView = 'album';
        state.activeAlbumId = 'wf-al-family';
        state.albumsSearch = '';
        state.albumsFilters = albumsFiltersWithDefaults({});
        state.albumsViewMode = 'grid';
        state.selectedPhotoId = 'wf-photo-silver-luna-wedding';
        state.selectedPhotoIds = [];
        state.albumsDetailCollapsed = false;
        state.albumsDetailSections.details = true;
        if (['albums-connections', 'albums-tag-person-modal',
            'albums-add-to-album-action', 'albums-add-to-album'].includes(step.id))
        {
            state.albumsDetailSections.people = true;
            state.albumsDetailSections.albums = true;
        }
    }
    if (step.module === 'Archive')
    {
        state.archiveView = 'files';
        state.archiveFileLayout = 'details';
        const fileStop = ['archive-inspector', 'archive-file-actions', 'archive-to-notes'].includes(step.id);
        const folderStop = ['archive-location', 'archive-table', 'archive-filters',
            'archive-folder-actions', 'archive-folder-modal'].includes(step.id);
        state.archiveSelectedFolderId = fileStop ? 'wf-folder-registers' : folderStop ? 'wf-folder-pawford' : null;
        state.archiveSelectedFolderItemId = ['archive-folder-actions', 'archive-folder-modal'].includes(step.id)
            ? 'wf-folder-registers' : null;
        state.archiveSelectedFileId = fileStop ? 'wf-file-register-2004' : null;
        state.archiveSelectedFileIds = [];
        state.archiveSelectedSourceId = null;
        state.archiveSearch = '';
        state.archiveFileFilters = archiveFileFiltersWithDefaults({});
        state.archiveFilterPresentation = 'flat';
        state.archiveFilterScopeFolderId = null;
        state.archiveExpandedFolders = { ...state.archiveExpandedFolders,
            'wf-folder-trips': true, 'wf-folder-pawford': true };
        state.archiveNavigationBackStack = folderStop || fileStop
            ? [archiveNormalizeLocationSnapshot({ view: 'files', folderId: null })] : [];
        state.archiveNavigationForwardStack = [];
        state.archiveInspectorCollapsed = false;
        state.archiveInspectorSections.details = true;
    }
    if (step.module === 'Notes')
    {
        state.notesView = 'all';
        state.notesActiveCollectionId = null;
        state.selectedNoteId = 'wf-note-mum-born';
        state.notesRightCollapsed = false;
        state.notesMobilePane = ['notes-navigation', 'notes-collections', 'notes-list-example', 'notes-filters'].includes(step.id)
            ? 'browser' : 'editor';
        state.notesSearch = '';
        state.notesFilters = notesFiltersWithDefaults({});
        Object.keys(state.notesEditorSections).forEach(key =>
        {
            state.notesEditorSections[key] = step.id === 'notes-editor-overview' && key === 'collections'
                || step.id === 'notes-checklist' && key === 'checklist';
        });
    }
    if (step.module === 'Places')
    {

        state.placesView = 'all';
        state.placesViewMode = placesMode;
        state.placesSearch = '';
        state.selectedPlaceId = 'wf-place-meowbridge';
        state.placesInspectorCollapsed = false;
        state.placesFilters = { ...defaultPlaceFilters,
            ...(step.id === 'places-save-filter' ? { mapped: 'mapped' } : {}) };
        state.placesSavedFilterId = '';
    }
    if (step.module === 'Geneograph')
    {
        if (geneoTourLibrarySteps.has(step.id))
        {
            if (state.geneoView === 'board') captureGeneographViewport();
            state.geneoView = 'home';
            state.geneoLibraryView = 'all';
            state.geneoActiveCollectionId = null;
            render();
        }
        else if (state.geneoView !== 'board' || state.selectedGeneoBoardId !== 'wf-board-tree'
            || !main.querySelector('.geneo-editor'))
        {
            openGeneographBoard('wf-board-tree');
        }
        else
        {
            const needsRender = state.selectedGeneoNodeId || state.selectedGeneoConnectionId;
            if (state.selectedGeneoNodeId || state.selectedGeneoConnectionId)
                selectGeneographCanvas();
            if (needsRender) renderGeneographEditorPreserveScroll({
                preserveInspectorScroll: true,
                preserveSidebarScroll: true
            });
        }
        const center = geneoCurrentViewportCenter();
        geneoTourApplyTreeReveal(step);
        if (center && document.body.classList.contains('geneo-tour-geneo-focus-canvas'))
            restoreGeneographViewportCenter(center);
        geneoTourApplySockets(step);
        return;
    }
    render();
    geneoTourApplyTreeReveal(step);
    if (step.module === 'Places') window.scrollTo(0, 0);
}

function geneoTourSyncCanvasMarkers()
{
    const stepId = geneoTourSteps[geneoTourRuntime.index]?.id || '';
    if (stepId !== 'geneograph-objects' && !stepId.startsWith('geneograph-sockets-')) return;
    const stage = main.querySelector('.geneo-canvas-stage');
    const bounds = geneoCanvasRuntime.bounds;
    const diagram = selectedGeneographDiagram();
    if (!stage || !bounds || !diagram) return;
    const socketSize = GENEO_TOUR_SOCKET_SIZE / (state.geneoZoom / 100);
    const socketRect = point => ({ x: point.x - socketSize / 2, y: point.y - socketSize / 2,
        width: socketSize, height: socketSize });
    const rects = {};
    ['panel', 'silver', 'image', 'note'].forEach(key =>
    {
        rects[key] = diagram.nodes.find(node => node.id === geneoTourSeedTargets[key]);
    });
    if (rects.silver)
        ['top', 'right', 'bottom', 'left'].forEach(port =>
        {
            rects[`silver-${port}`] = socketRect(geneoCanvasPointForNode(rects.silver, port));
        });
    if (getGeneographFamily(geneoTourSeedTargets.couple))
        rects.couple = socketRect(geneoFamilyJunction(geneoTourSeedTargets.couple));
    Object.entries(rects).forEach(([key, rect]) =>
    {
        if (!rect) return;
        let marker = stage.querySelector(geneoTourMarkerSelector(key));
        if (!marker)
        {
            marker = document.createElement('div');
            marker.className = 'geneo-tour-canvas-marker';
            marker.dataset.geneoTourMarker = key;
            marker.setAttribute('aria-hidden', 'true');
            stage.append(marker);
        }
        const css = `left: ${rect.x - bounds.left}px; top: ${rect.y - bounds.top}px; width: ${rect.width}px; height: ${rect.height}px;`;
        if (marker.style.cssText !== css) marker.style.cssText = css;
    });
}

function geneoTourApplySockets(step)
{
    geneoTourSyncCanvasMarkers();
    if (!step?.id.startsWith('geneograph-sockets-')) return;
    const stage = main.querySelector('.geneo-canvas-stage');
    if (stage && !stage.classList.contains('show-sockets'))
    {
        stage.classList.add('show-sockets');
        stage.dataset.geneoTourSockets = 'true';
        geneoRequestSceneVisibility();
    }
}

function geneoTourClearTreeReveal({ keepSocketViewport = false } = {})
{
    if (geneoTourRuntime.geneoSocketsOrigin && !keepSocketViewport)
    {
        restoreGeneographViewportCenter(geneoTourRuntime.geneoSocketsOrigin);
        geneoTourRuntime.geneoSocketsOrigin = null;
    }
    main.querySelectorAll('[data-geneo-tour-marker]').forEach(marker => marker.remove());
    main.querySelectorAll('.geneo-canvas-stage[data-geneo-tour-sockets]').forEach(stage =>
    {
        stage.classList.remove('show-sockets');
        delete stage.dataset.geneoTourSockets;
        geneoRequestSceneVisibility();
    });
    const canvasCenter = document.body.classList.contains('geneo-tour-geneo-focus-canvas')
        ? geneoCurrentViewportCenter() : null;
    document.body.classList.remove('geneo-tour-tree-sidebar',
        'geneo-tour-people-sidebar', 'geneo-tour-people-preview',
        'geneo-tour-geneo-sidebar', 'geneo-tour-geneo-toolbar',
        'geneo-tour-geneo-focus-canvas',
        'geneo-tour-albums-sidebar', 'geneo-tour-albums-inspector',
        'geneo-tour-archive-sidebar', 'geneo-tour-archive-inspector',
        'geneo-tour-notes-sidebar',
        'geneo-tour-places-sidebar', 'geneo-tour-places-inspector');
    if (canvasCenter) restoreGeneographViewportCenter(canvasCenter);
}

function geneoTourRestorePeopleState()
{
    if (!geneoTourRuntime.peopleOrigin) return;
    Object.entries(geneoTourRuntime.peopleOrigin).forEach(([key, value]) =>
    {
        state[key] = structuredClone(value);
    });
    geneoTourRuntime.peopleOrigin = null;
}

function geneoTourRestoreAlbumsState()
{
    if (!geneoTourRuntime.albumsOrigin) return;
    Object.entries(geneoTourRuntime.albumsOrigin).forEach(([key, value]) =>
    {
        state[key] = structuredClone(value);
    });
    geneoTourRuntime.albumsOrigin = null;
}

function geneoTourRestoreArchiveState()
{
    if (!geneoTourRuntime.archiveOrigin) return;
    Object.entries(geneoTourRuntime.archiveOrigin).forEach(([key, value]) =>
    {
        state[key] = structuredClone(value);
    });
    geneoTourRuntime.archiveOrigin = null;
    const scroll = geneoTourRuntime.archiveOriginScroll;
    geneoTourRuntime.archiveOriginScroll = null;
    if (state.activeModule === 'Archive')
    {
        renderArchive();
        requestAnimationFrame(() =>
        {
            Object.entries(scroll || {}).forEach(([selector, top]) =>
            {
                document.querySelector(selector)?.scrollTo(0, top);
            });
        });
    }
}

function geneoTourRestoreNotesState({ renderNow = true } = {})
{
    if (!geneoTourRuntime.notesOrigin) return;
    Object.entries(geneoTourRuntime.notesOrigin).forEach(([key, value]) =>
    {
        state[key] = structuredClone(value);
    });
    geneoTourRuntime.notesOrigin = null;
    const scroll = geneoTourRuntime.notesOriginScroll;
    geneoTourRuntime.notesOriginScroll = null;
    if (!renderNow && scroll?.page !== undefined)
        document.scrollingElement?.scrollTo(0, scroll.page);
    if (renderNow && state.activeModule === 'Notes')
    {
        renderNotes();
        requestAnimationFrame(() =>
        {
            Object.entries(scroll || {}).forEach(([selector, top]) =>
            {
                if (selector === 'page') document.scrollingElement?.scrollTo(0, top);
                else document.querySelector(selector)?.scrollTo(0, top);
            });
        });
    }
}

function geneoTourRestorePlacesState({ renderNow = true } = {})
{
    geneoTourRuntime.placesDraftCoordinates = null;
    if (!geneoTourRuntime.placesOrigin) return;
    Object.entries(geneoTourRuntime.placesOrigin).forEach(([key, value]) =>
    {
        state[key] = structuredClone(value);
    });
    geneoTourRuntime.placesOrigin = null;
    const scroll = geneoTourRuntime.placesOriginScroll;
    geneoTourRuntime.placesOriginScroll = null;
    if (renderNow && state.activeModule === 'Places')
    {
        renderPlaces();
        requestAnimationFrame(() =>
        {
            Object.entries(scroll || {}).forEach(([selector, top]) =>
            {
                document.querySelector(selector)?.scrollTo(0, top);
            });
        });
    }
}

function geneoTourApplyTreeReveal(step)
{
    if (step.module === 'Places')
    {
        if (['places-navigation', 'places-countries', 'places-saved-filters'].includes(step.id))
            document.body.classList.add('geneo-tour-places-sidebar');
        if (['places-inspector', 'places-actions'].includes(step.id))
            document.body.classList.add('geneo-tour-places-inspector');
        return;
    }
    if (step.module === 'Notes')
    {
        if (['notes-navigation', 'notes-collections'].includes(step.id))
            document.body.classList.add('geneo-tour-notes-sidebar');
        return;
    }
    if (step.module === 'Archive')
    {
        if (['archive-navigation', 'archive-folders'].includes(step.id)
            || (step.id === 'archive-folder-actions' && innerWidth > BREAKPOINTS.laptop))
            document.body.classList.add('geneo-tour-archive-sidebar');
        if (['archive-inspector', 'archive-file-actions'].includes(step.id)
            || step.id === 'archive-folder-actions' && innerWidth > BREAKPOINTS.laptop)
            document.body.classList.add('geneo-tour-archive-inspector');
        return;
    }
    if (step.module === 'Albums')
    {
        if (step.id === 'albums-navigation' || step.id === 'albums-albums')
            document.body.classList.add('geneo-tour-albums-sidebar');
        if (['albums-summary', 'albums-connections',
            'albums-add-to-album-action'].includes(step.id))
            document.body.classList.add('geneo-tour-albums-inspector');
        return;
    }
    if (step.module === 'People')
    {
        if (['people-navigation', 'people-saved-filters', 'people-to-profile'].includes(step.id))
            document.body.classList.add('geneo-tour-people-sidebar');
        if (step.id === 'people-to-profile') document.body.classList.add('geneo-tour-people-preview');
        return;
    }
    if (step.module === 'Geneograph')
    {
        if (step.id === 'geneograph-objects' || step.id.startsWith('geneograph-sockets-'))
            document.body.classList.add('geneo-tour-geneo-focus-canvas');
        if (['geneograph-navigation', 'geneograph-collections', 'geneograph-all-boards',
            'geneograph-layers'].includes(step.id))
            document.body.classList.add('geneo-tour-geneo-sidebar');
        if (['geneograph-topbar', 'geneograph-modes', 'geneograph-connect',
            'geneograph-person', 'geneograph-other-objects', 'geneograph-export'].includes(step.id))
            document.body.classList.add('geneo-tour-geneo-toolbar');
        return;
    }
    if (step.module !== 'Family Tree') return;
    if (['tree-sidebar', 'tree-quick-edit-button', 'tree-quick-edit-modal', 'tree-add-relative',
        'tree-sections-overview', 'tree-to-people'].includes(step.id))
        document.body.classList.add('geneo-tour-tree-sidebar');
}

function geneoTourStepUsesMenu(step)
{
    return innerWidth <= BREAKPOINTS.tablet && Boolean(geneoTourMenuSelectors[step?.id])
        && !geneoTourStepCentered(step);
}

// Where the top bar has no module tabs, a step about them opens the navigation menu.
function geneoTourOpenModuleMenu(step)
{
    if (!geneoTourStepUsesMenu(step) || document.querySelector('#mobileModuleDrawer')) return;
    openMobileSurface('modules');
    document.querySelector('#mobileModuleDrawer').inert = true;
    geneoTourRuntime.ownedPreview = 'module-menu';
}

function geneoTourTarget(index)
{
    const id = geneoTourSteps[index]?.id;
    const selectors = {
        'projects-actions': '.button-stack',
        'projects-card': '[data-project-id="whiskerfield"]',
        'projects-hero': '.project-hero',
        'projects-back': '#backToProjects',
        'projects-tabs': '.topnav',
        'tree-person-card': '.tree-person-card[data-person-id="wf-silver"]',
        'tree-focus-switch': '[data-tree-card-focus="wf-luna"]',
        'tree-toolbar': '[data-tree-person-picker]',
        'tree-sidebar': '.tree-inspector',
        'tree-quick-edit-button': '.tree-inspector #quickEdit',
        'tree-quick-edit-modal': '#modalBackdrop .add-person-modal',
        'tree-add-relative': '#relativePopover',
        'tree-sections-overview': '.tree-inspector .panel-section',
        'tree-to-people': '.topnav [data-module="People"]',
        'people-navigation': '.side-nav [data-people-side="people"]',
        'people-table': '.people-table-wrap',
        'people-columns': '.people-columns-modal',
        'people-filters': '#peopleFilterModal',
        'people-save-filter': '#peopleSaveView',
        'people-saved-filters': '.people-saved-filter-row',
        'people-to-profile': '.side-nav [data-open-profile]',
        'people-profile-hero': '.profile-hero',
        'people-profile-card': '[data-profile-card-root]',
        'people-connected': '[data-profile-connected-explorer]',
        'people-to-geneograph': '.topnav [data-module="Geneograph"]',
        'albums-photos': '.albums-justified-grid .albums-justified-row',
        'albums-navigation': '[data-albums-tour-target="navigation"]',
        'albums-albums': '[data-albums-tour-target="albums"]',
        'albums-filters': '#albumsFilterModal',
        'albums-summary': '.albums-detail-toolbar',
        'albums-connections': '[data-albums-section-toggle="people"]',
        'albums-tag-person-modal': '#modalBackdrop .media-viewer',
        'albums-add-to-album-action': '#albumsLinkAlbum',
        'albums-add-to-album': '#modalBackdrop .resource-picker[data-resource-picker="albums"]',
        'albums-to-archive': '.topnav [data-module="Archive"]',
        'archive-navigation': '.archive-sidebar-section',
        'archive-folders': '.archive-sidebar-tree-section',
        'archive-location': '.archive-location-row',
        'archive-table': '.archive-table-wrap',
        'archive-filters': '#archiveFilterModal',
        'archive-folder-actions': '.archive-files-toolbar [data-archive-create-folder]',
        'archive-folder-modal': '#modalBackdrop .archive-create-folder-modal',
        'archive-inspector': '.archive-file-preview',
        'archive-file-actions': '[data-archive-file-connections]',
        'archive-to-notes': '.topnav [data-module="Notes"]',
        'notes-navigation': '[data-notes-tour-target="navigation"]',
        'notes-collections': '[data-notes-tour-target="collections"]',
        'notes-list-example': '[data-note-id="wf-note-mum-born"]',
        'notes-filters': '#notesFilterModal',
        'notes-editor-overview': '.notes-editor-header',
        'notes-rich-text': '.notes-rich-editor-shell',
        'notes-sections': '.notes-editor-sections',
        'notes-checklist': '[data-note-editor-section="checklist"]',
        'notes-add-actions': '[data-note-editor-section="events"] [data-note-manage-links="event"]',
        'notes-add-events': '#modalBackdrop [aria-labelledby="notesEventsTitle"]',
        'notes-to-places': '.topnav [data-module="Places"]',
        'places-navigation': '.places-nav',
        'places-countries': '.places-country-tree',
        'places-list': '.places-list-panel',
        'places-filters': '#placesFilterModal',
        'places-save-filter': '#placesSaveFilter',
        'places-saved-filters': '.places-saved-filter-list',
        'places-add-button': '#placesAddPlace',
        'places-add-modal': '#modalBackdrop .place-editor-modal',
        'places-add-coordinates': '#modalBackdrop [data-place-choose-map]',
        'places-add-map': '.places-map-marker-icon.draft',
        'places-add-create': '#modalBackdrop [data-place-editor] [type="submit"]',
        'places-routes': '#placesRoutesButton',
        'places-inspector': '[data-places-inspector]',
        'places-actions': '[data-places-inspector-edit]',
        'tour-navigation-intro': '#topbarPopover [data-help-tour]',
        'places-outro': '#topbarPopover [data-help-tour]',
        'places-map': '.places-map-panel',
        'geneograph-navigation': '[data-geneo-tour-target="library-navigation"]',
        'geneograph-collections': '[data-geneo-tour-target="library-collections"]',
        'geneograph-create-actions': '.geneo-home-page .module-toolbar-actions',
        'geneograph-create-modal': '#modalBackdrop .geneo-board-create-modal',
        'geneograph-card': '[data-geneo-board-id="wf-board-tree"]',
        'geneograph-all-boards': '[data-geneo-all-boards]',
        'geneograph-current-board': '.geneo-inspector:not(.collapsed) .geneo-inspector-header',
        'geneograph-layers': '.geneo-board-panel .geneo-layers',
        'geneograph-objects': geneoTourMarkerSelector('panel'),
        'geneograph-topbar': '.geneo-editor-toolbar',
        'geneograph-modes': '.geneo-editor-toolbar .geneo-tool-group',
        'geneograph-connect': '[data-geneo-toolbar-item="connect"]',
        'geneograph-person': '[data-geneo-toolbar-item="person"]',
        'geneograph-other-objects': '[data-geneo-toolbar-item="place"]',
        'geneograph-sockets-intro': geneoTourMarkerSelector('silver'),
        'geneograph-sockets-partners': geneoTourMarkerSelector('silver-left'),
        'geneograph-sockets-children': geneoTourMarkerSelector('silver-top'),
        'geneograph-sockets-context': geneoTourMarkerSelector('image'),
        'geneograph-inspector': '.geneo-inspector:not(.collapsed)',
        'geneograph-export': '.geneo-editor-toolbar [data-geneo-export]',
        'geneograph-to-albums': '.topnav [data-module="Albums"]'
    };
    const mobileGeneographTarget = innerWidth <= BREAKPOINTS.tablet && {
        'geneograph-person': '#projectMenu.geneo-toolbar-overflow-menu [data-geneo-toolbar-action="person"]',
        'geneograph-other-objects': '#projectMenu.geneo-toolbar-overflow-menu [data-geneo-toolbar-action="place"]',
        'geneograph-inspector': '[data-mobile-details]'
    }[id];
    const mobileArchiveTarget = innerWidth <= BREAKPOINTS.tablet && {
        'archive-location': '.archive-mobile-location',
        'archive-table': '.archive-mobile-items'
    }[id];
    const menuTarget = geneoTourStepUsesMenu(geneoTourSteps[index]) && geneoTourMenuSelectors[id];
    const target = document.querySelector(menuTarget || mobileGeneographTarget || mobileArchiveTarget || selectors[id]);
    if (id === 'places-add-map')
        return target || modalBackdrop.querySelector('[data-place-coordinate-details]')
            || main.querySelector('[data-places-map-status]:not([hidden])');
    if (id === 'people-saved-filters') return target?.parentElement?.parentElement || null;
    if (['places-navigation', 'places-countries', 'places-saved-filters'].includes(id))
        return target?.closest('.places-sidebar-section') || target;
    if (id === 'places-map' && (!placesMapReady() || !target || !target.getBoundingClientRect().width
        || document.querySelector('[data-places-map-status]:not([hidden])')))
        return document.querySelector('[data-places-inspector] .places-inspector-summary');
    if (target?.getBoundingClientRect().width) return target;
    if (id === 'people-table') return document.querySelector('[data-person-sidebar-context="people"]');
    return target;
}

function geneoTourWaitForTarget(index, token)
{
    return new Promise(resolve =>
    {
        let observer = null;
        let timer = null;
        const check = () =>
        {
            if (token !== geneoTourRuntime.token || !geneoTourRuntime.active) return finish(null);
            const target = geneoTourTarget(index);
            if (target?.isConnected && target.getBoundingClientRect().width > 0) finish(target);
        };
        const finish = target =>
        {
            observer?.disconnect();
            clearTimeout(timer);
            resolve(target);
        };
        observer = new MutationObserver(check);
        observer.observe(document.body, { childList: true, subtree: true });
        timer = setTimeout(() => finish(null), 2500);
        check();
    });
}

function geneoTourDestroyOverlay({ keepInert = false } = {})
{
    geneoTourRuntime.observer?.disconnect();
    geneoTourRuntime.resizeObserver?.disconnect();
    geneoTourRuntime.observer = null;
    geneoTourRuntime.resizeObserver = null;
    cancelAnimationFrame(geneoTourRuntime.positionFrame);
    geneoTourRuntime.positionFrame = 0;
    geneoTourRuntime.root?.remove();
    geneoTourRuntime.root = null;
    geneoTourRuntime.secondaryTarget = null;
    geneoTourRuntime.tertiaryTarget = null;
    geneoTourRuntime.quaternaryTarget = null;
    // Side panels show pinned while the tour points into them (#911), also between two
    // slides: a folded panel hides the section the next slide waits for.
    if (!keepInert)
    {
        document.documentElement.classList.remove('geneo-tour-open');
        document.querySelector('.app').inert = false;
        modalBackdrop.inert = false;
    }
    document.removeEventListener('visibilitychange', geneoTourSyncVisibility);
    document.removeEventListener('scroll', geneoTourQueuePosition, true);
    window.removeEventListener('resize', geneoTourOnResize);
}

function geneoTourClosePreview()
{
    if (geneoTourRuntime.ownedPreview === 'relative')
        closeMenu();
    if (geneoTourRuntime.ownedPreview === 'module-menu') closeMobileSurface(false);
    if (geneoTourRuntime.ownedPreview === 'places-map-selection')
    {
        cancelPlacesMapEditing({ reopenEditor: false });
        if (modalBackdrop.classList.contains('open')) closeModal({ force: true });
        resetPlaceEditorDraft();
    }
    if (geneoTourRuntime.ownedPreview === 'modal' && modalBackdrop.classList.contains('open'))
        closeModal({ force: true });
    if (geneoTourRuntime.ownedPreview === 'geneograph-toolbar-overflow') closeMenu();
    if (geneoTourRuntime.ownedPreview === 'tour-help') closeTopbarPopover();
    if (geneoTourRuntime.albumsModalSelection)
    {
        state.selectedPhotoIds = geneoTourRuntime.albumsModalSelection;
        geneoTourRuntime.albumsModalSelection = null;
    }
    geneoTourRuntime.ownedPreview = null;
}

function geneoTourExamplePlaceCoordinates()
{
    if (geneoTourRuntime.placesDraftCoordinates)
        return { ...geneoTourRuntime.placesDraftCoordinates };
    const coordinates = getPlace('wf-place-meowbridge')?.coordinates;
    return coordinates ? { lat: coordinates.lat + .015, lng: coordinates.lng + .015 } : null;
}

function geneoTourOpenPreview(step)
{
    if (innerWidth <= BREAKPOINTS.tablet && ['geneograph-person', 'geneograph-other-objects'].includes(step.id))
    {
        const anchor = main.querySelector('[data-geneo-toolbar-overflow]');
        if (!anchor) return;
        openGeneoToolbarOverflowMenu(anchor);
        const menu = document.querySelector('#projectMenu.geneo-toolbar-overflow-menu');
        if (menu)
        {
            menuLifecycleController?.abort();
            menu.inert = true;
            geneoTourRuntime.ownedPreview = 'geneograph-toolbar-overflow';
        }
    }
    if (['places-add-modal', 'places-add-coordinates', 'places-add-create'].includes(step.id))
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            if (step.id === 'places-add-create')
                openPlaceModal(null, { initialCoordinates: placesMapReady()
                    ? geneoTourExamplePlaceCoordinates() : null });
            else openPlaceModal(null);
            if (modalBackdrop.classList.contains('open'))
            {
                if (step.id === 'places-add-coordinates'
                    || step.id === 'places-add-create' && placesMapReady())
                    modalBackdrop.querySelector('[data-place-coordinate-details]').open = true;
                if (step.id === 'places-add-coordinates')
                {
                    const body = modalBackdrop.querySelector('.place-editor-body');
                    const details = modalBackdrop.querySelector('[data-place-coordinate-details]');
                    body.scrollTop += Math.max(0,
                        details.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + 8);
                }
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'places-add-map')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            geneoTourRuntime.placesDraftCoordinates = null;
            openPlaceModal();
            modalBackdrop.inert = true;
            const token = geneoTourRuntime.token;
            geneoTourRuntime.ownedPreview = 'places-map-selection';
            if (placesMapRuntime.status === 'unavailable')
            {
                showPlaceEditorMapFallback();
                return;
            }
            startPlaceEditorMapSelection().then(() =>
            {
                if (token !== geneoTourRuntime.token) return;
                if (!placesMapReady())
                {
                    geneoTourQueuePosition();
                    return;
                }
                requestAnimationFrame(() => requestAnimationFrame(() =>
                {
                    const map = placesMapRuntime.map;
                    if (token !== geneoTourRuntime.token) return;
                    if (!placesMapReady() || placesMapRuntime.mode !== 'add')
                    {
                        geneoTourQueuePosition();
                        return;
                    }
                    const mapRect = map.getContainer().getBoundingClientRect();
                    const barTop = main.querySelector('[data-places-coordinate-bar]')?.getBoundingClientRect().top;
                    const markerY = Math.max(40, Math.min(mapRect.height * .58,
                        (barTop || mapRect.bottom) - mapRect.top - 32));
                    handlePlacesMapClick({ latlng: map.unproject([
                        mapRect.width * .55, markerY
                    ]) });
                    const pending = placesMapRuntime.pendingLatLng;
                    if (pending)
                    {
                        geneoTourRuntime.placesDraftCoordinates = {
                            lat: pending.lat, lng: pending.lng
                        };
                    }
                    geneoTourQueuePosition();
                }));
            }).catch(error =>
            {
                console.warn('Map tour placement failed:', error);
            });
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'tour-navigation-intro' || step.id === 'places-outro')
    {
        const anchor = document.querySelector('[data-topbar-help]');
        if (!anchor) return;
        openTopbarPopover('help', anchor);
        const popover = document.getElementById('topbarPopover');
        if (popover)
        {
            geneoTourRuntime.ownedPreview = 'tour-help';
            popover.inert = true;
            abortPopoverDismissLifecycle(popover);
        }
    }
    if (step.id === 'notes-add-events')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openNotesEventsModal();
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'archive-folder-modal')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openArchiveCreateFolderModal('wf-folder-registers');
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'albums-tag-person-modal')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openPhotoPeopleModal('wf-photo-silver-luna-wedding');
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'albums-add-to-album')
    {
        geneoTourRuntime.openingPreview = true;
        geneoTourRuntime.albumsModalSelection = [...(state.selectedPhotoIds || [])];
        try
        {
            state.selectedPhotoIds = ['wf-photo-silver-luna-wedding'];
            openAddToAlbumModal();
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
            if (geneoTourRuntime.ownedPreview !== 'modal')
            {
                state.selectedPhotoIds = geneoTourRuntime.albumsModalSelection;
                geneoTourRuntime.albumsModalSelection = null;
            }
        }
    }
    if (step.id === 'geneograph-create-modal')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openCreateGeneographBoardModal();
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    const filterModalOpeners = {
        'people-filters': ['peopleFilterButton', anchor => openPeopleFilterModal(anchor)],
        'albums-filters': ['albumsFilterButton', anchor => openAlbumsFilterModal(anchor)],
        'archive-filters': ['archiveFilterButton', anchor => openArchiveFilterModal(anchor)],
        'notes-filters': ['notesFilterButton', anchor => openNotesFilterModal(anchor)],
        'places-filters': ['placesFilterButton', anchor => openPlacesFilterModal(anchor)]
    };
    if (filterModalOpeners[step.id])
    {
        const [anchorId, openFilters] = filterModalOpeners[step.id];
        const anchor = document.getElementById(anchorId);
        if (!anchor) return;
        geneoTourRuntime.openingPreview = true;
        try
        {
            openFilters(anchor);
            modalBackdrop.inert = true;
            geneoTourRuntime.ownedPreview = 'modal';
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'people-columns')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openPeopleColumnsModal();
            modalBackdrop.inert = true;
            geneoTourRuntime.ownedPreview = 'modal';
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
    if (step.id === 'tree-add-relative')
    {
        const anchor = document.querySelector('#addRelative');
        if (!anchor) return;
        openRelativePopover(anchor, 'wf-silver');
        const popover = document.querySelector('#relativePopover');
        if (popover)
        {
            popover.inert = true;
            menuLifecycleController?.abort();
            geneoTourRuntime.ownedPreview = 'relative';
        }
    }
    if (step.id === 'tree-quick-edit-modal')
    {
        geneoTourRuntime.openingPreview = true;
        try
        {
            openEditPersonModal('wf-silver');
            if (modalBackdrop.classList.contains('open'))
            {
                modalBackdrop.inert = true;
                geneoTourRuntime.ownedPreview = 'modal';
            }
        }
        finally
        {
            geneoTourRuntime.openingPreview = false;
        }
    }
}

// restore: false is only for a tour that starts over or that the app has navigated away from.
function geneoTourClose({ completed = false, restore = true, offerResume = !completed } = {})
{
    if (!geneoTourRuntime.active) return;
    const index = geneoTourRuntime.index;
    const origin = geneoTourRuntime.origin;
    const history = [...geneoTourRuntime.history];
    const { overview, chapterOnly } = geneoTourRuntime;
    geneoTourRuntime.active = false;
    geneoTourRuntime.origin = null;
    geneoTourRuntime.chapterOnly = false;
    geneoTourRuntime.token += 1;
    geneoTourRuntime.transitioning = false;
    geneoTourClosePreview();
    geneoTourRuntime.placesDraftCoordinates = null;
    geneoTourRestorePeopleState();
    geneoTourRestoreAlbumsState();
    geneoTourRestoreArchiveState();
    geneoTourRestoreNotesState();
    geneoTourRestorePlacesState();
    geneoTourDestroyOverlay();
    geneoTourClearTreeReveal();
    if (restore) geneoTourRestoreOrigin(origin);
    else
    {
        if (state.activeModule === 'People') renderPeople();
        if (state.activeModule === 'Albums') renderAlbums();
    }
    document.removeEventListener('keydown', geneoTourOnKeydown, true);
    if (!overview) geneoTourWriteStatus(completed ? 'completed' : 'skipped');
    const focusTarget = geneoTourRuntime.returnFocus?.isConnected
        ? geneoTourRuntime.returnFocus : document.querySelector('[data-topbar-help]');
    focusTarget?.focus({ preventScroll: true });
    if (restore && offerResume && index >= 0)
    {
        const token = geneoTourRuntime.token;
        showActionToast({
            message: tourText('closed'),
            actions: [{ label: tourText('resume'),
                onClick: () => geneoTourResume({ index, history, overview, chapterOnly, token }) }],
            duration: 9000
        });
    }
}

// A tour started from the Welcome card goes back to it from its first step.
function geneoTourReturnToWelcome()
{
    if (geneoTourRuntime.transitioning) return;
    geneoTourClose({ offerResume: false });
    openGeneoWelcome();
}

// The last overview stop goes on to the full tour, past the tour's own welcome card.
function geneoTourContinueDetailed()
{
    if (geneoTourRuntime.transitioning) return;
    geneoTourRuntime.overview = false;
    geneoTourRuntime.history = [];
    geneoTourMoveTo(0);
}

// The end of a chapter-only tour goes on to the next module as the normal tour.
function geneoTourContinueChapter()
{
    if (geneoTourRuntime.transitioning) return;
    geneoTourRuntime.chapterOnly = false;
    geneoTourNavigate(geneoTourNextIndex());
}

function geneoTourOnKeydown(event)
{
    if (!geneoTourRuntime.active) return;
    if (event.key === 'Escape')
    {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (geneoTourRuntime.root?.querySelector('#projectMenu'))
        {
            closeMenu();
            geneoTourRuntime.root.querySelector('[data-geneo-tour-language]').focus({ preventScroll: true });
        }
        else if (geneoTourRuntime.root?.classList.contains('is-module-map')) geneoTourCloseModuleMap();
        else geneoTourClose();
        return;
    }
    if (!geneoTourRuntime.root) return;
    // The language menu moves between its own items.
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
        && event.target.closest?.('#projectMenu') && geneoTourRuntime.root.contains(event.target)) return;
    if (event.key === 'Tab')
    {
        const controls = [...geneoTourRuntime.root.querySelectorAll('button:not([disabled])')]
            .filter(control => control.getClientRects().length);
        const first = controls[0];
        const last = controls.at(-1);
        // Also from the intro card itself, which holds the first focus.
        if (event.shiftKey && document.activeElement.contains(first))
        {
            event.preventDefault();
            last?.focus();
        }
        else if (!event.shiftKey && document.activeElement === last)
        {
            event.preventDefault();
            first?.focus();
        }
    }
    event.stopPropagation();
}

function tourText(key, options)
{
    return i18nT('tour:' + key, options);
}

// Step copy lives in the tour catalog under steps.<step id>; the welcome and
// finish cards use steps.welcome and steps.finish. The overview has its own copy.
function geneoTourCardCopy()
{
    const index = geneoTourRuntime.index;
    const step = geneoTourSteps[index];
    const copyId = index < 0 ? 'welcome' : index >= geneoTourSteps.length ? 'finish' : step.id;
    const copyKey = `${geneoTourRuntime.overview ? 'overview.' : ''}steps.${copyId}`;
    const title = tourText(copyKey + '.title');
    let body = tourText(copyKey + '.body');
    if (step?.id === 'projects-tabs' && geneoTourStepUsesMenu(step)) body = tourText('steps.projects-tabs.menuBody');
    if (step?.id === 'places-add-map' && placesMapRuntime.mode !== 'add')
        body = tourText(!placesMapAdapter.supportedProtocol() || placesMapRuntime.status === 'unavailable'
            ? 'places.mapUnavailable' : 'places.mapLoading');
    if (step?.id === 'places-add-create' && (!placesMapReady()))
        body = tourText('places.createUnavailable');
    return { title, body };
}

function geneoTourOpenModuleMap()
{
    const root = geneoTourRuntime.root;
    if (!root || geneoTourRuntime.transitioning) return;
    root.classList.add('is-module-map', 'is-unanchored');
    root.querySelector('[data-geneo-tour-step-view]').hidden = true;
    root.querySelector('[data-geneo-tour-map-view]').hidden = false;
    root.querySelector('.geneo-tour-card').setAttribute('aria-labelledby', 'geneoTourMapTitle');
    root.querySelector('.geneo-tour-card').removeAttribute('aria-describedby');
    geneoTourPosition();
    const current = root.querySelector('[data-geneo-tour-module].is-current');
    const list = root.querySelector('.geneo-tour-map-list');
    if (current)
    {
        list.scrollTop = current.offsetTop - list.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
        current.focus({ preventScroll: true });
    }
}

function geneoTourCloseModuleMap()
{
    const root = geneoTourRuntime.root;
    if (!root) return;
    root.classList.remove('is-module-map', 'is-unanchored');
    root.querySelector('[data-geneo-tour-step-view]').hidden = false;
    root.querySelector('[data-geneo-tour-map-view]').hidden = true;
    root.querySelector('.geneo-tour-card').setAttribute('aria-labelledby', 'geneoTourTitle');
    root.querySelector('.geneo-tour-card').setAttribute('aria-describedby', 'geneoTourBody');
    geneoTourPosition();
    root.querySelector('[data-geneo-tour-action="browse-modules"]')?.focus({ preventScroll: true });
}

function geneoTourRefreshCopy()
{
    const root = geneoTourRuntime.root;
    if (!root) return;
    const { title, body } = geneoTourCardCopy();
    root.querySelector('[data-geneo-tour-title]').textContent = title;
    root.querySelector('[data-geneo-tour-body]').textContent = body;
    const overviewModule = root.querySelector('[data-geneo-tour-overview-module]');
    if (overviewModule) overviewModule.textContent = appShellModuleLabel(geneoTourSteps[geneoTourRuntime.index].module);
    const moduleName = root.querySelector('[data-geneo-tour-module-name]');
    if (moduleName)
    {
        const currentModule = geneoTourSteps[geneoTourRuntime.index].module;
        moduleName.textContent = geneoTourRuntime.index === 0 ? tourText('browseModules') : appShellModuleLabel(currentModule);
        const browse = root.querySelector('[data-geneo-tour-action="browse-modules"]');
        browse.setAttribute('aria-label', geneoTourRuntime.index === 0
            ? tourText('browseModules') : tourText('browseModulesCurrent', { module: appShellModuleLabel(currentModule) }));
        browse.title = tourText('browseModules');
        root.querySelector('[data-geneo-tour-map-title]').textContent = tourText('browseModules');
        root.querySelector('[data-geneo-tour-map-return]').textContent = tourText('returnToTour');
        root.querySelectorAll('[data-geneo-tour-module]').forEach(button =>
        {
            const isCurrent = button.dataset.geneoTourModule === currentModule;
            button.querySelector('.geneo-tour-map-name').textContent = appShellModuleLabel(button.dataset.geneoTourModule);
            button.classList.toggle('is-current', isCurrent);
            if (isCurrent) button.setAttribute('aria-current', 'step');
            else button.removeAttribute('aria-current');
        });
    }
    const progress = root.querySelector('[data-geneo-tour-progress]');
    if (progress)
    {
        const step = geneoTourSteps[geneoTourRuntime.index];
        const stepIds = geneoTourRuntime.overview ? geneoTourOverviewStepIds
            : geneoTourSteps.filter(candidate => candidate.module === step.module).map(candidate => candidate.id);
        const current = stepIds.indexOf(step.id) + 1;
        progress.textContent = tourText('progress', { current, total: stepIds.length });
        root.querySelector('.geneo-tour-progress-fill').style.width = (current / stepIds.length * 100) + '%';
    }
    root.querySelectorAll('[data-geneo-tour-label]').forEach(button =>
    {
        const nextModule = geneoTourSteps[geneoTourNextIndex()]?.module;
        const currentModule = geneoTourSteps[geneoTourRuntime.index]?.module;
        const crossesModule = button.dataset.geneoTourAction === 'next'
            && nextModule && nextModule !== currentModule;
        button.querySelector('[data-geneo-tour-action-text]').textContent = button.dataset.geneoTourLabel === 'continueTo'
            ? tourText('continueTo', { module: appShellModuleLabel(nextModule) })
            : tourText(`actions.${button.dataset.geneoTourLabel}`);
        if (crossesModule)
        {
            const destination = tourText('continueTo', { module: appShellModuleLabel(nextModule) });
            button.setAttribute('aria-label', destination);
            button.title = destination;
        }
        else if (button.dataset.geneoTourAction === 'next')
        {
            button.removeAttribute('aria-label');
            button.removeAttribute('title');
        }
    });
    root.querySelector('.geneo-tour-close').setAttribute('aria-label', tourText('skip'));
    geneoTourQueuePosition();
}

// Embed original module SVG geometry without nested SVG intrinsic sizing.
function geneoTourCoverIcon(name, x, y)
{
    const markup = icon[geneoTourModuleIconNames[name]];
    const root = markup?.match(/^<svg\b([^>]*)>/);
    const viewBox = root?.[1].match(/\bviewBox="([^"]+)"/);
    const dimensions = viewBox?.[1].trim().split(/\s+/).map(Number);

    if (!root || dimensions?.length !== 4
        || !dimensions.every(Number.isFinite)
        || dimensions[2] <= 0 || dimensions[3] <= 0)
    {
        return '';
    }

    const [minX, minY, width, height] = dimensions;
    const scale = 26 / Math.max(width, height);
    const dx = x + (26 - width * scale) / 2;
    const dy = y + (26 - height * scale) / 2;
    const inherited = root[1]
        .replace(/\b(?:width|height|viewBox|xmlns|aria-hidden|focusable)="[^"]*"/g, '')
        .trim();
    let shapes = markup.slice(root[0].length)
        .replace(/<\/svg>\s*$/, '');

    // The shared whiteboard icon has a redundant trailing </g>.
    // Discard unmatched trailing group closers before embedding its shapes.
    const opens = (shapes.match(/<g(?:\s|>)/g) || []).length;
    let closes = (shapes.match(/<\/g>/g) || []).length;

    while (closes > opens && /<\/g>\s*$/.test(shapes))
    {
        shapes = shapes.replace(/<\/g>\s*$/, '');
        closes--;
    }

    if (closes !== opens) return '';

    // These outline-based icons have finer strokes than Archive/Whiteboard.
    const strongerOutline = ['People', 'Albums', 'Notes', 'Places']
        .includes(name);
    const outlineClass = strongerOutline
        ? ' geneo-tour-cover-icon--strong'
        : '';

    return '<g class="geneo-tour-cover-icon' + outlineClass
        + '" transform="translate(' + dx + ' ' + dy + ') scale('
        + scale + ') translate(' + (-minX) + ' ' + (-minY)
        + ')" ' + inherited + '>' + shapes + '</g>';
}

const GENEO_TOUR_COVER_SVG = `
    <svg class="geneo-tour-cover-art" viewBox="0 0 600 125"
         xmlns="http://www.w3.org/2000/svg" aria-hidden="true"
         focusable="false" preserveAspectRatio="xMidYMid meet">
        <g class="geneo-tour-cover-thread" fill="none" stroke-linecap="round">
            <path d="M0 59
            C20 56 35 51 50 53
            C72 56 90 67 112 67
            C132 67 149 61 160 53
            C169 47 169 41 163 41
            C155 41 154 50 161 56
            C177 68 193 64 203 61
            C225 55 247 52 270 60
            C292 68 310 74 331 66
            C346 60 358 56 370 57
            C377 58 382 55 386 50
            C389 46 389 40 385 38
            C380 36 374 39 374 45
            C374 52 381 59 390 64
            C397 69 405 70 414 68
            C435 66 456 68 478 68
            C498 69 515 66 532 63
            C558 59 580 56 600 57"/>
        </g>
        <g class="geneo-tour-cover-connectors" fill="none" stroke-linecap="round">
          <path d="M50 45 V53 M112 67 V81 M203 45 V61
            M270 60 V81 M331 45 V66 M414 68 V81
            M478 45 V68 M532 63 V81"/>
        </g>
        <g class="geneo-tour-cover-dots">
          <circle cx="50" cy="53" r="1.5"/>
          <circle cx="112" cy="67" r="1.5"/>
          <circle cx="203" cy="61" r="1.5"/>
          <circle cx="270" cy="60" r="1.5"/>
          <circle cx="331" cy="66" r="1.5"/>
          <circle cx="414" cy="68" r="1.5"/>
          <circle cx="478" cy="68" r="1.5"/>
          <circle cx="532" cy="63" r="1.5"/>
        </g>
        <g class="geneo-tour-cover-icons">
          <!-- Projects: shared prototype icon -->
          ${geneoTourCoverIcon('Projects', 37, 19)}
          <!-- Family Tree: shared prototype icon -->
          ${geneoTourCoverIcon('Family Tree', 99, 81)}
          <!-- People: shared prototype icon -->
          ${geneoTourCoverIcon('People', 190, 19)}
          <!-- Geneograph: shared prototype icon -->
          ${geneoTourCoverIcon('Geneograph', 257, 81)}
          <!-- Albums: shared prototype icon -->
          ${geneoTourCoverIcon('Albums', 318, 19)}
          <!-- Archive: shared prototype icon -->
          ${geneoTourCoverIcon('Archive', 401, 81)}
          <!-- Notes: shared prototype icon -->
          ${geneoTourCoverIcon('Notes', 465, 19)}
          <!-- Places: shared prototype icon -->
          ${geneoTourCoverIcon('Places', 519, 81)}
        </g>
    </svg>
`;

// Shared with the Welcome card: the picker shows only the language code and opens a menu
// with the full language names.
function geneoTourLanguageMarkup({ initialFocus = false } = {})
{
    const current = globalLanguageChoices().find(choice => choice.selected);
    const code = current.code.toUpperCase();
    return `<button class="geneo-tour-language" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHtml(`${i18nT('settings:general.regional.languageLabel')}: ${current.label} (${code})`)}" data-geneo-tour-language${initialFocus ? ' data-modal-initial-focus' : ''}>${escapeHtml(code)}${icon.chevron}</button>`;
}

// host is the card's layer, so the menu stays inside the dialog's focus trap.
function bindGeneoTourLanguage(host, align, onChange)
{
    const trigger = host.querySelector('[data-geneo-tour-language]');
    trigger?.addEventListener('click', () =>
    {
        if (trigger.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
        closeMenu();
        const menu = document.createElement('div');
        menu.id = 'projectMenu';
        menu.className = 'menu-popover app-sort-popover geneo-tour-language-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', i18nT('settings:general.regional.languageLabel'));
        menu.innerHTML = `<div class="app-sort-popover-group" role="none">${globalLanguageChoices().map(({ code, selected, label }) =>
            renderAppSortOption({ value: code, label, selected, attribute: 'data-language', role: 'menuitemradio' })).join('')}</div>`;
        host.append(menu);
        positionAnchoredActionMenu(menu, trigger, { align });
        menu.addEventListener('click', event =>
        {
            const option = event.target.closest('[data-language]');
            if (!option) return;
            closeMenu();
            trigger.focus({ preventScroll: true });
            if (option.getAttribute('aria-checked') !== 'true') onChange(option.dataset.language);
        });
        bindMenuLifecycle(trigger);
    });
}

// The expandable row with one button per module, for the Welcome card and the detailed
// tour's intro card. firstButton is markup placed before the modules.
function geneoTourModulesSectionMarkup({ title, description = '', rowIcon, expanded = false, firstButton = '' })
{
    const modules = geneoTourModules.map(module => `<button type="button" data-geneo-tour-module="${escapeHtml(module)}"><span aria-hidden="true">${icon[geneoTourModuleIconNames[module]]}</span><span>${escapeHtml(appShellModuleLabel(module))}</span></button>`).join('');
    return `
        <button class="geneo-tour-modules-row" type="button" aria-expanded="${expanded}" aria-controls="geneoTourModules" data-geneo-tour-modules-toggle>
            <span class="geneo-tour-modules-badge" aria-hidden="true">${rowIcon}</span>
            <span class="geneo-tour-modules-copy"><strong>${escapeHtml(title)}</strong>${description ? `<span>${escapeHtml(description)}</span>` : ''}</span>
            <span class="geneo-tour-modules-chevron" aria-hidden="true">${icon.chevron}</span>
        </button>
        <div class="geneo-tour-module-grid" id="geneoTourModules" role="group" aria-label="${escapeHtml(title)}"${expanded ? '' : ' hidden'}>${firstButton}${modules}</div>`;
}

function geneoTourModulesExpanded(card)
{
    return card.querySelector('#geneoTourModules')?.hidden === false;
}

function bindGeneoTourModulesSection(card)
{
    const toggle = card.querySelector('[data-geneo-tour-modules-toggle]');
    toggle?.addEventListener('click', () =>
    {
        const modules = card.querySelector('#geneoTourModules');
        modules.hidden = !modules.hidden;
        toggle.setAttribute('aria-expanded', String(!modules.hidden));
        if (!modules.hidden) modules.scrollIntoView({ block: 'nearest' });
    });
}

// The buttons of the current card as [action, label] pairs.
function geneoTourCardActions()
{
    const index = geneoTourRuntime.index;
    if (index < 0) return [['dismiss', 'exploreOnMyOwn'], ['start', 'start']];
    if (index >= geneoTourSteps.length) return [['restart', 'restart'], ['finish', 'explore']];
    if (geneoTourRuntime.overview && geneoTourOverviewPosition() === geneoTourOverviewStepIds.length - 1)
        return [['back', 'back'], ['finish', 'startExploring'], ['continue-detailed', 'continueDetailed']];
    const lastStep = index === geneoTourSteps.length - 1;
    if (geneoTourChapterEnd())
        return [['back', 'back'], ['finish', 'finish'], ...(lastStep ? [] : [['continue-chapter', 'continueTo']])];
    return [['back', 'back'], ['next', lastStep ? 'finish' : 'next']];
}

function geneoTourRenderOverlay(target = null, { modulesExpanded = false } = {})
{
    geneoTourDestroyOverlay({ keepInert: true });
    const index = geneoTourRuntime.index;
    const outerScreen = index < 0 || index >= geneoTourSteps.length;
    const overview = geneoTourRuntime.overview;
    // Back has nowhere to go on the first overview stop and at the start of a chapter-only tour.
    const backDisabled = overview ? geneoTourOverviewPosition() === 0
        : geneoTourRuntime.chapterOnly && !geneoTourRuntime.history.length;
    const projectIntro = geneoTourStepCentered(geneoTourSteps[index]);
    const centered = outerScreen || projectIntro;
    const actions = geneoTourCardActions();
    const arrow = '<span class="geneo-tour-arrow" aria-hidden="true">' + icon.arrow + '</span>';
    const root = document.createElement('div');
    root.className = `geneo-tour${centered ? ' is-centered' : ''}${index < 0 ? ' is-welcome' : ''}${index >= geneoTourSteps.length ? ' is-finish' : ''}${projectIntro ? ' is-project-intro' : ''}${overview ? ' is-overview' : ''}${geneoTourSteps[index]?.id === 'tour-navigation-intro' ? ' is-navigation-intro' : ''}${geneoTourSteps[index]?.id === 'places-routes' ? ' is-places-routes' : ''}${geneoTourSteps[index]?.id === 'places-filters' ? ' is-places-filters' : ''}${geneoTourSteps[index]?.id === 'places-add-map' ? ' is-places-add-map' : ''}${geneoTourSteps[index]?.id === 'places-add-modal' ? ' is-places-add-modal' : ''}${['tree-quick-edit-modal', 'geneograph-create-modal', 'albums-tag-person-modal', 'albums-add-to-album', 'archive-folder-modal', 'notes-add-events', 'places-add-modal', 'places-add-coordinates', 'places-add-create'].includes(geneoTourSteps[index]?.id) ? ' is-modal-stop' : ''}`;
    root.dataset.geneoTour = '';
    root.innerHTML = `
        <div class="geneo-tour-scrim" data-geneo-tour-scrim></div>
        <div class="geneo-tour-scrim" data-geneo-tour-scrim></div>
        <div class="geneo-tour-scrim" data-geneo-tour-scrim></div>
        <div class="geneo-tour-scrim" data-geneo-tour-scrim></div>
        <div class="geneo-tour-target-block" data-geneo-tour-block></div>
        <div class="geneo-tour-target-block" data-geneo-tour-block-secondary hidden></div>
        <div class="geneo-tour-target-block" data-geneo-tour-block-tertiary hidden></div>
        <div class="geneo-tour-target-block" data-geneo-tour-block-quaternary hidden></div>
        <section class="geneo-tour-card"${index < 0 ? ' tabindex="-1"' : ''} role="dialog" aria-modal="true" aria-labelledby="geneoTourTitle" aria-describedby="geneoTourBody">
            <div class="geneo-tour-card-head">
                ${outerScreen ? '' : overview ? `<div class="geneo-tour-chapter is-overview">${icon[geneoTourModuleIconNames[geneoTourSteps[index].module]]}<span data-geneo-tour-overview-module></span></div>` : `<div class="geneo-tour-chapter"><button class="geneo-tour-browse" type="button" data-geneo-tour-action="browse-modules">${icon.grid}<span data-geneo-tour-module-name aria-live="polite"></span><span class="geneo-tour-browse-chevron" aria-hidden="true">${icon.chevron}</span></button></div>`}
                ${outerScreen || overview ? '' : '<h2 class="geneo-tour-map-title" id="geneoTourMapTitle" data-geneo-tour-map-title></h2>'}
                ${outerScreen ? '' : '<div class="geneo-tour-progress"><span class="geneo-tour-progress-track" aria-hidden="true"><span class="geneo-tour-progress-fill"></span></span><span data-geneo-tour-progress></span></div>'}
                <button class="geneo-tour-close" type="button" aria-label="${escapeHtml(tourText('skip'))}" data-geneo-tour-action="skip">${icon.close}</button>
            </div>
            <div data-geneo-tour-step-view>
                ${index < 0 ? `<div class="geneo-tour-welcome"><div class="geneo-tour-brand">${icon.logo}<strong>GeneoGraph</strong>${geneoTourLanguageMarkup()}</div><div class="geneo-tour-cover" aria-hidden="true">${GENEO_TOUR_COVER_SVG}</div></div>` : ''}
                <h2 id="geneoTourTitle" data-geneo-tour-title></h2>
                <p id="geneoTourBody" data-geneo-tour-body></p>
                ${index < 0 ? geneoTourModulesSectionMarkup({ title: tourText('chooseModule'), rowIcon: icon.grid, expanded: modulesExpanded }) : ''}
                <p class="geneo-tour-fallback" data-geneo-tour-fallback hidden>${escapeHtml(tourText('fallback'))}</p>
                <div class="geneo-tour-actions">${actions.map(([action, label]) => `<button class="geneo-tour-action${['next', 'start', 'finish'].includes(action) ? ' is-primary' : ''}" type="button" data-geneo-tour-action="${action}" data-geneo-tour-label="${escapeHtml(label)}"${action === 'back' && backDisabled ? ' disabled' : ''}>${action === 'back' ? arrow : ''}<span data-geneo-tour-action-text></span>${label === 'next' ? arrow : ''}</button>`).join('')}</div>
            </div>
            ${outerScreen || overview ? '' : `<div class="geneo-tour-map" data-geneo-tour-map-view hidden><div class="geneo-tour-map-list">${geneoTourModules.map(module => `<button type="button" data-geneo-tour-module="${escapeHtml(module)}"><span class="geneo-tour-map-icon" aria-hidden="true">${icon[geneoTourModuleIconNames[module]]}</span><span class="geneo-tour-map-name"></span><span class="geneo-tour-map-current" aria-hidden="true">${icon.check}</span></button>`).join('')}</div><button class="geneo-tour-map-return" type="button" data-geneo-tour-action="return-to-tour" data-geneo-tour-map-return></button></div>`}
        </section>`;
    document.body.appendChild(root);
    geneoTourRuntime.root = root;
    document.documentElement.classList.add('geneo-tour-open');
    root.addEventListener('click', event => event.stopPropagation());
    // Clicks stop here, so a click outside the language menu closes it from this layer.
    root.addEventListener('click', event =>
    {
        if (root.querySelector('#projectMenu') && !event.target.closest('#projectMenu, [data-geneo-tour-language]')) closeMenu();
    }, true);
    root.addEventListener('pointerdown', event => event.stopPropagation());
    geneoTourRuntime.target = target;
    // On a phone the open menu covers the profile link that Explore everyone also points at.
    const secondarySelector = geneoTourSteps[index]?.id === 'archive-inspector' && innerWidth <= BREAKPOINTS.laptop
        || geneoTourSteps[index]?.id === 'tree-to-people' && innerWidth <= BREAKPOINTS.narrow
        ? null : geneoTourSecondarySelectors[geneoTourSteps[index]?.id];
    geneoTourRuntime.secondaryTarget = secondarySelector ? document.querySelector(secondarySelector) : null;
    const tertiarySelector = innerWidth > BREAKPOINTS.laptop || ['people-connected', 'archive-folder-actions'].includes(geneoTourSteps[index]?.id)
        ? geneoTourTertiarySelectors[geneoTourSteps[index]?.id] : null;
    geneoTourRuntime.tertiaryTarget = tertiarySelector ? document.querySelector(tertiarySelector) : null;
    const quaternarySelector = geneoTourQuaternarySelectors[geneoTourSteps[index]?.id];
    geneoTourRuntime.quaternaryTarget = quaternarySelector ? document.querySelector(quaternarySelector) : null;
    document.querySelector('.app').inert = true;
    modalBackdrop.inert = true;
    document.addEventListener('visibilitychange', geneoTourSyncVisibility);
    geneoTourSyncVisibility();
    document.addEventListener('scroll', geneoTourQueuePosition, true);
    window.addEventListener('resize', geneoTourOnResize);
    root.querySelectorAll('[data-geneo-tour-action]').forEach(button => button.addEventListener('click', () =>
    {
        const action = button.dataset.geneoTourAction;
        if (action === 'dismiss' || action === 'skip') geneoTourClose();
        else if (action === 'finish') geneoTourClose({ completed: true });
        else if (action === 'restart')
        {
            const origin = geneoTourRuntime.origin;
            geneoTourClose({ completed: true, restore: false });
            if (startGeneoProductTour()) geneoTourRuntime.origin = origin;
            else geneoTourRestoreOrigin(origin);
        }
        else if (action === 'start') geneoTourNavigate(0);
        else if (action === 'back' && geneoTourRuntime.history.length)
            geneoTourNavigate(geneoTourRuntime.history.pop(), false);
        else if (action === 'back') geneoTourReturnToWelcome();
        else if (action === 'next') geneoTourNavigate(geneoTourNextIndex());
        else if (action === 'continue-detailed') geneoTourContinueDetailed();
        else if (action === 'continue-chapter') geneoTourContinueChapter();
        else if (action === 'browse-modules') geneoTourOpenModuleMap();
        else if (action === 'return-to-tour') geneoTourCloseModuleMap();
    }));
    bindGeneoTourModulesSection(root);
    bindGeneoTourLanguage(root, 'right', language =>
    {
        const modulesExpanded = geneoTourModulesExpanded(root);
        setLanguage(language);
        geneoTourRenderOverlay(null, { modulesExpanded });
        geneoTourRuntime.root.querySelector('[data-geneo-tour-language]').focus({ preventScroll: true });
    });
    root.querySelectorAll('[data-geneo-tour-module]').forEach(button => button.addEventListener('click', () =>
    {
        const targetIndex = geneoTourModuleIndex(button.dataset.geneoTourModule);
        if (index !== 0 && button.dataset.geneoTourModule === geneoTourSteps[index]?.module) geneoTourCloseModuleMap();
        else if (targetIndex >= 0) geneoTourNavigate(targetIndex);
    }));
    root.querySelector('.geneo-tour-close').hidden = index < 0 || index >= geneoTourSteps.length;
    root.querySelector('[data-geneo-tour-fallback]').hidden = !geneoTourRuntime.fallback || geneoTourRuntime.optionalFallback;
    geneoTourRefreshCopy();
    geneoTourRuntime.observer = new MutationObserver(geneoTourQueuePosition);
    geneoTourRuntime.observer.observe(main, { childList: true, subtree: true });
    geneoTourRuntime.resizeObserver = new ResizeObserver(geneoTourQueuePosition);
    geneoTourRuntime.resizeObserver.observe(root.querySelector('.geneo-tour-card'));
    if (target) geneoTourRuntime.resizeObserver.observe(target);
    if (geneoTourRuntime.secondaryTarget) geneoTourRuntime.resizeObserver.observe(geneoTourRuntime.secondaryTarget);
    if (geneoTourRuntime.tertiaryTarget) geneoTourRuntime.resizeObserver.observe(geneoTourRuntime.tertiaryTarget);
    if (geneoTourRuntime.quaternaryTarget) geneoTourRuntime.resizeObserver.observe(geneoTourRuntime.quaternaryTarget);
    // The intro card itself takes the first focus, so no button opens with a focus ring.
    root.querySelector(index < 0 ? '.geneo-tour-card' : '[data-geneo-tour-action="next"], [data-geneo-tour-action="finish"]')?.focus({ preventScroll: true });
    geneoTourPosition();
    document.fonts.ready.then(geneoTourQueuePosition);
}

function geneoTourSyncVisibility()
{
    geneoTourRuntime.root?.toggleAttribute('data-geneo-tour-paused', document.hidden);
}

function geneoTourQueuePosition()
{
    if (!geneoTourRuntime.root || geneoTourRuntime.positionFrame) return;
    geneoTourRuntime.positionFrame = requestAnimationFrame(() =>
    {
        geneoTourRuntime.positionFrame = 0;
        geneoTourPosition();
    });
}

function geneoTourOnResize()
{
    const step = geneoTourSteps[geneoTourRuntime.index];
    const stepId = step?.id;
    // The tabs and the navigation menu replace each other at the tablet width.
    if (geneoTourMenuSelectors[stepId] && !geneoTourRuntime.transitioning && !geneoTourStepCentered(step))
    {
        if (!geneoTourStepUsesMenu(step)) geneoTourClosePreview();
        geneoTourOpenModuleMenu(step);
        const target = geneoTourTarget(geneoTourRuntime.index);
        if (target !== geneoTourRuntime.target) geneoTourRenderOverlay(target);
        else geneoTourQueuePosition();
        return;
    }
    if (!['notes-rich-text', 'notes-sections', 'notes-checklist', 'notes-add-actions'].includes(stepId))
    {
        geneoTourQueuePosition();
        return;
    }
    requestAnimationFrame(() =>
    {
        if (!geneoTourRuntime.active || geneoTourSteps[geneoTourRuntime.index]?.id !== stepId
            || !geneoTourRuntime.target?.isConnected) return;
        if (stepId === 'notes-rich-text')
        {
            main.querySelector('.notes-right-pane')?.scrollTo(0, 0);
            if (innerWidth <= BREAKPOINTS.laptop) document.scrollingElement?.scrollTo(0, 0);
        }
        else geneoTourAlignNotesTarget(geneoTourRuntime.target);
        geneoTourQueuePosition();
    });
}

function geneoTourPaintScrims(root, holes)
{
    let regions = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight }];
    holes.forEach(hole =>
    {
        regions = regions.flatMap(region =>
        {
            const left = Math.max(region.left, hole.left);
            const top = Math.max(region.top, hole.top);
            const right = Math.min(region.right, hole.right);
            const bottom = Math.min(region.bottom, hole.bottom);
            if (right <= left || bottom <= top) return [region];
            return [
                { left: region.left, top: region.top, right: region.right, bottom: top },
                { left: region.left, top: bottom, right: region.right, bottom: region.bottom },
                { left: region.left, top, right: left, bottom },
                { left: right, top, right: region.right, bottom }
            ].filter(part => part.right > part.left && part.bottom > part.top);
        });
    });
    const scrims = [...root.querySelectorAll('[data-geneo-tour-scrim]')];
    while (scrims.length < regions.length)
    {
        const scrim = document.createElement('div');
        scrim.className = 'geneo-tour-scrim';
        scrim.dataset.geneoTourScrim = '';
        root.insertBefore(scrim, root.querySelector('[data-geneo-tour-block]'));
        scrims.push(scrim);
    }
    scrims.forEach((scrim, index) =>
    {
        const region = regions[index];
        scrim.style.cssText = region
            ? `left:${region.left}px;top:${region.top}px;width:${region.right - region.left}px;height:${region.bottom - region.top}px`
            : 'display:none';
    });
}

function geneoTourPosition()
{
    const root = geneoTourRuntime.root;
    if (!root) return;
    geneoTourSyncCanvasMarkers();
    const stepId = geneoTourSteps[geneoTourRuntime.index]?.id;
    const block = root.querySelector('[data-geneo-tour-block]');
    const secondaryBlock = root.querySelector('[data-geneo-tour-block-secondary]');
    const tertiaryBlock = root.querySelector('[data-geneo-tour-block-tertiary]');
    const quaternaryBlock = root.querySelector('[data-geneo-tour-block-quaternary]');
    const card = root.querySelector('.geneo-tour-card');
    if ((!root.classList.contains('is-centered') || stepId === 'tour-navigation-intro')
        && !geneoTourRuntime.target?.isConnected)
    {
        geneoTourRuntime.target = geneoTourTarget(geneoTourRuntime.index);
        if (geneoTourRuntime.target) geneoTourRuntime.resizeObserver?.observe(geneoTourRuntime.target);
        else if (!geneoTourRuntime.optionalFallback)
        {
            geneoTourRuntime.fallback = true;
            root.querySelector('[data-geneo-tour-fallback]').hidden = false;
            console.warn(`GeneoGraph tour target unavailable after render: ${geneoTourSteps[geneoTourRuntime.index].id}`);
        }
    }
    if (stepId === 'places-add-map')
    {
        const currentTarget = geneoTourTarget(geneoTourRuntime.index);
        if (currentTarget && currentTarget !== geneoTourRuntime.target)
        {
            if (geneoTourRuntime.target) geneoTourRuntime.resizeObserver?.unobserve(geneoTourRuntime.target);
            geneoTourRuntime.target = currentTarget;
            geneoTourRuntime.resizeObserver?.observe(currentTarget);
        }
        const body = root.querySelector('[data-geneo-tour-body]');
        const copy = geneoTourCardCopy().body;
        if (body.textContent !== copy) body.textContent = copy;
    }
    const target = geneoTourRuntime.target;
    if ((stepId === 'places-add-map' || geneoTourRuntime.secondaryTarget)
        && !geneoTourRuntime.secondaryTarget?.isConnected)
    {
        const selector = geneoTourSecondarySelectors[geneoTourSteps[geneoTourRuntime.index]?.id];
        geneoTourRuntime.secondaryTarget = selector ? document.querySelector(selector) : null;
        if (geneoTourRuntime.secondaryTarget)
            geneoTourRuntime.resizeObserver?.observe(geneoTourRuntime.secondaryTarget);
    }
    if (geneoTourRuntime.tertiaryTarget && !geneoTourRuntime.tertiaryTarget.isConnected)
    {
        const selector = geneoTourTertiarySelectors[geneoTourSteps[geneoTourRuntime.index]?.id];
        geneoTourRuntime.tertiaryTarget = selector ? document.querySelector(selector) : null;
        if (geneoTourRuntime.tertiaryTarget)
            geneoTourRuntime.resizeObserver?.observe(geneoTourRuntime.tertiaryTarget);
    }
    if (geneoTourRuntime.quaternaryTarget && !geneoTourRuntime.quaternaryTarget.isConnected)
    {
        const selector = geneoTourQuaternarySelectors[geneoTourSteps[geneoTourRuntime.index]?.id];
        geneoTourRuntime.quaternaryTarget = selector ? document.querySelector(selector) : null;
        if (geneoTourRuntime.quaternaryTarget)
            geneoTourRuntime.resizeObserver?.observe(geneoTourRuntime.quaternaryTarget);
    }
    const centered = root.classList.contains('is-centered') || root.classList.contains('is-module-map')
        || !target?.isConnected || geneoTourRuntime.fallback;
    if (centered)
    {
        if (!root.classList.contains('is-centered')) root.classList.add('is-unanchored');
        const introFocus = stepId === 'tour-navigation-intro'
            && !root.classList.contains('is-module-map') && target?.isConnected;
        if (introFocus)
        {
            const focusRect = element =>
            {
                const rect = element.getBoundingClientRect();
                return { left: Math.max(8, rect.left - 8), top: Math.max(8, rect.top - 8),
                    right: Math.min(innerWidth - 8, rect.right + 8),
                    bottom: Math.min(innerHeight - 8, rect.bottom + 8) };
            };
            const primary = focusRect(target);
            const secondary = geneoTourRuntime.secondaryTarget?.isConnected
                ? focusRect(geneoTourRuntime.secondaryTarget) : null;
            geneoTourPaintScrims(root, [primary, ...(secondary ? [secondary] : [])]);
            block.hidden = false;
            block.style.cssText = `left:${primary.left}px;top:${primary.top}px;width:${primary.right - primary.left}px;height:${primary.bottom - primary.top}px`;
            secondaryBlock.hidden = !secondary;
            if (secondary)
                secondaryBlock.style.cssText = `left:${secondary.left}px;top:${secondary.top}px;width:${secondary.right - secondary.left}px;height:${secondary.bottom - secondary.top}px`;
        }
        else
        {
            geneoTourPaintScrims(root, []);
            block.hidden = true;
            secondaryBlock.hidden = true;
        }
        tertiaryBlock.hidden = true;
        quaternaryBlock.hidden = true;
        card.style.left = '';
        card.style.top = '';
        return;
    }
    const rect = geneoTourTargetRect(target);
    const inMenu = geneoTourStepUsesMenu(geneoTourSteps[geneoTourRuntime.index]);
    const padding = inMenu ? 2 : stepId === 'tree-toolbar' ? 4
        : stepId === 'places-add-modal' ? 2 : ['people-columns', 'people-filters', 'albums-filters', 'archive-filters',
        'notes-filters', 'places-filters', 'places-routes', 'places-actions',
        'places-add-coordinates'].includes(stepId) ? 2 : 8;
    const toHole = (bounds, space = padding) => ({
        left: Math.max(8, Math.min(innerWidth - 8, bounds.left - space)),
        top: Math.max(8, Math.min(innerHeight - 8, bounds.top - space)),
        right: Math.max(9, Math.min(innerWidth - 8, bounds.right + space)),
        bottom: Math.max(9, Math.min(innerHeight - 8, bounds.bottom + space))
    });
    // The frame around the top bar's tabs already has its own space inside the bar.
    const primary = toHole(rect, geneoTourMenuSelectors[stepId] && !inMenu ? 0 : padding);
    if (stepId === 'archive-inspector' && innerWidth > BREAKPOINTS.laptop && !geneoTourRuntime.secondaryTarget)
    {
        geneoTourRuntime.secondaryTarget = document.querySelector(geneoTourSecondarySelectors[stepId]);
        if (geneoTourRuntime.secondaryTarget)
            geneoTourRuntime.resizeObserver?.observe(geneoTourRuntime.secondaryTarget);
    }
    const secondaryTarget = geneoTourRuntime.secondaryTarget;
    const secondaryRect = secondaryTarget?.isConnected
        ? geneoTourSecondaryRect(secondaryTarget, stepId) : null;
    const compactConnected = geneoTourSteps[geneoTourRuntime.index]?.id === 'people-connected'
        && innerWidth <= BREAKPOINTS.laptop;
    const secondary = !compactConnected && !(stepId === 'archive-inspector' && innerWidth <= BREAKPOINTS.laptop)
        && secondaryRect?.width && secondaryRect.bottom > 0 && secondaryRect.top < innerHeight
        ? toHole(secondaryRect) : null;
    const tertiaryRect = geneoTourRuntime.tertiaryTarget?.isConnected
        ? geneoTourRuntime.tertiaryTarget.getBoundingClientRect() : null;
    let tertiary = !compactConnected && tertiaryRect?.width && tertiaryRect.bottom > 0 && tertiaryRect.top < innerHeight
        ? toHole(tertiaryRect) : null;
    const quaternaryRect = geneoTourRuntime.quaternaryTarget?.isConnected
        ? geneoTourRuntime.quaternaryTarget.getBoundingClientRect() : null;
    let quaternary = !compactConnected && quaternaryRect?.width && quaternaryRect.bottom > 0 && quaternaryRect.top < innerHeight
        ? toHole(quaternaryRect) : null;
    const desktopConnected = stepId === 'people-connected' && innerWidth > BREAKPOINTS.laptop;
    const meaningful = hole => hole && hole.right - hole.left >= 80 && hole.bottom - hole.top >= 80;
    if (desktopConnected && (!meaningful(tertiary) || !meaningful(quaternary)))
        tertiary = quaternary = null;
    let holes = [primary, ...(secondary ? [secondary] : []), ...(tertiary ? [tertiary] : []),
        ...(quaternary ? [quaternary] : [])];
    geneoTourPaintScrims(root, holes);
    const { left: x, top: y, right, bottom } = primary;
    block.hidden = false;
    block.style.cssText = `left:${x}px;top:${y}px;width:${right - x}px;height:${bottom - y}px`;
    secondaryBlock.hidden = !secondary;
    if (secondary)
        secondaryBlock.style.cssText = `left:${secondary.left}px;top:${secondary.top}px;width:${secondary.right - secondary.left}px;height:${secondary.bottom - secondary.top}px`;
    tertiaryBlock.hidden = !tertiary;
    if (tertiary)
        tertiaryBlock.style.cssText = `left:${tertiary.left}px;top:${tertiary.top}px;width:${tertiary.right - tertiary.left}px;height:${tertiary.bottom - tertiary.top}px`;
    quaternaryBlock.hidden = !quaternary;
    if (quaternary)
        quaternaryBlock.style.cssText = `left:${quaternary.left}px;top:${quaternary.top}px;width:${quaternary.right - quaternary.left}px;height:${quaternary.bottom - quaternary.top}px`;
    if (innerWidth <= BREAKPOINTS.narrow)
    {
        const sheetHeight = card.offsetHeight;
        const bottomSheetTop = innerHeight - sheetHeight;
        const topOverlap = Math.max(0, Math.min(primary.bottom, sheetHeight) - primary.top);
        const bottomOverlap = Math.max(0, primary.bottom - Math.max(primary.top, bottomSheetTop));
        if (topOverlap > 0 && bottomOverlap > 0 && !geneoTourRuntime.mobileScrollAdjusted)
        {
            geneoTourRuntime.mobileScrollAdjusted = true;
            const upward = bottom - bottomSheetTop + 8;
            const downward = sheetHeight - y + 8;
            if (rect.top - upward >= 56 && geneoTourScrollTarget(target, upward)) return;
            if (rect.bottom + downward <= innerHeight - 8 && geneoTourScrollTarget(target, -downward)) return;
        }
        root.classList.toggle('is-top-sheet', topOverlap < bottomOverlap);
        if (geneoTourSteps[geneoTourRuntime.index]?.id === 'places-add-coordinates')
            root.classList.add('is-top-sheet');
        if (['notes-editor-overview', 'notes-rich-text', 'notes-sections',
            'notes-checklist', 'notes-add-actions'].includes(geneoTourSteps[geneoTourRuntime.index]?.id))
            root.classList.remove('is-top-sheet');
        card.style.left = '';
        card.style.top = '';
        return;
    }
    root.classList.remove('is-top-sheet');
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const preferred = [];
    if (desktopConnected && meaningful(primary) && meaningful(secondary))
        preferred.push([Math.max(...holes.map(hole => hole.right)) + 12,
            Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (['geneograph-sockets-intro', 'geneograph-sockets-children', 'geneograph-sockets-context'].includes(stepId) && innerWidth > BREAKPOINTS.narrow)
        preferred.push([Math.min(...holes.map(hole => hole.left)) - width - 12,
            Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (stepId === 'tree-add-relative' && innerWidth > BREAKPOINTS.laptop)
        preferred.push([Math.min(...holes.map(hole => hole.left)) - width - 12,
            Math.max(12, Math.min(y, innerHeight - height - 12))]);
    // The toolbar can start closer to the screen edge than a card may.
    if (stepId === 'tree-toolbar') preferred.push([Math.max(12, x), bottom + 12]);
    if (stepId === 'notes-rich-text' && innerWidth > BREAKPOINTS.narrow && innerWidth <= BREAKPOINTS.laptop)
        preferred.push([right + 12, Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (stepId === 'notes-add-actions' && innerWidth > BREAKPOINTS.narrow)
        preferred.push([x - width - 12, Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (stepId === 'places-filters' && innerWidth > BREAKPOINTS.narrow)
        preferred.push([x - width - 12, Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (stepId === 'places-routes' && innerWidth > BREAKPOINTS.narrow)
        preferred.push([x - width - 12, Math.max(12, Math.min(y, innerHeight - height - 12))]);
    if (stepId === 'places-add-coordinates' && innerWidth > BREAKPOINTS.narrow)
    {
        preferred.push([Math.max(right, secondary?.right || 0) + 8,
            Math.max(12, Math.min(y, innerHeight - height - 12))]);
        preferred.push([Math.min(x, innerWidth - width - 12), y - height - 8]);
    }
    if (stepId === 'places-add-map' && innerWidth > BREAKPOINTS.narrow)
        preferred.push([Math.min(x, innerWidth - width - 12), y - height - 8]);
    const candidates = [...preferred,
        [Math.min(x, innerWidth - width - 12), bottom + 12],
        [Math.min(x, innerWidth - width - 12), y - height - 12],
        [right + 12, Math.min(y, innerHeight - height - 12)],
        [x - width - 12, Math.min(y, innerHeight - height - 12)]
    ];
    const fits = areas => ([left, top]) => left >= 12 && top >= 12
        && left + width <= innerWidth - 12 && top + height <= innerHeight - 12
        && !areas.some(hole => left < hole.right && left + width > hole.left
            && top < hole.bottom && top + height > hole.top);
    let position = candidates.find(fits(holes));
    if (!position && desktopConnected && tertiary && meaningful(primary) && meaningful(secondary))
    {
        tertiary = quaternary = null;
        holes = [primary, secondary];
        position = candidates.find(fits(holes));
        if (position)
        {
            geneoTourPaintScrims(root, holes);
            tertiaryBlock.hidden = true;
            quaternaryBlock.hidden = true;
        }
    }
    if (!position)
    {
        if (stepId === 'notes-add-events' && innerWidth > BREAKPOINTS.narrow)
        {
            const pane = target.querySelector('.notes-event-person-pane')?.getBoundingClientRect();
            const search = target.querySelector('.notes-event-search-field')?.getBoundingClientRect();
            const firstResult = target.querySelector('.notes-event-person-result')?.getBoundingClientRect();
            if (pane && search)
            {
                const partial = {
                    left: primary.left,
                    top: primary.top,
                    right: Math.min(primary.right, pane.right + padding),
                    bottom: Math.min(primary.bottom, pane.bottom + padding,
                        Math.max(search.bottom, firstResult?.bottom || search.bottom) + padding)
                };
                const cardLeft = partial.right + 12;
                const cardTop = Math.max(12, Math.min(partial.top, innerHeight - height - 12));
                if (partial.right - partial.left >= 200 && partial.bottom - partial.top >= 80
                    && cardLeft + width <= innerWidth - 12 && cardTop + height <= innerHeight - 12)
                {
                    geneoTourPaintScrims(root, [partial]);
                    block.style.cssText = `left:${partial.left}px;top:${partial.top}px;width:${partial.right - partial.left}px;height:${partial.bottom - partial.top}px`;
                    root.classList.remove('is-unanchored');
                    card.style.left = `${cardLeft}px`;
                    card.style.top = `${cardTop}px`;
                    return;
                }
            }
        }
        if (stepId === 'archive-inspector' && secondary)
        {
            const left = Math.max(12, Math.min(secondary.left, innerWidth - width - 12));
            const positions = [secondary.bottom + 12, secondary.top - height - 12];
            const top = positions.find(candidate => candidate >= 12 && candidate + height <= innerHeight - 12
                && !holes.some(hole => left < hole.right && left + width > hole.left
                    && candidate < hole.bottom && candidate + height > hole.top));
            if (top !== undefined)
            {
                root.classList.remove('is-unanchored');
                card.style.left = `${left}px`;
                card.style.top = `${top}px`;
                return;
            }
        }
        if (stepId === 'people-profile-card' && innerWidth > BREAKPOINTS.narrow && innerWidth <= BREAKPOINTS.laptop)
        {
            const cardLeft = innerWidth - width - 12;
            const partial = { ...primary, right: Math.min(primary.right, cardLeft - 12),
                bottom: Math.min(innerHeight - 8, Math.max(primary.bottom, rect.bottom)) };
            if (partial.right - partial.left >= 200 && partial.bottom - partial.top >= 80)
            {
                geneoTourPaintScrims(root, [partial]);
                block.style.cssText = `left:${partial.left}px;top:${partial.top}px;width:${partial.right - partial.left}px;height:${partial.bottom - partial.top}px`;
                root.classList.remove('is-unanchored');
                card.style.left = `${cardLeft}px`;
                card.style.top = `${Math.max(12, Math.min(innerHeight - height - 12, partial.top))}px`;
                return;
            }
        }
        if (['tree-quick-edit-modal', 'geneograph-create-modal', 'albums-tag-person-modal', 'albums-add-to-album', 'archive-folder-modal'].includes(geneoTourSteps[geneoTourRuntime.index]?.id) && innerWidth > BREAKPOINTS.narrow)
        {
            root.classList.remove('is-unanchored');
            card.style.left = `${innerWidth - width - 12}px`;
            card.style.top = `${Math.max(12, Math.min(innerHeight - height - 12, y + (bottom - y - height) / 2))}px`;
            return;
        }
        root.classList.add('is-unanchored');
        geneoTourPaintScrims(root, []);
        block.hidden = true;
        secondaryBlock.hidden = true;
        tertiaryBlock.hidden = true;
        quaternaryBlock.hidden = true;
        card.style.left = '';
        card.style.top = '';
        return;
    }
    root.classList.remove('is-unanchored');
    card.style.left = `${position[0]}px`;
    card.style.top = `${position[1]}px`;
}

function geneoTourScrollTarget(target, delta, allowPartial = false, instant = false)
{
    for (let parent = target.parentElement; parent; parent = parent.parentElement)
    {
        if (!/(auto|scroll)/.test(getComputedStyle(parent).overflowY)
            || parent.scrollHeight <= parent.clientHeight + 1) continue;
        const before = parent.scrollTop;
        if (instant) parent.scrollTo({ top: before + delta, behavior: 'instant' });
        else parent.scrollTop += delta;
        const moved = Math.abs(parent.scrollTop - before);
        if (instant && moved < 1) continue;
        if (moved < Math.abs(delta) - 2 && !allowPartial)
        {
            if (instant) parent.scrollTo({ top: before, behavior: 'instant' });
            else parent.scrollTop = before;
            continue;
        }
        geneoTourQueuePosition();
        return true;
    }
    const page = document.scrollingElement;
    if (!page || page.scrollHeight <= page.clientHeight + 1) return false;
    const before = page.scrollTop;
    if (instant) page.scrollTo({ top: before + delta, behavior: 'instant' });
    else page.scrollTop += delta;
    const moved = Math.abs(page.scrollTop - before);
    if (instant && moved < 1) return false;
    if (moved < Math.abs(delta) - 2 && !allowPartial)
    {
        if (instant) page.scrollTo({ top: before, behavior: 'instant' });
        else page.scrollTop = before;
        return false;
    }
    geneoTourQueuePosition();
    return true;
}

function geneoTourAlignNotesTarget(target)
{
    const pane = main.querySelector('.notes-right-pane');
    if (!pane || !target) return;
    if (innerWidth > BREAKPOINTS.laptop)
    {
        if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
        const header = main.querySelector('.notes-editor-header')?.getBoundingClientRect();
        const boundary = (header?.bottom || pane.getBoundingClientRect().top) + 12;
        pane.scrollTop += target.getBoundingClientRect().top - boundary;
    }
    else
    {
        const boundary = pane.getBoundingClientRect().top + 12;
        pane.scrollTop += target.getBoundingClientRect().top - boundary;
    }
}

function geneoTourTargetRect(target)
{
    const rect = target.getBoundingClientRect();
    const stepId = geneoTourSteps[geneoTourRuntime.index]?.id;
    if (stepId === 'projects-tabs' && geneoTourStepUsesMenu(geneoTourSteps[geneoTourRuntime.index]))
    {
        // On a short phone the card sheet covers the end of the module list.
        const cardHeight = innerWidth <= BREAKPOINTS.narrow
            ? geneoTourRuntime.root?.querySelector('.geneo-tour-card')?.offsetHeight || 0 : 0;
        return { left: rect.left, right: rect.right, top: rect.top,
            bottom: Math.min(rect.bottom, innerHeight - cardHeight - 12) };
    }
    if (geneoTourMenuSelectors[stepId] && !geneoTourStepUsesMenu(geneoTourSteps[geneoTourRuntime.index]))
    {
        // Frame one tab, or the Projects home icon through the last tab, inside the bar's
        // height instead of the whole stretched tab strip.
        const bar = target.closest('.topbar')?.getBoundingClientRect();
        const tabs = target.closest('.topnav')?.getBoundingClientRect();
        const all = stepId === 'projects-tabs';
        const home = all && document.querySelector('.topbar .home-tab')?.getBoundingClientRect();
        const last = all && target.querySelector('.tab:last-child')?.getBoundingClientRect();
        if (bar && tabs && (!all || home?.width && last?.width))
            return { left: all ? home.left : rect.left - 8,
                right: Math.min(all ? last.right : rect.right + 8, tabs.right),
                top: bar.top + 8, bottom: bar.bottom - 8 };
    }
    if (stepId === 'places-add-coordinates')
    {
        const body = modalBackdrop.querySelector('.place-editor-body')?.getBoundingClientRect();
        if (body)
        {
            const buttonTop = Math.max(rect.top, body.top);
            const buttonBottom = Math.min(rect.bottom, body.bottom);
            return { left: rect.left, right: rect.right,
                top: buttonTop, bottom: buttonBottom };
        }
    }
    if (stepId === 'places-actions')
    {
        const more = target.closest('.places-inspector-toolbar')
            ?.querySelector('[data-place-menu="wf-place-meowbridge"]')?.getBoundingClientRect();
        if (more) return { left: Math.min(rect.left, more.left), top: Math.min(rect.top, more.top),
            right: Math.max(rect.right, more.right), bottom: Math.max(rect.bottom, more.bottom) };
    }
    if (typeof innerWidth !== 'undefined' && innerWidth <= BREAKPOINTS.narrow
        && ['places-countries', 'places-list'].includes(stepId))
    {
        const top = Math.max(64, rect.top);
        return { left: rect.left, right: rect.right, top,
            bottom: Math.min(rect.bottom, top + 210) };
    }
    if (['notes-editor-overview', 'notes-rich-text', 'notes-sections', 'notes-checklist'].includes(stepId))
    {
        const pane = main.querySelector('.notes-right-pane')?.getBoundingClientRect();
        const header = main.querySelector('.notes-editor-header')?.getBoundingClientRect();
        const collections = main.querySelector('[data-note-editor-section="collections"]')?.getBoundingClientRect();
        if (pane)
        {
            const bottom = stepId === 'notes-editor-overview' && collections
                ? collections.bottom : rect.bottom;
            const visibleTop = stepId === 'notes-sections' || stepId === 'notes-checklist'
                ? innerWidth > BREAKPOINTS.laptop ? Math.max(pane.top, (header?.bottom || pane.top) + 12) : 64
                : pane.top;
            const top = Math.max(rect.top, visibleTop);
            const sheetTop = innerWidth <= BREAKPOINTS.narrow && ['notes-rich-text', 'notes-sections', 'notes-checklist'].includes(stepId)
                ? innerHeight - (geneoTourRuntime.root?.querySelector('.geneo-tour-card')?.offsetHeight || 0) - 12
                : innerHeight - 8;
            const compactFocus = ['notes-rich-text', 'notes-sections', 'notes-checklist'].includes(stepId)
                && innerWidth > BREAKPOINTS.narrow && innerWidth <= BREAKPOINTS.laptop;
            const left = compactFocus
                ? rect.left : pane.left;
            const right = compactFocus
                ? Math.min(rect.right, innerWidth - (geneoTourRuntime.root?.querySelector('.geneo-tour-card')?.offsetWidth || 360) - 32)
                : pane.right;
            return { left, right, top,
                bottom: Math.max(top + 40, Math.min(bottom, pane.bottom, sheetTop)) };
        }
    }
    if (stepId === 'archive-inspector')
    {
        const details = main.querySelector('#archive-file-section-details')?.getBoundingClientRect();
        const inspector = main.querySelector('.archive-inspector-scroll')?.getBoundingClientRect();
        if (details && inspector)
        {
            const top = Math.max(rect.top, inspector.top);
            return { left: inspector.left, right: inspector.right, top,
                bottom: Math.max(top + 40, Math.min(details.bottom, inspector.bottom)) };
        }
    }
    if (stepId === 'archive-file-actions')
    {
        const scroller = target.closest('.archive-inspector-scroll');
        const viewport = scroller?.getBoundingClientRect();
        if (viewport) return { left: rect.left, right: rect.right,
            top: Math.max(rect.top, viewport.top),
            bottom: Math.min(rect.bottom, viewport.bottom) };
    }
    if (stepId === 'archive-table')
        return { left: rect.left, right: rect.right, top: Math.max(rect.top, 64),
            bottom: Math.min(rect.bottom, innerHeight - 64) };
    if (stepId === 'albums-photos')
    {
        const viewport = main.querySelector(innerWidth <= BREAKPOINTS.tablet ? '.albums-main' : '.albums-content')?.getBoundingClientRect();
        return viewport ? { left: Math.max(rect.left, viewport.left), top: Math.max(rect.top, viewport.top),
            right: Math.min(rect.right, viewport.right), bottom: Math.min(rect.bottom, viewport.bottom) } : rect;
    }
    if (stepId === 'albums-summary')
    {
        const inspector = main.querySelector('.albums-detail')?.getBoundingClientRect();
        const end = main.querySelector('[data-albums-section-toggle="details"]')?.closest('.panel-section');
        const endRect = end?.getBoundingClientRect();
        if (inspector && endRect)
        {
            const top = Math.max(rect.top, inspector.top);
            const visibleBottom = innerWidth <= BREAKPOINTS.narrow
                ? Math.min(inspector.bottom, innerHeight * .66)
                : Math.min(inspector.bottom, innerHeight - 8);
            return { left: inspector.left, right: inspector.right, top,
                bottom: Math.max(top + 40, Math.min(endRect.bottom, visibleBottom)) };
        }
    }
    if (['albums-connections', 'albums-add-to-album-action'].includes(stepId))
    {
        const section = target.closest('.panel-section')?.getBoundingClientRect();
        const inspector = main.querySelector('.albums-detail')?.getBoundingClientRect();
        if (section && inspector)
        {
            const top = Math.max(section.top, inspector.top);
            const bottom = Math.min(section.bottom, inspector.bottom, innerHeight - 8);
            return { left: inspector.left, right: inspector.right, top,
                bottom: Math.max(top + 1, bottom) };
        }
    }
    if (stepId === 'people-table')
        return { left: rect.left, right: rect.right, top: Math.max(rect.top, 72),
            bottom: Math.min(rect.bottom, innerHeight - 80) };
    if (stepId === 'people-navigation')
    {
        const other = main.closest('.workspace')?.querySelector('.side-nav [data-open-profile]')?.getBoundingClientRect();
        const heading = target.closest('.side-nav')?.previousElementSibling?.getBoundingClientRect();
        return other ? { left: Math.min(rect.left, other.left, heading?.left ?? rect.left),
            top: Math.min(rect.top, other.top, heading?.top ?? rect.top),
            right: Math.max(rect.right, other.right), bottom: Math.max(rect.bottom, other.bottom) } : rect;
    }
    if (innerWidth <= BREAKPOINTS.laptop && ['people-profile-card', 'people-connected'].includes(stepId))
    {
        const visibleTop = Math.max(72, rect.top);
        return { left: rect.left, right: rect.right, top: visibleTop,
            bottom: Math.min(rect.bottom, innerHeight - 8, Math.max(visibleTop + 80, innerHeight * .58)) };
    }
    if (stepId === 'tree-toolbar')
    {
        // The whole toolbar, from the person search through the display settings.
        const settings = main.querySelector('.tree-toolbar [data-tree-settings]')?.getBoundingClientRect();
        const toolbar = target.closest('.tree-toolbar')?.getBoundingClientRect();
        if (settings?.width && toolbar)
            return { left: rect.left, right: Math.min(settings.right, toolbar.right),
                top: Math.min(rect.top, settings.top), bottom: Math.max(rect.bottom, settings.bottom) };
    }
    if (stepId === 'tree-add-relative' && innerWidth <= BREAKPOINTS.narrow)
        return { ...rect.toJSON(), bottom: Math.max(rect.top + 40, Math.min(rect.bottom, innerHeight * .66)) };
    if (stepId === 'tree-sections-overview')
    {
        const sections = [...main.querySelectorAll('.tree-inspector .panel-section')];
        const inspector = main.querySelector('.tree-inspector')?.getBoundingClientRect();
        const last = sections.at(-1)?.getBoundingClientRect();
        if (inspector && last)
            return { left: inspector.left, right: inspector.right,
                top: Math.max(inspector.top, rect.top), bottom: Math.min(inspector.bottom, last.bottom) };
    }
    if (stepId === 'geneograph-other-objects')
    {
        const last = main.querySelector('[data-geneo-toolbar-item="shape"]')?.getBoundingClientRect();
        const tools = main.querySelector('.geneo-editor-toolbar-left')?.getBoundingClientRect();
        if (last && tools) return { left: Math.max(rect.left, tools.left),
            top: Math.min(rect.top, last.top), right: Math.min(last.right, tools.right),
            bottom: Math.max(rect.bottom, last.bottom) };
    }
    if (stepId === 'geneograph-layers')
    {
        const search = sidebar.querySelector('.geneo-layer-tools')?.getBoundingClientRect();
        const rows = [...sidebar.querySelectorAll('.geneo-layer-list .geneo-layer-row')];
        const last = rows[Math.min(2, rows.length - 1)]?.getBoundingClientRect();
        const panel = sidebar.getBoundingClientRect();
        if (search && last) return { left: Math.max(search.left, panel.left),
            top: Math.max(search.top - 8, panel.top), right: Math.min(last.right, panel.right),
            bottom: Math.min(last.bottom + 8, panel.bottom) };
    }
    if (stepId === 'geneograph-objects' && innerWidth > BREAKPOINTS.narrow && innerWidth <= BREAKPOINTS.laptop)
    {
        const viewport = main.querySelector('.geneo-canvas-viewport')?.getBoundingClientRect();
        const cardHeight = geneoTourRuntime.root?.querySelector('.geneo-tour-card')?.offsetHeight || 240;
        if (viewport)
        {
            const top = Math.max(rect.top, viewport.top);
            const focusHeight = Math.max(80, Math.min(230, innerHeight - top - cardHeight - 40));
            return { left: Math.max(rect.left, viewport.left), top,
                right: Math.min(rect.right, viewport.right),
                bottom: Math.min(rect.bottom, viewport.bottom, top + focusHeight) };
        }
    }
    if (stepId === 'geneograph-objects' || stepId === 'geneograph-layers')
    {
        const viewport = stepId === 'geneograph-objects'
            ? main.querySelector('.geneo-canvas-viewport')?.getBoundingClientRect()
            : main.querySelector('.geneo-board-panel')?.getBoundingClientRect();
        if (viewport) return { left: Math.max(rect.left, viewport.left),
            top: Math.max(rect.top, viewport.top), right: Math.min(rect.right, viewport.right),
            bottom: Math.min(rect.bottom, viewport.bottom) };
    }
    return rect;
}

function geneoTourSecondaryRect(target, stepId)
{
    const rect = target.getBoundingClientRect();
    if (stepId === 'places-add-coordinates')
    {
        const body = modalBackdrop.querySelector('.place-editor-body')?.getBoundingClientRect();
        if (body) return { left: rect.left, right: rect.right,
            top: Math.max(rect.top, body.top), bottom: Math.min(rect.bottom, body.bottom),
            width: rect.width };
    }
    if (stepId !== 'archive-inspector') return rect;
    const table = main.querySelector('.archive-table-wrap')?.getBoundingClientRect();
    const inspector = main.querySelector('.archive-inspector')?.getBoundingClientRect();
    if (!table) return rect;
    const left = Math.max(rect.left, table.left);
    const right = Math.min(rect.right, table.right, inspector ? inspector.left - 12 : innerWidth - 8);
    return { left, top: Math.max(rect.top, table.top), right: Math.max(left, right),
        bottom: Math.min(rect.bottom, table.bottom), width: Math.max(0, right - left) };
}

function geneoTourNavigate(index, remember = true)
{
    if (geneoTourRuntime.transitioning) return;
    if (remember) geneoTourRuntime.history.push(geneoTourRuntime.index);
    geneoTourMoveTo(index);
}

function geneoTourFocusBoard(stepId)
{
    if (stepId !== 'geneograph-objects' && !stepId.startsWith('geneograph-sockets-')) return;
    const nodes = selectedGeneographDiagram()?.nodes || [];
    const node = id => nodes.find(item => item.id === id);
    const centerOf = item => ({ x: item.x + item.width / 2, y: item.y + item.height / 2 });
    let center = null;
    if (stepId === 'geneograph-objects' && node(geneoTourSeedTargets.panel))
        center = centerOf(node(geneoTourSeedTargets.panel));
    else if (stepId === 'geneograph-sockets-context')
    {
        const image = node(geneoTourSeedTargets.image);
        const note = node(geneoTourSeedTargets.note);
        if (image && note) center = {
            x: (Math.min(image.x, note.x) + Math.max(image.x + image.width, note.x + note.width)) / 2,
            y: (Math.min(image.y, note.y) + Math.max(image.y + image.height, note.y + note.height)) / 2
        };
    }
    else if (node(geneoTourSeedTargets.silver))
        center = centerOf(node(geneoTourSeedTargets.silver));
    if (!center) return;
    if (stepId.startsWith('geneograph-sockets-'))
        geneoTourRuntime.geneoSocketsOrigin ||= geneoCurrentViewportCenter();
    const zoom = stepId === 'geneograph-sockets-context' && innerWidth <= BREAKPOINTS.narrow ? 33 : 78;
    setGeneographZoom(zoom, { center });
    restoreGeneographViewportCenter(center);
    geneoTourSyncCanvasMarkers();
}

function geneoTourAlignSocketFocus(stepId, target)
{
    const viewport = main.querySelector('.geneo-canvas-viewport')?.getBoundingClientRect();
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const secondary = document.querySelector(geneoTourSecondarySelectors[stepId]);
    const tertiarySelector = geneoTourTertiarySelectors[stepId];
    const tertiary = tertiarySelector ? document.querySelector(tertiarySelector) : null;
    if (!viewport || !wrap || !target || !secondary || (tertiarySelector && !tertiary)) return;
    const bounds = [target, secondary, tertiary].filter(Boolean).map(item => item.getBoundingClientRect());
    const left = Math.min(...bounds.map(rect => rect.left));
    const right = Math.max(...bounds.map(rect => rect.right));
    const top = Math.min(...bounds.map(rect => rect.top));
    const bottom = Math.max(...bounds.map(rect => rect.bottom));
    const desiredLeft = ['geneograph-sockets-intro', 'geneograph-sockets-children'].includes(stepId) && innerWidth > BREAKPOINTS.narrow
        ? viewport.left + 380 : viewport.left + 16;
    const desiredRight = viewport.right - 16;
    let horizontal = 0;
    if (left < desiredLeft) horizontal = left - desiredLeft;
    else if (right > desiredRight) horizontal = right - desiredRight;
    const vertical = top < viewport.top + 12 ? top - viewport.top - 12
        : bottom > viewport.bottom - 12 ? bottom - viewport.bottom + 12 : 0;
    if (!horizontal && !vertical) return;
    if (!geneoTourRuntime.geneoSocketsOrigin)
        geneoTourRuntime.geneoSocketsOrigin = geneoCurrentViewportCenter();
    wrap.scrollLeft += horizontal;
    wrap.scrollTop += vertical;
}

async function geneoTourMoveTo(index)
{
    if (!geneoTourRuntime.active || geneoTourRuntime.transitioning) return;
    geneoTourRuntime.transitioning = true;
    const token = ++geneoTourRuntime.token;
    const leavingPeople = geneoTourSteps[geneoTourRuntime.index]?.module === 'People'
        && geneoTourSteps[index]?.module !== 'People';
    const leavingAlbums = geneoTourSteps[geneoTourRuntime.index]?.module === 'Albums'
        && geneoTourSteps[index]?.module !== 'Albums';
    const leavingArchive = geneoTourSteps[geneoTourRuntime.index]?.module === 'Archive'
        && geneoTourSteps[index]?.module !== 'Archive';
    const leavingNotes = geneoTourSteps[geneoTourRuntime.index]?.module === 'Notes'
        && geneoTourSteps[index]?.module !== 'Notes';
    const leavingPlaces = geneoTourSteps[geneoTourRuntime.index]?.module === 'Places'
        && geneoTourSteps[index]?.module !== 'Places';
    geneoTourDestroyOverlay({ keepInert: true });
    geneoTourClosePreview();
    if (leavingPeople) geneoTourRestorePeopleState();
    if (leavingAlbums) geneoTourRestoreAlbumsState();
    if (leavingArchive) geneoTourRestoreArchiveState();
    if (leavingNotes) geneoTourRestoreNotesState({ renderNow: false });
    if (leavingPlaces) geneoTourRestorePlacesState({ renderNow: index >= geneoTourSteps.length });
    const keepSocketViewport = geneoTourSteps[geneoTourRuntime.index]?.id.startsWith('geneograph-sockets-')
        && geneoTourSteps[index]?.id.startsWith('geneograph-sockets-');
    geneoTourClearTreeReveal({ keepSocketViewport });
    geneoTourRuntime.index = index;
    geneoTourRuntime.fallback = false;
    geneoTourRuntime.optionalFallback = false;
    geneoTourRuntime.mobileScrollAdjusted = false;
    if (index < 0 || index >= geneoTourSteps.length)
    {
        geneoTourRenderOverlay();
        geneoTourRuntime.transitioning = false;
        return;
    }
    try
    {
        geneoTourPrepare(index);
        if (geneoTourSteps[index].id === 'tree-add-relative')
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (geneoTourSteps[index].id === 'places-add-map')
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        geneoTourOpenModuleMenu(geneoTourSteps[index]);
        geneoTourOpenPreview(geneoTourSteps[index]);
    }
    catch (error)
    {
        console.warn(`GeneoGraph tour could not prepare ${geneoTourSteps[index].id}:`, error);
    }
    if (geneoTourStepCentered(geneoTourSteps[index]))
    {
        geneoTourRenderOverlay();
        geneoTourRuntime.transitioning = false;
        return;
    }
    const optionalTarget = geneoTourOptionalTargets.has(geneoTourSteps[index].id);
    const mountedTarget = optionalTarget ? geneoTourTarget(index) : null;
    if (optionalTarget && (!mountedTarget?.isConnected || !mountedTarget.getBoundingClientRect().width))
    {
        geneoTourRuntime.fallback = true;
        geneoTourRuntime.optionalFallback = true;
        geneoTourRenderOverlay();
        geneoTourRuntime.transitioning = false;
        return;
    }
    const target = await geneoTourWaitForTarget(index, token);
    if (token !== geneoTourRuntime.token || !geneoTourRuntime.active) return;
    if (!target)
    {
        geneoTourRuntime.fallback = true;
        console.warn(`GeneoGraph tour target unavailable: ${geneoTourSteps[index].id}`);
    }
    else
    {
        geneoTourFocusBoard(geneoTourSteps[index].id);
        if (geneoTourSteps[index].id === 'tree-person-card')
        {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            centerTreeOnPerson('wf-silver');
        }
        else if (geneoTourSteps[index].id === 'tree-focus-switch')
        {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            centerTreeOnPerson('wf-luna');
        }
        else if (geneoTourSteps[index].id === 'tree-sections-overview')
        {
            const inspector = main.querySelector('.tree-inspector');
            if (inspector)
                inspector.scrollTop += target.getBoundingClientRect().top
                    - inspector.getBoundingClientRect().top - 8;
        }
        else if (geneoTourSteps[index].id === 'tree-to-people')
            main.querySelector('.tree-inspector')?.scrollTo(0, 0);
        else if (geneoTourSteps[index].id === 'people-profile-card'
            || geneoTourSteps[index].id === 'people-connected')
        {
            const rect = target.getBoundingClientRect();
            geneoTourScrollTarget(target, rect.top - Math.max(80, innerHeight * .16), true, true);
        }
        else if (geneoTourSteps[index].id === 'albums-summary')
            main.querySelector('.albums-detail')?.scrollTo(0, 0);
        else if (['albums-connections', 'albums-add-to-album-action'].includes(geneoTourSteps[index].id))
        {
            const inspector = main.querySelector('.albums-detail');
            const section = target.closest('.panel-section');
            if (inspector && section)
            {
                const toolbarBottom = inspector.querySelector('.albums-detail-toolbar')?.getBoundingClientRect().bottom
                    || inspector.getBoundingClientRect().top;
                inspector.scrollTop += section.getBoundingClientRect().top - toolbarBottom - 20;
            }
        }
        else if (geneoTourSteps[index].id === 'places-list')
            window.scrollTo(0, 0);
        else if (geneoTourSteps[index].id === 'notes-list-example')
            target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        else if (['notes-editor-overview', 'notes-rich-text'].includes(geneoTourSteps[index].id))
        {
            main.querySelector('.notes-right-pane')?.scrollTo(0, 0);
            if (innerWidth <= BREAKPOINTS.laptop) document.scrollingElement?.scrollTo(0, 0);
        }
        else if (geneoTourSteps[index].id === 'archive-file-actions')
            target.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
        else if (geneoTourSteps[index].id === 'archive-inspector')
            main.querySelector('.archive-inspector-scroll')?.scrollTo(0, 0);
        else if (geneoTourSteps[index].id === 'geneograph-layers')
        {
            const search = sidebar.querySelector('#geneoLayerSearch');
            if (search)
                sidebar.scrollTop += search.getBoundingClientRect().top
                    - sidebar.getBoundingClientRect().top - 88;
        }
        else if (['geneograph-sockets-intro', 'geneograph-sockets-partners', 'geneograph-sockets-children'].includes(geneoTourSteps[index].id))
            geneoTourAlignSocketFocus(geneoTourSteps[index].id, target);
        else if (geneoTourSteps[index].id === 'geneograph-sockets-context')
        {
            const nodes = selectedGeneographDiagram()?.nodes || [];
            const image = nodes.find(node => node.id === geneoTourSeedTargets.image);
            const note = nodes.find(node => node.id === geneoTourSeedTargets.note);
            if (image && note)
            {
                geneoTourRuntime.geneoSocketsOrigin ||= geneoCurrentViewportCenter();
                restoreGeneographViewportCenter({
                    x: (Math.min(image.x, note.x) + Math.max(image.x + image.width, note.x + note.width)) / 2,
                    y: (Math.min(image.y, note.y) + Math.max(image.y + image.height, note.y + note.height)) / 2
                });
            }
        }
        else if (geneoTourSteps[index].id === 'geneograph-objects' || !target.getBoundingClientRect().width)
            target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        else if (document.body.classList.contains('geneo-tour-geneo-toolbar'))
            target.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
        else if (target.getBoundingClientRect().top < 60 || target.getBoundingClientRect().bottom > innerHeight - 40)
        {
            target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        }
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    if (token !== geneoTourRuntime.token || !geneoTourRuntime.active) return;
    if (target && ['notes-sections', 'notes-checklist', 'notes-add-actions'].includes(geneoTourSteps[index].id))
    {
        geneoTourAlignNotesTarget(target);
        await new Promise(resolve => requestAnimationFrame(resolve));
    }
    if (token !== geneoTourRuntime.token || !geneoTourRuntime.active) return;
    geneoTourApplySockets(geneoTourSteps[index]);
    geneoTourRenderOverlay(target?.isConnected ? target : geneoTourTarget(index));
    geneoTourRuntime.transitioning = false;
}

function geneoProductTourOnRender()
{
    if (!geneoTourRuntime.active || geneoTourRuntime.transitioning) return;
    const step = geneoTourSteps[geneoTourRuntime.index];
    geneoTourApplySockets(step);
    const expectedModule = step?.module || (geneoTourRuntime.index < 0 ? 'Projects' : 'Geneograph');
    if (expectedModule && state.activeModule !== expectedModule)
    {
        geneoTourClose({ restore: false });
        return;
    }
    queueMicrotask(geneoTourRefreshCopy);
}
