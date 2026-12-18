const PROJECT_OWNED_COLLECTIONS = Object.freeze([
    'people',
    'families',
    'places',
    'placeSavedFilters',
    'placeIssues',
    'reviewDismissals',
    'events',
    'media',
    'albums',
    'archiveFolders',
    'archiveFiles',
    'sources',
    'sourceLinks',
    'noteCollections',
    'notes',
    'boardCollections',
    'boards',
    'links',
    'publishDrafts',
    'activity',
    'notifications'
]);

const PROJECT_DRAFT_COLLECTIONS = Object.freeze(PROJECT_OWNED_COLLECTIONS.filter(key =>
    !['events', 'activity', 'notifications'].includes(key)));

const PROJECT_VALIDATION_WARNING_RULE_IDS = Object.freeze([
    'unusual-biological-parent-age',
    'unusually-long-lifespan',
    'unusually-young-marriage-age',
    'potential-duplicate-people',
    'possible-posthumous-paternity'
]);

const PROJECT_VALIDATION_REVIEW_RULE_IDS = Object.freeze([
    'death-before-birth',
    'marriage-outside-lifespan',
    'life-event-outside-lifespan',
    'biological-parent-born-after-child',
    'biological-mother-deceased-before-childbirth',
    ...PROJECT_VALIDATION_WARNING_RULE_IDS
]);

function isProjectDataRecord(value)
{
    if (!value || Object.prototype.toString.call(value) !== '[object Object]') return false;
    const prototype = Object.getPrototypeOf(value);
    return prototype === null || Object.getPrototypeOf(prototype) === null;
}

function projectDraftValueError(project, records)
{
    const ancestors = new Set();
    function visit(value, path, depth)
    {
        if (depth > 64) return path + ' exceeds the project draft limit of 64 nested levels.';
        if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return '';
        const array = Array.isArray(value);
        if (!array && !isProjectDataRecord(value)) return path + ' must contain JSON-compatible data.';
        if (ancestors.has(value)) return path + ' contains a circular reference.';
        const keys = Object.keys(value);
        if (array && (keys.length !== value.length || keys.some((key, index) => key !== String(index))))
            return path + ' must be a dense array without named properties.';
        ancestors.add(value);
        for (const key of keys)
        {
            const error = visit(value[key], path + (array ? '[' + key + ']' : '.' + key), depth + 1);
            if (error) return error;
        }
        ancestors.delete(value);
        return '';
    }
    return visit(project, 'project', 0) || visit(records, 'records', 0);
}

// Runs a generator-based task to its end without pausing.
function finishSteps(steps)
{
    let step;
    do step = steps.next(); while (!step.done);
    return step.value;
}

function prepareProjectDraft(project, records)
{
    return finishSteps(prepareProjectDraftSteps(project, records));
}

// Reconstruct derived events on a detached copy before checking evidence links.
// Yields between its long passes, so a caller can let the page respond.
function* prepareProjectDraftSteps(project, records)
{
    if (!isProjectDataRecord(records))
        return { errors: ['Project collections must be an object.'] };
    if (!isProjectDataRecord(project)) return { errors: ['Project metadata must be an object.'] };
    if (Object.hasOwn(records, 'events'))
        return { errors: ['Timeline events are derived and must not be included in project input.'] };
    const excluded = Object.keys(records).filter(key => PROJECT_OWNED_COLLECTIONS.includes(key)
        && !PROJECT_DRAFT_COLLECTIONS.includes(key));
    if (excluded.length) return { errors: excluded.map(key => 'Project input must exclude ' + key + '.') };

    try
    {
        const valueError = projectDraftValueError(project, records);
        if (valueError) return { errors: [valueError] };
        const draftProject = structuredClone(project);
        const draft = {};
        for (const [key, collection] of Object.entries(records))
        {
            yield;
            draft[key] = structuredClone(collection);
        }
        yield;
        const inputErrors = validateProjectDraft(draftProject, draft, { deferEventReferences: true });
        if (inputErrors.length) return { errors: inputErrors };
        yield;
        draft.events = buildSampleEvents({
            people: draft.people ?? [],
            families: draft.families ?? [],
            places: draft.places ?? []
        });
        yield;
        const errors = validateProjectDraft(draftProject, draft);
        return errors.length ? { errors } : { errors, project: draftProject, records: draft };
    }
    catch
    {
        return { errors: ['Invalid project records prevented timeline reconstruction.'] };
    }
}

function lookupRemappedId(mapOrObj, oldId)
{
    if (!mapOrObj || typeof oldId !== 'string') return oldId;
    if (mapOrObj instanceof Map) return mapOrObj.get(oldId) || '';
    return Object.hasOwn(mapOrObj, oldId) ? mapOrObj[oldId] : '';
}

function buildCanonicalReviewTargetKey(ruleId, refs)
{
    const personIds = refs?.personIds || [];
    const familyIds = refs?.familyIds || [];
    const eventIds = refs?.eventIds || [];
    if (ruleId === 'potential-duplicate-people' && personIds.length >= 2)
    {
        const sorted = [personIds[0], personIds[1]].sort();
        return `pair:${sorted[0]}|${sorted[1]}`;
    }
    if (['death-before-birth', 'unusually-long-lifespan'].includes(ruleId))
        return `person:${personIds[0] || ''}`;
    if (['marriage-outside-lifespan', 'unusually-young-marriage-age'].includes(ruleId))
        return `person:${personIds[0] || ''}|family:${familyIds[0] || ''}|event:${eventIds[0] || ''}`;
    if (ruleId === 'life-event-outside-lifespan')
        return `person:${personIds[0] || ''}${familyIds.length ? `|family:${familyIds[0]}` : ''}|event:${eventIds[0] || ''}`;
    if (['biological-parent-born-after-child', 'unusual-biological-parent-age'].includes(ruleId))
        return `parent:${personIds[0] || ''}|child:${personIds[1] || ''}|family:${familyIds[0] || ''}`;
    if (ruleId === 'biological-mother-deceased-before-childbirth')
        return `mother:${personIds[0] || ''}|child:${personIds[1] || ''}|family:${familyIds[0] || ''}`;
    if (ruleId === 'possible-posthumous-paternity')
        return `father:${personIds[0] || ''}|child:${personIds[1] || ''}|family:${familyIds[0] || ''}`;
    return [
        ...personIds.map(id => `person:${id}`),
        ...familyIds.map(id => `family:${id}`),
        ...eventIds.map(id => `event:${id}`)
    ].join('|');
}

// Remaps review settings and dismissals to restored record IDs, for backup restore (#332).
// Nothing in the app calls it until restore exists; test-project-insights.cjs covers it.
function remapProjectReviewMetadata(project, records, idMaps = {})
{
    const nextProject = structuredClone(project || {});
    const nextRecords = structuredClone(records || {});
    const targetProjectId = idMaps.projectId || nextProject.id;
    nextProject.id = targetProjectId;
    if (nextProject.reviewSettings && isProjectDataRecord(nextProject.reviewSettings))
    {
        const disabled = Array.isArray(nextProject.reviewSettings.disabledWarningRules)
            ? [...new Set(nextProject.reviewSettings.disabledWarningRules.filter(id =>
                PROJECT_VALIDATION_WARNING_RULE_IDS.includes(id)))]
            : [];
        nextProject.reviewSettings = { disabledWarningRules: disabled };
    }
    const sourceDismissals = Array.isArray(nextRecords.reviewDismissals) ? nextRecords.reviewDismissals : [];
    const seen = new Set();
    const remappedDismissals = [];
    for (let index = 0; index < sourceDismissals.length; index++)
    {
        const entry = sourceDismissals[index];
        if (!isProjectDataRecord(entry) || !PROJECT_VALIDATION_REVIEW_RULE_IDS.includes(entry.ruleId)) continue;
        const refs = entry.targetRefs;
        if (!isProjectDataRecord(refs)) continue;
        const remappedRefs = {};
        let dropped = false;
        for (const [field, mapKey] of [['personIds', 'people'], ['familyIds', 'families'], ['eventIds', 'events']])
        {
            if (!Array.isArray(refs[field]) || !refs[field].length) continue;
            const map = idMaps[mapKey];
            const mapped = [];
            for (const oldId of refs[field])
            {
                const newId = map ? lookupRemappedId(map, oldId) : oldId;
                if (!newId) { dropped = true; break; }
                mapped.push(newId);
            }
            if (dropped) break;
            remappedRefs[field] = mapped;
        }
        if (dropped || !Object.keys(remappedRefs).length) continue;
        const nextTargetKey = buildCanonicalReviewTargetKey(entry.ruleId, remappedRefs);
        const dedupKey = `${entry.ruleId}|${nextTargetKey}|${entry.evidenceFingerprint}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        const mappedId = idMaps.reviewDismissals ? lookupRemappedId(idMaps.reviewDismissals, entry.id) : '';
        remappedDismissals.push({
            ...entry,
            id: mappedId || `${targetProjectId}-rev-dis-${index + 1}`,
            projectId: targetProjectId,
            targetKey: nextTargetKey,
            targetRefs: remappedRefs
        });
    }
    nextRecords.reviewDismissals = remappedDismissals;
    return { project: nextProject, records: nextRecords };
}

function indexProjectDraftRecords(validation)
{
    const { project, records } = validation;
    const errors = [];
    const indexes = new Map();
    function rejectUnknownFields(path, record, fields)
    {
        for (const field of Object.keys(record))
            if (!fields.includes(field)) errors.push(path + '.' + field + ' is unexpected.');
    }
    for (const key of Object.keys(records))
        if (!PROJECT_OWNED_COLLECTIONS.includes(key)) errors.push('Unknown collection: ' + key);
    for (const key of PROJECT_OWNED_COLLECTIONS)
    {
        const index = new Map();
        indexes.set(key, index);
        const rows = Object.hasOwn(records, key) ? records[key] : [];
        if (!Array.isArray(rows))
        {
            errors.push(key + ' must be an array.');
            continue;
        }
        for (const [rowIndex, record] of rows.entries())
        {
            if (!isProjectDataRecord(record) || typeof record.id !== 'string' || !record.id.trim())
            {
                errors.push(key + '[' + rowIndex + '] requires a record with a valid ID.');
                continue;
            }
            if (index.has(record.id)) errors.push('Duplicate ' + key + ' ID: ' + record.id);
            if (record.projectId !== project.id) errors.push(key + '/' + record.id + ' belongs to a different project.');
            index.set(record.id, record);
        }
    }
    Object.assign(validation, { errors, indexes, rejectUnknownFields });
}

function validateProjectDraftMetadata(validation)
{
    const { project, errors, indexes, rejectUnknownFields } = validation;
    rejectUnknownFields('project', project, ['id', 'name', 'desc', 'status', 'cover', 'coverPhotoId', 'coverImageSrc',
        'coverPosition', 'defaultPersonId', 'createdAt', 'modifiedAt', 'reviewSettings', 'created', 'modified', 'files', 'notes']);
    if (Object.hasOwn(project, 'reviewSettings'))
    {
        const settings = project.reviewSettings;
        if (!isProjectDataRecord(settings))
            errors.push('project.reviewSettings must be a record.');
        else
        {
            rejectUnknownFields('project.reviewSettings', settings, ['disabledWarningRules']);
            if (Object.hasOwn(settings, 'disabledWarningRules'))
            {
                const disabled = settings.disabledWarningRules;
                if (!Array.isArray(disabled)
                    || new Set(disabled).size !== disabled.length
                    || disabled.some(ruleId => typeof ruleId !== 'string'
                        || !PROJECT_VALIDATION_WARNING_RULE_IDS.includes(ruleId)))
                    errors.push('project.reviewSettings.disabledWarningRules must list unique supported warning rule IDs.');
            }
        }
    }
    if (Object.hasOwn(project, 'cover') && !['paper', 'tree', 'golden-tree', 'photo'].includes(project.cover))
        errors.push('project.cover must identify a supported cover style.');
    if (Object.hasOwn(project, 'coverImageSrc') && typeof project.coverImageSrc !== 'string')
        errors.push('project.coverImageSrc must be text when set.');
    if (Object.hasOwn(project, 'coverPosition'))
    {
        const position = project.coverPosition;
        if (!isProjectDataRecord(position) || !['x', 'y'].every(axis =>
            Number.isFinite(position[axis]) && position[axis] >= 0 && position[axis] <= 100))
            errors.push('project.coverPosition requires x and y percentages from 0 to 100.');
        else rejectUnknownFields('project.coverPosition', position, ['x', 'y']);
    }
    for (const field of ['defaultPersonId', 'coverPhotoId'])
        if (project[field] != null && typeof project[field] !== 'string')
            errors.push('Project ' + field + ' must be a record ID or empty.');
    for (const field of ['desc', 'cover', 'status'])
        if (Object.hasOwn(project, field) && typeof project[field] !== 'string')
            errors.push('Project ' + field + ' must be text.');
    for (const field of ['createdAt', 'modifiedAt'])
        if (Object.hasOwn(project, field) && (typeof project[field] !== 'string' || !Number.isFinite(Date.parse(project[field]))))
            errors.push('Project ' + field + ' must be a valid timestamp.');
    for (const field of ['created', 'modified'])
        if (Object.hasOwn(project, field)) errors.push('Project contains retired display date ' + field + '.');
    for (const field of ['files', 'notes'])
        if (Object.hasOwn(project, field)) errors.push('Project contains retired counter ' + field + '.');
    const people = indexes.get('people');
    if (project.defaultPersonId && !people.has(project.defaultPersonId))
        errors.push('Project default person is missing: ' + project.defaultPersonId);
    if (project.coverPhotoId && !indexes.get('media').has(project.coverPhotoId))
        errors.push('Project cover photo is missing: ' + project.coverPhotoId);
    Object.assign(validation, { people });
}

function validateProjectDraftFamilies(validation)
{
    const { errors, indexes, rejectUnknownFields, people } = validation;
    for (const family of indexes.get('families').values())
    {
        const familyPath = 'families/' + family.id;
        const retiredFields = ['partner1Id', 'partner2Id', 'personAId', 'personBId', 'fatherId', 'motherId',
            'husbandId', 'wifeId', 'childrenIds', 'nonEvents', 'marriageType', 'partner1RoleHint', 'partner2RoleHint',
            'personARoleHint', 'personBRoleHint', ...['start', 'end'].flatMap(role =>
                ['Date', 'DateLabel', 'DateType', 'SortDate', 'Calendar', 'OriginalText', 'PlaceId', 'PlaceText', 'Address']
                    .map(suffix => role + suffix))];
        for (const field of retiredFields)
            if (Object.hasOwn(family, field)) errors.push(familyPath + ' contains retired field ' + field);
        rejectUnknownFields(familyPath, family, ['id', 'projectId', 'type', 'gedcomXref', 'partnerAId', 'partnerBId',
            'partnerARoleHint', 'partnerBRoleHint', 'relationshipType', 'relationshipStatus', 'childIds', 'importedRestriction',
            'parentChildTypes', 'events', 'attributes', 'notes', 'citations', 'mediaIds', 'createdAt', 'updatedAt', ...retiredFields]);
        for (const field of ['attributes', 'notes', 'citations', 'mediaIds'])
            if (!Array.isArray(family[field])) errors.push(familyPath + '.' + field + ' must be an array.');
        for (const field of ['partnerARoleHint', 'partnerBRoleHint'])
            if (Object.hasOwn(family, field) && !['', 'HUSB', 'WIFE'].includes(family[field]))
                errors.push('Family ' + family.id + '.' + field + ' must be HUSB, WIFE, or empty.');
        for (const field of ['createdAt', 'updatedAt'])
            if (Object.hasOwn(family, field) && (typeof family[field] !== 'string' || !Number.isFinite(Date.parse(family[field]))))
                errors.push(familyPath + '.' + field + ' must be a valid timestamp when set.');
        if (!ADD_PERSON_RELATIONSHIP_TYPES.includes(family.relationshipType)
            && !['Single parent', 'Sibling relationship'].includes(family.relationshipType))
            errors.push(familyPath + '.relationshipType is unsupported.');
        if (!['active', 'ended', 'separated', 'divorced', 'annulled', 'unknown'].includes(family.relationshipStatus))
            errors.push(familyPath + '.relationshipStatus is unsupported.');
        if (Object.hasOwn(family, 'gedcomXref') && typeof family.gedcomXref !== 'string')
            errors.push(familyPath + '.gedcomXref must be text when set.');
        if (family.type !== 'family')
            errors.push('Family ' + family.id + '.type must be family.');
        if (!Array.isArray(family.events))
            errors.push('Family ' + family.id + '.events must be an array.');
        const partnerSlots = [family.partnerAId, family.partnerBId];
        if (partnerSlots.some(id => typeof id !== 'string' || (id !== '' && !id.trim())))
        {
            errors.push('Family ' + family.id + ' partner slots must contain a person ID or an empty string.');
            continue;
        }
        const partners = partnerSlots.filter(Boolean);
        if (!partners.length || new Set(partners).size !== partners.length || !Array.isArray(family.childIds))
        {
            errors.push('Invalid family membership in ' + family.id);
            continue;
        }
        if (family.childIds.some(id => typeof id !== 'string' || !id.trim()))
        {
            errors.push('Family ' + family.id + '.childIds must contain nonempty person IDs.');
            continue;
        }
        if (new Set(family.childIds).size !== family.childIds.length)
            errors.push('Duplicate child in ' + family.id);
        for (const id of [...partners, ...family.childIds])
            if (!people.has(id)) errors.push('Family ' + family.id + ' references missing person ' + id);
        if (family.childIds.some(id => partners.some(parentId => isSelfParentage(parentId, id))))
            errors.push('Family ' + family.id + ' lists a person as their own parent.');
        const memberships = new Set(partners.flatMap(parentId =>
            family.childIds.map(childId => parentChildRelationshipKey(parentId, childId))));
        const types = family.parentChildTypes;
        if (types != null && (typeof types !== 'object' || Array.isArray(types)))
            errors.push('Family ' + family.id + '.parentChildTypes must be an object.');
        else for (const [key, type] of Object.entries(types || {}))
        {
            if (!memberships.has(key))
                errors.push('Family ' + family.id + ' has a parentage type for a missing membership: ' + key);
            if (!PARENT_CHILD_RELATIONSHIP_TYPES.includes(type))
                errors.push('Family ' + family.id + ' has an unsupported parentage type: ' + type);
        }
    }
    const cyclePerson = projectParentCycle(people, indexes.get('families').values(),
        family => [family.partnerAId, family.partnerBId],
        family => Array.isArray(family.childIds) ? family.childIds : []);
    if (cyclePerson)
        errors.push('Family memberships contain a parent cycle. Check the ancestry of ' + cyclePerson + '.');
}

function validateProjectDraftPlaces(validation)
{
    const { errors, indexes, rejectUnknownFields } = validation;
    for (const place of indexes.get('places').values())
    {
        const owner = 'places/' + place.id;
        rejectUnknownFields(owner, place, ['id', 'projectId', 'name', 'alternativeNames', 'coordinates',
            'approximateRadiusMeters', 'marker', 'createdAt', 'updatedAt', 'parentId']);
        if (Object.hasOwn(place, 'marker'))
        {
            const marker = place.marker;
            if (!isProjectDataRecord(marker)) errors.push(owner + '.marker must be a record when set.');
            else
            {
                rejectUnknownFields(owner + '.marker', marker, ['color', 'icon']);
                if (!['', ...PLACE_COLOR_SLOTS].includes(marker.color))
                    errors.push(owner + '.marker.color must be empty or a palette slot from 1 to 16.');
                if (marker.icon !== '' && !Object.hasOwn(PLACE_MARKER_ICONS, marker.icon))
                    errors.push(owner + '.marker.icon must be empty or a supported icon.');
                if (!marker.color && !marker.icon) errors.push(owner + '.marker must set a color or an icon.');
            }
        }
        for (const field of ['createdAt', 'updatedAt'])
            if (Object.hasOwn(place, field) && (typeof place[field] !== 'string' || !Number.isFinite(Date.parse(place[field]))))
                errors.push(owner + '.' + field + ' must be a valid timestamp when set.');
        if (Object.hasOwn(place, 'parentId'))
            errors.push(owner + ' contains unsupported field parentId.');
        if (typeof place.name !== 'string' || !place.name.trim())
            errors.push(owner + '.name must be nonempty text.');
        const aliases = place.alternativeNames;
        if (!Array.isArray(aliases) || aliases.some(name => typeof name !== 'string' || !name.trim()))
            errors.push(owner + '.alternativeNames must be an array of nonempty text.');
        else if (new Set(aliases.map(normalizePlaceLookupText)).size !== aliases.length)
            errors.push(owner + '.alternativeNames contains duplicates.');
        const point = place.coordinates;
        const validPoint = isProjectDataRecord(point) && typeof point.lat === 'number' && typeof point.lng === 'number'
            && validLatitude(point.lat) && validLongitude(point.lng);
        if (point !== null && !validPoint)
            errors.push(owner + '.coordinates must be null or contain numeric latitude and longitude in range.');
        if (validPoint) rejectUnknownFields(owner + '.coordinates', point, ['lat', 'lng']);
        const radius = place.approximateRadiusMeters;
        if (radius != null && (typeof radius !== 'number' || !validPlaceRadiusMeters(radius) || !validPoint))
            errors.push(owner + '.approximateRadiusMeters requires a valid radius in meters and a coordinate pair.');
    }
}

function validateProjectDraftReferences(validation)
{
    const { deferEventReferences, errors, indexes, rejectUnknownFields } = validation;

    const references = {
        placeIssues: { placeId: 'places', otherPlaceId: 'places' },
        media: { placeId: 'places', personIds: ['people'], albumIds: ['albums'] },
        archiveFolders: { parentId: 'archiveFolders' },
        archiveFiles: { folderId: 'archiveFolders', documentPlaceId: 'places', linkedPersonIds: ['people'],
            linkedEventIds: ['events'], linkedNoteIds: ['notes'], linkedPlaceIds: ['places'] },
        notes: { collectionIds: ['noteCollections'], relatedNoteIds: ['notes'], linkedPersonIds: ['people'],
            linkedEventIds: ['events'], linkedPlaceIds: ['places'], linkedPhotoIds: ['media'], linkedArchiveFileIds: ['archiveFiles'] },
        events: { familyId: 'families', placeId: 'places', personIds: ['people'], relatedPersonIds: ['people'] },
        boards: { collectionIds: ['boardCollections'] }
    };
    function requireReference(owner, field, target, id)
    {
        if (target === 'events' && deferEventReferences && typeof id === 'string' && id.trim()) return;
        if (typeof id !== 'string' || !id.trim())
        {
            errors.push(owner + '.' + field + ' must be a nonempty record ID.');
            return;
        }
        if (!indexes.get(target).has(id))
            errors.push(owner + '.' + field + ' references missing ' + target + '/' + id);
    }
    for (const [collection, fields] of Object.entries(references))
    {
        for (const record of indexes.get(collection).values())
        {
            const owner = collection + '/' + record.id;
            for (const [field, target] of Object.entries(fields))
            {
                const value = record[field];
                if (!Object.hasOwn(record, field)) continue;
                if (!Array.isArray(target))
                {
                    if (value != null && value !== '') requireReference(owner, field, target, value);
                    continue;
                }
                if (!Array.isArray(value) || new Set(value).size !== value.length)
                {
                    errors.push(owner + '.' + field + ' must contain unique record IDs.');
                    continue;
                }
                for (const id of value) requireReference(owner, field, target[0], id);
            }
        }
    }
    function validateDate(owner, date, isVitalDate = false)
    {
        if (isProjectDataRecord(date))
        {
            rejectUnknownFields(owner, date, ['date', 'dateLabel', 'dateType', 'state', 'calendar',
                'first', 'second', 'originalText', 'sortDate', 'date2', 'date2Label', 'sortDate2',
                'placeId', 'placeText', 'address', 'reason', 'cause',
                ...(isVitalDate ? ['importedRestriction'] : [])]);
            for (const field of ['date', 'dateLabel', 'sortDate', 'date2', 'date2Label', 'sortDate2',
                'placeText', 'address', 'reason', 'cause'])
                if (date[field] != null && typeof date[field] !== 'string')
                    errors.push(owner + '.' + field + ' must be text or null.');
            for (const field of ['placeId'])
                if (date[field] != null && date[field] !== '') requireReference(owner, field, 'places', date[field]);
            for (const field of ['first', 'second'])
                if (isProjectDataRecord(date[field]))
                    rejectUnknownFields(owner + '.' + field, date[field], ['year', 'month', 'day']);
        }
        const validParts = parts => isProjectDataRecord(parts)
            && [parts.year, parts.month, parts.day].every(value => value === null || Number.isInteger(value))
            && genealogyDateParts(parts.year, parts.month, parts.day, date.calendar);
        if (!isProjectDataRecord(date) || !GENEALOGY_DATE_TYPES.includes(date.dateType) || !GENEALOGY_CALENDARS.includes(date.calendar)
            || !['empty', 'unknown', 'known', 'unparsed'].includes(date.state)
            || typeof date.originalText !== 'string' || !validParts(date.first)
            || (date.second !== null && !validParts(date.second))
            || (date.state === 'known'
                ? (date.dateType === 'Between') !== (date.second !== null)
                    || normalizeGenealogyDateInput({ state: date.state, dateType: date.dateType, calendar: date.calendar, first: date.first, second: date.second }).state !== 'known'
                : date.first.year !== null || date.second !== null))
            errors.push(owner + ' must contain a structured genealogy date.');
    }
    function validatePersonRegions(path, regions, surface)
    {
        if (regions == null) return;
        if (!isProjectDataRecord(regions))
            errors.push(path + '.personRegions must be keyed by person ID.');
        else for (const [personId, region] of Object.entries(regions))
        {
            requireReference(path, 'personRegions', 'people', personId);
            if (isProjectDataRecord(region))
                rejectUnknownFields(path + '.personRegions.' + personId, region, ['x', 'y', 'width', 'height']);
            if (!isProjectImageRegion(region))
                errors.push(path + '.personRegions.' + personId + ' must be within the ' + surface + '.');
        }
    }
    Object.assign(validation, { references, requireReference, validateDate, validatePersonRegions });
}

function validateProjectDraftMediaAndSources(validation)
{
    const {
        errors,
        indexes,
        rejectUnknownFields,
        requireReference,
        validateDate,
        validatePersonRegions
    } = validation;
    const containerFields = {
        albums: ['description', 'createdAt', 'coverPhotoId'],
        archiveFolders: ['parentId', 'favorite', 'createdAt', 'updatedAt'],
        noteCollections: ['description'],
        boardCollections: ['description']
    };
    for (const [collection, fields] of Object.entries(containerFields))
    {
        for (const record of indexes.get(collection).values())
        {
            const path = collection + '/' + record.id;
            rejectUnknownFields(path, record, ['id', 'projectId', 'name', ...fields]);
            if (typeof record.name !== 'string' || !record.name.trim())
                errors.push(path + '.name must be nonempty text.');
            if (fields.includes('description') && typeof record.description !== 'string')
                errors.push(path + '.description must be text.');
            for (const field of fields.filter(key => key.endsWith('At')))
                if (typeof record[field] !== 'string' || !Number.isFinite(Date.parse(record[field])))
                    errors.push(path + '.' + field + ' must be a valid timestamp.');
            if (collection === 'archiveFolders' && !Object.hasOwn(record, 'parentId'))
                errors.push(path + '.parentId is required.');
            if (Object.hasOwn(record, 'favorite') && typeof record.favorite !== 'boolean')
                errors.push(path + '.favorite must be boolean.');
        }
    }
    // An album cover is optional; when set it must name a photo that is in the album (#644).
    for (const album of indexes.get('albums').values())
    {
        if (!Object.hasOwn(album, 'coverPhotoId')) continue;
        const path = 'albums/' + album.id + '.coverPhotoId';
        const cover = typeof album.coverPhotoId === 'string' ? indexes.get('media').get(album.coverPhotoId) : null;
        if (typeof album.coverPhotoId !== 'string' || !album.coverPhotoId.trim())
            errors.push(path + ' must be a nonempty record ID when set.');
        else if (!cover)
            errors.push(path + ' references missing media/' + album.coverPhotoId);
        else if (!Array.isArray(cover.albumIds) || !cover.albumIds.includes(album.id))
            errors.push(path + ' must reference a photo in this album.');
    }
    for (const photo of indexes.get('media').values())
    {
        const path = 'media/' + photo.id;
        rejectUnknownFields(path, photo, ['id', 'projectId', 'kind', 'title', 'filename', 'src', 'mimeType',
            'width', 'height', 'sizeBytes', 'personIds', 'personRegions', 'albumIds', 'date', 'placeId',
            'placeText', 'caption', 'favorite', 'createdAt', 'updatedAt']);
        for (const field of ['personIds', 'albumIds', 'placeId'])
            if (!Object.hasOwn(photo, field)) errors.push(path + '.' + field + ' is required.');
        for (const field of ['title', 'mimeType', 'placeText', 'caption'])
            if (typeof photo[field] !== 'string') errors.push(path + '.' + field + ' must be text.');
        if (Object.hasOwn(photo, 'src') && typeof photo.src !== 'string')
            errors.push(path + '.src must be text when set.');
        if (typeof photo.favorite !== 'boolean') errors.push(path + '.favorite must be boolean.');
        for (const field of ['createdAt', 'updatedAt'])
            if (typeof photo[field] !== 'string' || !Number.isFinite(Date.parse(photo[field])))
                errors.push(path + '.' + field + ' must be a valid timestamp.');
        if (photo.kind !== 'photo') errors.push(path + '.kind must be photo.');
        if (typeof photo.filename !== 'string' || !photo.filename.trim())
            errors.push(path + '.filename must be nonempty text.');
        for (const field of ['width', 'height', 'sizeBytes'])
            if (photo[field] != null && (!Number.isSafeInteger(photo[field]) || photo[field] < (field === 'sizeBytes' ? 0 : 1)))
                errors.push(path + '.' + field + ' has an invalid numeric value.');
        if (photo.date != null)
        {
            validateDate(path + '.date', photo.date);
            if (Object.hasOwn(photo.date, 'fromDate') || Object.hasOwn(photo.date, 'toDate'))
                errors.push(path + '.date contains retired photo range fields.');
        }
        validatePersonRegions(path, photo.personRegions, 'photo');
    }
    for (const file of indexes.get('archiveFiles').values())
        if (file.documentDate != null) validateDate('archiveFiles/' + file.id + '.documentDate', file.documentDate);
    for (const source of indexes.get('sources').values())
    {
        const path = 'sources/' + source.id;
        rejectUnknownFields(path, source, ['id', 'projectId', 'title', 'category', 'providedBy', 'placeId',
            'reference', 'url', 'accessedDate', 'notes', 'favorite', 'createdAt', 'updatedAt']);
        for (const field of ['providedBy', 'reference', 'url', 'notes'])
            if (typeof source[field] !== 'string') errors.push(path + '.' + field + ' must be text.');
        if (typeof source.favorite !== 'boolean') errors.push(path + '.favorite must be boolean.');
        for (const field of ['createdAt', 'updatedAt'])
            if (typeof source[field] !== 'string' || !Number.isFinite(Date.parse(source[field])))
                errors.push(path + '.' + field + ' must be a valid timestamp.');
        if (typeof source.title !== 'string' || !source.title.trim()) errors.push(path + '.title must be nonempty text.');
        if (source.category !== '' && !SOURCE_CATEGORY_BY_VALUE.has(source.category))
            errors.push(path + '.category must be a supported Source category or empty.');
        if (source.accessedDate !== '') validateDate(path + '.accessedDate', source.accessedDate);
        if (source.placeId != null && source.placeId !== '') requireReference(path, 'placeId', 'places', source.placeId);
    }

    function validateFactReferences(owner, fact, isVitalDate = false)
    {
        if (!isProjectDataRecord(fact))
        {
            errors.push(owner + ' must be a record.');
            return;
        }
        if (Object.hasOwn(fact, 'importedRestriction')
            && (typeof fact.importedRestriction !== 'string' || !fact.importedRestriction.trim()))
            errors.push(owner + '.importedRestriction must be nonempty text when set.');
        if (isVitalDate) validateDate(owner, fact, true);
        else for (const field of ['date', 'fromDate', 'toDate'])
            if (fact[field] != null) validateDate(owner + '.' + field, fact[field]);
        if (!isVitalDate)
            for (const field of ['placeId'])
                if (fact[field] != null && fact[field] !== '') requireReference(owner, field, 'places', fact[field]);
        if (Object.hasOwn(fact, 'mediaIds'))
        {
            if (!Array.isArray(fact.mediaIds) || new Set(fact.mediaIds).size !== fact.mediaIds.length)
                errors.push(owner + '.mediaIds must contain unique record IDs.');
            else for (const id of fact.mediaIds) requireReference(owner, 'mediaIds', 'media', id);
        }
    }
    Object.assign(validation, { validateFactReferences });
}

function validateProjectDraftPeople(validation)
{
    const { errors, indexes, rejectUnknownFields, requireReference, validateFactReferences } = validation;
    for (const collection of ['people', 'families'])
    {
        for (const record of indexes.get(collection).values())
        {
            const owner = collection + '/' + record.id;
            validateFactReferences(owner, record);
            if (collection === 'people')
            {
                rejectUnknownFields(owner, record, ['id', 'projectId', 'createdAt', 'updatedAt', 'primaryPhotoId',
                    'primaryPhotoCrop', 'names', 'gender', 'sex', 'livingStatus', 'birth', 'death',
                    'meta', 'profile', 'attributes', 'events', 'notes', 'citations', 'mediaIds', 'deleted', 'importedRestriction']);
                for (const field of ['createdAt', 'updatedAt'])
                    if (Object.hasOwn(record, field) && (typeof record[field] !== 'string' || !Number.isFinite(Date.parse(record[field]))))
                        errors.push(owner + '.' + field + ' must be a valid timestamp when set.');
                if (Object.hasOwn(record, 'deleted') && typeof record.deleted !== 'boolean')
                    errors.push(owner + '.deleted must be boolean when set.');
                if (!isProjectDataRecord(record.profile))
                    errors.push(owner + '.profile must be a record.');
                else
                {
                    rejectUnknownFields(owner + '.profile', record.profile, ['alternativeNames', 'biography']);
                    if (record.profile.alternativeNames != null && typeof record.profile.alternativeNames !== 'string')
                        errors.push(owner + '.profile.alternativeNames must be text or null.');
                    if (record.profile.biography != null)
                        validateProjectPersonBiography(record.profile.biography, owner + '.profile.biography', validation);
                }
                for (const field of ['events', 'attributes', 'notes', 'citations'])
                    if (!Object.hasOwn(record, field) || (['notes', 'citations'].includes(field) && !Array.isArray(record[field])))
                        errors.push(owner + '.' + field + ' must be an array.');
                validateProjectPersonIdentity(record, owner, errors);
                const names = record.names;
                if (!names || typeof names !== 'object' || Array.isArray(names))
                    errors.push(owner + '.names must be a record.');
                else
                {
                    if (Object.hasOwn(names, 'display') || Object.hasOwn(names, 'initials'))
                        errors.push(owner + '.names must exclude derived display and initials.');
                    const nameFields = ['first', 'middle', 'last', 'maiden', 'prefix', 'suffix'];
                    rejectUnknownFields(owner + '.names', names, [...nameFields, 'display', 'initials']);
                    for (const field of nameFields)
                    {
                        if (!Object.hasOwn(names, field) && !['first', 'last'].includes(field)) continue;
                        const value = names[field];
                        if (typeof value !== 'string' || value.length > 1024)
                            errors.push(owner + '.names.' + field + ' must be text of at most 1024 characters.');
                    }
                }

                if (record.meta !== undefined)
                {
                    if (!isProjectDataRecord(record.meta)) errors.push(owner + '.meta must be a record.');
                    else
                    {
                        rejectUnknownFields(owner + '.meta', record.meta, ['updated', 'sourceStatus', 'placeholderRole']);
                        for (const key of ['updated', 'sourceStatus'])
                            if (Object.hasOwn(record.meta, key) && typeof record.meta[key] !== 'string')
                                errors.push(owner + '.meta.' + key + ' must be text.');
                        if (Object.hasOwn(record.meta, 'placeholderRole') && !['mother', 'father'].includes(record.meta.placeholderRole))
                            errors.push(owner + '.meta.placeholderRole must be mother or father.');
                    }
                }
                if (record.primaryPhotoId != null && record.primaryPhotoId !== '')
                    requireReference(owner, 'primaryPhotoId', 'media', record.primaryPhotoId);
                validateProjectPhotoCrop(record.primaryPhotoCrop, owner + '.primaryPhotoCrop', errors);
                for (const field of ['birth', 'death'])
                    validateFactReferences(owner + '.' + field, record[field], true);
            }
            for (const field of ['events', 'attributes'])
            {
                const facts = record[field];
                if (!Object.hasOwn(record, field)) continue;
                if (!Array.isArray(facts))
                {
                    errors.push(owner + '.' + field + ' must be an array.');
                    continue;
                }
                if (collection === 'families' && field === 'events')
                    validateProjectFamilyEventRoles(facts, owner + '.events', errors);
                const factIds = new Set();
                for (const [index, fact] of facts.entries())
                {
                    const factPath = owner + '.' + field + '[' + index + ']';
                    if (!isProjectDataRecord(fact))
                    {
                        errors.push(factPath + ' must be a record.');
                        continue;
                    }
                    const commonFields = ['id', 'date', 'placeId', 'placeText', 'address', 'notes', 'citations', 'mediaIds', 'importedRestriction'];
                    const eventFields = ['gedcomTag', 'eventType', 'typeLabel', 'confidence', 'description'];
                    const attributeFields = ['tag', 'type', 'value', 'fromDate', 'toDate', 'company', 'institutionName', 'institutionType'];
                    if (collection === 'families') eventFields.push('relationshipManagedRole');
                    rejectUnknownFields(factPath, fact, [...commonFields, ...(field === 'events' ? eventFields : attributeFields)]);
                    if (Object.hasOwn(fact, 'citations') && !Array.isArray(fact.citations))
                        errors.push(factPath + '.citations must be an array when set.');
                    const textFields = field === 'events'
                        ? ['eventType', 'typeLabel', 'confidence', 'description']
                        : ['type', 'value'];
                    for (const key of [...textFields, 'placeText', 'address', 'notes'])
                        if (fact[key] != null && typeof fact[key] !== 'string')
                            errors.push(factPath + '.' + key + ' must be text or null.');
                    if (typeof fact?.id !== 'string' || !fact.id.trim() || factIds.has(fact.id))
                        errors.push(factPath + ' requires a unique nonempty fact ID.');
                    else factIds.add(fact.id);
                    if (field === 'events'
                        && (typeof fact?.gedcomTag !== 'string' || !fact.gedcomTag.trim() || Object.hasOwn(fact, 'tag')))
                        errors.push(factPath + ' requires a canonical gedcomTag and cannot contain tag.');
                    if (collection === 'people' && field === 'events' && fact && Object.hasOwn(fact, 'type'))
                        errors.push(factPath + ' contains retired person event field type.');
                    if (field === 'attributes' && (typeof fact?.tag !== 'string' || !fact.tag.trim()))
                        errors.push(factPath + ' requires a nonempty attribute tag.');
                    if (field === 'attributes' && ['EDUC', 'OCCU'].includes(fact?.tag))
                    {
                        if (Object.hasOwn(fact, 'date'))
                            errors.push(factPath + ' contains retired ranged attribute field date.');
                        if (Object.hasOwn(fact, 'agency'))
                            errors.push(factPath + ' contains retired attribute field agency.');
                        if (fact.tag === 'EDUC' && Object.hasOwn(fact, 'type'))
                            errors.push(factPath + ' contains retired education field type.');
                        for (const key of fact.tag === 'EDUC' ? ['institutionName', 'institutionType'] : ['company'])
                            if (Object.hasOwn(fact, key) && typeof fact[key] !== 'string')
                                errors.push(factPath + '.' + key + ' must be text.');
                    }
                    validateFactReferences(factPath, fact);
                }
            }
        }
    }
}

function validateProjectDraftReviewRecords(validation)
{
    const { errors, indexes, rejectUnknownFields, requireReference } = validation;
    for (const issue of indexes.get('placeIssues').values())
    {
        const owner = 'placeIssues/' + issue.id;
        const pairFields = issue.type === 'possible_duplicate' ? ['otherPlaceId', 'pairKey', 'fingerprints'] : [];
        rejectUnknownFields(owner, issue, ['id', 'projectId', 'placeId', 'type', 'status', 'dismissedAt', 'reason', ...pairFields]);
        if (!['missing_coordinates', 'invalid_coordinates', 'possible_duplicate', 'unlinked'].includes(issue.type))
            errors.push(owner + '.type is unsupported.');
        if (issue.status !== 'dismissed') errors.push(owner + '.status must be dismissed.');
        if (typeof issue.dismissedAt !== 'string' || !Number.isFinite(Date.parse(issue.dismissedAt)))
            errors.push(owner + '.dismissedAt must be a valid timestamp.');
        if (typeof issue.reason !== 'string') errors.push(owner + '.reason must be text.');
        if (issue.placeId == null || issue.placeId === '') errors.push(owner + '.placeId is required.');
        if (issue.type !== 'possible_duplicate') continue;
        if (!issue.otherPlaceId || issue.otherPlaceId === issue.placeId)
            errors.push(owner + '.otherPlaceId must identify a different place.');
        if (typeof issue.pairKey !== 'string' || !issue.pairKey.trim())
            errors.push(owner + '.pairKey must be nonempty text.');
        if (!isProjectDataRecord(issue.fingerprints)
            || Object.keys(issue.fingerprints).length !== 2
            || [issue.placeId, issue.otherPlaceId].some(id => typeof issue.fingerprints[id] !== 'string'))
            errors.push(owner + '.fingerprints must contain text for both places.');
    }
    const reviewDismissals = indexes.get('reviewDismissals');
    if (reviewDismissals.size > 50000)
        errors.push('reviewDismissals exceeds the maximum limit of 50,000 records.');
    for (const dismissal of reviewDismissals.values())
    {
        const owner = 'reviewDismissals/' + dismissal.id;
        rejectUnknownFields(owner, dismissal, ['id', 'projectId', 'ruleId', 'ruleVersion',
            'targetKey', 'targetRefs', 'evidenceFingerprint', 'dismissedAt']);
        if (typeof dismissal.ruleId !== 'string' || !PROJECT_VALIDATION_REVIEW_RULE_IDS.includes(dismissal.ruleId))
            errors.push(owner + '.ruleId is unsupported.');
        if (!Number.isInteger(dismissal.ruleVersion) || dismissal.ruleVersion < 1)
            errors.push(owner + '.ruleVersion must be a positive integer.');
        if (typeof dismissal.targetKey !== 'string' || !dismissal.targetKey.trim())
            errors.push(owner + '.targetKey must be nonempty text.');
        if (typeof dismissal.evidenceFingerprint !== 'string' || !dismissal.evidenceFingerprint.trim())
            errors.push(owner + '.evidenceFingerprint must be nonempty text.');
        if (typeof dismissal.dismissedAt !== 'string' || !Number.isFinite(Date.parse(dismissal.dismissedAt)))
            errors.push(owner + '.dismissedAt must be a valid timestamp.');
        if (!isProjectDataRecord(dismissal.targetRefs))
        {
            errors.push(owner + '.targetRefs must be a record.');
            continue;
        }
        rejectUnknownFields(owner + '.targetRefs', dismissal.targetRefs, ['personIds', 'familyIds', 'eventIds']);
        let totalRefs = 0;
        for (const [refField, targetCollection] of [['personIds', 'people'], ['familyIds', 'families'], ['eventIds', 'events']])
        {
            if (!Object.hasOwn(dismissal.targetRefs, refField)) continue;
            const list = dismissal.targetRefs[refField];
            if (!Array.isArray(list) || new Set(list).size !== list.length)
            {
                errors.push(owner + '.targetRefs.' + refField + ' must contain unique record IDs.');
                continue;
            }
            for (const refId of list) requireReference(owner, 'targetRefs.' + refField, targetCollection, refId);
            totalRefs += list.length;
        }
        if (totalRefs === 0)
            errors.push(owner + '.targetRefs must reference at least one project record.');
    }
}

function validateProjectDraftLinksFiltersAndDrafts(validation)
{
    const { errors, indexes, rejectUnknownFields, requireReference } = validation;
    const linkCollections = new Map(Object.entries({
        person: 'people', family: 'families', place: 'places', event: 'events', photo: 'media',
        album: 'albums', archiveFile: 'archiveFiles', source: 'sources', note: 'notes', board: 'boards'
    }));
    for (const link of indexes.get('links').values())
    {
        const owner = 'links/' + link.id;
        rejectUnknownFields(owner, link, ['id', 'projectId', 'fromType', 'fromId', 'toType', 'toId', 'label']);
        for (const endpoint of ['from', 'to'])
        {
            const target = linkCollections.get(link[endpoint + 'Type']);
            if (!target) errors.push(owner + '.' + endpoint + 'Type must identify a supported collection.');
            else requireReference(owner, endpoint + 'Id', target, link[endpoint + 'Id']);
        }
        if (typeof link.label !== 'string') errors.push(owner + '.label must be text.');
    }
    for (const filter of indexes.get('placeSavedFilters').values())
    {
        const owner = 'placeSavedFilters/' + filter.id;
        rejectUnknownFields(owner, filter, ['id', 'projectId', 'name', 'description', 'filters', 'createdAt', 'updatedAt']);
        for (const field of ['createdAt', 'updatedAt'])
            if (typeof filter[field] !== 'string' || !Number.isFinite(Date.parse(filter[field])))
                errors.push(owner + '.' + field + ' must be a valid timestamp.');
        if (typeof filter.name !== 'string' || !filter.name.trim()) errors.push(owner + '.name must be nonempty text.');
        if (typeof filter.description !== 'string') errors.push(owner + '.description must be text.');
        if (!isProjectDataRecord(filter.filters))
        {
            errors.push(owner + '.filters must be a record.');
            continue;
        }
        const fields = ['personId', 'surname', 'yearFrom', 'yearTo', 'eventType', 'country', 'mapped'];
        for (const key of Object.keys(filter.filters))
            if (!fields.includes(key)) errors.push(owner + '.filters.' + key + ' is unexpected.');
        for (const key of fields)
            if (typeof filter.filters[key] !== 'string') errors.push(owner + '.filters.' + key + ' must be text.');
        if (!['all', 'mapped', 'unmapped'].includes(filter.filters.mapped))
            errors.push(owner + '.filters.mapped must be all, mapped or unmapped.');
        if (filter.filters.personId) requireReference(owner, 'filters.personId', 'people', filter.filters.personId);
    }
    for (const draft of indexes.get('publishDrafts').values())
    {
        const owner = 'publishDrafts/' + draft.id;
        rejectUnknownFields(owner, draft, ['id', 'projectId', 'focusPersonId', 'title', 'type', 'scope',
            'updated', 'privacy', 'sources', 'format', 'status', 'preview', 'details']);
        if (!['report', 'chart', 'export'].includes(draft.type)) errors.push(owner + '.type is unsupported.');
        if (!['draft', 'exported'].includes(draft.status)) errors.push(owner + '.status is unsupported.');
        for (const key of ['title', 'preview', 'scope', 'updated', 'privacy', 'sources', 'format'])
            if (typeof draft[key] !== 'string' || !draft[key].trim()) errors.push(owner + '.' + key + ' must be nonempty text.');
        if (!Array.isArray(draft.details) || draft.details.some(value => typeof value !== 'string'))
            errors.push(owner + '.details must be an array of text.');
        if (draft.focusPersonId != null && draft.focusPersonId !== '')
            requireReference(owner, 'focusPersonId', 'people', draft.focusPersonId);
    }
}

function validateProjectDraftArchiveFolders(validation)
{
    const { errors, indexes } = validation;
    const folders = indexes.get('archiveFolders');
    const checkedFolders = new Set();
    for (const folder of folders.values())
    {
        const path = new Set();
        let current = folder;
        while (current && !checkedFolders.has(current.id))
        {
            if (path.has(current.id))
            {
                errors.push('Archive folder hierarchy contains a cycle at ' + current.id);
                break;
            }
            path.add(current.id);
            current = folders.get(current.parentId);
        }
        for (const id of path) checkedFolders.add(id);
    }
}

function validateProjectDraftNotes(validation)
{
    const { errors, indexes, rejectUnknownFields, references } = validation;
    const notes = indexes.get('notes');
    for (const note of notes.values())
    {
        const path = 'notes/' + note.id;
        const referenceFields = Object.keys(references.notes);
        rejectUnknownFields(path, note, ['id', 'projectId', 'title', 'body', 'bodyDelta', 'bodyFormat',
            'favorite', 'archived', 'tags', 'checklist', 'createdAt', 'updatedAt', 'importedRestriction',
            'created', 'updated', 'modified', ...referenceFields]);
        for (const field of referenceFields)
            if (!Object.hasOwn(note, field)) errors.push(path + '.' + field + ' is required.');
        if (Object.hasOwn(note, 'tags') && (!Array.isArray(note.tags)
            || note.tags.some(tag => typeof tag !== 'string' || !tag.trim())))
            errors.push(path + '.tags must be an array of nonempty text.');
        for (const field of ['favorite', 'archived'])
            if (typeof note[field] !== 'boolean') errors.push(path + '.' + field + ' must be boolean.');
        if (!Array.isArray(note.checklist)) errors.push(path + '.checklist must be an array.');
        else
        {
            const ids = new Set();
            for (const [index, item] of note.checklist.entries())
            {
                const itemPath = path + '.checklist[' + index + ']';
                if (!isProjectDataRecord(item))
                {
                    errors.push(itemPath + ' must be a record.');
                    continue;
                }
                rejectUnknownFields(itemPath, item, ['id', 'text', 'done']);
                if (typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id))
                    errors.push(itemPath + '.id must be nonempty and unique within the checklist.');
                else ids.add(item.id);
                if (typeof item.text !== 'string') errors.push(itemPath + '.text must be text.');
                if (typeof item.done !== 'boolean') errors.push(itemPath + '.done must be boolean.');
            }
        }
        for (const field of ['createdAt', 'updatedAt'])
            if (typeof note[field] !== 'string' || !Number.isFinite(Date.parse(note[field])))
                errors.push(path + '.' + field + ' must be a valid timestamp.');
        for (const field of ['created', 'updated', 'modified'])
            if (Object.hasOwn(note, field)) errors.push(path + ' contains retired display date ' + field + '.');
        for (const field of ['title', 'body'])
            if (typeof note[field] !== 'string') errors.push(path + '.' + field + ' must be text.');
        if (Object.hasOwn(note, 'importedRestriction')
            && (typeof note.importedRestriction !== 'string' || !note.importedRestriction.trim()))
            errors.push(path + '.importedRestriction must be nonempty text when set.');
        validateProjectRichText(note.bodyDelta, note.bodyFormat, path + '.bodyDelta', errors);
        if (!Array.isArray(note.relatedNoteIds)) continue;
        for (const id of note.relatedNoteIds)
        {
            const related = notes.get(id);
            if (id === note.id || (related && (!Array.isArray(related.relatedNoteIds) || !related.relatedNoteIds.includes(note.id))))
                errors.push('Note ' + note.id + ' has an invalid reciprocal link to ' + id);
        }
    }
}

function validateProjectDraftArchiveFiles(validation)
{
    const { errors, indexes, rejectUnknownFields, references, validatePersonRegions } = validation;
    for (const file of indexes.get('archiveFiles').values())
    {
        const owner = 'archiveFiles/' + file.id;
        const referenceFields = Object.keys(references.archiveFiles);
        rejectUnknownFields(owner, file, ['id', 'projectId', 'name', 'originalName', 'kind', 'type', 'mimeType',
            'width', 'height', 'sizeBytes', 'favorite', 'description', 'transcript', 'documentDate', 'personRegions',
            'assetUrl', 'previewUrl', 'thumbnailUrl', 'addedAt', 'updatedAt',
            'size', 'added', 'updated', 'linkedSourceIds', ...referenceFields]);
        for (const field of referenceFields)
            if (!Object.hasOwn(file, field)) errors.push(owner + '.' + field + ' is required.');
        if (!['img', 'pdf', 'doc', 'sheet', 'audio', 'archive', 'file'].includes(file.kind))
            errors.push(owner + '.kind is unsupported.');
        if (typeof file.favorite !== 'boolean') errors.push(owner + '.favorite must be boolean.');
        for (const field of ['type', 'mimeType', 'description'])
            if (typeof file[field] !== 'string') errors.push(owner + '.' + field + ' must be text.');
        for (const field of ['originalName', 'transcript', 'assetUrl', 'previewUrl', 'thumbnailUrl'])
            if (Object.hasOwn(file, field) && typeof file[field] !== 'string')
                errors.push(owner + '.' + field + ' must be text when set.');
        if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 0)
            errors.push(owner + '.sizeBytes must be a nonnegative integer.');
        // The canvas needs the pixel size of an image to crop and fit it.
        for (const field of ['width', 'height'])
            if (file.kind === 'img' && (!Number.isSafeInteger(file[field]) || file[field] < 1))
                errors.push(owner + '.' + field + ' must be a positive integer.');
        if (Object.hasOwn(file, 'size')) errors.push(owner + ' contains retired file size label.');
        for (const field of ['addedAt', 'updatedAt'])
            if (typeof file[field] !== 'string' || !Number.isFinite(Date.parse(file[field])))
                errors.push(owner + '.' + field + ' must be a valid timestamp.');
        for (const field of ['added', 'updated'])
            if (Object.hasOwn(file, field)) errors.push(owner + ' contains retired display date ' + field + '.');
        if (typeof file.name !== 'string' || !file.name.trim())
            errors.push(owner + '.name must be nonempty text.');
        if (Object.hasOwn(file, 'linkedSourceIds'))
            errors.push(owner + ' contains retired field linkedSourceIds.');
        if (file.documentPlaceId && Array.isArray(file.linkedPlaceIds) && file.linkedPlaceIds.includes(file.documentPlaceId))
            errors.push(owner + ' repeats its document place in related places.');
        validatePersonRegions(owner, file.personRegions, 'Archive image');
    }
}

function validateProjectDraftSourceLinks(validation)
{
    const { errors, indexes, rejectUnknownFields, requireReference } = validation;
    const citationKeys = new Set();
    const citationTargets = new Map(Object.entries({
        file: 'archiveFiles', photo: 'media', person: 'people', event: 'events', note: 'notes', place: 'places'
    }));
    for (const link of indexes.get('sourceLinks').values())
    {
        const owner = 'sourceLinks/' + link.id;
        rejectUnknownFields(owner, link, ['id', 'projectId', 'sourceId', 'targetType', 'targetId']);
        requireReference(owner, 'sourceId', 'sources', link.sourceId);
        const target = citationTargets.get(link.targetType);
        if (target) requireReference(owner, 'targetId', target, link.targetId);
        else errors.push(owner + ' has an invalid target type.');
        const key = JSON.stringify([link.sourceId, link.targetType, link.targetId]);
        if (citationKeys.has(key)) errors.push(owner + ' duplicates an existing source link.');
        citationKeys.add(key);
    }
}

function validateProjectDraft(project, records, { deferEventReferences = false } = {})
{
    if (!isProjectDataRecord(project) || typeof project.id !== 'string' || !project.id.trim()
        || typeof project?.name !== 'string' || !project.name.trim()
        || !isProjectDataRecord(records))
        return ['Expected a project with an ID, name, and record collections.'];
    const validation = { project, records, deferEventReferences };
    indexProjectDraftRecords(validation);
    const { errors } = validation;
    validateProjectDraftMetadata(validation);
    validateProjectDraftFamilies(validation);
    validateProjectDraftPlaces(validation);
    validateProjectDraftReferences(validation);
    validateProjectDraftMediaAndSources(validation);
    validateProjectDraftPeople(validation);
    validateProjectDraftReviewRecords(validation);
    validateProjectDraftLinksFiltersAndDrafts(validation);
    validateProjectDraftArchiveFolders(validation);
    validateProjectDraftNotes(validation);
    validateProjectDraftArchiveFiles(validation);
    validateProjectDraftSourceLinks(validation);
    const { indexes, validateDate, rejectUnknownFields } = validation;
    for (const board of indexes.get('boards').values()) validateProjectBoard(board, indexes, errors, validateDate, rejectUnknownFields);
    return errors;
}

function isProjectImageRegion(region)
{
    return isProjectDataRecord(region)
        && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(region[key]))
        && Object.keys(region).every(key => ['x', 'y', 'width', 'height'].includes(key))
        && region.x >= 0 && region.y >= 0 && region.width > 0 && region.height > 0
        && region.x + region.width <= 1.000001 && region.y + region.height <= 1.000001;
}

function validateProjectPhotoCrop(crop, path, errors)
{
    if (crop == null) return;
    if (!isProjectDataRecord(crop)
        || !['centerX', 'centerY'].every(key => Number.isFinite(crop[key]) && crop[key] >= 0 && crop[key] <= 1)
        || !Number.isFinite(crop.zoom) || crop.zoom < PERSON_PHOTO_ZOOM_MIN || crop.zoom > PERSON_PHOTO_ZOOM_MAX
        || !PERSON_PHOTO_ROTATIONS.includes(crop.rotation))
    {
        errors.push(path + ' requires valid normalized center coordinates, zoom and rotation.');
        return;
    }
    for (const key of Object.keys(crop))
        if (!['centerX', 'centerY', 'zoom', 'rotation'].includes(key)) errors.push(path + '.' + key + ' is unexpected.');
}

function validateProjectRichText(delta, format, path, errors)
{
    if (format === '' && delta === null) return;
    if (format !== 'quill-delta-v1' || !isProjectDataRecord(delta) || !Array.isArray(delta.ops))
    {
        errors.push(path + ' requires a matching rich-text format and delta.');
        return;
    }
    for (const field of Object.keys(delta))
        if (field !== 'ops') errors.push(path + '.' + field + ' is unexpected.');
    const attributeValidators = new Map(Object.entries({
        bold: value => value === true,
        italic: value => value === true,
        underline: value => value === true,
        strike: value => value === true,
        blockquote: value => value === true,
        color: value => typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value),
        background: value => typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value),
        size: value => ['small', 'large', 'huge'].includes(value),
        header: value => [2, 3].includes(value),
        list: value => ['bullet', 'ordered'].includes(value),
        align: value => ['center', 'right', 'justify'].includes(value),
        indent: value => Number.isInteger(value) && value >= 1 && value <= 8,
        link: value => typeof value === 'string' && Boolean(value.trim())
    }));
    for (const [index, operation] of delta.ops.entries())
    {
        const owner = path + '.ops[' + index + ']';
        if (!isProjectDataRecord(operation))
        {
            errors.push(owner + ' must be a record.');
            continue;
        }
        if (typeof operation.insert !== 'string' || !operation.insert)
            errors.push(owner + '.insert must be nonempty text.');
        for (const field of Object.keys(operation))
            if (!['insert', 'attributes'].includes(field)) errors.push(owner + '.' + field + ' is unexpected.');
        if (!Object.hasOwn(operation, 'attributes')) continue;
        if (!isProjectDataRecord(operation.attributes))
        {
            errors.push(owner + '.attributes must be a record.');
            continue;
        }
        for (const [key, value] of Object.entries(operation.attributes))
            if (!attributeValidators.get(key)?.(value))
                errors.push(owner + '.attributes.' + key + ' is unsupported or invalid.');
    }
}

// A biography (#878) is rich text on the person; its plain text must match the formatted text.
function validateProjectPersonBiography(biography, path, { errors, rejectUnknownFields })
{
    if (!isProjectDataRecord(biography))
    {
        errors.push(path + ' must be a record or null.');
        return;
    }
    rejectUnknownFields(path, biography, ['body', 'bodyDelta', 'updatedAt']);
    if (typeof biography.updatedAt !== 'string' || !Number.isFinite(Date.parse(biography.updatedAt)))
        errors.push(path + '.updatedAt must be a valid timestamp.');
    const before = errors.length;
    validateProjectRichText(biography.bodyDelta, 'quill-delta-v1', path + '.bodyDelta', errors);
    if (typeof biography.body !== 'string' || !biography.body.trim())
        errors.push(path + '.body must be nonempty text.');
    else if (errors.length === before
        && biography.bodyDelta.ops.map(operation => operation.insert).join('').replace(/\n$/, '') !== biography.body)
        errors.push(path + '.body must match its formatted text.');
}

function validateProjectPersonIdentity(person, path, errors)
{
    if (!['Living', 'Deceased', 'Unknown'].includes(person.livingStatus))
        errors.push(path + '.livingStatus must be Living, Deceased, or Unknown.');
    if (!['male', 'female', 'unknown'].includes(person.gender) || Object.hasOwn(person, 'sex'))
        errors.push(path + ' requires a canonical gender and cannot contain sex.');
}

function validateProjectFamilyEventRoles(events, path, errors)
{
    if (!Array.isArray(events)) return;
    const roles = new Set();
    for (const [index, event] of events.entries())
    {
        const role = event?.relationshipManagedRole;
        if (role === undefined || role === '') continue;
        const field = path + '[' + index + '].relationshipManagedRole';
        if (!['start', 'end'].includes(role))
            errors.push(field + ' must be start or end when set.');
        else if (roles.has(role))
            errors.push(field + ' duplicates the current ' + role + ' event.');
        roles.add(role);
    }
}
