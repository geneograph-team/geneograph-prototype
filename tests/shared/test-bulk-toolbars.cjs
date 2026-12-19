'use strict';

// A bulk selection bar takes its module toolbar's place, so it must be the same
// full-width band: otherwise the divider disappears and the page below moves (#1059).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const bars = {
    People: 'modules/people/directory.js',
    Albums: 'modules/albums/library.js',
    Archive: 'modules/archive/archive-library.js',
    Notes: 'modules/notes/editor.js'
};
for (const [module, file] of Object.entries(bars))
{
    const source = read(file);
    const classes = [...source.matchAll(/class="([^"]*\bbulk-toolbar(?![-\w])[^"]*)"/g)].map(match => match[1].split(/\s+/));
    assert.equal(classes.length, 1, `${module} has one bulk bar`);
    assert.ok(classes[0].includes('module-toolbar'), `${module}: the bulk bar is a module toolbar`);
    assert.ok(!classes[0].includes('module-toolbar-inline'), `${module}: the bulk bar keeps the band and its divider`);
    assert.ok(source.includes('renderBulkToolbarAction('), `${module}: bulk actions use the shared foldable button`);
}

const context = vm.createContext({ escapeHtml: value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;') });
vm.runInContext(read('shared/module-toolbar.js').match(/^function renderBulkToolbarAction\([\s\S]*?^}/m)[0], context);
const render = options => vm.runInContext('renderBulkToolbarAction', context)({ attribute: 'data-x="1"', artwork: '<svg></svg>', label: 'A & B', ...options });
const action = render({});
assert.match(action, /class="button secondary module-toolbar-secondary"/);
assert.match(action, /data-x="1" aria-label="A &amp; B" title="A &amp; B"/, 'a folded label keeps its name and tooltip');
assert.match(action, /<span class="module-toolbar-label">A &amp; B<\/span>/);
assert.match(render({ destructive: true }), /class="button danger module-toolbar-primary"/, 'the delete label folds last');
console.log('Bulk toolbars: shared band and foldable actions in People, Albums, Archive and Notes passed.');
