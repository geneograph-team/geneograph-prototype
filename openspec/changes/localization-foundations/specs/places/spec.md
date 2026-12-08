## ADDED Requirements

### Requirement: Localized sample Place names resolve to canonical Places

Place inputs SHALL treat the localized display name of an unchanged built-in sample Place as the same Place as its canonical name. Selecting or retyping it SHALL link the existing Place and store its canonical name. Authored, imported and geocoder names SHALL be shown and stored as entered, without value translation.

#### Scenario: Select a localized sample Place

- **WHEN** a Russian-language user selects or types the localized name of a Whiskerfield Place in a person, burial or baptism place field and saves
- **THEN** the record links the existing Place and keeps its canonical name
- **AND** no new Place is created

#### Scenario: Enter an authored or geocoded name

- **WHEN** a user enters a name that matches no existing Place, or chooses a geocoder result
- **THEN** the field shows and saves the name exactly as entered or returned
