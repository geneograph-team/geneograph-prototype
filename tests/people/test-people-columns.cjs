'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const sharedActions = require('../shared/shared-actions-files.cjs').sharedActionsSource();
const popoverLifecycleSource = sharedActions.slice(
    sharedActions.indexOf('const popoverDismissControllers = new WeakMap();'),
    sharedActions.indexOf('function bindMenuLifecycle(')
);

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
        const cell = { dataset: { peopleTableColumn: match[1] }, remove() { cells.splice(cells.indexOf(cell), 1); } };
        cells.push(cell);
    }
    return {
        html,
        style: { minWidth: html.match(/min-width:([^\"]+)/)?.[1] || '' },
        querySelectorAll(selector)
        {
            if (selector === '[data-people-table-column]') return [...cells];
            return [];
        },
        visibleColumnSet()
        {
            return new Set(cells.map(cell => cell.dataset.peopleTableColumn));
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
    peopleVisibleColumns: null,
    peopleColumnDefaults: null,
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
        relation: { kind: 'self', gender: 'female', referenceGender: 'female', key: 'self', closeness: 0 },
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
    document: { documentElement: { lang: 'en' }, getElementById: () => null, removeEventListener() {} },
    icon: { close: 'x', more: '...' },
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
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
installI18n(context);
const relationshipsSource = fs.readFileSync(path.join(__dirname, '../../src/shared/relationships.js'), 'utf8');
vm.runInContext(relationshipsSource.slice(relationshipsSource.indexOf('const kinshipLabelCache'),
    relationshipsSource.indexOf('function familyRelationshipType')), context);

vm.runInContext(popoverLifecycleSource, context, { filename: 'shared/shared-actions.js#popoverDismissLifecycle' });
for (const file of ['shared/person-name-helpers.js', 'modules/people/directory.js', 'modules/people/filter-popovers.js'])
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
    context.initializePeopleTableColumns();
};

// The first actual mount selects the complete default configuration.
function firstMount(width)
{
    state.peopleVisibleColumns = null;
    state.peopleColumnDefaults = null;
    currentWrap = createWrap(width);
    context.renderPeople();
}
function snapshot()
{
    return { ...state.peopleVisibleColumns };
}
function checked()
{
    return Object.fromEntries(activeModal.inputs.map(input => [input.dataset.peopleColumn, input.checked]));
}
function assertTable()
{
    const visible = currentTable.visibleColumnSet();
    assert.deepEqual([...visible].sort(), Object.keys(snapshot()).filter(key => state.peopleVisibleColumns[key]).sort());
    assert.equal(currentTable.style.minWidth, context.peopleTableMinimumWidth(state.peopleVisibleColumns) + 'px');
    assert.ok(currentTable.html.includes('people-actions-column'), 'sticky Actions remain in the table');
}
for (const [width, birth, death, minWidth] of [[590, false, false, 580], [780, false, false, 712], [960, true, false, 952], [1260, true, true, 1192]])
{
    firstMount(width);
    assert.equal(snapshot().birth && snapshot().death, true, 'birth and death dates are always shown by default');
    assert.equal(snapshot().living, width > 590);
    assert.equal(snapshot().birthPlace, birth);
    assert.equal(snapshot().deathPlace, death);
    assert.equal(context.peopleTableMinimumWidth(snapshot()), minWidth);
    assert.equal(context.peopleColumnsCustomized(), false);
    assertTable();
    const initial = snapshot();
    const baseline = state.peopleColumnDefaults;
    currentWrap.clientWidth = width === 1260 ? 780 : 1400;
    context.initializePeopleTableColumns();
    context.renderPeople(); // Reopen directory/sidebar change/other render.
    assert.deepEqual(snapshot(), initial);
    assert.equal(state.peopleColumnDefaults, baseline);
    assertTable();
}

// No initialization on an unmeasurable container.
firstMount(0);
assert.equal(state.peopleVisibleColumns, null);
currentWrap.clientWidth = 960;
context.renderPeople();
assert.equal(snapshot().deathPlace, false);
assert.equal(snapshot().birthPlace, true);
assertTable();

// Every checkbox changes only itself, including automatic defaults and
// place columns that exceed the available width when explicitly selected.
firstMount(960);
const initial = snapshot();
context.openPeopleColumnsModal();
assert.deepEqual(checked(), initial);
for (const input of activeModal.inputs)
{
    const before = checked();
    const key = input.dataset.peopleColumn;
    input.toggleTo(!before[key]);
    assert.deepEqual(checked(), { ...before, [key]: !before[key] }, key + ' changes only itself');
    input.toggleTo(before[key]);
    assert.deepEqual(checked(), before);
}
activeModal.inputByKey.get('living').toggleTo(false);
assert.equal(checked().deathPlace, false, 'disabling Living status never enables Death place');
activeModal.inputByKey.get('gender').toggleTo(true);
assert.equal(checked().birthPlace, true, 'enabling Gender never hides Birth place');
activeModal.inputByKey.get('deathPlace').toggleTo(true);
assert.deepEqual(snapshot(), initial, 'draft changes do not modify active state');
currentWrap.clientWidth = 780;
const draft = checked();
assert.deepEqual(checked(), draft);
closeModal();
assert.deepEqual(snapshot(), initial, 'Cancel/Escape discards the entire draft');
assertTable();

// Apply commits the exact complete draft, even if it overflows.
context.openPeopleColumnsModal();
assert.deepEqual(checked(), initial, 'reopen shows the active selection rather than new width defaults');
activeModal.inputByKey.get('gender').toggleTo(true);
activeModal.inputByKey.get('deathPlace').toggleTo(true);
const selected = checked();
const preApplyRenders = renderPeopleCount;
activeModal.applyBtn.click();
assert.equal(modalOpen, false);
assert.equal(renderPeopleCount, preApplyRenders + 1);
assert.deepEqual(snapshot(), selected);
assert.equal(context.peopleColumnsCustomized(), true);
assert.deepEqual({ ...currentWrap.lastScrollTo }, { top: 42, left: 18 });
assert.equal(currentColumnsButton.focused, true);
assertTable();
assert.ok(context.peopleTableMinimumWidth(snapshot()) > currentWrap.clientWidth, 'manual configuration can overflow');
currentWrap.clientWidth = 1500;
context.renderPeople();
assert.deepEqual(snapshot(), selected);
assertTable();

// Reset is a draft operation, calculated at the width of the explicit
// click. Its new baseline becomes active only on Apply.
context.openPeopleColumnsModal();
assert.deepEqual(checked(), selected);
activeModal.resetBtn.click();
const wideReset = { ...context.initialPeopleColumns(1500) };
assert.deepEqual(checked(), wideReset);
assert.deepEqual(snapshot(), selected);
closeModal();
assert.deepEqual(snapshot(), selected);
assert.equal(context.peopleColumnsCustomized(), true);

currentWrap.clientWidth = 780;
context.openPeopleColumnsModal();
activeModal.resetBtn.click();
const narrowReset = { ...context.initialPeopleColumns(780) };
assert.deepEqual(checked(), narrowReset);
currentWrap.clientWidth = 1200;
assert.deepEqual(checked(), narrowReset, 'resize after Reset does not revise the draft');
activeModal.applyBtn.click();
assert.deepEqual(snapshot(), narrowReset);
assert.equal(context.peopleColumnsCustomized(), false);
assertTable();

// Reset followed by manual changes establishes the new baseline while
// preserving explicit edits and permitting a later return to defaults.
context.openPeopleColumnsModal();
activeModal.resetBtn.click();
activeModal.inputByKey.get('birthPlace').toggleTo(false);
const resetEdited = checked();
activeModal.applyBtn.click();
assert.deepEqual(snapshot(), resetEdited);
assert.equal(context.peopleColumnsCustomized(), true);
assertTable();
context.openPeopleColumnsModal();
activeModal.inputByKey.get('birthPlace').toggleTo(true);
activeModal.applyBtn.click();
assert.equal(context.peopleColumnsCustomized(), false);
assertTable();

console.log('People fixed columns and Columns modal regression tests passed.');
