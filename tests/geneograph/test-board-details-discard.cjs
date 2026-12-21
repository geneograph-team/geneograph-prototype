'use strict';

// Canvas create, edit and settings (#1086): closing a changed title or description asks
// through the shared unsaved changes confirmation; unchanged, reverted and saved drafts
// close at once, and Discard changes leaves the board as it was.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');

const input = value => ({ value, focus() {}, select() {} });
let modal = null;
let confirmations = [];
let closes = [];
const backdrop = { querySelector: () => modal };
const board = { id: 'b1', projectId: 'p', title: 'Theory', description: 'Question', collectionIds: [] };
const boards = [board];
const context = installI18n(vm.createContext({
    console,
    state: { language: 'en', geneoLibraryView: 'all' },
    sampleData: { boards },
    currentProjectId: () => 'p',
    requireActiveProjectId: () => 'p',
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    modalBackdrop: backdrop,
    requestAnimationFrame: run => run(),
    getGeneographBoard: id => boards.find(item => item.id === id) || null,
    createLocalizedFieldSession: (kind, record, field) => ({ displayedValue: record[field] || '' }),
    resolveLocalizedFieldSession: (value, session, { clean }) =>
        ({ value: clean(value), changed: clean(value) !== (session?.displayedValue || '') }),
    markBuiltInSampleFieldAuthored() {},
    touchGeneographBoard() {},
    markPrototypeSessionEdited() {},
    createRuntimeId: () => 'b2',
    createEmptyGeneographDiagram: () => ({}),
    renderGeneographHome() {},
    renderGeneographEditorPreserveScroll() {},
    geneoToast() {},
    activeGeneographCollection: () => null,
    openDiscardChangesConfirm: options => confirmations.push(options),
    closeModal: (options = {}) =>
    {
        if (!options.force && backdrop.beforeClose?.() === false) return;
        backdrop.beforeClose = null;
        closes.push(options);
    }
}));
// The dialog double starts with the values the real markup renders.
context.openModal = html =>
{
    backdrop.beforeClose = null;
    let submit = null;
    const name = input(html.match(/id="geneoBoardDetailsName"[^>]*value="([^"]*)"/)[1]);
    const description = input(html.match(/id="geneoBoardDetailsDescription"[^>]*>([^<]*)<\/textarea>/)[1]);
    const form = { addEventListener: (type, run) => { submit = run; } };
    modal = {
        isConnected: true,
        name, description,
        submit: () => submit({ preventDefault() {} }),
        querySelector: selector => ({
            '[data-geneo-board-details-form]': form,
            '#geneoBoardDetailsName': name,
            '#geneoBoardDetailsDescription': description
        })[selector]
    };
};
context.geneoText = (key, options) => context.i18nT(`geneograph:${key}`, options);
vm.runInContext(read('modules/geneograph/geneograph-board-dialogs.js'), context, { filename: 'geneograph-board-dialogs.js' });

const reset = () => { confirmations = []; closes = []; };
const open = run =>
{
    reset();
    run();
    return modal;
};

for (const [entry, run] of [
    ['create', () => context.openCreateGeneographBoardModal()],
    ['edit', () => context.openEditGeneographBoardModal('b1')],
    ['settings', () => context.openGeneographBoardDetailsModal({ boardId: 'b1', inEditor: true })]
])
{
    const creating = entry === 'create';
    let form = open(run);
    assert.deepEqual([form.name.value, form.description.value], creating ? ['', ''] : ['Theory', 'Question']);
    context.closeModal();
    assert.equal(confirmations.length, 0, `${entry}: an unchanged draft closes without a question`);
    assert.equal(closes.length, 1);

    for (const change of ['name', 'description', 'both'])
    {
        form = open(run);
        if (change !== 'description') form.name.value += ' new';
        if (change !== 'name') form.description.value += ' new';
        context.closeModal();
        assert.equal(closes.length, 0, `${entry}/${change}: a changed draft stays open`);
        assert.equal(confirmations.length, 1);
        assert.equal(confirmations[0].message, creating ? 'The new canvas has not been created.'
            : 'Unsaved changes to this canvas will be lost.');
        confirmations[0].onDiscard();
        assert.equal(JSON.stringify(closes), '[{"force":true}]', `${entry}/${change}: Discard changes closes the form`);
    }
    assert.equal(boards.length, 1, `${entry}: discarding creates nothing`);
    assert.deepEqual([board.title, board.description], ['Theory', 'Question'], `${entry}: discarding changes nothing`);

    form = open(run);
    form.name.value += '  ';
    form.description.value = ` ${form.description.value}`;
    context.closeModal();
    assert.equal(confirmations.length, 0, `${entry}: whitespace alone is not a change`);

    form = open(run);
    form.name.value = 'Other';
    form.name.value = creating ? '' : 'Theory';
    context.closeModal();
    assert.equal(confirmations.length, 0, `${entry}: a draft typed back closes without a question`);

    if (!creating)
    {
        form = open(run);
        form.name.value = '   ';
        form.submit();
        assert.equal(closes.length, 0, `${entry}: a blank name keeps the form open`);
        context.closeModal();
        assert.equal(confirmations.length, 1, `${entry}: the kept draft is still protected`);
    }
}

// Saving closes without a question and stores the draft.
let form = open(() => context.openEditGeneographBoardModal('b1'));
form.name.value = 'Renamed';
form.submit();
assert.equal(confirmations.length, 0, 'saving does not ask');
assert.equal(JSON.stringify(closes), '[{"force":true}]');
assert.equal(board.title, 'Renamed');

form = open(() => context.openCreateGeneographBoardModal());
form.name.value = 'Fresh';
form.submit();
assert.equal(confirmations.length, 0, 'creating does not ask');
assert.equal(boards[0].title, 'Fresh');

context.state.language = 'ru';
form = open(() => context.openCreateGeneographBoardModal());
form.name.value = 'Новый';
context.closeModal();
assert.equal(confirmations[0].message, 'Новый холст ещё не создан.');

console.log('Canvas details discard checks passed.');
