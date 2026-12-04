'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ELK = require('elkjs/lib/elk.bundled.js');

const context = vm.createContext({ performance, document: { addEventListener() {} }, t: value => value, translateText: value => value,
    clampNumber: (value, min, max) => Math.min(max, Math.max(min, value)) });
for (const file of ['shared/relationships.js', 'modules/family-tree/relationships.js', 'core/state-tree-core.js',
    'modules/family-tree/tree-geometry.js', 'modules/family-tree/tree-elk-model.js',
    'modules/family-tree/tree-elk-layout.js', 'modules/family-tree/tree-renderer.js', 'modules/family-tree/tree-view.js'])
{
    const source = fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
    vm.runInContext(file === 'core/state-tree-core.js'
        ? source.slice(source.indexOf('function currentTreePeople('), source.indexOf('const topbar =')) : source, context);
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
    assert.equal(JSON.stringify([people, families]), before);
    console.log('Parental family ranking, override, occurrence fallback, connector endpoints and shared rails passed in both orientations.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
