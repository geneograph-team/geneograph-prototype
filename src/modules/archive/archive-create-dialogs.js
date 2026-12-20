function openArchiveAddFilesModal()
{
    openArchiveDocumentImport();
}

function connectedFilesForProject(
    projectId =
        currentProjectId()
)
{
    return (
        sampleData.archiveFiles
        || []
    )
        .filter(file =>
            !file.deleted
          && Boolean(projectId)
          && file.projectId === projectId
        );
}

function createArchiveFolderRecord(
    name,
    parentId = null
)
{
    const projectId = requireActiveProjectId();
    if (!projectId) return null;
    const normalizedName =
        String(
            name || ''
        ).trim();

    if (!normalizedName)
    {
        return null;
    }

    const normalizedParentId =
        archiveNormalizeFolderId(
            parentId
        );

    let id =
        `folder-${Date.now()}`;

    let suffix =
        1;

    while (
        archiveFolderById(
            id
        )
    )
    {
        id =
            `folder-${Date.now()}-${suffix}`;

        suffix +=
            1;
    }

    const now =
        new Date()
            .toISOString();

    const folder = {
        id,

        projectId,

        favorite: false,

        parentId:
          normalizedParentId,

        name:
          normalizedName,

        createdAt:
          now,

        updatedAt:
          now
    };

    sampleData.archiveFolders =
        sampleData.archiveFolders
        || [];

    sampleData
        .archiveFolders
        .push(
            folder
        );
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId,
            category: 'archive-folder',
            action: 'created',
            module: 'Archive',
            targetId: folder.id,
            targetType: 'archive-folder',
            label: folder.name
        });
    }
    markPrototypeSessionEdited();

    if (
        normalizedParentId
    )
    {
        state.archiveExpandedFolders[
            normalizedParentId
        ] = true;
    }

    return folder;
}

function openArchiveCreateFolderMarkup(folderDialog)
{
    const { parentId } = folderDialog;
    const initialParentId =
        archiveNormalizeFolderId(
            parentId
        );

    const folderPicker = {
        selectedParentId: initialParentId,
        query: '',
        searchExpanded: false
    };



    const expandedIds =
        new Set([
            null
        ]);

    /*
        Reveal the initially selected parent and
        all of its ancestors.
      */
    archiveFolderAncestors(
        initialParentId
    ).forEach(folder =>
    {
        expandedIds.add(
            folder.id
        );
    });

    if (initialParentId)
    {
        expandedIds.add(
            initialParentId
        );
    }

    openModal(`
        <div
          class="
            modal
            archive-create-folder-modal
            resource-picker
          "

          role="dialog"
          aria-modal="true"
          aria-labelledby="archiveNewFolderTitle">

          <div class="modal-header">
            <div>
              <h2
                id="archiveNewFolderTitle">

                ${escapeHtml(archiveText('dialogs.newFolder.title'))}
              </h2>

              <p>
                ${escapeHtml(archiveText('dialogs.newFolder.intro'))}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            class="
              archive-create-folder-form
            "
            data-archive-create-folder-form>

            <div
              class="
                modal-body
                archive-create-folder-body
              ">

              <div
                class="
                  field
                  archive-create-folder-name-field
                ">

                <label
                  for="archiveCreateFolderName">

                  ${escapeHtml(archiveText('dialogs.newFolder.nameLabel'))}
                </label>

                <input
                  id="archiveCreateFolderName"
                  data-archive-folder-name
                  required
                  maxlength="160"
                  placeholder="${escapeHtml(archiveText('dialogs.newFolder.namePlaceholder'))}">
              </div>

              <div
                class="
                  archive-create-folder-parent-picker
                "
                data-archive-create-folder-parent-picker>
              </div>
            </div>

            <div class="modal-footer">
              <button
                class="button secondary"
                type="button"
                data-close>

                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="button primary"
                type="submit">

                ${escapeHtml(archiveText('dialogs.newFolder.create'))}
              </button>
            </div>
          </form>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.archive-create-folder-modal'
        );
    Object.assign(folderDialog, { folderPicker, expandedIds, modal });
}

function createArchiveCreateFolderParentPicker(folderDialog)
{
    const { folderPicker, expandedIds, modal } = folderDialog;

    const form =
        modal?.querySelector(
            '[data-archive-create-folder-form]'
        );

    const nameInput =
        form?.querySelector(
            '[data-archive-folder-name]'
        );

    const parentPickerRoot =
        form?.querySelector(
            '[data-archive-create-folder-parent-picker]'
        );

    const renderParentPicker =
        ({
            focusSearch =
                false
        } = {}) =>
        {
            if (!parentPickerRoot)
            {
                return;
            }

            const breadcrumbs = [
                { id: ARCHIVE_ROOT_PICKER_VALUE, name: archiveText('library.allFiles') },
                ...archiveFolderAncestors(folderPicker.selectedParentId).map(folder => ({ id: folder.id, name: archiveFolderDisplayName(folder) }))
            ];
            const currentCrumb = breadcrumbs.at(-1);
            const fullPath = breadcrumbs.map(crumb => crumb.name).join(' / ');

            parentPickerRoot.innerHTML = `
            <div class="archive-create-folder-path-row">
              <div class="archive-create-folder-path-context">
                <span class="archive-create-folder-path-label">${escapeHtml(archiveText('dialogs.newFolder.createInside'))}</span>
                <nav class="rp-path archive-folder-path" aria-label="${escapeHtml(archiveText('dialogs.newFolder.parentFolder'))}" aria-live="polite">
                  <span class="rp-path-icon" aria-hidden="true">${icon.folderyellow}</span>
                  ${breadcrumbs.slice(0, -1).map((crumb, index) => `<button class="${index ? 'archive-folder-crumb-intermediate' : ''}" type="button" data-archive-create-folder-crumb="${escapeHtml(crumb.id)}" title="${escapeHtml(crumb.name)}">${escapeHtml(crumb.name)}</button><span class="${index ? 'archive-folder-crumb-intermediate' : ''}" aria-hidden="true">${icon.chevron}</span>`).join('')}
                  <span aria-current="page" title="${escapeHtml(fullPath)}">${escapeHtml(currentCrumb.name)}</span>
                </nav>
              </div>
              <div class="archive-folder-inline-search ${folderPicker.searchExpanded ? 'is-expanded' : ''}">
                <button type="button" class="icon-button" data-archive-create-folder-search-toggle
                  aria-label="${escapeHtml(archiveText(folderPicker.searchExpanded ? 'dialogs.closeSearch' : 'dialogs.searchFolders'))}" aria-expanded="${folderPicker.searchExpanded}" aria-controls="archiveCreateFolderSearch" title="${escapeHtml(archiveText(folderPicker.searchExpanded ? 'dialogs.closeSearch' : 'dialogs.searchFolders'))}">${icon.search}</button>
                <input id="archiveCreateFolderSearch" type="search" data-archive-create-folder-search
                  aria-label="${escapeHtml(archiveText('dialogs.searchFolders'))}" placeholder="${escapeHtml(archiveText('dialogs.searchFolders'))}" value="${escapeHtml(folderPicker.query)}" ${folderPicker.searchExpanded ? '' : 'hidden'}>
              </div>
            </div>

            ${renderArchiveMovePicker({
                query: folderPicker.query,

                selectedId:
                folderPicker.selectedParentId,

                expandedIds,

                /*
                The Create modal has no unavailable
                moving/current folder. Every folder
                is a valid parent destination.
              */
                movingFolder:
                null,

                /*
                This argument is used by the latest
                shared picker implementation. Older
                signatures safely ignore it.
              */
                currentFolderState:
                null,

                showRootSubtitle:
                false
            })}
          `;

            requestAnimationFrame(
                () =>
                {
                    if (!focusSearch)
                    {
                        return;
                    }

                    const searchInput =
                        parentPickerRoot
                            .querySelector(
                                '[data-archive-create-folder-search]'
                            );

                    searchInput?.focus();

                    const end =
                        searchInput?.value
                            .length
                || 0;

                    searchInput
                        ?.setSelectionRange(
                            end,
                            end
                        );
                }
            );
        };

    /*
        Search is delegated because the picker
        content is rerendered after every query.
      */
    modal?.addEventListener(
        'input',
        event =>
        {
            const searchInput =
                event.target.closest(
                    '[data-archive-create-folder-search]'
                );

            if (!searchInput)
            {
                return;
            }

            folderPicker.query =
                searchInput.value;

            renderParentPicker({
                focusSearch:
              true
            });
        }
    );
    Object.assign(folderDialog, { form, nameInput, parentPickerRoot, renderParentPicker });
}

function bindArchiveCreateFolderParentPicker(folderDialog)
{
    const { folderPicker, expandedIds, modal, parentPickerRoot, renderParentPicker } = folderDialog;

    /*
        Reuse the Move picker expand and select
        controls inside this modal only.
      */
    modal?.addEventListener(
        'click',
        event =>
        {
            if (event.target.closest('[data-archive-create-folder-search-toggle]'))
            {
                folderPicker.searchExpanded = !folderPicker.searchExpanded;
                if (!folderPicker.searchExpanded) folderPicker.query = '';
                renderParentPicker({ focusSearch: folderPicker.searchExpanded });
                if (!folderPicker.searchExpanded) requestAnimationFrame(() => parentPickerRoot.querySelector('[data-archive-create-folder-search-toggle]')?.focus());
                return;
            }

            const crumb = event.target.closest('[data-archive-create-folder-crumb]');
            if (crumb)
            {
                folderPicker.selectedParentId = archiveFolderIdFromChoice(crumb.dataset.archiveCreateFolderCrumb);
                folderPicker.query = '';
                folderPicker.searchExpanded = false;
                renderParentPicker();
                requestAnimationFrame(() => parentPickerRoot.querySelector('[data-archive-create-folder-search-toggle]')?.focus());
                return;
            }

            const toggle =
                event.target.closest(
                    '[data-archive-move-toggle]'
                );

            if (toggle)
            {
                const folderId =
                    archiveFolderIdFromChoice(
                        toggle.dataset
                            .archiveMoveToggle
                    );

                if (
                    expandedIds.has(
                        folderId
                    )
                )
                {
                    expandedIds.delete(
                        folderId
                    );
                }
                else
                {
                    expandedIds.add(
                        folderId
                    );
                }

                renderParentPicker();

                return;
            }

            const destination =
                event.target.closest(
                    '[data-archive-move-select]'
                );

            if (!destination)
            {
                return;
            }

            if (
                destination.disabled
            || destination.getAttribute(
                'aria-disabled'
            ) === 'true'
            )
            {
                return;
            }

            folderPicker.selectedParentId =
                archiveFolderIdFromChoice(
                    destination.dataset
                        .archiveMoveSelect
                );

            /*
            Ensure a parent selected through search
            is revealed when the search is cleared.
          */
            archiveFolderAncestors(
                folderPicker.selectedParentId
            ).forEach(folder =>
            {
                expandedIds.add(
                    folder.id
                );
            });

            if (folderPicker.selectedParentId)
            {
                expandedIds.add(
                    folderPicker.selectedParentId
                );
            }

            renderParentPicker();
        }
    );
}

function bindArchiveCreateFolderSubmit(folderDialog)
{
    const { folderPicker, form, nameInput } = folderDialog;

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const name =
                nameInput
                    ?.value
                    .trim()
            || '';

            if (!name)
            {
                nameInput?.focus();

                return;
            }

            const folder =
                createArchiveFolderRecord(
                    name,
                    folderPicker.selectedParentId
                );

            if (!folder)
            {
                nameInput?.focus();

                return;
            }

            closeModal();

            renderArchive();

            showToast(archiveText('toasts.folderCreated'));
        }
    );
}

function openArchiveCreateFolderModal(
    parentId =
        state.archiveSelectedFolderId
)
{
    const folderDialog = { parentId };
    openArchiveCreateFolderMarkup(folderDialog);
    createArchiveCreateFolderParentPicker(folderDialog);
    bindArchiveCreateFolderParentPicker(folderDialog);
    bindArchiveCreateFolderSubmit(folderDialog);
    folderDialog.renderParentPicker();
    requestAnimationFrame(() => folderDialog.nameInput?.focus());
}

function archiveSourceAccessedDateValue(dateModel)
{
    if (!dateModel || dateModel.invalid) return null;
    const value = normalizeGenealogyDateInput(dateModel);
    return value.state === 'empty' ? '' : value;
}

function collectArchiveSourceAccessedDate()
{
    const fieldId =
        'archiveSourceAccessed';

    const fieldRoot =
        modalBackdrop
            ?.querySelector(
                `[data-genealogy-date-field="${fieldId}"]`
            );

    const dateModel =
        collectGenealogyDateField(
            fieldId
        );

    if (!dateModel)
    {
        return null;
    }

    const isoDate =
        archiveSourceAccessedDateValue(
            dateModel
        );

    if (isoDate === null)
    {
        setGenealogyDateFieldError(
            fieldRoot,
            'Enter a valid date or the known date parts.'
        );

        return null;
    }

    return isoDate;
}

function openArchiveSourceModal(
    sourceId = '',
    {
        onCreated =
            null,
        commitCreated = null,
        modalOpener = openModal,
        targetProjectId = null,
        // Another module edits a source in place (#1081): Archive keeps its view.
        onSaved = null
    } = {}
)
{
    const source =
        archiveSourceById(
            sourceId
        );

    const editing =
        Boolean(
            source
        );

    const fieldSession = (field, multiline = false) => source
        ? createLocalizedFieldSession('source', source, field, { projectId: source.projectId, multiline })
        : null;
    const titleSession = fieldSession('title');
    const providedBySession = fieldSession('providedBy');
    const referenceSession = fieldSession('reference');
    const notesSession = fieldSession('notes', true);
    const resolveField = (selector, session, field) =>
    {
        const resolved = resolveLocalizedFieldSession(form.querySelector(selector)?.value ?? null, session, { clean: value => String(value || '').trim() });
        if (resolved.changed && source) markBuiltInSampleFieldAuthored(source, field);
        return resolved.value;
    };

    const categoryOptions =
        SOURCE_CATEGORIES
            .map(category => `
            <option
              value="${escapeHtml(category.value)}"
              ${
                    source?.category
                  === category.value
                        ? 'selected'
                        : ''
                }>
              ${escapeHtml(localizedSourceCategoryLabel(category.value))}
            </option>
          `)
            .join('');

    modalOpener(`
        <div
          class="modal archive-source-modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="archiveSourceModalTitle">

          <div class="modal-header">
            <div>
              <h2 id="archiveSourceModalTitle">
                ${escapeHtml(archiveText(editing ? 'dialogs.source.editTitle' : 'dialogs.source.addTitle'))}
              </h2>

              <p>
                ${escapeHtml(archiveText('dialogs.source.intro'))}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">
              ${icon.close}
            </button>
          </div>

          <form
            class="archive-source-form"
            data-archive-source-form>

            <div
              class="
                modal-body
                archive-source-form-body
              ">

              <section
                class="archive-source-form-section"
                aria-labelledby="archiveSourceBasicHeading">

                <div
                  class="
                    archive-source-form-section-heading
                  ">

                  <h3 id="archiveSourceBasicHeading">
                    ${escapeHtml(archiveText('dialogs.source.basic'))}
                  </h3>
                </div>

                <div class="field">
                  <label for="archiveSourceName">
                    ${escapeHtml(archiveText('dialogs.source.name'))}

                    <span
                      class="archive-source-required"
                      aria-hidden="true">
                      *
                    </span>
                  </label>

                  <input
                    id="archiveSourceName"
                    data-archive-source-title
                    required
                    aria-required="true"
                    autocomplete="off"
                    value="${escapeHtml(titleSession?.displayedValue || '')}"
                    placeholder="${escapeHtml(archiveText('dialogs.source.namePlaceholder'))}">
                </div>

                <div
                  class="
                    archive-source-form-row
                    archive-source-form-row-identity
                  ">

                  <div class="field">
                    <label for="archiveSourceCategory">
                      ${escapeHtml(archiveText('filters.fields.sourceCategory'))}
                    </label>

                    <select
                      id="archiveSourceCategory"
                      class="compact-select"
                      data-archive-source-form-category>

                      <option value="">
                        ${escapeHtml(archiveText('dialogs.source.chooseCategory'))}
                      </option>

                      ${categoryOptions}
                    </select>
                  </div>

                  <div class="field">
                    <label for="archiveSourceProvidedBy">
                      ${escapeHtml(archiveText('dialogs.source.providedBy'))}
                    </label>

                    <input
                      id="archiveSourceProvidedBy"
                      data-archive-source-provided-by
                      autocomplete="off"
                      value="${escapeHtml(providedBySession?.displayedValue || '')}"
                      placeholder="${escapeHtml(archiveText('dialogs.source.providedByPlaceholder'))}">
                  </div>
                </div>
              </section>

              <section
                class="archive-source-form-section"
                aria-labelledby="archiveSourceFindingHeading">

                <div
                  class="
                    archive-source-form-section-heading
                  ">

                  <h3 id="archiveSourceFindingHeading">
                    ${escapeHtml(archiveText('dialogs.source.finding'))}
                  </h3>
                </div>

                  <div class="field">
                    <label for="archiveSourceReference">
                      ${escapeHtml(archiveText('dialogs.source.reference'))}
                    </label>

                    <input
                      id="archiveSourceReference"
                      data-archive-source-reference
                      autocomplete="off"
                      value="${escapeHtml(referenceSession?.displayedValue || '')}"
                      placeholder="${escapeHtml(archiveText('dialogs.source.referencePlaceholder'))}">
                  </div>

                  ${renderPlaceCombobox({
                        id: 'archiveSourceLocation',
                        label: archiveText('dialogs.source.location'),
                        value: archiveSourceCustodialPlaceLabel(source),
                        selectedPlaceId: archiveSourceCustodialPlace(source)?.id || '',
                        showAddress: false,
                        placeholder: archiveText('dialogs.source.locationPlaceholder')
                    })}

                  <div class="field">
                    <label for="archiveSourceUrl">
                      ${escapeHtml(archiveText('dialogs.source.url'))}
                    </label>

                    <input
                      id="archiveSourceUrl"
                      type="url"
                      inputmode="url"
                      autocomplete="url"
                      data-archive-source-url
                      value="${escapeHtml(source?.url || '')}"
                      placeholder="https://">
                  </div>

                  ${renderGenealogyDateField(
                        'archiveSourceAccessed',
                        archiveText('dialogs.source.accessed'),
                        source?.accessedDate
                      || '',
                        {
                            inputId:
                        'archiveSourceAccessedInput',

                            typeId:
                        'archiveSourceAccessedType',

                            defaultDateType:
                        'Exact date',

                            placeholder:
                        archiveText('dialogs.source.accessedPlaceholder'),

                            className:
                        'archive-source-accessed-date'
                        }
                    )}
              </section>

              <section
                class="archive-source-form-section"
                aria-labelledby="archiveSourceNotesHeading">

                <div
                  class="
                    archive-source-form-section-heading
                  ">

                  <h3 id="archiveSourceNotesHeading">
                    ${escapeHtml(archiveText('dialogs.source.notes'))}
                  </h3>
                </div>

                <div class="field">
                  <textarea
                    id="archiveSourceNotes"
                    aria-labelledby="archiveSourceNotesHeading"
                    data-archive-source-notes
                    placeholder="${escapeHtml(archiveText('dialogs.source.notesPlaceholder'))}">${escapeHtml(notesSession?.displayedValue || '')}</textarea>
                </div>
              </section>
            </div>

            <div class="modal-footer">
              <button
                class="button secondary"
                type="button"
                data-close>
                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="button primary"
                type="submit">
                ${escapeHtml(archiveText(editing ? 'dialogs.source.save' : 'dialogs.source.create'))}
              </button>
            </div>
          </form>
        </div>
      `);

    const form =
        modalBackdrop.querySelector(
            '[data-archive-source-form]'
        );

    bindGenealogyDateFields(
        modalBackdrop
    );
    bindPlaceComboboxes(modalBackdrop);

    requestAnimationFrame(
        () =>
        {
            modalBackdrop
                .querySelector(
                    '#archiveSourceName'
                )
                ?.focus({
                    preventScroll: true
                });
        }
    );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const projectId =
                source?.projectId
            || targetProjectId
            || requireActiveProjectId();

            if (!projectId || projectId !== currentProjectId())
            {
                showToast(archiveText('toasts.connectedRecordUnavailable'));
                return;
            }

            const title =
                resolveField('[data-archive-source-title]', titleSession, 'title');

            if (!title)
            {
                return;
            }

            const accessedDate =
                collectArchiveSourceAccessedDate();

            if (accessedDate === null)
            {
                form
                    .querySelector(
                        '[data-genealogy-date-input]'
                    )
                    ?.focus({
                        preventScroll: true
                    });

                return;
            }

            const now =
                new Date().toISOString();
            const beforeSourceSnapshot = source
                ? JSON.stringify([
                    source.title || '',
                    source.category || '',
                    source.providedBy || '',
                    source.placeId || null,
                    source.reference || '',
                    source.url || '',
                    source.accessedDate || null,
                    source.notes || ''
                ])
                : '';

            const target =
                source
            || {
                id:
                createRuntimeId(
                    'source'
                ),

                projectId,

                favorite:
                false,

                createdAt:
                now
            };

            target.title =
                title;

            target.category =
                form
                    .querySelector(
                        '[data-archive-source-form-category]'
                    )
                    .value;

            target.providedBy =
                resolveField('[data-archive-source-provided-by]', providedBySession, 'providedBy');

            const locationInput = readPlaceInputValue(
                '#archiveSourceLocation',
                modalBackdrop
            );
            const storedAt = resolvePlaceAssignment(locationInput);
            if (locationInput.text && !storedAt.placeId)
            {
                form.querySelector('#archiveSourceLocation')?.focus();
                showToast(archiveText('toasts.placeUnavailable'));
                return;
            }
            target.placeId = storedAt.placeId;

            target.reference =
                resolveField('[data-archive-source-reference]', referenceSession, 'reference');

            target.url =
                form
                    .querySelector(
                        '[data-archive-source-url]'
                    )
                    .value
                    .trim();

            target.accessedDate =
                accessedDate;

            target.notes =
                resolveField('[data-archive-source-notes]', notesSession, 'notes');

            target.updatedAt =
                now;
            const created =
                !source;

            if (created)
            {
                sampleData.sources.unshift(
                    target
                );
            }
            const domains = storedAt.created ? ['sources', 'places'] : ['sources'];
            if (created && commitCreated)
            {
                const changes = new Map();
                recordProjectMutation(changes, projectId, ...domains);
                commitCreated(target, changes, storedAt.created ? getPlace(storedAt.placeId) : null);
                return;
            }
            const afterSourceSnapshot = JSON.stringify([
                target.title || '',
                target.category || '',
                target.providedBy || '',
                target.placeId || null,
                target.reference || '',
                target.url || '',
                target.accessedDate || null,
                target.notes || ''
            ]);
            if ((created || beforeSourceSnapshot !== afterSourceSnapshot) && typeof recordProjectActivity === 'function')
            {
                recordProjectActivity({
                    projectId,
                    category: 'source',
                    action: created ? 'created' : 'updated',
                    module: 'Archive',
                    targetId: target.id,
                    targetType: 'source',
                    label: target.title
                });
            }
            markPrototypeSessionEdited(projectId, domains);

            if (
                created
            && typeof onCreated
              === 'function'
            )
            {
                closeModal();

                onCreated(
                    target
                );

                return;
            }

            if (editing && typeof onSaved === 'function')
            {
                closeModal();
                onSaved(target);
                showToast(archiveText('toasts.sourceUpdated'));
                return;
            }

            state.archiveView =
                'sources';

            state.archiveSelectedSourceId =
                target.id;

            state.archiveSearch =
                '';

            closeModal();
            renderArchive();

            showToast(archiveText(editing ? 'toasts.sourceUpdated' : 'toasts.sourceCreated'));
        }
    );
}

function openArchiveRenameItemModal(
    type,
    id
)
{
    const file =
        type === 'file'
            ? archiveFileById(
                id
            )
            : null;

    const folder =
        type === 'folder'
            ? archiveFolderById(
                id
            )
            : null;

    const item =
        file
        || folder;

    if (!item)
    {
        return;
    }

    const itemType =
        file
            ? 'file'
            : 'folder';

    // File names are stored filenames; sample folder names resolve through provenance.
    const nameSession =
        folder
            ? createLocalizedFieldSession('archiveFolder', folder, 'name', { projectId: folder.projectId })
            : null;

    const currentName =
        nameSession
            ? nameSession.displayedValue
            : file?.name || '';

    const title =
        archiveText(file ? 'dialogs.rename.fileTitle' : 'dialogs.rename.folderTitle');

    const description =
        archiveText(file ? 'dialogs.rename.fileIntro' : 'dialogs.rename.folderIntro');

    openModal(`
        <div
          class="modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="archiveRenameItemTitle">

          <div class="modal-header">
            <div>
              <h2
                id="archiveRenameItemTitle">

                ${escapeHtml(
                    title
                )}
              </h2>

              <p>
                ${escapeHtml(
                    description
                )}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(i18nT('common:actions.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            data-archive-rename-item-form>

            <div class="modal-body">
              <div class="field">
                <label
                  for="archiveRenameItemValue">

                  ${escapeHtml(archiveText('dialogs.rename.name'))}
                </label>

                <input
                  id="archiveRenameItemValue"
                  required
                  maxlength="220"
                  value="${escapeHtml(
                        currentName
                    )}">
              </div>
            </div>

            <div class="modal-footer">
              <button
                class="button secondary"
                type="button"
                data-close>

                ${escapeHtml(i18nT('common:actions.cancel'))}
              </button>

              <button
                class="button primary"
                type="submit">

                ${escapeHtml(archiveText('dialogs.rename.submit'))}
              </button>
            </div>
          </form>
        </div>
      `);

    const form =
        modalBackdrop.querySelector(
            '[data-archive-rename-item-form]'
        );

    const input =
        form?.querySelector(
            '#archiveRenameItemValue'
        );

    form?.addEventListener(
        'submit',
        event =>
        {
            event.preventDefault();

            const resolved =
                nameSession
                    ? resolveLocalizedFieldSession(input?.value ?? null, nameSession, { clean: text => String(text || '').trim() })
                    : { value: input?.value.trim() || '', changed: true };

            const value =
                resolved.value;

            if (!value)
            {
                input?.focus();

                return;
            }

            const now =
                new Date()
                    .toISOString();

            if (file)
            {
                const previousName = file.name || '';
                file.name =
                    value;

                file.updatedAt =
                    now;
                if (previousName !== value && typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: file.projectId,
                        category: 'archive-file',
                        action: 'updated',
                        module: 'Archive',
                        targetId: file.id,
                        targetType: 'archive-file',
                        label: file.name
                    });
                }

            }

            if (folder)
            {
                const previousName = folder.name || '';
                folder.name =
                    value;
                if (resolved.changed) markBuiltInSampleFieldAuthored(folder, 'name');

                folder.updatedAt =
                    now;
                if (previousName !== value && typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: folder.projectId,
                        category: 'archive-folder',
                        action: 'renamed',
                        module: 'Archive',
                        targetId: folder.id,
                        targetType: 'archive-folder',
                        label: folder.name
                    });
                }
            }

            closeModal();
            renderArchive();

            showToast(archiveText(itemType === 'file' ? 'toasts.fileRenamed' : 'toasts.folderRenamed'));
        }
    );

    requestAnimationFrame(
        () =>
        {
            input?.focus();
            input?.select();
        }
    );
}

