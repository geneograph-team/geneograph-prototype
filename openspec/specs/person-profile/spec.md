# person-profile Specification

## Purpose
Define how a person's profile page lays out its cards, so every recorded fact and relative stays reachable without cut-off content or empty space.

## Requirements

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
