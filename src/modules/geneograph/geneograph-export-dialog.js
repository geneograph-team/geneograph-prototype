// Export canvas dialog (#866). The chosen format is prepared once; the preview
// shows that file, and Export downloads the same file.
const GENEO_EXPORT_FORMAT_STORAGE_KEY = 'geneograph.exportFormat';
const GENEO_EXPORT_PREVIEW_MAX_SIDE = 1600;

// Formats in list order. `render` resolves to { ok, blob, revision, … } or { ok: false, message }.
const GENEO_EXPORT_FORMATS = Object.freeze({
    ggboard: {
        tag: '.ggboard', icon: () => icon.whiteboard, errorCode: 'board_export_failed',
        render: () => renderGeneographBoardFileExport(), completed: () => 'boardFiles.exported'
    },
    png: {
        tag: 'PNG', icon: () => icon.image, errorCode: 'image_export_failed',
        render: () => renderGeneographPngExport(),
        completed: output => output.scale < 1 ? 'export.pngReduced' : 'export.pngStarted'
    },
    svg: {
        tag: 'SVG', icon: () => icon.shape, errorCode: 'image_export_failed',
        render: () => renderGeneographSvgExport(), completed: () => 'export.svgStarted'
    }
});

function geneoLastExportFormat()
{
    try
    {
        const stored = localStorage.getItem(GENEO_EXPORT_FORMAT_STORAGE_KEY);
        if (Object.hasOwn(GENEO_EXPORT_FORMATS, stored)) return stored;
    }
    catch (_error) {}
    return 'png';
}

function rememberGeneographExportFormat(format)
{
    try { localStorage.setItem(GENEO_EXPORT_FORMAT_STORAGE_KEY, format); }
    catch (_error) {}
}

// One export is prepared at a time. A format that is no longer wanted when its
// turn comes, because the user switched or closed the dialog, is skipped.
let geneoExportQueue = Promise.resolve();

function prepareGeneographExport(format, isWanted)
{
    const prepared = geneoExportQueue.then(async () =>
    {
        // Lets the dialog paint first, and settles quick switches between formats.
        await new Promise(resolve => setTimeout(resolve, 60));
        return isWanted() ? GENEO_EXPORT_FORMATS[format].render() : null;
    });
    geneoExportQueue = prepared.catch(() => {});
    return prepared;
}

function renderGeneographExportFormat(format, checked)
{
    return `<label class="geneo-export-format" data-geneo-export-format="${format}">
        <input type="radio" name="format" value="${format}" ${checked ? 'checked data-modal-initial-focus' : ''}>
        <span class="geneo-export-format-icon" aria-hidden="true">${GENEO_EXPORT_FORMATS[format].icon()}</span>
        <span class="geneo-export-format-copy">
            <span class="geneo-export-format-heading">
                <strong>${escapeHtml(geneoText(`export.formats.${format}.name`))}</strong>
                <span class="geneo-export-format-tag">${GENEO_EXPORT_FORMATS[format].tag}</span>
            </span>
            <span class="geneo-export-format-desc">${escapeHtml(geneoText(`export.formats.${format}.description`))}</span>
        </span>
        <span class="geneo-export-format-check" aria-hidden="true">${icon.check}</span>
    </label>`;
}

function renderGeneographExportFacts(facts)
{
    return `<dl class="geneo-export-facts">${facts.map(([label, value]) =>
        `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`;
}

// The file's own picture, drawn small so a large export is not kept decoded.
async function geneoExportPreviewCanvas({ blob, width, height })
{
    const url = URL.createObjectURL(blob);
    try
    {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, GENEO_EXPORT_PREVIEW_MAX_SIDE / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
    }
    finally
    {
        URL.revokeObjectURL(url);
    }
}

function renderGeneographBoardFileSummary(board)
{
    const { nodes, connections } = board.diagram;
    const count = types => nodes.filter(node => types.includes(node.type)).length;
    const people = count(['person']);
    const images = count(['image']);
    const notes = count(['sticky', 'text']);
    return `<div class="geneo-export-file">
        <span class="geneo-export-format-icon" aria-hidden="true">${icon.whiteboard}</span>
        <strong data-user-content>${escapeHtml(geneoExportFilename(board, 'ggboard'))}</strong>
        ${renderGeneographExportFacts([
                ['people', people], ['images', images], ['notes', notes],
                ['otherObjects', nodes.length - people - images - notes], ['connections', connections.length]
            ].map(([key, value]) => [geneoText(`export.contents.${key}`), i18nFormatNumber(value)]))}
    </div>`;
}

function renderGeneographExportDetails(format, output)
{
    const facts = [];
    if (output.width)
        facts.push([geneoText('export.imageSize'), `${i18nFormatNumber(output.width)} × ${i18nFormatNumber(output.height)} px`]);
    facts.push([geneoText('export.fileSize'), formatMediaBytes(output.blob.size)]);
    const note = format === 'ggboard' ? 'export.boardFileNote'
        : format === 'svg' ? 'export.svgNote'
            : output.scale < GENEO_PNG_REDUCED_DETAIL_SCALE ? 'export.scaledWarning' : '';
    return renderGeneographExportFacts(facts) + (note ? `<p>${escapeHtml(geneoText(note))}</p>` : '');
}

function openGeneographExportDialog()
{
    if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
    const board = selectedGeneographBoard();
    if (!board) return;
    const initialFormat = geneoLastExportFormat();
    openModal(`
        <div class="modal geneo-export-modal" role="dialog" aria-modal="true" aria-labelledby="geneoExportTitle">
            <form data-geneo-export-form>
                <div class="modal-header">
                    <h2 id="geneoExportTitle">${escapeHtml(geneoText('export.title'))}</h2>
                    <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
                </div>
                <div class="modal-body">
                    <div class="geneo-export-preview" data-geneo-export-preview></div>
                    <div class="geneo-export-options">
                        <fieldset class="geneo-export-formats" aria-label="${escapeHtml(geneoText('export.format'))}">
                            ${Object.keys(GENEO_EXPORT_FORMATS).map(format =>
                                renderGeneographExportFormat(format, format === initialFormat)).join('')}
                        </fieldset>
                        <div class="geneo-export-details" data-geneo-export-details role="status"></div>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                    <button class="button primary" type="submit" disabled></button>
                </div>
            </form>
        </div>`);
    const form = modalBackdrop.querySelector('[data-geneo-export-form]');
    const preview = form.querySelector('[data-geneo-export-preview]');
    const details = form.querySelector('[data-geneo-export-details]');
    const submit = form.querySelector('[type="submit"]');
    const outputs = new Map();
    const selectedFormat = () => form.querySelector('input[name="format"]:checked').value;
    const isShown = format => form.isConnected && selectedFormat() === format;

    const showError = (format, { message, messageKey, expected }) =>
    {
        details.replaceChildren();
        preview.innerHTML = `<div class="geneo-export-message" role="alert"><p>${escapeHtml(message)}</p>${messageKey === 'export.errors.empty' ? ''
            : `<button class="button secondary" type="button">${escapeHtml(geneoText('export.tryAgain'))}</button>`}</div>`;
        preview.querySelector('button')?.addEventListener('click', () =>
        {
            form.querySelector('input[name="format"]:checked').focus();
            showFormat();
        });
        if (!expected) trackUsageEvent('error_shown', { code: GENEO_EXPORT_FORMATS[format].errorCode });
    };
    const showFormat = async () =>
    {
        const format = selectedFormat();
        submit.disabled = true;
        submit.textContent = geneoText('export.exportAs', { format: GENEO_EXPORT_FORMATS[format].tag });
        preview.innerHTML = `<p class="geneo-export-message">${escapeHtml(geneoText('export.preparing'))}</p>`;
        details.replaceChildren();
        if (!outputs.has(format))
        {
            const output = await prepareGeneographExport(format, () => isShown(format) && !outputs.has(format));
            if (output?.ok) outputs.set(format, output);
            else if (output && isShown(format)) showError(format, output);
        }
        const output = outputs.get(format);
        if (!output || !isShown(format)) return;
        if (format !== 'ggboard' && !output.preview)
        {
            try { output.preview = await geneoExportPreviewCanvas(output); }
            catch (error) { console.error('Canvas export preview failed:', error); }
            if (!isShown(format)) return;
        }
        if (output.preview)
        {
            output.preview.setAttribute('role', 'img');
            output.preview.setAttribute('aria-label', geneoText('export.previewLabel', { format: GENEO_EXPORT_FORMATS[format].tag }));
            preview.replaceChildren(output.preview);
        }
        else preview.innerHTML = format === 'ggboard' ? renderGeneographBoardFileSummary(board)
            : `<p class="geneo-export-message">${escapeHtml(geneoText('export.previewFailed'))}</p>`;
        details.innerHTML = renderGeneographExportDetails(format, output);
        submit.disabled = false;
    };

    form.querySelectorAll('input[name="format"]').forEach(input => input.addEventListener('change', showFormat));
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        const format = selectedFormat();
        const output = outputs.get(format);
        if (submit.disabled || !output) return;
        try
        {
            geneoAssertExportBoardRevision(output.revision);
        }
        catch (error)
        {
            outputs.clear();
            submit.disabled = true;
            showError(format, geneoExportFailure(error));
            return;
        }
        geneoDownloadVisualExport(output.blob, geneoExportFilename(board, format));
        rememberGeneographExportFormat(format);
        trackUsageEvent('board_exported', { format });
        closeModal();
        geneoToast(GENEO_EXPORT_FORMATS[format].completed(output));
    });
    showFormat();
}
