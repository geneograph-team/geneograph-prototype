'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-scene.js'), 'utf8');
const start = source.indexOf('function geneoPresentSceneCards(');
const end = source.indexOf('function geneoPresentSceneConnectorGroups(', start);
assert.ok(start >= 0 && end > start);
new Function('assert', source.slice(start, end) + `
const GENEO_CARD_OVERSCAN_LIMIT = 1000, GENEO_CARD_BUDGET_MS = 5, GENEO_CARD_PATCH_LIMIT = 32;
const state = {geneoZoom:100};
const performance = {now:()=>0};
const phases = [];
const appPerf = {geneoMeasure(stage, fn) { phases.push(stage); return fn(); }};
const svg = {};
const document = {createElement: () => ({content:{}, set innerHTML(value) {
    this.content.firstElementChild = {id:value, toggleAttribute(){}};
}})};
let indexes = 0, connectors = 0;
const geneoNodeEffectiveVisible = () => true;
const renderGeneographObject = node => node.id;
const localizeUI = () => {}, bindGeneographCanvasObjects = () => {};
const syncGeneographAutoPersonCardHeights = (nodes, changed) => changed(nodes);
const syncGeneographPersonCardTextFit = () => {}, syncGeneographAutoPlaceSizes = () => {};
const geneoUpdateSceneGeometry = nodes => { indexes += nodes.length; };
const renderGeneographConnectors = target => { assert.equal(target, svg); connectors++; };
const hydrateSceneLayer = ({visible, patch}) => { visible.forEach(patch); return {visiblePending:0, pending:0}; };
const geneoPresentObjectCanvases = scene => { scene.canvasCards = new Set(); return false; };
const entries = ['a','b','c'].map(key => ({key,node:{id:key}}));
const scene = {nodeById:new Map(entries.map(e => [e.key,e.node])),
    cardOrder:new Map(entries.map((e,i) => [e.key,i])), cards:new Map(),
    stage:{insertBefore(){}, querySelector:()=>svg}, frame:{request(){}}};
geneoPresentSceneCards(scene, entries, new Set(), {k:1}, new Set(['a','b','c']));
assert.equal(indexes, 3, 'every changed card is indexed');
assert.equal(connectors, 1, 'one connector publication covers the admission batch');
assert.equal(phases.filter(stage => stage === 'autoSize').length, 1, 'autoSize runs as one batched pass per admission');
assert.equal(phases.filter(stage => stage === 'binding').length, 3);
assert.equal(phases.filter(stage => stage === 'scene').length, 1);
`)(assert);
console.log('Geneograph admission batches connector publication after auto sizing.');
