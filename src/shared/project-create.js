// Blank project creation and the create-project dialog.

function createBlankProject({ name, description = '' })
{
    const normalizedName = String(name || '').trim();
    if (!normalizedName) return null;

    const now = new Date().toISOString();
    const project = {
        id: uniqueProjectId(),
        name: normalizedName,
        desc: String(description || '').trim(),
        createdAt: now,
        modifiedAt: now,
        status: 'Local project',
        cover: 'paper',
        defaultPersonId: null
    };

    sampleData.projects.push(project);
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: project.id,
            category: 'project',
            action: 'created',
            module: 'Overview',
            targetId: project.id,
            targetType: 'project',
            label: project.name
        });
    }
    markPrototypeSessionEdited();
    return project;
}

function openCreateModal()
{
    const text = key => escapeHtml(i18nT(`projects:${key}`));
    openModal(`
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="createTitle">
          <div class="modal-header"><div><h2 id="createTitle">${text('create.title')}</h2><p>${text('create.description')}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
            <form id="createForm"><div class="modal-body form-grid">
              <div class="field">
                <label for="projectName">${text('fields.name')}</label>
                <input id="projectName" required placeholder="${text('create.namePlaceholder')}">
              </div>

              <div class="field">
                <label for="projectDesc">${text('create.descriptionLabel')}</label>
                <textarea id="projectDesc" placeholder="${text('create.descriptionPlaceholder')}"></textarea>
              </div>

            </div><div class="modal-footer">
                <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button primary" type="submit">${text('create.submit')}</button></div></form>
        </div>`);
    document.getElementById('projectName')?.focus({ preventScroll: true });
    const createForm = document.getElementById('createForm');
    const nameInput = document.getElementById('projectName');
    const descriptionInput = document.getElementById('projectDesc');

    createForm.addEventListener('submit', event =>
    {
        event.preventDefault();
        const name = String(nameInput?.value || '').trim();

        nameInput?.setCustomValidity('');
        if (!name)
        {
            nameInput?.setCustomValidity(i18nT('projects:create.nameRequired'));
            nameInput?.reportValidity();
            nameInput?.focus({ preventScroll: true });
            return;
        }

        const project = createBlankProject({
            name,
            description: descriptionInput?.value || ''
        });
        if (!project) return;

        closeModal({ force: true });
        activateProject(project.id, { moduleName: 'Projects' });
        showToast(i18nT('projects:toasts.created'));
    });

    nameInput?.addEventListener('input', () =>
    {
        nameInput.setCustomValidity('');
    });
}
