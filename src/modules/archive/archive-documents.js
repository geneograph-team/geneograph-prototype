const archiveDocumentBytes = new Map();
const archiveDocumentExtensions = new Set(['txt', 'csv', 'pdf', 'docx']);
const archiveImageExtensions = new Set(['png', 'jpg', 'jpeg', 'webp']);
const archiveUploadedImageUrls = new Map();
const archiveDocumentMaxBytes = 20 * 1024 * 1024;
let archiveShowMarkedAreas = true;

function archiveImageSource(file) {
    return file?.assetUrl || file?.previewUrl || file?.src || file?.thumbnailUrl || '';
}

function archiveCanViewFile(file) {
    if (!file) return false;
    const extension = archiveDocumentExtension(file.name);
    if (archiveImageExtensions.has(extension)) return Boolean(archiveImageSource(file) || archiveDocumentBytes.has(file.id));
    return archiveDocumentExtensions.has(extension) && Boolean(file.assetUrl || archiveDocumentBytes.has(file.id));
}

function archiveMarkedRegions(file) {
    return Object.entries(file?.personRegions || {}).map(([personId, raw]) => {
        const region = normalizeFaceRegion(raw);
        const person = sampleData.people.find(item => item.id === personId && item.projectId === file.projectId);
        return region && person ? { personId, region, name: personResourceDisplayName(person) } : null;
    }).filter(Boolean);
}

function archiveUpdateRegionVisibility() {
    document.querySelectorAll('[data-archive-region-box]').forEach(box => {
        box.hidden = box.dataset.archiveRegionReady === 'false'
            || !box.classList.contains('is-active');
    });
}

function sanitizeImportedDocumentHtml(html) {
    return DOMPurify.sanitize(String(html || ''), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['iframe', 'object', 'embed', 'form'],
        FORBID_ATTR: ['href', 'target']
    });
}

function archiveDocumentExtension(name) {
    return String(name || '').split('.').pop().toLowerCase();
}

function archiveDocumentLabel(english, russian) {
    return state.language === 'ru' ? russian : english;
}

function archiveStagedDocumentIcon(file) {
    const extension = archiveDocumentExtension(file?.name);
    const kind = { pdf: 'pdf', docx: 'document', txt: 'document', csv: 'spreadsheet' }[extension];
    return kind ? archiveFileIcon({ kind }, extension.toUpperCase()) : icon.file;
}

async function archiveDocumentBlob(file) {
    if (archiveDocumentBytes.has(file.id)) return archiveDocumentBytes.get(file.id);
    const source = archiveImageExtensions.has(archiveDocumentExtension(file.name)) ? archiveImageSource(file) : file.assetUrl;
    if (!source) throw new Error(archiveDocumentLabel('This file has no viewable original.', 'У этого файла нет доступного оригинала.'));
    const response = await fetch(source);
    if (!response.ok) throw new Error(archiveDocumentLabel('The sample file could not be loaded.', 'Не удалось загрузить образец файла.'));
    return response.blob();
}

function archiveDocumentDownload(file, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function archiveReleaseDocument(fileId) {
    const url = archiveUploadedImageUrls.get(fileId);
    if (url) URL.revokeObjectURL(url);
    archiveUploadedImageUrls.delete(fileId);
    archiveDocumentBytes.delete(fileId);
}

function archiveValidateImage(source, extension) {
    return inspectUploadImage(source, { mimeType: uploadImageTypes.get(extension) || '', maxBytes: archiveDocumentMaxBytes });
}

function archivePdfModuleUrl() {
    return new URL(VENDOR_BASE + 'pdfjs-dist/build/pdf.min.mjs', document.baseURI).href;
}

function archivePdfWorkerUrl() {
    return new URL(VENDOR_BASE + 'pdfjs-dist/build/pdf.worker.min.mjs', document.baseURI).href;
}

async function archiveDocumentRenderPdf(blob, host, modal, { preview = false } = {}) {
    const pdfjs = await import(archivePdfModuleUrl());
    pdfjs.GlobalWorkerOptions.workerSrc = archivePdfWorkerUrl();
    const bytes = await blob.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise;
    if (!modal.isConnected) {
        await pdf.destroy();
        return;
    }
    if (!pdf.numPages) throw new Error('Empty PDF');
    host.replaceChildren();
    const toolbar = modal.querySelector('[data-document-tools]');
    toolbar.hidden = false;
    toolbar.classList.add('archive-document-tools', 'archive-document-pdf-tools');
    toolbar.innerHTML = `<div class="archive-document-tool-group"><button class="button secondary" type="button" data-pdf-prev aria-label="${escapeHtml(archiveDocumentLabel('Previous page', 'Предыдущая страница'))}" title="${escapeHtml(archiveDocumentLabel('Previous page', 'Предыдущая страница'))}">${icon.arrow}</button><span data-pdf-page aria-live="polite"></span><button class="button secondary archive-pdf-next" type="button" data-pdf-next aria-label="${escapeHtml(archiveDocumentLabel('Next page', 'Следующая страница'))}" title="${escapeHtml(archiveDocumentLabel('Next page', 'Следующая страница'))}">${icon.arrow}</button></div><div class="archive-document-tool-group"><button class="button secondary" type="button" data-pdf-out aria-label="${escapeHtml(archiveDocumentLabel('Zoom out', 'Уменьшить'))}" title="${escapeHtml(archiveDocumentLabel('Zoom out', 'Уменьшить'))}">${icon.zoomOut}</button><span data-pdf-zoom aria-live="polite"></span><button class="button secondary" type="button" data-pdf-in aria-label="${escapeHtml(archiveDocumentLabel('Zoom in', 'Увеличить'))}" title="${escapeHtml(archiveDocumentLabel('Zoom in', 'Увеличить'))}">${icon.zoomIn}</button></div>`;
    const canvas = document.createElement('canvas');
    canvas.className = 'archive-document-pdf-canvas';
    const stage = document.createElement('div');
    stage.className = 'archive-document-pdf-stage';
    stage.append(canvas);
    host.append(stage);
    let pageNumber = 1;
    let zoom = 1;
    let renderSerial = 0;
    let renderTask = null;
    const render = async () => {
        const serial = ++renderSerial;
        const page = await pdf.getPage(pageNumber);
        if (serial !== renderSerial || !modal.isConnected) return;
        if (renderTask) {
            renderTask.cancel();
            try { await renderTask.promise; } catch (error) {
                if (error.name !== 'RenderingCancelledException') throw error;
            }
        }
        if (serial !== renderSerial || !modal.isConnected) return;
        const hostStyle = getComputedStyle(host);
        const available = Math.max(preview ? 1 : 160, host.clientWidth
            - parseFloat(hostStyle.paddingLeft) - parseFloat(hostStyle.paddingRight) - 32);
        const natural = page.getViewport({ scale: 1 });
        const scale = preview ? Math.min(available / natural.width, 480 / natural.height) : available / natural.width * zoom;
        const viewport = page.getViewport({ scale });
        if (serial !== renderSerial || !modal.isConnected) return;
        const ratio = Math.min(devicePixelRatio || 1, 2);
        canvas.width = Math.round(viewport.width * ratio);
        canvas.height = Math.round(viewport.height * ratio);
        canvas.style.width = `${Math.round(viewport.width)}px`;
        canvas.style.height = `${Math.round(viewport.height)}px`;
        const context = canvas.getContext('2d');
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (serial !== renderSerial || !modal.isConnected) return;
        toolbar.querySelector('[data-pdf-page]').textContent = `${pageNumber} / ${pdf.numPages}`;
        toolbar.querySelector('[data-pdf-zoom]').textContent = `${Math.round(zoom * 100)}%`;
        toolbar.querySelector('[data-pdf-prev]').disabled = pageNumber === 1;
        toolbar.querySelector('[data-pdf-next]').disabled = pageNumber === pdf.numPages;
    };
    toolbar.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.hasAttribute('data-pdf-prev')) pageNumber = Math.max(1, pageNumber - 1);
        if (button.hasAttribute('data-pdf-next')) pageNumber = Math.min(pdf.numPages, pageNumber + 1);
        if (button.hasAttribute('data-pdf-out')) zoom = Math.max(0.5, +(zoom - 0.25).toFixed(2));
        if (button.hasAttribute('data-pdf-in')) zoom = Math.min(2, +(zoom + 0.25).toFixed(2));
        render().catch(error => { if (modal.isConnected && error.name !== 'RenderingCancelledException') host.textContent = error.message; });
    });
    const observer = new ResizeObserver(() => {
        if (!modal.isConnected) { observer.disconnect(); return; }
        render().catch(error => { if (modal.isConnected && error.name !== 'RenderingCancelledException') host.textContent = error.message; });
    });
    const cleanup = new MutationObserver(() => {
        if (modal.isConnected) return;
        observer.disconnect();
        renderTask?.cancel();
        pdf.destroy();
        cleanup.disconnect();
    });
    cleanup.observe(preview ? document.body : modalBackdrop, { childList: true, subtree: true });
    observer.observe(host);
    await render();
}

function archiveDocumentRenderCsv(text, host) {
    if (!window.Papa) throw new Error('CSV parser unavailable');
    const parsed = Papa.parse(text, { delimiter: ',', skipEmptyLines: true });
    if (parsed.errors.length) throw new Error(parsed.errors[0].message);
    const [heading = [], ...rows] = parsed.data;
    const table = document.createElement('table');
    table.className = 'archive-document-table';
    const head = table.createTHead().insertRow();
    heading.forEach(value => { const cell = document.createElement('th'); cell.textContent = value; head.append(cell); });
    const body = table.createTBody();
    let index = 0;
    const append = () => {
        const end = Math.min(index + 150, rows.length);
        for (; index < end; index++) {
            const row = body.insertRow();
            rows[index].forEach(value => { const cell = row.insertCell(); cell.textContent = value; });
        }
    };
    append();
    host.append(table);
    host.addEventListener('scroll', () => {
        if (host.scrollTop + host.clientHeight >= host.scrollHeight - 400 && index < rows.length) append();
    }, { passive: true });
}

function openArchiveImagePeopleModal(fileId, { mode = 'preview' } = {}) {
    const file = archiveFileById(fileId);
    if (!file || !archiveCanViewFile(file)) return;
    openUnifiedImagePeopleModal(file.id, {
        mode,
        archiveFile: file,
        imageSrc: archiveImageSource(file)
    });
}

async function openArchiveDocumentViewer(fileId) {
    const file = archiveFileById(fileId);
    if (!file) return;
    const extension = archiveDocumentExtension(file.name);
    if (archiveImageExtensions.has(extension)) {
        if (archiveCanViewFile(file)) openArchiveImagePeopleModal(fileId);
        else showToast(archiveDocumentLabel('No in-app viewer is available for this file.', 'Этот файл пока нельзя открыть в приложении.'));
        return;
    }
    if (!archiveCanViewFile(file)) {
        showToast(archiveDocumentLabel('No in-app viewer is available for this file.', 'Этот файл пока нельзя открыть в приложении.'));
        return;
    }
    openModal(`<div class="modal archive-document-modal" role="dialog" aria-modal="true" aria-labelledby="archiveDocumentTitle"><div class="modal-header"><div><h2 id="archiveDocumentTitle" data-user-content>${escapeHtml(file.name)}</h2><p>${escapeHtml(extension.toUpperCase())}</p></div><button class="close-button" type="button" data-close aria-label="Close">${icon.close}</button></div><div class="archive-document-tools" data-document-tools hidden></div><div class="modal-body archive-document-body" data-document-body data-user-content><p>${escapeHtml(archiveDocumentLabel('Loading document…', 'Загрузка документа…'))}</p></div></div>`);
    const modal = modalBackdrop.querySelector('.archive-document-modal');
    await renderArchiveDocumentContent(file, modal);
}

async function renderArchiveDocumentContent(file, modal, { preview = false, onError } = {}) {
    const extension = archiveDocumentExtension(file.name);
    const host = modal?.querySelector('[data-document-body]');
    if (!host) return;
    try {
        const blob = await archiveDocumentBlob(file);
        if (!modal.isConnected) return;
        host.replaceChildren();
        if (archiveImageExtensions.has(extension)) {
            const url = URL.createObjectURL(blob);
            host.innerHTML = renderPhotoThumbnail({ src: url }, { className: 'profile-connected-media', label: file.name });
            const image = host.querySelector('img');
            if (!image || image.complete) URL.revokeObjectURL(url);
            else {
                const release = () => URL.revokeObjectURL(url);
                image.addEventListener('load', release, { once: true });
                image.addEventListener('error', release, { once: true });
                image.loading = 'eager';
            }
        } else if (extension === 'txt') {
            const pre = document.createElement('pre');
            pre.className = 'archive-document-text';
            pre.textContent = await blob.text();
            host.append(pre);
        } else if (extension === 'csv') {
            archiveDocumentRenderCsv(await blob.text(), host);
        } else if (extension === 'docx') {
            if (!window.mammoth || !window.DOMPurify) throw new Error('Document viewer unavailable');
            const converted = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() }, { externalFileAccess: false });
            const article = document.createElement('article');
            article.className = 'archive-document-article';
            article.innerHTML = sanitizeImportedDocumentHtml(converted.value);
            host.append(article);
        } else {
            await archiveDocumentRenderPdf(blob, host, modal, { preview });
        }
    } catch (error) {
        if (modal.isConnected) {
            host.textContent = `${archiveDocumentLabel('This document could not be opened:', 'Не удалось открыть документ:')} ${error.message}`;
            onError?.(host);
        }
    }
}

async function archiveValidateDocument(extension, buffer) {
    const signature = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 5));
    if (extension === 'pdf' && String.fromCharCode(...signature) !== '%PDF-') throw new Error('Invalid PDF');
    if (extension === 'docx' && !(signature[0] === 80 && signature[1] === 75)) throw new Error('Invalid DOCX');
    if (extension === 'pdf' && globalThis.location?.protocol === 'file:') {
        // Local file pages cannot load PDF.js as a JavaScript module.
        const tail = new TextDecoder().decode(buffer.slice(-1024));
        if (!tail.includes('%%EOF')) throw new Error('Incomplete PDF');
        return;
    }
    if (extension === 'pdf') {
        const pdfjs = await import(archivePdfModuleUrl());
        pdfjs.GlobalWorkerOptions.workerSrc = archivePdfWorkerUrl();
        const task = pdfjs.getDocument({ data: buffer, isEvalSupported: false });
        try { await task.promise; }
        finally { await task.destroy(); }
    }
    if (extension === 'csv') {
        const parsed = Papa.parse(new TextDecoder().decode(buffer), { delimiter: ',', skipEmptyLines: true });
        if (parsed.errors.length) throw new Error(parsed.errors[0].message);
    }
    if (extension === 'docx') await mammoth.convertToHtml({ arrayBuffer: buffer }, { externalFileAccess: false });
}

async function archiveImportFiles(selected, { projectId = currentProjectId(), folderId = null, onResult = () => {} } = {}) {
    const ids = [];
    if (!projectId || (folderId && !archiveFolderById(folderId, projectId))) return ids;
    const project = typeof validProjectById === 'function' ? validProjectById(projectId) : null;
    let processed = 0, unpublished = false;
    const publish = () => {
        if (unpublished) markPrototypeSessionEdited(projectId, ['archive'], { placeReferences: false });
        unpublished = false;
    };
    try {
        for (const source of Array.from(selected || [])) {
            const report = (status, message) => onResult(source, status, message);
            report('uploading', archiveDocumentLabel('Importing...', 'Добавление...'));
            if (processed++ % uploadCommitBatchSize === 0) { publish(); await uploadYield(); }
            if ((typeof validProjectById === 'function' && (!project || validProjectById(projectId) !== project))
                || (folderId && !archiveFolderById(folderId, projectId))) {
                report('error', archiveDocumentLabel('The import destination is no longer available.', 'Место добавления больше недоступно.'));
                continue;
            }
            const extension = archiveDocumentExtension(source.name);
            if (!(archiveDocumentExtensions.has(extension) || archiveImageExtensions.has(extension)) || source.size > archiveDocumentMaxBytes || source.size === 0) {
                report('error', archiveDocumentLabel('Unsupported, empty, or over 20 MB.', 'Неподдерживаемый, пустой или больше 20 МБ.'));
                continue;
            }
            try {
                if (!archiveImageExtensions.has(extension)) { publish(); await archiveValidateDocument(extension, await source.arrayBuffer()); }
                const dimensions = archiveImageExtensions.has(extension) ? await archiveValidateImage(source, extension) : null;
                if ((typeof validProjectById === 'function' && (!project || validProjectById(projectId) !== project))
                    || (folderId && !archiveFolderById(folderId, projectId))) throw new Error(archiveDocumentLabel('The import destination is no longer available.', 'Место добавления больше недоступно.'));
                const id = `af-upload-${crypto.randomUUID()}`;
                const now = new Date().toISOString();
                const image = archiveImageExtensions.has(extension);
                const kind = image ? 'img' : extension === 'pdf' ? 'pdf' : extension === 'csv' ? 'sheet' : 'doc';
                const previewUrl = image ? URL.createObjectURL(source) : '';
                sampleData.archiveFiles.push({ id, projectId, folderId, name: source.name, kind, type: image ? 'Image' : extension.toUpperCase(), mimeType: source.type, sizeBytes: source.size, ...dimensions, favorite: false, description: '', previewUrl, linkedPersonIds: [], linkedEventIds: [], linkedNoteIds: [], documentPlaceId: null, linkedPlaceIds: [], addedAt: now, updatedAt: now });
                if (typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId,
                        category: 'archive-file',
                        action: 'added',
                        module: 'Archive',
                        targetId: id,
                        targetType: 'archive-file',
                        label: source.name
                    });
                }
                unpublished = true;
                archiveDocumentBytes.set(id, source);
                if (image) archiveUploadedImageUrls.set(id, previewUrl);
                ids.push(id);
                report('success', archiveDocumentLabel('Added', 'Добавлен'));
            } catch (error) {
                report('error', `${archiveDocumentLabel('Could not read file', 'Не удалось прочитать файл')} (${error.message})`);
            }
        }
    } finally { publish(); }
    return ids;
}

function archiveRollbackImportedFiles(ids) {
    const removed = new Set(ids);
    for (let index = sampleData.archiveFiles.length - 1; index >= 0; index--) {
        if (removed.has(sampleData.archiveFiles[index].id)) sampleData.archiveFiles.splice(index, 1);
    }
    ids.forEach(id => {
        archiveDocumentBytes.delete(id);
        const url = archiveUploadedImageUrls.get(id);
        if (url) URL.revokeObjectURL(url);
        archiveUploadedImageUrls.delete(id);
    });
}

function archiveBindStagedImport({ modal, input, drop, result, rows, chooseButton, doneButton, files, projectId, folderId, onImported }) {
    const queue = [];
    const destinationProject = validProjectById(projectId);
    const tiles = document.createElement('div');
    tiles.className = 'rp-upload-tiles';
    tiles.setAttribute('aria-label', archiveDocumentLabel('Selected files', 'Выбранные файлы'));
    result.before(tiles);
    modal.classList.add('rp-upload-staging', 'is-staged');
    doneButton.textContent = archiveDocumentLabel('Cancel', 'Отмена');
    let importing = false;
    const progress = createUploadProgress(modal, input, drop);
    modalBackdrop.beforeClose = () => !importing;
    const showErrors = messages => {
        rows.innerHTML = messages.map(message => `<p class="archive-document-import-row error">${escapeHtml(message)}</p>`).join('');
        result.hidden = !messages.length;
    };
    const render = () => {
        modal.classList.toggle('has-items', queue.length > 0);
        tiles.hidden = !queue.length;
        tiles.innerHTML = queue.map(item => `<article class="rp-upload-tile">
            <span class="rp-upload-tile-preview" ${archiveImageExtensions.has(archiveDocumentExtension(item.file.name)) ? `data-upload-preview="${escapeHtml(item.id)}"` : ''}>${archiveImageExtensions.has(archiveDocumentExtension(item.file.name)) ? icon.photo : archiveStagedDocumentIcon(item.file)}</span>
            <strong title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</strong>
            <small>${Math.max(1, Math.ceil(item.file.size / 1024))} KB${item.error ? ` · ${escapeHtml(item.error)}` : ''}</small>
            <button type="button" class="rp-upload-remove" data-document-remove="${item.id}" aria-label="${escapeHtml(archiveDocumentLabel('Remove', 'Убрать'))}: ${escapeHtml(item.file.name)}" ${importing ? 'disabled' : ''}>${icon.close}</button>
        </article>`).join('');
        mountUploadStagingPreviews(modal, tiles, queue);
        drop.querySelector('.upload-dropzone-copy strong').textContent = queue.length
            ? archiveDocumentLabel('Add more files', 'Добавить ещё файлы')
            : archiveDocumentLabel('Choose files', 'Выбрать файлы');
        chooseButton.textContent = archiveDocumentLabel('Add files', 'Добавить файлы');
        chooseButton.disabled = importing || !queue.length;
    };
    const receive = async selected => {
        if (importing) return;
        const incoming = Array.from(selected || []);
        if (!incoming.length) return;
        importing = true;
        progress.begin(rpText('Preparing files…', 'Подготовка файлов…'), incoming.length);
        uploadStagingSessions.get(modal)?.();
        const errors = [];
        try {
            await uploadPaint();
            let processed = 0;
            for (const file of incoming) {
                const extension = archiveDocumentExtension(file.name);
                if (!(archiveDocumentExtensions.has(extension) || archiveImageExtensions.has(extension)) || !file.size || file.size > archiveDocumentMaxBytes)
                    errors.push(`${file.name}: ${archiveDocumentLabel('Unsupported, empty, or over 20 MB.', 'Неподдерживаемый, пустой или больше 20 МБ.')}`);
                else
                {
                    try
                    {
                        if (archiveImageExtensions.has(extension)) await archiveValidateImage(file, extension);
                        if (!modal.isConnected) return;
                        queue.push({ id: crypto.randomUUID(), file, error: '' });
                    }
                    catch (error) { errors.push(`${file.name}: ${error.message}`); }
                }
                progress.update(++processed, errors.length);
                if (processed % 16 === 0) await uploadYield();
                if (!modal.isConnected) return;
            }
            showErrors(errors);
        }
        finally {
            importing = false;
            progress.end();
            input.value = '';
            if (modal.isConnected) render();
        }
    };
    bindUploadDropzoneChooser(drop, input);
    input.addEventListener('change', () => receive(input.files));
    drop.addEventListener('dragover', event => { event.preventDefault(); drop.classList.add('dragging'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', event => { event.preventDefault(); drop.classList.remove('dragging'); receive(event.dataTransfer.files); });
    tiles.addEventListener('click', event => {
        const button = event.target.closest('[data-document-remove]');
        if (!button || importing) return;
        const index = queue.findIndex(item => item.id === button.dataset.documentRemove);
        if (index >= 0) queue.splice(index, 1);
        render();
    });
    chooseButton.addEventListener('click', async () => {
        if (importing || !queue.length) return;
        if (!destinationProject || validProjectById(projectId) !== destinationProject || (folderId && !archiveFolderById(folderId, projectId))) {
            showErrors([archiveDocumentLabel('This folder is no longer available. Choose another folder.', 'Эта папка больше недоступна. Выберите другую папку.')]);
            return;
        }
        importing = true;
        progress.begin(rpText('Adding files…', 'Добавление файлов…'), queue.length);
        uploadStagingSessions.get(modal)?.();
        const errors = [];
        const selected = [...queue];
        selected.forEach(item => { item.error = ''; item.imported = false; });
        let shouldClose = false;
        let processed = 0;
        try {
            await uploadPaint();
            const ids = await archiveImportFiles(selected.map(item => item.file), { projectId, folderId, onResult: (file, status, message) => {
                const item = selected[processed];
                if (item && status === 'error') { item.error = message; errors.push(`${file.name}: ${message}`); }
                if (item && status === 'success') item.imported = true;
                if (status === 'error' || status === 'success') progress.update(++processed, errors.length);
            } });
            if (processed !== selected.length) errors.push(rpText('The import destination is no longer available.', 'Место добавления больше недоступно.'));
            progress.finalizing();
            await uploadPaint();
            for (const item of selected.filter(item => item.imported)) {
                const index = queue.indexOf(item);
                if (index >= 0) queue.splice(index, 1);
            }
            if (ids.length) {
                let linked;
                try { linked = onImported ? await onImported(ids) : (renderArchiveMain(), { ok: true }); }
                catch (error) { linked = { ok: false, message: error.message }; }
                if (linked === false || linked?.ok === false) errors.push(linked?.message || archiveDocumentLabel('Files could not be linked.', 'Не удалось связать файлы.'));
            }
            showErrors(errors);
            shouldClose = !errors.length && ids.length > 0;
        }
        catch (error) {
            showErrors([error.message || archiveDocumentLabel('Files could not be added.', 'Не удалось добавить файлы.')]);
        }
        finally {
            importing = false;
            progress.end();
            if (modal.isConnected) render();
        }
        if (shouldClose && modal.isConnected) closeModal();
    });
    render();
    if (files?.length) receive(files);
}
function openArchiveDocumentImport({ files = null, onImported = null, projectId = currentProjectId(), folderId = state.activeModule === 'Archive' ? state.archiveSelectedFolderId || null : null, destinationLabel = null, modalOpener = openModal } = {}) {
    const destination = destinationLabel || (folderId ? archiveFolderById(folderId, projectId)?.name : archiveDocumentLabel('All files', 'Все файлы'));
    modalOpener(`<div class="modal archive-document-import" role="dialog" aria-modal="true" aria-labelledby="archiveImportTitle"><div class="modal-header"><div><h2 id="archiveImportTitle">${escapeHtml(archiveDocumentLabel('Add files', 'Добавить файлы'))}</h2><p>${escapeHtml(archiveDocumentLabel('Adding to', 'Папка'))} <strong>${escapeHtml(destination || archiveDocumentLabel('All files', 'Все файлы'))}</strong></p></div><button class="close-button" type="button" data-close aria-label="Close">${icon.close}</button></div><div class="modal-body"><div class="archive-document-drop upload-dropzone" data-document-drop tabindex="0" role="button" aria-label="${escapeHtml(archiveDocumentLabel('Choose files or drop them here', 'Выберите файлы или перетащите их сюда'))}">${renderUploadDropzonePrompt(archiveDocumentLabel('Drop files here or choose files', 'Перетащите файлы сюда или выберите'), archiveDocumentLabel('PNG, JPEG, WebP, TXT, CSV, PDF, DOCX · Up to 20 MB each', 'PNG, JPEG, WebP, TXT, CSV, PDF, DOCX · До 20 МБ на файл'))}</div><input type="file" multiple accept=".png,.jpg,.jpeg,.webp,.txt,.csv,.pdf,.docx" data-document-input hidden><div class="archive-document-import-results" data-import-results data-user-content hidden><h3>${escapeHtml(archiveDocumentLabel('Import results', 'Результаты добавления'))}</h3><div data-import-rows></div></div></div><div class="modal-footer"><p class="archive-document-import-notice"><span aria-hidden="true">${icon.warning}</span><span>${escapeHtml(t('Uploaded files are available until page reload.'))}</span></p><span class="archive-document-import-summary" data-import-summary role="status" aria-live="polite"></span><button class="button secondary" type="button" data-close>${escapeHtml(archiveDocumentLabel('Done', 'Готово'))}</button><button class="button primary" type="button" data-document-choose>${escapeHtml(archiveDocumentLabel('Choose files', 'Выбрать файлы'))}</button></div></div>`);
    const modal = modalBackdrop.querySelector('.archive-document-import');
    if (!modal) return;
    const input = modal.querySelector('[data-document-input]');
    const drop = modal.querySelector('[data-document-drop]');
    const result = modal.querySelector('[data-import-results]');
    const rows = modal.querySelector('[data-import-rows]');
    const summary = modal.querySelector('[data-import-summary]');
    const chooseButton = modal.querySelector('[data-document-choose]');
    const doneButton = modal.querySelector('.modal-footer [data-close]');
    archiveBindStagedImport({ modal, input, drop, result, rows, chooseButton, doneButton, files, projectId, folderId, onImported });
}
