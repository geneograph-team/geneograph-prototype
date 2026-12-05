'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const store = new Map();
const localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
const people = [{ id: 'a', projectId: 'p1' }, { id: 'b', projectId: 'p2' }];
const context = vm.createContext({ assert, localStorage,
    getPerson: id => people.find(person => person.id === id),
    clampNumber: (n, min, max) => Math.min(max, Math.max(min, n)),
    sampleData: { projects: [{ id: 'p1', defaultPersonId: 'a' }, { id: 'p2', defaultPersonId: 'b' }] }
});
vm.runInContext(source.slice(source.indexOf('const TREE_ANCESTOR_GENERATION_MIN'), source.indexOf('function rememberTreeSelectedPerson')), context);
const read = context.readTreeDisplaySettings;
assert.equal(read('p1').ancestorGenerations, 5);
assert.equal(read('p1').orientation, 'vertical');
assert.equal(read('p1').colors.reference, 'a');
const save = context.saveTreeDisplaySettings;
const defaults = context.normalizeTreePalette();
assert.equal(Object.keys(defaults.light).length, 21);
assert.equal(Object.keys(defaults.dark).length, 21);
assert.deepEqual(Array.from({ length: 16 }, (_, i) => defaults.light[i + 1]),
    ['#98bdeb', '#e8a1b1', '#97d0ad', '#e5c47b', '#c6aee2', '#efb099', '#91ccd6', '#c6b4bf',
        '#c0d8f5', '#f4c8d1', '#c0e3c5', '#f1ddaa', '#dfd0f0', '#f8d0ba', '#b9e2e9', '#e0d4dc']);
assert.equal(context.normalizeTreePalette({ light: { '1': '#91c9f4', '16': '#f9c4c3' } }).light['1'], '#91c9f4');
assert.equal(context.normalizeTreePalette({ light: { '1': '#91c9f4', '16': '#f9c4c3' } }).light['16'], '#f9c4c3');
assert.equal(context.normalizeTreePalette({ light: { '1': '#75a6e0', '16': '#d8c6cc' } }).light['1'], '#75a6e0');
assert.equal(context.normalizeTreePalette({ light: { '1': '#75a6e0', '16': '#d8c6cc' } }).light['16'], '#d8c6cc');
assert.deepEqual(Array.from({ length: 16 }, (_, i) => defaults.dark[i + 1]),
    ['#334e76', '#703545', '#205e4f', '#78591e', '#65427b', '#a5442e', '#1d5968', '#59464a',
        '#536d94', '#965367', '#49795f', '#88713d', '#84628b', '#a2644b', '#467b85', '#80666c']);
assert.equal(defaults.light.male, '#c1ddf8');
assert.equal(defaults.light.female, '#ffdccb');
assert.equal(defaults.dark.male, '#8bbceb');
assert.equal(defaults.dark.female, '#f0af9d');
assert.equal(defaults.light.neutral, '#dfe3e8');
assert.equal(defaults.dark.neutral, '#656d76');
assert.equal(defaults.dark.unknown, defaults.dark.neutral);
assert.equal(defaults.light.descendants, '#f6e7cd');
assert.equal(defaults.dark.descendants, '#c9beaa');
assert.equal(defaults.light.unknown, defaults.light.neutral);
const customLightCategories = context.normalizeTreePalette({ light: { neutral: '#fafbfc', unknown: '#ded2c5', descendants: '#a5dfc1' } });
assert.equal(customLightCategories.light.neutral, '#fafbfc');
assert.equal(customLightCategories.light.unknown, '#ded2c5');
assert.equal(customLightCategories.light.descendants, '#a5dfc1');
const customCategories = context.normalizeTreePalette({ dark: { neutral: '#123456', unknown: '#654321', descendants: '#abcdef' } });
assert.equal(customCategories.dark.neutral, '#123456');
assert.equal(customCategories.dark.unknown, '#654321');
assert.equal(customCategories.dark.descendants, '#abcdef');
assert.equal(context.normalizeTreePalette({ light: { neutral: '#d2dad6' } }).light.neutral, '#d2dad6');
assert.equal(context.normalizeTreePalette({ light: { neutral: '#d2dad6' } }).light.descendants, '#f6e7cd');
assert.equal(new Set(Array.from({ length: 16 }, (_, i) => defaults.light[i + 1])).size, 16);
assert.equal(new Set(Array.from({ length: 16 }, (_, i) => defaults.dark[i + 1])).size, 16);
assert.equal(context.normalizeTreePalette({ light: { '1': '#3976ad' }, dark: { '1': '#71b2eb' } }).light['1'], '#3976ad');
assert.equal(context.normalizeTreePalette({ dark: { '1': '#59b4f2', '16': '#f7adb0' } }).dark['1'], '#59b4f2');
assert.equal(context.normalizeTreePalette({ dark: { '1': '#59b4f2', '16': '#f7adb0' } }).dark['16'], '#f7adb0');
save('p1', { orientation: 'horizontal', ancestorGenerations: 4, descendantGenerations: 0, showCousins: false,
    colors: { reference: 'a', preset: 8, collateral: true, fill: 'branch', outline: 'neutral', connectors: 'branch', palette: {
        light: { '1': '#AaBbCc', '16': '#123456', male: '#445566', neutral: '#778899', descendants: '#112233' },
        dark: { '1': '#ff0000', '16': '#invalid', female: '#abcdef' }
    } } });
save('p2', { orientation: 'vertical', ancestorGenerations: 12, colorFill: false, colors: { reference: 'a' } });
assert.deepEqual(JSON.parse(JSON.stringify(read('p1'))), { orientation: 'horizontal', ancestorGenerations: 4,
    descendantGenerations: 0, showCousins: false, preferAdoptiveParents: false, preferredParentalFamilies: {},
    colors: { reference: 'a', preset: 8, collateral: true, fill: 'branch', outline: 'neutral', connectors: 'branch',
        palette: { light: { ...defaults.light, '1': '#aabbcc', '16': '#123456', male: '#445566', neutral: '#778899', descendants: '#112233' },
            dark: { ...defaults.dark, '1': '#ff0000', female: '#abcdef' } } } });
assert.equal(read('p2').ancestorGenerations, 8);
assert.equal(read('p2').colors.palette.light['1'], defaults.light['1']);
const reduced = read('p1');
reduced.colors.preset = 2;
save('p1', reduced);
assert.equal(read('p1').colors.palette.light['16'], '#123456');
assert.equal(read('p1').colors.palette.light.descendants, '#112233');
assert.equal(read('p2').colors.palette.light.descendants, defaults.light.descendants);
const draft = read('p1');
context.resetTreePaletteColor(draft.colors.palette, 'light', '1');
assert.equal(draft.colors.palette.light['1'], defaults.light['1']);
assert.equal(draft.colors.palette.dark['1'], '#ff0000');
assert.equal(read('p1').colors.palette.light['1'], '#aabbcc');
context.resetTreePaletteTheme(draft.colors.palette, 'dark');
assert.deepEqual(JSON.parse(JSON.stringify(draft.colors.palette.dark)), JSON.parse(JSON.stringify(defaults.dark)));
assert.equal(draft.colors.palette.dark['1'], defaults.dark['1']);
assert.equal(draft.colors.palette.light['16'], '#123456');
assert.equal(read('p1').colors.palette.dark['1'], '#ff0000');
assert.equal(context.normalizeTreePalette({ light: { neutral: 'url(invalid)', male: '#123' } }).light.neutral, defaults.light.neutral);
assert.equal(read('p2').colors.fill, 'neutral');
assert.equal(read('p2').colors.reference, '');
for (const depth of [0, 5, 6, 7, 8])
{
    save('p2', { ancestorGenerations: depth });
    assert.equal(read('p2').ancestorGenerations, depth);
}
people.shift();
assert.equal(read('p1').colors.reference, '');
save('p1', null);
assert.equal(read('p1').orientation, 'vertical');
save('p2', { orientation: 'Classic', ancestorGenerations: 'oops' });
assert.equal(read('p2').orientation, 'vertical');
assert.equal(read('p2').ancestorGenerations, 5);
store.set([...store.keys()][0], '{ malformed');
assert.equal(read('p2').ancestorGenerations, 5);
localStorage.getItem = () => { throw Error('Storage blocked'); };
assert.equal(read('p2').orientation, 'vertical');
console.log('Tree defaults, legacy and malformed settings, per-project restore, depth bounds and deleted reference passed.');
