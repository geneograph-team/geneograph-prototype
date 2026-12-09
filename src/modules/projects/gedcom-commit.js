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
            title: 'GEDCOM imported',
            detail: 'View GEDCOM import report',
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

const gedcomImportReports = new Map();

// Automatic import matching has its own conservative evidence gate. Manual
// autocomplete and saved names retain their existing behavior.
