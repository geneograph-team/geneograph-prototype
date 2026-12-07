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
    history: { state: null, replaceState: (_state, _title, href) => { sandbox.window.location.href = href; } },
    localStorage: {
        getItem: key => storage.has(key) ? storage.get(key) : null,
        setItem: (key, val) => storage.set(key, String(val))
    },
    document: { title: 'GeneoGraph - Interactive demo', documentElement: { lang: 'en' } },
    Element: class {},
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    state: { language: 'en', selectedProjectId: 'p1', projectOpen: false },
    sampleData: {
        projects: [
            { id: 'p1', name: 'Whiskerfield Family Tree', meta: { builtInSample: true } },
            { id: 'p-user', name: 'User Research' }
        ]
    },
    currentProjectId: () => sandbox.state.selectedProjectId,
    render: () => {},
    escapeHtml: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
});
sandbox.globalThis = sandbox;

// Load i18n foundation + legacy catalog/runtime + person-name-helpers in real script order.
const scripts = [
    'src/localization/i18n.js',
    'src/localization/shared-projects.js',
    'src/localization/family-people.js',
    'src/localization/geneograph.js',
    'src/localization/albums-archive.js',
    'src/localization/notes-places-terms.js',
    'src/localization/sample-data.js',
    'src/localization/catalog.js',
    'src/localization/plurals.js',
    'src/localization/runtime.js',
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
assert.equal(initializeLanguage('https://example.test/', null, 'ru'), 'en');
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
assert.equal(sandbox.i18nT('projects:gedcom.errors.parseTimeout'), 'Превышено время разбора файла GEDCOM.');
assert.equal(sandbox.i18nT('projects:gedcom.errors.mappingTimeout'), 'Превышено время преобразования записей GEDCOM.');
assert.equal(sandbox.i18nT('projects:gedcom.errors.parseTimeout', { lng: 'en' }), 'The GEDCOM file took too long to parse.');
assert.equal(sandbox.i18nT('projects:gedcom.errors.mappingTimeout', { lng: 'en' }), 'The GEDCOM file took too long to map.');
assert.equal(sandbox.i18nT('settings:about.developmentBuild', { revision: 'abc1234' }), 'Сборка для разработки (abc1234)');

// Missing key in RU falls back to EN cleanly.
sandbox.i18nRegisterResources('en', 'settings', { testOnlyFallback: 'English fallback text' });
assert.equal(sandbox.i18nT('settings:testOnlyFallback'), 'English fallback text');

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

// 4. Migrated subtree boundary: skips [data-i18n-migrated], allows nested [data-i18n-legacy].
const makeEl = (attrs = {}, parent = null) =>
{
    const el = {
        attrs, parent,
        contains(other)
        {
            let cur = other;
            while (cur) { if (cur === this) return true; cur = cur.parent; }
            return false;
        },
        closest(selector)
        {
            const keys = selector.split(',').map(s => s.trim().replace(/^\[|\]$/g, ''));
            let cur = this;
            while (cur)
            {
                if (keys.some(k => k in cur.attrs)) return cur;
                cur = cur.parent;
            }
            return null;
        }
    };
    return el;
};
const modal = makeEl({ 'data-i18n-migrated': '' });
const migratedChild = makeEl({}, modal);
const legacyIsland = makeEl({ 'data-i18n-legacy': '' }, modal);
const legacyIslandChild = makeEl({}, legacyIsland);
const outside = makeEl({});
assert.equal(sandbox.isInsideMigratedI18nSubtree(migratedChild), true, 'migrated subtree is skipped by legacy walker');
assert.equal(sandbox.isInsideMigratedI18nSubtree(legacyIslandChild), false, 'nested legacy island inside migrated modal still translates');
assert.equal(sandbox.isInsideMigratedI18nSubtree(outside), false, 'unmigrated UI outside boundary still translates');

// 5. Non-negotiable authored-content boundary invariants.
sandbox.setLanguage('ru', false);
// Inside built-in Whiskerfield (p1, meta.builtInSample === true): sample data localizes.
sandbox.state.selectedProjectId = 'p1';
assert.equal(sandbox.isBuiltInSampleProject(), true);
const sampleSilver = sandbox.localizedDataFieldValue('Silver Whiskerfield');
assert.notEqual(sampleSilver, 'Silver Whiskerfield', 'built-in Whiskerfield sample localizes in RU');

// A project ID alone cannot authorize sample translations, even with an active p1.
const originalProject = sandbox.sampleData.projects[0];
sandbox.sampleData.projects[0] = { id: 'p1', name: 'Whiskerfield Family Tree' };
assert.equal(sandbox.isBuiltInSampleProject(), false);
assert.equal(sandbox.localizedDataFieldValue('Silver Whiskerfield'), 'Silver Whiskerfield');
assert.equal(sandbox.translateText('Silver Whiskerfield'), 'Silver Whiskerfield');
sandbox.sampleData.projects = [sandbox.sampleData.projects[1]];
assert.equal(sandbox.isBuiltInSampleProject('p1'), false);
sandbox.sampleData.projects.unshift(originalProject);
assert.equal(sandbox.isBuiltInSampleProject(), true);
assert.equal(sandbox.localizedDataFieldValue('Silver Whiskerfield'), sampleSilver);

// Outside Whiskerfield (user project p-user): NEVER translate authored/imported research content!
sandbox.state.selectedProjectId = 'p-user';
assert.equal(sandbox.isBuiltInSampleProject(), false);
assert.equal(sandbox.localizedDataFieldValue('Silver Whiskerfield'), 'Silver Whiskerfield', 'non-sample person name is never translated');
assert.equal(sandbox.localizedDataFieldValue('Pawford'), 'Pawford', 'non-sample place matching sample name is never translated');
assert.equal(sandbox.localizedDataFieldValue('Archive'), 'Archive', 'non-sample authored value matching UI key is never translated');
assert.equal(sandbox.localizedNoteBodyText('Silver Whiskerfield\nArchive'), 'Silver Whiskerfield\nArchive', 'non-sample note body is never translated');
assert.equal(sandbox.translateText('Silver Whiskerfield'), 'Silver Whiskerfield', 'RU_DATA does not leak into non-sample translateText');

const nonSamplePerson = { projectId: 'p-user', names: { first: 'Silver', last: 'Whiskerfield' } };
const haystack = sandbox.personSearchHaystack(nonSamplePerson);
assert.ok(haystack.includes('silver whiskerfield'), 'non-sample search preserves canonical name');
assert.ok(!haystack.includes('сильвер'), 'non-sample search does not leak Whiskerfield RU translation');

// 6. Verify non-sample search results and absence of legacy translation cache growth.
// Performance comparisons use the existing matched Diagnostics protocol, not a time gate.
const beforeSearchCache = vm.runInContext('localizationTextCache.size', sandbox);
for (let i = 0; i < 1000; i++)
{
    const haystack = sandbox.personSearchHaystack({ projectId: 'p-user', names: { first: 'Person' + i, last: 'Surname' + i } });
    assert.equal(haystack, `person${i} surname${i} person${i} surname${i}`);
}
assert.equal(vm.runInContext('localizationTextCache.size', sandbox), beforeSearchCache);

// 7. Record-picker captions: preserve authored values even inside the sample project.
sandbox.sampleData.notes = [
    { id: 'seed-note', projectId: 'p1', title: 'Silver Whiskerfield' },
    { id: 'user-note', projectId: 'p-user', title: 'Archive' }
];
sandbox.sampleData.people = [
    { id: 'seed-person', projectId: 'p1', names: { first: 'Silver', last: 'Whiskerfield' } }
];
sandbox.sampleData.places = [
    { id: 'seed-place', projectId: 'p1', name: 'Pawford' }
];
sandbox.sampleData.sources = [
    { id: 'seed-source', projectId: 'p1', title: 'Archive' }
];
sandbox.sampleData.media = [
    { id: 'seed-photo', projectId: 'p1', title: 'Silver Whiskerfield', filename: 'original.jpg' }
];
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/resource-picker-records.js'), 'utf8'), sandbox);
const seedNote = sandbox.sampleData.notes[0];
const userNote = sandbox.sampleData.notes[1];
const label = record => sandbox.rpRecordPickerLabel('note', record);
sandbox.state.selectedProjectId = 'p1';
assert.equal(label(seedNote), sampleSilver);
assert.equal(label({ ...seedNote, id: 'new-note' }), 'Silver Whiskerfield');
assert.equal(label({ ...seedNote, title: 'Archive' }), 'Archive');
assert.equal(label({ ...seedNote, projectId: 'p-user' }), 'Silver Whiskerfield');
assert.equal(label(userNote), 'Archive');
const seedPhoto = sandbox.sampleData.media[0];
assert.equal(sandbox.rpRecordPickerLabel('photo', seedPhoto), sampleSilver);
assert.equal(sandbox.rpRecordPickerLabel('photo', { ...seedPhoto, title: '', filename: seedPhoto.title }), seedPhoto.title);
sandbox.sampleData.projects[0] = { id: 'p1' };
assert.equal(label(seedNote), 'Silver Whiskerfield');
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
assert.equal(label(seedNote), 'Silver Whiskerfield');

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
sandbox.state.selectedProjectId = 'p1';
const seedPerson = sandbox.sampleData.people[0];
const seedPlace = sandbox.sampleData.places[0];
const seedSource = sandbox.sampleData.sources[0];
const filterLabel = (recordKind, records, label, nameField) => sandbox.sharedFilterOptionLabel({
    getOptions: () => [{ value: 'sample', label, recordKind, records, nameField }]
}, 'sample');
assert.equal(filterLabel('person', [seedPerson], 'Silver Whiskerfield'), sampleSilver);
assert.equal(filterLabel('person', [{ ...seedPerson, id: 'new-person' }], 'Silver Whiskerfield'), 'Silver Whiskerfield');
assert.equal(filterLabel('person', [{ ...seedPerson, names: { first: 'Archive' } }], 'Archive'), 'Archive');
const seedSurname = sandbox.rpRecordPickerLabel('person', seedPerson, 'last');
assert.equal(filterLabel('person', [seedPerson], 'Whiskerfield', 'last'), seedSurname);
assert.equal(filterLabel('person', [seedPerson, { ...seedPerson, id: 'new-person' }], 'Whiskerfield', 'last'), 'Whiskerfield');
assert.equal(filterLabel('place', [seedPlace], 'Pawford'), sandbox.rpRecordPickerLabel('place', seedPlace));
assert.equal(filterLabel('place', [{ ...seedPlace, name: 'Archive' }], 'Archive'), 'Archive');
assert.equal(filterLabel('source', [seedSource], 'Archive'), sandbox.translateText('Archive'));
assert.equal(filterLabel('source', [{ ...seedSource, id: 'new-source' }], 'Archive'), 'Archive');
assert.equal(filterLabel('source', [{ ...seedSource, projectId: 'p-user' }], 'Archive'), 'Archive');
assert.equal(filterLabel('source', [seedSource], 'Different field'), 'Different field');
assert.ok(!sandbox.personSearchHaystack({ ...seedPerson, id: 'new-person' }, [], { localizeSample: false }).includes('сильвер'));
sandbox.sampleData.projects[0] = { id: 'p1' };
assert.equal(filterLabel('person', [seedPerson], 'Silver Whiskerfield'), 'Silver Whiskerfield');
sandbox.sampleData.projects[0] = originalProject;
sandbox.state.selectedProjectId = 'p-user';
const mixedPlaceDef = {
    key: 'birthPlaceIds',
    label: 'Birth place',
    control: 'combobox',
    multiple: true,
    getOptions: () => [
        { value: '__unknown__', label: 'Unknown birth place', localize: true, count: 1 },
        { value: 'p-arch', label: 'Archive', count: 2 }
    ]
};
assert.equal(sandbox.sharedFilterOptionLabel(mixedPlaceDef, 'p-arch'), 'Archive');
assert.notEqual(sandbox.sharedFilterOptionLabel(mixedPlaceDef, '__unknown__'), 'Unknown birth place');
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
assert.notEqual(sandbox.sharedFilterOptionLabel(livingDef, 'Living'), 'Living');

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

// 9. CR-038 (Escape precedence over floating menu / combobox inside modal) & CR-040 (toast boundary).
{
    const docListeners = {};
    const focused = [];
    let modalOpen = true;
    let closeModalCalls = 0;
    let menuRemoved = 0;
    let activeFloatingMenu = {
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
        translateAttributeValue: s => (s === 'Archive' ? 'Архив' : s),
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
        validateSampleData() {},
        sampleData: { projectContinuation: null, projects: [] },
        HTMLElement: class { constructor() {} },
        Element: class {},
        Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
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
    vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/shared-actions.js'), 'utf8'), actionCtx, { filename: 'src/shared/shared-actions.js' });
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

    // Test CR-040: Toast translated boundary, escaping, localized actions aria-label, click and timer replacement.
    let actionClicked = 0;
    actionCtx.showActionToast({
        message: 'Archive',
        translated: true,
        actions: [{ label: 'Archive', onClick: () => { actionClicked++; } }]
    });
    assert.equal(toastEl.attrs['data-i18n-migrated'], '');
    assert.ok(toastEl.innerHTML.includes('data-user-content') && toastEl.innerHTML.includes('Archive'));
    assert.ok(!toastEl.innerHTML.includes('Архив'), 'translated: true toast message bypasses legacy translation');
    assert.ok(toastEl.innerHTML.includes('aria-label="Действия уведомления"'), 'toast actions aria-label uses i18nT');
    assert.equal(toastActionsEl.children[0].textContent, 'Archive', 'translated: true skips action label retranslation');
    toastActionsEl.children[0].listeners.click[0]();
    assert.equal(actionClicked, 1);

    const beforeTimers = clearedTimers;
    actionCtx.showToast('<script>Archive</script>');
    assert.ok(clearedTimers > beforeTimers, 'subsequent toast clears previous timer');
    assert.ok(!toastEl.innerHTML.includes('<script>'), 'toast HTML escapes message safely');
    // Un-migrated caller without translated flag keeps legacy translateAttributeValue fallback.
    actionCtx.showToast('Archive');
    assert.ok(toastEl.innerHTML.includes('Архив'), 'legacy toast caller still uses fallback translation');

    // Stage 3 Slice 3.1 + 3.2: sample-only RU_DATA note lines, shared popover lifecycle, workspace leave guard, and deleteProject cleanup.
    sandbox.setLanguage('ru', false);
    sandbox.state.selectedProjectId = 'p1';
    assert.equal(sandbox.localizedNoteBodyText('Archive', 'p1'), 'Archive', 'RU_UI key must not translate matching sample note line');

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

    let albumsGuardCalls = 0;
    let navCommits = 0;
    actionCtx.currentProjectId = () => actionCtx.state.selectedProjectId;
    actionCtx.runAfterAlbumsPhotoEditGuard = cb => { albumsGuardCalls++; if (false) cb(); };
    actionCtx.state.activeModule = 'Albums';
    actionCtx.state.albumsDetailEditing = true;
    assert.equal(actionCtx.runAfterWorkspaceLeaveGuard(() => { navCommits++; }, { nextModule: 'Notes' }), true);
    assert.equal(albumsGuardCalls, 1);
    assert.equal(navCommits, 0);
    assert.equal(actionCtx.runAfterWorkspaceLeaveGuard(() => { navCommits++; }, { nextProjectId: actionCtx.state.selectedProjectId, nextModule: 'Albums' }), false);
    assert.equal(navCommits, 1);
    actionCtx.state.albumsDetailEditing = false;
    actionCtx.state.activeModule = 'Projects';

    const releasedArchiveIds = [];
    actionCtx.PROJECT_OWNED_COLLECTIONS = ['archiveFiles'];
    actionCtx.archiveReleaseDocument = id => { releasedArchiveIds.push(id); };
    actionCtx.markPrototypeSessionEdited = () => {};
    actionCtx.rebuildSampleEventsAndPruneSourceLinks = () => {};
    actionCtx.disposeProjectReadModel = () => {};
    actionCtx.render = () => {};
    actionCtx.state.treeProjectViews = { p1: {} };
    actionCtx.state.geneoBoardViewports = {};
    actionCtx.sampleData.projects = [{ id: 'p1', name: 'One' }, { id: 'p2', name: 'Two' }];
    actionCtx.sampleData.archiveFiles = [
        { id: 'af-p1', projectId: 'p1' },
        { id: 'af-p2', projectId: 'p2' }
    ];
    assert.equal(actionCtx.deleteProject('p1'), true);
    assert.deepEqual(releasedArchiveIds, ['af-p1']);
    assert.deepEqual(actionCtx.sampleData.archiveFiles.map(f => f.id), ['af-p2']);
}

console.log('i18next foundation, plurals, migrated subtree boundary, and authored-content invariants passed (1000 RU non-sample search haystacks).');
