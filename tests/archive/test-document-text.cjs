'use strict';

// Text and CSV documents: encoding detection, delimiter detection and stepped plain-text rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/modules/archive/archive-documents.js'), 'utf8');
const start = source.indexOf('function archiveDocumentShowRenderError(');
const end = source.indexOf('function openArchiveImagePeopleModal(', start);
assert.ok(start >= 0 && end > start, 'text and CSV helpers stay together in archive-documents.js');

function element(tag)
{
    return {
        tagName: tag, className: '', children: [], listeners: {}, scrollTop: 0, clientHeight: 100, scrollHeight: 100,
        get text() { return this.children.map(child => typeof child === 'string' ? child : child.text ?? child.textContent ?? '').join(''); },
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = items; },
        setAttribute() {},
        addEventListener(type, handler) { this.listeners[type] = handler; }
    };
}

const context = vm.createContext({
    Papa: require(path.join(root, 'node_modules/papaparse')),
    TextDecoder, Uint8Array, Blob,
    archiveText: key => key,
    document: { createElement: element }
});
context.window = context;
vm.runInContext(source.slice(start, end), context);
const decode = bytes => context.archiveDocumentText(new Blob([Uint8Array.from(bytes)]));

(async () =>
{
    // Encodings: UTF-8 with or without BOM, UTF-16 by BOM, Windows-1251 Russian and Windows-1252 Western.
    assert.equal(await decode([...Buffer.from('Иван Петров')]), 'Иван Петров');
    assert.equal(await decode([0xEF, 0xBB, 0xBF, ...Buffer.from('Anna')]), 'Anna');
    assert.equal(await decode([0xFF, 0xFE, ...Buffer.from('Мария', 'utf16le')]), 'Мария');
    assert.equal(await decode([0xC8, 0xE2, 0xE0, 0xED, 0x20, 0xCF, 0xE5, 0xF2, 0xF0, 0xEE, 0xE2]), 'Иван Петров');
    assert.equal(await decode([...Buffer.from('Ren'), 0xE9, ...Buffer.from(' M'), 0xFC, ...Buffer.from('ller')]), 'René Müller');

    // Delimiters: semicolon and tab files get their columns; quoted delimiters stay in the cell.
    assert.deepEqual(JSON.parse(JSON.stringify(context.archiveParseCsv('Name;Born\nАнна;1901\n'))), [['Name', 'Born'], ['Анна', '1901']]);
    assert.deepEqual(JSON.parse(JSON.stringify(context.archiveParseCsv('a,b\n"1;2",3'))), [['a', 'b'], ['1;2', '3']]);
    assert.deepEqual(JSON.parse(JSON.stringify(context.archiveParseCsv('a\tb\n1\t2'))), [['a', 'b'], ['1', '2']]);
    // One column has no delimiter to detect, which is not an error; malformed quoting still is.
    assert.deepEqual(JSON.parse(JSON.stringify(context.archiveParseCsv('Name\nAnna'))), [['Name'], ['Anna']]);
    assert.throws(() => context.archiveParseCsv('a,b\n"open,2'));

    // Plain text renders in steps and appends the next one when scrolled near the end.
    const host = element('div');
    const long = 'x'.repeat(vm.runInContext('archiveTextStepLength', context) * 2 + 10);
    context.archiveDocumentRenderText(long, host);
    const pre = host.children[0];
    assert.equal(pre.text.length, vm.runInContext('archiveTextStepLength', context));
    host.listeners.scroll();
    host.listeners.scroll();
    host.listeners.scroll();
    assert.equal(pre.text, long);
    const empty = element('div');
    context.archiveDocumentRenderText(' \n', empty);
    assert.equal(empty.children[0].className, 'archive-document-state');

    console.log('Archive text encoding, CSV delimiter and stepped text checks passed.');
})().catch(error =>
{
    console.error(error);
    process.exit(1);
});
