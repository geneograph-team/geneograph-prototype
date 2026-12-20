# side-panels Specification

## Purpose
The navigation sidebar and module details panels fold to narrow rails with one shared behaviour, so the center view keeps room on laptop widths.

## Requirements

### Requirement: Side panels fold to rails

Above the tablet breakpoint, the navigation sidebar and the details panel of Family Tree, People, People review, Albums, Archive, Places and Geneograph SHALL each be either pinned (shown at full width in the layout) or folded to a 56 px rail. A folded side SHALL open over the content without moving it. At or below the tablet breakpoint, and while the guided tour is open, the existing layouts SHALL apply.

#### Scenario: Projects views

- **WHEN** the project library or the project overview is open above the tablet breakpoint
- **THEN** the full navigation sidebar SHALL always show, without a pin

#### Scenario: Opening a folded side

- **WHEN** the pointer rests on a folded rail, or keyboard focus enters it
- **THEN** the full side SHALL open over the content after a short delay
- **AND** it SHALL close when the pointer leaves, unless a control inside has keyboard focus, or a menu or dialog it opened is open
- **AND** Escape SHALL close it and return focus to the rail
- **AND** picking a destination in the navigation sidebar SHALL close it

#### Scenario: Geneograph inspector

- **WHEN** the Geneograph inspector is folded
- **THEN** its rail and its hover peek SHALL start below the board toolbar
- **AND** tool settings and messages SHALL keep clear of the rail instead of the full inspector width

#### Scenario: Right rail content

- **WHEN** the details panel is folded
- **THEN** the rail SHALL show an open control, the selected record's photo or initials, and one control per panel section with its item count
- **AND** activating a section control SHALL open the panel at that section, expanded
- **AND** every rail control SHALL have an accessible name and work by keyboard and touch without hover

#### Scenario: Quick actions on the rail

- **WHEN** the details panel is folded and its header offers edit or favourite actions for the selected record
- **THEN** the rail SHALL show those actions with the same icon, accessible name and pressed state
- **AND** activating one SHALL run the panel's own action without opening the panel, and the rail SHALL reflect the new state

### Requirement: Pinning and defaults

Each side SHALL offer a pin control with a pressed state: on the Navigation label row for the sidebar, and in the panel header for the details panel, replacing the former collapse button. A pin choice SHALL be saved per side in browser storage. Without a saved choice, the sidebar SHALL be pinned when the center view keeps at least 760 px with both sides open, and the details panel SHALL be pinned when the center view keeps at least 760 px with the sidebar folded.

#### Scenario: Unpinning the details panel

- **WHEN** the user unpins the details panel in any supported module
- **THEN** every supported module SHALL show the folded rail until the user pins it again, including after reload

#### Scenario: Full screen

- **WHEN** the user enters full screen on a Geneograph board or in Family Tree
- **THEN** the top bar SHALL be hidden, and the navigation sidebar and details panel SHALL show as folded rails whatever their saved pins
- **AND** entering full screen SHALL NOT change either saved pin
- **AND** pinning or unpinning a side in full screen SHALL apply at once and SHALL be saved as that side's pin, the last choice winning
- **AND** leaving full screen SHALL show each side by its saved pin, so a side left unchanged in full screen returns to its earlier pin
- **AND** the Geneograph canvas SHALL NOT offer a separate control that hides both side panels

### Requirement: Notes editor rail

When the Notes editor is closed with a note selected, its rail SHALL use the shared rail width, surface and buttons: an open button that reopens the editor and, for an ordinary note, a favourite toggle with the note's pressed state. The Notes editor SHALL NOT open on hover.

#### Scenario: Closed Notes editor

- **WHEN** a note is selected and the Notes editor is closed
- **THEN** the rail SHALL show the open button and, for an ordinary note, the favourite toggle with the note's pressed state
- **AND** the open button SHALL reopen the editor, and hovering the rail SHALL NOT open it

### Requirement: Double-click keeps each module's own action

A double-click SHALL NOT open a folded details panel; the rail, its open button and its section icons open it. Double-clicking a People list row SHALL open that person's profile (see person-profile), Albums cards and Archive files SHALL keep opening their viewer, and Family Tree and Places SHALL keep their own canvas and map gestures.

#### Scenario: Double-click a People row with the panel folded

- **WHEN** the details panel is folded and the user double-clicks a People list row
- **THEN** the person's profile SHALL open and the details panel SHALL NOT open over the list
- **AND** double-clicking an Albums card or Archive file SHALL still open its viewer
