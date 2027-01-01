# Geneograph board theme defaults

## Purpose

Define theme inheritance, explicit paints and board-file appearance provenance.

## Requirements

### Requirement: Inherited board appearance follows the theme
New and existing boards SHALL resolve inherited canvas, card, object, and
connection colors from the effective theme without changing their contents,
selection, or viewport.

#### Scenario: Open board changes theme
- **WHEN** the effective appearance changes
- **THEN** inherited board colors update in place

### Requirement: Explicit colors override inheritance
A user-selected color SHALL remain fixed across theme changes until
Reset to default clears the explicit override.

#### Scenario: Reset a paint
- **WHEN** a user resets an explicitly chosen color
- **THEN** it follows the current and subsequent theme defaults

#### Scenario: Reset the canvas background
- **WHEN** a user chooses Reset beside the canvas background color, or Reset to default in its color picker
- **THEN** only the background override is cleared, in one Undo step, and the background takes the current theme's canvas surface and follows later theme changes
- **AND** a background color chosen explicitly, black included, stays fixed across theme changes, even when it matches a theme default

### Requirement: Canvas patterns contrast with the background
The dots and grid patterns SHALL be drawn in an ink derived from the luminance of the canvas's effective background, independently of the app theme: dark ink on light backgrounds and light ink on dark ones.

#### Scenario: Change the background
- **WHEN** the background color changes, is reset, or follows a theme switch
- **THEN** the canvas pattern and all three pattern swatches update at once to the new background and ink, without reopening the inspector
- **AND** PNG, SVG and PDF exports with the background pattern use the same ink, while spacing, snapping and the no-pattern choice are unchanged

### Requirement: Editable board files preserve color provenance
Seeded boards SHALL distinguish authored from inherited colors.
Editable board export/import SHALL preserve explicit colors and
inheritance metadata.

#### Scenario: Reopen a board file
- **WHEN** a board is exported, imported, then the theme changes
- **THEN** only inherited paints follow the new theme

### Requirement: Shared graph palette

Geneograph SHALL use the approved shared palette and inherited contrast rules while preserving authored paints.

#### Scenario: Resolve board palette and card actions

- **WHEN** a board or card is presented in the effective theme
- **THEN** the following rules apply:

    Inherited Geneograph person gender/neutral appearance SHALL use the shared exact Family Tree category base fills and contrast-aware ink recipes for the effective theme, with readable foregrounds. Initials-only tiles and duplicate-card counts SHALL use the Family Tree's rule (a pale tint, a thin darker line and black initials) on the background that is actually visible, so custom, translucent and disabled fills follow it too, on the canvas and in previews and exports. Inherited shape colors use the shared exact Reference & descendants base (#FFF8E1 in light, #E8E0CE in dark) and contrast-aware ink. The associated manual swatch is labelled Reference & descendants in both themes; neutral inherited defaults are gray (#EDEDEC in light, #CAC9C5 in dark) and unknown gender has a beige of its own (#D4C8B9 in light, #A79E92 in dark). Inherited gender, neutral and unknown colors use black ink in both themes. Card secondary text uses the resolved text paint; independent action icons use one readable ink against the actual background. Manual color suggestions expose sixteen shared theme colors (using the final paired slot order defined in the [Family Tree palette](../family-tree/spec.md#requirement-project-display-channels), with one localized name per slot in both themes), neutral and semantic colors without automatic branch assignment or dependence on mutable project Tree palettes. Explicit paints, alpha, disabled paint, loaded portraits, selection and board editing remain independent. Inherited text adapts to insufficient contrast where possible without rewriting authored text paints. Existing preview and export paths use resolved board appearance.

    Edit and add-relative actions use transparent resting surfaces, subtle theme-specific hover highlights and icon colors contrasting with the effective card fill, independently of authored text, across standard, compact, chart and portrait layouts. Preserve hit targets, positions, focus, selection and visibility behavior.

#### Scenario: Change inherited card appearance

- **WHEN** the effective theme changes on a board containing inherited and explicit paints
- **THEN** inherited tones follow the shared recipe without mutating explicit paints, layout or stored Tree palette

### Requirement: Explicit color-picker confirmation

Application-owned color pickers SHALL stage valid paint changes and commit them only on Apply.

#### Scenario: Confirm or discard a paint draft

- **WHEN** a user edits a single, bulk, tool, default or Tree palette color in a picker
- **THEN** the following rules apply:

    Application-owned paint pickers SHALL edit detached drafts, including Geneograph single, bulk, tool and default paints and Family Tree palette settings. Only Apply commits a valid current draft; Cancel, close, Escape, outside dismissal and target replacement discard it. Removal and reset inside a picker are staged choices. Unchanged drafts do not alter inheritance or history, and a bulk edit changes only intentionally edited fields. Board Apply creates at most one Undo operation; a Tree palette Apply changes only its parent settings draft. Inline paint controls outside popovers retain their existing behavior.


#### Scenario: Preview a Geneograph paint before confirmation

- **WHEN** a user stages a valid color, opacity, removal or reset in a Geneograph board paint picker
- **THEN** the native and accelerated live presentation SHALL reflect the draft without changing canonical records, serialized exports, history or inheritance
- **AND** Apply SHALL retain the result as one committed edit, while Cancel, Escape, outside dismissal or an obsolete target restores the committed presentation
- **AND** the popover uses a subtle border, places removal or reset before the palette, shows Neutral shades and Brand and status alongside each other at ordinary widths, and retains accessible controls on narrow screens
