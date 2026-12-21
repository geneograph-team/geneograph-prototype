'use strict';

// Copy, Duplicate and Cut bring the lines among the copied cards, and the
// families they draw, with new IDs; lines to cards left behind stay behind (#935).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const section = require('./source-section.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const relationships = read('geneograph-relationships.js');
const pointer = read('geneograph-pointer.js');

new Function('assert', [
    section(read('geneograph-connection-geometry.js'), 'geneoResolvableConnectionIds', 'geneoFamilyJunction'),
    section(read('geneograph-layout.js'), 'geneoFamilyPartnerNodes', 'geneoBoardContentBounds'),
    section(pointer, 'deleteGeneographSelectionWithDiagnosticsBody', 'geneoNodeHasSelectedAncestor'),
    section(pointer, 'geneoReferenceMovesWithNodes', 'geneoConnectionMoveSnapshot'),
    section(relationships, 'geneoPersonIdForNode', 'geneoHasAncestor'),
    section(relationships, 'rebuildGeneographSiblingFamily', 'geneoVisualConnectionResult'),
    section(relationships, 'geneoRemoveUnattachedLines', 'geneoObjectGroupNodes'),
    section(relationships, 'geneoSnapshotConnections', 'geneoDetachedPersonCopy'),
    section(relationships, 'pasteGeneographObjects', 'geneoSetSelectedObjectsProperty')
].join('\n') + `
const GENEO_WORLD_LIMIT = 1000000;
let diagram, selected, undo, ids, geneoObjectClipboard;
const card = (id, x, y, type = 'person') => ({ id, type, personId: type === 'person' ? 'p-' + id : null, parentPanelId: null,
    x, y, width: 200, height: 100, visible: true, locked: false });
const line = (id, kind, source, target, extra = {}) =>
    ({ id, kind, familyId: null, source, target, visible: true, style: {}, route: { mode: 'auto', waypoints: [] }, ...extra });
const reset = () =>
{
    diagram = {
        people: ['mother', 'father', 'child', 'uncle', 'kid'].map(id => ({ id: 'p-' + id, names: { given: id } })),
        assets: [],
        nodes: [card('mother', 0, 0), card('father', 400, 0), card('child', 200, 300), card('uncle', -400, 0),
            card('kid', 800, 300), card('note', 0, -300, 'sticky')],
        families: [
            { id: 'couple', partnerIds: ['p-mother', 'p-father'], relationshipType: 'Married', events: [{ type: 'Marriage' }],
                children: [{ personId: 'p-child', parentageType: 'unknown', parentChildTypes: { 'p-mother': 'Biological', 'p-father': 'Adopted' } }] },
            { id: 'siblings', partnerIds: [], relationshipType: 'Sibling relationship', children: [{ personId: 'p-mother' }, { personId: 'p-uncle' }] },
            { id: 'single', partnerIds: ['p-father'], relationshipType: 'Unknown relationship', children: [{ personId: 'p-kid' }] }
        ],
        connections: [
            line('partners', 'family-partner', { nodeId: 'mother', port: 'right' }, { nodeId: 'father', port: 'left' },
                { familyId: 'couple', style: { width: 3 }, route: { mode: 'manual', waypoints: [{ x: 300, y: 120 }] } }),
            line('childLine', 'family-child', { familyId: 'couple', port: 'bottom' }, { nodeId: 'child', port: 'top' },
                { familyId: 'couple', route: { mode: 'auto', waypoints: [], railY: 220 } }),
            line('sibling', 'family-sibling', { nodeId: 'uncle', port: 'right' }, { nodeId: 'mother', port: 'left' }, { familyId: 'siblings' }),
            line('kidLine', 'family-child', { nodeId: 'father', port: 'bottom' }, { nodeId: 'kid', port: 'top' }, { familyId: 'single' }),
            line('memo', 'visual', { nodeId: 'note', port: 'bottom' }, { connectionId: 'partners', at: .25 }, { branchId: 'couple' }),
            line('toUncle', 'visual', { nodeId: 'note', port: 'left' }, { nodeId: 'uncle', port: 'top' })
        ]
    };
    selected = []; undo = 0; ids = 0; geneoObjectClipboard = null;
};
const selectedGeneographDiagram = () => diagram;
const selectedGeneographBoard = () => ({ id: 'board' });
const getGeneographNode = id => diagram.nodes.find(node => node.id === id) || null;
const getGeneographFamily = id => diagram.families.find(family => family.id === id) || null;
const getGeneographConnection = id => diagram.connections.find(item => item.id === id) || null;
const geneoSelectedNodeIdSet = () => new Set(selected);
const selectedGeneographNodes = () => diagram.nodes.filter(node => selected.includes(node.id));
const selectedGeneographConnections = () => [];
const setGeneographNodeSelection = nodeIds => { selected = nodeIds; };
const selectGeneographCanvas = () => { selected = []; };
const geneoNodeEffectiveLocked = node => node.locked;
const geneoObjectGroupNodes = () => diagram.nodes.filter(node => selected.includes(node.id));
const geneoDetachedPersonCopy = person => structuredClone(person);
const createRuntimeId = prefix => prefix + '-' + (++ids);
const geneoNumber = (value, fallback, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const geneoCurrentViewportCenter = () => ({ x: 1000, y: 1000 });
const geneoContentCenter = () => ({ x: 0, y: 0 });
const geneoPushHistory = () => { undo++; };
const geneoToast = () => {};
const touchGeneographBoard = () => {}, renderGeneographEditorPreserveScroll = () => {}, pruneGeneographBoardAssets = () => {};
const deleteGeneographSelection = () => deleteGeneographSelectionWithDiagnosticsBody();
const byId = (items, id) => items.find(item => item.id === id);

// Every saved reference resolves and partner and child lines agree with their families.
const assertWhole = () =>
{
    const nodeIds = new Set(diagram.nodes.map(node => node.id));
    const familyIds = new Set(diagram.families.map(family => family.id));
    const peopleIds = new Set(diagram.people.map(person => person.id));
    assert.equal(geneoResolvableConnectionIds(diagram.connections, nodeIds, familyIds).size, diagram.connections.length, 'no dangling line');
    for (const connection of diagram.connections)
        if (connection.familyId) assert.ok(familyIds.has(connection.familyId), 'no dangling family on ' + connection.id);
    for (const family of diagram.families)
        for (const personId of [...family.partnerIds, ...family.children.map(child => child.personId)])
            assert.ok(peopleIds.has(personId), 'no dangling member in ' + family.id);
    for (const connection of diagram.connections.filter(item => item.kind === 'family-child'))
        assert.ok(getGeneographFamily(connection.familyId).children.some(child =>
            child.personId === getGeneographNode(connection.target.nodeId).personId), 'a child line has its child');
};
const pasteSelection = () => { assert.equal(copyGeneographSelection(), true); return pasteGeneographObjects(); };

// A family group with its note copies every line among them, and nothing else.
reset();
const original = structuredClone(diagram);
selected = ['mother', 'father', 'child', 'note'];
assert.equal(pasteSelection(), true);
assert.equal(undo, 1, 'the paste is one Undo step');
const copies = new Map(['mother', 'father', 'child', 'note'].map((id, index) => [id, diagram.nodes[original.nodes.length + index]]));
const copyOf = id => copies.get(id);
assert.deepEqual(selected, [...copies.values()].map(node => node.id));
const newLines = diagram.connections.slice(original.connections.length);
assert.deepEqual(newLines.map(item => item.kind), ['family-partner', 'family-child', 'visual'], 'internal lines only');
assert.deepEqual(diagram.connections.slice(0, original.connections.length), original.connections, 'the originals stay as they were');
assert.deepEqual(diagram.families.slice(0, original.families.length), original.families);
const [partners, childLine, memo] = newLines;
const family = diagram.families.at(-1);
assert.equal(diagram.families.length, 4, 'only the couple is copied');
assert.ok(!original.families.some(item => item.id === family.id) && !original.connections.some(item => newLines.some(copy => copy.id === item.id)), 'new IDs');
assert.deepEqual([partners.familyId, childLine.familyId, childLine.source.familyId], [family.id, family.id, family.id]);
assert.deepEqual([partners.source.nodeId, partners.target.nodeId, childLine.target.nodeId, memo.source.nodeId],
    ['mother', 'father', 'child', 'note'].map(id => copyOf(id).id));
assert.deepEqual(family.partnerIds, [copyOf('mother').personId, copyOf('father').personId]);
assert.deepEqual(family.children, [{ personId: copyOf('child').personId, parentageType: 'unknown',
    parentChildTypes: { [copyOf('mother').personId]: 'Biological', [copyOf('father').personId]: 'Adopted' } }], 'parentage follows the copies');
assert.deepEqual([family.relationshipType, family.events], ['Married', [{ type: 'Marriage' }]]);
assert.deepEqual([memo.target.connectionId, memo.target.at, memo.branchId], [partners.id, .25, family.id], 'an attached line stays on the copied line');
const dx = copyOf('mother').x, dy = copyOf('mother').y;
assert.deepEqual([partners.style, partners.route], [{ width: 3 }, { mode: 'manual', waypoints: [{ x: 300 + dx, y: 120 + dy }] }], 'bends move with the cards');
assert.equal(childLine.route.railY, 220 + dy);
assertWhole();

// A second paste is independent of the first.
const before = diagram.connections.length;
assert.equal(pasteGeneographObjects(), true);
assert.equal(diagram.connections.length, before + 3);
assert.equal(new Set(diagram.connections.map(item => item.id)).size, diagram.connections.length);
assert.equal(diagram.families.length, 5);
assertWhole();

// Lines to cards left behind stay behind; a couple needs both partners.
reset();
selected = ['mother', 'child', 'note'];
pasteSelection();
assert.equal(diagram.connections.length, original.connections.length, 'no line among mother, child and note');
assert.equal(diagram.families.length, original.families.length);
assertWhole();

// Siblings and a single parent's child keep their families; the sibling family takes the copies only.
reset();
selected = ['mother', 'uncle', 'father', 'kid'];
assert.equal(duplicateGeneographSelection(), true);
const kinds = diagram.connections.slice(original.connections.length).map(item => item.kind);
assert.deepEqual(kinds, ['family-partner', 'family-sibling', 'family-child']);
const [siblings, single] = diagram.families.slice(-2).sort((a, b) => a.partnerIds.length - b.partnerIds.length);
assert.equal(siblings.relationshipType, 'Sibling relationship');
assert.deepEqual(siblings.children.map(child => byId(diagram.people, child.personId).names.given), ['mother', 'uncle']);
assert.ok(siblings.children.every(child => !child.personId.startsWith('p-')), 'the copy is a family of the copies');
assert.deepEqual(single.partnerIds.map(id => byId(diagram.people, id).names.given), ['father']);
const couple = diagram.families.find(item => item.relationshipType === 'Married' && !original.families.some(old => old.id === item.id));
assert.deepEqual(couple.children, [], 'a child not copied is not a member of the copy');
assertWhole();

// A copied parent without the other parent keeps parentage to the one that stays.
reset();
diagram.connections.find(item => item.id === 'childLine').source = { nodeId: 'mother', port: 'bottom' };
selected = ['mother', 'child'];
pasteSelection();
const halfFamily = diagram.families.at(-1);
assert.equal(halfFamily.partnerIds.length, 1);
assert.deepEqual(halfFamily.children.map(child => [child.parentageType, child.parentChildTypes]), [['Biological', undefined]]);
assertWhole();

// Cut and paste puts the same people back with their lines, under new IDs.
reset();
selected = ['mother', 'father', 'child', 'note'];
assert.equal(cutGeneographSelection(), true);
assert.deepEqual(diagram.connections, [], 'cut takes the lines of its cards and the families it empties');
assert.ok(!diagram.families.some(item => item.id === 'couple'));
assert.equal(pasteGeneographObjects(), true);
assert.equal(geneoObjectClipboard, null);
const restored = diagram.families.find(item => item.relationshipType === 'Married');
assert.deepEqual(restored.partnerIds, ['p-mother', 'p-father'], 'cut people keep their IDs');
assert.deepEqual(diagram.connections.map(item => item.kind), ['family-partner', 'family-child', 'visual']);
assert.equal(diagram.people.length, 5, 'cut makes no new people');
assertWhole();

// Deleted parents leave the child's family, so they no longer count as recorded parents.
const parentsOf = personId => diagram.families.filter(item => item.children.some(child => child.personId === personId)).flatMap(item => item.partnerIds);
const remove = (...nodeIds) => { selected = nodeIds; deleteGeneographSelection(); assertWhole(); };
reset();
remove('mother', 'father');
assert.deepEqual(parentsOf('p-child'), []);
assert.deepEqual(parentsOf('p-kid'), []);
assert.ok(!diagram.connections.some(item => item.kind === 'family-child'));

// The other parent stays with the child, the line and their own parentage.
reset();
remove('mother');
assert.deepEqual(parentsOf('p-child'), ['p-father']);
assert.deepEqual(getGeneographFamily('couple').children, [{ personId: 'p-child', parentageType: 'Adopted' }]);
assert.ok(getGeneographConnection('childLine'));
remove('child');
assert.deepEqual(getGeneographFamily('couple').children, [], 'a deleted child leaves too');

// A person with another card keeps the families its lines still show.
reset();
diagram.nodes.push({ ...card('father2', 900, 0), personId: 'p-father' }, { ...card('child2', 0, 600), personId: 'p-child' });
remove('father');
assert.deepEqual(parentsOf('p-child'), ['p-mother', 'p-father']);
assert.deepEqual(parentsOf('p-kid'), [], 'the only line to this child went with the card');
remove('child');
assert.deepEqual(parentsOf('p-child'), [], 'the other card of the child has no line');

// Deleting one of two lines to the same child keeps the relationship until the last one goes.
reset();
diagram.nodes.push({ ...card('kid2', 1200, 300), personId: 'p-kid' });
diagram.connections.push(line('kidLine2', 'family-child', { nodeId: 'father', port: 'bottom' }, { nodeId: 'kid2', port: 'top' }, { familyId: 'single' }));
removeGeneographRelationship('kidLine');
assert.deepEqual(parentsOf('p-kid'), ['p-father']);
removeGeneographRelationship('kidLine2');
assert.deepEqual(parentsOf('p-kid'), []);
assertWhole();
`)(assert);

console.log('object copy connections: ok');
