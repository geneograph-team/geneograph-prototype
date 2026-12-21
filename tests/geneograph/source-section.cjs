'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = function sourceSection(source, firstName, nextName)
{
    const start = source.indexOf('function ' + firstName + '(');
    const end = source.indexOf('function ' + nextName + '(', start);
    assert.ok(start >= 0 && end > start, `Missing section ${firstName} -> ${nextName}`);
    return source.slice(start, end);
};

// The shared painting order of objects and lines, for contexts that run its callers.
const render = fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph/geneograph-canvas-render.js'), 'utf8');
module.exports.paintOrder = render.slice(render.indexOf('const GENEO_LINE_BACKDROP_TYPES'), render.indexOf('function renderGeneographObject('))
    + render.slice(render.indexOf('function geneoSidebarConnectionOwner('));
