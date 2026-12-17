## Why

People need one calm place for quick facts, links and memories about a person (#878). Linked notes suit long research and stories, and are too heavy for a line or a web address.

## What Changes

- **Biography on the person.** One optional rich-text field per person, without a title. It follows the person's current name and is removed with the person.
- **Profile card** above Connected records showing the whole text, or one line and a Write action when empty.
- **Person panel section** directly above Timeline, with the same text and editor.
- **Edit in place.** Notes formatting, Undo and Redo, saving while typing, a Saved label and Done. Pasted web addresses become links. The editor sits flat on its card.
- **Notes filter.** Record type lists Notes only (default), Biographies only, or both.
- **GEDCOM import.** Every imported note stays a Note, also when it is written on a person or holds only a link. People write biographies in GeneoGraph.

## Decisions

Founder decisions (13 Dec 2026): a field on the person rather than a special note; no conversion between the two; no People filter; biographies stay out of Notes until the filter asks for them. They cannot be starred, archived, put in collections, bulk-selected, linked from other records or placed on canvas, and never count as notes. The profile editor must not read as a card inside a card. The same day, after trying it: clicking away closes the editor, the controls take one line with the rest behind More, and GEDCOM notes stay Notes, with no conversion to biographies or Sources, after reviewing real notes.

## Impact

Person record, validation and sample data; Profile, person panel and Notes; shared rich-text helpers; GEDCOM note mapping; English and Russian strings. Addresses pasted into Notes or imported with them become links too.
