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
