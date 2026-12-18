'use strict';

// Education, Occupation and Custom fact entries ask before they are removed (#981).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const calls = { summaries: 0, focused: [], keydown: new Set(), overlays: [] };

function element(name)
{
    return {
        name, dataset: {}, listeners: {}, isConnected: true,
        addEventListener(type, run) { this.listeners[type] = run; },
        querySelector(selector) { return selector.includes('data-cancel') ? element('cancel') : null; },
        focus() { calls.focused.push(name); },
        remove() { this.isConnected = false; }
    };
}
const context = installI18n(vm.createContext({
    console,
    state: { language: 'en' },
    sampleData: { people: [] },
    currentProjectId: () => 'p',
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    CSS: { escape: value => value },
    document: {
        activeElement: null,
        body: { appendChild: overlay => calls.overlays.push(overlay) },
        createElement: () => element('overlay'),
        querySelector: () => null,
        addEventListener: (type, run) => calls.keydown.add(run),
        removeEventListener: (type, run) => calls.keydown.delete(run)
    },
    bindIntentionalBackdropDismiss: (backdrop, dismiss) =>
    {
        backdrop.dismiss = dismiss;
        return { destroy() {} };
    }
}));
for (const file of ['shared/person-name-helpers.js', 'modules/people/person-form-fields.js', 'modules/people/person-editor.js', 'modules/people/person-repeatable-facts.js'])
    vm.runInContext(read(file), context, { filename: file });
context.updateAddPersonFactSummary = () => { calls.summaries++; };

const root = element('root');
root.querySelector = selector => element('add ' + selector.match(/"(\w+)"/)[1]);
context.bindRepeatableFacts(root);

function requestRemoval(entry)
{
    const trash = element('trash');
    trash.closest = () => entry;
    context.document.activeElement = trash;
    root.listeners.click({ target: { closest: selector => selector === '[data-repeat-remove]' ? trash : null } });
    return calls.overlays.at(-1);
}
const press = (overlay, action) => overlay.listeners.click({ target: { closest: selector => selector.includes(action) ? {} : null } });

for (const [language, labels] of [['en', { EDUC: 'Education', OCCU: 'Occupation', FACT: 'Custom fact' }],
    ['ru', { EDUC: 'Образование', OCCU: 'Профессия', FACT: 'Пользовательский факт' }]])
    for (const [tag, kind] of [['EDUC', 'education'], ['OCCU', 'occupation'], ['FACT', 'customFact']])
    {
        context.state.language = language;
        const entries = ['first', 'second'].map(value => Object.assign(element('entry'), { dataset: { repeatTag: tag }, value }));
        const summaries = calls.summaries;
        for (const cancel of [overlay => press(overlay, 'data-cancel-remove-fact'), overlay => overlay.dismiss(),
            () => [...calls.keydown].forEach(run => run({ key: 'Escape' }))])
        {
            const overlay = requestRemoval(entries[1]);
            assert(overlay.innerHTML.includes(labels[tag]), `${language} ${tag} title`);
            assert(entries[1].isConnected, 'nothing is removed before the answer');
            cancel(overlay);
            assert.equal(overlay.isConnected, false);
            assert.equal(calls.focused.at(-1), 'trash', 'focus returns to the remove button');
            assert(entries[1].isConnected && entries[1].value === 'second');
            assert.equal(calls.keydown.size, 0);
        }
        assert.equal(calls.summaries, summaries);

        press(requestRemoval(entries[1]), 'data-confirm-remove-fact');
        assert.deepEqual(entries.map(entry => entry.isConnected), [true, false], 'only the chosen entry goes');
        assert.equal(calls.summaries, summaries + 1);
        assert.equal(calls.focused.at(-1), 'add ' + kind);
    }

console.log('Repeatable fact removal: confirm, cancel, backdrop, Escape, focus and EN/RU passed.');
