'use strict';
const relationshipFiles = require('../people/relationship-files.cjs');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');
const files = [
    "src/shared/person-name-helpers.js",
    "src/shared/relationships.js",
    "src/modules/people/relationships.js",
    "src/shared/parentage-rules.js",
    ...relationshipFiles.files('relationship-editor').map(file => 'src/' + file + '.js'),
    "src/modules/family-tree/tree-branches.js"
];
const source = files.map(file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8')).join('\n');
const bootstrap = fs.readFileSync('src/core/bootstrap.js', 'utf8').split('function prototypeSessionBeforeUnload')[0];
const treeCore = fs.readFileSync('src/core/state-tree-core.js', 'utf8');
const treePreferences = treeCore.slice(treeCore.indexOf('function treeParentalFamilyCandidates'), treeCore.indexOf('function buildFamilyTreeProjection'));
const context = installI18n(vm.createContext({ console }));
vm.runInContext(bootstrap + '\n' + source + '\n' + treePreferences + '\n' + "const state = { language: 'en' };\nlet sampleData = { people: [], families: [] };\nfunction currentProjectId() { return 'p'; }\nfunction getPerson(id) { return sampleData.people.find(p => p.id === id); }\nfunction t(s) { return s; }\nfunction rebuildSampleEventsAndPruneSourceLinks() {}\nfunction invalidateProjectReadModel() {}\nfunction invalidateLinkedPlaceDismissals() {}\nfunction updatePrototypeSessionUnloadGuard() {}\nfunction commitPeopleSampleFieldAuthored() {}\nfunction pruneOrphanedReviewDismissals() {}\nfunction recordProjectActivity() {}\nfunction notifyProjectInsightsDirty() {}\nfunction withActivitySuppression(apply) { apply(); }\nfunction formatPersonFullName(p) { return p?.id || ''; }\nfunction showToast(s) { lastToast = s; }\nlet lastToast = '';\nlet modalBackdrop = { querySelector: () => ({ value: 'Biological' }) };\nfunction assert(condition, message) { if (!condition) throw Error(message); }\nfunction reset()\n{\n    sampleData = { people: ['a','b','c','d','e','f','g'].map(id => ({\n        id, projectId: 'p', gender: ({ a: 'male', b: 'female', e: 'male', f: 'female' })[id] || 'unknown'\n    })), families: [] };\n}\n" + `
function fam(id, a, b, children, types, roles = ['HUSB', 'WIFE'], extra = {})
{
    const family = { id, projectId: 'p', partnerAId: a, partnerBId: b,
        partnerARoleHint: roles[0], partnerBRoleHint: b ? roles[1] : '', childIds: children, parentChildTypes: types, ...extra };
    sampleData.families.push(family);
    return family;
}
function resetAll()
{
    reset();
    sampleData.events = [];
    sampleData.sourceLinks = [];
    sampleData.archiveFiles = [];
    sampleData.notes = [];
    sampleData.links = [];
    sampleData.reviewDismissals = [];
}
` + "function connect(a, b, type, extra = {})\n{\n    return connectPeopleByRelationship({ anchorPersonId: a, relativePersonId: b, relationshipType: type, ...extra });\n}\nreset();\nlet x = fam('one', 'a', '', ['c','d','g'], { 'a|c': 'Biological', 'a|d': 'Adoptive' });\nassert(connect('a','b','partner').ok, 'partner attach');\nassert(x.parentChildTypes['b|c'] === 'Biological' && x.parentChildTypes['b|d'] === 'Adoptive'\n    && x.parentChildTypes['b|g'] === 'Unknown parentage', 'mixed inheritance');\nfor (const preset of [2,4,8,16])\n    assert(resolveTreeBranches(treeBranchGraph(sampleData.people, sampleData.families), 'c', preset, false)\n        .ancestor.get('b').has(2), 'branch ' + preset);\nreset();\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nassert(connect('a','b','partner',{partnerChildrenMode:PARTNER_CHILDREN_KEEP_SINGLE}).ok && !x.partnerBId,'keep single');\nreset();\nx = fam('one','a','',['c','d'],{'a|c':'Biological','a|d':'Biological'});\nfam('other','e','f',['d'],{'f|d':'Biological','e|d':'Adoptive'});\nlet before = JSON.stringify(sampleData);\nassert(!connect('a','b','partner').ok && JSON.stringify(sampleData) === before,'inherited conflict atomic');\nreset();\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nfam('desc','c','',['b'],{'c|b':'Biological'});\nbefore = JSON.stringify(sampleData);\nassert(!connect('a','b','partner').ok && JSON.stringify(sampleData) === before,'inherited cycle atomic');\nreset();\nx = fam('two','a','b',[],{});\nassert(connect('a','c','child',{parentFamilySelection:'two'}).ok\n    && x.parentChildTypes['a|c']==='Biological' && x.parentChildTypes['b|c']==='Biological','both parents');\nreset();\nx = fam('two','a','b',[],{});\nassert(connect('c','a','parent',{parentFamilySelection:'two',detailType:'Foster'}).ok\n    && x.parentChildTypes['b|c']==='Foster','reciprocal both');\nreset();\nx = fam('one','a','',['c','d'],{'a|c':'Biological','a|d':'Guardian'});\nassert(connect('c','b','parent',{detailType:'Biological'}).ok && x.parentChildTypes['b|d']==='Guardian','whole family parentage');\nreset();\nx = fam('two','a','b',['c'],{'a|c':'Adoptive','b|c':'Biological'},['WIFE','HUSB']);\nassert(connect('c','d','sibling',{parentFamilySelection:'two::a',detailType:'Guardian'}).ok,'sibling');\nconst isolated = sampleData.families[1];\nassert(familyPartnerRole(isolated,'a',{explicitOnly:true})==='mother'\n    && isolated.parentChildTypes['a|c']==='Adoptive' && isolated.parentChildTypes['a|d']==='Guardian','role/type');\nreset();\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nbefore = JSON.stringify(sampleData);\nassert(!connect('c','e','parent',{explicitParentRole:'father'}).ok && JSON.stringify(sampleData)===before,'role conflict');\nreset();\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nassert(connect('c','d','parent',{explicitParentRole:'mother'}).ok\n    && familyPartnerRole(x,'d',{explicitOnly:true})==='mother','explicit unknown-gender role');\nreset();\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nconst second = fam('other','e','',['c'],{'e|c':'Adoptive'});\nbefore = JSON.stringify(sampleData);\nassert(!saveRelationshipEdit({kind:'parent',personId:'c',relatedPersonId:'e',familyId:second.id})\n    && JSON.stringify(sampleData)===before && lastToast,'edit conflict atomic');\nreset();\nx = fam('one','a','',['c'],{'a|c':'Adoptive'});\nassert(saveRelationshipEdit({kind:'parent',personId:'c',relatedPersonId:'a',familyId:x.id})\n    && x.parentChildTypes['a|c']==='Biological','edit accepted');\nreset();\ngetPerson('b').projectId = 'other';\nx = fam('one','a','',['c'],{'a|c':'Biological'});\nbefore = JSON.stringify(sampleData);\nassert(!connect('a','b','partner').ok && JSON.stringify(sampleData)===before,'cross project atomic');" + `

// 1. Single-parent + separate union (Ivan, Maria, Pavel): Parent path -> Both parents
resetAll();
fam('solo-ivan', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
const coupleIvanMaria = fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
connectPersonModalState = {
    anchorPersonId: 'c',
    relationshipType: 'parent',
    selectedPersonId: 'b',
    parentFamilySelection: 'couple-im',
    detailType: 'Adoptive',
    partnerChildrenMode: PARTNER_CHILDREN_ADD_PARENT
};
const previewRes1 = connectPersonSelectedValidation();
assert(previewRes1.ok && previewRes1.mode === 'reconcile-single-parent', 'preview reconciliation ok');
const res1 = connect('c', 'b', 'parent', { parentFamilySelection: 'couple-im', detailType: 'Adoptive' });
assert(res1.ok && res1.family === coupleIvanMaria, 'reconcile Parent -> Both parents ok');
assert(!sampleData.families.some(f => f.id === 'solo-ivan'), 'empty unreferenced solo family removed');
assert(coupleIvanMaria.childIds.length === 1 && coupleIvanMaria.childIds[0] === 'c', 'child added without duplicate');
assert(coupleIvanMaria.parentChildTypes['a|c'] === 'Biological', 'retained parent type preserved');
assert(coupleIvanMaria.parentChildTypes['b|c'] === 'Adoptive', 'new parent gets selected type');

// 2. QA 07.4 unlink & relink in both directions (biological couple + adoptive couple)
resetAll();
// a(M), b(F) = bio couple; e(M), f(F) = adoptive couple; c = child
const bioFam = fam('bio', 'a', 'b', ['c'], { 'a|c': 'Biological', 'b|c': 'Biological' });
const adoptFam = fam('adopt', 'e', 'f', ['c'], { 'e|c': 'Adoptive', 'f|c': 'Adoptive' });
assert(unlinkParentChildRelationship({ parentId: 'e', childId: 'c', familyId: 'adopt' }).ok, 'unlink adoptive father');
assert(!adoptFam.childIds.includes('c'), 'child moved out of adoptive couple on unlink');
const tempMotherSolo = sampleData.families.find(f => f.id !== 'bio' && f.id !== 'adopt');
assert(tempMotherSolo && tempMotherSolo.partnerBId === 'f' && tempMotherSolo.childIds.includes('c'), 'temp mother solo family created');
assert(tempMotherSolo.parentChildTypes['f|c'] === 'Adoptive', 'mother adoptive type retained after unlink');
const beforeParentRelink = JSON.stringify(sampleData);
// 2a. Relink from child -> existing Parent -> adoptive father -> Adoptive -> Both parents
const relinkParent = connect('c', 'e', 'parent', { parentFamilySelection: 'adopt', detailType: 'Adoptive' });
assert(relinkParent.ok && relinkParent.family === adoptFam, 'QA 07.4 Parent path relink restores adoptFam');
assert(!sampleData.families.includes(tempMotherSolo), 'temp mother solo family removed after Parent relink');
assert(adoptFam.childIds.length === 1 && adoptFam.childIds[0] === 'c', 'no duplicate child membership in adoptFam');
assert(adoptFam.parentChildTypes['e|c'] === 'Adoptive' && adoptFam.parentChildTypes['f|c'] === 'Adoptive', 'both adoptive links preserved');
assert(bioFam.childIds.length === 1 && bioFam.parentChildTypes['a|c'] === 'Biological' && bioFam.parentChildTypes['b|c'] === 'Biological', 'bio family untouched');
// 2b. Reset to post-unlink snapshot and test reciprocal Child path from adoptive father
sampleData = JSON.parse(beforeParentRelink);
const adoptFamAfterReset = sampleData.families.find(f => f.id === 'adopt');
const bioFamAfterReset = sampleData.families.find(f => f.id === 'bio');
connectPersonModalState = {
    anchorPersonId: 'e',
    relationshipType: 'child',
    selectedPersonId: 'c',
    parentFamilySelection: 'adopt',
    detailType: 'Adoptive',
    partnerChildrenMode: PARTNER_CHILDREN_ADD_PARENT
};
assert(connectPersonSelectedValidation().ok, 'QA 07.4 modal validation Child path ok');
const relinkChild = connect('e', 'c', 'child', { parentFamilySelection: 'adopt', detailType: 'Adoptive' });
assert(relinkChild.ok && relinkChild.family === adoptFamAfterReset, 'QA 07.4 reciprocal Child path restores adoptFam');
assert(sampleData.families.length === 2, 'temp mother solo removed after reciprocal relink');
assert(adoptFamAfterReset.parentChildTypes['e|c'] === 'Adoptive' && adoptFamAfterReset.parentChildTypes['f|c'] === 'Adoptive', 'adoptive links intact on reciprocal');
assert(bioFamAfterReset.parentChildTypes['a|c'] === 'Biological' && bioFamAfterReset.parentChildTypes['b|c'] === 'Biological', 'bio family intact on reciprocal');

// 3. Symmetric Child path from retained parent (Ivan already parent of Pavel -> existing Child Pavel -> Ivan & Maria)
resetAll();
fam('solo-ivan', 'a', '', ['c'], { 'a|c': 'Guardian' }, ['HUSB', '']);
const coupleIM = fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
const resChildFromRetained = connect('a', 'c', 'child', { parentFamilySelection: 'couple-im', detailType: 'Foster' });
assert(resChildFromRetained.ok && resChildFromRetained.family === coupleIM, 'symmetric Child path from retained parent');
assert(!sampleData.families.some(f => f.id === 'solo-ivan'), 'solo-ivan removed');
assert(coupleIM.parentChildTypes['a|c'] === 'Guardian' && coupleIM.parentChildTypes['b|c'] === 'Foster', 'retained Guardian + new Foster');

// 4. Exact Unknown parentage preservation (both missing key and explicit Unknown parentage)
resetAll();
fam('solo-missing-key', 'a', '', ['c'], {}, ['HUSB', '']);
const coupleUnk = fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
assert(connect('c', 'b', 'parent', { parentFamilySelection: 'couple-im', detailType: 'Biological' }).ok, 'missing key reconciliation');
assert(coupleUnk.parentChildTypes['a|c'] === 'Unknown parentage' && coupleUnk.parentChildTypes['b|c'] === 'Biological', 'missing key preserved as Unknown parentage');
resetAll();
fam('solo-explicit-unk', 'a', '', ['c'], { 'a|c': 'Unknown parentage' }, ['HUSB', '']);
const coupleUnk2 = fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
assert(connect('c', 'b', 'parent', { parentFamilySelection: 'couple-im', detailType: 'Adoptive' }).ok, 'explicit Unknown parentage reconciliation');
assert(coupleUnk2.parentChildTypes['a|c'] === 'Unknown parentage' && coupleUnk2.parentChildTypes['b|c'] === 'Adoptive', 'explicit Unknown parentage preserved');

// 5. Sibling retention & solo family identity preservation
resetAll();
const sibSolo = fam('solo-sib', 'a', '', ['c', 'd'], { 'a|c': 'Biological', 'a|d': 'Guardian' }, ['HUSB', '']);
const sibCouple = fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
assert(connect('c', 'b', 'parent', { parentFamilySelection: 'couple-im', detailType: 'Adoptive' }).ok, 'reconcile one child leaving sibling');
assert(sampleData.families.includes(sibSolo) && sibSolo.id === 'solo-sib', 'sibling solo family kept with identity');
assert(sibSolo.childIds.length === 1 && sibSolo.childIds[0] === 'd', 'only sibling d remains in solo-sib');
assert(sibSolo.parentChildTypes['a|d'] === 'Guardian', 'sibling Guardian type unchanged');
assert(!Object.hasOwn(sibSolo.parentChildTypes, 'a|c'), 'moved child type key removed from solo-sib');
assert(sibCouple.parentChildTypes['a|c'] === 'Biological' && sibCouple.parentChildTypes['b|c'] === 'Adoptive', 'moved child types set in target');

// 6. Parent-only choice unchanged
resetAll();
const keepSolo = fam('solo-ivan', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-im', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
const onlyMaria = connect('c', 'b', 'parent', { parentFamilySelection: SINGLE_PARENT_FAMILY_CHOICE, detailType: 'Adoptive' });
assert(onlyMaria.ok && onlyMaria.family.id !== 'couple-im' && onlyMaria.family !== keepSolo, 'parent-only creates single parent family');
assert(keepSolo.childIds.includes('c') && onlyMaria.family.parentChildTypes['b|c'] === 'Adoptive', 'existing solo untouched and Maria only added');
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: SINGLE_PARENT_FAMILY_CHOICE, detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'parent-only rejects already connected parent');

// 7. Both parents already connected (same family & separate families)
resetAll();
fam('couple-ab', 'a', 'b', ['c'], { 'a|c': 'Biological', 'b|c': 'Biological' });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'both connected in same family blocked');
assert(!connect('a', 'c', 'child', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'both connected Child path blocked');
resetAll();
fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('solo-b', 'b', '', ['c'], { 'b|c': 'Adoptive' });
fam('couple-ab', 'a', 'b', [], {});
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'both connected across separate families blocked');

// 8. Blocked ambiguous membership: two-parent source family OR multiple source families
resetAll();
fam('other-couple', 'a', 'e', ['c'], { 'a|c': 'Biological', 'e|c': 'Adoptive' });
fam('couple-ab', 'a', 'b', [], {});
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'retained in two-parent family blocked');
resetAll();
fam('solo-a1', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('solo-a2', 'a', '', ['c'], { 'a|c': 'Adoptive' });
fam('couple-ab', 'a', 'b', [], {});
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'retained in multiple families blocked');

// 9. Blocked payload / evidence / inbound references
const payloadFields = [
    ['events', [{ id: 'ev1' }]],
    ['attributes', [{ id: 'attr1' }]],
    ['notes', ['note-1']],
    ['citations', ['cit-1']],
    ['mediaIds', ['med-1']],
    ['importedRestriction', 'locked']
];
for (const [field, val] of payloadFields)
{
    resetAll();
    fam('solo-payload', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', ''], { [field]: val });
    fam('couple-ab', 'a', 'b', [], {});
    before = JSON.stringify(sampleData);
    assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by source family ' + field);
}
// Inbound sourceLinks on child-birth event
resetAll();
fam('solo-src', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.sourceLinks.push({ id: 'sl1', projectId: 'p', targetType: 'event', targetId: 'event-solo-src-c-child-birth' });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by sourceLink child-birth');
// Inbound archiveFiles.linkedEventIds
resetAll();
fam('solo-arc', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.archiveFiles.push({ id: 'af1', projectId: 'p', linkedEventIds: ['event-solo-arc-c-child-birth'] });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by archiveFile linkedEventIds');
// Inbound notes.linkedEventIds
resetAll();
fam('solo-note', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.notes.push({ id: 'n1', projectId: 'p', linkedEventIds: ['event-solo-note-c-child-birth'] });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by note linkedEventIds');
// Inbound links on family & event
resetAll();
fam('solo-lnk', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.links.push({ id: 'l1', projectId: 'p', fromType: 'family', fromId: 'solo-lnk', toType: 'person', toId: 'c' });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by typed family link');
resetAll();
fam('solo-lnk-ev', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.links.push({ id: 'l2', projectId: 'p', fromType: 'event', fromId: 'event-solo-lnk-ev-c-child-birth', toType: 'person', toId: 'c' });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by typed event link');
// Inbound reviewDismissals on family (both empty-family removal and sibling-preserving when child matches or personIds empty)
resetAll();
fam('solo-rev', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {});
sampleData.reviewDismissals.push({ id: 'rd1', projectId: 'p', targetRefs: { personIds: ['a', 'c'], familyIds: ['solo-rev'], eventIds: [] } });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'blocked by reviewDismissals family');
// Positive case: sibling-only child-birth citation & sibling-only reviewDismissal when source family stays alive
resetAll();
const sibKeepFam = fam('solo-sib-keep', 'a', '', ['c', 'd'], { 'a|c': 'Biological', 'a|d': 'Guardian' }, ['HUSB', '']);
const sibTarget = fam('couple-ab', 'a', 'b', [], {});
sampleData.sourceLinks.push({ id: 'sl-sib', projectId: 'p', targetType: 'event', targetId: 'event-solo-sib-keep-d-child-birth' });
sampleData.reviewDismissals.push({ id: 'rd-sib', projectId: 'p', targetRefs: { personIds: ['a', 'd'], familyIds: ['solo-sib-keep'], eventIds: [] } });
assert(connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok, 'sibling-only citation/dismissal allows moving c');
assert(sampleData.families.includes(sibKeepFam) && sibTarget.childIds.includes('c'), 'sibKeepFam retained for sibling d');

// 10. Resulting-graph biological count/role conflict, non-bio allowance, cycles, stale selection, cross-project
resetAll();
fam('solo-bio-a', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('bio-f', 'f', '', ['c'], { 'f|c': 'Biological' }, ['WIFE', '']);
fam('couple-ae', 'a', 'e', [], {}, ['HUSB', 'HUSB']); // e is male -> same gender/role as bio father a (and total bio >= 2)
before = JSON.stringify(sampleData);
assert(!connect('c', 'e', 'parent', { parentFamilySelection: 'couple-ae', detailType: 'Biological' }).ok && JSON.stringify(sampleData) === before, '3rd/same-gender bio parent blocked atomically');
assert(connect('c', 'e', 'parent', { parentFamilySelection: 'couple-ae', detailType: 'Adoptive' }).ok, 'non-biological allowed alongside 2 biological parents');
// Target family explicit role hint conflict for unknown-gender retained parent vs existing biological mother f
resetAll();
fam('solo-g', 'g', '', ['c'], { 'g|c': 'Biological' }, ['', '']); // g is unknown gender
fam('bio-f', 'f', '', ['c'], { 'f|c': 'Biological' }, ['WIFE', '']);
fam('couple-eg', 'e', 'g', [], {}, ['HUSB', 'WIFE']); // assigns WIFE (mother) role to retained g -> conflicts with biological mother f
before = JSON.stringify(sampleData);
assert(!connect('c', 'e', 'parent', { parentFamilySelection: 'couple-eg', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'target family role hint bio conflict blocked atomically');
// Ancestry cycle blocked atomically
resetAll();
fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('desc-c', 'c', '', ['b'], { 'c|b': 'Biological' });
fam('couple-ab', 'a', 'b', [], {});
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'reconcile cycle blocked atomically');
// Stale parentFamilySelection blocked atomically
resetAll();
fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' });
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'missing-fam', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'stale selection blocked atomically');
// Cross-project target family blocked atomically
resetAll();
fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' });
const foreignCouple = fam('couple-ab', 'a', 'b', [], {});
foreignCouple.projectId = 'other';
before = JSON.stringify(sampleData);
assert(!connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }).ok && JSON.stringify(sampleData) === before, 'cross-project target family blocked atomically');

// 11. Transactional rollback on injected write failures
function expectThrows(fn, message)
{
    let threw = false;
    try
    {
        fn();
    }
    catch
    {
        threw = true;
    }
    assert(threw, message);
}

// 11a. Destination write failure mid-reconciliation (2nd edge write throws)
resetAll();
const rbSoloA = fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
const rbCoupleA = fam('couple-ab', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
before = JSON.stringify(sampleData);
const origSetType1 = setParentChildRelationshipType;
try
{
    let edgeCalls = 0;
    setParentChildRelationshipType = (...args) =>
    {
        edgeCalls += 1;
        if (edgeCalls === 2) throw new Error('Simulated destination write failure');
        return origSetType1(...args);
    };
    expectThrows(() => connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }), 'dest write failure throws');
}
finally
{
    setParentChildRelationshipType = origSetType1;
}
assert(JSON.stringify(sampleData) === before, 'dest write failure rolled back byte-for-byte');
assert(sampleData.families[0] === rbSoloA && sampleData.families[1] === rbCoupleA, 'dest write failure preserves family slots');

// 11b. Source removal failure after destination update completes
resetAll();
const rbSoloB = fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
const rbCoupleB = fam('couple-ab', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
before = JSON.stringify(sampleData);
const origRemoveFam = unlinkRemoveFamilyById;
try
{
    unlinkRemoveFamilyById = () => false;
    expectThrows(() => connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }), 'source removal failure throws');
}
finally
{
    unlinkRemoveFamilyById = origRemoveFam;
}
assert(JSON.stringify(sampleData) === before, 'source removal failure rolled back destination and source byte-for-byte');
assert(sampleData.families[0] === rbSoloB && sampleData.families[1] === rbCoupleB, 'source removal failure keeps original family ordering');

// 11c. Source update failure in sibling-retention reconciliation
resetAll();
fam('solo-sib', 'a', '', ['c', 'd'], { 'a|c': 'Biological', 'a|d': 'Guardian' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
before = JSON.stringify(sampleData);
const origRemoveType = removeParentChildRelationshipType;
try
{
    removeParentChildRelationshipType = () => { throw new Error('Simulated source type removal failure'); };
    expectThrows(() => connect('c', 'b', 'parent', { parentFamilySelection: 'couple-ab', detailType: 'Adoptive' }), 'sibling-retention source failure throws');
}
finally
{
    removeParentChildRelationshipType = origRemoveType;
}
assert(JSON.stringify(sampleData) === before, 'sibling-retention failure rolled back both families byte-for-byte');

// 11d. Single-parent write failure discards newly created single-parent family
resetAll();
fam('solo-a', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', '']);
fam('couple-ab', 'a', 'b', [], {}, ['HUSB', 'WIFE']);
before = JSON.stringify(sampleData);
const origSetType2 = setParentChildRelationshipType;
try
{
    setParentChildRelationshipType = () => { throw new Error('Simulated single-parent type write failure'); };
    expectThrows(() => connect('c', 'b', 'parent', { parentFamilySelection: SINGLE_PARENT_FAMILY_CHOICE, detailType: 'Adoptive' }), 'single-parent write failure throws');
}
finally
{
    setParentChildRelationshipType = origSetType2;
}
assert(JSON.stringify(sampleData) === before, 'single-parent failure removed newly created family');

resetAll();
fam('biological-default', 'a', 'b', ['c', 'd'], { 'a|c': 'Biological', 'b|c': 'Biological' });
fam('adoptive-choice', 'e', 'f', ['c', 'd'], { 'e|c': 'Adoptive', 'f|c': 'Adoptive' });
const view = { preferredParentalFamilies: { d: 'biological-default' },
    temporaryParentalFamilies: new Map([['c', 'biological-default'], ['d', 'adoptive-choice']]) };
function treeProjectViewState(id) { assert(id === 'p', 'correct project'); return view; }
let choice = 'preferred';
modalBackdrop.querySelector = selector => ({ value: selector.includes('ParentalPreference') ? choice : 'Adoptive' });
before = JSON.stringify(sampleData);
assert(saveRelationshipEdit({ kind: 'child', personId: 'e', relatedPersonId: 'c', familyId: 'adoptive-choice' }),
    'save preference from reciprocal child entry');
assert(view.preferredParentalFamilies.c === 'adoptive-choice' && view.preferredParentalFamilies.d === 'biological-default',
    'preference saved only for the affected child');
assert(!view.temporaryParentalFamilies.has('c') && view.temporaryParentalFamilies.get('d') === 'adoptive-choice',
    'only affected temporary preference cleared');
assert(JSON.stringify(sampleData) === before, 'preference-only save preserves canonical records');
choice = 'automatic';
assert(saveRelationshipEdit({ kind: 'parent', personId: 'c', relatedPersonId: 'f', familyId: 'adoptive-choice' }),
    'clear preference from other parent entry');
assert(!view.preferredParentalFamilies.c && view.parentalFamilyRevision === 2 && JSON.stringify(sampleData) === before,
    'Automatic clears only the in-memory preference without changing canonical records');

resetAll();
const sourceBio = fam('recorded-bio', 'a', 'b', ['c'], { 'a|c': 'Biological', 'b|c': 'Biological' });
const targetStep = fam('step-household', 'e', '', ['c', 'd'], { 'e|c': 'Step', 'e|d': 'Step' });
const sourceSnapshot = JSON.stringify(sourceBio);
const relationship = { anchorPersonId: 'e', relativePersonId: 'b', relationshipType: 'partner' };
before = JSON.stringify(sampleData);
assert(validateRelationshipConnection(relationship).ok && JSON.stringify(sampleData) === before,
    'existing biological parent passes partner preview without changing records');
const attached = connectPeopleByRelationship(relationship);
assert(attached.ok && attached.family === targetStep && familyPartnerBId(targetStep) === 'b', 'step household reused');
assert(targetStep.parentChildTypes['b|c'] === 'Biological' && targetStep.parentChildTypes['e|c'] === 'Step',
    'new household preserves existing biological and step roles for the shared child');
assert(targetStep.parentChildTypes['b|d'] === 'Step', 'other children follow existing inheritance behavior');
assert(JSON.stringify(sourceBio) === sourceSnapshot, 'original biological household preserved');
// Safe partner attachment reconciles the redundant membership, not the
// canonical people, and leaves unrelated sibling memberships intact.
for (const reverse of [false, true])
{
    resetAll();
    const sourceParent = reverse ? 'b' : 'a';
    const targetParent = reverse ? 'a' : 'b';
    const source = fam('solo-source', sourceParent, '', ['c', 'd'], {
        [sourceParent + '|c']: 'Biological', [sourceParent + '|d']: 'Biological'
    }, [reverse ? 'WIFE' : 'HUSB', '']);
    const target = fam('solo-target', targetParent, '', ['c'], {
        [targetParent + '|c']: 'Biological'
    }, [reverse ? 'HUSB' : 'WIFE', '']);
    const args = { anchorPersonId: targetParent, relativePersonId: sourceParent, relationshipType: 'partner' };
    const snapshot = JSON.stringify(sampleData);
    assert(validateRelationshipConnection(args).ok && JSON.stringify(sampleData) === snapshot, 'partner preview is read only');
    const result = connectPeopleByRelationship(args);
    assert(result.ok && result.family === target, 'attach existing biological parent');
    assert(source.childIds.join() === 'd' && !Object.hasOwn(source.parentChildTypes, sourceParent + '|c')
        && source.parentChildTypes[sourceParent + '|d'] === 'Biological', 'move only overlapping child');
    assert(target.parentChildTypes[sourceParent + '|c'] === 'Biological'
        && target.parentChildTypes[targetParent + '|c'] === 'Biological', 'keep both recorded biological links');
    assert(parentChildFamilies(sourceParent, 'c').length === 1, 'no redundant source membership');
}

// All overlapping children move; only the now-empty source is removed.
resetAll();
const emptySource = fam('empty-source', 'a', '', ['c', 'd'], { 'a|c': 'Biological', 'a|d': 'Biological' });
const completeTarget = fam('complete-target', '', 'b', ['c', 'd'], { 'b|c': 'Biological', 'b|d': 'Biological' });
const attachParents = { anchorPersonId: 'b', relativePersonId: 'a', relationshipType: 'partner' };
assert(connectPeopleByRelationship(attachParents).ok && !sampleData.families.includes(emptySource)
    && sampleData.families.length === 1 && completeTarget.childIds.join() === 'c,d'
    && completeTarget.parentChildTypes['a|d'] === 'Biological', 'remove empty evidence-free source');

// A protected child reference prevents moving that membership but does not
// block independent safe children from the same source.
resetAll();
const linkedSource = fam('linked-source', 'a', '', ['c', 'd'], { 'a|c': 'Biological', 'a|d': 'Biological' });
fam('linked-target', '', 'b', ['c', 'd'], { 'b|c': 'Biological', 'b|d': 'Biological' });
sampleData.sourceLinks.push({ id: 'keep-c', projectId: 'p', targetType: 'event', targetId: 'event-linked-source-c-child-birth' });
const linksBefore = JSON.stringify(sampleData.sourceLinks);
assert(connectPeopleByRelationship(attachParents).ok && linkedSource.childIds.join() === 'c'
    && linkedSource.parentChildTypes['a|c'] === 'Biological'
    && !Object.hasOwn(linkedSource.parentChildTypes, 'a|d')
    && JSON.stringify(sampleData.sourceLinks) === linksBefore, 'preserve referenced membership and reconcile other child');

// Ambiguous source links remain distinct; partner-only mode does not move children.
resetAll();
const ambiguousSourceA = fam('ambiguous-a', 'a', '', ['c'], { 'a|c': 'Biological' });
const ambiguousSourceB = fam('ambiguous-b', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('ambiguous-target', '', 'b', ['c'], { 'b|c': 'Biological' });
const ambiguousBefore = JSON.stringify([ambiguousSourceA, ambiguousSourceB]);
assert(connectPeopleByRelationship(attachParents).ok
    && JSON.stringify([ambiguousSourceA, ambiguousSourceB]) === ambiguousBefore, 'do not choose among ambiguous source records');
resetAll();
const keepParentOnly = fam('keep-parent-only', 'a', '', ['c'], { 'a|c': 'Biological' });
const keepOtherParent = fam('keep-other-parent', '', 'b', ['c'], { 'b|c': 'Biological' });
const separateBefore = JSON.stringify([keepParentOnly, keepOtherParent]);
assert(connectPeopleByRelationship({ ...attachParents, partnerChildrenMode: PARTNER_CHILDREN_KEEP_SINGLE }).ok
    && JSON.stringify([keepParentOnly, keepOtherParent]) === separateBefore, 'partner-only leaves child memberships unchanged');

// A later inherited biological conflict must block the whole operation.
resetAll();
fam('safe-first', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('conflicting-target', '', 'b', ['c', 'd'], { 'b|c': 'Biological', 'b|d': 'Biological' });
fam('existing-father', 'e', '', ['d'], { 'e|d': 'Biological' });
before = JSON.stringify(sampleData);
assert(!validateRelationshipConnection(attachParents).ok && !connectPeopleByRelationship(attachParents).ok
    && JSON.stringify(sampleData) === before, 'conflicting sibling blocks reconciliation atomically');

// Failure after deleting a source rolls back source records, target partner
// slots/roles, parentage, timestamps, and original family order.
resetAll();
fam('rollback-source-c', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('rollback-source-d', 'a', '', ['d'], { 'a|d': 'Biological' });
fam('rollback-target', '', 'b', ['c', 'd'], { 'b|c': 'Biological', 'b|d': 'Biological' });
before = JSON.stringify(sampleData);
let removalCount = 0;
let partnerRollbackFailed = false;
try
{
    unlinkRemoveFamilyById = id => ++removalCount === 2 ? false : origRemoveFam(id);
    connectPeopleByRelationship(attachParents);
}
catch { partnerRollbackFailed = true; }
finally { unlinkRemoveFamilyById = origRemoveFam; }
assert(partnerRollbackFailed && removalCount === 2 && JSON.stringify(sampleData) === before,
    'partner attachment rolls back all families after a partial removal');

// An evidence-bearing solo family remains editable and is suppressed only
// in Tree eligibility, not deleted or rewritten by partner attachment.
resetAll();
const preservedSolo = fam('preserved-solo', 'a', '', ['c'], { 'a|c': 'Biological' }, ['HUSB', ''],
    { notes: [{ id: 'keep-evidence' }] });
const joined = fam('mother-home', '', 'b', ['c'], { 'b|c': 'Biological' });
const originalSolo = JSON.stringify(preservedSolo);
assert(connectPeopleByRelationship({ anchorPersonId: 'b', relativePersonId: 'a', relationshipType: 'partner' }).ok,
    'reuse recorded biological parent in another household');
assert(JSON.stringify(preservedSolo) === originalSolo, 'source single-parent record preserved');
assert(relationshipTreeParentalCandidates('p', 'c').eligible.map(f => f.id).join() === joined.id,
    'resulting single-parent subset excluded from Tree preference eligibility');
fam('other-home', 'e', 'f', ['c'], { 'e|c': 'Adoptive', 'f|c': 'Adoptive' });
view.preferredParentalFamilies.c = preservedSolo.id;
const soloContext = buildRelationshipEditContext({ kind: 'parent', personId: 'c', relatedPersonId: 'a', familyId: preservedSolo.id });
const joinedContext = buildRelationshipEditContext({ kind: 'parent', personId: 'c', relatedPersonId: 'a', familyId: joined.id });
function escapeHtml(value) { return String(value); }
assert(soloContext.ok && renderTreeParentalPreferenceFields(soloContext) === '', 'redundant relationship editable without Tree preference');
assert(renderTreeParentalPreferenceFields(joinedContext).includes('value="preferred" checked'), 'mapped preference shown on containing household');
choice = 'preferred';
modalBackdrop.querySelector = selector => ({ value: selector.includes('ParentalPreference') ? choice : 'Biological' });
before = JSON.stringify(sampleData);
assert(!saveRelationshipEdit(soloContext), 'reject stale preference attempt targeting redundant family');
assert(JSON.stringify(sampleData) === before && view.preferredParentalFamilies.c === preservedSolo.id, 'stale save is atomic');
choice = 'automatic';
assert(saveRelationshipEdit(joinedContext), 'clear mapped choice from eligible household');
assert(!view.preferredParentalFamilies.c && JSON.stringify(sampleData) === before, 'clear setting without changing evidence');

// Consolidated validateParentEdge contract (new edge vs retained edge duplicate semantics)
resetAll();
fam('edge-fam', 'a', '', ['c'], { 'a|c': 'Biological' });
fam('edge-cycle', 'c', '', ['d'], { 'c|d': 'Biological' });
assert(validateParentEdge('a', 'a').ok === false, 'validateParentEdge rejects self link');
assert(validateParentEdge('a', 'c').ok === false, 'validateParentEdge rejects duplicate new parent edge');
assert(validateParentEdge('a', 'c', { allowExisting: true }).ok === true, 'validateParentEdge permits retained edge when allowExisting=true');
assert(validateParentEdge('d', 'a').ok === false, 'validateParentEdge rejects cycle on new or retained edge');
assert(validateParentEdge('d', 'a', { allowExisting: true }).ok === false, 'validateParentEdge rejects cycle even when allowExisting=true');

// Without a picked type a new parent link is biological, or unknown when the recorded parents block that.
resetAll();
const defaultType = (childId, parentId, extra = {}) => defaultParentageType({ anchorPersonId: childId, relativePersonId: parentId, relationshipType: 'parent', ...extra });
assert(defaultType('c', 'a') === 'Biological', 'first parent defaults to biological');
fam('default-one', 'a', '', ['c'], { 'a|c': 'Biological' });
assert(defaultType('c', 'b', { explicitParentRole: 'mother' }) === 'Biological', 'second parent defaults to biological');
assert(defaultType('c', 'e', { explicitParentRole: 'father' }) === 'Unknown parentage', 'second father defaults to unknown');
resetAll();
fam('default-two', 'a', 'b', ['c'], { 'a|c': 'Biological', 'b|c': 'Biological' });
assert(defaultType('c', 'e') === 'Unknown parentage', 'third parent defaults to unknown');
assert(defaultParentageType({ anchorPersonId: 'e', relativePersonId: 'c', relationshipType: 'child',
    parentFamilySelection: SINGLE_PARENT_FAMILY_CHOICE }) === 'Unknown parentage', 'the same from the parent side');
assert(connect('c', 'e', 'parent', { detailType: defaultType('c', 'e') }).ok, 'the unknown link is accepted');
assert(defaultType('a', 'c') === 'Biological', 'a loop is refused rather than hidden behind unknown parentage');

`, context);
console.log('Parentage inheritance, roles, conflicts, reciprocal links and branch attribution passed.');
