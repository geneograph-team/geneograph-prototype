# Search and shared pickers

## Purpose

Define consistent full-population person discovery, bounded result presentation and native search input continuity.

## Requirements

### Requirement: Consistent interactive person search

Interactive person search SHALL use consistent token and name matching while preserving context-specific eligibility and ranking.

#### Scenario: Match a person query

- **WHEN** a nonempty query is applied to a person or mixed-record search
- **THEN** the following rules apply:

    Interactive person searches SHALL normalize case, whitespace and Unicode diacritics consistently. Every nonempty query token SHALL match a substring of searchable fields belonging to the same candidate person, independently of token order. Search SHALL include recorded first, middle, last, maiden, prefix and suffix names, full and localized display names, and existing context-specific metadata. Preserve project scope, eligibility, sorting, caps, ranking, existing links and empty-query behavior. Mixed record searches SHALL retain their existing non-person text matching and support matching a single linked person where names are already searchable. Do not change identity-match scoring or canonical data.

#### Scenario: Partial names in any order
- **WHEN** a user searches for `Lu Ma Pu` or `Pu Lu Ma`
- **THEN** Luna Mabel Purrington matches, but a different person's partial matches cannot supply a missing token.

#### Scenario: Search in a large project
- **WHEN** a people linker or the photo tagging window is open in a project with thousands of people
- **THEN** the search text is prepared in short steps that keep the window responsive, so a first letter typed after the window has settled does not wait for every person
- **AND** both windows share that text until people, places or the language change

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

### Requirement: Bounded shared picker preparation

Shared person pickers SHALL search the full eligible population using the existing context-specific ordering and limits. A paged picker SHALL prepare and render at most one page of results at a time. Changing pages SHALL preserve the selection until the user changes it. Existing top-result pickers SHALL keep their suggestion limit.

#### Scenario: Search past the first page
- **WHEN** the user searches for an eligible person outside the current page
- **THEN** the search includes that person and prepares details only for the visible results.

### Requirement: Lossless main-view search input

Compatible result refreshes SHALL preserve the native input and publish only current complete queries.

#### Scenario: Refresh live search results

- **WHEN** a user types, composes or changes the current search context
- **THEN** the following rules apply:

    Compatible search-result refreshes SHALL preserve the native focused search input, its current value and caret; they SHALL NOT depend on asynchronous refocusing of a newly created input. Query updates SHALL use the latest complete native value and not publish intermediate IME composition. Pending refreshes SHALL remain scoped to the originating current input, module, project and language and SHALL NOT publish into a superseded view. Existing full-population query, filter, ordering, counts, selection and detail lifecycle semantics SHALL be preserved.

#### Scenario: Rapid typing
- **WHEN** a researcher rapidly types, deletes or replaces characters in a shared main-view search field
- **THEN** the field retains the complete native text and focus during compatible refreshes, and the final query produces the existing matching result set.

#### Scenario: Navigation during pending refresh
- **WHEN** the owning view or project changes before publication
- **THEN** stale refresh work does not alter results or steal focus in the destination view.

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

### Requirement: Relatives of a person filter

People filters SHALL offer Relatives of (one person, or Default person following the tree settings), Relation pills (Ancestors, Descendants, Siblings, Partners, All blood relatives; Ancestors and Descendants when a person is picked, at least one on, disabled until a person is picked) and Generations (All or 1–5). Every recorded parent link counts. Relations combine as a union, Partners adds partners of everyone found, and the chosen person is always included. A missing person SHALL match nobody.

#### Scenario: A line with spouses

- **WHEN** a user filters Relatives of an ancestor with Descendants and Partners and 2 generations
- **THEN** the ancestor, their children and grandchildren and those people's partners are listed

#### Scenario: Default person in a saved filter

- **WHEN** a saved filter uses Default person and the default person changes in the tree settings
- **THEN** the saved filter lists the new default person's relatives
