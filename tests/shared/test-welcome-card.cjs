'use strict';

// Welcome card display rules (#1065) and the Quick overview's reuse of tour steps (#907).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const tour = read('src/features/product-tour/product-tour.js');
const card = read('src/features/product-tour/welcome-card.js');

function storage(blocked = false)
{
    const values = new Map();
    const guard = () => { if (blocked) throw new Error('blocked'); };
    return {
        getItem: key => { guard(); return values.has(key) ? values.get(key) : null; },
        setItem: (key, value) => { guard(); values.set(key, String(value)); },
        removeItem: key => { guard(); values.delete(key); },
        keys: () => [...values.keys()]
    };
}

// One page load in a tab: the two storages outlive it, the context does not.
function load({ local, session, state = { activeModule: 'Projects', projectOpen: false }, modalOpen = false })
{
    const context = vm.createContext({ localStorage: local, sessionStorage: session, state,
        requestAnimationFrame: run => run() });
    vm.runInContext(card, context, { filename: 'welcome-card.js' });
    let opened = 0;
    context.openGeneoWelcome = () => { if (modalOpen) return false; opened += 1; return true; };
    context.maybeOpenGeneoWelcome();
    return { context, opened: () => opened };
}

const local = storage();
const tab = storage();
assert.equal(load({ local, session: tab, modalOpen: true }).opened(), 0);
assert.deepEqual(tab.keys(), [], 'A card that could not open is still due');
assert.equal(load({ local, session: tab, state: { activeModule: 'People', projectOpen: true } }).opened(), 0);
assert.equal(load({ local, session: tab }).opened(), 1, 'The first load of a tab shows the card');
assert.equal(load({ local, session: tab }).opened(), 0, 'A reload in the same tab does not');
const second = load({ local, session: storage() });
assert.equal(second.opened(), 1, 'A new tab shows it again');
second.context.geneoWelcomeSetHidden(true);
assert.deepEqual(local.keys(), ['geneograph.welcome'], 'The choice has its own key, apart from tour progress');
assert.equal(load({ local, session: storage() }).opened(), 0, "Don't show again holds in every later tab");
second.context.geneoWelcomeSetHidden(false);
assert.equal(load({ local, session: storage() }).opened(), 1, 'Unticking brings the card back');

const blocked = load({ local: storage(true), session: storage(true) });
assert.equal(blocked.opened(), 1, 'Blocked storage still shows the card');
assert.doesNotThrow(() => blocked.context.geneoWelcomeSetHidden(true));

// The overview: one existing step per module, in the tour's module order, with its own copy.
const definitions = vm.createContext({});
vm.runInContext(tour.slice(0, tour.indexOf('const geneoTourModuleIconNames')) + `
    globalThis.steps = geneoTourSteps; globalThis.stops = geneoTourOverviewStepIds; globalThis.modules = geneoTourModules;
    globalThis.geneoTourRuntime = { overview: true, index: -1 };` + '\n'
    + tour.slice(tour.indexOf('function geneoTourModuleIndex('), tour.indexOf('// The tour leaves the current workspace')),
definitions);
const { steps, stops, modules } = definitions;
const stopSteps = [...stops].map(id => steps.find(step => step.id === id));
assert.ok(stopSteps.every(Boolean), 'Every stop reuses an existing step');
assert.deepEqual(stopSteps.map(step => step.module), [...modules]);

const runtime = definitions.geneoTourRuntime;
runtime.index = steps.findIndex(step => step.id === stops[0]);
const visited = [runtime.index];
for (let next = definitions.geneoTourNextIndex(); next >= 0; next = definitions.geneoTourNextIndex())
{
    runtime.index = next;
    visited.push(next);
}
assert.deepEqual(visited.map(index => steps[index].id), [...stops], 'Next visits the stops only, then ends');
assert.ok(stopSteps.every(step => definitions.geneoTourStepCentered(step)), 'No stop highlights an element');
runtime.overview = false;
assert.equal(definitions.geneoTourStepCentered(steps.find(step => step.id === 'projects-tabs')), false,
    'The full tour still points at the module tabs');
assert.equal(steps[definitions.geneoTourModuleIndex('Projects')].id, 'projects-welcome');

assert.equal(steps[definitions.geneoTourModuleIndex('Geneograph')].id, 'geneograph-welcome');
assert.match(read('src/modules/geneograph/geneograph-library.js'),
    /\[data-geneo-library-tour\]'\)\?\.addEventListener\('click', \(\) => startGeneoProductTour\(\{ module: 'Geneograph' \}\)\)/,
    'The Geneograph library button starts the Geneograph chapter directly');

const help = read('src/core/app-shell.js').split("querySelector('[data-help-tour]')")[1].split('});')[0];
assert.match(help, /startGeneoProductTour\(\);/, 'Help opens the detailed tour at its intro card');

// Both cards share the collapsed module section and the language menu.
const markup = vm.createContext({
    icon: {}, escapeHtml: String, appShellModuleLabel: module => module, geneoTourModules: modules, geneoTourModuleIconNames: {},
    i18nT: key => key, globalLanguageChoices: () => [{ code: 'en', shortName: 'EN', selected: false, label: 'English' }, { code: 'uk', shortName: 'UA', selected: true, label: 'Українська' }]
});
vm.runInContext(tour.slice(tour.indexOf('function geneoTourLanguageMarkup('), tour.indexOf('// host is the card'))
    + tour.slice(tour.indexOf('function geneoTourModulesSectionMarkup('), tour.indexOf('function geneoTourModulesExpanded(')), markup);
const collapsed = markup.geneoTourModulesSectionMarkup({ title: 'Choose a module', rowIcon: '' });
assert.match(collapsed, /aria-expanded="false" aria-controls="geneoTourModules"/);
assert.match(collapsed, /id="geneoTourModules"[^>]* hidden>/, 'The module buttons start hidden');
assert.equal(collapsed.split('data-geneo-tour-module=').length - 1, modules.length);
const expanded = markup.geneoTourModulesSectionMarkup({ title: 'Choose a module', rowIcon: '', expanded: true });
assert.match(expanded, /aria-expanded="true"/);
assert.doesNotMatch(expanded, / hidden>/);
const picker = markup.geneoTourLanguageMarkup();
assert.match(picker, /aria-haspopup="menu" aria-expanded="false" aria-label="[^"]*Українська \(UA\)"/);
assert.match(picker, />UA/, 'The picker shows the visible code of the current language, not its internal one');

const shape = value => value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, shape(value[key])])) : typeof value;
const english = JSON.parse(read('locales/en/tour.json'));
assert.deepEqual(Object.keys(english.overview.steps), [...stops]);
for (const language of ['ru', 'uk'])
{
    const catalog = JSON.parse(read(`locales/${language}/tour.json`));
    for (const key of ['welcome', 'overview'])
        assert.deepEqual(shape(catalog[key]), shape(english[key]), `${language} covers tour:${key}`);
    assert.ok(catalog.chooseModule, `${language} names the module section`);
    assert.match(catalog.welcome.guides, /\{\{link\}\}/);
}

console.log('Welcome card display rules and Quick overview stops passed.');
