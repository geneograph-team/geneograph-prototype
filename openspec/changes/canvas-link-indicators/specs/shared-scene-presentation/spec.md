## ADDED Requirements

### Requirement: Link indicators on the canvas

One canvas setting, off by default, SHALL show or hide a link indicator on every object that can be linked: person cards, place cards and stickies. Each object SHALL be able to override the setting and to follow it again. An indicator only reports; it SHALL NOT change a record or the sync actions in the inspector and context menu.

#### Scenario: Turn the indicators on
- **WHEN** a user turns on Show link indicators in the canvas settings
- **THEN** every person card, place card and sticky without an override shows its state with the same mark in the same place: canvas only, linked and matching, linked but different, or link needs attention
- **AND** the accessible name of the object states it in words, and one Undo step restores the setting

#### Scenario: Override one or several objects
- **WHEN** a user chooses Show, Hide or the canvas setting as the link indicator of the selected objects
- **THEN** only those objects change, in one Undo step, and a later change of the canvas setting does not affect an override
- **AND** Reset to default makes an object follow the canvas again

#### Scenario: Either record changes
- **WHEN** the object or its linked person, place or note is edited or synced
- **THEN** the indicator shows the new state; a person card is compared by the facts of the Family Tree review

#### Scenario: Save and export
- **WHEN** a canvas is saved, reopened or exported
- **THEN** the setting and the overrides are kept in the canvas and its `.ggboard` file, and PNG, PDF and SVG exports leave the indicators out
- **AND** a file saved without the setting opens with the indicators off

## MODIFIED Requirements

### Requirement: Geneograph Chart shares Family Tree card detail

Geneograph Chart SHALL select semantic detail using the same projected width and height rules as Family Tree.

#### Scenario: Compare two cards at the same projected size

- **WHEN** a Geneograph Chart card and a Family Tree card have the same projected dimensions
- **THEN** they SHALL select the same detail stage and the same label-initial mode.

#### Scenario: Present a Chart identity block

- **WHEN** a Chart card is rendered, hovered, selected, resized, printed or exported
- **THEN** its full-detail identity uses the Family Tree's default 18/600 name, 16/500 maiden and 16/450 date typography, shared date composition and whole-word line fitting; the complete identity block and portrait share the card's vertical center at every stage; no action footer shifts or limits the content. Text uses the entire available width when controls are hidden or do not intersect it. Chart's default photo is 112 units rather than Tree's 96.
- **AND** Short/Compact use qualified compact dates, Identity preserves the surname where it fits, Thumbnail emphasizes the given name and initials, Label uses readable names or initials, and Marker has no text. Bounded quantized inverse-zoom compensation retains legibility without changing stored geometry.
- **AND** Chart edit/add-relative targets and icons use Full 36/22, Short 42/22, Compact 40/24 and Identity 40/24 units, hidden below projected 120 × 48. Pointer hover on an unselected card does not reveal actions or mount an overlay. Actions remain available on selected-card hover, keyboard focus and touch selection. All actions SHALL remain inside the card as overlays, at the right side for left-aligned or absent portraits and the left side for right-aligned visible portraits. No footer. When visible actions intersect an individual text row, reserve horizontal clearance only on that row and apply the shared whole-word fitting rules. Rows above the action area keep their full width and original alignment; fitting a surname or date SHALL NOT shorten or push an unaffected first-name row. The identity block and portrait remain vertically centered; hover may change wrapping, not card geometry or portrait position. Selected-object ports, resize and inspector actions remain available. Native overlays and full-detail exports use the current Chart presentation; compatible ready portraits are resized in place rather than destroyed on semantic transitions.

- **AND** The link indicator of [Link indicators on the canvas](#requirement-link-indicators-on-the-canvas) SHALL remain visible on Pixi-owned person cards, including selected cards. Hiding it removes it; semantic reduction does not discard it.
