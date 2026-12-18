// GEDCOM import: validates and publishes a mapped draft as a new project.

function commitGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return commitGedcomImportWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'gedcomCommit', () => commitGedcomImportWithDiagnosticsBody(...args));
}

function commitGedcomImportWithDiagnosticsBody(draft, report = gedcomImportReport(draft))
{
    const projectId = draft.project.id;
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Projects');
    if (trace)
    {
        appPerf.count(trace, 'projectPeople', draft.records.people.length);
        appPerf.count(trace, 'projectFamilies', draft.records.families.length);
    }
    const previous = { projects: sampleData.projects, activity: sampleData.activity };
    const next = {
        projects: [...sampleData.projects, draft.project],
        activity: [...(sampleData.activity || []), {
            id: `gedcom-import:${projectId}`,
            projectId,
            special: true,
            type: 'gedcom-import',
            category: 'project',
            action: 'imported',
            module: 'Family Tree',
            targetId: projectId,
            targetType: 'project',
            labelSnapshot: draft.project.name,
            meta: { peopleCount: draft.records.people.length },
            occurredAt: new Date().toISOString(),
            provenance: 'session'
        }]
    };
    const previousState = { ...state, treeProjectViews: structuredClone(state.treeProjectViews) };
    let previousContinuation;
    try { previousContinuation = localStorage.getItem(PROJECT_CONTINUATION_STORAGE_KEY); }
    catch (_error) {}
    for (const [key, records] of Object.entries(draft.records))
    {
        previous[key] = sampleData[key];
        next[key] = [...(sampleData[key] || []), ...records];
    }
    try
    {
        Object.assign(sampleData, next);
        gedcomImportReports.set(projectId, report);
        for (const [id, blob] of draft.attachmentAssets) archiveDocumentBytes.set(id, blob);
        const activate = () => activateProject(projectId, { moduleName: 'Family Tree' });
        const activated = withoutProjectReadModelRetention(activate);
        if (!activated) throw new Error('Project activation failed');
    }
    catch (error)
    {
        const viewChanged = state.currentProjectId !== previousState.currentProjectId
            || state.activeModule !== previousState.activeModule;
        for (const id of draft.attachmentAssets.keys()) archiveDocumentBytes.delete(id);
        gedcomImportReports.delete(projectId);
        Object.assign(sampleData, previous);
        Object.assign(state, previousState);
        disposeProjectReadModel();
        setProjectReadModelActive(state.projectOpen ? state.currentProjectId : null);
        try
        {
            if (previousContinuation === null) localStorage.removeItem(PROJECT_CONTINUATION_STORAGE_KEY);
            else if (previousContinuation !== undefined)
                localStorage.setItem(PROJECT_CONTINUATION_STORAGE_KEY, previousContinuation);
        }
        catch (_error) {}
        if (viewChanged)
        {
            const openerId = modalReturnFocus?.id;
            render();
            if (openerId && !modalReturnFocus?.isConnected)
                modalReturnFocus = document.getElementById(openerId);
        }
        throw error;
    }
    markPrototypeSessionEdited();
    setProjectReadModelActive(projectId);
}

// Applies photos downloaded after import (#1047). The draft is the same file
// mapped again with every staged photo, so its photo records, archive files,
// Imported album and primary photos replace the project's own in one step.
// While the result dialog is open nothing else can edit those records; place
// matching may still run, so people, places and evidence stay untouched.
function commitGedcomPhotoAttachments(draft, report)
{
    const projectId = draft.project.id;
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project || gedcomImportReports.get(projectId) !== report)
        throw new Error('The imported project is no longer open for photo downloads.');
    const own = record => record.projectId === projectId;
    const people = new Map(sampleData.people.filter(own).map(person => [person.id, person]));
    if (draft.records.people.length !== people.size || draft.records.people.some(person => !people.has(person.id)))
        throw new Error('The mapped GEDCOM people no longer match the imported project.');
    const liveMedia = sampleData.media.filter(own);
    const liveFiles = sampleData.archiveFiles.filter(own);
    // Records that are already in the project keep their ids; new ones take the next free number.
    const nextId = (records, kind) =>
    {
        const prefix = projectId + '-' + kind + '-';
        let number = Math.max(0, ...records.map(record => Number(record.id.slice(prefix.length)) || 0));
        return () => prefix + ++number;
    };
    const ids = new Map();
    const nextPhotoId = nextId(liveMedia, 'photo');
    const photoIdBySrc = new Map(liveMedia.map(photo => [photo.src, photo.id]));
    for (const photo of draft.records.media) ids.set(photo.id, photoIdBySrc.get(photo.src) || nextPhotoId());
    const nextFileId = nextId(liveFiles, 'archive');
    const fileIdByAsset = new Map(liveFiles.map(file => [archiveDocumentBytes.get(file.id), file.id]));
    for (const file of draft.records.archiveFiles)
        ids.set(file.id, fileIdByAsset.get(draft.attachmentAssets.get(file.id)) || nextFileId());
    const media = draft.records.media.map(photo => ({ ...photo, id: ids.get(photo.id) }));
    const archiveFiles = draft.records.archiveFiles.map(file => ({ ...file, id: ids.get(file.id) }));
    const assets = new Map([...draft.attachmentAssets].map(([id, asset]) => [ids.get(id), asset]));

    const photoFields = ['primaryPhotoId', 'primaryPhotoCrop'];
    const previous = { media: sampleData.media, archiveFiles: sampleData.archiveFiles, albums: sampleData.albums };
    const previousPeople = [...people.values()].map(person =>
        [person, photoFields.map(field => [field, Object.hasOwn(person, field), person[field]])]);
    const previousAssets = new Map(liveFiles.map(file => [file.id, archiveDocumentBytes.get(file.id)]));
    const previousReport = { ...report };
    try
    {
        Object.assign(sampleData, {
            media: [...sampleData.media.filter(record => !own(record)), ...media],
            archiveFiles: [...sampleData.archiveFiles.filter(record => !own(record)), ...archiveFiles],
            albums: [...sampleData.albums.filter(record => !own(record)), ...draft.records.albums]
        });
        for (const mapped of draft.records.people)
        {
            const person = people.get(mapped.id);
            for (const field of photoFields)
            {
                if (!Object.hasOwn(mapped, field)) delete person[field];
                else person[field] = field === 'primaryPhotoId' && mapped[field] ? ids.get(mapped[field]) : mapped[field];
            }
        }
        for (const id of previousAssets.keys()) archiveDocumentBytes.delete(id);
        for (const [id, asset] of assets) archiveDocumentBytes.set(id, asset);
        Object.assign(report, gedcomImportAttachmentOutcome(draft));
        markPrototypeSessionEdited(projectId, ['media', 'albums', 'archive', 'people'], { placeReferences: false });
    }
    catch (error)
    {
        Object.assign(sampleData, previous);
        for (const [person, fields] of previousPeople)
            for (const [field, had, value] of fields)
            {
                if (had) person[field] = value;
                else delete person[field];
            }
        for (const id of assets.keys()) archiveDocumentBytes.delete(id);
        for (const [id, asset] of previousAssets) archiveDocumentBytes.set(id, asset);
        for (const key of Object.keys(report)) delete report[key];
        Object.assign(report, previousReport);
        throw error;
    }
}

const gedcomImportReports = new Map();

// Automatic import matching has its own conservative evidence gate. Manual
// autocomplete and saved names retain their existing behavior.
