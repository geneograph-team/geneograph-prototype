'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const context = vm.createContext({ assert });
const state = read('src/core/state-tree-core.js');
vm.runInContext(state.slice(state.indexOf('const TREE_PALETTE_DEFAULTS'), state.indexOf('function treeDisplaySettings'))
    + read('src/modules/family-tree/tree-branches.js'), context);
vm.runInContext(`
    const defaults = normalizeTreePalette();
    assert.ok(treePaletteContrast('#80c5a0', '#153d29') >= 4.5, 'light selected avatar initials');
    assert.ok(treePaletteContrast('#80c5a0', '#ddeee3') >= 1.5, 'light selected avatar separation');
    assert.ok(treePaletteContrast('#89d7ab', '#14221c') >= 4.5, 'dark selected avatar initials');
    assert.ok(treePaletteContrast('#89d7ab', '#123c2b') >= 3, 'dark selected avatar separation');
    const darkBranches = Array.from({ length: 16 }, (_, i) => defaults.dark[i + 1]);
    assert.equal(new Set(darkBranches).size, 16);
    const lightBranches = Array.from({ length: 16 }, (_, i) => defaults.light[i + 1]);
    assert.equal(new Set(lightBranches).size, 16);
    // Exact founder-approved slot order; slot N + 8 is a lighter shade of slot N.
    assert.deepEqual(darkBranches, ["#7fb2ee","#eba55c","#a9cf6b","#de9acb","#6ccbbc","#e6cf62","#e59aa4","#c4a6ea","#bcd7f7","#f6d2ab","#d0e6ae","#f0c8e3","#b2e4db","#f1e5a9","#f3c8cd","#dccbf4"]);
    assert.deepEqual(lightBranches, ["#b3d8fe","#fbcea5","#c6e7b7","#f1c1de","#aae5df","#f0e3a6","#fbc1bf","#d5c7f3","#dceeff","#ffe8d3","#e4f5dc","#fde4f2","#d7f3f0","#f5efd1","#ffe4e3","#efe8fe"]);
    // Stored values remain attached to their slots. Missing values and resets
    // use the new defaults, without migrating valid project-specific palettes.
    const saved = normalizeTreePalette({ dark: { '5': '#65427b', '6': '#112233' }, light: { '5': '#c6aee2' } });
    assert.equal(saved.dark['5'], '#65427b');
    assert.equal(saved.dark['6'], '#112233');
    assert.equal(saved.light['5'], '#c6aee2');
    assert.equal(saved.dark['7'], '#e59aa4');
    resetTreePaletteColor(saved, 'dark', '5');
    assert.equal(saved.dark['5'], '#6ccbbc');
    assert.equal(saved.dark['6'], '#112233');
    resetTreePaletteColor(saved, 'light', '5');
    assert.deepEqual(saved.light, defaults.light);
    // One rule for every card in both themes: a pale tint of the card with a
    // thin line in a darker shade, so the square also shows on pale cards.
    assert.deepEqual({ ...treePaletteInitialsSquare(defaults.dark['1']) }, { fill: '#d2e4f9', line: '#5a90ce', ink: '#000000' });
    assert.deepEqual({ ...treePaletteInitialsSquare(defaults.light.descendants) }, { fill: '#fffdf5', line: '#d4caa8', ink: '#000000' });
    assert.equal(treePaletteInitialsSquare('#ffffff').fill, '#ffffff');
    for (const theme of ['light', 'dark'])
        for (const [key, base] of Object.entries(defaults[theme]))
        {
            const square = treePaletteInitialsSquare(base);
            const tones = treePaletteTones(base, theme);
            assert.equal(tones.avatar, square.fill);
            assert.equal(tones['avatar-line'], square.line);
            assert.ok(treePaletteLuminance(square.fill) > treePaletteLuminance(base), theme + ' ' + key + ' lighter square');
            assert.ok(treePaletteLuminance(square.line) < treePaletteLuminance(base), theme + ' ' + key + ' darker line');
        }
    for (const color of lightBranches)
    {
        const tones = treePaletteTones(color, 'light');
        assert.equal(tones.overview, color);
        assert.equal(tones.ink, '#000000');
        assert.ok(treePaletteContrast(color, tones.ink) >= 10);
        assert.ok(treePaletteContrast(tones.outline, '#f1f2f3') >= 3.5);
    }
    const reference = treePaletteTones(defaults.dark.descendants, 'dark');
    const neutral = treePaletteTones(defaults.dark.neutral, 'dark');
    assert.equal(reference.overview, '#e8e0ce');
    assert.equal(reference.ink, '#000000');
    assert.equal(neutral.overview, '#b7bdc7');
    assert.equal(neutral.ink, '#000000');
    assert.equal(treePaletteTones(defaults.dark.unknown, 'dark').ink, '#000000');
    const lightReference = treePaletteTones(defaults.light.descendants, 'light');
    const lightNeutral = treePaletteTones(defaults.light.neutral, 'light');
    assert.equal(lightReference.overview, '#fff8e1');
    assert.equal(lightReference.ink, '#000000');
    assert.equal(lightNeutral.overview, '#dee2e8');
    assert.equal(lightNeutral.ink, '#000000');
    assert.equal(treePaletteTones(defaults.light.unknown, 'light').ink, '#000000');
    for (const [theme, male, female] of [['light', '#c1ddf8', '#ffdccb'], ['dark', '#8bbceb', '#f0af9d']])
    {
        for (const [category, expected] of [['male', male], ['female', female]])
        {
            assert.equal(defaults[theme][category], expected);
            const tones = treePaletteTones(defaults[theme][category], theme);
            assert.equal(tones.overview, expected);
            assert.equal(tones.ink, '#000000');
        }
    }
    for (const theme of ['light', 'dark'])
    {
        const canvas = theme === 'dark' ? '#0b0f0e' : '#f1f2f3';
        const colors = [...Object.values(defaults[theme]), ...darkBranches, '#000000', '#ffffff', '#808080'];
        for (const r of ['00', '55', 'aa', 'ff'])
            for (const g of ['00', '55', 'aa', 'ff'])
                for (const b of ['00', '55', 'aa', 'ff'])
                    colors.push('#' + r + g + b);
        for (const color of colors)
        {
            const tones = treePaletteTones(color, theme);
            for (const value of Object.values(tones)) assert.match(value, /^#[0-9a-f]{6}$/i);
            for (const role of ['overview', 'detail', 'compact', 'actions'])
            {
                assert.equal(tones[role], color, theme + ' exact ' + role);
                assert.ok(treePaletteContrast(tones[role], tones.ink) >= 4.5, color + ' card ink');
            }
            const secondary = treeCardSecondaryInk(color, tones.ink);
            assert.match(secondary, /^#[0-9a-f]{6}$/i);
            assert.ok(treePaletteContrast(color, secondary) >= 4.5, color + ' secondary ink');
            assert.ok(treePaletteContrast(color, secondary) <= treePaletteContrast(color, tones.ink) + 1e-10);
            const square = treePaletteInitialsSquare(color);
            assert.ok(treePaletteContrast(square.fill, square.ink) >= 4.5, color + ' initials');
            assert.ok(Math.max(treePaletteContrast(square.fill, color), treePaletteContrast(square.line, color)) >= 1.5,
                color + ' initials square separation');
            assert.ok(treePaletteContrast(tones.connector, canvas) >= 3, color + ' connector');
            assert.ok(treePaletteContrast(tones.outline, canvas) >= 3, color + ' outline');
            assert.equal(tones['detail-outline'], tones.outline);
            if (darkBranches.includes(color)) assert.equal(tones.ink, '#000000');
        }
        assert.equal(treePaletteTones('#334e76', theme).overview, '#334e76');
    }
    assert.equal(treeCardSecondaryInk('#f0af9d'), '#30231f');
    assert.equal(treeCardSecondaryInk('#8bbceb'), '#1c262f');
    for (const color of ['#757575', '#767676', '#777777', '#787878'])
        assert.ok(treePaletteContrast(color, treeCardSecondaryInk(color)) >= 4.5);
    const props = new Map();
    let writes = 0;
    const runtime = { shell: { style: { setProperty(key, value) { writes++; props.set(key, value); } } } };
    applyTreePalette(runtime, defaults);
    assert.equal(writes, 42 * 11);
    assert.equal(props.get('--tree-palette-dark-female-secondary-ink'), '#30231f');
    for (const theme of ['light', 'dark'])
        for (const [key, base] of Object.entries(defaults[theme]))
        {
            const square = treePaletteInitialsSquare(base);
            assert.equal(props.get('--tree-palette-' + theme + '-' + key + '-avatar'), square.fill);
            assert.equal(props.get('--tree-palette-' + theme + '-' + key + '-avatar-line'), square.line);
        }
    applyTreePalette(runtime, defaults);
    assert.equal(writes, 42 * 11);
    const next = normalizeTreePalette({ light: { male: '#ff0000' } });
    applyTreePalette(runtime, next);
    assert.equal(props.get('--tree-palette-light-male-detail'), '#ff0000');
    assert.equal(props.get('--tree-palette-light-1-detail'), defaults.light['1']);
`, context);
console.log('Shared exact pigment fills, contrast and palette reuse passed.');
