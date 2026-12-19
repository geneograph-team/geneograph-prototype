'use strict';

// Full screen folds both side panels without touching their saved pins, and a pin
// or unpin chosen there is saved and still holds after full screen ends (#1068).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../src/shared/side-panels.js'), 'utf8');

const classList = () =>
{
    const names = new Set();
    return {
        contains: name => names.has(name),
        toggle: (name, force) => (force ?? !names.has(name)) ? names.add(name) : names.delete(name)
    };
};
let fullscreen = false;
const storage = new Map();
const context = vm.createContext({
    BREAKPOINTS: { tablet: 900 },
    window: { innerWidth: 1600 },
    state: { activeModule: 'Geneograph' },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)) },
    document: {
        documentElement: { matches: () => fullscreen, classList: classList() },
        body: { classList: classList() },
        querySelectorAll: () => []
    },
    workspace: { classList: classList() },
    sidebar: { querySelector: selector => selector === '.side-link' ? {} : null },
    main: { querySelector: () => ({ getClientRects: () => [{}] }) },
    i18nT: key => key,
    escapeHtml: value => String(value),
    icon: {},
    clearTimeout
});
vm.runInContext(source, context);

const body = context.document.body.classList;
const saved = side => storage.get(`geneograph.${side}Panel`) ?? null;
const rails = () => ({ left: body.contains('side-left-rail'), right: body.contains('side-right-rail') });
const load = pins =>
{
    storage.clear();
    for (const [side, pinned] of Object.entries(pins))
        if (pinned !== null) storage.set(`geneograph.${side}Panel`, pinned ? 'pinned' : 'unpinned');
    vm.runInContext(`for (const side of ['left', 'right'])
        sidePanelRuntime.pinned[side] = sidePanelStoredPin(side) ?? true;`, context);
};
const apply = () => vm.runInContext('applySidePanelState()', context);
const enter = () => { fullscreen = true; apply(); };
const exit = () => { fullscreen = false; apply(); };
const pin = (side, pinned) => context.setSidePanelPinned(side, pinned);

for (const left of [true, false])
{
    for (const right of [true, false])
    {
        const start = { left, right };
        // Exit without changes keeps every saved pin, and entering folds both.
        load(start);
        fullscreen = false;
        apply();
        assert.deepEqual(rails(), { left: !left, right: !right });
        enter();
        assert.deepEqual(rails(), { left: true, right: true }, 'full screen folds both panels');
        assert.equal(saved('left'), left ? 'pinned' : 'unpinned', 'automatic fold does not save');
        assert.equal(saved('right'), right ? 'pinned' : 'unpinned', 'automatic fold does not save');
        exit();
        assert.deepEqual(rails(), { left: !left, right: !right }, 'unchanged sides return to their pins');

        // A choice on one side is saved and survives exit; the other side is untouched.
        for (const side of ['left', 'right'])
        {
            const other = side === 'left' ? 'right' : 'left';
            for (const choice of [true, false])
            {
                load(start);
                apply();
                enter();
                pin(side, choice);
                assert.equal(rails()[side], !choice, 'the choice shows at once');
                assert.equal(rails()[other], true, 'the other side stays folded');
                assert.equal(saved(side), choice ? 'pinned' : 'unpinned');
                exit();
                assert.equal(rails()[side], !choice, 'the choice survives exit');
                assert.equal(rails()[other], !start[other], 'the other side keeps its pin');
                // A later full screen folds both again without losing the choice.
                enter();
                assert.deepEqual(rails(), { left: true, right: true });
                exit();
                assert.equal(rails()[side], !choice);
                // Reload reads the saved choice.
                vm.runInContext("sidePanelRuntime.pinned = { left: sidePanelStoredPin('left'), right: sidePanelStoredPin('right') }", context);
                apply();
                assert.equal(rails()[side], !choice, 'the choice survives reload');
                assert.equal(rails()[other], !start[other]);
            }
        }

        // Repeated changes on both sides: the last choice per side wins.
        load(start);
        apply();
        enter();
        pin('left', true);
        pin('right', true);
        pin('left', false);
        pin('right', false);
        pin('right', true);
        assert.deepEqual(rails(), { left: true, right: false });
        exit();
        assert.deepEqual(rails(), { left: true, right: false });
        assert.equal(saved('left'), 'unpinned');
        assert.equal(saved('right'), 'pinned');
    }
}

// Without a saved choice, leaving full screen untouched saves nothing.
load({ left: null, right: null });
apply();
enter();
exit();
assert.equal(saved('left'), null);
assert.equal(saved('right'), null);

console.log('side panel full screen pins: ok');
