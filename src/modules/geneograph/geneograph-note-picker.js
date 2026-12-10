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
