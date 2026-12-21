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
const pdfSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-export-pdf.js'),
    'utf8'
);
const dialogSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-export-dialog.js'),
    'utf8'
);

async function runTest()
{
    let htmlToImageCalls = 0;
    let encodeCalls = 0;
    let throwRangeErrorOnCapture = false;
    let downloaded = null;
    let embeddedFonts = null;
    const drawnOps = [];
    const createdCanvases = [];

    function FakeElement(tagName)
    {
        this.classList = { toggle() {} };
        this.tagName = tagName;
        this.style = {};
        this.dataset = {};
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
        get childElementCount()
        {
            return this.children.length;
        },
        getAttribute(k)
        {
            return this.attributes.get(k) ?? null;
        },
        getBoundingClientRect()
        {
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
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
        prepend() {},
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
            families: [],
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
        AbortController,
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
        Path2D: class { roundRect() {} },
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
        showToast() {},
        trackUsageEvent() {},
        commitGeneoInlineEdit() {},
        selectedGeneographDiagram: () => board.diagram,
        selectedGeneographBoard: () => board,
        geneoNodeEffectiveVisible: () => true,
        geneoConnectionEffectiveVisible: () => true,
        geneoPersonCardViewModel: () => ({ showPhoto: false, person: null }),
        geneoPaintCssColor: paint => paint?.color || '#ffffff',
        normalizeGeneoHexColor: (value, fallback) => value || fallback,
        treePaletteLuminance: hex => parseInt(hex.slice(1, 3), 16) / 255,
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
        geneoTraceCardShape() {},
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
            documentElement: {},
            body: { appendChild() {}, append() {} },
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
    ctx.GENEO_GRID_SIZE = 20;
    ctx.GENEO_SHADOW_LAYERS = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-shadow.js'), 'utf8') + ';GENEO_SHADOW_LAYERS');
    ctx.geneoCanvasPatternInk = () => '#000000';
    ctx.GENEO_EXPORT_FONT = ctx.GENEO_EXPORT_FONT_STACK = 'Export';
    ctx.loadGeneographCardFonts = async () => {};
    ctx.loadGeneographElementFonts = async () => new Map();
    ctx.geneoExportFontName = weight => 'Inter-' + weight;
    ctx.geneoAddExportFontUse = (use, name, text) => use.set(name, (use.get(name) || '') + text);
    ctx.geneoExportFontCss = async use => { embeddedFonts = use; return ''; };
    vm.runInContext(require('./source-section.cjs').paintOrder, ctx);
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
    const pngResult = await ctx.renderGeneographPngExport();
    assert.equal(pngResult.ok, true, 'Direct PNG export succeeds');
    assert.equal(htmlToImageCalls, 0, 'Large board must not call htmlToImage.toCanvas');
    // encodeURIComponent is only called once for the small GeneoGraph attribution SVG logo.
    assert.equal(encodeCalls, 1, 'Large board must only serialize the small attribution logo SVG');
    assert.equal(drawnOps.includes('drawImage:canvas'), false, 'Direct PNG allocates a single full-board canvas including attribution');
    assert.equal(pngResult.blob.type, 'image/png', 'PNG file prepared');
    assert.deepEqual(drawnOps.filter(op => op[0] === 'fillText').slice(-2).map(op => op[1]), ['GeneoGraph', 'geneograph.com'],
        'PNG signs off with the product name and address (#969)');
    assert.ok(pngResult.width > 0 && pngResult.height > 0, 'PNG reports its pixel size');
    assert.equal(downloaded, null, 'Preparing a file does not download it');
    const panelDrawIndex = drawnOps.findIndex(op => Array.isArray(op) && op[0] === 'fallbackCard' && op[1] === 'panel-bg');
    const strokeIndex = drawnOps.findIndex(op => op === 'stroke');
    const cardDrawIndex = drawnOps.findIndex(op => Array.isArray(op) && op[0] === 'fallbackCard' && op[1] === 'n-0');
    assert.ok(panelDrawIndex >= 0 && strokeIndex > panelDrawIndex && cardDrawIndex > strokeIndex,
        'Direct canvas paints panels below connectors and foreground cards above connectors');

    const profile = { maxScale: 3, maxSide: 4096, maxPixels: 4000000 };
    const scale = ctx.geneoPngOutputScale(4000, 2000, profile);
    const dimensions = ctx.geneoPngDimensions(4000, 2000, scale);
    assert.ok(scale < 1 && scale > 0.65, 'Pixel budget reduces the requested scale');
    assert.ok(dimensions.width * dimensions.height <= profile.maxPixels, 'Output stays within the selected pixel budget');
    assert.ok(dimensions.width <= profile.maxSide && dimensions.height <= profile.maxSide,
        'Output stays within the selected side limit');

    // Dialog: the previewed file is the downloaded file, exports run one at a time,
    // and work that is no longer wanted never renders or downloads (#866).
    const stored = new Map();
    const events = [];
    ctx.localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) };
    ctx.trackUsageEvent = (name, properties) => events.push([name, { ...properties }]);
    ctx.escapeHtml = String;
    ctx.i18nFormatNumber = String;
    ctx.formatMediaBytes = size => `${size} B`;
    ctx.state.language = 'en';
    ctx.setTimeout = callback => setImmediate(callback);
    ctx.clearTimeout = clearImmediate;
    ctx.ResizeObserver = class { observe() {} disconnect() {} };
    vm.runInContext(pdfSrc, ctx);
    vm.runInContext(dialogSrc, ctx);
    ctx.geneoExportPreviewCanvas = async () => new FakeElement('canvas');
    const settle = async () => { for (let turn = 0; turn < 12; turn++) await new Promise(resolve => setImmediate(resolve)); };
    const openDialog = () =>
    {
        let markup = '';
        const part = () => ({ innerHTML: '', children: [], disabled: false, textContent: '', style: {}, dataset: {},
            classList: { add() {}, remove() {}, toggle() {} },
            replaceChildren(...children) { this.children = children; this.innerHTML = ''; },
            querySelector: () => null });
        const stub = () => ({ hidden: false, disabled: false, textContent: '', style: {}, clientWidth: 400, clientHeight: 300,
            classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, removeAttribute() {}, setAttribute() {},
            replaceChildren(...children) { this.children = children; }, querySelector: () => stub() });
        const previewFrame = stub();
        // A picker: its menu's change picks, its button shows the current choice.
        const picker = () =>
        {
            const listeners = {};
            const current = { innerHTML: '', children: [stub(), { textContent: '' }] };
            const menu = { hidden: true, addEventListener(type, listener) { listeners[type] = listener; }, querySelector: () => null };
            const trigger = { dataset: {}, focus() {}, setAttribute() {}, addEventListener() {} };
            return { current, menu, trigger, pick: value => listeners.change({ target: { value } }),
                classList: { toggle() {} }, ownerDocument: { addEventListener() {} }, addEventListener() {},
                querySelector: selector => selector === '[data-geneo-export-picker-trigger]' ? trigger
                    : selector === '.geneo-export-picker-menu' ? menu : current };
        };
        const pickers = { format: picker(), frame: picker() };
        const swatches = ['none', 'gold'].map(frame => Object.assign(stub(), { dataset: { geneoExportSwatch: frame } }));
        const swatch = swatches[1];
        const parts = { preview: part(), details: part(), submit: part() };
        const selects = ['mode', 'paper', 'orientation'].map(name => ({
            name, addEventListener(_type, listener) { this.change = listener; }
        }));
        const pdfFields = [{}, {}];
        const pdfGroup = { hidden: true, querySelectorAll: selector => selector === 'select' ? selects : pdfFields };
        const contentsGroup = { hidden: true };
        const pattern = { addEventListener(_type, listener) { this.change = checked => listener({ target: { checked } }); } };
        const patternOption = { querySelector: () => pattern };
        const transparent = { hidden: false };
        const backgroundSelect = { value: 'canvas', querySelector: () => transparent,
            addEventListener(_type, listener) { this.change = value => { this.value = value; listener(); }; } };
        const decorationFields = {};
        const settings = { hidden: false, querySelector: selector => decorationFields[selector] ||= {
            addEventListener(_type, listener) { this.listener = listener; },
            set(value) { this.listener({ target: { value, checked: value } }); }
        } };
        const titleFields = { hidden: true };
        const form = {
            isConnected: true, radios: [],
            querySelector(selector)
            {
                if (selector === '[data-geneo-export-preview]') return parts.preview;
                if (selector === '[data-geneo-export-details]') return parts.details;
                if (selector === '[data-geneo-export-pdf]') return pdfGroup;
                if (selector === '[data-geneo-export-contents]') return contentsGroup;
                if (selector === '[data-geneo-export-pattern]') return patternOption;
                if (selector === '[data-geneo-export-background] select') return backgroundSelect;
                if (selector === '[data-geneo-export-settings]') return settings;
                if (selector === '[data-geneo-export-title]') return titleFields;
                if (selector === '[data-geneo-export-preview-frame]') return previewFrame;
                const pickerName = selector.match(/data-geneo-export-picker="(\w+)"/)?.[1];
                if (pickerName) return pickers[pickerName];
                if (selector === '[type="submit"]') return parts.submit;
                if (selector === 'input[name="format"]:checked') return this.radios.find(input => input.checked);
            },
            querySelectorAll(selector) { return selector === '[data-geneo-export-swatch]' ? swatches : this.radios; },
            addEventListener(_type, listener) { this.submit = () => listener({ preventDefault() {} }); }
        };
        ctx.openModal = html =>
        {
            markup = html;
            form.radios = [...html.matchAll(/name="format" value="(\w+)" (checked)?/g)].map(match => ({
                value: match[1], checked: Boolean(match[2]), focus() {},
                addEventListener(_type, listener) { this.change = listener; }
            }));
        };
        ctx.modalBackdrop = { querySelector: () => form };
        ctx.closeModal = () => { form.isConnected = false; };
        ctx.openGeneographExportDialog();
        const choosePdf = (name, value) =>
        {
            const select = selects.find(item => item.name === name);
            select.value = value;
            select.change();
        };
        const decorate = (name, value) => name === 'frame' ? pickers.frame.pick(value) : decorationFields[`[name="${name}"]`].set(value);
        return { form, ...parts, markup, swatch, pickers, pdfGroup, contentsGroup, settings, decorate, titleFields, patternOption, pattern, backgroundSelect, transparent, choosePdf, choose(value)
        {
            form.radios.forEach(input => { input.checked = input.value === value; });
            pickers.format.pick(value);
        } };
    };
    const renders = [];
    const output = (format, extra) => ({ ok: true, revision: ctx.geneoExportBoardRevision(board),
        blob: { type: format, size: 10 }, width: 20, height: 10, scale: 1, ...extra });
    const realRenderers = { png: ctx.renderGeneographPngExport, svg: ctx.renderGeneographSvgExport };
    ctx.renderGeneographPngExport = async () => { renders.push('png'); return output('png'); };
    ctx.renderGeneographSvgExport = async () => { renders.push('svg'); return output('svg'); };
    ctx.renderGeneographBoardFileExport = async () => { renders.push('ggboard'); return output('ggboard', { width: 0 }); };
    ctx.renderGeneographCanvasPicture = async () => { renders.push('picture'); return output('png'); };

    let dialog = openDialog();
    assert.deepEqual(dialog.form.radios.map(input => input.value), ['ggboard', 'png', 'svg', 'pdf']);
    assert.equal(dialog.form.querySelector('input[name="format"]:checked').value, 'png', 'PNG is the first-time format');
    assert.equal(dialog.submit.disabled, true, 'Export waits for the prepared file');
    await settle();
    assert.equal(dialog.submit.disabled, false);
    assert.equal(dialog.submit.textContent, 'Export PNG');
    assert.match(dialog.details.innerHTML, /20 × 10 px/);
    dialog.choose('svg');
    dialog.choose('ggboard');
    await settle();
    assert.deepEqual(renders, ['png', 'ggboard', 'picture'], 'A format left before its turn is not rendered');
    assert.equal(dialog.submit.textContent, 'Export .ggboard');
    assert.deepEqual([dialog.contentsGroup.hidden, dialog.settings.hidden], [false, true], 'The editable file lists its contents');
    assert.match(dialog.markup, /data-geneo-export-contents[\s\S]*export-facts/);
    dialog.choose('png');
    await settle();
    assert.equal(renders.length, 3, 'A prepared format, and its picture, are reused');
    dialog.choose('ggboard');
    await settle();
    dialog.form.submit();
    assert.equal(downloaded?.download, 'QA Export Test.ggboard');
    assert.deepEqual(events, [['board_exported', { format: 'ggboard' }]]);
    assert.equal(dialog.form.isConnected, false, 'A finished export closes the dialog');

    // The last exported format opens next time; closing early leaves nothing behind.
    downloaded = null;
    renders.length = 0;
    dialog = openDialog();
    assert.equal(dialog.form.querySelector('input[name="format"]:checked').value, 'ggboard');
    dialog.form.isConnected = false;
    await settle();
    assert.deepEqual(renders, [], 'A closed dialog prepares nothing');
    assert.equal(downloaded, null);

    // The canvas's dots or grid are an option for the picture formats, off at first and kept for the next export.
    board.diagram.canvas.backgroundPattern = 'dots';
    const drawnPatterns = [];
    ctx.renderGeneographPngExport = async ({ pattern }) => { drawnPatterns.push(pattern); return output('png'); };
    dialog = openDialog();
    assert.equal(dialog.settings.hidden, true, 'The editable file always keeps the pattern');
    dialog.choose('png');
    await settle();
    assert.equal(dialog.patternOption.hidden, false);
    for (const checked of [true, false, true])
    {
        dialog.pattern.change(checked);
        await settle();
    }
    assert.deepEqual(drawnPatterns, [false, true], 'Each choice is prepared once');
    dialog.form.isConnected = false;
    assert.match((dialog = openDialog()).markup, /data-geneo-export-pattern>\s*<input type="checkbox" checked/);
    dialog.pattern.change(false);
    board.diagram.canvas.backgroundPattern = 'clear';
    dialog.choose('png');
    assert.equal(dialog.patternOption.hidden, true, 'Nothing to include on a plain canvas');
    dialog.form.isConnected = false;
    await settle();

    // A frame and title (#970): none at first, the title takes the canvas name,
    // centred, and typing redraws once.
    const decorations = [];
    ctx.renderGeneographPngExport = async ({ decoration }) => { decorations.push(JSON.parse(JSON.stringify(decoration))); return output('png'); };
    dialog = openDialog();
    dialog.choose('png');
    await settle();
    assert.equal(dialog.settings.hidden, false);
    assert.ok(dialog.pickers.format.current.innerHTML.includes('geneo-export-format-icon'), 'The format button shows the chosen format card');
    assert.equal(dialog.pickers.format.trigger.dataset.geneoExportFormat, 'png');
    assert.equal(dialog.pickers.frame.current.children[1].textContent, 'None', 'The frame button names the chosen frame');
    dialog.decorate('frame', 'gold');
    await settle();
    assert.equal(dialog.pickers.frame.current.children[1].textContent, 'Gold');
    assert.ok(JSON.stringify(dialog.swatch.children[0].children.map(child => child.tagName)).includes('polygon'), 'A moulding swatch shows its rails');
    dialog.decorate('titleOn', true);
    await settle();
    assert.equal(dialog.titleFields.hidden, false);
    dialog.decorate('titleDescription', 'Desc');
    dialog.decorate('titleDescription', 'Descendants');
    dialog.decorate('titleAlign', 'left');
    await settle();
    const name = ctx.geneoBoardDisplayTitle(board);
    assert.deepEqual(decorations, [{ frame: 'none', title: null }, { frame: 'gold', title: null },
        { frame: 'gold', title: { text: name, description: '', align: 'center' } },
        { frame: 'gold', title: { text: name, description: 'Descendants', align: 'left' } }]);
    dialog.form.isConnected = false;
    dialog = openDialog();
    dialog.choose('ggboard');
    assert.equal(dialog.settings.hidden, true, 'The editable file has no frame');
    dialog.decorate('frame', 'none');
    dialog.decorate('titleOn', false);
    dialog.form.isConnected = false;
    await settle();

    const patternArea = { x: -45, y: 10, width: 50, height: 35 };
    assert.equal(ctx.geneoExportPattern('clear', patternArea), null);
    assert.equal(ctx.geneoExportPattern('dots', patternArea).getAttribute('d'), 'M-39.5 20.5H5M-39.5 40.5H5');
    assert.equal(ctx.geneoExportPattern('dots', patternArea, { left: -1003, top: 8 }).getAttribute('d'), 'M-36.5 12.5H5M-36.5 32.5H5',
        'The pattern stays on the canvas grid wherever the area starts');
    assert.equal(ctx.geneoExportPattern('grid', patternArea).getAttribute('d'),
        'M-45 20.5H5M-45 40.5H5M-39.5 10V45M-19.5 10V45M0.5 10V45');

    // The pattern ink follows the canvas background, not the app theme (#950).
    const section = require('./source-section.cjs');
    const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules', file), 'utf8');
    const inkContext = vm.createContext({ geneoDefaultCanvasColor: () => '#F4F6F5' });
    vm.runInContext(section(read('family-tree/tree-branches.js'), 'treePaletteLinearRgb', 'treePaletteLab')
        + section(read('geneograph/geneograph-board-records.js'), 'normalizeGeneoHexColor', 'geneoPaintCssColor')
        + section(read('geneograph/geneograph-model.js'), 'geneoCanvasPatternInk', 'geneoCanvasBackgroundStyle'), inkContext);
    assert.equal(inkContext.geneoCanvasPatternInk({ color: '#98BDEB' }), '#000000', 'Light custom background, dark ink');
    assert.equal(inkContext.geneoCanvasPatternInk({ color: '#000000' }), '#ffffff', 'Black background, light ink');
    assert.equal(inkContext.geneoCanvasPatternInk({ color: '#1F5C3A' }), '#ffffff', 'Saturated dark background, light ink');
    ctx.geneoCanvasPatternInk = inkContext.geneoCanvasPatternInk;
    assert.equal(ctx.geneoExportPattern('dots', patternArea, undefined, { color: '#101817' }).getAttribute('stroke'), '#ffffff');
    assert.equal(ctx.geneoExportPattern('grid', patternArea, undefined, { color: '#FFFFFF' }).getAttribute('stroke'), '#000000');

    // The paper: canvas color at first, white or transparent, kept for the next
    // export; PDF uses the canvas color for a transparent choice (#945).
    const papers = [];
    ctx.renderGeneographPngExport = async ({ background }) => { papers.push(['png', background]); return output('png'); };
    ctx.renderGeneographSvgExport = async ({ background }) => { papers.push(['svg', background]); return output('svg'); };
    const pdfPapers = [];
    ctx.renderGeneographPdfExport = async options => { pdfPapers.push(options.background);
        return output('pdf', { width: 0, textSize: 12, textPictures: 0, preview: new FakeElement('canvas'), layout: ctx.geneoPdfLayout(options, 400, 100) }); };
    dialog = openDialog();
    assert.equal(dialog.settings.hidden, true, 'The editable file has no export background');
    dialog.choose('png');
    await settle();
    assert.equal(dialog.settings.hidden, false);
    dialog.backgroundSelect.change('transparent');
    await settle();
    dialog.choose('svg');
    await settle();
    dialog.choose('pdf');
    await settle();
    assert.deepEqual([dialog.transparent.hidden, dialog.backgroundSelect.value], [true, 'canvas'], 'PDF shows the canvas color it uses');
    dialog.choose('png');
    assert.deepEqual([dialog.transparent.hidden, dialog.backgroundSelect.value], [false, 'transparent'], 'the choice is kept for pictures');
    dialog.backgroundSelect.change('white');
    await settle();
    assert.deepEqual(papers, [['png', 'canvas'], ['png', 'transparent'], ['svg', 'transparent'], ['png', 'white']], 'each paper is prepared once');
    assert.deepEqual(pdfPapers, ['canvas']);
    dialog.form.isConnected = false;
    dialog = openDialog();
    assert.match(dialog.markup, /<option value="white" selected>/, 'the choice is kept for the next export');
    dialog.backgroundSelect.change('canvas');
    dialog.form.isConnected = false;
    await settle();

    // PDF page options each prepare their own file and reuse it when chosen again.
    const pdfRenders = [];
    let pdfSession;
    ctx.renderGeneographPdfExport = async (options, session) =>
    {
        pdfRenders.push([options.mode, options.paper, options.orientation].join(' '));
        assert.ok(!pdfSession || pdfSession === session, 'One drawing is shared while the dialog is open');
        pdfSession = session;
        return output('pdf', { width: 0, textSize: 12, textPictures: 0, preview: new FakeElement('canvas'),
            layout: ctx.geneoPdfLayout(options, 4268, 1478) });
    };
    dialog = openDialog();
    assert.equal(dialog.pdfGroup.hidden, true, 'PDF options show only for PDF');
    dialog.choose('pdf');
    await settle();
    assert.equal(dialog.pdfGroup.hidden, false);
    assert.equal(dialog.submit.textContent, 'Export PDF');
    assert.match(dialog.details.innerHTML, /112.9 × 39.1 cm/);
    dialog.choosePdf('paper', 'a3');
    dialog.choosePdf('mode', 'split');
    await settle();
    assert.deepEqual(pdfRenders, ['canvas a4 auto', 'split a3 auto'], 'Options passed over are not rendered');
    assert.match(dialog.details.innerHTML, /2 \(2 × 1\)/);
    dialog.choosePdf('mode', 'canvas');
    dialog.choosePdf('paper', 'a4');
    await settle();
    assert.equal(pdfRenders.length, 2, 'A prepared page option is reused');
    dialog.form.submit();
    assert.equal(downloaded?.download, 'QA Export Test.pdf');
    assert.deepEqual(events.at(-1), ['board_exported', { format: 'pdf' }]);
    downloaded = null;
    stored.set('geneograph.exportFormat', 'ggboard');

    // A failure keeps the dialog usable, and a changed canvas is never downloaded.
    events.length = 0;
    ctx.renderGeneographPngExport = async () => ({ ok: false, message: 'Test failure' });
    dialog = openDialog();
    dialog.choose('png');
    await settle();
    assert.match(dialog.preview.innerHTML, /Test failure/);
    assert.equal(dialog.submit.disabled, true);
    assert.deepEqual(events, [['error_shown', { code: 'image_export_failed' }]]);
    dialog.choose('svg');
    await settle();
    assert.equal(dialog.submit.disabled, false, 'Another format still works after a failure');
    board.modifiedAt = 'edited-after-preparing';
    dialog.form.submit();
    assert.equal(downloaded, null, 'An outdated file is not downloaded');
    assert.match(dialog.preview.innerHTML, /canvas changed/);
    ctx.renderGeneographPngExport = realRenderers.png;
    ctx.renderGeneographSvgExport = realRenderers.svg;

    const adaptive = vm.runInContext('GENEO_PNG_ADAPTIVE_PROFILE', ctx);
    assert.equal(adaptive.maxPixels, 33554432, 'Adaptive PNG enforces 32 MP finite pixel ceiling');
    assert.equal(adaptive.maxSide, 12288, 'Adaptive PNG enforces finite 12288 px max side');
    const denseScale = ctx.geneoPngOutputScale(15228, 7718, adaptive);
    const denseDim = ctx.geneoPngDimensions(15228, 7718, denseScale);
    assert.ok(denseScale < vm.runInContext('GENEO_PNG_REDUCED_DETAIL_SCALE', ctx), 'Dense 15k board drops below 0.75 reduced-detail threshold');
    assert.ok(denseDim.width <= adaptive.maxSide && denseDim.height <= adaptive.maxSide && denseDim.width * denseDim.height <= adaptive.maxPixels,
        'Dense board fits within adaptive finite budget');

    assert.equal(ctx.geneoSvgRasterSource('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    assert.throws(() => ctx.geneoSvgRasterSource('https://example.test/image.png'));
    assert.throws(() => ctx.geneoSvgRasterSource('data:image/svg+xml;base64,AAAA'));

    // Shadows are the canvas's soft layers in the item's own shape (#866, #954).
    const shaded = { x: 100, y: 50, width: 40, height: 20 };
    const shadowInfo = { shadowEnabled: true, fillColor: 'rgb(1, 2, 3)', shape: 'rectangle', radius: 8, strokeEnabled: true };
    assert.deepEqual([...ctx.geneoExportShadow(shaded, shadowInfo)].map(element =>
        ['x', 'y', 'width', 'height', 'rx', 'fill-opacity', 'stroke'].map(name => element.getAttribute(name)).join(' ')),
    ['88 48 64 44 14 0.03 none', '92 51 56 36 12 0.045 none', '96 54 48 28 10 0.06 none', '99 55 42 22 8.5 0.08 none']);
    assert.equal(ctx.geneoExportShadow(shaded, { ...shadowInfo, shape: 'hexagon' })[0].tagName, 'polygon');
    for (const none of [{ shadowEnabled: false }, { fillColor: 'rgba(1, 2, 3, 0)' }])
        assert.equal(ctx.geneoExportShadow(shaded, { ...shadowInfo, ...none }).length, 0, 'no shadow, or nothing to cast it');

    // Collapsed leading whitespace has no width on the canvas and must not push SVG text aside (#866).
    const originalGetComputedStyle = ctx.getComputedStyle;
    const originalCreateRange = ctx.document.createRange;
    const exportedText = (textContent, whiteSpace) =>
    {
        const texts = [];
        ctx.getComputedStyle = () => ({ whiteSpace });
        ctx.document.createRange = () => ({
            setStart(_node, index) { this.index = index; }, setEnd() {},
            getBoundingClientRect()
            {
                const collapsed = whiteSpace === 'normal' && textContent[this.index] === '\n';
                return { left: this.index * 10, top: 0, width: collapsed ? 0 : 10, height: 20 };
            }
        });
        ctx.geneoSvgText({ append: text => texts.push(text.textContent) }, { textContent, parentElement: {} }, { left: 0, top: 0 });
        return texts;
    };
    assert.deepEqual(exportedText('\nAB', 'normal'), ['AB']);
    assert.deepEqual(exportedText('  AB', 'pre-wrap'), ['  AB'], 'Preserved spaces stay');
    ctx.getComputedStyle = originalGetComputedStyle;
    ctx.document.createRange = originalCreateRange;

    // Case 2: Large board (> 250 nodes) SVG export uses direct vector emitter without unsafe markup.
    downloaded = null;
    lastSerializedSvg = '';
    const svgResult = await ctx.renderGeneographSvgExport();
    assert.equal(svgResult.ok, true, 'Direct SVG export succeeds for large board');
    assert.equal(svgResult.blob.type, 'image/svg+xml', 'SVG file prepared');
    assert.ok(lastSerializedSvg.includes('viewBox='), 'SVG has valid viewBox');
    assert.ok(embeddedFonts, 'SVG carries the fonts of its text');
    assert.ok(lastSerializedSvg.includes('M 10 10 L 80 80'), 'Direct SVG includes vector connector paths');
    assert.ok(lastSerializedSvg.includes('>1901<'), 'Direct SVG includes relationship date text');
    assert.ok(lastSerializedSvg.includes('>GeneoGraph<') && lastSerializedSvg.includes('>geneograph.com<'),
        'Direct SVG signs off with the product name and address (#969)');
    assert.ok(!/<script|\son[a-z]+=/i.test(lastSerializedSvg), 'SVG output contains no script or inline event handlers');
    assert.ok(!lastSerializedSvg.includes('geneo-export-frame'), 'No frame unless one is chosen');

    // A frame and title go around the picture and badge (#970).
    const plain = ctx.geneoPngDimensions(1000, 600, 1);
    const framed = ctx.geneoPngDimensions(1000, 600, 1, { frame: 'gold', title: { text: 'Whiskerfield family', description: 'Since 1890', align: 'right' } });
    const { layout } = framed;
    assert.equal(layout.edge, Math.round(0.012 * Math.max(plain.width, plain.height + layout.band)), 'A moulding is thin and grows with the picture');
    assert.deepEqual([framed.width, framed.height], [plain.width + layout.edge * 2, plain.height + layout.band + layout.edge * 2]);
    assert.deepEqual([framed.boardLeft - plain.boardLeft, framed.boardTop, framed.badgeTop - plain.badgeTop],
        [layout.edge, layout.edge + layout.band, layout.edge + layout.band], 'The picture and badge keep their places inside');
    assert.equal(ctx.geneoPngDimensions(1000, 600, 1, { frame: 'line', title: null }).layout.edge, 16, 'Line frames keep a little paper around');
    const long = ctx.geneoPngDimensions(400, 300, 1, { frame: 'none', title: { text: 'W'.repeat(80), description: '', align: 'center' } }).layout;
    assert.ok(long.pictureWidth >= 80 * 8 + long.side * 2, 'A long title widens the picture rather than being cut');
    await ctx.renderGeneographSvgExport({ decoration: { frame: 'walnut', title: { text: 'Whiskerfield family', description: 'Since 1890', align: 'left' } } });
    assert.ok(lastSerializedSvg.includes('>Whiskerfield family<') && lastSerializedSvg.includes('>Since 1890<'), 'The title and description are drawn');
    assert.equal((lastSerializedSvg.match(/<linearGradient id="geneo-export-frame-/g) || []).length, 4, 'Four mitred rails');
    assert.equal((lastSerializedSvg.match(/fill="url\(#geneo-export-frame-/g) || []).length, 4);

    // A repeated photo is stored once at its own size; each copy keeps its fit, opacity and clip (#866).
    const PageImage = ctx.Image;
    ctx.Image = class { naturalWidth = 200; naturalHeight = 100; async decode() {} };
    const placed = [];
    const photoAt = (href, attributes) => Object.assign(
        ctx.geneoSvgElement('image', { href, x: 10, y: 20, width: 50, height: 50, ...attributes }),
        { replaceWith(copy) { placed.push(copy); } });
    const photos = [photoAt('data:a', { preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#c)' }),
        photoAt('data:b', {}), photoAt('data:a', { preserveAspectRatio: 'none', opacity: 0.5 })];
    let shared = null;
    await ctx.geneoSvgShareImages({ querySelectorAll: () => photos, prepend(defs) { shared = defs; } });
    assert.deepEqual(shared.children.map(image => ['id', 'href', 'width', 'height'].map(name => image.getAttribute(name)).join(' ')),
        ['geneo-export-photo-0 data:a 200 100'], 'A photo used once stays where it is');
    assert.deepEqual(placed.map(copy => [copy.getAttribute('clip-path'), copy.getAttribute('opacity'),
        copy.children[0].getAttribute('href'), copy.children[0].getAttribute('transform')].map(String)), [
        ['url(#c)', 'null', '#geneo-export-photo-0', 'translate(-15 20) scale(0.5 0.5)'],
        ['null', '0.5', '#geneo-export-photo-0', 'translate(10 20) scale(0.25 0.5)']
    ]);
    ctx.Image = PageImage;

    // Notes, places and group titles on a large canvas use their full layout in both formats (#866).
    const buildStage = ctx.geneoPngBuildStage, projectElement = ctx.geneoSvgProjectElement;
    const paintSvg = ctx.geneoPngPaintSvg;
    ctx.geneoPngPaintSvg = (_context, _element, clips) => drawnOps.push(clips ? 'textLayer' : 'shadow');
    const projected = [];
    ctx.geneoPngBuildStage = (nodes, _bounds, options) =>
    {
        assert.equal(options.connectors, false, 'lines are not laid out a second time');
        return Object.assign(new FakeElement('div'), { children: nodes.map(node => ({ dataset: { geneoNode: node.id } })) });
    };
    ctx.geneoSvgProjectElement = (_parent, element, origin) =>
    {
        projected.push([element.dataset.geneoNode, origin.left, origin.top]);
    };
    currentNodes = [...largeBoardNodes, { id: 'note', type: 'sticky', x: 10, y: 400, width: 200, height: 120 }];
    drawnOps.length = 0;
    assert.equal((await ctx.renderGeneographSvgExport()).ok, true);
    assert.deepEqual(projected, [['panel-bg', 200, 200], ['note', 200, 200]], 'SVG places them in canvas coordinates');
    projected.length = 0;
    assert.equal((await ctx.renderGeneographPngExport()).ok, true);
    assert.deepEqual(projected.map(([id]) => id), ['panel-bg', 'note'], 'PNG draws the same layout');
    assert.equal(drawnOps.filter(op => op === 'textLayer').length, 2);
    assert.ok(!drawnOps.some(op => op[0] === 'fallbackCard' && ['panel-bg', 'note'].includes(op[1])),
        'they no longer use the simplified card');
    ctx.geneoPngBuildStage = buildStage;
    ctx.geneoSvgProjectElement = projectElement;
    ctx.geneoPngPaintSvg = paintSvg;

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
    const fallbackResult = await ctx.renderGeneographPngExport();
    ctx.geneoPngMeasure = measureOrig;

    assert.equal(htmlToImageCalls, 1, 'Small board attempts htmlToImage first');
    assert.equal(fallbackResult.ok, true, 'RangeError fallback still exports PNG');
    assert.ok(
        drawnOps.some(op => Array.isArray(op) && op[0] === 'setTransform' && op[5] < 0),
        'Fallback adjusts worldOriginX/Y from stage-local bounds cleanly'
    );

    // Case 4: an edit while the export waits for fonts and images stops the export
    // before download instead of mixing board revisions.
    currentNodes = largeBoardNodes;
    currentConnections = [{ id: 'c1' }];
    for (const run of [ctx.renderGeneographPngExport, ctx.renderGeneographSvgExport])
    {
        downloaded = null;
        ctx.loadGeneographCardFonts = async () => { board.modifiedAt = `edited-${Math.random()}`; };
        const result = await run();
        assert.equal(result.ok, false, 'Export stops when the board changes');
        assert.equal(result.messageKey, 'export.errors.changed');
        assert.equal(result.blob, undefined, 'No mixed-revision file is returned');
    }
    console.log('Direct-canvas PNG export tests passed.');
}

runTest().catch(error =>
{
    console.error(error);
    process.exit(1);
});
