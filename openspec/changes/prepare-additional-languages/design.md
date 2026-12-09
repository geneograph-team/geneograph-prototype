## Decisions

- **Configuration lives in `i18n.js`.** The catalog check already runs `i18n.js` in a VM, so it reads the same frozen array the app uses. No separate JSON file or build step.
- **English stays the source.** Catalogs are validated against English. A complete language must have every English key; a partial one a subset. Missing keys always fall back to English.
- **Canonical date labels stay in code.** `genealogyDateDisplay(value)` and `dateLabelFromParts(...)` without a language build the English label records store, independent of catalogs, so a Fink edit cannot change saved data. With a language they build display text.
- **English display months keep the canonical abbreviations.** `Intl` English forms differ (`Sept` in en-GB), so English uses the code table; other languages use `Intl.DateTimeFormat` month names in the form used with a day or standalone. Russian `Intl` long forms match the previous table exactly.
- **Parsing is language-independent.** The parser accepts the canonical English words, GEDCOM month codes and every configured language's words and `Intl` month names, trying the interface language first when names clash. GEDCOM import maps its own keywords and is unaffected.
- **Board canvas scripts.** Board text outside the Inter MSDF atlases (Latin, Cyrillic) already falls back to canvas text, so Greek renders. The founder accepted this fallback for the prototype on 2026-12-09: the atlases are not regenerated. A script outside the atlases (Greek, Hebrew, CJK and others) renders in the fallback system font, which may differ in weight and spacing from neighbouring board text.

## Compatibility

- EN and RU output is unchanged except three deliberate fixes: Archive file dates in English use the app's en-GB format, the date editor's compact month select in Russian uses `Intl` abbreviations (`март`, `июнь`, `июль` instead of `мар.`, `июн.`, `июл.`), and the calendar grid names its month in the interface language instead of English.
- The parser accepts a superset of the previous input (for example `число 14, 1900`, `calculated: 1900`, `1900 AD`, Ukrainian words).
