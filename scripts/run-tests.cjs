'use strict';

// Runs every maintained check (tests/**/test-*.cjs and tests/**/check-*.cjs,
// excluding the ignored tests/temp/), each in its own Node process.
// Usage: npm test [-- <filter> ...]; a filter keeps scripts whose path contains it.

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const testsRoot = path.join(root, 'tests');
const TAIL_LINES = 20;

function collect(directory)
{
    const found = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory())
        {
            if (full !== path.join(testsRoot, 'temp')) found.push(...collect(full));
        }
        else if (/^(test|check)-.+\.cjs$/.test(entry.name)) found.push(full);
    }
    return found;
}

const filters = process.argv.slice(2);
const scripts = collect(testsRoot)
    .map(file => path.relative(root, file).split(path.sep).join('/'))
    .filter(file => !filters.length || filters.some(filter => file.includes(filter)))
    .sort();

if (!scripts.length)
{
    console.error(`No maintained checks match: ${filters.join(', ')}`);
    process.exit(1);
}

const failures = [];
const started = Date.now();
for (const script of scripts)
{
    const scriptStarted = Date.now();
    const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const seconds = ((Date.now() - scriptStarted) / 1000).toFixed(1);
    if (result.status === 0)
    {
        console.log(`pass  ${script} (${seconds} s)`);
        continue;
    }
    failures.push(script);
    const reason = result.error ? result.error.message : result.signal ? `signal ${result.signal}` : `exit ${result.status}`;
    console.log(`FAIL  ${script} (${seconds} s, ${reason})`);
    const output = `${result.stdout || ''}${result.stderr || ''}`.trimEnd().split('\n').slice(-TAIL_LINES);
    for (const line of output) console.log(`      ${line}`);
}

const total = ((Date.now() - started) / 1000).toFixed(1);
console.log(`\n${scripts.length - failures.length} passed, ${failures.length} failed, ${scripts.length} checks in ${total} s`);
if (failures.length)
{
    console.log(`Failed:\n${failures.map(script => `  ${script}`).join('\n')}`);
    process.exitCode = 1;
}
