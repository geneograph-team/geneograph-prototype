'use strict';

// Typed project links are cleaned after every committed edit (#1040): a link whose end was
// deleted, or belongs to another project, is removed; links to records that exist, and to a
// timeline row that is only off for a while, stay.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sampleData = {
    people: [{ id: 'ann', projectId: 'p' }, { id: 'bob', projectId: 'q' }],
    notes: [{ id: 'note', projectId: 'p' }],
    events: [{ id: 'event-ann-birth', projectId: 'p' }],
    links: []
};
const context = vm.createContext({
    sampleData, state: {}, invalidateLinkedPlaceDismissals() {}, updatePrototypeSessionUnloadGuard() {},
    derivedEventIdentities: () => new Map([['event-dormant', 'p']])
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/core/bootstrap.js'), 'utf8')
    .split('function prototypeSessionBeforeUnload')[0], context);

const link = (id, fromType, fromId, toType, toId) => ({ id, projectId: 'p', fromType, fromId, toType, toId, label: '' });
sampleData.links = [
    link('kept', 'person', 'ann', 'note', 'note'),
    link('event', 'event', 'event-ann-birth', 'note', 'note'),
    link('dormant', 'event', 'event-dormant', 'person', 'ann'),
    link('deleted-person', 'person', 'gone', 'note', 'note'),
    link('foreign-person', 'note', 'note', 'person', 'bob'),
    link('unknown-type', 'thing', 'x', 'note', 'note')
];
let invalidated = 0;
vm.runInContext('finishPrototypeSessionEdit', context)(() => { invalidated++; }, []);
assert.deepEqual(sampleData.links.map(item => item.id), ['kept', 'event', 'dormant']);
assert.equal(invalidated, 1);
// Nothing to clean leaves the same array.
const same = sampleData.links;
vm.runInContext('finishPrototypeSessionEdit', context)(() => {}, []);
assert.equal(sampleData.links, same);

console.log('Project link cleanup: deleted, foreign and unknown ends removed; live and dormant ends kept.');
