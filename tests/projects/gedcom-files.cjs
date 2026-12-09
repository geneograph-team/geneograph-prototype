'use strict';

// GEDCOM import scripts in src/index.html order, so tests load the importer as the app does.
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../../src/index.html'), 'utf8');
const files = [...html.matchAll(/<script src="(modules\/projects\/gedcom-[^"]+)\.js"/g)].map(match => match[1]);
const source = () => files.map(file => fs.readFileSync(path.join(__dirname, '../../src', file + '.js'), 'utf8')).join('\n');

module.exports = { files, source };
