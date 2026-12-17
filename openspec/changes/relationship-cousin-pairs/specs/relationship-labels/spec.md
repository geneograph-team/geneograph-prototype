## MODIFIED Requirements

### Requirement: Relationship diagram

A relationship line SHALL be drawn as person cards on the Family Tree's dotted canvas with neutral connectors, no arrows: a blood stretch climbs to the shared parents, shown as a couple above a sibling bar, and descends; partner, step and guardian links run across. A label beside each connector SHALL name who the next person is to the one before, and each arch of a longer line SHALL be captioned. Cards at the same depth below a sibling bar SHALL be named as cousins. A narrow container SHALL show a vertical chain. Clicking a card SHALL open that person's profile.

#### Scenario: Second cousin
- **WHEN** the diagram compares a person with their second cousin
- **THEN** it climbs Father, Father on the left, labels the sibling bar under the shared grandparents Brother, and descends Daughter, Daughter to the cousin
- **AND** "First cousins" sits between the two parents and "Second cousins" between the two people

#### Scenario: Relative by marriage
- **WHEN** the diagram compares a person with their first cousin's husband's mother
- **THEN** the cousin arch shows "First cousins" between the person and the cousin instead of a caption, a Husband connector crosses to him, and a Mother connector climbs to her

#### Scenario: Arch ends at different depths
- **WHEN** an arch of a longer line ends at a first cousin once removed
- **THEN** "First cousins" sits between the first pair and the arch's "First cousin once removed" caption sits on the row below it

#### Scenario: Adoptive branch
- **WHEN** either side of an arch, or its sibling bar, passes through an adoptive or foster link
- **THEN** the pairs below that link get no cousin label

#### Scenario: Zoom and pan
- **WHEN** a long line opens in the modal or the Relationships view
- **THEN** it is fitted to the frame at no more than 100%, and the wheel, a pinch, the zoom buttons and dragging zoom and pan it as in the Family Tree

#### Scenario: Phone width
- **WHEN** the diagram is shown in a container narrower than 560 pixels
- **THEN** the cards form one column with each step named between them, without cousin labels
