// Local import progress and transient staging previews. No canonical asset ownership.
const uploadImageMetadata = new WeakMap();
const uploadImageDimensions = new WeakMap();
const uploadImageSignatures = new WeakMap();
const uploadCommitBatchSize = 16;
let uploadImageInspectionTail = Promise.resolve();

function inspectUploadImage(file, readDimensions)
{
    if (readDimensions)
    {
        let dimensions = uploadImageMetadata.get(file) || uploadImageDimensions.get(file);
        if (!dimensions)
        {
            dimensions = Promise.resolve().then(readDimensions);
            uploadImageDimensions.set(file, dimensions);
        }
        return dimensions;
    }
    let metadata = uploadImageMetadata.get(file);
    if (!metadata)
    {
        metadata = uploadImageInspectionTail.then(async () =>
        {
            const bitmap = await createImageBitmap(file);
            try
            {
                if (!bitmap.width || !bitmap.height) throw new Error(rpText('Invalid image dimensions.', 'Недопустимые размеры изображения.'));
                return { width: bitmap.width, height: bitmap.height };
            }
            finally { bitmap.close(); }
        });
        uploadImageMetadata.set(file, metadata);
        uploadImageInspectionTail = metadata.catch(() => {});
    }
    return metadata;
}

function inspectArchiveUploadImage(file, extension)
{
    let signature = uploadImageSignatures.get(file);
    if (signature?.extension !== extension)
    {
        const valid = file.slice(0, 12).arrayBuffer().then(buffer =>
        {
            const bytes = new Uint8Array(buffer);
            const png = extension === 'png' && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
            const jpeg = ['jpg', 'jpeg'].includes(extension) && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
            const webp = extension === 'webp' && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
                && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
            if (!png && !jpeg && !webp) throw new Error(rpText('Invalid image file', 'Недопустимый файл изображения'));
            return inspectUploadImage(file);
        });
        signature = { extension, valid };
        uploadImageSignatures.set(file, signature);
    }
    return signature.valid;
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

function createUploadProgress(modal, input, drop)
{
    const panel = document.createElement('div');
    panel.className = 'upload-progress';
    panel.hidden = true;
    panel.innerHTML = '<strong data-upload-phase></strong><progress max="1" aria-label="' + escapeHtml(rpText('Import progress', 'Ход добавления')) + '"></progress><span data-upload-count></span><span class="upload-progress-announcement" role="status" aria-live="polite"></span>';
    modal.querySelector('.modal-header').after(panel);
    const phase = panel.querySelector('[data-upload-phase]'), bar = panel.querySelector('progress');
    const count = panel.querySelector('[data-upload-count]'), live = panel.querySelector('[role="status"]');
    const body = modal.querySelector('.modal-body') || modal;
    let disabled = [], total = 0, lastAnnouncement = 0, label = '';
    function update(processed, failed = 0, announce = false)
    {
        bar.value = processed;
        count.textContent = rpText(`${processed} of ${total} processed · ${failed} failed`, `Обработано: ${processed} из ${total} · Ошибок: ${failed}`);
        const now = performance.now();
        if (announce || processed === total || now - lastAnnouncement >= 1000)
        {
            live.textContent = label + '. ' + count.textContent;
            lastAnnouncement = now;
        }
    }
    return {
        begin(text, amount)
        {
            label = text; total = amount;
            disabled = [...modal.querySelectorAll('button, input')].map(node => [node, node.disabled]);
            disabled.forEach(([node]) => { node.disabled = true; });
            input.disabled = true;
            drop.setAttribute('aria-disabled', 'true');
            body.setAttribute('aria-busy', 'true');
            panel.hidden = false; phase.textContent = text; bar.max = Math.max(1, total);
            update(0, 0, true);
        },
        update,
        finalizing()
        {
            phase.textContent = rpText('Finishing import…', 'Завершение добавления…');
            bar.removeAttribute('value');
            live.textContent = phase.textContent;
        },
        end()
        {
            disabled.forEach(([node, wasDisabled]) => { node.disabled = wasDisabled; });
            disabled = [];
            drop.removeAttribute('aria-disabled');
            body.removeAttribute('aria-busy');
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
