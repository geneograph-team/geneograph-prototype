## Why

The Slice 3.3 People migration (#309, #555) left four boundary defects and several parallel translation paths. Before Slice 3.4, the sample-provenance contract needs one owner, People and Insights need direct semantic keys, and localized sample values need to resolve to canonical records rather than create new ones.

## Scope

- Selecting or retyping a localized built-in sample Place name links the existing canonical Place; it never creates a duplicate. Place comboboxes and geocoder results no longer pass names through the legacy value translator.
- Person search adds identity-checked sample aliases per name part, and the placeholder parent label is localized from its explicit role rather than from name text.
- `src/localization/sample-provenance.js` owns the built-in sample provenance contract (seed originals, authoritative ownership, localized field sessions, Notes rich-text helpers), separate from the legacy translation engine in `runtime.js`.
- People form fields share one control reader; `peopleText` is a thin `i18nT('people:…')` wrapper.
- Project Insights findings carry semantic catalog keys. Stored summaries, evidence and the English search text render those keys in English, so canonical scan output is independent of the UI language.
- Correct the sample-seed startup scenario: the build is served over HTTP(S); direct `file://` opening is unsupported.

## Non-goals

No canonical data, import/export or persistence change. No legacy `RU_UI`/`RU_DATA` removal beyond callers migrated here. Shared person/place display owners and Slice 3.4 follow separately.
