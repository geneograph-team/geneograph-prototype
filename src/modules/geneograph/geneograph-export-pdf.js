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
const GENEO_PDF_LABEL_FONT = 'Inter-Regular';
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

function geneoPdfFontName(weight, italic)
{
    const value = weight === 'bold' ? 700 : Number(weight) || 400;
    const style = value >= 750 ? 'ExtraBold' : value >= 675 ? 'Bold' : value >= 500 ? 'SemiBold' : 'Regular';
    return 'Inter-' + (italic ? (style === 'Regular' ? '' : style) + 'Italic' : style);
}

// svg2pdf measures text in the page, so `faces` also registers the font there.
async function geneoPdfAddFont(doc, name, faces)
{
    const response = await fetch(`assets/export-fonts/${name}.ttf`);
    if (!response.ok) throw new Error(`PDF font ${name} is unavailable.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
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
        const name = geneoPdfFontName(read('font-weight'), italic);
        if (!fonts.has(name)) fonts.set(name, await geneoPdfAddFont(doc, name, faces));
        sizes.push(size);

        for (const decoration of read('text-decoration').split(' '))
        {
            const offset = decoration === 'underline' ? size * 0.12 : decoration === 'line-through' ? -size * 0.3 : null;
            if (offset === null) continue;
            element.after(geneoSvgElement('rect', {
                x, y: baseline + offset, width: metrics.width, height: Math.max(1, size / 15), fill: read('fill')
            }));
        }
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
    if (!fonts.has(GENEO_PDF_LABEL_FONT)) await geneoPdfAddFont(doc, GENEO_PDF_LABEL_FONT, faces);
    sizes.sort((a, b) => a - b);
    return { pictures, textSize: sizes[Math.floor(sizes.length / 2)] || 0 };
}

/* -------------------------------------------------------- formatted notes */

// Headings, lists, quotes and inline styles as real text and shapes. The SVG
// export places the same notes as pictures.
function geneoPdfProjectRichText(parent, copy, origin)
{
    const draw = (tag, attributes, content) => parent.append(geneoSvgElement(tag, attributes, content));
    const firstLine = element =>
    {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()].find(rect => rect.width && rect.height);
    };
    const marker = (item, style) =>
    {
        const line = firstLine(item);
        const size = parseFloat(style.fontSize);
        const box = item.getBoundingClientRect();
        const left = (line?.left ?? box.left) - origin.left;
        const middle = (line ? line.top + line.height / 2 : box.top + box.height / 2) - origin.top;
        if (item.parentElement.localName === 'ol')
            draw('text', {
                x: left - size * 0.28, y: middle, 'text-anchor': 'end', 'dominant-baseline': 'central', fill: style.color,
                'font-family': style.fontFamily, 'font-size': style.fontSize, 'font-weight': style.fontWeight
            }, `${[...item.parentElement.children].indexOf(item) + 1}.`);
        else draw('circle', { cx: left - size * 0.65, cy: middle + size * 0.06, r: size * 0.17, fill: style.color });
    };
    const visit = (element, decorations) =>
    {
        const style = getComputedStyle(element);
        if (style.display === 'none') return;
        if (element.namespaceURI === GENEO_SVG_NS)
        {
            const geometry = geneoSvgCopyGeometry(element);
            if (!geometry) return;
            const rect = element.getBoundingClientRect();
            for (const [name, value] of [['x', rect.left - origin.left], ['y', rect.top - origin.top], ['width', rect.width], ['height', rect.height]])
                geometry.setAttribute(name, value);
            const opacity = Number(getComputedStyle(element.parentElement).opacity);
            const group = geneoSvgElement('g', { opacity: opacity < 1 ? opacity : '' });
            group.append(geometry);
            parent.append(group);
            return;
        }
        if (element !== copy && style.backgroundColor !== 'rgba(0, 0, 0, 0)')
            for (const rect of element.getClientRects())
                draw('rect', { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height, fill: style.backgroundColor });
        if (element.localName === 'blockquote')
        {
            const rect = element.getBoundingClientRect();
            draw('rect', {
                x: rect.left - origin.left, y: rect.top - origin.top,
                width: parseFloat(style.borderLeftWidth) || 0, height: rect.height, fill: style.borderLeftColor
            });
        }
        if (element.localName === 'li') marker(element, style);
        const lines = new Set(decorations);
        style.textDecorationLine.split(' ').filter(line => line !== 'none').forEach(line => lines.add(line));
        for (const child of element.childNodes)
        {
            if (child.nodeType === 1) visit(child, lines);
            else if (child.nodeType === 3)
                geneoSvgText(parent, child, origin, { decoration: [...lines].join(' '), words: style.textAlign === 'justify' });
        }
    };
    visit(copy, new Set());
}

/* ---------------------------------------------------------------- output */

// The whole canvas as one drawing inside a document that has no pages yet.
async function createGeneographPdfDrawing()
{
    const [{ jsPDF, svg2pdf }, scene] = await Promise.all([window.loadPdfWriter(), buildGeneographExportSvg({ pdf: true })]);
    const { svg, width, height, revision, title } = scene;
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
        host.append(svg);
        document.body.append(host);
        doc.advancedAPI();
        doc.beginFormObject(0, 0, width, height, doc.unitMatrix);
        await svg2pdf(svg, doc, { x: 0, y: 0, width, height });
        doc.endFormObject('canvas');
        doc.compatAPI();
        return { doc, width, height, revision, ...text };
    }
    finally
    {
        host.remove();
        faces.forEach(face => document.fonts.delete(face));
    }
}

function writeGeneographPdf({ doc, width, height }, layout)
{
    const { page, area, margin, scale, columns, rows } = layout;
    const previousPages = doc.getNumberOfPages();
    for (let row = 0; row < rows; row++)
    {
        for (let column = 0; column < columns; column++)
        {
            doc.addPage([page.width, page.height], page.width > page.height ? 'landscape' : 'portrait');
            const left = margin + layout.offsetX - column * layout.stepX;
            const top = margin + layout.offsetY - row * layout.stepY;
            doc.saveGraphicsState();
            doc.rect(margin, margin, area.width, area.height, null);
            doc.clip();
            doc.discardPath();
            doc.advancedAPI(() => doc.doFormObject('canvas', doc.Matrix(scale, 0, 0, scale, left, top)));
            doc.restoreGraphicsState();
            if (columns * rows > 1) writeGeneographPdfAssembly(doc, layout, row, column);
        }
    }
    for (let index = 0; index < previousPages; index++) doc.deletePage(1);
    return doc.output('blob');
}

// Margin notes for putting sheets together: the sheet's place, and ticks where
// the next sheet's edge goes.
function writeGeneographPdfAssembly(doc, layout, row, column)
{
    const { page, area, margin, columns, rows } = layout;
    doc.setFont(GENEO_PDF_LABEL_FONT, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90);
    doc.text(geneoText('export.pdf.sheetLabel', {
        row: row + 1, column: column + 1, page: row * columns + column + 1, pages: columns * rows
    }), margin, page.height - margin / 2 + 3);
    doc.setDrawColor(90);
    doc.setLineWidth(0.5);
    const tick = margin / 4;
    if (column < columns - 1)
    {
        const x = margin + layout.stepX;
        doc.line(x, margin - tick, x, margin - 2);
        doc.line(x, margin + area.height + 2, x, margin + area.height + tick);
    }
    if (row < rows - 1)
    {
        const y = margin + layout.stepY;
        doc.line(margin - tick, y, margin - 2, y);
        doc.line(margin + area.width + 2, y, margin + area.width + tick, y);
    }
}

// `session` belongs to one open dialog: the drawing is made once and reused by
// every page option.
async function renderGeneographPdfExport(options, session)
{
    try
    {
        session.pdfDrawing ||= await createGeneographPdfDrawing();
        const drawing = session.pdfDrawing;
        const layout = geneoPdfLayout(options, drawing.width, drawing.height);
        if (!session.pdfPicture)
        {
            const whole = geneoPdfLayout({ mode: 'canvas' }, drawing.width, drawing.height);
            session.pdfPicture = await geneoPdfPagePicture(writeGeneographPdf(drawing, whole));
        }
        const blob = writeGeneographPdf(drawing, layout);
        geneoAssertExportBoardRevision(drawing.revision);
        return {
            ok: true, revision: drawing.revision, blob, layout,
            textSize: drawing.textSize * layout.scale, textPictures: drawing.pictures,
            preview: drawGeneographPdfSheets(session.pdfPicture, layout, drawing)
        };
    }
    catch (error)
    {
        session.pdfDrawing = null;
        session.pdfPicture = null;
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph PDF export failed:', error);
        return geneoExportFailure(error, 'export.errors.pdfFailed');
    }
}

// The PDF read back by PDF.js, so the preview shows what a reader shows.
async function geneoPdfPagePicture(blob)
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
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        return canvas;
    }
    finally
    {
        await task.destroy();
    }
}

function drawGeneographPdfSheets(picture, layout, { width, height })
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
            context.fillStyle = '#fff';
            context.fillRect(x, y, page.width, page.height);
            context.beginPath();
            context.rect(x + margin, y + margin, area.width, area.height);
            context.clip();
            context.drawImage(picture, x + margin + layout.offsetX - column * layout.stepX,
                y + margin + layout.offsetY - row * layout.stepY, width * scale, height * scale);
            context.restore();
        }
    }
    return canvas;
}
