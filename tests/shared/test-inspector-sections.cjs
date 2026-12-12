'use strict';
// A section without records keeps the ordinary header, chevron, count and add action (#855, #773).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({
    state: { inspectorSections: { closed: false } },
    icon: {},
    i18nT: key => key,
    escapeHtml: value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/shared/inspector-sort.js'), 'utf8'), context);
const { renderInspectorSection, renderInspectorSectionEmpty } = context;

const action = '<button id="add">Add</button>';
const section = (id, content, options) => renderInspectorSection(id, 'Photos', '0 photos', content, action, { inlineAction: true, ...options });
const shape = html => html.replace(/BODY|<div class="inspector-section-empty">[^<]*<\/div>/, '');

const message = renderInspectorSectionEmpty('No <photos>');
assert.match(message, /No &lt;photos>/, 'the message is escaped');

for (const [id, options] of [['photos', {}], ['closed', {}], ['closed', { alwaysShowAction: true }]])
    assert.equal(shape(section(id, message, options)), shape(section(id, 'BODY', options)), 'empty and filled sections share their markup');

const open = section('photos', message);
assert.match(open, /0 photos/);
assert.ok(open.includes(message) && open.includes(action));
assert.equal(open.match(/aria-expanded="true"/g).length, 2, 'the title and the chevron both report the state');
assert.equal(open.match(/data-toggle-section="photos"/g).length, 2);
assert.ok(open.indexOf(action) < open.indexOf('panel-section-chevron-toggle'), 'the action sits before the chevron');
assert.doesNotMatch(open, /<button[^>]*data-toggle-section[^>]*>(?:(?!<\/button>)[\s\S])*<button/, 'the action is not inside a toggle');

const closed = section('closed', message);
assert.match(closed, /aria-expanded="false"/);
assert.match(closed, /id="section-closed"\s+hidden/);

assert.equal(context.renderPersonPanelViewAll({ resource: 'photos', count: 0, personId: 'p' }), '', 'nothing to view at zero');
console.log('Empty inspector sections expand like filled ones.');
