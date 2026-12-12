'use strict';

// Shared record preview (#738): the viewer re-reads each record by project before showing
// it, so deleted and foreign records are never shown, and caller actions render escaped.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/shared/record-preview.js'), 'utf8');
const records = {
    photos: [{ id: 'ph1', projectId: 'p1', albumIds: ['al1'] }, { id: 'ph2', projectId: 'p2' }],
    archive: [{ id: 'f1', projectId: 'p1', name: 'a.docx' }, { id: 'f2', projectId: 'p2', name: 'b.pdf' }],
    notes: [{ id: 'n1', projectId: 'p1', title: 'Note' }, { id: 'n2', projectId: 'p2', title: 'Other' }],
    sources: [{ id: 's1', projectId: 'p1' }, { id: 's2', projectId: 'p2' }]
};
const scoped = kind => (id, projectId) => records[kind].find(record => record.id === id && record.projectId === projectId) || null;
const context = {
    i18nT: (key, options) => options ? `${key}:${JSON.stringify(options)}` : key,
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    icon: { openlink: '<svg data-open></svg>', unlink: '<svg data-unlink></svg>' },
    getPhoto: (id, { projectId }) => scoped('photos')(id, projectId),
    archiveFileById: scoped('archive'),
    getNote: (id, { projectId }) => scoped('notes')(id, projectId),
    archiveSourceById: scoped('sources'),
    getProjectAlbums: () => [{ id: 'al1', name: 'Album' }],
    albumDisplayField: album => album.name,
    photoDisplayTitle: photo => `Photo ${photo.id}`,
    formatPhotoDate: () => '2000',
    archiveFileDisplayField: file => file.name,
    connectedFileMeta: () => 'Document',
    noteDisplayTitle: note => note.title,
    formatProjectDate: () => '',
    archiveSourceDisplayTitle: sourceRecord => `Source ${sourceRecord.id}`,
    connectedSourceDetailMeta: () => ''
};
vm.createContext(context);
vm.runInContext(source, context);

for (const [kind, [local, foreign]] of Object.entries(records))
{
    const item = context.recordPreviewResolve(kind, local.id, 'p1');
    assert.equal(item?.id, local.id, `${kind}: a record in the project resolves`);
    assert.equal(item.record, local, `${kind}: the item carries the current record`);
    assert.equal(context.recordPreviewResolve(kind, foreign.id, 'p1'), null, `${kind}: a record from another project is refused`);
    assert.equal(context.recordPreviewResolve(kind, 'deleted', 'p1'), null, `${kind}: a deleted record is refused`);
}
assert.equal(context.recordPreviewResolve('places', 'x', 'p1'), null, 'Places are not a shared preview kind');
assert.deepEqual([...context.recordPreviewResolve('photos', 'ph1', 'p1').albumNames], ['Album']);

const markup = context.renderRecordPreviewActions([
    { id: 'open', label: 'Open "<b>"', icon: 'openlink' },
    { id: 'unlink', label: 'Remove link', icon: 'unlink' }
]);
assert.match(markup, /data-record-preview-action="open"/);
assert.match(markup, /aria-label="Open &quot;&lt;b&gt;&quot;"/, 'labels are escaped');
assert.equal((markup.match(/<button/g) || []).length, 2);
assert.equal(context.renderRecordPreviewActions([]), '');

console.log('Record preview checks passed.');
