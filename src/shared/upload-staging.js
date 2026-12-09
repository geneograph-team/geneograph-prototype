// Local import progress and transient staging previews. No canonical asset ownership.
const uploadImageMetadata = new WeakMap();
const uploadImageTypes = new Map([
    ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']
]);
const uploadImageMimeTypes = new Set(uploadImageTypes.values());
const uploadCommitBatchSize = 16;
let uploadImageInspectionTail = Promise.resolve();

function uploadDataUrlBytes(source, offset, length)
{
    const dataStart = source.indexOf(',') + 1;
    const start = dataStart + Math.floor(offset / 3) * 4;
    const end = dataStart + Math.ceil((offset + length) / 3) * 4;
    const decoded = atob(source.slice(start, end));
    const skip = offset % 3;
    return Uint8Array.from(decoded.slice(skip, skip + length), char => char.charCodeAt(0));
}

async function validateUploadImage(file, mimeType, source)
{
    const png = mimeType === 'image/png';
    const webp = mimeType === 'image/webp';
    const end = png ? [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130] : [255, 217];
    const useDataUrl = source?.startsWith(`data:${mimeType};base64,`);
    const read = (offset, length) => useDataUrl
        ? uploadDataUrlBytes(source, offset, length)
        : file.slice(offset, offset + length).arrayBuffer().then(buffer => new Uint8Array(buffer));
    const [header, footer] = await Promise.all([
        read(0, Math.min(file.size, 12)),
        webp ? null : read(Math.max(0, file.size - end.length), Math.min(file.size, end.length))
    ]);
    const matches = (bytes, pattern, offset = 0) => pattern.every((value, index) => bytes[offset + index] === value);
    const invalid = () => new Error(i18nT('shared:upload.invalidImageFile'));
    if (webp)
    {
        if (!matches(header, [82, 73, 70, 70]) || !matches(header, [87, 69, 66, 80], 8)) throw invalid();
        const payloadBytes = new DataView(header.buffer, header.byteOffset, header.byteLength).getUint32(4, true);
        if (payloadBytes < 4 || payloadBytes + 8 > file.size) throw invalid();
        return;
    }

    const signature = png ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
    if (!matches(header, signature)) throw invalid();

    // Some browsers display truncated images. Check JPEG EOI and PNG IEND
    // without decoding pixels. Allow trailing bytes in a bounded window.
    if (matches(footer, end)) return;
    const tailLength = Math.min(file.size, 64 * 1024);
    const tail = await read(file.size - tailLength, tailLength);
    for (let offset = tail.length - end.length; offset >= 0; offset--)
    {
        if (tail[offset] === end[0] && matches(tail, end, offset)) return;
    }
    throw invalid();
}

function inspectUploadImage(file, { mimeType = file.type, maxBytes, src } = {})
{
    if (!uploadImageMimeTypes.has(mimeType) || !file.size || file.size > maxBytes)
        return Promise.reject(new Error(i18nT('shared:upload.unsupportedImage')));

    let byType = uploadImageMetadata.get(file);
    if (!byType)
    {
        byType = new Map();
        uploadImageMetadata.set(file, byType);
    }
    if (!byType.has(mimeType))
    {
        const metadata = uploadImageInspectionTail.then(async () =>
        {
            await validateUploadImage(file, mimeType, src);
            // Avoid handing a large base64 string back to the browser's image loader.
            const inlineSource = file.size <= 256 * 1024 ? src : null;
            const url = inlineSource ? null : URL.createObjectURL(file);
            try
            {
                const dimensions = await loadPersonPhotoDimensions(inlineSource || url);
                if (!dimensions.width || !dimensions.height)
                    throw new Error(i18nT('shared:upload.invalidDimensions'));
                return dimensions;
            }
            finally { if (url) URL.revokeObjectURL(url); }
        });
        byType.set(mimeType, metadata);
        uploadImageInspectionTail = metadata.catch(() => {});
    }
    return byType.get(mimeType);
}

function uploadYield()
{
    return new Promise(resolve => setTimeout(resolve, 0));
}

// Give the busy panel a rendering opportunity before expensive work, with a
// timer fallback for a hidden tab.
function uploadPaint()
{
    return new Promise(resolve =>
    {
        let frame;
        const timer = setTimeout(() => { if (frame !== undefined) cancelAnimationFrame(frame); resolve(); }, 100);
        frame = requestAnimationFrame(() => { clearTimeout(timer); setTimeout(resolve, 0); });
    });
}

function createUploadProgress(modal, input, drop, { container = null, lockModal = true, ariaLabel = null } = {})
{
    const panel = document.createElement('div');
    panel.className = container ? 'upload-progress upload-progress-inline' : 'upload-progress';
    panel.hidden = true;
    const progressLabel = ariaLabel || i18nT('shared:upload.importProgress');
    panel.innerHTML = '<div class="upload-progress-header"><strong data-upload-phase></strong><span class="upload-progress-ratio" data-upload-ratio hidden></span></div><progress max="1" aria-label="' + escapeHtml(progressLabel) + '"></progress><span data-upload-count></span><span class="upload-progress-announcement" role="status" aria-live="polite"></span>';
    if (container) container.append(panel);
    else modal.querySelector('.modal-header').after(panel);
    const phase = panel.querySelector('[data-upload-phase]'), ratio = panel.querySelector('[data-upload-ratio]'), bar = panel.querySelector('progress');
    const count = panel.querySelector('[data-upload-count]'), live = panel.querySelector('[role="status"]');
    const body = modal.querySelector('.modal-body') || modal;
    let disabled = [], total = 0, lastAnnouncement = 0, label = '';
    function updateRatio(processed)
    {
        if (!ratio) return;
        const show = Boolean(container && total > 0);
        ratio.textContent = show ? processed + ' / ' + total : '';
        ratio.hidden = !show;
    }
    function update(processed, failed = 0, announce = false, detail = null)
    {
        bar.value = Math.min(processed, Math.max(1, total));
        updateRatio(processed);
        count.textContent = detail != null
            ? detail
            : i18nT('shared:upload.processedSummary', { processed, total, failed });
        const now = performance.now();
        if (announce || processed === total || now - lastAnnouncement >= 1000)
        {
            const ratioText = ratio && !ratio.hidden ? ' ' + ratio.textContent : '';
            live.textContent = count.textContent ? label + ratioText + '. ' + count.textContent : label + ratioText;
            lastAnnouncement = now;
        }
    }
    return {
        begin(text, amount, detail = null)
        {
            label = text; total = amount;
            if (lockModal)
            {
                disabled = [...modal.querySelectorAll('button, input')].map(node => [node, node.disabled]);
                disabled.forEach(([node]) => { node.disabled = true; });
                if (input) input.disabled = true;
                drop?.setAttribute('aria-disabled', 'true');
                body.setAttribute('aria-busy', 'true');
            }
            panel.setAttribute('data-progress-state', 'running');
            panel.hidden = false; phase.textContent = text; bar.max = Math.max(1, total);
            update(0, 0, true, detail);
        },
        update,
        setPhase(text, { indeterminate = false, announce = false } = {})
        {
            label = text;
            phase.textContent = text;
            if (indeterminate) bar.removeAttribute('value');
            if (announce)
            {
                live.textContent = text;
                lastAnnouncement = performance.now();
            }
        },
        finalizing()
        {
            phase.textContent = i18nT('shared:upload.finishing');
            bar.removeAttribute('value');
            live.textContent = phase.textContent;
        },
        complete(text, detail = '', { processed = total, total: nextTotal = total, announce = true, state = 'complete' } = {})
        {
            label = text;
            total = nextTotal;
            phase.textContent = text;
            panel.setAttribute('data-progress-state', state);
            bar.max = Math.max(1, total);
            bar.value = Math.min(processed, bar.max);
            updateRatio(processed);
            count.textContent = detail;
            panel.hidden = false;
            if (announce)
            {
                const ratioText = ratio && !ratio.hidden ? ' ' + ratio.textContent : '';
                live.textContent = detail ? text + ratioText + '. ' + detail : text + ratioText;
                lastAnnouncement = performance.now();
            }
        },
        reset()
        {
            label = '';
            total = 0;
            phase.textContent = '';
            if (ratio)
            {
                ratio.textContent = '';
                ratio.hidden = true;
            }
            count.textContent = '';
            live.textContent = '';
            panel.removeAttribute('data-progress-state');
            bar.max = 1;
            bar.value = 0;
            panel.hidden = true;
        },
        end()
        {
            if (lockModal)
            {
                disabled.forEach(([node, wasDisabled]) => { node.disabled = wasDisabled; });
                disabled = [];
                drop?.removeAttribute('aria-disabled');
                body.removeAttribute('aria-busy');
            }
            panel.removeAttribute('data-progress-state');
            panel.hidden = true;
        }
    };
}

const UPLOAD_PREVIEW_LIMIT = 32;
const UPLOAD_PREVIEW_BYTES = 2 * 1024 * 1024;
const uploadStagingSessions = new WeakMap();
function mountUploadStagingPreviews(modal, root, entries)
{
    uploadStagingSessions.get(modal)?.();
    if (typeof IntersectionObserver !== 'function') return;
    const records = new Map(entries.map(entry => [entry.id, { id: entry.id, file: entry.file }]));
    let disposed = false;
    const runtime = createMediaPreviewRuntime({
        entries: UPLOAD_PREVIEW_LIMIT, mounted: UPLOAD_PREVIEW_LIMIT, bytes: UPLOAD_PREVIEW_BYTES,
        margin: '100px', pending: 48, warmPerFrame: 4, retainOffscreen: false,
        sourcePixels: 48 * 1024 * 1024, alpha: true, format: 'image/webp', quality: .72,
        scope: () => disposed ? null : { project: modal, revision: 0 },
        records: () => records,
        current: () => !disposed && modal.isConnected,
        source: record => record?.file,
        withinBudget: ({ file }) => file.file.size <= 20 * 1024 * 1024,
        borrowImage: ({ source }) => createImageBitmap(source),
        releaseBorrowed: bitmap => bitmap.close(),
        tier: () => 192,
        layout: () => 'staging',
        now: () => performance.now(),
        metric() {}, begin() { return null; }, valid() { return false; }, finish() {}
    });
    function dispose()
    {
        if (disposed) return;
        disposed = true;
        lifecycle.disconnect();
        runtime.lifecycle();
        if (uploadStagingSessions.get(modal) === dispose) uploadStagingSessions.delete(modal);
    }
    const lifecycle = new MutationObserver(() => { if (!modal.isConnected) dispose(); });
    uploadStagingSessions.set(modal, dispose);
    lifecycle.observe(modalBackdrop, { childList: true, subtree: true });
    runtime.lifecycle();
    root.querySelectorAll('[data-upload-preview]').forEach(node =>
    {
        const record = records.get(node.dataset.uploadPreview);
        if (record) runtime.track(node, record, 'staging');
    });
}

// Rejections in one upload dialog session (#645, #684). Each entry keeps the file name
// and a localized reason. Entries survive new selections and draft removal; they leave
// when the user dismisses them, when the same file is later accepted, or with the dialog.
// Commit-time failures are kept apart so a new commit attempt replaces only those.
function createUploadErrorLog()
{
    const entries = [];
    const fileKey = file => file ? [file.name, file.size, file.lastModified].join('|') : '';
    const reasonOf = error => typeof error === 'string' ? error : error?.message || i18nT('shared:upload.fileUnreadable');
    const add = (key, name, error, phase) =>
    {
        const reason = reasonOf(error);
        if (!entries.some(entry => entry.key === key && entry.reason === reason && entry.phase === phase))
            entries.push({ key, name, reason, phase });
    };
    const removeWhere = test => { for (let index = entries.length - 1; index >= 0; index--) if (test(entries[index])) entries.splice(index, 1); };
    return {
        get entries() { return entries; },
        get count() { return entries.length; },
        reject(file, error) { add(fileKey(file), file?.name || i18nT('shared:mediaPicker.untitledFile'), error, 'prepare'); },
        accept(file) { const key = fileKey(file); removeWhere(entry => entry.phase === 'prepare' && entry.key === key); },
        failCommit(name, error) { add(name ? `commit|${name}` : '', name || '', error, 'commit'); },
        clearCommit() { removeWhere(entry => entry.phase === 'commit'); },
        clear() { entries.length = 0; }
    };
}

function renderUploadErrors(entries, { dismissible = true } = {})
{
    if (!entries.length) return '';
    const named = entries.filter(entry => entry.name).length;
    const heading = named ? i18nT('shared:upload.notAdded', { count: named }) : i18nT('shared:upload.couldNotAdd');
    const dismiss = i18nT('shared:upload.dismissErrors');
    return `<div class="upload-errors" role="alert">
        <div class="upload-errors-header"><strong>${escapeHtml(heading)}</strong>${dismissible
            ? `<button type="button" class="upload-errors-dismiss" data-upload-errors-dismiss aria-label="${escapeHtml(dismiss)}" title="${escapeHtml(dismiss)}">${icon.close}</button>` : ''}</div>
        <ul>${entries.map(entry => `<li>${entry.name ? `<strong data-user-content>${escapeHtml(entry.name)}</strong>` : ''}<span>${escapeHtml(entry.reason)}</span></li>`).join('')}</ul>
    </div>`;
}

// Render the log into a dialog's error host; the host is hidden while the log is empty.
function mountUploadErrors(host, log)
{
    host.innerHTML = renderUploadErrors(log.entries);
    host.hidden = !log.count;
}
