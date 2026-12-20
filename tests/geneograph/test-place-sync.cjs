'use strict';

// Place cards keep their own details (#876): local edits, the differences from
// the linked place, reviewed sync in both directions with Undo and Redo,
// linking and unlinking, place deletion and merge, and .ggboard files.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const section = require('./source-section.cjs');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const read = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const town = () => ({ id: 'p', projectId: 'p1', name: 'Old Town, Norfolk', alternativeNames: ['Oldtown'],
    coordinates: { lat: 52.5, lng: 1.25 }, approximateRadiusMeters: 2000, marker: { color: 'red' }, description: 'Keep me' });
const townDetails = () => ({ name: 'Old Town, Norfolk', alternativeNames: ['Oldtown'],
    coordinates: { lat: 52.5, lng: 1.25 }, approximateRadiusMeters: 2000 });

function createContext()
{
    const board = { id: 'b1', projectId: 'p1', diagram: { nodes: [] } };
    const undo = [];
    const toasts = [];
    const calls = { edited: 0, activity: 0, touched: 0 };
    const context = installI18n(vm.createContext({
        console, structuredClone,
        state: { language: 'en' },
        document: { documentElement: { lang: 'en' } },
        sampleData: { places: [town(), { id: 'q', projectId: 'p1', name: 'New Town', alternativeNames: [], coordinates: null },
            { id: 'x', projectId: 'p2', name: 'Old Town, Norfolk', alternativeNames: [], coordinates: null }], boards: [board] },
        cleanEditFieldValue: value => String(value ?? '').trim(),
        placeLocalizedDisplayText: place => place?.name || '',
        selectedGeneographBoard: () => board,
        getGeneographNode: id => board.diagram.nodes.find(node => node.id === id) || null,
        geneoPushHistory: () => undo.push(JSON.stringify(board.diagram)),
        geneoPushHistorySnapshot: snapshot => undo.push(snapshot),
        touchGeneographBoard: () => { calls.touched++; },
        markPrototypeSessionEdited: () => { calls.edited++; },
        recordProjectActivity: () => { calls.activity++; },
        renderGeneographEditorPreserveScroll() {},
        geneoToast: key => toasts.push(key),
        markBuiltInSampleFieldAuthored() {},
        clearPlaceReviewDismissals() {},
        PLACE_REVIEW_COORDINATE_ISSUE_TYPES: []
    }));
    context.geneoText = key => key;
    vm.runInContext(read('modules/places/place-record-helpers.js'), context);
    vm.runInContext(read('modules/places/editor.js'), context);
    vm.runInContext(read('modules/geneograph/geneograph-place-sync.js'), context);
    const records = read('modules/geneograph/geneograph-board-records.js');
    vm.runInContext(section(records, 'normalizeGeneographPlaceRef', 'normalizeGeneographBoardAsset'), context);
    vm.runInContext(section(read('modules/geneograph/geneograph-place-picker.js'), 'makeGeneographPlaceBoardOnly', 'openGeneographPlaceInPlaces'), context);
    vm.runInContext('markBuiltInSampleFieldAuthored = () => {}; clearPlaceReviewDismissals = () => {};', context);
    const add = placeRef => { const node = { id: `n${board.diagram.nodes.length}`, type: 'place', placeRef }; board.diagram.nodes.push(node); return node; };
    const place = id => context.sampleData.places.find(item => item.id === id);
    const linked = () => add(plain(context.geneoProjectPlaceRef(place('p'))));
    const resolve = node => context.resolveGeneographPlace(node);
    return { context, board, undo, toasts, calls, add, place, linked, resolve };
}

function testLocalEditsStayLocal()
{
    const { context, undo, place, linked, resolve, add, board } = createContext();
    const node = linked();
    assert.deepEqual(plain(resolve(node).differences), [], 'A new linked card matches its place');
    assert.equal(resolve(node).displayName, 'Old Town');
    const before = JSON.stringify(place('p'));
    assert.equal(context.saveGeneographPlaceDetails(node.id, { ...townDetails(), name: 'Canvas Town', coordinates: null }), true);
    assert.equal(JSON.stringify(place('p')), before, 'A card edit never changes the place');
    assert.deepEqual(plain(node.placeRef), { scope: 'project', id: 'p', name: 'Canvas Town', alternativeNames: ['Oldtown'],
        coordinates: null, approximateRadiusMeters: null }, 'The link stays and a radius needs a point');
    assert.deepEqual(plain(resolve(node).differences), ['name', 'location']);
    assert.equal(undo.length, 1, 'One Undo step');
    assert.equal(context.saveGeneographPlaceDetails(node.id, node.placeRef), false, 'An unchanged save does nothing');
    assert.equal(context.saveGeneographPlaceDetails(node.id, { name: '  ' }), false, 'A name is required');
    assert.equal(undo.length, 1);

    place('p').name = 'Renamed in Places';
    assert.equal(resolve(node).displayName, 'Canvas Town', 'A change in Places never changes the card');
    const reopened = plain(board);
    assert.equal(context.resolveGeneographPlace(reopened.diagram.nodes[0], reopened).displayName, 'Canvas Town');

    const local = add({ scope: 'board', name: 'Paris, France', alternativeNames: [], coordinates: null, approximateRadiusMeters: null });
    assert.equal(context.saveGeneographPlaceDetails(local.id, { name: 'Lyon, France', alternativeNames: ['Lugdunum'],
        coordinates: { lat: 45.76, lng: 4.84 }, approximateRadiusMeters: 500 }), true);
    assert.equal(resolve(local).displayName, 'Lyon');
    assert.equal(resolve(local).secondaryName, 'France');
    assert.deepEqual(plain(local.placeRef.alternativeNames), ['Lugdunum']);
    assert.deepEqual(plain(resolve(local).differences), [], 'A canvas-only place has nothing to compare');
}

function testReadForm()
{
    const { context } = createContext();
    const stored = { ...townDetails(), coordinates: { lat: 52.123456789, lng: 1.25 } };
    const shown = { ...stored, name: 'Старый город', alternativeNames: ['Олдтаун'] };
    const values = { name: shown.name, alternativeNames: shown.alternativeNames.join('\n'), ...plain(context.geneoPlaceLocationText(stored)) };
    const readForm = changes => context.geneoReadPlaceForm({ ...values, ...changes }, shown, stored);
    assert.deepEqual(plain(readForm({}).details), stored, 'Untouched text keeps the stored values');
    assert.equal(readForm({ name: '' }).field, 'name');
    assert.equal(readForm({ latitude: '95' }).field, 'latitude');
    assert.equal(readForm({ latitude: '', longitude: '' }).field, 'latitude', 'A radius needs a point');
    assert.equal(readForm({ radius: 'far' }).field, 'radius');
    assert.equal(readForm({ radius: '' }).field, 'radius', 'An approximate area needs a radius');
    const edited = readForm({ latitude: '10', longitude: '20', mode: 'exact', alternativeNames: 'Олдтаун\nNew' }).details;
    assert.deepEqual(plain(edited), { name: 'Old Town, Norfolk', alternativeNames: ['Oldtown', 'New'],
        coordinates: { lat: 10, lng: 20 }, approximateRadiusMeters: null }, 'An exact point saves no radius, whatever the hidden field holds');
    assert.equal(readForm({ mode: 'exact' }).details.approximateRadiusMeters, null, 'Switching to an exact point alone clears the radius');
    assert.equal(readForm({ latitude: '', longitude: '', mode: 'exact' }).details.coordinates, null);

    const exact = { ...stored, approximateRadiusMeters: null };
    const exactValues = { ...values, ...plain(context.geneoPlaceLocationText(exact)) };
    assert.equal(exactValues.mode, 'exact', 'A place without a radius opens as an exact point');
    const readExact = changes => context.geneoReadPlaceForm({ ...exactValues, ...changes }, shown, exact);
    assert.deepEqual(plain(readExact({ radius: '7' }).details), exact, 'A radius typed in exact mode is ignored');
    assert.equal(readExact({ mode: 'approximate' }).field, 'radius');
    assert.equal(readExact({ mode: 'approximate', radius: '1,5' }).details.approximateRadiusMeters, 1500);
}

// The Sync dialog plans place changes as record patches (#908): both
// directions in one plan, the unchosen field untouched, other place data kept.
function testSyncPatches()
{
    const { context, place, linked, resolve } = createContext();
    vm.runInContext(read('modules/geneograph/geneograph-sync-records.js'), context);
    const node = linked();
    const details = { name: 'Canvas Town', alternativeNames: ['Canvas alias'], coordinates: { lat: 10, lng: 20 }, approximateRadiusMeters: null };
    context.saveGeneographPlaceDetails(node.id, details);
    const before = JSON.stringify([node.placeRef, place('p')]);
    const item = () => ({ node, resolved: resolve(node) });
    const mixed = plain(context.geneoPlaceSyncPatches(item(), ['name'], ['location']));
    assert.equal(JSON.stringify([node.placeRef, place('p')]), before, 'Planning writes nothing');
    assert.deepEqual(mixed.map(patch => [patch.key, patch.id]), [['board.nodes', node.id], ['places', 'p']]);
    const [toCanvas, toPlaces] = mixed;
    assert.equal(toPlaces.after.name, 'Canvas Town');
    assert.deepEqual(toPlaces.after.coordinates, { lat: 52.5, lng: 1.25 }, 'The place keeps its own location');
    assert.deepEqual(toPlaces.after.alternativeNames, ['Oldtown'], 'The unchosen field stays different');
    assert.equal(toPlaces.after.description, 'Keep me');
    assert.deepEqual(toPlaces.after.marker, { color: 'red' }, 'Other place data is kept');
    assert.deepEqual(toPlaces.before, plain(place('p')));
    assert.deepEqual(toCanvas.after.placeRef.coordinates, { lat: 52.5, lng: 1.25 });
    assert.equal(toCanvas.after.placeRef.approximateRadiusMeters, 2000);
    assert.equal(toCanvas.after.placeRef.name, 'Canvas Town');

    assert.deepEqual(plain(context.geneoPlaceSyncPatches(item(), [], ['name', 'alternativeNames'])).map(patch => patch.key), ['board.nodes'],
        'Places to canvas only writes no place');
    const exact = plain(context.geneoPlaceSyncPatches(item(), ['location'], []))[0].after;
    assert.deepEqual([exact.coordinates, Object.hasOwn(exact, 'approximateRadiusMeters')], [{ lat: 10, lng: 20 }, false],
        'An exact point from the canvas saves no radius');
}

function testLinks()
{
    const { context, place, linked, resolve, add, toasts } = createContext();
    assert.equal(context.geneoPlaceRefForLink(null, place('q')).name, 'New Town');
    const same = linked();
    assert.equal(context.geneoPlaceRefForLink(same, place('q')).name, 'New Town', 'An unedited card takes the new place');
    context.saveGeneographPlaceDetails(same.id, { ...townDetails(), name: 'Canvas Town' });
    const relinked = plain(context.geneoPlaceRefForLink(same, place('q')));
    assert.deepEqual([relinked.id, relinked.name], ['q', 'Canvas Town'], 'An edited card keeps its data');
    const local = add({ scope: 'board', name: 'Local', alternativeNames: [], coordinates: null, approximateRadiusMeters: null });
    local.placeRef = plain(context.geneoPlaceRefForLink(local, place('p')));
    assert.equal(local.placeRef.name, 'Local');
    assert.deepEqual(plain(resolve(local).differences), ['name', 'alternativeNames', 'location']);

    const before = JSON.stringify(place('p'));
    context.makeGeneographPlaceBoardOnly(same.id);
    assert.deepEqual(plain(same.placeRef), { scope: 'board', ...townDetails(), name: 'Canvas Town' }, 'Unlinking keeps the details');
    assert.equal(JSON.stringify(place('p')), before);
    assert.equal(toasts.at(-1), 'placePicker.nowBoardOnly');

    // A place of another project or a missing place is never shown as linked.
    for (const id of ['x', 'missing'])
        assert.equal(resolve(add({ scope: 'project', id, ...townDetails() })).linked, false);
}

function testBoardFiles()
{
    const { context, place } = createContext();
    const open = ref => plain(context.geneoBoardFilePlaceRef(ref, 'p1'));
    const details = { name: 'Canvas Town', alternativeNames: ['Alias'], coordinates: { lat: 1, lng: 2 }, approximateRadiusMeters: 300 };
    const file = { scope: 'project', id: 'p', fallbackName: 'Old Town', ...details };
    assert.equal(context.geneoValidBoardFilePlaceRef(file), true);
    assert.deepEqual(open(file), { scope: 'project', id: 'p', ...details }, 'The card keeps its own details and link');
    assert.deepEqual(open({ ...file, fallbackName: 'Elsewhere' }), { scope: 'board', ...details }, 'Another place is not linked');
    assert.deepEqual(open({ ...file, id: 'x' }), { scope: 'board', ...details });
    // Files saved before cards had their own details.
    assert.deepEqual(open({ scope: 'project', id: 'p', fallbackName: 'Old Town' }), plain(context.geneoProjectPlaceRef(place('p'))));
    assert.deepEqual(open({ scope: 'project', id: 'gone', fallbackName: 'Lost' }),
        { scope: 'board', name: 'Lost', alternativeNames: [], coordinates: null, approximateRadiusMeters: null });
    assert.equal(context.geneoValidBoardFilePlaceRef({ scope: 'board', name: 'Paris' }), true);
    for (const bad of [{ scope: 'board', name: ' ' }, { scope: 'project', id: 'p' }, { ...file, name: '' },
        { ...file, alternativeNames: 'Alias' }, { ...file, alternativeNames: [1] }, { ...file, coordinates: { lat: 95, lng: 0 } },
        { ...file, coordinates: null }, { ...file, approximateRadiusMeters: -1 }, null])
        assert.equal(context.geneoValidBoardFilePlaceRef(bad), false, JSON.stringify(bad));
}

function testReviewRows()
{
    const { context, resolve, linked } = createContext();
    vm.runInContext(read('modules/geneograph/geneograph-sync-records.js'), context);
    Object.assign(context, { escapeHtml: String, placeDisplayAlternativeNames: place => place.alternativeNames, icon: { mapPin: '', note: '' } });
    const node = linked();
    context.saveGeneographPlaceDetails(node.id, { ...townDetails(), name: '<b>Canvas</b>', coordinates: null });
    const rendered = [];
    context.geneoReviewComparisonRow = (...args) => { rendered.push(args); return ''; };
    const draft = { recordFields: new Map([[node.id, new Map([['name', 'board']])]]) };
    context.geneoSyncRecordRows(draft, { id: node.id, type: 'place', node, resolved: resolve(node), record: resolve(node).place, differences: resolve(node).differences });
    assert.deepEqual(rendered.map(row => row.slice(0, 4)), [
        ['placeSync.fields.name', '<b>Canvas</b>', 'Old Town, Norfolk', 'board'],
        ['placeSync.fields.location', 'review.empty', rendered[1][2], '']], 'Only differing fields, with nothing chosen by default');
    assert.match(rendered[1][2], /52\.5.*1\.25/);
}

// Add place takes several choices (#941): one card each in one Undo step, no second
// card for a place already on the canvas, and a failed choice leaves nothing behind.
function testAddSeveralPlaces()
{
    const { context, board, undo, toasts, add, place } = createContext();
    const picker = read('modules/geneograph/geneograph-place-picker.js');
    vm.runInContext(section(picker, 'cleanGeneographPlacePickerName', 'geneographPlacePickerMatchScore'), context);
    vm.runInContext(section(picker, 'submitGeneographPlacePickerAdditions', 'bindGeneographPlacePickerSubmit'), context);
    let created = 0;
    Object.assign(context, {
        geneoNodeDefaults: () => ({ width: 180, height: 60 }),
        geneoImageBatchLayout: items => items.map((item, index) => ({ position: { x: index * 200, y: 0 } })),
        createGeneographPlaceNode: (ref, at) => Object.assign(add(ref), at),
        setGeneographNodeSelection() {}, closeModal() {}, requestAnimationFrame() {}, main: { querySelector: () => null },
        CSS: { escape: value => value }, geneoHistoryRuntime: { undo },
        resolvePlaceInputValue: (name, a, b, options) =>
        {
            const found = context.sampleData.places.find(item => item.name === name && item.projectId === options.projectId);
            if (found) return { placeId: found.id, created: false };
            const record = { id: `new${++created}`, projectId: options.projectId, name, alternativeNames: [], coordinates: options.coordinates };
            context.sampleData.places.push(record);
            return { placeId: record.id, created: true };
        }
    });
    add(plain(context.geneoProjectPlaceRef(place('q'))));
    const modal = choices => ({ board, pickerState: { multiple: true, choices }, searchInput: { setAttribute() {} },
        errorElement: { textContent: '' }, refreshResults() {}, scheduleMapSearch() {} });
    const pick = modal([{ type: 'project', placeId: 'p' }, { type: 'project', placeId: 'q' }, { type: 'board', name: ' Tabby  Hollow ' },
        { type: 'map', name: 'Old Town, Norfolk', coordinates: { lat: 52.5, lng: 1.25 } },
        { type: 'map', name: 'Mapton, Norfolk', coordinates: { lat: 52, lng: 1 } }]);
    context.submitGeneographPlacePickerAdditions(pick);
    assert.deepEqual(board.diagram.nodes.slice(1).map(node => [node.placeRef.scope, node.placeRef.id || node.placeRef.name, node.x]),
        [['project', 'p', 0], ['board', 'Tabby Hollow', 200], ['project', 'new1', 400]],
        'One card per new place, none for a place already present or a map result that is a picked place');
    assert.equal(undo.length, 1, 'One Undo step');
    assert.deepEqual(toasts, ['placePicker.placesAdded']);

    const nodes = board.diagram.nodes.length;
    const stale = modal([{ type: 'map', name: 'Lostville', coordinates: { lat: 51, lng: 1 } }, { type: 'project', placeId: 'x' }]);
    context.submitGeneographPlacePickerAdditions(stale);
    assert.equal(board.diagram.nodes.length, nodes, 'A place of another project adds nothing');
    assert.equal(context.sampleData.places.some(item => item.name === 'Lostville'), false, 'A place made for the failed addition is removed');
    assert.equal(stale.errorElement.textContent, 'pickers.thisPlaceIsNoLongerAvailable');
    assert.equal(undo.length, 1);
    assert.equal(context.geneoPlaceChoiceKey({ type: 'board', name: 'Tabby Hollow' }), context.geneoPlaceChoiceKey({ type: 'board', name: 'tabby hollow' }));
}

// The picker footer lists several picked places in brackets after the shared count (#1079).
function testPickerSelectionText()
{
    const { context } = createContext();
    vm.runInContext(section(read('modules/geneograph/geneograph-place-picker.js'), 'geneographPlacePickerSelectionText', 'renderGeneographPlacePickerModal'), context);
    vm.runInContext(section(read('shared/module-toolbar.js'), 'selectedCountText', 'renderBulkToolbarSummary'), context);
    const text = context.geneographPlacePickerSelectionText;
    assert.equal(text([]), 'pickers.noPlaceSelected');
    assert.equal(text(['Pawford']), 'pickers.selectedPlace: Pawford');
    assert.equal(text(['Pawford', 'Mewbridge']), '2 selected (Pawford, Mewbridge)');
    context.trackUsageEvent = () => {};
    context.setLanguage('ru', false);
    assert.equal(text(['Поуфорд', 'Мяубридж']), 'Выбрано: 2 (Поуфорд, Мяубридж)');
}

testLocalEditsStayLocal();
testPickerSelectionText();
testAddSeveralPlaces();
testReadForm();
testSyncPatches();
testLinks();
testBoardFiles();
testReviewRows();
console.log('Canvas place details, reviewed sync, link and board file checks passed.');
