// Export canvas dialog (#866). The chosen format is prepared once; the preview
// shows that file, and Export downloads the same file.
const GENEO_EXPORT_FORMAT_STORAGE_KEY = 'geneograph.exportFormat';
const GENEO_EXPORT_PREVIEW_MAX_SIDE = 1600;

// Formats in list order. `render` resolves to { ok, blob, revision, … } or { ok: false, message }.
// A file that is not a picture names the picture its preview shows.
const GENEO_EXPORT_FORMATS = Object.freeze({
    ggboard: {
        tag: '.ggboard', icon: () => icon.whiteboard, errorCode: 'board_export_failed',
        render: () => renderGeneographBoardFileExport(), completed: () => 'boardFiles.exported',
        picture: () => renderGeneographCanvasPicture()
    },
    png: {
        tag: 'PNG', icon: () => icon.image, errorCode: 'image_export_failed',
        render: () => renderGeneographPngExport({ pattern: geneoExportBackgroundPattern, background: geneoExportBackgroundFor('png'),
            decoration: geneoExportDecorationChoice() }),
        completed: output => output.scale < 1 ? 'export.pngReduced' : 'export.pngStarted'
    },
    svg: {
        tag: 'SVG', icon: () => icon.shape, errorCode: 'image_export_failed',
        render: () => renderGeneographSvgExport({ pattern: geneoExportBackgroundPattern, background: geneoExportBackgroundFor('svg'),
            decoration: geneoExportDecorationChoice() }),
        completed: () => 'export.svgStarted'
    },
    pdf: {
        tag: 'PDF', icon: () => icon.file, errorCode: 'image_export_failed',
        render: (session, isWanted) => renderGeneographPdfExport({ ...geneoPdfExportOptions,
            pattern: geneoExportBackgroundPattern, background: geneoExportBackgroundFor('pdf'),
            decoration: geneoExportDecorationChoice() }, session, isWanted),
        completed: () => 'export.pdfStarted'
    }
});

// Kept until the page reloads.
let geneoPdfExportOptions = { mode: 'canvas', paper: 'a4', orientation: 'auto' };
let geneoExportBackgroundPattern = false;
let geneoExportBackground = 'canvas';
let geneoExportFrame = 'none';
// Each canvas keeps its own title (#970): off at first, then its name, centred.
const geneoExportTitles = new Map();

function geneoExportTitleChoice(board)
{
    if (!geneoExportTitles.has(board.id))
        geneoExportTitles.set(board.id, { on: false, text: geneoBoardDisplayTitle(board), description: '', align: 'center' });
    return geneoExportTitles.get(board.id);
}

// The frame and title the next image is drawn with.
function geneoExportDecorationChoice()
{
    const title = geneoExportTitleChoice(selectedGeneographBoard());
    return {
        frame: geneoExportFrame,
        title: title.on && title.text.trim() ? { text: title.text, description: title.description, align: title.align } : null
    };
}

// The chosen background as a format can draw it: PDF pages are never transparent.
function geneoExportBackgroundFor(format)
{
    return format === 'pdf' && geneoExportBackground === 'transparent' ? 'canvas' : geneoExportBackground;
}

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
// turn comes, because the user switched or closed the dialog, is skipped, and
// a PDF stops between its steps.
let geneoExportQueue = Promise.resolve();

function prepareGeneographExport(task, isWanted)
{
    const prepared = geneoExportQueue.then(async () =>
    {
        // Lets the dialog paint first, and settles quick switches between formats.
        await new Promise(resolve => setTimeout(resolve, 60));
        return isWanted() ? task() : null;
    });
    geneoExportQueue = prepared.catch(() => {});
    return prepared;
}

// A format's long card: icon, name, file type and what it is for.
function renderGeneographExportFormatCard(format)
{
    return `<span class="geneo-export-format-icon" aria-hidden="true">${GENEO_EXPORT_FORMATS[format].icon()}</span>
        <span class="geneo-export-format-copy">
            <span class="geneo-export-format-heading">
                <strong>${escapeHtml(geneoText(`export.formats.${format}.name`))}</strong>
                <span class="geneo-export-format-tag">${GENEO_EXPORT_FORMATS[format].tag}</span>
            </span>
            <span class="geneo-export-format-desc">${escapeHtml(geneoText(`export.formats.${format}.description`))}</span>
        </span>`;
}

function renderGeneographExportFormat(format, checked)
{
    return `<label class="geneo-export-format" data-geneo-export-format="${format}">
        <input type="radio" name="format" value="${format}" ${checked ? 'checked' : ''}>
        ${renderGeneographExportFormatCard(format)}
        <span class="geneo-export-format-check" aria-hidden="true">${icon.check}</span>
    </label>`;
}

// A dropdown whose button shows the current choice the way its list does:
// the format as its long card, the frame as a close look at its corner.
function renderGeneographExportPicker(name, label, options)
{
    return `<div class="geneo-export-picker" data-geneo-export-picker="${name}" data-modal-popup>
        <button class="geneo-export-picker-trigger" type="button" aria-haspopup="true" aria-expanded="false"
            aria-controls="geneoExportPicker-${name}" aria-labelledby="geneoExportGroup-${name} geneoExportPickerCurrent-${name}"
            data-geneo-export-picker-trigger ${name === 'format' ? 'data-modal-initial-focus' : ''}>
            <span class="geneo-export-picker-current" id="geneoExportPickerCurrent-${name}" data-geneo-export-picker-current></span>
            <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
        </button>
        <fieldset class="geneo-export-picker-menu geneo-export-${name}-menu" id="geneoExportPicker-${name}" aria-label="${escapeHtml(label)}" hidden>
            ${options}
        </fieldset>
    </div>`;
}

function renderGeneographExportFrameTile(frame)
{
    return `<label class="geneo-export-frame-tile">
        <input type="radio" name="frame" value="${frame}" ${geneoExportFrame === frame ? 'checked' : ''}>
        <span class="geneo-export-frame-swatch" data-geneo-export-swatch="${frame}" aria-hidden="true"></span>
        <span>${escapeHtml(geneoText(`export.frame.kinds.${frame}`))}</span>
    </label>`;
}

// Opens and closes a picker. Choosing closes it and returns to its button;
// Escape, Tab past it or a click elsewhere closes it too. Enter picks the
// focused option instead of submitting the form. Listeners outside the picker
// end with the dialog's signal.
function geneoExportPicker(root, onPick, signal)
{
    const trigger = root.querySelector('[data-geneo-export-picker-trigger]');
    const menu = root.querySelector('.geneo-export-picker-menu');
    const toggle = open =>
    {
        menu.hidden = !open;
        trigger.setAttribute('aria-expanded', String(open));
        root.classList.toggle('is-open', open);
        if (!open) return;
        menu.scrollIntoView?.({ block: 'nearest' });
        menu.querySelector('input:checked')?.focus({ preventScroll: true });
    };
    trigger.addEventListener('click', () => toggle(menu.hidden));
    menu.addEventListener('change', event =>
    {
        toggle(false);
        trigger.focus();
        onPick(event.target.value);
    });
    // A click on the chosen option closes the list too.
    menu.addEventListener('click', event =>
    {
        if (event.target.matches('input:checked') && event.detail) { toggle(false); trigger.focus(); }
    });
    root.addEventListener('keydown', event =>
    {
        if (menu.hidden) return;
        if (event.key === 'Enter' && event.target.matches('.geneo-export-picker-menu input'))
        {
            event.preventDefault();
            if (event.target.checked) { toggle(false); trigger.focus(); }
            else event.target.click();
            return;
        }
        if (event.key === 'Tab') toggle(false);
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        toggle(false);
        trigger.focus();
    });
    root.ownerDocument.addEventListener('pointerdown', event =>
    {
        if (!menu.hidden && !root.contains(event.target)) toggle(false);
    }, { signal });
    return { close: () => toggle(false), current: root.querySelector('[data-geneo-export-picker-current]'), trigger };
}

// `options` are [value, label] pairs.
function renderGeneographExportSelect(name, options, selected)
{
    return `<span class="common-select-shell">
            <select class="common-select" name="${name}">${options.map(([value, text]) =>
                `<option value="${value}" ${selected === value ? 'selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select>
            <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
        </span>`;
}

function renderGeneographExportField(label, control, attributes = '')
{
    return `<label class="geneo-field" ${attributes}>
        <span class="geneo-setting-label">${escapeHtml(label)}</span>
        ${control}
    </label>`;
}

// The settings panel beside the preview: the format, then what the file holds
// (the editable canvas) or the PDF pages, background, frame and title.
function renderGeneographExportSettings(board, initialFormat)
{
    const title = geneoExportTitleChoice(board);
    const group = (name, content, attributes = '') => `<section class="geneo-export-group" aria-labelledby="geneoExportGroup-${name}" ${attributes}>
            <h3 class="geneo-export-group-title" id="geneoExportGroup-${name}">${escapeHtml(geneoText(`export.groups.${name}`))}</h3>
            ${content}
        </section>`;
    return `<div class="geneo-export-panel">
        ${group('format', renderGeneographExportPicker('format', geneoText('export.format'), Object.keys(GENEO_EXPORT_FORMATS).map(format =>
            renderGeneographExportFormat(format, format === initialFormat)).join('')))}
        ${group('contents', renderGeneographBoardContents(board), 'data-geneo-export-contents')}
        <div class="geneo-export-settings" data-geneo-export-settings>
            ${group('pages', renderGeneographPdfOptions(), 'data-geneo-export-pdf')}
            ${group('background', `${renderGeneographExportField(geneoText('export.background.label'),
                    renderGeneographExportSelect('background', GENEO_EXPORT_BACKGROUNDS.map(value => [value, geneoText(`export.background.${value}`)]),
                        geneoExportBackground), 'data-geneo-export-background')}
                <label class="geneo-check" data-geneo-export-pattern>
                    <input type="checkbox" ${geneoExportBackgroundPattern ? 'checked' : ''}>
                    <span>${escapeHtml(geneoText('inspector.backgroundPattern'))}
                        <small class="geneo-check-help">${escapeHtml(geneoText('export.patternHelp'))}</small>
                    </span>
                </label>`)}
            ${group('frame', renderGeneographExportPicker('frame', geneoText('export.frame.style'),
                GENEO_EXPORT_FRAMES.map(renderGeneographExportFrameTile).join('')))}
            ${group('title', `<label class="geneo-check">
                    <input type="checkbox" name="titleOn" ${title.on ? 'checked' : ''}>
                    <span>${escapeHtml(geneoText('export.heading.add'))}</span>
                </label>
                <div class="geneo-export-title-fields" data-geneo-export-title ${title.on ? '' : 'hidden'}>
                    ${renderGeneographExportField(geneoText('export.heading.text'),
                        `<input class="geneo-input" type="text" name="titleText" maxlength="120" value="${escapeHtml(title.text)}" data-user-content>`)}
                    ${renderGeneographExportField(geneoText('export.heading.description'),
                        `<input class="geneo-input" type="text" name="titleDescription" maxlength="200" value="${escapeHtml(title.description)}"
                            placeholder="${escapeHtml(geneoText('export.heading.optional'))}" data-user-content>`)}
                    ${renderGeneographExportField(geneoText('export.heading.align'), renderGeneographExportSelect('titleAlign',
                        GENEO_EXPORT_TITLE_ALIGNS.map(value => [value, geneoText(`export.heading.aligns.${value}`)]), title.align))}
                </div>`)}
        </div>
    </div>`;
}

// A close look at a frame's top left corner on the export's paper, drawn by
// the export itself. No frame shows an empty mark instead.
function drawGeneographExportFrameSwatch(host, frame, paper, prefix)
{
    host.classList.toggle('is-none', frame === 'none');
    if (frame === 'none')
    {
        host.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">'
            + '<circle cx="12" cy="12" r="8"/><path d="m6.5 17.5 11-11"/></svg>';
        return;
    }
    const width = 600;
    const height = 400;
    const edge = 30;
    const svg = geneoSvgElement('svg', { viewBox: '0 0 140 96', preserveAspectRatio: 'xMinYMin slice', width: '100%', height: '100%' });
    const { defs, elements } = geneoExportDecoration({
        frame, edge, title: null, side: 0, band: 0, width, height,
        pictureWidth: width - edge * 2, pictureHeight: height - edge * 2, left: edge, top: edge
    }, paper, 0, 0, prefix);
    const gradients = geneoSvgElement('defs');
    gradients.append(...defs);
    svg.append(gradients, geneoSvgElement('rect', { width, height, fill: paper ? geneoPaintCssColor(paper) : '#FFFFFF' }), ...elements);
    host.replaceChildren(svg);
}

// The preview zooms and moves. 100% is the file's real size: image pixels for
// PNG and SVG, the page at 96 dpi for PDF. Past the preview's own detail, PNG
// and SVG show the file itself so it stays sharp. A new format starts at Fit; a
// new picture of the same format keeps the zoom and place, so a setting can be
// compared. While the next picture is prepared, the last one stays, dimmed.
function geneoExportPreviewViewer(frame, stage)
{
    const zoomOut = frame.querySelector('[data-geneo-export-zoom="out"]');
    const zoomIn = frame.querySelector('[data-geneo-export-zoom="in"]');
    const level = frame.querySelector('[data-geneo-export-zoom-level]');
    const tools = frame.querySelector('[data-geneo-export-zoom-tools]');
    const view = { picture: null, element: null, real: 1, blob: null, zoom: null, x: 0, y: 0, sharp: false, format: null };
    const inset = 16;
    const fit = () => Math.min((frame.clientWidth - inset * 2) / view.picture.width,
        (frame.clientHeight - inset * 2) / view.picture.height, view.real);
    const current = () => view.zoom ?? fit();
    const limits = () => [Math.min(fit(), view.real), view.real * 4];
    const place = () =>
    {
        if (!view.picture) return;
        const zoom = current();
        const width = view.picture.width * zoom;
        const height = view.picture.height * zoom;
        const clamp = (offset, size, room) => size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, offset));
        view.x = clamp(view.x, width, frame.clientWidth);
        view.y = clamp(view.y, height, frame.clientHeight);
        stage.style.left = `${view.x}px`;
        stage.style.top = `${view.y}px`;
        view.element.style.width = `${width}px`;
        view.element.style.height = `${height}px`;
        const [low, high] = limits();
        level.textContent = `${i18nFormatNumber(Math.round(zoom / view.real * 100))}%`;
        zoomOut.disabled = zoom <= low + 1e-6;
        zoomIn.disabled = zoom >= high - 1e-6;
        frame.classList.toggle('is-movable', width > frame.clientWidth || height > frame.clientHeight);
        if (zoom > 1 && view.blob && !view.sharp) sharpen();
    };
    const zoomTo = (zoom, x = frame.clientWidth / 2, y = frame.clientHeight / 2) =>
    {
        if (!view.picture) return;
        const [low, high] = limits();
        const before = current();
        const next = Math.min(high, Math.max(low, zoom));
        view.x = x - (x - view.x) * next / before;
        view.y = y - (y - view.y) * next / before;
        view.zoom = next;
        place();
    };
    const sharpen = async () =>
    {
        view.sharp = true;
        const picture = view.picture;
        const url = URL.createObjectURL(view.blob);
        const image = new Image();
        image.alt = picture.getAttribute('aria-label') || '';
        image.src = url;
        try { await image.decode(); }
        catch (_error) { return; }
        finally { URL.revokeObjectURL(url); }
        if (view.picture !== picture) return;
        view.element = image;
        stage.replaceChildren(image);
        place();
    };
    const step = factor => zoomTo(current() * factor);
    zoomOut.addEventListener('click', () => step(1 / 1.5));
    zoomIn.addEventListener('click', () => step(1.5));
    frame.querySelector('[data-geneo-export-zoom="fit"]').addEventListener('click', () => { view.zoom = null; place(); });
    frame.querySelector('[data-geneo-export-zoom="actual"]').addEventListener('click', () => zoomTo(view.real));
    frame.addEventListener('dblclick', event =>
    {
        if (!view.picture || event.target.closest('[data-geneo-export-zoom-tools]')) return;
        const box = frame.getBoundingClientRect();
        if (view.zoom == null) zoomTo(view.real, event.clientX - box.left, event.clientY - box.top);
        else { view.zoom = null; place(); }
    });
    frame.addEventListener('wheel', event =>
    {
        if (!view.picture) return;
        event.preventDefault();
        const box = frame.getBoundingClientRect();
        zoomTo(current() * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), event.clientX - box.left, event.clientY - box.top);
    }, { passive: false });
    // One pointer moves the picture, two pinch it.
    const pointers = new Map();
    let gesture = null;
    const startGesture = () =>
    {
        const [first, second] = [...pointers.values()];
        gesture = { x: view.x, y: view.y, zoom: current(), first: { ...first },
            spread: second ? Math.hypot(second.x - first.x, second.y - first.y) : 0 };
    };
    frame.addEventListener('pointerdown', event =>
    {
        if (!view.picture || event.button > 0 || event.target.closest('[data-geneo-export-zoom-tools]')) return;
        frame.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        startGesture();
    });
    frame.addEventListener('pointermove', event =>
    {
        if (!pointers.has(event.pointerId)) return;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const [first, second] = [...pointers.values()];
        if (second && gesture.spread)
        {
            const box = frame.getBoundingClientRect();
            zoomTo(gesture.zoom * Math.hypot(second.x - first.x, second.y - first.y) / gesture.spread,
                (first.x + second.x) / 2 - box.left, (first.y + second.y) / 2 - box.top);
            return;
        }
        if (view.zoom == null) view.zoom = current();
        view.x = gesture.x + first.x - gesture.first.x;
        view.y = gesture.y + first.y - gesture.first.y;
        place();
    });
    const release = event =>
    {
        if (!pointers.delete(event.pointerId)) return;
        if (pointers.size) startGesture();
    };
    frame.addEventListener('pointerup', release);
    frame.addEventListener('pointercancel', release);
    frame.addEventListener('keydown', event =>
    {
        if (!view.picture || event.target !== frame) return;
        const pan = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }[event.key];
        if (event.key === '+' || event.key === '=') step(1.5);
        else if (event.key === '-') step(1 / 1.5);
        else if (event.key === '0') { view.zoom = null; place(); }
        else if (pan && view.zoom != null)
        {
            view.x += pan[0];
            view.y += pan[1];
            place();
        }
        else return;
        event.preventDefault();
    });
    const resize = new ResizeObserver(() =>
    {
        if (!frame.isConnected) resize.disconnect();
        else place();
    });
    resize.observe(frame);
    const busy = on =>
    {
        frame.classList.toggle('is-updating', on);
        frame.setAttribute('aria-busy', String(on));
    };
    return {
        get shown() { return Boolean(view.picture); },
        busy,
        show(picture, blob, format)
        {
            const real = Number(picture.dataset.realScale) || 1;
            const zoom = format === view.format && view.zoom != null ? view.zoom / view.real * real : null;
            Object.assign(view, { picture, element: picture, real, blob, zoom, sharp: false, format });
            stage.classList.add('is-picture');
            stage.replaceChildren(picture);
            tools.hidden = false;
            frame.tabIndex = 0;
            busy(false);
            place();
        },
        clear()
        {
            Object.assign(view, { picture: null, element: null, blob: null, format: null });
            stage.classList.remove('is-picture');
            stage.style.left = stage.style.top = '';
            tools.hidden = true;
            busy(false);
            frame.removeAttribute('tabindex');
            frame.classList.remove('is-movable');
        }
    };
}

function renderGeneographPdfOptions()
{
    const field = (name, label, options) => renderGeneographExportField(label,
        renderGeneographExportSelect(name, options, geneoPdfExportOptions[name]), `data-geneo-export-pdf-field="${name}"`);
    return `<div class="geneo-export-pdf-options">
        ${field('mode', geneoText('export.pdf.page'),
            GENEO_PDF_PAGE_MODES.map(mode => [mode, geneoText(`export.pdf.modes.${mode}`)]))}
        ${field('paper', geneoText('export.pdf.paper'),
            Object.keys(GENEO_PDF_PAPERS).map(paper => [paper, geneoText(`export.pdf.papers.${paper}`)]))}
        ${field('orientation', geneoText('export.pdf.orientation'),
            GENEO_PDF_ORIENTATIONS.map(value => [value, geneoText(`export.pdf.orientations.${value}`)]))}
    </div>`;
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
        canvas.dataset.realScale = String(1 / scale);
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

// What the editable canvas file holds.
function renderGeneographBoardContents(board)
{
    const { nodes, connections } = board.diagram;
    const count = types => nodes.filter(node => types.includes(node.type)).length;
    const people = count(['person']);
    const images = count(['image']);
    const notes = count(['sticky', 'text']);
    return renderGeneographExportFacts([
        ['people', people], ['images', images], ['notes', notes],
        ['otherObjects', nodes.length - people - images - notes], ['connections', connections.length]
    ].map(([key, value]) => [geneoText(`export.contents.${key}`), i18nFormatNumber(value)]));
}

function renderGeneographExportDetails(format, output)
{
    const facts = [];
    if (output.width)
        facts.push([geneoText('export.imageSize'), `${i18nFormatNumber(output.width)} × ${i18nFormatNumber(output.height)} px`]);
    if (format === 'pdf') facts.push(...geneoPdfExportFacts(output));
    facts.push([geneoText('export.fileSize'), formatMediaBytes(output.blob.size)]);
    const notes = format === 'ggboard' ? [geneoText('export.boardFileNote')]
        : format === 'svg' ? [geneoText('export.svgNote')]
            : format === 'pdf' ? geneoPdfExportNotes(output)
                : output.scale < GENEO_PNG_REDUCED_DETAIL_SCALE ? [geneoText('export.scaledWarning')] : [];
    return renderGeneographExportFacts(facts) + notes.map(note => `<p>${escapeHtml(note)}</p>`).join('');
}

function geneoPdfExportFacts({ layout })
{
    const { mode, paper, orientation, page, columns, rows } = layout;
    const centimeters = points => i18nFormatNumber(Math.round(points / 72 * 25.4) / 10);
    const facts = [[geneoText('export.pdf.pageSize'), mode === 'canvas'
        ? geneoText('export.pdf.centimeters', { width: centimeters(page.width), height: centimeters(page.height) })
        : `${geneoText(`export.pdf.papers.${paper}`)}, ${geneoText(`export.pdf.orientations.${orientation}`).toLowerCase()}`]];
    if (mode === 'split') facts.push([geneoText('export.pdf.pages'), geneoText('export.pdf.pageGrid', {
        pages: i18nFormatNumber(columns * rows), columns: i18nFormatNumber(columns), rows: i18nFormatNumber(rows)
    })]);
    return facts;
}

function geneoPdfExportNotes({ layout, textSize, textPictures })
{
    const notes = [];
    if (layout.mode === 'canvas' && layout.scale < GENEO_PDF_POINTS_PER_PIXEL)
        notes.push(geneoText('export.pdf.scaledWarning', {
            percent: i18nFormatNumber(Math.floor(layout.scale / GENEO_PDF_POINTS_PER_PIXEL * 100))
        }));
    if (layout.mode === 'fit' && textSize < GENEO_PDF_READABLE_TEXT)
        notes.push(geneoText('export.pdf.smallTextOnPage', { size: i18nFormatNumber(Math.round(textSize * 10) / 10) }));
    if (layout.columns * layout.rows > 1) notes.push(geneoText('export.pdf.splitNote'));
    if (textPictures) notes.push(geneoText('export.pdf.pictureText'));
    return notes;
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
                <div class="modal-body geneo-export-layout">
                    <div class="geneo-export-result">
                        <div class="geneo-export-preview" data-geneo-export-preview-frame role="group" aria-label="${escapeHtml(geneoText('export.zoom.help'))}">
                            <div class="geneo-export-preview-stage" data-geneo-export-preview></div>
                            <p class="geneo-export-updating" aria-hidden="true">${escapeHtml(geneoText('export.preparing'))}</p>
                            <div class="geneo-export-zoom" data-geneo-export-zoom-tools hidden>
                                <button type="button" data-geneo-export-zoom="out" aria-label="${escapeHtml(geneoText('export.zoom.out'))}"
                                    title="${escapeHtml(geneoText('export.zoom.out'))}">${icon.zoomOut}</button>
                                <output data-geneo-export-zoom-level aria-live="polite"></output>
                                <button type="button" data-geneo-export-zoom="in" aria-label="${escapeHtml(geneoText('export.zoom.in'))}"
                                    title="${escapeHtml(geneoText('export.zoom.in'))}">${icon.zoomIn}</button>
                                <button type="button" data-geneo-export-zoom="fit" aria-label="${escapeHtml(geneoText('export.zoom.fit'))}"
                                    title="${escapeHtml(geneoText('export.zoom.fit'))}">${icon.fitView}</button>
                                <button type="button" class="geneo-export-zoom-actual" data-geneo-export-zoom="actual"
                                    title="${escapeHtml(geneoText('export.zoom.actual'))}">100%</button>
                            </div>
                        </div>
                    </div>
                    <div class="geneo-export-side">
                        ${renderGeneographExportSettings(board, initialFormat)}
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
    const pdfGroup = form.querySelector('[data-geneo-export-pdf]');
    const contentsGroup = form.querySelector('[data-geneo-export-contents]');
    const patternOption = form.querySelector('[data-geneo-export-pattern]');
    const backgroundSelect = form.querySelector('[data-geneo-export-background] select');
    const settings = form.querySelector('[data-geneo-export-settings]');
    const titleFields = form.querySelector('[data-geneo-export-title]');
    const swatches = form.querySelectorAll('[data-geneo-export-swatch]');
    const viewer = geneoExportPreviewViewer(form.querySelector('[data-geneo-export-preview-frame]'), preview);
    const title = geneoExportTitleChoice(board);
    const outputs = new Map();
    // Closing the dialog ends its document listeners and pending redraw, and lets its files go.
    const lifetime = new AbortController();
    let typing = 0;
    let exportWhenReady = '';
    modalBackdrop.onCleanup = () =>
    {
        lifetime.abort();
        clearTimeout(typing);
        outputs.clear();
        session.pdfDrawing = null;
        session.pdfPicture = null;
    };
    const session = {
        wantsPdfDrawing: key => form.isConnected && selectedFormat() === 'pdf'
            && JSON.stringify([geneoExportBackgroundPattern, geneoExportBackgroundFor('pdf'), geneoExportDecorationChoice()]) === key
    };
    const selectedFormat = () => form.querySelector('input[name="format"]:checked').value;
    const outputKey = () => [
        selectedFormat(),
        selectedFormat() !== 'ggboard' && geneoExportBackgroundPattern,
        selectedFormat() !== 'ggboard' && geneoExportBackgroundFor(selectedFormat()),
        selectedFormat() !== 'ggboard' && JSON.stringify(geneoExportDecorationChoice()),
        ...(selectedFormat() === 'pdf' ? Object.values(geneoPdfExportOptions) : [])
    ].join();
    const isShown = key => form.isConnected && outputKey() === key;
    const showMessage = html =>
    {
        viewer.clear();
        preview.innerHTML = html;
    };

    const showError = (format, { message, messageKey, expected }) =>
    {
        details.replaceChildren();
        details.classList.remove('is-updating');
        showMessage(`<div class="geneo-export-message" role="alert"><p>${escapeHtml(message)}</p>${messageKey === 'export.errors.empty' ? ''
            : `<button class="button secondary" type="button">${escapeHtml(geneoText('export.tryAgain'))}</button>`}</div>`);
        preview.querySelector('button')?.addEventListener('click', () =>
        {
            formatPicker.trigger.focus();
            showFormat();
        });
        if (!expected) trackUsageEvent('error_shown', { code: GENEO_EXPORT_FORMATS[format].errorCode });
    };
    // Controls change only with what they show: the format's own settings, and
    // the frame pictures when the paper or the frame changes.
    let controlsFormat = null;
    const drawn = { paper: null, frame: null };
    const syncControls = format =>
    {
        if (format !== controlsFormat)
        {
            controlsFormat = format;
            formatPicker.current.innerHTML = renderGeneographExportFormatCard(format);
            formatPicker.trigger.dataset.geneoExportFormat = format;
            contentsGroup.hidden = format !== 'ggboard';
            settings.hidden = format === 'ggboard';
            pdfGroup.hidden = format !== 'pdf';
            patternOption.hidden = board.diagram.canvas.backgroundPattern === 'clear';
            // A transparent choice is kept for PNG and SVG while PDF shows the canvas color it uses.
            backgroundSelect.querySelector('option[value="transparent"]').hidden = format === 'pdf';
            submit.textContent = geneoText('export.exportAs', { format: GENEO_EXPORT_FORMATS[format].tag });
        }
        backgroundSelect.value = geneoExportBackgroundFor(format);
        pdfGroup.querySelectorAll('[data-geneo-export-pdf-field="paper"], [data-geneo-export-pdf-field="orientation"]')
            .forEach(field => { field.hidden = geneoPdfExportOptions.mode === 'canvas'; });
        if (format === 'ggboard') return;
        const paper = geneoExportBackgroundPaint(board, geneoExportBackgroundFor(format));
        const paperKey = JSON.stringify(paper);
        if (paperKey === drawn.paper && geneoExportFrame === drawn.frame) return;
        if (paperKey !== drawn.paper)
            swatches.forEach(swatch => drawGeneographExportFrameSwatch(swatch, swatch.dataset.geneoExportSwatch, paper,
                `geneo-export-swatch-${swatch.dataset.geneoExportSwatch}`));
        Object.assign(drawn, { paper: paperKey, frame: geneoExportFrame });
        const [swatch, name] = framePicker.current.children;
        drawGeneographExportFrameSwatch(swatch, geneoExportFrame, paper, 'geneo-export-swatch-current');
        name.textContent = geneoText(`export.frame.kinds.${geneoExportFrame}`);
    };
    // The picture the preview shows: the file itself, or for the editable
    // canvas a picture of the canvas.
    const previewPicture = async (format, output, key) =>
    {
        const { picture } = GENEO_EXPORT_FORMATS[format];
        const source = picture ? await prepareGeneographExport(picture, () => isShown(key)) : output;
        if (!source?.ok) return null;
        const canvas = await geneoExportPreviewCanvas(source);
        return { canvas, blob: format === 'pdf' ? null : source.blob };
    };
    const showFormat = async () =>
    {
        const format = selectedFormat();
        const key = outputKey();
        syncControls(format);
        submit.disabled = true;
        if (!outputs.has(key))
        {
            // The last file's facts stay, dimmed, only while the format is the same.
            if (details.dataset.format !== format) details.replaceChildren();
            details.classList.add('is-updating');
            if (viewer.shown) viewer.busy(true);
            else showMessage(`<p class="geneo-export-message">${escapeHtml(geneoText('export.preparing'))}</p>`);
            const output = await prepareGeneographExport(() => GENEO_EXPORT_FORMATS[format].render(session, () => isShown(key)),
                () => isShown(key) && !outputs.has(key));
            if (output?.ok) outputs.set(key, output);
            else if (output && isShown(key)) showError(format, output);
        }
        const output = outputs.get(key);
        if (!output || !isShown(key)) return;
        if (format !== 'pdf' && !output.preview)
        {
            try { output.preview = await previewPicture(format, output, key); }
            catch (error) { console.error('Canvas export preview failed:', error); }
            if (!isShown(key)) return;
        }
        const picture = format === 'pdf' ? { canvas: output.preview, blob: null } : output.preview;
        if (picture?.canvas)
        {
            picture.canvas.classList.toggle('is-pages', format === 'pdf');
            picture.canvas.setAttribute('role', 'img');
            picture.canvas.setAttribute('aria-label', geneoText('export.previewLabel', { format: GENEO_EXPORT_FORMATS[format].tag }));
            viewer.show(picture.canvas, picture.blob, format);
        }
        else showMessage(`<p class="geneo-export-message">${escapeHtml(geneoText('export.previewFailed'))}</p>`);
        details.innerHTML = renderGeneographExportDetails(format, output);
        details.dataset.format = format;
        details.classList.remove('is-updating');
        submit.disabled = false;
        // Export was pressed while the picture was being redrawn for new title words.
        if (exportWhenReady === key) { exportWhenReady = ''; form.requestSubmit(); }
    };

    const formatPicker = geneoExportPicker(form.querySelector('[data-geneo-export-picker="format"]'), showFormat, lifetime.signal);
    const framePicker = geneoExportPicker(form.querySelector('[data-geneo-export-picker="frame"]'), frame =>
    {
        geneoExportFrame = frame;
        showFormat();
    }, lifetime.signal);
    framePicker.current.innerHTML = '<span class="geneo-export-frame-swatch" aria-hidden="true"></span><span class="geneo-export-frame-name"></span>';
    pdfGroup.querySelectorAll('select').forEach(select => select.addEventListener('change', () =>
    {
        geneoPdfExportOptions = { ...geneoPdfExportOptions, [select.name]: select.value };
        showFormat();
    }));
    backgroundSelect.addEventListener('change', () =>
    {
        geneoExportBackground = backgroundSelect.value;
        showFormat();
    });
    patternOption.querySelector('input').addEventListener('change', event =>
    {
        geneoExportBackgroundPattern = event.target.checked;
        showFormat();
    });
    settings.querySelector('[name="titleOn"]').addEventListener('change', event =>
    {
        title.on = event.target.checked;
        titleFields.hidden = !title.on;
        showFormat();
    });
    settings.querySelector('[name="titleAlign"]').addEventListener('change', event =>
    {
        title.align = event.target.value;
        showFormat();
    });
    // Typing redraws once the words settle.
    for (const [name, field] of [['titleText', 'text'], ['titleDescription', 'description']])
        settings.querySelector(`[name="${name}"]`).addEventListener('input', event =>
        {
            title[field] = event.target.value;
            clearTimeout(typing);
            typing = setTimeout(() => { typing = 0; showFormat(); }, 400);
        });
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        const format = selectedFormat();
        const output = outputs.get(outputKey());
        if (!output && typing && !submit.disabled)
        {
            // The title words changed since the last picture: draw it now, then export.
            clearTimeout(typing);
            typing = 0;
            exportWhenReady = outputKey();
            showFormat();
            return;
        }
        if (submit.disabled || !output) return;
        try
        {
            geneoAssertExportBoardRevision(output.revision);
        }
        catch (error)
        {
            outputs.clear();
            session.pdfDrawing = null;
            session.pdfPicture = null;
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
