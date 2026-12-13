'use strict';
// Biographies (#878): saving, pasted addresses, validation and how Notes lists them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../../src', name), 'utf8');
const slice = (text, from, to) =>
{
    const start = text.indexOf(from), end = text.indexOf(to, start + from.length);
    assert.ok(start >= 0 && end > start, `Missing source: ${from}`);
    return text.slice(start, end);
};
const source = read('modules/people/biography.js')
    + slice(read('shared/rich-text.js'), '// An address typed without a scheme', 'function renderRichTextInline(')
    + slice(read('core/validation.js'), 'function validateProjectPersonBiography(', 'function validateProjectPersonIdentity(');
const assertions = String.raw`
const people = [
    { id: 'a', projectId: 'p', name: 'Ada', profile: {} },
    { id: 'b', projectId: 'p', name: 'Bea', profile: {} },
    { id: 'gone', projectId: 'p', name: 'Gone', profile: {}, deleted: true }
];
const state = { notesView: 'all', selectedNoteId: '' };
const commits = [], authored = [];
let translation = null;
const textOf = delta => delta.ops.map(operation => operation.insert).join('').replace(/\n$/, '');
const currentProjectId = () => 'p';
const getPerson = id => people.find(person => person.id === id) || null;
const normalizeRichTextDelta = delta => structuredClone(delta);
const plainTextFromRichTextDelta = textOf;
const richTextDeltasEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const richTextSafeLinkUrl = url => /^https?:/.test(url) ? url : '';
const localizedBuiltInSampleField = (type, person, field, { currentValue }) => translation ?? currentValue;
const transferLocalizedRichTextFormatting = () => ({ ops: [{ insert: 'Original', attributes: { bold: true } }, { insert: '\n' }] });
const markBuiltInSampleFieldAuthored = (person, field) => authored.push(person.id + ':' + field);
const markPrototypeSessionEdited = (projectId, domains) => commits.push(domains.join());
const acquireProjectReadModel = () => ({ read: (key, domains, build) => build('p') });
const projectPeopleIndex = () => ({ eligible: people.filter(person => !person.deleted) });
const notesAnyOf = (wanted, actual) => !wanted.length || actual.some(id => wanted.includes(id));
const personSearchTokens = query => [query];
const personSearchHaystack = person => person.name.toLowerCase();
const personSearchMatches = (tokens, haystack) => tokens.every(token => haystack.includes(token));
const delta = (insert, attributes) => ({ ops: [attributes ? { insert, attributes } : { insert }, { insert: '\n' }] });

// Saving
assert.equal(savePersonBiography('a', { ops: [{ insert: '\n' }] }), false, 'an empty biography stays absent');
assert.equal(savePersonBiography('gone', delta('x')), false, 'a deleted person is not written to');
assert.equal(savePersonBiography('a', delta('Parish index', { link: 'example.org/index' })), true);
assert.equal(getPerson('a').profile.biography.body, 'Parish index');
assert.equal(getPerson('a').profile.biography.bodyDelta.ops[0].attributes.link, 'https://example.org/index');
assert.equal(savePersonBiography('a', getPerson('a').profile.biography.bodyDelta), false, 'the same text is not saved again');
savePersonBiography('a', delta('Unsafe', { link: 'javascript:alert(1)' }));
assert.equal(getPerson('a').profile.biography.bodyDelta.ops[0].attributes, undefined, 'an unsafe link becomes plain text');
assert.equal(savePersonBiography('a', { ops: [{ insert: ' \n' }] }), true);
assert.equal(getPerson('a').profile.biography, null, 'clearing the text removes the biography');
assert.deepEqual(commits, ['biographies', 'biographies', 'biographies'], 'typing does not invalidate people results');

// Formatting a translated sample keeps its original text and stays translatable.
savePersonBiography('b', delta('Original'));
authored.length = 0;
translation = 'Translated';
savePersonBiography('b', delta('Translated', { bold: true }));
assert.equal(getPerson('b').profile.biography.body, 'Original');
assert.deepEqual(authored, []);
savePersonBiography('b', delta('Translated and edited'));
assert.equal(getPerson('b').profile.biography.body, 'Translated and edited');
assert.deepEqual(authored, ['b:profile.biography.body']);
translation = null;

// Pasted addresses
const links = text => linkRichTextAddresses([{ insert: text }]).filter(op => op.attributes).map(op => [op.insert, op.attributes.link]);
assert.deepEqual(links('See https://example.org/a_(b), and (www.example.org/x).'),
    [['https://example.org/a_(b)', 'https://example.org/a_(b)'], ['www.example.org/x', 'https://www.example.org/x']]);
assert.equal(linkRichTextAddresses([{ insert: 'a https://example.org b' }]).map(op => op.insert).join(''), 'a https://example.org b');
const linked = [{ insert: 'https://example.org', attributes: { link: 'https://example.org/other' } }];
assert.deepEqual(linkRichTextAddresses(linked), linked, 'an existing link is kept');
assert.equal(richTextLinkUrl('mailto:a@example.org'), 'mailto:a@example.org');
assert.equal(richTextLinkUrl('example.org:8080/x'), 'https://example.org:8080/x');

// Notes list
savePersonBiography('a', delta('Swans by the mill'));
const none = { recordType: 'all', personIds: [], placeIds: [], sourceId: '', collectionIds: [], connections: [] };
const listed = (filters, query = '', context = null) =>
    filteredNotesBiographies('p', { ...none, ...filters }, context, query).map(entry => entry.person.id).join();
assert.equal(listed({ recordType: 'notes' }), '');
assert.equal(listed({}), 'a,b');
assert.equal(listed({ recordType: 'biographies', personIds: ['b'] }), 'b');
assert.equal(listed({}, 'swans'), 'a');
assert.equal(listed({}, 'bea'), 'b');
assert.equal(listed({}, '', { type: 'person', id: 'a' }), 'a');
assert.equal(listed({}, '', { type: 'place', id: 'a' }), '');
for (const filter of [{ placeIds: ['x'] }, { sourceId: 'x' }, { collectionIds: ['x'] }, { connections: ['photos'] }])
    assert.equal(listed(filter), '', JSON.stringify(filter));
state.notesView = 'favorites';
assert.equal(listed({}), '', 'biographies belong to All notes only');
assert.equal(notesBiographyById('biography:a').person.id, 'a');
assert.equal(notesBiographyById('a'), null);

// Validation
const isProjectDataRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const validateProjectRichText = (value, format, path, errors) => { if (!Array.isArray(value?.ops)) errors.push(path); };
const problems = biography =>
{
    const errors = [];
    validateProjectPersonBiography(biography, 'b', { errors, rejectUnknownFields: (owner, record, allowed) =>
        Object.keys(record).filter(key => !allowed.includes(key)).forEach(key => errors.push(owner + '.' + key)) });
    return errors.length;
};
const valid = { body: 'Text', bodyDelta: delta('Text'), updatedAt: '2026-07-18T09:30:00Z' };
assert.equal(problems(valid), 0);
for (const change of [{ body: '' }, { body: 'Other' }, { bodyDelta: null }, { updatedAt: 'soon' }, { title: 'x' }])
    assert.equal(problems({ ...valid, ...change }), 1, JSON.stringify(change));
assert.equal(problems('Text'), 1);
`;
vm.runInNewContext(`${source}\n${assertions}`, { assert, structuredClone, console });
console.log('Person biography checks passed.');
