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
console.log('Person identity rules passed.');
