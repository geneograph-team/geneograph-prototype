'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sourceSection = require('./source-section.cjs');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-canvas-render.js'), 'utf8');
const start = source.indexOf('function geneoSidebarConnectionOwner(');
const end = source.indexOf('\n}', start) + 2;
assert.ok(start >= 0 && end > start);
const owner = new Function(source.slice(start, end) + '; return geneoSidebarConnectionOwner;')();
const nodes = [
    {id: 'panel', type: 'panel'},
    {id: 'first', type: 'person', personId: 'p'},
    {id: 'second', type: 'person', personId: 'p'}
];
const families = [{id: 'f', partnerIds: ['missing', 'p']}];
const diagram = {nodes, families};
const indexes = {nodes: new Map(nodes.map(node => [node.id, node])),
    families: new Map(families.map(family => [family.id, family])),
    personNodes: new Map([['p', nodes[1]]])};
for (const connection of [
    {kind: 'visual', source: {nodeId: 'panel'}},
    {kind: 'family-child', source: {nodeId: 'panel'}, target: {familyId: 'f'}},
    {kind: 'visual', source: {nodeId: 'missing'}, familyId: 'f'},
    {kind: 'visual', source: {nodeId: 'missing'}}
]) assert.equal(owner(connection, diagram, indexes), owner(connection, diagram));
assert.equal(owner({kind: 'visual', familyId: 'f'}, diagram, indexes), 'first');

// Every kind of Board item matches each search word in any order, ignoring case and accents (#963).
const helpers = fs.readFileSync(path.join(__dirname, '../../src/shared/person-name-helpers.js'), 'utf8');
const sidebar = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-sidebar.js'), 'utf8');
const search = new Function(
    sourceSection(helpers, 'normalizePersonSearch', 'personSearchHaystack')
    + sourceSection(helpers, 'personSearchMatches', 'formatPersonInitials')
    + sourceSection(sidebar, 'geneoLayerSearchMatches', 'renderGeneographEditorSidebar')
    + '; return (query, fields) => geneoLayerSearchMatches(personSearchTokens(query), fields);')();
const garden = ['Семейный сад Вискерфильдов', 'place', 'Место'];
for (const query of ['сад вискерфильдов', 'Вискерфильдов  сад', 'сад виск', ' САД ', 'место сад'])
    assert.ok(search(query, garden), query);
for (const query of ['сад лес', 'садвиск'])
    assert.ok(!search(query, garden), query);
assert.ok(search('cafe tree', ['Café Tree', 'text', '']), 'accents');
assert.ok(search('married', ['', 'Married', 'Family', 'family-partner']), 'connections');
assert.ok(!search('silver luna', ['Silver Whiskerfield', 'person']), 'no words from another item');
console.log('Geneograph sidebar owner index preserves endpoint and family resolution; search matches words in any order.');
