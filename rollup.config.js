// Builds the self-contained bin/ artifact.
//
// src/ is the authoritative source tree: classic application scripts listed in
// src/index.html order. npm libraries never appear in the shell; build/
// vendor-globals.js imports them and Rollup bundles them into vendor.bundle.js.
// bin/ is the served copy and needs no node_modules/.
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, sep } from 'node:path';
import fs from 'node:fs';

import rollupPluginLicense from 'rollup-plugin-license';

import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';

const root = dirname(fileURLToPath(import.meta.url));
const sourceRoot = join(root, 'src');
const outputRoot = join(root, 'bin');
const outputVendorRoot = join(outputRoot, 'vendor');

/* ------------------------------------------------------------------ inputs */

// Emitted as separate classic scripts: they must run before the deferred
// bundle (theme, injected config) or are rewritten by the deployment workflow.
const STANDALONE_SCRIPTS = new Set(['core/theme.js', 'browser-config.js', 'build-info.js']);

// Package files used at runtime that cannot be inlined into the IIFE bundle.
const RUNTIME_ASSETS = [
    ['pdfjs-dist', 'build/pdf.min.mjs'],
    ['pdfjs-dist', 'build/pdf.worker.min.mjs'],
    ['pdfjs-dist', 'LICENSE'],
    ['maplibre-gl', 'dist/maplibre-gl.mjs'],
    ['maplibre-gl', 'dist/maplibre-gl-worker.mjs'],
    ['maplibre-gl', 'LICENSE.txt'],
    ['elkjs', 'lib/elk.bundled.js'],
    ['elkjs', 'LICENSE.md']
];

const VENDOR_CSS = ['maplibre-gl/dist/maplibre-gl.css', 'quill/dist/quill.snow.css'];

// src/index.html declares where the bundled outputs are inserted.
const VENDOR_BUNDLE_REFERENCE = 'vendor.bundle.js';

/* ------------------------------------------------------------ path rewrite */

// src/ resolves libraries through the single VENDOR_BASE declaration in
// core/runtime-config.js; the bundle serves them from bin/vendor/.
const VENDOR_BASE_DECLARATION = /const VENDOR_BASE = '\.\.\/node_modules\/';/;
const BUNDLED_VENDOR_BASE = "const VENDOR_BASE = 'vendor/';";

// The ELK worker and iframe are separate documents, so they keep their own
// file-relative reference to the copied ELK bundle.
const ELK_WRAPPERS = ['shared/elkjs/layout-worker.js', 'shared/elkjs/layout.html'];
const ELK_REFERENCE = ['../../../node_modules/', '../../vendor/'];

/* ----------------------------------------------------------- shell parsing */

// The single place that understands src/index.html, the authoritative order.
const SCRIPT_TAG = /<script\b[^>]*\bsrc="([^"]+)"/;
const STYLESHEET_TAG = /<link\b[^>]*\bhref="([^"]+\.css)"/;
const SCRIPT_SRC_ATTRIBUTE = /src="[^"]+"/;

const isApplicationScript = reference => reference.endsWith('.js')
    && reference !== VENDOR_BUNDLE_REFERENCE
    && !STANDALONE_SCRIPTS.has(reference);

function readShell()
{
    const entries = fs.readFileSync(join(sourceRoot, 'index.html'), 'utf8')
        .split(/\r?\n/)
        .map(line =>
        {
            const script = SCRIPT_TAG.exec(line);
            if (script) return { line, kind: 'script', reference: script[1] };
            const stylesheet = STYLESHEET_TAG.exec(line);
            if (stylesheet) return { line, kind: 'stylesheet', reference: stylesheet[1] };
            return { line, kind: 'markup' };
        });

    // Libraries are bundled from build/vendor-globals.js, never loaded from the
    // shell. Reject the old direct node_modules tags instead of shipping them.
    for (const entry of entries)
    {
        if (entry.reference && entry.reference.startsWith('../node_modules/'))
        {
            throw new Error('src/index.html must not reference node_modules: '
                + entry.reference + '. Import the package in build/vendor-globals.js instead.');
        }
    }

    return entries;
}

/* One pass over the shell yields both outputs: the bundled script list and the
   rewritten bin/index.html. */
function planShell(entries)
{
    const scripts = entries
        .filter(entry => entry.kind === 'script' && isApplicationScript(entry.reference))
        .map(entry => entry.reference);

    const lines = [];
    let bundleWritten = false;

    for (const entry of entries)
    {
        if (entry.kind === 'script' && entry.reference === VENDOR_BUNDLE_REFERENCE)
        {
            lines.push(entry.line);
            continue;
        }
        if (entry.kind === 'script' && STANDALONE_SCRIPTS.has(entry.reference))
        {
            lines.push(entry.line);
            continue;
        }
        if (entry.kind === 'script')
        {
            if (bundleWritten) continue;
            lines.push(entry.line.replace(SCRIPT_SRC_ATTRIBUTE, 'src="app.js"'));
            bundleWritten = true;
            continue;
        }
        lines.push(entry.line);
    }

    if (!scripts.length) throw new Error('src/index.html lists no application scripts');
    if (!bundleWritten) throw new Error('src/index.html has no place for the bundled scripts');

    return { scripts, html: lines.join('\n') };
}

/* ------------------------------------------------------------- app bundle */

// The application is not modular: 140+ classic scripts share one global scope
// and rely on sloppy-mode semantics, so they are concatenated in shell order
// instead of being parsed as modules. Only the vendor base moves.
function buildAppBundle(scripts)
{
    return scripts
        .map(file =>
        {
            const source = fs.readFileSync(join(sourceRoot, file), 'utf8').replace(/\r\n/g, '\n');
            return '/* ' + file + ' */\n' + rewriteVendorBase(source);
        })
        .join('\n\n');
}

function rewriteVendorBase(source)
{
    return source.replace(VENDOR_BASE_DECLARATION, BUNDLED_VENDOR_BASE);
}

function buildVendorCss()
{
    return VENDOR_CSS
        .map(file => fs.readFileSync(join(root, 'node_modules', file), 'utf8'))
        .join('\n');
}

/* -------------------------------------------------------------- file copy */

function copyTree(directory, destination, skip)
{
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const absolute = join(directory, entry.name);
        const name = relative(sourceRoot, absolute).split(sep).join('/');
        const target = join(destination, entry.name);

        if (entry.isDirectory())
        {
            copyTree(absolute, target, skip);
            continue;
        }
        if (skip(name)) continue;
        fs.mkdirSync(destination, { recursive: true });

        if (ELK_WRAPPERS.includes(name))
        {
            const source = fs.readFileSync(absolute, 'utf8');
            if (!source.includes(ELK_REFERENCE[0]))
                throw new Error(name + ' must reference ' + ELK_REFERENCE[0]);
            fs.writeFileSync(target, source.replaceAll(ELK_REFERENCE[0], ELK_REFERENCE[1]), 'utf8');
            continue;
        }
        fs.copyFileSync(absolute, target);
    }
}

function copyRuntimeAssets()
{
    for (const [packageName, file] of RUNTIME_ASSETS)
    {
        const destination = join(outputVendorRoot, packageName, file);
        fs.mkdirSync(dirname(destination), { recursive: true });
        fs.copyFileSync(join(root, 'node_modules', packageName, file), destination);
    }
}

/* ------------------------------------------------------------- validation */

// Fail the build instead of shipping an artifact that still needs node_modules.
function verifyOutput()
{
    const html = fs.readFileSync(join(outputRoot, 'index.html'), 'utf8');
    if (html.includes('node_modules'))
        throw new Error('bin/index.html still references node_modules');

    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g))
    {
        const reference = match[1];
        if (/^[a-z]+:/i.test(reference) || reference.startsWith('//')) continue;
        if (!fs.existsSync(join(outputRoot, reference)))
            throw new Error('bin/index.html references a missing file: ' + reference);
    }

    const app = fs.readFileSync(join(outputRoot, 'app.js'), 'utf8');
    if (app.includes("'../node_modules/'"))
        throw new Error('bin/app.js still references node_modules; VENDOR_BASE was not rewritten');
}

function geneographAppPlugin()
{
    let plan = null;

    return {
        name: 'geneograph-app',

        buildStart()
        {
            fs.rmSync(outputRoot, { recursive: true, force: true });
            plan = planShell(readShell());
        },

        writeBundle()
        {
            const bundled = new Set(plan.scripts);
            copyTree(sourceRoot, outputRoot, name => name === 'index.html'
                || (name.endsWith('.js') && !STANDALONE_SCRIPTS.has(name) && bundled.has(name)));

            copyRuntimeAssets();
            fs.writeFileSync(join(outputRoot, 'app.js'), buildAppBundle(plan.scripts), 'utf8');
            fs.writeFileSync(join(outputRoot, 'vendor.css'), buildVendorCss(), 'utf8');
            fs.writeFileSync(join(outputRoot, 'index.html'), plan.html, 'utf8');
            verifyOutput();
        }
    };
}

/* ---------------------------------------------------------------- exports */

export default {
    input: join(root, 'build', 'vendor-globals.js'),

    context: 'globalThis',

    output: {
        file: join(outputRoot, 'vendor.bundle.js'),
        format: 'iife',
        inlineDynamicImports: true,
        sourcemap: true
    },

    plugins: [
        commonjs(),

        nodeResolve({
            browser: true,
            preferBuiltins: false
        }),

        rollupPluginLicense({
            sourcemap: true,

            banner: {
                content: {
                    file: join(root, 'LICENSE.txt'),
                    encoding: 'utf-8'
                }
            },

            thirdParty: {
                includePrivate: true,
                includeSelf: true,
                multipleVersions: true,
                output: {
                    file: join(outputRoot, 'THIRD-PARTY-NOTICES.txt'),
                    encoding: 'utf-8'
                }
            }
        }),

        geneographAppPlugin()
    ]
};
