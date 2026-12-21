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

new Function('assert', section(pointer, 'cancelGeneographConnectionDraft', 'geneoConnectionCandidateExists')
    + section(pointer, 'activateGeneographConnectionPointWithDiagnosticsBody', 'updateGeneographConnectionPreview') + `
const calls = [];
const take = () => calls.splice(0).join(' ');
let preview = false, accepted = false;
const svg = { querySelector: selector => selector.includes('connection-preview') ? preview || null
    : { insertAdjacentHTML: () => { preview = true; calls.push('preview'); } } };
const main = { querySelector: selector => selector === '[data-geneo-connection-preview]' && preview
    ? { remove: () => { preview = false; } } : null };
const document = { activeElement: null };
const state = { geneoTool: 'pan', geneoConnectionDraft: null, geneoInlineEditNodeId: null };
const geneoCanvasRuntime = {}, geneoConnectionToolRuntime = {};
let geneoImageCropRuntime = null;
const geneoSceneCurrent = () => ({ svg });
const clearGeneographConnectionClick = () => {};
const geneoConnectionPoint = () => ({ x: 0, y: 0 });
const geneoConnectionReferencesMatch = (a, b) => a.nodeId === b.nodeId;
const renderGeneographConnectionPreview = () => '';
const commitGeneographConnection = () => accepted;
const toasts = [];
const geneoText = key => key;
const showConnectionToast = (message, parentageUnknown) => toasts.push([message, parentageUnknown]);
const selectGeneographCanvas = () => calls.push('select');
const refreshGeneographSelection = () => calls.push('selection');
const refreshGeneographToolChrome = () => calls.push('tools');
const renderGeneographEditorPreserveScroll = () => calls.push('redraw');
const activate = nodeId => { activateGeneographConnectionPointWithDiagnosticsBody({ nodeId }); return take(); };

assert.equal(activate('a'), 'preview tools', 'starting a line adds only its preview');
assert.equal(state.geneoTool, 'connect');
assert.equal(activate('b'), 'tools', 'a refused end keeps the started line and redraws nothing');
assert.equal(state.geneoConnectionDraft.nodeId, 'a');
assert.equal(activate('a'), 'select selection tools', 'the starting point again leaves the tool without a redraw');
assert.equal(state.geneoTool, 'pan');
assert.equal(preview, false);
activate('a');
accepted = { parentageUnknown: true };
assert.equal(activate('b'), 'redraw', 'a finished line changes the records and redraws the canvas');
assert.deepEqual(toasts, [['connect.created', true]], 'the message says when the parentage stayed unknown');
state.geneoInlineEditNodeId = 'a';
assert.equal(activate('a'), 'redraw', 'text being edited still needs the full redraw');
`)(assert);
console.log('Starting, refusing and leaving a Geneograph connection redraw nothing on the canvas.');
