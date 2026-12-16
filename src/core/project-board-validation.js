// Detached validation of the canvases inside a project draft: metadata, canvas
// settings, card defaults, assets, people, families, nodes, panels and
// connections. validateProjectDraft in core/validation.js calls validateProjectBoard.

function validateProjectBoardMetadata(boardValidation)
{
    const { board, errors, rejectUnknownFields } = boardValidation;
    const owner = 'boards/' + board.id;
    rejectUnknownFields(owner, board, ['id', 'projectId', 'title', 'description', 'collectionIds',
        'favorite', 'archived', 'createdAt', 'modifiedAt', 'thumb', 'diagram', 'people', 'evidence', 'questions', 'modified']);
    if (Object.hasOwn(board, 'thumb') && typeof board.thumb !== 'string')
        errors.push(owner + '.thumb must be text when set.');
    for (const field of ['people', 'evidence', 'questions'])
        if (Object.hasOwn(board, field))
            errors.push(owner + ' contains retired board field ' + field + '.');
    if (typeof board.title !== 'string' || !board.title.trim() || board.title.length > 160)
        errors.push(owner + '.title must be nonempty text of at most 160 characters.');
    if (typeof board.description !== 'string' || board.description.length > 500)
        errors.push(owner + '.description must be text of at most 500 characters.');
    if (!Array.isArray(board.collectionIds))
        errors.push(owner + '.collectionIds must be an array.');
    for (const field of ['favorite', 'archived'])
        if (typeof board[field] !== 'boolean') errors.push(owner + '.' + field + ' must be boolean.');
    for (const field of ['createdAt', 'modifiedAt'])
        if (typeof board[field] !== 'string' || !Number.isFinite(Date.parse(board[field])))
            errors.push(owner + '.' + field + ' must be a valid timestamp.');
    if (Object.hasOwn(board, 'modified'))
        errors.push(owner + ' contains retired display date modified.');
    const diagram = board.diagram;
    Object.assign(boardValidation, { owner, diagram });
}

function validateProjectBoardCanvas(boardValidation)
{
    const { errors, rejectUnknownFields, owner, diagram } = boardValidation;
    rejectUnknownFields(owner + '.diagram', diagram, ['themeProvenanceVersion', 'canvas', 'personCardDefaults',
        'cardAppearanceDefaults', 'connectionDefaults', 'assets', 'people', 'families', 'nodes', 'connections']);
    function validatePaint(path, paint)
    {
        if (!isProjectDataRecord(paint) || typeof paint.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(paint.color)
            || !Number.isInteger(paint.opacity) || paint.opacity < 0 || paint.opacity > 100
            || typeof paint.enabled !== 'boolean')
            errors.push(path + ' must contain a hex color, integer opacity from 0 to 100, and boolean enabled flag.');
        if (isProjectDataRecord(paint)) rejectUnknownFields(path, paint, ['color', 'opacity', 'enabled']);
    }
    function validateAppearancePaints(path, appearance)
    {
        if (!isProjectDataRecord(appearance))
        {
            errors.push(path + ' must be a record.');
            return;
        }
        rejectUnknownFields(path, appearance, ['fill', 'stroke', 'text', 'strokeWidth', 'strokePattern',
            'paintOverrides', 'styleOverrides', 'shadowEnabled', 'cornerRadius', 'fontSize', 'imageOpacity', 'showIcon', 'linkIndicator',
            'backgroundColor', 'strokeColor', 'textColor', 'strokeType']);
        if (appearance.shadowEnabled != null && typeof appearance.shadowEnabled !== 'boolean')
            errors.push(path + '.shadowEnabled must be boolean or null.');
        if (Object.hasOwn(appearance, 'linkIndicator') && typeof appearance.linkIndicator !== 'boolean')
            errors.push(path + '.linkIndicator must be boolean.');
        if (Object.hasOwn(appearance, 'showIcon') && typeof appearance.showIcon !== 'boolean')
            errors.push(path + '.showIcon must be boolean.');
        if (Object.hasOwn(appearance, 'styleOverrides'))
        {
            const flags = appearance.styleOverrides;
            if (!isProjectDataRecord(flags))
                errors.push(path + '.styleOverrides must be a record.');
            else
            {
                const fields = ['strokeWidth', 'strokePattern'];
                rejectUnknownFields(path + '.styleOverrides', flags, fields);
                for (const field of fields)
                    if (typeof flags[field] !== 'boolean')
                        errors.push(path + '.styleOverrides.' + field + ' must be boolean.');
            }
        }
        for (const [field, minimum, maximum] of [
            ['strokeWidth', GENEO_STROKE_WIDTH_MIN, GENEO_STROKE_WIDTH_MAX],
            ['cornerRadius', 0, 32], ['imageOpacity', 0, 100], ['fontSize', 8, 72]
        ])
            if (Object.hasOwn(appearance, field) && (!Number.isInteger(appearance[field])
                || appearance[field] < minimum || appearance[field] > maximum))
                errors.push(path + '.' + field + ' is outside its supported range.');
        if (Object.hasOwn(appearance, 'strokePattern') && !GENEO_LINE_PATTERNS.includes(appearance.strokePattern))
            errors.push(path + '.strokePattern must be solid, dashed, dotted or alternating.');
        for (const field of ['fill', 'stroke', 'text'])
            if (appearance && Object.hasOwn(appearance, field))
                validatePaint(path + '.' + field, appearance[field]);
    }
    validatePaint(owner + '.diagram.canvas.backgroundPaint', diagram?.canvas?.backgroundPaint);
    validatePaint(owner + '.diagram.connectionDefaults.line', diagram?.connectionDefaults?.line);
    const canvasPath = owner + '.diagram.canvas';
    const canvas = diagram.canvas;
    if (!isProjectDataRecord(canvas) || !['clear', 'dots', 'grid'].includes(canvas.backgroundPattern)
        || !isProjectDataRecord(canvas.backgroundPaint))
        errors.push(canvasPath + ' requires a background pattern and paint.');
    if (isProjectDataRecord(canvas))
    {
        const flags = ['snapToGrid', 'alwaysShowSockets', 'shadowEnabled', 'linkIndicators', 'colorPersonCardsByGender'];
        rejectUnknownFields(canvasPath, canvas, ['backgroundPattern', 'backgroundPaint', 'backgroundOverride', ...flags, 'semanticZoom',
            'gridVisible', 'backgroundColor']);
        for (const field of flags)
            if (typeof canvas[field] !== 'boolean') errors.push(canvasPath + '.' + field + ' must be boolean.');
        if (Object.hasOwn(canvas, 'semanticZoom') && typeof canvas.semanticZoom !== 'boolean')
            errors.push(canvasPath + '.semanticZoom must be boolean.');
        for (const field of ['gridVisible', 'backgroundColor'])
            if (Object.hasOwn(canvas, field))
                errors.push(canvasPath + ' contains retired field ' + field + '.');
    }
    if (diagram?.themeProvenanceVersion === 1)
    {
        const validateOverrides = (path, overrides) =>
        {
            if (!isProjectDataRecord(overrides)
                || !['fill', 'stroke', 'text'].every(key => typeof overrides[key] === 'boolean'))
                errors.push(path + '.paintOverrides must contain boolean fill, stroke and text flags.');
        };
        if (typeof diagram.canvas?.backgroundOverride !== 'boolean')
            errors.push(owner + '.diagram.canvas.backgroundOverride must be boolean.');
        if (typeof diagram.connectionDefaults?.lineOverride !== 'boolean')
            errors.push(owner + '.diagram.connectionDefaults.lineOverride must be boolean.');
        for (const [key, appearance] of Object.entries(diagram.cardAppearanceDefaults || {}))
            validateOverrides(owner + '.diagram.cardAppearanceDefaults.' + key, appearance?.paintOverrides);
        if (Array.isArray(diagram.nodes))
            for (const [index, node] of diagram.nodes.entries())
                validateOverrides(owner + '.diagram.nodes[' + index + '].appearance', node?.appearance?.paintOverrides);
    }
    else
        errors.push(owner + '.diagram.themeProvenanceVersion is unsupported.');
    Object.assign(boardValidation, { validatePaint, validateAppearancePaints });
}

function validateProjectBoardCardDefaults(boardValidation)
{
    const { errors, rejectUnknownFields, owner, diagram } = boardValidation;
    function validateCardPresentation(path, settings)
    {
        if (!isProjectDataRecord(settings)) return;
        for (const key of GENEO_PERSON_CARD_FORMAT_KEYS)
            if (settings[key] != null && !geneoPersonCardSettingValueIsValid(key, settings[key]))
                errors.push(path + '.' + key + ' has an unsupported value.');
        if (Object.hasOwn(settings, 'fields'))
        {
            const keys = Object.keys(geneoDefaultPersonCardSettings().fields);
            if (!isProjectDataRecord(settings.fields))
                errors.push(path + '.fields must be a record.');
            else
            {
                rejectUnknownFields(path + '.fields', settings.fields, keys);
                for (const key of keys)
                    if (Object.hasOwn(settings.fields, key) && typeof settings.fields[key] !== 'boolean')
                        errors.push(path + '.fields.' + key + ' must be boolean.');
            }
        }
    }
    const cardDefaults = diagram.personCardDefaults;
    validateCardPresentation(owner + '.diagram.personCardDefaults', cardDefaults);
    if (!isProjectDataRecord(cardDefaults) || !GENEO_PERSON_CARD_STYLES.includes(cardDefaults.style))
        errors.push(owner + '.diagram.personCardDefaults requires a supported card style.');
    for (const style of GENEO_PERSON_CARD_STYLES)
    {
        const settings = cardDefaults?.styleSettings?.[style];
        validateCardPresentation(owner + '.diagram.personCardDefaults.styleSettings.' + style, settings);
        if (!isProjectDataRecord(settings) || !GENEO_PERSON_CARD_PHOTO_SIZES.includes(settings.photoSize)
            || !Object.keys(GENEO_PERSON_CARD_FONT_RANGES).every(key => geneoValidPersonCardFontSize(key, settings[key])))
            errors.push(owner + '.diagram.personCardDefaults.styleSettings.' + style + ' has invalid font or photo sizes.');
    }
    for (const gender of ['neutral', 'male', 'female', 'unknown'])
    {
        const appearance = diagram.cardAppearanceDefaults?.[gender];
        const path = owner + '.diagram.cardAppearanceDefaults.' + gender;
        for (const field of ['fill', 'stroke', 'text'])
            if (!appearance || !Object.hasOwn(appearance, field))
                errors.push(path + '.' + field + ' is required.');
    }
    const connectionDefaults = diagram.connectionDefaults;
    if (!Number.isInteger(connectionDefaults?.width) || connectionDefaults.width < GENEO_STROKE_WIDTH_MIN
        || connectionDefaults.width > GENEO_STROKE_WIDTH_MAX
        || !GENEO_LINE_PATTERNS.includes(connectionDefaults.pattern)
        || !GENEO_CONNECTION_ARROWS.includes(connectionDefaults.arrows)
        || !Number.isInteger(connectionDefaults.cornerRadius) || connectionDefaults.cornerRadius < 0 || connectionDefaults.cornerRadius > 32
        || typeof connectionDefaults.showRelationshipDates !== 'boolean')
        errors.push(owner + '.diagram.connectionDefaults requires valid width, pattern, arrows, radius and date visibility.');
    Object.assign(boardValidation, { validateCardPresentation });
}

function indexProjectBoardRecords(boardValidation)
{
    const { errors, owner, diagram } = boardValidation;
    const local = new Map();
    for (const key of ['assets', 'people', 'families', 'nodes', 'connections'])
    {
        if (!Array.isArray(diagram?.[key]))
        {
            errors.push(owner + '.diagram.' + key + ' must be an array.');
            continue;
        }
        const records = new Map();
        for (const [rowIndex, item] of diagram[key].entries())
        {
            if (!isProjectDataRecord(item) || typeof item.id !== 'string' || !item.id.trim() || records.has(item.id))
                errors.push(owner + '.diagram.' + key + '[' + rowIndex + '] requires a record with a unique nonempty ID.');
            else records.set(item.id, item);
        }
        local.set(key, records);
    }
    Object.assign(boardValidation, { local });
}

function validateProjectBoardAssets(boardValidation)
{
    const { errors, rejectUnknownFields, owner, local } = boardValidation;
    function check(record, field, target, id)
    {
        if (id == null || id === '') return;
        const path = owner + '/' + record.id + '.' + field;
        if (typeof id !== 'string' || !id.trim()) errors.push(path + ' must be a nonempty ID when set.');
        else if (!target?.has(id)) errors.push(path + ' references missing ID ' + id);
    }
    for (const asset of local.get('assets').values())
    {
        const path = owner + '.diagram.assets/' + asset.id;
        rejectUnknownFields(path, asset, ['id', 'kind', 'filename', 'displayName', 'src', 'mimeType',
            'width', 'height', 'sizeBytes', 'createdAt', 'updatedAt']);
        if (asset.kind !== 'photo') errors.push(path + '.kind must be photo.');
        if (!PHOTO_UPLOAD_ALLOWED_TYPES.includes(asset.mimeType))
            errors.push(path + '.mimeType must be a supported image type.');
        if (typeof asset.filename !== 'string' || !asset.filename.trim())
            errors.push(path + '.filename must be nonempty text.');
        if (typeof asset.displayName !== 'string')
            errors.push(path + '.displayName must be text.');
        if (Object.hasOwn(asset, 'src') && typeof asset.src !== 'string')
            errors.push(path + '.src must be text when set.');
        for (const field of ['width', 'height', 'sizeBytes'])
            if (!Number.isInteger(asset[field]) || asset[field] < 0)
                errors.push(path + '.' + field + ' must be a nonnegative integer.');
        for (const field of ['createdAt', 'updatedAt'])
            if (typeof asset[field] !== 'string' || !Number.isFinite(Date.parse(asset[field])))
                errors.push(path + '.' + field + ' must be a valid timestamp.');
    }
    Object.assign(boardValidation, { check });
}

function validateProjectBoardPeople(boardValidation)
{
    const { indexes, errors, validateDate, rejectUnknownFields, owner, local, check } = boardValidation;
    for (const person of local.get('people').values())
    {
        const personPath = owner + '/' + person.id;
        rejectUnknownFields(personPath, person, ['id', 'treePersonId', 'syncState', 'names', 'gender',
            'livingStatus', 'birth', 'death', 'photoId', 'photoAssetId', 'photoCrop', 'photoRegion', 'placeholderRole', 'displayName']);
        if (Object.hasOwn(person, 'placeholderRole') && !['mother', 'father'].includes(person.placeholderRole))
            errors.push(personPath + '.placeholderRole must be mother or father.');
        if (!['local', 'linked', 'modified'].includes(person.syncState))
            errors.push(personPath + '.syncState must be local, linked or modified.');
        const names = person.names;
        if (!isProjectDataRecord(names) || typeof names.first !== 'string' || typeof names.last !== 'string'
            || Object.hasOwn(person, 'displayName'))
            errors.push(personPath + ' requires recorded name parts and cannot contain displayName.');
        if (isProjectDataRecord(names))
        {
            const fields = ['first', 'middle', 'last', 'maiden'];
            rejectUnknownFields(personPath + '.names', names, fields);
            for (const field of fields)
                if (Object.hasOwn(names, field) && (typeof names[field] !== 'string' || names[field].length > 1024))
                    errors.push(personPath + '.names.' + field + ' must be text of at most 1024 characters.');
        }
        validateProjectPersonIdentity(person, personPath, errors);
        check(person, 'treePersonId', indexes.get('people'), person.treePersonId);
        check(person, 'photoId', indexes.get('media'), person.photoId);
        check(person, 'photoAssetId', local.get('assets'), person.photoAssetId);
        validateProjectPhotoCrop(person.photoCrop, personPath + '.photoCrop', errors);
        if (person.photoRegion != null && !isProjectImageRegion(person.photoRegion))
            errors.push(personPath + '.photoRegion must be within the photo.');
        for (const field of ['birth', 'death'])
        {
            const vital = person[field];
            validateDate(personPath + '.' + field, vital);
        }
    }
}

function validateProjectBoardFamilies(boardValidation)
{
    const { indexes, errors, validateDate, rejectUnknownFields, owner, local, check } = boardValidation;
    for (const family of local.get('families').values())
    {
        if (!Array.isArray(family.partnerIds) || !Array.isArray(family.children))
        {
            errors.push(owner + '/' + family.id + ' requires partnerIds and children arrays.');
            continue;
        }
        const familyPath = owner + '/' + family.id;
        rejectUnknownFields(familyPath, family, ['id', 'partnerIds', 'children', 'relationshipType',
            'relationshipStatus', 'events', 'marriageType']);
        if (!ADD_PERSON_RELATIONSHIP_TYPES.includes(family.relationshipType)
            && !['Single parent', 'Sibling relationship'].includes(family.relationshipType))
            errors.push(familyPath + '.relationshipType is unsupported.');
        if (!['active', 'ended', 'separated', 'divorced', 'annulled', 'unknown'].includes(family.relationshipStatus))
            errors.push(familyPath + '.relationshipStatus is unsupported.');
        if (Object.hasOwn(family, 'marriageType'))
            errors.push(familyPath + ' contains retired field marriageType.');
        validateProjectFamilyEventRoles(family.events, familyPath + '.events', errors);
        if (!Array.isArray(family.events))
            errors.push(familyPath + '.events must be an array.');
        else
        {
            const ids = new Set();
            for (const [index, event] of family.events.entries())
            {
                const path = familyPath + '.events[' + index + ']';
                if (!isProjectDataRecord(event) || typeof event.id !== 'string' || !event.id.trim() || ids.has(event.id))
                {
                    errors.push(path + ' requires a unique nonempty event ID.');
                    continue;
                }
                ids.add(event.id);
                if (typeof event.gedcomTag !== 'string' || !event.gedcomTag.trim() || Object.hasOwn(event, 'tag'))
                    errors.push(path + ' requires a canonical gedcomTag.');
                rejectUnknownFields(path, event, ['id', 'gedcomTag', 'tag', 'eventType', 'typeLabel',
                    'date', 'placeId', 'placeText', 'address', 'confidence', 'relationshipManagedRole']);
                for (const field of ['eventType', 'typeLabel', 'placeText', 'address', 'confidence'])
                    if (event[field] != null && typeof event[field] !== 'string')
                        errors.push(path + '.' + field + ' must be text or null.');
                validateDate(path + '.date', event.date);
                if (event.placeId != null && event.placeId !== '')
                {
                    if (typeof event.placeId !== 'string' || !event.placeId.trim())
                        errors.push(path + '.placeId must be a nonempty ID when set.');
                    else if (!indexes.get('places').has(event.placeId))
                        errors.push(path + '.placeId references missing Place ' + event.placeId);
                }
            }
        }
        if (family.partnerIds.length > 2 || new Set(family.partnerIds).size !== family.partnerIds.length
            || family.partnerIds.some(id => typeof id !== 'string' || !id.trim()))
            errors.push(familyPath + '.partnerIds must contain at most two distinct person IDs.');
        for (const id of family.partnerIds) check(family, 'partnerIds', local.get('people'), id);
        const children = new Set();
        const validTypes = ['unknown', ...PARENT_CHILD_RELATIONSHIP_TYPES.map(type => type.toLowerCase())];
        for (const [index, child] of family.children.entries())
        {
            const childPath = familyPath + '.children[' + index + ']';
            if (!isProjectDataRecord(child) || typeof child.personId !== 'string' || !child.personId.trim())
                errors.push(childPath + '.personId requires a nonempty ID.');
            else
            {
                rejectUnknownFields(childPath, child, ['personId', 'parentageType', 'parentChildTypes']);
                check(family, 'children[' + index + '].personId', local.get('people'), child.personId);
                if (!validTypes.includes(child.parentageType))
                    errors.push(childPath + '.parentageType must be a supported type.');
                if (children.has(child.personId)
                    || family.partnerIds.some(parentId => isSelfParentage(parentId, child.personId)))
                    errors.push(familyPath + ' has a duplicate child or self-parent membership: ' + child.personId);
                children.add(child.personId);
                if (Object.hasOwn(child, 'parentChildTypes'))
                {
                    const types = child.parentChildTypes;
                    if (!isProjectDataRecord(types)
                        || Object.entries(types).some(([parentId, type]) =>
                            !family.partnerIds.includes(parentId) || !validTypes.includes(type)))
                        errors.push(childPath + '.parentChildTypes must map member parent IDs to supported types.');
                }
            }
        }
    }
    const cyclePerson = projectParentCycle(local.get('people'), local.get('families').values(),
        family => Array.isArray(family.partnerIds) ? family.partnerIds : [],
        family => Array.isArray(family.children) ? family.children.map(child => child?.personId) : []);
    if (cyclePerson) errors.push(owner + ' has a parent cycle involving ' + cyclePerson + '.');
}

function validateProjectBoardAppearanceDefaults(boardValidation)
{
    const { errors, owner, diagram, validateAppearancePaints } = boardValidation;
    function rejectFlatPaint(path, appearance, fields)
    {
        if (!isProjectDataRecord(appearance)) return;
        for (const field of fields)
            if (Object.hasOwn(appearance, field))
                errors.push(path + ' contains retired paint field ' + field + '.');
    }
    const appearanceFields = ['backgroundColor', 'strokeColor', 'textColor', 'strokeType'];
    for (const [key, appearance] of Object.entries(diagram.cardAppearanceDefaults || {}))
    {
        const path = owner + '.diagram.cardAppearanceDefaults.' + key;
        rejectFlatPaint(path, appearance, appearanceFields);
        validateAppearancePaints(path, appearance);
    }
    rejectFlatPaint(owner + '.diagram.connectionDefaults', diagram.connectionDefaults, ['color']);
    const inWorld = coordinate => Number.isFinite(coordinate) && Math.abs(coordinate) <= GENEO_WORLD_LIMIT;
    const nodeFields = new Map([
        ['person', ['personId', 'personCard']],
        ['image', ['imageRef', 'imageCrop', 'photoId', 'title']],
        ['sticky', ['text', 'textFormat', 'textDelta', 'noteRef']],
        ['text', ['text', 'textFormat', 'textDelta']],
        ['panel', ['title', 'description']],
        ['shape', ['shapeKind']],
        ['place', ['placeRef', 'placeSizeMode', 'placeId', 'placeName']],
        ['drawing', ['points']]
    ]);
    Object.assign(boardValidation, { rejectFlatPaint, appearanceFields, inWorld, nodeFields });
}

function validateProjectBoardNodes(boardValidation)
{
    const {
        indexes,
        errors,
        rejectUnknownFields,
        owner,
        validateAppearancePaints,
        validateCardPresentation,
        local,
        check,
        rejectFlatPaint,
        appearanceFields,
        nodeFields
    } = boardValidation;
    for (const node of local.get('nodes').values())
    {
        const nodePath = owner + '/' + node.id;
        rejectUnknownFields(nodePath, node, ['id', 'type', 'name', 'x', 'y', 'width', 'height',
            'parentPanelId', 'order', 'visible', 'locked', 'appearance', 'chartCardLayoutVersion',
            'portraitCardLayoutVersion', ...(nodeFields.get(node.type) || [])]);
        for (const field of node.type === 'panel' ? ['title', 'description'] : ['text'])
            if (Object.hasOwn(node, field) && typeof node[field] !== 'string')
                errors.push(nodePath + '.' + field + ' must be text when set.');
        if (Object.hasOwn(node, 'name') && (typeof node.name !== 'string' || node.name.length > 80))
            errors.push(nodePath + '.name must be text of at most 80 characters.');
        for (const field of ['visible', 'locked'])
            if (Object.hasOwn(node, field) && typeof node[field] !== 'boolean')
                errors.push(nodePath + '.' + field + ' must be boolean when set.');
        if (Object.hasOwn(node, 'order') && !Number.isFinite(node.order))
            errors.push(nodePath + '.order must be numeric when set.');
        if (node.type === 'shape' && node.shapeKind !== 'rounded-rectangle'
            && !GENEO_SHAPE_KINDS.some(shape => shape.id === node.shapeKind))
            errors.push(nodePath + '.shapeKind must be a supported shape.');
        rejectFlatPaint(owner + '/' + node.id + '.appearance', node.appearance, appearanceFields);
        validateAppearancePaints(owner + '/' + node.id + '.appearance', node.appearance);
        if (Object.hasOwn(node, 'textFormat') || Object.hasOwn(node, 'textDelta'))
            validateProjectRichText(node.textDelta, node.textFormat, owner + '/' + node.id + '.textDelta', errors);
        if (node.type === 'shape' && node.shapeKind === 'rounded-rectangle')
            errors.push(owner + '/' + node.id + ' contains retired rounded-rectangle shape kind.');
        for (const field of ['chartCardLayoutVersion', 'portraitCardLayoutVersion'])
            if (Object.hasOwn(node, field))
                errors.push(owner + '/' + node.id + ' contains retired layout field ' + field + '.');
        if (!GENEO_NODE_TYPES.has(node.type) || !['x', 'y', 'width', 'height'].every(key => Number.isFinite(node[key]))
            || Math.abs(node.x) > GENEO_WORLD_LIMIT || Math.abs(node.y) > GENEO_WORLD_LIMIT
            || node.width <= 0 || node.height <= 0 || node.width > 10000 || node.height > 10000)
            errors.push(owner + '/' + node.id + ' has an unsupported type or invalid geometry.');
        if (node.type === 'drawing' && (!Array.isArray(node.points) || node.points.length < 2
            || node.points.some(point => !isProjectDataRecord(point) || !['x', 'y'].every(key => Number.isFinite(point[key]) && point[key] >= 0 && point[key] <= 1))))
            errors.push(owner + '/' + node.id + ' has invalid drawing points.');
        if (node.type === 'person' && Object.hasOwn(node, 'personCard'))
        {
            const card = node.personCard;
            const cardPath = nodePath + '.personCard';
            if (!isProjectDataRecord(card) || typeof card.custom !== 'boolean'
                || !['auto', 'manual'].includes(card.heightMode) || !isProjectDataRecord(card.styleSettings))
                errors.push(cardPath + ' requires valid customization, height mode, and style settings.');
            else
            {
                validateCardPresentation(cardPath, card);
                const fonts = Object.keys(GENEO_PERSON_CARD_FONT_RANGES);
                rejectUnknownFields(cardPath + '.styleSettings', card.styleSettings, GENEO_PERSON_CARD_STYLES);
                for (const [style, settings] of Object.entries(card.styleSettings))
                {
                    const settingsPath = cardPath + '.styleSettings.' + style;
                    if (!isProjectDataRecord(settings))
                    {
                        errors.push(settingsPath + ' must be a record.');
                        continue;
                    }
                    validateCardPresentation(settingsPath, settings);
                    for (const key of fonts)
                        if (settings[key] != null && !geneoValidPersonCardFontSize(key, settings[key]))
                            errors.push(settingsPath + '.' + key + ' has an invalid font size.');
                    if (settings.photoSize != null && !GENEO_PERSON_CARD_PHOTO_SIZES.includes(settings.photoSize))
                        errors.push(settingsPath + '.photoSize is unsupported.');
                }
            }
        }
        if (node.type === 'person' && !node.personId) errors.push(owner + '/' + node.id + ' requires a person ID.');
        check(node, 'personId', local.get('people'), node.personId);
        check(node, 'parentPanelId', local.get('nodes'), node.parentPanelId);
        if (node.type === 'image')
            for (const field of ['photoId', 'title'])
                if (Object.hasOwn(node, field))
                    errors.push(owner + '/' + node.id + ' contains retired image field ' + field + '.');
        if (node.type === 'image' && (!isProjectDataRecord(node.imageRef) || !['board', 'project', 'archive'].includes(node.imageRef.scope)
            || typeof node.imageRef.id !== 'string' || !node.imageRef.id.trim()))
            errors.push(owner + '/' + node.id + '.imageRef requires a project photo, Archive image or board asset ID.');
        if (node.type === 'place')
            for (const field of ['placeId', 'placeName'])
                if (Object.hasOwn(node, field)) errors.push(owner + '/' + node.id + ' contains retired place field ' + field);
        if (node.type === 'place' && (!isProjectDataRecord(node.placeRef) || !(node.placeRef.scope === 'board'
            || (node.placeRef.scope === 'project' && typeof node.placeRef.id === 'string' && node.placeRef.id.trim()))
            || typeof node.placeRef.name !== 'string' || !node.placeRef.name.trim()))
            errors.push(owner + '/' + node.id + '.placeRef requires a name and, when linked, a project place ID.');
        if (node.type === 'image' && isProjectDataRecord(node.imageRef))
            rejectUnknownFields(nodePath + '.imageRef', node.imageRef, ['scope', 'id']);
        if (node.type === 'place' && isProjectDataRecord(node.placeRef))
            rejectUnknownFields(nodePath + '.placeRef', node.placeRef,
                ['scope', 'name', 'alternativeNames', 'coordinates', 'approximateRadiusMeters', ...(node.placeRef.scope === 'project' ? ['id'] : [])]);
        if (node.type === 'place' && isProjectDataRecord(node.placeRef))
        {
            const { alternativeNames, coordinates, approximateRadiusMeters: radius } = node.placeRef;
            if (!Array.isArray(alternativeNames) || alternativeNames.some(name => typeof name !== 'string' || !name.trim()))
                errors.push(nodePath + '.placeRef.alternativeNames must be a list of names.');
            if (coordinates !== null && !(isProjectDataRecord(coordinates)
                && Number.isFinite(coordinates.lat) && Math.abs(coordinates.lat) <= 90
                && Number.isFinite(coordinates.lng) && Math.abs(coordinates.lng) <= 180))
                errors.push(nodePath + '.placeRef.coordinates must be null or a valid point.');
            if (radius !== null && !(Number.isFinite(radius) && radius >= 1 && radius <= 1000000 && coordinates))
                errors.push(nodePath + '.placeRef.approximateRadiusMeters must be null or 1 to 1,000,000 metres around a point.');
        }
        if (node.type === 'place' && !['auto', 'manual'].includes(node.placeSizeMode))
            errors.push(nodePath + '.placeSizeMode must be auto or manual.');
        if (node.type === 'image' && node.imageCrop != null)
        {
            const crop = node.imageCrop;
            if (!isProjectDataRecord(crop) || !['zoom', 'x', 'y'].every(field => Number.isFinite(crop[field]))
                || crop.zoom < 1 || crop.zoom > 4 || Math.abs(crop.x) > 1 || Math.abs(crop.y) > 1)
                errors.push(nodePath + '.imageCrop must contain a valid zoom and offsets.');
            else rejectUnknownFields(nodePath + '.imageCrop', crop, ['zoom', 'x', 'y']);
        }
        if (node.imageRef?.scope === 'board') check(node, 'imageRef', local.get('assets'), node.imageRef.id);
        if (node.imageRef?.scope === 'project') check(node, 'imageRef', indexes.get('media'), node.imageRef.id);
        if (node.imageRef?.scope === 'archive')
        {
            check(node, 'imageRef', indexes.get('archiveFiles'), node.imageRef.id);
            const archiveFile = indexes.get('archiveFiles').get(node.imageRef.id);
            if (archiveFile && archiveFile.kind !== 'img') errors.push(nodePath + '.imageRef must reference an Archive image.');
        }
        if (node.placeRef?.scope === 'project') check(node, 'placeRef', indexes.get('places'), node.placeRef.id);
        // A sticky linked to a project note keeps its own text and name (#862).
        if (node.type === 'sticky' && Object.hasOwn(node, 'noteRef'))
        {
            if (!isProjectDataRecord(node.noteRef) || node.noteRef.scope !== 'project'
                || typeof node.noteRef.id !== 'string' || !node.noteRef.id.trim())
                errors.push(nodePath + '.noteRef requires a project note ID.');
            else
            {
                rejectUnknownFields(nodePath + '.noteRef', node.noteRef, ['scope', 'id']);
                check(node, 'noteRef', indexes.get('notes'), node.noteRef.id);
            }
        }
    }
}

function validateProjectBoardPanels(boardValidation)
{
    const { errors, owner, local } = boardValidation;
    const nodes = local.get('nodes');
    const checkedPanels = new Set();
    for (const node of nodes.values())
    {
        let parent = node;
        const chain = new Set();
        while (parent?.parentPanelId && !checkedPanels.has(parent.id))
        {
            if (chain.has(parent.id))
            {
                errors.push(owner + ' has a panel nesting cycle at ' + parent.id);
                break;
            }
            chain.add(parent.id);
            parent = nodes.get(parent.parentPanelId);
            if (parent && parent.type !== 'panel')
            {
                errors.push(owner + ' has a non-panel container ' + parent.id);
                break;
            }
        }
        for (const id of chain) checkedPanels.add(id);
    }
    Object.assign(boardValidation, { nodes });
}

function validateProjectBoardConnections(boardValidation)
{
    const {
        errors,
        rejectUnknownFields,
        owner,
        validatePaint,
        local,
        check,
        rejectFlatPaint,
        inWorld,
        nodes
    } = boardValidation;
    for (const connection of local.get('connections').values())
    {
        const path = owner + '/' + connection.id;
        rejectUnknownFields(path, connection, ['id', 'kind', 'familyId', 'source', 'target', 'style', 'route', 'showRelationshipDates', 'visible', 'name']);
        if (!['visual', 'family-partner', 'family-child', 'family-sibling'].includes(connection.kind))
            errors.push(path + '.kind must be a supported connection kind.');
        if (Object.hasOwn(connection, 'showRelationshipDates') && typeof connection.showRelationshipDates !== 'boolean')
            errors.push(path + '.showRelationshipDates must be boolean when set.');
        if (Object.hasOwn(connection, 'visible') && typeof connection.visible !== 'boolean')
            errors.push(path + '.visible must be boolean when set.');
        if (Object.hasOwn(connection, 'name') && typeof connection.name !== 'string')
            errors.push(path + '.name must be text when set.');
        const style = connection.style;
        if (!isProjectDataRecord(style))
            errors.push(path + '.style must be a record.');
        else
        {
            rejectFlatPaint(path + '.style', style, ['color']);
            rejectUnknownFields(path + '.style', style, ['line', 'width', 'pattern', 'arrows', 'cornerRadius', 'color']);
            if (Object.hasOwn(style, 'line')) validatePaint(path + '.style.line', style.line);
            if (Object.hasOwn(style, 'width') && (!Number.isInteger(style.width)
                || style.width < GENEO_STROKE_WIDTH_MIN || style.width > GENEO_STROKE_WIDTH_MAX))
                errors.push(path + '.style.width must be a supported stroke width.');
            if (Object.hasOwn(style, 'pattern') && !GENEO_LINE_PATTERNS.includes(style.pattern))
                errors.push(path + '.style.pattern must be a supported connection pattern.');
            if (Object.hasOwn(style, 'arrows') && (connection.kind !== 'visual' || !GENEO_CONNECTION_ARROWS.includes(style.arrows)))
                errors.push(path + '.style.arrows must be a supported arrow style on a visual connection.');
            if (Object.hasOwn(style, 'cornerRadius') && (!Number.isInteger(style.cornerRadius) || style.cornerRadius < 0 || style.cornerRadius > 32))
                errors.push(path + '.style.cornerRadius must be an integer from 0 to 32.');
        }
        const route = connection.route;
        if (!['auto', 'manual'].includes(route?.mode) || !Array.isArray(route.waypoints)
            || route.waypoints.some(point => !inWorld(point?.x) || !inWorld(point?.y))
            || (Object.hasOwn(route, 'railY') && !inWorld(route.railY)))
            errors.push(owner + '/' + connection.id + ' has an invalid connection route.');
        check(connection, 'familyId', local.get('families'), connection.familyId);
        for (const field of ['source', 'target'])
        {
            const endpoint = connection[field];
            const endpointPath = path + '.' + field;
            if (!isProjectDataRecord(endpoint))
            {
                errors.push(endpointPath + ' must be a record.');
                continue;
            }
            rejectUnknownFields(endpointPath, endpoint, ['nodeId', 'familyId', 'port']);
            const hasNode = Object.hasOwn(endpoint, 'nodeId');
            const hasFamily = Object.hasOwn(endpoint, 'familyId');
            if (hasNode === hasFamily)
                errors.push(endpointPath + ' requires one node or family ID.');
            if (!['top', 'right', 'bottom', 'left'].includes(endpoint.port))
                errors.push(endpointPath + '.port must be a supported socket.');
            for (const [key, collection] of [['nodeId', 'nodes'], ['familyId', 'families']])
            {
                if (!Object.hasOwn(endpoint, key)) continue;
                if (endpoint[key] == null || endpoint[key] === '')
                    errors.push(endpointPath + '.' + key + ' must be a nonempty ID.');
                else check(connection, field + '.' + key, local.get(collection), endpoint[key]);
            }
        }
        if (!['family-partner', 'family-child', 'family-sibling'].includes(connection.kind)) continue;
        const family = local.get('families').get(connection.familyId);
        if (!family)
        {
            errors.push(path + ' requires a local family ID.');
            continue;
        }
        if (!Array.isArray(family.partnerIds) || !Array.isArray(family.children)) continue;
        const personAt = endpoint => nodes.get(endpoint?.nodeId)?.personId;
        const sourcePerson = personAt(connection.source);
        const targetPerson = personAt(connection.target);
        const parentAt = (endpoint, personId) => endpoint?.familyId === family.id
            || family.partnerIds.includes(personId);
        const childAt = personId => personId && family.children.some(child => child?.personId === personId);
        const matches = connection.kind === 'family-partner'
            ? sourcePerson !== targetPerson && family.partnerIds.includes(sourcePerson) && family.partnerIds.includes(targetPerson)
            : connection.kind === 'family-sibling'
                ? family.partnerIds.length === 0 && sourcePerson !== targetPerson && childAt(sourcePerson) && childAt(targetPerson)
                : (parentAt(connection.source, sourcePerson) && childAt(targetPerson))
                    || (parentAt(connection.target, targetPerson) && childAt(sourcePerson));
        if (!matches) errors.push(path + ' endpoints must match the recorded family members.');
    }
}

function validateProjectBoard(board, indexes, errors, validateDate, rejectUnknownFields)
{
    const boardValidation = { board, indexes, errors, validateDate, rejectUnknownFields };
    validateProjectBoardMetadata(boardValidation);
    const { owner, diagram } = boardValidation;
    if (!isProjectDataRecord(diagram))
    {
        errors.push(owner + '.diagram must be a record.');
        return;
    }
    validateProjectBoardCanvas(boardValidation);
    validateProjectBoardCardDefaults(boardValidation);
    indexProjectBoardRecords(boardValidation);
    const { local } = boardValidation;
    if (local.size !== 5) return;
    validateProjectBoardAssets(boardValidation);
    validateProjectBoardPeople(boardValidation);
    validateProjectBoardFamilies(boardValidation);
    validateProjectBoardAppearanceDefaults(boardValidation);
    validateProjectBoardNodes(boardValidation);
    validateProjectBoardPanels(boardValidation);
    validateProjectBoardConnections(boardValidation);
}
