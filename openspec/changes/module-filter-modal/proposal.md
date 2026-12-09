## Why

Each module opened its own anchored Filters popover with different field types for the same kind of criterion, and several useful criteria were missing (#740, decisions in #607).

## What Changes

- One shared Filters modal for People, Places, Albums, Archive (Files and Sources), Notes and the People review center, also used inside the People and Places saved-filter dialogs. Reset filters and Apply filters sit in a fixed footer; nothing changes until Apply.
- Record lookups are search-only pickers. Text, year-range (with optional Known date / Unknown date) and select controls are shared.
- New criteria: People given name, maiden-aware surname, death place and year, gender. Albums any-of people, In album, date year range. Archive Files multiple sources and known/unknown document date. Notes multiple people and places, In collection, last edited.
- Older saved and linked filters (single person, place or source, Albums dateRange) still load.

## Impact

Filter UI, filter state shapes and their matching in the five modules, the product tour filter steps, and filter locale keys. Stored Places saved filters keep `yearFrom`/`yearTo`.
