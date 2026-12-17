## Why

Founder QA on 17 Dec 2026 found that People › Relationships always showed the closest relationship, even with another line selected, and its line switcher and All lines stacked on narrower pages (#1007).

## What Changes

- **Label follows the line.** The Relationships view and the relationship modal name the selected line's relationship and change with Previous, Next and All lines.
- **Header layout.** The relationship on the left, the two people and swap in the center, the line switcher and All lines on the right. The label gets smaller as the page narrows. Narrower pages put the people on a second row, and phone widths stack the relationship, the line controls and the people.
- **Line controls.** The switcher and All lines sit side by side at the same width and height everywhere, never stacked.

## Decisions

Founder decisions (17 Dec 2026): the modal label follows the selected line too; its header layout is unchanged.

## Impact

People relationship view and modal (`relationship-diagram.js`, `relationship-diagram.css`). No record or translation changes.
