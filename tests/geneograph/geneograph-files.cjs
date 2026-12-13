'use strict';

// Geneograph scripts split from the former editor-core, pickers and controls
// files, in src/index.html order. Tests that load or slice a former file use
// the group's concatenated source, which keeps the original declaration order.
const fs = require('node:fs');
const path = require('node:path');

const GROUPS = {
    'editor-core': [
        'geneograph-toolbar.js',
        'geneograph-board-validation.js',
        'geneograph-board-dialogs.js',
        'geneograph-editor-core.js',
        'geneograph-board-records.js',
        'geneograph-history-selection.js',
        'geneograph-viewport.js',
        'geneograph-connection-geometry.js'
    ],
    'pickers': [
        'geneograph-place-picker.js',
        'geneograph-place-sync.js',
        'geneograph-note-picker.js',
        'geneograph-canvas-handlers.js',
        'geneograph-relative-picker.js',
        'geneograph-person-matches.js',
        'geneograph-person-dialog.js',
        'geneograph-image-picker.js'
    ],
    'controls': [
        'geneograph-person-controls.js',
        'geneograph-bulk-controls.js',
        'geneograph-canvas-controls.js',
        'geneograph-controls.js',
        'geneograph-sidebar-controls.js',
        'geneograph-keyboard.js'
    ]
};
const files = group => GROUPS[group].map(file => 'modules/geneograph/' + file.replace(/\.js$/, ''));
const source = group => GROUPS[group]
    .map(file => fs.readFileSync(path.join(__dirname, '../../src/modules/geneograph', file), 'utf8')).join('\n');
// A former file path or name (for example src/modules/geneograph/geneograph-controls.js)
// resolves to its group source; any other path returns null.
const groupSource = file =>
{
    const group = /(?:^|[\/])geneograph-(editor-core|pickers|controls)\.js$/.exec(file)?.[1];
    return group ? source(group) : null;
};

module.exports = { GROUPS, files, source, groupSource };
