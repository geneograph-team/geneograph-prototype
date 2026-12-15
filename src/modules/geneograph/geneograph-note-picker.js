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

// Toolbar "Existing note…" (#757): notes already on the board are shown as
// added and cannot be cleared here; the chosen notes are added as one undo step,
// in a grid around the viewport centre.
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
        alreadyAddedNoteIds: geneoBoardNoteIds(board.diagram),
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

// The note sync review (#942) shows each field that differs as two aligned
// panes, the sticky on the left and the note on the right, with arrows between
// them. Paragraphs that differ are tinted and their differing words marked.
const GENEO_NOTE_SYNC_COMPARE_LIMIT = 250000;
const GENEO_NOTE_SYNC_BLOCK_KEYS = ['header', 'list', 'blockquote', 'align', 'indent'];

// Rich text, or plain text without a delta, as paragraphs of formatted runs.
function geneoNoteSyncParagraphs(text, delta)
{
    const ops = normalizeRichTextDelta(delta)?.ops.filter(op => typeof op.insert === 'string')
        || [{ insert: String(text || '').replace(/\r\n?/g, '\n') }];
    const paragraphs = [];
    let runs = [];
    ops.forEach(op => op.insert.split('\n').forEach((part, index, parts) =>
    {
        const attributes = op.attributes || {};
        if (part) runs.push({ text: part, attributes });
        if (index === parts.length - 1) return;
        const block = Object.fromEntries(GENEO_NOTE_SYNC_BLOCK_KEYS.filter(key => attributes[key] != null).map(key => [key, attributes[key]]));
        paragraphs.push({ runs, block });
        runs = [];
    }));
    if (runs.length) paragraphs.push({ runs, block: {} });
    while (paragraphs.length && !paragraphs.at(-1).runs.length) paragraphs.pop();
    return paragraphs;
}

// Index pairs of the longest common subsequence of two key lists, or null when
// the lists are too long to compare.
function geneoNoteSyncCommon(first, second)
{
    let start = 0;
    while (start < first.length && start < second.length && first[start] === second[start]) start++;
    let end = 0;
    while (end < first.length - start && end < second.length - start
        && first[first.length - 1 - end] === second[second.length - 1 - end]) end++;
    const a = first.slice(start, first.length - end);
    const b = second.slice(start, second.length - end);
    if (a.length * b.length > GENEO_NOTE_SYNC_COMPARE_LIMIT) return null;
    const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    const pairs = Array.from({ length: start }, (_, index) => [index, index]);
    for (let i = 0, j = 0; i < a.length && j < b.length;)
    {
        if (a[i] === b[j]) pairs.push([start + i++, start + j++]);
        else if (table[i + 1][j] >= table[i][j + 1]) i++;
        else j++;
    }
    for (let index = 0; index < end; index++) pairs.push([first.length - end + index, second.length - end + index]);
    return pairs;
}

// Paragraph rows: equal paragraphs side by side, and between them the changed
// ones paired in order, with a gap where only one side has a paragraph.
function geneoNoteSyncRows(left, right)
{
    const key = paragraph => JSON.stringify(paragraph);
    const rows = [];
    let i = 0;
    let j = 0;
    const changed = (endLeft, endRight) =>
    {
        while (i < endLeft || j < endRight)
            rows.push({ left: i < endLeft ? left[i++] : null, right: j < endRight ? right[j++] : null, changed: true });
    };
    for (const [a, b] of geneoNoteSyncCommon(left.map(key), right.map(key)) || [])
    {
        changed(a, b);
        rows.push({ left: left[i++], right: right[j++], changed: false });
    }
    changed(left.length, right.length);
    return rows;
}

function geneoNoteSyncTokens(paragraph)
{
    return (paragraph?.runs || []).flatMap(run => run.text.split(/(\s+)/).filter(Boolean)
        .map(text => ({ text, attributes: run.attributes, key: `${text}\u0000${JSON.stringify(run.attributes)}` })));
}

// Marks the words of each side that the other side does not have, with the
// spaces between marked words, so a changed phrase is one highlight.
function geneoNoteSyncMarkedTokens(left, right)
{
    const sides = [geneoNoteSyncTokens(left), geneoNoteSyncTokens(right)];
    const pairs = geneoNoteSyncCommon(sides[0].map(token => token.key), sides[1].map(token => token.key));
    sides.forEach((tokens, side) =>
    {
        const kept = new Set(pairs?.map(pair => pair[side]));
        tokens.forEach((token, index) => { token.marked = !kept.has(index) && Boolean(token.text.trim()); });
        tokens.forEach((token, index) =>
        {
            if (!token.text.trim()) token.marked = Boolean(tokens[index - 1]?.marked && tokens[index + 1]?.marked);
        });
    });
    return sides;
}

function geneoNoteSyncParagraphHtml(paragraph, tokens, listNumber)
{
    let html = '';
    let open = false;
    for (const token of tokens)
    {
        if (Boolean(token.marked) !== open) { html += open ? '</mark>' : '<mark>'; open = !open; }
        html += renderRichTextInline(token.text, token.attributes);
    }
    if (open) html += '</mark>';
    const block = paragraph.block;
    const classes = richTextBlockClassAttribute(block);
    const content = html || '<br>';
    if (block.list)
        return block.list === 'ordered' ? `<ol start="${listNumber}"><li${classes}>${content}</li></ol>` : `<ul><li${classes}>${content}</li></ul>`;
    if (block.header === 2 || block.header === 3) return `<h${block.header}${classes}>${content}</h${block.header}>`;
    return block.blockquote === true ? `<blockquote${classes}>${content}</blockquote>` : `<p${classes}>${content}</p>`;
}

// Keeps one unchanged paragraph beside each change and folds longer unchanged
// stretches into one line, unless the review was unfolded.
function geneoNoteSyncVisibleRows(rows, expanded)
{
    if (expanded) return rows;
    const visible = [];
    let index = 0;
    while (index < rows.length)
    {
        if (rows[index].changed) { visible.push(rows[index++]); continue; }
        let end = index;
        while (end < rows.length && !rows[end].changed) end++;
        const head = index > 0 ? 1 : 0;
        const tail = end < rows.length ? 1 : 0;
        if (end - index > head + tail + 1)
        {
            visible.push(...rows.slice(index, index + head), { folded: end - index - head - tail }, ...rows.slice(end - tail, end));
        }
        else visible.push(...rows.slice(index, end));
        index = end;
    }
    return visible;
}

function renderGeneographNoteSyncField(label, field, left, right, choice, options)
{
    const rows = geneoNoteSyncRows(left, right);
    const listNumbers = [0, 0];
    const numbered = rows.map(row => ({ ...row, numbers: [row.left, row.right].map((paragraph, side) =>
        (listNumbers[side] = paragraph?.block.list === 'ordered' ? listNumbers[side] + 1 : paragraph ? 0 : listNumbers[side])) }));
    const sideClass = ['is-canvas', 'is-notes'];
    const cell = (row, side) =>
    {
        if (row.folded)
            return `<div class="geneo-note-sync-fold ${sideClass[side]}">${escapeHtml(geneoText('noteSync.unchanged', { count: row.folded }))}
                <button type="button" class="gr-text" data-geneo-sync-expand>${escapeHtml(geneoText('noteSync.showUnchanged'))}</button></div>`;
        const paragraph = side ? row.right : row.left;
        if (!paragraph) return `<div class="geneo-note-sync-cell ${sideClass[side]} is-missing" aria-hidden="true"></div>`;
        const tokens = row.changed ? geneoNoteSyncMarkedTokens(row.left, row.right)[side] : geneoNoteSyncTokens(paragraph);
        return `<div class="geneo-note-sync-cell ${sideClass[side]} ${row.changed ? 'is-changed' : ''}">${geneoNoteSyncParagraphHtml(paragraph, tokens, row.numbers[side])}</div>`;
    };
    const visible = geneoNoteSyncVisibleRows(numbered, options.expanded);
    // 'notes' copies the sticky to Notes and 'board' copies the note to the canvas.
    const role = side => !choice ? '' : (choice === 'notes') === (side === 0) ? 'source' : 'destination';
    const heading = (side, name) => `<div class="geneo-note-sync-heading ${sideClass[side]} ${role(side) ? `is-${role(side)}` : ''}"><strong>${escapeHtml(name)}</strong>${role(side)
        ? `<span>${escapeHtml(geneoText(role(side) === 'source' ? 'noteSync.copiedFrom' : 'noteSync.replaced'))}</span>` : ''}</div>`;
    const source = { notes: 'board', board: 'tree' };
    return `<section class="gr-fact geneo-note-sync-field ${field === 'title' ? 'is-title' : ''}" aria-label="${escapeHtml(label)}"><h4>${escapeHtml(label)}</h4>
        <div class="geneo-note-sync-diff" style="--geneo-note-sync-rows: ${visible.length + 1}">
          ${heading(0, geneoText('recordSync.onCanvas'))}
          <div class="gr-transfers">${geneoReviewTransfers(label, source[choice] || '', `data-geneo-sync-field="${field}"`, options)}</div>
          ${heading(1, geneoText('noteSync.inNotes'))}
          ${visible.map(row => cell(row, 0) + cell(row, 1)).join('')}
          <div class="geneo-note-sync-end is-canvas"></div><div class="geneo-note-sync-end is-notes"></div>
        </div></section>`;
}

function renderGeneographNoteSyncRows({ node, note, differences }, choices, view = {})
{
    const inNotes = geneoLinkedNoteContent(note);
    const labels = { board: geneoText('noteSync.copyToNotes'), tree: geneoText('review.copyToBoard') };
    const title = value => [{ runs: [{ text: value, attributes: {} }], block: {} }];
    const sides = {
        title: [title(geneoNodeTitle(node)), title(noteDisplayTitle(note)), { boardBlocked: !node.name }],
        content: [geneoNoteSyncParagraphs(geneoNodeDisplayText(node), geneoNodeDisplayDelta(node)),
            geneoNoteSyncParagraphs(inNotes.text, inNotes.textDelta), {}]
    };
    return differences.map(field => renderGeneographNoteSyncField(geneoText(`noteSync.fields.${field}`), field,
        sides[field][0], sides[field][1], choices[field], { labels, expanded: view.expanded, ...sides[field][2] })).join('');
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
        columnHeadings: false,
        className: 'geneo-note-sync-modal',
        apply: (choices, signature) => applyGeneographNoteSync(nodeId, choices, signature)
    });
}

// Save as note (#758): a board-only sticky with content becomes a new note in
// Notes, and the sticky links to it in one board Undo step. Undo leaves the note.
// All of the sticky's text becomes the note's content. The title is optional.
function geneoStickyCanSaveAsNote(node)
{
    return node?.type === 'sticky' && !node.noteRef && geneoNodeDisplayText(node).trim() !== '';
}

// The sticky's own name, or the start of its first line with text.
function geneoStickySuggestedTitle(node)
{
    const name = normalizeGeneographLayerName(node.name);
    if (name) return name;
    const line = geneoNodeDisplayText(node).split('\n').find(item => item.trim())?.trim() || '';
    if (line.length <= 60) return line;
    const start = line.slice(0, 60);
    return `${(/\s/.test(line[60]) ? start : start.replace(/\s+\S*$/, '')).trimEnd()}…`;
}

function geneoStickyNoteBody(node)
{
    const delta = normalizeRichTextDelta(geneoNodeDisplayDelta(node));
    return delta?.ops.some(op => op.attributes || typeof op.insert !== 'string')
        ? { body: plainTextFromRichTextDelta(delta), bodyDelta: delta, bodyFormat: 'quill-delta-v1' }
        : { body: geneoNodeDisplayText(node), bodyDelta: null, bodyFormat: '' };
}

// Returns the new note, or null when the sticky, board or collection is no longer valid.
function saveGeneographStickyAsNote(nodeId, { title = '', collectionId = '' } = {})
{
    const board = selectedGeneographBoard();
    const node = getGeneographNode(nodeId);
    const noteTitle = String(title).trim();
    if (!board || !geneoStickyCanSaveAsNote(node)) return null;
    const collection = collectionId ? getNoteCollection(collectionId, { projectId: board.projectId }) : null;
    if (collectionId && (!collection || collection.deleted)) return null;
    const content = geneoStickyNoteBody(node);
    const note = createCentralNote({ projectId: board.projectId, title: noteTitle, collectionIds: collection ? [collection.id] : [],
        inheritActiveContext: false, inheritActiveCollection: false, activate: false, renderAfterCreate: false,
        focusTitleAfterCreate: false, showCreatedToast: false });
    if (!note) return null;
    // Without a title the note is shown as untitled in every language.
    Object.assign(note, content, { title: noteTitle });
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
                <input id="geneoSaveNoteName" type="text" autocomplete="off" data-user-content value="${escapeHtml(geneoStickySuggestedTitle(node))}">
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
