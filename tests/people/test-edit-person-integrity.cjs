'use strict';

// Edit Person and Add Person keep the project consistent (#1039): a gender change that
// would give a child two biological mothers or fathers is refused, and the save checkpoint
// puts every collection and touched record back after a failure.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('./relationship-files.cjs');
const section = require('../geneograph/source-section.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const context = installI18n(vm.createContext({
    console, structuredClone,
    state: { language: 'en', treeProjectViews: {} },
    sampleData: {},
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    currentProjectId: () => 'p'
}));
vm.runInContext("function getPerson(id) { return sampleData.people.find(person => person.id === id) || null; }", context);
for (const file of ['shared/person-name-helpers.js', 'shared/relationships.js', 'modules/people/relationships.js',
    'shared/parentage-rules.js', ...relationshipFiles.files('relationship-editor').map(file => file + '.js')])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext(section(read('modules/people/person-editor.js'), 'editPersonGenderParentConflict', 'saveEditPersonModalValues'), context);

const person = (id, gender) => ({ id, projectId: 'p', gender, livingStatus: 'Living',
    names: { first: id, last: 'Example' }, events: [], attributes: [], notes: [], citations: [] });
const family = (id, a, b, childIds, types, hints = {}) => ({ id, projectId: 'p', type: 'family', partnerAId: a, partnerBId: b,
    ...hints, relationshipType: 'Married', relationshipStatus: 'active', childIds, parentChildTypes: types,
    events: [], attributes: [], notes: [], citations: [], mediaIds: [] });
function reset()
{
    Object.assign(context.sampleData, {
        people: [person('dad', 'male'), person('mum', 'female'), person('kid', 'male'), person('step', 'unknown')],
        families: [
            family('dad-mum', 'dad', 'mum', ['kid'], { 'dad|kid': 'Biological', 'mum|kid': 'Biological' }),
            family('step-only', 'step', '', ['kid'], { 'step|kid': 'Adoptive' })
        ],
        places: [], placeIssues: [], media: [], archiveFiles: [], notes: [], sources: [], sourceLinks: []
    });
}
const conflict = (id, gender) => context.editPersonGenderParentConflict(context.getPerson(id), gender);

reset();
assert.equal(conflict('dad', 'female')?.role, 'mother', 'The father cannot become a second biological mother');
assert.equal(conflict('dad', 'female')?.child.id, 'kid');
assert.equal(conflict('mum', 'male')?.role, 'father');
assert.equal(conflict('dad', 'male'), null, 'An unchanged gender is fine');
assert.equal(conflict('dad', 'unknown'), null, 'Unknown gives no role');
assert.equal(conflict('step', 'female'), null, 'An adoptive parent has no biological role');
// A family that records the role keeps it whatever the gender.
context.sampleData.families[0].partnerARoleHint = 'HUSB';
assert.equal(conflict('dad', 'female'), null);
// Only biological links count on the other side too.
reset();
context.sampleData.families[0].parentChildTypes['mum|kid'] = 'Foster';
assert.equal(conflict('dad', 'female'), null);

// The checkpoint restores collections, records changed in place and removed records.
reset();
const data = context.sampleData;
data.media.push({ id: 'photo', projectId: 'p', personIds: ['kid'] });
const before = JSON.stringify(data);
const peopleArray = data.people;
const restore = context.peopleSaveCheckpoint('kid', 'p');
data.people[2].names.first = 'Changed';
data.people[2].extra = true;
data.families[0].childIds.push('new');
data.places.push({ id: 'created', projectId: 'p', name: 'Created' });
data.media[0].personIds = [];
data.people = data.people.filter(item => item.id !== 'step');
restore();
assert.equal(JSON.stringify(data), before);
assert.equal(data.people, peopleArray, 'The same collection array is kept');

console.log('Edit Person integrity: gender change parent checks and save checkpoint passed.');
