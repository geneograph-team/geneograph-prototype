// Geneograph board dialogs: board details, create, edit and settings.

function openGeneographBoardDetailsModal({
    boardId =
        null
} = {})
{
    const editing =
        Boolean(
            boardId
        );

    const board =
        editing
            ? getGeneographBoard(
                boardId
            )
            : null;

    if (
        editing
        && !board
    )
    {
        geneoToast('boardDetails.notFound');

        return;
    }

    const projectId =
        board?.projectId
        || requireActiveProjectId();
    if (!projectId) return;

    const inheritedCollection =
        !editing
        && state.geneoLibraryView
          === 'collection'
            ? activeGeneographCollection()
            : null;

    const selectedCollectionIds =
        new Set(
            editing
                ? (
                    board.collectionIds
                || []
                )
                : inheritedCollection
                    ? [
                        inheritedCollection.id
                    ]
                    : []
        );

    const modalTitle =
        geneoText(editing ? 'boardDetails.editTitle' : 'boardDetails.newTitle');

    const modalDescription =
        geneoText(editing ? 'boardDetails.editDescription' : 'boardDetails.newDescription');

    const submitLabel =
        geneoText(editing ? 'boardDetails.saveChanges' : 'boardDetails.createBoard');

    // Unchanged sample titles and descriptions open and save as the stored values.
    const titleSession = board
        ? createLocalizedFieldSession('board', board, 'title', { projectId: board.projectId }) : null;
    const descriptionSession = board
        ? createLocalizedFieldSession('board', board, 'description', { projectId: board.projectId }) : null;

    openModal(`
        <div
          class="
            modal
            geneo-board-create-modal
          "

          role="dialog"
          aria-modal="true"
          aria-labelledby="geneographBoardDetailsTitle">

          <div
            class="
              modal-header
            ">

            <div>
              <h2
                id="geneographBoardDetailsTitle">

                ${escapeHtml(
                    modalTitle
                )}
              </h2>

              <p>
                ${escapeHtml(
                    modalDescription
                )}
              </p>
            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            data-geneo-board-details-form>

            <div
              class="
                modal-body
                form-grid
              ">

              <div
                class="
                  field
                ">

                <label
                  for="geneoBoardDetailsName">

                  ${escapeHtml(geneoText('boardDetails.name'))}
                </label>

                <input
                  id="geneoBoardDetailsName"
                  type="text"
                  required
                  maxlength="160"
                  autocomplete="off"
                  value="${escapeHtml(
                        titleSession?.displayedValue
                    || ''
                    )}"
                  placeholder="${escapeHtml(geneoText('boardDetails.namePlaceholder'))}">
              </div>

              <div
                class="
                  field
                ">

                <label
                  for="geneoBoardDetailsDescription">

                  ${escapeHtml(geneoText('boardDetails.description'))}
                </label>

                <textarea
                  id="geneoBoardDetailsDescription"
                  rows="3"
                  maxlength="500"
                  placeholder="${escapeHtml(geneoText('boardDetails.descriptionPlaceholder'))}">${escapeHtml(
                        descriptionSession?.displayedValue
                    || ''
                    )}</textarea>
              </div>

              ${renderGeneographCollectionChooser({
                    projectId,
                    selectedCollectionIds
                })}
            </div>

            <div
              class="
                modal-footer
              ">

              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-close>

                ${escapeHtml(geneoText('boardDetails.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="submit">

                ${escapeHtml(
                    submitLabel
                )}
              </button>
            </div>
          </form>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.geneo-board-create-modal'
        );

    if (!modal)
    {
        return;
    }

    bindGeneographCollectionChooser(
        modal,
        {
            projectId,
            selectedCollectionIds
        }
    );

    const form =
        modal.querySelector(
            '[data-geneo-board-details-form]'
        );

    const nameInput =
        modal.querySelector(
            '#geneoBoardDetailsName'
        );

    const descriptionInput =
        modal.querySelector(
            '#geneoBoardDetailsDescription'
        );

    form
        ?.addEventListener(
            'submit',
            event =>
            {
                event.preventDefault();

                const clean = value => String(value || '').trim();
                const resolvedTitle =
                    resolveLocalizedFieldSession(nameInput?.value, titleSession, { clean });
                const resolvedDescription =
                    resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
                const title = resolvedTitle.value;

                if (!title)
                {
                    nameInput?.focus();

                    geneoToast('boardDetails.enterName');

                    return;
                }

                const description =
                    resolvedDescription.value;

                if (editing)
                {
                    const previousTitle = board.title;
                    const previousDescription = board.description || '';
                    const previousCollectionIds = JSON.stringify(board.collectionIds || []);
                    board.title =
                        title;

                    board.description =
                        description;
                    if (resolvedTitle.changed) markBuiltInSampleFieldAuthored(board, 'title');
                    if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(board, 'description');

                    setBoardCollections(
                        board.id,
                        [
                            ...selectedCollectionIds
                        ],
                        {
                            projectId:
                    board.projectId,

                            touchModified:
                    false
                        }
                    );

                    const collectionsChanged = JSON.stringify(board.collectionIds || []) !== previousCollectionIds;
                    if (title !== previousTitle && typeof recordProjectActivity === 'function')
                    {
                        recordProjectActivity({
                            projectId: board.projectId,
                            category: 'board',
                            action: 'renamed',
                            module: 'Geneograph',
                            targetId: board.id,
                            targetType: 'board',
                            boardId: board.id,
                            label: board.title
                        });
                    }
                    touchGeneographBoard(
                        board,
                        null,
                        { recordActivity: previousDescription !== board.description || collectionsChanged }
                    );

                    closeModal();

                    renderGeneographHome();

                    geneoToast('boardDetails.updated');

                    return;
                }
                const now =
                    new Date().toISOString();

                const newBoard = {
                    id:
                createRuntimeId(
                    'board'
                ),

                    projectId,

                    title,

                    description,

                    collectionIds: [
                        ...selectedCollectionIds
                    ],

                    modifiedAt: now,
                    createdAt: now,
                    favorite:
                false,
                    archived:
                false,
                    thumb:
                'theory',
                    diagram:
                createEmptyGeneographDiagram({ colorPersonCardsByGender: true, personCardStyle: 'chart' })
                };

                sampleData.boards.unshift(
                    newBoard
                );
                if (typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: newBoard.projectId,
                        category: 'board',
                        action: 'created',
                        module: 'Geneograph',
                        targetId: newBoard.id,
                        targetType: 'board',
                        boardId: newBoard.id,
                        label: newBoard.title
                    });
                }
                markPrototypeSessionEdited();

                state.selectedGeneoBoardId =
                    newBoard.id;

                const createdWithCollections =
                    selectedCollectionIds.size
                > 0;

                if (
                    state.geneoLibraryView
                === 'favorites'
              || state.geneoLibraryView
                === 'archived'
              || (
                  state.geneoLibraryView
                  === 'unassigned'
                && createdWithCollections
              )
                )
                {
                    state.geneoLibraryView =
                        'all';

                    state.geneoActiveCollectionId =
                        null;
                }

                closeModal();

                renderGeneographHome();

                geneoToast('boardDetails.created');
            }
        );

    requestAnimationFrame(
        () =>
        {
            nameInput?.focus();

            if (editing)
            {
                nameInput?.select();
            }
        }
    );
}

function openCreateGeneographBoardModal()
{
    openGeneographBoardDetailsModal();
}

function openEditGeneographBoardModal(
    boardId
)
{
    openGeneographBoardDetailsModal({
        boardId
    });
}

function openGeneographSettingsModal()
{
    cancelGeneographPencilStroke();
    const board =
        selectedGeneographBoard();

    if (!board)
    {
        return;
    }

    const selectedCollectionIds =
        new Set(
            board.collectionIds
          || []
        );

    const titleSession =
        createLocalizedFieldSession('board', board, 'title', { projectId: board.projectId });
    const descriptionSession =
        createLocalizedFieldSession('board', board, 'description', { projectId: board.projectId });

    openModal(`
        <div
          class="modal geneo-board-settings-modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="boardSettingsTitle">

          <div class="modal-header">
            <div>
              <h2
                id="boardSettingsTitle">

                ${escapeHtml(geneoText('boardDetails.settingsTitle'))}
              </h2>

            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            id="geneographBoardSettingsForm">

            <div
              class="
                modal-body
                form-grid
              ">

              <div class="field">
                <label
                  for="geneographSettingsName">

                  ${escapeHtml(geneoText('boardDetails.name'))}
                </label>

                <input
                  id="geneographSettingsName"
                  type="text"
                  required
                  maxlength="160"
                  value="${escapeHtml(
                        titleSession.displayedValue
                    )}">
              </div>

              <div class="field">
                <label
                  for="geneographSettingsDescription">

                  ${escapeHtml(geneoText('boardDetails.description'))}
                </label>

                <textarea
                  id="geneographSettingsDescription"
                  maxlength="500"
                  rows="2">${escapeHtml(
                        descriptionSession.displayedValue
                    || ''
                    )}</textarea>
              </div>

              ${renderGeneographCollectionChooser({
                    projectId:
                  board.projectId,

                    selectedCollectionIds
                })}
            </div>

            <div class="modal-footer">
              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-close>

                ${escapeHtml(geneoText('boardDetails.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="submit">

                ${escapeHtml(geneoText('boardDetails.saveSettings'))}
              </button>
            </div>
          </form>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.modal'
        );

    bindGeneographCollectionChooser(
        modal,
        {
            projectId:
            board.projectId,

            selectedCollectionIds
        }
    );

    modalBackdrop
        .querySelector(
            '#geneographBoardSettingsForm'
        )
        ?.addEventListener(
            'submit',
            event =>
            {
                event.preventDefault();

                const clean = value => String(value || '').trim();
                const resolvedTitle = resolveLocalizedFieldSession(
                    modalBackdrop.querySelector('#geneographSettingsName')?.value, titleSession, { clean });
                const resolvedDescription = resolveLocalizedFieldSession(
                    modalBackdrop.querySelector('#geneographSettingsDescription')?.value, descriptionSession, { clean });
                const name = resolvedTitle.value;

                if (!name)
                {
                    modalBackdrop
                        .querySelector(
                            '#geneographSettingsName'
                        )
                        ?.focus();

                    return;
                }

                const previousTitle = board.title;
                const previousDescription = board.description || '';
                const previousCollectionIds = JSON.stringify(board.collectionIds || []);

                board.title =
                    name;

                board.description =
                    resolvedDescription.value;
                if (resolvedTitle.changed) markBuiltInSampleFieldAuthored(board, 'title');
                if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(board, 'description');

                setBoardCollections(
                    board.id,
                    [
                        ...selectedCollectionIds
                    ],
                    {
                        projectId:
                  board.projectId,

                        touchModified:
                  false
                    }
                );

                const collectionsChanged = JSON.stringify(board.collectionIds || []) !== previousCollectionIds;
                if (name !== previousTitle && typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: board.projectId,
                        category: 'board',
                        action: 'renamed',
                        module: 'Geneograph',
                        targetId: board.id,
                        targetType: 'board',
                        boardId: board.id,
                        label: board.title
                    });
                }
                touchGeneographBoard(
                    board,
                    null,
                    { recordActivity: previousDescription !== board.description || collectionsChanged }
                );

                closeModal();

                renderGeneographEditorPreserveScroll();

                geneoToast('boardDetails.settingsUpdated');
            }
        );
}
