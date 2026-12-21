'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../../src/core/app-shell.js'), 'utf8');
const settings = source.slice(source.indexOf('function normalizeGlobalSettingsSection('),
    source.indexOf('function syncDiagnosticsTopbar()'));
const css = fs.readFileSync(path.join(__dirname, '../../src/core/global-settings.css'), 'utf8');
const nav = ['general', 'storage', 'diagnostics', 'about'].map(section =>
{
    const attributes = {};
    return { dataset: { globalSettingsSection: section }, attributes,
        classList: { toggle: (name, value) => { attributes[name] = value; } },
        setAttribute: (name, value) => { attributes[name] = value; },
        removeAttribute: name => { delete attributes[name]; } };
});
const panel = { innerHTML: '', scrollTop: 75 };
const root = { querySelector: selector => selector === '.global-settings-panel' ? panel : null,
    querySelectorAll: () => nav };
const i18next = require('../../node_modules/i18next');
const i18n = fs.readFileSync(path.join(__dirname, '../../src/localization/i18n.js'), 'utf8');
const resources = {};
for (const lang of fs.readdirSync(path.join(__dirname, '../../locales')))
{
    const langDirectory = path.join(__dirname, '../../locales', lang);
    if (!fs.statSync(langDirectory).isDirectory()) continue;
    resources[lang] = {};
    for (const file of fs.readdirSync(langDirectory))
        if (file.endsWith('.json'))
            resources[lang][file.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(langDirectory, file), 'utf8'));
}
const context = vm.createContext({
    assert, modalBackdrop: root, state: { globalSettingsSection: 'general', language: 'en' },
    i18next, GENEO_I18N_RESOURCES: resources,
    icon: { copy: '<svg></svg>', chevron: '', settings: '', syncoffline: '', recording: '', info: '' },
    window: { geneographTheme: { getPreference: () => 'system' } },
    geneographBuildInfo: { version: '1.6.1', shortRevision: '96219dd' },
    t: value => value, escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;'),
    geneographLandingUrl: value => 'https://geneograph.com/' + (value || ''),
    diagnosticsSettingsMarkup: () => '<h3 id="globalSettingsPanelTitle">Diagnostics</h3>',
    bindDiagnosticsSettings: () => {}
});
vm.runInContext(i18n + settings + '\n' + [
    "const general = renderGlobalSettingsPanel('general');",
    "assert.match(general, /Appearance/);",
    "assert.match(general, /Regional preferences/);",
    "assert.match(general, /Product tour/);",
    "assert.match(general, /data-global-settings-tour/);",
    "assert.doesNotMatch(general, /globalStartupPreview|Time zone/);",
    "const about = renderGlobalSettingsPanel('about');",
    "assert.match(about, /Application/);",
    "assert.match(about, /Legal &amp; credits/);",
    "assert.match(about, /1.6.1-96219dd/);",
    "assert.match(about, /https:\\/\\/www.geoapify.com\\//);",
    "assert.doesNotMatch(about, /Product tour|Help center|Contact us/);",
    "assert.equal((renderGlobalSettingsNav().match(/data-global-settings-section=/g) || []).length, 4);",
    "assert.match(renderGlobalSettingsNav(), /data-settings-nav-toggle aria-expanded=\"false\"[^]*?nav-label\">General</);",
    "assert.match(renderGlobalSettingsPanel('storage'), /not available/);",
    "assert.match(renderGlobalSettingsPanel('diagnostics'), /Diagnostics/);",
    "selectGlobalSettingsSection('about');",
    "assert.equal(state.globalSettingsSection, 'about');",
    "assert.equal(modalBackdrop.querySelector('.global-settings-panel').scrollTop, 0);",
    "modalBackdrop.querySelector('.global-settings-panel').scrollTop = 42;",
    "selectGlobalSettingsSection('about', true);",
    "assert.equal(modalBackdrop.querySelector('.global-settings-panel').scrollTop, 42);",
    "selectGlobalSettingsSection('about');",
    "assert.equal(modalBackdrop.querySelector('.global-settings-panel').scrollTop, 42);",
    "selectGlobalSettingsSection('unknown');",
    "assert.equal(state.globalSettingsSection, 'general');"
].join('\n'), context);
assert.equal(nav[0].attributes['aria-current'], 'true');
assert.equal(nav[3].attributes['aria-current'], undefined);
assert.match(css, /\.global-settings-panel\s*\{[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/s);
assert.match(css, /#modalBackdrop > \.modal\.global-settings-modal > \.modal-body\s*\{[^}]*overflow:\s*hidden;/s);
assert.match(css, /@media \(max-height: 360px\), \(max-width: 900px\) and \(max-height: 480px\)/);
console.log('Global settings markup, section navigation and scroll ownership checks passed.');

assert.match(css, /\.global-settings-nav-button\s*\{[^}]*font-weight:\s*600;/s);
assert.match(css, /\.global-settings-group > h4\s*\{[^}]*font-size:\s*14px;/s);
assert.match(css, /\.global-settings-section\s*\{[^}]*border-radius:\s*var\(--radius-[\w-]+\);[^}]*background:\s*var\(--surface-[\w-]+\);/s);
assert.match(css, /\.global-settings-group \.global-settings-select-shell\s*\{[^}]*width:\s*max-content;/s);
assert.match(css, /\.global-settings-group \.global-settings-select-shell\s*\{[^}]*width:\s*100%;/s);
assert.match(css, /\.global-settings-row > div:only-child\s*\{\s*grid-column:\s*1 \/ -1;/s);
assert.match(css, /\.global-settings-modal > \.modal-header\s*\{\s*padding:\s*var\(--space-4\) var\(--space-6\);/s);
assert.match(css, /\.global-settings-modal > \.modal-footer\s*\{\s*padding:\s*var\(--space-3\) var\(--space-6\) var\(--space-4\);/s);
assert.match(css, /\.diagnostics-settings \.global-settings-select-shell\s*\{\s*width:\s*185px;/s);
console.log('Global settings visual polish contracts passed.');
