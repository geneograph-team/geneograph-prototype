// Checks a ZIP container (DOCX today) before a library unpacks it in the page. The sizes a
// ZIP declares can lie, so every entry is actually inflated, with output counted and stopped
// at the limit; nothing is kept. Encrypted entries, ZIP64 and compression other than stored
// or deflate are refused, since the libraries that read these formats do not need them.
const ZIP_GUARD_LIMITS = Object.freeze({ entries: 5000, inflatedBytes: 100 * 1024 * 1024 });

async function zipGuardInflatedBytes(bytes, budget)
{
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    let total = 0;
    try
    {
        for (;;)
        {
            const { done, value } = await reader.read();
            if (done) return total;
            total += value.byteLength;
            if (total > budget) return total;
        }
    }
    finally { reader.cancel().catch(() => {}); }
}

async function inspectZipContainer(buffer, limits = ZIP_GUARD_LIMITS)
{
    const invalid = () => new Error(i18nT('shared:upload.zipInvalid'));
    const unsupported = () => new Error(i18nT('shared:upload.zipUnsupported'));
    const tooLarge = () => new Error(i18nT('shared:upload.zipTooLarge', { mb: Math.round(limits.inflatedBytes / (1024 * 1024)) }));
    const view = new DataView(buffer);
    const u16 = offset => view.getUint16(offset, true);
    const u32 = offset => view.getUint32(offset, true);

    // The end record is the last 22 bytes plus an optional comment of up to 65,535 bytes.
    let end = -1;
    for (let offset = buffer.byteLength - 22; offset >= Math.max(0, buffer.byteLength - 22 - 65535); offset--)
    {
        if (u32(offset) === 0x06054B50) { end = offset; break; }
    }
    if (end < 0) throw invalid();
    const count = u16(end + 10);
    const directoryOffset = u32(end + 16);
    if (count === 0xFFFF || directoryOffset === 0xFFFFFFFF) throw unsupported();
    if (count > limits.entries) throw tooLarge();
    if (directoryOffset + u32(end + 12) > end) throw invalid();

    let cursor = directoryOffset;
    let inflated = 0;
    for (let index = 0; index < count; index++)
    {
        if (cursor + 46 > end || u32(cursor) !== 0x02014B50) throw invalid();
        const flags = u16(cursor + 8);
        const method = u16(cursor + 10);
        const compressedSize = u32(cursor + 20);
        const localOffset = u32(cursor + 42);
        if (flags & 1) throw unsupported();
        if (method !== 0 && method !== 8) throw unsupported();
        if (compressedSize === 0xFFFFFFFF || u32(cursor + 24) === 0xFFFFFFFF || localOffset === 0xFFFFFFFF) throw unsupported();
        if (localOffset + 30 > directoryOffset || u32(localOffset) !== 0x04034B50) throw invalid();
        const dataStart = localOffset + 30 + u16(localOffset + 26) + u16(localOffset + 28);
        if (dataStart + compressedSize > directoryOffset) throw invalid();
        const data = new Uint8Array(buffer, dataStart, compressedSize);
        try
        {
            inflated += method === 0 ? compressedSize : await zipGuardInflatedBytes(data, limits.inflatedBytes - inflated);
        }
        catch (_error) { throw invalid(); }
        if (inflated > limits.inflatedBytes) throw tooLarge();
        cursor += 46 + u16(cursor + 28) + u16(cursor + 30) + u16(cursor + 32);
    }
}
