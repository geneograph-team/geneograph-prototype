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
    const pigments = Array.from({ length: 16 }, (_, i) => defaults.dark[i + 1]);
    assert.equal(new Set(pigments).size, 16);
    const watercolorMinerals = Array.from({ length: 16 }, (_, i) => defaults.light[i + 1]);
    assert.equal(new Set(watercolorMinerals).size, 16);
    // Exact founder-approved slot order; light variants move with dark pigments.
    assert.deepEqual(pigments, ["#334e76","#703545","#205e4f","#78591e","#1d5968","#59464a","#a5442e","#65427b","#536d94","#965367","#49795f","#88713d","#467b85","#80666c","#a2644b","#84628b"]);
    assert.deepEqual(watercolorMinerals, ["#98bdeb","#e8a1b1","#97d0ad","#e5c47b","#91ccd6","#c6b4bf","#efb099","#c6aee2","#c0d8f5","#f4c8d1","#c0e3c5","#f1ddaa","#b9e2e9","#e0d4dc","#f8d0ba","#dfd0f0"]);
    // Stored values remain attached to their slots. Missing values and resets
    // use the new defaults, without migrating valid project-specific palettes.
    const saved = normalizeTreePalette({ dark: { '5': '#65427b', '6': '#112233' }, light: { '5': '#c6aee2' } });
    assert.equal(saved.dark['5'], '#65427b');
    assert.equal(saved.dark['6'], '#112233');
    assert.equal(saved.light['5'], '#c6aee2');
    assert.equal(saved.dark['7'], '#a5442e');
    resetTreePaletteColor(saved, 'dark', '5');
    assert.equal(saved.dark['5'], '#1d5968');
    assert.equal(saved.dark['6'], '#112233');
    resetTreePaletteTheme(saved, 'light');
    assert.deepEqual(saved.light, defaults.light);
    // Exact approved light-theme preview, including category exceptions.
    const approvedAvatars = ["#649add","#d7718c","#56b07e","#cb9a00","#49abba","#a98f9f","#de8362","#a985d0","#8fb2dc","#da9ba9","#8abe92","#cfb263","#7dbcc6","#baa9b4","#dea484","#bca6d4"];
    for (let index = 0; index < approvedAvatars.length; index++)
    {
        const key = String(index + 1);
        const base = defaults.light[key];
        const tones = treePaletteTones(base, 'light', key);
        assert.equal(tones.avatar, approvedAvatars[index], 'approved light avatar ' + key);
        assert.ok(treePaletteLab(tones.avatar)[0] < treePaletteLab(base)[0]);
        assert.ok(treePaletteContrast(tones.avatar, base) >= 1.5);
        assert.ok(treePaletteContrast(tones.avatar, tones.ink) >= 4.5);
    }
    const categoryAvatars = {"neutral":"#b5b9be","descendants":"#d2bc95","male":"#8bb4db","female":"#e0ae95","unknown":"#b5b9be"};
    for (const [key, avatar] of Object.entries(categoryAvatars))
        assert.equal(treePaletteTones(defaults.light[key], 'light', key).avatar, avatar);
    // Custom palettes that cannot darken with black ink retain a safe
    // lighter alternative; neutral and unknown preserve their old behavior.
    assert.equal(treePaletteTones('#808080', 'light', '1').avatar,
        treePaletteTones('#808080', 'dark', '1').avatar);
    for (const color of ['#808080', '#98bdeb', '#112233', '#ffffff', '#000000'])
        for (const key of ['neutral', 'unknown'])
            assert.equal(treePaletteTones(color, 'light', key).avatar,
                treePaletteTones(color, 'dark', key).avatar);
    for (const color of watercolorMinerals)
    {
        const tones = treePaletteTones(color, 'light');
        assert.equal(tones.overview, color);
        assert.equal(tones.ink, '#000000');
        assert.ok(treePaletteContrast(color, tones.ink) >= 10);
        assert.ok(treePaletteContrast(tones.outline, '#f1f2f3') >= 3.5);
    }
    const reference = treePaletteTones(defaults.dark.descendants, 'dark');
    const neutral = treePaletteTones(defaults.dark.neutral, 'dark');
    assert.equal(reference.overview, '#c9beaa');
    assert.equal(reference.ink, '#000000');
    assert.equal(neutral.overview, '#656d76');
    assert.equal(neutral.ink, '#ffffff');
    assert.deepEqual(treePaletteTones(defaults.dark.unknown, 'dark'), neutral);
    const lightReference = treePaletteTones(defaults.light.descendants, 'light');
    const lightNeutral = treePaletteTones(defaults.light.neutral, 'light', 'neutral');
    assert.equal(lightReference.overview, '#f6e7cd');
    assert.equal(lightReference.ink, '#000000');
    assert.equal(lightNeutral.overview, '#dfe3e8');
    assert.equal(lightNeutral.ink, '#000000');
    assert.deepEqual(treePaletteTones(defaults.light.unknown, 'light', 'unknown'), lightNeutral);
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
        const colors = [...Object.values(defaults[theme]), ...pigments, '#000000', '#ffffff', '#808080'];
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
            assert.ok(treePaletteContrast(tones.avatar, tones.ink) >= 4.5, color + ' initials');
            assert.ok(treePaletteContrast(tones.avatar, color) >= 1.5, color + ' initials tile separation');
            assert.ok(treePaletteContrast(tones.connector, canvas) >= 3, color + ' connector');
            assert.ok(treePaletteContrast(tones.outline, canvas) >= 3, color + ' outline');
            assert.equal(tones['detail-outline'], tones.outline);
            if (pigments.includes(color)) assert.equal(tones.ink, '#ffffff');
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
    assert.equal(writes, 42 * 10);
    assert.equal(props.get('--tree-palette-dark-female-secondary-ink'), '#30231f');
    for (let index = 0; index < approvedAvatars.length; index++)
        assert.equal(props.get('--tree-palette-light-' + (index + 1) + '-avatar'), approvedAvatars[index]);
    for (const [key, avatar] of Object.entries(categoryAvatars))
        assert.equal(props.get('--tree-palette-light-' + key + '-avatar'), avatar);
    applyTreePalette(runtime, defaults);
    assert.equal(writes, 42 * 10);
    const next = normalizeTreePalette({ light: { male: '#ff0000' } });
    applyTreePalette(runtime, next);
    assert.equal(props.get('--tree-palette-light-male-detail'), '#ff0000');
    assert.equal(props.get('--tree-palette-light-1-detail'), defaults.light['1']);
`, context);
console.log('Shared exact pigment fills, contrast and palette reuse passed.');
