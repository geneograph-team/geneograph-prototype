## Why

Journeys answer "where did this person go", which few genealogy users ask and which needs well dated events to be readable. The question people bring to a family map is "where do I come from". Comparable products answer it with an ancestor birthplace map (Ancestry's "Where your ancestors were born", MyHeritage's PedigreeMap, Gramps' family lines map). Geneograph has the data for it already: recorded parentage plus birth or baptism places.

## What Changes

- **Origins mode on the Places map.** A Places / Origins switch in the Places toolbar. Origins shows one person's ancestors by birthplace (birth, else baptism, mapped places winning), with a line from each parent's birthplace to their child's, ending at the starting person.
- **Starting person.** Origins starts from the Family Tree focus person; Change picks another person, and "Use the tree's person" returns to the focus.
- **Generations.** One to the deepest recorded generation (capped at ten), four by default.
- **Family lines.** Each grandparent's line has its own colour from the shared 16-slot graph palette; parents' lines are neutral. Selecting a family line shows it alone and dims the rest.
- **Honest gaps.** An ancestor without a mapped birthplace is skipped and the line through them is dashed. Parent and child born in the same place draw no line. Parentage is never inferred; pedigree collapse keeps every recorded link.
- **Panel.** The side panel shows the starting person, generation pills, up to three highlights worked out from places and years (all born nearby, a line that stayed local, the farthest birthplace, several countries, a gap), the family lines, birth countries per generation, and how many ancestors have no birthplace on the map.
- **Pins.** One pin per birthplace with a count of ancestors born there; the starting person's pin is marked. Selecting a pin lists who was born there, with Open in Places.
- Journeys stay as they are in Places mode; the Journeys action is hidden in Origins.

## Decisions

Founder (15 Dec 2026): build Origins first, from the "Rethinking Journeys" review and the Origins mockup. "Through time" playback and the overview inset from the mockup are not in this change.

## Impact

Places toolbar, map markers and line layers (lines gain an opacity), Places side panel, session state (`placesMapMode`, `placesOriginsViews`, cleared on project delete), English and Russian strings (Ukrainian Places stays partial), and a project read-model entry `places:origins`. No record or data contract change.
