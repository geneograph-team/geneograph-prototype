# GEDCOM import

## Purpose

Define local detached import, evidence preservation, attachment consent and post-commit enrichment.

## Requirements

### Requirement: Local versioned GEDCOM import

The prototype SHALL read GEDCOM 5.5 and 5.5.1 files in UTF-8 or Windows-1251 locally and import all supported people and families into one separate session project. It SHALL show the file version, editable project name, counts, unsupported data, and the reload warning before commit.

#### Scenario: Import a genealogy

- **WHEN** a user selects a valid file and confirms the preview
- **THEN** the importer resolves project-local people and family references
- **AND** the detached draft validates and regenerates timeline events before commit
- **AND** Import saves the draft that the preview shows, and prepares a new one only after the file, the folder or the downloaded photos change or a save fails
- **AND** Family Tree opens for the new project and the overview offers the import report

### Requirement: Preserve distinct GEDCOM families

Distinct FAM records SHALL keep distinct identities. One-parent families and multiple memberships SHALL remain separate. Explicit marriage, divorce and engagement events SHALL be preserved.

#### Scenario: Import multiple families

- **WHEN** a supported file contains separate FAM records, including one-parent families and people with several family memberships
- **THEN** the importer retains each family's identity and explicit events without inventing unspecified events

### Requirement: Preserve supported GEDCOM parentage

Supported parentage, including parent-specific `FAM/CHIL` `_FREL` and `_MREL` qualifiers anchored to explicit `HUSB` / `WIFE` roles, SHALL be preserved. Unspecified parentage SHALL default to Biological. Explicit unsupported, conflicting or role-unlinked parentage qualifiers and missing events SHALL remain unasserted and disclose accurate `{items} left unasserted` reporting without claiming unrelated co-parents.

#### Scenario: Import qualified parentage

- **WHEN** a supported file contains parent-specific `_FREL`/`_MREL` qualifiers
- **THEN** the importer retains parent-specific parentage without overwriting conflicts

### Requirement: Preserve supported GEDCOM date semantics

Qualified and bounded dates SHALL use canonical date fields, with unsupported date text retained and disclosed.

#### Scenario: Import qualified dates

- **WHEN** a supported file contains uncertain, qualified or bounded dates
- **THEN** the importer keeps supported date precision in canonical date fields and retains and discloses unsupported date text

### Requirement: Identify the version

The importer SHALL read the version from the file header before it checks the text encoding or the records. Versions other than 5.5 and 5.5.1 SHALL stop the import with a message that names the file's version and asks for an export in GEDCOM 5.5.1 or 5.5. A file without a readable version SHALL get its own message. Requirements for the file SHALL NOT be listed before a file is chosen.

#### Scenario: Refuse an unsupported version

- **WHEN** a person chooses a GEDCOM 7.0 file
- **THEN** the window names version 7.0 and the supported versions, even when the file also has encoding or record problems

### Requirement: Identify the encoding

The importer SHALL identify the encoding itself and never ask about it. A file that is valid UTF-8 is read as UTF-8 whatever its header declares, including after the repair of characters split across CONC lines. Any other file is read as Windows-1251 only when its text reads as Russian, Ukrainian or Belarusian; a header that declares Windows-1251 only replaces the check of letter frequency. Otherwise nothing is imported, and the message suggests exporting the file again as UTF-8.

#### Scenario: Import a Windows-1251 file

- **WHEN** a person chooses a Russian GEDCOM 5.5 file in Windows-1251, whatever encoding its header declares
- **THEN** names, places and notes are imported with correct letters, without an extra step

#### Scenario: Refuse text that cannot be identified

- **WHEN** a file uses another encoding, such as KOI8-R, CP866 or ANSEL accents, or contains damaged UTF-8
- **THEN** nothing is imported, and the window suggests exporting the file again as UTF-8

### Requirement: Fail without partial imports

Invalid encoding, unsupported versions, invalid graph references, and structural errors SHALL stop the import before commit. File size, line length, the number of lines, records and values, and elapsed time SHALL NOT stop an import; only the device limits them. Nesting deeper than 32 GEDCOM levels SHALL stop it, because it indicates a broken file. Cancel and failed validation SHALL leave the existing project and view unchanged.

#### Scenario: Reject a malformed genealogy

- **WHEN** encoding, version, nesting or structural validation fail
- **THEN** no project or partial graph is committed and the existing view remains unchanged

#### Scenario: Drop a file on the project overview

- **WHEN** a person drops a file on the project overview dropzone
- **THEN** the dropzone SHALL remain inactive until import into an existing project is supported

### Requirement: Import in slices that can be cancelled

Reading, mapping and checking SHALL run in slices that name the current step and let Cancel stop the import. When the browser cannot hold the data, the window SHALL say that the file is too large for this device and create nothing.

#### Scenario: Import a large tree

- **WHEN** a person chooses a valid file with more than a million values
- **THEN** the window names each step while it works, Cancel stops it without changes, and the finished import opens as one project

### Requirement: Match optional local attachments

GEDCOM import SHALL bound local and online attachment staging and resolve optional local files conservatively.

#### Scenario: Stage and match files

- **WHEN** a user stages or retries referenced attachments
- **THEN** the following rules apply:

    Local and online attachment staging SHALL share a 200 MiB original-file budget and a 500-file budget, including distinct files retained across retries. The per-file limit remains 20 MiB. A rejected attachment SHALL leave the genealogy and eligible attachments importable. The importer SHALL identify the limit when known and keep the backup budget independent.

    The initial dialog SHALL offer GEDCOM selection as its single file action. After a valid preview, referenced local files SHALL reveal a separate optional folder picker. Selecting, changing or removing the folder SHALL preserve the selected genealogy and its project name.

    The importer SHALL match files only from the selected folder, including subfolders. It SHALL prefer a relative-path match and accept suffix or filename matches only when unambiguous. Shared files SHALL reuse one canonical Photos or Archive record. Files without a supported representation or link SHALL be reported separately from imported files. Folder errors and missing files SHALL allow the genealogy to proceed.

#### Scenario: Choose a folder after preview

- **WHEN** a valid GEDCOM preview includes local file references
- **THEN** optional folder matching resolves only selected-folder files with unambiguous matches, preserving the genealogy and reporting unresolved attachments

### Requirement: Explain import outcomes

GEDCOM import SHALL present accurate localized outcomes and explain recovery without exposing private URLs.

#### Scenario: Report actual import outcomes

- **WHEN** a preview, fatal failure or completed import is presented
- **THEN** the following rules apply:

    Fatal errors SHALL stay visible in the dialog and explain the reason, recovery and that no project was created. The preview and result SHALL disclose the session-only lifetime. The preview, final result and imported project's overview report SHALL derive consistent, localized human-readable outcomes from actual parser, mapping and staging results: grouping related GEDCOM tags (such as unimported attachment `OBJE`/`FILE` pairs) into distinct logical items, distinguishing unimported remote files, local attachment issues, parentage/field omissions, formatting normalization and unsafe omissions, explaining why and actionable next steps where applicable, and placing tag names, occurrence counts and bounded line examples inside expandable technical details without exposing private URLs. Deliberate bookkeeping omissions, consolidated crops and retained fallback portraits SHALL NOT appear as warnings; clean imports show a concise warning-free confirmation on completion without cluttering the preview.

#### Scenario: Finish or fail an import

- **WHEN** the user previews, completes or cannot complete import
- **THEN** the dialog and overview report present accurate grouped outcomes with expandable tag/line details and the session-only lifetime without doubling attachment tags, asserting unverified causes or suggesting a failed project was created

### Requirement: Preserve married surname extensions across exporters

The importer SHALL preserve unambiguous married surname extensions and original surname evidence across exporters without inventing a choice.

#### Scenario: Map married surname metadata

- **WHEN** an individual's GEDCOM NAME contains one or more _MARNM values, or none
- **THEN** the following rules apply:

    Across all exporters (including MyHeritage, Familio, Agelong Tree, other sources, and absent or unknown `HEAD.SOUR`), when an individual's primary `NAME` carries an unambiguous distinct `_MARNM` married surname, import the married surname as `names.last` and preserve the recorded original surname as `names.maiden` when no conflicting explicit maiden name is already recorded; preserve any explicitly recorded maiden name. When the original, explicit maiden and married surnames are distinct, retain the previous recorded full name in `profile.alternativeNames`, preserving existing aliases and avoiding equivalent duplicates. This successful normalization is not a warning. Shared person search SHALL include alternative names. Multiple distinct `_MARNM` values remain ambiguous and SHALL be reported without choosing an arbitrary married surname. Ignore empty or case/NFC-equivalent `_MARNM` values, and leave `_MARNM` tags outside individual `NAME` records unconsumed. Standard names without `_MARNM` retain standard surname mapping.

### Requirement: Preserve supported genealogy and evidence from MyHeritage exports

MyHeritage imports SHALL retain supported genealogy and citation evidence with conservative source identity.

#### Scenario: Map MyHeritage evidence

- **WHEN** the GEDCOM header identifies MyHeritage and contains supported events or citations
- **THEN** the following rules apply:

    The importer SHALL identify MyHeritage by the GEDCOM header source. Preserve supported event and education details. Use shared Source records for undetailed citations and standalone sources; create citation-specific Sources for detailed evidence, inheriting original source metadata and retaining readable locators, dates, roles, excerpts and literal citation quality in Source Notes. Assign a URL only when a safe HTTP(S) destination is unambiguous. Reuse identical evidence only within the original source; preserve supported person/event links and explicit research Notes. Do not generate citation Notes or infer facts. Import inline person notes as the person's biography (see Import MyHeritage person notes as Biography). Import a structured `DSCR` physical description as one Physical description Note with a labelled line per recorded field (height, weight, hair, eyes, description) and omit empty placeholders. Omit redundant unused base records when citation-specific Sources retain the original metadata. Preserve unresolved family citations as Sources with a report warning instead of assigning them to unrelated people. Omit residence/contact details, recorded ages and export bookkeeping from the report. Report online-only MyHeritage photos once per distinct file URL.

#### Scenario: Distinct records from one source

- **WHEN** two different detailed citations refer to one source and another person cites identical evidence to the first
- **THEN** two Sources retain the different evidence, and the first Source links to both people
- **AND** no generated citation Note is created.

### Requirement: Preserve additional family events, burial facts, and date qualifiers

GEDCOM import SHALL preserve the specified additional family events, canonical single-record burial semantics, citation URLs/web links, and supported date qualifiers.

#### Scenario: Map family events, burial records, citations, and dates

- **WHEN** an imported record contains supported family events, burial records, citations, web links or qualified dates
- **THEN** the following rules apply:

    The importer SHALL materialize `FAM.ENGA` (unless marked non-positive) as a structured `Engagement` family event carrying its date, place, citations, restrictions and genuine linked Notes without generating a wrapper note, and SHALL derive `'Engaged'` partner relationship status only when no `ANUL`, `DIV`, or `MARR` is present. Marriage banns, marriage contracts, marriage licenses, marriage settlements, divorce filings, and family census entries SHALL continue to import as linked Notes with event label, original date, place, and attached note text. Keep marriage, divorce, and annulment events as relationship events with existing precedence (`ANUL` > `DIV` > `MARR` > `ENGA`).

    The structured `person.events` `BURI` record SHALL be the sole canonical burial record per person (no redundant burial fields on `person.death` and no notes on the burial event), importing at most one positive `BURI` event as the canonical burial record and defaulting people imported with a positive `BURI` and no explicit `DEAT` to Deceased; any additional positive `BURI` events on the same person SHALL import as custom `FACT` records with literal type `'Burial'` independent of interface language (no display-time translation), preserving their date, place, restrictions, and evidence links. Normal and timeline person editing SHALL read and write the canonical `BURI` record consistently without silently overwriting multiple burial records or deleting unrelated burial events.

    Source citations SHALL preserve citation-level `DATA/WWW` and `WWW` safe HTTP(S) destinations on the resulting citation Source (marking distinct URL-only citations distinctly), falling back to a valid source-definition URL only when no citation-specific URL evidence is provided; when citation-specific URL evidence is ambiguous or invalid, do NOT substitute the source-definition URL—leave `source.url` empty and preserve all readable original destinations (including the source-definition URL when present) in `source.notes` while preserving citation identity and associations. Independent `_WLNK` web links (`TITL`, `WWW`/`URL`, or plain-URL `NOTE`) SHALL import as separate online Sources retaining title, URL and person/event associations without merging with `SOUR` citations merely because URL strings match.

    Map GEDCOM CAL and INT to the Calculated date type when the date can be parsed, keeping the original GEDCOM text. Education and Occupation import GEDCOM FROM and TO periods into their existing start and end fields. Custom facts (including GEDCOM EVEN) intentionally do not support structured duration periods in the current prototype. Their single genealogy date can represent supported date qualifiers and uncertainty bounds (such as BET ... AND ...), which are distinct from a start/end duration. Unsupported FROM/TO period text remains preserved as original date text, rather than inventing a structured start date or discarding an endpoint. Full localized duration formatting, duration-aware timeline year/sorting and editing for custom facts are deferred; raw period text and absence of a derived timeline year are accepted limitations of the current text fallback. Periods on other records remain preserved as text.

#### Scenario: Import a family census and an education period

- **WHEN** the source contains these supported events and qualifiers
- **THEN** the census remains a linked Note with original details and the supported period maps to its canonical start and end fields

### Requirement: Optional MyHeritage photo downloads

For MyHeritage GEDCOM files, the importer SHALL offer an explicit download action for JPEG, PNG, and WebP links on the supported MyHeritage image host. Stage and validate each distinct image locally, keep its associations, and apply the same attachment limits as local files. Failed downloads remain nonblocking. Selecting a GEDCOM alone does not request any online images.

#### Scenario: Choose online attachment download

- **WHEN** a supported MyHeritage image is referenced and the user explicitly opts in
- **THEN** the image is staged and validated within existing limits, with failure nonblocking; selecting a GEDCOM alone makes no image request

#### Scenario: Download remaining photos right after import

- **WHEN** eligible online photos were skipped, stopped or failed before import, and the "GEDCOM imported" result shown right after import is still open
- **THEN** that result offers the same explicit download with progress, Stop, Resume and Retry failed, and Done and other ways of closing it wait while photos are downloading or being added
- **AND** when a run ends, its photos are added to the imported project as if they had been downloaded before import: the file is mapped again with every staged photo, and only the project's photos, archive files, Imported album and primary photos are replaced in one step that restores them if saving fails. Photos already in the project keep their ids, repeated runs add no duplicates, people, places and evidence are not changed, and the same report object updates its counts and warnings while place matching continues
- **AND** the shared attachment limits still apply, and once the result is closed, or when it is reopened from Projects or activity, no download is offered

### Requirement: Preserve readable imported research text

GEDCOM import SHALL preserve readable research text while handling supported HTML safely.

#### Scenario: Normalize imported research text

- **WHEN** assembled GEDCOM research text contains supported formatting or ordinary literal text
- **THEN** the following rules apply:

    After assembling GEDCOM continuations, recognize HTML-formatted supported research text without interpreting ordinary literal text as markup. Store readable plain text in evidence fields, retaining safe link destinations when different from their labels, and existing canonical Quill Delta in Notes when supported formatting is present. Preserve paragraphs, line breaks, bold, italic, underline, strike, lists and safe links; retain plain-text search content, readable note titles, shared note identity and all existing associations. Imported markup SHALL NOT be executed or load external resources. Routine presentation normalization and conversion of formatted evidence to readable plain text SHALL NOT produce warnings. Unsupported or incomplete formatting SHALL be reported separately from genuinely unsafe or active content omitted, retaining GEDCOM tag and line examples. Source evidence SHALL recognize bounded layers of escaped HTML after continuation assembly and preserve literal unknown placeholders and unrecognized plain text.

#### Scenario: Import formatted research text

- **WHEN** supported evidence contains HTML or encoded markup
- **THEN** readable text and supported Note formatting are preserved without executing markup or fetching resources; unsafe omissions are reported distinctly

### Requirement: Preserve MyHeritage portraits without redundant cutouts

Explicit MyHeritage cutout links SHALL be consolidated only with validated original image identity and geometry.

#### Scenario: Consolidate an explicitly linked cutout

- **WHEN** an explicit unambiguous cutout-to-original link is available
- **THEN** the following rules apply:

    For explicit, unambiguous MyHeritage cutout-to-original identity links (supporting exact `_PHOTO_RIN` / `_PARENTRIN` matches as well as strict non-colliding `MH:P<n>` ↔ `@P<n>@` representations), stage original images first and validate the owning person's original pixel rectangle against decoded image dimensions. When every cutout link has a usable rectangle on an available original, reuse that original with normalized per-person regions and supported primary-photo flags rather than load or store redundant derived images. When an explicitly proven unconsolidated original/cutout pair (for example due to invalid rectangle geometry) supplies `_PRIM Y` on both images for the same person without competing unrelated primary candidates, resolve the avatar cleanly to the proven cutout rather than discarding the primary assignment. Missing, ambiguous, colliding, or invalid originals/regions SHALL retain available fallback portraits and disclose genuine unresolved attachment outcomes in expandable warnings. Successful consolidation and retained fallback portraits are not warnings or separate technical counters. Distinct unrelated images SHALL NOT be merged by title, filename or resemblance. Existing optional online download consent, allowed hosts, attachment limits, project validation, other exporters and local folder behavior remain intact.

#### Scenario: Import a usable original and cutout

- **WHEN** explicit identity and the pixel rectangle are valid
- **THEN** the original is stored once with normalized person regions and primary flags; unresolved cases preserve available fallback portraits

### Requirement: Verify MyHeritage portraits without parent identity

Implicit MyHeritage portrait consolidation SHALL require bounded, unique same-person image-region verification; uncertain candidates retain their fallback portrait.

#### Scenario: Evaluate implicit portrait identity

- **WHEN** a primary portrait has no explicit parent identity and staged same-person originals may be compared
- **THEN** the following rules apply:

    The importer SHALL stage originals before implicit MyHeritage portrait candidates and reuse an original only when same-person metadata and a cooperatively scheduled, bounded local image comparison (bounding per-image pixel dimensions, per-portrait candidate counts, temporary decoded buffers, and UI yields with cancellation support) verify a unique match to the recorded rectangle or a recovered rectangle in a bounded neighborhood of it. If the exact rectangle fails verification, a syntactically valid rectangle MAY be searched with limited uniform rescaling and translation (scale 0.75–1.15; offset at most 12.5% of the scaled dimensions in each axis). The recovered in-bounds region SHALL pass the same pixel/edge and uniqueness thresholds; materially ambiguous matches SHALL retain the portrait. The original source rectangle and verified pixel rectangle SHALL be retained separately in the session import report, while the verified normalized region is used for the corresponding person only. The original image and other persons' independent regions SHALL remain unchanged. Retained fallback bytes SHALL count toward the staging budgets, including retries. Unstaged same-person originals SHALL not block verification against valid staged originals, while decode failures, exceeded image bounds, ambiguity, or insufficient evidence SHALL retain the staged fallback portrait. On resume, retry, or mapping, the importer SHALL avoid repeating unchanged negative comparisons, reconcile newly staged originals, and restore the retained fallback portrait if a previously verified original ceases to be usable.

    **Known MyHeritage metadata and matching limitations.** MyHeritage exports may contain both the full photograph and a separately generated primary portrait. Explicit `_CUTOUT` / `_PARENTRIN` links identify the source photo when present; some exports instead supply `_PRIM_CUTOUT Y` and `_PERSONALPHOTO Y` without identifying the parent. A same-person `_POSITION` rectangle identifies a marked region on an original but does not establish that the exported primary portrait came from that original. File names, neighboring photo IDs and a sole candidate are not proof. Recorded pixel coordinates may also describe a different image coordinate space from the downloaded/staged image, or differ from the actual exported crop in scale and position. Both kinds of mismatch were observed during #562; the precise exporter-side transformation is not established.

    The implicit matcher is a conservative image-region comparison, not facial recognition, general duplicate detection or a guarantee of matching every portrait. It operates on available, same-person staged images, currently with up to eight eligible staged originals per portrait, a 25-megapixel source-image cap, a minimum 32-pixel dimension, a 32 × 32 comparison sample, and an aspect-ratio gate (absolute log ratio difference at most 0.035). The current recovery search evaluates at most 549 nearby rectangles per candidate, subject to the scale/offset bounds above, with an error threshold of 12 and a competing-match margin of 5. Low-detail or transparent samples, unsupported decoding, orientation or significant color/geometry changes, missing or conflicting metadata, out-of-budget images and ambiguous matches can prevent consolidation. These checks reduce false matches but cannot prove image identity for arbitrary exports; uniqueness is evaluated against the available eligible candidates, not every possible original. An unavailable original may become usable on retry.

    A remaining separate portrait is an intentional data-preserving fallback, not necessarily a failed import or proof that the images are unrelated. Implicit verification needs the portrait bytes before consolidation, and retained fallback bytes consume staging capacity until the import is resolved; consolidation reduces redundant canonical media, not necessarily download volume or peak memory. A recovered rectangle is a verified approximation in the staged image's coordinate space. Its normalized geometry replaces the imported region for that person only. Raw and recovered coordinates are retained in session report data, not a durable canonical field or a guarantee of lossless GEDCOM round-trip export. No private sample records or images belong in tracked fixtures.

#### Scenario: An implicit portrait matches a recorded region

- **WHEN** a staged primary cutout without an explicit parent matches a unique recorded region on a staged original
- **THEN** the original SHALL retain its photo data and person-specific regions
- **AND** the portrait SHALL resolve to that original and its recorded region without a redundant media record

### Requirement: Preserve inline event descriptions in facts

The importer SHALL preserve plain inline notes on Education, Occupation, and custom events in the existing fact Notes field across exporters. It SHALL preserve shared note references and retain standalone notes when rich formatting or additional note structure needs a separate record.

#### Scenario: An event has a multiline description and a shared note

- **WHEN** an education event has a plain inline description with continuation lines and a reference to a shared note
- **THEN** the fact SHALL retain the full inline description and its line breaks without a redundant standalone note
- **AND** the shared note SHALL retain its independent record and event link
- **AND** Profile SHALL show the description below any main fact value

### Requirement: Organize imported photos and research notes

GEDCOM import SHALL organize final imported media and Notes in ordinary project-local collections before detached validation.

#### Scenario: Create imported collections

- **WHEN** a mapped draft contains canonical photos or Notes
- **THEN** the following rules apply:

    Before detached draft validation, create one ordinary project-local album named Imported and assign every final canonical photo to it, when photos exist. Create one ordinary project-local Notes collection named Imported and assign every final canonical Note to it, when notes exist. Names use the import language (EN Imported; RU Импортированные). Consolidated photos count once, and citation-only Sources do not create Notes collections. No empty container, duplicate membership or separate system collection is created. Preview and result counts reflect actual research records; ordinary automatically created collection counters are not displayed. Cancelled or failed imports SHALL leave existing projects and collections unchanged. Imported records retain ordinary editability, connected-record links and All photos/All notes access; Archive and Sources organization is unaffected.

#### Scenario: Import photos and Notes

- **WHEN** the final detached draft includes canonical photos or Notes
- **THEN** one ordinary Imported container for each present kind is created with each final record assigned once, with no empty container

### Requirement: Prepare imported place context offline

Offline place preparation SHALL preserve authored text and coordinates while identifying compatible place context conservatively.

#### Scenario: Prepare imported place references

- **WHEN** GEDCOM place records include names, coordinate metadata or equivalent hierarchies
- **THEN** the following rules apply:

    Preserve authored place names and fact text, reconstruct continuations, extract unambiguous valid embedded latitude/longitude pairs, preserve valid explicit MAP coordinates and report conflicts without choosing one. Consolidate only equivalent complete place hierarchies (case, canonical Unicode, insignificant whitespace or demonstrably incidental final full stop), even without recognized country, with compatible coordinates and no invalid/conflicting coordinate evidence. Preserve aliases, all references and valid timestamps. Do not merge by locality-only similarity or reorder stored names. This preparation precedes automatic geocoding; existing projects SHALL NOT be rewritten.

#### Scenario: Import equivalent complete hierarchies

- **WHEN** complete normalized hierarchies match and coordinates are compatible
- **THEN** only equivalent records consolidate before online matching, preserving names, references and source evidence

### Requirement: Match missing place coordinates after confirmation

Automatic post-import coordinate matching SHALL be disclosed, confirmed, bounded and cancellable.

#### Scenario: Run confirmed coordinate matching

- **WHEN** a user confirms automatic lookup for eligible unresolved imported places
- **THEN** the following rules apply:

    Following offline preparation, the importer SHALL automatically attempt at most 150 eligible unresolved places per import, prioritized by linked records, after disclosure and confirmation. A concise disclosure beside the import action explains that place names may be sent to the existing providers. No pre-import settings block or opt-out checkbox is shown. Final detached validation and successful commit/activation SHALL precede online lookup. Canceling or failing import before commit starts no job. Network failures SHALL NOT prevent import.

    Matching runs asynchronously in a session-local project-scoped job. Preserve authored names, existing coordinates, links and invalid/conflicting source evidence. Apply the recall-first settlement selection and single-provider policy defined in [Places geocoding](../places/spec.md#requirement-recall-first-automatic-import-matching); historical or unsupported context remains unresolved. Each later point mutation rechecks live project/job/record identity, unchanged input, missing coordinates and valid point; preserve manual edits and cancel on deletion/replacement. Limit concurrent import lookups globally to two, deduplicate in-flight queries, prioritize queued manual provider requests, and recheck cooldown at dispatch. Coalesce progressive Places list/review/count/marker/inspector updates without remounting the module or resetting viewport, search, selection or open drafts; defer conflicting edits/menus.

    The result dialog SHALL present a compact themed lookup panel with running indicator, Stop lookup action, provider attribution and final status, without a separate technical statistics block. Closing the report does not stop matching; stopping retains completed matches. Places shows the same explanatory status panel only while running and removes it on termination. The result reports quota or provider interruptions; unresolved places remain in Needs review with localized reasons and eligible explicit retries. Jobs, diagnostics and provisional match notes are session-local, not canonical stored evidence or telemetry; reload ends jobs.

#### Scenario: Continue working during matching

- **WHEN** the detached import commits successfully
- **THEN** the project is immediately usable while up to two global lookup slots enrich eligible missing coordinates
- **AND** the user can stop matching without rolling back imported records or completed matches
- **AND** a provisional automatically selected point can be reviewed or manually corrected.

### Requirement: Verified post-import duplicate reconciliation

Automatic reconciliation SHALL require independently verified compatible identity and protect authored changes.

#### Scenario: Reconcile verified imported places

- **WHEN** newly imported settlements have candidate shared identity and coordinates
- **THEN** the following rules apply:

    Automatic reconciliation SHALL be limited to unchanged newly imported settlements with independently verified shared provider identity, compatible context, matching coordinates and no conflicting authored fields or dismissal. Provisional first-result assignments SHALL NOT authorize automatic merging. Use the canonical reference remap, preserve names as aliases, original fact text, project ownership and active selection. Prefer a more specific authored name, preserve session-only verified evidence for a later explicit retry, and invalidate evidence on edits. Defer unsafe active editing situations: the job still finishes, and its verified merges are retried every few seconds for up to three minutes once editing stops, then left to review. A newer import or matching job for the project, or an edit to either place, cancels the retry. Unverified shortened/full names SHALL remain review suggestions rather than automatic merges. Existing stale-write and asynchronous lifecycle protections remain intact.

#### Scenario: A provisional match shares a candidate position

- **WHEN** an imported Place has only provisional placement rather than verified shared provider identity
- **THEN** automatic merge is not authorized and authored records remain reviewable

### Requirement: Keep imported notes as notes

Every GEDCOM `NOTE` that imports as its own record SHALL stay a Note, including one written directly on an `INDI` record and one that holds only a web address. The importer SHALL NOT join Notes, convert them to Sources, or write them to a person's biography, except for MyHeritage person notes (see Import MyHeritage person notes as Biography). Web addresses in a Note SHALL become links without changing its text.

#### Scenario: A person has several notes

- **WHEN** an `INDI` record from an exporter other than MyHeritage has more than one `NOTE`
- **THEN** each becomes a separate Note linked to that person, and the biography stays empty

#### Scenario: A note is only a web address

- **WHEN** the whole text of a `NOTE` on a person, event or place is a web address
- **THEN** it becomes a Note with that address as its linked text, linked to the same records, and no Source is created

#### Scenario: A note is shared

- **WHEN** several records refer to one note record
- **THEN** it stays one Note linked to each of them

### Requirement: Import MyHeritage person notes as Biography

MyHeritage shows every note written directly on a person under Biography. When the GEDCOM header source identifies MyHeritage, the importer SHALL join a person's inline level-1 `NOTE` values into `profile.biography` in file order, an empty line apart, with the formatting and links the Note import gives them, and SHALL NOT create Notes for them. Empty inline notes are skipped, and a person without any keeps no biography. Pointers to shared `NOTE` records, family notes, notes under events or facts, and the Physical description Note from `DSCR` SHALL import as for other exporters. Other exporters are unchanged.

#### Scenario: A MyHeritage person has several notes

- **WHEN** a MyHeritage `INDI` record has more than one inline `NOTE`
- **THEN** its biography holds their text and formatting in file order, separated by an empty line, and no Note is created for them

#### Scenario: A MyHeritage person has other kinds of notes

- **WHEN** a MyHeritage person refers to a shared note, belongs to a family with a note, or has notes under events, facts or a physical description
- **THEN** those import as Notes or fact notes as they do for other exporters, linked to the same records
