'use strict';

// Every place picker and suggestion list names a place the same way (#949):
// the name first, then its region and country, for localized and plain records alike.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const translations = { built: 'Вискерфилд, Йоркшир, Англия' };
const context = vm.createContext({ placesText: key => key });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../src/modules/places/place-record-helpers.js'), 'utf8'), context);
// Stand in for the localized sample names the real display owners read.
Object.assign(context, {
    placeLocalizedDisplayText: place => translations[place.id] || place.name || '',
    placeDisplayText: place => place.name || ''
});

const lines = place => ({ ...context.placePickerLines(place) });
assert.deepEqual(lines({ id: 'plain', name: 'Leeds, Yorkshire, England' }), { name: 'Leeds', context: 'Yorkshire, England' });
assert.deepEqual(lines({ id: 'built', name: 'Whiskerfield, Yorkshire, England' }), { name: 'Вискерфилд', context: 'Йоркшир, Англия' },
    'localized sample places keep their region and country line');
assert.deepEqual(lines({ id: 'country', name: 'England' }), { name: 'England', context: '' });
console.log('place picker lines ok');
