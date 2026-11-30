'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ELK = require('../../src/vendor/elkjs-0.12.1/lib/elk.bundled.js');

const context = vm.createContext({
    performance,
    t: value => value,
    translateText: value => value
});
for (const file of ['tree-elk-model.js', 'tree-geometry.js', 'tree-elk-layout.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree', file), 'utf8'), context);

const EPS = 0.02;

function runCase(people, families, direction, focusId = null)
{
    const sized = people.map(p => ({ ...p, width: 300, height: 124 }));
    const solver = new ELK();
    return context.solveElkTree(
        sized,
        families,
        direction,
        graph => solver.layout(JSON.parse(JSON.stringify(graph))),
        focusId
    );
}

function assertNoBoxOverlap(layout)
{
    for (let i = 0; i < layout.boxes.length; i++)
    {
        for (let k = i + 1; k < layout.boxes.length; k++)
        {
            const a = layout.boxes[i];
            const b = layout.boxes[k];
            const hit = a.x + a.w > b.x + EPS && b.x + b.w > a.x + EPS
                && a.y + a.h > b.y + EPS && b.y + b.h > a.y + EPS;
            assert.equal(hit, false, `Overlap between ${a.id} and ${b.id}`);
        }
    }
}

function railPositionsForFamily(layout, familyId, direction)
{
    const cross = direction === 'DOWN' ? 'y' : 'x';
    return [...new Set([...layout.paths]
        .filter(p => p.family === familyId && p.role === 'child' && p.points.length >= 3)
        .map(p => Math.round(p.points[1][cross] * 50)))];
}

function centerOf(box, direction)
{
    return direction === 'DOWN' ? box.x + box.w / 2 : box.y + box.h / 2;
}

function childSpan(layout, family, direction)
{
    const byId = new Map(layout.boxes.map(b => [b.id, b]));
    const centers = family.children.map(cid => centerOf(byId.get(cid), direction));
    const min = Math.min(...centers);
    const max = Math.max(...centers);
    return { min, max, mid: (min + max) / 2 };
}

// 1. Secondary-outward (5874-like): secondary partner exceeds ELK's 680 px cap,
//    pushes leaf sibling cleanly, and shares one rail lane with primary family.
function secondaryOutwardFixture()
{
    const people = [
        { id: 'gf', gender: 'male', generation: 0 },
        { id: 'gm', gender: 'female', generation: 0 },
        { id: 'sibBlock', gender: 'male', generation: 1 },
        { id: 'sibBlockPartner', gender: 'female', generation: 1 },
        { id: 'sibLeaf', gender: 'female', generation: 1 },
        { id: 'secPartner', gender: 'female', generation: 1 },
        { id: 'anchor', gender: 'male', generation: 1 },
        { id: 'primPartner', gender: 'female', generation: 1 },
        { id: 'blkChild1', gender: 'male', generation: 2 },
        { id: 'secChild1', gender: 'male', generation: 2 },
        { id: 'secChild2', gender: 'female', generation: 2 }
    ];
    const primChildren = Array.from({ length: 10 }, (_, i) =>
    {
        const id = `primChild${i + 1}`;
        people.push({ id, gender: 'male', generation: 2 });
        return id;
    });
    const families = [
        { id: 'fRoot', parents: ['gf', 'gm'], children: ['sibBlock', 'sibLeaf', 'anchor'] },
        { id: 'fBlock', parents: ['sibBlock', 'sibBlockPartner'], children: ['blkChild1'] },
        { id: 'fSec', parents: ['anchor', 'secPartner'], children: ['secChild1', 'secChild2'] },
        { id: 'fPrim', parents: ['anchor', 'primPartner'], children: primChildren }
    ];
    return { people, families };
}

// 2. Primary-outward (4160-like): wide secondary family keeps secondary partner centered,
//    primary pair slides outward over its disjoint children and pushes 2 leaf siblings.
function primaryOutwardFixture()
{
    const people = [
        { id: 'gf', gender: 'male', generation: 0 },
        { id: 'gm', gender: 'female', generation: 0 },
        { id: 'secPartner', gender: 'female', generation: 1 },
        { id: 'anchor', gender: 'male', generation: 1 },
        { id: 'primPartner', gender: 'female', generation: 1 },
        { id: 'sibRight1', gender: 'male', generation: 1 },
        { id: 'sibRight2', gender: 'female', generation: 1 },
        { id: 'pChild1', gender: 'male', generation: 2 },
        { id: 'pChild2', gender: 'female', generation: 2 },
        { id: 'pChild3', gender: 'male', generation: 2 }
    ];
    const secChildren = Array.from({ length: 8 }, (_, i) =>
    {
        const id = `secChild${i + 1}`;
        people.push({ id, gender: 'male', generation: 2 });
        return id;
    });
    const families = [
        { id: 'fRoot', parents: ['gf', 'gm'], children: ['anchor', 'sibRight1', 'sibRight2'] },
        { id: 'fPrim', parents: ['anchor', 'primPartner'], children: ['pChild1', 'pChild2', 'pChild3'] },
        { id: 'fSec', parents: ['anchor', 'secPartner'], children: secChildren }
    ];
    return { people, families };
}

// 3. Pushed sibling with own partner & child (3584-like subtree):
//    sibling couple and its child translate rigidly with primary-couple separation.
function siblingSubtreePushFixture()
{
    const people = [
        { id: 'gf', gender: 'male', generation: 0 },
        { id: 'gm', gender: 'female', generation: 0 },
        { id: 'secPartner', gender: 'female', generation: 1 },
        { id: 'anchor', gender: 'male', generation: 1 },
        { id: 'primPartner', gender: 'female', generation: 1 },
        { id: 'sibWithKid', gender: 'male', generation: 1 },
        { id: 'sibMate', gender: 'female', generation: 1 },
        { id: 'sibGrandKid', gender: 'male', generation: 2 },
        { id: 'pChild1', gender: 'male', generation: 2 },
        { id: 'pChild2', gender: 'female', generation: 2 }
    ];
    const secChildren = Array.from({ length: 6 }, (_, i) =>
    {
        const id = `sChild${i + 1}`;
        people.push({ id, gender: 'male', generation: 2 });
        return id;
    });
    const families = [
        { id: 'fRoot', parents: ['gf', 'gm'], children: ['anchor', 'sibWithKid'] },
        { id: 'fPrim', parents: ['anchor', 'primPartner'], children: ['pChild1', 'pChild2'] },
        { id: 'fSec', parents: ['anchor', 'secPartner'], children: secChildren },
        { id: 'fSib', parents: ['sibWithKid', 'sibMate'], children: ['sibGrandKid'] }
    ];
    return { people, families };
}

// 4. Blocked neighbor: sibling's partner has external visible parents so sibling subtree
//    cannot detach; layout must clamp safely with 0 overlaps or issues.
function blockedExternalParentFixture()
{
    const people = [
        { id: 'gf', gender: 'male', generation: 0 },
        { id: 'gm', gender: 'female', generation: 0 },
        { id: 'extFather', gender: 'male', generation: 0 },
        { id: 'extMother', gender: 'female', generation: 0 },
        { id: 'secPartner', gender: 'female', generation: 1 },
        { id: 'anchor', gender: 'male', generation: 1 },
        { id: 'primPartner', gender: 'female', generation: 1 },
        { id: 'sibAnchored', gender: 'male', generation: 1 },
        { id: 'extPartner', gender: 'female', generation: 1 },
        { id: 'pChild1', gender: 'male', generation: 2 },
        { id: 'pChild2', gender: 'female', generation: 2 },
        { id: 'extChild', gender: 'male', generation: 2 }
    ];
    const secChildren = Array.from({ length: 6 }, (_, i) =>
    {
        const id = `sChild${i + 1}`;
        people.push({ id, gender: 'male', generation: 2 });
        return id;
    });
    const families = [
        { id: 'fRoot', parents: ['gf', 'gm'], children: ['anchor', 'sibAnchored'] },
        { id: 'fExtParents', parents: ['extFather', 'extMother'], children: ['extPartner'] },
        { id: 'fPrim', parents: ['anchor', 'primPartner'], children: ['pChild1', 'pChild2'] },
        { id: 'fSec', parents: ['anchor', 'secPartner'], children: secChildren },
        { id: 'fSib', parents: ['sibAnchored', 'extPartner'], children: ['extChild'] }
    ];
    return { people, families };
}

(async () =>
{
    for (const direction of ['DOWN', 'RIGHT'])
    {
        // Case 1: Secondary outward
        {
            const { people, families } = secondaryOutwardFixture();
            const layout = await runCase(people, families, direction, 'anchor');
            assert.equal(layout.issues.length, 0, [...layout.issues].join('; '));
            assertNoBoxOverlap(layout);
            const byId = new Map(layout.boxes.map(b => [b.id, b]));
            const fSec = families.find(f => f.id === 'fSec');
            const secSpan = childSpan(layout, fSec, direction);
            const secJ = centerOf(layout.junctions.find(j => j.id === 'fSec'), direction);
            const secCenter = centerOf(byId.get('secPartner'), direction);
            assert.ok(Math.abs(secJ - secSpan.mid) < 40,
                `${direction}: secondary junction (${secJ}) should align near its child midpoint (${secSpan.mid})`);
            assert.ok(centerOf(byId.get('anchor'), direction) < secCenter);
            assert.ok(secCenter < centerOf(byId.get('sibLeaf'), direction));
            assert.deepEqual(railPositionsForFamily(layout, 'fPrim', direction),
                railPositionsForFamily(layout, 'fSec', direction),
                `${direction}: fPrim and fSec must share one rail lane`);
        }

        // Case 2: Primary outward
        {
            const { people, families } = primaryOutwardFixture();
            const layout = await runCase(people, families, direction, 'anchor');
            assert.equal(layout.issues.length, 0, [...layout.issues].join('; '));
            assertNoBoxOverlap(layout);
            const byId = new Map(layout.boxes.map(b => [b.id, b]));
            const fPrim = families.find(f => f.id === 'fPrim');
            const primSpan = childSpan(layout, fPrim, direction);
            const primJ = centerOf(layout.junctions.find(j => j.id === 'fPrim'), direction);
            assert.ok(Math.abs(primJ - primSpan.mid) < 80,
                `${direction}: primary junction (${primJ}) should align near fPrim childMid (${primSpan.mid})`);
            assert.ok(centerOf(byId.get('anchor'), direction) < centerOf(byId.get('primPartner'), direction));
            assert.ok(centerOf(byId.get('primPartner'), direction) < centerOf(byId.get('sibRight2'), direction));
            assert.deepEqual(railPositionsForFamily(layout, 'fPrim', direction),
                railPositionsForFamily(layout, 'fSec', direction),
                `${direction}: fPrim and fSec must share one rail lane`);
        }

        // Case 3: Sibling subtree integrity & rigid multi-row subtree support
        {
            const { people, families } = siblingSubtreePushFixture();
            const layout = await runCase(people, families, direction, 'anchor');
            assert.equal(layout.issues.length, 0, [...layout.issues].join('; '));
            assertNoBoxOverlap(layout);
            const byId = new Map(layout.boxes.map(b => [b.id, b]));
            const sibMid = (centerOf(byId.get('sibWithKid'), direction) + centerOf(byId.get('sibMate'), direction)) / 2;
            const grandKidCenter = centerOf(byId.get('sibGrandKid'), direction);
            assert.ok(Math.abs(grandKidCenter - sibMid) < 40,
                `${direction}: sibling child (${grandKidCenter}) stays rigidly aligned under couple (${sibMid})`);
            assert.deepEqual(railPositionsForFamily(layout, 'fPrim', direction),
                railPositionsForFamily(layout, 'fSec', direction),
                `${direction}: fPrim and fSec share one rail lane`);
        }

        // Case 4: Blocked neighbor (external-parent sibling stops cleanly)
        {
            const { people, families } = blockedExternalParentFixture();
            const layout = await runCase(people, families, direction, 'anchor');
            assert.equal(layout.issues.length, 0, [...layout.issues].join('; '));
            assertNoBoxOverlap(layout);
        }
    }

    console.log('Multi-partner separation: secondary outward, primary outward, rigid sibling subtree push and blocked bounds passed in DOWN and RIGHT.');
})().catch(error => { console.error(error); process.exitCode = 1; });
