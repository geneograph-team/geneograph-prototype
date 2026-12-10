'use strict';

// Stickies linked to project notes (#756): the displayed content, deletion
// keeping board-only copies and .ggboard export of the note content.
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
        geneoText: (key, options) => key === 'note.checklistProgress' ? `${options.done} of ${options.count} done` : key,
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
    vm.runInContext(section(boardFiles, 'geneoBoardImageData', 'downloadGeneographBoardFile').replace(/async\s*$/, ''), context);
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

    assert.equal(context.geneoNodeDisplayText(sticky), 'Census 1881\nLiving at Mill Lane\n1 of 2 done');
    assert.deepEqual(plain(context.geneoNodeDisplayDelta(sticky).ops), [
        { insert: 'Census 1881', attributes: { bold: true } }, { insert: '\n' },
        { insert: 'Living at ' }, { insert: 'Mill Lane', attributes: { italic: true } }, { insert: '\n' },
        { insert: '1 of 2 done\n' }
    ], 'Title in bold, formatted body, then checklist progress');
    assert.equal(context.geneoNodeTextSource(sticky).textFormat, 'quill-delta-v1');
    assert.equal(context.geneoNodeDisplayDelta(sticky), context.geneoNodeDisplayDelta(sticky), 'Unchanged notes reuse the content');

    // Editing the note updates the sticky.
    rich.title = 'Census 1891';
    rich.checklist[1].done = true;
    assert.equal(context.geneoNodeDisplayText(sticky), 'Census 1891\nLiving at Mill Lane\n2 of 2 done');

    sticky.noteRef.id = 'n2';
    assert.equal(context.geneoNodeDisplayText(sticky), 'Census 1881\nPlain line', 'Plain bodies and no checklist line');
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
    assert.equal(kept.text, 'Census 1881\nKept text');
    assert.equal(kept.textFormat, 'quill-delta-v1');
    assert.equal(kept.textDelta.ops[0].attributes.bold, true, 'The copy keeps the formatting');
    assert.equal(linked.noteRef.id, 'n2', 'Other notes stay linked');
    assert.notEqual(board.modifiedAt, 'm1');
    assert.equal(context.geneoHistoryRuntime.undo.length, 0, 'Undo cannot restore a link to a deleted note');
    assert.equal(otherBoard.diagram.nodes[0].noteRef.id, 'n1', 'Other projects are untouched');
}

async function testExportEmbedsNoteContent()
{
    const { context, board } = createContext();
    context.sampleData.notes.push(note('n1', { body: 'Exported' }));
    board.diagram.nodes.push(linkedSticky('s1', 'n1'));
    const payload = JSON.parse(await context.buildGeneographBoardFile(board));
    const [sticky] = payload.board.diagram.nodes;
    assert.equal('noteRef' in sticky, false, 'The file holds a board-only sticky');
    assert.equal(sticky.text, 'Census 1881\nExported');
    assert.equal(sticky.textFormat, 'quill-delta-v1');
    assert.equal(board.diagram.nodes[0].noteRef.id, 'n1', 'Export leaves the live board linked');
}

Promise.resolve()
    .then(testDisplayedContent)
    .then(testDeletionKeepsBoardCopies)
    .then(testExportEmbedsNoteContent)
    .then(() => console.log('Linked note sticky content, deletion copies and export checks passed.'))
    .catch(error =>
    {
        console.error(error);
        process.exitCode = 1;
    });
