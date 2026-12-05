'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const seed = read('src/shared/tree-seed-model.js');
const view = read('src/modules/family-tree/tree-view.js');
const nameHelpers = read('src/shared/person-name-helpers.js');
const styles = read('src/modules/family-tree/tree-cards.css');
const renderer = read('src/modules/family-tree/tree-renderer.js');
const sample = { id: 'sample', projectId: 'p1', gender: 'female', names: { first: 'Edith', last: 'Whiskerfield', maiden: 'Purrington' } };
const translations = { Edith: 'Эдит', Whiskerfield: 'Вискерфильд', Purrington: 'Пуррингтон' };
const context = vm.createContext({
    assert, styles, renderer, performance, sample,
    sampleData: { people: [sample] },
    state: { language: 'en', selectedPersonId: '' },
    treeProjectViewState: () => ({ focusPersonId: 'other' }),
    icon: { edit: '<svg/>', plus: '<svg/>', focus: '<svg/>' },
    normalizeLivingStatus: value => value || 'Unknown',
    t: value => value,
    translateText: value => value.replace(/Edith|Whiskerfield|Purrington/g, match => translations[match]),
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
});
vm.runInContext([
    read('src/modules/family-tree/tree-geometry.js'),
    read('src/shared/scene-presentation.js'),
    read('src/modules/family-tree/tree-viewport.js'),
    read('src/shared/genealogy-dates.js'),
    nameHelpers.slice(0, nameHelpers.indexOf('// Shared interactive person search')),
    seed.slice(seed.indexOf('function cleanTreeNamePart'), seed.indexOf('function toTreePerson')),
    view.slice(view.indexOf('const treeSampleNameFields')),
    read('src/modules/family-tree/tree-elk-model.js'),
    read('src/modules/family-tree/tree-elk-layout.js')
].join('\n'), context);
vm.runInContext(`
    assert.equal(TREE_CARD_W, 400);
    assert.equal(TREE_CARD_H, 160);
    assert.equal(TREE_CARD_W / TREE_CARD_H, 2.5);
    assert.equal(TREE_GEOMETRY.avatarSize, 96);
    assert.equal(TREE_GEOMETRY.cardPadding, 14);
    assert.equal(TREE_GEOMETRY.cardContentGap, 12);
    assert.equal(treeParentPlaceholderWidth(2), 180);
    assert.equal(treeParentPlaceholderWidth(1), 400);
    assert.equal(treeParentPlaceholderWidth(2, 'RIGHT'), 400);
    const projection = { people: [{ id: 'P' }], families: [], focusPersonId: 'P',
        branchRoles: { ancestorGenerations: 1, parentPresenceByPerson: new Map([['P', { father: false, mother: false }]]) } };
    for (const direction of ['DOWN', 'RIGHT'])
    {
        const input = prepareElkTreeInput(projection, undefined, direction);
        assert.equal(input.people.length, 3);
        assert.equal(input.people.find(person => person.id === input.focusId).width, 400);
        assert.equal(input.people.find(person => person.id === input.focusId).height, 160);
        const missing = input.people.filter(person => person.placeholder);
        assert.equal(missing.length, 2);
        for (const person of missing)
        {
            assert.equal(person.width, direction === 'DOWN' ? 180 : 400);
            assert.equal(person.height, 160);
        }
    }
    for (const [scale, tier] of [[1, 'full'], [.7, 'full'], [.699, 'short'], [.575, 'short'], [.574, 'compact'],
        [.4375, 'compact'], [.4374, 'actions'], [.2875, 'actions'], [.2874, 'label'], [.12, 'label'], [.119, 'marker']])
        assert.equal(treeDetailLevel(scale), tier);
    const person = { id: 'custom', gender: 'female', names: {
        first: 'Anna', middle: 'Alexandra', last: 'Example-Surname', maiden: 'Long-Maiden-Surname' },
        birthFact: { first: { year: 1918, month: 9, day: 21 } }, deathFact: { first: { year: 1991, month: 3, day: 3 } },
        status: 'Deceased', layoutX: 0, layoutY: 0 };
    const original = JSON.stringify(person);
    const record = { ...person, ...treePersonCardNames(person), first: person.names.first };
    assert.equal(record.chartName, 'Anna Alexandra Example-Surname');
    assert.equal(record.chartMaiden, 'Long-Maiden-Surname');
    assert.equal(record.name, 'Anna Alexandra Example-Surname (Long-Maiden-Surname)');
    const html = renderTreePersonCard(record);
    assert.ok(html.includes('class="tree-maiden" title="Long-Maiden-Surname">(Long-Maiden-Surname)</span>'));
    assert.ok(html.includes('aria-label="Anna Alexandra Example-Surname (Long-Maiden-Surname)'));
    assert.ok(html.includes('21 Sep 1918'));
    assert.ok(html.includes('3 Mar 1991'));
    assert.ok(html.includes('data-card-edit="custom"'));
    assert.ok(html.includes('data-card-add="relative"'));
    assert.equal(JSON.stringify(person), original);
    assert.equal(treePersonCardNames({ ...person, names: { ...person.names, maiden: person.names.last } }).chartMaiden, undefined);
    const localized = treePersonDisplayNames({ ...sample, ...treePersonCardNames(sample), first: 'Edith' });
    assert.equal(localized.chartName, 'Эдит Вискерфильд');
    assert.equal(localized.chartMaiden, 'Пуррингтон');
    assert.equal(localized.displayName, 'Эдит Вискерфильд (Пуррингтон)');
    assert.equal(treePersonDisplayNames({ id: 'custom', name: 'Only Name' }).chartName, 'Only Name');
    assert.ok(styles.includes('grid-template-columns: var(--tree-avatar-size, 96px) minmax(0, 1fr)'));
    assert.ok(styles.includes('--person-avatar-height: var(--person-avatar-width)'));
    assert.ok(styles.includes('font-size: 18px;'));
    assert.ok(styles.includes('font-size: 16px;'));
    assert.ok(styles.includes('.tree-person-card:is(:hover, :focus-visible, :has(:focus-visible)) .card-actions'));
    assert.ok(styles.includes('@media (any-pointer: coarse)'));
    assert.ok(renderer.includes('updateTreePortraits(runtime, visible, detail, 1, trace)'));
`, context);
console.log('Chart card geometry, projected semantic tiers, identity, dates, square portrait demand and action visibility contract passed.');
