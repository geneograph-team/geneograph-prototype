const geneoBoardPreviewCache = new Map();

function invalidateGeneographBoardPreview(boardId)
{
    geneoBoardPreviewCache.delete(boardId);
}

function geneoPreviewVisibleNodes(diagram)
{
    const byId = new Map(diagram.nodes.map(node => [node.id, node]));
    const visible = node =>
    {
        const seen = new Set();
        while (node)
        {
            if (!node.visible || seen.has(node.id)) return false;
            seen.add(node.id);
            node = byId.get(node.parentPanelId);
        }
        return true;
    };
    return diagram.nodes.filter(node => node.width > 0 && node.height > 0 && visible(node));
}

function geneoPreviewCenter(node)
{
    return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function geneoPreviewScene(nodes)
{
    const subjects = nodes.filter(node => node.type !== 'panel');
    const content = subjects.length ? subjects : nodes;
    const bounds = {
        left: Math.min(...content.map(node => node.x)),
        top: Math.min(...content.map(node => node.y)),
        right: Math.max(...content.map(node => node.x + node.width)),
        bottom: Math.max(...content.map(node => node.y + node.height))
    };
    const middle = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
    let focus = middle;
    let bestScore = -Infinity;
    const candidates = content.filter(node => node.type === 'person');
    for (const candidate of (candidates.length ? candidates : content).slice(0, 160))
    {
        const center = geneoPreviewCenter(candidate);
        let score = 0;
        for (const node of content)
        {
            const point = geneoPreviewCenter(node);
            const distance = Math.hypot(point.x - center.x, point.y - center.y);
        if (distance < 650) score += (node.type === 'person' ? 4 : 1) * (1 - distance / 850);
        }
        score -= Math.hypot(center.x - middle.x, center.y - middle.y) / 10000;
        if (score > bestScore)
        {
            bestScore = score;
            focus = center;
        }
    }
    const nearby = content.filter(node =>
    {
        const center = geneoPreviewCenter(node);
        return Math.hypot(center.x - focus.x, center.y - focus.y) < 650;
    });
    const cluster = nearby.length ? nearby : content;
    const clusterBounds = {
        left: Math.min(...cluster.map(node => node.x)),
        top: Math.min(...cluster.map(node => node.y)),
        right: Math.max(...cluster.map(node => node.x + node.width)),
        bottom: Math.max(...cluster.map(node => node.y + node.height))
    };
    return { bounds, clusterBounds, focus };
}

function geneoPreviewFrame(scene, mode)
{
    const aspect = mode === 'square' ? 1 : 3 / 2;
    const { bounds, clusterBounds } = scene;
    const contentWidth = bounds.right - bounds.left;
    const contentHeight = bounds.bottom - bounds.top;
    const fitAll = mode === 'wide'
        ? contentWidth <= 900 && contentHeight <= 600
        : contentWidth <= 1000 && contentHeight <= 800;
    const target = fitAll ? bounds : clusterBounds;
    let width = Math.max(mode === 'square' ? 420 : 480, (target.right - target.left) * 1.08);
    let height = Math.max(mode === 'square' ? 420 : 320, (target.bottom - target.top) * 1.08);
    if (width / height < aspect) width = height * aspect;
    else height = width / aspect;
    const center = {
        x: (target.left + target.right) / 2,
        y: (target.top + target.bottom) / 2
    };
    return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

function geneoPreviewIntersects(node, frame)
{
    return node.x < frame.x + frame.width && node.x + node.width > frame.x
        && node.y < frame.y + frame.height && node.y + node.height > frame.y;
}

// One scoped lookup per preview derivation: board people by id and the board project's people.
function geneoPreviewLookup(board)
{
    return {
        boardPeople: new Map(board.diagram.people.map(person => [person.id, person])),
        projectPeople: projectPeopleIndex(acquireProjectReadModel(board.projectId)).rawById
    };
}

function geneoPreviewPersonPhotoId(person, lookup)
{
    const linked = person?.treePersonId ? lookup.projectPeople.get(person.treePersonId) : null;
    return person?.photoId || linked?.primaryPhotoId || null;
}

function geneoPreviewImage(node, board)
{
    return node.type === 'image' ? resolveGeneographImageSource(node, { board, diagram: board.diagram }).photo?.src || '' : '';
}

// A person's photo framed as the card frames it: the face region or crop of a square.
function geneoPreviewPersonPhoto(node, board, lookup, x, y, size)
{
    const person = lookup.boardPeople.get(node.personId);
    const avatar = person ? geneoPersonAvatarModel(person, board) : null;
    const photo = avatar?.photo;
    if (!photo?.src || photo.deletedAt) return '';
    const width = Number(photo.width), height = Number(photo.height);
    const href = escapeHtml(photo.src);
    if (!(width > 0 && height > 0))
        return `<image href="${href}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid slice"/>`;
    const source = geneoAvatarSourceRect(avatar, width, height, 1);
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="${source.x} ${source.y} ${source.width} ${source.height}" preserveAspectRatio="none">`
        + `<image href="${href}" width="${width}" height="${height}" preserveAspectRatio="none"/></svg>`;
}

function geneoPreviewMediaSignature(board, lookup)
{
    const ids = new Set();
    for (const node of board.diagram.nodes)
    {
        if (node.type === 'image' && node.imageRef?.scope === 'project') ids.add(node.imageRef.id);
        if (node.type !== 'person') continue;
        const photoId = geneoPreviewPersonPhotoId(lookup.boardPeople.get(node.personId), lookup);
        if (photoId) ids.add(photoId);
    }
    const archiveIds = new Set(board.diagram.nodes
        .filter(node => node.type === 'image' && node.imageRef?.scope === 'archive').map(node => node.imageRef.id));
    return [...[...ids].sort().map(id =>
    {
        const photo = getPhoto(id, { projectId: board.projectId });
        return `${id}:${photo?.updatedAt || ''}:${photo?.deletedAt || ''}:${photo?.src?.length || 0}`;
    }), ...[...archiveIds].sort().map(id =>
    {
        const file = archiveFileById(id, board.projectId);
        return `archive:${id}:${file?.updatedAt || ''}:${file ? archiveImageSource(file).length : 0}`;
    })].join('|');
}

function geneoPreviewPort(reference, byId, diagram)
{
    let node = byId.get(reference?.nodeId);
    if (!node && reference?.familyId)
    {
        const family = diagram.families.find(item => item.id === reference.familyId);
        const partners = diagram.nodes.filter(item => item.type === 'person'
            && family?.partnerIds.includes(item.personId) && byId.has(item.id));
        if (!partners.length) return null;
        const centers = partners.map(geneoPreviewCenter);
        return {
            x: centers.reduce((sum, point) => sum + point.x, 0) / centers.length,
            y: centers.reduce((sum, point) => sum + point.y, 0) / centers.length
        };
    }
    if (!node && reference?.connectionId)
    {
        const host = diagram.connections.find(item => item.id === reference.connectionId);
        const ends = host && geneoConnectionEnds(host, id => byId.get(id));
        const start = geneoPreviewPort(ends?.source, byId, diagram);
        const end = geneoPreviewPort(ends?.target, byId, diagram);
        const share = reference.at ?? .5;
        return start && end && { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share };
    }
    if (!node) return null;
    const center = geneoPreviewCenter(node);
    return reference.port === 'top' ? { x: center.x, y: node.y }
        : reference.port === 'bottom' ? { x: center.x, y: node.y + node.height }
            : reference.port === 'left' ? { x: node.x, y: center.y }
                : reference.port === 'right' ? { x: node.x + node.width, y: center.y }
                    : center;
}

function geneoPreviewNode(node, board, lookup)
{
    const { x, y, width, height } = node;
    const appearance = geneoResolveVisibleNodeAppearance(node, board.diagram);
    const fill = geneoPaintCssColor(appearance.fill);
    const stroke = geneoPaintCssColor(appearance.stroke);
    const previewInk = escapeHtml(geneoPaintCssColor(appearance.text, { disabledColor: 'var(--text-primary)' }));
    const outline = `fill="${escapeHtml(fill)}" stroke="${escapeHtml(stroke)}" stroke-width="2"`;
    if (node.type === 'drawing' && Array.isArray(node.points) && node.points.length > 1)
    {
        const points = node.points.map(point => `${x + point.x * width},${y + point.y * height}`).join(' ');
        return `<polyline points="${escapeHtml(points)}" fill="none" stroke="${escapeHtml(stroke)}" stroke-width="4"/>`;
    }
    if (node.type === 'shape' && node.shapeKind === 'ellipse')
        return `<ellipse cx="${x + width / 2}" cy="${y + height / 2}" rx="${width / 2}" ry="${height / 2}" ${outline}/>`;
    const radius = node.type === 'person' ? 10 : node.type === 'sticky' ? 3 : 7;
    let content = '';
    const image = geneoPreviewImage(node, board);
    if (node.type === 'image')
    {
        content = image ? `<image href="${escapeHtml(image)}" x="${x + 3}" y="${y + 3}"
            width="${Math.max(1, width - 6)}" height="${Math.max(1, height - 6)}" preserveAspectRatio="xMidYMid slice"/>`
            : `<path d="M ${x + width * .18} ${y + height * .73} L ${x + width * .43} ${y + height * .4}
               L ${x + width * .58} ${y + height * .58} L ${x + width * .73} ${y + height * .34}" fill="none" stroke="#879D93" stroke-width="5"/>`;
    }
    else if (node.type === 'person')
    {
        const photoSize = Math.min(height - 16, width * .27, 72);
        const avatar = geneoPersonAvatarPaint(appearance, board.diagram);
        const photo = geneoPreviewPersonPhoto(node, board, lookup, x + 8, y + 8, photoSize);
        content = `<rect x="${x + 8}" y="${y + 8}" width="${photoSize}" height="${photoSize}" rx="5" fill="${escapeHtml(photo ? 'transparent' : avatar.fill)}" stroke="${escapeHtml(photo ? 'none' : avatar.line)}"/>`
            + photo
            + `<rect x="${x + photoSize + 17}" y="${y + 15}" width="${Math.max(8, width - photoSize - 31)}" height="8" rx="4" fill="${previewInk}" opacity=".40"/>`
            + `<rect x="${x + photoSize + 17}" y="${y + 33}" width="${Math.max(8, (width - photoSize - 31) * .63)}" height="6" rx="3" fill="${previewInk}" opacity=".27"/>`;
    }
    else if (node.type === 'sticky' || node.type === 'text' || node.type === 'panel')
    {
        const lines = node.type === 'panel' ? 1 : 3;
        content = Array.from({ length: lines }, (_, index) =>
            `<rect x="${x + 14}" y="${y + 16 + index * 19}" width="${Math.max(10, (width - 28) * (index === 0 ? .7 : index === 1 ? .86 : .54))}"
                height="${index === 0 ? 8 : 5}" rx="3" fill="${previewInk}" opacity="${index === 0 ? .40 : .25}"/>`).join('');
    }
    else if (node.type === 'place')
    {
        const { fontSize, showIcon, inset } = geneoPlaceCardLayout(node, '');
        const unit = fontSize / 13, middle = y + height / 2;
        const lineX = inset + (showIcon ? 28 * unit : 0);
        content = (showIcon ? `<circle cx="${x + inset + 10 * unit}" cy="${middle}" r="${9 * unit}" fill="var(--geneo-place-icon)"/>` : '')
            + `<rect x="${x + lineX}" y="${middle - 4 * unit}" width="${Math.max(10, width - lineX - inset)}" height="${8 * unit}" rx="${4 * unit}" fill="${previewInk}" opacity=".40"/>`;
    }
    return `<g><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" ${outline}/>${content}</g>`;
}

function geneoPreviewFallback(board)
{
    const seed = [...board.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const offset = seed % 36;
    return `<svg class="geneo-preview-art" viewBox="0 0 400 184" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="400" height="184" fill="var(--tree-canvas-surface)"/>
        <path d="M ${95 + offset} 68 H 198 V 112 H ${307 - offset}" fill="none" stroke="var(--tree-connection)" stroke-width="3"/>
        <rect x="${45 + offset}" y="45" width="100" height="48" rx="6" fill="var(--geneo-place-fill)" stroke="var(--geneo-place-stroke)"/>
        <rect x="${258 - offset}" y="89" width="100" height="48" rx="6" fill="var(--geneo-place-fill)" stroke="var(--geneo-place-stroke)"/>
        <circle cx="${72 + offset}" cy="69" r="12" fill="var(--geneo-place-icon)"/>
        <circle cx="${285 - offset}" cy="113" r="12" fill="var(--geneo-place-icon)"/>
    </svg>`;
}

function geneoPreviewSvg(board, mode, nodes, scene, lookup)
{
    const frame = geneoPreviewFrame(scene, mode);
    const visible = nodes.filter(node => geneoPreviewIntersects(node, frame));
    const byId = new Map(nodes.map(node => [node.id, node]));
    const connections = board.diagram.connections.filter(connection =>
    {
        const source = geneoPreviewPort(connection.source, byId, board.diagram);
        const target = geneoPreviewPort(connection.target, byId, board.diagram);
        return connection.visible !== false && source && target && connection.style?.line?.enabled;
    }).map(connection =>
    {
        const ends = geneoConnectionEnds(connection, id => byId.get(id));
        const source = geneoPreviewPort(ends.source, byId, board.diagram);
        const target = geneoPreviewPort(ends.target, byId, board.diagram);
        const points = [source, ...(connection.route?.mode === 'manual' ? connection.route.waypoints || [] : []), target];
        const width = Math.max(2, connection.style.width || 2);
        const dash = geneoConnectionDashArray(connection.style.pattern, width);
        const markup = `<polyline points="${points.map(point => `${point.x},${point.y}`).join(' ')}" fill="none"
            stroke="${escapeHtml(geneoPaintCssColor(connection.style.line))}"
            stroke-width="${width}"
            ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
        return { key: connection.id, markup };
    });
    const background = geneoPaintCssColor(board.diagram.canvas.backgroundPaint, { disabledColor: '#111A17' });
    const items = geneoPaintSequence(board.diagram, visible, connections)
        .map(({ node, entry }) => entry ? entry.markup : geneoPreviewNode(node, board, lookup)).join('');
    return `<svg class="geneo-preview-art" viewBox="${frame.x} ${frame.y} ${frame.width} ${frame.height}"
        preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}"
            fill="${escapeHtml(background)}"/>
        ${items}
    </svg>`;
}

function renderGeneographBoardPreview(board, mode = 'wide')
{
    const cached = geneoBoardPreviewCache.get(board.id);
    const lookup = geneoPreviewLookup(board);
    const mediaSignature = geneoPreviewMediaSignature(board, lookup);
    const theme = document.documentElement.dataset.theme;
    if (cached?.board === board && cached.modifiedAt === board.modifiedAt
        && cached.mediaSignature === mediaSignature && cached.theme === theme && cached[mode])
        return cached[mode];
    const nodes = geneoPreviewVisibleNodes(board.diagram);
    const scene = nodes.length ? geneoPreviewScene(nodes) : null;
    const html = scene ? geneoPreviewSvg(board, mode, nodes, scene, lookup) : geneoPreviewFallback(board);
    const entry = cached?.board === board && cached.modifiedAt === board.modifiedAt
        && cached.mediaSignature === mediaSignature && cached.theme === theme
        ? cached : { board, modifiedAt: board.modifiedAt, mediaSignature, theme };
    entry[mode] = html;
    geneoBoardPreviewCache.set(board.id, entry);
    return html;
}
