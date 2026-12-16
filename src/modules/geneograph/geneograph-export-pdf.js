// PDF canvas export (#866). The SVG export's scene is drawn once into a
// reusable PDF drawing, and each page layout places that drawing on its pages.
const GENEO_PDF_PAPERS = Object.freeze({ a4: [595.28, 841.89], a3: [841.89, 1190.55], letter: [612, 792] });
const GENEO_PDF_PAGE_MODES = Object.freeze(['canvas', 'fit', 'split']);
const GENEO_PDF_ORIENTATIONS = Object.freeze(['auto', 'portrait', 'landscape']);
const GENEO_PDF_POINTS_PER_PIXEL = 0.75;
const GENEO_PDF_SPLIT_SCALE = 0.5;
const GENEO_PDF_MARGIN = 28.35;
const GENEO_PDF_OVERLAP = 28.35;
// PDF readers support pages up to 200 inches.
const GENEO_PDF_MAX_SIDE = 14400;
// Printed text below this size, in points, is not comfortably readable.
const GENEO_PDF_READABLE_TEXT = 5;
const GENEO_PDF_IGNORED_CHARACTERS = /[\s\u00ad\u200b-\u200f\u2060\ufe0f]/;

/* ------------------------------------------------------------ page layout */

// Where the drawing goes: page size in points, points per canvas pixel, and how
// far each column and row moves on. Every page shares the same printable area.
function geneoPdfLayout({ mode, paper, orientation }, width, height)
{
    if (mode === 'canvas')
    {
        const scale = Math.min(GENEO_PDF_POINTS_PER_PIXEL, GENEO_PDF_MAX_SIDE / Math.max(width, height));
        const area = { width: width * scale, height: height * scale };
        return { mode, scale, columns: 1, rows: 1, page: area, area, margin: 0, offsetX: 0, offsetY: 0, stepX: 0, stepY: 0 };
    }
    const candidates = ['portrait', 'landscape']
        .filter(value => orientation === 'auto' || orientation === value)
        .map(value => geneoPdfPaperLayout(mode, paper, value, width, height));
    return candidates.sort((a, b) => a.columns * a.rows - b.columns * b.rows || b.scale - a.scale)[0];
}

function geneoPdfPaperLayout(mode, paper, orientation, width, height)
{
    const [short, long] = GENEO_PDF_PAPERS[paper];
    const page = orientation === 'portrait' ? { width: short, height: long } : { width: long, height: short };
    const margin = GENEO_PDF_MARGIN;
    const area = { width: page.width - margin * 2, height: page.height - margin * 2 };
    const stepX = area.width - GENEO_PDF_OVERLAP;
    const stepY = area.height - GENEO_PDF_OVERLAP;
    const count = (size, step) => Math.max(1, Math.ceil((size - GENEO_PDF_OVERLAP) / step - 1e-6));
    const columns = mode === 'split' ? count(width * GENEO_PDF_SPLIT_SCALE, stepX) : 1;
    const rows = mode === 'split' ? count(height * GENEO_PDF_SPLIT_SCALE, stepY) : 1;
    // The largest scale that still fits these pages, so sheets are filled evenly.
    const total = { width: columns * stepX + GENEO_PDF_OVERLAP, height: rows * stepY + GENEO_PDF_OVERLAP };
    const scale = Math.min(GENEO_PDF_POINTS_PER_PIXEL, total.width / width, total.height / height);
    return {
        mode, paper, orientation, scale, columns, rows, page, area, margin, stepX, stepY,
        offsetX: (total.width - width * scale) / 2, offsetY: (total.height - height * scale) / 2
    };
}

/* ------------------------------------------------------ text and colours */

// svg2pdf measures text in the page, so `faces` also registers the font there.
async function geneoPdfAddFont(doc, name, faces)
{
    const bytes = await loadGeneographExportFont(name);
    const face = await new FontFace(name, bytes).load();
    document.fonts.add(face);
    faces.push(face);
    let binary = '';
    for (let index = 0; index < bytes.length; index += 32768)
        binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
    doc.addFileToVFS(name + '.ttf', binary);
    doc.addFont(name + '.ttf', name, 'normal');
    doc.setFont(name, 'normal');
    return doc.getFont().metadata;
}

function geneoPdfFontCovers(font, value)
{
    return [...value].every(character => GENEO_PDF_IGNORED_CHARACTERS.test(character)
        || font.characterToGlyph(character.codePointAt(0)) > 0);
}

// Browsers report mixed colours as color(srgb …), which PDF conversion cannot read.
function geneoPdfColorReader()
{
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const known = new Map();
    return value =>
    {
        if (!known.has(value))
        {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = value;
            context.fillRect(0, 0, 1, 1);
            const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
            known.set(value, { color: `rgb(${red}, ${green}, ${blue})`, opacity: alpha / 255 });
        }
        return known.get(value);
    };
}

function geneoPdfNormalizeColors(svg)
{
    const read = geneoPdfColorReader();
    for (const element of [svg, ...svg.querySelectorAll('*')])
    {
        for (const name of ['fill', 'stroke'])
        {
            const value = element.getAttribute(name);
            if (!value || !/^(?:rgba|color|oklab|oklch|hsla?)\(/i.test(value)) continue;
            const { color, opacity } = read(value);
            element.setAttribute(name, opacity ? color : 'none');
            if (opacity && opacity < 1)
                element.setAttribute(name + '-opacity', opacity * Number(element.getAttribute(name + '-opacity') ?? 1));
        }
    }
}

// Text the PDF font cannot show is drawn by the browser and placed as a picture.
function geneoPdfTextPicture(value, { font, fill, x, baseline, metrics, letterSpacing })
{
    const ratio = 4;
    const padding = metrics.fontBoundingBoxDescent;
    const width = metrics.width + padding * 2;
    const height = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * ratio);
    canvas.height = Math.ceil(height * ratio);
    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);
    context.font = font;
    context.letterSpacing = letterSpacing;
    context.fillStyle = fill;
    context.fillText(value, padding, metrics.fontBoundingBoxAscent);
    return geneoSvgElement('image', {
        x: x - padding, y: baseline - metrics.fontBoundingBoxAscent, width, height, href: canvas.toDataURL()
    });
}

// Keeps every line's on-screen start, baseline and width in the embedded font.
async function geneoPdfPrepareText(svg, doc, faces)
{
    const texts = [...svg.querySelectorAll('text')];
    const fonts = new Map();
    const context = document.createElement('canvas').getContext('2d');
    const sizes = [];
    let pictures = 0;
    for (const element of texts)
    {
        const read = name => element.getAttribute(name) || '';
        const line = element.textContent.replace(/\s+/g, ' ').trimEnd();
        const value = line.trimStart();
        if (!value)
        {
            element.remove();
            continue;
        }
        const size = parseFloat(read('font-size')) || 16;
        const italic = read('font-style') === 'italic';
        const letterSpacing = /px$/.test(read('letter-spacing')) ? read('letter-spacing') : '0px';
        const font = `${italic ? 'italic ' : ''}${read('font-weight') || 400} ${size}px ${read('font-family') || 'sans-serif'}`;
        context.font = font;
        context.letterSpacing = letterSpacing;
        const metrics = context.measureText(value);
        const anchor = read('text-anchor');
        const indent = context.measureText(line).width - metrics.width;
        const x = Number(read('x')) + indent
            - (anchor === 'middle' ? metrics.width / 2 : anchor === 'end' ? metrics.width : 0);
        const baseline = Number(read('y')) + (read('dominant-baseline') === 'central'
            ? (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
            : read('dominant-baseline') === 'hanging' ? metrics.fontBoundingBoxAscent * 0.8 : 0);
        const name = geneoExportFontName(read('font-weight'), italic);
        if (!fonts.has(name)) fonts.set(name, await geneoPdfAddFont(doc, name, faces));
        sizes.push(size);

        for (const { offset, height } of geneoTextDecorations(read('text-decoration'), size))
            element.after(geneoSvgElement('rect', {
                x, y: baseline + offset, width: metrics.width, height, fill: read('fill')
            }));
        if (!geneoPdfFontCovers(fonts.get(name), value))
        {
            const picture = geneoPdfTextPicture(value,
                { font, fill: read('fill'), x, baseline, metrics, letterSpacing });
            if (read('clip-path')) picture.setAttribute('clip-path', read('clip-path'));
            element.replaceWith(picture);
            pictures++;
            continue;
        }
        for (const attribute of ['text-anchor', 'dominant-baseline', 'letter-spacing', 'font-style', 'font-weight', 'text-decoration', 'xml:space'])
            element.removeAttribute(attribute);
        element.textContent = value;
        element.setAttribute('x', x);
        element.setAttribute('y', baseline);
        element.setAttribute('font-family', name);
        element.setAttribute('font-size', size);
        if (value.length > 1) element.setAttribute('textLength', metrics.width);
    }
    sizes.sort((a, b) => a - b);
    return { pictures, textSize: sizes[Math.floor(sizes.length / 2)] || 0 };
}

/* ---------------------------------------------------------------- output */

// Lets the page paint and answer input between long steps, and stops work that
// is no longer wanted because the dialog closed or another format was chosen.
async function geneoPdfContinue(isWanted)
{
    await new Promise(resolve => setTimeout(resolve, 0));
    if (!isWanted()) throw Object.assign(new Error('Export no longer wanted.'), { kind: 'cancelled' });
}

// The whole canvas as one drawing inside a document that has no pages yet.
// A PDF object cannot be larger than a page, so a canvas larger than the
// largest page is drawn smaller (`formScale`) and stays a vector drawing.
// `background` is canvas or white: PDF pages are never transparent.
async function createGeneographPdfDrawing(pattern, background, isWanted = () => true)
{
    const [{ jsPDF, svg2pdf }, scene] = await Promise.all([window.loadPdfWriter(), buildGeneographExportSvg({ pdf: true, pattern, background })]);
    await geneoPdfContinue(isWanted);
    const { svg, width, height, revision, title, links, badge } = scene;
    const formScale = Math.min(1, GENEO_PDF_MAX_SIDE / Math.max(width, height));
    const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true });
    doc.setProperties({ title, creator: 'GeneoGraph' });
    doc.setLanguage(state.language === 'ru' ? 'ru-RU' : 'en-US');
    geneoPdfNormalizeColors(svg);
    const faces = [];
    const host = document.createElement('div');
    host.className = 'geneo-export-host';
    host.setAttribute('aria-hidden', 'true');
    try
    {
        const text = await geneoPdfPrepareText(svg, doc, faces);
        await geneoPdfContinue(isWanted);
        host.append(svg);
        document.body.append(host);
        doc.advancedAPI();
        doc.beginFormObject(0, 0, width * formScale, height * formScale, doc.unitMatrix);
        await svg2pdf(svg, doc, { x: 0, y: 0, width: width * formScale, height: height * formScale });
        doc.endFormObject('canvas');
        doc.compatAPI();
        const paper = normalizeGeneoHexColor(geneoExportBackgroundPaint(selectedGeneographBoard(), background).color, '#FFFFFF');
        return { doc, width, height, formScale, revision, links, badge, pattern, background, paper, ...text };
    }
    finally
    {
        host.remove();
        faces.forEach(face => document.fonts.delete(face));
    }
}

// The paper color covers each whole sheet, margins included.
// Split pages are pieces of one canvas, so only one carries the badge (#969):
// the last page that holds its middle. The others leave its place empty, cut
// to their printable area so nothing shows in the margin. Page coordinates.
function geneoPdfHiddenBadge(layout, badge, row, column, left, top)
{
    const { scale, margin, area } = layout;
    const middle = { x: layout.offsetX + (badge.x + badge.width / 2) * scale, y: layout.offsetY + (badge.y + badge.height / 2) * scale };
    let ownerColumn = layout.columns - 1, ownerRow = layout.rows - 1;
    while (ownerColumn > 0 && ownerColumn * layout.stepX > middle.x) ownerColumn--;
    while (ownerRow > 0 && ownerRow * layout.stepY > middle.y) ownerRow--;
    if (row === ownerRow && column === ownerColumn) return null;
    const x = Math.max(margin, left + badge.x * scale), y = Math.max(margin, top + badge.y * scale);
    const width = Math.min(margin + area.width, left + (badge.x + badge.width) * scale) - x;
    const height = Math.min(margin + area.height, top + (badge.y + badge.height) * scale) - y;
    return width > 0 && height > 0 ? { x, y, width, height } : null;
}

function writeGeneographPdf({ doc, links, badge, formScale, paper }, layout)
{
    const { page, area, margin, scale, columns, rows } = layout;
    const previousPages = doc.getNumberOfPages();
    for (let row = 0; row < rows; row++)
    {
        for (let column = 0; column < columns; column++)
        {
            doc.addPage([page.width, page.height], page.width > page.height ? 'landscape' : 'portrait');
            doc.setFillColor(paper);
            doc.rect(0, 0, page.width, page.height, 'F');
            const left = margin + layout.offsetX - column * layout.stepX;
            const top = margin + layout.offsetY - row * layout.stepY;
            doc.saveGraphicsState();
            doc.rect(margin, margin, area.width, area.height, null);
            const hidden = geneoPdfHiddenBadge(layout, badge, row, column, left, top);
            if (hidden) doc.rect(hidden.x, hidden.y, hidden.width, hidden.height, null);
            if (hidden) doc.clipEvenOdd();
            else doc.clip();
            doc.discardPath();
            doc.advancedAPI(() => doc.doFormObject('canvas', doc.Matrix(scale / formScale, 0, 0, scale / formScale, left, top)));
            doc.restoreGraphicsState();
            // Links belong to pages, not to the shared drawing, so each page marks the parts it shows.
            for (const link of links)
            {
                const x = Math.max(margin, left + link.x * scale), y = Math.max(margin, top + link.y * scale);
                const linkWidth = Math.min(margin + area.width, left + (link.x + link.width) * scale) - x;
                const linkHeight = Math.min(margin + area.height, top + (link.y + link.height) * scale) - y;
                if (linkWidth > 0 && linkHeight > 0) doc.link(x, y, linkWidth, linkHeight, { url: link.url });
            }
            writeGeneographPdfCutLines(doc, layout, row, column, paper);
        }
    }
    for (let index = 0; index < previousPages; index++) doc.deletePage(1);
    return doc.output('blob');
}

// Split pages carry no page numbers, which would show once the sheets are put
// together. A dashed line runs across the whole sheet wherever it meets a
// neighbour: through the strip it repeats, and along the edge of its printed
// area. Cut along them and the pieces join edge to edge. Page coordinates.
function geneoPdfCutLines(layout, row, column)
{
    const { page, margin, columns, rows } = layout;
    const lines = [];
    if (column > 0) lines.push([margin, 0, margin, page.height]);
    if (column < columns - 1) lines.push([margin + layout.stepX, 0, margin + layout.stepX, page.height]);
    if (row > 0) lines.push([0, margin, page.width, margin]);
    if (row < rows - 1) lines.push([0, margin + layout.stepY, page.width, margin + layout.stepY]);
    return lines;
}

const GENEO_PDF_CUT_DASH = Object.freeze([3, 3]);

function writeGeneographPdfCutLines(doc, layout, row, column, paper)
{
    const lines = geneoPdfCutLines(layout, row, column);
    if (!lines.length) return;
    doc.setDrawColor(geneoPdfMarginInk(paper));
    doc.setLineWidth(0.5);
    doc.setLineDashPattern(GENEO_PDF_CUT_DASH, 0);
    for (const [x1, y1, x2, y2] of lines) doc.line(x1, y1, x2, y2);
    doc.setLineDashPattern([], 0);
}

// Cut lines stay visible but quiet on light and dark paper.
function geneoPdfMarginInk(paper)
{
    return treePaletteLuminance(paper) > 0.179 ? 90 : 175;
}

// `session` belongs to one open dialog: the drawing and its picture are made
// once and reused by every page option. Work stops between steps once it is no
// longer wanted, and then resolves to null: the pages when `isWanted` turns
// false, the drawing only when `session.wantsPdfDrawing(pattern)` does, so
// changing a page option does not start it over.
async function renderGeneographPdfExport(options, session, isWanted = () => true)
{
    const { pattern, background } = options;
    const drawingWanted = () => session.wantsPdfDrawing ? session.wantsPdfDrawing(pattern, background) : isWanted();
    try
    {
        if (session.pdfDrawing?.pattern !== pattern || session.pdfDrawing?.background !== background)
            session.pdfDrawing = session.pdfPicture = null;
        session.pdfDrawing ||= await createGeneographPdfDrawing(pattern, background, drawingWanted);
        const drawing = session.pdfDrawing;
        const layout = geneoPdfLayout(options, drawing.width, drawing.height);
        let whole = null;
        if (!session.pdfPicture)
        {
            await geneoPdfContinue(drawingWanted);
            whole = writeGeneographPdf(drawing, geneoPdfLayout({ mode: 'canvas' }, drawing.width, drawing.height));
            session.pdfPicture = await geneoPdfPagePicture(whole, drawingWanted);
        }
        await geneoPdfContinue(isWanted);
        const blob = whole && layout.mode === 'canvas' ? whole : writeGeneographPdf(drawing, layout);
        geneoAssertExportBoardRevision(drawing.revision);
        return {
            ok: true, revision: drawing.revision, blob, layout,
            textSize: drawing.textSize * layout.scale, textPictures: drawing.pictures,
            preview: drawGeneographPdfSheets(session.pdfPicture, layout, drawing)
        };
    }
    catch (error)
    {
        if (error.kind === 'cancelled') return null;
        session.pdfDrawing = null;
        session.pdfPicture = null;
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph PDF export failed:', error);
        return geneoExportFailure(error, 'export.errors.pdfFailed');
    }
}

// The PDF read back by PDF.js, so the preview shows what a reader shows. PDF.js
// draws a little each frame, and stops once the picture is no longer wanted.
async function geneoPdfPagePicture(blob, isWanted = () => true)
{
    const pdfjs = await import(archivePdfModuleUrl());
    pdfjs.GlobalWorkerOptions.workerSrc = archivePdfWorkerUrl();
    const task = pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false });
    try
    {
        const page = await (await task.promise).getPage(1);
        const size = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: GENEO_EXPORT_PREVIEW_MAX_SIDE / Math.max(size.width, size.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const render = page.render({ canvasContext: canvas.getContext('2d'), viewport });
        render.onContinue = proceed => isWanted() ? proceed() : render.cancel();
        try { await render.promise; }
        catch (error)
        {
            if (error?.name === 'RenderingCancelledException') error.kind = 'cancelled';
            throw error;
        }
        return canvas;
    }
    finally
    {
        await task.destroy();
    }
}

function drawGeneographPdfSheets(picture, layout, { width, height, paper, badge })
{
    const { page, area, margin, scale, columns, rows } = layout;
    const gap = columns * rows > 1 ? Math.max(page.width, page.height) * 0.05 : 0;
    const total = { width: columns * (page.width + gap) - gap, height: rows * (page.height + gap) - gap };
    const ratio = GENEO_EXPORT_PREVIEW_MAX_SIDE / Math.max(total.width, total.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(total.width * ratio));
    canvas.height = Math.max(1, Math.round(total.height * ratio));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.scale(ratio, ratio);
    for (let row = 0; row < rows; row++)
    {
        for (let column = 0; column < columns; column++)
        {
            const x = column * (page.width + gap);
            const y = row * (page.height + gap);
            context.save();
            context.fillStyle = paper;
            context.fillRect(x, y, page.width, page.height);
            const left = margin + layout.offsetX - column * layout.stepX;
            const top = margin + layout.offsetY - row * layout.stepY;
            const hidden = geneoPdfHiddenBadge(layout, badge, row, column, left, top);
            context.beginPath();
            context.rect(x + margin, y + margin, area.width, area.height);
            if (hidden) context.rect(x + hidden.x, y + hidden.y, hidden.width, hidden.height);
            context.clip(hidden ? 'evenodd' : 'nonzero');
            context.drawImage(picture, x + left, y + top, width * scale, height * scale);
            context.restore();
            const lines = geneoPdfCutLines(layout, row, column);
            if (!lines.length) continue;
            const ink = geneoPdfMarginInk(paper);
            context.save();
            context.strokeStyle = `rgb(${ink} ${ink} ${ink})`;
            context.lineWidth = Math.max(0.5, 1 / ratio);
            context.setLineDash(GENEO_PDF_CUT_DASH.map(length => Math.max(length, 2 / ratio)));
            context.beginPath();
            for (const [x1, y1, x2, y2] of lines)
            {
                context.moveTo(x + x1, y + y1);
                context.lineTo(x + x2, y + y2);
            }
            context.stroke();
            context.restore();
        }
    }
    return canvas;
}
