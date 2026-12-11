'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const exportSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-export.js'),
    'utf8'
);

async function runTest()
{
    let htmlToImageCalls = 0;
    let encodeCalls = 0;
    let throwRangeErrorOnCapture = false;
    let downloaded = null;
    let toastMessage = '';
    const drawnOps = [];
    const createdCanvases = [];

    function FakeElement(tagName)
    {
        this.tagName = tagName;
        this.style = {};
        this.children = [];
        this.width = 0;
        this.height = 0;
        this._innerHTML = '';
        this.attributes = new Map();
    }
    FakeElement.prototype = {
        set innerHTML(val)
        {
            this._innerHTML = val;
        },
        get innerHTML()
        {
            return this._innerHTML;
        },
        setAttribute(k, v)
        {
            this.attributes.set(k, String(v));
        },
        appendChild(child)
        {
            this.children.push(child);
            return child;
        },
        append(...items)
        {
            this.children.push(...items);
        },
        remove() {},
        click()
        {
            downloaded = { href: this.href, download: this.download };
        },
        querySelector(sel)
        {
            if (sel === 'svg') return new FakeElement('svg');
            return null;
        },
        querySelectorAll()
        {
            return [];
        },
        setAttributeNS(_ns, k, v)
        {
            this.attributes.set(k, String(v));
        },
        getContext(kind)
        {
            if (kind !== '2d') return null;
            return {
                fillStyle: '#000',
                strokeStyle: '#000',
                lineWidth: 1,
                lineCap: 'butt',
                lineJoin: 'miter',
                font: '',
                textAlign: 'left',
                textBaseline: 'alphabetic',
                shadowColor: '',
                shadowBlur: 0,
                shadowOffsetY: 0,
                globalAlpha: 1,
                save() { drawnOps.push('save'); },
                restore() { drawnOps.push('restore'); },
                setTransform(...args) { drawnOps.push(['setTransform', ...args]); },
                setLineDash() {},
                fillRect(...args) { drawnOps.push(['fillRect', ...args]); },
                beginPath() { drawnOps.push('beginPath'); },
                closePath() {},
                moveTo() {},
                lineTo() {},
                quadraticCurveTo() {},
                roundRect() {},
                rect() {},
                clip() {},
                fill() { drawnOps.push('fill'); },
                stroke() { drawnOps.push('stroke'); },
                fillText(text) { drawnOps.push(['fillText', text]); },
                drawImage(img) { drawnOps.push('drawImage:' + (img?.tagName || 'image')); },
                measureText: text => ({ width: String(text || '').length * 8 })
            };
        },
        toDataURL()
        {
            return 'data:image/png;base64,AAAA';
        },
        toBlob(cb, type)
        {
            cb({ type: type || 'image/png', size: 128 });
        }
    };

    class FakeImage
    {
        constructor()
        {
            this.naturalWidth = 100;
            this.naturalHeight = 80;
        }

        set src(value)
        {
            this._src = value;
            queueMicrotask(() => this.onload && this.onload());
        }

        get src()
        {
            return this._src;
        }
    }

    let currentNodes = [];
    let currentConnections = [];
    const board = {
        id: 'b-large',
        title: 'QA Export Test',
        projectId: 'p1',
        diagram: {
            id: 'd1',
            canvas: { backgroundPaint: { color: '#ffffff', enabled: true } },
            people: [],
            get nodes()
            {
                return currentNodes;
            },
            get connections()
            {
                return currentConnections;
            }
        }
    };

    let lastSerializedSvg = '';
    const ctx = vm.createContext({
        URL: Object.assign(
            function FakeURL(u)
            {
                this.href = String(u);
            },
            {
                createObjectURL: () => 'blob:mock-png',
                revokeObjectURL() {}
            }
        ),
        encodeURIComponent(str)
        {
            encodeCalls++;
            return encodeURIComponent(str);
        },
        Blob: class FakeBlob
        {
            constructor(parts, options)
            {
                this.parts = parts;
                this.type = options?.type || '';
                this.size = parts.reduce((sum, part) => sum + String(part).length, 0);
            }
        },
        XMLSerializer: class
        {
            serializeToString(el)
            {
                const render = node =>
                {
                    if (typeof node === 'string') return node;
                    const attrs = [...node.attributes.entries()].map(([k, v]) => ` ${k}="${v}"`).join('');
                    const body = node.textContent != null ? String(node.textContent)
                        : node.children.map(render).join('');
                    return `<${node.tagName}${attrs}>${body}</${node.tagName}>`;
                };
                lastSerializedSvg = render(el);
                return lastSerializedSvg;
            }
        },
        Image: FakeImage,
        console,
        setTimeout(callback, delay)
        {
            const timer = setTimeout(callback, delay);
            timer.unref();
            return timer;
        },
        location: { protocol: 'http:' },
        state: {},
        icon: { logo: '<svg></svg>' },
        showToast(msg)
        {
            toastMessage = msg;
        },
        showActionToast() {},
        hideToast() {},
        trackUsageEvent() {},
        commitGeneoInlineEdit() {},
        selectedGeneographBoard: () => board,
        geneoNodeEffectiveVisible: () => true,
        geneoConnectionEffectiveVisible: () => true,
        geneoPersonCardViewModel: () => ({ showPhoto: false, person: null }),
        geneoPaintCssColor: paint => paint?.color || '#ffffff',
        geneoOrderedBoardNodes: nodes => nodes.slice().sort((a, b) => (a.type === 'panel' ? -1 : 1) - (b.type === 'panel' ? -1 : 1)),
        geneoCanvasRuntime: { bounds: { left: -200, top: -200, width: 2000, height: 2000 } },
        geneoDerivedCanvasBounds: () => ({ left: -200, top: -200, width: 2000, height: 2000 }),
        geneoCardPaintDescriptor: node => ({
            node,
            person: null,
            fillColor: '#ffffff',
            strokeColor: '#334455',
            strokeEnabled: true,
            strokeWidth: 1,
            dash: [],
            shadowEnabled: node.type === 'person',
            radius: 6,
            shape: 'rectangle',
            textColor: '#111111',
            titleLine: node.title || node.id,
            personInfo: null
        }),
        geneoDrawFallbackCard(context, node)
        {
            drawnOps.push(['fallbackCard', node.id, node.type]);
        },
        renderGeneographConnectors(_svg, { collectEntries } = {})
        {
            if (Array.isArray(collectEntries))
            {
                collectEntries.push({
                    key: 'c1',
                    exportStroke: {
                        path: 'M 10 10 L 80 80',
                        color: '#224466',
                        width: 2,
                        dash: '6 4',
                        arrows: [{ x: 80, y: 80, ux: 1, uy: 0 }]
                    },
                    dateLabel: { text: '1901', midpoint: { x: 45, y: 45 } },
                    segmentBounds: [{ left: 10, top: 10, right: 80, bottom: 80 }]
                });
            }
            return '<svg class="geneo-connections"></svg>';
        },
        renderGeneographObject: node => `<article class="geneo-node">${node.id}</article>`,
        syncGeneographPersonCardTextFit() {},
        getComputedStyle: () => ({ getPropertyValue: () => '#2b7a58' }),
        htmlToImage: {
            async toCanvas()
            {
                htmlToImageCalls++;
                if (throwRangeErrorOnCapture)
                {
                    throw new RangeError('Invalid string length');
                }
                const c = new FakeElement('canvas');
                c.width = 400;
                c.height = 300;
                return c;
            }
        },
        document: {
            baseURI: 'http://localhost/index.html',
            fonts: { ready: Promise.resolve() },
            documentElement: {},
            body: { appendChild() {} },
            createElement(tag)
            {
                const el = new FakeElement(tag);
                if (tag === 'canvas') createdCanvases.push(el);
                return el;
            },
            createElementNS(_ns, tag)
            {
                return new FakeElement(tag);
            },
            querySelectorAll: () => []
        }
    });

    installI18n(ctx, { provenance: false });
    ctx.geneoText = (key, options) => ctx.i18nT(`geneograph:${key}`, options);
    ctx.geneoToast = (key, options) => ctx.showToast(ctx.geneoText(key, options), { translated: true });
    ctx.geneoBoardDisplayTitle = board => board.title;
    vm.runInContext(exportSrc, ctx);

    // Case 1: Large board (> 250 nodes) bypasses htmlToImage, uses single canvas with attribution, and paints panel -> connectors -> cards.
    currentNodes = [
        { id: 'panel-bg', type: 'panel', title: 'Group', x: -20, y: -20, width: 400, height: 300 },
        ...Array.from({ length: 260 }, (_, idx) => ({
            id: `n-${idx}`,
            type: 'person',
            title: `Person ${idx}`,
            x: (idx % 20) * 140,
            y: Math.floor(idx / 20) * 90,
            width: 120,
            height: 60
        }))
    ];
    currentConnections = [{ id: 'c1' }];
    const largeBoardNodes = currentNodes;
    createdCanvases.length = 0;
    const pngResult = await ctx.runGeneographPngExport();
    assert.equal(pngResult.ok, true, 'Direct PNG export succeeds');
    assert.equal(htmlToImageCalls, 0, 'Large board must not call htmlToImage.toCanvas');
    // encodeURIComponent is only called once for the small GeneoGraph attribution SVG logo.
    assert.equal(encodeCalls, 1, 'Large board must only serialize the small attribution logo SVG');
    assert.equal(drawnOps.includes('drawImage:canvas'), false, 'Direct PNG allocates a single full-board canvas including attribution');
    assert.ok(downloaded && downloaded.download === 'QA Export Test.png', 'PNG download initiated');
    assert.ok(toastMessage.includes('PNG'), 'Completion toast shown');
    const panelDrawIndex = drawnOps.findIndex(op => Array.isArray(op) && op[0] === 'fallbackCard' && op[1] === 'panel-bg');
    const strokeIndex = drawnOps.findIndex(op => op === 'stroke');
    const cardDrawIndex = drawnOps.findIndex(op => Array.isArray(op) && op[0] === 'fallbackCard' && op[1] === 'n-0');
    assert.ok(panelDrawIndex >= 0 && strokeIndex > panelDrawIndex && cardDrawIndex > strokeIndex,
        'Direct canvas paints panels below connectors and foreground cards above connectors');

    const profile = { maxScale: 3, maxSide: 4096, maxPixels: 4000000 };
    const scale = ctx.geneoPngOutputScale(4000, 2000, 'Created with GeneoGraph', profile);
    const dimensions = ctx.geneoPngDimensions(4000, 2000, scale, 'Created with GeneoGraph');
    assert.ok(scale < 1 && scale > 0.65, 'Pixel budget reduces the requested scale');
    assert.ok(dimensions.width * dimensions.height <= profile.maxPixels, 'Output stays within the selected pixel budget');
    assert.ok(dimensions.width <= profile.maxSide && dimensions.height <= profile.maxSide,
        'Output stays within the selected side limit');

    // Dialog presentation: labeled dimensions, format-specific action, retry and SVG fidelity note.
    const radio = value => ({ value, checked: value === 'png', disabled: false,
        addEventListener(_type, listener) { this.change = listener; } });
    const radios = [radio('png'), radio('svg')];
    const submit = { disabled: true, textContent: '' };
    const cancel = { disabled: false };
    const errorEl = { hidden: true, textContent: '' };
    const status = new FakeElement('p');
    status.replaceChildren = function (...children) { this.textContent = ''; this.children = children; };
    const dialog = {
        isConnected: true,
        querySelector(selector)
        {
            if (selector === '[type="submit"]') return submit;
            if (selector === '[data-close]') return cancel;
            if (selector === '[data-geneo-export-error]') return errorEl;
            if (selector === '[data-geneo-export-size]') return status;
            if (selector === 'input[name="format"]:checked') return radios.find(input => input.checked);
        },
        querySelectorAll: () => radios,
        addEventListener(_type, listener) { this.submit = listener; }
    };
    ctx.modalBackdrop = { querySelector: () => dialog };
    let dialogMarkup = '';
    ctx.openModal = markup => { dialogMarkup = markup; };
    ctx.escapeHtml = String;
    ctx.icon.check = '<svg aria-hidden="true"></svg>';
    ctx.state.language = 'en';
    ctx.openGeneographVisualExport();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(dialogMarkup.includes('geneo-export-format-check'));
    assert.ok(dialogMarkup.includes('>Format</legend>'));
    assert.equal(submit.textContent, 'Export PNG');
    assert.equal(submit.disabled, false);
    assert.equal(status.children[0].children[0].textContent, 'Image size');
    const englishSize = status.children[0].children[1].textContent;
    assert.match(englishSize, /^[0-9,]+ × [0-9,]+ px$/);
    assert.ok(englishSize.includes(','));
    radios[0].checked = false;
    radios[1].checked = true;
    radios[1].change();
    assert.equal(submit.textContent, 'Export SVG');
    assert.equal(submit.disabled, true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(submit.disabled, false);
    assert.match(status.textContent, /Photos and complex rich text/);
    const originalSvg = ctx.runGeneographSvgExport;
    let finishExport;
    ctx.runGeneographSvgExport = () => new Promise(resolve => { finishExport = resolve; });
    const failed = dialog.submit({ preventDefault() {} });
    assert.equal(submit.textContent, 'Exporting…');
    assert.equal(radios[0].disabled, true);
    finishExport({ ok: false, message: 'Test failure' });
    await failed;
    assert.equal(submit.textContent, 'Export SVG');
    assert.equal(submit.disabled, false);
    assert.equal(errorEl.hidden, false);
    ctx.runGeneographSvgExport = originalSvg;
    radios[1].checked = false;
    radios[0].checked = true;
    ctx.state.language = 'ru';
    radios[0].change();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(submit.textContent, 'Экспорт PNG');
    assert.equal(status.children[0].children[0].textContent, 'Размер изображения');
    assert.equal(errorEl.hidden, true);
    assert.equal(status.children[0].children[1].textContent, englishSize.replace(/,/g, '\u00a0'));
    ctx.state.language = 'en';

    const adaptive = vm.runInContext('GENEO_PNG_ADAPTIVE_PROFILE', ctx);
    assert.equal(adaptive.maxPixels, 33554432, 'Adaptive PNG enforces 32 MP finite pixel ceiling');
    assert.equal(adaptive.maxSide, 12288, 'Adaptive PNG enforces finite 12288 px max side');
    const denseScale = ctx.geneoPngOutputScale(15228, 7718, 'Created with GeneoGraph', adaptive);
    const denseDim = ctx.geneoPngDimensions(15228, 7718, denseScale, 'Created with GeneoGraph');
    assert.ok(denseScale < vm.runInContext('GENEO_PNG_REDUCED_DETAIL_SCALE', ctx), 'Dense 15k board drops below 0.75 reduced-detail threshold');
    assert.ok(denseDim.width <= adaptive.maxSide && denseDim.height <= adaptive.maxSide && denseDim.width * denseDim.height <= adaptive.maxPixels,
        'Dense board fits within adaptive finite budget');

    assert.equal(ctx.geneoSvgRasterSource('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    assert.throws(() => ctx.geneoSvgRasterSource('https://example.test/image.png'));
    assert.throws(() => ctx.geneoSvgRasterSource('data:image/svg+xml;base64,AAAA'));

    // Case 2: Large board (> 250 nodes) SVG export uses direct vector emitter without unsafe markup.
    downloaded = null;
    lastSerializedSvg = '';
    const svgResult = await ctx.runGeneographSvgExport();
    assert.equal(svgResult.ok, true, 'Direct SVG export succeeds for large board');
    assert.equal(downloaded?.download, 'QA Export Test.svg', 'SVG download initiated');
    assert.ok(lastSerializedSvg.includes('viewBox='), 'SVG has valid viewBox');
    assert.ok(lastSerializedSvg.includes('M 10 10 L 80 80'), 'Direct SVG includes vector connector paths');
    assert.ok(lastSerializedSvg.includes('>1901<'), 'Direct SVG includes relationship date text');
    assert.ok(lastSerializedSvg.includes('>Created with GeneoGraph<'), 'Direct SVG includes attribution text');
    assert.ok(!/<script|\son[a-z]+=/i.test(lastSerializedSvg), 'SVG output contains no script or inline event handlers');

    // Case 3: Small board throwing RangeError inside htmlToImage.toCanvas falls back cleanly to direct canvas.
    htmlToImageCalls = 0;
    encodeCalls = 0;
    drawnOps.length = 0;
    downloaded = null;
    throwRangeErrorOnCapture = true;
    currentNodes = [{ id: 'small-1', type: 'note', title: 'Small', x: 100, y: 120, width: 140, height: 60 }];
    currentConnections = [];
    // Provide DOM bounding measurement for small-board stage path.
    const measureOrig = ctx.geneoPngMeasure;
    ctx.geneoPngMeasure = () => ({ left: 264, top: 284, right: 476, bottom: 416 });
    await ctx.runGeneographPngExport();
    ctx.geneoPngMeasure = measureOrig;

    assert.equal(htmlToImageCalls, 1, 'Small board attempts htmlToImage first');
    assert.ok(downloaded && downloaded.download === 'QA Export Test.png', 'RangeError fallback still exports PNG');
    assert.ok(
        drawnOps.some(op => Array.isArray(op) && op[0] === 'setTransform' && op[5] < 0),
        'Fallback adjusts worldOriginX/Y from stage-local bounds cleanly'
    );

    // Case 4: an edit while the export waits for fonts and images stops the export
    // before download instead of mixing board revisions.
    currentNodes = largeBoardNodes;
    currentConnections = [{ id: 'c1' }];
    for (const run of [ctx.runGeneographPngExport, ctx.runGeneographSvgExport])
    {
        downloaded = null;
        ctx.document.fonts = { get ready() { board.modifiedAt = `edited-${Math.random()}`; return Promise.resolve(); } };
        const result = await run();
        assert.equal(result.ok, false, 'Export stops when the board changes');
        assert.equal(result.messageKey, 'export.errors.changed');
        assert.equal(downloaded, null, 'No mixed-revision file is downloaded');
    }
    ctx.document.fonts = { ready: Promise.resolve() };

    console.log('Direct-canvas PNG export tests passed.');
}

runTest().catch(error =>
{
    console.error(error);
    process.exit(1);
});
