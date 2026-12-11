// Cloudflare Web Analytics: cookieless page-load counts for the hosted demo
// only. Nothing is stored in the browser and no workspace action, entered
// text, file, place search or name is sent. The beacon starts after the
// deferred scripts have run, so initialLanguage() has already removed ?lang=
// from the address. A page that still has a query string or fragment, or a
// referrer carrying one, is not counted, so typed or shared parameters never
// reach the beacon. The demo changes its address only for that ?lang= cleanup,
// and spa: false keeps the beacon from following later history changes.
(function ()
{
    const ANALYTICS_ORIGIN = 'https://demo.geneograph.com';
    const ANALYTICS_TOKEN = '541d195b6737412b938942ad6b8ab8ec';

    function loadVisitAnalytics()
    {
        if (location.origin !== ANALYTICS_ORIGIN) return;
        if (!/^\/(?:index\.html)?$/.test(location.pathname) || location.search || location.hash) return;

        let referrer = null;
        try
        {
            referrer = document.referrer ? new URL(document.referrer) : null;
        }
        catch
        {
            return;
        }
        const safeReferrer = !referrer || (
            ['https:', 'http:'].includes(referrer.protocol) && !referrer.username && !referrer.password
            && !referrer.search && !referrer.hash
        );
        if (!safeReferrer) return;

        const script = document.createElement('script');
        script.async = true;
        script.referrerPolicy = 'origin';
        script.setAttribute('data-cf-beacon', JSON.stringify({ token: ANALYTICS_TOKEN, spa: false }));
        script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
        document.head.append(script);
    }

    document.addEventListener('DOMContentLoaded', loadVisitAnalytics, { once: true });
})();
