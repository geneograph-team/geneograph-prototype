'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// English projects catalog lookup with {{name}} interpolation (the module renders keys).
const englishProjects = JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales/en/projects.json'), 'utf8'));
const englishProjectsText = (key, options = {}) => String(key.replace(/^projects:/, '').split('.')
    .reduce((node, part) => node?.[part], englishProjects) ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => options[name]);
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/projects/gedcom-import.js'), 'utf8');
// Evaluate the whole production module; extracted function boundaries drift.
vm.runInNewContext(source + '\n' + `
// The full module initializes its place aliases before the report tests run.
// Only external UI/normalization boundaries are doubled; the report, warnings,
// matching-state transitions and cancellation use the production functions.
function placeContextKey(value)
{
    return String(value || '').normalize('NFKC').trim().toLowerCase();
}
const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const icon = { check: '<svg></svg>', info: '<svg></svg>' };
const geneographGeocoder = { attributionHtml: () => '<span class="provider-attribution"></span>' };
const document = { activeElement: null };
const modalBackdrop = { querySelectorAll: () => [] };
let cancelled, modalHtml;
const openModal = value => { modalHtml = value; };
const emptyReport = { rows: [], attachments: [] };
const report = { ...emptyReport, matchingState: 'running' };
gedcomPlaceMatchingJobs.set('a&b', { controller: { abort() { cancelled = 'a&b'; } } });
gedcomImportReports.set('a&b', report);
assert.equal(renderGedcomMatchingStatus('absent'), '');
const markup = renderGedcomMatchingStatus('a&b');
assert.ok(markup.includes('data-gedcom-matching-status="a&amp;b"'));
assert.ok(markup.includes('data-matching-state="running"'));
assert.ok(markup.includes('role="status"'));
assert.ok(markup.includes('gedcom-matching-spinner'));
assert.ok(markup.includes('data-gedcom-stop-matching'));
assert.equal((markup.match(/provider-attribution/g) || []).length, 1);
const places = renderGedcomMatchingStatus('a&b', { placement: 'places' });
assert.ok(places.includes('gedcom-matching-panel-sidebar'));
assert.ok(places.includes('data-matching-placement="places"'));
assert.ok(places.includes('Missing coordinates from your import'));
assert.ok(places.includes('You can keep working.'));
assert.ok(places.includes('data-gedcom-stop-matching'));
assert.equal((places.match(/provider-attribution/g) || []).length, 1);
assert.ok(!markup.includes('gedcom-matching-description'));
assert.equal(renderGedcomMatchingStatus('absent', { placement: 'places' }), '');
showGedcomImportResult(report);
assert.equal((modalHtml.match(/provider-attribution/g) || []).length, 1);
assert.ok(modalHtml.includes('data-close'));
const status = { textContent: '', focus() { document.activeElement = this; } };
const stop = { disabled: false, hidden: false, dataset: {}, addEventListener(name, callback) { this.click = callback; }, closest() { return root; } };
const root = { dataset: { gedcomMatchingStatus: 'a&b' }, querySelector(selector) { return selector === '[role="status"]' ? status : stop; }, querySelectorAll() { return [stop]; } };
const other = { dataset: { gedcomMatchingStatus: 'other' }, querySelector() { throw Error('wrong project updated'); } };
document.querySelectorAll = () => [root, other];
bindGedcomMatchingStatus(root);
bindGedcomMatchingStatus(root);
document.activeElement = stop;
stop.click();
assert.equal(cancelled, 'a&b');
assert.equal(stop.disabled, true);
assert.equal(document.activeElement, status);
for (const state of ['stopped', 'completed', 'quota', 'unavailable'])
{
    report.matchingState = state;
    let removed = false;
    const navButton = { focus() { document.activeElement = this; } };
    const nav = { querySelector(selector) { return selector === '[data-places-view].active' ? navButton : null; } };
    const panel = {
        dataset: { gedcomMatchingStatus: 'a&b', matchingPlacement: 'places' },
        contains(element) { return element === this; },
        closest(selector) { assert.equal(selector, '.places-sidebar'); return nav; },
        remove() { removed = true; }
    };
    document.querySelectorAll = () => [root, panel, other];
    document.activeElement = panel;
    updateGedcomMatchingStatus('a&b');
    assert.equal(removed, true);
    assert.equal(document.activeElement, navButton);
    assert.equal(renderGedcomMatchingStatus('a&b', { placement: 'places' }), '');
    assert.equal(root.dataset.matchingState, state);
    assert.equal(status.textContent, gedcomMatchingStatusText(report));
    assert.equal(stop.hidden, true);
    const terminal = renderGedcomMatchingStatus('a&b');
    assert.ok(!terminal.includes('data-gedcom-stop-matching'));
    assert.ok(terminal.includes('data-matching-state="' + state + '"'));
    assert.equal((terminal.match(/provider-attribution/g) || []).length, 1);
}
const legacy = { ...emptyReport, placeMatching: { lookups: 1 } };
showGedcomImportResult(legacy);
assert.equal((modalHtml.match(/provider-attribution/g) || []).length, 1);
showGedcomImportResult(emptyReport);
assert.ok(!modalHtml.includes('provider-attribution'));
assert.ok(modalHtml.includes('Imported without warnings.'));
showGedcomImportResult({ ...emptyReport, placeMatching: { quota: 1 } });
assert.ok(modalHtml.includes('Place coordinate lookup interrupted by provider quota'));
assert.ok(!modalHtml.includes('Imported without warnings.'));
showGedcomImportResult({ ...emptyReport, attachments: [{ name: 'Missing.jpg', status: 'Missing' }] });
assert.ok(modalHtml.includes('Attachments that need attention'));
assert.ok(!modalHtml.includes('Imported without warnings.'));
report.matchingState = 'running';
let removed = false;
const activePanel = { dataset: { gedcomMatchingStatus: 'a&b', matchingPlacement: 'places' },
    querySelector: () => null, remove() { removed = true; } };
document.querySelectorAll = () => [activePanel];
updateGedcomMatchingStatus('a&b');
assert.equal(removed, false);
assert.equal(activePanel.dataset.matchingState, 'running');
assert.ok(renderGedcomMatchingStatus('a&b', { placement: 'places' }));
`, { assert, i18nT: englishProjectsText });
console.log('GEDCOM matching status presentation and transitions passed.');
