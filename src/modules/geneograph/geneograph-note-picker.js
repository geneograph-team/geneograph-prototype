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
