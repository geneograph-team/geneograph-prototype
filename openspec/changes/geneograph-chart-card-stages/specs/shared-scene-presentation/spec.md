## ADDED Requirements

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

- **AND** The optional Family Tree link indicator SHALL remain visible on Pixi-owned person cards, including selected cards, using the existing linked, board-only and needs-attention status colors. Disabling the field removes it; semantic reduction does not discard the enabled indicator.
