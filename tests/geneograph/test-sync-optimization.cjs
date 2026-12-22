'use strict';

const relationshipFiles = require('../people/relationship-files.cjs');
const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

function makeContext(extra = {})
{
    return installI18n(vm.createContext({
        window: { GENEO_SEED_BOARD_ASSETS: [], addEventListener() {} },
        t: text => text,
        // Canonical place reads; the owner lives in place-record-helpers, outside this file set.
        placeLocalizedDisplayText: place => place?.name || '',
        state: { language: 'en', geneoBoardViewports: {} },
        document: { documentElement: { lang: 'en' } },
        geneoThemeColor: dark => dark,
        getComputedStyle: () => ({ getPropertyValue: () => '#18211F' }),
        assert,
        atob,
        structuredClone,
        console,
        ...extra
    }));
}

const files = [
    'seed/sample-data', 'seed/whiskerfield-genealogy', 'seed/seed-genealogy', 'shared/genealogy-dates', 'modules/places/place-record-helpers',
    'shared/person-name-helpers', 'shared/scene-presentation', 'shared/person-identity', 'shared/media-and-album-model', 'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
    'modules/people/person-form-fields', 'modules/people/person-editor', 'shared/date-and-place-fields',
    'modules/archive/archive-sources', 'seed/whiskerfield-research',
    'shared/file-formats', 'modules/albums/photo-layout-and-crop', 'modules/albums/person-photo',
    'modules/geneograph/geneograph-runtime', 'modules/geneograph/geneograph-model',
    ...geneographFiles.files('editor-core'), 'modules/geneograph/geneograph-theme-board', 'modules/geneograph/geneograph-sidebar',
    'modules/geneograph/geneograph-board-files', ...geneographFiles.files('pickers'), 'modules/geneograph/geneograph-shadow', 'modules/geneograph/geneograph-link-indicator',
    'assets/boards/whiskerfield-names-on-the-back', 'assets/boards/whiskerfield-family-research', 'seed/seed-boards', 'core/validation', 'core/project-board-validation',
    ...relationshipFiles.files('relationship-editor'), 'modules/people/controls',
    'core/project-read-model', 'shared/project-read-providers', 'shared/compare-cards',
    'modules/geneograph/geneograph-tree-review-model', 'modules/geneograph/geneograph-tree-review-relatives',
    'modules/geneograph/geneograph-sync-records', 'modules/geneograph/geneograph-tree-import', 'modules/geneograph/geneograph-relationships'
];

const sourceDirectory = path.join(__dirname, '../../src');
const indexHtml = fs.readFileSync(path.join(sourceDirectory, 'index.html'), 'utf8');
const orderedScripts = Array.from(indexHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/g), match => match[1]);
const scriptOrder = new Map(orderedScripts.map((name, index) => [name, index]));
for (const file of files) assert.ok(scriptOrder.has(file + '.js'), file + ' must be part of the app startup');
files.sort((left, right) => scriptOrder.get(left + '.js') - scriptOrder.get(right + '.js'));

const treePaletteSource = fs.readFileSync(path.join(sourceDirectory, 'core/state-tree-core.js'), 'utf8');
const treeToneSource = fs.readFileSync(path.join(sourceDirectory, 'modules/family-tree/tree-branches.js'), 'utf8');
const paletteBootstrap = treePaletteSource.slice(treePaletteSource.indexOf('const TREE_PALETTE_DEFAULTS'), treePaletteSource.indexOf('function normalizeTreePalette'))
    + treeToneSource.slice(treeToneSource.indexOf('function treePaletteLinearRgb'), treeToneSource.indexOf('function applyTreePalette'));

function loadSyncContext(extra = {})
{
    const context = makeContext(extra);
    vm.runInContext(paletteBootstrap, context);
    for (const file of files)
    {
        const filename = path.join(sourceDirectory, file + '.js');
        vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
    }
    vm.runInContext(fs.readFileSync(path.join(sourceDirectory, 'core/bootstrap.js'), 'utf8')
        .split('function prototypeSessionBeforeUnload')[0], context);
    vm.runInContext(`
let nextTestId = 0;
const createRuntimeId = prefix => prefix + '-sync-opt-' + ++nextTestId;
let activeProjectId = 'whiskerfield';
const currentProjectId = () => activeProjectId;
const validProjectById = id => sampleData.projects.find(project => project.id === id);
const updatePrototypeSessionUnloadGuard = () => {};
const invalidateGeneographBoardPreview = () => {};
const showToast = () => {};
const renderGeneographEditorPreserveScroll = () => {};
const closeModal = () => { geneoTreeImportDraft = null; };
setProjectReadModelActive('whiskerfield');
`, context);
    return context;
}

// 1. Parity, isolation, baseline immutability, lazy sibling IDs and Apply/Undo
{
    const context = loadSyncContext();
    vm.runInContext(`
geneoTreeImportRender = () => {};
const serialize = value => JSON.stringify(value);
const canonicalSort = events => [...events].sort((a, b) => a.id.localeCompare(b.id));

// Add duplicate-name candidates in project p1 to test shortlist ordering parity
const template = structuredClone(getPeople('whiskerfield')[0]);
template.attributes = [];
const extraPeople = [
    { ...structuredClone(template), id: 'shortlist-1', projectId: 'whiskerfield', names: { ...template.names, first: 'Oliver', last: 'Zeta' }, birth: { date: '1920-01-01', placeId: null, placeText: '', address: '' } },
    { ...structuredClone(template), id: 'shortlist-2', projectId: 'whiskerfield', names: { ...template.names, first: 'Oliver', last: 'Alpha' }, birth: { date: '1920-01-01', placeId: null, placeText: '', address: '' } },
    { ...structuredClone(template), id: 'shortlist-3', projectId: 'whiskerfield', names: { ...template.names, first: 'Oliver', last: 'Alpha' }, birth: { date: '1920-01-01', placeId: null, placeText: '', address: '' } },
    { ...structuredClone(template), id: 'foreign-person', projectId: 'p2-foreign', names: { ...template.names, first: 'Foreign', last: 'Record' } }
];
for (const p of extraPeople) sampleData.people.push(p);
sampleData.projects.push({ id: 'p2-foreign', name: 'Foreign Project', defaultReferencePersonId: 'foreign-person' });
sampleData.families.push({ id: 'foreign-family', projectId: 'p2-foreign', partnerAId: 'foreign-person', partnerBId: null, childIds: [], relationshipType: 'Partner', relationshipStatus: 'active', events: [] });
sampleData.events.push({ id: 'event-foreign-1', projectId: 'p2-foreign', type: 'birth', personIds: ['foreign-person'], relatedPersonIds: [] });
sampleData.archiveFiles.push({ id: 'arch-foreign-1', projectId: 'p2-foreign', linkedEventIds: ['event-foreign-1'] });
sampleData.notes.push({ id: 'note-foreign-1', projectId: 'p2-foreign', linkedEventIds: ['event-foreign-1'] });
sampleData.sourceLinks.push({ id: 'src-foreign-1', projectId: 'p2-foreign', targetType: 'event', targetId: 'event-foreign-1' });
invalidateProjectReadModel('whiskerfield', ['people']);
invalidateProjectReadModel('p2-foreign', ['people', 'families']);

const readP1 = acquireProjectReadModel('whiskerfield');
const nameIndex = geneoReviewMatchNames(readP1);
assert.ok(nameIndex.order instanceof Map);
assert.equal(nameIndex.order.get(extraPeople[0]) < nameIndex.order.get(extraPeople[1]), true);
assert.equal(nameIndex.order.get(extraPeople[1]) < nameIndex.order.get(extraPeople[2]), true);
const matchResult = geneoTreeImportMatches({ id: 'bp-short', names: { first: 'Oliver', last: 'Alpha' }, birth: { date: '1920-01-01' } }, 'whiskerfield', null, { evaluateEligibility: true });
const oliverAlphas = matchResult.filter(m => m.person.names.first === 'Oliver' && m.person.names.last === 'Alpha').map(m => m.person.id);
assert.deepEqual(oliverAlphas, ['shortlist-2', 'shortlist-3']);

// Build a 15-child family in p1 and verify lazy sibling IDs + relation parity
const baseBoard = structuredClone(sampleData.boards.find(board => board.projectId === 'whiskerfield' && board.diagram.people.length >= 2));
const parentA = { ...structuredClone(template), id: 'hd-parent-a', projectId: 'whiskerfield', gender: 'male', names: { first: 'Henry', last: 'Degree' } };
const parentB = { ...structuredClone(template), id: 'hd-parent-b', projectId: 'whiskerfield', gender: 'female', names: { first: 'Clara', last: 'Degree' } };
sampleData.people.push(parentA, parentB);
const childrenIds = [];
for (let i = 0; i < 15; i++)
{
    const child = { ...structuredClone(template), id: 'hd-child-' + i, projectId: 'whiskerfield', gender: i % 2 ? 'female' : 'male',
        names: { first: 'Kid' + i, last: 'Degree' }, birth: { date: '1940-01-0' + ((i % 9) + 1), placeId: null, placeText: '', address: '' } };
    sampleData.people.push(child);
    childrenIds.push(child.id);
}
const highDegreeFamily = {
    id: 'hd-family-1',
    projectId: 'whiskerfield',
    partnerAId: parentA.id,
    partnerBId: parentB.id,
    childIds: childrenIds,
    parentChildTypes: Object.fromEntries(childrenIds.flatMap(cid => [[parentA.id + '|' + cid, 'Biological'], [parentB.id + '|' + cid, 'Biological']])),
    relationshipType: 'Married',
    relationshipStatus: 'active',
    events: [{ id: 'marr-1', gedcomTag: 'MARR', eventType: 'Marriage', date: '1938-05-01', placeId: null, placeText: 'Meadow', address: '' }]
};
sampleData.families.push(highDegreeFamily);
// Add p1 archiveFile/note/sourceLink touching one birth event to verify scoped event pruning
const targetBirthEventId = 'event-' + childrenIds[0] + '-birth';
sampleData.archiveFiles.push({ id: 'arch-p1-1', projectId: 'whiskerfield', linkedEventIds: [targetBirthEventId] });
sampleData.notes.push({ id: 'note-p1-1', projectId: 'whiskerfield', linkedEventIds: [targetBirthEventId] });
sampleData.sourceLinks.push({ id: 'src-p1-1', projectId: 'whiskerfield', targetType: 'event', targetId: targetBirthEventId });
sampleData.events = buildSampleEvents();
invalidateProjectReadModel('whiskerfield', ['people', 'families', 'events', 'archive', 'notes', 'sources']);

const hdBoard = structuredClone(baseBoard);
hdBoard.id = 'hd-board';
const [bp0, bp1] = hdBoard.diagram.people.slice(0, 2);
bp0.treePersonId = childrenIds[0];
bp0.names = { first: 'Kid0', last: 'Degree' };
bp0.birth = { date: '1940-01-01', placeId: null, placeText: '', address: '' };
bp1.treePersonId = parentA.id;
bp1.names = { first: 'Henry', last: 'Degree' };
const n0 = hdBoard.diagram.nodes.find(n => n.personId === bp0.id);
const n1 = hdBoard.diagram.nodes.find(n => n.personId === bp1.id);
const boardFam = {
    id: 'hd-board-fam',
    partnerIds: [bp1.id],
    children: [{ personId: bp0.id, parentageType: 'Biological', parentChildTypes: { [bp1.id]: 'Biological' } }],
    relationshipType: 'Married',
    relationshipStatus: 'active',
    events: []
};
Object.assign(hdBoard.diagram, { people: [bp0, bp1], nodes: [n0, n1], families: [boardFam], connections: [] });
sampleData.boards.push(hdBoard);
state.geneoBoardId = hdBoard.id;

const foreignSnapshot = serialize([
    sampleData.people.find(p => p.id === 'foreign-person'),
    sampleData.families.find(f => f.id === 'foreign-family'),
    sampleData.events.find(e => e.id === 'event-foreign-1'),
    sampleData.archiveFiles.find(a => a.id === 'arch-foreign-1'),
    sampleData.notes.find(n => n.id === 'note-foreign-1'),
    sampleData.sourceLinks.find(s => s.id === 'src-foreign-1')
]);

const draft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp0.id);

// Opening copies only the records the review reads, never those of another project
assert.ok([...draft.baseline.records.keys()].filter(key => !key.startsWith('board.')).length < getPeople('whiskerfield').length);
for (const [key, id] of [['people', 'foreign-person'], ['families', 'foreign-family'], ['events', 'event-foreign-1'],
    ['archiveFiles', 'arch-foreign-1'], ['notes', 'note-foreign-1'], ['sourceLinks', 'src-foreign-1']])
    assert.equal(geneoReviewBaselineRecord(draft, key, id), null);

// Verify lazy sibling IDs: geneoReviewAllRelations inside geneoReviewDraft must NOT pre-allocate C*(C-1) sibling keys
const preSiblingKeys = [...draft.treeConnectionIds.keys()].filter(key => key.startsWith('tree:' + highDegreeFamily.id + ':sibling:'));
assert.equal(preSiblingKeys.length, 0);

// Parity check for geneoReviewAllRelations ordering & contents on hdBoard
const rels = geneoReviewAllRelations(draft);
const siblingRels = rels.filter(r => r.origin === 'tree' && r.type === 'sibling' && r.treeFamilyId === highDegreeFamily.id);
assert.equal(siblingRels.length, 14);
const partnerRel = rels.find(r => r.origin === 'tree' && r.type === 'partner' && r.treeFamilyId === highDegreeFamily.id);
assert.ok(partnerRel);
const childRels = rels.filter(r => r.origin === 'tree' && r.type === 'child' && r.treeFamilyId === highDegreeFamily.id);
assert.equal(childRels.length, 15);

// Stage one sibling transfer and verify lazy allocation is deterministic across repeated previews
const targetSibRel = siblingRels[0];
draft.relationChoices.set(targetSibRel.id, 'tree');
const preview1 = geneoTreeImportPreview(draft);
assert.equal(preview1.error, '');
const allocConn = [...draft.treeConnectionIds.keys()].filter(key => key.startsWith('tree:' + highDegreeFamily.id + ':sibling:'));
assert.equal(allocConn.length, 1);
const connId1 = draft.treeConnectionIds.get(allocConn[0]);
const famId1 = draft.treeSubsetFamilyIds.get(allocConn[0]);
assert.ok(connId1 && famId1);
const preview2 = geneoTreeImportPreview(draft);
assert.equal(draft.treeConnectionIds.get(allocConn[0]), connId1);
assert.equal(draft.treeSubsetFamilyIds.get(allocConn[0]), famId1);
assert.equal(serialize(preview2.patches), serialize(preview1.patches));

// Also verify fact edit scoped buildSampleEvents parity against full buildSampleEvents
bp0.birth.date = '1941-02-03';
const factDraft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp0.id);
factDraft.fields.set(bp0.id, new Map([['birth.date', 'board']]));
const factPlan = geneoTreeImportPreview(factDraft);
assert.equal(factPlan.error, '');
const appliedPeople = structuredClone(sampleData.people);
const appliedFamilies = structuredClone(sampleData.families);
for (const patch of factPlan.patches)
{
    if (patch.key === 'people') appliedPeople[appliedPeople.findIndex(p => p.id === patch.id)] = structuredClone(patch.after);
    if (patch.key === 'families') appliedFamilies[appliedFamilies.findIndex(f => f.id === patch.id)] = structuredClone(patch.after);
}
const expectedEvents = canonicalSort(buildSampleEvents({ people: appliedPeople, families: appliedFamilies, places: sampleData.places }).filter(e => e.projectId === 'whiskerfield'));
const projectedEventsMap = new Map(sampleData.events.filter(e => e.projectId === 'whiskerfield').map(e => [e.id, e]));
for (const patch of factPlan.patches)
{
    if (patch.key !== 'events') continue;
    if (patch.after) projectedEventsMap.set(patch.id, patch.after);
    else projectedEventsMap.delete(patch.id);
}
const actualFactEvents = canonicalSort([...projectedEventsMap.values()]);
assert.equal(actualFactEvents.length, expectedEvents.length);
for (let i = 0; i < expectedEvents.length; i++)
    assert.equal(serialize(actualFactEvents[i]), serialize(expectedEvents[i]));

// Verify relationship field edit scoped buildSampleEvents parity against full buildSampleEvents
draft.fields.delete(bp0.id);
const p2Rel = {
    id: 'board-partner-rel',
    type: 'partner',
    ids: [bp1.id, 'bp-partner-b'],
    familyId: 'hd-partner-board-fam',
    origin: 'board'
};
const bpPartnerB = { ...structuredClone(bp0), id: 'bp-partner-b', treePersonId: parentB.id, names: { first: 'Clara', last: 'Degree' } };
const nodePartnerB = { ...structuredClone(n0), id: 'node-partner-b', personId: bpPartnerB.id, x: 500, y: 0 };
hdBoard.diagram.people.push(bpPartnerB);
hdBoard.diagram.nodes.push(nodePartnerB);
hdBoard.diagram.families.push({ id: p2Rel.familyId, partnerIds: [bp1.id, bpPartnerB.id], children: [], relationshipType: 'Married', relationshipStatus: 'active',
    events: [{ id: 'bm-1', gedcomTag: 'MARR', eventType: 'Marriage', date: '1939-07-04', placeId: null, placeText: 'Hilltown', address: '' }] });
const fieldDraft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp1.id);
const partnerBoardRel = fieldDraft.relations.find(r => r.familyId === p2Rel.familyId);
assert.ok(partnerBoardRel);
const relPreview = geneoTreeImportPreview(fieldDraft);
const marrDateField = (relPreview.relationshipFields.get(partnerBoardRel.id) || []).find(f => f.label === 'date');
assert.ok(marrDateField);
fieldDraft.relationshipFields.set(partnerBoardRel.id, new Map([[marrDateField.key, 'board']]));
const fieldPlan = geneoTreeImportPreview(fieldDraft);
assert.equal(fieldPlan.error, '');
const appliedPeople2 = structuredClone(sampleData.people);
const appliedFamilies2 = structuredClone(sampleData.families);
for (const patch of fieldPlan.patches)
{
    if (patch.key === 'people') appliedPeople2[appliedPeople2.findIndex(p => p.id === patch.id)] = structuredClone(patch.after);
    if (patch.key === 'families') appliedFamilies2[appliedFamilies2.findIndex(f => f.id === patch.id)] = structuredClone(patch.after);
}
const expectedFieldEvents = canonicalSort(buildSampleEvents({ people: appliedPeople2, families: appliedFamilies2, places: sampleData.places }).filter(e => e.projectId === 'whiskerfield'));
const projectedFieldEventsMap = new Map(sampleData.events.filter(e => e.projectId === 'whiskerfield').map(e => [e.id, e]));
for (const patch of fieldPlan.patches)
{
    if (patch.key !== 'events') continue;
    if (patch.after) projectedFieldEventsMap.set(patch.id, patch.after);
    else projectedFieldEventsMap.delete(patch.id);
}
const actualFieldEvents = canonicalSort([...projectedFieldEventsMap.values()]);
assert.equal(actualFieldEvents.length, expectedFieldEvents.length);
for (let i = 0; i < expectedFieldEvents.length; i++)
    assert.equal(serialize(actualFieldEvents[i]), serialize(expectedFieldEvents[i]));

// Apply & rollback parity on lazy sibling transfer + foreign isolation
const sibDraft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp0.id);
const sibToApply = geneoReviewAllRelations(sibDraft).find(r => r.origin === 'tree' && r.type === 'sibling' && r.treeFamilyId === highDegreeFamily.id);
sibDraft.relationChoices.set(sibToApply.id, 'tree');
const beforeApply = serialize([hdBoard.diagram.people, hdBoard.diagram.families, hdBoard.diagram.connections, hdBoard.diagram.nodes]);
const preApplyPlan = geneoTreeImportPreview(sibDraft);
assert.equal(preApplyPlan.error, '');
assert.equal(geneoTreeImportCommit(), true);
assert.equal(hdBoard.diagram.connections.some(c => c.kind === 'family-sibling'), true);
const rollbackJournal = [];
geneoReviewWritePatches(hdBoard, preApplyPlan.patches, 'before', rollbackJournal);
assert.equal(serialize([hdBoard.diagram.people, hdBoard.diagram.families, hdBoard.diagram.connections, hdBoard.diagram.nodes]), beforeApply);

// Verify stale-baseline check detects mutation of a late-selected same-project candidate
const staleDraft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp0.id);
const lateCandidate = sampleData.people.find(p => p.id === 'shortlist-1');
lateCandidate.names.last = 'MutatedOutsideReview';
invalidateProjectReadModel('whiskerfield', ['people']);
staleDraft.choices.set(bp0.id, lateCandidate.id);
const stalePlan = geneoTreeImportPreview(staleDraft);
assert.ok(stalePlan.error.includes('A reviewed record changed'));

// A record read before the edit keeps its first copy; unrelated edits do not count as a change
const readDraft = geneoTreeImportDraft = geneoReviewDraft(hdBoard, bp0.id);
const copied = geneoReviewBaselineRecord(readDraft, 'people', 'shortlist-1');
assert.notEqual(copied, lateCandidate);
lateCandidate.names.last = 'MutatedAgain';
invalidateProjectReadModel('whiskerfield', ['media', 'albums']);
assert.equal(geneoReviewBaselineRecord(readDraft, 'people', 'shortlist-1').names.last, 'MutatedOutsideReview');
assert.equal(geneoReviewBaselineRecord(readDraft, 'people', 'shortlist-2').id, 'shortlist-2');
invalidateProjectReadModel('whiskerfield', ['people']);
assert.equal(geneoReviewBaselineRecord(readDraft, 'people', 'shortlist-1').names.last, 'MutatedOutsideReview');
assert.equal(geneoReviewEqual(geneoReviewBaselineRecord(readDraft, 'people', 'shortlist-3'),
    sampleData.people.find(p => p.id === 'shortlist-3')), false);

assert.equal(serialize([
    sampleData.people.find(p => p.id === 'foreign-person'),
    sampleData.families.find(f => f.id === 'foreign-family'),
    sampleData.events.find(e => e.id === 'event-foreign-1'),
    sampleData.archiveFiles.find(a => a.id === 'arch-foreign-1'),
    sampleData.notes.find(n => n.id === 'note-foreign-1'),
    sampleData.sourceLinks.find(s => s.id === 'src-foreign-1')
]), foreignSnapshot);
`, context);
}

// 2. Incremental DOM rendering preservation (mock DOM proving search input identity and skipped regions)
{
    const context = loadSyncContext({
        icon: new Proxy({}, { get: () => '<span></span>' }),
        escapeHtml: value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])),
        renderPersonAvatar: () => '<span class="gr-avatar-content"></span>',
        geneoPersonAvatarModel: person => person,
        selectedCountText: count => `${count} selected`
    });
    vm.runInContext(`
class MiniClassList
{
    constructor(el) { this.el = el; }
    contains(name) { return this.el.className.split(/\\s+/).filter(Boolean).includes(name); }
    add(...names)
    {
        const set = new Set(this.el.className.split(/\\s+/).filter(Boolean));
        for (const n of names) if (n) set.add(n);
        this.el.className = [...set].join(' ');
    }
    remove(...names)
    {
        const set = new Set(this.el.className.split(/\\s+/).filter(Boolean));
        for (const n of names) set.delete(n);
        this.el.className = [...set].join(' ');
    }
    toggle(name, force)
    {
        const has = this.contains(name);
        const next = force === undefined ? !has : Boolean(force);
        if (next) this.add(name); else this.remove(name);
        return next;
    }
}

function parseAttributes(raw)
{
    const attrs = new Map();
    const re = /([a-zA-Z0-9_:-]+)(?:\\s*=\\s*"([^"]*)"|\\s*=\\s*'([^']*)'|\\s*=\\s*([^\\s"'>]+))?/g;
    let m;
    while ((m = re.exec(raw))) attrs.set(m[1], m[2] ?? m[3] ?? m[4] ?? '');
    return attrs;
}

class MiniElement
{
    constructor(tagName)
    {
        this.tagName = tagName.toUpperCase();
        this.children = [];
        this.parentElement = null;
        this.className = '';
        this.id = '';
        this.hidden = false;
        this.disabled = false;
        this.open = false;
        this.value = '';
        this.type = '';
        this.textContent = '';
        this.scrollTop = 0;
        this.selectionStart = 0;
        this._attrs = new Map();
        this._innerHtml = '';
        this.classList = new MiniClassList(this);
        const target = this;
        this.dataset = new Proxy({}, {
            get(_, prop)
            {
                const kebab = String(prop).replace(/[A-Z]/g, ch => '-' + ch.toLowerCase());
                return target._attrs.get('data-' + kebab);
            },
            set(_, prop, val)
            {
                const kebab = String(prop).replace(/[A-Z]/g, ch => '-' + ch.toLowerCase());
                target._attrs.set('data-' + kebab, String(val));
                return true;
            }
        });
    }
    get firstElementChild() { return this.children[0] || null; }
    get attributes()
    {
        return [...this._attrs.entries()].map(([name, value]) => ({ name, value }));
    }
    setAttribute(name, val)
    {
        const s = String(val);
        this._attrs.set(name, s);
        if (name === 'class') this.className = s;
        else if (name === 'id') this.id = s;
        else if (name === 'value') this.value = s;
        else if (name === 'type') this.type = s;
    }
    getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
    hasAttribute(name) { return this._attrs.has(name); }
    removeAttribute(name) { this._attrs.delete(name); }
    append(...nodes)
    {
        for (const node of nodes)
        {
            if (typeof node === 'string') continue;
            node.remove();
            node.parentElement = this;
            this.children.push(node);
        }
    }
    before(...nodes)
    {
        if (!this.parentElement) return;
        const idx = this.parentElement.children.indexOf(this);
        if (idx < 0) return;
        for (const node of nodes)
        {
            node.remove();
            node.parentElement = this.parentElement;
        }
        this.parentElement.children.splice(idx, 0, ...nodes);
    }
    replaceWith(node)
    {
        if (!this.parentElement) return;
        const idx = this.parentElement.children.indexOf(this);
        if (idx < 0) return;
        node.remove();
        node.parentElement = this.parentElement;
        this.parentElement = null;
        this.children.length = this.children.length;
        this.parentElement?.children;
        node.parentElement.children.splice(idx, 1, node);
    }
    remove()
    {
        if (!this.parentElement) return;
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
        this.parentElement = null;
    }
    contains(el)
    {
        let cur = el;
        while (cur) { if (cur === this) return true; cur = cur.parentElement; }
        return false;
    }
    focus() { document.activeElement = this; }
    setSelectionRange(start) { this.selectionStart = start; }
    set innerHTML(html)
    {
        this._innerHtml = String(html);
        this.children = [];
        const voidTags = new Set(['INPUT', 'IMG', 'BR', 'HR', 'META', 'LINK']);
        const stack = [this];
        const tagRe = /<(\\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
        let m;
        while ((m = tagRe.exec(this._innerHtml)))
        {
            const closing = Boolean(m[1]);
            const tag = m[2].toUpperCase();
            if (closing)
            {
                if (stack.length > 1) stack.pop();
                continue;
            }
            const el = new MiniElement(tag);
            const attrs = parseAttributes(m[3]);
            for (const [k, v] of attrs) el.setAttribute(k, v);
            stack[stack.length - 1].append(el);
            if (!voidTags.has(tag) && !m[3].trim().endsWith('/')) stack.push(el);
        }
    }
    get innerHTML() { return this._innerHtml; }
    _matches(part)
    {
        let rest = part.trim();
        const attrMatch = rest.match(/\\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\\]/g);
        if (attrMatch)
        {
            for (const raw of attrMatch)
            {
                rest = rest.replace(raw, '');
                const inner = raw.slice(1, -1).split('=');
                const key = inner[0];
                if (!this.hasAttribute(key)) return false;
                if (inner.length > 1 && this.getAttribute(key) !== inner[1].replace(/^"|"$/g, '')) return false;
            }
        }
        const clsMatches = rest.match(/\\.[a-zA-Z0-9_-]+/g) || [];
        for (const cls of clsMatches)
        {
            rest = rest.replace(cls, '');
            if (!this.classList.contains(cls.slice(1))) return false;
        }
        if (rest && this.tagName !== rest.toUpperCase()) return false;
        return true;
    }
    querySelectorAll(selector)
    {
        const parts = selector.split(',').map(s => s.trim()).filter(Boolean);
        const results = [];
        const walk = node =>
        {
            for (const child of node.children)
            {
                if (parts.some(p => child._matches(p))) results.push(child);
                walk(child);
            }
        };
        walk(this);
        return results;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

globalThis.HTMLInputElement = MiniElement;
document.createElement = tag => new MiniElement(tag);
document.activeElement = null;

const modalBackdrop = new MiniElement('div');
const modal = new MiniElement('div');
modal.className = 'geneo-family-review';
modal.innerHTML = '<div data-gr-body></div><div data-gr-changes hidden></div><div data-gr-errors hidden><p><strong data-gr-error-title></strong><span data-gr-error></span><span data-gr-error-more hidden></span></p><button data-gr-locate-error hidden></button><button data-gr-refresh hidden></button><button data-gr-reset-blocked-fields hidden></button></div><footer class="gr-footer"><span data-gr-selected hidden></span><button data-gr-summary aria-expanded="false"></button><button data-gr-next></button></footer>';
modalBackdrop.append(modal);
globalThis.modalBackdrop = modalBackdrop;

const board = sampleData.boards.find(b => b.projectId === 'whiskerfield' && b.diagram.people.length >= 2);
state.geneoBoardId = board.id;
const draft = geneoTreeImportDraft = geneoReviewDraft(board, board.diagram.people[0].id);

let railPartCalls = 0, railListOnlyCalls = 0, detailCalls = 0, summaryCalls = 0;
const origRailParts = geneoReviewRailParts;
const origDetail = geneoReviewPersonDetail;
const origSummary = geneoReviewSummary;
geneoReviewRailParts = (d, p, opts) => { railPartCalls++; if (opts?.listOnly) railListOnlyCalls++; return origRailParts(d, p, opts); };
geneoReviewPersonDetail = (d, p) => { detailCalls++; return origDetail(d, p); };
geneoReviewSummary = (d, p) => { summaryCalls++; return origSummary(d, p); };

// Initial full mount
geneoTreeImportRender(false, 'syncOpen', 'all');
const searchInput = modal.querySelector('[data-gr-search]');
assert.ok(searchInput);
assert.equal(detailCalls, 1);
assert.equal(railPartCalls, 1);

// Search input ('railList') must keep searchInput identity and skip detail + summary
railPartCalls = 0; railListOnlyCalls = 0; detailCalls = 0; summaryCalls = 0;
searchInput.focus();
draft.search = 'Silver';
geneoTreeImportRender(true, 'syncSearch', 'railList');
assert.equal(modal.querySelector('[data-gr-search]'), searchInput);
assert.equal(document.activeElement, searchInput);
assert.equal(railListOnlyCalls, 1);
assert.equal(detailCalls, 0);
assert.equal(summaryCalls, 0);

// Filter change ('rail') must keep searchInput identity and skip detail + summary
railPartCalls = 0; railListOnlyCalls = 0; detailCalls = 0; summaryCalls = 0;
draft.scope = 'branch';
geneoTreeImportRender(true, 'syncPresentation', 'rail');
assert.equal(modal.querySelector('[data-gr-search]'), searchInput);
assert.equal(modal.querySelectorAll('.gr-filter-chip').length, 1);
assert.equal(railPartCalls, 1);
assert.equal(detailCalls, 0);
assert.equal(summaryCalls, 0);

// Summary toggle ('summary') must keep searchInput and detail identity, skipping rail + detail
const detailBeforeSummary = modal.querySelector('.gr-detail');
railPartCalls = 0; detailCalls = 0; summaryCalls = 0;
draft.summaryOpen = true;
geneoTreeImportRender(true, 'syncPresentation', 'summary');
assert.equal(modal.querySelector('[data-gr-search]'), searchInput);
assert.equal(modal.querySelector('.gr-detail'), detailBeforeSummary);
assert.equal(railPartCalls, 0);
assert.equal(detailCalls, 0);
assert.equal(summaryCalls, 1);

// Person selection ('selection') must keep searchInput identity and replace only detail + people list
railPartCalls = 0; railListOnlyCalls = 0; detailCalls = 0; summaryCalls = 0;
draft.activePersonId = draft.people[1].id;
draft.summaryOpen = false;
geneoTreeImportRender(true, 'syncPresentation', 'selection');
assert.equal(modal.querySelector('[data-gr-search]'), searchInput);
assert.notEqual(modal.querySelector('.gr-detail'), detailBeforeSummary);
assert.equal(railListOnlyCalls, 1);
assert.equal(detailCalls, 1);
assert.equal(summaryCalls, 0);

// Subsequent 'all' (e.g. locate clearing search) keeps searchInput node and syncs its value
draft.search = '';
draft.scope = 'board';
geneoTreeImportRender(false, 'syncStage', 'all');
assert.equal(modal.querySelector('[data-gr-search]'), searchInput);
assert.equal(searchInput.value, '');

// Dismissing open filter menu while selecting a person or toggling summary removes menu DOM & resets aria-expanded
draft.filterOpen = true;
geneoTreeImportRender(true, 'syncPresentation', 'rail');
assert.ok(modal.querySelector('.gr-filter-menu'));
assert.equal(modal.querySelector('[data-gr-filter-toggle]').getAttribute('aria-expanded'), 'true');
draft.filterOpen = false;
draft.summaryOpen = true;
railPartCalls = 0; detailCalls = 0; summaryCalls = 0;
geneoTreeImportRender(true, 'syncPresentation', 'summary');
assert.equal(modal.querySelector('.gr-filter-menu'), null);
assert.equal(modal.querySelector('[data-gr-filter-toggle]').getAttribute('aria-expanded'), 'false');
assert.equal(railPartCalls, 0);
assert.equal(detailCalls, 0);
assert.equal(summaryCalls, 1);

draft.filterOpen = true;
geneoTreeImportRender(true, 'syncPresentation', 'rail');
assert.ok(modal.querySelector('.gr-filter-menu'));
draft.filterOpen = false;
draft.summaryOpen = false;
railPartCalls = 0; railListOnlyCalls = 0; detailCalls = 0; summaryCalls = 0;
draft.activePersonId = draft.people[0].id;
geneoTreeImportRender(true, 'syncPresentation', 'selection');
assert.equal(modal.querySelector('.gr-filter-menu'), null);
assert.equal(modal.querySelector('[data-gr-filter-toggle]').getAttribute('aria-expanded'), 'false');
assert.equal(railListOnlyCalls, 1);
assert.equal(detailCalls, 1);
assert.equal(summaryCalls, 0);

// Plan invalidation during a regional render (e.g. concurrent edit during 'railList') must widen to 'all'
// so detail, footer error, Refresh CTA and Apply disabled state all update cleanly while searchInput stays mounted
const concLinked = board.diagram.people.find(item => item.treePersonId && getPerson(item.treePersonId));
assert.ok(concLinked);
concLinked.names.first = 'BoardEditedName';
const concDraft = geneoTreeImportDraft = geneoReviewDraft(board, concLinked.id);
concDraft.fields.set(concLinked.id, new Map([['names.first', 'board']]));
concDraft.summaryOpen = true;
geneoTreeImportRender(false, 'syncStage', 'all');
const concSearchInput = modal.querySelector('[data-gr-search]');
assert.equal(modal.querySelector('[data-gr-next]').disabled, false);
assert.equal(modal.querySelector('[data-gr-refresh]').hidden, true);
assert.equal(modal.querySelector('[data-gr-error]').textContent, '');

const liveTreePerson = getPerson(concDraft.choices.get(concLinked.id));
liveTreePerson.names.last = 'ConcurrentTreeMutation';
invalidateProjectReadModel('whiskerfield', ['people']);
detailCalls = 0; summaryCalls = 0;
const detailBeforeInvalidation = modal.querySelector('.gr-detail');
concSearchInput.focus();
concDraft.search = 'Board';
geneoTreeImportRender(true, 'syncSearch', 'railList');
assert.equal(modal.querySelector('[data-gr-search]'), concSearchInput);
assert.equal(document.activeElement, concSearchInput);
assert.notEqual(modal.querySelector('.gr-detail'), detailBeforeInvalidation);
assert.equal(detailCalls, 1);
assert.equal(summaryCalls, 1);
assert.ok(modal.querySelector('[data-gr-error]').textContent.includes('A reviewed record changed'));
assert.equal(modal.querySelector('[data-gr-refresh]').hidden, false);
assert.equal(modal.querySelector('[data-gr-next]').disabled, true);
`, context);
    // The review modal renders catalog text under a migrated root; incremental
    // renders no longer run the legacy localization engine.
}

console.log('Sync optimization parity, project isolation, lazy sibling IDs, Apply/Rollback and incremental DOM checks passed.');
