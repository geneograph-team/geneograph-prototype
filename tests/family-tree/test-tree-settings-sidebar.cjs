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

const view = { orientation: 'vertical', focusPersonId: 'b', ancestorGenerations: 5, descendantGenerations: 3,
    showCousins: true, colors: { reference: 'a', preset: 4, fill: 'gender', outline: 'gender', connectors: 'neutral' } };
const original = JSON.stringify(view);
const controls = new Map();
const make = (dataset = {}) => ({
    dataset, events: {}, attrs: {}, hidden: false, value: '', valueAsNumber: NaN, checked: false,
    classList: { toggle() {} }, setAttribute(key, value) { this.attrs[key] = value; },
    removeAttribute(key) { delete this.attrs[key]; }, addEventListener(name, fn) { this.events[name] = fn; },
    querySelectorAll() { return []; }, closest() { return null; }
});
const buttons = ['people', 'colors'].map(key => make({ treeSettingsSection: key }));
const panels = ['people', 'colors'].map(key => make({ treeSettingsPanel: key }));
panels[1].hidden = true;
// Radio buttons: the chosen value of each group.
const chosen = {};
const get = key =>
{
    const [, name, value] = key.match(/^\[name="(\w+)"\](?:\[value="(\w+)"\]|:checked)$/) || [];
    if (value) return { set checked(isChecked) { chosen[name] = value; } };
    if (name) return { value: String(chosen[name]) };
    if (!controls.has(key))
    {
        const control = make();
        control.parentElement = make();
        controls.set(key, control);
    }
    return controls.get(key);
};
controls.set('#tree-settings-colors', panels[1]);
const choose = (name, value) =>
{
    chosen[name] = value;
    form.events.change({ target: { name, value } });
};
const form = make();
form.querySelector = get;
form.querySelectorAll = key => key === '[data-tree-settings-section]' ? buttons : panels;
let navBindings = 0, navSyncs = 0;
let picked = null, touches = 0, toast = '', pickerFocus = 0;
const pickerChanges = {}, pickerFields = {}, resetTo = {}, previews = [];
let turns = 0, saves = 0, renders = 0, repaints = 0, closes = 0, html = '', currentProject = 'p1';
const setup = () =>
{
    get('#treeAncestorGenerations').valueAsNumber = view.ancestorGenerations;
    get('#treeDescendantGenerations').valueAsNumber = view.descendantGenerations;
    get('#treeShowCousins').checked = view.showCousins;
    get('#treePreferAdoptiveParents').checked = Boolean(view.preferAdoptiveParents);
    get('#treeBranchCollateral').checked = Boolean(view.colors.collateral);
    Object.assign(chosen, { treeFill: view.colors.fill, treeOutline: view.colors.outline, treeConnectors: view.colors.connectors, treeBranchPreset: view.colors.preset,
        treePreviewView: view.orientation });
    panels.forEach((panel, index) => { panel.hidden = index > 0; });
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
    bindSharedFilterFields: (_form, options) => { pickerChanges[options.prefix] = options.onChange; return { focusFirst() { pickerFocus++; }, reset() { const [field] = options.schema; resetTo[options.prefix] = field.defaultValue; options.onChange({ [field.key]: field.defaultValue }); } }; },
    touchProjectModified: () => { touches++; }, showToast: value => { toast = value; },
    centralFamilyRecords: () => [], treeBranchGraph: () => ({ parents: new Map() }), treeShownParentalFamilies: () => new Map(), treeParentalFamilyOptions: () => ({}),
    treeBranchPaths: () => ({ origins: Array(16).fill('F') }), treeBranchOriginIds: () => Array(16).fill(''), treePaletteLabelInk: () => '#000000',
    treeSettingsPreviewMarkup: (draft, orientation) => { previews.push([orientation, draft.showCousins, draft.colors.fill]); return ''; }, treeFillPicture: () => '',
    closeModal: () => { closes++; }, localStorage: { setItem() { saves++; } },
    state: {}, treeRenderRuntime: {}, treePerf: { begin: () => null },
    setTreeOrientation: value => { view.orientation = value; turns++; },
    renderFamilyTree: () => { renders++; }, refreshTreeColors: () => { repaints++; },
    TREE_BRANCH_PRESETS: [2, 4, 8, 16],
    peopleDisplayPersonName: person => 'Shown ' + person.name,
    personLifeDates: person => [person.birth, person.death].filter(Boolean).map(value => value.slice(-4)).join(' – '),
    sharedFilterPersonIdentity: (person, name, note = '') => person ? `[avatar ${person.id}] ${name}${note ? ' / ' + note : ''}` : name
};
const run = new Function(...Object.keys(dependencies), settingsSource + '\nreturn { openTreeSettingsModal };')(...Object.values(dependencies));
run.openTreeSettingsModal();
assert.ok(html.includes('data-modal-initial-focus'));
assert.ok(html.includes('<toggle>People</toggle>'));
assert.equal(navBindings, 1);
buttons[1].events.click();
assert.equal(navSyncs, 1);
buttons[0].events.click();
assert.deepEqual([...html.matchAll(/data-tree-settings-section="(\w+)"/g)].map(found => found[1]), ['people', 'colors']);
// Every setting has one page.
const pageOf = text => [...html.slice(0, html.indexOf(text)).matchAll(/data-tree-settings-panel="(\w+)"/g)].at(-1)?.[1];
for (const [page, ...parts] of [['people', 'Person A', 'id="treeAncestorGenerations"', 'id="treeDescendantGenerations"', 'id="treeShowCousins"', 'id="treePreferAdoptiveParents"'],
    ['colors', 'name="treeFill"', 'name="treeOutline"', 'name="treeConnectors"', 'data-tree-basic-colors', 'Branches start from', 'name="treeBranchPreset"', 'id="treeBranchCollateral"', 'data-tree-branch-colors']])
    for (const part of parts)
    {
        assert.ok(html.includes(part), part);
        assert.equal(pageOf(part), page, part);
    }
assert.ok(html.includes('type="number"'));
assert.equal((html.match(/role="switch"/g) || []).length, 3);
assert.equal(html.includes('Focus B'), false);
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
const colorsPanel = get('#tree-settings-colors');
colorsPanel.querySelectorAll = selector => selector === '[data-tree-palette-color]' ? swatches : [];
const swatch = (theme, key = '16') => swatches.find(button => button.dataset.treePaletteTheme === theme && button.dataset.treePaletteColor === key);
const expectSwatch = (theme, color, key = '16') => {
    assert.equal(swatch(theme, key).dataset.colorValue, color);
    assert.equal(swatch(theme, key).style['--geneo-paint-rendered'], color);
};
const clickInColors = (wanted, button) => colorsPanel.events.click({ target: { closest: selector => selector === wanted ? button : null } });
const pickColor = (theme, color, key = '16') => {
    clickInColors('[data-tree-palette-color]', swatch(theme, key));
    assert.equal(picked.id, theme + '-' + key);
    picked.onChange(color);
};
const restorePage = () => get('[data-tree-restore-page]').events.click();
const message = () => get('[data-tree-settings-message]').textContent;
get('#tree-palette-light-16').focus = () => {};
buttons[1].events.click();
assert.equal(panels[1].hidden, false);
assert.equal(panels[0].hidden, true);
// Branch settings show only when something has branch colors.
assert.equal(get('[data-tree-branch-settings]').hidden, true);
pickColor('light', '#112233');
pickColor('dark', '#445566');
pickColor('light', '#123456', 'male');
expectSwatch('light', '#112233');
expectSwatch('dark', '#445566');
// The restore arrow brings back both themes of its color only.
clickInColors('[data-tree-palette-reset]', { dataset: { treePaletteReset: '16' } });
expectSwatch('light', '#efe8fe');
expectSwatch('dark', '#dccbf4');
expectSwatch('light', '#123456', 'male');
pickColor('light', '#112233');
pickColor('dark', '#445566');
choose('treeFill', 'branch');
assert.equal(get('[data-tree-branch-settings]').hidden, false);
assert.equal((get('[data-tree-branch-colors]').innerHTML.match(/data-tree-palette-number/g) || []).length, 4);
choose('treeBranchPreset', '2');
assert.equal((get('[data-tree-branch-colors]').innerHTML.match(/data-tree-palette-number/g) || []).length, 2);
get('[data-tree-all-branches]').events.click();
assert.equal((get('[data-tree-branch-colors]').innerHTML.match(/data-tree-palette-number/g) || []).length, 16);
assert.ok(get('[data-tree-branch-colors]').innerHTML.includes('data-color-value="#445566"'));
// The preview follows each choice, also its own view.
assert.deepEqual(previews.at(-1), ['vertical', true, 'branch']);
choose('treePreviewView', 'horizontal');
assert.equal(previews.at(-1)[0], 'horizontal');
choose('treePreviewView', 'vertical');
buttons[0].events.click();
get('#treeShowCousins').checked = false;
form.events.change({ target: { id: 'treeShowCousins' } });
assert.deepEqual(previews.at(-1), ['vertical', false, 'branch']);
restorePage();
assert.equal(get('#treeShowCousins').checked, true);
assert.equal(message(), 'The defaults of this page are back. Apply to keep them.');
assert.equal(chosen.treeFill, 'branch');
assert.equal(JSON.stringify(view), original);
assert.equal(saves, 0);
buttons[1].events.click();
form.events.invalid({ target: { closest: () => panels[0] } });
assert.equal(panels[0].hidden, false);
assert.equal(panels[1].hidden, true);
assert.equal(message(), '');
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
buttons[1].events.click();
pickerChanges['tree-branch-person']({ reference: 'c' });
pickColor('light', '#abcdef');
// The defaults of Colors: every color, and branches from the default person. The other pages stay.
restorePage();
expectSwatch('light', '#efe8fe');
expectSwatch('dark', '#dccbf4');
expectSwatch('light', '#c1ddf8', 'male');
assert.deepEqual([chosen.treeFill, chosen.treeConnectors, String(chosen.treeBranchPreset)], ['gender', 'neutral', '4']);
assert.equal(resetTo['tree-branch-person'], 'a');
assert.equal(pickerFields['tree-branch-person'].defaultValue, '');
assert.equal(get('#treeAncestorGenerations').valueAsNumber, 7);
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
// Apply opens the tree in the view shown in the preview, together with the other changes; closing without it does not.
const counts = [renders, repaints];
run.openTreeSettingsModal();
choose('treePreviewView', 'horizontal');
dependencies.closeModal();
assert.deepEqual([view.orientation, turns], ['vertical', 0]);
run.openTreeSettingsModal();
choose('treePreviewView', 'horizontal');
get('#treeAncestorGenerations').valueAsNumber = 4;
submit();
assert.deepEqual([view.orientation, view.ancestorGenerations, turns, renders, repaints], ['horizontal', 4, 1, ...counts]);
console.log('Tree settings staged section/theme edits, default person selection, validation navigation, Apply and discard paths passed.');
