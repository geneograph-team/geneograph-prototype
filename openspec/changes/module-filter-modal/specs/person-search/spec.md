## ADDED Requirements

### Requirement: Shared module Filters modal

People, Places, Albums, Archive, Notes and the People review center SHALL open Filters as one shared modal with the module's fields in a scrolling body and Reset filters and Apply filters in a fixed footer, full screen on phones. Edits SHALL change nothing until Apply; closing SHALL discard them and return focus to the Filters button. Fields that look up project records SHALL suggest nothing until typed, apart from pinned choices such as "No people tagged".

#### Scenario: Close without applying

- **WHEN** a user changes a field in the Filters modal and presses Escape
- **THEN** the list and the active filter chips are unchanged
- **AND** focus returns to the Filters button

#### Scenario: Search-only record field

- **WHEN** a user focuses an empty People, Places, Sources, Albums or Collections field
- **THEN** no list of records opens until they type, except pinned choices such as "Unknown death place"

### Requirement: People filter criteria

People SHALL filter by given name (contains), surname including maiden names, birth and death place (each with Unknown), birth and death year, gender, living status and sources. Saved filters made before a criterion existed SHALL load with it unset.

#### Scenario: Maiden name surname

- **WHEN** a user chooses the surname Whiskerfield
- **THEN** people whose surname or maiden name is Whiskerfield are listed

### Requirement: Albums, Archive and Notes filter criteria

Albums SHALL filter by any of several people (or none tagged), place, date (known, unknown or a year range), source, albums and favourites. Archive files SHALL also filter by several sources and by known or unknown document date. Notes SHALL filter by several people and places, source, collections (or No collection) and kinds of connected records, a note needing every kind chosen. Older single-value filters SHALL still load.

#### Scenario: Any of several people

- **WHEN** a user chooses two people in the Albums People field
- **THEN** photos tagged with either person are listed

#### Scenario: Older link into Albums

- **WHEN** a person's profile opens Albums filtered to that person
- **THEN** the People field shows that one person
