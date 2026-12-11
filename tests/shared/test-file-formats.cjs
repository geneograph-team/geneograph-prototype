'use strict';

// The shared file format registry and the Archive kind and badge rules that read it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8');
const context = vm.createContext({ escapeHtml: value => String(value), archiveText: key => key });
vm.runInContext(read('shared/file-formats.js'), context);
const navigation = read('modules/archive/archive-navigation.js');
const start = navigation.indexOf('function archiveFileKind(');
const end = navigation.indexOf('function connectedFileMeta(', start);
assert.ok(start >= 0 && end > start, 'archiveFileKind and archiveFileIcon stay together in archive-navigation.js');
vm.runInContext(navigation.slice(start, end), context);
const run = code => vm.runInContext(code, context);

// Importable groups and the accept attribute.
assert.deepEqual(Array.from(run("fileFormatExtensions('image')")), ['jpg', 'jpeg', 'png', 'webp']);
assert.deepEqual(Array.from(run("fileFormatExtensions('document')")), ['pdf', 'docx', 'txt', 'csv', 'xlsx']);
assert.deepEqual(Array.from(run("fileFormatMimeTypes('image')")), ['image/jpeg', 'image/png', 'image/webp']);
assert.equal(run("fileFormatAccept('image', 'document')"), '.jpg,.jpeg,.png,.webp,.pdf,.docx,.txt,.csv,.xlsx');

// Lookup by name or extension; recognized-only formats have no group.
assert.equal(run("fileFormatExtension('Family.Letter.DOCX')"), 'docx');
assert.equal(run("fileFormatExtension('no-extension')"), '');
assert.equal(run("fileFormatFor('scan.TIFF').kind"), 'img');
assert.equal(run("fileFormatFor('scan.tiff').group"), undefined);
assert.equal(run("fileFormatFor('ledger.xls').group"), undefined, 'legacy XLS stays recognized-only (#724)');
assert.equal(run("fileFormatFor('png').mimeType"), 'image/png');
assert.equal(run("fileFormatFor('setup.exe')"), null);

// Archive kinds: stored kind or type first for folders, otherwise the same precedence as before.
const kind = file => run(`archiveFileKind(${JSON.stringify(file)})`);
assert.equal(kind({ kind: 'folder', name: 'x.pdf' }), 'folder');
assert.equal(kind({ kind: 'pdf', name: 'letter' }), 'pdf');
assert.equal(kind({ kind: 'img', name: 'portrait.png' }), 'img');
assert.equal(kind({ type: 'Image', name: 'scan' }), 'img');
assert.equal(kind({ kind: 'doc', name: 'notes.docx' }), 'doc');
assert.equal(kind({ kind: 'sheet', name: 'census.csv' }), 'sheet');
assert.equal(kind({ type: 'TXT', name: 'notes.txt' }), 'doc');
assert.equal(kind({ name: 'ledger.xlsx' }), 'sheet');
assert.equal(kind({ name: 'interview.m4a' }), 'audio');
assert.equal(kind({ name: 'bundle.zip' }), 'archive');
assert.equal(kind({ name: 'scan.tif' }), 'img');
assert.equal(kind({ name: 'setup.exe' }), 'file');

// Badges show the real extension for documents and spreadsheets only.
const label = file => /archive-file-icon-label">([^<]*)</.exec(run(`archiveFileIcon(${JSON.stringify(file)})`))[1];
assert.equal(label({ name: 'census.csv' }), 'CSV');
assert.equal(label({ name: 'ledger.xlsx' }), 'XLSX');
assert.equal(label({ name: 'notes.docx' }), 'DOCX');
assert.equal(label({ name: 'letter.pdf' }), 'PDF');
assert.equal(label({ name: 'portrait.png' }), 'IMG');
assert.equal(label({ name: 'setup.exe' }), 'FILE');

console.log('File format registry and Archive kind and badge checks passed.');
