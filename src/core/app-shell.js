let mobileSurface = null;
let mobileSurfaceReturnFocus = null;
let mobileBodyOverflow = '';
let mobileDetailModule = null;
let mobileDetailsCloseButton = null;

function appShellModuleLabel(moduleName)
{
    const map = {
        Projects: 'common:modules.projects',
        'Family Tree': 'common:modules.familyTree',
        People: 'common:modules.people',
        Geneograph: 'common:modules.geneograph',
        Albums: 'common:modules.albums',
        Archive: 'common:modules.archive',
        Notes: 'common:modules.notes',
        Places: 'common:modules.places'
    };
    return Object.hasOwn(map, moduleName) ? i18nT(map[moduleName]) : String(moduleName || '');
}

// One line that tells similar modules apart, shown as the tab's tooltip (#907).
function appShellModuleHint(moduleName)
{
    const map = {
        'Family Tree': 'common:moduleHints.familyTree',
        People: 'common:moduleHints.people',
        Geneograph: 'common:moduleHints.geneograph',
        Albums: 'common:moduleHints.albums',
        Archive: 'common:moduleHints.archive',
        Notes: 'common:moduleHints.notes',
        Places: 'common:moduleHints.places'
    };
    return Object.hasOwn(map, moduleName) ? i18nT(map[moduleName]) : '';
}

function mountPlacesMobileDetailsClose()
{
    // Phones keep the close button in its bottom bar.
    if (mobileSurface !== 'details' || innerWidth <= BREAKPOINTS.narrow || innerWidth > BREAKPOINTS.tablet)
    {
        return;
    }
    const toolbar = state.activeModule === 'Places'
        ? main.querySelector('.places-inspector-toolbar')
        : state.activeModule === 'People' && state.peopleSide === 'review'
            ? main.querySelector('.app-review-inspector-toolbar')
            : null;
    if (toolbar && mobileDetailsCloseButton)
    {
        toolbar.appendChild(mobileDetailsCloseButton);
    }
}

function mobileDetailTarget()
{
    if (state.activeModule === 'People' && state.peopleSide === 'review')
        return main.querySelector('.app-review-inspector:not(.collapsed)');
    const selectors = {
        'Family Tree': '.tree-inspector',
        People: '.people-person-sidebar',
        Albums: '.albums-detail:not(.collapsed)',
        Archive: '.archive-inspector',
        Places: '.places-inspector',
        Geneograph: '.geneo-inspector:not(.collapsed)'
    };
    return main.querySelector(selectors[state.activeModule] || '.no-mobile-detail');
}

function expandMobileDetailTarget()
{
    if (state.activeModule === 'People' && state.peopleSide === 'review')
    {
        if (state.peopleReviewInspectorCollapsed)
        {
            state.peopleReviewInspectorCollapsed = false;
            renderPeople();
        }
        return;
    }
    if (state.activeModule === 'Family Tree' && state.treeInspectorCollapsed)
    {
        state.treeInspectorCollapsed = false;
        renderFamilyTreePreserveScroll();
    }
    else if (state.activeModule === 'People' && state.peoplePreviewCollapsed)
    {
        state.peoplePreviewCollapsed = false;
        renderPeople();
    }
    else if (state.activeModule === 'Albums' && state.albumsDetailCollapsed)
    {
        state.albumsDetailCollapsed = false;
        renderAlbumsPreserveViewport();
    }
    else if (state.activeModule === 'Archive' && state.archiveInspectorCollapsed)
    {
        state.archiveInspectorCollapsed = false;
        renderArchive();
    }
    else if (state.activeModule === 'Places' && state.placesInspectorCollapsed)
    {
        state.placesInspectorCollapsed = false;
        renderPlaces();
    }
}

function closeMobileSurface(restoreFocus = true)
{
    if (!mobileSurface) return;
    const wasSections = mobileSurface === 'sections';
    mobileSurface = null;
    document.querySelector('#mobileSurfaceBackdrop')?.remove();
    document.querySelector('#mobileModuleDrawer')?.remove();
    document.querySelector('#mobileSectionsHeader')?.remove();
    mobileDetailsCloseButton?.remove();
    mobileDetailsCloseButton = null;
    document.body.classList.remove('mobile-surface-open', 'mobile-sections-open', 'mobile-details-open', 'mobile-person-details-open');
    mobileDetailModule = null;
    topbar.querySelectorAll('[data-mobile-menu], [data-mobile-sections], [data-mobile-details]')
        .forEach(button => button.setAttribute('aria-expanded', 'false'));
    document.body.style.overflow = mobileBodyOverflow;
    if (wasSections)
    {
        sidebar.removeAttribute('role');
        sidebar.removeAttribute('aria-modal');
        sidebar.removeAttribute('aria-label');
    }
    document.removeEventListener('keydown', handleMobileSurfaceKeydown, true);
    if (restoreFocus && mobileSurfaceReturnFocus?.isConnected)
        mobileSurfaceReturnFocus.focus({ preventScroll: true });
    mobileSurfaceReturnFocus = null;
}

function handleMobileSurfaceKeydown(event)
{
    if (!mobileSurface) return;
    if (modalBackdrop.classList.contains('open')) return;
    if (event.key === 'Escape')
    {
        const itemFilter = document.querySelector('[data-geneo-item-filter-menu]:not([hidden])');
        if (itemFilter)
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            state.geneoItemFilterOpen = false;
            itemFilter.hidden = true;
            const trigger = document.querySelector('[data-geneo-item-filter-trigger]');
            trigger?.setAttribute('aria-expanded', 'false');
            trigger?.focus({ preventScroll: true });
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (document.querySelector('.mobile-choice-sheet'))
        {
            const anchor = menuLifecycleAnchor;
            closeMenu();
            if (anchor?.isConnected) anchor.focus();
            return;
        }
        if (['Albums', 'Places'].includes(state.activeModule) && document.getElementById('projectMenu'))
        {
            closeMenu();
            return;
        }
        if (mobileSurface === 'details' && ['Family Tree', 'People', 'Albums'].includes(state.activeModule)
            && (document.getElementById('projectMenu') || document.getElementById('relativePopover')))
        {
            closeMenu();
            return;
        }
        closeMobileSurface();
        return;
    }
    if (event.key !== 'Tab') return;
    if (document.querySelector('.mobile-choice-sheet')) return;
    if (modalBackdrop.classList.contains('open')) return;
    const surface = mobileSurface === 'sections' ? sidebar : mobileSurface === 'details' ? mobileDetailTarget() : document.querySelector('#mobileModuleDrawer');
    if (!surface) return;
    const focusable = [...surface.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')]
        .filter(item => item.getClientRects().length);
    if (mobileSurface === 'details') focusable.unshift(document.querySelector('#mobileDetailsClose'));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first)
    {
        event.preventDefault(); last.focus();
    }
    else if (!event.shiftKey && document.activeElement === last)
    {
        event.preventDefault(); first.focus();
    }
}

function openMobileSurface(kind)
{
    if (window.innerWidth > (kind === 'details' ? BREAKPOINTS.laptop : BREAKPOINTS.tablet)) return;
    if (kind === 'details') expandMobileDetailTarget();
    if (mobileSurface === kind)
    {
        closeMobileSurface();
        return;
    }
    closeMobileSurface(false);
    mobileSurface = kind;
    mobileSurfaceReturnFocus = document.activeElement;
    if (mobileSurfaceReturnFocus !== document.body) mobileSurfaceReturnFocus?.setAttribute('aria-expanded', 'true');
    mobileBodyOverflow = document.body.style.overflow;
    document.body.classList.add('mobile-surface-open');
    document.body.style.overflow = 'hidden';

    const backdrop = document.createElement('div');
    backdrop.id = 'mobileSurfaceBackdrop';
    backdrop.className = 'mobile-surface-backdrop';
    bindIntentionalBackdropDismiss(backdrop, () => closeMobileSurface());
    document.body.appendChild(backdrop);

    if (kind === 'details')
    {
        if (!mobileDetailTarget())
        {
            closeMobileSurface();
            return;
        }
        mobileDetailModule = state.activeModule;
        document.body.classList.add('mobile-details-open');
        if (['Family Tree', 'People'].includes(state.activeModule)) document.body.classList.add('mobile-person-details-open');
        const close = document.createElement('button');
        close.id = 'mobileDetailsClose';
        close.type = 'button';
        close.setAttribute('aria-label', i18nT('common:modules.closeDetails'));
        close.innerHTML = `${icon.close}<span>${escapeHtml(i18nT('common:actions.close'))}</span>`;
        close.addEventListener('click', () => closeMobileSurface());
        mobileDetailsCloseButton = close;
        document.body.appendChild(close);
        mountPlacesMobileDetailsClose();
        close.focus();
    }
    else if (kind === 'sections')
    {
        document.body.classList.add('mobile-sections-open');
        sidebar.setAttribute('role', 'dialog');
        sidebar.setAttribute('aria-modal', 'true');
        const moduleName = appShellModuleLabel(state.activeModule);
        sidebar.setAttribute('aria-label', `${moduleName} ${i18nT('common:modules.navigation')}`);
        sidebar.insertAdjacentHTML('afterbegin', `<div class="mobile-drawer-heading" id="mobileSectionsHeader"><strong>${escapeHtml(moduleName)}</strong><button type="button" data-mobile-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>`);
        sidebar.querySelector('[data-mobile-close]')?.addEventListener('click', () => closeMobileSurface());
        sidebar.querySelector('[data-mobile-close]')?.focus();
    }
    else
    {
        const drawer = document.createElement('div');
        drawer.id = 'mobileModuleDrawer';
        drawer.className = 'mobile-module-drawer';
        drawer.setAttribute('role', 'dialog');
        drawer.setAttribute('aria-modal', 'true');
        drawer.setAttribute('aria-label', i18nT('common:modules.menu'));
        // On a phone, an open project's menu offers its settings instead of new projects.
        const projectActions = state.projectOpen && window.innerWidth <= BREAKPOINTS.narrow;
        const icons = { 'Family Tree': icon.tree, People: icon.people, Geneograph: icon.whiteboard, Albums: icon.image, Archive: icon.archive, Notes: icon.note, Places: icon.mapPin };
        drawer.innerHTML = `<div class="mobile-drawer-heading"><strong>${escapeHtml(i18nT('common:modules.menu'))}</strong><button type="button" data-mobile-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
            <nav aria-label="${escapeHtml(i18nT('common:modules.modules'))}">
                <button type="button" data-mobile-destination="library" ${!state.projectOpen ? 'aria-current="page"' : ''}>${icon.home}<span>${escapeHtml(i18nT('common:modules.allProjects'))}</span></button>
                ${state.projectOpen ? `<button type="button" data-mobile-destination="overview" ${state.activeModule === 'Projects' ? 'aria-current="page"' : ''}>${icon.grid}<span>${escapeHtml(i18nT('common:modules.projectOverview'))}</span></button>
                    ${modules.map(module => `<button type="button" data-mobile-destination="${escapeHtml(module)}" ${state.activeModule === module ? 'aria-current="page"' : ''}>${icons[module] || icon.grid}<span>${escapeHtml(appShellModuleLabel(module))}</span></button>`).join('')}` : ''}
            </nav>
            <div class="mobile-drawer-actions" role="group" aria-label="${escapeHtml(i18nT('common:modules.moreActions'))}">
                ${projectActions
                    ? `<button type="button" data-mobile-action="project-settings">${icon.settings}<span>${escapeHtml(i18nT('projects:sidebar.settings'))}</span></button>`
                    : `<button type="button" data-mobile-action="create">${icon.plus}<span>${escapeHtml(i18nT('projects:library.createTree'))}</span></button>
                <button type="button" data-mobile-action="import">${icon.import}<span>${escapeHtml(i18nT('projects:library.importGedcom'))}</span></button>`}
                ${state.projectOpen ? `<button type="button" data-mobile-action="notifications">${icon.bell}<span>${escapeHtml(i18nT('common:topbar.notifications'))}</span>${state.unreadNotifications
                    ? `<span class="nav-count">${escapeHtml(i18nT('common:notificationsPopover.unreadCount', { count: state.unreadNotifications }))}</span>` : ''}</button>` : ''}
                <button type="button" data-mobile-action="help">${icon.help}<span>${escapeHtml(i18nT('common:topbar.help'))}</span></button>
            </div>`;
        document.body.appendChild(drawer);
        drawer.querySelectorAll('[data-mobile-action]').forEach(button => button.addEventListener('click', event =>
        {
            event.stopPropagation();
            const action = button.dataset.mobileAction;
            closeMobileSurface();
            if (action === 'create') runAfterWorkspaceLeaveGuard(openCreateModal);
            else if (action === 'import') runAfterWorkspaceLeaveGuard(openImportModal);
            else if (action === 'project-settings') runAfterWorkspaceLeaveGuard(() =>
            {
                activateProject(currentProjectId(), { moduleName: 'Projects', renderNow: false });
                state.openSide = 'settings';
                render();
            });
            else openTopbarPopover(action, topbar.querySelector('[data-mobile-menu]'));
        }));
        drawer.querySelector('[data-mobile-close]').addEventListener('click', () => closeMobileSurface());
        drawer.querySelectorAll('[data-mobile-destination]').forEach(button => button.addEventListener('click', () =>
        {
            const destination = button.dataset.mobileDestination;
            closeMobileSurface(false);
            const focusDestination = () => requestAnimationFrame(() =>
            {
                main.tabIndex = -1;
                main.focus({ preventScroll: true });
            });
            if (destination === 'library')
            {
                if (state.activeModule === 'Family Tree') captureTreeCanvasScroll(currentProjectId());
                if (state.activeModule === 'Geneograph' && state.geneoView === 'board') captureGeneographViewport();
                runAfterWorkspaceLeaveGuard(() =>
                {
                    state.projectOpen = false;
                    state.currentProjectId = null;
                    state.activeModule = 'Projects';
                    render();
                    focusDestination();
                });
            }
            else if (destination === state.activeModule && returnActiveModuleToList()) focusDestination();
            else
            {
                const moduleName = destination === 'overview' ? 'Projects' : destination;
                runAfterWorkspaceLeaveGuard(() =>
                {
                    navigateToProjectModuleCommit(currentProjectId(), moduleName);
                    focusDestination();
                });
            }
        }));
        drawer.querySelector('[data-mobile-close]').focus();
    }
    document.addEventListener('keydown', handleMobileSurfaceKeydown, true);
}

window.addEventListener('resize', () =>
{
    if (window.innerWidth > (mobileSurface === 'details' ? BREAKPOINTS.laptop : BREAKPOINTS.tablet)) closeMobileSurface(false);
});

sidebar.addEventListener('click', event =>
{
    if (mobileSurface !== 'sections') return;
    const button = event.target.closest('button');
    if (!button || (state.activeModule === 'Albums' && button.closest('[data-album-menu]'))
        || (state.activeModule === 'Places' && button.matches('[data-place-menu], [data-place-saved-filter-menu], #placesSavedFilterPlus'))
        || button.matches('[data-geneo-item-filter-clear], [data-geneo-toggle-connection-visible], [data-geneo-toggle-visible], [data-geneo-toggle-lock]')
        || (button.hasAttribute('aria-expanded') && !button.hasAttribute('aria-haspopup'))) return;
    requestAnimationFrame(() =>
    {
        if (mobileSurface === 'sections' && !modalBackdrop.classList.contains('open'))
            closeMobileSurface(false);
    });
}, true);

main.addEventListener('click', event =>
{
    if (event.target.closest('[data-mobile-open-details]'))
    {
        event.preventDefault();
        event.stopPropagation();
        openMobileSurface('details');
        return;
    }
    if (mobileSurface !== 'details' || ['Family Tree', 'People', 'Albums', 'Places'].includes(state.activeModule) || !mobileDetailTarget()?.contains(event.target)
        || !event.target.closest('button[aria-haspopup]')) return;
    requestAnimationFrame(() =>
    {
        if (mobileSurface === 'details' && !modalBackdrop.classList.contains('open'))
            closeMobileSurface(false);
    });
}, true);

const appNavigation = { current: null, back: [], forward: [], intent: null, activeTarget: null, restoring: false };

function appNavigationSnapshot()
{
    if (!state.projectOpen) return { projectId: null, module: 'Projects' };
    const location = { projectId: state.currentProjectId, module: state.activeModule };
    if (location.module === 'Projects') location.view = state.openSide;
    if (location.module === 'Family Tree')
    {
        location.focusPersonId = treeProjectViewState().focusPersonId;
        location.personId = state.selectedPersonId || location.focusPersonId;
        location.treeZoom = state.treeZoom;
        location.treeScroll = getTreeCanvasScroll() || treeProjectViewState().canvasScroll;
    }
    if (location.module === 'People')
    {
        location.view = state.peopleView;
        location.side = state.peopleSide;
        if (location.view === 'profile') location.personId = state.selectedPeopleId;
    }
    if (location.module === 'Geneograph')
    {
        location.view = state.geneoView;
        if (location.view === 'board') location.boardId = state.selectedGeneoBoardId;
    }
    if (location.module === 'Albums')
    {
        location.view = state.albumsView;
        if (location.view === 'album') location.albumId = state.activeAlbumId;
        const target = appNavigation.intent?.target || appNavigation.activeTarget;
        if (target?.type === 'photo' && target.id === state.selectedPhotoId) location.photoId = target.id;
    }
    if (location.module === 'Archive')
    {
        location.archive = archiveCurrentLocationSnapshot();
        location.archiveView = state.archiveView;
        if (state.archiveView === 'sources') location.sourceId = state.archiveSelectedSourceId;
    }
    if (location.module === 'Notes')
    {
        location.view = state.notesView;
        location.collectionId = state.notesActiveCollectionId;
        if (state.selectedNoteId && !state.notesRightCollapsed) location.noteId = state.selectedNoteId;
    }
    if (location.module === 'Places')
    {
        location.view = state.placesView;
        const target = appNavigation.intent?.target || appNavigation.activeTarget;
        if (target?.type === 'place' && target.id === state.selectedPlaceId) location.placeId = target.id;
        location.places = placesNavigationContext(appNavigation.current?.places);
    }
    return location;
}

function appNavigationKey(location)
{
    if (!location) return '';
    const { archive, treeZoom, treeScroll, places, pageScroll, ...rest } = location;
    return JSON.stringify(archive ? { ...rest, archive: [archive.view, archive.folderId, archive.selectedFileId] } : rest);
}

// Where the rendered page is scrolled: the window on narrow screens, and the
// scrolling panels inside the page otherwise. Tree and board keep their own view.
function appNavigationPageScroll(moduleName)
{
    const panels = [];
    if (!['Family Tree', 'Geneograph'].includes(moduleName))
    {
        for (const element of [main, ...main.querySelectorAll('*')])
        {
            if (!element.scrollTop) continue;
            const selector = element === main ? '' : `${element.localName}${element.classList[0] ? `.${CSS.escape(element.classList[0])}` : ''}`;
            panels.push({ selector, index: selector ? [...main.querySelectorAll(selector)].indexOf(element) : 0, top: element.scrollTop });
        }
    }
    return { window: window.scrollY, panels };
}

function appNavigationRestorePageScroll(pageScroll)
{
    if (!pageScroll) return;
    for (const { selector, index, top } of pageScroll.panels)
    {
        const element = selector ? main.querySelectorAll(selector)[index] : main;
        if (element) element.scrollTop = top;
    }
    window.scrollTo({ top: pageScroll.window, left: 0, behavior: 'instant' });
}

function appNavigationMarkIntent(target = null)
{
    if (appNavigation.current && state.projectOpen) appNavigation.current = appNavigationSnapshot();
    appNavigation.activeTarget = null;
    appNavigation.intent = { target };
}

function appNavigationObserve()
{
    const previous = appNavigation.current;
    // Leaving Places: refresh the departing entry while its page is still rendered.
    if (previous?.module === 'Places' && state.activeModule !== 'Places' && !appNavigation.restoring
        && state.projectOpen && previous.projectId === state.currentProjectId)
        previous.places = placesNavigationContext(previous.places);
    const next = appNavigationSnapshot();
    if (previous && previous.projectId !== next.projectId)
    {
        appNavigation.back = [];
        appNavigation.forward = [];
        appNavigation.activeTarget = null;
        appNavigation.current = next;
    }
    else if (!previous) appNavigation.current = next;
    else if (appNavigationKey(previous) !== appNavigationKey(next))
    {
        if (!appNavigation.restoring && (appNavigation.intent || previous.module !== next.module))
        {
            // The departing page is still rendered here.
            previous.pageScroll = appNavigationPageScroll(previous.module);
            appNavigation.back.push(previous);
            if (appNavigation.back.length > 50) appNavigation.back.shift();
            appNavigation.forward = [];
        }
        appNavigation.current = next;
    }
    else appNavigation.current = next;
    if (!appNavigation.restoring && (previous?.module !== next.module || previous?.view !== next.view)) appNavigation.activeTarget = null;
    if (appNavigation.intent?.target) appNavigation.activeTarget = appNavigation.intent.target;
    appNavigation.intent = null;
    appNavigationUpdateControls();
}

function appNavigationValid(location)
{
    if (!state.projectOpen || location.projectId !== state.currentProjectId || !validProjectById(location.projectId)) return false;
    const projectId = location.projectId;
    if (location.personId && !getPeople(projectId).some(person => person.id === location.personId && !person.deleted)) return false;
    if (location.focusPersonId && !getPeople(projectId).some(person => person.id === location.focusPersonId && !person.deleted)) return false;
    if (location.boardId && !getGeneographBoard(location.boardId, { projectId })) return false;
    if (location.albumId && !(sampleData.albums || []).some(album => album.id === location.albumId && album.projectId === projectId)) return false;
    if (location.photoId && !getPhoto(location.photoId, { projectId })) return false;
    if (location.noteId && !getNote(location.noteId, { projectId }) && !notesBiographyById(location.noteId, projectId)) return false;
    if (location.placeId && !(sampleData.places || []).some(place => place.id === location.placeId && place.projectId === projectId)) return false;
    if (location.archive?.folderId && !archiveFolderById(location.archive.folderId, projectId)) return false;
    if (location.archive?.selectedFileId && !archiveFileById(location.archive.selectedFileId, projectId)) return false;
    if (location.sourceId && !archiveSourceById(location.sourceId, projectId)) return false;
    return true;
}

function appNavigationDestination(direction)
{
    return appNavigation[direction].slice().reverse().find(appNavigationValid) || null;
}

function appNavigationLabel(location)
{
    if (!location) return '';
    // Record names come from their display owners (sample text follows the language).
    const record = (id, find, display) => { const value = id ? find() : null; return value ? display(value) : ''; };
    const details = [
        record(location.personId, () => getPerson(location.personId), person => peopleDisplayPersonName(person)),
        record(location.boardId, () => getGeneographBoard(location.boardId, { projectId: location.projectId }), geneoBoardDisplayTitle),
        record(location.albumId, () => (sampleData.albums || []).find(album => album.id === location.albumId), album => albumDisplayField(album, 'name')),
        record(location.photoId, () => getPhoto(location.photoId, { projectId: location.projectId }), photoDisplayTitle),
        record(location.noteId, () => getNote(location.noteId, { projectId: location.projectId }) || notesBiographyById(location.noteId, location.projectId), notesEntryTitle),
        record(location.placeId || location.places?.selectedPlaceId, () => (sampleData.places || [])
            .find(place => place.id === (location.placeId || location.places.selectedPlaceId) && place.projectId === location.projectId), placeLocalizedDisplayText),
        record(location.archive?.selectedFileId, () => archiveFileById(location.archive.selectedFileId, location.projectId), file => archiveFileDisplayField(file, 'name')),
        record(location.sourceId, () => archiveSourceById(location.sourceId, location.projectId), archiveSourceDisplayTitle)
    ];
    const view = location.module === 'People' && location.view === 'profile' ? i18nT('common:nav.profile')
        : location.module === 'People' && location.side === 'review' ? i18nT('common:nav.reviewCenter')
        : location.module === 'People' && location.side === 'relationships' ? i18nT('common:nav.relationships')
        : location.module === 'Geneograph' && location.view === 'board' ? i18nT('common:nav.board')
        : location.module === 'Archive' && location.archiveView === 'sources' ? i18nT('common:nav.sources')
        : location.module === 'Albums' && location.view === 'album' ? i18nT('common:nav.album') : '';
    return [appShellModuleLabel(location.module), view, ...details].filter(Boolean).join(': ');
}

function appNavigationUpdateControls()
{
    for (const direction of ['back', 'forward'])
    {
        const button = topbar.querySelector(`[data-app-navigation="${direction}"]`);
        if (!button) continue;
        const target = appNavigationDestination(direction);
        button.disabled = !target;
        button.title = target
            ? i18nT(direction === 'back' ? 'common:nav.backTo' : 'common:nav.forwardTo', { target: appNavigationLabel(target) })
            : i18nT(direction === 'back' ? 'common:nav.noPreviousDestination' : 'common:nav.noNextDestination');
        button.setAttribute('aria-label', button.title);
    }
}

function appNavigationRestore(location)
{
    if (!appNavigationValid(location)) return;
    activateProject(location.projectId, { moduleName: location.module, renderNow: false });
    if (location.module === 'Projects') state.openSide = location.view || 'overview';
    if (location.module === 'Family Tree' && location.personId)
    {
        treeProjectViewState(location.projectId).focusPersonId = location.focusPersonId || location.personId;
        state.selectedPersonId = location.personId;
        state.treeZoom = location.treeZoom || state.treeZoom;
        state.treeCenterTargetId = location.treeScroll ? '' : location.personId;
        if (location.treeScroll) treeProjectViewState(location.projectId).canvasScroll = location.treeScroll;
    }
    if (location.module === 'People')
    {
        state.peopleView = location.view || 'directory';
        state.peopleSide = state.peopleView === 'profile'
            ? 'profile'
            : (['review', 'relationships'].includes(location.side) ? location.side : 'people');
        if (location.personId) { state.selectedPeopleId = location.personId; state.selectedPersonId = location.personId; }
    }
    if (location.module === 'Geneograph')
    {
        state.geneoView = location.view || 'home';
        if (location.boardId)
        {
            openGeneographBoard(location.boardId);
            return;
        }
    }
    if (location.module === 'Albums')
    {
        state.albumsView = location.view || 'all';
        state.activeAlbumId = location.albumId || null;
        if (location.photoId) state.selectedPhotoId = location.photoId;
        state.albumsDetailCollapsed = !location.photoId;
    }
    if (location.module === 'Archive' && location.archive)
    {
        archiveApplyLocationSnapshot(location.archive);
        if (location.archiveView === 'sources')
        {
            state.archiveView = 'sources';
            state.archiveSelectedSourceId = location.sourceId || null;
        }
    }
    if (location.module === 'Notes')
    {
        state.notesView = location.view || 'all';
        state.notesActiveCollectionId = location.collectionId || null;
        state.selectedNoteId = location.noteId || null;
        state.notesRightCollapsed = !location.noteId;
        state.notesMobilePane = location.noteId ? 'editor' : 'browser';
    }
    if (location.module === 'Places')
    {
        state.placesView = location.view || 'all';
        applyPlacesNavigationContext(location.places, location.projectId, location.placeId);
    }
    render();
    if (location.module === 'Places') restorePlacesNavigationScroll(location.places);
}

function appNavigationGo(direction)
{
    if (!state.projectOpen || modalBackdrop.classList.contains('open')) return;
    const target = appNavigationDestination(direction);
    if (!target) return;
    const commit = () =>
    {
        let entry;
        do { entry = appNavigation[direction].pop(); } while (entry && !appNavigationValid(entry));
        if (!entry) return;
        const other = direction === 'back' ? 'forward' : 'back';
        if (appNavigation.current?.module === 'Places' && state.activeModule === 'Places')
            appNavigation.current.places = placesNavigationContext(appNavigation.current.places);
        if (appNavigation.current)
        {
            appNavigation.current.pageScroll = appNavigationPageScroll(appNavigation.current.module);
            appNavigation[other].push(appNavigation.current);
        }
        appNavigation.restoring = true;
        try
        {
            appNavigation.activeTarget = entry.photoId ? { type: 'photo', id: entry.photoId }
                : entry.placeId ? { type: 'place', id: entry.placeId } : null;
            appNavigationRestore(entry);
            appNavigationRestorePageScroll(entry.pageScroll);
            appNavigation.current = entry;
        }
        finally { appNavigation.restoring = false; appNavigationUpdateControls(); }
    };
    runAfterWorkspaceLeaveGuard(commit);
}

document.addEventListener('keydown', event =>
{
    if (!state.projectOpen || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || !['ArrowLeft', 'ArrowRight'].includes(event.key)
        || event.target.closest('input, textarea, select, [contenteditable="true"]')
        || modalBackdrop.classList.contains('open')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    appNavigationGo(event.key === 'ArrowLeft' ? 'back' : 'forward');
}, true);

function render()
{
    if (!appPerf.enabled(state.activeModule)) return renderApplicationShell();
    return appPerf.run(state.activeModule, 'shellRender', renderApplicationShell);
}

// The window keeps its scroll across renders, so a new page would open part-way down.
let appShellPageKey = '';

// Redraws the open module after a person edit; the Family Tree keeps its camera.
function renderActiveModulePreservingView()
{
    if (state.activeModule === 'Family Tree') renderFamilyTreePreserveScroll();
    else render();
}

function resetWindowScrollOnPageChange()
{
    const key = !state.projectOpen ? 'library'
        : `${currentProjectId()}:${state.activeModule}:${state.activeModule === 'Projects' ? state.openSide || '' : ''}`;
    if (key !== appShellPageKey && appShellPageKey) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    appShellPageKey = key;
}

function renderApplicationShell()
{
    if (geneoPaintRuntime.popover) closeGeneoPaintPopover({ restoreFocus: false });
    appPerf.geneoGestureEnd?.('canceled');
    cancelSharedSearch();
    if (state.activeModule !== 'Geneograph' || state.geneoView !== 'board')
    {
        if (typeof exitGeneographFullscreen === 'function') exitGeneographFullscreen();
    }
    if (state.activeModule !== 'Geneograph') cancelGeneographZoomFrame();
    if (typeof pruneGedcomPlaceMatchingJobs === 'function') pruneGedcomPlaceMatchingJobs();
    setProjectReadModelActive(state.projectOpen ? currentProjectId() : null);
    if (state.projectOpen) invalidateLinkedPlaceDismissals([currentProjectId()]);
    if (state.activeModule !== 'Family Tree')
    {
        exitTreeFullscreen();
        disposeTreeElkLayout({ retainRecent: Boolean(state.projectOpen && currentProjectId()) });
        disposeTreeRenderer();
    }
    if (typeof archiveDiagnosticReset === 'function' && state.activeModule !== 'Archive' && archiveDiagnosticRoot) archiveDiagnosticReset();
    if (typeof archiveImageSyncLifecycle === 'function') archiveImageSyncLifecycle();
    appNavigationObserve();
    const usageProjectId = state.projectOpen ? currentProjectId() : null;
    trackUsageView(usageProjectId, state.activeModule, Boolean(usageProjectId) && isBuiltInSampleProject(usageProjectId));
    if (mobileSurface !== 'details' || mobileDetailModule !== state.activeModule)
        closeMobileSurface(false);
    geneoProductTourOnRender();
    closeMenu();
    resetWindowScrollOnPageChange();

    closeBiographyEditorOutside(state.activeModule);
    if (state.activeModule !== 'Notes')
    {
        clearNotesBulkSelection();
        destroyNotesRichTextEditor();
        releaseNotesList();
        discardUntouchedNewNote();
    }

    if (state.activeModule !== 'People' && state.peopleSelectedIds.length)
    {
        clearPeopleSelection();
    }
    if (state.activeModule !== 'Albums')
    {
        disconnectAlbumsGridResizeObserver();
        albumsPreviewRuntime.lifecycle();
    }
    if (state.activeModule !== 'Places')
    {
        destroyPlacesMap();
        if (placeEditorDraft) resetPlaceEditorDraft();
    }
    const albumsTrace = state.activeModule === 'Albums' ? appPerf.currentDetailed('Albums') : null;
    if (albumsTrace) appPerf.phase(albumsTrace, 'localization', applyLanguage);
    else applyLanguage();
    main.classList.remove('people-profile-main');
    if (albumsTrace) appPerf.phase(albumsTrace, 'domReplace', renderTopbar);
    else renderTopbar();
    if (mobileSurface === 'details') requestAnimationFrame(() =>
    {
        if (mobileSurface === 'details' && !mobileDetailTarget()) closeMobileSurface(false);
    });
    workspace.classList.toggle('no-sidebar', state.activeModule === 'Family Tree');
    if (state.activeModule === 'Family Tree')
    {
        renderFamilyTree();
        return;
    }
    if (state.activeModule === 'People')
    {
        renderPeople();
        return;
    }
    if (state.activeModule === 'Geneograph')
    {
        renderGeneograph();
        return;
    }
    if (state.activeModule === 'Albums')
    {
        if (albumsTrace) appPerf.phase(albumsTrace, 'renderSync', renderAlbums);
        else renderAlbums();
        return;
    }
    if (state.activeModule === 'Archive')
    {
        renderArchive();
        return;
    }
    if (state.activeModule === 'Notes')
    {
        renderNotes();
        return;
    }
    if (state.activeModule === 'Places')
    {
        renderPlaces();
        return;
    }
    // Publish is a placeholder that src/index.html does not load (see runtime-config.js).
    if (state.activeModule === 'Publish' && typeof renderPublish === 'function')
    {
        renderPublish();
        return;
    }
    if (state.projectOpen) renderOpenProject();
    else renderStartup();
}

// Explicit clear action only; ordinary typing never restores focus asynchronously.
function restoreSearchInputFocus(selector, selectionStart, selectionEnd)
{
    const input = document.querySelector(selector);
    if (!input) return;
    input.focus({ preventScroll: true });
    if (typeof input.setSelectionRange !== 'function') return;
    const valueLength = input.value.length;
    const start = Math.min(selectionStart ?? valueLength, valueLength);
    const end = Math.min(selectionEnd ?? start, valueLength);
    input.setSelectionRange(start, end);
}

// Shared view search: one pending refresh, scoped to the live input and view.
const sharedSearchBindings = new WeakMap();
let pendingSharedSearch = null;
let sharedSearchFrame = null;
let activeSharedSearch = null;

function sharedSearchScope()
{
    return [state.activeModule, state.currentProjectId, state.projectOpen, state.language];
}

function sharedSearchIsCurrent(update)
{
    return update.input.isConnected && update.root.contains(update.input)
        && main.contains(update.input) && main.querySelector(update.selector) === update.input
        && sharedSearchScope().every((value, index) => value === update.scope[index])
        && state[update.stateKey] === update.value && update.input.value === update.value;
}

function cancelSharedSearch()
{
    if (sharedSearchFrame !== null) cancelAnimationFrame(sharedSearchFrame);
    sharedSearchFrame = null;
    pendingSharedSearch = null;
}

function flushSharedSearch()
{
    const update = pendingSharedSearch;
    if (!update) return;
    if (!sharedSearchIsCurrent(update))
    {
        cancelSharedSearch();
        return;
    }
    // Do not replace the underlying view while a modal owns interaction.
    if (modalBackdrop.classList.contains('open')) return;
    cancelSharedSearch();
    activeSharedSearch = update;
    try
    {
        update.render();
    }
    finally
    {
        activeSharedSearch = null;
    }
}

function resumeSharedSearch()
{
    if (!pendingSharedSearch || sharedSearchFrame !== null) return;
    sharedSearchFrame = requestAnimationFrame(() =>
    {
        sharedSearchFrame = null;
        flushSharedSearch();
    });
}

function handleSearchInput(event, binding)
{
    const input = event.currentTarget;
    if (!input.isConnected || !binding.root.contains(input) || !main.contains(input)) return;
    // The native field owns the text and caret; accept its complete value immediately.
    state[binding.stateKey] = input.value;
    cancelSharedSearch();
    if (binding.composing || event.isComposing) return;
    pendingSharedSearch = { ...binding, input, value: input.value, scope: sharedSearchScope() };
    resumeSharedSearch();
}

function bindSearchInput(root, selector, stateKey, render)
{
    const input = root.querySelector(selector);
    if (!input) return;
    if (pendingSharedSearch && pendingSharedSearch.input !== input) cancelSharedSearch();
    let binding = sharedSearchBindings.get(input);
    if (binding)
    {
        Object.assign(binding, { root, selector, stateKey, render });
        return;
    }
    binding = { root, selector, stateKey, render, composing: false };
    sharedSearchBindings.set(input, binding);
    input.addEventListener('input', event => handleSearchInput(event, binding));
    input.addEventListener('compositionstart', () =>
    {
        binding.composing = true;
        if (pendingSharedSearch?.input === input) cancelSharedSearch();
    });
    input.addEventListener('compositionend', event =>
    {
        binding.composing = false;
        handleSearchInput(event, binding);
    });
    input.addEventListener('keydown', event =>
    {
        // Publish the latest result set before native keyboard navigation.
        if (!binding.composing && !event.isComposing && ['Tab', 'Enter'].includes(event.key)
            && pendingSharedSearch?.input === input) flushSharedSearch();
    });
}

// The consumer still produces its ordinary complete markup. During its search
// refresh, keep the input and passive ancestor path connected, replacing only
// sibling regions. Optional retained leaves belong to existing consumer lifecycles
// (e.g. the Places map). This is not a general-purpose DOM reconciler.
function replaceSharedSearchBranch(root, nextRoot, retained = [])
{
    const search = activeSharedSearch;
    if (!search || !root.contains(search.input)) return false;
    const nextInput = nextRoot.querySelector(search.selector);
    if (!nextInput) return false;
    const pairs = new Map([[root, nextRoot]]);
    const reverse = new Map([[nextRoot, root]]);
    const leaves = new Set();
    for (const [oldLeaf, newLeaf] of [[search.input, nextInput], ...retained])
    {
        if (!oldLeaf || !newLeaf || !root.contains(oldLeaf) || !nextRoot.contains(newLeaf)) return false;
        leaves.add(oldLeaf);
        let current = oldLeaf, next = newLeaf;
        while (current !== root && next !== nextRoot)
        {
            if (!current || !next || current.nodeName !== next.nodeName
                || (pairs.has(current) && pairs.get(current) !== next)
                || (reverse.has(next) && reverse.get(next) !== current)) return false;
            pairs.set(current, next);
            reverse.set(next, current);
            current = current.parentNode;
            next = next.parentNode;
        }
        if (current !== root || next !== nextRoot) return false;
    }
    // Preflight every retained branch before mutating anything. A real view
    // transition may have a different structure; normal search views do not.
    for (const [current, next] of pairs)
    {
        if (leaves.has(current)) continue;
        const oldOrder = [...current.childNodes].filter(child => pairs.has(child));
        const newOrder = [...next.childNodes].filter(child => reverse.has(child)).map(child => reverse.get(child));
        if (oldOrder.length !== newOrder.length || oldOrder.some((child, index) => child !== newOrder[index])) return false;
    }
    function updateBranch(current)
    {
        if (leaves.has(current)) return;
        const next = pairs.get(current);
        if (current !== root || next.nodeType === current.nodeType)
        {
            for (const attribute of [...current.attributes])
                if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
            for (const attribute of next.attributes)
                if (current.getAttribute(attribute.name) !== attribute.value) current.setAttribute(attribute.name, attribute.value);
        }
        for (const child of [...current.childNodes])
            if (!pairs.has(child)) child.remove();
        let anchor = current.firstChild;
        for (const child of [...next.childNodes])
        {
            const kept = reverse.get(child);
            if (kept)
            {
                updateBranch(kept);
                anchor = kept.nextSibling;
            }
            else current.insertBefore(child, anchor);
        }
    }
    updateBranch(root);
    return true;
}

function replaceSharedSearchMarkup(root, markup)
{
    if (activeSharedSearch && root.contains(activeSharedSearch.input))
    {
        const template = document.createElement('template');
        template.innerHTML = markup;
        if (replaceSharedSearchBranch(root, template.content)) return;
    }
    if (pendingSharedSearch && root.contains(pendingSharedSearch.input)) cancelSharedSearch();
    root.innerHTML = markup;
}

// Home opens the project overview, and from the overview the projects library.
function openProjectsHome()
{
    if (state.projectOpen && state.activeModule === 'Projects' && state.openSide === 'overview') closeOpenProject();
    else if (state.projectOpen) navigateToProjectModule(currentProjectId(), 'Projects');
    else
    {
        state.activeModule = 'Projects'; render();
    }
}

// Choosing the open module again leaves an open canvas, album or profile for its
// list; Back returns to it. Returns whether the module had one open.
function returnActiveModuleToList()
{
    if (state.activeModule === 'Geneograph' && state.geneoView === 'board') openGeneographLibrary();
    else if (state.activeModule === 'Albums' && state.albumsView === 'album') navigateAlbumsView('albums');
    else if (state.activeModule === 'People' && state.peopleView === 'profile') closePeopleProfile();
    else return false;
    return true;
}

function renderTopbar()
{
    const showModules = state.projectOpen;
    const showSections = showModules && state.activeModule !== 'Family Tree';
    const showDetails = showModules && ['Family Tree', 'People', 'Albums', 'Archive', 'Places', 'Geneograph'].includes(state.activeModule)
        && !(state.activeModule === 'Family Tree' && !getPeople(currentFamilyTreeProjectId()).length)
        && !(state.activeModule === 'People' && !peopleProjectHasPeople())
        && !(state.activeModule === 'People' && state.peopleView === 'profile')
        && !(state.activeModule === 'Geneograph' && state.geneoView !== 'board');
    const signedLabel = state.userSignedIn ? 'SW' : 'IN';
    const currentModuleLabel = appShellModuleLabel(state.activeModule);
    topbar.innerHTML = `
        <div class="topbar-navigation${showModules ? ' has-project' : ''}">
        <button class="mobile-menu-trigger" type="button" data-mobile-menu aria-label="${escapeHtml(i18nT('common:modules.menu'))}" title="${escapeHtml(i18nT('common:modules.menu'))}" aria-haspopup="dialog" aria-expanded="false">${icon.menu}<span class="topbar-navigation-label">${escapeHtml(i18nT('common:modules.menu'))}</span>${showModules && state.unreadNotifications ? '<span class="topbar-dot" aria-hidden="true"></span>' : ''}</button>
        ${showModules ? `<div class="app-navigation-controls" role="group" aria-label="${escapeHtml(i18nT('common:nav.appNavigation'))}">
          <button type="button" data-app-navigation="back" aria-label="${escapeHtml(i18nT('common:nav.back'))}" title="${escapeHtml(i18nT('common:nav.back'))}" disabled>${icon.arrow}<span class="topbar-navigation-label">${escapeHtml(i18nT('common:nav.back'))}</span></button>
          <button type="button" data-app-navigation="forward" aria-label="${escapeHtml(i18nT('common:nav.forward'))}" title="${escapeHtml(i18nT('common:nav.forward'))}" disabled>${icon.arrow}<span class="topbar-navigation-label">${escapeHtml(i18nT('common:nav.forward'))}</span></button>
        </div>` : ''}
        <button class="home-tab ${state.activeModule === 'Projects' ? 'active' : ''}" type="button" data-home aria-label="${escapeHtml(i18nT('common:topbar.projectsHome'))}">${icon.home}</button>
        <button class="mobile-sections-trigger" type="button" data-mobile-sections aria-label="${escapeHtml(i18nT('common:modules.sections'))}: ${escapeHtml(currentModuleLabel)}" title="${escapeHtml(i18nT('common:modules.sections'))}" aria-haspopup="dialog" aria-expanded="false" ${showSections ? '' : 'hidden'}>${icon.sidebar}<span class="topbar-navigation-label">${escapeHtml(i18nT('common:modules.sections'))}</span></button>
        <button class="mobile-details-trigger" type="button" data-mobile-details data-mobile-detail-module="${escapeHtml(state.activeModule)}" aria-label="${escapeHtml(i18nT('common:modules.details'))}: ${escapeHtml(currentModuleLabel)}" title="${escapeHtml(i18nT('common:modules.details'))}" aria-haspopup="dialog" aria-expanded="false" ${showDetails ? '' : 'hidden'}>${icon.inspector}<span class="topbar-navigation-label">${escapeHtml(i18nT('common:modules.details'))}</span></button>
        </div>
        ${showModules ? `<span class="topbar-mobile-title">${escapeHtml(state.activeModule === 'Projects' ? i18nT('common:modules.projectOverview') : currentModuleLabel)}</span>` : ''}
        ${showModules ? `<nav class="topnav" aria-label="${escapeHtml(i18nT('common:topbar.projectModules'))}">
          ${modules.map(module => `
            <button
              class="tab ${
                    state.activeModule === module
                        ? 'active'
                        : ''
                }"
              type="button"
              data-module="${escapeHtml(module)}"
              title="${escapeHtml(appShellModuleHint(module))}">
              ${escapeHtml(appShellModuleLabel(module))}
            </button>
          `).join('')}
          </nav>` : '<div style="flex:1"></div>'}
        <div class="top-actions">
          <button class="top-icon topbar-recording" type="button" data-topbar-recording ${appPerf.status().active ? '' : 'hidden'} aria-label="${escapeHtml(i18nT('common:topbar.stopRecordingDiagnostics'))}" title="${escapeHtml(i18nT('common:topbar.stopRecordingDiagnostics'))}">${icon.recording}</button>
          <button class="top-icon" type="button" data-topbar-help aria-haspopup="dialog" aria-label="${escapeHtml(i18nT('common:topbar.help'))}">${icon.help}</button>
          ${showModules ? `<button class="top-icon has-dot" type="button" data-topbar-notifications aria-haspopup="dialog" aria-label="${escapeHtml(i18nT('common:topbar.notifications'))}">${icon.bell}${state.unreadNotifications ? '<span class="topbar-dot" aria-hidden="true"></span>' : ''}</button>` : ''}
          <button class="top-icon" type="button" data-topbar-settings aria-haspopup="dialog" aria-label="${escapeHtml(i18nT('common:topbar.settings'))}">${icon.settings}</button>
          <button class="avatar" type="button" data-topbar-profile aria-haspopup="dialog" aria-label="${escapeHtml(i18nT('common:topbar.userProfile'))}">${signedLabel}</button>
        </div>
      `;
    topbar.querySelector('[data-home]')?.addEventListener('click', () =>
    {
        closeTopbarPopover();
        openProjectsHome();
    });
    topbar.querySelectorAll('[data-app-navigation]').forEach(button => button.addEventListener('click', () => appNavigationGo(button.dataset.appNavigation)));
    appNavigationUpdateControls();
    topbar.querySelector('[data-mobile-menu]')?.addEventListener('click', () => openMobileSurface('modules'));
    topbar.querySelector('[data-mobile-sections]')?.addEventListener('click', () => openMobileSurface('sections'));
    topbar.querySelector('[data-mobile-details]')?.addEventListener('click', () => openMobileSurface('details'));
    topbar.querySelectorAll('[data-module]').forEach(button => button.addEventListener('click', () =>
    {
        closeTopbarPopover();
        if (state.projectOpen && state.activeModule === button.dataset.module)
        {
            if (button.dataset.module === 'Archive') archiveKeyboardReady(true);
            else returnActiveModuleToList();
            return;
        }
        navigateToProjectModule(currentProjectId(), button.dataset.module);
    }));
    topbar.querySelector('[data-topbar-recording]')?.addEventListener('click', () =>
    {
        appPerf.stop();
        syncDiagnosticsTopbar();
        topbar.querySelector('[data-topbar-settings]')?.focus();
        openGlobalSettingsModal('diagnostics');
    });
    topbar.querySelector('[data-topbar-help]')?.addEventListener('click', event =>
    {
        event.stopPropagation(); openTopbarPopover('help', event.currentTarget);
    });
    topbar.querySelector('[data-topbar-notifications]')?.addEventListener('click', event =>
    {
        event.stopPropagation(); openTopbarPopover('notifications', event.currentTarget);
    });
    topbar.querySelector('[data-topbar-settings]')?.addEventListener('click', event =>
    {
        event.stopPropagation(); closeTopbarPopover(); openGlobalSettingsModal();
    });
    topbar.querySelector('[data-topbar-profile]')?.addEventListener('click', event =>
    {
        event.stopPropagation(); openTopbarPopover('profile', event.currentTarget);
    });
}


function openTopbarPopover(type, anchor)
{
    closeMenu();
    closeTopbarPopover();
    const html = type === 'help' ? renderHelpPopover() : type === 'notifications' ? renderNotificationsPopover() : renderProfilePopover();
    const popover = document.createElement('div');
    popover.className = `topbar-popover ${type === 'notifications' ? 'wide' : ''}`;
    popover.id = 'topbarPopover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', i18nT(type === 'help' ? 'common:helpPopover.ariaLabel' : type === 'notifications' ? 'common:notificationsPopover.ariaLabel' : 'common:profilePopover.ariaLabel'));
    popover.innerHTML = html;
    document.body.appendChild(popover);
    const rect = anchor.getBoundingClientRect();
    const width = popover.offsetWidth || (type === 'notifications' ? 404 : 360);
    popover.style.top = `${rect.bottom + 8}px`;
    popover.style.left = `${Math.min(window.innerWidth - width - 12, Math.max(12, rect.right - width))}px`;
    bindTopbarPopover(popover, type);
    bindPopoverDismissLifecycle(
        popover,
        anchor,
        closeTopbarPopover,
        {
            triggerSelector: '[data-topbar-help], [data-topbar-notifications], [data-topbar-settings], [data-topbar-profile]'
        }
    );
}

function closeTopbarPopover()
{
    const popover = document.getElementById('topbarPopover');
    abortPopoverDismissLifecycle(popover);
    popover?.remove();
}

function geneographLandingUrl(path = '')
{
    return `https://geneograph.com/${i18nLanguageConfig().websitePath}${path}`;
}

// Help, Notifications and Profile share one header, row and footer (#783).
function renderTopbarPopoverHeader(title, lines, lead = '')
{
    return `<div class="topbar-popover-header">${lead}<div><h2>${escapeHtml(title)}</h2>${lines.map(line => `<p>${escapeHtml(line)}</p>`).join('')}</div></div>`;
}

// tone: the row shows the coloured icon tile Recent activity uses. href: the row is an external link.
function renderTopbarPopoverRow({ iconSvg, title, description, attributes = '', arrow = true, tone = '', href = '' })
{
    const tag = href ? 'a' : 'button';
    return `<${tag} class="topbar-popover-row" ${href ? `href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"` : 'type="button"'} ${attributes}>
            <span class="${tone ? `project-activity-icon ${tone}` : 'topbar-popover-icon'}" aria-hidden="true">${iconSvg}</span>
            <span class="topbar-popover-copy"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(description)}</span></span>
            ${arrow ? `<span class="topbar-popover-arrow" aria-hidden="true">${href ? icon.openlink : icon.chevron}</span>` : ''}
        </${tag}>`;
}

function renderHelpPopover()
{
    const text = key => i18nT(`common:helpPopover.${key}`);
    return `${renderTopbarPopoverHeader(text('heading'), [text('description')])}
        <div class="topbar-popover-list">
            ${renderTopbarPopoverRow({ iconSvg: icon.compass, title: text('takeTour'), description: text('tourDescription'), tone: 'tour', attributes: 'data-help-tour' })}
            ${renderTopbarPopoverRow({ iconSvg: icon.file, title: text('helpCenterTitle'), description: text('helpCenterDescription'), tone: 'boards', href: geneographLandingUrl('help/') })}
        </div>
        <div class="topbar-popover-footer">
            <a class="topbar-text-button external-link" href="${geneographLandingUrl('contact/')}" target="_blank" rel="noopener noreferrer" data-help-support><span class="external-link-text">${escapeHtml(text('contactSupport'))}</span><span class="external-link-icon" aria-hidden="true">${icon.openlink}</span></a>
        </div>`;
}

function renderNotificationsPopover()
{
    const text = (key, values) => i18nT(`common:notificationsPopover.${key}`, values);
    const rows = projectNotifications().map(item => renderTopbarPopoverRow({
        iconSvg: item.icon,
        title: appShellNotificationText(item, 'title'),
        description: appShellNotificationText(item, 'meta'),
        attributes: `data-notification-id="${escapeHtml(item.id)}"`
    })).join('');
    const summary = state.unreadNotifications ? text('unreadCount', { count: state.unreadNotifications }) : text('noUnread');
    return `${renderTopbarPopoverHeader(text('heading'), [summary])}
        <div class="topbar-popover-list">${rows}</div>
        <div class="topbar-popover-footer">
            <button class="topbar-text-button" type="button" data-notifications-read>${escapeHtml(text('markAllRead'))}</button>
            <button class="topbar-text-button" type="button" ${unavailableActionAttributes(text('centerUnavailable'))}>${escapeHtml(text('viewAll'))}</button>
        </div>`;
}

function renderProfilePopover()
{
    const text = key => i18nT(`common:profilePopover.${key}`);
    const avatar = initials => `<div class="profile-popover-avatar" aria-hidden="true">${initials}</div>`;
    if (!state.userSignedIn)
    {
        return `${renderTopbarPopoverHeader(text('accountTitle'), [text('notSignedIn')], avatar('IN'))}
        <div class="topbar-popover-list">
            ${renderTopbarPopoverRow({ iconSvg: icon.profile, title: text('signIn'), description: text('connectAccount'), attributes: 'data-profile-action="sign-in"' })}
            ${renderTopbarPopoverRow({ iconSvg: icon.plus, title: text('createAccount'), description: text('createVisualOnly'), attributes: unavailableActionAttributes(text('createAccountUnavailable')) })}
        </div>`;
    }

    return `${renderTopbarPopoverHeader(text('sampleUserName'), ['silver@example.com', text('signedInStatus')], avatar('SW'))}
        <div class="topbar-popover-list">
            ${renderTopbarPopoverRow({ iconSvg: icon.profile, title: text('myAccount'), description: text('myAccountDescription'), attributes: unavailableActionAttributes(text('myAccountUnavailable')) })}
            ${renderTopbarPopoverRow({ iconSvg: icon.settings, title: text('accountSettings'), description: text('accountSettingsDescription'), attributes: 'data-profile-action="account-settings"' })}
            ${renderTopbarPopoverRow({ iconSvg: icon.signOut, title: text('signOut'), description: text('visualActionOnly'), attributes: 'data-profile-action="sign-out"', arrow: false })}
        </div>`;
}

function bindTopbarPopover(popover, type)
{
    popover.querySelector('[data-help-tour]')?.addEventListener('click', () =>
    {
        closeTopbarPopover();
        startGeneoProductTour();
    });
    popover.querySelectorAll('[data-notification-id]').forEach(button => button.addEventListener('click', () => activateTopbarNotification(button.dataset.notificationId)));
    popover.querySelector('[data-notifications-read]')?.addEventListener('click', () =>
    {
        state.unreadNotifications = 0; closeTopbarPopover(); renderTopbar(); showToast(i18nT('common:notificationsPopover.markedReadToast'));
    });
    popover.querySelectorAll('[data-profile-action]').forEach(button => button.addEventListener('click', () => handleProfileAction(button.dataset.profileAction)));
}

// A notification is shown only while its live data still applies; counts use
// the same sources as Project insights and the module each one opens.
function projectNotificationValues(item)
{
    if (item.kind === 'unsortedPhotos')
    {
        const count = getProjectPhotos(item.projectId).filter(photo => !(photo.albumIds || []).length).length;
        return count ? { count } : null;
    }
    if (item.kind === 'placesReview')
    {
        const count = placeReviewPlaceCount(item.projectId);
        return count ? { count } : null;
    }
    if (item.kind === 'noteNextStep')
    {
        const note = getNote(item.noteId);
        const open = (note?.checklist || []).filter(task => !task.done);
        return open.length ? { task: noteChecklistItemDisplayText(note, open[0]), note: noteDisplayTitle(note) } : null;
    }
    if (item.kind === 'newSource')
    {
        const source = archiveSourceById(item.sourceId, item.projectId);
        return source ? { source: archiveSourceDisplayTitle(source) } : null;
    }
    return null;
}

function projectNotifications(projectId = currentProjectId())
{
    if (!projectId) return [];
    return (sampleData.notifications || [])
        .filter(notification => notification.projectId === projectId)
        .map(notification => ({ ...notification, values: projectNotificationValues(notification) }))
        .filter(notification => notification.values);
}

function appShellNotificationText(item, field)
{
    return i18nT(`common:notificationsPopover.items.${item.kind}.${field}`, item.values);
}

function activateTopbarNotification(id)
{
    const item = projectNotifications().find(notification => notification.id === id);
    if (!item) return;
    closeTopbarPopover();
    runAfterWorkspaceLeaveGuard(() =>
    {
        if (item.kind === 'noteNextStep') executeProjectActivityTarget(item.projectId, 'note', item.noteId);
        else if (item.kind === 'newSource') executeProjectActivityTarget(item.projectId, 'source', item.sourceId);
        else if (item.kind === 'unsortedPhotos')
        {
            state.albumsView = 'unassigned';
            state.activeAlbumId = null;
            state.albumsFilters = { ...defaultAlbumFilters };
            state.albumsSearch = '';
            state.selectedPhotoIds = [];
            resetAlbumsPage();
            navigateToProjectModuleCommit(item.projectId, 'Albums');
        }
        else if (item.kind === 'placesReview')
        {
            state.placesView = 'review';
            state.placesSearch = '';
            navigateToProjectModuleCommit(item.projectId, 'Places');
        }
    });
}

function handleProfileAction(action)
{
    if (action === 'sign-out')
    {
        state.userSignedIn = false;
        closeTopbarPopover();
        renderTopbar();
        showToast(i18nT('common:profilePopover.signedOutToast'));
        return;
    }
    if (action === 'sign-in')
    {
        state.userSignedIn = true;
        closeTopbarPopover();
        renderTopbar();
        showToast(i18nT('common:profilePopover.signedInToast'));
        return;
    }
    if (action === 'account-settings')
    {
        closeTopbarPopover();
        openGlobalSettingsModal('general');
        return;
    }
}

function normalizeGlobalSettingsSection(section)
{
    return ['general', 'storage', 'diagnostics', 'about'].includes(section) ? section : 'general';
}

function openGlobalSettingsModal(section = state.globalSettingsSection)
{
    closeTopbarPopover();
    if (!closeAllModals()) return;
    state.globalSettingsSection = normalizeGlobalSettingsSection(section);
    const closeLabel = escapeHtml(i18nT('common:actions.close'));
    openModal(`<div class="modal global-settings-modal" role="dialog" aria-modal="true" aria-labelledby="globalSettingsTitle"><div class="modal-header"><div><h2 id="globalSettingsTitle">${escapeHtml(i18nT('settings:modal.title'))}</h2><p>${escapeHtml(i18nT('settings:modal.subtitle'))}</p></div><button class="close-button" type="button" data-close aria-label="${closeLabel}">${icon.close}</button></div><div class="modal-body"><div class="global-settings-layout"><nav class="global-settings-nav" aria-label="${escapeHtml(i18nT('settings:modal.navAriaLabel'))}">${renderGlobalSettingsNav()}</nav><section class="global-settings-panel" aria-labelledby="globalSettingsPanelTitle" tabindex="0">${renderGlobalSettingsPanel(state.globalSettingsSection)}</section></div></div><div class="modal-footer"><button class="button secondary" type="button" data-close>${closeLabel}</button></div></div>`);
    modalBackdrop.querySelectorAll('[data-global-settings-section]').forEach(button =>
        button.addEventListener('click', () => selectGlobalSettingsSection(button.dataset.globalSettingsSection)));
    bindSettingsNavMenu(modalBackdrop.querySelector('.global-settings-nav'));
    bindGlobalSettingsPanel(modalBackdrop);
}

// Phones fold the sections of a settings dialog into one button that names the
// open section; wider screens hide it and always show the sections.
function settingsNavToggleMarkup(glyph, label)
{
    return `<button class="global-settings-nav-toggle" type="button" data-settings-nav-toggle aria-expanded="false">
        <span class="global-settings-nav-icon" aria-hidden="true">${glyph}</span>
        <span class="global-settings-nav-label">${escapeHtml(label)}</span>
        <span class="global-settings-nav-chevron" aria-hidden="true">${icon.chevron}</span>
      </button>`;
}

function syncSettingsNavToggle(nav)
{
    const active = nav?.querySelector('.global-settings-nav-button.active');
    if (!active) return;
    const toggle = nav.querySelector('[data-settings-nav-toggle]');
    for (const part of ['.global-settings-nav-icon', '.global-settings-nav-label'])
        toggle.querySelector(part).innerHTML = active.querySelector(part).innerHTML;
}

function bindSettingsNavMenu(nav)
{
    const toggle = nav.querySelector('[data-settings-nav-toggle]');
    const setOpen = open =>
    {
        nav.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
    };
    const close = () =>
    {
        setOpen(false);
        toggle.focus({ preventScroll: true });
    };
    // The dialog leaves Escape to an open popup inside it.
    nav.dataset.modalPopup = '';
    nav.addEventListener('click', event =>
    {
        if (event.target.closest('[data-settings-nav-toggle]')) setOpen(!nav.classList.contains('is-open'));
        else if (nav.classList.contains('is-open') && event.target.closest('.global-settings-nav-button')) close();
    });
    nav.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape' || !nav.classList.contains('is-open')) return;
        event.preventDefault();
        event.stopPropagation();
        close();
    });
    const initial = nav.querySelector('[data-modal-initial-focus]');
    if (initial && toggle.offsetParent)
    {
        initial.removeAttribute('data-modal-initial-focus');
        toggle.setAttribute('data-modal-initial-focus', '');
    }
}

function selectGlobalSettingsSection(section, refresh = false)
{
    const panel = modalBackdrop.querySelector('.global-settings-panel');
    if (!panel) return;
    const next = normalizeGlobalSettingsSection(section);
    const same = next === state.globalSettingsSection;
    if (same && !refresh) return;
    const scrollTop = same ? panel.scrollTop : 0;
    state.globalSettingsSection = next;
    modalBackdrop.querySelectorAll('[data-global-settings-section]').forEach(button =>
    {
        const active = button.dataset.globalSettingsSection === next;
        button.classList.toggle('active', active);
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
    });
    syncSettingsNavToggle(modalBackdrop.querySelector('.global-settings-nav'));
    panel.innerHTML = renderGlobalSettingsPanel(next);
    bindGlobalSettingsPanel(modalBackdrop);
    panel.scrollTop = scrollTop;
}

// One option per configured language, named in that language; a partial
// translation says so in the interface language.
function globalLanguageChoices()
{
    return GENEO_I18N_LANGUAGE_CONFIG.map(language => ({
        code: language.code,
        shortName: language.shortName,
        selected: state.language === language.code,
        label: language.complete ? language.name
            : i18nT('settings:general.regional.partialLanguage', { language: language.name })
    }));
}

function globalLanguageOptions()
{
    return globalLanguageChoices().map(({ code, selected, label }) =>
        `<option value='${code}' ${selected ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('');
}

function bindGlobalSettingsPanel(root)
{
    root.querySelector('#globalThemeSelect')?.addEventListener('change', event =>
    {
        window.geneographTheme.setPreference(event.target.value);
    });
    root.querySelector('#globalLanguageSelect')?.addEventListener('change', event =>
    {
        setLanguage(event.target.value, false);
        render();
        openGlobalSettingsModal(state.globalSettingsSection);
        modalBackdrop.querySelector('#globalLanguageSelect')?.setAttribute('data-modal-initial-focus', '');
        showToast(i18nT('settings:general.regional.languageUpdatedToast'));
    });
    root.querySelector('[data-global-settings-tour]')?.addEventListener('click', () =>
    {
        closeModal();
        // After Settings returns focus, so the Welcome card returns it to the same control.
        requestAnimationFrame(() => openGeneoWelcome());
    });
    root.querySelector('[data-copy-build-info]')?.addEventListener('click', () => copyPrototypeBuildInfo(root));
    bindDiagnosticsSettings(root);
}

function renderGlobalSettingsNav()
{
    const sections = [
        ['general', i18nT('settings:nav.general'), icon.settings],
        ['storage', i18nT('settings:nav.storage'), icon.syncoffline],
        ['diagnostics', i18nT('settings:nav.diagnostics'), icon.recording],
        ['about', i18nT('settings:nav.about'), icon.info]
    ];

    const [, activeLabel, activeGlyph] = sections.find(([id]) => id === state.globalSettingsSection);
    return settingsNavToggleMarkup(activeGlyph, activeLabel) + sections.map(([id, label, glyph]) => `<button class="global-settings-nav-button ${state.globalSettingsSection === id ? 'active' : ''}" type="button" data-global-settings-section="${id}" ${state.globalSettingsSection === id ? 'aria-current="true"' : ''}>
        <span class="global-settings-nav-icon" aria-hidden="true">${glyph}</span>
        <span class="global-settings-nav-label">${escapeHtml(label)}</span>
      </button>`).join('');
}

function renderPrototypeBuildInfo()
{
    const version = prototypeBuildCopyText();
    const copyLabel = escapeHtml(i18nT('settings:about.copyVersionAriaLabel'));
    return `<div class="global-settings-row about-version-row"><div><strong>${escapeHtml(i18nT('settings:about.versionLabel'))}</strong>
        <span class="about-version-value" data-user-content>${escapeHtml(version)}</span>
        <input class="about-version-copy-fallback" type="text" readonly hidden data-build-copy-fallback aria-label="${escapeHtml(i18nT('settings:about.versionInfoAriaLabel'))}"></div>
        <button class="control-icon-button about-version-copy" type="button" data-copy-build-info aria-label="${copyLabel}" title="${copyLabel}">${icon.copy}</button></div>`;
}

function prototypeBuildCopyText()
{
    const info = geneographBuildInfo;
    if (info.version) return info.version + '-' + info.shortRevision;
    if (info.shortRevision) return i18nT('settings:about.developmentBuild', { revision: info.shortRevision });
    return i18nT('settings:about.localDevelopmentBuild');
}

async function copyPrototypeBuildInfo(root)
{
    const value = prototypeBuildCopyText();
    try
    {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(value);
        showToast(i18nT('settings:about.versionCopiedToast'));
    }
    catch
    {
        const field = root.querySelector('[data-build-copy-fallback]');
        if (!field) return;
        field.hidden = false;
        field.value = value;
        field.focus();
        field.select();
        showToast(i18nT('settings:about.versionCopyManualToast'));
    }
}

function renderGlobalSettingsGroup(label, content, className = '')
{
    return `<div class="global-settings-group ${className}"><h4>${escapeHtml(label)}</h4><div class="global-settings-section">${content}</div></div>`;
}

// Links that open another site in a new tab end with the external-link icon;
// in-app links never show it (#785).
function externalLinkHtml(href, label, className = 'text-action')
{
    return `<a class='${className} external-link' href='${escapeHtml(href)}' target='_blank' rel='noopener noreferrer'><span class='external-link-text'>${escapeHtml(label)}</span><span class='external-link-icon' aria-hidden='true'>${icon.openlink}</span></a>`;
}

function renderGlobalSettingsPanel(section)
{
    if (section === 'diagnostics') return diagnosticsSettingsMarkup();
    if (section === 'storage') return `<h3 id='globalSettingsPanelTitle'>${escapeHtml(i18nT('settings:storage.heading'))}</h3><p>${escapeHtml(i18nT('settings:storage.description'))}</p><div class='global-settings-section'><div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:storage.localBackupsLabel'))}</strong><span>${escapeHtml(i18nT('settings:storage.localBackupsDescription'))}</span></div></div><div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:storage.cloudSyncLabel'))}</strong><span>${escapeHtml(i18nT('settings:storage.cloudSyncDescription'))}</span></div></div></div>`;
    if (section === 'about') return `<h3 id='globalSettingsPanelTitle'>${escapeHtml(i18nT('settings:about.heading'))}</h3><p>${escapeHtml(i18nT('settings:about.description'))}</p>
        ${renderGlobalSettingsGroup(i18nT('settings:about.applicationGroup'), renderPrototypeBuildInfo() + `<div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:about.websiteLabel'))}</strong><span>${escapeHtml(i18nT('settings:about.websiteDescription'))}</span></div>${externalLinkHtml(geneographLandingUrl(), i18nT('settings:about.visitWebsite'), 'text-action about-link')}</div>`, 'about-settings')}
        ${renderGlobalSettingsGroup(i18nT('settings:about.legalGroup'), `<div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:about.privacyLabel'))}</strong><span>${escapeHtml(i18nT('settings:about.privacyDescription'))}</span></div>${externalLinkHtml(geneographLandingUrl('legal/#privacy'), i18nT('settings:about.readPolicy'), 'text-action about-link')}</div><div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:about.licensesLabel'))}</strong><span>${escapeHtml(i18nT('settings:about.licensesDescription'))}</span></div>${externalLinkHtml(geneographLandingUrl('legal/#licenses'), i18nT('settings:about.viewLicenses'), 'text-action about-link')}</div><div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:about.dataProvidersLabel'))}</strong><span>${escapeHtml(i18nT('settings:about.placeSearchProviders'))}: ${externalLinkHtml('https://www.geoapify.com/', 'Powered by Geoapify', 'text-action is-inline')} · ${externalLinkHtml('https://locationiq.com', 'Search by LocationIQ.com', 'text-action is-inline')}. ${escapeHtml(i18nT('settings:about.mapData'))}: ${externalLinkHtml('https://openfreemap.org/', 'OpenFreeMap', 'text-action is-inline')} · ${externalLinkHtml('https://www.openstreetmap.org/copyright', 'OpenStreetMap', 'text-action is-inline')}.</span></div></div>`, 'about-settings')}`;
    const themePref = window.geneographTheme.getPreference();
    return `<h3 id='globalSettingsPanelTitle'>${escapeHtml(i18nT('settings:general.heading'))}</h3><p>${escapeHtml(i18nT('settings:general.description'))}</p>
        ${renderGlobalSettingsGroup(i18nT('settings:general.appearance.group'), `<div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:general.appearance.themeLabel'))}</strong><span>${escapeHtml(i18nT('settings:general.appearance.themeDescription'))}</span></div><span class='common-select-shell global-settings-select-shell'><select class='common-select' id='globalThemeSelect' aria-label='${escapeHtml(i18nT('settings:general.appearance.themeLabel'))}'><option value='system' ${themePref === 'system' ? 'selected' : ''}>${escapeHtml(i18nT('common:theme.system'))}</option><option value='dark' ${themePref === 'dark' ? 'selected' : ''}>${escapeHtml(i18nT('common:theme.dark'))}</option><option value='light' ${themePref === 'light' ? 'selected' : ''}>${escapeHtml(i18nT('common:theme.light'))}</option></select><span class='common-select-chevron' aria-hidden='true'>${icon.chevron}</span></span></div>`)}
        ${renderGlobalSettingsGroup(i18nT('settings:general.regional.group'), `<div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:general.regional.languageLabel'))}</strong><span>${escapeHtml(i18nT('settings:general.regional.languageDescription'))}</span></div><span class='common-select-shell global-settings-select-shell'><select class='common-select' id='globalLanguageSelect' aria-label='${escapeHtml(i18nT('settings:general.regional.languageLabel'))}'>${globalLanguageOptions()}</select><span class='common-select-chevron' aria-hidden='true'>${icon.chevron}</span></span></div>`)}
        ${renderGlobalSettingsGroup(i18nT('settings:general.tour.group'), `<div class='global-settings-row'><div><strong>${escapeHtml(i18nT('settings:general.tour.label'))}</strong><span>${escapeHtml(i18nT('settings:general.tour.description'))}</span></div><button class='button secondary' type='button' data-global-settings-tour>${escapeHtml(i18nT('settings:general.tour.action'))}</button></div>`)}`;
}


function syncDiagnosticsTopbar()
{
    const button = topbar.querySelector('[data-topbar-recording]');
    if (button) button.hidden = !appPerf.status().active;
}

function diagnosticsView(status, config)
{
    const ready = !status.active && !status.count;
    return {
        ready, active: status.active, results: !status.active && status.count > 0,
        canStart: config.scope !== 'selected' || config.modules.length > 0,
        confirmNew: !status.active && status.count > 0 && !status.exported,
        heading: i18nT(status.active ? 'settings:diagnostics.statusRecordingInProgress'
            : ready ? 'settings:diagnostics.statusReadyToRecord'
                : status.exported ? 'settings:diagnostics.statusRecordingExported'
                    : 'settings:diagnostics.statusRecordingReadyToExport', {
            defaultValue: status.active ? 'Recording in progress'
                : ready ? 'Ready to record'
                    : status.exported ? 'Recording exported' : 'Recording ready to export'
        }),
        description: i18nT(status.active ? 'settings:diagnostics.descRecordingInProgress'
            : ready ? status.emptyStop ? 'settings:diagnostics.descEmptyStop'
                : 'settings:diagnostics.descStartRecording'
            : 'settings:diagnostics.descReadyToExport', {
            defaultValue: status.active ? 'You can continue using GeneoGraph while recording.'
                : ready ? status.emptyStop ? 'No operations were recorded. Start a new recording to try again.'
                    : 'Start recording to measure application performance.'
                : 'Your recording is complete and can be exported for review.'
        })
    };
}

function diagnosticsStartFresh(recording, confirmed = false)
{
    const status = appPerf.status(), view = diagnosticsView(status, appPerf.settings());
    if (status.recording !== recording || status.active || !view.canStart || (view.confirmNew && !confirmed)) return false;
    appPerf.clear();
    const started = appPerf.start();
    if (started && typeof archiveDiagnosticAttachCurrent === 'function') archiveDiagnosticAttachCurrent();
    return started;
}

function diagnosticsModeDescription(mode)
{
    return mode === 'basic'
        ? i18nT('settings:diagnostics.basicModeDescription', { defaultValue: 'Operation durations and outcomes.' })
        : i18nT('settings:diagnostics.detailedModeDescription', { defaultValue: 'Operation durations, outcomes, available stage timings and counters.' });
}

function diagnosticsSettingsMarkup()
{
    const config = appPerf.settings();
    const disabled = appPerf.status().active ? 'disabled' : '';
    const label = (key, fallback = '') => escapeHtml(i18nT(key, fallback ? { defaultValue: fallback } : undefined));
    const moduleLabel = module => typeof appShellModuleLabel === 'function' ? appShellModuleLabel(module) : module;
    const option = (value, key, selected) =>
        '<option value="' + value + '"' + (selected ? ' selected' : '') + '>' + label(key) + '</option>';
    const select = (id, options) =>
        '<span class="common-select-shell global-settings-select-shell"><select class="common-select" id="'
        + id + '"' + (id === 'diagnosticsMode' ? ' aria-describedby="diagnosticsModeDescription"' : '') + ' ' + disabled + '>' + options + '</select><span class="common-select-chevron" aria-hidden="true">'
        + icon.chevron + '</span></span>';
    const button = (action, style, artwork, key) => '<button class="button ' + style
        + '" type="button" data-performance-' + action + ' hidden>' + artwork + label(key) + '</button>';
    return '<h3 id="globalSettingsPanelTitle">' + label('settings:diagnostics.heading') + '</h3>'
        + '<p>' + label('settings:diagnostics.description') + '</p>'
        + '<p class="field-help" data-diagnostics-missing>' + escapeHtml(diagnosticsMissingTranslationsText()) + '</p>'
        + '<div class="global-settings-section diagnostics-settings" data-diagnostics-settings><div class="diagnostics-configuration">'
        + '<div class="global-settings-row"><label for="diagnosticsScope">' + label('settings:diagnostics.scopeLabel') + '</label>'
        + select('diagnosticsScope', option('all', 'settings:diagnostics.entireApp', config.scope === 'all')
            + option('selected', 'settings:diagnostics.selectedModules', config.scope === 'selected')) + '</div>'
        + '<fieldset class="diagnostics-modules" aria-label="' + label('settings:diagnostics.selectedModules') + '" data-diagnostics-modules ' + (config.scope === 'all' ? 'hidden' : '') + ' ' + disabled + '>'
        + '<div class="diagnostics-module-actions"><span class="diagnostics-modules-caption">' + label('settings:diagnostics.modulesCaption') + '</span><button type="button" class="text-action" data-diagnostics-all>'
        + label('settings:diagnostics.selectAll') + '</button><button type="button" class="text-action" data-diagnostics-none>'
        + label('settings:diagnostics.unselectAll') + '</button></div><div class="diagnostics-module-grid">'
        + appPerf.selectableModules.map(module => '<label class="checkbox-row"><input type="checkbox" data-diagnostics-module value="' + escapeHtml(module)
            + '" ' + (config.modules.includes(module) ? 'checked' : '') + '>' + escapeHtml(moduleLabel(module)) + '</label>').join('')
        + '</div><p class="field-help diagnostics-hint" data-diagnostics-hint hidden>' + label('settings:diagnostics.selectModuleHint') + '</p></fieldset>'
        + '<div class="global-settings-row"><div class="diagnostics-mode-copy"><label for="diagnosticsMode">' + label('settings:diagnostics.modeLabel') + '</label>'
        + '<p class="field-help" id="diagnosticsModeDescription">' + escapeHtml(diagnosticsModeDescription(config.mode)) + '</p></div>'
        + select('diagnosticsMode', option('basic', 'settings:diagnostics.basicMode', config.mode === 'basic')
            + option('detailed', 'settings:diagnostics.detailedMode', config.mode === 'detailed')) + '</div></div>'
        + '<div class="diagnostics-status">'
        + '<div class="diagnostics-status-heading" role="status"><span data-performance-indicator aria-hidden="true"></span><strong data-performance-status></strong></div>'
        + '<div class="diagnostics-metrics" data-performance-metrics hidden>'
        + '<div><span>' + label('settings:diagnostics.operationsRecorded') + '</span><strong data-performance-count></strong></div>'
        + '<div data-performance-drop-metric><span>' + label('settings:diagnostics.droppedOperations') + '</span><strong data-performance-dropped></strong></div></div>'
        + '<p class="field-help diagnostics-warning" data-performance-warning hidden>' + label('settings:diagnostics.bufferFullWarning') + '</p>'
        + '<p class="field-help" data-performance-description></p>'
        + '<div class="diagnostics-actions">'
        + button('start', 'primary', icon.play, 'settings:diagnostics.startRecording')
        + button('stop', 'danger-filled', icon.stopSquare, 'settings:diagnostics.stopRecording')
        + button('export', 'primary', icon.download, 'settings:diagnostics.exportRecording')
        + button('new', 'secondary', icon.play, 'settings:diagnostics.newRecording')
        + button('clear', 'ghost diagnostics-discard', icon.trash, 'settings:diagnostics.discardRecording')
        + '</div></div></div>';
}

// Missing keys looked up this session; i18n.js lists each one in the console.
function diagnosticsMissingTranslationsText()
{
    const count = i18nMissingTranslations().length;
    return count ? i18nT('settings:diagnostics.missingTranslations', { count }) : i18nT('settings:diagnostics.missingTranslationsNone');
}

function bindDiagnosticsSettings(root)
{
    const panel = root.querySelector('[data-diagnostics-settings]');
    if (!panel) return;
    const q = selector => panel.querySelector(selector);
    const scope = q('#diagnosticsScope'), mode = q('#diagnosticsMode');
    const moduleFields = q('[data-diagnostics-modules]');
    const moduleInputs = [...panel.querySelectorAll('[data-diagnostics-module]')];
    const all = q('[data-diagnostics-all]'), none = q('[data-diagnostics-none]');
    const start = q('[data-performance-start]'), stop = q('[data-performance-stop]');
    const fresh = q('[data-performance-new]'), discard = q('[data-performance-clear]'), exportButton = q('[data-performance-export]');
    const statusText = q('[data-performance-status]'), countText = q('[data-performance-count]'), droppedText = q('[data-performance-dropped]');
    const dropMetric = q('[data-performance-drop-metric]'), warning = q('[data-performance-warning]');
    let timer = null;
    const updateText = (element, value) =>
    {
        const text = String(value);
        if (element.textContent !== text) element.textContent = text;
    };
    const updateCounts = status =>
    {
        updateText(countText, status.count);
        updateText(droppedText, status.dropped);
        dropMetric.hidden = status.active && status.dropped === 0;
        dropMetric.classList.toggle('diagnostics-warning', status.dropped > 0);
        warning.hidden = status.dropped === 0;
    };
    const update = () =>
    {
        const status = appPerf.status(), config = appPerf.settings(), view = diagnosticsView(status, config);
        scope.value = config.scope;
        mode.value = config.mode;
        updateText(q('#diagnosticsModeDescription'), diagnosticsModeDescription(config.mode));
        scope.disabled = mode.disabled = moduleFields.disabled = status.active;
        moduleInputs.forEach(input => { input.checked = config.modules.includes(input.value); });
        moduleFields.hidden = config.scope === 'all';
        all.disabled = status.active || config.modules.length === appPerf.selectableModules.length;
        none.disabled = status.active || config.modules.length === 0;
        q('[data-diagnostics-hint]').hidden = config.scope === 'all' || config.modules.length > 0;
        start.hidden = !view.ready;
        stop.hidden = !view.active;
        fresh.hidden = discard.hidden = exportButton.hidden = !view.results;
        start.disabled = fresh.disabled = !view.canStart;
        const indicator = q('[data-performance-indicator]');
        const indicatorState = view.active ? 'active' : view.results ? 'success' : 'neutral';
        if (indicator.dataset.state !== indicatorState)
        {
            indicator.dataset.state = indicatorState;
            indicator.innerHTML = view.results ? icon.check : '';
        }
        updateText(statusText, view.heading);
        updateText(q('[data-performance-description]'), view.description);
        q('[data-performance-metrics]').hidden = view.ready;
        updateCounts(status);
        syncDiagnosticsTopbar();
        if (view.active && timer === null)
            timer = setInterval(() =>
            {
                if (!panel.isConnected || !root.classList.contains('open') || !appPerf.status().active)
                {
                    clearInterval(timer);
                    timer = null;
                    if (panel.isConnected && root.classList.contains('open')) update();
                    return;
                }
                updateCounts(appPerf.status());
            }, 500);
    };
    const configure = () =>
    {
        appPerf.configure({ scope: scope.value, mode: mode.value,
            modules: moduleInputs.filter(input => input.checked).map(input => input.value) });
        update();
    };
    const selectModules = modules =>
    {
        appPerf.configure({ modules });
        update();
        // Bulk action may become disabled; keep focus in the same controls.
        (all.disabled ? none : all).focus({ preventScroll: true });
    };
    scope.addEventListener('change', configure);
    mode.addEventListener('change', configure);
    moduleInputs.forEach(input => input.addEventListener('change', configure));
    all.addEventListener('click', () => selectModules(appPerf.selectableModules));
    none.addEventListener('click', () => selectModules([]));
    const confirm = (titleKey, messageKey, actionKey, onConfirm) =>
    {
        openNestedModal('<section class="modal" role="dialog" aria-modal="true" aria-labelledby="diagnosticsConfirmTitle">'
            + '<header class="modal-header"><h2 id="diagnosticsConfirmTitle">' + escapeHtml(i18nT(titleKey)) + '</h2></header>'
            + '<div class="modal-body"><p>' + escapeHtml(i18nT(messageKey)) + '</p></div>'
            + '<footer class="modal-footer"><button type="button" class="button secondary" data-close>' + escapeHtml(i18nT('common:actions.cancel'))
            + '</button><button type="button" class="button danger" data-diagnostics-confirm>'
            + escapeHtml(i18nT(actionKey)) + '</button></footer></section>');
        modalBackdrop.querySelector('[data-diagnostics-confirm]').addEventListener('click', () =>
        {
            closeModal({ force: true });
            onConfirm();
            update();
            requestAnimationFrame(() => (appPerf.status().active ? stop : appPerf.status().count ? exportButton : start).focus({ preventScroll: true }));
        });
    };
    const begin = () =>
    {
        const status = appPerf.status(), view = diagnosticsView(status, appPerf.settings());
        if (!view.canStart || status.active) return;
        if (view.confirmNew)
            confirm('settings:diagnostics.replaceTitle', 'settings:diagnostics.replaceMessage',
                'settings:diagnostics.newRecording', () => diagnosticsStartFresh(status.recording, true));
        else if (diagnosticsStartFresh(status.recording))
        {
            update();
            stop.focus({ preventScroll: true });
        }
    };
    start.addEventListener('click', begin);
    fresh.addEventListener('click', begin);
    stop.addEventListener('click', () =>
    {
        appPerf.stop();
        update();
        (appPerf.status().count ? exportButton : start).focus({ preventScroll: true });
    });
    discard.addEventListener('click', () =>
    {
        const status = appPerf.status();
        if (status.active || !status.count) return;
        confirm('settings:diagnostics.discardTitle', 'settings:diagnostics.discardMessage', 'settings:diagnostics.discardRecording', () =>
        {
            const current = appPerf.status();
            if (!current.active && current.recording === status.recording) appPerf.clear();
        });
    });
    exportButton.addEventListener('click', () =>
    {
        if (!appPerf.download()) showToast(i18nT('settings:diagnostics.exportFailedToast'));
        update();
    });
    update();
}
