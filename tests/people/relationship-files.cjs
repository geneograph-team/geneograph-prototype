'use strict';

// People relationship scripts split from the former relationship-editor.js, in
// src/index.html order. Tests that load or slice the former file use the group's
// concatenated source, which keeps the original declaration order.
const fs = require('node:fs');
const path = require('node:path');

const GROUPS = {
    'relationship-editor': [
        'relationship-editor.js',
        'relationship-rules.js',
        'relationship-family-choices.js',
        'relationship-mutations.js',
        'relationship-add-person.js',
        'relationship-possible-matches.js',
        'relationship-unlink.js',
        'relationship-dialogs.js'
    ]
};
const files = group => GROUPS[group].map(file => 'modules/people/' + file.replace(/\.js$/, ''));
const source = group => GROUPS[group]
    .map(file => fs.readFileSync(path.join(__dirname, '../../src/modules/people', file), 'utf8')).join('\n');
// A former file path or name (for example src/modules/people/relationship-editor.js)
// resolves to its group source; any other path returns null.
const groupSource = file => /(?:^|[\/])relationship-editor\.js$/.test(file) ? source('relationship-editor') : null;

module.exports = { GROUPS, files, source, groupSource };
