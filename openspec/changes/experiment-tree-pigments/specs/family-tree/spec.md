## MODIFIED Requirements

### Requirement: Theme-specific category tones

Tree SHALL display the effective theme's editable base colors exactly on unselected cards at every detail tier, with readable consistent ink.

#### Scenario: Derive category colors

- **WHEN** a category base color, theme or semantic detail changes
- **THEN** the following rules apply:

    Each independently editable category base color per theme SHALL be the exact unselected card fill at overview, intermediate and detailed tiers, including hover. All text and card action icons on that fill use a single contrast-appropriate black or white ink; the candidate pigment defaults are chosen for white ink. Outline and connector tones remain theme-aware and independent of fill. Preserve the existing neutral defaults, canvas and selected-card treatment. Geneograph uses the same shared exact-fill and readable-ink recipe for inherited person and shape appearances; authored board paints remain unchanged. Initials-only photo placeholders have a distinct hue-related surface with readable initials; selected placeholders use a dedicated heritage-green surface and readable ink. Loaded portraits retain their presentation. Fill, outline and connector channels remain independent. Theme or semantic zoom changes do not change slot assignment, stored base colors, geometry or selection. New defaults apply to missing/invalid values and explicit resets without overwriting valid stored colors.

    In Branch mode preserve ancestry slots and occurrence provenance. Explicit father/mother creation preserves the selected role independently of unknown gender, without guessing unspecified roles or creating conflicting biological role evidence. Relationship creation and validation remain separate from visual attribution.

#### Scenario: Change theme or semantic detail

- **WHEN** a card is recolored for the effective theme or tier
- **THEN** category provenance, valid stored bases, selection and geometry are preserved, with readable ink and independent display channels
