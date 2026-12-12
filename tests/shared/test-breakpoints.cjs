'use strict';
// Viewport widths in CSS media queries and script checks come from one set (#848).
// Container queries measure a component, not the viewport, and stay free.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sourceDirectory = path.join(__dirname, '../../src');
const read = filename => fs.readFileSync(filename, 'utf8');
const files = fs.readdirSync(sourceDirectory, { recursive: true })
    .filter(name => /\.(css|js|html)$/.test(name) && !/^(assets|seed)[\\/]/.test(name));

const declared = read(path.join(sourceDirectory, 'core/runtime-config.js')).match(/const BREAKPOINTS = Object\.freeze\(\{([^}]*)\}\)/);
assert.ok(declared, 'src/core/runtime-config.js declares BREAKPOINTS');
const widths = [...declared[1].matchAll(/:\s*(\d+)/g)].map(match => Number(match[1]));
assert.deepEqual(widths, [390, 600, 900, 1180, 1920]);

// "N and below" is max-width: N; "above N" is min-width: N + 1.
const badQuery = query => [...query.matchAll(/[^()]*width[^()]*/g)].map(match => match[0].trim()).filter(feature =>
{
    const parts = feature.match(/^(min|max)-width:\s*(\d+)px$/);
    return !parts || !widths.includes(parts[1] === 'max' ? Number(parts[2]) : Number(parts[2]) - 1);
});
const scriptProblems = line => [
    ...line.matchAll(/innerWidth\s*[<>=!]=*\s*\d+|\d+\s*[<>=!]=*\s*(?:window\.)?innerWidth/g),
    ...line.matchAll(/(?:min|max)-width:\s*\d+(?=[^'"`]*['"`]\s*\))/g)
].map(match => match[0]);

assert.deepEqual(badQuery('@media (min-width: 901px) and (max-width: 1180px)'), []);
assert.deepEqual(badQuery('@media (max-width: 400px)'), ['max-width: 400px']);
assert.deepEqual(badQuery('@media (min-width: 900px)'), ['min-width: 900px']);
assert.deepEqual(badQuery('@media (width <= 900px)'), ['width <= 900px']);
assert.equal(scriptProblems('if (innerWidth <= 900) return;').length, 1);
assert.equal(scriptProblems("matchMedia('(max-width: 900px)').matches").length, 1);
assert.equal(scriptProblems('if (innerWidth > BREAKPOINTS.tablet) return;').length, 0);

const problems = [];
for (const name of files)
{
    const source = read(path.join(sourceDirectory, name));
    const report = (index, text) => problems.push(`${name}:${source.slice(0, index).split('\n').length} ${text}`);
    for (const match of source.matchAll(/@media[^{;]*/g))
        for (const feature of badQuery(match[0])) report(match.index, feature);
    if (!name.endsWith('.css'))
    {
        let offset = 0;
        for (const line of source.split('\n'))
        {
            for (const text of scriptProblems(line)) report(offset, text);
            offset += line.length + 1;
        }
    }
}
assert.deepEqual(problems, [], 'Use a width from BREAKPOINTS (src/core/runtime-config.js)');
console.log('Viewport breakpoints come from the shared set.');
