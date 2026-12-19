'use strict';

// The main built-in sample project: its records, files, canvases and the product tour's links to them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('../people/relationship-files.cjs');
const geneographFiles = require('../geneograph/geneograph-files.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const PROJECT_ID = 'whiskerfield';
const source = path.join(__dirname, '../../src');
const read = name => fs.readFileSync(path.join(source, name), 'utf8');
const context = installI18n(vm.createContext({
    window: { GENEO_SEED_BOARD_ASSETS: [], addEventListener() {} },
    t: text => text,
    state: { language: 'en', geneoBoardViewports: {} },
    document: { documentElement: { lang: 'en' } },
    geneoThemeColor: dark => dark,
    getComputedStyle: () => ({ getPropertyValue: () => '#18211F' }),
    atob,
    structuredClone
}));
const wanted = new Set([
    'seed/sample-data', 'seed/whiskerfield-genealogy', 'seed/seed-genealogy', 'shared/genealogy-dates', 'modules/places/place-record-helpers',
    'shared/person-name-helpers', 'shared/media-and-album-model', 'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
    'modules/people/person-form-fields', 'modules/people/person-editor', 'shared/date-and-place-fields',
    'modules/archive/archive-sources', 'seed/seed-archive-records', 'seed/seed-notes-records', 'seed/whiskerfield-research', 'seed/seed-geneograph-collections',
    'shared/file-formats', 'modules/albums/photo-layout-and-crop', 'modules/albums/person-photo',
    'modules/geneograph/geneograph-runtime', 'modules/geneograph/geneograph-model',
    ...geneographFiles.files('editor-core'), 'modules/geneograph/geneograph-theme-board', 'modules/geneograph/geneograph-sidebar',
    'modules/geneograph/geneograph-board-files', ...geneographFiles.files('pickers'), 'modules/geneograph/geneograph-shadow', 'modules/geneograph/geneograph-link-indicator',
    'assets/boards/whiskerfield-names-on-the-back', 'assets/boards/whiskerfield-family-research', 'assets/boards/whiskerfield-tree-research', 'seed/seed-boards',
    'core/validation', 'core/project-board-validation', ...relationshipFiles.files('relationship-editor'), 'modules/people/controls'
]);
const order = Array.from(read('index.html').matchAll(/<script\b[^>]*\bsrc="([^"]+)\.js"/g), match => match[1]);
for (const file of wanted) assert.ok(order.includes(file), file + ' must load at startup');
const palette = read('core/state-tree-core.js');
const tones = read('modules/family-tree/tree-branches.js');
vm.runInContext(palette.slice(palette.indexOf('const TREE_PALETTE_DEFAULTS'), palette.indexOf('function normalizeTreePalette'))
    + tones.slice(tones.indexOf('function treePaletteLinearRgb'), tones.indexOf('function applyTreePalette')), context);
for (const file of order.filter(name => wanted.has(name))) vm.runInContext(read(file + '.js'), context, { filename: file + '.js' });

const sample = vm.runInContext('sampleData', context);
const collections = Array.from(vm.runInContext('PROJECT_DRAFT_COLLECTIONS', context));
const mine = Object.fromEntries(collections.map(key => [key, (sample[key] || []).filter(record => record.projectId === PROJECT_ID)]));
const project = { ...sample.projects[0] };
assert.equal(project.id, PROJECT_ID, 'the main sample is listed first');
assert.ok(project.meta.builtInSample);
delete project.meta;

// Records resolve inside the project, and no ID is shared with another project.
const prepared = context.prepareProjectDraft(project, structuredClone(mine));
assert.deepEqual(Array.from(prepared.errors), []);
for (const key of collections)
{
    assert.ok(mine[key].every(record => record.id.startsWith('wf-')), key + ' IDs start with wf-');
    assert.equal(new Set((sample[key] || []).map(record => record.id)).size, (sample[key] || []).length, key + ' IDs are unique');
}

// Stored file facts match the published files.
for (const photo of mine.media) assert.equal(fs.statSync(path.join(source, photo.src)).size, photo.sizeBytes, photo.id);
for (const file of mine.archiveFiles) assert.equal(fs.statSync(path.join(source, file.previewUrl || file.assetUrl)).size, file.sizeBytes, file.id);

// Each canvas card linked to a person carries that person's own dates.
const people = new Map(mine.people.map(person => [person.id, person]));
for (const board of mine.boards) for (const card of board.diagram.people.filter(person => person.treePersonId))
{
    const person = people.get(card.treePersonId);
    assert.ok(person, card.treePersonId);
    assert.deepEqual([card.birth.sortDate, card.death.sortDate, card.livingStatus], [person.birth.sortDate, person.death.sortDate, person.livingStatus], person.id);
}

// Every record the product tour opens exists.
const ids = new Set([PROJECT_ID, ...collections.flatMap(key => mine[key].map(record => record.id))]);
const tourIds = read('features/product-tour/product-tour.js').match(/wf-[a-z0-9-]+/g);
assert.ok(tourIds.length > 20);
for (const id of tourIds) assert.ok(ids.has(id), 'tour record ' + id);

// Notifications and recent activity name existing records.
for (const [, id] of palette.matchAll(/(?:targetId: |, )'(wf-(?!seed-act)[a-z0-9-]+)'/g)) if (id !== 'wf-') assert.ok(ids.has(id), 'activity record ' + id);
console.log('Whiskerfield sample checks passed.');
