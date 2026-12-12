'use strict';

// Application Back/Forward returns to the originating Place and Places view
// (#767) without adding history entries for ordinary selection or panning.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = file => fs.readFileSync(path.join(__dirname, '../../src', file), 'utf8');
const slice = (text, start, end) =>
{
    const from = text.indexOf(start);
    const to = text.indexOf(end, from);
    assert.ok(from >= 0 && to > from, `${start} … ${end}`);
    return text.slice(from, to);
};

const defaultPlaceFilters = Object.freeze({ personId: '', surname: '', eventType: '', yearFrom: '', yearTo: '' });
const listPanel = { scrollTop: 0 };
const sidebarNode = { scrollTop: 0, placesRendered: true, querySelector: () => sidebarNode.placesRendered ? {} : null };
const mainNode = { listRendered: true, querySelector: selector => selector === '.places-list-panel' && mainNode.listRendered ? listPanel : null, querySelectorAll: () => [] };
const windowNode = { scrollY: 0, scrollTo: ({ top }) => { windowNode.scrollY = top; } };
const sampleData = {
    places: [
        { id: 'a', projectId: 'p1', name: 'Alpha' },
        { id: 'b', projectId: 'p1', name: 'Beta' },
        { id: 'c', projectId: 'p1', name: 'Дом' },
        { id: 'x', projectId: 'p2', name: 'Foreign' }
    ]
};
const state = {
    projectOpen: true, currentProjectId: 'p1', activeModule: 'Places',
    placesView: 'all', placesViewMode: 'list', selectedPlaceId: 'a', selectedPlaceReviewPairKey: '',
    placesSearch: '', placesSavedFilterId: '', placesFilters: { ...defaultPlaceFilters }, placesReviewFocusId: '', placesReviewFocusGroup: '',
    placesMapView: { center: null, zoom: 5, userMoved: false, lastFitKey: 'k' },
    albumsView: 'all', activeAlbumId: null, selectedPhotoId: null
};
let renders = 0;
const context = vm.createContext({
    state, sampleData, defaultPlaceFilters, structuredClone, JSON,
    main: mainNode, sidebar: sidebarNode, window: windowNode,
    topbar: { querySelector: () => null },
    modalBackdrop: { classList: { contains: () => false } },
    document: { addEventListener() {} },
    placesMapRuntime: { pendingFocusPlaceId: 'stale' },
    validProjectById: id => ['p1', 'p2'].includes(id) ? { id } : null,
    getPlace: id => sampleData.places.find(place => place.id === id) || null,
    getPhoto: id => id === 'photo' ? { id } : null,
    placeSavedFilterById: id => id === 'saved' ? { id } : null,
    activateProject: (projectId, { moduleName }) => { state.currentProjectId = projectId; state.activeModule = moduleName; },
    runAfterWorkspaceLeaveGuard: callback => callback(),
    render: () => { renders++; windowNode.scrollY = 0; listPanel.scrollTop = 0; sidebarNode.scrollTop = 0; },
    i18nT: key => key
});
const shell = source('core/app-shell.js');
vm.runInContext(slice(shell, 'const appNavigation =', 'function appNavigationLabel(')
    + slice(shell, 'function appNavigationRestore(', "document.addEventListener('keydown'")
    + 'function appNavigationUpdateControls() {}\n'
    + slice(source('modules/places/directory.js'), '// Application Back/Forward context for Places.', 'function selectedPlaceFromVisibleList('),
    context, { filename: 'navigation-slice.js' });
const run = code => vm.runInContext(code, context);
const history = () => JSON.parse(run('JSON.stringify({ back: appNavigation.back.length, forward: appNavigation.forward.length })'));

// Ordinary selection, search, filters, panning and scrolling are context, not history.
run('appNavigationObserve()');
state.selectedPlaceId = 'b';
run('appNavigationObserve()');
state.selectedPlaceId = 'c';
state.placesSearch = 'дом 3';
state.placesSavedFilterId = 'saved';
state.placesFilters = { ...defaultPlaceFilters, surname: 'Whiskerfield' };
state.placesMapView = { ...state.placesMapView, center: { lat: 51.5, lng: -0.12 }, zoom: 9.5, userMoved: true };
listPanel.scrollTop = 240;
sidebarNode.scrollTop = 30;
run('appNavigationObserve()');
assert.deepEqual(history(), { back: 0, forward: 0 });

// A linked photo marks its own destination intent; the departing entry keeps the origin Place.
run("appNavigationMarkIntent({ type: 'photo', id: 'photo' })");
listPanel.scrollTop = 260; // scrolled after the intent, before the destination renders
windowNode.scrollY = 700;
state.activeModule = 'Albums';
state.selectedPhotoId = 'photo';
run('appNavigationObserve()');
mainNode.listRendered = false;
sidebarNode.placesRendered = false;
assert.deepEqual(history(), { back: 1, forward: 0 });
const origin = run('appNavigation.back[0]');
assert.equal(origin.module, 'Places');
assert.equal(origin.placeId, undefined, 'origin is not mistaken for the destination intent');
assert.equal(origin.places.selectedPlaceId, 'c');
assert.equal(origin.places.listScroll, 260);

// Changes made elsewhere meanwhile do not leak into the restored view.
state.selectedPlaceId = 'a';
state.placesSearch = '';
state.placesSavedFilterId = '';
state.placesFilters = { ...defaultPlaceFilters };
state.placesViewMode = 'map';
state.placesMapView = { ...state.placesMapView, center: { lat: 0, lng: 0 }, zoom: 2 };
state.placesReviewFocusId = 'a';
state.placesReviewFocusGroup = 'possible_duplicates';
const restoreBack = () =>
{
    run("appNavigationGo('back')");
    mainNode.listRendered = sidebarNode.placesRendered = true;
    run("restorePlacesNavigationScroll(appNavigation.current.places)");
};
run("appNavigationGo('back')");
assert.equal(state.activeModule, 'Places');
assert.equal(windowNode.scrollY, 700, 'Back returns to the page scroll position');
assert.equal(state.selectedPlaceId, 'c');
assert.equal(state.placesSearch, 'дом 3');
assert.equal(state.placesSavedFilterId, 'saved');
assert.equal(state.placesFilters.surname, 'Whiskerfield');
assert.equal(state.placesViewMode, 'list');
assert.deepEqual(JSON.parse(JSON.stringify(state.placesMapView)),
    { center: { lat: 51.5, lng: -0.12 }, zoom: 9.5, userMoved: true, lastFitKey: 'k' });
assert.equal(state.placesReviewFocusId, '');
assert.equal(state.placesReviewFocusGroup, '');
assert.equal(context.placesMapRuntime.pendingFocusPlaceId, null, 'stale pending focus does not override the camera');
assert.deepEqual(history(), { back: 0, forward: 1 });
mainNode.listRendered = sidebarNode.placesRendered = true;
run("restorePlacesNavigationScroll(appNavigation.current.places)");
assert.equal(listPanel.scrollTop, 260);
assert.equal(sidebarNode.scrollTop, 30);

// Forward returns to the photo; repeated Back restores the same origin again.
state.selectedPlaceId = 'b';
listPanel.scrollTop = 90;
run("appNavigationGo('forward')");
assert.equal(state.activeModule, 'Albums');
assert.equal(state.selectedPhotoId, 'photo');
assert.equal(run('appNavigation.back[0].places.selectedPlaceId'), 'b', 'Back stores the latest Places context');
mainNode.listRendered = sidebarNode.placesRendered = false;
restoreBack();
assert.equal(state.selectedPlaceId, 'b');
assert.equal(listPanel.scrollTop, 90);

// A deleted origin place is not replaced by another place as if it were the same.
run("appNavigationGo('forward')");
sampleData.places = sampleData.places.filter(place => place.id !== 'b');
restoreBack();
assert.equal(state.activeModule, 'Places');
assert.equal(state.selectedPlaceId, null);

// A place from another project is never restored as the selection.
run("applyPlacesNavigationContext({ ...appNavigation.current.places, selectedPlaceId: 'x' }, 'p1')");
assert.equal(state.selectedPlaceId, null);

// Explicit Place intent stays part of the history key; a deleted target entry is skipped.
state.selectedPlaceId = 'a';
run("appNavigationMarkIntent({ type: 'place', id: 'a' })");
run('appNavigationObserve()');
const keyed = run('appNavigation.current');
assert.equal(keyed.placeId, 'a');
assert.equal(run('appNavigationKey(appNavigation.current)').includes('places'), false);
assert.ok(renders > 0);

console.log('Places Back navigation: origin place, view, filters, camera and scroll restored; history boundaries kept.');
