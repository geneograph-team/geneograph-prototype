## MODIFIED Requirements

### Requirement: Several relationship lines

When two people are related more than once, every line SHALL be offered, at most 10, the relationship the labels show first. Lines SHALL differ in the common ancestors of a blood stretch or in a partner, step or guardian link; a couple counts once. Every blood line SHALL be kept. Other lines SHALL cross at most one more link and take at most two more steps than the closest. The relationship shown beside the diagram SHALL be the selected line's.

#### Scenario: Cousin who is also a wife
- **WHEN** a person's wife is also their first cousin
- **THEN** the lines are "Spouse" and then "First cousin"

#### Scenario: Aunt who is also a mother-in-law
- **WHEN** a person's aunt is also their wife's mother
- **THEN** the lines are "Aunt" and then "Mother-in-law"

#### Scenario: Choosing a line
- **WHEN** a modal has several lines
- **THEN** a "Line 1 of N" switcher beside the two people steps through them, and All lines opens a menu listing each with its route or shared ancestors
- **AND** the switcher and All lines sit side by side at the same width and height

#### Scenario: The label follows the line
- **WHEN** the user moves from "Spouse" to the "First cousin" line by Next or from All lines
- **THEN** the modal or the Relationships view names "First cousin"

### Requirement: Relationships view

People SHALL offer a Relationships view under Review center comparing any two people. The top SHALL have three columns: the selected line's relationship, the two people as tiles with a swap in the center, and any line switcher; removing a person SHALL turn its tile into a search. The first starts as the default person. The diagram SHALL fill the rest of the page. It SHALL explain when a person is missing, both are the same, or they are not connected.

#### Scenario: Pick two people
- **WHEN** the user picks a second person in Relationships
- **THEN** the view shows the second person's relationship to the first and the diagram of the closest line

#### Scenario: Change a person
- **WHEN** the user removes the second person's tile
- **THEN** a focused person search takes its place, and picking someone shows the new pair

#### Scenario: Not connected
- **WHEN** the two people have no family connection
- **THEN** the view says they are not connected by any family link in this project

#### Scenario: Narrower page
- **WHEN** the page is too narrow for three columns
- **THEN** the relationship label gets smaller and wraps before it meets the controls, the people move to a second row, and at phone width the relationship, the line controls and the people stack, with the two line controls still side by side
