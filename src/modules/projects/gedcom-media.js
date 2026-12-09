// GEDCOM import: attachment references, photo identity, implicit portrait
// verification, local folder matching and online photo downloads.

function gedcomLocalAttachmentPath(value)
{
    let path = value.trim().replaceAll(String.fromCharCode(92), '/');
    if (/^file:\/\//i.test(path))
    {
        try { path = decodeURIComponent(path.slice(7)); }
        catch { return ''; }
    }
    path = path.replace(/^\/*[a-z]:\//i, '').replace(/^\/+/, '');
    const parts = path.split('/').filter(part => part && part !== '.');
    return parts.every(part => part !== '..' && !/[:\u0000-\u001f]/.test(part)) ? parts.join('/') : '';
}

function gedcomObjectFileLinks(node, parsed)
{
    return node.children.filter(child => child.tag === 'OBJE').flatMap(object =>
    {
        const record = parsed.xrefs.get(object.value.trim()) || object;
        if (record.tag !== 'OBJE') return [];
        return record.children.filter(child => child.tag === 'FILE').map(file => ({
            object, record, file, path: gedcomLocalAttachmentPath(file.value)
        }));
    });
}

function gedcomEligibleOnlinePhotoUrl(value, exporter)
{
    if (exporter !== 'MYHERITAGE') return false;
    try
    {
        const url = new URL(value);
        return url.origin === 'https://sites-cf.mhcache.com' && !url.username && !url.password;
    }
    catch { return false; }
}

function gedcomRemoteMediaKind(record, fileNode, urlValue)
{
    const imageFormats = new Set(['jpg', 'jpeg', 'jpe', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'heic',
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/tiff']);
    const formNodes = [...record.children, ...fileNode.children].filter(child => child.tag === 'FORM');
    for (const form of formNodes)
    {
        if (imageFormats.has(form.value.trim().toLowerCase())) return 'photo';
    }
    try
    {
        const extension = /\.([a-z0-9]{1,8})$/i.exec(new URL(urlValue).pathname)?.[1]?.toLowerCase();
        if (extension && imageFormats.has(extension)) return 'photo';
    }
    catch {}
    return 'file';
}

function gedcomAttachmentReferences(parsed, online = false)
{
    const references = new Map();
    if (online && parsed.exporter !== 'MYHERITAGE') return references;
    function visit(node, owner)
    {
        for (const link of gedcomObjectFileLinks(node, parsed))
        {
            const value = link.file.value.trim();
            if (!value) continue;
            const remote = /^[a-z][a-z\d+.-]*:\/\//i.test(value) && !/^file:/i.test(value);
            if (online !== remote) continue;
            if (online && !gedcomEligibleOnlinePhotoUrl(value, parsed.exporter)) continue;
            const path = link.path;
            const key = online ? value : (path || value).normalize('NFC').toLowerCase();
            const entry = references.get(key) || { path, value, links: [], myHeritage: parsed.exporter === 'MYHERITAGE' };
            entry.links.push({ ...link, owner, node });
            references.set(key, entry);
        }
        for (const child of node.children)
            if (child.tag !== 'OBJE') visit(child, owner);
    }
    for (const node of parsed.roots)
        if (node.tag !== 'OBJE') visit(node, node);
    return references;
}

// MyHeritage encodes the cutout's parent identity in _PARENTRIN and
// pixel corner coordinates on the corresponding person's original OBJE.
// Never infer a relationship from a filename or another person's rectangle.
function gedcomPhotoField(link, tag)
{
    const nodes = [...new Set([link.object, link.record])];
    const values = new Set(nodes.flatMap(node => node.children.filter(child => child.tag === tag)
        .map(child => child.value.trim())));
    return values.size === 1 ? values.values().next().value : '';
}

function gedcomDirectPhotoPerson(link)
{
    return link.node === link.owner && link.owner.tag === 'INDI' ? link.owner.xref : '';
}

function gedcomIsCutout(reference)
{
    return reference.myHeritage && reference.links.some(link => gedcomPhotoField(link, '_CUTOUT').toUpperCase() === 'Y');
}

function gedcomPhotoFaceRegion(position, photo)
{
    if (!photo || !Number.isFinite(photo.width) || !Number.isFinite(photo.height)
        || photo.width <= 0 || photo.height <= 0 || !/^\d+\s+\d+\s+\d+\s+\d+$/.test(position)) return null;
    const [left, top, right, bottom] = position.split(/\s+/).map(Number);
    if (![left, top, right, bottom].every(Number.isSafeInteger) || right <= left || bottom <= top
        || right > photo.width || bottom > photo.height) return null;
    return { x: left / photo.width, y: top / photo.height,
        width: (right - left) / photo.width, height: (bottom - top) / photo.height };
}

function gedcomNormalizedMyHeritagePhotoId(value)
{
    const match = /^(?:MH:P(\d+)|@P(\d+)@)$/i.exec(String(value || '').trim());
    return match ? 'P' + (match[1] || match[2]) : '';
}

function gedcomBuildPhotoIdentityIndex(references)
{
    const rawIdentities = new Map();
    const normalizedIdentities = new Map();
    for (const [key, reference] of references)
    {
        if (!reference.myHeritage) continue;
        for (const link of reference.links)
        {
            const id = gedcomPhotoField(link, '_PHOTO_RIN');
            if (!id) continue;
            if (!rawIdentities.has(id)) rawIdentities.set(id, new Set());
            rawIdentities.get(id).add(key);
            const normalized = gedcomNormalizedMyHeritagePhotoId(id);
            if (!normalized) continue;
            if (!normalizedIdentities.has(normalized)) normalizedIdentities.set(normalized, new Set());
            normalizedIdentities.get(normalized).add(key);
        }
    }
    return { rawIdentities, normalizedIdentities };
}

function gedcomResolveMyHeritageParent(reference, key, { rawIdentities, normalizedIdentities }, references)
{
    if (!gedcomIsCutout(reference)) return null;
    const parentIds = new Set(reference.links.map(link => gedcomPhotoField(link, '_PARENTRIN')));
    const cropIds = new Set(reference.links.map(link => gedcomPhotoField(link, '_PHOTO_RIN')));
    if (parentIds.size !== 1 || cropIds.size !== 1 || parentIds.has('') || cropIds.has('')
        || reference.links.some(link => !gedcomDirectPhotoPerson(link)
            || gedcomPhotoField(link, '_CUTOUT').toUpperCase() !== 'Y')) return null;
    const parentId = parentIds.values().next().value;
    const cropId = cropIds.values().next().value;
    const normParent = gedcomNormalizedMyHeritagePhotoId(parentId);
    const normCrop = gedcomNormalizedMyHeritagePhotoId(cropId);
    const sameIdentity = parentId === cropId || Boolean(normParent && normParent === normCrop);
    if (sameIdentity) return null;
    const cropUnique = rawIdentities.get(cropId)?.size === 1
        && (!normCrop || normalizedIdentities.get(normCrop)?.size === 1);
    if (!cropUnique) return null;
    let parentKey = '';
    const rawCandidates = rawIdentities.get(parentId);
    if (rawCandidates?.size === 1 && (!normParent || normalizedIdentities.get(normParent)?.size === 1))
        parentKey = rawCandidates.values().next().value;
    else if (!rawCandidates?.size && normParent && normalizedIdentities.get(normParent)?.size === 1)
        parentKey = normalizedIdentities.get(normParent).values().next().value;
    if (!parentKey || parentKey === key) return null;
    const parent = references.get(parentKey);
    const matchesParentRin = value => value === parentId
        || Boolean(normParent && gedcomNormalizedMyHeritagePhotoId(value) === normParent);
    if (!parent || gedcomIsCutout(parent) || parent.links.some(link =>
        !gedcomDirectPhotoPerson(link) || !matchesParentRin(gedcomPhotoField(link, '_PHOTO_RIN'))
        || (gedcomPhotoField(link, '_PARENTPHOTO') && gedcomPhotoField(link, '_PARENTPHOTO').toUpperCase() !== 'Y'))) return null;
    return { parentKey, parent, owners: [...new Set(reference.links.map(gedcomDirectPhotoPerson))] };
}

function gedcomProvenMyHeritageCutoutParents(references)
{
    const index = gedcomBuildPhotoIdentityIndex(references);
    const parents = new Map();
    for (const [key, reference] of references)
    {
        const resolved = gedcomResolveMyHeritageParent(reference, key, index, references);
        if (resolved) parents.set(key, { parentKey: resolved.parentKey, owners: resolved.owners });
    }
    return parents;
}

// A single photo reference can be shared by several people. Require a single
// unambiguous original reference and independently recorded position for
// every cutout owner; otherwise retain the cutout as a separate portrait.
function gedcomPhotoConsolidations(references)
{
    const index = gedcomBuildPhotoIdentityIndex(references);
    const plans = new Map();
    for (const [key, reference] of references)
    {
        const resolved = gedcomResolveMyHeritageParent(reference, key, index, references);
        if (!resolved) continue;
        const { parentKey, parent, owners } = resolved;
        const positions = new Map();
        for (const link of parent.links)
        {
            const owner = gedcomDirectPhotoPerson(link);
            if (!positions.has(owner)) positions.set(owner, new Set());
            positions.get(owner).add(gedcomPhotoField(link, '_POSITION'));
        }
        if (owners.some(owner => positions.get(owner)?.size !== 1 || positions.get(owner).has(''))) continue;
        plans.set(key, { parentKey, positions: owners.map(owner => positions.get(owner).values().next().value) });
    }
    return plans;
}

function gedcomConsolidatedPhoto(plan, matches, readyFiles = null)
{
    const original = plan && matches.get(plan.parentKey);
    const uniqueFile = readyFiles ? readyFiles.get(original?.file)?.size === 1
        : ![...matches.values()].some(match => match !== original
            && match.file === original.file && match.status === 'Ready to import');
    return original?.status === 'Ready to import' && original.photo
        && (!plan.originalFile || original.file === plan.originalFile)
        && original.links?.every(link => gedcomDirectPhotoPerson(link))
        // Another path resolving to the same File may have incompatible
        // positions or event ownership. Do not omit the only separate crop.
        && uniqueFile
        && (plan.recoveredPosition && plan.originalFile
            ? gedcomPhotoFaceRegion(plan.recoveredPosition, original.photo)
            : plan.positions.every(position => gedcomPhotoFaceRegion(position, original.photo))) ? original : null;
}

const GEDCOM_IMPLICIT_MAX_PIXELS = 25000000;
const GEDCOM_IMPLICIT_MAX_CANDIDATES = 8;
const GEDCOM_IMPLICIT_SAMPLE_SIZE = 32;
const GEDCOM_IMPLICIT_ASPECT_TOLERANCE = 0.035;
const GEDCOM_IMPLICIT_DETAIL_MIN = 64;
const GEDCOM_IMPLICIT_ERROR_MAX = 12;
const GEDCOM_IMPLICIT_MARGIN_MIN = 5;
const gedcomImplicitFileIds = new WeakMap();
let gedcomImplicitNextFileId = 0;

function gedcomImplicitFileKey(file)
{
    if (!file || typeof file !== 'object') return String(file || '');
    let id = gedcomImplicitFileIds.get(file);
    if (!id)
    {
        id = ++gedcomImplicitNextFileId;
        gedcomImplicitFileIds.set(file, id);
    }
    return String(id);
}

function gedcomReadyFilesMap(matches)
{
    const readyFiles = new Map();
    for (const match of matches.values())
    {
        if (match?.status !== 'Ready to import' || !match.file) continue;
        let bucket = readyFiles.get(match.file);
        if (!bucket)
        {
            bucket = new Set();
            readyFiles.set(match.file, bucket);
        }
        bucket.add(match);
    }
    return readyFiles;
}

function gedcomAddReadyFile(readyFiles, entry)
{
    if (entry?.status !== 'Ready to import' || !entry.file) return;
    let bucket = readyFiles.get(entry.file);
    if (!bucket)
    {
        bucket = new Set();
        readyFiles.set(entry.file, bucket);
    }
    bucket.add(entry);
}

function gedcomImplicitPortraitOwner(reference)
{
    if (!reference?.myHeritage || reference.links.length !== 1) return '';
    const [link] = reference.links;
    if (gedcomPhotoField(link, '_PRIM_CUTOUT').toUpperCase() !== 'Y'
        || gedcomPhotoField(link, '_PERSONALPHOTO').toUpperCase() !== 'Y'
        || ['_CUTOUT', '_PARENTRIN', '_PARENTPHOTO', '_POSITION'].some(field => gedcomPhotoField(link, field))) return '';
    return gedcomDirectPhotoPerson(link);
}

function gedcomPortraitPixelError(portrait, region)
{
    const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
    let pixelError = 0, edgeError = 0, detail = 0, count = 0, edgeCount = 0;
    for (let index = 0; index < portrait.length; index += 4)
    {
        if (portrait[index + 3] !== 255 || region[index + 3] !== 255) return Infinity;
        const x = (index >> 2) % size;
        for (let channel = 0; channel < 3; channel++)
        {
            const offset = index + channel;
            pixelError += (portrait[offset] - region[offset]) ** 2;
            if (x > 0)
            {
                const edge = portrait[offset] - portrait[offset - 4];
                const candidateEdge = region[offset] - region[offset - 4];
                detail += edge ** 2;
                edgeError += (edge - candidateEdge) ** 2;
                edgeCount++;
            }
            if (index >= size * 4)
            {
                const edge = portrait[offset] - portrait[offset - size * 4];
                const candidateEdge = region[offset] - region[offset - size * 4];
                detail += edge ** 2;
                edgeError += (edge - candidateEdge) ** 2;
                edgeCount++;
            }
            count++;
        }
    }
    return edgeCount && detail / edgeCount >= GEDCOM_IMPLICIT_DETAIL_MIN
        ? Math.sqrt(pixelError / count + edgeError / edgeCount)
        : Infinity;
}

async function gedcomReadPortraitPixels(entry, rectangle, current, sharedCanvas = null)
{
    const { width, height } = entry.photo;
    const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
    if (typeof createImageBitmap !== 'function' || width * height > GEDCOM_IMPLICIT_MAX_PIXELS
        || width < size || height < size || !current()) return null;
    const image = await createImageBitmap(entry.file);
    try
    {
        if (!current() || image.width !== width || image.height !== height) return null;
        const [x, y, w, h] = rectangle || [0, 0, width, height];
        if (w < size || h < size) return null;
        const canvas = sharedCanvas || document.createElement('canvas');
        canvas.width = canvas.height = size;
        try
        {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return null;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(image, x, y, w, h, 0, 0, size, size);
            return ctx.getImageData(0, 0, size, size).data;
        }
        finally
        {
            if (!sharedCanvas) canvas.width = canvas.height = 0;
        }
    }
    finally { image.close(); }
}

const GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE = 0.75;
const GEDCOM_IMPLICIT_RECOVERY_MAX_SCALE = 1.15;
const GEDCOM_IMPLICIT_RECOVERY_OFFSET = 0.125;

function gedcomImplicitPosition(position)
{
    if (!/^\d+\s+\d+\s+\d+\s+\d+$/.test(position)) return null;
    const [left, top, right, bottom] = position.split(/\s+/).map(Number);
    if (![left, top, right, bottom].every(Number.isSafeInteger) || right <= left || bottom <= top) return null;
    return [left, top, right - left, bottom - top];
}

function gedcomPortraitRectangleOverlap(a, b)
{
    const width = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]));
    const height = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
    const intersection = width * height;
    return intersection / (a[2] * a[3] + b[2] * b[3] - intersection);
}

// A nearby rectangle can be in a different pixel coordinate space than the
// downloaded original. Only search a finite neighborhood of the source region.
async function gedcomRecoverPortraitRegion(entry, position, pixels, current, canvas)
{
    const recorded = gedcomImplicitPosition(position);
    const { width, height } = entry.photo;
    if (!recorded || !canvas || !current() || width * height > GEDCOM_IMPLICIT_MAX_PIXELS
        || width < GEDCOM_IMPLICIT_SAMPLE_SIZE || height < GEDCOM_IMPLICIT_SAMPLE_SIZE) return null;
    const [left, top, w, h] = recorded;
    // Reject low-information portraits before allocating another decoded image.
    if (!Number.isFinite(gedcomPortraitPixelError(pixels, pixels))) return { error: Infinity };
    if ((left + w * (1 - GEDCOM_IMPLICIT_RECOVERY_OFFSET)) * GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE > width
        || (top + h * (1 - GEDCOM_IMPLICIT_RECOVERY_OFFSET)) * GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE > height)
        return { error: Infinity };
    const image = await createImageBitmap(entry.file);
    try
    {
        if (!current() || image.width !== width || image.height !== height) return null;
        const size = GEDCOM_IMPLICIT_SAMPLE_SIZE;
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.imageSmoothingQuality = 'high';
        const seen = new Set(), scores = [];
        let attempts = 0;
        const score = async (scale, dx, dy) =>
        {
            if (scale < GEDCOM_IMPLICIT_RECOVERY_MIN_SCALE - 1e-8 || scale > GEDCOM_IMPLICIT_RECOVERY_MAX_SCALE + 1e-8
                || Math.abs(dx) > GEDCOM_IMPLICIT_RECOVERY_OFFSET + 1e-8 || Math.abs(dy) > GEDCOM_IMPLICIT_RECOVERY_OFFSET + 1e-8) return;
            const rectangle = [Math.round(scale * (left + dx * w)), Math.round(scale * (top + dy * h)),
                Math.round(scale * w), Math.round(scale * h)];
            const [x, y, rw, rh] = rectangle;
            if (x < 0 || y < 0 || rw < size || rh < size || x + rw > width || y + rh > height) return;
            const key = rectangle.join(',');
            if (seen.has(key)) return;
            seen.add(key);
            if (++attempts % 16 === 0) await new Promise(resolve => setTimeout(resolve, 0));
            if (!current()) return;
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(image, ...rectangle, 0, 0, size, size);
            const error = gedcomPortraitPixelError(pixels, ctx.getImageData(0, 0, size, size).data);
            if (Number.isFinite(error)) scores.push({ error, rectangle, scale, dx, dy });
        };
        // 9 scales × 25 translations. Refine at most three distinct regions,
        // four times (27 probes each): at most 549 draws, one bitmap per search.
        for (let s = 0; s <= 8 && current(); s++)
            for (let x = -2; x <= 2 && current(); x++)
                for (let y = -2; y <= 2 && current(); y++)
                    await score(0.75 + s * 0.05, x / 16, y / 16);
        if (!current()) return null;
        scores.sort((a, b) => a.error - b.error);
        const seeds = [];
        for (const trial of scores)
        {
            if (seeds.every(seed => gedcomPortraitRectangleOverlap(seed.rectangle, trial.rectangle) < 0.75)) seeds.push(trial);
            if (seeds.length === 3) break;
        }
        for (const seed of seeds)
        {
            let best = seed;
            for (let level = 1; level <= 4 && current(); level++)
            {
                const start = scores.length;
                const scaleStep = 0.05 / 2 ** level, shift = best.scale / 16 / 2 ** level;
                for (let s = -1; s <= 1 && current(); s++)
                    for (let x = -1; x <= 1 && current(); x++)
                        for (let y = -1; y <= 1 && current(); y++)
                        {
                            const scale = best.scale + s * scaleStep;
                            await score(scale, (best.rectangle[0] + x * shift * w) / (scale * w) - left / w,
                                (best.rectangle[1] + y * shift * h) / (scale * h) - top / h);
                        }
                for (let i = start; i < scores.length; i++) if (scores[i].error < best.error) best = scores[i];
            }
        }
        if (!current()) return null;
        scores.sort((a, b) => a.error - b.error);
        const best = scores[0];
        if (!best) return { error: Infinity };
        const alternative = scores.find(item => gedcomPortraitRectangleOverlap(item.rectangle, best.rectangle) < 0.75);
        return { ...best, ambiguous: Boolean(alternative && alternative.error < best.error + GEDCOM_IMPLICIT_MARGIN_MIN) };
    }
    finally
    {
        image.close();
        canvas.width = canvas.height = 0;
    }
}

async function gedcomVerifyImplicitPortraits(references, matches, current, { onPhase, onProgress } = {})
{
    if (typeof createImageBitmap !== 'function') return;
    const { rawIdentities: identities, normalizedIdentities } = gedcomBuildPhotoIdentityIndex(references);
    const originals = new Map();
    for (const [key, reference] of references)
    {
        if (!reference.myHeritage) continue;
        if (gedcomIsCutout(reference) || gedcomImplicitPortraitOwner(reference)
            || reference.links.some(link => !gedcomDirectPhotoPerson(link)
                || gedcomPhotoField(link, '_PARENTRIN')
                || (gedcomPhotoField(link, '_PARENTPHOTO') && gedcomPhotoField(link, '_PARENTPHOTO').toUpperCase() !== 'Y'))) continue;
        const ids = new Set(reference.links.map(link => gedcomPhotoField(link, '_PHOTO_RIN')));
        const [rin] = ids;
        const normRin = rin ? gedcomNormalizedMyHeritagePhotoId(rin) : '';
        if (!rin || ids.size !== 1 || identities.get(rin)?.size !== 1
            || (normRin && normalizedIdentities.get(normRin)?.size !== 1)) continue;
        const positions = new Map();
        for (const link of reference.links)
        {
            const owner = gedcomDirectPhotoPerson(link);
            const position = gedcomPhotoField(link, '_POSITION');
            if (positions.has(owner) && positions.get(owner) !== position) positions.set(owner, null);
            else positions.set(owner, position);
        }
        for (const [owner, position] of positions)
        {
            if (!position) continue;
            if (!originals.has(owner)) originals.set(owner, []);
            originals.get(owner).push({ parentKey: key, position, rin });
        }
    }
    const readyFiles = gedcomReadyFilesMap(matches);
    const jobs = [];
    for (const [key, reference] of references)
    {
        const owner = gedcomImplicitPortraitOwner(reference);
        const crop = matches.get(key);
        if (!owner || crop?.status !== 'Ready to import' || !crop.photo || !crop.file
            || readyFiles.get(crop.file)?.size !== 1) continue;
        const cropId = gedcomPhotoField(reference.links[0], '_PHOTO_RIN');
        const normCropId = cropId ? gedcomNormalizedMyHeritagePhotoId(cropId) : '';
        if (!cropId || identities.get(cropId)?.size !== 1
            || (normCropId && normalizedIdentities.get(normCropId)?.size !== 1)) continue;
        const allCandidates = originals.get(owner);
        if (!allCandidates?.length) continue;
        const stagedCandidates = [];
        for (const candidate of allCandidates)
        {
            if (candidate.rin === cropId) continue;
            const original = matches.get(candidate.parentKey);
            const plan = { parentKey: candidate.parentKey, positions: [candidate.position], originalFile: original?.file };
            if (!gedcomImplicitPosition(candidate.position)
                || !gedcomConsolidatedPhoto({ ...plan, positions: [] }, matches, readyFiles)) continue;
            stagedCandidates.push({ ...candidate, original, plan });
        }
        if (!stagedCandidates.length || stagedCandidates.length > GEDCOM_IMPLICIT_MAX_CANDIDATES) continue;
        const signature = gedcomImplicitFileKey(crop.file) + '|' + stagedCandidates
            .map(candidate => `${candidate.parentKey}\0${gedcomImplicitFileKey(candidate.original.file)}\0${candidate.position}`)
            .sort().join('|');
        if (crop.implicitCheckedSignature === signature) continue;
        jobs.push({ key, reference, crop, stagedCandidates, signature });
    }
    if (!jobs.length || !current()) return;
    onPhase?.(gedcomText('attachments.verifyingPortraits'));
    const clock = () => typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now() : Date.now();
    const sharedCanvas = typeof document !== 'undefined' && typeof document.createElement === 'function'
        ? document.createElement('canvas') : null;
    const sampleCache = new Map();
    let sampleCount = 0;
    const readSample = async (entry, rectangle) =>
    {
        const rectKey = rectangle ? rectangle.join(',') : 'full';
        let byRect = sampleCache.get(entry.file);
        if (byRect?.has(rectKey)) return byRect.get(rectKey);
        const pixels = await gedcomReadPortraitPixels(entry, rectangle, current, sharedCanvas);
        if (!pixels) return null;
        if (sampleCount >= 512)
        {
            sampleCache.clear();
            sampleCount = 0;
        }
        byRect = sampleCache.get(entry.file);
        if (!byRect)
        {
            byRect = new Map();
            sampleCache.set(entry.file, byRect);
        }
        byRect.set(rectKey, pixels);
        sampleCount++;
        return pixels;
    };
    let lastYield = clock();
    try
    {
        for (let index = 0; index < jobs.length; index++)
        {
            if (!current()) return;
            if (index > 0 && (index % 8 === 0 || clock() - lastYield >= 12))
            {
                await new Promise(resolve => setTimeout(resolve, 0));
                lastYield = clock();
                if (!current()) return;
            }
            const { key, reference, crop, stagedCandidates, signature } = jobs[index];
            const aspectMatches = [];
            for (const candidate of stagedCandidates)
            {
                const [left, top, right, bottom] = candidate.position.split(/\s+/).map(Number);
                const width = right - left, height = bottom - top;
                const aspectDelta = Math.abs(Math.log((width / height) / (crop.photo.width / crop.photo.height)));
                aspectMatches.push({ candidate, left, top, width, height, compatible: aspectDelta <= GEDCOM_IMPLICIT_ASPECT_TOLERANCE });
            }
            if (!aspectMatches.some(item => item.compatible))
            {
                crop.implicitCheckedSignature = signature;
                continue;
            }
            try
            {
                const pixels = await readSample(crop, null);
                if (!current()) return;
                if (!pixels)
                {
                    crop.implicitCheckedSignature = signature;
                    continue;
                }
                const scores = [];
                let incomplete = false;
                for (const item of aspectMatches)
                {
                    if (!current()) return;
                    if (!item.compatible)
                    {
                        scores.push({ plan: item.candidate.plan, error: Infinity });
                        continue;
                    }
                    const { original, plan, position } = item.candidate;
                    let error = Infinity;
                    if (gedcomPhotoFaceRegion(position, original.photo))
                    {
                        const region = await readSample(original, [item.left, item.top, item.width, item.height]);
                        if (!current()) return;
                        if (!region)
                        {
                            incomplete = true;
                            break;
                        }
                        error = gedcomPortraitPixelError(pixels, region);
                    }
                    if (error <= GEDCOM_IMPLICIT_ERROR_MAX)
                    {
                        scores.push({ plan, error });
                        continue;
                    }
                    const recovered = await gedcomRecoverPortraitRegion(original, position, pixels, current, sharedCanvas);
                    if (!current()) return;
                    if (!recovered)
                    {
                        incomplete = true;
                        break;
                    }
                    if (recovered.rectangle)
                    {
                        const [x, y, w, h] = recovered.rectangle;
                        const recoveredPosition = [x, y, x + w, y + h].join(' ');
                        scores.push({ plan: { ...plan, recoveredPosition }, error: recovered.error, ambiguous: recovered.ambiguous });
                    }
                    else scores.push({ plan, error: Infinity });
                }
                if (!current()) return;
                scores.sort((a, b) => a.error - b.error);
                // JPEG re-encoding can change chroma at edges even on an exact crop.
                if (!incomplete && scores.length === stagedCandidates.length && !scores[0].ambiguous && scores[0].error <= GEDCOM_IMPLICIT_ERROR_MAX
                    && (scores[1]?.error ?? Infinity) >= scores[0].error + GEDCOM_IMPLICIT_MARGIN_MIN)
                {
                    readyFiles.get(crop.file)?.delete(crop);
                    matches.set(key, { ...reference, found: crop.found, extension: crop.extension,
                        status: 'Consolidated portrait crop', verifiedPortrait: scores[0].plan,
                        fallback: { found: crop.found, file: crop.file, photo: crop.photo, extension: crop.extension } });
                    onProgress?.();
                }
                else
                    crop.implicitCheckedSignature = signature;
            }
            catch
            {
                // Decoding or comparison failure leaves the staged portrait available.
            }
        }
    }
    finally
    {
        sampleCache.clear();
        if (sharedCanvas) sharedCanvas.width = sharedCanvas.height = 0;
    }
}

function gedcomPhotoReferenceOrder(references)
{
    // Originals and unrelated attachments precede cutouts, including fallbacks.
    const entries = [...references];
    const isPortraitCutout = reference => gedcomIsCutout(reference) || Boolean(gedcomImplicitPortraitOwner(reference));
    return [...entries.filter(([, reference]) => !isPortraitCutout(reference)),
        ...entries.filter(([, reference]) => isPortraitCutout(reference))];
}

const GEDCOM_ATTACHMENT_LIMIT = 500;
const GEDCOM_ATTACHMENT_BYTES = 200 * 1024 * 1024;
const GEDCOM_ATTACHMENT_TOTAL_LIMIT = 'Attachments exceed 200 MiB in total. Remove some files or import without them.';
const GEDCOM_ATTACHMENT_COUNT_LIMIT = 'Attachments exceed the 500-file limit. Remove some files or import without them.';
const GEDCOM_ATTACHMENT_FILE_LIMIT = 'This attachment exceeds 20 MiB. Use a smaller file or import without it.';

function gedcomAttachmentUsage(matches)
{
    const files = new Set([...matches.values()].flatMap(item =>
        item.status === 'Ready to import' && item.file ? [item.file]
            : item.verifiedPortrait && item.fallback?.file ? [item.fallback.file] : []));
    return { files, count: files.size, bytes: [...files].reduce((total, file) => total + file.size, 0) };
}

async function matchGedcomAttachments(references, folderFiles, current, reserved = new Map(), options = {})
{
    const normalize = value => value.normalize('NFC').toLowerCase();
    const paths = new Map();
    const names = new Map();
    const index = (map, key, file) =>
    {
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(file);
    };
    for (const file of folderFiles)
    {
        const path = gedcomLocalAttachmentPath(file.webkitRelativePath || '');
        if (!path.includes('/')) continue;
        index(paths, normalize(path.slice(path.indexOf('/') + 1)), file);
        index(names, normalize(file.name), file);
    }
    const matches = new Map();
    const readyFiles = new Map();
    const loaded = new Map();
    let { files, bytes, count: importedCount } = gedcomAttachmentUsage(reserved);
    const consolidations = gedcomPhotoConsolidations(references);
    for (const [key, reference] of gedcomPhotoReferenceOrder(references))
    {
        if (!current()) break;
        const path = normalize(reference.path);
        const basename = path.split('/').at(-1);
        const byName = names.get(basename) || [];
        const suffix = byName.filter(file => normalize(file.webkitRelativePath).endsWith('/' + path));
        const candidates = paths.get(path) || (suffix.length ? suffix : byName);
        const file = candidates.length === 1 ? candidates[0] : null;
        const extension = /\.([a-z0-9]{1,12})$/i.exec(reference.value)?.[1];
        const entry = { ...reference, extension, found: Boolean(file), file };
        matches.set(key, entry);
        if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
        {
            entry.status = 'Consolidated portrait crop';
            continue;
        }
        if (!path) entry.status = 'Unsafe file path';
        else if (!candidates.length) entry.status = 'File not found';
        else if (!file) entry.status = 'More than one file matches';
        else if (loaded.has(file)) Object.assign(entry, loaded.get(file));
        else
        {
            const format = archiveDocumentExtension(file.name);
            try
            {
                if (!archiveImageExtensions.has(format) && !archiveDocumentExtensions.has(format))
                    entry.status = 'Unsupported file type';
                else if (!file.size) entry.status = 'File could not be read';
                else if (file.size > (archiveImageExtensions.has(format) ? PHOTO_UPLOAD_MAX_BYTES : archiveDocumentMaxBytes))
                    entry.status = GEDCOM_ATTACHMENT_FILE_LIMIT;
                else if (!files.has(file) && importedCount >= GEDCOM_ATTACHMENT_LIMIT)
                    entry.status = GEDCOM_ATTACHMENT_COUNT_LIMIT;
                else if (!files.has(file) && bytes + file.size > GEDCOM_ATTACHMENT_BYTES)
                    entry.status = GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                else
                {
                    if (archiveImageExtensions.has(format))
                    {
                        const mimeType = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[format];
                        entry.photo = await createPhotoUploadDraft(file.slice(0, file.size, mimeType));
                        entry.photo.filename = file.name;
                    }
                    else
                    {
                        const buffer = await file.arrayBuffer();
                        if (!current()) break;
                        const blob = new Blob([buffer], { type: file.type });
                        await archiveValidateDocument(format, buffer);
                        entry.blob = blob;
                    }
                    if (!current()) break;
                    entry.status = 'Ready to import';
                    if (!files.has(file))
                    {
                        files.add(file);
                        bytes += file.size;
                        importedCount++;
                    }
                }
            }
            catch { entry.status = 'File could not be read'; }
            loaded.set(file, { status: entry.status, photo: entry.photo, blob: entry.blob });
        }
        gedcomAddReadyFile(readyFiles, entry);
    }
    await gedcomVerifyImplicitPortraits(references, matches, current, { onPhase: options?.onPhase });
    return matches;
}

function gedcomPhotoDownloadSummary(references, matches)
{
    let ready = 0;
    let consolidated = 0;
    let failed = 0;
    for (const key of references.keys())
    {
        const entry = matches?.get(key);
        if (!entry) continue;
        if (entry.status === 'Ready to import') ready++;
        else if (entry.status === 'Consolidated portrait crop') consolidated++;
        else failed++;
    }
    const processed = ready + consolidated + failed;
    const total = references.size;
    return { processed, total, ready, consolidated, failed, remaining: Math.max(0, total - processed) };
}

function gedcomAwaitWithAbort(promise, signal)
{
    promise.catch(() => {});
    if (signal.aborted) return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    return new Promise((resolve, reject) =>
    {
        let settled = false;
        const onAbort = () =>
        {
            if (settled) return;
            settled = true;
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            value =>
            {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                resolve(value);
            },
            error =>
            {
                if (settled) return;
                settled = true;
                signal.removeEventListener('abort', onAbort);
                reject(error);
            }
        );
    });
}

async function downloadGedcomPhotos(references, localMatches, signal, onProgress, existingMatches = new Map(), options = {})
{
    const matches = new Map();
    const readyFiles = new Map();
    const orderedReferences = gedcomPhotoReferenceOrder(references);
    let { files, bytes, count } = gedcomAttachmentUsage(localMatches);
    for (const [key, reference] of orderedReferences)
    {
        const prior = existingMatches?.get(key);
        // Retain and reserve fallback bytes as well as ready assets. Recheck a
        // previously verified crop against the current staged candidate set.
        const staged = prior?.status === 'Ready to import' ? prior : prior?.verifiedPortrait ? prior.fallback : null;
        if (!staged?.file || !staged.photo) continue;
        if (!files.has(staged.file) && (count >= GEDCOM_ATTACHMENT_LIMIT || bytes + staged.file.size > GEDCOM_ATTACHMENT_BYTES)) continue;
        const retained = { ...reference, found: Boolean(staged.found), file: staged.file, photo: staged.photo,
            extension: staged.extension, status: 'Ready to import',
            implicitCheckedSignature: prior.implicitCheckedSignature };
        matches.set(key, retained);
        gedcomAddReadyFile(readyFiles, retained);
        if (!files.has(staged.file))
        {
            files.add(staged.file);
            bytes += staged.file.size;
            count++;
        }
    }
    const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
    const consolidations = gedcomPhotoConsolidations(references);
    const reportProgress = () => onProgress(gedcomPhotoDownloadSummary(references, matches));
    for (const [key, reference] of orderedReferences)
    {
        if (signal.aborted) break;
        const retained = matches.get(key);
        if (retained)
        {
            if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
            {
                const retainedFile = retained.file;
                readyFiles.get(retainedFile)?.delete(retained);
                matches.set(key, { ...reference, found: false, status: 'Consolidated portrait crop' });
                if (retainedFile && ![...matches.values(), ...localMatches.values()]
                    .some(item => item.status === 'Ready to import' && item.file === retainedFile))
                {
                    count = Math.max(0, count - 1);
                    bytes = Math.max(0, bytes - retainedFile.size);
                    files.delete(retainedFile);
                }
                reportProgress();
            }
            continue;
        }
        if (gedcomConsolidatedPhoto(consolidations.get(key), matches, readyFiles))
        {
            matches.set(key, { ...reference, found: false, status: 'Consolidated portrait crop' });
            reportProgress();
            continue;
        }
        const entry = { ...reference, found: false, status: 'Linked photo could not be downloaded' };
        let committed = false;
        try
        {
            const maxBytes = Math.min(PHOTO_UPLOAD_MAX_BYTES, GEDCOM_ATTACHMENT_BYTES - bytes);
            if (count >= GEDCOM_ATTACHMENT_LIMIT || maxBytes <= 0)
            {
                entry.status = count >= GEDCOM_ATTACHMENT_LIMIT ? GEDCOM_ATTACHMENT_COUNT_LIMIT : GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                matches.set(key, entry);
                committed = true;
                continue;
            }
            const response = await fetch(key, { mode: 'cors', credentials: 'omit', redirect: 'error',
                referrerPolicy: 'no-referrer', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) });
            if (signal.aborted) break;
            if (!response.ok || !response.body)
            {
                matches.set(key, entry);
                committed = true;
                continue;
            }
            entry.found = true;
            const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
            const extension = extensions[type];
            const reader = response.body.getReader();
            const cancelReader = () => { reader.cancel().catch(() => {}); };
            signal.addEventListener('abort', cancelReader, { once: true });
            try
            {
                if (!Object.hasOwn(extensions, type))
                {
                    entry.status = 'Unsupported file type';
                    matches.set(key, entry);
                    committed = true;
                    continue;
                }
                const chunks = [];
                let size = 0;
                while (true)
                {
                    if (signal.aborted) break;
                    const { done, value } = await reader.read();
                    if (done || signal.aborted) break;
                    size += value.byteLength;
                    if (size > maxBytes) break;
                    chunks.push(value);
                }
                if (signal.aborted) break;
                if (size > maxBytes)
                {
                    entry.status = maxBytes === PHOTO_UPLOAD_MAX_BYTES
                        ? GEDCOM_ATTACHMENT_FILE_LIMIT : GEDCOM_ATTACHMENT_TOTAL_LIMIT;
                    matches.set(key, entry);
                    committed = true;
                    continue;
                }
                const basename = new URL(key).pathname.split('/').at(-1);
                const safeName = basename?.replace(/[^a-z0-9._-]/gi, '').slice(-120) || 'Photo-' + (matches.size + 1);
                const filename = safeName.toLowerCase().endsWith('.' + extension) ? safeName : safeName + '.' + extension;
                const file = new File(chunks, filename, { type });
                const photo = await gedcomAwaitWithAbort(createPhotoUploadDraft(file), signal);
                if (signal.aborted) break;
                entry.photo = photo;
                entry.file = file;
                entry.extension = extension;
                entry.status = 'Ready to import';
                gedcomAddReadyFile(readyFiles, entry);
                files.add(file);
                bytes += file.size;
                count++;
                matches.set(key, entry);
                committed = true;
            }
            finally
            {
                signal.removeEventListener('abort', cancelReader);
                await reader.cancel().catch(() => {});
            }
        }
        catch
        {
            if (!signal.aborted)
            {
                matches.set(key, entry);
                committed = true;
            }
        }
        finally
        {
            if (!signal.aborted)
            {
                if (!committed) matches.set(key, entry);
                reportProgress();
            }
        }
    }
    if (!signal.aborted)
    {
        await gedcomVerifyImplicitPortraits(references, matches, () => !signal.aborted,
            { onPhase: options?.onPhase, onProgress: reportProgress });
        if (!signal.aborted) reportProgress();
    }
    return matches;
}
