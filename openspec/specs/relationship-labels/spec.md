# relationship-labels Specification

## Purpose
Name who each person is to the project's default person, computed from family links and worded per interface language.

## Requirements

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

### Requirement: Relatives by marriage

A connected person with no blood, partner, named in-law or step label SHALL be labeled a relative by marriage with the number of partner, step or guardian links on the shortest route ("Relative by marriage", "Relative by marriage, 2 links away"; «Родственник через брак», «Родственник через 2 брака»). The route SHALL count links first, then generations. The full route SHALL be available as plain steps on hover and on the chosen person's identity, such as "First cousin › wife › mother".

#### Scenario: Cousin's mother-in-law
- **WHEN** the default person's first cousin's wife's mother is shown
- **THEN** her label is "Relative by marriage" and her route is "First cousin › wife › mother"

#### Scenario: Two links
- **WHEN** the default person's wife's brother's wife is shown in Russian
- **THEN** her label is «Родственница через 2 брака»

### Requirement: In-law and step relationships

Partners' relatives, relatives' partners and co-parents-in-law SHALL be named as in-laws. Partners of parents, children of partners and children of a parent's partner SHALL be named as step relations, and guardian links SHALL be named Guardian and Ward. Blood labels SHALL take precedence over in-law and step labels.

#### Scenario: Partner's father
- **WHEN** the default person's spouse's father is shown in English
- **THEN** his label is "Father-in-law"

#### Scenario: Parent's partner
- **WHEN** a parent's later partner who is not the default person's parent is shown
- **THEN** the label is "Stepfather" or "Stepmother"

### Requirement: Localized relationship wording

Relationship results SHALL be language-free descriptors worded at display time from the people catalog, with male, female and neutral forms chosen by the person's recorded gender, and Adoptive and Foster qualifiers. Russian SHALL use traditional in-law words for common relations, chosen by the default person's gender where they differ (Тесть and Тёща for a husband's in-laws, Свёкор and Свекровь for a wife's), and descriptive phrases for rarer ones.

#### Scenario: Russian in-law follows the reference gender
- **WHEN** the default person is female and her husband's father is shown in Russian
- **THEN** his label is "Свёкор"

#### Scenario: Unknown gender
- **WHEN** a sibling has no recorded gender
- **THEN** the label is the neutral form, "Sibling" or "Брат или сестра"

### Requirement: Relationship sort and filter context

People SHALL offer a Relationship sort that orders self, partners, blood relatives from nearest, in-laws, step relations, then relatives by marriage with fewer links first, with unconnected people last. The Relatives filter chip and person identity SHALL show the chosen person's relationship label when that person is not the default person.

#### Scenario: Sort by relationship
- **WHEN** the user sorts People by Relationship
- **THEN** the default person is first, followed by partners, then parents and children before grandparents and cousins
