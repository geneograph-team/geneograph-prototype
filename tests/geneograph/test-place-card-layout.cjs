'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Place cards draw the icon and name at one size and keep them inside the card (#877).
const source = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-model.js'), 'utf8').replace(/\r\n/g, '\n');
const section = source.slice(source.indexOf('function geneoPlaceUsesAutoSize('), source.indexOf('// A page element of a place card follows'));
const context = vm.createContext({
    geneoChartMeasureText: (text, size) => text.length * size * .6,
    resolveGeneographPlace: node => ({ displayName: node.name }),
    geneoNodeDefaults: () => ({ width: 240, height: 54 }),
    geneoNodeMinimumSize: () => ({ width: 96, height: 44 }),
    geneoNodeMaximumSize: () => ({ width: 10000, height: 10000 }),
    geneoNumber: (value, fallback, minimum, maximum) => Math.min(maximum, Math.max(minimum, value ?? fallback))
});
vm.runInContext(section, context);
const card = (fontSize, extra = {}, appearance = {}) => ({ type: 'place', name: 'Pawford', placeSizeMode: 'auto', width: 240, height: 54, ...extra,
    appearance: { fontSize, showIcon: true, stroke: { enabled: true }, strokeWidth: 1, ...appearance } });
const layout = node => context.geneoPlaceCardLayout(node, node.name);
const contentWidth = (node, { fontSize, showIcon }) => (showIcon ? 30 / 13 * fontSize : 0) + node.name.length * fontSize * .6;

for (const fontSize of [8, 13, 30, 72])
    for (const showIcon of [true, false])
        for (const strokeWidth of [1, 12])
        {
            const node = card(fontSize, {}, { showIcon, strokeWidth });
            context.geneoFitPlaceCard(node);
            assert.equal(layout(node).fontSize, fontSize, `an automatic card has room for ${fontSize} px text`);
            assert.equal(context.geneoFitPlaceCard(node), false, 'fitting again changes nothing');
        }
const normal = card(13);
context.geneoFitPlaceCard(normal);
assert.equal(normal.height, 54, 'the default text keeps the default height');

const withIcon = card(30), withoutIcon = card(30, {}, { showIcon: false });
context.geneoFitPlaceCard(withIcon);
context.geneoFitPlaceCard(withoutIcon);
assert.ok(withoutIcon.width < withIcon.width, 'hiding the icon frees its space');

for (const node of [card(72, { placeSizeMode: 'manual' }), card(20, { placeSizeMode: 'manual', name: 'A very long place name in the parish' }),
    card(40, { placeSizeMode: 'manual', width: 96, height: 44 }, { strokeWidth: 12 }), card(72, { placeSizeMode: 'manual', width: 900 })])
{
    const { width, height } = node;
    const drawn = layout(node);
    assert.equal(context.geneoFitPlaceCard(node), false, 'a manual size is kept');
    assert.deepEqual([node.width, node.height], [width, height]);
    assert.ok(drawn.fontSize < node.appearance.fontSize, 'content that does not fit becomes smaller');
    assert.ok(contentWidth(node, drawn) + drawn.inset * 2 <= width + 1e-6, 'icon and name stay inside the width');
    assert.ok(20 / 13 * drawn.fontSize + node.appearance.strokeWidth * 2 <= height, 'the icon stays inside the height');
}

console.log('Place cards fit their icon and name at every font size, with and without the icon.');
