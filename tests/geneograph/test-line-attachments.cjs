'use strict';

// Visual lines that start from or end on other lines: where they meet, what
// may connect, and which saved lines are valid.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('./source-section.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const relationships = read('geneograph-relationships.js');
const history = read('geneograph-history-selection.js');
const pointer = read('geneograph-pointer.js');

const card = (id, x, y) => ({ id, personId: 'p-' + id, type: 'person', x, y, width: 200, height: 100, visible: true });
const line = (id, kind, source, target, extra = {}) =>
    ({ id, kind, source, target, visible: true, style: {}, route: { mode: 'auto', waypoints: [] }, ...extra });
const diagram = {
    canvas: { snapToGrid: false },
    nodes: [card('mother', 0, 0), card('father', 400, 0), card('child', 100, 400), card('other', 500, 400),
        { ...card('note', 200, -400), type: 'sticky', personId: null }],
    families: [{ id: 'f', partnerIds: ['p-mother', 'p-father'], children: [{ personId: 'p-child' }] }],
    connections: [
        line('partners', 'family-partner', { nodeId: 'mother', port: 'right' }, { nodeId: 'father', port: 'left' }, { familyId: 'f' }),
        line('childLine', 'family-child', { familyId: 'f', port: 'bottom' }, { nodeId: 'child', port: 'top' }, { familyId: 'f' }),
        line('memo', 'visual', { nodeId: 'note', port: 'bottom' }, { connectionId: 'partners' }),
        line('deep', 'visual', { connectionId: 'memo', at: .5 }, { nodeId: 'other', port: 'top' })
    ]
};
const context = vm.createContext({
    GENEO_GRID_SIZE: 20, geneoNumber: (value, fallback) => Number.isFinite(value) ? value : fallback,
    selectedGeneographDiagram: () => diagram,
    getGeneographNode: id => diagram.nodes.find(node => node.id === id) || null,
    getGeneographConnection: id => diagram.connections.find(item => item.id === id) || null,
    getGeneographFamily: id => diagram.families.find(family => family.id === id) || null,
    geneoPersonIdForNode: id => diagram.nodes.find(node => node.id === id)?.personId || null,
    geneoHasAncestor: () => false,
    geneoText: key => key, geneoNodeEffectiveVisible: node => node.visible,
    geneoEffectiveConnectionStyle: () => ({ width: 2, cornerRadius: 8, line: { enabled: true } }),
    geneoCanvasPointForNode: (node, port) => ({
        x: port === 'left' ? node.x : port === 'right' ? node.x + node.width : node.x + node.width / 2,
        y: port === 'top' ? node.y : port === 'bottom' ? node.y + node.height : node.y + node.height / 2 })
});
vm.runInContext([read('geneograph-connection-geometry.js'),
    section(relationships, 'geneoVisualConnectionResult', 'createGeneographPartnerRelationship'),
    section(history, 'geneoConnectionReferenceNodes', 'geneoNodeEffectiveLocked'),
    section(pointer, 'geneoConnectionCandidateExists', 'geneoConnectionTipText')].join('\n'), context);
const run = source => { const value = vm.runInContext(source, context); return value === undefined ? value : JSON.parse(JSON.stringify(value)); };
const points = id => run(`geneoConnectionPoints(getGeneographConnection('${id}'))`);
const reach = (source, target, purpose = 'automatic') =>
    run(`canCreateGeneographConnection(${JSON.stringify(source)}, ${JSON.stringify(target)}, '${purpose}')`);

assert.deepEqual(points('partners'), [{ x: 200, y: 50 }, { x: 400, y: 50 }]);
assert.deepEqual(points('memo').at(-1), { x: 300, y: 50 }, 'without a share the line meets the middle');
diagram.nodes[1].x = 600;
assert.deepEqual(points('memo').at(-1), { x: 400, y: 50 }, 'an attached line follows the line under it');
const [start] = points('deep');
const host = points('memo');
assert.ok(host.slice(1).some((end, index) => start.x >= Math.min(host[index].x, end.x) - .01 && start.x <= Math.max(host[index].x, end.x) + .01
    && start.y >= Math.min(host[index].y, end.y) - .01 && start.y <= Math.max(host[index].y, end.y) + .01), 'a chained line starts on its host');

const pick = (id, x, y, snap = 12) => run(`geneoLineReferenceAt([{ connection: getGeneographConnection('${id}'),
    points: geneoConnectionPoints(getGeneographConnection('${id}')) }], { x: ${x}, y: ${y} }, ${snap})`);
assert.deepEqual(pick('partners', 405, 52), { familyId: 'f', port: 'bottom' }, 'the middle of a partner line is the family point');
assert.deepEqual(pick('partners', 250, 52), { connectionId: 'partners', at: .125 });
diagram.connections.push(line('plain', 'visual', { nodeId: 'mother', port: 'right' }, { nodeId: 'father', port: 'left' }));
assert.deepEqual(pick('plain', 405, 52), { connectionId: 'plain' }, 'other lines snap to their middle');
diagram.connections.pop();

const onPartners = { connectionId: 'partners' }, couple = { familyId: 'f', port: 'bottom' };
assert.equal(reach({ nodeId: 'other', port: 'top' }, couple).kind, 'family-child', 'the family point still adds a child');
assert.deepEqual(reach({ nodeId: 'note', port: 'bottom' }, couple),
    { valid: true, kind: 'visual', source: { nodeId: 'note', port: 'bottom' }, target: onPartners }, 'anything else attaches to the partner line');
assert.deepEqual(reach(couple, { nodeId: 'other', port: 'top' }, 'visual').source, onPartners);
assert.equal(reach({ nodeId: 'other', port: 'top' }, { connectionId: 'childLine', at: .4 }).kind, 'visual', 'a line end is never a relationship');
assert.equal(reach(couple, { connectionId: 'partners', at: .2 }).valid, false, 'a line cannot connect to itself');
assert.equal(reach({ connectionId: 'memo' }, { connectionId: 'childLine' }).kind, 'visual');
assert.equal(run(`geneoConnectionCandidateExists({ nodeId: 'note', port: 'bottom' }, { connectionId: 'partners' }, 'visual')`), true);
assert.equal(run(`geneoConnectionCandidateExists({ nodeId: 'note', port: 'bottom' }, { connectionId: 'partners', at: .2 }, 'visual')`), false);

const visible = id => run(`geneoConnectionEffectiveVisible(getGeneographConnection('${id}'))`);
diagram.connections[0].visible = false;
assert.equal(visible('memo'), true, 'hiding only the line underneath keeps the attached line');
diagram.nodes[1].visible = false;
assert.equal(visible('deep'), false, 'hiding its cards hides lines attached further along');
diagram.nodes[1].visible = true;
diagram.connections[0].visible = true;

const resolvable = connections => run(`[...geneoResolvableConnectionIds(${JSON.stringify(connections)}, new Set(['a', 'b']), new Set(['f']))]`);
const a = { nodeId: 'a' }, b = { nodeId: 'b' };
assert.deepEqual(resolvable([line('two', 'visual', { connectionId: 'one' }, a), line('one', 'visual', a, b)]).sort(), ['one', 'two'], 'order does not matter');
assert.deepEqual(resolvable([line('one', 'visual', a, { connectionId: 'two' }), line('two', 'visual', { connectionId: 'one' }, b)]), [], 'a circle is invalid');
assert.deepEqual(resolvable([line('self', 'visual', a, { connectionId: 'self' }), line('lost', 'visual', a, { connectionId: 'gone' })]), []);
assert.deepEqual(resolvable([line('one', 'visual', a, b), line('kin', 'family-child', { connectionId: 'one' }, b)]), ['one'], 'only visual lines attach to lines');
console.log('Geneograph lines attach to other lines.');
