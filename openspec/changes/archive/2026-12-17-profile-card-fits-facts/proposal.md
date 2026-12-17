## Why

The Profile card had a fixed 450 px height. With every fact filled in, such as a deceased person with death and burial details, its boxes were cut off at the bottom and Additional information could not be seen.

## What Changes

- The Profile card is at least 450 px tall and grows to fit the open tab, so no fact is cut off.
- Only the open tab takes space; the Family card still matches the Profile card's height and scrolls its own list.

## Decisions

Founder (17 Dec 2026): facts in the Profile card must not be clipped; the Family card keeps its inner scroll.

## Impact

`modules/people/profile.css`.
