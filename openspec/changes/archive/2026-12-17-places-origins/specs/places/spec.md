## ADDED Requirements

### Requirement: Routes map

The Places toolbar SHALL offer a Routes toggle. While it is on, the Places map SHALL show, instead of the project's places, where one person's recorded ancestors were born, using each ancestor's birth place, else baptism place, and joining each parent's birthplace to their child's. Parentage SHALL NOT be inferred.

#### Scenario: Turn Routes on
- **WHEN** a user turns Routes on in the Places toolbar
- **THEN** the map shows the birthplaces of the Family Tree focus person's ancestors up to four generations, one pin per place with a count, and fits them
- **AND** the rest of the Places toolbar stays as it is
- **AND** the side panel shows the starting person, a generations stepper with how many ancestors are on the map, one highlight and the family lines

#### Scenario: Turn Routes off
- **WHEN** a user turns Routes off, switches to the list view or selects a place in the place list
- **THEN** the map shows the project's places again

#### Scenario: Ancestor without a birthplace
- **WHEN** an ancestor has no mapped birth or baptism place
- **THEN** lines from their parents continue to the nearest descendant with a mapped birthplace and are drawn dashed
- **AND** the ancestor is not counted among those on the map

#### Scenario: Show one family line
- **WHEN** a user selects a grandparent's family line
- **THEN** that line's pins and lines stay and the others dim, until the user selects it again

#### Scenario: Change the starting person
- **WHEN** a user chooses Change and picks a person
- **THEN** Routes shows that person's ancestors until the user chooses to use the tree's person again

#### Scenario: Open Routes from a profile
- **WHEN** a user chooses Show routes on map on a person's profile
- **THEN** Places opens with Routes on, starting from that person

### Requirement: Place marker colours and styles

Ordinary pins SHALL use the Map Cyan category colour, the selected pin SHALL be larger in Heritage Green with a focus ring, and approximate areas SHALL use a dashed Map Cyan outline. A place MAY store a marker style made of a shared graph palette slot and an optional icon. A map-level Colour by setting (None, Event type, Country) SHALL colour pins automatically, and a stored place colour SHALL always win.

#### Scenario: Customize a place marker
- **WHEN** a user chooses a colour and an icon for a place in the Place editor and saves
- **THEN** the place's pin uses that colour in both themes and shows the icon, whatever Colour by is set to

#### Scenario: Colour by event type
- **WHEN** Colour by is Event type and a place has several matching event types
- **THEN** the pin takes its most frequent visible type, ties in event-type order, its tooltip lists the types, and the legend explains each colour

## REMOVED Requirements

### Requirement: Complete route exclusion messages

**Reason**: The earlier Routes view and its successor, Journeys, are removed; the ancestor Routes map replaces them.
**Migration**: None. Saved journeys are no longer part of a project.
