'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const projects = [{ id: 'a' }, { id: 'b' }, { id: 'deleted', deleted: true }];
const person = (id, projectId, gender = '') => ({ id, projectId, gender });
const a = person('same', 'a', 'male');
const b = person('same', 'b', 'female');
const partner = person('partner', 'a', 'female');
const child = person('child', 'a', 'female');
const deleted = { ...person('deleted-person', 'a'), deleted: true };
const people = [a, b, partner, child, deleted];
const family = { id: 'f', projectId: 'a', partnerAId: a.id, partnerBId: partner.id, childIds: [child.id, 'missing', child.id] };
const second = { id: 'g', projectId: 'a', partnerAId: a.id, childIds: [deleted.id] };
const foreignFamily = { id: 'f', projectId: 'b', partnerAId: b.id, childIds: [] };
const sampleData = { families: [family, foreignFamily, second] };
let peoplePasses = 0;
let unloadUpdates = 0;
const context = vm.createContext({
    sampleData,
    validProjectById: id => projects.find(project => project.id === id && !project.deleted),
    getPeople(id)
    {
        peoplePasses++;
        return people.filter(person => person.projectId === id);
    },
    getPerson: id => people.find(person => person.id === id),
    treeDefaultPersonId: () => 'same',
    invalidateLinkedPlaceDismissals() {}
});
for (const file of ['core/project-read-model.js', 'shared/relationships.js', 'shared/project-read-providers.js'])
    vm.runInContext(read(file), context, { filename: file });
const bootstrap = read('core/bootstrap.js').split('function prototypeSessionBeforeUnload')[0];
context.updatePrototypeSessionUnloadGuard = () => { unloadUpdates++; };
vm.runInContext(bootstrap, context, { filename: 'bootstrap edit contract' });

const {
    acquireProjectReadModel, setProjectReadModelActive, disposeProjectReadModel, markPrototypeSessionEdited,
    projectPeopleIndex, projectFamilyIndex, projectRelationshipLabels, getParents, getChildren, getPartnerRelationships
} = context;
let familyPasses = 0;
const centralFamilyRecords = context.centralFamilyRecords;
context.centralFamilyRecords = () => { familyPasses++; return centralFamilyRecords(); };
let graphPasses = 0;
const buildGraph = context.buildPersonRelationshipGraph;
context.buildPersonRelationshipGraph = (...args) => { graphPasses++; return buildGraph(...args); };
setProjectReadModelActive('a');
assert.equal(peoplePasses, 0);
assert.equal(familyPasses, 0);
const handle = acquireProjectReadModel('a');
const peopleIndex = projectPeopleIndex(handle);
assert.equal(peopleIndex.rawById.get(a.id), a);
assert.equal(peopleIndex.rawById.get(deleted.id), deleted);
assert.equal(peopleIndex.eligibleById.has(deleted.id), false);
assert.equal(peopleIndex.rawById.set, undefined);
assert.equal(projectPeopleIndex(acquireProjectReadModel('a')), peopleIndex);
assert.equal(peoplePasses, 1);
assert.equal(familyPasses, 0);
assert.equal(graphPasses, 0);
const families = projectFamilyIndex(handle);
assert.deepEqual(Array.from(families.partnerFamilies(a.id)), [family, second]);
assert.deepEqual(Array.from(families.parentFamilies(child.id)), [family]);
assert.equal(families.byId.get(family.id), family);
assert.deepEqual(Array.from(getParents(child.id, families), parent => parent.id), [a.id, partner.id]);
assert.deepEqual(Array.from(getChildren(a.id, families), person => person.id), [child.id, deleted.id]);
assert.deepEqual(Array.from(getPartnerRelationships(a.id, families)), [family]);
assert.equal(familyPasses, 1);
assert.equal(graphPasses, 0);
const route = descriptor => descriptor && [descriptor.kind, descriptor.up, descriptor.down, descriptor.gender].join(' ');
const labels = projectRelationshipLabels(handle, a.id);
assert.equal(route(labels.get(child.id)), 'blood 0 1 female');
assert.equal(labels.get(a.id).kind, 'self');
assert.equal(projectRelationshipLabels(handle, a.id), labels);
assert.equal(route(projectRelationshipLabels(handle, child.id).get(a.id)), 'blood 1 0 male');
assert.equal(graphPasses, 1);

const token = handle.revisionToken(['people', 'families']);
markPrototypeSessionEdited('a', ['notes']);
assert.equal(handle.revisionToken(['people', 'families']), token);
assert.equal(projectPeopleIndex(handle), peopleIndex);
assert.equal(projectFamilyIndex(handle), families);
assert.equal(peoplePasses, 1);
family.childIds = [deleted.id, child.id];
markPrototypeSessionEdited('a', ['families', 'families']);
assert.notEqual(handle.revisionToken(['people', 'families']), token);
assert.notEqual(projectFamilyIndex(handle), families);
assert.equal(projectPeopleIndex(handle), peopleIndex);
assert.equal(familyPasses, 2);
assert.equal(route(projectRelationshipLabels(handle, a.id).get(child.id)), 'blood 0 1 female');
assert.equal(graphPasses, 2);

child.deleted = true;
markPrototypeSessionEdited('a', ['people', 'notes']);
assert.equal(projectPeopleIndex(handle).eligibleById.has(child.id), false);
child.deleted = false;
markPrototypeSessionEdited();
assert.equal(projectPeopleIndex(handle).eligibleById.has(child.id), true);
assert.equal(unloadUpdates, 1);
assert.equal(vm.runInContext('prototypeSessionEditRevision', context), 4);
assert.equal(vm.runInContext('prototypeSessionHasEdits', context), true);

const nonActive = acquireProjectReadModel('b');
assert.equal(nonActive.generation, null);
assert.equal(projectPeopleIndex(nonActive).rawById.get(b.id), b);
assert.notEqual(projectPeopleIndex(nonActive), projectPeopleIndex(nonActive));
assert.equal(projectPeopleIndex(acquireProjectReadModel('deleted')).rawById.size, 0);
assert.equal(projectPeopleIndex(acquireProjectReadModel('missing')).rawById.size, 0);
setProjectReadModelActive('b');
const liveB = acquireProjectReadModel('b');
const cachedB = projectPeopleIndex(liveB);
assert.notEqual(liveB.generation, handle.generation);
assert.equal(handle.revisionToken(['people']), null);
assert.equal(projectFamilyIndex(liveB).byId.get(foreignFamily.id), foreignFamily);
assert.equal(projectPeopleIndex(handle).rawById.get(a.id), a);
assert.equal(projectPeopleIndex(liveB), cachedB);

projects[1] = { id: 'b' };
setProjectReadModelActive('b');
assert.equal(projectPeopleIndex(liveB).rawById.size, 0);
assert.notEqual(projectPeopleIndex(acquireProjectReadModel('b')), cachedB);
assert.throws(() => context.withoutProjectReadModelRetention(() =>
{
    setProjectReadModelActive('b');
    assert.equal(acquireProjectReadModel('b').generation, null);
    throw Error('simulated rollback');
}), /simulated rollback/);
setProjectReadModelActive('b');
assert.notEqual(acquireProjectReadModel('b').generation, null);
context.currentProjectId = () => 'a';
context.icon = { import: '' };
vm.runInContext(read('shared/media-and-album-model.js'), context, { filename: 'shared/media-and-album-model.js' });

// CR-042: Album/media read provider performs one linear pass per project generation,
// eliminating O(albums * photos) scans while preserving empty/deleted/foreign/mutation parity.
setProjectReadModelActive('a');
const benchAlbums = Array.from({ length: 20 }, (_, i) => ({ id: 'alb-' + i, projectId: 'a', name: 'Album ' + i }));
const benchPhotos = Array.from({ length: 1000 }, (_, i) => ({
    id: 'ph-' + i,
    projectId: 'a',
    albumIds: i === 999 ? [] : ['alb-' + (i % 19)] // alb-19 stays empty
}));
const foreignAlbum = { id: 'alb-foreign', projectId: 'b', name: 'Foreign Album' };
const foreignPhoto = { id: 'ph-foreign', projectId: 'b', albumIds: ['alb-0', 'alb-foreign'] };
sampleData.albums = [...benchAlbums, foreignAlbum];
sampleData.media = [...benchPhotos, foreignPhoto];
let photoReadVisits = 0;
context.getProjectPhotos = projectId =>
{
    const rows = sampleData.media.filter(item => item.projectId === projectId);
    if (projectId === 'a') photoReadVisits += rows.length;
    return rows;
};
const selectedProbe = ['ph-0', 'ph-1', 'ph-19', 'ph-foreign', 'missing-photo', 'ph-0'];
const countsBefore = benchAlbums.map(alb => context.getAlbumPhotoCount(alb.id));
const previewsBefore = benchAlbums.map(alb => context.getAlbumPreviewPhoto(alb.id)?.id || null);
const membershipsBefore = benchAlbums.map(alb => context.getAlbumSelectedPhotoMembership(alb.id, selectedProbe));
assert.equal(photoReadVisits, 1000, '20 albums x 1000 photos must perform exactly 1 linear photo pass');
assert.equal(countsBefore[0], 53);
assert.equal(countsBefore[19], 0, 'empty album count is zero');
assert.equal(previewsBefore[0], 'ph-0');
assert.equal(previewsBefore[19], null, 'empty album preview is null');
assert.deepEqual({ ...membershipsBefore[0] }, { selectedPhotoCount: 5, existingCount: 2, missingCount: 3, complete: false });
assert.equal(context.getAlbumPhotoCount('alb-foreign'), 1, 'foreign album resolves under its own project');
assert.equal(context.getAlbumPreviewPhoto('alb-foreign'), null, 'foreign album is invisible under active project a');

// Mutate membership and invalidate ['media']: updated counts, previews, and partial membership reflect immediately.
benchPhotos[999].albumIds = ['alb-19'];
benchPhotos[0].albumIds = [];
markPrototypeSessionEdited('a', ['media']);
assert.equal(context.getAlbumPhotoCount('alb-19'), 1);
assert.equal(context.getAlbumPreviewPhoto('alb-19')?.id, 'ph-999');
assert.equal(context.getAlbumPhotoCount('alb-0'), 52);
assert.equal(context.getAlbumPreviewPhoto('alb-0')?.id, 'ph-114', 'without createdAt the lowest id is the automatic preview');
assert.deepEqual(
    { ...context.getAlbumSelectedPhotoMembership('alb-0', ['ph-19']) },
    { selectedPhotoCount: 1, existingCount: 1, missingCount: 0, complete: true }
);
assert.equal(photoReadVisits, 2000, 'mutation invalidation rebuilds once cleanly');

// Exercise production membership mutation paths with a warm index (no test-side invalidation).
const albumDialogs = read('modules/albums/dialogs.js');
vm.runInContext(albumDialogs.slice(albumDialogs.indexOf('function applyAlbumPickerMembership('),
    albumDialogs.indexOf('function openAddToAlbumModal('))
    + '\n' + albumDialogs.slice(albumDialogs.indexOf('function removePhotosFromAlbum('),
        albumDialogs.indexOf('function openRemovePhotosFromAlbumConfirm(')), context);
const beforeMembershipRevision = vm.runInContext('prototypeSessionEditRevision', context);
assert.equal(context.applyAlbumPickerMembership('a', ['ph-0', 'ph-1'], new Map([['alb-19', true]])), true);
assert.equal(context.getAlbumPhotoCount('alb-19'), 3);
assert.equal(context.getAlbumPreviewPhoto('alb-19')?.id, 'ph-0');
assert.equal(context.getAlbumSelectedPhotoMembership('alb-19', ['ph-0', 'ph-1']).complete, true);
assert.equal(vm.runInContext('prototypeSessionEditRevision', context), beforeMembershipRevision + 1);
assert.equal(context.applyAlbumPickerMembership('a', ['ph-0', 'ph-1'], new Map([['alb-19', true]])), true);
assert.equal(vm.runInContext('prototypeSessionEditRevision', context), beforeMembershipRevision + 1, 'no-op does not invalidate');
assert.equal(context.applyAlbumPickerMembership('a', ['ph-0', 'ph-foreign'], new Map([['alb-19', false]])), false);
assert.equal(context.applyAlbumPickerMembership('a', ['ph-0'], new Map([['alb-foreign', true]])), false);
assert.equal(context.getAlbumPhotoCount('alb-19'), 3, 'invalid batch is atomic');
// One removal path for the photo menu, Inspector and selection bar (#642, #663): foreign and
// stale IDs are ignored, other memberships stay, and one typed invalidation precedes reads.
assert.equal(context.removePhotosFromAlbum('a', ['ph-0', 'ph-1', 'ph-foreign', 'ph-missing', 'ph-0'], 'alb-19'), 2);
assert.equal(context.getAlbumPhotoCount('alb-19'), 1, 'removal invalidates album counts');
assert.equal(context.getAlbumPreviewPhoto('alb-19')?.id, 'ph-999');
assert.equal(context.removePhotosFromAlbum('a', ['ph-0'], 'alb-19'), 0, 'already removed photo is a no-op');
assert.equal(context.removePhotosFromAlbum('a', ['ph-999'], 'alb-foreign'), 0, 'foreign album is refused');
assert.equal(vm.runInContext('prototypeSessionEditRevision', context), beforeMembershipRevision + 2);
assert.deepEqual(foreignPhoto.albumIds, ['alb-0', 'alb-foreign']);
assert.equal(context.getAlbumSelectedPhotoMembership('alb-19', ['ph-0', 'ph-1']).existingCount, 0);
assert.equal(photoReadVisits, 4000, 'each real membership mutation rebuilds once');

// Album covers (#644): the automatic preview is the newest createdAt, then the lowest id; a
// custom cover wins only while it is a member photo, and every removal path clears it.
const coverAlbums = [{ id: 'cov-1', projectId: 'a', name: 'Cover one' }, { id: 'cov-2', projectId: 'a', name: 'Cover two' }];
const coverPhotos = [
    { id: 'cp-b', projectId: 'a', albumIds: ['cov-1', 'cov-2'], createdAt: '2026-05-02T10:00:00Z' },
    { id: 'cp-a', projectId: 'a', albumIds: ['cov-1'], createdAt: '2026-05-02T10:00:00Z' },
    { id: 'cp-old', projectId: 'a', albumIds: ['cov-1', 'cov-2'], createdAt: '2026-04-01T10:00:00Z' },
    { id: 'cp-foreign', projectId: 'b', albumIds: ['cov-1'], createdAt: '2026-06-01T10:00:00Z' }
];
sampleData.albums.push(...coverAlbums);
sampleData.media.push(...coverPhotos);
markPrototypeSessionEdited('a', ['media', 'albums']);
assert.equal(context.getAlbumPreviewPhoto('cov-1')?.id, 'cp-a', 'equal createdAt falls back to id ascending; foreign photos never count');
assert.equal(context.getAlbumAutomaticPreviewPhoto('cov-1')?.id, 'cp-a');
coverAlbums[0].coverPhotoId = 'cp-foreign';
markPrototypeSessionEdited('a', ['albums']);
assert.equal(context.getAlbumPreviewPhoto('cov-1')?.id, 'cp-a', 'a foreign cover falls back to automatic');
assert.equal(context.albumHasCustomCover(coverAlbums[0]), false);
assert.equal(context.setAlbumCoverPhoto('cov-1', 'cp-foreign'), false, 'a foreign photo cannot become the cover');
assert.equal(context.setAlbumCoverPhoto('cov-2', 'cp-a'), false, 'a non-member photo cannot become the cover');
assert.equal(context.setAlbumCoverPhoto('cov-1', 'cp-old'), true);
assert.equal(context.setAlbumCoverPhoto('cov-2', 'cp-old'), true, 'one photo can cover several albums');
assert.equal(context.getAlbumPreviewPhoto('cov-1')?.id, 'cp-old', 'the custom cover wins over the automatic preview');
assert.equal(context.getAlbumPreviewPhoto('cov-1', '')?.id, 'cp-a', 'an unsaved automatic choice previews the automatic photo');
assert.equal(context.getAlbumPreviewPhoto('cov-1', 'cp-b')?.id, 'cp-b', 'an unsaved choice previews without saving');
assert.equal(coverAlbums[0].coverPhotoId, 'cp-old');
assert.equal(context.removePhotosFromAlbum('a', ['cp-old'], 'cov-1'), 1);
assert.equal(Object.hasOwn(coverAlbums[0], 'coverPhotoId'), false, 'leaving the album clears that cover');
assert.equal(coverAlbums[1].coverPhotoId, 'cp-old', 'other albums keep their cover');
assert.equal(context.getAlbumPreviewPhoto('cov-1')?.id, 'cp-a');
assert.equal(context.applyAlbumPickerMembership('a', ['cp-old'], new Map([['cov-2', false]])), true);
assert.equal(Object.hasOwn(coverAlbums[1], 'coverPhotoId'), false, 'picker removal clears the cover');
assert.equal(context.getAlbumPreviewPhoto('cov-2')?.id, 'cp-b');
assert.equal(context.setAlbumCoverPhoto('cov-1', 'cp-b'), true);
assert.equal(context.clearAlbumCoversForPhotos('a', new Set(['cp-b'])), 1, 'deletion clears every matching cover');
assert.equal(context.setAlbumCoverPhoto('cov-1', ''), false, 'clearing an absent cover is a no-op');
sampleData.albums = sampleData.albums.filter(album => !coverAlbums.includes(album));
sampleData.media = sampleData.media.filter(photo => !coverPhotos.includes(photo));
markPrototypeSessionEdited('a', ['media', 'albums']);

// Source links: the read-side index matches the live helpers and follows link replacement.
vm.runInContext(read('modules/archive/archive-sources.js'), context, { filename: 'modules/archive/archive-sources.js' });
const archiveFileModel = read('modules/archive/archive-file-model.js');
const uniqueIdsStart = archiveFileModel.indexOf('function archiveUniqueIds(');
vm.runInContext(archiveFileModel.slice(uniqueIdsStart, archiveFileModel.indexOf('function restoreModalChoiceFocus(')), context);
sampleData.sourceLinks = [
    { id: 'l1', projectId: 'a', sourceId: 's1', targetType: 'person', targetId: 'same' },
    { id: 'l2', projectId: 'b', sourceId: 's1', targetType: 'person', targetId: 'same' },
    { id: 'l3', projectId: 'a', sourceId: 's2', targetType: 'person', targetId: 'same' },
    { id: 'l4', projectId: 'a', sourceId: 's1', targetType: 'file', targetId: 'f1' }
];
const linkIds = links => Array.from(links, link => link.id);
for (const sourceId of ['s1', 's2', 'missing'])
    assert.deepEqual(linkIds(context.indexedSourceLinksForSource(sourceId, 'a')), linkIds(context.sourceLinksForSource(sourceId, '', 'a')));
for (const [targetType, targetId] of [['person', 'same'], ['file', 'f1'], ['person', 'missing']])
    assert.deepEqual(Array.from(context.indexedSourceIdsForTarget(targetType, targetId, 'a')),
        Array.from(context.sourceIdsForTarget(targetType, targetId, 'a')));
const sourceLinkIndex = context.projectSourceLinkIndex('a');
assert.equal(context.projectSourceLinkIndex('a'), sourceLinkIndex, 'source links are indexed once per revision');
assert.deepEqual(linkIds(context.indexedSourceLinksForSource('s1', 'b')), ['l2'], 'other projects stay scoped');
sampleData.sourceLinks = sampleData.sourceLinks.filter(link => link.id !== 'l1');
assert.deepEqual(Array.from(context.indexedSourceIdsForTarget('person', 'same', 'a')), ['s2'], 'replaced links are re-derived');
disposeProjectReadModel();
assert.equal(acquireProjectReadModel('b').generation, null);
console.log('Read-model lazy builds, scoped memberships, typed edits, fallback and disposal passed.');


// getPerson remembers positions but always returns the current record.
{
    const source = fs.readFileSync(path.join(__dirname, '../../src/seed/sample-data.js'), 'utf8').replace(/\r\n/g, '\n');
    const start = source.indexOf('const personPositions');
    new Function('assert', `const sampleData = { people: ['a', 'b', 'c'].map(id => ({ id })) };\n`
        + source.slice(start, source.indexOf('\n}\n', start) + 3) + `
    const current = id => sampleData.people.find(person => person.id === id) || null;
    const check = () => ['a', 'b', 'c', 'd', undefined].forEach(id => assert.equal(getPerson(id), current(id)));
    check();
    sampleData.people.splice(0, 1); check();
    sampleData.people.unshift({ id: 'd' }); check();
    sampleData.people[1] = { id: 'b', edited: true }; check();
    sampleData.people = [{ id: 'c' }, { id: 'a' }]; check();
    sampleData.people = []; check();`)(assert);
}
