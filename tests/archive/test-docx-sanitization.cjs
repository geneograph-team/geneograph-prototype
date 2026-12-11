'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const rootDir = path.join(__dirname, '../..');
const fileFormatsSource = fs.readFileSync(path.join(rootDir, 'src/shared/file-formats.js'), 'utf8');
const archiveDocsSource = fs.readFileSync(path.join(rootDir, 'src/modules/archive/archive-documents.js'), 'utf8');
const pickerMediaSource = fs.readFileSync(path.join(rootDir, 'src/shared/resource-picker-media.js'), 'utf8');

// 1. Verify bundled vendor.bundle.js ships patched DOMPurify 3.5.1 and leaves Mammoth to an on-demand chunk
//    built from the lockfile-resolved package entry.
const vendorBundlePath = path.join(rootDir, 'bin/vendor.bundle.js');
assert.ok(fs.existsSync(vendorBundlePath), 'bin/vendor.bundle.js must exist (run npm run build before running tests)');
// The bundle is an ES module whose only export statement serves its own chunks; without it the
// startup globals run as a classic script in the stub context below.
const vendorBundle = fs.readFileSync(vendorBundlePath, 'utf8').replace(/export\s*\{[^}]*\};?\s*(\/\/# sourceMappingURL=\S+\s*)?$/, '');
assert.ok(!/\bexport\s*\{/.test(vendorBundle.slice(-2000)), 'the vendor bundle ends with one export statement');
const chunkDir = path.join(rootDir, 'bin/vendor/chunks');
const mammothChunks = fs.readdirSync(chunkDir).filter(name => name.endsWith('.js'))
    .filter(name => fs.readFileSync(path.join(chunkDir, name), 'utf8').includes('convertToHtml'));
const sampleDocx = fs.readFileSync(path.join(rootDir, 'src/assets/documents/pawford_visit_notes.docx'));

async function testVendorBundleMammothAndPurifyVersion()
{
    const noop = () => {};
    const makeEl = () => ({
        style: {},
        classList: { add: noop, remove: noop, contains: () => false },
        setAttribute: noop,
        getAttribute: () => null,
        appendChild: noop,
        append: noop,
        addEventListener: noop,
        querySelectorAll: () => [],
        querySelector: () => null,
        getContext: () => null,
        remove: noop,
        parentElement: null,
        dataset: {}
    });
    const ctx = vm.createContext({
        document: {
            createElement: makeEl,
            createElementNS: makeEl,
            createTextNode: () => ({}),
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: noop,
            head: { appendChild: noop },
            body: makeEl(),
            documentElement: makeEl(),
            implementation: { createHTMLDocument: () => ({ body: makeEl(), createElement: makeEl }) },
            nodeType: 9
        },
        navigator: { userAgent: 'Mozilla/5.0', platform: 'Win32' },
        location: { href: 'http://localhost/' },
        addEventListener: noop,
        HTMLElement: function () {},
        Element: function () {},
        Node: function () {},
        Document: function () {},
        DOMParser: function () {},
        XMLSerializer: function () {},
        URL: { createObjectURL: () => '', revokeObjectURL: noop },
        ArrayBuffer,
        Uint8Array,
        DataView,
        TextDecoder,
        TextEncoder,
        Promise,
        Set,
        Map,
        WeakMap,
        WeakSet,
        Symbol,
        console,
        setTimeout,
        clearTimeout
    });
    ctx.window = ctx;
    ctx.self = ctx;
    ctx.globalThis = ctx;
    vm.runInContext(vendorBundle, ctx);

    assert.equal(ctx.DOMPurify.version, '3.5.1');
    // Mammoth is not part of startup: the bundle only exposes its loader, and one chunk holds it.
    assert.equal(typeof ctx.loadMammoth, 'function');
    assert.equal(ctx.mammoth, undefined);
    assert.equal(vendorBundle.includes('convertToHtml'), false, 'Mammoth must not be in the startup bundle');
    assert.equal(mammothChunks.length, 1, 'exactly one on-demand chunk contains Mammoth');
    assert.ok(vendorBundle.includes(`import("./vendor/chunks/${mammothChunks[0]}")`), 'the loader imports the Mammoth chunk');
    // The same lockfile-resolved package converts the sample document.
    const mammoth = require(path.join(rootDir, 'node_modules/mammoth'));
    assert.equal(require(path.join(rootDir, 'node_modules/mammoth/package.json')).version, '1.13.1');
    const converted = await mammoth.convertToHtml({ buffer: sampleDocx }, { externalFileAccess: false });
    assert.ok(converted.value.includes('Pawford research visit'));
    assert.ok(converted.value.includes('<h1>Purpose</h1>'));
}

// 2. Verify the Archive viewer and the Resource Picker preview both render DOCX through the shared
//    renderArchiveDocumentContent and sanitizeImportedDocumentHtml, for ordinary and synthetic malicious payloads.
function createFakeElement(tagName)
{
    return {
        tagName: String(tagName || '').toUpperCase(),
        className: '',
        // Like the DOM: text derived from markup unless set directly.
        get textContent() { return this._text ?? this.innerHTML.replace(/<[^>]*>/g, ''); },
        set textContent(value) { this._text = value; },
        innerHTML: '',
        disabled: false,
        children: [],
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = [...items]; },
        querySelector() { return null; },
        addEventListener() {}
    };
}

async function testDocxPreviewConsumers()
{
    const sanitizeCalls = [];
    const maliciousFixtures = [
        '<p>Ordinary visit text</p><script>alert(1)</script>',
        '<p>Safe</p><img src="x" onerror="alert(1)"><iframe src="https://evil.example"></iframe>',
        '<form action="https://evil.example"><input name="x"></form><a href="javascript:alert(1)" target="_blank">Click</a>',
        '<math><mtext><table><mglyph><style><!--</style><img title="--><img src=x onerror=alert(1)>"></mglyph></table></mtext></math>'
    ];
    let payloadIndex = 0;

    const modal = {
        isConnected: true,
        host: createFakeElement('div'),
        downloadBtn: createFakeElement('button'),
        querySelector(sel)
        {
            if (sel === '[data-rp-document-preview]') return this;
            if (sel === '[data-document-body]') return this.host;
            if (sel === '[data-document-download]') return this.downloadBtn;
            return null;
        }
    };

    const strictClean = html => String(html)
        .replace(/<(script|iframe|object|embed|form)\b[\s\S]*?<\/\1>/gi, '')
        .replace(/<(script|iframe|object|embed|form)\b[^>]*\/?>/gi, '')
        .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/\s(?:href|target)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    const ctx = vm.createContext({
        state: { language: 'en' },
        sampleData: { people: [] },
        escapeHtml: s => String(s),
        archiveText: key => key,
        icon: { file: '<svg></svg>', arrow: '<svg></svg>', zoomIn: '<svg></svg>', zoomOut: '<svg></svg>', close: '<svg></svg>' },
        showToast: () => {},
        openModal: () => {},
        closeModal: () => {},
        modalBackdrop: { querySelector: () => modal },
        document: {
            baseURI: 'http://localhost/index.html',
            body: createFakeElement('body'),
            createElement: tag => createFakeElement(tag),
            querySelectorAll: () => []
        },
        URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} },
        setTimeout,
        fetch: async () => ({ ok: true, blob: async () => ({ arrayBuffer: async () => new ArrayBuffer(8), text: async () => '' }) }),
        loadMammoth: async () => ({
            async convertToHtml(_input, options)
            {
                assert.equal(options.externalFileAccess, false);
                return { value: maliciousFixtures[payloadIndex++ % maliciousFixtures.length] };
            }
        }),
        DOMPurify: {
            sanitize(html, options)
            {
                sanitizeCalls.push({ html, options });
                return strictClean(html);
            }
        },
        console
    });
    ctx.window = ctx;
    vm.runInContext(fileFormatsSource, ctx);
    vm.runInContext(archiveDocsSource, ctx);

    const docBlockStart = pickerMediaSource.indexOf('async function rpBindFilePreview');
    assert.ok(docBlockStart >= 0, 'rpBindFilePreview must exist in resource-picker-media.js');
    const docBlockEnd = pickerMediaSource.indexOf('function rpOpenFilePicker', docBlockStart);
    assert.ok(docBlockEnd > docBlockStart);
    vm.runInContext(`const i18nT = key => key;\n${pickerMediaSource.slice(docBlockStart, docBlockEnd)}`, ctx);

    for (const _fixture of maliciousFixtures)
    {
        modal.host = createFakeElement('div');
        await ctx.renderArchiveDocumentContent({ id: 'f1', name: 'visit.docx', assetUrl: 'assets/documents/visit.docx', projectId: 'p1' }, modal);
        const articleA = modal.host.children.find(c => c.className === 'archive-document-article');
        assert.ok(articleA);
        assert.equal(/<script|<iframe|<object|<embed|<form|onerror|href=|target=/i.test(articleA.innerHTML), false);

        modal.host = createFakeElement('div');
        modal.downloadBtn = createFakeElement('button');
        await ctx.rpBindFilePreview(modal, { id: 'f1', name: 'visit.docx', assetUrl: 'assets/documents/visit.docx', projectId: 'p1' });
        const articleB = modal.host.children.find(c => c.className === 'archive-document-article');
        assert.ok(articleB);
        assert.equal(modal.downloadBtn.disabled, false, 'the picker offers the loaded original for download');
        assert.equal(/<script|<iframe|<object|<embed|<form|onerror|href=|target=/i.test(articleB.innerHTML), false);
    }

    assert.equal(sanitizeCalls.length, maliciousFixtures.length * 2);
    for (const call of sanitizeCalls)
    {
        assert.equal(JSON.stringify(call.options), JSON.stringify({
            USE_PROFILES: { html: true },
            FORBID_TAGS: ['iframe', 'object', 'embed', 'form'],
            FORBID_ATTR: ['href', 'target']
        }));
    }
}

(async () =>
{
    await testVendorBundleMammothAndPurifyVersion();
    await testDocxPreviewConsumers();
    console.log('DOCX on-demand Mammoth chunk, DOMPurify 3.5.1 version and aligned Archive/Picker sanitization checks passed.');
})().catch(err =>
{
    console.error(err);
    process.exit(1);
});
