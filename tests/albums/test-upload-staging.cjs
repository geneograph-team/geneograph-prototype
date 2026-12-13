'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const events = [];
const makeNode = () => ({
    disabled: false, hidden: false, textContent: '', attrs: {}, children: [], isConnected: true,
    setAttribute(key, value) { this.attrs[key] = value; },
    removeAttribute(key) { delete this.attrs[key]; if (key === 'value') delete this.value; },
    addEventListener() {},
    append(node) { this.children.push(node); node.parent = this; },
    prepend(node) { this.append(node); },
    get parentNode() { return this.parent; },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); }
});
const input = makeNode(), drop = makeNode(), close = makeNode(), confirm = makeNode(), body = makeNode();
confirm.disabled = true;
const phase = makeNode(), bar = makeNode(), count = makeNode(), live = makeNode(), panel = makeNode();
panel.querySelector = selector => ({ '[data-upload-phase]': phase, progress: bar, '[data-upload-count]': count, '[role="status"]': live })[selector];
const modal = makeNode(), header = { after(node) { assert.equal(node, panel); } };
modal.querySelector = selector => selector === '.modal-header' ? header : selector === '.modal-body' ? body : null;
modal.querySelectorAll = () => [input, close, confirm];
let observer, lifecycle, nextUrl = 0, ticks = [], heldEncode = null;
const urls = new Set(), revoked = [];
const setTimeoutMock = fn => { ticks.push(fn); return ticks.length; };
const i18next = require(path.join(__dirname, '../../node_modules/i18next'));
const resources = {
    en: {
        shared: JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales/en/shared.json'), 'utf8'))
    }
};
const context = vm.createContext({
    assert, modalBackdrop: {}, escapeHtml: x => x, performance: { now: () => 0 },
    i18next, GENEO_I18N_RESOURCES: resources, state: { language: 'en' },
    Intl, URLSearchParams, window: { location: { href: 'http://127.0.0.1/' } },
    document: { documentElement: { lang: 'en' } },
    setTimeout: setTimeoutMock, clearTimeout() {}, requestAnimationFrame: fn => { ticks.push(fn); return ticks.length; }, cancelAnimationFrame() {},
    document: {
        createElement(tag) {
            if (tag === 'div') return panel;
            if (tag === 'canvas') return { getContext: () => ({ drawImage() {} }), toBlob(fn) {
                if (heldEncode) heldEncode(fn); else fn({ size: 1024 });
            } };
            return makeNode();
        }
    },
    IntersectionObserver: class { constructor(cb, options) { if (options?.rootMargin) observer = cb; } observe() {} unobserve() {} disconnect() {} },
    MutationObserver: class { constructor(cb) { lifecycle = cb; } observe() {} disconnect() {} },
    createImageBitmap: async () => ({ width: 5600, height: 5600, close() {} }),
    Image: class {
        set src(value) { if (value) { this.naturalWidth = 5600; this.naturalHeight = 5600; Promise.resolve().then(() => this.onload?.()); } }
    },
    URL: { createObjectURL() { const url = 'blob:staging-' + ++nextUrl; urls.add(url); return url; },
        revokeObjectURL(url) { assert.ok(urls.delete(url), 'owned URL revoked once'); revoked.push(url); } },
    modal, input, drop, confirm, close, panel, phase, bar, count, live, body
});
vm.runInContext(read('localization/i18n.js'), context);
vm.runInContext(read('shared/file-formats.js'), context);
vm.runInContext(read('shared/media-previews.js'), context);
vm.runInContext(read('shared/upload-staging.js'), context);
const run = code => vm.runInContext(code, context);
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const drain = async () => { let n = 0; while (ticks.length && n++ < 200) { ticks.shift()(); await flush(); } assert.ok(n < 200); };
const runTests = (async () => {
    let inspections = 0;
    context.loadPersonPhotoDimensions = async () => {
        inspections++;
        return { width: 5600, height: 5600 };
    };
    context.imageFile = new Blob([Uint8Array.of(255, 216, 255, 1, 2, 3, 255, 217)], { type: 'image/jpeg' });
    const drafts = await run("Promise.all([inspectUploadImage(imageFile), inspectUploadImage(imageFile, { mimeType: 'image/jpeg' })])");
    assert.equal(drafts[0], drafts[1]);
    assert.equal(inspections, 1);
    assert.equal(urls.size, 0, 'temporary validation URL is released');
    await assert.rejects(run("inspectUploadImage(imageFile, { mimeType: 'image/png' })"), /Invalid or incomplete/);
    await assert.rejects(run("inspectUploadImage(imageFile, { maxBytes: 1 })"), /oversized/);
    context.invalidImage = context.imageFile.slice(0, -2, 'image/jpeg');
    await assert.rejects(run("inspectUploadImage(invalidImage)"), /Invalid or incomplete/);
    assert.equal(inspections, 1, 'mislabeled and truncated files fail before browser loading');
    context.failingLoad = context.imageFile.slice(0, undefined, 'image/jpeg');
    context.loadPersonPhotoDimensions = async () => { throw new Error('Browser load rejected'); };
    await assert.rejects(run("inspectUploadImage(failingLoad)"), /Browser load rejected/);
    assert.equal(urls.size, 0, 'failed browser load releases the temporary URL');

    const jpegWithTrailer = Uint8Array.of(255, 216, 255, 1, 2, 3, 255, 217, 7, 8, 9);
    context.atob = atob;
    context.dataUrlFile = new Blob([jpegWithTrailer], { type: 'image/jpeg' });
    context.dataUrlFile.slice = () => { throw new Error('Already-read data URL should supply the signature and trailer'); };
    context.dataUrl = 'data:image/jpeg;base64,' + Buffer.from(jpegWithTrailer).toString('base64');
    context.loadPersonPhotoDimensions = async source => {
        assert.equal(source, context.dataUrl);
        return { width: 20, height: 30 };
    };
    assert.equal((await run('inspectUploadImage(dataUrlFile, { src: dataUrl })')).height, 30);
    const largeJpeg = new Uint8Array(256 * 1024 + 3);
    largeJpeg.set([255, 216, 255]);
    largeJpeg.set([255, 217], largeJpeg.length - 2);
    context.largeFile = new Blob([largeJpeg], { type: 'image/jpeg' });
    context.largeDataUrl = 'data:image/jpeg;base64,' + Buffer.from(largeJpeg).toString('base64');
    context.loadPersonPhotoDimensions = async source => {
        assert.ok(urls.has(source), 'large originals load via a temporary Blob URL');
        return { width: 20, height: 30 };
    };
    assert.equal((await run('inspectUploadImage(largeFile, { src: largeDataUrl })')).height, 30);
    assert.equal(urls.size, 0);

    context.progress = run('createUploadProgress(modal, input, drop)');
    run("progress.begin('Preparing photos…', 3)");
    assert.equal(panel.hidden, false); assert.equal(bar.max, 3); assert.equal(bar.value, 0);
    assert.equal(input.disabled, true); assert.equal(close.disabled, true); assert.equal(body.attrs['aria-busy'], 'true');
    run('progress.update(2, 1)'); assert.equal(bar.value, 2); assert.equal(count.textContent, '2 of 3 processed · 1 failed');
    run('progress.update(3, 1); progress.finalizing()'); assert.equal(bar.value, undefined);
    run('progress.end()'); assert.equal(panel.hidden, true); assert.equal(close.disabled, false); assert.equal(confirm.disabled, true);
    assert.equal(body.attrs['aria-busy'], undefined);

    const nodes = Array.from({ length: 40 }, (_, i) => Object.assign(makeNode(), { dataset: { uploadPreview: String(i) } }));
    context.root = { querySelectorAll: () => nodes };
    context.entries = nodes.map((node, i) => ({ id: String(i), file: { name: 'photo-' + i, size: 1000 } }));
    run('mountUploadStagingPreviews(modal, root, entries)');
    observer(nodes.map(target => ({ target, isIntersecting: true })));
    await drain();
    assert.equal(nodes.filter(node => node.children.length).length, 32);
    assert.equal(urls.size, 32);
    observer([{ target: nodes[0], isIntersecting: false }]);
    await drain();
    assert.equal(nodes[0].children.length, 0);
    assert.equal(nodes[32].children.length, 1);
    assert.equal(urls.size, 32);
    // Closing or replacing the modal releases all derived URLs.
    modal.isConnected = false; lifecycle();
    assert.equal(urls.size, 0);
    assert.equal(nodes.filter(node => node.children.length).length, 0);
    await drain();
    modal.isConnected = true;
    let completeEncode;
    heldEncode = fn => { completeEncode = fn; };
    run('mountUploadStagingPreviews(modal, root, entries)');
    observer([{ target: nodes[0], isIntersecting: true }]);
    ticks.shift()(); await flush();
    assert.ok(completeEncode);
    run('uploadStagingSessions.get(modal)()');
    completeEncode({ size: 1024 }); await flush(); await drain();
    assert.equal(nodes[0].children.length, 0);
    assert.equal(urls.size, 0);
    assert.equal(new Set(revoked).size, revoked.length);

    // Actual Archive importer: terminal outcomes include invalid/corrupt files;
    // canonical bytes are retained only for successes and destination identity is checked.
    const archive = read('modules/archive/archive-documents.js');
    const start = archive.indexOf('async function archiveImportFiles('), end = archive.indexOf('function archiveBindStagedImport(', start);
    assert.ok(start >= 0 && end > start);
    const project = { id: 'p' };
    let current = project, dirty = 0, ids = 0, yields = 0;
    const sampleData = { archiveFiles: [] }, archiveDocumentBytes = new Map(), archiveUploadedImageUrls = new Map();
    const archiveContext = vm.createContext({
        sampleData, archiveDocumentBytes, archiveUploadedImageUrls,
        currentProjectId: () => 'p', validProjectById: () => current, archiveFolderById: () => ({ id: 'f' }),
        archiveText: key => key, archiveDocumentExtension: name => name.split('.').at(-1),
        archiveDocumentExtensions: new Set(['txt']), archiveImageExtensions: new Set(['jpg']), archiveDocumentMaxBytes: 20 * 1024 * 1024,
        fileFormatFor: extension => ({ jpg: { kind: 'img' }, tif: { kind: 'img' }, txt: { kind: 'doc' } })[extension] || null,
        archiveValidateDocument: async () => {}, archiveValidateImage: async file => { if (file.name === 'broken.jpg') throw Error('bad'); },
        uploadCommitBatchSize: 16, uploadYield: async () => { yields++; },
        crypto: { randomUUID: () => String(++ids) }, URL: { createObjectURL: () => 'blob:original' },
        markPrototypeSessionEdited: (projectId, domains, options) => {
            assert.equal(projectId, 'p'); assert.equal([...domains].join(','), 'archive');
            assert.equal(options.placeReferences, false); dirty++;
        }
    });
    const rejectionStart = archive.indexOf('function archiveFileRejection(');
    vm.runInContext(archive.slice(rejectionStart, archive.indexOf('function archiveValidateImage(', rejectionStart)), archiveContext);
    vm.runInContext(archive.slice(start, end), archiveContext);
    archiveContext.formatMediaBytes = String;
    for (const [name, size, reason] of [['scan.tif', 5, 'unsupportedScan'], ['clip.mp4', 5, 'unsupportedFormat'],
        ['empty.txt', 0, 'emptyFile'], ['large.txt', 21 * 1024 * 1024, 'tooLarge'], ['note.txt', 5, '']])
        assert.equal(archiveContext.archiveFileRejection({ name, size }), reason && 'documents.' + reason, name);
    const good = { name: 'good.jpg', size: 10, type: 'image/jpeg' }, bad = { name: 'broken.jpg', size: 10 }, unsupported = { name: 'bad.exe', size: 10 };
    archiveContext.files = [good, bad, unsupported];
    archiveContext.onResult = (file, status) => events.push(file.name + ':' + status);
    const result = await vm.runInContext("archiveImportFiles(files, { projectId: 'p', folderId: 'f', onResult })", archiveContext);
    assert.equal(result.length, 1); assert.equal(dirty, 1); assert.equal(yields, 1);
    assert.equal(archiveDocumentBytes.get(result[0]), good);
    assert.equal(events.join(','), 'good.jpg:uploading,good.jpg:success,broken.jpg:uploading,broken.jpg:error,bad.exe:uploading,bad.exe:error');
    archiveContext.batch = Array.from({ length: 35 }, (_, index) => ({ ...good, name: 'batch-' + index + '.jpg' }));
    const batch = await vm.runInContext("archiveImportFiles(batch, { projectId: 'p', folderId: 'f' })", archiveContext);
    assert.equal(batch.length, 35);
    assert.equal(dirty, 4, 'one scoped notification per batch of 16, including the final partial batch');
    current = null;
    const rejected = await vm.runInContext("archiveImportFiles([files[0]], { projectId: 'p', folderId: 'f', onResult })", archiveContext);
    assert.equal(rejected.length, 0); assert.equal(sampleData.archiveFiles.length, 36);

    // Person photo picker upload request ownership (non-repeating token across reopen + invalid selection invalidation).
    const personPhotoSrc = read('modules/albums/person-photo.js');
    const pickerInitStart = personPhotoSrc.indexOf('let nextPersonPhotoUploadRequestId = 0;');
    const pickerInitEnd = personPhotoSrc.indexOf('function personPhotoPickerPerson()', pickerInitStart);
    const uploadStart = personPhotoSrc.indexOf('async function processPersonPhotoUpload(file)');
    const uploadEnd = personPhotoSrc.indexOf('function initializePersonPhotoRegion()', uploadStart);
    assert.ok(pickerInitStart >= 0 && pickerInitEnd > pickerInitStart);
    assert.ok(uploadStart >= 0 && uploadEnd > uploadStart);

    const activeDraftUrls = new Set();
    const revokedDraftUrls = [];
    const pendingPhotoUploads = [];
    let modalRenders = 0;
    const photoCtx = vm.createContext({
        state: {},
        albumsText: key => key,
        PHOTO_UPLOAD_MAX_BYTES: 20 * 1024 * 1024,
        PHOTO_UPLOAD_ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
        createPhotoUploadDraft(file)
        {
            return new Promise((resolve, reject) => pendingPhotoUploads.push({ file, resolve, reject }));
        },
        revokePersonPhotoDraftUrl(draft)
        {
            if (draft?.src && /^blob:/i.test(draft.src))
            {
                assert.ok(activeDraftUrls.delete(draft.src), 'stale draft URL revoked once: ' + draft.src);
                revokedDraftUrls.push(draft.src);
            }
        },
        URL: {
            revokeObjectURL(src)
            {
                assert.ok(activeDraftUrls.delete(src), 'fallback URL revoke once: ' + src);
                revokedDraftUrls.push(src);
            }
        },
        renderPersonPhotoPickerModal() { modalRenders++; }
    });
    vm.runInContext(personPhotoSrc.slice(pickerInitStart, pickerInitEnd) + '\n' + personPhotoSrc.slice(uploadStart, uploadEnd), photoCtx);

    const makeDraft = src => { activeDraftUrls.add(src); return { src }; };
    photoCtx.resetPersonPhotoPickerState();
    Object.assign(photoCtx.state.personPhotoPicker, { open: true, personId: 'person-1' });
    // Same-session A -> B, B resolves then A resolves -> B wins and A is revoked.
    const uploadA = photoCtx.processPersonPhotoUpload({ name: 'a.jpg', type: 'image/jpeg', size: 100 });
    const uploadB = photoCtx.processPersonPhotoUpload({ name: 'b.jpg', type: 'image/jpeg', size: 100 });
    pendingPhotoUploads[1].resolve(makeDraft('blob:draft-b'));
    await uploadB;
    pendingPhotoUploads[0].resolve(makeDraft('blob:draft-a'));
    await uploadA;
    assert.equal(photoCtx.state.personPhotoPicker.uploadDraft?.src, 'blob:draft-b');
    assert.ok(activeDraftUrls.has('blob:draft-b') && revokedDraftUrls.includes('blob:draft-a'));

    // Reopen same person: A started before reset, B started after reopen, B resolves then A resolves -> B wins.
    const uploadReopenA = photoCtx.processPersonPhotoUpload({ name: 'reopen-a.jpg', type: 'image/jpeg', size: 100 });
    const tokenReopenA = photoCtx.state.personPhotoPicker.uploadToken;
    photoCtx.resetPersonPhotoPickerState();
    Object.assign(photoCtx.state.personPhotoPicker, { open: true, personId: 'person-1' });
    assert.ok(photoCtx.state.personPhotoPicker.uploadToken > tokenReopenA, 'uploadToken must not repeat across reopen');
    const uploadReopenB = photoCtx.processPersonPhotoUpload({ name: 'reopen-b.jpg', type: 'image/jpeg', size: 100 });
    pendingPhotoUploads[3].resolve(makeDraft('blob:reopen-b'));
    await uploadReopenB;
    pendingPhotoUploads[2].resolve(makeDraft('blob:reopen-a'));
    await uploadReopenA;
    assert.equal(photoCtx.state.personPhotoPicker.uploadDraft?.src, 'blob:reopen-b');
    assert.ok(revokedDraftUrls.includes('blob:reopen-a'));

    // Invalid/oversized newer selection invalidates earlier in-flight valid upload without clearing error.
    const uploadValidBeforeBad = photoCtx.processPersonPhotoUpload({ name: 'valid.jpg', type: 'image/jpeg', size: 100 });
    await photoCtx.processPersonPhotoUpload({ name: 'bad.pdf', type: 'application/pdf', size: 100 });
    assert.equal(photoCtx.state.personPhotoPicker.uploadError, 'personPhoto.unsupportedType');
    pendingPhotoUploads[4].resolve(makeDraft('blob:stale-valid'));
    await uploadValidBeforeBad;
    assert.equal(photoCtx.state.personPhotoPicker.uploadDraft?.src, 'blob:reopen-b');
    assert.equal(photoCtx.state.personPhotoPicker.uploadError, 'personPhoto.unsupportedType');
    assert.ok(revokedDraftUrls.includes('blob:stale-valid'));

    // Late rejection of invalidated request does not overwrite newer active draft or set uploadError.
    photoCtx.state.personPhotoPicker.uploadError = '';
    const uploadF = photoCtx.processPersonPhotoUpload({ name: 'f.jpg', type: 'image/jpeg', size: 100 });
    const uploadG = photoCtx.processPersonPhotoUpload({ name: 'g.jpg', type: 'image/jpeg', size: 100 });
    pendingPhotoUploads[6].resolve(makeDraft('blob:draft-g'));
    await uploadG;
    pendingPhotoUploads[5].reject(new Error('late read failure'));
    await uploadF;
    assert.equal(photoCtx.state.personPhotoPicker.uploadDraft?.src, 'blob:draft-g');
    assert.equal(photoCtx.state.personPhotoPicker.uploadError, '');

    // Upload error log (#645, #684): rejections persist across selections, one entry per file
    // and reason, a successful retry clears that file, commit failures are replaced per attempt.
    context.icon = { close: '<svg></svg>' };
    const errorLog = run('createUploadErrorLog()');
    const badFile = { name: 'bad.txt', size: 4, lastModified: 1 }, otherFile = { name: 'two.pdf', size: 9, lastModified: 2 };
    errorLog.reject(badFile, new Error('Unsupported file type'));
    errorLog.reject(badFile, new Error('Unsupported file type'));
    errorLog.reject(otherFile, 'Unsupported file type');
    assert.equal(errorLog.count, 2, 'repeated rejection of one file is listed once');
    errorLog.failCommit('photo.jpg', new Error('Could not add'));
    errorLog.failCommit('', 'Destination unavailable');
    assert.equal(errorLog.count, 4);
    errorLog.clearCommit();
    assert.deepEqual([...errorLog.entries.map(entry => entry.name)], ['bad.txt', 'two.pdf'], 'a new commit keeps preparation rejections');
    errorLog.accept({ ...otherFile });
    assert.deepEqual([...errorLog.entries.map(entry => `${entry.name}|${entry.reason}`)], ['bad.txt|Unsupported file type']);
    const errorHtml = run('renderUploadErrors')(errorLog.entries);
    assert.match(errorHtml, /role="alert"/);
    assert.match(errorHtml, /1 file could not be added/);
    assert.match(errorHtml, /<strong data-user-content>bad.txt<\/strong><span>Unsupported file type<\/span>/);
    assert.match(errorHtml, /data-upload-errors-dismiss/);
    assert.doesNotMatch(run('renderUploadErrors')(errorLog.entries, { dismissible: false }), /data-upload-errors-dismiss/);
    errorLog.clear();
    assert.equal(run('renderUploadErrors')(errorLog.entries), '');
    errorLog.failCommit('', 'Destination unavailable');
    assert.match(run('renderUploadErrors')(errorLog.entries), /Files could not be added/);

    console.log('Upload staging: progress, busy-state restoration, 32-preview bound, URL cleanup, stale encode, person photo race ownership, Archive mixed outcomes and the upload error log passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
