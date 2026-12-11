(function ()
{
    const control = document.querySelector('[data-analytics]');
    if (!control || location.origin !== 'https://demo.geneograph.com' || !(/^\/welcome\/(?:en|ru)\/(?:index\.html)?$/.test(location.pathname) && !location.search && !location.hash)) return;
    if (document.referrer)
    {
        const referrer = new URL(document.referrer);
        if (!['https:', 'http:'].includes(referrer.protocol) || referrer.username || referrer.password ||
            referrer.search || referrer.hash || !(referrer.pathname === '/' ||
                referrer.origin === location.origin && (/^\/welcome\/(?:en|ru)\/(?:index\.html)?$/.test(referrer.pathname)))) return;
    }
    const token = control.dataset.analytics;
    if (!/^[a-f0-9]{32}$/i.test(token)) return;

    const allow = control.querySelector('[data-analytics-allow]');
    const withdraw = control.querySelector('[data-analytics-withdraw]');
    const key = 'geneograph-analytics-consent-v1';
    let selected = false;
    try { selected = sessionStorage.getItem(key) === 'yes'; } catch { /* Optional storage. */ }

    function start()
    {
        const script = document.createElement('script');
        script.async = true;
        script.referrerPolicy = 'origin';
        script.setAttribute('data-cf-beacon', JSON.stringify({ token, spa: false }));
        script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
        document.head.append(script);
        allow.hidden = true;
        withdraw.hidden = false;
    }

    allow.addEventListener('click', () =>
    {
        try { sessionStorage.setItem(key, 'yes'); } catch { /* This page only. */ }
        start();
        withdraw.focus();
    });
    withdraw.addEventListener('click', () =>
    {
        try { sessionStorage.removeItem(key); } catch { /* This page only. */ }
        // Reload to remove the third-party script and all its listeners.
        location.reload();
    });
    control.hidden = false;
    if (selected) start();
})();
