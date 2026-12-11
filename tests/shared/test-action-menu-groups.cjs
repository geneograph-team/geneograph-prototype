'use strict';

// Shared grouped action menus (#762): empty groups and falsy items are dropped, so a
// separator only sits between two shown groups; headings are not focusable and labels
// and actions render escaped.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/shared/anchored-menus.js'), 'utf8');
const noop = () => {};
const context = {
    document: { addEventListener: noop, removeEventListener: noop },
    window: { addEventListener: noop },
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
};
vm.createContext(context);
vm.runInContext(source, context);
const render = context.renderActionMenuGroups;

const item = (action, extra = {}) => ({ action, text: action, icon: `<svg data-${action}></svg>`, ...extra });
const markup = render([
    { items: [] },
    { label: 'Ignored', items: [null, false] },
    { items: [item('open'), null, item('edit', { disabled: true })] },
    { label: 'In "this" album', items: [] },
    { items: [] },
    { label: 'In <album>', items: [item('remove')] },
    { items: [item('delete', { danger: true })] },
    { items: [] }
], 'data-test-action');

const parts = markup.split('<div class="app-action-menu-divider" role="separator"></div>');
assert.equal(parts.length, 3, 'three shown groups have exactly two separators');
assert.ok(parts.every(part => part.startsWith('<div class="app-action-menu-group" role="group"')), 'no leading, trailing or double separators');
assert.equal((markup.match(/role="menuitem"/g) || []).length, 4, 'falsy items are dropped');
assert.ok(!markup.includes('Ignored') && !markup.includes('this'), 'headings of empty groups are dropped');
assert.match(parts[1], /aria-label="In &lt;album&gt;"/, 'the group name is escaped for assistive technology');
assert.match(parts[1], /<div class="app-action-menu-heading" aria-hidden="true">In &lt;album&gt;<\/div>/, 'the heading is a plain, non-focusable element');
assert.match(parts[0], /data-test-action="edit" disabled/, 'disabled items stay disabled');
assert.match(parts[2], /data-test-action="delete" class="danger"/, 'danger items carry the danger style');
assert.equal(render([{ items: [] }, { label: 'x', items: [] }], 'data-test-action'), '', 'a menu of empty groups renders nothing');

console.log('action menu groups: ok');
