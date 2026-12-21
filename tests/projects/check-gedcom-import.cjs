'use strict';

const relationshipFiles = require('../people/relationship-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const context = installI18n(vm.createContext({
    TextDecoder, TextEncoder, Blob, File, URL, Response, AbortController, AbortSignal, performance, structuredClone,
    setTimeout, clearTimeout,
    state: { language: 'en' },
    window: { location: { href: 'http://localhost/' } },
    document: { documentElement: { lang: 'en' } },
    t: value => value,
    escapeHtml: value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}));
for (const file of [
    'core/icons', 'core/geocoder-adapter', 'shared/genealogy-dates', 'shared/person-name-helpers', 'modules/places/place-record-helpers',
    'shared/relationships', 'shared/parentage-rules', 'modules/people/relationships', 'shared/tree-seed-model',
    'shared/rich-text', 'modules/people/person-form-fields', 'modules/people/person-editor', ...relationshipFiles.files('relationship-editor'),
    'modules/archive/archive-sources', 'core/validation', 'core/project-board-validation', 'shared/file-formats', 'modules/archive/archive-documents', ...require('./gedcom-files.cjs').files
])
{
    const filename = path.join(__dirname, '../../src', file + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}

const header = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];
const file = rows => [...header, ...rows, '0 TRLR'].join('\n');
const rows = [
    '0 @I1@ INDI', '1 NAME Мария /Иванова/', '1 BIRT', '2 DATE ABT 1970', '2 PLAC Москва',
    '1 OCCU Archivist', '1 DEAT N', '1 NOTE Person note',
    '0 @I2@ INDI', '1 NAME Ada /Example/', '1 FAMC @F2@', '2 PEDI foster',
    '1 BIRT', '2 DATE BET 1995 AND 1997',
    '0 @I3@ INDI', '1 NAME Robert /Example/', '1 SEX M',
    '0 @F1@ FAM', '1 HUSB @I3@', '1 WIFE @I1@', '1 CHIL @I2@',
    '1 MARR', '2 DATE BEF 1999', '2 PLAC Москва',
    '0 @F2@ FAM', '1 WIFE @I1@',
    '0 @F3@ FAM', '1 HUSB @I3@', '1 WIFE @I1@', '1 MARR N'
];
const source = file(rows);
const project = { id: 'ged-project', name: 'GEDCOM test', createdAt: '2026-01-01T00:00:00Z' };
const parse = value => context.parseGedcomImport(value);
const map = value => context.mapGedcomImport(parse(value), project);
// Size and time never stop an import: more records, longer lines and a clock
// far past the former deadlines still import.
{
    const realPerformance = context.performance;
    let clock = 0;
    context.performance = { now: () => clock += 60000 };
    try
    {
        const large = map(file([...Array.from({ length: 30100 }, (_, index) => '0 @S' + index + '@ SUBM'),
            '0 @I1@ INDI', '1 NOTE ' + 'x'.repeat(9000)]));
        assert.equal(large.records.people.length, 1);
        assert.equal(large.records.notes[0].body.length, 9000);
        assert.deepEqual(Array.from(context.prepareProjectDraft({ id: 'large', name: 'Large',
            metadata: Array.from({ length: 1000100 }, () => 0) }, {}).errors).filter(error => error.includes('exceeds')), []);
    }
    finally
    {
        context.performance = realPerformance;
    }
}
// The dialog runs the same steps in slices, reports phases and stops on Cancel.
async function checkGedcomSteps()
{
    context.uploadPaint = () => new Promise(resolve => setImmediate(resolve));
    const phases = [];
    const run = (steps, isCurrent = () => true) => context.runGedcomSteps(steps,
        { kind: 'gedcomMap', isCurrent, onPhase: step => phases.push(step.phase) });
    const parsed = await run(context.parseGedcomImportSteps(source));
    const stepped = await run(context.mapGedcomImportSteps(parsed, project));
    assert.equal(JSON.stringify(stepped.records), JSON.stringify(map(source).records));
    assert.deepEqual(phases, ['reading', 'preparing', 'checking']);
    let calls = 0;
    assert.equal(await run(context.mapGedcomImportSteps(parsed, project), () => ++calls < 2), null, 'Cancel stops the steps');
    await assert.rejects(run(context.parseGedcomImportSteps('0 HEAD\nbroken')), /Malformed/);
    assert.equal(context.gedcomImportErrorDetail(vm.runInContext("new RangeError('Invalid string length')", context)),
        context.gedcomText('errors.tooLargeForDevice'));
}
checkGedcomSteps().catch(error =>
{
    console.error(error);
    process.exitCode = 1;
});
const decoded = context.decodeGedcomImport(Buffer.from('\uFEFF' + source));
const mapped = map(decoded);
assert.deepEqual(Array.from(mapped.errors), []);
const { people, families, places, events } = mapped.records;
assert.equal(people[0].names.first, 'Мария');
assert.equal(people[0].gender, 'unknown');
assert.equal(people[0].livingStatus, 'Living');
assert.equal(people[1].livingStatus, 'Living');
assert.equal(people[0].birth.first.year, 1970);
assert.equal(people[1].birth.first.year, 1995);
assert.equal(people[1].birth.second.year, 1997);
assert.equal(people[0].attributes[0].value, 'Archivist');
assert.equal(places.length, 1);
assert.equal(places[0].name, 'Москва');
assert.equal(families.length, 3);
assert.equal(families[0].partnerBId, families[2].partnerBId);
assert.notEqual(families[0].id, families[2].id);
assert.equal(families[1].partnerAId, '');
assert.equal(families[1].childIds[0], people[1].id);
assert.deepEqual(Object.values(families[0].parentChildTypes), ['Biological', 'Biological']);
assert.equal(Object.values(families[1].parentChildTypes)[0], 'Foster');
assert.equal(families[2].relationshipType, 'Unknown relationship');
assert.ok(events.some(event => event.type === 'marriage'));
assert.equal(mapped.records.notes[0].body, 'Person note');
assert.equal(mapped.records.notes[0].linkedPersonIds[0], people[0].id);
assert.ok(!mapped.warnings.some(warning => warning.tag === 'NOTE'));
assert.equal(JSON.stringify(map(decoded).records), JSON.stringify(mapped.records));
const estimated = map(source.replace('ABT 1970', 'EST AUG 1970').replace('1 DEAT N', '1 DEAT Y'));
assert.equal(estimated.records.people[0].birth.dateType, 'About / Circa');
assert.equal(estimated.records.people[0].birth.first.month, 8);
assert.equal(estimated.records.people[0].birth.originalText, 'EST AUG 1970');
assert.equal(estimated.records.people[0].livingStatus, 'Deceased');
assert.ok(!estimated.warnings.some(warning => warning.kind === 'date-text'));
const julian = map(source.replace('ABT 1970', '@#DJULIAN@ 29 MAR 1836')).records.people[0].birth;
assert.equal(julian.calendar, 'Julian');
assert.deepEqual([julian.first.year, julian.first.month, julian.first.day], [1836, 3, 29]);
assert.equal(julian.originalText, '@#DJULIAN@ 29 MAR 1836');
assert.equal(context.parseGedcomDate('ABT @#DJULIAN@ 29 FEB 1900').value.calendar, 'Julian');
assert.equal(context.parseGedcomDate('BET @#DJULIAN@ 1836 AND @#DGREGORIAN@ 1837').valid, false);
const interpreted = map(source.replace('ABT 1970', 'INT 1970 (estimated from census)'));
assert.equal(interpreted.records.people[0].birth.originalText, 'INT 1970 (estimated from census)');
assert.equal(interpreted.records.people[0].birth.dateType, 'Calculated');
assert.equal(interpreted.records.people[0].birth.first.year, 1970);
assert.ok(!interpreted.warnings.some(warning => warning.kind === 'date-text'));
assert.equal(context.parseGedcomDate('CAL 2 MAR 1870').value.dateType, 'Calculated');
assert.equal(context.parseGedcomDate('FROM 1904 TO 1915').valid, false);
assert.match(context.genealogyDateDisplay(interpreted.records.people[0].birth), /^Calculated /);


// MyHeritage EVEN/TYPE relative-death records are imported custom facts,
// not inferred deaths of an identified spouse. Keep the source type and
// localize only the recognized imported record (never an authored twin).
{
    const sourceTitle = 'Death of Spouse';
    const originalT = context.t;
    context.t = key => context.state.language === 'ru' && key === 'Death of spouse'
        ? 'Смерть супруга или супруги' : key;
    try
    {
        for (const language of ['en', 'ru'])
        {
            context.state.language = language;
            const relative = map(file(['1 SOUR MYHERITAGE', '0 @I1@ INDI', '1 NAME Test /Person/',
                '1 EVEN', '2 TYPE ' + sourceTitle, '2 DATE 1950']));
            assert.deepEqual(Array.from(relative.errors), []);
            const attribute = relative.records.people[0].attributes[0];
            const event = relative.records.events.find(item => item.type === 'customFact');
            assert.equal(attribute.type, sourceTitle);
            assert.equal(event.title, sourceTitle);
            assert.equal(event.editTarget.recordId, attribute.id);
            assert.equal(context.importedRelativeDeathFactTitle(attribute),
                language === 'ru' ? 'Смерть супруга или супруги' : sourceTitle);
            assert.equal(context.importedRelativeDeathFactTitle({ ...attribute }), null);
            attribute.type = 'Personal title';
            assert.equal(context.importedRelativeDeathFactTitle(attribute), null);
        }
    }
    finally
    {
        context.state.language = 'en';
        context.t = originalT;
    }
}

const richNotes = map(file([
    '1 SOUR MYHERITAGE',
    '0 @I1@ INDI', '1 NAME Ada /Example/', '1 NOTE @N1@',
    '1 OCCU Researcher', '2 NOTE <p>Archive <em>extract</em></p>',
    '1 SOUR @S1@', '2 PAGE <span>Record &amp; page</span>',
    '2 DATA', '3 TEXT <p><strong>Evidence</strong> <a href="https://example.test/record?a=1&amp;b=2">link</a></p>',
    '0 @I2@ INDI', '1 NOTE @N1@',
    '0 @N1@ NOTE <p style="text-align:left;"><strong><span style="font-family:Calibri;font-size:13pt">Архив &amp; ',
    '1 CONC опись</span></strong><br />запись&nbsp;№ 29</p>',
    '1 CONT <p><u>Second</u> &lt;literal&gt; &#x41;</p><ul><li>One</li><li><i>Two</i></li></ul><p>&nbsp;</p>',
    '0 @S1@ SOUR', '1 TITL <b>Archive</b>', '1 TEXT <p>Source &amp; text <a href="https://example.test/source">record</a></p>'
]));
assert.deepEqual(Array.from(richNotes.errors), []);
const importedRich = richNotes.records.notes[0];
assert.equal(importedRich.title, 'Архив & опись');
assert.equal(importedRich.body, 'Архив & опись\nзапись № 29\nSecond <literal> A\nOne\nTwo');
assert.equal(importedRich.bodyFormat, 'quill-delta-v1');
assert.equal(importedRich.bodyDelta.ops.map(op => op.insert).join(''), importedRich.body + '\n');
assert.ok(importedRich.bodyDelta.ops.some(op => op.attributes?.bold && op.insert.includes('Архив')));
assert.ok(importedRich.bodyDelta.ops.some(op => op.attributes?.underline && op.insert === 'Second'));
assert.equal(importedRich.bodyDelta.ops.filter(op => op.attributes?.list === 'bullet').length, 2);
assert.equal(importedRich.linkedPersonIds.length, 2);
assert.equal(richNotes.records.people[0].attributes[0].notes, 'Archive extract');
assert.equal(richNotes.records.sources[0].title, 'Archive');
const citationRich = richNotes.records.sources[0];
assert.ok(citationRich.notes.includes('Source & text record (https://example.test/source)'));
assert.ok(citationRich.notes.includes('Page or reference: Record & page'));
assert.ok(citationRich.notes.includes('Evidence link (https://example.test/record?a=1&b=2)'));
assert.equal(citationRich.url, 'https://example.test/record?a=1&b=2');
assert.equal(richNotes.records.notes.length, 2);
assert.ok(!richNotes.records.notes.some(note => note.body.includes('Evidence')));
assert.ok(!richNotes.warnings.some(warning => ['text-format','text-unsafe'].includes(warning.kind)));

// MyHeritage evidence can contain HTML delimiters escaped twice. Reconstruct
// continuations before unwrapping and preserve literal unknown placeholders.
const escapedEvidence = map(file([
    '1 SOUR MYHERITAGE', '0 @I1@ INDI', '1 NOTE Literal &amp;lt;br&amp;gt; example',
    '1 SOUR @S1@', '2 DATA', '3 TEXT Example person&amp;lt;br&amp;',
    '4 CONC gt;Пол: мужчина&amp;lt;br&amp;gt;Рождение: 1900',
    '4 CONC &amp;lt;br /&amp;gt;Page: 139&amp;lt;br&amp;gt;&amp;lt;private&amp;gt;',
    '4 CONC &amp;lt;br&amp;gt;&amp;lt;a id=\'household\'&amp;gt;Household&amp;lt;/a&amp;gt;',
    '4 CONC &amp;lt;br&amp;gt;&amp;lt;a href=&amp;quot;https://example.test/record?a=1&amp;amp;b=2&amp;quot;&amp;gt;Record&amp;lt;/a&amp;gt;',
    '4 CONC &amp;lt;br&amp;gt;A&amp;nbsp;B',
    '0 @S1@ SOUR', '1 TITL Register', '1 TEXT First&lt;br&gt;Second'
]));
assert.deepEqual(Array.from(escapedEvidence.errors), []);
assert.equal(escapedEvidence.records.people[0].profile.biography.body, 'Literal &amp;lt;br&amp;gt; example');
const escapedSource = escapedEvidence.records.sources[0];
assert.equal(escapedSource.notes, 'First\nSecond\n\nExample person\nПол: мужчина\nРождение: 1900\nPage: 139\n<private>\nHousehold\nRecord (https://example.test/record?a=1&b=2)\nA B');
assert.equal(escapedSource.url, 'https://example.test/record?a=1&b=2');
const unsafeEscapedEvidence = map(file([
    '0 @I1@ INDI', '1 SOUR @S1@', '2 TEXT First&amp;lt;br&amp;gt;',
    '3 CONC &amp;lt;script&amp;gt;bad()&amp;lt;/script&amp;gt;',
    '3 CONC &amp;lt;a href=&amp;quot;javascript:bad()&amp;quot;&amp;gt;Safe label&amp;lt;/a&amp;gt;',
    '0 @S1@ SOUR', '1 TITL Register'
]));
assert.deepEqual(Array.from(unsafeEscapedEvidence.errors), []);
assert.equal(unsafeEscapedEvidence.records.sources[0].notes, 'First\nSafe label');
assert.equal(unsafeEscapedEvidence.records.sources[0].url, '');
assert.ok(unsafeEscapedEvidence.warnings.some(warning => warning.kind === 'text-unsafe'));
const literalEvidence = map(file([
    '0 @I1@ INDI', '1 SOUR @S1@', '2 TEXT A &amp; B &amp;lt;private&amp;gt; and 2 &lt; 3',
    '0 @S1@ SOUR', '1 TITL Register'
]));
assert.equal(literalEvidence.records.sources[0].notes, 'A &amp; B &amp;lt;private&amp;gt; and 2 &lt; 3');


const normalizedPlaces = map(file([
    '0 @I1@ INDI', '1 BIRT', '2 PLAC Exampletown, County, Polska',
    '3 NOTE Place evidence', '1 DEAT', '2 PLAC Exampletown, County, Poland',
    '0 @I2@ INDI', '1 BIRT', '2 PLAC Exampletown, Other County, Poland',
    '1 DEAT', '2 PLAC Exampletown, 50.0, 22.0',
    '0 @I3@ INDI', '1 BIRT', '2 PLAC Exampletown, 50.1, 22.1',
    '1 DEAT', '2 PLAC Exampletown, 95.0, 22.0',
    '0 @I4@ INDI', '1 BIRT', '2 PLAC Exampletown, 50.0, 22.0',
    '3 MAP', '4 LATI N50.2', '4 LONG E22.2'
]));
assert.deepEqual(Array.from(normalizedPlaces.errors), []);
assert.equal(normalizedPlaces.records.places.length, 5);
const normalizedPlace = normalizedPlaces.records.places[0];
assert.equal(normalizedPlace.name, 'Exampletown, County, Polska');
assert.deepEqual(Array.from(normalizedPlace.alternativeNames), ['Exampletown, County, Poland']);
assert.equal(normalizedPlaces.records.people[0].birth.placeId, normalizedPlaces.records.people[0].death.placeId);
assert.equal(normalizedPlaces.records.notes[0].linkedPlaceIds[0], normalizedPlace.id);
assert.equal(normalizedPlace.createdAt, project.createdAt);
assert.equal(normalizedPlaces.records.places.find(place => place.name === 'Exampletown, 50.0, 22.0').coordinates, null);
assert.equal(normalizedPlaces.records.places.find(place => place.name === 'Exampletown, 50.1, 22.1').coordinates.lat, 50.1);
assert.ok(normalizedPlaces.warnings.some(warning => warning.kind === 'place-coordinates-conflict'));
assert.ok(normalizedPlaces.warnings.some(warning => warning.kind === 'place-coordinates-invalid'));
assert.equal(context.placeCountryId({name:'Kraków, Polska'}), 'PL');
assert.equal(context.placeCountryId({name:'Warsaw, Poland'}), 'PL');
assert.equal(context.placeCountryId({name:'Место, Украина'}), 'UA');
assert.equal(context.placeCountryId({name:'Место, Харьковская обл.'}), 'unknown');
assert.equal(context.placeCountryId({name:'Москва, СССР'}), 'history:ussr');
assert.equal(context.placeCountryId({name:'Место, Россия (Region, Russia)'}), 'RU');
assert.equal(context.placeCountryId({name:'Место, Россия (Ukraine)'}), 'unknown');
assert.equal(context.placeContext({name:'Poland'}).countryOnly, true);
assert.equal(context.placeContext({name:'Polska (Poland)'}).countryOnly, true);
assert.equal(context.placeContext({name:'Example cemetery, Poland'}).nonSettlement, true);
assert.equal(context.placeContext({name:'с. Пример, Польша'}).settlementHint, true);
assert.equal(context.placeCountryFilterId('Польша'), 'PL');
assert.equal(context.placeCountryLabel('PL', 'ru'), 'Польша');
assert.equal(normalizedPlaces.placeCoordinateReviewIds.length, 2);
assert.equal(context.placeContext({name:'Харьковская обл.'}).administrative, true);
assert.deepEqual(Array.from(context.placeNameParts({name:'Village (old, new), County, Poland'})), ['Village (old, new)', 'County', 'Poland']);


const classifiedFormatting = map(file([
    '0 @I1@ INDI', '1 NOTE <p class="MsoNormal" style="font-family:Calibri;color:red;text-align:left"><b>Routine</b></p>',
    '1 NOTE <table><tr><td>Address</td></tr></table>',
    '1 NOTE <p><a id="anchor">Missing destination</a></p>',
    '1 NOTE <p onclick="run()">Safe text<img src="https://example.test/photo.jpg"></p>',
    '1 SOUR @S1@', '2 TEXT <b>Evidence</b> <a href="https://example.test/record">Record</a>',
    '0 @S1@ SOUR', '1 TITL Register'
]));
assert.deepEqual(Array.from(classifiedFormatting.errors), []);
assert.equal(classifiedFormatting.warnings.find(w => w.kind === 'text-format').count, 2);
assert.equal(classifiedFormatting.warnings.find(w => w.kind === 'text-unsafe').count, 1);
assert.ok(!classifiedFormatting.warnings.some(w => w.tag === 'TEXT' && w.kind.startsWith('text-')));
assert.ok(classifiedFormatting.records.notes.some(note => note.body === 'Address'));
assert.ok(classifiedFormatting.records.notes.some(note => note.body === 'Safe text'));
assert.equal(classifiedFormatting.records.sources[0].notes, 'Evidence Record (https://example.test/record)');
const classifiedReport = context.gedcomImportReport(classifiedFormatting);
// Photo availability belongs with the action, not the technical warning list.
{
    const note = {}, label = {};
    const dialog = {
        root: { querySelector: () => note }, download: { querySelector: () => label },
        onlineReferences: new Map([['a', {}], ['b', {}]]), onlineRow: { dataset: {} }
    };
    context.syncGedcomDownloadButton(dialog);
    assert.equal(note.hidden, false);
    assert.ok(note.textContent.includes('2 online photographs'));
    assert.equal(label.textContent, 'Download linked photos');
    dialog.committed = true;
    dialog.onlineMatches = new Map([['a', { status: 'readyToImport' }]]);
    context.syncGedcomDownloadButton(dialog);
    assert.ok(note.textContent.includes('1 online photograph skipped'));
    dialog.downloading = true;
    context.syncGedcomDownloadButton(dialog);
    assert.equal(note.hidden, true);
    assert.equal(context.gedcomImportWarnings({ onlinePhotoCount: 2 }, { phase: 'preview' }), '');
}
const classifiedHtml = context.gedcomImportWarnings(classifiedReport);
assert.ok(classifiedHtml.includes('Text formatting simplified'));
assert.ok(classifiedHtml.includes('class="gedcom-count">2</span>'));
assert.ok(classifiedHtml.includes('role="tooltip"'));
assert.ok(classifiedHtml.includes(vm.runInContext('icon.info', context)));
assert.ok(classifiedHtml.includes('Unsafe content removed'));
assert.ok(!classifiedHtml.includes('Imported text formatting simplified or unsafe content omitted'));
const attachmentReview = {attachments:[
    { name:'original.jpg', found:true, status:'imported' },
    { name:'crop.jpg', found:false, status:'consolidatedPortrait' },
    { name:'fallback.jpg', found:true, status:'fallbackPortrait' },
    { name:'missing.jpg', found:false, status:'notFound' }
], attachmentCount:2, distinctFilesFound:2};
const attachmentHtml = context.gedcomAttachmentSummary(attachmentReview, true)
    + context.gedcomImportWarnings(attachmentReview);
assert.ok(attachmentHtml.includes('3 of 4 file references matched'));
assert.ok(attachmentHtml.includes('Attachments that need attention (1)'));
assert.ok(attachmentHtml.includes('missing.jpg'));
assert.ok(!attachmentHtml.includes('Portrait crops consolidated'));
assert.ok(!attachmentHtml.includes('Fallback portraits retained'));
assert.ok(!attachmentHtml.includes('fallback.jpg'));
const attachmentAttentionOnly = context.gedcomAttachmentSummary(attachmentReview, false, { hideSummaryLine: true });
assert.ok(!attachmentAttentionOnly.includes('3 of 4 file references matched'));
assert.equal(attachmentAttentionOnly, '');
const resultSource = context.showGedcomImportResult.toString();
assert.ok(!resultSource.includes('gedcomPlaceMatchingSummary'));
assert.ok(resultSource.includes('attributionHtml'));
assert.ok(resultSource.includes('renderGedcomMatchingStatus'));
assert.ok(!context.gedcomImportWarnings({...classifiedReport,placeMatching:{assigned:23,uncertain:33,ineligible:93}}).includes('Place coordinate lookup'));
assert.ok(context.gedcomImportWarnings({...classifiedReport,placeMatching:{quota:5,unavailable:2}}).includes('Place coordinate lookup interrupted by provider quota (5)'));

const dated = map(file(['0 @I1@ INDI', '1 NAME Jane /Smith/', '1 BIRT', '2 DATE Spring 1892',
    '0 @I2@ INDI', '1 NAME Alex /Jones/', '1 BIRT', '2 DATE Winter 1900',
    '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', '2 DATE Summer 1920']));
for (const phase of ['preview', 'final'])
{
    const html = context.gedcomImportWarnings(context.gedcomImportReport(dated), { phase });
    assert.equal(html.split('class="gedcom-warning-group"').length, 2);
    assert.ok(html.includes('Import warnings') && html.includes('gedcom-help'));
    const lines = html.split('<li>').slice(1).map(row => row.split('</li>')[0]);
    assert.ok(lines.some(row => row.includes('Jane Smith') && row.includes('Spring 1892') && row.includes('GEDCOM line')));
    assert.ok(lines.some(row => row.includes('Alex Jones') && row.includes('Winter 1900')));
    assert.ok(lines.some(row => row.includes('Summer 1920') && !row.includes('Jones') && !row.includes('Smith')));
}

const literalNotes = map(file(['0 @I1@ INDI', '1 NOTE 2 < 3; <placeholder>; A & B &amp; C']));
assert.equal(literalNotes.records.notes[0].body, '2 < 3; <placeholder>; A & B &amp; C');
assert.equal(literalNotes.records.notes[0].bodyDelta, null);
const unsafeNotes = map(file(['0 @I1@ INDI',
    '1 NOTE <p onclick="bad()">Safe <script>bad()</script><img src="https://example.test/x" onerror="bad()">',
    '2 CONC <a href="jav&#x61;script:bad()">click</a> <b>bold</p>',
    '1 NOTE <style>hidden</style><iframe src="https://example.test/y">hidden</iframe>'
]));
assert.deepEqual(Array.from(unsafeNotes.errors), []);
assert.equal(unsafeNotes.records.notes.length, 1);
assert.equal(unsafeNotes.records.notes[0].body, 'Safe click bold');
assert.ok(!unsafeNotes.records.notes[0].bodyDelta.ops.some(op => op.attributes?.link));
assert.ok(unsafeNotes.warnings.some(warning => warning.kind === 'text-unsafe'));
const familyRich = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
    '1 MARB', '2 DATE 1890', '2 NOTE <p><b>First</b></p>', '2 NOTE @N1@',
    '0 @N1@ NOTE <ol><li>Second</li></ol>'
]));
assert.deepEqual(Array.from(familyRich.errors), []);
assert.equal(familyRich.records.notes[0].body, '1890\n\nFirst\n\nSecond');
assert.equal(familyRich.records.notes[0].bodyDelta.ops.map(op => op.insert).join(''), '1890\n\nFirst\n\nSecond\n');
assert.equal(familyRich.records.notes[0].bodyDelta.ops.at(-1).attributes.list, 'ordered');

const onlyReferencedFamily = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
    '1 MARB', '2 NOTE @N1@', '0 @N1@ NOTE <p><b>Referenced</b></p>'
]));
assert.deepEqual(Array.from(onlyReferencedFamily.errors), []);
assert.equal(onlyReferencedFamily.records.notes[0].body, 'Marriage banns\n\nReferenced');
assert.equal(onlyReferencedFamily.records.notes[0].bodyDelta.ops.map(op => op.insert).join(''), 'Marriage banns\n\nReferenced\n');

const familyEventNotes = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
    '1 MARR', '2 DATE 1890', '1 MARB', '2 DATE 1889', '2 PLAC Hall',
    '2 NOTE First', '3 CONC  detail', '2 RESN confidential'
]));
assert.deepEqual(Array.from(familyEventNotes.errors), []);
assert.equal(familyEventNotes.warnings.length, 0);
assert.equal(familyEventNotes.records.families[0].events.length, 1);
const marriageBannsNote = familyEventNotes.records.notes[0];
assert.equal(marriageBannsNote.title, 'Marriage banns');
assert.equal(marriageBannsNote.body, '1889\n\nHall\n\nFirst detail');
assert.equal(marriageBannsNote.linkedPersonIds.length, 2);
assert.equal(marriageBannsNote.linkedPlaceIds.length, 1);
assert.equal(marriageBannsNote.importedRestriction, 'confidential');

const splitConc = Buffer.concat([
    Buffer.from('1 NOTE A'), Buffer.from([0xd0]), Buffer.from('\r\n2 CONC '),
    Buffer.from([0xb5]), Buffer.from('B')
]);
assert.equal(context.decodeGedcomImport(splitConc), '1 NOTE Aе\r\n2 CONC B');
assert.throws(() => context.decodeGedcomImport(Buffer.concat([splitConc, Buffer.from([0xff])])), /encoding could not be identified/);
assert.throws(() => context.decodeGedcomImport(Buffer.from(splitConc.toString('latin1').replace('CONC', 'CONT'), 'latin1')), /encoding could not be identified/);
const wrappedNote = map(file(['0 @I1@ INDI', '1 NOTE First line', 'Unprefixed note text', '2 CONC Last part']));
assert.deepEqual(Array.from(wrappedNote.errors), []);
assert.equal(wrappedNote.records.notes[0].body, 'First line\nUnprefixed note textLast part');
assert.ok(!wrappedNote.warnings.some(item => ['NOTE', 'CONT', 'CONC'].includes(item.tag)));
const deathNote = map(file([
    '0 @S@ SUBM', '1 NAME Exporter',
    '0 @I1@ INDI', '1 NAME Ada /Example/', '1 _UID external-id',
    '1 DEAT', '2 CAUS Illness', '2 NOTE @N1@',
    '1 OBJE', '2 FILE missing.jpg', '3 FORM jpg',
    '0 @N1@ NOTE First', '1 CONC  part', '1 CONT Second line'
]));
assert.deepEqual(Array.from(deathNote.errors), []);
assert.equal(deathNote.records.people[0].death.cause, 'Illness');
assert.equal(deathNote.records.notes[0].body, 'First part\nSecond line');
assert.equal(deathNote.records.notes[0].linkedEventIds[0], deathNote.records.events.find(event => event.type === 'death').id);
assert.ok(!deathNote.warnings.some(item => ['SUBM', 'NAME', '_UID', 'FORM', 'CAUS', 'NOTE', 'CONC', 'CONT'].includes(item.tag)));
assert.throws(() => parse(file(['0 @I1@ INDI', '1 NOTE First line', '2 invalid tag'])), /Malformed/);
assert.throws(() => context.decodeGedcomImport(Uint8Array.of(0xff)), /encoding could not be identified/);
assert.throws(() => context.decodeGedcomImport(new Uint8Array(0)), /empty/);
assert.throws(() => parse(file(Array.from({ length: 34 }, (_, level) => level ? level + ' NOTE' : '0 @N1@ NOTE'))), /hierarchy/);
for (const [invalid, diagnostic] of [
    [source.replace('5.5.1', '7.0'), /version 7.0 is not supported/],
    [source.replace('1 NAME', '3 NAME'), /hierarchy/],
    [source.replace('0 @I3@ INDI', '0 @I1@ INDI'), /Duplicate/],
    [source.replace('0 @I3@ INDI', '0 INDI'), /missing its GEDCOM ID/],
    [source.replace('1 CHIL @I2@', '1 CHIL @missing@'), /missing or incompatible/]
])
    assert.throws(() => map(invalid), diagnostic);

// Encoding is identified from the content; the header only helps with short Windows-1251 files.
const singleByte = (text, encoding) =>
{
    const codes = new Map(Array.from({ length: 256 }, (_, byte) => [new TextDecoder(encoding).decode(Uint8Array.of(byte)), byte]));
    return Uint8Array.from(text, char => codes.get(char));
};
const russianFile = charset => [
    '0 HEAD', '1 SOUR ДРЕВО', '2 VERS 4.1', '1 GEDC', '2 VERS 5.5', '2 FORM LINEAGE-LINKED', ...charset ? ['1 CHAR ' + charset] : [],
    '0 @I1@ INDI', '1 NAME Фёдор Ильич /Щукин/', '1 SEX M', '1 BIRT', '2 DATE 4 янв 1890', '2 PLAC Нижний Новгород, Россия',
    '1 NOTE Родился в семье «мещан» — см. метрику № 12.', '0 @I2@ INDI', '1 NAME Юлія /Їжакевич/', '1 SEX F', '0 TRLR'
].join('\r\n');
for (const charset of ['WINDOWS-1251', 'CP1251', 'ANSI', 'ANSEL', 'UTF-8', ''])
{
    const decodedRussian = context.decodeGedcomImport(singleByte(russianFile(charset), 'windows-1251'));
    assert.equal(decodedRussian, russianFile(charset), `Windows-1251 declared as ${charset || 'nothing'}`);
    const mapped = map(decodedRussian);
    assert.deepEqual(Array.from(mapped.errors), []);
    assert.equal(mapped.records.people[0].names.last, 'Щукин');
    assert.ok(mapped.records.places.some(place => place.name.includes('Нижний Новгород')));
    assert.match(mapped.records.notes[0].body, /«мещан»/);
}
assert.equal(parse(russianFile('ANSEL')).version, '5.5', 'The file version is kept');
assert.equal(context.decodeGedcomImport(Buffer.from(russianFile('WINDOWS-1251'))), russianFile('WINDOWS-1251'), 'Valid UTF-8 wins over the header');
for (const encoding of ['koi8-r', 'ibm866', 'x-mac-cyrillic'])
    for (const charset of ['ANSI', 'WINDOWS-1251'])
        assert.throws(() => context.decodeGedcomImport(singleByte(russianFile(charset).replace(/[«»—№їЇі]/g, ''), encoding)),
            /encoding could not be identified/, `${encoding} declared as ${charset}`);
const westernFile = russianFile('WINDOWS-1251').replace(/[^\x00-\x7f]+/g, 'Müller-Élodie à Besançon');
assert.throws(() => context.decodeGedcomImport(singleByte(westernFile, 'windows-1252')), /encoding could not be identified/);
const quotedFile = russianFile('ANSI').replace(/[^\x00-\x7f]+/g, '“Smith” – 1890');
assert.equal(context.decodeGedcomImport(singleByte(quotedFile, 'windows-1252')), quotedFile, 'Shared punctuation is unambiguous');
const brokenUtf8 = Buffer.concat([Buffer.from(russianFile('UTF-8')), Uint8Array.of(0xff)]);
assert.throws(() => context.decodeGedcomImport(brokenUtf8), /encoding could not be identified/);

// The version is checked before encoding and record problems.
assert.throws(() => context.decodeGedcomImport(Buffer.concat([Buffer.from(source.replace('5.5.1', '7.0')), Uint8Array.of(0xff)])), error =>
    /7\.0/.test(error.message) && error.localizationOptions.version === '7.0');
assert.throws(() => context.decodeGedcomImport(Buffer.from(source.replace('2 VERS 5.5.1', '2 FORM LINEAGE-LINKED'))), /version could not be read/);

assert.ok(map(file([
    '0 @I1@ INDI', '0 @I2@ INDI',
    '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@',
    '0 @F2@ FAM', '1 HUSB @I2@', '1 CHIL @I1@'
])).errors.some(error => error.includes('parent cycle')));
const adoption = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '0 @I3@ INDI',
    '1 FAMC @F1@', '2 PEDI adopted', '1 ADOP', '2 FAMC @F1@', '3 ADOP WIFE',
    '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 CHIL @I3@'
]));
assert.deepEqual(Array.from(adoption.errors), []);
const adoptedFamily = adoption.records.families[0];
assert.deepEqual(Object.entries(adoptedFamily.parentChildTypes),
    [[adoptedFamily.partnerBId + '|' + adoptedFamily.childIds[0], 'Adoptive']]);

assert.throws(() => map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '1 FAMC @F1@', '2 STAT disproven',
    '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@'
])), /child claims disagree/);
const unsupportedPedigree = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '1 FAMC @F1@', '2 PEDI sealing',
    '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@'
]));
assert.deepEqual(Array.from(unsupportedPedigree.errors), []);
assert.deepEqual(Object.keys(unsupportedPedigree.records.families[0].parentChildTypes), []);
assert.ok(unsupportedPedigree.warnings.some(warning => warning.tag === 'PEDI'));

const localizedDate = context.parseGedcomDate('11 ноя 1894');
assert.equal(localizedDate.valid, true);
assert.equal(localizedDate.value.first.month, 11);
assert.equal(localizedDate.value.originalText, '11 ноя 1894');
for (const text of ['Приблизительно: 1940', 'Приблизительно в 1845', 'Примерно в 1712'])
{
    const date = context.parseGedcomDate(text);
    assert.equal(date.valid, true);
    assert.equal(date.value.dateType, 'About / Circa');
    assert.equal(date.value.originalText, text);
}
assert.equal(context.parseGedcomDate('16 фер 1832').valid, false);

const approximateRange = context.parseGedcomDate('BET ABT 1974 AND ABT 1980');
assert.equal(approximateRange.valid, true);
assert.equal(approximateRange.value.dateType, 'Between');
assert.equal(approximateRange.value.first.year, 1974);
assert.equal(approximateRange.value.second.year, 1980);
assert.equal(approximateRange.value.originalText, 'BET ABT 1974 AND ABT 1980');

const myHeritageRows = [
    '0 @I1@ INDI', '1 NAME Ada /Birth/', '2 SURN Birth', '2 _MARNM Married',
    '1 RESI', '2 EMAIL ada@example.test', '2 ADDR Private address', '3 CITY Private place',
    '1 _UPD timestamp', '1 RIN 1',
    '1 DEAT', '2 DATE 2010', '2 AGE 42',
    '1 EDUC University', '2 DATE 1990', '2 NOTE Education note',
    '1 EVEN', '2 TYPE Departure', '2 DATE 1991', '2 PLAC Departure place',
    '1 OBJE', '2 FILE https://example.test/image.jpg', '2 _FILESIZE 100',
    '1 SOUR @S1@', '2 EVEN DEAT', '3 ROLE Witness', '2 PAGE 7', '2 QUAY 2',
    '2 DATA', '3 DATE 2020', '3 TEXT First', '4 CONC  excerpt',
    '1 SOUR @S1@', '2 PAGE 9', '2 DATA', '3 TEXT Second excerpt',
    '0 @I2@ INDI', '1 NAME Eve /Original/', '2 SURN Original', '2 _MARNM Original',
    '1 OBJE', '2 FILE https://example.test/image.jpg',
    '0 @I3@ INDI', '1 NAME Beatrice /Keep/', '2 SURN Keep',
    '0 @S1@ SOUR', '1 TITL Source title', '1 AUTH Author', '1 PUBL Published',
    '1 TEXT Source', '2 CONT Second line', '1 _TYPE Collection', '1 _MEDI 123',
    '0 @F1@ FAM'
];
const heritage = map(file(['1 SOUR MYHERITAGE', ...myHeritageRows]));
assert.deepEqual(Array.from(heritage.errors), []);
assert.equal(heritage.records.people[0].names.last, 'Married');
assert.equal(heritage.records.people[0].names.maiden, 'Birth');
assert.equal(heritage.records.people[1].names.maiden, undefined);
assert.equal(heritage.records.people[2].names.last, 'Keep');
assert.equal(heritage.onlinePhotoCount, 1);
assert.equal(heritage.records.places.length, 1);
assert.equal(heritage.records.sources[0].title, 'Source title');
assert.equal(heritage.records.sources[0].category, 'online');
assert.match(heritage.records.sources[0].notes, /Source\nSecond line/);
assert.equal(heritage.records.sources.length, 2);
const firstCitation = heritage.records.sources.find(source => source.notes.includes('First excerpt'));
const secondCitation = heritage.records.sources.find(source => source.notes.includes('Second excerpt'));
assert.match(firstCitation.notes, /Page or reference: 7/);
assert.match(firstCitation.notes, /Citation quality \(GEDCOM\): 2/);
assert.match(secondCitation.notes, /Page or reference: 9/);
assert.equal(heritage.records.sourceLinks.find(link => link.sourceId === firstCitation.id && link.targetType === 'event').targetId,
    heritage.records.events.find(event => event.type === 'death').id);
assert.ok(!heritage.records.sourceLinks.some(link => link.sourceId === secondCitation.id && link.targetType === 'event'));
assert.equal(heritage.records.sourceLinks.filter(link => link.targetType === 'person').length, 2);
assert.equal(heritage.records.sourceLinks.filter(link => link.targetType === 'note').length, 0);
assert.equal(heritage.records.notes.length, 0);
assert.ok(heritage.records.events.some(event => event.title === 'Departure' && event.placeText === 'Departure place'));
assert.equal(heritage.records.events.find(event => event.type === 'education').notes, 'Education note');
assert.equal(heritage.warnings.length, 0);

for (const exporter of ['FAMILIO', 'OTHER'])
{
    const mapped = map(file([
        '1 SOUR ' + exporter, '0 @I1@ INDI', '1 NAME Test /Person/', '1 NOTE Independent note',
        '1 EDUC College', '2 DATE 1980', '2 PLAC Example town', '2 NOTE Mechanical engineering',
        '3 CONT Evening course', '2 NOTE @N1@',
        '1 OCCU Mechanic', '2 NOTE Workshop duties',
        '1 EVEN', '2 TYPE Award', '2 NOTE Award description',
        '0 @N1@ NOTE Shared research', '0 @I2@ INDI', '1 NOTE @N1@'
    ]));
    assert.deepEqual(Array.from(mapped.errors), []);
    const education = mapped.records.events.find(event => event.type === 'education');
    assert.equal(education.notes, 'Mechanical engineering\nEvening course');
    assert.equal(education.placeText, 'Example town');
    assert.ok(education.fromDate);
    assert.equal(mapped.records.events.find(event => event.type === 'occupation').notes, 'Workshop duties');
    assert.equal(mapped.records.events.find(event => event.title === 'Award').notes, 'Award description');
    assert.equal(mapped.records.notes.length, 2);
    const shared = mapped.records.notes.find(note => note.body === 'Shared research');
    assert.equal(shared.linkedPersonIds.length, 2);
    assert.ok(shared.linkedEventIds.includes(education.id));
}

const citationRows = [
    '1 SOUR MYHERITAGE',
    '0 @I1@ INDI', '1 NOTE @N1@', '1 SOUR @S1@',
    '1 BIRT', '2 DATE 1900', '2 SOUR @S1@', '3 PAGE https://example.test/match/1', '3 DATA',
    '4 TEXT <b>Match</b> evidence', '3 QUAY 2',
    '1 DEAT', '2 DATE 1970', '2 SOUR @S1@', '3 PAGE https://example.test/match/1', '3 DATA',
    '4 TEXT <b>Match</b> evidence', '3 QUAY 2',
    '1 SOUR @S1@', '2 PAGE https://example.test/match/1', '2 DATA', '3 TEXT Different excerpt', '2 QUAY 2',
    '1 SOUR @S1@', '2 PAGE https://example.test/match/1', '2 DATA', '3 TEXT <b>Match</b> evidence', '2 QUAY 1',
    '0 @I2@ INDI', '1 SOUR @S1@',
    '1 SOUR @S1@', '2 PAGE https://example.test/match/1', '2 DATA', '3 TEXT <b>Match</b>',
    '4 CONC  evidence', '2 QUAY 2',
    '1 SOUR @S1@', '2 PAGE https://example.test/match/2', '2 DATA', '3 TEXT Separate record',
    '1 SOUR @S2@', '2 PAGE https://example.test/match/1', '2 DATA', '3 TEXT <b>Match</b> evidence', '2 QUAY 2',
    '1 SOUR @S2@', '2 PAGE https://example.test/a', '2 TEXT https://example.test/b',
    '1 SOUR @S2@', '2 PAGE javascript:alert(1)', '2 TEXT <a href="https://user:secret@example.test">Unsafe</a>',
    '1 SOUR @S2@', '2 PAGE <a href="https://example.test/locator">Record locator</a>',
    '1 SOUR @S2@', '2 PAGE Book 3', '2 NOTE @N1@',
    '0 @N1@ NOTE <b>Genuine research note</b>',
    '0 @S1@ SOUR', '1 TITL Family website', '1 AUTH Provider', '1 _TYPE Smart Matching',
    '1 PUBL Original reference', '1 TEXT General provenance',
    '0 @S2@ SOUR', '1 TITL Family website', '1 _TYPE Discovery',
    '0 @S3@ SOUR', '1 TITL Standalone source'
];
const citationMapped = map(file(citationRows));
assert.deepEqual(Array.from(citationMapped.errors), []);
assert.equal(citationMapped.records.sources.length, 11);
assert.equal(citationMapped.records.notes.length, 1);
assert.equal(citationMapped.records.notes[0].body, 'Genuine research note');
assert.equal(citationMapped.records.notes[0].bodyFormat, 'quill-delta-v1');
assert.equal(citationMapped.records.notes[0].linkedPersonIds.length, 2);
const citationSources = citationMapped.records.sources;
const citationLinks = citationMapped.records.sourceLinks;
const citationPeople = citationMapped.records.people;
const shared = citationSources.find(source => source.notes === 'General provenance\n\nSource classification: Smart Matching');
assert.equal(citationLinks.filter(link => link.sourceId === shared.id && link.targetType === 'person').length, 2);
const matched = citationSources.find(source => source.notes.includes('Smart Matching') && source.notes.includes('Match evidence')
    && source.notes.includes('Citation quality (GEDCOM): 2'));
assert.equal(matched.url, 'https://example.test/match/1');
assert.equal(matched.providedBy, 'Provider');
assert.equal(matched.reference, 'Original reference');
assert.equal(matched.category, 'online');
assert.equal(citationLinks.filter(link => link.sourceId === matched.id && link.targetType === 'person').length, 2);
assert.equal(citationLinks.filter(link => link.sourceId === matched.id && link.targetType === 'event').length, 2);
const separate = citationSources.find(source => source.notes.includes('Separate record'));
assert.equal(separate.url, 'https://example.test/match/2');
assert.deepEqual(Array.from(citationLinks.filter(link => link.sourceId === separate.id).map(link => link.targetId)), [citationPeople[1].id]);
assert.ok(citationSources.some(source => source.notes.includes('Different excerpt')));
assert.ok(citationSources.some(source => source.notes.includes('Citation quality (GEDCOM): 1')));
assert.ok(citationSources.some(source => source.notes.includes('Discovery') && source.notes.includes('Match evidence')));
const ambiguousUrl = citationSources.find(source => source.notes.includes('https://example.test/a'));
assert.equal(ambiguousUrl.url, '');
assert.ok(ambiguousUrl.notes.includes('https://example.test/b'));
const unsafeUrl = citationSources.find(source => source.notes.includes('javascript:alert(1)'));
assert.equal(unsafeUrl.url, '');
assert.ok(unsafeUrl.notes.includes('Unsafe'));
assert.equal(context.gedcomCitationUrl([{ body: 'javascript:https://example.test/embedded', ops: null }]), '');
assert.equal(context.gedcomCitationUrl([{ body: 'See (https://example.test/record)', ops: null }]), 'https://example.test/record');
assert.equal(context.gedcomCitationUrl([{ body: 'https://example.test/a https://example.test/b', ops: null }]), '');
const anchorUrl = citationSources.find(source => source.notes.includes('Record locator'));
assert.equal(anchorUrl.url, 'https://example.test/locator');
assert.ok(anchorUrl.notes.includes('Record locator (https://example.test/locator)'));
assert.ok(citationSources.some(source => source.title === 'Standalone source'));
assert.ok(!citationSources.some(source => source.notes === 'Source classification: Discovery'));
const explicitNoteSource = citationSources.find(source => source.notes.includes('Book 3'));
assert.ok(citationLinks.some(link => link.sourceId === explicitNoteSource.id
    && link.targetType === 'note' && link.targetId === citationMapped.records.notes[0].id));
assert.equal(JSON.stringify(map(file(citationRows)).records), JSON.stringify(citationMapped.records));
const citationFamily = map(file([
    '0 @I1@ INDI', '0 @I2@ INDI', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
    '1 MARR', '2 DATE 1900', '1 SOUR @S1@', '2 EVEN MARR', '2 PAGE Marriage record',
    '1 SOUR @S1@', '2 PAGE Family record', '0 @S1@ SOUR', '1 TITL Register'
]));
assert.deepEqual(Array.from(citationFamily.errors), []);
assert.equal(citationFamily.records.sources.length, 2);
assert.equal(citationFamily.records.notes.length, 0);
assert.equal(citationFamily.records.sourceLinks.length, 1);
assert.equal(citationFamily.records.sourceLinks[0].targetType, 'event');
assert.equal(citationFamily.records.sourceLinks[0].targetId, citationFamily.records.events.find(event => event.type === 'marriage').id);
assert.ok(citationFamily.warnings.some(warning => warning.kind === 'citation-target'));

const agelongTree = map(file(['1 SOUR AgelongTree', '0 @I1@ INDI',
    '1 NAME Ada /Birth/', '2 SURN Birth', '2 _MARNM Married']));
assert.equal(agelongTree.records.people[0].names.last, 'Married');
assert.equal(agelongTree.records.people[0].names.maiden, 'Birth');
assert.equal(agelongTree.warnings.length, 0);

for (const exporterLines of [
    ['1 SOUR MYHERITAGE'],
    ['1 SOUR FAMILIO'],
    ['1 SOUR AgelongTree'],
    ['1 SOUR OTHER_EXPORTER'],
    []
])
{
    const marnmResult = map(file([
        ...exporterLines,
        '0 @I1@ INDI', '1 NAME Ada /Birth/', '2 SURN Birth', '2 _MARNM Married-Hyphen',
        '0 @I2@ INDI', '1 NAME Eve /Original/', '2 _MARNM original',
        '0 @I3@ INDI', '1 NAME Zoe /Re\u0301ne/', '2 _MARNM R\u00e9ne',
        '0 @I4@ INDI', '1 NAME Nina /Blank/', '2 _MARNM   ',
        '0 @I5@ INDI', '1 NAME Mia', '2 _MARNM OnlyMarried',
        '0 @I6@ INDI', '1 NAME Clara /Standard/',
        '0 @I7@ INDI', '1 NAME Olga /KeepBirth/', '2 _MARNM NewMarried', '1 NAME Olga /KeepBirth/', '2 TYPE maiden',
        '0 @I8@ INDI', '1 NAME Vera /Middle/', '2 _MARNM Final Two', '2 NICK Vee', '1 NAME Vera /Early/', '2 TYPE maiden',
        '0 @I9@ INDI', '1 NAME Rosa /DupSame/', '2 _MARNM Married', '2 _MARNM married',
        '0 @I10@ INDI', '1 NAME Anna /Original/', '2 _MARNM MarriedA', '2 _MARNM MarriedB',
        '0 @I11@ INDI', '1 NAME Bad /Placement/', '1 _MARNM OutsideName',
        '0 @I12@ INDI', '1 NAME Ada /Van Dyke/', '2 _MARNM New', '2 NICK Ada Van Dyke',
        '1 NAME Ada /Old/', '2 TYPE maiden',
        '0 @I13@ INDI', '1 NAME Ruth /Current/', '2 _MARNM Birth', '1 NAME Ruth /Birth/', '2 TYPE maiden',
        '0 @I14@ INDI', '1 NAME /Former/', '2 _MARNM Married', '1 NAME /Maiden/', '2 TYPE maiden',
        '0 @F1@ FAM', '1 HUSB @I11@', '1 _MARNM FamilyContext'
    ]));
    assert.deepEqual(Array.from(marnmResult.errors), []);
    assert.equal(marnmResult.records.families.length, 1);
    assert.equal(marnmResult.records.events.filter(event => event.type === 'marriage').length, 0);

    const byFirst = first => marnmResult.records.people.find(person => person.names.first === first);
    assert.equal(byFirst('Ada').names.last, 'Married-Hyphen');
    assert.equal(byFirst('Ada').names.maiden, 'Birth');
    assert.equal(byFirst('Eve').names.last, 'Original');
    assert.equal(byFirst('Eve').names.maiden, undefined);
    assert.equal(byFirst('Zoe').names.maiden, undefined);
    assert.equal(byFirst('Nina').names.last, 'Blank');
    assert.equal(byFirst('Nina').names.maiden, undefined);
    assert.equal(byFirst('Mia').names.last, 'OnlyMarried');
    assert.equal(byFirst('Mia').names.maiden, undefined);
    assert.equal(byFirst('Clara').names.last, 'Standard');
    assert.equal(byFirst('Clara').names.maiden, undefined);
    assert.equal(byFirst('Olga').names.last, 'NewMarried');
    assert.equal(byFirst('Olga').names.maiden, 'KeepBirth');
    assert.equal(byFirst('Vera').names.last, 'Final Two');
    assert.equal(byFirst('Vera').names.maiden, 'Early');
    assert.equal(byFirst('Vera').profile.alternativeNames, 'Vee; Vera Middle');
    assert.equal(context.personSearchMatches(context.personSearchTokens('Vera Middle'),
        context.personSearchHaystack(byFirst('Vera'))), true);
    assert.equal(byFirst('Olga').profile.alternativeNames, undefined);
    const compound = marnmResult.records.people.find(person => person.names.last === 'New');
    assert.equal(compound.names.maiden, 'Old');
    assert.equal(compound.profile.alternativeNames, 'Ada Van Dyke');
    assert.equal(byFirst('Ruth').names.last, 'Birth');
    assert.equal(byFirst('Ruth').names.maiden, 'Birth');
    assert.equal(byFirst('Ruth').profile.alternativeNames, 'Ruth Current');
    const surnameOnly = marnmResult.records.people.find(person => person.names.last === 'Married' && !person.names.first);
    assert.equal(surnameOnly.names.maiden, 'Maiden');
    assert.equal(surnameOnly.profile.alternativeNames, 'Former');
    assert.equal(byFirst('Rosa').names.last, 'Married');
    assert.equal(byFirst('Rosa').names.maiden, 'DupSame');
    assert.equal(byFirst('Anna').names.last, 'Original');
    assert.equal(byFirst('Anna').names.maiden, undefined);
    assert.equal(byFirst('Bad').names.last, 'Placement');
    assert.equal(byFirst('Bad').names.maiden, undefined);

    const conflictWarnings = marnmResult.warnings.filter(warning => warning.kind === 'name-conflict');
    const unsupportedMarnm = marnmResult.warnings.filter(warning => warning.tag === '_MARNM' && warning.kind !== 'name-conflict');
    assert.equal(conflictWarnings.reduce((sum, warning) => sum + warning.count, 0), 2); // Only Anna's ambiguous married values
    assert.deepEqual(Array.from(conflictWarnings[0].samples), ['MarriedA', 'MarriedB']);
    assert.equal(unsupportedMarnm.reduce((sum, warning) => sum + warning.count, 0), 2); // OutsideName + FamilyContext
    const outcomes = context.buildGedcomImportOutcomes(context.gedcomImportReport(marnmResult), { phase: 'final' });
    const conflictOutcome = outcomes.find(item => item.id === 'name-conflict');
    assert.ok(conflictOutcome);
    assert.match(conflictOutcome.title, /2 conflicting surnames skipped/);
}

const familio = map(file([
    '1 SOUR FAMILIO', '0 @I1@ INDI', '1 NAME Ada /Birth/', '2 _MARNM Married',
    '1 BIRT', '2 PLAC Village', '3 MAP', '4 LATI S12.5', '4 LONG W45.25',
    '3 NOTE https://familio.org/settlements/12345678-1234-1234-1234-123456789abc',
    '3 _FAMILIO_GUID 12345678-1234-1234-1234-123456789abc',
    '3 NOTE Research note', '1 DEAT', '2 PLAC Village', '3 MAP', '4 LATI S12.5', '4 LONG W45.25'
]));
assert.deepEqual(Array.from(familio.errors), []);
assert.equal(familio.records.people[0].names.last, 'Married');
assert.equal(familio.records.people[0].names.maiden, 'Birth');
assert.equal(familio.records.places.length, 1);
assert.equal(familio.records.places[0].coordinates.lat, -12.5);
assert.equal(familio.records.places[0].coordinates.lng, -45.25);
assert.equal(familio.records.notes.length, 1);
assert.equal(familio.records.notes[0].body, 'Research note');
assert.equal(familio.records.notes[0].linkedPlaceIds[0], familio.records.places[0].id);
assert.equal(familio.warnings.length, 0);
const coordinateWarnings = map(file([
    '0 @I1@ INDI', '1 BIRT', '2 PLAC Village', '3 MAP', '4 LATI N12', '4 LONG E30',
    '1 DEAT', '2 PLAC Village', '3 MAP', '4 LATI N15', '4 LONG E30',
    '0 @I2@ INDI', '1 BIRT', '2 PLAC Town', '3 MAP', '4 LATI N91', '4 LONG E30'
]));
assert.deepEqual(Array.from(coordinateWarnings.errors), []);
assert.ok(coordinateWarnings.records.places.every(place => place.coordinates === null));
assert.deepEqual(Array.from(coordinateWarnings.warnings, warning => warning.kind),
    ['place-coordinates-conflict', 'place-coordinates-invalid']);

const additionalTags = map(file([
    '1 SOUR MYHERITAGE',
    '0 @I1@ INDI', '1 NAME Ada /Example/', '2 NICK A', '2 _FORMERNAME Old name', '2 _AKA Alias',
    '1 DSCR Description', '2 CONC  continued', '1 DSCR', '1 NATI Origin', '2 NOTE Origin evidence',
    '1 TITL Title text',
    '0 @I2@ INDI', '1 NAME Robert /Example/',
    '0 @I3@ INDI', '1 NAME Child /Example/',
    '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 CHIL @I3@',
    '1 MARR', '2 DATE 1990', '1 ANUL', '1 NCHI 3', '1 NOTE Family', '2 CONC  history'
]));
assert.deepEqual(Array.from(additionalTags.errors), []);
assert.equal(additionalTags.warnings.length, 0);
const additional = additionalTags.records;
assert.equal(additional.people[0].profile.alternativeNames, 'A; Old name; Alias');
assert.equal(additional.notes.find(note => note.title === 'Physical description').body, 'Description continued');
assert.ok(additional.events.some(event => event.title === 'National origin' && event.description === 'Origin'));
assert.ok(additional.events.some(event => event.title === 'Title' && event.description === 'Title text'));
assert.ok(additional.notes.find(note => note.body === 'Origin evidence').linkedEventIds.length);
assert.equal(additional.notes.find(note => note.body === 'Family history').linkedPersonIds.length, 2);
assert.equal(additional.families[0].childIds.length, 1);
assert.equal(additional.families[0].relationshipType, 'Annulled');
assert.equal(additional.families[0].relationshipStatus, 'annulled');
assert.ok(additional.events.some(event => event.title === 'Recorded child count' && event.description === '3'));
assert.ok(additional.events.some(event => event.title === 'Annulment'));
assert.ok(additional.events.some(event => event.title === 'Marriage'));

// MyHeritage structured descriptions become labelled lines; empty placeholders add no note.
const myHeritageDescriptions = map(file([
    '1 SOUR MYHERITAGE',
    '0 @I1@ INDI', '1 DSCR <DSCR><HAIR>темные</HAIR><EYES>Gray</EYES><WEIGHT>всегда</WEIGHT>',
    '2 CONC  <DESCRIPTION>флегматик &amp; тихий</DESCRIPTION></DSCR>',
    '0 @I2@ INDI', '1 DSCR <DSCR><DESCRIPTION>&lt;DESC&gt;&lt;/DESC&gt;</DESCRIPTION></DSCR>',
    '0 @I3@ INDI', '1 DSCR <DSCR><DESCRIPTION>&lt;DESC&gt;Высокий&lt;/DESC&gt;</DESCRIPTION><SKIN_TONE>светлая</SKIN_TONE></DSCR>'
]));
assert.deepEqual(Array.from(myHeritageDescriptions.errors), []);
assert.equal(myHeritageDescriptions.warnings.length, 0);
assert.deepEqual(Array.from(myHeritageDescriptions.records.notes, note => [note.title, note.body, note.bodyDelta]), [
    ['Physical description', 'Hair: темные\nEyes: Gray\nWeight: всегда\nDescription: флегматик & тихий', null],
    ['Physical description', 'Description: Высокий\nSkin tone: светлая', null]
]);

const restricted = map(file([
    '0 @I1@ INDI', '1 RESN privacy', '1 BIRT', '2 DATE 1990', '2 RESN confidential',
    '1 CHR', '2 DATE 1991', '2 PLAC Chapel', '2 RESN locked',
    '1 BAPM', '2 DATE 1992', '2 RESN privacy',
    '0 @I2@ INDI',
    '0 @F1@ FAM', '1 RESN confidential', '1 HUSB @I1@', '1 WIFE @I2@',
    '1 MARR', '2 DATE 2010', '2 RESN locked'
]));
assert.deepEqual(Array.from(restricted.errors), []);
assert.equal(restricted.warnings.length, 0);
assert.equal(restricted.records.people[0].importedRestriction, 'privacy');
assert.equal(restricted.records.people[0].birth.importedRestriction, 'confidential');
assert.equal(restricted.records.people[0].attributes[0].importedRestriction, 'locked');
assert.equal(restricted.records.people[0].events[0].importedRestriction, 'privacy');
assert.equal(restricted.records.families[0].importedRestriction, 'confidential');
assert.equal(restricted.records.families[0].events[0].importedRestriction, 'locked');
assert.ok(restricted.records.events.some(event => event.type === 'customFact'
    && event.title === 'Christening' && event.first.year === 1991 && event.placeText === 'Chapel'));
assert.ok(restricted.records.events.some(event => event.type === 'baptism' && event.first.year === 1992));

const periods = map(file([
    '0 @I1@ INDI', '1 EDUC School', '2 DATE FROM 1 SEP 2020 TO 22 JUN 2023',
    '1 OCCU Job', '2 DATE FROM 6 NOV 2022', '1 OCCU Earlier job', '2 DATE TO 2019',
    '1 EVEN', '2 TYPE Other', '2 DATE FROM 2020 TO 2023'
]));
assert.deepEqual(Array.from(periods.errors), []);
const [educationPeriod, occupationStart, occupationEnd, customPeriod] = periods.records.people[0].attributes;
assert.equal(educationPeriod.fromDate.first.year, 2020);
assert.equal(educationPeriod.toDate.first.day, 22);
assert.equal(occupationStart.fromDate.first.month, 11);
assert.equal(occupationStart.toDate, null);
assert.equal(occupationEnd.fromDate, null);
assert.equal(occupationEnd.toDate.first.year, 2019);
assert.equal(customPeriod.date.state, 'unparsed');
assert.equal(periods.warnings.find(warning => warning.kind === 'date-text').count, 1);


// MyHeritage photo identity and face positions belong to the direct person
// OBJE, not filenames. Deliberately place cutouts before their original.
const mhOriginal = 'family.jpg';
const mhCutoutA = 'face-a.jpg';
const mhCutoutB = 'face-b.jpg';
const mhPhotoRows = (original, cropA, cropB, positionA = '100 20 300 220', positionB = '500 100 700 300') => [
    '1 SOUR MYHERITAGE',
    '0 @I1@ INDI', '1 OBJE', '2 FILE ' + cropA, '2 _PHOTO_RIN C1', '2 _CUTOUT Y',
    '2 _PARENTRIN P1', '2 _PRIM Y', '2 _PERSONALPHOTO Y',
    '1 OBJE', '2 FILE ' + original, '2 _PHOTO_RIN P1', '2 _PARENTPHOTO Y',
    '2 TITL Family photo', '2 _POSITION ' + positionA, '2 _PRIM_CUTOUT Y',
    '0 @I2@ INDI', '1 OBJE', '2 FILE ' + cropB, '2 _PHOTO_RIN C2', '2 _CUTOUT Y',
    '2 _PARENTRIN P1', '2 _PRIM Y',
    '1 OBJE', '2 FILE ' + original, '2 _PHOTO_RIN P1', '2 _PARENTPHOTO Y',
    '2 _POSITION ' + positionB, '2 _PRIM_CUTOUT Y'
];
function mhPhotoDraft(input, missing = [])
{
    const refs = context.gedcomAttachmentReferences(input);
    const matches = new Map([...refs].filter(([key]) => !missing.includes(key)).map(([key, ref]) =>
    {
        const file = { name: key, size: 1, type: 'image/jpeg' };
        return [key, { ...ref, file, found: true, status: 'readyToImport',
            photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                width: key === mhOriginal ? 1000 : 200, height: key === mhOriginal ? 400 : 200, sizeBytes: 1 } }];
    }));
    return context.mapGedcomImport(input, project, matches, refs);
}
const mhPhotoInput = parse(file(mhPhotoRows(mhOriginal, mhCutoutA, mhCutoutB)));
const mhPhotoMapped = mhPhotoDraft(mhPhotoInput);
assert.deepEqual(Array.from(mhPhotoMapped.errors), []);
assert.equal(mhPhotoMapped.records.media.length, 1);
const mhPhoto = mhPhotoMapped.records.media[0];
const [mhPersonA, mhPersonB] = mhPhotoMapped.records.people;
assert.equal(mhPhoto.title, 'Family photo');
assert.deepEqual(Array.from(mhPhoto.personIds), [mhPersonA.id, mhPersonB.id]);
assert.deepEqual(JSON.parse(JSON.stringify(mhPhoto.personRegions[mhPersonA.id])), { x: .1, y: .05, width: .2, height: .5 });
assert.deepEqual(JSON.parse(JSON.stringify(mhPhoto.personRegions[mhPersonB.id])), { x: .5, y: .25, width: .2, height: .5 });
assert.equal(mhPersonA.primaryPhotoId, mhPhoto.id);
assert.equal(mhPersonB.primaryPhotoId, mhPhoto.id);
assert.equal(mhPhotoMapped.attachmentReport.filter(entry => entry.status === 'consolidatedPortrait').length, 2);
const mhMissing = mhPhotoDraft(mhPhotoInput, [mhOriginal]);
assert.deepEqual(Array.from(mhMissing.errors), []);
assert.equal(mhMissing.records.media.length, 2);
assert.equal(mhMissing.attachmentReport.filter(entry => entry.status === 'fallbackPortrait').length, 2);
const mhInvalid = mhPhotoDraft(parse(file(mhPhotoRows(mhOriginal, mhCutoutA, mhCutoutB, '100 20 300 500'))));
assert.deepEqual(Array.from(mhInvalid.errors), []);
assert.equal(mhInvalid.records.media.length, 2);
assert.equal(mhInvalid.records.people[0].primaryPhotoId, mhInvalid.records.media.find(photo => photo.filename === mhCutoutA).id);
assert.equal(mhInvalid.records.people[1].primaryPhotoId, mhInvalid.records.media.find(photo => photo.filename === mhOriginal).id);
const mhNoPosition = mhPhotoDraft(parse(file(mhPhotoRows(mhOriginal, mhCutoutA, mhCutoutB)
    .filter(row => row !== '2 _POSITION 100 20 300 220'))));
assert.deepEqual(Array.from(mhNoPosition.errors), []);
assert.equal(mhNoPosition.records.media.length, 2);
assert.equal(mhNoPosition.records.people[0].primaryPhotoId, mhNoPosition.records.media.find(photo => photo.filename === mhCutoutA).id);
const mhAmbiguous = mhPhotoDraft(parse(file([...mhPhotoRows(mhOriginal, mhCutoutA, mhCutoutB),
    '1 OBJE', '2 FILE similar.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 0 0 100 100'])));
assert.deepEqual(Array.from(mhAmbiguous.errors), []);
assert.equal(mhAmbiguous.records.media.length, 4);
const mhUnrelated = mhPhotoDraft(parse(file([...mhPhotoRows(mhOriginal, mhCutoutA, mhCutoutB),
    '1 OBJE', '2 FILE family-copy.jpg', '2 _PHOTO_RIN unrelated'])));
assert.equal(mhUnrelated.records.media.length, 2);


// Imported collections are ordinary records, built only from the final
// detached media/note collections, not attachment references or citations.
function assertImportedCollections(draft, name = 'Imported')
{
    assert.deepEqual(Array.from(draft.errors), []);
    const { records } = draft;
    assert.equal(records.albums.length, Number(records.media.length > 0));
    assert.equal(records.noteCollections.length, Number(records.notes.length > 0));
    if (records.media.length)
    {
        const album = records.albums[0];
        assert.equal(album.projectId, draft.project.id);
        assert.equal(album.name, name);
        assert.equal(album.description, '');
        assert.equal(album.createdAt, draft.project.createdAt);
        for (const photo of records.media) assert.deepEqual(Array.from(photo.albumIds), [album.id]);
    }
    if (records.notes.length)
    {
        const collection = records.noteCollections[0];
        assert.equal(collection.projectId, draft.project.id);
        assert.equal(collection.name, name);
        assert.equal(collection.description, '');
        for (const note of records.notes) assert.deepEqual(Array.from(note.collectionIds), [collection.id]);
    }
}
const collectionInput = parse(file([
    '0 @I1@ INDI', '1 NOTE First note', '1 NOTE @N1@',
    '1 OBJE', '2 FILE portrait.jpg', '2 _PRIM Y',
    '0 @I2@ INDI', '1 NOTE @N1@', '0 @N1@ NOTE Shared note'
]));
const collectionRefs = context.gedcomAttachmentReferences(collectionInput);
const collectionFile = { name: 'portrait.jpg', size: 1, type: 'image/jpeg' };
const collectionMatches = new Map([...collectionRefs].map(([key, ref]) => [key, {
    ...ref, file: collectionFile, status: 'readyToImport', found: true,
    photo: { filename: 'portrait.jpg', src: 'data:image/jpeg;base64,AA==',
        mimeType: 'image/jpeg', width: 100, height: 100, sizeBytes: 1 }
}]));
const collectionDraft = context.mapGedcomImport(collectionInput, project, collectionMatches, collectionRefs);
assertImportedCollections(collectionDraft);
assert.equal(collectionDraft.records.media.length, 1);
assert.equal(collectionDraft.records.notes.length, 2);
assert.equal(collectionDraft.records.notes.find(note => note.body === 'Shared note').linkedPersonIds.length, 2);
assert.equal(collectionDraft.records.people[0].primaryPhotoId, collectionDraft.records.media[0].id);
const collectionsReport = context.gedcomImportReport(collectionDraft);
assert.equal(collectionsReport.attachmentCount, 1);
assert.equal(collectionsReport.rows.find(row => row[0] === 'photos')[1], 1);
assert.equal(collectionsReport.rows.find(row => row[0] === 'notes')[1], 2);
assert.ok(!collectionsReport.rows.some(row => ['albums', 'noteCollections'].includes(row[0])));
const missingCollectionDraft = context.mapGedcomImport(collectionInput, project, new Map(), collectionRefs);
assertImportedCollections(missingCollectionDraft);
assert.equal(missingCollectionDraft.records.albums.length, 0);
assert.equal(missingCollectionDraft.records.noteCollections[0].id, collectionDraft.records.noteCollections[0].id);
const rebuiltCollectionDraft = context.mapGedcomImport(collectionInput, project, collectionMatches, collectionRefs);
assert.equal(JSON.stringify(rebuiltCollectionDraft.records), JSON.stringify(collectionDraft.records));
const isolatedCollectionDraft = context.mapGedcomImport(collectionInput, { ...project, id: 'other-import' }, collectionMatches, collectionRefs);
assertImportedCollections(isolatedCollectionDraft);
assert.notEqual(isolatedCollectionDraft.records.albums[0].id, collectionDraft.records.albums[0].id);
assert.notEqual(isolatedCollectionDraft.records.noteCollections[0].id, collectionDraft.records.noteCollections[0].id);
assertImportedCollections(map(file(['0 @I1@ INDI'])));
assertImportedCollections(map(file(['0 @I1@ INDI', '1 NOTE Just a note'])));
const citationOnlyCollection = map(file([
    '0 @I1@ INDI', '1 SOUR @S1@', '2 PAGE 12', '2 TEXT Citation only', '0 @S1@ SOUR', '1 TITL Register'
]));
assertImportedCollections(citationOnlyCollection);
assert.equal(citationOnlyCollection.records.sources.length, 1);
assert.equal(citationOnlyCollection.records.noteCollections.length, 0);

function verifyImportedCollectionLocalization()
{
    // Generated collection names are written in the interface language at import.
    const previous = context.state.language;
    try
    {
        context.state.language = 'ru';
        const draft = context.mapGedcomImport(collectionInput, project, collectionMatches, collectionRefs);
        assertImportedCollections(draft, 'Импортированные');
    }
    finally { context.state.language = previous; }
}
verifyImportedCollectionLocalization();

// Simulate a failed activation after the atomic commit has staged collections.
// The actual commit writer must restore the old collections and report state.
function verifyImportedCollectionRollback()
{
    const previousState = { ...context.state };
    const previousGlobals = {};
    const existingAlbum = { id: 'existing-album', projectId: 'existing', name: 'Imported' };
    const existingCollection = { id: 'existing-note-col', projectId: 'existing', name: 'Imported' };
    const live = Object.fromEntries(Object.keys(collectionDraft.records).map(key => [key, []]));
    Object.assign(live, { projects: [{ id: 'existing' }], activity: [], albums: [existingAlbum], noteCollections: [existingCollection] });
    const snapshot = JSON.stringify(live);
    const stubs = {
        sampleData: live, withoutProjectReadModelRetention: action => action(),
        activateProject: () => false, disposeProjectReadModel: () => {}, setProjectReadModelActive: () => {}
    };
    for (const key of Object.keys(stubs)) previousGlobals[key] = context[key];
    try
    {
        Object.assign(context, stubs);
        Object.assign(context.state, { currentProjectId: 'existing', activeModule: 'Projects', projectOpen: true, treeProjectViews: {} });
        // Discarding and rebuilding a preview must not change the live state.
        context.mapGedcomImport(collectionInput, project, collectionMatches, collectionRefs);
        assert.equal(JSON.stringify(live), snapshot);
        assert.throws(() => context.commitGedcomImport(collectionDraft, collectionsReport), /Project activation failed/);
        assert.equal(JSON.stringify(live), snapshot);
        assert.equal(context.state.currentProjectId, 'existing');
        assert.equal(vm.runInContext('gedcomImportReports.has("ged-project")', context), false);
    }
    finally
    {
        Object.assign(context, previousGlobals);
        for (const key of Object.keys(context.state)) delete context.state[key];
        Object.assign(context.state, previousState);
    }
}
verifyImportedCollectionRollback();

assertImportedCollections(mhPhotoMapped);
assertImportedCollections(mhMissing);
assertImportedCollections(mhInvalid);
assertImportedCollections(richNotes);
assertImportedCollections(citationMapped);

async function verifyAttachments()
{
    const source = parse(file([
        '0 @I1@ INDI', '1 OBJE @M1@', '2 _PRIM Y',
        '1 OBJE @M2@', '1 DEAT', '2 OBJE @M2@',
        '0 @I2@ INDI', '1 OBJE', '2 FILE TREE.GED.FILES\\portrait.jpg',
        '1 OBJE', '2 FILE notes.csv', '1 OBJE', '2 FILE ../unsafe.txt',
        '1 OBJE', '2 FILE ambiguous.txt', '1 OBJE', '2 FILE bad.exe',
        '1 OBJE', '2 FILE unreadable.txt', '1 OBJE', '2 FILE huge.txt',
        '1 OBJE', '2 FILE https://example.test/portrait.jpg',
        '0 @M1@ OBJE', '1 FILE tree.ged.files/portrait.jpg',
        '0 @M2@ OBJE', '1 FILE documents/report.txt'
    ]));
    const references = context.gedcomAttachmentReferences(source);
    assert.equal(references.size, 8);
    const selected = (name, relative, content = 'Readable') => ({
        name, type: 'text/plain', size: content.length, webkitRelativePath: 'Root/' + relative,
        async arrayBuffer() { return new TextEncoder().encode(content).buffer; }
    });
    const portrait = selected('portrait.jpg', 'tree.ged.files/portrait.jpg');
    context.PHOTO_UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
    portrait.slice = () => portrait;
    context.createPhotoUploadDraft = async () => ({
        filename: 'portrait.jpg', src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg', width: 1, height: 1, sizeBytes: 1
    });
    const unreadable = selected('unreadable.txt', 'unreadable.txt');
    unreadable.arrayBuffer = async () => { throw Error('Unavailable'); };
    const huge = selected('huge.txt', 'huge.txt');
    huge.size = 30 * 1024 * 1024;
    const folder = [portrait, selected('portrait.jpg', 'elsewhere/portrait.jpg'),
        selected('report.txt', 'documents/report.txt'), selected('ambiguous.txt', 'one/ambiguous.txt'),
        selected('ambiguous.txt', 'two/ambiguous.txt'), selected('bad.exe', 'bad.exe'), unreadable, huge];
    const matches = await context.matchGedcomAttachments(references, folder, () => true);
    assert.equal(matches.get('ambiguous.txt').status, 'ambiguous');
    assert.equal(matches.get('../unsafe.txt').status, 'unsafePath');
    assert.equal(matches.get('notes.csv').status, 'notFound');
    assert.equal(matches.get('bad.exe').status, 'unsupportedType');
    assert.equal(matches.get('unreadable.txt').status, 'unreadable');
    assert.equal(matches.get('huge.txt').status, 'fileLimit');
    assert.equal((await context.matchGedcomAttachments(references, folder, () => false)).size, 0);
    const draft = context.mapGedcomImport(source, project, matches, references);
    assert.deepEqual(Array.from(draft.errors), []);
    assert.equal(draft.records.media.length, 1);
    assert.equal(draft.records.media[0].personIds.length, 2);
    assert.equal(draft.records.people[0].primaryPhotoId, draft.records.media[0].id);
    assert.equal(draft.records.archiveFiles.length, 1);
    const document = draft.records.archiveFiles[0];
    assert.equal(document.linkedPersonIds[0], draft.records.people[0].id);
    assert.equal(document.linkedEventIds[0], draft.records.events.find(event => event.type === 'death').id);
    assert.equal(await draft.attachmentAssets.get(document.id).text(), 'Readable');
    assert.equal(draft.attachmentReport.filter(entry => entry.status === 'imported').length, 2);
    const report = context.gedcomImportReport(draft);
    assert.equal(report.attachmentCount, 2);
    assertImportedCollections(draft);

    // An event photo becomes an Archive image and keeps its pixel size.
    const eventPhoto = parse(file(['0 @I1@ INDI', '1 DEAT', '2 OBJE', '3 FILE tree.ged.files/portrait.jpg']));
    const eventReferences = context.gedcomAttachmentReferences(eventPhoto);
    const eventDraft = context.mapGedcomImport(eventPhoto, project,
        await context.matchGedcomAttachments(eventReferences, [portrait], () => true), eventReferences);
    assert.deepEqual(Array.from(eventDraft.errors), []);
    const { kind, width, height } = eventDraft.records.archiveFiles[0];
    assert.deepEqual({ kind, width, height }, { kind: 'img', width: 1, height: 1 });
    assert.deepEqual(JSON.parse(JSON.stringify(report.rows)), [
        ['people', 2], ['facts', 1], ['photos', 1], ['archiveFiles', 1]
    ]);
    const emptyCounts = context.gedcomImportReport(map(file(['0 @I1@ INDI'])));
    assert.deepEqual(JSON.parse(JSON.stringify(emptyCounts.rows)), [['people', 1]]);
    assert.equal(draft.warnings.some(warning => ['OBJE', 'FILE'].includes(warning.tag)), false);
    assert.equal(draft.localAttachmentLines.file.count, 6);
    assert.equal(draft.remoteAttachments[0].count, 1);
    assert.equal(draft.remoteAttachments[0].kind, 'photo');
}

async function verifyOnlinePhotos()
{
    const url = 'https://sites-cf.mhcache.com/shared.jpg';
    const missing = 'https://sites-cf.mhcache.com/missing.jpg';
    const rows = ['0 @I1@ INDI', '1 OBJE', '2 FILE ' + url, '2 _PERSONALPHOTO Y',
        '0 @I2@ INDI', '1 OBJE', '2 FILE ' + url, '1 OBJE', '2 FILE ' + missing,
        '1 OBJE', '2 FILE https://unrelated.example/photo.jpg'];
    const input = parse(file(['1 SOUR MYHERITAGE', ...rows]));
    const refs = context.gedcomAttachmentReferences(input, true);
    assert.equal(refs.size, 2);
    assert.equal(context.gedcomAttachmentReferences(parse(file(rows)), true).size, 0);
    const requested = [];
    context.fetch = async (key, options) =>
    {
        requested.push(key);
        assert.equal(options.credentials, 'omit');
        assert.equal(options.redirect, 'error');
        return key === missing ? new Response(null, { status: 404 })
            : new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } });
    };
    const matches = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {});
    assert.deepEqual(requested, [url, missing]);
    assert.equal(matches.get(missing).status, 'downloadFailed');
    const draft = context.mapGedcomImport(input, project, matches, refs);
    assert.deepEqual(Array.from(draft.errors), []);
    assert.equal(draft.records.media.length, 1);
    assert.equal(draft.records.media[0].personIds.length, 2);
    assert.equal(draft.records.people[0].primaryPhotoId, draft.records.media[0].id);
    assert.equal(draft.onlinePhotoCount, 2);
    assertImportedCollections(draft);
}


async function verifyMyHeritageCutouts()
{
    const base = 'https://sites-cf.mhcache.com/';
    const original = base + mhOriginal, cropA = base + mhCutoutA, cropB = base + mhCutoutB;
    const input = parse(file(mhPhotoRows(original, cropA, cropB)));
    const refs = context.gedcomAttachmentReferences(input, true);
    const requested = [];
    context.createPhotoUploadDraft = async file => ({
        filename: file.name, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
        width: file.name === mhOriginal ? 1000 : 200, height: file.name === mhOriginal ? 400 : 200, sizeBytes: 1
    });
    context.fetch = async key =>
    {
        requested.push(key);
        return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } });
    };
    const matches = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {});
    assert.deepEqual(requested, [original]);
    const mapped = context.mapGedcomImport(input, project, matches, refs);
    assert.deepEqual(Array.from(mapped.errors), []);
    assert.equal(mapped.records.media.length, 1);
    assert.equal(mapped.onlinePhotoCount, 0);
    assertImportedCollections(mapped);
    requested.length = 0;
    context.fetch = async key =>
    {
        requested.push(key);
        return key === original ? new Response(null, { status: 404 })
            : new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } });
    };
    const fallback = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {});
    assert.deepEqual(requested, [original, cropA, cropB]);
    const fallbackDraft = context.mapGedcomImport(input, project, fallback, refs);
    assert.deepEqual(Array.from(fallbackDraft.errors), []);
    assert.equal(fallbackDraft.records.media.length, 2);
    assert.equal(fallbackDraft.onlinePhotoCount, 1);
    assertImportedCollections(fallbackDraft);

    const local = context.gedcomAttachmentReferences(mhPhotoInput);
    const read = [];
    const folder = [mhCutoutA, mhCutoutB, mhOriginal].map(name =>
    {
        const file = { name, size: 1, type: 'image/jpeg', webkitRelativePath: 'Root/' + name,
            async arrayBuffer() { throw new Error('Image matching should not buffer the original before preparing the photo'); } };
        file.slice = () => { read.push(name); return file; };
        return file;
    });
    const localMatches = await context.matchGedcomAttachments(local, folder, () => true);
    assert.deepEqual(read, [mhOriginal]);
    const localDraft = context.mapGedcomImport(mhPhotoInput, project, localMatches, local);
    assert.deepEqual(Array.from(localDraft.errors), []);
    assert.equal(localDraft.records.media.length, 1);
    assertImportedCollections(localDraft);
}


// The import dialog has no pre-import matching settings. The progress and
// stop action are hidden until an automatic lookup actually runs.
const automaticImportDialogSource = fs.readFileSync(path.join(__dirname, '../../src/modules/projects/gedcom-import-dialog.js'), 'utf8');
assert.ok(!automaticImportDialogSource.includes('data-gedcom-geocode-enabled'));
assert.ok(!automaticImportDialogSource.includes('gedcomGeocodeTitle'));
assert.ok(!automaticImportDialogSource.includes('data-gedcom-geocode-notice'));
assert.ok(!automaticImportDialogSource.includes('data-gedcom-geocode-progress'));
assert.ok(!automaticImportDialogSource.includes('data-gedcom-geocode-stop'));
assert.ok(!automaticImportDialogSource.includes('await matchGedcomPlaceCoordinates'));
assert.ok(automaticImportDialogSource.indexOf('commitGedcomImport(draft, report)') < automaticImportDialogSource.indexOf('startGedcomPlaceMatchingJob(draft, report)'));

async function verifyAutomaticPlaceMatching()
{
    const draft = map(file([
        '0 @I1@ INDI', '1 BIRT', '2 PLAC Rzeszow, Podkarpackie, Poland',
        '1 DEAT', '2 PLAC Rzeszów, Poland',
        '0 @I2@ INDI', '1 BIRT', '2 PLAC Rzeszów',
        '1 DEAT', '2 PLAC Москва, СССР',
        '0 @I3@ INDI', '1 BIRT', '2 PLAC Cemetery, Poland',
        '1 DEAT', '2 PLAC Poland',
        '0 @I4@ INDI', '1 BIRT', '2 PLAC Other, Poland', '3 MAP', '4 LATI N50', '4 LONG E22',
        '1 DEAT', '2 PLAC Invalid, Poland', '3 MAP', '4 LATI N95', '4 LONG E22'
    ]));
    assert.deepEqual(Array.from(draft.errors), []);
    const before = JSON.stringify(draft.records.places);
    const calls = [];
    const candidate = { names: ['Rzeszów'], countryCode: 'PL', admin: ['Podkarpackie'],
        type: 'city', identities: ['one'], regionNames: ['Podkarpackie'], countyNames: [],
        confidence: .9, coordinates: { lat: 50.04, lng: 22 } };
    const lookup = async query => { calls.push(query); return {status:'results', candidates:[candidate]}; };
    const result = await context.matchGedcomPlaceCoordinates(draft, { lookup });
    assert.equal(calls.length, 3);
    assert.equal(result.stats.assigned, 3);
    assert.equal(result.stats.existing, 1);
    assert.equal(result.stats.ineligible, 4);
    assert.equal(result.diagnostics.find(item => item.query === 'Rzeszów').reason, 'assigned');
    assert.equal(JSON.stringify(draft.records.places), before);
    assert.equal(draft.records.places[0].name, 'Rzeszow, Podkarpackie, Poland');
    assert.equal(result.coordinates.get(draft.records.places[0].id).lat, 50.04);
    assert.equal(draft.records.places.find(place => place.name === 'Other, Poland').coordinates.lat, 50);
    const plan = { primary:'Rzeszów', country:'PL', admin:[] };
    assert.equal(context.gedcomEvaluatePlaceMatch(plan, {status:'results',candidates:[candidate,{...candidate, identities:['two'],coordinates:{lat:51,lng:22}}]}).point.lat, 50.04);
    assert.equal(context.gedcomEvaluatePlaceMatch(plan, {status:'results',candidates:[candidate],truncated:true}).point.lat, 50.04);
    assert.equal(context.gedcomEvaluatePlaceMatch({...plan,admin:['Different County']}, {status:'results',candidates:[candidate]}).point.lat, 50.04);
    const namesake = {...candidate, identities:['two'], admin:['Mazowieckie'], regionNames:['Mazowieckie'], coordinates:{lat:52,lng:21}};
    assert.equal(context.gedcomEvaluatePlaceMatch({...plan,admin:['Podkarpackie']},{status:'results',candidates:[candidate,namesake]}).point.lat,50.04);
    assert.equal(context.gedcomEvaluatePlaceMatch({...plan,admin:['Podkarpackie']},{status:'results',candidates:[candidate,{...namesake,regionNames:[]}]}).point.lat,50.04);
    assert.equal(context.gedcomEvaluatePlaceMatch(plan,{status:'results',candidates:[candidate,{...candidate,coordinates:{lat:51,lng:22}}]}).point.lat,50.04);
    assert.equal(context.gedcomEvaluatePlaceMatch(plan, {status:'results',candidates:[{...candidate,countryCode:'DE'}]}).point, null);

    const publicExamples = ['Aberdeen, Scotland','Великий Бобрик, Сумская область','г. Кишинёв',
        'г. Севастополь','г. Сумы','Екатеринбург','Россия, Калуга','с. Хорошево, Харьковская обл.',
        'Самара','Цекиновка','г. Ухта, Россия','Судогодский р-он, хутор Преображенский'];
    const examplePlan = context.gedcomPlaceLookupPlan({records:{places:publicExamples.map((name,i)=>({id:String(i),name,coordinates:null}))}});
    assert.equal(examplePlan.candidates.length, publicExamples.length);
    const get = name => examplePlan.candidates.find(item=>item.id===String(publicExamples.indexOf(name)));
    assert.equal(get('Aberdeen, Scotland').country,'GB');
    assert.equal(get('Великий Бобрик, Сумская область').country,'UA');
    assert.equal(get('г. Севастополь').country,'');
    assert.equal(get('Россия, Калуга').primary,'Калуга');
    assert.equal(get('Россия, Калуга').country,'RU');
    assert.equal(get('с. Хорошево, Харьковская обл.').country,'UA');
    assert.equal(get('Судогодский р-он, хутор Преображенский').primary,'Преображенский');
    assert.deepEqual(Array.from(get('Судогодский р-он, хутор Преображенский').types),['hamlet','farm','isolated_dwelling']);
    const ukhta = get('г. Ухта, Россия');
    const city = {...candidate,names:['Ухта'],countryCode:'RU',admin:['Республика Коми'],regionNames:['Республика Коми'],type:'city',typeReliable:true,cityConfidence:.98};
    const village = {...city,type:'village',identities:['village'],coordinates:{lat:52,lng:130}};
    const evaluate = (plan,candidates) => context.gedcomEvaluatePlaceMatch(plan,{status:'results',candidates});
    assert.equal(evaluate(ukhta,[city,village]).reason,'assigned');
    assert.equal(evaluate(ukhta,[city,{...village,typeReliable:false}]).reason,'assigned');
    assert.equal(evaluate(ukhta,[{...city,typeReliable:false}]).reason,'assigned');
    const sumy = get('Великий Бобрик, Сумская область');
    assert.equal(evaluate(sumy,[{...candidate,names:['Великий Бобрик','Великий Бобрик'],countryCode:'UA',admin:['Sumy Oblast'],regionNames:['Sumy Oblast'],type:'village'}]).reason,'assigned');
    const bare = get('Екатеринбург');
    const bareCity = {...city,names:['Екатеринбург','Yekaterinburg'],confidence:.99,cityConfidence:.99};
    assert.equal(evaluate(bare,[bareCity]).reason,'assigned');
    assert.equal(evaluate(bare,[{...bareCity,cityConfidence:null}]).reason,'assigned');
    assert.equal(evaluate(bare,[bareCity,{...bareCity,identities:['different'],countryCode:'UA'}]).identity,null);
    assert.equal(evaluate(bare,[{...bareCity,confidence:.4}]).detail.selection,'provisional');
    assert.equal(evaluate(bare,[bareCity,{...bareCity,identities:['unknown'],coordinates:null}]).reason,'assigned');
    const matches = [
        ['Aberdeen, Scotland','Aberdeen','GB',['Scotland'],'city'],
        ['г. Кишинёв','Кишинёв','MD',[],'city'],
        ['г. Севастополь','Севастополь','UA',[],'city'],
        ['г. Сумы','Сумы','UA',[],'city'],
        ['Россия, Калуга','Калуга','RU',[],'city'],
        ['с. Хорошево, Харьковская обл.','Хорошево','UA',['Kharkiv Region'],'village'],
        ['Самара','Самара','RU',[],'city'],
        ['Цекиновка','Цекиновка','UA',[],'village'],
        ['Судогодский р-он, хутор Преображенский','Преображенский','RU',['Судогодский район'],'hamlet']
    ];
    for (const [label, alias, countryCode, admin, type] of matches)
    {
        const result = evaluate(get(label), [{...bareCity,names:[alias],countryCode,admin,type,
            regionNames:admin, countyNames:admin, typeReliable:true}]);
        assert.equal(result.reason,'assigned');
    }
    const scotland = get('Aberdeen, Scotland');
    assert.equal(evaluate(scotland,[{...bareCity,names:['Aberdeen'],countryCode:'US',admin:['Scotland']}]).point,null);
    const nonsettlements = context.gedcomPlaceLookupPlan({records:{places:[
        {id:'country',name:'Россия',coordinates:null},
        {id:'history',name:'СССР, Москва',coordinates:null},
        {id:'district',name:'Судогодский р-он',coordinates:null},
        {id:'cemetery',name:'Ухта, кладбище, Россия',coordinates:null},
        {id:'conflict',name:'Aberdeen, Scotland, USA',coordinates:null}
    ]}});
    assert.equal(nonsettlements.candidates.length,0);
    assert.deepEqual(Array.from(nonsettlements.diagnostics.map(item=>item.reason)),
        ['country-only','historical-context','administrative-only','nonsettlement','conflicting-country']);
    assert.equal(context.gedcomLookupContext({name:'Республика Коми, г. Ухта'}).primary,'Ухта');
    const duplicates = map(file([
        '0 @I1@ INDI','1 BIRT','2 PLAC Судогодский р-он, Хутор Преображенский',
        '1 DEAT','2 PLAC Судогодский р-он, хутор Преображенский',
        '0 @I2@ INDI','1 BIRT','2 PLAC Судогодский р-он,  хутор Преображенский',
        '1 DEAT','2 PLAC Другой р-он, хутор Преображенский',
        '0 @I3@ INDI','1 BIRT','2 PLAC Café','1 DEAT','2 PLAC Cafe\u0301.',
        '0 @I4@ INDI','1 BIRT','2 PLAC Example','3 MAP','4 LATI N50','4 LONG E22',
        '1 DEAT','2 PLAC example',
        '0 @I5@ INDI','1 BIRT','2 PLAC Conflict','3 MAP','4 LATI N50','4 LONG E22',
        '1 DEAT','2 PLAC conflict','3 MAP','4 LATI N51','4 LONG E22'
    ]));
    assert.deepEqual(Array.from(duplicates.errors),[]);
    assert.equal(duplicates.records.places.length,6);
    const retained = duplicates.records.places[0];
    assert.equal(retained.name,'Судогодский р-он, Хутор Преображенский');
    assert.ok(retained.alternativeNames.includes('Судогодский р-он, хутор Преображенский'));
    assert.equal(duplicates.records.people[0].birth.placeId,duplicates.records.people[0].death.placeId);
    assert.equal(duplicates.records.people[0].death.placeId,duplicates.records.people[1].birth.placeId);
    assert.equal(duplicates.records.people[0].death.placeText,'Судогодский р-он, хутор Преображенский');
    assert.equal(duplicates.records.places.find(p=>p.name==='Example').coordinates.lat,50);
    assert.ok(duplicates.warnings.some(w=>w.kind==='place-coordinates-conflict'));
    const dupPlan=context.gedcomPlaceLookupPlan(duplicates);
    assert.equal(dupPlan.candidates.filter(p=>p.primary==='Преображенский').length,2);
    assert.equal(dupPlan.candidates.filter(p=>p.primary==='Преображенский' && p.admin[0]==='Судогодский р-он').length,1);

    const many = { records: { places: Array.from({length:160}, (_,i)=>({id:'p'+i,name:'Town '+i+', Poland',coordinates:null})), events:[],people:[] } };
    many.records.events.push({placeId:'p159'});
    calls.length = 0;
    const emptyLookup = async query => { calls.push(query); return {status:'empty',candidates:[]}; };
    const capped = await context.matchGedcomPlaceCoordinates(many, {lookup:emptyLookup});
    assert.equal(calls.length,150);
    assert.equal(calls[0],'Town 159, Poland');
    assert.equal(capped.stats.budget,10);
    assert.equal(capped.stats.uncertain,150);
    const unavailable = await context.matchGedcomPlaceCoordinates(many,{lookup:async()=>({status:'unavailable',candidates:[]})});
    assert.equal(unavailable.stats.unavailable,150);
    assert.equal(unavailable.coordinates.size,0);
    assert.equal(unavailable.stats.budget,10);
    let quotaCalls=0;
    const quota=await context.matchGedcomPlaceCoordinates(many,{lookup:async()=>{quotaCalls++;return {status:'quota',candidates:[]};}});
    assert.equal(quotaCalls,1);
    assert.equal(quota.stats.quota,150);
    const controller=new AbortController();
    let stoppedCalls=0;
    const stopped=await context.matchGedcomPlaceCoordinates(many,{signal:controller.signal,lookup:async()=>{stoppedCalls++;controller.abort();return {status:'empty',candidates:[]};}});
    assert.equal(stoppedCalls,1);
    assert.equal(stopped.stats.stopped,150);
    const duplicate={records:{places:[{id:'a',name:'Example, Poland',coordinates:null},{id:'b',name:'Example, Polska',coordinates:null}],events:[],people:[]}};
    const duplicateResult=await context.matchGedcomPlaceCoordinates(duplicate,{lookup:emptyLookup});
    assert.equal(duplicateResult.stats.lookups,1);
    assert.equal(duplicateResult.stats.checked,2);

    let activeLookups = 0, peak = 0;
    const small = {records:{places:Array.from({length:4},(_,i)=>({id:'p'+i,name:'City '+i+', Poland',coordinates:null}))}};
    const parallel = await context.matchGedcomPlaceCoordinates(small,{concurrency:2,lookup:async()=>{
        activeLookups++; peak=Math.max(peak,activeLookups);
        await Promise.resolve(); await Promise.resolve(); activeLookups--;
        return {status:'empty',candidates:[]};
    }});
    assert.equal(peak,2);
    assert.equal(parallel.stats.checked,4);
    let dedupCalls=0;
    const shared = await context.matchGedcomPlaceCoordinates(duplicate,{concurrency:2,lookup:async()=>{
        dedupCalls++; await Promise.resolve(); return {status:'empty',candidates:[]};
    }});
    assert.equal(dedupCalls,1);
    assert.equal(shared.stats.checked,2);
    const lateController = new AbortController();
    let quotaParallelCalls=0;
    const halted=await context.matchGedcomPlaceCoordinates(small,{concurrency:2,signal:lateController.signal,
        onHalt:()=>lateController.abort(),lookup:async()=>{
            quotaParallelCalls++;
            return {status:'quota',candidates:[]};
        }});
    assert.ok(quotaParallelCalls<=2);
    assert.equal(halted.stats.quota,4);
}


async function verifySessionMatchingJobs()
{
    // Controlled timers and provider gates: no wall-clock assumptions or
    // credentials. The test owns only the injected session globals.
    let timerId = 0;
    const timers = new Map();
    const runTimer = async delay =>
    {
        const entries = [...timers].filter(([, timer]) => timer.delay === delay);
        for (const [id, timer] of entries)
        {
            if (!timers.delete(id)) continue;
            timer.callback();
        }
        for (let i = 0; i < 24; i++) await Promise.resolve();
    };
    const reportMap = vm.runInContext('gedcomImportReports', context);
    const jobs = vm.runInContext('gedcomPlaceMatchingJobs', context);
    const previousState = { ...context.state };
    const stubs = {
        sampleData: { projects: [], places: [] },
        touchProjectModified: (_project, domains) => { assert.deepEqual(Array.from(domains), ['projects','places']); },
        setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id,{callback,delay}); return id; },
        clearTimeout: id => timers.delete(id),
        schedulePlacesMatchingRefresh: () => {}
    };
    const prior = Object.fromEntries(Object.keys(stubs).map(key => [key, context[key]]));
    const make = (id, names) =>
    {
        const project = { id };
        const places = names.map((name,i)=>({id:id+'-'+i,projectId:id,name,alternativeNames:[],coordinates:null,
            createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z'}));
        return {project,records:{places}};
    };
    const install = draft =>
    {
        const report = {};
        context.sampleData.projects.push(draft.project);
        context.sampleData.places.push(...draft.records.places);
        reportMap.set(draft.project.id,report);
        return report;
    };
    const gates = new Map();
    let peak = 0, inFlight = 0;
    const lookup = (query, signal) => new Promise(resolve =>
    {
        inFlight++; peak=Math.max(peak,inFlight);
        const finish = result =>
        {
            signal.removeEventListener('abort', abort);
            gates.delete(query);
            inFlight--;
            resolve(result);
        };
        const abort = () => finish({status:'stopped',candidates:[]});
        signal.addEventListener('abort',abort,{once:true});
        gates.set(query, point => finish({status:'results',provider:'geoapify',candidates:[{
            names:[query.split(',')[0]],countryCode:'PL',admin:[],type:'city',typeReliable:true,
            identities:[query],confidence:.99,cityConfidence:.99,coordinates:point
        }]}));
    });
    const settle = async () => { for(let i=0;i<32;i++) await Promise.resolve(); };
    try
    {
        Object.assign(context,stubs);
        Object.assign(context.state,{activeModule:'Family Tree',currentProjectId:'job-one'});
        const first=make('job-one',['Alpha, Poland','Beta, Poland','Gamma, Poland']);
        const second=make('job-two',['Delta, Poland']);
        const report=install(first), reportTwo=install(second);
        const job=context.startGedcomPlaceMatchingJob(first,report,{lookup});
        const jobTwo=context.startGedcomPlaceMatchingJob(second,reportTwo,{lookup});
        assert.ok(job && jobTwo);
        assert.equal(context.startGedcomPlaceMatchingJob(first,report,{lookup}),null);
        assert.equal(gates.size,0); // no provider work until the scheduled turn
        assert.equal(report.matchingState,'running');
        await runTimer(0);
        assert.equal(gates.size,2);
        assert.equal(peak,2);
        // Resolve out of order, apply one result while another is in flight.
        gates.get('Beta, Poland')({lat:51,lng:21});
        await settle();
        await runTimer(180);
        assert.equal(first.records.places[1].coordinates.lat,51);
        assert.equal(first.records.places[0].coordinates,null);
        assert.equal(report.matchingState,'running');
        // Manual set and clear in the same timestamp must still invalidate.
        const edited=first.records.places[0];
        edited.coordinates={lat:49,lng:20};
        context.invalidateGedcomPlaceMatch(edited);
        edited.coordinates=null;
        context.state.currentProjectId='job-two';
        gates.get('Alpha, Poland')({lat:52,lng:22});
        await settle();
        // Whichever pending job wins a global slot, finish the second project
        // and cancel the first; its already-applied point remains.
        if (gates.has('Delta, Poland')) gates.get('Delta, Poland')({lat:50,lng:20});
        await settle();
        context.cancelGedcomPlaceMatching('job-one');
        await settle();
        if (gates.has('Delta, Poland')) gates.get('Delta, Poland')({lat:50,lng:20});
        await settle();
        await job.done;
        await jobTwo.done;
        assert.equal(edited.coordinates,null);
        assert.equal(first.records.places[1].coordinates.lat,51);
        assert.equal(first.records.places[2].coordinates,null);
        assert.equal(second.records.places[0].coordinates.lat,50);
        assert.equal(report.matchingState,'stopped');
        assert.equal(reportTwo.matchingState,'completed');
        assert.equal(report.placeMatching.assigned,1);
        assert.ok(report.matchingDiagnostics.some(item=>item.id===edited.id && item.reason==='stale-place'));
        assert.ok(peak<=2);
        // Deletion/replacement invalidates a live lookup even if it ignores abort.
        const deleted=make('job-delete',['Epsilon, Poland']);
        const deletedReport=install(deleted);
        let release;
        const late=context.startGedcomPlaceMatchingJob(deleted,deletedReport,{lookup:()=>new Promise(resolve=>{release=resolve;})});
        await runTimer(0);
        assert.ok(release);
        context.cancelGedcomPlaceMatching('job-delete',{discard:true});
        context.sampleData.projects=context.sampleData.projects.filter(p=>p!==deleted.project);
        release({status:'results',candidates:[{names:['Epsilon'],countryCode:'PL',admin:[],type:'city',
            identities:['epsilon'],confidence:1,cityConfidence:1,coordinates:{lat:50,lng:20}}]});
        await late.done;
        assert.equal(deleted.records.places[0].coordinates,null);
        assert.equal(reportMap.has('job-delete'),false);
        assert.equal(jobs.size,0);
        const failed=make('failed-import',['Zeta, Poland']);
        assert.equal(context.startGedcomPlaceMatchingJob(failed,{}, {lookup}),null);
        assert.equal(gates.size,0);
    }
    finally
    {
        for (const id of ['job-one','job-two','job-delete']) {
            context.cancelGedcomPlaceMatching(id,{discard:true}); reportMap.delete(id);
        }
        Object.assign(context,prior);
        for (const key of Object.keys(context.state)) delete context.state[key];
        Object.assign(context.state,previousState);
    }
}

async function verifyCancellableOnlinePhotos()
{
    const previousFetch = context.fetch;
    const previousDraft = context.createPhotoUploadDraft;
    try
    {
        const base = 'https://sites-cf.mhcache.com/';
        const first = base + 'first.jpg';
        const second = base + 'second.jpg';
        const third = base + 'third.jpg';
        const input = parse(file(['1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 OBJE', '2 FILE ' + first, '2 _PERSONALPHOTO Y',
            '0 @I2@ INDI', '1 OBJE', '2 FILE ' + second,
            '0 @I3@ INDI', '1 OBJE', '2 FILE ' + third]));
        const refs = context.gedcomAttachmentReferences(input, true);
        context.createPhotoUploadDraft = async entryFile => ({
            filename: entryFile.name, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
            width: 800, height: 600, sizeBytes: entryFile.size || 1
        });

        // 1. Stop during fetch: retain prior success, omit aborted/unattempted URLs.
        const stopController = new AbortController();
        const requested = [];
        const progress = [];
        context.fetch = async (key, options) =>
        {
            requested.push(key);
            if (key === second)
            {
                return new Promise((resolve, reject) =>
                {
                    options.signal.addEventListener('abort', () =>
                        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })), { once: true });
                    stopController.abort();
                });
            }
            return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
        };
        const partial = await context.downloadGedcomPhotos(refs, new Map(), stopController.signal, s => progress.push(s));
        assert.deepEqual(requested, [first, second]);
        assert.equal(partial.size, 1);
        assert.equal(partial.get(first).status, 'readyToImport');
        assert.equal(partial.has(second), false);
        assert.equal(partial.has(third), false);
        assert.deepEqual(JSON.parse(JSON.stringify(progress.at(-1))), {
            processed: 1, total: 3, ready: 1, consolidated: 0, failed: 0, remaining: 2
        });

        // Partial commit succeeds with retained photo and accurate remaining online count.
        const partialStaged = new Map([...refs].filter(([key]) => partial.has(key)));
        const partialDraft = context.mapGedcomImport(input, project, partial, partialStaged);
        assert.deepEqual(Array.from(partialDraft.errors), []);
        assert.equal(partialDraft.records.media.length, 1);
        assert.equal(partialDraft.records.people[0].primaryPhotoId, partialDraft.records.media[0].id);
        assert.equal(partialDraft.onlinePhotoCount, 2);
        assertImportedCollections(partialDraft);

        // 2. Resume without re-downloading first.jpg; second fails, third succeeds.
        requested.length = 0;
        context.fetch = async key =>
        {
            requested.push(key);
            if (key === second) return new Response(null, { status: 404 });
            return new Response(new Uint8Array([4, 5, 6]), { headers: { 'content-type': 'image/jpeg' } });
        };
        const resumed = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {}, partial);
        assert.deepEqual(requested, [second, third]);
        assert.equal(resumed.get(first).file, partial.get(first).file);
        assert.equal(resumed.get(second).status, 'downloadFailed');
        assert.equal(resumed.get(third).status, 'readyToImport');
        assert.deepEqual(JSON.parse(JSON.stringify(context.gedcomPhotoDownloadSummary(refs, resumed))), {
            processed: 3, total: 3, ready: 2, consolidated: 0, failed: 1, remaining: 0
        });

        // 3. Retry failed only without re-fetching ready items.
        requested.length = 0;
        context.fetch = async key =>
        {
            requested.push(key);
            return new Response(new Uint8Array([7, 8]), { headers: { 'content-type': 'image/jpeg' } });
        };
        const retried = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {}, resumed);
        assert.deepEqual(requested, [second]);
        assert.deepEqual(JSON.parse(JSON.stringify(context.gedcomPhotoDownloadSummary(refs, retried))), {
            processed: 3, total: 3, ready: 3, consolidated: 0, failed: 0, remaining: 0
        });

        // 4. Stop during stream read cancels reader promptly without committing half-read file.
        const streamController = new AbortController();
        let readerCancelled = false;
        let readCalls = 0;
        context.fetch = async () => ({
            ok: true,
            headers: { get: name => name.toLowerCase() === 'content-type' ? 'image/jpeg' : null },
            body: {
                getReader()
                {
                    return {
                        async read()
                        {
                            readCalls++;
                            if (readCalls === 1) return { done: false, value: new Uint8Array([1, 2]) };
                            streamController.abort();
                            return { done: false, value: new Uint8Array([3, 4]) };
                        },
                        async cancel() { readerCancelled = true; }
                    };
                }
            }
        });
        const streamAborted = await context.downloadGedcomPhotos(refs, new Map(), streamController.signal, () => {});
        assert.equal(readerCancelled, true);
        assert.equal(streamAborted.size, 0);

        // 5. Stop during createPhotoUploadDraft exits promptly and ignores late rejection/resolution.
        const validateController = new AbortController();
        let settleValidation;
        context.fetch = async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
        context.createPhotoUploadDraft = () => new Promise((_, reject) =>
        {
            settleValidation = reject;
            validateController.abort();
        });
        const valAborted = await context.downloadGedcomPhotos(refs, new Map(), validateController.signal, () => {});
        assert.equal(valAborted.size, 0);
        settleValidation(new Error('Late validation failure after abort'));
        await new Promise(resolve => setTimeout(resolve, 0));

        // 6. Zero-success stop & all-fail keep genealogy valid without empty Imported album.
        context.createPhotoUploadDraft = async entryFile => ({
            filename: entryFile.name, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
            width: 800, height: 600, sizeBytes: entryFile.size || 1
        });
        const zeroDraft = context.mapGedcomImport(input, project, valAborted, new Map());
        assert.deepEqual(Array.from(zeroDraft.errors), []);
        assert.equal(zeroDraft.records.media.length, 0);
        assert.equal(zeroDraft.records.albums.length, 0);
        assert.equal(zeroDraft.onlinePhotoCount, 3);

        context.fetch = async () => new Response(null, { status: 500 });
        const allFailed = await context.downloadGedcomPhotos(refs, new Map(), new AbortController().signal, () => {});
        assert.deepEqual(JSON.parse(JSON.stringify(context.gedcomPhotoDownloadSummary(refs, allFailed))), {
            processed: 3, total: 3, ready: 0, consolidated: 0, failed: 3, remaining: 0
        });
        const failDraft = context.mapGedcomImport(input, project, allFailed, refs);
        assert.deepEqual(Array.from(failDraft.errors), []);
        assert.equal(failDraft.records.media.length, 0);
        assert.equal(failDraft.records.albums.length, 0);

        // 7. Fallback cutouts downloaded earlier are consolidated when original succeeds on retry.
        const original = base + mhOriginal, cropA = base + mhCutoutA, cropB = base + mhCutoutB;
        const cutoutInput = parse(file(mhPhotoRows(original, cropA, cropB)));
        const cutoutRefs = context.gedcomAttachmentReferences(cutoutInput, true);
        context.createPhotoUploadDraft = async entryFile => ({
            filename: entryFile.name, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
            width: entryFile.name === mhOriginal ? 1000 : 200, height: entryFile.name === mhOriginal ? 400 : 200, sizeBytes: entryFile.size || 1
        });
        context.fetch = async key => key === original ? new Response(null, { status: 404 })
            : new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
        const cutoutFallback = await context.downloadGedcomPhotos(cutoutRefs, new Map(), new AbortController().signal, () => {});
        assert.deepEqual(JSON.parse(JSON.stringify(context.gedcomPhotoDownloadSummary(cutoutRefs, cutoutFallback))), {
            processed: 3, total: 3, ready: 2, consolidated: 0, failed: 1, remaining: 0
        });
        requested.length = 0;
        context.fetch = async key =>
        {
            requested.push(key);
            return new Response(new Uint8Array([1, 2, 3, 4]), { headers: { 'content-type': 'image/jpeg' } });
        };
        const cutoutRetried = await context.downloadGedcomPhotos(cutoutRefs, new Map(), new AbortController().signal, () => {}, cutoutFallback);
        assert.deepEqual(requested, [original]);
        assert.deepEqual(JSON.parse(JSON.stringify(context.gedcomPhotoDownloadSummary(cutoutRefs, cutoutRetried))), {
            processed: 3, total: 3, ready: 1, consolidated: 2, failed: 0, remaining: 0
        });
        const consolidatedDraft = context.mapGedcomImport(cutoutInput, project, cutoutRetried, cutoutRefs);
        assert.equal(consolidatedDraft.records.media.length, 1);

        // 8. Aggregate local + online attachment count limit is respected.
        const localReserved = new Map();
        for (let i = 0; i < 499; i++)
            localReserved.set('local-' + i + '.jpg', { status: 'readyToImport', file: { size: 1 } });
        context.fetch = async () => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/jpeg' } });
        const limitMatches = await context.downloadGedcomPhotos(refs, localReserved, new AbortController().signal, () => {});
        assert.equal(limitMatches.get(first).status, 'readyToImport');
        assert.equal(limitMatches.get(second).status, 'countLimit');
        assert.equal(limitMatches.get(third).status, 'countLimit');

        const sharedFile = { size: 20 * 1024 * 1024 };
        const byteReserved = new Map([
            ['local-a', { status: 'readyToImport', file: sharedFile }],
            ['local-alias', { status: 'readyToImport', file: sharedFile }],
            ...Array.from({ length: 9 }, (_, i) => [
                'local-' + i, { status: 'readyToImport', file: { size: sharedFile.size - (i === 0 ? 1 : 0) } }
            ])
        ]);
        const byteMatches = await context.downloadGedcomPhotos(refs, byteReserved, new AbortController().signal, () => {});
        assert.equal(byteMatches.get(first).status, 'readyToImport', 'Exactly 200 MiB is accepted');
        assert.equal(byteMatches.get(second).status, 'totalLimit', 'One additional byte exceeds the import budget');
    }
    finally
    {
        context.fetch = previousFetch;
        context.createPhotoUploadDraft = previousDraft;
    }
}

async function verifyImportReportOutcomes()
{
    // 1. Synthetic Familio 3-photo fixture: grouped into 3 unavailable photographs, not 6 raw skipped tags.
    const secretA = 'https://familio.org/api/v1/images/user_files/private-token-1/a';
    const secretB = 'https://familio.org/api/v1/images/user_files/private-token-2/b';
    const secretC = 'https://familio.org/api/v1/images/user_files/private-token-3/c';
    const familioInput = parse(file(['1 SOUR FAMILIO',
        '0 @I1@ INDI', '1 NAME Ivan /Petrov/',
        '1 OBJE', '2 FORM jpg', '2 FILE ' + secretA,
        '1 OBJE', '2 FORM jpg', '2 FILE ' + secretB,
        '0 @I2@ INDI', '1 NAME Anna /Petrova/',
        '1 OBJE', '2 FORM jpg', '2 FILE ' + secretC]));
    const familioDraft = context.mapGedcomImport(familioInput, project);
    assert.equal(familioDraft.warnings.length, 0);
    assert.equal(familioDraft.remoteAttachments.length, 1);
    assert.equal(familioDraft.remoteAttachments[0].count, 3);
    assert.equal(familioDraft.remoteAttachments[0].kind, 'photo');
    const familioReport = context.gedcomImportReport(familioDraft);
    const familioHtml = context.gedcomImportWarnings(familioReport, { phase: 'final' });
    assert.ok(familioHtml.includes('3 photographs not imported'));
    assert.ok(familioHtml.includes('GeneoGraph cannot download photos from Familio.'));
    assert.ok(familioHtml.includes('OBJE</strong> × 3'));
    assert.ok(familioHtml.includes('FILE</strong> × 3'));
    assert.ok(!familioHtml.includes('Skipped or unsupported GEDCOM data'));
    assert.ok(!familioHtml.includes('CORS'));
    assert.ok(!familioHtml.includes('private-token-1'));

    // 2. Shared remote URL deduplication + unknown file type never called photograph.
    const unknownRemote = 'https://example.invalid/archive/doc-123';
    const sharedUnknown = map(file([
        '0 @I1@ INDI', '1 OBJE @R1@',
        '0 @I2@ INDI', '1 OBJE @R1@',
        '0 @R1@ OBJE', '1 FILE ' + unknownRemote
    ]));
    const sharedHtml = context.gedcomImportWarnings(context.gedcomImportReport(sharedUnknown), { phase: 'preview' });
    assert.ok(sharedHtml.includes('1 online file not imported (2 references)'));
    assert.ok(!sharedHtml.includes('photograph'));
    assert.ok(!sharedHtml.includes('doc-123'));

    // 3. MyHeritage preview reconciliation vs final report + zero warnings for consolidation.
    const mhUrlA = 'https://sites-cf.mhcache.com/one.jpg';
    const mhUrlB = 'https://sites-cf.mhcache.com/two.jpg';
    const mhInput = parse(file(['1 SOUR MYHERITAGE',
        '0 @I1@ INDI', '1 OBJE', '2 FILE ' + mhUrlA,
        '0 @I2@ INDI', '1 OBJE', '2 FILE ' + mhUrlB]));
    const mhRefs = context.gedcomAttachmentReferences(mhInput, true);
    const partialMap = new Map([[mhUrlA, { ...mhRefs.get(mhUrlA), found: true, status: 'readyToImport',
        file: new File([new Uint8Array([1])], 'one.jpg', { type: 'image/jpeg' }),
        photo: { filename: 'one.jpg', src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg', width: 100, height: 100, sizeBytes: 1 } }]]);
    const partialStaged = new Map([[mhUrlA, mhRefs.get(mhUrlA)]]);
    const mhReport = context.gedcomImportReport(context.mapGedcomImport(mhInput, project, partialMap, partialStaged));
    const mhPreviewWithCard = context.gedcomImportWarnings(mhReport, { phase: 'preview', hasOnlineProgress: true });
    assert.ok(!mhPreviewWithCard.includes('1 online photograph'));
    const mhFinalHtml = context.gedcomImportWarnings(mhReport, { phase: 'final' });
    assert.ok(mhFinalHtml.includes('1 online photograph not downloaded'));
    assert.ok(!mhFinalHtml.includes('one.jpg'));

    // 4. Parentage, field value, text dates, custom unknown tag occurrences (bounded at 25), and clean zero-warning state.
    const tagList = Array.from({ length: 27 }, (_, i) => `1 _CUST${i} value-${i}`);
    const complex = map(file([
        '0 @I1@ INDI', '1 SEX X', '1 BIRT', '2 DATE Spring 1892', '1 FAMC @F1@', '2 PEDI customrel', ...tagList,
        '0 @I2@ INDI', '1 NAME Parent /Test/',
        '0 @F1@ FAM', '1 HUSB @I2@', '1 CHIL @I1@'
    ]));
    const complexReport = context.gedcomImportReport(complex);
    const complexHtml = context.gedcomImportWarnings(complexReport, { phase: 'final' });
    assert.ok(complexHtml.includes('1 parentage detail left unasserted'));
    assert.ok(complexHtml.includes('1 unsupported field value skipped'));
    assert.ok(complexHtml.includes('Dates preserved as text'));
    assert.ok(complexHtml.includes('Spring 1892'));
    assert.ok(complexHtml.includes('customrel'));
    assert.ok(complexHtml.includes('27 unsupported GEDCOM tag occurrences skipped'));
    assert.ok(complexHtml.includes('Showing the first 25 tag types.'));
    assert.ok(!classifiedHtml.includes('gedcom-outcome-sample'));

    const cleanReport = context.gedcomImportReport(map(file(['0 @I1@ INDI', '1 NAME Clean /Test/'])));
    assert.equal(context.gedcomImportWarnings(cleanReport, { phase: 'preview' }), '');
    assert.equal(context.gedcomImportWarnings(cleanReport, { phase: 'final' }), '');
    assert.equal(context.gedcomImportCleanNotice(cleanReport), 'Imported without warnings.');
    const attachmentWarnReport = { ...cleanReport, attachments: [{ name: 'missing.jpg', found: false, status: 'notFound' }] };
    assert.ok(context.gedcomImportWarnings(attachmentWarnReport, { phase: 'final' }).includes('missing.jpg'));
    assert.equal(context.gedcomImportCleanNotice(attachmentWarnReport), '');

    // 5. Russian pluralization forms for 1, 3, and 5+.
    const prevLang = context.state.language;
    try
    {
        context.state.language = 'ru';
        assert.equal(context.gedcomCountPhrase(1, 'photographs'), '1 фотография');
        assert.equal(context.gedcomCountPhrase(3, 'photographs'), '3 фотографии');
        assert.equal(context.gedcomCountPhrase(5, 'photographs'), '5 фотографий');
        assert.equal(context.gedcomCountPhrase(21, 'photographs'), '21 фотография');
        // Outcome titles, statuses and error details render from the catalog.
        assert.equal(context.gedcomText('outcomes.skipped', { items: context.gedcomCountPhrase(2, 'conflictingSurnames') }),
            'Пропущено: 2 противоречивые фамилии');
        assert.equal(context.gedcomAttachmentStatusText('notFound'), 'Файл не найден');
        assert.equal(vm.runInContext("gedcomImportErrorDetail(new GedcomImportError('Malformed GEDCOM line.', 7))", context),
            'Некорректная строка GEDCOM. (строка 7)');
    }
    finally
    {
        context.state.language = prevLang;
    }
}

async function verifyImplicitPortrait()
{
    const parsed = parse(file([
        '1 SOUR MYHERITAGE', '0 @I1@ INDI', '1 NAME Sample /Person/',
        '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
        '1 OBJE', '2 FILE original.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 32 32 64 64'
    ]));
    const refs = context.gedcomAttachmentReferences(parsed);
    assert.deepEqual(Array.from(context.gedcomPhotoReferenceOrder(refs).map(([key]) => key)), ['original.jpg', 'portrait.jpg']);
    const makeMatches = () => new Map([...refs].map(([key, reference]) =>
    {
        const side = key === 'portrait.jpg' ? 32 : 96;
        return [key, { ...reference, found: true, status: 'readyToImport',
            file: { name: key, size: 1, side },
            photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                width: side, height: side, sizeBytes: 1 } }];
    }));
    const oldDocument = context.document;
    const oldBitmap = context.createImageBitmap;
    let draw, wrong = false, closed = 0, decodeCalls = 0;
    let pixelMode = 'match';
    const makeStripes = (shift = 0, invert = false) =>
    {
        const data = new Uint8ClampedArray(32 * 32 * 4);
        for (let i = 0; i < data.length; i += 4)
        {
            const shade = ((i / 128 | 0) % 4) * 70;
            const value = invert ? 255 - shade : Math.max(0, Math.min(255, shade + shift));
            data.fill(value, i, i + 3);
            data[i + 3] = 255;
        }
        return data;
    };
    context.createImageBitmap = async target =>
    {
        decodeCalls++;
        if (target.failDecode) throw new Error('Decode failed');
        if (target.mismatchDimensions) return { file: target, width: 10, height: 10, close() { closed++; } };
        const fallbackSide = target.name?.includes('crop') ? 40 : target.name?.includes('orig') ? 80 : 96;
        return { file: target, width: target.width || target.side || fallbackSide,
            height: target.height || target.side || fallbackSide, close() { closed++; } };
    };
    context.document = { createElement: () => ({ getContext: () => ({
        clearRect() {},
        drawImage(image, ...args) { draw = { image, args }; },
        getImageData()
        {
            const name = draw.image.file.name;
            if (name === 'original.jpg' && !wrong && pixelMode !== 'flat' && !draw.image.file.recovery) assert.deepEqual(draw.args.slice(0, 4), [32, 32, 32, 32]);
            if (draw.image.file.recovery && draw.args.slice(0, 4).join(',') !== '30,30,40,40') return { data: makeStripes(0, true) };
            if (draw.image.file.mode === 'wrong' || name?.includes('wrong') || (name === 'original.jpg' && wrong))
                return { data: makeStripes(0, true) };
            if (draw.image.file.mode === 'near')
                return { data: makeStripes(2, false) };
            if (pixelMode === 'flat')
                return { data: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
            return { data: makeStripes(0, false) };
        }
    }) }) };
    try
    {
        // 1. Exact match + fallback on wrong candidate + phase notification.
        const phases = [];
        const matches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(refs, matches, () => true, { onPhase: phase => phases.push(phase) });
        assert.equal(matches.get('portrait.jpg').status, 'consolidatedPortrait');
        assert.ok(matches.get('portrait.jpg').fallback?.file);
        assert.deepEqual(phases, ['Verifying portrait matches…']);
        const mapped = context.mapGedcomImport(parsed, project, matches, refs);
        assert.deepEqual(Array.from(mapped.errors), []);
        assert.equal(mapped.records.media.length, 1);
        assert.equal(mapped.records.people[0].primaryPhotoId, mapped.records.media[0].id);
        assert.equal(mapped.records.media[0].personRegions[mapped.records.people[0].id].x, 1 / 3);
        assert.equal(closed, 2);

        wrong = true;
        const fallback = makeMatches();
        await context.gedcomVerifyImplicitPortraits(refs, fallback, () => true);
        assert.equal(fallback.get('portrait.jpg').status, 'readyToImport');
        assert.equal(context.mapGedcomImport(parsed, project, fallback, refs).records.media.length, 2);
        wrong = false;

        // Geometry recovery: source coordinates are in a larger pixel space.
        const recoveryParsed = parse(file([
            '1 SOUR MYHERITAGE', '0 @I1@ INDI', '1 NAME Sample /Test/',
            '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE original.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 40 40 90 90'
        ]));
        const recoveryRefs = context.gedcomAttachmentReferences(recoveryParsed);
        const recoveredMatches = makeMatches();
        for (const [key, entry] of recoveredMatches)
        {
            Object.assign(entry, recoveryRefs.get(key));
            if (key === 'original.jpg')
            {
                entry.file.side = 80;
                entry.file.recovery = true;
                entry.photo.width = entry.photo.height = 80;
            }
        }
        await context.gedcomVerifyImplicitPortraits(recoveryRefs, recoveredMatches, () => true);
        const verified = recoveredMatches.get('portrait.jpg');
        assert.equal(verified.status, 'consolidatedPortrait');
        assert.equal(verified.verifiedPortrait.recoveredPosition, '30 30 70 70');
        assert.equal(context.gedcomAttachmentUsage(recoveredMatches).count, 2, 'Fallback bytes remain reserved');
        const recoveredDraft = context.mapGedcomImport(recoveryParsed, project, recoveredMatches, recoveryRefs);
        assert.deepEqual(Array.from(recoveredDraft.errors), []);
        assert.equal(recoveredDraft.records.media.length, 1);
        assert.equal(recoveredDraft.records.media[0].personRegions[recoveredDraft.records.people[0].id].x, 30 / 80);
        const recoveryReport = recoveredDraft.attachmentReport.find(item => item.status === 'consolidatedPortrait');
        assert.equal(recoveryReport.positionRecovery.recorded, '40 40 90 90');
        assert.equal(recoveryReport.positionRecovery.verified, '30 30 70 70');

        // 2. >32 eligible pairs must all be reached without truncation (40th pair consolidates).
        const batchLines = ['1 SOUR MYHERITAGE'];
        for (let i = 1; i <= 40; i++)
        {
            batchLines.push(`0 @I${i}@ INDI`, `1 NAME Person${i} /Test/`,
                '1 OBJE', `2 FILE crop-${i}.jpg`, `2 _PHOTO_RIN C${i}`, '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
                '1 OBJE', `2 FILE orig-${i}.jpg`, `2 _PHOTO_RIN P${i}`, '2 _POSITION 10 10 50 50');
        }
        const batchParsed = parse(file(batchLines));
        const batchRefs = context.gedcomAttachmentReferences(batchParsed);
        const batchMatches = new Map([...batchRefs].map(([key, ref]) =>
        {
            const side = key.startsWith('crop-') ? 40 : 120;
            return [key, { ...ref, found: true, status: 'readyToImport',
                file: { name: key, size: 1, side },
                photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                    width: side, height: side, sizeBytes: 1 } }];
        }));
        await context.gedcomVerifyImplicitPortraits(batchRefs, batchMatches, () => true);
        for (let i = 1; i <= 40; i++)
            assert.equal(batchMatches.get(`crop-${i}.jpg`).status, 'consolidatedPortrait');

        // 3. Shared group original for two people + unrelated photo intact.
        const sharedParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME Alice /Test/',
            '1 OBJE', '2 FILE a-crop.jpg', '2 _PHOTO_RIN CA', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE group.jpg', '2 _PHOTO_RIN PG', '2 _POSITION 10 10 50 50',
            '1 OBJE', '2 FILE solo.jpg', '2 _PHOTO_RIN PS',
            '0 @I2@ INDI', '1 NAME Bob /Test/',
            '1 OBJE', '2 FILE b-crop.jpg', '2 _PHOTO_RIN CB', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE group.jpg', '2 _PHOTO_RIN PG', '2 _POSITION 60 10 100 50'
        ]));
        const sharedRefs = context.gedcomAttachmentReferences(sharedParsed);
        const sharedMatches = new Map([...sharedRefs].map(([key, ref]) =>
        {
            const width = key === 'group.jpg' ? 120 : 40;
            const height = key === 'group.jpg' ? 80 : 40;
            return [key, { ...ref, found: true, status: 'readyToImport',
                file: { name: key, size: 1, width, height },
                photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                    width, height, sizeBytes: 1 } }];
        }));
        await context.gedcomVerifyImplicitPortraits(sharedRefs, sharedMatches, () => true);
        assert.equal(sharedMatches.get('a-crop.jpg').status, 'consolidatedPortrait');
        assert.equal(sharedMatches.get('b-crop.jpg').status, 'consolidatedPortrait');
        const sharedMapped = context.mapGedcomImport(sharedParsed, project, sharedMatches, sharedRefs);
        assert.equal(sharedMapped.records.media.length, 2); // group.jpg + solo.jpg
        const groupMedia = sharedMapped.records.media.find(m => m.filename === 'group.jpg');
        assert.equal(sharedMapped.records.people[0].primaryPhotoId, groupMedia.id);
        assert.equal(sharedMapped.records.people[1].primaryPhotoId, groupMedia.id);
        assert.ok(groupMedia.personRegions[sharedMapped.records.people[0].id]);
        assert.ok(groupMedia.personRegions[sharedMapped.records.people[1].id]);
        assert.notDeepEqual(groupMedia.personRegions[sharedMapped.records.people[0].id],
            groupMedia.personRegions[sharedMapped.records.people[1].id]);

        // 4. Multiple candidates: clear winner vs ambiguous near-match vs conflicting _POSITION.
        const multiParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME Multi /Test/',
            '1 OBJE', '2 FILE c1.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE cand-good.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 0 0 40 40',
            '1 OBJE', '2 FILE cand-bad.jpg', '2 _PHOTO_RIN P2', '2 _POSITION 0 0 40 40',
            '1 OBJE', '2 FILE cand-conflict.jpg', '2 _PHOTO_RIN P3', '2 _POSITION 0 0 40 40',
            '1 OBJE', '2 FILE cand-conflict.jpg', '2 _PHOTO_RIN P3', '2 _POSITION 5 5 45 45'
        ]));
        const multiRefs = context.gedcomAttachmentReferences(multiParsed);
        const makeMulti = (badMode = 'wrong') => new Map([...multiRefs].map(([key, ref]) =>
            [key, { ...ref, found: true, status: 'readyToImport',
                file: { name: key, size: 1, side: 80, mode: key === 'cand-bad.jpg' ? badMode : 'match' },
                photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                    width: 80, height: 80, sizeBytes: 1 } }]));
        const multiGood = makeMulti('wrong');
        await context.gedcomVerifyImplicitPortraits(multiRefs, multiGood, () => true);
        assert.equal(multiGood.get('c1.jpg').status, 'consolidatedPortrait');
        assert.equal(multiGood.get('c1.jpg').verifiedPortrait.parentKey, 'cand-good.jpg');

        const multiAmbiguous = makeMulti('near');
        await context.gedcomVerifyImplicitPortraits(multiRefs, multiAmbiguous, () => true);
        assert.equal(multiAmbiguous.get('c1.jpg').status, 'readyToImport');

        // 5. Pixel cap (>25 MP rejected, 4032x3024 accepted), unstaged vs decode-failed sibling,
        // non-MyHeritage & explicit conflict unchanged.
        const phoneMatches = makeMatches();
        phoneMatches.get('original.jpg').file.width = 4032;
        phoneMatches.get('original.jpg').file.height = 3024;
        phoneMatches.get('original.jpg').photo.width = 4032;
        phoneMatches.get('original.jpg').photo.height = 3024;
        await context.gedcomVerifyImplicitPortraits(refs, phoneMatches, () => true);
        assert.equal(phoneMatches.get('portrait.jpg').status, 'consolidatedPortrait');

        const hugeMatches = makeMatches();
        hugeMatches.get('original.jpg').file.width = 5001;
        hugeMatches.get('original.jpg').file.height = 5000;
        hugeMatches.get('original.jpg').photo.width = 5001;
        hugeMatches.get('original.jpg').photo.height = 5000;
        await context.gedcomVerifyImplicitPortraits(refs, hugeMatches, () => true);
        assert.equal(hugeMatches.get('portrait.jpg').status, 'readyToImport');

        const sibParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME Sibling /Test/',
            '1 OBJE', '2 FILE crop.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE orig-a.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 0 0 40 40',
            '1 OBJE', '2 FILE orig-b.jpg', '2 _PHOTO_RIN P2', '2 _POSITION 0 0 40 40'
        ]));
        const sibRefs = context.gedcomAttachmentReferences(sibParsed);
        const sibUnstaged = new Map(['crop.jpg', 'orig-a.jpg'].map(key => [key, {
            ...sibRefs.get(key), found: true, status: 'readyToImport',
            file: { name: key, size: 1, side: 80 },
            photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg', width: 80, height: 80, sizeBytes: 1 }
        }]));
        await context.gedcomVerifyImplicitPortraits(sibRefs, sibUnstaged, () => true);
        assert.equal(sibUnstaged.get('crop.jpg').status, 'consolidatedPortrait');

        const sibDecodeFail = new Map(['crop.jpg', 'orig-a.jpg', 'orig-b.jpg'].map(key => [key, {
            ...sibRefs.get(key), found: true, status: 'readyToImport',
            file: { name: key, size: 1, side: 80, mismatchDimensions: key === 'orig-b.jpg' },
            photo: { filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg', width: 80, height: 80, sizeBytes: 1 }
        }]));
        await context.gedcomVerifyImplicitPortraits(sibRefs, sibDecodeFail, () => true);
        assert.equal(sibDecodeFail.get('crop.jpg').status, 'readyToImport');

        const otherParsed = parse(file([
            '1 SOUR OTHER_APP',
            '0 @I1@ INDI', '1 NAME Other /Test/',
            '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE original.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 0 0 40 40'
        ]));
        const otherRefs = context.gedcomAttachmentReferences(otherParsed);
        const otherMatches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(otherRefs, otherMatches, () => true);
        assert.equal(otherMatches.get('portrait.jpg').status, 'readyToImport');

        // 5b. Invalid/out-of-range _POSITION, low-detail crop, and event-linked attachment retain fallback.
        const badPosParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME BadPos /Test/',
            '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE original.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 32 32 200 200'
        ]));
        const badPosRefs = context.gedcomAttachmentReferences(badPosParsed);
        const badPosMatches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(badPosRefs, badPosMatches, () => true);
        assert.equal(badPosMatches.get('portrait.jpg').status, 'readyToImport');

        pixelMode = 'flat';
        const flatMatches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(refs, flatMatches, () => true);
        assert.equal(flatMatches.get('portrait.jpg').status, 'readyToImport');
        pixelMode = 'match';

        const evtParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME Event /Test/',
            '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 BIRT', '2 OBJE', '3 FILE original.jpg', '3 _PHOTO_RIN P1', '3 _POSITION 32 32 64 64'
        ]));
        const evtRefs = context.gedcomAttachmentReferences(evtParsed);
        const evtMatches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(evtRefs, evtMatches, () => true);
        assert.equal(evtMatches.get('portrait.jpg').status, 'readyToImport');

        const explicitConflictParsed = parse(file([
            '1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 NAME Explicit /Conflict/',
            '1 OBJE', '2 FILE portrait.jpg', '2 _PHOTO_RIN C1', '2 _CUTOUT Y', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
            '1 OBJE', '2 FILE original.jpg', '2 _PHOTO_RIN P1', '2 _POSITION 32 32 64 64'
        ]));
        const expRefs = context.gedcomAttachmentReferences(explicitConflictParsed);
        const expMatches = makeMatches();
        await context.gedcomVerifyImplicitPortraits(expRefs, expMatches, () => true);
        assert.equal(expMatches.get('portrait.jpg').status, 'readyToImport');

        // 6. Stop/resume/retry: cache unchanged negative checks, consolidate when original appears,
        // and preserve fallback portrait if verified original ceases to be usable.
        const previousFetch = context.fetch;
        const previousDraft = context.createPhotoUploadDraft;
        try
        {
            const base = 'https://sites-cf.mhcache.com/';
            const cropUrl = base + 'crop.jpg';
            const wrongOrigUrl = base + 'wrong-orig.jpg';
            const origUrl = base + 'orig.jpg';
            const onlineParsed = parse(file([
                '1 SOUR MYHERITAGE',
                '0 @I1@ INDI', '1 NAME Online /Test/',
                '1 OBJE', '2 FILE ' + cropUrl, '2 _PHOTO_RIN C1', '2 _PRIM_CUTOUT Y', '2 _PERSONALPHOTO Y',
                '1 OBJE', '2 FILE ' + wrongOrigUrl, '2 _PHOTO_RIN P1', '2 _POSITION 0 0 40 40',
                '1 OBJE', '2 FILE ' + origUrl, '2 _PHOTO_RIN P2', '2 _POSITION 0 0 40 40'
            ]));
            const onlineRefs = context.gedcomAttachmentReferences(onlineParsed, true);
            context.createPhotoUploadDraft = async entryFile =>
            {
                const side = entryFile.name.includes('crop') ? 40 : 80;
                return { filename: entryFile.name, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                    width: side, height: side, sizeBytes: entryFile.size || 1 };
            };
            let origAvailable = false;
            context.fetch = async url => url === origUrl && !origAvailable
                ? new Response(null, { status: 404 })
                : new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
            decodeCalls = 0;
            const run1 = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {});
            assert.equal(run1.get(cropUrl).status, 'readyToImport');
            assert.equal(run1.get(wrongOrigUrl).status, 'readyToImport');
            assert.equal(run1.get(origUrl).status, 'downloadFailed');
            assert.equal(decodeCalls, 3);

            // Retry with still-missing second original must skip redundant decoding of checked negative crop.
            decodeCalls = 0;
            const run2 = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {}, run1);
            assert.equal(decodeCalls, 0);
            assert.equal(run2.get(cropUrl).status, 'readyToImport');

            // Retry once matching original becomes available consolidates crop.
            origAvailable = true;
            const run3 = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {}, run2);
            assert.equal(run3.get(cropUrl).status, 'consolidatedPortrait');
            assert.equal(run3.get(cropUrl).verifiedPortrait.parentKey, origUrl);
            assert.ok(run3.get(cropUrl).fallback?.file);

            // If verified original becomes unavailable on resume or before mapping, restore fallback portrait.
            origAvailable = false;
            const brokenOrig = new Map(run3);
            brokenOrig.delete(origUrl);
            const resumedFallback = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {}, brokenOrig);
            assert.equal(resumedFallback.get(cropUrl).status, 'readyToImport');

            const mappedFallback = context.mapGedcomImport(onlineParsed, project, brokenOrig, onlineRefs);
            assert.equal(mappedFallback.records.media.length, 2);
            assert.equal(mappedFallback.attachmentReport.find(item => item.name === 'crop.jpg').status, 'fallbackPortrait');
        }
        finally
        {
            context.fetch = previousFetch;
            context.createPhotoUploadDraft = previousDraft;
        }
    }
    finally
    {
        context.document = oldDocument;
        context.createImageBitmap = oldBitmap;
    }
}

// MyHeritage shows the inline notes written directly on a person as
// Biography (#1060): they join, in file order, an empty line apart. Shared,
// family, event, fact and physical description notes stay Notes.
function verifyMyHeritageBiographies()
{
    const link = 'https://www.archive.example.org/rec?id=42#p2';
    const draft = map(file([
        '1 SOUR MYHERITAGE',
        '0 @I1@ INDI', '1 NAME Ada /Test/',
        '1 NOTE Lived in Pawford', '2 CONT and kept bees.',
        '1 NOTE <p>Kept <b>bees</b> for ' + link + '</p><ul><li>Honey</li></ul>',
        '1 NOTE   ',
        '1 NOTE @N1@',
        '1 DSCR <DSCR><EYES>Gray</EYES></DSCR>',
        '1 BIRT', '2 DATE 1900', '2 NOTE Born at home',
        '1 OCCU Beekeeper', '2 NOTE Fact note',
        '1 FAMS @F1@',
        '0 @I2@ INDI', '1 NAME Bob /Test/', '1 NOTE Only note', '1 FAMS @F1@',
        '0 @I3@ INDI', '1 NAME Cy /Test/', '1 NOTE @N1@',
        '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 NOTE Family note',
        '0 @N1@ NOTE Shared note'
    ]));
    assert.deepEqual(Array.from(draft.errors), []);
    assert.equal(draft.warnings.length, 0);
    const [ada, bob, cy] = draft.records.people;
    const ops = Array.from(ada.profile.biography.bodyDelta.ops, op => ({ ...op }));
    assert.equal(ada.profile.biography.body, 'Lived in Pawford\nand kept bees.\n\nKept bees for ' + link + '\nHoney');
    assert.equal(ops.map(op => op.insert).join(''), ada.profile.biography.body + '\n');
    assert.ok(ops.some(op => op.insert === ' bees' && op.attributes?.bold), 'formatting is kept');
    assert.ok(ops.some(op => op.insert === link && op.attributes?.link === link), 'addresses become links');
    assert.ok(ops.some(op => op.insert === '\n' && op.attributes?.list === 'bullet'), 'lists are kept');
    assert.equal(ada.profile.biography.updatedAt, project.createdAt);
    assert.deepEqual({ ...bob.profile.biography, bodyDelta: null }, { body: 'Only note', bodyDelta: null, updatedAt: project.createdAt });
    assert.deepEqual(Array.from(bob.profile.biography.bodyDelta.ops, op => ({ ...op })), [{ insert: 'Only note\n' }]);
    assert.ok(!cy.profile.biography, 'a shared note stays a Note');
    const notesFor = person => Array.from(draft.records.notes.filter(note => note.linkedPersonIds.includes(person.id)), note => note.body).sort();
    assert.deepEqual(notesFor(ada), ['Born at home', 'Eyes: Gray', 'Family note', 'Shared note']);
    assert.equal(ada.attributes[0].notes, 'Fact note');
    assert.deepEqual(notesFor(bob), ['Family note']);
    assert.deepEqual(notesFor(cy), ['Shared note']);
    assert.equal(draft.records.notes.length, 4);
    assert.deepEqual(JSON.parse(JSON.stringify(context.validateProjectDraft(draft.project, draft.records))), []);

    // Other exporters keep every inline person note as a Note.
    const other = map(file(['0 @I1@ INDI', '1 NAME Ada /Test/', '1 NOTE First', '1 NOTE Second']));
    assert.ok(!other.records.people[0].profile.biography);
    assert.deepEqual(Array.from(other.records.notes, note => note.body), ['First', 'Second']);
}

function verifyNotesStayNotes()
{
    for (const exporterLines of [
        ['1 SOUR AgelongTree'],
        ['1 SOUR FAMILIO'],
        ['1 SOUR OTHER_EXPORTER'],
        []
    ])
    {
        const draft = map(file([
            ...exporterLines,
            '0 @I1@ INDI', '1 NAME Ada /Test/',
            '1 NOTE   https://www.archive.example.org/rec', '2 CONC ?id=42#p2  ',
            '1 NOTE Lived in Pawford', '1 NOTE <p>Kept <b>bees</b></p>',
            '1 BIRT', '2 DATE 1900', '2 PLAC Pawford, England',
            '3 NOTE https://gazetteer.example.org/pawford',
            '2 NOTE @N1@',
            '0 @I2@ INDI', '1 NAME Bob /Test/',
            '1 NOTE https://www.archive.example.org/rec?id=42#p2',
            '1 DEAT', '2 DATE 1970', '2 PLAC pawford, england',
            '1 NOTE @N1@',
            '0 @N1@ NOTE https://shared.example.org/tree/item'
        ]));
        assert.deepEqual(Array.from(draft.errors), []);
        assert.equal(draft.warnings.length, 0);
        assert.equal(draft.records.sources.length, 0, 'a link in a note never becomes a source');
        const [ada, bob] = draft.records.people;
        assert.ok(!ada.profile.biography && !bob.profile.biography, 'notes never fill the biography');
        const notesFor = person => draft.records.notes.filter(note => note.linkedPersonIds.includes(person.id)).map(note => note.body);
        const link = 'https://www.archive.example.org/rec?id=42#p2';
        const shared = 'https://shared.example.org/tree/item';
        assert.deepEqual(Array.from(notesFor(ada), body => body.trim()).sort(), [link, shared, 'Kept bees', 'Lived in Pawford'].sort());
        assert.deepEqual(Array.from(notesFor(bob), body => body.trim()).sort(), [link, shared].sort());
        const sharedNote = draft.records.notes.find(note => note.body === shared);
        assert.equal(sharedNote.linkedEventIds.length, 1);
        const placeNote = draft.records.notes.find(note => note.body === 'https://gazetteer.example.org/pawford');
        assert.deepEqual(Array.from(placeNote.linkedPlaceIds), [draft.records.places[0].id]);
        assert.equal(draft.records.notes.length, 6);
        const linkNote = draft.records.notes.find(note => note.body.trim() === link);
        assert.ok(linkNote.bodyDelta.ops.some(op => op.insert === link && op.attributes.link === link), 'addresses become links');
        assert.equal(linkNote.bodyDelta.ops.map(op => op.insert).join(''), linkNote.body + '\n');
        assert.equal(draft.records.notes.find(note => note.body.trim() === 'Lived in Pawford').bodyDelta, null);
    }
    verifyMyHeritageBiographies();

    const mixed = map(file([
        '1 SOUR FAMILIO',
        '0 @S1@ SOUR', '1 TITL Formal Source', '1 NOTE https://source-note.example.org/a',
        '0 @I1@ INDI', '1 NAME Mixed /Cases/',
        '1 NOTE https://www.archive.example.org/doc',
        '1 SOUR @S1@', '2 PAGE https://www.archive.example.org/doc',
        '2 NOTE https://citation-note.example.org/b',
        '1 NOTE javascript:alert(1)',
        '1 NOTE ftp://files.example.org/pub',
        '1 NOTE https://user:pass@example.org/secret',
        '1 NOTE https://localhost/local',
        '1 NOTE https://a.example.org https://b.example.org',
        '1 NOTE See https://mixed.example.org/page',
        '1 NOTE <b>https://bold.example.org</b>',
        '1 NOTE <a href="https://href.example.org">Archive Label</a>',
        '1 NOTE https://with-child.example.org/a', '2 _EXTRA child-data',
        '1 NOTE @N_SHARED_CHILD@', '2 _LINKCHILD pointer-child',
        '1 EDUC Academy', '2 NOTE https://fact.example.org/edu',
        '1 BIRT', '2 PLAC Village', '3 NOTE https://familio.org/settlements/12345678-1234-1234-1234-123456789abc',
        '0 @N_SHARED_CHILD@ NOTE https://pointer-child.example.org/x',
        '0 @N_UNLINKED@ NOTE https://unlinked.example.org/unused'
    ]));
    assert.deepEqual(Array.from(mixed.errors), []);
    const urlSources = mixed.records.sources.filter(s => s.url === 'https://www.archive.example.org/doc');
    assert.deepEqual(Array.from(urlSources, s => s.title), ['Formal Source']);
    assert.ok(!mixed.records.sources.some(s => s.url.includes('familio.org/settlements/')));
    assert.ok(!mixed.records.sources.some(s => s.url.includes('unlinked.example.org')));
    assert.equal(mixed.records.events.find(e => e.type === 'education').notes, 'https://fact.example.org/edu');

    const retainedBodies = mixed.records.notes.map(n => n.body);
    assert.ok(retainedBodies.some(b => b.includes('javascript:alert(1)')));
    assert.ok(retainedBodies.some(b => b.includes('ftp://files.example.org/pub')));
    assert.ok(retainedBodies.some(b => b.includes('user:pass@example.org')));
    assert.ok(retainedBodies.some(b => b.includes('https://localhost/local')));
    assert.ok(retainedBodies.some(b => b.includes('b.example.org')));
    assert.ok(retainedBodies.some(b => b.includes('See https://mixed.example.org/page')));
    assert.ok(retainedBodies.some(b => b.includes('bold.example.org')));
    assert.ok(retainedBodies.some(b => b.includes('Archive Label')));
    assert.ok(retainedBodies.some(b => b.includes('with-child.example.org')));
    assert.ok(retainedBodies.some(b => b.includes('pointer-child.example.org')));
    assert.ok(retainedBodies.some(b => b.includes('source-note.example.org')));
    assert.ok(retainedBodies.some(b => b.includes('citation-note.example.org')));
    assert.ok(retainedBodies.some(b => b === 'https://www.archive.example.org/doc'));
    assert.equal(mixed.records.noteCollections.length, 1);
    assert.equal(mixed.records.noteCollections[0].name, 'Imported');
}

function verifyUmbrella575Fixes()
{
    // #576: Ancestry _FREL / _MREL parent-specific parentage qualifiers
    const ancestryParentage = map(file([
        '1 SOUR Ancestry.com Family Trees',
        '0 @I1@ INDI', '1 NAME Father /Sample/', '1 SEX M',
        '0 @I2@ INDI', '1 NAME Mother /Sample/', '1 SEX F',
        '0 @I3@ INDI', '1 NAME ChildA /Sample/',
        '0 @I4@ INDI', '1 NAME ChildB /Sample/',
        '0 @I5@ INDI', '1 NAME ChildC /Sample/',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
        '1 CHIL @I3@', '2 _FREL adopted', '2 _MREL adopted',
        '1 CHIL @I4@', '2 _FREL foster',
        '0 @F2@ FAM', '1 WIFE @I2@',
        '1 CHIL @I5@', '2 _MREL adopted'
    ]));
    assert.deepEqual(Array.from(ancestryParentage.errors), []);
    assert.equal(ancestryParentage.warnings.length, 0);
    const [pFather, pMother, pChildA, pChildB, pChildC] = ancestryParentage.records.people;
    const [famBoth, famSingleMother] = ancestryParentage.records.families;
    assert.equal(famBoth.parentChildTypes[`${pFather.id}|${pChildA.id}`], 'Adoptive');
    assert.equal(famBoth.parentChildTypes[`${pMother.id}|${pChildA.id}`], 'Adoptive');
    assert.equal(famBoth.parentChildTypes[`${pFather.id}|${pChildB.id}`], 'Foster');
    assert.equal(famBoth.parentChildTypes[`${pMother.id}|${pChildB.id}`], 'Biological');
    assert.equal(famSingleMother.parentChildTypes[`${pMother.id}|${pChildC.id}`], 'Adoptive');

    // _FREL/_MREL supported values (natural, birth, biological, step, guardian)
    const allQualifiers = map(file([
        '0 @I1@ INDI', '0 @I2@ INDI',
        '0 @I3@ INDI', '0 @I4@ INDI', '0 @I5@ INDI',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
        '1 CHIL @I3@', '2 _FREL natural', '2 _MREL step',
        '1 CHIL @I4@', '2 _FREL birth', '2 _MREL guardian',
        '1 CHIL @I5@', '2 _FREL biological'
    ]));
    assert.deepEqual(Array.from(allQualifiers.errors), []);
    assert.equal(allQualifiers.warnings.length, 0);
    const qPeople = allQualifiers.records.people;
    const qFam = allQualifiers.records.families[0];
    assert.equal(qFam.parentChildTypes[`${qPeople[0].id}|${qPeople[2].id}`], 'Biological');
    assert.equal(qFam.parentChildTypes[`${qPeople[1].id}|${qPeople[2].id}`], 'Step');
    assert.equal(qFam.parentChildTypes[`${qPeople[0].id}|${qPeople[3].id}`], 'Biological');
    assert.equal(qFam.parentChildTypes[`${qPeople[1].id}|${qPeople[3].id}`], 'Guardian');
    assert.equal(qFam.parentChildTypes[`${qPeople[0].id}|${qPeople[4].id}`], 'Biological');

    // #576 conflict, unsupported, duplicate, and missing-role handling
    const conflictingParentage = map(file([
        '0 @I1@ INDI', '0 @I2@ INDI',
        '0 @I3@ INDI', '1 FAMC @F1@', '2 PEDI birth',
        '0 @I4@ INDI',
        '0 @I5@ INDI',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
        '1 CHIL @I3@', '2 _FREL adopted', '2 _MREL natural',
        '1 CHIL @I4@', '2 _FREL custom_value', '2 _MREL adopted',
        '1 CHIL @I5@', '2 _FREL natural', '2 _FREL adopted',
        '0 @F2@ FAM', '1 WIFE @I2@', '1 CHIL @I4@', '2 _FREL adopted'
    ]));
    assert.deepEqual(Array.from(conflictingParentage.errors), []);
    const cPeople = conflictingParentage.records.people;
    const [cFam1, cFam2] = conflictingParentage.records.families;
    assert.equal(cFam1.parentChildTypes[`${cPeople[0].id}|${cPeople[2].id}`], undefined);
    assert.equal(cFam1.parentChildTypes[`${cPeople[1].id}|${cPeople[2].id}`], 'Biological');
    assert.equal(cFam1.parentChildTypes[`${cPeople[0].id}|${cPeople[3].id}`], undefined);
    assert.equal(cFam1.parentChildTypes[`${cPeople[1].id}|${cPeople[3].id}`], 'Adoptive');
    assert.equal(cFam1.parentChildTypes[`${cPeople[0].id}|${cPeople[4].id}`], undefined);
    assert.equal(cFam1.parentChildTypes[`${cPeople[1].id}|${cPeople[4].id}`], 'Biological');
    // Missing explicit HUSB never copies _FREL to WIFE
    assert.equal(cFam2.parentChildTypes[`${cPeople[1].id}|${cPeople[3].id}`], 'Biological');
    assert.ok(conflictingParentage.warnings.some(item => item.tag === '_FREL' && item.count >= 4));
    const parentageReport = context.gedcomImportReport(conflictingParentage);
    const parentageHtml = context.gedcomImportWarnings(parentageReport, { phase: 'final' });
    assert.ok(parentageHtml.includes('parentage details left unasserted'));

    // #577: Ancestry source citations (PAGE + DATA/WWW) and independent _WLNK web links
    const ancestrySources = map(file([
        '1 SOUR Ancestry.com Family Trees',
        '0 @S1@ SOUR', '1 TITL 123',
        '0 @S2@ SOUR', '1 TITL Url Only Citation',
        '0 @I1@ INDI', '1 NAME Ancestor /Sample/',
        '1 NOTE 123',
        '1 _WLNK', '2 TITL 321', '2 NOTE https://example.test/shared',
        '1 _WLNK', '2 TITL Second Web Link', '2 WWW https://example.test/shared',
        '1 _WLNK', '2 TITL Url Child Variant', '2 URL https://example.test/other',
        '1 _WLNK', '2 TITL Direct Value Variant',
        '1 _WLNK https://example.test/direct',
        '1 _WLNK', '2 TITL Broken Web Link', '2 NOTE javascript:alert(1)',
        '1 SOUR @S1@', '2 PAGE 123', '2 DATA', '3 WWW https://example.test/shared',
        '1 SOUR @S1@', '2 PAGE Second detail', '2 DATA', '3 WWW https://example.test/second',
        '1 SOUR @S2@', '2 DATA', '3 WWW https://example.test/shared'
    ]));
    assert.deepEqual(Array.from(ancestrySources.errors), []);
    const aSources = ancestrySources.records.sources;
    const sharedCitation = aSources.find(s => s.title === '123' && s.url === 'https://example.test/shared');
    const secondCitation = aSources.find(s => s.title === '123' && s.url === 'https://example.test/second');
    const urlOnlyCitation = aSources.find(s => s.title === 'Url Only Citation');
    const wlnk321 = aSources.find(s => s.title === '321');
    const wlnkSecond = aSources.find(s => s.title === 'Second Web Link');
    const wlnkUrlChild = aSources.find(s => s.title === 'Url Child Variant');
    const wlnkDirect = aSources.find(s => s.url === 'https://example.test/direct');
    assert.ok(sharedCitation && secondCitation && urlOnlyCitation && wlnk321 && wlnkSecond && wlnkUrlChild && wlnkDirect);
    assert.equal(sharedCitation.notes, 'Page or reference: 123');
    assert.equal(sharedCitation.category, 'online');
    assert.equal(secondCitation.notes, 'Page or reference: Second detail');
    assert.equal(urlOnlyCitation.url, 'https://example.test/shared');
    assert.equal(urlOnlyCitation.category, 'online');
    assert.equal(wlnk321.url, 'https://example.test/shared');
    assert.equal(wlnk321.notes, '');
    assert.equal(wlnk321.category, 'online');
    assert.equal(wlnkSecond.url, 'https://example.test/shared');
    assert.notEqual(wlnk321.id, sharedCitation.id);
    assert.notEqual(wlnk321.id, wlnkSecond.id);
    assert.equal(wlnkUrlChild.url, 'https://example.test/other');
    assert.equal(ancestrySources.records.notes.length, 1);
    assert.equal(ancestrySources.records.notes[0].body, '123');
    const personId = ancestrySources.records.people[0].id;
    for (const src of [sharedCitation, secondCitation, urlOnlyCitation, wlnk321, wlnkSecond, wlnkUrlChild, wlnkDirect])
    {
        assert.ok(ancestrySources.records.sourceLinks.some(link =>
            link.sourceId === src.id && link.targetType === 'person' && link.targetId === personId));
    }
    assert.ok(ancestrySources.warnings.some(item => item.tag === '_WLNK' && item.kind === 'skipped'));
    assert.ok(!ancestrySources.warnings.some(item => item.tag === 'WWW' || item.tag === 'DATA'));

    // #577 follow-up: Ambiguous/invalid citation URL never substitutes valid source-definition URL
    const citationUrlFallback = map(file([
        '0 @S1@ SOUR', '1 TITL Source With Def Url', '1 WWW https://example.test/source-def',
        '0 @S2@ SOUR', '1 TITL Mixed Def Www', '1 WWW https://example.test/def-ok', '1 WWW htp://bad.example',
        '0 @I1@ INDI', '1 NAME Cite /Fallback/',
        '1 SOUR @S1@', '2 PAGE Chapter 2',
        '1 SOUR @S1@', '2 PAGE https://example.test/cite-a', '2 DATA', '3 WWW https://example.test/cite-b',
        '1 SOUR @S1@', '2 PAGE Item 3', '2 DATA', '3 WWW javascript:alert(1)',
        '1 SOUR @S1@', '2 PAGE https://example.test/valid', '2 DATA', '3 WWW not-a-valid-url',
        '1 SOUR @S1@', '2 DATA', '3 WWW https://example.test/valid-only', '3 WWW example.test/no-scheme',
        '1 SOUR @S2@', '2 PAGE Def Note'
    ]));
    assert.deepEqual(Array.from(citationUrlFallback.errors), []);
    const cSources = citationUrlFallback.records.sources;
    const defFallback = cSources.find(s => s.notes.includes('Chapter 2'));
    const competingCite = cSources.find(s => s.notes.includes('https://example.test/cite-a'));
    const invalidCite = cSources.find(s => s.notes.includes('Item 3'));
    const mixedPageAndBadWww = cSources.find(s => s.notes.includes('https://example.test/valid\n'));
    const mixedGoodAndBadWww = cSources.find(s => s.notes.includes('https://example.test/valid-only'));
    const mixedDefSource = cSources.find(s => s.title === 'Mixed Def Www');
    assert.ok(defFallback && competingCite && invalidCite && mixedPageAndBadWww && mixedGoodAndBadWww && mixedDefSource);
    assert.equal(defFallback.url, 'https://example.test/source-def');
    assert.equal(competingCite.url, '');
    assert.ok(competingCite.notes.includes('https://example.test/cite-a'));
    assert.ok(competingCite.notes.includes('https://example.test/cite-b'));
    assert.ok(competingCite.notes.includes('https://example.test/source-def'));
    assert.equal(invalidCite.url, '');
    assert.ok(invalidCite.notes.includes('javascript:alert(1)'));
    assert.ok(invalidCite.notes.includes('https://example.test/source-def'));
    assert.equal(mixedPageAndBadWww.url, '');
    assert.ok(mixedPageAndBadWww.notes.includes('https://example.test/valid'));
    assert.ok(mixedPageAndBadWww.notes.includes('not-a-valid-url'));
    assert.ok(mixedPageAndBadWww.notes.includes('https://example.test/source-def'));
    assert.equal(mixedGoodAndBadWww.url, '');
    assert.ok(mixedGoodAndBadWww.notes.includes('https://example.test/valid-only'));
    assert.ok(mixedGoodAndBadWww.notes.includes('example.test/no-scheme'));
    assert.ok(mixedGoodAndBadWww.notes.includes('https://example.test/source-def'));
    assert.equal(mixedDefSource.url, '');
    assert.ok(mixedDefSource.notes.includes('https://example.test/def-ok'));
    assert.ok(mixedDefSource.notes.includes('htp://bad.example'));
    assert.equal(citationUrlFallback.records.sourceLinks.filter(l => l.targetType === 'person').length, 6);

    // #583: Family Tree Builder normalized _PHOTO_RIN / _PARENTRIN and _PRIM pair resolution
    const ftbOrig = 'ftb-original.jpg';
    const ftbCrop = 'ftb-crop.jpg';
    const ftbDraft = (inputRows, widths = {}) =>
    {
        const input = parse(file(inputRows));
        const refs = context.gedcomAttachmentReferences(input);
        const matches = new Map([...refs].map(([key, ref]) =>
        {
            const fileObj = { name: key, size: 1, type: 'image/jpeg' };
            return [key, {
                ...ref, file: fileObj, found: true, status: 'readyToImport',
                photo: {
                    filename: key, src: 'data:image/jpeg;base64,AA==', mimeType: 'image/jpeg',
                    width: widths[key]?.width ?? (key === ftbOrig ? 600 : 200),
                    height: widths[key]?.height ?? (key === ftbOrig ? 600 : 200),
                    sizeBytes: 1
                }
            }];
        }));
        return context.mapGedcomImport(input, project, matches, refs);
    };
    const ftbValid = ftbDraft([
        '1 SOUR MYHERITAGE',
        '0 @I1@ INDI', '1 NAME Ftb /Person/',
        '1 OBJE', '2 FILE ' + ftbOrig, '2 _PHOTO_RIN MH:P1', '2 _PRIM Y', '2 _PRIM_CUTOUT Y', '2 _POSITION 60 30 360 330',
        '1 OBJE', '2 FILE ' + ftbCrop, '2 _PHOTO_RIN MH:P2', '2 _CUTOUT Y', '2 _PARENTRIN @P1@', '2 _PRIM Y'
    ]);
    assert.deepEqual(Array.from(ftbValid.errors), []);
    assert.equal(ftbValid.warnings.length, 0);
    assert.equal(ftbValid.records.media.length, 1);
    assert.equal(ftbValid.records.media[0].filename, ftbOrig);
    assert.equal(ftbValid.records.people[0].primaryPhotoId, ftbValid.records.media[0].id);
    assert.equal(ftbValid.records.people[0].primaryPhotoCrop, null);
    assert.deepEqual(JSON.parse(JSON.stringify(ftbValid.records.media[0].personRegions[ftbValid.records.people[0].id])),
        { x: 0.1, y: 0.05, width: 0.5, height: 0.5 });

    // Unconsolidated invalid geometry fallback pair still resolves avatar to the proven cutout rather than unset
    const ftbBadGeom = ftbDraft([
        '1 SOUR MYHERITAGE',
        '0 @I1@ INDI', '1 NAME Ftb /Fallback/',
        '1 OBJE', '2 FILE ' + ftbOrig, '2 _PHOTO_RIN MH:P1', '2 _PRIM Y', '2 _PRIM_CUTOUT Y', '2 _POSITION 900 900 950 950',
        '1 OBJE', '2 FILE ' + ftbCrop, '2 _PHOTO_RIN MH:P2', '2 _CUTOUT Y', '2 _PARENTRIN @P1@', '2 _PRIM Y'
    ], { [ftbOrig]: { width: 100, height: 100 } });
    assert.deepEqual(Array.from(ftbBadGeom.errors), []);
    assert.equal(ftbBadGeom.records.media.length, 2);
    assert.equal(ftbBadGeom.records.people[0].primaryPhotoId,
        ftbBadGeom.records.media.find(item => item.filename === ftbCrop).id);

    // Colliding normalized identities (both MH:P1 and @P1@ originals) never consolidate or auto-select primary
    const ftbCollision = ftbDraft([
        '1 SOUR MYHERITAGE',
        '0 @I1@ INDI', '1 NAME Ftb /Collision/',
        '1 OBJE', '2 FILE orig-1.jpg', '2 _PHOTO_RIN MH:P1', '2 _PRIM Y', '2 _POSITION 10 10 50 50',
        '1 OBJE', '2 FILE orig-2.jpg', '2 _PHOTO_RIN @P1@', '2 _POSITION 10 10 50 50',
        '1 OBJE', '2 FILE ' + ftbCrop, '2 _PHOTO_RIN MH:P2', '2 _CUTOUT Y', '2 _PARENTRIN @P1@', '2 _PRIM Y'
    ]);
    assert.equal(ftbCollision.records.media.length, 3);
    assert.equal(ftbCollision.records.people[0].primaryPhotoId, undefined);

    // #585: ENGA structured event and 'Engaged' relationship precedence
    const engaOnly = map(file([
        '0 @I1@ INDI', '1 NAME Alex /Sample/',
        '0 @I2@ INDI', '1 NAME Blair /Sample/',
        '0 @S1@ SOUR', '1 TITL Engagement Notice',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@',
        '1 ENGA', '2 DATE 14 FEB 1920', '2 PLAC Town Hall', '2 NOTE Ceremony note', '2 RESN confidential',
        '2 SOUR @S1@', '3 PAGE Notice 4'
    ]));
    assert.deepEqual(Array.from(engaOnly.errors), []);
    assert.equal(engaOnly.warnings.length, 0);
    const engaFam = engaOnly.records.families[0];
    assert.equal(engaFam.relationshipType, 'Engaged');
    assert.equal(engaFam.relationshipStatus, 'active');
    assert.equal(engaFam.events.length, 1);
    assert.equal(engaFam.events[0].gedcomTag, 'ENGA');
    assert.equal(engaFam.events[0].eventType, 'Engagement');
    assert.equal(engaFam.events[0].placeText, 'Town Hall');
    assert.equal(engaFam.events[0].importedRestriction, 'confidential');
    assert.equal(engaOnly.records.notes.length, 1);
    assert.equal(engaOnly.records.notes[0].body, 'Ceremony note');
    const engaTimeline = engaOnly.records.events.find(item => item.type === 'relationship' && item.title === 'Engagement');
    assert.ok(engaTimeline);
    assert.ok(engaOnly.records.sourceLinks.some(link =>
        link.targetType === 'event' && link.targetId === engaTimeline.id));

    const engaPrecedence = map(file([
        '0 @I1@ INDI', '0 @I2@ INDI',
        '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 ENGA', '2 DATE 1920', '1 MARR', '2 DATE 1921',
        '0 @F2@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 ENGA', '2 DATE 1925', '1 MARR', '2 DATE 1926', '1 DIV', '2 DATE 1930',
        '0 @F3@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 ENGA', '2 DATE 1932', '1 ANUL', '2 DATE 1933',
        '0 @F4@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 ENGA N'
    ]));
    assert.equal(engaPrecedence.records.families[0].relationshipType, 'Married');
    assert.equal(engaPrecedence.records.families[0].events.length, 2);
    assert.equal(engaPrecedence.records.families[1].relationshipType, 'Divorced');
    assert.equal(engaPrecedence.records.families[2].relationshipType, 'Annulled');
    assert.equal(engaPrecedence.records.families[3].relationshipType, 'Unknown relationship');
    assert.equal(engaPrecedence.records.families[3].events.length, 0);
    assert.ok(engaPrecedence.warnings.some(item => item.tag === 'ENGA' && item.kind === 'skipped'));

    // #587: Single canonical BURI event per person; extras saved as literal custom FACT ('Burial')
    const burialMapped = map(file([
        '0 @S1@ SOUR', '1 TITL Cemetery Register',
        '0 @I1@ INDI', '1 NAME Single /Burial/', '1 DEAT Y',
        '1 BURI', '2 PLAC Old Cemetery', '2 SOUR @S1@', '3 PAGE Row 5',
        '0 @I2@ INDI', '1 NAME Double /Burial/', '1 DEAT Y',
        '1 BURI', '2 DATE 5 MAY 1950', '2 PLAC First Ground',
        '1 BURI', '2 DATE 12 JUN 1955', '2 PLAC Reinterment Ground', '2 NOTE Reinterment note', '2 SOUR @S1@', '3 PAGE Transfer 9'
    ]));
    assert.deepEqual(Array.from(burialMapped.errors), []);
    const [singleBurialPerson, doubleBurialPerson] = burialMapped.records.people;
    for (const p of [singleBurialPerson, doubleBurialPerson])
    {
        assert.equal(Object.hasOwn(p.death, 'burialPlaceId'), false);
        assert.equal(Object.hasOwn(p.death, 'burialPlaceText'), false);
        assert.equal(Object.hasOwn(p.death, 'burialAddress'), false);
    }
    const singleBuriEvents = singleBurialPerson.events.filter(event => event.gedcomTag === 'BURI');
    assert.equal(singleBuriEvents.length, 1);
    assert.equal(Object.hasOwn(singleBuriEvents[0], 'notes'), false);
    assert.equal(singleBuriEvents[0].placeText, 'Old Cemetery');
    const doubleBuriEvents = doubleBurialPerson.events.filter(event => event.gedcomTag === 'BURI');
    assert.equal(doubleBuriEvents.length, 1);
    assert.equal(doubleBuriEvents[0].placeText, 'First Ground');
    const extraBurialFacts = doubleBurialPerson.attributes.filter(attr => attr.tag === 'FACT' && attr.type === 'Burial');
    assert.equal(extraBurialFacts.length, 1);
    assert.equal(extraBurialFacts[0].placeText, 'Reinterment Ground');
    assert.ok(burialMapped.records.sourceLinks.some(link =>
        link.targetType === 'event' && link.targetId === `event-${extraBurialFacts[0].id}`));

    // Extra BURI custom fact type stays literal 'Burial' independent of UI language (RU vs EN)
    const prevT = context.t;
    const prevLangForBurial = context.state.language;
    try
    {
        context.state.language = 'ru';
        context.document.documentElement.lang = 'ru';
        context.t = label => label === 'Burial' ? 'Захоронение' : prevT(label);
        const ruBurialMapped = map(file([
            '0 @I1@ INDI', '1 NAME Double /Ru/', '1 DEAT Y',
            '1 BURI', '2 PLAC Primary Site',
            '1 BURI', '2 PLAC Secondary Site'
        ]));
        assert.deepEqual(Array.from(ruBurialMapped.errors), []);
        const ruExtra = ruBurialMapped.records.people[0].attributes.filter(attr => attr.tag === 'FACT');
        assert.equal(ruExtra.length, 1);
        assert.equal(ruExtra[0].type, 'Burial');
    }
    finally
    {
        context.t = prevT;
        context.state.language = prevLangForBurial;
        context.document.documentElement.lang = prevLangForBurial;
    }

    // Finding 1: Parentage mapping is independent of GEDCOM INDI/FAMS/FAMC record order
    const fosterChildFirst = map(file([
        '0 @I1@ INDI', '1 NAME Foster /Child/', '1 FAMC @F1@', '2 PEDI foster',
        '0 @I2@ INDI', '1 NAME Foster /Parent/', '1 FAMS @F1@',
        '0 @F1@ FAM', '1 CHIL @I1@'
    ]));
    assert.deepEqual(Array.from(fosterChildFirst.errors), []);
    assert.equal(fosterChildFirst.warnings.length, 0);
    assert.deepEqual(Object.values(fosterChildFirst.records.families[0].parentChildTypes), ['Foster']);

    const fosterParentFirst = map(file([
        '0 @I2@ INDI', '1 NAME Foster /Parent/', '1 FAMS @F1@',
        '0 @I1@ INDI', '1 NAME Foster /Child/', '1 FAMC @F1@', '2 PEDI foster',
        '0 @F1@ FAM', '1 CHIL @I1@'
    ]));
    assert.deepEqual(Object.values(fosterParentFirst.records.families[0].parentChildTypes), ['Foster']);

    // Finding 3: BURI without DEAT defaults livingStatus to Deceased while explicit DEAT N stays Living
    const burialWithoutDeath = map(file([
        '0 @I1@ INDI', '1 NAME NoDeath /Burial/', '1 BURI', '2 PLAC St. Jude Yard',
        '0 @I2@ INDI', '1 NAME LivingExplicit /Burial/', '1 DEAT N', '1 BURI', '2 PLAC Plot B'
    ]));
    assert.deepEqual(Array.from(burialWithoutDeath.errors), []);
    const [inferredDeceased, explicitLiving] = burialWithoutDeath.records.people;
    assert.equal(inferredDeceased.livingStatus, 'Deceased');
    assert.equal(Object.hasOwn(inferredDeceased.death, 'burialPlaceId'), false);
    assert.equal(inferredDeceased.events.filter(event => event.gedcomTag === 'BURI').length, 1);
    assert.equal(inferredDeceased.events[0].placeText, 'St. Jude Yard');
    assert.equal(explicitLiving.livingStatus, 'Living');

    // Undated, location-free BURI event linked to citation and note is preserved cleanly
    const undatedEvidenceBurial = map(file([
        '0 @S1@ SOUR', '1 TITL Parish Burial Roll',
        '0 @I1@ INDI', '1 NAME Undated /Burial/',
        '1 BURI Y', '2 SOUR @S1@', '3 PAGE Entry 44', '2 NOTE Undated burial note'
    ]));
    assert.deepEqual(Array.from(undatedEvidenceBurial.errors), []);
    const [undatedPerson] = undatedEvidenceBurial.records.people;
    assert.equal(undatedPerson.livingStatus, 'Deceased');
    assert.equal(undatedPerson.events.length, 1);
    const undatedBuri = undatedPerson.events[0];
    assert.equal(undatedBuri.gedcomTag, 'BURI');
    assert.equal(undatedBuri.placeId, null);
    assert.equal(undatedBuri.placeText, '');
    assert.ok(undatedEvidenceBurial.records.sourceLinks.some(link =>
        link.targetType === 'event' && link.targetId === `event-${undatedBuri.id}`));
    assert.ok(undatedEvidenceBurial.records.notes.some(note =>
        note.body === 'Undated burial note' && note.linkedEventIds.includes(`event-${undatedBuri.id}`)));
}

// Import uses the draft of the preview; a changed input or a failed save prepares a new one.
async function verifyPreparedDraftReuse()
{
    const parsed = parse(source);
    const committed = [];
    let prepared = 0, fail = false;
    const mapSteps = context.mapGedcomImportSteps;
    Object.assign(context, {
        mapGedcomImportSteps: (...args) => { prepared++; return mapSteps(...args); },
        commitGedcomImport: draft => { if (fail) throw Error('Simulated failed save'); committed.push(draft); },
        abortGedcomPhotoDownload() {}, syncGedcomDownloadButton() {}, showGedcomImportPhase() {}, showGedcomImportError() {},
        closeModal() {}, trackUsageEvent() {}, startGedcomPlaceMatchingJob() {}, showGedcomImportResult() {}
    });
    const open = () =>
    {
        const dialog = { parsed, draft: null, project: { ...project }, revision: 1, error: {}, name: { value: 'First name' },
            references: new Map(), onlineReferences: new Map(), matches: new Map(), onlineMatches: new Map() };
        for (const key of ['submit', 'choose', 'folderChoose', 'folderRemove', 'download', 'input', 'folderInput']) dialog[key] = {};
        dialog.isCurrent = request => request === dialog.revision;
        return dialog;
    };
    const submit = dialog => context.submitGedcomImport(dialog, { preventDefault() {} });
    const dialog = open();
    const preview = await context.buildGedcomImportDraft(dialog, 1);
    dialog.name.value = ' Renamed ';
    await submit(dialog);
    assert.equal(prepared, 1);
    assert.equal(committed[0], preview);
    assert.equal(committed[0].project.name, 'Renamed');
    const fresh = await context.buildGedcomImportDraft(open(), 1);
    assert.equal(JSON.stringify(committed[0].records), JSON.stringify(fresh.records));
    assert.equal(JSON.stringify({ ...committed[0].project, name: 'First name' }), JSON.stringify(fresh.project));
    await submit(dialog);
    assert.notEqual(committed[1], preview, 'a second import shares no records with the first');

    const changed = open();
    const old = await context.buildGedcomImportDraft(changed, 1);
    changed.matches = new Map();
    const latest = await context.buildGedcomImportDraft(changed, 1);
    fail = true;
    await submit(changed);
    fail = false;
    const before = prepared;
    await submit(changed);
    assert.equal(prepared, before + 1);
    assert.ok(![old, latest].includes(committed[2]));
}

// Photos downloaded in the result shown right after import (#1047) join the
// imported project as if they had been downloaded before import.
async function verifyPhotosAfterImport()
{
    const previous = {};
    const names = ['fetch', 'createPhotoUploadDraft', 'sampleData', 'markPrototypeSessionEdited', 'render',
        'renderGedcomResultReport', 'uploadPaint'];
    for (const name of names) previous[name] = context[name];
    const reports = vm.runInContext('gedcomImportReports', context);
    const bytes = vm.runInContext('archiveDocumentBytes', context);
    try
    {
        const base = 'https://sites-cf.mhcache.com/';
        const [first, second, third] = ['first.jpg', 'second.jpg', 'third.jpg'].map(name => base + name);
        const input = parse(file(['1 SOUR MYHERITAGE',
            '0 @I1@ INDI', '1 OBJE', '2 FILE ' + first, '2 _PERSONALPHOTO Y',
            '0 @I2@ INDI', '1 OBJE', '2 FILE ' + second,
            '0 @I3@ INDI', '1 OBJE', '2 FILE ' + third, '2 _PERSONALPHOTO Y']));
        const refs = context.gedcomAttachmentReferences(input, false);
        const onlineRefs = context.gedcomAttachmentReferences(input, true);
        let fetched = [];
        const failing = new Set([first]);
        context.uploadPaint = () => new Promise(resolve => setImmediate(resolve));
        context.createPhotoUploadDraft = async entryFile => ({ filename: entryFile.name, src: 'blob:' + entryFile.name,
            mimeType: 'image/jpeg', width: 800, height: 600, sizeBytes: entryFile.size || 1 });
        context.fetch = async key =>
        {
            fetched.push(key);
            return failing.has(key) ? new Response(null, { status: 404 })
                : new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
        };
        // Before import only the third photo was downloaded, then the download was stopped.
        const all = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {});
        const beforeImport = new Map([[third, all.get(third)]]);
        const metadata = { ...project, id: 'after-import' };
        const staged = matches => new Map([...refs, ...[...onlineRefs].filter(([key]) => matches.has(key))]);
        const draft = context.mapGedcomImport(input, metadata, beforeImport, staged(beforeImport));
        assert.deepEqual(Array.from(draft.errors), []);
        const report = context.gedcomImportReport(draft);
        const dialog = { parsed: input, project: metadata, references: refs, onlineReferences: onlineRefs,
            matches: new Map(), onlineMatches: beforeImport };
        const resume = context.gedcomPhotoDownloadResume(dialog, draft);
        assert.equal(resume.projectId, 'after-import');
        assert.ok(context.gedcomPhotoDownloadResume({ ...dialog, onlineMatches: all }, draft), 'a failed photo can be retried');
        const done = new Map([...onlineRefs.keys()].map(key => [key, { status: 'readyToImport' }]));
        assert.equal(context.gedcomPhotoDownloadResume({ ...dialog, onlineMatches: done }, draft), null,
            'nothing left to download or retry offers no download');
        assert.equal(context.gedcomPhotoDownloadResume({ ...dialog, onlineReferences: new Map() }, draft), null);
        assert.ok(!context.gedcomImportWarnings(report, { phase: 'final', canDownload: true }).includes('not downloaded'));
        assert.ok(!context.gedcomImportWarnings(report, { phase: 'final' }).includes('Use Download linked photos above'));

        // The committed project, with a record of another project that must stay as it is.
        const otherPhoto = { id: 'other-photo-1', projectId: 'other', src: 'blob:third.jpg' };
        const live = { projects: [draft.project, { id: 'other' }], people: [...draft.records.people],
            media: [otherPhoto, ...draft.records.media], archiveFiles: [...draft.records.archiveFiles], albums: [...draft.records.albums] };
        const [firstPerson, secondPerson, thirdPerson] = draft.records.people;
        const thirdPhotoId = thirdPerson.primaryPhotoId;
        assert.ok(thirdPhotoId);
        reports.set('after-import', report);
        const edited = [];
        Object.assign(context, { sampleData: live, markPrototypeSessionEdited: (...args) => edited.push(args) });

        const attach = async onlineMatches =>
        {
            const result = { parsed: input, project: metadata, references: refs, onlineReferences: onlineRefs,
                matches: new Map(), onlineMatches, report, error: { hidden: true }, revision: 1 };
            result.isCurrent = request => request === result.revision;
            return { applied: await context.attachGedcomDownloadedPhotos(result, 1), result };
        };
        let renders = 0;
        Object.assign(context, { render: () => renders++, renderGedcomResultReport: () => {} });

        // Download in the result: second succeeds, first fails; third is not fetched again.
        fetched = [];
        const afterImport = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {}, beforeImport);
        assert.deepEqual(fetched, [first, second]);
        const { applied } = await attach(afterImport);
        assert.equal(applied, true);
        assert.equal(renders, 1);
        const own = live.media.filter(photo => photo.projectId === 'after-import');
        assert.equal(own.length, 2);
        assert.equal(live.media[0], otherPhoto);
        const thirdPhoto = own.find(photo => photo.src === 'blob:third.jpg');
        const secondPhoto = own.find(photo => photo.src === 'blob:second.jpg');
        assert.equal(thirdPhoto.id, thirdPhotoId, 'a photo imported earlier keeps its id');
        assert.notEqual(secondPhoto.id, thirdPhotoId);
        assert.deepEqual(Array.from(secondPhoto.personIds), [secondPerson.id]);
        assert.equal(thirdPerson.primaryPhotoId, thirdPhotoId);
        assert.equal(firstPerson.primaryPhotoId, undefined);
        assert.equal(live.albums.length, 1);
        assert.ok(own.every(photo => photo.albumIds.includes(live.albums[0].id)));
        assert.equal(reports.get('after-import'), report, 'the report stays the one place matching updates');
        assert.equal(report.rows.find(([key]) => key === 'photos')[1], 2);
        assert.equal(report.onlineFailedCount, 1);
        assert.equal(JSON.stringify(edited.at(-1).slice(0, 2)), JSON.stringify(['after-import', ['media', 'albums', 'archive', 'people']]));
        assert.deepEqual(JSON.parse(JSON.stringify(context.validateProjectDraft(draft.project, {
            people: live.people, families: draft.records.families, places: draft.records.places, media: own,
            albums: live.albums, archiveFiles: live.archiveFiles, notes: draft.records.notes, sources: draft.records.sources,
            sourceLinks: draft.records.sourceLinks, noteCollections: draft.records.noteCollections, events: draft.records.events
        }))), []);

        // Retrying the failed photo adds it as the person's primary photo, with no duplicates.
        failing.clear();
        fetched = [];
        const retried = await context.downloadGedcomPhotos(onlineRefs, new Map(), new AbortController().signal, () => {}, afterImport);
        assert.deepEqual(fetched, [first]);
        assert.equal((await attach(retried)).applied, true);
        const final = live.media.filter(photo => photo.projectId === 'after-import');
        assert.equal(final.length, 3);
        assert.equal(new Set(final.map(photo => photo.id)).size, 3);
        assert.ok(final.some(photo => photo.id === secondPhoto.id && photo.src === 'blob:second.jpg'));
        assert.equal(firstPerson.primaryPhotoId, final.find(photo => photo.src === 'blob:first.jpg').id);
        assert.equal(report.onlineFailedCount, 0);
        assert.ok(!context.gedcomImportWarnings(report, { phase: 'final', canDownload: true }).includes('not downloaded'));
        assert.equal((await attach(retried)).applied, true);
        assert.equal(live.media.filter(photo => photo.projectId === 'after-import').length, 3, 'applying again adds nothing');

        // A failed save leaves the project and the report as they were.
        const snapshot = JSON.stringify({ live, report });
        context.markPrototypeSessionEdited = () => { throw new Error('Simulated failed save'); };
        const warn = console.warn;
        console.warn = () => {};
        try
        {
            const failed = await attach(new Map());
            assert.equal(failed.applied, false);
            assert.equal(failed.result.error.hidden, false);
        }
        finally { console.warn = warn; }
        assert.equal(JSON.stringify({ live, report }), snapshot);
        assert.equal(bytes.size, 0);

        // Once the project is deleted, nothing is added.
        reports.delete('after-import');
        context.markPrototypeSessionEdited = () => {};
        console.warn = () => {};
        try { assert.equal((await attach(retried)).applied, false); }
        finally { console.warn = warn; }
    }
    finally
    {
        reports.delete('after-import');
        Object.assign(context, previous);
    }
}

verifyAttachments().then(verifyOnlinePhotos).then(verifyMyHeritageCutouts).then(verifyImplicitPortrait).then(verifyNotesStayNotes)
    .then(verifyUmbrella575Fixes).then(verifyCancellableOnlinePhotos).then(verifyImportReportOutcomes).then(verifyAutomaticPlaceMatching)
    .then(verifySessionMatchingJobs).then(verifyPreparedDraftReuse).then(verifyPhotosAfterImport).then(() =>
{
    console.log('GEDCOM decoding, canonical mapping, warnings, attachment matching, and invalid inputs passed.');
}).catch(error =>
{
    console.error(error);
    process.exitCode = 1;
});
