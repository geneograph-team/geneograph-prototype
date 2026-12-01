'use strict';

const assert = require('node:assert/strict');

module.exports = function sourceSection(source, firstName, nextName)
{
    const start = source.indexOf('function ' + firstName + '(');
    const end = source.indexOf('function ' + nextName + '(', start);
    assert.ok(start >= 0 && end > start, `Missing section ${firstName} -> ${nextName}`);
    return source.slice(start, end);
};
