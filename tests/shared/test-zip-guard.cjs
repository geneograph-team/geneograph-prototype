'use strict';

// ZIP containers are inflated and measured before a library unpacks them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const root = path.join(__dirname, '../..');
const context = vm.createContext({
    Blob, DecompressionStream, DataView, Uint8Array,
    i18nT: (key, values) => key + (values ? ' ' + JSON.stringify(values) : '')
});
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/zip-guard.js'), 'utf8'), context);

// Minimal ZIP writer. declaredSize lets an entry claim a smaller size than it inflates to.
function zip(entries)
{
    const locals = [], central = [];
    let offset = 0;
    for (const { name, data, method = 8, flags = 0, declaredSize } of entries)
    {
        const body = method === 8 ? zlib.deflateRawSync(data) : data;
        const nameBytes = Buffer.from(name);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034B50, 0); local.writeUInt16LE(flags, 6); local.writeUInt16LE(method, 8);
        local.writeUInt32LE(body.length, 18); local.writeUInt32LE(declaredSize ?? data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014B50, 0); header.writeUInt16LE(flags, 8); header.writeUInt16LE(method, 10);
        header.writeUInt32LE(body.length, 20); header.writeUInt32LE(declaredSize ?? data.length, 24); header.writeUInt16LE(nameBytes.length, 28);
        header.writeUInt32LE(offset, 42);
        locals.push(local, nameBytes, body);
        central.push(header, nameBytes);
        offset += 30 + nameBytes.length + body.length;
    }
    const directory = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054B50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    const bytes = Buffer.concat([...locals, directory, end]);
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
const arrayBuffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const inspect = (buffer, limits) => vm.runInContext('inspectZipContainer', context)(buffer, limits);
const rejects = (buffer, key, limits) => assert.rejects(inspect(buffer, limits), error => error.message.startsWith(key), key);

(async () =>
{
    // The sample DOCX and an ordinary stored-plus-deflated container pass.
    await inspect(arrayBuffer(fs.readFileSync(path.join(root, 'src/assets/documents/pawford_visit_notes.docx'))));
    await inspect(zip([{ name: 'a.txt', data: Buffer.from('stored'), method: 0 }, { name: 'b.xml', data: Buffer.from('<w/>'.repeat(500)) }]));

    // A 150 MB entry that compresses to a few hundred KB is stopped, even when it declares a tiny size.
    const bomb = Buffer.alloc(150 * 1024 * 1024);
    await rejects(zip([{ name: 'word/document.xml', data: bomb }]), 'shared:upload.zipTooLarge');
    await rejects(zip([{ name: 'word/document.xml', data: bomb, declaredSize: 10 }]), 'shared:upload.zipTooLarge');
    // The limit is on the total across entries, and on the number of entries.
    const small = { inflatedBytes: 1000, entries: 3 };
    await rejects(zip([{ name: 'a', data: Buffer.alloc(600) }, { name: 'b', data: Buffer.alloc(600) }]), 'shared:upload.zipTooLarge', small);
    await rejects(zip(['a', 'b', 'c', 'd'].map(name => ({ name, data: Buffer.from('x') }))), 'shared:upload.zipTooLarge', small);

    // Encrypted entries and other compression methods are refused.
    await rejects(zip([{ name: 'a', data: Buffer.from('secret'), flags: 1 }]), 'shared:upload.zipUnsupported');
    await rejects(zip([{ name: 'a', data: Buffer.from('lzma'), method: 14 }]), 'shared:upload.zipUnsupported');

    // Damaged containers: no end record, truncated, corrupt deflate data.
    await rejects(arrayBuffer(Buffer.from('PK not really a zip')), 'shared:upload.zipInvalid');
    const whole = Buffer.from(zip([{ name: 'a', data: Buffer.from('hello world'.repeat(50)) }]));
    await rejects(arrayBuffer(whole.subarray(0, whole.length - 30)), 'shared:upload.zipInvalid');
    const corrupt = Buffer.from(whole);
    corrupt.fill(0xFF, 31, 40);
    await rejects(arrayBuffer(corrupt), 'shared:upload.zipInvalid');

    console.log('ZIP container size, entry, encryption and damage checks passed.');
})().catch(error =>
{
    console.error(error);
    process.exit(1);
});
