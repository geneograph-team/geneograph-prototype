'use strict';

// The relationship line switcher, shared by the diagram modal and People › Relationships:
// previous, the current line that opens All lines, and next.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const state = { language: 'en' };
const context = vm.createContext({
    state, sampleData: {}, TREE_CARD_W: 1, TREE_CARD_H: 1,
    document: { documentElement: { lang: 'en' }, addEventListener() {} },
    icon: { chevron: '<svg></svg>' },
    escapeHtml: value => String(value).replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`),
    formatKinshipLabel: descriptor => descriptor
});
installI18n(context);
context.peopleText = (key, values) => context.i18nT(`people:${key}`, values);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/people/relationship-diagram.js'), 'utf8'), context,
    { filename: 'modules/people/relationship-diagram.js' });
context.relationshipDiagramLineDetails = lines => lines.map(() => 'route');

const lines = ['Spouse', 'First cousin', 'Second cousin'].map(descriptor => ({ descriptor }));
const bar = (selected, count = lines.length) => context.renderRelationshipDiagramLineBar(lines.slice(0, count), selected);
const buttons = html => html.match(/<button[\s\S]*?<\/button>/g);

assert.equal(bar(0, 1), '', 'one line needs no switcher');

// The current line sits between the arrows and is the only control that opens All lines.
const controls = buttons(bar(1)).slice(0, 3);
assert.match(controls[0], /data-relationship-line-step="-1"/);
assert.match(controls[1], /data-relationship-lines-toggle aria-expanded="false" aria-controls="relationshipDiagramLines"/);
assert.match(controls[1], /aria-label="Line 2 of 3, All lines"/);
assert.match(controls[1], /<span>Line 2 of 3<\/span>/);
assert.match(controls[2], /data-relationship-line-step="1"/);
assert.equal(bar(1).match(/data-relationship-lines-toggle/g).length, 1);

// The arrows stop at the first and last line.
const disabled = selected => buttons(bar(selected)).slice(0, 3).map(button => /\sdisabled>/.test(button));
assert.deepEqual([0, 1, 2].map(disabled), [[true, false, false], [false, false, false], [false, false, true]]);

// The closed menu lists every line and marks the current one.
assert.match(bar(1), /id="relationshipDiagramLines" hidden>/);
assert.deepEqual([...bar(1).matchAll(/data-relationship-line="(\d)" aria-pressed="(\w+)"/g)].map(match => match.slice(1)),
    [['0', 'false'], ['1', 'true'], ['2', 'false']]);

state.language = 'ru';
assert.match(bar(0), /aria-label="Линия 1 из 3, Все линии"/);

console.log('Relationship line switcher checks passed.');
