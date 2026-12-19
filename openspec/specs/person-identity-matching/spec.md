# Person identity matching

## Purpose

Define the shared rules that compare two person records, or a typed draft and
a record, to decide whether they may be the same person. Add person possible
matches, Review Center potential duplicates and the board → Family Tree
review apply these rules with their own policy; they never change records.

## Requirements

### Requirement: Shared name comparison
Names SHALL be compared after Unicode NFKC normalization, lower case, trimmed
and single-spaced, with accents folded (Zoë = Zoe) and ё folded into е. й SHALL
stay distinct from и. A comparison SHALL grade as exact, near (one edit when
the shorter name has 4 or 5 letters, two edits from 6), or none. Names of two
or three letters SHALL match only exactly. No transliteration SHALL apply.

#### Scenario: Accents and ё
- **WHEN** Zoë is compared with Zoe, or Фёдор with Федор
- **THEN** each pair SHALL grade as exact

#### Scenario: Spelling difference by length
- **WHEN** Silvr is compared with Silver, and Silvy with Silver
- **THEN** Silvr SHALL grade as near, and Silvy (two edits, five letters)
  SHALL grade as none

#### Scenario: Two scripts
- **WHEN** Опал is compared with Opal
- **THEN** they SHALL NOT match; names in two scripts SHALL match only through
  a name shown in the current language, such as a translated sample person

#### Scenario: Short names
- **WHEN** a draft holds Ян Ли and a record Ян Ли
- **THEN** both names SHALL grade as exact, and Ян SHALL NOT match Яна

### Requirement: Placeholder names are not names
Unknown, Unnamed, Unknown father, Unknown mother, Неизвестно, Неизвестный and
Неизвестная, in any letter case, and single letters SHALL count as no name.

#### Scenario: Unknown father
- **WHEN** a record's first name is Unknown father
- **THEN** that first name SHALL NOT match any typed name

### Requirement: Name parts of a person
A person's given names SHALL be the first name and the first word of each
alternative name; later given names SHALL be the middle name, the rest of a
compound first name and the middle words of alternative names; surnames SHALL
be the last name, the maiden name and the last word of each alternative name,
with last and maiden interchangeable. Each part SHALL also include the name
shown in the current language.

#### Scenario: Alternative name
- **WHEN** Maria Ivanova records the alternative name Mary Smith
- **THEN** Mary SHALL be one of her given names and Smith one of her surnames

### Requirement: Shared date comparison
Two structured dates SHALL grade as same day (both exact and naming the same
civil day across Julian and Gregorian, or the same day and month when a year is
missing), compatible (they can be the same and no recorded part differs),
close (within five years), conflict (more than five years apart) or unknown
(either side has no date). About SHALL count five years either way; a missing
date or part SHALL never conflict.

#### Scenario: Julian and Gregorian
- **WHEN** 5 Oct 1582 (Julian) is compared with 15 Oct 1582 (Gregorian)
- **THEN** the dates SHALL be the same day

#### Scenario: Five years apart
- **WHEN** 1850 is compared with 1853, with 1858 and with About 1853
- **THEN** they SHALL grade as close, conflict and compatible

### Requirement: Shared place comparison
Two events SHALL share a place when both link the same saved Place, when two
saved Places share a full name or alternative name, or when unlinked text
equals the other's name or its first part.

#### Scenario: Same short name, different places
- **WHEN** one person was born in Pawford, England and the other in Pawford,
  France, both saved Places
- **THEN** the birthplaces SHALL NOT agree

#### Scenario: Unlinked text
- **WHEN** one birthplace is the text Pawford and the other the saved Place
  Pawford, England
- **THEN** the birthplaces SHALL agree

### Requirement: Gender and living status
A recorded male and a recorded female SHALL conflict. One record Living and
the other Deceased SHALL be a mismatch that lowers a ranking rather than a
conflict, because living status is often missing or out of date.

#### Scenario: Different gender
- **WHEN** a male and a female record are compared
- **THEN** they SHALL NOT be treated as the same person

### Requirement: Potential duplicate people in Review Center
Review Center SHALL report two saved people as potential duplicates only when
their given names and surnames each match exactly or nearly and something
besides the name corroborates. A date or gender conflict SHALL exclude the
pair; a different living status SHALL NOT. The given name SHALL be the first
word of the first-name field, so a patronymic or middle name stored there is
compared as a patronymic or middle name. A pair SHALL also be excluded when
both people have a patronymic or middle name and these do not match (an
initial matches a name with that letter), when their dates cannot fit one
life, when they were born on two separate days, when they are recorded with
different parents, or when a seniority suffix tells them apart.

#### Scenario: Corroboration
- **WHEN** two people's names match
- **THEN** a same-day or compatible birth or death date, or a shared recorded
  parent, SHALL be enough; otherwise a shared partner and a shared place, or
  exact names and one of those, SHALL be required

#### Scenario: One surname missing
- **WHEN** one of the two people has no surname
- **THEN** the pair SHALL be reported only when the given name is exact and
  the births agree

#### Scenario: Parent and child
- **WHEN** the two people are recorded as parent and child
- **THEN** they SHALL be reported only when their births agree

#### Scenario: Same year, different days
- **WHEN** two people with similar names were born on 16 Feb 1862 and 15 Aug
  1862, with nothing else in common
- **THEN** Review Center SHALL NOT report them

#### Scenario: Same birth date
- **WHEN** Mary Smith and Mary Smyth were both born on 3 Mar 1850
- **THEN** Review Center SHALL report them as potential duplicates

#### Scenario: Different given names with one patronymic
- **WHEN** Мария Ивановна and Дарья Ивановна Мурлыкина, both stored with the
  patronymic in the first-name field, have the same parents
- **THEN** Review Center SHALL NOT report them

#### Scenario: Dates that cannot fit one life
- **WHEN** one person was born in 1881 and the other died in 2020, or one
  died before the other was born
- **THEN** Review Center SHALL NOT report them

#### Scenario: Two separate births
- **WHEN** both people have complete exact birth dates that differ in two or
  more of day, month and year
- **THEN** Review Center SHALL NOT report them; a single differing part MAY
  be a typing slip and SHALL NOT exclude the pair

#### Scenario: Namesake siblings
- **WHEN** two people share a recorded parent and their birth years are two
  or more years apart, and their births are not the same day and month
- **THEN** Review Center SHALL treat them as siblings and SHALL NOT report
  them

#### Scenario: Different parents
- **WHEN** both people have a recorded father, or both a recorded mother, and
  no two of those parents are the same record or have names that could
  belong to one person
- **THEN** Review Center SHALL NOT report them

#### Scenario: Common place
- **WHEN** the only corroboration is a birth or death place shared by at
  least 1% of the project's people and at least 20 of them
- **THEN** Review Center SHALL NOT report them

#### Scenario: Seniority suffix
- **WHEN** the two people have different seniority suffixes (Мл., Ст.,
  младший, старший, мол., молодший, Jr., Sr., Junior, Senior, I to IV), or
  only one has one
- **THEN** Review Center SHALL NOT report them; other suffixes SHALL NOT
  affect the pair
