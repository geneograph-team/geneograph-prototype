'use strict';

// Stickies linked to project notes (#756, #757, #758): the displayed content,
// deletion keeping board-only copies, .ggboard export of the note content,
// adding existing notes from the board toolbar, saving a sticky as a note and
// editing the note body and title from the board with Undo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('./source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const model = read('modules/geneograph/geneograph-model.js');
const boardFiles = read('modules/geneograph/geneograph-board-files.js');

function createContext()
{
    const board = { id: 'b1', projectId: 'p1', title: 'Board', description: '', modifiedAt: 'm1',
        diagram: { people: [], assets: [], families: [], connections: [], nodes: [] } };
    const context = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, WeakMap, Promise, Error, JSON, Date, structuredClone, Blob,
        state: { language: 'en' },
        sampleData: { notes: [], boards: [board] },
        geneoText: key => key,
        normalizeGeneographLayerName: value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
        noteDisplayTitle: note => note.title || 'Untitled note',
        localizedNoteBodyText: value => String(value || ''),
        localizedNoteBodyDelta: delta => delta,
        geneoBoardSampleText: (_collection, _item, _field, value) => String(value ?? ''),
        geneoNodeDefaults: () => ({ width: 220, height: 200, appearance: { fontSize: 15 } }),
        invalidateGeneographBoardPreview() {},
        geneoHistoryRuntime: { boardId: 'b1', undo: ['before'], redo: [] },
        captureGeneographViewport: () => null,
        geneoSavedViewport: () => null,
        getPerson: () => null
    });
    context.getNote = (id, { projectId } = {}) =>
        context.sampleData.notes.find(note => note.id === id && note.projectId === projectId) || null;
    context.selectedGeneographBoard = () => board;
    vm.runInContext(read('shared/rich-text.js'), context);
    vm.runInContext(section(model, 'geneoLinkedNote', 'geneoNodeFieldDisplayValue'), context);
    vm.runInContext(read('modules/geneograph/geneograph-note-picker.js'), context);
    vm.runInContext(`const GENEO_BOARD_FILE_FORMAT = 'geneograph-board'; const GENEO_BOARD_FILE_VERSION = 1; const GENEO_BOARD_FILE_MAX_BYTES = 100 * 1024 * 1024;`, context);
    vm.runInContext(section(boardFiles, 'geneoBoardFileError', 'geneoBoardFileErrorToast'), context);
    vm.runInContext(section(boardFiles, 'geneoBoardImageData', 'renderGeneographBoardFileExport').replace(/async\s*$/, ''), context);
    return { context, board };
}

const note = (id, extra = {}) => ({ id, projectId: 'p1', title: 'Census 1881', body: '', bodyDelta: null, bodyFormat: '',
    checklist: [], updatedAt: '2026-12-01T00:00:00.000Z', ...extra });
const linkedSticky = (id, noteId) => ({ id, type: 'sticky', noteRef: { scope: 'project', id: noteId }, text: '', textFormat: '', textDelta: null,
    x: 0, y: 0, width: 220, height: 200 });
const plain = value => JSON.parse(JSON.stringify(value));

function testDisplayedContent()
{
    const { context, board } = createContext();
    const rich = note('n1', {
        body: 'Living at Mill Lane',
        bodyDelta: { ops: [{ insert: 'Living at ' }, { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' }] },
        bodyFormat: 'quill-delta-v1',
        checklist: [{ id: 'c1', text: 'Order copy', done: true }, { id: 'c2', text: 'Transcribe', done: false }]
    });
    context.sampleData.notes.push(rich, note('n2', { body: 'Plain line' }), note('other', { projectId: 'p2' }));
    const sticky = linkedSticky('s1', 'n1');
    board.diagram.nodes.push(sticky);

    assert.equal(context.geneoNodeDisplayText(sticky), 'Living at Mill Lane', 'Only the body; the title is the object name');
    assert.deepEqual(plain(context.geneoNodeDisplayDelta(sticky).ops), [
        { insert: 'Living at ' }, { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' }
    ], 'The formatted body without the checklist');
    assert.equal(context.geneoNodeTextSource(sticky).textFormat, 'quill-delta-v1');
    assert.equal(context.geneoNodeDisplayDelta(sticky), context.geneoNodeDisplayDelta(sticky), 'Unchanged notes reuse the content');

    // Editing the note updates the sticky.
    rich.body = 'Living at Mill Road';
    rich.bodyDelta = { ops: [{ insert: 'Living at Mill Road\n' }] };
    assert.equal(context.geneoNodeDisplayText(sticky), 'Living at Mill Road');

    sticky.noteRef.id = 'n2';
    assert.equal(context.geneoNodeDisplayText(sticky), 'Plain line');
    assert.equal(context.geneoNodeDisplayDelta(sticky), null, 'Plain bodies stay plain');
    sticky.noteRef.id = 'other';
    assert.equal(context.geneoLinkedNote(sticky), null, 'Another project\'s note is not shown');
    assert.equal(context.geneoNodeDisplayText(sticky), '');

    const boardOnly = { id: 's2', type: 'sticky', text: 'Board text', textFormat: '', textDelta: null };
    assert.equal(context.geneoLinkedNote(boardOnly), null);
    assert.equal(context.geneoNodeDisplayText(boardOnly), 'Board text');
}

function testDeletionKeepsBoardCopies()
{
    const { context, board } = createContext();
    context.sampleData.notes.push(note('n1', { body: 'Kept text' }), note('n2'));
    const otherBoard = { id: 'b2', projectId: 'p2', modifiedAt: 'm1', diagram: { nodes: [linkedSticky('x1', 'n1')] } };
    context.sampleData.boards.push(otherBoard);
    board.diagram.nodes.push(linkedSticky('s1', 'n1'), linkedSticky('s2', 'n2'),
        { id: 's3', type: 'sticky', text: 'Board only', textFormat: '', textDelta: null });

    assert.equal(context.geneoBoardsWithNoteStickies(['n1'], 'p1').length, 1);
    assert.equal(context.geneoBoardsWithNoteStickies(['missing'], 'p1').length, 0);
    assert.equal(context.geneoKeepNoteStickiesOnBoards(['n1'], 'p1'), 1, 'One board keeps a copy');
    const [kept, linked] = board.diagram.nodes;
    assert.equal('noteRef' in kept, false);
    assert.equal(kept.text, 'Kept text');
    assert.equal(kept.name, 'Census 1881', 'The copy is named after the note');
    assert.equal(linked.noteRef.id, 'n2', 'Other notes stay linked');
    assert.notEqual(board.modifiedAt, 'm1');
    assert.equal(context.geneoHistoryRuntime.undo.length, 0, 'Undo cannot restore a link to a deleted note');
    assert.equal(otherBoard.diagram.nodes[0].noteRef.id, 'n1', 'Other projects are untouched');
}

function testAddExistingNotes()
{
    const { context, board } = createContext();
    let pushes = 0;
    let touched = 0;
    let selection = null;
    let nextId = 0;
    Object.assign(context, {
        geneoPushHistory: () => { pushes += 1; },
        touchGeneographBoard: () => { touched += 1; },
        setGeneographNodeSelection: (ids, primary) => { selection = { ids, primary }; },
        createRuntimeId: prefix => `${prefix}-${++nextId}`,
        geneoImageBatchLayout: items => items.map((item, index) => ({ ...item, position: { x: index * 300, y: 40 } }))
    });
    context.sampleData.notes.push(note('n1'), note('n2', { archived: true }), note('n3'));
    board.diagram.nodes.push(linkedSticky('s1', 'n1'), { id: 'p', type: 'panel', order: 4 });

    assert.deepEqual(plain(context.geneoBoardNoteIds(board.diagram)), ['n1']);
    const added = context.geneoAddNoteStickies(board, ['n1', 'n2', 'n3', 'n3']);
    assert.equal(added.length, 2, 'Notes already on the board and repeats are skipped');
    assert.equal(pushes, 1, 'One undo step');
    assert.equal(touched, 1);
    const nodes = board.diagram.nodes.slice(2);
    assert.deepEqual(plain(nodes.map(node => [node.noteRef.id, node.text, node.x, node.y, node.order, node.parentPanelId])),
        [['n2', '', 0, 40, 5, null], ['n3', '', 300, 40, 6, null]], 'Archived notes are added too, in the grid');
    assert.deepEqual(plain(selection), plain({ ids: added, primary: added[1] }), 'The new stickies are selected');

    assert.deepEqual(plain(context.geneoAddNoteStickies(board, ['n1', 'n3'])), [], 'Nothing to add changes nothing');
    assert.equal(pushes, 1);
    assert.equal(context.geneoAddNoteStickies(board, ['missing']), null, 'A note that is gone stops the save');
    context.selectedGeneographBoard = () => null;
    context.sampleData.notes.push(note('n4'));
    assert.equal(context.geneoAddNoteStickies(board, ['n4']), null, 'A board that is no longer open is not changed');
    assert.equal(pushes, 1);
    assert.equal(board.diagram.nodes.length, 4);
}

function testSaveStickyAsNote()
{
    const { context, board } = createContext();
    let pushes = 0;
    let created = null;
    Object.assign(context, {
        geneoPushHistory: () => { pushes += 1; },
        touchGeneographBoard() {},
        markPrototypeSessionEdited() {},
        getGeneographNode: id => board.diagram.nodes.find(node => node.id === id) || null,
        getNoteCollection: (id, { projectId }) => [{ id: 'c1', projectId: 'p1' }, { id: 'c2', projectId: 'p2' }]
            .find(item => item.id === id && item.projectId === projectId) || null,
        createCentralNote: options =>
        {
            created = options;
            const record = note('new', { title: options.title, collectionIds: options.collectionIds });
            context.sampleData.notes.push(record);
            return record;
        }
    });
    const rich = { id: 's1', type: 'sticky', text: 'Mill Lane\nLiving at Mill Lane', textFormat: 'quill-delta-v1',
        textDelta: { ops: [{ insert: 'Mill Lane', attributes: { bold: true } }, { insert: '\nLiving at ' },
            { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' }] } };
    const plainSticky = { id: 's2', type: 'sticky', text: '\nFirst line\n\nSecond', textFormat: '', textDelta: null };
    board.diagram.nodes.push(rich, plainSticky, { id: 's3', type: 'sticky', text: '  \n', textFormat: '', textDelta: null },
        { id: 't1', type: 'text', text: 'Text box', textFormat: '', textDelta: null });

    assert.equal(context.geneoStickyCanSaveAsNote(rich), true);
    assert.equal(context.geneoStickyCanSaveAsNote(board.diagram.nodes[2]), false, 'Empty stickies cannot be saved');
    assert.equal(context.geneoStickyCanSaveAsNote(board.diagram.nodes[3]), false, 'Only stickies');
    assert.equal(context.geneoStickyFirstLine(plainSticky), 'First line', 'The title is the first line with text');

    assert.deepEqual(plain(context.geneoStickyNoteBody(rich, 'Mill Lane')), { body: 'Living at Mill Lane', bodyFormat: 'quill-delta-v1',
        bodyDelta: { ops: [{ insert: 'Living at ' }, { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' }] } },
    'A first line that matches the title is dropped and formatting is kept');
    assert.equal(context.geneoStickyNoteBody(rich, 'Census').body, 'Mill Lane\nLiving at Mill Lane', 'A different title keeps the whole content');
    assert.deepEqual(plain(context.geneoStickyNoteBody(plainSticky, 'First line')), { body: 'Second', bodyDelta: null, bodyFormat: '' },
        'Plain content stays plain and leading blank lines go');

    assert.equal(context.saveGeneographStickyAsNote('s1', { title: '  ' }), null, 'A title is required');
    assert.equal(context.saveGeneographStickyAsNote('s1', { title: 'Mill Lane', collectionId: 'c2' }), null, 'Another project\'s collection is refused');
    assert.equal(created, null);
    const saved = context.saveGeneographStickyAsNote('s1', { title: ' Mill Lane ', collectionId: 'c1' });
    assert.equal(saved.title, 'Mill Lane');
    assert.equal(saved.body, 'Living at Mill Lane');
    assert.deepEqual(plain(created), { projectId: 'p1', title: 'Mill Lane', collectionIds: ['c1'], inheritActiveContext: false,
        inheritActiveCollection: false, activate: false, renderAfterCreate: false, focusTitleAfterCreate: false, showCreatedToast: false });
    assert.deepEqual(plain(rich.noteRef), { scope: 'project', id: 'new' });
    assert.deepEqual([rich.text, rich.textFormat, rich.textDelta], ['', '', null], 'The sticky now shows the note');
    assert.equal(pushes, 1, 'One board Undo step');
    assert.equal(context.saveGeneographStickyAsNote('s1', { title: 'Again' }), null, 'A linked sticky cannot be saved again');
    assert.equal(pushes, 1);
}

function testEditLinkedNoteFromBoard()
{
    const { context, board } = createContext();
    const touched = [];
    const authored = [];
    Object.assign(context, {
        markBuiltInSampleFieldAuthored: (_record, field) => authored.push(field),
        touchNote: record => touched.push(record.id),
        geneoPushHistorySnapshot: snapshot => context.geneoHistoryRuntime.undo.push(snapshot)
    });
    const record = note('n1', { body: 'Old body' });
    context.sampleData.notes.push(record);
    const sticky = linkedSticky('s1', 'n1');
    board.diagram.nodes.push(sticky);
    const undo = context.geneoHistoryRuntime.undo;
    undo.length = 0;

    assert.equal(context.geneoEditLinkedNote(sticky, { body: 'Old body' }), false, 'No change, no Undo step');
    assert.equal(context.geneoEditLinkedNote(sticky, { body: 'New body', bodyDelta: null, bodyFormat: '' }), true);
    assert.equal(record.body, 'New body');
    assert.deepEqual(authored, ['body']);
    assert.deepEqual(touched, ['n1'], 'Notes records the update');
    assert.equal(context.geneoEditLinkedNote(sticky, { title: 'Census 1891' }), true);
    assert.equal(record.title, 'Census 1891');
    assert.equal(undo.length, 2, 'Each board edit is one Undo step');

    const titleEntry = JSON.parse(undo[1]);
    assert.equal(titleEntry.geneoNoteHistory, true);
    assert.equal(context.geneoNoteHistoryCanRestore(titleEntry), true);
    assert.equal(context.geneoRestoreNoteHistory(titleEntry), true, 'Undo restores the title');
    assert.equal(record.title, 'Census 1881');
    assert.equal(record.body, 'New body');
    const redo = { ...titleEntry, side: 'after' };
    assert.equal(context.geneoRestoreNoteHistory(redo), true, 'Redo applies it again');
    assert.equal(record.title, 'Census 1891');

    // A later change in Notes is never overwritten.
    record.title = 'Changed in Notes';
    assert.equal(context.geneoNoteHistoryCanRestore(titleEntry), false);
    assert.equal(context.geneoRestoreNoteHistory(titleEntry), false);
    assert.equal(record.title, 'Changed in Notes');
    context.selectedGeneographBoard = () => ({ ...board, id: 'b2' });
    assert.equal(context.geneoNoteHistoryCanRestore(JSON.parse(undo[0])), false, 'Only on the board that made the edit');
}

async function testExportEmbedsNoteContent()
{
    const { context, board } = createContext();
    context.sampleData.notes.push(note('n1', { body: 'Exported' }));
    board.diagram.nodes.push(linkedSticky('s1', 'n1'));
    const payload = JSON.parse(await context.buildGeneographBoardFile(board));
    const [sticky] = payload.board.diagram.nodes;
    assert.equal('noteRef' in sticky, false, 'The file holds a board-only sticky');
    assert.equal(sticky.text, 'Exported');
    assert.equal(sticky.name, 'Census 1881');
    assert.equal(board.diagram.nodes[0].noteRef.id, 'n1', 'Export leaves the live board linked');
}

Promise.resolve()
    .then(testDisplayedContent)
    .then(testDeletionKeepsBoardCopies)
    .then(testAddExistingNotes)
    .then(testSaveStickyAsNote)
    .then(testEditLinkedNoteFromBoard)
    .then(testExportEmbedsNoteContent)
    .then(() => console.log('Linked note sticky content, deletion copies, add-note, save-as-note and board edit checks passed.'))
    .catch(error =>
    {
        console.error(error);
        process.exitCode = 1;
    });
