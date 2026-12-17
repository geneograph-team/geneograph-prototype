## Why

The canvas toolbar cut labels to "Pl…" between 1320 and about 1460 px (wider in Russian) once Sync was added, kept Sync's label when every other tool lost its own, moved every tool 84 px whenever the active mode changed, left 380–470 px empty on laptops, mixed four button styles and changed how split tools behave below 900 px (#967).

## What Changes

- **Four steady groups.** History; modes (Select, Pan, Draw, Connect) as icons in one tray whose width never changes; objects that add project records (Person, Place, Image, Note); layout (Text, Panel, Shapes) as icons. Sync and Export stay on the right.
- **Note and Text split up.** "Notes & text" becomes Note (main places a sticky; the menu offers Sticky note and Existing note…). Text moves to the layout group.
- **One button style.** Tools are flat, with a hairline between a split tool's main part and its chevron and a thin divider between groups. Only the mode tray is filled, and only Sync and Export, which open dialogs, keep an outline.
- **Width fit.** Tools never shrink or truncate. When they do not fit, object labels drop together, then Sync and Export labels, then layout, Export, objects, Sync and history move into More, in that order. More lists them under the toolbar's group headings, Sync before Export, with the Sync count. The fit runs at every width.
- **Sync count** shows as a badge when Sync is an icon.
- **Same split tools at every width.** No narrow-screen variants: Connect keeps its menu, Shapes places the current shape, and the note tools stay one split.
- **Icons and tooltips.** A marquee Select icon, a freehand Draw icon (renamed from Pencil), a connector icon for Connect, and outline Person and Shapes icons. Every toolbar button has a tooltip naming its action.
- Removed: the unused compact, narrow and minimal toolbar densities and their CSS.

## Decisions

Founder decisions (16 Dec 2026): accepted the proposed toolbar from the #967 review; every button needs a tooltip; Select uses a dashed marquee icon.

## Impact

Geneograph toolbar markup, menus, width fit and styles; shared icons; English and Russian strings; product tour copy and styles; one focused test; design guide and source map.
