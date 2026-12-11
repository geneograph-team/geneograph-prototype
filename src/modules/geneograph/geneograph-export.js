// PNG export renders a full-detail board snapshot independently of the viewport.
const geneoPngExportRuntime = {
    busy: false
};

const GENEO_PNG_PADDING = 48;
const GENEO_PNG_ADAPTIVE_PROFILE = Object.freeze({
    maxScale: 2,
    maxSide: 12288,
    maxPixels: 33554432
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

function geneoPngAssetError(label, phase, cause)
{
    const error = new Error(`Geneograph PNG asset ${phase}: ${label}`);
    error.kind = 'asset';
    error.phase = phase;
    error.resource = label;
    error.cause = cause;
    return error;
}

function geneoPngSetBusy(busy)
{
    geneoPngExportRuntime.busy = busy;
    document.querySelectorAll('[data-geneo-export], [data-geneo-toolbar-action="export"]')
        .forEach(button =>
        {
            button.disabled = busy;
            button.setAttribute('aria-busy', String(busy));
        });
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
            const avatar = geneoPersonAvatarModel(model.person);
            const photo = getPhoto(avatar.primaryPhotoId, { projectId: board.projectId })
                || avatar.embeddedPhoto;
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

function geneoPngBuildStage(nodes, bounds)
{
    const stage = document.createElement('div');
    stage.className = 'geneo-canvas-stage';
    stage.style.width = `${bounds.width}px`;
    stage.style.height = `${bounds.height}px`;
    stage.innerHTML = renderGeneographConnectors(null, { publish: false })
        + geneoOrderedBoardNodes(nodes).map(node => renderGeneographObject(node, { snapshot: true })).join('');
    // Scene objects render catalog text; keep the legacy engine out of the snapshot.
    geneoPngRemoveEditorContent(stage);
    return stage;
}

function geneoPngRemoveEditorContent(stage)
{
    stage.className = 'geneo-canvas-stage';
    stage.style.transform = 'none';
    stage.querySelectorAll('[data-geneo-person-link-status]')
        .forEach(person => person.removeAttribute('data-geneo-person-link-status'));
    stage.querySelectorAll(
        '.geneo-panel-draft, .geneo-selection-marquee, '
        + '.geneo-image-crop-preview, .geneo-image-crop-bounds, .geneo-image-crop-toolbar, '
        + '.geneo-connection-hit, .geneo-segment-hit, '
        + '.geneo-connection-selection-guide, .geneo-waypoint, '
        + '.geneo-family-junction, .geneo-connection-preview, '
        + '.geneo-pencil-preview, .geneo-drawing-hit, '
        + '.geneo-person-add-relative, .geneo-person-edit-action, '
        + '.geneo-port, .geneo-resize-handle, .geneo-resize-edge, '
        + '.geneo-rich-text-toolbar, .geneo-image-layer-label, '
        + '[data-geneo-inline-input], button, textarea'
    ).forEach(element => element.remove());

    stage.querySelectorAll('.geneo-connection.no-stroke').forEach(element => element.remove());
    stage.querySelectorAll('.geneo-connection-line, .geneo-drawing-line')
        .forEach(element => element.setAttribute('fill', 'none'));
    stage.querySelectorAll('.geneo-node-shape').forEach(node =>
    {
        const fill = node.style.getPropertyValue('--geneo-node-bg');
        const stroke = node.classList.contains('stroke-none')
            ? 'none'
            : node.style.getPropertyValue('--geneo-node-stroke');
        const width = node.style.getPropertyValue('--geneo-node-stroke-width');
        node.querySelectorAll('.geneo-shape-svg rect, .geneo-shape-svg ellipse, .geneo-shape-svg path')
            .forEach(geometry =>
            {
                geometry.style.fill = fill;
                geometry.style.stroke = stroke;
                geometry.style.strokeWidth = width;
                geometry.style.strokeDasharray = node.classList.contains('stroke-dashed') ? '8 7' : 'none';
            });
    });
    stage.querySelectorAll('.geneo-node-drawing').forEach(node =>
    {
        const line = node.querySelector('.geneo-drawing-line');
        if (!line) return;
        line.style.fill = 'none';
        line.style.stroke = node.classList.contains('stroke-none')
            ? 'none'
            : node.style.getPropertyValue('--geneo-node-stroke');
        line.style.strokeWidth = node.style.getPropertyValue('--geneo-node-stroke-width');
        line.style.strokeDasharray = node.classList.contains('stroke-dashed') ? '8 7' : 'none';
    });
    stage.querySelectorAll('.selected, .is-rich-editing, .active')
        .forEach(element => element.classList.remove('selected', 'is-rich-editing', 'active'));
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
            let value = attribute.value;
            identifiers.forEach((newId, oldId) =>
            {
                value = value.replaceAll(`url(#${oldId})`, `url(#${newId})`);
                if ((attribute.name === 'href' || attribute.name === 'xlink:href')
                    && value === `#${oldId}`)
                {
                    value = `#${newId}`;
                }
            });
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

function geneoPngBrandLayout(scale, attribution)
{
    const inset = Math.max(16, Math.round(24 * scale));
    const paddingX = Math.max(12, Math.round(14 * scale));
    const paddingY = Math.max(8, Math.round(10 * scale));
    const gap = Math.max(8, Math.round(12 * scale));
    const fontSize = Math.max(14, Math.round(16 * scale));
    const logoHeight = Math.max(28, Math.round(34 * scale));
    const logoWidth = logoHeight * 412 / 368;
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = `600 ${fontSize}px Inter, Segoe UI, sans-serif`;
    return {
        inset,
        paddingX,
        gap,
        fontSize,
        logoHeight,
        logoWidth,
        width: Math.ceil(paddingX * 2 + logoWidth + gap + measure.measureText(attribution).width),
        height: Math.ceil(paddingY * 2 + Math.max(logoHeight, fontSize * 1.35))
    };
}

function geneoPngDimensions(boardWidth, boardHeight, scale, attribution)
{
    const capturedWidth = Math.max(1, Math.ceil(boardWidth * scale));
    const capturedHeight = Math.max(1, Math.ceil(boardHeight * scale));
    const brand = geneoPngBrandLayout(scale, attribution);
    return {
        width: Math.max(320, capturedWidth, brand.width + brand.inset * 2),
        height: Math.max(
            capturedHeight,
            Math.ceil((boardHeight - GENEO_PNG_PADDING) * scale + brand.height + brand.inset)
        ),
        brand
    };
}

function geneoPngOutputScale(boardWidth, boardHeight, attribution, profile = GENEO_PNG_ADAPTIVE_PROFILE)
{
    const fits = scale =>
    {
        const dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, attribution);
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
    context.font = '800 12px system-ui, Arial, sans-serif';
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
        const drawX = node.x + (node.width - drawW) / 2 - metrics.x * node.width;
        const drawY = node.y + (node.height - drawH) / 2 - metrics.y * node.height;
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

function geneoPngDrawDirectNode(context, node, board, personById, scale, descriptor, loadedImages, paintState)
{
    const person = node.personId ? personById.get(node.personId) : null;
    const info = descriptor || (typeof geneoCardPaintDescriptor === 'function'
        ? geneoCardPaintDescriptor(node, person, board.diagram)
        : null);
    if (info?.shadowEnabled && info.fillColor !== 'transparent' && node.type !== 'drawing')
    {
        context.save();
        context.shadowColor = 'rgba(0, 0, 0, 0.16)';
        context.shadowBlur = 12 * scale;
        context.shadowOffsetY = 4 * scale;
        context.fillStyle = info.fillColor;
        context.beginPath?.();
        if (typeof context.roundRect === 'function')
        {
            context.roundRect(node.x, node.y, node.width, node.height, info.radius || 0);
        }
        else
        {
            context.rect?.(node.x, node.y, node.width, node.height);
        }
        context.fill?.();
        context.restore();
    }
    if (typeof geneoDrawFallbackCard === 'function')
    {
        geneoDrawFallbackCard(context, node, Math.max(scale, 0.65), 'full', false, '',
            person, board.diagram, info, paintState);
    }
    if (node.type === 'image')
    {
        geneoPngDrawImageNode(context, node, info, board, loadedImages);
    }
    else if (node.type === 'person' && info?.personInfo?.showPhoto && person && loadedImages?.size)
    {
        const avatar = typeof geneoPersonAvatarModel === 'function' ? geneoPersonAvatarModel(person) : null;
        const photo = avatar
            ? (typeof getPhoto === 'function' ? getPhoto(avatar.primaryPhotoId, { projectId: board.projectId }) : null)
                || avatar.embeddedPhoto
            : null;
        const img = photo?.src ? loadedImages.get(String(photo.src)) : null;
        if (img && info.personInfo.avatarSize > 0)
        {
            const { avatarX, avatarY, avatarSize, avatarHeight, avatarRadius, avatarCorners } = info.personInfo;
            const avatarW = avatarSize;
            const avatarH = avatarHeight || avatarSize;
            const natW = img.naturalWidth || avatarW;
            const natH = img.naturalHeight || avatarH;
            const ratio = Math.max(avatarW / natW, avatarH / natH);
            const drawW = natW * ratio;
            const drawH = natH * ratio;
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
            context.drawImage?.(
                img,
                avatarX + (avatarW - drawW) / 2,
                avatarY + (avatarH - drawH) / 2,
                drawW,
                drawH
            );
            context.restore();
        }
    }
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
    background,
    loadedImages = new Map(),
    canvasWidth = 0,
    canvasHeight = 0,
    offsetX = 0
})
{
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth || Math.max(1, Math.ceil(boardWidth * scale));
    canvas.height = canvasHeight || Math.max(1, Math.ceil(boardHeight * scale));
    if (!canvas.width || !canvas.height) throw new Error('PNG canvas allocation failed.');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas drawing is unavailable.');

    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.setTransform(scale, 0, 0, scale, offsetX - worldOriginX * scale, -worldOriginY * scale);
    const orderedNodes = typeof geneoOrderedBoardNodes === 'function'
        ? geneoOrderedBoardNodes(visibleNodes)
        : visibleNodes.slice();
    const personById = new Map((board.diagram.people || []).map(person => [person.id, person]));
    const paintState = { lastFont: '' };
    const panelNodes = [];
    const foregroundNodes = [];
    for (const node of orderedNodes)
    {
        if (node.type === 'panel') panelNodes.push(node);
        else foregroundNodes.push(node);
    }

    for (const node of panelNodes)
    {
        geneoPngDrawDirectNode(context, node, board, personById, scale, null, loadedImages, paintState);
    }

    const uiPalette = typeof getComputedStyle === 'function' && typeof document !== 'undefined' && document.documentElement
        ? getComputedStyle(document.documentElement)
        : null;
    for (const entry of connectorEntries)
    {
        const stroke = entry.exportStroke || entry.stroke;
        if (stroke) geneoPngDrawSvgStroke(context, stroke);
        if (entry.dateLabel) geneoPngDrawRelationshipDate(context, entry.dateLabel, uiPalette);
    }

    for (const node of foregroundNodes)
    {
        geneoPngDrawDirectNode(context, node, board, personById, scale, null, loadedImages, paintState);
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    return canvas;
}

function openGeneographVisualExport()
{
    const board = selectedGeneographBoard();
    if (!board || geneoPngExportRuntime.busy) return;
    openModal(`
        <div class="modal geneo-visual-export-modal" role="dialog" aria-modal="true" aria-labelledby="geneoVisualExportTitle">
            <div class="modal-header">
                <h2 id="geneoVisualExportTitle">${escapeHtml(geneoText('export.title'))}</h2>
                <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
            </div>
            <form data-geneo-visual-export>
                <div class="modal-body">
                    <fieldset class="geneo-export-format-group">
                        <legend class="geneo-export-format-legend">${escapeHtml(geneoText('export.format'))}</legend>
                        <div class="geneo-export-format-grid">
                            <label class="geneo-export-format-card">
                                <input type="radio" name="format" value="png" checked>
                                <span class="geneo-export-format-heading">
                                    <span class="geneo-export-format-title">${escapeHtml(geneoText('export.png'))}</span>
                                    <span class="geneo-export-format-check" aria-hidden="true">${icon.check}</span>
                                </span>
                                <span class="geneo-export-format-desc">${escapeHtml(geneoText('export.pngDescription'))}</span>
                            </label>
                            <label class="geneo-export-format-card">
                                <input type="radio" name="format" value="svg">
                                <span class="geneo-export-format-heading">
                                    <span class="geneo-export-format-title">${escapeHtml(geneoText('export.svg'))}</span>
                                    <span class="geneo-export-format-check" aria-hidden="true">${icon.check}</span>
                                </span>
                                <span class="geneo-export-format-desc">${escapeHtml(geneoText('export.svgDescription'))}</span>
                            </label>
                        </div>
                    </fieldset>
                    <p id="geneoVisualExportSize" class="geneo-export-size" data-geneo-export-size role="status">${escapeHtml(geneoText('export.calculating'))}</p>
                    <p class="geneo-export-error" data-geneo-export-error role="alert" hidden></p>
                </div>
                <div class="modal-footer">
                    <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
                    <button class="button primary" type="submit" disabled>${escapeHtml(geneoText('export.exportPng'))}</button>
                </div>
            </form>
        </div>`);
    const form = modalBackdrop.querySelector('[data-geneo-visual-export]');
    if (!form) return;
    const submit = form.querySelector('[type="submit"]');
    const cancel = form.querySelector('[data-close]');
    const errorEl = form.querySelector('[data-geneo-export-error]');
    const radios = [...form.querySelectorAll('input[name="format"]')];
    const selectedFormat = () => radios.find(input => input.checked)?.value || 'png';
    const updateSubmitLabel = () => { submit.textContent = geneoText(selectedFormat() === 'svg' ? 'export.exportSvg' : 'export.exportPng'); };
    const updateSize = () =>
    {
        updateSubmitLabel();
        errorEl.hidden = true;
        errorEl.textContent = '';
        updateGeneographVisualExportSize(board, form, submit, selectedFormat());
    };
    radios.forEach(input => input.addEventListener('change', updateSize));
    form.addEventListener('submit', async event =>
    {
        event.preventDefault();
        if (submit.disabled || geneoPngExportRuntime.busy || selectedGeneographBoard()?.id !== board.id) return;
        const format = selectedFormat();
        errorEl.hidden = true;
        errorEl.textContent = '';
        radios.forEach(input => { input.disabled = true; });
        submit.disabled = true;
        if (cancel) cancel.disabled = true;
        submit.textContent = geneoText('export.exporting');
        const result = format === 'svg'
            ? await runGeneographSvgExport({ suppressErrorToast: true })
            : await runGeneographPngExport(GENEO_PNG_ADAPTIVE_PROFILE, { suppressErrorToast: true });
        if (!form.isConnected) return;
        if (result?.ok)
        {
            closeModal();
            return;
        }
        radios.forEach(input => { input.disabled = false; });
        if (cancel) cancel.disabled = false;
        submit.disabled = false;
        updateSubmitLabel();
        errorEl.textContent = geneoText(result?.messageKey || 'export.errors.generic');
        errorEl.hidden = false;
    });
    updateSize();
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

function geneoSvgText(parent, node, origin)
{
    const value = node.textContent;
    if (!value.trim()) return;
    const style = getComputedStyle(node.parentElement);
    const range = document.createRange();
    const textStyle = {
        fill: style.color, 'font-family': style.fontFamily, 'font-size': style.fontSize,
        'font-weight': style.fontWeight, 'font-style': style.fontStyle,
        'letter-spacing': style.letterSpacing, 'text-decoration': style.textDecorationLine,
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
        if (line && Math.abs(line.top - rect.top) > 1)
        {
            flush(start, index, line);
            start = index;
            line = null;
        }
        line ||= rect;
    }
    flush(start, value.length, line);
}

async function geneoSvgProjectElement(parent, source, origin, clips)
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
    if (source.matches('.geneo-rich-text-copy') && rect.width && rect.height
        && [...source.children].some(child => child.localName !== 'p' || child.childElementCount
            || child.getAttribute('style') || child.className))
    {
        const bitmap = await htmlToImage.toPng(source, { pixelRatio: 2, fontEmbedCSS: '' });
        parent.append(geneoSvgElement('image', { ...box, href: geneoSvgRasterSource(bitmap) }));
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
            'stroke-dasharray': style.borderTopStyle === 'dashed' ? '8 7' : ''
        }));
    }
    if (rect.width && rect.height && (style.overflowX === 'hidden' || style.overflowX === 'clip' || radius && source.localName === 'img'))
    {
        const id = 'geneo-export-clip-' + clips.childElementCount;
        const clip = geneoSvgElement('clipPath', { id });
        clip.append(geneoSvgElement('rect', { ...box, rx: radius }));
        clips.append(clip);
        const group = geneoSvgElement('g', { 'clip-path': 'url(#' + id + ')' });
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
        if (child.nodeType === 1) await geneoSvgProjectElement(parent, child, origin, clips);
        else if (child.nodeType === 3) geneoSvgText(parent, child, origin);
    }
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
        'stroke-dasharray': info.strokeEnabled && info.dash?.length ? info.dash.join(' ') : ''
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

async function geneoSvgRenderDirectBoard({
    svg,
    clips,
    board,
    visibleNodes,
    connectorEntries = []
})
{
    const orderedNodes = typeof geneoOrderedBoardNodes === 'function'
        ? geneoOrderedBoardNodes(visibleNodes)
        : visibleNodes.slice();
    const personById = new Map((board.diagram.people || []).map(person => [person.id, person]));
    const dataUrlCache = new Map();
    const panelNodes = [];
    const foregroundNodes = [];
    for (const node of orderedNodes)
    {
        if (node.type === 'panel') panelNodes.push(node);
        else foregroundNodes.push(node);
    }

    const drawNode = async node =>
    {
        const person = node.personId ? personById.get(node.personId) : null;
        const info = typeof geneoCardPaintDescriptor === 'function'
            ? geneoCardPaintDescriptor(node, person, board.diagram)
            : null;
        if (!info) return;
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
        svg.append(geneoSvgShapeElement(node, info));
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
                drawX = node.x + (node.width - drawW) / 2 - metrics.x * node.width;
                drawY = node.y + (node.height - drawH) / 2 - metrics.y * node.height;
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
                const avatar = typeof geneoPersonAvatarModel === 'function' ? geneoPersonAvatarModel(person) : null;
                const photo = avatar
                    ? (typeof getPhoto === 'function' ? getPhoto(avatar.primaryPhotoId, { projectId: board.projectId }) : null)
                        || avatar.embeddedPhoto
                    : null;
                if (photo?.src && !photo.deletedAt)
                {
                    const href = await geneoSvgDirectPhotoHref(photo.src, `person ${node.id}`, dataUrlCache);
                    const clipId = 'geneo-export-clip-' + clips.childElementCount;
                    const clip = geneoSvgElement('clipPath', { id: clipId });
                    clip.append(makeAvatarShape());
                    clips.append(clip);
                    svg.append(geneoSvgElement('image', {
                        x: pi.avatarX, y: pi.avatarY, width: avatarW, height: avatarH,
                        href, preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${clipId})`
                    }));
                }
                else
                {
                    svg.append(makeAvatarShape({ fill: pi.avatarFill }));
                    const initSize = /(\d+(?:\.\d+)?)px/.exec(pi.initialsFont)?.[1] || Math.max(10, Math.min(avatarW, avatarH) * 0.36);
                    svg.append(geneoSvgElement('text', {
                        x: pi.avatarX + avatarW / 2,
                        y: pi.avatarY + avatarH / 2,
                        fill: pi.avatarInk,
                        'font-family': 'Inter, system-ui, sans-serif',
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
                    rx: badge.height / 2, fill: badge.fill }));
                svg.append(geneoSvgElement('text', { x: badge.x + badge.width / 2, y: badge.y + badge.height / 2,
                    fill: badge.ink, 'font-family': 'Inter, system-ui, sans-serif', 'font-size': badge.size,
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
                for (const row of pi.chartRows)
                    svg.append(geneoSvgElement('text', {
                        x: row.x, y: row.y, fill: row.color, 'font-family': 'Inter, system-ui, sans-serif',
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
                'font-family': 'Inter, system-ui, sans-serif',
                'font-size': nameSize,
                'font-weight': 650,
                'text-anchor': anchor,
                'dominant-baseline': 'central'
            }, pi.nameText));
            return;
        }

        if (info.titleLine)
        {
            const clipId = 'geneo-export-clip-' + clips.childElementCount;
            const clip = geneoSvgElement('clipPath', { id: clipId });
            clip.append(geneoSvgElement('rect', { x: node.x, y: node.y, width: node.width, height: node.height }));
            clips.append(clip);
            svg.append(geneoSvgElement('text', {
                x: node.x + 8,
                y: node.y + 6,
                fill: info.textColor,
                'font-family': 'Inter, system-ui, sans-serif',
                'font-size': 13,
                'font-weight': 650,
                'dominant-baseline': 'hanging',
                'clip-path': `url(#${clipId})`
            }, info.titleLine));
        }
    };

    for (const node of panelNodes) await drawNode(node);

    const uiPalette = typeof getComputedStyle === 'function' && typeof document !== 'undefined' && document.documentElement
        ? getComputedStyle(document.documentElement)
        : null;
    for (const entry of connectorEntries)
    {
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
                'font-family': 'Inter, system-ui, sans-serif',
                'font-size': 12,
                'font-weight': 800,
                'text-anchor': 'middle',
                'dominant-baseline': 'central'
            }, text));
        }
    }

    for (const node of foregroundNodes) await drawNode(node);
}

async function runGeneographSvgExport({ suppressErrorToast = false } = {})
{
    if (geneoPngExportRuntime.busy) return { ok: false, messageKey: 'export.errors.busy' };
    const originalBoard = selectedGeneographBoard();
    if (!originalBoard) return { ok: false, messageKey: 'export.errors.noBoard' };
    geneoPngSetBusy(true);
    showActionToast({ message: geneoText('export.preparingSvg'), duration: 600000 });
    let host;
    let logoCanvas;
    try
    {
        if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
        const board = selectedGeneographBoard();
        if (board?.id !== originalBoard.id) throw new Error('Board changed before export.');
        const revision = geneoExportBoardRevision(board);
        const nodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!nodes.length)
        {
            const error = new Error('No visible board objects.');
            error.kind = 'empty';
            throw error;
        }
        const attribution = geneoText('export.attribution');
        const background = geneoPaintCssColor(board.diagram.canvas.backgroundPaint);
        let x, y, width, height, brand, svg, clips;

        if (geneoPngUsesDirectCanvas(board, nodes))
        {
            const connectorEntries = [];
            renderGeneographConnectors(null, { publish: false, collectEntries: connectorEntries });
            const bounds = geneoPngDirectBounds(board.diagram, nodes, connectorEntries);
            x = bounds.left - GENEO_PNG_PADDING;
            y = bounds.top - GENEO_PNG_PADDING;
            const dimensions = geneoPngDimensions(
                bounds.right - bounds.left + GENEO_PNG_PADDING * 2,
                bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2,
                1,
                attribution
            );
            ({ width, height, brand } = dimensions);
            await document.fonts.ready;
            svg = geneoSvgElement('svg', { width, height, viewBox: [x, y, width, height].join(' ') });
            svg.append(geneoSvgElement('title', {}, geneoBoardDisplayTitle(board)));
            svg.append(geneoSvgElement('rect', { x, y, width, height, fill: background }));
            clips = geneoSvgElement('defs');
            svg.append(clips);
            await geneoSvgRenderDirectBoard({ svg, clips, board, visibleNodes: nodes, connectorEntries });
        }
        else
        {
            const stage = geneoPngBuildStage(nodes, geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(board.diagram));
            host = document.createElement('div');
            host.className = 'geneo-export-host';
            host.setAttribute('aria-hidden', 'true');
            host.append(stage);
            document.body.append(host);
            await document.fonts.ready;
            syncGeneographPersonCardTextFit(stage, 1);
            await geneoPngPrepareImages(stage, geneoPngRequiredPhotos(board, nodes));
            const origin = stage.getBoundingClientRect();
            const bounds = geneoPngMeasure(stage);
            x = bounds.left - GENEO_PNG_PADDING;
            y = bounds.top - GENEO_PNG_PADDING;
            const dimensions = geneoPngDimensions(bounds.right - bounds.left + GENEO_PNG_PADDING * 2,
                bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2, 1, attribution);
            ({ width, height, brand } = dimensions);
            svg = geneoSvgElement('svg', { width, height, viewBox: [x, y, width, height].join(' ') });
            svg.append(geneoSvgElement('title', {}, geneoBoardDisplayTitle(board)));
            svg.append(geneoSvgElement('rect', { x, y, width, height, fill: background }));
            clips = geneoSvgElement('defs');
            svg.append(clips);
            const ordered = [...stage.children].sort((a, b) =>
            {
                const rank = element => element.matches('.geneo-node-panel') ? 0 : element.matches('.geneo-connections') ? 1 : 2;
                return rank(a) - rank(b);
            });
            for (const element of ordered) await geneoSvgProjectElement(svg, element, origin, clips);
        }

        const palette = getComputedStyle(document.documentElement);
        const badgeX = x + width - brand.inset - brand.width;
        const badgeY = y + height - brand.inset - brand.height;
        const center = badgeY + brand.height / 2;
        svg.append(geneoSvgElement('rect', {
            x: badgeX, y: badgeY, width: brand.width, height: brand.height, rx: 8,
            fill: palette.getPropertyValue('--gg-accent-heritage-green-container').trim()
        }));
        const logo = await geneoPngLogo();
        logoCanvas = document.createElement('canvas');
        logoCanvas.width = 2 * Math.ceil(brand.logoWidth);
        logoCanvas.height = 2 * brand.logoHeight;
        logoCanvas.getContext('2d').drawImage(logo, 0, 0, logoCanvas.width, logoCanvas.height);
        svg.append(geneoSvgElement('image', {
            x: badgeX + brand.paddingX, y: center - brand.logoHeight / 2,
            width: brand.logoWidth, height: brand.logoHeight, href: geneoSvgRasterSource(logoCanvas.toDataURL())
        }));
        svg.append(geneoSvgElement('text', {
            x: badgeX + brand.paddingX + brand.logoWidth + brand.gap, y: center,
            fill: palette.getPropertyValue('--gg-accent-heritage-green-on-container').trim(),
            'font-family': 'Inter, Segoe UI, sans-serif', 'font-size': brand.fontSize,
            'font-weight': 600, 'dominant-baseline': 'central'
        }, attribution));
        geneoAssertExportBoardRevision(revision);
        geneoDownloadVisualExport(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
            geneoPngFilename(geneoBoardDisplayTitle(board)).replace(/\.png$/, '.svg'));
        hideToast();
        geneoToast('export.svgStarted');
        trackUsageEvent('board_exported', { format: 'svg' });
        return { ok: true };
    }
    catch (error)
    {
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph SVG export failed:', error);
        hideToast();
        const messageKey = error.kind === 'empty' ? 'export.errors.empty'
            : error.kind === 'changed' ? 'export.errors.changed' : 'export.errors.svgFailed';
        if (!suppressErrorToast)
        {
            geneoToast(messageKey);
            trackUsageEvent('error_shown', { code: 'image_export_failed' });
        }
        return { ok: false, messageKey };
    }
    finally
    {
        host?.remove();
        if (logoCanvas)
        {
            logoCanvas.width = 0;
            logoCanvas.height = 0;
        }
        geneoPngSetBusy(false);
    }
}

async function updateGeneographVisualExportSize(board, form, submit, format)
{
    const status = form.querySelector('[data-geneo-export-size]');
    const currentFormat = () => form.querySelector('input[name="format"]:checked')?.value || form.elements.namedItem('format')?.value;
    let host;
    submit.disabled = true;
    status.textContent = geneoText('export.calculating');
    try
    {
        await document.fonts.ready;
        if (!form.isConnected || selectedGeneographBoard()?.id !== board.id || currentFormat() !== format) return;
        const nodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!nodes.length)
        {
            status.textContent = geneoText('export.errors.empty');
            return;
        }
        if (format === 'svg')
        {
            status.textContent = geneoText('export.svgNote');
            submit.disabled = false;
            return;
        }
        let bounds;
        if (geneoPngUsesDirectCanvas(board, nodes))
        {
            const connectorEntries = [];
            renderGeneographConnectors(null, { publish: false, collectEntries: connectorEntries });
            bounds = geneoPngDirectBounds(board.diagram, nodes, connectorEntries);
        }
        else
        {
            const stage = geneoPngBuildStage(nodes, geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(board.diagram));
            host = document.createElement('div');
            host.className = 'geneo-export-host';
            host.setAttribute('aria-hidden', 'true');
            host.appendChild(stage);
            document.body.appendChild(host);
            syncGeneographPersonCardTextFit(stage, 1);
            bounds = geneoPngMeasure(stage);
        }
        if (!form.isConnected || selectedGeneographBoard()?.id !== board.id || currentFormat() !== format) return;
        const width = bounds.right - bounds.left + GENEO_PNG_PADDING * 2;
        const height = bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2;
        const attribution = geneoText('export.attribution');
        const profile = GENEO_PNG_ADAPTIVE_PROFILE;
        const scale = geneoPngOutputScale(width, height, attribution, profile);
        const dimensions = geneoPngDimensions(width, height, scale, attribution);
        const sizeRow = document.createElement('span');
        sizeRow.className = 'geneo-export-dimensions';
        const label = document.createElement('span');
        label.textContent = geneoText('export.imageSize');
        const size = document.createElement('strong');
        size.textContent = `${i18nFormatNumber(dimensions.width)} × ${i18nFormatNumber(dimensions.height)} px`;
        sizeRow.append(label, size);
        status.replaceChildren(sizeRow);
        if (scale < GENEO_PNG_REDUCED_DETAIL_SCALE)
        {
            const warning = document.createElement('span');
            warning.className = 'geneo-export-size-warning';
            warning.textContent = geneoText('export.scaledWarning');
            status.append(warning);
        }
        submit.disabled = false;
    }
    catch (error)
    {
        status.textContent = geneoText(error.kind === 'capacity' ? 'export.errors.capacity' : 'export.sizeFailed');
    }
    finally
    {
        host?.remove();
    }
}

async function runGeneographPngExport(profile = GENEO_PNG_ADAPTIVE_PROFILE, { suppressErrorToast = false } = {})
{
    if (geneoPngExportRuntime.busy) return { ok: false, messageKey: 'export.errors.busy' };
    const originalBoard = selectedGeneographBoard();
    if (!originalBoard) return { ok: false, messageKey: 'export.errors.noBoard' };

    geneoPngSetBusy(true);
    showActionToast({ message: geneoText('export.preparingPng'), duration: 600000 });
    let host = null;
    let capturedCanvas = null;
    let finalCanvas = null;

    try
    {
        if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
        geneoPngSetBusy(true);
        const board = selectedGeneographBoard();
        if (!board || board.id !== originalBoard.id) throw new Error('Board changed before export.');
        const revision = geneoExportBoardRevision(board);
        const boardTitle = geneoBoardDisplayTitle(board);
        const attribution = geneoText('export.attribution');
        const visibleNodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!visibleNodes.length)
        {
            const error = new Error('No visible board objects.');
            error.kind = 'empty';
            throw error;
        }
        const requiredPhotos = geneoPngRequiredPhotos(board, visibleNodes);
        const preferDirectCanvas = geneoPngUsesDirectCanvas(board, visibleNodes);
        const background = geneoPaintCssColor(board.diagram.canvas.backgroundPaint);
        let bounds;
        let boardWidth;
        let boardHeight;
        let scale;
        let dimensions;
        let logo = null;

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
            scale = geneoPngOutputScale(boardWidth, boardHeight, attribution, profile);
            dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, attribution);
            if (!Number.isSafeInteger(dimensions.width) || !Number.isSafeInteger(dimensions.height))
                throw new Error('PNG dimensions cannot be represented.');
            await document.fonts.ready;
            const [loadedImages, loadedLogo] = await Promise.all([
                geneoPngLoadDirectImages(requiredPhotos),
                geneoPngLogo()
            ]);
            logo = loadedLogo;
            const capturedWidth = Math.max(1, Math.ceil(boardWidth * scale));
            capturedCanvas = geneoPngRenderDirectCanvas({
                board,
                visibleNodes,
                connectorEntries,
                worldOriginX: bounds.left - GENEO_PNG_PADDING,
                worldOriginY: bounds.top - GENEO_PNG_PADDING,
                boardWidth,
                boardHeight,
                scale,
                background,
                loadedImages,
                canvasWidth: dimensions.width,
                canvasHeight: dimensions.height,
                offsetX: Math.max(0, (dimensions.width - capturedWidth) / 2)
            });
        }
        else
        {
            const stageBounds = geneoCanvasRuntime.bounds || geneoDerivedCanvasBounds(board.diagram);
            const stage = geneoPngBuildStage(visibleNodes, stageBounds);
            host = document.createElement('div');
            host.className = 'geneo-export-host';
            host.setAttribute('aria-hidden', 'true');
            host.appendChild(stage);
            document.body.appendChild(host);
            await document.fonts.ready;
            syncGeneographPersonCardTextFit(stage, 1);
            bounds = geneoPngMeasure(stage);
            boardWidth = bounds.right - bounds.left + GENEO_PNG_PADDING * 2;
            boardHeight = bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2;
            if (!Number.isFinite(boardWidth) || !Number.isFinite(boardHeight))
            {
                throw new Error('Invalid board bounds.');
            }
            scale = geneoPngOutputScale(boardWidth, boardHeight, attribution, profile);
            dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, attribution);
            if (!Number.isSafeInteger(dimensions.width) || !Number.isSafeInteger(dimensions.height))
                throw new Error('PNG dimensions cannot be represented.');
            const frame = document.createElement('div');
            frame.className = 'geneo-export-snapshot';
            frame.style.width = `${boardWidth}px`;
            frame.style.height = `${boardHeight}px`;
            frame.style.backgroundColor = background;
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
                    fontEmbedCSS: '',
                    backgroundColor: background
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
                const capturedWidth = Math.max(1, Math.ceil(boardWidth * scale));
                capturedCanvas = geneoPngRenderDirectCanvas({
                    board,
                    visibleNodes,
                    connectorEntries,
                    worldOriginX: stageBounds.left + bounds.left - GENEO_PNG_PADDING,
                    worldOriginY: stageBounds.top + bounds.top - GENEO_PNG_PADDING,
                    boardWidth,
                    boardHeight,
                    scale,
                    background,
                    loadedImages,
                    canvasWidth: dimensions.width,
                    canvasHeight: dimensions.height,
                    offsetX: Math.max(0, (dimensions.width - capturedWidth) / 2)
                });
            }
        }
        if (!capturedCanvas.width || !capturedCanvas.height)
        {
            throw new Error('Board capture returned an empty canvas.');
        }

        const finalWidth = Math.max(dimensions.width, capturedCanvas.width);
        const finalHeight = Math.max(dimensions.height, capturedCanvas.height);
        if (finalWidth > profile.maxSide
            || finalHeight > profile.maxSide
            || finalWidth * finalHeight > profile.maxPixels)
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
            context.fillStyle = background;
            context.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
            context.drawImage(capturedCanvas, (finalCanvas.width - capturedCanvas.width) / 2, 0);
            capturedCanvas.width = 0;
            capturedCanvas.height = 0;
            capturedCanvas = null;
        }
        const brand = dimensions.brand;
        const badgeLeft = finalCanvas.width - brand.inset - brand.width;
        const badgeTop = finalCanvas.height - brand.inset - brand.height;
        const uiPalette = getComputedStyle(document.documentElement);
        context.fillStyle = uiPalette.getPropertyValue('--gg-accent-heritage-green-container').trim();
        context.beginPath();
        context.roundRect(badgeLeft, badgeTop, brand.width, brand.height, Math.max(6, Math.round(8 * scale)));
        context.fill();
        context.font = `600 ${brand.fontSize}px Inter, Segoe UI, sans-serif`;
        context.fillStyle = uiPalette.getPropertyValue('--gg-accent-heritage-green-on-container').trim();
        context.textBaseline = 'middle';
        const centerY = badgeTop + brand.height / 2;
        context.drawImage(logo, badgeLeft + brand.paddingX, centerY - brand.logoHeight / 2, brand.logoWidth, brand.logoHeight);
        context.fillText(attribution, badgeLeft + brand.paddingX + brand.logoWidth + brand.gap, centerY);

        const blob = await geneoPngCanvasBlob(finalCanvas);
        geneoAssertExportBoardRevision(revision);
        geneoDownloadVisualExport(blob, geneoPngFilename(boardTitle));
        hideToast();
        geneoToast(scale < 1 ? 'export.pngReduced' : 'export.pngStarted');
        trackUsageEvent('board_exported', { format: 'png' });
        return { ok: true, reduced: scale < 1 };
    }
    catch (error)
    {
        if (!['empty', 'changed'].includes(error.kind)) console.error('Geneograph PNG export failed:', error);
        hideToast();
        const messageKey = error.kind === 'empty'
            ? 'export.errors.empty'
            : error.kind === 'asset'
                ? location.protocol === 'file:' && error.phase === 'embed'
                    ? 'export.errors.localAssetsBlocked' : 'export.errors.assetUnavailable'
                : error.kind === 'capacity' ? 'export.errors.capacity'
                    : error.kind === 'changed' ? 'export.errors.changed' : 'export.errors.pngFailed';
        if (!suppressErrorToast)
        {
            geneoToast(messageKey);
            trackUsageEvent('error_shown', { code: 'image_export_failed' });
        }
        return { ok: false, messageKey };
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
        geneoPngSetBusy(false);
    }
}
