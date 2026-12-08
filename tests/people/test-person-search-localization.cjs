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
    state: { language: 'ru', selectedProjectId: 'p1' },
    sampleData: {
        projects: [{ id: 'p1', meta: { builtInSample: true } }],
        people: [{ id: 'luna', projectId: 'p1', names: { first: 'Luna', last: 'Purrington', maiden: 'Whiskerfield' } }]
    },
    assert
});
context.globalThis = context;
const scripts = [...read('index.html').matchAll(/src="(localization\/[^"]+\.js)"/g)].map(match => match[1]);
for (const file of [...scripts, 'shared/person-name-helpers.js'])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext('registerBuiltInSampleFieldOriginals(sampleData);', context);

vm.runInContext(`
const slowEmbedded = value =>
{
    for (const rule of RU_EXACT_EMBEDDED_RULES)
    {
        rule.pattern.lastIndex = 0;
        value = value.replace(rule.pattern, (_match, prefix) => prefix + rule.translation);
    }
    return value;
};

const examples = [
    'Open Luna Purrington profile',
    'Actions for Silver Whiskerfield',
    'About 12 March 1900',
    '1 source linked', '25 sources linked', 'Deceased', 'Daughter',
    'Pawford, North Yorkshire, England',
    'Office and Off / Saved / Saving',
    'Unidentified village near Pawford, North Yorkshire, England',
    'Связь: Grandmother, Unknown father and Direct descendant',
    'Élodie Garcia · 1904–1960'
];
const composite = Object.keys(RU_EXACT)
    .filter((key, index) => index % 11 === 0)
    .map(key => 'Ω' + key + ' / ' + key + ' _ ' + key);
for (const value of [...examples, ...composite])
    assert.equal(replaceEmbeddedLocalization(value), slowEmbedded(value), value);

const optimized = replaceEmbeddedLocalization;
const luna = sampleData.people[0];
const collidingInSample = {
    id: 'custom-luna', projectId: 'p1',
    names: { prefix: 'Dr.', first: 'Luna', middle: 'Mabel', last: 'Purrington', maiden: 'Whiskerfield', suffix: 'II' }
};
const metadata = [
    'Pawford, North Yorkshire, England',
    'Поуфорд, Северный Йоркшир, Англия',
    'Daughter', translateText('Daughter'),
    'Deceased', translateText('Deceased'),
    '25 sources linked', translateText('25 sources linked')
];
const snapshot = JSON.stringify(luna);
const previous = [];
replaceEmbeddedLocalization = slowEmbedded;
for (const value of examples) previous.push(translateDynamicPhrase(value));
const previousHaystack = personSearchHaystack(luna, metadata);
localizationTextCache.clear();
replaceEmbeddedLocalization = optimized;
for (let index = 0; index < examples.length; index++)
    assert.equal(translateDynamicPhrase(examples[index]), previous[index], examples[index]);
const actual = personSearchHaystack(luna, metadata);
assert.equal(actual, previousHaystack);
for (const query of ['Вискер лу пУРР', 'доч поуф 25', 'источ пурр', '25 sources Daughter'])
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

let ruleTrials = 0;
const originalReplace = RegExp.prototype[Symbol.replace];
for (const rule of RU_EXACT_EMBEDDED_RULES)
{
    rule.pattern[Symbol.replace] = function (...args)
    {
        ruleTrials++;
        return originalReplace.apply(this, args);
    };
}
localizationTextCache.clear();
const names = Array.from({ length: 6481 }, (_, index) =>
    personSearchHaystack({ names: { first: 'Qvzexa' + index, last: 'Yzxorum' + index } }));
assert.equal(names.length, 6481);
assert.equal(ruleTrials, 0, 'non-candidate names must perform no embedded regex replacements');
assert.ok(localizationTextCache.size <= 4096);
assert.equal(personSearchMatches(personSearchTokens('Qvzexa6480 Yzxorum6480'), names[6480]), true);
state.language = 'en';
assert.equal(personSearchMatches(personSearchTokens('луна'), personSearchHaystack(luna, metadata)), false);
state.language = 'ru';
assert.equal(personSearchMatches(personSearchTokens('луна'), personSearchHaystack(luna, metadata)), true);
assert.equal(JSON.stringify(luna), snapshot);

const synthetic = (source, translation) => ({
    source, translation, pattern: new RegExp('(^|[^a-zA-Z])' + source + '(?=$|[^a-zA-Z])', 'g')
});
RU_EXACT_EMBEDDED_RULES.splice(0, RU_EXACT_EMBEDDED_RULES.length,
    synthetic('Earlier', 'END'), synthetic('Original', 'Later Earlier'), synthetic('Later', 'Cascaded'));
ruEmbeddedRulesByPrefix = undefined;
assert.equal(replaceEmbeddedLocalization('Original / Earlier'), 'Cascaded Earlier / END');
assert.equal(replaceEmbeddedLocalization('Original / Earlier'), slowEmbedded('Original / Earlier'));
`, context);
console.log('Russian search and UI translation parity, rule ordering, and bounded embedded-rule work passed.');

