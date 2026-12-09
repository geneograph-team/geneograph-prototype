## Implementation

- [x] Language configuration in `i18n.js`; generated language menu; website path; Diagnostics locale (`488fb5b`).
- [x] Catalog check for every configured language with `Intl.PluralRules` forms and partial languages; literal-key test over complete languages (`488fb5b`).
- [x] Ukrainian partial trial with Settings translated and empty catalogs elsewhere (`e1eff29`).
- [x] `i18nLanguage()`, `i18nLocale()` and `i18nIsFallbackLanguage()` in 38 places (`93fdb68`).
- [x] Genealogy date words through catalogs and `Intl`, canonical labels in code; Ukrainian date words; calendar grid label (`a0efdb6`).
- [x] Historical country names in `places:historicalCountries`, with Ukrainian (`ce41ff1`).
- [x] Localization architecture documentation.
- [x] Julian/Gregorian convert button beside the Calendar dropdown in Date details, with EN/RU/UK labels (requested by the founder during #726).
- [x] Greek board text: renders through the canvas text fallback; the founder accepted the fallback font as a prototype limitation (2026-12-09), so the MSDF atlases are not regenerated.

## Verification

- [x] A/B against the previous date code: 19,024 synthetic results (every type, calendar and part combination, EN and RU display, canonical labels, 85 typed inputs, 32 GEDCOM dates and 6 periods) are identical.
- [x] In the browser, 38,186 sample and stress-fixture dates give identical stored labels and EN/RU display before and after.
- [x] GEDCOM import golden (maintained checks plus the stress fixture, 483 recorded results) is byte-identical before and after.
- [x] New `tests/shared/test-genealogy-date-localization.cjs`; catalog check rejects a missing Ukrainian plural form and an extra key.
- [x] Every module opens in EN, RU and UK with no console errors or missing-key reports; Greek board text renders through the canvas text fallback.
- [x] Full suite passes.
- [x] Founder browser QA (passed and accepted 2026-12-09).
