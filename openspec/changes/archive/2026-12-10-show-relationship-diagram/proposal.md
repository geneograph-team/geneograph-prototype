## Why

Labels from #742 and #743 say how each person is related to the default person, but not why. Issue #744 shows the route behind a relationship, between any two people, and every line when two people are related more than once.

## What Changes

- `kinshipLines` in `shared/relationships.js` finds every distinct line between two people: lines differ in the common ancestors at the top of a blood stretch (a couple counts once) or in a partner, step or guardian link. Each line has its relationship descriptor and its steps person by person. `projectRelationshipLines` in `shared/project-read-providers.js` reads them, puts the relationship the labels show first, keeps every blood line, and allows other lines at most one more link and two more steps than the closest.
- `modules/people/relationship-diagram.js` draws a line as an arch: the climb to the shared parents on the left, the descent to the second person on the right, partner and step links across as dashed arrows, each arrow naming who the next person is to the one before. A longer line captions each arch. Narrow containers show the same ordered list as a vertical chain.
- People › Relationships, under Review center, compares any two people with two person pickers and a swap. Person A starts as the default person. Several lines show as a numbered list beside the diagram.
- The relationship label under a name on the person card, profile header and tree inspector opens the diagram in a modal from the default person, with swap, a "Line 1 of N" switcher with an All lines list, and Open in Relationships. Clicking a card opens that person's profile.
- Russian calls the default person «Основной человек» everywhere (separate commit).

## Decisions

Founder choices on 2026-12-10: MyHeritage-style arch, line switcher with a list, two pickers with swap, a modal with no edit or print, card clicks open the profile, lines distinct by common ancestors or links (at most 10), «Основной человек».

## Impact

People navigation and view, person card and profile header, Family Tree inspector. Records are unchanged.
