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

## Architecture and data boundaries

- Follow the owning module or shared mechanism in the [source map](source-map.md). `src/index.html` determines classic script and CSS order. No duplicate top-level bindings; initialize after dependencies. Reuse shared controls, icons from `src/core/icons.js`, date/place, relationship, media and picker helpers instead of local clones.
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

For examples, see the frame request/cancel helper in [scene presentation](../src/shared/scene-presentation.js) and active-project disposal in [project read model](../src/core/project-read-model.js). Use existing owners instead of introducing a general framework.

## DOM and imported content

Treat authored, imported and external text as untrusted. Prefer `textContent` or safe DOM APIs for plain text; existing templates may interpolate only trusted markup or values escaped for their actual context. The shared `escapeHtml()` in [shared actions](../src/shared/shared-actions.js) is suitable for text and quoted HTML attributes, not URL, CSS or JavaScript contexts. Validate URL schemes and destinations according to the owning workflow. Do not interpolate untrusted strings into executable attributes or markup.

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

## CSS and localization

Use approved semantic UI tokens; `src/core/palette/geneograph-v3.css` owns palette values, `src/core/foundation.css` aliases/resets, `src/shared/controls.css` reusable controls, and feature/shared owners their layouts and variants. Board-authored colors are separate content values. Reconcile the owning selector and load order instead of stacking overrides or unnecessary `!important`; justify any required compatibility exception.

Example: use the shared `.app-search-field` wrapper and its focus-within behavior for applicable search inputs; do not assume an input with no outline has no focus indicator, or that a declared border is visible without browser evidence. Preserve keyboard focus, semantics, contrast and non-hover access. Review EN/RU, both themes and responsive states.

Localize new visible strings, tooltips, errors, empty states and accessible names in English and Russian; keep canonical fields independent of display labels. Use existing translation mechanisms and run `node scripts/check-localization-catalog.cjs` after localization edits.

## Verification and enforcement

See [test protocol](../tests/README.md) for executable checks, [review charter](code-review/README.md#standards-and-enforcement) for current enforcement coverage and open gaps, and [AGENTS.md](../AGENTS.md#6-verification-and-completion) for acceptance gates. Existing conventions are not evidence of automatic enforcement. Do not add a linter, test runner, dependency or CI rule without approval.
