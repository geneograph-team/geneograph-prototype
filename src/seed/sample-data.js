const sampleData = {
    projects: [],
    projectContinuation: {
        projectId: 'whiskerfield',
        module: 'Albums',
        openedAt: '2026-12-06T17:35:00Z'
    },
    people: [],
    families: [],
    places: [],
    placeSavedFilters: [],
    placeIssues: [],
    reviewDismissals: [],
    events: [],
    media: [],
    albums: [],
    archiveFolders: [],
    archiveFiles: [],
    sources: [],
    sourceLinks: [],
    notes: [],
    noteCollections: [],
    boards: [],
    boardCollections: [],
    links: []
};

function getPeople(projectId)
{
    return projectId
        ? sampleData.people.filter(person => person.projectId === projectId)
        : [];
}

function getProjectPeopleCount(
    projectId = currentProjectId()
)
{
    if (!projectId)
    {
        return 0;
    }

    return getPeople(
        projectId
    ).length;
}

function formatProjectPeopleCount(projectId)
{
    return i18nT('projects:overview.counts.people', { count: getProjectPeopleCount(projectId) });
}

// Where each person was last found. The position is checked on every read, so adding,
// removing or replacing records needs no reset; a list of thousands is searched once per person.
const personPositions = new Map();

function getPerson(personId)
{
    const people = sampleData.people;
    const known = people[personPositions.get(personId)];
    if (known && known.id === personId) return known;
    const position = people.findIndex(person => person.id === personId);
    if (position < 0) return null;
    personPositions.set(personId, position);
    return people[position];
}

if (typeof registerBuiltInSampleFieldOriginals === 'function')
{
    registerBuiltInSampleFieldOriginals(sampleData);
}

