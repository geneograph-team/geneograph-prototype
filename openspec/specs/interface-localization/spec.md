# interface-localization Specification

## Purpose
Defines how interface languages are configured, how partial translations fall back to English, and how genealogy date words and historical country names are localized without changing canonical stored values.

## Requirements

### Requirement: Configured interface languages

Interface languages SHALL be defined in one configuration listing each language's code, own name, `Intl` locale, website path and whether its translation is complete. The language menu, the help website link, Diagnostics and the catalog check SHALL read it. Adding a language SHALL need only its catalogs, a configuration entry and the Fink locale.

#### Scenario: Choose a language

- **WHEN** a user opens Settings > General
- **THEN** the language menu lists every configured language by its own name
- **AND** a partial language is labelled as a partial translation in the interface language

#### Scenario: Validate catalogs

- **WHEN** the catalog check runs
- **THEN** every configured language has a catalog folder and Fink locale
- **AND** a complete language has every English key, a partial one only English keys
- **AND** plurals have the forms `Intl.PluralRules` gives for that language and placeholders match English

### Requirement: English fallback and missing-localization diagnostics

A missing translation SHALL show the English text, or the key when English lacks it too. Each missing key SHALL be reported once per language with a console warning and counted in Settings > Diagnostics, except English filling a partial language's gaps.

#### Scenario: Use a partial language

- **WHEN** a user selects a partial language
- **THEN** untranslated text appears in English without missing-key warnings

#### Scenario: Look up a missing key

- **WHEN** the app looks up a key no catalog has, or one a complete language lacks
- **THEN** the console warns once for that key and language and Diagnostics counts it

### Requirement: Localized name title and suffix suggestions

The name prefix and suffix fields SHALL suggest common titles and suffixes in the interface language. Generation numerals and PhD SHALL stay the same in every language. Stored, typed and imported values SHALL never be translated or rewritten.

#### Scenario: Choose a suggested title

- **WHEN** a user opens the prefix or suffix field in Russian
- **THEN** it suggests `д-р`, `проф.`, `преподобный`, `сэр`, `леди` and `капитан`, or `мл.`, `ст.`, `II`, `III`, `IV` and `PhD`
- **AND** the chosen suggestion is saved as shown and stays the same after switching the language
- **AND** any other text can still be typed, and a saved `Dr.` or `Jr.` shows as stored

### Requirement: Full grammatical gender forms

Text about one person in a language with gendered forms SHALL use the full form for that person's recorded gender. For an unknown gender it SHALL NOT guess from the name: living status SHALL use the male form and other text SHALL use neutral wording. A shortened form is allowed only for «Супруг(а)», when the gender is unknown or the label covers both.

#### Scenario: Show a deceased person in Russian

- **WHEN** a deceased person's status is shown in Russian
- **THEN** it reads «Умер» for a man and «Умерла» for a woman
- **AND** it reads «Умер» when the gender is unknown

#### Scenario: Change the gender in a person window

- **WHEN** the user picks another gender while editing or adding a person
- **THEN** the living status and its choices show that gender's words, such as «Жива» and «Умерла»

### Requirement: Canonical and localized genealogy dates

Stored date labels SHALL stay canonical English whatever the interface language or catalog text. Displayed dates SHALL use the interface language's catalog words and month names. Typed dates SHALL parse in any configured language, and GEDCOM month codes and the canonical English forms SHALL always parse.

#### Scenario: Enter a date in another language

- **WHEN** a user types `около 14 февраля 1915 г.` or `близько 14 лютого 1915 р.`
- **THEN** the date stores type About, 14 February 1915 and the label `About 14 Feb 1915`
- **AND** it displays as `Около 14 февраля 1915` in Russian and `Близько 14 лютого 1915` in Ukrainian

#### Scenario: Type a short date

- **WHEN** a user types `ок. 1915`, `~1915`, `1915 г.` or `14 фев 1915` in any date field
- **THEN** the date is accepted, and the date type beside the field changes to the one that was typed
- **AND** a number that may be a day or a year offers both, and the chosen one is inserted in the interface language

#### Scenario: Convert a date between calendars

- **WHEN** a user opens Date details for 14 February 1918 (Gregorian) and presses the convert button beside the Calendar dropdown
- **THEN** the parts become 1 February 1918 and the dropdown switches to Julian
- **AND** a range converts both full ends, and a date without a day, month or year stays unchanged with a message that conversion needs a full date
- **AND** choosing a calendar in the dropdown alone keeps the entered parts

#### Scenario: Import GEDCOM dates

- **WHEN** a GEDCOM file with qualified, Julian, period and Russian-language dates is imported
- **THEN** the mapped dates, types, calendars, original text and warnings do not depend on the interface language or catalog words
