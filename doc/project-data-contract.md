# Project data contract

**Status: finalized V1 requirements.** The prototype implements the authored project model and detached draft preparation described here. [GEDCOM import #331](https://github.com/geneograph-team/geneograph-prototype/issues/331) uses this detached boundary. Accepted import refinements under #483 preserve the existing canonical schema; see the [GEDCOM import specification](../openspec/specs/gedcom-import/spec.md). [Project backup and restore #332](https://github.com/geneograph-team/geneograph-prototype/issues/332) remains future work.

A project owns the records listed by PROJECT_OWNED_COLLECTIONS in src/core/validation.js. Record IDs are stable within each collection. projectId identifies the owning project. References must resolve within that project. A board-local person ID is scoped to its board and is distinct from a Family Tree person ID.

A Family Tree family is identified by its own ID. partnerAId and partnerBId identify its members, with an empty slot for a one-parent family. childIds records memberships. parentChildTypes records the type of each parent-child link. Partner role hints support display and placement. A pair of partners can belong to more than one family record. A child can belong to several families, and neither case implies that records should be merged. Family events carry relationship dates and places. The recorded marriage event stores the marriage type in its typeLabel. Timeline rows display recorded events and facts.

Relationship creation and connection commands validate all intended parent-child links before writing membership. The selected parentage type applies to explicitly selected links; when a partner joins a single-parent family as a parent, inherit the existing parent's recorded type individually for each child. When Add parent uses the unique eligible existing family, apply the selected type to the selected child and inherit recorded types for the other children; multiple eligible families use a separate parent-only family. Partner-only mode does not add child links. Preserve explicit father/mother role hints and genuinely Unknown parentage; do not retroactively rewrite existing parentage. Edits to Biological check biological-parent count and role conflicts. See [relationship editing](../openspec/specs/relationship-editing/spec.md) for behavior.

## Stored records and derived views

| Record | Contract |
| --- | --- |
| Project | Nonempty text ID and name. Optional default person and cover photo IDs resolve to people and media in the same project. Covers use paper, tree, golden-tree or photo. An optional cover position contains numeric x and y percentages from 0 to 100. An optional cover image locator is text. Creation and modification use createdAt and modifiedAt timestamps. |
| Person | Explicit gender and living status, structured birth and death dates, a profile object, and arrays for events, attributes, notes and citations. The `person.events` entry with `gedcomTag: 'BURI'` is the sole canonical burial record (owning burial date, `placeId`, `placeText` and `address`); retired `burialPlaceId`, `burialPlaceText` and `burialAddress` fields are disallowed on vital death or date objects. |
| Person name | A names object with first and last strings. Middle, maiden, prefix and suffix are optional strings. An empty string represents an unrecorded part. The draft limit is 1,024 UTF-16 code units per part. Display names and initials are computed from the recorded parts and the placeholder role. |
| Person and family events | Each event has an ID unique within its owner's event array and a nonempty gedcomTag. Dates are structured genealogy dates. Optional fact text can be empty or null. A Place reference can be absent, null, empty, or a valid ID in the same project. Evidence references resolve within the project. Attributes use their own tag field. Education records use institutionName and institutionType. Occupation records use company. Custom facts may have a type and one structured genealogy date. Education and Occupation support separate fromDate and toDate fields; custom facts intentionally do not support start/end duration fields at this stage. Supported uncertainty bounds within a single genealogy date are not duration periods. Unsupported imported FROM/TO duration text is retained as original date text; duration editing, formatting and timeline semantics are deferred (see the [GEDCOM import date semantics](../openspec/specs/gedcom-import/spec.md#requirement-preserve-additional-family-events-and-date-qualifiers)). |
| Family membership | Both partner slots are strings. An empty string means the slot is unoccupied. A child ID is a nonempty string and occurs at most once per family. Parentage keys combine the parent ID and child ID with a vertical bar and apply only within that family. Missing parentage is read as Unknown parentage. Optional partner role hints are HUSB, WIFE or empty. Family records require event, attribute, note, citation and media arrays, which may be empty. Optional family timestamps are valid date-time strings. The role hints are display metadata. |
| Place | A nonempty name, an array of nonempty alternative names unique after lookup normalization, and coordinates. A null coordinate means no known map location. A point contains numeric latitude and longitude in range. An optional approximate radius of 1 to 1,000,000 meters requires a valid center. |
| Saved Place filter | A name, description, and a filters record whose personId, surname, yearFrom, yearTo, eventType, country and mapped fields are strings. An empty personId means any person. mapped is all, mapped, or unmapped. |
| Place issue | A dismissal for missing coordinates, invalid coordinates, an unlinked place (`unlinked`), or a possible duplicate. It records a Place ID, dismissal timestamp, and reason. A duplicate dismissal also records a different Place, a pair key, and fingerprints keyed by both Place IDs. An unlinked dismissal uses the ordinary single-Place fields and is cleared when the Place gains a live authored reference. |
| Typed link | The fromType/fromId and toType/toId endpoints resolve to supported record collections within the project. The label is text. Whiskerfield file-person evidence uses Archive linkedPersonIds. |
| Publish draft | Report, chart or export metadata with draft or exported status, display text, and a list of detail strings. An optional focus person must belong to the project. |
| Source link | A source ID, target type and target ID. The source and target must exist in the same project. The same source-to-target triple can occur only once. |
| Media and albums | Person and album references belong to the media record. Its optional place points to a project Place. A person's primary photo references project media. Album names and photo filenames are nonempty text. Image regions use normalized coordinates and a key for the referenced person. |
| Archive and Notes | An Archive file stores its name, kind, type, MIME type, byte count, description, favorite flag, and addedAt and updatedAt timestamps. Folder and document Place IDs can be empty. Required related-record arrays can be empty. A document date, document Place ID (referring to a project Place), person regions, and asset or preview locators are optional. Archive files do not store an unlinked document-place text fallback. A note references its collections and related records. Both can point to derived event IDs, which are resolved after reconstruction. Notes require title and body strings, canonical timestamps, favorite and archived flags, a checklist, and reference arrays that may be empty. Optional tags are nonempty strings. Checklist items contain an ID unique within the note, text, and a boolean done flag. Plain-text notes use an empty bodyFormat and null bodyDelta. Rich-text notes and board text use quill-delta-v1 with text insert operations and supported typed formatting attributes. |
| Geneograph | Board collections are project references. A board diagram owns its assets, people, families, nodes and connections. Board-local IDs resolve within the diagram. References explicitly scoped to the project resolve against project collections. Board vital and family events use structured dates. Board diagrams have theme provenance version 1, explicit canvas and connection override flags, and boolean fill, stroke and text override flags on card appearances and nodes. Standalone board-file import requires the current theme provenance version and does not migrate older unissued formats. The sample board authors its defaults directly. Partner and child edges must agree with the family membership and the parent graph must be acyclic. |

Display names, initials, timeline rows and UI counters are derived presentation. A link to a derived event ID is an authored relationship. Preserve that link and regenerate its target from the underlying person, family or fact identity. A relationship timeline ID combines the family ID and its recorded event ID. Changing the event type retains both IDs, and the timeline reflects the new type.

People, families, vital facts, other supported events or attributes, and imported family-event Notes may carry an optional nonempty importedRestriction string. It preserves the restriction recorded by the exporting system and is stored without applying visibility or editing rules.

Future review: additional GEDCOM family events currently import as Notes linked to the recorded partners and Place. Revisit retaining them as separate, editable family events when the UI can manage them without changing the relationship status.

## Project-scoped derived data

The live canonical collections are the source for project reads. A provider borrows canonical objects for read-only use and exposes immutable derived containers. It must not persist indexes, modify canonical records, or resolve a detached validation draft through a live cache. Scoped keys include the owning project even where legacy IDs are globally unique. Callers choose raw or eligible records according to the workflow.

The active project retains one compatible result per provider key. Switching, leaving, replacing or deleting the project releases results. Non-active and obsolete contexts perform uncached reads. Provider dependencies are domain revisions and the unclassified fallback epoch. A semantic setting such as reference person or language is an explicit variant for the projection that consumes it.

Owning mutation paths notify once at a successful logical commit with the project ID and affected domains. Untyped edits preserve the dirty-session contract and invalidate conservatively. Ambiguous paths remain untyped. Notify before the next read or render. Run any intermediate validation against detached or uncached data and discard temporary state after a failed operation. GEDCOM rollback restores canonical collections and resets the live read generation. Post-commit place enrichment is a separate session-local job: it validates current project and record identity before writing a point, keeps provider diagnostics and provisional identity outside canonical records, and uses canonical reference-safe merge only for verified unchanged duplicates.

## Implemented detached validation

`prepareProjectDraft()` accepts project metadata and authored collections as JSON-compatible data. Collections may be omitted for an empty project. Supplied collections must be arrays. The input excludes derived events, activity, and notifications. Record IDs are unique within each collection, and project-owned records identify the input project.

Preparation clones the input and validates record shapes and references before rebuilding the timeline. References to timeline rows are resolved in a second pass. An invalid draft returns errors without prepared records. Diagnostics identify collections, records, and fields, with row indexes when a usable ID is unavailable.

Structured dates identify a calendar, date type, and state. Calendar parts contain year, month, and day values as integers or null. Structured Place IDs in dates and facts resolve within the project. Board-local child memberships identify their person, record a supported parentage type, and may carry an override for each parent in the same family. Board image assets can retain their metadata when the image locator is unavailable.

The contract suite checks that the detached Whiskerfield draft preserves its authored records exactly, reconstructs the same timeline as startup, and preserves resolvable evidence links. The unmodified sample board diagram passes validation before theme colors are applied. The suite also checks a blank project, malformed fields and references, and metadata-only media.


## V1 backup boundary

V1 retains project metadata and the collections below. The metadata-only Whiskerfield round trip exercises this boundary with photo, Archive, and board image bytes removed. Backup serialization and restore remain follow-up work in #332.

| Data | Included collections |
| --- | --- |
| Genealogy | `people`, `families`, `reviewDismissals` (plus optional `project.reviewSettings`) |
| Places | `places`, `placeSavedFilters`, `placeIssues` |
| Photos | `media`, `albums` |
| Evidence | `archiveFolders`, `archiveFiles`, `sources`, `sourceLinks`, `links` |
| Notes | `noteCollections`, `notes` |
| Geneograph | `boardCollections`, `boards` |
| Publishing | `publishDrafts` |

Exclude generated timeline rows and counters, activity, notifications, active filters and selections, scroll and viewport state, and media bytes and session locators. Never persist computed consistency findings, indexes, scan timestamps, status, or scheduler queues (#312); only authored `project.reviewSettings` and `reviewDismissals` belong in the backup boundary. Saved Places filters are project records.

`prepareProjectDraft(project, records)` accepts project metadata separately from the collections. Missing collections are treated as empty. Unknown collections and input containing `events`, `activity`, or `notifications` are rejected. The input must be JSON-compatible and is limited to 1,000,000 values across metadata and collections, with at most 64 nested levels. The function validates on a detached copy and returns either diagnostics or the detached project and records with regenerated events. It does not commit the project. The backup serializer is responsible for excluding binary locators before producing the backup.

### File envelope and limits

A V1 backup is a UTF-8 JSON object in a `.ggproj` file. It contains `format` with the literal value `geneograph-project`, `version` with integer value `1`, `exportedAt` as a UTC ISO 8601 timestamp, one `project` metadata object, and one `records` object keyed by the included collection names above. There is no multi-project payload. Any displayed counts come from the validated payload.

The future reader must reject files above 32 MiB before reading their contents, and reject malformed JSON, invalid envelopes, and unsupported format or version before remapping. Cap authored records at 50,000 across top-level collections. Enforce the existing draft bounds of 1,000,000 values and 64 nested levels, including nested board records, along with canonical per-field limits. Export must use the same limits so it cannot produce a file V1 cannot reopen.

### Media references without binaries

Keep project media, Archive file, and board asset metadata under their original record IDs in the serialized project. Preserve album membership, portrait IDs and crop, Archive evidence links, and board image references. A board-local asset ID remains scoped to its board. During restore, remap the IDs and their references together if the destination requires new IDs.

Exclude the bytes and session-specific locators that contain or expose them, including inline data URLs, object URLs, preview URLs, local file paths, and remote content locators that the backup cannot restore offline. A metadata record with unavailable content has no usable source locator. The restore flow must show an unavailable-media placeholder and must not fabricate a filename, reuse a destination project's file, or drop a valid relationship just because its bytes are absent. A missing metadata record is a dangling reference and fails validation.

For a project cover chosen from its photo library, preserve coverPhotoId and coverPosition with the related media metadata. Exclude coverImageSrc, including when it is a cropped copy. A cover uploaded solely for the cover has no media record to reference. Preserve the cover style and position, and display the unavailable-cover state until the user chooses another image. Preset covers retain their preset key and use the application asset for that key.

The project backup contract is separate from the Geneograph board file contract. A standalone board export may embed its own images. A project backup retains board image objects and asset metadata while applying the project-wide binary exclusion.

The future restore flow is local and offline. It previews the validated source project name, export date, counts, and exclusions, and accepts a name for a separate restored project. It must call `prepareProjectDraft()` with the fully remapped authored records and commit the new project atomically only after validation succeeds. Cancel, unsupported versions, and errors leave existing projects, the active view, and project collections unchanged. Manual backups preserve a snapshot. Later edits require a new download.

### Restore identity and reference rewriting

Allocate the destination project ID first and assign it to the project record and each owned record. Allocate collision-free IDs for collections whose runtime lookups use global IDs. Preserve board-local IDs unless the destination board itself already contains those IDs. Use a separate map for each board and each local record kind.

Use collection-scoped identity maps even when two collections share the same original ID. Preserve the transient `connectionPairForRelationship().personAId/personBId` descriptor outside serialization. Rewrite all structured references. This includes project defaults and covers, family partner and child IDs, parentage keys, fact Place and media IDs, collection memberships, person-region keys, reciprocal note links, Archive evidence and folder references, and typed Source targets. Board nodes and edges use board-local maps for people, assets, family links, panel IDs and endpoints. Links from a board to the Family Tree, project Places and project media use the project collection maps. Never rewrite a plain-text mention as though it were an ID.

Regenerate derived events from the remapped records. Map each old derived event ID to the new ID by its originating person, family or fact, then rewrite Source, Archive and Notes event references before validating the complete draft. If any structured reference is unresolved, report its owning record and field and leave the current project untouched.
