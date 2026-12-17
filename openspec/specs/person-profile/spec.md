# person-profile Specification

## Purpose
TBD - created by archiving change profile-family-card-scroll. Update Purpose after archive.

## Requirements

### Requirement: Profile card sets the top row height

On a person's profile page, when the Profile and Family cards sit side by side, the Profile card SHALL set the height of the row. The Family card SHALL fill that height and SHALL scroll its own list of relatives when the list is longer, so it never stretches the row or leaves empty space under the Profile card. This inner scroll is intended.

#### Scenario: Long family list beside the Profile card

- **WHEN** a person's relatives take more height than the Profile card
- **THEN** the Family card SHALL match the Profile card's height and scroll its list
- **AND** no empty space SHALL appear under the Profile card

#### Scenario: Short family list

- **WHEN** a person's relatives fit within the Profile card's height
- **THEN** the Family card SHALL match the Profile card's height without a scroll bar
