'use strict';

// Merging two records of one person (#1041): the planner reads only, the merge applies a
// whole valid project or nothing, and no reference to the removed person remains.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const relationshipFiles = require('./relationship-files.cjs');
const section = require('../geneograph/source-section.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const activity = [];
const dirty = [];
const forgotten = [];
const warnings = [];
const context = installI18n(vm.createContext({
    console: { ...console, warn: (...args) => warnings.push(args) }, structuredClone, window: { addEventListener() {} },
    document: { documentElement: { lang: 'en' } },
    state: { language: 'en', treeProjectViews: {}, currentProjectId: 'p' },
    icon: new Proxy({}, { get: () => '' }),
    currentProjectId: () => 'p',
    projectActivityPersonLabelInfo: person => ({ name: person.id, labelKey: '' }),
    recordProjectActivity: entry => activity.push(entry),
    notifyProjectInsightsDirty: (projectId, change) => dirty.push([projectId, ...change.personIds]),
    geneoForgetBoardHistory: boards => forgotten.push(...boards.map(board => board.id)),
    clearPeopleSelection: () => {}, markPrototypeSessionEdited: () => {}
}));
for (const file of ['seed/sample-data', 'shared/genealogy-dates', 'modules/places/place-record-helpers',
    'shared/person-name-helpers', 'shared/relationships', 'shared/rich-text', 'modules/people/relationships', 'shared/parentage-rules',
    'shared/tree-seed-model', 'modules/people/person-form-fields', 'modules/archive/archive-sources', 'core/validation',
    'core/project-board-validation', ...relationshipFiles.files('relationship-editor'), 'modules/people/person-editor',
    'modules/people/person-merge'])
    vm.runInContext(read(file + '.js'), context, { filename: file });
vm.runInContext(section(read('core/state-tree-core.js'), 'rewriteSessionRecordReferences', 'treeProjectViewState'), context);
const insights = read('shared/project-insights.js');
vm.runInContext(insights.slice(insights.indexOf('function pruneOrphanedReviewDismissals(')), context);
// Board internals are checked by their own tests; here a board only links people.
vm.runInContext(`validateProjectBoard = (board, indexes, errors) =>
{
    for (const person of board.diagram.people)
        if (person.treePersonId && !indexes.get('people').has(person.treePersonId)) errors.push('board person ' + person.treePersonId);
};`, context);

const stamp = '2026-01-01T00:00:00.000Z';
const date = text => context.normalizeGenealogyDateInput(text);
function person(id, values = {})
{
    return { id, projectId: 'p', createdAt: stamp, updatedAt: stamp, names: { first: 'Ann', last: 'Example' }, gender: 'unknown',
        livingStatus: 'Unknown', birth: date(''), death: date(''), meta: {}, profile: { alternativeNames: null },
        attributes: [], events: [], notes: [], citations: [], ...values };
}
function family(id, a, b, childIds = [], values = {})
{
    return { id, projectId: 'p', type: 'family', partnerAId: a, partnerBId: b, partnerARoleHint: '', partnerBRoleHint: '',
        relationshipType: b ? 'Married' : 'Single parent', relationshipStatus: b ? 'active' : 'unknown', childIds,
        parentChildTypes: Object.fromEntries(childIds.flatMap(child => [a, b].filter(Boolean).map(parent => [`${parent}|${child}`, 'Biological']))),
        events: [], attributes: [], notes: [], citations: [], mediaIds: [], ...values };
}
const marriage = id => ({ id, gedcomTag: 'MARR', eventType: 'Marriage', typeLabel: '', date: date('1920'), relationshipManagedRole: 'start' });
const link = (id, sourceId, targetType, targetId) => ({ id, projectId: 'p', sourceId, targetType, targetId });
const data = vm.runInContext('sampleData', context);

function reset(people, families = [], extra = {})
{
    for (const key of vm.runInContext('PROJECT_OWNED_COLLECTIONS', context)) data[key] = [];
    Object.assign(data, {
        projects: [{ id: 'p', name: 'Project', defaultPersonId: 'b', createdAt: stamp, modifiedAt: stamp },
            { id: 'q', name: 'Other', defaultPersonId: '', createdAt: stamp, modifiedAt: stamp }],
        people, families, ...extra
    });
    data.events = context.buildSampleEvents();
    activity.length = dirty.length = forgotten.length = warnings.length = 0;
}
const snapshot = () => JSON.stringify(data);
const plan = (choices, keep = 'a', remove = 'b') => context.planPersonMerge('p', keep, remove, choices);
const codes = result => plain(result.blockers.map(item => item.code));
const merge = (choices, keep = 'a', remove = 'b') =>
{
    const result = context.mergePeople('p', keep, remove, choices);
    assert.deepEqual(warnings, [], 'the merged project is valid');
    return result;
};
const get = (key, id) => data[key].find(item => item.id === id);
// Refuses without touching anything.
function blocked(expected, choices)
{
    const before = snapshot();
    assert.deepEqual(codes(plan(choices)), expected);
    assert.equal(context.mergePeople('p', 'a', 'b', choices).ok, false);
    assert.equal(snapshot(), before, expected + ' changes nothing');
}

// Single values: empty ones are filled, conflicts keep the kept record unless picked.
const recorded = () => [
    person('a', { names: { first: 'Anna', last: 'Example' }, gender: 'female', birth: { ...date('1900'), placeText: 'Pawford' } }),
    person('b', { names: { first: 'Ann', middle: 'May', last: 'Example' }, livingStatus: 'Deceased', birth: { ...date('1901'), placeText: 'Pawford' },
        death: { ...date('1950'), cause: 'Age' }, profile: { alternativeNames: 'Annie', biography: { body: 'Life', bodyDelta: { ops: [{ insert: 'Life\n' }] }, updatedAt: stamp } } })
];
reset(recorded());
let before = snapshot();
let result = plan();
assert.deepEqual(plain(result.fields.map(field => field.key)),
    ['first', 'middle', 'alternativeNames', 'gender', 'livingStatus', 'birthDate', 'deathDate', 'deathCause', 'biography']);
assert.equal(snapshot(), before, 'planning, and so cancelling, changes nothing');
const live = get('people', 'a');
assert.equal(merge({ picks: { birthDate: 'b' } }).ok, true);
assert.equal(get('people', 'a'), live, 'the kept record keeps its identity');
assert.equal(get('people', 'b'), undefined);
assert.deepEqual(plain(live.names), { first: 'Anna', last: 'Example', middle: 'May' });
assert.equal(live.gender, 'female');
assert.equal(live.livingStatus, 'Deceased');
assert.equal(live.birth.first.year, 1901);
assert.equal(live.birth.placeText, 'Pawford');
assert.deepEqual([live.death.first.year, live.death.cause], [1950, 'Age']);
assert.equal(live.profile.biography.body, 'Life');
assert.equal(get('projects', 'p').defaultPersonId, 'a');
assert.deepEqual(plain(activity.map(item => [item.category, item.action, item.targetId])), [['person', 'merged', 'a']]);
assert.deepEqual(plain(dirty), [['p', 'a', 'b']], 'the review rechecks both people');

// Picking an empty side clears the value.
reset(recorded());
merge({ picks: { alternativeNames: 'a', middle: 'a', gender: 'b' } });
assert.deepEqual([get('people', 'a').names.middle || '', get('people', 'a').profile.alternativeNames, get('people', 'a').gender], ['', null, 'unknown']);

// "Living" gives way to a death record by default, and cannot be kept beside one.
reset([person('a', { livingStatus: 'Living' }), person('b', { livingStatus: 'Deceased', death: date('1950') })]);
assert.deepEqual(codes(plan()), []);
blocked(['living'], { picks: { livingStatus: 'a' } });

// Facts: an exact duplicate is folded with its evidence, the rest is added or left out.
const job = (id, value, citations = []) => ({ id, tag: 'OCCU', value, company: '', fromDate: date('1920'), toDate: null, placeId: null, citations });
const baptism = (id, text) => ({ id, gedcomTag: 'BAPM', eventType: 'Baptism', date: date(text), placeId: null, placeText: '' });
const note = (id, values) => ({ id, projectId: 'p', title: id, body: '', bodyDelta: null, bodyFormat: '', favorite: false,
    archived: false, checklist: [], createdAt: stamp, updatedAt: stamp, collectionIds: [], relatedNoteIds: [], linkedPersonIds: [], linkedEventIds: [],
    linkedPlaceIds: [], linkedPhotoIds: [], linkedArchiveFileIds: [], ...values });
const source = id => ({ id, projectId: 'p', title: id, category: '', providedBy: '', reference: '', url: '', accessedDate: '', notes: '',
    favorite: false, createdAt: stamp, updatedAt: stamp });
const withFacts = () => reset([
    person('a', { attributes: [job('a1', 'Baker', ['one'])], events: [baptism('abap', '1900')] }),
    person('b', { attributes: [job('b1', 'Baker', ['two']), job('b2', 'Miller'), job('b3', 'Sailor')], events: [baptism('bbap', '1901')] })
], [], {
    sources: [source('s1'), source('s2')],
    sourceLinks: [link('l1', 's1', 'event', 'event-a1'), link('l2', 's1', 'event', 'event-b1'), link('l3', 's2', 'event', 'event-b1'),
        link('l4', 's1', 'event', 'event-b2'), link('l5', 's1', 'event', 'event-b3'), link('l6', 's1', 'event', 'event-bbap'),
        link('l7', 's1', 'event', 'event-b-birth')],
    notes: [note('n', { linkedEventIds: ['event-b1', 'event-a1', 'event-b3'] })]
});
withFacts();
assert.deepEqual(plain(plan().facts.map(item => [item.fact.id, item.sameAs])), [['b1', 'a1'], ['b2', ''], ['b3', '']]);
merge({ excludedFactIds: ['b3'] });
assert.deepEqual(plain(get('people', 'a').attributes.map(fact => [fact.id, fact.citations])), [['a1', ['one', 'two']], ['b2', []]]);
assert.deepEqual(plain(get('people', 'a').events.map(fact => fact.id)), ['abap'], 'a person has one baptism');
assert.deepEqual(plain(data.sourceLinks.map(item => [item.id, item.targetId])),
    [['l1', 'event-a1'], ['l3', 'event-a1'], ['l4', 'event-b2'], ['l6', 'event-abap'], ['l7', 'event-a-birth']]);
assert.deepEqual(plain(get('notes', 'n').linkedEventIds), ['event-a1']);
withFacts();
merge({ picks: { baptism: 'b' } });
assert.deepEqual(plain(get('people', 'a').events.map(fact => fact.id)), ['bbap']);
assert.equal(get('sourceLinks', 'l6').targetId, 'event-bbap');

// Distinct families move as they are.
const relatives = ['x', 'y', 'c', 'd', 'm', 'f', 'g'].map(id => person(id));
reset([person('a'), person('b'), ...relatives],
    [family('fa', 'a', 'x', ['c'], { events: [marriage('m1')] }), family('fb', 'b', 'y', ['d'], { events: [marriage('m2')] }),
        family('parents', 'm', 'f', ['b'])]);
assert.deepEqual(plain(plan().relatives), { parents: ['m', 'f'], partners: ['y'], children: ['d'] });
merge();
assert.deepEqual(plain(data.families.map(item => [item.id, item.partnerAId, item.partnerBId, item.childIds])),
    [['fa', 'a', 'x', ['c']], ['fb', 'a', 'y', ['d']], ['parents', 'm', 'f', ['a']]]);
assert.deepEqual(plain(get('families', 'fb').parentChildTypes), { 'a|d': 'Biological', 'y|d': 'Biological' });

// The same partner twice: one record with content takes the other in; two are left to the user.
const sharedPartner = (first, second) => reset([person('a'), person('b'), ...relatives],
    [family('fa', 'a', 'x', ['c'], first), family('fb', 'x', 'b', ['c', 'd'], second)], {
        sources: [source('s1')],
        sourceLinks: [link('l1', 's1', 'event', 'event-fb-m2'), link('l2', 's1', 'event', 'event-fb-d-child-birth')].slice(second.events ? 0 : 1),
        links: [{ id: 'k', projectId: 'p', fromType: 'family', fromId: 'fb', toType: 'person', toId: 'b', label: '' }]
    });
sharedPartner({}, { events: [marriage('m2')] });
merge();
assert.deepEqual(plain(data.families.map(item => [item.id, item.childIds, item.events.map(event => event.id)])), [['fa', ['c', 'd'], ['m2']]]);
assert.deepEqual(plain(data.sourceLinks.map(item => item.targetId)), ['event-fa-m2', 'event-fa-d-child-birth']);
assert.deepEqual(plain(data.links.map(item => [item.fromId, item.toId])), [['fa', 'a']]);
sharedPartner({ events: [marriage('m1')] }, {});
merge();
assert.deepEqual(plain(data.families.map(item => [item.id, item.childIds, item.events.map(event => event.id)])), [['fa', ['c', 'd'], ['m1']]]);
sharedPartner({ events: [marriage('m1')] }, { events: [marriage('m2')] });
blocked(['sharedPartner']);

// A parent link both records hold stays once; contradicting parentage is refused.
reset([person('a'), person('b'), ...relatives], [family('two', 'm', 'f', ['a', 'c']), family('one', 'm', '', ['b'])]);
merge();
assert.deepEqual(plain(data.families.map(item => [item.id, item.childIds])), [['two', ['a', 'c']]]);
reset([person('a'), person('b'), ...relatives], [family('siblings', 'm', 'f', ['a', 'b'])]);
merge();
assert.deepEqual(plain([get('families', 'siblings').childIds, Object.keys(get('families', 'siblings').parentChildTypes)]), [['a'], ['m|a', 'f|a']]);
reset([person('a'), person('b'), ...relatives], [family('siblings', 'm', 'f', ['a', 'b'])]);
get('families', 'siblings').parentChildTypes['m|b'] = 'Adoptive';
blocked(['parentage']);

// Impossible families.
reset([person('a'), person('b')], [family('couple', 'a', 'b')]);
blocked(['partners']);
reset([person('a'), person('b')], [family('line', 'a', '', ['b'])]);
blocked(['parentChild']);
reset([person('a'), person('b'), ...relatives], [family('f1', 'a', '', ['c']), family('f2', 'c', '', ['b'])]);
blocked(['cycle']);
reset([person('a'), person('b'), ...relatives], [family('f1', 'm', 'f', ['a']), family('f2', 'g', '', ['b'])]);
blocked(['parents']);
reset([person('a'), person('b'), person('m', { gender: 'female' }), person('g', { gender: 'female' })],
    [family('f1', 'm', '', ['a']), family('f2', 'g', '', ['b'])]);
blocked(['parents']);

// Only two available people of the same project.
reset([person('a'), { ...person('b'), projectId: 'q' }]);
blocked(['unavailable']);
assert.deepEqual(codes(plan({}, 'a', 'a')), ['unavailable']);

// Every reference moves once, and a project that uses the same IDs is left alone.
const region = { x: 0, y: 0, width: 0.5, height: 0.5 };
const photo = { id: 'photo', projectId: 'p', kind: 'photo', title: '', filename: 'p.jpg', mimeType: '', personIds: ['a', 'b'], personRegions: { b: region },
    albumIds: [], date: null, placeId: null, placeText: '', caption: '', favorite: false, createdAt: stamp, updatedAt: stamp };
const file = { id: 'file', projectId: 'p', name: 'f', kind: 'img', type: '', mimeType: '', width: 1, height: 1, sizeBytes: 0, favorite: false, description: '',
    addedAt: stamp, updatedAt: stamp, folderId: null, documentPlaceId: null, linkedPersonIds: ['b'], linkedEventIds: ['event-b-death'], linkedNoteIds: [],
    linkedPlaceIds: [], personRegions: { b: region } };
const filter = { id: 'saved', projectId: 'p', name: 'f', description: '', createdAt: stamp, updatedAt: stamp,
    filters: { personId: 'b', surname: '', yearFrom: '', yearTo: '', eventType: '', country: '', mapped: 'all' } };
const dismissal = (id, targetKey, personIds) => ({ id, projectId: 'p', ruleId: 'potential-duplicate-people', ruleVersion: 1, targetKey,
    targetRefs: { personIds, familyIds: [], eventIds: [] }, evidenceFingerprint: 'x', dismissedAt: stamp });
const references = () => reset([person('a'), person('b'), person('c'), { ...person('b'), projectId: 'q' }], [], {
    media: [structuredClone(photo), { ...structuredClone(photo), projectId: 'q' }], archiveFiles: [structuredClone(file)],
    notes: [note('n', { linkedPersonIds: ['b', 'a'] })], placeSavedFilters: [structuredClone(filter)], sources: [source('s1')],
    sourceLinks: [link('l1', 's1', 'person', 'a'), link('l2', 's1', 'person', 'b')],
    links: [{ id: 'k1', projectId: 'p', fromType: 'person', fromId: 'a', toType: 'person', toId: 'b', label: '' },
        { id: 'k2', projectId: 'p', fromType: 'note', fromId: 'n', toType: 'person', toId: 'b', label: '' }],
    boards: [{ id: 'board', projectId: 'p', diagram: { people: [{ id: 'card', treePersonId: 'b' }] } }],
    reviewDismissals: [dismissal('d1', 'pair:a|b', ['a', 'b']), dismissal('d2', 'pair:b|c', ['b', 'c'])]
});
references();
Object.assign(context.state, { selectedPeopleId: 'b', selectedPersonId: 'b', treeCenterTargetId: 'b',
    treeProjectViews: { p: { focusPersonId: 'b', recentPersonIds: ['b', 'a'] } }, peopleFilters: { relativesOf: 'b' } });
const other = JSON.stringify([data.people.filter(item => item.projectId === 'q'), data.media.filter(item => item.projectId === 'q')]);
const card = get('boards', 'board').diagram.people[0];
merge();
assert.equal(JSON.stringify([data.people.filter(item => item.projectId === 'q'), data.media.filter(item => item.projectId === 'q')]), other);
assert.deepEqual(plain([get('media', 'photo').personIds, get('media', 'photo').personRegions]), [['a'], { a: region }]);
assert.deepEqual(plain([get('archiveFiles', 'file').linkedPersonIds, get('archiveFiles', 'file').linkedEventIds, get('archiveFiles', 'file').personRegions]),
    [['a'], ['event-a-death'], { a: region }]);
assert.deepEqual(plain(get('notes', 'n').linkedPersonIds), ['a']);
assert.equal(get('placeSavedFilters', 'saved').filters.personId, 'a');
assert.deepEqual(plain(data.sourceLinks.map(item => [item.id, item.targetId])), [['l1', 'a']]);
assert.deepEqual(plain(data.links.map(item => [item.id, item.toId])), [['k2', 'a']]);
assert.deepEqual([card.treePersonId, get('boards', 'board').diagram.people[0] === card], ['a', true]);
assert.deepEqual(forgotten, ['board']);
assert.deepEqual(plain(data.reviewDismissals.map(item => [item.targetKey, item.targetRefs.personIds])), [['pair:a|c', ['a', 'c']]]);
assert.deepEqual(plain([context.state.selectedPeopleId, context.state.selectedPersonId, context.state.treeCenterTargetId, context.state.treeProjectViews.p,
    context.state.peopleFilters.relativesOf]), ['a', 'a', 'a', { focusPersonId: 'a', recentPersonIds: ['a'] }, 'a']);
assert.ok(data.events.every(event => event.projectId !== 'p' || !event.personIds.includes('b')));

// A result the project validator refuses is not applied at all.
references();
get('notes', 'n').title = 7;
before = snapshot();
result = context.mergePeople('p', 'a', 'b');
assert.deepEqual([result.ok, codes(result)], [false, ['invalid']]);
assert.equal(snapshot(), before);
assert.equal(activity.length, 0);

// The dialog: only differing values, the facts to add, what moves and why a merge is refused.
let dialog = null;
let opened = '';
Object.assign(context, {
    openRecordMergeModal: options => { dialog = options; }, renderPersonAvatar: () => '', showToast() {}, closeModal() {},
    openPeopleProfileFromRow: id => { opened = id; }, photoDisplayTitle: photo => photo?.title || '',
    i18nLanguage: () => 'en', timelineYearFromValue: value => value?.first?.year ? String(value.first.year) : ''
});
vm.runInContext(read('modules/people/person-repeatable-facts.js'), context, { filename: 'person-repeatable-facts' });
vm.runInContext(read('modules/people/biography.js'), context, { filename: 'biography' });
vm.runInContext(read('modules/people/person-merge-dialog.js'), context, { filename: 'person-merge-dialog' });
reset([person('a', { names: { first: '<b>Anna', last: 'Example' } }), person('b', { attributes: [job('b1', 'Baker')] }), person('x')],
    [family('fb', 'b', 'x', [])], { notes: [note('n', { linkedPersonIds: ['b'] })] });
context.openPersonMergeModal('p', 'a', 'b');
assert.deepEqual(plain(dialog.fields('a', 'b').map(field => [field.label, field.texts])), [['First name', { a: '<b>Anna', b: 'Ann' }]]);
assert.deepEqual(plain(dialog.items('a', 'b')), [{ key: 'b1', label: 'Occupation', text: 'Baker · 1920 – …' }]);
assert.doesNotMatch(dialog.renderCard('a'), /<b>/);
const draft = { keepId: 'a', removeId: 'b', picks: {}, excluded: ['b1'] };
const shown = plain(dialog.review(draft));
assert.deepEqual(shown.errors, []);
assert.match(shown.notes.join(' '), /Partners: Ann Example.*1 linked record/);
assert.equal(dialog.confirm(draft), true);
assert.deepEqual([opened, get('people', 'b'), get('people', 'a').attributes.length], ['a', undefined, 0]);
reset([person('a'), person('b')], [family('couple', 'a', 'b')]);
context.openPersonMergeModal('p', 'a', 'b');
assert.match(plain(dialog.review(draft)).errors.join(), /recorded as partners/);
assert.equal(dialog.confirm(draft), false);
for (const code of ['unavailable', 'partners', 'parentChild', 'sharedPartner', 'parentage', 'cycle', 'parents', 'living', 'invalid'])
    for (const language of ['en', 'ru'])
        assert.ok(JSON.parse(fs.readFileSync(path.join(__dirname, `../../locales/${language}/people.json`), 'utf8')).merge.blocked[code], code);

console.log('Person merge: values, facts, families, references, refusals and atomic application passed.');
