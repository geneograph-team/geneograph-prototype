## Implementation

- [x] Link localized sample Place selections to the canonical Place (`placeTextMatches`, `resolvePlaceInputValue`) and remove legacy value translation from place and geocoder names (CR-050, CR-051).
- [x] Add per-segment sample search aliases and the localized placeholder-father label (CR-052, CR-053).
- [x] Move the sample provenance contract into `src/localization/sample-provenance.js`; load it after `localization/i18n.js`.
- [x] Thin `peopleText`, share `readPeopleFormControl`, and remove load-order `typeof` guards in migrated People owners.
- [x] Emit semantic Insights template and role keys; render canonical English with `lng: 'en'`; remove the English→key maps (CR-054).
- [x] Load the real i18next adapter and provenance in partial-load regression suites (`tests/shared/i18n-test-context.cjs`).
- [x] Run the maintained suite, catalog check, build and bundle syntax check.
- [x] Consolidate display owners: `personRecordLabel` (canonical) and `peopleDisplayPersonName` (localized) replace the Places, Insights, relationship-editor and seed person-label copies; `getPlaceEventDisplay` replaces `timelinePlaceLabel`; remove display-owner `typeof` guards and dead fallbacks.

## Verification

Checkpoint 1 founder QA passed 2026-12-08.

- [x] Founder QA (EN/RU): select and retype localized Whiskerfield places in Add/Edit Person, Burial and Baptism; confirm no new Place is created and edited names save as authored.
- [x] Founder QA (EN/RU): search People by partial Russian and English sample name parts; placeholder parent shows "Unknown father"/"Неизвестный отец".
- [x] Founder QA (EN/RU): Review Center findings, role labels, evidence and search in both languages; switching language does not change stored finding text.
- [ ] Founder QA (EN/RU): Tree settings person preview, Tree inspector hero and "View profile", Places filters/inspector person names, timeline and Notes/link-picker place labels, Review Center search.
