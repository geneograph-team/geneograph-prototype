/* Notes on canvases (#25): stickies linked to project notes. A linked sticky
   keeps its own title and text, and Sync with Notes copies between the sticky
   and the note after a review (#862). */

function geneoNoteStickyNode(note)
{
    const defaults = geneoNodeDefaults('sticky');
    return {
        type: 'sticky',
        noteRef: { scope: 'project', id: note.id },
        ...geneoNoteStickyFields(note),
        width: defaults.width,
        height: defaults.height,
        appearance: structuredClone(defaults.appearance)
    };
}

// Removes the note link. The sticky keeps its own title and text, and fields
// shown in a sample translation keep the text that was shown.
function geneoUnlinkStickyNote(node, board = selectedGeneographBoard())
{
    const titleNote = geneoMatchingNote(node, 'title', board);
    const contentNote = geneoMatchingNote(node, 'content', board);
    if (titleNote?.title) node.name = normalizeGeneographLayerName(noteDisplayTitle(titleNote));
    if (contentNote) Object.assign(node, structuredClone(geneoLinkedNoteContent(contentNote)));
    delete node.noteRef;
}

function geneoBoardsWithNoteStickies(noteIds, projectId)
{
    const ids = new Set(noteIds);
    return (sampleData.boards || []).filter(board => board.projectId === projectId
        && board.diagram.nodes.some(node => node.type === 'sticky' && ids.has(node.noteRef?.id)));
}

// Before notes are deleted, their stickies become canvas-only with their own
// text. Returns the number of boards that keep a copy.
function geneoKeepNoteStickiesOnBoards(noteIds, projectId)
{
    const ids = new Set(noteIds);
    const boards = geneoBoardsWithNoteStickies(noteIds, projectId);
    for (const board of boards)
    {
        for (const node of board.diagram.nodes)
            if (node.type === 'sticky' && ids.has(node.noteRef?.id)) geneoUnlinkStickyNote(node, board);
        board.modifiedAt = new Date().toISOString();
        invalidateGeneographBoardPreview(board.id);
        // An earlier step would restore the link to a note that is gone.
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
    if (!geneoLinkedNote(node)) return;
    geneoPushHistory();
    geneoUnlinkStickyNote(node);
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    geneoToast('note.nowBoardOnly');
}

// The Note link section of a sticky, like the Family Tree link of a person: a
// linked note with its actions, or Save as note for a board-only sticky.
function renderGeneographNoteLinkSection(node)
{
    const note = geneoLinkedNote(node);
    if (!note && !geneoStickyCanSaveAsNote(node)) return '';
    const id = escapeHtml(node.id);
    const content = note
        ? renderGeneographRecordLinkRow({
            iconHtml: icon.note,
            title: noteDisplayTitle(note),
            meta: geneoText(note.archived ? 'inspector.archivedProjectNote' : 'inspector.projectNote'),
            label: geneoText('inspector.noteActions'),
            actions: [
                { data: `data-geneo-open-note="${id}"`, label: geneoText('inspector.openInNotes'), icon: icon.openlink },
                { data: `data-geneo-note-board-only="${id}"`, label: geneoText('inspector.makeNoteBoardOnly'), icon: icon.unlink, danger: true }
            ]
        }) + (geneoNoteDifferences(node, note).length
            ? renderGeneographSyncRow(`data-geneo-sync-note="${id}"`, geneoText('noteSync.differs')) : '')
        : `
            <div class="relation-row geneo-tree-link-row">
              <button class="relation-row-main" type="button" data-geneo-save-note="${id}" aria-label="${escapeHtml(geneoText('inspector.saveAsNote'))}">
                <span class="geneo-tree-link-warning-icon" aria-hidden="true">${icon.note}</span>
                <span class="relation-row-copy">
                  <strong>${escapeHtml(geneoText('inspector.boardOnly'))}</strong>
                  <span>${escapeHtml(geneoText('inspector.saveAsNoteHint'))}</span>
                </span>
                <span class="geneo-tree-link-cta-arrow" aria-hidden="true">${icon.chevron}</span>
              </button>
            </div>`;
    return renderGeneographInspectorSection({ context: 'sticky', id: 'noteLink', title: geneoText('inspector.noteLink'), content });
}

const GENEO_STICKY_NOTE_FIELDS = ['name', 'text', 'textFormat', 'textDelta'];
const GENEO_NOTE_HISTORY_FIELDS = ['title', 'body', 'bodyDelta', 'bodyFormat'];

function geneoPickFields(record, fields)
{
    return Object.fromEntries(fields.map(field => [field, structuredClone(record[field] ?? null)]));
}

// A linked sticky with its note and the fields that differ, or null.
function resolveGeneographStickyNote(nodeId)
{
    const node = getGeneographNode(nodeId);
    const note = geneoLinkedNote(node);
    return note ? { node, note, differences: geneoNoteDifferences(node, note) } : null;
}

function geneoNoteSyncSignature({ node, note })
{
    return JSON.stringify([note.id, geneoPickFields(node, GENEO_STICKY_NOTE_FIELDS), geneoPickFields(note, GENEO_NOTE_HISTORY_FIELDS)]);
}

// Copies the reviewed fields: choices maps 'title' and 'content' to 'notes'
// (canvas to Notes) or 'board' (Notes to canvas). Nothing is written when either
// side changed after the review was shown. One board Undo step restores both.
function applyGeneographNoteSync(nodeId, choices, signature)
{
    const board = selectedGeneographBoard();
    const resolved = resolveGeneographStickyNote(nodeId);
    if (!resolved || geneoNoteSyncSignature(resolved) !== signature) return false;
    const { node, note, differences } = resolved;
    const chosen = direction => differences.filter(field => choices[field] === direction);
    // A sticky without its own title has none to copy.
    const toNotes = chosen('notes').filter(field => field !== 'title' || node.name);
    const toBoard = chosen('board');
    if (!toNotes.length && !toBoard.length) return false;
    const fields = geneoNoteStickyFields(note);
    const { name, ...content } = fields;
    const nextSticky = { ...geneoPickFields(node, GENEO_STICKY_NOTE_FIELDS),
        ...(toBoard.includes('title') ? { name } : {}), ...(toBoard.includes('content') ? content : {}) };
    if (toNotes.length)
    {
        // Unformatted text stays a plain note body.
        const delta = normalizeRichTextDelta(node.textDelta);
        const bodyDelta = delta?.ops.some(op => op.attributes) ? delta : null;
        const before = { sticky: geneoPickFields(node, GENEO_STICKY_NOTE_FIELDS), note: geneoPickFields(note, GENEO_NOTE_HISTORY_FIELDS) };
        Object.assign(note, toNotes.includes('title') ? { title: node.name } : {}, toNotes.includes('content')
            ? { body: String(node.text || ''), bodyDelta, bodyFormat: bodyDelta ? 'quill-delta-v1' : '' } : {});
        if (toNotes.includes('title')) markBuiltInSampleFieldAuthored(note, 'title');
        if (toNotes.includes('content')) markBuiltInSampleFieldAuthored(note, 'body');
        geneoPushHistorySnapshot(JSON.stringify({ geneoNoteHistory: true, boardId: board.id, nodeId, noteId: note.id,
            side: 'before', before, after: { sticky: nextSticky, note: geneoPickFields(note, GENEO_NOTE_HISTORY_FIELDS) } }));
        touchNote(note, { refreshPreview: false });
    }
    else geneoPushHistory();
    if (toBoard.length)
    {
        Object.assign(node, structuredClone(nextSticky));
        touchGeneographBoard();
    }
    return true;
}

function geneoNoteHistoryRecords(entry)
{
    const board = selectedGeneographBoard();
    const node = board?.id === entry.boardId ? getGeneographNode(entry.nodeId) : null;
    const note = node ? getNote(entry.noteId, { projectId: board.projectId, includeArchived: true }) : null;
    return node?.type === 'sticky' && note ? { board, node, note } : null;
}

// Undo and Redo restore a sync only while the note still has the content that
// sync left; a later change in Notes is never overwritten.
function geneoNoteHistoryCanRestore(entry)
{
    const records = geneoNoteHistoryRecords(entry);
    return Boolean(records) && JSON.stringify(geneoPickFields(records.note, GENEO_NOTE_HISTORY_FIELDS))
        === JSON.stringify(entry[entry.side === 'before' ? 'after' : 'before'].note);
}

function geneoRestoreNoteHistory(entry)
{
    if (!geneoNoteHistoryCanRestore(entry)) return false;
    const { board, node, note } = geneoNoteHistoryRecords(entry);
    const target = structuredClone(entry[entry.side]);
    Object.assign(note, target.note);
    Object.assign(node, target.sticky);
    touchNote(note, { refreshPreview: false });
    touchGeneographBoard(board);
    return true;
}

function renderGeneographNoteSyncRows({ node, note, differences }, choices)
{
    const formatted = (text, delta) => `<div class="geneo-rich-text-inspector-preview">${text.trim()
        ? renderRichTextDeltaHtml(delta, text) : escapeHtml(geneoText('review.empty'))}</div>`;
    const inNotes = geneoLinkedNoteContent(note);
    // The shared comparison row calls its right-hand record "tree".
    const source = { notes: 'board', board: 'tree' };
    const labels = { board: geneoText('noteSync.copyToNotes'), tree: geneoText('review.copyToBoard') };
    const values = {
        title: [geneoNodeTitle(node), noteDisplayTitle(note), { boardBlocked: !node.name }],
        content: [formatted(geneoNodeDisplayText(node), geneoNodeDisplayDelta(node)), formatted(inNotes.text, inNotes.textDelta), { html: true }]
    };
    return differences.map(field => geneoReviewComparisonRow(geneoText(`noteSync.fields.${field}`), values[field][0], values[field][1],
        source[choices[field]] || '', `data-geneo-sync-field="${field}"`, { labels, ...values[field][2] })).join('');
}

function openGeneographNoteSyncModal(nodeId)
{
    openGeneographRecordSyncModal({
        textKey: 'noteSync',
        recordLabel: geneoText('noteSync.inNotes'),
        target: 'notes',
        read: () =>
        {
            const resolved = resolveGeneographStickyNote(nodeId);
            return resolved?.differences.length ? resolved : null;
        },
        signature: geneoNoteSyncSignature,
        renderRows: renderGeneographNoteSyncRows,
        apply: (choices, signature) => applyGeneographNoteSync(nodeId, choices, signature)
    });
}

// Save as note (#758): a board-only sticky with content becomes a new note in
// Notes, and the sticky links to it in one board Undo step. Undo leaves the note.
// The title starts as the sticky's own name or its first line. The sticky then
// starts with the same title and text as the note.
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
    Object.assign(node, { noteRef: { scope: 'project', id: note.id }, ...geneoNoteStickyFields(note) });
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
                <input id="geneoSaveNoteName" type="text" required autocomplete="off" data-user-content value="${escapeHtml(normalizeGeneographLayerName(node.name) || geneoStickyFirstLine(node))}">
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
