## Why

Issue #876: a place on the canvas could only point to a project place or hold a name. Its details could not be edited on the canvas, and a change in Places silently changed every canvas.

## What Changes

- A place card owns its name, alternative names, point and approximate radius, linked or canvas-only. `fallbackName` is removed from the stored record; only `.ggboard` files keep it, to recognise the place on import.
- Edit place (inspector, context menu and double-click on an unlocked card) edits the card's own details in one Undo step.
- A linked card that differs from its place shows a "Differs from Places" row in the inspector. The mark on the card follows the link indicator setting (`canvas-link-indicators`). Nothing is copied automatically.
- Sync with Places (inspector row and context menu) lists only the differing fields with both values. The user picks a direction for each field and applies them together; Cancel changes nothing, and a review that is out of date is refreshed instead of applied. One Undo step restores both records and is skipped, with a message, if the place changed in Places since.
- Link to a place, Change linked place, Open in Places and Make canvas-only stay. Linking a canvas-only card, or relinking a card that differs, keeps the card's data and shows it as different.
- Merging places moves the link only; deleting a place leaves canvas-only cards with their own details.
- The icon, gap and name of a place card scale together with the font size and stay centered (#877). Automatic cards grow with the text, cards of a manual size shrink their content to fit, and exports draw the same size. Show icon hides the icon for one or several selected cards.

## Decisions

Defaults accepted by the founder on 13 Dec 2026: marker colour and icon stay in Places, the card shows the short place name as Places does, and no direction is preselected in the review.

## Impact

Geneograph place records, validation, board files, scene and Pixi cards, inspector, context menu, place picker, history; the shared place writer in the Places editor; the sample board opens with details from its linked place.
