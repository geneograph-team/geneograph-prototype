'use strict';
// An imported date the app cannot read (#1042) is kept as recorded while its
// text is unchanged, so it never blocks saving other edits of the record.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('./i18n-test-context.cjs');
const section = require('../geneograph/source-section.cjs');

const root = path.join(__dirname, '../..');
const fieldsSource = fs.readFileSync(path.join(root, 'src/shared/date-and-place-fields.js'), 'utf8');
const errors = [];
const context = vm.createContext({ console, state: { language: 'en' }, escapeHtml: value => String(value), Intl,
    CSS: { escape: value => value } });
installI18n(context, { provenance: false });
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/genealogy-dates.js'), 'utf8'), context,
    { filename: 'genealogy-dates.js' });
vm.runInContext(section(fieldsSource, 'readGenealogyDateModel', 'setGenealogyDateFieldError'), context);
vm.runInContext(section(fieldsSource, 'genealogyDateFieldKeepsUnparsed', 'applyGenealogyDateToField'), context);
context.cleanDatePlaceId = value => value || null;
context.applyGenealogyDateToField = () => {};
context.setGenealogyDateFieldError = (_root, message) => errors.push(message);

const unparsed = { ...context.emptyGenealogyDate(), state: 'unparsed', originalText: 'FROM spring 1890 TO 1895', placeId: null };
function field(text, model = unparsed)
{
    const values = {
        '[data-genealogy-date-model]': { value: JSON.stringify(model) },
        '[data-genealogy-date-input]': { value: text },
        '[data-genealogy-date-type]': { value: model.dateType || 'Exact date' },
        '[data-genealogy-date-input-to]': { value: '' }
    };
    context.document = { querySelector: selector => /data-genealogy-date-field="factFrom"/.test(selector)
        ? { querySelector: inner => values[inner] || null } : null };
    errors.length = 0;
    return context.collectGenealogyDateField('factFrom');
}

// 1. The unchanged text keeps the recorded unparsed date and shows no error.
const kept = field('FROM spring 1890 TO 1895');
assert.ok(kept, 'An unchanged unparsed date does not block saving');
assert.equal(kept.state, 'unparsed');
assert.equal(kept.originalText, 'FROM spring 1890 TO 1895');
assert.deepEqual(errors.filter(Boolean), []);
assert.ok(field('  FROM spring 1890 TO 1895 '), 'Surrounding spaces are not an edit');

// 2. Typed text is an ordinary date again: readable text saves, unreadable text is refused.
assert.equal(field('1890').state, 'known');
assert.equal(field('spring 1891'), null, 'New unreadable text is still refused');
assert.ok(errors.some(Boolean), 'The refusal shows its reason');

// 3. A readable stored date is unaffected.
assert.equal(context.genealogyDateFieldKeepsUnparsed({ state: 'known', originalText: '1890' }, '1890'), false);

console.log('Unparsed date field tests passed.');
