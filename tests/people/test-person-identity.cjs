// Shared identity rules: Review Center duplicates and board → Family Tree links.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../../src/shared/person-identity.js'), 'utf8');
const Identity = vm.runInNewContext(source + '\nPersonIdentity;');

const date = (year, month = null, day = null, type = 'Exact date') => ({
    state: 'known', dateType: type, calendar: 'Gregorian', first: { year, month, day }, second: null });
const none = { state: 'empty', first: {} };
const person = (first, last, birth = none, extra = {}) => ({ names: { first, last }, birth, death: none, ...extra });
const duplicate = (a, b, options) => Identity.duplicateVerdict(a, b, options);

// Names alone are never enough.
assert.equal(duplicate(person('Mary', 'Smith'), person('Mary', 'Smith')), null);
assert.ok(duplicate(person('Mary', 'Smith', date(1850, 3, 3)), person('Mary', 'Smyth', date(1850, 3, 3))));
assert.equal(duplicate(person('Mary', 'Smith', date(1850, 3, 3)), person('Mary', 'Smyth', date(1850, 3, 3))).exactNames, false);
// Same year, different recorded days: not matching births.
assert.equal(duplicate(person('Ann', 'Moss', date(1862, 2, 16)), person('Ann', 'Moss', date(1862, 8, 15))), null);
assert.ok(duplicate(person('Ann', 'Moss', date(1862)), person('Ann', 'Moss', date(1862, 8, 15))));
// Conflicts exclude a pair; living status does not.
assert.equal(duplicate(person('Ann', 'Moss', date(1850), { gender: 'female' }), person('Ann', 'Moss', date(1850), { gender: 'male' })), null);
assert.equal(duplicate(person('Ann', 'Moss', date(1850)), person('Ann', 'Moss', date(1858))), null);
assert.ok(duplicate(person('Ann', 'Moss', date(1850), { livingStatus: 'Living' }), person('Ann', 'Moss', date(1850), { livingStatus: 'Deceased' })));
// A parent and child need agreeing births; a shared parent corroborates.
assert.equal(duplicate(person('Ann', 'Moss'), person('Ann', 'Moss'), { parentAndChild: true, sharedParent: true }), null);
assert.ok(duplicate(person('Ann', 'Moss'), person('Ann', 'Moss'), { sharedParent: true }));
// Exact names and one supporting signal; one missing surname needs agreeing births.
assert.ok(duplicate(person('Ann', 'Moss'), person('Ann', 'Moss'), { sharedPartner: true }));
assert.equal(duplicate(person('Ann', 'Mos'), person('Ann', 'Moss'), { sharedPartner: true }), null);
assert.ok(duplicate(person('Ann', '', date(1850)), person('Ann', 'Moss', date(1850))));
assert.equal(duplicate(person('Ann', ''), person('Ann', 'Moss'), { sharedPartner: true }), null);
// No transliteration.
assert.equal(duplicate(person('Опал', 'Велветпоу', date(1850, 1, 1)), person('Opal', 'Velvetpaw', date(1850, 1, 1))), null);
// A patronymic kept in the first-name field is not part of the given name.
assert.equal(duplicate(person('Мария Ивановна', 'Мурлыкина'), person('Дарья Ивановна', 'Мурлыкина'), { sharedParent: true }), null);
assert.equal(duplicate(person('Марина Павловна', 'Усатова'), person('Мария Павловна', 'Усатова'), { sharedParent: true }), null);
assert.ok(duplicate(person('Мария Ивановна', 'Мурлыкина'), person('Мария Ивановна', 'Мурлыкина'), { sharedParent: true }));
assert.equal(duplicate(person('Неизвестно Прокофьевна', 'Пушистова'), person('Неизвестно Прокофьевна', 'Пушистова'), { sharedParent: true }), null);
// Patronymics and middle names must agree when both have one; an initial agrees.
assert.equal(duplicate(person('Иван Петрович', 'Лапкин'), person('Иван Павлович', 'Лапкин'), { sharedParent: true }), null);
assert.ok(duplicate(person('Иван', 'Лапкин', none, { names: { first: 'Иван', middle: 'Петрович', last: 'Лапкин' } }),
    person('Иван Петрович', 'Лапкин'), { sharedParent: true }));
assert.ok(duplicate(person('John J.', 'Ward'), person('John James', 'Ward'), { sharedParent: true }));
assert.ok(duplicate(person('Иван Петрович', 'Лапкин'), person('Иван', 'Лапкин'), { sharedParent: true }));
// Both records must fit one life of at most 110 years.
assert.equal(duplicate(person('Василий', 'Хвостов', date(1881, 3, 5)), person('Василий', 'Хвостов', none, { death: date(2020) }), { sharedPartner: true }), null);
assert.equal(duplicate(person('Иван', 'Когтев', date(1911, 4, 7)), person('Иван', 'Когтев', none, { death: date(1910, 5, 20) }), { sharedPartner: true }), null);
assert.ok(duplicate(person('Иван', 'Когтев', date(1909)), person('Иван', 'Когтев', none, { death: date(2000) }), { sharedPartner: true }));
// Two complete birth dates differing in two parts are two births; one differing part can be a slip.
assert.equal(duplicate(person('Петр', 'Мяукин', date(1862, 4, 12)), person('Петр', 'Мяукин', date(1864, 4, 25)), { sharedParent: true }), null);
assert.ok(duplicate(person('Петр', 'Мяукин', date(1862, 4, 12)), person('Петр', 'Мяукин', date(1862, 4, 21)), { sharedParent: true }));
// Children of one parent born two or more years apart are namesake siblings, unless day and month match.
assert.equal(duplicate(person('Анастасия', 'Царапкина', date(1840)), person('Анастасия', 'Царапкина', date(1842)), { sharedParent: true }), null);
assert.ok(duplicate(person('Анастасия', 'Царапкина', date(1840)), person('Анастасия', 'Царапкина', date(1841)), { sharedParent: true }));
assert.ok(duplicate(person('Анна', 'Шерсткина', date(1852, 7, 7)), person('Анна', 'Шерсткина', date(1857, 7, 7)), { sharedParent: true }));
// Different recorded parents in the same role rule a pair out; namesakes of one parent do not.
const parent = (id, first, last, gender) => ({ id, names: { first, last }, gender, birth: none, death: none });
const fatherA = parent('f1', 'Андрей Никифорович', 'Бархатов', 'male');
const fatherB = parent('f2', 'Андрей Николаевич', 'Бархатов', 'male');
const fatherC = parent('f3', 'Андрей', 'Бархатов', 'male');
const anna = () => person('Анна Андреевна', 'Бархатова', date(1846));
assert.equal(duplicate(anna(), person('Анна Андреевна', 'Бархатова', date(1846)), { leftParents: [fatherA], rightParents: [fatherB] }), null);
assert.ok(duplicate(anna(), person('Анна Андреевна', 'Бархатова', date(1846)), { leftParents: [fatherA], rightParents: [fatherC] }));
assert.ok(duplicate(anna(), person('Анна Андреевна', 'Бархатова', date(1846)),
    { leftParents: [fatherA], rightParents: [parent('m1', 'Мария', 'Бархатова', 'female')] }));
// A place shared by many people does not corroborate on its own.
const born = place => ({ ...none, state: 'empty', placeText: place });
assert.ok(duplicate(person('Анна', 'Клубкина', born('Кошкино')), person('Анна', 'Клубкина', born('Кошкино'))));
assert.equal(duplicate(person('Анна', 'Клубкина', born('Кошкино')), person('Анна', 'Клубкина', born('Кошкино')),
    { commonPlace: event => event?.placeText === 'Кошкино' }), null);
// A seniority suffix tells namesakes apart; other suffixes do not.
const suffixed = (suffix, birth = date(1690)) => person('Наталья Борисовна', 'Полосатова', birth, { names: { first: 'Наталья Борисовна', last: 'Полосатова', suffix } });
assert.equal(duplicate(suffixed(''), suffixed('Мл.'), { sharedParent: true }), null);
assert.equal(duplicate(suffixed('Jr.'), suffixed('Sr.'), { sharedParent: true }), null);
assert.equal(duplicate(suffixed(''), suffixed('II'), { sharedParent: true }), null);
assert.ok(duplicate(suffixed('Мл.'), suffixed('мл'), { sharedParent: true }));
assert.equal(duplicate(suffixed(''), suffixed('мол.'), { sharedParent: true }), null);
assert.ok(duplicate(suffixed(''), suffixed('PhD'), { sharedParent: true }));
console.log('Person identity rules passed.');
