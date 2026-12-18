function geneoText(key, options)
{
    return i18nT('geneograph:' + key, options);
}

function geneoToast(key, options)
{
    showToast(geneoText(key, options));
}

// Display text for a field of an object a board owns (people, nodes, assets).
// Built-in sample boards show catalog text while the field is unchanged;
// everything else is authored text and displays as stored.
function geneoBoardSampleText(collection, item, fieldPath, value, board = selectedGeneographBoard())
{
    const text = String(value ?? '');
    if (!text || !item?.id || !board || typeof localizedBuiltInSampleField !== 'function'
        || (typeof state !== 'undefined' && i18nIsFallbackLanguage())) return text;
    return localizedBuiltInSampleField('board', board, `${collection}.${item.id}.${fieldPath}`,
        { projectId: board.projectId, currentValue: text });
}

// The project note a sticky is linked to (#756). The sticky keeps its own title
// (the object name) and text, and nothing is copied between the two records
// until the user reviews a sync (#862). Null when the sticky is not linked or
// the note no longer exists.
function geneoLinkedNote(node, board = selectedGeneographBoard())
{
    if (node?.type !== 'sticky' || node.noteRef?.scope !== 'project' || !board) return null;
    return getNote(node.noteRef.id, { projectId: board.projectId, includeArchived: true });
}

// A note's title and body as the fields a sticky stores.
function geneoNoteStickyFields(note)
{
    const delta = note.bodyDelta ? normalizeRichTextDelta(note.bodyDelta) : null;
    return {
        name: normalizeGeneographLayerName(note.title),
        text: delta ? plainTextFromRichTextDelta(delta) : String(note.body || ''),
        textFormat: delta ? 'quill-delta-v1' : '',
        textDelta: delta
    };
}

const geneoNoteDifferencesCache = new WeakMap();

// Which of a linked sticky's fields ('title', 'content') differ from its note.
// The checklist and other note data are not part of a sticky.
function geneoNoteDifferences(node, note)
{
    const key = [node.name, node.text, node.textDelta, note.title, note.body, note.bodyDelta];
    const cached = geneoNoteDifferencesCache.get(node);
    if (cached?.note === note && cached.key.every((value, index) => value === key[index])) return cached.differences;
    const fields = geneoNoteStickyFields(note);
    const asDelta = ({ text, textDelta }) => textDelta || { ops: [{ insert: `${text || ''}\n` }] };
    const differences = [
        ...(normalizeGeneographLayerName(node.name) !== fields.name ? ['title'] : []),
        ...(richTextDeltasEqual(asDelta(node), asDelta(fields)) ? [] : ['content'])
    ];
    geneoNoteDifferencesCache.set(node, { note, key, differences });
    return differences;
}

// The linked note while the sticky's field still matches it, so unchanged
// sample text shows the same translation as in Notes.
function geneoMatchingNote(node, field, board = selectedGeneographBoard())
{
    const note = geneoLinkedNote(node, board);
    return note && !geneoNoteDifferences(node, note).includes(field) ? note : null;
}

const geneoLinkedNoteContentCache = new WeakMap();

// The note body as Notes displays it.
function geneoLinkedNoteContent(note)
{
    const key = [typeof state === 'undefined' ? '' : state.language, note.body, note.bodyDelta, note.bodyFormat];
    const cached = geneoLinkedNoteContentCache.get(note);
    if (cached?.key.every((value, index) => value === key[index])) return cached.content;
    const delta = note.bodyDelta ? normalizeRichTextDelta(localizedNoteBodyDelta(note.bodyDelta, note.projectId, note)) : null;
    const content = delta
        ? { text: plainTextFromRichTextDelta(delta), textFormat: 'quill-delta-v1', textDelta: delta }
        : { text: localizedNoteBodyText(note.body || '', note.projectId, note), textFormat: '', textDelta: null };
    geneoLinkedNoteContentCache.set(note, { key, content });
    return content;
}

// The text of a text or sticky node, before the sample localization of boards.
function geneoNodeTextSource(node, board = selectedGeneographBoard())
{
    const note = geneoMatchingNote(node, 'content', board);
    if (note) return geneoLinkedNoteContent(note);
    return { text: String(node?.text || ''), textFormat: node?.textFormat || '', textDelta: node?.textDelta || null };
}

// A note without formatting is drawn as plain lines, with no space between paragraphs.
function geneoHasFormattedText(node, board = selectedGeneographBoard())
{
    if (!node || (node.type !== 'text' && node.type !== 'sticky')) return false;
    const source = geneoNodeTextSource(node, board);
    return source.textFormat === 'quill-delta-v1' && Array.isArray(source.textDelta?.ops)
        && source.textDelta.ops.some(op => (typeof op?.insert !== 'string')
            || (op?.attributes && Object.keys(op.attributes).length > 0));
}

// Text and sticky node content as displayed on the board.
function geneoNodeDisplayText(node, board = selectedGeneographBoard())
{
    const note = geneoMatchingNote(node, 'content', board);
    if (note) return geneoLinkedNoteContent(note).text;
    return geneoBoardSampleText('nodes', node, 'text', node?.text, board);
}

function geneoNodeDisplayDelta(node, board = selectedGeneographBoard())
{
    const note = geneoMatchingNote(node, 'content', board);
    if (note) return geneoLinkedNoteContent(note).textDelta;
    const delta = node?.textFormat === 'quill-delta-v1' ? node.textDelta : null;
    if (!delta || !Array.isArray(delta.ops)) return delta || null;
    const text = geneoNodeDisplayText(node, board);
    return text === String(node.text || '') ? delta : localizedRichTextDelta(delta, text);
}

// Editors open on the displayed (sample-localized) value; submitting it
// unchanged keeps the stored value.
function geneoNodeFieldDisplayValue(node, field)
{
    return geneoBoardSampleText('nodes', node, field, node?.[field]);
}

function geneoResolveNodeFieldEdit(node, field, rawValue)
{
    const raw = String(rawValue ?? '');
    return raw === geneoNodeFieldDisplayValue(node, field) ? String(node?.[field] ?? '') : raw;
}

// A panel without its own name is listed by its title, so a new title drops the name set before it.
function geneoSetNodeField(node, field, value)
{
    node[field] = value;
    if (node.type === 'panel' && field === 'title' && value.trim()) node.name = '';
}

// Every whole-diagram replacement (normalization, undo/redo, cancelled gestures
// and failed transactions) goes through here so sample provenance follows it.
function geneoReplaceBoardDiagram(board, diagram)
{
    board.diagram = diagram;
    if (typeof rebindBuiltInSampleBoardObjects === 'function') rebindBuiltInSampleBoardObjects(board);
}

function geneoLivingStatusLabel(status, gender)
{
    return personLivingStatusText(status, gender) || String(status || '');
}

function renderGeneograph()
{
    appNavigationObserve();
    if (geneoCtrlSelectPressed && (state.geneoView !== 'board'
        || geneoCtrlSelectContext?.boardId !== selectedGeneographBoard()?.id))
        setGeneoCtrlSelectPressed(false);
    workspace.classList.remove('no-sidebar');
    if (state.geneoView === 'board')
    {
        const board = selectedGeneographBoard();
        if (!board)
        {
            state.geneoView = 'home';
            state.selectedGeneoBoardId = null;
            renderGeneographHome();
            return;
        }
        const center = geneoCurrentViewportCenter()
          || geneoSavedViewport(board?.id)?.center
          || geneoContentCenter();
        const fitOnOpen = geneoCanvasRuntime.fitOnOpen;
        geneoCanvasRuntime.fitOnOpen = null;
        renderGeneographEditor();
        scheduleGeneographViewportRestore(center);
        if (fitOnOpen) fitGeneographViewport({ opening: true, openingCenter: fitOnOpen.center });
    }
    else
    {
        renderGeneographHome();
    }
}

function selectedGeneographBoard()
{
    return getGeneographBoard(state.selectedGeneoBoardId, {
        projectId: currentProjectId()
    });
}

const GENEO_PERSON_CARD_STYLES =
    Object.freeze([
        'details',
        'compact',
        'chart',
        'portrait'
    ]);

const GENEO_PERSON_CARD_FORMAT_KEYS = [
    'nameFormat', 'dateFormat', 'photoSize',
    'photoAlignment', 'alignment', 'nameAlignment'
];

const GENEO_PERSON_CARD_FONT_DEFAULTS = Object.freeze({
    details: { nameFontSize: 18, detailsFontSize: 16 },
    compact: { nameFontSize: 18, detailsFontSize: 16 },
    chart: { nameFontSize: 18, detailsFontSize: 16 },
    portrait: { nameFontSize: 18, detailsFontSize: 16 }
});

function geneoIsChartLayoutStyle(style)
{
    return style === 'chart' || style === 'compact' || style === 'portrait' || style === 'details';
}

const GENEO_PERSON_CARD_FONT_RANGES = Object.freeze({
    nameFontSize: [14, 48],
    detailsFontSize: [10, 24]
});

function geneoValidPersonCardFontSize(key, value)
{
    const range = GENEO_PERSON_CARD_FONT_RANGES[key];
    return range && Number.isInteger(value) && value >= range[0] && value <= range[1];
}

const GENEO_PERSON_CARD_NAME_FORMATS =
    Object.freeze([
        'full',
        'first-last',
        'surname-first'
    ]);

const GENEO_PERSON_CARD_DATE_FORMATS =
    Object.freeze([
        'full',
        'years'
    ]);

const GENEO_PERSON_CARD_PHOTO_SIZES =
    Object.freeze(Array.from({ length: 13 }, (_, index) => 80 + index * 10));

const GENEO_PERSON_CARD_PHOTO_ALIGNMENTS =
    Object.freeze(['left', 'right']);

const GENEO_PERSON_CARD_ALIGNMENTS =
    Object.freeze([
        'left',
        'center',
        'right'
    ]);

const GENEO_PERSON_CARD_ENUMS =
    Object.freeze({
        style:
          GENEO_PERSON_CARD_STYLES,

        nameFormat:
          GENEO_PERSON_CARD_NAME_FORMATS,

        dateFormat:
          GENEO_PERSON_CARD_DATE_FORMATS,

        photoSize:
          GENEO_PERSON_CARD_PHOTO_SIZES,

        photoAlignment:
          GENEO_PERSON_CARD_PHOTO_ALIGNMENTS,

        alignment:
          GENEO_PERSON_CARD_ALIGNMENTS,

        nameAlignment:
          GENEO_PERSON_CARD_ALIGNMENTS
    });

const GENEO_PERSON_CARD_GEOMETRY =
    Object.freeze({
        details: {
            width: 400,
            height: 240,
            minWidth: 260,
            minHeight: 120,
            maxWidth: 700,
            maxHeight: 660
        },

        compact: {
            width: 400,
            height: 160,
            minWidth: 260,
            minHeight: 120,
            maxWidth: 700,
            maxHeight: 360
        },

        chart: {
            width: 400,
            height: 160,
            minWidth: 260,
            minHeight: 120,
            maxWidth: 700,
            maxHeight: 360
        },

        portrait: {
            width: 280,
            height: 400,
            minWidth: 200,
            minHeight: 300,
            maxWidth: 400,
            maxHeight: 660
        }
    });

function geneoPersonCardEnumValue(
    key,
    value,
    fallback
)
{
    return (
        GENEO_PERSON_CARD_ENUMS[key]
            ?.includes(value)
            ? value
            : fallback
    );
}

function geneoPersonCardSettingValueIsValid(
    key,
    value
)
{
    return Boolean(
        GENEO_PERSON_CARD_ENUMS[key]
            ?.includes(value)
    );
}

function geneoEmptyPersonCardOverrides(
    custom = false,
    heightMode = 'auto'
)
{
    return {
        custom:
          Boolean(custom),

        heightMode:
          heightMode === 'manual'
              ? 'manual'
              : 'auto',

        fields: {},
        photoByStyle: {},
        styleSettings: {},

        style: null,
        nameFormat: null,
        dateFormat: null,
        photoSize: null,
        photoAlignment: null,
        alignment: null,
        nameAlignment: null,
        nameFontSize: null,
        detailsFontSize: null,
        cornerRadius: null
    };
}

// Card name formats map to the shared person name policies.
const GENEO_NAME_FORMAT_POLICY = { 'first-last': 'card', 'surname-first': 'sort' };

function geneoPersonCardDisplayName(person, format = 'full')
{
    return composePersonDisplayName(geneoPersonDisplayNames(person || {}),
        { policy: GENEO_NAME_FORMAT_POLICY[format] || 'full' }) || unknownPersonName(person);
}

function geneoPersonCardVitalDateLabel(
    vital,
    dateFormat = 'full'
)
{
    if (dateFormat === 'years')
    {
        return (
            timelineYearFromValue(vital)
          || ''
        );
    }

    return (
        formatGenealogyDateLabel(vital)
        || ''
    );
}

function geneoPersonCardDefaultFields(
    style = 'details'
)
{
    return {
        photo: true,
        dates: true,
        birthPlace: true,
        deathPlace: true,
        maidenName: true
    };
}

function geneoPersonCardDefaultPhotoPreferences()
{
    return {
        details: true,
        compact: false,
        chart: true,
        portrait: true
    };
}

function geneoDefaultPersonCardSettings(
    style = 'chart'
)
{
    const normalizedStyle =
        [
            'details',
            'compact',
            'chart',
            'portrait'
        ].includes(style)
            ? style
            : 'chart';

    return {
        style: normalizedStyle,
        nameFormat: 'full',
        dateFormat: 'full',
        photoSize: 100,
        photoAlignment: 'left',
        alignment: normalizedStyle === 'compact' || normalizedStyle === 'portrait' ? 'center' : 'left',
        nameAlignment: 'left',
        ...GENEO_PERSON_CARD_FONT_DEFAULTS[normalizedStyle],

        fields:
          geneoPersonCardDefaultFields(
              normalizedStyle
          ),

        photoByStyle:
          geneoPersonCardDefaultPhotoPreferences(),

        styleSettings: {},

        cornerRadius: 8
    };
}

const geneoSharedPaletteCache = new Map();

function geneoSharedPaletteTheme()
{
    return geneoThemeColor('dark', 'light');
}

function geneoSharedPaletteTones(category, theme = geneoSharedPaletteTheme())
{
    const key = theme + ':' + category;
    if (!geneoSharedPaletteCache.has(key))
        geneoSharedPaletteCache.set(key, treePaletteTones(TREE_PALETTE_DEFAULTS[theme][category], theme));
    return geneoSharedPaletteCache.get(key);
}

function geneoDefaultCardAppearances()
{
    const theme = geneoSharedPaletteTheme();
    const paint = (color, enabled = true) => ({ color: color.toUpperCase(), opacity: 100, enabled });
    return Object.fromEntries(['neutral', 'male', 'female', 'unknown'].map(category =>
    {
        const tones = geneoSharedPaletteTones(category, theme);
        return [category, {
            fill: paint(tones.detail),
            stroke: paint(tones['detail-outline']),
            text: paint(tones.ink),
            paintOverrides: { fill: false, stroke: false, text: false },
            strokeWidth: 2,
            strokePattern: 'solid',
            cornerRadius: 8
        }];
    }));
}

function normalizeGeneoCardAppearances(value, radius = 8)
{
    const defaults = geneoDefaultCardAppearances();
    const source = value && typeof value === 'object' ? value : {};
    return Object.fromEntries(Object.entries(defaults).map(([gender, fallback]) => {
        const entry = source[gender] && typeof source[gender] === 'object' ? source[gender] : {};
        return [gender, {
            fill: normalizeGeneoPaint(entry.fill, fallback.fill),
            stroke: normalizeGeneoPaint(entry.stroke, fallback.stroke),
            text: normalizeGeneoPaint(entry.text, fallback.text, { forceEnabled: true }),
            strokeWidth: Math.round(geneoNumber(entry.strokeWidth, fallback.strokeWidth, 1, 12)),
            strokePattern: GENEO_LINE_PATTERNS.includes(entry.strokePattern) ? entry.strokePattern : 'solid',
            cornerRadius: Math.round(geneoNumber(entry.cornerRadius, radius, 0, 32)),
            paintOverrides: {
                fill: entry.paintOverrides?.fill === true,
                stroke: entry.paintOverrides?.stroke === true,
                text: entry.paintOverrides?.text === true
            }
        }];
    }));
}

function normalizeGeneographPersonCardSettings(
    value
)
{
    const baseDefaults =
        geneoDefaultPersonCardSettings();

    const source =
        value
        && typeof value === 'object'
            ? value
            : {};

    const style =
        geneoPersonCardEnumValue(
            'style',
            source.style,
            baseDefaults.style
        );

    const defaults =
        geneoDefaultPersonCardSettings(style);

    const sourceFields =
        source.fields
        && typeof source.fields === 'object'
            ? source.fields
            : {};

    const fields = {};

    const photoByStyle = {
        ...geneoPersonCardDefaultPhotoPreferences()
    };

    const sourcePhotoByStyle =
        source.photoByStyle
        && typeof source.photoByStyle === 'object'
            ? source.photoByStyle
            : {};

    Object.keys(photoByStyle).forEach(key =>
    {
        if (
            typeof sourcePhotoByStyle[key]
          === 'boolean'
        )
        {
            photoByStyle[key] =
                sourcePhotoByStyle[key];
        }
    });

    if (
        typeof sourceFields.photo === 'boolean'
        && !Object.hasOwn(
            sourcePhotoByStyle,
            style
        )
    )
    {
        photoByStyle[style] =
            sourceFields.photo;
    }

    Object.keys(
        defaults.fields
    ).forEach(key =>
    {
        fields[key] = key === 'photo'
            ? style !== 'compact' && photoByStyle[style]
            : typeof sourceFields[key]
              === 'boolean'
                ? sourceFields[key]
                : defaults.fields[key];
    });

    const styleSettings = {};
    GENEO_PERSON_CARD_STYLES.forEach(cardStyle =>
    {
        const saved = source.styleSettings?.[cardStyle];
        const preset = saved && typeof saved === 'object' ? saved : source;
        const cardDefaults = geneoDefaultPersonCardSettings(cardStyle);
        const presetFields = preset.fields && typeof preset.fields === 'object'
            ? preset.fields : sourceFields;
        const cardFields = { ...cardDefaults.fields };
        Object.keys(cardFields).forEach(field =>
        {
            if (typeof presetFields[field] === 'boolean')
                cardFields[field] = presetFields[field];
        });
        cardFields.photo = photoByStyle[cardStyle];
        styleSettings[cardStyle] = { fields: cardFields };
        GENEO_PERSON_CARD_FORMAT_KEYS.forEach(key =>
        {
            const legacyAlignment = key === 'alignment'
                && !saved && cardStyle !== style
                && ['compact', 'portrait'].includes(style)
                ? cardDefaults.alignment : preset[key];
            styleSettings[cardStyle][key] = geneoPersonCardEnumValue(key, legacyAlignment, cardDefaults[key]);
        });
        Object.keys(GENEO_PERSON_CARD_FONT_RANGES).forEach(key =>
        {
            styleSettings[cardStyle][key] = geneoValidPersonCardFontSize(key, saved?.[key])
                ? saved[key] : cardDefaults[key];
        });
    });

    const active = styleSettings[style];
    return {
        style,

        nameFormat:
          geneoPersonCardEnumValue(
              'nameFormat',
              active.nameFormat,
              defaults.nameFormat
          ),

        dateFormat:
          geneoPersonCardEnumValue(
              'dateFormat',
              active.dateFormat,
              defaults.dateFormat
          ),

        photoSize:
          geneoPersonCardEnumValue(
              'photoSize',
              active.photoSize,
              defaults.photoSize
          ),

        photoAlignment:
          geneoPersonCardEnumValue(
              'photoAlignment',
              active.photoAlignment,
              defaults.photoAlignment
          ),

        alignment: geneoPersonCardEnumValue(
            'alignment',
            active.alignment,
            defaults.alignment
        ),

        nameAlignment: active.nameAlignment,
        nameFontSize: active.nameFontSize,
        detailsFontSize: active.detailsFontSize,

        fields: active.fields,
        photoByStyle,
        styleSettings,

        cornerRadius:
          Math.round(
              geneoNumber(
                  source.cornerRadius,
                  defaults.cornerRadius,
                  0,
                  32
              )
          )
    };
}

function normalizeGeneographPersonCardOverrides(
    value,
    fallbackHeightMode = 'auto',
    inheritedStyle = 'details'
)
{
    const source =
        value
        && typeof value === 'object'
            ? value
            : {};

    const heightMode =
        source.heightMode === 'manual'
            ? 'manual'
            : source.heightMode === 'auto'
                ? 'auto'
                : fallbackHeightMode === 'manual'
                    ? 'manual'
                    : 'auto';

    if (source.custom !== true)
    {
        return geneoEmptyPersonCardOverrides(
            false,
            heightMode
        );
    }

    const fields = {};
    const photoByStyle = {};

    const sourceFields =
        source.fields
        && typeof source.fields === 'object'
            ? source.fields
            : {};

    Object.keys(
        geneoDefaultPersonCardSettings()
            .fields
    ).forEach(key =>
    {
        if (
            typeof sourceFields[key]
          === 'boolean'
        )
        {
            fields[key] =
                sourceFields[key];
        }
    });

    const sourcePhotoByStyle =
        source.photoByStyle
        && typeof source.photoByStyle === 'object'
            ? source.photoByStyle
            : {};

    GENEO_PERSON_CARD_STYLES.forEach(style =>
    {
        if (
            typeof sourcePhotoByStyle[style]
          === 'boolean'
        )
        {
            photoByStyle[style] =
                sourcePhotoByStyle[style];
        }
    });

    const radius =
        source.cornerRadius == null
            ? NaN
            : Number(source.cornerRadius);

    const enumOverride =
        key =>
            geneoPersonCardSettingValueIsValid(
                key,
                source[key]
            )
                ? source[key]
                : null;

    const styleSettings = {};
    const legacyStyle = source.style || inheritedStyle;
    GENEO_PERSON_CARD_STYLES.forEach(style =>
    {
        const saved = source.styleSettings?.[style];
        const preset = saved && typeof saved === 'object' ? saved : source;
        const presetFields = preset.fields && typeof preset.fields === 'object'
            ? preset.fields : fields;
        const cardFields = {};
        Object.keys(geneoDefaultPersonCardSettings().fields).forEach(field =>
        {
            if (typeof presetFields[field] === 'boolean')
                cardFields[field] = presetFields[field];
        });
        styleSettings[style] = { fields: cardFields };
        GENEO_PERSON_CARD_FORMAT_KEYS.forEach(key =>
        {
            styleSettings[style][key] = key === 'alignment' && !saved && style !== legacyStyle
                  && ['compact', 'portrait'].includes(legacyStyle)
                    ? null
                : geneoPersonCardSettingValueIsValid(key, preset[key])
                    ? preset[key] : null;
        });
        Object.keys(GENEO_PERSON_CARD_FONT_RANGES).forEach(key =>
        {
            styleSettings[style][key] = geneoValidPersonCardFontSize(key, saved?.[key])
                ? saved[key] : null;
        });
    });

    return {
        custom: true,
        heightMode,
        fields,
        photoByStyle,
        styleSettings,

        style:
          enumOverride('style'),

        nameFormat:
          enumOverride('nameFormat'),

        dateFormat:
          enumOverride('dateFormat'),

        photoSize:
          enumOverride('photoSize'),

        photoAlignment:
          enumOverride('photoAlignment'),

        alignment:
          enumOverride('alignment'),

        nameAlignment:
          enumOverride('nameAlignment'),

        nameFontSize: null,
        detailsFontSize: null,

        cornerRadius:
          Number.isFinite(radius)
              ? Math.round(
                  geneoNumber(
                      radius,
                      8,
                      0,
                      32
                  )
              )
              : null
    };
}

function geneoPersonCardEffectiveSettings(
    node,
    diagram = selectedGeneographDiagram(),
    personOverride = undefined
)
{
    const boardSettings =
        normalizeGeneographPersonCardSettings(
            diagram?.personCardDefaults
        );

    const overrides =
        normalizeGeneographPersonCardOverrides(
            node?.personCard,
            'auto',
            boardSettings.style
        );

    if (!overrides.custom)
    {
        return {
            ...boardSettings,
            cornerRadius: geneoCardAppearanceForNode(node, diagram, personOverride)?.cornerRadius ?? boardSettings.cornerRadius,
            heightMode: overrides.heightMode
        };
    }

    const style = overrides.style || boardSettings.style;
    const boardStyle = boardSettings.styleSettings[style];
    const overrideStyle = overrides.styleSettings[style];
    const value = key => overrideStyle[key] == null
        ? boardStyle[key] : overrideStyle[key];

    const inheritedFields = { ...boardStyle.fields };

    const photoOverride =
        typeof overrides.photoByStyle?.[style]
          === 'boolean'
            ? overrides.photoByStyle[style]
            : typeof overrideStyle.fields.photo
              === 'boolean'
                ? overrideStyle.fields.photo
                : null;

    return {
        style,
        heightMode: overrides.heightMode,

        nameFormat:
          value('nameFormat'),

        dateFormat:
          value('dateFormat'),

        photoSize:
          value('photoSize'),

        photoAlignment:
          value('photoAlignment'),

        alignment:
          value('alignment'),

        nameAlignment:
          style === 'details' ? value('nameAlignment') : value('alignment'),

        nameFontSize: value('nameFontSize'),
        detailsFontSize: value('detailsFontSize'),

        fields: {
            ...inheritedFields,
            ...overrideStyle.fields,
            ...(
                photoOverride === null
                    ? {}
                    : { photo: photoOverride }
            )
        },

        cornerRadius:
          overrides.cornerRadius === null
              ? geneoCardAppearanceForNode(node, diagram, personOverride)?.cornerRadius ?? boardSettings.cornerRadius
              : overrides.cornerRadius
    };
}

function geneoPersonCardHasOverrides(node)
{
    const overrides = normalizeGeneographPersonCardOverrides(node?.personCard);
    return overrides.custom && (
        ['style', 'nameFormat', 'dateFormat', 'photoSize', 'photoAlignment', 'alignment', 'nameAlignment', 'cornerRadius']
            .some(key => overrides[key] !== null)
        || Object.keys(overrides.fields).length > 0
        || Object.keys(overrides.photoByStyle).length > 0
        || Object.values(overrides.styleSettings).some(preset =>
            GENEO_PERSON_CARD_FORMAT_KEYS.some(key => preset[key] !== null)
            || Object.keys(GENEO_PERSON_CARD_FONT_RANGES).some(key => preset[key] !== null)
            || Object.keys(preset.fields).length > 0)
    );
}

function geneoPersonHasResettableSettings(node)
{
    if (node?.type !== 'person') return false;
    const card = normalizeGeneographPersonCardOverrides(node.personCard);
    const appearance = node.appearance || {};
    return geneoPersonCardHasOverrides({ personCard: { ...card, style: null } })
        || ['fill', 'stroke', 'text'].some(key => appearance.paintOverrides?.[key] === true)
        || ['strokeWidth', 'strokePattern'].some(key => appearance.styleOverrides?.[key] === true)
        || appearance.shadowEnabled !== null
        || geneoLinkIndicatorOverride(node) !== null;
}

function geneoResetPersonCardSettings(node, diagram)
{
    const current = normalizeGeneographPersonCardOverrides(node.personCard);
    node.personCard = geneoEmptyPersonCardOverrides(Boolean(current.style), current.heightMode);
    node.personCard.style = current.style;
    const inherited = geneoPersonGenderAppearance(node, diagram);
    for (const key of ['fill', 'stroke', 'text'])
        node.appearance[key] = structuredClone(inherited[key]);
    node.appearance.strokeWidth = inherited.strokeWidth;
    node.appearance.strokePattern = inherited.strokePattern;
    node.appearance.shadowEnabled = null;
    geneoSetLinkIndicatorOverride(node, null);
    node.appearance.paintOverrides = { fill: false, stroke: false, text: false };
    node.appearance.styleOverrides = { strokeWidth: false, strokePattern: false };
}

function geneoApplyPersonGenderAppearance(node, diagram)
{
    const person = getGeneographPerson(node.personId);
    const gender = ['male', 'female'].includes(person?.gender) ? person.gender : 'unknown';
    const preset = diagram.cardAppearanceDefaults[gender];
    if (!preset) return;
    for (const key of ['fill', 'stroke', 'text'])
        node.appearance[key] = structuredClone(preset[key]);
    node.appearance.strokeWidth = preset.strokeWidth;
    node.appearance.strokePattern = preset.strokePattern;
    node.appearance.paintOverrides = { fill: true, stroke: true, text: true };
    node.appearance.styleOverrides = { strokeWidth: true, strokePattern: true };
    node.personCard = normalizeGeneographPersonCardOverrides(node.personCard);
    node.personCard.custom = true;
    node.personCard.cornerRadius = preset.cornerRadius;
}

function geneoPersonCardFieldSupported(
    style,
    field
)
{
    if (field === 'livingStatus') return false;

    if (
        field === 'birthPlace'
        || field === 'deathPlace'
    )
    {
        return style === 'details';
    }

    return true;
}

function geneoPersonHasRecordedDeath(
    person
)
{
    return Boolean(
        formatGenealogyDateLabel(
            person?.death
        )
        || geneoPersonPlaceLabel(
            person?.death,
            person,
            'death'
        )
    );
}

function geneoPersonCardViewModel(
    node,
    diagram = selectedGeneographDiagram(),
    person = node?.type === 'person'
        ? diagram?.people?.find(item => item.id === node.personId) || null
        : null
)
{

    const settings =
        geneoPersonCardEffectiveSettings(
            node,
            diagram
        );

    const fields =
        settings.fields;

    if (!person)
    {
        return {
            person: null,
            settings,
            fields,
            displayName: geneoText('person.unknown'),
            maidenName: '',
            showPhoto:
            Boolean(fields.photo),
            lifeSpan: '',
            structuredLife: false,
            birthEvent: null,
            deathEvent: null,
            displayStatus: ''
        };
    }

    const displayName =
        geneoPersonCardDisplayName(
            person,
            settings.nameFormat
        );

    const displayNames =
        geneoPersonDisplayNames(
            person
        );

    const surname =
        displayNames.last;

    const rawMaidenName =
        person.gender === 'male'
            ? ''
            : displayNames.maiden;

    const maidenName =
        fields.maidenName
        && rawMaidenName
        && rawMaidenName.localeCompare(
            surname,
            undefined,
            { sensitivity: 'accent' }
        ) !== 0
            ? rawMaidenName
            : '';

    const deceased =
        person.livingStatus ===
        'Deceased';

    const hasRecordedDeath =
        deceased
        && geneoPersonHasRecordedDeath(
            person
        );

    const detailedStyle = settings.style === 'details';

    const birthDate =
        fields.dates
            ? geneoPersonCardVitalDateLabel(
                person.birth,
                settings.dateFormat
            )
            : '';

    const deathDate =
        fields.dates
        && deceased
            ? geneoPersonCardVitalDateLabel(
                person.death,
                settings.dateFormat
            )
            : '';

    const birthPlace =
        detailedStyle
        && fields.birthPlace
            ? geneoPersonPlaceLabel(
                person.birth,
                person,
                'birth'
            )
            : '';

    const deathPlace =
        detailedStyle
        && fields.deathPlace
        && deceased
            ? geneoPersonPlaceLabel(
                person.death,
                person,
                'death'
            )
            : '';

    const birthEvent =
        detailedStyle
        && (
            birthDate
          || birthPlace
        )
            ? {
                date: birthDate,
                place: birthPlace
            }
            : null;

    const deathEvent =
        detailedStyle
        && (
            deathDate
          || deathPlace
        )
            ? {
                date: deathDate,
                place: deathPlace
            }
            : null;

    const structuredLife =
        detailedStyle
        && Boolean(
            birthEvent
          || deathEvent
        );

    const lifeSpan =
        fields.dates
        && !detailedStyle
            ? geneoPersonCardLifeSpan(
                person,
                settings.dateFormat
            )
            : '';
    const portraitLifeSpan = settings.style === 'portrait' && fields.dates
        ? birthDate && deathDate
            ? `${birthDate} – ${deathDate}`
            : birthDate
                ? geneoText('person.bornOn', { date: genealogyDateMidSentence(birthDate) })
                : deathDate
                    ? geneoText('person.diedOn', { date: genealogyDateMidSentence(deathDate) })
                    : ''
        : '';

    /*
       * Living is intentionally not presented
       * as a card status. Only exceptional or
       * unresolved states appear.
       */
    const displayStatus =
        fields.livingStatus
        && (
            (
                deceased
            && !hasRecordedDeath
            )
          || person.livingStatus ===
            'Unknown'
        )
            ? person.livingStatus
            : '';

    return {
        person,
        settings,
        fields,
        displayName,
        maidenName,
        showPhoto:
          Boolean(fields.photo),
        lifeSpan,
        portraitLifeSpan,
        structuredLife,
        birthEvent,
        deathEvent,
        displayStatus,
        displayStatusLabel: displayStatus ? geneoLivingStatusLabel(displayStatus, person?.gender) : ''
    };
}

function geneoPersonCardReferenceSize(
    node,
    diagram = selectedGeneographDiagram()
)
{
    const style =
        geneoPersonCardEffectiveSettings(
            node,
            diagram
        ).style
        || 'details';

    const base =
        GENEO_PERSON_CARD_GEOMETRY[
            style
        ]
        || GENEO_PERSON_CARD_GEOMETRY
            .details;

    return {
        width:
          base.width,

        height:
          base.height
    };
}

function geneoPersonCardGeometry(
    node,
    diagram = selectedGeneographDiagram()
)
{
    const style =
        geneoPersonCardEffectiveSettings(
            node,
            diagram
        ).style
        || 'details';

    return (
        GENEO_PERSON_CARD_GEOMETRY[style]
        || GENEO_PERSON_CARD_GEOMETRY.details
    );
}

function geneoPersonCardDimensionFactors(
    node,
    diagram = selectedGeneographDiagram()
)
{
    const geometry =
        geneoPersonCardGeometry(
            node,
            diagram
        );

    return {
        width:
          geneoNumber(
              Number(node?.width)
              / geometry.width,
              1,
              geometry.minWidth
              / geometry.width,
              geometry.maxWidth
              / geometry.width
          ),

        height:
          geneoNumber(
              Number(node?.height)
              / geometry.height,
              1,
              geometry.minHeight
              / geometry.height,
              geometry.maxHeight
              / geometry.height
          )
    };
}

function geneoSetPersonCardDimensions(
    node,
    factors,
    diagram = selectedGeneographDiagram()
)
{
    if (node?.type !== 'person')
    {
        return;
    }

    const geometry =
        geneoPersonCardGeometry(
            node,
            diagram
        );

    node.width =
        geneoNumber(
            geometry.width
            * geneoNumber(
                factors?.width,
                1
            ),
            geometry.width,
            geometry.minWidth,
            geometry.maxWidth
        );

    node.height =
        geneoNumber(
            geometry.height
            * geneoNumber(
                factors?.height,
                1
            ),
            geometry.height,
            geometry.minHeight,
            geometry.maxHeight
        );
}

function geneoCapturePersonCardDimensions(
    nodes,
    diagram = selectedGeneographDiagram()
)
{
    return new Map(
        (
            Array.isArray(nodes)
                ? nodes
                : []
        )
            .filter(
                node =>
                    node?.type === 'person'
            )
            .map(
                node => [
                    node.id,
                    geneoPersonCardDimensionFactors(
                        node,
                        diagram
                    )
                ]
            )
    );
}

function geneoRestorePersonCardDimensions(
    dimensionMap,
    diagram = selectedGeneographDiagram()
)
{
    if (!(dimensionMap instanceof Map))
    {
        return;
    }

    dimensionMap.forEach(
        (factors, nodeId) =>
        {
            const node =
                getGeneographNode(nodeId);

            if (node?.type !== 'person')
            {
                return;
            }

            geneoSetPersonCardDimensions(
                node,
                factors,
                diagram
            );
        }
    );
}

function geneoPersonCardPhotoBaseSize(
    settings
)
{
    const style =
        settings?.style
        || 'details';

    const chartBase = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.avatarSize : 96;
    const baseSize = {
        details: chartBase,
        chart: chartBase,
        portrait: 200
    }[style] || chartBase;

    return baseSize * geneoPersonCardEnumValue('photoSize', settings?.photoSize, 100) / 100;
}

function geneoPersonCardCssVariables(
    node,
    settings =
        geneoPersonCardEffectiveSettings(
            node
        )
)
{
    const photo =
        geneoPersonCardPhotoBaseSize(
            settings
        );

    return [
        `--geneo-card-photo-target:${photo}px`,
        `--geneo-card-name-size:${settings.nameFontSize}px`,
        `--geneo-card-details-size:${settings.detailsFontSize}px`
    ];
}

function geneoPersonCardMinimumSize(
    node,
    width = node?.width,
    diagram = selectedGeneographDiagram()
)
{
    const geometry =
        geneoPersonCardGeometry(
            node,
            diagram
        );
    const settings = geneoPersonCardEffectiveSettings(node, diagram);
    // A card with a photo beside the name stops shrinking where the photo and its padding
    // still fit, so the photo never sticks out of the card (#953). Compact photos fill the
    // card's height and portrait photos shrink with it, so they need no more room.
    const photo = settings.fields.photo && ['details', 'chart'].includes(settings.style)
        ? Math.min(geneoPersonCardPhotoBaseSize(settings), Math.max(0, Number(width) - 145))
        : 0;
    const padding = typeof SCENE_CHART_CARD_GEOMETRY !== 'undefined' ? SCENE_CHART_CARD_GEOMETRY.padding : 14;

    return {
        width: geometry.minWidth,
        height: Math.min(geometry.maxHeight,
            Math.max(geometry.minHeight, Math.ceil(photo + padding * 2)))
    };
}

function ensureGeneographPersonCardSize(
    node,
    diagram = selectedGeneographDiagram()
)
{
    if (node?.type !== 'person')
    {
        return;
    }

    const geometry =
        geneoPersonCardGeometry(
            node,
            diagram
        );

    node.width =
        geneoNumber(
            node.width,
            geometry.width,
            geometry.minWidth,
            geometry.maxWidth
        );

    node.height =
        geneoNumber(
            node.height,
            geometry.height,
            geneoPersonCardMinimumSize(node, node.width, diagram).height,
            geometry.maxHeight
        );
}

function geneoPersonCardUsesAutoHeight(
    node,
    diagram = selectedGeneographDiagram()
)
{
    if (node?.type !== 'person')
    {
        return false;
    }

    const settings =
        geneoPersonCardEffectiveSettings(
            node,
            diagram
        );

    return (
        settings.style === 'details'
        && settings.heightMode === 'auto'
    );
}

function geneoAutoPersonHeightSignature(
    node,
    person,
    diagram
)
{
    const settings =
        geneoPersonCardEffectiveSettings(
            node,
            diagram
        );

    return JSON.stringify([
        state.language,
        Boolean(diagram.canvas.snapToGrid),
        Math.round(
            geneoNumber(
                node.width,
                0
            ) * 100
        ) / 100,
        settings,
        person?.treePersonId || '',
        person?.photoId || '',
        person?.names || null,
        person?.gender || '',
        person?.livingStatus || '',
        person?.birth || null,
        person?.death || null
    ]);
}

function syncGeneographAutoPersonCardHeights(candidates, onGeometryChanged = null)
{
    const diagram = selectedGeneographDiagram();

    if (!diagram) return false;

    const changed = [];

    const signatureCache =
        geneoCanvasRuntime
            .autoPersonHeightSignatures
        || new Map();

    geneoCanvasRuntime
        .autoPersonHeightSignatures =
            signatureCache;

    const autoNodes = (candidates || diagram.nodes).filter(node => geneoPersonCardUsesAutoHeight(node, diagram));
    if (!candidates)
    {
        const autoNodeIds = new Set(autoNodes.map(node => node.id));
        for (const nodeId of signatureCache.keys())
            if (!autoNodeIds.has(nodeId)) signatureCache.delete(nodeId);
    }

    autoNodes
        .forEach(node =>
        {
            const person = getGeneographPerson(node.personId);
            if (!person) return;

            const signature =
                geneoAutoPersonHeightSignature(
                    node,
                    person,
                    diagram
                );

            if (
                signatureCache.get(node.id)
            === signature
            )
            {
                return;
            }

            signatureCache.set(
                node.id,
                signature
            );

            const geometry =
                geneoPersonCardGeometry(
                    node,
                    diagram
                );

            const naturalHeight = typeof geneoDetailsAutoHeight === 'function'
                ? geneoDetailsAutoHeight(node, person, diagram)
                : node.height;

            const contentHeight = geneoNumber(
                naturalHeight,
                node.height,
                geneoPersonCardMinimumSize(node, node.width, diagram).height,
                geometry.maxHeight
            );
            const nextHeight = diagram.canvas.snapToGrid
                ? Math.min(geometry.maxHeight,
                    Math.ceil(contentHeight / (GENEO_GRID_SIZE * 2)) * GENEO_GRID_SIZE * 2)
                : Math.round(contentHeight);

            if (
                Math.abs(nextHeight - node.height)
            < 1
            )
            {
                return;
            }

            node.height = nextHeight;
            const element = typeof main !== 'undefined' && main?.querySelector
                ? main.querySelector(`article[data-geneo-node="${CSS.escape(node.id)}"]`)
                : null;
            if (element) element.style.height = `${nextHeight}px`;
            changed.push(node);
        });

    if (!changed.length) return false;

    if (onGeometryChanged) onGeometryChanged(changed);
    else updateGeneographLiveGeometry(changed[0], changed);

    const selected = selectedGeneographNode();

    if (
        selected
        && changed.some(
            node => node.id === selected.id
        )
    )
    {
        const heightInput = main.querySelector(
            '[data-geneo-layout="height"]'
        );

        if (heightInput)
        {
            heightInput.value = Math.round(
                selected.height
            );
        }
    }

    return true;
}

function geneoPlaceUsesAutoSize(node)
{
    return (
        node?.type === 'place'
        && node.placeSizeMode !== 'manual'
    );
}

// Place card content, matching `.geneo-place-node-*` in canvas.css. Icon and gap are in
// font sizes: 20 px and 10 px at the default 13 px text.
const GENEO_PLACE_ICON_SIZE = 20 / 13;
const GENEO_PLACE_ICON_GAP = 10 / 13;

function geneoPlacePadding(fontSize)
{
    return Math.max(14, fontSize / 2);
}

// Width of the icon and name in font sizes.
function geneoPlaceContentWidth({ appearance }, name)
{
    return (appearance.showIcon === false ? 0 : GENEO_PLACE_ICON_SIZE + GENEO_PLACE_ICON_GAP)
        + geneoChartMeasureText(name, appearance.fontSize, 600) / appearance.fontSize;
}

function geneoPlaceOutlineWidth({ appearance })
{
    return appearance.stroke?.enabled ? appearance.strokeWidth : 0;
}

// The canvas, previews and exports draw the icon and name at this one size. Content that
// does not fit a card of a manual size becomes smaller as a whole instead of being cut.
function geneoPlaceCardLayout(node, name)
{
    const content = geneoPlaceContentWidth(node, name);
    const outline = geneoPlaceOutlineWidth(node);
    const width = node.width - outline * 2;
    const height = node.height - outline * 2 - 8;
    const fontSize = Math.max(1, Math.min(node.appearance.fontSize,
        (width - 28) / content, width / (content + 1), height / GENEO_PLACE_ICON_SIZE));
    return { fontSize, showIcon: node.appearance.showIcon !== false, inset: geneoPlacePadding(fontSize) + outline };
}

// Gives an automatically sized place card the size of its content.
function geneoFitPlaceCard(node)
{
    if (!geneoPlaceUsesAutoSize(node)) return false;
    const { fontSize } = node.appearance;
    const content = geneoPlaceContentWidth(node, resolveGeneographPlace(node).displayName);
    const defaults = geneoNodeDefaults('place');
    const outline = geneoPlaceOutlineWidth(node);
    const minimum = geneoNodeMinimumSize(node);
    const maximum = geneoNodeMaximumSize(node);
    const width = geneoNumber(Math.ceil(content * fontSize + (geneoPlacePadding(fontSize) + outline) * 2 + 2),
        defaults.width, minimum.width, maximum.width);
    const height = geneoNumber(Math.max(defaults.height, Math.ceil(GENEO_PLACE_ICON_SIZE * fontSize + outline * 2 + 22)),
        defaults.height, minimum.height, maximum.height);
    if (width === node.width && height === node.height) return false;
    Object.assign(node, { width, height });
    return true;
}

// A page element of a place card follows the size of its node.
function geneoSizePlaceElement(element, node)
{
    element.style.width = `${node.width}px`;
    element.style.height = `${node.height}px`;
    element.style.setProperty('--geneo-node-font-size',
        `${geneoPlaceCardLayout(node, resolveGeneographPlace(node).displayName).fontSize}px`);
}

function syncGeneographAutoPlaceSizes(candidates, onGeometryChanged = null)
{
    const diagram =
        selectedGeneographDiagram();

    if (!diagram)
    {
        return false;
    }

    const changed = (candidates || diagram.nodes).filter(geneoFitPlaceCard);
    changed.forEach(node =>
    {
        const element = main.querySelector(`article[data-geneo-node="${CSS.escape(node.id)}"]`);
        if (element) geneoSizePlaceElement(element, node);
    });

    if (!changed.length)
    {
        return false;
    }

    if (onGeometryChanged) onGeometryChanged(changed);
    else updateGeneographLiveGeometry(changed[0], changed);

    const selected =
        selectedGeneographNode();

    if (
        selected
        && changed.some(
            node => node.id === selected.id
        )
    )
    {
        const widthInput =
            main.querySelector(
                '[data-geneo-layout="width"]'
            );

        const heightInput =
            main.querySelector(
                '[data-geneo-layout="height"]'
            );

        if (widthInput)
        {
            widthInput.value =
                Math.round(selected.width);
        }

        if (heightInput)
        {
            heightInput.value =
                Math.round(selected.height);
        }
    }

    return true;
}

function geneoNodeCornerRadius(node, diagram = selectedGeneographDiagram(), personOverride = undefined)
{
    if (node?.type === 'person')
    {
        return (
            geneoPersonCardEffectiveSettings(
                node, diagram, personOverride
            ).cornerRadius
        );
    }

    if (Number.isFinite(node?.appearance?.cornerRadius))
    {
        return node.appearance.cornerRadius;
    }

    return 8;
}

function geneoSemanticColor(token)
{
    return getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}

function geneoDefaultCanvasColor()
{
    return geneoSemanticColor('--tree-canvas-surface');
}

// Dots and grid contrast with the canvas's own background, whatever the app
// theme (#950): dark ink on light backgrounds, light ink on dark ones.
function geneoCanvasPatternInk(paint)
{
    return treePaletteLabelInk(normalizeGeneoHexColor(paint?.color, geneoDefaultCanvasColor()));
}

function geneoCanvasBackgroundStyle(paint)
{
    return `--geneo-canvas-background:${geneoPaintCssColor(paint)};--geneo-canvas-pattern-ink:${geneoCanvasPatternInk(paint)}`;
}

// Updates the canvas and the pattern swatches in place while the background changes.
function geneoApplyCanvasBackgroundStyle(paint)
{
    for (const element of document.querySelectorAll('[data-geneo-canvas-viewport], [data-geneo-canvas-background-style]'))
    {
        element.style.setProperty('--geneo-canvas-background', geneoPaintCssColor(paint));
        element.style.setProperty('--geneo-canvas-pattern-ink', geneoCanvasPatternInk(paint));
    }
}

function createEmptyGeneographDiagram({ colorPersonCardsByGender = true, personCardStyle = 'chart' } = {})
{
    return {
        themeProvenanceVersion: 1,
        canvas: {
            backgroundPaint: { color: geneoDefaultCanvasColor(), opacity: 100, enabled: true },
            backgroundOverride: false,
            backgroundPattern: 'dots',
            semanticZoom: true,
            snapToGrid: true,
            alwaysShowSockets: false,
            shadowEnabled: true,
            linkIndicators: false,
            colorPersonCardsByGender
        },
        personCardDefaults:
          normalizeGeneographPersonCardSettings({ style: personCardStyle }),
        cardAppearanceDefaults: geneoDefaultCardAppearances(),
        connectionDefaults: geneoDefaultConnectionStyle(),
        assets: [],
        people: [],
        families: [],
        nodes: [],
        connections: []
    };
}

function selectedGeneographDiagram()
{
    return selectedGeneographBoard()?.diagram || null;
}

function geneoDiagramItem(collection, id)
{
    const diagram = selectedGeneographDiagram();
    const items = diagram?.[collection];
    const indexed = geneoDiagramIndexPart(diagram, collection, () => geneoFirstByKey(items, item => item.id));
    return (indexed ? indexed.get(id) : items?.find(item => item.id === id)) || null;
}

function getGeneographNode(nodeId)
{
    return geneoDiagramItem('nodes', nodeId);
}

function getGeneographConnection(connectionId)
{
    return geneoDiagramItem('connections', connectionId);
}

function getGeneographPerson(personId)
{
    return geneoDiagramItem('people', personId);
}

function normalizeGeneographPersonNames(person = {})
{
    const source = person.names && typeof person.names === 'object' ? person.names : {};
    return {
        first: String(source.first || '').trim(),
        middle: String(source.middle || '').trim(),
        last: String(source.last || '').trim(),
        maiden: String(source.maiden || '').trim()
    };
}

function normalizeGeneographPersonVital(value, projectId)
{
    const source = value && typeof value === 'object' ? value : {};
    const normalized = normalizeGenealogyDateInput(value || emptyGenealogyDate('Exact date'));
    const requestedPlaceId = cleanDatePlaceId(source.placeId || normalized.placeId);
    const place = requestedPlaceId
        ? (sampleData.places || []).find(item => item.id === requestedPlaceId && item.projectId === projectId)
        : null;
    return {
        ...normalized,
        placeId: place?.id || null,
        placeText: String(source.placeText || '').trim()
    };
}

// A generated board father: an explicit role and no recorded name, never
// inferred from name text (CR-061, as isUnnamedFatherPlaceholder for people).
function geneoBoardUnnamedFatherPlaceholder(person)
{
    return person?.placeholderRole === 'father'
        && !Object.values(normalizeGeneographPersonNames(person)).some(Boolean);
}

// Recording any name part turns the placeholder into an ordinary board person.
function clearGeneoBoardPlaceholderRole(person)
{
    if (person?.placeholderRole && Object.values(normalizeGeneographPersonNames(person)).some(Boolean))
        delete person.placeholderRole;
    return person;
}

// Board people display through sample provenance; comparisons and matching use
// geneoPersonCanonicalName.
function geneoPersonDisplayNames(person, board = selectedGeneographBoard())
{
    if (geneoBoardUnnamedFatherPlaceholder(person))
        return { ...normalizeGeneographPersonNames(person || {}), first: geneoText('person.unknownFather') };
    return geneoPersonLocalizedNames(person, board);
}

// Each recorded name segment as the card shows it: the sample translation
// while the segment is unchanged, otherwise the stored value.
function geneoPersonLocalizedNames(person, board = selectedGeneographBoard())
{
    const names = normalizeGeneographPersonNames(person || {});
    const treePerson = geneoLinkedSampleTreePerson(person, board);
    for (const segment of Object.keys(names))
    {
        const stored = names[segment];
        const display = geneoBoardSampleText('people', person, 'names.' + segment, stored, board).trim();
        // A board copy of a sample Tree person shows the Tree person's localized
        // name while its segment still equals the Tree person's stored value.
        names[segment] = treePerson && stored && display === stored
            && stored === String(treePerson.names?.[segment] ?? '').trim()
            ? String(localizedBuiltInSampleField('person', treePerson, 'names.' + segment,
                { projectId: treePerson.projectId }) || stored).trim()
            : display;
    }
    return names;
}

function geneoLinkedSampleTreePerson(person, board = selectedGeneographBoard())
{
    const projectId = board?.projectId;
    if (!person?.treePersonId || !projectId || typeof localizedBuiltInSampleField !== 'function'
        || (typeof state !== 'undefined' && i18nIsFallbackLanguage())
        || typeof isBuiltInSampleProject !== 'function' || !isBuiltInSampleProject(projectId)
        || typeof acquireProjectReadModel !== 'function') return null;
    const treePerson = projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.get(person.treePersonId);
    return treePerson?.projectId === projectId ? treePerson : null;
}

function geneoPersonDisplayName(person, board = selectedGeneographBoard())
{
    return composePersonDisplayName(geneoPersonDisplayNames(person, board)) || unknownPersonName(person);
}

// Language-independent, as formatPersonFullName for project people.
function geneoPersonCanonicalName(person)
{
    if (geneoBoardUnnamedFatherPlaceholder(person)) return 'Unknown father';
    const names = normalizeGeneographPersonNames(person || {});
    return [names.first, names.middle, names.last].filter(Boolean).join(' ') || 'Unknown';
}

function geneoPersonInitials(person)
{
    const names = geneoPersonDisplayNames(person);
    const parts = [names.first, names.last].filter(Boolean);
    return (parts.map(value => value[0]).join('').slice(0, 2) || 'U').toUpperCase();
}

function geneoPersonLifeDates(person)
{
    const birth = formatGenealogyDateLabel(person?.birth);
    const death = person?.livingStatus === 'Deceased' ? formatGenealogyDateLabel(person?.death) : '';
    if (birth && death) return `${birth} – ${death}`;
    if (birth) return geneoText('person.bornOn', { date: genealogyDateMidSentence(birth) });
    if (death) return geneoText('person.diedOn', { date: genealogyDateMidSentence(death) });
    return geneoText('person.datesUnknown');
}

// Displayed place of a board person's vital: the linked place through its
// display owner, otherwise the free text through the board's sample
// provenance when the person and vital key are known.
function geneoPersonPlaceLabel(vital, person = null, vitalKey = '')
{
    const place = vital?.placeId ? getPlace(vital.placeId) : null;
    if (place) return placeLocalizedDisplayText(place);
    const text = String(vital?.placeText || '').trim();
    return person && vitalKey ? geneoBoardSampleText('people', person, `${vitalKey}.placeText`, text).trim() : text;
}

function getGeneographFamily(familyId)
{
    return geneoDiagramItem('families', familyId);
}

function normalizeGeneographIdArray(
    value
)
{
    if (!Array.isArray(value))
    {
        return [];
    }

    return [
        ...new Set(
            value
                .map(item =>
                    String(
                        item || ''
                    ).trim()
                )
                .filter(Boolean)
        )
    ];
}

function getProjectBoards(
    projectId =
        currentProjectId(),
    {
        includeArchived =
            false
    } = {}
)
{
    return (
        sampleData.boards
        || []
    ).filter(board =>
        board.projectId
          === projectId
        && (
            includeArchived
          || !board.archived
        )
    );
}

function getGeneographBoard(
    boardId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const board =
        (
            sampleData.boards
          || []
        ).find(item =>
            // IDs are unique only within a project.
            item.id === boardId
            && (!projectId || item.projectId === projectId)
        )
        || null;

    if (
        !board
        || (
            projectId
          && board.projectId
            !== projectId
        )
    )
    {
        return null;
    }

    return board;
}

function getProjectBoardCollections(
    projectId =
        currentProjectId()
)
{
    return (
        sampleData.boardCollections
        || []
    ).filter(collection =>
        collection.projectId
          === projectId
    );
}

function getBoardCollection(
    collectionId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const collection =
        (
            sampleData.boardCollections
          || []
        ).find(item =>
            item.id === collectionId
        )
        || null;

    if (
        !collection
        || (
            projectId
          && collection.projectId
            !== projectId
        )
    )
    {
        return null;
    }

    return collection;
}

function getCollectionsForBoard(
    boardId,
    {
        projectId =
            currentProjectId()
    } = {}
)
{
    const board =
        getGeneographBoard(
            boardId,
            {
                projectId
            }
        );

    if (!board)
    {
        return [];
    }

    return (
        board.collectionIds
        || []
    )
        .map(collectionId =>
            getBoardCollection(
                collectionId,
                {
                    projectId:
                board.projectId
                }
            )
        )
        .filter(Boolean);
}

function getBoardsForCollection(
    collectionId,
    {
        projectId =
            currentProjectId(),

        includeArchived =
            false
    } = {}
)
{
    const collection =
        getBoardCollection(
            collectionId,
            {
                projectId
            }
        );

    if (!collection)
    {
        return [];
    }

    return getProjectBoards(
        collection.projectId,
        {
            includeArchived
        }
    ).filter(board =>
        (
            board.collectionIds
          || []
        ).includes(
            collection.id
        )
    );
}

function setBoardCollections(
    boardId,
    collectionIds,
    {
        projectId =
            currentProjectId(),

        touchModified =
            true
    } = {}
)
{
    const board =
        getGeneographBoard(
            boardId,
            {
                projectId
            }
        );

    if (!board)
    {
        return null;
    }

    const validCollectionIds =
        new Set(
            getProjectBoardCollections(
                board.projectId
            ).map(collection =>
                collection.id
            )
        );

    const nextCollectionIds =
        normalizeGeneographIdArray(
            collectionIds
        ).filter(collectionId =>
            validCollectionIds.has(
                collectionId
            )
        );

    const unchanged =
        nextCollectionIds.length
          === board.collectionIds.length
        && nextCollectionIds.every(
            (
                collectionId,
                index
            ) =>
                collectionId
              === board.collectionIds[
                  index
              ]
        );

    if (unchanged)
    {
        return board;
    }

    board.collectionIds =
        nextCollectionIds;

    if (touchModified)
    {
        touchGeneographBoard(
            board,
            null,
            { recordActivity: false }
        );
    }

    return board;
}

function removeBoardFromCollection(
    boardId,
    collectionId,
    options = {}
)
{
    const board =
        getGeneographBoard(
            boardId,
            {
                projectId:
              options.projectId
              || currentProjectId()
            }
        );

    if (!board)
    {
        return null;
    }

    return setBoardCollections(
        board.id,
        board.collectionIds.filter(
            id =>
                id !== collectionId
        ),
        options
    );
}

function setGeneographBoardArchived(
    boardId,
    archived,
    {
        projectId =
            currentProjectId(),

        touchModified =
            true
    } = {}
)
{
    const board =
        getGeneographBoard(
            boardId,
            {
                projectId
            }
        );

    if (!board)
    {
        return null;
    }

    const nextArchived =
        Boolean(
            archived
        );

    if (
        board.archived
          === nextArchived
    )
    {
        return board;
    }

    board.archived =
        nextArchived;

    if (touchModified)
    {
        touchGeneographBoard(
            board,
            null,
            { recordActivity: false }
        );
    }

    return board;
}

function createGeneographCollection({
    id = createRuntimeId('board-col'),
    name,
    description = '',
    projectId =
        currentProjectId()
} = {})
{
    projectId = validProjectById(projectId)?.id || '';
    const normalizedName =
        String(
            name || ''
        ).trim();

    if (!normalizedName || !projectId)
    {
        return null;
    }

    const collection = {
        id,

        projectId,

        name:
          normalizedName,

        description:
          String(
              description || ''
          ).trim()
    };

    sampleData.boardCollections.push(
        collection
    );
    if (typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId,
            category: 'board-collection',
            action: 'created',
            module: 'Geneograph',
            targetId: collection.id,
            targetType: 'board-collection',
            label: collection.name
        });
    }
    markPrototypeSessionEdited();

    return collection;
}

function activeGeneographCollection()
{
    if (
        state.geneoLibraryView
          !== 'collection'
        || !state
            .geneoActiveCollectionId
    )
    {
        return null;
    }

    return getBoardCollection(
        state.geneoActiveCollectionId
    );
}

function geneographLibraryContext()
{
    const activeCollection =
        activeGeneographCollection();

    if (activeCollection)
    {
        return {
            title:
            geneoBoardCollectionDisplayName(activeCollection),

            icon:
            icon.folder,

            description:
            geneoBoardCollectionDisplayField(activeCollection, 'description')
        };
    }

    const icons = {
        all: icon.whiteboard,
        favorites: icon.star,
        unassigned: icon.folder,
        archived: icon.archive,
        collection: icon.folder
    };
    const view = Object.hasOwn(icons, state.geneoLibraryView) ? state.geneoLibraryView : 'all';

    return {
        title:
        geneoText(`library.views.${view}`),

        icon:
        icons[view],

        description:
        view === 'unassigned' || view === 'archived' ? geneoText(`library.descriptions.${view}`) : ''
    };
}

function geneographBoardSearchText(
    board
)
{
    const collections =
        getCollectionsForBoard(
            board.id,
            {
                projectId:
              board.projectId
            }
        )
            .map(geneoBoardCollectionSearchText)
            .join(' ');

    return `
        ${board.title || ''}
        ${board.description || ''}
        ${geneoBoardDisplayTitle(board)}
        ${geneoBoardDisplayField(board, 'description')}
        ${collections}
      `
        .trim()
        .toLowerCase();
}

// Board titles and descriptions and collection names and descriptions display
// through sample provenance. Stored values stay canonical for edits, matching,
// file export and activity labels; search matches stored and displayed text.
function geneoBoardDisplayField(board, field)
{
    if (!board) return '';
    return localizedBuiltInSampleField('board', board, field, { projectId: board.projectId });
}

function geneoBoardDisplayTitle(board)
{
    return geneoBoardDisplayField(board, 'title').trim() || geneoText('library.untitledBoard');
}

function geneoBoardCollectionDisplayField(collection, field)
{
    if (!collection) return '';
    return localizedBuiltInSampleField('boardCollection', collection, field, { projectId: collection.projectId });
}

function geneoBoardCollectionDisplayName(collection)
{
    return geneoBoardCollectionDisplayField(collection, 'name').trim() || geneoText('collections.untitled');
}

function geneoBoardCollectionSearchText(collection)
{
    return [
        collection?.name,
        collection?.description,
        geneoBoardCollectionDisplayField(collection, 'name'),
        geneoBoardCollectionDisplayField(collection, 'description')
    ].filter(Boolean).join(' ').toLowerCase();
}

function geneographBoardModifiedTime(board)
{
    const timestamp = Date.parse(board.modifiedAt || '');
    return Number.isFinite(timestamp) ? timestamp : 0;
}

