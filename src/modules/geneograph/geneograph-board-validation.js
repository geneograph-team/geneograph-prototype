// Geneograph seed validation: board collections, boards, assets, nodes and connections.

function validateSampleGeneographBoardFields(sampleBoard)
{
    const { boardCheck, board } = sampleBoard;
    const {
        warn,
        projectIds
    } = boardCheck;
    if (
        !projectIds.has(
            board.projectId
        )
    )
    {
        warn(
            `Board ${
                board.id
            } points to missing project ${
                board.projectId
            }`
        );
    }
    if (
        typeof board.archived
        !== 'boolean'
    )
    {
        warn(
            `Board ${
                board.id
            } has an invalid archived state`
        );
    }
    (
        board.collectionIds
      || []
    ).forEach(collectionId =>
    {
        const collection =
            getBoardCollection(
                collectionId,
                {
                    projectId:
              board.projectId
                }
            );

        if (!collection)
        {
            warn(
                `Board ${
                    board.id
                } points to invalid collection ${
                    collectionId
                }`
            );
        }
    });
    Object.assign(sampleBoard, { warn });
}

function validateSampleGeneographBoardCanvas(sampleBoard)
{
    const { board, warn, diagram } = sampleBoard;

    if (!isCanonicalGeneoPaint(diagram.canvas?.backgroundPaint, { mustBeEnabled: true, fixedOpacity: 100 }))
    {
        warn(`Board ${board.id} has an invalid canvas background paint`);
    }

    const peopleIds =
        new Set();
    const nodeIds =
        new Set();
    const familyIds =
        new Set();
    Object.assign(sampleBoard, { peopleIds, nodeIds, familyIds });
}

function validateSampleGeneographBoardPeople(sampleBoard)
{
    const { board, warn, diagram, peopleIds } = sampleBoard;

    diagram.people
        .forEach(person =>
        {
            if (
                !person.id
          || peopleIds.has(person.id)
            )
            {
                warn(
                    `Board ${board.id} has a duplicate or missing person ID`
                );
            }
            peopleIds.add(person.id);

            if (
                person.treePersonId
          && !(sampleData.people || [])
              .some(treePerson =>
                  treePerson.id === person.treePersonId
              && treePerson.projectId === board.projectId
              )
            )
            {
                warn(
                    `Board person ${person.id} has an invalid Family Tree link`
                );
            }
        });
}

function validateSampleGeneographBoardNodes(sampleBoard)
{
    const { board, warn, diagram, peopleIds, nodeIds } = sampleBoard;

    diagram.nodes
        .forEach(node =>
        {
            if (
                !node.id
          || nodeIds.has(node.id)
          || !GENEO_NODE_TYPES.has(node.type)
            )
            {
                warn(
                    `Board ${board.id} has an invalid node`
                );
            }
            nodeIds.add(node.id);

            (node.type === 'image' ? ['stroke', 'text'] : ['fill', 'stroke', 'text']).forEach(property =>
            {
                if (!isCanonicalGeneoPaint(node.appearance?.[property], { mustBeEnabled: property === 'text' }))
                {
                    warn(`Node ${node.id} has an invalid ${property} paint`);
                }
            });
            if (!['solid', 'dashed'].includes(node.appearance?.strokePattern))
            {
                warn(`Node ${node.id} has an invalid stroke pattern`);
            }
            if (
                !Number.isInteger(node.appearance?.strokeWidth)
          || node.appearance.strokeWidth < GENEO_STROKE_WIDTH_MIN
          || node.appearance.strokeWidth > GENEO_STROKE_WIDTH_MAX
            )
            {
                warn(`Node ${node.id} has an invalid stroke width`);
            }

            if (
                node.type === 'person'
          && !peopleIds.has(node.personId)
            )
            {
                warn(
                    `Person node ${node.id} points to a missing board person`
                );
            }
            if (
                node.type === 'person'
          && !['auto', 'manual'].includes(
              node.personCard?.heightMode
          )
            )
            {
                warn(
                    `Person node ${node.id} has an invalid height mode`
                );
            }
            if (
                node.type === 'shape'
          && !GENEO_SHAPE_KINDS.some(shape => shape.id === node.shapeKind)
            )
            {
                warn(`Shape node ${node.id} has an invalid shape kind`);
            }
            if (
                ['shape', 'image', 'place', 'panel', 'sticky', 'text'].includes(node.type)
          && (
              !Number.isInteger(node.appearance?.cornerRadius)
            || node.appearance.cornerRadius < 0
            || node.appearance.cornerRadius > 32
          )
            )
            {
                warn(`${node.type} node ${node.id} has an invalid corner radius`);
            }
            if (node.type === 'image' && (!Number.isInteger(node.appearance?.imageOpacity)
                || node.appearance.imageOpacity < 0 || node.appearance.imageOpacity > 100))
            {
                warn(`Image node ${node.id} has an invalid opacity`);
            }
            if (['text', 'sticky', 'place'].includes(node.type)
                && (!Number.isInteger(node.appearance?.fontSize)
                    || node.appearance.fontSize < 8 || node.appearance.fontSize > 72))
            {
                warn(`${node.type} node ${node.id} has an invalid font size`);
            }
            if (node.type === 'place' && typeof node.appearance?.showIcon !== 'boolean')
            {
                warn(`Place node ${node.id} has an invalid icon setting`);
            }
            if (
                node.type === 'drawing'
          && (
              !Array.isArray(node.points)
            || node.points.length < 2
            || node.points.some(point =>
                !Number.isFinite(point?.x)
              || !Number.isFinite(point?.y)
              || point.x < 0
              || point.x > 1
              || point.y < 0
              || point.y > 1
            )
          )
            )
            {
                warn(`Drawing node ${node.id} has invalid points`);
            }
            if (node.type === 'place')
            {
                const ref = node.placeRef;
                const projectPlace = ref?.scope === 'project'
                    ? (sampleData.places || []).find(place => place.id === ref.id)
                    : null;
                if (
                    !ref
            || !['project', 'board'].includes(ref.scope)
            || !String(ref.name || '').trim()
            || (ref.scope === 'project' && (
                !projectPlace
              || projectPlace.projectId !== board.projectId
            ))
                )
                {
                    warn(`Place node ${node.id} has an invalid place reference`);
                }
                if (
                    ![
                        'auto',
                        'manual'
                    ].includes(
                        node.placeSizeMode
                    )
                )
                {
                    warn(
                        `Place node ${node.id} has an invalid size mode`
                    );
                }
            }
        });
}

function validateSampleGeneographBoardFamilies(sampleBoard)
{
    const { board, warn, diagram, peopleIds, familyIds } = sampleBoard;

    diagram.families
        .forEach(family =>
        {
            if (
                !family.id
          || familyIds.has(family.id)
            )
            {
                warn(
                    `Board ${board.id} has an invalid family ID`
                );
            }
            familyIds.add(family.id);

            [
                ...(family.partnerIds || []),
                ...(family.children || [])
                    .map(child => child.personId)
            ].forEach(personId =>
            {
                if (!peopleIds.has(personId))
                {
                    warn(
                        `Family ${family.id} points to a missing board person`
                    );
                }
            });
        });
}

function validateSampleGeneographBoardConnections(sampleBoard)
{
    const { board, warn, diagram, nodeIds, familyIds } = sampleBoard;

    if (!isCanonicalGeneoPaint(diagram.connectionDefaults?.line)
        || !Number.isInteger(diagram.connectionDefaults?.width)
        || diagram.connectionDefaults.width < GENEO_STROKE_WIDTH_MIN
        || diagram.connectionDefaults.width > GENEO_STROKE_WIDTH_MAX
        || !GENEO_CONNECTION_PATTERNS.includes(diagram.connectionDefaults?.pattern)
        || !GENEO_CONNECTION_ARROWS.includes(diagram.connectionDefaults?.arrows)
        || !Number.isInteger(diagram.connectionDefaults?.cornerRadius)
        || diagram.connectionDefaults.cornerRadius < 0
        || diagram.connectionDefaults.cornerRadius > 32
        || typeof diagram.connectionDefaults.showRelationshipDates !== 'boolean')
    {
        warn(`Board ${board.id} has invalid connection defaults`);
    }

    const connectionIds =
        new Set();
    const resolvable = geneoResolvableConnectionIds(diagram.connections, nodeIds, familyIds);

    diagram.connections
        .forEach(connection =>
        {
            if (
                !connection.id
          || connectionIds.has(connection.id)
            )
            {
                warn(
                    `Board ${board.id} has an invalid connection ID`
                );
            }
            connectionIds.add(connection.id);

            if (typeof connection.visible !== 'boolean')
                warn(`Connection ${connection.id} has invalid visibility`);

            if (connection.style?.line && !isCanonicalGeneoPaint(connection.style.line))
            {
                warn(`Connection ${connection.id} has an invalid line paint`);
            }
            if (
                connection.style?.width !== undefined && (!Number.isInteger(connection.style.width)
          || connection.style.width < GENEO_STROKE_WIDTH_MIN
          || connection.style.width > GENEO_STROKE_WIDTH_MAX)
            )
            {
                warn(`Connection ${connection.id} has an invalid stroke width`);
            }
            if (connection.style?.pattern !== undefined && !GENEO_CONNECTION_PATTERNS.includes(connection.style.pattern))
            {
                warn(`Connection ${connection.id} has an invalid line pattern`);
            }
            if (connection.style?.arrows !== undefined && (connection.kind !== 'visual' || !GENEO_CONNECTION_ARROWS.includes(connection.style.arrows)))
                warn(`Connection ${connection.id} has invalid arrowheads`);
            if (connection.style?.cornerRadius !== undefined
                && (!Number.isInteger(connection.style.cornerRadius)
                    || connection.style.cornerRadius < 0 || connection.style.cornerRadius > 32))
                warn(`Connection ${connection.id} has an invalid corner radius`);
            if (connection.showRelationshipDates !== undefined
                && typeof connection.showRelationshipDates !== 'boolean')
                warn(`Connection ${connection.id} has an invalid relationship-date setting`);

            if ((connection.source?.connectionId || connection.target?.connectionId) && !resolvable.has(connection.id))
                warn(`Connection ${connection.id} is attached to a missing line or back to itself`);
            [
                connection.source,
                connection.target
            ].forEach(reference =>
            {
                if (
                    reference?.nodeId
            && !nodeIds.has(reference.nodeId)
                )
                {
                    warn(
                        `Connection ${connection.id} points to a missing node`
                    );
                }
                if (
                    reference?.familyId
            && !familyIds.has(reference.familyId)
                )
                {
                    warn(
                        `Connection ${connection.id} points to a missing family`
                    );
                }
            });
        });
}

function validateSampleGeneographBoard(boardCheck, board)
{
    const sampleBoard = { boardCheck, board };
    validateSampleGeneographBoardFields(sampleBoard);
    const { warn } = sampleBoard;

    const diagram =
        board.diagram;

    if (
        !diagram
      || !Array.isArray(diagram.people)
      || !Array.isArray(diagram.families)
      || !Array.isArray(diagram.nodes)
      || !Array.isArray(diagram.connections)
    )
    {
        warn(
            `Board ${board.id} has an invalid diagram`
        );
        return;
    }
    Object.assign(sampleBoard, { diagram });
    validateSampleGeneographBoardCanvas(sampleBoard);
    validateSampleGeneographBoardPeople(sampleBoard);
    validateSampleGeneographBoardNodes(sampleBoard);
    validateSampleGeneographBoardFamilies(sampleBoard);
    validateSampleGeneographBoardConnections(sampleBoard);
}

function validateSampleGeneographCollections(
    warn,
    projectIds
)
{
    const collectionIds =
        new Set();

    (
        sampleData.boardCollections
        || []
    ).forEach(collection =>
    {
        if (!collection.id)
        {
            warn(
                'Board collection is missing an ID'
            );

            return;
        }

        if (
            collectionIds.has(
                collection.id
            )
        )
        {
            warn(
                `Duplicate board collection ID: ${
                    collection.id
                }`
            );
        }

        collectionIds.add(
            collection.id
        );

        if (
            !projectIds.has(
                collection.projectId
            )
        )
        {
            warn(
                `Board collection ${
                    collection.id
                } points to missing project ${
                    collection.projectId
                }`
            );
        }

        if (
            !String(
                collection.name || ''
            ).trim()
        )
        {
            warn(
                `Board collection ${
                    collection.id
                } has no name`
            );
        }
    });

    const boardCheck = { warn, projectIds };
    (
        sampleData.boards
        || []
    ).forEach(board => validateSampleGeneographBoard(boardCheck, board));
}
