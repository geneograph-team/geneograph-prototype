## Derivation

`modules/places/origins.js` walks recorded parents breadth first from the starting person up to ten generations. Each ancestor keeps its first position (generation, child, family line); every parent-child link is kept as an edge so pedigree collapse still draws all recorded links. Family lines are the generation-two ancestors, numbered into the shared palette slots. The tree is cached per starting person on the project read model under `places:origins` (people, families, events, places).

A layout for N generations lists ancestors, their mapped places grouped per place, and lines. A line goes from a mapped parent to the nearest mapped descendant on its path; if an unmapped ancestor was skipped the line is a gap (dashed). Same-place pairs draw nothing.

Highlights use only birthplaces and recorded years: if every mapped birthplace is within 50 km of the starting person's, say so; else name a family line that stayed within 50 km over at least two generations and three people, then the farthest birthplace; then several countries; then the first gap.

## Presentation

`modules/places/origins-ui.js` owns the toolbar toggle, side panel, map legend, marker painting and line features. Origins reuses the Places map, its line layers (`setLines`, with per-feature opacity) and place markers (count badge, focus glyph, dimmed pins). `modules/places/map-colors.js` keeps the palette tones and Colour by that Journeys used to own. Origins is on only in the map view; the list view and selecting a place from the list turn it off. Search and filters keep applying to the list. The map selection in Origins is the Origins place, not the Places selection; Open in Places turns Origins off and selects the place.

## Removing Journeys

Journeys' model, UI, saved setups, strings, styles and tests are deleted. Nothing reads an older shape: per the repository rule, no migration is kept for `placeSavedJourneys`.

## Not included

Through time playback, the overview inset, and Origins on the person profile.
