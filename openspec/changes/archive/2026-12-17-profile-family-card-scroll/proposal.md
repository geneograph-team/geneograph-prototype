## Why

The #1001 fix let the profile's Family card grow with the page. A long family list then stretched the top row and left empty space under the Profile card. The founder prefers the earlier layout.

## What Changes

- The Profile card sets the height of the profile's top row on wide layouts; the Family card fills that height and scrolls its own list when it is longer.
- Narrower layouts, where Family sits below Profile, are unchanged.

## Decisions

Founder (17 Dec 2026): undo the #1001 Family card change and record the inner scroll as correct and intended.

## Impact

`modules/people/profile.css`.
