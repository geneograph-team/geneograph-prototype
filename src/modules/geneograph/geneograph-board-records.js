// Geneograph board records: paint, appearance, labels, places, images, assets, record normalization and node sizes.

function geneoNumber(value, fallback, min = -Infinity, max = Infinity)
{
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function geneoEffectiveCanvasTool()
{
    return geneoCtrlSelectPressed && state.activeModule === 'Geneograph'
        && state.geneoView === 'board' && !modalBackdrop.classList.contains('open')
        && geneoCtrlSelectContext?.tool === state.geneoTool
        && geneoCtrlSelectContext?.boardId === selectedGeneographBoard()?.id
        ? 'select' : state.geneoTool;
}

function setGeneoCtrlSelectPressed(pressed)
{
    if (geneoCtrlSelectPressed === pressed) return;
    geneoCtrlSelectPressed = pressed;
    geneoCtrlSelectContext = pressed
        ? { tool: state.geneoTool, boardId: selectedGeneographBoard()?.id } : null;
    main.querySelector('.geneo-canvas-stage')?.classList.toggle('temporary-select-tool', pressed);
    if (pressed) setGeneographConnectionHoverTarget(null);
}
function normalizeGeneographLayerName(value)
{
    return String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, GENEO_LAYER_NAME_LIMIT);
}

function snapGeneographCoordinate(value)
{
    const number = geneoNumber(value, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
    return selectedGeneographDiagram()?.canvas.snapToGrid
        ? Math.round(number / GENEO_GRID_SIZE) * GENEO_GRID_SIZE
        : number;
}

function snapGeneographPoint(point)
{
    if (!point) return null;
    return {
        x: snapGeneographCoordinate(point.x),
        y: snapGeneographCoordinate(point.y)
    };
}

function geneoBoardColorGroups()
{
    const theme = geneoSharedPaletteTheme();
    const palette = TREE_PALETTE_DEFAULTS[theme];
    const names = theme === 'dark'
        ? ['editorialBlue', 'burgundy', 'viridian', 'antiqueOchre', 'amethyst', 'terracotta', 'petrol', 'smokyQuartz',
            'slateBlue', 'redwood', 'eucalyptus', 'agedBrass', 'heather', 'copper', 'steelTeal', 'mauve']
        : ['blue', 'coralRose', 'viridian', 'gold', 'amethyst', 'terracotta', 'petrol', 'smokyQuartz',
            'slateBlue', 'rose', 'eucalyptus', 'agedBrass', 'heather', 'peach', 'steelTeal', 'mauve'];
    const item = (key, color) => ({ name: geneoText('paint.colors.' + key), color: color.toUpperCase() });
    return [
        { name: geneoText('paint.groups.shared'), items: names.map((key, i) => item(key, palette[i + 1])) },
        { name: geneoText('paint.groups.neutral'), items: [
            item('ink', '#101817'), item('graphite', '#26312E'), item('neutral', palette.neutral),
            item('paper', '#FAFBFC')
        ] },
        { name: geneoText('paint.groups.brand'), items: [
            item('referenceDescendants', palette.descendants),
            item('success', geneoSemanticColor('--gg-status-success-accent')),
            item('warning', geneoSemanticColor('--gg-status-warning-accent')),
            item('conflictRed', geneoSemanticColor('--gg-status-error-accent'))
        ] }
    ];
}

function normalizeGeneoHexColor(value, fallback = '#101817')
{
    const text = String(value || '').trim();
    const short = text.match(/^#?([0-9a-f]{3})$/i);
    const full = text.match(/^#?([0-9a-f]{6})$/i);
    if (short)
    {
        return `#${short[1].split('').map(character => `${character}${character}`).join('')}`.toUpperCase();
    }
    if (full) return `#${full[1]}`.toUpperCase();
    const safeFallback = String(fallback || '#101817').match(/^#?([0-9a-f]{6})$/i);
    return safeFallback ? `#${safeFallback[1]}`.toUpperCase() : '#101817';
}

function normalizeGeneoPaint(value, fallback = {}, {
    forceEnabled = false,
    forceOpacity = null
} = {})
{
    const source = value && typeof value === 'object' ? value : {};
    const defaultPaint = fallback && typeof fallback === 'object' ? fallback : {};
    return {
        color: normalizeGeneoHexColor(source.color, defaultPaint.color || '#101817'),
        opacity: forceOpacity === null
            ? Math.round(geneoNumber(source.opacity, defaultPaint.opacity ?? 100, 0, 100))
            : Math.round(geneoNumber(forceOpacity, 100, 0, 100)),
        enabled: forceEnabled ? true : source.enabled !== false
    };
}

function geneoHexToRgb(color)
{
    const normalized = normalizeGeneoHexColor(color);
    return {
        r: Number.parseInt(normalized.slice(1, 3), 16),
        g: Number.parseInt(normalized.slice(3, 5), 16),
        b: Number.parseInt(normalized.slice(5, 7), 16)
    };
}

function geneoPaintCssColor(paint, { disabledColor = 'transparent' } = {})
{
    if (!paint?.enabled) return disabledColor;
    const { r, g, b } = geneoHexToRgb(paint.color);
    return `rgba(${r}, ${g}, ${b}, ${geneoNumber(paint.opacity, 100, 0, 100) / 100})`;
}

function geneoPersonActionGapColor(paint)
{
    return paint?.enabled && geneoNumber(paint.opacity, 100, 0, 100) === 100
        ? geneoPaintCssColor(paint)
        : 'transparent';
}

function isCanonicalGeneoPaint(paint, { mustBeEnabled = false, fixedOpacity = null } = {})
{
    return Boolean(
        paint
        && typeof paint === 'object'
        && /^#[0-9A-F]{6}$/.test(paint.color)
        && Number.isInteger(paint.opacity)
        && paint.opacity >= 0
        && paint.opacity <= 100
        && typeof paint.enabled === 'boolean'
        && (!mustBeEnabled || paint.enabled)
        && (fixedOpacity === null || paint.opacity === fixedOpacity)
    );
}

function geneoAppearance(value, defaults = {}, nodeType = '')
{
    const source = value && typeof value === 'object' ? value : {};
    const defaultPattern = defaults.strokePattern === 'dashed' ? 'dashed' : 'solid';
    const result = { ...defaults, ...source };
    result.shadowEnabled = geneoShadowOverride(source.shadowEnabled);
    if (!geneoSupportsLinkIndicator(nodeType) || typeof source.linkIndicator !== 'boolean') delete result.linkIndicator;
    if (nodeType === 'image') delete result.fill;
    else result.fill = normalizeGeneoPaint(source.fill ?? defaults.fill, defaults.fill);
    if (nodeType === 'image')
    {
        result.imageOpacity = Math.round(geneoNumber(source.imageOpacity, 100, 0, 100));
    }
    result.stroke = normalizeGeneoPaint(source.stroke ?? defaults.stroke, defaults.stroke);
    result.text = normalizeGeneoPaint(source.text, defaults.text, { forceEnabled: true });
    if (nodeType === 'person')
    {
        const sourceOverrides =
            source.paintOverrides
          && typeof source.paintOverrides
            === 'object'
                ? source.paintOverrides
                : {};

        result.paintOverrides = {
            fill:
            sourceOverrides.fill
            === true,

            stroke:
            sourceOverrides.stroke
            === true,

            text:
            sourceOverrides.text
            === true
        };
        result.styleOverrides = {
            strokeWidth: source.styleOverrides?.strokeWidth === true,
            strokePattern: source.styleOverrides?.strokePattern === true
        };
    }
    else
    {
        result.paintOverrides = {
            fill: source.paintOverrides?.fill === true,
            stroke: source.paintOverrides?.stroke === true,
            text: source.paintOverrides?.text === true
        };
    }
    result.strokePattern = ['solid', 'dashed'].includes(source.strokePattern) ? source.strokePattern : defaultPattern;
    result.strokeWidth = Math.round(geneoNumber(
        source.strokeWidth,
        defaults.strokeWidth || GENEO_STROKE_WIDTH_MIN,
        GENEO_STROKE_WIDTH_MIN,
        GENEO_STROKE_WIDTH_MAX
    ));
    if (Number.isFinite(Number(defaults.cornerRadius)))
    {
        result.cornerRadius = Math.round(geneoNumber(
            source.cornerRadius,
            defaults.cornerRadius,
            0,
            32
        ));
    }
    else
    {
        delete result.cornerRadius;
    }
    if (['text', 'sticky', 'place'].includes(nodeType))
    {
        result.fontSize = Math.round(geneoNumber(source.fontSize, defaults.fontSize, 8, 72));
    }
    else
    {
        delete result.fontSize;
    }
    if (nodeType === 'place') result.showIcon = source.showIcon !== false;
    else delete result.showIcon;
    return result;
}

function geneoFilenameStem(filename)
{
    return String(filename || '')
        .trim()
        .replace(/\.[^.]+$/, '')
        || 'Image';
}

// Project photos display through the Albums owner; board uploads through board provenance.
function geneoImageRecordDisplayName(record, board, projectPhoto)
{
    const shown = projectPhoto ? photoDisplayTitle(record)
        : record?.title ? record.title
            : geneoBoardSampleText('assets', record, 'displayName', record?.displayName, board);
    return String(shown || record?.filename || '').trim() || geneoText('node.image');
}

function normalizeGeneographImageRef(node)
{
    const source = node?.imageRef;

    if (
        source
        && ['project', 'archive', 'board'].includes(source.scope)
        && String(source.id || '').trim()
    )
    {
        return {
            scope: source.scope,
            id: String(source.id).trim()
        };
    }

    return null;
}

function normalizeGeneographShapeKind(value)
{
    const kind = String(value || '').trim().toLowerCase();
    return GENEO_SHAPE_KINDS.some(shape => shape.id === kind)
        ? kind
        : 'rectangle';
}

function geneoShapeDisplayLabel(value)
{
    return geneoText('shapes.' + normalizeGeneographShapeKind(value));
}

// Editor control vocabularies: stored values stay English identifiers.
function geneoPatternLabel(pattern)
{
    return geneoText('patterns.' + (GENEO_CONNECTION_PATTERNS.includes(pattern) ? pattern : 'solid'));
}

function geneoArrowLabel(arrows)
{
    return geneoText('arrows.' + (GENEO_CONNECTION_ARROWS.includes(arrows) ? arrows : 'none'));
}

function geneoConnectionPurposeLabel(purpose)
{
    return geneoText(purpose === 'visual' ? 'connect.purpose.visual' : 'connect.purpose.automatic');
}

function geneoGenderLabel(gender)
{
    return i18nT('people:common.' + (['male', 'female'].includes(gender) ? gender : 'unknown'));
}

// An item's outline is its border, but a pencil drawing is itself a stroke.
function geneoPaintSubject(property, types)
{
    return property === 'stroke' && !types.includes('drawing') ? 'border' : property;
}

function geneoStrokeFieldLabel(field, types)
{
    const subject = geneoPaintSubject('stroke', types);
    return geneoText(field === 'width' ? `editor.${subject}Width` : `controls.${subject}Pattern`);
}

function geneoPaintSubjectLabel(subject)
{
    return geneoText('paint.subjects.' + subject);
}

function geneoNodeTypeLabel(type)
{
    return geneoText('node.' + (GENEO_NODE_TYPE_LABEL_KEYS.includes(type) ? type : 'text'));
}

function normalizeGeneographDrawingPoints(value)
{
    const points = [];
    (Array.isArray(value) ? value : []).forEach(point =>
    {
        const x = Number(point?.x);
        const y = Number(point?.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const next = {
            x: geneoNumber(x, 0, 0, 1),
            y: geneoNumber(y, 0, 0, 1)
        };
        const previous = points.at(-1);
        if (previous && Math.hypot(next.x - previous.x, next.y - previous.y) < 0.0001) return;
        points.push(next);
    });
    return points;
}

function normalizeGeneographPlaceRef(node, projectId = selectedGeneographBoard()?.projectId || '')
{
    const source = node?.placeRef;
    if (!['project', 'board'].includes(source?.scope)) return null;
    const details = geneoPlaceDetails(source);
    if (!details.name) return null;
    const place = source.scope === 'project' ? getPlace(source.id) : null;
    // A card whose place is gone keeps its own details on the canvas.
    return place && place.projectId === projectId
        ? { scope: 'project', id: place.id, ...details } : { scope: 'board', ...details };
}

// A place card shows its own details; the linked place is read only to report
// the fields that differ and to translate unchanged sample names.
function resolveGeneographPlace(node, board = selectedGeneographBoard())
{
    const ref = normalizeGeneographPlaceRef(node, board?.projectId || '');
    if (!ref) return { ref: null, place: null, linked: false, differences: [], displayName: geneoText('node.place'), secondaryName: '' };
    const place = ref.scope === 'project' ? getPlace(ref.id) : null;
    const resolved = { ref, place, linked: Boolean(place), differences: place ? geneoPlaceDifferences(ref, place) : [] };
    const shown = geneoPlaceShownDetails(resolved);
    return { ...resolved, displayName: placePrimaryName(shown), secondaryName: placeSecondaryName(shown) };
}

function normalizeGeneographBoardAsset(asset)
{
    if (!asset || typeof asset !== 'object') return null;

    const id = String(asset.id || '').trim();
    const src = String(asset.src || '').trim();
    const mimeType = String(asset.mimeType || '').trim();

    if (
        !id
        || !PHOTO_UPLOAD_ALLOWED_TYPES.includes(mimeType)
    )
    {
        return null;
    }

    const filename = String(
        asset.filename || 'Uploaded image'
    ).trim() || 'Uploaded image';

    const now = new Date().toISOString();

    return {
        id,
        kind: 'photo',
        filename,
        displayName:
          String(asset.displayName || '').trim()
          || geneoFilenameStem(filename),
        src,
        mimeType,
        width: geneoNumber(asset.width, 0, 1),
        height: geneoNumber(asset.height, 0, 1),
        sizeBytes: geneoNumber(asset.sizeBytes, 0, 0),
        createdAt:
          Number.isFinite(Date.parse(asset.createdAt))
              ? asset.createdAt
              : now,
        updatedAt:
          Number.isFinite(Date.parse(asset.updatedAt))
              ? asset.updatedAt
              : now
    };
}

// A board-local copy of an Archive image, for .ggboard export and for
// keeping board images when the Archive file is deleted. Null when the
// image bytes or type are unavailable.
function geneoArchiveImageBoardAsset(file)
{
    if (!file || file.kind !== 'img') return null;
    const asset = normalizeGeneographBoardAsset({
        id: createRuntimeId('geneo-asset'),
        filename: file.name,
        src: archiveImageSource(file),
        mimeType: file.mimeType,
        width: file.width,
        height: file.height,
        sizeBytes: file.sizeBytes,
        createdAt: file.addedAt,
        updatedAt: file.updatedAt
    });
    return asset?.src ? asset : null;
}

function getGeneographBoardAsset(
    assetId,
    diagram = selectedGeneographDiagram()
)
{
    return (
        diagram?.assets || []
    ).find(asset => asset.id === assetId) || null;
}

function resolveGeneographImageSource(
    node,
    {
        board = selectedGeneographBoard(),
        diagram = board?.diagram
    } = {}
)
{
    const ref = normalizeGeneographImageRef(node);

    if (!ref)
    {
        return {
            ref: null,
            available: false,
            photo: null,
            displayName: geneoText('node.image'),
            filename: '',
            sourceLabel: geneoText('image.noSource')
        };
    }

    if (ref.scope === 'project')
    {
        const photo = getPhoto(ref.id, {
            projectId: board?.projectId || ''
        });

        if (!photo || photo.deletedAt)
        {
            return {
                ref,
                available: false,
                photo: null,
                displayName: geneoText('node.image'),
                filename: '',
                sourceLabel: geneoText('image.projectPhoto')
            };
        }

        return {
            ref,
            available: Boolean(photo.src),
            photo,
            displayName: geneoImageRecordDisplayName(photo, board, true),
            filename: String(photo.filename || photo.title || '').trim(),
            sourceLabel: geneoText('image.projectPhoto'),
            width: Number(photo.width) || 0,
            height: Number(photo.height) || 0,
            sizeBytes: Number(photo.sizeBytes) || 0
        };
    }

    if (ref.scope === 'archive')
    {
        const file = archiveFileById(ref.id, board?.projectId || '');
        const src = file?.kind === 'img' ? archiveImageSource(file) : '';
        const sourceLabel = geneoText('image.archiveImage');
        if (!src)
        {
            return {
                ref,
                available: false,
                photo: null,
                displayName: geneoText('node.image'),
                filename: '',
                sourceLabel
            };
        }
        // The renderers read an image source through the photo shape.
        const width = Number(file.width) || 0;
        const height = Number(file.height) || 0;
        return {
            ref,
            available: true,
            photo: { id: file.id, src, title: file.name, filename: file.name, width, height, updatedAt: file.updatedAt },
            displayName: String(file.name || '').trim() || geneoText('node.image'),
            filename: String(file.name || '').trim(),
            sourceLabel,
            width,
            height,
            sizeBytes: Number(file.sizeBytes) || 0
        };
    }

    const asset = getGeneographBoardAsset(ref.id, diagram);

    if (!asset)
    {
        return {
            ref,
            available: false,
            photo: null,
            displayName: geneoText('node.image'),
            filename: '',
            sourceLabel: geneoText('image.boardUpload')
        };
    }

    return {
        ref,
        available: Boolean(asset.src),
        photo: asset,
        displayName: geneoImageRecordDisplayName(asset, board, false),
        filename: String(asset.filename || '').trim(),
        sourceLabel: geneoText('image.boardUpload'),
        width: Number(asset.width) || 0,
        height: Number(asset.height) || 0,
        sizeBytes: Number(asset.sizeBytes) || 0
    };
}

function geneoImageSourceName(node)
{
    const source = resolveGeneographImageSource(node);
    return source.available ? source.displayName : geneoText('node.image');
}

function pruneGeneographBoardAssets(
    diagram = selectedGeneographDiagram()
)
{
    if (!diagram) return false;

    const referencedIds = new Set(
        diagram.nodes
            .filter(node =>
                node.type === 'image'
            && node.imageRef?.scope === 'board'
            && node.imageRef.id
            )
            .map(node => node.imageRef.id)
    );
    diagram.people?.forEach(person =>
    {
        if (person.photoAssetId) referencedIds.add(person.photoAssetId);
    });

    const assets = Array.isArray(diagram.assets)
        ? diagram.assets
        : [];

    const nextAssets = assets.filter(asset =>
        referencedIds.has(asset.id)
    );

    if (nextAssets.length === assets.length) return false;

    diagram.assets = nextAssets;
    return true;
}

function uniqueGeneographBoardAssetId(
    diagram = selectedGeneographDiagram()
)
{
    let id;

    do
    {
        id = createRuntimeId('geneo-asset');
    } while (
        diagram?.assets?.some(asset => asset.id === id)
    );

    return id;
}

function createGeneographBoardAsset(
    draft,
    diagram = selectedGeneographDiagram()
)
{
    if (!diagram || !photoUploadDraftIsValid(draft)) return null;

    diagram.assets = Array.isArray(diagram.assets)
        ? diagram.assets
        : [];

    const now = new Date().toISOString();
    const filename = String(
        draft.filename || 'Uploaded image'
    ).trim() || 'Uploaded image';

    const asset = {
        id: uniqueGeneographBoardAssetId(diagram),
        kind: 'photo',
        filename,
        displayName: geneoFilenameStem(filename),
        src: draft.src,
        mimeType: draft.mimeType,
        width: draft.width,
        height: draft.height,
        sizeBytes: draft.sizeBytes,
        createdAt: now,
        updatedAt: now
    };

    diagram.assets.push(asset);
    return asset;
}

function geneoImageNodeSize(source)
{
    const defaults = geneoNodeDefaults('image');
    const sourceWidth = Number(source?.width);
    const sourceHeight = Number(source?.height);

    if (
        !Number.isFinite(sourceWidth)
        || !Number.isFinite(sourceHeight)
        || sourceWidth <= 0
        || sourceHeight <= 0
    )
    {
        return {
            width: defaults.width,
            height: defaults.height
        };
    }

    // Exact for normal photo ratios; extreme panoramas remain manageable
    // and are shown uncropped through object-fit: contain.
    const ratio = Math.min(
        2.4,
        Math.max(.45, sourceWidth / sourceHeight)
    );

    let width = defaults.width;
    let height = width / ratio;

    if (height < defaults.minHeight)
    {
        height = defaults.minHeight;
        width = height * ratio;
    }

    if (height > 360)
    {
        height = 360;
        width = height * ratio;
    }

    return {
        width: Math.round(Math.max(defaults.minWidth, width)),
        height: Math.round(Math.max(defaults.minHeight, height))
    };
}

function normalizeGeneographRuntimeData()
{
    state.geneoShapeKind = normalizeGeneographShapeKind(state.geneoShapeKind);
    sampleData.boards.forEach(board => geneoApplyThemeDefaultsToDiagram(board.diagram));
    const boardIds = new Set(sampleData.boards.map(board => board.id));
    Object.keys(state.geneoBoardViewports || {}).forEach(boardId =>
    {
        if (!boardIds.has(boardId)) clearGeneographViewport(boardId);
    });
}

function normalizeGeneographBoardRecord(board)
{
        board.id = String(board.id || createRuntimeId('board'));
        board.projectId = String(board.projectId || '');
        board.title = String(board.title || 'Untitled canvas').trim() || 'Untitled canvas';
        board.description = String(board.description || '').trim();
        board.collectionIds = normalizeGeneographIdArray(board.collectionIds);
        board.favorite = Boolean(board.favorite);
        board.archived = Boolean(board.archived);
        board.modifiedAt = Number.isFinite(Date.parse(board.modifiedAt)) ? board.modifiedAt : new Date().toISOString();
        const source = board.diagram && typeof board.diagram === 'object' ? board.diagram : createEmptyGeneographDiagram();
        const canvas = source.canvas && typeof source.canvas === 'object' ? source.canvas : {};
        const backgroundPattern = ['dots', 'grid', 'clear'].includes(canvas.backgroundPattern)
            ? canvas.backgroundPattern
            : 'dots';
        const diagram = {
            themeProvenanceVersion: 1,
            canvas: {
                backgroundPaint: normalizeGeneoPaint(
                    canvas.backgroundPaint,
                    { color: geneoDefaultCanvasColor(), opacity: 100, enabled: true },
                    { forceEnabled: true, forceOpacity: 100 }
                ),
                backgroundOverride: canvas.backgroundOverride === true,
                backgroundPattern,
                semanticZoom: canvas.semanticZoom !== false,
                snapToGrid: Boolean(canvas.snapToGrid),
                alwaysShowSockets: Boolean(canvas.alwaysShowSockets),
                shadowEnabled: canvas.shadowEnabled !== false,
                linkIndicators: canvas.linkIndicators === true,
                colorPersonCardsByGender:
              Boolean(canvas.colorPersonCardsByGender)
            },
            personCardDefaults:
            normalizeGeneographPersonCardSettings(
                source.personCardDefaults
            ),
            cardAppearanceDefaults: normalizeGeneoCardAppearances(
                source.cardAppearanceDefaults,
                source.personCardDefaults?.cornerRadius ?? 8
            ),
            connectionDefaults: geneoNormalizeConnectionDefaults(source.connectionDefaults),
            assets: [],
            people: [],
            families: [],
            nodes: [],
            connections: []
        };
        const assetIds = new Set();

        (Array.isArray(source.assets) ? source.assets : [])
            .forEach(sourceAsset =>
            {
                const asset = normalizeGeneographBoardAsset(sourceAsset);

                if (!asset || assetIds.has(asset.id)) return;

                assetIds.add(asset.id);
                diagram.assets.push(asset);
            });
        const personIds = new Set();
        (Array.isArray(source.people) ? source.people : []).forEach(person =>
        {
            if (!person || !person.id || personIds.has(person.id)) return;
            personIds.add(person.id);
            const treePersonId = person.treePersonId ? String(person.treePersonId) : null;
            const names = normalizeGeneographPersonNames(person);
            const livingStatus = ['Living', 'Deceased', 'Unknown'].includes(person.livingStatus)
                ? person.livingStatus
                : 'Unknown';
            diagram.people.push({
                id: String(person.id), treePersonId,
                syncState: ['local', 'linked', 'modified'].includes(person.syncState) ? person.syncState : (treePersonId ? 'linked' : 'local'),
                names,
                ...(['mother', 'father'].includes(person.placeholderRole) ? { placeholderRole: person.placeholderRole } : {}),
                gender: ['male', 'female', 'unknown'].includes(person.gender)
                    ? person.gender
                    : 'unknown',
                livingStatus,
                birth: normalizeGeneographPersonVital(person.birth, board.projectId),
                death: normalizeGeneographPersonVital(person.death, board.projectId),
                photoId: person.photoId || null,
                photoAssetId: assetIds.has(person.photoAssetId) ? person.photoAssetId : null,
                photoCrop:
              person.photoCrop
                  ? normalizePersonPhotoCrop(
                      person.photoCrop
                  )
                  : null,
                photoRegion: normalizeFaceRegion(person.photoRegion, FACE_REGION_MIN)
            });
        });
        const nodeIds = new Set();

        (Array.isArray(source.nodes) ? source.nodes : [])
            .forEach((node, index) =>
            {
                if (
                    !node
              || !node.id
              || nodeIds.has(node.id)
              || !GENEO_NODE_TYPES.has(node.type)
                )
                {
                    return;
                }

                if (
                    node.type === 'person'
              && !personIds.has(node.personId)
                )
                {
                    return;
                }

                nodeIds.add(node.id);

                const defaults = geneoNodeDefaults(node.type);

                const normalizedNode = {
                    ...node,
                    id: String(node.id),
                    type: node.type,
                    name: String(node.name || '').trim().slice(0, 80),
                    x: geneoNumber(
                        node.x,
                        120 + index * 18,
                        -GENEO_WORLD_LIMIT,
                        GENEO_WORLD_LIMIT
                    ),
                    y: geneoNumber(
                        node.y,
                        120 + index * 18,
                        -GENEO_WORLD_LIMIT,
                        GENEO_WORLD_LIMIT
                    ),
                    width: geneoNumber(
                        node.width,
                        defaults.width,
                        defaults.minWidth,
                        node.type === 'person'
                            ? defaults.maxWidth
                            : 10000
                    ),
                    height: geneoNumber(
                        node.height,
                        defaults.height,
                        defaults.minHeight,
                        node.type === 'person'
                            ? defaults.maxHeight
                            : 10000
                    ),
                    parentPanelId: node.parentPanelId || null,
                    order: geneoNumber(node.order, index + 1),
                    visible: node.visible !== false,
                    locked: Boolean(node.locked),
                    appearance: geneoAppearance(
                        node.appearance,
                        defaults.appearance,
                        node.type
                    )
                };
                if (node.type === 'person')
                {
                    const sourcePersonCard =
                        node.personCard
                && typeof node.personCard === 'object'
                            ? node.personCard
                            : {};

                    normalizedNode.personCard =
                        normalizeGeneographPersonCardOverrides(
                            sourcePersonCard,
                            'manual',
                            diagram.personCardDefaults.style
                        );

                    ensureGeneographPersonCardSize(
                        normalizedNode,
                        diagram
                    );
                }
                if (node.type === 'shape')
                {
                    normalizedNode.shapeKind = normalizeGeneographShapeKind(node.shapeKind);
                }
                else
                {
                    delete normalizedNode.shapeKind;
                }
                if (node.type === 'drawing')
                {
                    normalizedNode.points = normalizeGeneographDrawingPoints(node.points);
                    if (normalizedNode.points.length < 2) return;
                }
                else
                {
                    delete normalizedNode.points;
                }
                if (node.type === 'place')
                {
                    normalizedNode.placeRef =
                        normalizeGeneographPlaceRef(
                            node,
                            board.projectId
                        );

                    if (!normalizedNode.placeRef)
                    {
                        return;
                    }

                    normalizedNode.placeSizeMode =
                        node.placeSizeMode === 'manual'
                            ? 'manual'
                            : 'auto';

                    delete normalizedNode.placeId;
                    delete normalizedNode.placeName;
                    delete normalizedNode.title;
                }
                else
                {
                    delete normalizedNode.placeRef;
                    delete normalizedNode.placeSizeMode;
                }
                if (node.type === 'panel')
                {
                    normalizedNode.title =
                        String(node.title ?? '')
                            .trim()
                            .slice(0, 160);

                    normalizedNode.description =
                        String(node.description || '')
                            .trim()
                            .slice(0, 500);
                }
                else
                {
                    delete normalizedNode.description;
                }

                if (node.type === 'image')
                {
                    normalizedNode.imageRef = normalizeGeneographImageRef(node);
                    normalizedNode.imageCrop = geneoNormalizeImageCrop(node.imageCrop);
                }

                // A sticky whose note is gone keeps its own text on the canvas.
                const noteId = node.type === 'sticky' && node.noteRef?.scope === 'project'
                    ? String(node.noteRef.id || '').trim() : '';
                if (noteId && getNote(noteId, { projectId: board.projectId, includeArchived: true }))
                {
                    normalizedNode.noteRef = { scope: 'project', id: noteId };
                }
                else delete normalizedNode.noteRef;

                diagram.nodes.push(normalizedNode);
            });
        diagram.nodes.forEach(node =>
        {
            const parent = diagram.nodes.find(candidate => candidate.id === node.parentPanelId && candidate.type === 'panel');
            if (!parent || parent.id === node.id) node.parentPanelId = null;
        });
        pruneGeneographBoardAssets(diagram);
        const familyIds = new Set();
        (Array.isArray(source.families) ? source.families : []).forEach(family =>
        {
            if (!family || !family.id || familyIds.has(family.id)) return;
            const partnerIds = normalizeGeneographIdArray(family.partnerIds).filter(id => personIds.has(id)).slice(0, 2);
            const children = [];
            (Array.isArray(family.children) ? family.children : []).forEach(child =>
            {
                if (!child || !personIds.has(child.personId) || children.some(item => item.personId === child.personId)) return;
                const membership = { personId: child.personId, parentageType: String(child.parentageType || 'unknown') };
                const parentTypes = partnerIds.filter(id => typeof child.parentChildTypes?.[id] === 'string');
                if (parentTypes.length)
                    membership.parentChildTypes = Object.fromEntries(parentTypes.map(id => [id, child.parentChildTypes[id]]));
                children.push(membership);
            });
            if (!partnerIds.length && !children.length) return;
            familyIds.add(family.id);
            diagram.families.push({
                id: String(family.id),
                partnerIds,
                children,
                relationshipType: String(family.relationshipType || 'Married'),
                relationshipStatus: String(family.relationshipStatus || 'active'),
                events: Array.isArray(family.events) ? family.events.map(event => ({ ...event, date: normalizeGenealogyDateInput(event.date) })) : []
            });
        });
        const connectionIds = new Set();
        const rawConnections = new Map((Array.isArray(source.connections) ? source.connections : []).filter(Boolean)
            .map(connection => [connection.id, connection]));
        // Branches share a trunk from a card, or from a plain line between two cards.
        const keepsBranch = connection =>
        {
            const host = rawConnections.get(connection.source?.connectionId);
            return connection.kind === 'visual' && typeof connection.branchId === 'string' && Boolean(connection.source?.nodeId
                || host && host.kind !== 'family-child' && !host.branchId && host.source?.nodeId && host.target?.nodeId);
        };
        const resolvable = geneoResolvableConnectionIds((Array.isArray(source.connections) ? source.connections : []).filter(Boolean), nodeIds, familyIds);
        (Array.isArray(source.connections) ? source.connections : []).forEach(connection =>
        {
            if (!connection || !connection.id || connectionIds.has(connection.id) || !resolvable.has(connection.id)) return;
            connectionIds.add(connection.id);
            diagram.connections.push({
                id: String(connection.id),
                kind: ['family-partner', 'family-child', 'family-sibling', 'visual'].includes(connection.kind) ? connection.kind : 'visual',
                visible: connection.visible !== false,
                name: normalizeGeneographLayerName(
                    connection.name
                ),
                familyId: familyIds.has(connection.familyId) ? connection.familyId : null,
                ...(keepsBranch(connection) ? { branchId: connection.branchId } : {}),
                source: { ...connection.source }, target: { ...connection.target },
                style: geneoNormalizeConnectionOverrides(connection.style, connection.kind),
                ...(typeof connection.showRelationshipDates === 'boolean'
                    ? { showRelationshipDates: connection.showRelationshipDates } : {}),
                route: {
                    mode: connection.route?.mode === 'manual' ? 'manual' : 'auto',
                    waypoints: (Array.isArray(connection.route?.waypoints) ? connection.route.waypoints : []).map(point => ({
                        x: geneoNumber(point?.x, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT),
                        y: geneoNumber(point?.y, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT)
                    })),
                    ...((connection.kind === 'family-child' || keepsBranch(connection)) && connection.route?.mode !== 'manual'
                        && Number.isFinite(connection.route?.railY)
                        ? { railY: geneoNumber(connection.route.railY, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT) }
                        : {})
                }
            });
        });
        geneoReplaceBoardDiagram(board, diagram);
    return board;
}

function geneoNodeDefaults(type)
{
    const common = {
        appearance: {
            fill: { color: geneoThemeColor('#18211F', '#FFFFFF'), opacity: 100, enabled: true },
            stroke: { color: geneoThemeColor('#52615D', '#8FA99A'), opacity: 100, enabled: true },
            strokeWidth: 1,
            strokePattern: 'solid',
            shadowEnabled: null,
            text: { color: geneoThemeColor('#F1F5F3', '#17251E'), opacity: 100, enabled: true },
            paintOverrides: { fill: false, stroke: false, text: false }
        }
    };

    if (type === 'person')
    {
        const geometry =
            GENEO_PERSON_CARD_GEOMETRY
                .chart;

        return {
            ...common,

            appearance: {
                ...common.appearance,

                paintOverrides: {
                    fill: false,
                    stroke: false,
                    text: false
                }
            },

            width:
            geometry.width,

            height:
            geometry.height,

            /*
           * Normalization uses the full style
           * envelope, then applies the selected
           * style limits.
           */
            minWidth: 170,
            maxWidth: 700,
            minHeight: 100,
            maxHeight: 660
        };
    }

    if (type === 'image')
    {
        const appearance = { ...common.appearance, cornerRadius: 8, imageOpacity: 100 };
        delete appearance.fill;
        return {
            ...common,
            appearance,
            width: 280,
            height: 200,
            minWidth: 160,
            minHeight: 120
        };
    }

    if (type === 'sticky')
    {
        return {
            ...common,
            width: 220,
            height: 200,
            minWidth: 160,
            minHeight: 120,
            appearance: {
                ...common.appearance,
                fill: {
                    color: geneoThemeColor('#D4AA6B', '#FFF2CF'),
                    opacity: 100,
                    enabled: true
                },
                stroke: {
                    color: geneoThemeColor('#A77C3F', '#A77C3F'),
                    opacity: 100,
                    enabled: true
                },
                strokeWidth: 1,
                strokePattern: 'solid',
                text: {
                    color: geneoThemeColor('#241C10', '#4F4326'),
                    opacity: 100,
                    enabled: true
                },
                cornerRadius: 8,
                fontSize: 15
            }
        };
    }

    if (type === 'text')
    {
        return {
            ...common,

            width: 320,
            height: 80,
            minWidth: 120,
            minHeight: 48,

            appearance: {
                ...common.appearance,

                /*
             * Text blocks are transparent by default.
             * The stored colors remain available so
             * Background / Stroke can be restored
             * directly from the Appearance inspector.
             */
                fill: {
                    ...common.appearance.fill,
                    enabled: false
                },

                stroke: {
                    ...common.appearance.stroke,
                    enabled: false
                },

                strokeWidth: 1,
                strokePattern: 'solid',

                text: {
                    ...common.appearance.text
                },

                cornerRadius: 8,
                fontSize: 18
            }
        };
    }

    if (type === 'shape')
    {
        const tones = geneoSharedPaletteTones('descendants');
        return {
            ...common,
            width: 180,
            height: 120,
            minWidth: 60,
            minHeight: 60,
            appearance: {
                ...common.appearance,
                fill: { color: tones.detail.toUpperCase(), opacity: 100, enabled: true },
                stroke: { color: tones['detail-outline'].toUpperCase(), opacity: 100, enabled: true },
                text: { color: tones.ink.toUpperCase(), opacity: 100, enabled: true },
                strokeWidth: 2,
                strokePattern: 'solid',
                cornerRadius: 8
            }
        };
    }

    if (type === 'drawing')
    {
        return {
            ...common,
            width: 160,
            height: 100,
            minWidth: 12,
            minHeight: 12,
            appearance: {
                ...common.appearance,
                fill: { ...common.appearance.fill, enabled: false },
                stroke: { color: geneoThemeColor('#D9E5E1', '#526B5C'), opacity: 100, enabled: true },
                strokeWidth: 2,
                strokePattern: 'solid'
            }
        };
    }

    if (type === 'place')
    {
        return {
            ...common,
            width: 240,
            height: 54,
            minWidth: 96,
            minHeight: 44,
            appearance: {
                ...common.appearance,
                fill: { color: geneoSemanticColor('--geneo-place-fill'), opacity: 100, enabled: true },
                stroke: { color: geneoSemanticColor('--geneo-place-stroke'), opacity: 100, enabled: true },
                strokeWidth: 1,
                strokePattern: 'solid',
                text: { color: geneoSemanticColor('--geneo-place-text'), opacity: 100, enabled: true },
                cornerRadius: 8,
                fontSize: 13,
                showIcon: true
            }
        };
    }

    return {
        ...common,
        width: 480,
        height: 320,
        minWidth: 240,
        minHeight: 180,

        appearance: {
            ...common.appearance,

            fill: {
                ...common.appearance.fill,
                opacity: 68
            },

            strokePattern: 'dashed',
            cornerRadius: 8
        }
    };
}

function geneoNodeMinimumSize(
    node,
    width = node?.width
)
{
    if (node?.type === 'person')
    {
        return geneoPersonCardMinimumSize(
            node,
            width
        );
    }

    const defaults =
        geneoNodeDefaults(
            node?.type
        );

    return {
        width:
          defaults.minWidth,

        height:
          defaults.minHeight
    };
}

function geneoNodeMaximumSize(
    node
)
{
    if (node?.type === 'person')
    {
        const geometry =
            geneoPersonCardGeometry(
                node
            );

        return {
            width: geometry.maxWidth,
            height: geometry.maxHeight
        };
    }

    return {
        width: 10000,
        height: 10000
    };
}
