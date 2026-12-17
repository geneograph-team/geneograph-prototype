const publishTypes = [
    { id: 'report', title: 'Family report', label: 'Report', desc: 'Create a readable person, branch, ancestor, or descendant report.', formats: ['PDF', 'DOCX later', 'HTML later'], best: 'Narrative family history with sources and notes.' },
    { id: 'chart', title: 'Family chart', label: 'Chart', desc: 'Create a visual ancestor, descendant, fan, or tree snapshot.', formats: ['PDF', 'PNG', 'SVG later'], best: 'Printable visual overview for relatives.' },
    { id: 'export', title: 'Data export', label: 'Export', desc: 'Prepare a structured data package for backup or sharing.', formats: ['GEDCOM', 'GEDZip later', 'Media package later'], best: 'Moving data between genealogy tools.' }
];

function getProjectPublishDrafts(projectId = currentProjectId())
{
    if (!projectId) return [];
    return (sampleData.publishDrafts || []).filter(draft =>
        draft.projectId === projectId
    );
}

function getPublishDraft(draftId, projectId = currentProjectId())
{
    return getProjectPublishDrafts(projectId).find(draft => draft.id === draftId) || null;
}

function publishProjectPeople()
{
    return getPeople(currentProjectId());
}

function publishFocusPerson()
{
    const people = publishProjectPeople();
    const selected = people.find(person => person.id === state.publishFocusPersonId);
    return selected || people[0] || null;
}

function publishTypeNeedsPeople(typeId)
{
    return typeId === 'report' || typeId === 'chart';
}

