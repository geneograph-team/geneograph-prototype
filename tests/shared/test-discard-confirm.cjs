'use strict';

// The shared unsaved changes confirmation (#1085): one overlay over the open dialog,
// how it is left and what each way does, and the person editor's staged discard.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('./i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const escapeHtml = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

let overlays = [];
let focused = null;
const element = (extra = {}) => ({
    isConnected: true,
    listeners: {},
    dataset: {},
    addEventListener(type, run) { this.listeners[type] = run; },
    removeEventListener(type) { delete this.listeners[type]; },
    focus() { focused = this; },
    click() { this.listeners.click(); },
    ...extra
});
const createOverlay = () =>
{
    const parts = { '[data-discard-continue]': element(), '[data-discard-confirm]': element() };
    return element({
        querySelector: selector => parts[selector],
        remove() { overlays = overlays.filter(overlay => overlay !== this); }
    });
};
const field = element();
const backdrop = element({ classList: { contains: () => true }, querySelector: () => null, querySelectorAll: () => [] });
const context = installI18n(vm.createContext({
    console,
    state: { language: 'en' },
    sampleData: { people: [], families: [] },
    currentProjectId: () => 'p',
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml,
    modalBackdrop: backdrop,
    document: {
        get activeElement() { return focused; },
        body: { appendChild: overlay => overlays.push(overlay) },
        createElement: createOverlay,
        getElementById: id => overlays.find(overlay => overlay.id === id) || null,
        querySelector: selector => selector.endsWith('[data-modal-overlay-cancel]') && overlays.length
            ? overlays[0].querySelector('[data-discard-continue]') : null
    }
}));
vm.runInContext(read('shared/modals.js'), context, { filename: 'modals.js' });

let discarded = 0;
const open = options =>
{
    focused = field;
    context.openDiscardChangesConfirm({ message: 'Lost <b>', onDiscard: () =>
    {
        assert.equal(overlays.length, 0, 'the confirmation is gone before the editor closes');
        discarded++;
    }, ...options });
    return overlays[0];
};

let overlay = open();
assert.equal(overlays.length, 1);
assert.ok('modalOverlay' in overlay.dataset, 'the dialog keyboard handling recognizes the confirmation');
assert.match(overlay.innerHTML, /role="alertdialog" aria-modal="true" aria-labelledby="discardConfirmTitle"/);
assert.match(overlay.innerHTML, /<header[^>]*><h2 id="discardConfirmTitle">Discard changes\?<\/h2><\/header>\s*<div[^>]*><p>Lost &lt;b><\/p><\/div>\s*<footer/,
    'the title is above the escaped message, with no empty second line');
assert.match(overlay.innerHTML, /data-modal-overlay-cancel>Continue editing<[\s\S]*data-discard-confirm>Discard changes</);
assert.equal(focused, overlay.querySelector('[data-discard-continue]'), 'Continue editing has the focus');

context.openDiscardChangesConfirm({ message: 'again', onDiscard() {} });
assert.equal(overlays.length, 1, 'a second request does not stack another confirmation');

const leaves = {
    'Continue editing': () => overlay.querySelector('[data-discard-continue]').click(),
    Escape: () => context.handleModalKeydown({ key: 'Escape', target: {}, preventDefault() {}, stopImmediatePropagation() {} }),
    'a click outside': () =>
    {
        const event = { target: overlay, isPrimary: true, button: 0, pointerId: 1, clientX: 5, clientY: 5 };
        overlay.listeners.pointerdown(event);
        overlay.listeners.pointerup(event);
    }
};
for (const [name, leave] of Object.entries(leaves))
{
    leave();
    assert.equal(overlays.length, 0, `${name} closes the confirmation`);
    assert.equal(focused, field, `${name} returns the focus to the editor`);
    overlay = open();
}
assert.equal(discarded, 0, 'returning to the editor discards nothing');
overlay.querySelector('[data-discard-confirm]').click();
assert.equal(discarded, 1);

context.state.language = 'ru';
overlay = open({ title: 'Своё?', notice: 'Второе' });
assert.match(overlay.innerHTML, /<h2[^>]*>Своё\?<\/h2>[\s\S]*<\/p><p>Второе<\/p>/, 'a caller can name its title and add a notice');
assert.match(overlay.innerHTML, />Продолжить редактирование<[\s\S]*>Отменить изменения</);
overlay.remove();

// Person editor: unchanged closes at once; a changed one asks, then closes with the
// caller's options before what the caller wanted next.
context.peopleText = key => context.i18nT(`people:${key}`);
vm.runInContext(read('modules/people/person-editor.js'), context, { filename: 'person-editor.js' });
let value = 'same';
const steps = [];
context.addPersonModalSnapshot = () => value;
context.addPersonModalChanged = (before, after) => before !== after;
context.closeModal = options => steps.push({ ...options });
backdrop.querySelector = () => ({});
context.guardAddPersonDiscard();
assert.equal(backdrop.beforeClose(), true, 'an unchanged person closes without a question');
assert.equal(overlays.length, 0);
value = 'changed';
assert.equal(backdrop.beforeClose(() => steps.push('next'), { skipAfterClose: true }), false);
assert.deepEqual(steps, []);
overlays[0].querySelector('[data-discard-confirm]').click();
assert.deepEqual(steps, [{ skipAfterClose: true, force: true }, 'next']);

console.log('Discard changes confirmation checks passed.');
