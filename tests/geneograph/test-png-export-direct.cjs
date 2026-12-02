'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
                drawImage() { drawnOps.push('drawImage'); },
                measureText: text => ({ width: String(text || '').length * 8 })
            };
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
        XMLSerializer: class
        {
            serializeToString()
            {
                return '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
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
        t: str => str,
        icon: { logo: '<svg></svg>' },
        showToast(msg)
        {
            toastMessage = msg;
        },
        showActionToast() {},
        hideToast() {},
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
        localizeUI() {},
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
            querySelectorAll: () => []
        }
    });

    vm.runInContext(exportSrc, ctx);

    // Case 1: Large board (> 250 nodes) bypasses htmlToImage completely and paints panel -> connectors -> cards.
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
    await ctx.runGeneographPngExport();
    assert.equal(htmlToImageCalls, 0, 'Large board must not call htmlToImage.toCanvas');
    // encodeURIComponent is only called once for the small GeneoGraph attribution SVG logo.
    assert.equal(encodeCalls, 1, 'Large board must only serialize the small attribution logo SVG');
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
    const high = vm.runInContext('GENEO_PNG_HIGH_PROFILE', ctx);
    assert.equal(ctx.geneoPngOutputScale(4000, 2000, 'Created with GeneoGraph', high), 4,
        'High resolution requests the full scale beyond Standard PNG capacity');
    assert.equal(ctx.geneoSvgRasterSource('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    assert.throws(() => ctx.geneoSvgRasterSource('https://example.test/image.png'));
    assert.throws(() => ctx.geneoSvgRasterSource('data:image/svg+xml;base64,AAAA'));

    // Case 2: Small board throwing RangeError inside htmlToImage.toCanvas falls back cleanly to direct canvas.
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

    console.log('Direct-canvas PNG export tests passed.');
}

runTest().catch(error =>
{
    console.error(error);
    process.exit(1);
});
