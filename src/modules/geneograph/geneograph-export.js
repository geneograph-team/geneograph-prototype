// PNG export renders a full-detail board snapshot independently of the viewport.
const GENEO_PNG_PADDING = 48;
const GENEO_PNG_ADAPTIVE_PROFILE = Object.freeze({
    maxScale: 2,
    maxSide: 12288,
    maxPixels: 33554432
});
// The editable canvas's preview: the canvas at up to its own size, kept small.
const GENEO_PNG_PREVIEW_PROFILE = Object.freeze({
    maxScale: 1,
    maxSide: 4096,
    maxPixels: 8388608
});
const GENEO_PNG_REDUCED_DETAIL_SCALE = 0.75;
const GENEO_PNG_DIRECT_NODE_THRESHOLD = 250;
const GENEO_PNG_DIRECT_EDGE_THRESHOLD = 500;

// Exports read the live board across font and image waits. An edit, undo or
// board switch in that time would mix revisions, so the export stops instead.
function geneoExportBoardRevision(board)
{
    return { board, diagram: board.diagram, modifiedAt: board.modifiedAt };
}

function geneoAssertExportBoardRevision(revision)
{
    const { board } = revision;
    if (selectedGeneographBoard() === board && board.diagram === revision.diagram
        && board.modifiedAt === revision.modifiedAt) return;
    const error = new Error('Board changed during export.');
    error.kind = 'changed';
    throw error;
}

// Expected outcomes, such as an empty canvas, are not reported as failures.
function geneoExportFailure(error, fallbackKey)
{
    const messageKey = error.kind === 'empty' ? 'export.errors.empty'
        : error.kind === 'changed' ? 'export.errors.changed'
            : error.kind === 'capacity' ? 'export.errors.capacity'
                : error.kind === 'asset' ? location.protocol === 'file:' && error.phase === 'embed'
                    ? 'export.errors.localAssetsBlocked' : 'export.errors.assetUnavailable'
                    : fallbackKey;
    return { ok: false, expected: ['empty', 'changed'].includes(error.kind), messageKey, message: geneoText(messageKey) };
}

function geneoPngAssetError(label, phase, cause)
{
    const error = new Error(`Geneograph PNG asset ${phase}: ${label}`);
    error.kind = 'asset';
    error.phase = phase;
    error.resource = label;
    error.cause = cause;
    return error;
}

function geneoPngRequiredPhotos(board, visibleNodes)
{
    const photos = new Map();

    visibleNodes.forEach(node =>
    {
        if (node.type === 'image')
        {
            const source = resolveGeneographImageSource(node, {
                board,
                diagram: board.diagram
            });
            if (!source.available || !source.photo)
            {
                throw geneoPngAssetError(`image object ${node.id}`, 'resolve');
            }
            if (!source.photo.src)
            {
                throw geneoPngAssetError(`image object ${node.id}`, 'resolve');
            }
            photos.set(String(source.photo.src), `image object ${node.id}`);
        }

        if (node.type === 'person')
        {
            const model = geneoPersonCardViewModel(node, board.diagram);
            if (!model.showPhoto || !model.person) return;
            const avatar = geneoPersonAvatarModel(model.person, board);
            const photo = avatar.photo;
            if (!photo || photo.deletedAt) return;
            const label = `person ${node.id}, photo ${avatar.primaryPhotoId || model.person.photoAssetId}`;
            if (!photo.src)
            {
                throw geneoPngAssetError(label, 'resolve');
            }
            photos.set(String(photo.src), label);
        }
    });

    return photos;
}

function geneoPngBuildStage(nodes, bounds, { connectors = true } = {})
{
    const stage = document.createElement('div');
    stage.className = 'geneo-canvas-stage';
    stage.style.width = `${bounds.width}px`;
    stage.style.height = `${bounds.height}px`;
    stage.innerHTML = (connectors ? renderGeneographConnectors(null, { publish: false }) : '')
        + geneoOrderedBoardNodes(nodes).map(node => renderGeneographObject(node, { snapshot: true })).join('');
    if (connectors) geneoExportRaiseLines(stage, nodes);
    // Scene objects render catalog text; keep the legacy engine out of the snapshot.
    geneoPngRemoveEditorContent(stage);
    return stage;
}

// Moves the lines that the canvas paints over an object into a layer of their own after that object.
function geneoExportRaiseLines(stage, nodes)
{
    const diagram = selectedGeneographDiagram();
    const positions = geneoPaintPositions(diagram);
    const raised = geneoRaisedLines(diagram, positions);
    if (!raised.size) return;
    const elements = new Map([...stage.children].map(element => [element.dataset.geneoNode, element]));
    const objects = geneoOrderedBoardNodes(nodes).filter(node => node.type !== 'panel' && elements.has(node.id));
    const base = stage.querySelector('.geneo-connections');
    const layers = new Map();
    for (const group of [...base.querySelectorAll('[data-geneo-connection-group], [data-geneo-family-bus-group]')])
    {
        const position = geneoLinePosition(raised, { key: group.dataset.geneoConnectionGroup,
            busIds: group.dataset.geneoFamilyBusGroup?.split(',') });
        const below = objects.findLast(node => positions.get(node.id) <= position);
        if (!below) continue;
        let layer = layers.get(below.id);
        if (!layer)
        {
            const element = elements.get(below.id);
            layers.set(below.id, layer = base.cloneNode(false));
            layer.dataset.geneoRaisedLines = '';
            layer.style.zIndex = element.style.zIndex;
            element.after(layer);
        }
        layer.append(group);
    }
}

// Puts each item's shadow before it in the stage, in the item's own place in the stacking order.
function geneoExportAddShadows(stage, nodes, diagram)
{
    const people = new Map((diagram.people || []).map(person => [person.id, person]));
    const elements = new Map([...stage.children].map(element => [element.dataset.geneoNode, element]));
    for (const node of nodes)
    {
        const shapes = geneoExportShadow({ ...node, x: 0, y: 0 }, geneoCardPaintDescriptor(node, people.get(node.personId), diagram));
        const element = elements.get(node.id);
        if (!shapes.length || !element) continue;
        const shadow = geneoSvgElement('svg', { class: 'geneo-export-shadow' });
        const { left, top, width, height, zIndex } = element.style;
        Object.assign(shadow.style, { left, top, width, height, zIndex });
        shadow.append(...shapes);
        element.before(shadow);
    }
}

function geneoPngRemoveEditorContent(stage)
{
    stage.className = 'geneo-canvas-stage';
    stage.style.transform = 'none';
    stage.querySelectorAll('[data-geneo-link-status]')
        .forEach(node => node.removeAttribute('data-geneo-link-status'));
    stage.querySelectorAll(
        '.geneo-panel-draft, .geneo-selection-marquee, '
        + '.geneo-image-crop-preview, .geneo-image-crop-bounds, .geneo-image-crop-toolbar, '
        + '.geneo-connection-hit, .geneo-segment-hit, '
        + '.geneo-connection-selection-guide, .geneo-waypoint, '
        + '.geneo-family-junction, .geneo-connection-preview, '
        + '.geneo-pencil-preview, .geneo-drawing-hit, '
        + '.geneo-person-add-relative, .geneo-person-edit-action, '
        + '.geneo-port, .geneo-resize-handle, .geneo-resize-edge, '
        + '.geneo-rich-text-toolbar, .geneo-rich-text-placeholder, .geneo-image-layer-label, '
        + '[data-geneo-inline-input], button, textarea'
    ).forEach(element => element.remove());

    stage.querySelectorAll('.geneo-connection.no-stroke').forEach(element => element.remove());
    stage.querySelectorAll('.geneo-connection-line, .geneo-drawing-line')
        .forEach(element => element.setAttribute('fill', 'none'));
    stage.querySelectorAll('.geneo-node').forEach(node =>
    {
        const geometries = node.querySelectorAll(':scope > .geneo-node-outline rect, .geneo-shape-svg :is(rect, ellipse, path), .geneo-drawing-line');
        if (!geometries.length) return;
        const value = name => node.style.getPropertyValue(name);
        const fill = node.classList.contains('geneo-node-shape') ? value('--geneo-node-bg') : 'none';
        const stroke = node.classList.contains('stroke-none') ? 'none' : value('--geneo-node-stroke');
        for (const { style } of geometries)
            Object.assign(style, { fill, stroke, strokeWidth: value('--geneo-node-stroke-width'), strokeDasharray: value('--geneo-node-dash') });
    });
    stage.querySelectorAll('.selected, .is-rich-editing, .active')
        .forEach(element => element.classList.remove('selected', 'is-rich-editing', 'active'));
    // Exports draw the canvas's own shadow instead of the stylesheet's.
    stage.querySelectorAll('.geneo-shadow-on').forEach(element => element.classList.replace('geneo-shadow-on', 'geneo-shadow-off'));
    stage.querySelectorAll('[tabindex]').forEach(element => element.removeAttribute('tabindex'));

    const identifiers = new Map();
    stage.querySelectorAll('[id]').forEach((element, index) =>
    {
        const oldId = element.id;
        const newId = `geneo-png-${index}`;
        identifiers.set(oldId, newId);
        element.id = newId;
    });
    stage.querySelectorAll('*').forEach(element =>
    {
        [...element.attributes].forEach(attribute =>
        {
            if (attribute.name.startsWith('on'))
            {
                element.removeAttribute(attribute.name);
                return;
            }
            let value = attribute.value.replace(/url\(#([^)]+)\)/g,
                (reference, id) => identifiers.has(id) ? `url(#${identifiers.get(id)})` : reference);
            if ((attribute.name === 'href' || attribute.name === 'xlink:href')
                && value.startsWith('#') && identifiers.has(value.slice(1)))
            {
                value = `#${identifiers.get(value.slice(1))}`;
            }
            if (value !== attribute.value) element.setAttribute(attribute.name, value);
        });
    });
}

function geneoPngUnion(bounds, rectangle, padding = 0)
{
    if (!rectangle || !Number.isFinite(rectangle.left) || !Number.isFinite(rectangle.top)) return;
    if (!rectangle.width && !rectangle.height) return;
    bounds.left = Math.min(bounds.left, rectangle.left - padding);
    bounds.top = Math.min(bounds.top, rectangle.top - padding);
    bounds.right = Math.max(bounds.right, rectangle.right + padding);
    bounds.bottom = Math.max(bounds.bottom, rectangle.bottom + padding);
}

function geneoPngMeasure(stage)
{
    const origin = stage.getBoundingClientRect();
    const bounds = {
        left: Infinity,
        top: Infinity,
        right: -Infinity,
        bottom: -Infinity
    };
    const items = stage.querySelectorAll(
        '.geneo-node, .geneo-connection-line, .geneo-relationship-date'
    );
    items.forEach(element =>
    {
        const rectangle = element.getBoundingClientRect();
        const relative = {
            left: rectangle.left - origin.left,
            top: rectangle.top - origin.top,
            right: rectangle.right - origin.left,
            bottom: rectangle.bottom - origin.top,
            width: rectangle.width,
            height: rectangle.height
        };
        const padding = element.classList.contains('geneo-node')
            ? 36
            : element.classList.contains('geneo-connection-line')
                ? Math.max(8, Number(element.getAttribute('stroke-width')) / 2 + 4)
                : 4;
        geneoPngUnion(bounds, relative, padding);
    });
    if (!Number.isFinite(bounds.left))
    {
        throw new Error('Geneograph PNG has no measurable content.');
    }
    bounds.left = Math.floor(bounds.left);
    bounds.top = Math.floor(bounds.top);
    bounds.right = Math.ceil(bounds.right);
    bounds.bottom = Math.ceil(bounds.bottom);
    return bounds;
}

function geneoPngLoadImage(source, label)
{
    return new Promise((resolve, reject) =>
    {
        const image = new Image();
        if (/^https?:/i.test(source)) image.crossOrigin = 'anonymous';
        image.onload = async () =>
        {
            if (!image.naturalWidth || !image.naturalHeight)
            {
                reject(geneoPngAssetError(label, 'load'));
                return;
            }
            if (image.decode)
            {
                try
                {
                    await image.decode();
                }
                catch (_error)
                {
                    // A successful load with valid dimensions is authoritative.
                }
            }
            resolve(image);
        };
        image.onerror = error => reject(geneoPngAssetError(label, 'load', error));
        image.src = source;
    });
}

function geneoPngBlobDataUrl(blob, label)
{
    return new Promise((resolve, reject) =>
    {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(geneoPngAssetError(label, 'read', error));
        reader.readAsDataURL(blob);
    });
}

async function geneoPngEmbedImage(source, label)
{
    let dataUrl = source;
    if (!source.startsWith('data:'))
    {
        try
        {
            const response = await fetch(source);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const blob = await response.blob();
            if (!blob.type.startsWith('image/')) throw new Error('Not an image');
            dataUrl = await geneoPngBlobDataUrl(blob, label);
        }
        catch (error)
        {
            if (!source.startsWith('file:'))
            {
                throw geneoPngAssetError(label, 'fetch', error);
            }
            // Direct-file browsers may load images even when fetch(file:) is denied.
        }
    }

    const image = await geneoPngLoadImage(dataUrl, label);
    if (!dataUrl.startsWith('data:'))
    {
        try
        {
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext('2d').drawImage(image, 0, 0);
            dataUrl = canvas.toDataURL('image/png');
        }
        catch (error)
        {
            throw geneoPngAssetError(label, 'embed', error);
        }
    }
    return dataUrl;
}

async function geneoPngPrepareImages(stage, requiredPhotos)
{
    const images = [...stage.querySelectorAll('img')];
    const renderedSources = new Set(images.map(image => image.src));
    requiredPhotos.forEach((label, source) =>
    {
        const resolved = new URL(source, document.baseURI).href;
        if (!renderedSources.has(resolved))
        {
            throw geneoPngAssetError(label, 'render');
        }
    });
    const embedded = new Map();
    await Promise.all(images.map(async image =>
    {
        const source = image.src;
        const sourceRecord = [...requiredPhotos].find(([raw]) =>
        {
            try
            {
                return new URL(raw, document.baseURI).href === source;
            }
            catch (_error)
            {
                return raw === source;
            }
        });
        const label = sourceRecord?.[1] || `board image ${source}`;
        if (!embedded.has(source))
        {
            embedded.set(source, geneoPngEmbedImage(source, label));
        }
        image.src = await embedded.get(source);
        image.removeAttribute('loading');
    }));

    await Promise.all(images.map(image => geneoPngLoadImage(image.src, 'embedded board image')));
}

async function geneoPngLogo()
{
    const container = document.createElement('div');
    container.innerHTML = icon.logo;
    const svg = container.querySelector('svg');
    if (!svg) throw geneoPngAssetError('Projects logo', 'resolve');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    return geneoPngLoadImage(source, 'Projects logo');
}

// The badge that signs every exported image (#969): the logo beside the product's
// name and address, with no plate. Its words need no translation. Sizes follow
// the export scale, never so small that the name drops below 12 pixels.
const GENEO_EXPORT_BADGE_NAME = 'GeneoGraph';
const GENEO_EXPORT_BADGE_LINK = 'geneograph.com';

function geneoPngBrandLayout(scale)
{
    const unit = Math.max(scale, 12 / 14);
    const logoHeight = 28 * unit;
    const logoWidth = logoHeight * 412 / 368;
    const gap = 9 * unit;
    const nameSize = 14 * unit;
    const linkSize = 11 * unit;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = `700 ${nameSize}px ${GENEO_EXPORT_FONT_STACK}`;
    const nameWidth = measure.measureText(GENEO_EXPORT_BADGE_NAME).width;
    measure.font = `500 ${linkSize}px ${GENEO_EXPORT_FONT_STACK}`;
    const linkWidth = measure.measureText(GENEO_EXPORT_BADGE_LINK).width;
    return {
        inset: Math.max(16, Math.round(24 * scale)),
        spacing: Math.round(16 * unit),
        logoTop: unit,
        logoWidth,
        logoHeight,
        textLeft: logoWidth + gap,
        nameSize,
        nameBaseline: 12 * unit,
        linkSize,
        linkBaseline: 27 * unit,
        width: Math.ceil(logoWidth + gap + Math.max(nameWidth, linkWidth)),
        height: Math.ceil(30 * unit)
    };
}

// Palette text colors for the paper under the title, frame lines and badge. A
// transparent image may be pasted anywhere, so its title and lines take a gray,
// and its badge a green, that read on both white and black.
function geneoExportInk(paper)
{
    if (!paper) return { text: '#637178', muted: '#637178' };
    return treePaletteLuminance(normalizeGeneoHexColor(paper.color, '#FFFFFF')) > 0.179
        ? { text: '#202729', muted: '#637178' }
        : { text: '#E5E9EB', muted: '#9BA8AE' };
}

function geneoExportBadgeInk(paper)
{
    if (!paper) return { name: '#138652', link: '#138652' };
    const ink = geneoExportInk(paper);
    return { name: ink.text, link: ink.muted };
}

// Frames and the title an export may carry (#970). They sit around the picture,
// so they never cover an item; with neither, the export is unchanged.
const GENEO_EXPORT_FRAMES = Object.freeze(['none', 'line', 'double', 'corners', 'black', 'gold', 'silver', 'oak', 'walnut']);
const GENEO_EXPORT_TITLE_ALIGNS = Object.freeze(['left', 'center', 'right']);
// A moulding's profile, outer edge first: each band's share of the width, its
// color and its shape. A round band turns from facing out to facing in, a
// bevel slopes down to the picture, a flat band faces the viewer. Sheen is how
// strongly the light shows: metals shine, wood and satin black less.
const GENEO_EXPORT_MOULDINGS = Object.freeze({
    black: { sheen: 0.36, bands: [[0.24, '#2C2E30', 'round'], [0.56, '#17181A', 'flat'], [0.2, '#2A2C2F', 'bevel']] },
    gold: { sheen: 0.58, bands: [[0.22, '#B8892E', 'round'], [0.12, '#7C5A1B', 'flat'], [0.18, '#CC9C3C', 'round'],
        [0.3, '#B58631', 'flat'], [0.18, '#D6AE55', 'bevel']] },
    silver: { sheen: 0.58, bands: [[0.22, '#9EA4AA', 'round'], [0.12, '#6E7378', 'flat'], [0.18, '#B3B8BD', 'round'],
        [0.3, '#9FA4A9', 'flat'], [0.18, '#C2C6CA', 'bevel']] },
    oak: { sheen: 0.3, bands: [[0.3, '#B48A58', 'round'], [0.52, '#C29C6C', 'flat'], [0.18, '#CFAE82', 'bevel']] },
    walnut: { sheen: 0.32, bands: [[0.3, '#64412A', 'round'], [0.52, '#53361F', 'flat'], [0.18, '#B99245', 'round']] }
});

// A moulding rail's colors across its width, lit from the top left: surfaces
// that face the light are lighter, so each rail of the mitred frame differs.
function geneoExportMouldingStops({ sheen, bands }, side)
{
    const toward = side === 'top' || side === 'left' ? 1 : -1;
    const tone = { top: 0.06, left: 0.03, right: -0.08, bottom: -0.14 }[side];
    const mix = (hex, amount) =>
    {
        const target = amount > 0 ? 255 : 0;
        const weight = Math.min(1, Math.abs(amount));
        return '#' + [1, 3, 5].map(index =>
        {
            const channel = parseInt(hex.slice(index, index + 2), 16);
            return Math.round(channel + (target - channel) * weight).toString(16).padStart(2, '0');
        }).join('');
    };
    // How far a point of the band faces outward (1) or toward the picture (-1).
    const facing = { round: t => 1 - 2 * t, bevel: () => -0.7, flat: () => 0 };
    const stops = [];
    let start = 0;
    for (const [share, color, shape] of bands)
    {
        const samples = shape === 'round' ? [0, 0.2, 0.4, 0.7, 1] : [0, 1];
        for (const t of samples)
            stops.push([start + share * t, mix(color, tone + sheen * facing[shape](t) * toward + (shape === 'flat' ? -0.04 * t : 0))]);
        start += share;
    }
    return stops;
}
// Where the picture, title and frame go, in export pixels. `width` × `height`
// is the picture with its badge. The title and frame grow with the picture, so
// a wall chart gets a larger title and a heavier frame; a long title widens it.
function geneoExportDecorationLayout(width, height, scale, decoration)
{
    const frame = GENEO_EXPORT_FRAMES.includes(decoration?.frame) ? decoration.frame : 'none';
    const text = decoration?.title?.text?.trim() || '';
    const side = Math.round(GENEO_PNG_PADDING * scale);
    let title = null;
    let band = 0;
    if (text)
    {
        const description = decoration.title.description?.trim() || '';
        const size = Math.round(Math.max(18, 30 * scale, width * 0.025));
        const descriptionSize = Math.max(12, Math.round(size * 0.5));
        const measure = document.createElement('canvas').getContext('2d');
        measure.font = `700 ${size}px ${GENEO_EXPORT_FONT_STACK}`;
        let textWidth = measure.measureText(text).width;
        measure.font = `500 ${descriptionSize}px ${GENEO_EXPORT_FONT_STACK}`;
        if (description) textWidth = Math.max(textWidth, measure.measureText(description).width);
        width = Math.max(width, Math.ceil(textWidth + side * 2));
        const centre = Math.round(size * 1.2);
        title = {
            text, description, size, descriptionSize, centre,
            align: GENEO_EXPORT_TITLE_ALIGNS.includes(decoration.title.align) ? decoration.title.align : 'center',
            descriptionCentre: centre + Math.round(size * 0.95)
        };
        band = Math.round(description ? title.descriptionCentre + descriptionSize * 0.8 : centre + size * 0.6);
    }
    const longest = Math.max(width, height + band);
    const edge = frame === 'none' ? 0
        : Math.round(GENEO_EXPORT_MOULDINGS[frame] ? Math.max(12, longest * 0.012) : Math.max(16, longest * 0.015));
    return {
        frame, edge, title, side, band, pictureWidth: width, pictureHeight: height,
        width: width + edge * 2, height: height + band + edge * 2, left: edge, top: edge + band
    };
}

// The title and frame as drawing elements, placed from (`x`, `y`), the image's
// top left. PNG paints the same elements, so every format shows the same frame.
function geneoExportDecoration(layout, paper, x = 0, y = 0, prefix = 'geneo-export-frame')
{
    const defs = [];
    const elements = [];
    const ink = geneoExportInk(paper);
    const { width, height, edge, title } = layout;
    const points = list => list.map(([left, top]) => `${x + left},${y + top}`).join(' ');
    if (title)
    {
        const left = x + edge + ({ left: layout.side, right: layout.pictureWidth - layout.side }[title.align] ?? layout.pictureWidth / 2);
        const anchor = { left: 'start', right: 'end' }[title.align] || 'middle';
        const line = (centre, size, weight, fill, value) => geneoSvgElement('text', {
            x: left, y: y + edge + centre, fill, 'text-anchor': anchor, 'dominant-baseline': 'central',
            'font-family': GENEO_EXPORT_FONT_STACK, 'font-size': size, 'font-weight': weight
        }, value);
        elements.push(line(title.centre, title.size, 700, ink.text, title.text));
        if (title.description) elements.push(line(title.descriptionCentre, title.descriptionSize, 500, ink.muted, title.description));
    }
    const moulding = GENEO_EXPORT_MOULDINGS[layout.frame];
    if (moulding)
    {
        const sides = [
            ['top', [[0, 0], [width, 0], [width - edge, edge], [edge, edge]], [0, 0, 0, edge]],
            ['left', [[0, 0], [edge, edge], [edge, height - edge], [0, height]], [0, 0, edge, 0]],
            ['right', [[width, 0], [width, height], [width - edge, height - edge], [width - edge, edge]], [width, 0, width - edge, 0]],
            ['bottom', [[0, height], [edge, height - edge], [width - edge, height - edge], [width, height]], [0, height, 0, height - edge]]
        ];
        // The rebate shades the picture's top and left edges with one crisp band.
        const rebate = Math.max(1, edge * 0.12);
        elements.push(geneoSvgElement('polygon', { fill: '#000000', 'fill-opacity': 0.22, points: points([[edge, edge], [width - edge, edge],
            [width - edge, edge + rebate], [edge + rebate, edge + rebate], [edge + rebate, height - edge], [edge, height - edge]]) }));
        for (const [side, corners, [x1, y1, x2, y2]] of sides)
        {
            const id = `${prefix}-${side}`;
            const gradient = geneoSvgElement('linearGradient', {
                id, gradientUnits: 'userSpaceOnUse', x1: x + x1, y1: y + y1, x2: x + x2, y2: y + y2
            });
            for (const [offset, color] of geneoExportMouldingStops(moulding, side))
                gradient.append(geneoSvgElement('stop', { offset, 'stop-color': color }));
            defs.push(gradient);
            elements.push(geneoSvgElement('polygon', { points: points(corners), fill: `url(#${id})` }));
        }
        const line = Math.max(1, edge / 24);
        for (const inset of [line / 2, edge - line / 2])
            elements.push(geneoSvgElement('rect', { x: x + inset, y: y + inset, width: width - inset * 2, height: height - inset * 2,
                fill: 'none', stroke: '#000000', 'stroke-opacity': 0.4, 'stroke-width': line }));
    }
    else if (edge)
    {
        // Line frames take the ink of the paper, like the title.
        const weight = Math.max(1, edge / 16);
        const box = (inset, strokeWidth) => geneoSvgElement('rect', { x: x + inset, y: y + inset,
            width: width - inset * 2, height: height - inset * 2, fill: 'none', stroke: ink.muted, 'stroke-width': strokeWidth });
        if (layout.frame === 'line') elements.push(box(edge, weight * 1.5));
        if (layout.frame === 'double') elements.push(box(edge - weight * 4, weight * 2.4), box(edge, weight));
        if (layout.frame === 'corners')
        {
            const arm = edge * 1.4;
            for (const [left, top, dx, dy] of [[edge, edge, 1, 1], [width - edge, edge, -1, 1], [edge, height - edge, 1, -1], [width - edge, height - edge, -1, -1]])
                elements.push(geneoSvgElement('path', { d: `M${x + left + dx * arm} ${y + top}H${x + left}V${y + top + dy * arm}`,
                    fill: 'none', stroke: ink.muted, 'stroke-width': weight * 2 }));
        }
    }
    return { defs, elements };
}

// The badge sits in its own strip under the canvas, so it never covers an item.
// A title and frame go around both.
function geneoPngDimensions(boardWidth, boardHeight, scale, decoration = null)
{
    const capturedWidth = Math.max(1, Math.ceil(boardWidth * scale));
    const capturedHeight = Math.max(1, Math.ceil(boardHeight * scale));
    const brand = geneoPngBrandLayout(scale);
    const layout = geneoExportDecorationLayout(
        Math.max(320, capturedWidth, brand.width + brand.inset * 2),
        Math.max(capturedHeight, Math.ceil((boardHeight - GENEO_PNG_PADDING) * scale + brand.spacing + brand.height + brand.inset)),
        scale, decoration);
    return {
        width: layout.width,
        height: layout.height,
        brand,
        layout,
        boardLeft: layout.left + Math.max(0, (layout.pictureWidth - capturedWidth) / 2),
        boardTop: layout.top,
        badgeLeft: layout.left + layout.pictureWidth - brand.inset - brand.width,
        badgeTop: layout.top + layout.pictureHeight - brand.inset - brand.height
    };
}

function geneoPngOutputScale(boardWidth, boardHeight, profile = GENEO_PNG_ADAPTIVE_PROFILE, decoration = null)
{
    const fits = scale =>
    {
        const dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, decoration);
        return dimensions.width <= profile.maxSide
            && dimensions.height <= profile.maxSide
            && dimensions.width * dimensions.height <= profile.maxPixels;
    };
    if (fits(profile.maxScale)) return profile.maxScale;
    let low = 0;
    let high = profile.maxScale;
    for (let index = 0; index < 36; index++)
    {
        const middle = (low + high) / 2;
        if (fits(middle)) low = middle;
        else high = middle;
    }
    const scale = low * 0.999;
    if (scale < 0.01 || !fits(scale))
    {
        const error = new Error('Geneograph PNG exceeds the output capacity.');
        error.kind = 'capacity';
        throw error;
    }
    return scale;
}

function geneoPngFilename(title)
{
    const safe = String(title || '')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
        .replace(/[. ]+$/g, '')
        .trim()
        .slice(0, 120);
    return `${safe || 'Geneograph-board'}.png`;
}

function geneoPngCanvasBlob(canvas)
{
    return new Promise((resolve, reject) =>
    {
        try
        {
            canvas.toBlob(blob =>
            {
                if (blob && blob.type === 'image/png' && blob.size > 8) resolve(blob);
                else reject(new Error('PNG encoding returned no image.'));
            }, 'image/png');
        }
        catch (error)
        {
            if (error?.name === 'SecurityError')
            {
                reject(geneoPngAssetError('board image', 'embed', error));
                return;
            }
            reject(error);
        }
    });
}

function geneoPngDirectBounds(diagram, visibleNodes, connectorEntries = [])
{
    const bounds = {
        left: Infinity,
        top: Infinity,
        right: -Infinity,
        bottom: -Infinity
    };
    const drawingFn = typeof geneoDrawingWorldPoints === 'function' ? geneoDrawingWorldPoints : null;
    for (const node of visibleNodes || [])
    {
        if (!node) continue;
        let left = Number(node.x);
        let top = Number(node.y);
        let right = left + Math.max(0, Number(node.width) || 0);
        let bottom = top + Math.max(0, Number(node.height) || 0);
        if (node.type === 'drawing' && drawingFn)
        {
            for (const pt of drawingFn(node) || [])
            {
                left = Math.min(left, pt.x);
                top = Math.min(top, pt.y);
                right = Math.max(right, pt.x);
                bottom = Math.max(bottom, pt.y);
            }
        }
        if (Number.isFinite(left) && Number.isFinite(top) && Number.isFinite(right) && Number.isFinite(bottom))
        {
            bounds.left = Math.min(bounds.left, left - 36);
            bounds.top = Math.min(bounds.top, top - 36);
            bounds.right = Math.max(bounds.right, right + 36);
            bounds.bottom = Math.max(bounds.bottom, bottom + 36);
        }
    }
    for (const entry of connectorEntries || [])
    {
        for (const box of entry.segmentBounds || [])
        {
            if (!box || !Number.isFinite(box.left)) continue;
            bounds.left = Math.min(bounds.left, box.left - 8);
            bounds.top = Math.min(bounds.top, box.top - 8);
            bounds.right = Math.max(bounds.right, box.right + 8);
            bounds.bottom = Math.max(bounds.bottom, box.bottom + 8);
        }
    }
    if (!Number.isFinite(bounds.left))
    {
        throw new Error('Geneograph PNG has no measurable content.');
    }
    bounds.left = Math.floor(bounds.left);
    bounds.top = Math.floor(bounds.top);
    bounds.right = Math.ceil(bounds.right);
    bounds.bottom = Math.ceil(bounds.bottom);
    return bounds;
}

async function geneoPngLoadDirectImages(requiredPhotos)
{
    const loaded = new Map();
    if (!requiredPhotos?.size) return loaded;
    await Promise.all([...requiredPhotos].map(async ([rawSource, label]) =>
    {
        const key = String(rawSource);
        if (loaded.has(key)) return;
        const image = await geneoPngLoadImage(key, label);
        loaded.set(key, image);
    }));
    return loaded;
}

function geneoPngDrawSvgStroke(context, stroke)
{
    if (!stroke?.path) return;
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width || 2;
    const dash = stroke.dash
        ? String(stroke.dash).trim().split(/\s+/).map(Number).filter(value => value > 0)
        : [];
    context.setLineDash?.(dash);
    if (typeof Path2D === 'function')
    {
        context.stroke(stroke.canvasPath ??= new Path2D(stroke.path));
    }
    else if (typeof context.beginPath === 'function')
    {
        const tokens = String(stroke.path).match(/[MLQ]|-?[\d.]+(?:e[+-]?\d+)?/gi) || [];
        context.beginPath();
        let index = 0;
        while (index < tokens.length)
        {
            const cmd = tokens[index++];
            if (cmd === 'M') context.moveTo?.(Number(tokens[index++]), Number(tokens[index++]));
            else if (cmd === 'L') context.lineTo?.(Number(tokens[index++]), Number(tokens[index++]));
            else if (cmd === 'Q')
            {
                context.quadraticCurveTo?.(
                    Number(tokens[index++]),
                    Number(tokens[index++]),
                    Number(tokens[index++]),
                    Number(tokens[index++])
                );
            }
        }
        context.stroke();
    }
    if (stroke.arrows?.length && typeof context.beginPath === 'function')
    {
        const width = stroke.width || 2;
        const arrowLength = width * 5;
        const arrowHalfWidth = width * 2.5;
        context.fillStyle = stroke.color;
        for (const arrow of stroke.arrows)
        {
            const baseX = arrow.x - arrow.ux * arrowLength;
            const baseY = arrow.y - arrow.uy * arrowLength;
            const perpX = -arrow.uy * arrowHalfWidth;
            const perpY = arrow.ux * arrowHalfWidth;
            context.beginPath();
            context.moveTo(arrow.x, arrow.y);
            context.lineTo(baseX + perpX, baseY + perpY);
            context.lineTo(baseX - perpX, baseY - perpY);
            context.closePath();
            context.fill();
        }
    }
    context.restore();
}

function geneoPngDrawRelationshipDate(context, dateLabel, uiPalette)
{
    const text = dateLabel?.text;
    const midpoint = dateLabel?.midpoint;
    if (!text || !midpoint) return;
    const width = Math.max(72, Math.min(260, text.length * 7 + 20));
    const height = 24;
    const x = midpoint.x - width / 2;
    const y = midpoint.y - 18 - height / 2 - 1;
    context.save();
    context.fillStyle = uiPalette?.getPropertyValue?.('--gg-panel')?.trim() || '#ffffff';
    context.strokeStyle = uiPalette?.getPropertyValue?.('--gg-primary')?.trim() || '#2b7a58';
    context.lineWidth = 1;
    context.setLineDash?.([]);
    context.beginPath?.();
    if (typeof context.roundRect === 'function') context.roundRect(x, y, width, height, 4);
    else context.rect?.(x, y, width, height);
    context.fill?.();
    context.stroke?.();
    context.fillStyle = uiPalette?.getPropertyValue?.('--gg-text')?.trim() || '#1a1a1a';
    context.font = `800 12px ${GENEO_EXPORT_FONT_STACK}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText?.(text, midpoint.x, y + height / 2, width - 12);
    context.restore();
}

function geneoPngDrawImageNode(context, node, descriptor, board, loadedImages)
{
    const source = typeof resolveGeneographImageSource === 'function'
        ? resolveGeneographImageSource(node, { board, diagram: board.diagram })
        : null;
    const img = source?.available && source.photo?.src
        ? loadedImages?.get(String(source.photo.src))
        : null;
    if (!img) return;
    const crop = node.imageCrop;
    const naturalWidth = source.width || img.naturalWidth || node.width;
    const naturalHeight = source.height || img.naturalHeight || node.height;
    const metrics = crop && naturalWidth > 0 && naturalHeight > 0 && typeof geneoImageCropMetrics === 'function'
        ? geneoImageCropMetrics(node, { width: naturalWidth, height: naturalHeight }, crop)
        : null;
    const opacity = typeof geneoNumber === 'function'
        ? geneoNumber(node.appearance?.imageOpacity, 100, 0, 100) / 100
        : 1;
    context.save();
    context.beginPath?.();
    if (typeof context.roundRect === 'function')
    {
        context.roundRect(node.x, node.y, node.width, node.height, descriptor?.radius || 0);
    }
    else
    {
        context.rect?.(node.x, node.y, node.width, node.height);
    }
    context.clip?.();
    context.globalAlpha = opacity;
    if (metrics)
    {
        const drawW = metrics.width * metrics.zoom;
        const drawH = metrics.height * metrics.zoom;
        const drawX = node.x + (node.width - drawW) / 2 + metrics.x * node.width;
        const drawY = node.y + (node.height - drawH) / 2 + metrics.y * node.height;
        context.drawImage?.(img, drawX, drawY, drawW, drawH);
    }
    else if (naturalWidth > 0 && naturalHeight > 0)
    {
        const ratio = Math.max(node.width / naturalWidth, node.height / naturalHeight);
        const drawW = naturalWidth * ratio;
        const drawH = naturalHeight * ratio;
        context.drawImage?.(
            img,
            node.x + (node.width - drawW) / 2,
            node.y + (node.height - drawH) / 2,
            drawW,
            drawH
        );
    }
    else
    {
        context.drawImage?.(img, node.x, node.y, node.width, node.height);
    }
    context.restore();
}

function geneoPngDrawDirectNode(context, node, board, personById, scale, descriptor, loadedImages, paintState, textLayers = new Map())
{
    const person = node.personId ? personById.get(node.personId) : null;
    const info = descriptor || (typeof geneoCardPaintDescriptor === 'function'
        ? geneoCardPaintDescriptor(node, person, board.diagram)
        : null);
    for (const shadow of geneoExportShadow(node, info)) geneoPngPaintSvg(context, shadow);
    const textLayer = textLayers.get(node.id);
    if (textLayer)
    {
        geneoPngPaintSvg(context, textLayer.layer, textLayer.clips);
        return;
    }
    if (typeof geneoDrawFallbackCard === 'function')
    {
        geneoDrawFallbackCard(context, node, Math.max(scale, 0.65), 'full', false, '',
            person, board.diagram, node.type === 'image' ? { ...info, titleLine: '' } : info, paintState);
    }
    if (node.type === 'image')
    {
        geneoPngDrawImageNode(context, node, info, board, loadedImages);
    }
    else if (node.type === 'person' && info?.personInfo?.showPhoto && person && loadedImages?.size)
    {
        const avatar = geneoPersonAvatarModel(person, board);
        const photo = avatar.photo;
        const img = photo?.src ? loadedImages.get(String(photo.src)) : null;
        if (img && info.personInfo.avatarSize > 0)
        {
            const { avatarX, avatarY, avatarSize, avatarHeight, avatarRadius, avatarCorners } = info.personInfo;
            const avatarW = avatarSize;
            const avatarH = avatarHeight || avatarSize;
            const source = geneoAvatarSourceRect(avatar, img.naturalWidth || avatarW, img.naturalHeight || avatarH, avatarW / avatarH);
            context.save();
            context.beginPath?.();
            if (typeof context.roundRect === 'function')
            {
                context.roundRect(avatarX, avatarY, avatarW, avatarH, avatarCorners || avatarRadius);
            }
            else
            {
                context.rect?.(avatarX, avatarY, avatarW, avatarH);
            }
            context.clip?.();
            context.drawImage?.(img, source.x, source.y, source.width, source.height, avatarX, avatarY, avatarW, avatarH);
            context.restore();
        }
    }
}

// Large canvases skip the full page layout, except for items made of text: notes, places and
// group titles keep their own sizes, wrapping and formatting. `project` receives each item's
// element with the origin that turns its screen position into canvas coordinates.
async function geneoExportTextItems(nodes, project)
{
    const items = nodes.filter(node => ['sticky', 'text', 'place', 'panel'].includes(node.type));
    if (!items.length) return project(new Map(), null);
    const bounds = geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(selectedGeneographDiagram());
    const host = document.createElement('div');
    host.className = 'geneo-export-host';
    host.setAttribute('aria-hidden', 'true');
    const stage = geneoPngBuildStage(items, bounds, { connectors: false });
    host.append(stage);
    document.body.append(host);
    try
    {
        await loadGeneographElementFonts(host);
        const rect = stage.getBoundingClientRect();
        const origin = { left: rect.left - bounds.left, top: rect.top - bounds.top };
        const elements = new Map([...stage.children].map(element => [element.dataset.geneoNode, element]));
        await project(elements, origin);
    }
    finally
    {
        host.remove();
    }
}

// Each text item as drawing elements in canvas coordinates, painted in its turn.
async function geneoPngTextLayers(nodes)
{
    const layers = new Map();
    await geneoExportTextItems(nodes, async (elements, origin) =>
    {
        for (const [id, element] of elements)
        {
            const layer = geneoSvgElement('g');
            const clips = geneoSvgElement('defs');
            geneoSvgProjectElement(layer, element, origin, clips);
            layers.set(id, { layer, clips });
        }
    });
    return layers;
}

function geneoPngSvgPath(element)
{
    const number = name => parseFloat(element.getAttribute(name)) || 0;
    const path = new Path2D(element.localName === 'path' ? element.getAttribute('d') : undefined);
    if (element.localName === 'rect') path.roundRect(number('x'), number('y'), number('width'), number('height'), number('rx'));
    else if (element.localName === 'circle') path.arc(number('cx'), number('cy'), number('r'), 0, Math.PI * 2);
    else if (element.localName === 'ellipse')
        path.ellipse(number('cx'), number('cy'), number('rx'), number('ry'), 0, 0, Math.PI * 2);
    else if (element.localName === 'line')
    {
        path.moveTo(number('x1'), number('y1'));
        path.lineTo(number('x2'), number('y2'));
    }
    else if (/^poly/.test(element.localName))
    {
        const points = element.getAttribute('points').trim().split(/[\s,]+/).map(Number);
        for (let index = 0; index < points.length; index += 2) path.lineTo(points[index], points[index + 1]);
        if (element.localName === 'polygon') path.closePath();
    }
    return path;
}

// Paints the drawing elements that exports make, without loading them as a picture.
function geneoPngPaintSvg(context, element, clips)
{
    const number = (name, fallback = 0) => parseFloat(element.getAttribute(name) ?? fallback);
    context.save();
    context.globalAlpha *= number('opacity', 1);
    const clip = /#([\w-]+)/.exec(element.getAttribute('clip-path'))?.[1];
    if (clip) context.clip(geneoPngSvgPath([...clips.children].find(({ id }) => id === clip).firstElementChild));
    if (element.localName === 'text') geneoPngPaintSvgText(context, element, number);
    else if (element.localName === 'g' || element.localName === 'svg')
    {
        const [left, top, width, height] = (element.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
        if (element.localName === 'svg') context.translate(number('x'), number('y'));
        if (height)
        {
            context.scale(number('width') / width, number('height') / height);
            context.translate(-left, -top);
        }
        for (const child of element.children) geneoPngPaintSvg(context, child, clips);
    }
    else
    {
        const path = geneoPngSvgPath(element);
        const alpha = context.globalAlpha;
        const fill = element.getAttribute('fill') || '#000000';
        const stroke = element.getAttribute('stroke') || 'none';
        if (fill !== 'none')
        {
            context.globalAlpha = alpha * number('fill-opacity', 1);
            const gradient = /^url\(#([\w-]+)\)$/.exec(fill)?.[1];
            context.fillStyle = gradient ? geneoPngGradient(context, [...clips.children].find(({ id }) => id === gradient)) : fill;
            context.fill(path);
        }
        if (stroke !== 'none' && number('stroke-width', 1))
        {
            context.globalAlpha = alpha * number('stroke-opacity', 1);
            context.strokeStyle = stroke;
            context.lineWidth = number('stroke-width', 1);
            context.lineCap = element.getAttribute('stroke-linecap') || 'butt';
            context.lineJoin = element.getAttribute('stroke-linejoin') || 'miter';
            context.setLineDash((element.getAttribute('stroke-dasharray') || '').match(/[\d.]+/g)?.map(Number) || []);
            context.stroke(path);
        }
    }
    context.restore();
}

function geneoPngGradient(context, element)
{
    const number = name => parseFloat(element.getAttribute(name)) || 0;
    const gradient = context.createLinearGradient(number('x1'), number('y1'), number('x2'), number('y2'));
    for (const stop of element.children) gradient.addColorStop(parseFloat(stop.getAttribute('offset')), stop.getAttribute('stop-color'));
    return gradient;
}

function geneoPngPaintSvgText(context, element, number)
{
    const size = number('font-size', 16);
    const spacing = element.getAttribute('letter-spacing') || '';
    const value = element.textContent;
    context.font = `${element.getAttribute('font-style') || 'normal'} ${element.getAttribute('font-weight') || 400} ${size}px ${element.getAttribute('font-family')}`;
    context.letterSpacing = /px$/.test(spacing) ? spacing : '0px';
    context.textAlign = { middle: 'center', end: 'right' }[element.getAttribute('text-anchor')] || 'left';
    context.textBaseline = 'alphabetic';
    context.fillStyle = element.getAttribute('fill');
    const metrics = context.measureText(value);
    const x = number('x');
    const y = number('y') + (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
    context.fillText(value, x, y);
    for (const { offset, height } of geneoTextDecorations(element.getAttribute('text-decoration'), size))
        context.fillRect(x, y + offset, metrics.width, height);
}

// Underline and strikethrough as bars measured from the baseline.
function geneoTextDecorations(decoration, size)
{
    return (decoration || '').split(' ').flatMap(line => line === 'underline' || line === 'line-through'
        ? [{ offset: line === 'underline' ? size * 0.12 : -size * 0.3, height: Math.max(1, size / 15) }] : []);
}

function geneoPngRenderDirectCanvas({
    board,
    visibleNodes,
    connectorEntries = [],
    worldOriginX,
    worldOriginY,
    boardWidth,
    boardHeight,
    scale,
    loadedImages = new Map(),
    textLayers = new Map(),
    canvasWidth = 0,
    canvasHeight = 0,
    offsetX = 0,
    offsetY = 0
})
{
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth || Math.max(1, Math.ceil(boardWidth * scale));
    canvas.height = canvasHeight || Math.max(1, Math.ceil(boardHeight * scale));
    if (!canvas.width || !canvas.height) throw new Error('PNG canvas allocation failed.');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas drawing is unavailable.');

    context.setTransform(scale, 0, 0, scale, offsetX - worldOriginX * scale, offsetY - worldOriginY * scale);
    const personById = new Map((board.diagram.people || []).map(person => [person.id, person]));
    const paintState = { lastFont: '' };
    const uiPalette = typeof getComputedStyle === 'function' && typeof document !== 'undefined' && document.documentElement
        ? getComputedStyle(document.documentElement)
        : null;
    for (const { node, entry } of geneoPaintSequence(board.diagram, visibleNodes, connectorEntries))
    {
        if (node)
        {
            geneoPngDrawDirectNode(context, node, board, personById, scale, null, loadedImages, paintState, textLayers);
            continue;
        }
        const stroke = entry.exportStroke || entry.stroke;
        if (stroke) geneoPngDrawSvgStroke(context, stroke);
        if (entry.dateLabel) geneoPngDrawRelationshipDate(context, entry.dateLabel, uiPalette);
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    return canvas;
}

function geneoPngUsesDirectCanvas(board, nodes)
{
    return nodes.length > GENEO_PNG_DIRECT_NODE_THRESHOLD
        || (board.diagram.connections || []).filter(geneoConnectionEffectiveVisible).length
            > GENEO_PNG_DIRECT_EDGE_THRESHOLD;
}

const GENEO_SVG_NS = 'http://www.w3.org/2000/svg';

function geneoSvgElement(tag, attributes = {}, content)
{
    const element = document.createElementNS(GENEO_SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes))
    {
        if (value === '' || value == null) continue;
        if (name === 'xml:space') element.setAttributeNS('http://www.w3.org/XML/1998/namespace', name, value);
        else element.setAttribute(name, value);
    }
    if (content != null) element.textContent = content;
    return element;
}

function geneoSvgCopyGeometry(source)
{
    const tag = source.localName;
    if (!/^(svg|g|defs|marker|clipPath|path|rect|circle|ellipse|line|polyline|polygon|text|tspan)$/.test(tag)) return null;
    const attributes = {};
    for (const name of ['id', 'viewBox', 'preserveAspectRatio', 'x', 'y', 'x1', 'x2', 'y1', 'y2',
        'width', 'height', 'd', 'points', 'r', 'rx', 'ry', 'cx', 'cy', 'transform', 'markerWidth', 'markerHeight',
        'markerUnits', 'refX', 'refY', 'orient', 'text-anchor', 'dominant-baseline', 'clip-path',
        'marker-start', 'marker-mid', 'marker-end'])
    {
        const value = source.getAttribute(name);
        if (value && (!/^(clip-path|marker-)/.test(name) || /^url\(#geneo-png-\d+\)$/.test(value)))
            attributes[name] = value;
    }
    const style = getComputedStyle(source);
    for (const property of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
        'stroke-dasharray', 'fill-opacity', 'stroke-opacity', 'opacity', 'font-family', 'font-size',
        'font-weight', 'font-style', 'text-anchor', 'dominant-baseline'])
    {
        const value = style.getPropertyValue(property);
        if (value && !/url\s*\(/i.test(value)) attributes[property] = value;
    }
    const element = geneoSvgElement(tag, attributes);
    for (const child of source.childNodes)
    {
        if (child.nodeType === 1)
        {
            const copy = geneoSvgCopyGeometry(child);
            if (copy) element.append(copy);
        }
        else if (child.nodeType === 3 && (tag === 'text' || tag === 'tspan')) element.append(child.textContent);
    }
    return element;
}

function geneoSvgRasterSource(source)
{
    if (!/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/]+=*$/i.test(source))
        throw geneoPngAssetError('board image', 'embed');
    return source;
}

// `words` writes every word separately, which keeps justified lines in place.
function geneoSvgText(parent, node, origin, { decoration, words = false } = {})
{
    const value = node.textContent;
    if (!value.trim()) return;
    const style = getComputedStyle(node.parentElement);
    const range = document.createRange();
    const textStyle = {
        fill: style.color, 'font-family': style.fontFamily, 'font-size': style.fontSize,
        'font-weight': style.fontWeight, 'font-style': style.fontStyle,
        'letter-spacing': style.letterSpacing, 'text-decoration': decoration ?? style.textDecorationLine,
        'dominant-baseline': 'central', 'xml:space': 'preserve'
    };
    const flush = (start, end, rect) =>
    {
        if (!rect || end <= start) return;
        parent.append(geneoSvgElement('text', {
            ...textStyle, x: rect.left - origin.left, y: rect.top - origin.top + rect.height / 2
        }, value.slice(start, end).replace(/\s+/g, style.whiteSpace.startsWith('pre') ? '$&' : ' ')));
    };
    let start = 0;
    let line;
    for (let index = 0; index < value.length; index++)
    {
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        const rect = range.getBoundingClientRect();
        if (!rect.width) continue;
        if (line && (Math.abs(line.top - rect.top) > 1 || words && /\s/.test(value[index - 1])))
        {
            flush(start, index, line);
            start = index;
            line = null;
        }
        if (!line)
        {
            // Collapsed leading whitespace takes no space on the canvas, so it is not exported.
            line = rect;
            start = index;
        }
    }
    flush(start, value.length, line);
}

function geneoSvgClip(clips, rect)
{
    const id = 'geneo-export-clip-' + clips.childElementCount;
    const clip = geneoSvgElement('clipPath', { id });
    clip.append(geneoSvgElement('rect', rect));
    clips.append(clip);
    return id;
}

// `links`, when given, collects where the links in notes are.
function geneoSvgProjectElement(parent, source, origin, clips, links = [])
{
    const style = getComputedStyle(source);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return;
    const rect = source.getBoundingClientRect();
    const box = { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height };
    if (source.namespaceURI === GENEO_SVG_NS)
    {
        const geometry = geneoSvgCopyGeometry(source);
        if (!geometry) return;
        for (const [name, value] of Object.entries(box)) geometry.setAttribute(name, value);
        geometry.setAttribute('overflow', 'visible');
        parent.append(geometry);
        return;
    }
    if (source.matches('.geneo-rich-text-copy:not(.is-plain)') && rect.width && rect.height)
    {
        const group = geneoSvgElement('g', { 'clip-path': `url(#${geneoSvgClip(clips, box)})` });
        parent.append(group);
        geneoSvgProjectRichText(group, source, origin);
        links.push(...geneoExportNoteLinks(source, origin));
        return;
    }
    if (Number(style.opacity) < 1)
    {
        const group = geneoSvgElement('g', { opacity: style.opacity });
        parent.append(group);
        parent = group;
    }
    const radius = Math.max(0, parseFloat(style.borderTopLeftRadius) || 0);
    const stroke = parseFloat(style.borderTopWidth) || 0;
    if (rect.width && rect.height && (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || stroke))
    {
        parent.append(geneoSvgElement('rect', {
            ...box, rx: radius, fill: style.backgroundColor,
            stroke: stroke ? style.borderTopColor : 'none', 'stroke-width': stroke,
            'stroke-dasharray': geneoStrokeDash(style.borderTopStyle, stroke).join(' ')
        }));
    }
    if (rect.width && rect.height && (style.overflowX === 'hidden' || style.overflowX === 'clip' || radius && source.localName === 'img'))
    {
        const group = geneoSvgElement('g', { 'clip-path': `url(#${geneoSvgClip(clips, { ...box, rx: radius })})` });
        parent.append(group);
        parent = group;
    }
    if (source.localName === 'img')
    {
        const fit = style.objectFit === 'cover' ? 'xMidYMid slice'
            : style.objectFit === 'contain' ? 'xMidYMid meet' : 'none';
        parent.append(geneoSvgElement('image', { ...box, href: geneoSvgRasterSource(source.src), preserveAspectRatio: fit }));
        return;
    }
    for (const child of source.childNodes)
    {
        if (child.nodeType === 1) geneoSvgProjectElement(parent, child, origin, clips, links);
        else if (child.nodeType === 3) geneoSvgText(parent, child, origin);
    }
}

// The visible area of every link in a note, one for each line it covers.
function geneoExportNoteLinks(copy, origin)
{
    const box = copy.getBoundingClientRect();
    return [...copy.querySelectorAll('a[href]')].flatMap(link => [...link.getClientRects()].flatMap(rect =>
    {
        const left = Math.max(rect.left, box.left), top = Math.max(rect.top, box.top);
        const width = Math.min(rect.right, box.right) - left, height = Math.min(rect.bottom, box.bottom) - top;
        return width > 0 && height > 0 ? [{ url: link.href, x: left - origin.left, y: top - origin.top, width, height }] : [];
    }));
}

// Headings, lists, quotes and inline styles of a formatted note as text and shapes.
function geneoSvgProjectRichText(parent, copy, origin)
{
    const draw = (tag, attributes, content) => parent.append(geneoSvgElement(tag, attributes, content));
    const firstLine = element =>
    {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()].find(rect => rect.width && rect.height);
    };
    const marker = (item, style) =>
    {
        const line = firstLine(item);
        const size = parseFloat(style.fontSize);
        const box = item.getBoundingClientRect();
        const left = (line?.left ?? box.left) - origin.left;
        const middle = (line ? line.top + line.height / 2 : box.top + box.height / 2) - origin.top;
        if (item.parentElement.localName === 'ol')
            draw('text', {
                x: left - size * 0.28, y: middle, 'text-anchor': 'end', 'dominant-baseline': 'central', fill: style.color,
                'font-family': style.fontFamily, 'font-size': style.fontSize, 'font-weight': style.fontWeight
            }, `${[...item.parentElement.children].indexOf(item) + 1}.`);
        else draw('circle', { cx: left - size * 0.65, cy: middle + size * 0.06, r: size * 0.17, fill: style.color });
    };
    const visit = (element, decorations) =>
    {
        const style = getComputedStyle(element);
        if (style.display === 'none') return;
        if (element.namespaceURI === GENEO_SVG_NS)
        {
            const geometry = geneoSvgCopyGeometry(element);
            if (!geometry) return;
            const rect = element.getBoundingClientRect();
            for (const [name, value] of [['x', rect.left - origin.left], ['y', rect.top - origin.top], ['width', rect.width], ['height', rect.height]])
                geometry.setAttribute(name, value);
            const opacity = Number(getComputedStyle(element.parentElement).opacity);
            const group = geneoSvgElement('g', { opacity: opacity < 1 ? opacity : '' });
            group.append(geometry);
            parent.append(group);
            return;
        }
        if (element !== copy && style.backgroundColor !== 'rgba(0, 0, 0, 0)')
            for (const rect of element.getClientRects())
                draw('rect', { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height, fill: style.backgroundColor });
        if (element.localName === 'blockquote')
        {
            const rect = element.getBoundingClientRect();
            draw('rect', {
                x: rect.left - origin.left, y: rect.top - origin.top,
                width: parseFloat(style.borderLeftWidth) || 0, height: rect.height, fill: style.borderLeftColor
            });
        }
        if (element.localName === 'li') marker(element, style);
        const lines = new Set(decorations);
        style.textDecorationLine.split(' ').filter(line => line !== 'none').forEach(line => lines.add(line));
        for (const child of element.childNodes)
        {
            if (child.nodeType === 1) visit(child, lines);
            else if (child.nodeType === 3)
                geneoSvgText(parent, child, origin, { decoration: [...lines].join(' '), words: style.textAlign === 'justify' });
        }
    };
    visit(copy, new Set());
}

function geneoExportFilename(board, extension)
{
    return geneoPngFilename(geneoBoardDisplayTitle(board)).replace(/\.png$/, `.${extension}`);
}

function geneoDownloadVisualExport(blob, filename)
{
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    try
    {
        document.body.appendChild(link);
        link.click();
    }
    finally
    {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
}

async function geneoSvgDirectPhotoHref(src, label, dataUrlCache)
{
    const key = String(src || '');
    if (dataUrlCache.has(key)) return dataUrlCache.get(key);
    let safe;
    try
    {
        safe = geneoSvgRasterSource(key);
    }
    catch
    {
        safe = geneoSvgRasterSource(await geneoPngEmbedImage(key, label));
    }
    dataUrlCache.set(key, safe);
    return safe;
}

function geneoSvgDrawingPath(points)
{
    const [first, ...rest] = points || [];
    if (!first) return '';
    let path = `M ${first.x} ${first.y}`;
    for (let index = 0; index < rest.length - 1; index++)
    {
        const point = rest[index], next = rest[index + 1];
        path += ` Q ${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`;
    }
    if (rest.length)
    {
        const last = rest.at(-1);
        path += ` L ${last.x} ${last.y}`;
    }
    return path;
}

function geneoSvgShapeElement(node, info)
{
    const { x, y, width, height } = node;
    const stroke = info.strokeEnabled ? info.strokeColor : 'none';
    const baseAttrs = {
        fill: info.fillColor,
        stroke,
        'stroke-width': info.strokeEnabled ? info.strokeWidth : '',
        ...(info.strokeEnabled && info.dash?.length ? { 'stroke-dasharray': info.dash.join(' '), 'stroke-linecap': 'round' } : {})
    };
    const shape = info.shape;
    if (shape === 'ellipse')
    {
        return geneoSvgElement('ellipse', {
            ...baseAttrs,
            cx: x + width / 2,
            cy: y + height / 2,
            rx: width / 2,
            ry: height / 2
        });
    }
    if (shape === 'diamond' || shape === 'triangle' || shape === 'hexagon')
    {
        const vertices = shape === 'diamond' ? [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]
            : shape === 'triangle' ? [[0.5, 0], [1, 1], [0, 1]]
                : [[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]];
        return geneoSvgElement('polygon', {
            ...baseAttrs,
            points: vertices.map(([px, py]) => `${x + width * px},${y + height * py}`).join(' ')
        });
    }
    return geneoSvgElement('rect', {
        ...baseAttrs,
        x, y, width, height,
        rx: info.radius || 0
    });
}

// The canvas's dots or grid over an area, as one small path. `origin` is the canvas position of the area's zero point.
// Drawn in the same ink as the canvas pattern, which contrasts with the background paint.
function geneoExportPattern(kind, { x, y, width, height }, origin = { left: 0, top: 0 }, backgroundPaint = null)
{
    if (kind !== 'dots' && kind !== 'grid') return null;
    // Stylesheet dots and lines start at the grid point, so their middle is half a pixel in.
    const first = (value, offset) => Math.ceil((value + offset - 0.5) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE + 0.5 - offset;
    const firstRow = first(y, origin.top), firstColumn = first(x, origin.left);
    const rows = [], columns = [];
    for (let top = firstRow; top < y + height; top += GENEO_GRID_SIZE)
        rows.push(`M${kind === 'dots' ? firstColumn : x} ${top}H${x + width}`);
    if (kind === 'grid')
        for (let left = firstColumn; left < x + width; left += GENEO_GRID_SIZE) columns.push(`M${left} ${y}V${y + height}`);
    return geneoSvgElement('path', {
        d: [...rows, ...columns].join(''), fill: 'none',
        stroke: geneoCanvasPatternInk(backgroundPaint),
        ...(kind === 'grid' ? { 'stroke-width': 1, 'stroke-opacity': 0.1 }
            : { 'stroke-width': 1.25, 'stroke-opacity': 0.16, 'stroke-linecap': 'round', 'stroke-dasharray': `0 ${GENEO_GRID_SIZE}` })
    });
}

// The paper an export is drawn on (#945): the canvas color as it shows on
// screen, white, or none for a transparent PNG or SVG.
const GENEO_EXPORT_BACKGROUNDS = Object.freeze(['canvas', 'white', 'transparent']);
const GENEO_EXPORT_WHITE_PAINT = Object.freeze({ color: '#FFFFFF', opacity: 100, enabled: true });

function geneoExportBackgroundPaint(board, background)
{
    return background === 'white' ? GENEO_EXPORT_WHITE_PAINT
        : background === 'transparent' ? null : board.diagram.canvas.backgroundPaint;
}

// The pattern keeps the ink of the paper it is on; on no paper, that of the canvas.
function geneoExportPatternPath(board, background, area, origin)
{
    return geneoExportPattern(board.diagram.canvas.backgroundPattern, area, origin,
        geneoExportBackgroundPaint(board, background) || board.diagram.canvas.backgroundPaint);
}

// The soft layers that the canvas paints under an item with a shadow.
function geneoExportShadow(node, info)
{
    if (!info?.shadowEnabled || node.type === 'drawing' || /^transparent$|, 0\)$/.test(info.fillColor)) return [];
    return GENEO_SHADOW_LAYERS.map(([offset, spread, opacity]) =>
    {
        const element = geneoSvgShapeElement(
            { x: node.x - spread, y: node.y + offset - spread, width: node.width + spread * 2, height: node.height + spread * 2 },
            { shape: info.shape, radius: info.radius + spread / 2, fillColor: '#000000' });
        element.setAttribute('fill-opacity', opacity);
        return element;
    });
}

async function geneoSvgRenderDirectBoard({
    svg,
    clips,
    board,
    visibleNodes,
    connectorEntries = [],
    elements,
    origin
})
{
    const personById = new Map((board.diagram.people || []).map(person => [person.id, person]));
    const dataUrlCache = new Map();
    const drawNode = async node =>
    {
        const person = node.personId ? personById.get(node.personId) : null;
        const info = typeof geneoCardPaintDescriptor === 'function'
            ? geneoCardPaintDescriptor(node, person, board.diagram)
            : null;
        if (!info) return;
        const element = elements.get(node.id);
        if (element)
        {
            svg.append(...geneoExportShadow(node, info));
            geneoSvgProjectElement(svg, element, origin, clips);
            return;
        }
        if (node.type === 'drawing')
        {
            const d = geneoSvgDrawingPath(info.drawingPoints);
            if (!d) return;
            svg.append(geneoSvgElement('path', {
                d,
                fill: 'none',
                stroke: info.strokeColor,
                'stroke-width': info.strokeWidth || 2,
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                'stroke-dasharray': info.dash?.length ? info.dash.join(' ') : ''
            }));
            return;
        }
        svg.append(...geneoExportShadow(node, info), geneoSvgShapeElement(node, info));
        if (node.type === 'shape') return;

        if (node.type === 'image')
        {
            const source = typeof resolveGeneographImageSource === 'function'
                ? resolveGeneographImageSource(node, { board, diagram: board.diagram })
                : null;
            if (!source?.available || !source.photo?.src) return;
            const href = await geneoSvgDirectPhotoHref(source.photo.src, `image object ${node.id}`, dataUrlCache);
            const clipId = 'geneo-export-clip-' + clips.childElementCount;
            const clip = geneoSvgElement('clipPath', { id: clipId });
            clip.append(geneoSvgElement('rect', {
                x: node.x, y: node.y, width: node.width, height: node.height, rx: info.radius || 0
            }));
            clips.append(clip);
            const opacity = typeof geneoNumber === 'function'
                ? geneoNumber(node.appearance?.imageOpacity, 100, 0, 100) / 100
                : 1;
            const natW = source.width || source.photo.width || node.width;
            const natH = source.height || source.photo.height || node.height;
            const crop = node.imageCrop;
            const metrics = crop && natW > 0 && natH > 0 && typeof geneoImageCropMetrics === 'function'
                ? geneoImageCropMetrics(node, { width: natW, height: natH }, crop)
                : null;
            let drawX = node.x, drawY = node.y, drawW = node.width, drawH = node.height;
            if (metrics)
            {
                drawW = metrics.width * metrics.zoom;
                drawH = metrics.height * metrics.zoom;
                drawX = node.x + (node.width - drawW) / 2 + metrics.x * node.width;
                drawY = node.y + (node.height - drawH) / 2 + metrics.y * node.height;
            }
            else if (natW > 0 && natH > 0)
            {
                const ratio = Math.max(node.width / natW, node.height / natH);
                drawW = natW * ratio;
                drawH = natH * ratio;
                drawX = node.x + (node.width - drawW) / 2;
                drawY = node.y + (node.height - drawH) / 2;
            }
            svg.append(geneoSvgElement('image', {
                x: drawX, y: drawY, width: drawW, height: drawH,
                href,
                preserveAspectRatio: 'none',
                opacity: opacity < 1 ? opacity : '',
                'clip-path': `url(#${clipId})`
            }));
            return;
        }

        if (node.type === 'person' && info.personInfo)
        {
            const pi = info.personInfo;
            if (pi.showPhoto && pi.avatarSize > 0)
            {
                const avatarW = pi.avatarSize;
                const avatarH = pi.avatarHeight || pi.avatarSize;
                const makeAvatarShape = (extra = {}) =>
                {
                    if (Array.isArray(pi.avatarCorners) && pi.avatarCorners.length === 4 && pi.avatarCorners.some(r => r > 0))
                    {
                        const maxR = Math.min(avatarW, avatarH) / 2;
                        const [tl, tr, br, bl] = pi.avatarCorners.map(r => Math.max(0, Math.min(maxR, Number(r) || 0)));
                        const x0 = pi.avatarX, y0 = pi.avatarY, x1 = x0 + avatarW, y1 = y0 + avatarH;
                        const d = `M ${x0 + tl} ${y0} H ${x1 - tr}`
                            + (tr ? ` Q ${x1} ${y0} ${x1} ${y0 + tr}` : '')
                            + ` V ${y1 - br}`
                            + (br ? ` Q ${x1} ${y1} ${x1 - br} ${y1}` : '')
                            + ` H ${x0 + bl}`
                            + (bl ? ` Q ${x0} ${y1} ${x0} ${y1 - bl}` : '')
                            + ` V ${y0 + tl}`
                            + (tl ? ` Q ${x0} ${y0} ${x0 + tl} ${y0}` : '') + ' Z';
                        return geneoSvgElement('path', { d, ...extra });
                    }
                    return geneoSvgElement('rect', {
                        x: pi.avatarX, y: pi.avatarY, width: avatarW, height: avatarH, rx: pi.avatarRadius, ...extra
                    });
                };
                const avatar = geneoPersonAvatarModel(person, board);
                const photo = avatar.photo;
                if (photo?.src && !photo.deletedAt)
                {
                    const href = await geneoSvgDirectPhotoHref(photo.src, `person ${node.id}`, dataUrlCache);
                    const clipId = 'geneo-export-clip-' + clips.childElementCount;
                    const clip = geneoSvgElement('clipPath', { id: clipId });
                    clip.append(makeAvatarShape());
                    clips.append(clip);
                    // The nested viewport shows the face region or crop, as the card does.
                    const width = Number(photo.width), height = Number(photo.height);
                    const source = width > 0 && height > 0 ? geneoAvatarSourceRect(avatar, width, height, avatarW / avatarH) : null;
                    const view = geneoSvgElement('svg', {
                        x: pi.avatarX, y: pi.avatarY, width: avatarW, height: avatarH,
                        ...(source ? { viewBox: `${source.x} ${source.y} ${source.width} ${source.height}` } : {}),
                        preserveAspectRatio: source ? 'none' : 'xMidYMid slice'
                    });
                    view.append(geneoSvgElement('image', source ? { width, height, href, preserveAspectRatio: 'none' }
                        : { width: '100%', height: '100%', href, preserveAspectRatio: 'xMidYMid slice' }));
                    const group = geneoSvgElement('g', { 'clip-path': `url(#${clipId})` });
                    group.append(view);
                    svg.append(group);
                }
                else
                {
                    svg.append(makeAvatarShape({ fill: pi.avatarFill, stroke: pi.avatarLine, 'stroke-width': 1.5 }));
                    const initSize = /(\d+(?:\.\d+)?)px/.exec(pi.initialsFont)?.[1] || Math.max(10, Math.min(avatarW, avatarH) * 0.36);
                    svg.append(geneoSvgElement('text', {
                        x: pi.avatarX + avatarW / 2,
                        y: pi.avatarY + avatarH / 2,
                        fill: pi.avatarInk,
                        'font-family': GENEO_EXPORT_FONT_STACK,
                        'font-size': initSize,
                        'font-weight': pi.initialsWeight || 650,
                        'text-anchor': 'middle',
                        'dominant-baseline': 'central'
                    }, pi.initials));
                }
            }
            if (pi.occurrence)
            {
                const badge = pi.occurrence;
                svg.append(geneoSvgElement('rect', { x: badge.x, y: badge.y, width: badge.width, height: badge.height,
                    rx: badge.height / 2, fill: badge.fill, stroke: badge.line, 'stroke-width': 1.5 }));
                svg.append(geneoSvgElement('text', { x: badge.x + badge.width / 2, y: badge.y + badge.height / 2,
                    fill: badge.ink, 'font-family': GENEO_EXPORT_FONT_STACK, 'font-size': badge.size,
                    'font-weight': 600, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, badge.text));
            }
            if (pi.divider)
            {
                svg.append(geneoSvgElement('line', {
                    x1: pi.divider.x1, y1: pi.divider.y, x2: pi.divider.x2, y2: pi.divider.y,
                    stroke: pi.divider.color, 'stroke-width': 1
                }));
            }
            if (pi.chartRows)
            {
                for (const row of geneoExportChartRows(pi.chartRows))
                    svg.append(geneoSvgElement('text', {
                        x: row.x, y: row.y, fill: row.color, 'font-family': GENEO_EXPORT_FONT_STACK,
                        'font-size': row.size, 'font-weight': row.weight,
                        'text-anchor': row.align === 'center' ? 'middle' : row.align === 'right' ? 'end' : 'start',
                        'dominant-baseline': 'central'
                    }, row.text));
                return;
            }
            const nameSize = /(\d+(?:\.\d+)?)px/.exec(pi.nameFont)?.[1] || 14;
            const anchor = pi.align === 'center' ? 'middle' : pi.align === 'right' ? 'end' : 'start';
            svg.append(geneoSvgElement('text', {
                x: pi.nameX,
                y: pi.nameY,
                fill: pi.textColor,
                'font-family': GENEO_EXPORT_FONT_STACK,
                'font-size': nameSize,
                'font-weight': 650,
                'text-anchor': anchor,
                'dominant-baseline': 'central'
            }, pi.nameText));
            return;
        }

    };

    const uiPalette = typeof getComputedStyle === 'function' && typeof document !== 'undefined' && document.documentElement
        ? getComputedStyle(document.documentElement)
        : null;
    for (const { node, entry } of geneoPaintSequence(board.diagram, visibleNodes, connectorEntries))
    {
        if (node)
        {
            await drawNode(node);
            continue;
        }
        const stroke = entry.exportStroke || entry.stroke;
        if (stroke?.path)
        {
            const width = stroke.width || 2;
            svg.append(geneoSvgElement('path', {
                d: stroke.path,
                fill: 'none',
                stroke: stroke.color,
                'stroke-width': width,
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                'stroke-dasharray': stroke.dash || ''
            }));
            if (stroke.arrows?.length)
            {
                const arrowLength = width * 5;
                const arrowHalfWidth = width * 2.5;
                for (const arrow of stroke.arrows)
                {
                    const baseX = arrow.x - arrow.ux * arrowLength;
                    const baseY = arrow.y - arrow.uy * arrowLength;
                    const perpX = -arrow.uy * arrowHalfWidth;
                    const perpY = arrow.ux * arrowHalfWidth;
                    svg.append(geneoSvgElement('polygon', {
                        fill: stroke.color,
                        points: `${arrow.x},${arrow.y} ${baseX + perpX},${baseY + perpY} ${baseX - perpX},${baseY - perpY}`
                    }));
                }
            }
        }
        if (entry.dateLabel?.text && entry.dateLabel?.midpoint)
        {
            const { text, midpoint } = entry.dateLabel;
            const w = Math.max(72, Math.min(260, text.length * 7 + 20));
            const h = 24;
            const rx = midpoint.x - w / 2;
            const ry = midpoint.y - 18 - h / 2 - 1;
            svg.append(geneoSvgElement('rect', {
                x: rx, y: ry, width: w, height: h, rx: 4,
                fill: uiPalette?.getPropertyValue?.('--gg-panel')?.trim() || '#ffffff',
                stroke: uiPalette?.getPropertyValue?.('--gg-primary')?.trim() || '#2b7a58',
                'stroke-width': 1
            }));
            svg.append(geneoSvgElement('text', {
                x: midpoint.x,
                y: ry + h / 2,
                fill: uiPalette?.getPropertyValue?.('--gg-text')?.trim() || '#1a1a1a',
                'font-family': GENEO_EXPORT_FONT_STACK,
                'font-size': 12,
                'font-weight': 800,
                'text-anchor': 'middle',
                'dominant-baseline': 'central'
            }, text));
        }
    }

}

// The scene shared by the SVG and PDF exports. PDF always lays out the full cards; large
// SVG exports use the simplified direct renderer.
async function buildGeneographExportSvg({ pdf = false, pattern = false, background = 'canvas', decoration = null } = {})
{
    let host;
    let logoCanvas;
    try
    {
        const board = selectedGeneographBoard();
        const revision = geneoExportBoardRevision(board);
        const nodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!nodes.length)
        {
            const error = new Error('No visible board objects.');
            error.kind = 'empty';
            throw error;
        }
        const paper = geneoExportBackgroundPaint(board, background);
        const links = [];
        let x, y, width, height, dimensions, svg, clips;
        const paintBackground = canvasOrigin =>
        {
            if (paper) svg.append(geneoSvgElement('rect', { x, y, width, height, fill: geneoPaintCssColor(paper) }));
            const path = pattern && geneoExportPatternPath(board, background, { x, y, width, height }, canvasOrigin);
            if (path) svg.append(path);
        };
        await loadGeneographCardFonts();

        if (!pdf && geneoPngUsesDirectCanvas(board, nodes))
        {
            const connectorEntries = [];
            renderGeneographConnectors(null, { publish: false, collectEntries: connectorEntries });
            const bounds = geneoPngDirectBounds(board.diagram, nodes, connectorEntries);
            dimensions = geneoPngDimensions(
                bounds.right - bounds.left + GENEO_PNG_PADDING * 2,
                bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2,
                1,
                decoration
            );
            ({ width, height } = dimensions);
            x = bounds.left - GENEO_PNG_PADDING - dimensions.boardLeft;
            y = bounds.top - GENEO_PNG_PADDING - dimensions.boardTop;
            svg = geneoSvgElement('svg', { width, height, viewBox: [x, y, width, height].join(' ') });
            svg.append(geneoSvgElement('title', {}, geneoBoardDisplayTitle(board)));
            paintBackground();
            clips = geneoSvgElement('defs');
            svg.append(clips);
            await geneoExportTextItems(nodes, (elements, origin) =>
                geneoSvgRenderDirectBoard({ svg, clips, board, visibleNodes: nodes, connectorEntries, elements, origin }));
        }
        else
        {
            const stageBounds = geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(board.diagram);
            const stage = geneoPngBuildStage(nodes, stageBounds);
            geneoExportAddShadows(stage, nodes, board.diagram);
            host = document.createElement('div');
            host.className = 'geneo-export-host';
            host.setAttribute('aria-hidden', 'true');
            host.append(stage);
            document.body.append(host);
            await loadGeneographElementFonts(host);
            syncGeneographPersonCardTextFit(stage, 1);
            await geneoPngPrepareImages(stage, geneoPngRequiredPhotos(board, nodes));
            const origin = stage.getBoundingClientRect();
            const bounds = geneoPngMeasure(stage);
            dimensions = geneoPngDimensions(bounds.right - bounds.left + GENEO_PNG_PADDING * 2,
                bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2, 1, decoration);
            ({ width, height } = dimensions);
            x = bounds.left - GENEO_PNG_PADDING - dimensions.boardLeft;
            y = bounds.top - GENEO_PNG_PADDING - dimensions.boardTop;
            svg = geneoSvgElement('svg', { width, height, viewBox: [x, y, width, height].join(' ') });
            svg.append(geneoSvgElement('title', {}, geneoBoardDisplayTitle(board)));
            paintBackground(stageBounds);
            clips = geneoSvgElement('defs');
            svg.append(clips);
            const ordered = [...stage.children].sort((a, b) =>
            {
                const rank = element => element.matches('.geneo-node-panel, .geneo-export-shadow:has(+ .geneo-node-panel)') ? 0
                    : element.matches('.geneo-connections:not([data-geneo-raised-lines])') ? 1 : 2;
                return rank(a) - rank(b);
            });
            for (const element of ordered) geneoSvgProjectElement(svg, element, origin, clips, links);
        }

        const { brand } = dimensions;
        const badgeX = x + dimensions.badgeLeft;
        const badgeY = y + dimensions.badgeTop;
        const ink = geneoExportBadgeInk(paper);
        const logo = await geneoPngLogo();
        logoCanvas = document.createElement('canvas');
        logoCanvas.width = 2 * Math.ceil(brand.logoWidth);
        logoCanvas.height = 2 * Math.ceil(brand.logoHeight);
        logoCanvas.getContext('2d').drawImage(logo, 0, 0, logoCanvas.width, logoCanvas.height);
        svg.append(geneoSvgElement('image', {
            x: badgeX, y: badgeY + brand.logoTop,
            width: brand.logoWidth, height: brand.logoHeight, href: geneoSvgRasterSource(logoCanvas.toDataURL())
        }));
        svg.append(geneoSvgElement('text', {
            x: badgeX + brand.textLeft, y: badgeY + brand.nameBaseline, fill: ink.name,
            'font-family': GENEO_EXPORT_FONT_STACK, 'font-size': brand.nameSize, 'font-weight': 700
        }, GENEO_EXPORT_BADGE_NAME));
        svg.append(geneoSvgElement('text', {
            x: badgeX + brand.textLeft, y: badgeY + brand.linkBaseline, fill: ink.link,
            'font-family': GENEO_EXPORT_FONT_STACK, 'font-size': brand.linkSize, 'font-weight': 500
        }, GENEO_EXPORT_BADGE_LINK));
        const decorated = geneoExportDecoration(dimensions.layout, paper, x, y);
        clips.append(...decorated.defs);
        svg.append(...decorated.elements);
        geneoAssertExportBoardRevision(revision);
        return {
            svg, revision, width, height, title: geneoBoardDisplayTitle(board),
            links: links.map(link => ({ ...link, x: link.x - x, y: link.y - y }))
        };
    }
    finally
    {
        host?.remove();
        if (logoCanvas)
        {
            logoCanvas.width = 0;
            logoCanvas.height = 0;
        }
    }
}

// A saved SVG carries its fonts, under the name that drawing programs know.
async function geneoSvgEmbedFonts(svg)
{
    const use = new Map();
    for (const text of svg.querySelectorAll('text'))
    {
        geneoAddExportFontUse(use, geneoExportFontName(text.getAttribute('font-weight'),
            text.getAttribute('font-style') === 'italic'), text.textContent);
        text.setAttribute('font-family', 'Inter, system-ui, sans-serif');
    }
    svg.prepend(geneoSvgElement('style', {}, await geneoExportFontCss(use, 'Inter')));
}

// A saved SVG holds a repeated photo once, at its own size. Each copy refers to it and keeps its own fit, crop and clip.
async function geneoSvgShareImages(svg)
{
    const copies = new Map();
    for (const image of svg.querySelectorAll('image'))
    {
        const href = image.getAttribute('href');
        if (!copies.has(href)) copies.set(href, []);
        copies.get(href).push(image);
    }
    const defs = geneoSvgElement('defs');
    for (const [href, images] of copies)
    {
        if (images.length < 2) continue;
        const photo = new Image();
        photo.src = href;
        await photo.decode();
        const { naturalWidth, naturalHeight } = photo;
        const id = 'geneo-export-photo-' + defs.childElementCount;
        defs.append(geneoSvgElement('image', { id, href, width: naturalWidth, height: naturalHeight }));
        for (const image of images)
        {
            const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(name => Number(image.getAttribute(name)));
            const fit = image.getAttribute('preserveAspectRatio');
            let scaleX = width / naturalWidth, scaleY = height / naturalHeight;
            if (fit !== 'none') scaleX = scaleY = Math[fit.endsWith('slice') ? 'max' : 'min'](scaleX, scaleY);
            const left = x + (width - naturalWidth * scaleX) / 2, top = y + (height - naturalHeight * scaleY) / 2;
            // The clip is in canvas units, so it stays outside the scaled photo.
            const copy = geneoSvgElement('g', { opacity: image.getAttribute('opacity'), 'clip-path': image.getAttribute('clip-path') });
            copy.append(geneoSvgElement('use', { href: '#' + id, transform: `translate(${left} ${top}) scale(${scaleX} ${scaleY})` }));
            image.replaceWith(copy);
        }
    }
    if (defs.childElementCount) svg.prepend(defs);
}

async function renderGeneographSvgExport({ pattern = false, background = 'canvas', decoration = null } = {})
{
    try
    {
        const { svg, revision, width, height } = await buildGeneographExportSvg({ pattern, background, decoration });
        await geneoSvgShareImages(svg);
        await geneoSvgEmbedFonts(svg);
        return {
            ok: true, revision, width, height,
            blob: new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
        };
    }
    catch (error)
    {
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph SVG export failed:', error);
        return geneoExportFailure(error, 'export.errors.svgFailed');
    }
}

// A picture of the canvas as it is, for the editable file's preview.
function renderGeneographCanvasPicture()
{
    return renderGeneographPngExport({ pattern: true, profile: GENEO_PNG_PREVIEW_PROFILE });
}

async function renderGeneographPngExport({ pattern = false, background = 'canvas', decoration = null, profile = GENEO_PNG_ADAPTIVE_PROFILE } = {})
{
    let host = null;
    let capturedCanvas = null;
    let finalCanvas = null;

    try
    {
        const board = selectedGeneographBoard();
        const revision = geneoExportBoardRevision(board);
        const visibleNodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!visibleNodes.length)
        {
            const error = new Error('No visible board objects.');
            error.kind = 'empty';
            throw error;
        }
        const requiredPhotos = geneoPngRequiredPhotos(board, visibleNodes);
        const preferDirectCanvas = geneoPngUsesDirectCanvas(board, visibleNodes);
        const paper = geneoExportBackgroundPaint(board, background);
        let bounds;
        let boardWidth;
        let boardHeight;
        let scale;
        let dimensions;
        let logo = null;
        let canvasOrigin;
        await loadGeneographCardFonts();

        if (preferDirectCanvas)
        {
            const connectorEntries = [];
            renderGeneographConnectors(null, { publish: false, collectEntries: connectorEntries });
            bounds = geneoPngDirectBounds(board.diagram, visibleNodes, connectorEntries);
            boardWidth = bounds.right - bounds.left + GENEO_PNG_PADDING * 2;
            boardHeight = bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2;
            if (!Number.isFinite(boardWidth) || !Number.isFinite(boardHeight))
            {
                throw new Error('Invalid board bounds.');
            }
            scale = geneoPngOutputScale(boardWidth, boardHeight, profile, decoration);
            dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, decoration);
            if (!Number.isSafeInteger(dimensions.width) || !Number.isSafeInteger(dimensions.height))
                throw new Error('PNG dimensions cannot be represented.');
            const [loadedImages, loadedLogo] = await Promise.all([
                geneoPngLoadDirectImages(requiredPhotos),
                geneoPngLogo()
            ]);
            const textLayers = await geneoPngTextLayers(visibleNodes);
            logo = loadedLogo;
            capturedCanvas = geneoPngRenderDirectCanvas({
                board,
                visibleNodes,
                connectorEntries,
                worldOriginX: bounds.left - GENEO_PNG_PADDING,
                worldOriginY: bounds.top - GENEO_PNG_PADDING,
                boardWidth,
                boardHeight,
                scale,
                loadedImages,
                textLayers,
                canvasWidth: dimensions.width,
                canvasHeight: dimensions.height,
                offsetX: dimensions.boardLeft,
                offsetY: dimensions.boardTop
            });
        }
        else
        {
            const stageBounds = geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(board.diagram);
            canvasOrigin = stageBounds;
            const stage = geneoPngBuildStage(visibleNodes, stageBounds);
            geneoExportAddShadows(stage, visibleNodes, board.diagram);
            host = document.createElement('div');
            host.className = 'geneo-export-host';
            host.setAttribute('aria-hidden', 'true');
            host.appendChild(stage);
            document.body.appendChild(host);
            const fontUse = await loadGeneographElementFonts(host);
            syncGeneographPersonCardTextFit(stage, 1);
            bounds = geneoPngMeasure(stage);
            boardWidth = bounds.right - bounds.left + GENEO_PNG_PADDING * 2;
            boardHeight = bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2;
            if (!Number.isFinite(boardWidth) || !Number.isFinite(boardHeight))
            {
                throw new Error('Invalid board bounds.');
            }
            scale = geneoPngOutputScale(boardWidth, boardHeight, profile, decoration);
            dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, decoration);
            if (!Number.isSafeInteger(dimensions.width) || !Number.isSafeInteger(dimensions.height))
                throw new Error('PNG dimensions cannot be represented.');
            const frame = document.createElement('div');
            frame.className = 'geneo-export-snapshot';
            frame.style.width = `${boardWidth}px`;
            frame.style.height = `${boardHeight}px`;
            stage.style.position = 'absolute';
            stage.style.left = `${GENEO_PNG_PADDING - bounds.left}px`;
            stage.style.top = `${GENEO_PNG_PADDING - bounds.top}px`;
            frame.appendChild(stage);
            host.appendChild(frame);

            const logoPromise = geneoPngLogo();
            const [, loadedLogo] = await Promise.all([
                geneoPngPrepareImages(stage, requiredPhotos),
                logoPromise
            ]);
            logo = loadedLogo;
            try
            {
                capturedCanvas = await htmlToImage.toCanvas(frame, {
                    width: boardWidth,
                    height: boardHeight,
                    pixelRatio: scale,
                    skipAutoScale: true,
                    fontEmbedCSS: await geneoExportFontCss(fontUse, GENEO_EXPORT_FONT)
                });
            }
            catch (captureError)
            {
                if (captureError?.name !== 'RangeError' && !(captureError instanceof RangeError))
                {
                    throw captureError;
                }
                const connectorEntries = [];
                renderGeneographConnectors(null, { publish: false, collectEntries: connectorEntries });
                const loadedImages = await geneoPngLoadDirectImages(requiredPhotos);
                const textLayers = await geneoPngTextLayers(visibleNodes);
                capturedCanvas = geneoPngRenderDirectCanvas({
                    board,
                    visibleNodes,
                    connectorEntries,
                    worldOriginX: stageBounds.left + bounds.left - GENEO_PNG_PADDING,
                    worldOriginY: stageBounds.top + bounds.top - GENEO_PNG_PADDING,
                    boardWidth,
                    boardHeight,
                    scale,
                    loadedImages,
                    textLayers,
                    canvasWidth: dimensions.width,
                    canvasHeight: dimensions.height,
                    offsetX: dimensions.boardLeft,
                offsetY: dimensions.boardTop
                });
            }
        }
        if (!capturedCanvas.width || !capturedCanvas.height)
        {
            throw new Error('Board capture returned an empty canvas.');
        }

        const finalWidth = Math.max(dimensions.width, capturedCanvas.width);
        const finalHeight = Math.max(dimensions.height, capturedCanvas.height);
        if (finalWidth > GENEO_PNG_ADAPTIVE_PROFILE.maxSide
            || finalHeight > GENEO_PNG_ADAPTIVE_PROFILE.maxSide
            || finalWidth * finalHeight > GENEO_PNG_ADAPTIVE_PROFILE.maxPixels)
        {
            const error = new Error('PNG dimensions exceed capacity.');
            error.kind = 'capacity';
            throw error;
        }
        finalCanvas = capturedCanvas;
        if (finalWidth !== capturedCanvas.width || finalHeight !== capturedCanvas.height)
        {
            finalCanvas = document.createElement('canvas');
            finalCanvas.width = finalWidth;
            finalCanvas.height = finalHeight;
            if (!finalCanvas.width || !finalCanvas.height) throw new Error('PNG canvas allocation failed.');
        }
        const context = finalCanvas.getContext('2d');
        if (!context) throw new Error('Canvas drawing is unavailable.');
        if (finalCanvas !== capturedCanvas)
        {
            context.drawImage(capturedCanvas, dimensions.boardLeft, dimensions.boardTop);
            capturedCanvas.width = 0;
            capturedCanvas.height = 0;
            capturedCanvas = null;
        }
        const brand = dimensions.brand;
        const { badgeLeft, badgeTop } = dimensions;
        const ink = geneoExportBadgeInk(paper);
        context.drawImage(logo, badgeLeft, badgeTop + brand.logoTop, brand.logoWidth, brand.logoHeight);
        context.textBaseline = 'alphabetic';
        context.font = `700 ${brand.nameSize}px ${GENEO_EXPORT_FONT_STACK}`;
        context.fillStyle = ink.name;
        context.fillText(GENEO_EXPORT_BADGE_NAME, badgeLeft + brand.textLeft, badgeTop + brand.nameBaseline);
        context.font = `500 ${brand.linkSize}px ${GENEO_EXPORT_FONT_STACK}`;
        context.fillStyle = ink.link;
        context.fillText(GENEO_EXPORT_BADGE_LINK, badgeLeft + brand.textLeft, badgeTop + brand.linkBaseline);
        const decorated = geneoExportDecoration(dimensions.layout, paper);
        const defs = geneoSvgElement('defs');
        defs.append(...decorated.defs);
        for (const element of decorated.elements) geneoPngPaintSvg(context, element, defs);

        // The background goes under the finished picture, margins included.
        context.globalCompositeOperation = 'destination-over';
        const area = {
            x: bounds.left - GENEO_PNG_PADDING - dimensions.boardLeft / scale,
            y: bounds.top - GENEO_PNG_PADDING - dimensions.boardTop / scale, width: finalWidth / scale, height: finalHeight / scale
        };
        const path = pattern && geneoExportPatternPath(board, background, area, canvasOrigin);
        if (path)
        {
            context.setTransform(scale, 0, 0, scale, -area.x * scale, -area.y * scale);
            geneoPngPaintSvg(context, path);
            context.setTransform(1, 0, 0, 1, 0, 0);
        }
        if (paper)
        {
            context.fillStyle = geneoPaintCssColor(paper);
            context.fillRect(0, 0, finalWidth, finalHeight);
        }

        const blob = await geneoPngCanvasBlob(finalCanvas);
        geneoAssertExportBoardRevision(revision);
        return { ok: true, revision, blob, width: finalWidth, height: finalHeight, scale };
    }
    catch (error)
    {
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph PNG export failed:', error);
        return geneoExportFailure(error, 'export.errors.pngFailed');
    }
    finally
    {
        host?.remove();
        if (capturedCanvas && capturedCanvas !== finalCanvas)
        {
            capturedCanvas.width = 0;
            capturedCanvas.height = 0;
        }
        if (finalCanvas)
        {
            finalCanvas.width = 0;
            finalCanvas.height = 0;
        }
    }
}
