'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const section = require('./source-section.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const pointer = read('geneograph-pointer.js');

// One Escape leaves the Connect tool with everything it shows (#1089).
new Function('assert', read('geneograph-keyboard.js')
    + section(pointer, 'cancelGeneographConnectionDraft', 'refreshGeneographConnectionDraft') + `
const listeners = [];
let menuOpen = false;
const document = {
    activeElement: null,
    addEventListener: (type, handler, capture) => { if (type === 'keydown') listeners[capture ? 'unshift' : 'push'](handler); },
    querySelector: () => menuOpen ? {} : null
};
const window = { addEventListener() {} };
const modalBackdrop = { classList: { contains: () => false } };
const shown = new Set();
const connect = { focus() { document.activeElement = connect; }, matches: () => false };
const main = { querySelector: selector => selector === '[data-geneo-connection-main]' ? connect
    : shown.has(selector) ? { remove: () => shown.delete(selector) } : null };
const state = { activeModule: 'Geneograph', geneoView: 'board', geneoTool: 'pan', geneoConnectionDraft: null,
    selectedGeneoNodeIds: [], selectedGeneoConnectionIds: [] };
const geneoCanvasRuntime = {}, geneoConnectionToolRuntime = {};
let geneoKeyboardBound = false, geneoImageCropRuntime = null, geneoPointerState = null, geneoObjectClipboard = null;
let refreshes = 0;
const cancelGeneographMarquee = () => false;
const cancelAnimationFrame = () => {};
const clearGeneographConnectionClick = () => { geneoCanvasRuntime.connectionClick = null; };
const selectGeneographCanvas = () => { state.selectedGeneoNodeIds = []; state.selectedGeneoConnectionIds = []; };
const refreshGeneographSelection = () => {};
const refreshGeneographToolChrome = () => { refreshes++; };
const suppressSplitFocusAfterEscape = element => assert.equal(element, connect);
const target = { closest: () => null };
const escape = () =>
{
    const event = { key: 'Escape', target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
    listeners.forEach(listener => listener(event));
    return event.defaultPrevented;
};
const start = (draft = { nodeId: 'a', port: 'right' }) =>
{
    state.geneoTool = 'connect';
    state.geneoConnectionDraft = draft;
    if (draft) ['[data-geneo-connection-preview]', '[data-geneo-connection-preview-arrow]', '[data-geneo-connection-tip]'].forEach(item => shown.add(item));
};
ensureGeneographKeyboardBinding();

start();
geneoConnectionToolRuntime.panelOpen = true;
assert.equal(escape(), true);
assert.equal(state.geneoTool, 'pan', 'one Escape returns to Pan');
assert.equal(state.geneoConnectionDraft, null);
assert.equal(geneoConnectionToolRuntime.panelOpen, false);
assert.deepEqual([...shown], [], 'the unfinished line, its arrow and its tip are gone');
assert.equal(refreshes, 1, 'the tool and its points are refreshed');
assert.equal(escape(), false, 'another Escape has nothing left to cancel');
assert.equal(state.geneoTool, 'pan');

start(null);
assert.equal(escape(), true);
assert.equal(state.geneoTool, 'pan', 'Escape also leaves the tool before a line is started');

start();
document.activeElement = { matches: selector => selector === ':focus-visible' || selector.includes('data-geneo-port-node') };
escape();
assert.equal(document.activeElement, connect, 'a focused connection point hands its focus to the Connect button');

start();
menuOpen = true;
escape();
assert.equal(state.geneoTool, 'connect', 'an open menu closes first');
menuOpen = false;
geneoPointerState = { kind: 'resize' };
escape();
assert.equal(state.geneoTool, 'connect', 'an object being resized keeps the tool');
geneoPointerState = { kind: 'pan' };
escape();
assert.equal(state.geneoTool, 'pan', 'panning does not hold the tool');
`)(assert);
console.log('One Escape leaves the Geneograph Connect tool and clears its connection points.');
