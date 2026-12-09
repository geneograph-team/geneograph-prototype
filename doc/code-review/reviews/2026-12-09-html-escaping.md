# HTML escaping review (#693, CR-010) - 2026-12-09

Risk-based review of where authored, imported and external text reaches HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, attribute strings). Founder direction: verify by actual source-to-sink risk, fix only confirmed paths, no blanket sink rewrite.

| Field | Value |
| --- | --- |
| Date | 2026-12-09 |
| Reviewer | Local workspace agent |
| Head | `ce7f5f4` on `default` |
| Method | Static template scan, browser payload probes per trust boundary, targeted source reads |
| Result | One confirmed path (CR-058, fixed); all other boundaries escaped or structurally safe |

## Method

- **Static scan.** A disposable tokenizer listed every `${...}` inside HTML-like template literals in `src/` that is not directly wrapped in `escapeHtml(...)`: 2,659 interpolations. They were triaged by value source. Almost all are markup returned by render helpers (which escape internally), escaped translations, numbers and geometry, booleans/class toggles, static icons, or internal enum and ID values. The remainder were read at the source.
- **Browser probes** (local build, sample project). A payload of the form `P1"'><img src=x data-xp=1 onerror=...>` was prepended to each authored text field, and a mutation observer reported any payload that became a live element.
- **Coverage.** Every module, inspector and record route, the main dialogs and pickers, the search fields and the Geneograph board were exercised. Imported `.ggboard` files were probed field by field, including identifiers.

## Review table

| Path | Source | Sink | Verdict |
| --- | --- | --- | --- |
| Project, People, Family Tree, Albums, Archive, Notes, Places views and inspectors | Authored record text (558 fields in the sample project: names, titles, captions, notes, places, sources, file names, folders, collections, saved filters) | Template `innerHTML` | Escaped by `escapeHtml` or display helpers; no live markup |
| Edit/link/delete dialogs and shared resource pickers (about 60 opened) | Same records | Modal templates | Escaped; no live markup |
| Module search fields | Typed query echoed in empty states and highlights | Template `innerHTML` | Escaped; no live markup |
| GEDCOM import preview, result and imported project | GEDCOM `NAME`, `PLAC`, `SOUR`, `TITL`, `AUTH`, `PUBL`, `REPO`, `NOTE`, `OCCU`, `EVEN`, `OBJE FILE`, file name | Import modal, all module views | Escaped or omitted as unsafe content by the importer; no live markup |
| Notes and rich text | Quill delta text, colors, links | `renderRichTextInline` | Text escaped; colors normalized; links limited to `http:`, `https:`, `mailto:` |
| Imported DOCX preview | Document HTML | `sanitizeImportedDocumentHtml` | DOMPurify sanitizer with `href`/`target` forbidden |
| Place search (Places editor, Geneograph place picker) | Geocoder API results | Suggestion buttons | Names escaped; coordinates validated numbers; attribution static |
| Source URLs (Archive inspector, source picker) | Authored URL | `href` | Protocol checked and escaped |
| Geneograph board render and inspectors | Board text, names, places, panel titles | Canvas templates | Escaped; no live markup |
| SVG export | Board text | DOM-built SVG via `setAttribute`/`textContent`, then `XMLSerializer` | Structurally safe |
| Imported `.ggboard` style and text fields | File JSON (590 fields: text, appearance, enums, ports) | Canvas templates and inspector inputs | Escaped, validated or normalized; no live markup |
| **Imported `.ggboard` identifiers** | File JSON `nodes[].id` (and other collection IDs) | `data-*` and `id` attributes in canvas templates | **Unescaped: script ran on opening the board. Fixed (CR-058)** |
| Local storage (tour progress, project continuation) | Same-origin storage | Normalized before use | Not an untrusted boundary |

## Finding

**CR-058 (Major, fixed).** `validateGeneographBoardFile` accepted any string of up to 160 characters as an identifier. Board renderers interpolate node IDs into attributes as trusted internal tokens, so a crafted `.ggboard` file ran script as soon as it was imported and opened. Fixed at the import boundary: identifiers must match the token shape the app creates, `^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$`. Otherwise the file is rejected with the existing "invalid identifiers" error before anything is stored. Every app-created ID (`createRuntimeId`, seed, GEDCOM and board IDs) already matches, so valid files are unaffected.

## Observations (not fixed)

- `.ggboard` imports keep some unknown enum values (`textFormat`, connection `port`, delta `header`) as stored strings. They do not reach markup today. Normalizing them is data hygiene, not an escaping fix.
- The static scan is heuristic. Render helpers are trusted to escape internally, which the probes confirm for current routes, not for every branch.
