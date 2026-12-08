'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('elkjs/lib/elk.bundled.js');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const context = vm.createContext({ performance, document: { addEventListener() {} }, t: value => value, translateText: value => value,
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    clampNumber: (value, min, max) => Math.min(max, Math.max(min, value)) });
installI18n(context, { provenance: false });
for (const file of ['shared/relationships.js', 'modules/family-tree/relationships.js', 'core/state-tree-core.js',
    'modules/family-tree/tree-geometry.js', 'modules/family-tree/tree-elk-model.js',
    'modules/family-tree/tree-elk-layout.js', 'modules/family-tree/tree-renderer.js', 'modules/family-tree/tree-view.js'])
{
    const source = fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
    vm.runInContext(file === 'core/state-tree-core.js'
        ? source.slice(source.indexOf('function currentTreeFamilies('), source.indexOf('const topbar =')) : source, context);
}

function family(id, left, right, children, types)
{
    return { id, left, right, children, parentChildTypes: Object.fromEntries(children.flatMap(child =>
        [left, right].flatMap((parent, i) => parent ? [[parent + '|' + child, types[i]]] : []))) };
}

const families = [
    family('roots', 'root', null, ['birth', 'adopt'], ['Biological']),
    family('biological', 'birth', 'birthPartner', ['child', 'sibling'], ['Biological', 'Biological']),
    family('adoptive', 'adopt', 'adoptPartner', ['child', 'sibling'], ['Adoptive', 'Adoptive']),
    family('mixed', 'mixedA', 'mixedB', ['child'], ['Biological', 'Adoptive'])
];
const people = [...new Set(families.flatMap(f => [f.left, f.right, ...f.children]).filter(Boolean))]
    .map(id => ({ id, gender: ['birth', 'adopt', 'mixedA', 'root'].includes(id) ? 'male' : 'female' }));
const before = JSON.stringify([people, families]);
const project = (focusPersonId, options = {}) => context.buildFamilyTreeProjection(people, families,
    { ancestorGenerations: 2, descendantGenerations: 3, focusPersonId, ...options });
const selected = (projection, id = 'child') => [...projection.selectedParents.get(id) || []];
assert.deepEqual(selected(project('child')), ['biological']);
assert.deepEqual(selected(project('child', { preferAdoptiveParents: true })), ['adoptive']);
assert.deepEqual(selected(project('child', { preferredParentalFamilies: { child: 'mixed' },
    temporaryParentalFamilies: new Map([['child', 'gone']]) })), ['mixed']);
assert.deepEqual(selected(project('child', { preferredParentalFamilies: { child: 'mixed' },
    temporaryParentalFamilies: new Map([['child', 'adoptive']]) })), ['adoptive']);
assert.deepEqual(selected(project('birth', { preferAdoptiveParents: true, ancestorGenerations: 0 })), ['biological']);
assert.deepEqual(selected(project('child', { ancestorGenerations: 0 })), []);

const solo = family('solo', 'birth', null, ['child'], ['Adoptive']);
const split = [family('first', 'birth', null, ['child'], ['Biological']),
    family('second', null, 'adoptPartner', ['child'], [null, 'Biological'])];
assert.equal(context.selectTreeParentalFamily([solo], 'child', {}).id, 'solo');
assert.equal(context.selectTreeParentalFamily(split, 'child', {}).id, 'first');
assert.equal(context.selectTreeParentalFamily(split, 'child', {}, 'adoptPartner').id, 'second');
assert.equal(context.treeChildConnectorClass(solo, 'child'), 'tree-line descendant is-adoptive');
assert.equal(context.treeChildConnectorClass(families[3], 'child'), 'tree-line descendant is-mixed-parentage');
assert.equal(context.treeChildConnectorClass(family('unknown', 'birth', 'adoptPartner', ['child'], ['Adoptive']),
    'child'), 'tree-line descendant');

const p = (x, y) => ({ x, y });
const chains = context.treeConnectorRouteChains([
    { familyId: 'mixed-styles', childId: 'a', className: 'tree-line descendant',
        points: [p(0, 0), p(0, 10), p(10, 10), p(10, 20)] },
    { familyId: 'mixed-styles', childId: 'b', className: 'tree-line descendant is-adoptive',
        points: [p(0, 0), p(0, 10), p(20, 10), p(20, 20)] }
]);
assert.equal(chains.filter(chain => chain.points.some(point => point.x === 0 && point.y === 0)).length, 1);
assert.ok(chains.find(chain => chain.childIds.includes('b')).className.endsWith('is-adoptive'));

async function run()
{
    const solver = new ELK();
    for (const direction of ['DOWN', 'RIGHT'])
    {
        for (const options of [{}, { preferredParentalFamilies: { child: 'adoptive' } },
            { preferredParentalFamilies: { child: 'adoptive' }, temporaryParentalFamilies: new Map([['child', 'biological']]) }])
        {
            const projection = project('root', options);
            const model = context.prepareElkTreeInput(projection, new Map(), direction);
            const copies = model.people.filter(person => person.personId === 'child');
            assert.equal(copies.length, options.preferredParentalFamilies ? 1 : 2);
            for (const copy of copies)
                assert.equal(model.families.filter(f => f.children.includes(copy.id)).length, 1);
            const layout = await context.solveElkTree(model.people, model.families, direction,
                graph => solver.layout(JSON.parse(JSON.stringify(graph))), model.focusId);
            assert.deepEqual([...layout.issues], []);
            assert.ok(layout.passes <= 2);
            const scene = context.adaptElkTreeLayout(model, layout, projection);
            const controls = scene.parentalControls.filter(control => control.canonicalPersonId === 'child');
            assert.equal(controls.length, copies.length);
            assert.ok(controls.every(control => control.alternatives.length === 3));
            for (const control of controls)
            {
                const card = scene.positionedPeople.find(person => person.id === control.personId);
                assert.ok(card);
                assert.equal(control.width, 40);
                assert.equal(control.height, 28);
                const route = scene.connectorDescriptors.find(descriptor => descriptor.childId === control.canonicalPersonId
                    && descriptor.familyId === control.parentalFamily
                    && (direction === 'RIGHT'
                        ? Math.abs(descriptor.points.at(-1).x - (card.layoutX + card.width)) < .02
                        : Math.abs(descriptor.points.at(-1).y - card.layoutY) < .02
                            && Math.abs(descriptor.points.at(-1).x - (card.layoutX + card.width / 2)) < .02));
                assert.ok(route);
                const endpoint = route.points.at(-1);
                if (direction === 'RIGHT')
                {
                    assert.ok(Math.abs(control.x - endpoint.x - 4) < .02);
                    assert.ok(Math.abs(control.y + control.height / 2 - endpoint.y) < .02);
                }
                else
                {
                    assert.ok(Math.abs(control.x + control.width / 2 - endpoint.x) < .02);
                    assert.ok(Math.abs(card.layoutY - control.y - control.height - 10) < .02);
                    const focus = scene.focusControls.find(item => item.personId === control.personId);
                    if (focus)
                        assert.ok(Math.abs(control.y + control.height / 2 - focus.y - focus.height / 2) < .02);
                }
                const markup = context.renderTreeParentalControl(control);
                assert.ok(markup.includes('width:40px;height:28px'));
                assert.ok(markup.includes('>+2</button>'));
            }
            assert.ok(scene.connectorDescriptors.some(descriptor => descriptor.childId === 'child'
                && descriptor.className.endsWith('is-adoptive')) === !options.temporaryParentalFamilies);
        }
    }
    const shared = [
        family('birth-home', 'father', 'mother', ['elena'], ['Biological', 'Biological']),
        family('adoptive-home', 'adopter', 'mother', ['elena', 'sister'], ['Adoptive', 'Biological']),
        family('elena-home', 'spouse', 'elena', ['grandchild'], ['Biological', 'Biological'])
    ];
    const records = [...new Set(shared.flatMap(item => [item.left, item.right, ...item.children]))]
        .map(id => ({ id, gender: ['father', 'adopter', 'spouse'].includes(id) ? 'male' : 'female' }));
    const snapshot = JSON.stringify([shared, records]);
    for (const direction of ['DOWN', 'RIGHT'])
    {
        for (const choice of [
            { preferredParentalFamilies: { elena: 'adoptive-home' } },
            { temporaryParentalFamilies: new Map([['elena', 'adoptive-home']]) }
        ])
        {
            const projection = context.buildFamilyTreeProjection(records, shared, {
                focusPersonId: 'elena', ancestorGenerations: 2, descendantGenerations: 2, ...choice
            });
            assert.deepEqual(selected(projection, 'elena'), ['adoptive-home', 'birth-home']);
            const model = context.prepareElkTreeInput(projection, new Map(), direction);
            const copies = model.people.filter(person => person.personId === 'elena');
            const main = copies.find(person => person.primary);
            const duplicate = copies.find(person => !person.primary);
            assert.equal(copies.length, 2);
            assert.equal(model.focusId, main.id);
            for (const [familyId, member] of [['adoptive-home', main], ['birth-home', duplicate]])
                assert.deepEqual(Array.from(model.families.filter(item => item.children.includes(member.id)),
                    item => item.canonicalFamilyId), [familyId]);
            assert.deepEqual(Array.from(model.families.filter(item => item.parents.includes(main.id)),
                item => item.canonicalFamilyId), ['elena-home']);
            assert.ok(model.families.every(item => !item.parents.includes(duplicate.id)));
            const layout = await context.solveElkTree(model.people, model.families, direction,
                graph => solver.layout(JSON.parse(JSON.stringify(graph))), model.focusId);
            assert.deepEqual([...layout.issues], []);
            assert.ok(layout.passes <= 2 && !layout.paths.some(route => route.native));
        }
    }
    const limited = context.buildFamilyTreeProjection(records, shared, {
        focusPersonId: 'elena', ancestorGenerations: 0, descendantGenerations: 2,
        preferredParentalFamilies: { elena: 'adoptive-home' }
    });
    assert.deepEqual(selected(limited, 'elena'), []);
    const withoutNewBiologicalParent = [{ ...shared[0], parentChildTypes: {
        ...shared[0].parentChildTypes, 'father|elena': 'Step'
    } }, ...shared.slice(1)];
    const step = context.buildFamilyTreeProjection(records, withoutNewBiologicalParent, {
        focusPersonId: 'elena', ancestorGenerations: 2, preferredParentalFamilies: { elena: 'adoptive-home' }
    });
    assert.deepEqual(selected(step, 'elena'), ['adoptive-home']);
    assert.equal(JSON.stringify([shared, records]), snapshot);
    const fatherOnly = family('father-only', 'father', null, ['child'], ['Biological']);
    const couple = family('couple', 'father', 'mother', ['child'], ['Biological', 'Biological']);
    const alternate = family('alternate', 'adopter', 'mother', ['child'], ['Adoptive', 'Biological']);
    const subsetPeople = [
        { id: 'father', gender: 'male' }, { id: 'mother', gender: 'female' },
        { id: 'adopter', gender: 'male' }, { id: 'child', gender: 'female' }
    ];
    for (const direction of ['DOWN', 'RIGHT'])
        for (const households of [[fatherOnly, couple], [couple, fatherOnly]])
            for (const focusPersonId of ['child', 'father'])
                for (const options of [{}, { preferAdoptiveParents: true },
                    { preferredParentalFamilies: { child: 'father-only' } },
                    { preferredParentalFamilies: { child: 'stale' }, temporaryParentalFamilies: new Map([['child', 'father-only']]) }])
                {
                    const snapshot = JSON.stringify(households);
                    const projection = context.buildFamilyTreeProjection(subsetPeople, households, {
                        focusPersonId, ancestorGenerations: 2, descendantGenerations: 2, ...options
                    });
                    assert.deepEqual(selected(projection), ['couple']);
                    assert.equal(projection.parentalFamiliesByChild.has('child'), false);
                    assert.equal(projection.branchRoles.recordedParentFamilyCountByPerson.get('child'), 2);
                    const model = context.prepareElkTreeInput(projection, new Map(), direction);
                    const copies = model.people.filter(person => person.personId === 'child');
                    assert.equal(copies.length, 1);
                    const layout = await context.solveElkTree(model.people, model.families, direction,
                        graph => solver.layout(JSON.parse(JSON.stringify(graph))), model.focusId);
                    assert.deepEqual([...layout.issues], []);
                    assert.equal(context.adaptElkTreeLayout(model, layout, projection).parentalControls.length, 0);
                    assert.equal(JSON.stringify(households), snapshot);
                }
    const remapped = context.buildFamilyTreeProjection(subsetPeople, [fatherOnly, alternate, couple], {
        focusPersonId: 'child', ancestorGenerations: 2,
        preferredParentalFamilies: { child: 'alternate' }, temporaryParentalFamilies: new Map([['child', 'father-only']])
    });
    assert.deepEqual(selected(remapped), ['couple']);
    assert.deepEqual(Array.from(remapped.parentalFamiliesByChild.get('child'), item => item.id), ['alternate', 'couple']);
    const restored = context.buildFamilyTreeProjection(subsetPeople, [fatherOnly, alternate, couple], {
        focusPersonId: 'child', ancestorGenerations: 2, preferredParentalFamilies: { child: 'alternate' }
    });
    assert.deepEqual(selected(restored), ['alternate', 'couple']);
    const unknown = family('unknown', 'father', null, ['child'], ['Unknown parentage']);
    const unknownCouple = family('unknown-couple', 'father', 'mother', ['child'], ['Unknown parentage', 'Biological']);
    const equal = { ...fatherOnly, id: 'equal' };
    const differing = family('differing', 'father', null, ['child'], ['Adoptive']);
    const motherOnly = family('mother-only', null, 'mother', ['child'], [null, 'Biological']);
    const ids = candidates => Array.from(context.treeParentalFamilyCandidates(candidates, 'child').eligible, item => item.id);
    assert.deepEqual(ids([fatherOnly, equal, differing, motherOnly]), ['father-only', 'equal', 'differing', 'mother-only']);
    assert.deepEqual(ids([unknown, couple]), ['unknown', 'couple']);
    assert.deepEqual(ids([unknown, unknownCouple]), ['unknown-couple']);
    const secondCouple = family('second-couple', 'father', 'adopter', ['child'], ['Biological', 'Biological']);
    const mixedCouple = family('mixed-couple', 'father', 'adopter', ['child'], ['Biological', 'Adoptive']);
    const preferredSubset = { preferredParentalFamilies: { child: 'father-only' } };
    assert.equal(context.selectTreeParentalFamily([fatherOnly, secondCouple, couple], 'child', preferredSubset).id, 'second-couple');
    assert.equal(context.selectTreeParentalFamily([fatherOnly, mixedCouple, couple], 'child', preferredSubset).id, 'couple');
    assert.equal(JSON.stringify([people, families]), before);
    console.log('Parental family ranking, override, occurrence fallback, connector endpoints and shared rails passed in both orientations.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
