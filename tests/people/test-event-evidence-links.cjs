'use strict';

// Evidence linked to a timeline row stays while its person, family or fact exists, even when the
// row is off for a while, and follows a child's birth into the family they stay in (#1033).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('./relationship-files.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const context = installI18n(vm.createContext({
    console,
    state: { language: 'en' },
    sampleData: {},
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    currentProjectId: () => 'p',
    getPlace: () => null,
    getPlaceDisplay: () => ''
}));
vm.runInContext("function getPerson(id) { return sampleData.people.find(person => person.id === id) || null; }", context);
for (const file of ['shared/genealogy-dates.js', 'shared/person-name-helpers.js', 'shared/relationships.js',
    'modules/people/relationships.js', 'shared/parentage-rules.js', 'shared/tree-seed-model.js',
    'modules/archive/archive-sources.js', 'core/validation.js', 'modules/people/person-form-fields.js',
    ...relationshipFiles.files('relationship-editor').map(file => file + '.js')])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext(`
commitFamilyMutation = () => rebuildSampleEventsAndPruneSourceLinks();
`, context);

const date = year => ({ state: 'known', dateType: 'Exact date', calendar: 'Gregorian',
    first: { year, month: null, day: null }, second: null, originalText: String(year) });
function reset()
{
    const person = (id, gender, livingStatus = 'Living') => ({ id, projectId: 'p', gender, livingStatus,
        names: { first: id, last: 'Example' }, birth: date(1900), death: livingStatus === 'Deceased' ? date(1980) : null,
        profile: {}, events: [], attributes: [], notes: [], citations: [] });
    const daisy = person('daisy', 'female', 'Deceased');
    daisy.attributes.push({ id: 'fact-1', tag: 'FACT', type: 'Graduation', value: '', citations: [], mediaIds: [] });
    Object.assign(context.sampleData, {
        projects: [{ id: 'p', name: 'Test' }],
        people: [daisy, person('silver', 'male'), person('luna', 'female'), person('oliver', 'male')],
        families: [{ id: 'fam', projectId: 'p', type: 'family', partnerAId: 'silver', partnerBId: 'luna',
            partnerARoleHint: 'HUSB', partnerBRoleHint: 'WIFE', relationshipType: 'Married', relationshipStatus: 'active',
            childIds: ['oliver'], parentChildTypes: { 'silver|oliver': 'Biological', 'luna|oliver': 'Biological' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: [] }],
        places: [], media: [], albums: [],
        notes: [{ id: 'note', projectId: 'p', linkedEventIds: ['event-daisy-death', 'event-fact-1', 'event-fam-oliver-child-birth'] }],
        archiveFiles: [], sources: [{ id: 'src', projectId: 'p' }],
        sourceLinks: [{ id: 'sl', projectId: 'p', sourceId: 'src', targetType: 'event', targetId: 'event-daisy-death' }],
        reviewDismissals: [], events: []
    });
    context.rebuildSampleEventsAndPruneSourceLinks();
}
const note = () => [...context.sampleData.notes[0].linkedEventIds];

// A death row that is off while the person is not Deceased keeps its note and citation.
reset();
const daisy = context.sampleData.people[0];
daisy.livingStatus = 'Unknown';
context.rebuildSampleEventsAndPruneSourceLinks();
assert.equal(context.sampleData.events.some(event => event.id === 'event-daisy-death'), false);
assert.deepEqual(note(), ['event-daisy-death', 'event-fact-1', 'event-fam-oliver-child-birth']);
assert.equal(context.sampleData.sourceLinks.length, 1);
daisy.livingStatus = 'Deceased';
context.rebuildSampleEventsAndPruneSourceLinks();
assert.equal(context.sampleData.events.some(event => event.id === 'event-daisy-death'), true);

// A custom fact without a type has no row, but keeps its links; deleting the fact drops them.
daisy.attributes[0].type = '';
context.rebuildSampleEventsAndPruneSourceLinks();
assert.ok(note().includes('event-fact-1'));
daisy.attributes = [];
context.rebuildSampleEventsAndPruneSourceLinks();
assert.equal(note().includes('event-fact-1'), false);

// Unlinking one parent moves the child's birth, with its evidence, into the other parent's family.
reset();
assert.equal(context.unlinkParentChildRelationship({ parentId: 'luna', childId: 'oliver', familyId: 'fam' }).ok, true);
const kept = context.sampleData.families.find(family => family.id !== 'fam' && family.childIds.includes('oliver'));
assert.ok(kept);
assert.ok(note().includes(`event-${kept.id}-oliver-child-birth`));
assert.equal(note().includes('event-fam-oliver-child-birth'), false);

console.log('Event evidence: off rows keep links, deleted facts drop them, moved births follow the child passed.');
