// The canvas font for PNG, SVG and PDF exports (#866). The page keeps the reader's own font,
// so these Inter files are registered under a name that only exports use.
const GENEO_EXPORT_FONT = 'Geneograph Export';
const GENEO_EXPORT_FONT_STACK = `"${GENEO_EXPORT_FONT}", system-ui, sans-serif`;
// File name, and the first text weight it stands for.
const GENEO_EXPORT_FONT_STYLES = Object.freeze([
    ['Regular', 1], ['Medium', 475], ['SemiBold', 550], ['Bold', 675], ['ExtraBold', 750]
]);

function geneoExportFontName(weight, italic)
{
    const value = weight === 'bold' ? 700 : Number(weight) || 400;
    const [style] = GENEO_EXPORT_FONT_STYLES.findLast(([, from]) => value >= from);
    return 'Inter-' + (italic ? (style === 'Regular' ? '' : style) + 'Italic' : style);
}

function geneoExportFontDescriptors(name)
{
    const italic = name.endsWith('Italic');
    const index = GENEO_EXPORT_FONT_STYLES.findIndex(([, from]) => geneoExportFontName(from, italic) === name);
    const next = GENEO_EXPORT_FONT_STYLES[index + 1]?.[1] ?? 1001;
    return { weight: `${GENEO_EXPORT_FONT_STYLES[index][1]} ${next - 1}`, style: italic ? 'italic' : 'normal' };
}

const geneoExportFontFiles = new Map();

// Each file is fetched once and kept for the next export.
function loadGeneographExportFont(name)
{
    if (!geneoExportFontFiles.has(name))
    {
        const file = (async () =>
        {
            const response = await fetch(`assets/export-fonts/${name}.ttf`);
            if (!response.ok) throw new Error(`Export font ${name} is unavailable.`);
            const bytes = new Uint8Array(await response.arrayBuffer());
            const face = new FontFace(GENEO_EXPORT_FONT, bytes, geneoExportFontDescriptors(name));
            document.fonts.add(await face.load());
            return bytes;
        })();
        geneoExportFontFiles.set(name, file);
        file.catch(() => geneoExportFontFiles.delete(name));
    }
    return geneoExportFontFiles.get(name);
}

// Cards use the upright styles and are measured before they are laid out.
async function loadGeneographCardFonts()
{
    await Promise.all(GENEO_EXPORT_FONT_STYLES.map(([, from]) => loadGeneographExportFont(geneoExportFontName(from, false))));
}

// The font files and characters used by the text inside a laid-out element.
function geneoExportFontUse(root)
{
    const use = new Map();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode())
    {
        const value = walker.currentNode.textContent;
        if (!value.trim()) continue;
        const style = getComputedStyle(walker.currentNode.parentElement);
        geneoAddExportFontUse(use, geneoExportFontName(style.fontWeight, style.fontStyle === 'italic'), value);
    }
    return use;
}

// Loads the fonts of a laid-out element, which then takes its final size.
async function loadGeneographElementFonts(root)
{
    const use = geneoExportFontUse(root);
    await Promise.all([...use.keys()].map(loadGeneographExportFont));
    return use;
}

function geneoAddExportFontUse(use, name, text)
{
    if (!use.has(name)) use.set(name, new Set());
    for (const character of text) use.get(name).add(character);
}

// Style rules that carry the used characters of each font inside an exported file.
async function geneoExportFontCss(use, family)
{
    const rules = await Promise.all([...use].map(async ([name, characters]) =>
    {
        const file = await geneoExportFontSubset(await loadGeneographExportFont(name), characters);
        const { weight, style } = geneoExportFontDescriptors(name);
        return `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};`
            + `src:url(${await geneoPngBlobDataUrl(new Blob([file], { type: 'font/woff' }), name)}) format("woff")}`;
    }));
    return rules.join('');
}

/* ------------------------------------------------------------- font files */

// A WOFF file with the outlines of only these characters. Glyph numbers stay the same,
// so the font's spacing tables still apply.
async function geneoExportFontSubset(bytes, characters)
{
    const tables = geneoFontTables(bytes);
    const view = tag => new DataView(tables.get(tag).buffer, tables.get(tag).byteOffset, tables.get(tag).byteLength);
    const longOffsets = view('head').getInt16(50) === 1;
    const offsets = view('loca');
    const glyphCount = view('maxp').getUint16(4);
    const offset = glyph => longOffsets ? offsets.getUint32(glyph * 4) : offsets.getUint16(glyph * 2) * 2;

    const mapping = geneoFontCharacters(view('cmap'), characters);
    const glyphs = new Set([0, ...mapping.map(([, glyph]) => glyph)]);
    const outlines = view('glyf');
    for (const glyph of glyphs)
    {
        // Accented letters are built from other glyphs, which are then needed too.
        const start = offset(glyph);
        if (offset(glyph + 1) === start || outlines.getInt16(start) >= 0) continue;
        let position = start + 10;
        let flags;
        do
        {
            flags = outlines.getUint16(position);
            glyphs.add(outlines.getUint16(position + 2));
            position += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0);
        } while (flags & 32);
    }

    const kept = [...glyphs].sort((a, b) => a - b);
    const glyf = new Uint8Array(kept.reduce((size, glyph) => size + offset(glyph + 1) - offset(glyph), 0));
    const loca = new DataView(new ArrayBuffer((glyphCount + 1) * 4));
    let written = 0;
    for (let glyph = 0; glyph < glyphCount; glyph++)
    {
        loca.setUint32(glyph * 4, written);
        if (!glyphs.has(glyph)) continue;
        glyf.set(tables.get('glyf').subarray(offset(glyph), offset(glyph + 1)), written);
        written += offset(glyph + 1) - offset(glyph);
    }
    loca.setUint32(glyphCount * 4, written);

    const head = tables.get('head').slice();
    new DataView(head.buffer).setInt16(50, 1);
    const post = tables.get('post').slice(0, 32);
    new DataView(post.buffer).setUint32(0, 0x00030000);
    return geneoFontWoff(new Map([
        ...['GDEF', 'GPOS', 'OS/2', 'hhea', 'hmtx', 'maxp', 'name'].map(tag => [tag, tables.get(tag)]),
        ['cmap', geneoFontCharacterTable(mapping)], ['glyf', glyf], ['head', head], ['loca', new Uint8Array(loca.buffer)], ['post', post]
    ]));
}

function geneoFontTables(bytes)
{
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tables = new Map();
    for (let index = 0; index < view.getUint16(4); index++)
    {
        const record = 12 + index * 16;
        const start = view.getUint32(record + 8);
        tables.set(String.fromCharCode(...bytes.subarray(record, record + 4)), bytes.subarray(start, start + view.getUint32(record + 12)));
    }
    return tables;
}

// [character code, glyph] for the characters the font has, read from its format 4 table.
function geneoFontCharacters(view, characters)
{
    let table = 0;
    for (let index = 0; index < view.getUint16(2); index++)
    {
        const start = view.getUint32(8 + index * 8);
        if (view.getUint16(start) === 4) table = start;
    }
    const size = view.getUint16(table + 6);
    const found = [];
    for (const code of [...characters].map(character => character.codePointAt(0)).sort((a, b) => a - b))
    {
        for (let segment = 0; segment < size && code <= 0xffff; segment += 2)
        {
            if (view.getUint16(table + 14 + segment) < code) continue;
            const first = view.getUint16(table + 16 + size + segment);
            const delta = view.getUint16(table + 16 + size * 2 + segment);
            const rangeAt = table + 16 + size * 3 + segment;
            const range = view.getUint16(rangeAt);
            if (first > code) break;
            const value = range ? view.getUint16(rangeAt + range + (code - first) * 2) : code;
            const glyph = value ? value + delta & 0xffff : 0;
            if (glyph) found.push([code, glyph]);
            break;
        }
    }
    return found;
}

function geneoFontCharacterTable(mapping)
{
    const view = new DataView(new ArrayBuffer(28 + mapping.length * 12));
    view.setUint16(2, 1);
    view.setUint16(4, 3);
    view.setUint16(6, 10);
    view.setUint32(8, 12);
    view.setUint16(12, 12);
    view.setUint32(16, 16 + mapping.length * 12);
    view.setUint32(24, mapping.length);
    mapping.forEach(([code, glyph], index) =>
        [code, code, glyph].forEach((value, field) => view.setUint32(28 + index * 12 + field * 4, value)));
    return new Uint8Array(view.buffer);
}

async function geneoFontWoff(tables)
{
    const pad = size => size + 3 & ~3;
    const entries = await Promise.all([...tables].sort(([a], [b]) => a < b ? -1 : 1).map(async ([tag, data]) =>
    {
        const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
        const packed = new Uint8Array(await new Response(stream).arrayBuffer());
        return { tag, size: data.length, checksum: geneoFontChecksum(data), data: packed.length < data.length ? packed : data };
    }));
    const start = 44 + entries.length * 20;
    const file = new Uint8Array(entries.reduce((size, { data }) => size + pad(data.length), start));
    const view = new DataView(file.buffer);
    const header = [0x774f4646, 0x00010000, file.length];
    header.forEach((value, index) => view.setUint32(index * 4, value));
    view.setUint16(12, entries.length);
    view.setUint32(16, entries.reduce((size, entry) => size + pad(entry.size), 12 + entries.length * 16));
    let position = start;
    entries.forEach(({ tag, size, checksum, data }, index) =>
    {
        const record = 44 + index * 20;
        for (let letter = 0; letter < 4; letter++) file[record + letter] = tag.charCodeAt(letter);
        [position, data.length, size, checksum].forEach((value, field) => view.setUint32(record + 4 + field * 4, value));
        file.set(data, position);
        position += pad(data.length);
    });
    return file;
}

function geneoFontChecksum(data)
{
    let sum = 0;
    for (let index = 0; index < data.length; index++) sum = sum + (data[index] << 24 - index % 4 * 8 >>> 0) >>> 0;
    return sum;
}
