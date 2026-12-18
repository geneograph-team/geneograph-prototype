'use strict';

// Deleting a partner: the survivor keeps the children, never the couple's marriage, so a later
// partner or single-parent child cannot inherit it (#1031).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('./relationship-files.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const context = installI18n(vm.createContext({
    console,
    state: { language: 'en', treeProjectViews: {} },
    sampleData: {},
    icon: new Proxy({}, { get: () => '' }),
    escapeHtml: value => String(value ?? ''),
    currentProjectId: () => 'p'
}));
vm.runInContext("function getPerson(id) { return sampleData.people.find(person => person.id === id) || null; }", context);
for (const file of ['shared/person-name-helpers.js', 'shared/relationships.js', 'modules/people/relationships.js',
    'shared/parentage-rules.js', ...relationshipFiles.files('relationship-editor').map(file => file + '.js'),
    'modules/people/controls.js'])
    vm.runInContext(read(file), context, { filename: file });
vm.runInContext(`
getPeople = projectId => sampleData.people.filter(person => person.projectId === projectId);
treeDefaultPersonId = () => '';
projectActivityPersonLabelInfo = person => ({ label: person.id });
removeSourceLinksForTargets = recordProjectMutation = markPrototypeProjectsEdited = () => {};
clearPeopleSelection = closeModal = render = showToast = markPrototypeSessionEdited = () => {};
recordProjectActivity = notifyProjectInsightsDirty = pruneOrphanedReviewDismissals = () => {};
rebuildSampleEventsAndPruneSourceLinks = () => { sampleData.events = []; };
`, context);

function reset()
{
    const person = (id, gender) => ({ id, projectId: 'p', gender, livingStatus: 'Living',
        names: { first: id, last: 'Example' }, events: [], attributes: [], notes: [], citations: [] });
    const family = (id, a, b, childIds, events) => ({ id, projectId: 'p', type: 'family', partnerAId: a, partnerBId: b,
        partnerARoleHint: 'HUSB', partnerBRoleHint: 'WIFE', relationshipType: 'Married', relationshipStatus: 'active',
        childIds, parentChildTypes: Object.fromEntries(childIds.flatMap(child => [[a + '|' + child, 'Biological'],
            [b + '|' + child, 'Biological']])), events, attributes: [], notes: [], citations: [], mediaIds: [] });
    Object.assign(context.sampleData, {
        people: [person('silver', 'male'), person('luna', 'female'), person('oliver', 'male'),
            person('pearl', 'male'), person('opal', 'female'), person('zed', 'female'), person('kid', 'male')],
        families: [
            family('silver-luna', 'silver', 'luna', ['oliver'], [{ id: 'marriage', gedcomTag: 'MARR' },
                { id: 'count', gedcomTag: 'NCHI', description: '1' }]),
            family('pearl-opal', 'pearl', 'opal', [], [{ id: 'marriage', gedcomTag: 'MARR' }])
        ],
        media: [], archiveFiles: [], notes: [], boards: [], placeSavedFilters: [], links: [], sourceLinks: [],
        reviewDismissals: [], events: [], projects: [{ id: 'p', defaultPersonId: '' }]
    });
}
const family = id => context.sampleData.families.find(item => item.id === id);
const plain = value => JSON.parse(JSON.stringify(value));

// With children the record stays as their single-parent family; only the recorded child count survives.
reset();
context.deletePeopleRecordsWithDiagnosticsBody(['luna']);
const kept = family('silver-luna');
assert.deepEqual([kept.partnerAId, kept.partnerBId, kept.partnerBRoleHint], ['silver', '', '']);
assert.equal(kept.relationshipType, 'Single parent');
assert.deepEqual(plain(kept.events), [{ id: 'count', gedcomTag: 'NCHI', description: '1' }]);
assert.deepEqual(plain(kept.parentChildTypes), { 'silver|oliver': 'Biological' });

// A new partner who takes on the children does not take on the deleted partner's marriage.
let result = context.connectPeopleByRelationship({ anchorPersonId: 'silver', relativePersonId: 'zed', relationshipType: 'partner' });
assert.equal(result.ok, true, result.message);
assert.equal(result.family.id, 'silver-luna');
assert.deepEqual(result.family.events.map(event => event.gedcomTag), ['NCHI']);

// Without children and anything else recorded, the family goes, so a later child gets a family of its own.
reset();
context.deletePeopleRecordsWithDiagnosticsBody(['opal']);
assert.equal(family('pearl-opal'), undefined);
result = context.connectPeopleByRelationship({ anchorPersonId: 'pearl', relativePersonId: 'kid', relationshipType: 'child',
    parentFamilySelection: vm.runInContext('SINGLE_PARENT_FAMILY_CHOICE', context) });
assert.equal(result.ok, true, result.message);
assert.notEqual(result.family.id, 'pearl-opal');
assert.equal(result.family.relationshipType, 'Unknown relationship');

// A childless family with its own notes stays, as a single-parent record without the couple's events.
reset();
family('pearl-opal').notes = ['note'];
context.deletePeopleRecordsWithDiagnosticsBody(['opal']);
assert.deepEqual(plain([family('pearl-opal').relationshipType, family('pearl-opal').events, family('pearl-opal').notes]),
    ['Single parent', [], ['note']]);

console.log('Partner deletion: children kept, couple events dropped, empty family removed passed.');
