'use strict';

const relationshipFiles = require('../people/relationship-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadI18nResources } = require('../shared/i18n-test-context.cjs');

function readSrc(relPath)
{
    return fs.readFileSync(path.join(__dirname, '../../src', relPath), 'utf8');
}

function makeFakeElement(tag = 'div')
{
    const listeners = new Map();
    return {
        tagName: tag.toUpperCase(),
        innerHTML: '',
        textContent: '',
        value: '',
        dataset: {},
        style: {},
        classList: {
            add() {},
            remove() {},
            contains() { return false; }
        },
        addEventListener(type, fn)
        {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        focus() {},
        setAttribute() {},
        getAttribute() { return null; }
    };
}

function createActivityTestContext(language = 'en')
{
    const calls = {
        activated: [],
        navigated: [],
        openedPeople: [],
        openedPhotos: [],
        openedArchiveFiles: [],
        openedArchiveLocations: [],
        openedNotes: [],
        selectedPlaces: [],
        openedBoards: [],
        shownGedcomReports: []
    };

    const seedBoardAssets = [];
    const icon = new Proxy({}, {
        get(_target, prop)
        {
            return `<svg data-icon="${String(prop)}"></svg>`;
        }
    });

    const context = vm.createContext({
        console,
        Math,
        Date,
        Map,
        Set,
        JSON,
        Number,
        Intl,
        String,
        Boolean,
        Array,
        Object,
        structuredClone,
        requestAnimationFrame: fn => fn(),
        CSS: { escape: value => String(value).replace(/[^a-zA-Z0-9_-]/g, '\\$&') },
        BREAKPOINTS: { tablet: 900 },
        window: { GENEO_SEED_BOARD_ASSETS: seedBoardAssets, innerWidth: 1280, addEventListener() {} },
        document: {
            documentElement: { lang: language },
            body: { classList: { contains() { return false; } } },
            getElementById() { return makeFakeElement(); },
            querySelector() { return makeFakeElement(); },
            querySelectorAll() { return []; },
            createElement: tag => makeFakeElement(tag)
        },
        sidebar: makeFakeElement('aside'),
        main: makeFakeElement('main'),
        modalBackdrop: makeFakeElement('div'),
        state: {
            language,
            projectOpen: false,
            currentProjectId: 'whiskerfield',
            activeModule: 'Projects',
            openSide: 'overview',
            viewMode: 'grid',
            search: '',
            geneoBoardViewports: {},
            treeProjectViews: {}
        },
        icon,
        t: value => value,
        escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
        formatProjectDate: value => String(value || '').slice(0, 10),
        bindToasts() {},
        resolveProjectContinuation: () => null,
        filteredProjects: () => [],
        currentProjectId: () => context.state.currentProjectId,
        isBuiltInSampleProject: id => id === 'whiskerfield',
        currentProject: () => context.sampleData.projects.find(p => p.id === context.state.currentProjectId) || null,
        validProjectById: id => context.sampleData.projects.find(p => p.id === id) || null,
        getPerson: id => context.sampleData.people.find(person => person.id === id) || null,
        gedcomImportReports: new Map(),
        activateProject(projectId, opts = {})
        {
            const project = context.sampleData.projects.find(p => p.id === projectId);
            if (!project) return false;
            context.state.projectOpen = true;
            context.state.currentProjectId = projectId;
            if (opts.moduleName) context.state.activeModule = opts.moduleName;
            calls.activated.push({ projectId, opts });
            return true;
        },
        navigateToProjectModule(projectId, moduleName)
        {
            context.state.projectOpen = true;
            context.state.currentProjectId = projectId;
            context.state.activeModule = moduleName;
            calls.navigated.push({ projectId, moduleName });
        },
        openPlaceInspectorPerson(id) { calls.openedPeople.push(id); },
        openAlbumsForPhoto(id) { calls.openedPhotos.push(id); },
        openFamilyArchiveItem(id) { calls.openedArchiveFiles.push(id); },
        openArchiveLocation(opts) { calls.openedArchiveLocations.push(opts); },
        openCentralNoteFromContext(id) { calls.openedNotes.push(id); },
        selectPlace(id, opts) { calls.selectedPlaces.push({ id, opts }); },
        openGeneographBoard(id) { calls.openedBoards.push(id); },
        showGedcomImportResult(report) { calls.shownGedcomReports.push(report); },
        personDisplayName: id => typeof id === 'string'
            ? ([context.sampleData.people.find(p => p.id === id)?.names?.first, context.sampleData.people.find(p => p.id === id)?.names?.last].filter(Boolean).join(' ') || 'Unknown person')
            : 'Unknown person',
        // Shared display owners: stored values (provenance-checked sample text is covered by their suites).
        photoDisplayTitle: photo => photo.title || photo.filename || '',
        albumDisplayField: (album, field) => album[field] || '',
        archiveFileDisplayField: (file, field) => file[field] || '',
        archiveFolderDisplayName: folder => folder.name || '',
        archiveSourceDisplayTitle: source => source.title || '',
        noteDisplayTitle: note => note.title || '',
        noteCollectionDisplayName: collection => collection.name || '',
        geneoBoardDisplayField: (board, field) => board[field] || '',
        geneoBoardCollectionDisplayField: (collection, field) => collection[field] || '',
        placeLocalizedDisplayText: place => place.name || '',
        appShellModuleLabel: moduleName => moduleName,
        render() {}
    });

    vm.runInContext(readSrc('shared/person-name-helpers.js'), context, { filename: path.join(__dirname, '../../src/shared/person-name-helpers.js') });

    context.sampleData = {
        projects: [{ id: 'whiskerfield', name: 'Whiskerfield Family Tree' }, { id: 'p2', name: 'Second Research Project' }],
        people: [
            { id: 'wf-silver', projectId: 'whiskerfield', names: { first: 'Silver', last: 'Whiskerfield' } },
            { id: 'wf-luna', projectId: 'whiskerfield', names: { first: 'Luna', last: 'Whiskerfield' } },
            { id: 'wf-barnaby', projectId: 'whiskerfield', names: { first: 'Barnaby', last: 'Whiskerfield' } },
            { id: 'p2-person', projectId: 'p2', names: { first: 'Ada', last: 'Example' } }
        ],
        families: [],
        media: [
            { id: 'wf-photo-silver-portrait', projectId: 'whiskerfield', title: 'Silver portrait' },
            { id: 'wf-photo-family-table', projectId: 'whiskerfield', title: 'Family table' },
            { id: 'wf-photo-luna-portrait', projectId: 'whiskerfield', title: 'Luna portrait' }
        ],
        albums: [
            { id: 'wf-al-family', projectId: 'whiskerfield', name: 'Family album' }
        ],
        archiveFolders: [
            { id: 'pawford', projectId: 'whiskerfield', name: 'Family records' }
        ],
        archiveFiles: [
            { id: 'af1', projectId: 'whiskerfield', name: 'pawford_household_register_2004.png' },
            { id: 'af3', projectId: 'whiskerfield', name: 'pawford_register_index_page_12.png' }
        ],
        sources: [
            { id: 'as1', projectId: 'whiskerfield', title: 'Pawford County Archive — parish and household registers' }
        ],
        sourceLinks: [],
        noteCollections: [
            { id: 'note-col-pawford', projectId: 'whiskerfield', name: 'Pawford research' }
        ],
        notes: [
            { id: 'note-daisy-parentage', projectId: 'whiskerfield', title: 'Daisy’s birth extract: name and place to verify' },
            { id: 'note-pawford-household', projectId: 'whiskerfield', title: 'Pawford register index, 2004' }
        ],
        places: [
            { id: 'wf-place-old-cattery', projectId: 'whiskerfield', name: 'Old Cattery, North Yorkshire, England' },
            { id: 'wf-place-pawford', projectId: 'whiskerfield', name: 'Pawford, North Yorkshire, England' }
        ],
        boards: [
            { id: 'gb1', projectId: 'whiskerfield', title: 'Whiskerfield tree research' },
            { id: 'gb2', projectId: 'whiskerfield', title: 'Migration timeline' }
        ],
        boardCollections: [
            { id: 'bc1', projectId: 'whiskerfield', name: 'Hypotheses' }
        ],
        links: [],
        events: [],
        notifications: [],
        activity: []
    };

    const load = relPath => vm.runInContext(readSrc(relPath), context, { filename: path.join(__dirname, '../../src', relPath) });
    const localizationScripts = [...readSrc('index.html').matchAll(/<script src="(localization\/[^"]+\.js)" defer><\/script>/g)];
    // index.html loads the i18next adapter with the localization scripts; supply its library and catalogs.
    context.i18next = require(path.join(__dirname, '../../node_modules/i18next'));
    context.GENEO_I18N_RESOURCES = loadI18nResources();
    context.globalThis = context;
    for (const [, file] of localizationScripts) load(file);
    return { context, calls, load };
}

function loadActivityViews(context, load)
{
    load('shared/genealogy-dates.js');
    load('modules/projects/projects-view.js');
    load('modules/projects/project-activity-page.js');
    context.persistProjectContinuation = () => {};
    context.renderOpenProject = () => {};
}

// The Activity page of the current project: its list, its details and a click on it.
function showActivityPage(context)
{
    const parts = { '[data-activity-list]': makeFakeElement(), '[data-activity-details]': makeFakeElement() };
    const page = makeFakeElement();
    let click = null;
    page.classList.toggle = (name, isOn) => { page[name] = isOn; };
    page.addEventListener = (type, listener) => { click = listener; };
    page.querySelector = selector => parts[selector] || makeFakeElement();
    context.main.querySelector = () => page;
    context.renderProjectActivityPage();
    return { page, list: parts['[data-activity-list]'], details: parts['[data-activity-details]'],
        click: dataset => click({ target: { closest: () => ({ dataset }) } }) };
}

// 1. Verify index.html script load order includes shared/project-activity.js after core/state-tree-core.js
{
    const indexHtml = readSrc('index.html');
    const scripts = Array.from(indexHtml.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/g), m => m[1]);
    const treeCoreIndex = scripts.indexOf('core/state-tree-core.js');
    const activityIndex = scripts.indexOf('shared/project-activity.js');
    assert.ok(treeCoreIndex >= 0, 'core/state-tree-core.js must exist in index.html');
    assert.ok(activityIndex > treeCoreIndex, 'shared/project-activity.js must load after core/state-tree-core.js');
}

// 2. Verify validation contracts & backup exclusion (#332)
{
    const { context, load } = createActivityTestContext('en');
    const validationSrc = readSrc('core/validation.js');
    assert.ok(validationSrc.includes("'activity'"), 'validation.js must list activity in project collections');
    // Check PROJECT_OWNED_COLLECTIONS and PROJECT_DRAFT_COLLECTIONS explicitly
    load('core/validation.js');
    const owned = vm.runInContext('PROJECT_OWNED_COLLECTIONS', context);
    const draft = vm.runInContext('PROJECT_DRAFT_COLLECTIONS', context);
    assert.ok(owned.includes('activity'), 'PROJECT_OWNED_COLLECTIONS must include activity for project deletion');
    assert.ok(!draft.includes('activity'), 'PROJECT_DRAFT_COLLECTIONS must exclude session-only activity from backups');
}

// 3. Verify authored Whiskerfield seed activity, >10 groups, provenance, and zero fake GEDCOM entry
{
    const { context, calls, load } = createActivityTestContext('en');
    load('shared/project-activity.js');
    const stateCoreSrc = readSrc('core/state-tree-core.js');
    const actStart = stateCoreSrc.indexOf('sampleData.activity = [');
    const actEnd = stateCoreSrc.indexOf('];', actStart);
    assert.ok(actStart >= 0 && actEnd > actStart, 'sampleData.activity must be defined in core/state-tree-core.js');
    vm.runInContext(stateCoreSrc.slice(actStart, actEnd + 2), context);

    assert.equal(context.sampleData.activity.filter(e => e.projectId === 'whiskerfield').length, 13);
    assert.ok(context.sampleData.activity.every(e => e.provenance === 'sample'));
    assert.ok(!context.sampleData.activity.some(e => e.type === 'gedcom-import'));

    let groups = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' });
    assert.ok(groups.length > 10, `Expected >10 seeded groups for Show more coverage, got ${groups.length}`);
    assert.equal(groups.length, 13);

    // Same-day additions of one kind form one expandable row above the seeded history.
    const seeded = context.sampleData.activity.length;
    const entry = (index, category, action, targetId, labelSnapshot, day) => ({ id: 'grouped-' + index, seq: 900 + index,
        projectId: 'whiskerfield', category, action, module: category === 'photo' ? 'Albums' : 'People', targetId, targetType: category,
        labelSnapshot, occurredAt: day + 'T12:0' + index + ':00Z', provenance: 'sample' });
    context.sampleData.activity.push(
        entry(1, 'person', 'updated', 'wf-luna', 'Luna Whiskerfield', '2026-12-10'),
        entry(2, 'person', 'updated', 'wf-silver', 'Silver Whiskerfield', '2026-12-10'),
        entry(3, 'photo', 'added', 'wf-photo-luna-portrait', 'Luna', '2026-12-11'),
        entry(4, 'photo', 'added', 'wf-photo-family-table', 'At the Hartleys’ desk', '2026-12-11'),
        entry(5, 'photo', 'added', 'wf-photo-silver-portrait', 'Silver portrait', '2026-12-11'));
    assert.equal(context.sampleData.activity.length, seeded + 5);
    groups = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' });
    assert.equal(groups.length, 15);
    assert.equal(groups[0].category, 'photo');
    assert.equal(groups[0].action, 'added');
    assert.equal(groups[0].count, 3);
    assert.equal(groups[1].category, 'person');
    assert.equal(groups[1].action, 'updated');
    assert.equal(groups[1].count, 2);
    assert.equal(groups[1].items[0].label, 'Silver Whiskerfield');
    assert.equal(groups[1].items[1].label, 'Luna Whiskerfield');

    const photoCopy = context.formatActivityGroupCopy(groups[0]);
    assert.equal(photoCopy.isExpandable, true);
    assert.equal(photoCopy.title, 'Added 3 photos');
    assert.ok(!/sample/i.test(photoCopy.title) && !/sample/i.test(photoCopy.detail));

    loadActivityViews(context, load);
    // Every row of the project under its day; the day stands once.
    const { page, list, details, click } = showActivityPage(context);
    const rowIds = [...list.innerHTML.matchAll(/data-activity-row="([^"]+)"/g)].map(match => match[1]);
    assert.equal(rowIds.length, groups.length);
    const days = [...list.innerHTML.matchAll(/class="activity-day">([^<]+)</g)].map(match => match[1]);
    assert.equal(new Set(days).size, days.length);
    // The newest row has its details beside the list; they cover it only after a click.
    assert.ok(details.innerHTML.includes(photoCopy.title));
    assert.equal((details.innerHTML.match(/data-activity-open=/g) || []).length, groups[0].items.length);
    assert.equal(page['is-details-open'], false);
    click({ activityRow: rowIds.at(-1) });
    assert.equal(page['is-details-open'], true);
    assert.match(details.innerHTML, /Barnaby Whiskerfield/);
    click({ activityOpen: '0' });
    assert.deepEqual([...calls.openedPeople], ['wf-barnaby']);
    click({ activityBack: '' });
    assert.equal(page['is-details-open'], false);
}

// 4. Closed catalog rejection, unknown project guard, local midnight boundary, deduplication & board coalescing
{
    const { context, load } = createActivityTestContext('en');
    load('shared/project-activity.js');

    assert.equal(context.recordProjectActivity({ projectId: 'whiskerfield', category: 'theme', action: 'changed' }), null);
    assert.equal(context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'favorite' }), null);
    assert.equal(context.recordProjectActivity({ projectId: 'missing', category: 'person', action: 'added', targetId: 'wf-silver' }), null);
    assert.equal(context.sampleData.activity.length, 0);

    const lateNight = new Date(2026, 4, 24, 23, 55, 0).toISOString();
    const afterMidnight = new Date(2026, 4, 25, 0, 5, 0).toISOString();
    const sameLateNight = new Date(2026, 4, 24, 23, 58, 0).toISOString();

    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver', occurredAt: lateNight });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver', occurredAt: sameLateNight });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'added', targetId: 'wf-silver', occurredAt: sameLateNight });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver', occurredAt: afterMidnight });

    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'board', action: 'updated', targetId: 'gb1', boardId: 'gb1', occurredAt: lateNight });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'board', action: 'updated', targetId: 'gb1', boardId: 'gb1', occurredAt: sameLateNight });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'board', action: 'updated', targetId: 'gb2', boardId: 'gb2', occurredAt: sameLateNight });

    const groups = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' });
    // Expected groups:
    // 1. May 25 person updated (silver)
    // 2. May 24 board updated gb2
    // 3. May 24 board updated gb1
    // 4. May 24 person added (silver)
    // 5. May 24 person updated (silver, deduplicated from 2 calls)
    assert.equal(groups.length, 5);
    assert.equal(groups[0].action, 'updated');
    assert.equal(groups[0].count, 1);
    const may24PersonUpdated = groups.find(g => g.dayKey === context.projectActivityLocalDayKey(lateNight) && g.category === 'person' && g.action === 'updated');
    assert.equal(may24PersonUpdated.count, 1, 'Same target updated multiple times same day must deduplicate');
    assert.ok(groups.some(g => g.category === 'person' && g.action === 'added'), 'added and updated must stay distinct groups');
}

// 5. Suppression, special rows, navigation targets, deleted record snapshots, and project deletion
{
    const { context, calls, load } = createActivityTestContext('en');
    load('shared/project-activity.js');

    const suppressed = context.withActivitySuppression(() =>
    {
        context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver' });
        context.recordProjectActivity({ projectId: 'whiskerfield', category: 'board', action: 'updated', targetId: 'gb1', boardId: 'gb1' });
        return 'ok';
    });
    assert.equal(suppressed, 'ok');
    assert.equal(context.sampleData.activity.length, 0);

    // Special rows + routing
    const syncBoardToTree = context.recordProjectActivity({
        projectId: 'whiskerfield', special: true, type: 'tree-geneograph-sync', module: 'Geneograph',
        targetId: 'gb1', targetType: 'board', boardId: 'gb1', label: 'Whiskerfield tree research',
        meta: { direction: 'board-to-tree' }
    });
    const syncTreeToBoard = context.recordProjectActivity({
        projectId: 'whiskerfield', special: true, type: 'tree-geneograph-sync', module: 'Geneograph',
        targetId: 'gb1', targetType: 'board', boardId: 'gb1', label: 'Whiskerfield tree research',
        meta: { direction: 'tree-to-board' }
    });
    const ggboardImp = context.recordProjectActivity({
        projectId: 'whiskerfield', special: true, type: 'ggboard-import', module: 'Geneograph',
        targetId: 'gb2', targetType: 'board', boardId: 'gb2', label: 'Migration timeline'
    });
    const gedcomImp = context.recordProjectActivity({
        projectId: 'whiskerfield', special: true, type: 'gedcom-import', module: 'Family Tree',
        targetId: 'whiskerfield', targetType: 'project', label: 'Whiskerfield Family Tree',
        meta: { peopleCount: 12 }
    });

    const p1Groups = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' });
    const gSyncB2T = p1Groups.find(g => g.specialType === 'tree-geneograph-sync' && g.meta?.direction === 'board-to-tree');
    const gSyncT2B = p1Groups.find(g => g.specialType === 'tree-geneograph-sync' && g.meta?.direction === 'tree-to-board');
    const gGgboard = p1Groups.find(g => g.specialType === 'ggboard-import');
    const gGedcom = p1Groups.find(g => g.specialType === 'gedcom-import');

    assert.ok(gSyncB2T && gSyncT2B && gGgboard && gGedcom);
    assert.equal(context.formatActivityGroupCopy(gGedcom).isClickable, false, 'gedcom-import without report is unavailable');
    context.gedcomImportReports.set('whiskerfield', { projectId: 'whiskerfield', counts: { people: 12 } });
    const gGedcomLive = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' }).find(g => g.specialType === 'gedcom-import');
    assert.equal(context.formatActivityGroupCopy(gGedcomLive).isClickable, true);

    assert.equal(context.executeProjectActivityAction(gGedcomLive), true);
    assert.equal(calls.shownGedcomReports.length, 1);
    assert.equal(context.executeProjectActivityAction(gSyncB2T), true);
    assert.equal(calls.activated.at(-1).opts.moduleName, 'Family Tree');
    assert.equal(context.executeProjectActivityAction(gSyncT2B), true);
    assert.deepEqual(calls.openedBoards, ['gb1']);
    assert.equal(context.executeProjectActivityAction(gGgboard), true);
    assert.deepEqual(calls.openedBoards, ['gb1', 'gb2']);

    // Deleted target snapshot preservation & non-clickable behavior
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'added', targetId: 'wf-barnaby', label: 'Barnaby Whiskerfield' });
    context.sampleData.people = context.sampleData.people.filter(p => p.id !== 'wf-barnaby');
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'deleted', targetId: 'wf-barnaby', label: 'Barnaby Whiskerfield' });

    const afterDeleteGroups = context.groupProjectActivity(context.sampleData.activity, { projectId: 'whiskerfield' });
    const earlierBarnabyGroup = afterDeleteGroups.find(g => g.category === 'person' && g.action === 'added');
    const deletedBarnabyGroup = afterDeleteGroups.find(g => g.category === 'person' && g.action === 'deleted');
    const earlierCopy = context.formatActivityGroupCopy(earlierBarnabyGroup);
    const deletedCopy = context.formatActivityGroupCopy(deletedBarnabyGroup);
    assert.equal(earlierCopy.isClickable, false);
    assert.match(earlierCopy.detail, /Barnaby Whiskerfield.*Deleted/);
    assert.equal(deletedCopy.isClickable, false);
    assert.match(deletedCopy.detail, /Barnaby Whiskerfield.*Deleted/);
    assert.equal(context.executeProjectActivityAction(earlierBarnabyGroup), false);
    assert.equal(context.executeProjectActivityAction(deletedBarnabyGroup), false);

    // 1-item clickable live navigation & child index click
    context.recordProjectActivity({ projectId: 'p2', category: 'person', action: 'added', targetId: 'p2-person', label: 'Ada Example' });
    const p2Group = context.groupProjectActivity(context.sampleData.activity, { projectId: 'p2' })[0];
    assert.equal(context.formatActivityGroupCopy(p2Group).isExpandable, false);
    assert.equal(context.executeProjectActivityAction(p2Group), true);
    assert.equal(calls.openedPeople.at(-1), 'p2-person');
}

// 6. Startup limit (5 cross-project), Overview limit (4), Tab pagination (+10), RU localization & project-switch reset
{
    const { context, load } = createActivityTestContext('ru');
    load('shared/project-activity.js');
    loadActivityViews(context, load);

    for (let i = 1; i <= 14; i++)
    {
        context.recordProjectActivity({
            projectId: i % 2 === 0 ? 'p2' : 'whiskerfield',
            category: 'person',
            action: 'updated',
            targetId: i % 2 === 0 ? 'p2-person' : 'wf-silver',
            label: i % 2 === 0 ? 'Ada Example' : 'Silver Whiskerfield',
            occurredAt: new Date(2026, 4, i, 12, 0, 0).toISOString()
        });
    }
    // Add 8 more distinct days for p1 so p1 alone has >10 groups (7 + 8 = 15)
    for (let d = 15; d <= 22; d++)
    {
        context.recordProjectActivity({
            projectId: 'whiskerfield',
            category: 'place',
            action: 'added',
            targetId: 'wf-place-pawford',
            label: 'Pawford',
            occurredAt: new Date(2026, 4, d, 12, 0, 0).toISOString()
        });
    }

    const startupHtml = context.renderStartupRecentActivityCard();
    const startupRowCount = (startupHtml.match(/class="recent-activity-row/g) || []).length;
    assert.equal(startupRowCount, 3, 'Startup Recent activity must render at most 3 cross-project groups');

    context.state.currentProjectId = 'whiskerfield';
    const overviewHtml = context.renderRecentActivity();
    assert.equal((overviewHtml.match(/class="recent-activity-row/g) || []).length, 4, 'Overview must render at most 4 groups');
    assert.equal((showActivityPage(context).list.innerHTML.match(/class="activity-row"/g) || []).length, 15);
    // A row of the overview opens the page on its details, and another project starts without them.
    context.openProjectActivity(overviewHtml.match(/data-recent-activity="([^"]+)"/)[1]);
    assert.equal(context.state.openSide, 'activity');
    assert.equal(showActivityPage(context).page['is-details-open'], true);
    context.state.currentProjectId = 'p2';
    assert.equal(showActivityPage(context).page['is-details-open'], false);

    // Check RU plural forms
    assert.equal(context.projectActivityCategoryLabel('person', 1), '1 человек');
    assert.equal(context.projectActivityCategoryLabel('person', 2), '2 человека');
    assert.equal(context.projectActivityCategoryLabel('person', 5), '5 человек');
    assert.equal(context.projectActivityCategoryLabel('photo', 2), '2 фотографии');
}

// Render-time UI translations, all catalog actions, count grammar and authored labels.
{
    const { context, load } = createActivityTestContext('ru');
    load('shared/project-activity.js');
    loadActivityViews(context, load);

    const catalog = vm.runInContext('PROJECT_ACTIVITY_CATALOG', context);
    const isRussian = value => /[А-Яа-яЁё]/.test(value);
    for (const [category, actions] of Object.entries(catalog))
    {
        for (const action of actions)
        {
            assert.ok(isRussian(context.formatActivitySingleTitle(category, action)), category + ':' + action);
            const copy = context.formatActivityGroupCopy({
                category, action, count: 6, items: [{ label: 'One', available: true }, { label: 'Two', available: true }]
            });
            assert.ok(isRussian(copy.title) && !/[a-z]/i.test(copy.title), category + ':' + action + ' grouped');
        }
    }
    assert.equal(context.formatActivitySingleTitle('project', 'renamed'), 'Проект переименован');
    assert.equal(context.formatActivitySingleTitle('project', 'created'), 'Проект создан');
    assert.equal(context.formatActivitySingleTitle('person', 'updated'), 'Данные человека обновлены');
    assert.equal(context.formatActivitySingleTitle('missing', 'missing'), 'Проект обновлён');
    assert.equal(context.formatActivityGroupCopy({ category: 'person', action: 'added', count: 6, items: [] }).title,
        'Добавлено 6 человек');
    for (const [specialType, variants] of [
        ['gedcom-import', [{ peopleCount: 757 }, {}]],
        ['tree-geneograph-sync', [{ direction: 'tree-to-board' }, { direction: 'board-to-tree' }, {}]],
        ['ggboard-import', [{}]]
    ])
        for (const meta of variants)
            for (const available of [true, false])
            {
                const copy = context.formatActivityGroupCopy({ isSpecial: true, category: 'board', specialType, meta, available });
                assert.ok(isRussian(copy.title) && isRussian(copy.detail), specialType);
                if (!available) assert.match(copy.detail, /Недоступно|Удалено/);
                if (meta.peopleCount) assert.match(copy.detail, /Импортировано 757 человек/);
            }
    assert.equal(context.i18nT('projects:activity.labels.untitledItem'), 'Без названия');
    assert.equal(context.i18nT('projects:activity.deleted'), 'Удалено');
    assert.equal(context.projectActivityGeneratedLabel('unknownFather'), 'Неизвестный отец');
    assert.equal(context.projectActivityGeneratedLabel('untitledNote'), 'Заметка без названия');
    assert.match(context.renderRecentActivity(), /В проекте пока нет действий/);
    assert.match(context.renderStartupRecentActivityCard(), /В проекте пока нет действий/);

    const counts = [0, 1, 2, 5, 11, 12, 14, 21, 22, 25];
    const forms = [
        ['person', 'people', ['человек', 'человека', 'человек']],
        ['photo', 'photos', ['фотография', 'фотографии', 'фотографий']],
        ['file', 'files', ['файл', 'файла', 'файлов']],
        ['note', 'notes', ['заметка', 'заметки', 'заметок']],
        ['place', 'places', ['место', 'места', 'мест']],
        ['source', 'sources', ['источник', 'источника', 'источников']]
    ];
    const ruFormIndices = [2, 0, 1, 2, 2, 2, 2, 0, 1, 2];
    for (const [singular, plural, ru] of forms)
        for (const [index, count] of counts.entries())
        {
            context.state.language = 'ru';
            assert.equal(context.renderProjectOverviewCount(count, plural), count + ' ' + ru[ruFormIndices[index]]);
            context.state.language = 'en';
            assert.equal(context.renderProjectOverviewCount(count, plural), count + ' ' + (count === 1 ? singular : plural));
        }
    // Hints card: plural-aware Review, Places and Albums copy in both languages.
    context.state.language = 'ru';
    assert.equal(context.i18nT('projects:insights.review.rulesDisabled', { count: 2 }), '2 правила отключены');
    assert.equal(context.i18nT('projects:insights.photos.unsorted', { count: 5 }), '5 фотографий не добавлены ни в один альбом.');
    assert.equal(context.i18nT('projects:insights.review.clearWithQualifiers', { qualifiers: '1 отклонено' }), 'Включённые проверки пройдены (1 отклонено).');
    context.state.language = 'en';
    assert.equal(context.i18nT('projects:insights.places.needReview', { count: 1 }), '1 place needs review.');

    // Generated unnamed-record labels translate, while identical authored names do not.
    context.state.language = 'ru';
    context.sampleData.notes.push({ id: 'untitled', projectId: 'whiskerfield', title: '' });
    context.sampleData.people.push({ id: 'placeholder', projectId: 'whiskerfield', names: {}, meta: { placeholderRole: 'father' } });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'note', action: 'created', targetId: 'untitled' });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'added', targetId: 'placeholder' });
    assert.ok(context.groupProjectActivity().some(group => group.items[0].label === 'Заметка без названия'));
    assert.ok(context.groupProjectActivity().some(group => group.items[0].label === 'Неизвестный отец'));
    context.state.language = 'en';
    assert.ok(context.groupProjectActivity().some(group => group.items[0].label === 'Untitled note'));
    assert.ok(context.groupProjectActivity().some(group => group.items[0].label === 'Unknown father'));
    // The snapshots of generated fallbacks must localize after removal,
    // without treating identical authored names as generated labels.
    context.sampleData.notes = context.sampleData.notes.filter(note => note.id !== 'untitled');
    context.sampleData.people = context.sampleData.people.filter(person => person.id !== 'placeholder');
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'note', action: 'deleted', targetId: 'untitled',
        label: 'Untitled note', labelKey: 'untitledNote' });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'deleted', targetId: 'placeholder',
        label: 'Unknown father', labelKey: 'unknownFather' });
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'note', action: 'deleted', targetId: 'authored',
        label: 'Untitled note' });
    context.state.language = 'ru';
    const removed = context.groupProjectActivity().flatMap(group => group.items);
    assert.ok(removed.some(item => item.targetId === 'untitled' && item.label === 'Заметка без названия'));
    assert.ok(removed.some(item => item.targetId === 'placeholder' && item.label === 'Неизвестный отец'));
    assert.ok(removed.some(item => item.targetId === 'authored' && item.label === 'Untitled note'));
    context.state.language = 'en';
    assert.ok(context.groupProjectActivity().flatMap(group => group.items)
        .some(item => item.targetId === 'untitled' && item.label === 'Untitled note'));
    context.sampleData.activity.length = 0;

    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver',
        provenance: 'sample', occurredAt: '2026-05-01T12:00:00Z' });
    context.state.language = 'ru';
    assert.equal(context.groupProjectActivity()[0].items[0].label, 'Сильвер Вискерфильд');
    // A live person localized by the shared display owner (seed provenance) is shown
    // localized even when the legacy whole-label dictionary has no entry.
    const ownerDisplay = context.peopleDisplayPersonName;
    context.peopleDisplayPersonName = person => person.id === 'wf-silver' ? 'Сильвер (владелец)' : ownerDisplay(person);
    assert.equal(context.groupProjectActivity()[0].items[0].label, 'Сильвер (владелец)');
    context.peopleDisplayPersonName = ownerDisplay;
    context.sampleData.people[0].names = { first: 'Luna', last: 'Purrington' };
    context.sampleData.projects[0].name = 'Silver Whiskerfield';
    assert.equal(context.groupProjectActivity()[0].items[0].label, 'Luna Purrington');
    assert.match(context.renderStartupRecentActivityCard(), /Silver Whiskerfield/);
    context.sampleData.activity.length = 0;

    context.sampleData.projects[0].name = 'Project created';
    context.sampleData.people[0].names = { first: 'Person updated' };
    context.recordProjectActivity({ projectId: 'whiskerfield', category: 'person', action: 'updated', targetId: 'wf-silver' });
    const snapshot = JSON.stringify(context.sampleData.activity);
    for (const [language, expectedTitle] of [['en', 'Person updated'], ['ru', 'Данные человека обновлены'], ['en', 'Person updated']])
    {
        context.state.language = language;
        const group = context.groupProjectActivity()[0];
        assert.equal(group.items[0].label, 'Person updated');
        assert.equal(context.formatActivityGroupCopy(group).title, expectedTitle);
        const startup = context.renderStartupRecentActivityCard();
        for (const line of ['Project created', 'Person updated'])
            assert.match(startup, new RegExp('<span [^>]*data-user-content[^>]*>' + line + '</span>'));
        for (const markup of [context.renderRecentActivity(), showActivityPage(context).list.innerHTML])
        {
            assert.ok(markup.includes('<strong data-user-content>' + expectedTitle + '</strong>'));
            assert.ok(markup.includes('<span data-user-content>Person updated</span>'));
        }
        assert.equal(JSON.stringify(context.sampleData.activity), snapshot);
    }
}

// 7. Verify deleteProject removes sampleData.activity entries & GEDCOM rollback leaves no activity
{
    const sharedActionsSrc = require('../shared/shared-actions-files.cjs').sharedActionsSource();
    assert.ok(sharedActionsSrc.includes('PROJECT_OWNED_COLLECTIONS'), 'deleteProject must clean PROJECT_OWNED_COLLECTIONS including activity');

    // Simulate GEDCOM import rollback via commitGedcomImportWithDiagnosticsBody if render throws
    const gedCtx = vm.createContext({
        TextDecoder, TextEncoder, Blob, File, URL, Response, AbortController, AbortSignal, performance, structuredClone,
        setTimeout, clearTimeout,
        state: { language: 'en', projectOpen: false, currentProjectId: 'whiskerfield', activeModule: 'Projects' },
        document: { documentElement: { lang: 'en' } },
        t: value => value,
        escapeHtml: value => String(value),
        gedcomImportReports: new Map(),
        isBuiltInSampleProject: id => id === 'whiskerfield',
        sampleData: {
            projects: [{ id: 'whiskerfield', name: 'Sample' }],
            people: [], families: [], places: [], placeSavedFilters: [], placeIssues: [],
            events: [], media: [], albums: [], archiveFolders: [], archiveFiles: [],
            sources: [], sourceLinks: [], noteCollections: [], notes: [],
            boardCollections: [], boards: [], links: [],
            activity: [{ id: 'existing', projectId: 'whiskerfield', category: 'person', action: 'added', targetId: 'x', labelSnapshot: 'X', occurredAt: '2026-05-01T00:00:00Z' }],
            notifications: []
        },
        disposeProjectReadModel() {},
        withoutProjectReadModelRetention: fn => fn(),
        setProjectReadModelActive() {},
        PROJECT_CONTINUATION_STORAGE_KEY: 'test-continuation',
        activateProject() { throw new Error('Simulated commit UI failure'); },
        markPrototypeSessionEdited() {},
        recordProjectActivity: null,
        commitGedcomPlaceCleanupBatch() {},
        queueProjectPlaceMatching() {}
    });
    for (const file of [
        'shared/genealogy-dates', 'shared/person-name-helpers', 'modules/places/place-record-helpers',
        'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
        'modules/people/person-form-fields', 'modules/people/person-editor', ...relationshipFiles.files('relationship-editor'),
        'modules/archive/archive-sources', 'core/validation', 'core/project-board-validation', 'shared/file-formats', 'modules/archive/archive-documents',
        'shared/project-activity', ...require('./gedcom-files.cjs').files
    ])
    {
        const filename = path.join(__dirname, '../../src', file + '.js');
        vm.runInContext(fs.readFileSync(filename, 'utf8'), gedCtx, { filename });
    }
    const header = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8', '0 @I1@ INDI', '1 NAME Test /Person/', '0 TRLR'].join('\n');
    const rollbackProject = { id: 'p2-ged', name: 'Rollback Test', desc: '', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper' };
    const mappedRollback = gedCtx.mapGedcomImport(gedCtx.parseGedcomImport(header), rollbackProject);
    const draft = { ...mappedRollback, project: rollbackProject, attachmentAssets: new Map() };
    assert.throws(() => gedCtx.commitGedcomImport(draft, {}), /Simulated commit UI failure/);
    assert.equal(gedCtx.sampleData.activity.length, 1, 'Rolled-back GEDCOM import must not leave partial activity row');
    assert.equal(gedCtx.sampleData.activity[0].id, 'existing');
}

(async () =>
{
    const { context, load } = createActivityTestContext('en');
    load('shared/project-activity.js');
    await context.withActivitySuppression(async () =>
    {
        await Promise.resolve();
        assert.equal(context.projectActivityIsSuppressed(), true);
        context.recordProjectActivity({ projectId: 'whiskerfield', category: 'note', action: 'created', targetId: 'note-daisy-parentage' });
    });
    assert.equal(context.projectActivityIsSuppressed(), false);
    assert.equal(context.sampleData.activity.length, 0);
    console.log('test-project-activity: ALL PASS');
})().catch(error =>
{
    console.error(error);
    process.exit(1);
});
