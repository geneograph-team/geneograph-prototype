'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const state = { language: 'en' };
const note = { id: 'note', projectId: 'project', body: 'Body', bodyDelta: { ops: [{ insert: 'Body' }] }, bodyFormat: 'quill-delta-v1' };
const editor = {};
const detached = [];
let historyCleanups = 0;
const runtime = { editorElement: editor, instance: { off: (...args) => detached.push(args) },
    textChangeHandler() {}, selectionChangeHandler() {}, historyCleanup() { historyCleanups++; } };
const selectors = ['.notes-browser-pane', '#notesResizer', '.notes-editor-header', '.notes-editor-sections'];
const current = new Map();
const replacement = new Map();
for (const selector of selectors)
{
    replacement.set(selector, {});
    current.set(selector, { replaceWith: next => current.set(selector, next) });
}
const shell = { className: '', style: {} };
current.set('.notes-shell', shell);
replacement.set('.notes-shell', { className: 'new shell', style: { cssText: 'width: 100%' } });
const main = { contains: node => node === editor, querySelector: key => current.get(key), innerHTML: '' };
const context = installI18n(vm.createContext({ main, state, notesRichTextRuntime: runtime, icon: {}, connectedSourceFilterOptions() {},
    replaceSharedSearchBranch: () => false,
    replaceSharedSearchMarkup: (root, markup) => { root.innerHTML = markup; },
    document: { createElement: () => ({ content: { querySelector: key => replacement.get(key) } }) } }));
for (const file of ['shared/filter-fields.js', 'modules/notes/notes-model.js', 'modules/notes/browser.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8'), context, { filename: file });
context.rememberNotesEditorContent(note);
const instance = runtime.instance;
assert.equal(context.replaceNotesMarkup('new markup', note), true);
assert.equal(runtime.instance, instance);
assert.equal(main.innerHTML, '');
assert.equal(shell.className, 'new shell');
for (const selector of selectors) assert.equal(current.get(selector), replacement.get(selector));
assert.deepEqual(detached, []);
assert.equal(historyCleanups, 0);
assert.equal(context.notesEditorContentMatches({ ...note, projectId: 'another-project' }), false);
note.body = 'Externally replaced body';
assert.equal(context.replaceNotesMarkup('replace old editor', note), false);
assert.equal(runtime.instance, null);
assert.equal(historyCleanups, 1);
assert.equal(runtime.historyCleanup, null);
assert.equal(main.innerHTML, 'replace old editor');
assert.deepEqual(detached.map(call => call[0]), ['text-change', 'selection-change']);

// Localized Whiskerfield sample editing contract for Notes fallback & Quill (preserving formatting-only edits & undo/redo).
const readRel = rel => fs.readFileSync(path.join(__dirname, '../../src', rel), 'utf8');
const i18next = require(path.join(__dirname, '../../node_modules/i18next'));
const resources = Object.fromEntries(['en', 'ru'].map(language => [language,
    Object.fromEntries(['common', 'shared', 'sample', 'notes'].map(namespace => [namespace,
        JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales', language, namespace + '.json'), 'utf8'))]))
]));
Object.assign(resources.en.sample.notes, {
    'n-sample-fallback': { body: 'Silver' },
    'n-sample-rich': { body: 'Silver' },
    'n-english-seed': { body: 'Silver' },
    'n-partial-seed': { body: 'What the Tree says' }
});
Object.assign(resources.ru.sample.notes, {
    'n-sample-fallback': { body: 'Сильвер' },
    'n-sample-rich': { body: 'Сильвер' },
    'n-english-seed': { body: 'Сильвер' },
    'n-partial-seed': { body: 'Что указано в семейном дереве' }
});
const sampleFallbackNote = {
    id: 'n-sample-fallback',
    projectId: 'whiskerfield',
    body: 'Silver',
    bodyDelta: { ops: [{ insert: 'Silver\n' }] },
    bodyFormat: 'quill-delta-v1'
};
const sampleRichNote = {
    id: 'n-sample-rich',
    projectId: 'whiskerfield',
    body: 'Silver',
    bodyDelta: { ops: [{ insert: 'Silver\n' }] },
    bodyFormat: 'quill-delta-v1'
};
const authoredCollisionNote = {
    id: 'n-authored-collision',
    projectId: 'whiskerfield',
    body: 'Silver',
    bodyDelta: { ops: [{ insert: 'Silver\n' }] },
    bodyFormat: 'quill-delta-v1'
};
const fallbackTextarea = {
    value: '',
    hidden: true,
    scrollHeight: 40,
    style: {},
    listeners: {},
    setAttribute() {},
    removeAttribute() {},
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
};
const editorHost = { attributes: new Set(), setAttribute(k) { this.attributes.add(k); }, removeAttribute(k) { this.attributes.delete(k); } };
const toolbarEl = { querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, removeAttribute() {} };
const shellEl = { classList: { add() {}, remove() {} } };
const notesMain = {
    contains: () => false,
    querySelector(sel)
    {
        if (sel === '#notesRichTextEditor') return editorHost;
        if (sel === '#notesRichTextToolbar') return toolbarEl;
        if (sel === '#notesBodyInput') return fallbackTextarea;
        if (sel === '.notes-rich-editor-shell') return shellEl;
        return null;
    }
};
let touchCalls = 0;
let currentDelta = { ops: [{ insert: '\n' }] };
let quillHandlers = {};
let undoStack = [];
let redoStack = [];
class MockQuill
{
    constructor()
    {
        this.root = { innerHTML: '', dataset: {}, setAttribute() {}, removeAttribute() {} };
        this.getModule = () => null;
        this.history = {
            stack: { undo: undoStack, redo: redoStack },
            clear() { undoStack.length = 0; redoStack.length = 0; },
            cutoff() {},
            undo()
            {
                if (!undoStack.length) return;
                const previous = currentDelta;
                const entry = undoStack.pop();
                redoStack.push(previous);
                currentDelta = entry;
                quillHandlers['text-change']?.forEach(fn => fn(entry, previous, 'user'));
            },
            redo()
            {
                if (!redoStack.length) return;
                const previous = currentDelta;
                const entry = redoStack.pop();
                undoStack.push(previous);
                currentDelta = entry;
                quillHandlers['text-change']?.forEach(fn => fn(entry, previous, 'user'));
            }
        };
    }
    static import() { return { whitelist: null }; }
    static register() {}
    setContents(delta) { currentDelta = JSON.parse(JSON.stringify(delta)); }
    setText(text) { currentDelta = { ops: [{ insert: String(text || '') + '\n' }] }; }
    getContents() { return JSON.parse(JSON.stringify(currentDelta)); }
    getText() { return currentDelta.ops.map(op => typeof op.insert === 'string' ? op.insert : '').join(''); }
    getSelection() { return { index: 2, length: 0 }; }
    on(type, fn) { (quillHandlers[type] ||= []).push(fn); }
    off(type, fn) { quillHandlers[type] = (quillHandlers[type] || []).filter(h => h !== fn); }
}
const partialSeedNote = {
    id: 'n-partial-seed',
    projectId: 'whiskerfield',
    body: 'What the Tree says',
    bodyDelta: { ops: [{ insert: 'What the Tree says\n' }] },
    bodyFormat: 'quill-delta-v1'
};
const englishSeedNote = {
    id: 'n-english-seed',
    projectId: 'whiskerfield',
    body: 'Silver',
    bodyDelta: { ops: [{ insert: 'Silver\n' }] },
    bodyFormat: 'quill-delta-v1'
};
let formatModalOpened = 0;
let confirmFormatting;
const formatModal = {
    afterClose: null,
    querySelector: () => ({ addEventListener(type, fn) { if (type === 'click') confirmFormatting = fn; } })
};
const closeFormatModal = () =>
{
    const after = formatModal.afterClose;
    formatModal.afterClose = null;
    after?.();
};
const sampleNotes = [sampleFallbackNote, sampleRichNote, partialSeedNote, englishSeedNote];
const locNotesCtx = vm.createContext({
    console,
    Intl,
    URL,
    URLSearchParams,
    i18next,
    GENEO_I18N_RESOURCES: resources,
    state: { language: 'ru', selectedProjectId: 'whiskerfield', activeModule: 'Notes', projectOpen: true },
    sampleData: {
        projects: [{ id: 'whiskerfield', name: 'Whiskerfield Family Tree', meta: { builtInSample: true } }],
        notes: sampleNotes
    },
    currentProjectId: () => 'whiskerfield',
    getNote: id => sampleNotes.find(item => item.id === id) || null,
    touchNote: () => { touchCalls++; },
    autoSizeNoteBody() {},
    showToast() {},
    linkPastedRichTextAddresses() {},
    openModal() { formatModalOpened++; },
    closeModal: closeFormatModal,
    modalBackdrop: formatModal,
    main: notesMain,
    notesRichTextRuntime: { instance: null, noteId: '', fallbackActive: false, fallbackElement: null, historyCleanup: null, content: null },
    window: { location: { href: 'https://example.test/?lang=ru' }, Quill: MockQuill },
    history: { state: null, replaceState() {} },
    localStorage: { getItem: () => null, setItem() {} },
    document: { title: 'GeneoGraph', documentElement: { lang: 'ru' }, createElement: () => ({ style: {} }) },
    Element: class {},
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    icon: {},
    connectedSourceFilterOptions() {},
    replaceSharedSearchBranch: () => false,
    replaceSharedSearchMarkup() {},
    escapeHtml: x => String(x || ''),
    render() {}
});
locNotesCtx.globalThis = locNotesCtx;
for (const file of [
    'localization/i18n.js',
    'localization/sample-provenance.js',
    'modules/notes/notes-model.js'
])
    vm.runInContext(readRel(file), locNotesCtx, { filename: file });
const sharedActionsSrc = require('../shared/shared-actions-files.cjs').sharedActionsSource();
vm.runInContext(
    sharedActionsSrc.slice(
        sharedActionsSrc.indexOf('function richTextDeltasEqual('),
        sharedActionsSrc.indexOf('function normalizeCentralNoteTimestamp(')
    ),
    locNotesCtx,
    { filename: 'shared/shared-actions.js#richTextDelta' }
);

// Without explicit registerBuiltInSampleFieldOriginals, even p1 notes are not lazily registered.
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleFallbackNote, 'body', 'whiskerfield'), false);
locNotesCtx.registerBuiltInSampleFieldOriginals(locNotesCtx.sampleData);

// Push colliding authored note AFTER seed provenance capture.
sampleNotes.push(authoredCollisionNote);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleFallbackNote, 'body', 'whiskerfield'), true);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', authoredCollisionNote, 'body', 'whiskerfield'), false);
assert.equal(locNotesCtx.localizedNoteBodyText(authoredCollisionNote.body, 'whiskerfield', authoredCollisionNote), 'Silver');

// Seeded sample note with no translated lines does not create localizedBodySession (ordinary formatting runs directly).
const untranslatedSeedNote = {
    id: 'n-untranslated-seed',
    projectId: 'whiskerfield',
    body: 'Untranslated English text',
    bodyDelta: { ops: [{ insert: 'Untranslated English text\n' }] },
    bodyFormat: 'quill-delta-v1'
};
sampleNotes.push(untranslatedSeedNote);
locNotesCtx.registerBuiltInSampleFieldOriginals(locNotesCtx.sampleData);
locNotesCtx.initializeNotesRichTextEditor(untranslatedSeedNote);
assert.equal(locNotesCtx.notesRichTextRuntime.localizedBodySession, null, 'untranslated eligible seed skips localized session');
locNotesCtx.destroyNotesRichTextEditor();

// Fallback mode: localized display without canonical overwrite on unchanged input, intentional edit transitions to authored.
locNotesCtx.bindNotesBodyFallback(sampleFallbackNote, editorHost, false);
assert.equal(fallbackTextarea.value, 'Сильвер');
fallbackTextarea.listeners.input.at(-1)({ currentTarget: { value: 'Сильвер' } });
assert.equal(sampleFallbackNote.body, 'Silver');
assert.equal(sampleFallbackNote.bodyFormat, 'quill-delta-v1');
assert.equal(touchCalls, 0);
fallbackTextarea.listeners.input.at(-1)({ currentTarget: { value: 'Сильвер — правка' } });
assert.equal(sampleFallbackNote.body, 'Сильвер — правка');
assert.equal(sampleFallbackNote.bodyDelta, null);
assert.equal(touchCalls, 1);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleFallbackNote, 'body', 'whiskerfield'), false);
locNotesCtx.state.language = 'en';
locNotesCtx.bindNotesBodyFallback(sampleFallbackNote, editorHost, false);
assert.equal(fallbackTextarea.value, 'Сильвер — правка');

// Quill mode: localized display, no-op is ignored, formatting-only edit persists formatting on canonical Delta while keeping sample provenance, reload preserves formatting in EN & RU, content edit + undo works & stays authored.
locNotesCtx.state.language = 'ru';
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.initializeNotesRichTextEditor(sampleRichNote);
assert.equal(currentDelta.ops.map(op => op.insert).join(''), 'Сильвер\n');
assert.equal(sampleRichNote.body, 'Silver');
// True no-op text-change leaves Delta untouched and does not call touchNote:
quillHandlers['text-change'].at(-1)(currentDelta, null, 'user');
assert.equal(touchCalls, 1);
// Bold formatting-only edit keeping displayed plain text identical persists bold onto canonical Delta:
undoStack.push(JSON.parse(JSON.stringify(currentDelta)));
currentDelta = { ops: [{ insert: 'Сильвер', attributes: { bold: true } }, { insert: '\n' }] };
quillHandlers['text-change'].at(-1)(currentDelta, null, 'user');
assert.equal(sampleRichNote.body, 'Silver', 'formatting-only edit preserves canonical English text');
assert.deepEqual(
    JSON.parse(JSON.stringify(sampleRichNote.bodyDelta)),
    { ops: [{ insert: 'Silver', attributes: { bold: true } }, { insert: '\n' }] },
    'formatting-only edit persists onto canonical Delta'
);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleRichNote, 'body', 'whiskerfield'), true, 'formatting-only edit keeps sample translation eligibility');
assert.equal(touchCalls, 2);
// Reload in EN and RU preserves formatting without leaking Russian text into EN:
locNotesCtx.state.language = 'en';
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.initializeNotesRichTextEditor(sampleRichNote);
assert.deepEqual(currentDelta, { ops: [{ insert: 'Silver', attributes: { bold: true } }, { insert: '\n' }] });
locNotesCtx.state.language = 'ru';
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.initializeNotesRichTextEditor(sampleRichNote);
assert.deepEqual(currentDelta, { ops: [{ insert: 'Сильвер', attributes: { bold: true } }, { insert: '\n' }] });
// Intentional content edit transitions to authored and undo stays authored:
undoStack.push(JSON.parse(JSON.stringify(currentDelta)));
currentDelta = { ops: [{ insert: 'Сильвер текст\n' }] };
quillHandlers['text-change'].at(-1)(currentDelta, null, 'user');
assert.equal(sampleRichNote.body, 'Сильвер текст');
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleRichNote, 'body', 'whiskerfield'), false);
assert.equal(touchCalls, 3);
locNotesCtx.notesRichTextRuntime.instance.history.undo();
assert.equal(sampleRichNote.body, 'Сильвер');
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', sampleRichNote, 'body', 'whiskerfield'), false, 'undo does not re-enable auto-translation');

// Format-only edits, equivalent operation segmentation, and partial translated ranges.
const userDelta = next =>
{
    const previous = JSON.parse(JSON.stringify(currentDelta));
    undoStack.push(previous);
    redoStack.length = 0;
    currentDelta = next;
    quillHandlers['text-change'].at(-1)(next, previous, 'user');
};
const plain = delta => delta.ops.map(op => op.insert).join('');
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.state.language = 'en';
locNotesCtx.initializeNotesRichTextEditor(englishSeedNote);
const beforeNoOp = touchCalls;
const oldEnglishDelta = englishSeedNote.bodyDelta;
userDelta({ ops: [{ insert: 'Sil' }, { insert: 'ver\n' }] });
assert.equal(touchCalls, beforeNoOp);
assert.equal(englishSeedNote.bodyDelta, oldEnglishDelta, 'equivalent segmentation is a true no-op');
userDelta({ ops: [{ insert: 'Silver', attributes: { bold: true } }, { insert: '\n' }] });
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', englishSeedNote, 'body', 'whiskerfield'), true);
assert.equal(englishSeedNote.body, 'Silver');
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.state.language = 'ru';
locNotesCtx.initializeNotesRichTextEditor(englishSeedNote);
assert.equal(plain(currentDelta), 'Сильвер\n');
assert.equal(currentDelta.ops[0].attributes.bold, true);
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.state.language = 'en';
locNotesCtx.initializeNotesRichTextEditor(englishSeedNote);
userDelta({ ops: [{ insert: 'S', attributes: { italic: true } }, { insert: 'ilver\n' }] });
locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.state.language = 'ru';
locNotesCtx.initializeNotesRichTextEditor(englishSeedNote);
assert.equal(plain(currentDelta), 'Silver\n', 'mixed original line stays original instead of misplacing formatting');
assert.equal(currentDelta.ops[0].attributes.italic, true);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', englishSeedNote, 'body', 'whiskerfield'), true);

locNotesCtx.destroyNotesRichTextEditor();
locNotesCtx.initializeNotesRichTextEditor(partialSeedNote);
const translated = plain(currentDelta).slice(0, -1);
assert.notEqual(translated, partialSeedNote.body);
const wholeLine = { ops: [{ insert: translated, attributes: { bold: true } }, { insert: '\n' }] };
userDelta(wholeLine);
const afterWholeLine = touchCalls;
locNotesCtx.notesRichTextRuntime.instance.history.undo();
assert.equal(partialSeedNote.bodyDelta.ops[0].attributes, undefined, 'whole-line formatting undo saves canonical format');
locNotesCtx.notesRichTextRuntime.instance.history.redo();
assert.equal(partialSeedNote.bodyDelta.ops[0].attributes.bold, true, 'whole-line redo saves canonical format');
assert.equal(touchCalls, afterWholeLine + 2);
const beforePartial = touchCalls;
const canonicalBeforePartial = partialSeedNote.bodyDelta;
const partial = { ops: [
    { insert: translated.slice(0, 1), attributes: { bold: true } },
    { insert: translated.slice(1, 2), attributes: { bold: true, italic: true } },
    { insert: translated.slice(2), attributes: { bold: true } },
    { insert: '\n' }
] };
userDelta(partial);
assert.equal(formatModalOpened, 1);
assert.equal(partialSeedNote.bodyDelta, canonicalBeforePartial, 'pending choice does not modify canonical Delta');
assert.equal(touchCalls, beforePartial);
closeFormatModal();
assert.deepEqual(currentDelta, wholeLine, 'cancel restores the exact previous editor formatting');
assert.equal(partialSeedNote.body, 'What the Tree says');
assert.equal(partialSeedNote.bodyDelta, canonicalBeforePartial);
assert.equal(touchCalls, beforePartial);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', partialSeedNote, 'body', 'whiskerfield'), true);
userDelta(partial);
assert.equal(formatModalOpened, 2);
confirmFormatting();
assert.equal(partialSeedNote.body, translated, 'only explicit confirmation adopts the displayed translation');
assert.deepEqual(JSON.parse(JSON.stringify(partialSeedNote.bodyDelta)), partial);
assert.equal(touchCalls, beforePartial + 1);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', partialSeedNote, 'body', 'whiskerfield'), false);
locNotesCtx.notesRichTextRuntime.instance.history.undo();
assert.equal(partialSeedNote.body, translated);
assert.equal(locNotesCtx.isUnchangedBuiltInSampleField('note', partialSeedNote, 'body', 'whiskerfield'), false);

// Notes titles, checklist items and collection names resolve through record provenance:
// unchanged sample fields follow the UI language, authored text stays verbatim, and
// editor sessions keep the canonical value until the person really changes it.
{
    const enSample = JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales/en/sample.json'), 'utf8'));
    const ruSample = JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales/ru/sample.json'), 'utf8'));
    const noteId = 'wf-note-mum-born', itemId = 'wf-note-mum-born-check-1', collectionId = 'wf-note-col-sources';
    const enNote = enSample.notes[noteId], ruNote = ruSample.notes[noteId];
    const item = { id: itemId, text: enNote.checklist[itemId].text, done: false };
    const seedNote = { id: noteId, projectId: 'whiskerfield', title: enNote.title, body: '', checklist: [item] };
    const collection = { id: collectionId, projectId: 'whiskerfield', ...enSample.noteCollections[collectionId] };
    // Authored note in another project whose title collides with the sample/UI text.
    const authored = { id: 'authored', projectId: 'p2', title: enNote.title, body: '', checklist: [{ id: itemId, text: item.text }] };
    const titleState = { language: 'ru' };
    const ctx = installI18n(vm.createContext({ console, Intl, state: titleState,
        sampleData: { projects: [{ id: 'whiskerfield', meta: { builtInSample: true } }, { id: 'p2' }],
            notes: [seedNote, authored], noteCollections: [collection] },
        currentProjectId: () => 'whiskerfield', icon: {}, connectedSourceFilterOptions() {} }));
    vm.runInContext(readRel('modules/notes/notes-model.js'), ctx, { filename: 'notes-model.js' });
    ctx.registerBuiltInSampleFieldOriginals(ctx.sampleData);

    assert.equal(ctx.noteDisplayTitle(seedNote), ruNote.title);
    assert.equal(ctx.noteChecklistItemDisplayText(seedNote, item), ruNote.checklist[itemId].text);
    assert.equal(ctx.noteCollectionDisplayName(collection), ruSample.noteCollections[collectionId].name);
    assert.equal(ctx.noteDisplayTitle(authored), enNote.title);
    assert.equal(ctx.noteChecklistItemDisplayText(authored, authored.checklist[0]), item.text);
    assert.equal(ctx.noteDisplayTitle({ id: 'blank', projectId: 'p2', title: '' }), 'Заметка без названия');
    titleState.language = 'en';
    assert.equal(ctx.noteDisplayTitle(seedNote), enNote.title);
    titleState.language = 'ru';

    // No-op blur keeps the canonical title; a real edit (even to the English original) is authored.
    const clean = text => String(text ?? '').trim();
    const session = ctx.createLocalizedFieldSession('note', seedNote, 'title', { projectId: 'whiskerfield' });
    assert.deepEqual({ ...ctx.resolveLocalizedFieldSession(' ' + ruNote.title + ' ', session, { clean }) },
        { value: enNote.title, changed: false });
    const edited = ctx.resolveLocalizedFieldSession(enNote.title, session, { clean });
    assert.equal(edited.changed, true);
    seedNote.title = edited.value;
    ctx.markBuiltInSampleFieldAuthored(seedNote, 'title');
    assert.equal(ctx.noteDisplayTitle(seedNote), enNote.title);
    // Checklist edits are tracked per item, so other sample fields keep translating.
    item.text = 'Мой пункт';
    assert.equal(ctx.noteChecklistItemDisplayText(seedNote, item), 'Мой пункт');
    assert.equal(ctx.noteCollectionDisplayName(collection), ruSample.noteCollections[collectionId].name);
}

console.log('Notes compatible editor, canonical format persistence and localized formatting choice, title, checklist and collection provenance passed.');
