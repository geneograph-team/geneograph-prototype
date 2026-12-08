'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { featureFilter } = require('@maplibre/maplibre-gl-style-spec');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const style = JSON.parse(fs.readFileSync(path.join(__dirname,
    '../../src/assets/map-styles/liberty-dark.json'), 'utf8'));
const layers = [
    { id: 'highway-shield-non-us', networks: ['e-road', ''], excludes: ['us-interstate', 'us-highway', 'us-state'] },
    { id: 'highway-shield-us-interstate', networks: ['us-interstate'], excludes: ['e-road', 'us-highway', 'us-state'] },
    { id: 'road_shield_us', networks: ['us-highway', 'us-state'], excludes: ['e-road', 'us-interstate'] }
];
// Exercise the actual constructor option using the adapter's existing
// renderer boundary. Only substitute the private library binding for the
// test double; the style callback and constructor are production code.
const adapterSource = fs.readFileSync(path.join(__dirname,
    '../../src/modules/places/map-adapter.js'), 'utf8');
assert.ok(adapterSource.includes('let library = null;'));
const context = installI18n(vm.createContext({
    URL,
    document: { baseURI: 'https://example.test/geneograph/' },
    PLACES_MAP_CONFIG: {
        styles: { light: 'https://tiles.openfreemap.org/styles/liberty', dark: 'assets/map-styles/liberty-dark.json' },
        defaultCenter: { lng: 0, lat: 0 }, defaultZoom: 3, minZoom: 1, maxZoom: 18
    },
    testLibrary: {
        Map: class
        {
            constructor(options) { this.options = options; }
        }
    }
}), { provenance: false });
vm.runInContext(adapterSource.replace('let library = null;', 'let library = testLibrary;'), context);
const adapter = vm.runInContext('placesMapAdapter', context);
const light = adapter.createMap({}, 'light').options;
const dark = adapter.createMap({}, 'dark').options;
assert.equal(light.locale['Map.Title'], 'Map', 'MapLibre canvas label comes from the catalog');
assert.equal(light.style, 'https://tiles.openfreemap.org/styles/liberty');
assert.equal(dark.style, 'https://example.test/geneograph/assets/map-styles/liberty-dark.json');
assert.equal(light.transformStyle, dark.transformStyle, 'Every initial theme registers the same persistent callback');

const affectedIds = new Set(layers.map(layer => layer.id));
const guard = ['==', ['typeof', ['get', 'ref_length']], 'number'];
const guardKey = JSON.stringify(guard);
const unguarded = {
    ...style,
    layers: style.layers.map(layer => affectedIds.has(layer.id)
        ? { ...layer, filter: layer.filter.filter(part => JSON.stringify(part) !== guardKey) }
        : layer)
};
const snapshot = JSON.stringify(unguarded);
const unrelated = { ...unguarded.layers.find(layer => affectedIds.has(layer.id)), id: 'unrelated-shield' };
const differentSource = { ...unguarded.layers.find(layer => affectedIds.has(layer.id)), source: 'other' };
const differentThreshold = {
    ...unguarded.layers.find(layer => affectedIds.has(layer.id)),
    filter: ['all', ['<=', ['get', 'ref_length'], 8]]
};
const patched = light.transformStyle(undefined, unguarded);
assert.equal(JSON.stringify(patched), JSON.stringify(style), 'Only the three known guards are added');
assert.equal(JSON.stringify(unguarded), snapshot, 'Fetched style is not mutated');
assert.equal(light.transformStyle(patched, patched), patched, 'Repeated application is a no-op');
assert.equal(dark.transformStyle(patched, style), style, 'Bundled dark style is already guarded');
assert.equal(dark.transformStyle(style, unguarded).layers.length, style.layers.length);
assert.equal(JSON.stringify(dark.transformStyle(style, unguarded)), JSON.stringify(style),
    'The callback installed on a dark-start map also guards light on style swap');
for (const layer of [unrelated, differentSource, differentThreshold])
{
    const futureStyle = { ...style, layers: [layer] };
    assert.equal(light.transformStyle(style, futureStyle), futureStyle,
        'Unrelated or changed upstream expressions are not rewritten');
}

const globals = { zoom: 12 };
const warnings = [];
const originalWarn = console.warn;
console.warn = (...args) => warnings.push(args.join(' '));
try
{
    // Prove the installed evaluator emits the original type warning, so the
    // warning assertions below cannot pass merely because nothing evaluates.
    const unsafe = featureFilter(['<=', ['get', 'ref_length'], 6], 'unsafe shield control').filter;
    assert.equal(unsafe(globals, { type: 2, properties: {} }), false);
    assert.ok(warnings.some(message => /expected value to be of type number.*null/i.test(message)),
        'Unguarded numeric comparison should reproduce the warning');
    warnings.length = 0;

    for (const basemap of [style, patched])
    for (const { id, networks, excludes } of layers)
    {
        const layer = basemap.layers.find(candidate => candidate.id === id);
        assert.ok(layer, id);
        const filter = featureFilter(layer.filter, id).filter;
        for (const network of networks)
        {
            for (const properties of [
                {}, { ref_length: null }, { ref_length: '3' },
                { ref_length: 'abc' }, { ref_length: true }, { ref_length: false },
                { ref_length: [] }, { ref_length: {} }
            ])
            {
                assert.equal(filter(globals, { type: 2, properties: { network, ...properties } }), false,
                    id + ': invalid reference length ' + JSON.stringify(properties));
            }
            for (const [length, expected] of [[0, true], [3, true], [6, true], [7, false]])
            {
                for (const type of [2, 'MultiLineString'])
                {
                    assert.equal(filter(globals, { type, properties: { network, ref_length: length } }), expected,
                        id + ': numeric length ' + length + ', geometry ' + type);
                }
            }
            for (const type of [1, 3])
            {
                assert.equal(filter(globals, { type, properties: { network, ref_length: 3 } }), false,
                    id + ': non-road geometry');
            }
        }
        for (const network of excludes)
        {
            assert.equal(filter(globals, { type: 2, properties: { network, ref_length: 3 } }), false,
                id + ': excluded road network ' + network);
        }
    }
    assert.deepEqual(warnings, [], 'Valid and invalid road-shield inputs must not warn');
}
finally
{
    console.warn = originalWarn;
}
console.log('Road-shield style transforms and filters preserve numeric, network and geometry rules without type warnings.');
