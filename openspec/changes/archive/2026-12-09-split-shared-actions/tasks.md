## Implementation

- [x] Split `shared-actions.js` at declaration boundaries into nine owner files. Update `src/index.html`.
- [x] Route the five tests that load or slice the former file through `tests/shared/shared-actions-files.cjs`.
- [x] Update the source map, code style, localization owner reference, stress-test removal guide and register locations.

## Verification

- [x] The concatenation equals the former file, ignoring headers and blank lines.
- [x] The only top-level statements are literals, same-file listeners, and calls to functions that load earlier.
- [x] The build and the full suite (88 checks) pass, including the global load contract.
- [x] In the browser, the former top-level functions checked are defined and no errors occurred. The project menu, Escape dismissal, the create, rename (with empty-name validation) and cover dialogs, and a toast were exercised.
