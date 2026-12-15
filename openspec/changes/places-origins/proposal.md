## Why

Journeys answer "where did this person go", which few genealogy users ask and which needs well dated events to be readable. The question people bring to a family map is "where do I come from". Comparable products answer it with an ancestor birthplace map (Ancestry's "Where your ancestors were born", MyHeritage's PedigreeMap, Gramps' family lines map). Geneograph has the data for it already: recorded parentage plus birth or baptism places.

## What Changes

- **Journeys are removed.** The Journeys button, modal, map panel, stop badges and saved journeys (`placeSavedJourneys`) go; Origins takes the toolbar slot. The unarchived `places-journeys` change is withdrawn; its place marker colour and style requirement moves here, since marker styles and Colour by stay.
- **Origins toggle on the Places map.** An Origins on/off button in the Places toolbar, where Journeys was. The rest of the toolbar stays; only the map content and side panel change. Origins shows one person's ancestors by birthplace (birth, else baptism, mapped places winning), with a line from each parent's birthplace to their child's, ending at the starting person.
- **Starting person.** Origins starts from the Family Tree focus person; Change picks another person, and "Use the tree's person" returns to the focus.
- **Generations.** One to the deepest recorded generation (capped at ten), four by default.
- **Family lines.** Each grandparent's line has its own colour from the shared 16-slot graph palette; parents' lines are neutral. Selecting a family line shows it alone and dims the rest.
- **Honest gaps.** An ancestor without a mapped birthplace is skipped and the line through them is dashed. Parent and child born in the same place draw no line. Parentage is never inferred; pedigree collapse keeps every recorded link.
- **Panel.** A short side panel: the starting person with Change, a generations stepper with how many ancestors are on the map, one highlight worked out from birthplaces (all born in one place or nearby, a line that stayed local, the farthest birthplace, several countries), and the family lines. The map legend explains pins, lines and dashed gaps.
- **Pins.** One pin per birthplace with a count of ancestors born there; the starting person's pin is marked. Selecting a pin lists who was born there, with Open in Places.
- **Profile entry point.** Show origins on map on a person's profile replaces Show journey on map.

## Decisions

Founder (15 Dec 2026): build Origins first, from the "Rethinking Journeys" review and the Origins mockup. "Through time" playback and the overview inset from the mockup are not in this change. After a first look the same day: remove Journeys, make Origins an on/off mode like Journeys was rather than a Places / Origins switch, keep the toolbar, and cut the side panel's text.

## Impact

Places toolbar, map markers, legend and line layers, Places side panel, People profile, product tour step, session state (`placesOriginsShown`, `placesOriginsViews`, cleared on project delete; `placesJourneyViews` removed), English and Russian strings (Ukrainian Places stays partial), project read-model entries `places:origins` and `places:events-by-person` (replacing the journey entries), and the data contract: `placeSavedJourneys` is removed from projects, validation and sample data.
