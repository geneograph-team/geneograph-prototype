'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { featureFilter } = require('@maplibre/maplibre-gl-style-spec');

const style = JSON.parse(fs.readFileSync(path.join(__dirname,
    '../../src/assets/map-styles/liberty-dark.json'), 'utf8'));
const layers = [
    { id: 'highway-shield-non-us', networks: ['e-road', ''], excludes: ['us-interstate', 'us-highway', 'us-state'] },
    { id: 'highway-shield-us-interstate', networks: ['us-interstate'], excludes: ['e-road', 'us-highway', 'us-state'] },
    { id: 'road_shield_us', networks: ['us-highway', 'us-state'], excludes: ['e-road', 'us-interstate'] }
];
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

    for (const { id, networks, excludes } of layers)
    {
        const layer = style.layers.find(candidate => candidate.id === id);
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
console.log('Road-shield filters preserve numeric, network and geometry rules without type warnings.');
