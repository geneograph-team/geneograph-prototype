// Geneograph canvas dialogs: create, edit and settings (title and description only), and
// collection membership through the shared picker (#972). Closing a changed draft asks
// through the shared unsaved changes confirmation.

function openGeneographBoardDetailsModal({ boardId = null, inEditor = false } = {})
{
    const editing = Boolean(boardId);
    const board = editing ? getGeneographBoard(boardId) : null;
    if (editing && !board)
    {
        geneoToast('boardDetails.notFound');
        return;
    }
    const projectId = board?.projectId || requireActiveProjectId();
    if (!projectId) return;

    // A canvas created inside a collection view joins that collection, so it stays in view.
    const inheritedCollection = !editing && state.geneoLibraryView === 'collection'
        ? activeGeneographCollection() : null;

    const modalTitle = geneoText(inEditor ? 'boardDetails.settingsTitle'
        : editing ? 'boardDetails.editTitle' : 'boardDetails.newTitle');
    const modalDescription = inEditor ? ''
        : geneoText(editing ? 'boardDetails.editDescription' : 'boardDetails.newDescription');
    const submitLabel = geneoText(inEditor ? 'boardDetails.saveSettings'
        : editing ? 'boardDetails.saveChanges' : 'boardDetails.createBoard');

    // Unchanged sample titles and descriptions open and save as the stored values.
    const titleSession = board
        ? createLocalizedFieldSession('board', board, 'title', { projectId: board.projectId }) : null;
    const descriptionSession = board
        ? createLocalizedFieldSession('board', board, 'description', { projectId: board.projectId }) : null;

    openModal(`<div class="modal geneo-board-create-modal" role="dialog" aria-modal="true" aria-labelledby="geneographBoardDetailsTitle">
        <div class="modal-header">
          <div>
            <h2 id="geneographBoardDetailsTitle">${escapeHtml(modalTitle)}</h2>
            ${modalDescription ? `<p>${escapeHtml(modalDescription)}</p>` : ''}
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(geneoText('library.close'))}">${icon.close}</button>
        </div>
        <form data-geneo-board-details-form>
          <div class="modal-body form-grid">
            <div class="field">
              <label for="geneoBoardDetailsName">${escapeHtml(geneoText('boardDetails.name'))}</label>
              <input id="geneoBoardDetailsName" type="text" required maxlength="160" autocomplete="off"
                value="${escapeHtml(titleSession?.displayedValue || '')}"
                placeholder="${escapeHtml(geneoText('boardDetails.namePlaceholder'))}">
            </div>
            <div class="field">
              <label for="geneoBoardDetailsDescription">${escapeHtml(geneoText('boardDetails.description'))}</label>
              <textarea id="geneoBoardDetailsDescription" rows="3" maxlength="500"
                placeholder="${escapeHtml(geneoText('boardDetails.descriptionPlaceholder'))}">${escapeHtml(descriptionSession?.displayedValue || '')}</textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(geneoText('boardDetails.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(submitLabel)}</button>
          </div>
        </form>
      </div>`);

    const modal = modalBackdrop.querySelector('.geneo-board-create-modal');
    if (!modal) return;
    const form = modal.querySelector('[data-geneo-board-details-form]');
    const nameInput = modal.querySelector('#geneoBoardDetailsName');
    const descriptionInput = modal.querySelector('#geneoBoardDetailsDescription');

    // Closing with a changed title or description asks first (#1086); save trims, so
    // whitespace alone and a draft typed back to what it was are unchanged.
    const initialTitle = nameInput?.value.trim() || '';
    const initialDescription = descriptionInput?.value.trim() || '';
    modalBackdrop.beforeClose = () =>
    {
        if (!modal.isConnected) return true;
        if ((nameInput?.value.trim() || '') === initialTitle
            && (descriptionInput?.value.trim() || '') === initialDescription) return true;
        openDiscardChangesConfirm({
            message: geneoText(editing ? 'boardDetails.discardEditBody' : 'boardDetails.discardCreateBody'),
            onDiscard: () => closeModal({ force: true })
        });
        return false;
    };

    form?.addEventListener('submit', event =>
    {
        event.preventDefault();
        const clean = value => String(value || '').trim();
        const resolvedTitle = resolveLocalizedFieldSession(nameInput?.value, titleSession, { clean });
        const resolvedDescription = resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
        const title = resolvedTitle.value;
        if (!title)
        {
            nameInput?.focus();
            geneoToast('boardDetails.enterName');
            return;
        }
        const description = resolvedDescription.value;

        if (editing)
        {
            const previousTitle = board.title;
            const previousDescription = board.description || '';
            board.title = title;
            board.description = description;
            if (resolvedTitle.changed) markBuiltInSampleFieldAuthored(board, 'title');
            if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(board, 'description');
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
            touchGeneographBoard(board, null, { recordActivity: previousDescription !== board.description });
            closeModal({ force: true });
            if (inEditor) renderGeneographEditorPreserveScroll();
            else renderGeneographHome();
            geneoToast(inEditor ? 'boardDetails.settingsUpdated' : 'boardDetails.updated');
            return;
        }

        const now = new Date().toISOString();
        const newBoard = {
            id: createRuntimeId('board'),
            projectId,
            title,
            description,
            collectionIds: inheritedCollection ? [inheritedCollection.id] : [],
            modifiedAt: now,
            createdAt: now,
            favorite: false,
            archived: false,
            thumb: 'theory',
            diagram: createEmptyGeneographDiagram()
        };
        sampleData.boards.unshift(newBoard);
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
        state.selectedGeneoBoardId = newBoard.id;
        if (['favorites', 'archived'].includes(state.geneoLibraryView))
        {
            state.geneoLibraryView = 'all';
            state.geneoActiveCollectionId = null;
        }
        closeModal({ force: true });
        renderGeneographHome();
        geneoToast('boardDetails.created');
    });

    requestAnimationFrame(() =>
    {
        nameInput?.focus();
        if (editing) nameInput?.select();
    });
}

function openCreateGeneographBoardModal()
{
    openGeneographBoardDetailsModal();
}

function openEditGeneographBoardModal(boardId)
{
    openGeneographBoardDetailsModal({ boardId });
}

// Canvas settings in the editor edit the same title and description; collections are
// managed only from the library (#972).
function openGeneographSettingsModal()
{
    cancelGeneographPencilStroke();
    const board = selectedGeneographBoard();
    if (board) openGeneographBoardDetailsModal({ boardId: board.id, inEditor: true });
}

// Canvas collections (#972): the shared picker in membership mode, like Notes collections.
// A new collection is created only on Save and only while it is still ticked, so Cancel
// never leaves one behind.
function openGeneographBoardCollectionsModal(boardId)
{
    const board = getGeneographBoard(boardId);
    if (!board)
    {
        geneoToast('boardDetails.notFound');
        return null;
    }
    const projectId = board.projectId;
    const pending = [];
    const collections = () => [...getProjectBoardCollections(projectId), ...pending];
    const currentBoard = () => currentProjectId() === projectId ? getGeneographBoard(board.id, { projectId }) : null;
    const known = new Set(getProjectBoardCollections(projectId).map(collection => collection.id));
    return openResourcePicker({
        kind: 'collections', projectId, mode: 'manage',
        subtitle: geneoBoardDisplayTitle(board),
        existingIds: (board.collectionIds || []).filter(id => known.has(id)),
        records: collections, name: geneoBoardCollectionDisplayName,
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allCollections') }],
        searchText: geneoBoardCollectionSearchText,
        describe: collection => ({ title: geneoBoardCollectionDisplayName(collection),
            description: geneoBoardCollectionDisplayField(collection, 'description'), icon: icon.folder }),
        createLabel: geneoText('collections.new'),
        create: session => session.openForm(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rpBoardCollectionCreateTitle"><form data-rp-board-collection-form>
            <div class="modal-header"><div><h2 id="rpBoardCollectionCreateTitle">${escapeHtml(geneoText('collections.createNew'))}</h2><p>${escapeHtml(geneoText('collections.createNewHint'))}</p></div>
              <button type="button" class="close-button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
            <div class="modal-body form-grid">
              <div class="field"><label for="rpBoardCollectionName">${escapeHtml(geneoText('collections.name'))}</label><input id="rpBoardCollectionName" type="text" maxlength="120" required autocomplete="off" placeholder="${escapeHtml(geneoText('collections.namePlaceholder'))}"></div>
              <div class="field"><label for="rpBoardCollectionDescription">${escapeHtml(geneoText('collections.description'))}</label><textarea id="rpBoardCollectionDescription" maxlength="500" data-user-content placeholder="${escapeHtml(geneoText('collections.descriptionPlaceholder'))}"></textarea></div>
            </div>
            <div class="modal-footer"><button type="button" class="button secondary" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
              <button type="submit" class="button primary">${escapeHtml(geneoText('collections.createAndSelect'))}</button></div></form></div>`, root =>
        {
            const form = root.querySelector('[data-rp-board-collection-form]');
            const nameField = form.querySelector('#rpBoardCollectionName');
            const descriptionField = form.querySelector('#rpBoardCollectionDescription');
            requestAnimationFrame(() => nameField.focus());
            modalBackdrop.beforeClose = () =>
            {
                if (!nameField.value.trim() && !descriptionField.value.trim()) return true;
                openDiscardChangesConfirm({ message: i18nT('shared:picker.discardMembershipMessage'),
                    onDiscard: () => closeModal({ force: true }) });
                return false;
            };
            form.addEventListener('submit', event =>
            {
                event.preventDefault();
                const name = nameField.value.trim();
                if (!name || currentProjectId() !== projectId) return;
                const collection = { id: createRuntimeId('board-col'), projectId, name, description: descriptionField.value.trim() };
                pending.push(collection);
                closeModal({ force: true });
                session.selectCreated([collection.id]);
            });
        }),
        validate: () => Boolean(currentBoard()) || rpRecordUnavailable(),
        commit: (ids, { changes }) =>
        {
            const target = currentBoard();
            if (!target) return false;
            const decisions = new Map(changes.decisions.map(choice => [choice.id, choice.linked]));
            pending.filter(collection => decisions.get(collection.id) === true)
                .forEach(collection => createGeneographCollection(collection));
            const before = JSON.stringify(target.collectionIds || []);
            setBoardCollections(target.id, rpApplyConnectionChanges(target.collectionIds, {
                decisions: [...decisions].map(([id, linked]) => ({ id, linked })) }), { projectId, touchModified: false });
            if (JSON.stringify(target.collectionIds || []) !== before) touchGeneographBoard(target);
            return true;
        },
        afterCommit: (ids, result, session) =>
        {
            renderGeneographHome();
            const { addedIds, removedIds } = session.getChanges();
            const message = rpLinkChangeMessage('collections', addedIds.length, removedIds.length);
            if (message) showToast(message);
        }
    });
}
