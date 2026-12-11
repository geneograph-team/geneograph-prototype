// Project rename, cover, delete and action-menu dialogs.

function bindProjectActionModalReturnFocus(anchor)
{
    if (!anchor?.isConnected) return;
    modalBackdrop.querySelectorAll('[data-close]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            if (anchor.isConnected) anchor.focus();
        }, { once: true });
    });
}

function openRenameProjectModal(projectId, anchor = null)
{
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project) return;
    const text = key => escapeHtml(i18nT(`projects:${key}`));
    const nameSession = createLocalizedFieldSession('project', project, 'name', { projectId: project.id });
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="renameProjectTitle">
        <div class="modal-header"><div><h2 id="renameProjectTitle">${text('rename.title')}</h2><p>${text('rename.description')}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <form id="renameProjectForm">
          <div class="modal-body form-grid"><div class="field"><label for="renameProjectName">${text('fields.name')}</label><input id="renameProjectName"
            value="${escapeHtml(nameSession.displayedValue)}"
             autocomplete="off" required></div></div>
          <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button primary" type="submit">${text('settings.save')}</button></div>
        </form>
      </div>`);
    bindProjectActionModalReturnFocus(anchor);
    const input = modalBackdrop.querySelector('#renameProjectName');
    input?.focus();
    input?.select();
    modalBackdrop.querySelector('#renameProjectForm')?.addEventListener('submit', event =>
    {
        event.preventDefault();
        const resolvedName =
            resolveLocalizedFieldSession(
                input?.value,
                nameSession,
                { clean: cleanEditFieldValue }
            );
        const name = resolvedName.value;
        if (!name)
        {
            input?.setCustomValidity(i18nT('projects:toasts.nameEmpty'));
            input?.reportValidity();
            return;
        }
        input.setCustomValidity('');
        updateProjectName(project.id, name);
        if (resolvedName.changed) markBuiltInSampleFieldAuthored(project, 'name');
        closeModal();
        renderStartup();
        showToast(i18nT('projects:toasts.renamed'));
    });
}

function openProjectCoverModal(
    projectId,
    anchor = null
)
{
    const project =
        sampleData.projects.find(
            item =>
                item.id === projectId
        );

    if (!project)
    {
        return;
    }

    let selectedCover = resolvedProjectCoverStyle(project);
    let selectedPosition = normalizeProjectCoverPosition(project.coverPosition);
    let selectedPhoto = {
        photoId: project.coverPhotoId || '', imageSrc: project.coverImageSrc || '',
        position: selectedPosition
    };

    const initialPreviewStyle =
        projectHeroPreviewStyleAttribute(
            selectedCover,
            projectCoverImageSource(project),
            selectedPosition
        );

    const text = key => escapeHtml(i18nT(`projects:${key}`));
    openModal(`
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="projectCoverTitle"
>

          <div class="modal-header">
            <div>
              <h2 id="projectCoverTitle">${text('menu.updateCover')}</h2>
              <p>${text('cover.modalDescription')}</p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">
              ${icon.close}
            </button>
          </div>

          <div
            class="modal-body project-cover-modal-body">

            <div class="project-cover-preview project-cover-modal-preview ${selectedCover === 'tree' ? 'tree' : 'has-image-cover'}"
              data-project-cover-preview
              data-cover-style="${
                    escapeHtml(
                        selectedCover
                    )
                }"
              style="${
                    initialPreviewStyle
                }"
              role="group"
              aria-label="${text('cover.positionHint')}">
              
            </div>



            <div
              class="project-cover-options"
              role="group"
              aria-label="${text('cover.style')}">
              <button
                class="project-cover-option ${
                    selectedCover === 'paper'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-project-cover-choice="paper"
                aria-pressed="${
                    selectedCover === 'paper'
                        ? 'true'
                        : 'false'
                }">
                ${text('cover.styles.paper')}
              </button>

              <button
                class="project-cover-option ${
                    selectedCover === 'tree'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-project-cover-choice="tree"
                aria-pressed="${
                    selectedCover === 'tree'
                        ? 'true'
                        : 'false'
                }">
                ${text('cover.styles.tree')}
              </button>

              <button
                class="project-cover-option ${selectedCover === 'golden-tree' ? 'active' : ''}"
                type="button"
                data-project-cover-choice="golden-tree"
                aria-pressed="${selectedCover === 'golden-tree'}">
                ${text('cover.styles.goldenTree')}
              </button>

              <button
                class="project-cover-option ${
                    selectedCover === 'photo'
                        ? 'active'
                        : ''
                }"
                type="button"
                data-project-cover-choice="photo"
                aria-pressed="${
                    selectedCover === 'photo'
                        ? 'true'
                        : 'false'
                }">
                ${text('cover.styles.photo')}
              </button>
            </div>
          </div>

          <div class="modal-footer">
            <button class="project-cover-reset project-cover-modal-reset" type="button" data-project-cover-reset hidden>${text('cover.resetPosition')}</button>
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(i18nT('common:actions.cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-save-project-cover>
              ${text('settings.save')}
            </button>
          </div>
        </div>
      `);

    bindProjectActionModalReturnFocus(
        anchor
    );

    const preview =
        modalBackdrop.querySelector(
            '[data-project-cover-preview]'
        );
    const currentPhotoSource = () => selectedPhoto.coverImageSrc
        || selectedPhoto.uploadDraft?.src
        || selectedPhoto.imageSrc
        || (selectedPhoto.photoId ? getPhoto(selectedPhoto.photoId, { projectId: project.id })?.src : '') || '';
    const activeSource = () => projectCoverPresetImageSource(selectedCover)
        || (selectedCover === 'photo' ? currentPhotoSource() : '');
    const positioner = bindProjectCoverPositioner(preview, {
        getSource: activeSource,
        getPosition: () => selectedPosition,
        onChange: position =>
        {
            selectedPosition = position;
            updateProjectCoverPreview(preview, selectedCover, activeSource(), position);
        },
        resetButton: modalBackdrop.querySelector('[data-project-cover-reset]')
    });

    modalBackdrop
        .querySelectorAll(
            '[data-project-cover-choice]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const nextCover =
                        String(
                            button.dataset
                                .projectCoverChoice
                  || ''
                        ).trim();

                    if (
                        !isProjectCoverStyle(
                            nextCover
                        )
                    )
                    {
                        return;
                    }

                    if (nextCover === 'photo')
                    {
                        openProjectCoverPhotoPicker(project.id, {
                            nested: true,
                            selection: selectedPhoto,
                            onSelect: choice =>
                            {
                                selectedPhoto = choice;
                                selectedCover = 'photo';
                                selectedPosition = normalizeProjectCoverPosition(choice.position);
                                modalBackdrop.querySelectorAll('[data-project-cover-choice]').forEach(option =>
                                {
                                    const active = option.dataset.projectCoverChoice === 'photo';
                                    option.classList.toggle('active', active);
                                    option.setAttribute('aria-pressed', String(active));
                                });
                                updateProjectCoverPreview(preview, 'photo', activeSource(), selectedPosition);
                                positioner();
                            }
                        });
                        return;
                    }

                    selectedCover =
                        nextCover;
                    selectedPosition = { x: 50, y: 50 };

                    modalBackdrop
                        .querySelectorAll(
                            '[data-project-cover-choice]'
                        )
                        .forEach(option =>
                        {
                            const active =
                                option.dataset
                                    .projectCoverChoice
                    === selectedCover;

                            option.classList.toggle(
                                'active',
                                active
                            );

                            option.setAttribute(
                                'aria-pressed',
                                String(active)
                            );
                        });

                    updateProjectCoverPreview(
                        preview,
                        selectedCover,
                        activeSource(),
                        selectedPosition
                    );
                    positioner();
                }
            );
        });

    modalBackdrop
        .querySelector(
            '[data-save-project-cover]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const saved =
                    selectedCover === 'photo'
                        ? commitProjectCoverSelection(project.id, { ...selectedPhoto, position: selectedPosition })
                        : setProjectCover(project.id, selectedCover, { position: selectedPosition });

                if (!saved)
                {
                    return;
                }

                closeModal();
                renderStartup();

                showToast(i18nT('projects:toasts.coverUpdated'));
            }
        );
}

function openDeleteProjectConfirm(projectId, anchor = null)
{
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project) return;
    const text = key => escapeHtml(i18nT(`projects:${key}`));
    const name = localizedBuiltInSampleField('project', project, 'name', { projectId: project.id }) || project.name;
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="deleteProjectTitle">
        <div class="modal-header"><div><h2 id="deleteProjectTitle">${text('delete.title')}</h2><p>${escapeHtml(i18nT('projects:delete.description', { project: name }))}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="modal-body">
          <p class="project-delete-warning">${text('delete.warning')}</p>
        </div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button danger" type="button" data-confirm-project-delete>${text('hero.delete')}</button></div>
      </div>`);
    bindProjectActionModalReturnFocus(anchor);
    modalBackdrop.querySelector('[data-confirm-project-delete]')?.addEventListener('click', () => deleteProject(project.id));
}

function deleteProject(projectId)
{
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project) return false;
    if (typeof cancelGedcomPlaceMatching === 'function') cancelGedcomPlaceMatching(projectId, { discard: true });

    const deletedBoardIds = new Set(
        (sampleData.boards || [])
            .filter(board => board.projectId === project.id)
            .map(board => board.id)
    );
    const deletedArchiveFileIds = (sampleData.archiveFiles || [])
        .filter(file => file?.projectId === project.id)
        .map(file => file.id);
    PROJECT_OWNED_COLLECTIONS.forEach(collectionName =>
    {
        if (!Array.isArray(sampleData[collectionName])) return;
        sampleData[collectionName] = sampleData[collectionName].filter(record => record?.projectId !== project.id);
    });
    if (typeof archiveReleaseDocument === 'function')
    {
        deletedArchiveFileIds.forEach(fileId => archiveReleaseDocument(fileId));
    }
    sampleData.projects = sampleData.projects.filter(item => item.id !== project.id);
    if (typeof gedcomImportReports !== 'undefined') gedcomImportReports.delete(projectId);
    markPrototypeSessionEdited();

    if (sampleData.projectContinuation?.projectId === project.id) sampleData.projectContinuation = null;
    if (state.projectContinuation?.projectId === project.id) clearProjectContinuation();

    delete state.treeProjectViews[project.id];
    delete state.placesJourneyViews[project.id];
    deletedBoardIds.forEach(boardId =>
    {
        delete state.geneoBoardViewports[boardId];
    });
    rebuildSampleEventsAndPruneSourceLinks();
    closeModal({ force: true });

    state.currentProjectId = null;
    disposeProjectReadModel();
    state.projectOpen = false;
    state.activeModule = 'Projects';
    state.openSide = 'overview';

    state.selectedProjectId = '';
    render();
    showToast(i18nT('projects:toasts.deleted'));
    return true;
}

function openProjectMenu(id, anchor)
{
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu project-action-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = renderActionMenuGroups([{ items: [
        { action: 'rename', icon: icon.edit, text: i18nT('projects:menu.rename') },
        { action: 'cover', icon: icon.image, text: i18nT('projects:menu.updateCover') },
        { action: 'delete', icon: icon.trash, text: i18nT('projects:menu.delete'), danger: true }
    ] }], 'data-action');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);
    menu.addEventListener('click', e =>
    {
        const action = e.target.closest('[data-action]')?.dataset.action;
        if (!action) return;
        closeMenu();
        if (action === 'rename') openRenameProjectModal(id, anchor);
        if (action === 'cover') openProjectCoverModal(id, anchor);
        if (action === 'delete') openDeleteProjectConfirm(id, anchor);
    });
    bindMenuLifecycle(anchor);
    bindActionMenuKeyboard(menu, anchor);
}
