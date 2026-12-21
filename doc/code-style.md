# Code style and implementation conventions

**Scope:** New and modified GeneoGraph prototype code. [AGENTS.md](../AGENTS.md) owns permissions and verification gates; [source map](source-map.md) owns file and dependency boundaries; the [data contract](project-data-contract.md) owns canonical fields. This is not a migration or a mandate to reformat legacy files.

## Applying the standard

- **Required:** preserve established architecture, formatting of new code, safety and ownership constraints, localization and accessibility. Explain necessary compatibility exceptions; obtain approval when a protected boundary or agreed requirement changes.
- **Recommended:** prefer the examples below for readable, maintainable code; adapt to the owning module when a more suitable pattern already exists.
- **Tolerated legacy:** older inline braces, compact CSS, uneven formatting, large files and global helpers exist. Do not spread inconsistencies or reformat unrelated code. Size alone is not a defect; review cohesion, dependencies and actual change risk.

## Formatting and naming

JavaScript uses Allman braces, four-space indentation, single-quoted strings and semicolons. Follow [EditorConfig](../.editorconfig) and [Git attributes](../.gitattributes) for encoding, line endings and final newlines; preserve binary assets. Match surrounding indentation in HTML templates and existing shell markup rather than reformatting the file. Template literals are appropriate for markup and interpolation; keep expressions readable.

Recommended naming: camelCase functions and local variables, UPPER_SNAKE_CASE for stable shared constants, descriptive domain prefixes for classic-script globals, and existing kebab-case CSS classes/data attributes. Use verbs for actions and predicates for boolean queries. Preserve canonical machine identifiers and externally serialized fields. Prefer meaningful names to generic helpers such as `handleData`.

Example adapted from [People directory](../src/modules/people/directory.js):

```javascript
function peopleProfilePerson(personId, projectId = currentProjectId())
{
    return projectPeopleIndex(acquireProjectReadModel(projectId))
        .eligibleById.get(personId) || null;
}
```

Avoid new one-off global aliases and unrelated formatting sweeps. Existing `try { ... }` or small inline callbacks may remain compact when readable.

## Simplicity-first architecture

**Required: KISS (Keep It Simple), YAGNI (You Aren't Gonna Need It) and pragmatic reuse.** Prefer the simplest complete implementation that preserves approved behavior, correctness, data integrity, accessibility, lifecycle and performance. Complexity must solve a demonstrated requirement; speculative extensibility is not a requirement.

Consider the following alternatives in order as a heuristic, not a rigid mandate:

1. Eliminate unnecessary behavior or code, without silently changing approved product behavior.
2. Reuse native browser/language APIs or a dependency already installed.
3. Consolidate equivalent existing mechanisms at the real owner, after tracing consumers.
4. Adopt a mature, focused package when it reduces total complexity compared with maintaining custom code.
5. Implement custom logic where domain semantics or concrete constraints require it.

Compare packages by fit, maintenance, security, license compatibility, bundle/runtime cost, offline operation, integration and replacement cost. Pin dependencies through the current npm/Rollup pipeline; obtain required founder approval before introducing dependencies or protected build/deployment changes. A wrapper is justified by a real ownership, integration or test boundary, not speculative interchangeability.

Keep one authoritative owner and source of truth per mechanism or state. Prefer explicit inputs, direct data/control flow, ordinary functions and composition. Avoid parallel state/caches, universal managers, unnecessary intermediary layers, generic event buses, duplicated mechanisms and accumulated fallback paths. Share genuinely common mechanisms, not different domain policies that happen to look alike. Remove superseded code only after checking all producers, consumers and legitimate compatibility boundaries.

Measure performance before adding caching, scheduling or indexing complexity; retain necessary existing performance contracts. Size, duplication and complexity metrics are investigation leads, not automatic refactoring requirements. Split along cohesive responsibilities only when it reduces change coupling; fewer lines, smaller files or a higher review score are not goals by themselves. Preserve the existing static prototype architecture unless a separately approved change has evidence of benefit. No framework migration or production-stack decision is implied.

## Architecture and data boundaries

- Follow the owning module or shared mechanism in the [source map](source-map.md). `src/index.html` determines classic script and CSS order. No duplicate top-level bindings, including repeated function declarations (`tests/shared/test-global-load-contract.cjs` checks this); initialize after dependencies. Reuse shared controls, icons from `src/core/icons.js`, date/place, relationship, media and picker helpers instead of local clones.
- Use project-scoped IDs and lookups; preserve authored evidence and distinct family memberships. Board-local records and UI state must not silently mutate canonical people or project records. Untrusted import preparation must use detached validation; warning-only seed checks are not sufficient.
- Apply mutations through the owning command/helper and record the affected project and domains at the existing mutation boundary. Preserve cancellation/rollback and downstream links. Do not invent a universal transaction layer; check the actual owner and consumer paths.
- Use the existing [project read model](design-document.md#project-read-model-and-performance), declared domain revisions, variants and disposal. Separate list projections from single-record detail; avoid whole-collection scans inside row rendering. Borrow canonical records for reads, not writes through cached projections.
- Do not copy npm libraries into `src/` or reference `node_modules/` from the shell. Use the existing build, pinned packages, and project-authored ELK wrappers in `src/shared/elkjs/`. Public browser tokens belong to deployment configuration; never commit credentials. Keep manual place creation usable without geocoding/maps.

Prefer the existing indexed lookup shown above over rebuilding a person list for each rendered row, or resolving a record from another project merely because its ID matches. See [read providers](../src/shared/project-read-providers.js) and [mutation tracking](../src/core/bootstrap.js). The legacy broad invalidation path is a fallback, not the preferred boundary for new work.

## Function design and lifecycle

Recommended patterns:

- Give each function a coherent purpose, explicit inputs and a meaningful result. Separate pure calculation from DOM rendering and mutations where it improves testability; reuse a shared mechanism only when the ownership and semantics genuinely match.
- Document non-obvious invariants, side effects, ownership, cancellation and units; use concise JSDoc for contracts that cannot be inferred from names. Do not narrate obvious statements or invent type annotations solely for style.
- For asynchronous operations, capture project/request identity, reject obsolete results, distinguish deliberate cancellation from failure, and release owned resources in the existing lifecycle. Use `try`/`finally` where cleanup is required; report contextual errors through the established UI or diagnostics mechanism. Do not hide failures with indiscriminate guards.
- Pair listener registration, animation frames, workers, timers, object URLs and retained caches with their owning teardown. A view switch, project switch, replacement or cancellation must not leave obsolete work active. Keep display-only changes separate from authored data.
- Keep each `bind*` function under 150 lines. When a view's listeners outgrow that, have the main binder call named top-level section binders in their original order. Pass shared values as arguments, and keep per-field state in one named object (for example `combo` in `bindPlaceCombobox`) instead of a long closure.
- Keep a large dialog or popover opener as a short orchestrator. It creates one named context object (for example `picker` in `openNoteCollectionsModal`), turns the dialog's mutable `let`s into one state object, and passes the context to `*State`, `*Markup` and `bind*` helpers in the original order. Move a long event handler into a named function that takes the context and the event.

For examples, see the frame request/cancel helper in [scene presentation](../src/shared/scene-presentation.js) and active-project disposal in [project read model](../src/core/project-read-model.js). Use existing owners instead of introducing a general framework.

## DOM and imported content

Treat authored, imported and external text as untrusted. Prefer `textContent` or safe DOM APIs for plain text; existing templates may interpolate only trusted markup or values escaped for their actual context. The shared `escapeHtml()` in [rich-text.js](../src/shared/rich-text.js) is suitable for text and quoted HTML attributes, not URL, CSS or JavaScript contexts. Validate URL schemes and destinations according to the owning workflow. Do not interpolate untrusted strings into executable attributes or markup.

Illustrative example:

```javascript
// Preferred for plain text.
title.textContent = personName;

// Existing template style when markup is needed.
title.innerHTML = '<strong>' + escapeHtml(personName) + '</strong>';

// Avoid: unescaped authored data interpreted as markup.
// title.innerHTML = '<strong>' + personName + '</strong>';
```

Keep imported DOCX HTML on the existing DOMPurify-based `sanitizeImportedDocumentHtml()` path shared by [Archive](../src/modules/archive/archive-documents.js) and [Resource Picker](../src/shared/resource-picker-media.js). Do not bypass sanitization or PDF viewing safeguards. Review affected sinks and consumers; a helper's existence does not prove that every sink is safe.

**Sanctioned raw HTML pattern and allowlisted sinks (CR-010):**
- New standalone components must prefer `document.createElement` and `.textContent`. Existing template-literal views may use `.innerHTML` only when every interpolated record, imported, or localized value is escaped with `escapeHtml()` (remembering that `i18next` runs with `escapeValue: false`, so HTML templates must escape `i18nT(...)` outputs too), or produced by a sanctioned internal helper.
- Only pre-sanitized HTML pipelines may bypass `escapeHtml()`: `sanitizeImportedDocumentHtml()` (DOMPurify-backed) for imported `.docx` previews, sanitized Quill rich-text deltas/notes HTML, and static icon SVG constants from `src/core/icons.js`. Never interpolate external URLs without validating `http:`/`https:` protocol via `new URL(...)`.
- Identifiers and enum values are interpolated as trusted tokens. Any that arrive from a file or other untrusted input must be validated to the app's token shape at the import boundary (as `.ggboard` identifiers are) or escaped at the sink.

## CSS and localization

Use approved semantic UI tokens; `src/core/palette/geneograph-v3.css` owns palette values, `src/core/foundation.css` aliases/resets and shared shell rules (with `core/mobile-shell.css`, `core/global-settings.css` and the late `core/mobile-drawers.css`), `src/shared/controls.css` reusable controls, and feature/shared owners their layouts and variants. Board-authored colors are separate content values. Reconcile the owning selector and load order instead of stacking overrides or unnecessary `!important`; justify any required compatibility exception.

**Viewport breakpoints (#848):** layouts change only at 390, 600, 900, 1180 and 1920 px. Write `max-width: N` for "N and below" and `min-width: N + 1` for "above N"; scripts compare with `BREAKPOINTS` from `src/core/runtime-config.js`. `tests/shared/test-breakpoints.cjs` rejects other viewport widths. When a component needs to adapt between them, use a container query, fluid sizes or the measured toolbar folding instead of a new breakpoint.

**CSS `!important` (CR-008):** the open mobile and tablet drawers (`body.mobile-details-open` inspectors and `body.mobile-sections-open` sidebar) need no `!important`: their geometry lives in `src/core/mobile-drawers.css`, which `src/index.html` loads after every module stylesheet, so it wins by load order. A module that needs a different value in the open drawer uses a more specific selector (the Albums, Archive, Places and Geneograph inspectors' `padding-top: 0`), and a rule that must not apply while the drawer is open excludes `body.mobile-details-open` (Product tour previews, the expanded Archive image). The remaining declarations each need precedence that the cascade cannot give: the mobile `.mobile-choice-sheet` geometry in `src/core/mobile-shell.css` and its `.relative-popover` bounds in `relationship-forms.css`, which override inline menu coordinates; `[hidden]` guards over component `display` rules (the genealogy date editor parts in `foundation.css`, the Diagnostics settings panel, Notes editor parts, Geneograph rich-text and maiden-name parts, the Place editor and the Add person form); the narrow-screen `.topbar-popover` position over the inline coordinates set by `openTopbarPopover`; other inline geometry written by scripts or vendors (mobile `.shared-filter-panel.is-mobile` coordinates, the narrow Geneograph connection tool panel, the Quill tooltip in Notes, cropped portrait photos and the export snapshot stage in `canvas.css`, and the Albums tagging photo surface in `photo-workspace.css`); Quill tooltip `ql-hidden` precedence over its editing display; the Family Tree sync review's text buttons' `font-size` over its `button { font: inherit }` reset; and the product tour's reduced-motion guard. Do not add another without the same justification. Shared pickers (`resource-picker.css`) and shared controls (`controls.css`) must not rely on `!important` overrides—prefer scoped selectors and CSS custom properties instead.

Example: use the shared `.app-search-field` wrapper and its focus-within behavior for applicable search inputs; do not assume an input with no outline has no focus indicator, or that a declared border is visible without browser evidence. Preserve keyboard focus, semantics, contrast and non-hover access. Review EN/RU, both themes and responsive states.

Follow the [interface text glossary](ui-text-glossary.md) for terms and wording. Localize visible interface strings, tooltips, errors, empty states, feedback and accessible names in English and Russian (other configured languages may be partial and fall back to English); never compare the language to a code to pick a locale or skip a translation: use `i18nLocale()`, `i18nLanguage()` or `i18nIsFallbackLanguage()`. Keep canonical fields independent of display labels. **Identifiers are keys or codes, never display text:** logic, plans and errors carry semantic catalog keys, only rendering produces words, and no code compares or maps English UI phrases (see [identifiers](localization-architecture.md#2-minimal-translation-api--conventions)). **Never translate authored or imported research content outside trusted built-in Whiskerfield sample records**, including Family Tree card fields and Geneograph object/card text and layer names. Localize system-generated labels and structured date/number formatting separately. Sample translations must resolve by trusted project and stable record/field identity, not matching text; language switching must never mutate canonical records.

The implemented localization foundation (#555) uses locally bundled i18next with semantic keys, EN/RU JSON catalogs, safe interpolation and language-appropriate plurals. All modules use it; the legacy exact-string engine was retired in #680 (Publish keeps literal English until it is reactivated). Localize text where it is produced, with a catalog key or a sample provenance display owner, and pass display-ready text to shared components; nothing translates the DOM afterwards. Every count of selected records uses `selectedCountText()` in `shared/module-toolbar.js`, not a module key. Keep real data out of the catalogs. Run `node scripts/check-localization-catalog.cjs` to validate the catalogs, and `node tests/shared/test-i18n-literal-keys.cjs` to check literal keys passed to `i18nT` and recognized fixed-prefix module helpers against all catalog languages. Runtime missing-key diagnostics cover exercised dynamic lookups; use `i18nExists` for optional translation probes. See the [localization architecture](localization-architecture.md#2-minimal-translation-api--conventions). See the [review roadmap](code-review/roadmap.md#localization-migration) for tracking.

## Verification and enforcement

See [test protocol](../tests/README.md) for executable checks, [review charter](code-review/README.md#standards-and-enforcement) for current enforcement coverage and open gaps, and [AGENTS.md](../AGENTS.md#6-verification-and-completion) for acceptance gates. Existing conventions are not evidence of automatic enforcement. Do not add a linter, test runner, dependency or CI rule without approval.
