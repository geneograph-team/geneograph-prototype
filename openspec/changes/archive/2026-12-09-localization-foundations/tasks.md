## Implementation

- [x] Link localized sample Place selections to the canonical Place (`placeTextMatches`, `resolvePlaceInputValue`) and remove legacy value translation from place and geocoder names (CR-050, CR-051).
- [x] Add per-segment sample search aliases and the localized placeholder-father label (CR-052, CR-053).
- [x] Move the sample provenance contract into `src/localization/sample-provenance.js`; load it after `localization/i18n.js`.
- [x] Thin `peopleText`, share `readPeopleFormControl`, and remove load-order `typeof` guards in migrated People owners.
- [x] Emit semantic Insights template and role keys; render canonical English with `lng: 'en'`; remove the English→key maps (CR-054).
- [x] Load the real i18next adapter and provenance in partial-load regression suites (`tests/shared/i18n-test-context.cjs`).
- [x] Localize sidebar timeline titles, details, places and imported "Death of …" facts through the owning record's provenance; retire the legacy `'Death of …'` dictionary entries.
- [x] Run the maintained suite, catalog check, build and bundle syntax check.
- [x] Consolidate display owners: `personRecordLabel` (canonical) and `peopleDisplayPersonName` (localized) replace the Places, Insights, relationship-editor and seed person-label copies; `getPlaceEventDisplay` replaces `timelinePlaceLabel`; remove display-owner `typeof` guards and dead fallbacks.

## Verification

Checkpoint 1 and checkpoint 2 founder QA passed 2026-12-08.

- [x] Founder QA (EN/RU): select and retype localized Whiskerfield places in Add/Edit Person, Burial and Baptism; confirm no new Place is created and edited names save as authored.
- [x] Founder QA (EN/RU): search People by partial Russian and English sample name parts; placeholder parent shows "Unknown father"/"Неизвестный отец".
- [x] Founder QA (EN/RU): Review Center findings, role labels, evidence and search in both languages; switching language does not change stored finding text.
- [x] Founder QA (EN/RU): Tree settings person preview, Tree inspector hero and "View profile", Places filters/inspector person names, timeline and Notes/link-picker place labels, Review Center search.

## Family Tree slice (#669)

- [x] Add the `tree` namespace; migrate toolbar, canvas, empty state, placeholders, parental picker, branch labels and layout status; remount the tree shell on language change.
- [x] Cache ELK diagnostics as canonical subject IDs and reason keys; render names and reasons at display time.
- [x] Return localized relationship validation and unlink messages from `relationship-editor.js`; consumers stop re-translating; remove `connectRelativeText`.
- [x] Let `openAddPersonModal(options)` own its localized title and subtitle for every entry point.
- [x] Migrate the connect dialog, New relative popover, shared relationship list and person inspector chrome.
- [x] Gate a derived spouse surname by the spouse record's provenance; cover authored wife with a seeded husband.
- [x] Run the maintained suite, catalog check, build and bundle syntax check.
- [x] Founder QA (EN/RU): Family Tree toolbar, picker, canvas controls, placeholders, layout status, connect dialog, New relative popover, add-relative modal headings, relationship list, person inspector and sidebar timeline.

## Notes slice (#670)

- [x] Add the `notes` namespace and `shared:richText.*`; migrate the sidebar, filters, list, editor header, sections, bulk bar, menus, modals, toasts and collection picker.
- [x] Resolve note titles, checklist items and collection names/descriptions through record provenance; field sessions keep canonical text on no-op edits and mark real edits authored.
- [x] Search matches stored and displayed text; duplicates copy canonical content with a localized suffix.
- [x] Keep Archive file/source lists and Places event labels as `data-i18n-legacy` islands for #671/#673.
- [x] Run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): Notes sidebar and collections, filters, list rows and excerpts, editor header and save status, rich-text toolbar, checklist, linked records, related notes, bulk actions, collection picker and delete/unlink dialogs.

## Archive slice (#671)

- [x] Add the `archive` namespace; migrate the sidebar, toolbar, filters, library rows and tiles, sources view, inspector, create/rename/source/move/link/unlink/delete dialogs, action menus, document viewer, upload and image viewer.
- [x] Resolve folder names and source fields through record provenance; display and canonical folder paths are separate and search indexes both; rename and source forms keep canonical text on no-op edits and mark real edits authored.
- [x] Remove the Notes legacy islands around Archive file/source lists and the remaining Archive `localizeUI` calls.
- [x] Regression for seed, original and edited folder names and source fields (`tests/shared/test-i18n-foundation.cjs`); run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): Archive sidebar and breadcrumbs, folder and file rows (details, tiles, images), search by English and Russian folder names, filters and chips, sources view, file/folder/source inspector, new folder, rename, source form, move and bulk move, link pickers, unlink and delete dialogs, document viewer and upload.

## Albums slice (#672)

- [x] Add the `albums` namespace; migrate the library shell, sidebar, browser, list and cards, selection bar, inspector, photo edit and rename, album create/edit/delete, remove-from-album, add photos and add-to-album dialogs, filters and chips, person avatar control, person-photo picker and adjuster, lightbox and tagging, photo and person menus, unlink and permanent-delete dialogs, and toasts.
- [x] Resolve photo titles, captions, free-text places and album names/descriptions through provenance; edit sessions keep canonical text on no-op edits and mark real edits authored; search indexes stored and displayed text.
- [x] Retire the `archiveDocumentLabel` shim, remove Albums `localizeUI` calls except the shared filter builders (#309), and remove the dead `personPhotosAdder` modal and person-photo choose stage.
- [x] Regression for seed, unchanged and edited photo and album fields and search (`tests/shared/test-i18n-foundation.cjs`); run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): Albums sidebar and views, search by English and Russian titles, filters and chips, grid/list cards, selection bar, inspector edit (title, caption, place, date) on unchanged and edited sample photos, album create/edit/delete, add photos and add-to-album, lightbox tagging and face areas, person-photo picker and adjuster, photo and person menus, unlink and permanent delete, toasts.

## Places slice (#673)

- [x] Add the `places` namespace; migrate the page shell, sidebar and country tree, toolbar, list, map status and instructions, map legend and context menu, route popover and route summary, review page and groups, inspector, filters and chips, place and saved-filter menus, editor with suggestions and validation, delete, merge and saved-filter dialogs, and toasts.
- [x] Resolve place names, alternative names and saved filter names/descriptions through provenance; the editor and saved-filter form keep stored text on unchanged saves and mark real edits authored; search matches stored and displayed names.
- [x] Store duplicate reasons as keys, pass catalog keys to map status, and add the shared `projectedEventTitleText` owner for projected event titles (timeline, Places, Archive, Notes); remove the last `data-i18n-legacy` islands and the `Places review:` legacy entries.
- [x] Regression for place, alternative-name and saved-filter display, editor canonical mapping and event titles (`tests/shared/test-i18n-foundation.cjs`); update Places test stubs; run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): Places sidebar, country tree and saved filters, list and map views, search by English and Russian names, filters and chips, map status and loading/failure states, add/move on map with instructions and radius errors, map context menu, route popover and summary, review groups with dismiss/restore/reason edit, duplicate pair inspector, inspector sections and event rows, editor rename of a sample place (unchanged and changed), alternative names, merge and delete dialogs, saved filter create/edit/delete, toasts.

## Projects slice (#674)

- [x] Migrate the project library and open-project pages to the `projects` namespace: sidebars, welcome and search, project cards and counts, continue card, hero and chips, module shortcuts, activity lists and pagination, insights (hints) card with plural copy, sync cards, settings page and unsaved-settings dialog, move dialog, project menu, create, rename, cover, cover-photo and delete dialogs, and toasts.
- [x] Display project name and description through provenance and the generated `Local project` status through a key; key project date labels, project and people counts; localize activity titles, verbs, units and generated labels at render time while stored events keep canonical English; show live activity records through the shared display owners.
- [x] Support catalog-rendered `data-toast` messages (`data-toast-translated`); update the activity, i18n foundation tests; run the maintained suite, catalog check and build.
- [x] Migrate GEDCOM import (`projects:gedcom.*`): import and result modals, report rows, outcomes, attachment and download summaries, matching reasons and status, import errors with line detail; write generated defaults in the interface language at import; stop translating file-provided `EVEN TYPE` text; update the GEDCOM import, matching-status and multilingual-matching tests.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): project library (search, sort, grid/list, empty and no-match states, cards, menu), continue card, recent activity card, open project hero (title edit, status, dates, description, chips), shortcuts, activity tab with expand/show more, insights card states (checking, clear with dismissed/disabled qualifiers, contradictions, warnings, places, photos), sync cards, settings (identity save, cover styles and photo picker, location, privacy), unsaved-settings dialog, create, rename, cover, move and delete dialogs, toasts; GEDCOM import in RU and EN (modal, progress, result report, outcomes, attachment statuses, place matching status and retry, an invalid-file error with line number, generated fact types and Imported collection name).

## Geneograph scene and rendering slice (#675)

- [x] Add the `geneograph` namespace; migrate card, connector, placeholder, resize, crop, port, link-status and item-filter copy to keys; remove the scene `localizeUI` walks for mounted cards and connector groups.
- [x] Display board people, text and sticky content (with Delta formatting), panel titles, board image names and linked places through provenance and shared display owners; keep stored names for matching, relinking and place references.
- [x] Keep sample board text localized after undo, redo, cancelled gestures and failed transactions by rebinding the seed board's nested objects; add the missing sample catalog entries for the board's `Adopted` label and Dave's surname.
- [x] Update the Geneograph renderer, scene, sync and i18n foundation tests; run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): sample board cards in every semantic-zoom stage and card style (names, maiden names, dates, places, living status, portrait and details labels), sticky and text content after edits and after undo/redo, panel titles, place and image nodes, connector and family-rail labels, item filter menu, image crop toolbar, graphics-status message, and switching language with the board open.

## Geneograph editor, controls and pickers slice (#676)

- [x] Migrate the editor toolbar, layers sidebar, inspector, paint popover, connection and creation tools, context menus, card settings, history toasts and every picker, person, relative, place, image and avatar dialog to `geneograph:` keys; mark their roots `data-i18n-migrated` and remove the editor's `localizeUI` calls.
- [x] Add shared label owners for patterns, arrows, connection purposes, gender, paint subjects and node types; give paint targets a `subject` so action phrases are whole keys; localize the board color palette names.
- [x] Start inline rich-text, panel-title and person-dialog edits from displayed text and keep the stored sample value when the user submits it unchanged; give new panels and text nodes localized default text.
- [x] Remove the `rpText` shim and the `richTextCallerLabel` bridge; give `createPhotoUploadDraft` coded, localized validation errors so Geneograph no longer matches English messages.
- [x] Update the board layout, board palette and editor responsiveness tests; run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): toolbar and overflow menu, connection and shape tool popovers, layers sidebar (rows, search, empty states, visibility and lock toggles), inspector for person, text, sticky, panel, shape, image, place, drawing and connection selections and multi-selection, paint popover and palette names, object and canvas context menus, person card settings, add person and relative dialogs (validation, possible matches, parent links), place picker, image and avatar pickers (upload errors, counts, replace), inline editing of sample sticky, text and panel titles (unchanged text stays localized after switching language; edited text stays as typed), undo/redo toasts, relationship date labels, and switching language with each dialog open.

## Geneograph library, sync review and export slice (#677)

- [x] Migrate the library sidebar and home, collection chooser and dialogs, board and collection menus, delete dialogs, board details and settings dialogs, add-to-board, sync review, unlink and export dialogs and the export menu to `geneograph:` keys; mark their roots `data-i18n-migrated` and remove the module's remaining `localizeUI` calls.
- [x] Display board titles, descriptions and collection names through provenance owners in the library, search, inspector header, Projects activity, export filenames and SVG title; edit them through field sessions and mark changed sample fields authored.
- [x] Display sync review descriptors through an enumerated key map and relationship values through the People label owners; keep review error identifiers as `code`.
- [x] Give board file errors stable codes and export results a `messageKey`, so no caller compares English messages.
- [x] Display board copies of sample Tree people with the Tree person's localized name while the stored name still matches (founder decision, option A); keep stored names and matching canonical.
- [x] Update the sync, board layout, PNG export, scene visibility, activity and i18n foundation tests; run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): library sidebar and home (views, counts, empty states, search by translated title), collection chooser, create and edit collection (unchanged sample name stays localized; edited name stays as typed), board and collection menus, delete board and collection dialogs, board details and settings dialogs, add people to a board from Tree (status counts, toasts), sync review (rail statuses, filters, field labels, relationship values, errors and refresh, Apply toast), unlink dialog, export menu, `.ggboard` export and import (success, cancel and invalid-file toasts), image export dialog (size, warnings, errors), and switching language with each dialog open.

## Product tour slice (#678)

- [x] Add the `tour` namespace with step titles and bodies keyed by step id, the welcome and finish cards, action labels, module map, progress, Continue-to labels, Places map fallbacks and the Tour closed toast; mark the overlay `data-i18n-migrated`.
- [x] Remove `RU_TOUR_CARD_COPY` and the tour-only legacy `RU_UI_TOUR` entries; display module names through `appShellModuleLabel`.
- [x] Run the maintained suite, catalog check and build.
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): welcome and finish cards, every module's steps (titles, bodies, progress, Back/Next and Continue-to labels), Browse modules map and Return to tour, Skip tour, Tour closed toast and Resume tour, Places map fallback text when the map is unavailable, and switching language while the tour is open.

## Fink round-trip evidence (#679, closes #555)

- [x] Confirm `project.inlang/settings.json` covers every registered namespace; `check-localization-catalog.cjs` enforces the match with `GENEO_I18N_NAMESPACES` (now including `tour`).
- [x] Confirm the catalogs use only formats the inlang i18next plugin round-trips (nested keys, v4 plural suffixes, plain `{{placeholders}}`, no format options or `$t()` nesting).
- [x] Founder: on a non-default branch in Fink, edit `common:nav.backTo` (interpolation), the `people:directory.peopleCount` plural forms and `sample:projects.p1.name`, for EN and RU; open the PR from that branch without merging.
- [x] Verify the PR diff keeps key order, plural suffixes and `{{placeholders}}`, and run `node scripts/check-localization-catalog.cjs` on the branch; record the evidence in #555. The founder reported the round-trip passed and closed #555 on 9 December 2026.

## Legacy engine retirement (#680)

- [x] Move the last legacy callers to keys or display owners: shared filter fields and schema labels, sort menus, genealogy date types and validation, resource and entity link pickers, Tree Settings, notifications and the profile name, kinship labels, living status chips, person-panel photo titles, project activity sample labels, MapLibre canvas labels and literal toasts; convert Publish's four strings and leave the rest of Publish deferred.
- [x] Audit Russian rendering in the browser with the legacy translators instrumented (each module, its menus and dialogs, and detail panels) until no translation is attributed to the engine.
- [x] Prove by consumer scan that nothing in `src/` or `scripts/` references the legacy globals, then delete the nine legacy dictionary and runtime files, the mutation observer, the `data-i18n-migrated`/`data-i18n-skip`/`data-toast-translated` markers and the `translated` toast option; move language startup into `i18n.js` and the continuation key into `shared-actions.js`.
- [x] Update the catalog check to assert the two remaining localization scripts and the tests that sliced or stubbed the legacy engine; run the maintained suite, catalog, global-load and build checks.
- [x] Compare EN/RU cold and warm module switches against the pre-deletion build (same browser, sample project, one run each).
- [x] Founder QA (EN/RU, accepted in #689 on 9 December 2026): every module, its menus, filters, sort, pickers and dialogs; Tree Settings; notifications and profile popovers; date validation messages; kinship and living labels; toasts; language switch from Settings; authored records named like UI words (for example a person named "Archive") stay as typed.
