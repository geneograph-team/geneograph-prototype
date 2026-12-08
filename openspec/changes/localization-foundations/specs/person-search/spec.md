## MODIFIED Requirements

### Requirement: Localized search preparation

Localized search fields SHALL retain the raw and existing translated variants, including catalog names, places, relationship and living status labels, and count-derived phrases. Embedded translation uses a bounded index of the existing catalog to find possible matches before applying the original ordered, boundary-aware rules. It retains no new per-person index. Sample aliases SHALL be added per name part only for unchanged built-in sample fields.

#### Scenario: Search localized labels

- **WHEN** a localized directory prepares searchable fields
- **THEN** raw and existing translated variants remain searchable without a new per-person translation index

#### Scenario: Search a localized sample name part

- **WHEN** a user searches for one localized part of an unchanged Whiskerfield person's name
- **THEN** that person matches, and an edited or authored name matches only its stored text

#### Scenario: Search a placeholder parent

- **WHEN** a placeholder father with no name is searched in either language
- **THEN** the localized "Unknown father" label matches, based on the placeholder role rather than name text
