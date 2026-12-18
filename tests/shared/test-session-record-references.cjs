'use strict';

// Filters, saved People views and Tree preferences follow a merged record or drop a
// deleted one (#1042).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('../geneograph/source-section.cjs');

const source = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const state = {
    currentProjectId: 'p',
    peopleFilters: { relativesOf: 'ann', birthPlaceIds: ['old', 'keep'], deathPlaceIds: ['gone'] },
    placesFilters: { personId: 'ann', mapped: 'all' },
    albumsFilters: { personIds: ['ann', 'bob'], placeId: 'gone' },
    archiveFileFilters: { personIds: ['ann'], placeIds: ['old'] },
    notesFilters: { personIds: [], placeIds: ['old', 'keep'] },
    treeProjectViews: {
        p: { recentPersonIds: ['ann', 'bob'], colors: { reference: 'ann' },
            preferredParentalFamilies: { ann: 'f1', bob: 'f2' }, temporaryParentalFamilies: new Map([['ann', 'f3']]) },
        q: { recentPersonIds: ['ann'] }
    }
};
const context = vm.createContext({ state, structuredClone });
vm.runInContext('var peopleSavedViews = [' +
    "{ projectId: 'p', filters: { relativesOf: 'ann', birthPlaceIds: ['old'] } }," +
    "{ projectId: 'q', filters: { relativesOf: 'ann', birthPlaceIds: ['old'] } }];", context);
vm.runInContext(section(source, 'rewriteSessionRecordReferences', 'treeProjectViewState'), context);
const run = (kind, entries) => context.rewriteSessionRecordReferences('p', kind, new Map(entries));
const plain = value => JSON.parse(JSON.stringify(value));

// A merged place is replaced by the kept one, without duplicates; a deleted one is dropped.
run('place', [['old', 'keep']]);
run('place', [['gone', '']]);
assert.deepEqual(plain(state.peopleFilters.birthPlaceIds), ['keep']);
assert.deepEqual(plain(state.peopleFilters.deathPlaceIds), []);
assert.equal(state.albumsFilters.placeId, '');
assert.deepEqual(plain(state.archiveFileFilters.placeIds), ['keep']);
assert.deepEqual(plain(state.notesFilters.placeIds), ['keep']);
assert.deepEqual(plain(context.peopleSavedViews.map(view => view.filters.birthPlaceIds)), [['keep'], ['old']]);

// A deleted person leaves every filter, view and Tree preference of the project.
run('person', [['ann', '']]);
assert.equal(state.peopleFilters.relativesOf, '');
assert.equal(state.placesFilters.personId, '');
assert.deepEqual(plain(state.albumsFilters.personIds), ['bob']);
assert.deepEqual(plain(state.archiveFileFilters.personIds), []);
assert.deepEqual(plain(state.treeProjectViews.p.recentPersonIds), ['bob']);
assert.equal(state.treeProjectViews.p.colors.reference, '');
assert.deepEqual(plain(state.treeProjectViews.p.preferredParentalFamilies), { bob: 'f2' });
assert.equal(state.treeProjectViews.p.temporaryParentalFamilies.size, 0);
assert.deepEqual(plain(state.treeProjectViews.q.recentPersonIds), ['ann'], 'Another project keeps its own');
assert.equal(context.peopleSavedViews[1].filters.relativesOf, 'ann');

console.log('Session record references: merged and deleted people and places leave filters, views and Tree preferences.');
