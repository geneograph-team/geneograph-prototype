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

    Family Tree SHALL use one local ELK 0.12.1 placement provider and one incremental D3-assisted renderer in Vertical and Horizontal. Vertical is the default. Fan and Timeline are shown as inactive views, with a hint that they are not available in this demo. Geometry errors offer a localized Retry. When valid ELK geometry cannot be represented by the inline router, the view may display native routes with a diagnostic. The app sends only anonymous layout data to the local solver service.

    Every card appearance SHALL resolve to one canonical person. Duplicates are visual occurrences with stable context IDs and one primary occurrence. Detect reconnections through relationship paths, including collateral marriage bridges and incompatible generation contexts. Ordinary partnerships, repeated family records, and legitimate drawable cycles do not by themselves require copies. Preserve all recorded family memberships and roles, including when visual instances partition a family’s children. A repeated person’s visible upstream ancestry has one owner. Offer transfer only to a compatible occurrence when it preserves reachability and generations. An occurrence whose ancestry is shown elsewhere does not acquire an unknown-parent placeholder on that basis.

    Selecting a visible card updates the canonical selection. Explicit Focus and choosing from Recently selected people update the focus and center it, with the current compatible focus requiring no repeat solve. Ordinary search and card selection use the existing selection navigation. Add relative anchors to the clicked appearance and its canonical person. Opening, toggling or canceling its dialogs preserves the focus and viewport. A successful relationship change refreshes topology.

#### Scenario: Select or focus a repeated person

- **WHEN** a user selects or explicitly focuses a visual occurrence of a repeated canonical person
- **THEN** selection resolves to the same person, while focus centers the compatible occurrence and compatible geometry is reused and incompatible layout inputs require new geometry

#### Scenario: Add a relative

- **WHEN** a user adds a relative from Family Tree
- **THEN** the focus person stays the same, the new person is selected with their details open, and their card is centered at the current zoom
- **AND** when the new person is not visible from that focus, the focus moves to the person they were added to, or to the new person when that does not show them either

#### Scenario: Add an unconnected or first person

- **WHEN** a user adds a person without a connection, or the first person of a project
- **THEN** the new person becomes the focus and is selected

### Requirement: Visibility and settings

Family Tree SHALL apply the approved generation limits and extended-family visibility settings.

#### Scenario: Resolve visible relatives

- **WHEN** the user changes visibility settings or the focused person's genealogy
- **THEN** the following rules apply:

    The default ancestor, descendant and extended-family settings SHALL be 5, 3 and enabled. The supported ancestor range is 0–8 and descendant range is 0–5. Descendant depth is counted independently below the focus and eligible siblings, with siblings admitted at ancestor depth one or higher. At depth two or higher, Aunts, uncles and cousins adds eligible aunts and uncles and applies the same descendant budget below each. This toggle does not add siblings of grandparents or older ancestors. Visibility is independent of branch colors. Draw only admitted family memberships. Committed orientation, depths, extended-family visibility, parental-family preferences, coloring and custom palettes SHALL remain in project-scoped application memory during the session, including module navigation. Reloading SHALL initialize normalized defaults without reading or writing persisted Tree settings. Obsolete Tree-specific browser-storage entries SHALL be removed without affecting other application preferences; unavailable storage SHALL NOT prevent Tree settings from working. Saved camera bookmarks apply only to matching geometry.

#### Scenario: Change visible generations

- **WHEN** the user changes ancestor or descendant depth or extended-family visibility
- **THEN** only admitted memberships are displayed, with depth counted according to the focus, sibling and collateral rules

### Requirement: Staged Tree settings sidebar

Tree Settings SHALL stage People and Colors choices until Apply or Cancel and show them in a preview.

#### Scenario: Edit a staged Tree configuration

- **WHEN** a user opens Tree Settings and edits or switches sections
- **THEN** the following rules apply:

    Tree Settings SHALL offer People and Colors sections in the existing settings-sidebar pattern, with persistent Apply and Cancel actions. Each setting SHALL have one place. Switching sections SHALL preserve unsaved edits; dismissal SHALL discard them.

    People SHALL hold the default person, the generations of ancestors and descendants, Aunts, uncles and cousins, and Adoptive parents first. The default person SHALL be the actual project default person, validated against the current project on Apply, and SHALL NOT implicitly change current focus or the person the branches start from.

    Colors SHALL offer what the cards are colored by as pictures (Gender, Family branch, One color), then card outlines and family lines, and below them only the colors that these choices use. Basic colors SHALL list Male, Female and Unknown gender when gender is used, The person and descendants when branches are used, and Neutral when branches or one color are used. The branch settings SHALL show only when something is colored by branch: the person the branches start from and the number of branches on one line, Color aunts, uncles and cousins too, and the branch colors. The branch colors SHALL list the branches in use, with an action that also shows the others, marked as not used. Every branch SHALL have its number and be named by the ancestor it starts from in one way: Father, Mother, then Paternal or Maternal grandmother, great-grandmother and great-great-grandmother, also when several branches share a name, with the person's name or that nobody is added yet below.

    Each color SHALL have a Light and a Dark swatch side by side, simultaneously editable without a theme selector, and an arrow that restores both, shown only when one of them differs from its default. Restore the defaults of this page SHALL reset only the open section, in the draft: the default person stays, and branches start from the default person again. There SHALL be no standalone canvas legend.

    A preview labeled Preview SHALL follow every choice before Apply, in Vertical and Horizontal. Apply SHALL open the tree in the view chosen in the preview. It SHALL draw the same small family whatever number of generations is chosen: two generations of ancestors, and more only as far as every branch color in use has a place. With branch colors, the number of each branch SHALL stand where the branch starts. Its colors SHALL follow the rules of the tree, in the current theme.

#### Scenario: Switch settings sections

- **WHEN** the user stages a default-person or color change and switches sections
- **THEN** the draft remains intact, Cancel discards it and Apply validates and commits the staged preferences without implicitly changing focus or branch reference

### Requirement: Tree settings presentation and person selection

Tree Settings SHALL maintain stable, accessible section presentation and staged person selection.

#### Scenario: Present settings and person pickers

- **WHEN** a user switches sections or searches for a staged person selection
- **THEN** the following rules apply:

    The modal dimensions SHALL remain stable when switching desktop sections; only the settings scroll, while the header, navigation, preview and footer stay. Below 901 px the preview SHALL stand above the settings. Settings that are on or off SHALL be switches, generations SHALL be steppers whose number can also be typed, and short choices SHALL be segmented radio groups, all usable with the keyboard. The settings SHALL explain that more branches leave more close relatives neutral. Controls SHALL not clip horizontally on narrow screens.

    The default-person and branch-reference selectors SHALL show the chosen person as a card in place of the search; removing them with its cross SHALL bring back an empty, focused search field without a dropdown toggle. Matching people SHALL be offered only for a nonblank query. Clearing the query SHALL close the results; choosing a result SHALL stage the selection and show and focus the card. Selection and removal SHALL work with the keyboard.

#### Scenario: Search in a staged person selector

- **WHEN** a user types, selects a result, clears the query or removes the person in a default-person or branch-reference selector
- **THEN** matching results appear only for a nonblank query, selection remains staged, clearing closes the results, and only one of the card and the search field is shown

### Requirement: Placement and routing

ELK SHALL own initial placement and generation geometry; subsequent routing SHALL preserve the accepted family structure.

#### Scenario: Place and route occurrences

- **WHEN** the layout contains recorded relationships, missing parents or multiple partnerships
- **THEN** the following rules apply:

    ELK SHALL own initial placement, compound geometry and generation alignment. Real cards align to their assigned generation axis. Birth chronology is a visual input preference after occurrence resolution, with undated/yearless cases last and recorded-order ties. It yields to ancestral placement and ambiguous household constraints. Changing chronology alone SHALL preserve occurrence identities, ancestry ownership and semantic family endpoints. The layout cache key uses both recorded topology and effective visual order.

    Principal partnerships are selected relative to focus, prioritizing direct ancestry, proximity and visible children with stable input ties. The native order prefers male left in Vertical and above in Horizontal in applicable principal pairs, and father left/above for missing-parent slots. Secondary partners retain placement flexibility. Unmet ordering preferences generate nonfatal diagnostics. Ordinary partner gaps use a nominal minimum of 40 layout units in Vertical and 56 in Horizontal. The horizontal minimum provides 16 units of clearance above the lower partner's 32-unit Focus control and its existing 8-unit card gap. ELK spacing, family centering, collateral compaction and secondary-partner clamping SHALL respect the orientation-specific minimum. Secondary partners retain their existing spacing floor and midpoint-based clearance. Use at most two ELK solves per uncached request.

    Missing-parent placeholders retain shared dimensions. Vertical paired missing slots span the 400-unit ordinary card width (180 units each) including the 40-unit gap in the unconstrained fixture. Horizontal slots are full-size. Invisible missing-ancestral reservations are bounded by visible depth, move with their owner, and create no canonical records, visible occurrences or routes. Vertical placeholder compounds use zero extra side padding, slot-width reservations and retained depth padding. Horizontal keeps its existing compound rules. Native chains may bend. Horizontal SHALL display ancestors on the right and descendants on the left by reflecting X coordinates at the presentation adapter boundary, while retaining ELK RIGHT internally. The Horizontal toolbar icon SHALL depict ancestors on the right without mirroring the native pedigree artwork. Use stage width minus native X minus box width for cards and missing-parent placeholders, and stage width minus native X for connector points before path serialization. Preserve the cached native geometry, cross-axis ordering, semantic endpoints, dash origin, upright card content, and vertical presentation. Standalone focus controls remain anchored at the displayed upper-right of their cards; alternate parental-family controls sit on the right incoming side. Reflection SHALL occur within the existing adapter loops, without an extra solve, routing/indexing pass, alternate cache or per-viewport transformation.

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

#### Scenario: Worker-restricted fallback preserves execution and isolates owners
- **WHEN** Workers are unavailable on a supported HTTP(S) origin (`SecurityError`, load failure, or startup timeout)
- **THEN** the service falls back once per session to one reusable local iframe, runs queued solves serially across distinct owners, supersedes or cancels per owner without discarding other owners' queued work, and discards late/unknown/malformed replies

### Requirement: Identity, dates and controls

Tree cards SHALL expose accessible canonical identity, supported dates and applicable controls at their current detail.

#### Scenario: Render a person card

- **WHEN** a visible occurrence is presented at a supported detail level
- **THEN** the following rules apply:

    Cards SHALL expose accessible canonical identity and actions for all occurrences. The fixed 400 × 160 footprint uses 14 layout-unit padding and a 12-unit content gap. Full and Short use a centered 96 × 96 square avatar with crop and initials fallback; Compact and Identity keep the square avatar, and Thumbnail uses a 110 × 110 layout-unit square avatar; Full uses an 18 px name, a separate 16 px maiden-name line where a maiden name differing from the surname is recorded and the person is not male and 16 px detailed dates. Use name weight 600, maiden weight 500, date weight 450 and initials weight 700, with 1.3 text line heights and a 6 px date gap. At Full and Short, align the text block and avatar in the same intrinsic-height row above a dedicated bottom hover-action band. Use the full available identity column for dates, with wrapping only when necessary. Full allows up to two name lines and Short up to three at 18 layout units. Compact allows up to two name lines at 25 units with 23-unit dates; Identity allows up to two name lines at 34 units on both sides of the 30% action threshold. Wrap only when needed. Keep the Compact and Identity avatars and identity blocks vertically centered, with a two-unit upward bias for dated Compact text to clear the action focus outline. Both Compact name lines above dates retain their badge-only width on hover, keyboard focus and touch. Reserve horizontal clearance for the Compact date line, a centered Compact name without dates, and the Identity name while actions are visible. Use the larger of badge and action reservations, never their sum. At rest on desktop use all identity width except visible badge clearance. Identity permits two name lines at rest and below the 30% action threshold, and one line while actions are visible (hover, keyboard focus or touch). Across name-bearing stages, wrap at whole-word boundaries and omit complete trailing words silently when the line budget is exhausted. Identity uses the complete given and recorded surname (maiden surname as fallback when no current surname is recorded), without adding a separate middle or maiden name when a given name is available. If a surname word would be omitted, first retain any complete words that fit on the permitted lines; then allow the first omitted surname word to occupy remaining space on the last line only when at least its first grapheme and an ellipsis fit. Never skip an omitted given-name word to fit a surname. Use ellipsis only when part of an individual word is clipped; date truncation remains unchanged. Surname fitting runs on mounted Identity lane layout changes, not camera transforms. Preserve full accessible identity and titles without reinterpreting authored name fields. Flexible vertical spacing SHALL prevent clipped line boxes; hover SHALL NOT move the avatar or card. For category-filled cards, secondary ink mixes toward the card fill only when at least 4.5:1 contrast is retained, preferring 80% of the contrasting primary ink. Full name, maiden name and supported dates remain accessible; wrap and truncate only to fit the fixed footprint. Detailed dates SHALL use structured facts, retain known precision and qualifiers, and use localized compact years at lower detail without inventing dates or status. Display an unknown side when only a death date is recorded, and when only birth is recorded for a person whose living status is unknown or deceased. Use a spaced en dash before or after an unknown date in full and compact lifespan labels. No dates with confirmed living status leaves the date area empty. When neither date is recorded, Unknown and Deceased remain distinct.

    Card selection, hover and keyboard focus SHALL remain distinguishable from category coloring. Edit and Add relative identify the clicked record. At action-bearing detail levels, reveal icon-only actions on hover or keyboard focus; keep actions visible on touch-capable devices. Preserve their reserved space, readable ink and hit targets. Standalone Focus controls and ancestry badges keep separate actions. Parental-family counters SHALL be 40 × 28 layout units with centered 15-unit text and 8-unit corners, and share the standalone Focus hover and keyboard-focus styles. In Vertical their centers SHALL align with the Focus control center line (10-unit gap above the card); in Horizontal they SHALL remain centered on the incoming connector axis with the existing 4-unit side gap. Preserve visibility, picker action, native routes and existing solver/cache geometry. The Tree inspector hero SHALL distinguish selection from canonical focus: show a button with the focus icon and localized Focused label for the current focus person, otherwise an icon-only button with localized accessible name and tooltip. The Focused button SHALL invoke centerTreeOnPerson for the existing primary occurrence at the current zoom without changing canonical focus, selection or requesting layout. The unfocused button SHALL invoke the existing setTreeFocusPerson action. Both buttons SHALL keep the inspector open and provide hover, pressed and keyboard-focus styling in both themes and a 44-unit coarse-pointer target. No independent focus state or zoom-dependent restriction applies to the hero action. The primary focus occurrence SHALL display a passive borderless 28 × 28 icon-only badge at 100% scale with a centered 22 px icon, 4 px corner radius, localized Focus person tooltip and 8 px top/right inset. The background and shared focus artwork SHALL be painted in one 28 × 28 SVG viewport with equal three-unit padding on every side, rather than independently positioned CSS and SVG surfaces. The occurrence count SHALL display the × prefix on a single filled 30 px-high circle (widened for multiple digits), on its right when both are shown. Both badges' fill and ink SHALL use the identical resolved avatar placeholder colors regardless of portrait availability, including selected and theme states. Do not use a decorative outline or inset number chip; retain keyboard focus indication on interactive ancestry badges. Preserve ancestry button behavior, accessible count and noninteractive badge semantics. Hide the passive focus badge at actual scale below 30%, with no reserved focus-badge space or empty group affecting identity alignment. Preserve the focused-person styling, canonical focus state and occurrence badges; scale remaining badges at lower detail. At Thumbnail, occurrence badges SHALL reserve horizontal clearance without changing the centered name/avatar alignment; truncate the single-line given name with an ellipsis if needed. Use a trailing inline occurrence group at Label and the existing focus outline at Marker. Standalone Focus controls retain their existing visibility threshold. See the Progressive detail requirement below.

#### Scenario: Move through the tree with the keyboard

- **WHEN** Tab reaches the tree from outside
- **THEN** focus lands on one card: the card last left, else the selected person, else the focus person, centered when it is not fully visible
- **AND** Arrow keys move focus to the nearest card or missing-parent slot in that direction
- **AND** Tab from a focused card reaches only its own buttons and Focus control, then leaves the tree, and Escape returns from them to the card

#### Scenario: Show a partially known lifespan

- **WHEN** only one qualified date or a living-status value is recorded
- **THEN** cards show the supported precision and unknown side where required, without inventing evidence; clicked actions resolve the canonical person

### Requirement: Portrait derivatives

Portrait derivative leases SHALL be limited to visible eligible avatars and released when demand ends.

#### Scenario: Acquire and release portrait leases

- **WHEN** a portrait enters, leaves or changes its visible demand tier
- **THEN** the following rules apply:

    Only visible portrait-bearing Full, Short, Compact, Identity and Thumbnail avatars with usable sources SHALL acquire square thumbnail leases. Label and Marker release those leases. Avatar intersection and device-pixel scale determine demand and tier. Project/module disposal, offscreen culling and revision changes release or replace leases. Tagged regions and person crop settings retain their source semantics; viewer and crop tools use the original. Offline project and generated images use the same lease workflow. Bundled portraits are supported over local and hosted HTTP(S).

#### Scenario: An avatar leaves the viewport

- **WHEN** a visible portrait is culled or its project or source is replaced
- **THEN** the obsolete lease is released or replaced and the original remains available to viewing and crop tools

### Requirement: Project display channels

Project Tree display settings SHALL keep the approved independent coloring channels and palette choices.

#### Scenario: Configure project colors

- **WHEN** a user edits or resets Tree coloring or palette settings
- **THEN** the following rules apply:

    Fill and outline independently support Gender, Branch and Neutral. Connectors support Branch and Neutral; normal and partner connectors use the chosen neutral color for unresolved or neutral paths. Preserve existing branch classification and selection/focus cues. Each project's editable light and dark palettes SHALL contain the same sixteen branch slots plus male, female, unknown, neutral and The person and descendants colors (twenty-one independently editable category bases per theme). All slots remain stored and editable independent of the selected count. Invalid or absent values use the theme defaults. The following exact defaults SHALL apply. Branches 1–8 have eight hues, which run in tree order (1, 5, 3, 6, 2, 7, 4, 8) from blue on the father's side to lilac on the mother's side; branch N + 8 is a lighter shade of branch N. Neutral and Unknown gender are different colors. Valid stored project colors remain attached to their original slots; missing/invalid entries and explicit resets use the current defaults.

    | Category / branch | Dark default | Light default |
    | --- | --- | --- |
    | 1 | #7fb2ee | #b3d8fe |
    | 2 | #eba55c | #fbcea5 |
    | 3 | #a9cf6b | #c6e7b7 |
    | 4 | #de9acb | #f1c1de |
    | 5 | #6ccbbc | #aae5df |
    | 6 | #e6cf62 | #f0e3a6 |
    | 7 | #e59aa4 | #fbc1bf |
    | 8 | #c4a6ea | #d5c7f3 |
    | 9 | #bcd7f7 | #dceeff |
    | 10 | #f6d2ab | #ffe8d3 |
    | 11 | #d0e6ae | #e4f5dc |
    | 12 | #f0c8e3 | #fde4f2 |
    | 13 | #b2e4db | #d7f3f0 |
    | 14 | #f1e5a9 | #f5efd1 |
    | 15 | #f3c8cd | #ffe4e3 |
    | 16 | #dccbf4 | #efe8fe |
    | The person and descendants | #e8e0ce | #fff8e1 |
    | Neutral | #cac9c5 | #ededec |
    | Male | #8bbceb | #c1ddf8 |
    | Female | #f0af9d | #ffdccb |
    | Unknown gender | #a79e92 | #d4c8b9 |

    The initials square of an unselected card SHALL follow one rule in both themes and for every category: its fill is the card color mixed 65% toward white, its initials are black, and a thin line in a darker hue-preserving OKLab shade of the card (the first with at least 1.5:1 contrast against the card, where the card is light enough for one) runs along its edge, so the square also shows on the palest cards. The initials keep at least 4.5:1 contrast. Selected-person overrides have no line and retain their own surface. Focus and occurrence badges inherit the same resolved fill, line and ink, even when a portrait is present. Exact card fills, outline/connector derivation and secondary ink remain unchanged.

    Theme switching resolves the appropriate palette without changing layout or records. Gender mode distinguishes male, female and unknown in both themes. In Branch mode, all partner and descendant routes of a visual family share one connector slot. Use The person and descendants for the household occurrence containing the reference as a child. Ordinary households retain canonical child evidence even when depth or focus hides those children. Split occurrences use their own child context. Otherwise inherit the slot of the unique father the children are colored through. Without a unique colored paternal slot, use the sole non-neutral participating slot if present. Unresolved conflicts and invalid provenance use neutral.

    Colors SHALL follow the parents the tree shows for each person, whatever their parentage: biological, adoptive, step, foster, guardian or unknown. A person with several recorded sets of parents passes the color only to the set shown at the main card, so a temporary, saved or adoptive choice moves the color with the line; out of view, the set the tree would choose counts. If that set has no father or no mother, a unique biological one recorded in another family counts. A parent without a recorded father or mother role stays neutral.

    Presets 2/4/8/16 divide the reference ancestry through generations 1/2/3/4 in father-first order, with vacant slots for missing ancestry. Preserve the existing 2/4/8 numbering. At 16 branches the paternal continuation retains its 1–8 slot and the corresponding maternal origin uses that slot plus 8; palette paths and origin names follow the same mapping. The reference, its directly recorded partners (including childless partnerships), and its direct descendants share the independent The person and descendants display category, unaffected by preset, collateral toggle or viewport. Direct partner coloring is a display override, not descendant membership or a traversal seed; it does not extend to partner-only relatives or spouses of descendants. Other unrelated spouses and unresolved branches stay neutral unless otherwise attributable. Optional collateral coloring follows uniquely attributable child paths without traversing the reference or direct ancestors. Appearance attribution uses actual visual context. Changing focus, orientation or depth does not renumber slots or write canonical color attributes. The [Colors section](#requirement-staged-tree-settings-sidebar) names the origins relative to the reference and replaces the standalone canvas legend.

#### Scenario: Color a line of parents who are not biological
- **WHEN** the tree shows a person under parents of any parentage, by default or after a parental family choice
- **THEN** those parents and the ancestors above them have the color of their branch, and a set of parents that is not shown passes no color.

#### Scenario: Edit and reset colors
- **WHEN** the user changes or resets colors in the staged settings draft
- **THEN** only Apply commits them to project display preferences, and color-only application repaints without a geometry solve or viewport/selection reset.

### Requirement: Theme-specific category tones

Tree SHALL display the effective theme's editable base colors exactly on unselected cards at every detail tier, with readable consistent ink.

#### Scenario: Derive category colors

- **WHEN** a category base color, theme or semantic detail changes
- **THEN** the following rules apply:

    Each independently editable category base color per theme SHALL be the exact unselected card fill at overview, intermediate and detailed tiers, including hover. Primary text and card action icons on that fill use contrast-appropriate black or white ink; Tree secondary text follows the Identity, dates and controls requirement. All default bases of both themes use black primary ink. Outline and connector tones remain hue-related, theme-aware and independent of fill, targeting 3.5:1 against the respective Tree canvas rather than guaranteeing contrast against every independently configured fill. Preserve the existing canvas and selected-card treatment. Geneograph uses the same shared exact-fill and readable-ink recipe for inherited person and shape appearances; authored board paints remain unchanged. Initials-only photo placeholders have a pale tint of the card with a thin darker line and black initials; selected placeholders use a dedicated heritage-green surface and readable ink. Loaded portraits retain their presentation. Fill, outline and connector channels remain independent. Theme or semantic zoom changes do not change slot assignment, stored base colors, geometry or selection. New defaults apply to missing/invalid values and explicit resets without overwriting valid stored colors.

    In Branch mode preserve ancestry slots and occurrence provenance. Explicit father/mother creation preserves the selected role independently of unknown gender, without guessing unspecified roles or creating conflicting biological role evidence. Relationship creation and validation remain separate from visual attribution.

#### Scenario: Change theme or semantic detail

- **WHEN** a card is recolored for the effective theme or tier
- **THEN** category provenance, valid stored bases, selection and geometry are preserved, with readable ink and independent display channels

### Requirement: Actual scale and viewport continuity

Tree SHALL display actual scale and maintain the approved zoom and viewport behavior.

#### Scenario: Navigate the Tree viewport

- **WHEN** a user zooms, fits or changes compatible Tree geometry
- **THEN** the following rules apply:

    The displayed percentage SHALL use actual scale. At 100%, the ordinary card footprint is 400 × 160 CSS pixels. Supported positive scales extend from the normal overview minimum through 180%; Fit may go lower to include all scene bounds, including controls and connectors. Zoom preserves the interaction anchor where applicable. Explicit focus centers the appropriate occurrence. Home (the toolbar button or the Home key) makes the project's default person the focus person and centers them at 100%. The toolbar Focus button, with the shared focus icon, acts as the inspector's Focus: it makes the selected person the focus person, or centers them when they already are. The toolbar Fit button shows the whole visible tree inside the canvas, above the zoom bar, at 100% or less. A tree opens on its focus person at 73% at every width. After a relative is created, the view shows the new person together with the person they were added to, zooming out only when both do not fit. The opening view shifts vertically where needed to keep Focus controls whole and cards clear of the zoom bar. The viewport supports pointer pan, wheel, pinch, keyboard and resize. Fit, camera movement and scale changes reuse the mounted scene without a solver request or canonical edit.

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
    | Compact | 174 × 70 | Portrait, shorter name, compact dates, actions |
    | Identity | 110 × 46 | Portrait, given name and surname where recorded, actions at actual scale ≥30% |
    | Thumbnail | 80 × 32 | Portrait, given name where available |
    | Label | 48 × 19 | Given-name label; initials below 16% scale |
    | Marker | Below Label | Color marker with accessible identity |

    Full and Short retain their font sizes and action access; apply the name-line limits and clearance rules in Identity, dates and controls above. Lower portrait stages SHALL use readable projected typography, initials as a missing-photo fallback, and truncate names only to fit the fixed footprint. Localized sample identity labels and initials SHALL use the displayed language; authored names remain unchanged. Preserve exact category coloring, repeated-occurrence indicators and canonical accessible identity. Edit and Add relative SHALL be available at actual scale ≥30%, remaining icon-only and bottom-right aligned, revealed on hover or keyboard focus with touch access. Full and Short retain 36/42-unit button targets and 22-unit icons; Compact and Identity use 56/80-unit targets and 32/44-unit icons respectively, providing at least 24 projected CSS px of target size at their action-bearing minimum scales. Below 30%, hide actions and reclaim the reserved action space. The card and inspector remain usable at every stage. Standalone Focus controls are anchored above the right side of eligible cards and shown with card actions at actual scale ≥30%; at 60% and below they keep their footprint and target but drop the label, showing an enlarged icon in their full-scale colors. Their tooltip names the person at every scale. A focused action that disappears during zoom transfers keyboard focus to the card. Only visible portrait-bearing cards SHALL request square derivatives; leaving Thumbnail for Label or Marker releases their leases, without changing layout or canonical identity.

#### Scenario: Zoom below a control threshold

- **WHEN** a focused card action disappears as actual scale drops below 30%
- **THEN** focus transfers to the card and canonical selection remains available without changing geometry
