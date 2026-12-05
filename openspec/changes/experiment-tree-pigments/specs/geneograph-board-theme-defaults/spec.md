## MODIFIED Requirements

### Requirement: Shared graph palette

Geneograph SHALL use the approved shared palette and inherited contrast rules while preserving authored paints.

#### Scenario: Resolve board palette and card actions

- **WHEN** a board or card is presented in the effective theme
- **THEN** the following rules apply:

    Inherited Geneograph person gender/neutral appearance SHALL use the shared exact Family Tree category base fills and contrast-aware ink recipes for the effective theme, with readable foregrounds and distinct initials-only tiles. Inherited shape colors use the shared exact Reference & descendants base (#F6E7CD in light, #C9BEAA in dark) and contrast-aware ink. The associated manual swatch is labelled Reference & descendants in both themes; neutral and unknown inherited defaults share the same gray base within each theme (#DFE3E8 in light, #656D76 in dark). Inherited gender colors follow Watercolor light and luminous dark defaults with black ink. Card secondary text uses the resolved text paint; independent action icons use one readable ink against the actual background. Manual color suggestions expose sixteen shared theme colors (including the approved dark Mineral & Velvet and light Watercolor Minerals pairs and matching names), neutral and semantic colors without automatic branch assignment or dependence on mutable project Tree palettes. Explicit paints, alpha, disabled paint, loaded portraits, selection and board editing remain independent. Inherited text adapts to insufficient contrast where possible without rewriting authored text paints. Existing preview and export paths use resolved board appearance.

    Edit and add-relative actions use transparent resting surfaces, subtle theme-specific hover highlights and icon colors contrasting with the effective card fill, independently of authored text, across standard, compact, chart and portrait layouts. Preserve hit targets, positions, focus, selection and visibility behavior.

#### Scenario: Change inherited card appearance

- **WHEN** the effective theme changes on a board containing inherited and explicit paints
- **THEN** inherited tones follow the shared recipe without mutating explicit paints, layout or stored Tree palette
