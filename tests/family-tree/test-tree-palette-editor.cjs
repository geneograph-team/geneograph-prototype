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
    icon: { eye: 'eye', eyeOff: 'eye-off', undo: 'undo' },
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    treePersonHasSampleNames: () => false,
    formatPersonFullName: person => person.name,
    peopleDisplayPersonName: (person, { fallback = '' } = {}) => person.name || fallback });
installI18n(context, { provenance: false });
vm.runInContext(state.slice(state.indexOf('const TREE_PALETTE_DEFAULTS'), state.indexOf('function treeDisplaySettings'))
    + read('src/modules/family-tree/tree-branches.js')
    + (settings => settings.slice(0, settings.indexOf('function openTreeSettingsModal')))(read('src/modules/family-tree/tree-settings.js')), context);
vm.runInContext(`
const palette = normalizeTreePalette();
const origins = treeBranchPaths(16).origins;
const graph = { parents: new Map([['r', [{ parent: 'f' }, { parent: 'm' }]]]) };
const ids = treeBranchOriginIds(graph, 'r', origins);
// The settings row number and path must refer to the same companion slot.
const pairedPaths = ['FFFM', 'MFFM', 'FMFM', 'MMFM', 'FFMM', 'FMMM', 'MFMM', 'MMMM'];
assert.deepEqual(origins.slice(8), pairedPaths);
const people = new Map([['f', { name: 'Father <name>' }], ['m', { name: 'Mother' }]]);
for (const preset of [2, 4, 8, 16])
{
    const html = treePaletteRowsMarkup(palette, preset, origins, ids, people);
    assert.equal((html.match(/data-tree-palette-color=/g) || []).length, 42);
    assert.equal((html.match(/data-tree-palette-reset=/g) || []).length, 42);
    assert.equal((html.match(/aria-label="Included in branch count"/g) || []).length, preset);
    assert.equal((html.match(/aria-label="Not included in branch count"/g) || []).length, 16 - preset);
    assert.ok(html.includes('Vacant branch origin'));
    assert.ok(html.includes('Father &lt;name>'));
}
palette.dark['16'] = '#112233';
const html = treePaletteRowsMarkup(palette, 2, origins, ids, people);
assert.ok(html.includes('data-color-value="#112233"'));
for (let index = 0; index < pairedPaths.length; index++)
{
    const slot = index + 9;
    const label = '<strong>Branch ' + slot + '</strong>';
    const start = html.indexOf(label);
    const end = html.indexOf('data-tree-palette-reset="' + slot + '"', start);
    const row = html.slice(start, end);
    const roles = Array.from(pairedPaths[index], role => role === 'F' ? 'Father' : 'Mother').join(' › ');
    assert.ok(start >= 0 && end > start && row.includes(roles) &&
        row.includes('data-tree-palette-color="' + slot + '"'), 'matching label, path and swatch ' + slot);
}
assert.ok(html.indexOf('Category colors') < html.indexOf('Branch colors'));
assert.ok(html.includes('role="tooltip"'));
assert.ok(html.includes('Reference &amp; descendants'));
assert.ok(html.includes('data-tree-palette-color="descendants"'));
assert.equal((html.match(/geneo-paint-swatch/g) || []).length, 42);
assert.equal(html.includes('type="color"'), false);
assert.equal((html.match(/tree-palette-category-row/g) || []).length, 5);
assert.equal((html.match(/tree-palette-branch-row/g) || []).length, 16);
assert.ok(html.includes('class="tree-palette-column-headings"'));
assert.ok(html.includes('<span>Light</span><span>Dark</span>'));
assert.equal(html.includes('tree-palette-category-grid'), false);
assert.equal(new Set([...html.matchAll(/id="tree-palette-(?:light|dark)-[^"]+"/g)].map(match => match[0])).size, 42);
for (const theme of ['light', 'dark'])
{
    for (const key of Object.keys(palette[theme]))
    {
        assert.ok(html.includes('id="tree-palette-' + theme + '-' + key + '"'));
        assert.ok(html.includes('data-tree-palette-color="' + key + '" data-tree-palette-theme="' + theme + '"'));
        assert.ok(html.includes('data-tree-palette-reset="' + key + '" data-tree-palette-theme="' + theme + '"'));
        assert.ok(html.includes('data-color-value="' + palette[theme][key] + '"'));
    }
}
assert.equal(html.includes('button secondary tree-palette-reset'), false);
`, context);
console.log('Tree palette editor rows, preset indicators, origin paths and inactive theme values passed.');
