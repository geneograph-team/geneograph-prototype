const GENEO_BOARD_FILE_FORMAT = 'geneograph-board';
const GENEO_BOARD_FILE_VERSION = 1;
const GENEO_BOARD_FILE_MAX_BYTES = 100 * 1024 * 1024;
// Board-file identifiers are written into editor markup, so imports accept only the token shape the app creates.
const GENEO_BOARD_FILE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;

// Board file errors carry a stable code; the message is the localized catalog text.
function geneoBoardFileError(code)
{
    const error = new Error(geneoText(`boardFiles.errors.${code}`));
    error.name = 'GeneoBoardFileError';
    error.code = code;
    return error;
}

function geneoBoardFileErrorToast(error, fallbackKey)
{
    if (error?.name === 'GeneoBoardFileError') showToast(error.message);
    else geneoToast(fallbackKey);
}

function geneoBoardImageData(src)
{
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src || '');
    if (!match || !PHOTO_UPLOAD_ALLOWED_TYPES.includes(match[1].toLowerCase()))
        throw geneoBoardFileError('imageType');
    const bytes = Math.floor(match[2].length * 3 / 4) - (match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0);
    if (bytes < 1 || bytes > PHOTO_UPLOAD_MAX_BYTES)
        throw geneoBoardFileError('imageTooLarge');
    const signature = atob(match[2].slice(0, 48));
    const valid = match[1].toLowerCase() === 'image/png'
        ? signature.charCodeAt(0) === 137 && signature.slice(1, 4) === 'PNG'
        : match[1].toLowerCase() === 'image/jpeg'
            ? signature.charCodeAt(0) === 255 && signature.charCodeAt(1) === 216
            : signature.slice(0, 4) === 'RIFF' && signature.slice(8, 12) === 'WEBP';
    if (!valid) throw geneoBoardFileError('imageInvalidData');
    return { mimeType: match[1].toLowerCase(), bytes };
}

function geneoBoardBlobDataUrl(blob)
{
    return new Promise((resolve, reject) =>
    {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(geneoBoardFileError('imageUnreadable'));
        reader.readAsDataURL(blob);
    });
}

async function geneoBoardEmbeddedSource(src)
{
    if (String(src || '').startsWith('data:'))
    {
        geneoBoardImageData(src);
        return src;
    }
    try
    {
        const response = await fetch(src);
        if (!response.ok) throw new Error('Image request failed');
        const blob = await response.blob();
        if (!PHOTO_UPLOAD_ALLOWED_TYPES.includes(blob.type) || blob.size > PHOTO_UPLOAD_MAX_BYTES)
            throw geneoBoardFileError('imageUnavailableOrTooLarge');
        const dataUrl = await geneoBoardBlobDataUrl(blob);
        geneoBoardImageData(dataUrl);
        return dataUrl;
    }
    catch (error)
    {
        if (error.code === 'imageUnavailableOrTooLarge') throw error;
        // file:// previews cannot always fetch their own bundled assets.
        const image = await new Promise((resolve, reject) =>
        {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = () => reject(geneoBoardFileError('imageNotEmbedded'));
            element.src = src;
        });
        try
        {
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext('2d').drawImage(image, 0, 0);
            const dataUrl = canvas.toDataURL('image/png');
            geneoBoardImageData(dataUrl);
            return dataUrl;
        }
        catch (_)
        {
            throw geneoBoardFileError('imageNotEmbedded');
        }
    }
}

// Board vital and family event dates can name a project Place. A file also carries the
// place's name as text, and an import keeps the link only to a Place of the target project.
function geneoBoardFileDatePlaces(diagram)
{
    const dates = [];
    for (const person of diagram.people || [])
        for (const vital of ['birth', 'death']) dates.push(person?.[vital]);
    for (const family of diagram.families || [])
        for (const event of family?.events || []) dates.push(event, event?.date);
    return dates.filter(date => date && typeof date === 'object' && typeof date.placeId === 'string' && date.placeId);
}

// The board as the project's own validation would see it once imported.
function geneoBoardFileContractErrors(board, projectId)
{
    const project = validProjectById(projectId);
    const records = { boards: [board] };
    for (const key of ['people', 'families', 'places', 'media', 'archiveFiles', 'notes'])
        records[key] = (sampleData[key] || []).filter(record => record.projectId === projectId);
    const owner = 'boards/' + board.id;
    return validateProjectDraft(project, records)
        .filter(error => error === owner || error.startsWith(owner + '.') || error.startsWith(owner + '/') || error.startsWith(owner + ' '));
}

async function buildGeneographBoardFile(board = selectedGeneographBoard())
{
    if (!board) throw geneoBoardFileError('openBoardFirst');
    if (state.geneoInlineEditNodeId) commitGeneoInlineEdit(false);
    // Capture the whole board before the first await so the file holds one revision.
    const diagram = structuredClone(board.diagram);
    const { title, description } = board;
    const viewport = structuredClone(captureGeneographViewport(board.id) || geneoSavedViewport(board.id) || null);
    // A Tree photo is embedded with the face region or crop that the Tree card shows.
    const personPhotos = new Map(diagram.people.map(person =>
    {
        if (person.photoId) return [person.id, { photoId: person.photoId }];
        const treePerson = person.treePersonId ? getPerson(person.treePersonId) : null;
        if (!treePerson?.primaryPhotoId) return [person.id, null];
        const region = photoPersonRegion(getPhoto(treePerson.primaryPhotoId, { projectId: board.projectId }), treePerson.id);
        return [person.id, { photoId: treePerson.primaryPhotoId, tree: true, region,
            crop: region ? null : structuredClone(treePerson.primaryPhotoCrop || null) }];
    }));
    const assetById = new Map(diagram.assets.map(asset => [asset.id, asset]));
    const projectPhotoAssets = new Map();
    for (const asset of diagram.assets)
    {
        asset.src = await geneoBoardEmbeddedSource(asset.src);
        asset.mimeType = geneoBoardImageData(asset.src).mimeType;
    }
    const embedProjectPhoto = async photoId =>
    {
        if (projectPhotoAssets.has(photoId)) return projectPhotoAssets.get(photoId);
        const photo = getPhoto(photoId, { projectId: board.projectId });
        if (!photo || photo.deletedAt) throw geneoBoardFileError('photoUnavailable');
        const src = await geneoBoardEmbeddedSource(photo.src);
        const asset = {
            id: createRuntimeId('geneo-asset'),
            kind: 'photo', filename: photo.filename || 'Photo',
            displayName: photo.title || photo.filename || 'Photo',
            src, mimeType: geneoBoardImageData(src).mimeType,
            width: photo.width || 0, height: photo.height || 0,
            sizeBytes: geneoBoardImageData(src).bytes,
            createdAt: photo.createdAt || new Date().toISOString(),
            updatedAt: photo.updatedAt || new Date().toISOString()
        };
        diagram.assets.push(asset);
        assetById.set(asset.id, asset);
        projectPhotoAssets.set(photoId, asset.id);
        return asset.id;
    };
    const archiveImageAssets = new Map();
    const embedArchiveImage = async fileId =>
    {
        if (archiveImageAssets.has(fileId)) return archiveImageAssets.get(fileId);
        const asset = geneoArchiveImageBoardAsset(archiveFileById(fileId, board.projectId));
        if (!asset) throw geneoBoardFileError('imageUnavailable');
        asset.src = await geneoBoardEmbeddedSource(asset.src);
        const data = geneoBoardImageData(asset.src);
        asset.mimeType = data.mimeType;
        asset.sizeBytes = data.bytes;
        diagram.assets.push(asset);
        assetById.set(asset.id, asset);
        archiveImageAssets.set(fileId, asset.id);
        return asset.id;
    };
    // A .ggboard file carries a linked note as a board-only sticky (#756).
    for (const node of diagram.nodes) geneoUnlinkStickyNote(node, board);
    for (const date of geneoBoardFileDatePlaces(diagram))
    {
        const place = getPlace(date.placeId);
        if (place?.projectId === board.projectId && !String(date.placeText || '').trim()) date.placeText = place.name;
    }
    // The linked place's name lets an import recognise the place again.
    for (const node of diagram.nodes)
    {
        if (node.type !== 'place') continue;
        const { ref, place } = resolveGeneographPlace(node, board);
        node.placeRef = place ? { ...ref, fallbackName: placePrimaryName(place) } : ref;
    }
    for (const node of diagram.nodes)
    {
        if (node.type !== 'image') continue;
        const ref = normalizeGeneographImageRef(node);
        if (ref?.scope === 'project') node.imageRef = { scope: 'board', id: await embedProjectPhoto(ref.id) };
        else if (ref?.scope === 'archive') node.imageRef = { scope: 'board', id: await embedArchiveImage(ref.id) };
        else if (!ref || !assetById.has(ref.id)) throw geneoBoardFileError('imageUnavailable');
    }
    for (const person of diagram.people)
    {
        if (person.photoAssetId && assetById.has(person.photoAssetId)) continue;
        const photo = personPhotos.get(person.id);
        if (!photo) continue;
        person.photoAssetId = await embedProjectPhoto(photo.photoId);
        if (photo.tree)
        {
            person.photoRegion = photo.region;
            person.photoCrop = photo.crop;
        }
    }
    const payload = {
        format: GENEO_BOARD_FILE_FORMAT, version: GENEO_BOARD_FILE_VERSION,
        exportedAt: new Date().toISOString(), sourceProjectId: board.projectId,
        board: { title, description, diagram },
        viewport
    };
    const json = JSON.stringify(payload);
    if (new Blob([json]).size > GENEO_BOARD_FILE_MAX_BYTES)
        throw geneoBoardFileError('fileTooLarge');
    return json;
}

async function renderGeneographBoardFileExport()
{
    try
    {
        const board = selectedGeneographBoard();
        const revision = board && geneoExportBoardRevision(board);
        const blob = new Blob([await buildGeneographBoardFile(board)], { type: 'application/json' });
        geneoAssertExportBoardRevision(revision);
        return { ok: true, revision, blob };
    }
    catch (error)
    {
        if (error.name === 'GeneoBoardFileError') return { ok: false, message: error.message };
        console.error('Geneograph canvas file export failed:', error);
        return geneoExportFailure(error, 'boardFiles.exportFailed');
    }
}

function validateGeneographBoardFile(payload)
{
    if (!payload || payload.format !== GENEO_BOARD_FILE_FORMAT || payload.version !== GENEO_BOARD_FILE_VERSION)
        throw geneoBoardFileError('unsupported');
    const board = payload.board;
    const diagram = board?.diagram;
    if (!board || typeof board.title !== 'string' || board.title.length > 160
        || typeof board.description !== 'string' || board.description.length > 500
        || !diagram || typeof diagram !== 'object'
        || !diagram.canvas || !diagram.personCardDefaults
        || !['assets', 'people', 'families', 'nodes', 'connections'].every(key => Array.isArray(diagram[key])))
        throw geneoBoardFileError('incomplete');
    if (!GENEO_PERSON_CARD_STYLES.every(style =>
        Object.keys(GENEO_PERSON_CARD_FONT_RANGES).every(key =>
            geneoValidPersonCardFontSize(key, diagram.personCardDefaults.styleSettings?.[style]?.[key])))
        || !diagram.nodes.every(node => node.type !== 'person' ||
            Object.values(node.personCard?.styleSettings || {}).every(style =>
                Object.keys(GENEO_PERSON_CARD_FONT_RANGES).every(key =>
                    style[key] == null || geneoValidPersonCardFontSize(key, style[key])))))
        throw geneoBoardFileError('personFontSizes');
    if (!GENEO_PERSON_CARD_STYLES.every(style =>
        GENEO_PERSON_CARD_PHOTO_SIZES.includes(diagram.personCardDefaults.styleSettings?.[style]?.photoSize))
        || !diagram.nodes.every(node => node.type !== 'person' ||
            Object.values(node.personCard?.styleSettings || {}).every(style =>
                style.photoSize == null || GENEO_PERSON_CARD_PHOTO_SIZES.includes(style.photoSize))))
        throw geneoBoardFileError('personPhotoSizes');
    if (diagram.assets.length > 200 || diagram.people.length > 2000 || diagram.families.length > 2000
        || diagram.nodes.length > 2000 || diagram.connections.length > 4000)
        throw geneoBoardFileError('tooManyObjects');
    if (diagram.themeProvenanceVersion !== 1)
        throw geneoBoardFileError('themeColors');
    {
        const validOverrides = value => value && ['fill', 'stroke', 'text'].every(key =>
            typeof value[key] === 'boolean');
        if (typeof diagram.canvas.backgroundOverride !== 'boolean'
            || typeof diagram.connectionDefaults?.lineOverride !== 'boolean'
            || !Object.values(diagram.cardAppearanceDefaults || {}).every(appearance =>
                validOverrides(appearance.paintOverrides))
            || !diagram.nodes.every(node => validOverrides(node.appearance?.paintOverrides)))
            throw geneoBoardFileError('themeColors');
    }
    if (diagram.families.some(family => Object.hasOwn(family, 'marriageType'))
        || diagram.nodes.some(node =>
            (node.type === 'image' && (Object.hasOwn(node, 'title') || Object.hasOwn(node, 'photoId')))
            || ['backgroundColor', 'strokeColor', 'textColor', 'strokeType'].some(field =>
                Object.hasOwn(node.appearance || {}, field))))
        throw geneoBoardFileError('unsupported');
    if (diagram.connectionDefaults?.cornerRadius !== undefined
        && (!Number.isInteger(diagram.connectionDefaults.cornerRadius)
            || diagram.connectionDefaults.cornerRadius < 0
            || diagram.connectionDefaults.cornerRadius > 32))
        throw geneoBoardFileError('connectionDefaults');
    if (diagram.connectionDefaults?.showRelationshipDates !== undefined
        && typeof diagram.connectionDefaults.showRelationshipDates !== 'boolean')
        throw geneoBoardFileError('connectionDefaults');
    const uniqueIds = items =>
    {
        const ids = items.map(item => item?.id);
        if (ids.some(id => typeof id !== 'string' || !GENEO_BOARD_FILE_ID_PATTERN.test(id)) || new Set(ids).size !== ids.length)
            throw geneoBoardFileError('identifiers');
        return new Set(ids);
    };
    const assets = uniqueIds(diagram.assets);
    const people = uniqueIds(diagram.people);
    const families = uniqueIds(diagram.families);
    const nodes = uniqueIds(diagram.nodes);
    uniqueIds(diagram.connections);
    const validDate = value =>
    {
        if (!value || typeof value !== 'object' || !value.first) return true;
        if (!GENEALOGY_CALENDARS.includes(value.calendar)
            || !['empty', 'known', 'unknown', 'unparsed'].includes(value.state)) return false;
        const validParts = parts => parts && ['year', 'month', 'day'].every(key =>
            parts[key] === null || Number.isInteger(parts[key]))
            && Boolean(genealogyDateParts(parts.year, parts.month, parts.day, value.calendar));
        if (!validParts(value.first) || value.second && !validParts(value.second)) return false;
        return value.state !== 'known' || normalizeGenealogyDateInput(value).state === 'known';
    };
    for (const asset of diagram.assets)
    {
        const image = geneoBoardImageData(asset.src);
        if (asset.mimeType !== image.mimeType) throw geneoBoardFileError('imageTypeMismatch');
    }
    for (const person of diagram.people)
    {
        if (!person.names || typeof person.names !== 'object'
            || !validDate(person.birth) || !validDate(person.death)
            || (person.photoAssetId && !assets.has(person.photoAssetId))
            || (person.photoRegion && (!normalizeFaceRegion(person.photoRegion, FACE_REGION_MIN)
                || ['x', 'y', 'width', 'height'].some(key => !Number.isFinite(person.photoRegion[key])))))
            throw geneoBoardFileError('personInvalid');
    }
    for (const family of diagram.families)
    {
        if (!Array.isArray(family.partnerIds) || !Array.isArray(family.children)
            || (family.events !== undefined && (!Array.isArray(family.events)
                || family.events.some(event => !event || !validDate(event.date))))
            || new Set(family.partnerIds).size !== family.partnerIds.length
            || family.partnerIds.some(id => !people.has(id))
            || family.children.some(child => !people.has(child?.personId))
            || new Set(family.children.map(child => child.personId)).size !== family.children.length)
            throw geneoBoardFileError('familyInvalid');
    }
    for (const node of diagram.nodes)
    {
        if (!GENEO_NODE_TYPES.has(node.type) || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(node[key]))
            || Math.abs(node.x) > GENEO_WORLD_LIMIT || Math.abs(node.y) > GENEO_WORLD_LIMIT
            || node.width <= 0 || node.height <= 0 || node.width > 10000 || node.height > 10000
            || (node.type === 'person' && !people.has(node.personId)))
            throw geneoBoardFileError('objectInvalid');
        if (node.parentPanelId && !diagram.nodes.some(parent => parent.id === node.parentPanelId && parent.type === 'panel'))
            throw geneoBoardFileError('objectInvalid');
        // Board files embed note content; an import never links to a project note.
        if (Object.hasOwn(node, 'noteRef')) throw geneoBoardFileError('objectInvalid');
        if (node.type === 'image' && (node.imageRef?.scope !== 'board' || !assets.has(node.imageRef.id)))
            throw geneoBoardFileError('imageRefInvalid');
        if (node.type === 'place' && !geneoValidBoardFilePlaceRef(node.placeRef))
            throw geneoBoardFileError('objectInvalid');
        if (node.type === 'drawing' && (!Array.isArray(node.points) || node.points.length < 2
            || node.points.some(point => !Number.isFinite(point?.x) || !Number.isFinite(point?.y))))
            throw geneoBoardFileError('objectInvalid');
    }
    const resolvable = geneoResolvableConnectionIds(diagram.connections, nodes, families);
    const validShare = end => end.at === undefined || Number.isFinite(end.at) && end.at >= 0 && end.at <= 1;
    for (const connection of diagram.connections)
    {
        if (!resolvable.has(connection.id) || !validShare(connection.source) || !validShare(connection.target)
            || (connection.branchId !== undefined && typeof connection.branchId !== 'string')
            || (connection.visible !== undefined && typeof connection.visible !== 'boolean')
            || (connection.showRelationshipDates !== undefined
                && typeof connection.showRelationshipDates !== 'boolean')
            || (connection.style?.cornerRadius !== undefined
                && (!Number.isInteger(connection.style.cornerRadius)
                    || connection.style.cornerRadius < 0 || connection.style.cornerRadius > 32))
            || !Array.isArray(connection.route?.waypoints)
            || (connection.route.railY !== undefined && (!Number.isFinite(connection.route.railY)
                || Math.abs(connection.route.railY) > GENEO_WORLD_LIMIT))
            || connection.route.waypoints.some(point => !Number.isFinite(point?.x)
                || !Number.isFinite(point?.y) || Math.abs(point.x) > GENEO_WORLD_LIMIT
                || Math.abs(point.y) > GENEO_WORLD_LIMIT))
            throw geneoBoardFileError('connectionInvalid');
    }
    if (payload.viewport && (!Number.isFinite(payload.viewport.zoom)
        || !Number.isFinite(payload.viewport.center?.x) || !Number.isFinite(payload.viewport.center?.y)
        || Math.abs(payload.viewport.center.x) > GENEO_WORLD_LIMIT
        || Math.abs(payload.viewport.center.y) > GENEO_WORLD_LIMIT))
        throw geneoBoardFileError('viewportInvalid');
    return payload;
}

function importGeneographBoardPayload(payload, projectId = currentProjectId())
{
    if (!validProjectById(projectId)) throw geneoBoardFileError('openProjectFirst');
    validateGeneographBoardFile(payload);
    const diagram = structuredClone(payload.board.diagram);
    for (const person of diagram.people)
    {
        const linked = person.treePersonId ? getPerson(person.treePersonId) : null;
        if (!linked || linked.projectId !== projectId
            || formatPersonFullName(linked) !== geneoPersonCanonicalName(person))
        {
            person.treePersonId = null;
            person.syncState = 'local';
        }
        person.photoId = null;
    }
    for (const node of diagram.nodes)
        if (node.type === 'place') node.placeRef = geneoBoardFilePlaceRef(node.placeRef, projectId);
    for (const date of geneoBoardFileDatePlaces(diagram))
        if (getPlace(date.placeId)?.projectId !== projectId) date.placeId = null;
    const now = new Date().toISOString();
    const board = normalizeGeneographBoardRecord({
        id: createRuntimeId('board'), projectId,
        title: payload.board.title, description: payload.board.description,
        collectionIds: [], favorite: false, archived: false,
        modifiedAt: now, createdAt: now,
        thumb: 'theory', diagram
    });
    geneoApplyThemeDefaultsToDiagram(board.diagram);
    // A file the project's own validation would refuse is not imported.
    if (geneoBoardFileContractErrors(board, projectId).length) throw geneoBoardFileError('invalidFile');
    // Commit only after normalization and validation have succeeded.
    sampleData.boards.unshift(board);
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: board.projectId || currentProjectId(),
            special: true,
            type: 'ggboard-import',
            module: 'Geneograph',
            targetId: board.id,
            targetType: 'board',
            boardId: board.id,
            label: board.title
        });
    }
    markPrototypeSessionEdited();
    if (payload.viewport)
        state.geneoBoardViewports[board.id] = {
            zoom: Math.max(3, Math.min(180, Math.round(payload.viewport.zoom))),
            center: { x: payload.viewport.center.x, y: payload.viewport.center.y }
        };
    state.geneoLibraryView = 'all';
    state.geneoActiveCollectionId = null;
    openGeneographBoard(board.id);
    return board;
}

async function importGeneographBoardFile(file)
{
    const targetProjectId = currentProjectId();
    const startedInGeneograph = state.activeModule === 'Geneograph';
    const startedGeneoView = state.geneoView;
    const startedBoardId = state.selectedGeneoBoardId || '';
    const startedTile = typeof main !== 'undefined' && typeof main?.querySelector === 'function'
        ? main.querySelector('[data-geneo-create-tile]') : null;
    if (!validProjectById(targetProjectId))
    {
        geneoToast('boardFiles.errors.openProjectFirst');
        return false;
    }
    if (!file || !/\.ggboard$/i.test(file.name) || file.size > GENEO_BOARD_FILE_MAX_BYTES)
    {
        geneoToast('boardFiles.chooseFile');
        return false;
    }
    try
    {
        const payload = JSON.parse(await file.text());
        const sameViewInGeneograph = !startedInGeneograph
            || (state.activeModule === 'Geneograph'
                && state.geneoView === startedGeneoView
                && (startedGeneoView !== 'board' || (state.selectedGeneoBoardId || '') === startedBoardId)
                && (!startedTile || main.querySelector('[data-geneo-create-tile]') === startedTile));
        if (!validProjectById(targetProjectId) || currentProjectId() !== targetProjectId || !sameViewInGeneograph)
        {
            geneoToast(currentProjectId() !== targetProjectId
                ? 'boardFiles.importCanceledProject' : 'boardFiles.importCanceledView');
            return false;
        }
        importGeneographBoardPayload(payload, targetProjectId);
        geneoToast('boardFiles.imported');
        trackUsageEvent('file_imported', { format: 'ggboard' });
        return true;
    }
    catch (error)
    {
        geneoBoardFileErrorToast(error, 'boardFiles.importFailed');
        trackUsageEvent('error_shown', { code: 'board_import_failed' });
        return false;
    }
}
