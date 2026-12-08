/* Fail fast if localization modules cannot initialize in real script order. */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(localization\/[^"]+\.js)" defer><\/script>/g)]
    .map(match => match[1]);
const i18nIndex = files.indexOf('localization/i18n.js');
const catalogIndex = files.indexOf('localization/catalog.js');

assert.ok(i18nIndex >= 0, 'i18next adapter (localization/i18n.js) must be loaded in index.html');
assert.ok(catalogIndex >= 0, 'Localization catalog must be loaded in index.html');
assert.ok(i18nIndex < files.indexOf('localization/runtime.js'),
    'i18next adapter must load before localization/runtime.js');
assert.ok(files.includes('localization/shared-projects.js'), 'Shared dictionary missing');
assert.ok(files.includes('localization/notes-places-terms.js'), 'Places dictionary missing');
assert.ok(catalogIndex < files.indexOf('localization/runtime.js'),
    'Localization catalog must load before its runtime');

const sandbox = vm.createContext({});
for (const filename of files.slice(0, catalogIndex + 1))
{
    if (filename === 'localization/i18n.js') continue;
    // Execute all legacy dictionaries with shared global lexical bindings, just as
    // classic deferred scripts do in the browser.
    const source = fs.readFileSync(path.join(root, 'src', filename), 'utf8');
    vm.runInContext(source, sandbox, { filename });
}

const counters = vm.runInContext('({'
    + 'ui: Object.keys(RU_UI).length,'
    + 'data: Object.keys(RU_DATA).length,'
    + 'exact: Object.keys(RU_EXACT).length,'
    + "draft: RU_UI['Draft place position'],"
    + "ready: RU_EXACT['Draft place position']"
    + '})', sandbox);
assert.ok(counters.ui > 1000, 'RU_UI should contain populated translations');
assert.ok(counters.data > 100, 'RU_DATA should contain populated translations');
assert.equal(counters.exact, counters.ui + counters.data,
    'RU_EXACT should contain every UI and data translation without collisions');
assert.equal(counters.draft, 'Черновая позиция места');
assert.equal(counters.ready, counters.draft);

// Ensure the duplicate-key guard itself still rejects overlapping blocks.
assert.throws(() => vm.runInContext(
    "buildLocalizationMap('test', { a: { test: 'one' }, b: { test: 'two' } })",
    sandbox
), /Duplicate localization key "test"/);

// Validate Phase 1 i18next JSON catalogs & Fink project.inlang/settings.json alignment (#555).
const inlangSettingsPath = path.join(root, 'project.inlang/settings.json');
assert.ok(fs.existsSync(inlangSettingsPath), 'project.inlang/settings.json must exist for Fink');
const inlangSettings = JSON.parse(fs.readFileSync(inlangSettingsPath, 'utf8'));
assert.equal(inlangSettings.baseLocale, 'en', 'Fink baseLocale must be en');
assert.deepEqual(inlangSettings.locales, ['en', 'ru'], 'Fink locales must declare en and ru');
const pathPatterns = inlangSettings['plugin.inlang.i18next']?.pathPattern;
assert.ok(pathPatterns && typeof pathPatterns === 'object', 'plugin.inlang.i18next.pathPattern must map namespaces');
const i18nSource = fs.readFileSync(path.join(root, 'src/localization/i18n.js'), 'utf8');
const nsMatch = i18nSource.match(/const\s+GENEO_I18N_NAMESPACES\s*=\s*Object\.freeze\(\[([^\]]+)\]\)/);
assert.ok(nsMatch, 'GENEO_I18N_NAMESPACES declaration must exist in src/localization/i18n.js');
const registeredNamespaces = [...nsMatch[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
assert.deepEqual([...registeredNamespaces].sort(), Object.keys(pathPatterns).sort(),
    'GENEO_I18N_NAMESPACES must match project.inlang pathPattern namespaces');

const flattenJson = (obj, prefix = '') =>
{
    const out = {};
    for (const [key, val] of Object.entries(obj))
    {
        const full = prefix ? `${prefix}.${key}` : key;
        if (val && typeof val === 'object' && !Array.isArray(val))
            Object.assign(out, flattenJson(val, full));
        else
        {
            assert.equal(typeof val, 'string', `Catalog value at ${full} must be a string`);
            assert.ok(val.trim().length > 0, `Catalog value at ${full} must be non-empty`);
            out[full] = val;
        }
    }
    return out;
};
const placeholders = text => [...String(text).matchAll(/\{\{\s*([^}\s,]+)\s*(?:,[^}]*)?\}\}/g)]
    .map(m => m[1]).sort().join(',');
const pluralSuffixRe = /_(zero|one|two|few|many|other)$/;
const baseOf = key => key.replace(pluralSuffixRe, '');

for (const [ns, pattern] of Object.entries(pathPatterns))
{
    const enPath = path.join(root, pattern.replace('{locale}', 'en'));
    const ruPath = path.join(root, pattern.replace('{locale}', 'ru'));
    assert.ok(fs.existsSync(enPath), `Missing EN catalog for namespace "${ns}": ${enPath}`);
    assert.ok(fs.existsSync(ruPath), `Missing RU catalog for namespace "${ns}": ${ruPath}`);
    const enFlat = flattenJson(JSON.parse(fs.readFileSync(enPath, 'utf8')));
    const ruFlat = flattenJson(JSON.parse(fs.readFileSync(ruPath, 'utf8')));

    const enBases = new Map();
    const ruBases = new Map();
    for (const key of Object.keys(enFlat))
    {
        const b = baseOf(key);
        if (!enBases.has(b)) enBases.set(b, new Set());
        enBases.get(b).add(key.match(pluralSuffixRe)?.[1] || '');
    }
    for (const key of Object.keys(ruFlat))
    {
        const b = baseOf(key);
        if (!ruBases.has(b)) ruBases.set(b, new Set());
        ruBases.get(b).add(key.match(pluralSuffixRe)?.[1] || '');
    }

    assert.deepEqual([...enBases.keys()].sort(), [...ruBases.keys()].sort(),
        `EN/RU key mismatch in namespace "${ns}"`);

    for (const [base, enForms] of enBases.entries())
    {
        const ruForms = ruBases.get(base);
        const isPlural = !enForms.has('');
        if (isPlural)
        {
            for (const req of ['one', 'other'])
                assert.ok(enForms.has(req), `EN plural "${ns}:${base}" missing _${req}`);
            for (const req of ['one', 'few', 'many', 'other'])
                assert.ok(ruForms.has(req), `RU plural "${ns}:${base}" missing _${req}`);
            const expectedPh = placeholders(enFlat[`${base}_other`]);
            for (const form of enForms)
                assert.equal(placeholders(enFlat[`${base}_${form}`]), expectedPh,
                    `EN placeholder mismatch in ${ns}:${base}_${form}`);
            for (const form of ruForms)
                assert.equal(placeholders(ruFlat[`${base}_${form}`]), expectedPh,
                    `RU placeholder mismatch in ${ns}:${base}_${form}`);
        }
        else
        {
            assert.equal(placeholders(enFlat[base]), placeholders(ruFlat[base]),
                `Placeholder mismatch between EN and RU for ${ns}:${base}`);
            if (ns === 'sample')
            {
                assert.ok(!/\s/.test(base), `Sample catalog key "${base}" must use stable identifier segments without spaces`);
                if (base.startsWith('notes.') && base.endsWith('.body'))
                {
                    assert.equal(enFlat[base].split('\n').length, ruFlat[base].split('\n').length,
                        `Line count mismatch between EN and RU for sample:${base}`);
                }
            }
        }
    }
}

console.log('Localization startup, duplicate-key, and i18next JSON catalog parity checks passed.');
