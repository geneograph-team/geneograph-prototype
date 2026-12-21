'use strict';

const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourceSection = require('./source-section.cjs');

const pixiSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-pixi.js'),
    'utf8'
) + sourceSection.paintOrder;
const sceneSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-scene.js'),
    'utf8'
);
const presentationSrc = fs.readFileSync(
    path.join(__dirname, '../../src/shared/scene-presentation.js'),
    'utf8'
);

class FakeContainer
{
    constructor()
    {
        this.children = [];
        this.position = {
            x: 0,
            y: 0,
            set(x, y)
            {
                this.x = x;
                this.y = y;
            }
        };
        this.scale = {
            k: 1,
            set(k)
            {
                this.k = k;
            }
        };
        this.alpha = 1;
        this.visible = true;
        this.zIndex = 0;
        this.parent = null;
    }

    addChild(...items)
    {
        for (const item of items)
        {
            item.parent = this;
            this.children.push(item);
        }
    }

    addChildAt(item, index)
    {
        item.parent = this;
        this.children.splice(index, 0, item);
    }

    getChildIndex(item)
    {
        return this.children.indexOf(item);
    }

    removeChild(item)
    {
        this.children = this.children.filter(c => c !== item);
        item.parent = null;
    }

    removeChildren()
    {
        const children = [...this.children];
        children.forEach(child => this.removeChild(child));
        return children;
    }

    destroy()
    {
        this.parent?.removeChild(this);
    }
}

class FakeGraphics extends FakeContainer
{
    constructor(sharedCtx = null)
    {
        super();
        this.sharedCtx = sharedCtx;
        this.ops = [];
    }

    clear()
    {
        this.ops.push(['clear']);
        return this;
    }

    moveTo(x, y)
    {
        this.ops.push(['moveTo', x, y]);
        return this;
    }

    lineTo(x, y)
    {
        this.ops.push(['lineTo', x, y]);
        return this;
    }

    quadraticCurveTo(cx, cy, x, y)
    {
        this.ops.push(['quadraticCurveTo', cx, cy, x, y]);
        return this;
    }

    roundRect(x, y, w, h, r)
    {
        this.ops.push(['roundRect', x, y, w, h, r]);
        return this;
    }

    rect(x, y, w, h)
    {
        this.ops.push(['rect', x, y, w, h]);
        return this;
    }

    ellipse(cx, cy, rx, ry)
    {
        this.ops.push(['ellipse', cx, cy, rx, ry]);
        return this;
    }

    circle(cx, cy, r)
    {
        this.ops.push(['circle', cx, cy, r]);
        return this;
    }

    poly(pts)
    {
        this.ops.push(['poly', pts]);
        return this;
    }

    fill(opts)
    {
        this.ops.push(['fill', opts]);
        return this;
    }

    stroke(opts)
    {
        this.ops.push(['stroke', opts]);
        return this;
    }
}

class FakeGraphicsContext extends FakeGraphics {}

class FakeBitmapText extends FakeContainer
{
    constructor(opts)
    {
        super();
        this.text = opts.text;
        this.style = opts.style;
        this.roundPixels = Boolean(opts.roundPixels);
        this.autoGenerateMipmaps = opts.autoGenerateMipmaps;
        this.resolution = opts.resolution;
        this.width = 40;
        this.height = 18;
        this.anchor = { set() {} };
    }
}

let destroyedPortraitTextures = 0;
class FakeSprite extends FakeContainer
{
    constructor(texture)
    {
        super();
        this.texture = texture;
    }

    setSize(width, height)
    {
        this.width = width;
        this.height = height;
    }
}

const canvasEl = {
    style: {},
    hidden: false,
    listeners: {},
    parentNode: null,
    className: '',
    setAttribute() {},
    addEventListener(type, fn)
    {
        this.listeners[type] = fn;
    },
    remove()
    {
        this.parentNode = null;
    }
};

let lastInitOpts = null;
let destroyedApps = 0;
let renderedFrames = 0;
let fontInstallCount = 0;
let installedFont = null;
let computedStyleCalls = 0;
let themeAttr = 'light';
let currentSearch = '';

class FakeApplication
{
    constructor()
    {
        this.stage = new FakeContainer();
        this.canvas = canvasEl;
        this.renderer = {
            resolution: 1,
            resize(w, h)
            {
                canvasEl.lastResize = [w, h];
                canvasEl.style.width = `${w}px`;
                canvasEl.style.height = `${h}px`;
            }
        };
    }

    async init(opts)
    {
        lastInitOpts = opts;
    }

    render()
    {
        renderedFrames++;
    }

    destroy()
    {
        destroyedApps++;
    }
}

function makeScene(nodes, connectionEntries, boardId = 'b1')
{
    const boardSpace = {
        firstChild: null,
        children: [],
        insertBefore(el, ref)
        {
            el.parentNode = this;
            if (!this.children.includes(el))
            {
                const idx = ref ? this.children.indexOf(ref) : -1;
                if (idx >= 0) this.children.splice(idx, 0, el);
                else this.children.push(el);
            }
            this.firstChild = this.children[0] || null;
        }
    };
    const stage = {
        classList: { contains: () => false },
        parentNode: boardSpace,
        firstChild: null,
        insertBefore(el)
        {
            el.parentNode = this;
        },
        closest: () => null,
        contains: () => true,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        setAttribute() {},
        isConnected: true
    };
    boardSpace.children.push(stage);
    boardSpace.firstChild = stage;
    return {
        diagram: { id: boardId, nodes },
        board: { id: boardId, modifiedAt: '2026-11-30T10:00:00Z' },
        stage,
        wrap: {
            clientWidth: 800,
            clientHeight: 600,
            scrollLeft: 0,
            scrollTop: 0,
            addEventListener() {},
            removeEventListener() {}
        },
        cards: new Map(),
        cardOrder: new Map(nodes.map((n, idx) => [n.id, idx])),
        cardPaintCache: new Map(),
        connectionEntries,
        edges: { query: () => [] },
        nodes: { set() {}, query: () => [] },
        frame: {
            requests: 0,
            request()
            {
                this.requests++;
            },
            cancel() {},
            flush() {}
        }
    };
}

const n1 = { id: 'n1', type: 'note', title: 'Alpha', x: 0, y: 0, width: 100, height: 50 };
const n2 = { id: 'n2', type: 'shape', shapeKind: 'ellipse', title: 'Münster', x: 150, y: 0, width: 100, height: 60 };
const n3 = { id: 'n3', type: 'drawing', x: 300, y: 0, width: 80, height: 40 };
const conns = [{ key: 'e1', stroke: { path: 'M 0 0 L 20 20', color: '#8899aa', width: 2 } }];

const runtime = {
    bounds: { left: 0, top: 0, width: 1000, height: 1000 },
    objectHighlight: 'none',
    sceneVisibility: null
};

// Board display owners return stored text in these English-only renderer harnesses.
const geneoDisplayOwnerStubs = {
    geneoStrokeDash: pattern => pattern === 'dashed' ? [8, 7] : [],
    geneoText: key => key,
    geneoBoardSampleText: (_collection, _item, _field, value) => String(value ?? ''),
    geneoNodeDisplayText: node => String(node?.text || ''),
    geneoNodeTextSource: node => ({ text: String(node?.text || ''), textFormat: node?.textFormat || '', textDelta: node?.textDelta || null }),
    geneoHasFormattedText: node => Boolean(node?.textDelta?.ops?.some(op => Object.keys(op.attributes || {}).length)),
    geneoPersonDisplayNames: person => ({ first: '', middle: '', last: '', maiden: '', ...(person?.names || {}) })
};

const ctx = vm.createContext({
    GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
    URLSearchParams,
    Path2D: undefined,
    performance: { now: () => 0 },
    location: {
        get search()
        {
            return currentSearch;
        }
    },
    document: {
        activeElement: null,
        documentElement: {
            getAttribute: attr => (attr === 'data-theme' ? themeAttr : null)
        },
        createElement: () => ({
            width: 1,
            height: 1,
            style: {},
            hidden: false,
            setAttribute() {},
            addEventListener() {},
            remove() {},
            getContext: () => ({
                fillStyle: '#000',
                isPointInStroke: () => true,
                drawImage() {},
                measureText: () => ({ fontBoundingBoxAscent: 97, fontBoundingBoxDescent: 24 }),
                isContextLost: () => false,
                resetTransform() {},
                clearRect() {},
                setTransform() {},
                roundRect() {},
                save() {},
                restore() {},
                beginPath() {},
                setLineDash() {},
                fill() {},
                stroke() {}
            })
        }),
        body: { appendChild() {} }
    },
    getComputedStyle: () =>
    {
        computedStyleCalls++;
        return { getPropertyValue: () => (themeAttr === 'dark' ? '#49b583' : '#2b7a58') };
    },
    state: { theme: 'light', geneoZoom: 20 },
    PIXI: {
        Application: FakeApplication,
        Container: FakeContainer,
        Graphics: FakeGraphics,
        GraphicsContext: FakeGraphicsContext,
        BitmapText: FakeBitmapText,
        Text: FakeBitmapText,
        Sprite: FakeSprite,
        ImageSource: class FakeImageSource
        {
            constructor(opts)
            {
                this.opts = opts;
            }
        },
        Texture: class FakeTexture
        {
            constructor(opts)
            {
                this.source = opts?.source || null;
            }
            destroy()
            {
                destroyedPortraitTextures++;
            }
            static from()
            {
                return new FakeTexture();
            }
        },
        BitmapFont: {
            install(opts)
            {
                installedFont = opts;
                fontInstallCount++;
            },
            uninstall()
            {
                installedFont = null;
            }
        }
    },
    geneoCanvasRuntime: runtime,
    geneoSelectedNodeIdSet: () => new Set(['n1']),
    geneoSelectedConnectionIdSet: () => new Set(['e1']),
    geneoNodeEffectiveVisible: () => true,
    geneoOrderedBoardNodes: nodes => nodes,
    geneoObjectPaintOrder: () => 20,
    geneoDrawingWorldPoints: node => [{ x: node.x, y: node.y }, { x: node.x + 20, y: node.y + 15 }, { x: node.x + 40, y: node.y + 5 }],
    geneoResolveVisibleNodeAppearance: node => ({
        fill: { color: '#334455', enabled: true },
        stroke: { color: '#667788', enabled: true },
        text: { color: '#ffffff', enabled: true },
        strokeWidth: 2,
        strokePattern: node.id === 'n2' ? 'dashed' : 'solid'
    }),
    geneoPaintCssColor: paint => paint?.color || '#334455',
    geneoEffectiveNodeShadow: node => node.id !== 'n3',
    GENEO_SHADOW_LAYERS: vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-shadow.js'), 'utf8') + ';GENEO_SHADOW_LAYERS'),
    geneoNodeLinkStatus: () => null,
    geneoNodeCornerRadius: () => 6,
    normalizeGeneographShapeKind: kind => kind || 'rectangle',
    ...geneoDisplayOwnerStubs,
    geneoNodeTitle: node => node.title || node.id,
    selectedGeneographDiagram: () => runtime.sceneVisibility?.diagram,
    selectedGeneographBoard: () => runtime.sceneVisibility?.board,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
});

vm.runInContext(presentationSrc, ctx);
vm.runInContext(pixiSrc, ctx);
vm.runInContext(sceneSrc, ctx);

// Without a fill, only the dashes may be stroked: a leftover outline would cover their gaps (#868).
{
    const paint = new Function(
        `${sourceSection(pixiSrc, 'strokeDashedPolyline', 'buildShapeBorderPoints')}
        const parseCssColor = value => value;
        const buildShapeBorderPoints = (shape, w, h) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }];
        ${sourceSection(pixiSrc, 'paintImageBackground', 'syncBoardImage')}
        return paintImageBackground;`)();
    const outlines = (alpha, dash) =>
    {
        const graphic = new ctx.PIXI.Graphics();
        paint(graphic, { width: 200, height: 100 },
            { radius: 8, dash, fillColor: { color: 0, alpha }, strokeColor: { color: 0, alpha: 1 }, strokeEnabled: true, strokeWidth: 12 }, {});
        return graphic.ops.filter(op => op[0] === 'roundRect').length;
    };
    assert.equal(outlines(0, [48, 36]), 0, 'a dashed image border without a fill has no solid outline');
    assert.equal(outlines(1, [48, 36]), 1, 'a filled image still paints its background');
    assert.equal(outlines(0, []), 1, 'a solid image border keeps its outline');
}

// Enabled by default when PIXI.Application exists; missing PIXI disables safely for DOM/SVG fallback.
assert.equal(ctx.GeneoPixiRenderer.isEnabled(), true, 'PixiJS enabled by default when PIXI.Application exists');
const savedPixi = ctx.PIXI;
ctx.PIXI = undefined;
assert.equal(ctx.GeneoPixiRenderer.isEnabled(), false, 'Missing global PIXI disables PixiJS');
ctx.PIXI = savedPixi;

const scene = makeScene([n1, n2, n3], conns, 'board-1');
runtime.sceneVisibility = scene;

// Before async WebGL init resolves, scene functions return false while awaiting WebGL initialization.
assert.equal(
    ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()),
    false,
    'geneoPresentObjectCanvases returns false while PIXI initializes asynchronously'
);
assert.equal(scene.canvasUnavailable, true);
assert.equal(scene.canvasCards.size, 0);

setImmediate(async () =>
{
    assert.equal(ctx.GeneoPixiRenderer.getStatus(scene).ready, true, 'Pixi renderer initializes asynchronously');
    assert.equal(ctx.GeneoPixiRenderer.getStatus(scene).worldRenderGroup, false, 'World render groups remain disabled');
    assert.equal(lastInitOpts.autoDensity, false, 'autoDensity disabled so world CSS resize stays intact');
    assert.deepEqual([...lastInitOpts.preference], ['webgl'], 'WebGL-only preference array prevents silent WebGPU/Canvas2D fallback');
    assert.equal(lastInitOpts.preferWebGLVersion, 2, 'WebGL2 version requested');

    // Batched scene pass triggers only 1 app.render() for both cards + edges.
    const visibleAll = [{ key: 'n1', node: n1 }, { key: 'n2', node: n2 }, { key: 'n3', node: n3 }];
    const rendersBefore = renderedFrames;
    assert.equal(ctx.GeneoPixiRenderer.beginScenePass(scene), true);
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set()), true);
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), true);
    assert.equal(renderedFrames, rendersBefore, 'Scene pass defers app.render() until endScenePass');
    assert.equal(ctx.GeneoPixiRenderer.endScenePass(scene, { x: 0, y: 0, k: 0.2 }), true);
    assert.equal(renderedFrames, rendersBefore + 1, 'endScenePass renders once per scene pass');
    assert.equal(fontInstallCount, 0, 'native Text does not build a board-wide glyph atlas');
    assert.ok(scene.edgeHitContext && typeof scene.edgeHitContext.isPointInStroke === 'function', 'Hit context prepared for edge picking');

    // Retained cards, dashed border (n2), shadow (n1, n2), and drawing (n3) built without errors.
    assert.equal(scene._pixi.cardViews.size, 3);
    const n2Container = scene._pixi.cardViews.get('n2').container;
    assert.equal(n2Container.visible, true);

    // Off-screen card hidden via visible=false and retained in cardViews.
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 20, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.equal(scene._pixi.cardViews.size, 3);
    assert.equal(n2Container.visible, false);

    // Re-entering viewport reuses retained Container without BitmapFont reinstall.
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set()), true);
    assert.equal(scene._pixi.cardViews.get('n2').container, n2Container);
    assert.equal(n2Container.visible, true);
    assert.equal(fontInstallCount, 0);

    const n1Container = scene._pixi.cardViews.get('n1').container;
    // Geometry edit invalidates only edited node via geneoUpdateSceneGeometry.
    ctx.geneoUpdateSceneGeometry([n1]);
    assert.equal(scene._pixi.cardViews.get('n1').dirty, true);
    assert.equal(scene._pixi.cardViews.get('n2').dirty, false);

    // Clearing cardPaintCache triggers rebuild of cached cards when board settings change.
    scene.cardPaintCache.clear();
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.equal(scene._pixi.cardViews.get('n1').dirty, false);
    assert.equal(scene._pixi.cardViews.get('n1').container, n1Container, 'dirty updates retain the keyed view');

    // Theme change updates selection color once.
    const callsBeforeTheme = computedStyleCalls;
    themeAttr = 'dark';
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.equal(computedStyleCalls, callsBeforeTheme + 1);

    // Sidebar resize mutating clientWidth mounts canvas on unscaled boardSpace host at viewport size.
    scene.wrap.clientWidth = 520;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.equal(canvasEl.parentNode, scene.stage.parentNode);
    assert.equal(canvasEl.style.width, '520px');
    assert.equal(canvasEl.style.height, '600px');
    assert.equal(canvasEl.style.transform, 'none');
    assert.equal(canvasEl.style.zIndex, '1');

    // At 0% zoom (k = 0.1) with collapsed sidebar, CSS width stays viewport-sized without CSS transform scaling.
    scene.wrap.clientWidth = 1920;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.1 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.equal(canvasEl.style.width, '1920px');
    assert.equal(canvasEl.style.transform, 'none');

    // At a fractional screen scale the canvas draws the exact pixel box the browser reports (#1078).
    let reportCanvasPixels = null;
    ctx.ResizeObserver = class
    {
        constructor(callback) { reportCanvasPixels = callback; }
        observe() {}
        disconnect() {}
    };
    ctx.devicePixelRatio = 1.25;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.1 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.deepEqual(canvasEl.lastResize, [1920, 600], 'the rounded size is used until the browser reports its box');
    reportCanvasPixels([{
        devicePixelContentBoxSize: [{ inlineSize: 2399, blockSize: 751 }],
        contentBoxSize: [{ inlineSize: 1920, blockSize: 600 }]
    }]);
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.1 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.deepEqual(canvasEl.lastResize, [2399 / 1.25, 751 / 1.25]);
    assert.equal(canvasEl.style.width, '1920px', 'the CSS box stays the viewport size');
    delete ctx.devicePixelRatio;
    delete ctx.ResizeObserver;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.1 }, [{ key: 'n1', node: n1 }], new Set()), true);
    assert.deepEqual(canvasEl.lastResize, [1920, 600]);

    // Fractional zoom (k = 0.15) mounts cleanly, and panelsLayer paints visible panel underlays below edges & cards.
    const panelNode = { id: 'pan-1', type: 'panel', order: 1, x: -20, y: -20, width: 320, height: 220, visible: true };
    scene.cardOrder.set('pan-1', 0);
    scene.cardPaintCache.set('pan-1', {
        node: panelNode,
        fillColor: 'rgba(24, 33, 31, 0.68)',
        strokeColor: '#3a4a45',
        strokeEnabled: true,
        strokeWidth: 1,
        dash: [],
        shadowEnabled: false,
        radius: 8,
        shape: 'rectangle'
    });
    assert.equal(ctx.GeneoPixiRenderer.beginScenePass(scene), true);
    assert.equal(ctx.GeneoPixiRenderer.presentCards(scene, { x: 0, y: 0, k: 0.15 }, [{ z: 20, entries: [{ key: 'n1', node: n1 }] }]), true);
    assert.equal(ctx.GeneoPixiRenderer.presentPanels(scene, { x: 0, y: 0, k: 0.15 }, [{ key: 'pan-1', node: panelNode }]), true);
    assert.equal(ctx.GeneoPixiRenderer.endScenePass(scene, { x: 0, y: 0, k: 0.15 }), true);
    const shared = scene._pixi.shared;
    assert.ok(shared.panelsLayer, 'panelsLayer created on Pixi world');
    assert.equal(shared.world.children.indexOf(shared.panelsLayer), 0, 'panelsLayer sits beneath edgesLayer and cardsLayer');
    assert.ok(shared.world.children.indexOf(shared.panelsLayer) < shared.world.children.indexOf(shared.edgesLayer));
    assert.ok(shared.world.children.indexOf(shared.edgesLayer) < shared.world.children.indexOf(shared.cardsLayer));
    assert.equal(ctx.GeneoPixiRenderer.getActivePanelKeys(scene).has('pan-1'), true);

    // WebGL context loss clears canvas sets and panel underlay keys; restores on recovery.
    canvasEl.listeners.webglcontextlost({ preventDefault() {} });
    assert.equal(ctx.GeneoPixiRenderer.ensureReady(scene), false);
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set()), false);
    assert.equal(scene.canvasUnavailable, true, 'scene.canvasUnavailable signals unavailable state while WebGL context is lost');
    assert.equal(scene.canvasCards.size, 0, 'canvasCards cleared while WebGL context is lost');
    assert.equal(ctx.GeneoPixiRenderer.getActivePanelKeys(scene)?.size || 0, 0, 'activePanelKeys cleared while WebGL context is lost');
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), false);
    assert.equal(scene.edgeCanvasUnavailable, true);
    assert.equal(scene.canvasEdges.size, 0);

    canvasEl.listeners.webglcontextrestored();
    assert.equal(ctx.GeneoPixiRenderer.ensureReady(scene), true);
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), true);

    // Disposing scene keeps PIXI.Application persistent; second board reparents canvas & resets styleCache cleanly.
    const firstChunkGraphics = scene._pixi.edgeChunks.get('0,0#0').graphics;
    ctx.geneoDisposeSceneVisibility();
    assert.equal(destroyedApps, 0);
    assert.equal(scene._pixi, null);

    const scene2 = makeScene([n1, n2], [{ key: 'e1', stroke: { path: 'M 0 0 L 20 20', color: '#8899aa', width: 2 } }], 'board-1');
    runtime.sceneVisibility = scene2;
    canvasEl.style.left = '999px';
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set()), true);
    assert.equal(canvasEl.parentNode, scene2.stage.parentNode, 'canvas reparented onto new board host');
    assert.equal(canvasEl.style.left, '0px', 'reparenting resets stale styleCache entries');
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 0.2 }, [{ entries: scene2.connectionEntries }]), true);
    assert.equal(destroyedApps, 0);
    assert.equal(scene2._pixi.edgeChunks.get('0,0#0').graphics, firstChunkGraphics, 'Unchanged strokes reuse edgeChunk across boardRender');

    // Changed stroke rebuilds edge chunk cleanly.
    scene2.connectionEntries = [{ key: 'e1', stroke: { path: 'M 0 0 L 80 80', color: '#8899aa', width: 2 } }];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 0.2 }, [{ entries: scene2.connectionEntries }]), true);
    assert.notEqual(scene2._pixi.edgeChunks.get('0,0#0').graphics, firstChunkGraphics);

    // Every arrowhead change repaints, including Start to End, which keeps one arrow.
    const arrowEnds = { none: null, start: [{ x: 0, y: 0, ux: -1, uy: 0 }], end: [{ x: 80, y: 0, ux: 1, uy: 0 }] };
    arrowEnds.both = [...arrowEnds.start, ...arrowEnds.end];
    const paintArrows = arrowStyle =>
    {
        scene2.connectionEntries = [{ key: 'e1', stroke: { path: 'M 0 0 L 80 0', color: '#8899aa', width: 2,
            arrows: arrowEnds[arrowStyle], arrowStyle } }];
        assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 0.2 }, [{ entries: scene2.connectionEntries }]), true);
        return scene2._pixi.edgeChunks.get('0,0#0').graphics;
    };
    for (const from of Object.keys(arrowEnds))
        for (const to of Object.keys(arrowEnds))
        {
            const before = paintArrows(from);
            assert.equal(paintArrows(to) === before, from === to, `arrowheads ${from} to ${to}`);
        }

    const routes = Array.from({ length: 129 }, (_, index) => ({
        key: 'route-' + index, stroke: { path: 'M 0 0 L 10 10', color: '#666666', width: 2 }
    }));
    scene2.connectionEntries = routes;
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: routes }]), true);
    const firstBatch = scene2._pixi.edgeChunks.get('0,0#0').graphics;
    const secondBatch = scene2._pixi.edgeChunks.get('0,0#128').graphics;
    const moved = routes.slice();
    moved[0] = { ...moved[0], stroke: { ...moved[0].stroke, path: 'M 0 0 L 20 20' } };
    scene2.connectionEntries = moved;
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: moved }]), true);
    assert.notEqual(scene2._pixi.edgeChunks.get('0,0#0').graphics, firstBatch);
    assert.equal(scene2._pixi.edgeChunks.get('0,0#128').graphics, secondBatch, 'a local move retains the unrelated connector batch');

    // Lines are batched by canvas area: a change in one area keeps another area's batch (#1009).
    const far = { key: 'far', stroke: { path: 'M 5000 5000 L 5010 5010', color: '#666666', width: 2 } };
    scene2.connectionEntries = [moved[0], far];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: scene2.connectionEntries }]), true);
    const farBatch = scene2._pixi.edgeChunks.get('2,2#0').graphics;
    scene2.connectionEntries = [{ ...moved[0], stroke: { ...moved[0].stroke, path: 'M 0 0 L 30 30' } }, far];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: scene2.connectionEntries }]), true);
    assert.equal(scene2._pixi.edgeChunks.get('2,2#0').graphics, farBatch, 'a change in one area keeps the batch of another area');

    // Selected lines are outlined under the line, including lines the runs leave out
    // because they are being worked on, and follow a changed route.
    const outline = scene2._pixi.shared.edgeOutlineLayer;
    const outlined = () =>
    {
        const ops = outline.ops.slice(outline.ops.findLastIndex(op => op[0] === 'clear'));
        return ops.filter(op => op[0] === 'lineTo').map(op => op[1]);
    };
    const selectedLines = new Set(['bus-a', 'bus-b']);
    const previousSelectedLines = ctx.geneoSelectedConnectionIdSet;
    ctx.geneoSelectedConnectionIdSet = () => selectedLines;
    const line = (key, x, extra = {}) => ({ key, stroke: { path: `M 0 0 L ${x} 0`, color: '#d9e5e1', width: 4 }, ...extra });
    const family = [line('bus:bus-a,bus-b', 30, { busIds: ['bus-a', 'bus-b'] }), line('bus-a', 10), line('bus-b', 20)];
    const paintFamily = entries =>
    {
        scene2.connectionEntries = entries;
        assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: [entries[1]] }]), true);
        return outlined();
    };
    assert.deepEqual(paintFamily(family), [30, 10, 20], 'the shared line and every selected branch are outlined');
    assert.deepEqual(paintFamily([family[0], line('bus-a', 15), family[2]]), [30, 15, 20], 'the outline follows a moved line');
    selectedLines.delete('bus-b');
    assert.deepEqual(paintFamily(family), [10], 'one selected branch is outlined without the shared line or its siblings');
    const outlineAlphas = () => outline.ops.slice(outline.ops.findLastIndex(op => op[0] === 'clear'))
        .filter(op => op[0] === 'stroke').map(op => op[1].alpha);
    scene2.hoverEdge = 'bus-b';
    assert.deepEqual(paintFamily(family), [10, 20], 'hovering a branch previews only that branch');
    assert.deepEqual(outlineAlphas(), [1, .5], 'a preview is lighter than the selection');
    scene2.hoverEdge = 'bus:bus-a,bus-b';
    assert.deepEqual(paintFamily(family), [30, 10, 20], 'hovering the shared line previews all of its branches');
    scene2.hoverEdge = null;
    assert.deepEqual(paintFamily(family), [10], 'leaving the line clears the preview');
    assert.ok(scene2._pixi.shared.world.children.indexOf(outline)
        < scene2._pixi.shared.world.children.indexOf(scene2._pixi.shared.edgesLayer), 'outlines sit under the lines');

    // Lines raised over a lower object are painted among the objects, right after it (#1090).
    selectedLines.clear();
    selectedLines.add('raised');
    const { cardsLayer, edgesLayer, raisedOutlines } = scene2._pixi.shared;
    const paintRaised = raisedLines =>
    {
        scene2.raisedLines = new Map(raisedLines);
        const label = { text: '1901', midpoint: { x: 5, y: 0 } };
        scene2.connectionEntries = [line('low', 10), line('raised', 20, { dateLabel: label })];
        assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: scene2.connectionEntries }]), true);
        return [...scene2._pixi.edgeChunks.values()].map(chunk => [chunk.graphics.parent === cardsLayer ? 'objects' : 'lines',
            chunk.slice.map(entry => entry.key).join(), chunk.graphics.zIndex]);
    };
    const [low, raisedChunk] = paintRaised([['raised', 3]]);
    assert.deepEqual(low, ['lines', 'low', 0], 'a line with nothing to cover stays under all objects');
    assert.deepEqual(raisedChunk.slice(0, 2), ['objects', 'raised']);
    assert.ok(raisedChunk[2] > 3 && raisedChunk[2] < 4, 'a raised line is above its object and below the next one');
    const raisedOutline = raisedOutlines.get(3);
    assert.ok(raisedOutline.parent === cardsLayer && raisedOutline.zIndex > 3 && raisedOutline.zIndex < raisedChunk[2],
        'its selection outline is between the object and the line');
    const raisedLabel = scene2._pixi.edgeLabelViews.get('raised').container;
    assert.ok(raisedLabel.parent === cardsLayer && raisedLabel.zIndex > raisedChunk[2] && raisedLabel.zIndex < 4, 'its date stays with it');
    assert.deepEqual(paintRaised([]), [['lines', 'low,raised', 0]], 'without lower objects the lines are one batch again');
    assert.equal(raisedOutlines.size, 0);
    assert.equal(scene2._pixi.edgeLabelViews.get('raised').container.parent, edgesLayer);

    // While objects are dragged, raised lines keep their place, moved as drawn or redrawn.
    scene2.raisedLines = new Map([['raised', 3], ['bent', 3]]);
    const before = [line('raised', 20), line('bent', 30)];
    scene2.edgeTranslation = { base: new Map(before.map(entry => [entry.key, entry.stroke])), nodeIds: new Set(), dx: 5, dy: 0 };
    scene2.connectionEntries = [{ key: 'raised', stroke: { ...before[0].stroke, path: 'M 5 0 L 25 0' } }, line('bent', 35)];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, [{ entries: scene2.connectionEntries }]), true);
    const { moving, dynamic } = scene2._pixi.shared.edgeGesture;
    for (const drawings of [moving, dynamic])
    {
        assert.deepEqual([...drawings.keys()], [3]);
        assert.ok(drawings.get(3).parent === cardsLayer && drawings.get(3).zIndex > 3 && drawings.get(3).zIndex < 4);
    }
    assert.equal(moving.get(3).position.x, 5, 'a line that only shifts is moved, not redrawn');
    scene2.edgeTranslation = null;

    // Raised lines are among the objects, so a canvas without lines must drop them itself.
    assert.equal(paintRaised([['raised', 3]]).length, 2);
    const raisedGraphics = [...scene2._pixi.edgeChunks.values()].map(chunk => chunk.graphics)
        .find(graphics => graphics.parent === cardsLayer);
    scene2.raisedLines = new Map();
    scene2.connectionEntries = [];
    ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, []);
    const presentObjects = runs => assert.equal(ctx.GeneoPixiRenderer.presentCards(scene2, { x: 0, y: 0, k: 1 }, runs), true);
    presentObjects([{ z: 20, entries: [{ key: 'n1', node: n1 }] }]);
    assert.equal(cardsLayer.visible, true, 'the objects are shown');
    assert.equal(scene2._pixi.edgeChunks.size, 0, 'no line of the previous canvas is left');
    assert.ok(!cardsLayer.children.includes(raisedGraphics), 'no line is left among the objects');
    presentObjects([]);
    paintFamily(family);
    ctx.geneoSelectedConnectionIdSet = previousSelectedLines;

    // Person nameFont ('650 15px system-ui') parses the px size (15), never the weight (650).
    const pNode = { id: 'p-node', type: 'person', x: 0, y: 0, width: 220, height: 90 };
    scene2.cardOrder.set('p-node', 99);
    scene2.cardPaintCache.set('p-node', {
        node: pNode,
        person: { id: 'p1' },
        fillColor: '#ffffff',
        strokeColor: '#334455',
        strokeEnabled: true,
        strokeWidth: 1,
        dash: [],
        shadowEnabled: true,
        radius: 6,
        shape: 'rectangle',
        personInfo: {
            showPhoto: false,
            align: 'center',
            nameX: 110,
            nameY: 45,
            available: 190,
            textColor: '#111111',
            nameFont: '650 15px system-ui',
            nameText: 'Augustus Whiskerfield'
        }
    });
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 0.2 }, [{ key: 'p-node', node: pNode }], new Set()), true);
    const personContainer = scene2._pixi.cardViews.get('p-node').container;
    const personText = personContainer.children.find(child => child instanceof FakeBitmapText && child.text === 'Augustus Whiskerfield');
    assert.ok(personText, 'Person card BitmapText rendered');
    assert.equal(personText.style.fontSize, 15, 'Person card nameFont parses 15px instead of font weight 650');

    const cardDescriptor = scene2.cardPaintCache.get('p-node');
    const personInfo = { ...cardDescriptor.personInfo, showPhoto: true, avatarSize: 64, avatarRadius: 6,
        avatarX: 10, avatarY: 10, avatarFill: '#cccccc', avatarInk: '#000000', initials: 'AW' };
    const presentPortrait = info =>
    {
        scene2.cardPaintCache.set('p-node', { ...cardDescriptor, personInfo: info });
        assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: .2 },
            [{ key: 'p-node', node: pNode }], new Set()), true);
        return scene2._pixi.cardViews.get('p-node');
    };
    const thumbnail = presentPortrait({ ...personInfo, nameText: 'Augustus' });
    thumbnail.portrait.publish({ src: 'blob:portrait' });
    const sprite = thumbnail.portrait.layer.children[0];
    const background = thumbnail.container.children[0];
    const compact = presentPortrait({ ...personInfo, nameText: 'Augustus W.', semanticYears: '1900 – 1970', showYears: true });
    assert.equal(compact, thumbnail, 'the semantic transition patches the existing card view');
    assert.equal(compact.container.children[0], background, 'the card background is retained');
    assert.equal(compact.nameLabel, personText, 'the name uses the original text node');
    assert.equal(compact.container, personContainer, 'the semantic transition preserves the card container');
    assert.equal(compact.portrait, thumbnail.portrait, 'the semantic transition preserves the portrait target');
    assert.equal(compact.portrait.layer.children[0], sprite, 'the loaded portrait stays mounted');
    assert.equal(destroyedPortraitTextures, 0);

    const imageNode = { id: 'moved-image', type: 'image', x: 0, y: 0, width: 200, height: 100 };
    scene2.cardOrder.set(imageNode.id, 100);
    const imageEntry = { key: imageNode.id, node: imageNode };
    const drawImageCard = () =>
    {
        scene2.cardPaintCache.set(imageNode.id, { ...cardDescriptor, personInfo: null, imageOpacity: .8 });
        ctx.GeneoPixiRenderer.markNodesDirty(scene2, [imageNode]);
        assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 1 }, [imageEntry], new Set()), true);
        return scene2._pixi.cardViews.get(imageNode.id);
    };
    const imageView = drawImageCard();
    imageView.portrait.publish({ src: 'blob:image-original' });
    const [imageSprite, imageMask] = imageView.portrait.layer.children;
    const imageTexture = imageSprite.texture;
    imageNode.x = 37;
    assert.equal(drawImageCard(), imageView);
    assert.equal(imageView.container.position.x, 37);
    imageNode.width = 300;
    assert.equal(drawImageCard(), imageView);
    assert.equal(imageView.portrait.layer.children[0], imageSprite);
    assert.equal(imageView.portrait.layer.children[1], imageMask);
    assert.equal(imageSprite.width, 300);
    assert.equal(imageSprite.texture, imageTexture);
    imageView.portrait.publish({ src: 'blob:image-sharper' });
    assert.equal(imageView.portrait.layer.children[0], imageSprite);
    assert.notEqual(imageSprite.texture, imageTexture);
    imageView.portrait.clear();
    const releasedImages = destroyedPortraitTextures;

    const relationship = { key: 'rel', stroke: { path: 'M 0 0 L 50 0', color: '#123456', width: 2 },
        dateLabel: { text: '1931', midpoint: { x: 25, y: 0 } } };
    scene2.connectionEntries = [relationship];
    const relationshipRuns = [{ entries: [relationship] }];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 1 }, relationshipRuns), true);
    assert.equal(scene2._pixi.edgeLabelViews.get('rel').container.children[1].text, '1931');
    scene2.hideLabels = true;
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: .2 }, relationshipRuns), true);
    assert.equal(scene2._pixi.edgeLabelViews.has('rel'), false, 'semantic zoom hides retained relationship dates');
    scene2.hideLabels = false;

    const note = { id: 'note', type: 'sticky', x: 0, y: 0, width: 220, height: 90,
        text: 'Styled note', textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Styled note', attributes: { bold: true } }] } };
    const noteEntry = { key: note.id, node: note };
    const nativeNote = new Set([note.id]);
    const noteDetails = new Map([[note.id, 'full']]);
    // Formatted notes are laid out once by the export projection and drawn as board text (#1078).
    const projectedText = (text, attributes = {}) => ({ localName: 'text', textContent: text,
        getAttribute: name => ({ x: '20', y: '30', 'font-size': '15', 'font-weight': '700', fill: '#123456', ...attributes })[name] ?? null });
    const noteElement = projected => ({
        getBoundingClientRect: () => ({ left: 100, top: 50 }),
        querySelector: () => ({ getBoundingClientRect: () => ({ left: 120, top: 70, width: 180, height: 50 }), projected })
    });
    let finishLayout;
    let layoutCount = 0;
    let layoutResult = new Map([[note.id, noteElement([projectedText('Styled note')])]]);
    ctx.geneoSvgElement = () => ({ children: [] });
    ctx.GENEO_EXPORT_FONT_STACK = '"Geneograph Export", sans-serif';
    ctx.PIXI.CanvasTextMetrics = { measureFont: () => ({ ascent: 14 }) };
    ctx.geneoTextDecorations = decoration => decoration === 'underline' ? [{ offset: 2, height: 1 }] : [];
    ctx.geneoSvgProjectRichText = (group, copy, origin) =>
    {
        assert.deepEqual({ ...origin }, { left: 100, top: 50 }, 'a note is projected in its own coordinates');
        group.children.push(...copy.projected);
    };
    ctx.geneoExportTextItems = (nodes, project) =>
    {
        layoutCount++;
        return new Promise(resolve => { finishLayout = () => { project(layoutResult); resolve(); }; });
    };
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light', false);
    assert.equal(layoutCount, 0, 'a note is laid out only in the admitting pass');
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(nativeNote.has(note.id), true, 'rich content stays native while its layout is pending');
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(layoutCount, 1, 'a pending layout is not started twice');
    finishLayout();
    await new Promise(resolve => setImmediate(resolve));
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(nativeNote.has(note.id), false, 'a completed rich layout takes ownership atomically');
    const noteView = scene2._pixi.richTextViews.get(note.id);
    assert.deepEqual(JSON.parse(JSON.stringify(noteView.items)), [{ kind: 'text', text: 'Styled note', x: 20, y: 30, size: 15,
        weight: 700, italic: false, decoration: '', anchor: 'start', fill: '#123456' }]);
    assert.deepEqual(JSON.parse(JSON.stringify(noteView.clip)), { x: 20, y: 20, width: 180, height: 50 });
    scene2.board = { ...scene2.board, modifiedAt: 'unrelated-move' };
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.get(note.id), noteView, 'an unrelated edit keeps the layout');
    noteDetails.set(note.id, 'short');
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.get(note.id), noteView, 'a zoom change keeps the layout');
    assert.equal(layoutCount, 1, 'a note is not laid out again for another zoom');
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.has(note.id), true, 'offscreen rich layout is retained in bounded LRU cache');
    nativeNote.add(note.id);
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.get(note.id), noteView, 'panning back reuses the cached layout');
    assert.equal(nativeNote.has(note.id), false, 'a reused layout immediately clears nativeOnly');
    assert.equal(layoutCount, 1);
    note.textDelta = { ops: [{ insert: 'Styled note', attributes: { italic: true } }] };
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(layoutCount, 2, 'changed content is laid out again');
    finishLayout();
    await new Promise(resolve => setImmediate(resolve));

    // A ready layout draws board text, decorations and markers inside the card.
    scene2.cardOrder.set(note.id, 101);
    layoutResult = new Map([[note.id, noteElement([
        projectedText('Styled note', { 'text-decoration': 'underline', 'font-style': 'italic' }),
        { localName: 'circle', textContent: '', getAttribute: name => ({ cx: '10', cy: '30', r: '2', fill: '#123456' })[name] ?? null },
        projectedText(' ')
    ])]]);
    note.textDelta = { ops: [{ insert: 'Styled note', attributes: { underline: true } }] };
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    finishLayout();
    await new Promise(resolve => setImmediate(resolve));
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.get(note.id).items.length, 2, 'blank projected text is skipped');
    scene2.cardPaintCache.delete(note.id);
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 1 }, [noteEntry], new Set()), true);
    const richHolder = scene2._pixi.cardViews.get(note.id).container.children.find(child => child.children?.some(
        grandchild => grandchild instanceof FakeBitmapText && grandchild.text === 'Styled note'));
    assert.ok(richHolder, 'a ready rich layout is drawn as board text');
    const richText = richHolder.children.find(child => child instanceof FakeBitmapText);
    assert.equal(richText.style.fontStyle, 'italic', 'text outside the board fonts keeps its italic style');

    // A layout failure releases passive HTML ownership and falls back to Pixi plain text instead of permanent HTML.
    const badNote = { id: 'bad-note', type: 'sticky', x: 10, y: 120, width: 200, height: 90,
        text: 'Fallback body', textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Fallback body', attributes: { bold: true } }] } };
    const workingLayout = ctx.geneoExportTextItems;
    ctx.geneoExportTextItems = () => Promise.reject(new Error('layout failed'));
    const nativeBad = new Set([badNote.id]);
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [{ key: badNote.id, node: badNote }], new Map([[badNote.id, 'full']]), nativeBad, 'light');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(scene2._pixi.richTextViews.get(badNote.id)?.failed, true, 'failed rich layout records failed state');
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [{ key: badNote.id, node: badNote }], new Map([[badNote.id, 'full']]), nativeBad, 'light');
    assert.equal(nativeBad.has(badNote.id), false, 'failed rich layout clears nativeOnly so passive HTML does not stay mounted');
    scene2.cardOrder.set(badNote.id, 102);
    scene2.cardPaintCache.set(badNote.id, {
        ...cardDescriptor, personInfo: null, textContent: badNote.text, textDetail: 'full',
        emptyTextPlaceholder: 'Double-click to edit'
    });
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 1 }, [{ key: badNote.id, node: badNote }], new Set()), true);
    const badNoteView = scene2._pixi.cardViews.get(badNote.id);
    assert.ok(badNoteView.container.children.some(child => child instanceof FakeBitmapText && child.text === 'Fallback body'),
        'failed rich text renders plain text fallback inside Pixi');
    // An unavailable projection clears nativeOnly cleanly without waiting.
    ctx.geneoExportTextItems = undefined;
    const nativeUnavailable = new Set([badNote.id]);
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [{ key: badNote.id, node: badNote }], new Map([[badNote.id, 'full']]), nativeUnavailable, 'light');
    assert.equal(nativeUnavailable.has(badNote.id), false, 'missing projection releases rich-text nativeOnly immediately');
    ctx.geneoExportTextItems = workingLayout;

    // Overflowing MAX_OFFSCREEN_RICH_TEXT (64) evicts the oldest offscreen entry.
    for (let i = 0; i < 65; i++)
        scene2._pixi.richTextViews.set('extra-note-' + i, { signature: 'sig', text: 'extra', items: [], lastUsed: i + 1 });
    ctx.GeneoPixiRenderer.prepareRichText(scene2, [noteEntry], noteDetails, nativeNote, 'light');
    assert.equal(scene2._pixi.richTextViews.has('extra-note-0'), false, 'LRU offscreen eviction trims excess offscreen rich-text entries');
    assert.equal(scene2._pixi.richTextViews.has('extra-note-64'), true);
    assert.equal(destroyedPortraitTextures, releasedImages, 'rich layouts own no textures');

    ctx.GeneoPixiRenderer.destroyAll();
    assert.equal(destroyedApps, 1);
    assert.equal(destroyedPortraitTextures, releasedImages + 1, 'disposing the scene releases the retained portrait texture; rich layouts own none');

    runRealAppearancePixiRegressionTests();
    await runImageLifecyclePixiRegressionTests();
    await runMsdfTypographyRegressionTests();
    await runWebgl2GracefulFailureTests();
    await runUndoRedoRetentionRegressionTests();
    console.log('Geneograph PixiJS renderer tests passed.');
});

function runRealAppearancePixiRegressionTests()
{
    const read = rel => geneographFiles.groupSource(rel) ?? fs.readFileSync(path.join(__dirname, '../../', rel), 'utf8');
    const slice = (file, start, end) =>
    {
        const content = read(file);
        const from = content.indexOf(start);
        const to = content.indexOf(end, from + start.length);
        assert.ok(from >= 0 && to >= 0, `Missing slice ${file} :: ${start} .. ${end}`);
        return content.slice(from, to);
    };

    const appearanceSource = [
        slice('src/core/state-tree-core.js', 'const TREE_PALETTE_DEFAULTS', 'function normalizeTreePalette'),
        slice('src/modules/family-tree/tree-branches.js', 'function treePaletteLinearRgb', 'function applyTreePalette'),
        slice('src/modules/geneograph/geneograph-model.js', 'const geneoSharedPaletteCache', 'function normalizeGeneoCardAppearances'),
        slice('src/modules/geneograph/geneograph-model.js', 'function geneoDefaultCanvasColor', 'function selectedGeneographDiagram'),
        slice('src/modules/geneograph/geneograph-model.js', 'function normalizeGeneographPersonNames', 'function normalizeGeneographPersonVital'),
        slice('src/modules/geneograph/geneograph-editor-core.js', 'function geneoBoardColorGroups', 'function normalizeGeneoPaint'),
        slice('src/modules/geneograph/geneograph-editor-core.js', 'function geneoHexToRgb', 'function geneoPersonActionGapColor'),
        slice('src/modules/geneograph/geneograph-editor-core.js', 'function geneoNodeDefaults', 'function geneoNodeMinimumSize('),
        slice('src/modules/geneograph/geneograph-sidebar.js', 'function geneoCompositeRgb', 'function geneoTextContrastRatio'),
        slice('src/modules/geneograph/geneograph-theme-board.js', 'function geneoApplyThemeDefaultsToDiagram', 'window.addEventListener'),
        read('src/modules/geneograph/geneograph-shadow.js'),
        read('src/modules/geneograph/geneograph-link-indicator.js')
    ].join('\n');

    let realTheme = 'light';
    let realDiagram = null;
    const realRuntime = {
        bounds: { left: 0, top: 0, width: 1200, height: 900 },
        objectHighlight: 'none',
        sceneVisibility: null
    };

    const realCtx = vm.createContext({
        GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
        assert,
        URLSearchParams,
        Path2D: undefined,
        performance: { now: () => 0 },
        location: { search: '' },
        document: {
            activeElement: null,
            documentElement: {
                getAttribute: attr => (attr === 'data-theme' ? realTheme : null)
            },
            createElement: () => ({
                width: 1,
                height: 1,
                style: {},
                hidden: false,
                setAttribute() {},
                addEventListener() {},
                remove() {},
                getContext: () => ({
                    fillStyle: '#000',
                    isPointInStroke: () => true,
                    isContextLost: () => false,
                    resetTransform() {},
                    clearRect() {},
                    setTransform() {},
                    roundRect() {},
                    save() {},
                    restore() {},
                    beginPath() {},
                    setLineDash() {},
                    fill() {},
                    stroke() {}
                })
            }),
            body: { appendChild() {} }
        },
        getComputedStyle: () => ({
            getPropertyValue: () => (realTheme === 'dark' ? '#49b583' : '#2b7a58')
        }),
        state: {
            get theme() { return realTheme; },
            geneoZoom: 20
        },
        PIXI: {
            Application: FakeApplication,
            Container: FakeContainer,
            Graphics: FakeGraphics,
            GraphicsContext: FakeGraphicsContext,
            BitmapText: FakeBitmapText,
            BitmapFont: {
                install() {},
                uninstall() {}
            }
        },
        geneoCanvasRuntime: realRuntime,
        geneoSelectedNodeIdSet: () => new Set(),
        geneoSelectedConnectionIdSet: () => new Set(),
        geneoNodeEffectiveVisible: () => true,
        geneoOrderedBoardNodes: nodes => nodes,
        geneoObjectPaintOrder: () => 20,
        geneoDrawingWorldPoints: () => [],
        geneoNodeCornerRadius: () => 8,
        normalizeGeneographShapeKind: kind => kind || 'rectangle',
        ...geneoDisplayOwnerStubs,
        geneoNodeTitle: node => node.title || node.id,
        geneoThemeColor: (dark, light) => (realTheme === 'light' ? light : dark),
        geneoSemanticColor: token => (token === '--tree-canvas-surface' ? (realTheme === 'light' ? '#F1F2F3' : '#0B0F0E') : '#798A80'),
        geneoNumber: (value, fallback, min = -Infinity, max = Infinity) =>
            Math.min(max, Math.max(min, Number.isFinite(Number(value)) ? Number(value) : fallback)),
        normalizeGeneographPersonCardSettings: () => ({}),
        geneoDefaultConnectionStyle: () => ({ line: { color: '#798A80', opacity: 100, enabled: true } }),
        // Board default is a portrait card; a node's custom card overrides style and fields.
        geneoPersonCardEffectiveSettings: node => ({
            style: 'portrait',
            alignment: 'center',
            nameAlignment: 'center',
            photoAlignment: 'left',
            nameFontSize: 15,
            detailsFontSize: 13,
            nameFormat: 'full',
            fields: { photo: true },
            ...(node?.personCard?.custom ? { style: node.personCard.style, fields: { ...node.personCard.fields } } : {})
        }),
        geneoPersonCardPhotoBaseSize: () => 48,
        geneoPersonCardVitalDateLabel: () => '',
        geneoPersonInitials: person => `${person.firstName?.[0] || ''}${person.lastName?.[0] || ''}`.toUpperCase() || '?',
        geneoPersonCardDisplayName: person => person.displayName || `${person.firstName} ${person.lastName}`.trim(),
        selectedGeneographDiagram: () => realDiagram,
        selectedGeneographBoard: () => realRuntime.sceneVisibility?.board,
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {}
    });

    vm.runInContext(appearanceSource, realCtx);
    vm.runInContext(presentationSrc, realCtx);
    vm.runInContext(pixiSrc, realCtx);
    vm.runInContext(sceneSrc, realCtx);

    realDiagram = realCtx.createEmptyGeneographDiagram();
    realDiagram.id = 'qa-579';
    realDiagram.canvas.colorPersonCardsByGender = true;
    const pMale = { id: 'pm1', gender: 'male', names: { first: 'Arthur', last: 'Pendleton' }, firstName: 'Arthur', lastName: 'Pendleton', displayName: 'Arthur Pendleton' };
    const pFemale = { id: 'pf1', gender: 'female', names: { first: 'Clara', last: 'Pendleton' }, firstName: 'Clara', lastName: 'Pendleton', displayName: 'Clara Pendleton' };
    const pNeighbor = { id: 'pm2', gender: 'male', names: { first: 'Bram', last: 'Pendleton' }, firstName: 'Bram', lastName: 'Pendleton', displayName: 'Bram Pendleton' };
    realDiagram.people.push(pMale, pFemale, pNeighbor);

    const makePersonNode = (id, personId, x) => ({
        id,
        type: 'person',
        personId,
        x,
        y: 0,
        width: 220,
        height: 110,
        visible: true,
        appearance: structuredClone(realCtx.geneoPersonGenderAppearance({ type: 'person', personId }, realDiagram))
    });
    const nodeMale = makePersonNode('nm1', 'pm1', 0);
    const nodeFemale = makePersonNode('nf1', 'pf1', 260);
    const nodeNeighbor = makePersonNode('nm2', 'pm2', 520);
    realDiagram.nodes.push(nodeMale, nodeFemale, nodeNeighbor);

    const realScene = makeScene(realDiagram.nodes, [], 'qa-579');
    realScene.diagram = realDiagram;
    realScene.personById = new Map(realDiagram.people.map(person => [person.id, person]));
    realRuntime.sceneVisibility = realScene;

    const visibleRuns = realDiagram.nodes.map(node => ({ key: node.id, node }));
    assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), false);

    setImmediate(() =>
    {
        const fillOpOf = view =>
        {
            const ops = view.sharedCtx.ctx.ops;
            const bodyIdx = ops.findIndex(op => op[0] === 'roundRect' && op[1] === 0 && op[2] === 0 && op[3] === view.node.width && op[4] === view.node.height);
            return bodyIdx >= 0 && ops[bodyIdx + 1]?.[0] === 'fill' ? ops[bodyIdx + 1][1] : null;
        };
        const strokeOpOf = view => view.sharedCtx.ctx.ops.find(op => op[0] === 'stroke')?.[1] || null;
        // Warm retained views with gender-default male/female fills.
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        const warmMaleView = realScene._pixi.cardViews.get('nm1');
        const warmFemaleView = realScene._pixi.cardViews.get('nf1');
        const warmNeighborView = realScene._pixi.cardViews.get('nm2');
        const maleDefaultHex = parseInt(realDiagram.cardAppearanceDefaults.male.fill.color.slice(1), 16);
        const femaleDefaultHex = parseInt(realDiagram.cardAppearanceDefaults.female.fill.color.slice(1), 16);
        assert.equal(fillOpOf(warmMaleView).color, maleDefaultHex, 'Initial warm male card uses male gender default fill');
        assert.equal(fillOpOf(warmFemaleView).color, femaleDefaultHex, 'Initial warm female card uses female gender default fill');
        assert.equal(warmNeighborView.sharedCtx, warmMaleView.sharedCtx, 'Matching default cards share GraphicsContext');

        // Steady-state frame with unchanged appearance reuses exact view instances and GraphicsContext.
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        assert.equal(realScene._pixi.cardViews.get('nm1'), warmMaleView, 'Unchanged card reuses retained view');
        assert.equal(realScene._pixi.cardViews.get('nf1'), warmFemaleView, 'Unchanged card reuses retained view');
        assert.equal(realScene._pixi.cardViews.get('nm2'), warmNeighborView, 'Unchanged card reuses retained view');

        // Test A (#579 primary bug): set explicit white fill on male + female cards and clear cache
        // WITHOUT setting view.dirty; signature check must reject stale views while keeping untouched neighbor reused.
        for (const edited of [nodeMale, nodeFemale])
        {
            edited.appearance.fill = { color: '#FFFFFF', opacity: 100, enabled: true };
            edited.appearance.paintOverrides = { ...(edited.appearance.paintOverrides || {}), fill: true };
            realScene.cardPaintCache.delete(edited.id);
        }
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        const whiteMaleView = realScene._pixi.cardViews.get('nm1');
        const whiteFemaleView = realScene._pixi.cardViews.get('nf1');
        assert.notEqual(whiteMaleView, warmMaleView, 'Edited male view rebuilt despite dirty=false');
        assert.notEqual(whiteFemaleView, warmFemaleView, 'Edited female view rebuilt despite dirty=false');
        assert.equal(fillOpOf(whiteMaleView).color, 0xffffff, 'Edited male card renders custom white fill');
        assert.equal(fillOpOf(whiteFemaleView).color, 0xffffff, 'Edited female card renders custom white fill');
        assert.equal(realScene._pixi.cardViews.get('nm2'), warmNeighborView, 'Untouched neighbor reuses view');
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm2')).color, maleDefaultHex, 'Untouched neighbor retains gender default');

        // Subsequent frame reuses rebuilt white views and GraphicsContext; identical custom paints share GraphicsContext.
        const whiteMaleCtx = whiteMaleView.sharedCtx;
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        assert.equal(realScene._pixi.cardViews.get('nm1'), whiteMaleView, 'Rebuilt custom white view is retained');
        assert.equal(realScene._pixi.cardViews.get('nf1'), whiteFemaleView, 'Rebuilt custom white view is retained');
        assert.equal(whiteMaleView.sharedCtx, whiteMaleCtx, 'Unchanged rebuilt view reuses GraphicsContext');
        assert.notEqual(whiteMaleView.sharedCtx, whiteFemaleView.sharedCtx, 'Male and female custom-white cards keep distinct inherited gender strokes');

        // Matching fill + explicit stroke across two cards shares one GraphicsContext (refs === 2).
        const sharedStroke = { color: '#335577', opacity: 100, enabled: true };
        nodeMale.appearance.stroke = { ...sharedStroke };
        nodeMale.appearance.paintOverrides.stroke = true;
        nodeFemale.appearance.stroke = { ...sharedStroke };
        nodeFemale.appearance.paintOverrides.stroke = true;
        realScene.cardPaintCache.delete('nm1');
        realScene.cardPaintCache.delete('nf1');
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        assert.equal(realScene._pixi.cardViews.get('nm1').sharedCtx, realScene._pixi.cardViews.get('nf1').sharedCtx, 'Cards with matching custom fill and stroke share GraphicsContext');
        nodeMale.appearance.paintOverrides.stroke = false;
        nodeFemale.appearance.paintOverrides.stroke = false;
        realScene.cardPaintCache.delete('nm1');
        realScene.cardPaintCache.delete('nf1');
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        const retainedWhiteMaleView = realScene._pixi.cardViews.get('nm1');

        // Offscreen pan (card hidden while another stays visible) and return preserves custom white fills without reverting to gender defaults.
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, [{ key: 'nm2', node: nodeNeighbor }], new Set()), true);
        assert.equal(retainedWhiteMaleView.container.visible, false);
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        assert.equal(realScene._pixi.cardViews.get('nm1'), retainedWhiteMaleView);
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm1')).color, 0xffffff);

        // Test B: custom stroke, partial text opacity, disabled text, card-default / gender toggle + markAllDirty, reset & theme switch.
        nodeMale.appearance.stroke = { color: '#FF3300', opacity: 80, enabled: true };
        nodeMale.appearance.paintOverrides.stroke = true;
        nodeMale.appearance.strokeWidth = 3;
        nodeMale.appearance.styleOverrides = { strokeWidth: true };
        nodeMale.appearance.text = { color: '#224488', opacity: 40, enabled: true };
        nodeMale.appearance.paintOverrides.text = true;
        realScene.detailByNode = new Map([['nm1', 'full'], ['nf1', 'full'], ['nm2', 'full']]);
        nodeMale.personCard = { custom: true, style: 'details', fields: { name: true, dates: true } };
        realScene.cardPaintCache.delete('nm1');
        realCtx.GeneoPixiRenderer.markNodesDirty(realScene, [nodeMale]);
        if (typeof realCtx.sceneChartCardMetrics === 'function')
            realScene.chartCardMetrics = new Map([['nm1',
                realCtx.sceneChartCardMetrics(nodeMale.width, nodeMale.height, 'full', 1, false)]]);
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 1 }, visibleRuns, new Set()), true);
        const styledMaleView = realScene._pixi.cardViews.get('nm1');
        const nameTextOf = view => (view.chartLabels || [])
            .find(label => String(label.text).includes('Pendleton'));

        assert.equal(strokeOpOf(styledMaleView).color, 0xff3300);
        assert.ok(Math.abs(strokeOpOf(styledMaleView).alpha - 0.8) < 0.02);
        assert.equal(strokeOpOf(styledMaleView).width, 3);
        const maleNameTxt = nameTextOf(styledMaleView);
        assert.ok(maleNameTxt, 'rendered card name text exists');
        assert.equal(maleNameTxt.style.fill, 0x224488);
        assert.ok(Math.abs(maleNameTxt.alpha - 0.4) < 0.02, 'Partial text opacity propagates to Pixi BitmapText.alpha');

        // Disabled text sets alpha === 0 rather than opaque white fallback.
        nodeMale.appearance.text.enabled = false;
        realScene.cardPaintCache.delete('nm1');
        realCtx.GeneoPixiRenderer.markNodesDirty(realScene, [nodeMale]);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: 0, y: 0, k: 0.8 },
            [{ z: 20, entries: visibleRuns }]), true);
        const disabledNameTxt = nameTextOf(realScene._pixi.cardViews.get('nm1'));
        assert.ok(!disabledNameTxt || disabledNameTxt.alpha === 0, 'Disabled text is absent or fully transparent');

        // Toggle gender coloring off + markAllDirty updates un-overridden neighbor to neutral while preserving explicit white override on female card.
        realDiagram.canvas.colorPersonCardsByGender = false;
        realScene.cardPaintCache.clear();
        realCtx.GeneoPixiRenderer.markAllDirty(realScene);
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        const neutralDefaultHex = parseInt(realDiagram.cardAppearanceDefaults.neutral.fill.color.slice(1), 16);
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm2')).color, neutralDefaultHex, 'Neighbor updates to neutral when gender coloring disabled');
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nf1')).color, 0xffffff, 'Custom white fill override survives gender coloring toggle');

        // Reset female fill override + re-enable gender coloring restores female gender fill; theme switch keeps explicit override white.
        realDiagram.canvas.colorPersonCardsByGender = true;
        nodeFemale.appearance.paintOverrides.fill = false;
        realTheme = 'dark';
        realCtx.geneoApplyThemeDefaultsToDiagram(realDiagram);
        realScene.cardPaintCache.clear();
        realCtx.GeneoPixiRenderer.markAllDirty(realScene);
        assert.equal(realCtx.geneoPresentObjectCanvases(realScene, { x: 0, y: 0, k: 0.2 }, visibleRuns, new Set()), true);
        const darkFemaleHex = parseInt(realDiagram.cardAppearanceDefaults.female.fill.color.slice(1), 16);
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nf1')).color, darkFemaleHex, 'Reset female card restores dark-theme female default');
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm1')).color, 0xffffff, 'Explicit white override on male card survives dark theme switch');
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), false, 'All visible dirty views cleared after rebuild');

        // #578: viewport snapshot avoids reading scene.wrap.clientWidth inside positionCanvas.
        let wrapClientWidthReads = 0;
        const origWrapWidth = realScene.wrap.clientWidth;
        Object.defineProperty(realScene.wrap, 'clientWidth', {
            configurable: true,
            get() { wrapClientWidthReads++; return origWrapWidth; }
        });
        const pixiRuns = [{ z: 20, entries: visibleRuns }];
        realScene._pixiCameraOnlyFast = true;
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: -10, y: -5, k: 0.2 }, pixiRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: -10, y: -5, k: 0.2 }, { clientWidth: 800, clientHeight: 600 }), true);
        assert.equal(wrapClientWidthReads, 0, 'Pre-read viewport snapshot avoids scene.wrap.clientWidth reflow read');

        // Without snapshot, positionCanvas falls back to reading scene.wrap.clientWidth.
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: -12, y: -6, k: 0.2 }, pixiRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: -12, y: -6, k: 0.2 }), true);
        assert.equal(wrapClientWidthReads, 1, 'Fallback reads scene.wrap.clientWidth when no snapshot is passed');

        // #578 + #579: markNodesDirty sets hasDirtyViews=true and forces rebuild even if cameraOnlyFast was set.
        realCtx.GeneoPixiRenderer.markNodesDirty(realScene, [nodeMale]);
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), true);
        nodeMale.appearance.fill = { color: '#11AA55', opacity: 100, enabled: true };
        realScene.cardPaintCache.delete('nm1');
        realScene._pixiCameraOnlyFast = true;
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: -12, y: -6, k: 0.2 }, pixiRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: -12, y: -6, k: 0.2 }, { clientWidth: 800, clientHeight: 600 }), true);
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), false);
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm1')).color, 0x11aa55, 'Dirty view rebuilds custom color even when fast path flag is set');

        // #578: dirty offscreen view does NOT block camera-only fast path for onscreen cards, and rebuilds once panned back onscreen.
        const onscreenOnlyEntries = [{ key: 'nm2', node: nodeNeighbor }, { key: 'nf1', node: nodeFemale }];
        const onscreenOnlyRuns = [{ z: 20, entries: onscreenOnlyEntries }];
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: 0, y: 0, k: 0.2 }, onscreenOnlyRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: 0, y: 0, k: 0.2 }, { clientWidth: 800, clientHeight: 600 }), true);
        assert.equal(realScene._pixi.cardViews.get('nm1').container.visible, false, 'nm1 is now offscreen');

        realCtx.GeneoPixiRenderer.markNodesDirty(realScene, [nodeMale]);
        nodeMale.appearance.fill = { color: '#FF8800', opacity: 100, enabled: true };
        realScene.cardPaintCache.delete('nm1');
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), true, 'offscreen dirty view remains tracked');
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyVisibleViews(realScene), false, 'offscreen dirty view does not report as dirty visible');
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyVisibleViews(realScene, onscreenOnlyEntries), false, 'onscreen entry set has no dirty views');

        const onscreenViewBefore = realScene._pixi.cardViews.get('nm2');
        realScene._pixiCameraOnlyFast = true;
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: -4, y: -2, k: 0.2 }, onscreenOnlyRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: -4, y: -2, k: 0.2 }, { clientWidth: 800, clientHeight: 600 }), true);
        assert.equal(realScene._pixi.cardViews.get('nm2'), onscreenViewBefore, 'onscreen view reuses fast path while offscreen card is dirty');
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), true, 'offscreen dirty view stays invalidated until visible');

        // Panning offscreen dirty card back into visible set rebuilds it with new color and clears dirty count.
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyVisibleViews(realScene, visibleRuns), true, 'newly visible set detects dirty offscreen view');
        realScene._pixiCameraOnlyFast = true;
        assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
        assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, { x: 0, y: 0, k: 0.2 }, pixiRuns), true);
        assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, { x: 0, y: 0, k: 0.2 }, { clientWidth: 800, clientHeight: 600 }), true);
        assert.equal(realCtx.GeneoPixiRenderer.hasDirtyViews(realScene), false, 'all dirty views cleared once offscreen card returns onscreen');
        assert.equal(fillOpOf(realScene._pixi.cardViews.get('nm1')).color, 0xff8800, 'returning card renders new custom color');

        let overviewView, overviewLabel;
        for (const [detail, k] of [['marker', .06], ['label', .09], ['marker', .06], ['label', .09]])
        {
            realScene.detailByNode = new Map([['nm1', detail]]);
            realScene.cardPaintCache.delete('nm1');
            const camera = { x: 0, y: 0, k };
            assert.equal(realCtx.GeneoPixiRenderer.beginScenePass(realScene), true);
            assert.equal(realCtx.GeneoPixiRenderer.presentCards(realScene, camera, pixiRuns), true);
            assert.equal(realCtx.GeneoPixiRenderer.endScenePass(realScene, camera, { clientWidth: 800, clientHeight: 600 }), true);
            const view = realScene._pixi.cardViews.get('nm1');
            overviewView ||= view;
            assert.equal(view, overviewView, 'overview changes retain the card display');
            if (detail === 'label')
            {
                assert.ok(view.overviewLabel.visible);
                overviewLabel ||= view.overviewLabel;
                assert.equal(view.overviewLabel, overviewLabel, 'a reversal reuses the same label');
            }
            else if (overviewLabel) assert.equal(overviewLabel.visible, false);
        }

        realCtx.GeneoPixiRenderer.destroyAll();
    });
}

async function runImageLifecyclePixiRegressionTests()
{
    let theme = 'light';
    let zoom = 100;
    let diagram = null;
    let selectedId = null;
    let pointerState = null;
    let subscribeCalls = 0;
    const decodeQueue = [];
    const jobQueue = [];
    const sourceMap = new Map();
    const thumbSupport = new Map();
    const runtime = {
        bounds: { left: 0, top: 0, width: 2000, height: 1500 },
        objectHighlight: 'none',
        sceneVisibility: null
    };

    const makeCardEl = node =>
    {
        const attrs = new Set();
        return {
            dataset: { geneoNode: node.id },
            style: { setProperty() {} },
            attrs,
            prematureCanvasOverlayTransitions: 0,
            prematureCanvasCardTransitions: 0,
            hasAttribute: name => attrs.has(name),
            toggleAttribute(name, force)
            {
                const next = force === undefined ? !attrs.has(name) : Boolean(force);
                if (next)
                {
                    if (name === 'data-geneo-canvas-overlay') this.prematureCanvasOverlayTransitions++;
                    if (name === 'data-geneo-canvas-card') this.prematureCanvasCardTransitions++;
                    attrs.add(name);
                }
                else attrs.delete(name);
                return next;
            },
            remove() {},
            querySelector: () => null,
            querySelectorAll: () => []
        };
    };

    class LifecycleImage
    {
        constructor()
        {
            this.naturalWidth = 640;
            this.naturalHeight = 480;
        }
        decode()
        {
            return new Promise((resolve, reject) => decodeQueue.push({ img: this, resolve, reject }));
        }
    }

    const perfCounts = {};
    const perfTotals = {};
    const lcCtx = vm.createContext({
        GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
        assert,
        URLSearchParams,
        Path2D: undefined,
        performance: { now: () => 0 },
        location: { search: '' },
        Image: LifecycleImage,
        CSS: { escape: value => String(value) },
        appPerf: {
            currentDetailed: () => ({ id: 'lc-trace' }),
            geneoAction: (_name, fn) => fn(),
            geneoMeasure: (_name, fn) => fn(),
            count(_trace, metric, value, additive)
            {
                if (additive) perfTotals[metric] = (perfTotals[metric] || 0) + value;
                perfCounts[metric] = value;
            }
        },
        document: {
            activeElement: null,
            documentElement: { getAttribute: attr => (attr === 'data-theme' ? theme : null) },
            createElement: () => ({
                width: 1, height: 1, style: {}, hidden: false,
                setAttribute() {}, addEventListener() {}, remove() {},
                getContext: () => ({
                    fillStyle: '#000', isPointInStroke: () => true, isContextLost: () => false,
                    resetTransform() {}, clearRect() {}, setTransform() {}, roundRect() {},
                    save() {}, restore() {}, beginPath() {}, setLineDash() {}, fill() {}, stroke() {}
                })
            }),
            body: { appendChild() {} }
        },
        getComputedStyle: () => ({
            getPropertyValue: name =>
            {
                const light = {
                    '--gg-surface-dim': '#e6e9ec',
                    '--gg-surface-bright': '#ffffff',
                    '--gg-surface-container': '#ffffff',
                    '--gg-surface-container-low': '#f2f3f4',
                    '--gg-surface-container-high': '#dde1e5',
                    '--gg-outline': '#718087',
                    '--border-strong': '#718087',
                    '--gg-text-secondary': '#515e63',
                    '--gg-text-primary': '#1e2528',
                    '--gg-border': '#cfd6db',
                    '--gg-primary': '#2b7a58'
                };
                const dark = {
                    '--gg-surface-dim': '#0d1112',
                    '--gg-surface-bright': '#30393d',
                    '--gg-surface-container': '#191f22',
                    '--gg-surface-container-low': '#14191c',
                    '--gg-surface-container-high': '#242c30',
                    '--gg-outline': '#77848a',
                    '--border-strong': '#77848a',
                    '--gg-text-secondary': '#b7c1c5',
                    '--gg-text-primary': '#edf1f3',
                    '--gg-border': '#2e383d',
                    '--gg-primary': '#4aa87f'
                };
                const map = theme === 'dark' ? dark : light;
                return map[name] || '#2b7a58';
            }
        }),
        state: {
            get theme() { return theme; },
            get geneoZoom() { return zoom; },
            get selectedGeneoNodeId() { return selectedId; },
            set selectedGeneoNodeId(v) { selectedId = v; },
            selectedGeneoNodeIds: [],
            selectedGeneoConnectionIds: []
        },
        get geneoPointerState() { return pointerState; },
        geneoImageCropRuntime: null,
        PIXI: {
            Application: FakeApplication,
            Container: FakeContainer,
            Graphics: FakeGraphics,
            GraphicsContext: FakeGraphicsContext,
            BitmapText: FakeBitmapText,
            Text: FakeBitmapText,
            Sprite: FakeSprite,
            Texture: { from: img => ({ width: img.naturalWidth || 640, height: img.naturalHeight || 480, destroy() {} }) }
        },
        renderGeneographObject: node => `<article data-geneo-node="${node.id}"></article>`,
        bindGeneographCanvasObjects() {},
        syncGeneographAutoPersonCardHeights() {},
        syncGeneographPersonCardTextFit() {},
        syncGeneographAutoPlaceSizes() {},
        geneoCanvasRuntime: runtime,
        geneoSelectedNodeIdSet: () => new Set(selectedId ? [selectedId] : []),
        geneoSelectedConnectionIdSet: () => new Set(),
        geneoNodeEffectiveVisible: node => node?.visible !== false,
        geneoOrderedBoardNodes: nodes => nodes,
        geneoObjectPaintOrder: () => 20,
        geneoDrawingWorldPoints: () => [],
        geneoNodeCornerRadius: node => node?.radius ?? 0,
        normalizeGeneographShapeKind: kind => kind || 'rectangle',
        ...geneoDisplayOwnerStubs,
        geneoNodeTitle: node => node.title || node.id,
        geneoNumber: (v, fallback, min = -Infinity, max = Infinity) =>
            Math.min(max, Math.max(min, Number.isFinite(Number(v)) ? Number(v) : fallback)),
        geneoResolveVisibleNodeAppearance: node => ({
            fill: node?.id === 'img-small-qa' || node?.id === 'img-cache-fail'
                ? { color: 'transparent', enabled: false }
                : { color: '#ffffff', enabled: true },
            stroke: node?.id === 'img-small-qa' || node?.id === 'img-cache-fail'
                ? { color: 'transparent', enabled: false }
                : { color: '#cccccc', enabled: true },
            text: { color: '#111111', enabled: true },
            strokeWidth: 1,
            strokePattern: 'solid'
        }),
        geneoPaintCssColor: paint => (paint?.enabled === false ? 'transparent' : paint?.color || '#ffffff'),
        geneoEffectiveNodeShadow: () => false,
        geneoNodeLinkStatus: () => null,
        resolveGeneographImageSource: node =>
            sourceMap.get(node.imageRef?.id) || { available: false, photo: null, width: 0, height: 0 },
        geneoImageCropMetrics: (_node, _source, crop) => crop || null,
        portraitThumbnailSource: photo => (thumbSupport.has(photo.src) ? thumbSupport.get(photo.src) : photo.src),
        portraitThumbnailTier: size => (size > 512 ? 1024 : 512),
        portraitThumbnailLimits: { tiers: [128, 256, 512] },
        createPortraitThumbnailCache: () => ({
            subscribe(key, request, ready)
            {
                subscribeCalls++;
                const job = { key, request, ready, released: false };
                jobQueue.push(job);
                return () => { job.released = true; };
            }
        }),
        selectedGeneographDiagram: () => diagram,
        selectedGeneographBoard: () => runtime.sceneVisibility?.board,
        renderGeneographConnectors() {},
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {}
    });

    vm.runInContext(presentationSrc + '\n' + pixiSrc + '\n' + sceneSrc, lcCtx);

    const imgUnsupported = {
        id: 'img-unsupported', type: 'image', title: 'Unsupported',
        x: 20, y: 20, width: 240, height: 180, visible: true, radius: 0,
        imageRef: { scope: 'board', id: 'asset-unsupported' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    const imgCacheFail = {
        id: 'img-cache-fail', type: 'image', title: 'Cache fail',
        x: 300, y: 20, width: 240, height: 180, visible: true, radius: 8,
        imageRef: { scope: 'board', id: 'asset-cache-fail' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    const imgReady = {
        id: 'img-ready', type: 'image', title: 'GPU ready',
        x: 580, y: 20, width: 240, height: 180, visible: true, radius: 0,
        imageRef: { scope: 'board', id: 'asset-ready' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    const imgMarker = {
        id: 'img-marker', type: 'image', title: 'Marker image',
        x: 860, y: 20, width: 16, height: 12, visible: true, radius: 0,
        imageRef: { scope: 'board', id: 'asset-good-2' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    const personBadAvatar = {
        id: 'person-bad-avatar', type: 'person', personId: 'p-bad',
        x: 900, y: 20, width: 220, height: 120, visible: true, radius: 8
    };
    sourceMap.set('asset-unsupported', { available: true, width: 640, height: 480, photo: { src: 'http://remote/unsupported.png', width: 640, height: 480 } });
    thumbSupport.set('http://remote/unsupported.png', '');
    sourceMap.set('asset-cache-fail', { available: true, width: 640, height: 480, photo: { src: 'data:image/fail', width: 640, height: 480 } });
    sourceMap.set('asset-ready', { available: true, width: 640, height: 480, photo: { src: 'data:image/good', width: 640, height: 480 } });
    sourceMap.set('asset-good-2', { available: true, width: 800, height: 600, photo: { src: 'data:image/good-2', width: 800, height: 600 } });

    diagram = { id: 'img-lc-board', nodes: [imgUnsupported, imgCacheFail, imgReady, imgMarker, personBadAvatar], people: [], connections: [] };
    const scene = makeScene(diagram.nodes, [], 'img-lc-board');
    scene.diagram = diagram;
    scene.personById = new Map([['p-bad', {
        id: 'p-bad', projectId: 'p1', firstName: 'Ada', lastName: 'Lovelace',
        primaryPhotoId: 'ph-bad', treePersonId: 'p-bad'
    }]]);
    lcCtx.getPhoto = id => (id === 'ph-bad' ? { id: 'ph-bad', src: 'data:image/person-fail', width: 400, height: 400 } : null);
    lcCtx.geneoPersonAvatarModel = () => ({
        projectId: 'p1', primaryPhotoId: 'ph-bad', primaryPhotoCrop: null, photo: lcCtx.getPhoto('ph-bad'),
        embeddedPhoto: null, photoRegion: null, hasBoardPhoto: false
    });
    lcCtx.normalizePersonPhotoCrop = () => null;
    lcCtx.photoPersonRegion = () => null;
    lcCtx.geneoPersonCardEffectiveSettings = () => ({ style: 'standard', fields: { photo: true }, nameFontSize: 16, detailsFontSize: 13 });
    lcCtx.geneoPersonAvatarPaint = () => ({ fill: '#e0e0e0', ink: '#111111' });
    lcCtx.geneoPersonCardPhotoBaseSize = () => 64;
    lcCtx.geneoPersonInitials = () => 'AL';
    lcCtx.geneoPersonCardDisplayName = p => `${p.firstName} ${p.lastName}`;
    lcCtx.geneoPersonDetailLines = () => [];
    lcCtx.geneoPersonCardVitalDateLabel = () => '';
    scene.stage.toggleAttribute = () => {};
    scene.nodeById = new Map(diagram.nodes.map(n => [n.id, n]));
    scene.nodes = lcCtx.createSceneVisibility(diagram.nodes.map(n => lcCtx.geneoSceneNodeEntry(n)));
    scene.edgeBounds = new Map();
    scene.edges = lcCtx.createSceneVisibility([]);
    scene.connectionEntries = [];
    scene.svg = { querySelector: () => null, querySelectorAll: () => [] };
    for (const n of diagram.nodes) scene.cards.set(n.id, makeCardEl(n));
    runtime.sceneVisibility = scene;

    // Start async init and confirm cold pre-init pass skips premature passive HTML mounts while Pixi initializes
    let mountCount = 0;
    const origCreateEl = lcCtx.document.createElement;
    lcCtx.document.createElement = tag =>
    {
        if (tag === 'template')
        {
            return {
                _html: '',
                set innerHTML(v)
                {
                    this._html = v;
                    mountCount++;
                },
                get content()
                {
                    const m = this._html.match(/data-geneo-node="([^"]+)"/);
                    const node = diagram.nodes.find(item => item.id === m?.[1]) || { id: m?.[1] || '' };
                    return { firstElementChild: makeCardEl(node) };
                }
            };
        }
        return origCreateEl(tag);
    };
    const imgFreshCold = {
        id: 'img-fresh-cold', type: 'image', title: 'Fresh Cold',
        x: 580, y: 240, width: 240, height: 180, visible: true, radius: 0,
        imageRef: { scope: 'board', id: 'asset-good-2' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    diagram.nodes.push(imgFreshCold);
    scene.nodeById.set('img-fresh-cold', imgFreshCold);
    scene.nodes = lcCtx.createSceneVisibility(diagram.nodes.map(n => lcCtx.geneoSceneNodeEntry(n)));
    scene.cards.delete('img-ready');
    lcCtx.GeneoPixiRenderer.ensureReady(scene);
    assert.equal(lcCtx.GeneoPixiRenderer.getStatus(scene).initializing, true);
    lcCtx.geneoPresentSceneVisibilityBody({ ...scene }, { clientWidth: 1200, clientHeight: 900, scrollLeft: 0, scrollTop: 0, camera: { x: 0, y: 0, k: 1 } });
    // Restore mounted map keys on the actual scene after checking init state:
    scene.cards.set('img-ready', makeCardEl(imgReady));

    await new Promise(resolve => setImmediate(resolve));
    assert.equal(lcCtx.GeneoPixiRenderer.getStatus(scene).ready, true, 'Lifecycle Pixi ready');

    const camera = { x: 0, y: 0, k: 1 };
    const snapshot = { clientWidth: 1200, clientHeight: 900, scrollLeft: 0, scrollTop: 0, camera };
    const runPass = () => lcCtx.geneoPresentSceneVisibilityBody(scene, snapshot);

    // 1. Pass 1: fresh unmounted non-fallback image (imgFreshCold) renders via Pixi without mounting a passive HTML card;
    // already-mounted imgReady stays visible until GPU texture completes; imgUnsupported fails inside Pixi (overlay active for selected node, no fallback HTML);
    // imgCacheFail schedules 1 derivative job.
    selectedId = 'img-unsupported';
    mountCount = 0;
    runPass();
    assert.equal(scene.cards.has('img-fresh-cold'), false, 'fresh pending GPU image mounts ZERO passive HTML cards');
    assert.equal(perfCounts.sceneHtmlPassiveMounts || 0, 0, 'fresh pending GPU image records 0 sceneHtmlPassiveMounts');
    assert.equal(scene.cards.get('img-ready').hasAttribute('data-geneo-canvas-card'), false, 'already-mounted pending GPU image does NOT hide HTML card');
    assert.equal(scene.cards.get('img-ready').hasAttribute('data-geneo-canvas-overlay'), false, 'already-mounted pending GPU image does NOT hide HTML overlay');
    assert.equal(scene.imageMediaState.get('img-unsupported')?.status, 'failed', 'unsupported source marked failed in imageMediaState');
    assert.equal(scene.imageMediaState.get('img-unsupported')?.reason, 'unsupported-source');
    assert.equal(scene.cards.get('img-unsupported').hasAttribute('data-geneo-canvas-overlay'), true, 'pinned unsupported image uses Pixi fallback placeholder overlay instead of passive HTML');
    assert.equal(perfCounts.pixiImageReady, 0, 'marker/pending images are not counted as pixiImageReady');
    assert.equal(perfCounts.pixiImageMarker, 1, 'marker image is counted separately in pixiImageMarker');

    // Finish imgFreshCold cleanup and pump the requested follow-up pass:
    // Pixi paints the unavailable-image placeholder for imgUnsupported cleanly.
    diagram.nodes.pop();
    scene.nodeById.delete('img-fresh-cold');
    scene.nodes = lcCtx.createSceneVisibility(diagram.nodes.map(n => lcCtx.geneoSceneNodeEntry(n)));
    scene.portraitLeases?.clear();
    jobQueue.length = 0;
    decodeQueue.length = 0;
    runPass();
    assert.equal(scene._pixi.cardViews.get('img-unsupported')?.imageFallbackGroup?.visible, true, 'Pixi unavailable-image placeholder shown for unsupported image');

    // Person card portrait failure keeps the person card on Pixi with initials instead of ejecting it to HTML
    const personJob = jobQueue.find(j => j.request.source === 'data:image/person-fail');
    assert.ok(personJob, 'cache job created for person portrait');
    personJob.ready(null);
    assert.equal(scene.cards.has('person-bad-avatar'), false, 'person card stays Pixi-owned with zero passive HTML mount');
    assert.ok(scene._pixi.cardViews.get('person-bad-avatar')?.initials?.visible, 'person initials remain visible on Pixi after avatar failure');

    // Fail the cache job for imgCacheFail cleanly -> enters Pixi failed state with reason decode-failed and unmounts passive HTML on next pass
    const failJob = jobQueue.find(j => j.request.source === 'data:image/fail');
    assert.ok(failJob, 'cache job created for imgCacheFail');
    failJob.ready(null);
    assert.equal(scene.imageMediaState.get('img-cache-fail')?.status, 'failed', 'failed cache records failed status');
    assert.equal(scene.imageMediaState.get('img-cache-fail')?.reason, 'decode-failed');
    runPass();
    assert.equal(scene.cards.has('img-cache-fail'), false, 'unpinned failed image unmounts passive HTML and renders inside Pixi');
    assert.equal(scene._pixi.cardViews.get('img-cache-fail')?.imageFallbackGroup?.visible, true, 'Pixi unavailable-image placeholder visible for decode-failed image');

    // Reset transition counters and run 5 move + 5 resize passes on BOTH failed nodes:
    // ZERO premature HTML reveals/mounts and ZERO derivative retries!
    for (const node of [imgUnsupported, imgCacheFail])
    {
        const card = scene.cards.get(node.id);
        if (card)
        {
            card.prematureCanvasOverlayTransitions = 0;
            card.prematureCanvasCardTransitions = 0;
        }
        selectedId = node.id;
        runPass();
        const subscribesBefore = subscribeCalls;
        for (let i = 0; i < 5; i++)
        {
            node.x += 10;
            node.y += 5;
            lcCtx.geneoUpdateSceneGeometry([node]);
            runPass();
        }
        pointerState = { kind: 'resize', nodeId: node.id };
        for (let i = 0; i < 5; i++)
        {
            node.width += 12;
            node.height += 8;
            lcCtx.geneoUpdateSceneGeometry([node]);
            runPass();
        }
        pointerState = null;
        assert.equal(scene.imageMediaState.get(node.id)?.status, 'failed', `${node.id} keeps failed media state during move/resize`);
        assert.equal(scene._pixi.cardViews.get(node.id)?.imageFallbackGroup?.visible, true, `${node.id} keeps Pixi unavailable placeholder visible during move/resize`);
        assert.equal(subscribeCalls, subscribesBefore, `${node.id} did not retry derivative generation on pointer move/resize`);
    }

    // 2. Decode succeeds for imgReady -> atomic ownership flip on next pass + retention across move, resize (radius=0 & >0), Undo/Redo
    const readyJob = jobQueue.find(j => j.request.source === 'data:image/good');
    assert.ok(readyJob, 'cache job queued for imgReady');
    readyJob.ready('blob:ready-good');
    const decEntry = decodeQueue.shift();
    decEntry.resolve();
    await Promise.resolve();
    await Promise.resolve();

    const readyPortrait = scene._pixi.cardViews.get('img-ready').portrait;
    assert.equal(readyPortrait.hasReadyTexture(), true, 'imgReady has decoded Pixi texture');
    assert.equal(scene.imageMediaState.get('img-ready')?.status, 'ready');
    // Unmasked rectangular optimization: matching 4:3 aspect at radius === 0 skips stencil mask for batching
    assert.equal(readyPortrait.layer.children.some(child => child instanceof FakeGraphics), false, 'aspect-matched radius=0 image omits stencil mask');
    selectedId = 'img-ready';
    runPass();
    assert.equal(scene.cards.get('img-ready').hasAttribute('data-geneo-canvas-overlay'), true, 'ready GPU image flips cleanly to Pixi overlay');
    assert.equal(perfCounts.pixiImageReady, 1, 'Diagnostics reports 1 GPU-ready image separately from marker');
    assert.equal(perfCounts.pixiImageMarker, 1, 'Diagnostics keeps marker image separate from pixiImageReady');
    assert.equal(perfCounts.pixiImageFallback, 2, 'Diagnostics reports 2 fallback images');
    assert.equal(perfCounts.pixiImagePending, 0);

    // Move & resize with radius === 0 retains ready portrait, patches geometry, and attaches rect mask only when cover overflows
    const patchesBefore = perfTotals.pixiImageGeometryPatches || 0;
    for (let i = 0; i < 3; i++)
    {
        imgReady.x += 15;
        lcCtx.geneoUpdateSceneGeometry([imgReady]);
        runPass();
    }
    pointerState = { kind: 'resize', nodeId: 'img-ready' };
    for (let i = 0; i < 3; i++)
    {
        imgReady.width += 10;
        lcCtx.geneoUpdateSceneGeometry([imgReady]);
        runPass();
    }
    pointerState = null;
    assert.ok((perfTotals.pixiImageGeometryPatches || 0) > patchesBefore, 'resizing Pixi image increments pixiImageGeometryPatches');
    assert.equal(scene._pixi.cardViews.get('img-ready').portrait, readyPortrait, 'move/resize retains image portrait target');
    assert.equal(readyPortrait.hasReadyTexture(), true, 'move/resize preserves ready texture');
    const maskGraphic = readyPortrait.layer.children.find(child => child instanceof FakeGraphics);
    assert.ok(maskGraphic && maskGraphic.ops.some(op => op[0] === 'rect'), 'aspect-mismatched radius=0 resize attaches rectangular stencil mask');

    // Radius > 0 draws roundRect mask; restoring aspect-matched radius=0 detaches mask; Undo/Redo retains ready portrait!
    imgReady.radius = 12;
    lcCtx.geneoUpdateSceneGeometry([imgReady]);
    runPass();
    assert.ok(maskGraphic.ops.some(op => op[0] === 'roundRect'), 'radius>0 image draws rounded stencil mask');
    const undoImgReady = { ...imgReady, x: 580, width: 240, radius: 0 };
    diagram.nodes[2] = undoImgReady;
    scene.nodeById.set('img-ready', undoImgReady);
    lcCtx.geneoUpdateSceneGeometry([undoImgReady]);
    runPass();
    assert.equal(scene._pixi.cardViews.get('img-ready').portrait, readyPortrait, 'Undo/Redo replacement retains ready image portrait');
    assert.equal(readyPortrait.hasReadyTexture(), true);
    assert.equal(readyPortrait.layer.children.some(child => child instanceof FakeGraphics), false, 'reverting to aspect-matched radius=0 detaches stencil mask');

    // 3. Replacing a ready image with a failing source clears obsolete texture and displays Pixi unavailable placeholder
    undoImgReady.imageRef = { scope: 'board', id: 'asset-unsupported' };
    lcCtx.GeneoPixiRenderer.markNodesDirty(scene, [undoImgReady], { invalidateMedia: true });
    runPass();
    assert.equal(readyPortrait.hasReadyTexture(), false, 'replacing ready image with unsupported source clears stale texture');
    assert.equal(scene.imageMediaState.get('img-ready')?.status, 'failed', 'replaced unsupported image enters Pixi failed state');
    runPass();
    assert.equal(scene._pixi.cardViews.get('img-ready')?.imageFallbackGroup?.visible, true, 'Pixi placeholder replaces failed texture');

    // 4. Replacing failed image with valid source recovers to Pixi cleanly
    undoImgReady.imageRef = { scope: 'board', id: 'asset-good-2' };
    lcCtx.GeneoPixiRenderer.markNodesDirty(scene, [undoImgReady], { invalidateMedia: true });
    runPass();
    assert.notEqual(scene.imageMediaState.get('img-ready')?.status, 'failed', 'valid replacement clears failed state');
    const recoverJob = jobQueue.at(-1);
    assert.equal(recoverJob.request.source, 'data:image/good-2');
    recoverJob.ready('blob:ready-good-2');
    decodeQueue.shift().resolve();
    await Promise.resolve();
    await Promise.resolve();
    runPass();
    assert.equal(scene._pixi.cardViews.get('img-ready').portrait.hasReadyTexture(), true, 'recovered replacement publishes Pixi texture');
    assert.equal(scene._pixi.cardViews.get('img-ready').imageFallbackGroup?.visible, false, 'recovered image hides Pixi placeholder');
    assert.equal(scene.cards.get('img-ready').hasAttribute('data-geneo-canvas-overlay'), true);

    // 5. Small image zoomed below 15% (detail === 'marker') paints a neutral marker placeholder on imageBackground,
    // and clears it when returning to full detail with a ready portrait texture.
    const smallImg = {
        id: 'img-small-qa', type: 'image', title: 'Small QA',
        x: 620, y: 20, width: 180, height: 120, visible: true, radius: 8,
        imageRef: { scope: 'board', id: 'asset-good-2' }, imageCrop: null, appearance: { imageOpacity: 100 }
    };
    diagram.nodes.push(smallImg);
    scene.nodeById.set(smallImg.id, smallImg);
    scene.cardOrder.set(smallImg.id, 999);
    scene.nodes = lcCtx.createSceneVisibility(diagram.nodes.map(n => lcCtx.geneoSceneNodeEntry(n)));
    lcCtx.geneoPresentSceneVisibilityBody(scene, {
        clientWidth: 1200, clientHeight: 900, scrollLeft: 0, scrollTop: 0,
        camera: { x: 0, y: 0, k: 0.09 }
    });
    const smallImgView = scene._pixi.cardViews.get('img-small-qa');
    assert.ok(smallImgView, 'small image view created at marker zoom (<15%)');
    assert.equal(scene.detailByNode.get('img-small-qa'), 'marker');
    assert.equal(smallImgView.portrait.layer.visible, false, 'portrait sprite hidden at marker detail');
    const lightMarkerOps = smallImgView.imageBackground.ops.slice(
        smallImgView.imageBackground.ops.map(op => op[0]).lastIndexOf('clear') + 1
    );
    const lightFill = lightMarkerOps.find(op => op[0] === 'fill');
    const lightStrokes = lightMarkerOps.filter(op => op[0] === 'stroke');
    assert.equal(lightFill?.[1]?.color, 0xe6e9ec, 'light marker placeholder uses surface-dim fill');
    assert.ok(lightFill?.[1]?.alpha >= 0.45, 'light marker placeholder fill has visible alpha');
    assert.ok(lightStrokes.length >= 2, 'light marker placeholder paints outline and mountain glyph');
    assert.equal(lightStrokes[0]?.[1]?.color, 0x718087, 'light marker outline uses high-contrast --gg-outline');
    assert.ok(lightStrokes[0]?.[1]?.width >= 2 && lightStrokes[0]?.[1]?.alpha >= 0.85,
        'light marker outline uses strong width and alpha');
    assert.equal(lightStrokes[1]?.[1]?.color, 0x515e63, 'light marker glyph uses --gg-text-secondary');
    assert.ok(lightStrokes[1]?.[1]?.width >= 2.5 && lightStrokes[1]?.[1]?.alpha >= 0.8,
        'light marker glyph uses strong width and alpha');

    // Switch to Dark theme at marker zoom: placeholder switches to high-contrast dark surface/outline/glyph tokens
    theme = 'dark';
    lcCtx.geneoPresentSceneVisibilityBody(scene, {
        clientWidth: 1200, clientHeight: 900, scrollLeft: 0, scrollTop: 0,
        camera: { x: 0, y: 0, k: 0.09 }
    });
    const darkMarkerOps = smallImgView.imageBackground.ops.slice(
        smallImgView.imageBackground.ops.map(op => op[0]).lastIndexOf('clear') + 1
    );
    const darkFill = darkMarkerOps.find(op => op[0] === 'fill');
    const darkStrokes = darkMarkerOps.filter(op => op[0] === 'stroke');
    assert.equal(darkFill?.[1]?.color, 0x30393d, 'dark marker placeholder uses surface-bright fill');
    assert.equal(darkStrokes[0]?.[1]?.color, 0x77848a, 'dark marker outline uses --gg-outline');
    assert.equal(darkStrokes[1]?.[1]?.color, 0xb7c1c5, 'dark marker glyph uses --gg-text-secondary');
    assert.notEqual(darkFill?.[1]?.color, lightFill?.[1]?.color, 'marker placeholder fill adapts between Light and Dark themes');
    assert.notEqual(darkStrokes[1]?.[1]?.color, lightStrokes[1]?.[1]?.color, 'marker placeholder glyph adapts between Light and Dark themes');
    theme = 'light';

    const smallJob = jobQueue.at(-1);
    assert.equal(smallJob?.request?.source, 'data:image/good-2');
    smallJob.ready('blob:small-qa-ready');
    decodeQueue.shift().resolve();
    await Promise.resolve();
    await Promise.resolve();
    runPass();
    assert.equal(scene.detailByNode.get('img-small-qa'), 'full');
    assert.equal(smallImgView.portrait.layer.visible, true, 'portrait sprite restores at full detail');
    const lastClearIdx = smallImgView.imageBackground.ops.map(op => op[0]).lastIndexOf('clear');
    assert.equal(smallImgView.imageBackground.ops.slice(lastClearIdx + 1).some(op => op[0] === 'fill'), false,
        'transparent default image clears placeholder fill when returning to full detail');

    // Failed image with transparent fill paints neutral placeholder fill behind imageFallbackGroup
    const failedImgBgOps = scene._pixi.cardViews.get('img-cache-fail')?.imageBackground?.ops || [];
    const failedLastClear = failedImgBgOps.map(op => op[0]).lastIndexOf('clear');
    assert.ok(failedImgBgOps.slice(failedLastClear + 1).some(op => op[0] === 'fill' && op[1]?.alpha > 0),
        'failed transparent image paints neutral placeholder fill behind fallback badge');

    // 6. WebGL context loss & restore legitimately clears failed media state for retry
    canvasEl.listeners.webglcontextlost?.({ preventDefault() {} });
    canvasEl.listeners.webglcontextrestored?.();
    assert.equal(scene.imageMediaState.has('img-cache-fail'), false, 'webglcontextrestored clears failed state for retry');

    lcCtx.GeneoPixiRenderer.destroyAll();
}

async function runMsdfTypographyRegressionTests()
{
    const read = rel => geneographFiles.groupSource(rel) ?? fs.readFileSync(path.join(__dirname, '../../', rel), 'utf8');
    const medium = JSON.parse(read('src/assets/geneograph-board-font/medium.json'));
    const semibold = JSON.parse(read('src/assets/geneograph-board-font/semibold.json'));
    const extraWeights = ['date', 'bold', 'extrabold'].map(name => ({
        data: JSON.parse(read('src/assets/geneograph-board-font/' + name + '.json')),
        image: 'data:image/png;base64,' + name
    }));

    const sampleLabels = [
        'Silver Whiskerfield',
        'Luna Purrington',
        'Dr. Archibald Whiskerfield — II',
        'Сильвер Вискерфилд · 1998 – 2026',
        'Луна Пуррингтон · родился: Pawford…'
    ];
    for (const sample of sampleLabels)
    {
        for (const ch of sample)
        {
            assert.ok(Object.hasOwn(medium.chars, ch), `Medium MSDF covers "${ch}" in "${sample}"`);
            assert.ok(Object.hasOwn(semibold.chars, ch), `SemiBold MSDF covers "${ch}" in "${sample}"`);
        }
    }

    let scriptStartedBeforeInitResolved = false;
    let initResolve;
    const initGate = new Promise(resolve => { initResolve = resolve; });
    const appInstances = [];

    class DeferredInitApp extends FakeApplication
    {
        constructor()
        {
            super();
            appInstances.push(this);
        }
        async init(opts)
        {
            lastInitOpts = opts;
            await initGate;
        }
    }

    class FontBitmapText extends FakeBitmapText {}
    class FontText extends FakeBitmapText {}

    const fontCache = new Map();
    const msdfCtx = vm.createContext({
        GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
        assert,
        URLSearchParams,
        Path2D: undefined,
        setTimeout,
        clearTimeout,
        location: { search: '' },
        performance: { now: () => 0 },
        Image: class
        {
            decode() { return Promise.resolve(); }
        },
        document: {
            head: {
                appendChild(script)
                {
                    scriptStartedBeforeInitResolved = appInstances.length === 0;
                    msdfCtx.geneoBoardFontAssets = [
                        { data: medium, image: 'data:image/png;base64,medium' },
                        { data: semibold, image: 'data:image/png;base64,semibold' }, ...extraWeights
                    ];
                    script.onload?.();
                }
            },
            documentElement: { getAttribute: () => 'light' },
            createElement: () => ({
                width: 1, height: 1, style: {}, hidden: false,
                setAttribute() {}, remove() {},
                getContext: () => ({
                    fillStyle: '#000', isPointInStroke: () => true, isContextLost: () => false,
                    resetTransform() {}, clearRect() {}, setTransform() {}, roundRect() {},
                    save() {}, restore() {}, beginPath() {}, setLineDash() {}, fill() {}, stroke() {}
                })
            })
        },
        getComputedStyle: () => ({ getPropertyValue: () => '#2b7a58' }),
        state: { theme: 'light', geneoZoom: 100 },
        PIXI: {
            Application: DeferredInitApp,
            Container: FakeContainer,
            Graphics: FakeGraphics,
            GraphicsContext: FakeGraphicsContext,
            BitmapText: FontBitmapText,
            Text: FontText,
            Cache: {
                get: k => fontCache.get(k),
                set: (k, v) => fontCache.set(k, v),
                remove: k => fontCache.delete(k)
            },
            BitmapFont: class
            {
                constructor({ data })
                {
                    this.fontFamily = data.fontFamily;
                    this.chars = data.chars;
                }
                static install() {}
                static uninstall() {}
                destroy() {}
            },
            Texture: { from: () => ({ width: 512, height: 512, destroy() {} }) }
        },
        geneoCanvasRuntime: { bounds: { left: 0, top: 0, width: 1200, height: 800 }, objectHighlight: 'none', sceneVisibility: null },
        geneoSelectedNodeIdSet: () => new Set(),
        geneoSelectedConnectionIdSet: () => new Set(),
        geneoNodeEffectiveVisible: () => true,
        geneoOrderedBoardNodes: nodes => nodes,
        geneoObjectPaintOrder: () => 20,
        geneoDrawingWorldPoints: () => [],
        geneoNodeCornerRadius: () => 8,
        normalizeGeneographShapeKind: () => 'rectangle',
        ...geneoDisplayOwnerStubs,
        geneoNodeTitle: node => node.title || node.id,
        geneoNumber: (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback),
        geneoResolveVisibleNodeAppearance: () => ({
            fill: { color: '#ffffff', enabled: true },
            stroke: { color: '#cccccc', enabled: true },
            text: { color: '#111111', enabled: true },
            strokeWidth: 1, strokePattern: 'solid'
        }),
        geneoPaintCssColor: paint => paint?.color || '#ffffff',
        geneoEffectiveNodeShadow: () => false,
        geneoNodeLinkStatus: () => null,
        geneoCardPaintDescriptor: node => ({
            node,
            shape: 'rectangle',
            radius: 8,
            fillColor: '#ffffff',
            strokeColor: '#cccccc',
            strokeEnabled: true,
            strokeWidth: 1,
            dash: [],
            shadowEnabled: false,
            textColor: '#111111',
            placeName: null,
            titleLine: '',
            personInfo: {
                showPhoto: false,
                nameText: 'Сильвер Вискерфилд',
                nameFont: '19px',
                nameX: node.x + 12,
                nameY: node.y + 30,
                available: 180,
                align: 'left',
                textColor: '#111111',
                weight: 650,
                detailsFontSize: 13,
                detailLines: ['род. 1998 · Pawford']
            }
        }),
        requestAnimationFrame: () => 1,
        cancelAnimationFrame: () => {}
    });

    vm.runInContext(pixiSrc, msdfCtx);

    const msdfScene = makeScene([], [], 'msdf-board');
    msdfCtx.geneoCanvasRuntime.sceneVisibility = msdfScene;
    msdfCtx.GeneoPixiRenderer.ensureReady(msdfScene);
    assert.equal(scriptStartedBeforeInitResolved, true, 'MSDF preload begins immediately in parallel with app.init()');

    // Let preload script + image decode settle before app.init() resolves
    await new Promise(resolve => setImmediate(resolve));
    initResolve();
    await new Promise(resolve => setImmediate(resolve));

    const pNode = { id: 'p-ru', type: 'person', x: 10, y: 10, width: 220, height: 100 };
    const panelNode = { id: 'panel-title', type: 'panel', x: 260, y: 10, width: 220, height: 120, title: 'Family rail QA' };
    const cjkPanelNode = { id: 'panel-cjk', type: 'panel', x: 260, y: 150, width: 220, height: 120, title: '家族 Title' };
    const textBlockNode = { id: 'text-plain', type: 'text', x: 10, y: 150, width: 420, height: 80, text: '1000 person cards · internal canvas QA' };
    msdfCtx.geneoCardPaintDescriptor = node => node.type === 'panel'
        ? {
            node, shape: 'rectangle', radius: 8, fillColor: '#ffffff', strokeColor: '#cccccc',
            strokeEnabled: true, strokeWidth: 1, dash: [], shadowEnabled: false,
            textColor: '#111111', placeName: null, titleLine: node.title, personInfo: null
        }
        : node.type === 'text'
        ? {
            node, shape: 'rectangle', radius: 0, fillColor: 'none', strokeColor: 'none',
            strokeEnabled: false, strokeWidth: 0, dash: [], shadowEnabled: false,
            textColor: '#ffffff', placeName: null, titleLine: '', textContent: node.text,
            textDetail: 'full', fontSize: 18, personInfo: null
        }
        : ({
            node,
            shape: 'rectangle',
            radius: 8,
            fillColor: '#ffffff',
            strokeColor: '#cccccc',
            strokeEnabled: true,
            strokeWidth: 1,
            dash: [],
            shadowEnabled: false,
            textColor: '#111111',
            placeName: null,
            titleLine: '',
            personInfo: {
                showPhoto: false,
                nameText: 'Сильвер Вискерфилд',
                nameFont: '19px',
                nameX: node.x + 12,
                nameY: node.y + 30,
                available: 180,
                align: 'left',
                textColor: '#111111',
                weight: 650,
                detailsFontSize: 13,
                detailLines: ['род. 1998 · Pawford']
            }
        });
    assert.equal(msdfCtx.GeneoPixiRenderer.getStatus(msdfScene).ready, true);
    assert.equal(
        msdfCtx.GeneoPixiRenderer.presentCards(msdfScene, { x: 0, y: 0, k: 1 }, [{
            bottom: true,
            entries: [
                { key: 'p-ru', node: pNode },
                { key: 'panel-title', node: panelNode },
                { key: 'panel-cjk', node: cjkPanelNode },
                { key: 'text-plain', node: textBlockNode }
            ]
        }]),
        true
    );
    const pView = msdfScene._pixi.cardViews.get('p-ru');
    assert.ok(pView.nameLabel instanceof FontBitmapText, 'person name renders with preloaded MSDF BitmapText on first frame');
    assert.equal(pView.nameLabel.geneoBoardFont, 'Geneograph Board 600', 'SemiBold MSDF selected for Cyrillic name');
    assert.equal(pView.nameLabel.roundPixels, false, 'MSDF BitmapText disables per-glyph roundPixels to avoid quad distortion');
    assert.ok(pView.detailLabels[0] instanceof FontBitmapText, 'person detail line renders with preloaded MSDF BitmapText on first frame');
    assert.equal(pView.detailLabels[0].geneoBoardFont, 'Geneograph Board 500', 'Medium MSDF selected for detail line');
    assert.equal(pView.detailLabels[0].roundPixels, false, 'detail MSDF BitmapText disables per-glyph roundPixels');

    const panelView = msdfScene._pixi.cardViews.get('panel-title');
    const panelTitle = panelView.container.children.find(child => child instanceof FontBitmapText);
    assert.ok(panelTitle, 'panel title with supported glyphs uses SemiBold MSDF BitmapText');
    assert.equal(panelTitle.geneoBoardFont, 'Geneograph Board 600');
    assert.equal(panelTitle.roundPixels, false, 'panel title MSDF BitmapText disables per-glyph roundPixels');

    const textBlockView = msdfScene._pixi.cardViews.get('text-plain');
    const textBlockLabel = textBlockView.container.children.find(child => child instanceof FontBitmapText);
    assert.ok(textBlockLabel, 'plain text block renders directly with Medium MSDF BitmapText');
    assert.equal(textBlockLabel.geneoBoardFont, 'Geneograph Board 500');
    assert.equal(textBlockLabel.roundPixels, false, 'text block MSDF BitmapText disables per-glyph roundPixels');

    const cjkPanelView = msdfScene._pixi.cardViews.get('panel-cjk');
    const cjkPanelTitle = cjkPanelView.container.children.find(child => child instanceof FontText);
    assert.ok(cjkPanelTitle, 'non-MSDF panel title falls back to high-res PIXI.Text');
    assert.equal(cjkPanelTitle.geneoBoardFont, null);
    assert.equal(cjkPanelTitle.roundPixels, true, 'PIXI.Text fallback enables roundPixels: true');
    assert.equal(cjkPanelTitle.autoGenerateMipmaps, true, 'PIXI.Text fallback enables autoGenerateMipmaps: true');
    assert.ok(cjkPanelTitle.resolution >= 3, 'PIXI.Text fallback uses high resolution (>= 3)');

    // Exercise the same loaded atlas through the reduced Chart stages.
    const chartDescriptor = msdfScene.cardPaintCache.get('p-ru');
    const cardRuns = [{ bottom: true, entries: [{ key: 'p-ru', node: pNode }] }];
    msdfScene.cardOrder.set('p-ru', 0);
    for (const [detail, scale, size] of [
        ['full', 1, 19], ['short', .59, 20], ['compact', .45, 25],
        ['identity', .41, 34], ['thumbnail', .23, 50], ['label', .14, 70], ['marker', .1, 0]
    ])
    {
        const chartRows = detail === 'marker' ? [] : [
            { text: 'Анна', weight: detail === 'label' ? 800 : 600, size, x: pNode.x + 12, y: pNode.y + 30,
                align: 'left', available: 180, color: '#111111' }
        ];
        msdfScene.cardPaintCache.set('p-ru', { ...chartDescriptor,
            personInfo: { ...chartDescriptor.personInfo, chart: true, chartStage: detail, chartRows } });
        assert.equal(msdfCtx.GeneoPixiRenderer.presentCards(msdfScene, { x: 0, y: 0, k: scale }, cardRuns), true);
        const view = msdfScene._pixi.cardViews.get('p-ru');
        const visibleLabels = (view.chartLabels || []).filter(label => label.visible);
        assert.equal(visibleLabels.length, detail === 'marker' ? 0 : 1);
        for (const label of visibleLabels)
        {
            assert.ok(label instanceof FontBitmapText);
            assert.equal(label.geneoBoardFont, detail === 'label' ? 'Geneograph Board 800' : 'Geneograph Board 600');
            assert.equal(label.style.fontSize, size, 'preserve the stage font size');
        }
    }

    // Restore the existing link indicator in Pixi, not just the native overlay.
    const linkDescriptor = { ...chartDescriptor, personInfo: { ...chartDescriptor.personInfo,
        chart: true, chartStage: 'full', chartRows: [] } };
    let indicatorView;
    for (const status of ['linked', 'differs', 'attention', 'board', null])
    {
        msdfScene.cardPaintCache.set('p-ru', { ...linkDescriptor, linkStatus: status });
        assert.equal(msdfCtx.GeneoPixiRenderer.beginScenePass(msdfScene), true);
        assert.equal(msdfCtx.GeneoPixiRenderer.presentCards(msdfScene, { x: 0, y: 0, k: 1 }, cardRuns), true);
        assert.equal(msdfCtx.GeneoPixiRenderer.endScenePass(msdfScene, { x: 0, y: 0, k: 1 }), true);
        const view = msdfScene._pixi.cardViews.get('p-ru');
        indicatorView ??= view;
        assert.equal(view, indicatorView, 'status changes patch the retained card');
        if (status)
        {
            assert.ok(view.linkIndicator instanceof FakeGraphics);
            assert.equal(view.container.children.at(-1), view.linkIndicator);
            assert.ok(view.linkIndicator.ops.some(op => op[0] === 'ellipse' && op[3] === 4));
            assert.ok(view.linkIndicatorKey.includes(status));
        }
        else assert.equal(view.linkIndicator, null, 'disabled field removes the status dot');
    }
    msdfScene.cardPaintCache.set('p-ru', { ...linkDescriptor, personInfo: null, linkStatus: 'linked' });
    assert.equal(msdfCtx.GeneoPixiRenderer.presentCards(msdfScene, { x: 0, y: 0, k: .1 }, cardRuns), true);
    assert.ok(msdfScene._pixi.cardViews.get('p-ru').linkIndicator, 'semantic reduction does not discard the enabled indicator');

    msdfCtx.GeneoPixiRenderer.destroyAll();
}

async function runWebgl2GracefulFailureTests()
{
    const makeCtx = initImpl =>
    {
        let destroyed = 0;
        let requested = 0;
        let statusText = '';
        let statusRemoved = false;
        class TestApp
        {
            constructor()
            {
                this.stage = new FakeContainer();
                this.canvas = { style: {}, hidden: false, className: '', setAttribute() {}, addEventListener() {}, remove() {} };
                this.renderer = { resolution: 1, resize() {} };
            }
            async init(opts) { return initImpl(this, opts); }
            render() {}
            destroy() { destroyed++; }
        }
        const runtime = { bounds: { left: 0, top: 0 }, sceneVisibility: null };
        const ctx = vm.createContext({
            GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
            assert,
            URLSearchParams,
            performance: { now: () => 0 },
            location: { search: '' },
            document: {
                head: { appendChild() {} },
                body: { appendChild() {} },
                documentElement: { getAttribute: () => 'light' },
                createElement: () => ({
                    className: '',
                    setAttribute() {},
                    remove() { statusRemoved = true; },
                    get textContent() { return statusText; },
                    set textContent(v) { statusText = v; }
                })
            },
            getComputedStyle: () => ({ getPropertyValue: () => '#2b7a58' }),
            state: { theme: 'light', geneoZoom: 100, selectedGeneoNodeIds: [], selectedGeneoConnectionIds: [] },
            PIXI: {
                Application: TestApp,
                Container: FakeContainer,
                Graphics: FakeGraphics,
                GraphicsContext: FakeGraphicsContext,
                BitmapText: FakeBitmapText,
                Text: FakeBitmapText,
                Sprite: FakeSprite,
                Texture: { from: img => ({ width: img?.naturalWidth || 100, height: img?.naturalHeight || 100, destroy() {} }) }
            },
            t: s => s,
            geneoCanvasRuntime: runtime,
            geneoSelectedNodeIdSet: () => new Set(),
            geneoSelectedConnectionIdSet: () => new Set(),
            geneoNodeEffectiveVisible: () => true,
            geneoOrderedBoardNodes: nodes => nodes,
            geneoObjectPaintOrder: () => 20,
            geneoDrawingWorldPoints: () => [],
            geneoNodeCornerRadius: () => 6,
            normalizeGeneographShapeKind: kind => kind || 'rectangle',
            ...geneoDisplayOwnerStubs,
            geneoNodeTitle: n => n.id,
            geneoNumber: v => Number(v) || 0,
            geneoResolveVisibleNodeAppearance: () => ({ fill: { color: '#ffffff', enabled: true }, stroke: { color: '#cccccc', enabled: true }, text: { color: '#111111', enabled: true }, strokeWidth: 1, strokePattern: 'solid' }),
            geneoPaintCssColor: p => p?.color || '#ffffff',
            geneoEffectiveNodeShadow: () => false,
            geneoNodeLinkStatus: () => null,
            requestAnimationFrame: () => 1,
            cancelAnimationFrame: () => {}
        });
        vm.runInContext(presentationSrc + '\n' + pixiSrc + '\n' + sceneSrc, ctx);
        const scene = makeScene([], [], 'webgl-fail-board');
        const viewportChildren = [];
        const viewportHost = { appendChild(el) { viewportChildren.push(el); } };
        let wrapPrepends = 0;
        scene.wrap.closest = sel => (sel === '[data-geneo-canvas-viewport]' ? viewportHost : null);
        scene.wrap.prepend = () => { wrapPrepends++; };
        scene.frame = { request() { requested++; }, cancel() {}, flush() {} };
        runtime.sceneVisibility = scene;
        return { ctx, scene, stats: () => ({ destroyed, requested, statusText, statusRemoved, viewportChildren, wrapPrepends }) };
    };

    // 1. Blocked WebGL init rejection marks failed=true cleanly and surfaces unavailable banner in non-scrolling viewport
    const blocked = makeCtx(async (_app, opts) =>
    {
        assert.deepEqual([...opts.preference], ['webgl']);
        assert.equal(opts.preferWebGLVersion, 2);
        throw new Error('No available renderer for the current environment');
    });
    assert.equal(blocked.ctx.GeneoPixiRenderer.ensureReady(blocked.scene), false);
    await new Promise(resolve => setImmediate(resolve));
    const blockedStatus = blocked.ctx.GeneoPixiRenderer.getStatus(blocked.scene);
    assert.equal(blockedStatus.failed, true);
    assert.equal(blockedStatus.ready, false);
    assert.equal(blockedStatus.initializing, false);
    assert.equal(blocked.ctx.GeneoPixiRenderer.ensureReady(blocked.scene), false);
    blocked.ctx.geneoUpdateSceneGraphicsStatus(blocked.scene, blockedStatus);
    // The harness geneoText returns keys; the English catalog holds the message.
    assert.equal(blocked.stats().statusText, 'scene.graphicsUnavailable');
    assert.equal(JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales/en/geneograph.json'), 'utf8')).scene.graphicsUnavailable,
        'Graphics acceleration is unavailable. Check your browser graphics settings.');
    assert.equal(blocked.stats().viewportChildren.length, 1, 'status banner mounts inside non-scrolling viewport host');
    assert.equal(blocked.stats().wrapPrepends, 0, 'status banner does NOT mount inside scrolled canvas wrap');
    blocked.ctx.GeneoPixiRenderer.destroyAll();

    // 2. Non-WebGL backend (e.g. accidental WebGPU) is rejected & destroyed cleanly
    const nonWebgl = makeCtx(async app => { app.renderer = { name: 'webgpu', type: 2, resize() {} }; });
    nonWebgl.ctx.GeneoPixiRenderer.ensureReady(nonWebgl.scene);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(nonWebgl.ctx.GeneoPixiRenderer.getStatus(nonWebgl.scene).failed, true);
    assert.equal(nonWebgl.ctx.GeneoPixiRenderer.getStatus(nonWebgl.scene).ready, false);
    assert.equal(nonWebgl.stats().destroyed, 1, 'non-WebGL renderer destroyed on rejection');
    nonWebgl.ctx.GeneoPixiRenderer.destroyAll();

    // 3. WebGL1 context is rejected in favor of WebGL2-only enforcement
    const webgl1 = makeCtx(async app => { app.renderer = { name: 'webgl', type: 1, context: { webGLVersion: 1 }, resize() {} }; });
    webgl1.ctx.GeneoPixiRenderer.ensureReady(webgl1.scene);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(webgl1.ctx.GeneoPixiRenderer.getStatus(webgl1.scene).failed, true);
    assert.equal(webgl1.ctx.GeneoPixiRenderer.getStatus(webgl1.scene).ready, false);
    assert.equal(webgl1.stats().destroyed, 1, 'WebGL1 renderer destroyed on WebGL2 enforcement');
    webgl1.ctx.GeneoPixiRenderer.destroyAll();

    // 4. Runtime app.render() failure (e.g. UBO/driver failure) marks failed=true instead of throwing uncaught
    let throwOnRender = true;
    const renderCrash = makeCtx(async app =>
    {
        app.renderer = { name: 'webgl', type: 1, context: { webGLVersion: 2 }, resize() {} };
        app.render = () => { if (throwOnRender) throw new Error('UniformBufferBatch: ubo batch got too big'); };
    });
    renderCrash.ctx.GeneoPixiRenderer.ensureReady(renderCrash.scene);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(renderCrash.ctx.GeneoPixiRenderer.getStatus(renderCrash.scene).ready, true);
    renderCrash.ctx.geneoUpdateSceneGraphicsStatus(renderCrash.scene, renderCrash.ctx.GeneoPixiRenderer.getStatus(renderCrash.scene));
    assert.equal(renderCrash.ctx.GeneoPixiRenderer.presentCards(renderCrash.scene, { x: 0, y: 0, k: 1 },
        [{ bottom: true, entries: [{ key: 'c1', node: { id: 'c1', type: 'shape', x: 0, y: 0, width: 40, height: 40 } }] }]), false);
    const crashedStatus = renderCrash.ctx.GeneoPixiRenderer.getStatus(renderCrash.scene);
    assert.equal(crashedStatus.failed, true);
    assert.equal(crashedStatus.ready, false);
    renderCrash.ctx.geneoUpdateSceneGraphicsStatus(renderCrash.scene, crashedStatus);
    assert.equal(renderCrash.stats().statusText, 'scene.graphicsUnavailable');
    renderCrash.ctx.GeneoPixiRenderer.destroyAll();
}

async function runUndoRedoRetentionRegressionTests()
{
    let texturesCreated = 0;
    let texturesDestroyed = 0;
    let cacheDisposes = 0;
    let cacheSubscribes = 0;
    let richSnapshots = 0;
    const jobQueue = [];
    const decodeQueue = [];
    const canvas = {
        style: {}, hidden: false, parentNode: null, className: '',
        setAttribute() {}, addEventListener() {}, remove() { this.parentNode = null; }
    };
    class RetApp
    {
        constructor()
        {
            this.stage = new FakeContainer();
            this.canvas = canvas;
            this.renderer = { name: 'webgl', type: 1, context: { webGLVersion: 2 }, resolution: 1, resize() {} };
        }
        async init() {}
        render() {}
        destroy() {}
    }
    let activeBoard = { id: 'board-undo-redo', diagram: null };
    let activeDiagram = null;
    const runtime = { bounds: { left: 0, top: 0, width: 1200, height: 900 }, sceneVisibility: null };
    const sourceById = new Map([
        ['img-a', { available: true, width: 640, height: 480, photo: { src: 'data:image/keep-a', width: 640, height: 480 } }],
        ['img-del', { available: true, width: 640, height: 480, photo: { src: 'data:image/del', width: 640, height: 480 } }]
    ]);
    class RetImg
    {
        constructor() { this.naturalWidth = 640; this.naturalHeight = 480; }
        decode() { return new Promise((resolve, reject) => decodeQueue.push({ resolve, reject })); }
    }
    const retCtx = vm.createContext({
        GENEO_SOCKET_MIN_ZOOM: .25, geneoSocketScale: () => 1,
        assert,
        URLSearchParams,
        Image: RetImg,
        geneoBoardFontAssets: [],
        performance: { now: () => 0 },
        location: { search: '' },
        document: {
            activeElement: null,
            head: { appendChild() {} },
            body: { appendChild() {} },
            documentElement: { getAttribute: () => 'light' },
            createElement: tag => tag === 'template'
                ? { _h: '', set innerHTML(v) { this._h = v; }, get content() {
                    const m = this._h.match(/data-geneo-node="([^"]+)"/);
                    return { firstElementChild: { dataset: { geneoNode: m?.[1] || '' }, style: { setProperty() {} }, attrs: new Set(),
                        hasAttribute(n) { return this.attrs.has(n); }, toggleAttribute(n, f) { if (f) this.attrs.add(n); else this.attrs.delete(n); },
                        remove() {}, querySelector: () => tag === 'template' ? { offsetLeft: 8, offsetTop: 8, offsetWidth: 160, offsetHeight: 60 } : null,
                        querySelectorAll: () => [] } };
                } }
                : { width: 1, height: 1, style: {}, hidden: false, setAttribute() {}, addEventListener() {}, remove() {},
                    getContext: () => ({ fillStyle: '#000', drawImage() {}, isPointInStroke: () => false, isContextLost: () => false,
                        measureText: () => ({ fontBoundingBoxAscent: 97, fontBoundingBoxDescent: 24 }) }) }
        },
        getComputedStyle: () => ({ getPropertyValue: () => '#2b7a58' }),
        state: { theme: 'light', geneoZoom: 100, selectedGeneoNodeIds: [], selectedGeneoConnectionIds: [] },
        geneoCanvasRuntime: runtime,
        geneoPointerState: null,
        geneoImageCropRuntime: null,
        geneoExportTextItems: (nodes, project) =>
        {
            richSnapshots++;
            const rect = { left: 0, top: 0, width: 160, height: 60 };
            project(new Map(nodes.map(node => [node.id, { getBoundingClientRect: () => rect, querySelector: () => ({ getBoundingClientRect: () => rect }) }])));
            return Promise.resolve();
        },
        geneoSvgProjectRichText: group => group.children.push({ localName: 'text', textContent: 'Rich', getAttribute: () => null }),
        geneoSvgElement: () => ({ children: [] }),
        geneoTextDecorations: () => [],
        GENEO_EXPORT_FONT_STACK: 'sans-serif',
        PIXI: {
            Application: RetApp,
            Container: FakeContainer,
            Graphics: FakeGraphics,
            GraphicsContext: FakeGraphicsContext,
            BitmapText: FakeBitmapText,
            Text: FakeBitmapText,
            Sprite: FakeSprite,
            CanvasTextMetrics: { measureFont: () => ({ ascent: 14 }) },
            ImageSource: class { constructor(opts) { this.opts = opts; } },
            Texture: class
            {
                constructor(opts = {}) { texturesCreated++; this.source = opts.source; this.uid = texturesCreated; this.width = 640; this.height = 480; }
                destroy() { texturesDestroyed++; }
                static from(res) { return new this({ source: res }); }
            }
        },
        renderGeneographObject: n => `<article data-geneo-node="${n.id}"><div class="geneo-rich-text-copy"></div></article>`,
        bindGeneographCanvasObjects() {},
        syncGeneographAutoPersonCardHeights() {},
        syncGeneographPersonCardTextFit() {},
        syncGeneographAutoPlaceSizes() {},
        geneoSelectedNodeIdSet: () => new Set(),
        geneoSelectedConnectionIdSet: () => new Set(),
        geneoNodeEffectiveVisible: () => true,
        geneoOrderedBoardNodes: nodes => nodes,
        geneoObjectPaintOrder: () => 20,
        geneoDrawingWorldPoints: () => [],
        geneoNodeCornerRadius: n => n?.radius ?? 0,
        normalizeGeneographShapeKind: k => k || 'rectangle',
        ...geneoDisplayOwnerStubs,
        geneoNodeTitle: n => n.title || n.id,
        geneoNumber: (v, f) => Number.isFinite(v) ? v : f,
        geneoResolveVisibleNodeAppearance: () => ({ fill: { color: '#ffffff', enabled: true }, stroke: { color: '#ccc', enabled: true }, text: { color: '#111', enabled: true }, strokeWidth: 1, strokePattern: 'solid' }),
        geneoPaintCssColor: p => p?.color || '#ffffff',
        geneoEffectiveNodeShadow: () => false,
        geneoNodeLinkStatus: () => null,
        resolveGeneographImageSource: n => sourceById.get(n.imageRef?.id) || { available: false, photo: null, width: 0, height: 0 },
        geneoImageCropMetrics: () => null,
        portraitThumbnailSource: p => p.src,
        portraitThumbnailTier: () => 512,
        portraitThumbnailLimits: { tiers: [128, 256, 512] },
        createPortraitThumbnailCache: () => ({
            subscribe(key, req, ready)
            {
                cacheSubscribes++;
                const job = { key, req, ready, released: false };
                jobQueue.push(job);
                return () => { job.released = true; };
            },
            dispose() { cacheDisposes++; }
        }),
        getPhoto: id => id === 'ph-person' ? { id, src: 'data:image/person-ph', width: 400, height: 400 } : null,
        geneoPersonAvatarModel: () => ({ projectId: 'pr', primaryPhotoId: 'ph-person', primaryPhotoCrop: null,
            photo: { id: 'ph-person', src: 'data:image/person-ph', width: 400, height: 400 },
            embeddedPhoto: null, photoRegion: null, hasBoardPhoto: false }),
        normalizePersonPhotoCrop: () => null,
        photoPersonRegion: () => null,
        geneoPersonCardEffectiveSettings: () => ({ style: 'standard', fields: { photo: true }, nameFontSize: 16, detailsFontSize: 13 }),
        geneoPersonAvatarPaint: () => ({ fill: '#e0e0e0', ink: '#111111' }),
        geneoPersonCardPhotoBaseSize: () => 64,
        geneoPersonInitials: () => 'AW',
        geneoPersonCardDisplayName: () => 'Augustus',
        geneoPersonDetailLines: () => [],
        geneoPersonCardVitalDateLabel: () => '',
        selectedGeneographBoard: () => activeBoard,
        selectedGeneographDiagram: () => activeDiagram,
        geneoScrollCamera: () => ({ x: 0, y: 0, k: 1 }),
        renderGeneographConnectors() {},
        requestAnimationFrame: cb => cb,
        cancelAnimationFrame: () => {}
    });
    vm.runInContext(presentationSrc + '\n' + pixiSrc + '\n' + sceneSrc, retCtx);
    retCtx.geneoPersonDetailLines = () => [];

    const makeStage = () =>
    {
        const wrap = {
            clientWidth: 1200, clientHeight: 900, scrollLeft: 0, scrollTop: 0,
            addEventListener() {}, removeEventListener() {}
        };
        const boardSpace = { firstChild: null, insertBefore() {} };
        const stage = {
            isConnected: true, parentNode: boardSpace,
            classList: { contains: () => false },
            closest: () => wrap,
            querySelector: sel => sel === '.geneo-connections' ? { querySelectorAll: () => [] } : null,
            insertBefore() {}, addEventListener() {}, removeEventListener() {},
            focus() {}, toggleAttribute() {}
        };
        return { wrap, stage };
    };
    const makeDiagram = (includeDeleted, xShift = 0) => ({
        id: 'd-undo',
        people: [{ id: 'p-1', projectId: 'pr', firstName: 'Augustus', lastName: 'W', primaryPhotoId: 'ph-person', treePersonId: 'p-1' }],
        connections: [],
        nodes: [
            { id: 'img-keep', type: 'image', title: 'Keep', x: 20 + xShift, y: 20, width: 240, height: 180, visible: true, radius: 0, imageRef: { scope: 'board', id: 'img-a' } },
            { id: 'person-keep', type: 'person', personId: 'p-1', x: 300, y: 20, width: 220, height: 120, visible: true, radius: 8 },
            { id: 'rich-keep', type: 'sticky', x: 560, y: 20, width: 180, height: 90, visible: true, text: 'Rich', textFormat: 'quill-delta-v1', textDelta: { ops: [{ insert: 'Rich', attributes: { bold: true } }] } },
            ...(includeDeleted ? [{ id: 'img-drop', type: 'image', title: 'Drop', x: 800, y: 20, width: 160, height: 120, visible: true, radius: 0, imageRef: { scope: 'board', id: 'img-del' } }] : [])
        ]
    });

    const mount1 = makeStage();
    activeDiagram = makeDiagram(true, 0);
    activeBoard.diagram = activeDiagram;
    retCtx.geneoMountSceneVisibility(mount1.stage, activeDiagram);
    await new Promise(resolve => setImmediate(resolve)); // app.init settles
    const scene1 = runtime.sceneVisibility;
    retCtx.geneoPresentSceneVisibility(scene1); // schedules portrait/image/rich jobs

    // Resolve all initial media jobs + rich snapshot
    await Promise.resolve();
    while (jobQueue.length)
    {
        const job = jobQueue.shift();
        job.ready('blob:' + job.req.source);
    }
    while (decodeQueue.length) decodeQueue.shift().resolve();
    await new Promise(resolve => setImmediate(resolve));
    while (decodeQueue.length) decodeQueue.shift().resolve();
    await new Promise(resolve => setImmediate(resolve));
    retCtx.geneoPresentSceneVisibility(scene1);

    assert.equal(scene1._pixi.cardViews.get('img-keep').portrait.hasReadyTexture(), true, 'img-keep GPU texture ready');
    assert.equal(scene1._pixi.cardViews.get('person-keep').portrait.hasReadyTexture(), true, 'person-keep GPU texture ready');
    assert.equal(scene1._pixi.cardViews.get('img-drop').portrait.hasReadyTexture(), true, 'img-drop GPU texture ready');
    assert.ok(scene1._pixi.richTextViews.get('rich-keep')?.items?.length, 'rich-keep layout ready');

    const subscribesBeforeUndo = cacheSubscribes;
    const destroyedBeforeUndo = texturesDestroyed;
    const snapshotsBeforeUndo = richSnapshots;
    const imgKeepTexBefore = scene1._pixi.cardViews.get('img-keep').portrait.textureKey();
    const personKeepTexBefore = scene1._pixi.cardViews.get('person-keep').portrait.textureKey();
    const richTexBefore = scene1._pixi.richTextViews.get('rich-keep');

    // Simulate Undo/Redo full DOM re-render on the SAME board with cloned node objects & removed img-drop:
    // call geneoMountSceneVisibility synchronously -> run immediate frame flush!
    const mount2 = makeStage();
    activeDiagram = makeDiagram(false, 25);
    activeBoard.diagram = activeDiagram;
    retCtx.geneoMountSceneVisibility(mount2.stage, activeDiagram);
    const scene2 = runtime.sceneVisibility;
    const flushFn = scene2.frame.flush;
    retCtx.geneoPresentSceneVisibility(scene2);
    void flushFn;

    assert.equal(cacheDisposes, 0, 'same-board Undo/Redo remount does NOT dispose portraitCache');
    assert.equal(cacheSubscribes, subscribesBeforeUndo, 'unchanged media does NOT re-subscribe or reload across Undo/Redo');
    assert.equal(richSnapshots, snapshotsBeforeUndo, 'ready rich-text layout is reused across Undo/Redo');
    assert.equal(scene2._pixi.cardViews.get('img-keep').portrait.hasReadyTexture(), true, 'img-keep texture stays ready immediately on Undo/Redo');
    assert.equal(scene2._pixi.cardViews.get('img-keep').portrait.textureKey(), imgKeepTexBefore);
    assert.equal(scene2._pixi.cardViews.get('person-keep').portrait.hasReadyTexture(), true, 'person-keep portrait stays ready immediately on Undo/Redo');
    assert.equal(scene2._pixi.cardViews.get('person-keep').portrait.textureKey(), personKeepTexBefore);
    assert.equal(scene2._pixi.richTextViews.get('rich-keep'), richTexBefore, 'rich-keep preserves its layout');
    assert.ok(texturesDestroyed > destroyedBeforeUndo, 'unclaimed deleted img-drop releases its unused GPU texture cleanly');

    // Repeated Redo back to same unchanged media still performs 0 extra subscribes and 0 rich snapshots
    const mount2b = makeStage();
    activeDiagram = makeDiagram(false, 50);
    activeBoard.diagram = activeDiagram;
    retCtx.geneoMountSceneVisibility(mount2b.stage, activeDiagram);
    const scene2b = runtime.sceneVisibility;
    retCtx.geneoPresentSceneVisibility(scene2b);
    assert.equal(cacheSubscribes, subscribesBeforeUndo, 'repeated Redo with unchanged media still performs 0 extra subscribes');
    assert.equal(richSnapshots, snapshotsBeforeUndo, 'repeated Redo with unchanged rich text still performs 0 extra snapshots');
    assert.equal(scene2b._pixi.cardViews.get('img-keep').portrait.textureKey(), imgKeepTexBefore);

    // Same-ID image source replacement across Undo/Redo resubscribes cleanly; if a remount occurs
    // while the replacement decode is still pending, completion updates the live successor scene, not the disposed scene.
    sourceById.set('img-a', { available: true, width: 800, height: 600, photo: { src: 'data:image/keep-a-v2', width: 800, height: 600, updatedAt: 'v2' } });
    scene2b.lastPublishedSig = null;
    retCtx.geneoPresentSceneVisibility(scene2b);
    assert.equal(cacheSubscribes, subscribesBeforeUndo + 1, 'same-ID source replacement triggers new subscription');
    assert.equal(jobQueue.length, 1);
    jobQueue.shift().ready('blob:data:image/keep-a-v2');
    assert.equal(decodeQueue.length, 1, 'replacement decode is pending');
    const pendingDecodeSuccess = decodeQueue.shift();

    // Remount same board BEFORE pending replacement decode settles
    const mount2c = makeStage();
    activeDiagram = makeDiagram(false, 75);
    activeBoard.diagram = activeDiagram;
    retCtx.geneoMountSceneVisibility(mount2c.stage, activeDiagram);
    const scene2c = runtime.sceneVisibility;
    let scene2bFrameReqs = 0;
    let scene2cFrameReqs = 0;
    scene2b.frame = { request() { scene2bFrameReqs++; }, flush() {}, cancel() {} };
    scene2c.frame = { request() { scene2cFrameReqs++; }, flush() {}, cancel() {} };
    retCtx.geneoPresentSceneVisibility(scene2c);
    const mediaState2bBefore = scene2b.imageMediaState?.get('img-keep');

    pendingDecodeSuccess.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(scene2c._pixi.cardViews.get('img-keep').portrait.textureKey(), 'blob:data:image/keep-a-v2',
        'pending replacement decode after same-board remount publishes to live successor');
    assert.equal(scene2c.imageMediaState.get('img-keep')?.status, 'ready',
        'live successor scene receives ready media state');
    assert.ok(scene2cFrameReqs >= 1, 'live successor scene requests a frame on decode completion');
    assert.equal(scene2bFrameReqs, 0, 'disposed scene receives zero frame requests');
    assert.equal(scene2b.imageMediaState?.get('img-keep'), mediaState2bBefore,
        'disposed scene media state is untouched');

    // Pending replacement decode FAILURE after same-board remount marks failed on live successor, not disposed scene
    sourceById.set('img-a', { available: true, width: 800, height: 600, photo: { src: 'data:image/keep-a-v3-bad', width: 800, height: 600, updatedAt: 'v3' } });
    scene2c.lastPublishedSig = null;
    retCtx.geneoPresentSceneVisibility(scene2c);
    assert.equal(jobQueue.length, 1);
    jobQueue.shift().ready('blob:data:image/keep-a-v3-bad');
    const pendingDecodeFail = decodeQueue.shift();
    const mount2d = makeStage();
    activeDiagram = makeDiagram(false, 90);
    activeBoard.diagram = activeDiagram;
    retCtx.geneoMountSceneVisibility(mount2d.stage, activeDiagram);
    const scene2d = runtime.sceneVisibility;
    let scene2cFailReqs = 0;
    let scene2dFailReqs = 0;
    scene2c.frame = { request() { scene2cFailReqs++; }, flush() {}, cancel() {} };
    scene2d.frame = { request() { scene2dFailReqs++; }, flush() {}, cancel() {} };
    retCtx.geneoPresentSceneVisibility(scene2d);
    pendingDecodeFail.reject(new Error('decode failed'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(scene2d.imageMediaState.get('img-keep')?.status, 'failed',
        'decode failure after same-board remount marks failed on live successor');
    assert.ok(scene2dFailReqs >= 1, 'live successor requests frame on decode failure');
    assert.equal(scene2cFailReqs, 0, 'disposed scene receives zero frame requests on decode failure');

    // Switching to a DIFFERENT board disposes cache and releases all remaining GPU textures
    const mount3 = makeStage();
    activeBoard = { id: 'board-other', diagram: makeDiagram(false, 0) };
    activeDiagram = activeBoard.diagram;
    retCtx.geneoMountSceneVisibility(mount3.stage, activeDiagram);
    assert.equal(cacheDisposes, 1, 'switching boards disposes portraitCache');
    retCtx.GeneoPixiRenderer.destroyAll();
    assert.equal(texturesDestroyed, texturesCreated, 'every created texture destroyed cleanly on teardown');
}
