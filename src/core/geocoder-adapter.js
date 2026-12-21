/*
 * Browser-only geocoder for #158.
 * Manual search: Geoapify then LocationIQ. Import: one configured provider per lookup.
 * Provider keys are public browser credentials, not server-side secrets.
 */

// Language for a place lookup, from the spelling of the place name. A Cyrillic name
// without Ukrainian or Russian letters or endings follows a Ukrainian interface,
// otherwise Russian.
function placeLookupLanguage(text)
{
    const name = String(text || '').normalize('NFC');
    if (!/\p{Script=Cyrillic}/u.test(name)) return 'en';
    if (/[ёўъыэ]|[сц]к(?:ая|ий|ое)(?!\p{L})/iu.test(name)) return 'ru';
    if (/[ґєії]|цьк|ськ(?:а|ий|е)?(?!\p{L})/iu.test(name)) return 'uk';
    return state.language === 'uk' ? 'uk' : 'ru';
}

const geneographGeocoder = (function ()
{
    const endpoints = Object.freeze({
        geoapify: 'https://api.geoapify.com/v1/geocode/autocomplete',
        locationiq: 'https://api.locationiq.com/v1/autocomplete'
    });
    const limits = Object.freeze({
        geoapify: 300,
        locationiq: 1150
    });
    const nextRequestAt = { geoapify: 0, locationiq: 0 };
    const dispatchQueues = { geoapify: [], locationiq: [] };
    const dispatchTimers = { geoapify: false, locationiq: false };
    const cooldownUntil = { geoapify: 0, locationiq: 0 };
    const timeoutMs = 6500;
    const maxQueryLength = 200;
    // Named, inhabited OSM places; administrative areas and localities are excluded.
    const settlementTypes = Object.freeze([
        'city', 'town', 'village', 'hamlet', 'isolated_dwelling', 'farm'
    ]);

    const podkarpackieNames = Object.freeze({
        en: 'Subcarpathian Voivodeship',
        ru: 'Подкарпатское воеводство',
        uk: 'Підкарпатське воєводство'
    });

    function abortError()
    {
        return new DOMException('Search cancelled', 'AbortError');
    }

    function cleanText(value)
    {
        return String(value == null ? '' : value)
            .replace(/[\u0000-\u001f\u007f]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 240);
    }

    function settlementType(item, source)
    {
        if (!item || typeof item !== 'object') return '';
        if (source === 'geoapify')
        {
            const resultType = cleanText(item.result_type).toLowerCase();
            const rawPlace = cleanText(item.datasource?.raw?.place).toLowerCase();
            // Geoapify groups populated places under result_type=city.
            // Explicit OSM metadata must not contradict that classification.
            if (rawPlace && !settlementTypes.includes(rawPlace)) return '';
            if (resultType === 'city') return rawPlace || 'city';
            return (!resultType || resultType === 'unknown')
                && settlementTypes.includes(rawPlace) ? rawPlace : '';
        }
        if (source === 'locationiq'
            && cleanText(item.class).toLowerCase() === 'place')
        {
            const type = cleanText(item.type).toLowerCase();
            return settlementTypes.includes(type) ? type : '';
        }
        return '';
    }

    function settlementIdentities(item, source)
    {
        const ids = [];
        if (source === 'geoapify' && item.place_id)
            ids.push('geoapify:' + cleanText(item.place_id));

        const osm = source === 'geoapify' ? item.datasource?.raw : item;
        const osmType = cleanText(osm?.osm_type).toLowerCase();
        const osmId = cleanText(osm?.osm_id);
        if (osmType && osmId) ids.push('osm:' + osmType + ':' + osmId);
        return ids;
    }

    function sameSettlement(a, b)
    {
        if (a.identities.some(id => b.identities.includes(id))) return true;
        // A shared name alone is not proof of identity. The fallback requires
        // identical localized text, settlement type, context and nearby points.
        const key = value => cleanText(value).normalize('NFKC').toLowerCase();
        return a.type === b.type
            && key(a.result.primary) === key(b.result.primary)
            && key(a.result.rawContext) === key(b.result.rawContext)
            && key(a.result.context) === key(b.result.context)
            && Math.abs(a.result.coordinates.lat - b.result.coordinates.lat) < 0.0015
            && Math.abs(a.result.coordinates.lng - b.result.coordinates.lng) < 0.0015;
    }

    function normalizedAdminContext(item, source, primary, language)
    {
        const address = source === 'geoapify' ? item : item.address || {};
        const countryCode = cleanText(address.country_code).toUpperCase();
        let country = cleanText(address.country);
        if (countryCode && /^[A-Z]{2}$/.test(countryCode))
        {
            try { country = new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }).of(countryCode) || country; }
            catch { /* retain provider name */ }
        }
        const region = cleanText(address.state || address.region);
        const regionCode = cleanText(address.state_code || address['ISO3166-2-lvl4']);
        const key = value => cleanText(value).normalize('NFKC').toLowerCase();
        // Poland: documented PL-18 (Podkarpackie); PK is the provider's
        // observed abbreviation. Scope the mapping to Poland and do not
        // guess names for unrelated codes or countries.
        const podkarpackie = /^(?:pk|pl-18|рк|podkarpackie(?: voivodeship)?|województwo podkarpackie|subcarpathian(?: voivodeship)?|подкарпатское воеводство|підкарпатське воєводство)$/i;
        const mappedRegion = countryCode === 'PL' && (podkarpackie.test(region) || podkarpackie.test(regionCode))
            ? podkarpackieNames[language] || podkarpackieNames.en : region;
        const fallback = cleanText(source === 'geoapify' ? item.address_line2
            : item.display_address || cleanText(item.display_name).split(',').slice(1).join(', '));
        const postcode = key(address.postcode);
        const fallbackParts = fallback.split(',').map(cleanText).filter(value => value
            && key(value) !== postcode && !/^\d[\d\s-]*$/.test(value));
        const county = cleanText(address.county || address.district);
        const parts = [county, mappedRegion, country].filter(Boolean);
        // Keep useful provider context if structured fields are incomplete.
        // Only discard a provider code when the full corresponding field is known.
        if (!mappedRegion)
        {
            for (const part of fallbackParts)
            {
                if (key(part) === key(country) || key(part) === key(address.country)) continue;
                if (countryCode === 'PL' && podkarpackie.test(part))
                    parts.splice(Math.max(0, parts.length - Number(Boolean(country))), 0,
                        podkarpackieNames[language] || podkarpackieNames.en);
                else if (!parts.some(value => key(value) === key(part)))
                    parts.splice(Math.max(0, parts.length - Number(Boolean(country))), 0, part);
            }
        }
        else
        {
            if (!county && country && fallbackParts.length > 2)
            {
                const extra = fallbackParts.slice(0, -2).filter(part =>
                    ![primary, mappedRegion, region, regionCode, country, address.country].some(value => key(value) === key(part))
                    && !(countryCode === 'PL' && podkarpackie.test(part)));
                parts.unshift(...extra);
            }
            if (!country && fallbackParts.length) parts.push(fallbackParts.at(-1));
        }
        const seen = new Set([key(primary)]);
        return parts.filter(value =>
        {
            const normalized = key(value);
            if (!normalized || seen.has(normalized)) return false;
            seen.add(normalized);
            return true;
        }).join(', ');
    }

    function normalizeResult(item, index, source, language = 'en')
    {
        if (!settlementType(item, source)) return null;
        if (item?.lat == null || item?.lon == null || cleanText(item.lat) === '' || cleanText(item.lon) === '') return null;
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || lat < -90 || lat > 90
            || !Number.isFinite(lng) || lng < -180 || lng > 180)
        {
            return null;
        }

        let name;
        let primary;
        let context;
        if (source === 'geoapify')
        {
            name = cleanText(item.formatted);
            primary = cleanText(item.name || item.city || item.address_line1
                || name.split(',')[0]);
            context = cleanText(item.address_line2 || [
                item.county, item.state, item.country
            ].filter(Boolean).join(', '));
        }
        else
        {
            name = cleanText(item.display_name);
            primary = cleanText(item.display_place || name.split(',')[0]);
            context = cleanText(item.display_address
                || name.split(',').slice(1).join(', '));
        }

        const rawContext = context;
        context = normalizedAdminContext(item, source, primary, language);
        name = [primary, context].filter(Boolean).join(', ') || name;
        if (!name) return null;
        return {
            id: 'map-result-' + index,
            kind: 'map',
            name,
            primary: primary || name,
            context,
            rawContext,
            coordinates: { lat, lng }
        };
    }

    function normalizeResponse(json, source, limit, language = 'en')
    {
        const items = source === 'geoapify' ? json?.results : json;
        if (!Array.isArray(items)) throw new Error('Invalid geocoding response');
        const results = [];
        const accepted = [];
        for (const item of items)
        {
            const type = settlementType(item, source);
            if (!type) continue;
            const result = normalizeResult(item, results.length, source, language);
            if (!result) continue;
            const candidate = {
                type, result, identities: settlementIdentities(item, source)
            };
            if (accepted.some(previous => sameSettlement(previous, candidate)))
                continue;
            accepted.push(candidate);
            results.push(result);
            if (results.length >= limit) break;
        }
        return results;
    }

    // Keep matching evidence independent of the presentation strings.
    // Only used by the import path; no raw provider payload is persisted.
    function importCandidate(item, source, index, language)
    {
        if (!item || typeof item !== 'object') return null;
        const type = settlementType(item, source);
        const result = normalizeResult(item, index, source, language);
        // Keep uncertain potentially inhabited candidates in the import pool.
        // An exact-name candidate with missing coordinates or contradictory
        // settlement metadata must not disappear and manufacture uniqueness.
        if (!type && !(source === 'geoapify' && cleanText(item.result_type).toLowerCase() === 'city')
            && !(source === 'locationiq' && cleanText(item.class).toLowerCase() === 'place' && !cleanText(item.type)))
            return null;
        const address = source === 'geoapify' ? item : item.address || {};
        const raw = source === 'geoapify' ? item.datasource?.raw || {} : item.namedetails || {};
        const names = [...new Set([source === 'geoapify' ? item.name || item.city : item.display_place,
            result?.primary, address.name, raw.name, ...['en','ru','uk','pl','be','ro','de','fr','bg','sr','hu','cs'].flatMap(lang =>
                [raw['name:' + lang], raw['official_name:' + lang], ...String(raw['alt_name:' + lang] || '').split(';')]),
            ...String(raw.alt_name || '').split(';'), ...String(raw.official_name || '').split(';')]
            .map(cleanText).filter(Boolean))];
        const countryCode = cleanText(address.country_code).toUpperCase();
        const region = cleanText(address.state || address.region);
        const county = cleanText(address.county || address.district);
        const regionNames = [region, address.state_code, address['ISO3166-2-lvl4'], address['ISO3166-2-lvl3']].map(cleanText).filter(Boolean);
        const countyNames = [county, address['ISO3166-2-lvl6']].map(cleanText).filter(Boolean);
        // Include known expanded region names from the structured formatter,
        // but never use arbitrary fallback display_address text as evidence.
        if (countryCode === 'PL' && /^(?:pk|pl-18|рк|podkarpackie(?: voivodeship)?|województwo podkarpackie|subcarpathian(?: voivodeship)?|подкарпатское воеводство|підкарпатське воєводство)$/i
            .test(region || cleanText(address.state_code)))
            regionNames.push('Podkarpackie', ...Object.values(podkarpackieNames));
        const admin = [...regionNames, ...countyNames, cleanText(address.state_district), cleanText(address.municipality)].filter(Boolean);
        const confidence = source === 'geoapify' && typeof item.rank?.confidence === 'number'
            && Number.isFinite(item.rank.confidence) ? item.rank.confidence : null;
        const cityConfidence = source === 'geoapify' && typeof item.rank?.confidence_city_level === 'number'
            && Number.isFinite(item.rank.confidence_city_level) ? item.rank.confidence_city_level : null;
        const typeReliable = Boolean(type) && (source === 'locationiq' || settlementTypes.includes(cleanText(raw.place).toLowerCase()));
        return { names, countryCode, admin, regionNames, countyNames, type, typeReliable,
            identities: settlementIdentities(item, source), confidence, cityConfidence, coordinates: result?.coordinates || null };
    }

    function normalizeImportCandidates(json, source, limit, language)
    {
        const items = source === 'geoapify' ? json?.results : json;
        if (!Array.isArray(items)) throw new Error('Invalid geocoding response');
        // Inspect all returned candidates, without proximity-based collapse.
        // A full candidate pool is not evidence of uniqueness beyond the cap.
        return { candidates: items.slice(0, limit).map((item, index) =>
            importCandidate(item, source, index, language)).filter(Boolean),
            truncated: items.length >= limit };
    }

    function providerKey(source)
    {
        const field = source === 'geoapify' ? 'geoapifyKey' : 'locationiqKey';
        return cleanText(window.GENEOGRAPH_CONFIG?.[field] || '');
    }

    function pumpDispatch(source)
    {
        if (dispatchTimers[source]) return;
        const queue = dispatchQueues[source];
        if (!queue.length) return;
        const now = Date.now();
        if (now < cooldownUntil[source])
        {
            for (const entry of queue.splice(0))
                entry.finish(new Error('Geocoder temporarily unavailable'));
            return;
        }
        const delay = nextRequestAt[source] - now;
        if (delay > 0)
        {
            dispatchTimers[source] = true;
            setTimeout(() =>
            {
                dispatchTimers[source] = false;
                pumpDispatch(source);
            }, delay);
            return;
        }
        const manual = queue.findIndex(entry => !entry.importMode);
        const entry = queue.splice(manual < 0 ? 0 : manual, 1)[0];
        if (entry.signal?.aborted) entry.finish(abortError());
        else
        {
            nextRequestAt[source] = now + limits[source];
            entry.finish();
        }
        // Let the released caller start fetch before dispatching another.
        Promise.resolve().then(() => pumpDispatch(source));
    }

    function waitForDispatch(source, signal, importMode)
    {
        if (signal?.aborted) return Promise.reject(abortError());
        return new Promise((resolve, reject) =>
        {
            const queue = dispatchQueues[source];
            const entry = { signal, importMode, finish: error =>
            {
                signal?.removeEventListener('abort', cancel);
                if (error) reject(error);
                else resolve();
            } };
            const cancel = () =>
            {
                const index = queue.indexOf(entry);
                if (index >= 0) queue.splice(index, 1);
                entry.finish(abortError());
            };
            queue.push(entry);
            signal?.addEventListener('abort', cancel, { once: true });
            pumpDispatch(source);
        });
    }

    function urlFor(source, query, key, limit, language)
    {
        const url = new URL(endpoints[source]);
        if (source === 'geoapify')
        {
            url.searchParams.set('text', query);
            url.searchParams.set('format', 'json');
            url.searchParams.set('apiKey', key);
            url.searchParams.set('lang', language);
            url.searchParams.set('type', 'city');
        }
        else
        {
            url.searchParams.set('key', key);
            url.searchParams.set('q', query);
            url.searchParams.set('accept-language', language);
            url.searchParams.set('tag', settlementTypes
                .map(type => 'place:' + type).join(','));
        }
        url.searchParams.set('limit', String(limit));
        return url;
    }

    async function request(source, query, signal, limit, language, importMode = false)
    {
        if (signal?.aborted) throw abortError();
        const key = providerKey(source);
        if (!key) throw new Error('Geocoder not configured');
        const now = Date.now();
        if (now < cooldownUntil[source])
        {
            throw new Error('Geocoder temporarily unavailable');
        }

        await waitForDispatch(source, signal, importMode);
        if (signal?.aborted) throw abortError();
        if (Date.now() < cooldownUntil[source]) throw new Error('Geocoder temporarily unavailable');
        // Modern browsers can compose the user's cancellation and our
        // timeout without a second abort event/forwarding listener.
        // This avoids manufacturing a new AbortError inside forwardAbort.
        const nativeSignals = typeof AbortSignal.any === 'function'
            && typeof AbortSignal.timeout === 'function';
        let fallbackController = null;
        let forwardAbort = null;
        let watchdog = null;
        let requestSignal;
        if (nativeSignals)
        {
            const timeout = AbortSignal.timeout(timeoutMs);
            requestSignal = signal
                ? AbortSignal.any([signal, timeout])
                : timeout;
        }
        else
        {
            // Compatibility with older browsers lacking AbortSignal.any.
            fallbackController = new AbortController();
            forwardAbort = () => fallbackController.abort(signal?.reason);
            signal?.addEventListener('abort', forwardAbort, { once: true });
            if (signal?.aborted) fallbackController.abort(signal.reason);
            watchdog = setTimeout(() => fallbackController.abort(
                new DOMException('Provider request timed out', 'TimeoutError')
            ), timeoutMs);
            requestSignal = fallbackController.signal;
        }
        try
        {
            // Request a bounded candidate pool once; filter and deduplicate
            // before applying the requested display limit.
            const candidateLimit = Math.min(20, Math.max(10, limit * 3));
            const response = await fetch(urlFor(source, query, key, candidateLimit, language), {
                signal: requestSignal,
                cache: 'no-store'
            });
            if (!response.ok)
            {
                if (response.status === 429 || response.status === 401 || response.status === 403)
                {
                    cooldownUntil[source] = Date.now() + 5 * 60 * 1000;
                }
                else if (response.status >= 500)
                {
                    cooldownUntil[source] = Date.now() + 30 * 1000;
                }
                const failure = new Error('Geocoder service error');
                failure.providerStatus = response.status;
                throw failure;
            }
            const json = await response.json();
            return importMode ? normalizeImportCandidates(json, source, candidateLimit, language)
                : normalizeResponse(json, source, limit, language);
        }
        catch (error)
        {
            if (signal?.aborted) throw abortError();
            if (error.name === 'AbortError' || error.name === 'TimeoutError'
                || error instanceof TypeError)
            {
                cooldownUntil[source] = Date.now() + 15 * 1000;
            }
            throw error;
        }
        finally
        {
            if (watchdog !== null) clearTimeout(watchdog);
            if (forwardAbort) signal?.removeEventListener('abort', forwardAbort);
        }
    }

    async function search(query, signal, limit = 5)
    {
        const input = cleanText(query).slice(0, maxQueryLength);
        if (signal?.aborted) throw abortError();
        if (!input) return [];
        const plan = typeof gedcomLookupContext === 'function' ? gedcomLookupContext({ name: input }) : null;
        const text = plan?.query || input;
        const count = Math.max(1, Math.min(10, Number(limit) || 5));
        const language = plan?.language || placeLookupLanguage(input);
        let primaryError = null;
        try
        {
            const results = await request('geoapify', text, signal, count, language);
            if (results.length) return results;
        }
        catch (error)
        {
            if (signal?.aborted) throw abortError();
            primaryError = error;
        }

        if (signal?.aborted) throw abortError();
        try
        {
            return await request('locationiq', text, signal, count, language);
        }
        catch (error)
        {
            if (signal?.aborted) throw abortError();
            if (primaryError) throw new Error('Geocoding is temporarily unavailable');
            return []; // Primary succeeded with no matches; fallback was unavailable.
        }
    }

    async function searchImport(query, signal, language = placeLookupLanguage(query))
    {
        const text = cleanText(query);
        if (signal?.aborted) throw abortError();
        if (!text || text.length > maxQueryLength || String(query).trim().length > maxQueryLength)
            return { status: 'empty', candidates: [] };
        // Choose before dispatch; a failed or empty response never switches
        // provider. Manual autocomplete retains its existing fallback.
        const source = ['geoapify', 'locationiq'].find(provider => providerKey(provider));
        if (!source) return { status: 'unavailable', candidates: [] };
        try
        {
            const result = await request(source, text, signal, 10, language, true);
            return { status: result.candidates.length || result.truncated ? 'results' : 'empty',
                provider: source, ...result };
        }
        catch (error)
        {
            if (signal?.aborted) throw abortError();
            return { status: error.providerStatus === 429 ? 'quota'
                : error.providerStatus === 404 ? 'empty' : 'unavailable', provider: source, candidates: [] };
        }
    }

    function attributionHtml()
    {
        return '<span class="place-search-attribution">'
            + '<a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">'
            + 'Powered by Geoapify</a>'
            + ' · <a href="https://locationiq.com" target="_blank" rel="noopener noreferrer">'
            + 'Search by LocationIQ.com</a>'
            + '</span>';
    }

    return Object.freeze({ search, searchImport, attributionHtml, normalizeResult, normalizeResponse, normalizeImportCandidates });
})();
