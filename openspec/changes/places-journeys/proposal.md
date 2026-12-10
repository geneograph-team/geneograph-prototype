## Why

Places routes are rigid and hard to read. One route shows at a time, for one person or one surname, after a two-step popover. Surname mode merges everyone with that surname into one date-ordered line that no one travelled. Routes ignore Filters, every dated mapped event becomes a stop, gaps are silent, and the end stop uses the error colour. Route stops are separate markers drawn over place pins (#750). Place pins use brand green with an Investigation Purple outline and approximate areas use the warning colour, although Places' category identity is Map Cyan.

## What Changes

- **Journeys replace routes.** The map shows several journeys at once, one line per person, each coloured from the project's shared 16-slot graph palette, with show/hide and a legend. A journey is either a **Life journey** (one person's events in date order) or **Generations** (one stop per generation along a recorded parent line between a descendant and an ancestor, using each person's birth place, else baptism).
- **Groups add people, never merge them.** People are added one at a time or as a group: a surname, a family, ancestors or descendants of a person, or the people in the current Places filter. Each person in a group gets their own line. Surname mode and its merged line are removed.
- **Stop rules.** A journey setup chooses which event types make stops (all, key life events, or picked types) and a year range. The modal edits a draft; Show on map applies it and Cancel discards it.
- **Journeys modal.** The Routes button opens a proper modal (shared dialog pattern) to add, colour, hide, remove and save journeys, replacing the popover overlay.
- **Stop list and map presentation.** The map side panel lists each visible journey's stops with date, event and place; excluded events appear inline with a Fix action that opens the event's date or place editor. Gaps caused by excluded events are drawn dashed, lines carry direction arrows, and start and end use glyphs instead of the error colour.
- **Combined pins (#750).** A place on a visible journey keeps one pin that carries its stop numbers (for example "1 · 4") per journey colour; pins off every visible journey dim. Place selection and stop details stay separately reachable by pointer and keyboard.
- **Marker defaults.** Ordinary pins use Map Cyan with a neutral outline; the selected pin is larger, Heritage Green, with a focus ring; approximate areas use a dashed Map Cyan outline instead of the warning colour.
- **Marker customization.** A place can store a marker style: a colour slot from the shared graph palette (light and dark values) and an optional icon (home, church, cemetery, school, archive, work). A map-level **Colour by** setting (None, Event type, Country) colours pins automatically; a stored place colour always wins.
- **Saved journeys.** Journey setups are saved with the project, like saved filters.
- **Profile entry point.** A person's profile offers Show journey on map.

## Decisions

Founder decisions (10 Dec 2026), all as recommended in the #750 review: several journeys at once with one line per person; Surname mode replaced by groups; Generations in the first version; Map Cyan pins with a green selected state; both stored per-place style and Colour by rules, manual winning; journey setups saved with the project. Added the same day: replace the routes overlay with a proper modal.

## Impact

Places map, route derivation, route picker (replaced), side panel, legend and map CSS; place records gain an optional marker style; projects gain saved journeys; People profile gains an entry point; English and Russian strings (Ukrainian Places strings stay partial and fall back to English); data contract, sample data, project validation and backups. GEDCOM import does not create marker styles or journeys. #750 is resolved by the combined pins task.
