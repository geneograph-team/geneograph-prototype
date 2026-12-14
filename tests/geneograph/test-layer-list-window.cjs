'use strict';
// The canvas items list keeps only nearby rows in the page (#930).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-layer-list.js'), 'utf8');

new Function('assert', source + `
let mounted = [], created = 0, scrollTop = 0, selected = new Set();
const viewportHeight = 800;
const element = index => ({ index, style: {}, offsetHeight: geneoLayerItemShape(geneoLayerList.items[index]) === 'plain' ? 36 : 46, classes: new Set(),
    querySelector() { return { owner: index, classList: { toggle: (name, on) => this.classes[on ? 'add' : 'delete'](name) } }; },
    remove() { mounted.splice(mounted.indexOf(this), 1); },
    get nextElementSibling() { return mounted[mounted.indexOf(this) + 1] || null; } });
const list = { style: {}, getBoundingClientRect: () => ({ top: -scrollTop }),
    get firstElementChild() { return mounted[0] || null; },
    insertBefore(item, next) { mounted.splice(next ? mounted.indexOf(next) : mounted.length, 0, item); } };
let listen;
const sidebar = { querySelector: () => list, getBoundingClientRect: () => ({ top: 0, bottom: viewportHeight }),
    addEventListener: (_type, handler) => { listen = handler; } };
class ResizeObserver { observe() {} }
const document = { activeElement: null, createElement: () => ({ set innerHTML(markup) {
    this.children = markup.split(',').filter(Boolean).map(index => element(Number(index))); created += this.children.length; } }) };
const state = {};
let geneoLayerDrag = null;
const geneoLayerRenameMatches = () => false;
const bindGeneographLayerRows = () => {};
const geneoSelectedNodeIdSet = () => selected;
const geneoSelectedConnectionIdSet = () => new Set();
const geneoLayerPeerKey = node => node.parent || 'root';
renderGeneographLayerItem = index => index + ',';
const indexes = () => mounted.map(item => item.index);
const scrollTo = top => { scrollTop = top; listen(); };
const items = Array.from({ length: 5000 }, (_, index) => ({ kind: 'node', id: 'n' + index, node: {}, panels: [], depth: 0, hint: index % 2 ? 'hint' : '', end: index + 1 }));

mountGeneographLayerList(items);
assert.ok(mounted.length < 60 && indexes()[0] === 0, 'only the first rows are in the page');
assert.equal(list.style.height, 6 + 5000 * 43 - 2 + 6 + 'px', 'the list is as tall as all its rows');

// Wherever the list is scrolled, the visible part is filled and rows stay in order.
for (const top of [100, 900, 50000, 49000, 214000, 120000])
{
    scrollTo(top);
    const shown = indexes();
    assert.deepEqual(shown, [...shown].sort((a, b) => a - b));
    assert.ok(shown.length < 70);
    assert.ok(geneoLayerList.tops[shown[0]] <= Math.max(top, 6));
    assert.ok(shown.at(-1) === 4999 || geneoLayerList.tops[shown.at(-1)] >= top + viewportHeight);
}
const before = created;
scrollTo(120100);
assert.equal(created, before, 'a short scroll adds nothing');

// The row being renamed and the dragged row stay in the page.
state.geneoLayerRename = { entityType: 'node', entityId: 'n10' };
geneoLayerDrag = { sourceId: 'n4000', ids: ['n4000'], key: 'root' };
scrollTo(60000);
assert.ok(indexes().includes(10) && indexes().includes(4000));
assert.deepEqual([...mounted.find(item => item.index === 4000).classes], ['layer-dragging']);
state.geneoLayerRename = geneoLayerDrag = null;

// Asking for a row brings it into the page with the rows Tab goes to.
assert.equal(geneoLayerRow('node', 'n3000').owner, 3000);
assert.ok([2999, 3000, 3001].every(index => indexes().includes(index)));
assert.equal(geneoLayerRow('node', 'missing'), null);
assert.equal(geneoLayerListHas('node', 'n4999'), true, 'the whole list is known, not only its rows');

// A panel with two items, a line under the first of them, then a root item and an unowned line.
const node = (id, parent, end, extra) => ({ kind: 'node', id, node: { parent }, panels: parent ? [parent] : [], end, ...extra });
selected = new Set(['panel']);
mounted = [];
scrollTop = 0;
mountGeneographLayerList([node('panel', '', 4), node('a', 'panel', 3), { kind: 'connection', id: 'line', owner: 'a' }, node('b', 'panel', 4),
    node('c', '', 5), { kind: 'heading', id: 'other' }, { kind: 'connection', id: 'free', owner: null }]);
assert.deepEqual(mounted.map(item => [...item.classes].join()), ['selected', 'in-selected-panel', '', 'in-selected-panel', '', '', '']);
const { tops } = geneoLayerList;
const drop = (y, key, ids) => { const target = geneoLayerDropTarget(y, { key, ids }); return target && [target.id, target.end, target.onLine]; };
assert.deepEqual(drop(tops[0] + 5, 'root', ['c']), ['panel', 3, false], 'below a panel means below everything in it');
assert.equal(drop(tops[1] + 5, 'root', ['c']), null, 'an item cannot be dropped between the items of another panel');
assert.deepEqual(drop(tops[2] + 5, 'panel', ['b']), ['a', 2, true], 'a line stands for the item above it');
assert.deepEqual(drop(tops[4] - 1, 'panel', ['a']), ['b', 3, false], 'between rows the nearest allowed item is used');
assert.deepEqual(drop(tops[6] + 5, 'root', ['panel']), ['c', 4, true], 'lines without an item lead to the nearest one');
`)(assert);
console.log('The canvas items list keeps nearby rows only and finds the others when needed.');
