# Localization Architecture (`#555`)

GeneoGraph uses **i18next** with GitHub-versioned JSON catalogs (`locales/{en,ru}/*.json`) and **Fink** for human translation review.

## 1. Runtime & Build Pipeline

- **Library:** Pinned `i18next` in `package.json`, bundled locally into `bin/vendor.bundle.js` via [build/vendor-globals.js](../build/vendor-globals.js) (zero runtime network requests; MIT license included automatically in `bin/THIRD-PARTY-NOTICES.txt`).
- **Catalogs:** Standard i18next JSON files live under `locales/<locale>/<namespace>.json` (`en` and `ru`). At build time, `i18nResourcesPlugin()` in [rollup.config.js](../rollup.config.js) inlines all JSON catalogs into `globalThis.GENEO_I18N_RESOURCES` and registers them for `npm run build:watch`.
- **Initialization:** [src/localization/i18n.js](../src/localization/i18n.js) initializes the library synchronously with English fallback. The existing `initialLanguage()` in `localization/runtime.js` resolves the valid `?lang=` URL handoff or the canonical `localStorage['geneograph.language']` preference, removes a consumed URL parameter, and synchronizes i18next while initializing `state.language`, before the first render. `setLanguage()` persists only that canonical key; the adapter has no independent storage preference.

## 2. Minimal Translation API & Conventions

- `i18nT(key, options)` — lookup by explicit semantic key (`'settings:modal.title'`, `'common:counts.item'`). English (`en`) is the fallback language.
- `i18nFormatNumber(value, options)` / `i18nFormatDate(value, options)` — native `Intl` formatters bound to the active language.
- `i18nSyncLanguage(lang)` — called during `initialLanguage()` and by `applyLanguage()` (including `setLanguage()`) to keep `i18next` and legacy `state.language` synchronized.
- **HTML Escaping Contract:** `i18next` runs with `interpolation.escapeValue: false` so plain-text sinks (`textContent`, `aria-label`, canvas, toasts) receive clean strings. Every HTML template sink MUST wrap `i18nT(...)` output with `escapeHtml(...)`.
- **Key Naming:** `<namespace>:<section>.<group>.<item>` in camelCase (e.g. `settings:general.appearance.themeLabel`).
- **CLDR Plurals:** Use i18next v4 plural suffixes (`_one` / `_other` for EN; `_one` / `_few` / `_many` / `_other` for RU) with `{{count}}`.

## 3. Coexistence & Authored-Content Boundary

- **Migrated subtrees:** Mark migrated UI roots with `data-i18n-migrated`. Legacy `localizeUI()` and `localizationObserver` skip those subtrees automatically. If a migrated container hosts an unmigrated nested section, mark that child with `data-i18n-legacy`.
- **Required authored-content invariant:** User-authored and imported research content (person names, places, notes, archive titles, board labels) must never be translated as UI or as fictional sample data. `isBuiltInSampleProject()` requires a matching project in the authoritative `sampleData.projects` store with both `id === 'p1'` and `meta.builtInSample === true`; a missing record or marker does not authorize translation. Tree card names and settings previews additionally match the original seeded person ID and name fields. Do not infer sample membership from matching strings or names alone. The project guard is not a complete record/field boundary: audit remaining value-based legacy translation callers and DOM traversal per owner during the authorized localization migrations under #309. Full protection is not a Stage 0 acceptance gate. Preserve original authored values and localize generated interface labels independently.

## 4. Validation, CLI Extraction Evaluation & Fink Workflow

- **Automated check:** `node scripts/check-localization-catalog.cjs` validates both legacy dictionaries and `locales/{en,ru}/*.json` (JSON validity, non-empty strings, EN/RU key & CLDR plural parity, `{{placeholder}}` parity, and alignment with `project.inlang/settings.json`).
- **i18next CLI extraction evaluation:** Official `i18next-cli` / static extractors can parse direct `i18nT('ns:key')` literals in classic scripts, but cannot reliably extract dynamic template keys (e.g. ``i18nT(`settings:nav.${id}`)``) without explicit key comments or config overrides. For Phase 1, keeping explicit JSON catalogs validated by `check-localization-catalog.cjs` avoids adding an extra CLI devDependency while preserving strict key/placeholder/plural parity; CLI extraction can be revisited in Phase 2 when more modules migrate.
- **Fink review workflow:** [project.inlang/settings.json](../project.inlang/settings.json) declares explicit `plugin.inlang.i18next` namespace paths (`./locales/{locale}/common.json`, `./locales/{locale}/settings.json`, `./locales/{locale}/projects.json`, `./locales/{locale}/shared.json`). Human reviewers open a non-default branch in [Fink](https://fink.inlang.com/), commit review edits to that branch, and open a PR validated by `check-localization-catalog.cjs` before merge. No direct writes to `default`; no runtime Fink/inlang dependency.

## 5. Migration Ledger & Rollback Boundary

| Owner | Status | Namespace(s) | Notes |
| --- | --- | --- | --- |
| Global Settings (`General`, `Storage & backup`, `Diagnostics`, `About`) | **Migrated (#309 Stage 2)** | `common`, `settings` | `diagnosticsSettingsMarkup()` & `bindDiagnosticsSettings()` migrated in `src/core/app-shell.js`; `<div data-i18n-legacy>` removed |
| Core Shell chrome (Topbar, navigation, Help/Notifications/Profile popovers, mobile drawers) | **Migrated (#309 Stage 2)** | `common` | `data-i18n-migrated` on topbar, `#topbarPopover`, `#mobileModuleDrawer`, `#mobileDetailsClose`, `#mobileSectionsHeader`; `data-user-content` on demo notifications & profile name |
| Shared Resource Pickers, Entity Link Pickers, Upload Staging & Media Adapters | **Migrated (#309 Stage 2)** | `common`, `shared` | Created `locales/{en,ru}/shared.json`; migrated shared picker, media, record, link, and upload-staging paths with `data-i18n-migrated` & `data-user-content` (`rpText` retained temporarily as a compatibility shim until Stages 3–4 migrate remaining `albums`, `archive`, `geneograph`, and `notes` callers) |
| Shared Name Affix, Genealogy Date Editor & Place Combobox UI labels | **Migrated (#309 Stage 2)** | `common`, `shared` | UI placeholders, popover chrome & status labels migrated to `i18nT('shared:...')`; `data-user-content` on inputs/options; canonical `data-source-value` preserved |
| Projects: GEDCOM timeout feedback | Partial | `projects` | Parse/mapping timeout semantic keys, explicit error-detail rendering; remaining import UI stays legacy for its owner review |
| Feature modules & filter field builders | Legacy (`t()`, `localizeUI()`) / Partial (Stage 3 slices 3.1–3.2) | — | Migrate module UI strings incrementally in Slices 3.3+ (#309/#555); Projects settings/rename & Notes fallback/Quill sample editing follow seed-provenance sessions (`CR-045`, `CR-048`, `fixed-pending-verification`). |
| Whiskerfield sample translations (`RU_DATA`) | Partial (provenance-gated for Projects & Notes) | — | Seed-captured field provenance (`registerBuiltInSampleFieldOriginals` after `sample-data.js` and `seed-notes-records.js`, `isUnchangedBuiltInSampleField`, `createLocalizedFieldSession`, pure `resolveLocalizedFieldSession` in `runtime.js`), record-gated `localizedNoteBodyText` / formatting-preserving `localizedNoteBodyDelta`, plus `rpRecordPickerLabel` and Tree/filter identity checks; remaining record/field callers migrate per Stage 3 owner slice. |

Resource-picker subtitles accept already-rendered display text. Callers compose UI sentences with semantic keys and interpolate record labels; do not pass composed messages through the legacy translator. `rpRecordPickerLabel` permits fictional sample labels only when the project marker, record kind/ID and original display field and value match the seed snapshot. Seed-captured sample field sessions (`createLocalizedFieldSession` / `resolveLocalizedFieldSession`) preserve unchanged canonical Project names/descriptions and Note bodies/Deltas across no-op, cover-only, or formatting-only edits while committing intentional edits permanently as authored content. Shared filter options carry record kind, identity and (for grouped surnames) original name-field metadata; the same seed snapshot resolves display labels. Grouped labels remain raw if any contributing record is new/edited or the labels disagree. Filter person search retains canonical name variants and adds only identity-checked sample aliases. Other legacy sample fields remain subject to owner-specific migration.

- **Rollback boundary:** The localization migration does not change canonical project data. Restoring legacy-only operation requires reverting all migrated UI callers (including Global Settings and GEDCOM timeout feedback) and their catalog changes before removing the adapter and bundled i18next dependency. Keep the existing `geneograph.language` preference.
