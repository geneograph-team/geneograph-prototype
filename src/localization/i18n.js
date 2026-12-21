/* i18next localization foundation (#555 Phase 1).
 *
 * Uses locally bundled i18next and build-time inlined JSON catalogs from
 * locales/<lang>/<ns>.json. Runs synchronously in classic deferred script order
 * with zero runtime network dependency and English fallback.
 */
// Supported interface languages, in menu order. To add one, add locales/<code>/,
// an entry here and the code in project.inlang/settings.json. A language marked
// complete: false ships with English filling its gaps and is marked in the menu.
// `shortName` is the code people see, which can differ from the language code.
// `locale` is the Intl locale for dates and numbers; `websitePath` is its section
// of geneograph.com.
const GENEO_I18N_LANGUAGE_CONFIG = Object.freeze([
    Object.freeze({ code: 'en', name: 'English', shortName: 'EN', locale: 'en-GB', websitePath: '', complete: true }),
    Object.freeze({ code: 'ru', name: 'Русский', shortName: 'RU', locale: 'ru-RU', websitePath: 'ru/', complete: true }),
    Object.freeze({ code: 'uk', name: 'Українська', shortName: 'UA', locale: 'uk-UA', websitePath: 'uk/', complete: true })
]);
const GENEO_I18N_LANGUAGES = Object.freeze(GENEO_I18N_LANGUAGE_CONFIG.map(language => language.code));
const GENEO_I18N_FALLBACK = 'en';
const LANGUAGE_STORAGE_KEY = 'geneograph.language';
const GENEO_I18N_NAMESPACES = Object.freeze(['common', 'settings', 'projects', 'shared', 'sample', 'people', 'tree', 'notes', 'archive', 'albums', 'places', 'geneograph', 'tour']);

function i18nNormalizeLanguage(value)
{
    const raw = String(value || '').trim().toLowerCase().split(/[-_]/)[0];
    return GENEO_I18N_LANGUAGES.includes(raw) ? raw : GENEO_I18N_FALLBACK;
}

// Missing-localization diagnostics: each missing key is reported once per
// language with console.warn and counted in Settings > Diagnostics. Users still
// see the English text, or the key itself when English is missing too.
const geneoI18nMissing = new Map();
const geneoI18nCheckedKeys = new Set();
// Finished texts of keys without values, by language. Lists translate the same few
// status words for every person.
const geneoI18nPlainTexts = new Map();

function i18nReportMissing(language, key, kind)
{
    const id = language + '|' + key;
    // English filling a partial language's gaps is expected, not a failure.
    if (geneoI18nMissing.has(id) || (kind === 'fallback' && !i18nLanguageConfig(language).complete)) return;
    geneoI18nMissing.set(id, Object.freeze({ language, key, kind }));
    if (typeof console !== 'undefined' && typeof console.warn === 'function')
        console.warn(kind === 'fallback'
            ? `Missing ${language} translation, showing English: ${key}`
            : `Missing catalog key: ${key}`);
}

function i18nMissingTranslations()
{
    return [...geneoI18nMissing.values()];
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
        // Fires only when no language, English included, has the key.
        saveMissing: true,
        missingKeyHandler: (_languages, namespace, key) =>
            i18nReportMissing(instance.language, namespace + ':' + key, 'missing'),
        interpolation: {
            // HTML templates escape interpolated values explicitly via escapeHtml();
            // plain-text sinks (textContent, aria-label, canvas, toast) require raw text.
            escapeValue: false
        }
    });
    return instance;
})();

// The configuration entry of a language code, or of the active language.
function i18nLanguageConfig(code = i18nLanguage())
{
    return GENEO_I18N_LANGUAGE_CONFIG.find(language => language.code === code) || GENEO_I18N_LANGUAGE_CONFIG[0];
}

// The Intl locale for dates, numbers and lists in the active language.
function i18nLocale(code = i18nLanguage())
{
    return i18nLanguageConfig(code).locale;
}

// Whether the active language is English, the language of source catalogs and
// authored sample text, which therefore needs no translation lookup.
function i18nIsFallbackLanguage(code = i18nLanguage())
{
    return code === GENEO_I18N_FALLBACK;
}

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
    const language = options?.lng || geneoI18nInstance.language;
    const checkId = language + '|' + key;
    if (!options && geneoI18nPlainTexts.has(checkId)) return geneoI18nPlainTexts.get(checkId);
    if (language !== GENEO_I18N_FALLBACK && !geneoI18nCheckedKeys.has(checkId))
    {
        // Checked once per key and language: a key English has but this language lacks.
        geneoI18nCheckedKeys.add(checkId);
        const own = { ...options, lng: language, fallbackLng: false };
        if (!geneoI18nInstance.exists(key, own) && geneoI18nInstance.exists(key, { ...options, lng: GENEO_I18N_FALLBACK }))
            i18nReportMissing(language, key, 'fallback');
    }
    const text = geneoI18nInstance.t(key, options);
    if (!options) geneoI18nPlainTexts.set(checkId, text);
    return text;
}

// Whether any language, English included, has the key. Optional lookups use this
// first, so probing for a translation is not reported as a missing one.
function i18nExists(key)
{
    return Boolean(key && geneoI18nInstance?.exists(key));
}

// Adds or extends a catalog bundle at runtime; used by tests and catalog extension.
function i18nRegisterResources(lang, ns, bundle)
{
    if (!geneoI18nInstance || !lang || !ns || !bundle || typeof bundle !== 'object') return false;
    const supported = geneoI18nInstance.options?.supportedLngs;
    if (Array.isArray(supported) && !supported.includes(lang))
        supported.push(lang);
    geneoI18nInstance.addResourceBundle(lang, ns, bundle, true, true);
    geneoI18nPlainTexts.clear();
    return true;
}

function i18nFormatNumber(value, options = undefined)
{
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value ?? '');
    try
    {
        return new Intl.NumberFormat(i18nLocale(), options).format(num);
    }
    catch
    {
        return String(num);
    }
}

// The browser's language when it is fully translated, otherwise English.
function i18nBrowserLanguage()
{
    const language = i18nNormalizeLanguage(navigator.language);
    return i18nLanguageConfig(language).complete ? language : GENEO_I18N_FALLBACK;
}

// The saved language choice, or null when there is none or the browser blocks storage.
function i18nStoredLanguage()
{
    try { return localStorage.getItem(LANGUAGE_STORAGE_KEY); }
    catch (_error) { return null; }
}

function i18nStoreLanguage(language)
{
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); }
    catch (_error) { /* The choice still applies to this session. */ }
}

// Startup language: a supported ?lang= value wins and is remembered, then the
// stored preference, then the browser's language, which is not stored.
function initialLanguage()
{
    const url = new URL(window.location.href);
    const requested = url.searchParams.get('lang');
    const hasRequestedLanguage = GENEO_I18N_LANGUAGES.includes(requested);
    const stored = i18nStoredLanguage();
    const language = hasRequestedLanguage
        ? requested
        : stored ? i18nNormalizeLanguage(stored) : i18nBrowserLanguage();

    if (hasRequestedLanguage)
    {
        i18nStoreLanguage(language);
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
    state.language = i18nNormalizeLanguage(state.language || i18nStoredLanguage());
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
    i18nStoreLanguage(next);
    applyLanguage();
    trackUsageEvent('language_changed', { language: next });
    if (rerender) render();
}
