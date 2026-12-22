'use strict';

const relationshipFiles = require('../people/relationship-files.cjs');
const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const context = installI18n(vm.createContext({
    geneoDiagramIndexPart: () => null,
    window: { GENEO_SEED_BOARD_ASSETS: [], addEventListener() {} },
    t: text => text,
    // Canonical place reads; the owner lives in place-record-helpers, outside this file set.
    placeLocalizedDisplayText: place => place?.name || '',
    state: { language: 'en', geneoBoardViewports: {} },
    document: { documentElement: { lang: 'en' } },
    geneoThemeColor: dark => dark,
    getComputedStyle: () => ({ getPropertyValue: () => '#18211F' }),
    icon: new Proxy({}, { get: () => '<svg></svg>' }),
    renderPersonAvatar: () => '',
    assert, atob,
    structuredClone
}));
const files = [
    'seed/sample-data', 'seed/whiskerfield-genealogy', 'seed/seed-genealogy', 'shared/genealogy-dates', 'modules/places/place-record-helpers',
    'shared/person-name-helpers', 'shared/scene-presentation', 'shared/media-and-album-model', 'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
    'modules/people/person-form-fields', 'modules/people/person-editor', 'shared/date-and-place-fields',
    'modules/archive/archive-sources', 'seed/whiskerfield-research',
    'shared/file-formats', 'shared/rich-text', 'modules/albums/photo-layout-and-crop', 'modules/albums/person-photo',
    'modules/geneograph/geneograph-runtime', 'modules/geneograph/geneograph-model',
    ...geneographFiles.files('editor-core'), 'modules/geneograph/geneograph-theme-board', 'modules/geneograph/geneograph-sidebar',
    'modules/geneograph/geneograph-board-files', ...geneographFiles.files('pickers'), 'modules/geneograph/geneograph-shadow', 'modules/geneograph/geneograph-link-indicator',
    'assets/boards/whiskerfield-names-on-the-back', 'assets/boards/whiskerfield-family-research', 'seed/seed-boards', 'core/validation', 'core/project-board-validation',
    ...relationshipFiles.files('relationship-editor'), 'modules/people/controls',
    'core/project-read-model', 'shared/project-read-providers', 'modules/geneograph/geneograph-tree-review-model',
    'modules/geneograph/geneograph-sync-records', 'modules/geneograph/geneograph-tree-review-relatives', 'modules/geneograph/geneograph-tree-import', 'modules/geneograph/geneograph-relationships', 'modules/geneograph/geneograph-canvas-render', 'modules/geneograph/geneograph-layout', 'modules/geneograph/geneograph-pointer'
];
const sourceDirectory = path.join(__dirname, '../../src');
const indexHtml = fs.readFileSync(path.join(sourceDirectory, 'index.html'), 'utf8');
const orderedScripts = Array.from(indexHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/g), match => match[1]);
const scriptOrder = new Map(orderedScripts.map((name, index) => [name, index]));
// Load the existing shared graph color recipe without Tree runtime state.
const treePaletteSource = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const treeToneSource = fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-branches.js'), 'utf8');
vm.runInContext(treePaletteSource.slice(treePaletteSource.indexOf('const TREE_PALETTE_DEFAULTS'), treePaletteSource.indexOf('function normalizeTreePalette'))
    + treeToneSource.slice(treeToneSource.indexOf('function treePaletteLinearRgb'), treeToneSource.indexOf('function applyTreePalette')), context);
for (const file of files) assert.ok(scriptOrder.has(file + '.js'), file + ' must be part of the app startup');
files.sort((left, right) => scriptOrder.get(left + '.js') - scriptOrder.get(right + '.js'));

for (const file of files)
{
    const filename = path.join(__dirname, '../../src', file + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}
vm.runInContext(fs.readFileSync(path.join(sourceDirectory, 'core/bootstrap.js'), 'utf8')
    .split('function prototypeSessionBeforeUnload')[0], context);

vm.runInContext(`
let nextId = 0;
const createRuntimeId = prefix => prefix + '-sync-test-' + ++nextId;
const currentProjectId = () => 'whiskerfield';
const validProjectById = id => sampleData.projects.find(project => project.id === id);
const updatePrototypeSessionUnloadGuard = () => {};
const invalidateGeneographBoardPreview = () => {};
const serialize = value => JSON.stringify(value);
const template = structuredClone(sampleData.boards.find(board => board.projectId === 'whiskerfield' && board.diagram.people.length >= 2));
const canonicalTemplate = getPeople('whiskerfield').find(person => !person.deleted);
const person = (id, gender) => { const record = { ...structuredClone(canonicalTemplate), id, gender }; sampleData.people.push(record); return record; };

const father = person('sync-validation-father', 'male');
const mother = person('sync-validation-mother', 'female');
const otherFather = person('sync-validation-other-father', 'male');
const child = person('sync-validation-child', 'male');
const existing = geneoReviewNewFamily('sync-validation-existing', 'whiskerfield', [father.id, mother.id]);
existing.childIds = [child.id];
existing.parentChildTypes = { [father.id + '|' + child.id]: 'Biological', [mother.id + '|' + child.id]: 'Biological' };
sampleData.families.push(existing);
invalidateProjectReadModel('whiskerfield', ['people', 'families']);

const board = structuredClone(template);
const [boardParent, boardChild] = board.diagram.people;
boardParent.treePersonId = otherFather.id;
boardChild.treePersonId = child.id;
for (const item of [boardParent, boardChild])
    for (const key of ['birth', 'death']) if (item[key]) item[key].placeId = null;
board.id = 'sync-validation-board';
Object.assign(board.diagram, {
    people: [boardParent, boardChild],
    nodes: [boardParent, boardChild].map(item => board.diagram.nodes.find(node => node.personId === item.id)),
    families: [{ id: 'sync-validation-board-family', partnerIds: [boardParent.id], children: [{
        personId: boardChild.id, parentChildTypes: { [boardParent.id]: 'Biological' }, parentageType: 'Biological' }], events: [] }],
    connections: []
});
sampleData.boards.push(board);
state.geneoBoardId = board.id;
const draft = geneoTreeImportDraft = geneoReviewDraft(board, boardChild.id);
const relation = draft.relations.find(item => item.type === 'child' && item.ids.includes(boardParent.id));
assert.ok(relation, 'the canvas parent line is listed');
draft.relationChoices.set(relation.id, 'board');
const before = JSON.stringify(sampleData);
const plan = geneoReviewPreviewForRender(draft, false);
assert.equal(JSON.stringify(sampleData), before, 'Preview changed live data');

// The conflict names the relationship that caused it and its person, so the
// dialog can show it on that row instead of only in the footer (#1073).
const conflict = plan.errors.find(error => error.code === 'theBiologicalParentsConflictWithAn');
assert.ok(conflict, 'a third biological parent is refused');
assert.equal(conflict.relationId, relation.id);
assert.equal(conflict.personId, boardChild.id);
assert.equal(plan.errors.filter(error => error.code === conflict.code).length, 1, 'one error per child');
assert.equal(plan.error, conflict.message, 'Apply stays blocked');
assert.equal(plan.index.errorsByRelation.get(relation.id), conflict);

// The relationship row carries the message and is marked as blocking.
const row = geneoReviewRelations(draft, boardChild, plan);
assert.match(row, /class="gr-relation is-blocked"/);
assert.match(row, /aria-invalid="true"/);
assert.ok(row.includes(escapeHtml(conflict.message)));

// The banner says why Apply is blocked and points at the relationship.
const element = () => ({ hidden: false, textContent: '', dataset: {} });
const parts = new Map(['[data-gr-errors]', '[data-gr-error-title]', '[data-gr-error]', '[data-gr-error-more]',
    '[data-gr-reset-blocked-fields]', '[data-gr-locate-error]', '[data-gr-refresh]'].map(selector => [selector, element()]));
const modal = { querySelector: selector => parts.get(selector) };
draft.activePersonId = boardParent.id;
geneoReviewRenderErrors(modal, draft, plan);
assert.equal(parts.get('[data-gr-errors]').hidden, false);
assert.equal(parts.get('[data-gr-error-title]').textContent, geneoReviewText('changesCannotBeAppliedYet'));
assert.equal(parts.get('[data-gr-error]').textContent, conflict.message);
assert.equal(parts.get('[data-gr-locate-error]').hidden, false, 'Show the problem stays available on the affected person too');
assert.equal(parts.get('[data-gr-locate-error]').dataset.grLocateError, boardChild.id);
assert.equal(parts.get('[data-gr-locate-error]').dataset.grLocateRelation, relation.id);
assert.equal(parts.get('[data-gr-error-more]').hidden, plan.errors.length === 1);

// Undo clears the error and the banner; nothing was written.
draft.relationChoices.delete(relation.id);
const cleared = geneoReviewPreviewForRender(draft, false);
assert.ok(!cleared.errors.some(error => error.code === conflict.code));
geneoReviewRenderErrors(modal, draft, cleared);
assert.equal(parts.get('[data-gr-errors]').hidden, !cleared.error);
assert.equal(JSON.stringify(sampleData), before);

// A problem no single relationship caused stays a dialog-wide error.
const global = { ...plan, errors: [{ message: 'Global', code: 'thisConnectionWouldCreateARelationship', personId: '', relationId: '' }], error: 'Global' };
geneoReviewRenderErrors(modal, draft, global);
assert.equal(parts.get('[data-gr-errors]').hidden, false);
assert.equal(parts.get('[data-gr-error]').textContent, 'Global');
assert.equal(parts.get('[data-gr-locate-error]').hidden, true);
`, context);
console.log('Sync validation errors point at the affected relationship');
