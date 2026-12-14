'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const section = require('./source-section.cjs');
const pointer = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-pointer.js'), 'utf8');

new Function('assert', section(pointer, 'cancelGeneographConnectionDraft', 'exitGeneographConnectionTool') + `
const shown = new Set(['[data-geneo-connection-preview]', '[data-geneo-connection-tip]']);
const main = { querySelector: selector => shown.has(selector) ? { remove: () => shown.delete(selector) } : null };
const state = { geneoConnectionDraft: { nodeId: 'a', port: 'right' }, geneoTool: 'connect' };
const geneoCanvasRuntime = { connectionPreviewPoint: {}, connectionHoverTarget: {}, connectionPreviewFrame: 7, connectionClick: {} };
const clearGeneographConnectionClick = () => { geneoCanvasRuntime.connectionClick = null; };
const canceledFrames = [];
const cancelAnimationFrame = id => canceledFrames.push(id);

cancelGeneographConnectionDraft();
assert.deepEqual([...shown], [], 'the unfinished line and its tip leave the canvas without a redraw');
assert.deepEqual(canceledFrames, [7], 'a pending preview update is cancelled');
assert.equal(state.geneoConnectionDraft, null);
assert.equal(geneoCanvasRuntime.connectionPreviewPoint, null);
assert.equal(geneoCanvasRuntime.connectionHoverTarget, null);
assert.equal(state.geneoTool, 'connect', 'cancelling keeps the Connect tool');

cancelGeneographConnectionDraft();
assert.deepEqual(canceledFrames, [7], 'cancelling again is harmless');
`)(assert);
console.log('Cancelling a Geneograph connection removes its unfinished line.');
