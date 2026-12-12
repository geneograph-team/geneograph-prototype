'use strict';
// Every literal catalog key in src/ must exist in every catalog language (#716).
// That covers i18nT('namespace:key') and the module helpers that prefix a fixed
// namespace path, such as peopleText('editor.key'). Keys built at runtime, such
// as 'tree:' + name, are left to the runtime missing-key warnings in i18n.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const DEFAULT_NAMESPACE = 'common';
// Complete languages from the configuration in i18n.js; partial ones fall back to English.
const i18nContext = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'src/localization/i18n.js'), 'utf8'), i18nContext);
const LANGUAGES = Array.from(vm.runInContext('GENEO_I18N_LANGUAGE_CONFIG', i18nContext))
    .filter(language => language.complete).map(language => language.code);

const catalogs = new Map();
for (const language of LANGUAGES)
    for (const file of fs.readdirSync(path.join(root, 'locales', language)).filter(name => name.endsWith('.json')))
        catalogs.set(`${language}:${path.basename(file, '.json')}`,
            JSON.parse(fs.readFileSync(path.join(root, 'locales', language, file), 'utf8')));

// Plural forms come from each language's own rules.
const pluralSuffixes = language => ['', ...new Intl.PluralRules(language).resolvedOptions().pluralCategories.map(form => '_' + form)];

function catalogHasKey(language, key)
{
    const separator = key.indexOf(':');
    const namespace = separator > 0 ? key.slice(0, separator) : DEFAULT_NAMESPACE;
    const parts = (separator > 0 ? key.slice(separator + 1) : key).split('.');
    let node = catalogs.get(`${language}:${namespace}`);
    for (const part of parts.slice(0, -1))
    {
        node = node?.[part];
        if (!node || typeof node !== 'object') return false;
    }
    return pluralSuffixes(language).some(suffix => typeof node?.[parts.at(-1) + suffix] === 'string');
}

function sourceFiles(directory)
{
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    {
        const filename = path.join(directory, entry.name);
        return entry.isDirectory() ? sourceFiles(filename) : entry.name.endsWith('.js') ? [filename] : [];
    });
}

const files = sourceFiles(path.join(root, 'src')).map(filename =>
    [path.relative(root, filename).split(path.sep).join('/'), fs.readFileSync(filename, 'utf8')]);

// Helpers whose body is `return i18nT('ns:prefix.' + key, ...)` or the template form.
const HELPER = /^function (\w+)\(key\b[^)]*\)\s*\{\s*return (?:String\()?i18nT\((?:'([\w:.]+)' \+ key|`([\w:.]+)\$\{key\}`)/gm;
const prefixes = new Map([['i18nT', '']]);
for (const [, source] of files)
    for (const [, name, quoted, templated] of source.matchAll(HELPER)) prefixes.set(name, quoted ?? templated);

// A quoted key with no interpolation, passed as the whole first argument.
const literalCall = name => new RegExp(`(?<![\\w$.])${name}\\(\\s*(['"\`])([^'"\`$\\\\]+)\\1\\s*[,)]`, 'g');

const checked = new Map();
const missing = [];
for (const [name, prefix] of prefixes)
{
    const pattern = literalCall(name);
    let count = 0;
    for (const [relative, source] of files)
        for (const [, , key] of source.matchAll(pattern))
        {
            count++;
            for (const language of LANGUAGES)
                if (!catalogHasKey(language, prefix + key)) missing.push(`${relative}: ${name}('${key}') -> ${prefix + key} (${language})`);
        }
    checked.set(name, count);
}

assert.deepEqual(LANGUAGES.slice(0, 2), ['en', 'ru'], 'Expected the English and Russian catalogs');
for (const helper of ['peopleText', 'geneoText', 'placesText', 'archiveText', 'notesText', 'albumsText'])
    assert.ok(checked.get(helper) > 50, `Expected literal ${helper} keys, found ${checked.get(helper) || 0}`);
assert.ok(checked.get('i18nT') > 500, `Expected literal i18nT keys, found ${checked.get('i18nT')}`);
assert.equal(catalogHasKey('en', 'settings:modal.title'), true);
assert.equal(catalogHasKey('en', 'settings:modal.missingKeyForGuard'), false);
assert.equal(catalogHasKey('ru', 'people:directory.peopleDeleted'), true, 'Expected Russian plural forms to resolve');
assert.deepEqual(missing, [], 'Literal catalog keys missing from a catalog');

const total = [...checked.values()].reduce((sum, count) => sum + count, 0);
console.log(`Literal catalog keys OK: ${total} keys through i18nT and ${prefixes.size - 1} helpers, found in ${LANGUAGES.join(', ')}.`);
