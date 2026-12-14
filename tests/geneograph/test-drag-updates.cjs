'use strict';
// Dragging many objects repositions drawn cards and reroutes lines without redrawing them (#920).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', name), 'utf8').replace(/\r\n/g, '\n');
const slice = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a) + a.length));
const render = read('geneograph-canvas-render.js');
const source = slice(read('geneograph-pixi.js'), 'function cardViewSignature(', 'function boardFontFamily(')
    + slice(read('geneograph-scene.js'), 'function geneoUpdateSceneGeometry(', 'function geneoPickCanvasCard(')
    + slice(read('geneograph-connection-geometry.js'), 'function geneoAxisSegmentHitsRect(', 'function geneoDetourHorizontalPartnerRoute(')
    + slice(render, 'function geneoDeferConnectorMarkup(', 'function renderGeneographFamilyBusGroup(')
    + slice(render, 'function geneoChartCardOffset(', 'function renderGeneographPersonNode(');

vm.runInNewContext(source + String.raw`
// A card's signature does not change when only its position does, fractions included.
const cardAt = (x, y) => [{ type: 'person', x, y, width: 180, height: 72 }, { personInfo: {
    avatarX: x + 7.3, avatarY: y + 6.1, nameX: x + 60.7, nameY: y + 20.9, nameText: 'Name',
    divider: { x1: x + 4.4, x2: x + 90.2, y: y + 30.6 }, chartRows: [{ text: 'Row', x: x + 60.7, y: y + 12.35, size: 12 }] } }];
const still = cardViewSignature(...cardAt(0, 0));
for (let step = 1; step < 200; step++)
    assert.equal(cardViewSignature(...cardAt(step * 37.137, step * -11.713)), still);
const [node, descriptor] = cardAt(0, 0);
descriptor.personInfo.nameX += 1;
assert.notEqual(cardViewSignature(node, descriptor), still);

// Moved cards are not marked for redrawing; panels and resized objects still are.
let dirty = null;
const GeneoPixiRenderer = { markNodesDirty: (_, nodes) => { dirty = nodes.map(item => item.id); } };
const caches = () => new Map([['card', 1], ['panel', 1]]);
let scene;
const geneoSceneCurrent = () => scene, geneoSceneNodeEntry = item => item;
const update = options =>
{
    scene = { nodes: { set() {} }, cardPaintCache: caches(), detailByNode: caches(), chartCardMetrics: caches(), frame: { request() {} } };
    geneoUpdateSceneGeometry([{ id: 'card', type: 'person' }, { id: 'panel', type: 'panel' }], options);
    return [dirty.join(), scene.cardPaintCache.size, scene.detailByNode.size, scene.chartCardMetrics.size].join('|');
};
assert.equal(update({ moved: true }), 'panel|0|2|2');
assert.equal(update(), 'card,panel|0|0|0');

// The quick route check agrees with the full list of hits.
const geneoPointInsideRect = (p, r) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
const geneoSegmentsIntersect = (a, b, c, d) =>
{
    const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
};
let seed = 7;
const random = limit => (seed = seed * 16807 % 2147483647) % limit;
let clear = 0;
for (let round = 0; round < 2000; round++)
{
    const obstacles = Array.from({ length: 6 }, () =>
    {
        const left = random(900), top = random(900);
        return { left, top, right: left + 60 + random(80), bottom: top + 40 + random(60) };
    });
    const points = Array.from({ length: 2 + random(4) }, () => ({ x: random(1000), y: random(1000) }));
    if (round % 2) for (let i = 1; i < points.length; i++) points[i][i % 2 ? 'x' : 'y'] = points[i - 1][i % 2 ? 'x' : 'y'];
    const expected = !geneoPolylineHitsObstacles(points, obstacles).length;
    assert.equal(geneoPolylineIsClear(points, obstacles), expected);
    clear += expected;
}
assert.ok(clear > 100 && clear < 1900, 'both outcomes are covered');

// Line SVG is built on first use, once.
let built = 0;
const entry = {};
geneoDeferConnectorMarkup(entry, parts => { built++; return '<g>' + parts.id + '</g>'; }, { id: 'a' });
assert.equal(built, 0);
assert.equal(entry.markup + entry.markup, '<g>a</g><g>a</g>');
assert.equal(built, 1);

// The HTML card under work is written only when its content or layout changed.
const document = { activeElement: null };
const escapeHtml = String;
let writes = 0;
const rows = { set innerHTML(_) { writes++; } };
const content = { style: { removeProperty() {} }, querySelector: selector => selector === '.geneo-chart-rows' ? rows : null };
const card = { querySelector: () => content, toggleAttribute() {}, style: { setProperty() {} } };
const metrics = { key: 'm', actions: 20, icon: 12 };
const sync = (x, text = 'Row') =>
{
    const item = { id: 'card', x, y: x / 3, width: 180, height: 72 };
    const info = { avatarX: x + 7.3, avatarY: x / 3 + 6.1, avatarSize: 40, initialsSize: 12,
        chartRows: [{ text, x: x + 60.7, y: x / 3 + 12.35, height: 16, available: 100, size: 12, align: 'left' }] };
    geneoSyncChartNativeCard(card, item, { cardPaintCache: new Map([['card', { personInfo: info }]]) }, metrics);
};
for (let step = 0; step < 50; step++) sync(step * 37.137);
assert.equal(writes, 1);
sync(100, 'Renamed');
assert.equal(writes, 2);
`, { assert });

console.log('Geneograph drag updates passed.');
