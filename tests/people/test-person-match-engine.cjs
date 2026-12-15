const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const source = file => fs.readFileSync(require('node:path').join(__dirname, '../../src', file), 'utf8');
const context = vm.createContext({});
vm.runInContext(source('shared/person-identity.js') + '\nthis.PersonIdentity = PersonIdentity;', context);
const Engine = vm.runInContext(source('modules/people/person-match-engine.js') + '\nPersonMatchEngine;', context);
const Identity = context.PersonIdentity;
const date = (year, month, day, type = 'Exact date', placeId = '') => ({
    state: year || month || day ? 'known' : 'empty', dateType: type, calendar: 'Gregorian',
    first: { year, month, day }, second: null, placeId
});
const person = (id, names, birth, profile = {}) => ({ id, projectId: 'p1', names, birth,
    death: date(null, null, null), profile });
const silver = person('silver', { first: 'Silver', middle: '', last: 'Whiskerfield', maiden: '' }, date(1998, 3, 3, 'Exact date', 'pawford'));
const luna = person('luna', { first: 'Luna', middle: 'Mabel', last: '', maiden: 'Purrington' }, date(1999, 8, 12, 'Exact date', 'pawford'));
const other = person('other', { first: 'Other', middle: '', last: 'Surname', maiden: '' }, date(1968, 8, 12, 'Exact date', 'elsewhere'));
const places = [{ id: 'pawford', projectId: 'p1', name: 'Pawford, England', alternativeNames: ['Pawford town'] },
    { id: 'elsewhere', projectId: 'p1', name: 'Elsewhere' }];
const index = Engine.createIndex([silver, luna, other], places, [], 'p1');
const query = (names, birth = date(null, null, null)) => ({ names, birth, death: date(null, null, null) });
const match = q => Array.from(Engine.search(index, q), row => row.personId);
assert.deepEqual(match(query({ first: 'Silver' })), []);
assert.deepEqual(match(query({ last: 'Whiskerfield' })), []);
assert.deepEqual(match(query({}, date(null, 3, 3, 'Exact date', 'pawford'))), []);
assert.deepEqual(match(query({ first: 'Silver' }, date(null, null, null, 'Exact date', 'pawford'))), []);
// One spelling difference for names of 4 or 5 letters, two from 6.
assert.deepEqual(match(query({ first: 'Silvr', last: 'Whiskerfield' })), ['silver']);
assert.deepEqual(match(query({ first: 'Silvy', last: 'Whiskerfield' })), []);
assert.deepEqual(match(query({ first: 'Silver', last: 'Whiskrfeld' })), ['silver']);
assert.deepEqual(match(query({ first: 'Silver' }, date(null, 3, 3, 'Exact date', 'pawford'))), ['silver']);
assert.deepEqual(match(query({ last: 'Whiskerfield' }, date(null, 3, 3, 'Exact date', 'pawford'))), ['silver']);
assert.deepEqual(match(query({ first: 'Silver' }, date(1998, null, null, 'Exact date', 'pawford'))), []);
const lunaMatch = Engine.search(index, query({ first: 'Luna', middle: 'Mabel', last: 'Whiskerfield' }, date(1998, null, null)));
assert.equal(lunaMatch[0]?.personId, 'luna');
assert.deepEqual(match(query({ first: 'Silver', last: 'Whiskerfield' }, date(1920, 1, 1))), []);
// Names in two scripts match only through the name shown in the current language.
assert.equal(Identity.gradeName('Луна', 'Luna'), 'none');
const oldCalendar = date(1582, 10, 5); oldCalendar.calendar = 'Julian';
const newCalendar = date(1582, 10, 15);
assert.equal(Identity.compareDates(oldCalendar, newCalendar).grade, 'same-day');
const distantRange = date(1700, null, null, 'Between');
distantRange.second = { year: 1701, month: null, day: null };
assert.equal(Identity.compareDates(distantRange, date(1900, null, null)).grade, 'conflict');
const aliases = [person('alia', { first: 'Maria', middle: '', last: 'Ivanova', maiden: '' }, date(1850, null, null), { alternativeNames: 'Mary Smith' })];
const aliasIndex = Engine.createIndex(aliases, [], [], 'p1');
assert.equal(Engine.search(aliasIndex, query({ first: 'Mary', last: 'Smith' }))[0]?.personId, 'alia');
const shownIndex = Engine.createIndex([silver, luna], [], [], 'p1', {
    shownNames: row => (row.id === 'silver' ? { first: 'Сильвер', last: 'Вискерфильд' } : {})
});
const shownMatch = q => Array.from(Engine.search(shownIndex, q), row => row.personId);
assert.deepEqual(match(query({ first: 'Сильвер', last: 'Вискерфильд' })), []);
assert.deepEqual(shownMatch(query({ first: 'Сильвер', last: 'Вискерфильд' })), ['silver']);
assert.deepEqual(shownMatch(query({ first: 'Silver', last: 'Whiskerfield' })), ['silver']);
assert.deepEqual(shownMatch(query({ last: 'Вискерфильд' })), []);
const placesById = new Map(places.map(place => [place.id, place]));
const sqlStyle = Engine.rankCandidates([Engine.preparePerson(silver)],
    query({ first: 'Silver' }, date(null, 3, 3, 'Exact date', 'pawford')),
    { places: placesById, projectId: 'p1' });
assert.equal(sqlStyle[0]?.personId, 'silver');

// Distinct canonical Places with the same short locality must not count
// as corroborating evidence when their full recorded locations differ.
const ambiguousPlaces = [...places, { id: 'pawford-fr', projectId: 'p1',
    name: 'Pawford, France', alternativeNames: [] }];
const locationIndex = Engine.createIndex([silver], ambiguousPlaces, [], 'p1');
assert.deepEqual(Array.from(Engine.search(locationIndex,
    query({ first: 'Silver' }, date(null, 3, 3, 'Exact date', 'pawford-fr'))),
    row => row.personId), []);
const freeTextBirth = { ...date(null, 3, 3), placeText: 'Pawford' };
assert.deepEqual(Array.from(Engine.search(locationIndex, query({ first: 'Silver' }, freeTextBirth)),
    row => row.personId), ['silver']);
assert.deepEqual(Array.from(Engine.search(aliasIndex, query({ first: 'Mary', middle: 'Mary' })), x => x.personId), []);
const deleted = { ...person('deleted', { first: 'Silvr', last: 'Whiskerfield' }, date(1998, 3, 3)), deleted: true };
const foreign = { ...person('foreign', { first: 'Silvr', last: 'Whiskerfield' }, date(1998, 3, 3)), projectId: 'p2' };
const safeIndex = Engine.createIndex([silver, deleted, foreign], places, [], 'p1');
assert.deepEqual(Array.from(Engine.search(safeIndex, query({ first: 'Silvr', last: 'Whiskerfield' })), x => x.personId), ['silver']);
assert.deepEqual(Array.from(Engine.search(safeIndex, query({ first: 'Silvr', last: 'Whiskerfield' }), { excludeIds: ['silver'] }), x => x.personId), []);
const parent = person('parent', { first: 'Oliver', last: 'Moss' }, date(1965, 1, 1));
const child = person('child', { first: 'Child', last: 'Moss' }, date(1990, 1, 1));
const familyIndex = Engine.createIndex([parent, child], [], [{ projectId: 'p1', partnerAId: 'parent', partnerBId: '', childIds: ['child'] }], 'p1');
const yearOnly = query({ first: 'Oliver' }, date(1965, null, null));
assert.deepEqual(Array.from(Engine.search(familyIndex, yearOnly, { anchorPersonId: 'child', relationshipType: 'parent' }), x => x.personId), []);
const familyDraft = query({ first: 'Oliver' }, date(1965, 1, 1));
assert.equal(Engine.search(familyIndex, familyDraft, { anchorPersonId: 'child', relationshipType: 'parent' })[0]?.personId, 'parent');

// A compound given name typed into the first-name field keeps its match
// while it is typed, in either language (#914).
const oliver = person('oliver', { first: 'Oliver', middle: 'Felix', last: 'Whiskerfield', maiden: '' }, date(2024, 5, 18));
const otto = person('otto', { first: 'Otto', middle: 'Felix', last: 'Whiskerfield', maiden: '' }, date(2020, 1, 1));
const maryAnn = person('mary-ann', { first: 'Mary Ann', middle: '', last: 'Moss', maiden: '' }, date(1900, null, null));
const foreignOliver = { ...person('foreign-oliver', { first: 'Oliver', middle: 'Felix', last: 'Whiskerfield' }, date(2024, 5, 18)), projectId: 'p2' };
const russianShown = { oliver: { first: 'Оливер', middle: 'Феликс', last: 'Вискерфильд' },
    otto: { first: 'Отто', middle: 'Феликс', last: 'Вискерфильд' } };
const givenIndex = Engine.createIndex([oliver, otto, maryAnn, foreignOliver], [], [], 'p1',
    { shownNames: row => russianShown[row.id] || {} });
const given = (names, birth) => Array.from(Engine.search(givenIndex, query(names, birth)), row => row.personId);
const givenReason = names => Engine.search(givenIndex, query(names))[0]?.reasons.find(reason => reason.field === 'first');
for (const typed of ['Оливер', 'Оливер Ф', 'Оливер Фе', 'Оливер Фел', 'Оливер Фели', 'Оливер Felix', 'Оливер Феликс'])
    assert.deepEqual(given({ first: typed, last: 'Вискерфильд' }), ['oliver'], typed);
for (const typed of ['Oliver', 'Oliver F', 'Oliver Fe', 'Oliver Fel', 'Oliver Felix', 'Oliver Фе'])
    assert.deepEqual(given({ first: typed, last: 'Whiskerfield' }), ['oliver'], typed);
// Separate fields already worked. A full middle name also brings up Otto,
// who shares the middle name and surname, but Oliver stays first.
for (const typed of ['Ф', 'Фе'])
    assert.deepEqual(given({ first: 'Оливер', middle: typed, last: 'Вискерфильд' }), ['oliver'], typed);
assert.deepEqual(given({ first: 'Оливер', middle: 'Феликс', last: 'Вискерфильд' }), ['oliver', 'otto']);
assert.equal(givenReason({ first: 'Оливер Фе', last: 'Вискерфильд' })?.exact, true);
assert.equal(givenReason({ first: 'Oliver Felix', last: 'Whiskerfield' })?.exact, true);
// A wrong extra word keeps the match on the first word, but not as exact.
assert.deepEqual(given({ first: 'Oliver X', last: 'Whiskerfield' }), ['oliver']);
assert.deepEqual(given({ first: 'Оливер Фх', last: 'Вискерфильд' }), ['oliver']);
assert.equal(givenReason({ first: 'Oliver Xavier', last: 'Whiskerfield' })?.exact, false);
// The extra words never count as a second name, and a wrong first word or a
// conflicting date still rules the candidate out.
assert.deepEqual(given({ first: 'Oliver Felix' }), []);
assert.deepEqual(given({ first: 'Оливер Феликс' }), []);
assert.deepEqual(given({ first: 'Olga Felix', last: 'Whiskerfield' }), []);
assert.deepEqual(given({ first: 'Felix Oliver', last: 'Whiskerfield' }), []);
assert.deepEqual(given({ first: 'Oliver Fe', last: 'Whiskerfield' }, date(1900, null, null)), []);
// A stored compound first name matches its first word and its prefixes.
assert.deepEqual(given({ first: 'Mary', last: 'Moss' }), ['mary-ann']);
assert.deepEqual(given({ first: 'Mary', middle: 'Ann', last: 'Moss' }), ['mary-ann']);
assert.equal(givenReason({ first: 'Mary An', last: 'Moss' })?.exact, true);
assert.equal(givenReason({ first: 'Mary', last: 'Moss' })?.exact, false);
assert.deepEqual(given({ first: 'Otto Fe', last: 'Whiskerfield' }), ['otto']);
// A typed middle name matches the rest of a stored compound first name.
const compound = person('compound', { first: 'Oliver Felix', middle: '', last: 'Whiskerfield', maiden: '' }, date(2024, 5, 18));
const compoundIndex = Engine.createIndex([compound], [], [], 'p1',
    { shownNames: () => ({ first: 'Оливер Феликс', last: 'Вискерфильд' }) });
const compoundSearch = names => Engine.search(compoundIndex, query(names))[0];
assert.equal(compoundSearch({ first: 'Oliver', middle: 'Felix' })?.personId, 'compound');
assert.equal(compoundSearch({ first: 'Оливер', middle: 'Феликс' })?.personId, 'compound');
assert.equal(compoundSearch({ middle: 'Felix', last: 'Whiskerfield' })?.personId, 'compound');
assert.deepEqual(Array.from(compoundSearch({ first: 'Oliver', middle: 'Felix', last: 'Whiskerfield' })?.reasons
    .filter(reason => reason.kind === 'name'), reason => reason.field), ['first', 'middle', 'last']);
assert.equal(compoundSearch({ first: 'Oliver', middle: 'Xavier' }), undefined);
// A middle name typed into the first-name field, with the surname, finds the
// person in either language, wherever the middle name is stored (#926).
for (const names of [{ first: 'Феликс', last: 'Вискерфильд' }, { first: 'Felix', last: 'Whiskerfield' }])
{
    assert.deepEqual(given(names), ['oliver', 'otto'], names.first);
    assert.equal(givenReason(names)?.exact, false);
    assert.equal(compoundSearch(names)?.personId, 'compound', names.first);
}
// It counts once, needs a second name, and respects dates and projects.
assert.deepEqual(given({ first: 'Felix' }), []);
assert.deepEqual(given({ first: 'Феликс', middle: 'Felix' }), []);
assert.equal(compoundSearch({ first: 'Феликс', middle: 'Felix' }), undefined);
assert.deepEqual(given({ first: 'Felix', last: 'Moss' }), []);
assert.deepEqual(given({ first: 'Xavier', last: 'Whiskerfield' }), []);
assert.deepEqual(given({ first: 'Felix', last: 'Whiskerfield' }, date(1900, null, null)), []);
// Any of several later given names counts, and a first-name match, even an
// inexact one, ranks above it.
const laterIndex = Engine.createIndex([
    person('a-later', { first: 'Anna', middle: 'Maria Louise', last: 'Moss', maiden: '' }, date(1900, null, null)),
    person('z-first', { first: 'Louisa', middle: '', last: 'Moss', maiden: '' }, date(1900, null, null))
], [], [], 'p1');
assert.deepEqual(Array.from(Engine.search(laterIndex, query({ first: 'Louise', last: 'Moss' })), row => row.personId),
    ['z-first', 'a-later']);

// A surname or given name still being typed counts once it has three
// letters, but only beside a complete name match (#936).
const opal = person('opal', { first: 'Опал', middle: '', last: 'Велветпоу', maiden: '' }, date(null, null, null));
const opalEnglish = person('opal-en', { first: 'Opal', middle: '', last: 'Velvetpaw', maiden: '' }, date(null, null, null));
const velma = person('velma', { first: 'Опал', middle: '', last: 'Великанова', maiden: '' }, date(null, null, null));
const typingIndex = Engine.createIndex([opal, opalEnglish], [], [], 'p1');
const typing = (first, last, index = typingIndex) => Array.from(Engine.search(index, query({ first, last })), row => row.personId);
for (const last of ['Вел', 'Велв', 'Велве', 'Велвет', 'Велветп', 'Велветпоу'])
    assert.deepEqual(typing('Опал', last), ['opal'], last);
for (const last of ['Vel', 'Velvet', 'Velvetpaw'])
    assert.deepEqual(typing('Opal', last), ['opal-en'], last);
assert.deepEqual(typing('Опа', 'Велветпоу'), ['opal']);
assert.deepEqual(typing('Опал', 'Ве'), []);
assert.deepEqual(typing('Опа', 'Вел'), [], 'Two prefixes are not enough');
assert.deepEqual(typing('Опал', 'Вак'), []);
assert.deepEqual(typing('Ола', 'Велветпоу'), []);
assert.equal(Engine.search(typingIndex, query({ first: 'Опал', last: 'Вел' }))[0].reasons
    .find(reason => reason.field === 'last').exact, false);
// No transliteration: Cyrillic and Latin spellings of a name do not match.
assert.deepEqual(typing('Opal', 'Velvetpou'), ['opal-en']);
assert.deepEqual(typing('Опал', 'Велветпау'), ['opal']);
assert.deepEqual(typing('Opal', 'Велветпоу'), []);
// An ambiguous prefix ranks the closest surname first; a complete match beats a prefix.
const ambiguousIndex = Engine.createIndex([opal, velma], [], [], 'p1');
assert.deepEqual(typing('Опал', 'Вел', ambiguousIndex), ['opal', 'velma']);
assert.deepEqual(typing('Опал', 'Великанова', ambiguousIndex), ['velma']);
// Two-letter names match exactly; accents and ё are folded.
const shortIndex = Engine.createIndex([
    person('yan', { first: 'Ян', middle: '', last: 'Ли', maiden: '' }, date(null, null, null)),
    person('zoe', { first: 'Zoë', middle: '', last: 'Martin', maiden: '' }, date(null, null, null)),
    person('fedor', { first: 'Фёдор', middle: '', last: 'Белов', maiden: '' }, date(null, null, null))
], [], [], 'p1');
const short = names => Array.from(Engine.search(shortIndex, query(names)));
assert.deepEqual(short({ first: 'Ян', last: 'Ли' }).map(row => row.personId), ['yan']);
assert.deepEqual(short({ first: 'Ян', last: 'Лу' }).map(row => row.personId), []);
assert.equal(short({ first: 'Zoe', last: 'Martin' })[0]?.reasons[0].exact, true);
assert.equal(short({ first: 'Федор', last: 'Белов' })[0]?.reasons[0].exact, true);
assert.equal(Identity.gradeName('Йосиф', 'Иосиф'), 'near', 'й keeps its breve');
// A gender conflict hides a person; a living status mismatch moves it down.
const twins = [
    { ...person('ann-living', { first: 'Ann', middle: '', last: 'Moss', maiden: '' }, date(null, null, null)), gender: 'female', livingStatus: 'Living' },
    { ...person('ann-deceased', { first: 'Ann', middle: '', last: 'Moss', maiden: '' }, date(null, null, null)), gender: 'female', livingStatus: 'Deceased' },
    { ...person('ann-male', { first: 'Ann', middle: '', last: 'Moss', maiden: '' }, date(null, null, null)), gender: 'male', livingStatus: 'Unknown' }
];
const twinIndex = Engine.createIndex(twins, [], [], 'p1');
const twin = extra => Array.from(Engine.search(twinIndex, { ...query({ first: 'Ann', last: 'Moss' }), ...extra }), row => row.personId);
assert.deepEqual(twin({ gender: 'Female', livingStatus: 'Deceased' }), ['ann-deceased', 'ann-living']);
assert.deepEqual(twin({ gender: 'Female', livingStatus: 'Living' }), ['ann-living', 'ann-deceased']);
assert.deepEqual(twin({ gender: 'Male' }), ['ann-male']);
assert.equal(twin({ gender: 'Unknown' }).length, 3);
// Show more: up to eight people when asked for.
const crowd = Array.from({ length: 10 }, (_, i) => person('moss-' + i, { first: 'Ann', middle: '', last: 'Moss', maiden: '' }, date(null, null, null)));
const crowdIndex = Engine.createIndex(crowd, [], [], 'p1');
assert.equal(Engine.search(crowdIndex, query({ first: 'Ann', last: 'Moss' })).length, 3);
assert.equal(Engine.search(crowdIndex, query({ first: 'Ann', last: 'Moss' }), { limit: 8 }).length, 8);
// Dates: five years of tolerance, and About counts five years either way.
assert.equal(Identity.compareDates(date(1850, null, null), date(1853, null, null)).grade, 'close');
assert.equal(Identity.compareDates(date(1850, null, null), date(1858, null, null)).grade, 'conflict');
assert.equal(Identity.compareDates(date(1850, null, null), date(1853, null, null, 'About / Circa')).grade, 'compatible');
assert.equal(Identity.compareDates(date(1850, null, null), date(1850, 3, 3)).grade, 'compatible');
assert.equal(Identity.compareDates(date(1850, 3, 3), date(1850, 3, 4)).grade, 'close');

const many = Array.from({ length: 10000 }, (_, i) => person('p-' + i, { first: 'Person' + i, middle: '', last: 'Surname' + (i % 200), maiden: '' }, date(1900 + i % 100, null, null)));
const start = performance.now();
const bigIndex = Engine.createIndex(many, [], [], 'p1');
const buildMs = performance.now() - start;
const queryStart = performance.now();
for (let i = 0; i < 1000; i += 1)
    Engine.search(bigIndex, query({ first: 'Person9999', last: 'Surname199' }));
const queryMs = (performance.now() - queryStart) / 1000;
console.log(JSON.stringify({ pass: true, people: many.length, buildMs: Math.round(buildMs), avgQueryMs: Number(queryMs.toFixed(2)) }));
