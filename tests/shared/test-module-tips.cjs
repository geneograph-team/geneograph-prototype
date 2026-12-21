'use strict';

// Tip of the day opens its module's chapter of the tour, a chapter-only tour ends with it, and
// every way out of any tour leads back to the screen it was started from.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const tour = read('src/features/product-tour/product-tour.js');
const between = (start, end) =>
{
    const from = tour.indexOf(start);
    const to = tour.indexOf(end, from);
    assert.ok(from >= 0 && to > from, `${start} is followed by ${end}`);
    return tour.slice(from, to);
};

const clicks = [];
const written = [];
const toasts = [];
const restored = [];
const context = vm.createContext({
    sampleProject: true,
    escapeHtml: String,
    icon: { tip: '', compass: '<svg class="compass"></svg>' },
    tourText: (key, options) => options?.module ? `${key}:${options.module}` : key,
    appShellModuleLabel: module => module,
    modalBackdrop: { classList: { contains: () => false } },
    document: {
        addEventListener: (type, run) => { if (type === 'click') clicks.push(run); },
        removeEventListener() {},
        querySelector: () => null
    },
    state: {},
    runAfterWorkspaceLeaveGuard: run => run(),
    geneoTourWriteStatus: status => written.push(status),
    showActionToast: toast => toasts.push(toast),
    geneoTourRestoreOrigin: origin => restored.push(origin),
    openGeneoWelcome: () => true,
    captures: 0
});
vm.runInContext(`
    function validProjectById() { return sampleProject; }
    function geneoTourCaptureOrigin() { return { screen: ++captures }; }
    for (const name of ['geneoTourOnKeydown', 'render', 'renderPeople', 'renderAlbums', 'closeMenu', 'closeTopbarPopover',
        'geneoTourClosePreview', 'geneoTourRestorePeopleState', 'geneoTourRestoreAlbumsState', 'geneoTourRestoreArchiveState',
        'geneoTourRestoreNotesState', 'geneoTourRestorePlacesState', 'geneoTourDestroyOverlay', 'geneoTourClearTreeReveal'])
        globalThis[name] = () => ({});
    ${between('const GENEO_TOUR_STORAGE_KEY', 'const geneoTourModuleIconNames')}
    ${between('const geneoTourRuntime = {', 'function geneoTourWriteStatus(')}
    ${between('// The first step of a module', 'function geneoTourPrepare(')}
    ${between('function geneoTourClose(', 'function geneoTourOnKeydown(')}
    ${between('function geneoTourCardActions(', 'function geneoTourRenderOverlay(')}
    ${between('function geneoTourNavigate(', 'async function geneoTourMoveTo(')}
    function geneoTourMoveTo(index) { geneoTourRuntime.index = index; }
    globalThis.runtime = geneoTourRuntime; globalThis.steps = geneoTourSteps;`, context, { filename: 'product-tour-tips.js' });
const { runtime, steps } = context;
const actions = () => Array.from(context.geneoTourCardActions(), action => action[0]);
const clickTip = (module, step = '') =>
{
    const button = { dataset: { moduleTour: module, moduleTourStep: step } };
    clicks.forEach(run => run({ target: { closest: selector => selector === '[data-module-tour]' ? button : null } }));
};

const owners = {
    Projects: 'src/modules/projects/projects-view.js',
    People: 'src/modules/people/directory.js',
    Geneograph: 'src/modules/geneograph/geneograph-library.js',
    Albums: 'src/modules/albums/library.js',
    Archive: 'src/modules/archive/archive-library.js',
    Notes: 'src/modules/notes/browser.js',
    Places: 'src/modules/places/directory.js'
};
const firstSteps = { Projects: 'projects-welcome', People: 'people-welcome', Geneograph: 'geneograph-welcome',
    Albums: 'albums-welcome', Archive: 'archive-welcome', Notes: 'notes-welcome', Places: 'places-welcome' };

for (const [module, file] of Object.entries(owners))
{
    assert.equal(read(file).split(`renderModuleTipCard({ module: '${module}', body`).length - 1, 1, `${module} shows its tip once`);
    context.sampleProject = true;
    const card = context.renderModuleTipCard({ module, body: 'Tip text' });
    assert.match(card, new RegExp(`data-module-tour="${module}"`));
    assert.match(card, new RegExp(`tipLink:${module}`), 'The button names the module');
    assert.match(card, /class="compass"/);

    clickTip(module);
    assert.equal(runtime.active, true);
    assert.equal(steps[runtime.index].id, firstSteps[module], `The ${module} tip starts at the module's first step`);
    assert.deepEqual(actions(), ['back', 'next']);

    while (steps[runtime.index + 1]?.module === module) context.geneoTourNavigate(runtime.index + 1);
    const last = runtime.index;
    assert.deepEqual(actions(), module === 'Places' ? ['back', 'finish'] : ['back', 'finish', 'continue-chapter'],
        `The ${module} chapter ends with Finish`);
    if (module !== 'Places')
    {
        context.geneoTourContinueChapter();
        assert.equal(runtime.index, last + 1, 'Continue opens the next module');
        assert.equal(runtime.chapterOnly, false);
        assert.equal(runtime.history.at(-1), last, 'Back returns to the end of the chapter');
        runtime.index = last;
        assert.deepEqual(actions(), ['back', 'next'], 'The continued tour is the normal tour');
    }
    context.geneoTourClose({ completed: true });
    assert.equal(written.at(-1), 'completed');

    context.sampleProject = false;
    const withoutTour = context.renderModuleTipCard({ module, body: 'Tip text' });
    assert.match(withoutTour, /Tip text/);
    assert.doesNotMatch(withoutTour, /<button/, 'Without the sample project the tip has no tour button');
}
context.sampleProject = true;

// The tip of an open project starts where the Projects chapter reaches the project overview.
assert.ok(read(owners.Projects).includes(`renderModuleTipCard({ module: 'Projects', step: 'projects-hero'`));
assert.match(context.renderModuleTipCard({ module: 'Projects', step: 'projects-hero', body: '' }), /data-module-tour-step="projects-hero"/);
clickTip('Projects', 'projects-hero');
assert.equal(steps[runtime.index].id, 'projects-hero');
while (steps[runtime.index + 1].module === 'Projects') context.geneoTourNavigate(runtime.index + 1);
assert.deepEqual(actions(), ['back', 'finish', 'continue-chapter']);
context.geneoTourClose({ completed: true });

// Closing clears the flag, and Resume brings the same tour back.
clickTip('People');
context.geneoTourClose();
assert.equal(runtime.chapterOnly, false);
toasts.at(-1).actions[0].onClick();
assert.equal(runtime.active, true);
assert.equal(runtime.chapterOnly, true, 'Resume keeps the chapter-only end');
context.geneoTourClose({ completed: true });

// A module picked in Help or on the Welcome card still plays on through the tour.
context.startGeneoProductTour({ module: 'People' });
while (steps[runtime.index + 1].module === 'People') context.geneoTourNavigate(runtime.index + 1);
assert.deepEqual(actions(), ['back', 'next']);

context.geneoTourClose();

// Every way out restores the screen the tour was started from.
const leave = (options, exit, index) =>
{
    context.startGeneoProductTour(options);
    if (index !== undefined) context.geneoTourMoveTo(index);
    const start = runtime.origin;
    const before = restored.length;
    exit();
    assert.equal(restored.length, before + 1);
    assert.equal(restored.at(-1), start, 'The tour returns to its own starting screen');
    assert.equal(runtime.active, false);
};
const finish = () => context.geneoTourClose({ completed: true });
for (const options of [{}, { welcome: false }, { overview: true }, { module: 'Geneograph' }, { module: 'Geneograph', chapterOnly: true }])
{
    leave(options, finish, 60);
    leave(options, finish, steps.length);
    leave(options, () => context.geneoTourClose(), 60);
}
leave({}, () => context.geneoTourClose());
leave({ module: 'People' }, () => context.geneoTourReturnToWelcome());

// Resume leaves the current screen again, so that is the one to return to.
leave({ module: 'People' }, () => context.geneoTourClose(), 30);
const firstStart = restored.at(-1);
toasts.at(-1).actions[0].onClick();
assert.equal(runtime.index, 30);
assert.notEqual(runtime.origin, firstStart);
const toastCount = toasts.length;
finish();
assert.equal(toasts.length, toastCount, 'A finished tour offers no Resume');

// Restoring keeps only a language picked during the tour, and leaves no trace of the sample project.
const saved = [];
const screen = vm.createContext({
    state: { language: 'ru', activeModule: 'Places', currentProjectId: 'whiskerfield', projectContinuation: { projectId: 'whiskerfield' } },
    appNavigation: { back: ['tour'], forward: [], current: 'tour' },
    persistProjectContinuation: value => saved.push(value.projectId),
    clearProjectContinuation: () => saved.push(null),
    appNavigationRestorePageScroll() {},
    render: () => saved.push(`render ${screen.state.currentProjectId} ${screen.appNavigation.current}`),
    requestAnimationFrame: run => run(),
    structuredClone,
    document: { scrollingElement: null, querySelector: () => null }
});
vm.runInContext(between('function geneoTourRestoreOrigin(', '// The first step of a module'), screen);
screen.geneoTourRestoreOrigin({
    values: { language: 'en', activeModule: 'People', currentProjectId: 'mine', peopleSearch: 'Ada', projectContinuation: { projectId: 'mine' } },
    navigation: { back: ['library'], forward: [], current: 'mine' }, scroll: {}, pageScroll: null });
assert.deepEqual(saved, ['mine', 'render mine mine']);
assert.equal(screen.state.language, 'ru');
assert.equal(screen.state.peopleSearch, 'Ada');
assert.deepEqual(Array.from(screen.appNavigation.back), ['library']);

console.log('Module tips and the chapter-only tour passed.');
