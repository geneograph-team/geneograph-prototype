'use strict';
// Genealogy dates (#726): stored labels stay canonical English in every interface
// language, display text and parser words come from each language's catalog and Intl,
// and English and Russian input keeps parsing in any language.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('./i18n-test-context.cjs');

const root = path.join(__dirname, '../..');
const state = { language: 'en' };
const context = vm.createContext({ console, state, escapeHtml: value => String(value), Intl });
installI18n(context, { provenance: false });
vm.runInContext(fs.readFileSync(path.join(root, 'src/shared/genealogy-dates.js'), 'utf8'), context,
    { filename: 'genealogy-dates.js' });
const run = code => vm.runInContext(code, context);
const parse = text => run(`parseGenealogyDateText(${JSON.stringify(text)})`);
const display = (value, language) => context.genealogyDateDisplay(value, language);

// 1. The same date typed in any supported language stores the same canonical label.
const typed = {
    en: ['About 14 Feb 1915', 'Between 1890 and Mar 1900', 'Calculated 1900', 'Day 14, 1900', 'Date unknown'],
    ru: ['около 14 февраля 1915 г.', 'между 1890 и март 1900', 'Вычислено: 1900', 'День 14, 1900', 'дата неизвестна'],
    uk: ['близько 14 лютого 1915 р.', 'між 1890 і березень 1900', 'обчислено 1900', 'день 14, 1900', 'дата невідома']
};
const canonical = ['About 14 Feb 1915', 'Between 1890 and Mar 1900', 'Calculated 1900', 'Day 14, 1900', ''];
for (const interfaceLanguage of ['en', 'ru', 'uk'])
{
    state.language = interfaceLanguage;
    for (const [language, texts] of Object.entries(typed))
        texts.forEach((text, index) =>
        {
            const result = parse(text);
            assert.ok(result.valid, `${language} "${text}" parses in the ${interfaceLanguage} interface`);
            assert.equal(result.value.dateLabel, canonical[index], `${language} "${text}" stores the canonical label`);
            assert.equal(display(result.value), index === 4 ? 'Date unknown' : canonical[index], 'No language gives the canonical label');
        });
}

// 2. Display text follows the language: words from the catalog, month names from Intl.
const exact = { mode: 'exact', from: '1915', to: '2000' };
for (const date of ['1915', '14 FEB 1915', 'about 1915'])
    assert.equal(context.genealogyDateMatchesYearFilter(parse(date).value, exact), true, date);
for (const date of ['1914', '1916', ''])
    assert.equal(context.genealogyDateMatchesYearFilter(parse(date).value, exact), false, date);
const about = parse('about 14 FEB 1915').value;
const between = parse('between 1890 and Mar 1900').value;
assert.equal(display(about, 'en'), 'About 14 Feb 1915');
assert.equal(display(about, 'ru'), 'Около 14 февраля 1915');
assert.equal(display(about, 'uk'), 'Близько 14 лютого 1915');
assert.equal(display(between, 'ru'), 'Между 1890 и март 1900');
assert.equal(display(between, 'uk'), 'Між 1890 і березень 1900');
assert.equal(context.dateLabelFromParts(1900, 2, null, 'ru'), 'февраль 1900');
assert.equal(context.dateLabelFromParts(null, 2, 4, 'uk', { padDay: false }), '4 лютого');
assert.equal(context.dateLabelFromParts(1900, null, 4, 'ru'), 'День 4, 1900');

// 3. Julian and Gregorian conversion keeps the day; partial dates have no single equivalent.
const convert = (year, month, day, from, to) => ({ ...context.convertGenealogyDateParts({ year, month, day }, from, to) });
assert.deepEqual(convert(1918, 2, 14, 'Gregorian', 'Julian'), { year: 1918, month: 2, day: 1 });
assert.deepEqual(convert(1582, 10, 5, 'Julian', 'Gregorian'), { year: 1582, month: 10, day: 15 });
assert.deepEqual(convert(1732, 2, 11, 'Julian', 'Gregorian'), { year: 1732, month: 2, day: 22 });
assert.deepEqual(convert(1700, 2, 29, 'Julian', 'Gregorian'), { year: 1700, month: 3, day: 11 });
assert.equal(context.convertGenealogyDateParts({ year: 1700, month: 2, day: 29 }, 'Gregorian', 'Julian'), null, 'Not a Gregorian date');
assert.equal(context.convertGenealogyDateParts({ year: 1900, month: 2 }, 'Gregorian', 'Julian'), null, 'Partial date');
assert.equal(context.convertGenealogyDateParts({ year: 1, month: 1, day: 1 }, 'Julian', 'Gregorian'), null, 'Before year 1');
for (let day = context.genealogyDayNumber(1500, 1, 1, 'Gregorian'); day < context.genealogyDayNumber(2100, 1, 1, 'Gregorian'); day += 37)
{
    const gregorian = context.genealogyCivilFromDay(day);
    const julian = convert(gregorian.year, gregorian.month, gregorian.day, 'Gregorian', 'Julian');
    assert.equal(context.genealogyDayNumber(julian.year, julian.month, julian.day, 'Julian'), day, 'Same day number');
    assert.deepEqual(convert(julian.year, julian.month, julian.day, 'Julian', 'Gregorian'), { ...gregorian });
}

// 4. GEDCOM month codes and the canonical English names parse in every interface language.
state.language = 'uk';
for (const [text, month] of [['FEB', '02'], ['September', '09'], ['сент.', '09'], ['лист.', '11'], ['мая', '05']])
    assert.equal(context.monthByName(text), month, `"${text}" is month ${month}`);
assert.equal(context.genealogyQualifierPrefix('після 1900')?.type, 'After');
assert.equal(context.genealogyQualifierPrefix('ca. 1900')?.type, 'About / Circa');
assert.equal(context.genealogyQualifierPrefix('до 1900')?.type, 'Before');
state.language = 'en';

// 5. Short spellings people type, including the ones the app itself displays.
for (const language of ['en', 'ru', 'uk'])
{
    state.language = language;
    for (const [text, label] of [['ок. 1915', 'About 1915'], ['ок 1915', 'About 1915'], ['ок.1915', 'About 1915'], ['~1915', 'About 1915'],
        ['~ 1915', 'About 1915'], ['1915 г.', '1915'], ['1915г', '1915'], ['15 г.', '0015'], ['фев 1915', 'Feb 1915'],
        ['14 фев 1915', '14 Feb 1915'], ['14 фев. 1915 года', '14 Feb 1915'], ['сен 1915', 'Sep 1915'], ['1915 р.', '1915']])
        assert.equal(parse(text).value?.dateLabel, label, `"${text}" in the ${language} interface`);
    for (const text of ['ок', '~', 'фе 1915', '1915 x']) assert.equal(parse(text).valid, false, `"${text}" is not a date`);
    // A number that may be a day or a year resolves to text in the interface language.
    assert.equal(parse('15').ambiguity, 15);
    assert.equal(parse(context.genealogyDatePartText('day', 15)).value.first.day, 15);
    assert.equal(parse(context.genealogyDatePartText('year', 15)).value.first.year, 15);
}
state.language = 'ru';
assert.equal(context.genealogyDatePartText('day', 15), 'День 15');
state.language = 'en';

console.log('Genealogy date canonical labels, localized display, multilingual parsing and calendar conversion passed.');
