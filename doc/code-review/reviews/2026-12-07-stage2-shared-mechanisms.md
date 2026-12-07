# Stage 2 shared mechanisms review - 2026-12-07

Bounded Stage 2 review and remediation record covering `src/core/` and `src/shared/` per [#309](https://github.com/geneograph-team/geneograph-prototype/issues/309) and [roadmap.md](../roadmap.md).

| Field | Value |
| --- | --- |
| Date | 2026-12-07 |
| Reviewer / Agent | Local workspace agent (audit + Stage 2 fixes) |
| Scope | `src/core/` (shell, read model, state/tree core, validation, foundation CSS) and `src/shared/` (controls, pickers, media previews/portraits, scene presentation, date/place/name helpers, shared actions, CSS) |
| Method | Targeted source inspection, ownership/escape/disposal audits, static load/catalog checks, Node regression suite |
| Verdict | Stage 2 complete (pending independent reviewer verification and founder browser QA) |

## Scope audited

1. **Shell, navigation & search (`src/core/app-shell.js`)**
   - **Verified by reading:** `sharedSearchScope` (`app-shell.js:741-744`), `sharedSearchIsCurrent` (`746-752`), `cancelSharedSearch` (`754-759`), `flushSharedSearch` (`761-782`), `bindSearchInput` (`806-836`), `replaceSharedSearchBranch` (`842-904`), and `replaceSharedSearchMarkup` (`906-915`) isolate pending searches by module/project/language, honor IME composition, suspend during open modals, and preflight DOM paths before patching sibling nodes so active inputs keep focus and caret selection.
   - **Fixes recorded:** Topbar, navigation drawers, popovers, mobile triggers (`common:modules.modules` at `app-shell.js:931`), and Global Settings Diagnostics (`diagnosticsView` + `diagnosticsModeDescription` with `i18nT` and `appShellModuleLabel` guard) migrated to `i18nT` + `escapeHtml`.

2. **Media, thumbnails & scene presentation (`src/shared/`)**
   - **Verified by reading:**
     - [media-previews.js](../../../src/shared/media-previews.js): `createMediaPreviewRuntime` (`27-597`) enforces bounded LRU `policy.entries` / `policy.bytes` via `canFit` (`139-154`) and `makeRoom` (`163-176`), revokes object URLs in `release` (`80-90`), disconnects `observer` / `viewportObserver` and cancels `requestAnimationFrame` in `unmount` (`256-274`), and tears down caches on project/location changes in `lifecycle` (`276-289`). Consumers (`src/modules/albums/library.js:1273`, `src/modules/archive/archive-library.js:923-924`, `src/modules/archive/archive-image-view.js:38`) invoke `lifecycle()` / `unmount()`.
     - [portrait-thumbnails.js](../../../src/shared/portrait-thumbnails.js): `portraitThumbnailLimits` (`2-9`: `tiers: [128, 256, 512]`, `entries: 200`, `encodedBytes: 24 MiB`, `decodedBytes: 48 MiB`, `sourcePixels: 16 MP`, `concurrent: 2`) bounds decode/encode budgets; `remove` (`86-97`) calls `URL.revokeObjectURL` and `dispose` (`184-193`) unregisters schedulers and revokes all entries.
     - [scene-presentation.js](../../../src/shared/scene-presentation.js): `createSceneVisibility` (`235-338`) indexes into `cellSize = 400` uniform spatial cells past `scanLimit = 256`; `hydrateSceneLayer` (`341-365`) enforces frame limits/deadlines; `presentSceneLayer` (`368-373`) toggles canvas vs retained layers before paint.
     - [media-keyboard.js](../../../src/shared/media-keyboard.js) and [media-navigation.js](../../../src/shared/media-navigation.js) contain pure keyboard/navigation helpers with no unescaped `innerHTML` or object-URL allocations.
     - [media-and-album-model.js](../../../src/shared/media-and-album-model.js#L2-L5): `renderUploadDropzonePrompt` escapes `title` and `detail` and retains legacy `t(title)` solely for un-migrated Stage 3/4 callers (`albums/dialogs.js:809`, `albums/person-photo.js:1617`, `geneograph-pickers.js:4414`), while Stage 2 `resource-picker-media.js:107` supplies `i18nT('shared:mediaPicker.choosePhotos')`.

3. **State, read boundaries & validation (`src/core/`, `src/shared/`)**
   - **Verified by reading:**
     - [project-read-model.js](../../../src/core/project-read-model.js): `setProjectReadModelActive` (`11-28`) and `disposeProjectReadModel` (`30-43`) retain only the active project generation; `invalidateProjectReadModel` (`55-91`) evicts entries matching changed `PROJECT_READ_DOMAINS`; `acquireProjectReadModel` (`93-138`) checks project identity, domain revisions, and variant keys.
     - [project-read-providers.js](../../../src/shared/project-read-providers.js): `projectPeopleIndex` (`3-24`), `projectFamilyIndex` (`26-75`), and `projectRelationshipLabels` (`77-87`) expose frozen `readOnlyProjectMap` / `byParent` / `byChild` lookups without per-row full scans.
     - [state-tree-core.js](../../../src/core/state-tree-core.js): `normalizeTreePalette` (`525-539`) validates `#rrggbb` hex values before inline CSS style injection; `treePaletteRowsMarkup` (`808-846`) and `treeSettingsPersonPreview` (`802-806`) escape rendered markup; `treeSettingsPersonName` (`848-856`) limits sample name translation strictly to `person.projectId === 'p1' && treePersonHasSampleNames(person)`. Kept cohesive; Tree Settings `i18nT` migration belongs to Stage 3 Family Tree.
     - [validation.js](../../../src/core/validation.js): `prepareProjectDraft` (`81-112`) separates untrusted detached draft validation (`projectDraftValueError` + `structuredClone` + `validateProjectDraft`) from seed-warning checks in `validateSampleData` (`1648+`). Kept cohesive pending Stage 4 validation refactoring per [roadmap.md](../roadmap.md).

4. **Shared filters, sort, pickers, actions & CSS (`CR-008`, `CR-009`, `CR-010`)**
   - **Fixes recorded:**
     - Escaped `option.value` in page-size action menu markup at [shared-actions.js:1781](../../../src/shared/shared-actions.js#L1781). Kept `shared-actions.js` cohesive across its three internal domains (project metadata/CRUD, menus/sheets/modals/toasts, escaping/Quill helpers).
     - Inspected remaining shared `.innerHTML` sites across `filter-fields.js`, `filter-interactions.js`, `inspector-sort.js`, `resource-picker*.js`, `entity-link-pickers.js`, `upload-staging.js`; all interpolations use `escapeHtml(...)` or trusted static icons/IDs, and authored record titles in [resource-picker-records.js](../../../src/shared/resource-picker-records.js) (`112`, `172`, `271`) were switched from legacy `t(...)` to `localizedDataFieldValue(..., projectId)`.
     - Protected global classic-script load order (`CR-009`) with [test-global-load-contract.cjs](../../../tests/shared/test-global-load-contract.cjs).
     - Removed all 13 `!important` rules in `src/shared/resource-picker.css` and 1 in `src/shared/controls.css`; verified and documented the remaining justified `!important` exceptions in [code-style.md](../../code-style.md#css-and-localization) (`foundation.css` mobile shell drawers, `module-filters.css:580-581, 728-730, 892`, and `relationship-forms.css:1190-1192, 2616, 3197`).

## Stage 2 localization status

| Owner | Status | Notes |
| --- | --- | --- |
| `src/core/app-shell.js` | Complete (`common`, `settings`) | Migrated to `i18nT` + `escapeHtml`; legacy `t()` remains only in untouched helpers outside Stage 2 shell/Diagnostics scope as noted |
| `src/shared/resource-picker*.js`, `entity-link-pickers.js`, `upload-staging.js` | Complete (`shared`) | Temporary `rpText()` compatibility shim retained at `resource-picker.js:69-73` for un-migrated Stage 3/4 callers (`albums`, `archive`, `geneograph`, `notes`) |
| `src/shared/person-name-helpers.js`, `genealogy-date-editor.js`, `date-and-place-fields.js` | Complete (`shared`) | UI labels/placeholders migrated to `i18nT('shared:...', { defaultValue })` |
| `src/shared/media-and-album-model.js`, `filter-fields.js`, `inspector-sort.js`, `project-activity.js`, `genealogy-dates.js`, `tree-seed-model.js` | Partial / Legacy compat | Retain `t(...)` / `translateText(...)` for Stage 3 module-defined filter/sort/activity/dropzone inputs; authored values are escaped and kept outside translation |
| `src/core/state-tree-core.js`, `validation.js` | Deferred (Stage 3 / N/A) | `state-tree-core.js` Tree Settings strings follow Stage 3 Family Tree; `validation.js` errors stay programmatic/canonical |
| `src/shared/project-read-providers.js`, `media-previews.js`, `portrait-thumbnails.js`, `scene-presentation.js`, `media-keyboard.js`, `media-navigation.js` | Not applicable | Data/projection/rendering mechanics with no user-facing template strings |

## Limits and delegated browser QA

- Automated checks run under Node (`v26.13.0`) after all source edits; live DOM layout, keyboard traversal, responsive drawers (`<= 640px` / `<= 900px`), and EN/RU rendering across popovers, pickers, and Diagnostics require founder browser QA against `bin/`.
- `CR-008`, `CR-009`, and `CR-010` remain `fixed-pending-verification` in [findings-register.md](../findings-register.md) until independent reviewer confirmation and founder acceptance.
