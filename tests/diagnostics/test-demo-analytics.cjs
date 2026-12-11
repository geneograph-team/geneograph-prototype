'use strict';

// Hosted-demo analytics: Cloudflare page-load counting and PostHog usage
// events with heatmaps load on https://demo.geneograph.com only, after startup,
// never when the address or referrer carries a query string or fragment. Only
// listed events with listed property values are sent, without cookies or
// browser storage, and every URL PostHog sends is stripped of parameters.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/core/analytics.js'), 'utf8');
const POSTHOG_TOKEN = 'phc_zqJxVLeQ6vV95F4r7aZbgNYUHcUag5A2bsjrnCEvoaTR';

function load(href, { referrer = '', failLoad = false } = {})
{
    const appended = [];
    const inits = [];
    let loads = 0;
    // The bundled posthog-js chunk, as build/vendor-globals.js exposes it.
    const loadPostHog = () =>
    {
        loads += 1;
        if (failLoad) return Promise.reject(new Error('chunk blocked'));
        return Promise.resolve({ init: (token, config) => inits.push({ token, config }) });
    };
    const listeners = [];
    const document = {
        referrer,
        head: { append: element => appended.push(element) },
        createElement: tag =>
        {
            const attributes = {};
            const elementListeners = {};
            return {
                tag,
                attributes,
                elementListeners,
                setAttribute: (name, value) => { attributes[name] = value; },
                addEventListener: (type, listener) => { elementListeners[type] = listener; }
            };
        },
        addEventListener: (type, listener, options) => listeners.push({ type, listener, options })
    };
    const window = {};
    const context = vm.createContext({ URL, Promise, document, window, loadPostHog, location: new URL(href) });
    vm.runInContext(source, context);

    // Nothing loads while the deferred scripts are still running.
    assert.equal(appended.length, 0, href);
    assert.equal(listeners.length, 1, href);
    assert.equal(listeners[0].type, 'DOMContentLoaded');
    assert.equal(listeners[0].options?.once, true);
    return {
        context,
        window,
        appended,
        inits,
        loads: () => loads,
        // Starts analytics and lets the chunk promise settle.
        start: async () =>
        {
            listeners[0].listener();
            await new Promise(resolve => setImmediate(resolve));
        },
        state: () => vm.runInContext('usageAnalytics', context)
    };
}

function fakeClient()
{
    const captured = [];
    return { captured, capture: (name, properties) => captured.push([name, properties]) };
}

const plain = value => JSON.parse(JSON.stringify(value));

async function main()
{

/* ------------------------------------------------------------ origin gate */

// The hosted demo entry loads the Cloudflare beacon and initializes the
// bundled PostHog SDK once; no PostHog script is fetched from another host.
for (const href of ['https://demo.geneograph.com/', 'https://demo.geneograph.com/index.html'])
{
    const page = load(href);
    await page.start();
    const [beacon, ...rest] = page.appended;
    assert.equal(rest.length, 0);
    assert.equal(beacon.src, 'https://static.cloudflareinsights.com/beacon.min.js');
    assert.equal(beacon.async, true);
    assert.equal(beacon.referrerPolicy, 'origin');
    assert.deepEqual(JSON.parse(beacon.attributes['data-cf-beacon']), { token: '541d195b6737412b938942ad6b8ab8ec', spa: false });
    assert.equal(page.loads(), 1);
    assert.equal(page.inits.length, 1);
    assert.equal(page.inits[0].token, POSTHOG_TOKEN);
    assert.equal(page.inits[0].config.api_host, 'https://eu.i.posthog.com');
    assert.equal(page.window.posthog, undefined);
}
assert.doesNotMatch(source, /eu-assets|array\.js/i);

// Landing and search-engine referrers without parameters are counted.
for (const referrer of ['https://geneograph.com/', 'https://geneograph.com/ru/about/', 'https://www.google.com/'])
{
    const page = load('https://demo.geneograph.com/', { referrer });
    await page.start();
    assert.equal(page.appended.length, 1, referrer);
    assert.equal(page.inits.length, 1, referrer);
}

// Other hosts, local and test builds, addresses with parameters or other paths,
// and referrers with parameters, credentials or other schemes load nothing,
// never fetch or initialize PostHog and send no usage event.
const blocked = [
    ...[
        'https://geneograph-team.github.io/geneograph-prototype/',
        'http://demo.geneograph.com/',
        'https://demo.geneograph.com:8443/',
        'https://www.demo.geneograph.com/',
        'http://127.0.0.1:8000/',
        'http://localhost:8000/',
        'file:///E:/geneograph-prototype/bin/index.html',
        'https://demo.geneograph.com/?lang=ru',
        'https://demo.geneograph.com/?lang=xx',
        'https://demo.geneograph.com/?q=Whiskerfield',
        'https://demo.geneograph.com/#person',
        'https://demo.geneograph.com/other.html',
        'https://demo.geneograph.com/vendor/'
    ].map(href => ({ href, referrer: '' })),
    ...[
        'https://geneograph.com/?utm_source=mail',
        'https://geneograph.com/legal/#privacy',
        'https://user:secret@example.com/',
        'file:///C:/Users/notes.html',
        'not a url'
    ].map(referrer => ({ href: 'https://demo.geneograph.com/', referrer }))
];
for (const { href, referrer } of blocked)
{
    const page = load(href, { referrer });
    page.context.trackUsageEvent('sample_project_opened');
    await page.start();
    assert.equal(page.appended.length, 0, href + ' ' + referrer);
    assert.equal(page.loads(), 0);
    assert.equal(page.inits.length, 0);
    assert.equal(page.state().status, 'off');
    assert.equal(page.state().queue.length, 0);
    assert.equal(page.context.trackUsageEvent('demo_opened'), false);
}

/* ----------------------------------------------------- PostHog settings */

{
    const page = load('https://demo.geneograph.com/');
    await page.start();
    const config = page.inits[0].config;
    const expected = {
        api_host: 'https://eu.i.posthog.com',
        cookieless_mode: 'always',
        persistence: 'memory',
        person_profiles: 'never',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        enable_heatmaps: true,
        capture_dead_clicks: false,
        capture_exceptions: false,
        capture_performance: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        disable_capture_url_hashes: true,
        save_campaign_params: false,
        mask_all_text: true,
        mask_all_element_attributes: true
    };
    for (const [key, value] of Object.entries(expected)) assert.equal(config[key], value, key);
    assert.deepEqual(Object.keys(config).sort(), [...Object.keys(expected), 'before_send', 'loaded'].sort());
    assert.equal(config.before_send, page.context.sanitizePostHogEvent);

    // Events raised before the SDK loads are sent once it has, after demo_opened.
    page.context.trackUsageEvent('view_switched', { view: 'people' });
    const client = fakeClient();
    config.loaded(client);
    assert.deepEqual(plain(client.captured), [['demo_opened', {}], ['view_switched', { view: 'people' }]]);
    page.context.trackUsageEvent('language_changed', { language: 'ru' });
    assert.deepEqual(plain(client.captured.at(-1)), ['language_changed', { language: 'ru' }]);
}

// A PostHog chunk that fails to load stops usage events.
{
    const page = load('https://demo.geneograph.com/', { failLoad: true });
    await page.start();
    assert.equal(page.loads(), 1);
    assert.equal(page.state().status, 'off');
    assert.equal(page.state().queue.length, 0);
    assert.equal(page.context.trackUsageEvent('demo_opened'), false);
}

/* ------------------------------------------------- event and property list */

{
    const page = load('https://demo.geneograph.com/');
    await page.start();
    const client = fakeClient();
    page.inits[0].config.loaded(client);
    client.captured.length = 0;
    const track = page.context.trackUsageEvent;

    for (const [name, properties] of [
        ['demo_opened', {}],
        ['sample_project_opened', undefined],
        ['view_switched', { view: 'family_tree' }],
        ['file_imported', { format: 'gedcom' }],
        ['file_imported', { format: 'ggboard' }],
        ['board_exported', { format: 'png' }],
        ['language_changed', { language: 'uk' }],
        ['error_shown', { code: 'gedcom_import_failed' }]
    ])
    {
        assert.equal(track(name, properties), true, name);
    }

    for (const [name, properties] of [
        ['unknown_event', {}],
        ['toString', {}],
        ['$pageview', {}],
        ['$autocapture', {}],
        ['demo_opened', { name: 'Silver Whiskerfield' }],
        ['view_switched', {}],
        ['view_switched', { view: 'Silver Whiskerfield' }],
        ['view_switched', { view: 'people', search: 'Luna' }],
        ['file_imported', { format: 'gedcom', fileName: 'tree.ged' }],
        ['file_imported', { format: 'csv' }],
        ['language_changed', { language: 'de' }],
        ['error_shown', { code: 'Cannot read line 12: Luna Purrington' }],
        ['error_shown', { code: ['gedcom_import_failed'] }],
        ['error_shown', null],
        ['error_shown', ['gedcom_import_failed']]
    ])
    {
        assert.equal(track(name, properties), false, name + ' ' + JSON.stringify(properties));
    }
    assert.equal(client.captured.length, 8);
}

// Shell renders send the sample-project opening and view changes, never the project ID.
{
    const page = load('https://demo.geneograph.com/');
    await page.start();
    const client = fakeClient();
    page.inits[0].config.loaded(client);
    client.captured.length = 0;
    const view = page.context.trackUsageView;
    view(null, 'Projects', false);
    view('p1', 'Projects', true);
    view('p1', 'Projects', true);
    view('p1', 'Family Tree', true);
    view('p1', 'Family Tree', true);
    view(null, 'Projects', false);
    view('project-own', 'People', false);
    view('project-own', 'Unknown module', false);
    view('p1', 'Places', true);
    assert.deepEqual(plain(client.captured), [
        ['sample_project_opened', {}],
        ['view_switched', { view: 'projects' }],
        ['view_switched', { view: 'family_tree' }],
        ['view_switched', { view: 'people' }],
        ['sample_project_opened', {}],
        ['view_switched', { view: 'places' }]
    ]);
}

/* ------------------------------------------------------ sanitised payloads */

{
    const page = load('https://demo.geneograph.com/');
    const sanitize = page.context.sanitizePostHogEvent;

    // PostHog's own events other than heatmaps are dropped.
    for (const event of ['$pageview', '$pageleave', '$autocapture', '$rageclick', '$dead_click', '$exception',
        '$web_vitals', '$snapshot', '$identify', '$set', '$opt_in', '$$client_ingestion_warning', 'survey shown'])
    {
        assert.equal(sanitize({ event, properties: { $current_url: 'https://demo.geneograph.com/' } }), null, event);
    }

    const event = sanitize({
        uuid: 'id',
        event: 'view_switched',
        properties: {
            view: 'people',
            distinct_id: '$posthog_cookieless',
            $cookieless_mode: true,
            $current_url: 'https://demo.geneograph.com/?q=Luna#person-silver',
            $referrer: 'https://user:secret@geneograph.com/legal/?utm_source=mail#privacy',
            $initial_referrer: 'https://www.google.com/search?q=Whiskerfield',
            $session_entry_url: 'http://demo.geneograph.com/index.html?lang=ru',
            $other_scheme: 'file:///C:/Users/notes.html',
            $host: 'demo.geneograph.com',
            $pathname: '/',
            $timezone: 'Europe/Berlin'
        },
        $set: { name: 'Silver' },
        $set_once: { $initial_current_url: 'https://demo.geneograph.com/?q=Luna' }
    });
    assert.deepEqual(plain(event), {
        uuid: 'id',
        event: 'view_switched',
        properties: {
            view: 'people',
            distinct_id: '$posthog_cookieless',
            $cookieless_mode: true,
            $current_url: 'https://demo.geneograph.com/',
            $referrer: 'https://geneograph.com/legal/',
            $initial_referrer: 'https://www.google.com/search',
            $session_entry_url: 'http://demo.geneograph.com/index.html',
            $host: 'demo.geneograph.com',
            $pathname: '/',
            $timezone: 'Europe/Berlin'
        }
    });

    // Heatmap points keep coordinates, the fixed-position flag and the type only,
    // under parameter-free URLs.
    const heatmap = sanitize({
        event: '$$heatmap',
        properties: {
            $current_url: 'https://demo.geneograph.com/#tree',
            $heatmap_data: {
                'https://demo.geneograph.com/?q=Luna': [
                    { x: 10, y: 20, target_fixed: false, type: 'click', text: 'Silver Whiskerfield', value: 'typed', attr__href: '/x' }
                ],
                'https://demo.geneograph.com/#person-silver': [
                    { x: 5, y: 6, target_fixed: true, type: 'mousemove' },
                    { x: 'Luna', y: 1, type: 'click' },
                    { x: 1, y: 2, type: 'keypress' }
                ],
                'file:///C:/notes.html': [{ x: 1, y: 1, type: 'click' }]
            }
        }
    });
    assert.deepEqual(plain(heatmap.properties), {
        $current_url: 'https://demo.geneograph.com/',
        $heatmap_data: {
            'https://demo.geneograph.com/': [
                { x: 10, y: 20, target_fixed: false, type: 'click' },
                { x: 5, y: 6, target_fixed: true, type: 'mousemove' }
            ]
        }
    });
    assert.equal(sanitize({ event: '$$heatmap', properties: { $heatmap_data: { 'file:///x': [{ x: 1, y: 1, type: 'click' }] } } }), null);
}

/* ------------------------------------------------------------- call sites */

// Every call site names a listed event literally, and the language values
// match the interface languages.
{
    const page = load('https://demo.geneograph.com/');
    const events = vm.runInContext('USAGE_EVENTS', page.context);
    const files = [];
    const walk = directory =>
    {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true }))
        {
            const absolute = path.join(directory, entry.name);
            if (entry.isDirectory()) walk(absolute);
            else if (entry.name.endsWith('.js')) files.push(absolute);
        }
    };
    walk(path.join(root, 'src'));
    const names = new Set();
    for (const file of files)
    {
        const text = fs.readFileSync(file, 'utf8');
        for (const match of text.matchAll(/trackUsageEvent\(\s*'([^']+)'/g)) names.add(match[1]);
        assert.doesNotMatch(text, /(?<!function )trackUsageEvent\(\s*[^'\s]/, path.relative(root, file));
    }
    assert.deepEqual([...names].sort(), Object.keys(events).filter(name => name !== 'demo_opened').sort());

    const languages = fs.readFileSync(path.join(root, 'src/localization/i18n.js'), 'utf8')
        .match(/GENEO_I18N_LANGUAGE_CONFIG = Object\.freeze\(\[([\s\S]*?)\]\);/)[1]
        .match(/code: '([a-z-]+)'/g).map(code => code.slice(7, -1));
    assert.deepEqual([...events.language_changed.language], languages);
}

}

main().then(() => console.log('Demo analytics checks passed.'), error =>
{
    console.error(error);
    process.exitCode = 1;
});
