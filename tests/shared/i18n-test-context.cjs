/* Shared test setup (not a standalone test): installs the real i18next adapter,
 * EN/RU JSON catalogs and sample-content provenance into a vm context, so suites
 * that load migrated owners exercise actual semantic keys and the real authored-
 * content boundary instead of stubs. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');

function loadI18nResources()
{
    const localesRoot = path.join(root, 'locales');
    const resources = {};
    for (const lang of fs.readdirSync(localesRoot))
    {
        const dir = path.join(localesRoot, lang);
        if (!fs.statSync(dir).isDirectory()) continue;
        resources[lang] = {};
        for (const file of fs.readdirSync(dir))
        {
            if (file.endsWith('.json'))
                resources[lang][file.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
        }
    }
    return resources;
}

// Runs src/localization/i18n.js and sample-provenance.js inside the context. The
// context supplies `state`, `sampleData` and `currentProjectId` as the app does;
// records never registered by a seed script are treated as authored content.
// Pass { provenance: false } when the suite supplies its own provenance doubles.
function installI18n(context, { provenance = true } = {})
{
    context.i18next = require(path.join(root, 'node_modules/i18next'));
    context.GENEO_I18N_RESOURCES = loadI18nResources();
    context.globalThis = context;
    const files = provenance ? ['src/localization/i18n.js', 'src/localization/sample-provenance.js'] : ['src/localization/i18n.js'];
    for (const file of files)
    {
        const filename = path.join(root, file);
        vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
    }
    return context;
}

module.exports = { installI18n, loadI18nResources };
