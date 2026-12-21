'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const i18next = require(path.join(__dirname, '../../node_modules/i18next'));
const resources = Object.fromEntries(['en', 'ru'].map(lang => [
    lang,
    Object.fromEntries(['common', 'sample'].map(ns => [
        ns,
        JSON.parse(fs.readFileSync(path.join(__dirname, '../../locales', lang, `${ns}.json`), 'utf8'))
    ]))
]));
const context = vm.createContext({
    document: { title: 'GeneoGraph', documentElement: { lang: 'ru' } },
    window: { location: { href: 'http://127.0.0.1/?lang=ru' } },
    history: { state: null, replaceState() {} },
    localStorage: { getItem: () => null, setItem() {} },
    Intl, URL, URLSearchParams,
    i18next,
    GENEO_I18N_RESOURCES: resources,
    state: { language: 'ru', selectedProjectId: 'whiskerfield' },
    sampleData: {
        projects: [{ id: 'whiskerfield', meta: { builtInSample: true } }],
        people: [{ id: 'wf-luna', projectId: 'whiskerfield', names: { first: 'Luna', last: 'Purrington', maiden: 'Whiskerfield' } }]
    },
    assert
});
context.globalThis = context;
const scripts = [...read('index.html').matchAll(/src="(localization\/[^"]+\.js)"/g)].map(match => match[1]);
for (const file of [...scripts, 'shared/person-name-helpers.js'])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext('registerBuiltInSampleFieldOriginals(sampleData);', context);

vm.runInContext(`
const luna = sampleData.people[0];
const collidingInSample = {
    id: 'custom-luna', projectId: 'whiskerfield',
    names: { prefix: 'Dr.', first: 'Luna', middle: 'Mabel', last: 'Purrington', maiden: 'Whiskerfield', suffix: 'II' }
};
// Callers pass already-displayed metadata; the haystack adds sample name aliases only.
const metadata = [
    'Pawford, North Yorkshire, England',
    'Поуфорд, Северный Йоркшир, Англия',
    'Daughter', 'Дочь',
    'Deceased', 'Нет в живых',
    '25 sources linked', '25 источников'
];
const snapshot = JSON.stringify(luna);
const actual = personSearchHaystack(luna, metadata);
for (const query of ['Вискер лу мУРР', 'доч поуф 25', 'источ мурр', '25 sources Daughter'])
    assert.ok(personSearchMatches(personSearchTokens(query), actual), query);
const rawCollisionMeta = ['Archive', 'Silver'];
const customHaystack = personSearchHaystack(collidingInSample, rawCollisionMeta);
assert.ok(personSearchMatches(personSearchTokens('Ma Lu Pu Dr II'), customHaystack), 'canonical multi-segment match');
assert.equal(personSearchMatches(personSearchTokens('луна'), customHaystack), false, 'unseeded colliding person in p1 must not get localized RU name alias');
assert.equal(personSearchMatches(personSearchTokens('архив'), customHaystack), false, 'unseeded colliding additional string Archive must not translate to архив');
assert.equal(personSearchMatches(personSearchTokens('сильвер'), customHaystack), false, 'unseeded colliding additional string Silver must not translate to сильвер');
const lunaCollisionHaystack = personSearchHaystack(luna, rawCollisionMeta);
assert.equal(personSearchMatches(personSearchTokens('архив'), lunaCollisionHaystack), false, 'additional Archive must not translate even on seeded person');
assert.equal(personSearchMatches(personSearchTokens('сильвер'), lunaCollisionHaystack), false, 'additional Silver must not translate even on seeded person');

const names = Array.from({ length: 6481 }, (_, index) =>
    personSearchHaystack({ names: { first: 'Qvzexa' + index, last: 'Yzxorum' + index } }));
assert.equal(names.length, 6481);
assert.equal(personSearchMatches(personSearchTokens('Qvzexa6480 Yzxorum6480'), names[6480]), true);
state.language = 'en';
assert.equal(personSearchMatches(personSearchTokens('луна'), personSearchHaystack(luna, metadata)), false);
state.language = 'ru';
assert.equal(personSearchMatches(personSearchTokens('луна'), personSearchHaystack(luna, metadata)), true);
// Initials follow the displayed name: Cyrillic for an unchanged sample name, stored letters otherwise.
assert.equal(formatPersonInitials(luna), peopleDisplayPersonSegment(luna, 'first')[0] + peopleDisplayPersonSegment(luna, 'last')[0]);
assert.match(formatPersonInitials(luna), /^[А-Я]{2}$/);
assert.equal(formatPersonInitials(collidingInSample), 'LP');
state.language = 'en';
assert.equal(formatPersonInitials(luna), 'LP');
state.language = 'ru';
assert.equal(JSON.stringify(luna), snapshot);
`, context);
console.log('Russian person search over sample name aliases and displayed metadata passed.');
