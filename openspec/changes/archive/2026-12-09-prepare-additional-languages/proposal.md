## Why

Adding a third interface language needed code changes in many modules: the language list, the language menu, the catalog check, 38 hard-coded `'ru'`/`'en'` locale choices, date words written into the date formatter and parser, and inline historical country names. #726 makes a new language a catalog-and-configuration change, and proves it with a partial Ukrainian trial.

## What Changes

- One language configuration (`GENEO_I18N_LANGUAGE_CONFIG` in `src/localization/i18n.js`): code, own name, `Intl` locale, website path and completeness. The language menu, help website link, Diagnostics and catalog check read it.
- Partial languages ship with English filling their gaps, without missing-key warnings, and are labelled as a partial translation in the language menu.
- The catalog check validates every configured language against English, with each language's plural forms from `Intl.PluralRules`.
- Modules use `i18nLanguage()`, `i18nLocale()` and `i18nIsFallbackLanguage()` instead of comparing the language to `'ru'` or `'en'`.
- Genealogy date display words come from `shared:dates.display`, parser words from every language's `shared:dates.parse`, and non-English month names from `Intl`. Stored `dateLabel` values stay on a fixed English formatter.
- Historical country names display through `places:historicalCountries`.
- Ukrainian is added as a partial language with Settings, date words and historical country names.
