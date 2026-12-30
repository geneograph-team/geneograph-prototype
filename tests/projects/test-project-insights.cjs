'use strict';

const relationshipFiles = require('../people/relationship-files.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { installI18n } = require('../shared/i18n-test-context.cjs');

function readSrc(relPath)
{
    return fs.readFileSync(path.join(__dirname, '../../src', relPath), 'utf8');
}

function createInsightsContext()
{
    const context = vm.createContext({
        console,
        createRuntimeId: (() => { let n = 0; return prefix => prefix + '-test-' + ++n; })(),
        Math,
        Date,
        Map,
        Set,
        JSON,
        Number,
        String,
        Boolean,
        Array,
        Object,
        structuredClone,
        performance,
        setTimeout,
        clearTimeout,
        window: { GENEO_SEED_BOARD_ASSETS: [], addEventListener() {} },
        document: { documentElement: { lang: 'en' } },
        state: {
            language: 'en',
            projectOpen: true,
            currentProjectId: 'whiskerfield',
            activeModule: 'Projects',
            openSide: 'overview',
            peopleView: 'directory',
            peopleSide: 'people',
            geneoBoardViewports: {},
            inspectorSections: { insights: true }
        },
        icon: new Proxy({}, { get: (_t, p) => `<svg data-icon="${String(p)}"></svg>` }),
        t: value => value,
        escapeHtml: value => String(value ?? ''),
        formatProjectDate: value => String(value || '').slice(0, 10),
        timelineYearFromValue: date => date?.first?.year ? String(date.first.year) : '',
        personLifeDatesLine: person => String(person.birth?.first?.year || ''),
        cleanEditFieldValue: value => String(value ?? ''),
        sourceIdsForTarget: () => [],
        getPlaceDisplay: () => '',
        getPersonDisplayName: id =>
        {
            const person = (context.sampleData.people || []).find(p => p && p.id === id);
            return person ? `${person.given || ''} ${person.surname || ''}`.trim() : 'Unknown';
        },
        bindSearchInput(root, selector, stateKey, rerender)
        {
            root.querySelector(selector)?.addEventListener('input', event =>
            {
                context.state[stateKey] = event.target.value;
                rerender();
            });
        },
        render() {},
        getPerson(id) { return (context.sampleData.people || []).find(p => p && p.id === id) || null; },
        getPeople(projectId) { return (context.sampleData.people || []).filter(p => p && p.projectId === projectId); },
        validProjectById(id) { return (context.sampleData.projects || []).find(p => p && p.id === id) || null; },
        currentProjectId() { return context.state.currentProjectId; },
        markPrototypeSessionEdited(projectId, domains)
        {
            context.invalidateProjectReadModel(projectId, domains);
        }
    });

    context.sampleData = {
        projects: [{ id: 'whiskerfield', name: 'Test Project', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper', desc: '' }],
        people: [],
        families: [],
        places: [],
        placeSavedFilters: [],
        placeIssues: [],
        reviewDismissals: [],
        events: [],
        media: [],
        albums: [],
        archiveFolders: [],
        archiveFiles: [],
        sources: [],
        sourceLinks: [],
        noteCollections: [],
        notes: [],
        boardCollections: [],
        boards: [],
        links: [],
        activity: [],
        notifications: []
    };

    installI18n(context);
    const load = relPath => vm.runInContext(readSrc(relPath), context, { filename: path.join(__dirname, '../../src', relPath) });
    for (const file of [
        'shared/genealogy-dates.js',
        'shared/person-name-helpers.js',
        'shared/person-identity.js',
        'core/project-read-model.js',
        'shared/relationships.js',
        'shared/parentage-rules.js',
        'shared/project-read-providers.js',
        'shared/tree-seed-model.js',
        'modules/places/place-record-helpers.js',
        'modules/people/relationships.js',
        'shared/project-insights.js',
        'core/validation.js'
    ])
    {
        load(file);
    }
    return { context, load };
}

function exactDate(contextOrYear, a, b = null, c = null, d = {})
{
    if (typeof contextOrYear === 'number')
    {
        const year = contextOrYear;
        const month = a ?? null;
        const day = b ?? null;
        const { dateType = 'Exact date', calendar = 'Gregorian', second = null } = c || {};
        return {
            state: 'known',
            dateType,
            calendar,
            first: { year, month, day },
            second,
            dateLabel: second ? `${dateType} ${year}-${second.year}` : `${dateType} ${year}${month ? '-' + month : ''}${day ? '-' + day : ''}`
        };
    }
    const context = contextOrYear;
    const year = a;
    const month = b ?? null;
    const day = c ?? null;
    const { dateType = 'Exact date', calendar = 'Gregorian', second = null } = d || {};
    const base = context.normalizeGenealogyDateInput({
        state: 'known',
        dateType,
        calendar,
        first: { year, month, day },
        second
    }, dateType);
    base.placeId = null;
    base.placeText = '';
    base.address = '';
    return base;
}

function emptyTestPersonDate(context, extra = {})
{
    const base = context.emptyGenealogyDate('Exact date');
    return {
        ...base,
        placeId: null,
        placeText: '',
        address: '',
        ...extra
    };
}

function makePerson(id, overrides = {}, context = null)
{
    const emptyB = context ? emptyTestPersonDate(context) : { state: 'empty', dateType: 'Exact date', calendar: 'Gregorian', first: { year: null, month: null, day: null }, second: null };
    const emptyD = context ? emptyTestPersonDate(context, { cause: '' }) : { state: 'empty', dateType: 'Exact date', calendar: 'Gregorian', first: { year: null, month: null, day: null }, second: null };
    const {
        projectId = 'whiskerfield',
        first = 'Test',
        middle = '',
        last = 'Person',
        maiden = '',
        gender = 'unknown',
        livingStatus = 'Unknown',
        birth = emptyB,
        death = emptyD,
        events = [],
        attributes = [],
        alternativeNames = null
    } = overrides;
    return {
        id,
        projectId,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        names: { first, middle, last, maiden, prefix: '', suffix: '' },
        gender,
        livingStatus,
        birth,
        death,
        profile: { alternativeNames },
        attributes,
        events,
        notes: [],
        citations: []
    };
}

// ---------- 1. Calendar Arithmetic & All 10 Rules + Boundaries ----------
{
    const { context } = createInsightsContext();
    context.setProjectReadModelActive('whiskerfield');

    // Text-only & empty dates produce null intervals and never flag.
    assert.equal(context.dateToFeasibleInterval({ state: 'text', originalText: 'Unknown summer' }), null);
    assert.equal(context.dateToFeasibleInterval({ state: 'empty', first: { year: null, month: null, day: null } }), null);

    // Mixed Gregorian vs Julian calendars:
    // Julian 1900-03-01 == Gregorian 1900-03-14 (Julian leap day existed in 1900).
    // Person with birth Gregorian 1900-03-15 and death Julian 1900-03-01 (Gregorian 1900-03-14) -> death precedes birth by 1 day!
    context.sampleData.people = [
        makePerson('p-db', {
            first: 'Bad', last: 'Dates',
            birth: exactDate(1900, 3, 15, { calendar: 'Gregorian' }),
            death: exactDate(1900, 3, 1, { calendar: 'Julian' })
        }),
        // About/Circa within 2 years should NOT false-positive death-before-birth
        makePerson('p-circa-ok', {
            first: 'Approx', last: 'Safe',
            birth: exactDate(1900, null, null, { dateType: 'About / Circa' }),
            death: exactDate(1899, null, null, { dateType: 'About / Circa' })
        }),
        // Missing death date with livingStatus 'Deceased' should NOT fabricate conflict
        makePerson('p-nodeath', {
            first: 'NoDeath', last: 'Safe',
            livingStatus: 'Deceased',
            birth: exactDate(1900)
        }),
        // Text-only birth should NOT trigger missing-evidence warning
        makePerson('p-textonly', {
            first: 'Text', last: 'Safe',
            birth: { state: 'text', dateType: 'Exact date', calendar: 'Gregorian', first: { year: null, month: null, day: null }, second: null, originalText: 'Springtime' }
        }),
        // Long lifespan boundaries: exactly 110 years (ok) vs 111 years (flags)
        makePerson('p-age110', {
            first: 'Age110', last: 'Exact',
            birth: exactDate(1900, 5, 10),
            death: exactDate(2010, 5, 10)
        }),
        makePerson('p-age111', {
            first: 'Age111', last: 'Flagged',
            birth: exactDate(1900, 5, 10),
            death: exactDate(2011, 5, 10)
        }),
        // Open 'Before' / 'After' should NOT trigger > 110
        makePerson('p-before-safe', {
            first: 'Before', last: 'Safe',
            birth: exactDate(1900),
            death: exactDate(2050, null, null, { dateType: 'Before' })
        }),
        // Life event allowlist vs excluded posthumous BURI & unknown EVEN
        makePerson('p-lifeevents', {
            first: 'Events', last: 'Check',
            birth: exactDate(1920),
            death: exactDate(1980),
            events: [
                { id: 'ev-bapm', gedcomTag: 'BAPM', typeLabel: 'Baptism', date: exactDate(1919) },
                { id: 'ev-buri', gedcomTag: 'BURI', typeLabel: 'Burial', date: exactDate(1985) }
            ],
            attributes: [
                { id: 'attr-educ', tag: 'EDUC', fromDate: exactDate(1985), toDate: null },
                { id: 'attr-reli', tag: 'RELI', date: exactDate(1985) },
                { id: 'attr-grad', tag: 'FACT', type: 'Graduation', date: exactDate(1915) }
            ]
        }),
        // Mother & Father & Children for biological parentage & boundary tests
        makePerson('m-young', { first: 'Helena', last: 'Line', gender: 'female', birth: exactDate(1950, 6, 1) }),
        makePerson('c-young-13', { first: 'Alice', last: 'Line', birth: exactDate(1964, 5, 31) }), // mom max 13 -> flag
        makePerson('c-young-14', { first: 'Beatrice', last: 'Line', birth: exactDate(1964, 6, 1) }), // mom min 14 -> ok
        makePerson('m-old', { first: 'Margaret', last: 'Line', gender: 'female', birth: exactDate(1900, 6, 1), death: exactDate(1940, 1, 1) }),
        makePerson('c-mom-dead', { first: 'Oliver', last: 'Line', birth: exactDate(1941, 1, 1) }),
        makePerson('c-mom-50', { first: 'Clara', last: 'Line', birth: exactDate(1950, 6, 1) }), // age 50 exact -> ok
        makePerson('c-mom-51', { first: 'Diana', last: 'Line', birth: exactDate(1951, 6, 1) }), // age 51 -> flag
        makePerson('f-main', { first: 'Robert', last: 'Line', gender: 'male', birth: exactDate(1900, 5, 31), death: exactDate(1950, 5, 31) }),
        makePerson('c-dad-65', { first: 'Edward', last: 'Line', birth: exactDate(1965, 5, 31) }), // age 65 -> ok (also posthumous flag)
        makePerson('c-dad-66', { first: 'Frederick', last: 'Line', birth: exactDate(1966, 5, 31) }), // age 66 -> flag
        // Posthumous paternity exact 9 calendar months boundary (1950-05-31 + 9 months = 1951-02-28)
        makePerson('c-post-safe', { first: 'George', last: 'Line', birth: exactDate(1951, 2, 27) }), // < 9 mo -> ok
        makePerson('c-post-flag', { first: 'Henry', last: 'Line', birth: exactDate(1951, 2, 28) }), // >= 9 mo -> flag
        // Adoptive parent born after child (must NOT flag!) & Ambiguous role parent (gender vs hint conflict -> skip mother/father warning!)
        makePerson('p-adopt-after', { first: 'AdoptParent', last: 'Safe', gender: 'female', birth: exactDate(2010) }),
        makePerson('c-adopt', { first: 'AdoptChild', last: 'Safe', birth: exactDate(1990) }),
        makePerson('p-ambig', { first: 'AmbigParent', last: 'Safe', gender: 'male', birth: exactDate(1900) }),
        makePerson('c-ambig', { first: 'AmbigChild', last: 'Safe', birth: exactDate(1905) }),
        // Spouse marriage outside lifespan + young marriage age
        makePerson('s-husband', { first: 'Husband', last: 'Spouse', gender: 'male', birth: exactDate(1920, 4, 10), death: exactDate(1970, 1, 1) }),
        makePerson('s-wife', { first: 'Wife', last: 'Spouse', gender: 'female', birth: exactDate(1930, 4, 10) }),
        // Conservative duplicates:
        // Pair A/B: same name + same birth year + same birthplace -> Flag!
        makePerson('dup-a', { first: 'Arthur', last: 'Pendleton', gender: 'male', birth: { ...exactDate(1885), placeText: 'Pawford' } }),
        makePerson('dup-b', { first: 'Arthur', last: 'Pendleton', gender: 'male', birth: { ...exactDate(1885), placeText: 'Pawford, UK' } }),
        // Pair near-A/B: one letter apart in the surname, about 1850 and 1851, same
        // birthplace and no shared parent -> Flag! (#1042)
        makePerson('near-a', { first: 'Walter', last: 'Smith', gender: 'male', birth: { ...exactDate(1850, null, null, { dateType: 'About / Circa' }), placeText: 'Catford' } }),
        makePerson('near-b', { first: 'Walter', last: 'Smyth', gender: 'male', birth: { ...exactDate(1851), placeText: 'Catford' } }),
        // Pair C/D: same name ONLY, no dates/places/parents -> Must NOT flag!
        makePerson('nodup-c', { first: 'Thomas', last: 'Wright', gender: 'male' }),
        makePerson('nodup-d', { first: 'Thomas', last: 'Wright', gender: 'male' }),
        // Pair E/F: same name + conflicting gender -> Must NOT flag!
        makePerson('nodup-e', { first: 'Jordan', last: 'Blake', gender: 'male', birth: exactDate(1910) }),
        makePerson('nodup-f', { first: 'Jordan', last: 'Blake', gender: 'female', birth: exactDate(1910) })
    ];

    context.sampleData.families = [
        {
            id: 'fam-m-young', projectId: 'whiskerfield', partnerAId: '', partnerBId: 'm-young', partnerARoleHint: '', partnerBRoleHint: 'WIFE',
            relationshipType: 'Single parent', childIds: ['c-young-13', 'c-young-14'],
            parentChildTypes: { 'm-young|c-young-13': 'Biological', 'm-young|c-young-14': 'Biological' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: []
        },
        {
            id: 'fam-m-old', projectId: 'whiskerfield', partnerAId: '', partnerBId: 'm-old', partnerARoleHint: '', partnerBRoleHint: 'WIFE',
            relationshipType: 'Single parent', childIds: ['c-mom-dead', 'c-mom-50', 'c-mom-51'],
            parentChildTypes: { 'm-old|c-mom-dead': 'Biological', 'm-old|c-mom-50': 'Biological', 'm-old|c-mom-51': 'Biological' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: []
        },
        {
            id: 'fam-dad', projectId: 'whiskerfield', partnerAId: 'f-main', partnerBId: '', partnerARoleHint: 'HUSB', partnerBRoleHint: '',
            relationshipType: 'Single parent', childIds: ['c-dad-65', 'c-dad-66', 'c-post-safe', 'c-post-flag'],
            parentChildTypes: { 'f-main|c-dad-65': 'Biological', 'f-main|c-dad-66': 'Biological', 'f-main|c-post-safe': 'Biological', 'f-main|c-post-flag': 'Biological' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: []
        },
        {
            id: 'fam-adopt', projectId: 'whiskerfield', partnerAId: '', partnerBId: 'p-adopt-after', partnerARoleHint: '', partnerBRoleHint: 'WIFE',
            relationshipType: 'Single parent', childIds: ['c-adopt'],
            parentChildTypes: { 'p-adopt-after|c-adopt': 'Adoptive' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: []
        },
        // Gender male vs WIFE role hint -> ambiguous role (Rule 4 role-neutral STILL flags born after? Here p-ambig born 1900 < 1905; Rules 5/6/10 skip ambiguous role!)
        {
            id: 'fam-ambig', projectId: 'whiskerfield', partnerAId: '', partnerBId: 'p-ambig', partnerARoleHint: '', partnerBRoleHint: 'WIFE',
            relationshipType: 'Single parent', childIds: ['c-ambig'],
            parentChildTypes: { 'p-ambig|c-ambig': 'Biological' },
            events: [], attributes: [], notes: [], citations: [], mediaIds: []
        },
        // Marriage: 1933-04-09 -> wife max 2, wait: husband age 12 (<14); 1971 -> after husband's 1970 death; DIV before wife's birth 1929
        {
            id: 'fam-spouse', projectId: 'whiskerfield', partnerAId: 's-husband', partnerBId: 's-wife', partnerARoleHint: 'HUSB', partnerBRoleHint: 'WIFE',
            relationshipType: 'Married', childIds: [], parentChildTypes: {},
            events: [
                { id: 'ev-marr-young', gedcomTag: 'MARR', date: exactDate(1933, 4, 9) },
                { id: 'ev-marr-dead', gedcomTag: 'MARR', date: exactDate(1971, 1, 1) },
                { id: 'ev-div-early', gedcomTag: 'DIV', date: exactDate(1929, 1, 1) }
            ],
            attributes: [], notes: [], citations: [], mediaIds: []
        }
    ];

    context.invalidateProjectReadModel('whiskerfield', ['people', 'families', 'places']);
    const snap = context.runProjectInsightsScanSync('whiskerfield');
    const byRuleAndKey = new Set(snap.activeFindings.map(f => `${f.ruleId}|${f.targetKey}`));

    assert.ok(byRuleAndKey.has('death-before-birth|person:p-db'), 'Mixed Gregorian/Julian death before birth must flag');
    assert.ok(!byRuleAndKey.has('death-before-birth|person:p-circa-ok'), 'About/Circa ±2yr tolerance prevents false death-before-birth');
    assert.ok(!byRuleAndKey.has('death-before-birth|person:p-nodeath'));
    assert.ok(!byRuleAndKey.has('death-before-birth|person:p-textonly'));

    assert.ok(!byRuleAndKey.has('unusually-long-lifespan|person:p-age110'), 'Exact 110 years must NOT flag (>110 strictly)');
    assert.ok(byRuleAndKey.has('unusually-long-lifespan|person:p-age111'), '111 years must flag');
    assert.ok(!byRuleAndKey.has('unusually-long-lifespan|person:p-before-safe'), 'Open Before bound must not flag >110');

    assert.ok(byRuleAndKey.has('life-event-outside-lifespan|person:p-lifeevents|event:ev-bapm'), 'Baptism before birth flags');
    assert.ok(byRuleAndKey.has('life-event-outside-lifespan|person:p-lifeevents|event:attr-educ:from'), 'Education after death flags');
    assert.ok(!byRuleAndKey.has('life-event-outside-lifespan|person:p-lifeevents|event:ev-buri'), 'Posthumous BURI excluded');
    assert.ok(!byRuleAndKey.has('life-event-outside-lifespan|person:p-lifeevents|event:attr-reli'), 'Non-living RELI excluded');

    assert.ok(byRuleAndKey.has('biological-parent-under-14|parent:m-young|child:c-young-13|family:fam-m-young'));
    assert.ok(!byRuleAndKey.has('biological-parent-under-14|parent:m-young|child:c-young-14|family:fam-m-young'));
    assert.ok(!byRuleAndKey.has('biological-parent-over-50|parent:m-old|child:c-mom-50|family:fam-m-old'));
    assert.ok(byRuleAndKey.has('biological-parent-over-50|parent:m-old|child:c-mom-51|family:fam-m-old'));
    assert.ok(byRuleAndKey.has('biological-mother-deceased-before-childbirth|mother:m-old|child:c-mom-dead|family:fam-m-old'));
    assert.ok(byRuleAndKey.has('biological-parent-over-50|parent:f-main|child:c-dad-65|family:fam-dad'));
    assert.ok(byRuleAndKey.has('biological-parent-over-50|parent:f-main|child:c-dad-66|family:fam-dad'));

    assert.ok(!byRuleAndKey.has('possible-posthumous-paternity|father:f-main|child:c-post-safe|family:fam-dad'), 'Feb 27 < 9 mo must NOT flag');
    assert.ok(byRuleAndKey.has('possible-posthumous-paternity|father:f-main|child:c-post-flag|family:fam-dad'), 'Feb 28 == 9 calendar months inclusive MUST flag');

    assert.ok(!byRuleAndKey.has('biological-parent-born-after-child|parent:p-adopt-after|child:c-adopt|family:fam-adopt'), 'Non-biological adoptive link excluded');
    assert.ok(!byRuleAndKey.has('biological-parent-under-14|parent:p-ambig|child:c-ambig|family:fam-ambig'), 'Ambiguous role skips role-specific threshold');

    assert.ok(byRuleAndKey.has('marriage-outside-lifespan|person:s-husband|family:fam-spouse|event:ev-marr-dead'));
    assert.ok(byRuleAndKey.has('unusually-young-marriage-age|person:s-husband|family:fam-spouse|event:ev-marr-young'));
    assert.ok(byRuleAndKey.has('unusually-young-marriage-age|person:s-wife|family:fam-spouse|event:ev-marr-young'));
    assert.ok(byRuleAndKey.has('life-event-outside-lifespan|person:s-wife|family:fam-spouse|event:ev-div-early'));
    // Ensure MARR does NOT also emit redundant life-event-outside-lifespan
    assert.ok(!snap.activeFindings.some(f => f.ruleId === 'life-event-outside-lifespan' && f.targetRefs.eventIds.includes('event-fam-spouse-ev-marr-dead')));
    // Findings name timeline rows, so a dismissal passes detached validation (#1034).
    assert.deepEqual([...snap.activeFindings.find(f => f.ruleId === 'marriage-outside-lifespan' && f.targetKey === 'person:s-husband|family:fam-spouse|event:ev-marr-dead').targetRefs.eventIds], ['event-fam-spouse-ev-marr-dead']);
    assert.deepEqual([...(snap.activeFindings.find(f => f.ruleId === 'life-event-outside-lifespan' && f.targetKey === 'person:p-lifeevents|event:attr-grad')?.targetRefs.eventIds || [])], ['event-attr-grad'], 'a Graduation fact is checked by its stored type');

    // Duplicates
    assert.equal(snap.activeFindings.filter(f => f.ruleId === 'potential-duplicate-people').length, 2);
    assert.ok(byRuleAndKey.has('potential-duplicate-people|pair:dup-a|dup-b'));
    assert.ok(byRuleAndKey.has('potential-duplicate-people|pair:near-a|near-b'), 'Smith and Smyth share a near-surname bucket');
    assert.equal(snap.byPersonId.get('dup-a').some(f => f.ruleId === 'potential-duplicate-people'), true);
    assert.equal(snap.byPersonId.get('dup-b').some(f => f.ruleId === 'potential-duplicate-people'), true);

    // Biological parent born after child explicitly
    context.sampleData.people.push(
        makePerson('p-born-after', { first: 'Future', last: 'Dad', gender: 'male', birth: exactDate(1990) }),
        makePerson('c-older', { first: 'Older', last: 'Child', birth: exactDate(1985) })
    );
    context.sampleData.families.push({
        id: 'fam-after', projectId: 'whiskerfield', partnerAId: 'p-born-after', partnerBId: '', partnerARoleHint: 'HUSB', partnerBRoleHint: '',
        relationshipType: 'Single parent', childIds: ['c-older'], parentChildTypes: { 'p-born-after|c-older': 'Biological' },
        events: [], attributes: [], notes: [], citations: [], mediaIds: []
    });
    context.invalidateProjectReadModel('whiskerfield', ['people', 'families']);
    const snap2 = context.runProjectInsightsScanSync('whiskerfield');
    assert.ok(snap2.activeFindings.some(f => f.ruleId === 'biological-parent-born-after-child' && f.primaryPersonId === 'p-born-after'));
    assert.ok(!snap2.activeFindings.some(f => f.ruleId === 'biological-parent-under-14' && f.targetKey.includes('p-born-after')), 'Parent born after child should not duplicate <14 warning');
}

// ---------- 2. Dismissals (Unrelated vs Evidence Edit), Rule Toggles, Orphan Pruning & #341 Exclusion ----------
{
    const { context } = createInsightsContext();
    context.sampleData.people = [
        makePerson('p-d1', { first: 'Bad', last: 'Person', birth: exactDate(1920), death: exactDate(1910) })
    ];
    const snap1 = context.runProjectInsightsScanSync('whiskerfield');
    assert.equal(snap1.counts.active, 1);
    const finding = snap1.activeFindings[0];

    // Dismissing does NOT add any Recent activity entry (#341 exclusion)
    assert.equal(context.dismissProjectInsight('whiskerfield', finding), true);
    assert.equal(context.sampleData.activity.length, 0);
    assert.equal(context.sampleData.reviewDismissals.length, 1);
    let snap2 = context.getProjectInsightsSnapshot('whiskerfield', { scheduleIfMissing: false });
    assert.equal(snap2.counts.active, 0);
    assert.equal(snap2.counts.dismissed, 1);

    // Unrelated edit (e.g., changing first name) keeps death-before-birth dismissal active!
    context.sampleData.people[0].names.first = 'Renamed';
    snap2 = context.runProjectInsightsScanSync('whiskerfield');
    assert.equal(snap2.counts.active, 0);
    assert.equal(snap2.counts.dismissed, 1);

    // Material evidence change (changing death date to 1905) alters fingerprint and reactivates finding!
    context.sampleData.people[0].death = exactDate(1905);
    snap2 = context.runProjectInsightsScanSync('whiskerfield');
    assert.equal(snap2.counts.active, 1, 'Changed evidence must reactivate dismissed finding');
    assert.equal(snap2.counts.dismissed, 0);

    // Rule toggle preserves applicable dismissals for warning rules
    context.sampleData.people = [
        makePerson('p-w1', { first: 'Old', last: 'Centenarian', birth: exactDate(1800), death: exactDate(1920) })
    ];
    context.sampleData.reviewDismissals = [];
    let warnSnap = context.runProjectInsightsScanSync('whiskerfield');
    assert.equal(warnSnap.counts.warnings, 1);
    assert.equal(context.dismissProjectInsight('whiskerfield', warnSnap.activeFindings[0]), true);
    // Disable rule -> dismissal record MUST stay preserved
    context.setProjectWarningRuleEnabled('whiskerfield', 'unusually-long-lifespan', false);
    assert.equal(context.sampleData.reviewDismissals.length, 1);
    assert.equal(context.sampleData.projects[0].reviewSettings.disabledWarningRules[0], 'unusually-long-lifespan');
    // Re-enable rule -> dismissal still holds!
    context.setProjectWarningRuleEnabled('whiskerfield', 'unusually-long-lifespan', true);
    warnSnap = context.runProjectInsightsScanSync('whiskerfield');
    assert.equal(warnSnap.counts.warnings, 0);
    assert.equal(warnSnap.counts.dismissed, 1);

    // Deleting person prunes orphaned dismissal
    context.sampleData.people = [];
    assert.equal(context.pruneOrphanedReviewDismissals('whiskerfield'), 1);
    assert.equal(context.sampleData.reviewDismissals.length, 0);
}

// ---------- 3. Review Metadata Validation Contract ----------
{
    const { context } = createInsightsContext();
    const owned = vm.runInContext('PROJECT_OWNED_COLLECTIONS', context);
    const draftCols = vm.runInContext('PROJECT_DRAFT_COLLECTIONS', context);
    assert.ok(owned.includes('reviewDismissals'));
    assert.ok(draftCols.includes('reviewDismissals'));

    context.sampleData.people = [
        makePerson('old-a', { first: 'Arthur', last: 'Pendleton', gender: 'male', birth: { ...exactDate(context, 1885), placeText: 'Pawford' } }, context),
        makePerson('old-b', { first: 'Arthur', last: 'Pendleton', gender: 'male', birth: { ...exactDate(context, 1885), placeText: 'Pawford' } }, context)
    ];
    const snap = context.runProjectInsightsScanSync('whiskerfield');
    const dupFinding = snap.activeFindings.find(f => f.ruleId === 'potential-duplicate-people');
    assert.ok(dupFinding);
    context.dismissProjectInsight('whiskerfield', dupFinding);
    context.setProjectWarningRuleEnabled('whiskerfield', 'unusually-long-lifespan', false);

    // Validate original project draft with prepareProjectDraft
    const rawProject = structuredClone(context.sampleData.projects[0]);
    const rawRecords = {
        people: structuredClone(context.sampleData.people),
        families: [],
        places: [],
        reviewDismissals: structuredClone(context.sampleData.reviewDismissals)
    };
    const valid = context.prepareProjectDraft(rawProject, rawRecords);
    assert.deepEqual(Array.from(valid.errors), []);

    // Reject invalid reviewSettings & invalid reviewDismissals
    const badSettings = context.prepareProjectDraft(
        { ...rawProject, reviewSettings: { disabledWarningRules: ['death-before-birth'] } },
        rawRecords
    );
    assert.ok(badSettings.errors.length > 0, 'Must reject disabling a contradiction rule in reviewSettings');

    const badRef = context.prepareProjectDraft(rawProject, {
        ...rawRecords,
        reviewDismissals: [{ ...rawRecords.reviewDismissals[0], targetRefs: { personIds: ['old-a', 'missing-id'] } }]
    });
    assert.ok(badRef.errors.length > 0, 'Must reject dangling personId in reviewDismissals');
}

// Deterministic GEDCOM of about 6,500 people in three-generation blocks: a couple,
// their two children, the elder child's spouse and two grandchildren. A few blocks carry
// one prepared case each: a father over 50, a very young marriage, a duplicate person or a death before birth.
function largeProjectGedcom(blocks = 926)
{
    const people = [];
    const families = [];
    const person = (id, surname, sex, birth, death, links) => people.push(
        `0 @${id}@ INDI`, `1 NAME Person /${surname}/`, `1 SEX ${sex}`,
        '1 BIRT', `2 DATE 4 APR ${birth}`, '1 DEAT', `2 DATE 5 MAY ${death}`, ...links);
    for (let i = 0; i < blocks; i += 1)
    {
        const year = 1700 + i * 7 % 220;
        const prepared = i % 100;
        const id = n => `I${i}_${n}`;
        // Steps of 11 keep any two surnames at least two digits apart, so they are never near matches.
        const surname = n => String(10000 + (i * 7 + n) * 11);
        const [first, second] = [`F${i}_1`, `F${i}_2`];
        const fatherBirth = prepared === 1 ? year - 30 : year;
        person(id(0), surname(0), 'M', fatherBirth, year + 40, [`1 FAMS @${first}@`]);
        person(id(1), surname(1), 'F', year + 2, year + 72, [`1 FAMS @${first}@`]);
        person(id(2), surname(2), 'M', year + 25, year + 90, [`1 FAMC @${first}@`, `1 FAMS @${second}@`]);
        person(id(3), surname(3), 'F', year + 27, year + (prepared === 4 ? 20 : 95), [`1 FAMC @${first}@`]);
        person(id(4), surname(4), 'F', year + 26, year + 96, [`1 FAMS @${second}@`]);
        person(id(5), surname(5), 'M', year + 50, year + 110, [`1 FAMC @${second}@`]);
        // The younger grandchild repeats the elder one's name and birth date.
        person(id(6), surname(prepared === 3 ? 5 : 6), 'M', year + (prepared === 3 ? 50 : 52), year + 110, [`1 FAMC @${second}@`]);
        families.push(
            `0 @${first}@ FAM`, `1 HUSB @${id(0)}@`, `1 WIFE @${id(1)}@`, `1 CHIL @${id(2)}@`, `1 CHIL @${id(3)}@`,
            '1 MARR', `2 DATE 6 JUN ${year + (prepared === 2 ? 12 : 24)}`,
            `0 @${second}@ FAM`, `1 HUSB @${id(2)}@`, `1 WIFE @${id(4)}@`, `1 CHIL @${id(5)}@`, `1 CHIL @${id(6)}@`,
            '1 MARR', `2 DATE 6 JUN ${year + 48}`);
    }
    return ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8', ...people, ...families, '0 TRLR'].join('\n');
}

// ---------- 4. Whiskerfield Seed Sanity & Cancellation / Async Parity + Large-project Benchmark ----------
(async () =>
{
    const { context, load } = createInsightsContext();
    const seedVm = vm.createContext({});
    for (const file of ['sample-data', 'whiskerfield-genealogy']) vm.runInContext(readSrc('seed/' + file + '.js'), seedVm);
    Object.assign(context.sampleData, structuredClone(vm.runInContext('sampleData', seedVm)));
    context.setProjectReadModelActive('whiskerfield');
    const syncSnap = context.runProjectInsightsScanSync('whiskerfield');
    assert.ok(syncSnap.metrics.personCount >= 10, `Expected seeded Whiskerfield people, got ${syncSnap.metrics.personCount}`);
    // The sample carries five prepared cases for the Review Center and nothing else.
    assert.deepEqual(Array.from(syncSnap.activeFindings, f => f.ruleId).sort(), [
        'biological-parent-over-50', 'death-before-birth', 'life-event-outside-lifespan',
        'marriage-outside-lifespan', 'potential-duplicate-people'
    ]);

    // Cooperative async scan parity & project-switch cancellation
    context.sampleData.projects.push({ id: 'p-other', name: 'Other', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper', desc: '' });
    context.scheduleProjectInsightsScan('whiskerfield', { reason: 'open' });
    context.disposeProjectReadModel(); // switches generation / cancels immediately
    assert.equal(context.getProjectInsightsSnapshot('whiskerfield', { scheduleIfMissing: false }), null, 'disposeProjectReadModel must cancel active scan');

    // Large-project performance benchmark
    load('modules/people/person-form-fields.js');
    load('modules/people/person-editor.js');
    relationshipFiles.files('relationship-editor').forEach(file => load(file + '.js'));
    load('modules/archive/archive-sources.js');
    load('shared/file-formats.js');
    load('modules/archive/archive-documents.js');
    require('./gedcom-files.cjs').files.forEach(file => load(file + '.js'));
    const largeProject = { id: 'p-large', name: 'Large', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'tree', desc: '' };
    context.sampleData.projects.push(largeProject);
    const mapped = context.mapGedcomImport(context.parseGedcomImport(largeProjectGedcom()), largeProject);
    assert.ok(mapped && mapped.records, `Large GEDCOM import errors: ${JSON.stringify(mapped && mapped.errors)}`);
    context.sampleData.people.push(...mapped.records.people);
    context.sampleData.families.push(...mapped.records.families);
    context.sampleData.places.push(...mapped.records.places);
    context.state.currentProjectId = 'p-large';
    context.setProjectReadModelActive('p-large');
    context.invalidateProjectReadModel('p-large', ['people', 'families', 'places']);

    const largeSnap = context.runProjectInsightsScanSync('p-large');
    assert.equal(largeSnap.status, 'current');
    assert.ok(largeSnap.metrics.personCount === 6482, `Expected 6482 people, got ${largeSnap.metrics.personCount}`);
    console.log(
        `test-project-insights: large-project benchmark (${largeSnap.metrics.personCount} people, ${largeSnap.metrics.familyCount} families, `
        + `${largeSnap.metrics.duplicatePairsEvaluated} dup pairs) finished in ${largeSnap.metrics.durationMs.toFixed(1)} ms `
        + `[contradictions=${largeSnap.counts.contradictions}, warnings=${largeSnap.counts.warnings}]`
    );
    assert.ok(largeSnap.metrics.durationMs < 2000, `Expected large-project scan under 2000ms, got ${largeSnap.metrics.durationMs}ms`);

    // 5-phase cooperative sliced setup + evaluation metrics check
    const slicedJob = context.createInsightsJobState('p-large', vm.runInContext('projectReadGeneration', context));
    let slicedDone = false;
    while (!slicedDone) slicedDone = context.stepInsightsJob(slicedJob, 1);
    assert.ok(slicedJob.sliceCount > 1, `Expected multi-slice execution under 1ms budget, got ${slicedJob.sliceCount}`);
    const finalizedSliced = context.finalizeInsightsJobSnapshot(slicedJob, 'test');
    assert.equal(finalizedSliced.metrics.mode, 'full');
    assert.ok(finalizedSliced.metrics.setupMs >= 0 && finalizedSliced.metrics.evalMs >= 0, 'Must measure setupMs and evalMs separately');

    // Review Center UX rework, localization, freshness & incremental parity checks
    const noopEl = () => ({
        classList: { remove() {}, add() {}, toggle() {} },
        innerHTML: '',
        scrollTop: 0,
        querySelector: () => null,
        querySelectorAll: () => []
    });
    context.workspace = noopEl();
    context.sidebar = noopEl();
    context.main = noopEl();
    context.sampleData.peopleSavedViews = [];
    context.appNavigationObserve = () => {};
    context.appNavigationMarkIntent = () => {};
    context.replaceSharedSearchMarkup = (root, html) => { root.innerHTML = html; };
    context.bindPeopleSidebar = () => {};
    context.renderModuleTipCard = () => '';
    context.bindToasts = () => {};
    context.appPerf = { enabled: () => true, currentDetailed: () => null, run: (_m, _k, fn) => fn(), count() {}, span() {}, now: () => 0, recordLifecycle() {}, recordDomain() {}, recordProvider() {} };
    load('shared/filter-fields.js');
    load('shared/module-toolbar.js');
    load('shared/side-panels.js');
    load('modules/people/review-center.js');
    load('modules/people/directory.js');
    // The bell tells about problems until the Review center has shown them.
    let bellLabel = '';
    context.topbar = { querySelectorAll: () => [], querySelector: () => ({ setAttribute(_name, value) { bellLabel = value; } }) };
    context.state.projectOpen = true;
    context.document.querySelector ??= () => null;
    load('core/notifications.js');
    assert.equal(context.newProblemCount(), largeSnap.counts.active);
    context.refreshNotifications();
    assert.equal(bellLabel, 'New notifications');
    context.peopleProjectHasPeople = () => true;
    context.state.peopleView = 'directory';
    context.state.peopleSide = 'review';
    context.renderPersonAvatar = (_person, className) => `<div class="${className}"></div>`;
    context.renderPeople('render');
    assert.match(context.main.innerHTML, /app-review-shell/, 'Review Center should render .app-review-shell');
    assert.equal(context.newProblemCount(), 0);
    assert.equal(bellLabel, 'Notifications');
    assert.doesNotMatch(context.main.innerHTML, /id="peopleReviewFilterButton"/, 'Review Center should omit shared Filters trigger');
    assert.doesNotMatch(context.main.innerHTML, /data-review-rule-filter/, 'Toolbar rule dropdown must be removed');
    assert.match(context.main.innerHTML, /data-review-group="__dismissed__"/, 'Dismissed group must be present by default');
    assert.match(context.sidebar.innerHTML, /data-people-side="review"/, 'People sidebar should expose Review center link');

    assert.doesNotMatch(context.main.innerHTML, /app-review-row-role|app-review-summary-meta/);
    assert.match(context.main.innerHTML, /data-review-open-profile/);
    const legacy = context.getProjectDisabledWarningRules({ reviewSettings: { disabledWarningRules: ['unusual-biological-parent-age'] } });
    assert.deepEqual([...legacy], ['biological-parent-under-14', 'biological-parent-over-50']);
    const age = largeSnap.activeFindings.find(f => f.ruleId === 'biological-parent-over-50');
    assert.ok(age);
    const oldDismissals = context.sampleData.reviewDismissals;
    context.sampleData.reviewDismissals = [{ projectId: age.projectId, ruleId: 'unusual-biological-parent-age',
        targetKey: age.targetKey, ruleVersion: age.ruleVersion, evidenceFingerprint: age.evidenceFingerprint }];
    assert.equal(context.buildProjectedSnapshot(age.projectId, 1, [age], 'current').dismissedFindings.length, 1);
    context.sampleData.reviewDismissals = oldDismissals;

    const duplicate = largeSnap.activeFindings.find(f => f.duplicateComparison);
    let dialog = '';
    context.openModal = html => { dialog = html; };
    context.modalBackdrop = { querySelectorAll: () => [], querySelector: () => null };
    context.openReviewComparison(duplicate.projectId, duplicate);
    assert.equal((dialog.match(/data-review-edit-person/g) || []).length, 2);
    assert.match(dialog, /review-pair/);
    assert.match(dialog, /data-distinct/);
    assert.match(dialog, /data-merge-people/);
    assert.doesNotMatch(dialog, /\[object Object\]/);
    assert.equal((dialog.match(/data-review-show-tree/g) || []).length, 2);
    assert.ok((dialog.match(/data-review-open-profile/g) || []).length >= 4);
    assert.doesNotMatch(dialog, /Recorded evidence|<ul>|{{reasons}}/);
    const originalLookup = context.getPerson;
    const { leftId, rightId } = duplicate.duplicateComparison;
    const left = { ...originalLookup(leftId), birth: exactDate(context, 1838), death: null };
    const right = { ...originalLookup(rightId), birth: exactDate(context, 1836), death: exactDate(context, 1841) };
    context.getPerson = id => id === leftId ? left : id === rightId ? right : originalLookup(id);
    const comparison = context.renderDuplicateComparisonCard(duplicate);
    assert.match(comparison, /differs[^>]*>\s*<span data-user-content>1838<\/span><span data-user-content>1836/);
    assert.match(comparison, /<h4>Birth date<span>Different<\/span><\/h4>/);
    assert.match(comparison, /<h4>Death date<\/h4>/);
    assert.match(comparison, /review-missing">Not recorded<\/span><span data-user-content>1841/);
    right.birth = left.birth;
    const same = context.renderDuplicateComparisonCard(duplicate);
    assert.equal((same.match(/<span data-user-content>1838</g) || []).length, 2);
    assert.doesNotMatch(same, /differs/);
    // A locality and its fuller name are the same place, as in the finding (#1042).
    left.birth = { ...left.birth, placeId: null, placeText: 'Pawford' };
    right.birth = { ...right.birth, placeId: null, placeText: 'Pawford, UK' };
    const locality = context.renderDuplicateComparisonCard(duplicate);
    assert.match(locality, /<h4>Birth place<\/h4>/);
    assert.doesNotMatch(locality, /differs/);
    right.birth = { ...right.birth, placeText: 'Catford' };
    assert.match(context.renderDuplicateComparisonCard(duplicate), /<h4>Birth place<span>Different<\/span><\/h4>/);
    context.getPerson = originalLookup;
    const sameName = { ...left, id: 'other' };
    const familyHtml = context.renderReviewRelatives(
        { parents: [left, right], siblings: [] }, { parents: [sameName, right], siblings: [] });
    assert.equal((familyHtml.match(/class="review-pair"/g) || []).length, 2, 'Shared and other relatives use the same rows');
    assert.equal((familyHtml.match(/class="review-shared"/g) || []).length, 2, 'A shared relative is marked on both sides');
    assert.doesNotMatch(familyHtml, /Siblings/);
    // The empty label appears once, on the first row of an empty side (#1043).
    const relativeCells = (a, b) => [...context.renderReviewRelatives({ parents: a, children: [] }, { parents: b, children: [] })
        .matchAll(/<button|<span class="review-missing">([^<]*)<\/span>|<span><\/span>/g)]
        .map(([cell, label]) => label || (cell === '<button' ? 'person' : ''));
    assert.deepEqual(relativeCells([], [left, right]), ['Not recorded', 'person', '', 'person']);
    assert.deepEqual(relativeCells([left, right], []), ['person', 'Not recorded', 'person', '']);
    assert.deepEqual(relativeCells([left], [sameName, right]), ['person', 'person', '', 'person'],
        'A side with fewer relatives has blank cells, not the label');
    assert.deepEqual(relativeCells([left], [left, right]), ['person', 'person', '', 'person'],
        'A side whose only relative is shared is not empty');
    assert.equal(context.renderReviewRelatives({ parents: [], children: [] }, { parents: [], children: [] }), '');
    context.bindGenealogyDateFields = () => {};
    context.renderGenealogyDateField = id => '<input id="' + id + '">';
    context.modalBackdrop.querySelector = () => ({ addEventListener() {} });
    context.openReviewComparison(age.projectId, age);
    assert.match(dialog, /data-save-review-dates/);
    assert.equal((dialog.match(/<input id="reviewDate/g) || []).length, 2);
    const youngMarriage = largeSnap.activeFindings.find(f => f.ruleId === 'unusually-young-marriage-age');
    assert.equal(context.reviewPrimaryActionForFinding(youngMarriage).kind, 'dates');
    const targets = context.reviewDateTargets(youngMarriage.projectId, youngMarriage);
    assert.equal(targets[0].record.id, youngMarriage.primaryPersonId);
    assert.equal(targets[0].key, 'birth');
    assert.equal(targets[1].record.gedcomTag, 'MARR');
    assert.equal(targets[1].family.id, youngMarriage.targetRefs.familyIds[0]);
    context.openReviewComparison(youngMarriage.projectId, youngMarriage);
    assert.doesNotMatch(dialog, /data-review-manage-rel/);
    assert.doesNotMatch(dialog, /data-distinct/);

    // Exercise both edits as one save, without mutating the large project.
    {
        const { context: edit, load: loadEditor } = createInsightsContext();
        loadEditor('modules/people/review-center.js');
        const person = { id: 'a', projectId: 'whiskerfield', birth: { ...exactDate(edit, 1800), placeText: 'York' } };
        const event = { id: 'm', gedcomTag: 'MARR', date: exactDate(edit, 1812), placeText: 'Leeds' };
        const family = { id: 'f', projectId: 'whiskerfield', partnerAId: 'a', events: [event] };
        edit.sampleData.people = [person];
        edit.sampleData.families = [family];
        const finding = { ...youngMarriage, targetRefs: { personIds: ['a'], familyIds: ['f'], eventIds: ['event-f-m'] } };
        const inputs = [exactDate(edit, 1799), null];
        let dirty;
        const domains = new Set();
        Object.assign(edit, {
            peopleDisplayPersonName: p => p.id, peopleText: key => key, showToast() {},
            collectGenealogyDateField: id => inputs[id], partnerRelationshipStartEvent: () => event,
            partnerRelationshipEndEvent: () => null, recordProjectActivity() {},
            recordProjectMutation: (_, project, domain) => domains.add(domain),
            rebuildSampleEventsAndPruneSourceLinks() {}, markPrototypeProjectsEdited() {},
            notifyProjectInsightsDirty: (_, refs) => { dirty = refs; },
            closeModal() {}, renderActiveModulePreservingView() {}
        });
        const fields = edit.reviewDateTargets('whiskerfield', finding).map((field, id) => ({
            ...field, id, original: JSON.stringify(field.record[field.key])
        }));
        edit.saveReviewDates('whiskerfield', finding, fields);
        assert.equal(person.birth.first.year, 1800, 'Invalid second field must prevent partial writes');
        inputs[1] = exactDate(edit, 1820);
        event.date = exactDate(edit, 1814);
        edit.saveReviewDates('whiskerfield', finding, fields);
        assert.equal(event.date.first.year, 1814);
        assert.equal(domains.size, 0);
        event.date = exactDate(edit, 1812);
        edit.saveReviewDates('whiskerfield', finding, fields);
        assert.equal(person.birth.first.year, 1799);
        assert.equal(person.birth.placeText, 'York');
        assert.equal(event.date.first.year, 1820);
        assert.equal(event.placeText, 'Leeds');
        assert.deepEqual([...domains].sort(), ['families', 'people']);
        assert.deepEqual([...dirty.personIds], ['a']);
        assert.deepEqual([...dirty.familyIds], ['f']);
    }

    // Explicit group collapse persistence
    vm.runInContext(`
        peopleReviewUiState.groupOpenState.set('potential-duplicate-people', false);
    `, context);
    context.renderPeopleReviewCenter();
    assert.match(context.main.innerHTML, /data-review-group="__dismissed__"/, 'Re-render must retain Dismissed group');
    assert.doesNotMatch(context.main.innerHTML, /data-review-group="potential-duplicate-people"[^>]*open/, 'Explicitly collapsed group must stay collapsed');

    // A warning rule change, a dismissal and a restore update the sidebar badge at once (#1028)
    {
        const projectId = duplicate.projectId;
        const badge = { textContent: 'stale', hidden: true };
        const originalQuery = context.sidebar.querySelector;
        context.sidebar.querySelector = selector => selector === '[data-people-review-badge]' ? badge : null;
        const counts = () => context.getProjectInsightsSnapshot(projectId, { scheduleIfMissing: false }).counts;
        const expectBadge = (expected, message) =>
        {
            context.renderPeopleReviewCenter();
            assert.equal(counts().active, expected, message);
            assert.equal(badge.textContent, expected ? String(expected) : '', message);
            assert.equal(badge.hidden, !expected, message);
        };
        const total = counts().active;
        const duplicates = context.getProjectInsightsSnapshot(projectId).activeFindings
            .filter(f => f.ruleId === duplicate.ruleId).length;
        expectBadge(total, 'Initial badge');
        context.setProjectWarningRuleEnabled(projectId, duplicate.ruleId, false);
        expectBadge(total - duplicates, 'A disabled rule must leave the badge');
        assert.match(context.main.innerHTML, /app-review-banner review-notice/);
        context.setProjectWarningRuleEnabled(projectId, duplicate.ruleId, true);
        expectBadge(total, 'A re-enabled rule must return to the badge');

        context.dismissProjectInsight(projectId, duplicate.id);
        expectBadge(total - 1, 'A dismissed finding must leave the badge');
        const { dismissal } = context.getProjectInsightsSnapshot(projectId).dismissedFindings
            .find(f => f.targetKey === duplicate.targetKey);
        context.restoreProjectInsight(projectId, dismissal.id);
        expectBadge(total, 'A restored finding must return to the badge');

        // Contradictions cannot be switched off, so zero needs them dismissed as well.
        const warningRules = new Set(context.getProjectInsightsSnapshot(projectId).activeFindings
            .filter(f => f.severity === 'warning').map(f => f.ruleId));
        const dismissalsBefore = context.sampleData.reviewDismissals;
        context.sampleData.reviewDismissals = [...dismissalsBefore];
        for (const ruleId of warningRules) context.setProjectWarningRuleEnabled(projectId, ruleId, false);
        for (const finding of context.getProjectInsightsSnapshot(projectId).activeFindings)
            context.dismissProjectInsight(projectId, finding);
        expectBadge(0, 'Zero active findings must hide the badge');
        assert.match(context.main.innerHTML, /No inconsistencies detected/);
        assert.match(context.main.innerHTML, /data-review-group="__dismissed__"/, 'Dismissed stays reachable with no active findings');
        context.sampleData.reviewDismissals = dismissalsBefore;
        for (const ruleId of warningRules) context.setProjectWarningRuleEnabled(projectId, ruleId, true);
        expectBadge(total, 'The original state must be restored');
        context.sidebar.querySelector = originalQuery;
    }

    // Presentation-time EN/RU localization & bilingual search
    const ruFinding = largeSnap.activeFindings.find(f => f.summaryTemplate);
    assert.ok(ruFinding, 'Findings must carry structured summaryTemplate');
    context.state.language = 'ru';
    const sampleDeathBeforeBirth = context.makeInsightFinding({
        projectId: 'whiskerfield',
        ruleId: 'death-before-birth',
        targetKey: 'person:p_loc',
        targetRefs: { personIds: ['p_loc'], familyIds: [], eventIds: [] },
        affectedPersonIds: ['p_loc'],
        summaryTemplate: { key: 'deathBeforeBirthSummary', params: { person: 'Анна Петрова', death: '1890', birth: '1900' } },
        evidenceTemplates: [{ key: 'birthDate', params: { date: { dateText: '03 Aug 1900' } } }, { key: 'deathDate', params: { date: '1890' } }],
        rowLead: { personIds: ['p_loc'], fallbackNames: { p_loc: 'Анна Петрова' } },
        fingerprintFacts: ['1900', '1890']
    });
    const ruFormatted = context.formatInsightFinding(sampleDeathBeforeBirth);
    assert.ok(ruFormatted.summary.includes('указана раньше рождения') && ruFormatted.summary.includes('Анна Петрова'));
    assert.ok(ruFormatted.evidenceLines[0].includes('3 августа 1900'), 'Dates are shown in the interface language');
    assert.ok(sampleDeathBeforeBirth.evidence[0].includes('03 Aug 1900'), 'Stored evidence keeps the canonical date');
    assert.equal(context.reviewFindingMatchesQuery(sampleDeathBeforeBirth, 'раньше рождения'), true, 'Search must match localized text');
    assert.equal(context.reviewFindingMatchesQuery(sampleDeathBeforeBirth, 'precedes birth'), true, 'Search must match English/raw text');
    assert.equal(sampleDeathBeforeBirth.summary, 'Анна Петрова: death (1890) precedes birth (1900).', 'Stored summary stays canonical English');
    context.state.language = 'en';

    // Truthful freshness states before first completed scan & error state
    context.sampleData.projects.push({ id: 'p-fresh', name: 'Fresh', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper', desc: '' });
    context.state.currentProjectId = 'p-fresh';
    const badgeMock = { textContent: '', hidden: true };
    context.scheduleProjectInsightsScan('p-fresh', { reason: 'open' });
    const pendingSnap = context.getProjectInsightsSnapshot('p-fresh', { scheduleIfMissing: false });
    assert.equal(pendingSnap.hasCompletedScan, false);
    const pendingHtml = context.renderPeopleReviewZeroState(pendingSnap, false);
    assert.match(pendingHtml, /Checking project records/, 'Pending scan must never claim No inconsistencies detected');
    assert.doesNotMatch(pendingHtml, /No inconsistencies detected/);
    context.updatePeopleReviewBadgeElement(badgeMock);
    assert.equal(badgeMock.textContent, '…');
    assert.equal(badgeMock.hidden, false);

    // Incremental targeted-edit parity & coarse fallback on the large project
    context.state.currentProjectId = 'p-large';
    context.setProjectReadModelActive('p-large');
    context.runProjectInsightsScanSync('p-large');
    const targetPerson = context.sampleData.people.find(p => p.projectId === 'p-large' && p.birth);
    targetPerson.death = {
        dateType: 'Exact date', calendar: 'Gregorian', state: 'date',
        first: { year: 1500, month: 1, day: 1 }, second: null, dateLabel: '1 Jan 1500'
    };
    context.notifyProjectInsightsDirty('p-large', { personIds: [targetPerson.id] });
    context.invalidateProjectReadModel('p-large', ['people']);
    const staleWhileWaiting = context.getProjectInsightsSnapshot('p-large', { scheduleIfMissing: false });
    assert.equal(staleWhileWaiting.status, 'stale');
    assert.equal(staleWhileWaiting.hasCompletedScan, true);
    const waitForCurrent = async (pid, maxWaitMs = 2500) =>
    {
        const started = Date.now();
        while (Date.now() - started < maxWaitMs)
        {
            const snap = context.getProjectInsightsSnapshot(pid, { scheduleIfMissing: false });
            if (snap && (snap.status === 'current' || snap.status === 'error')) return snap;
            await new Promise(resolve => setTimeout(resolve, 15));
        }
        return context.getProjectInsightsSnapshot(pid, { scheduleIfMissing: false });
    };
    const incSnap = await waitForCurrent('p-large');
    assert.equal(incSnap.status, 'current', `Incremental scan error: ${incSnap.error}`);
    assert.equal(incSnap.metrics.mode, 'incremental', 'Targeted person edit must run incremental closure');
    const fullCheckSnap = context.runProjectInsightsScanSync('p-large');
    assert.deepEqual(
        incSnap.activeFindings.map(f => f.id),
        fullCheckSnap.activeFindings.map(f => f.id),
        'Incremental closure findings must match full scan exactly'
    );

    // Coarse invalidation without notifyProjectInsightsDirty must fall back to full scan
    context.invalidateProjectReadModel('p-large', null);
    const coarseSnap = await waitForCurrent('p-large');
    assert.equal(coarseSnap.status, 'current');
    assert.equal(coarseSnap.metrics.mode, 'full', 'Coarse invalidation must fall back to full scan');

    // Review Center inspector & shared Person Insights markup checks
    context.renderPersonAvatar = () => '<span class="avatar-stub"></span>';
    context.timelineYearFromValue = d => d?.first?.year ? String(d.first.year) : '';
    const insMarkup = context.renderPeopleReviewInspector(coarseSnap.activeFindings[0], 'p-large');
    assert.match(insMarkup, /data-review-person-menu=/, 'Inspector person card must use anchored menu button');
    assert.doesNotMatch(insMarkup, /<details class="people-review-person-actions"/, 'Inspector must not use expanding inline <details>');
    assert.match(insMarkup, /app-review-inspector-toolbar has-severity/, 'Inspector toolbar must carry restrained severity indicator');
    assert.doesNotMatch(insMarkup, /app-review-severity/, 'Inspector must not render glowing severity pill capsule');

    context.renderInspectorSection = (id, title, meta, body) => `<section data-sec="${id}" data-meta="${meta}">${body}</section>`;
    context.renderInspectorSectionEmpty = message => `<div class="inspector-section-empty">${message}</div>`;
    context.getProjectPhotos = () => [];
    context.projectPlaces = () => [];
    context.placeReviewPlaceCount = () => 0;
    context.currentProject = () => context.validProjectById(context.currentProjectId());
    load('modules/people/person-panel.js');
    load('modules/projects/projects-view.js');
    context.renderOpenProject = () => {};

    // P1: Ownership-accurate connected-family parity (A-B in F1, B-C in F2), membership change, delete/restore, and interrupted scan recovery
    context.sampleData.projects.push({ id: 'p-chain', name: 'Chain', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper', desc: '' });
    const dExact = y => ({ dateType: 'Exact date', calendar: 'Gregorian', state: 'date', first: { year: y, month: 1, day: 1 }, second: null, dateLabel: `1 Jan ${y}` });
    context.sampleData.people.push(
        { id: 'ch-A', projectId: 'p-chain', gender: 'male', names: { first: 'Arthur', last: 'Chain' }, birth: dExact(1900) },
        { id: 'ch-B', projectId: 'p-chain', gender: 'female', names: { first: 'Beatrice', last: 'Chain' }, birth: dExact(1920), death: dExact(1910) },
        { id: 'ch-C', projectId: 'p-chain', gender: 'male', names: { first: 'Charles', last: 'Other' }, birth: dExact(1940) }
    );
    context.sampleData.families.push(
        { id: 'ch-F1', projectId: 'p-chain', partnerAId: 'ch-A', childIds: ['ch-B'], parentChildTypes: { 'ch-A|ch-B': 'Biological' }, events: [] },
        { id: 'ch-F2', projectId: 'p-chain', partnerAId: 'ch-B', partnerBId: 'ch-C', childIds: [], parentChildTypes: {}, events: [{ id: 'ev-m2', gedcomTag: 'MARR', date: dExact(1905) }] }
    );
    context.state.currentProjectId = 'p-chain';
    context.setProjectReadModelActive('p-chain');
    const chainFull0 = context.runProjectInsightsScanSync('p-chain');
    assert.ok(chainFull0.activeFindings.some(f => f.id === 'death-before-birth|person:ch-B'));
    assert.ok(chainFull0.activeFindings.some(f => f.ruleId === 'marriage-outside-lifespan' && f.targetRefs.familyIds.includes('ch-F2')));

    const assertExactParity = (inc, label) =>
    {
        const full = context.runProjectInsightsScanSync('p-chain');
        const mapShape = snap => snap.activeFindings.map(f => ({ id: f.id, fp: f.evidenceFingerprint }));
        assert.deepEqual(mapShape(inc), mapShape(full), `${label}: finding IDs and fingerprints must match full scan`);
        assert.deepEqual(inc.counts, full.counts, `${label}: counts must match full scan`);
    };

    // Edit A -> must add F1 biological-parent-born-after-child WITHOUT losing B's personal or F2 findings
    context.sampleData.people.find(p => p.id === 'ch-A').birth = dExact(1950);
    context.notifyProjectInsightsDirty('p-chain', { personIds: ['ch-A'] });
    context.invalidateProjectReadModel('p-chain', ['people']);
    const chainInc1 = await waitForCurrent('p-chain');
    assert.equal(chainInc1.metrics.mode, 'incremental');
    assertExactParity(chainInc1, 'Connected-family edit A (F1/F2)');

    // Family F1 membership change -> remove B from ch-F1
    context.sampleData.families.find(f => f.id === 'ch-F1').childIds = [];
    context.notifyProjectInsightsDirty('p-chain', { personIds: ['ch-A'], familyIds: ['ch-F1'] });
    context.invalidateProjectReadModel('p-chain', ['families']);
    const chainInc2 = await waitForCurrent('p-chain');
    assert.equal(chainInc2.metrics.mode, 'incremental');
    assertExactParity(chainInc2, 'Family membership removal');

    // Delete & restore C
    context.sampleData.people.find(p => p.id === 'ch-C').deleted = true;
    context.notifyProjectInsightsDirty('p-chain', { personIds: ['ch-C'] });
    context.invalidateProjectReadModel('p-chain', ['people']);
    const chainDel = await waitForCurrent('p-chain');
    assertExactParity(chainDel, 'Delete person C');

    context.sampleData.people.find(p => p.id === 'ch-C').deleted = false;
    context.notifyProjectInsightsDirty('p-chain', { personIds: ['ch-C'] });
    context.invalidateProjectReadModel('p-chain', ['people']);
    const chainRes = await waitForCurrent('p-chain');
    assertExactParity(chainRes, 'Restore person C');

    // Two edits interrupting an active incremental scan must preserve baseline immutability & first dirty set
    const beforeBaseline = vm.runInContext('insightsRuntime.baseline', context);
    context.sampleData.people.find(p => p.id === 'ch-A').birth = dExact(1900);
    context.scheduleProjectInsightsScan('p-chain', {
        reason: 'edit', preserveStale: true, incremental: true, dirty: { personIds: ['ch-A'], familyIds: [] }
    });
    assert.strictEqual(vm.runInContext('insightsRuntime.baseline', context), beforeBaseline, 'In-flight job must not replace committed baseline early');
    // Immediately interrupt with second edit to B while first job is pending
    context.sampleData.people.find(p => p.id === 'ch-B').death = null;
    context.notifyProjectInsightsDirty('p-chain', { personIds: ['ch-B'] });
    context.invalidateProjectReadModel('p-chain', ['people']);
    const chainInterrupted = await waitForCurrent('p-chain');
    assertExactParity(chainInterrupted, 'Two edits interrupting active incremental scan');

    // Error / cancellation recovery must clear baseline cleanly & recover on next scan
    vm.runInContext(`scheduleProjectInsightsScan('nonexistent-id', {}); insightsRuntime.baseline = { projectId: 'p-chain', generation: -999 };`, context);
    const recovered = context.runProjectInsightsScanSync('p-chain');
    assert.equal(recovered.status, 'current');

    // P2: Truthful stale results (completed-empty -> edit introduces finding -> stale -> current) & redesigned Person Insights UI
    context.sampleData.projects.push({ id: 'p-stale', name: 'StaleCheck', createdAt: '2026-01-01T00:00:00Z', modifiedAt: '2026-01-01T00:00:00Z', status: 'Local project', cover: 'paper', desc: '' });
    const stalePerson = { id: 'st-1', projectId: 'p-stale', gender: 'female', names: { first: 'Clara', last: 'Clear' }, birth: dExact(1900) };
    context.sampleData.people.push(stalePerson);
    context.state.currentProjectId = 'p-stale';
    context.setProjectReadModelActive('p-stale');
    const staleInit = context.runProjectInsightsScanSync('p-stale');
    assert.equal(staleInit.counts.active, 0);

    stalePerson.death = dExact(1885);
    context.notifyProjectInsightsDirty('p-stale', { personIds: ['st-1'] });
    context.invalidateProjectReadModel('p-stale', ['people']);
    const staleMid = context.getProjectInsightsSnapshot('p-stale', { scheduleIfMissing: false });
    assert.equal(staleMid.status, 'stale');
    const reviewZeroStale = context.renderPeopleReviewZeroState(staleMid, false);
    assert.match(reviewZeroStale, /Updating results/, 'Stale Review zero-state must show Updating results');
    assert.doesNotMatch(reviewZeroStale, /No inconsistencies detected/, 'Stale Review zero-state must not claim No inconsistencies detected');
    const overviewStale = context.renderOpenProjectInsightsCardWithDiagnosticsBody({ id: 'p-stale' });
    assert.match(overviewStale, /Updating results/, 'Stale Overview card must show Updating results');
    assert.doesNotMatch(overviewStale, /No inconsistencies detected/, 'Stale Overview card must not claim No inconsistencies detected');
    for (const [age, expected] of [['121', '121 год'], ['122', '122 года'], ['125', '125 лет']])
        assert.equal(context.resolveInsightTemplateText({ key: 'minimumAgeYears', params: { age } }, { lng: 'ru' }), 'Минимальный возраст: ' + expected);
    const overviewEmpty = context.renderOpenProjectInsightsCardWithDiagnosticsBody({ id: 'p-without-records' });
    for (const message of [/Records are checked once you add people/, /has no places yet/, /has no photos yet/])
        assert.match(overviewEmpty, message, 'Hints for an empty project say what is missing');
    assert.doesNotMatch(overviewEmpty, /is-positive/, 'Hints do not report success for data that does not exist');
    const personStale = context.renderPersonInsightsSection(stalePerson);
    assert.match(personStale, /Updating results/, 'Stale Person Insights must show Updating results');
    assert.doesNotMatch(personStale, /No inconsistencies detected/, 'Stale Person Insights must not claim No inconsistencies detected');

    const staleDone = await waitForCurrent('p-stale');
    assert.equal(staleDone.status, 'current');
    assert.equal(staleDone.counts.active, 1);
    const personRedesigned = context.renderPersonInsightsSection(stalePerson);
    assert.match(personRedesigned, /person-insight-row-main/, 'Person Insights must render compact clickable rows');
    assert.match(personRedesigned, /data-person-insight-menu=/, 'Person Insights must render single ⋯ overlay trigger per row');
    assert.doesNotMatch(personRedesigned, /person-insight-item/, 'Person Insights must not render stacked bordered cards');

    // Authored colliding names & Review Center formatting in Russian mode preserve authored text cleanly
    const collidingPerson = {
        id: 'st-archive',
        projectId: 'p-stale',
        gender: 'female',
        names: { first: 'Archive', last: 'Silver' },
        birth: dExact(1900),
        death: dExact(1885)
    };
    context.sampleData.people.push(collidingPerson);
    context.notifyProjectInsightsDirty('p-stale', { personIds: ['st-archive'] });
    context.invalidateProjectReadModel('p-stale', ['people']);
    const collidingDone = await waitForCurrent('p-stale');
    const collidingFinding = collidingDone.activeFindings.find(f => f.primaryPersonId === 'st-archive');
    assert.ok(collidingFinding, 'colliding Archive Silver contradiction must be detected');
    context.state.language = 'ru';
    context.t = key => key === 'Death' ? 'Смерть' : key === 'Birth' ? 'Рождение' : key;
    const formattedCollision = context.formatInsightFinding(collidingFinding);
    assert.equal(formattedCollision.leadTitle, 'Archive Silver', 'leadTitle must preserve colliding authored names');
    assert.ok(formattedCollision.summary.includes('Archive Silver'), 'summary must preserve colliding authored names');
    assert.ok(!formattedCollision.summary.includes('Архив') && !formattedCollision.summary.includes('Сильвер'),
        'summary must never translate colliding authored names');
    assert.ok(formattedCollision.searchText.includes('archive silver'));
    context.state.language = 'en';

    console.log('test-project-insights: ALL PASS');
})().catch(error =>
{
    console.error(error);
    process.exit(1);
});
