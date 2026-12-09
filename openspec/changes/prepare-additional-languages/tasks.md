## Implementation

- [x] Language configuration in `i18n.js`; generated language menu; website path; Diagnostics locale (`488fb5b`).
- [x] Catalog check for every configured language with `Intl.PluralRules` forms and partial languages; literal-key test over complete languages (`488fb5b`).
- [x] Ukrainian partial trial with Settings translated and empty catalogs elsewhere (`e1eff29`).
- [x] `i18nLanguage()`, `i18nLocale()` and `i18nIsFallbackLanguage()` in 38 places (`93fdb68`).
- [x] Genealogy date words through catalogs and `Intl`, canonical labels in code; Ukrainian date words; calendar grid label (`a0efdb6`).
- [x] Historical country names in `places:historicalCountries`, with Ukrainian (`ce41ff1`).
- [x] Localization architecture documentation.
- [ ] Greek board font: regenerate the Inter MSDF atlases with Greek (needs founder approval to download Inter 4.1 and msdf-bmfont-xml).

## Verification

- [x] A/B against the previous date code: 19,024 synthetic results (every type, calendar and part combination, EN and RU display, canonical labels, 85 typed inputs, 32 GEDCOM dates and 6 periods) are identical.
- [x] In the browser, 38,186 sample and stress-fixture dates give identical stored labels and EN/RU display before and after.
- [x] GEDCOM import golden (maintained checks plus the stress fixture, 483 recorded results) is byte-identical before and after.
- [x] New `tests/shared/test-genealogy-date-localization.cjs`; catalog check rejects a missing Ukrainian plural form and an extra key.
- [x] Every module opens in EN, RU and UK with no console errors or missing-key reports; Greek board text renders through the canvas text fallback.
- [x] Full suite passes.
- [ ] Founder browser QA.
