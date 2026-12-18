## MODIFIED Requirements

### Requirement: Shared module Filters modal

People, Places, Albums, Archive and Notes SHALL open Filters as one shared modal with the module's fields in a scrolling body and Reset filters and Apply filters in a fixed footer, full screen on phones. Edits SHALL change nothing until Apply; closing SHALL discard them and return focus to the Filters button. Fields that look up project records SHALL suggest nothing until typed, apart from pinned choices such as "No people tagged".

#### Scenario: Close without applying

- **WHEN** a user changes a field in the Filters modal and presses Escape
- **THEN** the list and the active filter chips are unchanged
- **AND** focus returns to the Filters button

#### Scenario: Search-only record field

- **WHEN** a user focuses an empty People, Places, Sources, Albums or Collections field
- **THEN** no list of records opens until they type, except pinned choices such as "Unknown death place"
