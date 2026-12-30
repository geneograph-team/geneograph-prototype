'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');
const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const state = read('src/core/state-tree-core.js');
const context = vm.createContext({ assert, state: { language: 'en' },
    icon: { undo: 'undo' },
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    treePersonHasSampleNames: () => false,
    formatPersonFullName: person => person.name,
    peopleDisplayPersonName: (person, { fallback = '' } = {}) => person.name || fallback });
installI18n(context, { provenance: false });
vm.runInContext(state.slice(state.indexOf('const TREE_PALETTE_DEFAULTS'), state.indexOf('function treeDisplaySettings'))
    + read('src/modules/family-tree/tree-branches.js')
    + (settings => settings.slice(0, settings.indexOf('function openTreeSettingsModal')))(read('src/modules/family-tree/tree-settings.js'))
    + read('src/modules/family-tree/tree-settings-preview.js'), context);
vm.runInContext(`
const origins = treeBranchPaths(16).origins;
const graph = { parents: new Map([['r', [{ parent: 'f' }, { parent: 'm' }]]]) };
const originIds = treeBranchOriginIds(graph, 'r', origins);
const people = new Map([['f', { name: 'Father <name>' }], ['m', { name: 'Mother name' }]]);
const colorsWith = values => ({ fill: 'gender', outline: 'gender', connectors: 'neutral', preset: 4, collateral: false, palette: normalizeTreePalette(), ...values });
const branches = (colors, showsAll = false) => treeBranchColorsMarkup(colors, { origins, originIds, peopleById: people, showsAll });
const keysOf = html => [...html.matchAll(/data-tree-palette-reset="([^"]+)"/g)].map(match => match[1]);

// Every branch is named the same way: the parents, then only grandmothers of one side.
assert.deepEqual(origins.map(treeBranchOriginLabel), ['Father', 'Mother', 'Paternal grandmother', 'Maternal grandmother',
    'Paternal great-grandmother', 'Paternal great-grandmother', 'Maternal great-grandmother', 'Maternal great-grandmother',
    ...['Paternal', 'Maternal', 'Paternal', 'Maternal', 'Paternal', 'Paternal', 'Maternal', 'Maternal'].map(side => side + ' great-great-grandmother')]);

// Only the colors in use are offered.
assert.deepEqual(keysOf(treeBasicColorsMarkup(colorsWith())), ['male', 'female', 'unknown', 'neutral']);
assert.deepEqual(keysOf(treeBasicColorsMarkup(colorsWith({ connectors: 'branch' }))), ['male', 'female', 'unknown', 'descendants', 'neutral']);
assert.deepEqual(keysOf(treeBasicColorsMarkup(colorsWith({ fill: 'branch', outline: 'branch', connectors: 'branch' }))), ['descendants', 'neutral']);
assert.deepEqual(keysOf(treeBasicColorsMarkup(colorsWith({ outline: 'gender', connectors: 'branch', fill: 'neutral' }))), ['male', 'female', 'unknown', 'descendants', 'neutral']);
for (const preset of [2, 4, 8, 16])
{
    const colors = colorsWith({ fill: 'branch', preset });
    assert.equal(keysOf(branches(colors)).length, preset);
    assert.equal(branches(colors).includes('not used now'), false);
    const all = branches(colors, true);
    assert.equal(keysOf(all).length, 16);
    assert.equal(all.split('not used now').length - 1, 16 - preset);
}
const colors = colorsWith({ fill: 'branch', preset: 16 });
colors.palette.dark['16'] = '#112233';
const html = branches(colors);
assert.ok(html.includes('Father &lt;name>'));
assert.ok(html.includes('Nobody added yet'));
assert.ok(html.includes('<span>Light</span><span>Dark</span>'));
assert.ok(html.includes('aria-label="Branch 9, Paternal great-great-grandmother · Dark"'));
for (const theme of ['light', 'dark'])
    for (let slot = 1; slot <= 16; slot++)
        assert.ok(html.includes('id="tree-palette-' + theme + '-' + slot + '" type="button" data-tree-palette-color="' + slot + '" data-tree-palette-theme="' + theme + '"'));
assert.ok(html.includes('data-color-value="#112233"'));
// The restore arrow shows only beside a changed color.
const arrows = [...html.matchAll(/data-tree-palette-reset="(\\d+)"[^>]*>/g)];
assert.deepEqual(arrows.filter(([tag]) => !tag.includes(' hidden')).map(([, key]) => key), ['16']);

// The preview does not follow the generation counters and shows a number where each branch starts.
const draftWith = (values, view = {}) => ({ ancestorGenerations: 5, descendantGenerations: 3, showCousins: true, ...view, colors: colorsWith(values) });
const numbers = markup => [...markup.matchAll(/>([^<>]+)<\\/text>/g)].map(match => Number(match[1])).sort((a, b) => a - b);
const count = (markup, tag) => markup.split('<' + tag + ' ').length - 1;
for (const orientation of ['vertical', 'horizontal'])
{
    const show = (values, view) => treeSettingsPreviewMarkup(draftWith(values, view), orientation, 'light');
    assert.equal(show(), show({}, { ancestorGenerations: 0, descendantGenerations: 10 }));
    assert.deepEqual(numbers(show()), []);
    for (const preset of [2, 4, 8, 16])
        for (const key of ['fill', 'outline', 'connectors'])
            assert.deepEqual(numbers(show({ [key]: 'branch', preset, collateral: true })), Array.from({ length: preset }, (_, index) => index + 1), orientation + preset + key);
    assert.equal(/NaN|undefined/.test(show({ fill: 'branch', outline: 'branch', connectors: 'branch', preset: 16 })), false);
}
const vertical = (values, view) => treeSettingsPreviewMarkup(draftWith(values, view), 'vertical', 'light');
assert.equal(count(vertical(), 'rect') - count(vertical({}, { showCousins: false }), 'rect'), 4);
// Aunts, uncles and cousins belong to one branch only when there are two.
const collateral = preset => vertical({ fill: 'branch', preset }) !== vertical({ fill: 'branch', preset, collateral: true });
assert.deepEqual([2, 4, 8, 16].map(collateral), [true, false, false, false]);
`, context);
console.log('Tree palette rows, branch names, restore arrows and the settings preview passed.');
