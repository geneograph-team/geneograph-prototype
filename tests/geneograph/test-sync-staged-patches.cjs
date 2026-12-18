'use strict';

// Board Sync and Undo keep project references intact (#1036): a later staged patch for
// the same record adds only its own fields, and deleting a linked project record
// clears that board's Undo history.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('./source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const context = vm.createContext({ structuredClone, geneoHistoryRuntime: { boardId: 'b1', undo: ['step'], redo: ['next'] } });
vm.runInContext(section(read('modules/geneograph/geneograph-sync-records.js'), 'geneoMergeStagedPatch', 'stageGeneoSyncRecordPreview'), context);
vm.runInContext(section(read('modules/geneograph/geneograph-history-selection.js'), 'geneoForgetBoardHistory', 'geneoSnapshot'), context);

const note = { id: 'n1', title: 'Census', body: 'Old', linkedEventIds: ['e1', 'e2'], updatedAt: 't0' };
// The tree's own changes prune a link; a sticky then changes the body.
const treePatch = { key: 'notes', id: 'n1', before: structuredClone(note), after: { ...structuredClone(note), linkedEventIds: ['e1'] } };
context.geneoMergeStagedPatch(treePatch, { key: 'notes', id: 'n1', before: structuredClone(note), after: { ...structuredClone(note), body: 'New', updatedAt: 't1' } });
assert.deepEqual(treePatch.after, { ...note, body: 'New', linkedEventIds: ['e1'], updatedAt: 't1' }, 'The pruned link stays pruned');
// A second sticky on the same note changes the title only.
context.geneoMergeStagedPatch(treePatch, { key: 'notes', id: 'n1', before: structuredClone(note), after: { ...structuredClone(note), title: 'Census 1881', updatedAt: 't2' } });
assert.deepEqual(treePatch.after, { ...note, title: 'Census 1881', body: 'New', linkedEventIds: ['e1'], updatedAt: 't2' }, 'Both stickies sync');
// A field the later patch removes is removed.
const place = { id: 'p1', name: 'Town', approximateRadiusMeters: 50 };
const placePatch = { key: 'places', id: 'p1', before: structuredClone(place), after: { ...structuredClone(place), name: 'Old Town' } };
const { approximateRadiusMeters, ...withoutRadius } = place;
context.geneoMergeStagedPatch(placePatch, { key: 'places', id: 'p1', before: structuredClone(place), after: withoutRadius });
assert.deepEqual(placePatch.after, { id: 'p1', name: 'Old Town' });

context.geneoForgetBoardHistory([{ id: 'b2' }]);
assert.deepEqual(JSON.parse(JSON.stringify(context.geneoHistoryRuntime)), { boardId: 'b1', undo: ['step'], redo: ['next'] }, 'Other boards keep their history');
context.geneoForgetBoardHistory(new Set([{ id: 'b1' }]));
assert.deepEqual(JSON.parse(JSON.stringify(context.geneoHistoryRuntime)), { boardId: 'b1', undo: [], redo: [] });

console.log('Sync staged patches: field-by-field merge and board history clearing passed.');
