'use strict';

// XLSX documents: on-demand reader, import check with the ZIP guard, cell text and sheet rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

// Minimal XLSX writer: shared strings, inline strings, a date-formatted cell, a formula with its
// cached value, a boolean, a wide row and an empty second sheet.
function zip(entries)
{
    const locals = [], central = [];
    let offset = 0;
    for (const [name, text] of entries)
    {
        const data = Buffer.from(text), body = zlib.deflateRawSync(data), nameBytes = Buffer.from(name), crc = zlib.crc32(data);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034B50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014B50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6); header.writeUInt16LE(8, 10);
        header.writeUInt32LE(crc, 16); header.writeUInt32LE(body.length, 20); header.writeUInt32LE(data.length, 24);
        header.writeUInt16LE(nameBytes.length, 28); header.writeUInt32LE(offset, 42);
        locals.push(local, nameBytes, body);
        central.push(header, nameBytes);
        offset += 30 + nameBytes.length + body.length;
    }
    const directory = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    const bytes = Buffer.concat([...locals, directory, end]);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const column = index => (index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '') + String.fromCharCode(65 + index % 26);
const wideRow = Array.from({ length: 230 }, (_, index) => `<c r="${column(index)}4"><v>${index}</v></c>`).join('');
const workbook = zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>'],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook ${main}><sheets><sheet name="Census 1901" sheetId="1" r:id="rId1"/><sheet name="Перепись" sheetId="2" r:id="rId2"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId4" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Name</t></si><si><t>Born</t></si><si><t>Silver Whiskerfield</t></si><si><t>Анна</t></si></sst>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs></styleSheet>'],
    ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${main}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Age</t></is></c><c r="D1" t="inlineStr"><is><t>Alive</t></is></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" s="1"><v>402</v></c><c r="C2"><f>2026-1901</f><v>125</v></c><c r="D2" t="b"><v>0</v></c></row><row r="3"><c r="A3" t="s"><v>3</v></c><c r="C3"><v>12.5</v></c></row><row r="4">${wideRow}</row></sheetData></worksheet>`],
    ['xl/worksheets/sheet2.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet ${main}><sheetData/></worksheet>`]
]);

// Just enough DOM for tables, notes and the sheet buttons.
function element(tag)
{
    const node = {
        tagName: tag.toUpperCase(), className: '', children: [], attributes: {}, listeners: {}, hidden: true,
        scrollTop: 0, clientHeight: 100, scrollHeight: 100, textContent: '', classList: { add() {} },
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = items; },
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] ?? null; },
        addEventListener(type, handler) { this.listeners[type] = handler; },
        querySelectorAll(selector) { return selector === 'button' ? this.children : []; },
        createTHead() { const head = element('thead'); this.children.push(head); return head; },
        createTBody() { const body = element('tbody'); this.children.push(body); return body; },
        insertRow() { const row = element('tr'); this.children.push(row); return row; },
        insertCell() { const cell = element('td'); this.children.push(cell); return cell; }
    };
    return node;
}
const text = node => node.children.map(child => child.textContent).join('|');

(async () =>
{
    const reader = await import(pathToFileURL(path.join(root, 'node_modules/read-excel-file/universal-single-thread/index.js')).href);
    let loads = 0;
    const context = vm.createContext({
        Blob, DecompressionStream, DataView, Uint8Array, TextDecoder, Intl, console,
        archiveText: (key, values) => key + (values ? ' ' + JSON.stringify(values) : ''),
        i18nT: key => key, i18nLocale: () => 'en-GB',
        document: { createElement: element },
        loadXlsxReader: async () => { loads++; return reader.default; }
    });
    context.window = context;
    for (const file of ['src/shared/file-formats.js', 'src/shared/zip-guard.js', 'src/modules/archive/archive-documents.js'])
        vm.runInContext(read(file), context, { filename: file });
    const run = code => vm.runInContext(code, context);

    // XLSX is an importable document of the spreadsheet kind; XLS stays recognized-only.
    assert.equal(run("fileFormatFor('ledger.xlsx').group"), 'document');
    assert.equal(run("fileFormatFor('ledger.xlsx').kind"), 'sheet');
    assert.equal(run("fileFormatFor('ledger.xls').group"), undefined);
    assert.ok(run("fileFormatAccept('image', 'document')").includes('.xlsx'));

    // The import check passes a valid workbook, and the reader loads once for several reads.
    await run('archiveValidateDocument')('xlsx', workbook);
    const sheets = await run('archiveReadXlsx')(workbook);
    assert.equal(loads, 1);
    assert.deepEqual(sheets.map(sheet => sheet.sheet), ['Census 1901', 'Перепись']);
    const [heading, silver, anna] = sheets[0].data;
    assert.deepEqual(Array.from(heading.slice(0, 4)), ['Name', 'Born', 'Age', 'Alive']);
    assert.equal(silver[2], 125, 'cached formula result, not the formula');

    // Cell text: UTC calendar dates, booleans as Excel shows them, empty cells blank.
    const cellText = run('archiveXlsxCellText');
    assert.equal(cellText(silver[1]), '5 Feb 1901');
    assert.equal(cellText(new Date(Date.UTC(1901, 1, 5, 14, 30))), '5 Feb 1901, 14:30');
    assert.equal(cellText(silver[3]), 'FALSE');
    assert.equal(cellText(anna[1]), '');
    assert.equal(cellText(12.5), '12.5');

    // Rendering: sheet buttons in the toolbar, first sheet shown, wide rows capped with a note.
    const host = element('div'), toolbar = element('div');
    const modal = { querySelector: selector => selector === '[data-document-tools]' ? toolbar : null };
    run('archiveDocumentRenderXlsx')(sheets, host, modal);
    assert.equal(toolbar.hidden, false);
    const buttons = toolbar.children[0].children;
    // Each name sits in a label span so it can end in an ellipsis; the full name is the hover title.
    assert.deepEqual(buttons.map(button => button.children[0].className), ['archive-document-sheet-label', 'archive-document-sheet-label']);
    assert.deepEqual(buttons.map(button => button.children[0].textContent), ['Census 1901', 'Перепись']);
    assert.deepEqual(buttons.map(button => button.getAttribute('title')), ['Census 1901', 'Перепись']);
    assert.deepEqual(buttons.map(button => button.getAttribute('aria-pressed')), ['true', 'false']);
    const [note, table] = host.children;
    assert.equal(note.className, 'archive-document-note');
    assert.equal(note.textContent, 'documents.columnsLimited {"count":200}');
    const [thead, tbody] = table.children;
    assert.equal(thead.children[0].children.length, 200);
    assert.equal(text(tbody.children[0]).split('|').slice(0, 4).join('|'), 'Silver Whiskerfield|5 Feb 1901|125|FALSE');
    assert.equal(tbody.children.length, 3);

    // The second sheet is empty and says so; switching back restores the table.
    buttons[1].listeners.click();
    assert.deepEqual(buttons.map(button => button.getAttribute('aria-pressed')), ['false', 'true']);
    assert.equal(host.children[0].className, 'archive-document-state');
    assert.equal(host.children[0].textContent, 'documents.sheetEmpty');
    buttons[0].listeners.click();
    assert.equal(host.children[1].className, 'archive-document-table');

    // A workbook with no data shows the empty-document state and no sheet buttons.
    const emptyHost = element('div'), emptyToolbar = element('div');
    run('archiveDocumentRenderXlsx')([{ sheet: 'A', data: [] }], emptyHost, { querySelector: () => emptyToolbar });
    assert.equal(emptyHost.children[0].textContent, 'documents.empty');
    assert.equal(emptyToolbar.hidden, true);

    // Not a ZIP, a damaged workbook, or an expanding one are refused with localized messages.
    const validate = run('archiveValidateDocument');
    await assert.rejects(validate('xlsx', new TextEncoder().encode('Name,Born\n').buffer), /shared:upload\.zipInvalid/);
    const damaged = Buffer.from(workbook);
    damaged.fill(0x41, 40, 120);
    await assert.rejects(validate('xlsx', damaged.buffer.slice(damaged.byteOffset, damaged.byteOffset + damaged.byteLength)), /shared:upload\.zip/);
    const notWorkbook = zip([['readme.txt', 'just a zip']]);
    await assert.rejects(validate('xlsx', notWorkbook), /shared:upload\.zipInvalid/);

    console.log('XLSX reader loading, import checks, cell text and sheet rendering checks passed.');
})().catch(error =>
{
    console.error(error);
    process.exit(1);
});
