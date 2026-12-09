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
assert.deepEqual(files, ['localization/i18n.js', 'localization/sample-provenance.js'],
    'index.html must load the i18next adapter, then sample provenance, and no legacy localization runtime');

const sandbox = vm.createContext({});
for (const filename of files)
{
    // Execute with shared global lexical bindings, just as classic deferred scripts do in the browser.
    const source = fs.readFileSync(path.join(root, 'src', filename), 'utf8');
    vm.runInContext(source, sandbox, { filename });
}
assert.equal(vm.runInContext("i18nNormalizeLanguage('ru-RU')", sandbox), 'ru');
assert.equal(vm.runInContext("i18nNormalizeLanguage('de')", sandbox), 'en');

// The language configuration in i18n.js drives every check below (#726).
const languages = Array.from(vm.runInContext('GENEO_I18N_LANGUAGE_CONFIG', sandbox), language => ({ ...language }));
assert.equal(languages[0]?.code, 'en', 'English must be the first configured language, the fallback');
for (const language of languages)
{
    assert.match(language.code, /^[a-z]{2,3}$/, `Language code "${language.code}" must be a lowercase ISO 639 code`);
    assert.ok(language.name?.trim(), `Language "${language.code}" needs its own name`);
    assert.equal(typeof language.complete, 'boolean', `Language "${language.code}" must say whether it is complete`);
    assert.equal(typeof language.websitePath, 'string', `Language "${language.code}" needs a website path`);
    assert.equal(Intl.getCanonicalLocales(language.locale)[0], language.locale, `Language "${language.code}" needs a canonical Intl locale`);
    assert.ok(fs.existsSync(path.join(root, 'locales', language.code)), `Missing catalog folder locales/${language.code}`);
}
assert.ok(languages[0].complete, 'English must be complete');
const localeFolders = fs.readdirSync(path.join(root, 'locales'), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
assert.deepEqual(localeFolders, languages.map(language => language.code).sort(),
    'Every locales/ folder must be a configured language');

// Validate the i18next JSON catalogs and Fink project.inlang/settings.json alignment (#555).
const inlangSettingsPath = path.join(root, 'project.inlang/settings.json');
assert.ok(fs.existsSync(inlangSettingsPath), 'project.inlang/settings.json must exist for Fink');
const inlangSettings = JSON.parse(fs.readFileSync(inlangSettingsPath, 'utf8'));
assert.equal(inlangSettings.baseLocale, 'en', 'Fink baseLocale must be en');
assert.deepEqual(inlangSettings.locales, languages.map(language => language.code),
    'Fink locales must list the configured languages in order');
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
// Each key base and the plural forms it has ('' for a plain string).
const keyForms = flat =>
{
    const bases = new Map();
    for (const key of Object.keys(flat))
    {
        const base = baseOf(key);
        if (!bases.has(base)) bases.set(base, new Set());
        bases.get(base).add(key.match(pluralSuffixRe)?.[1] || '');
    }
    return bases;
};

let partialKeys = 0;
for (const [ns, pattern] of Object.entries(pathPatterns))
{
    const catalogPath = code => path.join(root, pattern.replace('{locale}', code));
    assert.ok(fs.existsSync(catalogPath('en')), `Missing EN catalog for namespace "${ns}": ${catalogPath('en')}`);
    const enFlat = flattenJson(JSON.parse(fs.readFileSync(catalogPath('en'), 'utf8')));
    const enBases = keyForms(enFlat);
    for (const language of languages)
    {
        const { code } = language;
        // A complete language has every namespace and key; a partial one a subset of English.
        assert.ok(fs.existsSync(catalogPath(code)), `Missing ${code} catalog for namespace "${ns}": ${catalogPath(code)}`);
        const flat = flattenJson(JSON.parse(fs.readFileSync(catalogPath(code), 'utf8')));
        const bases = keyForms(flat);
        if (language.complete)
            assert.deepEqual([...bases.keys()].sort(), [...enBases.keys()].sort(), `EN/${code} key mismatch in namespace "${ns}"`);
        else
        {
            const extra = [...bases.keys()].filter(base => !enBases.has(base));
            assert.deepEqual(extra, [], `${code} keys in namespace "${ns}" that English lacks`);
            partialKeys += bases.size;
        }
        const pluralForms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
        for (const [base, forms] of bases)
        {
            const enForms = enBases.get(base);
            const isPlural = !enForms.has('');
            assert.equal(!forms.has(''), isPlural, `${code} "${ns}:${base}" must be ${isPlural ? '' : 'not '}a plural like English`);
            const expected = placeholders(isPlural ? enFlat[`${base}_other`] : enFlat[base]);
            if (isPlural)
                for (const form of pluralForms)
                    assert.ok(forms.has(form), `${code} plural "${ns}:${base}" missing _${form}`);
            for (const form of forms)
                assert.equal(placeholders(flat[form ? `${base}_${form}` : base]), expected,
                    `Placeholder mismatch between EN and ${code} for ${ns}:${base}${form ? '_' + form : ''}`);
            if (ns === 'sample' && !isPlural)
            {
                assert.ok(!/\s/.test(base), `Sample catalog key "${base}" must use stable identifier segments without spaces`);
                if (base.startsWith('notes.') && base.endsWith('.body'))
                    assert.equal(flat[base].split('\n').length, enFlat[base].split('\n').length,
                        `Line count mismatch between EN and ${code} for sample:${base}`);
            }
        }
    }
}

console.log(`Localization startup and catalog checks passed for ${languages.map(language => language.code + (language.complete ? '' : ' (partial)')).join(', ')}${partialKeys ? `; ${partialKeys} partial-language keys` : ''}.`);
