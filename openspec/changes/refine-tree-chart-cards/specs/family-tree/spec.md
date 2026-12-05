# MODIFIED Requirements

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

### Requirement: Identity, dates and controls

Tree cards SHALL expose accessible canonical identity, supported dates and applicable controls at their current detail.

#### Scenario: Render a person card

- **WHEN** a visible occurrence is presented at a supported detail level
- **THEN** the following rules apply:

    Cards SHALL expose accessible canonical identity and actions for all occurrences. Full and Short use a centered 96 × 96 square avatar with crop and initials fallback; Compact and Identity keep the square avatar, and Thumbnail uses a 110 × 110 layout-unit square avatar; Full uses an 18 px name, a separate 16 px maiden-name line where applicable and 16 px detailed dates. Use name weight 600, maiden weight 500, date weight 450 and initials weight 700, with 1.3 text line heights and a 6 px date gap. At Full and Short, align the text block and avatar in the same intrinsic-height row above a dedicated bottom hover-action band. Use the full available identity column for dates, with wrapping only when necessary. At Compact and action-bearing Identity detail, keep the avatar and identity block vertically centered and reserve horizontal space for bottom-right actions only while visible on hover, keyboard focus or touch-capable devices; use the larger of the badge and visible action lane widths. At rest on desktop use all identity width except visible badge clearance. Use a single-line ellipsis for names and truncate dates as needed without changing the accessible identity. Flexible vertical spacing SHALL prevent clipped line boxes and keep the avatar and identity vertically centered; hover MAY change horizontal truncation but SHALL NOT move the avatar or card. For category-filled cards, secondary ink mixes toward the card fill only when at least 4.5:1 contrast is retained, preferring 80% of the contrasting primary ink. Full name, maiden name and supported dates remain accessible; wrap and truncate only to fit the fixed footprint. Detailed dates SHALL use structured facts, retain known precision and qualifiers, and use localized compact years at lower detail without inventing dates or status. Display an unknown side when only a death date is recorded, and when only birth is recorded for a person whose living status is unknown or deceased. Use a spaced en dash before or after an unknown date in full and compact lifespan labels. No dates with confirmed living status leaves the date area empty. When neither date is recorded, Unknown and Deceased remain distinct.

    Card selection, hover and keyboard focus SHALL remain distinguishable from category coloring. Edit and Add relative identify the clicked record. At action-bearing detail levels, reveal icon-only actions on hover or keyboard focus; keep actions visible on touch-capable devices. Preserve their reserved space, readable ink and hit targets. Standalone Focus controls and ancestry badges keep separate actions. Parental-family counters SHALL be 40 × 28 layout units with centered 15-unit text and 8-unit corners, and share the standalone Focus hover and keyboard-focus styles. In Vertical their centers SHALL align with the Focus control center line (10-unit gap above the card); in Horizontal they SHALL remain centered on the incoming connector axis with the existing 4-unit side gap. Preserve visibility, picker action, native routes and existing solver/cache geometry. The Tree inspector hero SHALL distinguish selection from canonical focus: show a button with the focus icon and localized Focused label for the current focus person, otherwise an icon-only button with localized accessible name and tooltip. The Focused button SHALL invoke centerTreeOnPerson for the existing primary occurrence at the current zoom without changing canonical focus, selection or requesting layout. The unfocused button SHALL invoke the existing setTreeFocusPerson action. Both buttons SHALL keep the inspector open and provide hover, pressed and keyboard-focus styling in both themes and a 44-unit coarse-pointer target. No independent focus state or zoom-dependent restriction applies to the hero action. The primary focus occurrence SHALL display a passive borderless 28 × 28 icon-only badge at 100% scale with a centered 22 px icon, 4 px corner radius, localized Focus person tooltip and 8 px top/right inset. The background and shared focus artwork SHALL be painted in one 28 × 28 SVG viewport with equal three-unit padding on every side, rather than independently positioned CSS and SVG surfaces. The occurrence count SHALL display the × prefix on a single filled 30 px-high circle (widened for multiple digits), on its right when both are shown. Both badges' fill and ink SHALL use the identical resolved avatar placeholder colors regardless of portrait availability, including selected and theme states. Do not use a decorative outline or inset number chip; retain keyboard focus indication on interactive ancestry badges. Preserve ancestry button behavior, accessible count and noninteractive badge semantics. Hide the passive focus badge at actual scale below 30%, with no reserved focus-badge space or empty group affecting identity alignment. Preserve the focused-person styling, canonical focus state and occurrence badges; scale remaining badges at lower detail. At Thumbnail, occurrence badges SHALL reserve horizontal clearance without changing the centered name/avatar alignment; truncate the single-line given name with an ellipsis if needed. Use a trailing inline occurrence group at Label and the existing focus outline at Marker. Standalone Focus controls retain their existing visibility threshold. See the Progressive detail requirement below.

#### Scenario: Show a partially known lifespan

- **WHEN** only one qualified date or a living-status value is recorded
- **THEN** cards show the supported precision and unknown side where required, without inventing evidence; clicked actions resolve the canonical person

### Requirement: Actual scale and viewport continuity

Tree SHALL display actual scale and maintain the approved zoom and viewport behavior.

#### Scenario: Navigate the Tree viewport

- **WHEN** a user zooms, fits or changes compatible Tree geometry
- **THEN** the following rules apply:

    The displayed percentage SHALL use actual scale. At 100%, the ordinary card footprint is 400 × 160 CSS pixels. Supported positive scales extend from the normal overview minimum through 180%; Fit may go lower to include all scene bounds, including controls and connectors. Zoom preserves the interaction anchor where applicable. Explicit focus centers the appropriate occurrence. The viewport supports pointer pan, wheel, pinch, keyboard and resize. Fit, camera movement and scale changes reuse the mounted scene without a solver request or canonical edit.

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
    | Identity | 110 × 46 | Portrait, given name and surname initial where recorded, actions at actual scale ≥30% |
    | Thumbnail | 80 × 32 | Portrait, given name where available |
    | Label | 48 × 19 | Given-name label; initials below 16% scale |
    | Marker | Below Label | Color marker with accessible identity |

    Full and Short retain their existing typography and action access. Lower portrait stages SHALL use readable projected typography, initials as a missing-photo fallback, and truncate names only to fit the fixed footprint. Localized sample identity labels and initials SHALL use the displayed language; authored names remain unchanged. Preserve exact category coloring, repeated-occurrence indicators and canonical accessible identity. Edit and Add relative SHALL be available at actual scale ≥30%, remaining icon-only and bottom-right aligned, revealed on hover or keyboard focus with touch access. Full and Short retain 36/42-unit button targets and 22-unit icons; Compact and Identity use 56/80-unit targets and 32/44-unit icons respectively, providing at least 24 projected CSS px of target size at their action-bearing minimum scales. Below 30%, hide actions and reclaim the reserved action space. The card and inspector remain usable at every stage. Standalone Focus controls are anchored above the right side of eligible cards and hidden at overview scales. A focused action that disappears during zoom transfers keyboard focus to the card. Only visible portrait-bearing cards SHALL request square derivatives; leaving Thumbnail for Label or Marker releases their leases, without changing layout or canonical identity.

#### Scenario: Zoom below a control threshold

- **WHEN** a focused card action disappears as actual scale drops below 30%
- **THEN** focus transfers to the card and canonical selection remains available without changing geometry

### Requirement: Project display channels

Project Tree display settings SHALL keep the approved independent coloring channels and palette choices.

#### Scenario: Configure project colors

- **WHEN** a user edits or resets Tree coloring or palette settings
- **THEN** the following rules apply:

    Fill and outline independently support Gender, Branch and Neutral. Connectors support Branch and Neutral; normal and partner connectors use the chosen neutral color for unresolved or neutral paths. Preserve existing branch classification and selection/focus cues. Each project's editable light and dark palettes SHALL contain the same sixteen branch slots plus male, female, unknown, neutral and Reference & descendants colors (twenty-one independently editable category bases per theme). All slots remain stored and editable independent of the selected count. Invalid or absent values use the theme defaults. The sixteen default branch slots SHALL use the following paired dark/light bases in branch order; valid stored project colors remain attached to their original slots, and resets use the reordered defaults.

    | Branch | Dark default | Light default |
    | --- | --- | --- |
    | 1 | #334e76 | #98bdeb |
    | 2 | #703545 | #e8a1b1 |
    | 3 | #205e4f | #97d0ad |
    | 4 | #78591e | #e5c47b |
    | 5 | #1d5968 | #91ccd6 |
    | 6 | #59464a | #c6b4bf |
    | 7 | #a5442e | #efb099 |
    | 8 | #65427b | #c6aee2 |
    | 9 | #536d94 | #c0d8f5 |
    | 10 | #965367 | #f4c8d1 |
    | 11 | #49795f | #c0e3c5 |
    | 12 | #88713d | #f1ddaa |
    | 13 | #467b85 | #b9e2e9 |
    | 14 | #80666c | #e0d4dc |
    | 15 | #a2644b | #f8d0ba |
    | 16 | #84628b | #dfd0f0 |

    Light-theme branch, gender and Reference & descendants avatar placeholders SHALL prefer a darker hue-preserving OKLab variant with 1.5 times base chroma, subject to the existing chroma cap and sRGB gamut mapping. Require at least 1.5:1 contrast against the card and 4.5:1 against the shared initials ink; use the original contrast-safe recipe if the preferred tone cannot meet both requirements. Neutral and unknown categories, dark-theme derivation and selected-person overrides SHALL retain their original behavior. Focus and occurrence badges inherit the same resolved placeholder fill and ink, even when a portrait is present. Exact card fills, outline/connector derivation and secondary ink remain unchanged.

    Theme switching resolves the appropriate palette without changing layout or records. Gender mode distinguishes male, female and unknown in both themes. In Branch mode, all partner and descendant routes of a visual family share one connector slot. Use Reference & descendants for the household occurrence containing the reference as a child. Ordinary households retain canonical child evidence even when depth or focus hides those children. Split occurrences use their own child context. Otherwise inherit the uniquely evidenced biological father's occurrence slot. Without a unique colored paternal slot, use the sole non-neutral participating slot if present. Unresolved conflicts and invalid provenance use neutral.

    Presets 2/4/8/16 divide the reference ancestry through generations 1/2/3/4 in father-first order, with vacant slots for missing ancestry. The reference and its evidenced biological direct descendants share the independent Reference & descendants category, unaffected by preset or collateral toggle. Unrelated spouses and unresolved branches stay neutral unless otherwise attributable. Optional collateral coloring follows uniquely attributable child paths without traversing the reference or direct ancestors. Appearance attribution uses actual visual context. Changing focus, orientation or depth does not renumber slots or write canonical color attributes. The Palette section lists reference-relative origins and relationship paths, distinguishes preset inclusion from missing origins, and replaces the standalone canvas legend. Individual color, theme palette and both-theme resets affect only the draft until Apply.

#### Scenario: Edit and reset colors
- **WHEN** the user changes or resets colors in the staged settings draft
- **THEN** only Apply commits them to project display preferences, and color-only application repaints without a geometry solve or viewport/selection reset.
