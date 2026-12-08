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
    sidebar.innerHTML = `
        <div class="logo-lockup">
          <div class="large-logo">${icon.logo}</div>
          <div class="logo-text">
            <strong data-i18n-skip>GeneoGraph</strong>
            <span>Family history workspace</span>
          </div>
        </div>
        <div class="button-stack">
          <button class="button primary full" type="button" id="createProject">${icon.plus} Create family tree</button>
          <button class="button secondary full" type="button" id="importGedcom">${icon.import} Import GEDCOM</button>
          <button class="button secondary full project-file-unavailable" type="button" disabled title="${escapeHtml(t('File import is unavailable in this prototype.'))}">${icon.folder} Open project</button>
        </div>
        <div class="sidebar-spacer"></div>
        <div class="tip-card">
          <div class="tip-title">${icon.tip} Tip of the day</div>
          <p>${escapeHtml(t('Start a project to keep your family history and research together.'))}</p>
          <button class="text-action tip-link" type="button" data-toast="Learning center is outside this prototype.">
            <span class="tip-link-text">Learn more</span>
            <span class="tip-link-icon" aria-hidden="true">${icon.openlink}</span>
          </button>
        </div>
      `;
    sidebar.querySelector('#createProject').addEventListener('click', openCreateModal);
    sidebar.querySelector('#importGedcom').addEventListener('click', () => openImportModal());
    bindToasts(sidebar);

    replaceSharedSearchMarkup(main, `
        <div class="page-grid startup-page">
          <section class="main-column">
            <div class="header-row">
              <div class="title"><h1 class="app-page-title">${escapeHtml(t('Welcome back!'))}</h1><p>${escapeHtml(t('Here you can create, open, and manage your family-history projects.'))}</p></div>
            </div>
            <div class="toolbar">
              <div class="toolbar-left">
                <label class="app-search-field" aria-label="Search projects">${icon.search}<input id="projectSearch" type="search" placeholder="Search projects..." value="${escapeHtml(state.search)}"></label>
              </div>
              <div class="toolbar-right">
                ${renderAppSortControl({
                    id: 'sortProjects',
                    field: state.sort,
                    direction: state.sortDirection,
                    ariaLabel: 'Sort projects',
                    options: APP_SORT_OPTIONS.projects,
                    className: 'projects-sort-field'
                })}
                <button class="toolbar-button ${state.viewMode === 'grid' ? 'active' : ''}" type="button" data-view="grid" aria-label="Grid view" aria-pressed="${state.viewMode === 'grid'}">${icon.grid}</button>
                <button class="toolbar-button ${state.viewMode === 'list' ? 'active' : ''}" type="button" data-view="list" aria-label="List view" aria-pressed="${state.viewMode === 'list'}">${icon.list}</button>
              </div>
            </div>
            ${renderStartupProjectsHeading(
                projects.length,
                totalProjects,
                Boolean(searchQuery)
            )}

            ${projects.length
                ? renderProjectCollection(
                    projects
                )
                : renderStartupProjectEmpty(
                    searchQuery,
                    totalProjects
                )}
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
    localizeUI(
        sidebar,
        {
            suppressObserverReplay: true
        }
    );

    localizeUI(
        main,
        {
            suppressObserverReplay: true
        }
    );
}

function renderStartupContinuation(context)
{
    return `<section class="startup-continue" aria-label="Continue where you left off">
        <span class="startup-continue-icon" aria-hidden="true">${context.icon}</span>
        <div class="startup-continue-copy">
          <span class="startup-continue-eyebrow">${escapeHtml(t('Continue where you left off'))}</span>
          <strong>${escapeHtml(context.project.name)}</strong>
          <span class="startup-continue-context">${escapeHtml(t(context.module))} · ${escapeHtml(formatContinuationOpenedAt(context.openedAt))}</span>
        </div>
        <button class="startup-continue-action" type="button" data-continue-project="${escapeHtml(context.project.id)}" data-continue-module="${escapeHtml(context.module)}">
          <span>${escapeHtml(t('Continue'))}</span>${icon.chevron}
        </button>
      </section>`;
}

function renderStartupProjectsHeading(visibleCount, totalCount, searchActive)
{
    const title = searchActive ? t('Search results') : t('All projects');
    const count = searchActive
        ? `${visibleCount} of ${formatProjectCount(totalCount)}`
        : formatProjectCount(totalCount);
    return `<div class="startup-projects-heading">
        <h2>${escapeHtml(title)}</h2>
        <span class="startup-projects-count">${escapeHtml(count)}</span>
      </div>`;
}

function renderStartupProjectEmpty(searchQuery, totalProjects)
{
    if (!totalProjects)
    {
        return `
          <section
            class="
              startup-project-empty
              is-library-empty">

            <div class="startup-project-empty-copy">

              <div class="startup-project-empty-title">

                <span class="startup-project-empty-title-icon"
                  aria-hidden="true">
                  ${icon.folder}
                </span>

                <h3>
                  ${escapeHtml(
                        t('No projects yet')
                    )}
                </h3>
              </div>

              <p>
                ${escapeHtml(
                    t(
                        'Create a project'
                    )
                )}
                <br>
                ${escapeHtml(
                    t(
                        'to begin your family-history workspace.'
                    )
                )}
              </p>

              <div class="startup-project-empty-actions">

                <button
                  class="button primary"
                  type="button"
                  data-startup-empty-create>
                  ${icon.plus}
                  ${escapeHtml(
                        t('Create family tree')
                    )}
                </button>

                <button
                  class="button secondary"
                  type="button"
                  id="startupEmptyGedcom" data-startup-empty-import>
                  ${icon.import}
                  ${escapeHtml(
                        t('Import GEDCOM')
                    )}
                </button>
              </div>
            </div>
          </section>
        `;
    }
    return `<section class="startup-project-empty">
        <div class="startup-project-empty-copy">
          <span class="startup-project-empty-icon" aria-hidden="true">${icon.search}</span>
          <h3>${escapeHtml(t('No projects match'))} “${escapeHtml(searchQuery)}”</h3>
          <p>${escapeHtml(t('Try another project name or clear the search.'))}</p>
          <div class="startup-project-empty-actions">
            <button class="button secondary" type="button" data-clear-project-search>Clear search</button>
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

    popover.innerHTML = `
        <h3>Edit project name</h3>

        <label>
          Project name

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
            Cancel
          </button>

          <button
            class="button primary"
            type="button"
            data-project-name-save>
            Save
          </button>
        </div>
      `;

    document.body.appendChild(
        popover
    );

    /*
      * Localize synchronously rather than waiting for
      * MutationObserver.
      */
    localizeUI(popover);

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
            showToast(
                'Project name cannot be empty.'
            );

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

        showToast(
            'Project name updated.'
        );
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

function renderProjectOverviewCount(count, singular, plural)
{
    return translateCountPhrase(count + ' ' + (count === 1 ? singular : plural));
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
    const projectTitle = project.name;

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
        <div class="logo-lockup">
          <div class="large-logo">${icon.logo}</div>
          <div class="logo-text">
            <strong data-i18n-skip>GeneoGraph</strong>
            <span>Family history workspace</span>
          </div>
        </div>
        <nav class="project-library-nav" aria-label="${escapeHtml(t('Navigation'))}">
          <div class="side-section-title">Navigation</div>
          <div class="side-nav">
            <button class="side-link" type="button" id="backToProjects">${icon.arrow}<span>All projects</span></button>
          </div>
        </nav>
        <div>
          <div class="side-section-title">Project</div>
          <div class="side-nav">
            <button class="side-link ${state.openSide === 'overview' ? 'active' : ''}" type="button" data-open-side="overview">${icon.home}<span>Project overview</span></button>
            <button class="side-link ${state.openSide === 'activity' ? 'active' : ''}" type="button" data-open-side="activity">${icon.clock}<span>Recent activity</span></button>
            <button class="side-link ${state.openSide === 'settings' ? 'active' : ''}" type="button" data-open-side="settings">${icon.settings}<span>Project settings</span></button>
          </div>
        </div>
        <div class="sidebar-spacer"></div>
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
        main.innerHTML = `<div class="project-settings-view">${renderProjectSettings(project)}</div>`;
        bindProjectSettingsControls();
        bindToasts(main);
        return;
    }

    projectSettingsDraft = null;

    main.innerHTML = state.openSide === 'settings' ? `
        <div class="page-grid open-project-page project-settings-page-grid">
          <section class="main-column project-settings-main">
            ${renderOpenProjectBody()}
          </section>
        </div>
      ` : `
        <div class="page-grid open-project-page project-wide-hero-page">
          <section class="main-column">
            <div class="project-hero${projectCoverImageSource(project) ? ' has-image-cover' : ''}"
              ${projectCoverImageSource(project) ? `style="${projectHeroCoverStyleAttribute(project)}"` : ''}>
              <div class="project-hero-layout">
                <div class="hero-content">
                  <div class="project-title-row-open">
                    <h1>${escapeHtml(projectTitle)}</h1>
                    <button class="project-title-edit" type="button" id="editProjectTitle" aria-label="Edit project name">${icon.edit}</button>
                  </div>
                  <div class="meta-row project-hero-meta">
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(project.status)}</span>
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(formatProjectCreated(project))}</span>
                    <span><span class="project-hero-meta-dot" aria-hidden="true"></span>${escapeHtml(formatProjectModified(project, 'Last modified'))}</span>
                  </div>
                  <div class="project-desc">${escapeHtml(project.desc)}</div>
                  <div
                    class="
                      stat-chips
                      app-chip-row
                      app-chip-row--on-accent
                    ">
                    <button data-i18n-skip class="app-chip app-chip--people" type="button" data-open-project-module="People">
                      ${escapeHtml(renderProjectOverviewCount(getProjectPeopleCount(project.id), 'person', 'people'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--photos" type="button" data-open-project-module="Albums">
                      ${escapeHtml(renderProjectOverviewCount(projectPhotoCount, 'photo', 'photos'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--files" type="button" data-open-project-module="Archive" data-open-project-archive-view="files">
                      ${escapeHtml(renderProjectOverviewCount(projectFileCount, 'file', 'files'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--notes" type="button" data-open-project-module="Notes">
                      ${escapeHtml(renderProjectOverviewCount(projectNoteCount, 'note', 'notes'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--places" type="button" data-open-project-module="Places">
                      ${escapeHtml(renderProjectOverviewCount(projectPlaceCount, 'place', 'places'))}
                    </button>

                    <button data-i18n-skip class="app-chip app-chip--sources" type="button" data-open-project-module="Archive" data-open-project-archive-view="sources">
                      ${escapeHtml(renderProjectOverviewCount(projectSourceCount, 'source', 'sources'))}
                    </button>
                  </div>
                </div>
                <div class="project-hero-actions" aria-label="Project actions">
                  <button class="project-hero-action-button" type="button" disabled>${icon.import}<span>Import GEDCOM</span></button>
                  <button class="project-hero-action-button" type="button" data-toast="Export project options will be defined in the Publish module.">${icon.export}<span>Export project</span></button>
                  <button class="project-hero-action-button danger" type="button" id="deleteProject">${icon.trash}<span>Delete project</span></button>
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
    localizeUI(main, { suppressObserverReplay: true });
}

function renderOpenProjectBody()
{
    const project = currentProject();
    if (state.openSide === 'settings')
    {
        return renderProjectSettings(project);
    }
    if (state.openSide === 'activity')
    {
        return `<div class="panel activity-panel"><h2>Recent activity</h2><div class="panel-body">${renderActivityRows(null, { mode: 'activity' })}</div></div>`;
    }
    return `
        <div class="overview-grid">
          <div class="panel activity-panel"><h2>Recent activity</h2><div class="panel-body">${renderActivityRows(4, { mode: 'overview' })}
            <div class="project-activity-footer">
              <button class="text-action project-overview-link" type="button" data-open-side-main="activity">
                <span class="project-overview-link-text">View all</span>
                <span class="project-overview-link-icon" aria-hidden="true">${icon.openlink}</span>
              </button>
            </div>
            </div>
            </div>
          <div class="module-shortcuts">
            ${[
                ['Family Tree', icon.tree, 'Structured relationship canvas'],
                ['People', icon.people, 'Browse and clean records'],
                ['Geneograph', icon.whiteboard, 'Visual research boards'],
                ['Albums', icon.image, 'Photos and albums'],
                ['Archive', icon.file, 'Files and sources'],
                ['Notes', icon.note, 'Capture research notes']
            ].map(([label, svg, text]) => `<button class="shortcut-card" type="button" data-shortcut="${label}">${svg}<strong>${label}</strong><span>${text}</span></button>`).join('')}
          </div>
        </div>
      `;
}

function renderProjectGedcomDropzone()
{
    return `<div class="dropzone project-gedcom-dropzone" id="openDropzone" aria-disabled="true">${icon.import}<div><strong>${escapeHtml(t('Import GEDCOM into this project'))}</strong><span>${escapeHtml(t('Coming soon'))}</span></div></div>`;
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
    openModal(`<div class="modal project-settings-discard-modal" role="dialog" aria-modal="true" aria-labelledby="projectSettingsDiscardTitle">
        <div class="modal-header"><h2 id="projectSettingsDiscardTitle">${escapeHtml(t('Unsaved project settings'))}</h2></div>
        <div class="modal-body"><p>${escapeHtml(t('Save your project settings before leaving?'))}</p></div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-close title="${escapeHtml(t('Keep editing'))}"><span class="project-settings-action-label">${escapeHtml(t('Keep editing'))}</span></button>
          <button class="button danger" type="button" data-project-settings-discard title="${escapeHtml(t('Discard and leave'))}"><span class="project-settings-action-label">${escapeHtml(t('Discard and leave'))}</span></button>
          <button class="button primary" type="button" data-project-settings-save-leave title="${escapeHtml(t('Save and leave'))}"><span class="project-settings-action-label">${escapeHtml(t('Save and leave'))}</span></button>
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

function renderProjectSettings(project)
{
    const draft = getProjectSettingsDraft(project);
    const title = project.name;

    const localizedTitle = draft.name;

    const localizedDescription = draft.description;
    const coverStyle = draft.cover;

    const safeFileTitle =
        title
            .replace(
                /[^a-zA-Z0-9\s-]/g,
                ''
            )
            .trim()
            .replace(
                /\s+/g,
                ' '
            );

    const projectPath =
        project.projectPath
        || `C:\\Users\\Username\\Documents\\GeneoGraph\\${
            safeFileTitle || 'Family History'
        }.ggproj`;

    const lastBackup =
        project.lastBackupAt
            ? formatProjectDate(
                project.lastBackupAt
            )
            : t('Not created yet');

    const coverStyleAttr =
        projectHeroPreviewStyleAttribute(
            coverStyle,
            projectSettingsCoverSource(draft),
            draft.coverSelection.position
        );
    return `<div class="project-settings-page">
        <div class="project-settings-section-one">
          <section class="project-settings-section project-settings-card project-settings-identity-card">
            <h3>Project identity</h3>
            <div class="project-settings-section-body project-settings-identity-body">
              <div class="project-settings-form project-settings-identity-form">
                <div class="field project-settings-field"><label for="settingsProjectName">Project name</label>
                <input
                  id="settingsProjectName"
                  value="${escapeHtml(
                        localizedTitle
                    )}">
                  </div>
                <div class="field project-settings-field project-settings-description-field"><label for="settingsProjectDescription">Project description</label>
                <textarea
                  id="settingsProjectDescription">${escapeHtml(
                        localizedDescription
                    )}</textarea>
                  </div>
              </div>
            </div>
          </section>
          <section class="project-settings-section project-settings-card project-settings-cover-card">
            <div class="project-settings-cover-heading"><h3>Cover image</h3><button class="project-cover-reset" type="button" id="projectCoverReset" hidden>Reset position</button></div>
            <div class="project-settings-section-body">
              <div class="project-cover-preview ${coverStyle === 'tree' ? 'tree' : 'has-image-cover'}" id="projectCoverPreview" style="${coverStyleAttr}" role="group" aria-label="Drag to position cover; use arrow keys to adjust"></div>
              <div class="project-cover-options" role="group" aria-label="Cover style">
                <button class="project-cover-option ${coverStyle === 'paper' ? 'active' : ''}" type="button" data-cover-style="paper">Archival paper</button>
                <button class="project-cover-option ${coverStyle === 'tree' ? 'active' : ''}" type="button" data-cover-style="tree">Family tree</button>
                <button class="project-cover-option ${coverStyle === 'golden-tree' ? 'active' : ''}" type="button" data-cover-style="golden-tree">Ancestry</button>
                <button class="project-cover-option ${coverStyle === 'photo' ? 'active' : ''}" type="button" data-cover-photo>Photo</button>
              </div>
            </div>
          </section>
        </div>
        <div class="project-settings-section-two">
          <section class="project-settings-section project-settings-local-card">
            <h3>Project location</h3>
            <div class="project-settings-section-body project-location-body">
              <div class="project-location-summary">
                ${project.id === 'p1' ? '<span class="project-location-status">Sample project</span>' : ''}
                <span class="project-settings-explainer">Example path only. Projects are not saved to folders in this demo.</span>
              </div>
              <div
                class="project-location-path"
                data-i18n-skip
                title="${escapeHtml(projectPath)}">
                ${escapeHtml(projectPath)}
              </div>
              <div class="project-location-meta">
                <div class="project-settings-kv"><span>Last local backup</span><span>${escapeHtml(lastBackup)}</span></div>
              </div>
              <div class="project-location-actions">
                <button class="button secondary project-settings-unavailable" type="button" id="viewProjectFolder" disabled title="${escapeHtml(t('Opening a project folder is not available yet.'))}">${icon.folder}<span class="project-location-action-label">View in folder</span></button>
                <button class="button secondary project-settings-demo" type="button" id="moveProjectLocation" title="${escapeHtml(t('Move project (demo)'))}: ${escapeHtml(t('Project files cannot be moved in this demo. The path below is an example only.'))}">${icon.movefolder}<span class="project-location-action-label">Move project (demo)</span></button>
                <button class="button secondary project-settings-unavailable" type="button" id="createProjectBackup" title="${escapeHtml(t('Create local backup'))}: ${escapeHtml(t('Creating a local backup is not available yet.'))}">${icon.file}<span class="project-location-action-label">Create local backup</span></button>
              </div>
            </div>
          </section>
          <section class="project-settings-section project-settings-cloud-card">
            <div class="project-settings-section-heading"><h3>Cloud sync</h3><span class="project-settings-coming-later">Coming later</span></div>
            <div class="project-settings-section-body project-cloud-body">
              ${renderProjectCloudSyncStatus()}
            </div>
          </section>
        </div>
        <section class="project-settings-section project-settings-full-card">
          <div class="project-settings-section-heading"><h3>Data and privacy</h3><span class="project-settings-coming-later">Coming later</span></div>
          <div class="project-settings-section-body">
            <div class="project-privacy-grid">
              <div class="field project-settings-field project-settings-select-field">
                <label for="settingsLivingProtection">Living-person protection</label>
                <select class="common-select" id="settingsLivingProtection" disabled>
                  <option selected>On</option>
                  <option>Off</option>
                </select>
                <span class="project-settings-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>

              <div class="field project-settings-field project-settings-select-field">
                <label for="settingsPublishLiving">Publish living people</label>
                <select class="common-select" id="settingsPublishLiving" disabled>
                  <option selected>Hide by default</option>
                  <option>Anonymize names</option>
                  <option>Include with warning</option>
                </select>
                <span class="project-settings-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>

              <div class="field project-settings-field project-settings-select-field">
                <label for="settingsPrivateNotes">Private notes in exports</label>
                <select class="common-select" id="settingsPrivateNotes" disabled>
                  <option selected>Exclude by default</option>
                  <option>Include with warning</option>
                </select>
                <span class="project-settings-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>

              <div class="field project-settings-field project-settings-select-field">
                <label for="settingsDateFormat">Date format</label>
                <select class="common-select" id="settingsDateFormat" disabled>
                  <option selected>
                    DD MMM YYYY
                  </option>
                  <option>
                    DD.MM.YYYY
                  </option>
                  <option>
                    YYYY-MM-DD
                  </option>
                </select>
                <span class="project-settings-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>
            </div>
          </div>
        </section>
        <div class="project-settings-actions project-settings-page-actions" hidden><button class="button secondary" type="button" id="resetProjectSettings">Reset changes</button><button class="button primary" type="button" id="saveProjectSettings">Save changes</button></div>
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
    main.querySelector('#createProjectBackup')?.addEventListener('click', () => showToast('Creating a local backup is not available yet.'));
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
        showToast(
            'Project name cannot be empty.'
        );
        nameControl?.focus();
        return false;
    }

    if (draft.cover === 'photo')
    {
        if (!commitProjectCoverSelection(project.id, draft.coverSelection))
        {
            showToast('Choose a cover photo before saving.');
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

    showToast(
        'Project settings saved.'
    );
    return true;
}

function openMoveProjectModal()
{
    const project = currentProject();
    if (!project) return;
    const title = project.name;
    const safeTitle = title.replace(/[^a-zA-Z0-9\s-]/g, '').trim().replace(/\s+/g, ' ') || 'Family History';
    const currentPath = project.projectPath || `C:\\Users\\Username\\Documents\\GeneoGraph\\${safeTitle}.ggproj`;
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="moveProjectTitle">
        <div class="modal-header"><div><h2 id="moveProjectTitle">Move project</h2><p>Project files cannot be moved in this demo. The path below is an example only.</p></div><button class="close-button" type="button" data-close>${icon.close}</button></div>
        <div class="modal-body form-grid">
          <div class="field"><label>Current location</label><input value="${escapeHtml(currentPath)}" disabled></div>
          <div class="field"><label for="newProjectLocation">New location</label><input id="newProjectLocation" value="C:\\Users\\Username\\Documents\\GeneoGraph\\Moved projects\\${escapeHtml(safeTitle)}.ggproj" disabled></div>
          <div class="project-location-note">Moving a project would relocate the local project package and keep existing people, sources, photos, archive files, notes, boards, and settings together.</div>
        </div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>Cancel</button><button class="button primary" type="button" id="confirmMoveProject" disabled>Move project</button></div>
      </div>`);
}


function renderStartupCreateTile()
{
    return `
        <div class="library-create-tile" data-project-create-tile>
          <button class="library-create-primary" type="button" data-startup-create>
            <span class="library-create-icon" aria-hidden="true">${icon.plus}</span>
            <span class="library-create-copy"><strong>${escapeHtml(t('Create family tree'))}</strong><span>${escapeHtml(t('Your family history and research, together.'))}</span></span>
          </button>
          <div class="library-create-secondary">
            <button class="library-import-action" type="button" disabled title="${escapeHtml(t('File import is unavailable in this prototype.'))}">${icon.import}${escapeHtml(t('Choose file...'))}</button>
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
        <div class="${cls}">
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
    // Built-in sample names resolve through the provenance owner; authored names stay as typed.
    const projectName = localizedBuiltInSampleField('project', project, 'name', { projectId: project.id }) || project.name;
    return `
        <article class="project-card ${state.viewMode === 'list' ? 'list-card' : ''}" data-project-id="${escapeHtml(project.id)}">
          <div
            class="project-cover ${coverClass}"
            style="${coverStyleAttr}">
            <div class="project-cover-shade" aria-hidden="true"></div>
            <h3 class="project-cover-title" data-user-content>${escapeHtml(projectName)}</h3>
          </div>
          <button class="project-card-open-area" type="button" data-open="${escapeHtml(project.id)}" aria-label="Open ${escapeHtml(projectName)}" title="${escapeHtml(projectName)}"></button>
          <button class="project-more" type="button" data-menu="${escapeHtml(project.id)}" aria-label="More actions for ${escapeHtml(projectName)}">${icon.more}</button>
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
          <div class="project-footer"><button class="small-open" type="button" data-open="${escapeHtml(project.id)}" aria-label="Open ${escapeHtml(projectName)}">Open</button></div>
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
            <div class="right-card">
              <h2>${escapeHtml(translateText('Recent activity'))}</h2>
              <div class="project-activity-empty compact">
                <strong>${escapeHtml(t('No project activity yet'))}</strong>
                <span>${escapeHtml(t('Activity will appear as you add and edit project records.'))}</span>
              </div>
            </div>
        `;
    }

    return `
        <div class="right-card">
          <h2>
            ${escapeHtml(
                translateText(
                    'Recent activity'
                )
            )}
          </h2>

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
    return `<div class="right-card offline-project-card"><div class="offline-card-titlebar"><h2>Sync status</h2><span class="project-settings-coming-later">Coming later</span></div><div class="offline-card-body">
        <div class="offline-card-main"><div class="sync-icon offline-icon">${icon.syncoffline}</div><div><strong>All files are stored locally</strong><span>Your projects, photos, archive files, notes, and boards stay on this device.</span></div></div>
        <div class="offline-card-footer"><span>Enable cloud sync to protect your files.</span></div>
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

    const items = [];
    if (insights && insights.status === 'error')
    {
        items.push({
            attr: 'data-open-project-review-severity="all"',
            icon: icon.warning || icon.people,
            tone: 'events',
            title: 'Consistency check failed',
            detail: 'Open Review center to retry.'
        });
    }
    else if (!insights || !insights.hasCompletedScan)
    {
        items.push({
            attr: 'data-open-project-review-severity="all"',
            icon: icon.people,
            tone: 'people',
            title: 'Genealogical review',
            detail: 'Checking project records...'
        });
    }
    else
    {
        if (insights.counts.contradictions > 0)
        {
            items.push({
                attr: 'data-open-project-review-severity="contradiction"',
                icon: icon.warning || icon.people,
                tone: 'events',
                title: 'Contradictions',
                detail: `${insights.counts.contradictions} ${insights.counts.contradictions === 1 ? 'contradiction requires' : 'contradictions require'} review.`
            });
        }
        if (insights.counts.warnings > 0)
        {
            items.push({
                attr: 'data-open-project-review-severity="warning"',
                icon: icon.people,
                tone: 'people',
                title: 'Warnings',
                detail: `${insights.counts.warnings} ${insights.counts.warnings === 1 ? 'warning needs' : 'warnings need'} review.`
            });
        }
        if (insights.counts.contradictions === 0 && insights.counts.warnings === 0)
        {
            if (insights.status !== 'current')
            {
                items.push({
                    attr: 'data-open-project-review-severity="all"',
                    icon: icon.people,
                    tone: 'people',
                    title: 'Genealogical review',
                    detail: 'Updating results...'
                });
            }
            else
            {
                const qualifiers = [];
                if (insights.counts.dismissed > 0) qualifiers.push(`${insights.counts.dismissed} dismissed`);
                if (insights.counts.disabledRules > 0) qualifiers.push(`${insights.counts.disabledRules} rules disabled`);
                items.push({
                    attr: 'data-open-project-review-severity="all"',
                    icon: icon.check || icon.people,
                    tone: 'people',
                    positive: true,
                    title: 'No inconsistencies detected',
                    detail: qualifiers.length
                        ? `Enabled checks clear (${qualifiers.join(' · ')}).`
                        : 'No contradictions or warnings found across enabled rules.'
                });
            }
        }
        else if (insights.status === 'stale')
        {
            items.push({
                attr: 'data-open-project-review-severity="all"',
                icon: icon.people,
                tone: 'people',
                title: 'Genealogical review',
                detail: 'Updating results...'
            });
        }
    }

    items.push(placeCleanup
        ? {
            attr: 'data-open-project-places-review',
            icon: icon.mapPin,
            tone: 'places',
            title: 'Place cleanup',
            detail: `${placeCleanup} ${placeCleanup === 1 ? 'place needs' : 'places need'} review.`
        }
        : {
            attr: 'data-open-project-module="Places"',
            icon: icon.mapPin,
            tone: 'places',
            positive: true,
            title: 'No places needing review',
            detail: 'All project places look consistent.'
        });

    items.push(unsortedPhotos
        ? {
            attr: 'data-open-project-module="Albums"',
            icon: icon.image,
            tone: 'photos',
            title: 'Unsorted photos',
            detail: `${unsortedPhotos} ${unsortedPhotos === 1 ? 'photo is' : 'photos are'} not assigned to an album.`
        }
        : {
            attr: 'data-open-project-module="Albums"',
            icon: icon.image,
            tone: 'photos',
            positive: true,
            title: 'No unsorted photos',
            detail: 'All project photos are organized in albums.'
        });

    return `<div class="right-card"><h2 class="project-insights-heading"><span aria-hidden="true">${icon.tip}</span>Project insights</h2><div class="startup-action-list">
        ${items.map(item => `<button class="startup-action-row project-insight-row ${item.positive ? 'is-positive' : ''}" type="button" ${item.attr} aria-label="${escapeHtml(item.title)}">
          <div class="startup-action-icon ${item.tone}">${item.icon}</div>
          <div class="startup-action-copy"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.detail)}</span></div>
          <span class="project-insight-chevron" aria-hidden="true">${icon.chevron}</span>
        </button>`).join('')}
      </div></div>`;
}

function renderProjectCloudSyncStatus()
{
    return `<div class="offline-card-main"><div class="sync-icon offline-icon">${icon.syncoffline}</div><div><strong>Offline project</strong><span>Cloud sync is not available yet. This project has no cloud backup.</span></div></div>`;
}

function renderOpenProjectOfflineCard(project)
{
    return `<div class="right-card offline-project-card">
        <div class="offline-card-titlebar"><h2>Sync status</h2><span class="project-settings-coming-later">Coming later</span></div>
        <div class="offline-card-body">
          ${renderProjectCloudSyncStatus()}
        <button class="offline-card-learn text-action project-overview-link" type="button" data-toast="Cloud backup help is a placeholder for a later flow.">
          <span class="project-overview-link-text">Learn more about cloud backup</span>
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
        return `<div class="project-activity-empty"><strong>${escapeHtml(t('No project activity yet'))}</strong><span>${escapeHtml(t('Activity will appear as you add and edit project records.'))}</span></div>`;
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
                            <span class="project-activity-badge-deleted">${escapeHtml(t('Deleted'))}</span>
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
            <span class="project-activity-count">${escapeHtml(t('Showing {shown} of {total}').replace('{shown}', String(visible.length)).replace('{total}', String(groups.length)))}</span>
            ${visible.length < groups.length ? `<button class="button secondary small" type="button" data-activity-show-more>${escapeHtml(t('Show more'))}</button>` : ''}
        </div>`
        : '';

    return `<div class="project-activity-list">${rowsHtml}</div>${paginationHtml}`;
}

