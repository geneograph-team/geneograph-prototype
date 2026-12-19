/* Built-in sample content provenance (#555 sample namespace).
 *
 * Owns the only authorization path for displaying fictional Whiskerfield sample
 * content in another language: trusted built-in project + seeded record/object +
 * original field value + edit provenance. Authored or imported content is never
 * translated. Kept separate from the legacy runtime so that runtime can be
 * retired at integrated closeout without touching this contract.
 */

const BUILT_IN_SAMPLE_PROJECT_IDS = Object.freeze(['whiskerfield', 'p1']);

function isBuiltInSampleProject(projectId = null)
{
    const activeId = projectId
        ?? (typeof currentProjectId === 'function' ? currentProjectId()
            : typeof state !== 'undefined' ? state?.selectedProjectId : null);
    if (!BUILT_IN_SAMPLE_PROJECT_IDS.includes(activeId)) return false;
    if (typeof sampleData === 'undefined' || !Array.isArray(sampleData?.projects)) return false;
    const project = sampleData.projects.find(item => item && item.id === activeId);
    return project?.meta?.builtInSample === true;
}

const SAMPLE_KIND_CATALOG_SECTION = Object.freeze({
    project: 'projects',
    person: 'people',
    family: 'families',
    place: 'places',
    placeSavedFilter: 'placeSavedFilters',
    photo: 'photos',
    media: 'photos',
    album: 'albums',
    archiveFolder: 'archiveFolders',
    archiveFile: 'archiveFiles',
    file: 'archiveFiles',
    source: 'sources',
    note: 'notes',
    noteCollection: 'noteCollections',
    board: 'boards',
    boardCollection: 'boardCollections'
});
const SAMPLE_KIND_COLLECTION = Object.freeze({
    project: 'projects',
    person: 'people',
    family: 'families',
    place: 'places',
    placeSavedFilter: 'placeSavedFilters',
    photo: 'media',
    album: 'albums',
    archiveFolder: 'archiveFolders',
    archiveFile: 'archiveFiles',
    source: 'sources',
    note: 'notes',
    noteCollection: 'noteCollections',
    board: 'boards',
    boardCollection: 'boardCollections'
});
const SAMPLE_NESTED_OWNER_COLLECTIONS = Object.freeze([
    'events', 'attributes', 'checklist', 'people', 'nodes', 'assets'
]);
const SAMPLE_PERSON_NAME_FIELDS = Object.freeze(['prefix', 'first', 'middle', 'last', 'maiden', 'suffix']);

const builtInSampleFieldOriginals = new Map();
const builtInSampleRecords = new Map();
const builtInSampleRecordProjects = new Map();
const builtInSampleRecordContainers = new WeakMap();
const builtInSampleNestedObjects = new Map();
const authoredSampleFields = new WeakMap();

function sampleCanonicalKind(kind)
{
    if (kind === 'media') return 'photo';
    if (kind === 'file') return 'archiveFile';
    return String(kind || '');
}

function sampleRecordId(kind, record)
{
    if (!record) return '';
    if (sampleCanonicalKind(kind) === 'person' && record.canonicalPersonId)
        return String(record.canonicalPersonId);
    return String(record.id || '');
}

function formatBuiltInSamplePersonFullName(person)
{
    if (!person) return '';
    const n = person.names || {};
    if (person.meta?.placeholderRole === 'father'
        && !['prefix', 'first', 'middle', 'last', 'suffix'].some(seg => String(n[seg] ?? '').trim()))
        return '';
    return ['prefix', 'first', 'middle', 'last', 'suffix']
        .map(seg => String(n[seg] ?? '').trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function readSampleRecordField(record, fieldPath, kind = '')
{
    if (!record || typeof record !== 'object' || !fieldPath) return '';
    if (fieldPath === 'fullName') return formatBuiltInSamplePersonFullName(record);
    const parts = String(fieldPath).split('.');
    const canonKind = sampleCanonicalKind(kind);
    let current = record;
    if ((canonKind === 'board' || !Object.prototype.hasOwnProperty.call(record, parts[0]))
        && (parts[0] === 'people' || parts[0] === 'nodes' || parts[0] === 'assets')
        && record.diagram && typeof record.diagram === 'object'
        && Array.isArray(record.diagram[parts[0]]))
    {
        current = record.diagram;
    }
    for (const part of parts)
    {
        if (current == null || typeof current !== 'object') return '';
        if (Array.isArray(current))
        {
            const byId = current.find(item => item && typeof item === 'object' && String(item.id || '') === part);
            if (byId)
            {
                current = byId;
                continue;
            }
            if (/^\d+$/.test(part))
            {
                const index = Number(part);
                const entry = index >= 0 && index < current.length ? current[index] : undefined;
                if (entry != null && typeof entry !== 'object')
                {
                    current = entry;
                    continue;
                }
            }
            return '';
        }
        if (!Object.prototype.hasOwnProperty.call(current, part)) return '';
        current = current[part];
    }
    return current == null || typeof current === 'object' ? '' : String(current);
}

function sampleFieldKey(kind, recordOrId, fieldPath)
{
    const section = SAMPLE_KIND_CATALOG_SECTION[sampleCanonicalKind(kind)];
    const id = typeof recordOrId === 'string' ? recordOrId : sampleRecordId(kind, recordOrId);
    if (!section || !id || !fieldPath) return '';
    return `sample:${section}.${id}.${fieldPath}`;
}

function recordSampleFieldOriginal(kind, id, fieldPath, value)
{
    if (!kind || !id || !fieldPath) return;
    const key = `${sampleCanonicalKind(kind)}:${id}:${fieldPath}`;
    if (!builtInSampleFieldOriginals.has(key))
        builtInSampleFieldOriginals.set(key, String(value ?? ''));
}

function registerBuiltInSampleRecordOwner(kind, record, projectId, data = null)
{
    if (!kind || !record || typeof record !== 'object' || !record.id || !projectId) return;
    const canonKind = sampleCanonicalKind(kind);
    const recKey = `${canonKind}:${record.id}`;
    if (!builtInSampleRecords.has(recKey))
    {
        builtInSampleRecords.set(recKey, record);
        builtInSampleRecordProjects.set(recKey, String(projectId));
        const collectionKey = SAMPLE_KIND_COLLECTION[canonKind];
        if (data && collectionKey)
            builtInSampleRecordContainers.set(record, { data, collectionKey });
    }
}

function registerBuiltInSampleNestedOwner(kind, recordId, collectionName, item)
{
    if (!kind || !recordId || !collectionName || !item || typeof item !== 'object' || !item.id) return;
    const nestedKey = `${sampleCanonicalKind(kind)}:${recordId}:${collectionName}:${item.id}`;
    if (!builtInSampleNestedObjects.has(nestedKey))
        builtInSampleNestedObjects.set(nestedKey, item);
}

// Restoring a board from its own history snapshot creates new nested objects
// with the same IDs. Re-associate them with the seed board so unchanged sample
// text stays localized; field values are still compared with the originals.
function rebindBuiltInSampleBoardObjects(board)
{
    if (!board?.id || builtInSampleRecords.get(`board:${board.id}`) !== board) return;
    for (const collection of ['people', 'nodes', 'assets'])
    {
        for (const item of Array.isArray(board.diagram?.[collection]) ? board.diagram[collection] : [])
        {
            const key = `board:${board.id}:${collection}:${item?.id}`;
            if (item?.id && builtInSampleNestedObjects.has(key)) builtInSampleNestedObjects.set(key, item);
        }
    }
}

function registerBuiltInSampleFieldOriginals(
    data = typeof sampleData !== 'undefined' ? sampleData : null
)
{
    if (!data || !Array.isArray(data.projects)) return;
    const sampleProjectIds = new Set(
        data.projects
            .filter(project => project && project.id && project.meta?.builtInSample === true)
            .map(project => project.id)
    );
    const owned = record => Boolean(record && record.id && !record.deleted && sampleProjectIds.has(record.projectId));

    data.projects.forEach(project =>
    {
        if (!project || project.deleted || !sampleProjectIds.has(project.id)) return;
        registerBuiltInSampleRecordOwner('project', project, project.id, data);
        recordSampleFieldOriginal('project', project.id, 'name', project.name);
        recordSampleFieldOriginal('project', project.id, 'desc', project.desc);
    });
    (data.people || []).forEach(person =>
    {
        if (!owned(person)) return;
        registerBuiltInSampleRecordOwner('person', person, person.projectId, data);
        for (const seg of [...SAMPLE_PERSON_NAME_FIELDS, 'display'])
            recordSampleFieldOriginal('person', person.id, `names.${seg}`, person.names?.[seg] ?? '');
        recordSampleFieldOriginal('person', person.id, 'fullName', formatBuiltInSamplePersonFullName(person));
        if (person.profile?.biography)
            recordSampleFieldOriginal('person', person.id, 'profile.biography.body', person.profile.biography.body);
        (person.events || []).forEach(ev =>
        {
            if (ev?.id && ev?.placeText)
            {
                registerBuiltInSampleNestedOwner('person', person.id, 'events', ev);
                recordSampleFieldOriginal('person', person.id, `events.${ev.id}.placeText`, ev.placeText);
            }
        });
        (person.attributes || []).forEach(attr =>
        {
            if (!attr?.id) return;
            registerBuiltInSampleNestedOwner('person', person.id, 'attributes', attr);
            for (const key of ['value', 'institutionName', 'company', 'placeText', 'notes'])
            {
                if (attr[key]) recordSampleFieldOriginal('person', person.id, `attributes.${attr.id}.${key}`, attr[key]);
            }
        });
    });
    (data.families || []).forEach(family =>
    {
        if (!owned(family)) return;
        registerBuiltInSampleRecordOwner('family', family, family.projectId, data);
        (family.events || []).forEach(ev =>
        {
            if (ev?.id && ev?.placeText)
            {
                registerBuiltInSampleNestedOwner('family', family.id, 'events', ev);
                recordSampleFieldOriginal('family', family.id, `events.${ev.id}.placeText`, ev.placeText);
            }
        });
    });
    (data.places || []).forEach(place =>
    {
        if (!owned(place)) return;
        registerBuiltInSampleRecordOwner('place', place, place.projectId, data);
        recordSampleFieldOriginal('place', place.id, 'name', place.name);
        (place.alternativeNames || []).forEach((alt, idx) =>
            recordSampleFieldOriginal('place', place.id, `alternativeNames.${idx}`, alt));
    });
    (data.placeSavedFilters || []).forEach(filter =>
    {
        if (!owned(filter)) return;
        registerBuiltInSampleRecordOwner('placeSavedFilter', filter, filter.projectId, data);
        recordSampleFieldOriginal('placeSavedFilter', filter.id, 'name', filter.name);
        recordSampleFieldOriginal('placeSavedFilter', filter.id, 'description', filter.description);
        if (filter.filters?.surname)
            recordSampleFieldOriginal('placeSavedFilter', filter.id, 'filters.surname', filter.filters.surname);
    });
    (data.media || []).forEach(photo =>
    {
        if (!owned(photo)) return;
        registerBuiltInSampleRecordOwner('photo', photo, photo.projectId, data);
        recordSampleFieldOriginal('photo', photo.id, 'title', photo.title);
        recordSampleFieldOriginal('photo', photo.id, 'caption', photo.caption);
        recordSampleFieldOriginal('photo', photo.id, 'placeText', photo.placeText);
    });
    (data.albums || []).forEach(album =>
    {
        if (!owned(album)) return;
        registerBuiltInSampleRecordOwner('album', album, album.projectId, data);
        recordSampleFieldOriginal('album', album.id, 'name', album.name);
        recordSampleFieldOriginal('album', album.id, 'description', album.description);
    });
    (data.archiveFolders || []).forEach(folder =>
    {
        if (!owned(folder)) return;
        registerBuiltInSampleRecordOwner('archiveFolder', folder, folder.projectId, data);
        recordSampleFieldOriginal('archiveFolder', folder.id, 'name', folder.name);
    });
    (data.archiveFiles || []).forEach(file =>
    {
        if (!owned(file)) return;
        registerBuiltInSampleRecordOwner('archiveFile', file, file.projectId, data);
        if (file.title) recordSampleFieldOriginal('archiveFile', file.id, 'title', file.title);
        recordSampleFieldOriginal('archiveFile', file.id, 'description', file.description);
    });
    (data.sources || []).forEach(source =>
    {
        if (!owned(source)) return;
        registerBuiltInSampleRecordOwner('source', source, source.projectId, data);
        for (const key of ['title', 'providedBy', 'reference', 'notes'])
            recordSampleFieldOriginal('source', source.id, key, source[key]);
    });
    (data.notes || []).forEach(note =>
    {
        if (!owned(note)) return;
        registerBuiltInSampleRecordOwner('note', note, note.projectId, data);
        recordSampleFieldOriginal('note', note.id, 'title', note.title);
        recordSampleFieldOriginal('note', note.id, 'body', note.body);
        (note.checklist || []).forEach(item =>
        {
            if (item?.id)
            {
                registerBuiltInSampleNestedOwner('note', note.id, 'checklist', item);
                recordSampleFieldOriginal('note', note.id, `checklist.${item.id}.text`, item.text);
            }
        });
    });
    (data.noteCollections || []).forEach(collection =>
    {
        if (!owned(collection)) return;
        registerBuiltInSampleRecordOwner('noteCollection', collection, collection.projectId, data);
        recordSampleFieldOriginal('noteCollection', collection.id, 'name', collection.name);
        recordSampleFieldOriginal('noteCollection', collection.id, 'description', collection.description);
    });
    (data.boardCollections || []).forEach(collection =>
    {
        if (!owned(collection)) return;
        registerBuiltInSampleRecordOwner('boardCollection', collection, collection.projectId, data);
        recordSampleFieldOriginal('boardCollection', collection.id, 'name', collection.name);
        recordSampleFieldOriginal('boardCollection', collection.id, 'description', collection.description);
    });
    (data.boards || []).forEach(board =>
    {
        if (!owned(board)) return;
        registerBuiltInSampleRecordOwner('board', board, board.projectId, data);
        recordSampleFieldOriginal('board', board.id, 'title', board.title);
        recordSampleFieldOriginal('board', board.id, 'description', board.description);
        (board.diagram?.people || []).forEach(bp =>
        {
            if (!bp?.id) return;
            registerBuiltInSampleNestedOwner('board', board.id, 'people', bp);
            for (const seg of SAMPLE_PERSON_NAME_FIELDS)
                recordSampleFieldOriginal('board', board.id, `people.${bp.id}.names.${seg}`, bp.names?.[seg] ?? '');
        });
        (board.diagram?.nodes || []).forEach(bn =>
        {
            if (!bn?.id) return;
            registerBuiltInSampleNestedOwner('board', board.id, 'nodes', bn);
            for (const key of ['title', 'text', 'label'])
            {
                if (bn[key]) recordSampleFieldOriginal('board', board.id, `nodes.${bn.id}.${key}`, bn[key]);
            }
        });
        (board.diagram?.assets || []).forEach(asset =>
        {
            if (asset?.id && asset.displayName)
            {
                registerBuiltInSampleNestedOwner('board', board.id, 'assets', asset);
                recordSampleFieldOriginal('board', board.id, `assets.${asset.id}.displayName`, asset.displayName);
            }
        });
    });
}

function resolveAuthoritativeSampleOwner(canonKind, record, projectId = null)
{
    const recordId = sampleRecordId(canonKind, record);
    if (!record || typeof record !== 'object' || !recordId || record.deleted === true) return null;
    const recKey = `${canonKind}:${recordId}`;
    const seedRef = builtInSampleRecords.get(recKey);
    const expectedProjectId = builtInSampleRecordProjects.get(recKey);
    if (!seedRef || seedRef.deleted === true || !expectedProjectId || !isBuiltInSampleProject(expectedProjectId))
        return null;
    const container = builtInSampleRecordContainers.get(seedRef);
    const collection = container?.collectionKey && container.data?.[container.collectionKey];
    if (Array.isArray(collection) && !collection.includes(seedRef))
        return null;
    const recordProjectId = canonKind === 'project' ? record.id : record.projectId;
    if (recordProjectId == null || recordProjectId === '' || String(recordProjectId) !== expectedProjectId)
        return null;
    if (projectId != null && projectId !== '' && String(projectId) !== expectedProjectId)
        return null;
    if (record === seedRef) return seedRef;
    if (canonKind === 'person' && record.names && seedRef.names && record.names === seedRef.names)
        return seedRef;
    return null;
}

function isUnchangedBuiltInSampleField(
    kind,
    record,
    fieldPath,
    projectId = null,
    currentValue = undefined
)
{
    const canonKind = sampleCanonicalKind(kind);
    if (!fieldPath) return false;
    const seedRef = resolveAuthoritativeSampleOwner(canonKind, record, projectId);
    if (!seedRef) return false;
    const recordId = String(seedRef.id || '');
    const recordAuthored = authoredSampleFields.get(record);
    const seedAuthored = authoredSampleFields.get(seedRef);
    const isMarkedAuthored = path => Boolean(recordAuthored?.has(path) || seedAuthored?.has(path));

    if (canonKind === 'person' && fieldPath === 'names')
    {
        if (isMarkedAuthored('names') || SAMPLE_PERSON_NAME_FIELDS.some(seg => isMarkedAuthored(`names.${seg}`)))
            return false;
        return SAMPLE_PERSON_NAME_FIELDS.every(seg =>
        {
            const key = `person:${recordId}:names.${seg}`;
            return builtInSampleFieldOriginals.has(key)
                && builtInSampleFieldOriginals.get(key) === String(record.names?.[seg] ?? '');
        });
    }
    if (canonKind === 'person' && fieldPath === 'fullName')
    {
        if (!isUnchangedBuiltInSampleField('person', record, 'names', projectId)) return false;
        if (isMarkedAuthored('fullName')) return false;
        const key = `person:${recordId}:fullName`;
        const actualFull = formatBuiltInSamplePersonFullName(record);
        if (currentValue !== undefined && String(currentValue ?? '') !== actualFull) return false;
        return builtInSampleFieldOriginals.has(key) && builtInSampleFieldOriginals.get(key) === actualFull;
    }
    if (isMarkedAuthored(fieldPath)) return false;
    const parts = String(fieldPath).split('.');
    if (parts.length >= 2 && SAMPLE_NESTED_OWNER_COLLECTIONS.includes(parts[0]))
    {
        const expectedNested = builtInSampleNestedObjects.get(`${canonKind}:${recordId}:${parts[0]}:${parts[1]}`);
        const nestedRoot = canonKind === 'board'
            && (parts[0] === 'people' || parts[0] === 'nodes' || parts[0] === 'assets')
            ? record.diagram : record;
        const list = nestedRoot?.[parts[0]];
        const liveNested = Array.isArray(list)
            ? list.find(item => item && typeof item === 'object' && String(item.id || '') === parts[1])
            : null;
        if (!expectedNested || !liveNested || liveNested !== expectedNested || liveNested.deleted === true)
            return false;
    }
    const key = `${canonKind}:${recordId}:${fieldPath}`;
    const actualVal = readSampleRecordField(record, fieldPath, canonKind);
    if (currentValue !== undefined && String(currentValue ?? '') !== actualVal) return false;
    return builtInSampleFieldOriginals.has(key)
        && builtInSampleFieldOriginals.get(key) === actualVal;
}

function localizedBuiltInSamplePlaceAlias(placeId, projectId = null)
{
    if (!placeId || (typeof state !== 'undefined' && i18nIsFallbackLanguage())) return '';
    const place = builtInSampleRecords.get(`place:${placeId}`);
    if (!place) return '';
    const localized = localizedBuiltInSampleField('place', place, 'name', {
        projectId: projectId || place.projectId
    });
    const canonical = String(place.name ?? '');
    return localized && localized !== canonical ? localized : '';
}

function markBuiltInSampleFieldAuthored(
    record,
    fieldPath
)
{
    if (!record || typeof record !== 'object' || !fieldPath) return;
    const markTarget = target =>
    {
        let fields = authoredSampleFields.get(target);
        if (!fields)
        {
            fields = new Set();
            authoredSampleFields.set(target, fields);
        }
        fields.add(fieldPath);
    };
    markTarget(record);
    const personId = sampleRecordId('person', record);
    const personSeed = personId ? builtInSampleRecords.get(`person:${personId}`) : null;
    if (personSeed && personSeed !== record && record.names && personSeed.names && record.names === personSeed.names)
        markTarget(personSeed);
}

function localizedBuiltInSampleField(
    kind,
    record,
    fieldPath,
    { projectId = null, currentValue = undefined } = {}
)
{
    const source = currentValue !== undefined
        ? String(currentValue ?? '')
        : readSampleRecordField(record, fieldPath, kind);
    if (!source || (typeof state !== 'undefined' && i18nIsFallbackLanguage())) return source;
    if (!isUnchangedBuiltInSampleField(kind, record, fieldPath, projectId, currentValue)) return source;
    const key = sampleFieldKey(kind, record, fieldPath);
    if (key && typeof i18nExists === 'function' && i18nExists(key))
        return i18nT(key);
    return source;
}

function createLocalizedFieldSession(
    kind,
    record,
    fieldName,
    { projectId = null, multiline = false } = {}
)
{
    const originalValue = readSampleRecordField(record, fieldName, kind);
    const displayedValue = localizedBuiltInSampleField(kind, record, fieldName, { projectId, multiline });
    return {
        kind,
        record,
        fieldName,
        originalValue,
        displayedValue,
        isLocalizedSample: displayedValue !== originalValue
    };
}

function resolveLocalizedFieldSession(
    rawValue,
    session,
    { clean = null } = {}
)
{
    const fallback = session ? session.originalValue : '';
    const raw = rawValue == null ? fallback : String(rawValue);
    const next = typeof clean === 'function' ? clean(raw) : raw;
    const displayed = typeof clean === 'function' ? clean(session?.displayedValue ?? '') : String(session?.displayedValue ?? '');
    if (session && next === displayed)
    {
        return { value: session.originalValue, changed: false };
    }
    return { value: next, changed: true };
}

function splitRichTextDeltaLines(delta)
{
    const lines = [{ runs: [], lineAttributes: null }];
    for (const operation of delta?.ops || [])
    {
        if (typeof operation?.insert !== 'string') continue;
        const attrs = operation.attributes && typeof operation.attributes === 'object'
            ? { ...operation.attributes } : null;
        const parts = operation.insert.split('\n');
        parts.forEach((part, index) =>
        {
            if (part) lines[lines.length - 1].runs.push({ text: part, attributes: attrs });
            if (index < parts.length - 1)
            {
                lines[lines.length - 1].lineAttributes = attrs;
                lines.push({ runs: [], lineAttributes: null });
            }
        });
    }
    if (lines.length > 1 && !lines[lines.length - 1].runs.length && !lines[lines.length - 1].lineAttributes)
        lines.pop();
    return lines;
}

function mapRichTextLineFormatting(sourceLine, targetText)
{
    const target = String(targetText || '');
    const lineAttributes = sourceLine?.lineAttributes ? { ...sourceLine.lineAttributes } : null;
    const runs = sourceLine?.runs || [];
    const sourceText = runs.map(run => run.text).join('');
    if (sourceText === target)
    {
        return {
            runs: runs.map(run => ({ text: run.text, attributes: run.attributes ? { ...run.attributes } : null })),
            lineAttributes
        };
    }
    if (!target) return { runs: [], lineAttributes };
    if (!runs.length || !sourceText) return { runs: [{ text: target, attributes: null }], lineAttributes };
    if (runs.length === 1)
    {
        return {
            runs: [{ text: target, attributes: runs[0].attributes ? { ...runs[0].attributes } : null }],
            lineAttributes
        };
    }
    // Translated character positions are not equivalent to the original.
    // Only uniform inline formatting can be transferred across different text.
    const attributes = runs[0].attributes || null;
    if (runs.some(run => JSON.stringify(run.attributes || null) !== JSON.stringify(attributes)))
    {
        return null;
    }
    return {
        runs: [{ text: target, attributes: attributes ? { ...attributes } : null }],
        lineAttributes
    };
}

function buildRichTextDeltaFromLines(lines)
{
    const ops = [];
    const pushOp = (insert, attributes) =>
    {
        if (!insert) return;
        const attrs = attributes && Object.keys(attributes).length ? attributes : null;
        const prev = ops[ops.length - 1];
        const sameAttrs = prev
            && ((prev.attributes || null) === null && attrs === null
                || (prev.attributes && attrs && JSON.stringify(prev.attributes) === JSON.stringify(attrs)));
        if (sameAttrs) prev.insert += insert;
        else ops.push(attrs ? { insert, attributes: attrs } : { insert });
    };
    for (const line of lines || [])
    {
        for (const run of line.runs || [])
        {
            pushOp(run.text, run.attributes);
        }
        pushOp('\n', line.lineAttributes);
    }
    return { ops };
}

function transferLocalizedRichTextFormatting(canonicalDelta, localizedDelta)
{
    const canonLines = splitRichTextDeltaLines(canonicalDelta);
    const locLines = splitRichTextDeltaLines(localizedDelta);
    if (!canonLines.length || canonLines.length !== locLines.length) return null;
    const merged = canonLines.map((canonLine, index) =>
    {
        const canonText = canonLine.runs.map(run => run.text).join('');
        return mapRichTextLineFormatting(locLines[index], canonText);
    });
    return merged.some(line => !line) ? null : buildRichTextDeltaFromLines(merged);
}

function localizedNoteBodyText(value, projectId = null, note = null)
{
    const text = String(value || '');
    if (i18nIsFallbackLanguage() || !note) return text;
    return localizedBuiltInSampleField('note', note, 'body', {
        projectId: projectId || note.projectId,
        currentValue: text
    });
}

function localizedNoteBodyDelta(delta, projectId = null, note = null)
{
    if (!delta || !Array.isArray(delta.ops) || i18nIsFallbackLanguage() || !note)
        return delta;
    const translatedBody = localizedBuiltInSampleField('note', note, 'body', {
        projectId: projectId || note.projectId
    });
    return translatedBody === String(note.body ?? '') ? delta : localizedRichTextDelta(delta, translatedBody);
}

// Applies a stored Delta's line formatting to translated text with the same line count.
function localizedRichTextDelta(delta, translatedText)
{
    const lines = splitRichTextDeltaLines(delta);
    const translatedLines = String(translatedText ?? '').split('\n');
    if (lines.length !== translatedLines.length) return delta;
    const mappedLines = lines.map((line, index) =>
        // A partially formatted original line stays in its original language
        // rather than displaying formatting on unrelated translated words.
        mapRichTextLineFormatting(line, translatedLines[index]) || line);
    return buildRichTextDeltaFromLines(mappedLines);
}
