## Why

Albums photos and Archive images open in one tagging window today, but it cannot move between images, starts every drag as a new face area, has no room for what an image says, and leaves a newly created person unconnected (#909). The founder asked for one shared viewer built from the approved mockup.

## What Changes

- **One viewer for Albums and Archive images** (`shared/media-viewer.js`, `shared/media-viewer.css`). Albums and Archive pass items that keep their own saving rules; the old tagging window and its styles are removed.
- **Browsing.** Previous and next, a counter and a filmstrip go through the photos or images the module shows now, with its filters and sort. Arrow keys move between images.
- **Pan first.** Dragging moves the image; the wheel, pinch and zoom buttons zoom; Fit and Fit width reset it. Tag person turns on drawing only on request.
- **People tab.** A full-width Tag person button above the list, people grouped by Marked area and No area, a Not linked badge for people with no relationships, and a more actions menu on each row (mark or edit area, clear area, profile photo for Albums, link to a relative, open profile, remove tag). No count on the tab and no selected-person preview.
- **Who is this.** After drawing an area or choosing Tag person: a full-height search, a full-width Create new person button above the results, then the ranked people.
- **Create new person beside the image.** The shared Add person fields (gender and status as dropdowns) and possible matches in the side panel, with the marked area shown. Create and tag tags the new person in the area.
- **Link to the family right away.** Step 2 of 2 says the person was created and is not connected yet, then asks "{person} is the [relationship dropdown] of [person]". People on the image come first, then search. The Connect relative choices (kind, parents, partner's children, warnings) and rules are reused. Skip leaves the Not linked badge; the row menu offers the step again later.
- **Description and Transcript tab.** Albums edits the photo description (the caption). Archive edits a new optional `transcript` text field; the short description stays in file details. The text saves itself as the user types, like a note, and Copy copies it.

## Decisions

Founder (17 Dec 2026): one shared modal for Albums and Archive images; Pan is the primary action and tagging starts on request; create person option B (Add person fields in the side panel while the image stays visible); Albums uses Description and Archive a separate Transcript field; previous and next follow the current list; a new person is offered linking at once as part of the flow; Tag person and Create new person stay full width above the lists; relationship and gender are dropdowns, search has a proper height, the selected-person preview is removed in favour of a row menu.

## Impact

`shared/media-viewer.*`, Albums `photo-actions.js` and Archive `archive-documents.js` adapters, the shared Connect relative options (`renderConnectPersonOptions`) and Add person recording (`recordAddedPerson`), validation and the data contract for `archiveFiles.transcript`, Archive search, the product tour target, and English and Russian strings. Removed: the previous tagging window code, `albums/tagging-dialogs.css` and its Albums and Archive styles, and the `albums:lightbox` strings.
