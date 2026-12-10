/* Notes on boards (#25): stickies linked to project notes. The note stays the
   only copy; the sticky shows it read-only and keeps board-local styling. */

function geneoNoteStickyNode(note)
{
    const defaults = geneoNodeDefaults('sticky');
    return {
        type: 'sticky',
        noteRef: { scope: 'project', id: note.id },
        text: '',
        textFormat: '',
        textDelta: null,
        width: defaults.width,
        height: defaults.height,
        appearance: structuredClone(defaults.appearance)
    };
}

// Turns a linked sticky into a board-only sticky with the note's current content.
function geneoDetachStickyNote(node, note)
{
    const content = geneoLinkedNoteContent(note);
    node.text = content.text;
    node.textFormat = content.textFormat;
    node.textDelta = structuredClone(content.textDelta);
    delete node.noteRef;
}

function geneoBoardsWithNoteStickies(noteIds, projectId)
{
    const ids = new Set(noteIds);
    return (sampleData.boards || []).filter(board => board.projectId === projectId
        && board.diagram.nodes.some(node => node.type === 'sticky' && ids.has(node.noteRef?.id)));
}

// Before notes are deleted, their stickies become board-only copies. The undo
// history of a converted board is cleared so it cannot restore a link to a
// deleted note. Returns the number of boards that keep a copy.
function geneoKeepNoteStickiesOnBoards(noteIds, projectId)
{
    const ids = new Set(noteIds);
    const boards = geneoBoardsWithNoteStickies(noteIds, projectId);
    for (const board of boards)
    {
        for (const node of board.diagram.nodes)
        {
            if (node.type !== 'sticky' || !ids.has(node.noteRef?.id)) continue;
            const note = geneoLinkedNote(node, board);
            if (note) geneoDetachStickyNote(node, note);
        }
        board.modifiedAt = new Date().toISOString();
        invalidateGeneographBoardPreview(board.id);
        if (geneoHistoryRuntime.boardId === board.id) geneoHistoryRuntime = { boardId: board.id, undo: [], redo: [] };
    }
    return boards.length;
}

function geneoBoardNoteIds(diagram)
{
    return [...new Set((diagram?.nodes || []).filter(node => node.type === 'sticky' && node.noteRef?.id)
        .map(node => node.noteRef.id))];
}

// Toolbar "Existing note…" (#757): notes already on the board start checked and
// only newly checked notes are added, as one undo step, in a grid around the
// viewport centre. Unchecking a note does not remove its sticky.
function openGeneographNotePicker()
{
    const board = selectedGeneographBoard();
    if (!board) return null;
    cancelGeneographPencilStroke();
    cancelGeneographConnectionDraft();
    if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
    let addedNodeIds = [];
    return rpOpenNotePicker({
        projectId: board.projectId,
        subtitle: geneoBoardDisplayTitle(board),
        existingNoteIds: geneoBoardNoteIds(board.diagram),
        includeArchived: true,
        suppressLinkToast: true,
        validate: () => selectedGeneographBoard() === board,
        onSave: (ids, context = {}) =>
        {
            addedNodeIds = geneoAddNoteStickies(board, context.changes?.addedIds || ids);
            return addedNodeIds !== null;
        },
        afterSave: () =>
        {
            if (!addedNodeIds?.length) return;
            renderGeneographEditorPreserveScroll();
            geneoToast('note.notesAdded', { count: addedNodeIds.length });
        }
    });
}

// Returns the new node IDs, or null when the board or a note is no longer available.
function geneoAddNoteStickies(board, noteIds)
{
    if (selectedGeneographBoard() !== board) return null;
    const diagram = board.diagram;
    const onBoard = new Set(geneoBoardNoteIds(diagram));
    const notes = [...new Set(noteIds)].filter(id => !onBoard.has(id))
        .map(id => getNote(id, { projectId: board.projectId, includeArchived: true }));
    if (notes.some(note => !note)) return null;
    if (!notes.length) return [];
    geneoPushHistory();
    const nodes = notes.map(geneoNoteStickyNode);
    const layout = geneoImageBatchLayout(nodes.map(node => ({ size: { width: node.width, height: node.height } })), diagram);
    let order = Math.max(0, ...diagram.nodes.map(node => node.order || 0));
    const added = nodes.map((node, index) => ({
        id: createRuntimeId('geneo-node'),
        ...node,
        ...layout[index].position,
        parentPanelId: null,
        order: ++order,
        visible: true,
        locked: false
    }));
    diagram.nodes.push(...added);
    setGeneographNodeSelection(added.map(node => node.id), added.at(-1).id);
    touchGeneographBoard();
    return added.map(node => node.id);
}

function openGeneographStickyNote(nodeId)
{
    const note = geneoLinkedNote(getGeneographNode(nodeId));
    if (!note) return;
    if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
    captureGeneographViewport();
    openCentralNoteFromContext(note.id);
}

function makeGeneographStickyBoardOnly(nodeId)
{
    const node = getGeneographNode(nodeId);
    const note = geneoLinkedNote(node);
    if (!note) return;
    geneoPushHistory();
    geneoDetachStickyNote(node, note);
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    geneoToast('note.nowBoardOnly');
}

function renderGeneographLinkedNoteInspectorContent(node)
{
    const note = geneoLinkedNote(node);
    const title = note ? noteDisplayTitle(note) : '';
    return `
        <div class="geneo-place-inspector-summary">
          <span aria-hidden="true">${icon.note}</span>
          <div>
            <strong>${escapeHtml(geneoText('inspector.linkedNote'))}</strong>
            ${title ? `<span title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</span>` : ''}
          </div>
        </div>
        <div class="geneo-place-inspector-actions">
          <button class="geneo-image-source-link" type="button" data-geneo-open-note="${escapeHtml(node.id)}">${escapeHtml(geneoText('inspector.openInNotes'))}</button>
        </div>
        <div class="geneo-place-inspector-board-only">
          <button class="geneo-image-source-link" type="button" data-geneo-note-board-only="${escapeHtml(node.id)}">${escapeHtml(geneoText('inspector.makeNoteBoardOnly'))}</button>
          <p>${escapeHtml(geneoText('inspector.keepThisNoteOnTheBoard'))}</p>
        </div>`;
}

// Save as note (#758): a board-only sticky with content becomes a new note in
// Notes, and the sticky links to it in one board Undo step. Undo leaves the note.
function geneoStickyCanSaveAsNote(node)
{
    return node?.type === 'sticky' && !node.noteRef && geneoNodeDisplayText(node).trim() !== '';
}

function geneoStickyFirstLine(node)
{
    return geneoNodeDisplayText(node).split('\n').find(line => line.trim())?.trim() || '';
}

// The note body is the sticky content without its first line when that line is the title.
function geneoStickyNoteBody(node, title)
{
    const text = geneoNodeDisplayText(node);
    let ops = (normalizeRichTextDelta(geneoNodeDisplayDelta(node)) || { ops: [{ insert: `${text}\n` }] }).ops;
    if (geneoStickyFirstLine(node) === title)
    {
        const lineEnd = text.indexOf(title) + title.length;
        const end = text.indexOf('\n', lineEnd);
        let skip = end < 0 ? text.length : end + 1;
        ops = ops.flatMap(op =>
        {
            if (typeof op.insert !== 'string') return skip > 0 ? (skip -= 1, []) : [op];
            if (skip >= op.insert.length) { skip -= op.insert.length; return []; }
            const insert = op.insert.slice(skip);
            skip = 0;
            return [{ ...op, insert }];
        });
    }
    while (ops.length && typeof ops[0].insert === 'string' && !ops[0].attributes && /^\n/.test(ops[0].insert))
        ops = ops[0].insert.replace(/^\n+/, '') ? [{ ...ops[0], insert: ops[0].insert.replace(/^\n+/, '') }, ...ops.slice(1)] : ops.slice(1);
    const delta = normalizeRichTextDelta({ ops });
    const body = delta ? plainTextFromRichTextDelta(delta) : '';
    if (!body.trim()) return { body: '', bodyDelta: null, bodyFormat: '' };
    return delta.ops.some(op => op.attributes || typeof op.insert !== 'string')
        ? { body, bodyDelta: delta, bodyFormat: 'quill-delta-v1' }
        : { body, bodyDelta: null, bodyFormat: '' };
}

// Returns the new note, or null when the sticky, board or title is no longer valid.
function saveGeneographStickyAsNote(nodeId, { title, collectionId = '' } = {})
{
    const board = selectedGeneographBoard();
    const node = getGeneographNode(nodeId);
    const noteTitle = String(title || '').trim();
    if (!board || !noteTitle || !geneoStickyCanSaveAsNote(node)) return null;
    const collection = collectionId ? getNoteCollection(collectionId, { projectId: board.projectId }) : null;
    if (collectionId && (!collection || collection.deleted)) return null;
    const content = geneoStickyNoteBody(node, noteTitle);
    const note = createCentralNote({ projectId: board.projectId, title: noteTitle, collectionIds: collection ? [collection.id] : [],
        inheritActiveContext: false, inheritActiveCollection: false, activate: false, renderAfterCreate: false,
        focusTitleAfterCreate: false, showCreatedToast: false });
    if (!note) return null;
    Object.assign(note, content);
    markPrototypeSessionEdited(note.projectId, ['notes']);
    geneoPushHistory();
    node.noteRef = { scope: 'project', id: note.id };
    node.text = '';
    node.textFormat = '';
    node.textDelta = null;
    touchGeneographBoard();
    return note;
}

function openGeneographSaveAsNoteModal(nodeId)
{
    const board = selectedGeneographBoard();
    const node = getGeneographNode(nodeId);
    if (!board || !geneoStickyCanSaveAsNote(node)) return;
    if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
    const collections = getProjectNoteCollections(board.projectId).filter(collection => !collection.deleted);
    const tx = key => escapeHtml(geneoText(key));
    openModal(`
        <div class="modal geneo-save-note-modal" role="dialog" aria-modal="true" aria-labelledby="geneoSaveNoteTitle">
          <div class="modal-header">
            <div>
              <h2 id="geneoSaveNoteTitle">${tx('saveAsNote.title')}</h2>
              <p>${tx('saveAsNote.description')}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${tx('library.close')}">${icon.close}</button>
          </div>
          <form data-geneo-save-note-form novalidate>
            <div class="modal-body form-grid">
              <div class="field">
                <label for="geneoSaveNoteName">${tx('saveAsNote.noteTitle')}</label>
                <input id="geneoSaveNoteName" type="text" required autocomplete="off" data-user-content value="${escapeHtml(geneoStickyFirstLine(node))}">
              </div>
              <div class="field">
                <label for="geneoSaveNoteCollection">${tx('saveAsNote.collection')}</label>
                <select id="geneoSaveNoteCollection">
                  <option value="">${tx('saveAsNote.noCollection')}</option>
                  ${collections.map(collection => `<option value="${escapeHtml(collection.id)}">${escapeHtml(noteCollectionDisplayName(collection))}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button class="button secondary" type="button" data-close>${tx('saveAsNote.cancel')}</button>
              <button class="button primary" type="submit">${tx('saveAsNote.save')}</button>
            </div>
          </form>
        </div>`);
    const modal = modalBackdrop.querySelector('.geneo-save-note-modal');
    const input = modal?.querySelector('#geneoSaveNoteName');
    modal?.querySelector('[data-geneo-save-note-form]')?.addEventListener('submit', event =>
    {
        event.preventDefault();
        if (!input.value.trim())
        {
            input.focus();
            geneoToast('saveAsNote.enterTitle');
            return;
        }
        const note = saveGeneographStickyAsNote(nodeId, { title: input.value,
            collectionId: modal.querySelector('#geneoSaveNoteCollection').value });
        closeModal({ force: true });
        if (!note)
        {
            geneoToast('saveAsNote.unavailable');
            return;
        }
        renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
        geneoToast('saveAsNote.saved');
    });
    requestAnimationFrame(() => input?.select());
}
