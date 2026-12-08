// Session-only, project-scoped Recent activity recorder, daily grouper, and safe action router.
const PROJECT_ACTIVITY_CATALOG = Object.freeze({
    project: Object.freeze(['created', 'renamed']),
    person: Object.freeze(['added', 'updated', 'deleted']),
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

const PROJECT_ACTIVITY_RU_UNITS = Object.freeze({
    project: Object.freeze({ one: 'проект', few: 'проекта', many: 'проектов', other: 'проекта' }),
    person: Object.freeze({ one: 'человек', few: 'человека', many: 'человек', other: 'человека' }),
    photo: Object.freeze({ one: 'фотография', few: 'фотографии', many: 'фотографий', other: 'фотографии' }),
    album: Object.freeze({ one: 'альбом', few: 'альбома', many: 'альбомов', other: 'альбома' }),
    'archive-file': Object.freeze({ one: 'файл архива', few: 'файла архива', many: 'файлов архива', other: 'файла архива' }),
    'archive-folder': Object.freeze({ one: 'папка архива', few: 'папки архива', many: 'папок архива', other: 'папки архива' }),
    source: Object.freeze({ one: 'источник', few: 'источника', many: 'источников', other: 'источника' }),
    note: Object.freeze({ one: 'заметка', few: 'заметки', many: 'заметок', other: 'заметки' }),
    'note-collection': Object.freeze({ one: 'коллекция заметок', few: 'коллекции заметок', many: 'коллекций заметок', other: 'коллекции заметок' }),
    place: Object.freeze({ one: 'место', few: 'места', many: 'мест', other: 'места' }),
    board: Object.freeze({ one: 'холст', few: 'холста', many: 'холстов', other: 'холста' }),
    'board-collection': Object.freeze({ one: 'коллекция холстов', few: 'коллекции холстов', many: 'коллекций холстов', other: 'коллекции холстов' })
});

const PROJECT_ACTIVITY_EN_UNITS = Object.freeze({
    project: ['project', 'projects'],
    person: ['person', 'people'],
    photo: ['photo', 'photos'],
    album: ['album', 'albums'],
    'archive-file': ['archive file', 'archive files'],
    'archive-folder': ['archive folder', 'archive folders'],
    source: ['source', 'sources'],
    note: ['note', 'notes'],
    'note-collection': ['note collection', 'note collections'],
    place: ['place', 'places'],
    board: ['board', 'boards'],
    'board-collection': ['board collection', 'board collections']
});

// Capture the authored sample project labels before session edits.
const projectActivitySampleProjectNames = new Map(
    (typeof sampleData === 'undefined' ? [] : sampleData.projects || [])
        .filter(project => project.id === 'p1').map(project => [project.id, project.name]));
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
        const labelKey = person.meta?.placeholderRole === 'father' ? 'Unknown father' : 'Unnamed person';
        return { name: labelKey, labelKey };
    }
    const name = typeof formatPersonFullName === 'function'
        ? formatPersonFullName(person) : [names.first, names.middle, names.last].filter(Boolean).join(' ').trim();
    return { name, labelKey: '' };
}

function projectActivityCategoryLabel(category, count)
{
    if (typeof state !== 'undefined' && state?.language === 'ru')
    {
        const forms = PROJECT_ACTIVITY_RU_UNITS[category] || PROJECT_ACTIVITY_RU_UNITS.person;
        const rule = typeof RU_PLURAL_RULES_FORMATTER !== 'undefined'
            ? RU_PLURAL_RULES_FORMATTER.select(count)
            : (count % 10 === 1 && count % 100 !== 11 ? 'one'
                : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'few' : 'many');
        return count + ' ' + (forms[rule] || forms.many);
    }
    const [singular, plural] = PROJECT_ACTIVITY_EN_UNITS[category] || ['item', 'items'];
    return count + ' ' + (count === 1 ? singular : plural);
}

function projectActivityDisplayLabel(label, provenance)
{
    // Only authored sample translations are eligible for sample activity.
    // Session labels are user content, even when they match a UI key.
    if (provenance === 'sample' && state.language === 'ru'
        && Object.hasOwn(RU_DATA, label))
        return RU_DATA[label];
    return label;
}

function projectActivityProjectName(projectId, name)
{
    return projectActivityDisplayLabel(name,
        projectActivitySampleProjectNames.get(projectId) === name ? 'sample' : 'session');
}

function resolveActivityLiveRecord(projectId, targetType, targetId)
{
    if (!projectId || !targetType || !targetId || typeof sampleData === 'undefined')
        return { available: false, name: '' };

    const byProject = list => (list || []).find(item => item && item.id === targetId && item.projectId === projectId);
    if (targetType === 'project')
    {
        const project = (sampleData.projects || []).find(item => item && item.id === targetId);
        return project ? { available: true, name: project.name || project.id } : { available: false, name: '' };
    }
    if (targetType === 'person')
    {
        const person = byProject(sampleData.people);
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
        return photo ? { available: true, name: photo.title || photo.filename || photo.id } : { available: false, name: '' };
    }
    if (targetType === 'album')
    {
        const album = byProject(sampleData.albums);
        return album ? { available: true, name: album.name || album.title || album.id } : { available: false, name: '' };
    }
    if (targetType === 'archive-file')
    {
        const file = (sampleData.archiveFiles || []).find(item =>
            item && !item.deleted && item.id === targetId && item.projectId === projectId);
        return file ? { available: true, name: file.name || file.title || file.id } : { available: false, name: '' };
    }
    if (targetType === 'archive-folder')
    {
        const folder = byProject(sampleData.archiveFolders);
        return folder ? { available: true, name: folder.name || folder.title || folder.id } : { available: false, name: '' };
    }
    if (targetType === 'source')
    {
        const source = byProject(sampleData.sources);
        return source ? { available: true, name: source.title || source.name || source.citation || source.id } : { available: false, name: '' };
    }
    if (targetType === 'note')
    {
        const note = byProject(sampleData.notes);
        return note ? { available: true, name: note.title || 'Untitled note',
            labelKey: note.title ? '' : 'Untitled note' } : { available: false, name: '' };
    }
    if (targetType === 'note-collection')
    {
        const collection = byProject(sampleData.noteCollections);
        return collection ? { available: true, name: collection.name || collection.id } : { available: false, name: '' };
    }
    if (targetType === 'place')
    {
        const place = byProject(sampleData.places);
        return place ? { available: true, name: place.name || place.id } : { available: false, name: '' };
    }
    if (targetType === 'board')
    {
        const board = byProject(sampleData.boards);
        return board ? { available: true, name: board.title || board.name || board.id } : { available: false, name: '' };
    }
    if (targetType === 'board-collection')
    {
        const collection = byProject(sampleData.boardCollections);
        return collection ? { available: true, name: collection.name || collection.id } : { available: false, name: '' };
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
    const generatedLabel = ['Unknown father', 'Unnamed person', 'Untitled note'].includes(snapshotKey)
        && snapshot === snapshotKey;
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
                    rawLabel === event.labelSnapshot ? event.provenance : 'session');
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
        const label = labelKey ? t(labelKey)
            : live.displayName || (rawLabel ? projectActivityDisplayLabel(rawLabel,
                rawLabel === event.labelSnapshot ? event.provenance : 'session') : t('Untitled item'));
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
    const titles = {
        project: { created: 'Project created', renamed: 'Project renamed' },
        person: { added: 'Person added', updated: 'Person updated', deleted: 'Person deleted' },
        photo: { added: 'Photo added', updated: 'Photo updated', linked: 'Photo linked', unlinked: 'Photo unlinked', deleted: 'Photo deleted' },
        album: { created: 'Album created', renamed: 'Album renamed', deleted: 'Album deleted' },
        'archive-file': { added: 'Archive file added', updated: 'Archive file updated', linked: 'Archive file linked', unlinked: 'Archive file unlinked', deleted: 'Archive file deleted' },
        'archive-folder': { created: 'Archive folder created', renamed: 'Archive folder renamed', deleted: 'Archive folder deleted' },
        source: { created: 'Source created', updated: 'Source updated', linked: 'Source linked', unlinked: 'Source unlinked', deleted: 'Source deleted' },
        note: { created: 'Note created', updated: 'Note updated', linked: 'Note linked', unlinked: 'Note unlinked', deleted: 'Note deleted' },
        'note-collection': { created: 'Note collection created', renamed: 'Note collection renamed', deleted: 'Note collection deleted' },
        place: { added: 'Place added', updated: 'Place updated', merged: 'Place merged', deleted: 'Place deleted' },
        board: { created: 'Board created', updated: 'Board updated', imported: 'Board imported', duplicated: 'Board duplicated', renamed: 'Board renamed', deleted: 'Board deleted' },
        'board-collection': { created: 'Board collection created', renamed: 'Board collection renamed', deleted: 'Board collection deleted' }
    };
    return t(titles[category]?.[action] || 'Project updated');
}

function formatActivityActionVerb(action)
{
    const verbs = {
        added: 'Added: {items}',
        created: 'Created: {items}',
        updated: 'Updated: {items}',
        renamed: 'Renamed: {items}',
        linked: 'Linked: {items}',
        unlinked: 'Unlinked: {items}',
        merged: 'Merged: {items}',
        duplicated: 'Duplicated: {items}',
        imported: 'Imported: {items}',
        deleted: 'Deleted: {items}'
    };
    return verbs[action] || 'Updated: {items}';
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
                ? t('Imported {count}').replace('{count}', projectActivityCategoryLabel('person', count))
                : t('View GEDCOM import report');
            return {
                title: t('GEDCOM imported'),
                detail: group.available ? summary : `${summary} · ${t('Unavailable')}`,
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
            const title = dir === 'tree-to-board' ? t('Tree synced to board')
                : dir === 'board-to-tree' ? t('Board synced to Tree')
                : t('Tree and Geneograph synced');
            const detail = group.label || t('Open synced view');
            return {
                title,
                detail: group.available ? detail : `${detail} · ${t('Deleted')}`,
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
            const detail = group.label || t('Imported board');
            return {
                title: t('Board imported'),
                detail: group.available ? detail : `${detail} · ${t('Deleted')}`,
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
        const detail = single?.available ? label : (label ? `${label} · ${t('Deleted')}` : t('Deleted'));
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
    const title = t(formatActivityActionVerb(group.action)).replace('{items}', itemsPhrase);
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
