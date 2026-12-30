/* PixiJS WebGL2 board renderer for Geneograph (#543). */
var GeneoPixiRenderer = (function (global)
{
    'use strict';

    const FONT_NAME = 'GeneoPixiBoard';
    const EDGE_CHUNK_SIZE = 128;
    // Below this zoom, with semantic zoom on, lines are drawn without dashes or arrowheads.
    // A dash or gap of a usual 2-unit line is then about a pixel on screen (#1012).
    const SIMPLE_LINE_ZOOM = .15;
    const MAX_OFFSCREEN_RICH_TEXT = 64;
    // Formatted notes laid out in one pass (#1078).
    const RICH_TEXT_BATCH = 8;
    // The slant of italic text drawn with the upright board fonts, close to Inter Italic.
    const ITALIC_SKEW = 9 * Math.PI / 180;

    let colorParserCtx = null;
    let sharedState = null;
    let boardFontAssetsPromise = null;
    let decodedBoardFontAssets = null;

    // The canvas is drawn at the screen's own pixel density, so the browser shows it
    // without rescaling it, which would blur text (#1078).
    function rendererResolution()
    {
        return Math.min(3, global.devicePixelRatio || 1);
    }

    function getRuntime()
    {
        return typeof geneoCanvasRuntime !== 'undefined'
            ? geneoCanvasRuntime
            : global.geneoCanvasRuntime;
    }

    function getSelectedNodeIds()
    {
        if (typeof geneoSelectedNodeIdSet === 'function')
        {
            return geneoSelectedNodeIdSet();
        }
        if (typeof global.geneoSelectedNodeIdSet === 'function')
        {
            return global.geneoSelectedNodeIdSet();
        }
        return new Set();
    }

    function getSelectedConnectionIds()
    {
        if (typeof geneoSelectedConnectionIdSet === 'function')
        {
            return geneoSelectedConnectionIdSet();
        }
        if (typeof global.geneoSelectedConnectionIdSet === 'function')
        {
            return global.geneoSelectedConnectionIdSet();
        }
        return new Set();
    }

    function getCardPaintDescriptorFn()
    {
        if (typeof geneoCardPaintDescriptor === 'function')
        {
            return geneoCardPaintDescriptor;
        }
        return typeof global.geneoCardPaintDescriptor === 'function'
            ? global.geneoCardPaintDescriptor
            : null;
    }

    function getObjectDimmedFn()
    {
        if (typeof geneoCanvasObjectDimmed === 'function')
        {
            return geneoCanvasObjectDimmed;
        }
        return typeof global.geneoCanvasObjectDimmed === 'function'
            ? global.geneoCanvasObjectDimmed
            : null;
    }

    function getDrawingWorldPointsFn()
    {
        if (typeof geneoDrawingWorldPoints === 'function')
        {
            return geneoDrawingWorldPoints;
        }
        return typeof global.geneoDrawingWorldPoints === 'function'
            ? global.geneoDrawingWorldPoints
            : null;
    }

    function getThemeKey()
    {
        const appTheme = typeof state !== 'undefined'
            ? state?.theme || ''
            : global.state?.theme || '';
        const domTheme = typeof document !== 'undefined'
            ? document.documentElement?.getAttribute?.('data-theme') || ''
            : '';
        return `${appTheme}|${domTheme}`;
    }

    function isEnabled()
    {
        return Boolean(global.PIXI?.Application);
    }

    function parseCssColor(cssColor)
    {
        if (!cssColor || cssColor === 'none' || cssColor === 'transparent')
        {
            return { color: 0x000000, alpha: 0 };
        }
        if (!colorParserCtx && typeof document !== 'undefined')
        {
            const probe = document.createElement('canvas');
            probe.width = 1;
            probe.height = 1;
            colorParserCtx = probe.getContext?.('2d', { willReadFrequently: true }) || null;
        }
        if (colorParserCtx)
        {
            colorParserCtx.fillStyle = '#000000';
            colorParserCtx.fillStyle = String(cssColor);
            const normalized = colorParserCtx.fillStyle;
            if (normalized.startsWith('#'))
            {
                return { color: parseInt(normalized.slice(1, 7), 16), alpha: 1 };
            }
            const match = normalized.match(
                /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/
            );
            if (match)
            {
                const r = Number(match[1]) & 255;
                const g = Number(match[2]) & 255;
                const b = Number(match[3]) & 255;
                const a = match[4] !== undefined ? Number(match[4]) : 1;
                return {
                    color: (r << 16) | (g << 8) | b,
                    alpha: Number.isFinite(a) ? a : 1
                };
            }
            // Other forms, such as the color() that color-mix() gives, are read from a painted pixel.
            if (normalized.startsWith('color('))
            {
                colorParserCtx.clearRect(0, 0, 1, 1);
                colorParserCtx.fillRect(0, 0, 1, 1);
                const [r, g, b, a] = colorParserCtx.getImageData(0, 0, 1, 1).data;
                return { color: (r << 16) | (g << 8) | b, alpha: a / 255 };
            }
        }
        if (typeof cssColor === 'string' && cssColor.startsWith('#') && cssColor.length >= 7)
        {
            return { color: parseInt(cssColor.slice(1, 7), 16), alpha: 1 };
        }
        return { color: 0x888888, alpha: 1 };
    }

    function parseSvgPathSegments(pathStr)
    {
        const tokens = String(pathStr || '').match(/[MLQ]|-?[\d.]+(?:e[+-]?\d+)?/gi) || [];
        const cmds = [];
        let i = 0;
        while (i < tokens.length)
        {
            const cmd = tokens[i++];
            if (cmd === 'M' || cmd === 'L')
            {
                cmds.push({ cmd, x: Number(tokens[i++]), y: Number(tokens[i++]) });
            }
            else if (cmd === 'Q')
            {
                cmds.push({
                    cmd,
                    cx: Number(tokens[i++]),
                    cy: Number(tokens[i++]),
                    x: Number(tokens[i++]),
                    y: Number(tokens[i++])
                });
            }
        }
        return cmds;
    }

    function strokeDashedPolyline(graphics, points, dash)
    {
        if (!Array.isArray(points) || points.length < 2 || !Array.isArray(dash) || !dash.length)
        {
            return;
        }
        let phase = 0;
        let remain = dash[0];
        for (let i = 1; i < points.length; i++)
        {
            const a = points[i - 1];
            const b = points[i];
            const len = Math.hypot(b.x - a.x, b.y - a.y);
            if (len < 1e-6)
            {
                continue;
            }
            let at = 0;
            while (at < len - 1e-6)
            {
                const step = Math.min(remain, len - at);
                if (phase % 2 === 0)
                {
                    const t0 = at / len;
                    const t1 = (at + step) / len;
                    graphics.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0);
                    graphics.lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
                }
                at += step;
                remain -= step;
                if (remain < 1e-6)
                {
                    phase = (phase + 1) % dash.length;
                    remain = dash[phase];
                }
            }
        }
    }

    // The smooth line of a drawing as short straight parts, so its dashes follow the same curve.
    function drawingCurvePoints(first, rest, origin)
    {
        const points = [first];
        for (let i = 0; i < rest.length - 1; i++)
        {
            const from = points.at(-1), control = rest[i];
            const to = { x: (control.x + rest[i + 1].x) / 2, y: (control.y + rest[i + 1].y) / 2 };
            for (const t of [.25, .5, .75, 1])
            {
                const u = 1 - t;
                points.push({ x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
                    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y });
            }
        }
        points.push(rest.at(-1));
        return points.map(point => ({ x: point.x - origin.x, y: point.y - origin.y }));
    }

    function buildShapeBorderPoints(shape, width, height, radius)
    {
        const w = Math.max(0, width);
        const h = Math.max(0, height);
        if (shape === 'ellipse')
        {
            const pts = [];
            const segments = 28;
            for (let i = 0; i <= segments; i++)
            {
                const angle = (i / segments) * Math.PI * 2;
                pts.push({
                    x: w / 2 + (w / 2) * Math.cos(angle),
                    y: h / 2 + (h / 2) * Math.sin(angle)
                });
            }
            return pts;
        }
        if (shape === 'diamond')
        {
            return [
                { x: w / 2, y: 0 },
                { x: w, y: h / 2 },
                { x: w / 2, y: h },
                { x: 0, y: h / 2 },
                { x: w / 2, y: 0 }
            ];
        }
        if (shape === 'triangle')
        {
            return [
                { x: w / 2, y: 0 },
                { x: w, y: h },
                { x: 0, y: h },
                { x: w / 2, y: 0 }
            ];
        }
        if (shape === 'hexagon')
        {
            return [
                { x: w * 0.25, y: 0 },
                { x: w * 0.75, y: 0 },
                { x: w, y: h * 0.5 },
                { x: w * 0.75, y: h },
                { x: w * 0.25, y: h },
                { x: 0, y: h * 0.5 },
                { x: w * 0.25, y: 0 }
            ];
        }
        const r = Math.max(0, Math.min(w / 2, h / 2, radius || 0));
        if (r < 1)
        {
            return [
                { x: 0, y: 0 },
                { x: w, y: 0 },
                { x: w, y: h },
                { x: 0, y: h },
                { x: 0, y: 0 }
            ];
        }
        const pts = [];
        const addArc = (cx, cy, startAngle, endAngle) =>
        {
            const steps = 3;
            for (let s = 0; s <= steps; s++)
            {
                const angle = startAngle + ((endAngle - startAngle) * s) / steps;
                pts.push({
                    x: cx + r * Math.cos(angle),
                    y: cy + r * Math.sin(angle)
                });
            }
        };
        addArc(w - r, r, -Math.PI / 2, 0);
        addArc(w - r, h - r, 0, Math.PI / 2);
        addArc(r, h - r, Math.PI / 2, Math.PI);
        addArc(r, r, Math.PI, Math.PI * 1.5);
        pts.push({ x: pts[0].x, y: pts[0].y });
        return pts;
    }

    function traceShapePath(target, shape, w, h, radius)
    {
        if (shape === 'ellipse')
        {
            target.ellipse(w / 2, h / 2, w / 2, h / 2);
        }
        else if (shape === 'diamond')
        {
            target.poly([w / 2, 0, w, h / 2, w / 2, h, 0, h / 2]);
        }
        else if (shape === 'triangle')
        {
            target.poly([w / 2, 0, w, h, 0, h]);
        }
        else if (shape === 'hexagon')
        {
            target.poly([w * 0.25, 0, w * 0.75, 0, w, h * 0.5, w * 0.75, h, w * 0.25, h, 0, h * 0.5]);
        }
        else
        {
            target.roundRect(0, 0, w, h, radius);
        }
    }

    function drawShadowOnGraphics(target, shape, w, h, radius, offsetX, offsetY, expand, alpha)
    {
        const sw = w + expand * 2;
        const sh = h + expand * 2;
        const ox = offsetX - expand;
        const oy = offsetY - expand;
        if (shape === 'ellipse')
        {
            target.ellipse(ox + sw / 2, oy + sh / 2, sw / 2, sh / 2);
        }
        else if (shape === 'diamond')
        {
            target.poly([
                ox + sw / 2, oy,
                ox + sw, oy + sh / 2,
                ox + sw / 2, oy + sh,
                ox, oy + sh / 2
            ]);
        }
        else if (shape === 'triangle')
        {
            target.poly([ox + sw / 2, oy, ox + sw, oy + sh, ox, oy + sh]);
        }
        else if (shape === 'hexagon')
        {
            target.poly([
                ox + sw * 0.25, oy,
                ox + sw * 0.75, oy,
                ox + sw, oy + sh * 0.5,
                ox + sw * 0.75, oy + sh,
                ox + sw * 0.25, oy + sh,
                ox, oy + sh * 0.5
            ]);
        }
        else
        {
            target.roundRect(ox, oy, sw, sh, radius + expand * 0.5);
        }
        target.fill({ color: 0x000000, alpha });
    }

    function drawCardShadow(target, shape, w, h, radius)
    {
        for (const [offsetY, spread, alpha] of GENEO_SHADOW_LAYERS)
            drawShadowOnGraphics(target, shape, w, h, radius, 0, offsetY, spread, alpha);
    }

    // simple: zoomed out past SIMPLE_LINE_ZOOM with semantic zoom on, where dashes and
    // arrowheads are about a pixel (#1012); the line is drawn solid and without arrowheads.
    function drawStrokeOnGraphics(graphics, stroke, colorInfo, simple = false)
    {
        const cmds = parseSvgPathSegments(stroke.path);
        if (!cmds.length)
        {
            return;
        }
        const dash = stroke.dash && !simple
            ? String(stroke.dash).trim().split(/\s+/).map(Number).filter(n => n > 0)
            : null;
        if (!dash?.length)
        {
            for (const item of cmds)
            {
                if (item.cmd === 'M')
                {
                    graphics.moveTo(item.x, item.y);
                }
                else if (item.cmd === 'L')
                {
                    graphics.lineTo(item.x, item.y);
                }
                else if (item.cmd === 'Q')
                {
                    graphics.quadraticCurveTo(item.cx, item.cy, item.x, item.y);
                }
            }
        }
        else
        {
            const poly = [];
            let cur = { x: 0, y: 0 };
            for (const item of cmds)
            {
                if (item.cmd === 'M')
                {
                    if (poly.length > 1)
                    {
                        strokeDashedPolyline(graphics, poly, dash);
                    }
                    poly.length = 0;
                    cur = { x: item.x, y: item.y };
                    poly.push(cur);
                }
                else if (item.cmd === 'L')
                {
                    cur = { x: item.x, y: item.y };
                    poly.push(cur);
                }
                else if (item.cmd === 'Q')
                {
                    for (let s = 1; s <= 4; s++)
                    {
                        const t = s / 4;
                        const u = 1 - t;
                        poly.push({
                            x: u * u * cur.x + 2 * u * t * item.cx + t * t * item.x,
                            y: u * u * cur.y + 2 * u * t * item.cy + t * t * item.y
                        });
                    }
                    cur = { x: item.x, y: item.y };
                }
            }
            if (poly.length > 1)
            {
                strokeDashedPolyline(graphics, poly, dash);
            }
        }
        graphics.stroke({
            color: colorInfo.color,
            alpha: colorInfo.alpha,
            width: stroke.width,
            cap: 'round',
            join: 'round'
        });
        if (stroke.arrows?.length && !simple)
        {
            const arrowLength = stroke.width * 5;
            const arrowHalfWidth = stroke.width * 2.5;
            for (const arrow of stroke.arrows)
            {
                const baseX = arrow.x - arrow.ux * arrowLength;
                const baseY = arrow.y - arrow.uy * arrowLength;
                const perpX = -arrow.uy * arrowHalfWidth;
                const perpY = arrow.ux * arrowHalfWidth;
                graphics.poly([
                    arrow.x, arrow.y,
                    baseX + perpX, baseY + perpY,
                    baseX - perpX, baseY - perpY
                ]).fill({ color: colorInfo.color, alpha: colorInfo.alpha });
            }
        }
    }

    function createSharedState(PIXI)
    {
        if (!PIXI?.Application)
        {
            return null;
        }
        return {
            PIXI,
            app: null,
            ready: false,
            initializing: false,
            failed: false,
            error: null,
            contextLost: false,
            destroyed: false,
            activeScene: null,
            world: null,
            panelsLayer: null,
            edgesLayer: null,
            cardsLayer: null,
            edgeOutlineLayer: null,
            raisedOutlines: new Map(),
            selectionLayer: null,
            fontKey: null,
            fontChars: new Set(),
            fontWarmedBoardId: null,
            cardContexts: new Map(),
            edgeChunks: new Map(),
            edgeGesture: null,
            edgeBoardId: null,
            lastWidth: 0,
            lastHeight: 0,
            lastDpr: 0,
            preservedBoardMedia: null,
            hitCanvas: null,
            hitContext: null,
            renders: 0,
            selectionColor: null,
            selectionThemeKey: null,
            styleCache: {
                position: '',
                pointerEvents: '',
                left: '',
                top: '',
                width: '',
                height: '',
                transformOrigin: '',
                transform: '',
                zIndex: '',
                hidden: null
            }
        };
    }

    function createSceneState(scene, shared)
    {
        return {
            scene,
            shared,
            cardViews: new Map(),
            preservedPortraits: null,
            richTextViews: new Map(),
            edgeLabelViews: new Map(),
            panelViews: new Map(),
            activePanelKeys: new Set(),
            dirtyViewCount: 0,
            cardRunsRef: null,
            cardHighlight: null,
            cardSelectedKey: null,
            panelEntriesRef: null,
            panelHighlight: null,
            edgeConnectionRef: null,
            edgeOutlineKey: null,
            edgeOutlineRef: null,
            selectionKey: null,
            pendingCardRuns: null,
            pendingEdgeRuns: null,
            pendingPanelEntries: null,
            pendingCamera: null,
            inScenePass: false,
            get edgeChunks()
            {
                return shared.edgeChunks;
            },
            get PIXI()
            {
                return shared.PIXI;
            },
            get app()
            {
                return shared.app;
            },
            get ready()
            {
                return shared.ready;
            },
            get initializing()
            {
                return shared.initializing;
            },
            get failed()
            {
                return shared.failed;
            },
            get error()
            {
                return shared.error;
            },
            get contextLost()
            {
                return shared.contextLost;
            },
            get renders()
            {
                return shared.renders;
            }
        };
    }

    function usesBoardAtlas(value)
    {
        return /^[\p{Script=Latin}\p{Script=Cyrillic}\x20-\x7e\n—–·…×’‘“”№]*$/u.test(value);
    }

    function ensureBitmapFont(shared, chars)
    {
        const { PIXI } = shared;
        let dirty = !shared.fontKey;
        for (const ch of chars)
        {
            if (usesBoardAtlas(ch) && !shared.fontChars.has(ch))
            {
                shared.fontChars.add(ch);
                dirty = true;
            }
        }
        if (!dirty)
        {
            return;
        }
        if (shared.fontKey)
        {
            try
            {
                PIXI.BitmapFont.uninstall(FONT_NAME);
            }
            catch (_error)
            {
                // Ignore cleanup failure for replaced font atlas.
            }
        }
        const base = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')
            + Array.from({ length: 96 }, (_, i) => String.fromCharCode(0x400 + i)).join('')
            + '—–·…×’‘“”№';
        for (const ch of base)
        {
            shared.fontChars.add(ch);
        }
        PIXI.BitmapFont.install({
            name: FONT_NAME,
            style: { fontFamily: 'system-ui, Arial, sans-serif', fontSize: 32, fill: '#ffffff' },
            chars: [...shared.fontChars].join(''),
            resolution: 1,
            padding: 4
        });
        shared.fontKey = shared.fontChars.size;
    }

    function warmBoardFont(shared, scene)
    {
        const boardKey = scene.diagram?.id ?? scene;
        if (shared.fontWarmedBoardId === boardKey)
        {
            return;
        }
        shared.fontWarmedBoardId = boardKey;
        const nodes = scene.diagram?.nodes;
        if (!Array.isArray(nodes) || !nodes.length)
        {
            return;
        }
        const parts = [];
        for (const node of nodes)
        {
            if (node.title) parts.push(node.title);
            if (node.label) parts.push(node.label);
            if (node.text) parts.push(node.text);
            const person = node.personId ? scene.personById?.get(node.personId) : null;
            if (person)
            {
                if (person.displayName) parts.push(person.displayName);
                if (person.name) parts.push(person.name);
                if (person.firstName) parts.push(person.firstName);
                if (person.middleName) parts.push(person.middleName);
                if (person.lastName) parts.push(person.lastName);
                if (person.maidenName) parts.push(person.maidenName);
            }
        }
        if (parts.length)
        {
            ensureBitmapFont(shared, parts.join(''));
        }
    }

    function acquireCardContext(shared, key, buildFn)
    {
        let entry = shared.cardContexts.get(key);
        if (!entry)
        {
            const ctx = new shared.PIXI.GraphicsContext();
            buildFn(ctx);
            entry = { ctx, refs: 0, key };
            if (shared.cardContexts.size < 256)
            {
                shared.cardContexts.set(key, entry);
            }
        }
        entry.refs++;
        return entry;
    }

    function releaseCardView(shared, view, st = null, keepContainer = false, keepPortrait = false)
    {
        if (!view)
        {
            return;
        }
        if (view.dirty && st)
        {
            st.dirtyViewCount = Math.max(0, (st.dirtyViewCount || 0) - 1);
            view.dirty = false;
        }
        if (!keepPortrait) view.portrait?.clear();
        const options = { context: !view.sharedCtx, texture: false, textureSource: false };
        if (keepContainer)
        {
            for (const child of view.container.removeChildren())
                if (!keepPortrait || child !== view.portrait.layer) child.destroy(options);
        }
        else
        {
            view.container.destroy({ ...options, children: true });
            if (view.personBase || st?.cardViews.get(view.node?.id) === view)
            {
                const trace = activePerfTrace();
                if (trace) (typeof appPerf !== 'undefined' ? appPerf : global.appPerf)
                    .count(trace, 'pixiCardViewsDestroyed', 1, true);
            }
        }
        if (view.sharedCtx)
        {
            view.sharedCtx.refs--;
            if (view.sharedCtx.refs <= 0 && shared.cardContexts.get(view.sharedCtx.key) !== view.sharedCtx)
            {
                view.sharedCtx.ctx.destroy();
            }
        }
    }

    function cardViewSignature(node, descriptor)
    {
        if (!node || !descriptor)
        {
            return '';
        }
        // Offsets inside the card, rounded so that moving it never changes them.
        const dx = value => Math.round((value - node.x) * 100) / 100;
        const dy = value => Math.round((value - node.y) * 100) / 100;
        const pInfo = descriptor.personInfo;
        let tail = '';
        if (pInfo)
        {
            tail = [
                pInfo.showPhoto ? 1 : 0,
                pInfo.avatarFill || '',
                pInfo.avatarLine || '',
                pInfo.avatarInk || '',
                dx(pInfo.avatarX),
                dy(pInfo.avatarY),
                pInfo.avatarSize || 0,
                pInfo.avatarHeight || pInfo.avatarSize || 0,
                pInfo.avatarRadius || 0,
                Array.isArray(pInfo.avatarCorners) ? pInfo.avatarCorners.join(',') : '',
                pInfo.initials || '',
                pInfo.nameText || '',
                pInfo.chart ? 1 : 0,
                pInfo.chartKey || '',
                pInfo.initialsFont || '',
                pInfo.divider ? JSON.stringify([dx(pInfo.divider.x1), dx(pInfo.divider.x2), dy(pInfo.divider.y), pInfo.divider.color]) : '',
                ...(pInfo.chartRows || []).map(row => JSON.stringify([row.text, row.size, row.weight, dx(row.x), dy(row.y), row.available, row.color, row.align])),
                pInfo.showYears ? pInfo.semanticYears : '',
                pInfo.detailsFontSize || '',
                ...(pInfo.detailLines || []),
                pInfo.nameFont || '',
                dx(pInfo.nameX),
                dy(pInfo.nameY),
                pInfo.available || 0,
                pInfo.align || '',
                pInfo.textColor || '',
                pInfo.occurrence ? JSON.stringify([pInfo.occurrence.text, dx(pInfo.occurrence.x),
                    dy(pInfo.occurrence.y), pInfo.occurrence.width, pInfo.occurrence.height,
                    pInfo.occurrence.fill, pInfo.occurrence.line, pInfo.occurrence.ink]) : ''
            ].join('|');
        }
        else if (node.type === 'drawing')
        {
            const pts = descriptor.drawingPoints || [];
            tail = pts.map(pt => `${Math.round((pt.x - node.x) * 10)},${Math.round((pt.y - node.y) * 10)}`).join(';');
        }
        else
        {
            tail = `${descriptor.textColor || ''}|${descriptor.titleLine || ''}|${descriptor.textContent || ''}|${descriptor.textDetail || ''}|${descriptor.placeName || ''}|${descriptor.placeLayout ? Object.values(descriptor.placeLayout).join(',') : ''}|${descriptor.fontSize || ''}|${descriptor.imageDetail || ''}|${descriptor.imageOpacity ?? ''}|${descriptor.imageFailed ? 1 : 0}|${descriptor.richText?.items ? descriptor.richText.revision : ''}|${descriptor.hideContent ? 1 : 0}|${descriptor.occurrence ? descriptor.occurrence.text + ':' + descriptor.occurrence.width : ''}`;
        }
        return [
            node.type || '',
            node.width,
            node.height,
            descriptor.shape || '',
            descriptor.radius || 0,
            descriptor.shadowEnabled ? 1 : 0,
            descriptor.fillColor || '',
            descriptor.strokeEnabled ? 1 : 0,
            descriptor.strokeColor || '',
            descriptor.strokeWidth || 1,
            Array.isArray(descriptor.dash) && descriptor.dash.length ? descriptor.dash.join(',') : '',
            descriptor.linkStatus || '',
            descriptor.linkStatus ? getThemeKey() : '',
            tail
        ].join('|');
    }

    function boardFontFamily(text, weight, exact = false)
    {
        if (!exact && weight < 500) return null;
        const font = sharedState?.boardFonts?.get(exact ? weight : weight >= 600 ? 600 : 500);
        return font && Array.from(text).every(char => char === '\n' || char === '\r' || Object.hasOwn(font.chars, char)) ? font.fontFamily : null;
    }

    function measureBoardText(text, size, weight, exact = false)
    {
        if (!text) return 0;
        if (!exact && weight < 500) return null;
        const font = sharedState?.boardFonts?.get(exact ? weight : weight >= 600 ? 600 : 500);
        if (!font || !font.chars) return null;
        const baseSize = font.baseMeasurementFontSize || font.size || 64;
        const scale = size / baseSize;
        let width = 0;
        let prev = '';
        for (const char of Array.from(text))
        {
            if (char === '\n' || char === '\r') continue;
            const glyph = Object.hasOwn(font.chars, char) ? font.chars[char] : null;
            if (!glyph) return null;
            if (prev && glyph.kerning && Object.hasOwn(glyph.kerning, prev))
                width += glyph.kerning[prev];
            width += glyph.xAdvance || 0;
            prev = char;
        }
        return width * scale;
    }

    function preloadBoardFontAssets()
    {
        if (decodedBoardFontAssets)
        {
            return Promise.resolve(decodedBoardFontAssets);
        }
        if (boardFontAssetsPromise)
        {
            return boardFontAssetsPromise;
        }
        if (typeof Image !== 'function' || !document?.head)
        {
            return null;
        }
        const asset = global.geneoBoardFontAssets ? Promise.resolve(global.geneoBoardFontAssets)
            : new Promise((resolve, reject) =>
            {
                const script = document.createElement('script');
                script.src = 'assets/geneograph-board-font.js';
                script.onload = () => { script.remove(); resolve(global.geneoBoardFontAssets); };
                script.onerror = () => { script.remove(); reject(new Error('Board font unavailable')); };
                document.head.appendChild(script);
            });
        boardFontAssetsPromise = asset.then(assets =>
        {
            if (!Array.isArray(assets))
            {
                throw new Error('Board font unavailable');
            }
            return Promise.all(assets.map(async item =>
            {
                const image = new Image();
                image.src = item.image;
                await image.decode();
                return { data: item.data, image };
            }));
        }).then(decoded =>
        {
            decodedBoardFontAssets = decoded;
            return decoded;
        }).catch(err =>
        {
            boardFontAssetsPromise = null;
            throw err;
        });
        return boardFontAssetsPromise;
    }

    // Pixi works out how soft a glyph edge is in CSS pixels. Scaling the font's
    // distance range by the screen density keeps the edge one screen pixel wide.
    function syncBoardFontEdge(owner)
    {
        const density = owner.app?.renderer?.resolution || rendererResolution();
        owner.boardFontRanges ??= new Map();
        for (const font of owner.boardFonts?.values() || [])
        {
            if (!font.distanceField) continue;
            if (!owner.boardFontRanges.has(font)) owner.boardFontRanges.set(font, font.distanceField.range);
            font.distanceField.range = owner.boardFontRanges.get(font) * density;
        }
    }

    function applyDecodedBoardFonts(owner, decoded, invalidateScene = true)
    {
        if (owner !== sharedState || owner.destroyed || !Array.isArray(decoded)) return;
        const { PIXI } = owner;
        if (!PIXI.BitmapFont || !PIXI.Cache || owner.boardFonts?.size) return;
        owner.boardFonts = new Map();
        for (const { data, image } of decoded)
        {
            const font = new PIXI.BitmapFont({ data, textures: [PIXI.Texture.from(image, true)] });
            PIXI.Cache.set(font.fontFamily + '-bitmap', font);
            owner.boardFonts.set(Number(font.fontFamily.split(' ').at(-1)), font);
        }
        syncBoardFontEdge(owner);
        if (!invalidateScene) return;
        const scene = owner.activeScene;
        if (scene?._pixi)
        {
            scene.cardPaintCache?.clear();
            for (const view of scene._pixi.cardViews.values())
                if (view.personBase || ['place', 'panel', 'text', 'sticky', 'image'].includes(view.node.type)) view.sig = null;
            scene._pixi.edgeLabelRuns = null;
            scene.lastPublishedSig = null;
            scene.lastCardsPlanKey = null;
            scene.frame?.request?.();
        }
    }

    function loadBoardFonts(owner)
    {
        const { PIXI } = owner;
        if (!PIXI.BitmapFont || !PIXI.Cache) return;
        if (decodedBoardFontAssets)
        {
            applyDecodedBoardFonts(owner, decodedBoardFontAssets, false);
            return;
        }
        const pending = preloadBoardFontAssets();
        if (!pending) return;
        pending.then(decoded => applyDecodedBoardFonts(owner, decoded, true)).catch(() =>
        {
            // Native Pixi Text remains available if the local atlas cannot load.
        });
    }

    function cardLabelFontFamily(info)
    {
        return boardFontFamily(info.nameText, info.weight || 650, info.chart);
    }

    // The atlas line box leaves more room above the letters than below them. This is how far,
    // in font sizes, capital letters sit below its middle.
    function boardFontCapOffset(family)
    {
        const font = family && sharedState?.boardFonts?.get(Number(family.split(' ').at(-1)));
        const glyph = font?.chars.H;
        if (!glyph?.texture) return 0;
        return (font.baseLineOffset + glyph.yOffset + glyph.texture.orig.height / 2
            - (font.lineHeight + font.baseLineOffset) / 2) / font.baseMeasurementFontSize;
    }

    function buildCardName(node, pInfo, textColor)
    {
        const sizeMatch = String(pInfo.nameFont || '').match(/(\d+(?:\.\d+)?)px/i);
        const fontSize = Math.max(8, sizeMatch ? Number(sizeMatch[1]) : (parseFloat(pInfo.nameFont) || 14));
        const family = cardLabelFontFamily(pInfo);
        const bitmap = family || typeof PIXI.Text !== 'function';
        const TextType = bitmap ? PIXI.BitmapText : PIXI.Text;
        const nameTxt = new TextType({
            text: pInfo.nameText,
            style: { fontFamily: bitmap ? family || FONT_NAME : 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                fontSize, fontWeight: String(pInfo.weight || 650), fill: textColor.color },
            roundPixels: !bitmap,
            ...(bitmap ? {} : {
                autoGenerateMipmaps: true,
                resolution: Math.min(4, Math.max(3, Math.ceil((global.devicePixelRatio || 1) * 3)))
            })
        });
        nameTxt.geneoBoardFont = family;
        nameTxt.alpha = textColor.alpha;
        const ax = pInfo.align === 'center' ? 0.5 : pInfo.align === 'right' ? 1 : 0;
        nameTxt.anchor.set(ax, 0.5);
        nameTxt.position.set(pInfo.nameX - node.x, pInfo.nameY - node.y);
        if (!pInfo.chart && nameTxt.width > pInfo.available)
        {
            nameTxt.scale.set(Math.max(0.05, pInfo.available / nameTxt.width));
        }
        return nameTxt;
    }

    function buildCardDisplay(shared, node, descriptor, zOrder, sig, retainedContainer, retainedPortrait)
    {
        const { PIXI } = shared;
        const container = retainedContainer || new PIXI.Container();
        container.visible = true;
        container.position.set(node.x, node.y);
        container.zIndex = zOrder;
        const fill = parseCssColor(descriptor.fillColor);
        const stroke = parseCssColor(descriptor.strokeColor);
        const strokeWidth = descriptor.strokeWidth || 1;
        const hasDash = Boolean(descriptor.dash?.length);
        const hasShadow = Boolean(descriptor.shadowEnabled);
        const isStaticRect = node.type !== 'drawing' && node.type !== 'image'
            && descriptor.shape === 'rectangle'
            && !hasDash;
        let sharedCtx = null;
        let graphic;

        if (isStaticRect)
        {
            const ctxKey = [
                node.width, node.height, descriptor.radius,
                fill.color, fill.alpha,
                descriptor.strokeEnabled ? stroke.color : -1,
                stroke.alpha,
                Math.round(strokeWidth * 10),
                hasShadow ? 1 : 0,
            ].join('|');
            sharedCtx = acquireCardContext(shared, ctxKey, ctx =>
            {
                if (hasShadow && fill.alpha > 0)
                {
                    drawCardShadow(ctx, 'rectangle', node.width, node.height, descriptor.radius);
                }
                ctx.roundRect(0, 0, node.width, node.height, descriptor.radius);
                if (fill.alpha > 0)
                {
                    ctx.fill({ color: fill.color, alpha: fill.alpha });
                }
                if (descriptor.strokeEnabled && stroke.alpha > 0)
                {
                    ctx.stroke({ color: stroke.color, alpha: stroke.alpha, width: strokeWidth });
                }
            });
            graphic = new PIXI.Graphics(sharedCtx.ctx);
        }
        else
        {
            graphic = new PIXI.Graphics();
            if (node.type === 'image')
            {
                paintImageBackground(graphic, node, descriptor, shared);
            }
            else if (node.type === 'drawing')
            {
                const [first, ...rest] = descriptor.drawingPoints || [];
                if (first)
                {
                    if (hasDash && rest.length)
                    {
                        strokeDashedPolyline(graphic, drawingCurvePoints(first, rest, node), descriptor.dash);
                    }
                    else
                    {
                        graphic.moveTo(first.x - node.x, first.y - node.y);
                        for (let i = 0; i < rest.length - 1; i++)
                        {
                            const pt = rest[i];
                            const nx = rest[i + 1];
                            graphic.quadraticCurveTo(
                                pt.x - node.x,
                                pt.y - node.y,
                                (pt.x + nx.x) / 2 - node.x,
                                (pt.y + nx.y) / 2 - node.y
                            );
                        }
                        if (rest.length)
                        {
                            const tail = rest.at(-1);
                            graphic.lineTo(tail.x - node.x, tail.y - node.y);
                        }
                    }
                    graphic.stroke({
                        color: stroke.color,
                        alpha: stroke.alpha,
                        width: strokeWidth,
                        cap: 'round',
                        join: 'round'
                    });
                }
            }
            else
            {
                const w = node.width;
                const h = node.height;
                const shape = descriptor.shape;
                if (hasShadow && fill.alpha > 0)
                {
                    drawCardShadow(graphic, shape, w, h, descriptor.radius);
                }
                // An outline left unfilled would be stroked solid beneath the dashes.
                if (fill.alpha > 0 || !hasDash) traceShapePath(graphic, shape, w, h, descriptor.radius);
                if (fill.alpha > 0)
                {
                    graphic.fill({ color: fill.color, alpha: fill.alpha });
                }
                if (descriptor.strokeEnabled && stroke.alpha > 0)
                {
                    if (hasDash)
                    {
                        const borderPts = buildShapeBorderPoints(shape, w, h, descriptor.radius);
                        strokeDashedPolyline(graphic, borderPts, descriptor.dash);
                        graphic.stroke({
                            color: stroke.color,
                            alpha: stroke.alpha,
                            width: strokeWidth,
                            cap: 'round',
                            join: 'round'
                        });
                    }
                    else
                    {
                        graphic.stroke({ color: stroke.color, alpha: stroke.alpha, width: strokeWidth });
                    }
                }
            }
        }
        container.addChild(graphic);
        const view = { container, sharedCtx, node, zOrder, sig, dirty: false };
        if (node.type === 'image')
        {
            view.imageBackground = graphic;
            view.imagePaint = imageBackgroundKey(node, descriptor, shared);
        }
        if (node.type === 'person')
        {
            view.personBase = cardViewSignature(node, { ...descriptor, personInfo: null, linkStatus: null });
            view.portrait = retainedPortrait;
            syncPersonCard(shared, view, descriptor);
            syncLinkIndicator(shared, view, descriptor);
            syncPersonOccurrenceBadge(view, descriptor);
            return view;
        }
        if (node.type === 'place' && descriptor.placeName)
        {
            const color = parseCssColor(descriptor.textColor);
            const { fontSize, showIcon, inset } = descriptor.placeLayout;
            const pin = showIcon && new PIXI.Graphics()
                .moveTo(0, 9).quadraticCurveTo(-7, 3, -7, -2)
                .quadraticCurveTo(-7, -9, 0, -9).quadraticCurveTo(7, -9, 7, -2)
                .quadraticCurveTo(7, 3, 0, 9).closePath()
                .circle(0, -2, 2.5).stroke({ color: color.color, alpha: color.alpha, width: 1.5 });
            // The pin is drawn for the default 13 px text, in a 20 px box with a 10 px gap.
            const unit = fontSize / 13;
            if (pin)
            {
                pin.position.set(inset + 10 * unit, node.height / 2);
                pin.scale.set(unit);
                container.addChild(pin);
            }
            const nameFontSize = Math.max(8, fontSize);
            const name = buildCardName(node, { nameText: descriptor.placeName, nameFont: nameFontSize + 'px',
                nameX: node.x + inset + (pin ? 30 * unit : 0), nameY: node.y + node.height / 2, align: 'left',
                available: Infinity }, color);
            name.scale.set(fontSize / nameFontSize);
            name.position.y -= boardFontCapOffset(name.geneoBoardFont) * fontSize;
            container.addChild(name);
        }
        else if (descriptor.richText?.items)
        {
            container.addChild(buildRichTextLayout(shared, descriptor.richText));
        }
        else if ((node.type === 'text' || node.type === 'sticky') && !descriptor.hideContent)
        {
            container.addChild(buildRichTextFallback(shared, node, descriptor));
        }
        else if (node.type !== 'shape' && node.type !== 'drawing' && descriptor.titleLine
            && !descriptor.hideContent)
        {
            const textColor = parseCssColor(descriptor.textColor);
            const titleTxt = buildCardName(node, { nameText: descriptor.titleLine, nameFont: '14px',
                nameX: node.x + 8, nameY: node.y + 6, align: 'left', weight: 800, available: node.width - 16 }, textColor);
            titleTxt.anchor.set(0, 0);
            titleTxt.alpha = textColor.alpha;
            if (node.type === 'panel') titleTxt.position.set(14, 12);
            else titleTxt.position.set(8, 6);
            const maxW = Math.max(1, node.width - 16);
            if (titleTxt.width > maxW)
            {
                titleTxt.scale.set(Math.max(0.08, maxW / titleTxt.width));
            }
            container.addChild(titleTxt);
            if (node.type === 'image') view.imageTitle = titleTxt;
        }

        if (node.type === 'image')
        {
            view.portrait = retainedPortrait || createPortraitTarget(shared, node, boardImageInfo(node, descriptor));
            // The name stands in until the photo is ready, so it never shows through a translucent one.
            view.portrait.setInitials(view.imageTitle);
            container.addChild(view.portrait.layer);
            syncBoardImage(view, node, descriptor, shared);
        }
        syncLinkIndicator(shared, view, descriptor);
        return view;
    }

    // How far the baseline of export-font text lies below the middle that exports place it at,
    // in ems, for each weight. The layout has loaded the fonts of its weights by then.
    const exportFontMiddles = new Map();
    function exportFontBaselineBelowMiddle(weight)
    {
        if (!exportFontMiddles.has(weight))
        {
            const context = document.createElement('canvas').getContext('2d');
            context.font = `${weight} 100px ${GENEO_EXPORT_FONT_STACK}`;
            const metrics = context.measureText('H');
            exportFontMiddles.set(weight, (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 200);
        }
        return exportFontMiddles.get(weight);
    }

    // The baseline of a board font's text, below the top of its first line, in ems.
    function boardFontBaseline(family)
    {
        const font = sharedState?.boardFonts?.get(Number(family.split(' ').at(-1)));
        const glyph = font?.chars.H;
        if (!glyph?.texture) return 0.8;
        // The cap height of Inter, the font of the atlases.
        const capHeight = 0.727;
        return (font.baseLineOffset + glyph.yOffset + glyph.texture.orig.height / 2) / font.baseMeasurementFontSize + capHeight / 2;
    }

    // The board font of each weight range of the export fonts (geneoExportFontName).
    function boardFontWeight(weight)
    {
        return weight < 550 ? 500 : weight < 675 ? 600 : weight < 750 ? 700 : 800;
    }

    // One drawing of board-font letters of one font and size. The letters are placed like
    // BitmapText places them, and the whole drawing is one draw call; a BitmapText per text
    // run would be one each.
    function createBoardGlyphRun(shared, font, size)
    {
        const { PIXI } = shared;
        const graphics = new PIXI.Graphics();
        const shader = new PIXI.SdfShader(shared.app?.renderer?.limits?.maxBatchableTextures || 16);
        graphics.context.customShader = shader;
        const scale = size / font.baseMeasurementFontSize;
        // The edge softness follows the zoom, as BitmapText sets it.
        graphics.onRender = () =>
        {
            const { a, b, c, d } = graphics.groupTransform;
            shader.resources.localUniforms.uniforms.uDistance =
                font.distanceField.range * scale * (Math.hypot(a, b) + Math.hypot(c, d)) / 2;
        };
        graphics.on('destroyed', () => shader.destroy());
        return {
            graphics,
            // Adds a line of text at its baseline and returns its width.
            add(text, x, baseline, color)
            {
                const top = baseline - boardFontBaseline(font.fontFamily) * size;
                let pen = 0;
                let previous = null;
                for (const char of text)
                {
                    const glyph = font.chars[char];
                    if (!glyph) continue;
                    if (previous && glyph.kerning?.[previous]) pen += glyph.kerning[previous];
                    if (glyph.texture)
                        graphics.context.texture(glyph.texture, color, x + (pen + glyph.xOffset) * scale,
                            top + (font.baseLineOffset + glyph.yOffset) * scale,
                            glyph.texture.orig.width * scale, glyph.texture.orig.height * scale);
                    pen += glyph.xAdvance;
                    previous = char;
                }
                return pen * scale;
            }
        };
    }

    // A formatted note as board text and shapes, from its projected layout (#1078). Letters in
    // the board fonts stay sharp at every zoom; others use the canvas text of the export font.
    function buildRichTextLayout(shared, layout)
    {
        const { PIXI } = shared;
        const holder = new PIXI.Container();
        const shapes = new PIXI.Graphics();
        holder.addChild(shapes);
        const fill = (color, draw) =>
        {
            const ink = parseCssColor(color);
            draw();
            shapes.fill({ color: ink.color, alpha: ink.alpha });
        };
        const runs = new Map();
        const overflow = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
        for (const item of layout.items)
        {
            if (item.kind === 'rect') fill(item.fill, () => shapes.rect(item.x, item.y, item.width, item.height));
            else if (item.kind === 'circle') fill(item.fill, () => shapes.circle(item.x, item.y, item.r));
            if (item.kind !== 'text') continue;
            const ink = parseCssColor(item.fill);
            const weight = boardFontWeight(item.weight);
            const family = boardFontFamily(item.text, weight, true);
            const baseline = item.y + exportFontBaselineBelowMiddle(item.weight) * item.size;
            let x = item.x;
            let width;
            if (family && !item.italic && ink.alpha === 1 && typeof PIXI.SdfShader === 'function')
            {
                const font = sharedState.boardFonts.get(weight);
                const key = weight + '|' + item.size;
                if (!runs.has(key)) runs.set(key, createBoardGlyphRun(shared, font, item.size));
                const run = runs.get(key);
                if (item.anchor === 'end') x -= measureBoardText(item.text, item.size, weight, true) || 0;
                width = run.add(item.text, x, baseline, ink.color);
            }
            else
            {
                const txt = family
                    ? new PIXI.BitmapText({ text: item.text, style: { fontFamily: family, fontSize: item.size, fill: ink.color } })
                    : new PIXI.Text({
                        text: item.text,
                        style: { fontFamily: GENEO_EXPORT_FONT_STACK, fontSize: item.size, fontWeight: String(item.weight),
                            fontStyle: item.italic ? 'italic' : 'normal', fill: ink.color },
                        roundPixels: true,
                        autoGenerateMipmaps: true,
                        resolution: Math.min(4, Math.max(3, Math.ceil((global.devicePixelRatio || 1) * 3)))
                    });
                txt.alpha = ink.alpha;
                const top = family ? boardFontBaseline(family) * item.size
                    : PIXI.CanvasTextMetrics.measureFont(`${item.italic ? 'italic ' : ''}${item.weight} ${item.size}px ${GENEO_EXPORT_FONT_STACK}`).ascent;
                width = txt.width;
                if (item.anchor === 'end') x -= width;
                txt.position.set(x, baseline - top);
                // The slant leans about the baseline, so the letters keep their places on the line.
                if (family && item.italic)
                {
                    txt.skew.x = -ITALIC_SKEW;
                    txt.position.set(x + Math.sin(ITALIC_SKEW) * top, baseline - Math.cos(ITALIC_SKEW) * top);
                }
                holder.addChild(txt);
            }
            overflow.left = Math.min(overflow.left, x);
            overflow.right = Math.max(overflow.right, x + width);
            overflow.top = Math.min(overflow.top, item.y - item.size / 2);
            overflow.bottom = Math.max(overflow.bottom, item.y + item.size / 2);
            for (const { offset, height } of geneoTextDecorations(item.decoration, item.size))
                fill(item.fill, () => shapes.rect(x, baseline + offset, width, height));
        }
        for (const run of runs.values()) holder.addChild(run.graphics);
        // Only a note whose text runs past its box is masked, since a mask breaks drawing batches.
        const { clip } = layout;
        if (overflow.left < clip.x - 1 || overflow.top < clip.y - 1
            || overflow.right > clip.x + clip.width + 1 || overflow.bottom > clip.y + clip.height + 1)
        {
            const mask = new PIXI.Graphics().rect(clip.x, clip.y, clip.width, clip.height).fill({ color: 0xffffff, alpha: 1 });
            holder.addChild(mask);
            holder.mask = mask;
        }
        return holder;
    }

    function clampShortText(text)
    {
        const lines = String(text || '').split(/\r?\n/);
        if (lines.length <= 2) return text;
        return lines.slice(0, 2).join('\n') + '…';
    }

    function buildRichTextFallback(shared, node, descriptor)
    {
        const { PIXI } = shared;
        const isText = node.type === 'text';
        const pad = isText ? 8 : 20;
        const wrapWidth = Math.max(1, (node.width || 0) - pad * 2);
        const innerHeight = Math.max(1, (node.height || 0) - pad * 2);
        const raw = String(descriptor.textContent || '').trim();
        const empty = !raw;
        let display = empty ? (descriptor.emptyTextPlaceholder || geneoText('scene.doubleClickToEdit'))
            : String(descriptor.textContent || '').replace(/\r?\n$/, '');
        if (!empty && descriptor.textDetail === 'short') display = clampShortText(display);
        const fontSize = Math.max(8, descriptor.fontSize || (isText ? 18 : 15));
        const weight = isText ? 500 : 600;
        const lineHeight = Math.round(fontSize * (isText ? 1.35 : 1.45));
        const ink = parseCssColor(descriptor.textColor);
        const family = boardFontFamily(display, weight);
        const bitmap = Boolean(family || typeof PIXI.Text !== 'function');
        const TextType = bitmap ? PIXI.BitmapText : PIXI.Text;
        const txt = new TextType({
            text: display,
            style: {
                fontFamily: bitmap ? (family || FONT_NAME) : 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                fontSize,
                fontWeight: String(weight),
                fill: ink.color,
                wordWrap: true,
                wordWrapWidth: wrapWidth,
                lineHeight,
                align: 'left'
            },
            roundPixels: !bitmap,
            ...(bitmap ? {} : {
                autoGenerateMipmaps: true,
                resolution: Math.min(4, Math.max(3, Math.ceil((global.devicePixelRatio || 1) * 3)))
            })
        });
        txt.geneoBoardFont = family;
        txt.alpha = empty ? ink.alpha * 0.55 : ink.alpha;
        txt.anchor?.set?.(0, 0);
        const textHeight = Number.isFinite(txt.height) ? txt.height : lineHeight;
        const textWidth = Number.isFinite(txt.width) ? txt.width : 0;
        const posY = isText && textHeight < innerHeight ? pad + (innerHeight - textHeight) / 2 : pad;
        txt.position.set(pad, posY);
        if (textHeight > innerHeight + 1 || textWidth > wrapWidth + 1)
        {
            const holder = new PIXI.Container();
            const mask = new PIXI.Graphics().rect(pad, pad, wrapWidth, innerHeight).fill({ color: 0xffffff, alpha: 1 });
            holder.addChild(txt, mask);
            txt.mask = mask;
            return holder;
        }
        return txt;
    }

    function syncImageFallback(shared, view, node, descriptor)
    {
        const show = Boolean(descriptor.imageFailed && descriptor.imageDetail !== 'marker');
        if (!show)
        {
            if (view.imageFallbackGroup) view.imageFallbackGroup.visible = false;
            return;
        }
        const { PIXI } = shared;
        const width = Math.max(1, node.width || 0);
        const height = Math.max(1, node.height || 0);
        const key = [width, height, descriptor.textColor || '', descriptor.imageUnavailableLabel || ''].join('|');
        if (view.imageFallbackGroup && view.imageFallbackKey === key)
        {
            view.imageFallbackGroup.visible = true;
            return;
        }
        view.imageFallbackGroup?.destroy({ children: true });
        const group = new PIXI.Container();
        const ink = parseCssColor(descriptor.textColor);
        const showLabel = width >= 60 && height >= 52;
        const iconCy = showLabel ? height / 2 - 10 : height / 2;
        const cx = width / 2;
        const g = new PIXI.Graphics()
            .roundRect(cx - 13, iconCy - 10, 26, 20, 3)
            .moveTo(cx - 10, iconCy + 6)
            .lineTo(cx - 3, iconCy - 1)
            .lineTo(cx + 2, iconCy + 3)
            .lineTo(cx + 6, iconCy)
            .lineTo(cx + 10, iconCy + 6)
            .stroke({ color: ink.color, alpha: ink.alpha * 0.5, width: 1.5, cap: 'round', join: 'round' });
        group.addChild(g);
        if (showLabel)
        {
            const label = buildCardName(node, {
                nameText: descriptor.imageUnavailableLabel || geneoText('scene.imageUnavailable'),
                nameFont: '12px',
                weight: 500,
                nameX: node.x + cx,
                nameY: node.y + iconCy + 20,
                align: 'center',
                available: Math.max(1, width - 20)
            }, { color: ink.color, alpha: ink.alpha * 0.68 });
            group.addChild(label);
        }
        view.container.addChild(group);
        view.imageFallbackGroup = group;
        view.imageFallbackKey = key;
    }

    function boardImageInfo(node, descriptor)
    {
        return { showPhoto: true, avatarX: node.x, avatarY: node.y, avatarSize: node.width,
            height: node.height, avatarRadius: descriptor.radius, opacity: descriptor.imageOpacity, cover: true };
    }

    function getImagePlaceholderPalette(shared)
    {
        const theme = getThemeKey();
        if (shared?.imagePlaceholderPalette?.theme === theme)
        {
            return shared.imagePlaceholderPalette;
        }
        const dark = theme.split('|').includes('dark');
        const style = shared?.activeScene?.stage && typeof getComputedStyle === 'function'
            ? getComputedStyle(shared.activeScene.stage)
            : null;
        const fill = parseCssColor(style?.getPropertyValue(dark ? '--gg-surface-bright' : '--gg-surface-dim')?.trim()
            || (dark ? '#30393D' : '#E6E9EC'));
        const stroke = parseCssColor(style?.getPropertyValue('--gg-outline')?.trim()
            || style?.getPropertyValue('--border-strong')?.trim()
            || (dark ? '#77848A' : '#718087'));
        const glyph = parseCssColor(style?.getPropertyValue('--gg-text-secondary')?.trim()
            || style?.getPropertyValue('--text-secondary')?.trim()
            || (dark ? '#B7C1C5' : '#515E63'));
        const palette = {
            theme,
            fill: fill.alpha > 0 ? fill : { color: dark ? 0x30393d : 0xe6e9ec, alpha: 1 },
            stroke: stroke.alpha > 0 ? stroke : { color: dark ? 0x77848a : 0x718087, alpha: 1 },
            glyph: glyph.alpha > 0 ? glyph : { color: dark ? 0xb7c1c5 : 0x515e63, alpha: 1 }
        };
        if (shared) shared.imagePlaceholderPalette = palette;
        return palette;
    }

    function imageBackgroundKey(node, descriptor)
    {
        return [node.width, node.height, descriptor.radius, descriptor.fillColor, descriptor.strokeColor,
            descriptor.strokeEnabled, descriptor.strokeWidth, descriptor.dash?.join(','), descriptor.shadowEnabled,
            descriptor.imageDetail === 'marker' ? 1 : 0, descriptor.imageFailed ? 1 : 0,
            descriptor.imageOpacity ?? 1, getThemeKey()].join('|');
    }

    function paintImageBackground(graphic, node, descriptor, shared = sharedState)
    {
        const { width, height } = node;
        const { radius, dash } = descriptor;
        const fill = parseCssColor(descriptor.fillColor);
        const stroke = parseCssColor(descriptor.strokeColor);
        const isMarker = descriptor.imageDetail === 'marker';
        const needsPlaceholderSurface = fill.alpha <= 0 && (isMarker || Boolean(descriptor.imageFailed));
        const placeholder = needsPlaceholderSurface ? getImagePlaceholderPalette(shared) : null;
        graphic.clear();
        if (descriptor.shadowEnabled && fill.alpha > 0)
        {
            drawCardShadow(graphic, 'rectangle', width, height, radius);
        }
        if (fill.alpha > 0 || needsPlaceholderSurface || !dash?.length)
        {
            graphic.roundRect(0, 0, width, height, radius);
        }
        if (fill.alpha > 0)
        {
            graphic.fill(fill);
        }
        else if (needsPlaceholderSurface)
        {
            const opacityScale = Math.max(isMarker ? 0.45 : 0.25, descriptor.imageOpacity ?? 1);
            graphic.fill({ color: placeholder.fill.color, alpha: placeholder.fill.alpha * opacityScale });
        }
        if (descriptor.strokeEnabled && stroke.alpha > 0)
        {
            if (dash?.length)
                strokeDashedPolyline(graphic, buildShapeBorderPoints('rectangle', width, height, radius), dash);
            graphic.stroke({ ...stroke, width: descriptor.strokeWidth || 1, cap: 'round', join: 'round' });
        }
        else if (needsPlaceholderSurface)
        {
            graphic.stroke({
                color: placeholder.stroke.color,
                alpha: placeholder.stroke.alpha * (isMarker ? 0.9 : 0.65),
                width: isMarker ? Math.max(2, Math.min(width, height) * 0.06) : 1
            });
        }
        if (isMarker && needsPlaceholderSurface && width >= 24 && height >= 20)
        {
            const cx = width / 2;
            const cy = height / 2;
            const span = Math.min(width, height) * 0.28;
            graphic
                .moveTo(cx - span, cy + span * 0.45)
                .lineTo(cx - span * 0.28, cy - span * 0.35)
                .lineTo(cx + span * 0.22, cy + span * 0.12)
                .lineTo(cx + span * 0.56, cy - span * 0.16)
                .lineTo(cx + span, cy + span * 0.45)
                .stroke({
                    color: placeholder.glyph.color,
                    alpha: placeholder.glyph.alpha * 0.85,
                    width: Math.max(2.5, Math.min(width, height) * 0.075),
                    cap: 'round',
                    join: 'round'
                });
        }
    }

    function syncBoardImage(view, node, descriptor, shared = sharedState)
    {
        const paint = imageBackgroundKey(node, descriptor, shared);
        if (paint !== view.imagePaint)
        {
            paintImageBackground(view.imageBackground, node, descriptor, shared);
            view.imagePaint = paint;
        }
        const visible = descriptor.imageDetail !== 'marker';
        view.portrait.layer.visible = visible && !descriptor.imageFailed;
        view.portrait.resize(node, boardImageInfo(node, descriptor));
        syncImageFallback(shared, view, node, descriptor);
        if (view.imageTitle)
        {
            view.imageTitle.visible = visible && !descriptor.imageFailed && !view.portrait.hasReadyTexture();
            const key = [descriptor.titleLine, descriptor.textColor, node.width].join('|');
            if (key !== view.imageTitleKey)
            {
                view.imageTitleKey = key;
                view.imageTitle.text = descriptor.titleLine || '';
                view.imageTitle.style.fill = parseCssColor(descriptor.textColor).color;
                view.imageTitle.scale.set(1);
                if (view.imageTitle.width > node.width - 16)
                    view.imageTitle.scale.set(Math.max(.05, (node.width - 16) / view.imageTitle.width));
            }
        }
    }

    // The native ::after marker is hidden for Pixi-owned card overlays.
    // Paint the same status dot here so passive and selected cards agree.
    function getLinkPalette(shared)
    {
        const theme = getThemeKey();
        if (shared.linkPalette?.theme === theme) return shared.linkPalette;
        const style = shared.activeScene?.stage && typeof getComputedStyle === 'function'
            ? getComputedStyle(shared.activeScene.stage) : null;
        const color = (token, fallback) => parseCssColor(style?.getPropertyValue(token)?.trim() || fallback);
        const palette = {
            theme,
            linked: color('--brand-green-500', '#2b7a58'),
            differs: color('--gg-status-warning-accent', '#b07a1e'),
            attention: color('--red', '#b94a48'),
            board: color('--text-tertiary', '#888888'),
            border: color('--surface-card', theme.split('|').includes('dark') ? '#30393d' : '#ffffff')
        };
        shared.linkPalette = palette;
        return palette;
    }

    function syncLinkIndicator(shared, view, descriptor)
    {
        const status = descriptor.linkStatus;
        if (!status)
        {
            view.linkIndicator?.destroy();
            view.linkIndicator = null;
            view.linkIndicatorKey = null;
            return;
        }
        const { node, container } = view;
        const palette = getLinkPalette(shared);
        // Match the native 7px content dot, 1px ring and 7px corner inset.
        const inset = (descriptor.strokeEnabled ? descriptor.strokeWidth || 1 : 0) + 11.5;
        const key = [palette.theme, status, node.width, inset].join('|');
        if (view.linkIndicatorKey !== key || !view.linkIndicator)
        {
            view.linkIndicator ??= new shared.PIXI.Graphics();
            view.linkIndicator.clear()
                .ellipse(node.width - inset, inset, 4, 4)
                .fill(palette[status])
                .stroke({ ...palette.border, width: 1 });
            view.linkIndicatorKey = key;
        }
        // Keep the dot above portrait/text children added by retained updates.
        if (container.children.at(-1) !== view.linkIndicator)
        {
            if (view.linkIndicator.parent === container) container.removeChild(view.linkIndicator);
            container.addChild(view.linkIndicator);
        }
    }

    // The duplicate-card count pill drawn above the card content.
    function syncPersonOccurrenceBadge(view, descriptor)
    {
        const badge = descriptor.personInfo?.occurrence || descriptor.occurrence;
        const { node, container } = view;
        const key = badge ? JSON.stringify([badge.text, badge.x - node.x, badge.y - node.y, badge.width, badge.height, badge.size, badge.fill, badge.line, badge.ink]) : null;
        if (view.occurrenceBadgeKey !== key)
        {
            view.occurrenceBadge?.destroy({ children: true });
            view.occurrenceBadge = null;
            view.occurrenceBadgeKey = key;
            if (!badge) return;
            const layer = new PIXI.Container();
            const x = badge.x - node.x, y = badge.y - node.y;
            layer.addChild(new PIXI.Graphics().roundRect(x, y, badge.width, badge.height, badge.height / 2)
                .fill(parseCssColor(badge.fill)).stroke({ ...parseCssColor(badge.line), width: 1.5, alignment: 1 }));
            layer.addChild(buildCardName(node, { nameText: badge.text, nameX: badge.x + badge.width / 2,
                nameY: badge.y + badge.height / 2, nameFont: badge.size + 'px', weight: 600, chart: true,
                align: 'center', available: badge.width }, parseCssColor(badge.ink)));
            view.occurrenceBadge = layer;
        }
        if (view.occurrenceBadge && container.children.at(-1) !== view.occurrenceBadge)
        {
            if (view.occurrenceBadge.parent === container) container.removeChild(view.occurrenceBadge);
            container.addChild(view.occurrenceBadge);
        }
    }

    function drawCorneredRect(graphic, x, y, width, height, corners, radius = 0)
    {
        if (Array.isArray(corners) && corners.length === 4 && corners.some(r => r > 0))
        {
            const maxR = Math.min(width, height) / 2;
            const [tl, tr, br, bl] = corners.map(r => Math.max(0, Math.min(maxR, Number(r) || 0)));
            graphic
                .moveTo(x + tl, y)
                .lineTo(x + width - tr, y);
            if (tr > 0) graphic.quadraticCurveTo(x + width, y, x + width, y + tr);
            graphic.lineTo(x + width, y + height - br);
            if (br > 0) graphic.quadraticCurveTo(x + width, y + height, x + width - br, y + height);
            graphic.lineTo(x + bl, y + height);
            if (bl > 0) graphic.quadraticCurveTo(x, y + height, x, y + height - bl);
            graphic.lineTo(x, y + tl);
            if (tl > 0) graphic.quadraticCurveTo(x, y, x + tl, y);
            graphic.closePath();
            return graphic;
        }
        if (radius > 0) return graphic.roundRect(x, y, width, height, radius);
        return graphic.rect(x, y, width, height);
    }

    function syncPersonCard(shared, view, descriptor)
    {
        const { PIXI } = shared;
        const { node, container } = view;
        const info = descriptor.personInfo;
        const layoutKey = portraitLayoutKey(node, info);
        if (layoutKey && (view.portrait?.layoutKey !== layoutKey || !view.avatarBackground))
        {
            if (view.portrait && view.portrait.layoutKey !== layoutKey)
            {
                if (view.portrait.resize)
                {
                    view.portrait.resize(node, info);
                    view.portrait.layoutKey = layoutKey;
                }
                else
                {
                    view.portrait.clear();
                    view.portrait.layer.destroy({ children: true });
                    view.portrait = null;
                }
            }
            view.avatarBackground?.destroy();
            view.initials?.destroy();
            const x = info.avatarX - node.x, y = info.avatarY - node.y;
            const avatarW = info.avatarSize, avatarH = info.avatarHeight || info.avatarSize;
            const fill = parseCssColor(info.avatarFill);
            view.avatarBackground = drawCorneredRect(
                new PIXI.Graphics(), x, y, avatarW, avatarH, info.avatarCorners, info.avatarRadius
            ).fill(fill).stroke({ ...parseCssColor(info.avatarLine), width: 1.5, alignment: 1 });
            container.addChild(view.avatarBackground);
            view.initials = info.initials ? buildCardName(node, {
                nameText: info.initials, nameX: info.avatarX + avatarW / 2, nameY: info.avatarY + avatarH / 2,
                nameFont: (info.initialsSize || Math.min(avatarW, avatarH) * .36) + 'px', weight: info.initialsWeight || 600,
                chart: info.chart, align: 'center', available: avatarW
            }, parseCssColor(info.avatarInk)) : null;
            if (view.initials) container.addChild(view.initials);
            view.portrait ??= createPortraitTarget(shared, node, info);
            view.portrait.setInitials(view.initials);
            container.addChild(view.portrait.layer);
        }
        const initialInfo = layoutKey ? { nameText: info.initials || '', weight: info.initialsWeight || 600, chart: info.chart } : null;
        if (layoutKey && view.initials && view.initials.geneoBoardFont !== cardLabelFontFamily(initialInfo))
        {
            view.initials.destroy();
            const avatarW = info.avatarSize, avatarH = info.avatarHeight || info.avatarSize;
            view.initials = buildCardName(node, { nameText: info.initials, nameX: info.avatarX + avatarW / 2,
                nameY: info.avatarY + avatarH / 2, nameFont: (info.initialsSize || Math.min(avatarW, avatarH) * .36) + 'px',
                weight: info.initialsWeight || 600, chart: info.chart, align: 'center', available: avatarW },
                parseCssColor(info.avatarInk));
            container.addChild(view.initials);
        }
        if (view.avatarBackground) view.avatarBackground.visible = Boolean(layoutKey);
        if (view.portrait) view.portrait.layer.visible = Boolean(layoutKey);
        if (!layoutKey && view.initials) view.initials.visible = false;
        if (layoutKey && info.chart && view.initials)
        {
            const avatarW = info.avatarSize, avatarH = info.avatarHeight || info.avatarSize;
            updatePersonLabel(view.initials, node, { ...initialInfo, nameFont: info.initialsFont,
                nameX: info.avatarX + avatarW / 2, align: 'center', available: avatarW },
                parseCssColor(info.avatarInk), info.initials, info.avatarY + avatarH / 2);
        }
        if (layoutKey) view.portrait.setInitials(view.initials);

        if (info?.chartRows)
        {
            syncChartCardRows(shared, view, node, info, descriptor.overviewDetail);
            return;
        }
        if (view.chartDivider) view.chartDivider.visible = false;
        for (const label of view.chartLabels || []) label.visible = false;
        if (!info?.nameText)
        {
            if (view.nameLabel) view.nameLabel.visible = false;
            for (const line of view.detailLabels || []) line.visible = false;
            return;
        }

        const ink = parseCssColor(info.textColor);
        if (!view.nameLabel || view.nameLabel.geneoBoardFont !== cardLabelFontFamily(info))
        {
            view.nameLabel?.destroy();
            view.nameLabel = buildCardName(node, info, ink);
            container.addChild(view.nameLabel);
        }
        const label = view.nameLabel;
        updatePersonLabel(label, node, info, ink, info.nameText, info.nameY);
        if (descriptor.overviewDetail) view.overviewLabel = label;
        const lines = info.showYears && info.semanticYears ? [info.semanticYears] : (info.detailLines || []);
        const detailLabels = view.detailLabels ??= [];
        const fontSize = info.showYears ? Math.max(9, Math.min(20, node.height * .12)) : info.detailsFontSize || 13;
        const step = fontSize * 1.35;
        const minTop = info.showPhoto && info.avatarY + info.avatarSize <= info.nameY
            ? info.avatarY + info.avatarSize + 3 : node.y + 8;
        const rowHeight = label.height + step * lines.length;
        const scale = lines.length ? Math.min(1, Math.max(1, node.y + node.height - minTop - 8) / Math.max(1, rowHeight)) : 1;
        const top = Math.max(minTop, Math.min(info.nameY - label.height / 2, node.y + node.height - rowHeight * scale - 8));
        const nameHeight = label.height * scale;
        if (lines.length)
        {
            label.scale.set((label.scale.x ?? 1) * scale);
            label.position.set(info.nameX - node.x, top - node.y + nameHeight / 2);
        }
        for (const [index, text] of lines.entries())
        {
            const row = { ...info, nameText: text, nameFont: (fontSize * scale) + 'px', weight: 500,
                nameY: top + nameHeight + step * scale * (index + .5) };
            if (!detailLabels[index] || detailLabels[index].geneoBoardFont !== cardLabelFontFamily(row))
            {
                detailLabels[index]?.destroy();
                detailLabels[index] = buildCardName(node, row, ink);
                container.addChild(detailLabels[index]);
            }
            const detailLabel = detailLabels[index];
            updatePersonLabel(detailLabel, node, row, ink, text, row.nameY);
        }
        for (let i = lines.length; i < detailLabels.length; i++) detailLabels[i].visible = false;
    }

    function syncChartCardRows(shared, view, node, info, overview)
    {
        if (view.nameLabel) view.nameLabel.visible = false;
        for (const label of view.detailLabels || []) label.visible = false;
        if (info.divider)
        {
            const d = info.divider;
            const dKey = [d.x1 - node.x, d.x2 - node.x, d.y - node.y, d.color].join('|');
            if (!view.chartDivider || view.chartDividerKey !== dKey)
            {
                view.chartDivider ??= new shared.PIXI.Graphics();
                if (!view.chartDivider.parent) view.container.addChild(view.chartDivider);
                const col = parseCssColor(d.color);
                view.chartDivider.clear()
                    .moveTo(d.x1 - node.x, d.y - node.y)
                    .lineTo(d.x2 - node.x, d.y - node.y)
                    .stroke({ color: col.color, alpha: col.alpha, width: 1 });
                view.chartDividerKey = dKey;
            }
            view.chartDivider.visible = true;
        }
        else if (view.chartDivider)
        {
            view.chartDivider.visible = false;
        }
        const labels = view.chartLabels ??= [];
        for (const [index, row] of info.chartRows.entries())
        {
            const layout = { chart: true, nameText: row.text, weight: row.weight,
                nameFont: row.size + 'px', nameX: row.x, nameY: row.y, align: row.align, available: row.available };
            const ink = parseCssColor(row.color);
            if (!labels[index] || labels[index].geneoBoardFont !== cardLabelFontFamily(layout))
            {
                labels[index]?.destroy();
                labels[index] = buildCardName(node, layout, ink);
                view.container.addChild(labels[index]);
            }
            const label = labels[index];
            updatePersonLabel(label, node, layout, ink, row.text, row.y);
            // The atlas and native font can have slightly different metrics.
            if (label.width > row.available)
                label.text = scenePersonCardEllipsize(row.text, row.available, text => { label.text = text; return label.width; });
            if (row.inlineWithPrev && index > 0 && labels[index - 1]?.visible)
            {
                const prevLabel = labels[index - 1];
                const prevRow = info.chartRows[index - 1];
                const gap = row.inlineGap ?? Math.max(6, Math.round((prevRow?.size || row.size) * 0.32));
                if (row.pairAlign === 'center' && Number.isFinite(row.laneLeft) && Number.isFinite(row.laneWidth))
                {
                    const totalW = prevLabel.width + gap + label.width;
                    const startX = (row.laneLeft - node.x) + Math.max(0, (row.laneWidth - totalW) / 2);
                    prevLabel.position.x = startX;
                    label.position.x = startX + prevLabel.width + gap;
                }
                else if (row.align === 'right')
                {
                    const maxPrevRight = label.position.x - label.width - gap;
                    if (prevLabel.position.x > maxPrevRight) prevLabel.position.x = maxPrevRight;
                }
                else
                {
                    const minX = prevLabel.position.x + prevLabel.width + gap;
                    if (label.position.x < minX) label.position.x = minX;
                }
            }
            if (overview && index === 0) view.overviewLabel = label;
        }
        for (let index = info.chartRows.length; index < labels.length; index++) labels[index].visible = false;
    }

    function updatePersonLabel(label, node, info, ink, text, y)
    {
        label.visible = true;
        label.text = text;
        label.style.fontSize = Math.max(8, parseFloat(String(info.nameFont).match(/([\d.]+)px/)?.[1]) || 14);
        label.style.fontWeight = String(info.weight || 650);
        label.style.fill = ink.color;
        label.alpha = ink.alpha;
        label.anchor.set(info.align === 'center' ? .5 : info.align === 'right' ? 1 : 0, .5);
        label.position.set(info.nameX - node.x, y - node.y);
        label.scale.set(1);
        if (info.chart && info.fitWholeWords && label.width > info.available)
        {
            const words = text.split(/\s+/);
            while (words.length > 1 && label.width > info.available)
            {
                words.pop();
                label.text = words.join(' ') + '…';
            }
        }
        if (!info.chart && label.width > info.available) label.scale.set(Math.max(.05, info.available / label.width));
    }

    function portraitLayoutKey(node, info)
    {
        return info?.showPhoto && info.avatarSize > 0
            ? [
                node.personId, info.avatarX - node.x, info.avatarY - node.y,
                info.avatarSize, info.avatarHeight || info.avatarSize,
                info.avatarRadius, Array.isArray(info.avatarCorners) ? info.avatarCorners.join(',') : ''
            ].join('|')
            : null;
    }

    function createPortraitTarget(shared, node, info)
    {
        const { PIXI } = shared;
        const textures = shared.portraitTextures ??= new Map();
        const layer = new PIXI.Container();
        let sprite, mask, key, initials, geometry, spriteMetrics;
        const releaseTexture = value =>
        {
            const cached = textures.get(value);
            if (cached && --cached.refs === 0)
            {
                cached.texture.destroy(true);
                textures.delete(value);
            }
        };
        const positionSprite = () =>
        {
            const { x, y, width, height, opacity, cover } = geometry;
            const sourceWidth = sprite.texture.width || width;
            const sourceHeight = sprite.texture.height || height;
            const scale = Math.max(width / sourceWidth, height / sourceHeight);
            const w = cover ? sourceWidth * scale : width;
            const h = cover ? sourceHeight * scale : height;
            sprite.position.set(x + (width - w) / 2, y + (height - h) / 2);
            sprite.setSize(w, h);
            sprite.alpha = opacity;
            spriteMetrics = { width: w, height: h };
        };
        const drawMask = targetMask =>
        {
            targetMask.clear();
            drawCorneredRect(targetMask, geometry.x, geometry.y, geometry.width, geometry.height, geometry.corners, geometry.radius);
            targetMask.fill(0xffffff);
        };
        const needsMask = () =>
        {
            if (!geometry || !spriteMetrics) return false;
            return geometry.radius > 0
                || Boolean(geometry.corners?.some(r => r > 0))
                || spriteMetrics.width > geometry.width + 0.5
                || spriteMetrics.height > geometry.height + 0.5;
        };
        const syncMask = () =>
        {
            if (!sprite) return;
            if (!needsMask())
            {
                if (mask)
                {
                    sprite.mask = null;
                    mask.destroy();
                    mask = null;
                }
                return;
            }
            if (!mask)
            {
                mask = new PIXI.Graphics();
                layer.addChild(mask);
                sprite.mask = mask;
            }
            drawMask(mask);
        };
        const resize = (next, layout) =>
        {
            const cornersKey = Array.isArray(layout.avatarCorners) ? layout.avatarCorners.join(',') : '';
            const h = layout.height || layout.avatarHeight || layout.avatarSize;
            const nextGeometry = { x: layout.avatarX - next.x, y: layout.avatarY - next.y,
                width: layout.avatarSize, height: h,
                radius: layout.avatarRadius, cornersKey, corners: layout.avatarCorners || null,
                opacity: layout.opacity ?? 1, cover: layout.cover ?? true };
            if (geometry && ['x', 'y', 'width', 'height', 'radius', 'cornersKey', 'opacity', 'cover']
                .every(field => nextGeometry[field] === geometry[field])) return;
            geometry = nextGeometry;
            if (sprite)
            {
                positionSprite();
                syncMask();
            }
        };
        resize(node, info);
        const clear = () =>
        {
            if (!sprite) return;
            sprite.mask = null;
            sprite.destroy();
            if (mask)
            {
                mask.destroy();
                mask = null;
            }
            releaseTexture(key);
            sprite = null;
            spriteMetrics = null;
            key = null;
            if (initials) initials.visible = true;
        };
        return {
            layer,
            layoutKey: portraitLayoutKey(node, info),
            hasReadyTexture() { return Boolean(sprite && key && !layer.destroyed); },
            textureKey() { return key || null; },
            clear,
            resize,
            setInitials(label)
            {
                initials = label;
                if (initials) initials.visible = !sprite;
            },
            publish(image)
            {
                if (layer.destroyed || key === image.src && sprite) return;
                const prior = key;
                key = image.src;
                let cached = textures.get(key);
                if (!cached)
                {
                    cached = { texture: PIXI.Texture.from(image, true), refs: 0, bytes: image.naturalWidth * image.naturalHeight * 4 || 0 };
                    textures.set(key, cached);
                }
                cached.refs++;
                if (sprite)
                {
                    sprite.texture = cached.texture;
                    releaseTexture(prior);
                }
                else
                {
                    sprite = new PIXI.Sprite(cached.texture);
                    layer.addChild(sprite);
                }
                positionSprite();
                syncMask();
                if (initials) initials.visible = false;
            }
        };
    }

    function activePerfTrace()
    {
        const perf = typeof appPerf !== 'undefined' ? appPerf : global.appPerf;
        return perf?.currentDetailed ? perf.currentDetailed('Geneograph') : null;
    }

    function syncCardsLayer(st, scene, runs, selected, highlight, trace = null)
    {
        const { shared } = st;
        const needsAtlas = typeof shared.PIXI.Text !== 'function';
        if (needsAtlas) warmBoardFont(shared, scene);
        scene.cardPaintCache ??= new Map();
        const descriptorFn = getCardPaintDescriptorFn();
        const dimmedFn = getObjectDimmedFn();

        const activeKeys = new Set();
        const entries = [];
        const charsNeeded = [];
        for (const run of runs)
        {
            for (const entry of run.entries)
            {
                activeKeys.add(entry.key);
                const existing = st.cardViews.get(entry.key);
                const cachedDesc = scene.cardPaintCache.get(entry.key);
                const cachedSig = cachedDesc ? cardViewSignature(entry.node, cachedDesc) : '';
                if (existing && existing.node === entry.node && !existing.dirty && cachedDesc && existing.sig === cachedSig)
                {
                    entries.push({ entry, z: run.z, desc: cachedDesc, sig: cachedSig });
                    continue;
                }
                const person = scene.personById?.get(entry.node.personId);
                let desc = cachedDesc || (descriptorFn ? descriptorFn(entry.node, person, scene.diagram, true, scene.detailByNode?.get(entry.key), scene.chartCardMetrics?.get(entry.key)) : null);
                if (!cachedDesc && desc && entry.node.type === 'person')
                {
                    const detail = scene.detailByNode?.get(entry.key);
                    if (detail === 'marker') desc = { ...desc, overviewDetail: true, personInfo: null, occurrence: desc.personInfo?.occurrence || null };
                    if (['thumbnail', 'identity', 'compact'].includes(detail) && desc.personInfo && !desc.personInfo.chartRows)
                    {
                        const name = person ? geneoPersonDisplayNames(person) : {};
                        const first = name.first?.trim();
                        const last = (name.last || name.maiden)?.trim();
                        const nameText = detail !== 'thumbnail' && first && last
                            ? first + ' ' + (desc.personInfo.chart ? last : Array.from(last)[0] + '.')
                            : first || desc.personInfo.nameText;
                        desc = { ...desc, personInfo: { ...desc.personInfo, nameText, fitWholeWords: true, showYears: detail === 'compact' || (detail === 'short' && desc.personInfo.chart) } };
                    }
                    if (detail === 'label' && desc.personInfo?.chartRows) desc.overviewDetail = true;
                    else if (detail === 'label' && desc.personInfo)
                    {
                        const { x, y, width, height } = entry.node;
                        desc = { ...desc, overviewDetail: true, personInfo: { ...desc.personInfo, showPhoto: false, initials: '',
                            nameText: desc.personInfo.chart && (scene.chartLabelInitials?.has(entry.key))
                                ? desc.personInfo.labelInitials || desc.personInfo.nameText
                                : (person ? geneoPersonDisplayNames(person).first : '') || desc.personInfo.nameText,
                            nameFont: Math.min(width * .26, height * .32) + 'px',
                            nameX: x + width / 2, nameY: y + height / 2,
                            align: 'center', available: width * .88 } };
                    }
                }
                if (!cachedDesc && desc && (entry.node.type === 'text' || entry.node.type === 'sticky'))
                {
                    if (scene.detailByNode?.get(entry.key) === 'marker')
                    {
                        desc.hideContent = true;
                    }
                    else
                    {
                        desc.richText = st.richTextViews.get(entry.key);
                        desc.hideContent = false;
                    }
                }
                if (!cachedDesc && desc && entry.node.type === 'image')
                {
                    desc.imageFailed = scene.imageMediaState?.get(entry.key)?.status === 'failed';
                }
                const sig = desc ? (cachedSig || cardViewSignature(entry.node, desc)) : '';
                entries.push({ entry, desc, sig });
                if (desc)
                {
                    scene.cardPaintCache.set(entry.key, desc);
                    if (needsAtlas && desc.personInfo?.initials) charsNeeded.push(desc.personInfo.initials);
                    if (desc.personInfo?.nameText) charsNeeded.push(desc.personInfo.nameText);
                    if (desc.personInfo?.showYears && desc.personInfo.semanticYears)
                        charsNeeded.push(desc.personInfo.semanticYears);
                    if (desc.personInfo?.detailLines) charsNeeded.push(...desc.personInfo.detailLines);
                    if (desc.placeName) charsNeeded.push(desc.placeName);
                    if (desc.titleLine) charsNeeded.push(desc.titleLine);
                }
            }
        }
        if (needsAtlas && (charsNeeded.length || !shared.fontKey))
        {
            ensureBitmapFont(shared, charsNeeded.join(''));
        }

        for (const [key, view] of st.cardViews)
        {
            if (scene.cardOrder && !scene.cardOrder.has(key))
            {
                releaseCardView(shared, view, st);
                st.cardViews.delete(key);
                continue;
            }
            const isVisible = activeKeys.has(key);
            if (view.container.visible !== isVisible)
            {
                view.container.visible = isVisible;
            }
        }

        for (const { entry, desc: preparedDesc, sig: preparedSig } of entries)
        {
            const key = entry.key;
            const node = entry.node;
            const zOrder = scene.cardOrder?.get(key) || 0;
            let view = st.cardViews.get(key);
            if (view?.imageBackground && node.type === 'image' && preparedDesc && (view.dirty || view.sig !== preparedSig))
            {
                syncBoardImage(view, node, preparedDesc, shared);
                if (view.dirty) st.dirtyViewCount = Math.max(0, st.dirtyViewCount - 1);
                view.dirty = false;
                view.node = node;
                view.sig = preparedSig;
                if (trace) (typeof appPerf !== 'undefined' ? appPerf : global.appPerf)
                    .count(trace, 'pixiImageGeometryPatches', 1, true);
            }
            if (view?.personBase && view.node === node && !view.dirty && preparedDesc
                && view.sig !== preparedSig
                && view.personBase === cardViewSignature(node, { ...preparedDesc, personInfo: null, linkStatus: null }))
            {
                syncPersonCard(shared, view, preparedDesc);
                syncLinkIndicator(shared, view, preparedDesc);
                syncPersonOccurrenceBadge(view, preparedDesc);
                view.sig = preparedSig;
                if (trace) (typeof appPerf !== 'undefined' ? appPerf : global.appPerf)
                    .count(trace, 'pixiPersonDetailPatches', 1, true);
            }
            if (view && view.node === node && !view.dirty && preparedDesc && view.sig === preparedSig)
            {
                if (!view.container.visible)
                {
                    view.container.visible = true;
                }
                if (view.container.zIndex !== zOrder)
                {
                    view.container.zIndex = zOrder;
                }
                if (view.container.position.x !== node.x || view.container.position.y !== node.y)
                {
                    view.container.position.set(node.x, node.y);
                }
            }
            else
            {
                const retainedContainer = view?.container;
                const person = scene.personById?.get(node.personId);
                const desc = preparedDesc || scene.cardPaintCache.get(key) || (descriptorFn ? descriptorFn(node, person, scene.diagram, true) : null);
                if (!desc)
                {
                    releaseCardView(shared, view, st);
                    st.cardViews.delete(key);
                    continue;
                }
                const oldPortrait = view?.portrait;
                const stashed = !oldPortrait && st.preservedPortraits?.get(key);
                const compatibleStash = stashed && stashed.type === node.type
                    && (node.type === 'image' || stashed.layoutKey === portraitLayoutKey(node, desc.personInfo));
                if (compatibleStash) st.preservedPortraits.delete(key);
                const retainPersonPortrait = node.type === 'person'
                    && oldPortrait?.hasReadyTexture?.()
                    && Boolean(desc.personInfo?.showPhoto)
                    && view.node?.personId === node.personId;
                const retainedPortrait = oldPortrait && (
                    (node.type === 'image' && oldPortrait.hasReadyTexture?.())
                    || retainPersonPortrait
                    || (!view.dirty && view.node === node && oldPortrait.layoutKey === portraitLayoutKey(node, desc.personInfo))
                ) ? oldPortrait : (compatibleStash ? stashed.portrait : null);
                if (view) releaseCardView(shared, view, st, true, Boolean(retainedPortrait));
                const sig = preparedSig || cardViewSignature(node, desc);
                scene.cardPaintCache.set(key, desc);
                view = buildCardDisplay(shared, node, desc, zOrder, sig, retainedContainer, retainedPortrait);
                const layer = node.type === 'panel' ? shared.panelsLayer : shared.cardsLayer;
                if (view.container.parent !== layer) layer.addChild(view.container);
                st.cardViews.set(key, view);
                if (trace)
                {
                    const perf = typeof appPerf !== 'undefined' ? appPerf : global.appPerf;
                    perf.count(trace, retainedContainer ? 'pixiCardRebuilds' : 'pixiCardViewsCreated', 1, true);
                }
            }

            if (highlight === 'none')
            {
                if (view.container.alpha !== 1)
                {
                    view.container.alpha = 1;
                }
            }
            else
            {
                const person = scene.personById?.get(node.personId);
                const dimmed = !selected.has(key)
                    && Boolean(dimmedFn && dimmedFn(node, person, highlight));
                const alpha = dimmed ? 0.38 : 1;
                if (view.container.alpha !== alpha)
                {
                    view.container.alpha = alpha;
                }
            }
        }
        if (st.preservedPortraits)
        {
            for (const entry of st.preservedPortraits.values())
            {
                entry.portrait.clear();
                entry.portrait.layer.destroy({ children: true });
            }
            st.preservedPortraits = null;
        }
    }

    function buildPanelDisplay(shared, node, descriptor, zOrder)
    {
        const { PIXI } = shared;
        const fill = parseCssColor(descriptor.fillColor);
        const stroke = parseCssColor(descriptor.strokeColor);
        const strokeWidth = descriptor.strokeWidth || 1;
        const hasDash = Boolean(descriptor.dash?.length);
        let sharedCtx = null;
        let container;
        if (!hasDash)
        {
            const ctxKey = [
                'panel',
                node.width, node.height, descriptor.radius,
                fill.color, fill.alpha,
                descriptor.strokeEnabled ? stroke.color : -1,
                stroke.alpha,
                Math.round(strokeWidth * 10)
            ].join('|');
            sharedCtx = acquireCardContext(shared, ctxKey, ctx =>
            {
                ctx.roundRect(0, 0, node.width, node.height, descriptor.radius);
                if (fill.alpha > 0)
                {
                    ctx.fill({ color: fill.color, alpha: fill.alpha });
                }
                if (descriptor.strokeEnabled && stroke.alpha > 0)
                {
                    ctx.stroke({ color: stroke.color, alpha: stroke.alpha, width: strokeWidth });
                }
            });
            container = new PIXI.Graphics(sharedCtx.ctx);
        }
        else
        {
            container = new PIXI.Graphics();
            if (fill.alpha > 0)
            {
                container.roundRect(0, 0, node.width, node.height, descriptor.radius);
                container.fill({ color: fill.color, alpha: fill.alpha });
            }
            if (descriptor.strokeEnabled && stroke.alpha > 0)
            {
                strokeDashedPolyline(container, buildShapeBorderPoints('rectangle', node.width, node.height, descriptor.radius), descriptor.dash);
                container.stroke({ color: stroke.color, alpha: stroke.alpha, width: strokeWidth, cap: 'round', join: 'round' });
            }
        }
        container.position.set(node.x, node.y);
        container.zIndex = zOrder;
        return {
            key: node.id,
            node,
            container,
            sharedCtx,
            dirty: false,
            sig: [
                node.width, node.height, descriptor.radius,
                descriptor.fillColor, descriptor.strokeColor,
                descriptor.strokeEnabled ? 1 : 0, strokeWidth,
                hasDash ? descriptor.dash.join(',') : ''
            ].join('|')
        };
    }

    function syncPanelsLayer(st, scene, panelEntries, highlight)
    {
        const { shared } = st;
        st.activePanelKeys.clear();
        if (!shared.panelsLayer)
        {
            return;
        }
        scene.cardPaintCache ??= new Map();
        const descriptorFn = getCardPaintDescriptorFn();
        const dimmedFn = getObjectDimmedFn();
        const selected = getSelectedNodeIds();
        const activeKeys = new Set();

        for (const entry of panelEntries || [])
        {
            const key = entry?.key;
            const node = entry?.node;
            if (!key || !node || node.type !== 'panel')
            {
                continue;
            }
            activeKeys.add(key);
            const cachedDesc = scene.cardPaintCache.get(key);
            const desc = cachedDesc || (descriptorFn ? descriptorFn(node, null, scene.diagram, true) : null);
            if (!desc)
            {
                continue;
            }
            scene.cardPaintCache.set(key, desc);
            const zOrder = typeof geneoObjectPaintOrder === 'function'
                ? geneoObjectPaintOrder(node)
                : Math.max(1, Math.min(10, node.order || 1));
            const sig = [
                node.width, node.height, desc.radius,
                desc.fillColor, desc.strokeColor,
                desc.strokeEnabled ? 1 : 0, desc.strokeWidth || 1,
                desc.dash?.length ? desc.dash.join(',') : ''
            ].join('|');
            let view = st.panelViews.get(key);
            if (view && view.node === node && !view.dirty && view.sig === sig && cachedDesc)
            {
                if (!view.container.visible)
                {
                    view.container.visible = true;
                }
                if (view.container.zIndex !== zOrder)
                {
                    view.container.zIndex = zOrder;
                }
                if (view.container.position.x !== node.x || view.container.position.y !== node.y)
                {
                    view.container.position.set(node.x, node.y);
                }
            }
            else
            {
                if (view)
                {
                    releaseCardView(shared, view, st);
                    st.panelViews.delete(key);
                }
                view = buildPanelDisplay(shared, node, desc, zOrder);
                shared.panelsLayer.addChild(view.container);
                st.panelViews.set(key, view);
            }
            if (highlight === 'none')
            {
                if (view.container.alpha !== 1)
                {
                    view.container.alpha = 1;
                }
            }
            else
            {
                const dimmed = !selected.has(key)
                    && Boolean(dimmedFn && dimmedFn(node, null, highlight));
                const alpha = dimmed ? 0.38 : 1;
                if (view.container.alpha !== alpha)
                {
                    view.container.alpha = alpha;
                }
            }
            st.activePanelKeys.add(key);
        }

        for (const [key, view] of st.panelViews)
        {
            if (scene.cardOrder && !scene.cardOrder.has(key))
            {
                releaseCardView(shared, view, st);
                st.panelViews.delete(key);
                continue;
            }
            const isVisible = activeKeys.has(key);
            if (view.container.visible !== isVisible)
            {
                view.container.visible = isVisible;
            }
        }
    }

    function hashStr(h, str)
    {
        for (let i = 0; i < str.length; i++)
        {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function computeEdgeSignature(entries)
    {
        if (!entries?.length)
        {
            return '0';
        }
        let h1 = 2166136261;
        let h2 = 374761393;
        for (const entry of entries)
        {
            h1 = hashStr(h1, String(entry.key || ''));
            const st = entry.stroke;
            if (st)
            {
                h1 = hashStr(h1, '|');
                h1 = hashStr(h1, String(st.path || ''));
                h2 = hashStr(h2, String(st.color || ''));
                h2 = hashStr(h2, `:${st.width || 0}:${st.dash || ''}:${st.arrowStyle || 'none'}`);
            }
        }
        return `${entries.length}:${h1}:${h2}`;
    }

    const PATH_NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

    // Lines are batched by canvas area, so a change redraws only the batches near it (#1009).
    const EDGE_TILE_SIZE = 2048;
    const strokeTileCache = new WeakMap();

    const strokeBoxCache = new WeakMap();

    // The bounding box of a line's path (M, L and Q commands, so numbers come in x, y pairs).
    function strokeBox(stroke)
    {
        let box = strokeBoxCache.get(stroke);
        if (box !== undefined) return box;
        const numbers = String(stroke.path || '').match(PATH_NUMBER) || [];
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        for (let index = 0; index + 1 < numbers.length; index += 2)
        {
            const x = Number(numbers[index]);
            const y = Number(numbers[index + 1]);
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            if (y > bottom) bottom = y;
        }
        box = Number.isFinite(left) ? { left, top, right, bottom } : null;
        strokeBoxCache.set(stroke, box);
        return box;
    }

    // The area of a line: the tile holding the middle of its bounding box.
    function strokeTile(stroke)
    {
        let tile = strokeTileCache.get(stroke);
        if (tile !== undefined) return tile;
        const box = strokeBox(stroke);
        tile = box
            ? `${Math.floor((box.left + box.right) / 2 / EDGE_TILE_SIZE)},${Math.floor((box.top + box.bottom) / 2 / EDGE_TILE_SIZE)}`
            : '';
        strokeTileCache.set(stroke, tile);
        return tile;
    }

    // From this many selected objects and lines, selected lines get no outline of their own;
    // one frame around the whole selection shows it, with the objects' own frames (#1011).
    const LARGE_SELECTION_ITEMS = 300;

    // The box around every selected object and line, or null for a smaller selection.
    function largeSelectionBox(scene, selectedNodes, selectedEdges)
    {
        if (selectedNodes.size + selectedEdges.size < LARGE_SELECTION_ITEMS) return null;
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        const add = box =>
        {
            if (!box) return;
            if (box.left < left) left = box.left;
            if (box.top < top) top = box.top;
            if (box.right > right) right = box.right;
            if (box.bottom > bottom) bottom = box.bottom;
        };
        for (const id of selectedNodes)
        {
            const node = scene.nodeById?.get(id);
            if (node) add({ left: node.x, top: node.y, right: node.x + node.width, bottom: node.y + node.height });
        }
        if (selectedEdges.size)
        {
            for (const entry of scene.connectionEntries || [])
            {
                const active = entry.busIds ? entry.busIds.every(id => selectedEdges.has(id)) : selectedEdges.has(entry.key);
                if (active && entry.stroke) add(strokeBox(entry.stroke));
            }
        }
        return Number.isFinite(left) ? { left, top, right, bottom } : null;
    }

    // Adds a drawing of lines under the objects or, for lines raised over backdrops, right
    // after the object at that position (#1090). `share` orders drawings at one position.
    function placeLines(shared, display, position, zIndex, share)
    {
        const layer = position < 0 ? shared.edgesLayer : shared.cardsLayer;
        display.zIndex = position < 0 ? zIndex : position + share;
        if (display.parent !== layer) layer.addChild(display);
    }

    // Draws lines into batches of at most EDGE_CHUNK_SIZE per position and canvas area, in
    // their stored order; a batch whose lines are unchanged is kept.
    function syncEdgeChunks(shared, entries, sameBoard, simple, raisedLines)
    {
        const trace = activePerfTrace();
        const perf = trace ? (typeof appPerf !== 'undefined' ? appPerf : global.appPerf) : null;
        const colorCache = new Map();
        const getColor = css =>
        {
            let parsed = colorCache.get(css);
            if (!parsed)
            {
                parsed = parseCssColor(css);
                colorCache.set(css, parsed);
            }
            return parsed;
        };
        const tiles = new Map();
        entries.forEach((entry, index) =>
        {
            if (!entry.stroke) return;
            const position = geneoLinePosition(raisedLines, entry);
            const tile = `${position < 0 ? '' : `${position}|`}${strokeTile(entry.stroke)}`;
            let list = tiles.get(tile);
            if (!list) tiles.set(tile, list = []);
            list.push({ entry, index, position });
        });
        const kept = new Set();
        for (const [tile, list] of tiles)
        {
            for (let start = 0; start < list.length; start += EDGE_CHUNK_SIZE)
            {
                const part = list.slice(start, start + EDGE_CHUNK_SIZE);
                const slice = part.map(item => item.entry);
                const { index, position } = part[0];
                const place = graphics => placeLines(shared, graphics, position, index, .5 + .4 * index / entries.length);
                const chunkKey = `${tile}#${start}`;
                kept.add(chunkKey);
                const previous = shared.edgeChunks.get(chunkKey);
                if (sameBoard && previous?.simple === simple && previous.slice.length === slice.length
                    && slice.every((entry, index) => entry.key === previous.slice[index].key
                        && entry.stroke === previous.slice[index].stroke))
                {
                    place(previous.graphics);
                    continue;
                }
                const signature = computeEdgeSignature(slice);
                if (sameBoard && previous?.simple === simple && previous.signature === signature)
                {
                    previous.slice = slice;
                    place(previous.graphics);
                    continue;
                }
                previous?.graphics.destroy();
                const g = new shared.PIXI.Graphics();
                for (const entry of slice) drawStrokeOnGraphics(g, entry.stroke, getColor(entry.stroke.color), simple);
                place(g);
                shared.edgeChunks.set(chunkKey, { graphics: g, slice, signature, simple });
                if (trace) perf.count(trace, 'pixiEdgeChunksRebuilt', 1, true);
            }
        }
        for (const [chunkKey, chunk] of shared.edgeChunks)
        {
            if (kept.has(chunkKey)) continue;
            chunk.graphics.destroy();
            shared.edgeChunks.delete(chunkKey);
        }
    }

    // True when a line only moved by (dx, dy) since the drag began: same look, and every
    // point of its path shifted by the drag (paths keep two decimals).
    function isTranslatedStroke(stroke, base, dx, dy)
    {
        if (!stroke || !base || stroke.color !== base.color || stroke.width !== base.width
            || stroke.dash !== base.dash || (stroke.arrowStyle || 'none') !== (base.arrowStyle || 'none'))
            return false;
        if (stroke.path.replace(PATH_NUMBER, '#') !== base.path.replace(PATH_NUMBER, '#')) return false;
        const now = stroke.path.match(PATH_NUMBER) || [];
        const before = base.path.match(PATH_NUMBER) || [];
        if (now.length !== before.length) return false;
        for (let index = 0; index < now.length; index++)
        {
            const shift = index % 2 ? dy : dx;
            if (Math.abs(Number(now[index]) - Number(before[index]) - shift) > .05) return false;
        }
        return true;
    }

    function endEdgeGesture(shared)
    {
        const gesture = shared?.edgeGesture;
        if (!gesture) return false;
        for (const graphics of [...gesture.moving.values(), ...gesture.dynamic.values()]) graphics.destroy();
        gesture.outlineMoving?.destroy();
        shared.edgeGesture = null;
        if (shared.selectionLayer) shared.selectionLayer.position.set(0, 0);
        return true;
    }

    // While objects are dragged (scene.edgeTranslation), lines that only shift with them are
    // drawn once from where the drag began and the drawing is moved, instead of rebuilding
    // every line on every frame. Lines that change shape are redrawn each frame on their own.
    function syncTranslatedEdges(st, scene, entries, translation, sameBoard, simple)
    {
        const { shared } = st;
        const { PIXI } = shared;
        let gesture = shared.edgeGesture;
        if (!gesture || gesture.id !== translation)
        {
            endEdgeGesture(shared);
            gesture = shared.edgeGesture = { id: translation, movingKey: null, moving: new Map(), dynamic: new Map(),
                kinds: new Map(), outlineMoving: null, outlineKey: null, selectionKey: null, selectionOffset: null };
        }
        // One drawing for each position that has lines of this kind.
        const drawing = (drawings, entry, zIndex, share) =>
        {
            const position = geneoLinePosition(scene.raisedLines, entry);
            let graphics = drawings.get(position);
            if (!graphics)
            {
                drawings.set(position, graphics = new PIXI.Graphics());
                placeLines(shared, graphics, position, zIndex, share);
            }
            return graphics;
        };
        const { base, dx, dy } = translation;
        const still = [];
        const moving = [];
        const changed = [];
        gesture.kinds.clear();
        for (const entry of entries)
        {
            const before = base.get(entry.key);
            const kind = entry.stroke === before ? 'still'
                : isTranslatedStroke(entry.stroke, before, dx, dy) ? 'moving' : 'changed';
            gesture.kinds.set(entry.key, kind);
            (kind === 'still' ? still : kind === 'moving' ? moving : changed).push(entry);
        }
        syncEdgeChunks(shared, still, sameBoard, simple, scene.raisedLines);
        const movingKey = `${simple}|${moving.map(entry => entry.key).join('\n')}`;
        if (gesture.movingKey !== movingKey)
        {
            for (const graphics of gesture.moving.values()) graphics.destroy();
            gesture.moving.clear();
            for (const entry of moving)
                drawStrokeOnGraphics(drawing(gesture.moving, entry, Number.MAX_SAFE_INTEGER - 3, .92),
                    base.get(entry.key), parseCssColor(entry.stroke.color), simple);
            gesture.movingKey = movingKey;
        }
        for (const graphics of gesture.moving.values()) graphics.position.set(dx, dy);
        for (const graphics of gesture.dynamic.values()) graphics.clear();
        for (const entry of changed)
            if (entry.stroke) drawStrokeOnGraphics(drawing(gesture.dynamic, entry, Number.MAX_SAFE_INTEGER - 2, .94),
                entry.stroke, parseCssColor(entry.stroke.color), simple);
    }

    function syncEdgesLayer(st, scene, runs, selected, selectionColor, camera)
    {
        const { shared } = st;
        const translation = scene.edgeTranslation || null;
        const simple = Boolean(scene.hideLabels) && camera.k < SIMPLE_LINE_ZOOM;
        if (!translation && endEdgeGesture(shared)) st.edgeConnectionRef = null;
        if (st.edgeSimple !== simple)
        {
            st.edgeSimple = simple;
            st.edgeConnectionRef = null;
        }
        if (translation && shared.edgeGesture?.id === translation)
            for (const graphics of shared.edgeGesture.moving.values()) graphics.position.set(translation.dx, translation.dy);
        if (st.edgeConnectionRef !== scene.connectionEntries)
        {
            const entries = scene.connectionEntries || [];
            const boardId = scene.diagram?.id ?? null;
            st.edgeConnectionRef = scene.connectionEntries;
            const sameBoard = shared.edgeBoardId === boardId;
            shared.edgeBoardId = boardId;
            if (translation) syncTranslatedEdges(st, scene, entries, translation, sameBoard, simple);
            else syncEdgeChunks(shared, entries, sameBoard, simple, scene.raisedLines);
        }
        void runs;
        void selected;
        void selectionColor;
    }

    function syncEdgeLabels(st, runs, hidden)
    {
        const theme = st.shared.selectionThemeKey;
        if (st.edgeLabelRuns === runs && st.edgeLabelsHidden === hidden && st.edgeLabelTheme === theme) return;
        st.edgeLabelTheme = theme;
        st.edgeLabelRuns = runs;
        st.edgeLabelsHidden = hidden;
        const { PIXI } = st.shared;
        const wanted = new Map();
        if (!hidden)
        {
            for (const run of runs)
                for (const entry of run.entries)
                    if (entry.dateLabel?.midpoint && entry.dateLabel.text)
                        wanted.set(entry.key, { ...entry.dateLabel, position: geneoLinePosition(st.scene.raisedLines, entry) });
        }
        for (const [key, view] of st.edgeLabelViews)
        {
            if (wanted.has(key)) continue;
            view.container.destroy({ children: true });
            st.edgeLabelViews.delete(key);
        }
        if (!wanted.size) return;
        const shared = st.shared;
        if (shared.edgeLabelPalette?.theme !== theme || !shared.edgeLabelPalette)
        {
            const style = getComputedStyle(st.scene.stage);
            shared.edgeLabelPalette = {
                theme,
                fill: parseCssColor(style.getPropertyValue('--gg-panel').trim() || '#ffffff'),
                ink: parseCssColor(style.getPropertyValue('--text-primary').trim() || '#1a1a1a'),
                border: parseCssColor(style.getPropertyValue('--gg-primary').trim() || '#2b7a58')
            };
        }
        const { fill, ink, border } = shared.edgeLabelPalette;
        for (const [key, label] of wanted)
        {
            const signature = [label.text, label.position, label.midpoint.x, label.midpoint.y, fill.color, ink.color, border.color].join('|');
            const prior = st.edgeLabelViews.get(key);
            if (prior?.signature === signature) continue;
            prior?.container.destroy({ children: true });
            const container = new PIXI.Container();
            const width = Math.max(72, Math.min(260, label.text.length * 7 + 20));
            const plate = new PIXI.Graphics().roundRect(-width / 2, -13, width, 24, 4)
                .fill({ color: fill.color, alpha: .94 }).stroke({ color: border.color, alpha: .35, width: 1 });
            const labelFamily = boardFontFamily(label.text, 600);
            const labelBitmap = Boolean(labelFamily || typeof PIXI.Text !== 'function');
            const LabelTextType = labelBitmap ? PIXI.BitmapText : PIXI.Text;
            const text = new LabelTextType({
                text: label.text,
                style: {
                    fontFamily: labelBitmap ? (labelFamily || FONT_NAME) : 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
                    fontSize: 12,
                    fontWeight: '800',
                    fill: ink.color
                },
                roundPixels: !labelBitmap,
                ...(labelBitmap ? {} : {
                    autoGenerateMipmaps: true,
                    resolution: Math.min(4, Math.max(3, Math.ceil((global.devicePixelRatio || 1) * 3)))
                })
            });
            text.anchor.set(.5);
            container.position.set(label.midpoint.x, label.midpoint.y - 18);
            container.addChild(plate, text);
            placeLines(shared, container, label.position, Number.MAX_SAFE_INTEGER, .96);
            st.edgeLabelViews.set(key, { container, signature });
        }
    }

    function clearRaisedOutlines(shared)
    {
        for (const graphics of shared.raisedOutlines.values()) graphics.destroy();
        shared.raisedOutlines.clear();
    }

    // Outlines sit under the lines, so a selected line keeps its own colour. They read
    // every line rather than the visible runs, which leave out the line being worked on.
    function syncEdgeOutlineLayer(st, scene, camera, selectedEdges, selectionColor, largeSelection)
    {
        // A large selection is shown by its one frame, so its lines get no outlines.
        if (largeSelection) selectedEdges = new Set();
        const hovered = scene.hoverEdge || '';
        const key = [selectionColor, [...selectedEdges].join(','), hovered, Math.round(camera.k * 100)].join('|');
        const gesture = scene.edgeTranslation && st.shared.edgeGesture?.id === scene.edgeTranslation
            ? st.shared.edgeGesture : null;
        if (gesture?.outlineMoving) gesture.outlineMoving.position.set(gesture.id.dx, gesture.id.dy);
        if (st.edgeOutlineKey === key && st.edgeOutlineRef === scene.connectionEntries) return;
        st.edgeOutlineKey = key;
        st.edgeOutlineRef = scene.connectionEntries;
        const g = st.shared.edgeOutlineLayer;
        g.clear();
        clearRaisedOutlines(st.shared);
        const { color, alpha } = parseCssColor(selectionColor);
        if (!alpha || (!selectedEdges.size && !hovered))
        {
            if (gesture?.outlineMoving) gesture.outlineMoving.visible = false;
            return;
        }
        const hoveredIds = new Set(hovered ? [hovered] : []);
        for (const entry of hovered && scene.connectionEntries || [])
            if (entry.key === hovered) entry.busIds?.forEach(id => hoveredIds.add(id));
        const margin = 6 / Math.max(0.03, camera.k);
        const outlineAt = position =>
        {
            if (position < 0) return g;
            let graphics = st.shared.raisedOutlines.get(position);
            if (!graphics)
            {
                st.shared.raisedOutlines.set(position, graphics = new st.shared.PIXI.Graphics());
                placeLines(st.shared, graphics, position, 0, .45);
            }
            return graphics;
        };
        const moving = [];
        for (const entry of scene.connectionEntries || [])
        {
            const active = entry.busIds
                ? entry.busIds.every(id => selectedEdges.has(id))
                : selectedEdges.has(entry.key);
            if (!entry.stroke || !active && !hoveredIds.has(entry.key)) continue;
            const position = geneoLinePosition(scene.raisedLines, entry);
            // During a drag, outlines of lines that only shift are drawn once and moved too.
            if (gesture && active && position < 0 && gesture.kinds.get(entry.key) === 'moving')
            {
                moving.push(entry.key);
                continue;
            }
            drawStrokeOnGraphics(outlineAt(position), { path: entry.stroke.path, width: entry.stroke.width + margin },
                { color, alpha: active ? 1 : .5 });
        }
        if (!gesture) return;
        const outlineKey = [color, margin, moving.join('\n')].join('|');
        if (gesture.outlineKey !== outlineKey)
        {
            gesture.outlineMoving?.destroy();
            gesture.outlineMoving = new st.shared.PIXI.Graphics();
            for (const entryKey of moving)
            {
                const stroke = gesture.id.base.get(entryKey);
                drawStrokeOnGraphics(gesture.outlineMoving, { path: stroke.path, width: stroke.width + margin }, { color, alpha: 1 });
            }
            const world = st.shared.world;
            world.addChildAt(gesture.outlineMoving, world.getChildIndex(st.shared.edgeOutlineLayer) + 1);
            gesture.outlineKey = outlineKey;
        }
        gesture.outlineMoving.visible = true;
        gesture.outlineMoving.position.set(gesture.id.dx, gesture.id.dy);
    }

    function syncSelectionLayer(st, scene, camera, cardRuns, selectedNodes, selectionColor, largeSelection)
    {
        const { shared } = st;
        const drawingFn = getDrawingWorldPointsFn();
        // Cards are painted here, so their sockets are too: on every card for the Connect
        // tool and the stage's show-sockets class, otherwise on the card under the pointer.
        // HTML sockets exist only on cards being worked on, and those cards are skipped here.
        const nativeSockets = new Set([...scene.pinnedCards || []].filter(key => scene.cards?.has(key)));
        const targetsKey = typeof geneoConnectionTargetsKey === 'function' ? geneoConnectionTargetsKey() : null;
        // Zoomed out past the cutoff, only the Connect tool shows sockets (#957).
        const socketsHidden = targetsKey === null && camera.k < GENEO_SOCKET_MIN_ZOOM - 1e-6;
        const allSockets = !socketsHidden && (targetsKey !== null || Boolean(scene.stage?.classList.contains('show-sockets')));
        const hoverSockets = allSockets || socketsHidden ? null : scene.socketHoverCard || null;
        // A painted person card under the pointer gets the selection frame at half
        // strength, as a line under the pointer gets its outline (#956).
        const hoverCard = scene.hoverCard && !selectedNodes.has(scene.hoverCard) && scene.canvasCards?.has(scene.hoverCard)
            ? scene.nodeById?.get(scene.hoverCard) : null;
        if ((allSockets || hoverSockets) && st.socketRunsRef !== cardRuns)
        {
            st.socketRunsRef = cardRuns;
            st.socketRunsRevision = (st.socketRunsRevision || 0) + 1;
        }
        const selKey = [
            selectionColor,
            [...selectedNodes].join(','),
            scene.objectGeometryRevision || 0,
            Math.round(camera.k * 100),
            allSockets || hoverSockets ? st.socketRunsRevision : '',
            targetsKey,
            hoverSockets || '',
            [...nativeSockets].join(','),
            hoverCard?.id || '',
            largeSelection ? Object.values(largeSelection).join(',') : ''
        ].join('|');
        const translation = scene.edgeTranslation;
        const gesture = translation && shared.edgeGesture?.id === translation ? shared.edgeGesture : null;
        // During a drag that moves every selected object, the frames are drawn once and shifted.
        const steadyKey = gesture && !hoverCard && !allSockets && !hoverSockets
            && [...selectedNodes].every(id => translation.nodeIds.has(id))
            ? [selectionColor, [...selectedNodes].join(','), Math.round(camera.k * 100)].join('|') : null;
        if (steadyKey && gesture.selectionKey === steadyKey)
        {
            shared.selectionLayer.position.set(translation.dx - gesture.selectionOffset.dx, translation.dy - gesture.selectionOffset.dy);
            return;
        }
        if (gesture)
        {
            gesture.selectionKey = steadyKey;
            gesture.selectionOffset = { dx: translation.dx, dy: translation.dy };
        }
        shared.selectionLayer.position.set(0, 0);
        if (st.selectionKey === selKey)
        {
            return;
        }
        st.selectionKey = selKey;
        const g = shared.selectionLayer;
        g.clear();
        const sel = parseCssColor(selectionColor);
        if (!sel.alpha)
        {
            return;
        }
        const invScale = 1 / Math.max(0.03, camera.k);

        if (largeSelection)
        {
            const pad = 6 * invScale;
            g.rect(largeSelection.left - pad, largeSelection.top - pad,
                largeSelection.right - largeSelection.left + 2 * pad, largeSelection.bottom - largeSelection.top + 2 * pad);
            g.stroke({ color: sel.color, width: 2 * invScale });
        }
        if (selectedNodes.size && cardRuns.length)
        {
            for (const run of cardRuns)
            {
                for (const { key, node } of run.entries)
                {
                    if (!selectedNodes.has(key))
                    {
                        continue;
                    }
                    const desc = scene.cardPaintCache?.get(key);
                    const { x, y, width, height } = node;
                    if (node.type === 'drawing')
                    {
                        const pts = desc?.drawingPoints || (drawingFn ? drawingFn(node) : []);
                        if (!pts.length)
                        {
                            continue;
                        }
                        g.moveTo(pts[0].x, pts[0].y);
                        for (let i = 1; i < pts.length - 1; i++)
                        {
                            g.quadraticCurveTo(
                                pts[i].x,
                                pts[i].y,
                                (pts[i].x + pts[i + 1].x) / 2,
                                (pts[i].y + pts[i + 1].y) / 2
                            );
                        }
                        if (pts.length > 1)
                        {
                            const tail = pts.at(-1);
                            g.lineTo(tail.x, tail.y);
                        }
                        g.stroke({ color: sel.color, width: (desc?.strokeWidth || 1) + 4 * invScale });
                        continue;
                    }
                    // Every object gets the same box frame; a shape's outline is its own border.
                    g.roundRect(x, y, width, height, node.type === 'shape' ? 0 : desc?.radius || 0);
                    g.stroke({ color: sel.color, width: 2 * invScale });
                }
            }
        }
        if (hoverCard)
        {
            g.roundRect(hoverCard.x, hoverCard.y, hoverCard.width, hoverCard.height, scene.cardPaintCache?.get(hoverCard.id)?.radius || 0);
            g.stroke({ color: sel.color, alpha: .5, width: 2 * invScale });
        }
        if (allSockets || hoverSockets)
            drawSockets(g, scene, cardRuns, hoverSockets, targetsKey !== null, nativeSockets, geneoSocketScale(camera.k));
    }

    // Draws the 14px .geneo-port in canvas units times its zoom scale, so painted sockets
    // match the sockets of a selected card: a panel-colored dot with a 2px green ring and a
    // 1px panel halo. Only one card's sockets are drawn when onlyNode is given. While a
    // connection is drawn, only the points it can end on show: filled green for a family
    // connection, a gray ring for a visual line. Cards in skip draw their own socket buttons.
    function drawSockets(g, scene, cardRuns, onlyNode, connecting, skip, scale)
    {
        const style = getComputedStyle(scene.stage);
        const ring = parseCssColor(style.getPropertyValue('--gg-accent-heritage-green-outline').trim() || '#2b7a58');
        const fill = parseCssColor(style.getPropertyValue('--gg-panel').trim() || '#ffffff');
        const quiet = parseCssColor(style.getPropertyValue('--gg-text-secondary').trim() || '#515e63');
        const looks = { open: [fill, ring], visual: [fill, quiet], family: [ring, fill] };
        const points = { open: [], visual: [], family: [] };
        for (const run of cardRuns)
        {
            for (const { key, node } of run.entries)
            {
                if (node.type === 'drawing' || onlyNode && key !== onlyNode || skip.has(key)) continue;
                for (const port of ['top', 'right', 'bottom', 'left'])
                {
                    const { x, y } = geneoCanvasPointForNode(node, port);
                    points[connecting ? geneoConnectionTargetKind({ nodeId: node.id, port }) : 'open']?.push([x, y]);
                }
            }
        }
        for (const [kind, [inside, outline]] of Object.entries(looks))
        {
            if (!points[kind].length) continue;
            for (const [cx, cy] of points[kind]) g.circle(cx, cy, 8 * scale);
            g.fill({ color: fill.color, alpha: fill.alpha });
            for (const [cx, cy] of points[kind]) g.circle(cx, cy, 6 * scale);
            g.fill({ color: inside.color, alpha: inside.alpha });
            g.stroke({ color: outline.color, alpha: outline.alpha, width: 2 * scale });
        }
    }

    function resolveSelectionColor(shared, scene)
    {
        const themeKey = getThemeKey();
        if (shared.selectionThemeKey !== themeKey || !shared.selectionColor)
        {
            const changed = shared.selectionThemeKey !== null && shared.selectionThemeKey !== themeKey;
            shared.selectionColor = getComputedStyle(scene.stage).getPropertyValue('--gg-primary').trim() || '#2b7a58';
            shared.selectionThemeKey = themeKey;
            if (changed)
            {
                shared.imagePlaceholderPalette = null;
                markAllDirty(scene);
            }
        }
        return shared.selectionColor;
    }

    function setCanvasStyle(canvas, cache, prop, value)
    {
        if (cache[prop] !== value)
        {
            canvas.style[prop] = value;
            cache[prop] = value;
        }
    }

    function observeCanvasPixels(shared, canvas)
    {
        if (shared.pixelObserver || typeof ResizeObserver !== 'function') return;
        shared.pixelObserver = new ResizeObserver(entries =>
        {
            const entry = entries[entries.length - 1];
            const size = entry?.devicePixelContentBoxSize?.[0];
            if (!size) return;
            const next = {
                width: size.inlineSize,
                height: size.blockSize,
                cssWidth: Math.round(entry.contentBoxSize[0].inlineSize),
                cssHeight: Math.round(entry.contentBoxSize[0].blockSize),
                dpr: rendererResolution()
            };
            const last = shared.devicePixels;
            shared.devicePixels = next;
            if (!last || last.width !== next.width || last.height !== next.height || last.dpr !== next.dpr)
                shared.activeScene?.frame?.request?.();
        });
        try
        {
            shared.pixelObserver.observe(canvas, { box: 'device-pixel-content-box' });
        }
        catch (_error)
        {
            // Browsers without device-pixel boxes keep the rounded size.
        }
    }

    function positionCanvas(st, scene, camera, viewport = null)
    {
        const { shared } = st;
        const canvas = shared.app.canvas;

        // Prefer a pre-read viewport snapshot so post-mutation style positioning
        // never triggers a synchronous layout flush.
        const clientWidth = viewport?.clientWidth ?? scene.wrap.clientWidth;
        const clientHeight = viewport?.clientHeight ?? scene.wrap.clientHeight;
        const bounds = getRuntime()?.bounds || { left: 0, top: 0 };
        const dpr = rendererResolution();
        const selectionColor = resolveSelectionColor(shared, scene);

        const host = scene.stage?.parentNode && scene.stage.parentNode !== scene.wrap
            ? scene.stage.parentNode
            : scene.stage;
        const unscaledHost = host !== scene.stage;
        const cleanPx = value =>
        {
            const rounded = Math.abs(value) < 0.0005 ? 0 : Number(value.toFixed(4));
            return `${rounded}px`;
        };

        const nextLeft = unscaledHost
            ? cleanPx(viewport?.scrollLeft ?? scene.wrap.scrollLeft)
            : cleanPx(-camera.x / camera.k - bounds.left);
        const nextTop = unscaledHost
            ? cleanPx(viewport?.scrollTop ?? scene.wrap.scrollTop)
            : cleanPx(-camera.y / camera.k - bounds.top);
        const nextWidth = `${clientWidth}px`;
        const nextHeight = `${clientHeight}px`;
        const nextTransform = unscaledHost ? 'none' : `scale(${1 / camera.k})`;
        const nextZIndex = unscaledHost ? '1' : (st.pendingCardRuns?.length ? '16' : '15');

        // The browser snaps the canvas box to whole screen pixels. Drawing exactly that
        // many pixels stops it from rescaling the picture, which blurs text at 125%.
        const snapped = shared.devicePixels;
        const exact = snapped && snapped.cssWidth === clientWidth && snapped.cssHeight === clientHeight
            && snapped.dpr === dpr;
        const pixelWidth = exact ? snapped.width : Math.round(clientWidth * dpr);
        const pixelHeight = exact ? snapped.height : Math.round(clientHeight * dpr);
        observeCanvasPixels(shared, canvas);
        if (shared.lastWidth !== pixelWidth || shared.lastHeight !== pixelHeight || shared.lastDpr !== dpr)
        {
            shared.app.renderer.resolution = dpr;
            shared.app.renderer.resize(Math.max(1, pixelWidth) / dpr, Math.max(1, pixelHeight) / dpr);
            if (shared.lastDpr !== dpr) syncBoardFontEdge(shared);
            shared.lastWidth = pixelWidth;
            shared.lastHeight = pixelHeight;
            shared.lastDpr = dpr;
            // renderer.resize() may update canvas inline width/height when style dimensions exist.
            shared.styleCache.width = '';
            shared.styleCache.height = '';
        }
        if (canvas.parentNode !== host)
        {
            shared.styleCache.position = '';
            shared.styleCache.pointerEvents = '';
            shared.styleCache.left = '';
            shared.styleCache.top = '';
            shared.styleCache.width = '';
            shared.styleCache.height = '';
            shared.styleCache.transformOrigin = '';
            shared.styleCache.transform = '';
            shared.styleCache.zIndex = '';
            host.insertBefore(canvas, unscaledHost ? scene.stage : host.firstChild);
        }
        setCanvasStyle(canvas, shared.styleCache, 'position', 'absolute');
        setCanvasStyle(canvas, shared.styleCache, 'pointerEvents', 'none');
        setCanvasStyle(canvas, shared.styleCache, 'left', nextLeft);
        setCanvasStyle(canvas, shared.styleCache, 'top', nextTop);
        setCanvasStyle(canvas, shared.styleCache, 'width', nextWidth);
        setCanvasStyle(canvas, shared.styleCache, 'height', nextHeight);
        setCanvasStyle(canvas, shared.styleCache, 'transformOrigin', '0 0');
        setCanvasStyle(canvas, shared.styleCache, 'transform', nextTransform);
        setCanvasStyle(canvas, shared.styleCache, 'zIndex', nextZIndex);

        return selectionColor;
    }

    function clearPreservedBoardMedia(shared)
    {
        const preserved = shared?.preservedBoardMedia;
        if (!preserved)
        {
            return;
        }
        shared.preservedBoardMedia = null;
        for (const entry of preserved.portraits?.values() || [])
        {
            entry.portrait.clear();
            entry.portrait.layer.destroy({ children: true });
        }
    }

    function clearSceneResources(st)
    {
        if (!st)
        {
            return;
        }
        const { shared } = st;
        if (st.preservedPortraits)
        {
            for (const entry of st.preservedPortraits.values())
            {
                entry.portrait.clear();
                entry.portrait.layer.destroy({ children: true });
            }
            st.preservedPortraits = null;
        }
        for (const view of st.cardViews.values())
        {
            releaseCardView(shared, view);
        }
        st.cardViews.clear();
        clearRichTextViews(st);
        for (const label of st.edgeLabelViews.values())
            label.container.destroy({ children: true });
        st.edgeLabelViews.clear();
        for (const view of st.panelViews.values())
        {
            releaseCardView(shared, view);
        }
        st.panelViews.clear();
        st.activePanelKeys.clear();
        st.dirtyViewCount = 0;
        st.cardRunsRef = null;
        st.cardHighlight = null;
        st.cardSelectedKey = null;
        st.panelEntriesRef = null;
        st.panelHighlight = null;
        st.pendingPanelEntries = null;
        st.edgeConnectionRef = null;
        st.edgeOutlineKey = null;
        st.edgeOutlineRef = null;
        st.selectionKey = null;
        endEdgeGesture(shared);
        shared.edgeOutlineLayer?.clear();
        clearRaisedOutlines(shared);
        shared.selectionLayer?.clear();
    }

    function ensureReady(scene)
    {
        if (!scene || !isEnabled())
        {
            return false;
        }
        if (!sharedState)
        {
            sharedState = createSharedState(global.PIXI);
        }
        if (!sharedState)
        {
            return false;
        }
        if (sharedState.activeScene && sharedState.activeScene !== scene)
        {
            dispose(sharedState.activeScene);
        }
        sharedState.activeScene = scene;
        if (!scene._pixi)
        {
            scene._pixi = createSceneState(scene, sharedState);
            const boardId = scene.board?.id ?? scene.diagram?.id ?? null;
            if (sharedState.preservedBoardMedia)
            {
                if (boardId !== null && sharedState.preservedBoardMedia.boardId === boardId)
                {
                    scene._pixi.preservedPortraits = sharedState.preservedBoardMedia.portraits;
                    scene._pixi.richTextViews = sharedState.preservedBoardMedia.richTextViews;
                    sharedState.preservedBoardMedia = null;
                }
                else
                {
                    clearPreservedBoardMedia(sharedState);
                }
            }
        }
        if (sharedState.failed)
        {
            return false;
        }
        if (sharedState.ready)
        {
            return !sharedState.contextLost;
        }
        if (sharedState.initializing)
        {
            return false;
        }

        const owner = sharedState;
        owner.initializing = true;
        owner.destroyed = false;
        const fontPromise = preloadBoardFontAssets();
        const fontGate = !fontPromise ? Promise.resolve(null)
            : typeof setTimeout === 'function'
                ? new Promise(resolve =>
                {
                    let done = false;
                    const finish = () => { if (!done) { done = true; resolve(null); } };
                    const timer = setTimeout(finish, 250);
                    fontPromise.then(() => { if (typeof clearTimeout === 'function') clearTimeout(timer); finish(); },
                        () => { if (typeof clearTimeout === 'function') clearTimeout(timer); finish(); });
                })
                : fontPromise.catch(() => null);
        const app = new owner.PIXI.Application();
        Promise.all([
            app.init({
                width: Math.max(320, scene.wrap?.clientWidth || 800),
                height: Math.max(200, scene.wrap?.clientHeight || 600),
                resolution: rendererResolution(),
                autoDensity: false,
                antialias: true,
                backgroundAlpha: 0,
                preference: ['webgl'],
                preferWebGLVersion: 2,
                autoStart: false,
                sharedTicker: false,
                preserveDrawingBuffer: false
            }),
            fontGate
        ]).then(() =>
        {
            if (sharedState !== owner || owner.destroyed)
            {
                try
                {
                    app.destroy(true, { children: true, texture: true, context: true });
                }
                catch (_error)
                {
                    // Ignore teardown errors during shutdown.
                }
                return;
            }
            const renderer = app.renderer;
            const nonWebGL = Boolean((renderer?.name && renderer.name !== 'webgl')
                || (typeof renderer?.type === 'number' && renderer.type !== 1));
            const nonWebGL2 = Boolean(renderer?.context
                && typeof renderer.context.webGLVersion === 'number'
                && renderer.context.webGLVersion !== 2);
            if (nonWebGL || nonWebGL2)
            {
                try
                {
                    app.destroy(true, { children: true, texture: true, context: true });
                }
                catch (_error)
                {
                    // Ignore teardown errors during rejected backend cleanup.
                }
                owner.failed = true;
                owner.error = nonWebGL ? 'WebGL2 renderer required' : 'WebGL2 context required';
                owner.initializing = false;
                const liveScene = getRuntime()?.sceneVisibility;
                if (liveScene)
                {
                    liveScene.lastPublishedSig = null;
                    liveScene.lastCardsPlanKey = null;
                    liveScene.lastEdgesPlanKey = null;
                    liveScene.frame?.request?.();
                }
                if (scene !== liveScene)
                {
                    scene.lastPublishedSig = null;
                    scene.lastCardsPlanKey = null;
                    scene.lastEdgesPlanKey = null;
                    scene.frame?.request?.();
                }
                return;
            }
            owner.app = app;
            owner.world = new owner.PIXI.Container({ isRenderGroup: false });
            owner.worldRenderGroup = false;
            owner.panelsLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.edgeOutlineLayer = new owner.PIXI.Graphics();
            owner.edgesLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.cardsLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.selectionLayer = new owner.PIXI.Graphics();
            owner.world.addChild(
                owner.panelsLayer,
                owner.edgeOutlineLayer,
                owner.edgesLayer,
                owner.cardsLayer,
                owner.selectionLayer
            );
            app.stage.addChild(owner.world);
            app.canvas.className = 'geneo-pixi-canvas';
            app.canvas.setAttribute('aria-hidden', 'true');
            app.canvas.addEventListener('webglcontextlost', event =>
            {
                event.preventDefault();
                if (sharedState !== owner || owner.destroyed)
                {
                    return;
                }
                owner.contextLost = true;
                clearPreservedBoardMedia(owner);
                const current = owner.activeScene?._pixi;
                if (current) clearRichTextViews(current);
                if (owner.activeScene)
                {
                    owner.activeScene.lastPublishedSig = null;
                    owner.activeScene._pixi?.activePanelKeys?.clear();
                }
                getRuntime()?.sceneVisibility?.frame?.request();
            });
            app.canvas.addEventListener('webglcontextrestored', () =>
            {
                if (sharedState !== owner || owner.destroyed)
                {
                    return;
                }
                owner.contextLost = false;
                owner.edgeBoardId = null;
                if (owner.activeScene)
                {
                    owner.activeScene.lastPublishedSig = null;
                    owner.activeScene.lastCardsPlanKey = null;
                    owner.activeScene.imageMediaState?.clear();
                    owner.activeScene.cardPaintCache?.clear();
                }
                const activeSt = owner.activeScene?._pixi;
                if (activeSt)
                {
                    activeSt.edgeOutlineKey = null;
                    activeSt.selectionKey = null;
                    activeSt.edgeConnectionRef = null;
                    activeSt.cardRunsRef = null;
                    activeSt.panelEntriesRef = null;
                }
                getRuntime()?.sceneVisibility?.frame?.request();
            });
            loadBoardFonts(owner);
            owner.ready = true;
            owner.initializing = false;
            const liveScene = getRuntime()?.sceneVisibility;
            liveScene?.frame?.request();
            if (scene !== liveScene)
            {
                scene.frame?.request();
            }
        }).catch(err =>
        {
            if (app.renderer)
            {
                try
                {
                    app.destroy(true, { children: true, texture: true, context: true });
                }
                catch (_error)
                {
                    // Ignore teardown errors on failed initialization.
                }
            }
            if (sharedState !== owner || owner.destroyed)
            {
                return;
            }
            owner.failed = true;
            owner.error = String(err?.message || err);
            owner.initializing = false;
            const liveScene = getRuntime()?.sceneVisibility;
            if (liveScene)
            {
                liveScene.lastPublishedSig = null;
                liveScene.lastCardsPlanKey = null;
                liveScene.lastEdgesPlanKey = null;
                liveScene.frame?.request?.();
            }
            if (scene !== liveScene)
            {
                scene.lastPublishedSig = null;
                scene.lastCardsPlanKey = null;
                scene.lastEdgesPlanKey = null;
                scene.frame?.request?.();
            }
        });
        return false;
    }

    function beginScenePass(scene)
    {
        if (!ensureReady(scene))
        {
            return false;
        }
        const st = scene._pixi;
        st.inScenePass = true;
        st.pendingCamera = null;
        return true;
    }

    function presentCards(scene, camera, runs)
    {
        if (!ensureReady(scene))
        {
            return false;
        }
        const st = scene._pixi;
        st.pendingCardRuns = runs || [];
        st.pendingCamera = camera || st.pendingCamera;
        if (!st.inScenePass)
        {
            return renderFrame(scene, st.pendingCamera);
        }
        return true;
    }

    function presentEdges(scene, camera, runs)
    {
        if (!ensureReady(scene))
        {
            return false;
        }
        const st = scene._pixi;
        st.pendingEdgeRuns = runs || [];
        st.pendingCamera = camera || st.pendingCamera;
        if (!st.inScenePass)
        {
            return renderFrame(scene, st.pendingCamera);
        }
        return true;
    }

    function presentPanels(scene, camera, panelEntries)
    {
        if (!ensureReady(scene))
        {
            return false;
        }
        const st = scene._pixi;
        st.pendingPanelEntries = panelEntries || [];
        st.pendingCamera = camera || st.pendingCamera;
        if (!st.inScenePass)
        {
            return renderFrame(scene, st.pendingCamera);
        }
        return true;
    }

    function endScenePass(scene, camera, viewport = null)
    {
        const st = scene?._pixi;
        if (!st)
        {
            return false;
        }
        st.inScenePass = false;
        return renderFrame(scene, camera || st.pendingCamera, viewport);
    }

    function renderFrame(scene, camera, viewport = null)
    {
        const st = scene?._pixi;
        const shared = st?.shared;
        if (!shared?.ready || shared.contextLost || !camera)
        {
            if (st) st.activePanelKeys.clear();
            if (scene) scene._pixiCameraOnlyFast = false;
            return false;
        }
        const cardRuns = st.pendingCardRuns || [];
        const edgeRuns = st.pendingEdgeRuns || [];
        const panelEntries = st.pendingPanelEntries || [];
        const hasContent = cardRuns.length > 0 || edgeRuns.length > 0;
        const hidden = !hasContent;
        if (shared.styleCache.hidden !== hidden)
        {
            shared.app.canvas.hidden = hidden;
            shared.styleCache.hidden = hidden;
        }
        if (!hasContent)
        {
            if (shared.panelsLayer) shared.panelsLayer.visible = false;
            shared.cardsLayer.visible = false;
            shared.edgesLayer.visible = false;
            st.activePanelKeys.clear();
            shared.edgeOutlineLayer.clear();
            clearRaisedOutlines(shared);
            st.edgeOutlineKey = null;
            shared.selectionLayer.clear();
            st.selectionKey = null;
            st.cardRunsRef = null;
            st.panelEntriesRef = null;
            scene._pixiCameraOnlyFast = false;
            return true;
        }

        const trace = activePerfTrace();
        const perf = trace ? (typeof appPerf !== 'undefined' ? appPerf : global.appPerf) : null;
        const measureStage = (stage, fn) => (perf ? perf.geneoMeasure(stage, fn) : fn());

        const selectionColor = measureStage('pixiPosition', () => positionCanvas(st, scene, camera, viewport));
        const selectedNodes = getSelectedNodeIds();
        const selectedEdges = getSelectedConnectionIds();
        const highlight = getRuntime()?.objectHighlight || 'none';
        const cameraFast = Boolean(scene._pixiCameraOnlyFast) && !hasDirtyInRuns(st, cardRuns, panelEntries);
        scene._pixiCameraOnlyFast = false;

        if (shared.panelsLayer)
        {
            shared.panelsLayer.visible = panelEntries.length > 0
                || cardRuns.some(run => run.entries.some(entry => entry.node.type === 'panel'));
            if (panelEntries.length)
            {
                if (!cameraFast || st.panelEntriesRef !== panelEntries || st.panelHighlight !== highlight)
                {
                    measureStage('pixiPanels', () => syncPanelsLayer(st, scene, panelEntries, highlight));
                    st.panelEntriesRef = panelEntries;
                    st.panelHighlight = highlight;
                }
            }
            else
            {
                for (const view of st.panelViews.values()) view.container.visible = false;
                st.activePanelKeys.clear();
                st.panelEntriesRef = null;
            }
        }
        // Raised lines are among the cards, so the layer also shows for lines alone.
        shared.cardsLayer.visible = cardRuns.length > 0 || Boolean(scene.raisedLines?.size && edgeRuns.length);
        if (cardRuns.length)
        {
            const selNodesKey = highlight === 'none' ? '' : [...selectedNodes].join(',');
            if (!cameraFast || st.cardRunsRef !== cardRuns || st.cardHighlight !== highlight || st.cardSelectedKey !== selNodesKey)
            {
                measureStage('pixiCards', () => syncCardsLayer(st, scene, cardRuns, selectedNodes, highlight, trace));
                st.cardRunsRef = cardRuns;
                st.cardHighlight = highlight;
                st.cardSelectedKey = selNodesKey;
            }
        }
        else
        {
            for (const view of st.cardViews.values()) view.container.visible = false;
            st.cardRunsRef = null;
        }
        shared.edgesLayer.visible = edgeRuns.length > 0;
        syncEdgeLabels(st, edgeRuns, Boolean(scene.hideLabels));
        if (trace)
        {
            let bytes = 0;
            for (const texture of shared.portraitTextures?.values() || []) bytes += texture.bytes;
            perf.count(trace, 'pixiOwnedMediaBytes', bytes);
            perf.count(trace, 'pixiWorldRenderGroup', shared.worldRenderGroup ? 1 : 0);
            perf.count(trace, 'pixiMsdfReady', shared.boardFonts?.size || 0);
        }
        // Also without lines: raised ones left from before are among the cards and would still show.
        measureStage('pixiEdges', () => syncEdgesLayer(st, scene, edgeRuns, selectedEdges, selectionColor, camera));
        // During a group drag the box is worked out once and moved with the drag.
        const translation = scene.edgeTranslation;
        const dragGesture = translation && shared.edgeGesture?.id === translation ? shared.edgeGesture : null;
        let largeSelection;
        if (dragGesture)
        {
            if (!dragGesture.largeSelection)
                dragGesture.largeSelection = { box: largeSelectionBox(scene, selectedNodes, selectedEdges), dx: translation.dx, dy: translation.dy };
            const { box, dx, dy } = dragGesture.largeSelection;
            const shiftX = translation.dx - dx;
            const shiftY = translation.dy - dy;
            largeSelection = box && { left: box.left + shiftX, top: box.top + shiftY, right: box.right + shiftX, bottom: box.bottom + shiftY };
        }
        else largeSelection = largeSelectionBox(scene, selectedNodes, selectedEdges);
        measureStage('pixiSelection', () => syncSelectionLayer(st, scene, camera, cardRuns, selectedNodes, selectionColor, largeSelection));
        measureStage('pixiSelection', () => syncEdgeOutlineLayer(st, scene, camera, selectedEdges, selectionColor, largeSelection));

        shared.world.position.set(camera.x, camera.y);
        shared.world.scale.set(camera.k);
        try
        {
            measureStage('pixiRender', () => shared.app.render());
        }
        catch (err)
        {
            shared.failed = true;
            shared.ready = false;
            shared.error = String(err?.message || err);
            clearPreservedBoardMedia(shared);
            if (shared.app?.canvas && shared.styleCache.hidden !== true)
            {
                shared.app.canvas.hidden = true;
                shared.styleCache.hidden = true;
            }
            scene.lastPublishedSig = null;
            scene.lastCardsPlanKey = null;
            scene.lastEdgesPlanKey = null;
            scene.frame?.request?.();
            return false;
        }
        shared.renders++;
        return true;
    }

    function markNodesDirty(sceneOrIds, maybeNodes, options = null)
    {
        let st;
        let items;
        let opts = options;
        if (Array.isArray(sceneOrIds) || sceneOrIds instanceof Set)
        {
            st = sharedState?.activeScene?._pixi;
            items = sceneOrIds;
            if (!opts && maybeNodes && typeof maybeNodes === 'object' && !Array.isArray(maybeNodes))
            {
                opts = maybeNodes;
            }
        }
        else
        {
            st = sceneOrIds?._pixi || sharedState?.activeScene?._pixi;
            items = maybeNodes;
        }
        if (!st || !items)
        {
            return;
        }
        const invalidateMedia = Boolean(opts?.invalidateMedia);
        let invalidatesVisible = false;
        for (const item of items)
        {
            const key = typeof item === 'string' ? item : item?.id;
            if (!key)
            {
                continue;
            }
            if (invalidateMedia)
            {
                st.scene.imageMediaState?.delete(key);
                st.scene.cardPaintCache?.delete(key);
            }
            const view = st.cardViews.get(key);
            if (view)
            {
                if (!view.dirty)
                {
                    view.dirty = true;
                    st.dirtyViewCount = (st.dirtyViewCount || 0) + 1;
                }
                if (view.container.visible)
                {
                    invalidatesVisible = true;
                }
            }
            const panelView = st.panelViews.get(key);
            if (panelView)
            {
                if (!panelView.dirty)
                {
                    panelView.dirty = true;
                    st.dirtyViewCount = (st.dirtyViewCount || 0) + 1;
                }
                if (panelView.container.visible)
                {
                    invalidatesVisible = true;
                }
            }
            if (!view && !panelView)
            {
                invalidatesVisible = true;
            }
        }
        if (invalidatesVisible)
        {
            if (st.scene)
            {
                st.scene.lastPublishedSig = null;
                st.scene.lastCardsPlanKey = null;
            }
            st.cardRunsRef = null;
            st.panelEntriesRef = null;
        }
    }

    function markAllDirty(scene = sharedState?.activeScene)
    {
        const st = scene?._pixi || sharedState?.activeScene?._pixi;
        if (!st)
        {
            return;
        }
        let invalidatesVisible = st.cardViews.size === 0 && st.panelViews.size === 0;
        for (const view of st.cardViews.values())
        {
            if (!view.dirty)
            {
                view.dirty = true;
                st.dirtyViewCount = (st.dirtyViewCount || 0) + 1;
            }
            if (view.container.visible)
            {
                invalidatesVisible = true;
            }
        }
        for (const panelView of st.panelViews.values())
        {
            if (!panelView.dirty)
            {
                panelView.dirty = true;
                st.dirtyViewCount = (st.dirtyViewCount || 0) + 1;
            }
            if (panelView.container.visible)
            {
                invalidatesVisible = true;
            }
        }
        if (invalidatesVisible)
        {
            if (st.scene)
            {
                st.scene.lastPublishedSig = null;
                st.scene.lastCardsPlanKey = null;
            }
            st.cardRunsRef = null;
            st.panelEntriesRef = null;
        }
    }

    function hasDirtyViews(scene)
    {
        return Boolean(scene?._pixi?.dirtyViewCount > 0);
    }

    function hasDirtyVisibleViews(scene, entries = null)
    {
        const st = scene?._pixi;
        if (!st?.dirtyViewCount)
        {
            return false;
        }
        if (Array.isArray(entries))
        {
            for (const entry of entries)
            {
                const key = typeof entry === 'string' ? entry : (entry?.key || entry?.id);
                if (!key)
                {
                    continue;
                }
                if (st.cardViews.get(key)?.dirty || st.panelViews.get(key)?.dirty)
                {
                    return true;
                }
            }
            return false;
        }
        for (const view of st.cardViews.values())
        {
            if (view.dirty && view.container.visible)
            {
                return true;
            }
        }
        for (const panelView of st.panelViews.values())
        {
            if (panelView.dirty && panelView.container.visible)
            {
                return true;
            }
        }
        return false;
    }

    function hasDirtyInRuns(st, cardRuns, panelEntries)
    {
        if (!st?.dirtyViewCount)
        {
            return false;
        }
        for (const entry of panelEntries || [])
        {
            if (entry?.key && st.panelViews.get(entry.key)?.dirty)
            {
                return true;
            }
        }
        for (const run of cardRuns || [])
        {
            for (const entry of run?.entries || [])
            {
                if (entry?.key && st.cardViews.get(entry.key)?.dirty)
                {
                    return true;
                }
            }
        }
        return false;
    }

    function getActivePanelKeys(scene)
    {
        const st = scene?._pixi;
        const shared = st?.shared;
        if (!st || !shared?.ready || shared.contextLost || shared.styleCache?.hidden)
        {
            return null;
        }
        return st.activePanelKeys || null;
    }

    function ensureHitContext(sceneOrSt)
    {
        const shared = sceneOrSt?._pixi?.shared || sceneOrSt?.shared || sharedState;
        if (!shared)
        {
            return null;
        }
        if (!shared.hitContext && typeof document !== 'undefined')
        {
            shared.hitCanvas = document.createElement('canvas');
            shared.hitCanvas.width = 1;
            shared.hitCanvas.height = 1;
            shared.hitContext = shared.hitCanvas.getContext('2d');
        }
        return shared.hitContext;
    }

    function dispose(scene, options = null)
    {
        const st = scene?._pixi;
        if (!st)
        {
            return;
        }
        const { shared } = st;
        const preserveMedia = Boolean(options?.preserveMedia && !shared.contextLost && !shared.failed && !shared.destroyed);
        scene._pixi = null;
        if (preserveMedia)
        {
            clearPreservedBoardMedia(shared);
            const portraits = new Map();
            for (const [key, view] of st.cardViews)
            {
                if (view.portrait?.hasReadyTexture?.())
                {
                    view.container.removeChild?.(view.portrait.layer);
                    portraits.set(key, {
                        type: view.node?.type,
                        portrait: view.portrait,
                        layoutKey: view.portrait.layoutKey
                    });
                    releaseCardView(shared, view, st, false, true);
                }
                else
                {
                    releaseCardView(shared, view, st);
                }
            }
            st.cardViews.clear();
            const preservedRichTextViews = new Map();
            for (const [key, view] of st.richTextViews)
                if (view?.items) preservedRichTextViews.set(key, view);
            st.richTextViews.clear();
            shared.preservedBoardMedia = {
                boardId: scene.board?.id ?? scene.diagram?.id ?? null,
                portraits,
                richTextViews: preservedRichTextViews
            };
            clearSceneResources(st);
        }
        else
        {
            clearPreservedBoardMedia(shared);
            clearSceneResources(st);
        }
        if (shared.activeScene === scene)
        {
            shared.activeScene = null;
        }
        if (shared.fontWarmedBoardId === (scene.diagram?.id ?? scene))
        {
            shared.fontWarmedBoardId = null;
        }
        if (!preserveMedia && shared.app?.canvas && shared.styleCache.hidden !== true)
        {
            shared.app.canvas.hidden = true;
            shared.styleCache.hidden = true;
        }
    }

    function destroyAll()
    {
        if (!sharedState)
        {
            return;
        }
        const shared = sharedState;
        shared.destroyed = true;
        shared.pixelObserver?.disconnect();
        shared.pixelObserver = null;
        clearPreservedBoardMedia(shared);
        if (shared.activeScene)
        {
            dispose(shared.activeScene);
        }
        for (const chunk of shared.edgeChunks.values())
        {
            try
            {
                chunk.graphics.parent?.removeChild(chunk.graphics);
                chunk.graphics.destroy();
            }
            catch (_error)
            {
                // Ignore cleanup failure during teardown.
            }
        }
        shared.edgeChunks.clear();
        shared.edgeBoardId = null;
        for (const entry of shared.cardContexts.values())
        {
            try
            {
                entry.ctx.destroy();
            }
            catch (_error)
            {
                // Ignore cleanup failure during teardown.
            }
        }
        shared.cardContexts.clear();
        for (const font of shared.boardFonts?.values() || [])
        {
            shared.PIXI.Cache.remove(font.fontFamily + '-bitmap');
            font.destroy();
        }
        if (shared.fontKey)
        {
            try
            {
                shared.PIXI.BitmapFont.uninstall(FONT_NAME);
            }
            catch (_error)
            {
                // Ignore cleanup failure during teardown.
            }
        }
        if (shared.app)
        {
            try
            {
                shared.app.canvas.remove();
            }
            catch (_error)
            {
                // Ignore cleanup failure during teardown.
            }
            try
            {
                shared.app.destroy(true, { children: true, texture: true, context: true });
            }
            catch (_error)
            {
                // Ignore cleanup failure during teardown.
            }
        }
        sharedState = null;
    }

    function clearRichTextViews(st)
    {
        for (const key of st.richTextViews.keys()) releaseRichTextView(st, key);
    }

    function releaseRichTextView(st, key)
    {
        if (!st.richTextViews.delete(key)) return;
        st.scene.cardPaintCache?.delete(key);
    }

    // The text, list markers, quote bars and highlights of a projected note, in its own coordinates.
    function richTextItems(group)
    {
        const items = [];
        for (const element of group.children)
        {
            const number = name => parseFloat(element.getAttribute(name)) || 0;
            const fill = element.getAttribute('fill');
            if (element.localName === 'rect')
                items.push({ kind: 'rect', x: number('x'), y: number('y'), width: number('width'), height: number('height'), fill });
            else if (element.localName === 'circle')
                items.push({ kind: 'circle', x: number('cx'), y: number('cy'), r: number('r'), fill });
            else if (element.localName === 'text' && element.textContent.trim())
                items.push({
                    kind: 'text', text: element.textContent, x: number('x'), y: number('y'), size: number('font-size') || 15,
                    weight: Number(element.getAttribute('font-weight')) || 400, italic: element.getAttribute('font-style') === 'italic',
                    decoration: element.getAttribute('text-decoration') || '', anchor: element.getAttribute('text-anchor') || 'start', fill
                });
        }
        return items;
    }

    // Formatted notes are drawn with the board fonts (#1078). Each is laid out in Inter, the font
    // of the board atlases, by the projection that PNG, SVG and PDF exports use, so its lines wrap
    // as in an export. The layout does not depend on zoom, so it is made once per note content.
    function prepareRichText(scene, candidates, details, nativeOnly, themeKey, admit = true)
    {
        const st = scene._pixi;
        if (!st) return;
        if (typeof geneoExportTextItems !== 'function' || typeof geneoSvgProjectRichText !== 'function')
        {
            for (const entry of candidates) nativeOnly.delete(entry.key);
            return;
        }
        const wanted = new Set(candidates.map(entry => entry.key));
        st.richTextTick = (st.richTextTick || 0) + 1;
        const offscreen = [];
        for (const [key, view] of st.richTextViews)
        {
            if (wanted.has(key)) view.lastUsed = st.richTextTick;
            else if (!view.pending) offscreen.push([key, view.lastUsed || 0]);
        }
        if (offscreen.length > MAX_OFFSCREEN_RICH_TEXT)
        {
            offscreen.sort((a, b) => a[1] - b[1]);
            for (let i = 0; i < offscreen.length - MAX_OFFSCREEN_RICH_TEXT; i++)
                releaseRichTextView(st, offscreen[i][0]);
        }
        const batch = [];
        for (const { key, node } of candidates)
        {
            if (details.get(key) === 'marker')
            {
                nativeOnly.delete(key);
                continue;
            }
            const paint = scene.cardPaintCache?.get(key) || getCardPaintDescriptorFn()?.(node, null, scene.diagram, true);
            const signature = [node.width, node.height, paint?.fontSize, paint?.textColor,
                themeKey, typeof state === 'undefined' ? '' : state.language].join('|');
            let view = st.richTextViews.get(key);
            // A sticky linked to a note draws the note's content (#756).
            const source = geneoNodeTextSource(node, scene.board);
            const deltaKey = view && view.delta === source.textDelta
                ? (view.deltaKey || '')
                : (source.textDelta ? JSON.stringify(source.textDelta) : '');
            if (view && (view.signature !== signature || view.text !== source.text
                || view.format !== source.textFormat || (view.deltaKey || '') !== deltaKey))
            {
                releaseRichTextView(st, key);
                view = null;
            }
            if (view && view.delta !== source.textDelta) view.delta = source.textDelta;
            if (view?.items || view?.failed) nativeOnly.delete(key);
            if (view || !admit || st.richTextJob || batch.length >= RICH_TEXT_BATCH) continue;
            view = {
                signature, text: source.text, format: source.textFormat, delta: source.textDelta, deltaKey,
                pending: true, lastUsed: st.richTextTick
            };
            st.richTextViews.set(key, view);
            batch.push({ key, node, view });
        }
        if (!batch.length) return;
        const current = entry => scene._pixi === st && st.richTextViews.get(entry.key) === entry.view;
        const trace = activePerfTrace();
        if (trace) (typeof appPerf !== 'undefined' ? appPerf : global.appPerf).count(trace, 'pixiRichTextLayouts', batch.length, true);
        st.richTextJob = geneoExportTextItems(batch.map(entry => entry.node), elements =>
        {
            for (const entry of batch)
            {
                const element = elements.get(entry.node.id);
                const copy = element?.querySelector('.geneo-rich-text-copy:not(.is-plain)');
                if (!copy || !current(entry)) continue;
                const box = element.getBoundingClientRect();
                const origin = { left: box.left, top: box.top };
                const rect = copy.getBoundingClientRect();
                const group = geneoSvgElement('g');
                geneoSvgProjectRichText(group, copy, origin);
                entry.view.items = richTextItems(group);
                entry.view.clip = { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height };
                entry.view.revision = st.richTextTick + ':' + entry.key;
            }
        }).catch(() => null).finally(() =>
        {
            st.richTextJob = null;
            for (const entry of batch)
            {
                if (!current(entry)) continue;
                entry.view.pending = false;
                if (!entry.view.items) entry.view.failed = true;
                scene.cardPaintCache?.delete(entry.key);
            }
            const liveScene = st.shared.activeScene;
            if (liveScene?._pixi?.shared !== st.shared) return;
            liveScene.lastPublishedSig = null;
            liveScene.lastCardsPlanKey = null;
            liveScene.frame.request();
        });
    }

    function getStatus(scene)
    {
        const st = scene?._pixi || sharedState?.activeScene?._pixi;
        return {
            enabled: isEnabled(),
            ready: Boolean(sharedState?.ready),
            initializing: Boolean(sharedState?.initializing),
            contextLost: Boolean(sharedState?.contextLost),
            failed: Boolean(sharedState?.failed),
            error: sharedState?.error || null,
            renders: sharedState?.renders || 0,
            cardViews: st?.cardViews?.size || 0,
            edgeChunks: sharedState?.edgeChunks?.size || 0,
            inScenePass: Boolean(st?.inScenePass),
            worldRenderGroup: Boolean(sharedState?.worldRenderGroup)
        };
    }

    return {
        isEnabled,
        ensureReady,
        beginScenePass,
        presentCards,
        presentEdges,
        presentPanels,
        prepareRichText,
        endScenePass,
        renderFrame,
        markNodesDirty,
        markAllDirty,
        measureBoardText,
        hasDirtyViews,
        hasDirtyVisibleViews,
        getActivePanelKeys,
        ensureHitContext,
        dispose,
        destroyAll,
        getStatus
    };
})(globalThis);
