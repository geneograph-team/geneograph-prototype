const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({ assert, console, performance });
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const roles = read('src/shared/relationships.js').split('function familyFatherId')[0];
const parentage = read('src/modules/people/relationships.js').split('function parentChildRelationshipTypeFieldLabel')[0];
const core = read('src/core/state-tree-core.js');
const parentChoice = core.slice(core.indexOf('function treeParentalFamilyCandidates('), core.indexOf('function buildFamilyTreeProjection('));
vm.runInContext(roles + parentage + parentChoice + read('src/modules/family-tree/tree-branches.js'), context);
vm.runInContext('function normalizeParentChildRelationshipType(value) {return value || "Unknown parentage";}', context);
vm.runInContext('(' + function ()
{
    const person = id => ({ id });
    const family = (id, father, mother, childIds, explicit = true) => ({
        id, partnerAId: father, partnerBId: mother, childIds,
        partnerARoleHint: explicit ? 'HUSB' : '', partnerBRoleHint: explicit ? 'WIFE' : '',
        parentChildTypes: Object.fromEntries(childIds.flatMap(child => [father, mother].filter(Boolean)
            .map(parent => [parent + '|' + child, 'Biological'])))
    });
    const people = [person('R')], families = [];
    let frontier = ['R'];
    const generations = [];
    for (let i = 0; i < 5; i++)
    {
        const next = [];
        for (const id of frontier)
        {
            const father = id + 'F', mother = id + 'M';
            people.push(person(father), person(mother));
            families.push(family(id, father, mother, [id]));
            next.push(father, mother);
        }
        generations.push(next);
        frontier = next;
    }
    assert.equal(people.length, 63);
    const toJson = slots => JSON.stringify(slots);
    const expected = [[1, 2], [1, 3, 2, 4], [1, 5, 3, 6, 2, 7, 4, 8],
        [1, 9, 5, 13, 3, 11, 6, 14, 2, 10, 7, 15, 4, 12, 8, 16]];
    for (const preset of [2, 4, 8, 16])
    {
        const result = resolveTreeBranches(treeBranchGraph(people, families), 'R', preset, false);
        let order;
        generations.forEach((ids, index) =>
        {
            order = index < Math.log2(preset) ? expected[index] : order.flatMap(slot => [slot, slot]);
            assert.equal(toJson(ids.map(id => [...result.ancestor.get(id)][0])), toJson(order));
        });
        assert.equal(result.ancestor.get('R'), undefined);
        assert.equal(result.ancestor.get('RMF').has(2), true);
    }
    {
        const graph = treeBranchGraph(people, families);
        const cards = people.map(({ id }) => ({ id, canonicalPersonId: id }));
        const byOccurrence = new Map(cards.map(card => [card.id, card]));
        const colorFamilies = families.map(item => ({ id: item.id, canonicalId: item.id,
            parents: [item.partnerAId, item.partnerBId], children: item.childIds }));
        const scene = { cards, byOccurrence, colorFamilies, colorFamilyById: new Map(colorFamilies.map(item => [item.id, item])) };
        const makeNode = (id, role, familyId = id) => ({ __data__: { key: id + role, familyOccurrenceId: id, familyId, role },
            style: { setProperty(key, value) { this[key] = value; } } });
        for (const preset of [2, 4, 8, 16])
        {
            const result = resolveTreeBranches(graph, 'R', preset, false);
            const slots = treeBranchSceneSlots(scene, result);
            // A neutral sibling participating in the paternal family must not erase its color.
            const sibling = { id: 'neutral-sibling' };
            byOccurrence.set(sibling.id, sibling);
            scene.colorFamilyById.set('RF', { ...scene.colorFamilyById.get('RF'), children: ['RF', sibling.id] });
            const routes = ['R', 'RF', 'RM'].flatMap(id => ['partner', 'descendant'].map(role => makeNode(id, role)));
            const invalid = makeNode('RF', 'partner', 'wrong-family');
            const missing = makeNode('unknown', 'descendant');
            const runtime = { scene, branchSlots: slots, branchGraph: graph, branchResult: result,
                branchFamilySlots: new Map(), cards: { children: [] }, lines: { children: [...routes, invalid, missing] },
                branchSettings: { connectors: 'branch' } };
            paintTreeColors(runtime);
            assert.deepEqual(routes.map(route => route.treeBranchSlot), ['descendants', 'descendants', 1, 1, 2, 2]);
            assert.equal(invalid.treeBranchSlot, 0);
            assert.equal(missing.treeBranchSlot, 0);
            assert.equal(runtime.branchFamilySlots.size, 3);
            assert.equal(routes[2].style['--tree-branch-stroke'], treeBranchColor(1, '-connector'));
            runtime.branchSettings.connectors = 'neutral';
            paintTreeColors(runtime);
            assert.ok(routes.every(route => route.treeBranchSlot === 0));
            runtime.branchSettings.connectors = 'branch';
            const remounted = makeNode('RM', 'descendant');
            runtime.lines.children.push(remounted);
            paintTreeColors(runtime);
            assert.equal(remounted.treeBranchSlot, 2);
            const unresolved = { id: 'unresolved', canonicalId: 'unresolved',
                parents: ['RF', 'RM'], children: [sibling.id] };
            scene.colorFamilyById.set(unresolved.id, unresolved);
            const conflict = makeNode(unresolved.id, 'descendant');
            runtime.lines.children.push(conflict);
            paintTreeColors(runtime);
            assert.equal(conflict.treeBranchSlot, 0);
            const matching = { id: 'matching', canonicalId: 'matching', parents: ['RF'], children: [sibling.id] };
            scene.colorFamilyById.set(matching.id, matching);
            const fallback = makeNode(matching.id, 'descendant');
            runtime.lines.children.push(fallback);
            paintTreeColors(runtime);
            assert.equal(fallback.treeBranchSlot, 1);
            // Focus/depth can remove the child route while retaining the
            // partner cards. Paint the remounted lines with only parents shown.
            for (const [familyId, expected] of [['RF', 1], ['RM', 2], ['R', 'descendants']])
            {
                const shown = { ...scene.colorFamilyById.get(familyId), children: [] };
                const hiddenScene = {
                    byOccurrence: new Map(shown.parents.map(id => [id, byOccurrence.get(id)])),
                    colorFamilyById: new Map([[shown.id, shown]])
                };
                const line = makeNode(familyId, 'partner');
                paintTreeColors({ ...runtime, scene: hiddenScene, branchFamilySlots: new Map(), lines: { children: [line] } });
                assert.equal(line.style['--tree-branch-stroke'], treeBranchColor(expected, '-connector'),
                    familyId + ' keeps its connector color when the child is hidden');
            }
        }
    }
    const missing = resolveTreeBranches(treeBranchGraph(people, families.filter(item => item.id !== 'RF')), 'R', 4, false);
    assert.equal(missing.originIds[2], '');
    assert.equal(missing.originIds[3], 'RMM');
    const unknown = resolveTreeBranches(treeBranchGraph(people, [family('unknown', 'RF', 'RM', ['R'], false)]), 'R', 2, true);
    assert.equal(unknown.ancestor.size, 0);
    const conflict = resolveTreeBranches(treeBranchGraph(people,
        [...families, family('rival', 'RFF', null, ['R'])]), 'R', 2, true);
    assert.equal(conflict.originIds[0], 'RF', 'of two fathers the one the tree shows counts');
    const people2 = ['R', 'E', 'G', 'C', 'D', 'A', 'B', 'L', 'W', 'J', 'X', 'Y'].map(person);
    const families2 = [family('root', 'E', 'G', ['R']), family('e', 'C', null, ['E']),
        family('g', 'D', null, ['G']), family('same', 'A', 'B', ['C', 'D']),
        family('collateral', 'C', 'W', ['L']), family('overlap', 'C', 'D', ['J']),
        family('down', 'R', 'X', ['Y'])];
    const graph = treeBranchGraph(people2, families2);
    const result = resolveTreeBranches(graph, 'R', 2, true);
    assert.equal(result.collateral.get('L').has(1), true);
    assert.equal(result.collateral.get('J').size, 2);
    assert.equal(result.collateral.has('W'), false);
    assert.equal(result.collateral.has('Y'), false);
    assert.equal(result.descendants.has('R'), true);
    assert.equal(result.descendants.has('Y'), true);
    assert.equal(result.descendants.has('X'), false);
    assert.equal(resolveTreeBranches(graph, 'R', 2, false).collateral.size, 0);
    const cards = ['R', 'E', 'G', 'C', 'D', 'A-one', 'A-two', 'B-one', 'B-two', 'Y', 'X'].map(id =>
        ({ id, canonicalPersonId: id.split('-')[0], occurrenceCount: id.includes('-') ? 2 : 1 }));
    const scene = { cards, byOccurrence: new Map(cards.map(card => [card.id, card])), colorFamilies: [
        { canonicalId: 'same', parents: ['A-one', 'B-one'], children: ['C'] },
        { canonicalId: 'same', parents: ['A-two', 'B-two'], children: ['D'] }
    ] };
    const slots = treeBranchSceneSlots(scene, result);
    assert.equal(slots.get('R'), 'descendants');
    assert.equal(slots.get('Y'), 'descendants');
    assert.equal(slots.get('X'), 'descendants');
    assert.equal(result.referencePartners.has('X'), true);
    assert.equal(result.referencePartners.has('W'), false);
    assert.equal(treeBranchConnectionSlot(['R', 'Y'], slots), 'descendants');
    assert.equal(treeBranchConnectionSlot(['R', 'X', 'Y'], slots), 'descendants');
    assert.equal(slots.get('A-one'), 1);
    assert.equal(slots.get('B-two'), 2);
    assert.equal(treeBranchConnectionSlot(['A-one', 'B-one', 'C'], slots), 1);
    assert.equal(treeBranchConnectionSlot(['A-one', 'B-two'], slots), 0);
    assert.equal(treeBranchConnectionSlot(['A-one', 'missing', 'C'], slots), 1);
    const ambiguous = { ...scene, colorFamilies: [{ canonicalId: 'same', parents: ['A-one'], children: ['C', 'D'] }] };
    assert.equal(treeBranchSceneSlots(ambiguous, result).has('A-one'), false);
    assert.equal(resolveTreeBranches(graph, 'missing', 16, true).visits, 0);
    for (const preset of [2, 4, 8, 16])
        for (const collateral of [false, true])
        {
            const next = resolveTreeBranches(graph, 'R', preset, collateral);
            assert.equal(next.descendants.has('R'), true);
            assert.equal(next.descendants.has('Y'), true);
            assert.equal(next.descendants.has('X'), false);
            assert.equal(next.descendants.has('E'), false);
        }
    // Direct partners share the reference category even without shared
    // children or a visible reference card; partner-only relatives do not.
    const partnerPeople = ['R', 'P', 'Q', 'S', 'T', 'Y', 'U', 'V'].map(person);
    const partnerFamilies = [family('first', 'P', 'R', []), family('second', 'R', 'Q', ['Y']),
        family('other', 'Q', 'S', ['T']), family('descendant', 'Y', 'U', ['V'])];
    const partnerGraph = treeBranchGraph(partnerPeople, partnerFamilies);
    assert.notEqual(partnerGraph.key, treeBranchGraph(partnerPeople, partnerFamilies.slice(1)).key);
    const partnerCards = partnerPeople.map(({ id }) => ({ id, canonicalPersonId: id }));
    const partnerScene = { cards: partnerCards, byOccurrence: new Map(partnerCards.map(card => [card.id, card])) };
    for (const preset of [2, 4, 8, 16])
        for (const collateral of [false, true])
        {
            const next = resolveTreeBranches(partnerGraph, 'R', preset, collateral);
            const nextSlots = treeBranchSceneSlots(partnerScene, next);
            assert.deepEqual([...next.referencePartners].sort(), ['P', 'Q']);
            for (const id of ['R', 'P', 'Q', 'Y', 'V']) assert.equal(nextSlots.get(id), 'descendants');
            for (const id of ['P', 'Q', 'S', 'T', 'U']) assert.equal(next.descendants.has(id), false);
            for (const id of ['S', 'T', 'U']) assert.equal(nextSlots.has(id), false);
            const hiddenReference = { ...partnerScene, cards: partnerCards.filter(card => card.id !== 'R') };
            assert.equal(treeBranchSceneSlots(hiddenReference, next).get('P'), 'descendants');
            const removed = resolveTreeBranches(treeBranchGraph(partnerPeople, partnerFamilies.slice(1)), 'R', preset, collateral);
            assert.equal(treeBranchSceneSlots(partnerScene, removed).has('P'), false);
            assert.equal(treeBranchFamilySlot({ id: 'first', canonicalId: 'first', parents: ['P', 'R'], children: [] },
                partnerScene, nextSlots, 'R', partnerGraph), 'descendants');
        }
    const extendedPeople = [...people2, person('Z'), person('Q')];
    const extendedFamilies = [...families2, family('grandchild', 'Y', null, ['Z']),
        family('new-parent', 'Q', null, ['A'])];
    const extended = resolveTreeBranches(treeBranchGraph(extendedPeople, extendedFamilies), 'R', 2, false);
    assert.equal(extended.descendants.has('Z'), true);
    assert.equal(extended.ancestor.get('Q').size, 2);
    assert.equal(resolveTreeBranches(treeBranchGraph(extendedPeople,
        [...extendedFamilies, family('unknown-child', 'Y', null, ['Q'], false)]), 'R', 2, false).descendants.has('Q'), false);
    const cycle = treeBranchGraph(people2, [...families2, family('cycle', 'C', null, ['A'])]);
    const visits = resolveTreeBranches(cycle, 'R', 16, true).visits;
    assert.ok(visits < people2.length * 32);
    const origins16 = treeBranchPaths(16).origins;
    assert.equal(origins16.length, 16);
    const eight = treeBranchPaths(8);
    assert.deepEqual(origins16.slice(0, 8), eight.origins);
    assert.deepEqual(origins16.slice(8), ['FFFM', 'MFFM', 'FMFM', 'MMFM', 'FFMM', 'FMMM', 'MFMM', 'MMMM']);
    const paired = treeBranchPaths(16);
    assert.deepEqual(paired.levels[3], eight.levels[2].flatMap(slot => [slot, slot + 8]));
    assert.equal(JSON.stringify(treeBranchOriginIds(graph, 'R', origins16).slice(0, 2)), JSON.stringify(['E', 'G']));
    assert.equal(JSON.stringify(treeBranchOriginIds(graph, 'missing', origins16)), JSON.stringify(Array(16).fill('')));
    assert.equal(treePaletteLabelInk('#ffffff'), '#000000');
    assert.equal(treePaletteLabelInk('#000000'), '#ffffff');
    const addedPeople = [person('R'), person('F'), person('N')];
    const beforeFamily = family('r', 'F', null, ['R']);
    const addedFamily = family('f', null, 'N', ['F']);
    const beforeGraph = treeBranchGraph(addedPeople, [beforeFamily]);
    const afterGraph = treeBranchGraph(addedPeople, [beforeFamily, addedFamily]);
    assert.notEqual(beforeGraph.key, afterGraph.key);
    assert.equal(resolveTreeBranches(beforeGraph, 'R', 4, false).ancestor.has('N'), false);
    assert.equal(resolveTreeBranches(afterGraph, 'R', 4, false).ancestor.get('N').has(3), true);
    const newCards = addedPeople.map(person => ({ id: person.id, occurrenceCount: 1 }));
    const newScene = { cards: newCards, byOccurrence: new Map(newCards.map(card => [card.id, card])) };
    assert.equal(treeBranchSceneSlots(newScene, resolveTreeBranches(afterGraph, 'R', 4, false)).get('N'), 3);
    const props = new Map();
    const runtime = { shell: { style: { setProperty: (key, value) => props.set(key, value) } } };
    const palette = { light: { neutral: '#112233', '16': '#334455' }, dark: { neutral: '#aabbcc', '16': '#ddeeff' } };
    applyTreePalette(runtime, palette);
    assert.equal(props.get('--tree-palette-light-neutral'), '#112233');
    assert.equal(props.get('--tree-palette-dark-neutral'), '#aabbcc');
    assert.equal(props.get('--tree-palette-dark-16'), '#ddeeff');
    const replacement = { ...palette, light: { ...palette.light, neutral: '#abcdef' } };
    applyTreePalette(runtime, replacement);
    assert.equal(props.get('--tree-palette-light-neutral'), '#abcdef');
    assert.equal(props.get('--tree-palette-dark-neutral'), '#aabbcc');
    console.log('Complete 63-person pedigree, vacant origins, collateral conflicts, cycle, occurrence fragments and connector provenance passed.');
}.toString() + ')()', context);

// Real prepareElkTreeInput + colorFamilies projection tests (#547)
const elkContext = vm.createContext({
    performance,
    clampNumber: (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value)),
    console,
    assert
});
vm.runInContext(roles + parentage + read('src/modules/family-tree/tree-branches.js')
    + 'function normalizeParentChildRelationshipType(value) {return value || "Unknown parentage";}', elkContext);
for (const file of ['shared/genealogy-dates.js', 'core/state-tree-core.js', 'modules/family-tree/tree-geometry.js', 'modules/family-tree/tree-elk-model.js', 'modules/family-tree/tree-elk-layout.js'])
{
    const src = fs.readFileSync(path.join(__dirname, '../..', 'src', file), 'utf8');
    vm.runInContext(
        file === 'core/state-tree-core.js'
            ? src.slice(src.indexOf('function personById('), src.indexOf('const topbar ='))
            : src,
        elkContext
    );
}

vm.runInContext('(' + function ()
{
    const makePerson = id => ({ id });
    const makeFamily = (id, father, mother, childIds, options = {}) => ({
        id,
        partnerAId: father,
        partnerBId: mother,
        childIds,
        partnerARoleHint: options.fatherRole ?? (father ? 'HUSB' : ''),
        partnerBRoleHint: options.motherRole ?? (mother ? 'WIFE' : ''),
        parentChildTypes: Object.fromEntries(childIds.flatMap(child => [
            father ? [father + '|' + child, options.fatherType || 'Biological'] : null,
            mother ? [mother + '|' + child, options.motherType || 'Biological'] : null
        ].filter(Boolean)))
    });

    const depthPeople = ['R', 'F', 'M', 'FF', 'FM'].map(makePerson);
    const depthFamilies = [makeFamily('reference-household', 'F', 'M', ['R']),
        makeFamily('paternal-household', 'FF', 'FM', ['F'])];
    const depthGraph = treeBranchGraph(depthPeople, depthFamilies);
    const depthResolution = resolveTreeBranches(depthGraph, 'R', 4, false);
    for (const [focusPersonId, descendantGenerations, id, expected] of [
        ['R', 1, 'paternal-household', 1],
        ['FF', 0, 'paternal-household', 1],
        ['F', 0, 'reference-household', 'descendants']
    ])
    {
        const projection = buildFamilyTreeProjection(depthPeople, depthFamilies.map(family => ({
            ...family, left: family.partnerAId, right: family.partnerBId, children: family.childIds
        })), { focusPersonId, ancestorGenerations: 2, descendantGenerations });
        const cards = projection.people;
        const colorFamilies = projection.families.map(family => ({
            id: family.id, canonicalId: family.id, parents: [family.left, family.right], children: family.children
        }));
        const scene = { cards, colorFamilies, byOccurrence: new Map(cards.map(card => [card.id, card])),
            colorFamilyById: new Map(colorFamilies.map(family => [family.id, family])) };
        assert.equal(scene.colorFamilyById.get(id).children.length, focusPersonId === 'R' ? 1 : 0);
        const line = { __data__: { familyOccurrenceId: id, familyId: id, role: 'partner' }, style: { setProperty() {} } };
        paintTreeColors({ scene, branchSlots: treeBranchSceneSlots(scene, depthResolution), branchGraph: depthGraph,
            branchResult: depthResolution, branchFamilySlots: new Map(), cards: { children: [] },
            lines: { children: [line] }, branchSettings: { connectors: 'branch' } });
        assert.equal(line.treeBranchSlot, expected, focusPersonId + ' at descendant depth ' + descendantGenerations);
    }

    function projectSlots(peopleList, familyList, referenceId, preset, expansionEntries = [], direction = 'DOWN', includeCollateral = true)
    {
        const projection = {
            focusPersonId: referenceId,
            people: peopleList,
            families: familyList.map(family => ({
                id: family.id,
                left: family.partnerAId,
                right: family.partnerBId,
                children: family.childIds
            })),
            branchRoles: { parentPresenceByPerson: new Map() }
        };
        const model = prepareElkTreeInput(projection, new Map(expansionEntries), direction);
        const occurrenceIds = new Map(model.people.map(person => [person.id, person.occurrenceId || person.id]));
        const colorFamilies = model.families.map(family => ({
            id: family.familyOccurrenceId || family.id,
            canonicalId: family.canonicalFamilyId,
            parents: family.parents.map(id => occurrenceIds.get(id)),
            children: family.children.map(id => occurrenceIds.get(id))
        }));
        const cards = model.people.map(person => ({
            id: person.occurrenceId || person.id,
            canonicalPersonId: person.personId,
            occurrenceCount: person.occurrenceCount,
            primary: person.primary,
            contextKey: person.contextKey,
            preferredContext: person.preferredContext || person.preferredPeer || person.contextKey
        }));
        const scene = { cards, byOccurrence: new Map(cards.map(card => [card.id, card])), colorFamilies };
        return { model, scene, resolution: null };
    }

    // 1. Deep distinct-slot pedigree collapse: 2+ generations (P/Q -> GP/GM) above x2 ancestor A
    //    Same-generation distinct-partner collapse: A+AM1 -> FF (slot 1) and A+AM2 -> MM (slot 2/4/8/12),
    //    preserving transferable expansion ownership between A1 and A2.
    const deepPeople = ['R', 'F', 'M', 'FF', 'FM', 'MF', 'MM', 'A', 'AM1', 'AM2', 'P', 'Q', 'GP', 'GM', 'S'].map(makePerson);
    const deepFamilies = [
        makeFamily('fam-r', 'F', 'M', ['R']),
        makeFamily('fam-f', 'FF', 'FM', ['F']),
        makeFamily('fam-m', 'MF', 'MM', ['M']),
        makeFamily('fam-a-ff', 'A', 'AM1', ['FF']),
        makeFamily('fam-a-mm', 'A', 'AM2', ['MM']),
        makeFamily('fam-p-q', 'P', 'Q', ['A', 'S']),
        makeFamily('fam-gp-gm', 'GP', 'GM', ['P'])
    ];
    const deepGraph = treeBranchGraph(deepPeople, deepFamilies);

    const expectedPreset = {
        2: { A1: 1, A2: 2, expA1: { P: 1, Q: 1, GP: 1, GM: 1 }, expA2: { P: 2, Q: 2, GP: 2, GM: 2 } },
        4: { A1: 1, A2: 4, expA1: { P: 1, Q: 1, GP: 1, GM: 1 }, expA2: { P: 4, Q: 4, GP: 4, GM: 4 } },
        8: { A1: 1, A2: 4, expA1: { P: 1, Q: 1, GP: 1, GM: 1 }, expA2: { P: 4, Q: 4, GP: 4, GM: 4 } },
        16: { A1: 1, A2: 4, expA1: { P: 1, Q: 9, GP: 1, GM: 1 }, expA2: { P: 4, Q: 12, GP: 4, GM: 4 } }
    };

    for (const preset of [2, 4, 8, 16])
    {
        const resolution = resolveTreeBranches(deepGraph, 'R', preset, true);
        for (const direction of ['DOWN', 'RIGHT'])
        {
            const baseProj = projectSlots(deepPeople, deepFamilies, 'R', preset, [], direction, true);
            const slotsBase = treeBranchSceneSlots(baseProj.scene, resolution);
            const aCopies = baseProj.scene.cards.filter(card => card.canonicalPersonId === 'A');
            assert.equal(aCopies.length, 2);
            const expandedA = aCopies.find(card => baseProj.scene.colorFamilies.some(fam => fam.children.includes(card.id) && fam.canonicalId === 'fam-p-q'));
            const otherA = aCopies.find(card => card.id !== expandedA.id);
            const firstOnPaternal = baseProj.scene.colorFamilies.some(fam => fam.canonicalId === 'fam-a-ff' && fam.parents.includes(expandedA.id));
            const expMap = firstOnPaternal ? expectedPreset[preset].expA1 : expectedPreset[preset].expA2;
            const expandedSlot = firstOnPaternal ? expectedPreset[preset].A1 : expectedPreset[preset].A2;
            const otherSlot = firstOnPaternal ? expectedPreset[preset].A2 : expectedPreset[preset].A1;

            assert.equal(slotsBase.get(expandedA.id), expandedSlot);
            assert.equal(slotsBase.get(otherA.id), otherSlot);
            for (const [ancId, expectedSlot] of Object.entries(expMap))
            {
                const card = baseProj.scene.cards.find(item => item.canonicalPersonId === ancId);
                assert.ok(card, ancId + ' should be present in scene');
                assert.equal(slotsBase.get(card.id), expectedSlot, ancId + ' preset ' + preset + ' ' + direction);
            }
            // Collateral sibling S of collapsed A shares multi-slot canonical ancestry -> stays neutral
            const sCard = baseProj.scene.cards.find(item => item.canonicalPersonId === 'S');
            assert.equal(slotsBase.has(sCard.id), false);

            // Connector provenance matches endpoint agreement
            const pCard = baseProj.scene.cards.find(item => item.canonicalPersonId === 'P');
            const gpCard = baseProj.scene.cards.find(item => item.canonicalPersonId === 'GP');
            assert.equal(treeBranchConnectionSlot([expandedA.id, pCard.id], slotsBase), expandedSlot);
            assert.equal(treeBranchConnectionSlot([pCard.id, gpCard.id], slotsBase), expMap.P === expMap.GP ? expMap.P : 0);

            // Transfer expansion ownership from primary copy to the other duplicate copy
            const transferred = projectSlots(deepPeople, deepFamilies, 'R', preset, [['A', otherA.preferredContext]], direction, true);
            const slotsTransferred = treeBranchSceneSlots(transferred.scene, resolution);
            const transA1 = transferred.scene.cards.find(card => card.canonicalPersonId === 'A' && card.contextKey === expandedA.contextKey);
            const transA2 = transferred.scene.cards.find(card => card.canonicalPersonId === 'A' && card.contextKey === otherA.contextKey);
            assert.equal(slotsTransferred.get(transA1.id), expandedSlot);
            assert.equal(slotsTransferred.get(transA2.id), otherSlot);
            const transMap = firstOnPaternal ? expectedPreset[preset].expA2 : expectedPreset[preset].expA1;
            for (const [projection, slots, expectedSlot] of [[baseProj, slotsBase, expMap.P],
                [transferred, slotsTransferred, transMap.P]])
            {
                const scene = projection.scene;
                const household = scene.colorFamilies.find(item => item.canonicalId === 'fam-p-q');
                const nodes = ['partner', 'descendant'].map(role => ({
                    __data__: { role, familyId: household.canonicalId, familyOccurrenceId: household.id },
                    style: { setProperty() {} }
                }));
                paintTreeColors({ scene: { ...scene, colorFamilyById: new Map([[household.id, household]]) },
                    branchSlots: slots, branchGraph: deepGraph, branchResult: resolution, branchFamilySlots: new Map(),
                    cards: { children: [] }, lines: { children: nodes }, branchSettings: { connectors: 'branch' } });
                assert.deepEqual(nodes.map(node => node.treeBranchSlot), [expectedSlot, expectedSlot]);
            }

            for (const [ancId, expectedSlot] of Object.entries(transMap))
            {
                const card = transferred.scene.cards.find(item => item.canonicalPersonId === ancId);
                assert.equal(slotsTransferred.get(card.id), expectedSlot, 'transferred ' + ancId + ' preset ' + preset);
            }
        }
    }

    // 2. Same-slot collapse (both sides slot 1 in preset 4):
    //    A appears on two lines resolving to slot 1 -> A-1, A-2, P and GP all retain slot 1.
    const sameSlotPeople = ['R', 'F', 'FF', 'FM', 'FFF', 'FFM', 'FFFF', 'FFFM', 'A', 'P', 'GP'].map(makePerson);
    const sameSlotFamilies = [
        makeFamily('ssf-r', 'F', null, ['R']),
        makeFamily('ssf-f', 'FF', 'FM', ['F']),
        makeFamily('ssf-ff', 'FFF', 'FFM', ['FF']),
        makeFamily('ssf-fff', 'FFFF', 'FFFM', ['FFF']),
        makeFamily('ssf-a1', 'A', null, ['FFFF']),
        makeFamily('ssf-a2', 'A', null, ['FFFM']),
        makeFamily('ssf-p', 'P', null, ['A']),
        makeFamily('ssf-gp', 'GP', null, ['P'])
    ];
    // Same-slot collapse (both sides slot 1 in preset 4): A-1 (slot 1), A-2 (slot 1), P (slot 1), GP (slot 1)!
    const sameSlotRes4 = resolveTreeBranches(treeBranchGraph(sameSlotPeople, sameSlotFamilies), 'R', 4, false);
    const sameSlotProj4 = projectSlots(sameSlotPeople, sameSlotFamilies, 'R', 4, [], 'DOWN', false);
    const sameSlotMap4 = treeBranchSceneSlots(sameSlotProj4.scene, sameSlotRes4);
    for (const id of ['A', 'P', 'GP'])
    {
        for (const card of sameSlotProj4.scene.cards.filter(c => c.canonicalPersonId === id))
            assert.equal(sameSlotMap4.get(card.id), 1, 'same-slot collapse keeps ' + id + ' at slot 1');
    }

    // Verify canonical path state resolves mother Q above FF ('00' -> slot 5 in preset 8) through visual occurrence A-1
    const skipRes8 = resolveTreeBranches(treeBranchGraph([...sameSlotPeople, makePerson('Q')], [
        makeFamily('skr', 'F', null, ['R']),
        makeFamily('skf', 'A', null, ['F']),
        makeFamily('skq1', 'P', 'Q', ['A'])
    ]), 'R', 8, false);
    assert.equal(skipRes8.ancestor.get('A').size, 1);
    const crossDepthScene = {
        cards: [
            { id: 'R', canonicalPersonId: 'R', occurrenceCount: 1 },
            { id: 'F', canonicalPersonId: 'F', occurrenceCount: 1 },
            { id: 'A-1', canonicalPersonId: 'A', occurrenceCount: 2 },
            { id: 'P', canonicalPersonId: 'P', occurrenceCount: 1 },
            { id: 'Q', canonicalPersonId: 'Q', occurrenceCount: 1 }
        ],
        colorFamilies: [
            { canonicalId: 'skr', parents: ['F'], children: ['R'] },
            { canonicalId: 'skf', parents: ['A-1'], children: ['F'] },
            { canonicalId: 'skq1', parents: ['P', 'Q'], children: ['A-1'] }
        ]
    };
    crossDepthScene.byOccurrence = new Map(crossDepthScene.cards.map(c => [c.id, c]));
    const crossDepthSlots8 = treeBranchSceneSlots(crossDepthScene, skipRes8);
    assert.equal(crossDepthSlots8.get('P'), 1);
    assert.equal(crossDepthSlots8.get('Q'), 5);

    // Also test cross-depth same-slot collapse (< split): F ('0', slot 1) vs FF ('00', slot 1) under preset 4 (split = 2)
    // Build a graph where Q is mother of F (path '01' -> slot 3) AND Q's parent? No, we need A to be BOTH at depth 1 and depth 2 via distinct branches:
    // Use preset 4: A as biological father of FFF ('000' -> slot 1, depth 3, path null) AND wait: two children FFF and FFF_sib cannot both have biological father A unless they share slot 1!
    // What if A is BOTH biological father of FF (depth 2, path '00', slot 1 -> mother Q is slot 3 at depth 3? No, in preset 4 split=2!)
    // Actually in preset 4 (split=2):
    //   depth 1 ('0' -> F): slot 1, path '0'. Mother of F has slot = levels[1][1] = 3!
    //   depth 2 ('00' -> FF): slot 1, path null! Mother of FF has slot = 1!
    // Check: if A were father of BOTH R ('0') and F ('00'), F cannot be father of R AND child of A=father of R cleanly? Wait: A + Mother1 -> R (F = A!), AND A + Mother2 -> F (impossible since F IS A!).
    // Wait: what if `Q` is mother of `FF`? Wait: if `R -> M` (`1`, `slot = 2`), `F -> R`, etc. The ONLY way A is in slot `1` twice cleanly at depth 2 and depth 3 in preset `4` (or depth 1 and 2? Impossible cleanly without parent=child, wait: parent of F AND parent of FM's child? No, FM is `'01'`=slot 3!). In preset `4`, `FFF` ('000'=1) and `FFFM` ('0001'=1) BOTH reach `A` (slot 1)! That IS same-slot collapse cleanly! And wait — what about skip-generation in preset `8` where FFFF='0000' (1) vs FFFMF ('00010'=1? No, '0001'=5 in preset 8!).

    // 3. Neutral ambiguity, unknown/adoptive mother Q, direct ambiguous focus, same-family fragments
    const neutralSharedScene = {
        cards: [
            { id: 'R', canonicalPersonId: 'R', occurrenceCount: 1 },
            { id: 'F', canonicalPersonId: 'F', occurrenceCount: 1 },
            { id: 'M', canonicalPersonId: 'M', occurrenceCount: 1 },
            { id: 'FF', canonicalPersonId: 'FF', occurrenceCount: 1 },
            { id: 'MM', canonicalPersonId: 'MM', occurrenceCount: 1 },
            { id: 'A-1', canonicalPersonId: 'A', occurrenceCount: 2 },
            { id: 'A-2', canonicalPersonId: 'A', occurrenceCount: 2 },
            { id: 'P', canonicalPersonId: 'P', occurrenceCount: 1 },
            { id: 'GP', canonicalPersonId: 'GP', occurrenceCount: 1 }
        ],
        colorFamilies: [
            { canonicalId: 'fam-r', parents: ['F', 'M'], children: ['R'] },
            { canonicalId: 'fam-f', parents: ['FF'], children: ['F'] },
            { canonicalId: 'fam-m', parents: ['MM'], children: ['M'] },
            { canonicalId: 'fam-a-ff', parents: ['A-1'], children: ['FF'] },
            { canonicalId: 'fam-a-mm', parents: ['A-2'], children: ['MM'] },
            // Hypothetical single shared P connecting BOTH A-1 (slot 1) and A-2 (slot 4)
            { canonicalId: 'fam-p-q', parents: ['P'], children: ['A-1', 'A-2'] },
            { canonicalId: 'fam-gp-gm', parents: ['GP'], children: ['P'] }
        ]
    };
    neutralSharedScene.byOccurrence = new Map(neutralSharedScene.cards.map(c => [c.id, c]));
    const neutralSlots = treeBranchSceneSlots(neutralSharedScene, resolveTreeBranches(deepGraph, 'R', 4, false));
    assert.equal(neutralSlots.get('A-1'), 1);
    assert.equal(neutralSlots.get('A-2'), 4);
    assert.equal(neutralSlots.has('P'), false, 'shared visual parent connecting distinct branches stays neutral');
    assert.equal(neutralSlots.has('GP'), false, 'ancestor above shared neutral parent stays neutral');
    assert.equal(treeBranchConnectionSlot(['A-1', 'P'], neutralSlots), 1);

    // Focusing directly on ambiguous A with zero visible children keeps A, P, GP neutral
    const directAmbigRes = resolveTreeBranches(deepGraph, 'R', 4, false);
    const focusOnAmbigProj = projectSlots(deepPeople, deepFamilies, 'A', 4, [], 'DOWN', false);
    // Filter scene cards & families to A and above (simulating depth=0 below A, or only A/P/Q/GP/GM)
    const ambigCardsOnly = focusOnAmbigProj.scene.cards.filter(c => ['A', 'P', 'Q', 'GP', 'GM'].includes(c.canonicalPersonId));
    const ambigSceneOnly = {
        cards: ambigCardsOnly,
        byOccurrence: new Map(ambigCardsOnly.map(c => [c.id, c])),
        colorFamilies: focusOnAmbigProj.scene.colorFamilies.filter(f => ['fam-p-q', 'fam-gp-gm'].includes(f.canonicalId))
    };
    const ambigOnlySlots = treeBranchSceneSlots(ambigSceneOnly, directAmbigRes);
    assert.equal(ambigOnlySlots.size, 0, 'ambiguous shared ancestor focused without branch children stays neutral');

    // An adoptive mother Q above A carries the branch like the biological father P & GP
    const altFamilies = deepFamilies.map(fam => fam.id === 'fam-p-q'
        ? makeFamily('fam-p-q', 'P', 'Q', ['A', 'S'], { motherType: 'Adoptive' })
        : fam);
    const altGraph = treeBranchGraph(deepPeople, altFamilies);
    const altRes = resolveTreeBranches(altGraph, 'R', 4, false);
    const altProj = projectSlots(deepPeople, altFamilies, 'R', 4, [], 'DOWN', false);
    const altSlots = treeBranchSceneSlots(altProj.scene, altRes);
    const altP = altProj.scene.cards.find(c => c.canonicalPersonId === 'P');
    const altQ = altProj.scene.cards.find(c => c.canonicalPersonId === 'Q');
    const altGP = altProj.scene.cards.find(c => c.canonicalPersonId === 'GP');
    assert.equal(altSlots.get(altP.id), 1);
    assert.equal(altSlots.get(altGP.id), 1);
    assert.equal(altSlots.get(altQ.id), 1, 'adoptive parent Q carries the branch');

    // Every kind of parent passes the color on to the whole line above.
    const kindPeople = ['R', 'F', 'M', 'FF', 'FM', 'FFF'].map(makePerson);
    for (const fatherType of ['Unknown parentage', 'Adoptive', 'Step', 'Foster', 'Guardian'])
    {
        const kindFamilies = [makeFamily('home', 'F', 'M', ['R'], { fatherType }),
            makeFamily('above', 'FF', 'FM', ['F'], { fatherType }), makeFamily('top', 'FFF', null, ['FF'])];
        const kindSlots = treeBranchSceneSlots(projectSlots(kindPeople, kindFamilies, 'R', 4).scene,
            resolveTreeBranches(treeBranchGraph(kindPeople, kindFamilies), 'R', 4, false));
        for (const [id, slot] of [['F', 1], ['FF', 1], ['FM', 3], ['FFF', 1], ['M', 2]])
            assert.equal(kindSlots.get(id), slot, fatherType + ' parentage above ' + id);
        assert.equal(resolveTreeBranches(treeBranchGraph(kindPeople, kindFamilies), 'FF', 4, false).descendants.has('R'), true);
    }

    // With two sets of parents the colors follow the one the tree shows.
    const twoPeople = ['R', 'B', 'M', 'BB', 'A', 'W', 'AA'].map(makePerson);
    const twoFamilies = [makeFamily('adoptive', 'A', 'W', ['R'], { fatherType: 'Adoptive', motherType: 'Adoptive' }),
        makeFamily('birth', 'B', 'M', ['R']), makeFamily('b', 'BB', null, ['B']), makeFamily('a', 'AA', null, ['A'])];
    const line = (options, focusPersonId = 'R') =>
    {
        const projection = buildFamilyTreeProjection(twoPeople, twoFamilies.map(family => ({
            ...family, left: family.partnerAId, right: family.partnerBId, children: family.childIds
        })), { focusPersonId, ancestorGenerations: 3, descendantGenerations: 2, ...options });
        const cards = projection.people;
        const scene = { cards, byOccurrence: new Map(cards.map(card => [card.id, card])), colorFamilies: projection.families.map(family =>
            ({ id: family.id, canonicalId: family.id, parents: [family.left, family.right].filter(Boolean), children: family.children })) };
        const graph = treeBranchGraph(twoPeople, twoFamilies, { shown: treeShownParentalFamilies(scene), ...options });
        const slots = treeBranchSceneSlots(scene, resolveTreeBranches(graph, 'R', 2, false));
        return JSON.stringify(cards.filter(card => slots.has(card.id) && card.id !== 'R')
            .map(card => card.id + slots.get(card.id)).sort());
    };
    assert.equal(line({}), JSON.stringify(['B1', 'BB1', 'M2']), 'the biological parents by default');
    assert.equal(line({ preferAdoptiveParents: true }), JSON.stringify(['A1', 'AA1', 'W2']));
    assert.equal(line({ preferredParentalFamilies: { R: 'adoptive' } }), JSON.stringify(['A1', 'AA1', 'W2']));
    assert.equal(line({ temporaryParentalFamilies: new Map([['R', 'adoptive']]) }), JSON.stringify(['A1', 'AA1', 'W2']));
    assert.equal(line({}, 'AA'), JSON.stringify(['A1', 'AA1', 'W2']), 'the line shown from the adoptive side');
    // Choosing other parents recolors the tree without any change to the records.
    const view = { colors: { reference: 'R', preset: 2, collateral: false, fill: 'branch', palette: {} },
        preferredParentalFamilies: {}, temporaryParentalFamilies: new Map() };
    treeProjectViewState = () => view;
    treeColorSettings = () => view.colors;
    applyTreePalette = () => {};
    getPeople = () => twoPeople;
    centralFamilyRecords = () => twoFamilies.map(family => ({ ...family, projectId: 'p' }));
    prototypeSessionEditRevision = 1;
    const sceneUnder = (familyId, parents) =>
    {
        const cards = ['R', ...parents].map(id => ({ id, primary: true, occurrenceCount: 1 }));
        return { cards, byOccurrence: new Map(cards.map(card => [card.id, card])),
            colorFamilies: [{ id: familyId, canonicalId: familyId, parents, children: ['R'] }] };
    };
    const runtime = { projectId: 'p', workspace: { dataset: {}, classList: { add() {} } }, cards: { children: [] }, lines: { children: [] } };
    for (const [familyId, father, mother] of [['birth', 'B', 'M'], ['adoptive', 'A', 'W'], ['birth', 'B', 'M']])
    {
        view.temporaryParentalFamilies = new Map(familyId === 'adoptive' ? [['R', familyId]] : []);
        runtime.scene = sceneUnder(familyId, [father, mother]);
        refreshTreeColors(runtime);
        assert.equal(runtime.branchSlots.get(father), 1, familyId);
        assert.equal(runtime.branchSlots.get(mother), 2, familyId);
        const { branchResult } = runtime;
        refreshTreeColors(runtime);
        assert.equal(runtime.branchResult, branchResult, 'the same choice is not worked out again');
    }
    // Out of view the tree's own choice counts, and a parent it leaves out stays neutral.
    const outOfView = treeBranchGraph(twoPeople, twoFamilies);
    assert.equal(outOfView.parents.get('R')[0].parent, 'B');
    assert.equal(resolveTreeBranches(outOfView, 'R', 2, false).ancestor.has('A'), false);
    // A father recorded in one family and a mother in another both count.
    const apart = treeBranchGraph(twoPeople, [makeFamily('one', 'B', null, ['R']), makeFamily('two', null, 'M', ['R'])]);
    assert.equal(JSON.stringify(apart.parents.get('R').map(edge => edge.parent)), JSON.stringify(['B', 'M']));

    console.log('Deep real-projection pedigree collapse, expansion transfer, same-slot collapse, neutral ambiguity and parentage rules passed.');
}.toString() + ')()', elkContext);
