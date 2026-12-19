'use strict';

// Add photos in Albums: an upload from an open album joins that album, any other view adds to
// the project only. Runs the production dialog helpers with test doubles for the modal and files.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/modules/albums/dialogs.js'), 'utf8');
const start = source.indexOf('function renderAddPhotosModal(');
const end = source.indexOf('// Validate the full selection before mutating', start);
assert.ok(start >= 0 && end > start, 'Add photos helpers are in albums/dialogs.js');

function createContext({ albumsView, activeAlbumId })
{
    const media = [], mutations = [], rendered = [];
    const albums = [{ id: 'album-1', projectId: 'p1' }, { id: 'album-2', projectId: 'p1' }];
    const project = { id: 'p1' };
    let clickModal = null, closed = false, nextId = 0;
    const modal = {
        isConnected: true,
        querySelector: () => null,
        addEventListener: (type, listener) => { if (type === 'click') clickModal = listener; }
    };
    const context = vm.createContext({
        state: { albumsView, activeAlbumId, activeModule: 'Albums' },
        PHOTO_UPLOAD_MAX_BYTES: 1024 * 1024, PHOTO_UPLOAD_ALLOWED_TYPES: ['image/png'], uploadCommitBatchSize: 16,
        icon: {}, uploadStagingSessions: new Map(),
        modalBackdrop: { querySelector: () => modal },
        openModal: html => rendered.push(html),
        closeModal: () => { closed = true; },
        escapeHtml: value => String(value), albumsText: key => key, i18nT: key => key,
        renderUploadDropzonePrompt: () => '', renderUploadErrors: () => '', renderInlineNotice: () => '',
        formatMediaBytes: String, mountUploadStagingPreviews() {},
        createUploadErrorLog: () => ({
            entries: [], clear() {}, clearCommit() {}, accept() {},
            reject(file, reason) { throw reason; },
            failCommit(name, reason) { throw reason instanceof Error ? reason : new Error(reason); }
        }),
        createUploadProgress: () => ({ begin() {}, update() {}, finalizing() {}, end() {} }),
        uploadPaint: async () => {}, uploadYield: async () => {},
        requireActiveProjectId: () => 'p1', currentProjectId: () => 'p1',
        validProjectById: id => id === 'p1' ? project : null,
        getProjectAlbums: () => albums,
        photoUploadFileSignature: file => file.name, photoUploadDraftIsValid: () => true,
        createPhotoUploadDraft: async file => ({ id: file.name, signature: file.name, filename: file.name }),
        createMediaFromPhotoUpload: ({ projectId }) =>
        {
            const photo = { id: `photo-${++nextId}`, projectId, albumIds: [] };
            media.push(photo);
            return photo;
        },
        recordProjectMutation: (changes, projectId, collection) => mutations.push(collection),
        markPrototypeProjectsEdited() {}, renderAlbums() {}, showToast() {}
    });
    vm.runInContext(source.slice(start, end), context);
    return {
        context, media, mutations, rendered,
        isClosed: () => closed,
        // The dialog's own state helpers, with the file preparation and confirmation it binds.
        open()
        {
            vm.runInContext('var dialogUnderTest; { const bind = bindAddPhotosModal; bindAddPhotosModal = value => { dialogUnderTest = value; bind(value); }; } openAddPhotosModal();', context);
        },
        stage: names => context.dialogUnderTest.processFiles(names.map(name => ({ name }))),
        async confirm()
        {
            const commit = context.dialogUnderTest.commitUploads;
            let result;
            context.dialogUnderTest.commitUploads = () => { result = commit(); };
            vm.runInContext('renderAddPhotosModal(dialogUnderTest);', context);
            clickModal({ target: { closest: selector => selector === '[data-albums-photo-upload-save]' } });
            await result;
        }
    };
}

(async () =>
{
    const inAlbum = createContext({ albumsView: 'album', activeAlbumId: 'album-1' });
    inAlbum.open();
    assert.match(inAlbum.rendered[0], /upload\.toAlbum/, 'the dialog names the album destination');
    await inAlbum.stage(['a.png', 'b.png']);
    // Leaving the album while the dialog is open does not redirect the upload.
    inAlbum.context.state.activeAlbumId = 'album-2';
    await inAlbum.confirm();
    assert.deepEqual(inAlbum.media.map(photo => [...photo.albumIds]), [['album-1'], ['album-1']], 'every new photo joins the open album once');
    assert.ok(inAlbum.mutations.includes('albums'), 'album counts and previews are invalidated');
    assert.ok(inAlbum.isClosed());

    // A leftover album id outside the album view is not a destination.
    for (const view of [{ albumsView: 'all', activeAlbumId: null }, { albumsView: 'albums', activeAlbumId: 'album-1' }])
    {
        const outside = createContext(view);
        outside.open();
        assert.match(outside.rendered[0], /upload\.toProject/);
        await outside.stage(['a.png']);
        await outside.confirm();
        assert.deepEqual(outside.media.map(photo => [...photo.albumIds]), [[]], `no album is assigned from ${view.albumsView}`);
        assert.ok(!outside.mutations.includes('albums'));
    }

    console.log('Add photos destination: open album membership, fixed destination and project-only uploads passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
