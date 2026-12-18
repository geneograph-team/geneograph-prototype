'use strict';

// Edits never store fields the project data contract rejects (#1038): a photo favourite,
// a source linked to an Archive file and a board partner relationship once wrote
// favoriteUpdatedAt, a retired `updated` label and a 'Just now' updatedAt.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '../../src');
const files = [];
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(entry =>
{
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.js')) files.push(full);
});
walk(src);
const offenders = [];
for (const file of files)
{
    const text = fs.readFileSync(file, 'utf8');
    for (const [pattern, label] of [
        [/\.favoriteUpdatedAt\s*=/, 'favoriteUpdatedAt'],
        [/\.updatedAt\s*=\s*['"]Just now['"]/, "updatedAt = 'Just now'"],
        [/\b(?:target|file)\.updated\s*=\s*\n?\s*['"]/, 'retired updated label']
    ])
        if (pattern.test(text)) offenders.push(path.relative(src, file) + ': ' + label);
}
assert.deepEqual(offenders, []);
console.log('Contract field writes: no favoriteUpdatedAt, retired updated labels or text timestamps.');
