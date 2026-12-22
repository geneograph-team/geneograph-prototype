# relationship-labels Specification

## Purpose
Name who each person is to the project's default person, computed from family links and worded per interface language, and show the lines that relate any two people.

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

### Requirement: Relationship on the person card

The People and Family Tree sidebar person cards and the People profile header SHALL show the relationship label to the default person under the name as the shared text link; clicking it SHALL open the relationship diagram from the default person in a modal. The default person SHALL show a star with "Default person" («Основной человек»); an unconnected person SHALL show no line. The line SHALL follow default person and family link changes. Relatives lists SHALL keep their structural roles, and each row of the sidebar Relationships section and the profile Family card SHALL word that relative's own link to the person the same way as these labels, with Step, Adoptive, Foster, half-sibling and partner status inside the single label and no separate parentage-type label ("Adoptive father", «Сводная сестра»).

#### Scenario: Relative opened in the tree
- **WHEN** the default person's paternal grandfather is selected in the Family Tree
- **THEN** the inspector shows "Paternal grandfather" under his name, matching the People list

#### Scenario: Default person changed
- **WHEN** another person is made the default person from People or the tree settings
- **THEN** the open card updates, and the new default person shows the star with "Default person"

#### Scenario: Relationships rows name step and adoptive links
- **WHEN** a person with adoptive parents and a stepsister is opened in Russian
- **THEN** the Relationships rows read «Приёмный отец · 14 мая 1966» and «Сводная сестра · 2 августа 1995», matching the People labels for the same links

#### Scenario: Unconnected person
- **WHEN** a person with no family connection to the default person is opened
- **THEN** no relationship line is shown

#### Scenario: Label opens the diagram
- **WHEN** the user clicks "Father" under a person's name
- **THEN** a modal shows the diagram from the default person to that person, and Open in Relationships shows the same pair and line in People

#### Scenario: Diagram modal header
- **WHEN** the diagram modal opens
- **THEN** one row shows both people with the swap between them, then any line switcher, an Open in Relationships icon button named by its tooltip and accessible label, and Close
- **AND** the controls move to a second row only when the people leave them no room, and nothing overlaps or scrolls sideways at any width

### Requirement: Relationship diagram

A relationship line SHALL be drawn with the Family Tree's cards, canvas and connectors in its neutral color, no arrows: a blood stretch climbs to the shared parents, shown as a couple above a sibling bar, and descends; partner, step and guardian links run across. A label beside each connector SHALL name who the next person is to the one before, and each arch of a longer line SHALL be captioned. A narrow container SHALL show a vertical chain. Clicking a card SHALL open that person's profile.

#### Scenario: Second cousin
- **WHEN** the diagram compares a person with their second cousin
- **THEN** it climbs Father, Father on the left, labels the sibling bar under the shared grandparents Brother, and descends Daughter, Daughter to the cousin
- **AND** the sibling bar turns down to both cards with the Family Tree's rounded corners
- **AND** "First cousins" sits between the two parents and "Second cousins" between the two people

#### Scenario: Relative by marriage
- **WHEN** the diagram compares a person with their first cousin's husband's mother
- **THEN** the cousin arch shows "First cousins" between the person and the cousin instead of a caption, a Husband connector crosses to him, and a Mother connector climbs to her

#### Scenario: Zoom and pan
- **WHEN** a long line opens in the modal or the Relationships view
- **THEN** it is fitted to the frame at no more than 100%, and the wheel, a pinch, the zoom buttons and dragging zoom and pan it as in the Family Tree

#### Scenario: Card detail follows the zoom
- **WHEN** the diagram is zoomed
- **THEN** its cards step through the detail levels of [Progressive detail](../family-tree/spec.md), without actions or badges, and the line's two ends stay in the tree's selected color
- **AND** the step and cousin labels grow against the zoom as far as the gaps allow, and hide at the Label and Marker levels

#### Scenario: Phone width
- **WHEN** the diagram is shown in a container up to 580 pixels wide
- **THEN** the cards form one column of low cards in full detail with each step named between them, without cousin labels
- **AND** the shared ancestors of each arch sit side by side between its two siblings, under a "Common ancestors" title

### Requirement: Cousin pairs in the diagram

Below a sibling bar, the two cards one generation down SHALL be named as a pair "First cousins" («Двоюродные»), two down "Second cousins" («Троюродные»), and so on, between the cards with no connector, while every link on both sides is biological; half-sibling branches are named the same. An arch whose ends are such a pair SHALL show no caption; otherwise its caption sits below the last pair.

#### Scenario: Arch ends at different depths
- **WHEN** an arch of a longer line ends at a first cousin once removed
- **THEN** "First cousins" sits between the first pair and the arch's "First cousin once removed" caption sits on the row below it

#### Scenario: Adoptive branch
- **WHEN** either side of an arch, or its sibling bar, passes through an adoptive or foster link
- **THEN** the pairs below that link get no cousin label

### Requirement: Several relationship lines

When two people are related more than once, every line SHALL be offered, at most 10, the relationship the labels show first. Lines SHALL differ in the common ancestors of a blood stretch or in a partner, step or guardian link; a couple counts once. Every blood line SHALL be kept. Other lines SHALL cross at most one more link and take at most two more steps than the closest. The relationship shown beside the diagram SHALL be the selected line's.

#### Scenario: Cousin who is also a wife
- **WHEN** a person's wife is also their first cousin
- **THEN** the lines are "Spouse" and then "First cousin"

#### Scenario: Aunt who is also a mother-in-law
- **WHEN** a person's aunt is also their wife's mother
- **THEN** the lines are "Aunt" and then "Mother-in-law"

#### Scenario: Choosing a line
- **WHEN** the modal or the Relationships view has several lines
- **THEN** one "Line 1 of N" switcher steps through them with its previous and next arrows
- **AND** the current line between the arrows opens All lines, a menu listing each with its route or shared ancestors

#### Scenario: The label follows the line
- **WHEN** the user moves from "Spouse" to the "First cousin" line by Next or from All lines
- **THEN** the modal or the Relationships view names "First cousin"

### Requirement: Relationships view

People SHALL offer a Relationships view under Review center comparing any two people. The top SHALL center the two people as tiles side by side with a swap between them, and below them the selected line's relationship beside any line switcher; removing a person SHALL turn its tile into a search. The first starts as the default person. The diagram SHALL fill the rest of the page. It SHALL explain when a person is missing, both are the same, or they are not connected.

#### Scenario: Pick two people
- **WHEN** the user picks a second person in Relationships
- **THEN** the view shows the second person's relationship to the first and the diagram of the closest line

#### Scenario: Change a person
- **WHEN** the user removes the second person's tile
- **THEN** a focused person search takes its place, and picking someone shows the new pair

#### Scenario: Recognize a search result
- **WHEN** the user types in either person search
- **THEN** each result shows the avatar or initials, the full name and the years, worded as in [Life dates in lists](../shared-scene-presentation/spec.md)

#### Scenario: Not connected
- **WHEN** the two people have no family connection
- **THEN** the view says they are not connected by any family link in this project

#### Scenario: Narrower page
- **WHEN** the relationship and the line switcher do not fit on one row
- **THEN** the switcher sits centered under the relationship, and the two people stay side by side
- **AND** at phone width the people's tiles are smaller and show only the name, without the first and second person roles, and a person search takes a full row

#### Scenario: Scrolling the page
- **WHEN** the user scrolls down a long diagram
- **THEN** the relationship and the line switcher stay at the top

#### Scenario: Touch screen
- **WHEN** the primary pointer is touch
- **THEN** the line arrows, the remove buttons and the swap are at least 44 pixels in both directions, and the All lines menu stays within the page's margins
