/* Phase 1 i18next localization foundation & authored-content boundary tests (#555). */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const i18next = require(path.join(root, 'node_modules/i18next'));

function loadJsonResources()
{
    const localesRoot = path.join(root, 'locales');
    const resources = {};
    for (const lang of fs.readdirSync(localesRoot))
    {
        const dir = path.join(localesRoot, lang);
        if (!fs.statSync(dir).isDirectory()) continue;
        resources[lang] = {};
        for (const file of fs.readdirSync(dir))
        {
            if (!file.endsWith('.json')) continue;
            resources[lang][file.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        }
    }
    return resources;
}

const storage = new Map();
const sandbox = vm.createContext({
    console,
    Intl,
    URL,
    URLSearchParams,
    i18next,
    GENEO_I18N_RESOURCES: loadJsonResources(),
    window: { location: { href: 'https://example.test/?lang=ru' } },
    navigator: { language: 'en-GB' },
    history: { state: null, replaceState: (_state, _title, href) => { sandbox.window.location.href = href; } },
    localStorage: {
        getItem: key => storage.has(key) ? storage.get(key) : null,
        setItem: (key, val) => storage.set(key, String(val))
    },
    document: { title: 'GeneoGraph - Interactive demo', documentElement: { lang: 'en' } },
    Element: class {},
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    state: { language: 'en', selectedProjectId: 'whiskerfield', projectOpen: false },
    sampleData: {
        projects: [
            { id: 'whiskerfield', name: 'Whiskerfield Family Tree', meta: { builtInSample: true } },
            { id: 'p-user', name: 'User Research' }
        ]
    },
    currentProjectId: () => sandbox.state.selectedProjectId,
    render: () => {},
    trackUsageEvent: () => {},
    escapeHtml: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
});
sandbox.globalThis = sandbox;

// Load i18n foundation, sample provenance and person-name-helpers in real script order.
const scripts = [
    'src/localization/i18n.js',
    'src/localization/sample-provenance.js',
    'src/shared/person-name-helpers.js'
];
for (const rel of scripts)
    vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), sandbox, { filename: rel });

// 1. The adapter does not read or write a parallel preference. The application's
// actual state initialization (initialLanguage) resolves URL/storage once.
assert.equal(vm.runInContext('geneoI18nInstance.language', sandbox), 'en');
assert.equal(storage.size, 0);
function initializeLanguage(href, stored, obsolete)
{
    storage.clear();
    if (stored != null) storage.set('geneograph.language', stored);
    if (obsolete != null) storage.set('geneograph-language', obsolete);
    sandbox.window.location.href = href;
    sandbox.state.language = sandbox.initialLanguage();
    assert.equal(vm.runInContext('geneoI18nInstance.language', sandbox), sandbox.state.language);
    assert.equal(storage.get('geneograph-language'), obsolete ?? undefined, 'unused adapter key is not written');
    return sandbox.state.language;
}
assert.equal(initializeLanguage('https://example.test/?lang=ru&keep=1#anchor', 'en', 'en'), 'ru');
assert.equal(storage.get('geneograph.language'), 'ru');
assert.equal(sandbox.window.location.href, 'https://example.test/?keep=1#anchor');
assert.equal(initializeLanguage('https://example.test/', 'ru', 'en'), 'ru');
assert.equal(initializeLanguage('https://example.test/?lang=xx', 'ru', 'en'), 'ru');
assert.equal(sandbox.window.location.href, 'https://example.test/?lang=xx');
for (const [browser, expected] of [['en-US', 'en'], ['ru-RU', 'ru'], ['ru', 'ru'], ['uk-UA', 'uk'], ['de-DE', 'en']])
{
    sandbox.navigator.language = browser;
    assert.equal(initializeLanguage('https://example.test/', null, 'ru'), expected, `First visit in a ${browser} browser`);
    assert.equal(storage.has('geneograph.language'), false, 'A detected language is not stored as a choice');
}
sandbox.navigator.language = 'ru-RU';
assert.equal(initializeLanguage('https://example.test/', 'en'), 'en', 'A saved choice wins over the browser');
assert.equal(initializeLanguage('https://example.test/?lang=uk', null), 'uk', 'The address wins over the browser');
// Blocked browser storage neither stops startup nor a language change.
const availableStorage = sandbox.localStorage;
const blockStorage = () => { throw new Error('Storage blocked'); };
sandbox.localStorage = { getItem: blockStorage, setItem: blockStorage };
sandbox.navigator.language = 'ru-RU';
assert.equal(initializeLanguage('https://example.test/', null), 'ru');
assert.equal(initializeLanguage('https://example.test/?lang=en', null), 'en');
sandbox.setLanguage('ru', false);
assert.equal(sandbox.state.language, 'ru');
sandbox.localStorage = availableStorage;
sandbox.navigator.language = 'en-GB';
assert.equal(initializeLanguage('https://example.test/', 'invalid', 'ru'), 'en');
assert.equal(initializeLanguage('https://example.test/?lang=en', 'ru', 'ru'), 'en');
assert.equal(storage.get('geneograph.language'), 'en');
assert.equal(initializeLanguage('https://example.test/?lang=ru', 'en', 'en'), 'ru');

// 2. Semantic key lookup, interpolation, English fallback, and XSS-safe HTML escaping.
sandbox.setLanguage('en', false);
assert.equal(storage.get('geneograph.language'), 'en');
assert.equal(vm.runInContext('geneoI18nInstance.language', sandbox), 'en');
assert.equal(sandbox.i18nT('settings:modal.title'), 'Global settings');
assert.equal(sandbox.i18nT('settings:about.developmentBuild', { revision: 'abc1234' }), 'Development build (abc1234)');

sandbox.setLanguage('ru', false);
assert.equal(storage.get('geneograph.language'), 'ru');
assert.equal(storage.get('geneograph-language'), 'en');
assert.equal(sandbox.i18nLanguage(), 'ru');
assert.equal(vm.runInContext('geneoI18nInstance.language', sandbox), 'ru');
assert.equal(sandbox.i18nT('settings:modal.title'), 'Общие настройки');
assert.equal(sandbox.i18nT('projects:gedcom.errors.emptyFile'), 'Этот файл пуст. Выберите другой файл GEDCOM.');
assert.equal(sandbox.i18nT('projects:gedcom.errors.emptyFile', { lng: 'en' }), 'This file is empty. Choose another GEDCOM file.');
assert.equal(sandbox.i18nT('settings:about.developmentBuild', { revision: 'abc1234' }), 'Сборка для разработки (abc1234)');

// Missing key in RU falls back to EN cleanly.
sandbox.i18nRegisterResources('en', 'settings', { testOnlyFallback: 'English fallback text' });
assert.equal(sandbox.i18nT('settings:testOnlyFallback'), 'English fallback text');

// Missing-localization diagnostics: one report per key and language, none for probes.
const missingWarnings = [];
const hostWarn = sandbox.console?.warn;
if (sandbox.console) sandbox.console.warn = message => missingWarnings.push(message);
sandbox.i18nT('settings:testOnlyFallback');
assert.equal(sandbox.i18nT('settings:testOnlyMissingEverywhere'), 'testOnlyMissingEverywhere');
sandbox.i18nT('settings:testOnlyMissingEverywhere');
assert.equal(sandbox.i18nExists('settings:testOnlyProbe'), false);
assert.equal(sandbox.i18nExists('settings:modal.title'), true);
const missingReport = vm.runInContext('i18nMissingTranslations().map(entry => entry.language + " " + entry.kind + " " + entry.key)', sandbox);
assert.deepEqual([...missingReport], ['ru fallback settings:testOnlyFallback', 'ru missing settings:testOnlyMissingEverywhere']);
if (sandbox.console)
{
    // The fallback key was already reported by its first lookup above.
    assert.deepEqual(missingWarnings, ['Missing catalog key: settings:testOnlyMissingEverywhere']);
    sandbox.console.warn = hostWarn;
}

// Safe interpolation: raw text preserved for non-HTML sinks, HTML sinks escape explicitly.
const xss = '<script>alert("x")</script>';
const rawInterpolated = sandbox.i18nT('settings:about.developmentBuild', { revision: xss });
assert.ok(rawInterpolated.includes(xss), 'raw i18nT preserves text for plain-text/canvas/toast sinks');
assert.ok(!sandbox.escapeHtml(rawInterpolated).includes('<script>'), 'HTML templates escape interpolated values safely');

// 3. CLDR plurals for EN, RU, and an unshipped Polish (pl) test locale.
sandbox.setLanguage('en', false);
assert.equal(sandbox.i18nT('common:counts.item', { count: 1 }), '1 item');
assert.equal(sandbox.i18nT('common:counts.item', { count: 2 }), '2 items');
assert.equal(sandbox.i18nT('common:counts.item', { count: 5 }), '5 items');

sandbox.setLanguage('ru', false);
assert.equal(sandbox.i18nT('common:counts.item', { count: 1 }), '1 элемент');
assert.equal(sandbox.i18nT('common:counts.item', { count: 2 }), '2 элемента');
assert.equal(sandbox.i18nT('common:counts.item', { count: 5 }), '5 элементов');
assert.equal(sandbox.i18nT('common:counts.item', { count: 11 }), '11 элементов');
assert.equal(sandbox.i18nT('common:counts.item', { count: 21 }), '21 элемент');

sandbox.i18nRegisterResources('pl', 'common', {
    counts: {
        item_one: '{{count}} element',
        item_few: '{{count}} elementy',
        item_many: '{{count}} elementów',
        item_other: '{{count}} elementu'
    }
});
assert.equal(sandbox.i18nT('common:counts.item', { count: 1, lng: 'pl' }), '1 element');
assert.equal(sandbox.i18nT('common:counts.item', { count: 2, lng: 'pl' }), '2 elementy');
assert.equal(sandbox.i18nT('common:counts.item', { count: 5, lng: 'pl' }), '5 elementów');
assert.equal(sandbox.i18nT('common:counts.item', { count: 22, lng: 'pl' }), '22 elementy');

// 5. Non-negotiable authored-content boundary invariants.
sandbox.setLanguage('ru', false);
// Inside built-in Whiskerfield (whiskerfield, meta.builtInSample === true): sample data localizes.
sandbox.state.selectedProjectId = 'whiskerfield';
assert.equal(sandbox.isBuiltInSampleProject(), true);

// A project ID alone cannot authorize sample translations, even with an active sample.
const originalProject = sandbox.sampleData.projects[0];
sandbox.sampleData.projects[0] = { id: 'whiskerfield', name: 'Whiskerfield Family Tree' };
assert.equal(sandbox.isBuiltInSampleProject(), false);
sandbox.sampleData.projects = [sandbox.sampleData.projects[1]];
assert.equal(sandbox.isBuiltInSampleProject('whiskerfield'), false);
sandbox.sampleData.projects.unshift(originalProject);
assert.equal(sandbox.isBuiltInSampleProject(), true);

// Outside Whiskerfield (user project p-user): NEVER translate authored/imported research content!
sandbox.state.selectedProjectId = 'p-user';
assert.equal(sandbox.isBuiltInSampleProject(), false);
assert.equal(sandbox.localizedNoteBodyText('Silver Whiskerfield\nArchive'), 'Silver Whiskerfield\nArchive', 'non-sample note body is never translated');

const nonSamplePerson = { projectId: 'p-user', names: { first: 'Silver', last: 'Whiskerfield' } };
const haystack = sandbox.personSearchHaystack(nonSamplePerson);
assert.ok(haystack.includes('silver whiskerfield'), 'non-sample search preserves canonical name');
assert.ok(!haystack.includes('сильвер'), 'non-sample search does not leak Whiskerfield RU translation');

// 6. Verify non-sample search results.
// Performance comparisons use the existing matched Diagnostics protocol, not a time gate.
for (let i = 0; i < 1000; i++)
{
    const haystack = sandbox.personSearchHaystack({ projectId: 'p-user', names: { first: 'Person' + i, last: 'Surname' + i } });
    assert.equal(haystack, `person${i} surname${i} person${i} surname${i}`);
}

// 7. Record-picker captions: preserve authored values even inside the sample project.
sandbox.sampleData.notes = [
    { id: 'wf-note-mum-born', projectId: 'whiskerfield', title: 'Where was Mum born?' },
    { id: 'user-note', projectId: 'p-user', title: 'Archive' }
];
sandbox.sampleData.people = [
    { id: 'wf-silver', projectId: 'whiskerfield', names: { first: 'Silver', last: 'Whiskerfield' } }
];
sandbox.sampleData.places = [
    { id: 'wf-place-pawford', projectId: 'whiskerfield', name: 'Pawford, North Yorkshire, England' }
];
sandbox.sampleData.sources = [
    { id: 'wf-source-archive', projectId: 'whiskerfield', title: 'Pawford County Archive — registers' }
];
sandbox.sampleData.media = [
    { id: 'wf-photo-silver-portrait', projectId: 'whiskerfield', title: 'Silver portrait', filename: 'original.jpg' }
];
sandbox.registerBuiltInSampleFieldOriginals(sandbox.sampleData);
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/resource-picker-records.js'), 'utf8'), sandbox);
const seedNote = sandbox.sampleData.notes[0];
const userNote = sandbox.sampleData.notes[1];
const label = record => sandbox.rpRecordPickerLabel('note', record);
sandbox.state.selectedProjectId = 'whiskerfield';
const localizedSeedTitle = sandbox.i18nT('sample:notes.wf-note-mum-born.title');
assert.equal(label(seedNote), localizedSeedTitle);
assert.equal(label({ ...seedNote, id: 'new-note', title: 'Silver Whiskerfield' }), 'Silver Whiskerfield');
assert.equal(label({ ...seedNote, title: 'Archive' }), 'Archive');
assert.equal(label({ ...seedNote, projectId: 'p-user' }), seedNote.title);
assert.equal(label(userNote), 'Archive');
const seedPhoto = sandbox.sampleData.media[0];
assert.equal(sandbox.rpRecordPickerLabel('photo', seedPhoto), sandbox.i18nT('sample:photos.wf-photo-silver-portrait.title'));
assert.equal(sandbox.rpRecordPickerLabel('photo', { ...seedPhoto, title: '', filename: seedPhoto.title }), seedPhoto.title);
sandbox.sampleData.projects[0] = { id: 'whiskerfield' };
assert.equal(label(seedNote), seedNote.title);
sandbox.sampleData.projects[0] = originalProject;
sandbox.state.selectedProjectId = 'p-user';
sandbox.validProjectById = id => sandbox.sampleData.projects.find(project => project.id === id);
sandbox.openResourcePicker = adapter => adapter;
const namedSubtitle = sandbox.i18nT('shared:recordPicker.linkNotesToNamed', { name: label(userNote) });
assert.equal(namedSubtitle, 'Свяжите существующие заметки с «Archive».');
const picker = sandbox.rpOpenNotePicker({ projectId: 'p-user', subtitle: namedSubtitle, onSave() {} });
assert.equal(picker.subtitle, namedSubtitle);
assert.equal(picker.name(userNote), 'Archive');
assert.equal(sandbox.rpOpenNotePicker({ projectId: 'p-user', targetLabel: 'Archive', onSave() {} }).subtitle, 'Archive');
const addOnlyPicker = sandbox.rpOpenNotePicker({ projectId: 'p-user', alreadyAddedNoteIds: [userNote.id], onSave() {} });
assert.equal([...addOnlyPicker.alreadyAddedIds].join(), userNote.id);
assert.equal([...addOnlyPicker.existingIds].length, 0, 'Notes already on a canvas are not part of the selection');
sandbox.sourceTargetRecord = () => userNote;
sandbox.sourceIdsForTarget = () => [];
assert.equal(sandbox.rpOpenSourcePicker({ projectId: 'p-user', targetType: 'note', targetId: userNote.id }).subtitle, 'Archive');
assert.equal(sandbox.rpOpenSourcePicker({ projectId: 'p-user', draftSourceIds: [], onDraftSave() {}, subtitle: namedSubtitle }).subtitle, namedSubtitle);
sandbox.getNote = () => userNote;
assert.equal(sandbox.rpOpenPlacePicker({ projectId: 'p-user', noteId: userNote.id }).subtitle, 'Archive');
assert.equal(sandbox.rpOpenPlacePicker({ projectId: 'p-user', linkContext: { projectId: 'p-user', subtitle: namedSubtitle } }).subtitle, namedSubtitle);
assert.equal(sandbox.i18nT('shared:mediaPicker.untitledFile'), "Без названия");
assert.equal(sandbox.i18nT('shared:recordPicker.linkNotesToFiles', { count: 2 }), 'Свяжите существующие заметки с 2 выбранными файлами.');
assert.equal(sandbox.i18nT('shared:recordPicker.linkNotesToFiles', { count: 5 }), 'Свяжите существующие заметки с 5 выбранными файлами.');
const unsafeName = '<img src=x onerror=alert(1)> & Archive';
const unsafeSubtitle = sandbox.i18nT('shared:recordPicker.linkNotesToNamed', { name: unsafeName });
assert.ok(unsafeSubtitle.includes(unsafeName));
assert.ok(!sandbox.escapeHtml(unsafeSubtitle).includes('<img'));
sandbox.setLanguage('en', false);
assert.equal(sandbox.i18nT('shared:recordPicker.linkNotesToNamed', { name: label(userNote) }), 'Link existing notes to “Archive”.');
assert.equal(sandbox.i18nT('shared:recordPicker.linkNotesToFiles', { count: 1 }), 'Link existing notes to 1 selected file.');
assert.equal(sandbox.i18nT('shared:recordPicker.linkNotesToFiles', { count: 2 }), 'Link existing notes to 2 selected files.');
assert.equal(label(seedNote), seedNote.title);

// 8. CR-039: Shared filter option labels protect authored values (e.g. surname "Archive")
// in Russian while localizing static UI options and tagged sentinel options.
sandbox.setLanguage('ru', false);
sandbox.icon = { ...(sandbox.icon || {}), search: '', chevron: '', check: '', close: '', info: '' };
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/filter-fields.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/filter-interactions.js'), 'utf8'), sandbox);
const surnameDef = {
    key: 'surnames',
    label: 'Surname',
    control: 'combobox',
    multiple: true,
    getOptions: () => [{ value: 'Archive', label: 'Archive', count: 3 }]
};
assert.equal(sandbox.sharedFilterOptionLabel(surnameDef, 'Archive'), 'Archive');
// Sample labels use the same record/field snapshot as picker captions.
sandbox.state.selectedProjectId = 'whiskerfield';
const seedPerson = sandbox.sampleData.people[0];
const seedPlace = sandbox.sampleData.places[0];
const seedSource = sandbox.sampleData.sources[0];
const filterLabel = (recordKind, records, label, nameField) => sandbox.sharedFilterOptionLabel({
    getOptions: () => [{ value: 'sample', label, recordKind, records, nameField }]
}, 'sample');
assert.equal(filterLabel('person', [seedPerson], 'Silver Whiskerfield'), 'Сильвер Вискерфильд');
assert.equal(filterLabel('person', [{ ...seedPerson, id: 'new-person' }], 'Silver Whiskerfield'), 'Silver Whiskerfield');
assert.equal(filterLabel('person', [{ ...seedPerson, names: { first: 'Archive' } }], 'Archive'), 'Archive');
const seedSurname = sandbox.rpRecordPickerLabel('person', seedPerson, 'last');
assert.equal(filterLabel('person', [seedPerson], 'Whiskerfield', 'last'), seedSurname);
assert.equal(filterLabel('person', [seedPerson, { ...seedPerson, id: 'new-person' }], 'Whiskerfield', 'last'), 'Whiskerfield');
assert.equal(filterLabel('place', [seedPlace], seedPlace.name), sandbox.rpRecordPickerLabel('place', seedPlace));
assert.equal(filterLabel('place', [{ ...seedPlace, name: 'Archive' }], 'Archive'), 'Archive');
assert.equal(filterLabel('source', [seedSource], seedSource.title), sandbox.i18nT('sample:sources.wf-source-archive.title'));
assert.equal(filterLabel('source', [{ ...seedSource, id: 'new-source' }], seedSource.title), seedSource.title);
assert.equal(filterLabel('source', [{ ...seedSource, id: 'fake-source', title: 'Archive' }], 'Archive'), 'Archive');
assert.equal(filterLabel('source', [{ ...seedSource, projectId: 'p-user' }], seedSource.title), seedSource.title);
assert.equal(filterLabel('source', [seedSource], 'Different field'), 'Different field');
assert.ok(!sandbox.personSearchHaystack({ ...seedPerson, id: 'new-person' }).includes('сильвер'));
assert.ok(sandbox.personSearchHaystack(seedPerson).includes('сильвер'));
sandbox.sampleData.projects[0] = { id: 'whiskerfield' };
assert.equal(filterLabel('person', [seedPerson], 'Silver Whiskerfield'), 'Silver Whiskerfield');
sandbox.sampleData.projects[0] = originalProject;
sandbox.state.selectedProjectId = 'p-user';
const mixedPlaceDef = {
    key: 'birthPlaceIds',
    label: 'Birth place',
    control: 'combobox',
    multiple: true,
    getOptions: () => [
        { value: '__unknown__', label: 'Unknown birth place', count: 1 },
        { value: 'p-arch', label: 'Archive', count: 2 }
    ]
};
assert.equal(sandbox.sharedFilterOptionLabel(mixedPlaceDef, 'p-arch'), 'Archive');
// Interface options carry display text from their owner; the shared field shows it as supplied.
assert.equal(sandbox.sharedFilterOptionLabel(mixedPlaceDef, '__unknown__'), 'Unknown birth place');
const livingDef = {
    key: 'living',
    label: 'Living status',
    control: 'select',
    defaultValue: 'Any',
    options: [
        { value: 'Any', label: 'Any' },
        { value: 'Living', label: 'Living' }
    ]
};
assert.equal(sandbox.sharedFilterOptionLabel(livingDef, 'Living'), 'Living');

// Verify rendered listbox/tokens carry data-user-content and authored search excludes RU "Архив".
{
    function makeEl(tag = 'div')
    {
        const listeners = {};
        const attrs = {};
        const el = {
            tagName: tag.toUpperCase(),
            nodeType: 1,
            hidden: false,
            value: '',
            innerHTML: '',
            textContent: '',
            style: {},
            dataset: {},
            attributes: [],
            listeners,
            children: [],
            parentNode: null,
            parentElement: null,
            classList: {
                _set: new Set(),
                add(...c) { c.forEach(x => this._set.add(x)); },
                remove(...c) { c.forEach(x => this._set.delete(x)); },
                toggle(c, f) { if (f) this._set.add(c); else this._set.delete(c); },
                contains(c) { return this._set.has(c); }
            },
            setAttribute(k, v) { attrs[k] = String(v); },
            getAttribute(k) { return attrs[k] ?? null; },
            hasAttribute(k) { return Object.hasOwn(attrs, k); },
            removeAttribute(k) { delete attrs[k]; },
            addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
            focus() {},
            scrollIntoView() {},
            contains(other) { return other === el || this.children.includes(other); },
            getBoundingClientRect: () => ({ left: 0, right: 120, top: 40, bottom: 70, width: 120, height: 30 }),
            querySelector(sel)
            {
                if (sel === '[data-shared-filter-input]') return inputEl;
                if (sel === '[data-shared-filter-toggle]') return toggleEl;
                if (sel === '[data-shared-filter-listbox]') return listboxEl;
                if (sel === '[data-shared-filter-selected]') return selectedEl;
                if (sel === '[data-shared-filter-status]') return statusEl;
                if (sel === '.shared-filter-combobox-input') return inputWrap;
                return null;
            },
            querySelectorAll(sel)
            {
                if (sel === '[data-shared-filter-combobox]') return [comboboxEl];
                return [];
            },
            closest(sel) { return sel === '.shared-filter-combobox' || sel === '.shared-filter-combobox.is-open' ? (comboboxEl.classList.contains('is-open') ? comboboxEl : null) : null; }
        };
        return el;
    }
    const comboboxEl = makeEl('div');
    comboboxEl.dataset.sharedFilterCombobox = 'surnames';
    const inputWrap = makeEl('div');
    const inputEl = makeEl('input');
    const toggleEl = makeEl('button');
    const listboxEl = makeEl('div');
    const selectedEl = makeEl('div');
    const statusEl = makeEl('span');
    comboboxEl.children = [inputWrap, inputEl, toggleEl, listboxEl, selectedEl, statusEl];
    const rootEl = {
        dataset: { sharedFilterRoot: 'p' },
        dispatchEvent() {},
        closest: () => null,
        querySelector(sel)
        {
            if (sel === '[data-shared-filter-combobox="surnames"]') return comboboxEl;
            return null;
        },
        querySelectorAll(sel)
        {
            if (sel === '[data-shared-filter-root]') return [rootEl];
            if (sel === '[data-shared-filter-combobox]') return [comboboxEl];
            return [];
        }
    };
    listboxEl.id = 'lb';
    const prevDoc = sandbox.document;
    const prevWin = sandbox.window;
    const prevSetLang = sandbox.HTMLElement;
    sandbox.HTMLElement = class {};
    sandbox.CustomEvent = class { constructor(type, detail) { this.type = type; this.detail = detail; } };
    sandbox.Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
    sandbox.document = { ...prevDoc, addEventListener() {}, removeEventListener() {}, activeElement: inputEl };
    sandbox.window = { ...prevWin, innerHeight: 800, innerWidth: 1200, addEventListener() {}, removeEventListener() {} };
    sandbox.bindSharedFilterFields(rootEl, { schema: [surnameDef], values: { surnames: ['Archive'] }, prefix: 'p' });
    assert.ok(selectedEl.innerHTML.includes('data-user-content'), 'selected token protects authored label');
    assert.ok(selectedEl.innerHTML.includes('Archive') && !selectedEl.innerHTML.includes('Архив'));
    inputEl.listeners.focus.forEach(fn => fn());
    assert.ok(listboxEl.innerHTML.includes('data-user-content') && listboxEl.innerHTML.includes('Archive'));
    assert.ok(!listboxEl.innerHTML.includes('Архив'), 'authored surname Archive is not translated in listbox');
    inputEl.value = 'архив';
    inputEl.listeners.input.forEach(fn => fn());
    assert.ok(!listboxEl.innerHTML.includes('Archive'), 'authored option search does not match translated RU string');
    inputEl.value = 'archive';
    inputEl.listeners.input.forEach(fn => fn());
    assert.ok(listboxEl.innerHTML.includes('Archive'), 'authored option search matches raw value');
    sandbox.document = prevDoc;
    sandbox.window = prevWin;
    sandbox.HTMLElement = prevSetLang;
}

// 9. CR-038 (Escape precedence over floating menu / combobox inside modal) & CR-040 (toast boundary) & Stage 3 slices 3.1/3.2.
(async () =>
{
    const docListeners = {};
    const focused = [];
    let modalOpen = true;
    let closeModalCalls = 0;
    let menuRemoved = 0;
    let activeFloatingMenu = {
        querySelectorAll: () => [],
        id: 'projectMenu',
        contains: () => false,
        remove() { menuRemoved++; activeFloatingMenu = null; }
    };
    const sortAnchor = {
        isConnected: true,
        attrs: {},
        setAttribute(k, v) { this.attrs[k] = String(v); },
        contains: () => false,
        closest: () => null,
        focus(opts) { focused.push({ target: 'anchor', opts }); }
    };
    let comboboxOpen = true;
    let toggleClicks = 0;
    const comboboxToggle = { click() { toggleClicks++; comboboxOpen = false; } };
    const comboboxInput = { focus(opts) { focused.push({ target: 'comboboxInput', opts }); } };
    const openComboboxEl = {
        classList: { contains: c => c === 'is-open' && comboboxOpen },
        contains: () => false,
        querySelector(sel)
        {
            if (sel === '[data-shared-filter-toggle]') return comboboxToggle;
            if (sel === '[data-shared-filter-input]') return comboboxInput;
            return null;
        }
    };
    const toastActionsEl = { children: [], appendChild(c) { this.children.push(c); } };
    const toastEl = {
        attrs: {},
        innerHTML: '',
        classList: {
            add() {}, remove() {}, contains: () => false
        },
        setAttribute(k, v) { this.attrs[k] = String(v); },
        querySelector(sel) { return sel === '.toast-actions' ? toastActionsEl : null; }
    };
    const modalBackdropEl = {
        beforeClose: null,
        afterClose: null,
        classList: {
            contains: c => c === 'open' && modalOpen,
            remove() { modalOpen = false; }
        },
        contains: () => false,
        setAttribute() {},
        removeAttribute() {},
        querySelector(sel)
        {
            if (sel === '.shared-filter-combobox.is-open' && comboboxOpen) return openComboboxEl;
            return null;
        },
        querySelectorAll: () => []
    };
    let clearedTimers = 0;
    let nextTimerId = 10;
    const actionCtx = vm.createContext({
        console,
        state: sandbox.state,
        i18next,
        GENEO_I18N_RESOURCES: loadJsonResources(),
        Intl,
        URLSearchParams,
        i18nT: sandbox.i18nT,
        t: s => s,
        icon: { check: '' },
        main: { removeAttribute() {}, setAttribute() {} },
        modalBackdrop: modalBackdropEl,
        toast: toastEl,
        closeModal: () => { closeModalCalls++; modalOpen = false; },
        geneoTourRuntime: { active: false },
        genealogyDatePopover: null,
        placeEditorDraft: null,
        modalBackdropDismissBinding: null,
        modalReturnFocus: null,
        appContainer: { removeAttribute() {}, setAttribute() {} },
        topbar: { removeAttribute() {}, setAttribute() {} },
        sidebar: { removeAttribute() {}, setAttribute() {} },
        resumeSharedSearch() {},
        closeTopbarPopoverOnOutside() {},
        normalizeGeneographRuntimeData() {},
        sampleData: { projectContinuation: null, projects: [] },
        HTMLElement: class { constructor() {} },
        Element: class {},
        Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
        NodeFilter: { SHOW_TEXT: 4 },
        setTimeout: () => ++nextTimerId,
        clearTimeout: () => { clearedTimers++; },
        requestAnimationFrame: cb => cb(),
        AbortController,
        window: { innerWidth: 1200, innerHeight: 800, addEventListener() {}, removeEventListener() {} },
        document: {
            activeElement: null,
            documentElement: { lang: 'ru' },
            getElementById(id)
            {
                if (id === 'projectMenu') return activeFloatingMenu;
                return null;
            },
            querySelector(sel)
            {
                if (sel === '.menu-popover, .manage-relative-menu, [data-place-duplicate-menu]') return activeFloatingMenu;
                return null;
            },
            querySelectorAll: () => [],
            addEventListener(type, fn, opts) { (docListeners[type] ||= []).push({ fn, capture: opts === true || Boolean(opts?.capture) }); },
            removeEventListener() {},
            createElement(tag)
            {
                return {
                    tagName: tag.toUpperCase(),
                    className: '',
                    type: '',
                    textContent: '',
                    listeners: {},
                    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }
                };
            }
        }
    });
    actionCtx.HTMLElement = Object.getPrototypeOf(sortAnchor).constructor;
    Object.setPrototypeOf(sortAnchor, actionCtx.HTMLElement.prototype);
    vm.runInContext(require('./shared-actions-files.cjs').sharedActionsSource(), actionCtx, { filename: 'src/shared/shared-actions (split files)' });
    const realCloseModal = actionCtx.closeModal;
    actionCtx.closeModal = opts => { closeModalCalls++; return realCloseModal(opts); };

    // Test CR-038: Escape closes active floating menu first + restores focus, then open combobox, then modal.
    vm.runInContext('menuLifecycleAnchor = null;', actionCtx);
    actionCtx.bindMenuLifecycle(sortAnchor);
    const makeEscape = () => ({
        key: 'Escape',
        target: { closest: () => null },
        prevented: false,
        stoppedImmediate: false,
        preventDefault() { this.prevented = true; },
        stopImmediatePropagation() { this.stoppedImmediate = true; },
        stopPropagation() {}
    });
    // 1st Escape: dismisses #projectMenu and restores anchor focus without closing modal.
    actionCtx.handleModalKeydown(makeEscape());
    assert.equal(menuRemoved, 1);
    assert.equal(closeModalCalls, 0);
    assert.equal(focused[0].target, 'anchor');
    // 2nd Escape (with open combobox inside modal): dismisses combobox without closing modal.
    actionCtx.handleModalKeydown(makeEscape());
    assert.equal(toggleClicks, 1);
    assert.equal(comboboxOpen, false);
    assert.equal(closeModalCalls, 0);
    assert.equal(focused[1].target, 'comboboxInput');
    // 3rd Escape (no floating menu or open combobox left): closes the modal.
    actionCtx.handleModalKeydown(makeEscape());
    assert.equal(closeModalCalls, 1);

    // Test CR-040: Toast escaping, localized actions aria-label, click and timer replacement.
    let actionClicked = 0;
    actionCtx.showActionToast({
        message: 'Archive',
        actions: [{ label: 'Archive', onClick: () => { actionClicked++; } }]
    });
    assert.ok(toastEl.innerHTML.includes('data-user-content') && toastEl.innerHTML.includes('Archive'));
    assert.ok(!toastEl.innerHTML.includes('Архив'), 'toast message is shown verbatim');
    assert.ok(toastEl.innerHTML.includes('aria-label="Действия уведомления"'), 'toast actions aria-label uses i18nT');
    assert.equal(toastActionsEl.children[0].textContent, 'Archive', 'action labels are shown verbatim');
    toastActionsEl.children[0].listeners.click[0]();
    assert.equal(actionClicked, 1);

    const beforeTimers = clearedTimers;
    actionCtx.showToast('<script>Archive</script>');
    assert.ok(clearedTimers > beforeTimers, 'subsequent toast clears previous timer');
    assert.ok(!toastEl.innerHTML.includes('<script>'), 'toast HTML escapes message safely');
    // Toast text is always the caller's display text; nothing is translated after the fact.
    actionCtx.showToast('Archive');
    assert.ok(toastEl.innerHTML.includes('Archive') && !toastEl.innerHTML.includes('Архив'), 'toast shows caller text verbatim');

    // Stage 3 Slice 3.1 + 3.2 + Review Remediation:
    sandbox.setLanguage('ru', false);
    sandbox.state.selectedProjectId = 'whiskerfield';
    assert.equal(sandbox.localizedNoteBodyText('Archive', 'whiskerfield'), 'Archive', 'UI-like text must not translate a matching sample note line');
    assert.equal(sandbox.localizedNoteBodyText('Silver', 'whiskerfield'), 'Silver', 'sample-like text without note provenance never translates');
    const authoredP1Note = { id: 'note-user-created', projectId: 'whiskerfield', body: 'Silver' };
    assert.equal(sandbox.localizedNoteBodyText(authoredP1Note.body, 'whiskerfield', authoredP1Note), 'Silver', 'authored note colliding with sample text never translates inside p1');
    const seededSampleNote = { id: 'wf-note-felix', projectId: 'whiskerfield', body: sandbox.i18nT('sample:notes.wf-note-felix.body', { lng: 'en' }) };
    sandbox.sampleData.notes = [seededSampleNote];
    sandbox.registerBuiltInSampleFieldOriginals(sandbox.sampleData);
    assert.equal(sandbox.localizedNoteBodyText(seededSampleNote.body, 'whiskerfield', seededSampleNote), sandbox.i18nT('sample:notes.wf-note-felix.body', { lng: 'ru' }), 'unchanged seeded sample note translates in RU via sample namespace');
    const noteBodySession = sandbox.createLocalizedFieldSession('note', seededSampleNote, 'body', { projectId: 'whiskerfield', multiline: true });
    const unchangedRes = sandbox.resolveLocalizedFieldSession(sandbox.i18nT('sample:notes.wf-note-felix.body', { lng: 'ru' }), noteBodySession);
    assert.equal(unchangedRes.value, seededSampleNote.body);
    assert.equal(unchangedRes.changed, false);
    const editedRes = sandbox.resolveLocalizedFieldSession('Авторский текст', noteBodySession);
    assert.equal(editedRes.value, 'Авторский текст');
    assert.equal(editedRes.changed, true);
    assert.equal(sandbox.isUnchangedBuiltInSampleField('note', seededSampleNote, 'body', 'whiskerfield'), true, 'pure resolution stays non-mutating before commit');
    sandbox.markBuiltInSampleFieldAuthored(seededSampleNote, 'body');
    assert.equal(sandbox.isUnchangedBuiltInSampleField('note', seededSampleNote, 'body', 'whiskerfield'), false);

    // Projects settings, inline rename, Home rename: preserve unchanged canonical values on cover-only save and commit deliberate edits cleanly.
    const projSrc = fs.readFileSync(path.join(root, 'src/modules/projects/projects-view.js'), 'utf8');
    const projectsMain = {
        controls: {},
        querySelector(sel)
        {
            if (sel === '#settingsProjectName') return this.controls.name || null;
            if (sel === '#settingsProjectDescription') return this.controls.desc || null;
            if (sel === '.project-settings-page-actions') return this.controls.actions || null;
            return null;
        },
        querySelectorAll: () => []
    };
    const appendedPopovers = [];
    const projCtx = vm.createContext({
        console,
        Intl,
        URL,
        URLSearchParams,
        i18next,
        GENEO_I18N_RESOURCES: loadJsonResources(),
        state: {
            language: 'ru',
            projectOpen: true,
            activeModule: 'Projects',
            openSide: 'settings',
            selectedProjectId: 'whiskerfield'
        },
        sampleData: {
            projects: [
                {
                    id: 'whiskerfield',
                    name: 'Whiskerfield Family Tree',
                    desc: 'Sample description',
                    cover: 'golden-tree',
                    meta: { builtInSample: true }
                },
                {
                    id: 'p-authored',
                    name: 'Oak Family Tree',
                    desc: 'Archive',
                    cover: 'golden-tree'
                }
            ],
            notes: []
        },
        currentProject() { return projCtx.sampleData.projects.find(p => p.id === projCtx.state.selectedProjectId) || null; },
        currentProjectId: () => projCtx.state.selectedProjectId,
        main: projectsMain,
        modalBackdrop: {
            html: '',
            querySelector(sel)
            {
                if (sel === '#renameProjectName') return projCtx.renameInput || null;
                if (sel === '#renameProjectForm') return projCtx.renameForm || null;
                return null;
            }
        },
        cleanEditFieldValue: v => String(v || '').trim().replace(/\s+/g, ' '),
        resolvedProjectCoverStyle: p => p.cover || 'golden-tree',
        normalizeProjectCoverPosition: () => ({ x: 50, y: 50 }),
        setProjectCover: (id, cover, selection, { changes } = {}) => { const p = projCtx.sampleData.projects.find(x => x.id === id); if (p) p.cover = cover; changes?.set(id, new Set(['projects'])); },
        commitProjectCoverSelection: () => true,
        updateProjectName: (id, next, { changes } = {}) => { const p = projCtx.sampleData.projects.find(x => x.id === id); if (p) p.name = next; changes?.set(id, new Set(['projects'])); return true; },
        markPrototypeProjectsEdited: changes => { projCtx.projectSettingsCommits.push([...changes].map(([id, domains]) => [id, [...domains]])); },
        projectSettingsCommits: [],
        updateProjectSettingsDirtyState() {},
        syncSettingsNavToggle() {},
        updatePrototypeSessionUnloadGuard() {},
        renderOpenProject() {},
        renderStartup() {},
        openModal(html) { projCtx.modalBackdrop.html = html; },
        closeModal() {},
        bindProjectActionModalReturnFocus() {},
        bindPopoverDismissLifecycle() {},
        abortPopoverDismissLifecycle() {},
        showToast() {},
        icon: { close: 'x' },
        escapeHtml: sandbox.escapeHtml,
        HTMLElement: class {},
        window: { location: { href: 'https://example.test/?lang=ru' }, innerWidth: 1200, innerHeight: 800 },
        history: { state: null, replaceState() {} },
        localStorage: { getItem: () => null, setItem() {} },
        document: {
            title: 'GeneoGraph',
            documentElement: { lang: 'ru' },
            getElementById: () => null,
            createTreeWalker: () => ({ nextNode: () => false }),
            createElement: () => ({
                style: {},
                dataset: {},
                className: '',
                id: '',
                innerHTML: '',
                listeners: {},
                setAttribute() {},
                addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
                querySelector(sel)
                {
                    if (sel === '#projectNameInput') return projCtx.overlayInput;
                    if (sel === '[data-project-name-save]') return projCtx.overlaySave;
                    if (sel === '[data-project-name-cancel]') return projCtx.overlayCancel;
                    return null;
                },
                remove() {}
            }),
            body: { appendChild(el) { appendedPopovers.push(el); } }
        },
        Element: class {},
        Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
        NodeFilter: { SHOW_TEXT: 4 }
    });
    projCtx.globalThis = projCtx;
    for (const rel of scripts)
        vm.runInContext(fs.readFileSync(path.join(root, rel), 'utf8'), projCtx, { filename: rel });
    vm.runInContext(
        projSrc.slice(projSrc.indexOf('function projectsText('), projSrc.indexOf('function renderProjectsLogoLockup('))
        + '\n' + projSrc.slice(projSrc.indexOf('function openProjectNameOverlay('), projSrc.indexOf('function renderProjectOverviewCount('))
        + '\n' + projSrc.slice(projSrc.indexOf('let projectSettingsDraft = null;'), projSrc.indexOf('function openMoveProjectModal(')),
        projCtx,
        { filename: 'projects-view-settings.js' }
    );
    const sharedActionsSrc = require('./shared-actions-files.cjs').sharedActionsSource();
    vm.runInContext(
        sharedActionsSrc.slice(sharedActionsSrc.indexOf('function openRenameProjectModal('), sharedActionsSrc.indexOf('function openProjectCoverModal(')),
        projCtx,
        { filename: 'shared-actions-rename.js' }
    );

    projCtx.registerBuiltInSampleFieldOriginals(projCtx.sampleData);
    const p1 = projCtx.sampleData.projects[0];
    const draftRu = projCtx.getProjectSettingsDraft(p1);
    assert.equal(draftRu.name, 'Семейное древо Вискерфильдов');
    // Change cover only in RU without editing name/description controls:
    draftRu.cover = 'dawn';
    projectsMain.controls.name = { value: draftRu.name, focus() {} };
    projectsMain.controls.desc = { value: draftRu.description };
    assert.equal(projCtx.saveProjectSettings(), true);
    assert.deepEqual(projCtx.projectSettingsCommits.at(-1), [['whiskerfield', ['projects']]], 'settings save commits one typed project edit');
    assert.equal(p1.name, 'Whiskerfield Family Tree', 'cover-only save preserves canonical project name');
    assert.equal(p1.desc, 'Sample description', 'cover-only save preserves canonical project description');
    assert.equal(projCtx.isUnchangedBuiltInSampleField('project', p1, 'name', 'whiskerfield'), true);
    // Projects display: sample name through provenance, generated status by key, authored values verbatim.
    assert.equal(projCtx.projectDisplayField(p1, 'name'), 'Семейное древо Вискерфильдов');
    assert.equal(projCtx.projectDisplayField(projCtx.sampleData.projects[1], 'name'), projCtx.sampleData.projects[1].name);
    assert.equal(projCtx.projectStatusLabel('Local project'), 'Локальный проект');
    assert.equal(projCtx.projectStatusLabel('Archive copy'), 'Archive copy');

    // Inline overlay on non-sample project preserves Tree verbatim (no Tree->History), and preserves localized p1 on unchanged save.
    const authoredProj = projCtx.sampleData.projects[1];
    projCtx.overlayInput = { value: '', focus() {}, select() {}, addEventListener() {} };
    projCtx.overlaySave = { listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
    projCtx.overlayCancel = { listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
    projCtx.openProjectNameOverlay({ getBoundingClientRect: () => ({ bottom: 20, left: 40 }) }, authoredProj);
    assert.match(appendedPopovers.at(-1).innerHTML, /Oak Family Tree/);
    assert.doesNotMatch(appendedPopovers.at(-1).innerHTML, /Oak Family History/);
    projCtx.openProjectNameOverlay({ getBoundingClientRect: () => ({ bottom: 20, left: 40 }) }, p1);
    assert.match(appendedPopovers.at(-1).innerHTML, /Семейное древо Вискерфильдов/);
    projCtx.overlayInput.value = 'Семейное древо Вискерфильдов';
    projCtx.overlaySave.listeners.click();
    assert.equal(p1.name, 'Whiskerfield Family Tree');

    // Invalid empty submit on project settings or rename modal, and failed cover selection, must not mark fields authored.
    projectsMain.controls.name = { value: '   ', focus() {} };
    projectsMain.controls.desc = { value: 'Авторское описание' };
    assert.equal(projCtx.saveProjectSettings(), false);
    assert.equal(projCtx.isUnchangedBuiltInSampleField('project', p1, 'desc', 'whiskerfield'), true, 'rejected saveProjectSettings must not mark desc authored');
    projCtx.draftCoverReject = true;
    const prevCommitCover = projCtx.commitProjectCoverSelection;
    projCtx.commitProjectCoverSelection = () => false;
    projectsMain.controls.name = { value: 'Новое имя до сбоя обложки', focus() {} };
    projCtx.getProjectSettingsDraft(p1).cover = 'photo';
    assert.equal(projCtx.saveProjectSettings(), false);
    assert.equal(projCtx.isUnchangedBuiltInSampleField('project', p1, 'name', 'whiskerfield'), true, 'failed cover commit must not mark name authored');
    projCtx.commitProjectCoverSelection = prevCommitCover;
    vm.runInContext('projectSettingsDraft = null;', projCtx);

    // Home rename modal preserves unchanged RU sample display, while intentional edit commits authored text permanently.
    projCtx.renameInput = { focus() {}, select() {}, setCustomValidity() {}, reportValidity() {} };
    projCtx.renameForm = { listeners: {}, addEventListener(t, fn) { this.listeners[t] = fn; } };
    projCtx.openRenameProjectModal('whiskerfield', null);
    projCtx.renameInput.value = '   ';
    projCtx.renameForm.listeners.submit({ preventDefault() {} });
    assert.equal(p1.name, 'Whiskerfield Family Tree');
    assert.equal(projCtx.isUnchangedBuiltInSampleField('project', p1, 'name', 'whiskerfield'), true, 'rejected invalid rename keeps p1 authored state clean');
    projCtx.openRenameProjectModal('whiskerfield', null);
    assert.match(projCtx.modalBackdrop.html, /Семейное древо Вискерфильдов/);
    projCtx.renameInput.value = 'Семейное древо Вискерфильдов';
    projCtx.renameForm.listeners.submit({ preventDefault() {} });
    assert.equal(p1.name, 'Whiskerfield Family Tree');
    projCtx.openRenameProjectModal('whiskerfield', null);
    projCtx.renameInput.value = 'Наследие Вискерфилдов';
    projCtx.renameForm.listeners.submit({ preventDefault() {} });
    assert.equal(p1.name, 'Наследие Вискерфилдов');
    assert.equal(projCtx.getProjectSettingsDraft(p1).name, 'Наследие Вискерфилдов');

    // Product Tour: people-filters opens the Filters modal inert; tour-help aborts the popover lifecycle.
    const tourSrc = fs.readFileSync(path.join(root, 'src/features/product-tour/product-tour.js'), 'utf8');
    const tourPreviewSlice = tourSrc.slice(
        tourSrc.indexOf('function geneoTourClosePreview('),
        tourSrc.indexOf('function geneoTourClose(')
    );
    const tourAbortedPanels = [];
    const tourClosedPopovers = [];
    const tourModal = { open: false, inert: false, opener: null };
    const tourPopovers = {
        peopleFilterButton: { id: 'peopleFilterButton' },
        helpButton: { id: 'helpButton' },
        topbarPopover: { id: 'topbarPopover', style: {}, inert: false }
    };
    const tourCtx = vm.createContext({
        innerWidth: 1200,
        BREAKPOINTS: { phone: 390, narrow: 600, tablet: 900, laptop: 1180, desktop: 1920 },
        innerHeight: 800,
        geneoTourRuntime: { ownedPreview: null },
        main: { querySelector: () => null },
        modalBackdrop: {
            classList: { contains: name => name === 'open' && tourModal.open },
            set inert(value) { tourModal.inert = value; },
            get inert() { return tourModal.inert; }
        },
        state: {},
        document: {
            getElementById(id) { return tourPopovers[id] || null; },
            querySelector(sel) { return sel === '[data-topbar-help]' ? tourPopovers.helpButton : null; }
        },
        openPeopleFilterModal(anchor) { tourModal.open = true; tourModal.opener = anchor.id; },
        closeModal() { tourModal.open = false; tourClosedPopovers.push('modal'); },
        openTopbarPopover() {},
        closeTopbarPopover() { tourClosedPopovers.push('topbarPopover'); },
        abortPopoverDismissLifecycle(panel) { tourAbortedPanels.push(panel.id); }
    });
    vm.runInContext(tourPreviewSlice, tourCtx, { filename: 'product-tour-preview.js' });
    tourCtx.geneoTourOpenPreview({ id: 'people-filters' });
    assert.equal(tourCtx.geneoTourRuntime.ownedPreview, 'modal');
    assert.equal(tourModal.opener, 'peopleFilterButton');
    assert.equal(tourModal.inert, true);
    tourCtx.geneoTourClosePreview();
    tourCtx.geneoTourOpenPreview({ id: 'tour-navigation-intro' });
    assert.equal(tourCtx.geneoTourRuntime.ownedPreview, 'tour-help');
    assert.equal(tourPopovers.topbarPopover.inert, true);
    tourCtx.geneoTourClosePreview();
    assert.deepEqual(tourAbortedPanels, ['topbarPopover']);
    assert.deepEqual(tourClosedPopovers, ['modal', 'topbarPopover']);

    // Product Tour entry goes through the workspace leave guards, so unsaved
    // settings, Archive and Albums edits get their discard prompt first.
    const tourStartSlice = tourSrc.slice(tourSrc.indexOf('function startGeneoProductTour('),
        tourSrc.indexOf('function startGeneoProductTourCommit('));
    const guardCalls = [];
    let guardAllows = false;
    const startCtx = vm.createContext({
        geneoTourRuntime: { active: false },
        modalBackdrop: { classList: { contains: () => false } },
        GENEO_TOUR_PROJECT_ID: 'whiskerfield',
        validProjectById: id => id === 'whiskerfield',
        startGeneoProductTourCommit: () => true,
        runAfterWorkspaceLeaveGuard(action) { guardCalls.push(action); if (guardAllows) action(); }
    });
    vm.runInContext(tourStartSlice, startCtx, { filename: 'product-tour-start.js' });
    assert.equal(startCtx.startGeneoProductTour(), false, 'A held leave guard does not start the tour');
    assert.equal(guardCalls.length, 1);
    guardAllows = true;
    assert.equal(startCtx.startGeneoProductTour(), true);

    // Board import: reject completion after leaving Geneograph OR switching view/board within Geneograph (even in same project).
    const boardSrc = fs.readFileSync(path.join(root, 'src/modules/geneograph/geneograph-board-files.js'), 'utf8');
    let resolveBoardText;
    let payloadImports = 0;
    const boardToasts = [];
    const tileA = { id: 'tile-a' };
    let currentTile = tileA;
    const boardCtx = vm.createContext({
        state: { activeModule: 'Geneograph', geneoView: 'library', selectedGeneoBoardId: '' },
        main: { querySelector: sel => sel === '[data-geneo-create-tile]' ? currentTile : null },
        GENEO_BOARD_FILE_MAX_BYTES: 1024 * 1024,
        currentProjectId: () => 'whiskerfield',
        validProjectById: id => id === 'whiskerfield',
        importGeneographBoardPayload() { payloadImports++; },
        geneoToast(key) { boardToasts.push(key); },
        geneoBoardFileErrorToast(error, fallbackKey) { boardToasts.push(fallbackKey); }
    });
    vm.runInContext(boardSrc.slice(boardSrc.indexOf('async function importGeneographBoardFile(')), boardCtx, { filename: 'geneograph-board-files.js' });
    const makeBoardFile = () => ({
        name: 'theory.ggboard',
        size: 128,
        text: () => new Promise(resolve => { resolveBoardText = resolve; })
    });
    // 1) Leave Geneograph -> People within same project.
    const importPromise = boardCtx.importGeneographBoardFile(makeBoardFile());
    boardCtx.state.activeModule = 'People';
    resolveBoardText(JSON.stringify({ board: {} }));
    assert.equal(await importPromise, false);
    assert.equal(payloadImports, 0);
    assert.equal(boardToasts.at(-1), 'boardFiles.importCanceledView');
    // 2) Switch within Geneograph from library -> existing board.
    boardCtx.state.activeModule = 'Geneograph';
    boardCtx.state.geneoView = 'library';
    const viewSwitchPromise = boardCtx.importGeneographBoardFile(makeBoardFile());
    boardCtx.state.geneoView = 'board';
    boardCtx.state.selectedGeneoBoardId = 'board-1';
    resolveBoardText(JSON.stringify({ board: {} }));
    assert.equal(await viewSwitchPromise, false);
    assert.equal(payloadImports, 0);
    // 3) Leave Geneograph and return before file resolves (re-rendered library host).
    boardCtx.state.geneoView = 'library';
    boardCtx.state.selectedGeneoBoardId = '';
    const leaveReenterPromise = boardCtx.importGeneographBoardFile(makeBoardFile());
    currentTile = { id: 'tile-reentered' };
    resolveBoardText(JSON.stringify({ board: {} }));
    assert.equal(await leaveReenterPromise, false);
    assert.equal(payloadImports, 0);

    const scheduledTimers = new Map();
    const removedDocListeners = [];
    const savedSetTimeout = actionCtx.setTimeout;
    const savedClearTimeout = actionCtx.clearTimeout;
    const savedAddDocListener = actionCtx.document.addEventListener;
    const savedRemoveDocListener = actionCtx.document.removeEventListener;
    actionCtx.setTimeout = fn => { const id = ++nextTimerId; scheduledTimers.set(id, fn); return id; };
    actionCtx.clearTimeout = id => { clearedTimers++; scheduledTimers.delete(id); };
    actionCtx.document.addEventListener = (type, fn, opts) => {
        (docListeners[type] ||= []).push({ fn, signal: opts?.signal });
        opts?.signal?.addEventListener?.('abort', () => removedDocListeners.push({ type, fn }), { once: true });
    };
    actionCtx.document.removeEventListener = (type, fn) => { removedDocListeners.push({ type, fn }); };
    const popoverPanel = { isConnected: true, contains: () => false };
    const popoverTrigger = { contains: () => false };
    let popoverCloses = 0;
    actionCtx.bindPopoverDismissLifecycle(popoverPanel, popoverTrigger, () => { popoverCloses++; }, { listenEscape: true });
    assert.equal(scheduledTimers.size, 1);
    actionCtx.abortPopoverDismissLifecycle(popoverPanel);
    assert.equal(scheduledTimers.size, 0, 'abortPopoverDismissLifecycle cancels deferred listener registration');

    const clicksBeforeOpen = (docListeners.click || []).length;
    const keysBeforeOpen = (docListeners.keydown || []).length;
    actionCtx.bindPopoverDismissLifecycle(popoverPanel, popoverTrigger, () => { popoverCloses++; }, { listenEscape: true });
    const [pendingBind] = [...scheduledTimers.values()];
    scheduledTimers.clear();
    pendingBind();
    assert.equal((docListeners.click || []).length, clicksBeforeOpen + 1);
    assert.equal((docListeners.keydown || []).length, keysBeforeOpen + 1);
    docListeners.click.at(-1).fn({ target: { closest: () => null }, composedPath: () => [] });
    assert.equal(popoverCloses, 1);
    actionCtx.abortPopoverDismissLifecycle(popoverPanel);
    assert.ok(removedDocListeners.length >= 2, 'abortPopoverDismissLifecycle aborts attached document listeners');
    actionCtx.setTimeout = savedSetTimeout;
    actionCtx.clearTimeout = savedClearTimeout;
    actionCtx.document.addEventListener = savedAddDocListener;
    actionCtx.document.removeEventListener = savedRemoveDocListener;

    // Albums and Archive edits happen in modals (#658, #739), so leaving them needs no workspace guard.
    let navCommits = 0;
    actionCtx.currentProjectId = () => actionCtx.state.selectedProjectId;
    actionCtx.state.activeModule = 'Albums';
    assert.equal(actionCtx.runAfterWorkspaceLeaveGuard(() => { navCommits++; }), false);
    assert.equal(navCommits, 1);
    actionCtx.state.activeModule = 'Projects';

    const releasedArchiveIds = [];
    actionCtx.PROJECT_OWNED_COLLECTIONS = ['archiveFiles'];
    actionCtx.archiveReleaseDocument = id => { releasedArchiveIds.push(id); };
    actionCtx.markPrototypeSessionEdited = () => {};
    actionCtx.rebuildSampleEventsAndPruneSourceLinks = () => {};
    actionCtx.disposeProjectReadModel = () => {};
    actionCtx.render = () => {};
    actionCtx.state.treeProjectViews = { p1: {} };
    actionCtx.state.placesRoutesViews = { p1: {} };
    actionCtx.state.geneoBoardViewports = {};
    actionCtx.sampleData.projects = [{ id: 'whiskerfield', name: 'One' }, { id: 'p2', name: 'Two' }];
    actionCtx.sampleData.archiveFiles = [
        { id: 'af-p1', projectId: 'whiskerfield' },
        { id: 'af-p2', projectId: 'p2' }
    ];
    assert.equal(actionCtx.deleteProject('whiskerfield'), true);
    assert.deepEqual(releasedArchiveIds, ['af-p1']);
    assert.deepEqual(actionCtx.sampleData.archiveFiles.map(f => f.id), ['af-p2']);

    // Pure resolveLocalizedFieldSession & failed validation/commit must not mark sample fields authored.
    const unchangedEmptyRes = sandbox.resolveLocalizedFieldSession('', noteBodySession, { clean: v => String(v || '').trim() });
    assert.equal(unchangedEmptyRes.changed, true);
    const daisyBeforeInvalid = { id: 'n-pure-check', projectId: 'whiskerfield', body: 'Silver' };
    sandbox.sampleData.notes = [daisyBeforeInvalid];
    sandbox.registerBuiltInSampleFieldOriginals(sandbox.sampleData);
    const pureSession = sandbox.createLocalizedFieldSession('note', daisyBeforeInvalid, 'body', { projectId: 'whiskerfield', multiline: true });
    assert.equal(sandbox.resolveLocalizedFieldSession('', pureSession).changed, true);
    assert.equal(sandbox.isUnchangedBuiltInSampleField('note', daisyBeforeInvalid, 'body', 'whiskerfield'), true, 'resolveLocalizedFieldSession must not mark authored before commit');

    // Real production bundle order: runtime.js, the canvas assets, then the seed scripts.
    const bundleCtx = vm.createContext({
        console,
        Intl,
        URL,
        URLSearchParams,
        structuredClone,
        i18next,
        GENEO_I18N_RESOURCES: loadJsonResources(),
        normalizeCentralNoteIdArray: ids => [...new Set(ids || [])],
        normalizeRichTextDelta: delta => delta || null,
        createRuntimeId: prefix => `${prefix}-rt`,
        validateGeneographBoardFile: x => x,
        geneoBoardFilePlaceRef: ref => ref,
        geneoApplyThemeDefaultsToDiagram: () => {},
        PLACE_GEO: {},
        state: { language: 'ru', selectedProjectId: 'whiskerfield', currentProjectId: 'whiskerfield', projectOpen: true, geneoBoardViewports: {} },
        currentProjectId: () => 'whiskerfield',
        render: () => {},
        escapeHtml: sandbox.escapeHtml,
        window: { location: { href: 'https://example.test/?lang=ru' } },
        history: { state: null, replaceState() {} },
        localStorage: { getItem: () => null, setItem() {} },
        document: { title: 'GeneoGraph', documentElement: { lang: 'ru' } },
        Element: class {},
        Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }
    });
    bundleCtx.globalThis = bundleCtx;
    const bundleScripts = [
        'src/localization/i18n.js',
        'src/localization/sample-provenance.js',
        'src/assets/boards/whiskerfield-names-on-the-back.js',
        'src/assets/boards/whiskerfield-family-research.js',
        'src/seed/sample-data.js',
        'src/seed/whiskerfield-genealogy.js',
        'src/seed/seed-boards.js',
        'src/seed/whiskerfield-research.js',
        'src/shared/person-name-helpers.js'
    ];
    const pickerRecordsSrc = fs.readFileSync(path.join(root, 'src/shared/resource-picker-records.js'), 'utf8');
    const pickerSlice = pickerRecordsSrc.slice(
        pickerRecordsSrc.indexOf('function rpRecordPickerLabelEntry('),
        pickerRecordsSrc.indexOf('function rpRecordIds(')
    );
    const treeSeedSrc = fs.readFileSync(path.join(root, 'src/shared/tree-seed-model.js'), 'utf8');
    const projectedTitleSlice = treeSeedSrc.slice(
        treeSeedSrc.indexOf('const PROJECTED_EVENT_TITLE_KEYS'),
        treeSeedSrc.indexOf('function buildSampleEvents(')
    );
    const sourceSlice = (rel, from, to) =>
    {
        const src = fs.readFileSync(path.join(root, rel), 'utf8');
        return src.slice(src.indexOf(from), src.indexOf(to));
    };
    const eventTitleSlices = [
        sourceSlice('src/modules/places/inspector.js', 'function placeInspectorEventLabel(', 'function placeInspectorEventDateLabel('),
        sourceSlice('src/modules/places/inspector.js', 'function placeInspectorEventTitle(', 'function placeInspectorEventPresentation('),
        sourceSlice('src/modules/people/person-panel.js', 'function timelineEventTitle(', 'function renderTimelineItem(')
    ];
    const concatenatedBundle = [...bundleScripts.map(rel => fs.readFileSync(path.join(root, rel), 'utf8')), pickerSlice, projectedTitleSlice, ...eventTitleSlices].join('\n');
    vm.runInContext(concatenatedBundle, bundleCtx, { filename: 'concatenated-app-seed.js' });
    assert.ok(vm.runInContext('GENEO_I18N_NAMESPACES', bundleCtx).includes('sample'), 'sample namespace registered in i18n runtime');
    const realSampleData = vm.runInContext('sampleData', bundleCtx);
    const realSampleProject = realSampleData.projects.find(p => p.id === 'whiskerfield');
    const realSilver = realSampleData.people.find(p => p.id === 'wf-silver');
    const realPearl = realSampleData.people.find(p => p.id === 'wf-pearl');
    const realBoard = realSampleData.boards.find(b => b.id === 'wf-board-names');
    assert.ok(realBoard?.diagram?.people?.length === 4, 'real canvas loaded from whiskerfield-names-on-the-back.js');
    // Card IDs are generated, so the checks find their cards by content.
    const boardPersonId = realBoard.diagram.people.find(person => person.treePersonId === 'wf-henrietta').id;
    const boardNoteId = realBoard.diagram.nodes.find(node => node.type === 'sticky' && node.text.startsWith('Still open: who wr')).id;
    const boardTitleId = realBoard.diagram.nodes.find(node => node.type === 'text').id;
    const boardAssetId = realBoard.diagram.assets.find(asset => asset.filename === 'william-workshop-1912.jpg').id;

    // Non-circular concrete Russian output assertions across categories and nested ID-keyed fields.
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('project', realSampleProject, 'name', 'whiskerfield'), true);
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('project', realSampleProject, 'desc', 'whiskerfield'), true);
    assert.equal(bundleCtx.localizedBuiltInSampleField('project', realSampleProject, 'name', { projectId: 'whiskerfield' }), 'Семейное древо Вискерфильдов');
    assert.equal(bundleCtx.localizedBuiltInSampleField('person', realSilver, 'names.first', { projectId: 'whiskerfield' }), 'Сильвер');
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('person', realSilver, 'attributes.wf-occu-silver.value', { projectId: 'whiskerfield' }),
        'Семейный историк'
    );
    assert.equal(bundleCtx.localizedBuiltInSampleField('archiveFolder', realSampleData.archiveFolders[0], 'name', { projectId: 'whiskerfield' }), 'Семейные записи');
    assert.equal(bundleCtx.localizedBuiltInSampleField('boardCollection', realSampleData.boardCollections[0], 'name', { projectId: 'whiskerfield' }), 'Исследования');
    const realNote = realSampleData.notes.find(n => n.id === 'wf-note-mum-born');
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('note', realNote, 'checklist.wf-note-mum-born-check-1.text', { projectId: 'whiskerfield' }),
        'Найти исходную запись 1972 года'
    );
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('board', realBoard, `people.${boardPersonId}.names.first`, { projectId: 'whiskerfield' }),
        'Генриетта'
    );
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('board', realBoard, `nodes.${boardNoteId}.text`, { projectId: 'whiskerfield' }),
        'Пока неизвестно: кто написал вторую строку?'
    );
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('board', realBoard, `assets.${boardAssetId}.displayName`, { projectId: 'whiskerfield' }),
        'Уильям у пресса'
    );

    // Undo and cancelled gestures replace the board's nested objects; rebinding the
    // seed board keeps unchanged sample text localized while edits stay authored.
    const originalDiagram = realBoard.diagram;
    const boardNodePath = `nodes.${boardNoteId}.text`;
    const boardNodeText = () => bundleCtx.localizedBuiltInSampleField('board', realBoard, boardNodePath, { projectId: 'whiskerfield' });
    realBoard.diagram = JSON.parse(JSON.stringify(originalDiagram));
    assert.equal(boardNodeText(), 'Still open: who wrote the second line?');
    bundleCtx.rebindBuiltInSampleBoardObjects({ ...realBoard });
    assert.equal(boardNodeText(), 'Still open: who wrote the second line?');
    bundleCtx.rebindBuiltInSampleBoardObjects(realBoard);
    assert.equal(boardNodeText(), 'Пока неизвестно: кто написал вторую строку?');
    realBoard.diagram.nodes.find(node => node.id === boardNoteId).text = 'Edited research note';
    assert.equal(boardNodeText(), 'Edited research note');
    realBoard.diagram = originalDiagram;
    bundleCtx.rebindBuiltInSampleBoardObjects(realBoard);
    assert.equal(boardNodeText(), 'Пока неизвестно: кто написал вторую строку?');

    // Geneograph display owners read the same board provenance; matching keeps the stored name.
    const geneoModelSrc = fs.readFileSync(path.join(root, 'src/modules/geneograph/geneograph-model.js'), 'utf8');
    const geneoModelSlice = (from, to) => geneoModelSrc.slice(geneoModelSrc.indexOf(from), geneoModelSrc.indexOf(to));
    vm.runInContext(geneoModelSlice('function geneoText(', 'function renderGeneograph(')
        + geneoModelSlice('function normalizeGeneographPersonNames(', 'function normalizeGeneographPersonVital(')
        + geneoModelSlice('// A generated board father:', 'function geneoPersonInitials(')
        + '\nvar selectedGeneographBoard = () => sampleData.boards.find(board => board.id === "wf-board-names");', bundleCtx);
    const boardPerson = id => realBoard.diagram.people.find(person => person.id === id);
    const boardNode = id => realBoard.diagram.nodes.find(node => node.id === id);
    assert.equal(bundleCtx.geneoPersonDisplayName(boardPerson(boardPersonId)), 'Генриетта Вискерфильд');
    assert.equal(bundleCtx.geneoPersonCanonicalName(boardPerson(boardPersonId)), 'Henrietta Whiskerfield');
    assert.equal(bundleCtx.geneoNodeDisplayText(boardNode(boardTitleId)), 'Были ли наши семьи связаны ещё до меня?');
    const stickyDelta = bundleCtx.geneoNodeDisplayDelta(boardNode(boardNoteId));
    assert.equal(stickyDelta.ops.map(op => op.insert).join(''),
        'Пока неизвестно: кто написал вторую строку?\n');
    // Living status follows the person's gender; an unknown gender uses the male form.
    for (const [status, male, female] of [['Living', 'Жив', 'Жива'], ['Deceased', 'Умер', 'Умерла']])
    {
        assert.equal(bundleCtx.geneoLivingStatusLabel(status, 'male'), male);
        assert.equal(bundleCtx.geneoLivingStatusLabel(status, 'female'), female);
        assert.equal(bundleCtx.geneoLivingStatusLabel(status, 'unknown'), male);
    }
    // CR-061: the board placeholder father is recognized by its role, not by name text.
    const boardFather = { id: 'board-only', placeholderRole: 'father', names: { first: '', middle: '', last: '', maiden: '' } };
    assert.equal(bundleCtx.geneoPersonDisplayName(boardFather), 'Неизвестный отец');
    assert.equal(bundleCtx.geneoPersonCanonicalName(boardFather), 'Unknown father');
    assert.equal(bundleCtx.geneoPersonDisplayName({ id: 'board-typed', names: { first: 'Unknown father' } }), 'Unknown father');
    const namedFather = { ...boardFather, names: { ...boardFather.names, first: 'Tom' } };
    assert.equal(bundleCtx.clearGeneoBoardPlaceholderRole(namedFather).placeholderRole, undefined);
    assert.equal(bundleCtx.geneoPersonDisplayName(namedFather), 'Tom');

    // Exhaustive resolution check: every EN/RU sample catalog leaf resolves via readSampleRecordField without currentValue.
    const enSampleCat = loadJsonResources().en.sample;
    const ruSampleCat = loadJsonResources().ru.sample;
    const sectionLookup = {
        projects: ['project', realSampleData.projects],
        people: ['person', realSampleData.people],
        families: ['family', realSampleData.families],
        places: ['place', realSampleData.places],
        placeSavedFilters: ['placeSavedFilter', realSampleData.placeSavedFilters],
        photos: ['photo', realSampleData.media],
        albums: ['album', realSampleData.albums],
        archiveFolders: ['archiveFolder', realSampleData.archiveFolders],
        archiveFiles: ['archiveFile', realSampleData.archiveFiles],
        sources: ['source', realSampleData.sources],
        notes: ['note', realSampleData.notes],
        noteCollections: ['noteCollection', realSampleData.noteCollections],
        boardCollections: ['boardCollection', realSampleData.boardCollections],
        boards: ['board', realSampleData.boards]
    };
    const flattenLeaves = (obj, prefix = '') =>
    {
        const leaves = [];
        for (const [k, v] of Object.entries(obj || {}))
        {
            const next = prefix ? `${prefix}.${k}` : k;
            if (v && typeof v === 'object') leaves.push(...flattenLeaves(v, next));
            else leaves.push([next, v]);
        }
        return leaves;
    };
    let catalogLeafChecks = 0;
    for (const [section, [kind, list]] of Object.entries(sectionLookup))
    {
        const byId = new Map((list || []).map(item => [item.id, item]));
        for (const [recId, recCatalog] of Object.entries(enSampleCat[section] || {}))
        {
            const rec = byId.get(recId);
            assert.ok(rec, `Seed record ${section}.${recId} must exist in realSampleData`);
            for (const [fieldPath, enExpected] of flattenLeaves(recCatalog))
            {
                catalogLeafChecks++;
                assert.equal(
                    bundleCtx.readSampleRecordField(rec, fieldPath, kind),
                    enExpected,
                    `readSampleRecordField(${kind}, ${recId}, ${fieldPath}) must match EN catalog`
                );
                const ruExpected = fieldPath.split('.').reduce((acc, part) => acc?.[part], ruSampleCat[section]?.[recId]);
                const pid = kind === 'project' ? rec.id : rec.projectId;
                assert.equal(
                    bundleCtx.localizedBuiltInSampleField(kind, rec, fieldPath, { projectId: pid }),
                    ruExpected,
                    `localizedBuiltInSampleField(${kind}, ${recId}, ${fieldPath}) must match RU catalog`
                );
            }
        }
    }
    assert.ok(catalogLeafChecks >= 330, `verified all ${catalogLeafChecks} sample catalog keys`);

    // Nested createLocalizedFieldSession / resolveLocalizedFieldSession must preserve canonical values on no-op/cancel and resolve edits.
    const nestedNameSession = bundleCtx.createLocalizedFieldSession('person', realSilver, 'names.first', { projectId: 'whiskerfield' });
    assert.equal(nestedNameSession.originalValue, 'Silver');
    assert.equal(nestedNameSession.displayedValue, 'Сильвер');
    assert.equal(nestedNameSession.isLocalizedSample, true);
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('Сильвер', nestedNameSession) }, { value: 'Silver', changed: false });
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('  Сильвер ', nestedNameSession, { clean: v => v.trim() }) }, { value: 'Silver', changed: false });
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('Silver-Edited', nestedNameSession) }, { value: 'Silver-Edited', changed: true });

    const attrSession = bundleCtx.createLocalizedFieldSession('person', realSilver, 'attributes.wf-occu-silver.value', { projectId: 'whiskerfield' });
    assert.equal(attrSession.originalValue, 'Family historian');
    assert.equal(attrSession.displayedValue, 'Семейный историк');
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('Семейный историк', attrSession) }, { value: 'Family historian', changed: false });

    const checklistSession = bundleCtx.createLocalizedFieldSession('note', realNote, 'checklist.wf-note-mum-born-check-1.text', { projectId: 'whiskerfield' });
    assert.equal(checklistSession.originalValue, 'Find the original 1972 entry');
    assert.equal(checklistSession.displayedValue, 'Найти исходную запись 1972 года');
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('Найти исходную запись 1972 года', checklistSession) }, { value: 'Find the original 1972 entry', changed: false });

    const boardAssetSession = bundleCtx.createLocalizedFieldSession('board', realBoard, `assets.${boardAssetId}.displayName`, { projectId: 'whiskerfield' });
    assert.equal(boardAssetSession.originalValue, 'William at the press');
    assert.equal(boardAssetSession.displayedValue, 'Уильям у пресса');
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession('Уильям у пресса', boardAssetSession) }, { value: 'William at the press', changed: false });

    // Array insert/reorder stability: shifting attributes before seeded attribute must not break lookup.
    realSilver.attributes.unshift({ id: 'extra-temp-attr', value: 'Temp Custom' });
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('person', realSilver, 'attributes.wf-occu-silver.value', { projectId: 'whiskerfield' }),
        'Семейный историк'
    );
    realSilver.attributes.shift();

    // Provenance hardening: reject missing project ownership, projectId mismatches, deleted/removed records, replaced nested objects, detached copies, and forged currentValue.
    const projectionWithoutProject = { ...realSilver, projectId: undefined };
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', projectionWithoutProject, 'names', null), false);
    assert.equal(bundleCtx.localizedBuiltInSampleField('person', projectionWithoutProject, 'names.first'), 'Silver');

    const copiedToUserProject = { ...realNote, projectId: 'p-user' };
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('note', copiedToUserProject, 'body', 'whiskerfield'), false);
    assert.equal(bundleCtx.localizedBuiltInSampleField('note', copiedToUserProject, 'body', { projectId: 'whiskerfield' }), realNote.body);

    const tempRemovedNote = realSampleData.notes.find(n => n.id === 'wf-note-felix');
    const noteIdx = realSampleData.notes.indexOf(tempRemovedNote);
    realSampleData.notes.splice(noteIdx, 1);
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('note', tempRemovedNote, 'title', 'whiskerfield'), false);
    assert.equal(bundleCtx.localizedBuiltInSampleField('note', tempRemovedNote, 'title', { projectId: 'whiskerfield' }), tempRemovedNote.title);
    realSampleData.notes.splice(noteIdx, 0, tempRemovedNote);
    tempRemovedNote.deleted = true;
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('note', tempRemovedNote, 'title', 'whiskerfield'), false);
    delete tempRemovedNote.deleted;

    const origSilverAttr = realSilver.attributes[0];
    realSilver.attributes[0] = { ...origSilverAttr };
    assert.equal(
        bundleCtx.isUnchangedBuiltInSampleField('person', realSilver, 'attributes.wf-occu-silver.value', 'whiskerfield'),
        false,
        'replacing a nested fact object with an identical ID/value copy must revoke sample provenance'
    );
    assert.equal(
        bundleCtx.localizedBuiltInSampleField('person', realSilver, 'attributes.wf-occu-silver.value', { projectId: 'whiskerfield' }),
        'Family historian'
    );
    realSilver.attributes[0] = origSilverAttr;

    const detachedForgedSilver = {
        id: 'wf-silver',
        projectId: 'whiskerfield',
        names: { prefix: '', first: 'Silver', middle: '', last: 'Whiskerfield', maiden: '', suffix: '' }
    };
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', detachedForgedSilver, 'names', 'whiskerfield'), false);
    assert.equal(bundleCtx.localizedBuiltInSampleField('person', detachedForgedSilver, 'names.first', { projectId: 'whiskerfield' }), 'Silver');

    const originalNoteBody = realNote.body;
    realNote.body = 'User modified canonical text';
    assert.equal(
        bundleCtx.isUnchangedBuiltInSampleField('note', realNote, 'body', 'whiskerfield', originalNoteBody),
        false,
        'forged currentValue must not authorize modified record'
    );
    realNote.body = originalNoteBody;

    // Projection-safe authored tracking: marking silver's names.first authored protects Tree projections sharing names.
    const editableSilver = realSampleData.people.find(p => p.id === 'wf-luna');
    const lunaOccProjection = { ...editableSilver, id: 'luna-occ-2', canonicalPersonId: 'wf-luna' };
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', lunaOccProjection, 'names', 'whiskerfield'), true);
    bundleCtx.markBuiltInSampleFieldAuthored(editableSilver, 'names.first');
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', editableSilver, 'names', 'whiskerfield'), false);
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', lunaOccProjection, 'names', 'whiskerfield'), false);
    assert.equal(bundleCtx.localizedBuiltInSampleField('person', lunaOccProjection, 'names.first', { projectId: 'whiskerfield' }), 'Luna');

    // Shared sample place alias search: linked seeded place resolves RU alias (Поуфорд) without blanket-translating free text or cross-project records.
    const silverPlaceHaystack = bundleCtx.personSearchHaystack(realSilver, ['Pawford, North Yorkshire, England']);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('поуфорд'), silverPlaceHaystack), true,
        'personSearchHaystack must include sample place alias for linked seeded birth/death place');
    const unseededFreePlacePerson = {
        id: 'custom-place-p1', projectId: 'whiskerfield',
        names: { first: 'Custom', last: 'Person' },
        birth: { placeText: 'Pawford, North Yorkshire, England' }
    };
    const freePlaceHaystack = bundleCtx.personSearchHaystack(unseededFreePlacePerson, ['Pawford, North Yorkshire, England']);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('поуфорд'), freePlaceHaystack), false,
        'unseeded free-text place must not add Russian place alias');
    const userProjectLinkedPlacePerson = {
        id: 'custom-p-user', projectId: 'p-user',
        names: { first: 'Custom', last: 'Person' },
        birth: { placeId: 'wf-place-pawford' }
    };
    assert.equal(
        bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('поуфорд'), bundleCtx.personSearchHaystack(userProjectLinkedPlacePerson, ['Pawford'])),
        false,
        'non-sample project person must not receive sample place alias'
    );

    // Search haystack colliding additional strings must never blanket-translate in RU.
    const silverHaystackCollision = bundleCtx.personSearchHaystack(realSilver, ['Archive', 'Silver']);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('архив'), silverHaystackCollision), false);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('сильвер'), silverHaystackCollision), true, 'seeded Silver keeps own sample name alias');
    const unseededAdditionalPerson = { id: 'custom-p1', projectId: 'whiskerfield', names: { first: 'Custom', last: 'Person' } };
    const unseededHaystack = bundleCtx.personSearchHaystack(unseededAdditionalPerson, ['Archive', 'Silver']);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('архив'), unseededHaystack), false);
    assert.equal(bundleCtx.personSearchMatches(bundleCtx.personSearchTokens('сильвер'), unseededHaystack), false);

    // Picker labels preserve non-translatable technical archive filenames, placeholder labels, and UI event titles cleanly.
    const archiveFile = realSampleData.archiveFiles.find(f => f.id === 'wf-file-register-2004');
    assert.equal(bundleCtx.rpRecordPickerLabel('file', archiveFile), 'pawford-household-register-2004.jpg');
    assert.equal(bundleCtx.rpRecordPickerLabel('event', { id: 'event-silver-birth', projectId: 'whiskerfield', title: 'Birth' }), 'Рождение');
    assert.equal(bundleCtx.rpRecordPickerLabel('event', { id: 'event-own', projectId: 'p-user', title: 'Birth' }), 'Рождение',
        'built-in event titles follow the language in every project');
    assert.equal(bundleCtx.rpRecordPickerLabel('person', realSilver, 'first'), 'Сильвер');
    assert.equal(
        bundleCtx.rpRecordPickerLabel('person', { id: 'unk-f', projectId: 'whiskerfield', meta: { placeholderRole: 'father' }, names: {} }),
        'Неизвестный отец'
    );
    bundleCtx.state.language = 'en';
    assert.equal(
        bundleCtx.rpRecordPickerLabel('person', { id: 'unk-f', projectId: 'whiskerfield', meta: { placeholderRole: 'father' }, names: {} }),
        'Unknown father'
    );
    bundleCtx.state.language = 'ru';

    // Connected resource dialogs name the person as the rest of the interface does (#977).
    const filesModalSrc = fs.readFileSync(path.join(root, 'src/modules/people/person-panel.js'), 'utf8');
    const sideCardsSrc = fs.readFileSync(path.join(root, 'src/modules/people/relationship-possible-matches.js'), 'utf8');
    const sideCardHandlers = {};
    const openedPickers = [];
    Object.assign(bundleCtx, {
        getPerson: id => realSampleData.people.find(person => person.id === id) || null,
        openConnectedFilesModal: options => openedPickers.push(options),
        openAddPhotosForPersonDraftModal: options => openedPickers.push(options),
        openNoteLinkPickerModal: options => openedPickers.push(options),
        readAddPersonPhotoIds: () => [], readAddPersonFileIds: () => [], readAddPersonNoteIds: () => [],
        refreshAddPersonAttachmentCounts() {}, openNestedModal() {},
        modalBackdrop: { querySelector: selector => ({ addEventListener: (_type, handler) => { sideCardHandlers[selector] = handler; } }) }
    });
    vm.runInContext(filesModalSrc.slice(filesModalSrc.indexOf('function getArchiveFilesForPerson('), filesModalSrc.indexOf('function getNotesForPerson(')),
        bundleCtx, { filename: 'person-files-modal.js' });
    vm.runInContext(sideCardsSrc.slice(sideCardsSrc.indexOf('function bindAddPersonSideCards(')), bundleCtx, { filename: 'person-side-cards.js' });
    const personDialogNames = person =>
    {
        openedPickers.length = 0;
        if (person) bundleCtx.openPersonFilesModal(person.id);
        bundleCtx.bindAddPersonSideCards(person);
        for (const card of ['photos', 'files', 'note']) sideCardHandlers[`[data-add-person-${card}]`]();
        return openedPickers.map(options => options.subjectLabel || options.subtitle);
    };
    const linkNotesTo = name => bundleCtx.i18nT('shared:recordPicker.linkNotesToNamed', { name });
    const namedDialogs = name => [name, name, name, linkNotesTo(name)];
    const silverStored = JSON.stringify(realSilver);
    assert.deepEqual(personDialogNames(realSilver), namedDialogs('Сильвер Вискерфильд'));
    assert.equal(bundleCtx.rpRecordPickerLabel('person', realSilver), 'Сильвер Вискерфильд');
    assert.deepEqual(personDialogNames(null), namedDialogs('Новый человек').slice(1));
    // An edited segment stays as typed while the unchanged surname keeps its translation.
    realSilver.names.first = 'Archie';
    assert.deepEqual(personDialogNames(realSilver), namedDialogs('Archie Вискерфильд'));
    assert.equal(bundleCtx.rpRecordPickerLabel('person', realSilver), 'Archie Вискерфильд');
    realSilver.names.first = 'Silver';
    const authoredPerson = { id: 'authored-silver', projectId: 'whiskerfield', names: { first: 'Silver', last: 'Whiskerfield' } };
    realSampleData.people.push(authoredPerson);
    assert.deepEqual(personDialogNames(authoredPerson), namedDialogs('Silver Whiskerfield'));
    realSampleData.people.pop();
    bundleCtx.state.language = 'en';
    assert.deepEqual(personDialogNames(realSilver), namedDialogs('Silver Whiskerfield'));
    bundleCtx.state.language = 'ru';
    assert.equal(JSON.stringify(realSilver), silverStored, 'opening the dialogs must not change the person');

    assert.equal(realSampleData.notes.filter(note => note.projectId === 'whiskerfield').length, 21, 'all notes of the sample project loaded');
    for (const realNote of realSampleData.notes)
    {
        assert.equal(
            bundleCtx.isUnchangedBuiltInSampleField('note', realNote, 'body', realNote.projectId),
            true,
            `seeded note ${realNote.id} must have provenance after whiskerfield-research.js`
        );
    }
    vm.runInContext(
        sharedActionsSrc.slice(sharedActionsSrc.indexOf('function richTextDeltasEqual('), sharedActionsSrc.indexOf('function normalizeCentralNoteTimestamp(')),
        bundleCtx,
        { filename: 'shared-actions-rich-text-equality.js' }
    );
    for (const realNote of realSampleData.notes)
    {
        if (!realNote.bodyDelta) continue;
        const displayed = bundleCtx.localizedNoteBodyDelta(realNote.bodyDelta, realNote.projectId, realNote);
        const roundtrip = bundleCtx.transferLocalizedRichTextFormatting(realNote.bodyDelta, displayed);
        assert.equal(bundleCtx.richTextDeltasEqual(realNote.bodyDelta, roundtrip), true,
            `unchanged localized Delta roundtrip for ${realNote.id} must not create a canonical edit`);
    }
    const localizedDaisy = bundleCtx.localizedNoteBodyText(realNote.body, 'whiskerfield', realNote);
    assert.notEqual(localizedDaisy.split('\n')[0], realNote.body.split('\n')[0], 'Daisy first heading translates in RU');
    // Note info counts the words and characters of the text shown, not of the stored English (#980).
    const notesBrowserSrc = fs.readFileSync(path.join(root, 'src/modules/notes/browser.js'), 'utf8');
    for (const name of ['noteBodyDisplayText', 'renderNoteInfoSection'])
        vm.runInContext(notesBrowserSrc.slice(notesBrowserSrc.indexOf(`function ${name}(`)).split('\n}')[0] + '\n}', bundleCtx, { filename: `${name}.js` });
    vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/rich-text.js'), 'utf8'), bundleCtx, { filename: 'rich-text.js' });
    Object.assign(bundleCtx, { notesText: key => key, formatNoteInfoDate: () => '', renderNoteEditorSection: section => section.body });
    const infoCounts = note => [...bundleCtx.renderNoteInfoSection(note).matchAll(/<strong>\s*(\d+)\s*<\/strong>/g)].map(match => Number(match[1]));
    const countsOf = text => [text.trim() ? text.trim().split(/\s+/).length : 0, text.length];
    for (const language of ['ru', 'en'])
    {
        bundleCtx.state.language = language;
        for (const realNote of realSampleData.notes)
            assert.deepEqual(infoCounts(realNote), countsOf(bundleCtx.localizedNoteBodyText(realNote.body, realNote.projectId, realNote)), `${language} counts of ${realNote.id}`);
    }
    bundleCtx.state.language = 'ru';
    assert.notDeepEqual(infoCounts(realNote), countsOf(realNote.body));
    assert.deepEqual(infoCounts({ id: 'own', projectId: 'whiskerfield', body: 'Three plain words' }), [3, 17]);
    assert.deepEqual(infoCounts({ id: 'empty', projectId: 'whiskerfield', body: '' }), [0, 0]);

    // Name prefix and suffix suggestions follow the interface language, also after a switch (#979).
    const affixElement = (extra = {}) => ({
        dataset: {}, attributes: {}, handlers: {}, hidden: true, innerHTML: '', value: '',
        setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; },
        addEventListener(type, handler) { this.handlers[type] = handler; },
        dispatchEvent(event) { this.handlers[event.type]?.(event); }, ...extra
    });
    bundleCtx.Event = class { constructor(type) { this.type = type; } };
    const affixField = (kind, value = '') =>
    {
        const input = affixElement({ id: kind, value }), list = affixElement();
        const field = affixElement({ dataset: { nameAffixKind: kind },
            querySelector: selector => selector === '[data-name-affix-input]' ? input : list });
        bundleCtx.bindNameAffixComboboxes({ querySelectorAll: () => [field] });
        return { input, options: () =>
        {
            input.handlers.focus();
            return [...list.innerHTML.matchAll(/<strong[^>]*>([^<]*)</g)].map(match => match[1]);
        } };
    };
    const prefixField = affixField('prefix'), suffixField = affixField('suffix');
    const suggestions = {
        en: [['Dr.', 'Prof.', 'Rev.', 'Sir', 'Lady', 'Capt.'], ['Jr.', 'Sr.', 'II', 'III', 'IV', 'PhD']],
        ru: [['д-р', 'проф.', 'преподобный', 'сэр', 'леди', 'капитан'], ['мл.', 'ст.', 'II', 'III', 'IV', 'PhD']],
        uk: [['д-р', 'проф.', 'преподобний', 'сер', 'леді', 'капітан'], ['мол.', 'ст.', 'II', 'III', 'IV', 'PhD']]
    };
    for (const language of ['en', 'uk', 'ru'])
    {
        bundleCtx.state.language = language;
        assert.deepEqual([prefixField.options(), suffixField.options()], suggestions[language], `${language} name suggestions`);
    }
    // Typing narrows the list, Enter takes the suggestion as shown, and stored or typed values stay.
    prefixField.input.value = 'про';
    assert.deepEqual(prefixField.options(), ['проф.']);
    prefixField.input.handlers.keydown({ key: 'Enter', preventDefault() {} });
    assert.equal(prefixField.input.value, 'проф.');
    for (const stored of ['Dr.', 'Граф'])
    {
        const field = affixField('prefix', stored);
        assert.deepEqual(field.options(), []);
        assert.equal(field.input.value, stored);
        const person = { id: 'titled', projectId: 'whiskerfield', names: { prefix: stored, first: 'Anna' } };
        assert.equal(bundleCtx.peopleDisplayPersonName(person), `${stored} Anna`, 'a stored title is never translated');
    }

    // The notes picker previews the translated rich body, with its formatting (#978).
    vm.runInContext(pickerRecordsSrc.slice(pickerRecordsSrc.indexOf('function rpRecordIds('), pickerRecordsSrc.indexOf('function rpOpenSourcePicker(')),
        bundleCtx, { filename: 'note-picker.js' });
    Object.assign(bundleCtx, { validProjectById: () => true, openResourcePicker: adapter => adapter });
    const notePreview = note => bundleCtx.rpOpenNotePicker({ projectId: 'whiskerfield', onSave() {} }).preview(note);
    const previewProse = note => notePreview(note).split('<div class="rp-note-prose">')[1];
    const renderedBody = delta => bundleCtx.renderRichTextDeltaHtml(delta) + '</div></article>';
    const storedNotes = JSON.stringify(realSampleData.notes);
    for (const realNote of realSampleData.notes.filter(note => note.projectId === 'whiskerfield'))
    {
        const translated = previewProse(realNote);
        if (realNote.body) assert.match(translated, /[А-Яа-я]{4}/, `${realNote.id} previews in Russian`);
        if (!realNote.bodyDelta) continue;
        assert.equal(translated, renderedBody(bundleCtx.localizedNoteBodyDelta(realNote.bodyDelta, realNote.projectId, realNote)));
        const tags = html => html.match(/<\/?(?:h\d|p|li|ul|ol|blockquote|strong|em)\b/g);
        assert.deepEqual(tags(translated), tags(renderedBody(realNote.bodyDelta)), `${realNote.id} keeps its formatting`);
        bundleCtx.state.language = 'en';
        assert.equal(previewProse(realNote), renderedBody(realNote.bodyDelta));
        bundleCtx.state.language = 'ru';
    }
    const visitNote = realSampleData.notes.find(note => note.id === 'wf-note-archive-visit');
    assert.match(previewProse(visitNote), /[А-Яа-я]{4}/);
    // An edited body shows as typed, while the unchanged title stays localized.
    const visitBody = { body: visitNote.body, bodyDelta: visitNote.bodyDelta };
    Object.assign(visitNote, { body: 'My own plan', bodyDelta: { ops: [{ insert: 'My own ' }, { insert: 'plan', attributes: { bold: true } }, { insert: '\n' }] } });
    assert.equal(previewProse(visitNote), renderedBody(visitNote.bodyDelta));
    assert.match(notePreview(visitNote), new RegExp(bundleCtx.i18nT('sample:notes.wf-note-archive-visit.title')));
    Object.assign(visitNote, visitBody);
    // A plain sample note uses the translated text; authored notes stay as stored.
    visitNote.bodyDelta = null;
    assert.equal(previewProse(visitNote), bundleCtx.renderRichTextDeltaHtml(null, bundleCtx.localizedNoteBodyText(visitNote.body, 'whiskerfield', visitNote)) + '</div></article>');
    visitNote.bodyDelta = visitBody.bodyDelta;
    const authoredNote = { ...visitNote, id: 'note-authored' };
    assert.equal(previewProse(authoredNote), renderedBody(visitNote.bodyDelta));
    assert.equal(JSON.stringify(realSampleData.notes), storedNotes, 'previews must not change stored notes');

    const nonSeedNote = { id: 'note-user-runtime', projectId: 'whiskerfield', body: realNote.body };
    realSampleData.notes.push(nonSeedNote);
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('note', nonSeedNote, 'body', 'whiskerfield'), false);
    assert.equal(bundleCtx.localizedNoteBodyText(nonSeedNote.body, 'whiskerfield', nonSeedNote), realNote.body);

    // Stage 3 Slice 3.3: people i18next namespace registration, RU plurals, templates, and field sessions
    assert.equal(
        vm.runInContext("Array.isArray(GENEO_I18N_NAMESPACES) && GENEO_I18N_NAMESPACES.includes('people')", bundleCtx),
        true,
        'people namespace must be registered'
    );
    bundleCtx.state.language = 'ru';
    assert.equal(bundleCtx.i18nT('people:directory.peopleDeleted', { count: 1 }), 'Удалён 1 человек.');
    assert.equal(bundleCtx.i18nT('people:directory.peopleDeleted', { count: 2 }), 'Удалено 2 человека.');
    assert.equal(bundleCtx.i18nT('people:directory.peopleDeleted', { count: 5 }), 'Удалено 5 человек.');
    assert.equal(
        bundleCtx.i18nT('people:review.findings.templates.deathBeforeBirthSummary', {
            person: 'Сильвер',
            death: '1900',
            birth: '1920'
        }),
        'Сильвер: смерть (1900) указана раньше рождения (1920).'
    );
    bundleCtx.state.language = 'en';
    assert.equal(bundleCtx.i18nT('people:directory.peopleDeleted', { count: 2 }), '2 people deleted.');
    bundleCtx.state.language = 'ru';

    const silverSession = bundleCtx.createLocalizedFieldSession('person', realSilver, 'names.first', { projectId: 'whiskerfield' });
    assert.equal(silverSession.displayedValue, 'Сильвер');
    assert.equal(silverSession.isLocalizedSample, true);
    const unchangedResolve = bundleCtx.resolveLocalizedFieldSession('Сильвер', silverSession);
    assert.equal(unchangedResolve.value, 'Silver');
    assert.equal(unchangedResolve.changed, false);
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', realSilver, 'names.first', 'whiskerfield'), true,
        'no-op resolved session must preserve sample provenance');
    const authoredSilverResolve = bundleCtx.resolveLocalizedFieldSession('Archive', silverSession);
    assert.equal(authoredSilverResolve.value, 'Archive');
    assert.equal(authoredSilverResolve.changed, true);
    // Before commit, provenance remains true; commit marks authored.
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', realSilver, 'names.first', 'whiskerfield'), true);
    bundleCtx.markBuiltInSampleFieldAuthored(realSilver, 'names.first');
    assert.equal(bundleCtx.isUnchangedBuiltInSampleField('person', realSilver, 'names.first', 'whiskerfield'), false);

    // People form controls render the displayed sample text; binding their sessions must
    // still restore the stored English on an unchanged save in RU.
    const peopleFormSrc = fs.readFileSync(path.join(root, 'src/modules/people/person-form-fields.js'), 'utf8');
    vm.runInContext(peopleFormSrc.slice(peopleFormSrc.indexOf('const peopleLocalizedControlSessions'),
        peopleFormSrc.indexOf('function peopleReadPlaceInput(')), bundleCtx, { filename: 'people-form-sessions.js' });
    const pearlFirstRu = bundleCtx.localizedBuiltInSampleField('person', realPearl, 'names.first', { projectId: 'whiskerfield' });
    assert.notEqual(pearlFirstRu, realPearl.names.first);
    const pearlControl = { dataset: { sampleField: 'names.first' }, value: pearlFirstRu };
    const pearlRoot = { querySelectorAll: selector => selector === '[data-sample-field]' ? [pearlControl] : [] };
    bundleCtx.bindPeopleFormRegionSessions(pearlRoot, realPearl);
    const pearlUnchanged = bundleCtx.readPeopleFormControl(pearlControl);
    assert.equal(pearlUnchanged.value, realPearl.names.first, 'unchanged RU People form field keeps the stored English');
    assert.equal(pearlUnchanged.changed, false);
    pearlControl.value = 'Perla';
    assert.deepEqual([bundleCtx.readPeopleFormControl(pearlControl).value, bundleCtx.readPeopleFormControl(pearlControl).changed], ['Perla', true]);

    // Archive (#671): folder paths and source fields show seed text in RU, keep the stored
    // English for search, and stop translating once the user edits them.
    const archiveSlice = (rel, from, to) =>
    {
        const src = fs.readFileSync(path.join(root, rel), 'utf8');
        return to ? src.slice(src.indexOf(from), src.indexOf(to)) : src;
    };
    Object.assign(bundleCtx, {
        archiveFilePersonIds: () => [], archiveNoteIdsForFile: () => [], archiveFilePlaceIds: () => [],
        archiveUniqueIds: ids => [...new Set((ids || []).filter(Boolean))], getPerson: () => null, getPlace: () => null,
        acquireProjectReadModel: () => ({ read: (key, domains, build) => build() })
    });
    vm.runInContext([
        archiveSlice('src/modules/archive/archive-sources.js'),
        archiveSlice('src/modules/archive/archive-folder-model.js'),
        archiveSlice('src/modules/archive/archive-library-model.js', 'function archiveSearchText(', 'function archiveFileHasLinks(')
    ].join('\n'), bundleCtx, { filename: 'archive-slice.js' });
    const marriages = realSampleData.archiveFolders.find(folder => folder.id === 'wf-folder-marriages');
    const marriagesRu = bundleCtx.i18nT('sample:archiveFolders.wf-folder-marriages.name');
    const familyRu = bundleCtx.i18nT('sample:archiveFolders.wf-folder-records.name');
    assert.notEqual(marriagesRu, 'Marriages');
    assert.equal(bundleCtx.archiveFolderPath('wf-folder-marriages'), `${familyRu} / ${marriagesRu}`);
    assert.equal(bundleCtx.archiveFolderPath('wf-folder-marriages', { canonical: true }), 'Family records / Marriages');
    assert.equal(bundleCtx.archiveFolderPath(null), bundleCtx.i18nT('archive:library.allFiles'));
    const searchFile = { id: 'af-test', projectId: 'whiskerfield', folderId: 'wf-folder-marriages', name: 'scan.jpg', description: '' };
    const seedSearch = bundleCtx.archiveSearchText(searchFile);
    assert.ok(seedSearch.includes('marriages'), 'original folder name stays searchable in RU');
    assert.ok(seedSearch.includes(marriagesRu.toLocaleLowerCase('ru')), 'displayed folder name is searchable');
    const folderSession = bundleCtx.createLocalizedFieldSession('archiveFolder', marriages, 'name', { projectId: 'whiskerfield' });
    assert.equal(folderSession.displayedValue, marriagesRu);
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession(marriagesRu, folderSession) }, { value: 'Marriages', changed: false });
    const renamed = bundleCtx.resolveLocalizedFieldSession('Weddings', folderSession);
    marriages.name = renamed.value;
    bundleCtx.markBuiltInSampleFieldAuthored(marriages, 'name');
    assert.equal(bundleCtx.archiveFolderDisplayName(marriages), 'Weddings');
    const editedSearch = bundleCtx.archiveSearchText(searchFile);
    assert.ok(editedSearch.includes('weddings') && !editedSearch.includes('marriages'), 'edited folder name replaces the seed name in search');
    const userFolder = { id: 'user-folder', projectId: 'whiskerfield', parentId: null, name: 'Marriages' };
    realSampleData.archiveFolders.push(userFolder);
    assert.equal(bundleCtx.archiveFolderPath('user-folder'), 'Marriages', 'new folders are authored text, never translated');

    const seedSource = realSampleData.sources.find(source => source.id === 'wf-source-archive');
    const seedSourceTitleRu = bundleCtx.i18nT('sample:sources.wf-source-archive.title');
    assert.equal(bundleCtx.archiveSourceDisplayTitle(seedSource), seedSourceTitleRu);
    const titleSession = bundleCtx.createLocalizedFieldSession('source', seedSource, 'title', { projectId: 'whiskerfield' });
    assert.equal(titleSession.displayedValue, seedSourceTitleRu);
    assert.equal(bundleCtx.resolveLocalizedFieldSession(seedSourceTitleRu, titleSession).value, seedSource.title, 'unchanged source form keeps the stored title');
    seedSource.title = bundleCtx.resolveLocalizedFieldSession('Pawford register (my copy)', titleSession).value;
    bundleCtx.markBuiltInSampleFieldAuthored(seedSource, 'title');
    assert.equal(bundleCtx.archiveSourceDisplayTitle(seedSource), 'Pawford register (my copy)');
    assert.equal(bundleCtx.archiveSourceDisplayField(seedSource, 'providedBy'), bundleCtx.i18nT('sample:sources.wf-source-archive.providedBy'), 'other seed fields stay localized');
    assert.equal(bundleCtx.archiveSourceDisplayTitle({ id: 'user-source', projectId: 'whiskerfield', title: 'Pawford County Archive — parish and household registers' }),
        'Pawford County Archive — parish and household registers', 'new sources show their authored title');
    assert.equal(bundleCtx.archiveSourceDisplayTitle({ id: 'empty-source', projectId: 'whiskerfield', title: '' }), bundleCtx.i18nT('archive:sources.untitled'));

    // Albums (#672): photo and album fields display seed text in RU, unchanged edit
    // sessions keep the stored English, and search covers stored and displayed text.
    const mediaSrc = archiveSlice('src/shared/media-and-album-model.js', 'function albumDisplayField(', 'function albumPickerSearchText(');
    const mediaModel = archiveSlice('src/shared/media-and-album-model.js');
    const pickerStart = mediaModel.indexOf('function albumPickerSearchText(');
    const pickerSearchSrc = mediaModel.slice(pickerStart, mediaModel.indexOf('\n}\n', pickerStart) + 3);
    const librarySearchSrc = archiveSlice('src/modules/albums/library.js', 'function photoSearchFields(', 'function albumPhotoSearchIndex(');
    vm.runInContext([mediaSrc, pickerSearchSrc, librarySearchSrc].join('\n'), bundleCtx, { filename: 'albums-slice.js' });
    const seedPhoto = realSampleData.media.find(photo => photo.id === 'wf-photo-family-table');
    const seedAlbum = realSampleData.albums.find(album => album.id === 'wf-al-family');
    const photoTitleRu = bundleCtx.i18nT('sample:photos.wf-photo-family-table.title');
    const photoCaptionRu = bundleCtx.i18nT('sample:photos.wf-photo-family-table.caption');
    const albumNameRu = bundleCtx.i18nT('sample:albums.wf-al-family.name');
    assert.notEqual(photoTitleRu, seedPhoto.title);
    assert.equal(bundleCtx.photoDisplayTitle(seedPhoto), photoTitleRu);
    assert.equal(bundleCtx.photoDisplayField(seedPhoto, 'caption'), photoCaptionRu);
    assert.equal(bundleCtx.albumDisplayField(seedAlbum, 'name'), albumNameRu);
    const photoFields = bundleCtx.photoSearchFields(seedPhoto);
    assert.ok(photoFields.includes(seedPhoto.title) && photoFields.includes(photoTitleRu), 'photo search covers stored and displayed titles');
    assert.deepEqual([...bundleCtx.albumSearchNames(seedAlbum)], [seedAlbum.name, albumNameRu]);
    const albumSearch = bundleCtx.albumPickerSearchText(seedAlbum);
    assert.ok(albumSearch.includes(seedAlbum.name.toLowerCase()) && albumSearch.includes(albumNameRu.toLocaleLowerCase('ru')));

    const captionSession = bundleCtx.createLocalizedFieldSession('photo', seedPhoto, 'caption', { projectId: 'whiskerfield', multiline: true });
    assert.equal(captionSession.displayedValue, photoCaptionRu);
    assert.deepEqual({ ...bundleCtx.resolveLocalizedFieldSession(photoCaptionRu, captionSession) }, { value: seedPhoto.caption, changed: false },
        'unchanged photo caption keeps the stored text');
    const photoTitleSession = bundleCtx.createLocalizedFieldSession('photo', seedPhoto, 'title', { projectId: 'whiskerfield' });
    const editedTitle = bundleCtx.resolveLocalizedFieldSession('Birthday table', photoTitleSession);
    assert.deepEqual({ ...editedTitle }, { value: 'Birthday table', changed: true });
    seedPhoto.title = editedTitle.value;
    bundleCtx.markBuiltInSampleFieldAuthored(seedPhoto, 'title');
    assert.equal(bundleCtx.photoDisplayTitle(seedPhoto), 'Birthday table', 'edited photo title is authored text');
    assert.equal(bundleCtx.photoDisplayField(seedPhoto, 'caption'), photoCaptionRu, 'other photo fields stay localized');
    const placeTextRu = bundleCtx.i18nT('sample:photos.wf-photo-family-table.placeText');
    assert.equal(bundleCtx.photoDisplayPlace(seedPhoto), placeTextRu, 'free-text seed place is displayed in RU');

    const albumNameSession = bundleCtx.createLocalizedFieldSession('album', seedAlbum, 'name', { projectId: 'whiskerfield' });
    assert.equal(bundleCtx.resolveLocalizedFieldSession(albumNameRu, albumNameSession).changed, false);
    seedAlbum.description = bundleCtx.resolveLocalizedFieldSession('Our gatherings', bundleCtx.createLocalizedFieldSession('album', seedAlbum, 'description', { projectId: 'whiskerfield' })).value;
    bundleCtx.markBuiltInSampleFieldAuthored(seedAlbum, 'description');
    assert.equal(bundleCtx.albumDisplayField(seedAlbum, 'description'), 'Our gatherings');
    assert.equal(bundleCtx.albumDisplayField(seedAlbum, 'name'), albumNameRu, 'album name stays localized after a description edit');
    assert.equal(bundleCtx.photoDisplayTitle({ id: 'user-photo', projectId: 'whiskerfield', title: 'Family table', filename: 'x.jpg' }), 'Family table',
        'new photos show their authored title');
    assert.equal(bundleCtx.photoDisplayTitle({ id: 'untitled', projectId: 'whiskerfield', title: '', filename: 'scan.jpg' }), 'scan.jpg');

    // Places (#673): place names, alternative names and saved filters display seed text in RU,
    // the editor maps an unchanged displayed name back to the stored one, and projected
    // event titles resolve through the shared tree catalog.
    const slice = (rel, from, to) =>
    {
        const src = archiveSlice(rel);
        const start = src.indexOf(from);
        return src.slice(start, to ? src.indexOf(to, start) : src.indexOf('\n}\n', start) + 3);
    };
    if (typeof bundleCtx.cleanEditFieldValue !== 'function') bundleCtx.cleanEditFieldValue = value => String(value ?? '').trim();
    vm.runInContext([
        slice('src/modules/places/place-record-helpers.js', 'function placeLocalizedDisplayText('),
        slice('src/modules/places/place-record-helpers.js', 'function placeAlternativeNames(', 'function normalizePlaceAlternativeNames('),
        slice('src/modules/places/editor.js', 'function placeEditorDisplayPairs(', 'function createPlaceEditorDraft('),
        slice('src/modules/places/directory.js', 'function placeSavedFilterDisplayField(')
    ].join('\n'), bundleCtx, { filename: 'places-slice.js' });
    const pawford = realSampleData.places.find(place => place.id === 'wf-place-pawford');
    bundleCtx.getPlace = id => realSampleData.places.find(place => place.id === id) || null;
    const pawfordRu = bundleCtx.i18nT('sample:places.wf-place-pawford.name');
    const pawfordAltRu = pawford.alternativeNames.map((name, index) => bundleCtx.i18nT('sample:places.wf-place-pawford.alternativeNames.' + index));
    assert.notEqual(pawfordRu, pawford.name);
    assert.equal(bundleCtx.placeLocalizedDisplayText(pawford), pawfordRu);
    assert.equal(bundleCtx.placeDisplayRecord(pawford).name, pawfordRu);
    assert.equal(bundleCtx.placeDisplayRecord(pawford).id, pawford.id, 'display copy keeps the canonical id');
    assert.deepEqual([...bundleCtx.placeDisplayAlternativeNames(pawford)], [...pawfordAltRu]);
    const placeDraft = { mode: 'edit', placeId: pawford.id, original: { alternativeNames: [...pawford.alternativeNames] } };
    assert.equal(bundleCtx.placeEditorDisplayedName(placeDraft, pawford.name), pawfordRu);
    assert.equal(bundleCtx.placeEditorCanonicalName(placeDraft, pawfordRu, [pawford.name]), pawford.name,
        'an unchanged displayed name saves the stored name');
    assert.equal(bundleCtx.placeEditorCanonicalName(placeDraft, 'Pawford Town', [pawford.name]), 'Pawford Town');
    assert.deepEqual([...bundleCtx.placeEditorCanonicalAlternatives(placeDraft, `${pawfordAltRu[0]}\nOld Pawford`)],
        [pawford.alternativeNames[0], 'Old Pawford']);
    pawford.name = 'Pawford Town';
    bundleCtx.markBuiltInSampleFieldAuthored(pawford, 'name');
    assert.equal(bundleCtx.placeLocalizedDisplayText(pawford), 'Pawford Town', 'an edited place name is authored text');
    assert.deepEqual([...bundleCtx.placeDisplayAlternativeNames(pawford)], [...pawfordAltRu], 'alternative names stay localized');

    const savedPlaceFilter = realSampleData.placeSavedFilters.find(filter => filter.id === 'wf-place-filter-whiskerfield');
    const savedFilterNameRu = bundleCtx.i18nT('sample:placeSavedFilters.wf-place-filter-whiskerfield.name');
    assert.equal(bundleCtx.placeSavedFilterDisplayField(savedPlaceFilter, 'name'), savedFilterNameRu);
    const filterSession = bundleCtx.createLocalizedFieldSession('placeSavedFilter', savedPlaceFilter, 'name', { projectId: 'whiskerfield' });
    assert.equal(bundleCtx.resolveLocalizedFieldSession(savedFilterNameRu, filterSession).value, savedPlaceFilter.name,
        'an unchanged saved filter name keeps the stored text');
    assert.equal(bundleCtx.placeSavedFilterDisplayField({ id: 'user-filter', projectId: 'whiskerfield', name: 'Whiskerfield places' }, 'name'),
        'Whiskerfield places', 'new saved filters show their authored name');

    assert.equal(bundleCtx.projectedEventTitleText('Marriage'), bundleCtx.i18nT('tree:timeline.titles.marriage'));
    assert.notEqual(bundleCtx.projectedEventTitleText('Birth of daughter'), 'Birth of daughter');
    assert.equal(bundleCtx.projectedEventTitleText('Graduation party'), 'Graduation party', 'authored event titles are not translated');

    console.log('i18next foundation, plurals and authored-content invariants passed (1000 RU non-sample search haystacks).');
})().catch(error =>
{
    console.error(error);
    process.exitCode = 1;
});
