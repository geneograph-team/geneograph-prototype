'use strict';

// Shared scripts split from the former src/shared/shared-actions.js (#708),
// in src/index.html order. Tests that load or slice the former file read the
// concatenated source, which keeps the original declaration order.
const fs = require('node:fs');
const path = require('node:path');

const FILES = [
    'project-covers.js',
    'project-navigation.js',
    'project-actions.js',
    'anchored-menus.js',
    'project-create.js',
    'modals.js',
    'toasts.js',
    'rich-text.js',
    'central-note-records.js'
];
const sharedActionsSource = () => FILES
    .map(file => fs.readFileSync(path.join(__dirname, '../../src/shared', file), 'utf8')).join('\n');

module.exports = { FILES, sharedActionsSource };
