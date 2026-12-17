'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const layer = {};
const file = { id: 'a', projectId: 'p', personRegions: { one: { x: .1, y: .2, width: .3, height: .4 } } };
let opened, refreshes = 0;
const context = {
    document: { addEventListener() {} }, state: { activeModule: 'Archive', archiveFileLayout: 'images' },
    archiveFilePersonIds: () => ['one', 'missing'], normalizeFaceRegion: r => r,
    getPerson: () => ({ projectId: 'p' }), personDisplayName: () => 'Ada', escapeHtml: String,
    currentProjectId: () => 'p', openMediaViewer: options => { opened = options; },
    archiveMediaViewerItem: f => ({ ...f, refreshOwner: () => refreshes++ })
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../src/modules/archive/archive-image-view.js'), 'utf8') +
    '\nthis.view = archiveImageView;', context);
Object.assign(context.view, {
    files: [file], geometry: { scale: 2, left: -40, top: -50 },
    host: { querySelector: key => key === '[data-av-areas]' ? layer : {}, closest: () => null }
});
context.archiveImageAreas();
assert.equal(layer.hidden, true);
context.view.areas = true;
context.archiveImageAreas();
assert.match(layer.innerHTML, /left:10%;top:20%;width:30%;height:40%/);
assert.equal(opened, undefined);
context.archiveImageTag();
assert.equal(opened.start, 'tag');
assert.equal(opened.dock.initialView.scale, 2);
opened.onClose();
assert.equal(refreshes, 0);
context.archiveImageTag();
opened.items[0].refreshOwner();
assert.equal(refreshes, 0);
opened.onClose();
assert.equal(refreshes, 1);
console.log('Archive areas, explicit tagging, initial zoom and deferred refresh passed.');
