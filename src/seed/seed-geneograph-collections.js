sampleData.boardCollections = [
    {
        id:
          'board-col-research-theory',

        projectId:
          'p1',

        name:
          'Research theory',

        description:
          'Canvases for hypotheses, theories and unresolved research questions.'
    },

    {
        id:
          'board-col-tree-design',

        projectId:
          'p1',

        name:
          'Tree design',

        description:
          'Visual family-tree layouts and structural explorations.'
    },

    {
        id:
          'board-col-publication',

        projectId:
          'p1',

        name:
          'Publication',

        description:
          'Layouts and visual material prepared for publication.'
    }
];

if (typeof registerBuiltInSampleFieldOriginals === 'function')
{
    registerBuiltInSampleFieldOriginals(sampleData);
}

