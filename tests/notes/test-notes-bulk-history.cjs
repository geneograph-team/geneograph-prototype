'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../src/modules/notes', name), 'utf8');
const slice = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a) + a.length));
const source =
    slice(read('editor.js'), 'const notesBulkSelection =', 'function bindNotesBrowserControls()') +
    slice(read('editor.js'), 'function touchNote(', 'function notesSaveStatusFor(') +
    slice(read('editor.js'), 'function updateRelatedNoteLinks(', 'function duplicateCentralNote(') +
    slice(read('notes-model.js'), 'function applyNotesBulkCollections(', 'function setNoteCollections(') +
    slice(read('notes-model.js'), 'function bindNotesHistoryControls(', 'function destroyNotesRichTextEditor()') +
    slice(read('search-and-dialogs.js'), 'function deleteNotesRecords(', 'function openDeleteNoteModal(');
const assertions = String.raw`
const notes = [
    { id: 'a', projectId: 'p', collectionIds: ['c'], relatedNoteIds: ['b'], favorite: false },
    { id: 'b', projectId: 'p', collectionIds: [], relatedNoteIds: [], favorite: true },
    { id: 'c', projectId: 'p', collectionIds: ['other'], relatedNoteIds: ['b'], favorite: false },
    { id: 'foreign', projectId: 'q', collectionIds: [], relatedNoteIds: ['b'] }
];
const state = { activeModule: 'Notes', notesView: 'all', selectedNoteId: 'a' };
const sampleData = { notes, sourceLinks: [
    { projectId: 'p', targetType: 'note', targetId: 'b' },
    { projectId: 'q', targetType: 'note', targetId: 'b' }
], links: [{ projectId: 'p', fromType: 'note', fromId: 'b' }], archiveFiles: [
    { id: 'af-1', projectId: 'p', linkedNoteIds: ['b', 'a'] },
    { id: 'af-foreign', projectId: 'q', linkedNoteIds: ['b'] }
] };
let visible = notes.slice(0, 3), project = 'p', invalidations = 0, renders = 0;
const currentProjectId = () => project;
const filteredNotes = () => visible;
const notesText = (key, options = {}) => key + (options.count === undefined ? '' : ':' + options.count);
const showToast = () => {};
let toolbarFits = 0, menuItems = [];
const i18nT = key => key, escapeHtml = value => String(value), icon = {};
const renderBulkToolbarAction = ({ attribute }) => '<button ' + attribute + '></button>';
const closeMenu = () => {}, positionAnchoredActionMenu = () => {}, bindMenuLifecycle = () => {};
const renderActionMenuGroups = groups => { menuItems = groups.flatMap(group => group.items); return ''; };
const document = { getElementById: () => null, body: { appendChild() {} },
    createElement: () => ({ setAttribute() {}, addEventListener() {} }) };
const syncBulkToolbarSummary = (toolbar, count) => { countLabel.textContent = String(count); if (!toolbar.hidden) toolbarFits++; };
const renderBulkToolbarSummary = count => '<strong>' + count + '</strong>';
const markPrototypeSessionEdited = () => invalidations++;
const renderNotesPreservingInteraction = () => renders++;
const getProjectNoteCollections = () => [{ id: 'c' }, { id: 'other' }];
const normalizeCentralNoteIdArray = ids => [...new Set(ids || [])];
const getNote = (id, opts = {}) => sampleData.notes.find(note => note.id === id && (!opts.projectId || note.projectId === opts.projectId)) || null;
const refreshNoteBrowserRow = () => {};
const selectedNote = () => null;
const notesRichTextRuntime = { instance: null };
const keptBoardCopies = [];
const geneoKeepNoteStickiesOnBoards = (ids, projectId) => keptBoardCopies.push({ ids, projectId });

reconcileNotesBulkSelection(filteredNotes());
toggleNotesBulkSelection('a', true);
toggleNotesBulkSelection('c', true, true);
assert.equal(notesBulkSelection.ids.size, 3);
assert.equal(state.selectedNoteId, 'a');
toggleNotesBulkSelection('b', false);
assert.equal(notesBulkSelection.ids.size, 2);
let captured = captureNotesBulkAction();
visible = notes.slice(0, 2);
assert.equal(resolveNotesBulkAction(captured), null);
reconcileNotesBulkSelection(filteredNotes());
assert.equal(notesBulkSelection.ids.size, 1);
visible = notes.slice(0, 3);
reconcileNotesBulkSelection(filteredNotes());
selectAllNotesBulk(true);
captured = captureNotesBulkAction();
project = 'q';
assert.equal(resolveNotesBulkAction(captured), null);
project = 'p';
clearNotesBulkSelection();
reconcileNotesBulkSelection(filteredNotes());
selectAllNotesBulk(true);
assert.equal(resolveNotesBulkAction(captured), null);
captured = captureNotesBulkAction();
applyNotesBulkAction(captured, 'favorite-add');
assert.equal(invalidations, 1);
assert.equal(renders, 1);
assert.ok(notes.slice(0, 3).every(note => note.favorite));
assert.equal(state.selectedNoteId, 'a');
applyNotesBulkAction(captured, 'favorite-add');
assert.equal(invalidations, 1);
applyNotesBulkAction(captured, 'archive-add');
assert.equal(invalidations, 2);
assert.equal(renders, 2);
assert.ok(notes.slice(0, 3).every(note => note.archived));
applyNotesBulkAction(captured, 'archive-remove');
assert.equal(invalidations, 3);
assert.ok(notes.slice(0, 3).every(note => !note.archived));
let membership = applyNotesBulkCollections(resolveNotesBulkAction(captured), new Map([['c', true]]), 'p');
assert.equal(membership.changed, 2);
assert.deepEqual(notes[2].collectionIds, ['other', 'c']);
applyNotesBulkCollections(resolveNotesBulkAction(captured), new Map([['c', false]]), 'p');
assert.deepEqual(notes[2].collectionIds, ['other']);
notes[0].updatedAt = '2026-01-01T00:00:00.000Z';
notes[1].relatedNoteIds = ['a', 'c'];
notes[2].updatedAt = '2026-01-01T00:00:00.000Z';
const invalidationsBeforeRelated = invalidations;
updateRelatedNoteLinks('a', ['b']);
assert.equal(invalidations, invalidationsBeforeRelated, 'unchanged relatedNoteIds must not emit edit invalidation');
assert.equal(notes[0].updatedAt, '2026-01-01T00:00:00.000Z', 'unchanged relatedNoteIds must not rewrite updatedAt');
updateRelatedNoteLinks('a', ['b', 'c']);
assert.equal(invalidations, invalidationsBeforeRelated + 1, 'reciprocal relatedNoteIds updates must batch into one invalidation');
assert.deepEqual(notes[0].relatedNoteIds, ['b', 'c']);
assert.deepEqual(notes[2].relatedNoteIds, ['b', 'a']);
notes[2].relatedNoteIds = ['b'];
notes[0].updatedAt = '2026-01-01T00:00:00.000Z';
updateRelatedNoteLinks('a', ['b', 'c']);
assert.equal(invalidations, invalidationsBeforeRelated + 2, 'a repaired backlink alone commits one notes edit');
assert.equal(notes[0].updatedAt, '2026-01-01T00:00:00.000Z', 'an unchanged owner list is not touched');
assert.deepEqual(notes[2].relatedNoteIds, ['b', 'a']);
notes[0].relatedNoteIds = ['b'];
notes[1].relatedNoteIds = [];
notes[2].relatedNoteIds = ['b'];
assert.equal(deleteNotesRecords(['b', 'foreign'], 'p'), 1);
assert.deepEqual(keptBoardCopies, [{ ids: ['b'], projectId: 'p' }], 'Linked stickies are kept before the notes go');
assert.equal(invalidations, invalidationsBeforeRelated + 3);
assert.ok(sampleData.notes.some(note => note.id === 'foreign'));
assert.equal(sampleData.sourceLinks.length, 1);
assert.equal(sampleData.sourceLinks[0].projectId, 'q');
assert.deepEqual(notes[0].relatedNoteIds, []);
assert.deepEqual(notes[3].relatedNoteIds, ['b']);
assert.equal(sampleData.links.length, 0);
assert.deepEqual(sampleData.archiveFiles[0].linkedNoteIds, ['a']);
assert.deepEqual(sampleData.archiveFiles[1].linkedNoteIds, ['b']);
state.notesView = 'archived';
reconcileNotesBulkSelection([]);
assert.equal(notesBulkSelection.ids.size, 0);

const button = () => ({ disabled: false, handlers: new Map(),
    addEventListener(name, fn) { this.handlers.set(name, fn); },
    removeEventListener(name, fn) { if (this.handlers.get(name) === fn) this.handlers.delete(name); } });
const undo = button(), redo = button(), listeners = new Set();
const instance = { history: { stack: { undo: [], redo: [] },
    undo() { this.stack.redo.push(this.stack.undo.pop()); listeners.forEach(fn => fn()); },
    redo() { this.stack.undo.push(this.stack.redo.pop()); listeners.forEach(fn => fn()); } },
    on(name, fn) { listeners.add(fn); }, off(name, fn) { listeners.delete(fn); } };
notesRichTextRuntime.instance = instance;
const toolbar = { querySelector: selector => selector.includes('undo') ? undo : redo };
const cleanup = bindNotesHistoryControls(instance, toolbar);
assert.ok(undo.disabled && redo.disabled);
instance.history.stack.undo.push(1); listeners.forEach(fn => fn());
assert.ok(!undo.disabled && redo.disabled);
undo.handlers.get('click')();
assert.ok(undo.disabled && !redo.disabled);
redo.handlers.get('click')();
assert.ok(!undo.disabled && redo.disabled);
cleanup();
assert.ok(undo.disabled && redo.disabled);
assert.equal(listeners.size, 0);
assert.equal(undo.handlers.size + redo.handlers.size, 0);

// The pane reveal state follows actual bulk selection, without rerendering.
const paneClasses = new Set();
const pane = { classList: { toggle(name, enabled) { if (enabled) paneClasses.add(name); else paneClasses.delete(name); } } };
const countLabel = { textContent: '' };
const allCheckbox = {};
const toggleButton = () => ({ attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } });
const favoriteButton = toggleButton(), archiveButton = toggleButton();
const bar = { hidden: true, querySelector: selector => selector === '#notesBulk-favorite' ? favoriteButton : selector === '#notesBulk-archive' ? archiveButton : allCheckbox };
const rowClasses = new Set();
const row = { classList: { toggle(name, enabled) { if (enabled) rowClasses.add(name); else rowClasses.delete(name); } } };
const rowCheckbox = { dataset: { noteBulk: 'a' }, closest: () => row };
const root = { querySelector: selector => selector === '.notes-browser-pane' ? pane : bar,
    querySelectorAll: () => [rowCheckbox] };
state.notesView = 'all';
reconcileNotesBulkSelection(notes.slice(0, 3));
syncNotesBulkControls(root);
assert.equal(paneClasses.has('has-bulk-selection'), false);
assert.equal(bar.hidden, true);
toggleNotesBulkSelection('a', true);
syncNotesBulkControls(root);
assert.equal(paneClasses.has('has-bulk-selection'), true);
assert.equal(rowCheckbox.checked, true);
assert.equal(allCheckbox.indeterminate, true);
assert.equal(bar.hidden, false);
assert.equal(toolbarFits, 1, 'only a shown bulk bar is fitted');
assert.equal(countLabel.textContent, '1', 'the bar shows how many notes are selected');
// Favourite and Archive are direct toggles: add where missing, remove only when all have it.
notes[0].favorite = true; notes[0].archived = false;
syncNotesBulkControls(root);
assert.equal(favoriteButton.attrs['aria-label'], 'bulk.actions.favoriteRemove');
assert.equal(favoriteButton.attrs['aria-pressed'], 'true');
assert.equal(archiveButton.attrs['aria-label'], 'bulk.actions.archiveAdd');
assert.deepEqual({ ...notesBulkToggleOperation('favorite', [{ favorite: true }, { favorite: false }]) }, { operation: 'favorite-add', count: 1, on: false });
assert.deepEqual({ ...notesBulkToggleOperation('archive', [{ archived: true }, { archived: true }]) }, { operation: 'archive-remove', count: 2, on: true });
selectAllNotesBulk(true);
syncNotesBulkControls(root);
assert.equal(allCheckbox.checked, true);
selectAllNotesBulk(false);
syncNotesBulkControls(root);
assert.equal(paneClasses.has('has-bulk-selection'), false);
assert.equal(rowCheckbox.checked, false);
assert.equal(bar.hidden, true);

// The More menu lists exactly the actions the narrow bar hides, with their current labels.
const barMarkup = renderNotesBulkBar();
assert.deepEqual([...barMarkup.matchAll(/id="notesBulk-([a-z]+)"/g)].map(match => match[1]),
    ['favorite', 'collection', 'archive', 'duplicate', 'canvas', 'more', 'delete', 'clear']);
const shown = new Set(['delete', 'clear']);
const narrowBar = { querySelector: selector => {
    const action = selector.slice('#notesBulk-'.length);
    return { title: 'label ' + action, getClientRects: () => shown.has(action) ? [{}] : [] };
} };
openNotesBulkMoreMenu(narrowBar, { title: 'More', getAttribute: () => 'false' });
assert.deepEqual(menuItems.map(item => item.action + ':' + item.text), ['favorite', 'collection', 'archive', 'duplicate', 'canvas']
    .map(action => action + ':label ' + action));

console.log('Notes bulk selection, scoped mutations, collection and history controls passed.');
`;
vm.runInNewContext(source + '\n' + assertions, { assert, console });

const css = read('browser-editor.css');
assert.match(css, /\.notes-row-checkbox input\s*\{[^}]*width:\s*16px;[^}]*height:\s*16px;[^}]*margin:\s*2px 0 0;/s);
// Row checkboxes stay visible like other modules' rows, not only on hover (#835).
assert.doesNotMatch(css, /\.notes-row-checkbox\s*\{[^}]*opacity:\s*0/s);
assert.match(read('browser.js'), /class="notes-browser-pane\$\{notesBulkSelection\.ids\.size \? ' has-bulk-selection' : ''\}/);
