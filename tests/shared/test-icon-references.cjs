'use strict';
// Every icon.<name> read in src/ must name an icon defined in src/core/icons.js (#719).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sourceDirectory = path.join(__dirname, '../../src');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(sourceDirectory, 'core/icons.js'), 'utf8') + '\nthis.icon = icon;', context);
const defined = new Set(Object.keys(context.icon));

const missing = [];
function visit(directory)
{
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const filename = path.join(directory, entry.name);
        if (entry.isDirectory()) visit(filename);
        else if (entry.name.endsWith('.js'))
        {
            const lines = fs.readFileSync(filename, 'utf8').split('\n');
            lines.forEach((line, index) =>
            {
                for (const match of line.matchAll(/(?<![\w$.-])icon\.([A-Za-z_$][\w$]*)/g))
                    if (!defined.has(match[1]))
                        missing.push(`${path.relative(sourceDirectory, filename)}:${index + 1} icon.${match[1]}`);
            });
        }
    }
}
visit(sourceDirectory);
assert.deepEqual(missing, [], 'Unknown icon names:\n' + missing.join('\n'));
console.log(`Icon references: ${defined.size} icons defined, every icon.<name> in src/ is known.`);
