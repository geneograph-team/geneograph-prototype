'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const seed = read('src/shared/tree-seed-model.js');
// Horizontal toolbar icon depicts ancestors on the right, matching presentation.
const toolbarStyles = read('src/modules/family-tree/tree-workspace.css');
const horizontalIconRule = toolbarStyles.split('.tree-toolbar .view-mode[data-tree-view="horizontal"] svg {')[1].split('}')[0];
assert.ok(!horizontalIconRule.includes('transform:'));
assert.ok(horizontalIconRule.includes('width: 22px;') && horizontalIconRule.includes('height: 22px;'));
const toolbarIcons = read('src/core/icons.js');
assert.ok(toolbarIcons.includes('pedigreeView: \'<svg'));
assert.ok(toolbarIcons.includes('M3 9h5v6H3zM16 2h5v6h-5zM16 16h5v6h-5z'));
const view = read('src/modules/family-tree/tree-view.js');
const nameHelpers = read('src/shared/person-name-helpers.js');
const styles = read('src/modules/family-tree/tree-cards.css');
const renderer = read('src/modules/family-tree/tree-renderer.js');
const panel = read('src/modules/people/person-panel.js');
const sidebar = read('src/modules/people/sidebar.js');
const panelStyles = read('src/modules/people/person-panel.css');
const focusLocalization = ['locales/en/people.json', 'locales/en/tree.json', 'locales/ru/tree.json'].map(read).join('\n');
const sample = { id: 'sample', projectId: 'p1', gender: 'female', names: { first: 'Edith', last: 'Whiskerfield', maiden: 'Purrington' } };
const sampleHusband = { id: 'sample-husband', projectId: 'p1', gender: 'male', names: { first: 'Archibald', last: 'Whiskerfield' } };
const sampleWithAffix = { id: 'sample-affix', projectId: 'p1', gender: 'female', names: { prefix: 'Lady', first: 'Edith', last: 'Whiskerfield', maiden: 'Purrington', suffix: 'II' } };
const translations = { Lady: 'Леди', Edith: 'Эдит', Whiskerfield: 'Вискерфильд', Purrington: 'Пуррингтон', II: 'II' };
// Seeded name segments by record id: a segment translates only while it is unchanged.
const seededNames = new Map([sample, sampleHusband, sampleWithAffix].map(record => [record.id, { ...record.names }])
    .concat([['sample-spouse-less', { first: 'Edith', last: '', maiden: 'Purrington' }]]));
const context = vm.createContext({
    assert, styles, renderer, performance, sample, sampleHusband, sampleWithAffix, panelStyles, focusLocalization, sidebar,
    renderEditablePersonAvatar: () => '<span>Avatar</span>',
    renderFamilyTreeHeroLifeDetails: () => '<span>Life details</span>',
    renderPeopleRelationshipLine: () => '',
    renderLivingStatusChip: () => '<span>Living</span>',
    focusCalls: [], navigationCalls: [],
    window: { devicePixelRatio: 1, innerWidth: 1440 },
    BREAKPOINTS: { narrow: 600 },
    sampleData: { people: [sample, sampleHusband, sampleWithAffix] },
    state: { language: 'en', selectedPersonId: '' },
    treeProjectViewState: () => ({ focusPersonId: 'other' }),
    normalizeLivingStatus: value => value || 'Unknown',
    t: value => value,
    isBuiltInSampleProject: projectId => projectId == null || projectId === 'p1',
    isUnchangedBuiltInSampleField: (kind, rec, fieldPath, projId) =>
        kind === 'person'
        && ((rec === sample || rec?.names === sample.names) && rec?.names?.first === 'Edith'
            || (rec === sampleHusband || rec?.names === sampleHusband.names) && rec?.names?.last === 'Whiskerfield'
            || (rec === sampleWithAffix || rec?.names === sampleWithAffix.names) && rec?.names?.first === 'Edith'
            || (rec?.id === 'sample-spouse-less' && rec?.names?.first === 'Edith'))
        && (fieldPath === 'names' || fieldPath === 'names.last')
        && (projId == null || projId === 'p1'),
    localizedBuiltInSampleField: (kind, rec, fieldPath) =>
    {
        if (kind === 'person' && fieldPath.startsWith('names.'))
        {
            const raw = rec?.names?.[fieldPath.slice(6)] || '';
            const unchanged = raw && seededNames.get(rec?.id)?.[fieldPath.slice(6)] === raw;
            return context.state.language === 'ru' && unchanged ? (translations[raw] || raw) : raw;
        }
        return rec?.names?.[fieldPath] || '';
    },
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
});
installI18n(context, { provenance: false });
vm.runInContext([
    read('src/core/icons.js'),
    read('src/modules/family-tree/tree-geometry.js'),
    read('src/shared/scene-presentation.js'),
    read('src/modules/family-tree/tree-viewport.js'),
    read('src/shared/portrait-thumbnails.js'),
    read('src/modules/family-tree/tree-portraits.js'),
    read('src/shared/genealogy-dates.js'),
    nameHelpers,
    seed.slice(seed.indexOf('function cleanTreeNamePart'), seed.indexOf('function toTreePerson')),
    view.slice(view.indexOf('function treeConnectorPath('), view.indexOf('function renderTreeParentPlaceholder(')),
    view.slice(view.indexOf('const treeSampleNameFields')),
    renderer.slice(0, renderer.indexOf('function joinTreeHtml(')),
    read('src/modules/family-tree/tree-elk-model.js'),
    read('src/modules/family-tree/tree-elk-layout.js'),
    read('src/shared/side-panels.js'),
    panel.slice(panel.indexOf('function renderFamilyTreePersonHero('), panel.indexOf('function personSidebarTreePerson(')),
    sidebar.slice(sidebar.indexOf('function bindTreePersonHeroFocus('), sidebar.indexOf('function bindPersonSidebar('))
].join('\n'), context);
vm.runInContext(`
    assert.equal(TREE_CARD_W, 400);
    assert.equal(TREE_CARD_H, 160);
    assert.equal(TREE_CARD_W / TREE_CARD_H, 2.5);
    assert.equal(TREE_GEOMETRY.avatarSize, 96);
    assert.equal(TREE_GEOMETRY.cardPadding, 14);
    assert.equal(TREE_GEOMETRY.cardContentGap, 12);
    assert.equal(treePartnerGap('DOWN'), 40);
    assert.equal(treePartnerGap('RIGHT'), 56);
    assert.equal(treePartnerGap('RIGHT') - TREE_FOCUS_CONTROL_H - TREE_FOCUS_CONTROL_GAP, 16);
    assert.ok(treePartnerGap('RIGHT') > TREE_FOCUS_CONTROL_H + TREE_FOCUS_CONTROL_GAP);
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
    // Reflect the adapter output, not the native solve or its cache.
    // Fractional coordinates and stage width exercise the exact mirror axis.
    const mirrorModel = {
        people: [
            { id: 'p0', personId: 'father', occurrenceId: 'father', primary: true, generation: 0 },
            { id: 'p1', personId: 'mother', occurrenceId: 'mother-repeat', primary: false, generation: 0, occurrenceCount: 2 },
            { id: 'p2', personId: 'child', occurrenceId: 'child', primary: true, generation: 1 },
            { id: 'missing', placeholder: { personId: 'child', label: 'Add parent' }, generation: 0 }
        ],
        families: [{ id: 'f0', canonicalFamilyId: 'family', familyOccurrenceId: 'family-repeat',
            parents: ['p0', 'p1'], children: ['p2'] }],
        deferred: []
    };
    const mirrorProjection = {
        people: [{ id: 'father' }, { id: 'mother' }, { id: 'child' }],
        families: [{ id: 'family', relationshipStatus: 'divorced' }],
        branchRoles: { focusActionPersonIds: new Set(['child']) },
        parentalFamiliesByChild: new Map([['child', ['family', 'alternate']]])
    };
    const mirrorGeometry = {
        direction: 'RIGHT', width: 1100.25, height: 600.5, issues: [], underpasses: [],
        boxes: [
            { id: 'p0', x: 20.25, y: 20, w: 400, h: 160 },
            { id: 'p1', x: 20.25, y: 220, w: 400, h: 160 },
            { id: 'p2', x: 600.5, y: 120, w: 400, h: 160 },
            { id: 'missing', x: 20.25, y: 420, w: 400, h: 160 }
        ],
        junctions: [{ id: 'f0', x: 500.5, y: 190, w: 0, h: 20 }],
        paths: [
            { family: 'f0', person: 'p0', role: 'parent', points: [{ x: 220.25, y: 180 }, { x: 220.25, y: 200 }, { x: 500.5, y: 200 }] },
            { family: 'f0', person: 'p1', role: 'parent', extended: true, points: [{ x: 220.25, y: 220 }, { x: 220.25, y: 200 }, { x: 500.5, y: 200 }] },
            { family: 'f0', person: 'p2', role: 'child', points: [{ x: 500.5, y: 200 }, { x: 600.5, y: 200 }] },
            { family: 'f0', person: 'p2', role: 'child', native: true, points: [{ x: 500.5, y: 200 }, { x: 550.5, y: 200 }, { x: 550.5, y: 240 }, { x: 600.5, y: 240 }] }
        ]
    };
    const nativeSnapshot = JSON.stringify(mirrorGeometry);
    const horizontalLayout = adaptElkTreeLayout(mirrorModel, mirrorGeometry, mirrorProjection);
    const W = Math.ceil(mirrorGeometry.width);
    assert.equal(horizontalLayout.orientation, 'horizontal');
    assert.equal(horizontalLayout.stageWidth, W);
    assert.equal(horizontalLayout.stageHeight, 601);
    assert.equal(horizontalLayout.positionedPeople.length, 3);
    for (let index = 0; index < 3; index++)
    {
        const card = horizontalLayout.positionedPeople[index], box = mirrorGeometry.boxes[index];
        assert.equal(card.layoutX, W - box.x - box.w);
        assert.equal(card.layoutY, box.y);
        assert.equal(card.width, box.w);
        assert.equal(card.height, box.h);
        assert.equal(card.id, mirrorModel.people[index].occurrenceId);
        assert.equal(card.generation, mirrorModel.people[index].generation);
    }
    const [father, mother, child] = horizontalLayout.positionedPeople;
    assert.ok(father.layoutX > child.layoutX && mother.layoutX > child.layoutX);
    assert.ok(father.layoutY < mother.layoutY);
    assert.equal(mother.occurrenceCount, 2);
    assert.equal(horizontalLayout.parentPlaceholders[0].x, W - 420.25);
    assert.equal(horizontalLayout.parentPlaceholders[0].y, 420);
    assert.equal(horizontalLayout.parentPlaceholders[0].width, 400);
    assert.equal(horizontalLayout.focusControls[0].x, child.layoutX + child.width - TREE_FOCUS_CONTROL_W);
    assert.equal(horizontalLayout.focusControls[0].y, child.layoutY - TREE_FOCUS_CONTROL_H - TREE_FOCUS_CONTROL_GAP);
    assert.equal(horizontalLayout.parentalControls.length, 1, 'native paths do not add controls');
    assert.equal(horizontalLayout.parentalControls[0].x, child.layoutX + child.width + 4);
    assert.equal(horizontalLayout.parentalControls[0].y, 186);
    assert.equal(horizontalLayout.parentalControls[0].width, 40);
    assert.equal(horizontalLayout.parentalControls[0].height, 28);
    assert.equal(horizontalLayout.parentalControls[0].y + 14, horizontalLayout.connectorDescriptors[2].points.at(-1).y);
    assert.equal(horizontalLayout.parentalControls[0].canonicalPersonId, 'child');
    assert.equal(horizontalLayout.parentalControls[0].parentalFamily, 'family');
    for (let index = 0; index < mirrorGeometry.paths.length; index++)
    {
        const route = horizontalLayout.connectorDescriptors[index], native = mirrorGeometry.paths[index];
        assert.equal(route.points.length, native.points.length);
        for (let p = 0; p < route.points.length; p++)
        {
            assert.equal(route.points[p].x, W - native.points[p].x);
            assert.equal(route.points[p].y, native.points[p].y);
        }
        assert.equal(route.d, treeConnectorPath(route.points));
        assert.equal(route.familyOccurrenceId, 'family-repeat');
        assert.equal(route.familyId, 'family');
    }
    assert.equal(horizontalLayout.connectorDescriptors[0].role, 'partner');
    assert.equal(horizontalLayout.connectorDescriptors[0].dashCenter, 200);
    assert.equal(horizontalLayout.connectorDescriptors[1].dashCenter, 200);
    assert.ok(horizontalLayout.connectorDescriptors[0].className.includes('is-separated-or-divorced'));
    assert.equal(horizontalLayout.connectorDescriptors[2].points.at(-1).x, child.layoutX + child.width);
    assert.equal(horizontalLayout.connectorDescriptors[2].childId, 'child');
    assert.equal(JSON.stringify(horizontalLayout.colorFamilies[0].parents), JSON.stringify(['father', 'mother-repeat']));
    // Existing renderer builds its bounds, path data, spatial indexes and
    // occurrence lookup directly from the reflected presentation.
    const mirroredScene = createTreeRenderScene(horizontalLayout);
    assert.equal(mirroredScene.primaryByPerson.get('child').bounds.left, child.layoutX);
    assert.equal(mirroredScene.byOccurrence.get('mother-repeat').bounds.left, mother.layoutX);
    assert.ok(mirroredScene.visibility.cards.query(sceneRect(child.layoutX, child.layoutY, child.width, child.height)).some(card => card.id === 'child'));
    assert.ok(mirroredScene.paths.some(path => path.role === 'partner' && Number.isFinite(path.dashOffset)));
    assert.ok(mirroredScene.paths.some(path => path.childIds?.includes('child')));
    // Repeated adaptation of cached raw geometry must not double-reflect.
    assert.equal(JSON.stringify(adaptElkTreeLayout(mirrorModel, mirrorGeometry, mirrorProjection)), JSON.stringify(horizontalLayout));
    assert.equal(JSON.stringify(mirrorGeometry), nativeSnapshot);
    const verticalGeometry = { ...mirrorGeometry, direction: 'DOWN' };
    const verticalLayout = adaptElkTreeLayout(mirrorModel, verticalGeometry, mirrorProjection);
    assert.equal(verticalLayout.orientation, 'vertical');
    assert.equal(verticalLayout.positionedPeople[0].layoutX, mirrorGeometry.boxes[0].x);
    assert.equal(verticalLayout.parentPlaceholders[0].x, mirrorGeometry.boxes[3].x);
    assert.equal(verticalLayout.focusControls[0].x, 600.5 + 400 - TREE_FOCUS_CONTROL_W);
    assert.equal(verticalLayout.parentalControls[0].x, 600.5 - 20);
    assert.equal(verticalLayout.parentalControls[0].y, 200 - 38);
    assert.equal(verticalLayout.parentalControls[0].width, 40);
    assert.equal(verticalLayout.parentalControls[0].height, 28);
    assert.equal(verticalLayout.parentalControls[0].x + 20, 600.5);
    assert.equal(200 - (verticalLayout.parentalControls[0].y + 28), 10);
    // Compare the two centers relative to their respective card-edge anchors.
    assert.equal(200 - (verticalLayout.parentalControls[0].y + 14),
        verticalLayout.positionedPeople[2].layoutY - (verticalLayout.focusControls[0].y + TREE_FOCUS_CONTROL_H / 2));
    const parentalStyle = styles.slice(styles.indexOf('.tree-parental-control {'), styles.indexOf('.tree-parental-picker {'));
    assert.ok(parentalStyle.includes('font-size: 15px;'));
    assert.ok(parentalStyle.includes('border-radius: 8px;'));
    assert.ok(parentalStyle.includes('box-sizing: border-box;'));
    assert.ok(parentalStyle.includes('padding: 0;'));
    assert.ok(parentalStyle.includes('place-items: center;'));
    assert.ok(styles.includes('.tree-parental-control:hover,'));
    assert.ok(styles.includes('.tree-parental-control:focus-visible,'));
    assert.equal(verticalLayout.connectorDescriptors[2].points, mirrorGeometry.paths[2].points);
    assert.equal(JSON.stringify(mirrorGeometry), nativeSnapshot);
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
    assert.equal(record.compactName, 'Anna Alexandra Example-Surname (Long-Maiden-Surname)');
    const html = renderTreePersonCard(record);
    assert.ok(html.includes('<span class="tree-maiden" title="Long-Maiden-Surname"><span class="tree-name-word">(Long-Maiden-Surname)</span></span>'));
    assert.ok(html.includes('aria-label="Anna Alexandra Example-Surname (Long-Maiden-Surname)'));
    assert.ok(html.includes('21 Sep 1918'));
    assert.ok(html.includes('3 Mar 1991'));
    const dateCases = [
        [null, { first: { year: 1968 } }, 'Deceased', 'en', false, '? – 1968'],
        [{ first: { year: 1922, month: 11, day: 11 } }, null, 'Unknown', 'en', false, '11 Nov 1922 – ?'],
        [{ first: { year: 1922 } }, null, 'Deceased', 'en', true, '1922 – ?'],
        [null, { first: { year: 1968 } }, 'Deceased', 'ru', true, '? – 1968'],
        [{ first: { year: 1922 } }, null, 'Living', 'en', false, '1922'],
        [{ first: { year: 1922 } }, { first: { year: 1968 } }, 'Deceased', 'en', true, '1922 – 1968'],
        [{ dateType: 'Between', first: { year: 1910 }, second: { year: 1915 } }, null, 'Living', 'en', true, 'bet. 1910 – 1915'],
        [{ dateType: 'Between', first: { year: 1910 }, second: { year: 1915 } }, null, 'Living', 'ru', true, 'между 1910 – 1915']
    ];
    for (const [birth, death, status, language, compact, expected] of dateCases)
        assert.equal(treeCardDatePresentation(birth, death, status, language, compact).join(' '), expected);
    assert.equal(treeCardDatePresentation(null, null, 'Living', 'en').length, 0);
    // The relationship diagram's cards are buttons: the same face, inline and without actions.
    const face = renderTreePersonCardFace(record, { inline: true });
    assert.ok(!/<(?:div|h3|button)\\b/.test(face));
    for (const level of ['tree-given-name', 'tree-label-initials', 'tree-name-identity', 'tree-name-full', 'tree-name-compact', 'tree-dates-full', 'tree-dates-compact'])
        assert.ok(face.includes(level) && html.includes(level), level);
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
    assert.equal(treePersonDisplayNames(record).identityName, 'Anna A. Example-Surname');
    assert.equal(treePersonDisplayNames(record).initials.pair, 'AE');
    assert.ok(html.includes('><span class="tree-name-word">Anna</span> <span class="tree-name-word">A.</span> <span class="tree-name-word tree-name-surname">Example-Surname</span></h3>'));
    assert.equal(renderTreeNameWords('van der Meer', true),
        '<span class="tree-name-word tree-name-surname">van</span> <span class="tree-name-word tree-name-surname">der</span> <span class="tree-name-word tree-name-surname">Meer</span>');
    // Keep authored word boundaries, Unicode, punctuation and safe HTML.
    assert.equal(renderTreeNameWords('  Анна   Мария Б.  '),
        '<span class="tree-name-word">Анна</span> <span class="tree-name-word">Мария</span> <span class="tree-name-word">Б.</span>');
    assert.equal(renderTreeNameWords(''), '');
    assert.equal(renderTreeNameWords('Élodie <script>&'),
        '<span class="tree-name-word">Élodie</span> <span class="tree-name-word">&lt;script&gt;&amp;</span>');
    assert.equal(renderTreeNameWords('Анна-Мария'),
        '<span class="tree-name-word">Анна-Мария</span>');
    assert.ok(html.includes('class="tree-label-initials" aria-hidden="true">AE</span>'));
    assert.equal(treePersonDisplayNames({ id: 'surname', names: { last: 'Smith' }, name: 'Smith' }).identityName, 'Smith');
    assert.equal(treePersonDisplayNames({ id: 'given', names: { first: 'Anna' }, name: 'Anna' }).identityName, 'Anna');
    assert.equal(treePersonDisplayNames({ id: 'maiden', names: { first: 'Anna', maiden: 'Smith' }, name: 'Anna (Smith)' }).identityName, 'Anna Smith');
    assert.equal(treeCardInitials({ names: { first: 'Élodie', last: 'Öberg' } }).pair, 'ÉÖ');
    assert.equal(treeCardInitials({ names: {} }).pair, '?');
    // Shared name policies used by Tree, People and Geneograph card names.
    const policyNames = { prefix: 'Lady', first: ' Edith ', middle: 'Mabel', last: 'Whiskerfield', suffix: 'II' };
    assert.equal(composePersonDisplayName(policyNames), 'Lady Edith Mabel Whiskerfield II');
    assert.equal(composePersonDisplayName(policyNames, { maiden: 'Purrington' }), 'Lady Edith Mabel Whiskerfield (Purrington) II');
    assert.equal(composePersonDisplayName(policyNames, { policy: 'card' }), 'Edith Whiskerfield');
    assert.equal(composePersonDisplayName(policyNames, { policy: 'sort' }), 'Whiskerfield Edith Mabel');
    assert.equal(composePersonDisplayName({ maiden: 'Purrington' }, { maiden: 'Purrington' }), '');
    assert.equal(JSON.stringify(person), original);
    assert.equal(treePersonCardNames({ ...person, names: { ...person.names, maiden: person.names.last } }).chartMaiden, undefined);
    // A maiden name shows unless the person is male (#910).
    for (const [gender, maiden] of [['female', 'Purrington'], ['unknown', 'Purrington'], ['male', undefined]])
        assert.equal(treePersonCardNames({ ...sample, gender }).chartMaiden, maiden);
    const sampleProjected = { ...sample, ...treePersonCardNames(sample), first: 'Edith' };
    const enSampleNames = treePersonDisplayNames(sampleProjected);
    assert.equal(enSampleNames.chartName, 'Edith Whiskerfield');
    assert.equal(enSampleNames.chartMaiden, 'Purrington');
    assert.equal(enSampleNames.displayName, 'Edith Whiskerfield (Purrington)');
    const enAffix = treePersonDisplayNames({ ...sampleWithAffix, ...treePersonCardNames(sampleWithAffix), first: 'Edith' });
    assert.equal(enAffix.chartName, 'Lady Edith Whiskerfield II');
    assert.equal(enAffix.displayName, 'Lady Edith Whiskerfield (Purrington) II');
    state.language = 'ru';
    const localized = treePersonDisplayNames(sampleProjected);
    assert.equal(localized.chartName, 'Эдит Вискерфильд');
    assert.equal(localized.chartMaiden, 'Пуррингтон');
    assert.equal(localized.displayName, 'Эдит Вискерфильд (Пуррингтон)');
    assert.equal(localized.identityName, 'Эдит Вискерфильд');
    assert.equal(localized.initials.pair, 'ЭВ');
    const ruAffix = treePersonDisplayNames({ ...sampleWithAffix, ...treePersonCardNames(sampleWithAffix), first: 'Edith' });
    assert.equal(ruAffix.chartName, 'Леди Эдит Вискерфильд II');
    assert.equal(ruAffix.displayName, 'Леди Эдит Вискерфильд (Пуррингтон) II');
    // Spouse-surname projection policy (when names.last is empty) resolves via owning spouse identity in both EN and RU.
    const spouseLessCard = {
        id: 'sample-spouse-less', projectId: 'p1', gender: 'female',
        names: { first: 'Edith', last: '', maiden: 'Purrington' },
        first: 'Edith',
        name: 'Edith Whiskerfield (Purrington)',
        compactName: 'Edith Whiskerfield (Purrington)',
        chartName: 'Edith Whiskerfield',
        chartMaiden: 'Purrington',
        spouseSurnameOwner: sampleHusband
    };
    state.language = 'en';
    assert.equal(treePersonDisplayNames(spouseLessCard).displayName, 'Edith Whiskerfield (Purrington)');
    assert.equal(treePersonDisplayNames(spouseLessCard).chartName, 'Edith Whiskerfield');
    state.language = 'ru';
    assert.equal(treePersonDisplayNames(spouseLessCard).displayName, 'Эдит Вискерфильд (Пуррингтон)');
    assert.equal(treePersonDisplayNames(spouseLessCard).chartName, 'Эдит Вискерфильд');
    const authoredSpouseCard = {
        ...spouseLessCard,
        name: 'Edith Smith (Purrington)',
        compactName: 'Edith Smith (Purrington)',
        chartName: 'Edith Smith',
        spouseSurnameOwner: { id: 'authored-husband', projectId: 'p1', names: { last: 'Smith' } }
    };
    assert.equal(treePersonDisplayNames(authoredSpouseCard).displayName, 'Edith'.replace('Edith', 'Эдит') + ' Smith (Пуррингтон)');
    assert.equal(treePersonDisplayNames(authoredSpouseCard).chartName, 'Эдит Smith');
    // Authored wife with a seeded husband: her own names stay authored, the derived surname follows his record.
    const authoredWifeCard = {
        id: 'authored-wife', projectId: 'p1', gender: 'female',
        names: { first: 'Mary', last: '', maiden: 'Jones' },
        first: 'Mary',
        name: 'Mary Whiskerfield (Jones)',
        compactName: 'Mary Whiskerfield (Jones)',
        chartName: 'Mary Whiskerfield',
        chartMaiden: 'Jones',
        spouseSurnameOwner: sampleHusband
    };
    assert.equal(treePersonDisplayNames(authoredWifeCard).displayName, 'Mary Вискерфильд (Jones)');
    assert.equal(treePersonDisplayNames(authoredWifeCard).chartName, 'Mary Вискерфильд');
    // Editing one segment of a sample person keeps the others translated (#937).
    const editedFirst = { ...sampleProjected, names: { ...sample.names, first: 'Оливер 1' } };
    const editedNames = treePersonDisplayNames({ ...editedFirst, ...treePersonCardNames(editedFirst), first: 'Оливер 1' });
    assert.equal(editedNames.displayName, 'Оливер 1 Вискерфильд (Пуррингтон)');
    assert.equal(editedNames.chartName, 'Оливер 1 Вискерфильд');
    state.language = 'en';
    assert.equal(treePersonDisplayNames(authoredWifeCard).displayName, 'Mary Whiskerfield (Jones)');
    state.language = 'ru';
    state.language = 'en';
    assert.equal(treePersonDisplayNames({ id: 'custom', name: 'Only Name' }).chartName, 'Only Name');
    // A person with no recorded name shows Unknown in the interface language, by gender.
    const nameless = { id: 'nameless', name: 'Unknown', gender: 'female', names: {} };
    assert.equal(treePersonDisplayNames(nameless).displayName, 'Unknown');
    state.language = 'ru';
    assert.equal(treePersonDisplayNames(nameless).displayName, 'Неизвестная');
    assert.equal(treePersonDisplayNames({ ...nameless, gender: '' }).displayName, 'Неизвестно');
    // A wife with no names at all does not take her husband's surname.
    assert.equal(treePersonDisplayNames({ ...nameless, spouseSurnameOwner: { id: 'h', names: { last: 'Ус' } } })
        .displayName, 'Неизвестная');
    state.language = 'en';
    // Multiword First field keeps all words at full/short/compact, and shortens extra words at identity.
    const longFirst = { id: 'custom-long-first', gender: 'female', names: {
        first: 'Екатерина Анатольевна', middle: '', last: 'Примерова', maiden: 'Образцова' } };
    const longFirstNames = treePersonDisplayNames({ ...longFirst, ...treePersonCardNames(longFirst) });
    assert.equal(longFirstNames.chartName, 'Екатерина Анатольевна Примерова');
    assert.equal(longFirstNames.chartMaiden, 'Образцова');
    assert.equal(longFirstNames.compactName, 'Екатерина Анатольевна Примерова (Образцова)');
    assert.equal(longFirstNames.identityName, 'Екатерина А. Примерова');
    assert.equal(longFirstNames.identitySurname, 'Примерова');
    assert.equal(sceneShortenGivenAndMiddle('Mary Anne', 'Elizabeth'), 'Mary A. E.');
    assert.equal(sceneShortenGivenAndMiddle('Jean-Luc', 'Pierre'), 'Jean-Luc P.');
    assert.equal(sceneShortenGivenAndMiddle('Григорий (Гордей)', 'Петрович'), 'Григорий П.');
    assert.equal(sceneShortenGivenAndMiddle('Григорий (Гордей) Петрович', ''), 'Григорий П.');
    assert.equal(sceneShortenGivenAndMiddle('Григорий', '"Петрович"'), 'Григорий П.');
    // Simulate the CSS word layout in unscaled coordinates. A complete
    // surname on a visible row wins; only a hidden surname can be fitted.
    const fitStyle = { lineHeight: '44.2px', maxHeight: '88.4px', columnGap: '8.5px', fontSize: '34px' };
    const fitWord = (textContent, offsetTop, offsetLeft, offsetWidth, surname = false) =>
        ({ textContent, offsetTop, offsetLeft, offsetWidth, firstChild: {},
            classList: { contains: value => surname && value === 'tree-name-surname' } });
    const firstWord = fitWord('Анна', 0, 124, 90);
    const secondWord = fitWord('Мария', 44, 124, 140);
    const lastWord = fitWord('Примерова', 88, 124, 200, true);
    const nameBox = { children: [firstWord, secondWord, lastWord], offsetLeft: 124,
        ownerDocument: { createRange: () => ({ setStart() {}, setEnd() {},
            getBoundingClientRect: () => ({ width: 7 }) }) },
        getBoundingClientRect: () => ({ width: 91 }) };
    const partialSurname = treeIdentitySurnameFit(nameBox, 260, fitStyle);
    assert.equal(partialSurname.word, lastWord);
    assert.equal(partialSurname.width, 110.5);
    lastWord.offsetTop = 44;
    assert.equal(treeIdentitySurnameFit(nameBox, 260, fitStyle), null);
    lastWord.offsetTop = 88;
    secondWord.offsetWidth = 230;
    assert.equal(treeIdentitySurnameFit(nameBox, 260, fitStyle), null);
    secondWord.offsetWidth = 140;
    secondWord.offsetTop = 88;
    assert.equal(treeIdentitySurnameFit(nameBox, 260, fitStyle), null);
    // Hover may shorten a surname but cannot skip an omitted given word.
    const hoverStyle = { ...fitStyle, maxHeight: '44.2px' };
    nameBox.children = [firstWord, lastWord];
    firstWord.offsetWidth = 120;
    lastWord.offsetTop = 44;
    assert.equal(treeIdentitySurnameFit(nameBox, 260, hoverStyle).width, 130.5);
    assert.equal(treeIdentitySurnameFit(nameBox, 140, hoverStyle), null);
    assert.equal(treeIdentitySurnameFit(nameBox, 0, fitStyle), null);
    assert.equal(longFirstNames.givenName, 'Екатерина Анатольевна');
    assert.equal(longFirstNames.initials.pair, 'ЕП');
    assert.ok(styles.includes('grid-template-columns: var(--tree-avatar-size, 96px) minmax(0, 1fr)'));
    assert.ok(styles.includes('--person-avatar-height: var(--person-avatar-width)'));
    assert.ok(styles.includes('font-size: 18px;'));
    assert.ok(styles.includes('font-size: 16px;'));
    const rule = selector => styles.slice(styles.indexOf(selector + ' {'), styles.indexOf('}', styles.indexOf(selector + ' {')));
    assert.ok(rule('.tree-name').includes('font-weight: 600;'));
    assert.ok(rule('.tree-name').includes('--tree-name-lines: 2;'));
    const words = rule('.tree-name-words');
    assert.ok(words.includes('line-height: 1.3;'));
    assert.ok(words.includes('max-height: calc(var(--tree-name-lines, 1) * 1.3em);'));
    assert.ok(words.includes('flex-wrap: wrap;'));
    assert.ok(words.includes('align-content: flex-start;'));
    assert.ok(words.includes('overflow: hidden;'));
    assert.ok(words.includes('flex-shrink: 0;'));
    assert.ok(!words.includes('text-overflow: ellipsis'));
    const word = rule('.tree-name-word');
    assert.ok(word.includes('flex: 0 0 auto;'));
    assert.ok(word.includes('max-width: 100%;'));
    assert.ok(word.includes('white-space: nowrap;'));
    assert.ok(word.includes('overflow: hidden;'));
    assert.ok(word.includes('text-overflow: ellipsis;'));
    assert.ok(!styles.includes('line-clamp:'));
    const shortName = rule('.tree-stage[data-detail-level="short"] .tree-name-compact');
    assert.ok(shortName.includes('--tree-name-lines: 3;'));
    assert.ok(rule('.tree-maiden').includes('font-weight: 500;'));
    assert.ok(rule('.tree-maiden').includes('display: inline-flex;'));
    assert.ok(rule('.tree-name-full:has(.tree-maiden)').includes('--tree-name-lines: 3;'));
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
    assert.ok(rule('.has-color-fill .tree-person-card.selected').includes('--tree-avatar-placeholder-fill: #80c5a0;'));
    assert.ok(rule(':root[data-theme="dark"] .has-color-fill .tree-person-card.selected').includes('--tree-avatar-placeholder-fill: var(--gg-selected-border);'));
    assert.ok(styles.includes('.tree-stage[data-hide-focus-badge="true"] .tree-focus-badge,'));
    assert.ok(rule('.tree-stage[data-hide-focus-badge="true"] .tree-person-card:not(.has-tree-occurrences) .tree-card-badges').includes('display: none;'));
    assert.ok(rule('.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.is-focus-person .tree-card-content').includes('--tree-badge-reserve: calc(var(--tree-focus-size) + 8px);'));
    assert.ok(rule('.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.has-tree-occurrences.is-focus-person .tree-card-content').includes('var(--tree-focus-size)'));
    // Thumbnail occurrences use the same centered identity row as ordinary
    // cards, with horizontal clearance supplied by the common badge rule.
    assert.ok(!styles.includes('.tree-stage[data-detail-level="thumbnail"] .tree-person-card.has-tree-occurrences .tree-card-content'));
    assert.ok(rule('.tree-card-content').includes('justify-content: safe center;'));
    assert.ok(rule('.tree-person-card.has-tree-occurrences .tree-card-content').includes('--tree-badge-reserve: calc(var(--tree-occurrence-width) + 8px);'));
    const thumbnailName = rule('.tree-stage[data-detail-level="thumbnail"] .tree-given-name');
    assert.ok(thumbnailName.includes('display: flex;'));
    assert.ok(!thumbnailName.includes('--tree-name-lines:'));
    assert.ok(rule('.tree-stage[data-detail-level="label"]:not([data-label-initials="true"]) .tree-given-name').includes('justify-content: center;'));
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
    assert.ok(!styles.includes('.tree-stage:is([data-detail-level="full"], [data-detail-level="short"]) .tree-person-card'));
    assert.ok(rule('.tree-stage[data-detail-level="short"] .tree-name').includes('font-size: 21px;'));
    assert.ok(rule('.tree-stage[data-detail-level="short"] .tree-dates').includes('font-size: 19px;'));
    assert.ok(rule('.tree-dates-full').includes('gap: 0 5px;'));
    // Centered Short detail fits three 21px name lines plus one 19px compact date line inside the card height.
    assert.ok(3 * 21 * 1.3 + 6 + 19 * 1.3 <= TREE_CARD_H - 4 - 2 * TREE_GEOMETRY.cardPadding);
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
    assert.ok(renderer.includes("scenePersonCardUsesInitials(detail, TREE_CARD_W * k)"));
    assert.ok(rule('.tree-stage[data-hide-card-actions="true"] .tree-person-card :is(.card-actions, .person-photo-edit-button)').includes('display: none;'));
    assert.ok(rule('.tree-card-avatar-stack > .tree-avatar:hover > .person-photo-edit-button,\\n.tree-card-avatar-stack > .tree-avatar:focus-within > .person-photo-edit-button').includes('opacity: 1;'));
    const sampleTreeCard = renderTreePersonCard({
        id: 'occ-1', canonicalPersonId: 'p1', name: 'Silver Whiskerfield',
        layoutX: 0, layoutY: 0, occurrenceCount: 1, primary: true,
        birthFact: null, deathFact: null, status: 'Living'
    });
    assert.ok(sampleTreeCard.includes('<div class="person-avatar tree-avatar">'), 'tree avatar container is not aria-hidden so photo button remains accessible');
    assert.ok(sampleTreeCard.includes('class="person-photo-edit-button"') && sampleTreeCard.includes('data-person-photo-edit="p1"'),
        'tree person card renders shared change-photo button inside avatar');
    assert.ok(rule('.tree-person-card').includes('--tree-action-reserve: 0px;'));
    const actionLane = rule('.tree-stage:not([data-hide-card-actions="true"]):is([data-detail-level="full"], [data-detail-level="short"], [data-detail-level="compact"], [data-detail-level="identity"]) .tree-person-card');
    assert.ok(actionLane.includes('--tree-action-reserve: calc(var(--tree-actions-visible) * (2 * var(--tree-action-size) + 4px + 8px));'));
    const content = rule('.tree-card-content');
    assert.ok(content.includes('--tree-badge-reserve: 0px;'));
    assert.ok(content.includes('padding-inline-end: var(--tree-badge-reserve);'));
    assert.ok(!content.includes('--tree-action-reserve'));
    const lineClearance = '.tree-stage:is([data-detail-level="full"], [data-detail-level="short"], [data-detail-level="compact"]) .tree-dates,'
        + '\\n.tree-stage[data-detail-level="full"] .tree-card-content:has(.tree-dates-full:empty) .tree-name-full,'
        + '\\n.tree-stage:is([data-detail-level="short"], [data-detail-level="compact"]) .tree-card-content:has(.tree-dates-compact:empty) .tree-name-compact,'
        + '\\n.tree-stage[data-detail-level="identity"] .tree-name-identity:not(:has(.tree-name-surname))';
    assert.ok(rule(lineClearance).includes('margin-inline-end: max(0px, calc(var(--tree-action-reserve) - var(--tree-badge-reserve)));'));
    assert.ok(rule('.tree-stage[data-detail-level="identity"] .tree-name-identity > .tree-name-surname').includes('max-width: calc(100% - max(0px, var(--tree-action-reserve) - var(--tree-badge-reserve)));'));
    assert.ok(rule('.tree-stage:is([data-detail-level="short"], [data-detail-level="compact"]) .tree-dates-compact:not(:empty)').includes('display: grid;'));
    assert.ok(rule('.tree-dates:empty').includes('display: none;'));
    assert.ok(rule('.tree-stage:not([data-hide-focus-badge="true"]) .tree-person-card.has-tree-occurrences.is-focus-person .tree-card-content')
        .includes('--tree-badge-reserve: calc(var(--tree-focus-size) + var(--tree-occurrence-width) + var(--tree-badge-gap) + 8px);'));
    const compactCard = rule('.tree-stage[data-detail-level="compact"] .tree-person-card');
    const identityCard = rule('.tree-stage[data-detail-level="identity"] .tree-person-card');
    assert.ok(compactCard.includes('--tree-action-size: 56px;'));
    assert.ok(compactCard.includes('--tree-action-icon-size: 32px;'));
    assert.ok(identityCard.includes('--tree-action-size: 64px;'));
    assert.ok(identityCard.includes('--tree-action-icon-size: 36px;'));
    assert.ok(rule('.tree-person-card .card-action svg').includes('width: var(--tree-action-icon-size);'));
    assert.ok(!styles.includes('--tree-name-lines: calc(2 - var(--tree-actions-visible));'));
    assert.ok(rule('.tree-name').includes('--tree-name-lines: 2;'));
    assert.ok(!styles.includes('.tree-stage:not([data-hide-card-actions="true"])[data-detail-level="compact"] .tree-name-compact'));
    assert.ok(rule('.tree-stage[data-detail-level="compact"] .tree-name').includes('font-size: 25px;'));
    assert.ok(rule('.tree-stage[data-detail-level="identity"] .tree-name').includes('font-size: 34px;'));
    assert.ok(rule('.tree-stage[data-detail-level="compact"] .tree-card-content:has(.tree-dates-compact:not(:empty))')
        .includes('padding-block-end: 4px;'));
    assert.ok(!actionLane.includes('grid-template-rows:') && !actionLane.includes('align-self:'));
    // Both Compact name lines fit above the bottom-right action band,
    // including the three-unit keyboard-focus outline. Dates and lone
    // Compact/Identity names still use the conditional horizontal lane.
    const identityWidth = TREE_CARD_W - 4 - 2 * TREE_GEOMETRY.cardPadding - TREE_GEOMETRY.avatarSize - TREE_GEOMETRY.cardContentGap;
    assert.equal(identityWidth, 260);
    const compactNameHeight = 25 * 1.3, dateHeight = 23 * 1.3, dateGap = 6;
    const availableHeight = TREE_CARD_H - 2 * TREE_GEOMETRY.cardPadding - 4;
    for (const nameLines of [1, 2])
    {
        const nameHeight = nameLines * compactNameHeight;
        const textHeight = nameHeight + dateGap + dateHeight;
        const compactNameTop = (TREE_CARD_H - textHeight - 4) / 2;
        const compactNameBottom = compactNameTop + nameHeight;
        const compactDateBottom = compactNameBottom + dateGap + dateHeight;
        assert.ok(textHeight + 4 <= availableHeight);
        assert.ok(compactNameBottom <= TREE_CARD_H - 8 - 56 - 3);
        assert.ok(compactDateBottom > TREE_CARD_H - 8 - 56);
        assert.ok((TREE_CARD_H + nameHeight) / 2 > TREE_CARD_H - 8 - 56);
    }
    assert.ok(2 * 34 * 1.3 <= availableHeight);
    assert.ok((TREE_CARD_H + 34 * 1.3) / 2 > TREE_CARD_H - 8 - 80);
    for (const [scale, size, focus, occurrence] of [[.4375, 56, 34, 36], [.30, 80, 42, 44]])
    {
        const actionReserve = 2 * size + 4 + 8;
        assert.ok(size * scale >= 24);
        assert.ok((identityWidth - actionReserve) * scale >= 26);
        for (const digits of [1, 2, 3])
        {
            const count = Math.max(occurrence, occurrence * .44 * (digits + 1) * .66 + occurrence * .3);
            for (const badge of [0, focus + 8, count + 8, focus + count + 4 + 8])
            {
                for (const visible of [0, 1])
                {
                    const action = visible * actionReserve;
                    const clearNameWidth = identityWidth - badge;
                    const intersectingWidth = clearNameWidth - Math.max(0, action - badge);
                    assert.ok(Math.abs(intersectingWidth - (identityWidth - Math.max(badge, action))) < 1e-9);
                    assert.ok(intersectingWidth > 0);
                    if (!visible) assert.equal(intersectingWidth, clearNameWidth);
                    // The Compact name with dates keeps its badge-only width
                    // even when hover, focus or touch reveals both buttons.
                    if (size === 56 && visible && badge < action)
                        assert.ok(clearNameWidth > intersectingWidth);
                }
            }
        }
        assert.ok(10 + Math.max(focus, occurrence) <= TREE_CARD_H - 8 - size, 'top badges and bottom actions do not intersect');
    }
    assert.ok(rule('.tree-stage[data-detail-level="thumbnail"] .tree-person-card').includes('--tree-avatar-size: 110px;'));
    assert.ok(!styles.includes('[data-detail-level="actions"]'));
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

    // Inspector hero distinguishes canonical focus from selection, and
    // delegates to the same action as the standalone canvas Focus control.
    const heroCounts = { photoCount: 0, fileCount: 0, noteCount: 0 };
    const focusedHero = renderFamilyTreePersonHero({ id: 'other', name: 'Focused person' }, heroCounts);
    const unfocusedHero = renderFamilyTreePersonHero({ id: 'custom', name: 'Selected person' }, heroCounts);
    assert.ok(focusedHero.includes('class="tree-focus-status" type="button" data-tree-hero-center="other"'));
    assert.ok(focusedHero.includes('aria-label="Focused — center on screen"'));
    assert.ok(focusedHero.includes('title="Focused — center on screen"'));
    assert.ok(focusedHero.includes('<span>Focused</span>'));
    assert.ok(!focusedHero.includes('data-tree-hero-focus='));
    assert.ok(!focusedHero.includes('role="img"'));
    assert.ok(unfocusedHero.includes('class="tree-focus-button" type="button" data-tree-hero-focus="custom"'));
    assert.ok(unfocusedHero.includes('aria-label="Focus on this person"'));
    assert.ok(unfocusedHero.includes('title="Focus on this person"'));
    assert.ok(!unfocusedHero.includes('class="tree-focus-status"'));
    assert.ok(!unfocusedHero.includes('data-tree-hero-center='));
    assert.ok(focusedHero.includes(icon.focus) && unfocusedHero.includes(icon.focus));
    assert.ok(focusedHero.includes('aria-hidden="true"') && unfocusedHero.includes('aria-hidden="true"'));
    assert.ok(sidebar.includes('bindTreePersonHeroFocus(root, context);'));
    const peopleFocusedHero = renderFamilyTreePersonHero({ id: 'other', name: 'Focused person' }, heroCounts, 'people');
    const peopleUnfocusedHero = renderFamilyTreePersonHero({ id: 'custom', name: 'Selected person' }, heroCounts, 'people');
    assert.ok(peopleFocusedHero.includes('data-tree-hero-center="other"'));
    assert.ok(peopleUnfocusedHero.includes('data-tree-hero-focus="custom"'));
    for (const markup of [peopleFocusedHero, peopleUnfocusedHero])
    {
        assert.ok(markup.includes('aria-label="Show in Family Tree"'));
        assert.ok(markup.includes('title="Show in Family Tree"'));
        assert.ok(markup.includes('type="button"'));
    }
    assert.ok(focusLocalization.includes('"Show in Family Tree"'));
    let focusClick, centerClick;
    // Both inspector controls focus at 100%: a new focus person, or the
    // current one centered.
    const bindHero = new Function('focusTreePersonAtFullScale', 'showPersonInFamilyTree',
        bindTreePersonHeroFocus.toString() + '; return bindTreePersonHeroFocus;')(
            id => focusCalls.push(id), id => navigationCalls.push(id));
    bindHero({ querySelector: selector => {
        assert.ok(['[data-tree-hero-focus]', '[data-tree-hero-center]'].includes(selector));
        return { addEventListener(type, handler) {
            assert.equal(type, 'click');
            if (selector === '[data-tree-hero-focus]') focusClick = handler;
            else centerClick = handler;
        } };
    } });
    focusClick({ currentTarget: { dataset: { treeHeroFocus: 'custom' } } });
    focusClick({ currentTarget: { dataset: {} } });
    centerClick({ currentTarget: { dataset: { treeHeroCenter: 'other' } } });
    centerClick({ currentTarget: { dataset: {} } });
    bindHero({ querySelector: () => null });
    assert.deepEqual([...focusCalls], ['custom', 'other']);
    assert.equal(navigationCalls.length, 0);
    // Both People controls navigate, including after inspector replacement.
    for (const [selector, key, id] of [
        ['[data-tree-hero-focus]', 'treeHeroFocus', 'custom'],
        ['[data-tree-hero-center]', 'treeHeroCenter', 'other'],
        ['[data-tree-hero-focus]', 'treeHeroFocus', 'next']
    ])
    {
        const handlers = [];
        bindHero({ querySelector: value => value === selector ? {
            addEventListener(type, handler) {
                assert.equal(type, 'click');
                handlers.push(handler);
            }
        } : null }, 'people');
        assert.equal(handlers.length, 1);
        handlers[0]({ currentTarget: { dataset: { [key]: id } } });
        handlers[0]({ currentTarget: { dataset: {} } });
    }
    assert.deepEqual([...navigationCalls], ['custom', 'other', 'next']);
    assert.equal(focusCalls.length, 2);

    // Check the actual shared navigation owner, including project isolation.
    const treeView = { focusPersonId: 'other' };
    const navState = { activeModule: 'People', treeInspectorCollapsed: true };
    const records = new Map([
        ['custom', { id: 'custom', projectId: 'p1' }],
        ['other', { id: 'other', projectId: 'p1' }],
        ['foreign', { id: 'foreign', projectId: 'p2' }],
        ['deleted', { id: 'deleted', projectId: 'p1', deleted: true }]
    ]);
    const navEffects = [];
    const navigate = new Function('getPerson', 'currentProjectId', 'showToast',
        'appNavigationMarkIntent', 'treeProjectViewState', 'state', 'rememberTreeSelectedPerson', 'render',
        sidebar.slice(sidebar.indexOf('function showPersonInFamilyTree('), sidebar.indexOf('function resetPersonSidebarSections('))
            + '; return showPersonInFamilyTree;')(
        id => records.get(id), () => 'p1', () => navEffects.push('rejected'),
        () => navEffects.push('intent'), () => treeView, navState,
        id => navEffects.push(id), () => navEffects.push('render'));
    for (const id of ['custom', 'other', 'other'])
    {
        navState.activeModule = 'People';
        navState.treeInspectorCollapsed = true;
        navigate(id);
        assert.equal(navState.activeModule, 'Family Tree');
        assert.equal(treeView.focusPersonId, id);
        assert.equal(navState.selectedPersonId, id);
        assert.equal(navState.treeCenterTargetId, id);
        assert.equal(navState.treeInspectorCollapsed, false);
    }
    assert.deepEqual(navEffects, ['intent', 'custom', 'render', 'intent', 'other', 'render', 'intent', 'other', 'render']);
    const beforeInvalid = JSON.stringify(navState);
    for (const id of ['foreign', 'deleted', 'missing']) navigate(id);
    assert.equal(JSON.stringify(navState), beforeInvalid);
    assert.equal(treeView.focusPersonId, 'other');
    assert.deepEqual(navEffects.slice(-3), ['rejected', 'rejected', 'rejected']);
    // Exercise the existing viewport helper with a primary occurrence:
    // recenter at the same scale without changing the focus or solving.
    const viewportCalls = [];
    const viewport = { scene: { primaryByPerson: new Map([['other', { bounds: {
        left: 100, right: 500, top: 200, bottom: 360
    } }]]) }, transform: { k: .5 }, canvas: { clientWidth: 800, clientHeight: 600 } };
    const center = new Function('treeRenderRuntime', 'setTreeViewport', 'flushTreeViewport',
        centerTreeOnOccurrence.toString() + ';' + centerTreeOnPerson.toString() + '; return centerTreeOnPerson;')(
            viewport, (runtime, x, y, k) => viewportCalls.push([runtime, x, y, k]),
            runtime => viewportCalls.push(runtime));
    center('other');
    assert.equal(viewportCalls.length, 2);
    assert.equal(viewportCalls[0][0], viewport);
    assert.equal(viewportCalls[0][1], 250);
    assert.equal(viewportCalls[0][2], 160);
    assert.equal(viewportCalls[0][3], .5);
    assert.equal(viewportCalls[1], viewport);
    center('missing');
    assert.equal(viewportCalls.length, 2);
    assert.ok(panelStyles.includes('.tree-focus-status:hover,'));
    assert.ok(panelStyles.includes('.tree-focus-status:focus-visible,'));
    assert.ok(panelStyles.includes('.tree-focus-status:active,'));
    assert.ok(panelStyles.includes('.tree-focus-button:hover {'));
    assert.ok(panelStyles.includes('.tree-focus-button:focus-visible {'));
    assert.ok(panelStyles.includes('.tree-focus-button:active {'));
    assert.ok(panelStyles.includes('outline: var(--control-focus-width) solid var(--control-focus-color);'));
    assert.ok(panelStyles.includes('--tree-hero-focus-size: 30px;'));
    assert.ok(panelStyles.includes('--tree-hero-focus-size: 44px;'));
    assert.ok(panelStyles.includes('@media (any-pointer: coarse)'));
    assert.ok(focusLocalization.includes('"focused": "Focused"'));
    assert.ok(focusLocalization.includes('"focused": "В фокусе"'));
    assert.ok(focusLocalization.includes('"focusPerson": "Focus on this person"'));
    assert.ok(focusLocalization.includes('"focusedCenter": "Focused — center on screen"'));
`, context);
console.log('Chart card geometry, projected semantic tiers, identity, dates, square portrait demand and action visibility contract passed.');
