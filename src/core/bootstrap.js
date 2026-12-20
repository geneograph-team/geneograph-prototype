// "Save" in the prototype writes to memory, not durable project storage.
// Track committed edits for the remainder of the browser session. Do not treat
// navigation, filtering, selection or project viewing as edits.
let prototypeSessionHasEdits = false;
let prototypeSessionEditRevision = 0;
let prototypeSessionUnloadListening = false;

function markPrototypeSessionEdited(projectId, domains, { placeReferences = true } = {})
{
    finishPrototypeSessionEdit(() => invalidateProjectReadModel(projectId, domains),
        placeReferences ? (domains?.length ? [projectId] : null) : []);
}

function recordProjectMutation(changes, projectId, ...domains)
{
    if (!changes.has(projectId)) changes.set(projectId, new Set());
    for (const domain of domains) changes.get(projectId).add(domain);
}

function markPrototypeProjectsEdited(changes, { placeReferences = true } = {})
{
    if (!changes.size) return;
    if (changes.size === 1)
    {
        const [[projectId, domains]] = changes;
        markPrototypeSessionEdited(projectId, [...domains], { placeReferences });
        return;
    }
    finishPrototypeSessionEdit(() =>
    {
        if (changes.has(undefined) || changes.has(null) || changes.has(''))
            invalidateProjectReadModel();
        else
            for (const [projectId, domains] of changes)
                invalidateProjectReadModel(projectId, [...domains]);
    }, placeReferences ? [...changes.keys()] : []);
}

// Typed links between project records are cleaned in one place: after every committed edit,
// a link whose end no longer resolves in its project is removed. An event end also resolves
// while its timeline row is only off for a while.
const PROJECT_LINK_COLLECTIONS = Object.freeze({
    person: 'people', family: 'families', place: 'places', event: 'events', photo: 'media',
    album: 'albums', archiveFile: 'archiveFiles', source: 'sources', note: 'notes', board: 'boards'
});

function pruneDanglingProjectLinks()
{
    const links = sampleData.links;
    if (!Array.isArray(links) || !links.length) return false;
    const owners = new Map();
    const ownerOf = (type, id) =>
    {
        const key = PROJECT_LINK_COLLECTIONS[type];
        if (!key) return undefined;
        if (!owners.has(key))
        {
            const ids = new Map((sampleData[key] || []).map(record => [record.id, record.projectId]));
            if (key === 'events' && typeof derivedEventIdentities === 'function')
                for (const [eventId, projectId] of derivedEventIdentities()) if (!ids.has(eventId)) ids.set(eventId, projectId);
            owners.set(key, ids);
        }
        return owners.get(key).get(id);
    };
    const kept = links.filter(link => ['from', 'to'].every(end =>
        ownerOf(link[end + 'Type'], link[end + 'Id']) === link.projectId));
    if (kept.length === links.length) return false;
    sampleData.links = kept;
    return true;
}

function finishPrototypeSessionEdit(invalidate, placeProjects)
{
    prototypeSessionEditRevision++;
    pruneDanglingProjectLinks();
    invalidate();
    if (!placeProjects || placeProjects.length)
        invalidateLinkedPlaceDismissals(placeProjects?.every(Boolean) ? placeProjects : null);
    if (prototypeSessionHasEdits) return;
    prototypeSessionHasEdits = true;
    updatePrototypeSessionUnloadGuard();
}

function prototypeSessionBeforeUnload(event)
{
    if (!prototypeSessionHasEdits && !projectSettingsHasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
}

function updatePrototypeSessionUnloadGuard()
{
    const shouldListen = prototypeSessionHasEdits || projectSettingsHasUnsavedChanges();
    if (shouldListen === prototypeSessionUnloadListening) return;
    prototypeSessionUnloadListening = shouldListen;
    window[shouldListen ? 'addEventListener' : 'removeEventListener'](
        'beforeunload', prototypeSessionBeforeUnload
    );
}

document.addEventListener('keydown', event =>
{
    if (event.key !== 'Escape') return;
    if (state.activeModule === 'Places' && placesMapRuntime.mode !== 'browse')
    {
        cancelPlacesMapEditing();
        return;
    }
    if (state.activeModule === 'Places' && state.placesMapInfoExpanded)
    {
        state.placesMapInfoExpanded = false;
        const panel = document.querySelector('#placesMapInfoPanel');
        const button = document.querySelector('#placesMapInfoToggle');
        if (panel) panel.hidden = true;
        button?.setAttribute('aria-expanded', 'false');
        return;
    }
    closeModal();
    closeMenu();
    if (
        state.activeModule === 'People'
        && state.peopleView === 'directory'
        && state.peopleSelectedIds.length
    )
    {
        clearPeopleSelection();
        renderPeople();
    }
});
main.addEventListener('click', e =>
{
    const personPhotoEdit = e.target.closest('[data-person-photo-edit]');
    if (personPhotoEdit)
    {
        e.preventDefault();
        openPersonPhotoPicker(personPhotoEdit.dataset.personPhotoEdit);
        return;
    }

});

startModuleToolbarFitting();
startSidePanels();
render();
maybeOpenGeneoWelcome();
startGeneoSupportCard();
