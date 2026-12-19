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
    assert, atob,
    structuredClone
}));
const files = [
    'seed/sample-data', 'seed/whiskerfield-genealogy', 'seed/seed-genealogy', 'shared/genealogy-dates', 'modules/places/place-record-helpers',
    'shared/person-name-helpers', 'shared/media-and-album-model', 'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
    'modules/people/person-form-fields', 'modules/people/person-editor', 'shared/date-and-place-fields',
    'modules/archive/archive-sources', 'seed/whiskerfield-research',
    'shared/file-formats', 'shared/rich-text', 'modules/albums/photo-layout-and-crop', 'modules/albums/person-photo',
    'modules/geneograph/geneograph-runtime', 'modules/geneograph/geneograph-model',
    ...geneographFiles.files('editor-core'), 'modules/geneograph/geneograph-theme-board', 'modules/geneograph/geneograph-sidebar',
    'modules/geneograph/geneograph-board-files', ...geneographFiles.files('pickers'), 'modules/geneograph/geneograph-shadow', 'modules/geneograph/geneograph-link-indicator',
    'assets/boards/whiskerfield-names-on-the-back', 'assets/boards/whiskerfield-family-research', 'seed/seed-boards', 'core/validation', 'core/project-board-validation',
    ...relationshipFiles.files('relationship-editor'), 'modules/people/controls',
    'core/project-read-model', 'shared/project-read-providers', 'modules/geneograph/geneograph-tree-review-model',
    'modules/geneograph/geneograph-sync-records', 'modules/geneograph/geneograph-tree-import', 'modules/geneograph/geneograph-relationships', 'modules/geneograph/geneograph-canvas-render', 'modules/geneograph/geneograph-layout', 'modules/geneograph/geneograph-pointer'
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
const showToast = () => {};
const renderGeneographEditorPreserveScroll = () => {};
const closeModal = () => { geneoTreeImportDraft = null; };
geneoTreeImportRender = () => {};
setProjectReadModelActive('whiskerfield');

const serialize = value => JSON.stringify(value);
const snapshot = () => serialize([sampleData, geneoHistoryRuntime]);
const template = structuredClone(sampleData.boards.find(board => board.projectId === 'whiskerfield' && board.diagram.people.length >= 2));
const canonicalTemplate = getPeople('whiskerfield').find(person => !person.deleted);

function fixture(existing, suffix = String(existing))
{
    const canonical = { ...structuredClone(canonicalTemplate), id: 'sync-test-parent-' + suffix };
    sampleData.people.push(canonical);
    const board = structuredClone(template);
    const [parent, child] = board.diagram.people;
    parent.treePersonId = canonical.id;
    child.treePersonId = null;
    for (const person of [parent, child])
        for (const key of ['birth', 'death']) if (person[key]) person[key].placeId = null;
    const nodes = [parent, child].map(person => board.diagram.nodes.find(node => node.personId === person.id));
    const family = { id: 'board-family-' + suffix, partnerIds: [parent.id], children: [{
        personId: child.id, parentChildTypes: { [parent.id]: 'Biological' }, parentageType: 'Biological'
    }], events: [] };
    board.id = 'sync-test-board-' + suffix;
    Object.assign(board.diagram, { people: [parent, child], nodes, families: [family], connections: [] });
    sampleData.boards.push(board);
    state.geneoBoardId = board.id;
    const canonicalFamily = existing && geneoReviewNewFamily('sync-test-existing-' + suffix, 'whiskerfield', [canonical.id]);
    if (canonicalFamily) sampleData.families.push(canonicalFamily);
    const open = () =>
    {
        const draft = geneoTreeImportDraft = geneoReviewDraft(board, child.id);
        draft.choices.set(child.id, 'create');
        assert.equal(draft.relationChoices.size, 0);
        return draft;
    };
    return { board, parent, child, canonical, canonicalFamily, open };
}

for (const existing of [false, true])
{
    const { board, parent, child, canonical, canonicalFamily, open } = fixture(existing);
    let draft = open();
    const before = snapshot();
    const plan = geneoReviewPreviewForRender(draft, false);
    assert.equal(snapshot(), before, 'Preview changed live data');
    assert.equal(plan.error, '');
    const personId = draft.newIds.get(child.id);
    const family = plan.patches.find(patch => patch.key === 'families' && patch.after.childIds.includes(personId));
    assert.ok(family, 'Automatic parent link needs a family patch');
    assert.equal(family.before?.id || null, canonicalFamily?.id || null);
    assert.equal(family.after.parentChildTypes[canonical.id + '|' + personId], 'Biological');
    draft.activePersonId = parent.id;
    draft.search = 'search';
    draft.status = 'linked';
    draft.summaryOpen = true;
    assert.equal(geneoReviewPreviewForRender(draft, true), plan);
    const planSignature = plan => serialize([plan.patches, plan.operations, plan.errors, [...plan.statuses]]);
    assert.equal(planSignature(geneoTreeImportPreview(draft)), planSignature(plan));
    invalidateProjectReadModel('whiskerfield', ['media']);
    assert.equal(geneoReviewPreviewForRender(draft, true), plan);
    invalidateProjectReadModel('whiskerfield', ['families']);
    assert.notEqual(geneoReviewPreviewForRender(draft, true), plan);
    closeModal();
    assert.equal(snapshot(), before, 'Cancel changed live data');

    draft = open();
    const originalName = canonical.names.first;
    canonical.names.first = 'Changed after opening';
    invalidateProjectReadModel('whiskerfield', ['people']);
    const changed = snapshot();
    assert.equal(geneoTreeImportCommit(), false);
    assert.equal(snapshot(), changed, 'Stale Apply made a write');
    canonical.names.first = originalName;
    closeModal();

    draft = open();
    const beforeFailure = snapshot();
    const writer = geneoReviewWritePatches;
    geneoReviewWritePatches = (board, patches, side, rollback) =>
    {
        writer(board, patches.slice(0, 2), side, rollback);
        throw Error('Simulated partial write');
    };
    assert.equal(geneoTreeImportCommit(), false);
    geneoReviewWritePatches = writer;
    assert.equal(snapshot(), beforeFailure, 'Rollback changed records, order, metadata or history');

    const appliedId = draft.newIds.get(child.id);
    assert.equal(geneoTreeImportCommit(), true);
    assert.equal(geneoTreeImportCommit(), false);
    assert.equal(sampleData.people.filter(person => person.id === appliedId).length, 1);
    assert.equal(board.diagram.people.find(person => person.id === child.id).treePersonId, appliedId);
    const families = sampleData.families.filter(family => family.childIds.includes(appliedId));
    assert.equal(families.length, 1);
    assert.equal(families[0].parentChildTypes[canonical.id + '|' + appliedId], 'Biological');
}
const explicit = fixture(true, 'explicit');
const foreign = { ...structuredClone(explicit.canonical), id: 'sync-test-foreign', projectId: 'foreign' };
sampleData.people.push(foreign);
const foreignBefore = serialize(foreign);
const treeChild = { ...structuredClone(explicit.canonical), id: 'sync-test-linked-child' };
sampleData.people.push(treeChild);
explicit.child.treePersonId = treeChild.id;
let draft = geneoTreeImportDraft = geneoReviewDraft(explicit.board, explicit.child.id);
const relation = draft.relations[0];
draft.relationChoices.set(relation.id, 'board');
let before = snapshot();
const transfer = geneoTreeImportPreview(draft);
assert.equal(transfer.error, '');
assert.ok(transfer.patches.some(patch => patch.key === 'families' && patch.id === explicit.canonicalFamily.id
    && patch.after.childIds.includes(treeChild.id)));
assert.equal(snapshot(), before);
assert.equal(geneoTreeImportCommit(), true);
assert.equal(serialize(foreign), foreignBefore);

explicit.child.names.first = 'Board value';
treeChild.names.first = 'Tree value';
explicit.board.diagram.families[0].children[0].parentChildTypes[explicit.parent.id] = 'Adoptive';
draft = geneoTreeImportDraft = geneoReviewDraft(explicit.board, explicit.child.id);
const fields = geneoTreeImportPreview(draft).relationshipFields.get(relation.id);
const parentage = fields.find(field => field.label === 'parentageType');
assert.ok(parentage);
before = snapshot();
for (const direction of ['board', 'tree'])
{
    draft.fields.set(explicit.child.id, new Map([['names.first', direction]]));
    draft.relationshipFields.set(relation.id, new Map([[parentage.key, direction]]));
    const plan = geneoReviewPreviewForRender(draft, false);
    assert.equal(plan.error, '');
    const personKey = direction === 'board' ? 'people' : 'board.people';
    const familyKey = direction === 'board' ? 'families' : 'board.families';
    assert.equal(plan.patches.find(patch => patch.key === personKey).after.names.first,
        direction === 'board' ? 'Board value' : 'Tree value');
    assert.ok(plan.patches.some(patch => patch.key === familyKey));
    assert.equal(snapshot(), before);
}
closeModal();

const treeSide = fixture(false, 'tree-side');
treeSide.parent.treePersonId = explicit.canonical.id;
const treeSideBefore = snapshot();
draft = geneoTreeImportDraft = geneoReviewDraft(treeSide.board, treeSide.parent.id);
const imported = geneoTreeImportPreview(draft).relations.find(item => item.origin === 'tree'
    && item.treeFamilyId === explicit.canonicalFamily.id && item.type === 'child');
assert.ok(imported);
draft.relationChoices.set(imported.id, 'tree');
const staged = geneoReviewPreviewForRender(draft, false);
assert.equal(staged.error, '');
assert.ok(staged.operations.some(operation => operation.type === 'boardPerson' && operation.personId === treeSide.parent.id));
draft.activePersonId = treeSide.child.id;
assert.equal(geneoReviewPreviewForRender(draft, true), staged);
const fresh = geneoTreeImportPreview(draft);
assert.equal(serialize([fresh.operations, fresh.patches, fresh.errors, [...fresh.statuses]]),
    serialize([staged.operations, staged.patches, staged.errors, [...staged.statuses]]));
assert.equal(snapshot(), treeSideBefore);
assert.equal(geneoTreeImportCommit(), true);
assert.ok(treeSide.board.diagram.people.some(person => person.treePersonId === treeChild.id));
assert.equal(serialize(foreign), foreignBefore);

const linksBefore = [...sampleData.sourceLinks];
assert.ok(linksBefore.length > 1);
const journal = [];
geneoReviewWritePatches(treeSide.board, [{ key: 'sourceLinks', id: linksBefore[0].id, before: linksBefore[0], after: null }], 'after', journal);
for (const restore of journal.reverse()) restore();
assert.deepEqual(sampleData.sourceLinks, linksBefore);
assert.equal(sampleData.sourceLinks[0], linksBefore[0]);

{
    // Update canvas for a line drawn only on the canvas keeps the line as a
    // canvas-only one, and leaves the Family Tree as it is.
    const canvasOnly = fixture(false, 'canvas-only');
    const canvasOnlyChild = { ...structuredClone(canonicalTemplate), id: 'sync-test-canvas-only-child' };
    sampleData.people.push(canvasOnlyChild);
    canvasOnly.child.treePersonId = canvasOnlyChild.id;
    const [parentNode, childNode] = canvasOnly.board.diagram.nodes;
    const boardFamily = canvasOnly.board.diagram.families[0];
    canvasOnly.board.diagram.connections.push({ id: 'sync-test-child-line', kind: 'family-child', familyId: boardFamily.id,
        source: { nodeId: parentNode.id, port: 'bottom' }, target: { nodeId: childNode.id, port: 'top' },
        visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
    invalidateProjectReadModel('whiskerfield', ['people']);
    draft = geneoTreeImportDraft = geneoReviewDraft(canvasOnly.board, canvasOnly.child.id);
    const drawnId = boardFamily.id + ':child:' + canvasOnly.child.id + ':parent:' + canvasOnly.parent.id;
    assert.equal(geneoTreeImportPreview(draft).statuses.get(drawnId), 'notConnectedInTree');
    const canvasOnlyBefore = snapshot();
    const filled = geneoReviewFillSide(draft, ['person:' + canvasOnly.child.id], 'tree');
    assert.ok(filled.some(item => item.kind === 'relation' && item.id === drawnId), 'Update canvas picks the line drawn only on the canvas');
    const kept = geneoTreeImportPreview(draft);
    assert.equal(kept.error, '');
    assert.ok(!kept.patches.some(patch => !patch.key.startsWith('board.')), 'the Family Tree does not change');
    const lineAfter = kept.patches.find(patch => patch.key === 'board.connections').after;
    assert.deepEqual(JSON.parse(serialize([lineAfter.kind, lineAfter.familyId, lineAfter.source, lineAfter.branchId])),
        ['visual', null, { nodeId: parentNode.id, port: 'bottom' }, boardFamily.id], 'the line stays where it was, as a visual line');
    assert.equal(kept.patches.find(patch => patch.key === 'board.families').after.children.length, 0);
    assert.ok(kept.operations.some(operation => operation.relationId === drawnId && operation.canvasOnly && operation.source === 'tree'));
    assert.equal(snapshot(), canvasOnlyBefore, 'Preview changed live data');
    assert.equal(geneoTreeImportCommit(), true);
    assert.equal(canvasOnly.board.diagram.connections.find(item => item.id === 'sync-test-child-line').kind, 'visual');
    assert.equal(sampleData.families.some(family => family.childIds?.includes(canvasOnlyChild.id)), false);

    // A line the Family Tree still has for another parent waits for a decision.
    const couple = fixture(false, 'canvas-only-couple');
    const coupleChild = { ...structuredClone(canonicalTemplate), id: 'sync-test-couple-child' };
    const otherParent = { ...structuredClone(canonicalTemplate), id: 'sync-test-other-parent' };
    sampleData.people.push(coupleChild, otherParent);
    couple.child.treePersonId = coupleChild.id;
    const secondParent = { ...structuredClone(couple.parent), id: 'sync-test-board-other', treePersonId: otherParent.id };
    const secondNode = { ...structuredClone(couple.board.diagram.nodes[0]), id: 'sync-test-other-node', personId: secondParent.id, x: couple.board.diagram.nodes[0].x + 400 };
    couple.board.diagram.people.push(secondParent);
    couple.board.diagram.nodes.push(secondNode);
    const coupleFamily = couple.board.diagram.families[0];
    coupleFamily.partnerIds.push(secondParent.id);
    couple.board.diagram.connections.push(
        { id: 'sync-test-couple-line', kind: 'family-partner', familyId: coupleFamily.id, source: { nodeId: couple.board.diagram.nodes[0].id, port: 'right' },
            target: { nodeId: secondNode.id, port: 'left' }, visible: true, style: {}, route: { mode: 'auto', waypoints: [] } },
        { id: 'sync-test-couple-child-line', kind: 'family-child', familyId: coupleFamily.id, source: { familyId: coupleFamily.id, port: 'bottom' },
            target: { nodeId: couple.board.diagram.nodes[1].id, port: 'top' }, visible: true, style: {}, route: { mode: 'auto', waypoints: [] } });
    sampleData.families.push(geneoReviewNewFamily('sync-test-other-family', 'whiskerfield', [otherParent.id]));
    sampleData.families.at(-1).childIds = [coupleChild.id];
    invalidateProjectReadModel('whiskerfield', ['people', 'families']);
    draft = geneoTreeImportDraft = geneoReviewDraft(couple.board, couple.child.id);
    draft.relationChoices.set(coupleFamily.id + ':partner', 'tree');
    let waiting = geneoTreeImportPreview(draft);
    assert.ok(waiting.errors.some(error => error.relationId === coupleFamily.id + ':partner'), 'the partner line would take a Family Tree child line along');
    sampleData.families.pop();
    invalidateProjectReadModel('whiskerfield', ['families']);
    draft = geneoTreeImportDraft = geneoReviewDraft(couple.board, couple.child.id);
    draft.relationChoices.set(coupleFamily.id + ':partner', 'tree');
    waiting = geneoTreeImportPreview(draft);
    assert.equal(waiting.error, '');
    const lines = waiting.patches.filter(patch => patch.key === 'board.connections').map(patch => patch.after);
    assert.equal(serialize(lines.map(line => line.kind)), serialize(['visual', 'visual']), 'the partner line takes its child line along');
    assert.deepEqual(JSON.parse(serialize(lines.find(line => line.id === 'sync-test-couple-child-line').source)), { connectionId: 'sync-test-couple-line' });
    assert.equal(waiting.patches.find(patch => patch.key === 'board.families').after, null);
    closeModal();
}

`, context);
// Board copies of sample Tree people follow the Tree person's localized name
// until their stored name diverges; stored data and matching stay canonical.
vm.runInContext(`
const linkedBoard = sampleData.boards.find(board => board.projectId === 'whiskerfield');
const rupertCopy = createGeneographLinkedBoardPerson(getPerson('wf-rupert'), 'whiskerfield');
state.language = 'ru';
const ruName = geneoPersonDisplayName(rupertCopy, linkedBoard);
assert.equal(ruName, personDisplayName('wf-rupert'));
assert.notEqual(ruName, 'Rupert Purrington');
assert.equal(rupertCopy.names.first, 'Rupert');
assert.equal(geneoPersonCanonicalName(rupertCopy), 'Rupert Purrington');
const editedCopy = { ...rupertCopy, names: { ...rupertCopy.names, first: 'Rupi' } };
assert.equal(geneoPersonDisplayNames(editedCopy, linkedBoard).first, 'Rupi');
assert.equal(geneoPersonDisplayNames(editedCopy, linkedBoard).last, geneoPersonDisplayNames(rupertCopy, linkedBoard).last);
assert.equal(geneoPersonDisplayName({ ...rupertCopy, treePersonId: '' }, linkedBoard), 'Rupert Purrington');
state.language = 'en';
assert.equal(geneoPersonDisplayName(rupertCopy, linkedBoard), 'Rupert Purrington');

// Copying detaches the person, so the copy keeps the shown names and Tree portrait (#934).
state.selectedGeneoBoardId = linkedBoard.id;
const barnabyCopy = createGeneographLinkedBoardPerson(getPerson('wf-barnaby'), 'whiskerfield');
const barnabyTree = getPerson('wf-barnaby');
assert.ok(barnabyTree.primaryPhotoId, 'The sample Tree person has a portrait');
const barnabyBefore = serialize(barnabyCopy);
state.language = 'ru';
const ruBarnaby = geneoPersonDisplayName(barnabyCopy, linkedBoard);
assert.notEqual(ruBarnaby, 'Barnaby Whiskerfield');
const ruPaste = geneoDetachedPersonCopy(barnabyCopy);
assert.equal(geneoPersonDisplayName({ ...ruPaste, treePersonId: null }, linkedBoard), ruBarnaby);
assert.equal(ruPaste.photoId, barnabyTree.primaryPhotoId);
assert.equal(serialize(ruPaste.photoCrop), serialize(barnabyTree.primaryPhotoCrop || null));
assert.equal(geneoDetachedPersonCopy(editedCopy).names.first, 'Rupi', 'Own edits are kept');
state.language = 'en';
assert.equal(geneoPersonDisplayName({ ...geneoDetachedPersonCopy(barnabyCopy), treePersonId: null }, linkedBoard), 'Barnaby Whiskerfield');
assert.equal(serialize(barnabyCopy), barnabyBefore, 'The original is unchanged');
// Sync review rows show each unchanged sample segment translated on both sides,
// while comparison and transfer keep the stored values (#937).
state.language = 'ru';
const ruBarnabyNames = geneoPersonDisplayNames(barnabyCopy, linkedBoard);
const barnabyEdited = { ...structuredClone(barnabyTree), names: { ...barnabyTree.names, first: 'Барни', last: 'Smith' } };
const reviewRows = Object.fromEntries(geneoTreeImportFields(barnabyCopy, barnabyEdited).map(([key, , board, tree]) => [key, [board, tree]]));
assert.deepEqual(Object.keys(reviewRows), ['names.first', 'names.last'], 'Only stored differences are listed');
assert.deepEqual(reviewRows['names.first'], [ruBarnabyNames.first, 'Барни']);
assert.deepEqual(reviewRows['names.last'], [ruBarnabyNames.last, 'Smith']);
assert.notEqual(ruBarnabyNames.last, 'Whiskerfield');
barnabyTree.names.first = 'Барни';
assert.equal(geneoReviewFactText(barnabyTree, 'names.last'), ruBarnabyNames.last,
    'An unchanged Tree segment stays translated after another segment is edited');
assert.equal(geneoReviewFactText(barnabyTree, 'names.first'), 'Барни');
barnabyTree.names.first = 'Barnaby';
assert.equal(geneoReviewFact(barnabyCopy, 'names.last'), 'Whiskerfield', 'The value to transfer stays stored');
assert.equal(serialize(barnabyCopy), barnabyBefore, 'Viewing the review does not store translations');
state.language = 'en';
assert.equal(geneoTreeImportFields(barnabyCopy, barnabyEdited).find(([key]) => key === 'names.last')[2], 'Whiskerfield');

const ownPhoto = { ...barnabyCopy, photoId: 'missing-photo', photoAssetId: 'board-asset' };
assert.equal(geneoDetachedPersonCopy(ownPhoto).photoAssetId, 'board-asset', 'A board portrait stays as it was');

// A parent-child line records a type for each parent. The biological check reads the same
// per-parent types, and Sync reviews the change without touching Family Tree.
const couple = fixture(false, 'parentage');
state.selectedGeneoBoardId = couple.board.id;
const secondParent = { ...structuredClone(couple.parent), id: 'parentage-second', treePersonId: null, gender: 'female' };
couple.parent.gender = 'male';
couple.board.diagram.people.push(secondParent);
const coupleFamily = couple.board.diagram.families[0];
const coupleChild = coupleFamily.children[0];
delete coupleChild.parentChildTypes;
coupleChild.parentageType = 'biological';
assert.equal(setGeneographParentageType(coupleFamily, couple.child.id, couple.parent.id, 'Adoptive'), true);
assert.equal(serialize(coupleChild), serialize({ personId: couple.child.id, parentageType: 'adoptive' }));
assert.equal(setGeneographParentageType(coupleFamily, couple.child.id, couple.parent.id, 'Biological'), true);
coupleFamily.partnerIds.push(secondParent.id);
coupleFamily.children.push({ personId: 'parentage-sibling', parentageType: 'biological' });
const familiesBefore = serialize(sampleData.families);
assert.ok(geneoBiologicalParentText(couple.child.id, 'female'));
assert.equal(setGeneographParentageType(coupleFamily, couple.child.id, secondParent.id, 'Unknown parentage'), true);
assert.equal(setGeneographParentageType(coupleFamily, couple.child.id, secondParent.id, 'Unknown parentage'), false);
assert.equal(serialize(coupleChild.parentChildTypes), serialize({ [couple.parent.id]: 'biological', [secondParent.id]: 'unknown' }));
assert.equal(serialize(coupleFamily.children[1]), serialize({ personId: 'parentage-sibling', parentageType: 'biological' }));
assert.equal(serialize(geneoBiologicalParentIds(couple.child.id)), serialize([couple.parent.id]));
assert.equal(geneoBiologicalParentText(couple.child.id, 'female'), '');
assert.ok(geneoBiologicalParentText(couple.child.id, 'male'));
assert.equal(geneoBiologicalParentText(couple.child.id, 'male', couple.parent.id), '');
assert.equal(geneoReviewParentType(coupleFamily, coupleChild, secondParent.id), 'Unknown parentage');
assert.equal(geneoReviewParentType(coupleFamily, coupleChild, couple.parent.id), 'Biological');
assert.equal(serialize(sampleData.families), familiesBefore);

// The person dialog writes nothing on an unchanged save, even when the date
// field round-trips its text in another language, and keeps unedited vital fields.
const formPerson = structuredClone(linkedBoard.diagram.people.find(person => person.birth?.state === 'known'));
formPerson.birth.address = 'Archive street 1';
formPerson.birth.originalText = '05.05.1954';
const formValues = person => ({ names: normalizeGeneographPersonNames(person), gender: person.gender || 'unknown',
    livingStatus: person.livingStatus, birth: normalizeGeneographPersonVital({ ...person.birth, originalText: '05 мая 1954' }, 'whiskerfield'),
    death: normalizeGeneographPersonVital(person.death, 'whiskerfield') });
const formBefore = JSON.stringify(formPerson);
assert.deepEqual(Array.from(geneoPersonFormChangedFacts(formPerson, formValues(formPerson))), []);
const renamed = formValues(formPerson);
renamed.names.middle = 'Test';
assert.deepEqual(Array.from(geneoPersonFormChangedFacts(formPerson, renamed)), ['names.middle']);
assert.equal(geneoApplyPersonFormValues(formPerson, renamed), true);
assert.equal(formPerson.names.middle, 'Test');
assert.equal(formPerson.birth.originalText, '05.05.1954');
assert.equal(formPerson.birth.address, 'Archive street 1');
assert.notEqual(JSON.stringify(formPerson), formBefore);
const redated = formValues(formPerson);
redated.birth = normalizeGeneographPersonVital({ ...redated.birth, first: { ...redated.birth.first, year: redated.birth.first.year + 1 } }, 'whiskerfield');
assert.deepEqual(Array.from(geneoPersonFormChangedFacts(formPerson, redated)), ['birth.date']);
geneoApplyPersonFormValues(formPerson, redated);
assert.equal(formPerson.birth.address, 'Archive street 1');
`, context);
// One Sync dialog (#908): a person, a place card and a note sticky in one
// bulk choice, one Apply and one Undo step; a record changed since the review
// read it is refused until the review is refreshed.
vm.runInContext(`
for (const name of ['markBuiltInSampleFieldAuthored', 'clearPlaceReviewDismissals'])
    if (typeof globalThis[name] !== 'function') globalThis[name] = () => {};
if (typeof PLACE_REVIEW_COORDINATE_ISSUE_TYPES === 'undefined') globalThis.PLACE_REVIEW_COORDINATE_ISSUE_TYPES = [];
// The Notes owners live outside this file set.
if (typeof getNote !== 'function') globalThis.getNote = (id, { projectId } = {}) => sampleData.notes.find(note => note.id === id && note.projectId === projectId) || null;
if (typeof noteDisplayTitle !== 'function') globalThis.noteDisplayTitle = note => note.title || '';
{
    const { board, parent, canonical } = fixture(false, 'records');
    state.selectedGeneoBoardId = board.id;
    const projectPlace = { id: 'sync-place', projectId: 'whiskerfield', name: 'Project Town', alternativeNames: [], coordinates: null };
    const projectNote = { id: 'sync-note', projectId: 'whiskerfield', title: 'Project title', body: 'Same', bodyDelta: null, bodyFormat: '', checklist: [] };
    sampleData.places.push(projectPlace);
    sampleData.notes.push(projectNote);
    board.diagram.nodes.push(
        { id: 'n-place', type: 'place', x: 0, y: 0, width: 180, height: 60, placeRef: { scope: 'project', id: 'sync-place', name: 'Canvas Town', alternativeNames: [], coordinates: null, approximateRadiusMeters: null } },
        { id: 'n-note', type: 'sticky', x: 0, y: 0, width: 200, height: 200, noteRef: { scope: 'project', id: 'sync-note' }, name: 'Canvas title', text: 'Same', textFormat: '', textDelta: null });
    parent.names.first = 'CanvasFirst';
    invalidateProjectReadModel('whiskerfield', ['people', 'places', 'notes']);
    const open = () =>
    {
        const draft = geneoTreeImportDraft = geneoReviewDraft(board, parent.id);
        geneoSyncReadRecords(draft, board);
        return draft;
    };
    let draft = open();
    assert.deepEqual([...draft.recordIds], ['n-place', 'n-note']);

    // Keep canvas for three ticked objects fills only their unpicked fields.
    draft.recordFields.set('n-note', new Map([['title', 'tree']]));
    for (const key of ['person:' + parent.id, 'record:n-place', 'record:n-note']) draft.ticked.add(key);
    draft.bulkSide = 'board';
    geneoReviewApplyBulk(draft);
    assert.equal(draft.fields.get(parent.id).get('names.first'), 'board');
    assert.equal(draft.recordFields.get('n-place').get('name'), 'board');
    assert.equal(draft.recordFields.get('n-note').get('title'), 'tree', 'A field chosen one by one keeps its choice');
    draft.bulkSide = 'tree';
    geneoReviewApplyBulk(draft);
    assert.equal(draft.fields.get(parent.id).get('names.first'), 'tree', 'Another side replaces only what the bulk choice filled');
    draft.bulkSide = 'board';
    geneoReviewApplyBulk(draft);

    geneoEnsureHistory();
    const before = snapshot();
    const undoBefore = geneoHistoryRuntime.undo.length;
    const plan = geneoTreeImportPreview(draft);
    assert.equal(plan.error, '');
    assert.equal(snapshot(), before, 'Preview changed live data');
    assert.ok(plan.patches.some(patch => patch.key === 'places') && plan.patches.some(patch => patch.key === 'board.nodes' && patch.id === 'n-note'));
    assert.equal(geneoTreeImportCommit(), true, 'Apply');
    assert.equal(getPlace('sync-place').name, 'Canvas Town');
    assert.equal(board.diagram.nodes.find(node => node.id === 'n-note').name, 'Project title');
    assert.equal(getPerson(canonical.id).names.first, 'CanvasFirst');
    assert.equal(geneoHistoryRuntime.undo.length, undoBefore + 1, 'One Apply is one Undo step');
    const entry = JSON.parse(geneoHistoryRuntime.undo.at(-1));
    assert.equal(geneoReviewRestoreHistory(entry), true, 'Undo');
    assert.equal(getPlace('sync-place').name, 'Project Town');
    assert.equal(board.diagram.nodes.find(node => node.id === 'n-note').name, 'Canvas title');
    assert.equal(getPerson(canonical.id).names.first, canonical.names.first);

    // A place changed after the review read it is refused until a refresh.
    draft = open();
    draft.recordFields.set('n-place', new Map([['name', 'board']]));
    sampleData.places.find(item => item.id === 'sync-place').name = 'Changed in Places';
    const stale = geneoTreeImportPreview(draft);
    assert.ok(stale.errors.some(error => error.recordId === 'n-place'));
    assert.equal(geneoTreeImportCommit(), false);
    assert.equal(getPlace('sync-place').name, 'Changed in Places');
    geneoSyncReadRecords(draft, board);
    assert.equal(geneoTreeImportPreview(draft).error, '');
    assert.equal(draft.recordFields.get('n-place').get('name'), 'board', 'A refresh keeps choices for fields that still differ');

    // A note saved from Sync changes the notes revision; later project reads still count as unchanged (#993).
    draft = open();
    draft.fields.set(parent.id, new Map([['names.first', 'board']]));
    sampleData.notes.push({ id: 'sync-note-2', projectId: 'whiskerfield', title: 'Saved from Sync', body: '', bodyDelta: null, bodyFormat: '', checklist: [] });
    invalidateProjectReadModel('whiskerfield', ['notes']);
    geneoReviewRebaseline(draft, ['notes', 'board.nodes'], board);
    geneoSyncReadRecords(draft, board);
    assert.equal(geneoTreeImportPreview(draft).error, '', 'Save as note does not ask for a refresh');
}
`, context);
// Editor toolbar mode buttons are icons named by their tooltip and accessible name (#967).
const editorCoreSource = geneographFiles.source('editor-core');
const toolContext = vm.createContext({ state: { geneoTool: 'select' }, escapeHtml: String });
vm.runInContext(editorCoreSource.slice(editorCoreSource.indexOf('function renderGeneoModeTool('),
    editorCoreSource.indexOf('function activateGeneographConnectionTool(')), toolContext);
const modeTool = toolContext.renderGeneoModeTool('select', '<svg></svg>', 'Select');
assert.match(modeTool, /aria-label="Select" title="Select">/);
assert.doesNotMatch(modeTool, /<span/);
console.log('Sync automatic and explicit transfers, both field directions, preview and navigation parity, Cancel, stale rejection, rollback, exactly-once Apply and one Sync for people, places and notes passed.');
