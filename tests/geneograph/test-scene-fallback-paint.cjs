'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const presentation = fs.readFileSync(path.join(__dirname, '../../src/shared/scene-presentation.js'), 'utf8');
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-scene.js'), 'utf8');
const strokeDash = require('./source-section.cjs')(fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-editor-core.js'), 'utf8'),
    'geneoStrokeDash', 'geneoConnectionDashArray');
const start = source.indexOf('function geneoDrawFallbackPerson(');
const end = source.indexOf('function geneoObjectCanvasRuns(', start);
assert.ok(start >= 0 && end > start);

new Function('assert', presentation + '\n' + strokeDash + source.slice(start, end) + `
const state = { language: 'en' };
const normalizeGeneographPersonNames = person => ({ first: '', middle: '', last: '', maiden: '', ...(person?.names || {}) });
const geneoPersonDisplayNames = normalizeGeneographPersonNames;
const calls = [];
const context = new Proxy({getLineDash: () => []}, {
    get(target, name) {
        if (name in target) return target[name];
        return (...args) => calls.push([name, ...args]);
    },
    set(target, name, value) { target[name] = value; return true; }
});
const GENEO_EXPORT_FONT_STACK = 'Export';
const document = { createElement: () => ({ getContext: () => ({ measureText: text => ({ width: text.length * 10 }) }) }) };
let outline = { strokeWidth: 1 };
const geneoResolveVisibleNodeAppearance = () => ({ fill: 'fill', stroke: { enabled: true }, text: 'ink', ...outline });
const geneoPaintCssColor = value => typeof value === 'string' ? value : 'border';
const geneoNodeCornerRadius = () => 0;
const normalizeGeneographShapeKind = kind => kind;
const geneoNodeTitle = () => 'Label';
const geneoNodeDisplayText = node => node.text;
const geneoText = key => key;
const geneoDrawingWorldPoints = () => [{x: 0, y: 0}, {x: 20, y: 20}];
let linkStatus = null;
const geneoNodeLinkStatus = () => linkStatus;
const geneoPersonCardEffectiveSettings = () => ({style:'details', fields:{photo:true},
    photoAlignment:'left', nameAlignment:'left', nameFontSize:16, detailsFontSize:16, nameFormat:'full'});
const geneoPersonCardPhotoBaseSize = () => 64;
const geneoPersonAvatarPaint = () => ({fill:'avatar', line:'avatar-line', ink:'avatar-ink'});
const geneoPersonInitials = () => 'AB';
const geneoPersonCardDisplayName = () => 'Ada Brown';
const shape = {type: 'shape', shapeKind: 'diamond', x: 0, y: 0, width: 100, height: 80};
geneoDrawFallbackCard(context, shape, 1, 'compact', true, 'selection');
assert.ok(calls.some(call => call[0] === 'moveTo' && call[1] === 50 && call[2] === 0));
assert.ok(calls.some(call => call[0] === 'lineTo' && call[1] === 100 && call[2] === 40));
assert.equal(calls.filter(call => call[0] === 'stroke').length, 2);
assert.equal(context.strokeStyle, 'selection');
assert.deepEqual(calls.slice(-4).map(call => call[0]), ['beginPath', 'rect', 'setLineDash', 'stroke'], 'a selected shape gets the box frame, not a second outline');
calls.length = 0;
geneoDrawFallbackCard(context, {...shape, shapeKind: 'ellipse'}, 1, 'compact', false, 'selection');
assert.ok(calls.some(call => call[0] === 'ellipse'));
assert.equal(calls.filter(call => call[0] === 'stroke').length, 1);
calls.length = 0;
geneoDrawFallbackCard(context, {...shape, type: 'drawing'}, 1, 'compact', true, 'selection');
assert.equal(calls.filter(call => call[0] === 'stroke').length, 2);
calls.length = 0;
geneoDrawFallbackCard(context, {...shape, type: 'person', width: 240, height: 120}, .1, 'overview', false, 'selection', {}, {});
assert.ok(calls.some(call => call[0] === 'fillText' && call[1] === 'AB'), 'overview keeps the avatar');
assert.ok(calls.some(call => call[0] === 'fillText' && call[1] === 'Ada Brown'), 'overview keeps the person name');
const personNode = {...shape, type:'person', width:240, height:120};
const twice = { nodes: [{ ...personNode, personId: 'p' }, { ...personNode, personId: 'p' }] };
const described = () => geneoCardPaintDescriptor({ ...personNode, personId: 'p' }, {}, twice);
const badgeX = described().personInfo.occurrence.x;
assert.equal(described().linkStatus, null);
linkStatus = 'differs';
assert.equal(described().linkStatus, 'differs');
assert.equal(described().personInfo.occurrence.x, badgeX - 14, 'the duplicate label makes room for the indicator');
linkStatus = null;
// A maiden name keeps its gap when the export font is narrower than the canvas font.
const pair = { size: 16, weight: 650, inlineGap: 6, laneLeft: 0, laneWidth: 200 };
assert.deepEqual(geneoExportChartRows([
    { ...pair, text: 'Ada Brown', x: 0, align: 'left' },
    { ...pair, text: '(Gray)', x: 150, align: 'left', inlineWithPrev: true, pairAlign: 'center' }
]).map(row => row.x), [22, 118], 'a centred pair stays centred and close together');
assert.deepEqual(geneoExportChartRows([
    { ...pair, text: 'Ada Brown', x: 120, align: 'right' },
    { ...pair, text: '(Gray)', x: 200, align: 'right', inlineWithPrev: true }
]).map(row => row.x), [134, 200], 'a right-aligned pair ends at the card edge');
for (const type of ['text', 'sticky'])
    assert.equal(geneoCardPaintDescriptor({...shape, type, text:'Note', appearance:{fontSize:40}}, null, {}).fontSize, 40,
        type + ' keeps its authored font size');
// Dashes grow with the outline, so round line ends leave a visible gap at every width (#868).
for (const type of ['shape', 'drawing', 'sticky', 'person'])
    for (const strokeWidth of [1, 2, 6, 12])
    {
        const person = type === 'person' ? {} : null;
        const dashOf = strokePattern =>
        {
            outline = { strokeWidth, strokePattern };
            return geneoCardPaintDescriptor({...personNode, type, points: [], appearance: {}}, person, {}).dash;
        };
        const dash = dashOf('dashed');
        assert.ok(dash[0] >= strokeWidth * 3 && dash[1] - strokeWidth >= strokeWidth * 2, type + ' stays dashed at ' + strokeWidth + ' px');
        const dotted = dashOf('dotted'), alternating = dashOf('alternating');
        assert.ok(dotted.length === 2 && dotted[1] - strokeWidth >= dotted[0], type + ' keeps its dots apart at ' + strokeWidth + ' px');
        assert.ok(alternating.length === 4 && alternating[2] > alternating[0] && alternating[1] - strokeWidth >= strokeWidth, type + ' has short and long dashes at ' + strokeWidth + ' px');
        outline = { strokeWidth, strokePattern: 'solid' };
        assert.deepEqual(geneoCardPaintDescriptor({...personNode, type, points: [], appearance: {}}, person, {}).dash, []);
    }
`)(assert);

console.log('Geneograph fallback painter selection and shape regression passed.');
