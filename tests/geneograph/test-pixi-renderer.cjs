'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pixiSrc = fs.readFileSync(
    path.join(__dirname, '../../src/modules/geneograph/geneograph-pixi.js'),
    'utf8'
);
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

    removeChild(item)
    {
        this.children = this.children.filter(c => c !== item);
        item.parent = null;
    }

    destroy() {}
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

    ellipse(cx, cy, rx, ry)
    {
        this.ops.push(['ellipse', cx, cy, rx, ry]);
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
        this.width = 40;
        this.anchor = { set() {} };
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

const ctx = vm.createContext({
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
    geneoNodeCornerRadius: () => 6,
    normalizeGeneographShapeKind: kind => kind || 'rectangle',
    geneoNodeTitle: node => node.title || node.id,
    selectedGeneographDiagram: () => runtime.sceneVisibility?.diagram,
    selectedGeneographBoard: () => runtime.sceneVisibility?.board,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
});

vm.runInContext(presentationSrc, ctx);
vm.runInContext(pixiSrc, ctx);
vm.runInContext(sceneSrc, ctx);

// Enabled by default when PIXI.Application exists; missing PIXI disables safely for DOM/SVG fallback.
assert.equal(ctx.GeneoPixiRenderer.isEnabled(), true, 'PixiJS enabled by default when PIXI.Application exists');
const savedPixi = ctx.PIXI;
ctx.PIXI = undefined;
assert.equal(ctx.GeneoPixiRenderer.isEnabled(), false, 'Missing global PIXI disables PixiJS');
ctx.PIXI = savedPixi;

const scene = makeScene([n1, n2, n3], conns, 'board-1');
runtime.sceneVisibility = scene;

// Before async WebGL init resolves, scene functions return false so DOM/SVG handles the frame.
assert.equal(
    ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true),
    false,
    'DOM/SVG handles initial frame while PIXI initializes asynchronously'
);
assert.equal(scene.canvasUnavailable, true);
assert.equal(scene.canvasCards.size, 0);

setImmediate(() =>
{
    assert.equal(ctx.GeneoPixiRenderer.getStatus(scene).ready, true, 'Pixi renderer initializes asynchronously');
    assert.equal(lastInitOpts.autoDensity, false, 'autoDensity disabled so world CSS resize stays intact');

    // Batched scene pass triggers only 1 app.render() for both cards + edges.
    const visibleAll = [{ key: 'n1', node: n1 }, { key: 'n2', node: n2 }, { key: 'n3', node: n3 }];
    const rendersBefore = renderedFrames;
    assert.equal(ctx.GeneoPixiRenderer.beginScenePass(scene), true);
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set(), true), true);
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), true);
    assert.equal(renderedFrames, rendersBefore, 'Scene pass defers app.render() until endScenePass');
    assert.equal(ctx.GeneoPixiRenderer.endScenePass(scene, { x: 0, y: 0, k: 0.2 }), true);
    assert.equal(renderedFrames, rendersBefore + 1, 'endScenePass renders once per scene pass');
    assert.equal(fontInstallCount, 1, 'BitmapFont installed once for pre-warmed board');
    assert.ok(installedFont && installedFont.chars.includes('ü'), 'Board-wide font pre-warm includes off-screen/special glyphs');
    assert.ok(scene.edgeHitContext && typeof scene.edgeHitContext.isPointInStroke === 'function', 'Hit context prepared for edge picking');

    // Retained cards, dashed border (n2), shadow (n1, n2), and drawing (n3) built without errors.
    assert.equal(scene._pixi.cardViews.size, 3);
    const n2Container = scene._pixi.cardViews.get('n2').container;
    assert.equal(n2Container.visible, true);

    // Off-screen card hidden via visible=false and retained in cardViews.
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 20, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true), true);
    assert.equal(scene._pixi.cardViews.size, 3);
    assert.equal(n2Container.visible, false);

    // Re-entering viewport reuses retained Container without BitmapFont reinstall.
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set(), true), true);
    assert.equal(scene._pixi.cardViews.get('n2').container, n2Container);
    assert.equal(n2Container.visible, true);
    assert.equal(fontInstallCount, 1);

    // Geometry edit invalidates only edited node via geneoUpdateSceneGeometry.
    ctx.geneoUpdateSceneGeometry([n1]);
    assert.equal(scene._pixi.cardViews.get('n1').dirty, true);
    assert.equal(scene._pixi.cardViews.get('n2').dirty, false);

    // Clearing cardPaintCache triggers rebuild of cached cards when board settings change.
    scene.cardPaintCache.clear();
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true), true);
    assert.equal(scene._pixi.cardViews.get('n1').dirty, false);

    // Theme change updates selection color once.
    const callsBeforeTheme = computedStyleCalls;
    themeAttr = 'dark';
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true), true);
    assert.equal(computedStyleCalls, callsBeforeTheme + 1);

    // Sidebar resize mutating clientWidth mounts canvas on unscaled boardSpace host at viewport size.
    scene.wrap.clientWidth = 520;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true), true);
    assert.equal(canvasEl.parentNode, scene.stage.parentNode);
    assert.equal(canvasEl.style.width, '520px');
    assert.equal(canvasEl.style.height, '600px');
    assert.equal(canvasEl.style.transform, 'none');
    assert.equal(canvasEl.style.zIndex, '1');

    // At 0% zoom (k = 0.1) with collapsed sidebar, CSS width stays viewport-sized without CSS transform scaling.
    scene.wrap.clientWidth = 1920;
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.1 }, [{ key: 'n1', node: n1 }], new Set(), true), true);
    assert.equal(canvasEl.style.width, '1920px');
    assert.equal(canvasEl.style.transform, 'none');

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

    // WebGL context loss falls back cleanly to DOM/SVG and clears panel underlay keys; restores on recovery.
    canvasEl.listeners.webglcontextlost({ preventDefault() {} });
    assert.equal(ctx.GeneoPixiRenderer.ensureReady(scene), false);
    assert.equal(ctx.geneoPresentObjectCanvases(scene, { x: 0, y: 0, k: 0.2 }, [{ key: 'n1', node: n1 }], new Set(), true), false);
    assert.equal(scene.canvasUnavailable, true, 'scene.canvasUnavailable signals DOM/SVG fallback while WebGL context is lost');
    assert.equal(scene.canvasCards.size, 0, 'canvasCards cleared while WebGL context is lost');
    assert.equal(ctx.GeneoPixiRenderer.getActivePanelKeys(scene)?.size || 0, 0, 'activePanelKeys cleared while WebGL context is lost');
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), false);
    assert.equal(scene.edgeCanvasUnavailable, true);
    assert.equal(scene.canvasEdges.size, 0);

    canvasEl.listeners.webglcontextrestored();
    assert.equal(ctx.GeneoPixiRenderer.ensureReady(scene), true);
    assert.equal(ctx.geneoPaintConnectorCanvas(scene, { x: 0, y: 0, k: 0.2 }, [{ entries: scene.connectionEntries }]), true);

    // Disposing scene keeps PIXI.Application persistent; second board reparents canvas & resets styleCache cleanly.
    const firstChunkGraphics = scene._pixi.edgeChunks.get(0).graphics;
    ctx.geneoDisposeSceneVisibility();
    assert.equal(destroyedApps, 0);
    assert.equal(scene._pixi, null);

    const scene2 = makeScene([n1, n2], [{ key: 'e1', stroke: { path: 'M 0 0 L 20 20', color: '#8899aa', width: 2 } }], 'board-1');
    runtime.sceneVisibility = scene2;
    canvasEl.style.left = '999px';
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 0.2 }, visibleAll, new Set(), true), true);
    assert.equal(canvasEl.parentNode, scene2.stage.parentNode, 'canvas reparented onto new board host');
    assert.equal(canvasEl.style.left, '0px', 'reparenting resets stale styleCache entries');
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 0.2 }, [{ entries: scene2.connectionEntries }]), true);
    assert.equal(destroyedApps, 0);
    assert.equal(scene2._pixi.edgeChunks.get(0).graphics, firstChunkGraphics, 'Unchanged strokes reuse edgeChunk across boardRender');

    // Changed stroke rebuilds edge chunk cleanly.
    scene2.connectionEntries = [{ key: 'e1', stroke: { path: 'M 0 0 L 80 80', color: '#8899aa', width: 2 } }];
    assert.equal(ctx.geneoPaintConnectorCanvas(scene2, { x: 0, y: 0, k: 0.2 }, [{ entries: scene2.connectionEntries }]), true);
    assert.notEqual(scene2._pixi.edgeChunks.get(0).graphics, firstChunkGraphics);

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
    assert.equal(ctx.geneoPresentObjectCanvases(scene2, { x: 0, y: 0, k: 0.2 }, [{ key: 'p-node', node: pNode }], new Set(), true), true);
    const personContainer = scene2._pixi.cardViews.get('p-node').container;
    const personText = personContainer.children.find(child => child instanceof FakeBitmapText && child.text === 'Augustus Whiskerfield');
    assert.ok(personText, 'Person card BitmapText rendered');
    assert.equal(personText.style.fontSize, 15, 'Person card nameFont parses 15px instead of font weight 650');

    ctx.GeneoPixiRenderer.destroyAll();
    assert.equal(destroyedApps, 1);
    console.log('Geneograph PixiJS renderer tests passed.');
});
