'use strict';

// Record IDs are unique only within a project, so lookups that are given a project find
// that project's record even when another project uses the same ID (#1042).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('../geneograph/source-section.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const sampleData = {
    notes: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    media: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    boards: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    people: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    places: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    events: [{ id: 'same', projectId: 'a' }, { id: 'same', projectId: 'b' }],
    archiveFiles: []
};
const context = vm.createContext({ sampleData, currentProjectId: () => 'a',
    SOURCE_LINK_TARGET_TYPES: ['file', 'photo', 'person', 'event', 'note', 'place'] });
vm.runInContext(section(read('modules/notes/notes-model.js'), 'getNote', 'getProjectNoteCollections'), context);
vm.runInContext(section(read('shared/media-and-album-model.js'), 'getPhoto', 'getProjectPhotos'), context);
vm.runInContext(section(read('modules/geneograph/geneograph-model.js'), 'getGeneographBoard', 'getProjectBoardCollections'), context);
const sources = read('modules/archive/archive-sources.js');
vm.runInContext(section(sources, 'sourceTargetProjectRecord', 'sourceLinksForProject'), context);

for (const projectId of ['a', 'b'])
{
    assert.equal(context.getNote('same', { projectId }), sampleData.notes.find(item => item.projectId === projectId));
    assert.equal(context.getPhoto('same', { projectId }), sampleData.media.find(item => item.projectId === projectId));
    assert.equal(context.getGeneographBoard('same', { projectId }), sampleData.boards.find(item => item.projectId === projectId));
    for (const [type, key] of [['person', 'people'], ['place', 'places'], ['event', 'events'], ['note', 'notes'], ['photo', 'media']])
        assert.equal(context.sourceTargetRecord(type, 'same', projectId), sampleData[key].find(item => item.projectId === projectId), type);
}
assert.equal(context.getNote('same', { projectId: 'c' }), null);

console.log('Project-scoped lookups: notes, photos, boards and source targets find the record of the given project.');
