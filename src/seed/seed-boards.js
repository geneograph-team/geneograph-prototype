const geneoSeedBoardEntries = window.GENEO_SEED_BOARD_ASSETS || [];
const geneoSeedBoardIds = new Set();
sampleData.boards = geneoSeedBoardEntries.map(entry =>
{
    const payload = validateGeneographBoardFile(entry.payload);
    if (!entry.id || geneoSeedBoardIds.has(entry.id) || !entry.createdAt || !entry.modifiedAt
        || payload.sourceProjectId !== entry.projectId
        || !sampleData.projects.some(project => project.id === entry.projectId))
        throw new Error('The seeded Geneograph board has invalid project or board identifiers.');
    geneoSeedBoardIds.add(entry.id);
    const diagram = structuredClone(payload.board.diagram);
    geneoApplyThemeDefaultsToDiagram(diagram);
    for (const node of diagram.nodes)
        if (node.type === 'place') node.placeRef = geneoBoardFilePlaceRef(node.placeRef, entry.projectId);
    return {
        id: entry.id,
        projectId: entry.projectId,
        title: payload.board.title,
        description: payload.board.description,
        collectionIds: ['board-col-research-theory'],
        // The entry's own dates match the sample activity; exportedAt is only when the file was made.
        createdAt: entry.createdAt,
        modifiedAt: entry.modifiedAt,
        favorite: true,
        archived: false,
        thumb: 'tree',
        diagram
    };
});

if (typeof registerBuiltInSampleFieldOriginals === 'function')
{
    registerBuiltInSampleFieldOriginals(sampleData);
}
