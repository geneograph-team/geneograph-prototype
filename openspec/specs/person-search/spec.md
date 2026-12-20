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

#### Scenario: Chip with every relation

- **WHEN** a user filters Relatives of a person with every relation selected
- **THEN** the chip reads Relatives of with the person's name only, adding the generations when they are limited
- **AND** with some relations selected the chip also lists them

### Requirement: Canvas collections in the shared picker

The Create, Edit and Canvas settings dialogs SHALL edit only a canvas's name and description and SHALL NOT change its collections. Add to collections on the library canvas menu SHALL open the shared picker in membership mode, showing current collections first. A collection created from the picker SHALL be created only on Save while still selected.

#### Scenario: Editing a canvas keeps its collections

- **WHEN** a user changes a canvas name in Edit canvas or Canvas settings and saves
- **THEN** the name changes and the canvas stays in exactly the collections it was in

#### Scenario: New collection is kept only on Save

- **WHEN** a user opens Add to collections, creates a collection with New collection and then cancels the picker
- **THEN** no collection is created and the canvas membership is unchanged

#### Scenario: Membership changes save together

- **WHEN** a user unticks one collection, ticks another and creates a third, then saves
- **THEN** the canvas leaves the first, joins the second and the new collection, and the new collection exists in the project

### Requirement: Linked records first in shared pickers

Every shared linking picker SHALL open with the records already linked, partly linked or already added in a section at the top, then any suggestions, then all records. A record SHALL move to the linked section as soon as it is ticked and SHALL move back to the list when it is unticked, so each record is listed once. Linked records filed in another folder or category SHALL still appear in the top-level linked section. In album and collection pickers the section heading SHALL follow the number of records it lists, singular for one and plural for several, in each interface language; membership behaviour does not change with it.

#### Scenario: Open a picker in a large project
- **WHEN** a user opens Manage people for a record linked to eight people in a project of thousands
- **THEN** the eight people are listed first under "Linked people" without scrolling or searching

#### Scenario: One linked collection
- **WHEN** a user opens the collections picker for a note that belongs to one collection, in Russian
- **THEN** the linked section is headed «Уже в коллекции», and «Уже в коллекциях» when the note belongs to several

#### Scenario: Fold the linked section
- **WHEN** a user clicks the "Linked people" heading
- **THEN** the linked rows are hidden until the heading is clicked again or the dialog closes, and the heading shows no count

#### Scenario: Untick a linked record
- **WHEN** a user unticks a person in the linked section
- **THEN** the person leaves the linked section at once and is listed again with all records

#### Scenario: Tick a record
- **WHEN** a user ticks a person or an event below the linked section, or in a person's events
- **THEN** it moves to the linked section (or also appears under "Linked events") straight away, before saving, and is not listed a second time below; ticked rows stay neutral and show the tick, with no green fill and no focus ring after a click

#### Scenario: Untick a shared event in Linked events
- **WHEN** an event ticked under two people is unticked in "Linked events"
- **THEN** one click unticks it for both people

#### Scenario: Several files
- **WHEN** a person is linked to some but not all selected files
- **THEN** the person is in the linked section with a half tick and "Partly added"; one click links them to all files and the next unlinks them from all

### Requirement: Event linking by person

The event linking dialog SHALL keep a person list and the selected person's events side by side, and SHALL open on a "Linked events" entry that lists every linked event with the people it belongs to. People with linked events SHALL show how many. Closing with unsaved changes SHALL ask first.

#### Scenario: Open Add events for a note
- **WHEN** a user opens events for a note linked to Daisy's birth
- **THEN** the dialog opens on Linked events showing that birth with Daisy's name, and Daisy's row says "1 linked"

### Requirement: Marking people on an image

Tagging a person on a single viewable Archive image SHALL keep its own dialog, where the user picks a person and marks them on the image. Other files and several files SHALL use the shared people picker.

#### Scenario: Tag a PDF
- **WHEN** a user tags a person on a PDF file
- **THEN** the shared people picker opens with the file's linked people first

### Requirement: One person search for Go to person, Add relative and possible matches

Go to person on the Family Tree and choosing an existing person in Add relative SHALL read people through the project's shared person search, matching names and dates the same way as the people pickers. Go to person SHALL list the best matches first, then by name. Add relative SHALL keep its relationship-aware ranking. The possible-match index of the Add person dialogs SHALL be rebuilt after any edit to people, places or families in the project.

#### Scenario: Rename a person
- **WHEN** a person is renamed or given a new date and Add person is opened again
- **THEN** possible matches use the new name or date

#### Scenario: Type a place in Go to person
- **WHEN** a user types part of a birth or death place, such as "paw" for Pawford, in Go to person
- **THEN** only people whose names contain the words are listed; places stay beside each person as supporting evidence and are never matched
