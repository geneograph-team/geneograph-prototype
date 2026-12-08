/* i18next localization foundation (#555 Phase 1).
 *
 * Uses locally bundled i18next and build-time inlined JSON catalogs from
 * locales/<lang>/<ns>.json. Runs synchronously in classic deferred script order
 * with zero runtime network dependency and English fallback.
 */
const GENEO_I18N_LANGUAGES = Object.freeze(['en', 'ru']);
const GENEO_I18N_FALLBACK = 'en';
const LANGUAGE_STORAGE_KEY = 'geneograph.language';
const GENEO_I18N_NAMESPACES = Object.freeze(['common', 'settings', 'projects', 'shared', 'sample', 'people', 'tree', 'notes', 'archive', 'albums', 'places', 'geneograph', 'tour']);

function i18nNormalizeLanguage(value)
{
    const raw = String(value || '').trim().toLowerCase().split(/[-_]/)[0];
    return GENEO_I18N_LANGUAGES.includes(raw) ? raw : GENEO_I18N_FALLBACK;
}

const geneoI18nInstance = (() =>
{
    const lib = globalThis.i18next;
    if (!lib || typeof lib.createInstance !== 'function') return null;
    const instance = lib.createInstance();
    const resources = globalThis.GENEO_I18N_RESOURCES && typeof globalThis.GENEO_I18N_RESOURCES === 'object'
        ? globalThis.GENEO_I18N_RESOURCES
        : {};
    // initialLanguage() resolves the URL/storage preference and synchronizes
    // the instance before the first render.
    instance.init({
        lng: GENEO_I18N_FALLBACK,
        fallbackLng: GENEO_I18N_FALLBACK,
        supportedLngs: [...GENEO_I18N_LANGUAGES],
        defaultNS: 'common',
        ns: [...GENEO_I18N_NAMESPACES],
        resources,
        initAsync: false,
        returnNull: false,
        returnEmptyString: false,
        interpolation: {
            // HTML templates escape interpolated values explicitly via escapeHtml();
            // plain-text sinks (textContent, aria-label, canvas, toast) require raw text.
            escapeValue: false
        }
    });
    return instance;
})();

function i18nLanguage()
{
    if (typeof state !== 'undefined' && state?.language)
        return i18nNormalizeLanguage(state.language);
    return geneoI18nInstance?.language || GENEO_I18N_FALLBACK;
}

function i18nSyncLanguage(lang)
{
    const next = i18nNormalizeLanguage(lang);
    if (geneoI18nInstance && geneoI18nInstance.language !== next)
        geneoI18nInstance.changeLanguage(next);
    return next;
}

function i18nT(key, options = undefined)
{
    if (!key) return '';
    if (!geneoI18nInstance) return typeof options?.defaultValue === 'string' ? options.defaultValue : String(key);
    if (typeof state !== 'undefined' && state?.language)
    {
        const desired = i18nNormalizeLanguage(state.language);
        if (geneoI18nInstance.language !== desired && !options?.lng)
            geneoI18nInstance.changeLanguage(desired);
    }
    return geneoI18nInstance.t(key, options);
}

function i18nRegisterResources(lang, ns, bundle)
{
    if (!geneoI18nInstance || !lang || !ns || !bundle || typeof bundle !== 'object') return false;
    const supported = geneoI18nInstance.options?.supportedLngs;
    if (Array.isArray(supported) && !supported.includes(lang))
        supported.push(lang);
    geneoI18nInstance.addResourceBundle(lang, ns, bundle, true, true);
    return true;
}

function i18nFormatNumber(value, options = undefined)
{
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value ?? '');
    try
    {
        return new Intl.NumberFormat(i18nLanguage(), options).format(num);
    }
    catch
    {
        return String(num);
    }
}

function i18nFormatDate(value, options = undefined)
{
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value ?? '');
    try
    {
        return new Intl.DateTimeFormat(i18nLanguage(), options).format(date);
    }
    catch
    {
        return date.toISOString().slice(0, 10);
    }
}

// Startup language: a supported ?lang= value wins and is remembered, then the
// stored preference, then English.
function initialLanguage()
{
    const url = new URL(window.location.href);
    const requested = url.searchParams.get('lang');
    const hasRequestedLanguage = GENEO_I18N_LANGUAGES.includes(requested);
    const language = hasRequestedLanguage
        ? requested
        : i18nNormalizeLanguage(localStorage.getItem(LANGUAGE_STORAGE_KEY));

    if (hasRequestedLanguage)
    {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
        url.searchParams.delete('lang');
        try
        {
            history.replaceState(history.state, '', url.href);
        }
        catch (_error)
        {
            // Language selection does not depend on history replacement.
        }
    }

    return i18nSyncLanguage(language);
}

function applyLanguage()
{
    state.language = i18nNormalizeLanguage(state.language || localStorage.getItem(LANGUAGE_STORAGE_KEY));
    document.documentElement.lang = state.language;
    i18nSyncLanguage(state.language);
}

function setLanguage(lang, rerender = true)
{
    const next = i18nNormalizeLanguage(lang);
    if (state.language === next) return;
    if (state.projectOpen && state.activeModule === 'Family Tree')
        captureTreeCanvasScroll();
    state.language = next;
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    applyLanguage();
    if (rerender) render();
}
