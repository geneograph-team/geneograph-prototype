/* Classic-script global load contract guard for src/index.html (#309 CR-009). */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const srcRoot = path.join(root, 'src');
const indexPath = path.join(srcRoot, 'index.html');
const indexHtml = fs.readFileSync(indexPath, 'utf8');

const GENERATED_ASSETS = new Set([
    'vendor.css',
    'vendor.bundle.js',
    'browser-config.js',
    'build-info.js'
]);
const STANDALONE_SCRIPTS = new Set([
    'core/theme.js',
    'vendor.bundle.js',
    'browser-config.js',
    'build-info.js'
]);

function extractAttributeList(html, tagPattern)
{
    const items = [];
    let match;
    while ((match = tagPattern.exec(html)) !== null) items.push(match[1]);
    return items;
}

const cssHrefs = extractAttributeList(indexHtml, /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi);
const scriptSrcs = extractAttributeList(indexHtml, /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi);

assert.ok(cssHrefs.length > 0, 'Expected stylesheets in src/index.html');
assert.ok(scriptSrcs.length > 100, `Expected classic application scripts in src/index.html, got ${scriptSrcs.length}`);

// 1. No duplicate stylesheet or script entries.
const seenCss = new Set();
for (const href of cssHrefs)
{
    assert.equal(seenCss.has(href), false, `Duplicate stylesheet entry in src/index.html: ${href}`);
    seenCss.add(href);
    if (!GENERATED_ASSETS.has(href))
        assert.equal(fs.existsSync(path.join(srcRoot, href)), true, `Missing stylesheet referenced by src/index.html: ${href}`);
}

const seenScripts = new Set();
for (const src of scriptSrcs)
{
    assert.equal(seenScripts.has(src), false, `Duplicate script entry in src/index.html: ${src}`);
    seenScripts.add(src);
    if (!GENERATED_ASSETS.has(src))
        assert.equal(fs.existsSync(path.join(srcRoot, src)), true, `Missing script referenced by src/index.html: ${src}`);
}

// 2. Compile every local script individually and compile all concatenated classic
// app scripts together so top-level const/let/class collisions fail fast.
const classicSources = [];
for (const src of scriptSrcs)
{
    if (GENERATED_ASSETS.has(src)) continue;
    const code = fs.readFileSync(path.join(srcRoot, src), 'utf8');
    new vm.Script(code, { filename: src });
    if (!STANDALONE_SCRIPTS.has(src))
        classicSources.push(`// === ${src} ===\n${code}`);
}

assert.ok(classicSources.length > 100, `Expected >100 shared classic scripts, got ${classicSources.length}`);
const combinedSource = classicSources.join('\n;\n');
new vm.Script(combinedSource, { filename: 'src/index.html#classic-scripts' });

// 3. Negative proof: a duplicate top-level const binding must throw SyntaxError.
const duplicateSample = `${combinedSource}\n;\nconst GENEO_SYNTHETIC_LOAD_GUARD_TOKEN = 1;\n;\nconst GENEO_SYNTHETIC_LOAD_GUARD_TOKEN = 2;\n`;
assert.throws(
    () => new vm.Script(duplicateSample, { filename: 'synthetic-duplicate.js' }),
    error => error instanceof SyntaxError && /has already been declared/.test(error.message),
    'Expected duplicate top-level const binding to throw SyntaxError'
);

// 4. Every top-level name has one owner across all local scripts (#716). The
// combined compile above misses repeated function declarations and var/function
// pairs, which the browser accepts silently: the later script wins.
const { parseAst } = require('rollup/parseAst');

function patternNames(pattern, out = [])
{
    if (!pattern) return out;
    if (pattern.type === 'Identifier') out.push(pattern.name);
    else if (pattern.type === 'ObjectPattern')
        pattern.properties.forEach(property => patternNames(property.type === 'RestElement' ? property.argument : property.value, out));
    else if (pattern.type === 'ArrayPattern') pattern.elements.forEach(element => patternNames(element, out));
    else if (pattern.type === 'AssignmentPattern') patternNames(pattern.left, out);
    else if (pattern.type === 'RestElement') patternNames(pattern.argument, out);
    return out;
}

function topLevelNames(code)
{
    return parseAst(code).body.flatMap(node =>
        node.type === 'VariableDeclaration' ? node.declarations.flatMap(declaration => patternNames(declaration.id))
            : ['FunctionDeclaration', 'ClassDeclaration'].includes(node.type) && node.id ? [node.id.name] : []);
}

function duplicateDeclarations(scripts)
{
    const owners = new Map();
    const duplicates = [];
    for (const [src, code] of scripts)
        for (const name of topLevelNames(code))
        {
            if (owners.has(name)) duplicates.push(`${name} (${owners.get(name)} and ${src})`);
            else owners.set(name, src);
        }
    return { owners, duplicates };
}

const localScripts = scriptSrcs.filter(src => !GENERATED_ASSETS.has(src))
    .map(src => [src, fs.readFileSync(path.join(srcRoot, src), 'utf8')]);
const declarations = duplicateDeclarations(localScripts);
assert.deepEqual(declarations.duplicates, [], 'Top-level names declared by more than one script or twice in one script');
assert.deepEqual(
    duplicateDeclarations([['a.js', 'function shared() {}\nvar { kept, other: [alias] } = {};'], ['b.js', 'function shared() {}\nvar alias;']]).duplicates,
    ['shared (a.js and b.js)', 'alias (a.js and b.js)'],
    'Expected repeated function and var declarations to be reported'
);

console.log(`Global load contract OK: ${cssHrefs.length} stylesheets, ${scriptSrcs.length} scripts (${classicSources.length} shared classic scripts checked, ${declarations.owners.size} top-level names with one owner each).`);
