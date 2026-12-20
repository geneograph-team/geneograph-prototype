# person-profile Specification

## Purpose
Define how a person's profile opens from the People list and how the profile page lays out its cards, so every recorded fact and relative stays reachable without cut-off content or empty space.

## Requirements

### Requirement: Double-click a People row opens the profile

Double-clicking a non-interactive part of a People list row SHALL open that person's profile, whether the details panel is pinned, folded or hidden, as the row's Open profile action does, so Back returns to the list. A single click SHALL keep selecting the person for the details panel. A double-click on the row's checkbox cell, actions cell, menus, links or other controls, or with Shift, Ctrl, Cmd or Alt held, SHALL NOT open the profile, so selection gestures keep working. Keyboard and touch users keep the Open profile action in the row menu and, on phones, the row's own button.

#### Scenario: Double-click a person in People

- **WHEN** the user double-clicks a person's name or a column value in the People list
- **THEN** that person's profile SHALL open, with the details panel pinned or folded

#### Scenario: Double-click on a row control

- **WHEN** the user double-clicks a row's checkbox or actions button, or double-clicks the row with a modifier key held
- **THEN** the profile SHALL NOT open and the control or selection SHALL behave as before

### Requirement: Profile card sets the top row height

On a person's profile page, when the Profile and Family cards sit side by side, the Profile card SHALL set the height of the row. The Profile card SHALL be at least 450 px tall and SHALL grow to fit its open tab, so no fact or box is cut off. The Family card SHALL fill that height and SHALL scroll its own list of relatives when the list is longer, so it never stretches the row or leaves empty space under the Profile card. This inner scroll is intended.

#### Scenario: Long family list beside the Profile card

- **WHEN** a person's relatives take more height than the Profile card
- **THEN** the Family card SHALL match the Profile card's height and scroll its list
- **AND** no empty space SHALL appear under the Profile card

#### Scenario: Short family list

- **WHEN** a person's relatives fit within the Profile card's height
- **THEN** the Family card SHALL match the Profile card's height without a scroll bar

#### Scenario: Every fact filled in

- **WHEN** the open tab of the Profile card holds more facts than fit in 450 px, such as a deceased person with death and burial details
- **THEN** the Profile card SHALL grow to show every fact and the Additional information box
- **AND** the Family card SHALL grow to the same height
