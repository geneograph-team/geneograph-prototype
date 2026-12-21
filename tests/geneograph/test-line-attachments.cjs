'use strict';

// Visual lines that start from or end on other lines: where they meet, what
// may connect, which saved lines are valid, and how family lines become visual and back.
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
    GENEO_GRID_SIZE: 20, GENEO_TOP_ROUTE_CLEARANCE: 28, snapGeneographCoordinate: value => Math.round(value / 20) * 20, geneoNumber: (value, fallback) => Number.isFinite(value) ? value : fallback,
    selectedGeneographDiagram: () => diagram, selectedGeneographBoard: () => ({ id: 'b', modifiedAt: '' }),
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
    section(read('geneograph-layout.js'), 'geneoFamilyPartnerNodes', 'geneoBoardContentBounds'),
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

// A partner line joins the facing sides of its cards until it is bent by hand.
const [mother, father] = diagram.nodes, partners = diagram.connections[0];
Object.assign(mother, { x: 900, width: 300 });
assert.deepEqual(points('partners'), [{ x: 900, y: 50 }, { x: 800, y: 50 }], 'a card moved to the other side swaps the sides');
assert.deepEqual(run(`geneoFamilyJunction('f')`), { x: 850, y: 50 }, 'the family point stays in the middle of the gap');
assert.deepEqual([partners.source.port, partners.target.port], ['right', 'left'], 'drawing does not change the record');
assert.deepEqual(run(`(() => { const saved = geneoConnectionEnds(getGeneographConnection('partners')); return [saved.source.port, saved.target.port]; })()`), ['left', 'right']);
partners.route = { mode: 'manual', waypoints: [{ x: 850, y: 300 }] };
assert.deepEqual(points('partners'), [{ x: 1200, y: 50 }, { x: 850, y: 300 }, { x: 600, y: 50 }], 'a bent line keeps its saved sides');
partners.route = { mode: 'auto', waypoints: [] };
Object.assign(mother, { x: 0, width: 200 });
assert.deepEqual(points('partners'), [{ x: 200, y: 50 }, { x: 600, y: 50 }]);

// Lines drawn in one pass share their lookups; the routes stay the same as one by one (#930).
const before = { nodes: diagram.nodes, families: diagram.families, connections: diagram.connections };
Object.assign(diagram, { nodes: [], families: [], connections: [] });
for (let row = 0; row < 6; row++)
    for (let column = 0; column < 8; column++)
        diagram.nodes.push({ ...card('g' + row + column, column * 260 + row * 37 % 90, row * 230 + column * 53 % 60), width: 120 + (row * 7 + column * 31) % 160 });
for (let index = 0; index < 20; index++)
{
    const at = (row, column) => 'g' + row % 6 + column % 8, id = 'r' + index;
    diagram.families.push({ id, partnerIds: ['p-' + at(index, index), 'p-' + at(index, index + 3)], children: [] });
    diagram.connections.push(line('a' + id, 'family-partner', { nodeId: at(index, index), port: 'right' }, { nodeId: at(index, index + 3), port: 'left' }, { familyId: id }));
    for (let child = 0; child <= index % 3; child++)
        diagram.connections.push(line('c' + child + id, 'family-child', { familyId: id, port: 'bottom' }, { nodeId: at(index + 2, index + child * 2), port: 'top' }, { familyId: id }));
}
const allRoutes = `(() => { const routes = geneoFamilyChildBusGroupsBody(selectedGeneographDiagram());
    return [routes.buses.map(bus => [bus.connectionIds, bus.railY]), [...routes.laneByConnection], selectedGeneographDiagram().connections.map(item => geneoConnectionPoints(item, routes))]; })()`;
const apart = run(allRoutes);
assert.ok(apart[0].length && apart[1].length && apart[2].some(route => route.length > 4), 'the sample has shared rails and detours');
assert.deepEqual(run(`geneoWithDiagramIndex(() => ${allRoutes})`), apart);
diagram.nodes.forEach(node => { node.x += node.id.charCodeAt(2) * 11 % 70; });
assert.deepEqual(run(`geneoWithDiagramIndex(() => ${allRoutes})`), run(allRoutes), 'a later pass starts from the moved cards');
assert.equal(run('geneoDiagramIndex'), null);
Object.assign(diagram, before);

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

// A visual line between two top or two bottom sockets runs past both cards, not along their edges (#933).
const sameSide = { ...before, nodes: [card('a', 0, 0), { ...card('b', 400, 0), height: 160 }], families: [], connections: [] };
Object.assign(diagram, sameSide);
const [cardA, cardB] = diagram.nodes;
const join = (port, extra) => { diagram.connections = [line('same', 'visual', { nodeId: 'a', port }, { nodeId: 'b', port }, extra)]; return points('same'); };
assert.deepEqual(join('top'), [{ x: 100, y: 0 }, { x: 100, y: -40 }, { x: 500, y: -40 }, { x: 500, y: 0 }]);
assert.deepEqual(join('bottom'), [{ x: 100, y: 100 }, { x: 100, y: 200 }, { x: 500, y: 200 }, { x: 500, y: 160 }]);
const manual = { route: { mode: 'manual', waypoints: [{ x: 300, y: 50 }] } };
assert.deepEqual(join('top', manual), [{ x: 100, y: 0 }, { x: 300, y: 50 }, { x: 500, y: 0 }], 'a line bent by hand keeps its bends');
cardB.y = -90;
assert.deepEqual(join('top')[1], { x: 100, y: -130 }, 'the higher card sets the height');
diagram.canvas.snapToGrid = true;
assert.deepEqual(join('top')[1], { x: 100, y: -140 }, 'the grid never brings the line closer');
diagram.canvas.snapToGrid = false;
Object.assign(cardB, { x: 20, y: 300 });
const stacked = join('top');
assert.deepEqual(stacked, [{ x: 100, y: 0 }, { x: 100, y: -40 }, { x: 240, y: -40 }, { x: 240, y: 260 }, { x: 120, y: 260 }, { x: 120, y: 300 }], 'a card behind the other is reached around its side');
diagram.connections[0] = line('same', 'visual', { nodeId: 'b', port: 'top' }, { nodeId: 'a', port: 'top' });
assert.deepEqual(points('same'), [...stacked].reverse(), 'the direction does not change the route');
Object.assign(cardB, { x: 400, y: 0 });
context.state = { geneoTool: 'connect', geneoConnectionDraft: { nodeId: 'a', port: 'top' } };
context.geneoConnectionToolStyle = () => ({ width: 2 });
context.geneoSiblingFamilyForPerson = () => null;
diagram.connections = [];
const preview = purpose =>
{
    context.geneoConnectionToolRuntime = { purpose };
    return run(`geneoConnectionPreviewPoints({ nodeId: 'a', port: 'top' }, { x: 500, y: 0 }, { nodeId: 'b', port: 'top' })`);
};
assert.deepEqual(preview('visual'), join('top'), 'the preview shows the line that will be drawn');
diagram.connections = [];
assert.equal(preview('automatic').length, 2, 'a family line keeps its preview');
Object.assign(diagram, before);

// While a connection is drawn, each point shows what it would make (#928).
const targetKinds = (source, purpose = 'automatic') =>
{
    context.state = { geneoTool: 'connect', geneoConnectionDraft: source };
    context.geneoConnectionToolRuntime = { purpose };
    return reference => run(`geneoConnectionTargetKind(${JSON.stringify(reference)})`);
};
const on = (nodeId, port) => ({ nodeId, port });
assert.equal(targetKinds(null)(on('mother', 'top')), 'open', 'before a start every point is open');
let kindOf = targetKinds(on('mother', 'bottom'));
assert.equal(kindOf(on('mother', 'bottom')), 'source');
assert.equal(kindOf(on('mother', 'left')), 'none', 'a card cannot connect to itself');
assert.deepEqual(['top', 'right', 'bottom', 'left'].map(port => kindOf(on('other', port))), ['family', 'none', 'none', 'none']);
assert.equal(kindOf(on('child', 'top')), 'none', 'an existing child is not offered again');
assert.equal(kindOf(on('note', 'left')), 'visual');
kindOf = targetKinds(couple);
assert.equal(kindOf(couple), 'source');
assert.deepEqual(['top', 'left'].map(port => kindOf(on('other', port))), ['family', 'visual'], 'a couple adds a child at the top socket only');
assert.equal(kindOf(on('note', 'bottom')), 'none', 'a repeated line is not offered');
assert.equal(targetKinds(on('mother', 'bottom'), 'visual')(on('other', 'left')), 'visual', 'the visual purpose opens every socket');
assert.equal(run(`(() => { const fast = geneoIndexedConnectionLookup(selectedGeneographDiagram());
    return [fast.hasAncestor('p-mother', 'p-child'), fast.hasAncestor('p-child', 'p-mother'), fast.personIdForNode('note')].join(); })()`),
'true,false,', 'the indexed lookup reads the same families and cards');
context.state.geneoTool = 'pan';
assert.equal(run('geneoConnectionTargetsKey()'), null, 'nothing is marked outside the Connect tool');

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
// Making family lines visual keeps the couple, every child and the drawing.
const family = () => ({
    canvas: { snapToGrid: true }, connectionDefaults: { arrows: 'end' },
    nodes: [card('mother', 0, 0), card('father', 400, 0), card('one', 0, 400), card('two', 300, 400), card('three', 600, 400),
        card('single', 1200, 0), card('kid', 1200, 400), card('sis', 1600, 400)],
    families: [{ id: 'f', partnerIds: ['p-mother', 'p-father'], children: ['one', 'two', 'three'].map(id => ({ personId: 'p-' + id })) },
        { id: 'g', partnerIds: ['p-single'], children: [{ personId: 'p-kid' }] },
        { id: 's', partnerIds: [], children: [{ personId: 'p-kid' }, { personId: 'p-sis' }] }],
    connections: [
        line('couple', 'family-partner', { nodeId: 'mother', port: 'right' }, { nodeId: 'father', port: 'left' }, { familyId: 'f' }),
        ...['one', 'two', 'three'].map(id => line(id + 'Line', 'family-child', { familyId: 'f', port: 'bottom' }, { nodeId: id, port: 'top' },
            { familyId: 'f', route: { mode: 'auto', waypoints: [], railY: 260 } })),
        line('kidLine', 'family-child', { nodeId: 'single', port: 'bottom' }, { nodeId: 'kid', port: 'top' }, { familyId: 'g' }),
        line('sisters', 'family-sibling', { nodeId: 'kid', port: 'top' }, { nodeId: 'sis', port: 'top' }, { familyId: 's' }),
        line('memo', 'visual', { nodeId: 'sis', port: 'bottom' }, { connectionId: 'couple' })
    ]
});
Object.assign(context, { toasts: [], undo: 0, geneoToast: (key, options) => context.toasts.push([key, options?.count]),
    geneoPushHistory: () => { context.undo++; }, touchGeneographBoard() {}, renderGeneographEditorPreserveScroll() {} });
vm.runInContext(section(relationships, 'rebuildGeneographSiblingFamily', 'geneoVisualConnectionResult')
    + section(relationships, 'makeGeneographConnectionsVisual', 'geneoRemoveUnattachedLines'), context);
const convert = ids =>
{
    Object.assign(diagram, family());
    context.toasts = []; context.undo = 0;
    const before = diagram.connections.map(item => points(item.id));
    run(`makeGeneographConnectionsVisual(${JSON.stringify(ids)}.map(getGeneographConnection))`);
    assert.deepEqual(diagram.connections.map(item => points(item.id)), before, `converting ${ids} keeps the drawing`);
    return Object.fromEntries(diagram.connections.map(item => [item.id, item]));
};
const kinds = lines => Object.values(lines).filter(item => item.kind !== 'visual').map(item => item.id);

let lines = convert(['oneLine', 'twoLine', 'threeLine']);
assert.deepEqual(kinds(lines), ['couple', 'kidLine', 'sisters'], 'the shared line converts with every child, and nothing else');
assert.deepEqual(JSON.parse(JSON.stringify(lines.twoLine.source)), { connectionId: 'couple' }, 'children start between both parents');
assert.deepEqual(diagram.families[0].children, []);
assert.equal(lines.oneLine.style.arrows, 'none', 'a family line had no arrows');
assert.deepEqual([context.undo, context.toasts], [1, []]);
assert.equal(run('geneoFamilyChildBusGroups().buses.length'), 1, 'the children still share one line');
assert.equal(run('geneoFamilyChildBusGroups().buses[0].arrowStart'), false);
lines.threeLine.style.arrows = 'both';
diagram.connections.forEach(item => { item.style.arrows ??= 'none'; });
context.geneoEffectiveConnectionStyle = item => ({ width: 2, cornerRadius: 8, line: { enabled: true }, arrows: 'none', ...item.style });
assert.equal(run('geneoFamilyChildBusGroups().buses[0].arrowStart'), true, 'one start arrow sits on the shared part');

lines = convert(['twoLine']);
assert.deepEqual(kinds(lines), ['couple', 'oneLine', 'threeLine', 'kidLine', 'sisters'], 'one child leaves the rest of the family as it is');
assert.deepEqual(diagram.families[0].children.map(child => child.personId), ['p-one', 'p-three']);

lines = convert(['couple']);
assert.deepEqual(kinds(lines), ['kidLine', 'sisters'], 'a partner line takes its children with it');
assert.deepEqual(diagram.families.map(item => item.id), ['g', 's']);
assert.deepEqual(context.toasts, [['makeVisual.attachedToo', 3]]);
assert.equal(context.undo, 1);
assert.deepEqual(JSON.parse(JSON.stringify(lines.memo.target)), { connectionId: 'couple' }, 'lines attached before stay attached');

lines = convert(['kidLine', 'sisters']);
assert.deepEqual(JSON.parse(JSON.stringify(lines.kidLine.source)), { nodeId: 'single', port: 'bottom' });
assert.deepEqual(diagram.families.map(item => item.id), ['f', 'g']);
// Visual lines become family lines again, with the meaning the user picks.
const plain = value => JSON.parse(JSON.stringify(value));
const genders = { 'p-mother': 'female', 'p-father': 'male', 'p-single': 'male' };
let created = 0;
Object.assign(context, { i18nLanguage: () => 'en', geneoText: (key, options) => options ? `${key} ${Object.values(options).join(' / ')}` : key,
    getGeneographPerson: id => ({ id, gender: genders[id] || 'unknown' }), geneoPersonDisplayName: person => person.id.slice(2),
    createRuntimeId: prefix => `${prefix}-${++created}`, createRelationshipEvent: (tag, type, extra) => ({ gedcomTag: tag, ...extra }),
    biologicalParentRecordedText: (parents, gender) => parents.length > 1 || parents.some(parent => parent.gender === gender) ? 'recorded' : '',
    peopleText: key => key, showToast: message => context.toasts.push([message]),
    geneoCreateConnection: (kind, source, target, familyId) => ({ id: `line-${++created}`, kind, source, target, familyId, style: {}, route: { mode: 'auto', waypoints: [] } }) });
vm.runInContext(section(relationships, 'findGeneographFamilyForPartners', 'geneoPersonIdForNode')
    + section(relationships, 'geneoHasAncestor', 'rebuildGeneographSiblingFamily')
    + section(relationships, 'geneoBoardParentageValue', 'geneoEnsureSingleParentFamily')
    + section(relationships, 'geneoEnsurePartnerFamily', 'createGeneographPartnerRelationship')
    + section(relationships, 'geneoEnsureSingleParentFamily', 'geneoCreateConnection')
    + section(relationships, 'geneoConnectionPersonNodes', 'geneoRemoveUnattachedLines')
    + section(read('geneograph-relative-picker.js'), 'geneoBiologicalParentText', 'renderGeneoRelativeConfiguration'), context);
const choices = ids => run(`geneoFamilyLineChoices(${JSON.stringify(ids)}.map(getGeneographConnection))`);
const apply = (ids, index = 0) => run(`makeGeneographConnectionsFamily(geneoFamilyLineChoices(${JSON.stringify(ids)}.map(getGeneographConnection))[${index}])`);
const drawing = () => diagram.connections.map(item => points(item.id));
const children = ['oneLine', 'twoLine', 'threeLine'];

convert(['couple']);
let drawn = drawing();
context.undo = 0;
let [choice, ...rest] = choices(children);
assert.equal(rest.length, 0);
assert.equal(choice.label, 'makeFamily.couple mother and father / one, two, and three / 3');
assert.equal(choice.note, 'makeFamily.coupleToo mother and father', 'a visual line between the parents converts too');
assert.equal(apply(children), true);
assert.deepEqual(drawing(), drawn, 'converting back keeps the drawing');
assert.equal(context.undo, 1);
const pair = diagram.families.find(item => item.partnerIds.length === 2);
assert.equal(pair.relationshipType, 'Married');
assert.deepEqual(plain(pair.children.map(child => child.personId)), ['p-one', 'p-two', 'p-three']);
assert.deepEqual(plain(pair.children[0].parentChildTypes), { 'p-mother': 'biological', 'p-father': 'biological' });
assert.deepEqual(diagram.connections.filter(item => item.kind === 'visual').map(item => item.id), ['memo'], 'other attached lines stay visual');
assert.deepEqual(plain(diagram.connections[1].source), { familyId: pair.id, port: 'bottom' });
assert.equal('branchId' in diagram.connections[1], false);

convert(['couple']);
const meanings = choices(['couple']);
assert.deepEqual(meanings.map(item => item.label.split(' ')[0]), ['makeFamily.partners', 'makeFamily.partnersWithChildren', 'makeFamily.parent', 'makeFamily.parent', 'makeFamily.siblings']);
apply(['couple'], 0);
assert.deepEqual(diagram.connections.filter(item => item.kind === 'family-child').map(item => item.id), ['kidLine'], 'partners only leaves the children visual');
assert.equal(choices(['oneLine', 'twoLine'])[0].note, '', 'the parents are partners already');
apply(['oneLine', 'twoLine']);
assert.deepEqual(plain(diagram.families.find(item => item.partnerIds.length === 2).children.map(child => child.personId)), ['p-one', 'p-two']);

// Turned around: the line starts at the child and its ends move to the usual sides.
convert(['kidLine']);
let kid = diagram.connections.find(item => item.id === 'kidLine');
Object.assign(kid, { source: { nodeId: 'kid', port: 'left' }, target: { nodeId: 'single', port: 'bottom' }, route: { mode: 'manual', waypoints: [{ x: 5, y: 5 }] } });
const parentChoice = choices(['kidLine']).findIndex(item => item.label.startsWith('makeFamily.parent single'));
apply(['kidLine'], parentChoice);
assert.deepEqual(plain([kid.kind, kid.source, kid.target, kid.route.mode]),
    ['family-child', { nodeId: 'single', port: 'bottom' }, { nodeId: 'kid', port: 'top' }, 'auto']);

// Existing and impossible relationships are offered with a reason and never applied.
diagram.connections.push(line('again', 'visual', { nodeId: 'single', port: 'left' }, { nodeId: 'kid', port: 'left' }));
assert.deepEqual(choices(['again']).map(item => item.reason), ['connect.reasons.ancestorsNotPartners', 'connect.reasons.parentChildExists',
    'connect.reasons.ancestryCycle', 'connect.reasons.ancestorsNotSiblings']);
assert.equal(apply(['again'], 1), false);

// A second biological father stays unknown.
context.toasts = [];
diagram.connections.push(line('secondFather', 'visual', { nodeId: 'father', port: 'bottom' }, { nodeId: 'kid', port: 'top' }));
apply(['secondFather'], choices(['secondFather']).findIndex(item => item.label.startsWith('makeFamily.parent father')));
assert.equal(diagram.families.find(item => item.partnerIds.join() === 'p-father').children[0].parentageType, 'unknown');
assert.deepEqual(context.toasts, [['relationships.parentageUnknown']]);

// A drawn parent line starts as biological; a parent who cannot be biological stays unknown.
{
    const drawnTypes = childId => plain(diagram.families.flatMap(item => item.children.filter(child => child.personId === childId)
        .flatMap(child => item.partnerIds.map(id => [id, context.geneoChildParentageType(child, id)]))).sort());
    const draw = (parentId, childId) => context.createGeneographParentChildRelationship(parentId, childId,
        { nodeId: parentId, port: 'bottom' }, { nodeId: childId, port: 'top' }).parentageUnknown;
    Object.assign(genders, { 'p-aunt': 'female' });
    assert.equal(draw('p-mother', 'p-new'), false);
    assert.equal(draw('p-father', 'p-new'), false);
    assert.equal(draw('p-other', 'p-new'), true, 'two biological parents are recorded');
    assert.deepEqual(drawnTypes('p-new'), [['p-father', 'biological'], ['p-mother', 'biological'], ['p-other', 'unknown']]);
    const couple = { id: 'drawn-couple', partnerIds: ['p-father', 'p-aunt'], children: [] };
    diagram.families.push(couple);
    const join = childId => context.addGeneographChildToFamily(couple.id, childId, { nodeId: childId, port: 'top' });
    assert.equal(join('p-first'), false);
    assert.deepEqual(drawnTypes('p-first'), [['p-aunt', 'biological'], ['p-father', 'biological']]);
    assert.equal(draw('p-mother', 'p-second'), false);
    assert.equal(join('p-second'), true, 'only the second mother stays unknown');
    assert.deepEqual(drawnTypes('p-second'), [['p-aunt', 'unknown'], ['p-father', 'biological'], ['p-mother', 'biological']]);
    couple.children[0].parentChildTypes = { 'p-father': 'adoptive', 'p-aunt': 'unknown' };
    assert.equal(join('p-first'), false, 'a recorded link keeps its types');
    assert.deepEqual(drawnTypes('p-first'), [['p-aunt', 'unknown'], ['p-father', 'adoptive']]);
}

// Lines that cannot be family lines offer nothing.
diagram.nodes.push({ ...card('note', 0, 900), type: 'sticky', personId: null });
diagram.connections.push(line('noteLine', 'visual', { nodeId: 'note', port: 'top' }, { nodeId: 'kid', port: 'bottom' }),
    line('toSisters', 'visual', { nodeId: 'one', port: 'bottom' }, { connectionId: 'sisters' }));
for (const ids of [['noteLine'], ['toSisters'], ['sisters'], ['noteLine', 'again'], []]) assert.deepEqual(choices(ids), [], ids.join());
// A parentage line checks its partners against each other as well as the other biological parents (#995).
{
    const lineContext = vm.createContext({ getGeneographPerson: id => ({ id, gender: { mum: 'female', mum2: 'female', dad: 'male' }[id] || 'unknown' }),
        geneoPersonDisplayName: person => person.id, biologicalParentRecordedText: (parents, gender) =>
            parents.length > 1 || parents.some(parent => parent.gender === gender) ? 'recorded' : '', geneoBiologicalParentIds: () => [] });
    vm.runInContext(section(read('geneograph-person-controls.js'), 'geneoParentageLineConflict', 'saveGeneographParentageType'), lineContext);
    const conflict = (existing, partners) => { lineContext.geneoBiologicalParentIds = () => existing; return lineContext.geneoParentageLineConflict('kid', partners); };
    assert.equal(conflict([], ['mum', 'dad']), '', 'a mother and a father');
    assert.equal(conflict(['mum'], ['mum', 'dad']), '', 'the line already holds one of its parents');
    assert.equal(conflict([], ['mum', 'mum2']), 'recorded', 'two biological mothers');
    assert.equal(conflict(['x'], ['y', 'z']), 'recorded', 'three biological parents');
}
console.log('Geneograph lines attach to other lines.');
