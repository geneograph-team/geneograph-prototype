## MODIFIED Requirements

### Requirement: Computed relationship labels

People SHALL label each person by their relationship to the default person, computed from family links. Blood labels SHALL use the shortest route, preferring biological, then adoptive, then foster links; a partner label wins over a blood label. Ancestors, descendants and cousins with removal SHALL be named at any distance. Any other connected person SHALL be a relative by marriage, and unconnected people SHALL have no label.

#### Scenario: Deep ancestor and cousin labels
- **WHEN** the default person's great-great-grandfather's brother's grandson is shown
- **THEN** his label is the cousin label with removal, such as "Second cousin twice removed"

#### Scenario: Biological route preferred
- **WHEN** a person is reachable by a biological route and an adoptive route of the same length
- **THEN** the label carries no Adoptive qualifier

#### Scenario: Beyond eighth cousin
- **WHEN** a connected blood relative is further than eighth cousin
- **THEN** the label is the numbered cousin label, such as "9th cousin 4 times removed"

## ADDED Requirements

### Requirement: Relatives by marriage

A connected person with no blood, partner, named in-law or step label SHALL be labeled a relative by marriage with the number of partner, step or guardian links on the shortest route ("Relative by marriage", "Relative by marriage, 2 links away"; «Родственник через брак», «Родственник через 2 брака»). The route SHALL count links first, then generations. The full route SHALL be available as plain steps on hover and on the chosen person's identity, such as "First cousin › wife › mother".

#### Scenario: Cousin's mother-in-law
- **WHEN** the default person's first cousin's wife's mother is shown
- **THEN** her label is "Relative by marriage" and her route is "First cousin › wife › mother"

#### Scenario: Two links
- **WHEN** the default person's wife's brother's wife is shown in Russian
- **THEN** her label is «Родственница через 2 брака»

