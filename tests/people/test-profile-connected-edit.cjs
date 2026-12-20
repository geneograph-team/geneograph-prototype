'use strict';
// Editing connected records from a People profile (#1081): editors open over the profile, saving
// draws only the profile again, and the module, history and other records stay as they were.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const slice = (text, from, to) =>
{
    const start = text.indexOf(from), end = to ? text.indexOf(to, start + from.length) : text.length;
    assert.ok(start >= 0 && end > start, `Missing source: ${from}`);
    return text.slice(start, end);
};

function run(source, assertions)
{
    // Records are copied inside the context, so deep comparisons see one set of built-ins.
    vm.runInContext('const structuredClone = value => JSON.parse(JSON.stringify(value));\n' + source + '\n' + assertions,
        vm.createContext({ assert }));
}

// Profile: every kind opens its editor in place, with no navigation.
run(slice(read('modules/people/profile.js'), 'function profileConnectedActions(', 'function renderProfileConnectedIcon('), String.raw`
const state = { activeModule: 'People', peopleView: 'profile' };
const person = { id: 'person', projectId: 'p' };
const records = {
    photos: [{ id: 'photo', record: { projectId: 'p' } }],
    archive: [{ id: 'file', record: { projectId: 'p' } }],
    sources: [{ id: 'source', record: { projectId: 'p' } }],
    notes: [{ id: 'note', record: { projectId: 'p' } }],
    places: [{ id: 'place', record: { projectId: 'p' } }, { id: 'other', record: { projectId: 'q' } }]
};
const opened = [], toasts = [];
let renders = 0, focused = null;
const button = { focus: () => { focused = 'edit'; } };
const main = { scrollTop: 0, querySelector: () => ({ querySelector: () => button }) };
const profileConnectedRecords = () => records;
const peopleText = key => key;
const i18nT = key => key;
const recordPreviewOpenLabel = kind => 'Open ' + kind;
const showToast = message => toasts.push(message);
const requestAnimationFrame = callback => callback();
const renderPeople = () =>
{
    renders += 1;
    main.scrollTop = 0;
};
const navigation = name => () => { throw new Error(name + ' must not run from Edit'); };
const render = navigation('render'), appNavigationMarkIntent = navigation('appNavigationMarkIntent');
const openAlbumsForPhoto = navigation('openAlbumsForPhoto'), openFamilyArchiveItem = navigation('openFamilyArchiveItem');
const openConnectedSource = navigation('openConnectedSource'), openCentralNoteFromContext = navigation('openCentralNoteFromContext');
const openAlbumsPhotoEditModal = options => opened.push(['photos', options.photoId, options]);
const openArchiveFileEditModal = (id, options) => opened.push(['archive', id, options]);
const openArchiveSourceModal = (id, options) => opened.push(['sources', id, options]);
const openNoteEditModal = (id, options) => opened.push(['notes', id, options]);
const openPlaceModal = (id, options) => opened.push(['places', id, { onSaved: options.completion.onComplete, completion: options.completion }]);

for (const kind of ['photos', 'archive', 'sources', 'notes'])
    assert.deepEqual(profileConnectedActions(person, kind).map(action => action.id), ['open', 'edit', 'unlink'], kind + ' offers Edit');
for (const [kind, id] of [['photos', 'photo'], ['archive', 'file'], ['sources', 'source'], ['notes', 'note']])
    profileConnectedActions(person, kind).find(action => action.id === 'edit').run({ id });
openProfileConnectedRecordEditor(person, 'places', 'place');
assert.deepEqual(opened.map(([kind, id]) => kind + ':' + id), ['photos:photo', 'archive:file', 'sources:source', 'notes:note', 'places:place']);
assert.equal(opened.find(([kind]) => kind === 'notes')[2].projectId, 'p', 'the note is read in the person project');
assert.equal(opened.find(([kind]) => kind === 'places')[2].completion.onCancel, null, 'cancelling a place does nothing');
assert.equal(state.activeModule, 'People', 'opening an editor keeps the module');
assert.equal(renders, 0, 'opening an editor draws nothing');

// Save draws the profile again, keeps its scroll and gives focus back to Edit.
for (const [kind, , options] of opened)
{
    main.scrollTop = 420;
    focused = null;
    options.onSaved({ id: 'saved' });
    assert.equal(main.scrollTop, 420, kind + ' keeps the profile scroll');
    assert.equal(focused, 'edit', kind + ' returns focus to Edit');
}
assert.equal(renders, opened.length);
assert.equal(state.activeModule, 'People');

// A profile the user has left is not drawn again.
state.activeModule = 'Places';
opened[0][2].onSaved({});
assert.equal(renders, opened.length);
state.activeModule = 'People';

// A record from another project or one no longer linked is not opened.
openProfileConnectedRecordEditor(person, 'places', 'other');
openProfileConnectedRecordEditor(person, 'photos', 'missing');
assert.equal(opened.length, 5);
assert.deepEqual(toasts, ['profile.connectedRecordUnavailable', 'profile.connectedRecordUnavailable']);
`);

// Albums: an Edit photo save from another module calls back instead of drawing Albums.
run(slice(read('modules/albums/detail.js'), 'function saveAlbumsPhotoEdit(', 'function knownPersonDateLabel('), String.raw`
const calls = [];
let photos = [];
const getPhoto = id => photos.find(photo => photo.id === id) || null;
const closeModal = () => calls.push('close');
const renderAlbums = () => calls.push('renderAlbums');
const renderAlbumsPreserveViewport = () => calls.push('renderAlbums');
const showToast = message => calls.push(message);
const albumsText = key => key;
const markBuiltInSampleFieldAuthored = () => {};
const markPrototypeSessionEdited = () => calls.push('edited');
const recordProjectActivity = () => calls.push('activity');
const unchanged = value => ({ value, changed: false });
const draft = (title, changed) => ({ title: { value: title, changed }, date: {}, dateChanged: false, placeChanged: false, caption: unchanged('') });
const photo = { id: 'photo', projectId: 'p', title: 'Before' };
photos = [photo];
let saved = [];
saveAlbumsPhotoEdit(photo, draft('After', true), {}, record => saved.push(record));
assert.equal(photo.title, 'After');
assert.deepEqual(saved, [photo]);
assert.deepEqual(calls, ['close', 'activity', 'edited', 'detail.photoUpdated'], 'Albums is not drawn');
calls.length = 0;
saveAlbumsPhotoEdit(photo, draft('After', false), {}, record => saved.push(record));
assert.deepEqual(calls, ['close'], 'an unchanged save records nothing');
assert.equal(saved.length, 1);
calls.length = 0;
saveAlbumsPhotoEdit(photo, draft('Again', true), {});
assert.deepEqual(calls, ['close', 'activity', 'edited', 'renderAlbums', 'detail.photoUpdated'], 'Albums still draws itself');
calls.length = 0;
photos = [];
saveAlbumsPhotoEdit(photo, draft('Gone', true), {}, record => saved.push(record));
assert.deepEqual(saved, [photo, null], 'a removed photo still calls back');
assert.deepEqual(calls, ['close']);
`);

// Archive: the same for Edit file.
run(slice(read('modules/archive/archive-file-model.js'), 'function saveArchiveFileEdit(', '// Rename from a file'), String.raw`
const calls = [];
let files = [];
const archiveFileById = id => files.find(file => file.id === id) || null;
const closeModal = () => calls.push('close');
const renderArchive = () => calls.push('renderArchive');
const showToast = message => calls.push(message);
const archiveText = key => key;
const markBuiltInSampleFieldAuthored = () => {};
const markPrototypeSessionEdited = () => calls.push('edited');
const recordProjectActivity = () => calls.push('activity');
const normalizeGenealogyDateInput = date => date;
const draft = name => ({ name, nameChanged: true, date: {}, dateChanged: false, description: { changed: false }, transcriptChanged: false });
const file = { id: 'file', projectId: 'p', name: 'Before' };
files = [file];
const saved = [];
saveArchiveFileEdit(file, draft('After'), {}, record => saved.push(record));
assert.equal(file.name, 'After');
assert.deepEqual(saved, [file]);
assert.deepEqual(calls, ['close', 'activity', 'edited', 'toasts.fileRenamed'], 'Archive is not drawn');
calls.length = 0;
saveArchiveFileEdit(file, draft('Again'), {});
assert.deepEqual(calls, ['close', 'activity', 'edited', 'renderArchive', 'toasts.fileRenamed'], 'Archive still draws itself');
`);

// Places: Choose on map needs the Places map, so it is offered only there.
run(slice(read('modules/places/editor.js'), 'function placeEditorCanChooseOnMap(', 'function renderPlaceEditorModal('), String.raw`
const state = { activeModule: 'People' };
assert.equal(placeEditorCanChooseOnMap(), false);
state.activeModule = 'Places';
assert.equal(placeEditorCanChooseOnMap(), true);
`);

// Notes: Edit note writes the title and body the way the Notes editor does, and nothing else.
run(slice(read('modules/notes/notes-model.js'), '// Stores a note body', 'function createRichTextQuill(')
    + slice(read('modules/notes/search-and-dialogs.js'), '// What Edit note would store'), String.raw`
const authored = [];
const textOf = delta => delta.ops.map(operation => operation.insert).join('').replace(/\n$/, '');
const plainTextFromRichTextDelta = textOf;
const normalizeRichTextDelta = delta => structuredClone(delta);
const richTextDeltasEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const markBuiltInSampleFieldAuthored = (note, field) => authored.push(field);
let transferred = null;
const transferLocalizedRichTextFormatting = () => transferred;
const delta = (insert, attributes) => ({ ops: [attributes ? { insert, attributes } : { insert }, { insert: '\n' }] });
const unchanged = value => ({ value, changed: false });
const note = () => ({
    id: 'note', projectId: 'p', title: 'Letters', body: 'Original', bodyDelta: delta('Original'), bodyFormat: 'quill-delta-v1',
    checklist: [{ id: 'c', text: 'Ask', completed: true }], entityLinks: [{ type: 'person', id: 'person' }], collectionIds: ['k']
});

// Unchanged: nothing is written.
let record = note();
let body = noteEditBodyChange(record, { delta: delta('Original'), text: 'Original', displayedDelta: delta('Original'), displayedText: 'Original' });
assert.equal(body, null);
assert.equal(saveNoteEditDraft(record, { title: unchanged('Letters'), body }), false);

// Title and text: both change, the rest of the note stays.
record = note();
const before = structuredClone(record);
body = noteEditBodyChange(record, { delta: delta('Edited', { bold: true }), text: 'Edited', displayedDelta: delta('Original'), displayedText: 'Original' });
assert.equal(saveNoteEditDraft(record, { title: { value: 'Old letters', changed: true }, body }), true);
assert.equal(record.title, 'Old letters');
assert.equal(record.body, 'Edited');
assert.deepEqual(record.bodyDelta, delta('Edited', { bold: true }));
assert.equal(record.bodyFormat, 'quill-delta-v1');
assert.deepEqual(authored, ['title', 'body']);
for (const field of ['checklist', 'entityLinks', 'collectionIds', 'id', 'projectId'])
    assert.deepEqual(record[field], before[field], field + ' is kept');

// Formatting a translated sample keeps the original text when the formatting maps exactly.
authored.length = 0;
record = note();
transferred = delta('Original', { bold: true });
body = noteEditBodyChange(record, { delta: delta('Перевод', { bold: true }), text: 'Перевод', displayedDelta: delta('Перевод'), displayedText: 'Перевод' });
saveNoteEditDraft(record, { title: unchanged('Letters'), body });
assert.equal(record.body, 'Original');
assert.deepEqual(record.bodyDelta, delta('Original', { bold: true }));
assert.deepEqual(authored, [], 'formatting keeps the sample translatable');

// When it does not map, the text as shown becomes the user's own.
transferred = null;
record = note();
body = noteEditBodyChange(record, { delta: delta('Перевод', { bold: true }), text: 'Перевод', displayedDelta: delta('Перевод'), displayedText: 'Перевод' });
saveNoteEditDraft(record, { title: unchanged('Letters'), body });
assert.equal(record.body, 'Перевод');
assert.deepEqual(authored, ['body']);

// Without rich text the body is stored as plain text, as in the Notes fallback.
record = note();
assert.equal(noteEditBodyChange(record, { delta: null, text: 'Original', displayedText: 'Original' }), null);
body = noteEditBodyChange(record, { delta: null, text: 'Plain', displayedText: 'Original' });
saveNoteEditDraft(record, { title: unchanged('Letters'), body });
assert.equal(record.body, 'Plain');
assert.equal(record.bodyDelta, null);
assert.equal(record.bodyFormat, '');
`);

console.log('Profile connected record editing passed.');
