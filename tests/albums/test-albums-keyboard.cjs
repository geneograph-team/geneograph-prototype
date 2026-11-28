'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');

let handler, active, opened, guarded, refreshes = 0, modalOpen = false;
const state = { activeModule: 'Albums', albumsView: 'all', albumsViewMode: 'list', selectedPhotoId: 'b', selectedPhotoIds: ['c'] };
const body = {};
const rows = [
    ['a', 0, 0, 100], ['b', 110, 0, 160], ['c', 0, 90, 180], ['d', 190, 90, 60]
].map(([id, left, top, width]) => ({
    dataset: { photoId: id },
    getBoundingClientRect: () => ({ left, top, width, height: 80 }),
    closest: selector => selector.includes('data-photo-id') ? rows.find(row => row.dataset.photoId === id) : null,
    focus() { active = this; },
    scrollIntoView() { this.scrolled = true; }
}));
const workspace = { querySelectorAll: () => rows, focus() { active = this; } };
const root = { querySelector: () => workspace, contains: row => rows.includes(row) };
const main = {
    querySelector(selector)
    {
        if (selector === '.albums-shell') return root;
        if (selector === '.albums-main') return workspace;
        return rows.find(row => selector.endsWith('"' + row.dataset.photoId + '"]'));
    }
};
const document = {
    body, documentElement: {},
    get activeElement() { return active; },
    querySelector: () => null,
    addEventListener(key, callback) { handler = callback; }
};
const context = vm.createContext({
    state, main, document, modalBackdrop: { classList: { contains: () => modalOpen } }, mobileSurface: null,
    currentProjectId: () => 'p', CSS: { escape: value => value },
    runAfterAlbumsPhotoEditGuard: callback => { guarded = callback; },
    albumsAction: (kind, callback) => callback(),
    renderAlbumsPreserveViewport: options => {
        assert.equal(options.interaction, 'selection');
        refreshes++;
    },
    openPhotoLightbox: id => { opened = id; }
});
vm.runInContext(read('shared/media-keyboard.js'), context);
const controls = read('modules/albums/controls.js');
vm.runInContext(controls.slice(controls.indexOf('function albumsKeyboardReady'), controls.indexOf('function bindAlbumsControls')), context);
function key(target, key, modifiers = {})
{
    const event = { target, key, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...modifiers };
    handler(event);
    return Boolean(event.defaultPrevented);
}

active = body;
vm.runInContext('albumsKeyboardReady()', context);
assert.equal(active, rows[1]);
assert.ok(key(active, 'ArrowDown'));
assert.equal(state.selectedPhotoId, 'b', 'the edit guard owns selection until approved');
guarded();
assert.equal(state.selectedPhotoId, 'c');
assert.equal(active, rows[2]);
assert.equal(active.scrolled, true);
assert.deepEqual(state.selectedPhotoIds, ['c']);
assert.ok(key(active, 'Enter')); guarded();
assert.equal(opened, 'c');
assert.equal(refreshes, 1);
assert.equal(key(active, 'ArrowRight'), false);
assert.equal(key({ closest: () => rows[2] }, 'ArrowUp'), false, 'nested controls keep their keys');
assert.equal(key(active, 'ArrowUp', { shiftKey: true }), false);
modalOpen = true;
assert.equal(key(active, 'ArrowUp'), false);
modalOpen = false;

state.albumsViewMode = 'grid';
state.selectedPhotoId = 'b';
active = rows[1];
assert.ok(key(active, 'ArrowDown')); guarded();
assert.equal(state.selectedPhotoId, 'd', 'vertical keys choose the closest center');
assert.ok(key(active, 'ArrowLeft')); guarded();
assert.equal(state.selectedPhotoId, 'c');
const lastGuard = guarded;
assert.ok(key(active, 'ArrowLeft'));
assert.equal(guarded, lastGuard, 'row boundaries do not wrap');
state.selectedPhotoId = null;
active = body;
assert.ok(key(active, 'ArrowDown')); guarded();
assert.equal(state.selectedPhotoId, 'a');
state.activeModule = 'Archive';
assert.equal(key(body, 'ArrowDown'), false);
console.log('Albums keyboard: ready state, scoped keys, list, visual grid, guarded preview and retained selection passed.');
