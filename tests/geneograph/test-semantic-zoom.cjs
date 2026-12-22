'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

const source = fs.readFileSync('src/modules/geneograph/geneograph-scene.js', 'utf8');
const read = (a, b) => source.slice(source.indexOf(a), source.indexOf(b));
const editorCore = fs.readFileSync('src/modules/geneograph/geneograph-editor-core.js', 'utf8');
const cropMetrics = editorCore.slice(editorCore.indexOf('function geneoImageCropMetrics'), editorCore.indexOf('function geneoImageCropStyle'));
const jobs = [];
let decoded = [];
const context = installI18n(vm.createContext({
    assert,
    personGenderContext: gender => (['male', 'female'].includes(gender) ? { context: gender } : {}),
    Image: class { decode() { return new Promise(resolve => decoded.push(resolve)); } },
    portraitThumbnailLimits: { tiers: [128, 256, 512] },
    createPortraitThumbnailCache: () => ({ subscribe(key, request, ready)
    {
        const job = { key, request, ready, released: false };
        jobs.push(job);
        return () => { job.released = true; };
    } }),
    portraitThumbnailTier: size => size > 100 ? 256 : 128,
    portraitThumbnailSource: photo => photo.src,
    resolveGeneographImageSource: () => ({ available: true, width: 800, height: 600,
        photo: { src: 'data:image/test', width: 800, height: 600 } }),
    geneoPersonAvatarModel: person => ({ photo: person, embeddedPhoto: person, hasBoardPhoto: true, photoRegion: { x: .1 } }),
    normalizePersonPhotoCrop: () => null,
    geneoPersonCardEffectiveSettings: () => ({}), geneoPersonCardPhotoBaseSize: () => 128
}), { provenance: false });
vm.runInContext(fs.readFileSync('src/shared/scene-presentation.js', 'utf8') + '\n' + read('const GENEO_PERSON_DETAIL_STAGES', 'function geneoDrawFallbackPerson')
    + cropMetrics + read('function geneoBoardImagePreviewRequest', 'function geneoPresentSceneCards'), context);

const card = { type: 'person', width: 200, height: 100, personId: 'p' };
const stage = context.geneoObjectDetailStage;
assert.deepEqual([.08, .16, .25, .35, .50, .70, 1].map(scale => stage(card, scale)),
    ['marker', 'label', 'thumbnail', 'identity', 'compact', 'short', 'full']);
const chart = { type: 'person', width: 400, height: 160 };
assert.deepEqual([.08, .13, .22, .30, .45, .59, .75].map(scale => stage(chart, scale, null, true, true)),
    ['marker', 'label', 'thumbnail', 'identity', 'compact', 'short', 'full']);
assert.equal(stage(chart, .45, 'full', true, true), stage(chart, .45, 'marker', true, true));
assert.equal(stage(card, .60, 'short'), 'short');
assert.equal(stage(card, .60, 'compact'), 'compact');
assert.equal(stage(card, .12, 'label'), 'label');
assert.equal(stage(card, .1, 'marker', false), 'full');
assert.equal(stage({ ...card, width: 400, height: 70 }, .7), 'compact');
assert.equal(stage({ ...card, type: 'drawing' }, .1), 'full');

// Chart uses Tree's shared date model and action scale.
vm.runInContext(fs.readFileSync('src/shared/genealogy-dates.js', 'utf8'), context);
context.normalizeLivingStatus = value => value || 'Unknown';
const metrics = context.sceneChartCardMetrics;
for (const [scale, detail, action, icon] of [[1, 'full', 36, 22], [.6, 'short', 42, 22],
    [.45, 'compact', 56, 32], [.35, 'identity', 64, 36], [.29, 'identity', 64, 36],
    [.22, 'thumbnail', 0, 0], [.14, 'label', 0, 0], [.10, 'marker', 0, 0]])
{
    const result = metrics(400, 160, detail, scale);
    assert.equal(result.actions, action);
    assert.equal(result.icon, icon);
    assert.equal(result.hideActions, scale < .30);
}
assert.equal(metrics(400, 160, 'full', 1).name, 18);
assert.equal(metrics(400, 160, 'short', .59).name, 21);
assert.equal(metrics(400, 160, 'short', .59).dates, 19);
assert.equal(metrics(400, 160, 'thumbnail', .22).singleInitial, true);
assert.equal(metrics(400, 160, 'label', .14).labelInitials, true);
const fit = (text, width, lines, surname) => Array.from(context.scenePersonCardNameLines(text, width, lines, value => Array.from(value).length, surname));
assert.deepEqual(fit('Anna Miller', 6, 2), ['Anna', 'Miller']);
assert.deepEqual(fit('Anna Miller', 6, 1), ['Anna']);
assert.deepEqual(fit('Anna Miller', 8, 1, 'Miller'), ['Anna'], 'never partially trims a second word onto a row that already has words');
assert.equal(
    context.scenePersonCardEllipsize('Елизавета И.', 11, value => Array.from(value).length),
    'Елизавета',
    'dropping an unfitting trailing initial never leaves a space followed by ellipsis'
);
assert.deepEqual(fit('Alexandra', 6, 1), ['Alexa…']);
assert.deepEqual(fit('Anna Miller', 15, 1), ['Anna Miller']);
assert.deepEqual(fit('Анна Миллер', 6, 2), ['Анна', 'Миллер']);
assert.deepEqual(fit('Augustus Whiskerfield', index => index === 0 ? 13 : 7, 2), ['Augustus', 'Whiske…']);
assert.deepEqual(fit('Augustus Whiskerfield', index => index === 0 ? 13 : 13, 2), ['Augustus', 'Whiskerfield']);
const cardDates = (...args) => Array.from(context.scenePersonCardDates(...args));
assert.deepEqual(cardDates(null, null, 'Deceased', 'en'), ['Deceased']);
assert.deepEqual(cardDates({ first: { year: 1868, month: 7, day: 24 } }, null, 'Deceased', 'en'), ['24 Jul 1868 – ?']);
assert.deepEqual(cardDates({ first: { year: 1879 } }, { first: { year: 1952 } }, 'Deceased', 'en'), ['1879 – 1952']);
assert.deepEqual(cardDates({ first: { year: 1868, month: 7, day: 24 } }, null, 'Living', 'en', true), ['1868']);
// Lists use the card's wording on one line; a living person without a birth date shows nothing.
context.i18nLanguage = () => 'en';
const listDates = (birth, death, livingStatus, compact) => context.personLifeDates({ birth, death, livingStatus }, compact);
const fullBirth = { first: { year: 1868, month: 7, day: 24 } }, deathYear = { first: { year: 1952 } };
assert.equal(listDates(fullBirth, null, 'Living'), '24 Jul 1868');
assert.equal(listDates(null, null, 'Living'), '');
context.escapeHtml = value => value;
assert.equal(context.personLifeDatesLine({ livingStatus: 'Living' }), '');
assert.equal(context.personLifeDatesLine({ livingStatus: 'Living', birth: fullBirth }, { compact: true, tag: 'span' }), '<span>1868</span>');
assert.equal(listDates(fullBirth, deathYear, 'Deceased'), '24 Jul 1868 – 1952');
assert.equal(listDates(fullBirth, deathYear, 'Deceased', true), '1868 – 1952');
assert.equal(listDates(null, deathYear, 'Deceased'), '? – 1952');
assert.equal(listDates(fullBirth, null, 'Unknown', true), '1868 – ?');
assert.equal(listDates(null, null, 'Deceased'), 'Deceased');

vm.runInContext(read('let geneoChartMeasureContext;', 'function geneoFallbackPersonDescriptor'), context);
context.state = { language: 'en' };
context.normalizeGeneographPersonNames = person => ({ first: '', middle: '', last: '', maiden: '', ...person.names });
context.geneoPersonDisplayNames = context.normalizeGeneographPersonNames;
context.geneoPersonCardPhotoBaseSize = () => 112;
const chartNode = { x: 100, y: 50, width: 400, height: 160 };
const chartSettings = { nameFontSize: 18, detailsFontSize: 16, photoAlignment: 'left',
    fields: { dates: true, maidenName: true }, dateFormat: 'full' };
const chartPerson = { names: { first: 'Person 5939' }, livingStatus: 'Deceased', birth: { first: { year: 1868, month: 7, day: 24 } } };
const chartInfo = { showPhoto: true, nameText: 'Person 5939', align: 'left', textColor: '#000000' };
for (const [detail, scale] of [['full', 1], ['short', .6], ['compact', .45], ['identity', .35], ['thumbnail', .22], ['label', .14], ['marker', .1]])
{
    const result = context.geneoChartCardDescriptor(chartNode, chartPerson, {}, {}, chartSettings, chartInfo,
        metrics(400, 160, detail, scale));
    assert.ok(result.chartRows.every(row => row.y - row.height / 2 >= 49 && row.y + row.height / 2 <= 211));
    assert.equal(result.chartRows.some(row => row.role === 'name'), detail !== 'marker');
    assert.ok(result.chartRows.filter(row => row.role === 'name').every(row => row.weight === (detail === 'label' ? 800 : 600)));
    assert.equal(result.initialsWeight, 700);
    assert.ok(result.chartRows.filter(row => row.role === 'date').every(row => row.weight === 450));
    if (detail === 'full')
    {
        assert.equal(result.avatarSize, 112);
        assert.equal(result.chartRows.find(row => row.role === 'date').text, '24 Jul 1868 – ?');
    }
    const center = chartNode.y + chartNode.height / 2;
    if (result.showPhoto) assert.ok(Math.abs(result.avatarY + result.avatarSize / 2 - center) < .01);
    const rows = result.chartRows;
    if (rows.length)
        assert.ok(Math.abs((rows[0].y - rows[0].height / 2 + rows.at(-1).y + rows.at(-1).height / 2) / 2 - center) < .01);
}
const narrowSelectedChart = { ...chartNode, width: 320 };
for (const zoom of [.38, .41, .44])
{
    const result = context.geneoChartCardDescriptor(narrowSelectedChart, chartPerson, {}, {}, chartSettings, chartInfo,
        metrics(320, 160, 'identity', zoom));
    const name = result.chartRows.find(row => row.role === 'name');
    assert.ok(name?.text.startsWith('Person'), 'selected Identity cards keep a readable name');
    assert.ok(name.available > 0);
}
for (const zoom of [.35, .38, .43, .44, .45, .57, .58, .59, .61])
{
    const detail = context.scenePersonCardDetail(chartNode.width * zoom, chartNode.height * zoom);
    const layout = metrics(400, 160, detail, zoom);
    const person = { ...chartPerson, names: { first: 'Archibald', last: 'Whiskers' } };
    for (const photoAlignment of ['left', 'right'])
    {
        const result = context.geneoChartCardDescriptor(chartNode, person, {}, {},
            { ...chartSettings, photoAlignment }, chartInfo, layout);
        const names = result.chartRows.filter(row => row.role === 'name');
        assert.equal(names.map(row => row.text).join(' '), 'Archibald Whiskers');
        if (zoom === .38) assert.equal(names.length, 2);
        assert.ok(result.chartRows.every(row => row.x === names[0].x));
        const first = result.chartRows[0], last = result.chartRows.at(-1);
        const center = chartNode.y + chartNode.height / 2;
        assert.ok(Math.abs((first.y - first.height / 2 + last.y + last.height / 2) / 2 - center) < .01);
        assert.ok(Math.abs(result.avatarY + result.avatarSize / 2 - center) < .01);
        assert.equal(layout.actionsVisible, false);
    }
}
// Actions are an inside-card overlay, and only collisions trigger a reflow.
for (const zoom of [.35, .38, .43, .44, .45, .57, .58, .59, .61, 1])
{
    const detail = context.scenePersonCardDetail(chartNode.width * zoom, chartNode.height * zoom);
    const idle = metrics(400, 160, detail, zoom, false);
    const active = metrics(400, 160, detail, zoom, true);
    assert.equal(active.actionsVisible, true);
    assert.notEqual(active.key, idle.key);
    for (const photoAlignment of ['left', 'right'])
    {
        const settings = { ...chartSettings, photoAlignment };
        const shortPerson = { ...chartPerson, names: { first: 'Luna' }, livingStatus: 'Living', birth: null };
        const shortInfo = { ...chartInfo, nameText: 'Luna' };
        const layout = (person, info, m) => context.geneoChartCardDescriptor(chartNode, person, {}, {}, settings, info, m);
        const shortActive = layout(shortPerson, shortInfo, active).chartRows;
        const shortIdle = layout(shortPerson, shortInfo, idle).chartRows;
        assert.equal(shortActive[0].text, shortIdle[0].text);
        assert.equal(shortActive[0].y, shortIdle[0].y);
        assert.equal(shortActive[0].size, shortIdle[0].size);
        if (photoAlignment === 'left') assert.equal(shortActive[0].x, shortIdle[0].x);
        else assert.ok(shortActive[0].x >= shortIdle[0].x);
        const longPerson = { ...chartPerson, names: { first: 'Augustus', last: 'Whiskerfield' } };
        const longInfo = { ...chartInfo, nameText: 'Augustus Whiskerfield' };
        const a = layout(longPerson, longInfo, active), b = layout(longPerson, longInfo, idle);
        assert.equal(a.avatarY, b.avatarY);
        assert.equal(a.avatarSize, b.avatarSize);
        const first = a.chartRows[0], last = a.chartRows.at(-1);
        assert.ok(Math.abs((first.y - first.height / 2 + last.y + last.height / 2) / 2 - (chartNode.y + chartNode.height / 2)) < .01);
        const actionTop = chartNode.y + chartNode.height - active.actions - 6 - 2;
        const edge = photoAlignment === 'right' ? chartNode.x + 2 * active.actions + 14 : chartNode.x + chartNode.width - 2 * active.actions - 14;
        for (const row of a.chartRows.filter(row => row.y + row.height / 2 <= actionTop))
        {
            const idleRow = b.chartRows.find(candidate => candidate.y === row.y && candidate.role === row.role);
            if (idleRow) assert.deepEqual(row, idleRow, 'a row above the actions keeps its full width and anchor');
        }
        for (const row of a.chartRows.filter(row => row.y + row.height / 2 > actionTop))
        {
            const inkWidth = Math.min(row.available, Array.from(row.text).length * row.size * .6);
            assert.ok(photoAlignment === 'right' ? row.x >= edge - .01 : row.x + inkWidth <= edge + .01);
        }
    }
}
// Founder screenshots: the first name must not be ellipsized or pushed
// sideways just because the surname/date intersects bottom-corner controls.
for (const photoAlignment of ['left', 'right'])
{
    const node = { ...chartNode, width: 360 };
    const person = { ...chartPerson, names: { first: 'Augustus', last: 'Whiskerfield' } };
    const info = { ...chartInfo, nameText: 'Augustus Whiskerfield' };
    for (const [detail, zoom] of [['identity', .4], ['compact', .5]])
    {
        const layout = visible => context.geneoChartCardDescriptor(node, person, {}, {},
            { ...chartSettings, photoAlignment }, info, metrics(node.width, node.height, detail, zoom, visible));
        const idle = layout(false), hovered = layout(true);
        assert.equal(hovered.chartRows[0].text, 'Augustus');
        assert.equal(hovered.chartRows[0].x, idle.chartRows[0].x);
        assert.equal(hovered.chartRows[0].available, idle.chartRows[0].available);
    }
}
assert.equal(metrics(400, 160, 'identity', .29, true).actionsVisible, false);

// Compact card reuses Chart layout with centered text default and full-bleed rectangular auto-scaling photo.
const compactPaint = { stroke: { enabled: true }, strokeWidth: 2 };
const compactSettingsLeft = { ...chartSettings, style: 'compact', alignment: 'center', photoAlignment: 'left' };
const compactLeft = context.geneoChartCardDescriptor(chartNode, chartPerson, compactPaint, {}, compactSettingsLeft,
    { ...chartInfo, align: 'center', showPhoto: true }, metrics(400, 160, 'full', 1, false));
assert.equal(compactLeft.showPhoto, true);
assert.equal(compactLeft.avatarX, chartNode.x + 2, 'left bleed photo is flush to left border');
assert.equal(compactLeft.avatarY, chartNode.y + 2, 'bleed photo is flush to top border');
assert.equal(compactLeft.avatarHeight, 156, 'bleed photo spans full card height minus stroke inset');
assert.equal(compactLeft.avatarSize, 133, 'bleed photo uses rectangular width scaled to card size');
assert.deepEqual(Array.from(compactLeft.avatarCorners), [6, 0, 0, 6], 'left bleed photo rounds outer corners and squares inner edge');
assert.equal(compactLeft.align, 'center', 'compact card centers text by default');

const compactRight = context.geneoChartCardDescriptor(chartNode, chartPerson, compactPaint, {},
    { ...compactSettingsLeft, photoAlignment: 'right' },
    { ...chartInfo, align: 'center', showPhoto: true }, metrics(400, 160, 'full', 1, false));
assert.equal(compactRight.avatarX, chartNode.x + chartNode.width - 2 - compactRight.avatarSize, 'right bleed photo is flush to right border');
assert.deepEqual(Array.from(compactRight.avatarCorners), [0, 6, 6, 0], 'right bleed photo rounds outer corners and squares inner edge');

const compactResized = context.geneoChartCardDescriptor({ ...chartNode, width: 520, height: 220 }, chartPerson,
    { stroke: { enabled: false } }, {}, compactSettingsLeft,
    { ...chartInfo, align: 'center', showPhoto: true }, metrics(520, 220, 'full', 1, false));
assert.equal(compactResized.avatarY, chartNode.y, 'borderless bleed photo starts at exact top edge');
assert.equal(compactResized.avatarHeight, 220, 'bleed photo height scales automatically with card height');
assert.ok(compactResized.avatarSize > compactLeft.avatarSize, 'bleed photo width scales automatically with card resize');

const compactNoPhoto = context.geneoChartCardDescriptor(chartNode, chartPerson, compactPaint, {}, compactSettingsLeft,
    { ...chartInfo, align: 'center', showPhoto: false }, metrics(400, 160, 'full', 1, false));
assert.equal(compactNoPhoto.showPhoto, false);
assert.equal(compactNoPhoto.align, 'center');

// Multi-row wrapping & centered inline maiden headroom (no double clipping, more rows at lower zoom when height permits).
const maidenPerson = {
    names: { first: 'Luna', middle: 'Mabel', last: 'Whiskerfield', maiden: 'Purrington' },
    gender: 'female',
    livingStatus: 'Living',
    birth: { first: { year: 1999, month: 8, day: 12 } }
};
const maidenFull = context.geneoChartCardDescriptor(chartNode, maidenPerson, compactPaint, {}, compactSettingsLeft,
    { ...chartInfo, nameText: 'Luna Mabel Whiskerfield', align: 'center', showPhoto: false }, metrics(400, 160, 'full', 1, false));
const inlineMaidenRow = maidenFull.chartRows.find(row => row.role === 'maiden');
assert.ok(inlineMaidenRow?.inlineWithPrev, 'maiden name stays inline when full width fits');
for (const [gender, shown] of [['unknown', true], ['male', false]])
    assert.equal(context.geneoChartCardDescriptor(chartNode, { ...maidenPerson, gender }, compactPaint, {}, compactSettingsLeft,
        { ...chartInfo, nameText: 'Luna Mabel Whiskerfield', align: 'center', showPhoto: false }, metrics(400, 160, 'full', 1, false))
        .chartRows.some(row => row.role === 'maiden'), shown, 'maiden name shows unless the person is male');
assert.equal(inlineMaidenRow.pairAlign, 'center');
assert.ok(inlineMaidenRow.available > inlineMaidenRow.selfWidth, 'inline maiden row keeps headroom beyond exact Canvas2D width');
const maidenPrevRow = maidenFull.chartRows[maidenFull.chartRows.indexOf(inlineMaidenRow) - 1];
assert.ok(maidenPrevRow.available > inlineMaidenRow.prevWidth, 'inline name row keeps headroom beyond exact Canvas2D width');

const narrowIdentity = context.geneoChartCardDescriptor({ ...chartNode, width: 320, height: 180 }, maidenPerson,
    compactPaint, {}, compactSettingsLeft,
    { ...chartInfo, nameText: 'Luna Mabel Whiskerfield', align: 'center', showPhoto: false },
    metrics(320, 180, 'identity', 0.35, false));
const identityNameRows = narrowIdentity.chartRows.filter(row => row.role === 'name');
assert.ok(identityNameRows.length >= 2, 'identity zoom wraps across multiple rows instead of clipping on 1 row');
assert.ok(identityNameRows.every(row => !row.text.includes('…')), 'whole words wrap cleanly without partial-word truncation');

// Portrait card (#637): vertical variant of shared Chart/Compact baseline (280x400, default 200x200 photo, 7 stages).
context.geneoPersonCardPhotoBaseSize = s => s?.style === 'portrait' ? 200 * (s.photoSize || 100) / 100 : 112;
const portraitNode = { x: 100, y: 50, width: 280, height: 400 };
const portraitSettings = { ...chartSettings, style: 'portrait', alignment: 'center', photoSize: 100 };
const portraitLongPerson = {
    names: { first: 'Елизавета', middle: 'Ивановна', last: 'Подгорная-Воскресенская', maiden: 'Гоголь' },
    gender: 'female',
    livingStatus: 'Deceased',
    birth: { first: { year: 1874, month: 3, day: 12 } },
    death: { first: { year: 1950, month: 11, day: 4 } }
};
for (const [detail, scale, maxNameLines, expectPhoto] of [
    ['full', 1, 2, true],
    ['short', .82, 2, true],
    ['compact', .65, 2, true],
    ['identity', .45, 2, true],
    ['thumbnail', .30, 2, true],
    ['label', .20, 2, false],
    ['marker', .15, 0, false]
])
{
    const m = metrics(280, 400, detail, scale, false);
    const res = context.geneoChartCardDescriptor(portraitNode, portraitLongPerson, {}, {}, portraitSettings,
        { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true }, m);
    assert.equal(res.showPhoto, expectPhoto, `portrait ${detail} photo visibility`);
    const nameRows = res.chartRows.filter(row => row.role === 'name');
    assert.ok(nameRows.length <= maxNameLines, `portrait ${detail} respects max name lines (${maxNameLines})`);
    assert.ok(res.chartRows.every(row => row.y - row.height / 2 >= portraitNode.y && row.y + row.height / 2 <= portraitNode.y + portraitNode.height),
        `portrait ${detail} rows stay inside card bounds`);
    if (expectPhoto)
    {
        assert.equal(res.avatarSize, res.avatarHeight, `portrait ${detail} keeps square photo`);
        assert.equal(res.avatarX, portraitNode.x + (portraitNode.width - res.avatarSize) / 2, `portrait ${detail} centers photo horizontally`);
        if (res.chartRows.length)
        {
            assert.ok(res.avatarY + res.avatarSize < res.chartRows[0].y, `portrait ${detail} places photo above text`);
            const topMargin = res.avatarY - portraitNode.y;
            const sideMargin = res.avatarX - portraitNode.x;
            assert.ok(topMargin < sideMargin, `portrait ${detail} keeps top margin smaller than side margins`);
        }
    }
}
const portraitFull = context.geneoChartCardDescriptor(portraitNode, chartPerson, {}, {}, portraitSettings,
    { ...chartInfo, align: 'center', showPhoto: true }, metrics(280, 400, 'full', 1, false));
assert.equal(portraitFull.avatarSize, 200, 'portrait full defaults to 200x200 photo on 280x400');

// At 23-26% zoom (label stage without initials), Portrait shows given + surname without middle-name initial.
const portraitLabel25 = context.geneoChartCardDescriptor(portraitNode, portraitLongPerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true },
    metrics(280, 400, 'label', 0.25, false));
assert.equal(portraitLabel25.showPhoto, false);
assert.ok(portraitLabel25.chartRows.length >= 2, 'portrait label at 25% zoom uses multiple rows for given + surname');
assert.ok(portraitLabel25.chartRows.every(row => !row.text.includes('И.')), 'portrait omits middle-name initial');
assert.ok(portraitLabel25.chartRows.some(row => row.text.includes('Подгор')), 'portrait label at 25% zoom includes surname');

// At 30-35% zoom (thumbnail stage), Portrait uses a slightly smaller font than Chart's 50px.
const portraitThumb32 = context.geneoChartCardDescriptor(portraitNode, portraitLongPerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true },
    metrics(280, 400, 'thumbnail', 0.32, false));
assert.equal(portraitThumb32.chartRows[0].size, 40, 'portrait thumbnail uses smaller 40px font at 30-35% zoom');

// A portrait photo keeps one size on cards of one size, whatever the name or the
// name size; the name takes at most two lines and ends with an ellipsis (#952).
const portraitShortCard = context.geneoChartCardDescriptor({ ...portraitNode, height: 300 }, portraitLongPerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true },
    metrics(280, 300, 'full', 1, false));
assert.equal(portraitShortCard.avatarSize, 200, 'a short portrait card keeps its photo size');
assert.equal(portraitShortCard.chartRows.find(row => row.role === 'name').size, 18, 'and the name its font size');
assert.ok(portraitShortCard.chartRows.every(row => row.y + row.height / 2 <= portraitNode.y + 300), 'the text stays on the card');
const largeName = { ...portraitSettings, nameFontSize: 32 };
const portraitSizes = [['Новое дитя', 'Новое', 'дитя'], ['Д', 'Д', ''], ['Елизавета Ивановна Подгорная-Воскресенская', 'Елизавета', 'Подгорная-Воскресенская']]
    .map(([nameText, first, last]) => context.geneoChartCardDescriptor({ x: 0, y: 0, width: 180, height: 240 },
        { names: { first, last }, livingStatus: 'Living' }, {}, {}, largeName,
        { ...chartInfo, nameText, align: 'center', showPhoto: true }, metrics(180, 240, 'full', 1, false)));
assert.equal(new Set(portraitSizes.map(card => card.avatarSize)).size, 1, 'one photo size for every name at the largest name size');
assert.equal(new Set(portraitSizes.map(card => card.avatarY)).size, 1, 'and one photo position');
const longName = portraitSizes[2].chartRows.filter(row => row.role === 'name');
assert.ok(longName.length <= 2 && longName.at(-1).text.endsWith('…'), 'a long name ends its second line with an ellipsis');
assert.equal(portraitSizes[2].nameTruncated, true);
assert.equal(portraitSizes[2].fullName, 'Елизавета Ивановна Подгорная-Воскресенская', 'the whole name is offered on hover');
assert.equal(portraitSizes[1].nameTruncated, false);

// Portrait honors left/center/right text alignment and centers vertically when photo is disabled.
for (const alignment of ['left', 'center', 'right'])
{
    const noPhoto = context.geneoChartCardDescriptor(portraitNode, chartPerson, {}, {},
        { ...portraitSettings, alignment }, { ...chartInfo, align: alignment, showPhoto: false },
        metrics(280, 400, 'full', 1, false));
    assert.equal(noPhoto.showPhoto, false);
    assert.equal(noPhoto.align, alignment);
    const first = noPhoto.chartRows[0], last = noPhoto.chartRows.at(-1);
    assert.ok(Math.abs((first.y - first.height / 2 + last.y + last.height / 2) / 2 - (portraitNode.y + portraitNode.height / 2)) < 1);
}

// Portrait hover action overlay never moves the portrait and reserves bottom-right clearance only on intersecting rows.
const portraitIdle = context.geneoChartCardDescriptor(portraitNode, portraitLongPerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true },
    metrics(280, 400, 'full', 1, false));
const portraitHovered = context.geneoChartCardDescriptor(portraitNode, portraitLongPerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная-Воскресенская', align: 'center', showPhoto: true },
    metrics(280, 400, 'full', 1, true));
assert.equal(portraitHovered.avatarY, portraitIdle.avatarY, 'portrait does not move vertically on hover');
assert.equal(portraitHovered.avatarSize, portraitIdle.avatarSize, 'portrait does not resize on hover');

// At compact zoom with a 3-line name, hover buttons only trim the bottom row (row 2 stays above actionTop).
const portrait3LinePerson = { names: { first: 'Григорий', middle: 'Петрович', last: 'Бажура' }, livingStatus: 'Living' };
const portraitCompactHovered = context.geneoChartCardDescriptor(portraitNode, portrait3LinePerson, {}, {}, portraitSettings,
    { ...chartInfo, nameText: 'Григорий Петрович Бажура', align: 'center', showPhoto: true },
    metrics(280, 400, 'compact', 0.65, true));
const compactActionTop = portraitNode.y + portraitNode.height - 56 - 8;
const compactNameRows = portraitCompactHovered.chartRows.filter(row => row.role === 'name');
if (compactNameRows.length >= 2)
    assert.ok(compactNameRows[1].y + compactNameRows[1].height / 2 <= compactActionTop,
        'portrait row 2 stays above bottom hover buttons so only the bottom line is trimmed');

// Details card (#638): Chart-style header + full-width Birth/Death facts at Full/Short, Chart fallback at Compact+.
context.geneoPersonCardPhotoBaseSize = s => s?.style === 'portrait' ? 200 * (s.photoSize || 100) / 100 : 96 * (s?.photoSize || 100) / 100;
context.geneoPersonPlaceLabel = vital => String(vital?.place || '').trim();
const detailsNode = { x: 100, y: 50, width: 400, height: 260 };
const detailsSettings = {
    style: 'details', nameFormat: 'full', dateFormat: 'full', photoSize: 100,
    photoAlignment: 'left', nameAlignment: 'left', alignment: 'left',
    nameFontSize: 18, detailsFontSize: 16,
    fields: { photo: true, dates: true, birthPlace: true, deathPlace: true, maidenName: true }
};
const detailsFullPerson = {
    names: { first: 'Елизавета', middle: 'Ивановна', last: 'Подгорная', maiden: 'Гоголь' },
    gender: 'female',
    livingStatus: 'Deceased',
    birth: { first: { year: 1874, month: 3, day: 12 }, place: 'деревня Новоалександровка, Александровский уезд, Екатеринославская губерния, Российская империя' },
    death: { first: { year: 1950, month: 11, day: 4 }, place: 'London, England' }
};
const detailsAutoH = context.geneoDetailsCardDescriptor(detailsNode, detailsFullPerson, {}, {}, detailsSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная', showPhoto: true },
    metrics(400, 260, 'full', 1, false), { unboundedHeight: true });
assert.ok(detailsAutoH.naturalHeight > 220, 'details auto height expands for multi-line historical Russian place');

const detailsFull = context.geneoChartCardDescriptor({ ...detailsNode, height: detailsAutoH.naturalHeight },
    detailsFullPerson, {}, {}, detailsSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная', showPhoto: true },
    metrics(400, detailsAutoH.naturalHeight, 'full', 1, false));
assert.ok(detailsFull.divider, 'details full renders divider when events exist');
assert.ok(detailsFull.chartRows.some(r => r.role === 'event-label' && r.text.startsWith('Birth') && r.weight === 600), 'details full includes Birth label at weight 600');
assert.ok(detailsFull.chartRows.some(r => r.role === 'event-label' && r.text.startsWith('Death') && r.weight === 600), 'details full includes Death label at weight 600');
assert.ok(detailsFull.chartRows.filter(r => r.role === 'event-date').every(r => !r.text.includes('·')), 'date spans omit middle dot so weight-450 MSDF atlas stays active');
assert.ok(detailsFull.chartRows.filter(r => r.role === 'event-place').length >= 3, 'long historical place wraps across multiple full-width lines');

// Short stage keeps Birth/Death compact dates, omits places, and vertically centers the combined block.
const detailsShort = context.geneoChartCardDescriptor(detailsNode, detailsFullPerson, {}, {}, detailsSettings,
    { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная', showPhoto: true },
    metrics(400, 260, 'short', 0.6, false));
assert.ok(detailsShort.divider, 'details short keeps divider when dates exist');
assert.ok(detailsShort.avatarY > detailsNode.y + 14, 'details short vertically centers combined header+dates block when card has spare height');
assert.equal(detailsShort.chartRows.filter(r => r.role === 'event-place').length, 0, 'details short omits places');
assert.ok(detailsShort.chartRows.some(r => r.role === 'event-date' && r.text.includes('1874')), 'details short shows compact birth year');

// Compact and below revert to shared Chart presentation with no divider or separate event rows.
for (const [detail, scale] of [['compact', 0.45], ['identity', 0.35], ['thumbnail', 0.22], ['label', 0.14], ['marker', 0.10]])
{
    const res = context.geneoChartCardDescriptor(detailsNode, detailsFullPerson, {}, {}, detailsSettings,
        { ...chartInfo, nameText: 'Елизавета Ивановна Подгорная', showPhoto: true },
        metrics(400, 260, detail, scale, false));
    assert.equal(res.divider, undefined, `details ${detail} omits divider and uses shared Chart presentation`);
    assert.equal(res.chartRows.filter(r => r.role === 'event-label' || r.role === 'event-place').length, 0,
        `details ${detail} has no separate facts section`);
}

// Sparse cases: living person (no fabricated Death), place-only Birth (inline when 1 line, stacked when multi-line), no events (no divider).
const livingPerson = {
    names: { first: 'Luna', last: 'Whiskerfield' }, livingStatus: 'Living',
    birth: { first: { year: 1999, month: 8, day: 12 }, place: 'Edinburgh, Scotland' }
};
const detailsLiving = context.geneoChartCardDescriptor(detailsNode, livingPerson, {}, {}, detailsSettings,
    { ...chartInfo, nameText: 'Luna Whiskerfield', showPhoto: true }, metrics(400, 260, 'full', 1, false));
assert.equal(detailsLiving.chartRows.some(r => r.role === 'event-label' && r.text === 'Death'), false,
    'living person never receives a fabricated Death event');

const placeOnlyShort = context.geneoChartCardDescriptor(detailsNode, {
    names: { first: 'Arthur', last: 'Pendleton' }, livingStatus: 'Living',
    birth: { place: 'London' }
}, {}, {}, detailsSettings, { ...chartInfo, nameText: 'Arthur Pendleton', showPhoto: true }, metrics(400, 260, 'full', 1, false));
const placeOnlyInline = placeOnlyShort.chartRows.find(r => r.role === 'event-place');
assert.equal(placeOnlyInline?.inlineWithPrev, true, 'short place-only event renders inline beside label');

const placeOnlyLong = context.geneoChartCardDescriptor(detailsNode, {
    names: { first: 'Arthur', last: 'Pendleton' }, livingStatus: 'Living',
    birth: { place: 'St. Mary\'s Hospital, Paddington, City of Westminster, London, Greater London, England, United Kingdom' }
}, {}, {}, detailsSettings, { ...chartInfo, nameText: 'Arthur Pendleton', showPhoto: true }, metrics(400, 260, 'full', 1, false));
assert.equal(placeOnlyLong.chartRows.find(r => r.role === 'event-place')?.inlineWithPrev, undefined,
    'multi-line place-only event stacks place block below label');

const noEvents = context.geneoChartCardDescriptor(detailsNode, {
    names: { first: 'Milo', last: 'Whiskerfield' }, livingStatus: 'Unknown'
}, {}, {}, detailsSettings, { ...chartInfo, nameText: 'Milo Whiskerfield', showPhoto: true }, metrics(400, 260, 'full', 1, false));
assert.equal(noEvents.divider, null, 'details with no events omits divider');
assert.ok(Math.abs(noEvents.avatarY + noEvents.avatarSize / 2 - (detailsNode.y + detailsNode.height / 2)) < 1,
    'details with no events vertically centers header');

context.geneoPersonCardPhotoBaseSize = () => 128;

async function run()
{
    const media = { setAttribute() {}, removeAttribute() {} };
    const image = { isConnected: true, closest: () => media, removeAttribute() { delete this.src; } };
    const people = new Map([['p', { src: 'data:image/test', width: 800, height: 800 }]]);
    const scene = { cards: new Map([['card', { querySelector: () => image }]]), personById: people };
    const demand = [{ key: 'card', node: card }];
    const update = scale => context.geneoUpdateScenePortraits(scene, demand, scale);
    const resolve = async (job, url) =>
    {
        job.ready(url);
        decoded.shift()();
        await Promise.resolve();
    };
    update(.6);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].request.region.x, .1);
    await resolve(jobs[0], 'blob:small');
    assert.equal(image.src, 'blob:small');
    update(1.5);
    assert.equal(image.src, 'blob:small');
    update(.6);
    assert.equal(jobs.length, 2, 'reversal keeps the current compatible derivative');
    assert.ok(jobs[1].released);
    await resolve(jobs[1], 'blob:stale');
    assert.equal(image.src, 'blob:small');
    update(1.5);
    await resolve(jobs[2], 'blob:large');
    assert.ok(jobs[0].released);
    scene.detailByNode = new Map([['card', 'label']]);
    update(.2);
    assert.equal(scene.portraitLeases.size, 0);
    assert.ok(jobs[2].released);
    assert.equal(image.src, undefined);
    const imageCard = { type: 'image', width: 700, height: 350, imageCrop: { zoom: 2, x: .1, y: -.2 } };
    let published, requests = 0;
    const target = { publish(value) { published = value.src; }, clear() { published = null; } };
    scene.canvasCards = new Set(['image-card']);
    scene._pixi = { cardViews: new Map([['image-card', { portrait: target }]]) };
    scene.frame = { request() { requests++; } };
    const boardImageDemand = [{ key: 'image-card', node: imageCard }];
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const imageJob = jobs.at(-1);
    assert.equal(imageJob.request.aspect, 2);
    assert.equal(imageJob.request.tier, 1024);
    // An offset moves the photo right and down, as in the crop editor, so the visible part
    // lies further left and up on the photo.
    const { region } = imageJob.request;
    assert.equal(imageJob.request.crop, null);
    assert.deepEqual([region.x, region.y, region.width, region.height].map(value => Math.round(value * 1000) / 1000),
        [.2, .4, .5, .333]);
    await resolve(imageJob, 'blob:board-image');
    assert.equal(published, 'blob:board-image');
    assert.equal(requests, 1, 'a decoded derivative requests publication after the initial scene pass');
    const beforeResize = jobs.length;
    context.geneoPointerState = { kind: 'resize', nodeId: 'image-card' };
    imageCard.width = 1200;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, beforeResize, 'pointer resize keeps the existing derivative');
    assert.equal(published, 'blob:board-image');
    context.geneoPointerState = null;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const upgrade = jobs.at(-1);
    assert.equal(jobs.length, beforeResize + 1);
    assert.equal(upgrade.request.tier, 2048);
    assert.equal(imageJob.released, false, 'the current lease survives until the resized derivative is ready');
    await resolve(upgrade, 'blob:resized-board-image');
    assert.equal(imageJob.released, true);
    assert.equal(published, 'blob:resized-board-image');

    // Replacing a ready image with a failing source clears stale texture and marks failed Pixi state;
    // changing the source again clears failed state and allows recovery.
    let currentSource = 'data:image/bad-replacement';
    context.resolveGeneographImageSource = () => ({
        available: true, width: 800, height: 600,
        photo: { src: currentSource, width: 800, height: 600 }
    });
    imageCard.imageRef = { scope: 'board', id: 'asset-bad' };
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const badJob = jobs.at(-1);
    badJob.ready(null);
    assert.equal(published, null, 'failed source replacement clears stale texture');
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'failed', 'failed replacement sets failed media state');
    assert.equal(scene.imageMediaState.get('image-card')?.reason, 'decode-failed');

    // Same unchanged bad source stays failed; updated source clears failed state for retry
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'failed', 'unchanged bad source stays failed');
    currentSource = 'data:image/recovered';
    imageCard.imageRef = { scope: 'board', id: 'asset-good' };
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'pending', 'changed image source clears failed state and resumes preparation');
    const recoveredJob = jobs.at(-1);
    await resolve(recoveredJob, 'blob:recovered-v1');
    assert.equal(published, 'blob:recovered-v1');

    // 1. Same-ID image source replacement resubscribes and publishes replacement; missing source clears texture
    const jobsBeforeSameId = jobs.length;
    currentSource = 'data:image/recovered-v2';
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, jobsBeforeSameId + 1, 'same-ID image source replacement triggers new subscription');
    const sameIdJob = jobs.at(-1);
    await resolve(sameIdJob, 'blob:recovered-v2');
    assert.equal(published, 'blob:recovered-v2', 'same-ID replacement publishes updated texture');

    // Unchanged same-ID source preserves lease with 0 new subscriptions
    const jobsBeforeNoop = jobs.length;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, jobsBeforeNoop, 'unchanged same-ID source preserves existing lease');

    // Changing updatedAt while retaining the same source URL produces a distinct derivative-cache key and resubscribes
    let currentUpdatedAt = '2026-12-06T18:30:00Z';
    let currentWidth = 800;
    let currentHeight = 600;
    context.resolveGeneographImageSource = () => ({
        available: true, width: currentWidth, height: currentHeight,
        photo: { src: currentSource, width: currentWidth, height: currentHeight, updatedAt: currentUpdatedAt }
    });
    const jobsBeforeUpdatedAt = jobs.length;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, jobsBeforeUpdatedAt + 1, 'changing updatedAt with same source URL requests a new derivative');
    const updatedAtJob = jobs.at(-1);
    assert.notEqual(updatedAtJob.key, sameIdJob.key, 'derivative-cache key includes source updatedAt revision');
    await resolve(updatedAtJob, 'blob:recovered-v2-rev2');
    assert.equal(published, 'blob:recovered-v2-rev2', 'updatedAt change publishes replacement texture');

    // Changing intrinsic image dimensions while retaining the same source URL & updatedAt requests a new derivative
    currentWidth = 1024;
    currentHeight = 768;
    const jobsBeforeDims = jobs.length;
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(jobs.length, jobsBeforeDims + 1, 'changing intrinsic dimensions with same source URL requests a new derivative');
    const dimsJob = jobs.at(-1);
    assert.notEqual(dimsJob.key, updatedAtJob.key, 'derivative-cache key includes intrinsic image dimensions');
    await resolve(dimsJob, 'blob:recovered-v2-dims');
    assert.equal(published, 'blob:recovered-v2-dims', 'dimension change publishes replacement texture');

    // Removing the resolved source clears the old texture and marks missing-source
    context.resolveGeneographImageSource = () => ({ available: false, width: 0, height: 0, photo: null });
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    assert.equal(published, null, 'removed image source clears stale texture');
    assert.equal(scene.imageMediaState.get('image-card')?.status, 'failed');
    assert.equal(scene.imageMediaState.get('image-card')?.reason, 'missing-source');

    // 2. Person portrait crop (rotation / centerX / centerY) and the region the avatar model resolves
    let personCrop = { zoom: 1.5, centerX: 0.5, centerY: 0.5, rotation: 0 };
    let personRegion = null;
    let personPublished = null;
    const personTarget = { publish(value) { personPublished = value.src; }, clear() { personPublished = null; } };
    const personNode = { id: 'p-crop-card', type: 'person', personId: 'person-crop', width: 220, height: 120 };
    scene.personById.set('person-crop', { id: 'person-crop', treePersonId: 'tp-crop' });
    scene.canvasCards.add('p-crop-card');
    scene._pixi.cardViews.set('p-crop-card', { portrait: personTarget });
    scene.detailByNode.set('p-crop-card', 'full');
    context.geneoPersonAvatarModel = () => ({
        projectId: 'p1', primaryPhotoId: 'ph-crop', primaryPhotoCrop: personCrop,
        photo: { id: 'ph-crop', src: 'data:image/person-crop', width: 600, height: 600 },
        embeddedPhoto: null, photoRegion: personRegion, hasBoardPhoto: false
    });
    context.normalizePersonPhotoCrop = crop => crop ? { ...crop } : null;
    const personDemand = [{ key: 'p-crop-card', node: personNode }];
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    await resolve(jobs.at(-1), 'blob:person-crop-initial');
    assert.equal(personPublished, 'blob:person-crop-initial');

    // Rotation change with unchanged zoom must resubscribe
    const jobsBeforeRotate = jobs.length;
    personCrop = { zoom: 1.5, centerX: 0.5, centerY: 0.5, rotation: 90 };
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    assert.equal(jobs.length, jobsBeforeRotate + 1, 'person crop rotation change triggers resubscription');
    await resolve(jobs.at(-1), 'blob:person-crop-rot90');
    assert.equal(personPublished, 'blob:person-crop-rot90');

    // centerX/centerY change with unchanged zoom must resubscribe
    const jobsBeforePan = jobs.length;
    personCrop = { zoom: 1.5, centerX: 0.65, centerY: 0.4, rotation: 90 };
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    assert.equal(jobs.length, jobsBeforePan + 1, 'person crop centerX/centerY change triggers resubscription');
    await resolve(jobs.at(-1), 'blob:person-crop-panned');
    assert.equal(personPublished, 'blob:person-crop-panned');

    // Resolved project photoPersonRegion geometry change must resubscribe
    const jobsBeforeRegion = jobs.length;
    personRegion = { id: 'reg-1', x: 0.1, y: 0.1, width: 0.4, height: 0.4 };
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    assert.equal(jobs.length, jobsBeforeRegion + 1, 'resolved project photo region change triggers resubscription');
    await resolve(jobs.at(-1), 'blob:person-region-1');

    // Active pointer resize on a person card keeps the current lease without re-subscribing until resize ends
    const jobsBeforePersonResize = jobs.length;
    context.geneoPointerState = { kind: 'resize', nodeId: 'p-crop-card' };
    scene.cardPaintCache = new Map([['p-crop-card', { personInfo: { avatarSize: 160, avatarHeight: 200 } }]]);
    personNode.width = 480;
    personNode.height = 200;
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    assert.equal(jobs.length, jobsBeforePersonResize, 'person card pointer resize defers portrait re-decode until release');
    assert.equal(personPublished, 'blob:person-region-1');
    context.geneoPointerState = null;
    assert.equal(personPublished, 'blob:person-region-1');

    const jobsBeforeRegionMove = jobs.length;
    personRegion = { id: 'reg-1', x: 0.25, y: 0.2, width: 0.35, height: 0.35 };
    context.geneoUpdateScenePortraits(scene, personDemand, 1);
    assert.equal(jobs.length, jobsBeforeRegionMove + 1, 'same-ID region geometry change triggers resubscription');
    await resolve(jobs.at(-1), 'blob:person-region-2');
    assert.equal(personPublished, 'blob:person-region-2');

    // 3. Asynchronous ownership across same-board remount: pending decode writes to successor scene, never disposed scene
    currentSource = 'data:image/remount-v1';
    context.resolveGeneographImageSource = () => ({
        available: true, width: 800, height: 600,
        photo: { src: currentSource, width: 800, height: 600 }
    });
    scene.imageMediaState.clear();
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    await resolve(jobs.at(-1), 'blob:remount-v1');
    assert.equal(published, 'blob:remount-v1');

    // Start replacement decode on scene1, then simulate same-board remount to successor scene2 before decode resolves
    currentSource = 'data:image/remount-v2';
    context.geneoUpdateScenePortraits(scene, boardImageDemand, 1);
    const pendingReplacementJob = jobs.at(-1);
    const scene1RequestsBefore = requests;
    scene.disposed = true;
    let scene2Requests = 0;
    const scene2 = {
        ...scene,
        disposed: false,
        imageMediaState: new Map(),
        lastCardsPlanKey: 'keep',
        lastPublishedSig: 'keep',
        frame: { request() { scene2Requests++; } }
    };
    for (const lease of scene2.portraitLeases.values()) lease.ownerScene = scene2;
    await resolve(pendingReplacementJob, 'blob:remount-v2');
    assert.equal(published, 'blob:remount-v2', 'pending replacement publishes to retained target');
    assert.equal(requests, scene1RequestsBefore, 'disposed scene receives zero frame requests');
    assert.equal(scene2Requests, 1, 'live successor scene receives frame request');
    assert.equal(scene2.imageMediaState.get('image-card')?.status, 'ready', 'live successor scene receives readiness state');
    assert.equal(scene2.lastCardsPlanKey, null);
    assert.equal(scene2.lastPublishedSig, null);

    // Pending decode completing after full disposal does NOT publish stale content
    currentSource = 'data:image/remount-v3';
    context.geneoUpdateScenePortraits(scene2, boardImageDemand, 1);
    const disposedJob = jobs.at(-1);
    scene2.disposed = true;
    const scene2RequestsBeforeDispose = scene2Requests;
    await resolve(disposedJob, 'blob:remount-v3-stale');
    assert.equal(published, 'blob:remount-v2', 'disposed scene blocks stale decode publication');
    assert.equal(scene2Requests, scene2RequestsBeforeDispose, 'disposed scene receives no stale frame request');

    scene2.disposed = false;
    context.geneoUpdateScenePortraits(scene2, [], 1);
    assert.equal(upgrade.released, true);
    assert.equal(published, null);
    assert.equal(imageJob.released, true);

    // Verify mediaPreviewLocalSource rejects opaque file:// sources and preserves blob/data/same-origin http(s)
    const mediaPreviewSrc = fs.readFileSync('src/shared/media-previews.js', 'utf8');
    const mpEnd = mediaPreviewSrc.indexOf('function mediaPreviewInlineWithinBudget');
    const mpCtx = vm.createContext({
        URL,
        document: { baseURI: 'http://127.0.0.1:8000/index.html' },
        location: { protocol: 'http:', origin: 'http://127.0.0.1:8000' }
    });
    vm.runInContext(mediaPreviewSrc.slice(0, mpEnd), mpCtx);
    assert.equal(mpCtx.mediaPreviewLocalSource('blob:http://127.0.0.1:8000/abc'), 'blob:http://127.0.0.1:8000/abc');
    assert.equal(mpCtx.mediaPreviewLocalSource('data:image/png;base64,AA=='), 'data:image/png;base64,AA==');
    assert.equal(mpCtx.mediaPreviewLocalSource('./assets/photos/silver-portrait.jpg'), 'http://127.0.0.1:8000/assets/photos/silver-portrait.jpg');
    assert.equal(mpCtx.mediaPreviewLocalSource('https://example.org/other.jpg'), '');
    const fileMpCtx = vm.createContext({
        URL,
        document: { baseURI: 'file:///E:/Geneograph/bin/index.html' },
        location: { protocol: 'file:', origin: 'null' }
    });
    vm.runInContext(mediaPreviewSrc.slice(0, mpEnd), fileMpCtx);
    assert.equal(fileMpCtx.mediaPreviewLocalSource('./assets/photos/silver-portrait.jpg'), '');

    console.log('Geneograph semantic detail, portrait reversals, image crop derivatives, and lease cleanup passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
