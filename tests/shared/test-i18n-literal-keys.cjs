'use strict';
// Every literal key passed to i18nT in src/ must exist in the English and Russian
// catalogs (#716). Keys built at runtime, such as 'tree:' + name, are not checked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const LANGUAGES = ['en', 'ru'];
const DEFAULT_NAMESPACE = 'common';
const PLURAL_SUFFIXES = ['', '_zero', '_one', '_two', '_few', '_many', '_other'];

const catalogs = new Map();
for (const language of LANGUAGES)
    for (const file of fs.readdirSync(path.join(root, 'locales', language)).filter(name => name.endsWith('.json')))
        catalogs.set(`${language}:${path.basename(file, '.json')}`,
            JSON.parse(fs.readFileSync(path.join(root, 'locales', language, file), 'utf8')));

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
    return PLURAL_SUFFIXES.some(suffix => typeof node?.[parts.at(-1) + suffix] === 'string');
}

// A quoted key with no interpolation, passed as the whole first argument.
const LITERAL_KEY = /\bi18nT\(\s*(['"`])([^'"`$\\]+)\1\s*[,)]/g;

function sourceFiles(directory)
{
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    {
        const filename = path.join(directory, entry.name);
        return entry.isDirectory() ? sourceFiles(filename) : entry.name.endsWith('.js') ? [filename] : [];
    });
}

let checked = 0;
const missing = [];
for (const filename of sourceFiles(path.join(root, 'src')))
{
    const relative = path.relative(root, filename).split(path.sep).join('/');
    for (const [, , key] of fs.readFileSync(filename, 'utf8').matchAll(LITERAL_KEY))
    {
        checked++;
        for (const language of LANGUAGES)
            if (!catalogHasKey(language, key)) missing.push(`${relative}: ${key} (${language})`);
    }
}

assert.ok(checked > 500, `Expected literal i18nT keys in src/, found ${checked}`);
assert.equal(catalogHasKey('en', 'settings:modal.title'), true);
assert.equal(catalogHasKey('en', 'settings:modal.missingKeyForGuard'), false);
assert.deepEqual(missing, [], 'Literal i18nT keys missing from a catalog');
console.log(`Literal i18nT keys OK: ${checked} keys found in ${LANGUAGES.join(' and ')} catalogs.`);
