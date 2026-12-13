## ADDED Requirements

### Requirement: Journeys on the Places map

The Places map SHALL show any number of saved or working journeys at once, one line per person, each in its own shared graph palette colour with show and hide. A Life journey SHALL order one person's eligible events by date. A Generations journey SHALL follow recorded parentage from a descendant to an ancestor, one stop per generation, drawn oldest first. Adding a group SHALL add one journey per member and never merge people into one line.

#### Scenario: Add a group
- **WHEN** a user adds a surname, a family, the ancestors or descendants of a person, or the people in the current Places filter
- **THEN** each member not already shown gets their own Life journey in the next unused palette colour
- **AND** the group is not stored, so later record changes do not add or remove journeys

#### Scenario: Follow a generation line
- **WHEN** a user adds a Generations journey from a descendant to an ancestor
- **THEN** each generation contributes its birth place, else its baptism place, as one stop in generation order
- **AND** where a person on the path has more than one recorded parental family, the user chooses the parent to follow, and no parentage is inferred

#### Scenario: Apply stop rules
- **WHEN** a user picks event types, the key life events preset or a year range
- **THEN** only matching events become stops on every Life journey once the user chooses Show on map
- **AND** Generations journeys keep using birth, else baptism, and still honour the year range

### Requirement: Journeys modal and saved setups

The Places Journeys action SHALL open a shared modal to add, colour, show, hide and remove journeys and to set stop rules, replacing the route popover. Journey setups SHALL be saveable with the project, like saved filters, and a person's profile SHALL offer Show journey on map.

#### Scenario: Open Journeys from the list view
- **WHEN** a user opens Journeys in the list view and chooses Show on map with at least one visible journey
- **THEN** Places switches to the map and fits the journeys, while cancelling or leaving no visible journey keeps the list

#### Scenario: Edit and cancel
- **WHEN** a user changes journeys or stop rules in the modal and then cancels it
- **THEN** the map keeps the setup that was open before the modal, because the modal edits a draft that only Show on map applies

#### Scenario: Save and load a setup
- **WHEN** a user saves a journey setup with a name and later loads it in the same project
- **THEN** the same journeys, colours, visibility and stop rules are shown, and people who no longer exist are left out with a message

### Requirement: Honest stops and gaps

Each visible journey SHALL list its stops with date, event and place in the map side panel. Excluded events SHALL be listed with their reason and a Fix action. A dated excluded event between stops SHALL be drawn as a dashed connector, not left blank. Lines SHALL show direction, and start and end SHALL be marked without status colours.

#### Scenario: Event without a place
- **WHEN** a dated event between two stops has no Place
- **THEN** the two stops are joined by a dashed connector and the stop list shows the event as without a place with a Fix action that opens its place field

### Requirement: One pin per place

Each mapped place SHALL have exactly one pin at its true coordinates. A place on a visible journey SHALL show its stop numbers on the pin in each journey's colour; pins off every visible journey SHALL dim. Selecting the place SHALL reveal its stops in the journey panel, and the pin tooltip SHALL list them; both SHALL be available by pointer, touch and keyboard.

#### Scenario: Repeat stops at one place
- **WHEN** a journey stops at the same place as stops 1 and 4
- **THEN** the place's single pin shows "1 · 4" and no separate stop marker covers it

### Requirement: Place marker colours and styles

Ordinary pins SHALL use the Map Cyan category colour, the selected pin SHALL be larger in Heritage Green with a focus ring, and approximate areas SHALL use a dashed Map Cyan outline. A place MAY store a marker style made of a shared graph palette slot and an optional icon. A map-level Colour by setting (None, Event type, Country) SHALL colour pins automatically, and a stored place colour SHALL always win.

#### Scenario: Customize a place marker
- **WHEN** a user chooses a colour and an icon for a place in the Place editor and saves
- **THEN** the place's pin uses that colour in both themes and shows the icon, whatever Colour by is set to

#### Scenario: Colour by event type
- **WHEN** Colour by is Event type and a place has several matching event types
- **THEN** the pin takes its most frequent visible type, ties in event-type order, its tooltip lists the types, and the legend explains each colour

## MODIFIED Requirements

### Requirement: Complete route exclusion messages

The Journeys modal and the journey stop list SHALL show exclusion counts and reason
breakdowns as natural fully localized messages, with correct Russian plural
forms for 1, 2, 5, 11 and 21 events.

#### Scenario: Two excluded events
- **WHEN** two events are excluded, one without a date and one without a Place
- **THEN** Russian UI reads «Не включено в маршрут: 2 события»
- **AND** its reasons read «без даты: 1 · без места: 1»
