'use strict';

// Computed relationship labels: one family covering every pattern family, worded in
// English and Russian, with path preference, lineage and unknown gender.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const state = { language: 'en' };
const context = vm.createContext({ state, sampleData: { families: [] } });
installI18n(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/shared/relationships.js'), 'utf8'), context,
    { filename: 'shared/relationships.js' });

const people = new Map();
const person = (id, gender = '') => people.set(id, { id, gender });
const families = [];
const family = (id, partnerAId, partnerBId, childIds, extra = {}) =>
    families.push({ id, partnerAId, partnerBId, childIds, relationshipType: 'Married', ...extra });

// Ten generations of a male line from "a0" down to the reference "me" (a9's son),
// with a parallel line from a0's other son "b1" for cousins.
['me', 'dad', 'grandpa', 'uncle', 'brother', 'son', 'grandson', 'nephew', 'grandnephew', 'cousin', 'cousinson',
    'wife', 'fil', 'bil', 'dil', 'sil', 'stepdad', 'stepbro', 'stepson', 'halfsis', 'adoptee', 'cofil', 'uncleson']
    .forEach(id => person(id, ['sil', 'wife', 'dil', 'halfsis'].includes(id) ? 'female' : 'male'));
['mum', 'grandma', 'nana', 'sister', 'aunt', 'mil', 'exwife', 'unknown', 'far', 'bilwife', 'cousinwife', 'cwmum'].forEach(id =>
    person(id, id === 'unknown' ? '' : 'female'));
person('stranger', 'male');
const line = Array.from({ length: 12 }, (_, index) => `a${index}`);
const branch = Array.from({ length: 12 }, (_, index) => `b${index}`);
[...line, ...branch].forEach(id => person(id, 'male'));
for (let index = 0; index < line.length - 1; index++)
{
    family(`fa${index}`, line[index], '', [line[index + 1], ...(index ? [] : ['b1'])]);
    if (index) family(`fb${index}`, branch[index], '', [branch[index + 1]]);
}
family('grand', line.at(-1), 'nana', ['grandpa']);
family('parents-of-dad', 'grandpa', 'grandma', ['dad', 'uncle', 'aunt']);
family('maternal', 'far', '', ['mum']);
family('parents', 'dad', 'mum', ['me', 'brother', 'sister', 'unknown']);
family('second', 'dad', 'exwife', ['halfsis'], { relationshipStatus: 'ended' });
family('mum-again', 'mum', 'stepdad', ['adoptee'], { parentChildTypes: { 'mum|adoptee': 'Adoptive', 'stepdad|adoptee': 'Adoptive' } });
family('stepdad-before', 'stepdad', '', ['stepbro']);
family('marriage', 'me', 'wife', ['son']);
family('wife-before', 'wife', '', ['stepson']);
family('in-laws', 'fil', 'mil', ['wife', 'bil']);
family('son-marriage', 'son', 'dil', ['grandson']);
family('dil-parents', 'cofil', '', ['dil']);
family('bil-marriage', 'bil', 'bilwife', []);
family('sister-marriage', 'sister', 'sil', []);
family('brother-children', 'brother', '', ['nephew']);
family('nephew-children', 'nephew', '', ['grandnephew']);
family('uncle-children', 'uncle', '', ['cousin', 'uncleson']);
family('cousin-children', 'cousin', 'cousinwife', ['cousinson']);
family('cousinwife-parents', '', 'cwmum', ['cousinwife']);
// "sil" is the sister's partner, a man here despite the id; keep genders explicit below.
people.get('sil').gender = 'male';
people.get('far').gender = 'male';

const lookup = id => people.get(id);
const graph = context.buildPersonRelationshipGraph('', [...people.values()], families, lookup);
const map = context.buildPersonRelationshipMap('me', graph, lookup);
const label = (id, language = 'en') => context.formatKinshipLabel(map.get(id), { lng: language });

const expected = {
    me: ['Self', 'Я'],
    wife: ['Spouse', 'Жена'],
    exwife: ['Stepmother', 'Мачеха'],
    bilwife: ['Relative by marriage, 2 links away', 'Родственница через 2 брака'],
    cousinwife: ['Relative by marriage', 'Родственница через брак'],
    cwmum: ['Relative by marriage', 'Родственница через брак'],
    dad: ['Father', 'Отец'],
    mum: ['Mother', 'Мать'],
    grandpa: ['Paternal grandfather', 'Дедушка по отцу'],
    grandma: ['Paternal grandmother', 'Бабушка по отцу'],
    far: ['Maternal grandfather', 'Дедушка по матери'],
    nana: ['Great-grandmother', 'Прабабушка'],
    a11: ['Great-grandfather', 'Прадед'],
    a10: ['2× great-grandfather', 'Прапрадед'],
    a9: ['3× great-grandfather', '3× прадед'],
    // a0's other line: a great-uncle 12 generations up, then cousins with no limit.
    b1: ['12× great-uncle', 'Двоюродный 11× прадед'],
    b2: ['First cousin 12 times removed', 'Троюродный 10× прадед'],
    b9: ['Eighth cousin 5 times removed', '10-юродный 3× прадед'],
    b11: ['10th cousin 3 times removed', '12-юродный прадед'],
    b10: ['9th cousin 4 times removed', '11-юродный прапрадед'],
    son: ['Son', 'Сын'],
    grandson: ['Grandson', 'Внук'],
    brother: ['Brother', 'Брат'],
    sister: ['Sister', 'Сестра'],
    unknown: ['Sibling', 'Брат или сестра'],
    halfsis: ['Half-sister', 'Единокровная сестра'],
    uncle: ['Uncle', 'Дядя'],
    aunt: ['Aunt', 'Тётя'],
    nephew: ['Nephew', 'Племянник'],
    grandnephew: ['Grand-nephew', 'Внучатый племянник'],
    cousin: ['First cousin', 'Двоюродный брат'],
    cousinson: ['First cousin once removed', 'Двоюродный племянник'],

    fil: ['Father-in-law', 'Тесть'],
    mil: ['Mother-in-law', 'Тёща'],
    bil: ['Brother-in-law', 'Брат жены'],
    dil: ['Daughter-in-law', 'Невестка'],
    sil: ['Brother-in-law', 'Муж сестры'],
    cofil: ['Co-father-in-law', 'Сват'],
    stepdad: ['Stepfather', 'Отчим'],
    stepbro: ['Stepbrother', 'Сводный брат'],
    stepson: ['Stepson', 'Пасынок'],
    adoptee: ['Adoptive half-brother', 'Приёмный единоутробный брат'],
    stranger: ['', '']
};
for (const [id, [english, russian]] of Object.entries(expected))
{
    assert.equal(label(id), english, `${id} in English`);
    assert.equal(label(id, 'ru'), russian, `${id} in Russian`);
}
assert.equal(map.has('stranger'), false);

// Relatives by marriage keep their route as a chain of plain steps.
const chain = (id, language = 'en') => context.formatKinshipChain(map.get(id), { lng: language });
assert.equal(chain('cwmum'), 'First cousin › wife › mother');
assert.equal(chain('cwmum', 'ru'), 'Двоюродный брат › жена › мать');
assert.equal(chain('bilwife'), 'Wife › brother › wife');
assert.equal(chain('fil'), '', 'named relationships have no chain');
const byMarriage = links => context.formatKinshipLabel({ kind: 'marriage', links, gender: 'male', key: `m${links}` },
    { lng: 'ru' });
const cousin = degree => context.formatKinshipLabel({ kind: 'blood', up: degree + 1, down: degree + 1, gender: 'male',
    lineage: 'biological', key: `c${degree}` }, { lng: 'en' });
assert.deepEqual([9, 21, 22, 23].map(cousin), ['9th cousin', '21st cousin', '22nd cousin', '23rd cousin']);
assert.deepEqual([2, 5, 21].map(byMarriage),
    ['Родственник через 2 брака', 'Родственник через 5 браков', 'Родственник через 21 брак']);

// Closeness orders self, partner, blood (nearest first), in-law, step, then relatives by
// marriage with fewer links first.
const order = ['me', 'wife', 'dad', 'grandpa', 'cousin', 'b11', 'fil', 'stepdad', 'cwmum', 'bilwife'].map(id => map.get(id).closeness);
assert.deepEqual([...order].sort((first, second) => first - second), order);

// Russian in-law words follow the reference person's gender.
people.get('me').gender = 'female';
const herMap = context.buildPersonRelationshipMap('me', graph, lookup);
assert.equal(context.formatKinshipLabel(herMap.get('fil'), { lng: 'ru' }), 'Свёкор');
assert.equal(context.formatKinshipLabel(herMap.get('mil'), { lng: 'ru' }), 'Свекровь');
assert.equal(context.formatKinshipLabel(herMap.get('fil'), { lng: 'en' }), 'Father-in-law');

// Path preference: a biological route wins over an adoptive one of the same length,
// and blood wins over in-law and step routes to the same person.
const preferPeople = ['r', 'p', 'q', 'x'].map(id => ({ id, gender: 'male' }));
const preferLookup = id => preferPeople.find(item => item.id === id);
const preferGraph = context.buildPersonRelationshipGraph('', preferPeople, [
    { id: 'adopt', partnerAId: 'q', childIds: ['r'], parentChildTypes: { 'q|r': 'Adoptive' } },
    { id: 'birth', partnerAId: 'p', childIds: ['r'] },
    { id: 'together', partnerAId: 'p', partnerBId: 'q', childIds: ['x'], relationshipType: 'Married' }
], preferLookup);
const preferred = context.buildPersonRelationshipMap('r', preferGraph, preferLookup);
assert.equal(context.formatKinshipLabel(preferred.get('q'), { lng: 'en' }), 'Adoptive father');
assert.equal(context.formatKinshipLabel(preferred.get('x'), { lng: 'en' }), 'Brother');
assert.equal(preferred.get('x').lineage, 'biological');

// The same input gives the same descriptors.
assert.deepEqual([...context.buildPersonRelationshipMap('me', graph, lookup)].map(([id, item]) => [id, item.key]),
    [...herMap].map(([id, item]) => [id, item.key]));

// Lines between two people (#744): each step person by person, the top of an arch drawn
// as a sibling step under the shared parents, and a couple counted once.
people.get('me').gender = 'male';
const lineText = (from, to, options = {}) => [...context.kinshipLines(graph, from, to, { lookupPerson: lookup, ...options })]
    .map(line => [context.formatKinshipLabel(line.descriptor, { lng: 'en' }),
        line.steps.map(step => `${step.move || ''}${step.common ? `(${step.common.join('+')})` : ''}:${step.id}`).join(' ')]);
assert.deepEqual(lineText('me', 'cousin'), [['First cousin', ':me up:dad sibling(grandpa+grandma):uncle down:cousin']]);
assert.deepEqual(lineText('me', 'mum'), [['Mother', ':me up:mum']], 'a parent is not also reached through the other parent');
assert.deepEqual(lineText('me', 'cwmum'),
    [['Relative by marriage', ':me up:dad sibling(grandpa+grandma):uncle down:cousin partner:cousinwife up:cwmum']]);
assert.deepEqual(lineText('me', 'stranger'), []);
const cousinStep = context.kinshipLines(graph, 'me', 'cwmum', { lookupPerson: lookup })[0].steps[2];
assert.equal(cousinStep.caption && context.formatKinshipLabel(cousinStep.caption, { lng: 'en' }), 'First cousin',
    'an arch in a longer line is captioned');

// A cousin who is also a wife, and an aunt who is also a mother-in-law: every line, the
// relationship the labels show first, and in-law lines kept within one more link.
const knotPeople = new Map(['r', 'f', 'u', 'g', 'w', 'x'].map(id => [id, { id, gender: ['w', 'x'].includes(id) ? 'female' : 'male' }]));
const knotLookup = id => knotPeople.get(id);
const knotGraph = context.buildPersonRelationshipGraph('', [...knotPeople.values()], [
    { id: 'gp', partnerAId: 'g', childIds: ['f', 'x'] },
    { id: 'rf', partnerAId: 'f', childIds: ['r'] },
    { id: 'xu', partnerAId: 'u', partnerBId: 'x', childIds: ['w'], relationshipType: 'Married' },
    { id: 'rw', partnerAId: 'r', partnerBId: 'w', childIds: [], relationshipType: 'Married' }
], knotLookup);
const knot = (to, maxLinks, maxLinkSteps) => [...context.kinshipLines(knotGraph, 'r', to, { lookupPerson: knotLookup, maxLinks, maxLinkSteps })]
    .map(line => context.formatKinshipLabel(line.descriptor, { lng: 'en' }));
assert.deepEqual(knot('w', 2, 3), ['Spouse', 'First cousin']);
assert.deepEqual(knot('x', 1, 5), ['Aunt', 'Mother-in-law']);
assert.deepEqual(knot('x', 1, 1), ['Aunt'], 'longer lines through links are left out');

// A Relationships list labels each relative from their own link, like the People labels,
// with Step and Adoptive in the label and no separate parentage type.
const linkPeople = new Map(['k', 'mo', 'fa', 'af', 'am', 'sd', 'ss', 'as', 'hs', 'ch', 'wd'].map(id =>
    [id, { id, gender: ['mo', 'am', 'ss', 'as'].includes(id) ? 'female' : 'male' }]));
const linkLookup = id => linkPeople.get(id);
const linkFamilies = [
    { id: 'birth', partnerAId: 'fa', partnerBId: 'mo', childIds: ['k', 'hs'], relationshipType: 'Married' },
    { id: 'adoption', partnerAId: 'af', partnerBId: 'am', childIds: ['k', 'as'], relationshipType: 'Married',
        parentChildTypes: { 'af|k': 'Adoptive', 'am|k': 'Adoptive' } },
    { id: 'step', partnerAId: 'sd', childIds: ['k', 'ss'], parentChildTypes: { 'sd|k': 'Step' } },
    { id: 'own', partnerAId: 'k', partnerBId: 'mo', childIds: ['ch', 'wd'], relationshipType: 'Divorced',
        parentChildTypes: { 'k|wd': 'Guardian' } }
];
const linkGraph = context.buildPersonRelationshipGraph('', [...linkPeople.values()], linkFamilies, linkLookup);
const linkLabel = (relation, id, language = 'en', family = null) => context.formatKinshipLabel(
    context.kinshipLinkDescriptor(linkGraph, 'k', relation, id, { family, lookupPerson: linkLookup }), { lng: language });
assert.deepEqual(['fa', 'af', 'sd'].map(id => linkLabel('parent', id)), ['Father', 'Adoptive father', 'Stepfather']);
assert.deepEqual(['fa', 'af', 'sd'].map(id => linkLabel('parent', id, 'ru')), ['Отец', 'Приёмный отец', 'Отчим']);
assert.deepEqual(['hs', 'as', 'ss'].map(id => linkLabel('sibling', id, 'ru')), ['Брат', 'Приёмная сестра', 'Сводная сестра']);
assert.deepEqual(['ch', 'wd'].map(id => linkLabel('child', id)), ['Son', 'Ward']);
assert.equal(linkLabel('partner', 'mo', 'ru', linkFamilies[3]), 'Бывшая партнёрша');

// Cousin pairs across a relationship diagram's arch (#1008), worded as a pair.
assert.deepEqual([1, 2, 3, 21].map(cousin => context.formatKinshipCousinPair(cousin, { lng: 'en' })),
    ['First cousins', 'Second cousins', 'Third cousins', '21st cousins']);
assert.deepEqual([1, 2, 3, 21].map(cousin => context.formatKinshipCousinPair(cousin, { lng: 'ru' })),
    ['Двоюродные', 'Троюродные', '4-юродные', '22-юродные']);

console.log('Kinship engine and English and Russian relationship labels passed.');
