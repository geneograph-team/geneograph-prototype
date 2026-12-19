'use strict';

// TEMPORARY INTERNAL QA FIXTURE. Remove before open user testing.
const relationshipFiles = require('../people/relationship-files.cjs');
const geneographFiles = require('../geneograph/geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const context = installI18n(vm.createContext({
    console, performance, structuredClone, TextDecoder, TextEncoder, Blob, File, URL, Response, AbortSignal,
    state: { language: 'en' }, prototypeSessionEditRevision: 0,
    geneoThemeColor: dark => dark,
    getComputedStyle: () => ({ getPropertyValue: () => '#18211F' }),
    validProjectById: id => vm.runInContext('sampleData', context).projects.find(project => project.id === id),
    document: { documentElement: { lang: 'en' } },
    t: value => value,
    escapeHtml: value => value,
    getPlaceDisplay: () => '', getPlaceEventDisplay: () => '',
    getPersonPhotoCount: () => 0, getArchiveFilesForPerson: () => [], getNotesForPerson: () => [],
    sourceIdsForTarget: () => [], timelineYearFromValue: date => date?.first?.year || '',
    treeDefaultPersonId: projectId => projectId === 'whiskerfield' ? 'wf-silver' : 'p-family-tree-stress-person-1',
    cleanEditFieldValue: value => String(value ?? ''), currentProjectId: () => null
}));
for (const file of [
    'seed/sample-data', 'seed/whiskerfield-genealogy', 'shared/genealogy-dates', 'shared/person-name-helpers', 'modules/places/place-record-helpers',
    'core/project-read-model', 'shared/relationships', 'shared/parentage-rules', 'shared/project-read-providers', 'modules/people/relationships', 'shared/tree-seed-model',
    'modules/people/person-form-fields', 'modules/people/person-editor', ...relationshipFiles.files('relationship-editor'),
    'modules/archive/archive-sources', 'shared/filter-fields', 'modules/people/directory', 'core/validation', 'core/project-board-validation', 'shared/file-formats', 'modules/archive/archive-documents',
    ...require('../projects/gedcom-files.cjs').files, 'seed/family-tree-stress-data', 'seed/family-tree-stress-test',
    'modules/albums/photo-layout-and-crop', 'modules/albums/person-photo',
    'modules/geneograph/geneograph-runtime', 'modules/geneograph/geneograph-shadow', 'modules/geneograph/geneograph-link-indicator',
    'modules/geneograph/geneograph-model', ...geneographFiles.files('editor-core'),
    'modules/geneograph/geneograph-place-sync', 'modules/geneograph/geneograph-sidebar'
])
{
    const filename = path.join(__dirname, '../../src', file + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}

// Match the palette setup of check-project-data-contract.cjs.
const palette = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const tones = fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-branches.js'), 'utf8');
vm.runInContext(palette.slice(palette.indexOf('const TREE_PALETTE_DEFAULTS'), palette.indexOf('function normalizeTreePalette'))
    + tones.slice(tones.indexOf('function treePaletteLinearRgb'), tones.indexOf('function applyTreePalette')), context);
const run = code => vm.runInContext(code, context);
const projectId = 'p-family-tree-stress';
const focus = 'p-family-tree-stress-person-1';
const sample = run('sampleData');
const project = sample.projects.find(item => item.id === projectId);
const scoped = key => sample[key].filter(record => record.projectId === projectId);
const whiskerfield = () => JSON.stringify([sample.people.filter(p => p.projectId === 'whiskerfield'),
    sample.families.filter(f => f.projectId === 'whiskerfield'), sample.media.filter(m => m.projectId === 'whiskerfield'),
    sample.boards.filter(b => b.projectId === 'whiskerfield')]);
const p1Before = whiskerfield();
assert.equal(sample.projects.length, 2);
assert.equal(project.defaultPersonId, focus);
assert.equal(context.getProjectPeopleCount(projectId), 6481);
assert.equal(scoped('people').length, 0);
assert.equal(scoped('families').length, 0);
assert.equal(scoped('boards').length, 0);
assert.equal(scoped('media').length, 0);
assert.equal(context.ensureFamilyTreeStressTestProjectLoaded('whiskerfield'), true);

const source = run('FAMILY_TREE_STRESS_TEST_GEDCOM');
const parsed = context.parseGedcomImport(source);
const individuals = parsed.roots.filter(record => record.tag === 'INDI');
const familyRecords = parsed.roots.filter(record => record.tag === 'FAM');
assert.equal(individuals.length, 6481);
assert.equal(familyRecords.length, 1950);
assert.equal(source.split(/\r?\n/).filter(line => /^2 DATE /.test(line)).length, 7237);
const start = performance.now();
const draft = context.buildFamilyTreeStressTestFixture(project);
const buildMs = performance.now() - start;
assert.deepEqual(Array.from(draft.errors), []);
assert.equal(draft.records.people.length, 6481);
assert.equal(draft.records.families.length, 1950);
assert.equal(new Set(draft.records.people.map(p => p.id)).size, 6481);
assert.equal(new Set(draft.records.families.map(f => f.id)).size, 1950);
assert.equal(draft.project.defaultPersonId, focus);
assert.equal(draft.records.people[0].names.first, 'Person');
assert.equal(draft.records.people[0].names.last, '2573');
assert.equal(draft.records.people[0].birth.first.year, 1999);
assert.equal(draft.records.people[0].birth.first.month, 4);
assert.equal(draft.records.people[0].birth.first.day, 4);

const canonicalByXref = new Map(individuals.map((record, index) => [record.xref, draft.records.people[index].id]));
const familyByXref = new Map(draft.records.families.map(record => [record.gedcomXref, record]));
const childClaims = new Map();
for (const person of individuals)
{
    for (const link of person.children.filter(node => node.tag === 'FAMC'))
    {
        if (!childClaims.has(link.value)) childClaims.set(link.value, []);
        childClaims.get(link.value).push(person.xref);
    }
}
for (const sourceFamily of familyRecords)
{
    const family = familyByXref.get(sourceFamily.xref);
    assert.ok(family);
    const member = tag => sourceFamily.children.find(node => node.tag === tag)?.value;
    assert.equal(family.partnerAId, canonicalByXref.get(member('HUSB')) || '');
    assert.equal(family.partnerBId, canonicalByXref.get(member('WIFE')) || '');
    const expectedChildren = new Set([...sourceFamily.children.filter(node => node.tag === 'CHIL').map(node => node.value),
        ...(childClaims.get(sourceFamily.xref) || [])].map(xref => canonicalByXref.get(xref)));
    assert.deepEqual(new Set(family.childIds), expectedChildren);
}
assert.ok(draft.records.people.every(person => person.names.first === 'Person' && /^\d{4}$/.test(person.names.last)));
for (const key of ['places', 'media', 'archiveFiles', 'sources', 'sourceLinks', 'notes'])
    assert.equal(draft.records[key].length, 0, key);
assert.throws(() => context.buildFamilyTreeStressTestFixture(project, 'invalid GEDCOM'));
assert.equal(scoped('people').length, 0);
assert.equal(scoped('families').length, 0);

const openedAt = performance.now();
assert.equal(context.ensureFamilyTreeStressTestProjectLoaded(projectId), true);
const openMs = performance.now() - openedAt;
assert.equal(scoped('people').length, 6481);
assert.equal(scoped('families').length, 1950);
assert.ok(scoped('events').length > 0);
assert.equal(context.getProjectPeopleCount(projectId), 6481);
assert.equal(whiskerfield(), p1Before);
assert.equal(JSON.stringify(scoped('people')), JSON.stringify(draft.records.people));
assert.equal(JSON.stringify(scoped('families')), JSON.stringify(draft.records.families));
const boards = scoped('boards');
const boardMedia = scoped('media');
assert.equal(boards.length, 5);
assert.equal(boardMedia.length, 8);
assert.equal(scoped('boardCollections').length, 1);
const peopleIds = new Set(scoped('people').map(person => person.id));
const mediaIds = new Set(boardMedia.map(photo => photo.id));
for (const photo of boardMedia)
{
    const original = sample.media.find(item => item.projectId === 'whiskerfield' && item.src === photo.src);
    assert.ok(original);
    for (const field of ['width', 'height', 'sizeBytes', 'mimeType']) assert.equal(photo[field], original[field]);
    assert.equal(fs.statSync(path.join(__dirname, '../../src', photo.src)).size, photo.sizeBytes);
    assert.equal(photo.personIds.length, 0);
    assert.equal(photo.albumIds.length, 0);
    assert.equal(Object.keys(photo.personRegions).length, 0);
    assert.equal(photo.placeId, null);
}
assert.deepEqual(Array.from(boards, board => board.diagram.people.length), [100, 200, 200, 500, 1000]);
for (const board of boards)
{
    const { diagram } = board;
    assert.equal(diagram.nodes.filter(node => node.type === 'person').length, diagram.people.length);
    assert.equal(diagram.nodes.filter(node => node.type === 'image').length, diagram.people.length / 5);
    assert.ok(diagram.people.every(person => peopleIds.has(person.treePersonId)));
    assert.ok(diagram.nodes.filter(node => node.type === 'image').every(node =>
        node.imageRef.scope === 'project' && mediaIds.has(node.imageRef.id)));
    assert.ok(diagram.connections.some(connection => connection.kind === 'family-partner'));
    assert.ok(diagram.connections.filter(connection => connection.kind === 'family-child').length >= 2);
    assert.ok(diagram.connections.some(connection => connection.route.mode === 'manual'));
    assert.ok(diagram.nodes.length <= 2000 && diagram.connections.length <= 4000);
}
assert.equal(JSON.stringify(boards[1].diagram.nodes), JSON.stringify(boards[2].diagram.nodes));
assert.ok(boards[2].diagram.connections.length > 5 * boards[1].diagram.connections.length);
assert.ok(boards[4].diagram.connections.length > 1800);
// Generation does not depend on mutable Whiskerfield media records.
const allMedia = sample.media;
sample.media = boardMedia;
const regenerated = context.buildFamilyTreeStressTestBoards(draft);
sample.media = allMedia;
assert.equal(JSON.stringify(regenerated.boards), JSON.stringify(boards), 'QA layouts are deterministic');
const firstBoard = boards[0];
firstBoard.title = 'Edited QA board';
const treePeople = context.getPeople(projectId).map(person => context.toTreePerson(person));
const directory = context.peopleDirectoryContext(projectId).records;
assert.equal(treePeople.length, 6481);
assert.equal(new Set(treePeople.map(person => person.id)).size, 6481);
assert.equal(directory.length, 6481);
assert.equal(new Set(directory.map(person => person.id)).size, 6481);
const first = scoped('people').find(person => person.id === focus);
first.names.first = 'Edited';
const eventCount = scoped('events').length;
assert.equal(context.ensureFamilyTreeStressTestProjectLoaded(projectId), true);
assert.equal(scoped('people').length, 6481);
assert.equal(scoped('families').length, 1950);
assert.equal(scoped('events').length, eventCount);
assert.equal(scoped('people').find(person => person.id === focus).names.first, 'Edited');
assert.equal(scoped('boards').length, 5);
assert.equal(scoped('boards')[0], firstBoard);
assert.equal(scoped('boards')[0].title, 'Edited QA board');
assert.equal(scoped('media').length, 8);
assert.equal(whiskerfield(), p1Before);
console.log(JSON.stringify({ ok: true, people: 6481, families: 1950,
    buildMs: Math.round(buildMs), firstOpenMs: Math.round(openMs),
    note: 'Node timings are not browser render/layout measurements' }, null, 2));
