## Context

Each opener declared its state, rendered markup, looked up elements and bound listeners inside one function. Inner closures shared every local.

## Decisions

- **One context object per opener.** The opener creates a named object (`picker`, `menu`, `placeModal`, `folderDialog`, `addPhotos`, `itemMenu`). Each helper destructures the names it reads and adds the names that later helpers need with `Object.assign`. This keeps the original declaration order and closures without long parameter lists.
- **State object instead of `let`s.** Reassigned locals become properties of one object, so helpers share the same values.
- **Render closures hoisted.** The route menu's `renderPopover` and the Add photos `renderDialog` and `bindDialog` closures become top-level `renderPlacesRouteMenu`, `renderAddPhotosModal` and `bindAddPhotosModal`. Template-literal text keeps its exact whitespace.
- **Long handlers named.** The Geneograph place submit and the archive item action handlers move to `submitGeneographPlacePicker` and `runArchiveItemAction`, so every `bind*` helper stays under 150 lines.

## Risks

A helper that reads a name it did not destructure would throw at runtime. A static check compared every new helper's free names with the former opener's locals, and the browser A/B comparison exercised each dialog.
