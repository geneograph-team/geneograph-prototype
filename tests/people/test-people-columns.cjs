'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');

class FakeResizeObserver
{
    constructor(callback)
    {
        this.callback = callback;
        this.targets = new Set();
        this.disconnected = false;
        FakeResizeObserver.instances.push(this);
    }

    observe(target)
    {
        this.targets.add(target);
    }

    disconnect()
    {
        this.disconnected = true;
        this.targets.clear();
    }

    trigger()
    {
        if (!this.disconnected) this.callback();
    }
}
FakeResizeObserver.instances = [];

function createButton()
{
    const listeners = new Map();
    return {
        focused: false,
        focusOptions: null,
        addEventListener(type, fn)
        {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        click()
        {
            for (const fn of listeners.get('click') || []) fn();
        },
        focus(options)
        {
            this.focused = true;
            this.focusOptions = options || null;
        }
    };
}

function createCheckbox(key)
{
    const listeners = new Map();
    return {
        dataset: { peopleColumn: key },
        checked: false,
        addEventListener(type, fn)
        {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(fn);
        },
        toggleTo(next)
        {
            this.checked = Boolean(next);
            for (const fn of listeners.get('change') || []) fn();
        }
    };
}

function createTableHarness(html)
{
    const cells = [];
    const regex = /data-people-table-column="([^"]+)"/g;
    let match;
    while ((match = regex.exec(html)))
    {
        cells.push({ dataset: { peopleTableColumn: match[1] }, hidden: false });
    }
    return {
        html,
        style: { minWidth: '' },
        querySelectorAll(selector)
        {
            if (selector === '[data-people-table-column]') return cells;
            return [];
        },
        visibleColumnSet()
        {
            return new Set(cells.filter(cell => !cell.hidden).map(cell => cell.dataset.peopleTableColumn));
        },
        renderedColumnSet()
        {
            return new Set(cells.map(cell => cell.dataset.peopleTableColumn));
        }
    };
}

const state = {
    language: 'en',
    selectedPeopleId: 'p1',
    peopleVisibleColumns: {},
    peopleSelectedIds: []
};

let currentWrap = null;
let currentTable = null;
let currentColumnsButton = createButton();
let modalOpen = false;
let activeModal = null;
let renderPeopleCount = 0;

const modalBackdrop = {
    afterClose: null,
    querySelector(selector)
    {
        return selector === '.people-columns-modal' ? activeModal : null;
    }
};

const main = {
    querySelector(selector)
    {
        if (selector === '.people-table-wrap') return currentWrap;
        if (selector === '#peopleColumnsButton') return currentColumnsButton;
        return null;
    }
};

function openModal(markup)
{
    modalOpen = true;
    const inputs = [];
    const inputRegex = /data-people-column="([^"]+)"/g;
    let match;
    while ((match = inputRegex.exec(markup)))
    {
        inputs.push(createCheckbox(match[1]));
    }
    const resetBtn = createButton();
    const applyBtn = createButton();
    activeModal = {
        markup,
        inputs,
        inputByKey: new Map(inputs.map(input => [input.dataset.peopleColumn, input])),
        resetBtn,
        applyBtn,
        querySelectorAll(selector)
        {
            return selector === '[data-people-column]' ? inputs : [];
        },
        querySelector(selector)
        {
            if (selector === '[data-people-columns-reset]') return resetBtn;
            if (selector === '[data-people-columns-apply]') return applyBtn;
            return null;
        }
    };
}

function closeModal()
{
    if (!modalOpen) return;
    modalOpen = false;
    activeModal = null;
    const afterClose = modalBackdrop.afterClose;
    modalBackdrop.afterClose = null;
    if (typeof afterClose === 'function') afterClose();
}

const sampleRows = [
    {
        id: 'p1',
        name: 'Silver Whiskerfield',
        relation: 'Self',
        living: 'Living',
        gender: 'Female',
        birth: '1988',
        birthPlace: 'Pawford',
        death: '',
        deathPlace: '',
        updated: '2026-12-01'
    }
];
const samplePeopleById = new Map([
    ['p1', { id: 'p1', projectId: 'proj-1', livingStatus: 'Living', gender: 'Female', names: { first: 'Silver', last: 'Whiskerfield' } }]
]);

function createWrap(clientWidth)
{
    const wrap = {
        clientWidth,
        isConnected: true,
        scrollTop: 42,
        scrollLeft: 18,
        lastScrollTo: null,
        scrollTo(position)
        {
            this.lastScrollTo = position;
        },
        querySelector(selector)
        {
            return selector === '.people-table' ? currentTable : null;
        }
    };
    return wrap;
}

const context = vm.createContext({
    assert,
    state,
    main,
    modalBackdrop,
    ResizeObserver: FakeResizeObserver,
    document: { documentElement: { lang: 'en' }, getElementById: () => null, removeEventListener() {} },
    icon: { close: 'x', more: '...' },
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    t: value => value,
    openModal,
    closeModal,
    closeMenu: () => {},
    currentProjectId: () => 'proj-1',
    acquireProjectReadModel: () => ({}),
    projectFamilyIndex: () => ({}),
    getChildren: () => [],
    getPerson: id => samplePeopleById.get(id) || null,
    getPlaceEventDisplay: () => '',
    personEventByTag: () => null,
    formatPersonBurialPlaceValue: () => '',
    formatProjectDate: (_d, fallback = '') => fallback,
    renderPersonAvatar: () => '<span class="avatar">SW</span>',
    peopleSelectedIdSet: () => new Set(state.peopleSelectedIds)
});

for (const file of ['modules/people/directory.js', 'modules/people/filter-popovers.js'])
{
    vm.runInContext(read(file), context, { filename: file });
}

context.renderPeople = () =>
{
    renderPeopleCount++;
    const html = context.renderPeopleTable(sampleRows, samplePeopleById);
    currentTable = createTableHarness(html);
    currentWrap = createWrap(currentWrap ? currentWrap.clientWidth : 920);
    currentColumnsButton = createButton();
    context.observePeopleTableColumns();
};

// 1. Default narrow, mid, and wide responsive layouts
const wideDefaults = context.peopleColumnsWithDefaults({}, 1200);
assert.equal(wideDefaults.birthPlace, true, 'wide default shows Birth place');
assert.equal(wideDefaults.deathPlace, true, 'wide default shows Death place');
assert.equal(context.peopleTableMinimumWidth(wideDefaults), 1050);

const midDefaults = context.peopleColumnsWithDefaults({}, 920);
assert.equal(midDefaults.birthPlace, true, 'mid default keeps Birth place');
assert.equal(midDefaults.deathPlace, false, 'mid default hides Death place first');
assert.equal(context.peopleTableMinimumWidth(midDefaults), 875);

const narrowDefaults = context.peopleColumnsWithDefaults({}, 780);
assert.equal(narrowDefaults.birthPlace, false, 'narrow default hides Birth place when needed');
assert.equal(narrowDefaults.deathPlace, false, 'narrow default keeps Death place hidden');
assert.equal(context.peopleTableMinimumWidth(narrowDefaults), 700);

// 2. Unrelated overrides do NOT unconditionally activate Death place or Birth place
const genderAt1000 = context.peopleColumnsWithDefaults({ gender: true }, 1000);
assert.equal(genderAt1000.gender, true);
assert.equal(genderAt1000.birthPlace, true, 'Birth place still fits at 1000px with Gender enabled (979 <= 1000)');
assert.equal(genderAt1000.deathPlace, false, 'Enabling Gender must NOT activate auto-hidden Death place');

const genderAt920 = context.peopleColumnsWithDefaults({ gender: true }, 920);
assert.equal(genderAt920.gender, true);
assert.equal(genderAt920.deathPlace, false, 'Death place stays hidden at 920px when Gender is enabled');
assert.equal(genderAt920.birthPlace, false, 'Automatic Birth place hides when Gender pushes width above 920px (979 > 920)');

const genderAt780 = context.peopleColumnsWithDefaults({ gender: true }, 780);
assert.equal(genderAt780.deathPlace, false, 'Death place stays hidden at narrow width when unrelated column is enabled');
assert.equal(genderAt780.birthPlace, false, 'Birth place stays hidden at narrow width when unrelated column is enabled');

// Disabling Living status (-120px): stays hidden when space is still insufficient (930 > 900),
// and legitimately restores Death place when actual freed space fits (930 <= 960).
const livingOffAt900 = context.peopleColumnsWithDefaults({ living: false }, 900);
assert.equal(livingOffAt900.living, false);
assert.equal(livingOffAt900.birthPlace, true);
assert.equal(livingOffAt900.deathPlace, false, 'Death place stays hidden at 900px because 930 > 900');

const livingOffAt960 = context.peopleColumnsWithDefaults({ living: false }, 960);
assert.equal(livingOffAt960.living, false);
assert.equal(livingOffAt960.birthPlace, true);
assert.equal(livingOffAt960.deathPlace, true, 'Death place legitimately restores at 960px because 930 <= 960');

// Every non-place optional column toggled ON at mid width (920px) never activates Death place
for (const [key, , , defaultEnabled] of vm.runInContext('peopleColumns', context))
{
    if (key === 'birthPlace' || key === 'deathPlace') continue;
    if (!defaultEnabled)
    {
        const resolved = context.peopleColumnsWithDefaults({ [key]: true }, 920);
        assert.equal(resolved[key], true, `toggling ${key} on enables ${key}`);
        assert.equal(resolved.deathPlace, false, `enabling unrelated ${key} at 920px must not activate Death place`);
    }
}

// 3. Explicit per-place overrides take precedence over responsive omission
const explicitDeathOnly = context.peopleColumnsWithDefaults({ deathPlace: true }, 920);
assert.equal(explicitDeathOnly.deathPlace, true, 'explicit Death place stays enabled at 920px');
assert.equal(explicitDeathOnly.birthPlace, false, 'automatic Birth place hides to fit 920px when Death place is pinned');

const explicitBothPlaces = context.peopleColumnsWithDefaults({ birthPlace: true, deathPlace: true }, 780);
assert.equal(explicitBothPlaces.birthPlace, true, 'explicit Birth place stays enabled at narrow width (scroll allowed)');
assert.equal(explicitBothPlaces.deathPlace, true, 'explicit Death place stays enabled at narrow width (scroll allowed)');
assert.equal(context.peopleTableMinimumWidth(explicitBothPlaces), 1050);

const explicitDisabledWide = context.peopleColumnsWithDefaults({ birthPlace: false, deathPlace: false }, 1400);
assert.equal(explicitDisabledWide.birthPlace, false, 'explicitly disabled Birth place stays off at wide width');
assert.equal(explicitDisabledWide.deathPlace, false, 'explicitly disabled Death place stays off at wide width');

// Mixed: Birth place explicitly disabled at 920px frees 175px so automatic Death place fits (875 <= 920)
const mixedBirthOffAt920 = context.peopleColumnsWithDefaults({ birthPlace: false }, 920);
assert.equal(mixedBirthOffAt920.birthPlace, false);
assert.equal(mixedBirthOffAt920.deathPlace, true, 'automatic Death place fits when Birth place is explicitly disabled');

// 4. Table rendering, sticky Actions, and ResizeObserver transitions
state.peopleVisibleColumns = { gender: true };
currentWrap = createWrap(1000);
context.renderPeople();
assert.ok(currentTable.html.includes('people-actions-column'), 'sticky Actions column remains present');
assert.equal(currentTable.renderedColumnSet().has('deathPlace'), true, 'non-disabled Death place stays in DOM for resize reveal');
assert.equal(currentTable.visibleColumnSet().has('gender'), true);
assert.equal(currentTable.visibleColumnSet().has('birthPlace'), true);
assert.equal(currentTable.visibleColumnSet().has('deathPlace'), false, 'Death place is hidden in table at 1000px with Gender on');
assert.equal(currentTable.style.minWidth, '979px');

// Simulate sidebar collapse / window widen -> Death place reveals automatically without mutating state
currentWrap.clientWidth = 1200;
FakeResizeObserver.instances.at(-1).trigger();
assert.equal(currentTable.visibleColumnSet().has('deathPlace'), true, 'widening table restores automatic Death place');
assert.equal(currentTable.style.minWidth, '1154px');
assert.deepEqual({ ...state.peopleVisibleColumns }, { gender: true }, 'resize never persists automatic place state');

// Simulate narrow resize -> Death place hides first, then Birth place
currentWrap.clientWidth = 920;
FakeResizeObserver.instances.at(-1).trigger();
assert.equal(currentTable.visibleColumnSet().has('deathPlace'), false);
assert.equal(currentTable.visibleColumnSet().has('birthPlace'), false);
assert.equal(currentTable.style.minWidth, '804px');
assert.deepEqual({ ...state.peopleVisibleColumns }, { gender: true });

// 5. Modal interaction lifecycle: toggle unrelated, resize, Cancel, Apply, Reset, reopen
state.peopleVisibleColumns = {};
currentWrap = createWrap(1000);
context.renderPeople();
assert.equal(context.peopleColumnsCustomized(), false);

context.openPeopleColumnsModal();
const modalObserver1 = FakeResizeObserver.instances.at(-1);
assert.equal(activeModal.inputByKey.get('birthPlace').checked, true);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false);

// Toggle Gender ON at 1000px -> Death place must stay unchecked
activeModal.inputByKey.get('gender').toggleTo(true);
assert.equal(activeModal.inputByKey.get('gender').checked, true);
assert.equal(activeModal.inputByKey.get('birthPlace').checked, true);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false, 'modal Death place stays unchecked when enabling Gender');

// Toggle Living OFF at 1000px -> 1154 - 120 = 1034 > 1000, Death place STILL stays unchecked
activeModal.inputByKey.get('living').toggleTo(false);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false, 'Death place stays unchecked when 1034 > 1000');

// Toggle Gender back OFF (leaving only Living OFF: 1050 - 120 = 930 <= 1000) -> Death place legitimately checks
activeModal.inputByKey.get('gender').toggleTo(false);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, true, 'Death place checks when freed space fits (930 <= 1000)');

// Toggle Living back ON -> draft returns to empty, Death place returns to unchecked
activeModal.inputByKey.get('living').toggleTo(true);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false);

// Cancel / Escape discards draft and disconnects modal ResizeObserver
activeModal.inputByKey.get('gender').toggleTo(true);
closeModal();
assert.equal(modalObserver1.disconnected, true, 'closing modal disconnects its ResizeObserver');
assert.deepEqual({ ...state.peopleVisibleColumns }, {}, 'Cancel / Escape leaves state.peopleVisibleColumns unchanged');

// Reopen, toggle Gender ON, and Apply -> sparse override saved without persisting auto-hidden Death place
context.openPeopleColumnsModal();
const preApplyRenders = renderPeopleCount;
activeModal.inputByKey.get('gender').toggleTo(true);
activeModal.applyBtn.click();
assert.equal(modalOpen, false);
assert.equal(renderPeopleCount, preApplyRenders + 1);
assert.deepEqual({ ...state.peopleVisibleColumns }, { gender: true }, 'Apply persists only explicit override, not auto-hidden Death place');
assert.equal(context.peopleColumnsCustomized(), true);
assert.deepEqual({ ...currentWrap.lastScrollTo }, { top: 42, left: 18 }, 'Apply preserves table scroll position');
assert.equal(currentColumnsButton.focused, true, 'Apply returns focus to Columns button');
assert.equal(currentTable.visibleColumnSet().has('gender'), true);
assert.equal(currentTable.visibleColumnSet().has('birthPlace'), true);
assert.equal(currentTable.visibleColumnSet().has('deathPlace'), false);

// Reopen modal reflects applied state; Reset to defaults previews responsive defaults without mutating state until Apply
context.openPeopleColumnsModal();
assert.equal(activeModal.inputByKey.get('gender').checked, true);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false);
activeModal.resetBtn.click();
assert.equal(activeModal.inputByKey.get('gender').checked, false);
assert.equal(activeModal.inputByKey.get('birthPlace').checked, true);
assert.equal(activeModal.inputByKey.get('deathPlace').checked, false);
assert.deepEqual({ ...state.peopleVisibleColumns }, { gender: true }, 'Reset does not mutate state before Apply');

activeModal.applyBtn.click();
assert.deepEqual({ ...state.peopleVisibleColumns }, {}, 'Apply after Reset clears overrides');
assert.equal(context.peopleColumnsCustomized(), false);

console.log('People responsive columns and Columns modal regression tests passed.');
