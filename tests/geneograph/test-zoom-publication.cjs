'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-editor-core.js'), 'utf8');
const start = source.indexOf('function applyGeneographZoomToDom(');
const end = source.indexOf('function setGeneographZoom(', start);
assert.ok(start >= 0 && end > start);

new Function('assert', source.slice(start, end) + `
const stage = { style: {} };
const boardSpace = { style: { setProperty() {} }, querySelector: () => stage };
const wrap = { clientWidth: 200, clientHeight: 100, scrollLeft: 0, scrollTop: 0,
    querySelector: () => boardSpace };
const value = {};
const main = { querySelector: selector => selector === '[data-geneo-canvas-wrap]' ? wrap : value };
const state = { geneoZoom: 50 };
let published = 0, requested = 0;
const geneoCanvasRuntime = { bounds: {left: -100, top: -100, width: 1000, height: 1000},
    zooming: false,
    sceneVisibility: { frame: {
        request() { requested++; },
        flush() {
            published++;
            assert.equal(stage.style.transform, 'scale(0.5)');
            assert.equal(wrap.scrollLeft, 0);
            assert.equal(wrap.scrollTop, 50);
        }
    } } };
const GENEO_GRID_SIZE = 10;
const geneoGridStep = () => 1, geneoGridOrigin = () => 0, geneoDisplayZoom = () => 50;
const sceneAnchorTranslation = (point, screen, zoom) => ({x: screen.x - point.x * zoom, y: screen.y - point.y * zoom});
const captureGeneographViewport = () => {}, scheduleGeneographZoomSettle = () => {};
assert.equal(applyGeneographZoomToDom({center: {x: 100, y: 100}}), true);
assert.equal(published, 1);
assert.equal(requested, 0);
geneoCanvasRuntime.zooming = true;
assert.equal(applyGeneographZoomToDom({center: {x: 100, y: 100}, fromWheel: true}), true);
assert.equal(published, 1, 'wheel zoom coalesces via frame.request instead of synchronous flush');
assert.equal(requested, 1);
`)(assert);
console.log('Geneograph zoom publishes the current camera and scene together.');
