// Analytics for the hosted demo at https://demo.geneograph.com only. Other
// origins, local servers and test builds send nothing.
//
// Cloudflare Web Analytics counts page loads. PostHog (EU Cloud) receives the
// short list of named usage events in USAGE_EVENTS and heatmap points
// (pointer positions only). Both run without cookies or browser storage, and
// no name, note, place, file content, search text or other entered value is
// ever sent: every event property comes from a fixed list of values.
//
// Both start on DOMContentLoaded, after initialLanguage() has removed ?lang=
// from the address. A page that still has a query string or fragment, or a
// referrer carrying one, loads neither, so typed or shared parameters never
// reach them; PostHog URLs are stripped of parameters again before sending.

const DEMO_ANALYTICS_ORIGIN = 'https://demo.geneograph.com';
const CLOUDFLARE_ANALYTICS_TOKEN = '541d195b6737412b938942ad6b8ab8ec';
// Write-only public project token, meant to be visible in browser code.
const POSTHOG_PROJECT_TOKEN = 'phc_zqJxVLeQ6vV95F4r7aZbgNYUHcUag5A2bsjrnCEvoaTR';
const POSTHOG_API_HOST = 'https://eu.i.posthog.com';
const POSTHOG_SCRIPT_URL = 'https://eu-assets.i.posthog.com/static/array.js';
const USAGE_EVENT_QUEUE_LIMIT = 50;

// Workspace modules, as state.activeModule names them, and their event values.
const USAGE_VIEWS = Object.freeze({
    'Projects': 'projects',
    'Family Tree': 'family_tree',
    'People': 'people',
    'Albums': 'albums',
    'Archive': 'archive',
    'Notes': 'notes',
    'Places': 'places',
    'Geneograph': 'geneograph',
    'Publish': 'publish'
});

// The complete list of usage events, with every value each property may take.
const USAGE_EVENTS = Object.freeze({
    demo_opened: {},
    sample_project_opened: {},
    view_switched: { view: Object.values(USAGE_VIEWS) },
    file_imported: { format: ['gedcom', 'ggboard'] },
    board_exported: { format: ['ggboard', 'png', 'svg'] },
    language_changed: { language: ['en', 'ru', 'uk'] },
    error_shown: { code: ['gedcom_import_failed', 'board_import_failed', 'board_export_failed', 'image_export_failed'] }
});

// PostHog's own events that may be sent: heatmap batches only.
const POSTHOG_SYSTEM_EVENTS = Object.freeze(['$$heatmap']);
const HEATMAP_POINT_TYPES = Object.freeze(['click', 'rageclick', 'mousemove', 'deadclick']);

const usageAnalytics = { status: 'pending', queue: [], client: null, projectId: null, view: null };

function usageEventAllowed(name, properties)
{
    const allowed = Object.hasOwn(USAGE_EVENTS, name) ? USAGE_EVENTS[name] : null;
    if (!allowed || !properties || typeof properties !== 'object' || Array.isArray(properties)) return false;
    const keys = Object.keys(properties);
    return keys.length === Object.keys(allowed).length
        && keys.every(key => Object.hasOwn(allowed, key) && allowed[key].includes(properties[key]));
}

// Sends one usage event from USAGE_EVENTS; anything else is rejected. Events
// raised before PostHog has loaded wait in a short queue.
function trackUsageEvent(name, properties = {})
{
    if (usageAnalytics.status === 'off' || !usageEventAllowed(name, properties)) return false;
    const copy = { ...properties };
    if (usageAnalytics.client) usageAnalytics.client.capture(name, copy);
    else if (usageAnalytics.queue.length < USAGE_EVENT_QUEUE_LIMIT) usageAnalytics.queue.push([name, copy]);
    return true;
}

// Called on every shell render. The project ID stays here, to notice changes;
// only "the sample project was opened" and the view name are sent.
function trackUsageView(projectId, moduleName, sampleProject)
{
    if (!projectId)
    {
        usageAnalytics.projectId = null;
        usageAnalytics.view = null;
        return;
    }
    const view = Object.hasOwn(USAGE_VIEWS, moduleName) ? USAGE_VIEWS[moduleName] : null;
    const projectChanged = projectId !== usageAnalytics.projectId;
    if (projectChanged && sampleProject) trackUsageEvent('sample_project_opened');
    if (view && (projectChanged || view !== usageAnalytics.view)) trackUsageEvent('view_switched', { view });
    usageAnalytics.projectId = projectId;
    usageAnalytics.view = view;
}

/* --------------------------------------------------------- address rules */

function demoAnalyticsAllowed()
{
    if (location.origin !== DEMO_ANALYTICS_ORIGIN) return false;
    if (!/^\/(?:index\.html)?$/.test(location.pathname) || location.search || location.hash) return false;

    let referrer = null;
    try
    {
        referrer = document.referrer ? new URL(document.referrer) : null;
    }
    catch
    {
        return false;
    }
    return !referrer || (
        ['https:', 'http:'].includes(referrer.protocol) && !referrer.username && !referrer.password
        && !referrer.search && !referrer.hash
    );
}

function analyticsUrlWithoutParameters(value)
{
    let url;
    try
    {
        url = new URL(value);
    }
    catch
    {
        return null;
    }
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.href;
}

function heatmapPoint(point)
{
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !HEATMAP_POINT_TYPES.includes(point.type))
        return null;
    return { x: point.x, y: point.y, target_fixed: point.target_fixed === true, type: point.type };
}

// PostHog before_send: drops every event outside the two lists, removes
// person properties, strips query strings and fragments from every URL value
// and keeps only coordinates and type in heatmap points.
function sanitizePostHogEvent(event)
{
    const name = event?.event;
    if (!Object.hasOwn(USAGE_EVENTS, name) && !POSTHOG_SYSTEM_EVENTS.includes(name)) return null;

    const properties = {};
    for (const [key, value] of Object.entries(event.properties || {}))
    {
        if (key === '$heatmap_data') continue;
        if (typeof value === 'string' && /^[a-z][a-z0-9+.-]*:\/\//i.test(value))
        {
            const url = analyticsUrlWithoutParameters(value);
            if (url) properties[key] = url;
            continue;
        }
        properties[key] = value;
    }

    if (name === '$$heatmap')
    {
        const heatmap = {};
        for (const [address, points] of Object.entries(event.properties?.$heatmap_data || {}))
        {
            const url = analyticsUrlWithoutParameters(address);
            const kept = url && Array.isArray(points) ? points.map(heatmapPoint).filter(Boolean) : [];
            if (kept.length) heatmap[url] = (heatmap[url] || []).concat(kept);
        }
        if (!Object.keys(heatmap).length) return null;
        properties.$heatmap_data = heatmap;
    }

    const sanitized = { ...event, properties };
    delete sanitized.$set;
    delete sanitized.$set_once;
    return sanitized;
}

/* ---------------------------------------------------------------- loaders */

function loadCloudflareVisitAnalytics()
{
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'origin';
    script.setAttribute('data-cf-beacon', JSON.stringify({ token: CLOUDFLARE_ANALYTICS_TOKEN, spa: false }));
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    document.head.append(script);
}

function postHogUsageConfig()
{
    return {
        api_host: POSTHOG_API_HOST,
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
        // No further PostHog scripts, remote configuration or feature-flag requests.
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        disable_capture_url_hashes: true,
        save_campaign_params: false,
        mask_all_text: true,
        mask_all_element_attributes: true,
        before_send: sanitizePostHogEvent,
        loaded: postHogUsageLoaded
    };
}

function postHogUsageLoaded(client)
{
    if (usageAnalytics.status === 'off') return;
    usageAnalytics.client = client;
    usageAnalytics.status = 'ready';
    for (const [name, properties] of usageAnalytics.queue.splice(0)) client.capture(name, properties);
}

function stopUsageAnalytics()
{
    usageAnalytics.status = 'off';
    usageAnalytics.queue.length = 0;
}

// PostHog's loader contract: array.js initializes from the window.posthog
// queue. The SDK is not bundled, so it is fetched from PostHog's EU assets host.
function loadPostHogUsageAnalytics()
{
    const queue = [];
    queue._i = [[POSTHOG_PROJECT_TOKEN, postHogUsageConfig(), 'posthog']];
    queue.people = [];
    window.posthog = queue;

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.referrerPolicy = 'origin';
    script.addEventListener('error', stopUsageAnalytics, { once: true });
    script.src = POSTHOG_SCRIPT_URL;
    document.head.append(script);
}

function startDemoAnalytics()
{
    if (!demoAnalyticsAllowed())
    {
        stopUsageAnalytics();
        return;
    }
    loadCloudflareVisitAnalytics();
    usageAnalytics.status = 'loading';
    usageAnalytics.queue.unshift(['demo_opened', {}]);
    loadPostHogUsageAnalytics();
}

document.addEventListener('DOMContentLoaded', startDemoAnalytics, { once: true });
