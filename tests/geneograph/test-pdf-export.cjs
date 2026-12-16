// PDF canvas export (#866): page layouts for every paper and orientation, sheet
// overlap and cut lines, font choice, reuse of one drawing, and dialog notes.
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const source = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const ctx = vm.createContext({
    console: { ...console, error() {} },
    geneoText: (key, options) => options ? `${key} ${JSON.stringify(options)}` : key,
    i18nFormatNumber: String,
    Blob, Response, CompressionStream, setTimeout,
    GENEO_PNG_REDUCED_DETAIL_SCALE: 0.75,
    localStorage: { getItem: () => null, setItem() {} },
    treePaletteLuminance: hex => parseInt(hex.slice(1, 3), 16) / 255
});
vm.runInContext(source('geneograph-export-fonts.js'), ctx);
vm.runInContext(source('geneograph-export-pdf.js'), ctx);
vm.runInContext(source('geneograph-export-dialog.js'), ctx);
const constant = name => vm.runInContext(name, ctx);
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.01, `${message}: ${actual} ≠ ${expected}`);

// Canvas size: one page exactly as large as the canvas, up to the PDF page limit.
let layout = ctx.geneoPdfLayout({ mode: 'canvas' }, 4000, 1500);
assert.deepEqual([layout.page.width, layout.page.height, layout.columns * layout.rows], [3000, 1125, 1]);
layout = ctx.geneoPdfLayout({ mode: 'canvas' }, 40000, 10000);
near(layout.page.width, 14400, 'Oversized canvas stops at the largest page');
near(layout.page.height, 3600, 'and keeps its proportions');
assert.match(ctx.geneoPdfExportNotes({ layout, textSize: 10, textPictures: 0 })[0], /scaledWarning {"percent":"48"}/);

// Fit and Split: the whole canvas is on the printable area for every choice.
const overlap = constant('GENEO_PDF_OVERLAP');
for (const [width, height] of [[4268, 1478], [900, 3000], [16488, 8548], [200, 100]])
    for (const paper of ['a4', 'a3', 'letter'])
        for (const orientation of ['auto', 'portrait', 'landscape'])
            for (const mode of ['fit', 'split'])
            {
                const name = [width, height, paper, orientation, mode].join(' ');
                const result = ctx.geneoPdfLayout({ mode, paper, orientation }, width, height);
                const [short, long] = constant('GENEO_PDF_PAPERS')[paper];
                assert.deepEqual([result.page.width, result.page.height].sort((a, b) => a - b), [short, long], name);
                if (orientation !== 'auto') assert.equal(result.orientation, orientation, name);
                assert.equal(result.page.width > result.page.height, result.orientation === 'landscape', name);
                if (mode === 'fit') assert.equal(result.columns * result.rows, 1, name);
                else assert.ok(result.scale >= constant('GENEO_PDF_SPLIT_SCALE') - 1e-6, name + ' stays readable');
                for (const [count, step, area, offset, size] of [
                    [result.columns, result.stepX, result.area.width, result.offsetX, width],
                    [result.rows, result.stepY, result.area.height, result.offsetY, height]
                ])
                {
                    near(area - step, overlap, name + ' neighbours share a strip');
                    assert.ok(offset > -0.01 && offset + size * result.scale < (count - 1) * step + area + 0.01, name + ' is not cropped');
                }
            }
const auto = ctx.geneoPdfLayout({ mode: 'split', paper: 'a4', orientation: 'auto' }, 16488, 8548);
for (const orientation of ['portrait', 'landscape'])
{
    const fixed = ctx.geneoPdfLayout({ mode: 'split', paper: 'a4', orientation }, 16488, 8548);
    assert.ok(auto.columns * auto.rows <= fixed.columns * fixed.rows, 'Automatic uses the fewest pages');
}

// Advice appears only where it applies.
const notes = (mode, textSize, textPictures = 0) => [...ctx.geneoPdfExportNotes({
    layout: ctx.geneoPdfLayout({ mode, paper: 'a4', orientation: 'auto' }, 4268, 1478), textSize, textPictures
})].map(note => note.split(' ')[0].replace('export.pdf.', ''));
assert.deepEqual(notes('fit', 3), ['smallTextOnPage']);
assert.deepEqual(notes('fit', 9), []);
assert.deepEqual(notes('split', 9), ['splitNote']);
assert.deepEqual(notes('canvas', 12, 2), ['pictureText']);

assert.deepEqual([['450', false], ['500', false], ['650', false], ['bold', false], ['800', false], ['400', true], ['700', true]]
    .map(([weight, italic]) => ctx.geneoExportFontName(weight, italic)),
['Inter-Regular', 'Inter-Medium', 'Inter-SemiBold', 'Inter-Bold', 'Inter-ExtraBold', 'Inter-Italic', 'Inter-BoldItalic']);
for (const name of ['Regular', 'Italic', 'Medium', 'MediumItalic', 'SemiBold', 'SemiBoldItalic', 'Bold', 'BoldItalic', 'ExtraBold', 'ExtraBoldItalic'])
    assert.ok(fs.existsSync(path.join(__dirname, `../../src/assets/export-fonts/Inter-${name}.ttf`)), name);
const latin = { characterToGlyph: code => code < 0x500 ? 5 : 0 };
assert.equal(ctx.geneoPdfFontCovers(latin, 'Анна\u00a0\u200bWhite'), true);
assert.equal(ctx.geneoPdfFontCovers(latin, 'Anna 家'), false);

// Split pages are pieces of one canvas, so exactly one page carries the badge,
// and the others leave its place empty only inside their printable area (#969).
for (const [width, height] of [[4268, 1478], [900, 3000], [16488, 8548], [1200, 860]])
    for (const paper of ['a4', 'letter'])
        for (const orientation of ['portrait', 'landscape'])
        {
            const sheet = ctx.geneoPdfLayout({ mode: 'split', paper, orientation }, width, height);
            const mark = { x: width - 24 - 144, y: height - 24 - 30, width: 144, height: 30 };
            let carriers = 0;
            for (let row = 0; row < sheet.rows; row++)
                for (let column = 0; column < sheet.columns; column++)
                {
                    const left = sheet.margin + sheet.offsetX - column * sheet.stepX;
                    const top = sheet.margin + sheet.offsetY - row * sheet.stepY;
                    const hidden = ctx.geneoPdfHiddenBadge(sheet, mark, row, column, left, top);
                    const onSheet = left + (mark.x + mark.width) * sheet.scale > sheet.margin
                        && left + mark.x * sheet.scale < sheet.margin + sheet.area.width
                        && top + (mark.y + mark.height) * sheet.scale > sheet.margin
                        && top + mark.y * sheet.scale < sheet.margin + sheet.area.height;
                    if (!hidden && onSheet) carriers++;
                    if (hidden) assert.ok(hidden.x >= sheet.margin - 0.01 && hidden.y >= sheet.margin - 0.01
                        && hidden.x + hidden.width <= sheet.margin + sheet.area.width + 0.01
                        && hidden.y + hidden.height <= sheet.margin + sheet.area.height + 0.01, 'the hidden place stays on the sheet');
                }
            assert.equal(carriers, 1, [width, height, paper, orientation].join(' ') + ' prints the badge once');
        }
assert.equal(ctx.geneoPdfHiddenBadge(ctx.geneoPdfLayout({ mode: 'fit', paper: 'a4', orientation: 'auto' }, 900, 600),
    { x: 700, y: 540, width: 144, height: 30 }, 0, 0, 0, 0), null, 'A single page keeps the badge');

// One drawing serves every option: each write replaces the pages of the last one.
const { jsPDF } = require('jspdf');
const doc = new jsPDF({ unit: 'pt', format: 'a4' });
doc.addFont = () => {};
doc.advancedAPI();
doc.beginFormObject(0, 0, 4268, 1478, doc.unitMatrix);
doc.rect(0, 0, 4268, 1478, 'F');
doc.endFormObject('canvas');
doc.compatAPI();
const labels = [];
doc.setFont = () => doc;
const text = doc.text;
doc.text = (value, x, y) => { labels.push([value, x, y]); return text.call(doc, 'sheet', x, y); };
// A link over the strip that two sheets share is clickable on both, inside the printed area.
const links = [];
const addLink = doc.link;
doc.link = (...args) => { links.push([doc.getCurrentPageInfo().pageNumber, ...args]); return addLink.apply(doc, args); };
const seam = ctx.geneoPdfLayout({ mode: 'split', paper: 'a4', orientation: 'landscape' }, 4268, 1478);
const badge = { x: 4100, y: 1430, width: 144, height: 30 };
const drawing = { doc, width: 4268, height: 1478, formScale: 1, paper: '#FFFFFF', badge,
    links: [{ url: 'https://example.com/', x: (seam.stepX - seam.offsetX) / seam.scale, y: 200, width: 400, height: 20 }] };
const write = options => ctx.writeGeneographPdf(drawing, ctx.geneoPdfLayout(options, 4268, 1478));
write({ mode: 'split', paper: 'a4', orientation: 'landscape' });
assert.equal(doc.getNumberOfPages(), 6);
assert.equal(labels.length, 0, 'Split pages carry no labels');
assert.equal(links.length, 2);
for (const [, x, , width] of links)
    assert.ok(x >= seam.margin - 0.01 && x + width <= seam.margin + seam.area.width + 0.01 && width > 0, 'link stays on the sheet');
// No page numbers: they would show once the sheets are put together (#969).
// Dashed cut lines cross each sheet where it meets a neighbour, so cut sheets join edge to edge.
const cuts = (row, column) => JSON.parse(JSON.stringify(ctx.geneoPdfCutLines(seam, row, column)));
assert.deepEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 2]].map(([row, column]) => cuts(row, column).length), [2, 3, 2, 2, 2]);
assert.deepEqual(cuts(0, 0), [
    [seam.margin + seam.stepX, 0, seam.margin + seam.stepX, seam.page.height],
    [0, seam.margin + seam.stepY, seam.page.width, seam.margin + seam.stepY]
]);
assert.deepEqual(cuts(1, 2), [[seam.margin, 0, seam.margin, seam.page.height], [0, seam.margin, seam.page.width, seam.margin]]);
assert.match(doc.internal.pages[6].join('\n'), /\[3\. 3\.\] 0\. d/, 'cut lines are dashed');
write({ mode: 'fit', paper: 'a3', orientation: 'portrait' });
assert.equal(doc.getNumberOfPages(), 1);
assert.equal(ctx.geneoPdfCutLines(ctx.geneoPdfLayout({ mode: 'fit', paper: 'a3', orientation: 'portrait' }, 4268, 1478), 0, 0).length, 0,
    'A single page has no cut line');
const output = doc.output();
assert.equal((output.match(/\/URI \(https:\/\/example\.com\/\)/g) || []).length, 1, 'One page, one link');
assert.match(output, /^%PDF-/);
assert.equal((output.match(/\/Subtype \/Form/g) || []).length, 1, 'The canvas is stored once');

// A canvas larger than the largest page is drawn smaller into the shared drawing
// and scaled back on the page, so nothing is clipped (#943).
{
    const big = new jsPDF({ unit: 'pt', format: 'a4', compress: false });
    const warnings = [];
    const warn = console.warn;
    console.warn = message => warnings.push(message);
    const formScale = 14400 / 20000;
    big.advancedAPI();
    big.beginFormObject(0, 0, 20000 * formScale, 5000 * formScale, big.unitMatrix);
    big.rect(0, 0, 20000 * formScale, 5000 * formScale, 'F');
    big.endFormObject('canvas');
    big.compatAPI();
    const bigLayout = ctx.geneoPdfLayout({ mode: 'canvas' }, 20000, 5000);
    ctx.writeGeneographPdf({ doc: big, links: [], badge, formScale, paper: '#FFFFFF' }, bigLayout);
    console.warn = warn;
    assert.deepEqual(warnings, [], 'no page or drawing exceeds the PDF limit');
    const pdf = big.output();
    assert.match(pdf, /\/BBox \[0\. 0\. 14400\. 3600\.\]/, 'the drawing keeps the whole canvas');
    assert.match(pdf, /1\. 0\. 0\. 1\. 0\. 0\. cm\n\/Xo1 Do/, 'and the page draws it back at full size');
}

// The paper color covers every whole sheet, and cut lines stay visible on it (#945).
{
    const dark = new jsPDF({ unit: 'pt', format: 'a4', compress: false });
    dark.addFont = () => {};
    dark.setFont = () => dark;
    dark.advancedAPI();
    dark.beginFormObject(0, 0, 4268, 1478, dark.unitMatrix);
    dark.endFormObject('canvas');
    dark.compatAPI();
    const layout = ctx.geneoPdfLayout({ mode: 'split', paper: 'a4', orientation: 'landscape' }, 4268, 1478);
    ctx.writeGeneographPdf({ doc: dark, links: [], badge, formScale: 1, paper: '#101817' }, layout);
    const pages = dark.output().split('/Type /Page\n').slice(1);
    assert.equal(pages.length, 6);
    const content = dark.internal.pages.slice(1).map(page => page.join('\n'));
    for (const page of content)
    {
        assert.match(page, /0\.06 0\.09 0\.09 rg\n0\. 595\.\d+ 841\.\d+ -595\.\d+ re\nf\n[^]*\/Xo1 Do/, 'the sheet is painted before the canvas');
        assert.match(page, /0\.69 G/, 'cut lines are light on dark paper');
    }
}

(async () =>
{
    // An SVG carries only the letters it uses, with the parts that accented letters are made of.
    const { inflateSync } = require('node:zlib');
    const inter = fs.readFileSync(path.join(__dirname, '../../src/assets/export-fonts/Inter-Regular.ttf'));
    const font = new Uint8Array(inter);
    const woff = Buffer.from(await ctx.geneoExportFontSubset(font, new Set('Aéж家')));
    assert.equal(woff.toString('latin1', 0, 4), 'wOFF');
    assert.equal(woff.readUInt32BE(8), woff.length);
    assert.ok(woff.length < inter.length / 5, 'The embedded font is much smaller than the file');
    const tables = new Map();
    for (let record = 44; record < 44 + woff.readUInt16BE(12) * 20; record += 20)
    {
        const [offset, packed, size] = [4, 8, 12].map(field => woff.readUInt32BE(record + field));
        const data = woff.subarray(offset, offset + packed);
        tables.set(woff.toString('latin1', record, record + 4), packed < size ? inflateSync(data) : data);
    }
    const original = ctx.geneoFontTables(font);
    const cmap = original.get('cmap');
    const mapped = ctx.geneoFontCharacters(new DataView(cmap.buffer, cmap.byteOffset, cmap.length), new Set('Aéж家'));
    assert.deepEqual([...mapped].map(([code]) => code), [...'Aéж'].map(letter => letter.codePointAt(0)), 'Letters outside Inter are left to the reader');
    const loca = tables.get('loca');
    const outline = glyph => tables.get('glyf').subarray(loca.readUInt32BE(glyph * 4), loca.readUInt32BE(glyph * 4 + 4));
    const glyphA = mapped[0][1];
    const start = new DataView(original.get('loca').buffer, original.get('loca').byteOffset).getUint32(glyphA * 4);
    assert.deepEqual([...outline(glyphA)], [...original.get('glyf').subarray(start, start + outline(glyphA).length)]);
    const accented = outline(mapped[1][1]);
    assert.ok(accented.readInt16BE(0) < 0 && outline(accented.readUInt16BE(12)).length > 0, 'é keeps its e');

    // A failed or outdated drawing is dropped, so Try again starts over.
    ctx.geneoExportFailure = (error, key) => ({ ok: false, messageKey: error.kind === 'changed' ? 'changed' : key });
    ctx.geneoAssertExportBoardRevision = () => { throw Object.assign(new Error('changed'), { kind: 'changed' }); };
    ctx.geneoPdfPagePicture = async () => ({});
    const session = { pdfDrawing: { ...drawing, textSize: 16, pictures: 0, revision: {} }, pdfPicture: null };
    const result = await ctx.renderGeneographPdfExport({ mode: 'canvas' }, session);
    assert.deepEqual([result.ok, result.messageKey, session.pdfDrawing, session.pdfPicture], [false, 'changed', null, null]);
    ctx.geneoAssertExportBoardRevision = () => {};
    const made = [];
    ctx.createGeneographPdfDrawing = async (pattern, background) =>
    {
        made.push([pattern, background]);
        return { ...drawing, textSize: 16, pictures: 0, revision: {}, pattern, background };
    };
    ctx.drawGeneographPdfSheets = () => ({});
    for (const options of [{ pattern: false }, { pattern: true }, { pattern: true, mode: 'fit' }, { pattern: true, background: 'white' }])
        assert.equal((await ctx.renderGeneographPdfExport({ mode: 'canvas', paper: 'a4', orientation: 'auto', background: 'canvas', ...options }, session)).ok, true);
    assert.deepEqual(made, [[false, 'canvas'], [true, 'canvas'], [true, 'white']], 'A drawing is reused only for the same pattern and background');

    // Work that is no longer wanted stops between steps (#943): changing a page
    // option keeps the drawing, closing the dialog or leaving PDF drops the pages.
    let pictures = 0;
    ctx.geneoPdfPagePicture = async () => { pictures++; return {}; };
    const stale = { pdfDrawing: null, pdfPicture: null };
    let wanted = true;
    ctx.createGeneographPdfDrawing = async (pattern, background, drawingWanted) =>
    {
        made.push(pattern);
        wanted = false;
        assert.equal(drawingWanted(), true, 'the drawing outlives a page option change');
        return { ...drawing, textSize: 16, pictures: 0, revision: {}, pattern };
    };
    stale.wantsPdfDrawing = () => true;
    assert.equal(await ctx.renderGeneographPdfExport({ mode: 'fit', paper: 'a4', orientation: 'auto', pattern: false }, stale, () => wanted), null);
    assert.ok(stale.pdfDrawing && stale.pdfPicture, 'the drawing and its picture are kept for the next option');
    const result2 = await ctx.renderGeneographPdfExport({ mode: 'split', paper: 'a4', orientation: 'auto', pattern: false }, stale, () => true);
    assert.equal(result2.ok, true);
    assert.deepEqual([made.length, pictures], [4, 1], 'nothing is drawn twice');
    const closed = { pdfDrawing: null, pdfPicture: null, wantsPdfDrawing: () => false };
    ctx.createGeneographPdfDrawing = async () => { throw Object.assign(new Error('gone'), { kind: 'cancelled' }); };
    assert.equal(await ctx.renderGeneographPdfExport({ mode: 'canvas', pattern: false }, closed, () => false), null, 'a closed dialog gets no result and no error');
    assert.equal(closed.pdfDrawing, null);
    session.pdfDrawing = null;
    ctx.createGeneographPdfDrawing = async () => { throw new Error('offline'); };
    assert.equal((await ctx.renderGeneographPdfExport({ mode: 'canvas' }, session)).messageKey, 'export.errors.pdfFailed');
    console.log('PDF export layout, sheets, fonts, notes and reuse checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
