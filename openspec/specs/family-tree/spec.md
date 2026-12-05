# Family Tree

## Purpose

Define the canonical occurrence, layout, navigation, card, coloring, and viewport behavior of the Tree.

## Requirements

### Requirement: Select one parental household per occurrence

The Family Tree SHALL display at most one recorded parental household per occurrence. Temporary choice takes precedence over saved choice, then Automatic. Automatic favors the traversal parent, then recorded parentage and stable family order. The adoptive default ranks wholly adoptive families first. A sole household is always eligible. Distinct Automatic contexts may use separate occurrences to preserve legitimate branches. Explicit choices suppress that fallback except as specified below.

#### Scenario: Keep a visible biological parent connected

- **WHEN** an already visible alternate household shares a recorded parent with the selected household and adds an otherwise unshown biological parent, including with a valid saved or temporary choice
- **THEN** show a second occurrence connected only to the alternate household, using the existing duplicate-person indicator. The selected household retains the primary card, focus, partner and descendants. Respect visibility depth; an ineligible or hidden alternate adds no occurrence. Preserve recorded membership.

#### Scenario: Suppress a redundant parental choice

- **WHEN** a family's nonempty set of recorded parent IDs and parentage types for a child is a strict subset of another family's links for that child
- **THEN** exclude the redundant family from Tree choices, traversal and duplicate occurrence rules. Resolve a saved or temporary selection of it to the highest-ranked eligible containing family using the existing stable order. Preserve both records and the stored preference. Equal sets and differing parentage stay eligible.

#### Scenario: Temporarily switch a displayed household

- **WHEN** an occurrence has a visible incoming connector and multiple parental families
- **THEN** its ancestry-side +N control opens a keyboard accessible list of the eligible households and recorded parentage. A choice sets the child's primary household for the project session while preserving focus; the eligible visible biological household exception still applies. Restore default clears the temporary choice. Project reopen or a global preference change clears project temporary choices. A saved child preference change clears only that child's choice.

#### Scenario: Draw the actual child parentage

- **WHEN** an occurrence has an adoptive or mixed biological and adoptive household
- **THEN** use regular dashes for wholly adoptive parentage and the alternating short/long pattern for mixed parentage. Classify from the recorded parent links for that child, ignore placeholder slots, and keep a neutral stroke on segments shared by children with differing styles. Preserve routing and partner styles.

### Requirement: Provider and identity

Family Tree SHALL use the local ELK placement provider, preserve canonical identity across occurrences and use the incremental renderer.

#### Scenario: Resolve and present a Tree

- **WHEN** a Family Tree is built or updated in a supported orientation
- **THEN** the following rules apply:

    Family Tree SHALL use one local ELK 0.12.1 placement provider and one incremental D3-assisted renderer in Vertical and Horizontal. Vertical is the default. Fan is disabled. Geometry errors offer a localized Retry. When valid ELK geometry cannot be represented by the inline router, the view may display native routes with a diagnostic. The app sends only anonymous layout data to the local solver service.

    Every card appearance SHALL resolve to one canonical person. Duplicates are visual occurrences with stable context IDs and one primary occurrence. Detect reconnections through relationship paths, including collateral marriage bridges and incompatible generation contexts. Ordinary partnerships, repeated family records, and legitimate drawable cycles do not by themselves require copies. Preserve all recorded family memberships and roles, including when visual instances partition a family’s children. A repeated person’s visible upstream ancestry has one owner. Offer transfer only to a compatible occurrence when it preserves reachability and generations. An occurrence whose ancestry is shown elsewhere does not acquire an unknown-parent placeholder on that basis.

    Selecting a visible card updates the canonical selection. Explicit Focus and choosing from Recently selected people update the focus and center it, with the current compatible focus requiring no repeat solve. Ordinary search and card selection use the existing selection navigation. Add relative anchors to the clicked appearance and its canonical person. Opening, toggling or canceling its dialogs preserves the focus and viewport. A successful relationship change refreshes topology.

#### Scenario: Select or focus a repeated person

- **WHEN** a user selects or explicitly focuses a visual occurrence of a repeated canonical person
- **THEN** selection resolves to the same person, while focus centers the compatible occurrence and compatible geometry is reused and incompatible layout inputs require new geometry

### Requirement: Visibility and settings

Family Tree SHALL apply the approved generation limits and extended-family visibility settings.

#### Scenario: Resolve visible relatives

- **WHEN** the user changes visibility settings or the focused person's genealogy
- **THEN** the following rules apply:

    The default ancestor, descendant and extended-family settings SHALL be 5, 3 and enabled. The supported ancestor range is 0–8 and descendant range is 0–5. Descendant depth is counted independently below the focus and eligible siblings, with siblings admitted at ancestor depth one or higher. At depth two or higher, Show extended family adds eligible aunts and uncles and applies the same descendant budget below each. This toggle does not add siblings of grandparents or older ancestors. Visibility is independent of branch colors. Draw only admitted family memberships. Committed orientation, depths, extended-family visibility and colors persist per project where browser storage is available. Saved camera bookmarks apply only to matching geometry.

#### Scenario: Change visible generations

- **WHEN** the user changes ancestor or descendant depth or extended-family visibility
- **THEN** only admitted memberships are displayed, with depth counted according to the focus, sibling and collateral rules

### Requirement: Staged Tree settings sidebar

Tree Settings SHALL stage Visibility, Coloring and Palette choices until Apply or Cancel.

#### Scenario: Edit a staged Tree configuration

- **WHEN** a user opens Tree Settings and edits or switches sections
- **THEN** the following rules apply:

    Tree Settings SHALL offer Visibility, Coloring and Palette sections in the existing settings-sidebar pattern, with persistent Apply and Cancel actions. The Visibility section SHALL use Show extended family for the existing collateral visibility rule. The Palette section SHALL show all sixteen slots, their reference-relative paths and origins, separate enabled/inactive indicators and missing origins, and theme-specific editing and reset controls. The Palette theme/reset toolbar SHALL scroll with the Palette content, while the modal header, navigation and footer remain outside the scrolling panel. There SHALL be no standalone canvas legend. Switching sections SHALL preserve unsaved edits; dismissal SHALL discard them.

    The Visibility section SHALL allow changing the actual project default person through the same person selector as Coloring. The selection SHALL be staged until Apply, validated against the current project, and SHALL NOT implicitly change current focus or branch reference. The branch reference field SHALL explain that colors follow that person's ancestors.

#### Scenario: Switch settings sections

- **WHEN** the user stages a visibility, default-person or palette change and switches sections
- **THEN** the draft remains intact, Cancel discards it and Apply validates and commits the staged preferences without implicitly changing focus or branch reference

### Requirement: Tree settings presentation and person selection

Tree Settings SHALL maintain stable, accessible section presentation and staged person selection.

#### Scenario: Present settings and person pickers

- **WHEN** a user switches sections or searches for a staged person selection
- **THEN** the following rules apply:

    Visibility and Coloring SHALL use a consistent compact, left-aligned form layout while Palette retains the full panel width. The modal dimensions SHALL remain stable when switching desktop sections. Visibility SHALL use Default person and Visible generations headings without repeating the default-person field label visually; the field SHALL retain an accessible name. Coloring SHALL distinguish color channels from branch settings, retain the branch reference selector, and explain that collateral coloring does not alter tree visibility. Generation inputs, color channels and branch count SHALL share the same equal-width three-column grid, with the channel row aligned to the person-picker row and dividers. Controls SHALL reduce to fewer columns on narrow screens without horizontal clipping.

    The default-person and branch-reference selectors SHALL display a normal search field without a dropdown toggle. Matching people SHALL be offered only for a nonblank query. Clearing the query SHALL close the results; choosing a result SHALL stage the selection and retain the selected-person preview. Existing keyboard selection and removal SHALL remain available.

#### Scenario: Search in a staged person selector

- **WHEN** a user types, selects a result or clears the default-person or branch-reference query
- **THEN** matching results appear only for a nonblank query, selection remains staged, and clearing closes results without removing the selected-person preview

### Requirement: Placement and routing

ELK SHALL own initial placement and generation geometry; subsequent routing SHALL preserve the accepted family structure.

#### Scenario: Place and route occurrences

- **WHEN** the layout contains recorded relationships, missing parents or multiple partnerships
- **THEN** the following rules apply:

    ELK SHALL own initial placement, compound geometry and generation alignment. Real cards align to their assigned generation axis. Birth chronology is a visual input preference after occurrence resolution, with undated/yearless cases last and recorded-order ties. It yields to ancestral placement and ambiguous household constraints. Changing chronology alone SHALL preserve occurrence identities, ancestry ownership and semantic family endpoints. The layout cache key uses both recorded topology and effective visual order.

    Principal partnerships are selected relative to focus, prioritizing direct ancestry, proximity and visible children with stable input ties. The native order prefers male left in Vertical and above in Horizontal in applicable principal pairs, and father left/above for missing-parent slots. Secondary partners retain placement flexibility. Unmet ordering preferences generate nonfatal diagnostics. Ordinary partner gaps use a nominal minimum of 40 layout units. Secondary partners retain midpoint-based clearance and clamping. Use at most two ELK solves per uncached request.

    Missing-parent placeholders retain shared dimensions. Vertical paired missing slots span the 300-unit ordinary card width including the 40-unit gap in the unconstrained fixture. Horizontal slots are full-size. Invisible missing-ancestral reservations are bounded by visible depth, move with their owner, and create no canonical records, visible occurrences or routes. Vertical placeholder compounds use zero extra side padding, slot-width reservations and retained depth padding. Horizontal keeps its existing compound rules. Native chains may bend.

#### Scenario: Place missing parents and multiple partnerships

- **WHEN** a new layout contains missing-parent slots or competing partnerships
- **THEN** canonical membership, generation alignment, principal ordering preferences, placeholder reservations and nominal gap rules remain intact with at most two solves

### Requirement: Guarded refinement and inline routing

Guarded refinement SHALL respect family geometry and use the approved inline routing rules.

#### Scenario: Refine complex family geometry

- **WHEN** initial ELK geometry is eligible for refinement or inline connector routing
- **THEN** the following rules apply:

    Guarded refinement SHALL first balance eligible ordinary couples between their two distinct known parental households. It then aligns a sole recorded child’s partnership with its parental couple when the partner has no incoming edge in the visible occurrence layout. Visible parents and placeholders anchor that partner. Collateral compaction freezes the established main branch and translates eligible neighboring components rigidly within their order and clearance bounds. Guarded multi-partner separation also slides misaligned secondary partners or primary couples (along with unblocked same-row self-contained sibling subtrees) toward disjoint child spans within conflict-free bounds so separate family rails can share one lane without stacking. Reject adjustments that worsen protected objectives or increase any unrelated geometric conflict or its multiplicity. Reservations participate in the same bounds. For a focused sole child in a single-parent household, eligible equal-footprint slots may be reordered so the known parent and missing-parent card stay together on the focused side and other partners and their child groups are on the opposite side. This applies to either missing-parent role in both orientations. Reject the reorder when it would move an anchored child compound, create a focused-household underpass, increase the number of underpasses, or require native route fallback.

    The inline router uses one clear rail corridor per generation band and orders clearance-connected interval components independently, sharing levels where possible. Retain canonical endpoints and membership coverage. Use rounded terminal elbows and straight shared junctions. Separated and divorced connectors preserve the 10/8 dash pattern and midpoint phase (or routed junction for extended relationships). A crossing is visually distinct from a junction. Interleaved endpoints may still require overlapping spans or crossings.

#### Scenario: Lay out a complex family

- **WHEN** a new layout contains multiple partners, missing ancestors or competing child spans
- **THEN** the geometry preserves canonical endpoints, generation alignment, reservation and clearance rules; guarded adjustments do not worsen protected conflicts

### Requirement: Lifecycle and rendering

The retained Tree renderer SHALL reuse compatible geometry and reject obsolete layout work.

#### Scenario: Update a retained Tree

- **WHEN** the current project, layout or viewport changes
- **THEN** the following rules apply:

    The keyed renderer mounts visible cards, controls and intersecting connectors. Selection, pan, zoom, branch colors, and semantic detail changes SHALL trigger no ELK solve. Superseded and disposed requests SHALL not publish. The active project retains up to eight compatible layouts across orientations in a bounded in-memory LRU. Cache hits reuse geometry with current display records. Leaving Tree cancels the active request and disposes mounted rendering resources, while retaining completed compatible geometry for the active project. Project close, switch, replacement, import staging and rollback clear obsolete geometry. Tree timing operations use the shared [application diagnostics recorder](../application-diagnostics/spec.md), respecting module scope and detail mode. Detailed mode retains existing stage timings, counters and ELK pass fields; Basic mode retains high-level durations and outcomes. Leaving Tree or switching projects SHALL NOT stop or clear global recording.

    See the card details, coloring and viewport requirements below.

#### Scenario: Return to compatible geometry

- **WHEN** the user leaves Tree and returns to a compatible view in the same project
- **THEN** the mounted scene is recreated with fresh display records but completed geometry is reused without a solver pass; obsolete requests and project generations cannot publish

### Requirement: Shared local ELK layout execution service
Family Tree and other local consumers SHALL run anonymous ELK 0.12.1 graphs through one shared local execution service without reading canonical data, DOM trees, or renderers. On hosted origins, the service SHALL reuse one session Worker and terminate active Worker solves immediately on abort or supersession. Where Workers are unavailable, it SHALL fall back once per session to one reusable iframe and suppress stale replies without claiming main-thread interruption.

#### Scenario: Hosted Worker execution stays responsive and cancels immediately
- **WHEN** Family Tree requests an ELK layout on a hosted origin where dedicated Web Workers are permitted
- **THEN** the shared service runs the pinned ELK 0.12.1 bundle in a dedicated Worker off the main thread and reuses that warm Worker on subsequent passes and requests without repeating startup latency
- **AND** aborting or superseding an active Worker solve terminates the Worker immediately so superseded solves do not queue main-thread stalls, while preserving identical placement geometry

#### Scenario: Direct-file or Worker-restricted fallback preserves execution and isolates owners
- **WHEN** Workers are unavailable (`file:` protocol, `SecurityError`, load failure, or startup timeout)
- **THEN** the service falls back once per session to one reusable local iframe, runs queued solves serially across distinct owners, supersedes or cancels per owner without discarding other owners' queued work, and discards late/unknown/malformed replies

### Requirement: Identity, dates and controls

Tree cards SHALL expose accessible canonical identity, supported dates and applicable controls at their current detail.

#### Scenario: Render a person card

- **WHEN** a visible occurrence is presented at a supported detail level
- **THEN** the following rules apply:

    Cards SHALL expose accessible canonical identity and actions for all occurrences. Keep the 3:4 portrait ratio with crop and initials fallback. Detailed dates SHALL use structured facts, retain known precision and qualifiers, and use localized compact years at lower detail without inventing dates or status. Display an unknown side when only a death date is recorded, and when only birth is recorded for a person whose living status is unknown or deceased. No dates with confirmed living status leaves the date area empty. When neither date is recorded, Unknown and Deceased remain distinct.

    Card selection, hover and keyboard focus SHALL remain distinguishable from category coloring. Edit and Add relative identify the clicked record. Standalone Focus controls and ancestry badges keep separate actions. See the Progressive detail requirement below.

#### Scenario: Show a partially known lifespan

- **WHEN** only one qualified date or a living-status value is recorded
- **THEN** cards show the supported precision and unknown side where required, without inventing evidence; clicked actions resolve the canonical person

### Requirement: Portrait derivatives

Portrait derivative leases SHALL be limited to visible eligible avatars and released when demand ends.

#### Scenario: Acquire and release portrait leases

- **WHEN** a portrait enters, leaves or changes its visible demand tier
- **THEN** the following rules apply:

    Only visible full and short portraits with usable sources SHALL acquire thumbnail leases. Avatar intersection and device-pixel scale determine demand and tier. Project/module disposal, offscreen culling and revision changes release or replace leases. Tagged regions and person crop settings retain their source semantics; viewer and crop tools use the original. Offline project and generated images use the same lease workflow. Packaged photos can fall back to initials when the app runs under Edge direct-file access. Bundled portraits are supported over local HTTP.

#### Scenario: An avatar leaves the viewport

- **WHEN** a visible portrait is culled or its project or source is replaced
- **THEN** the obsolete lease is released or replaced and the original remains available to viewing and crop tools

### Requirement: Project display channels

Project Tree display settings SHALL keep the approved independent coloring channels and palette choices.

#### Scenario: Configure project colors

- **WHEN** a user edits or resets Tree coloring or palette settings
- **THEN** the following rules apply:

    Fill and outline independently support Gender, Branch and Neutral. Connectors support Branch and Neutral; normal and partner connectors use the chosen neutral color for unresolved or neutral paths. Preserve existing branch classification and selection/focus cues. Each project's editable light and dark palettes SHALL contain the same sixteen branch slots plus male, female, unknown, neutral and Reference & descendants colors (twenty-one independently editable category bases per theme). All slots remain stored and editable independent of the selected count. Invalid or absent values use the theme defaults. Theme switching resolves the appropriate palette without changing layout or records. Gender mode distinguishes male, female and unknown in both themes. In Branch mode, all partner and descendant routes of a visual family share one connector slot. Use Reference & descendants for the household occurrence containing the reference as a child. Ordinary households retain canonical child evidence even when depth or focus hides those children. Split occurrences use their own child context. Otherwise inherit the uniquely evidenced biological father's occurrence slot. Without a unique colored paternal slot, use the sole non-neutral participating slot if present. Unresolved conflicts and invalid provenance use neutral.

    Presets 2/4/8/16 divide the reference ancestry through generations 1/2/3/4 in father-first order, with vacant slots for missing ancestry. The reference and its evidenced biological direct descendants share the independent Reference & descendants category, unaffected by preset or collateral toggle. Unrelated spouses and unresolved branches stay neutral unless otherwise attributable. Optional collateral coloring follows uniquely attributable child paths without traversing the reference or direct ancestors. Appearance attribution uses actual visual context. Changing focus, orientation or depth does not renumber slots or write canonical color attributes. The Palette section lists reference-relative origins and relationship paths, distinguishes preset inclusion from missing origins, and replaces the standalone canvas legend. Individual color, theme palette and both-theme resets affect only the draft until Apply.

#### Scenario: Edit and reset colors
- **WHEN** the user changes or resets colors in the staged settings draft
- **THEN** only Apply commits them to project display preferences, and color-only application repaints without a geometry solve or viewport/selection reset.

### Requirement: Theme-specific category tones

Tree SHALL derive the approved readable category tones from the effective theme's editable base colors.

#### Scenario: Derive category colors

- **WHEN** a category base color, theme or semantic detail changes
- **THEN** the following rules apply:

    Each independently editable category base color per theme SHALL derive readable overview, intermediate and detailed card tones with preserved hue where chromatic, plus outline and connector tones. Light mode uses bright pastels and dark mode luminous colored detailed surfaces with contrasting dark foregrounds, retaining the dark canvas and selected-card treatment. Neutral defaults to near-white in light mode and silver in dark mode. Label ink derives from the actual overview fill. Initials-only photo placeholders have a distinct hue-related surface with readable initials; selected placeholders use a dedicated heritage-green surface and readable ink. Loaded portraits retain their presentation. Fill, outline and connector channels remain independent. Theme or semantic zoom changes do not change slot assignment, stored base colors, geometry or selection. New defaults apply to missing/invalid values and explicit resets without overwriting valid stored colors.

    In Branch mode preserve ancestry slots and occurrence provenance. Explicit father/mother creation preserves the selected role independently of unknown gender, without guessing unspecified roles or creating conflicting biological role evidence. Relationship creation and validation remain separate from visual attribution.

#### Scenario: Change theme or semantic detail

- **WHEN** a card is recolored for the effective theme or tier
- **THEN** category provenance, valid stored bases, selection and geometry are preserved, with readable ink and independent display channels

### Requirement: Actual scale and viewport continuity

Tree SHALL display actual scale and maintain the approved zoom and viewport behavior.

#### Scenario: Navigate the Tree viewport

- **WHEN** a user zooms, fits or changes compatible Tree geometry
- **THEN** the following rules apply:

    The displayed percentage SHALL use actual scale. At 100%, the ordinary card footprint is 300 × 124 CSS pixels. Supported positive scales extend from the normal overview minimum through 180%; Fit may go lower to include all scene bounds, including controls and connectors. Zoom preserves the interaction anchor where applicable. Explicit focus centers the appropriate occurrence. The viewport supports pointer pan, wheel, pinch, keyboard and resize. Fit, camera movement and scale changes reuse the mounted scene without a solver request or canonical edit.

#### Scenario: Zoom and Fit

- **WHEN** a user pans, zooms or fits the current tree
- **THEN** actual scale and anchor behavior are preserved without a new layout solve or canonical edit

### Requirement: Progressive detail

Tree SHALL select semantic detail from screen-space size without changing layout or canonical identity.

#### Scenario: Change semantic detail

- **WHEN** the viewport scale crosses a presentation threshold
- **THEN** the following rules apply:

    Detail SHALL be chosen from the screen-space size of the fixed card footprint. At marker and label detail, canonical selection and the inspector remain usable. Semantic detail changes do not change layout geometry.

    | Stage | Minimum CSS px | Visible detail |
    | --- | --- | --- |
    | Full | 278 × 112 | Portrait, full name, detailed dates, actions |
    | Short | 228 × 92 | Portrait, shorter name, compact dates, actions |
    | Compact | 174 × 70 | Shorter name, compact dates, actions |
    | Actions | 110 × 46 | Name and actions |
    | Label | 48 × 19 | Short name without card actions |
    | Marker | Below Label | Color marker with accessible identity |

    Edit and Add relative remain icon-only and right aligned where shown. Standalone Focus controls are anchored above the right side of eligible cards and hidden at overview scales. A focused action that disappears during zoom transfers keyboard focus to the card.

#### Scenario: Zoom below a control threshold

- **WHEN** a focused card action disappears as the card enters a lower detail stage
- **THEN** focus transfers to the card and canonical selection remains available without changing geometry
