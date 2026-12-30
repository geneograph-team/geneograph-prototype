# Places

## Purpose

Define project-scoped Place identity, associations, map and geocoding behavior, review, merge safety and localization.

## Requirements

### Requirement: Canonical, project-scoped Places
The prototype SHALL use canonical project-scoped Place records with
name, optional alternative names, optional coordinates, optional
approximate radius, and timestamps. No legacy `coords` migration step
is needed for the current sample.

#### Scenario: Create a Place
- **WHEN** a Place is added from supported editor flows
- **THEN** it belongs to the current project and is visible there

### Requirement: No Place soft delete
The canonical Places collection SHALL contain only present records;
it SHALL NOT retain deleted flags, tombstones, or a Place trash/restore
workflow. Confirmed removal SHALL clean associated references and
review decisions as documented by the owning record helpers.

#### Scenario: Delete a Place
- **WHEN** the user confirms permanent removal
- **THEN** the Place no longer resolves by ID, and linked views do not
  refer to a destroyed project Place ID

### Requirement: Prototype data lifetime
The baseline seed SHALL contain ten canonical Places. In-memory Place
changes SHALL reset to the seeded state on reload; this does not
represent production persistence.

#### Scenario: Reload after deletion
- **WHEN** the prototype reloads
- **THEN** the canonical seeded Places are restored

### Requirement: Canonical reference-safe Place changes
Place review, deletion and merge SHALL use an authoritative project-scoped canonical reference traversal. Confirmed merge SHALL retarget authored references and deduplicate redirected evidence; general confirmed deletion SHALL clear references without leaving dangling IDs and SHALL keep the Place's name as plain place text wherever the referring record or date holds place text and has none. The `unlinked` review dismissal SHALL be accepted by the canonical validator without changing the Place shape or backup scope.

#### Scenario: Merge or delete a referenced Place
- **WHEN** the researcher confirms a merge or general deletion
- **THEN** canonical references are redirected or removed safely, without changing unrelated project records.

#### Scenario: Delete a Place used by people, events and photos
- **WHEN** the researcher deletes a Place that a birth, a family event, a fact date or a photo refers to
- **THEN** each of them shows the Place's name as plain text, and Notes, Archive and Source links to it are cleared

### Requirement: Shared Places association semantics

Places surfaces SHALL use consistent project-scoped association and filtering semantics.

#### Scenario: Resolve Place associations

- **WHEN** the directory, inspector or selector displays and filters linked records
- **THEN** the following rules apply:

    The Places directory, selected inspector and place selector SHALL preserve project-scoped associations and canonical ordering. A combined person and event filter SHALL require a matching person connected to a matching event at the place. Review SHALL preserve distinct affected-place counts and the existing duplicate and dismissal rules. The selected-place inspector SHALL preserve chronological event order, person grouping, stable ties, and ownerless events. View all SHALL show the full connected event groups and rows, and Show less SHALL restore the existing preview limits.

#### Scenario: Combined filters and evidence expansion

- **WHEN** a user combines person and event filters or expands a selected Place's evidence
- **THEN** only qualifying person-event associations are included, and View all/Show less preserves the defined order, grouping and preview limits

### Requirement: Recognize country context independently of display language

Place display and grouping SHALL recognize stable country identity independently of interface language.

#### Scenario: Resolve country context

- **WHEN** a place name is interpreted or the display language changes
- **THEN** the following rules apply:

    Place display, country grouping and filtering SHALL use stable recognized modern or historical country identities rather than the last comma component. Recognize complete multilingual aliases and parenthetical context conservatively; the constituent countries of the United Kingdom (England, Scotland, Wales, Northern Ireland) group under the United Kingdom. Unknown and contradictory country context SHALL remain unknown. Preserve authored names; localized country labels SHALL NOT mutate records. Existing country filter values SHALL resolve compatibly where recognized.

    Possible duplicate review MAY include exact locality names with one missing hierarchy and one known coordinate; a suggested merge is not proof of identity. Automatic reconciliation of imported records follows the stricter verified identity and reference-remapping rules in [GEDCOM import](../gedcom-import/spec.md).

#### Scenario: Change the display language

- **WHEN** the interface language changes for a recognized country or unknown hierarchy
- **THEN** country grouping stays based on the recognized identity, authored names remain unchanged and unknown context is not guessed

### Requirement: Hosted vector map and local fallback
Hosted HTTP(S) Places SHALL render vector maps with pinned MapLibre GL JS
and OpenFreeMap map data, preserving marker/route selection, attribution,
and the active project. Supported HTTP(S) operation SHALL retain list and
manual coordinate entry even without an interactive map.

#### Scenario: Map is unavailable
- **WHEN** the map is unavailable or fails to load on a supported HTTP(S) origin
- **THEN** users can still add and edit Places with or without coordinates

### Requirement: Current map styles

Hosted Places SHALL use the approved upstream light and maintained local dark styles.

#### Scenario: Load the effective basemap

- **WHEN** the hosted map initializes or changes theme
- **THEN** the following rules apply:

    Light SHALL use upstream OpenFreeMap Liberty. Dark SHALL use the
    GeneoGraph-maintained local Liberty-derived
    `src/assets/map-styles/liberty-dark.json` style. The obsolete Dark paint
    override approach is historical and is not the current runtime.
    The adapter SHALL guard the known nullable road-shield reference-length
    comparisons before MapLibre evaluates the hosted style, including on theme
    changes, without changing other upstream style content. See
    [map style maintenance](../../../doc/map-style-maintenance.md).

#### Scenario: Change effective theme
- **WHEN** a hosted Places map changes between Light and Dark
- **THEN** the corresponding style is used while Place routes/markers
  remain available

### Requirement: Approximate geographic areas
A Place MAY have exact coordinates, a representative center and
`approximateRadiusMeters` from 1 to 1,000,000 metres, or no identified
position. A radius SHALL require valid center coordinates and indicate
uncertainty rather than a physical or administrative boundary.

#### Scenario: Map an approximate location
- **WHEN** a Place has a valid center and radius
- **THEN** the approximate area is represented geographically, while
  route calculations use the representative center rather than imply
  measured travel

### Requirement: Compatible Places map updates

Compatible updates SHALL retain the existing map and camera while rejecting obsolete work.

#### Scenario: Update an existing map

- **WHEN** the visible Places result changes, a position edit is staged or the map is left
- **THEN** the following rules apply:

    A compatible update in the same project SHALL retain the map and camera while applying the latest visible places and marker content. Switching away from the map SHALL release its resources. A queued mount SHALL be discarded if its host or project is obsolete. A compatible update during Add or Move SHALL preserve pending coordinates, radius text, validation, the draft marker and usable editing controls. Cancel SHALL restore the draft snapshot. Use position SHALL stage coordinates in the editor for Save.

#### Scenario: Refresh during a staged position edit

- **WHEN** a compatible same-project Places update arrives during Add or Move
- **THEN** the current camera, map and staged coordinate/radius controls remain usable; Cancel restores the snapshot

### Requirement: Silent fallback and normalized results
Interactive/manual browser search SHALL use Geoapify first, then LocationIQ when the
primary is unavailable or returns no usable matches. The provider switch
SHALL be invisible and result shapes normalized.

#### Scenario: Primary unavailable
- **WHEN** Geoapify fails, times out, or has no browser key
- **THEN** LocationIQ is attempted without losing the search string

### Requirement: Cancellation does not leak stale results
Newer queries, dismissal, or component teardown SHALL abort previous
requests and prevent stale results or fallback from appearing.

#### Scenario: Type during lookup
- **WHEN** the user changes the query while a request is in flight
- **THEN** the old result SHALL not overwrite the newer query's state

### Requirement: Provider attribution and credential boundaries
Provider credits SHALL be accessible alongside suggestions and in the
Data providers interface. Restricted public browser credentials SHALL
not be committed to tracked source; hosted credentials MAY be injected
into the deployed artifact. Manual Place entry SHALL work without keys.

#### Scenario: No provider available
- **WHEN** both geocoders are unavailable
- **THEN** users can still create Places and edit coordinates manually

### Requirement: External results represent inhabited settlements
External map suggestions SHALL include only classified inhabited cities,
towns, villages, hamlets and smaller named settlements, excluding streets,
districts, suburbs and administrative units.

#### Scenario: District and city share a translated name
- **WHEN** a provider returns a same-named city and administrative district
- **THEN** the city remains selectable and the district is not suggested

### Requirement: Conservative duplicate suppression
Only results with shared provider identity or matching name, type, full
administrative context and near-identical coordinates SHALL be merged.
Different settlements with matching names SHALL remain available.

#### Scenario: Two distinct villages called Newtown
- **WHEN** villages have the same name but different contexts or coordinates
- **THEN** both appear as distinct suggestions

### Requirement: Preserve fallback and manual entry
For interactive/manual search, an empty set of eligible Geoapify results SHALL permit LocationIQ fallback.
Aborted searches SHALL never continue with a second provider. Existing
project Places and free-text historical place entry SHALL be unaffected.

#### Scenario: Geoapify returns streets only
- **WHEN** Geoapify returns no eligible settlement after filtering
- **THEN** LocationIQ is tried with the requested language and settlement tags

### Requirement: Limit results after filtering
The adapter SHALL return at most the requested number of valid,
non-duplicate results, obtained from a bounded provider response without
unbounded extra requests.

#### Scenario: Excluded records arrive before a city
- **WHEN** a provider places a street before an eligible city
- **THEN** the city may occupy a result slot after the street is discarded

### Requirement: Present consistent structured settlement names

Map suggestions and newly saved map-selected place names SHALL prefer structured settlement, useful county, full region and country names in the requested language where available. Remove redundant components and known postcodes, expand codes only with reliable country-scoped mappings, retain useful fallback context, and preserve coordinates and conservative identity checks. Existing stored and manually entered names SHALL remain unchanged.

#### Scenario: Select a settlement result

- **WHEN** a user saves a provider result with structured geographic components
- **THEN** the new name uses useful nonredundant localized components without changing the returned coordinates or existing authored names

### Requirement: Two-line place rows in pickers and suggestions

Every list where a place is picked or suggested SHALL show the place name in bold on the first line and its region and country on a smaller second line, in the shown language, for localized and plain records alike. Map results keep their name and returned context in the same two lines. A row MAY add its own status after the context, and a place without wider context MAY show one line or the list's own fallback.

#### Scenario: Pick a localized sample place

- **WHEN** a Russian interface lists Whiskerfield in a place field
- **THEN** the row shows the translated settlement name first and the translated region and country below it

#### Scenario: Lists that use two-line rows

- **WHEN** a place is picked or suggested in a place field in People or Family Tree, the Places editor name suggestions, the canvas place picker, or the shared record picker in Archive or Notes
- **THEN** its rows follow this two-line layout

### Requirement: Recall-first automatic import matching

Automatic import lookup SHALL use a single configured provider and preserve the distinction between provisional placement and verified identity.

#### Scenario: Evaluate automatic import candidates

- **WHEN** automatic lookup prepares a settlement query and evaluates ranked provider results
- **THEN** the following rules apply:

    Automatic import lookup SHALL choose one configured provider before dispatch: Geoapify if configured, otherwise LocationIQ if configured. It SHALL NOT retry through the other provider on empty, rejected, ambiguous or failed results. Quota responses stop the queue. Reuse throttling, cancellation, attribution and credential boundaries. Manual search retains its fallback. Manual and automatic query preparation and response language SHALL align for recognized settlement inputs, preserving unrestricted manual input. The lookup language follows the spelling of the place name: Latin names use English, and Cyrillic names use Ukrainian or Russian by their letters and endings; a Cyrillic name that fits both follows a Ukrainian interface, otherwise Russian. Meaningful bare settlement names and incomplete or reversed hierarchy are eligible without inferring country from script; normalize prefixes and administrative abbreviations for lookup/comparison only.

    Select the first plausible provider-ranked name match; if none exists, accept the first provider-only name with strong settlement-level confidence (at least .85, falling back to overall confidence when settlement confidence is absent) and corroborating complete supplied geographic context. Tolerate bounded multilingual aliases, transliteration and spelling variants, missing optional scores and compatible generic city classification when finer type metadata is absent. Low overall address confidence, competing plausible settlements or a full response pool alone SHALL NOT veto placement. Exclude explicitly contradictory country or comparable administrative evidence, invalid coordinates and incompatible settlement types; historical or unsupported hierarchy remains unresolved. Do not infer sovereignty or rewrite recorded jurisdiction.

    Only the separate strict identity verification path may authorize unattended reconciliation, not provisional placements. Retain local diagnostic reason, provider and available confidence scores; unresolved places offer localized reasons and eligible explicit retry, while provisional assignments are identified in the inspector. No automatic cross-provider retry, new telemetry or canonical schema change. See [GEDCOM import](../gedcom-import/spec.md) for scheduling, source-coordinate protection and reconciliation.

#### Scenario: Several plausible settlements

- **WHEN** several eligible settlements match an incomplete name or the provider returns a full candidate pool
- **THEN** the first plausible name match in provider order receives coordinates
- **AND** a provisional match does not qualify as verified identity for automatic merging
- **AND** an explicitly contradictory candidate is skipped.

### Requirement: Issue groups reflect current records
Needs review SHALL show active invalid-coordinate items only when they
exist, missing map positions, unlinked Places,
possible duplicate pairs, and
a Dismissed group for review decisions. Groups SHALL respect project
scope and the review search.

#### Scenario: No invalid coordinates
- **WHEN** the project has no active invalid-coordinate issue
- **THEN** Coordinates need correction is not displayed as an empty group

### Requirement: Separator-insensitive local Places search
The Places directory (map and list) and Needs review search SHALL match the
query case-insensitively against each searchable value separately, treating
hyphens, Unicode dashes and runs of whitespace as one word separator in both the
query and the value. Stored names, geocoder search, duplicate detection,
filters and ordering are unchanged. A query of only separators SHALL match
nothing, and a match SHALL NOT span two separate names.

#### Scenario: Dashed alternative name
- **WHEN** a Place has the alternative name Дом - 3
- **THEN** `Дом - 3`, `дом 3`, `дом-3`, `дом – 3` and `ДОМ  3` find it
- **AND** `дом 4` does not.

### Requirement: Dismissal reason editing
The saved dismissal explanation SHALL be labelled **Dismissal reason**
(«Причина отклонения» in Russian) in both its read-only summary and its
editing form. When the reason editor is open, Restore SHALL be hidden
until Cancel returns to the summary; saving may rerender the row.

#### Scenario: Edit and cancel a dismissal reason
- **WHEN** the user opens Edit reason for a dismissed Place review item
- **THEN** Restore is not shown while the textarea and Save/Cancel are visible
- **AND** Cancel restores the normal summary and Restore control

### Requirement: Unified missing-position review rows
Active and dismissed missing-position items SHALL use one selectable review-row
structure with the localized singular No map position heading, Place name, optional
actual broader Place, linked-record total and contextual actions. An absent broader
Place SHALL not produce placeholder text or an empty line. Dismissed rows SHALL show
the dismissal reason beneath the record details. Selection SHALL continue to use the
Place ID and show the ordinary Place inspector.

#### Scenario: Missing broader Place
- **WHEN** a Place with no broader Place has a missing-position issue
- **THEN** its row shows No map position, its name and linked count without a
  No broader place recorded placeholder

#### Scenario: Dismissed Place without broader Place
- **WHEN** a dismissed missing-position Place has no broader Place
- **THEN** the row shows No map position, its Place name, linked count and dismissal reason without a placeholder line

### Requirement: Dismissal and restoration
A dismissed item SHALL move out of the active group; restoring it SHALL
return a still-relevant issue to review. Duplicate dismissal SHALL be
pair-specific, not a blanket waiver for either Place.

#### Scenario: Two candidate pairs
- **WHEN** a user keeps A and B separate
- **THEN** the A–C pair remains independently reviewable

### Requirement: Consistent inspector warning cards
Place inspector warnings SHALL use a shared accessible card structure with a
fixed-width warning icon, prominent title, tertiary Open review control,
aligned readable description, and optional contextual actions. The text and
actions SHALL share a common leading alignment independent of card height.
Narrow inspectors and longer EN/RU labels SHALL wrap without horizontal
overflow. Existing review, fix, and dismissal behavior SHALL be preserved.

#### Scenario: Missing-coordinate review
- **WHEN** a Place has a missing-coordinate review warning
- **THEN** its title, description, Add position and Dismiss actions follow
  a consistent visual hierarchy and preserve their keyboard behavior

#### Scenario: Possible duplicates
- **WHEN** a Place has possible duplicate candidates
- **THEN** the inspector renders the same warning-card structure and
  navigation control without an empty action row or duplicate counter

### Requirement: Unlinked Places review

Unlinked Places review SHALL use authored project references and provide the approved review actions.

#### Scenario: Review unlinked Places

- **WHEN** a Place has no live authored references or a review action changes its status
- **THEN** the following rules apply:

    The prototype SHALL identify Places without live authored references in their owning project, independently of the five display counters. It SHALL present an Unlinked places group with Keep/Restore and confirmed Delete place. Review deletion SHALL refuse if a reference exists at confirmation. Missing map position SHALL be reviewed independently of live references: a Place without a map position and without live references SHALL appear in both the Missing map positions and Unlinked places groups, each group counting its own items, while active review totals count distinct affected Places. Keep or Dismiss on one issue SHALL not hide the other; a new live reference SHALL resolve only unlinked and valid coordinates only the missing position. A zero-reference missing-position description SHALL not state a linked-record count. Keep decisions SHALL expire when the Place gains a live reference.

#### Scenario: An unlinked Place without a map position
- **WHEN** a Place has no map position and no live references
- **THEN** it appears under Missing map positions and Unlinked places
- **AND** the review total counts it once
- **AND** keeping it as unlinked leaves the missing-position item active.

#### Scenario: A board-only dependency
- **WHEN** the only reference is a project-scoped Place node or board fact
- **THEN** the Place is not unlinked

#### Scenario: A stale delete confirmation
- **WHEN** a previously unlinked Place acquires a reference before confirmation
- **THEN** no Place or reference is deleted.

### Requirement: Duplicate warning never blocks creation
A possible duplicate while adding/editing a Place SHALL be advisory.
A valid Place save SHALL proceed even when the warning is still visible.
Use existing Place and Dismiss SHALL be optional and available directly
in the warning. Dismiss SHALL affect only the current editor draft, not
saved-pair review decisions; valid creation remains nonblocking.

#### Scenario: Create while warned
- **WHEN** a valid new Place resembles an existing record
- **THEN** the user may save it without acting on the warning

### Requirement: Compact editor duplicate warning

The Place editor SHALL present a compact advisory duplicate warning without blocking ordinary editing.

#### Scenario: Present a duplicate warning

- **WHEN** an Add/Edit Place draft has a possible duplicate
- **THEN** the following rules apply:

    The advisory warning in Add/Edit Place SHALL show Dismiss with a leading
    close icon at the trailing top-right of its heading, using the same quiet
    visual treatment as the Place inspector warning. In Russian this action
    SHALL read «Отклонить», without changing the shared Dismiss translation.
    Place details SHALL be a lightweight disclosure with a chevron reflecting
    its expanded state. Merge in edit mode and Use existing place in add mode
    SHALL use the same bright warning-accent surface, contrast role, border,
    hover treatment, and compact sizing as the inspector's Add position action.
    These are entry points to further actions, not immediate merge or destructive
    operations. Dismiss SHALL remain quiet and secondary; Place details SHALL
    remain tertiary. Buttons SHALL retain accessible focus and touch states.
    None of these actions SHALL gate a valid Place save or change saved
    review decisions.

#### Scenario: Edit a possible duplicate
- **WHEN** a Place edit has a possible duplicate candidate
- **THEN** Dismiss with the close icon is at the top of the warning,
  Place details has an accessible disclosure chevron, and Merge is a
  bright warning-accent action beneath the warning evidence

#### Scenario: Add a possible duplicate
- **WHEN** a new Place draft has a possible duplicate candidate
- **THEN** the warning offers top-right Dismiss and a bright
  warning-accent Use existing place action
- **AND** creation remains valid without interacting with the warning

### Requirement: Context-aware, name-based matching

The shared matcher SHALL use conservative name and geographic context comparisons without rewriting records.

#### Scenario: Compare candidate place names

- **WHEN** canonical or alternative names are compared across scripts or contexts
- **THEN** the following rules apply:

    The shared matcher SHALL compare authored canonical/alternative names using comparison-only Unicode normalization and bounded reusable script transliteration, with conservative similarity, context and geographic evidence. Coordinate proximity or approximate area overlap alone SHALL NOT establish duplicates. Explicitly conflicting geographic context and implausible distances SHALL veto matches. Unknown translations SHALL NOT establish equivalence. No network request or place-name dictionary SHALL be used. Author names and the canonical Place schema SHALL remain unchanged.

#### Scenario: Corroborated different scripts
- **WHEN** two same-project Places have similar transliterated locality names and consistent administrative context or sufficiently close positions
- **THEN** the shared advisory detector may flag them as possible duplicates in Needs review and Add/Edit Place

#### Scenario: Unresolved translation
- **WHEN** a pair lacks sufficient name/context/position evidence
- **THEN** it remains separate

#### Scenario: Different countries
- **WHEN** two Places share a locality name but have contradictory geographic hierarchy
- **THEN** they are not suggested as a duplicate pair

### Requirement: Pair-specific saved-record decisions
Needs review SHALL show each possible saved Place pair once, allow
Keep separate and Restore per pair, and permit explicit Merge. A
material authored name, alias, coordinate, or radius change MAY reopen a pair. Equivalent normalized inputs and interface language changes SHALL preserve dismissal. The pair-key and fingerprint tuple format SHALL remain compatible with existing records.

#### Scenario: Dismiss one pair
- **WHEN** A–B is marked Keep separate
- **THEN** A–C remains visible when independently matched

### Requirement: Survivor-directed merge review

Merge review SHALL let the user choose the surviving Place and resolve field choices against that survivor.

#### Scenario: Choose a surviving Place

- **WHEN** a user opens a duplicate merge review
- **THEN** the following rules apply:

    Merge SHALL open directly without a Compare-only dialog, in the merge
    dialog shared with other records. The user SHALL select the surviving
    Place through its card. Only fields whose values differ SHALL be listed.
    Each listed field SHALL show both values as side-by-side cards in the
    order of the Place cards, and the user SHALL pick the value that stays;
    the other value is discarded. The survivor's card SHALL say when its
    value will change or be cleared. Alternative names are not a choice,
    because the survivor keeps the names of both Places.

#### Scenario: Default picks
- **WHEN** the user selects the Place to keep
- **THEN** a field with two values starts with the survivor's value
- **AND** a field with one value starts with that value, whichever Place holds it

#### Scenario: Clear a field
- **WHEN** the user picks the empty side of a field
- **THEN** the merged Place has no value for that field

#### Scenario: Choose all values from one Place
- **WHEN** several fields differ and the user keeps all values from one Place
- **THEN** every field takes that Place's value, except that an empty value does not replace a filled one

#### Scenario: Choose a different survivor
- **WHEN** the user selects the other Place to keep
- **THEN** pending field choices reset to the defaults for that survivor

### Requirement: Safe merge confirmation
The result SHALL preserve the survivor's ID/project/creation metadata,
deduplicate and retain original and alternative names, fill missing
non-conflicting details where valid, and reject incompatible location
and radius choices. Cancel SHALL leave original records unchanged.
Confirmation SHALL redirect structured references from People, Events,
Archive, Sources, Notes, Albums, and Geneograph boards; deduplicate
links and remove the other Place.

#### Scenario: Merge two connected Places
- **WHEN** both Places link to an existing record
- **THEN** the surviving Place receives the reference once, and no
  references to the removed Place remain

### Requirement: Unified pair review and comparison inspector

Duplicate review SHALL represent each pair as one selectable row and keep comparison context tied to that pair.

#### Scenario: Present duplicate pairs

- **WHEN** an active or dismissed pair is displayed or selected
- **THEN** the following rules apply:

    Each active or dismissed duplicate pair SHALL appear as one selectable review row
    with a Possible duplicate heading, both names, concise Place context, and one
    selected-state treatment for the full row. Selection SHALL use the stable pair key,
    independent of the selected individual Place. Merge and Keep separate SHALL be row
    actions for active pairs, and Restore SHALL use the same control appearance as
    other dismissed review items. Generic similarity explanations SHALL not clutter
    the list or Merge modal.

    Selecting a pair SHALL show both Places in a comparison inspector without choosing
    a survivor. Each Place SHALL offer View Place to switch intentionally to its normal
    inspector. Search, dismissal, restoration and merge SHALL clear or preserve pair
    selection only when the selected pair remains visible and valid.

#### Scenario: Two pairs share a Place
- **WHEN** A–B and A–C are visible and the user selects A–B
- **THEN** only A–B has the selected row treatment and the inspector compares A and B

#### Scenario: View one Place
- **WHEN** the user chooses View Place for B in the pair inspector
- **THEN** pair selection clears and B appears in the ordinary Place inspector

#### Scenario: Selected pair disappears
- **WHEN** search or a record edit removes the selected pair from visible findings
- **THEN** pair selection clears without selecting an unrelated pair

### Requirement: Contextual review vocabulary

Places Needs review and inspector SHALL use the Russian action «Отклонить»,
group «Отклонённые» and action «Вернуть на проверку». Shared translations
for Dismiss/Restore used elsewhere SHALL remain unchanged.

#### Scenario: Dismiss a review warning in Russian
- **WHEN** a user dismisses a Places review warning in Russian
- **THEN** the action says «Отклонить», the item appears under «Отклонённые»
- **AND** its review state can be restored without affecting the Place

### Requirement: Coordinate validation in complete sentences

The Place editor SHALL report latitude and longitude numeric-format,
valid-number and bounds errors as complete localized sentences. Validation
bounds (latitude −90 to 90, longitude −180 to 180) SHALL be unchanged.

#### Scenario: Latitude outside bounds
- **WHEN** the user enters 181 degrees of latitude in Russian
- **THEN** the field reports «Широта должна быть в диапазоне от −90 до 90.»
- **AND** saving remains blocked by ordinary coordinate validation

### Requirement: Consistent coordinate status and warning

Compact Places status labels SHALL use «Нет координат» / «Есть координаты»,
review descriptions SHALL use «Координаты не указаны», and missing-location
review actions SHALL use «Добавить координаты». Approximate Places with valid
center coordinates SHALL count as having coordinates.

#### Scenario: One linked record, no coordinates
- **WHEN** a Place has no coordinates and is linked to one record
- **THEN** the Russian warning says
  «Координаты не указаны. Связанных записей: 1.»
- **AND** the warning text uses a compact Places-only type size

### Requirement: Reversible localization of bundled sample Place names

In the Russian editor, bundled sample Place names and alternative names
SHALL be displayed using their known Russian sample translations. Saving
without editing or switching languages SHALL preserve original canonical
stored values. User-created Place names and geocoder results SHALL never
be translated automatically in editable controls.

#### Scenario: Open and save an unchanged bundled Place
- **WHEN** Meowbridge School is opened in the Russian Place editor
- **THEN** the input shows «Школа Мяубриджа, Северный Йоркшир, Англия»
- **AND** saving without edits retains its canonical English name and aliases

#### Scenario: Edit an unfamiliar name
- **WHEN** a user edits a custom Place name in Russian
- **THEN** the entered name is preserved as authored

### Requirement: Localized sample Place names resolve to canonical Places

Place inputs SHALL treat the localized display name of an unchanged built-in sample Place as the same Place as its canonical name. Selecting or retyping it SHALL link the existing Place and store its canonical name. Authored, imported and geocoder names SHALL be shown and stored as entered, without value translation.

#### Scenario: Select a localized sample Place

- **WHEN** a Russian-language user selects or types the localized name of a Whiskerfield Place in a person, burial or baptism place field and saves
- **THEN** the record links the existing Place and keeps its canonical name
- **AND** no new Place is created

#### Scenario: Enter an authored or geocoded name

- **WHEN** a user enters a name that matches no existing Place, or chooses a geocoder result
- **THEN** the field shows and saves the name exactly as entered or returned

### Requirement: Routes map

The Places toolbar SHALL offer a Routes toggle. While it is on, the Places map SHALL show, instead of the project's places, where one person's recorded ancestors were born, using each ancestor's birth place, else baptism place, and joining each parent's birthplace to their child's. Parentage SHALL NOT be inferred.

#### Scenario: Turn Routes on
- **WHEN** a user turns Routes on in the Places toolbar
- **THEN** the map shows the birthplaces of the Family Tree focus person's ancestors up to four generations, one pin per place with a count, and fits them
- **AND** the rest of the Places toolbar stays as it is
- **AND** the side panel shows the starting person, a generations stepper with how many ancestors are on the map, one highlight and the family lines

#### Scenario: Turn Routes off
- **WHEN** a user turns Routes off, switches to the list view or selects a place in the place list
- **THEN** the map shows the project's places again

#### Scenario: Ancestor without a birthplace
- **WHEN** an ancestor has no mapped birth or baptism place
- **THEN** lines from their parents continue to the nearest descendant with a mapped birthplace and are drawn dashed
- **AND** the ancestor is not counted among those on the map

#### Scenario: Show one family line
- **WHEN** a user selects a grandparent's family line
- **THEN** that line's pins and lines stay and the others dim, until the user selects it again

#### Scenario: Change the starting person
- **WHEN** a user chooses Change and picks a person
- **THEN** Routes shows that person's ancestors until the user chooses to use the tree's person again

#### Scenario: Open Routes from a profile
- **WHEN** a user chooses Show routes on map on a person's profile
- **THEN** Places opens with Routes on, starting from that person

### Requirement: Place marker colours and styles

Ordinary pins SHALL use the Map Cyan category colour, the selected pin SHALL be larger in Heritage Green with a focus ring, and approximate areas SHALL use a dashed Map Cyan outline. A place MAY store a marker style made of a shared graph palette slot and an optional icon. A map-level Colour by setting (None, Event type, Country) SHALL colour pins automatically, and a stored place colour SHALL always win. Pins and Routes lines SHALL take the shade that the slot has in the effective theme, adjusted where needed so that it stays visible on the map.

#### Scenario: Customize a place marker
- **WHEN** a user chooses a colour and an icon for a place in the Place editor and saves
- **THEN** the place's pin uses that colour in both themes and shows the icon, whatever Colour by is set to

#### Scenario: Colour by event type
- **WHEN** Colour by is Event type and a place has several matching event types
- **THEN** the pin takes its most frequent visible type, ties in event-type order, its tooltip lists the types, and the legend explains each colour
