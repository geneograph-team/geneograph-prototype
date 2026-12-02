// PNG export renders a full-detail board snapshot independently of the viewport.
const geneoPngExportRuntime = {
    busy: false
};

const GENEO_PNG_PADDING = 48;
const GENEO_PNG_STANDARD_PROFILE = Object.freeze({
    maxScale: 2,
    maxSide: 8192,
    maxPixels: 16777216
});
const GENEO_PNG_HIGH_PROFILE = Object.freeze({
    maxScale: 4,
    maxSide: Infinity,
    maxPixels: Infinity
});
const GENEO_PNG_DIRECT_NODE_THRESHOLD = 250;
const GENEO_PNG_DIRECT_EDGE_THRESHOLD = 500;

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
    localizeUI(stage, { suppressObserverReplay: true });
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

function geneoPngOutputScale(boardWidth, boardHeight, attribution, profile = GENEO_PNG_STANDARD_PROFILE)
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
            const { avatarX, avatarY, avatarSize, avatarRadius } = info.personInfo;
            const natW = img.naturalWidth || avatarSize;
            const natH = img.naturalHeight || avatarSize;
            const ratio = Math.max(avatarSize / natW, avatarSize / natH);
            const drawW = natW * ratio;
            const drawH = natH * ratio;
            context.save();
            context.beginPath?.();
            if (typeof context.roundRect === 'function')
            {
                context.roundRect(avatarX, avatarY, avatarSize, avatarSize, avatarRadius);
            }
            else
            {
                context.rect?.(avatarX, avatarY, avatarSize, avatarSize);
            }
            context.clip?.();
            context.drawImage?.(
                img,
                avatarX + (avatarSize - drawW) / 2,
                avatarY + (avatarSize - drawH) / 2,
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
    loadedImages = new Map()
})
{
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(boardWidth * scale));
    canvas.height = Math.max(1, Math.ceil(boardHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas drawing is unavailable.');

    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.setTransform(scale, 0, 0, scale, -worldOriginX * scale, -worldOriginY * scale);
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
                <h2 id="geneoVisualExportTitle">${escapeHtml(t('Export board image'))}</h2>
                <button class="close-button" type="button" data-close aria-label="${escapeHtml(t('Close'))}">${icon.close}</button>
            </div>
            <form data-geneo-visual-export>
                <div class="modal-body">
                    <div class="field">
                        <label for="geneoVisualExportFormat">${escapeHtml(t('Export format'))}</label>
                        <select id="geneoVisualExportFormat" name="format" aria-describedby="geneoVisualExportSize">
                            <option value="standard">${escapeHtml(t('Standard PNG'))}</option>
                            <option value="high">${escapeHtml(t('High resolution PNG'))}</option>
                            <option value="svg">${escapeHtml(t('Standalone SVG'))}</option>
                        </select>
                    </div>
                    <p id="geneoVisualExportSize" data-geneo-export-size role="status">${escapeHtml(t('Calculating image size…'))}</p>
                </div>
                <div class="modal-footer">
                    <button class="button secondary" type="button" data-close>${escapeHtml(t('Cancel'))}</button>
                    <button class="button primary" type="submit" disabled>${escapeHtml(t('Export'))}</button>
                </div>
            </form>
        </div>`);
    const form = modalBackdrop.querySelector('[data-geneo-visual-export]');
    if (!form) return;
    const submit = form.querySelector('[type="submit"]');
    const format = form.elements.namedItem('format');
    const updateSize = () => updateGeneographVisualExportSize(board, form, submit, format.value);
    format.addEventListener('change', updateSize);
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        if (submit.disabled || selectedGeneographBoard()?.id !== board.id) return;
        closeModal();
        if (format.value === 'svg') runGeneographSvgExport();
        else runGeneographPngExport(format.value === 'high' ? GENEO_PNG_HIGH_PROFILE : GENEO_PNG_STANDARD_PROFILE);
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

async function runGeneographSvgExport()
{
    if (geneoPngExportRuntime.busy) return;
    const originalBoard = selectedGeneographBoard();
    if (!originalBoard) return;
    geneoPngSetBusy(true);
    showActionToast({ message: t('Preparing SVG…'), duration: 600000 });
    let host;
    try
    {
        if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
        const board = selectedGeneographBoard();
        if (board?.id !== originalBoard.id) throw new Error('Board changed before export.');
        const nodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!nodes.length) throw new Error('No visible board objects.');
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
        const x = bounds.left - GENEO_PNG_PADDING;
        const y = bounds.top - GENEO_PNG_PADDING;
        const attribution = t('Created with GeneoGraph');
        const dimensions = geneoPngDimensions(bounds.right - bounds.left + GENEO_PNG_PADDING * 2,
            bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2, 1, attribution);
        const { width, height, brand } = dimensions;
        const svg = geneoSvgElement('svg', { width, height, viewBox: [x, y, width, height].join(' ') });
        svg.append(geneoSvgElement('title', {}, board.title));
        svg.append(geneoSvgElement('rect', { x, y, width, height, fill: geneoPaintCssColor(board.diagram.canvas.backgroundPaint) }));
        const clips = geneoSvgElement('defs');
        svg.append(clips);
        const ordered = [...stage.children].sort((a, b) =>
        {
            const rank = element => element.matches('.geneo-node-panel') ? 0 : element.matches('.geneo-connections') ? 1 : 2;
            return rank(a) - rank(b);
        });
        for (const element of ordered) await geneoSvgProjectElement(svg, element, origin, clips);
        const palette = getComputedStyle(document.documentElement);
        const badgeX = x + width - brand.inset - brand.width;
        const badgeY = y + height - brand.inset - brand.height;
        const center = badgeY + brand.height / 2;
        svg.append(geneoSvgElement('rect', {
            x: badgeX, y: badgeY, width: brand.width, height: brand.height, rx: 8,
            fill: palette.getPropertyValue('--gg-accent-heritage-green-container').trim()
        }));
        const logo = await geneoPngLogo();
        const logoCanvas = document.createElement('canvas');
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
        geneoDownloadVisualExport(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
            geneoPngFilename(board.title).replace(/\.png$/, '.svg'));
        hideToast();
        showToast(t('SVG download started.'));
    }
    catch (error)
    {
        console.error('Geneograph SVG export failed:', error);
        hideToast();
        showToast(t('The SVG could not be created. Check board images and try again, or export PNG.'));
    }
    finally
    {
        host?.remove();
        geneoPngSetBusy(false);
    }
}

async function updateGeneographVisualExportSize(board, form, submit, format)
{
    const status = form.querySelector('[data-geneo-export-size]');
    let host;
    submit.disabled = true;
    status.textContent = t('Calculating image size…');
    try
    {
        await document.fonts.ready;
        if (!form.isConnected || selectedGeneographBoard()?.id !== board.id
            || form.elements.namedItem('format').value !== format) return;
        const nodes = board.diagram.nodes.filter(geneoNodeEffectiveVisible);
        if (!nodes.length)
        {
            status.textContent = t('Add visible objects before exporting this board.');
            return;
        }
        if (format === 'svg')
        {
            status.textContent = t('Vector text and shapes stay sharp when enlarged. Some rich text and photos are embedded as images.');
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
        const width = bounds.right - bounds.left + GENEO_PNG_PADDING * 2;
        const height = bounds.bottom - bounds.top + GENEO_PNG_PADDING * 2;
        const attribution = t('Created with GeneoGraph');
        const profile = format === 'high' ? GENEO_PNG_HIGH_PROFILE : GENEO_PNG_STANDARD_PROFILE;
        const scale = geneoPngOutputScale(width, height, attribution, profile);
        const dimensions = geneoPngDimensions(width, height, scale, attribution);
        const size = document.createElement('strong');
        size.textContent = `${dimensions.width} × ${dimensions.height} px · ${Number(scale.toFixed(2))}×`;
        status.replaceChildren(size);
        if (scale < profile.maxScale)
        {
            status.append(document.createElement('br'), t('Resolution reduced to fit PNG limits.'));
        }
        if (format === 'high') status.append(document.createElement('br'),
            t('Photos keep their original detail. If the browser cannot create this PNG, try Standard PNG or SVG.'));
        submit.disabled = false;
    }
    catch (error)
    {
        status.textContent = t(error.kind === 'capacity'
            ? 'This board is too large to export as one PNG.'
            : 'Could not calculate the board image size.');
    }
    finally
    {
        host?.remove();
    }
}

async function runGeneographPngExport(profile = GENEO_PNG_STANDARD_PROFILE)
{
    if (geneoPngExportRuntime.busy) return;
    const originalBoard = selectedGeneographBoard();
    if (!originalBoard) return;

    geneoPngSetBusy(true);
    showActionToast({ message: t('Preparing PNG…'), duration: 600000 });
    let host = null;
    let capturedCanvas = null;
    let finalCanvas = null;

    try
    {
        if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
        geneoPngSetBusy(true);
        const board = selectedGeneographBoard();
        if (!board || board.id !== originalBoard.id) throw new Error('Board changed before export.');
        const boardTitle = board.title;
        const attribution = t('Created with GeneoGraph');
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
            await document.fonts.ready;
            const [loadedImages, loadedLogo] = await Promise.all([
                geneoPngLoadDirectImages(requiredPhotos),
                geneoPngLogo()
            ]);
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
                background,
                loadedImages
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
                    loadedImages
                });
            }
        }
        if (!capturedCanvas.width || !capturedCanvas.height)
        {
            throw new Error('Board capture returned an empty canvas.');
        }

        const dimensions = geneoPngDimensions(boardWidth, boardHeight, scale, attribution);
        if (!Number.isSafeInteger(dimensions.width) || !Number.isSafeInteger(dimensions.height))
            throw new Error('PNG dimensions cannot be represented.');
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
        geneoDownloadVisualExport(blob, geneoPngFilename(boardTitle));
        hideToast();
        showToast(t(scale < profile.maxScale ? 'PNG exported at reduced resolution.' : 'PNG download started.'));
    }
    catch (error)
    {
        if (error.kind !== 'empty') console.error('Geneograph PNG export failed:', error);
        hideToast();
        const message = error.kind === 'empty'
            ? 'Add visible objects before exporting this board.'
            : error.kind === 'asset'
                ? location.protocol === 'file:' && error.phase === 'embed'
                    ? 'This browser blocks local image access for PNG export. Serve the prototype locally and try again.'
                    : 'A required board image or the logo is unavailable. Check the asset and try again.'
                : error.kind === 'capacity'
                    ? 'This board is too large to export as one PNG.'
                    : profile === GENEO_PNG_HIGH_PROFILE
                        ? 'The browser could not create this high resolution PNG. Try Standard PNG or SVG.'
                        : 'The PNG could not be created. Try again or use a smaller board.';
        showToast(t(message));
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
