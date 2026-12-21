'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const section = require('./source-section.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const scene = read('geneograph-scene.js');
const render = read('geneograph-canvas-render.js');

// A line that shows through an object on a lower layer takes the click, and layer order decides (#1090).
new Function('assert', section(scene, 'geneoObjectReachedAt', 'geneoPlacementTarget')
    + section(scene, 'geneoCanvasEdgeAt', 'geneoAllSocketsShown')
    + section(scene, 'geneoHandleCanvasCardInput', 'geneoBoardImagePreviewRequest')
    + section(scene, 'geneoCompareConnectorEntries', 'geneoConnectorCanvasPlan')
    + section(scene, 'geneoConnectorGroupKey', 'geneoPatchConnectorGeometry')
    + section(render, 'geneoObjectPaintOrder', 'renderGeneographObject')
    + render.slice(render.indexOf('function geneoSidebarConnectionOwner(')) + `
const state = { geneoZoom: 100, geneoInlineEditNodeId: null };
const geneoImageCropRuntime = null;
const Path2D = function (d) { this.d = d; };
const sceneRect = (x, y, width, height) => ({ left: x, top: y, right: x + width, bottom: y + height });
const geneoPointInsideRect = (point, rect) => point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
const geneoNodeEffectiveVisible = node => node.visible !== false;
const normalizeGeneographShapeKind = kind => kind || 'rectangle';
const geneoNumber = (value, fallback) => Number.isFinite(value) ? value : fallback;
const geneoSelectedConnectionIdSet = () => new Set();
const geneoEffectiveCanvasTool = () => 'select';
let point = { x: 150, y: 100 };
const geneoPointerToCanvas = () => point;

const parent = { id: 'parent', type: 'person', personId: 'p', x: 120, y: 0, width: 60, height: 40, order: 5 };
const child = { id: 'child', type: 'person', personId: 'c', x: 120, y: 160, width: 60, height: 40, order: 6 };
const other = { id: 'other', type: 'person', personId: 'o', x: 220, y: 160, width: 60, height: 40, order: 8 };
const shape = { id: 'shape', type: 'shape', shapeKind: 'ellipse', x: 0, y: 50, width: 300, height: 100, order: 2,
    appearance: { fill: { enabled: true, opacity: 30 } } };
const nodes = [parent, child, other, shape];
const diagram = { nodes, families: [], connections: [] };
const connection = { id: 'line', kind: 'family-child', source: { nodeId: 'parent' }, target: { nodeId: 'child' } };
const second = { id: 'second', kind: 'family-child', source: { nodeId: 'parent' }, target: { nodeId: 'other' } };
const line = { key: 'line', connection, stroke: { path: 'line' } };
const branch = { key: 'second', connection: second, stroke: null };
const bus = { key: 'bus:line,second', busIds: ['line', 'second'], stroke: { path: 'bus' }, railPath: 'rail' };
let entries = [line, branch];
const scene = {
    diagram, nodeById: new Map(nodes.map(node => [node.id, node])),
    cardOrder: new Map(nodes.map((node, index) => [node.id, index])),
    connectionOrder: new Map(), edgeOrder: new Map([['line', 0], ['second', 1], [bus.key, 2]]),
    canvasCards: new Set(nodes.map(node => node.id)), canvasEdges: new Set(['line', 'second', bus.key]),
    paths: new Map(), cards: new Map(), pointerCard: null, frame: { request() {}, flush() {} },
    stage: { contains: () => true },
    nodes: { query: rect => nodes.map(node => ({ key: node.id, node, bounds: sceneRect(node.x, node.y, node.width, node.height) }))
        .filter(({ bounds }) => bounds.left <= rect.right && bounds.right >= rect.left && bounds.top <= rect.bottom && bounds.bottom >= rect.top) },
    edges: { query: () => entries },
    edgeHitContext: { save() {}, restore() {}, resetTransform() {}, setLineDash() {}, isPointInStroke: () => true }
};
Object.defineProperty(scene, 'edgeEntries', { get: () => new Map(entries.map(entry => [entry.key, entry])) });
const geneoSceneCurrent = () => scene;
// The page element under the pointer: nothing, an article of a used object, or a line.
const target = matches => ({ closest: selector => Object.entries(matches).find(([part]) => selector.includes(part))?.[1] || null });
const empty = target({});
const article = target({ 'article[data-geneo-node]': { dataset: { geneoNode: 'shape' } } });
const hit = (on = empty) => geneoCanvasEdgeAt(scene, { target: on })?.entry.key || null;

assert.equal(hit(), 'line', 'a line over a lower see-through ellipse takes the click');
assert.equal(hit(article), 'line', 'also while the ellipse is selected');
assert.equal(hit(target({ 'article[data-geneo-node]': { dataset: { geneoNode: 'shape' } }, button: {} })), null,
    'the resize handles of the ellipse keep the press');

shape.order = 7;
assert.equal(hit(), null, 'an ellipse moved in front of the cards takes the click');
assert.equal(hit(article), null);
shape.order = 2;
assert.equal(hit(), 'line', 'and gives it back when moved behind them');

shape.appearance.fill.opacity = 100;
assert.equal(hit(), null, 'a line hidden by an opaque fill cannot be clicked');
point = { x: 8, y: 56 };
assert.equal(hit(), 'line', 'beside the outline of the ellipse the line is visible');
point = { x: 150, y: 100 };
shape.appearance.fill.enabled = false;
assert.equal(hit(), 'line', 'an ellipse without a fill hides nothing');
shape.type = 'person';
assert.equal(hit(), null, 'cards keep their clicks');
shape.type = 'shape';
shape.visible = false;
shape.appearance.fill = { enabled: true, opacity: 100 };
assert.equal(hit(), 'line', 'a hidden object is ignored');
Object.assign(shape, { visible: true, appearance: { fill: { enabled: true, opacity: 30 } } });
point = { x: 150, y: 20 };
assert.equal(hit(), null, 'a card above the line still takes the click');
point = { x: 150, y: 100 };

entries = [bus, line, branch];
scene.canvasEdges = new Set([bus.key]);
assert.equal(hit(), bus.key, 'a shared family line follows the same rule');
shape.order = 7;
assert.equal(hit(), null, 'an ellipse between the children is not below every branch');
shape.order = 2;
entries = [line, branch];

// A selected line is a page element, and the painted ellipse over it must not take its events.
const taken = [];
const geneoCardCanvasActions = { get: () => new Map([['click', () => taken.push('shape')]]) };
const geneoPanelDirectTarget = () => false;
scene.cards.set('shape', {});
const onLine = target({ '.geneo-connections': { dataset: {} }, '[data-geneo-connection-group]': { dataset: { geneoConnectionGroup: 'line' } } });
const click = () =>
{
    geneoHandleCanvasCardInput(scene, { type: 'click', target: onLine, stopImmediatePropagation() {} });
    return taken.splice(0).length;
};
assert.equal(click(), 0, 'the selected line keeps its own click and handles');
shape.order = 7;
assert.equal(click(), 1, 'an ellipse in front of the line takes the click');
`)(assert);
console.log('Geneograph clicks follow the layer order of objects and lines.');
