'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');
const i18nContext = installI18n(vm.createContext({ state: { language: 'en' } }), { provenance: false });
const source = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const settingsSource = source.slice(source.indexOf('const TREE_ANCESTOR_GENERATION_MIN'), source.indexOf('function setTreeOrientation'))
    + '\n' + fs.readFileSync(path.join(__dirname, '../../src/modules/family-tree/tree-settings.js'), 'utf8');

const view = { focusPersonId: 'b', ancestorGenerations: 5, descendantGenerations: 3,
    showCousins: true, colors: { reference: 'a', preset: 4, fill: 'gender', outline: 'gender', connectors: 'neutral' } };
const original = JSON.stringify(view);
const controls = new Map();
const make = (dataset = {}) => ({
    dataset, events: {}, attrs: {}, hidden: false, value: '', valueAsNumber: NaN, checked: false,
    classList: { toggle() {} }, setAttribute(key, value) { this.attrs[key] = value; },
    removeAttribute(key) { delete this.attrs[key]; }, addEventListener(name, fn) { this.events[name] = fn; },
    querySelectorAll() { return []; }, closest() { return null; }
});
const buttons = ['visibility', 'coloring', 'palette'].map(key => make({ treeSettingsSection: key }));
const panels = ['visibility', 'coloring', 'palette'].map(key => make({ treeSettingsPanel: key }));
panels[1].hidden = panels[2].hidden = true;
const get = key => { if (!controls.has(key)) controls.set(key, make()); return controls.get(key); };
const form = make();
form.querySelector = get;
form.querySelectorAll = key => key === '[data-tree-settings-section]' ? buttons : panels;
let navBindings = 0, navSyncs = 0;
let picked = null, touches = 0, toast = '', pickerFocus = 0;
const pickerChanges = {}, pickerFields = {};
let saves = 0, renders = 0, repaints = 0, closes = 0, html = '', currentProject = 'p1';
const setup = () =>
{
    get('#treeAncestorGenerations').valueAsNumber = view.ancestorGenerations;
    get('#treeDescendantGenerations').valueAsNumber = view.descendantGenerations;
    get('#treeShowCousins').checked = view.showCousins;
    get('#treePreferAdoptiveParents').checked = Boolean(view.preferAdoptiveParents);
    get('#treeBranchPreset').value = String(view.colors.preset);
    get('#treeBranchCollateral').checked = Boolean(view.colors.collateral);
    for (const key of ['fill', 'outline', 'connectors']) get('#tree-color-' + key).value = view.colors[key];
};
const submit = () => form.events.submit({ preventDefault() {} });
const dependencies = {
    currentFamilyTreeProjectId: () => currentProject, treeProjectViewState: () => view,
    getPerson: id => id === 'a' ? { id: 'a', projectId: 'p1', name: 'Person A' } : id === 'b' ? { id: 'b', projectId: 'p1', name: 'Focus B' } : id === 'c' ? { id: 'c', projectId: 'p1', name: 'Person C' } : null,
    getPeople: () => [{ id: 'a', projectId: 'p1', name: 'Person A' }, { id: 'b', projectId: 'p1', name: 'Focus B' }, { id: 'c', projectId: 'p1', name: 'Person C' }],
    sampleData: { projects: [{ id: 'p1', defaultPersonId: 'a' }] },
    clampNumber: (n, min, max) => Math.min(max, Math.max(min, n)),
    document: { documentElement: { dataset: { theme: 'light' } } },
    formatPersonFullName: p => p?.name || '', treePersonHasSampleNames: () => false,
    i18nT: (key, options) => i18nContext.i18nT(key, options), escapeHtml: x => String(x), icon: {}, renderPersonAvatar: () => '<span>avatar</span>',
    settingsNavToggleMarkup: (_glyph, label) => `<toggle>${label}</toggle>`,
    bindSettingsNavMenu: () => { navBindings++; }, syncSettingsNavToggle: () => { navSyncs++; },
    closeGeneoDraftColorPicker: () => {}, openGeneoDraftColorPicker: options => { picked = options; },
    openModal: markup => { html = markup; setup(); },
    modalBackdrop: { querySelector: () => form },
    renderSharedFilterFields: options => options.schema.map(field => {
        assert.equal(field.searchOnly, true);
        pickerFields[options.prefix] = field;
        return field.label + ' ' + (field.helpText || '') + ' ' + (options.values[field.key] === 'a' ? 'Person A' : '');
    }).join(' '),
    bindSharedFilterFields: (_form, options) => { pickerChanges[options.prefix] = options.onChange; return { focusFirst() { pickerFocus++; } }; },
    touchProjectModified: () => { touches++; }, showToast: value => { toast = value; },
    centralFamilyRecords: () => [], treeBranchGraph: () => ({ parents: new Map() }), treeShownParentalFamilies: () => new Map(), treeParentalFamilyOptions: () => ({}),
    treeBranchPaths: () => ({ origins: Array(16).fill('F') }), treeBranchOriginIds: () => Array(16).fill(''),
    closeModal: () => { closes++; }, localStorage: { setItem() { saves++; } },
    state: {}, treeRenderRuntime: {}, treePerf: { begin: () => null },
    renderFamilyTree: () => { renders++; }, refreshTreeColors: () => { repaints++; },
    TREE_BRANCH_PRESETS: [2, 4, 8, 16],
    peopleDisplayPersonName: person => 'Shown ' + person.name,
    personLifeDates: person => [person.birth, person.death].filter(Boolean).map(value => value.slice(-4)).join(' – '),
    sharedFilterPersonIdentity: (person, name, note = '') => person ? `[avatar ${person.id}] ${name}${note ? ' / ' + note : ''}` : name
};
const run = new Function(...Object.keys(dependencies), settingsSource + '\nreturn { openTreeSettingsModal };')(...Object.values(dependencies));
run.openTreeSettingsModal();
assert.ok(html.includes('data-modal-initial-focus'));
assert.ok(html.includes('<toggle>Visibility</toggle>'));
assert.equal(navBindings, 1);
buttons[1].events.click();
assert.equal(navSyncs, 1);
buttons[0].events.click();
assert.ok(html.indexOf('data-tree-settings-section="visibility"') < html.indexOf('data-tree-settings-section="coloring"'));
assert.ok(html.includes('Show extended family'));
assert.ok(html.includes('<h3>Default person</h3>'));
assert.ok(html.includes('<h3>Visible generations</h3>'));
assert.equal(html.includes('id="tree-settings-visibility-title"'), false);
assert.ok(html.includes('data-tree-settings-panel="visibility" aria-label="Visibility"'));
assert.ok(html.indexOf('The person used as the initial tree focus.') < html.indexOf('Visible generations'));
assert.ok(html.indexOf('Visible generations') < html.indexOf('id="treeAncestorGenerations"'));
assert.ok(html.includes('class="tree-settings-control-grid tree-settings-generation-grid"'));
assert.ok(html.includes('class="tree-settings-control-grid tree-color-channels"'));
assert.ok(html.includes('class="tree-settings-control-grid tree-branch-options"'));
assert.ok(html.indexOf('Color channels') < html.indexOf('Branch coloring'));
assert.ok(html.indexOf('Branch reference person') < html.indexOf('id="treeBranchPreset"'));
assert.ok(html.indexOf('id="treeBranchPreset"') < html.indexOf('id="treeBranchCollateral"'));
assert.ok(html.includes('Extend branch colors to collateral relatives without changing who is shown in the tree.'));
assert.ok(html.includes('type="number"'));
assert.ok(html.includes('Default person'));
assert.ok(html.includes('Person A'));
assert.equal(html.includes('Focus B'), false);
assert.equal(html.includes('data-tree-palette-reference'), false);
assert.ok(html.includes('Branch colors follow the ancestors of this person.'));
assert.ok(typeof pickerChanges['tree-default-person'] === 'function');
// #1084: both person pickers draw search results with the shared person identity (photo or
// initials), the displayed name and the life years, like the selected person.
for (const prefix of ['tree-default-person', 'tree-branch-person'])
{
    const field = pickerFields[prefix];
    assert.equal(field.personSearch, true);
    const [first, second] = field.getOptions();
    assert.deepEqual([first.value, first.label], ['a', 'Person A']);
    assert.equal(field.renderOptionIdentity(first), '[avatar a] Shown Person A');
    assert.equal(field.renderOptionIdentity({ ...second, person: { ...second.person, birth: '12 MAR 1890', death: '1961' } }),
        '[avatar b] Shown Focus B / 1890 – 1961');
    assert.equal(field.renderOptionIdentity({ value: 'x', label: 'Plain' }), 'Plain');
    assert.equal(field.renderSelectedIdentity('a', 'Person A'), '[avatar a] Shown Person A');
}
const swatches = ['light', 'dark'].flatMap(theme => ['16', 'male'].map(key => ({
    dataset: { treePaletteColor: key, treePaletteTheme: theme, treePaletteLabel: key + ' · ' + theme },
    style: { setProperty(name, value) { this[name] = value; } }
})));
get('[data-tree-palette-rows]').querySelectorAll = selector => selector === '[data-tree-palette-color]' ? swatches : [];
const swatch = (theme, key = '16') => swatches.find(button => button.dataset.treePaletteTheme === theme && button.dataset.treePaletteColor === key);
const expectSwatch = (theme, color, key = '16') => {
    assert.equal(swatch(theme, key).dataset.colorValue, color);
    assert.equal(swatch(theme, key).style['--geneo-paint-rendered'], color);
};
const pickColor = (theme, color, key = '16') => {
    const button = swatch(theme, key);
    get('[data-tree-palette-rows]').events.click({ target: { closest: selector => selector === '[data-tree-palette-color]' ? button : null } });
    assert.equal(picked.id, theme + '-' + key);
    picked.onChange(color);
};
buttons[2].events.click();
assert.equal(panels[2].hidden, false);
assert.equal(panels[0].hidden, true);
assert.equal(html.includes('treePaletteTheme'), false);
assert.ok(html.includes('data-tree-palette-reset-theme="light"'));
assert.ok(html.includes('data-tree-palette-reset-theme="dark"'));
assert.ok(html.includes('data-tree-palette-reset-all'));
pickColor('light', '#112233');
pickColor('dark', '#445566');
const resetColor = theme => {
    const button = { dataset: { treePaletteReset: '16', treePaletteTheme: theme } };
    get('[data-tree-palette-rows]').events.click({ target: { closest: selector => selector === '[data-tree-palette-reset]' ? button : null } });
};
const resetTheme = theme => get('[data-tree-palette-reset-theme="' + theme + '"]').events.click();
pickColor('light', '#123456', 'male');
pickColor('dark', '#654321', 'male');
expectSwatch('light', '#112233');
expectSwatch('dark', '#445566');
resetColor('light');
expectSwatch('light', '#efe8fe');
expectSwatch('dark', '#445566');
expectSwatch('light', '#123456', 'male');
pickColor('light', '#112233');
resetTheme('dark');
expectSwatch('dark', '#dccbf4');
expectSwatch('dark', '#8bbceb', 'male');
expectSwatch('light', '#112233');
expectSwatch('light', '#123456', 'male');
resetTheme('light');
expectSwatch('light', '#efe8fe');
expectSwatch('light', '#c1ddf8', 'male');
expectSwatch('dark', '#dccbf4');
pickColor('light', '#112233');
pickColor('dark', '#445566');
buttons[1].events.click();
get('#treeBranchPreset').value = '2';
get('#tree-color-fill').value = 'branch';
assert.equal(JSON.stringify(view), original);
assert.equal(saves, 0);
form.events.invalid({ target: { closest: () => panels[0] } });
assert.equal(panels[0].hidden, false);
assert.equal(panels[1].hidden, true);
buttons[2].events.click();
assert.ok(get('[data-tree-palette-rows]').innerHTML.includes('data-color-value="#445566"'));
submit();
assert.equal(view.colors.palette.light['16'], '#112233');
assert.equal(view.colors.palette.dark['16'], '#445566');
assert.equal(view.colors.preset, 2);
assert.equal(view.colors.fill, 'branch');
assert.equal(saves, 0);
assert.equal(renders, 0);
assert.equal(repaints, 1);
assert.equal(closes, 1);
const committed = JSON.stringify(view);
run.openTreeSettingsModal();
get('#treeAncestorGenerations').valueAsNumber = 7;
buttons[2].events.click();
pickColor('light', '#abcdef');
get('[data-tree-palette-reset-all]').events.click();
expectSwatch('light', '#efe8fe');
expectSwatch('dark', '#dccbf4');
expectSwatch('light', '#c1ddf8', 'male');
expectSwatch('dark', '#8bbceb', 'male');
// No submit: shared close discards the form/draft. Reopening reads the committed view.
dependencies.closeModal();
assert.equal(JSON.stringify(view), committed);
assert.equal(saves, 0);
run.openTreeSettingsModal();
get('#treeAncestorGenerations').valueAsNumber = 6;
submit();
assert.equal(view.ancestorGenerations, 6);
assert.equal(saves, 0);
assert.equal(renders, 1);
assert.equal(repaints, 1);
run.openTreeSettingsModal();
currentProject = 'p2';
submit();
assert.equal(saves, 0);
assert.equal(renders, 1);
currentProject = 'p1';
run.openTreeSettingsModal();
pickerChanges['tree-default-person']({ defaultPerson: 'c' });
assert.equal(dependencies.sampleData.projects[0].defaultPersonId, 'a');
assert.equal(touches, 0);
dependencies.closeModal();
run.openTreeSettingsModal();
assert.equal(dependencies.sampleData.projects[0].defaultPersonId, 'a');
pickerChanges['tree-default-person']({ defaultPerson: '' });
submit();
assert.equal(saves, 0);
assert.equal(touches, 0);
assert.equal(pickerFocus, 1);
assert.equal(toast, 'Choose a default person for this project.');
pickerChanges['tree-default-person']({ defaultPerson: 'outside' });
submit();
assert.equal(saves, 0);
assert.equal(touches, 0);
pickerChanges['tree-default-person']({ defaultPerson: 'c' });
submit();
assert.equal(dependencies.sampleData.projects[0].defaultPersonId, 'c');
assert.equal(view.focusPersonId, 'b');
assert.equal(view.colors.reference, 'a');
assert.equal(touches, 1);
assert.equal(saves, 0);
assert.equal(renders, 1);
run.openTreeSettingsModal();
submit();
assert.equal(touches, 1);
view.temporaryParentalFamilies = new Map([['childA', 'familyA'], ['childB', 'familyB']]);
run.openTreeSettingsModal();
get('#treePreferAdoptiveParents').checked = true;
assert.equal(view.temporaryParentalFamilies.size, 2);
submit();
assert.equal(view.preferAdoptiveParents, true);
assert.equal(view.temporaryParentalFamilies.size, 0);
assert.equal(view.focusPersonId, 'b');
console.log('Tree settings staged section/theme edits, default person selection, validation navigation, Apply and discard paths passed.');
