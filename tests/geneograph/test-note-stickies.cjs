'use strict';

// Stickies linked to project notes (#756, #757, #758, #862): their own title and
// text, the differences from the note, the reviewed sync in both directions with
// Undo and Redo, the aligned comparison in the review, deletion and .ggboard export keeping the sticky's text, adding
// existing notes from the toolbar and saving a sticky as a note.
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
const linkedSticky = (id, noteId, extra = {}) => ({ id, type: 'sticky', noteRef: { scope: 'project', id: noteId }, name: 'Census 1881',
    text: '', textFormat: '', textDelta: null, x: 0, y: 0, width: 220, height: 200, ...extra });
const plain = value => JSON.parse(JSON.stringify(value));

function testStickyKeepsItsOwnContent()
{
    const { context, board } = createContext();
    const rich = note('n1', {
        body: 'Living at Mill Lane',
        bodyDelta: { ops: [{ insert: 'Living at ' }, { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' }] },
        bodyFormat: 'quill-delta-v1',
        checklist: [{ id: 'c1', text: 'Order copy', done: true }]
    });
    context.sampleData.notes.push(rich, note('n2', { body: 'Plain line' }), note('other', { projectId: 'p2' }));
    const sticky = { id: 's1', ...context.geneoNoteStickyNode(rich) };
    board.diagram.nodes.push(sticky);
    const differences = () => plain(context.geneoNoteDifferences(sticky, rich));

    assert.deepEqual([sticky.name, sticky.text, sticky.textFormat], ['Census 1881', 'Living at Mill Lane', 'quill-delta-v1'],
        'A new linked sticky starts with the note title and body, without the checklist');
    assert.deepEqual(differences(), []);
    assert.equal(context.geneoNodeDisplayDelta(sticky), context.geneoNodeDisplayDelta(sticky), 'Unchanged notes reuse the content');

    // A translated sample note is shown translated only while the sticky matches it.
    context.localizedNoteBodyDelta = () => ({ ops: [{ insert: 'Перевод\n' }] });
    context.state.language = 'ru';
    assert.equal(context.geneoNodeDisplayText(sticky), 'Перевод');
    rich.body = 'Living at Mill Road';
    rich.bodyDelta = { ops: [{ insert: 'Living at Mill Road\n' }] };
    assert.equal(context.geneoNodeDisplayText(sticky), 'Living at Mill Lane', 'An edit in Notes never changes the sticky');
    assert.deepEqual(differences(), ['content']);
    rich.title = 'Census 1891';
    assert.deepEqual(differences(), ['title', 'content']);

    // Equal text compares equal however it is stored; formatting counts as a difference.
    const plainNote = context.sampleData.notes[1];
    const other = linkedSticky('s2', 'n2', { text: 'Plain line', textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Plain line\n' }] } });
    assert.deepEqual(plain(context.geneoNoteDifferences(other, plainNote)), []);
    other.textDelta = { ops: [{ insert: 'Plain line', attributes: { bold: true } }, { insert: '\n' }] };
    assert.deepEqual(plain(context.geneoNoteDifferences(other, plainNote)), ['content']);
    const longTitle = note('n9', { title: 'Long title '.repeat(20) });
    assert.deepEqual(plain(context.geneoNoteDifferences({ ...context.geneoNoteStickyNode(longTitle) }, longTitle)), [],
        'A title cut to the object name length is not a difference');

    sticky.noteRef.id = 'other';
    assert.equal(context.geneoLinkedNote(sticky), null, 'Another project\'s note is not linked');
    assert.equal(context.geneoNodeDisplayText(sticky), 'Living at Mill Lane', 'A sticky without its note keeps its text');
}

function testDeletionKeepsBoardCopies()
{
    const { context, board } = createContext();
    context.sampleData.notes.push(note('n1', { body: 'Kept text' }), note('n2'));
    const otherBoard = { id: 'b2', projectId: 'p2', modifiedAt: 'm1', diagram: { nodes: [linkedSticky('x1', 'n1')] } };
    context.sampleData.boards.push(otherBoard);
    board.diagram.nodes.push(linkedSticky('s1', 'n1', { text: 'Edited on the canvas' }), linkedSticky('s2', 'n2'),
        { id: 's3', type: 'sticky', text: 'Board only', textFormat: '', textDelta: null });

    assert.equal(context.geneoBoardsWithNoteStickies(['n1'], 'p1').length, 1);
    assert.equal(context.geneoBoardsWithNoteStickies(['missing'], 'p1').length, 0);
    assert.equal(context.geneoKeepNoteStickiesOnBoards(['n1'], 'p1'), 1, 'One board keeps a copy');
    const [kept, linked] = board.diagram.nodes;
    assert.equal('noteRef' in kept, false);
    assert.equal(kept.text, 'Edited on the canvas', 'Deleting the note keeps the sticky\'s own text');
    assert.equal(kept.name, 'Census 1881');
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
    context.sampleData.notes.push(note('n1'), note('n2', { archived: true, body: 'Second' }), note('n3'));
    board.diagram.nodes.push(linkedSticky('s1', 'n1'), { id: 'p', type: 'panel', order: 4 });

    assert.deepEqual(plain(context.geneoBoardNoteIds(board.diagram)), ['n1']);
    const added = context.geneoAddNoteStickies(board, ['n1', 'n2', 'n3', 'n3']);
    assert.equal(added.length, 2, 'Notes already on the board and repeats are skipped');
    assert.equal(pushes, 1, 'One undo step');
    assert.equal(touched, 1);
    const nodes = board.diagram.nodes.slice(2);
    assert.deepEqual(plain(nodes.map(node => [node.noteRef.id, node.text, node.x, node.y, node.order, node.parentPanelId])),
        [['n2', 'Second', 0, 40, 5, null], ['n3', '', 300, 40, 6, null]], 'Archived notes are added too, in the grid');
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
    assert.equal(context.geneoStickySuggestedTitle(plainSticky), 'First line', 'The first line with text is suggested');
    assert.equal(context.geneoStickySuggestedTitle({ ...plainSticky, name: 'Census' }), 'Census', 'The sticky\'s own name comes first');
    assert.equal(context.geneoStickySuggestedTitle({ type: 'sticky', text: 'Barnaby mentioned a relative named Dave, who could have been Archibald\'s brother' }),
        'Barnaby mentioned a relative named Dave, who could have been…', 'A long line is shortened at a word');

    assert.deepEqual(plain(context.geneoStickyNoteBody(rich)), { body: 'Mill Lane\nLiving at Mill Lane', bodyFormat: 'quill-delta-v1',
        bodyDelta: rich.textDelta }, 'All formatted content is kept');
    assert.deepEqual(plain(context.geneoStickyNoteBody(plainSticky)), { body: plainSticky.text, bodyDelta: null, bodyFormat: '' },
        'All plain content is kept');

    assert.equal(context.saveGeneographStickyAsNote('s1', { title: 'Mill Lane', collectionId: 'c2' }), null, 'Another project\'s collection is refused');
    assert.equal(created, null);
    const saved = context.saveGeneographStickyAsNote('s1', { title: ' Mill Lane ', collectionId: 'c1' });
    assert.equal(saved.title, 'Mill Lane');
    assert.equal(saved.body, 'Mill Lane\nLiving at Mill Lane', 'A title equal to the first line does not take it from the content');
    assert.deepEqual(plain(created), { projectId: 'p1', title: 'Mill Lane', collectionIds: ['c1'], inheritActiveContext: false,
        inheritActiveCollection: false, activate: false, renderAfterCreate: false, focusTitleAfterCreate: false, showCreatedToast: false });
    assert.deepEqual(plain(rich.noteRef), { scope: 'project', id: 'new' });
    assert.deepEqual([rich.name, rich.text, rich.textFormat], ['Mill Lane', 'Mill Lane\nLiving at Mill Lane', 'quill-delta-v1']);
    assert.deepEqual(plain(context.geneoNoteDifferences(rich, saved)), [], 'The sticky and the note start equal');
    assert.equal(pushes, 1, 'One board Undo step');
    assert.equal(context.saveGeneographStickyAsNote('s1', { title: 'Again' }), null, 'A linked sticky cannot be saved again');
    assert.equal(pushes, 1);

    const single = { id: 's4', type: 'sticky', text: 'One line', textFormat: '', textDelta: null };
    board.diagram.nodes.push(single);
    context.sampleData.notes = context.sampleData.notes.filter(item => item !== saved);
    const untitled = context.saveGeneographStickyAsNote('s4', { title: ' ' });
    assert.deepEqual([untitled.title, untitled.body, single.text], ['', 'One line', 'One line'], 'The title is optional and the content stays');
    assert.deepEqual(plain(context.geneoNoteDifferences(single, untitled)), []);
}

function testSyncBothDirections()
{
    const { context, board } = createContext();
    const touched = [];
    const authored = [];
    const undo = [];
    Object.assign(context, {
        markBuiltInSampleFieldAuthored: (_record, field) => authored.push(field),
        touchNote: record => touched.push(record.id),
        touchGeneographBoard() {},
        getGeneographNode: id => board.diagram.nodes.find(node => node.id === id) || null,
        geneoPushHistory: () => undo.push('diagram'),
        geneoPushHistorySnapshot: snapshot => undo.push(snapshot)
    });
    const record = note('n1', { body: 'In Notes', checklist: [{ id: 'c1', text: 'Keep', done: false }], collectionIds: ['c'] });
    context.sampleData.notes.push(record);
    const bold = { ops: [{ insert: 'On canvas', attributes: { bold: true } }, { insert: '\n' }] };
    const sticky = linkedSticky('s1', 'n1', { name: 'Canvas title', text: 'On canvas', textFormat: 'quill-delta-v1', textDelta: bold });
    const second = linkedSticky('s2', 'n1', { text: 'In Notes' });
    board.diagram.nodes.push(sticky, second);
    const signature = () => context.geneoNoteSyncSignature(context.resolveGeneographStickyNote('s1'));
    const state = () => JSON.stringify([sticky, record]);

    const before = state();
    assert.equal(context.applyGeneographNoteSync('s1', {}, signature()), false, 'Nothing is chosen by default');
    assert.equal(context.applyGeneographNoteSync('s1', { title: 'notes' }, 'stale'), false, 'A stale review is refused');
    assert.equal(state(), before);
    assert.equal(undo.length, 0);

    // Mixed directions in one review.
    assert.equal(context.applyGeneographNoteSync('s1', { title: 'board', content: 'notes' }, signature()), true);
    assert.deepEqual([sticky.name, record.title], ['Census 1881', 'Census 1881']);
    assert.deepEqual(plain(record.bodyDelta), bold, 'Formatting is kept');
    assert.equal(record.body, 'On canvas');
    assert.equal(record.checklist.length, 1);
    assert.deepEqual(record.collectionIds, ['c'], 'Other note data is kept');
    assert.deepEqual(plain(context.geneoNoteDifferences(sticky, record)), []);
    assert.equal(second.text, 'In Notes', 'Another sticky of the note stays as it is');
    assert.deepEqual(plain(context.geneoNoteDifferences(second, record)), ['content']);
    assert.deepEqual([undo.length, touched, authored], [1, ['n1'], ['body']]);

    const entry = JSON.parse(undo[0]);
    assert.equal(context.geneoRestoreNoteHistory(entry), true, 'Undo restores both');
    assert.equal(state(), before);
    assert.equal(context.geneoRestoreNoteHistory({ ...entry, side: 'after' }), true, 'Redo applies it again');
    assert.equal(record.body, 'On canvas');
    record.body = 'Changed in Notes';
    assert.equal(context.geneoNoteHistoryCanRestore(entry), false);
    assert.equal(context.geneoRestoreNoteHistory(entry), false, 'A later change in Notes is never overwritten');

    // Notes to canvas only: the note is not written.
    Object.assign(record, { body: 'Plain again', bodyDelta: null, bodyFormat: '' });
    const noteBefore = JSON.stringify(record);
    assert.equal(context.applyGeneographNoteSync('s1', { content: 'board' }, signature()), true);
    assert.deepEqual([sticky.text, sticky.textFormat, sticky.textDelta], ['Plain again', '', null]);
    assert.equal(JSON.stringify(record), noteBefore);
    assert.equal(undo.at(-1), 'diagram');

    sticky.name = '';
    assert.equal(context.applyGeneographNoteSync('s1', { title: 'notes' }, signature()), false, 'A sticky without a title cannot clear the note title');
}

// The review shows aligned paragraphs, marks only the differing words, keeps
// formatting and folds long unchanged stretches (#942).
function testSyncReviewComparison()
{
    const { context } = createContext();
    const paragraphs = (...lines) => context.geneoNoteSyncParagraphs(lines.join('\n'), null);
    const canvas = context.geneoNoteSyncParagraphs('', { ops: [
        { insert: 'Heading' }, { insert: '\n', attributes: { header: 3 } },
        { insert: 'Born in ' }, { insert: 'Pawford', attributes: { bold: true } }, { insert: ' in 1949.\nSame line\nOnly on the canvas\n' }] });
    assert.deepEqual(plain(canvas.map(paragraph => paragraph.block)), [{ header: 3 }, {}, {}, {}], 'Block formatting stays with its paragraph');
    const notes = context.geneoNoteSyncParagraphs('', { ops: [
        { insert: 'Heading' }, { insert: '\n', attributes: { header: 3 } },
        { insert: 'Born in ' }, { insert: 'Pawford', attributes: { bold: true } }, { insert: ' in 1950.\nSame line\n' }] });
    const rows = context.geneoNoteSyncRows(canvas, notes);
    assert.deepEqual(plain(rows.map(row => [Boolean(row.left), Boolean(row.right), row.changed])),
        [[true, true, false], [true, true, true], [true, true, false], [true, false, true]], 'Equal paragraphs line up and one-sided ones leave a gap');

    const [left, right] = context.geneoNoteSyncMarkedTokens(rows[1].left, rows[1].right);
    assert.deepEqual(plain(left.filter(token => token.marked).map(token => token.text)), ['1949.']);
    assert.deepEqual(plain(right.filter(token => token.marked).map(token => token.text)), ['1950.']);
    assert.equal(context.geneoNoteSyncParagraphHtml(rows[1].left, left, 0), '<p>Born in <strong>Pawford</strong> in <mark>1949.</mark></p>',
        'Formatting is kept and only the differing word is marked');
    assert.equal(context.geneoNoteSyncParagraphHtml(rows[0].left, context.geneoNoteSyncTokens(rows[0].left), 0), '<h3>Heading</h3>');
    const phrase = context.geneoNoteSyncMarkedTokens(paragraphs('a b c d')[0], paragraphs('a x y d')[0])[1];
    assert.equal(context.geneoNoteSyncParagraphHtml(paragraphs('a x y d')[0], phrase, 0), '<p>a <mark>x y</mark> d</p>', 'A changed phrase is one highlight');
    const bolded = context.geneoNoteSyncMarkedTokens(paragraphs('Pawford')[0], { runs: [{ text: 'Pawford', attributes: { bold: true } }], block: {} });
    assert.deepEqual(plain(bolded.map(tokens => tokens[0].marked)), [true, true], 'A formatting change marks the word');

    const long = Array.from({ length: 8 }, (_, index) => `Line ${index}`);
    const changedLong = [...long.slice(0, 6), 'Edited', long[7]];
    const visible = context.geneoNoteSyncVisibleRows(context.geneoNoteSyncRows(paragraphs(...long), paragraphs(...changedLong)), false);
    assert.deepEqual(plain(visible.map(row => row.folded || (row.changed ? 'changed' : row.left.runs[0].text))),
        [5, 'Line 5', 'changed', 'Line 7'], 'Long unchanged stretches fold, keeping one paragraph beside a change');
    assert.equal(context.geneoNoteSyncVisibleRows(context.geneoNoteSyncRows(paragraphs(...long), paragraphs(...changedLong)), true).length, 8);
}

async function testExportKeepsStickyContent()
{
    const { context, board } = createContext();
    context.sampleData.notes.push(note('n1', { body: 'Exported' }));
    board.diagram.nodes.push(linkedSticky('s1', 'n1', { name: 'Own title', text: 'Own text' }));
    const payload = JSON.parse(await context.buildGeneographBoardFile(board));
    const [sticky] = payload.board.diagram.nodes;
    assert.equal('noteRef' in sticky, false, 'The file holds a board-only sticky');
    assert.equal(sticky.text, 'Own text');
    assert.equal(sticky.name, 'Own title');
    assert.equal(board.diagram.nodes[0].noteRef.id, 'n1', 'Export leaves the live board linked');
}

Promise.resolve()
    .then(testStickyKeepsItsOwnContent)
    .then(testDeletionKeepsBoardCopies)
    .then(testAddExistingNotes)
    .then(testSaveStickyAsNote)
    .then(testSyncBothDirections)
    .then(testSyncReviewComparison)
    .then(testExportKeepsStickyContent)
    .then(() => console.log('Linked sticky content, reviewed note sync, deletion, export, add-note and save-as-note checks passed.'))
    .catch(error =>
    {
        console.error(error);
        process.exitCode = 1;
    });
