/* PixiJS WebGL2 board renderer for Geneograph (#543). */
var GeneoPixiRenderer = (function (global)
{
    'use strict';

    const FONT_NAME = 'GeneoPixiBoard';
    const EDGE_CHUNK_SIZE = 128;

    let colorParserCtx = null;
    let sharedState = null;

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
            colorParserCtx = probe.getContext?.('2d') || null;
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

    function drawStrokeOnGraphics(graphics, stroke, colorInfo)
    {
        const cmds = parseSvgPathSegments(stroke.path);
        if (!cmds.length)
        {
            return;
        }
        const dash = stroke.dash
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
        if (stroke.arrows?.length)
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
            selectionLayer: null,
            fontKey: null,
            fontChars: new Set(),
            fontWarmedBoardId: null,
            cardContexts: new Map(),
            edgeChunks: new Map(),
            edgeBoardId: null,
            edgeSignature: null,
            lastWidth: 0,
            lastHeight: 0,
            lastDpr: 0,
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
            richTextViews: new Map(),
            richTextBytes: 0,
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
        const pInfo = descriptor.personInfo;
        let tail = '';
        if (pInfo)
        {
            tail = [
                pInfo.showPhoto ? 1 : 0,
                pInfo.avatarFill || '',
                pInfo.avatarInk || '',
                pInfo.avatarX - node.x,
                pInfo.avatarY - node.y,
                pInfo.avatarSize || 0,
                pInfo.avatarRadius || 0,
                pInfo.initials || '',
                pInfo.nameText || '',
                pInfo.showYears ? pInfo.semanticYears : '',
                pInfo.detailsFontSize || '',
                ...(pInfo.detailLines || []),
                pInfo.nameFont || '',
                pInfo.nameX - node.x,
                pInfo.nameY - node.y,
                pInfo.available || 0,
                pInfo.align || '',
                pInfo.textColor || ''
            ].join('|');
        }
        else if (node.type === 'drawing')
        {
            const pts = descriptor.drawingPoints || [];
            tail = pts.map(pt => `${Math.round((pt.x - node.x) * 10)},${Math.round((pt.y - node.y) * 10)}`).join(';');
        }
        else
        {
            tail = `${descriptor.textColor || ''}|${descriptor.titleLine || ''}|${descriptor.placeName || ''}|${descriptor.fontSize || ''}|${descriptor.imageDetail || ''}|${descriptor.imageOpacity ?? ''}|${descriptor.richText?.texture?.uid ?? ''}|${descriptor.hideContent ? 1 : 0}`;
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
            tail
        ].join('|');
    }

    function buildCardName(node, pInfo, textColor)
    {
        const sizeMatch = String(pInfo.nameFont || '').match(/(\d+(?:\.\d+)?)px/i);
        const fontSize = Math.max(8, sizeMatch ? Number(sizeMatch[1]) : (parseFloat(pInfo.nameFont) || 14));
        const bitmap = usesBoardAtlas(pInfo.nameText) || typeof PIXI.Text !== 'function';
        const TextType = bitmap ? PIXI.BitmapText : PIXI.Text;
        const nameTxt = new TextType({
            text: pInfo.nameText,
            style: { fontFamily: bitmap ? FONT_NAME : 'system-ui, Arial, sans-serif',
                fontSize, fill: textColor.color }
        });
        nameTxt.alpha = textColor.alpha;
        const ax = pInfo.align === 'center' ? 0.5 : pInfo.align === 'right' ? 1 : 0;
        nameTxt.anchor.set(ax, 0.5);
        nameTxt.position.set(pInfo.nameX - node.x, pInfo.nameY - node.y);
        if (nameTxt.width > pInfo.available)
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
        const isStaticRect = node.type !== 'drawing'
            && descriptor.shape === 'rectangle'
            && !hasDash;
        const pInfo = descriptor.personInfo;
        const avatarFill = pInfo?.showPhoto ? parseCssColor(pInfo.avatarFill) : null;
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
                pInfo?.showPhoto
                    ? [
                        pInfo.avatarX - node.x,
                        pInfo.avatarY - node.y,
                        pInfo.avatarSize,
                        pInfo.avatarRadius,
                        avatarFill.color,
                        avatarFill.alpha
                    ].join(',')
                    : ''
            ].join('|');
            sharedCtx = acquireCardContext(shared, ctxKey, ctx =>
            {
                if (hasShadow && fill.alpha > 0)
                {
                    drawShadowOnGraphics(ctx, 'rectangle', node.width, node.height, descriptor.radius, 0, 4, 2, 0.06);
                    drawShadowOnGraphics(ctx, 'rectangle', node.width, node.height, descriptor.radius, 0, 2, 1, 0.08);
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
                if (pInfo?.showPhoto && pInfo.avatarSize > 0 && avatarFill.alpha > 0)
                {
                    ctx.roundRect(
                        pInfo.avatarX - node.x,
                        pInfo.avatarY - node.y,
                        pInfo.avatarSize,
                        pInfo.avatarSize,
                        pInfo.avatarRadius
                    ).fill({ color: avatarFill.color, alpha: avatarFill.alpha });
                }
            });
            graphic = new PIXI.Graphics(sharedCtx.ctx);
        }
        else
        {
            graphic = new PIXI.Graphics();
            if (node.type === 'drawing')
            {
                const [first, ...rest] = descriptor.drawingPoints || [];
                if (first)
                {
                    if (hasDash && rest.length)
                    {
                        const pts = [first, ...rest].map(pt => ({ x: pt.x - node.x, y: pt.y - node.y }));
                        strokeDashedPolyline(graphic, pts, descriptor.dash);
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
                    drawShadowOnGraphics(graphic, shape, w, h, descriptor.radius, 0, 4, 2, 0.06);
                    drawShadowOnGraphics(graphic, shape, w, h, descriptor.radius, 0, 2, 1, 0.08);
                }
                traceShapePath(graphic, shape, w, h, descriptor.radius);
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
        let initials = null;
        let nameLabel = null;

        if (pInfo)
        {
            const textColor = parseCssColor(pInfo.textColor);
            if (pInfo.showPhoto && pInfo.initials && pInfo.avatarSize > 0)
            {
                const ink = parseCssColor(pInfo.avatarInk);
                const initTxt = new PIXI.BitmapText({
                    text: pInfo.initials,
                    style: {
                        fontFamily: FONT_NAME,
                        fontSize: Math.max(8, pInfo.avatarSize * 0.36),
                        fill: ink.color
                    }
                });
                initTxt.alpha = ink.alpha;
                initTxt.anchor.set(0.5, 0.5);
                initTxt.position.set(
                    pInfo.avatarX - node.x + pInfo.avatarSize / 2,
                    pInfo.avatarY - node.y + pInfo.avatarSize / 2
                );
                if (initTxt.width > pInfo.avatarSize)
                {
                    initTxt.scale.set(Math.max(0.1, pInfo.avatarSize / initTxt.width));
                }
                initials = initTxt;
                container.addChild(initTxt);
            }
            if (pInfo.nameText && !descriptor.overviewDetail)
            {
                nameLabel = buildCardName(node, pInfo, textColor);
                container.addChild(nameLabel);
                if (pInfo.showYears && pInfo.semanticYears)
                {
                    const fontSize = Math.max(9, Math.min(20, node.height * .12));
                    const years = buildCardName(node, { ...pInfo, nameText: pInfo.semanticYears,
                        nameFont: fontSize + 'px', nameY: Math.min(node.y + node.height - fontSize / 2,
                            pInfo.nameY + nameLabel.height / 2 + fontSize) }, textColor);
                    container.addChild(years);
                }
                else if (pInfo.detailLines?.length)
                {
                    const fontSize = pInfo.detailsFontSize || 13;
                    const step = fontSize * 1.35;
                    const rowHeight = nameLabel.height + step * pInfo.detailLines.length;
                    const minTop = pInfo.showPhoto && pInfo.avatarY + pInfo.avatarSize <= pInfo.nameY
                        ? pInfo.avatarY + pInfo.avatarSize + 3 : node.y + 8;
                    const maxHeight = Math.max(1, node.y + node.height - minTop - 8);
                    const scale = Math.min(1, maxHeight / Math.max(1, rowHeight));
                    const height = rowHeight * scale;
                    const top = Math.max(minTop, Math.min(pInfo.nameY - nameLabel.height / 2,
                        node.y + node.height - height - 8));
                    const nameHeight = nameLabel.height * scale;
                    nameLabel.scale.set(nameLabel.scale.x * scale);
                    nameLabel.position.set(pInfo.nameX - node.x, top - node.y + nameHeight / 2);
                    pInfo.detailLines.forEach((text, index) =>
                    {
                        const line = buildCardName(node, { ...pInfo, nameText: text,
                            nameFont: (fontSize * scale) + 'px', nameY: top + nameHeight + step * scale * (index + .5) }, textColor);
                        container.addChild(line);
                    });
                }
            }
        }
        else if (node.type === 'place' && descriptor.placeName)
        {
            const color = parseCssColor(descriptor.textColor);
            const fontSize = descriptor.fontSize || 13;
            const pin = new PIXI.Graphics()
                .moveTo(0, 9).quadraticCurveTo(-7, 3, -7, -2)
                .quadraticCurveTo(-7, -9, 0, -9).quadraticCurveTo(7, -9, 7, -2)
                .quadraticCurveTo(7, 3, 0, 9).closePath()
                .circle(0, -2, 2.5).stroke({ color: color.color, alpha: color.alpha, width: 1.5 });
            pin.position.set(24, node.height / 2);
            container.addChild(pin, buildCardName(node, { nameText: descriptor.placeName, nameFont: fontSize + 'px',
                nameX: node.x + 44, nameY: node.y + node.height / 2, align: 'left',
                available: Math.max(1, node.width - 58) }, color));
        }
        else if (descriptor.richText?.texture)
        {
            const rich = descriptor.richText;
            const sprite = new PIXI.Sprite(rich.texture);
            sprite.position.set(rich.x, rich.y);
            sprite.setSize(rich.width, rich.height);
            container.addChild(sprite);
        }
        else if (node.type !== 'shape' && node.type !== 'drawing' && descriptor.titleLine
            && descriptor.imageDetail !== 'marker' && !descriptor.hideContent)
        {
            const textColor = parseCssColor(descriptor.textColor);
            const titleTxt = new PIXI.BitmapText({
                text: descriptor.titleLine,
                style: { fontFamily: FONT_NAME, fontSize: 14, fill: textColor.color }
            });
            titleTxt.alpha = textColor.alpha;
            if (node.type === 'panel') titleTxt.position.set(14, 12);
            else titleTxt.position.set(8, 6);
            const maxW = Math.max(1, node.width - 16);
            if (titleTxt.width > maxW)
            {
                titleTxt.scale.set(Math.max(0.08, maxW / titleTxt.width));
            }
            container.addChild(titleTxt);
        }

        const imageInfo = node.type === 'image' && descriptor.imageDetail !== 'marker'
            ? { showPhoto: true, avatarX: node.x, avatarY: node.y, avatarSize: node.width,
                height: node.height, avatarRadius: descriptor.radius, opacity: descriptor.imageOpacity }
            : null;
        const portrait = pInfo?.showPhoto && pInfo.avatarSize > 0
            ? retainedPortrait || createPortraitTarget(shared, node, pInfo)
            : imageInfo ? createPortraitTarget(shared, node, imageInfo) : null;
        if (portrait)
        {
            portrait.setInitials(initials);
            container.addChild(portrait.layer);
        }
        const nameBase = nameLabel ? cardNameBaseSignature(node, descriptor) : null;
        return { container, sharedCtx, node, zOrder, sig, portrait, nameLabel, nameBase, dirty: false };
    }

    function cardNameBaseSignature(node, descriptor)
    {
        return cardViewSignature(node, { ...descriptor, personInfo: { ...descriptor.personInfo, nameText: '' } });
    }

    function portraitLayoutKey(node, info)
    {
        return info?.showPhoto && info.avatarSize > 0
            ? [node.personId, info.avatarX - node.x, info.avatarY - node.y, info.avatarSize, info.avatarRadius].join('|')
            : null;
    }

    function createPortraitTarget(shared, node, info)
    {
        const { PIXI } = shared;
        const textures = shared.portraitTextures ??= new Map();
        const x = info.avatarX - node.x;
        const y = info.avatarY - node.y;
        const size = info.avatarSize;
        const height = info.height || size;
        const layer = new PIXI.Container();
        let sprite, mask, key, initials;
        const clear = () =>
        {
            if (!sprite) return;
            sprite.destroy();
            mask.destroy();
            const cached = textures.get(key);
            if (--cached.refs === 0)
            {
                cached.texture.destroy(true);
                textures.delete(key);
            }
            sprite = null;
            if (initials) initials.visible = true;
        };
        return {
            layer,
            layoutKey: portraitLayoutKey(node, info),
            clear,
            setInitials(label)
            {
                initials = label;
                if (initials) initials.visible = !sprite;
            },
            publish(image)
            {
                if (layer.destroyed || key === image.src && sprite) return;
                clear();
                key = image.src;
                let cached = textures.get(key);
                if (!cached)
                {
                    cached = { texture: PIXI.Texture.from(image, true), refs: 0 };
                    textures.set(key, cached);
                }
                cached.refs++;
                sprite = new PIXI.Sprite(cached.texture);
                sprite.position.set(x, y);
                sprite.setSize(size, height);
                sprite.alpha = info.opacity ?? 1;
                mask = new PIXI.Graphics().roundRect(x, y, size, height, info.avatarRadius).fill(0xffffff);
                layer.addChild(sprite, mask);
                sprite.mask = mask;
                if (initials) initials.visible = false;
            }
        };
    }

    function syncOverviewCardLabel(view, descriptor)
    {
        if (!descriptor.overviewDetail) return;
        const info = descriptor.personInfo;
        if (info?.nameText && !view.overviewLabel)
        {
            view.overviewLabel = buildCardName(view.node, info, parseCssColor(info.textColor));
            view.container.addChild(view.overviewLabel);
        }
        if (view.overviewLabel) view.overviewLabel.visible = Boolean(info?.nameText);
    }

    function activePerfTrace()
    {
        const perf = typeof appPerf !== 'undefined' ? appPerf : global.appPerf;
        return perf?.currentDetailed ? perf.currentDetailed('Geneograph') : null;
    }

    function syncCardsLayer(st, scene, runs, selected, highlight, trace = null)
    {
        const { shared } = st;
        warmBoardFont(shared, scene);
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
                let desc = cachedDesc || (descriptorFn ? descriptorFn(entry.node, person, scene.diagram, true, scene.detailByNode?.get(entry.key)) : null);
                if (!cachedDesc && desc && entry.node.type === 'person')
                {
                    const detail = scene.detailByNode?.get(entry.key);
                    if (detail === 'marker') desc = { ...desc, overviewDetail: true, personInfo: null };
                    if (['thumbnail', 'identity', 'compact'].includes(detail) && desc.personInfo)
                    {
                        const name = person?.names || {};
                        const first = name.first?.trim();
                        const last = name.last?.trim();
                        const nameText = detail !== 'thumbnail' && first && last
                            ? first + ' ' + Array.from(last)[0] + '.'
                            : first || desc.personInfo.nameText;
                        desc = { ...desc, personInfo: { ...desc.personInfo, nameText, showYears: detail === 'compact' } };
                    }
                    if (detail === 'label' && desc.personInfo)
                    {
                        const { x, y, width, height } = entry.node;
                        desc = { ...desc, overviewDetail: true, personInfo: { ...desc.personInfo, showPhoto: false, initials: '',
                            nameText: person?.names?.first?.trim() || desc.personInfo.nameText,
                            nameFont: Math.min(width * .26, height * .32) + 'px',
                            nameX: x + width / 2, nameY: y + height / 2,
                            align: 'center', available: width * .88 } };
                    }
                }
                if (!cachedDesc && desc && (entry.node.type === 'text' || entry.node.type === 'sticky'))
                {
                    if (scene.detailByNode?.get(entry.key) !== 'marker')
                        desc.richText = st.richTextViews.get(entry.key);
                    desc.hideContent = true;
                }
                const sig = desc ? (cachedSig || cardViewSignature(entry.node, desc)) : '';
                entries.push({ entry, z: run.z, desc, sig });
                if (desc)
                {
                    scene.cardPaintCache.set(entry.key, desc);
                    if (desc.personInfo?.initials) charsNeeded.push(desc.personInfo.initials);
                    if (desc.personInfo?.nameText) charsNeeded.push(desc.personInfo.nameText);
                    if (desc.personInfo?.showYears && desc.personInfo.semanticYears)
                        charsNeeded.push(desc.personInfo.semanticYears);
                    if (desc.personInfo?.detailLines) charsNeeded.push(...desc.personInfo.detailLines);
                    if (desc.placeName) charsNeeded.push(desc.placeName);
                    if (desc.titleLine) charsNeeded.push(desc.titleLine);
                }
            }
        }
        if (charsNeeded.length || !shared.fontKey)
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

        const orderScale = 10000;
        for (const { entry, z, desc: preparedDesc, sig: preparedSig } of entries)
        {
            const key = entry.key;
            const node = entry.node;
            const zOrder = z * orderScale + (scene.cardOrder?.get(key) || 0);
            let view = st.cardViews.get(key);
            if (view && view.node === node && !view.dirty && preparedDesc?.overviewDetail
                && view.overviewBase === cardViewSignature(node, { ...preparedDesc, personInfo: null })
                && view.sig !== preparedSig)
            {
                syncOverviewCardLabel(view, preparedDesc);
                view.sig = preparedSig;
            }
            if (view?.nameLabel && view.node === node && !view.dirty && preparedDesc?.personInfo?.nameText
                && !preparedDesc.overviewDetail && view.sig !== preparedSig
                && usesBoardAtlas(view.nameLabel.text) === usesBoardAtlas(preparedDesc.personInfo.nameText)
                && view.nameBase === cardNameBaseSignature(node, preparedDesc))
            {
                view.nameLabel.text = preparedDesc.personInfo.nameText;
                view.nameLabel.scale.set(1);
                const width = view.nameLabel.width;
                if (width > preparedDesc.personInfo.available)
                    view.nameLabel.scale.set(Math.max(.05, preparedDesc.personInfo.available / width));
                view.sig = preparedSig;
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
                const retainedPortrait = oldPortrait && !view.dirty && view.node === node
                    && oldPortrait.layoutKey === portraitLayoutKey(node, desc.personInfo) ? oldPortrait : null;
                if (view) releaseCardView(shared, view, st, true, Boolean(retainedPortrait));
                const sig = preparedSig || cardViewSignature(node, desc);
                scene.cardPaintCache.set(key, desc);
                view = buildCardDisplay(shared, node, desc, zOrder, sig, retainedContainer, retainedPortrait);
                if (desc.overviewDetail)
                {
                    view.overviewBase = cardViewSignature(node, { ...desc, personInfo: null });
                    syncOverviewCardLabel(view, desc);
                }
                const layer = node.type === 'panel' ? shared.panelsLayer : shared.cardsLayer;
                if (view.container.parent !== layer) layer.addChild(view.container);
                st.cardViews.set(key, view);
                if (trace)
                {
                    (typeof appPerf !== 'undefined' ? appPerf : global.appPerf).count(trace, 'pixiCardRebuilds', 1, true);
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
            container.roundRect(0, 0, node.width, node.height, descriptor.radius);
            if (fill.alpha > 0)
            {
                container.fill({ color: fill.color, alpha: fill.alpha });
            }
            if (descriptor.strokeEnabled && stroke.alpha > 0)
            {
                strokeDashedPolyline(container, [
                    { x: 0, y: 0 },
                    { x: node.width, y: 0 },
                    { x: node.width, y: node.height },
                    { x: 0, y: node.height },
                    { x: 0, y: 0 }
                ], descriptor.dash);
                container.stroke({ color: stroke.color, alpha: stroke.alpha, width: strokeWidth });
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
                h2 = hashStr(h2, `:${st.width || 0}:${st.dash || ''}:${st.arrows?.length || 0}`);
            }
        }
        return `${entries.length}:${h1}:${h2}`;
    }

    function syncEdgesLayer(st, scene, runs, selected, selectionColor)
    {
        const { shared } = st;
        if (st.edgeConnectionRef !== scene.connectionEntries)
        {
            const entries = scene.connectionEntries || [];
            const boardId = scene.diagram?.id ?? null;
            const sig = computeEdgeSignature(entries);
            st.edgeConnectionRef = scene.connectionEntries;
            if (shared.edgeBoardId === boardId && shared.edgeSignature === sig && shared.edgeChunks.size > 0)
            {
                void runs;
                void selected;
                void selectionColor;
                return;
            }
            for (const chunk of shared.edgeChunks.values())
            {
                chunk.graphics.parent?.removeChild(chunk.graphics);
                chunk.graphics.destroy();
            }
            shared.edgeChunks.clear();
            shared.edgeBoardId = boardId;
            shared.edgeSignature = sig;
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
            const ordered = [...entries];
            for (let i = 0; i < ordered.length; i += EDGE_CHUNK_SIZE)
            {
                const slice = ordered.slice(i, i + EDGE_CHUNK_SIZE);
                const g = new shared.PIXI.Graphics();
                g.zIndex = i;
                for (const entry of slice)
                {
                    if (!entry.stroke)
                    {
                        continue;
                    }
                    drawStrokeOnGraphics(g, entry.stroke, getColor(entry.stroke.color));
                }
                shared.edgesLayer.addChild(g);
                shared.edgeChunks.set(i, { graphics: g, slice });
            }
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
        const { PIXI, edgesLayer } = st.shared;
        const wanted = new Map();
        if (!hidden)
        {
            for (const run of runs)
                for (const entry of run.entries)
                    if (entry.dateLabel?.midpoint && entry.dateLabel.text) wanted.set(entry.key, entry.dateLabel);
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
            const signature = [label.text, label.midpoint.x, label.midpoint.y, fill.color, ink.color, border.color].join('|');
            const prior = st.edgeLabelViews.get(key);
            if (prior?.signature === signature) continue;
            prior?.container.destroy({ children: true });
            const container = new PIXI.Container();
            const width = Math.max(72, Math.min(260, label.text.length * 7 + 20));
            const plate = new PIXI.Graphics().roundRect(-width / 2, -13, width, 24, 4)
                .fill({ color: fill.color, alpha: .94 }).stroke({ color: border.color, alpha: .35, width: 1 });
            const text = new PIXI.Text({ text: label.text, style: { fontFamily: 'system-ui, Arial, sans-serif',
                fontSize: 12, fontWeight: '800', fill: ink.color } });
            text.anchor.set(.5);
            container.position.set(label.midpoint.x, label.midpoint.y - 18);
            container.zIndex = Number.MAX_SAFE_INTEGER;
            container.addChild(plate, text);
            edgesLayer.addChild(container);
            st.edgeLabelViews.set(key, { container, signature });
        }
    }

    function syncSelectionLayer(st, scene, camera, cardRuns, edgeRuns, selectedNodes, selectedEdges, selectionColor)
    {
        const { shared } = st;
        const drawingFn = getDrawingWorldPointsFn();
        const selKey = [
            selectionColor,
            [...selectedNodes].join(','),
            [...selectedEdges].join(','),
            scene.objectGeometryRevision || 0,
            scene.connectionEntries === st.edgeConnectionRef ? 1 : 0,
            Math.round(camera.k * 100)
        ].join('|');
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

        if (selectedEdges.size && edgeRuns.length)
        {
            for (const run of edgeRuns)
            {
                for (const entry of run.entries)
                {
                    const active = entry.busIds
                        ? entry.busIds.every(id => selectedEdges.has(id))
                        : selectedEdges.has(entry.key);
                    if (!active || !entry.stroke)
                    {
                        continue;
                    }
                    drawStrokeOnGraphics(g, entry.stroke, { color: sel.color, alpha: 1 });
                }
            }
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
                    const shape = desc?.shape || 'rectangle';
                    if (shape === 'ellipse')
                    {
                        g.ellipse(x + width / 2, y + height / 2, width / 2, height / 2);
                    }
                    else if (shape === 'diamond')
                    {
                        g.poly([x + width / 2, y, x + width, y + height / 2, x + width / 2, y + height, x, y + height / 2]);
                    }
                    else if (shape === 'triangle')
                    {
                        g.poly([x + width / 2, y, x + width, y + height, x, y + height]);
                    }
                    else if (shape === 'hexagon')
                    {
                        g.poly([
                            x + width * 0.25, y,
                            x + width * 0.75, y,
                            x + width, y + height * 0.5,
                            x + width * 0.75, y + height,
                            x + width * 0.25, y + height,
                            x, y + height * 0.5
                        ]);
                    }
                    else
                    {
                        g.roundRect(x, y, width, height, desc?.radius || 0);
                    }
                    g.stroke({ color: sel.color, width: 2 * invScale });
                }
            }
        }
    }

    function resolveSelectionColor(shared, scene)
    {
        const themeKey = getThemeKey();
        if (shared.selectionThemeKey !== themeKey || !shared.selectionColor)
        {
            shared.selectionColor = getComputedStyle(scene.stage).getPropertyValue('--gg-primary').trim() || '#2b7a58';
            shared.selectionThemeKey = themeKey;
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

    function positionCanvas(st, scene, camera, viewport = null)
    {
        const { shared } = st;
        const canvas = shared.app.canvas;

        // Prefer a pre-read viewport snapshot so post-mutation style positioning
        // never triggers a synchronous layout flush.
        const clientWidth = viewport?.clientWidth ?? scene.wrap.clientWidth;
        const clientHeight = viewport?.clientHeight ?? scene.wrap.clientHeight;
        const bounds = getRuntime()?.bounds || { left: 0, top: 0 };
        const dpr = Math.min(2, global.devicePixelRatio || 1);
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

        if (shared.lastWidth !== clientWidth || shared.lastHeight !== clientHeight || shared.lastDpr !== dpr)
        {
            shared.app.renderer.resolution = dpr;
            shared.app.renderer.resize(Math.max(1, clientWidth), Math.max(1, clientHeight));
            shared.lastWidth = clientWidth;
            shared.lastHeight = clientHeight;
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

    function clearSceneResources(st)
    {
        if (!st)
        {
            return;
        }
        const { shared } = st;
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
        st.selectionKey = null;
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
        const app = new owner.PIXI.Application();
        app.init({
            width: Math.max(320, scene.wrap?.clientWidth || 800),
            height: Math.max(200, scene.wrap?.clientHeight || 600),
            resolution: Math.min(2, global.devicePixelRatio || 1),
            autoDensity: false,
            antialias: true,
            backgroundAlpha: 0,
            preference: 'webgl',
            preferWebGLVersion: 2,
            autoStart: false,
            sharedTicker: false,
            preserveDrawingBuffer: false
        }).then(() =>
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
            owner.app = app;
            owner.world = new owner.PIXI.Container();
            owner.panelsLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.edgesLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.cardsLayer = new owner.PIXI.Container({ sortableChildren: true });
            owner.selectionLayer = new owner.PIXI.Graphics();
            owner.world.addChild(
                owner.panelsLayer,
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
                owner.edgeSignature = null;
                if (owner.activeScene)
                {
                    owner.activeScene.lastPublishedSig = null;
                }
                const activeSt = owner.activeScene?._pixi;
                if (activeSt)
                {
                    activeSt.selectionKey = null;
                    activeSt.edgeConnectionRef = null;
                    activeSt.cardRunsRef = null;
                    activeSt.panelEntriesRef = null;
                }
                getRuntime()?.sceneVisibility?.frame?.request();
            });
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
                liveScene.frame.request();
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
        shared.cardsLayer.visible = cardRuns.length > 0;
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
            st.cardRunsRef = null;
        }
        shared.edgesLayer.visible = edgeRuns.length > 0;
        syncEdgeLabels(st, edgeRuns, Boolean(scene.hideLabels));
        if (edgeRuns.length)
        {
            measureStage('pixiEdges', () => syncEdgesLayer(st, scene, edgeRuns, selectedEdges, selectionColor));
        }
        measureStage('pixiSelection', () => syncSelectionLayer(st, scene, camera, cardRuns, edgeRuns, selectedNodes, selectedEdges, selectionColor));

        shared.world.position.set(camera.x, camera.y);
        shared.world.scale.set(camera.k);
        measureStage('pixiRender', () => shared.app.render());
        shared.renders++;
        return true;
    }

    function markNodesDirty(sceneOrIds, maybeNodes)
    {
        let st;
        let items;
        if (Array.isArray(sceneOrIds) || sceneOrIds instanceof Set)
        {
            st = sharedState?.activeScene?._pixi;
            items = sceneOrIds;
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
        let invalidatesVisible = false;
        for (const item of items)
        {
            const key = typeof item === 'string' ? item : item?.id;
            if (!key)
            {
                continue;
            }
            const node = st.scene.nodeById?.get(key);
            if (node) st.scene.mediaNativeFallback?.delete(node);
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

    function dispose(scene)
    {
        const st = scene?._pixi;
        if (!st)
        {
            return;
        }
        const { shared } = st;
        scene._pixi = null;
        clearSceneResources(st);
        if (shared.activeScene === scene)
        {
            shared.activeScene = null;
        }
        if (shared.fontWarmedBoardId === (scene.diagram?.id ?? scene))
        {
            shared.fontWarmedBoardId = null;
        }
        if (shared.app?.canvas && shared.styleCache.hidden !== true)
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
        shared.edgeSignature = null;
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
        const view = st.richTextViews.get(key);
        if (!view) return;
        st.richTextViews.delete(key);
        st.richTextBytes -= view.bytes;
        view.texture?.destroy(true);
        st.scene.cardPaintCache?.delete(key);
    }

    function prepareRichText(scene, candidates, details, nativeOnly, themeKey, admit = true)
    {
        const st = scene._pixi;
        if (!st || typeof htmlToImage === 'undefined' || typeof htmlToImage.toCanvas !== 'function') return;
        const wanted = new Set(candidates.map(entry => entry.key));
        for (const [key, view] of st.richTextViews)
        {
            if (wanted.has(key)) continue;
            releaseRichTextView(st, key);
        }
        for (const { key, node } of candidates)
        {
            const detail = details.get(key);
            if (detail === 'marker')
            {
                nativeOnly.delete(key);
                continue;
            }
            const signature = [node.width, node.height, node.appearance?.fontSize, themeKey, scene.board?.modifiedAt].join('|');
            let view = st.richTextViews.get(key);
            if (view && (view.signature !== signature || view.text !== node.text
                || view.format !== node.textFormat || view.delta !== node.textDelta))
            {
                releaseRichTextView(st, key);
                view = null;
            }
            if (view?.texture)
            {
                nativeOnly.delete(key);
                continue;
            }
            if (!admit || view || (st.shared.richTextJobs || 0) >= 2) continue;
            const copy = scene.cards.get(key)?.querySelector('.geneo-rich-text-copy');
            if (!copy) continue;
            const width = copy.offsetWidth;
            const height = copy.offsetHeight;
            if (!width || !height) continue;
            const resolution = Math.min(2, 1024 / Math.max(width, height));
            const bytes = Math.ceil(width * resolution) * Math.ceil(height * resolution) * 4;
            if (st.richTextBytes + bytes > 48 * 1024 * 1024) continue;
            view = {
                signature, text: node.text, format: node.textFormat, delta: node.textDelta,
                x: copy.offsetLeft, y: copy.offsetTop, width, height, bytes
            };
            st.richTextBytes += bytes;
            st.richTextViews.set(key, view);
            st.shared.richTextJobs = (st.shared.richTextJobs || 0) + 1;
            htmlToImage.toCanvas(copy, { pixelRatio: resolution, fontEmbedCSS: '',
                style: { display: node.type === 'text' ? 'flex' : 'block', webkitLineClamp: 'unset' } }).then(canvas =>
            {
                if (scene._pixi !== st || st.richTextViews.get(key) !== view)
                    canvas.width = canvas.height = 0;
                else
                {
                    view.texture = st.PIXI.Texture.from(canvas, true);
                    scene.cardPaintCache?.delete(key);
                }
            }).catch(() =>
            {
                // Remember the failure until the source changes, without keeping the reservation.
                if (st.richTextViews.get(key) === view)
                {
                    st.richTextBytes -= view.bytes;
                    view.bytes = 0;
                }
            }).finally(() =>
            {
                st.shared.richTextJobs--;
                const liveScene = st.shared.activeScene;
                if (liveScene?._pixi?.shared !== st.shared) return;
                liveScene.lastPublishedSig = null;
                liveScene.lastCardsPlanKey = null;
                liveScene.frame.request();
            });
        }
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
            inScenePass: Boolean(st?.inScenePass)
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
        hasDirtyViews,
        hasDirtyVisibleViews,
        getActivePanelKeys,
        ensureHitContext,
        dispose,
        destroyAll,
        getStatus
    };
})(globalThis);
