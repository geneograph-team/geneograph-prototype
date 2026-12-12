'use strict';

// Archive images on Geneograph boards (#748): .ggboard export embeds them,
// and deleting the Archive file keeps board images as board-local copies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('../geneograph/source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const records = read('modules/geneograph/geneograph-board-records.js');
const boardFiles = read('modules/geneograph/geneograph-board-files.js');
const archiveDialogs = read('modules/archive/archive-link-dialogs.js');

// A 1x1 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function createContext()
{
    let seq = 0;
    const toasts = [];
    const released = [];
    const context = vm.createContext({
        Math, Number, String, Boolean, Array, Object, Map, Set, Promise, Error, JSON, Date, structuredClone, atob, Blob,
        PHOTO_UPLOAD_ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
        PHOTO_UPLOAD_MAX_BYTES: 20 * 1024 * 1024,
        state: { archiveSelectedFileIds: [] },
        sampleData: { archiveFiles: [], boards: [], notes: [], sources: [], projects: [] },
        createRuntimeId: prefix => `${prefix}-${++seq}`,
        archiveImageSource: file => file?.previewUrl || '',
        archiveText: key => key,
        geneoText: key => key,
        showToast: message => toasts.push(message),
        archiveReleaseDocument: id => released.push(id),
        archiveUploadedImageUrls: new Map(),
        archiveDocumentBytes: new Map(),
        removeSourceLinksForTargets() {},
        markPrototypeSessionEdited() {},
        getPerson: () => null,
        getPhoto: () => null,
        captureGeneographViewport: () => null,
        geneoSavedViewport: () => null,
        geneoLinkedNote: () => null
    });
    context.archiveFileById = (id, projectId) =>
        context.sampleData.archiveFiles.find(file => file.id === id && file.projectId === projectId) || null;
    vm.runInContext(section(records, 'geneoNumber', 'geneoEffectiveCanvasTool'), context);
    vm.runInContext(section(records, 'geneoFilenameStem', 'geneoImageRecordDisplayName'), context);
    vm.runInContext(section(records, 'normalizeGeneographImageRef', 'normalizeGeneographShapeKind'), context);
    vm.runInContext(section(records, 'normalizeGeneographBoardAsset', 'getGeneographBoardAsset'), context);
    vm.runInContext(`const GENEO_BOARD_FILE_FORMAT = 'geneograph-board'; const GENEO_BOARD_FILE_VERSION = 1; const GENEO_BOARD_FILE_MAX_BYTES = 100 * 1024 * 1024;`, context);
    vm.runInContext(section(boardFiles, 'geneoBoardFileError', 'geneoBoardFileErrorToast'), context);
    vm.runInContext(section(boardFiles, 'geneoBoardImageData', 'renderGeneographBoardFileExport').replace(/async\s*$/, ''), context);
    vm.runInContext(section(archiveDialogs, 'archiveRetainBoardImages', 'openArchiveDeleteFileConfirm'), context);
    return { context, toasts, released };
}

const archiveImage = (id, previewUrl, extra = {}) => ({
    id, projectId: 'p1', folderId: null, name: `${id}.png`, kind: 'img', type: 'Image', mimeType: 'image/png',
    sizeBytes: 70, width: 1, height: 1, previewUrl, addedAt: '2026-06-02T09:20:00Z', updatedAt: '2026-06-02T09:20:00Z', ...extra
});
const imageNode = (id, fileId) => ({ id, type: 'image', imageRef: { scope: 'archive', id: fileId }, x: 0, y: 0, width: 100, height: 100 });
const boardWith = nodes => ({
    id: 'b1', projectId: 'p1', title: 'Board', description: '', modifiedAt: '2026-01-01T00:00:00.000Z',
    diagram: { people: [], assets: [], nodes, families: [], connections: [] }
});

async function testExportEmbedsArchiveImages()
{
    const { context } = createContext();
    context.sampleData.archiveFiles.push(archiveImage('af1', PNG));
    const board = boardWith([imageNode('n1', 'af1'), imageNode('n2', 'af1')]);
    const payload = JSON.parse(await context.buildGeneographBoardFile(board));
    const nodes = payload.board.diagram.nodes;
    assert.ok(nodes.every(node => node.imageRef.scope === 'board'), 'Exported nodes reference board assets');
    assert.equal(nodes[0].imageRef.id, nodes[1].imageRef.id, 'One asset per Archive image');
    const [asset] = payload.board.diagram.assets;
    assert.equal(asset.src, PNG);
    assert.equal(asset.filename, 'af1.png');
    assert.equal(asset.mimeType, 'image/png');
    assert.equal(board.diagram.nodes[0].imageRef.scope, 'archive', 'Export leaves the live board unchanged');

    context.sampleData.archiveFiles[0].previewUrl = '';
    await assert.rejects(context.buildGeneographBoardFile(board), error => error.code === 'imageUnavailable',
        'An unavailable Archive image stops the export');
}

function testDeletionKeepsBoardImages()
{
    const { context, toasts, released } = createContext();
    context.sampleData.archiveFiles.push(
        archiveImage('af1', 'blob:session-image'),
        archiveImage('af2', 'assets/unused.png'),
        { ...archiveImage('doc1', ''), kind: 'pdf', mimeType: 'application/pdf', name: 'letter.pdf' });
    context.archiveUploadedImageUrls.set('af1', 'blob:session-image');
    const board = boardWith([imageNode('n1', 'af1'), imageNode('n2', 'af1')]);
    context.sampleData.boards.push(board);

    assert.equal(context.deleteArchiveFilesPermanently(['af1', 'af2', 'doc1']), true);
    assert.deepEqual(context.sampleData.archiveFiles.map(file => file.id), []);
    assert.equal(board.diagram.assets.length, 1, 'One board copy per Archive image');
    const [asset] = board.diagram.assets;
    assert.ok(board.diagram.nodes.every(node => node.imageRef.scope === 'board' && node.imageRef.id === asset.id));
    assert.equal(asset.src, 'blob:session-image', 'The board copy keeps the image');
    assert.deepEqual([...released].sort(), ['af2', 'doc1'], 'A retained upload keeps its object URL');
    assert.equal(context.archiveUploadedImageUrls.has('af1'), false);
    assert.equal(toasts.length, 0);

    // An image without bytes blocks the whole deletion.
    const blocked = createContext();
    blocked.context.sampleData.archiveFiles.push(archiveImage('af3', ''), archiveImage('af4', PNG));
    const blockedBoard = boardWith([imageNode('n3', 'af3')]);
    blocked.context.sampleData.boards.push(blockedBoard);
    assert.equal(blocked.context.deleteArchiveFilesPermanently(['af3', 'af4']), false);
    assert.equal(blocked.context.sampleData.archiveFiles.length, 2, 'Nothing is deleted');
    assert.equal(blockedBoard.diagram.nodes[0].imageRef.scope, 'archive');
    assert.equal(blockedBoard.diagram.assets.length, 0);
    assert.deepEqual([...blocked.toasts], ['toasts.linkedImageUnavailable']);
    assert.equal(blocked.released.length, 0);
}

Promise.resolve()
    .then(testExportEmbedsArchiveImages)
    .then(testDeletionKeepsBoardImages)
    .then(() => console.log('Archive board image export and deletion checks passed.'))
    .catch(error =>
    {
        console.error(error);
        process.exitCode = 1;
    });
