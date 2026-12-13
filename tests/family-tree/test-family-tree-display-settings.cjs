'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../src/core/state-tree-core.js'), 'utf8');
const store = new Map([
    ['geneograph.language', 'ru'],
    ['geneograph-tree-display-v1:p1', JSON.stringify({ projectId: 'p1', settings: { orientation: 'horizontal', ancestorGenerations: 8 } })],
    ['geneograph-theme', 'dark'],
    ['geneograph-tree-display-v1:deleted', '{ malformed'],
    ['geneograph-tree-display-v10:p1', 'unrelated']
]);
let storageReads = 0, storageWrites = 0, storageRemovals = 0;
const localStorage = {
    get length() { return store.size; },
    key: index => [...store.keys()][index],
    getItem(key) { storageReads++; return store.get(key); },
    setItem(key, value) { storageWrites++; store.set(key, value); },
    removeItem(key) { storageRemovals++; store.delete(key); }
};
let currentProject = 'p1', renders = 0, captures = 0;
const state = { treeProjectViews: {}, treeCenterTargetId: 'a' };
const people = [{ id: 'a', projectId: 'p1' }, { id: 'b', projectId: 'p2' }];
const context = vm.createContext({ assert, localStorage, state,
    currentFamilyTreeProjectId: () => currentProject,
    getPeople: id => people.filter(person => person.projectId === id),
    captureTreeCanvasScroll: id => { assert.equal(id, currentProject); captures++; },
    treePerf: { begin: (id, kind, view) => { assert.equal(id, currentProject); assert.equal(kind, 'orientation'); assert.equal(view, state.treeProjectViews[id]); } },
    renderFamilyTree: () => { renders++; },
    getPerson: id => people.find(person => person.id === id),
    clampNumber: (n, min, max) => Math.min(max, Math.max(min, n)),
    sampleData: { projects: [{ id: 'p1', defaultPersonId: 'a' }, { id: 'p2', defaultPersonId: 'b' }] }
});
vm.runInContext(source.slice(source.indexOf('const TREE_ANCESTOR_GENERATION_MIN'), source.indexOf('function rememberTreeSelectedPerson')), context);
const getView = context.treeProjectViewState;
const read = id => context.treeDisplaySettings(id, getView(id));
const save = (id, raw) => Object.assign(getView(id), context.treeDisplaySettings(id, raw));
assert.equal(getView('p1').ancestorGenerations, 5, 'legacy stored depth ignored');
assert.equal(getView('p1').orientation, 'vertical', 'legacy stored orientation ignored');
assert.equal(getView('p1').colors.reference, 'a');
assert.equal(storageReads, 0);
context.clearLegacyTreeDisplaySettings();
assert.deepEqual([...store.keys()], ['geneograph.language', 'geneograph-theme', 'geneograph-tree-display-v10:p1']);
assert.equal(storageRemovals, 2, 'delete all retired keys, including deleted projects and malformed data');
context.clearLegacyTreeDisplaySettings();
assert.equal(storageRemovals, 2, 'cleanup is idempotent');
const defaults = context.normalizeTreePalette();
assert.equal(Object.keys(defaults.light).length, 21);
assert.equal(Object.keys(defaults.dark).length, 21);
assert.deepEqual(Array.from({ length: 16 }, (_, i) => defaults.light[i + 1]),
    ['#98bdeb', '#e8a1b1', '#97d0ad', '#e5c47b', '#91ccd6', '#c6b4bf', '#efb099', '#c6aee2',
        '#c0d8f5', '#f4c8d1', '#c0e3c5', '#f1ddaa', '#b9e2e9', '#e0d4dc', '#f8d0ba', '#dfd0f0']);
assert.equal(context.normalizeTreePalette({ light: { '1': '#91c9f4', '16': '#f9c4c3' } }).light['1'], '#91c9f4');
assert.equal(context.normalizeTreePalette({ light: { '1': '#91c9f4', '16': '#f9c4c3' } }).light['16'], '#f9c4c3');
assert.equal(context.normalizeTreePalette({ light: { '1': '#75a6e0', '16': '#d8c6cc' } }).light['1'], '#75a6e0');
assert.equal(context.normalizeTreePalette({ light: { '1': '#75a6e0', '16': '#d8c6cc' } }).light['16'], '#d8c6cc');
assert.deepEqual(Array.from({ length: 16 }, (_, i) => defaults.dark[i + 1]),
    ['#334e76', '#703545', '#205e4f', '#78591e', '#1d5968', '#59464a', '#a5442e', '#65427b',
        '#536d94', '#965367', '#49795f', '#88713d', '#467b85', '#80666c', '#a2644b', '#84628b']);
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
const p1 = getView('p1');
assert.equal(p1.orientation, 'horizontal');
assert.equal(p1.colors.palette.light['16'], '#123456');
context.setTreeOrientation('vertical');
assert.equal(p1.orientation, 'vertical');
assert.equal(p1.canvasScroll, null);
assert.equal(state.treeCenterTargetId, '');
assert.equal(renders, 1);
assert.equal(captures, 1);
context.setTreeOrientation('vertical');
context.setTreeOrientation('invalid');
assert.equal(renders, 1);
context.setTreeOrientation('horizontal');
assert.equal(renders, 2);
currentProject = 'p2';
assert.equal(getView().orientation, 'vertical');
currentProject = 'p1';
assert.equal(getView(), p1, 'return to project retains the same in-memory settings');
assert.equal(p1.orientation, 'horizontal');
save('p1', { ...p1, preferAdoptiveParents: true, preferredParentalFamilies: { child: 'family' } });
assert.equal(getView('p1').preferAdoptiveParents, true);
assert.equal(getView('p1').preferredParentalFamilies.child, 'family');
assert.equal(getView('p2').preferAdoptiveParents, false);
assert.deepEqual(JSON.parse(JSON.stringify(getView('p2').preferredParentalFamilies)), {});
assert.equal(storageWrites, 0);
assert.equal(storageReads, 0);
assert.equal(store.get('geneograph.language'), 'ru');
assert.equal(store.get('geneograph-theme'), 'dark');
// A fresh application state does not restore settings even if an old key exists.
state.treeProjectViews = {};
store.set('geneograph-tree-display-v1:p1', '{ malformed');
assert.equal(getView('p1').orientation, 'vertical');
assert.equal(getView('p1').ancestorGenerations, 5);
assert.equal(getView('p1').descendantGenerations, 3);
assert.equal(getView('p1').showCousins, true);
assert.equal(getView('p1').preferAdoptiveParents, false);
assert.deepEqual(JSON.parse(JSON.stringify(getView('p1').preferredParentalFamilies)), {});
assert.equal(getView('p1').colors.palette.light['16'], defaults.light['16']);
assert.equal(getView('p1').colors.preset, 4);
save('p2', { orientation: 'Classic', ancestorGenerations: 'oops' });
assert.equal(read('p2').orientation, 'vertical');
assert.equal(read('p2').ancestorGenerations, 5);
people.shift();
assert.equal(context.treeDisplaySettings('p1', { colors: { reference: 'a' } }).colors.reference, '');
assert.equal(storageReads, 0);
assert.equal(storageWrites, 0);
// Blocked storage must not prevent initialization or in-memory edits.
Object.defineProperty(localStorage, 'length', { get() { throw Error('Storage blocked'); } });
context.clearLegacyTreeDisplaySettings();
state.treeProjectViews = {};
assert.equal(getView('p2').orientation, 'vertical');
save('p2', { ancestorGenerations: 7 });
assert.equal(getView('p2').ancestorGenerations, 7);
console.log('Tree defaults, legacy cleanup, session isolation, orientation, palette, depth and blocked storage passed.');

// Adding a relative keeps the focus, then tries the person they were added to.
const visibleFrom = { a: ['a', 'b'], b: ['b', 'c'], d: ['d'] };
const focusView = { focusPersonId: 'a' };
const focusContext = vm.createContext({
    treeProjectViewState: () => focusView,
    treeNavigationFocusForPerson: id => visibleFrom[focusView.focusPersonId].includes(id) ? focusView.focusPersonId : id
});
vm.runInContext(source.slice(source.indexOf('function treeFocusAfterAddingRelative'),
    source.indexOf('function navigateFamilyTreeToPerson')), focusContext);
for (const [person, anchor, expected] of [['b', 'a', 'a'], ['c', 'b', 'b'], ['c', 'd', 'c']])
{
    focusView.focusPersonId = 'a';
    assert.equal(focusContext.treeFocusAfterAddingRelative(person, anchor, 'p1'), expected);
}
