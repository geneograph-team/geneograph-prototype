// Session-only, project-scoped Recent activity recorder, daily grouper, and safe action router.
const PROJECT_ACTIVITY_CATALOG = Object.freeze({
    project: Object.freeze(['created', 'renamed']),
    person: Object.freeze(['added', 'updated', 'merged', 'deleted']),
    photo: Object.freeze(['added', 'updated', 'linked', 'unlinked', 'deleted']),
    album: Object.freeze(['created', 'renamed', 'deleted']),
    'archive-file': Object.freeze(['added', 'updated', 'linked', 'unlinked', 'deleted']),
    'archive-folder': Object.freeze(['created', 'renamed', 'deleted']),
    source: Object.freeze(['created', 'updated', 'linked', 'unlinked', 'deleted']),
    note: Object.freeze(['created', 'updated', 'linked', 'unlinked', 'deleted']),
    'note-collection': Object.freeze(['created', 'renamed', 'deleted']),
    place: Object.freeze(['added', 'updated', 'merged', 'deleted']),
    board: Object.freeze(['created', 'updated', 'imported', 'duplicated', 'renamed', 'deleted']),
    'board-collection': Object.freeze(['created', 'renamed', 'deleted'])
});

const PROJECT_ACTIVITY_SPECIAL_TYPES = Object.freeze([
    'gedcom-import',
    'tree-geneograph-sync',
    'ggboard-import'
]);

const PROJECT_ACTIVITY_CATEGORY_META = Object.freeze({
    project: Object.freeze({ module: 'Projects', tone: 'people', iconKey: 'folder' }),
    person: Object.freeze({ module: 'People', tone: 'people', iconKey: 'people' }),
    photo: Object.freeze({ module: 'Albums', tone: 'photos', iconKey: 'image' }),
    album: Object.freeze({ module: 'Albums', tone: 'photos', iconKey: 'image' }),
    'archive-file': Object.freeze({ module: 'Archive', tone: 'files', iconKey: 'file' }),
    'archive-folder': Object.freeze({ module: 'Archive', tone: 'files', iconKey: 'folder' }),
    source: Object.freeze({ module: 'Archive', tone: 'sources', iconKey: 'archive' }),
    note: Object.freeze({ module: 'Notes', tone: 'notes', iconKey: 'note' }),
    'note-collection': Object.freeze({ module: 'Notes', tone: 'notes', iconKey: 'note' }),
    place: Object.freeze({ module: 'Places', tone: 'places', iconKey: 'mapPin' }),
    board: Object.freeze({ module: 'Geneograph', tone: 'boards', iconKey: 'whiteboard' }),
    'board-collection': Object.freeze({ module: 'Geneograph', tone: 'boards', iconKey: 'whiteboard' })
});

// Interface keys (projects:activity.*) for categories. Generated labels are stored on
// activity events as labelSnapshotKey (a projects:activity.labels key); the stored
// English snapshot stays canonical and is never used to look up a translation.
const PROJECT_ACTIVITY_CATEGORY_KEYS = Object.freeze({
    project: 'project', person: 'person', photo: 'photo', album: 'album',
    'archive-file': 'archiveFile', 'archive-folder': 'archiveFolder', source: 'source',
    note: 'note', 'note-collection': 'noteCollection', place: 'place',
    board: 'board', 'board-collection': 'boardCollection'
});
const PROJECT_ACTIVITY_GENERATED_NAMES = Object.freeze({
    unknownFather: 'Unknown father',
    unknownPerson: 'Unknown',
    untitledNote: 'Untitled note'
});

// Capture the authored sample project labels before session edits.
const projectActivitySampleProjectNames = new Map(
    (typeof sampleData === 'undefined' ? [] : sampleData.projects || [])
        .filter(project => isBuiltInSampleProject(project.id)).map(project => [project.id, project.name]));
let projectActivitySuppressionDepth = 0;
let projectActivitySequence = 0;

function withActivitySuppression(callback)
{
    projectActivitySuppressionDepth++;
    let asyncHandedOff = false;
    try
    {
        const result = callback();
        if (result && typeof result.then === 'function')
        {
            asyncHandedOff = true;
            return result.finally(() =>
            {
                projectActivitySuppressionDepth = Math.max(0, projectActivitySuppressionDepth - 1);
            });
        }
        return result;
    }
    finally
    {
        if (!asyncHandedOff) projectActivitySuppressionDepth = Math.max(0, projectActivitySuppressionDepth - 1);
    }
}

function projectActivityIsSuppressed()
{
    return projectActivitySuppressionDepth > 0;
}

function projectActivityLocalDayKey(isoString)
{
    const parsed = new Date(isoString || Date.now());
    if (Number.isNaN(parsed.getTime())) return '0000-00-00';
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function projectActivityPersonLabelInfo(person)
{
    const names = person.names || {};
    const authored = ['prefix', 'first', 'middle', 'last', 'suffix']
        .some(key => String(names[key] || '').trim());
    if (!authored)
    {
        const labelKey = person.meta?.placeholderRole === 'father' ? 'unknownFather' : 'unknownPerson';
        return { name: PROJECT_ACTIVITY_GENERATED_NAMES[labelKey], labelKey };
    }
    const name = typeof formatPersonFullName === 'function'
        ? formatPersonFullName(person) : [names.first, names.middle, names.last].filter(Boolean).join(' ').trim();
    return { name, labelKey: '' };
}

function projectActivityCategoryLabel(category, count)
{
    const key = PROJECT_ACTIVITY_CATEGORY_KEYS[category] || 'person';
    return i18nT(`projects:activity.units.${key}`, { count });
}

function projectActivityGeneratedLabel(labelKey)
{
    return i18nT('projects:activity.labels.' + labelKey);
}

// Sample catalog field that names each activity target kind.
const PROJECT_ACTIVITY_SAMPLE_FIELDS = Object.freeze({
    project: ['project', 'name'], person: ['person', 'fullName'], place: ['place', 'name'],
    'archive-folder': ['archiveFolder', 'name'], 'archive-file': ['archiveFile', 'name'], source: ['source', 'title'],
    'note-collection': ['noteCollection', 'name'], note: ['note', 'title'], album: ['album', 'name'],
    board: ['board', 'title'], photo: ['photo', 'title']
});

function projectActivityDisplayLabel(label, provenance, targetType = '', targetId = '')
{
    // Only authored sample snapshots are eligible; session labels are user content.
    // A snapshot that still equals its record's canonical sample text follows the language.
    if (provenance !== 'sample' || !label) return label;
    const [kind, field] = PROJECT_ACTIVITY_SAMPLE_FIELDS[targetType] || [];
    const key = kind && targetId ? sampleFieldKey(kind, targetId, field) : '';
    return key && i18nExists(key) && i18nT(key, { lng: 'en' }) === label ? i18nT(key) : label;
}

function projectActivityProjectName(projectId, name)
{
    const project = typeof sampleData === 'undefined' ? null
        : (sampleData.projects || []).find(item => item && item.id === projectId);
    // A live project's unchanged built-in name follows the interface language.
    if (project && project.name === name && typeof localizedBuiltInSampleField === 'function')
        return localizedBuiltInSampleField('project', project, 'name', { projectId }) || name;
    return projectActivityDisplayLabel(name,
        projectActivitySampleProjectNames.get(projectId) === name ? 'sample' : 'session', 'project', projectId);
}

// The shared display owner's text for a stored value when it differs (a provenance-checked
// sample translation); empty otherwise.
function projectActivityOwnerDisplay(storedValue, display)
{
    if (!storedValue) return '';
    const value = display();
    return value && value !== storedValue ? value : '';
}

function resolveActivityLiveRecord(projectId, targetType, targetId)
{
    if (!projectId || !targetType || !targetId || typeof sampleData === 'undefined')
        return { available: false, name: '' };

    const byProject = list => (list || []).find(item => item && item.id === targetId && item.projectId === projectId);
    if (targetType === 'project')
    {
        const project = (sampleData.projects || []).find(item => item && item.id === targetId);
        return project ? { available: true, name: project.name || project.id,
            displayName: projectActivityOwnerDisplay(project.name, () => localizedBuiltInSampleField('project', project, 'name', { projectId: project.id })) }
            : { available: false, name: '' };
    }
    if (targetType === 'person')
    {
        const found = getPerson(targetId);
        const person = found?.projectId === projectId ? found : null;
        if (!person) return { available: false, name: '' };
        // A provenance-checked sample translation from the shared display owner wins
        // over the legacy whole-label dictionary lookup below.
        const info = projectActivityPersonLabelInfo(person);
        const displayName = info.labelKey ? '' : peopleDisplayPersonName(person);
        return { available: true, ...info, displayName: displayName !== info.name ? displayName : '' };
    }
    if (targetType === 'photo')
    {
        const photo = byProject(sampleData.media);
        return photo ? { available: true, name: photo.title || photo.filename || photo.id,
            displayName: projectActivityOwnerDisplay(photo.title, () => photoDisplayTitle(photo)) } : { available: false, name: '' };
    }
    if (targetType === 'album')
    {
        const album = byProject(sampleData.albums);
        return album ? { available: true, name: album.name || album.title || album.id,
            displayName: projectActivityOwnerDisplay(album.name, () => albumDisplayField(album, 'name')) } : { available: false, name: '' };
    }
    if (targetType === 'archive-file')
    {
        const file = (sampleData.archiveFiles || []).find(item =>
            item && !item.deleted && item.id === targetId && item.projectId === projectId);
        return file ? { available: true, name: file.name || file.title || file.id,
            displayName: projectActivityOwnerDisplay(file.name, () => archiveFileDisplayField(file, 'name')) } : { available: false, name: '' };
    }
    if (targetType === 'archive-folder')
    {
        const folder = byProject(sampleData.archiveFolders);
        return folder ? { available: true, name: folder.name || folder.title || folder.id,
            displayName: projectActivityOwnerDisplay(folder.name, () => archiveFolderDisplayName(folder)) } : { available: false, name: '' };
    }
    if (targetType === 'source')
    {
        const source = byProject(sampleData.sources);
        return source ? { available: true, name: source.title || source.name || source.citation || source.id,
            displayName: projectActivityOwnerDisplay(source.title, () => archiveSourceDisplayTitle(source)) } : { available: false, name: '' };
    }
    if (targetType === 'note')
    {
        const note = byProject(sampleData.notes);
        return note ? { available: true, name: note.title || 'Untitled note',
            labelKey: note.title ? '' : 'untitledNote',
            displayName: projectActivityOwnerDisplay(note.title, () => noteDisplayTitle(note)) } : { available: false, name: '' };
    }
    if (targetType === 'note-collection')
    {
        const collection = byProject(sampleData.noteCollections);
        return collection ? { available: true, name: collection.name || collection.id,
            displayName: projectActivityOwnerDisplay(collection.name, () => noteCollectionDisplayName(collection)) } : { available: false, name: '' };
    }
    if (targetType === 'place')
    {
        const place = byProject(sampleData.places);
        return place ? { available: true, name: place.name || place.id,
            displayName: projectActivityOwnerDisplay(place.name, () => placeLocalizedDisplayText(place)) } : { available: false, name: '' };
    }
    if (targetType === 'board')
    {
        const board = byProject(sampleData.boards);
        return board ? { available: true, name: board.title || board.name || board.id,
            displayName: projectActivityOwnerDisplay(board.title, () => geneoBoardDisplayField(board, 'title')) } : { available: false, name: '' };
    }
    if (targetType === 'board-collection')
    {
        const collection = byProject(sampleData.boardCollections);
        return collection ? { available: true, name: collection.name || collection.id,
            displayName: projectActivityOwnerDisplay(collection.name, () => geneoBoardCollectionDisplayField(collection, 'name')) } : { available: false, name: '' };
    }
    return { available: false, name: '' };
}

function recordProjectActivity(input)
{
    if (projectActivityIsSuppressed() || !input || typeof sampleData === 'undefined') return null;
    const {
        projectId,
        category = '',
        action = '',
        type = '',
        module = '',
        targetId = '',
        targetType = category,
        label = '',
        labelKey = '',
        boardId = '',
        special = false,
        meta = null,
        occurredAt = new Date().toISOString(),
        provenance = 'session'
    } = input;

    if (!projectId || !(sampleData.projects || []).some(project => project && project.id === projectId))
        return null;

    if (special || PROJECT_ACTIVITY_SPECIAL_TYPES.includes(type))
    {
        const specialType = type || input.specialType || '';
        if (!PROJECT_ACTIVITY_SPECIAL_TYPES.includes(specialType)) return null;
        const defaultModule = specialType === 'gedcom-import' ? 'Family Tree' : 'Geneograph';
        const seq = ++projectActivitySequence;
        const event = {
            id: `act-${seq}-${Math.random().toString(36).slice(2, 7)}`,
            seq,
            projectId,
            special: true,
            type: specialType,
            category: specialType === 'gedcom-import' ? 'project' : 'board',
            action: specialType === 'gedcom-import' ? 'imported' : specialType,
            module: module || defaultModule,
            targetId: String(targetId || ''),
            targetType: String(targetType || ''),
            labelSnapshot: String(label || ''),
            boardId: String(boardId || ''),
            meta: meta ? structuredClone(meta) : null,
            occurredAt,
            provenance
        };
        sampleData.activity = sampleData.activity || [];
        sampleData.activity.push(event);
        return event;
    }

    const allowedActions = PROJECT_ACTIVITY_CATALOG[category];
    if (!allowedActions || !allowedActions.includes(action)) return null;

    const categoryMeta = PROJECT_ACTIVITY_CATEGORY_META[category];
    const resolved = targetId ? resolveActivityLiveRecord(projectId, targetType || category, targetId) : { available: false, name: '' };
    const snapshot = String(label || resolved.name || '').trim();
    const snapshotKey = labelKey || ((!label || label === resolved.name) ? resolved.labelKey : '');
    const generatedLabel = Object.hasOwn(PROJECT_ACTIVITY_GENERATED_NAMES, snapshotKey)
        && snapshot === PROJECT_ACTIVITY_GENERATED_NAMES[snapshotKey];
    const seq = ++projectActivitySequence;
    const event = {
        id: `act-${seq}-${Math.random().toString(36).slice(2, 7)}`,
        seq,
        projectId,
        special: false,
        category,
        action,
        module: module || categoryMeta.module,
        targetId: String(targetId || ''),
        targetType: String(targetType || category),
        labelSnapshot: snapshot,
        ...(generatedLabel ? { labelSnapshotKey: snapshotKey } : {}),
        boardId: String(boardId || (category === 'board' ? targetId || '' : '')),
        meta: meta ? structuredClone(meta) : null,
        occurredAt,
        provenance
    };
    sampleData.activity = sampleData.activity || [];
    sampleData.activity.push(event);
    return event;
}

function projectActivityNumericSeq(event, index)
{
    if (Number.isFinite(event?.seq)) return event.seq;
    return index + 1;
}

function groupProjectActivity(events = (typeof sampleData !== 'undefined' ? sampleData.activity : []), { projectId = null } = {})
{
    const liveProjects = new Map((sampleData.projects || []).map(project => [project.id, project]));
    const groups = new Map();

    const ordered = (events || [])
        .map((event, index) => ({ event, time: Date.parse(event?.occurredAt || '') || 0, seq: projectActivityNumericSeq(event, index) }))
        .filter(({ event }) => event && event.projectId && liveProjects.has(event.projectId)
            && (!projectId || event.projectId === projectId))
        .sort((first, second) => second.time - first.time || second.seq - first.seq);

    for (const { event, time, seq } of ordered)
    {
        const project = liveProjects.get(event.projectId);
        const dayKey = projectActivityLocalDayKey(event.occurredAt);
        if (event.special || PROJECT_ACTIVITY_SPECIAL_TYPES.includes(event.type))
        {
            const specialType = event.type;
            let available = true;
            let label = event.labelSnapshot || project?.name || '';
            if (specialType === 'gedcom-import')
            {
                available = typeof gedcomImportReports !== 'undefined' && gedcomImportReports.has(event.projectId);
                label = project?.name || event.labelSnapshot || '';
            }
            else if (specialType === 'ggboard-import' || (specialType === 'tree-geneograph-sync' && (event.boardId || event.targetId)))
            {
                const checkBoardId = event.boardId || event.targetId;
                const live = resolveActivityLiveRecord(event.projectId, 'board', checkBoardId);
                available = live.available;
                const rawLabel = live.name || event.labelSnapshot;
                label = projectActivityDisplayLabel(rawLabel,
                    rawLabel === event.labelSnapshot ? event.provenance : 'session', 'board', checkBoardId);
            }
            groups.set('special|' + event.id, {
                id: 'special|' + event.id,
                isSpecial: true,
                specialType,
                projectId: event.projectId,
                projectName: project?.name || '',
                category: event.category || 'board',
                action: specialType,
                module: event.module || (specialType === 'gedcom-import' ? 'Family Tree' : 'Geneograph'),
                dayKey,
                occurredAt: event.occurredAt,
                latestTime: time,
                latestSeq: seq,
                provenance: event.provenance || 'session',
                targetId: event.targetId || '',
                boardId: event.boardId || '',
                meta: event.meta || null,
                label,
                available,
                items: [{
                    targetId: event.targetId || '',
                    targetType: event.targetType || 'board',
                    label,
                    available,
                    occurredAt: event.occurredAt,
                    time,
                    seq
                }]
            });
            continue;
        }

        const boardKey = event.category === 'board' && event.action === 'updated'
            ? '|' + (event.boardId || event.targetId || '')
            : '';
        const groupKey = `${event.projectId}|${dayKey}|${event.category}|${event.action}${boardKey}`;
        let group = groups.get(groupKey);
        if (!group)
        {
            group = {
                id: groupKey,
                isSpecial: false,
                projectId: event.projectId,
                projectName: project?.name || '',
                category: event.category,
                action: event.action,
                module: event.module || PROJECT_ACTIVITY_CATEGORY_META[event.category]?.module || 'Projects',
                dayKey,
                occurredAt: event.occurredAt,
                latestTime: time,
                latestSeq: seq,
                provenance: event.provenance || 'session',
                byTarget: new Map(),
                items: []
            };
            groups.set(groupKey, group);
        }
        else
        {
            if (event.provenance === 'session') group.provenance = 'session';
        }

        const targetKey = event.targetId ? `${event.targetType || event.category}|${event.targetId}` : `anon|${event.id}`;
        if (group.byTarget.has(targetKey)) continue;

        const targetType = event.targetType || event.category;
        const isDeletedAction = event.action === 'deleted';
        const live = (!isDeletedAction && event.targetId)
            ? resolveActivityLiveRecord(event.projectId, targetType, event.targetId)
            : { available: false, name: '' };
        const available = !isDeletedAction && live.available;
        const rawLabel = live.name || event.labelSnapshot;
        const labelKey = live.available ? live.labelKey : event.labelSnapshotKey;
        const label = labelKey ? projectActivityGeneratedLabel(labelKey)
            : live.displayName || (rawLabel ? projectActivityDisplayLabel(rawLabel,
                rawLabel === event.labelSnapshot ? event.provenance : 'session', targetType, event.targetId)
                : i18nT('projects:activity.labels.untitledItem'));
        const child = {
            targetId: event.targetId || '',
            targetType,
            action: event.action,
            category: event.category,
            projectId: event.projectId,
            label,
            available,
            isDeleted: isDeletedAction || !live.available,
            occurredAt: event.occurredAt,
            time,
            seq
        };
        group.byTarget.set(targetKey, child);
        group.items.push(child);
    }

    return [...groups.values()]
        .map(group =>
        {
            if (group.byTarget) delete group.byTarget;
            group.count = group.items.length;
            return group;
        })
        .sort((first, second) => second.latestTime - first.latestTime || second.latestSeq - first.latestSeq);
}

function projectActivityIconHtml(category, specialType = '')
{
    if (specialType === 'gedcom-import' || specialType === 'ggboard-import') return icon.importOutline;
    if (specialType === 'tree-geneograph-sync') return icon.sync;
    const key = PROJECT_ACTIVITY_CATEGORY_META[category]?.iconKey || 'clock';
    return icon[key] || icon.clock;
}

function projectActivityTone(category, specialType = '')
{
    if (specialType === 'gedcom-import') return 'files';
    if (specialType === 'tree-geneograph-sync' || specialType === 'ggboard-import') return 'boards';
    return PROJECT_ACTIVITY_CATEGORY_META[category]?.tone || 'people';
}

function formatActivitySingleTitle(category, action)
{
    const key = PROJECT_ACTIVITY_CATEGORY_KEYS[category];
    return key && PROJECT_ACTIVITY_CATALOG[category]?.includes(action)
        ? i18nT(`projects:activity.titles.${key}.${action}`)
        : i18nT('projects:activity.titles.projectUpdated');
}

const PROJECT_ACTIVITY_VERBS = Object.freeze(['added', 'created', 'updated', 'renamed', 'linked', 'unlinked', 'merged', 'duplicated', 'imported', 'deleted']);

function formatActivityActionVerb(action, items)
{
    return i18nT(`projects:activity.verbs.${PROJECT_ACTIVITY_VERBS.includes(action) ? action : 'updated'}`, { items });
}

function formatActivityGroupCopy(group)
{
    const tone = projectActivityTone(group.category, group.specialType);
    const iconSvg = projectActivityIconHtml(group.category, group.specialType);

    if (group.isSpecial)
    {
        if (group.specialType === 'gedcom-import')
        {
            const count = group.meta?.peopleCount;
            const summary = Number.isFinite(count)
                ? i18nT('projects:activity.gedcom.imported', { items: projectActivityCategoryLabel('person', count) })
                : i18nT('projects:activity.gedcom.viewReport');
            return {
                title: i18nT('projects:activity.gedcom.title'),
                detail: group.available ? summary : `${summary} · ${i18nT('projects:activity.unavailable')}`,
                module: group.module,
                tone,
                iconSvg,
                isExpandable: false,
                isClickable: group.available,
                available: group.available
            };
        }
        if (group.specialType === 'tree-geneograph-sync')
        {
            const dir = group.meta?.direction;
            const title = i18nT(dir === 'tree-to-board' ? 'projects:activity.sync.treeToBoard'
                : dir === 'board-to-tree' ? 'projects:activity.sync.boardToTree'
                : 'projects:activity.sync.both');
            const detail = group.label || i18nT('projects:activity.sync.open');
            return {
                title,
                detail: group.available ? detail : `${detail} · ${i18nT('projects:activity.deleted')}`,
                module: group.module,
                tone,
                iconSvg,
                isExpandable: false,
                isClickable: group.available,
                available: group.available
            };
        }
        if (group.specialType === 'ggboard-import')
        {
            const detail = group.label || i18nT('projects:activity.boardImport.fallback');
            return {
                title: i18nT('projects:activity.titles.board.imported'),
                detail: group.available ? detail : `${detail} · ${i18nT('projects:activity.deleted')}`,
                module: group.module,
                tone,
                iconSvg,
                isExpandable: false,
                isClickable: group.available,
                available: group.available
            };
        }
    }

    if (group.count <= 1)
    {
        const single = group.items[0];
        const title = formatActivitySingleTitle(group.category, group.action);
        const label = single?.label || '';
        const deleted = i18nT('projects:activity.deleted');
        const detail = single?.available ? label : (label ? `${label} · ${deleted}` : deleted);
        return {
            title,
            detail,
            module: group.module,
            tone,
            iconSvg,
            isExpandable: false,
            isClickable: Boolean(single?.available),
            available: Boolean(single?.available)
        };
    }

    const itemsPhrase = projectActivityCategoryLabel(group.category, group.count);
    const title = formatActivityActionVerb(group.action, itemsPhrase);
    const previewNames = group.items.slice(0, 2).map(item => item.label).filter(Boolean).join(', ');
    const moreCount = group.count - 2;
    const detail = moreCount > 0 ? `${previewNames} +${moreCount}` : previewNames;
    return {
        title,
        detail,
        module: group.module,
        tone,
        iconSvg,
        isExpandable: true,
        isClickable: true,
        available: group.items.some(item => item.available)
    };
}

function executeProjectActivityTarget(projectId, targetType, targetId, meta = null)
{
    if (!projectId || !targetType) return false;
    const ensureProject = (moduleName) =>
    {
        if (!state.projectOpen || state.currentProjectId !== projectId || state.activeModule !== moduleName)
            return activateProject(projectId, { moduleName, renderNow: false });
        return true;
    };

    if (targetType === 'project')
    {
        if (!ensureProject('Projects')) return false;
        state.openSide = 'overview';
        render();
        return true;
    }

    const live = resolveActivityLiveRecord(projectId, targetType, targetId);
    if (!live.available) return false;

    if (targetType === 'person')
    {
        if (!ensureProject('People')) return false;
        openPlaceInspectorPerson(targetId);
        return true;
    }
    if (targetType === 'photo')
    {
        if (!ensureProject('Albums')) return false;
        openAlbumsForPhoto(targetId);
        return true;
    }
    if (targetType === 'album')
    {
        if (!ensureProject('Albums')) return false;
        state.activeModule = 'Albums';
        state.albumsView = 'album';
        state.activeAlbumId = targetId;
        state.selectedPhotoId = null;
        state.selectedPhotoIds = [];
        render();
        return true;
    }
    if (targetType === 'archive-file')
    {
        if (!ensureProject('Archive')) return false;
        openFamilyArchiveItem(targetId);
        return true;
    }
    if (targetType === 'archive-folder')
    {
        if (!ensureProject('Archive')) return false;
        openArchiveLocation({ view: 'files', folderId: targetId, search: '', filterPresentation: 'flat', filterScopeFolderId: null });
        return true;
    }
    if (targetType === 'source')
    {
        if (!ensureProject('Archive')) return false;
        state.activeModule = 'Archive';
        state.archiveView = 'sources';
        state.archiveSelectedSourceId = targetId;
        state.archiveInspectorCollapsed = false;
        render();
        return true;
    }
    if (targetType === 'note')
    {
        if (!ensureProject('Notes')) return false;
        openCentralNoteFromContext(targetId);
        return true;
    }
    if (targetType === 'note-collection')
    {
        if (!ensureProject('Notes')) return false;
        state.activeModule = 'Notes';
        state.notesView = 'collection';
        state.notesActiveCollectionId = targetId;
        state.selectedNoteId = null;
        render();
        return true;
    }
    if (targetType === 'place')
    {
        if (!ensureProject('Places')) return false;
        selectPlace(targetId, { source: 'activity', focusMap: true });
        render();
        return true;
    }
    if (targetType === 'board')
    {
        if (!ensureProject('Geneograph')) return false;
        openGeneographBoard(targetId);
        return true;
    }
    if (targetType === 'board-collection')
    {
        if (!ensureProject('Geneograph')) return false;
        state.activeModule = 'Geneograph';
        state.geneoView = 'home';
        state.geneoActiveCollectionId = targetId;
        render();
        return true;
    }
    return false;
}

function executeProjectActivityAction(group, childIndex = null)
{
    if (!group || !group.projectId) return false;
    if (!(sampleData.projects || []).some(project => project && project.id === group.projectId)) return false;

    if (group.isSpecial)
    {
        if (group.specialType === 'gedcom-import')
        {
            if (typeof gedcomImportReports === 'undefined' || !gedcomImportReports.has(group.projectId)) return false;
            if (!state.projectOpen || state.currentProjectId !== group.projectId)
                activateProject(group.projectId, { moduleName: 'Projects' });
            showGedcomImportResult(gedcomImportReports.get(group.projectId));
            return true;
        }
        if (group.specialType === 'ggboard-import')
        {
            const boardId = group.boardId || group.targetId;
            return executeProjectActivityTarget(group.projectId, 'board', boardId);
        }
        if (group.specialType === 'tree-geneograph-sync')
        {
            if (group.meta?.direction === 'board-to-tree')
            {
                if (!state.projectOpen || state.currentProjectId !== group.projectId || state.activeModule !== 'Family Tree')
                    activateProject(group.projectId, { moduleName: 'Family Tree' });
                return true;
            }
            const boardId = group.boardId || group.targetId;
            if (boardId) return executeProjectActivityTarget(group.projectId, 'board', boardId);
            if (!state.projectOpen || state.currentProjectId !== group.projectId || state.activeModule !== 'Geneograph')
                activateProject(group.projectId, { moduleName: 'Geneograph' });
            return true;
        }
        return false;
    }

    if (childIndex !== null && childIndex >= 0 && childIndex < group.items.length)
    {
        const child = group.items[childIndex];
        if (!child.available) return false;
        return executeProjectActivityTarget(group.projectId, child.targetType, child.targetId);
    }

    if (group.count === 1)
    {
        const single = group.items[0];
        if (!single || !single.available) return false;
        return executeProjectActivityTarget(group.projectId, single.targetType, single.targetId);
    }

    // Startup compact multi-item group opens the owning module directly.
    navigateToProjectModule(group.projectId, group.module || 'Projects');
    return true;
}
