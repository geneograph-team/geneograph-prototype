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
    assert, styles, renderer, performance, sample, window: { devicePixelRatio: 1 },
    sampleData: { people: [sample] },
    state: { language: 'en', selectedPersonId: '' },
    treeProjectViewState: () => ({ focusPersonId: 'other' }),
    normalizeLivingStatus: value => value || 'Unknown',
    t: value => value,
    translateText: value => value.replace(/Edith|Whiskerfield|Purrington/g, match => translations[match]),
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
});
vm.runInContext([
    read('src/core/icons.js'),
    read('src/modules/family-tree/tree-geometry.js'),
    read('src/shared/scene-presentation.js'),
    read('src/modules/family-tree/tree-viewport.js'),
    read('src/shared/portrait-thumbnails.js'),
    read('src/modules/family-tree/tree-portraits.js'),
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
        [.4375, 'compact'], [.4374, 'identity'], [.2875, 'identity'], [.2874, 'thumbnail'],
        [.2, 'thumbnail'], [.1999, 'label'], [.16, 'label'], [.12, 'label'], [.119, 'marker']])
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
    const dateCases = [
        [null, { first: { year: 1968 } }, 'Deceased', 'en', false, '? – 1968'],
        [{ first: { year: 1922, month: 11, day: 11 } }, null, 'Unknown', 'en', false, '11 Nov 1922 – ?'],
        [{ first: { year: 1922 } }, null, 'Deceased', 'en', true, '1922 – ?'],
        [null, { first: { year: 1968 } }, 'Deceased', 'ru', true, '? – 1968'],
        [{ first: { year: 1922 } }, null, 'Living', 'en', false, '1922'],
        [{ first: { year: 1922 } }, { first: { year: 1968 } }, 'Deceased', 'en', true, '1922–1968']
    ];
    for (const [birth, death, status, language, compact, expected] of dateCases)
        assert.equal(treeCardDatePresentation(birth, death, status, language, compact).join(' '), expected);
    assert.equal(treeCardDatePresentation(null, null, 'Living', 'en').length, 0);
    const partial = renderTreePersonCard({ ...record, birthFact: null, deathFact: { first: { year: 1968 } } });
    assert.ok(partial.includes('? – 1968'));
    assert.ok(html.includes('data-card-edit="custom"'));
    assert.ok(html.includes('data-card-add="relative"'));
    const focusedRecord = { ...record, id: 'other', occurrenceCount: 3, hasParents: true, preferredContext: true };
    const focusedHtml = renderTreePersonCard(focusedRecord);
    assert.ok(focusedHtml.includes('aria-current="true"'));
    assert.ok(focusedHtml.includes('class="tree-card-badges"><span class="tree-focus-badge" title="Focus person" aria-hidden="true">' + icon.treeFocusBadge + '</span><button'));
    assert.equal((icon.treeFocusBadge.match(/<svg\\b/g) || []).length, 1);
    assert.ok(icon.treeFocusBadge.includes('viewBox="0 0 28 28"'));
    assert.ok(icon.treeFocusBadge.includes('<rect class="tree-focus-badge-fill" width="28" height="28" rx="4"/>'));
    assert.ok(icon.treeFocusBadge.includes('<g transform="translate(3 3) scale(0.04296875)">'));
    assert.equal(512 * .04296875, 22);
    assert.equal((28 - 22) / 2, 3);
    assert.ok(icon.treeFocusBadge.includes(focusIconPaths));
    assert.ok(icon.focus.includes(focusIconPaths));
    assert.ok(focusedHtml.includes('data-tree-expand-ancestry aria-label="Show ancestry here"'));
    assert.ok(focusedHtml.includes('>×3</button>'));
    assert.ok(!focusedHtml.includes('tree-occurrence-number'));
    assert.ok(focusedHtml.includes('cards in tree: 3'));
    const secondaryHtml = renderTreePersonCard({ ...focusedRecord, primary: false, expanded: true });
    assert.ok(!secondaryHtml.includes('class="tree-focus-badge"'));
    assert.ok(secondaryHtml.includes('title="Ancestry shown here"'));
    assert.ok(!secondaryHtml.includes('data-tree-expand-ancestry'));
    const largeCountHtml = renderTreePersonCard({ ...focusedRecord, occurrenceCount: 123 });
    assert.ok(largeCountHtml.includes('--tree-occurrence-digits: 3;'));
    assert.ok(largeCountHtml.includes('>×123</button>'));
    assert.ok(secondaryHtml.includes('>×3</span>'));
    assert.ok(!renderTreePersonCard(record).includes('class="tree-card-badges"'));
    assert.equal(treePersonDisplayNames(record).identityName, 'Anna E.');
    assert.equal(treePersonDisplayNames(record).initials.pair, 'AE');
    assert.ok(html.includes('>Anna E.</h3>'));
    assert.ok(html.includes('class="tree-label-initials" aria-hidden="true">AE</span>'));
    assert.equal(treePersonDisplayNames({ id: 'surname', names: { last: 'Smith' }, name: 'Smith' }).identityName, 'Smith');
    assert.equal(treePersonDisplayNames({ id: 'given', names: { first: 'Anna' }, name: 'Anna' }).identityName, 'Anna');
    assert.equal(treePersonDisplayNames({ id: 'maiden', names: { first: 'Anna', maiden: 'Smith' }, name: 'Anna (Smith)' }).identityName, 'Anna S.');
    assert.equal(treeCardInitials({ names: { first: 'Élodie', last: 'Öberg' } }).pair, 'ÉÖ');
    assert.equal(treeCardInitials({ names: {} }).pair, '?');
    assert.equal(JSON.stringify(person), original);
    assert.equal(treePersonCardNames({ ...person, names: { ...person.names, maiden: person.names.last } }).chartMaiden, undefined);
    const localized = treePersonDisplayNames({ ...sample, ...treePersonCardNames(sample), first: 'Edith' });
    assert.equal(localized.chartName, 'Эдит Вискерфильд');
    assert.equal(localized.chartMaiden, 'Пуррингтон');
    assert.equal(localized.displayName, 'Эдит Вискерфильд (Пуррингтон)');
    assert.equal(localized.identityName, 'Эдит В.');
    assert.equal(localized.initials.pair, 'ЭВ');
    assert.equal(treePersonDisplayNames({ id: 'custom', name: 'Only Name' }).chartName, 'Only Name');
    assert.ok(styles.includes('grid-template-columns: var(--tree-avatar-size, 96px) minmax(0, 1fr)'));
    assert.ok(styles.includes('--person-avatar-height: var(--person-avatar-width)'));
    assert.ok(styles.includes('font-size: 18px;'));
    assert.ok(styles.includes('font-size: 16px;'));
    const rule = selector => styles.slice(styles.indexOf(selector + ' {'), styles.indexOf('}', styles.indexOf(selector + ' {')));
    assert.ok(rule('.tree-name').includes('font-weight: 600;'));
    assert.ok(rule('.tree-name').includes('line-height: 1.3;'));
    assert.ok(rule('.tree-name').includes('max-height: 2.6em;'));
    assert.ok(rule('.tree-name').includes('flex-shrink: 0;'));
    assert.ok(rule('.tree-maiden').includes('font-weight: 500;'));
    assert.ok(rule('.tree-dates').includes('font-weight: 450;'));
    assert.ok(rule('.tree-dates').includes('margin: 6px 0 0;'));
    assert.ok(rule('.tree-card-avatar-stack > .tree-avatar').includes('font-weight: 700;'));
    assert.ok(rule('.tree-card-avatar-stack > .tree-avatar').includes('background: var(--tree-avatar-placeholder-fill);'));
    assert.ok(rule('.tree-occurrence-badge').includes('background: var(--tree-avatar-placeholder-fill);'));
    assert.ok(rule('.tree-occurrence-badge').includes('border-radius: 999px;'));
    assert.ok(rule('.tree-occurrence-badge').includes('border: 0;'));
    assert.ok(rule('.tree-occurrence-badge').includes('color: var(--tree-avatar-placeholder-ink);'));
    assert.ok(rule('.tree-occurrence-badge').includes('width: var(--tree-occurrence-width);'));
    assert.ok(rule('.tree-occurrence-badge').includes('white-space: nowrap;'));
    assert.ok(!styles.includes('.tree-occurrence-number'));
    assert.ok(!styles.includes('--tree-badge-number-fill'));
    assert.ok(rule('[data-tree-expand-ancestry].tree-occurrence-badge').includes('pointer-events: auto;'));
    assert.ok(!rule('[data-tree-expand-ancestry].tree-occurrence-badge').includes('border'));
    assert.ok(rule('[data-tree-expand-ancestry].tree-occurrence-badge:focus-visible').includes('outline:'));
    // Width budget keeps one-digit counts round and long counts legible.
    const countWidth = digits => Math.max(30, 30 * .44 * (digits + 1) * .66 + 30 * .3);
    assert.equal(countWidth(1), 30);
    assert.ok(countWidth(2) > 30 && countWidth(3) > countWidth(2));
    assert.ok(rule('.tree-card-badges').includes('inset-inline-end: var(--tree-badge-inset);'));
    assert.ok(rule('.tree-focus-badge').includes('width: var(--tree-focus-size);'));
    assert.ok(rule('.tree-focus-badge').includes('height: var(--tree-focus-size);'));
    assert.ok(!rule('.tree-focus-badge').includes('background:'));
    assert.ok(rule('.tree-focus-badge').includes('color: var(--tree-avatar-placeholder-ink);'));
    assert.ok(rule('.tree-focus-badge > svg').includes('display: block;'));
    assert.ok(rule('.tree-focus-badge > svg').includes('width: 100%;'));
    assert.ok(rule('.tree-focus-badge > svg').includes('height: 100%;'));
    assert.ok(rule('.tree-focus-badge > svg').includes('margin: 0;'));
    assert.ok(rule('.tree-focus-badge-fill').includes('fill: var(--tree-avatar-placeholder-fill);'));
    assert.ok(styles.includes('--tree-focus-size: 28px;'));
    assert.ok(styles.includes('--tree-occurrence-size: 30px;'));
    assert.ok(rule('.tree-workspace.has-color-fill .tree-person-card.selected').includes('--tree-avatar-placeholder-fill: #80c5a0;'));
    assert.ok(rule(':root[data-theme="dark"] .tree-workspace.has-color-fill .tree-person-card.selected').includes('--tree-avatar-placeholder-fill: var(--gg-selected-border);'));
    assert.ok(styles.includes('.tree-stage[data-hide-focus-badge="true"] .tree-focus-badge,'));
    assert.ok(rule('.tree-stage[data-hide-focus-badge="true"] .tree-person-card:not(.has-tree-occurrences) .tree-card-badges').includes('display: none;'));
    assert.ok(rule('.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.is-focus-person .tree-card-content').includes('padding-inline-end:'));
    assert.ok(rule('.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.has-tree-occurrences.is-focus-person .tree-card-content').includes('var(--tree-focus-size)'));
    // Thumbnail occurrences use the same centered identity row as ordinary
    // cards, with horizontal clearance supplied by the common badge rule.
    assert.ok(!styles.includes('.tree-stage[data-detail-level="thumbnail"] .tree-person-card.has-tree-occurrences .tree-card-content'));
    assert.ok(rule('.tree-card-content').includes('justify-content: safe center;'));
    assert.ok(rule('.tree-person-card.has-tree-occurrences .tree-card-content').includes('max(var(--tree-action-reserve), calc(var(--tree-occurrence-width) + 8px))'));
    const thumbnailName = rule('.tree-stage[data-detail-level="thumbnail"] .tree-given-name');
    assert.ok(thumbnailName.includes('white-space: nowrap;'));
    assert.ok(thumbnailName.includes('text-overflow: ellipsis;'));
    // Keep a positive name lane even for multi-digit occurrence badges.
    const thumbnailIdentityWidth = TREE_CARD_W - 4 - 2 * TREE_GEOMETRY.cardPadding - 110 - TREE_GEOMETRY.cardContentGap;
    assert.equal(thumbnailIdentityWidth, 246);
    for (const digits of [1, 2, 3])
    {
        const badgeWidth = Math.max(56, 56 * .44 * (digits + 1) * .66 + 56 * .3);
        assert.ok(thumbnailIdentityWidth - badgeWidth - 8 > 0);
        const nameRight = TREE_CARD_W - 2 - TREE_GEOMETRY.cardPadding - badgeWidth - 8;
        const badgeLeft = TREE_CARD_W - 2 - 8 - badgeWidth;
        assert.ok(nameRight < badgeLeft);
    }
    assert.ok(!styles.includes('.tree-person-card:is(.has-tree-occurrences, .is-focus-person)'));
    assert.ok(rule('.tree-stage[data-detail-level="label"] .tree-person-card.has-tree-occurrences .tree-card-content').includes('padding-inline: 0;'));
    // Execute the renderer's shared predicate and both actual assignments.
    const visibilityLines = renderer.split('\\n').filter(line => line.includes('const hideCardActions =')
        || line.includes('stage.dataset.hideFocusBadge =') || line.includes('stage.dataset.hideCardActions ='));
    assert.equal(visibilityLines.length, 3);
    const stage = { dataset: {} };
    for (const [k, hidden] of [[.12, true], [.23, true], [.2875, true], [.2999, true], [.30, false], [.301, false], [.4375, false], [1, false]])
    {
        new Function('stage', 'transform', visibilityLines.join('\\n'))(stage, { k });
        assert.equal(stage.dataset.hideFocusBadge, String(hidden));
        assert.equal(stage.dataset.hideCardActions, String(hidden));
    }
    assert.ok(!styles.includes('.tree-avatar:not(.has-photo)'));
    assert.ok(rule('.tree-card-content').includes('justify-content: safe center;'));
    assert.ok(!styles.includes('grid-template-rows: minmax(0, 1fr) 26px;'));
    assert.ok(!styles.includes('padding-inline-end: calc(2 * var(--tree-action-size) + 4px);'));
    const fullCard = rule('.tree-stage:is([data-detail-level="full"], [data-detail-level="short"]) .tree-person-card');
    assert.ok(fullCard.includes('padding-block: 0;'));
    assert.ok(fullCard.includes('grid-template-rows: minmax(0, 1fr) max-content minmax(calc(var(--tree-action-size) + 4px), 1fr);'));
    assert.ok(rule('.tree-stage:is([data-detail-level="full"], [data-detail-level="short"]) :is(.tree-card-avatar-stack, .tree-card-content)').includes('grid-row: 2;'));
    assert.ok(rule('.tree-stage:is([data-detail-level="full"], [data-detail-level="short"]) .tree-person-card .card-actions').includes('inset-block-end: 3px;'));
    assert.ok(rule('.tree-dates-full').includes('gap: 0 5px;'));
    // Full detail's two name lines, maiden line and two date lines fit
    // above the 36px actions plus the four-pixel footer clearance.
    assert.ok(2 * 18 * 1.3 + 16 * 1.3 + 6 + 2 * 16 * 1.3 <= TREE_CARD_H - 4 - 36 - 4);
    // Short detail can accommodate its square avatar and 42px actions.
    assert.ok(TREE_GEOMETRY.avatarSize + 42 + 4 <= TREE_CARD_H - 4);
    assert.equal(treeCardDatePresentation({ first: { year: 1946, month: 2, day: 14 } },
        { first: { year: 2018, month: 11, day: 22 } }, 'Deceased', 'en').join(' '),
        '14 Feb 1946 – 22 Nov 2018');
    const hoverMedia = styles.slice(styles.indexOf('@media (hover: hover) and (pointer: fine)'), styles.indexOf('@media (any-pointer: coarse)'));
    const touchMedia = styles.slice(styles.indexOf('@media (any-pointer: coarse)'), styles.indexOf('.tree-person-card .card-action {', styles.indexOf('@media (any-pointer: coarse)')));
    assert.ok(rule('.tree-person-card').includes('--tree-actions-visible: 1;'));
    assert.ok(rule('.tree-person-card').includes('--tree-action-pointer-events: auto;'));
    assert.ok(hoverMedia.includes('.tree-person-card {'));
    assert.ok(hoverMedia.includes('--tree-actions-visible: 0;'));
    assert.ok(hoverMedia.includes('--tree-action-pointer-events: none;'));
    assert.ok(hoverMedia.includes('.tree-person-card:is(:hover, :focus-visible, :has(:focus-visible)) {'));
    assert.ok(hoverMedia.includes('--tree-actions-visible: 1;'));
    assert.ok(hoverMedia.includes('--tree-action-pointer-events: auto;'));
    assert.ok(touchMedia.includes('--tree-actions-visible: 1;'));
    assert.ok(touchMedia.includes('--tree-action-pointer-events: auto;'));
    // Opacity and the reserved lane must use the same visibility token.
    assert.ok(rule('\\n.tree-person-card .card-actions').includes('opacity: var(--tree-actions-visible);'));
    assert.ok(rule('\\n.tree-person-card .card-actions').includes('pointer-events: var(--tree-action-pointer-events);'));
    assert.ok(renderer.includes('updateTreePortraits(runtime, visible, detail, 1, trace)'));
    assert.ok(renderer.includes('if (hideCardActions)'));
    assert.ok(renderer.includes("detail === 'label' && transform.k < .16"));
    assert.ok(rule('.tree-stage[data-hide-card-actions="true"] .tree-person-card .card-actions').includes('display: none;'));
    assert.ok(rule('.tree-person-card').includes('--tree-action-reserve: 0px;'));
    const actionLane = rule('.tree-stage:not([data-hide-card-actions="true"]):is([data-detail-level="compact"], [data-detail-level="identity"]) .tree-person-card');
    assert.ok(actionLane.includes('--tree-action-reserve: calc(var(--tree-actions-visible) * (2 * var(--tree-action-size) + 4px + 8px));'));
    assert.ok(rule('.tree-card-content').includes('padding-inline-end: var(--tree-action-reserve);'));
    for (const selector of [
        '.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.is-focus-person .tree-card-content',
        '.tree-person-card.has-tree-occurrences .tree-card-content',
        '.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.has-tree-occurrences.is-focus-person .tree-card-content'])
        assert.ok(rule(selector).includes('max(var(--tree-action-reserve),'));
    const compactCard = rule('.tree-stage[data-detail-level="compact"] .tree-person-card');
    const identityCard = rule('.tree-stage[data-detail-level="identity"] .tree-person-card');
    assert.ok(compactCard.includes('--tree-action-size: 56px;'));
    assert.ok(compactCard.includes('--tree-action-icon-size: 32px;'));
    assert.ok(identityCard.includes('--tree-action-size: 80px;'));
    assert.ok(identityCard.includes('--tree-action-icon-size: 44px;'));
    assert.ok(rule('.tree-person-card .card-action svg').includes('width: var(--tree-action-icon-size);'));
    const trimName = rule('.tree-stage:not([data-hide-card-actions="true"])[data-detail-level="identity"] .tree-name-identity');
    assert.ok(trimName.includes('white-space: nowrap;'));
    assert.ok(trimName.includes('text-overflow: ellipsis;'));
    assert.ok(styles.includes('.tree-stage:not([data-hide-card-actions="true"])[data-detail-level="compact"] .tree-name-compact,'));
    assert.ok(!actionLane.includes('grid-template-rows:') && !actionLane.includes('align-self:'));
    // The full identity column is 260 layout units. Actions occupy their
    // own horizontal lane, without additive reservations for ordinary badges.
    const identityWidth = TREE_CARD_W - 4 - 2 * TREE_GEOMETRY.cardPadding - TREE_GEOMETRY.avatarSize - TREE_GEOMETRY.cardContentGap;
    assert.equal(identityWidth, 260);
    for (const [scale, size, focus, occurrence] of [[.4375, 56, 34, 36], [.30, 80, 42, 44]])
    {
        const actionReserve = 2 * size + 4 + 8;
        const badgeReserve = focus + occurrence + 4 + 8;
        assert.ok(size * scale >= 24);
        assert.equal(Math.max(actionReserve, badgeReserve), actionReserve);
        assert.ok((identityWidth - actionReserve) * scale >= 26);
        // Desktop at rest reclaims the entire action lane but keeps visible
        // badge clearance; hover, keyboard focus and touch reserve it.
        for (const badge of [0, focus + 8, occurrence + 8, badgeReserve])
        {
            assert.equal(identityWidth - Math.max(0 * actionReserve, badge), identityWidth - badge);
            assert.ok(identityWidth - Math.max(actionReserve, badge) < identityWidth - badge);
        }
        assert.ok(10 + Math.max(focus, occurrence) <= TREE_CARD_H - 8 - size, 'top badges and bottom actions do not intersect');
    }
    assert.ok(rule('.tree-stage[data-detail-level="thumbnail"] .tree-person-card').includes('--tree-avatar-size: 110px;'));
    assert.ok(!styles.includes('[data-detail-level="actions"]'));
    // Compact's single name line and compact dates fit the centered row.
    assert.ok(27 * 1.3 + 6 + 23 * 1.3 <= TREE_CARD_H - 2 * TREE_GEOMETRY.cardPadding - 4);
    assert.ok(110 * .2 >= 22);
    assert.ok(50 * .2 >= 10);
    // Exercise actual lease demand across semantic stages with one visible
    // cropped portrait and a second offscreen card. No browser decode mock
    // is required to verify subscription, retention and release.
    let subscriptions = 0, releases = 0, descriptorLookups = 0;
    const visible = { left: 0, top: 0, right: 400, bottom: 200 };
    const avatar = {
        getBoundingClientRect: () => ({ left: 10, top: 10, right: 40, bottom: 40, width: 30, height: 30 }),
        querySelector: () => null, classList: { remove() {} }
    };
    const descriptor = { key: 'photo', request: { source: 'test' } };
    const descriptors = new Map([['custom', descriptor]]);
    const runtime = {
        contentRevision: 1, portraitRevision: 1, portraitDescriptors: descriptors,
        canvas: { getBoundingClientRect: () => visible },
        cards: { children: [
            { __data__: { bounds: visible }, dataset: { personId: 'custom' }, querySelector: () => avatar },
            { __data__: { bounds: { left: 500, top: 0, right: 700, bottom: 200 } }, dataset: { personId: 'offscreen' },
                querySelector: () => { descriptorLookups++; return avatar; } }
        ] },
        portraitCache: { hasReady: () => false, subscribe: () => { subscriptions++; return () => { releases++; }; } }
    };
    for (const tier of ['full', 'short', 'compact', 'identity', 'thumbnail'])
    {
        updateTreePortraits(runtime, visible, tier, 1);
        assert.equal(runtime.portraitLeases.size, 1);
    }
    assert.equal(subscriptions, 1, 'same crop and derivative tier keep one lease');
    assert.equal(descriptorLookups, 0);
    updateTreePortraits(runtime, visible, 'label', 1);
    assert.equal(runtime.portraitLeases.size, 0);
    assert.equal(releases, 1);
    updateTreePortraits(runtime, visible, 'marker', 1);
    assert.equal(subscriptions, 1);
    updateTreePortraits(runtime, visible, 'thumbnail', 1);
    assert.equal(subscriptions, 2);
    updateTreePortraits(runtime, visible, 'thumbnail', 1);
    assert.equal(subscriptions, 2);
    clearTreePortraits(runtime);
    assert.equal(releases, 2);
`, context);
console.log('Chart card geometry, projected semantic tiers, identity, dates, square portrait demand and action visibility contract passed.');
