'use strict';
// Long note lists keep a bounded run of rows around the visible part (#919).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../src/modules/notes', name), 'utf8').replace(/\r\n/g, '\n');
const slice = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a) + a.length));
const browser = read('browser.js');
const source = slice(browser, 'const NOTES_LIST_WINDOW', 'function renderNotes(')
    + slice(browser, 'function renderNotesListView(', 'function notesBrowserScroller(')
    + slice(read('editor.js'), 'function handleNotesListClick(', 'function bindNotesSplitPaneControls(');

vm.runInNewContext(source + String.raw`
const renderNoteListRow = (note, position) => '<row ' + note.id + ' ' + position + '>';
const rowsIn = markup => [...markup.matchAll(/<row (\d+)/g)].map(match => Number(match[1]));
const notes = count => Array.from({ length: count }, (_, id) => ({ id }));

// Short lists are rendered whole.
assert.equal(rowsIn(renderNotesListView(notes(100))).length, 100);
assert.match(renderNotesListView(notes(100)), /padding-block: 0px 0px/);

// Long lists render one run; the padding stands in for the other rows.
let markup = renderNotesListView(notes(5000));
assert.deepEqual([rowsIn(markup).length, rowsIn(markup)[0]], [100, 0]);
assert.match(markup, new RegExp('padding-block: 0px ' + 4900 * notesListWindow.pitch + 'px'));
assert.match(markup, /aria-posinset="1" aria-setsize="5000"/);

// A render that gets its scroll position back starts with the same rows, within a shorter list too.
notesListWindow.start = 3000;
notesListWindow.keepStart = true;
markup = renderNotesListView(notes(5000));
assert.deepEqual([rowsIn(markup)[0], rowsIn(markup).at(-1)], [3000, 3099]);
assert.equal(rowsIn(renderNotesListView(notes(2000)))[0], 1900);
assert.equal(rowsIn(renderNotesListView(notes(30))).length, 30);
notesListWindow.keepStart = false;
assert.equal(rowsIn(renderNotesListView(notes(5000)))[0], 0);

// The run moves only when the visible rows come close to one of its ends.
const start = (start, first, total = 5000) => notesListWindowStart({ start, end: start + 100, total, first, last: first + 6 });
assert.equal(start(0, 0), 0);
assert.equal(start(0, 70), 0);
assert.equal(start(0, 80), 33);
assert.equal(start(33, 50), 3, 'scrolling up brings earlier rows back');
assert.equal(start(0, 2500), 2453);
assert.equal(start(4800, 4994), 4900);
assert.equal(start(4900, 4994), 4900);
for (let first = 0; first <= 4994; first++)
{
    const next = start(0, first);
    assert.ok(next <= first && next + 100 >= first + 6, 'visible rows are always rendered');
    assert.equal(start(next, first), next, 'the run settles');
}

// One listener serves rows that were added later.
const calls = [];
const state = {};
const appNavigationMarkIntent = () => {};
const renderNotesPreservingInteraction = () => calls.push('render');
const toggleNotesBulkSelection = (...args) => calls.push(['bulk', ...args]);
const syncNotesBulkControls = () => {};
const openNotesMenu = id => calls.push(['menu', id]);
const record = { favorite: false };
const getNote = () => record, touchNote = () => {}, showToast = () => {}, notesText = key => key;
const click = (dataset, extra = {}) =>
{
    let stopped = false;
    handleNotesListClick({ target: { closest: () => dataset && { dataset, ...extra } }, shiftKey: true, stopPropagation: () => { stopped = true; } });
    return stopped;
};
assert.equal(click({ noteRow: 'a' }), false);
assert.equal(state.selectedNoteId, 'a');
assert.equal(click({ noteBulk: 'b' }, { checked: true }), true);
assert.equal(click({ noteMenu: 'c' }), true);
assert.equal(click({ noteFavorite: 'd' }), true);
assert.equal(record.favorite, true);
click(null);
assert.deepEqual(JSON.parse(JSON.stringify(calls)), ['render', ['bulk', 'b', true, true], ['menu', 'c'], 'render']);
`, { assert });

console.log('Notes long list window and row actions passed.');
