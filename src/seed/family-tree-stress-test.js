// TEMPORARY INTERNAL FIXTURE — remove before open user testing.
// Issue #446 replaces the synthetic #381 pedigree with a pseudonymized GEDCOM.
const FAMILY_TREE_STRESS_TEST_PROJECT_ID = 'p-family-tree-stress';
const FAMILY_TREE_STRESS_TEST_PERSON_COUNT = 6481;
const FAMILY_TREE_STRESS_TEST_FAMILY_COUNT = 1950;
let familyTreeStressTestLoaded = false;

function familyTreeStressTestIsLoaded(projectId)
{
    return projectId === FAMILY_TREE_STRESS_TEST_PROJECT_ID && familyTreeStressTestLoaded;
}

function buildFamilyTreeStressTestFixture(project, gedcom = FAMILY_TREE_STRESS_TEST_GEDCOM)
{
    const draft = mapGedcomImport(parseGedcomImport(gedcom), project);
    if (draft.errors.length) throw new Error(draft.errors.join('\n'));
    if (draft.records.people.length !== FAMILY_TREE_STRESS_TEST_PERSON_COUNT
        || draft.records.families.length !== FAMILY_TREE_STRESS_TEST_FAMILY_COUNT
        || draft.project.defaultPersonId !== project.defaultPersonId)
        throw new Error('Unexpected technical fixture counts or default person.');
    return draft;
}

// Temporary deterministic board workloads. Reuse bundled image bytes only.
function buildFamilyTreeStressTestBoards(draft)
{
    const projectId = draft.project.id;
    const timestamp = draft.project.createdAt;
    const people = draft.records.people;
    const byId = new Map(people.map(person => [person.id, person]));
    const family = draft.records.families.find(item => item.partnerAId && item.partnerBId
        && item.childIds.length >= 2 && item.childIds.length <= 6
        && new Set([item.partnerAId, item.partnerBId, ...item.childIds]).size === item.childIds.length + 2
        && [item.partnerAId, item.partnerBId, ...item.childIds].every(id => byId.has(id)));
    if (!family) throw new Error('Stress board family fixture is unavailable.');
    const members = [family.partnerAId, family.partnerBId, ...family.childIds];
    const memberSet = new Set(members);
    const ordered = [...members.map(id => byId.get(id)), ...people.filter(person => !memberSet.has(person.id))];
    // Fixed metadata for bundled JPEGs, independent of editable Whiskerfield
    // photo records (the assets remain available if those records are deleted).
    const photoAssets = [
        ['silver-portrait.jpg', 1000, 829, 648690],
        ['hartley-desk-2010.jpg', 1600, 1200, 248497],
        ['barnaby-portrait.jpg', 1000, 1202, 263723],
        ['luna-portrait.jpg', 1000, 1014, 225045],
        ['barnaby-daisy-wedding-1994.jpg', 1122, 1402, 328594],
        ['daisy-school-portrait.jpg', 1000, 1500, 192632],
        ['silver-luna-wedding-2023.jpg', 1281, 1600, 499648],
        ['purrington-visit-2008.jpg', 1600, 1090, 206895]
    ];
    const media = photoAssets.map(([filename, width, height, sizeBytes], index) => ({
        id: projectId + '-qa-photo-' + (index + 1), projectId, kind: 'photo',
        title: 'QA image ' + (index + 1), filename, src: './assets/photos/' + filename,
        mimeType: 'image/jpeg', width, height, sizeBytes,
        personIds: [], personRegions: {}, albumIds: [], placeId: null, placeText: '',
        caption: 'Illustrative bundled image for QA, not genealogical evidence.',
        favorite: false, createdAt: timestamp, updatedAt: timestamp
    }));
    const collection = { id: projectId + '-qa-boards', projectId, name: 'Canvas QA',
        description: 'Temporary deterministic Geneograph rendering workloads.' };
    const boards = [];
    for (const [count, dense] of [[100, false], [200, false], [200, true], [500, true], [1000, true]])
    {
        const boardId = projectId + '-board-' + count + (dense ? '-dense' : '-sparse');
        const diagram = createEmptyGeneographDiagram();
        const columns = Math.ceil(Math.sqrt(count * 1.35));
        const personId = id => 'person-' + id;
        const cards = [];
        const addNode = (type, id, x, y, width, height, extra = {}) =>
        {
            const node = { id, type, x, y, width, height, order: diagram.nodes.length + 1,
                visible: true, locked: false, parentPanelId: null, ...extra };
            diagram.nodes.push(node);
            return node;
        };
        const panel = addNode('panel', 'family-panel', -40, -80,
            Math.max(2, family.childIds.length) * 440 + 40, 580,
            { title: 'Family rail QA', description: 'Existing family membership. Test the shared rail and selection.' });
        ordered.slice(0, count).forEach((person, index) =>
        {
            const id = personId(person.id);
            diagram.people.push({ id, treePersonId: person.id, syncState: 'linked',
                names: normalizeGeneographPersonNames(person), gender: person.gender, livingStatus: person.livingStatus,
                birth: normalizeGeneographPersonVital(person.birth, projectId),
                death: normalizeGeneographPersonVital(person.death, projectId),
                photoId: null, photoAssetId: null, photoCrop: null, photoRegion: null });
            const rest = index - members.length;
            const x = index < 2 ? index * 440 : index < members.length ? (index - 2) * 440 : rest % columns * 440;
            const y = index < 2 ? 0 : index < members.length ? 280 : 600 + Math.floor(rest / columns) * 280;
            cards.push(addNode('person', 'card-' + index, x, y, 400, 160,
                { personId: id, personCard: { heightMode: 'manual' }, parentPanelId: index < members.length ? panel.id : null }));
        });
        // Identical object geometry for the 200-person sparse/dense pair.
        for (let index = 0; index < count; index += 5)
        {
            const card = cards[index], photo = media[index / 5 % media.length];
            addNode('image', 'image-' + index, card.x + 260, card.y + 140, 180, 120,
                { name: photo.title, imageRef: { scope: 'project', id: photo.id },
                    imageCrop: index % 10 === 0 ? { zoom: 1.4, x: 0.1, y: 0 } : null });
        }
        for (let index = 0; index < count; index += 25)
        {
            const card = cards[index];
            addNode('shape', 'shape-' + index, card.x + 350, card.y - 30, 80, 80,
                { shapeKind: ['rectangle', 'ellipse', 'diamond', 'triangle', 'hexagon'][index / 25 % 5] });
            addNode('sticky', 'note-' + index, card.x + 20, card.y + 170, 220, 120,
                { text: 'QA note ' + (index + 1) + '\nEdit, select and resize.' });
            addNode('drawing', 'drawing-' + index, card.x + 310, card.y + 105, 110, 90,
                { points: [{ x: 0, y: 0.8 }, { x: 0.3, y: 0.1 }, { x: 0.6, y: 0.9 }, { x: 1, y: 0.2 }] });
        }
        addNode('text', 'qa-heading', -40, -180, 720, 80, { text: count + ' person cards · internal canvas QA' });
        addNode('place', 'qa-place', 940, -180, 240, 54,
            { placeRef: { scope: 'board', ...geneoPlaceDetails({ name: 'QA location' }) }, placeSizeMode: 'manual' });
        const familyId = 'family-rail', partners = members.slice(0, 2);
        diagram.families.push({ id: familyId, partnerIds: partners.map(personId),
            children: family.childIds.map(childId =>
            {
                const parentChildTypes = Object.fromEntries(partners.map(parentId =>
                    [personId(parentId), parentChildRelationshipType(family, parentId, childId).toLowerCase()]));
                return { personId: personId(childId), parentageType: parentChildTypes[personId(partners[0])], parentChildTypes };
            }),
            relationshipType: family.relationshipType, relationshipStatus: family.relationshipStatus,
            events: structuredClone(family.events) });
        const connect = (kind, source, target, style = {}, route = { mode: 'auto', waypoints: [] }, familyId = null) =>
        {
            diagram.connections.push({ id: 'connection-' + diagram.connections.length, kind, familyId,
                source, target, style, route, visible: true, name: '' });
        };
        connect('family-partner', { nodeId: cards[0].id, port: 'right' },
            { nodeId: cards[1].id, port: 'left' }, {}, undefined, familyId);
        for (let index = 2; index < members.length; index++)
            connect('family-child', { familyId, port: 'bottom' }, { nodeId: cards[index].id, port: 'top' }, {}, undefined, familyId);
        const pairs = new Set();
        const visual = (first, second, long = false) =>
        {
            if (first === second || second >= count) return;
            const key = [Math.min(first, second), Math.max(first, second)].join(':');
            if (pairs.has(key)) return;
            pairs.add(key);
            const from = cards[first], to = cards[second];
            const style = {};
            if (first % 11 === 0) style.arrows = 'end';
            if (first % 7 === 0) style.pattern = 'dashed';
            if (first % 13 === 0) style.width = 6;
            if (first % 17 === 0) style.cornerRadius = 12;
            const source = { nodeId: from.id, port: 'right' }, target = { nodeId: to.id, port: 'left' };
            const middle = (from.x + from.width + to.x) / 2;
            const route = long || first % 9 === 0
                ? { mode: 'manual', waypoints: [{ x: middle, y: from.y + from.height / 2 }, { x: middle, y: to.y + to.height / 2 }] }
                : undefined;
            connect('visual', source, target, style, route);
        };
        visual(members.length, count - 1, true);
        for (let index = members.length; index < count; index += 5)
        {
            visual(index, index + 1);
            if ((index - members.length) % 10 === 0) visual(index, (index + Math.floor(count / 2)) % count, true);
        }
        if (dense)
            for (let index = members.length; index < count; index++)
            {
                visual(index, index + 1);
                visual(index, index + columns);
                visual(index, index + columns + 1);
            }
        const board = normalizeGeneographBoardRecord({ id: boardId, projectId,
            title: 'QA ' + String(count).padStart(4, '0') + ' — ' + (dense ? 'Dense' : 'Sparse'),
            description: count + ' linked person cards, mixed objects and ' + diagram.connections.length + ' connections. Visual links are synthetic.',
            collectionIds: [collection.id], createdAt: timestamp, modifiedAt: timestamp,
            favorite: false, archived: false, thumb: 'tree', diagram });
        if (board.diagram.people.length !== count || board.diagram.nodes.length !== diagram.nodes.length
            || board.diagram.connections.length !== diagram.connections.length
            || board.diagram.nodes.length > 2000 || board.diagram.connections.length > 4000)
            throw new Error('Unexpected stress board workload or editable-board limit.');
        boards.push(board);
    }
    return { media, boardCollections: [collection], boards };
}

function ensureFamilyTreeStressTestProjectLoaded(projectId)
{
    if (projectId !== FAMILY_TREE_STRESS_TEST_PROJECT_ID) return true;
    if (familyTreeStressTestLoaded) return true;
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project) return false;

    try
    {
        // The importer prepares and validates a detached draft including derived events.
        // Publish complete collections together; do not activate or create a second project.
        const draft = buildFamilyTreeStressTestFixture(project);
        Object.assign(draft.records, buildFamilyTreeStressTestBoards(draft));
        const errors = validateProjectDraft(draft.project, draft.records);
        if (errors.length) throw new Error(errors.join('\n'));
        const next = Object.fromEntries(Object.entries(draft.records).map(([key, records]) =>
            [key, [...(sampleData[key] || []), ...records]]));
        Object.assign(sampleData, next);
        familyTreeStressTestLoaded = true;
        return true;
    }
    catch (error)
    {
        console.error('[family-tree-stress-test] Invalid or missing technical fixture', error);
        return false;
    }
}
