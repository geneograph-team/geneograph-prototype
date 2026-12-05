## MODIFIED Requirements

### Requirement: Theme-specific category tones

Tree SHALL display the effective theme's editable base colors exactly on unselected cards at every detail tier, with readable consistent ink.

#### Scenario: Derive category colors

- **WHEN** a category base color, theme or semantic detail changes
- **THEN** the following rules apply:

    Each independently editable category base color per theme SHALL be the exact unselected card fill at overview, intermediate and detailed tiers, including hover. All text and card action icons on that fill use a single contrast-appropriate black or white ink; all sixteen approved dark branch defaults use white ink and the sixteen Watercolor Minerals light branch defaults use black ink. Outline and connector tones remain theme-aware and independent of fill. Preserve the existing canvas and selected-card treatment. Geneograph uses the same shared exact-fill and readable-ink recipe for inherited person and shape appearances; authored board paints remain unchanged. Initials-only photo placeholders have a distinct hue-related surface with readable initials; selected placeholders use a dedicated heritage-green surface and readable ink. Loaded portraits retain their presentation. Fill, outline and connector channels remain independent. Theme or semantic zoom changes do not change slot assignment, stored base colors, geometry or selection. New defaults apply to missing/invalid values and explicit resets without overwriting valid stored colors.

    In Branch mode preserve ancestry slots and occurrence provenance. Explicit father/mother creation preserves the selected role independently of unknown gender, without guessing unspecified roles or creating conflicting biological role evidence. Relationship creation and validation remain separate from visual attribution.

#### Scenario: Change theme or semantic detail

- **WHEN** a card is recolored for the effective theme or tier
- **THEN** category provenance, valid stored bases, selection and geometry are preserved, with readable ink and independent display channels

### Requirement: Project display channels

Project Tree display settings SHALL keep the approved independent coloring channels and palette choices.

#### Scenario: Configure project colors

- **WHEN** a user edits or resets Tree coloring or palette settings
- **THEN** the following rules apply:

    Fill and outline independently support Gender, Branch and Neutral. Connectors support Branch and Neutral; normal and partner connectors use the chosen neutral color for unresolved or neutral paths. Preserve existing branch classification and selection/focus cues. Each project's editable light and dark palettes SHALL contain the same sixteen branch slots plus male, female, unknown, neutral and Reference & descendants colors (twenty-one independently editable category bases per theme). All slots remain stored and editable independent of the selected count. Invalid or absent values use the theme defaults. Theme switching resolves the appropriate palette without changing layout or records. Gender mode distinguishes male, female and unknown in both themes. In Branch mode, all partner and descendant routes of a visual family share one connector slot. Use Reference & descendants for the household occurrence containing the reference as a child. Ordinary households retain canonical child evidence even when depth or focus hides those children. Split occurrences use their own child context. Otherwise inherit the uniquely evidenced biological father's occurrence slot. Without a unique colored paternal slot, use the sole non-neutral participating slot if present. Unresolved conflicts and invalid provenance use neutral.

    Presets 2/4/8/16 divide the reference ancestry through generations 1/2/3/4 in father-first order, with vacant slots for missing ancestry. Preserve the existing 2/4/8 numbering. At 16 branches, the paternal continuation retains its 1–8 slot and the corresponding maternal origin uses that slot plus 8. Palette paths and origin names follow the same slot mapping. Valid stored hex values remain unchanged. The dark branch defaults are the approved Mineral & Velvet pairs: 1/9 #334E76/#536D94; 2/10 #703545/#965367; 3/11 #205E4F/#49795F; 4/12 #78591E/#88713D; 5/13 #65427B/#84628B; 6/14 #A5442E/#A2644B; 7/15 #1D5968/#467B85; 8/16 #59464A/#80666C. Dark Reference & descendants defaults to #C9BEAA (black ink); dark Neutral and Unknown gender both default to #656D76 (white ink), retaining their independently editable roles. Light male/female defaults are #C1DDF8/#FFDCCB (Watercolor); dark male/female defaults are #8BBCEB/#F0AF9D. All four use black ink. The light branch defaults are Watercolor Minerals: 1/9 #98BDEB/#C0D8F5; 2/10 #E8A1B1/#F4C8D1; 3/11 #97D0AD/#C0E3C5; 4/12 #E5C47B/#F1DDAA; 5/13 #C6AEE2/#DFD0F0; 6/14 #EFB099/#F8D0BA; 7/15 #91CCD6/#B9E2E9; 8/16 #C6B4BF/#E0D4DC. Light Reference & descendants defaults to #F6E7CD; light Neutral and Unknown gender both default to #DFE3E8 (Silver & Champagne). All three use black ink; the roles remain independently editable. The reference, its directly recorded partners (including childless partnerships), and its evidenced biological direct descendants share the independent Reference & descendants display category, unaffected by preset, collateral toggle or viewport. Direct partner coloring is a display override, not biological descendant membership or a traversal seed; it does not extend to partner-only relatives or spouses of descendants. Other unrelated spouses and unresolved branches stay neutral unless otherwise attributable. Optional collateral coloring follows uniquely attributable child paths without traversing the reference or direct ancestors. Appearance attribution uses actual visual context. Changing focus, orientation or depth does not renumber slots or write canonical color attributes. The Palette section lists reference-relative origins and relationship paths, distinguishes preset inclusion from missing origins, and replaces the standalone canvas legend. Individual color, theme palette and both-theme resets affect only the draft until Apply.

#### Scenario: Edit and reset colors
- **WHEN** the user changes or resets colors in the staged settings draft
- **THEN** only Apply commits them to project display preferences, and color-only application repaints without a geometry solve or viewport/selection reset.

### Requirement: Staged Tree settings sidebar

Tree Settings SHALL stage Visibility, Coloring and Palette choices until Apply or Cancel.

#### Scenario: Edit a staged Tree configuration

- **WHEN** a user opens Tree Settings and edits or switches sections
- **THEN** the following rules apply:

    Tree Settings SHALL offer Visibility, Coloring and Palette sections in the existing settings-sidebar pattern, with persistent Apply and Cancel actions. The Visibility section SHALL use Show extended family for the existing collateral visibility rule. The Palette section SHALL show all sixteen slots, their reference-relative paths and origins, separate enabled/inactive indicators and missing origins, and a single list of category and branch rows with aligned Light and Dark swatch/reset columns, simultaneously editable without a theme selector. The Palette heading and explicit Reset light, Reset dark and Reset all actions SHALL scroll with the Palette content. The theme column headings SHALL remain visible while scrolling the palette, while the modal header, navigation and footer remain outside the scrolling panel. Individual resets affect only the targeted theme and category; theme resets affect only the targeted theme; Reset all affects both. There SHALL be no standalone canvas legend. Switching sections SHALL preserve unsaved edits; dismissal SHALL discard them.

    The Visibility section SHALL allow changing the actual project default person through the same person selector as Coloring. The selection SHALL be staged until Apply, validated against the current project, and SHALL NOT implicitly change current focus or branch reference. The branch reference field SHALL explain that colors follow that person's ancestors.

#### Scenario: Switch settings sections

- **WHEN** the user stages a visibility, default-person or palette change and switches sections
- **THEN** the draft remains intact, Cancel discards it and Apply validates and commits the staged preferences without implicitly changing focus or branch reference
