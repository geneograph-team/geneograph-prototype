## Context

Today `derivePlacesRoute` (`src/modules/places/map-and-route.js`) builds one route from `state.placesRouteMode` (`person` or `surname`), `placesRoutePersonId` and `placesRouteSurname`; `route-picker.js` owns the popover; `renderPlacesRouteLayer` draws one MapLibre line layer and separate centre-anchored stop markers over the bottom-anchored place pins. Events by person are indexed by the `places:route-events-by-person` read boundary. Pins are styled in `src/modules/places/main.css` (`.map-place-marker`, `.places-route-marker`).

## Goals / Non-goals

Goals: several readable journeys at once, honest stops and gaps, one pin per place, palette-correct defaults, per-place marker style, saved setups.

Non-goals: travel paths along roads, measured distances, animation or playback, free hex colour pickers, GEDCOM import of styles, Publish output.

## Decisions

### Journey model

A journey is `{ id, kind: 'life' | 'generations', personIds, colorSlot, visible }`. A Life journey names one person; a Generations journey stores the chosen path, youngest first, so the parent picked at each step is kept rather than recomputed. Groups are an add method only: adding a group expands it once into Life journeys for its current members, skipping people already present; nothing re-evaluates a group later. This keeps one line per person and avoids a dynamic group shape.

A journey setup is `{ id, projectId, name, journeys: [...], stopRules: { eventTypes: [], yearFrom, yearTo }, createdAt, updatedAt }`, stored in a `placeSavedJourneys` project collection beside `placeSavedFilters`. Empty `eventTypes` means all types; the Key life events preset stores `birth`, `baptism`, `marriage`, `death`, `burial`. The unsaved working setup lives in session state, like the working filter. Per the no-backward-compatibility rule, the old `placesRoute*` state is removed, not migrated.

### Stop derivation

Life journeys reuse the current normalization: date sort, exclusion reasons, consecutive same-place collapse and approximate centres. A dated excluded event still breaks the line, now drawn as a dashed connector between the surrounding stops instead of a gap, and listed in the stop list with its reason and a Fix action.

Generations walks recorded parentage from the descendant to the ancestor. When a person has more than one recorded parental family on the path, the modal asks which parent to follow; parentage is never inferred. Each generation contributes one stop at its birth place, else baptism place; a generation with neither is an excluded stop with a Fix action.

Derived journeys are cached per project read-model revision keyed by journey and stop rules, reusing the existing by-person event index; no whole-collection scan per journey.

### Colours

Journey lines and stored marker colours use the project's shared graph palette slots (the 16 Tree branch slots, theme-aware and project-editable), with readable ink and outline from the existing tonal helpers. New journeys take the next unused slot. No new UI palette values are introduced; Map Cyan and Heritage Green tokens cover default and selected pins. On the map, both themes draw a slot from its light tone (as is on the dark basemap, its deeper outline tone on the light basemap) with a contrasting casing underneath, because the palette's dark tones are card fills that disappear on a dark map. The colour swatch in the panel and modal is a short stroke of that line.

Colour by Event type uses the slot order of the event types; a place with several matching types takes its most frequent visible type, ties in event-type order, and its tooltip lists the types. Colour by Country assigns slots in country order. A stored place colour wins over Colour by. The legend lists the active colours.

### Pins

Each place has exactly one pin. When the place is on a visible journey, the pin carries a compact badge with that place's stop numbers, coloured per journey (up to three, then "+n"). Clicking the pin selects the place; the badge (or Enter on the focused pin, then the stop list) opens the stop details, so both actions stay reachable without hover. The map keeps true coordinates; no pin is offset.

### Modal

The Routes toolbar button becomes Journeys and opens a modal on the shared filter-modal frame (section titles, pills for event choices, shared selects and fields): a journey list (colour, kind, show/hide, remove), Add person, Add group and Add generations actions, stop rules, and Save, Save as and Load for saved setups. The modal edits a draft copy; Show on map applies it, Cancel discards it, so the map never shows a half-edited setup.

## Risks

- Many journeys clutter the map: the list warns above eight visible journeys and new group additions above that start hidden.
- Palette slot reuse between journeys and stored place colours can look related; the legend separates "Journeys" and "Places".
- New icons need founder approval if the existing icon set lacks them.
