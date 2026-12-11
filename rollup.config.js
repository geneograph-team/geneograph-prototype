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
import terser from '@rollup/plugin-terser';
import { minify } from 'terser';

const root = dirname(fileURLToPath(import.meta.url));
const sourceRoot = join(root, 'src');
const localesRoot = join(root, 'locales');
const outputRoot = join(root, 'bin');
const outputVendorRoot = join(outputRoot, 'vendor');
const supplementalNoticesRoot = join(root, 'build', 'supplemental-notices');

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

const SUPPLEMENTAL_COPY_ASSETS = [
    [join(supplementalNoticesRoot, 'maplibre-gl-BUNDLED-NOTICES.txt'), join('maplibre-gl', 'BUNDLED-NOTICES.txt')]
];

const VENDOR_CSS = ['maplibre-gl/dist/maplibre-gl.css', 'quill/dist/quill.snow.css'];

// src/index.html declares where the bundled outputs are inserted.
const VENDOR_BUNDLE_REFERENCE = 'vendor.bundle.js';

const SUPPLEMENTAL_NOTICES_MARKER = 'Supplemental notices for copied runtime assets and precompiled headers';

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
const SCRIPT_TAG = /<script\b[^>]*\bsrc="([^"]+)"/i;
const STYLESHEET_TAG = /<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+\.css)"|<link\b[^>]*\bhref="([^"]+\.css)"[^>]*\brel="stylesheet"/i;
const ANY_SCRIPT_TAG = /<script\b[^>]*>/gi;
const ANY_LINK_TAG = /<link\b[^>]*>/gi;
const UNCLOSED_TAG = /<(?:script|link)\b(?![^>]*>)/i;
const SCRIPT_SRC_ATTRIBUTE = /src="[^"]+"/;

const isApplicationScript = reference => reference.endsWith('.js')
    && reference !== VENDOR_BUNDLE_REFERENCE
    && !STANDALONE_SCRIPTS.has(reference);

function stripHtmlCommentsByLine(rawLines)
{
    let inComment = false;
    return rawLines.map(line =>
    {
        let out = '';
        let cursor = 0;
        while (cursor < line.length)
        {
            if (inComment)
            {
                const end = line.indexOf('-->', cursor);
                if (end < 0) { cursor = line.length; break; }
                inComment = false;
                cursor = end + 3;
                continue;
            }
            const start = line.indexOf('<!--', cursor);
            if (start < 0)
            {
                out += line.slice(cursor);
                break;
            }
            out += line.slice(cursor, start);
            inComment = true;
            cursor = start + 4;
        }
        return out;
    });
}

function readShell()
{
    const rawLines = fs.readFileSync(join(sourceRoot, 'index.html'), 'utf8').split(/\r?\n/);
    const strippedLines = stripHtmlCommentsByLine(rawLines);
    const entries = rawLines.map((line, index) =>
    {
        const lineNumber = index + 1;
        const clean = strippedLines[index];
        if (UNCLOSED_TAG.test(clean))
        {
            throw new Error(`Unsupported multiline <script> or <link> tag at src/index.html:${lineNumber}. Keep each tag on one line.`);
        }
        const scriptCount = [...clean.matchAll(ANY_SCRIPT_TAG)].length;
        const linkCount = [...clean.matchAll(ANY_LINK_TAG)].length;
        if (scriptCount + linkCount > 1)
        {
            throw new Error(`Unsupported multiple <script> or <link> tags on one line at src/index.html:${lineNumber}.`);
        }
        if (clean.includes('node_modules'))
        {
            throw new Error(`src/index.html:${lineNumber} must not reference node_modules. Import the package in build/vendor-globals.js instead.`);
        }
        const script = SCRIPT_TAG.exec(clean);
        if (script) return { line, lineNumber, kind: 'script', reference: script[1] };
        const stylesheet = STYLESHEET_TAG.exec(clean);
        if (stylesheet) return { line, lineNumber, kind: 'stylesheet', reference: stylesheet[1] || stylesheet[2] };
        return { line, lineNumber, kind: 'markup' };
    });

    return entries;
}

/* One pass over the shell yields both outputs: the bundled script list and the
   rewritten bin/index.html. */
function planShell(entries)
{
    const scripts = [];
    const seenScripts = new Set();
    let vendorBundleSeen = false;

    for (const entry of entries)
    {
        if (entry.kind !== 'script') continue;
        if (entry.reference === VENDOR_BUNDLE_REFERENCE)
        {
            if (vendorBundleSeen)
                throw new Error(`Duplicate ${VENDOR_BUNDLE_REFERENCE} tag at src/index.html:${entry.lineNumber}`);
            vendorBundleSeen = true;
            continue;
        }
        if (!isApplicationScript(entry.reference)) continue;
        if (seenScripts.has(entry.reference))
            throw new Error(`Duplicate application script reference at src/index.html:${entry.lineNumber}: ${entry.reference}`);
        seenScripts.add(entry.reference);
        scripts.push(entry.reference);
    }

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

    if (!vendorBundleSeen) throw new Error(`src/index.html does not declare ${VENDOR_BUNDLE_REFERENCE}`);
    if (!scripts.length) throw new Error('src/index.html lists no application scripts');
    if (!bundleWritten) throw new Error('src/index.html has no place for the bundled scripts');

    return { scripts, html: lines.join('\n') };
}

/* ------------------------------------------------------------- app bundle */

// The application is not modular: 140+ classic scripts share one global scope
// and rely on sloppy-mode semantics, so they are concatenated in shell order
// instead of being parsed as modules. Only the vendor base moves.
function readAppSources(scripts)
{
    return Object.fromEntries(scripts.map(file =>
        ['src/' + file, rewriteVendorBase(fs.readFileSync(join(sourceRoot, file), 'utf8').replace(/\r\n/g, '\n'))]));
}

// Readable concatenation for watch mode, which rebuilds on every edit.
function concatenateAppBundle(sources)
{
    return Object.entries(sources).map(([file, source]) => '/* ' + file + ' */\n' + source).join('\n\n');
}

// Published builds minify the concatenation and map it back to src/. Top-level
// names stay unmangled because every script shares them; function and class
// names are kept so stack traces stay readable without the map.
async function minifyAppBundle(sources)
{
    const result = await minify(sources, {
        module: false,
        toplevel: false,
        keep_classnames: true,
        keep_fnames: true,
        format: { comments: 'some' },
        sourceMap: { filename: 'app.js', url: 'app.js.map', includeSources: true }
    });
    return { code: result.code, map: result.map };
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

/* ----------------------------------------------------- supplemental notices */

function readPackageMeta(packageName)
{
    return JSON.parse(fs.readFileSync(join(root, 'node_modules', packageName, 'package.json'), 'utf8'));
}

function formatLicenseBlock(packageName, licenseFile, extraNoticeText = '')
{
    const meta = readPackageMeta(packageName);
    const licenseText = fs.readFileSync(join(root, 'node_modules', packageName, licenseFile), 'utf8').trim();
    const lines = [
        `Name: ${meta.name}`,
        `Version: ${meta.version}`,
        `License: ${meta.license || 'See license text'}`,
        `Homepage: ${meta.homepage || ''}`,
        'License Text:',
        '===',
        '',
        licenseText
    ];
    if (extraNoticeText.trim())
    {
        lines.push('', `Bundled dependencies in ${meta.name}:`, '===', '', extraNoticeText.trim());
    }
    return lines.join('\n');
}

function buildGeneographBoardFont()
{
    const directory = join(sourceRoot, 'assets', 'geneograph-board-font');
    const assets = ['medium', 'semibold', 'date', 'bold', 'extrabold'].map(name => ({
        data: JSON.parse(fs.readFileSync(join(directory, name + '.json'), 'utf8')),
        image: 'data:image/png;base64,' + fs.readFileSync(join(directory, name + '.png')).toString('base64')
    }));
    return 'globalThis.geneoBoardFontAssets = ' + JSON.stringify(assets) + ';\n';
}

function buildSupplementalNotices()
{
    const maplibreBundled = fs.readFileSync(join(supplementalNoticesRoot, 'maplibre-gl-BUNDLED-NOTICES.txt'), 'utf8');
    const quillHeader = fs.readFileSync(join(supplementalNoticesRoot, 'quill-header-NOTICE.txt'), 'utf8').trim();

    const blocks = [
        '--------------------------------------------------------------------------------',
        SUPPLEMENTAL_NOTICES_MARKER,
        '--------------------------------------------------------------------------------',
        formatLicenseBlock('maplibre-gl', 'LICENSE.txt', maplibreBundled),
        formatLicenseBlock('pdfjs-dist', 'LICENSE'),
        formatLicenseBlock('elkjs', 'LICENSE.md'),
        'Geneograph Board MSDF atlases derived from Inter 4.1 (https://github.com/rsms/inter).\n\n'
            + fs.readFileSync(join(sourceRoot, 'assets', 'geneograph-board-font', 'OFL.txt'), 'utf8').trim(),
        [
            'Name: quill-upstream-header',
            'Version: 2.0.3',
            'License: BSD-3-Clause',
            'Upstream copyright notice preserved from precompiled Quill distribution:',
            '===',
            '',
            quillHeader
        ].join('\n')
    ];

    return blocks.join('\n\n---\n\n') + '\n';
}

/* -------------------------------------------------------------- file copy */

function toPosixRelative(baseDir, absolutePath)
{
    return relative(baseDir, absolutePath).split(sep).join('/');
}

function watchTree(context, directory)
{
    if (!fs.existsSync(directory)) return;
    context.addWatchFile(directory);
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const absolute = join(directory, entry.name);
        if (entry.isDirectory()) watchTree(context, absolute);
        else context.addWatchFile(absolute);
    }
}

function copyTree(directory, destination, skip, writtenPaths)
{
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const absolute = join(directory, entry.name);
        const name = toPosixRelative(sourceRoot, absolute);
        const target = join(destination, entry.name);

        if (entry.isDirectory())
        {
            copyTree(absolute, target, skip, writtenPaths);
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
        }
        else
        {
            fs.copyFileSync(absolute, target);
        }
        writtenPaths.add(toPosixRelative(outputRoot, target));
    }
}

function copyRuntimeAssets(writtenPaths)
{
    for (const [packageName, file] of RUNTIME_ASSETS)
    {
        const destination = join(outputVendorRoot, packageName, file);
        fs.mkdirSync(dirname(destination), { recursive: true });
        fs.copyFileSync(join(root, 'node_modules', packageName, file), destination);
        writtenPaths.add(toPosixRelative(outputRoot, destination));
    }
    for (const [sourceFile, relDest] of SUPPLEMENTAL_COPY_ASSETS)
    {
        const destination = join(outputVendorRoot, relDest);
        fs.mkdirSync(dirname(destination), { recursive: true });
        fs.copyFileSync(sourceFile, destination);
        writtenPaths.add(toPosixRelative(outputRoot, destination));
    }
}

function pruneStaleOutput(directory, writtenPaths)
{
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
    {
        const absolute = join(directory, entry.name);
        if (entry.isDirectory())
        {
            pruneStaleOutput(absolute, writtenPaths);
            if (!fs.readdirSync(absolute).length) fs.rmdirSync(absolute);
            continue;
        }
        const rel = toPosixRelative(outputRoot, absolute);
        if (!writtenPaths.has(rel)) fs.unlinkSync(absolute);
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

    const rootLicense = fs.readFileSync(join(root, 'LICENSE.txt'));
    const sourceLicense = fs.readFileSync(join(sourceRoot, 'LICENSE.txt'));
    const builtLicense = fs.readFileSync(join(outputRoot, 'LICENSE.txt'));
    if (Buffer.compare(rootLicense, sourceLicense) !== 0 || Buffer.compare(rootLicense, builtLicense) !== 0)
        throw new Error('LICENSE.txt mismatch across root, src/, and bin/');

    const notices = fs.readFileSync(join(outputRoot, 'THIRD-PARTY-NOTICES.txt'), 'utf8');
    const pkg = JSON.parse(fs.readFileSync(join(root, 'package.json'), 'utf8'));
    for (const depName of Object.keys(pkg.dependencies || {}))
    {
        if (!notices.includes(`Name: ${depName}`))
            throw new Error(`bin/THIRD-PARTY-NOTICES.txt is missing notice for dependency: ${depName}`);
    }
}

function geneographAppPlugin()
{
    let plan = null;

    return {
        name: 'geneograph-app',

        buildStart()
        {
            if (!this.meta.watchMode)
                fs.rmSync(outputRoot, { recursive: true, force: true });

            watchTree(this, sourceRoot);
            if (fs.existsSync(localesRoot)) watchTree(this, localesRoot);
            watchTree(this, supplementalNoticesRoot);
            this.addWatchFile(join(root, 'LICENSE.txt'));
            this.addWatchFile(join(root, 'package.json'));
            for (const css of VENDOR_CSS)
                this.addWatchFile(join(root, 'node_modules', css));

            plan = planShell(readShell());
        },

        async writeBundle(_options, bundle)
        {
            const writtenPaths = new Set([...Object.keys(bundle), 'THIRD-PARTY-NOTICES.txt']);
            const bundled = new Set(plan.scripts);
            copyTree(
                sourceRoot,
                outputRoot,
                name => name === 'index.html' || name.startsWith('assets/geneograph-board-font/') || (name.endsWith('.js') && !STANDALONE_SCRIPTS.has(name) && bundled.has(name)),
                writtenPaths
            );

            copyRuntimeAssets(writtenPaths);

            const writeOutputFile = (name, contents) =>
            {
                fs.writeFileSync(join(outputRoot, name), contents, 'utf8');
                writtenPaths.add(name);
            };
            const appSources = readAppSources(plan.scripts);
            if (this.meta.watchMode) writeOutputFile('app.js', concatenateAppBundle(appSources));
            else
            {
                const app = await minifyAppBundle(appSources);
                writeOutputFile('app.js', app.code);
                writeOutputFile('app.js.map', app.map);
            }
            writeOutputFile('assets/geneograph-board-font.js', buildGeneographBoardFont());
            writeOutputFile('vendor.css', buildVendorCss());
            writeOutputFile('index.html', plan.html);

            const noticesPath = join(outputRoot, 'THIRD-PARTY-NOTICES.txt');
            const existingNotices = fs.existsSync(noticesPath) ? fs.readFileSync(noticesPath, 'utf8') : '';
            const markerIndex = existingNotices.indexOf(SUPPLEMENTAL_NOTICES_MARKER);
            const baseNotices = markerIndex >= 0
                ? existingNotices.slice(0, markerIndex).replace(/\n*-+\s*$/, '').trimEnd()
                : existingNotices.trimEnd();
            writeOutputFile('THIRD-PARTY-NOTICES.txt', `${baseNotices}\n\n${buildSupplementalNotices()}`);

            if (this.meta.watchMode)
                pruneStaleOutput(outputRoot, writtenPaths);

            verifyOutput();
        }
    };
}

function i18nResourcesPlugin()
{
    const virtualId = 'virtual:geneo-i18n-resources';
    const resolvedId = '\0' + virtualId;
    return {
        name: 'geneograph-i18n-resources',
        resolveId(id)
        {
            return id === virtualId ? resolvedId : null;
        },
        load(id)
        {
            if (id !== resolvedId) return null;
            const resources = {};
            if (fs.existsSync(localesRoot))
            {
                const languages = fs.readdirSync(localesRoot, { withFileTypes: true })
                    .filter(entry => entry.isDirectory())
                    .map(entry => entry.name)
                    .sort();
                for (const lang of languages)
                {
                    const langDir = join(localesRoot, lang);
                    const namespaces = fs.readdirSync(langDir, { withFileTypes: true })
                        .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
                        .map(entry => entry.name)
                        .sort();
                    resources[lang] = {};
                    for (const file of namespaces)
                    {
                        const fullPath = join(langDir, file);
                        this.addWatchFile(fullPath);
                        const ns = file.slice(0, -5);
                        resources[lang][ns] = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                    }
                }
            }
            return `export default ${JSON.stringify(resources)};`;
        }
    };
}

/* ---------------------------------------------------------------- exports */

export default {
    input: join(root, 'build', 'vendor-globals.js'),

    context: 'globalThis',

    // An ES module, so dynamic imports in the entry become separate chunks that
    // load on first use. The shell loads it as a module script, which runs in
    // document order with the deferred application scripts.
    output: {
        dir: outputRoot,
        format: 'es',
        entryFileNames: 'vendor.bundle.js',
        chunkFileNames: 'vendor/chunks/[name]-[hash].js',
        sourcemap: true
    },

    plugins: [
        i18nResourcesPlugin(),

        commonjs(),

        nodeResolve({
            browser: true,
            preferBuiltins: false
        }),

        terser({
            format: {
                comments: false
            }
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
