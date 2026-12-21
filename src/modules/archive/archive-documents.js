const archiveDocumentBytes = new Map();
const archiveDocumentExtensions = fileFormatExtensions('document');
const archiveImageExtensions = fileFormatExtensions('image');
const archiveUploadedImageUrls = new Map();
const archiveDocumentMaxBytes = FILE_UPLOAD_MAX_BYTES;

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
        return region && person ? { personId, region, name: peopleDisplayPersonName(person) } : null;
    }).filter(Boolean);
}

function archiveUpdateRegionVisibility() {
    document.querySelectorAll('[data-archive-region-box]').forEach(box => {
        box.hidden = box.dataset.archiveRegionReady === 'false'
            || !box.classList.contains('is-active');
    });
}

// Document libraries load with the first file that needs them, not at startup: Mammoth
// (about 300 KB) for DOCX through loadMammoth(), read-excel-file for XLSX through
// loadXlsxReader(). A failed load is retried next time.
const archiveLibraryLoads = new Map();

function archiveLoadLibrary(loaderName) {
    if (typeof window[loaderName] !== 'function') return Promise.reject(new Error(archiveText('documents.viewerUnavailable')));
    if (!archiveLibraryLoads.has(loaderName)) {
        archiveLibraryLoads.set(loaderName, window[loaderName]().catch(() => {
            archiveLibraryLoads.delete(loaderName);
            throw new Error(archiveText('documents.viewerUnavailable'));
        }));
    }
    return archiveLibraryLoads.get(loaderName);
}

async function archiveConvertDocx(arrayBuffer) {
    const mammoth = await archiveLoadLibrary('loadMammoth');
    return mammoth.convertToHtml({ arrayBuffer }, { externalFileAccess: false });
}

// Every worksheet as { sheet, data }, data being rows of strings, numbers, booleans, dates or null.
// Cached formula results are read; formulas are never evaluated and external links never fetched.
async function archiveReadXlsx(arrayBuffer) {
    const readXlsx = await archiveLoadLibrary('loadXlsxReader');
    try { return await readXlsx(new Uint8Array(arrayBuffer)); }
    catch (_error) { throw new Error(i18nT('shared:upload.zipInvalid')); }
}

function sanitizeImportedDocumentHtml(html) {
    return DOMPurify.sanitize(String(html || ''), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ['iframe', 'object', 'embed', 'form'],
        FORBID_ATTR: ['href', 'target']
    });
}

function archiveDocumentExtension(name) {
    return fileFormatExtension(name);
}

function archiveStagedDocumentIcon(file) {
    return fileFormatFor(file?.name)?.group === 'document' ? archiveFileIcon({ name: file.name }) : icon.file;
}

async function archiveDocumentBlob(file) {
    if (archiveDocumentBytes.has(file.id)) return archiveDocumentBytes.get(file.id);
    const source = archiveImageExtensions.has(archiveDocumentExtension(file.name)) ? archiveImageSource(file) : file.assetUrl;
    if (!source) throw new Error(archiveText('documents.noOriginal'));
    const response = await fetch(source);
    if (!response.ok) throw new Error(archiveText('documents.sampleLoadFailed'));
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

// Why a chosen file cannot be added, judging by its name and size, or '' when it can.
function archiveFileRejection(file) {
    const extension = archiveDocumentExtension(file.name);
    if (!archiveDocumentExtensions.has(extension) && !archiveImageExtensions.has(extension)) {
        const scan = fileFormatFor(extension)?.kind === 'img';
        return archiveText(scan ? 'documents.unsupportedScan' : 'documents.unsupportedFormat', {
            format: extension.toUpperCase(),
            formats: [...archiveImageExtensions, ...archiveDocumentExtensions].filter(item => item !== 'jpeg')
                .map(item => item.toUpperCase()).join(', ')
        });
    }
    if (!file.size) return archiveText('documents.emptyFile');
    if (file.size > archiveDocumentMaxBytes)
        return archiveText('documents.tooLarge', { size: formatMediaBytes(file.size), mb: archiveDocumentMaxBytes / 1048576 });
    return '';
}

function archiveValidateImage(source, extension) {
    return inspectUploadImage(source, { mimeType: fileFormatFor(extension)?.mimeType || '', maxBytes: archiveDocumentMaxBytes });
}

function archivePdfModuleUrl() {
    return new URL(VENDOR_BASE + 'pdfjs-dist/build/pdf.min.mjs', document.baseURI).href;
}

function archivePdfWorkerUrl() {
    return new URL(VENDOR_BASE + 'pdfjs-dist/build/pdf.worker.min.mjs', document.baseURI).href;
}

// Drag-to-pan for the full PDF viewer (#1062). The box that scrolls differs by entry point:
// the document body in the Archive viewer, the dialog body in the record viewer (#754), so a
// drag moves the nearest ancestor that can scroll. Only a primary mouse drag pans: touch and
// pen keep native scrolling, and the canvas is moved, never rendered again.
function archiveDocumentScrollParent(element) {
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (/auto|scroll/.test(`${style.overflowX} ${style.overflowY}`)
            && (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight)) return node;
    }
    return null;
}

function archiveDocumentBindPdfPan(stage) {
    let drag = null;
    const update = () => stage.classList.toggle('is-pannable', Boolean(archiveDocumentScrollParent(stage)));
    const end = () => {
        if (!drag) return;
        const { pointerId } = drag;
        drag = null;
        stage.classList.remove('is-panning');
        if (stage.hasPointerCapture?.(pointerId)) stage.releasePointerCapture(pointerId);
    };
    const onPointerDown = event => {
        if (drag || event.pointerType !== 'mouse' || event.button !== 0
            || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const scroller = archiveDocumentScrollParent(stage);
        if (!scroller) return;
        drag = { pointerId: event.pointerId, scroller, x: event.clientX, y: event.clientY,
            left: scroller.scrollLeft, top: scroller.scrollTop };
        stage.setPointerCapture?.(event.pointerId);
        stage.classList.add('is-panning');
    };
    const onPointerMove = event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        // A release the page never saw (outside the window, a lost capture) ends the drag.
        if (!(event.buttons & 1)) return end();
        event.preventDefault();
        drag.scroller.scrollLeft = drag.left - (event.clientX - drag.x);
        drag.scroller.scrollTop = drag.top - (event.clientY - drag.y);
    };
    const onPointerEnd = event => {
        if (drag && event.pointerId === drag.pointerId) end();
    };
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', onPointerEnd);
    stage.addEventListener('pointercancel', onPointerEnd);
    stage.addEventListener('lostpointercapture', onPointerEnd);
    stage.addEventListener('pointerenter', update);
    const dispose = () => {
        end();
        stage.removeEventListener('pointerdown', onPointerDown);
        stage.removeEventListener('pointermove', onPointerMove);
        stage.removeEventListener('pointerup', onPointerEnd);
        stage.removeEventListener('pointercancel', onPointerEnd);
        stage.removeEventListener('lostpointercapture', onPointerEnd);
        stage.removeEventListener('pointerenter', update);
        stage.classList.remove('is-pannable');
    };
    return { update, dispose };
}

// A render cancelled because a newer one replaced it is benign; any other render failure is
// reported once through onRenderError and stops the viewer (#753).
async function archiveDocumentRenderPdf(blob, host, modal, { preview = false, onRenderError = archiveDocumentShowRenderError } = {}) {
    const pdfjs = await import(archivePdfModuleUrl());
    pdfjs.GlobalWorkerOptions.workerSrc = archivePdfWorkerUrl();
    const bytes = await blob.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise;
    if (!modal.isConnected) {
        await pdf.loadingTask.destroy();
        return;
    }
    if (!pdf.numPages) throw new Error('Empty PDF');
    host.replaceChildren();
    const toolbar = modal.querySelector('[data-document-tools]');
    toolbar.hidden = false;
    toolbar.classList.add('archive-document-tools', 'archive-document-pdf-tools');
    toolbar.innerHTML = `<div class="archive-document-tool-group"><button class="button secondary" type="button" data-pdf-prev aria-label="${escapeHtml(archiveText('documents.previousPage'))}" title="${escapeHtml(archiveText('documents.previousPage'))}">${icon.arrow}</button><span data-pdf-page aria-live="polite"></span><button class="button secondary archive-pdf-next" type="button" data-pdf-next aria-label="${escapeHtml(archiveText('documents.nextPage'))}" title="${escapeHtml(archiveText('documents.nextPage'))}">${icon.arrow}</button></div><div class="archive-document-tool-group"><button class="button secondary" type="button" data-pdf-out aria-label="${escapeHtml(archiveText('documents.zoomOut'))}" title="${escapeHtml(archiveText('documents.zoomOut'))}">${icon.zoomOut}</button><span data-pdf-zoom aria-live="polite"></span><button class="button secondary" type="button" data-pdf-in aria-label="${escapeHtml(archiveText('documents.zoomIn'))}" title="${escapeHtml(archiveText('documents.zoomIn'))}">${icon.zoomIn}</button></div>`;
    const canvas = document.createElement('canvas');
    canvas.className = 'archive-document-pdf-canvas';
    const stage = document.createElement('div');
    stage.className = 'archive-document-pdf-stage';
    if (!preview) {
        // Focusable so a click on the page gives Left/Right to page turning (#720).
        stage.tabIndex = 0;
        stage.setAttribute('role', 'group');
        stage.setAttribute('aria-label', archiveText('documents.pages'));
        stage.dataset.documentKeyboard = '';
        toolbar.dataset.documentKeyboard = '';
    }
    stage.append(canvas);
    host.append(stage);
    const pan = preview ? null : archiveDocumentBindPdfPan(stage);
    let pageNumber = 1;
    let zoom = 1;
    let renderSerial = 0;
    let renderTask = null;
    let renderedWidth = null;
    let failed = false;
    const render = async () => {
        const serial = ++renderSerial;
        const page = await pdf.getPage(pageNumber);
        if (serial !== renderSerial || !modal.isConnected) return;
        if (renderTask) {
            // Let the replaced render release the canvas; that render reports its own outcome.
            const previous = renderTask;
            previous.cancel();
            await previous.promise.catch(() => {});
        }
        if (serial !== renderSerial || !modal.isConnected) return;
        const hostStyle = getComputedStyle(host);
        renderedWidth = host.clientWidth;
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
        const task = page.render({ canvasContext: context, viewport });
        renderTask = task;
        try { await task.promise; } catch (error) {
            if (error?.name === 'RenderingCancelledException') return;
            throw error;
        }
        if (serial !== renderSerial || !modal.isConnected) return;
        toolbar.querySelector('[data-pdf-page]').textContent = `${pageNumber} / ${pdf.numPages}`;
        toolbar.querySelector('[data-pdf-zoom]').textContent = `${Math.round(zoom * 100)}%`;
        toolbar.querySelector('[data-pdf-prev]').disabled = pageNumber === 1;
        toolbar.querySelector('[data-pdf-next]').disabled = pageNumber === pdf.numPages;
        pan?.update();
    };
    const dispose = () => {
        observer.disconnect();
        cleanup.disconnect();
        document.removeEventListener('keydown', onKeyDown);
        pan?.dispose();
        renderTask?.cancel();
        pdf.loadingTask.destroy();
    };
    const fail = error => {
        if (failed || !modal.isConnected) return;
        failed = true;
        dispose();
        toolbar.hidden = true;
        onRenderError(error, host);
    };
    const rerender = () => failed ? Promise.resolve() : render().catch(fail);
    toolbar.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.hasAttribute('data-pdf-prev')) pageNumber = Math.max(1, pageNumber - 1);
        if (button.hasAttribute('data-pdf-next')) pageNumber = Math.min(pdf.numPages, pageNumber + 1);
        if (button.hasAttribute('data-pdf-out')) zoom = Math.max(0.5, +(zoom - 0.25).toFixed(2));
        if (button.hasAttribute('data-pdf-in')) zoom = Math.min(2, +(zoom + 0.25).toFixed(2));
        rerender();
    });
    // Left/Right turn pages in the full viewer (#720), ahead of horizontal scrolling of a zoomed
    // page. Inside a record viewer (#657) the document owns the keys only while focus is in its
    // toolbar or page; elsewhere they step records. Editable fields, modified keys, menus and
    // other dialogs are left alone.
    const onKeyDown = event => {
        if (preview || !modal.isConnected || !['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented
            || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
        const target = event.target instanceof Element ? event.target : null;
        const inDocument = Boolean(target && (stage.contains(target) || toolbar.contains(target)));
        if (!inDocument && (modal.closest('[data-record-navigation]') || (target && target !== document.body && !modal.contains(target))
            || target?.closest('input, textarea, select, [contenteditable="true"]'))) return;
        if (document.querySelector('.menu-popover, .common-menu, .dropdown-menu')) return;
        event.preventDefault();
        const nextPage = Math.min(pdf.numPages, Math.max(1, pageNumber + (event.key === 'ArrowRight' ? 1 : -1)));
        if (nextPage === pageNumber) return;
        pageNumber = nextPage;
        rerender();
    };
    if (!preview) document.addEventListener('keydown', onKeyDown);
    // The page scale depends only on the host width, so a height change (the inline preview
    // growing around its canvas) does not start a new render.
    const observer = new ResizeObserver(() => {
        if (!modal.isConnected) { observer.disconnect(); return; }
        pan?.update();
        if (host.clientWidth !== renderedWidth) rerender();
    });
    const cleanup = new MutationObserver(() => {
        if (!modal.isConnected) dispose();
    });
    cleanup.observe(preview ? document.body : modalBackdrop, { childList: true, subtree: true });
    observer.observe(host);
    await rerender();
}

function archiveDocumentShowRenderError(error, host) {
    archiveDocumentShowState(host, `${archiveText('documents.openFailed')} ${error.message}`, { error: true });
}

// A readable document with nothing to show, as opposed to a missing or failed file (#723).
function archiveDocumentShowState(host, message, { error = false } = {}) {
    const note = document.createElement('p');
    note.className = 'archive-document-state' + (error ? ' is-error' : '');
    if (error) note.setAttribute('role', 'alert');
    note.textContent = message;
    host.replaceChildren(note);
}

// Text files carry no encoding. UTF-16 is recognized by its byte order mark and UTF-8 by being
// valid; anything else is a legacy single-byte file. Russian text in Windows-1251 has its
// letters in runs of high bytes, while Western Windows-1252 text has accents scattered
// between ASCII letters.
async function archiveDocumentText(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (_error) {
        let high = 0, paired = 0;
        bytes.forEach((byte, index) => {
            if (byte < 0x80) return;
            high++;
            if (bytes[index - 1] >= 0x80 || bytes[index + 1] >= 0x80) paired++;
        });
        return new TextDecoder(paired * 2 >= high ? 'windows-1251' : 'windows-1252').decode(bytes);
    }
}

// Comma, semicolon (Russian and most European spreadsheet exports) or tab, whichever gives the
// file consistent columns. A one-column file has no delimiter to find, which is not an error.
function archiveParseCsv(text) {
    if (!window.Papa) throw new Error(archiveText('documents.viewerUnavailable'));
    const parsed = Papa.parse(text, { delimiter: '', delimitersToGuess: [',', ';', '\t'], skipEmptyLines: 'greedy' });
    const error = parsed.errors.find(item => item.code !== 'UndetectableDelimiter');
    if (error) throw new Error(error.message);
    return parsed.data;
}

// Long plain text is shown in steps as the reader scrolls, like CSV rows.
const archiveTextStepLength = 200000;

function archiveDocumentRenderText(text, host) {
    if (!text.trim()) return archiveDocumentShowState(host, archiveText('documents.empty'));
    const pre = document.createElement('pre');
    pre.className = 'archive-document-text';
    let shown = 0;
    const append = () => {
        pre.append(text.slice(shown, shown + archiveTextStepLength));
        shown += archiveTextStepLength;
    };
    append();
    host.append(pre);
    host.addEventListener('scroll', () => {
        if (host.scrollTop + host.clientHeight >= host.scrollHeight - 400 && shown < text.length) append();
    }, { passive: true });
}

// CSV and spreadsheet rows as a table, the first row as headings. Rows are added 150 at a time;
// more() adds the next step. Columns beyond archiveTableColumnLimit are left out.
const archiveTableColumnLimit = 200;

function archiveDocumentTable(data, cellText = value => value ?? '') {
    const [heading = [], ...rows] = data;
    const columns = Math.min(archiveTableColumnLimit, Math.max(0, ...data.map(row => row.length)));
    const table = document.createElement('table');
    table.className = 'archive-document-table';
    const head = table.createTHead().insertRow();
    for (let column = 0; column < columns; column++) {
        const cell = document.createElement('th');
        cell.textContent = cellText(heading[column]);
        head.append(cell);
    }
    const body = table.createTBody();
    let index = 0;
    const more = () => {
        const end = Math.min(index + 150, rows.length);
        for (; index < end; index++) {
            const row = body.insertRow();
            for (let column = 0; column < columns; column++) row.insertCell().textContent = cellText(rows[index][column]);
        }
    };
    more();
    return { table, more, columnsLimited: data.some(row => row.length > archiveTableColumnLimit) };
}

function archiveWhenScrolledToEnd(host, callback) {
    host.addEventListener('scroll', () => {
        if (host.scrollTop + host.clientHeight >= host.scrollHeight - 400) callback();
    }, { passive: true });
}

function archiveDocumentAppendTable(host, view) {
    if (view.columnsLimited) {
        const note = document.createElement('p');
        note.className = 'archive-document-note';
        note.textContent = archiveText('documents.columnsLimited', { count: archiveTableColumnLimit });
        host.append(note);
    }
    host.append(view.table);
}

function archiveDocumentRenderCsv(text, host) {
    const data = archiveParseCsv(text);
    if (!data.length) return archiveDocumentShowState(host, archiveText('documents.empty'));
    const view = archiveDocumentTable(data);
    archiveDocumentAppendTable(host, view);
    archiveWhenScrolledToEnd(host, view.more);
}

// Dates are stored as UTC calendar values; a time is shown only when the cell has one.
function archiveXlsxCellText(value) {
    if (value === null || value === undefined) return '';
    if (Object.prototype.toString.call(value) === '[object Date]') {
        const options = { timeZone: 'UTC', dateStyle: 'medium' };
        if (value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds()) options.timeStyle = 'short';
        return new Intl.DateTimeFormat(i18nLocale(), options).format(value);
    }
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    return String(value);
}

// One table at a time, with a sheet selector in the document toolbar when the workbook has more
// than one sheet. Empty sheets say so; an empty workbook shows the empty-document state.
function archiveDocumentRenderXlsx(sheets, host, modal) {
    if (!sheets.some(sheet => sheet.data.length)) return archiveDocumentShowState(host, archiveText('documents.empty'));
    let view = null;
    const show = index => {
        const sheet = sheets[index];
        host.replaceChildren();
        host.scrollTop = 0;
        view = null;
        if (!sheet.data.length) return archiveDocumentShowState(host, archiveText('documents.sheetEmpty'));
        view = archiveDocumentTable(sheet.data, archiveXlsxCellText);
        archiveDocumentAppendTable(host, view);
    };
    archiveWhenScrolledToEnd(host, () => view?.more());
    const toolbar = modal.querySelector('[data-document-tools]');
    if (sheets.length > 1 && toolbar) {
        toolbar.hidden = false;
        toolbar.classList.add('archive-document-tools');
        const group = document.createElement('div');
        group.className = 'archive-document-sheets';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', archiveText('documents.sheets'));
        sheets.forEach((sheet, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'button secondary';
            button.setAttribute('data-user-content', '');
            // Long names end in an ellipsis inside the label; the full name stays the label text
            // and shows on hover.
            button.setAttribute('title', sheet.sheet);
            const label = document.createElement('span');
            label.className = 'archive-document-sheet-label';
            label.textContent = sheet.sheet;
            button.append(label);
            button.setAttribute('aria-pressed', String(index === 0));
            button.addEventListener('click', () => {
                group.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
                show(index);
            });
            group.append(button);
        });
        toolbar.replaceChildren(group);
    }
    show(0);
}

function openArchiveImagePeopleModal(fileId, { start = 'view' } = {}) {
    const file = archiveFileById(fileId);
    if (!file || !archiveCanViewFile(file)) return;
    const listed = state.activeModule === 'Archive'
        ? archiveVisibleFiles().filter(item => archiveFileKind(item) === 'img' && archiveCanViewFile(item)) : [];
    const files = listed.some(item => item.id === file.id) ? listed : [file];
    openMediaViewer({ items: files.map(archiveMediaViewerItem), index: files.findIndex(item => item.id === file.id), start });
}

// An Archive image in the shared media viewer (#909): its tagged people and areas, and the
// transcript of what the image says. The short description stays in the file details.
function archiveMediaViewerItem(file) {
    const current = () => archiveFileById(file.id) || file;
    const editable = () => currentProjectId() === file.projectId && Boolean(archiveFileById(file.id));
    return {
        id: file.id,
        projectId: file.projectId,
        kind: 'file',
        title: () => archiveFileDisplayField(current(), 'name') || current().name || '',
        subtitle: () => [archiveFileTypeLabel(current()), formatGenealogyDateLabel(archiveDocumentDateModel(current()))].filter(Boolean).join(' · '),
        caption: () => archiveFileDisplayField(current(), 'description') || '',
        src: () => archiveImageSource(current()),
        personIds: () => current().linkedPersonIds || [],
        region: personId => (current().linkedPersonIds || []).includes(personId) ? normalizeFaceRegion(current().personRegions?.[personId]) : null,
        savePeople: ids => editable() && setArchiveFileConnectionIds(file.id, 'person', ids),
        saveRegion: (personId, region) => {
            if (!editable()) return false;
            const target = current();
            const next = { ...(target.personRegions || {}) };
            const normalized = normalizeFaceRegion(region);
            if (normalized) next[personId] = normalized;
            else delete next[personId];
            target.personRegions = next;
            target.updatedAt = new Date().toISOString();
            markPrototypeSessionEdited(target.projectId, ['archive'], { placeReferences: false });
            return true;
        },
        candidates: (selectedIds, query) => albumTagCandidateResults({ id: file.id, projectId: file.projectId }, selectedIds, true, query),
        refreshOwner: () => state.activeModule === 'Archive' ? renderArchivePreservingFileInspectorScroll() : render(),
        thumbnail: element => {
            element.innerHTML = icon.image;
            archiveThumbnailTrack(element, current(), 'image');
        },
        forgetThumbnail: element => archiveThumbnailForget(element),
        text: {
            label: mediaViewerText('transcript'),
            hint: mediaViewerText('transcriptHint'),
            read: () => current().transcript || '',
            save: value => {
                if (!editable()) return false;
                const target = current();
                const next = String(value ?? '').trim();
                if (next === (target.transcript || '')) return true;
                if (next) target.transcript = next;
                else delete target.transcript;
                target.updatedAt = new Date().toISOString();
                recordProjectActivity({ projectId: target.projectId, category: 'archive-file', action: 'updated', module: 'Archive',
                    targetId: target.id, targetType: 'archive-file', label: target.name });
                markPrototypeSessionEdited(target.projectId, ['archive'], { placeReferences: false });
                return true;
            }
        }
    };
}

async function openArchiveDocumentViewer(fileId) {
    const file = archiveFileById(fileId);
    if (!file) return;
    const extension = archiveDocumentExtension(file.name);
    if (archiveImageExtensions.has(extension)) {
        if (archiveCanViewFile(file)) openArchiveImagePeopleModal(fileId);
        else showToast(archiveText('documents.noViewer'));
        return;
    }
    if (!archiveCanViewFile(file)) {
        showToast(archiveText('documents.noViewer'));
        return;
    }
    openModal(`<div class="modal archive-document-modal" role="dialog" aria-modal="true" aria-labelledby="archiveDocumentTitle"><div class="modal-header"><div><h2 id="archiveDocumentTitle" data-user-content>${escapeHtml(file.name)}</h2><p>${escapeHtml(extension.toUpperCase())}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div><div class="archive-document-tools" data-document-tools hidden></div><div class="modal-body archive-document-body" data-document-body data-user-content><p>${escapeHtml(archiveText('documents.loading'))}</p></div></div>`);
    const modal = modalBackdrop.querySelector('.archive-document-modal');
    await renderArchiveDocumentContent(file, modal);
}

// The one read-only renderer for Archive documents and images, used by the Archive viewer,
// record previews and the resource picker. onLoad receives the original bytes once loaded.
async function renderArchiveDocumentContent(file, modal, { preview = false, onError, onLoad } = {}) {
    const extension = archiveDocumentExtension(file.name);
    const host = modal?.querySelector('[data-document-body]');
    if (!host) return;
    const showFailure = error => {
        archiveDocumentShowRenderError(error, host);
        onError?.(host);
    };
    try {
        const blob = await archiveDocumentBlob(file);
        if (!modal.isConnected) return;
        onLoad?.(blob);
        host.replaceChildren();
        if (archiveImageExtensions.has(extension)) {
            const url = URL.createObjectURL(blob);
            host.innerHTML = renderPhotoThumbnail({ src: url }, { className: 'record-preview-media', label: file.name });
            const image = host.querySelector('img');
            if (!image || image.complete) URL.revokeObjectURL(url);
            else {
                const release = () => URL.revokeObjectURL(url);
                image.addEventListener('load', release, { once: true });
                image.addEventListener('error', release, { once: true });
                image.loading = 'eager';
            }
        } else if (extension === 'txt') {
            const text = await archiveDocumentText(blob);
            if (modal.isConnected) archiveDocumentRenderText(text, host);
        } else if (extension === 'csv') {
            const text = await archiveDocumentText(blob);
            if (modal.isConnected) archiveDocumentRenderCsv(text, host);
        } else if (extension === 'xlsx') {
            const sheets = await archiveReadXlsx(await blob.arrayBuffer());
            if (modal.isConnected) archiveDocumentRenderXlsx(sheets, host, modal);
        } else if (extension === 'docx') {
            if (!window.DOMPurify) throw new Error(archiveText('documents.viewerUnavailable'));
            const converted = await archiveConvertDocx(await blob.arrayBuffer());
            if (!modal.isConnected) return;
            const article = document.createElement('article');
            article.className = 'archive-document-article';
            article.innerHTML = sanitizeImportedDocumentHtml(converted.value);
            if (!article.textContent.trim() && !article.querySelector('img, table')) return archiveDocumentShowState(host, archiveText('documents.empty'));
            host.append(article);
        } else {
            await archiveDocumentRenderPdf(blob, host, modal, { preview, onRenderError: showFailure });
        }
    } catch (error) {
        if (modal.isConnected) showFailure(error);
    }
}

async function archiveValidateDocument(extension, buffer) {
    const signature = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 5));
    if (extension === 'pdf' && String.fromCharCode(...signature) !== '%PDF-') throw new Error('Invalid PDF');
    if (extension === 'docx' && !(signature[0] === 80 && signature[1] === 75)) throw new Error('Invalid DOCX');
    if (extension === 'xlsx' && !(signature[0] === 80 && signature[1] === 75)) throw new Error(i18nT('shared:upload.zipInvalid'));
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
    if (extension === 'csv') archiveParseCsv(await archiveDocumentText(new Blob([buffer])));
    if (extension === 'docx') {
        await inspectZipContainer(buffer);
        await archiveConvertDocx(buffer);
    }
    if (extension === 'xlsx') {
        await inspectZipContainer(buffer);
        await archiveReadXlsx(buffer);
    }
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
            report('uploading', archiveText('documents.importing'));
            if (processed++ % uploadCommitBatchSize === 0) { publish(); await uploadYield(); }
            if ((typeof validProjectById === 'function' && (!project || validProjectById(projectId) !== project))
                || (folderId && !archiveFolderById(folderId, projectId))) {
                report('error', archiveText('documents.destinationUnavailable'));
                continue;
            }
            const extension = archiveDocumentExtension(source.name);
            const rejection = archiveFileRejection(source);
            if (rejection) {
                report('error', rejection);
                continue;
            }
            try {
                if (!archiveImageExtensions.has(extension)) { publish(); await archiveValidateDocument(extension, await source.arrayBuffer()); }
                const dimensions = archiveImageExtensions.has(extension) ? await archiveValidateImage(source, extension) : null;
                if ((typeof validProjectById === 'function' && (!project || validProjectById(projectId) !== project))
                    || (folderId && !archiveFolderById(folderId, projectId))) throw new Error(archiveText('documents.destinationUnavailable'));
                const id = `af-upload-${crypto.randomUUID()}`;
                const now = new Date().toISOString();
                const image = archiveImageExtensions.has(extension);
                const kind = fileFormatFor(extension).kind;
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
                report('success', archiveText('documents.added'));
            } catch (error) {
                report('error', `${archiveText('documents.readFailed')} (${error.message})`);
            }
        }
    } finally { publish(); }
    return ids;
}


function archiveBindStagedImport({ modal, input, drop, errorHost, chooseButton, doneButton, files, projectId, folderId, onImported }) {
    const queue = [];
    const destinationProject = validProjectById(projectId);
    const tiles = document.createElement('div');
    tiles.className = 'rp-upload-tiles';
    tiles.setAttribute('aria-label', archiveText('documents.selectedFiles'));
    errorHost.after(tiles);
    const errors = createUploadErrorLog();
    modal.classList.add('rp-upload-staging', 'is-staged');
    doneButton.textContent = i18nT('common:actions.cancel');
    let importing = false;
    const progress = createUploadProgress(modal, input, drop);
    modalBackdrop.beforeClose = () => !importing;
    const render = () => {
        modal.classList.toggle('has-items', queue.length > 0);
        tiles.hidden = !queue.length;
        tiles.innerHTML = queue.map(item => `<article class="rp-upload-tile">
            <span class="rp-upload-tile-preview" ${archiveImageExtensions.has(archiveDocumentExtension(item.file.name)) ? `data-upload-preview="${escapeHtml(item.id)}"` : ''}>${archiveImageExtensions.has(archiveDocumentExtension(item.file.name)) ? icon.image : archiveStagedDocumentIcon(item.file)}</span>
            <strong title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</strong>
            <small>${escapeHtml(formatMediaBytes(item.file.size))}${item.error ? ` · ${escapeHtml(item.error)}` : ''}</small>
            <button type="button" class="rp-upload-remove" data-document-remove="${item.id}" aria-label="${escapeHtml(archiveText('documents.remove'))}: ${escapeHtml(item.file.name)}" ${importing ? 'disabled' : ''}>${icon.close}</button>
        </article>`).join('');
        mountUploadStagingPreviews(modal, tiles, queue);
        mountUploadErrors(errorHost, errors);
        drop.querySelector('.upload-dropzone-copy strong').textContent = queue.length
            ? archiveText('documents.addMore')
            : archiveText('documents.chooseFiles');
        chooseButton.textContent = archiveText('actions.addFiles');
        chooseButton.disabled = importing || !queue.length;
    };
    const receive = async selected => {
        if (importing) return;
        const incoming = Array.from(selected || []);
        if (!incoming.length) return;
        importing = true;
        progress.begin(archiveText('documents.preparing'), incoming.length);
        uploadStagingSessions.get(modal)?.();
        let failed = 0;
        try {
            await uploadPaint();
            let processed = 0;
            for (const file of incoming) {
                const extension = archiveDocumentExtension(file.name);
                const rejection = archiveFileRejection(file);
                if (rejection)
                {
                    errors.reject(file, rejection);
                    failed++;
                }
                else
                {
                    try
                    {
                        if (archiveImageExtensions.has(extension)) await archiveValidateImage(file, extension);
                        if (!modal.isConnected) return;
                        queue.push({ id: crypto.randomUUID(), file, error: '' });
                        errors.accept(file);
                    }
                    catch (error) { errors.reject(file, error); failed++; }
                }
                progress.update(++processed, failed);
                if (processed % 16 === 0) await uploadYield();
                if (!modal.isConnected) return;
            }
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
    errorHost.addEventListener('click', event => {
        if (!event.target.closest('[data-upload-errors-dismiss]') || importing) return;
        errors.clear();
        render();
    });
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
            errors.clearCommit();
            errors.failCommit('', archiveText('documents.folderUnavailable'));
            render();
            return;
        }
        importing = true;
        progress.begin(archiveText('documents.adding'), queue.length);
        uploadStagingSessions.get(modal)?.();
        errors.clearCommit();
        let commitFailed = 0;
        const selected = [...queue];
        selected.forEach(item => { item.error = ''; item.imported = false; });
        let shouldClose = false;
        let processed = 0;
        try {
            await uploadPaint();
            const ids = await archiveImportFiles(selected.map(item => item.file), { projectId, folderId, onResult: (file, status, message) => {
                const item = selected[processed];
                if (item && status === 'error') { item.error = message; errors.failCommit(file.name, message); commitFailed++; }
                if (item && status === 'success') item.imported = true;
                if (status === 'error' || status === 'success') progress.update(++processed, commitFailed);
            } });
            if (processed !== selected.length) { errors.failCommit('', archiveText('documents.destinationUnavailable')); commitFailed++; }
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
                if (linked === false || linked?.ok === false) { errors.failCommit('', linked?.message || archiveText('documents.linkFailed')); commitFailed++; }
            }
            shouldClose = !commitFailed && ids.length > 0;
        }
        catch (error) {
            errors.failCommit('', error.message || archiveText('documents.addFailed'));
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
    const destinationFolder = folderId ? archiveFolderById(folderId, projectId) : null;
    const destination = destinationLabel || (destinationFolder ? archiveFolderDisplayName(destinationFolder) : archiveText('library.allFiles'));
    modalOpener(`<div class="modal archive-document-import" role="dialog" aria-modal="true" aria-labelledby="archiveImportTitle"><div class="modal-header"><div><h2 id="archiveImportTitle">${escapeHtml(archiveText('actions.addFiles'))}</h2><p>${escapeHtml(archiveText('documents.addingTo'))} <strong data-user-content>${escapeHtml(destination || archiveText('library.allFiles'))}</strong></p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div><div class="modal-body"><div class="archive-document-drop upload-dropzone" data-document-drop tabindex="0" role="button" aria-label="${escapeHtml(archiveText('documents.dropLabel'))}">${renderUploadDropzonePrompt(archiveText('documents.dropTitle'), archiveText('documents.dropDetail'))}</div><input type="file" multiple accept="${fileFormatAccept('image', 'document')}" data-document-input hidden><div data-upload-errors hidden></div></div><div class="modal-footer">${renderInlineNotice(archiveText('documents.sessionOnly'))}<span class="archive-document-import-summary" data-import-summary role="status" aria-live="polite"></span><button class="button secondary" type="button" data-close>${escapeHtml(archiveText('documents.done'))}</button><button class="button primary" type="button" data-document-choose>${escapeHtml(archiveText('documents.chooseFiles'))}</button></div></div>`);
    const modal = modalBackdrop.querySelector('.archive-document-import');
    if (!modal) return;
    const input = modal.querySelector('[data-document-input]');
    const drop = modal.querySelector('[data-document-drop]');
    const errorHost = modal.querySelector('[data-upload-errors]');
    const summary = modal.querySelector('[data-import-summary]');
    const chooseButton = modal.querySelector('[data-document-choose]');
    const doneButton = modal.querySelector('.modal-footer [data-close]');
    archiveBindStagedImport({ modal, input, drop, errorHost, chooseButton, doneButton, files, projectId, folderId, onImported });
}
