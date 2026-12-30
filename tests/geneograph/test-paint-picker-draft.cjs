'use strict';
const geneographFiles = require('./geneograph-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => geneographFiles.groupSource(file) ?? fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8');
const core = read('geneograph-editor-core.js');
const sidebar = read('geneograph-sidebar.js');
const slice = (source, first, next) => {
    const start = source.indexOf('function ' + first), end = source.indexOf('function ' + next, start + 1);
    assert.ok(start >= 0 && end > start);
    return source.slice(start, end);
};
const source = slice(core, 'normalizeGeneoHexColor(', 'normalizeGeneoPaint(')
    + slice(sidebar, 'geneoPaintTargetKey(', 'geneoBulkPaintValue(')
    + slice(sidebar, 'createGeneoPaintDraft(', 'updateGeneoPaintDraft(');
new Function('assert', 'structuredClone', source + `
const state = { activeModule: 'Geneograph' };
const currentProjectId = () => 'project';
const diagram = { nodes: [
    { id: 'a', appearance: { fill: { color: '#112233', opacity: 25, enabled: true }, paintOverrides: { fill: false } } },
    { id: 'b', appearance: { fill: { color: '#445566', opacity: 70, enabled: false }, paintOverrides: { fill: true } } }
] };
let selected = [...diagram.nodes], history = [], touches = 0, syncs = 0;
const selectedGeneographDiagram = () => diagram;
const geneoSnapshot = () => JSON.stringify(diagram);
const geneoPaintOverrideState = () => false;
const geneoBulkPaintValue = (_, item) => item.appearance.fill;
const geneoApplyBulkPaintChanges = (target, changes) => target.items.forEach(item => {
    Object.assign(item.appearance.fill, changes);
    item.appearance.paintOverrides.fill = true;
});
const geneoPushHistorySnapshot = value => history.push(value);
const touchGeneographBoard = () => { touches++; };
const syncGeneoPaintUi = () => { syncs++; };
const resolve = () => ({ scope: 'node-multi', id: '', property: 'fill', items: selected,
    paint: { color: '#FFFFFF', opacity: 100, enabled: true },
    mixed: { color: true, opacity: true, enabled: true },
    defaultPaint: { color: '#FFFFFF', opacity: 100, enabled: true },
    supportsOpacity: true, supportsNone: true, resettable: false });
let target = resolve();
let draft = createGeneoPaintDraft(target);
const before = geneoSnapshot();
stageGeneoPaintDraft(draft, { color: '#ABC' });
stageGeneoPaintDraft(draft, { opacity: 55 });
stageGeneoPaintDraft(draft, { enabled: false });
assert.equal(geneoSnapshot(), before, 'staging does not edit any record');
assert.equal(history.length, 0);
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), true);
assert.equal(commitGeneoPaintDraft(draft, target), true);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill),
    [{ color: '#AABBCC', opacity: 55, enabled: false }, { color: '#AABBCC', opacity: 55, enabled: false }]);
assert.deepEqual(history, [before]);
assert.equal(touches, 1);
assert.equal(syncs, 1);
diagram.nodes = JSON.parse(history[0]).nodes;
selected = [...diagram.nodes];
target = resolve();
draft = createGeneoPaintDraft(target);
stageGeneoPaintDraft(draft, { color: '#112233' });
assert.equal(commitGeneoPaintDraft(draft, target), true);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill.opacity), [25, 70]);
assert.deepEqual(diagram.nodes.map(item => item.appearance.fill.enabled), [true, false]);
assert.equal(diagram.nodes[0].appearance.paintOverrides.fill, false);
assert.equal(history.length, 2);
draft = createGeneoPaintDraft(resolve());
selected = [diagram.nodes[0]];
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), false);
selected = [...diagram.nodes];
draft = createGeneoPaintDraft(resolve());
diagram.nodes[0].appearance.fill.opacity = 88;
assert.equal(geneoPaintDraftIsCurrent(draft, resolve()), false);
assert.equal(history.length, 2);
`)(assert, structuredClone);
console.log('Detached board bulk draft: mixed fields, staged removal, one history entry, unchanged inheritance and stale targets passed.');
const notes = fs.readFileSync(path.join(__dirname, '../../src/modules/notes/notes-model.js'), 'utf8');
new Function('assert', slice(notes, 'bindRichTextColorPickers(', 'createRichTextQuill(') + `
let opened, content = { ops: [{ insert: 'abcdef' }] }, format = {}, selection = { index: 1, length: 3 };
let history = 0, applied = [], saved;
const geneoPaintRuntime = {};
const t = value => value;
const i18nT = key => key;
const closeGeneoPaintPopover = () => {};
const openGeneoDraftColorPicker = options => { opened = options; };
const makePicker = () => {
    const opener = { isConnected: true, listeners: {}, setAttribute() {},
        addEventListener(type, handler) { this.listeners[type] = handler; } };
    return { opener, querySelector: () => opener,
        querySelectorAll: () => [{ dataset: { value: '#112233' } }, { dataset: { value: '#445566' } }, { dataset: {} }] };
};
const pickers = { '.ql-picker.ql-color': makePicker(), '.ql-picker.ql-background': makePicker() };
const toolbar = { id: 'toolbar', querySelector: selector => pickers[selector] };
const instance = { root: { isConnected: true }, getSelection: () => selection,
    getFormat: () => format, getContents: () => content,
    getModule: () => ({ cutoff: () => history++ }),
    setSelection: (...args) => { saved = args; },
    format: (...args) => applied.push(args) };
bindRichTextColorPickers(instance, toolbar);
const event = { preventDefault() {}, stopImmediatePropagation() {} };
pickers['.ql-picker.ql-color'].opener.listeners.click(event);
assert.deepEqual(opened.palette.map(item => item.color), ['#112233', '#445566']);
assert.equal(opened.resetActive, true);
assert.equal(applied.length, 0);
opened.onApply('#112233');
assert.deepEqual(saved, [1, 3, 'silent']);
assert.deepEqual(applied, [['color', '#112233', 'user']]);
assert.equal(history, 2);
pickers['.ql-picker.ql-background'].opener.listeners.click(event);
content = { ops: [{ insert: 'changed' }] };
assert.equal(opened.isCurrent(), false);
opened.onApply(false);
assert.equal(applied.length, 1);
pickers['.ql-picker.ql-background'].opener.listeners.click(event);
selection = null;
opened.onApply(false);
assert.deepEqual(applied[1], ['background', false, 'user']);
`)(assert);
console.log('Rich-text adapter preserves palette, selected range, one format operation and stale-content protection.');


const previewSource = 'const GENEO_LINE_PATTERNS = ["solid", "dashed", "dotted", "alternating"];\n' + source
    + slice(read('geneograph-editor-core.js'), 'geneoStrokeDash(', 'geneoConnectionDashArray(')
    + slice(sidebar, 'geneoResolveVisibleNodeAppearance(', 'geneoTextContrastRatio(')
    + slice(sidebar, 'geneoApplyLiveNodePaint(', 'applyGeneoPaintTargetToDom(')
    + slice(sidebar, 'closeGeneoPaintPopover(', 'updateGeneoPaintFromSv(')
    + slice(read('geneograph-scene.js'), 'geneoCardPaintDescriptor(', 'geneoDrawFallbackCard(');
new Function('assert', 'structuredClone', previewSource + "\nconst geneoApplyCanvasBackgroundStyle = value => viewport.style.setProperty('--geneo-canvas-background', geneoPaintCssColor(value));\nconst state = { activeModule: 'Geneograph' };\nconst currentProjectId = () => 'project';\nconst paint = (color, opacity = 100, enabled = true) => ({ color, opacity, enabled });\nconst original = { id: 'a', type: 'person', width: 280, height: 100,\n    appearance: { fill: paint('#DEDEDE', 25), stroke: paint('#123456'),\n        text: paint('#111111'), strokeWidth: 2, strokePattern: 'solid',\n        paintOverrides: { fill: false, stroke: false, text: false } } };\nconst second = { ...structuredClone(original), id: 'b' };\nsecond.appearance.paintOverrides.fill = true;\nsecond.appearance.fill = paint('#445566', 70, false);\nconst defaults = { fill: paint('#112233', 25), stroke: paint('#334455'), text: paint('#111111'),\n    strokeWidth: 2, strokePattern: 'solid' };\nconst diagram = { nodes: [original, second],\n    canvas: { backgroundPaint: paint('#101817') },\n    cardAppearanceDefaults: { male: defaults },\n    connectionDefaults: { line: paint('#AABBCC') }, connections: [{ id: 'edge', style: {} }] };\nconst selectedGeneographDiagram = () => diagram;\nlet selected = [...diagram.nodes], history = [], touches = 0, syncs = 0, flushes = 0;\nconst geneoSnapshot = () => JSON.stringify(diagram);\nconst geneoPaintOverrideState = target => target.scope === 'node' && Boolean(target.entity.appearance.paintOverrides[target.property]);\nconst geneoPersonGenderAppearance = (node, diagram) => ({ ...diagram.cardAppearanceDefaults.male, gender: 'male' });\nconst geneoReadableInheritedText = text => text;\nconst geneoBulkPaintValue = (target, item) => geneoResolveVisibleNodeAppearance(item, diagram)[target.property];\nconst geneoApplyBulkPaintChanges = (target, changes) => target.items.forEach(item => {\n    item.appearance[target.property] = { ...geneoBulkPaintValue(target, item), ...changes };\n    item.appearance.paintOverrides[target.property] = true;\n});\nconst geneoPushHistorySnapshot = value => history.push(value);\nconst touchGeneographBoard = () => { touches++; };\nconst syncGeneoPaintUi = () => { syncs++; };\nconst geneoPaintCssColor = value => value.enabled ? value.color + '/' + value.opacity : 'none';\nconst geneoPersonActionGapColor = geneoPaintCssColor;\nconst geneoUpdatePersonPaintVariables = () => {};\nconst geneoEffectiveNodeShadow = (_, __, fill) => fill.enabled;\nconst geneoNodeCornerRadius = () => 6;\nconst geneoNodeLinkStatus = () => null;\nconst geneoNodeTitle = node => node.id;\nconst geneoFallbackPersonDescriptor = () => ({});\nconst makeElement = () => {\n    const values = new Map(), classes = new Set();\n    return { values, classes, style: { setProperty: (key, value) => values.set(key, value) },\n        classList: { toggle: (key, force) => force ? classes.add(key) : classes.delete(key) } };\n};\nconst cards = new Map(diagram.nodes.map(node => [node.id, makeElement()]));\nlet dirty = [], connectorPaints = [];\nconst GeneoPixiRenderer = { markNodesDirty: (_, keys) => { dirty.push([...keys]); } };\nconst scene = { diagram, cards, nodeById: new Map(diagram.nodes.map(node => [node.id, node])),\n    cardPaintCache: new Map(diagram.nodes.map(node => [node.id, {}])),\n    svg: {}, frame: { flush: () => { flushes++; } } };\nconst geneoSceneCurrent = () => scene;\nconst viewport = makeElement();\nconst main = { querySelector: selector => selector === '[data-geneo-canvas-viewport]' ? viewport : null };\nconst renderGeneographConnectors = () => {\n    const projected = geneoPaintPresentationFor(diagram)?.diagram || diagram;\n    connectorPaints.push(projected.connections[0].style.line || projected.connectionDefaults.line);\n};\nconst geneoConnectionToolRuntime = { overrides: {} };\nconst refreshGeneoConnectionToolUi = () => {};\nconst clearModalPopup = () => {};\nconst refreshGeneoCreationToolUi = () => {};\nconst createGeneoPaintRuntime = () => ({});\nconst targetBase = { property: 'fill', defaultPaint: defaults.fill, supportsOpacity: true,\n    supportsNone: true, resettable: true };\nconst bulk = () => ({ ...targetBase, scope: 'node-multi', id: '', items: selected,\n    paint: paint('#FFFFFF'), mixed: { color: true, opacity: true, enabled: true }, resettable: false });\nconst single = () => ({ ...targetBase, scope: 'node', id: original.id, entity: original,\n    paint: geneoResolveVisibleNodeAppearance(original, diagram).fill });\nlet targetFactory = bulk;\nconst resolveGeneoPaintTarget = () => targetFactory();\nlet geneoPaintRuntime = {};\nconst open = () => {\n    const draft = createGeneoPaintDraft(resolveGeneoPaintTarget());\n    geneoPaintRuntime = { draft, opener: { isConnected: true, setAttribute() {} },\n        popover: { remove() {} }, controller: { abort() {} } };\n    return draft;\n};\nconst stage = (draft, changes, options) => {\n    assert.equal(stageGeneoPaintDraft(draft, changes, options), true);\n    draft.presentation = geneoBuildPaintPresentation(draft, resolveGeneoPaintTarget());\n    draft.previewDirty = true;\n    geneoRefreshDraftPaintPresentation(draft, scene);\n};\nlet draft = open();\nconst baseline = geneoSnapshot();\nstage(draft, { color: '#789ABC' });\nassert.equal(draft.presentation.nodes.size, 2);\nassert.deepEqual([...draft.presentation.nodes.values()].map(node => node.appearance.fill),\n    [paint('#789ABC', 25), paint('#789ABC', 70, false)]);\nassert.equal(geneoSnapshot(), baseline);\nassert.equal(history.length, 0);\nassert.deepEqual(dirty.at(-1), ['a', 'b']);\nassert.equal(scene.cardPaintCache.size, 0);\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#789ABC/25');\nassert.equal(geneoCardPaintDescriptor(original, {}, diagram, true).fillColor, '#789ABC/25');\nassert.equal(geneoCardPaintDescriptor(original, {}, diagram).fillColor, '#112233/25');\nassert.equal(geneoCardPaintDescriptor(original, {}, diagram, true).node, original);\nstage(draft, { enabled: false });\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), 'none');\nassert.equal(cards.get('a').classes.has('geneo-shadow-on'), false);\nassert.equal(original.appearance.fill.enabled, true);\nassert.equal(closeGeneoPaintPopover({ restoreFocus: false }), false);\nassert.equal(geneoSnapshot(), baseline);\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#112233/25');\nassert.equal(geneoCardPaintDescriptor(original, {}, diagram, true).fillColor, '#112233/25');\nassert.equal(original.appearance.paintOverrides.fill, false);\nassert.equal(history.length, 0);\nassert.equal(flushes, 1);\n\ndraft = open();\nstage(draft, { color: '#789ABC' });\nassert.equal(closeGeneoPaintPopover({ commit: true, restoreFocus: false }), true);\nassert.deepEqual(history, [baseline]);\nassert.equal(touches, 1);\nassert.equal(syncs, 1);\nassert.equal(original.appearance.fill.color, '#789ABC');\nassert.equal(second.appearance.fill.enabled, false);\nassert.equal(second.appearance.fill.opacity, 70);\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#789ABC/25');\nassert.equal(geneoCardPaintDescriptor(original, {}, diagram, true).fillColor, '#789ABC/25');\n\n// Reset the visible category paint without changing authored provenance.\ntargetFactory = single;\ndraft = open();\nstage(draft, {}, { reset: true });\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#112233/25');\nassert.equal(original.appearance.paintOverrides.fill, true);\ncloseGeneoPaintPopover({ restoreFocus: false });\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#789ABC/25');\nassert.equal(history.length, 1);\n\ntargetFactory = () => ({ ...targetBase, scope: 'card-default', id: 'male', paint: defaults.fill });\ndraft = open();\nstage(draft, { color: '#556677' });\nassert.equal(draft.presentation.diagram.cardAppearanceDefaults.male.fill.color, '#556677');\nassert.equal(defaults.fill.color, '#112233');\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#789ABC/25');\ncloseGeneoPaintPopover({ restoreFocus: false });\ntargetFactory = () => ({ ...targetBase, scope: 'canvas', property: 'background', paint: diagram.canvas.backgroundPaint });\ndraft = open();\nstage(draft, { color: '#223344' });\nassert.equal(viewport.values.get('--geneo-canvas-background'), '#223344/100');\nassert.equal(diagram.canvas.backgroundPaint.color, '#101817');\ncloseGeneoPaintPopover({ restoreFocus: false });\nassert.equal(viewport.values.get('--geneo-canvas-background'), '#101817/100');\ntargetFactory = () => ({ ...targetBase, scope: 'connection', id: 'edge', property: 'line',\n    paint: diagram.connectionDefaults.line, entity: diagram.connections[0] });\ndraft = open();\nstage(draft, { color: '#667788' });\nassert.equal(connectorPaints.at(-1).color, '#667788');\nassert.deepEqual(diagram.connections[0].style, {});\ncloseGeneoPaintPopover({ restoreFocus: false });\nassert.equal(connectorPaints.at(-1).color, '#AABBCC');\n\n// An invalidated Apply must repaint the newer canonical value.\ntargetFactory = bulk;\ndraft = open();\nstage(draft, { color: '#BBCCDD' });\noriginal.appearance.fill = paint('#AABBCC', 45);\nassert.equal(closeGeneoPaintPopover({ commit: true, restoreFocus: false }), false);\nassert.equal(cards.get('a').values.get('--geneo-node-bg'), '#AABBCC/45');\nassert.equal(history.length, 1);\n")(assert, structuredClone);
console.log('Live paint presentation, native/Pixi parity, exact Cancel, one Apply history entry, defaults, connector and stale rollback passed.');

const renderer = read('geneograph-canvas-render.js');
const pixi = read('geneograph-pixi.js');
const css = read('paint-controls.css');
assert.match(renderer, /const presentation = !snapshot && typeof geneoPaintPresentationFor/);
assert.match(renderer, /const presentation = publish && typeof geneoPaintPresentationFor/);
assert.match(pixi, /descriptorFn\(entry\.node, person, scene\.diagram, true, scene\.detailByNode\?\.get\(entry\.key\), scene\.chartCardMetrics\?\.get\(entry\.key\)\)/);
assert.match(pixi, /descriptorFn\(node, null, scene\.diagram, true\)/);
assert.match(css, /\.geneo-paint-popover\s*\{[^}]*border: 1px solid var\(--border-default\)/);
assert.match(css, /\.geneo-paint-suggestions\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
const popoverMarkup = slice(sidebar, 'renderGeneoPaintPopover(', 'positionGeneoPaintPopover(');
assert.ok(popoverMarkup.indexOf('data-geneo-paint-toggle') < popoverMarkup.indexOf('class="geneo-paint-suggestions'));
assert.ok(popoverMarkup.indexOf('class="geneo-paint-suggestions') < popoverMarkup.indexOf('data-geneo-paint-apply'));
new Function('assert', slice(core, 'normalizeGeneoHexColor(', 'normalizeGeneoPaint(')
    + slice(core, 'geneoNumber(', 'geneoEffectiveCanvasTool(') + slice(core, 'geneoHexToRgb(', 'geneoPaintCssColor(')
    + slice(sidebar, 'geneoRgbToHsv(', 'geneoPaintTargetKey(')
    + slice(sidebar, 'syncGeneoPaintPopover(', 'closeGeneoPaintPopover(')
    + slice(sidebar, 'updateGeneoPaintFromSv(', 'bindGeneoPaintDraftInput(') + `
const hue = { value: '' };
const popover = { classList: { toggle() {} }, querySelectorAll: () => [],
    querySelector: selector => selector === '[data-geneo-paint-hue]' ? hue : null };
const paint = { color: '#2F6DB5', opacity: 100, enabled: true };
const geneoPaintRuntime = { popover, target: {}, draft: null, hsv: null };
const geneoPaintPopoverTarget = () => ({ paint });
const geneoPaintTargetKey = () => 'target';
const updateGeneoPaintDraft = (reference, changes) => { Object.assign(paint, changes); syncGeneoPaintPopover(reference); };
const area = { getBoundingClientRect: () => ({ left: 0, bottom: 100, width: 100, height: 100 }) };
syncGeneoPaintPopover({});
const start = hue.value;
assert.ok(start > 200 && start < 220);
for (let x = 0; x <= 100; x += 5) for (let y = 0; y <= 100; y += 5)
{
    updateGeneoPaintFromSv({ clientX: x, clientY: y }, {}, area);
    assert.equal(hue.value, start, 'the hue stays at ' + x + ', ' + y);
}
paint.color = '#00FF00';
syncGeneoPaintPopover({});
assert.equal(hue.value, 120, 'a color set elsewhere moves the hue');
`)(assert);
console.log('Moving in the color area keeps the hue, also at gray, white and black.');
