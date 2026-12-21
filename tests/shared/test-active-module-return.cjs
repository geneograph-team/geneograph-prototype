'use strict';

// Choosing the open module's tab again leaves an open canvas, album or
// profile for its list, Back returns to it, and Home steps from the project
// overview to the projects library.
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

const state = {
    projectOpen: true, currentProjectId: 'p1', activeModule: 'Geneograph', openSide: 'overview',
    geneoView: 'board', selectedGeneoBoardId: 'board', selectedGeneoNodeId: 'node',
    albumsView: 'all', activeAlbumId: null, selectedPhotoIds: [], selectedPhotoId: null,
    peopleView: 'directory', peopleSide: 'people', selectedPeopleId: 'ann', selectedPersonId: 'ann',
    peopleFilters: { surname: 'Whiskerfield' }
};
const calls = [];
const people = [{ id: 'ann', projectId: 'p1' }];
const observe = () => vm.runInContext('appNavigationObserve()', context);
const context = vm.createContext({
    state, JSON, structuredClone,
    sampleData: { albums: [{ id: 'album', projectId: 'p1' }], places: [] },
    main: { scrollTop: 0, querySelectorAll: () => [] },
    window: { scrollY: 0, scrollTo() {} },
    topbar: { querySelector: () => null },
    modalBackdrop: { classList: { contains: () => false } },
    validProjectById: id => id === 'p1' ? { id } : null,
    getPeople: () => people,
    getGeneographBoard: id => id === 'board' ? { id } : null,
    getProjectAlbums: () => context.sampleData.albums,
    resetAlbumsPage() {},
    currentProjectId: () => state.currentProjectId,
    activateProject: (projectId, { moduleName }) =>
    {
        state.currentProjectId = projectId; state.activeModule = moduleName;
        if (moduleName === 'Projects') state.openSide = 'overview';
    },
    navigateToProjectModule: (projectId, moduleName) => { context.activateProject(projectId, { moduleName }); observe(); },
    runAfterProjectSettingsGuard: action => { calls.push('guard'); action(); },
    openGeneographBoard: id => { state.geneoView = 'board'; state.selectedGeneoBoardId = id; observe(); },
    captureGeneographViewport: () => calls.push('captureViewport'),
    cancelGeneographConnectionDraft: () => calls.push('cancelDraft'),
    selectGeneographCanvas: () => { state.selectedGeneoNodeId = null; },
    archiveKeyboardReady() {},
    runAfterWorkspaceLeaveGuard: action => action(),
    render: observe, renderAlbums: observe, renderPeople: observe, renderTopbar() {},
    i18nT: key => key
});
const shell = source('core/app-shell.js');
vm.runInContext(slice(shell, 'const appNavigation =', 'function appNavigationLabel(')
    + slice(shell, 'function appNavigationRestore(', "document.addEventListener('keydown'")
    + 'function appNavigationUpdateControls() {}\n'
    + slice(shell, '// Home opens the project overview', 'function renderTopbar()')
    + slice(source('modules/geneograph/geneograph-sidebar-controls.js'), '// Leaves the open canvas', 'function bindGeneographSidebarControls(')
    + slice(source('modules/albums/controls.js'), 'function navigateAlbumsView(', 'function openAlbumSidebarMenu(')
    + slice(source('modules/people/controls.js'), '// Leaves the profile', 'function bindPeopleToolbarControls(')
    + slice(source('modules/projects/projects-view.js'), '// Closes the open project', 'function renderOpenProject('),
context, { filename: 'active-module-return-slice.js' });
const run = code => vm.runInContext(code, context);
const back = () => run("appNavigationGo('back')");
observe();

// Geneograph: an open canvas goes to the canvas library and keeps its view.
assert.equal(run('returnActiveModuleToList()'), true);
assert.equal(state.geneoView, 'home');
assert.equal(state.selectedGeneoNodeId, null);
assert.deepEqual(calls.splice(0), ['captureViewport', 'cancelDraft']);
assert.equal(run('returnActiveModuleToList()'), false, 'the library stays as it is');
back();
assert.equal(state.geneoView, 'board');
assert.equal(state.selectedGeneoBoardId, 'board');

// Albums: an open album goes to the album list.
run("navigateToProjectModule('p1', 'Albums')");
run("navigateAlbumsView('album', 'album')");
assert.equal(run('returnActiveModuleToList()'), true);
assert.equal(state.albumsView, 'albums');
assert.equal(state.activeAlbumId, null);
assert.equal(run('returnActiveModuleToList()'), false);
back();
assert.equal(state.albumsView, 'album');
assert.equal(state.activeAlbumId, 'album');
state.albumsView = 'all';
assert.equal(run('returnActiveModuleToList()'), false, 'other album views stay as they are');

// People: a profile opened from the list returns to the list with its filters.
run("navigateToProjectModule('p1', 'People')");
run('appNavigationMarkIntent()');
state.peopleView = 'profile';
state.peopleSide = 'profile';
observe();
assert.equal(run('returnActiveModuleToList()'), true);
assert.equal(state.peopleView, 'directory');
assert.equal(state.peopleSide, 'people');
assert.equal(state.peopleFilters.surname, 'Whiskerfield');
back();
assert.equal(state.peopleView, 'profile');
assert.equal(state.selectedPeopleId, 'ann');
// A profile opened from the Review Center returns there.
state.peopleSide = 'review';
run('returnActiveModuleToList()');
assert.equal(state.peopleSide, 'review');

// Modules without an open item report it, so the caller keeps its own behavior.
run("navigateToProjectModule('p1', 'Notes')");
assert.equal(run('returnActiveModuleToList()'), false);

// Home: from a module to the overview, then from the overview to the library.
run('openProjectsHome()');
assert.equal(state.activeModule, 'Projects');
assert.equal(state.openSide, 'overview');
assert.equal(state.projectOpen, true);
state.openSide = 'settings';
run('openProjectsHome()');
assert.equal(state.openSide, 'overview', 'Settings and Activity go to the overview first');
assert.equal(state.projectOpen, true);
calls.length = 0;
run('openProjectsHome()');
assert.deepEqual(calls, ['guard'], 'unsaved project settings are guarded');
assert.equal(state.projectOpen, false);
assert.equal(state.currentProjectId, null);
assert.equal(state.activeModule, 'Projects');

console.log('active module return checks passed');
