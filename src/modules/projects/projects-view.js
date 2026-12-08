let recentActivityUiState = {
    projectId: null,
    expandedGroupIds: new Set(),
    tabLimit: 10
};
const recentActivityRenderedGroups = new Map();

function syncRecentActivityUiProject(projectId = currentProjectId())
{
    if (recentActivityUiState.projectId === projectId) return;
    recentActivityUiState = {
        projectId,
        expandedGroupIds: new Set(),
        tabLimit: 10
    };
}

function projectsText(key, options = undefined)
{
    return i18nT(`projects:${key}`, options);
}

// Built-in sample project fields resolve through provenance; authored text stays as typed.
function projectDisplayField(project, field)
{
    if (!project) return '';
    return localizedBuiltInSampleField('project', project, field, { projectId: project.id }) || project[field] || '';
}

// Canonical generated project status values have keys; anything else is shown as stored.
function projectStatusLabel(status)
{
    return status === 'Local project' ? projectsText('status.localProject') : String(status || '');
}

function renderProjectsLogoLockup()
{
    return `
        <div class="logo-lockup">
          <div class="large-logo">${icon.logo}</div>
          <div class="logo-text">
            <strong data-i18n-skip>GeneoGraph</strong>
            <span>${escapeHtml(projectsText('sidebar.tagline'))}</span>
          </div>
        </div>`;
}

function renderStartup(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return renderStartupWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'render', () => renderStartupWithDiagnosticsBody(...args));
}

function renderStartupWithDiagnosticsBody()
{
    const projects = filteredProjects();
    const totalProjects = sampleData.projects.length;
    const searchQuery = state.search.trim();
    const continuation = resolveProjectContinuation();
    const text = key => escapeHtml(projectsText(key));
    sidebar.innerHTML = `
        <div class="projects-startup-sidebar" data-i18n-migrated>
        ${renderProjectsLogoLockup()}
        <div class="button-stack">
          <button class="button primary full" type="button" id="createProject">${icon.plus} ${text('library.createTree')}</button>
          <button class="button secondary full" type="button" id="importGedcom">${icon.import} ${text('library.importGedcom')}</button>
          <button class="button secondary full project-file-unavailable" type="button" disabled title="${text('library.fileImportUnavailable')}">${icon.folder} ${text('library.openProject')}</button>
        </div>
        <div class="sidebar-spacer"></div>
        <div class="tip-card">
          <div class="tip-title">${icon.tip} ${text('library.tipTitle')}</div>
          <p>${text('library.tip')}</p>
          <button class="text-action tip-link" type="button" data-toast="${text('library.learningCenterUnavailable')}" data-toast-translated>
            <span class="tip-link-text">${text('library.learnMore')}</span>
            <span class="tip-link-icon" aria-hidden="true">${icon.openlink}</span>
          </button>
        </div>
        </div>
      `;
    sidebar.querySelector('#createProject').addEventListener('click', openCreateModal);
    sidebar.querySelector('#importGedcom').addEventListener('click', () => openImportModal());
    bindToasts(sidebar);

    replaceSharedSearchMarkup(main, `
        <div class="page-grid startup-page" data-i18n-migrated>
          <section class="main-column">
            <div class="header-row">
              <div class="title"><h1 class="app-page-title">${text('library.welcome')}</h1><p>${text('library.welcomeSubtitle')}</p></div>
            </div>
            <div class="toolbar">
              <div class="toolbar-left">
                <label class="app-search-field" aria-label="${text('library.search')}">${icon.search}<input id="projectSearch" type="search" placeholder="${text('library.searchPlaceholder')}" value="${escapeHtml(state.search)}"></label>
              </div>
              <div class="toolbar-right">
                ${renderAppSortControl({
                    id: 'sortProjects',
                    field: state.sort,
                    direction: state.sortDirection,
                    ariaLabel: projectsText('library.sort'),
                    options: APP_SORT_OPTIONS.projects,
                    className: 'projects-sort-field'
                })}
                <button class="toolbar-button ${state.viewMode === 'grid' ? 'active' : ''}" type="button" data-view="grid" aria-label="${text('library.gridView')}" aria-pressed="${state.viewMode === 'grid'}">${icon.grid}</button>
                <button class="toolbar-button ${state.viewMode === 'list' ? 'active' : ''}" type="button" data-view="list" aria-label="${text('library.listView')}" aria-pressed="${state.viewMode === 'list'}">${icon.list}</button>
              </div>
            </div>
            ${renderStartupProjectsHeading(projects.length, totalProjects, Boolean(searchQuery))}
            ${projects.length ? renderProjectCollection(projects) : renderStartupProjectEmpty(searchQuery, totalProjects)}
          </section>
          <aside class="right-column">
            ${continuation ? renderStartupContinuation(continuation) : ''}
            ${renderStartupRecentActivityCard()}
            ${renderOfflineProjectsCard()}
          </aside>
        </div>
      `);
    bindProjectControls();
    bindStartupRightColumn();
}

function renderStartupContinuation(context)
{
    return `<section class="startup-continue" aria-label="${escapeHtml(projectsText('continue.label'))}">
        <span class="startup-continue-icon" aria-hidden="true">${context.icon}</span>
        <div class="startup-continue-copy">
          <span class="startup-continue-eyebrow">${escapeHtml(projectsText('continue.label'))}</span>
          <strong data-user-content>${escapeHtml(projectDisplayField(context.project, 'name'))}</strong>
          <span class="startup-continue-context">${escapeHtml(appShellModuleLabel(context.module))} · ${escapeHtml(formatContinuationOpenedAt(context.openedAt))}</span>
        </div>
        <button class="startup-continue-action" type="button" data-continue-project="${escapeHtml(context.project.id)}" data-continue-module="${escapeHtml(context.module)}">
          <span>${escapeHtml(projectsText('continue.action'))}</span>${icon.chevron}
        </button>
      </section>`;
}

function renderStartupProjectsHeading(visibleCount, totalCount, searchActive)
{
    const title = projectsText(searchActive ? 'library.searchResults' : 'library.allProjects');
    const count = searchActive
        ? projectsText('library.visibleOfTotal', { visible: visibleCount, total: formatProjectCount(totalCount) })
        : formatProjectCount(totalCount);
    return `<div class="startup-projects-heading">
        <h2>${escapeHtml(title)}</h2>
        <span class="startup-projects-count">${escapeHtml(count)}</span>
      </div>`;
}

function renderStartupProjectEmpty(searchQuery, totalProjects)
{
    const text = key => escapeHtml(projectsText(key));
    if (!totalProjects)
    {
        return `
          <section class="startup-project-empty is-library-empty">
            <div class="startup-project-empty-copy">
              <div class="startup-project-empty-title">
                <span class="startup-project-empty-title-icon" aria-hidden="true">${icon.folder}</span>
                <h3>${text('library.emptyTitle')}</h3>
              </div>
              <p>${text('library.emptyLine1')}<br>${text('library.emptyLine2')}</p>
              <div class="startup-project-empty-actions">
                <button class="button primary" type="button" data-startup-empty-create>${icon.plus} ${text('library.createTree')}</button>
                <button class="button secondary" type="button" id="startupEmptyGedcom" data-startup-empty-import>${icon.import} ${text('library.importGedcom')}</button>
              </div>
            </div>
          </section>
        `;
    }
    return `<section class="startup-project-empty">
        <div class="startup-project-empty-copy">
          <span class="startup-project-empty-icon" aria-hidden="true">${icon.search}</span>
          <h3>${escapeHtml(projectsText('library.noMatches', { query: searchQuery }))}</h3>
          <p>${text('library.noMatchesHint')}</p>
          <div class="startup-project-empty-actions">
            <button class="button secondary" type="button" data-clear-project-search>${text('library.clearSearch')}</button>
          </div>
        </div>
      </section>`;
}

function openProjectNameOverlay(
    anchor,
    project
)
{
    closeProjectNameOverlay();

    const nameSession =
        createLocalizedFieldSession(
            'project',
            project,
            'name',
            { projectId: project.id }
        );

    const rect =
        anchor.getBoundingClientRect();

    const popover =
        document.createElement(
            'div'
        );

    popover.className =
        'project-name-popover';

    popover.id =
        'projectNamePopover';

    popover.style.top =
        `${
            Math.min(
                window.innerHeight
              - 230,
                rect.bottom + 8
            )
        }px`;

    popover.style.left =
        `${
            Math.min(
                window.innerWidth
              - 356,
                Math.max(
                    16,
                    rect.left - 12
                )
            )
        }px`;

    popover.dataset.i18nMigrated = '';
    popover.innerHTML = `
        <h3>${escapeHtml(projectsText('nameEditor.title'))}</h3>

        <label>
          ${escapeHtml(projectsText('fields.name'))}

          <input
            id="projectNameInput"
            value="${escapeHtml(nameSession.displayedValue)}"
            autocomplete="off">
        </label>

        <div
          class="
            project-name-popover-actions
          ">
          <button
            class="button secondary"
            type="button"
            data-project-name-cancel>
            ${escapeHtml(i18nT('common:actions.cancel'))}
          </button>

          <button
            class="button primary"
            type="button"
            data-project-name-save>
            ${escapeHtml(i18nT('common:actions.save'))}
          </button>
        </div>
      `;

    document.body.appendChild(
        popover
    );

    const input =
        popover.querySelector(
            '#projectNameInput'
        );

    input.focus();
    input.select();

    const save = () =>
    {
        const resolved =
            resolveLocalizedFieldSession(
                input.value,
                nameSession,
                { clean: cleanEditFieldValue }
            );
        const value =
            resolved.value;

        if (!value)
        {
            showToast(projectsText('toasts.nameEmpty'), { translated: true });
            return;
        }

        updateProjectName(
            project.id,
            value
        );

        if (resolved.changed)
        {
            markBuiltInSampleFieldAuthored(project, 'name');
        }

        closeProjectNameOverlay();
        renderOpenProject();

        showToast(projectsText('toasts.nameUpdated'), { translated: true });
    };

    popover
        .querySelector(
            '[data-project-name-save]'
        )
        .addEventListener(
            'click',
            save
        );

    popover
        .querySelector(
            '[data-project-name-cancel]'
        )
        .addEventListener(
            'click',
            closeProjectNameOverlay
        );

    input.addEventListener(
        'keydown',
        event =>
        {
            if (
                event.key === 'Enter'
            )
            {
                event.preventDefault();
                save();
            }

            if (
                event.key === 'Escape'
            )
            {
                event.preventDefault();
                closeProjectNameOverlay();
            }
        }
    );

    bindPopoverDismissLifecycle(
        popover,
        anchor,
        closeProjectNameOverlay,
        {
            listenEscape: true,
            triggerSelector: '#editProjectTitle'
        }
    );
}

function closeProjectNameOverlay({ restoreFocus = false } = {})
{
    const popover = document.getElementById('projectNamePopover');
    abortPopoverDismissLifecycle(popover);
    popover?.remove();
    if (restoreFocus) document.getElementById('editProjectTitle')?.focus({ preventScroll: true });
}

// noun: people, photos, files, notes, places or sources.
function renderProjectOverviewCount(count, noun)
{
    return projectsText(`overview.counts.${noun}`, { count });
}

function renderOpenProject(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return renderOpenProjectWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'render', () => renderOpenProjectWithDiagnosticsBody(...args));
}

function renderOpenProjectWithDiagnosticsBody()
{
    appNavigationObserve();
    const project = currentProject();
    if (!project)
    {
        state.projectOpen = false;
        state.currentProjectId = null;
        renderStartup();
        return;
    }
    const projectTitle = projectDisplayField(project, 'name');
    const text = key => escapeHtml(projectsText(key));

    const projectPhotoCount =
        getProjectPhotos(
            project.id
        ).length;

    const projectFileCount =
        connectedFilesForProject(
            project.id
        ).length;

    const projectNoteCount =
        getProjectNotes(
            project.id
        ).length;
    const projectPlaceCount =
        projectPlaces(
            project.id
        ).length;
    const projectSourceCount =
        (sampleData.sources || [])
            .filter(source => source.projectId === project.id)
            .length;
    sidebar.innerHTML = `
        <div class="projects-open-sidebar" data-i18n-migrated>
        ${renderProjectsLogoLockup()}
        <nav class="project-library-nav" aria-label="${text('sidebar.navigation')}">
          <div class="side-section-title">${text('sidebar.navigation')}</div>
          <div class="side-nav">
            <button class="side-link" type="button" id="backToProjects">${icon.arrow}<span>${text('library.allProjects')}</span></button>
          </div>
        </nav>
        <div>
          <div class="side-section-title">${text('sidebar.project')}</div>
          <div class="side-nav">
            <button class="side-link ${state.openSide === 'overview' ? 'active' : ''}" type="button" data-open-side="overview">${icon.home}<span>${text('sidebar.overview')}</span></button>
            <button class="side-link ${state.openSide === 'activity' ? 'active' : ''}" type="button" data-open-side="activity">${icon.clock}<span>${text('activity.title')}</span></button>
            <button class="side-link ${state.openSide === 'settings' ? 'active' : ''}" type="button" data-open-side="settings">${icon.settings}<span>${text('sidebar.settings')}</span></button>
          </div>
        </div>
        <div class="sidebar-spacer"></div>
        </div>
      `;
    sidebar.querySelector('#backToProjects').addEventListener('click', () =>
    {
        runAfterProjectSettingsGuard(() =>
        {
            state.projectOpen = false; state.currentProjectId = null; state.activeModule = 'Projects'; render();
        });
    });
    sidebar.querySelectorAll('[data-open-side]').forEach(button => button.addEventListener('click', () =>
    {
        if (button.dataset.openSide === state.openSide) return;
        runAfterProjectSettingsGuard(() =>
        {
            state.openSide = button.dataset.openSide;
            persistProjectContinuation({ projectId: project.id, module: 'Projects', openedAt: new Date().toISOString() });
            renderOpenProject();
        });
    }));

    if (state.openSide === 'settings')
    {
        main.innerHTML = `<div class="project-settings-view" data-i18n-migrated>${renderProjectSettings(project)}</div>`;
        bindProjectSettingsControls();
        bindToasts(main);
        return;
    }

    projectSettingsDraft = null;

    main.innerHTML = state.openSide === 'settings' ? `
        <div class="page-grid open-project-page project-settings-page-grid" data-i18n-migrated>
          <section class="main-column project-settings-main">
            ${renderOpenProjectBody()}
          </section>
        </div>
      ` : `
        <div class="page-grid open-project-page project-wide-hero-page" data-i18n-migrated>
          <section class="main-column">
            <div class="project-hero${projectCoverImageSource(project) ? ' has-image-cover' : ''}"
              ${projectCoverImageSource(project) ? `style="${projectHeroCoverStyleAttribute(project)}"` : ''}>
              <div class="project-hero-layout">
                <div class="hero-content">
                  <div class="project-title-row-open">
                    <h1 data-user-content>${escapeHtml(projectTitle)}</h1>
                    <button class="project-title-edit" type="button" id="editProjectTitle" aria-label="${text('nameEditor.title')}">${icon.edit}</button>
                  </div>
                  <div class="meta-row project-hero-meta">
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(projectStatusLabel(project.status))}</span>
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(formatProjectCreated(project))}</span>
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(formatProjectModified(project, 'lastModified'))}</span>
                  </div>
                  <div class="project-desc" data-user-content>${escapeHtml(projectDisplayField(project, 'desc'))}</div>
                  <div
                    class="
                      stat-chips
                      app-chip-row
                      app-chip-row--on-accent
                    ">
                    <button data-i18n-skip class="app-chip app-chip--people" type="button" data-open-project-module="People">
                      ${escapeHtml(renderProjectOverviewCount(getProjectPeopleCount(project.id), 'people'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--photos" type="button" data-open-project-module="Albums">
                      ${escapeHtml(renderProjectOverviewCount(projectPhotoCount, 'photos'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--files" type="button" data-open-project-module="Archive" data-open-project-archive-view="files">
                      ${escapeHtml(renderProjectOverviewCount(projectFileCount, 'files'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--notes" type="button" data-open-project-module="Notes">
                      ${escapeHtml(renderProjectOverviewCount(projectNoteCount, 'notes'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--places" type="button" data-open-project-module="Places">
                      ${escapeHtml(renderProjectOverviewCount(projectPlaceCount, 'places'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--sources" type="button" data-open-project-module="Archive" data-open-project-archive-view="sources">
                      ${escapeHtml(renderProjectOverviewCount(projectSourceCount, 'sources'))}
                    </button>
                  </div>
                </div>
                <div class="project-hero-actions" aria-label="${text('hero.actions')}">
                  <button class="project-hero-action-button" type="button" disabled>${icon.import}<span>${text('library.importGedcom')}</span></button>
                  <button class="project-hero-action-button" type="button" data-toast="${text('hero.exportPlaceholder')}" data-toast-translated>${icon.export}<span>${text('hero.export')}</span></button>
                  <button class="project-hero-action-button danger" type="button" id="deleteProject">${icon.trash}<span>${text('hero.delete')}</span></button>
                </div>
              </div>
            </div>
            ${renderOpenProjectBody()}
            ${state.openSide === 'overview' ? renderProjectGedcomDropzone() : ''}
          </section>
          <aside class="right-column">
            ${renderOpenProjectInsightsCard(project)}
            ${renderOpenProjectOfflineCard(project)}
          </aside>
        </div>
      `;
    const hero = main.querySelector('.project-hero');
    if (hero?.clientWidth && hero?.clientHeight)
        projectCoverPreviewRatio = hero.clientWidth / hero.clientHeight;
    const gedcomDropzone = document.getElementById('openDropzone');
    gedcomDropzone?.addEventListener('dragover', event =>
    {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'none';
    });
    gedcomDropzone?.addEventListener('drop', event => event.preventDefault());
    main.querySelectorAll('[data-gedcom-activity-report]').forEach(button =>
        button.addEventListener('click', () => showGedcomImportResult(gedcomImportReports.get(project.id))));
    document.getElementById('deleteProject')?.addEventListener('click', () => openDeleteProjectConfirm(project.id));
    document.getElementById('editProjectTitle')?.addEventListener('click', event => openProjectNameOverlay(event.currentTarget, project));
    bindOpenProjectRightColumn();
    bindToasts(main);
}

function renderOpenProjectBody()
{
    const project = currentProject();
    if (state.openSide === 'settings')
    {
        return renderProjectSettings(project);
    }
    const activityTitle = escapeHtml(projectsText('activity.title'));
    if (state.openSide === 'activity')
    {
        return `<div class="panel activity-panel"><h2>${activityTitle}</h2><div class="panel-body">${renderActivityRows(null, { mode: 'activity' })}</div></div>`;
    }
    return `
        <div class="overview-grid">
          <div class="panel activity-panel"><h2>${activityTitle}</h2><div class="panel-body">${renderActivityRows(4, { mode: 'overview' })}
            <div class="project-activity-footer">
              <button class="text-action project-overview-link" type="button" data-open-side-main="activity">
                <span class="project-overview-link-text">${escapeHtml(projectsText('activity.viewAll'))}</span>
                <span class="project-overview-link-icon" aria-hidden="true">${icon.openlink}</span>
              </button>
            </div>
            </div>
            </div>
          <div class="module-shortcuts">
            ${[
                ['Family Tree', icon.tree, 'familyTree'],
                ['People', icon.people, 'people'],
                ['Geneograph', icon.whiteboard, 'geneograph'],
                ['Albums', icon.image, 'albums'],
                ['Archive', icon.file, 'archive'],
                ['Notes', icon.note, 'notes']
            ].map(([moduleName, svg, key]) => `<button class="shortcut-card" type="button" data-shortcut="${moduleName}">${svg}<strong>${escapeHtml(appShellModuleLabel(moduleName))}</strong><span>${escapeHtml(projectsText(`overview.shortcuts.${key}`))}</span></button>`).join('')}
          </div>
        </div>
      `;
}

function renderProjectGedcomDropzone()
{
    return `<div class="dropzone project-gedcom-dropzone" id="openDropzone" aria-disabled="true">${icon.import}<div><strong>${escapeHtml(projectsText('overview.importIntoProject'))}</strong><span>${escapeHtml(projectsText('overview.comingSoon'))}</span></div></div>`;
}

let projectSettingsDraft = null;

function getProjectSettingsDraft(project)
{
    if (!projectSettingsDraft || projectSettingsDraft.projectId !== project.id)
    {
        const nameSession = createLocalizedFieldSession('project', project, 'name', { projectId: project.id });
        const descriptionSession = createLocalizedFieldSession('project', project, 'desc', { projectId: project.id });
        projectSettingsDraft = {
            projectId: project.id,
            name: nameSession.displayedValue,
            description: descriptionSession.displayedValue,
            nameSession,
            descriptionSession,
            cover: resolvedProjectCoverStyle(project),
            coverSelection: {
                photoId: project.coverPhotoId || '',
                imageSrc: project.coverImageSrc || '',
                position: normalizeProjectCoverPosition(project.coverPosition)
            }
        };
    }
    return projectSettingsDraft;
}

function projectSettingsCoverSource(draft)
{
    if (!draft) return '';
    const presetSource = projectCoverPresetImageSource(draft.cover);
    if (presetSource) return presetSource;
    if (draft.cover !== 'photo') return '';
    return draft.coverSelection.coverImageSrc
        || draft.coverSelection.uploadDraft?.src
        || draft.coverSelection.imageSrc
        || (draft.coverSelection.photoId
            ? getPhoto(draft.coverSelection.photoId, { projectId: draft.projectId })?.src
            : '') || '';
}

function captureProjectSettingsFields()
{
    if (!projectSettingsDraft) return;
    projectSettingsDraft.name = main.querySelector('#settingsProjectName')?.value ?? projectSettingsDraft.name;
    projectSettingsDraft.description = main.querySelector('#settingsProjectDescription')?.value ?? projectSettingsDraft.description;
}

function projectSettingsHasUnsavedChanges()
{
    if (!state.projectOpen || state.activeModule !== 'Projects' || state.openSide !== 'settings' || !projectSettingsDraft) return false;
    const project = currentProject();
    if (!project || project.id !== projectSettingsDraft.projectId) return false;
    captureProjectSettingsFields();
    const draft = projectSettingsDraft;
    const savedPosition = normalizeProjectCoverPosition(project.coverPosition);
    const draftPosition = normalizeProjectCoverPosition(draft.coverSelection.position);
    return draft.name !== (draft.nameSession ? draft.nameSession.displayedValue : String(project.name || ''))
        || draft.description !== (draft.descriptionSession ? draft.descriptionSession.displayedValue : String(project.desc || ''))
        || draft.cover !== resolvedProjectCoverStyle(project)
        || (draft.cover === 'photo' && (draft.coverSelection.photoId || '') !== (project.coverPhotoId || ''))
        || (draft.cover === 'photo' && (draft.coverSelection.coverImageSrc || draft.coverSelection.imageSrc || '') !== (project.coverImageSrc || ''))
        || (draft.cover === 'photo' && Boolean(draft.coverSelection.uploadDraft))
        || draftPosition.x !== savedPosition.x
        || draftPosition.y !== savedPosition.y;
}

function updateProjectSettingsDirtyState()
{
    const dirty = projectSettingsHasUnsavedChanges();
    const actions = main.querySelector('.project-settings-page-actions');
    if (actions) actions.hidden = !dirty;
    updatePrototypeSessionUnloadGuard();
}

function runAfterProjectSettingsGuard(commit)
{
    if (!projectSettingsHasUnsavedChanges())
    {
        projectSettingsDraft = null;
        updateProjectSettingsDirtyState();
        commit();
        return;
    }
    const text = key => escapeHtml(projectsText(key));
    openModal(`<div class="modal project-settings-discard-modal" role="dialog" aria-modal="true" aria-labelledby="projectSettingsDiscardTitle" data-i18n-migrated>
        <div class="modal-header"><h2 id="projectSettingsDiscardTitle">${text('settings.unsaved.title')}</h2></div>
        <div class="modal-body"><p>${text('settings.unsaved.message')}</p></div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close title="${text('settings.unsaved.keepEditing')}"><span class="project-settings-action-label">${text('settings.unsaved.keepEditing')}</span></button>
          <button class="button danger" type="button" data-project-settings-discard title="${text('settings.unsaved.discard')}"><span class="project-settings-action-label">${text('settings.unsaved.discard')}</span></button>
          <button class="button primary" type="button" data-project-settings-save-leave title="${text('settings.unsaved.save')}"><span class="project-settings-action-label">${text('settings.unsaved.save')}</span></button>
        </div></div>`);
    modalBackdrop.querySelector('[data-project-settings-discard]')?.addEventListener('click', () =>
    {
        closeModal({ force: true });
        projectSettingsDraft = null;
        updateProjectSettingsDirtyState();
        commit();
    });
    modalBackdrop.querySelector('[data-project-settings-save-leave]')?.addEventListener('click', () =>
    {
        closeModal({ force: true });
        if (saveProjectSettings()) commit();
    });
    modalBackdrop.querySelector('[data-close]')?.focus();
}

function projectExamplePath(project)
{
    // The example path uses the stored name; it stands in for a file-system path.
    const safeTitle = String(project.name || '')
        .replace(/[^a-zA-Z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, ' ') || 'Family History';
    return { safeTitle, path: project.projectPath || `C:\\Users\\Username\\Documents\\GeneoGraph\\${safeTitle}.ggproj` };
}

// options: catalog keys, or { raw } for literal values such as date patterns.
function renderProjectSettingsSelect(id, labelKey, options)
{
    return `<div class="field project-settings-field project-settings-select-field">
                <label for="${id}">${escapeHtml(projectsText(labelKey))}</label>
                <select class="common-select" id="${id}" disabled>
                  ${options.map((option, index) => `<option${index ? '' : ' selected'}>${escapeHtml(option.raw ?? projectsText(option))}</option>`).join('')}
                </select>
                <span class="project-settings-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>`;
}

function renderProjectSettings(project)
{
    const draft = getProjectSettingsDraft(project);
    const coverStyle = draft.cover;
    const text = key => escapeHtml(projectsText(key));
    const projectPath = projectExamplePath(project).path;
    const lastBackup = project.lastBackupAt
        ? formatProjectDate(project.lastBackupAt)
        : projectsText('settings.location.noBackup');
    const coverStyleAttr = projectHeroPreviewStyleAttribute(coverStyle, projectSettingsCoverSource(draft), draft.coverSelection.position);
    const comingLater = `<span class="project-settings-coming-later">${text('comingLater')}</span>`;
    return `<div class="project-settings-page">
        <div class="project-settings-section-one">
          <section class="project-settings-section project-settings-card project-settings-identity-card">
            <h3>${text('settings.identity.title')}</h3>
            <div class="project-settings-section-body project-settings-identity-body">
              <div class="project-settings-form project-settings-identity-form">
                <div class="field project-settings-field"><label for="settingsProjectName">${text('fields.name')}</label>
                <input id="settingsProjectName" value="${escapeHtml(draft.name)}">
                </div>
                <div class="field project-settings-field project-settings-description-field"><label for="settingsProjectDescription">${text('fields.description')}</label>
                <textarea id="settingsProjectDescription">${escapeHtml(draft.description)}</textarea>
                </div>
              </div>
            </div>
          </section>
          <section class="project-settings-section project-settings-card project-settings-cover-card">
            <div class="project-settings-cover-heading"><h3>${text('cover.title')}</h3><button class="project-cover-reset" type="button" id="projectCoverReset" hidden>${text('cover.resetPosition')}</button></div>
            <div class="project-settings-section-body">
              <div class="project-cover-preview ${coverStyle === 'tree' ? 'tree' : 'has-image-cover'}" id="projectCoverPreview" style="${coverStyleAttr}" role="group" aria-label="${text('cover.positionHint')}"></div>
              <div class="project-cover-options" role="group" aria-label="${text('cover.style')}">
                <button class="project-cover-option ${coverStyle === 'paper' ? 'active' : ''}" type="button" data-cover-style="paper">${text('cover.styles.paper')}</button>
                <button class="project-cover-option ${coverStyle === 'tree' ? 'active' : ''}" type="button" data-cover-style="tree">${text('cover.styles.tree')}</button>
                <button class="project-cover-option ${coverStyle === 'golden-tree' ? 'active' : ''}" type="button" data-cover-style="golden-tree">${text('cover.styles.goldenTree')}</button>
                <button class="project-cover-option ${coverStyle === 'photo' ? 'active' : ''}" type="button" data-cover-photo>${text('cover.styles.photo')}</button>
              </div>
            </div>
          </section>
        </div>
        <div class="project-settings-section-two">
          <section class="project-settings-section project-settings-local-card">
            <h3>${text('settings.location.title')}</h3>
            <div class="project-settings-section-body project-location-body">
              <div class="project-location-summary">
                ${project.id === 'p1' ? `<span class="project-location-status">${text('settings.location.sampleProject')}</span>` : ''}
                <span class="project-settings-explainer">${text('settings.location.examplePath')}</span>
              </div>
              <div class="project-location-path" data-user-content title="${escapeHtml(projectPath)}">${escapeHtml(projectPath)}</div>
              <div class="project-location-meta">
                <div class="project-settings-kv"><span>${text('settings.location.lastBackup')}</span><span>${escapeHtml(lastBackup)}</span></div>
              </div>
              <div class="project-location-actions">
                <button class="button secondary project-settings-unavailable" type="button" id="viewProjectFolder" disabled title="${text('settings.location.viewFolderUnavailable')}">${icon.folder}<span class="project-location-action-label">${text('settings.location.viewFolder')}</span></button>
                <button class="button secondary project-settings-demo" type="button" id="moveProjectLocation" title="${text('settings.location.moveDemo')}: ${text('settings.location.moveUnavailable')}">${icon.movefolder}<span class="project-location-action-label">${text('settings.location.moveDemo')}</span></button>
                <button class="button secondary project-settings-unavailable" type="button" id="createProjectBackup" title="${text('settings.location.createBackup')}: ${text('settings.location.backupUnavailable')}">${icon.file}<span class="project-location-action-label">${text('settings.location.createBackup')}</span></button>
              </div>
            </div>
          </section>
          <section class="project-settings-section project-settings-cloud-card">
            <div class="project-settings-section-heading"><h3>${text('settings.cloud.title')}</h3>${comingLater}</div>
            <div class="project-settings-section-body project-cloud-body">
              ${renderProjectCloudSyncStatus()}
            </div>
          </section>
        </div>
        <section class="project-settings-section project-settings-full-card">
          <div class="project-settings-section-heading"><h3>${text('settings.privacy.title')}</h3>${comingLater}</div>
          <div class="project-settings-section-body">
            <div class="project-privacy-grid">
              ${renderProjectSettingsSelect('settingsLivingProtection', 'settings.privacy.livingProtection', ['settings.privacy.on', 'settings.privacy.off'])}
              ${renderProjectSettingsSelect('settingsPublishLiving', 'settings.privacy.publishLiving', ['settings.privacy.hideByDefault', 'settings.privacy.anonymizeNames', 'settings.privacy.includeWithWarning'])}
              ${renderProjectSettingsSelect('settingsPrivateNotes', 'settings.privacy.privateNotes', ['settings.privacy.excludeByDefault', 'settings.privacy.includeWithWarning'])}
              ${renderProjectSettingsSelect('settingsDateFormat', 'settings.privacy.dateFormat', [{ raw: 'DD MMM YYYY' }, { raw: 'DD.MM.YYYY' }, { raw: 'YYYY-MM-DD' }])}
            </div>
          </div>
        </section>
        <div class="project-settings-actions project-settings-page-actions" hidden><button class="button secondary" type="button" id="resetProjectSettings">${text('settings.reset')}</button><button class="button primary" type="button" id="saveProjectSettings">${text('settings.save')}</button></div>
      </div>`;
}


function bindProjectSettingsControls()
{
    if (state.openSide !== 'settings') return;
    main.querySelector('#saveProjectSettings')?.addEventListener('click', saveProjectSettings);
    main.querySelector('#resetProjectSettings')?.addEventListener('click', () => { projectSettingsDraft = null; updateProjectSettingsDirtyState(); renderOpenProject(); });
    main.querySelectorAll('#settingsProjectName, #settingsProjectDescription').forEach(control =>
        control.addEventListener('input', updateProjectSettingsDirtyState));
    updateProjectSettingsDirtyState();
    main.querySelector('#moveProjectLocation')?.addEventListener('click', openMoveProjectModal);
    main.querySelector('#createProjectBackup')?.addEventListener('click', () => showToast(projectsText('settings.location.backupUnavailable'), { translated: true }));
    const coverPreview = main.querySelector('#projectCoverPreview');
    bindProjectCoverPositioner(coverPreview, {
        getSource: () => projectSettingsCoverSource(projectSettingsDraft),
        getPosition: () => projectSettingsDraft?.coverSelection?.position,
        onChange: position =>
        {
            if (!projectSettingsDraft || !coverPreview?.isConnected) return;
            projectSettingsDraft.coverSelection.position = position;
            updateProjectCoverPreview(coverPreview, projectSettingsDraft.cover, projectSettingsCoverSource(projectSettingsDraft), position);
            updateProjectSettingsDirtyState();
        },
        resetButton: main.querySelector('#projectCoverReset')
    });
    main.querySelectorAll('[data-cover-style]').forEach(button => button.addEventListener('click', () =>
    {
        captureProjectSettingsFields();
        projectSettingsDraft.cover = button.dataset.coverStyle;
        projectSettingsDraft.coverSelection.position = { x: 50, y: 50 };
        renderOpenProject();
    }));
    main.querySelector('[data-cover-photo]')?.addEventListener('click', () =>
        openProjectCoverPhotoPicker(currentProjectId(), {
            selection: projectSettingsDraft.coverSelection,
            onSelect: selection =>
            {
                captureProjectSettingsFields();
                projectSettingsDraft.cover = 'photo';
                projectSettingsDraft.coverSelection = selection;
                renderOpenProject();
            }
        }));
}


function saveProjectSettings()
{
    const project =
        currentProject();

    const draft =
        getProjectSettingsDraft(
            project
        );

    const nameControl =
        main.querySelector(
            '#settingsProjectName'
        );

    const descriptionControl =
        main.querySelector(
            '#settingsProjectDescription'
        );

    const resolvedName =
        resolveLocalizedFieldSession(
            nameControl ? nameControl.value : draft.name,
            draft.nameSession,
            { clean: cleanEditFieldValue }
        );

    const name = resolvedName.value;

    const resolvedDescription =
        resolveLocalizedFieldSession(
            descriptionControl ? descriptionControl.value : draft.description,
            draft.descriptionSession,
            { clean: cleanEditFieldValue }
        );

    const description =
        resolvedDescription.value;

    if (!name)
    {
        showToast(projectsText('toasts.nameEmpty'), { translated: true });
        nameControl?.focus();
        return false;
    }

    if (draft.cover === 'photo')
    {
        if (!commitProjectCoverSelection(project.id, draft.coverSelection))
        {
            showToast(projectsText('toasts.chooseCoverPhoto'), { translated: true });
            main.querySelector('[data-cover-photo]')?.focus();
            return false;
        }
    }
    else setProjectCover(project.id, draft.cover, { position: draft.coverSelection.position });

    updateProjectName(
        project.id,
        name
    );

    if (resolvedName.changed) markBuiltInSampleFieldAuthored(project, 'name');
    project.desc = description;
    if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(project, 'desc');

    projectSettingsDraft = null;
    updateProjectSettingsDirtyState();
    renderOpenProject();

    showToast(projectsText('toasts.settingsSaved'), { translated: true });
    return true;
}

function openMoveProjectModal()
{
    const project = currentProject();
    if (!project) return;
    const { safeTitle, path: currentPath } = projectExamplePath(project);
    const text = key => escapeHtml(projectsText(key));
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="moveProjectTitle" data-i18n-migrated>
        <div class="modal-header"><div><h2 id="moveProjectTitle">${text('move.title')}</h2><p>${text('settings.location.moveUnavailable')}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="modal-body form-grid">
          <div class="field"><label>${text('move.current')}</label><input value="${escapeHtml(currentPath)}" disabled></div>
          <div class="field"><label for="newProjectLocation">${text('move.new')}</label><input id="newProjectLocation" value="C:\\Users\\Username\\Documents\\GeneoGraph\\Moved projects\\${escapeHtml(safeTitle)}.ggproj" disabled></div>
          <div class="project-location-note">${text('move.note')}</div>
        </div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button primary" type="button" id="confirmMoveProject" disabled>${text('move.title')}</button></div>
      </div>`);
}


function renderStartupCreateTile()
{
    const text = key => escapeHtml(projectsText(key));
    return `
        <div class="library-create-tile" data-project-create-tile>
          <button class="library-create-primary" type="button" data-startup-create>
            <span class="library-create-icon" aria-hidden="true">${icon.plus}</span>
            <span class="library-create-copy"><strong>${text('library.createTree')}</strong><span>${text('library.createTreeHint')}</span></span>
          </button>
          <div class="library-create-secondary">
            <button class="library-import-action" type="button" disabled title="${text('library.fileImportUnavailable')}">${icon.import}${text('library.chooseFile')}</button>
          </div>
        </div>
      `;
}

function renderProjectCollection(
    list
)
{
    const cls =
        state.viewMode === 'grid'
            ? 'project-grid'
            : 'project-list';

    return `
        <div class="${cls}" data-i18n-migrated>
          ${list
                .map(renderProjectCard)
                .join('')}

          ${renderStartupCreateTile()}
        </div>
      `;
}

function renderProjectCard(project)
{
    const coverStyle = resolvedProjectCoverStyle(project);

    const coverClass =
        coverStyle === 'tree'
            ? 'tree'
            : '';

    const coverStyleAttr =
        projectCoverStyleAttribute(
            coverStyle,
            projectCoverImageSource(project),
            project.coverPosition
        );
    const peopleCountLabel =
        formatProjectPeopleCount(
            project.id
        );
    const projectName = projectDisplayField(project, 'name');
    const openLabel = escapeHtml(projectsText('card.openProject', { name: projectName }));
    return `
        <article class="project-card ${state.viewMode === 'list' ? 'list-card' : ''}" data-project-id="${escapeHtml(project.id)}">
          <div
            class="project-cover ${coverClass}"
            style="${coverStyleAttr}">
            <div class="project-cover-shade" aria-hidden="true"></div>
            <h3 class="project-cover-title" data-user-content>${escapeHtml(projectName)}</h3>
          </div>
          <button class="project-card-open-area" type="button" data-open="${escapeHtml(project.id)}" aria-label="${openLabel}" title="${escapeHtml(projectName)}"></button>
          <button class="project-more" type="button" data-menu="${escapeHtml(project.id)}" aria-label="${escapeHtml(projectsText('card.moreActions', { name: projectName }))}">${icon.more}</button>
          <div class="project-body">
            <div class="project-title-row">
              <h3 title="${escapeHtml(projectName)}" data-user-content>
                ${escapeHtml(projectName)}
              </h3>
            </div>
            <div class="project-meta">
              <span title="${escapeHtml(peopleCountLabel)}">
                ${icon.peoplegroup}
                ${escapeHtml(
                    peopleCountLabel
                )}
              </span>
            </div>
            <div class="modified" title="${escapeHtml(formatProjectModified(project))}">${escapeHtml(formatProjectModified(project))}</div>
          </div>
          <div class="project-footer"><button class="small-open" type="button" data-open="${escapeHtml(project.id)}" aria-label="${openLabel}">${escapeHtml(projectsText('card.open'))}</button></div>
        </article>
      `;
}

function renderStartupRecentActivityCard()
{
    for (const key of [...recentActivityRenderedGroups.keys()])
    {
        if (key.startsWith('startup:')) recentActivityRenderedGroups.delete(key);
    }

    const groups = typeof groupProjectActivity === 'function'
        ? groupProjectActivity(sampleData.activity).slice(0, 3)
        : [];

    if (!groups.length)
    {
        return `
            <div class="right-card" data-i18n-migrated>
              <h2>${escapeHtml(projectsText('activity.title'))}</h2>
              <div class="project-activity-empty compact">
                <strong>${escapeHtml(projectsText('activity.empty'))}</strong>
                <span>${escapeHtml(projectsText('activity.emptyHint'))}</span>
              </div>
            </div>
        `;
    }

    return `
        <div class="right-card" data-i18n-migrated>
          <h2>${escapeHtml(projectsText('activity.title'))}</h2>

          <div
            class="
              startup-action-list
            ">

            ${groups
                .map(group =>
                {
                    const copy = formatActivityGroupCopy(group);
                    const projectName = projectActivityProjectName(group.projectId, group.projectName || '');
                    const date = formatProjectDate(group.occurredAt);
                    const lookupKey = `startup:${group.id}`;
                    recentActivityRenderedGroups.set(lookupKey, group);
                    const ariaLabel = `${copy.title}${projectName ? `, ${projectName}` : ''}${copy.detail ? `, ${copy.detail}` : ''}`;

                    if (!copy.isClickable)
                    {
                        return `
                  <div
                    class="
                      startup-action-row
                      startup-activity-row
                      is-unavailable
                    "
                    aria-disabled="true">

                    <span
                      class="
                        startup-action-icon
                        ${escapeHtml(copy.tone)}
                      ">
                      ${copy.iconSvg}
                    </span>

                    <span
                      class="
                        startup-action-copy
                      ">

                      <strong data-user-content>
                        ${escapeHtml(copy.title)}
                      </strong>

                      <span
                        class="
                          startup-action-project
                        "
                        data-user-content>
                        ${escapeHtml(projectName)}
                      </span>

                      <span data-user-content>
                        ${escapeHtml(copy.detail)} · ${escapeHtml(date)}
                      </span>
                    </span>
                  </div>
                `;
                    }

                    return `
                  <button
                    class="
                      startup-action-row
                      startup-activity-row
                    "
                    type="button"
                    data-startup-activity-key="${escapeHtml(lookupKey)}"
                    data-i18n-skip aria-label="${escapeHtml(ariaLabel)}">

                    <span
                      class="
                        startup-action-icon
                        ${escapeHtml(copy.tone)}
                      ">
                      ${copy.iconSvg}
                    </span>

                    <span
                      class="
                        startup-action-copy
                      ">

                      <strong data-user-content>
                        ${escapeHtml(copy.title)}
                      </strong>

                      <span
                        class="
                          startup-action-project
                        "
                        data-user-content>
                        ${escapeHtml(projectName)}
                      </span>

                      <span data-user-content>
                        ${escapeHtml(copy.detail)} · ${escapeHtml(date)}
                      </span>
                    </span>

                    <span
                      class="
                        startup-activity-chevron
                      "
                      aria-hidden="true">
                      ›
                    </span>
                  </button>
                `;
                })
                .join('')}
          </div>
        </div>
      `;
}

function renderOfflineProjectsCard()
{
    const text = key => escapeHtml(projectsText(key));
    return `<div class="right-card offline-project-card"><div class="offline-card-titlebar"><h2>${text('sync.title')}</h2><span class="project-settings-coming-later">${text('comingLater')}</span></div><div class="offline-card-body">
        <div class="offline-card-main"><div class="sync-icon offline-icon">${icon.syncoffline}</div><div><strong>${text('sync.localTitle')}</strong><span>${text('sync.localMessage')}</span></div></div>
        <div class="offline-card-footer"><span>${text('sync.enableHint')}</span></div>
      </div></div>`;
}

function bindStartupRightColumn()
{
    main.querySelectorAll('[data-startup-activity-key]').forEach(row =>
    {
        const trigger = () =>
        {
            const group = recentActivityRenderedGroups.get(row.dataset.startupActivityKey || '');
            if (group && typeof executeProjectActivityAction === 'function')
            {
                executeProjectActivityAction(group);
            }
        };
        row.addEventListener('click', event =>
        {
            event.stopPropagation();
            trigger();
        });
        row.addEventListener('keydown', event =>
        {
            if (event.key === 'Enter' || event.key === ' ')
            {
                event.preventDefault();
                event.stopPropagation();
                trigger();
            }
        });
    });
    main.querySelectorAll('[data-startup-open-module]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            event.stopPropagation();
            openStartupProjectModule(row.dataset.startupProject || '', row.dataset.startupOpenModule || 'Projects');
        });
        row.addEventListener('keydown', event =>
        {
            if (event.key === 'Enter' || event.key === ' ')
            {
                event.preventDefault();
                event.stopPropagation();
                openStartupProjectModule(row.dataset.startupProject || '', row.dataset.startupOpenModule || 'Projects');
            }
        });
    });
    bindToasts(main);
}

function openStartupProjectModule(projectId, moduleName)
{
    navigateToProjectModule(projectId, moduleName);
}

function renderOpenProjectInsightsCard(project)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return renderOpenProjectInsightsCardWithDiagnosticsBody(project);
    const trace = appPerf.currentDetailed('Projects');
    if (!trace) return renderOpenProjectInsightsCardWithDiagnosticsBody(project);
    const result = appPerf.measure(trace, 'analysis', () => renderOpenProjectInsightsCardWithDiagnosticsBody(project));
    return result;
}

function renderOpenProjectInsightsCardWithDiagnosticsBody(project)
{
    const projectPhotos = getProjectPhotos(project.id);
    const unsortedPhotos = projectPhotos.filter(photo => !(photo.albumIds || []).length).length;
    const placeCleanup = placeReviewPlaceCount(project.id);
    const insights = typeof getProjectInsightsSnapshot === 'function'
        ? getProjectInsightsSnapshot(project.id, { scheduleIfMissing: true })
        : null;
    const insightText = (key, options) => projectsText(`insights.${key}`, options);
    const reviewItem = (detailKey, options) => ({
        attr: 'data-open-project-review-severity="all"',
        icon: icon.people,
        tone: 'people',
        title: insightText('review.title'),
        detail: insightText(detailKey, options)
    });

    const items = [];
    if (insights && insights.status === 'error')
    {
        items.push({
            attr: 'data-open-project-review-severity="all"',
            icon: icon.warning || icon.people,
            tone: 'events',
            title: insightText('review.failedTitle'),
            detail: insightText('review.failed')
        });
    }
    else if (!insights || !insights.hasCompletedScan)
    {
        items.push(reviewItem('review.checking'));
    }
    else
    {
        if (insights.counts.contradictions > 0)
        {
            items.push({
                attr: 'data-open-project-review-severity="contradiction"',
                icon: icon.warning || icon.people,
                tone: 'events',
                title: insightText('review.contradictionsTitle'),
                detail: insightText('review.contradictions', { count: insights.counts.contradictions })
            });
        }
        if (insights.counts.warnings > 0)
        {
            items.push({
                attr: 'data-open-project-review-severity="warning"',
                icon: icon.people,
                tone: 'people',
                title: insightText('review.warningsTitle'),
                detail: insightText('review.warnings', { count: insights.counts.warnings })
            });
        }
        if (insights.counts.contradictions === 0 && insights.counts.warnings === 0)
        {
            if (insights.status !== 'current')
            {
                items.push(reviewItem('review.updating'));
            }
            else
            {
                const qualifiers = [];
                if (insights.counts.dismissed > 0) qualifiers.push(insightText('review.dismissed', { count: insights.counts.dismissed }));
                if (insights.counts.disabledRules > 0) qualifiers.push(insightText('review.rulesDisabled', { count: insights.counts.disabledRules }));
                items.push({
                    attr: 'data-open-project-review-severity="all"',
                    icon: icon.check || icon.people,
                    tone: 'people',
                    positive: true,
                    title: insightText('review.clearTitle'),
                    detail: qualifiers.length
                        ? insightText('review.clearWithQualifiers', { qualifiers: qualifiers.join(' · ') })
                        : insightText('review.clear')
                });
            }
        }
        else if (insights.status === 'stale')
        {
            items.push(reviewItem('review.updating'));
        }
    }

    items.push(placeCleanup
        ? {
            attr: 'data-open-project-places-review',
            icon: icon.mapPin,
            tone: 'places',
            title: insightText('places.title'),
            detail: insightText('places.needReview', { count: placeCleanup })
        }
        : {
            attr: 'data-open-project-module="Places"',
            icon: icon.mapPin,
            tone: 'places',
            positive: true,
            title: insightText('places.clearTitle'),
            detail: insightText('places.clear')
        });

    items.push(unsortedPhotos
        ? {
            attr: 'data-open-project-module="Albums"',
            icon: icon.image,
            tone: 'photos',
            title: insightText('photos.title'),
            detail: insightText('photos.unsorted', { count: unsortedPhotos })
        }
        : {
            attr: 'data-open-project-module="Albums"',
            icon: icon.image,
            tone: 'photos',
            positive: true,
            title: insightText('photos.clearTitle'),
            detail: insightText('photos.clear')
        });

    return `<div class="right-card"><h2 class="project-insights-heading"><span aria-hidden="true">${icon.tip}</span>${escapeHtml(insightText('title'))}</h2><div class="startup-action-list">
        ${items.map(item => `<button class="startup-action-row project-insight-row ${item.positive ? 'is-positive' : ''}" type="button" ${item.attr} aria-label="${escapeHtml(item.title)}">
          <div class="startup-action-icon ${item.tone}">${item.icon}</div>
          <div class="startup-action-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span></div>
          <span class="project-insight-chevron" aria-hidden="true">${icon.chevron}</span>
        </button>`).join('')}
      </div></div>`;
}

function renderProjectCloudSyncStatus()
{
    return `<div class="offline-card-main"><div class="sync-icon offline-icon">${icon.syncoffline}</div><div><strong>${escapeHtml(projectsText('sync.offlineTitle'))}</strong><span>${escapeHtml(projectsText('sync.offlineMessage'))}</span></div></div>`;
}

function renderOpenProjectOfflineCard(project)
{
    const text = key => escapeHtml(projectsText(key));
    return `<div class="right-card offline-project-card">
        <div class="offline-card-titlebar"><h2>${text('sync.title')}</h2><span class="project-settings-coming-later">${text('comingLater')}</span></div>
        <div class="offline-card-body">
          ${renderProjectCloudSyncStatus()}
        <button class="offline-card-learn text-action project-overview-link" type="button" data-toast="${text('sync.helpPlaceholder')}" data-toast-translated>
          <span class="project-overview-link-text">${text('sync.learnMore')}</span>
          <span class="project-overview-link-icon" aria-hidden="true">${icon.openlink}</span>
        </button>
        </div>
      </div>`;
}

function bindOpenProjectRightColumn()
{
    const openModule = element =>
    {
        const moduleName = element.dataset.openProjectModule;
        if (!moduleName) return;
        const archiveView = element.dataset.openProjectArchiveView;
        if (moduleName === 'Archive' && (archiveView === 'files' || archiveView === 'sources'))
        {
            state.archiveView = archiveView;
        }
        navigateToProjectModule(currentProjectId(), moduleName);
    };
    main.querySelectorAll('[data-open-project-review-severity]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            if (typeof openPeopleReviewCenter === 'function')
            {
                openPeopleReviewCenter({
                    projectId: currentProjectId(),
                    severity: button.dataset.openProjectReviewSeverity || 'all'
                });
            }
        });
    });
    main.querySelector('[data-open-project-places-review]')?.addEventListener('click', () =>
    {
        state.placesView = 'review';
        navigateToProjectModule(currentProjectId(), 'Places');
    });
    main.querySelectorAll('[data-open-project-module]').forEach(element =>
    {
        element.addEventListener('click', event =>
        {
            event.stopPropagation();
            openModule(element);
        });
        element.addEventListener('keydown', event =>
        {
            if (event.key === 'Enter' || event.key === ' ')
            {
                event.preventDefault();
                event.stopPropagation();
                openModule(element);
            }
        });
    });
    main.querySelectorAll('[data-shortcut]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            navigateToProjectModule(currentProjectId(), button.dataset.shortcut);
        });
    });
    main.querySelectorAll('[data-open-side-main]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            state.openSide = button.dataset.openSideMain;
            persistProjectContinuation({ projectId: currentProjectId(), module: 'Projects', openedAt: new Date().toISOString() });
            renderOpenProject();
        });
    });
    main.querySelectorAll('[data-activity-toggle]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            const lookupKey = button.dataset.activityToggle || '';
            const group = recentActivityRenderedGroups.get(lookupKey);
            if (!group) return;
            if (recentActivityUiState.expandedGroupIds.has(group.id))
                recentActivityUiState.expandedGroupIds.delete(group.id);
            else
                recentActivityUiState.expandedGroupIds.add(group.id);
            renderOpenProject();
            requestAnimationFrame(() =>
                main.querySelector(`[data-activity-toggle="${CSS.escape(lookupKey)}"]`)?.focus({ preventScroll: true })
            );
        });
    });
    main.querySelectorAll('[data-activity-exec]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            const group = recentActivityRenderedGroups.get(button.dataset.activityExec || '');
            if (group && typeof executeProjectActivityAction === 'function')
            {
                executeProjectActivityAction(group);
            }
        });
    });
    main.querySelectorAll('[data-activity-child]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            const group = recentActivityRenderedGroups.get(button.dataset.activityChild || '');
            const childIndex = Number(button.dataset.activityChildIndex);
            if (group && Number.isInteger(childIndex) && typeof executeProjectActivityAction === 'function')
            {
                executeProjectActivityAction(group, childIndex);
            }
        });
    });
    main.querySelector('[data-activity-show-more]')?.addEventListener('click', () =>
    {
        recentActivityUiState.tabLimit += 10;
        renderOpenProject();
        requestAnimationFrame(() =>
            main.querySelector('[data-activity-show-more]')?.focus({ preventScroll: true })
        );
    });
}


function renderActivityRows(limit = null, { mode = 'overview' } = {})
{
    const projectId = currentProjectId();
    syncRecentActivityUiProject(projectId);
    for (const key of [...recentActivityRenderedGroups.keys()])
    {
        if (key.startsWith('project:')) recentActivityRenderedGroups.delete(key);
    }

    const groups = typeof groupProjectActivity === 'function'
        ? groupProjectActivity(sampleData.activity, { projectId })
        : [];
    if (!groups.length)
    {
        return `<div class="project-activity-empty"><strong>${escapeHtml(projectsText('activity.empty'))}</strong><span>${escapeHtml(projectsText('activity.emptyHint'))}</span></div>`;
    }

    const cap = mode === 'activity' ? recentActivityUiState.tabLimit : (limit || 4);
    const visible = groups.slice(0, cap);

    const rowsHtml = visible.map(group =>
    {
        const copy = formatActivityGroupCopy(group);
        const lookupKey = `project:${group.id}`;
        recentActivityRenderedGroups.set(lookupKey, group);
        const timeText = formatProjectDate(group.occurredAt);

        if (copy.isExpandable)
        {
            const isExpanded = recentActivityUiState.expandedGroupIds.has(group.id);
            const panelId = `activity-children-${lookupKey.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
            const childrenHtml = isExpanded
                ? `<div class="project-activity-children" id="${escapeHtml(panelId)}" role="region" aria-label="${escapeHtml(copy.title)}">
                    ${group.items.map((child, childIndex) =>
                    {
                        if (child.available)
                        {
                            return `<button class="project-activity-child" type="button" data-activity-child="${escapeHtml(lookupKey)}" data-activity-child-index="${childIndex}">
                                <span class="project-activity-child-label" data-user-content>${escapeHtml(child.label)}</span>
                                <span class="project-activity-child-chevron" aria-hidden="true">›</span>
                            </button>`;
                        }
                        return `<div class="project-activity-child is-unavailable" aria-disabled="true">
                            <span class="project-activity-child-label" data-user-content>${escapeHtml(child.label)}</span>
                            <span class="project-activity-badge-deleted">${escapeHtml(projectsText('activity.deleted'))}</span>
                        </div>`;
                    }).join('')}
                </div>`
                : '';

            return `<div class="project-activity-group ${isExpanded ? 'is-expanded' : ''}">
                <button class="project-activity-row is-expandable" type="button" data-activity-toggle="${escapeHtml(lookupKey)}" aria-expanded="${isExpanded ? 'true' : 'false'}" aria-controls="${escapeHtml(panelId)}">
                    <span class="project-activity-icon ${escapeHtml(copy.tone)}">${copy.iconSvg}</span>
                    <span class="project-activity-copy"><strong data-user-content>${escapeHtml(copy.title)}</strong><span data-user-content>${escapeHtml(copy.detail)}</span></span>
                    <span class="project-activity-meta">
                        <span class="project-activity-time">${escapeHtml(timeText)}</span>
                        <span class="project-activity-chevron" aria-hidden="true">${icon.chevron}</span>
                    </span>
                </button>
                ${childrenHtml}
            </div>`;
        }

        if (copy.isClickable)
        {
            return `<div class="project-activity-group">
                <button class="project-activity-row" type="button" data-activity-exec="${escapeHtml(lookupKey)}">
                    <span class="project-activity-icon ${escapeHtml(copy.tone)}">${copy.iconSvg}</span>
                    <span class="project-activity-copy"><strong data-user-content>${escapeHtml(copy.title)}</strong><span data-user-content>${escapeHtml(copy.detail)}</span></span>
                    <span class="project-activity-time">${escapeHtml(timeText)}</span>
                </button>
            </div>`;
        }

        return `<div class="project-activity-group">
            <div class="project-activity-row is-unavailable" aria-disabled="true">
                <span class="project-activity-icon ${escapeHtml(copy.tone)}">${copy.iconSvg}</span>
                <span class="project-activity-copy"><strong data-user-content>${escapeHtml(copy.title)}</strong><span data-user-content>${escapeHtml(copy.detail)}</span></span>
                <span class="project-activity-time">${escapeHtml(timeText)}</span>
            </div>
        </div>`;
    }).join('');

    const paginationHtml = mode === 'activity' && groups.length > 10
        ? `<div class="project-activity-pagination">
            <span class="project-activity-count">${escapeHtml(projectsText('activity.showing', { shown: visible.length, total: groups.length }))}</span>
            ${visible.length < groups.length ? `<button class="button secondary small" type="button" data-activity-show-more>${escapeHtml(projectsText('activity.showMore'))}</button>` : ''}
        </div>`
        : '';

    return `<div class="project-activity-list">${rowsHtml}</div>${paginationHtml}`;
}

