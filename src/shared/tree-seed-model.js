// Session-only provenance for imported MyHeritage relative-death facts.
// The canonical fact type remains the original source text; a WeakMap is
// scoped to the actual imported record and is released with it.
const importedRelativeDeathFactTypes = new WeakMap();

// Localized "Death of <relative>" title, or null when the role has no catalog entry.
function localizedRelativeDeathTitle(role)
{
    const key = 'tree:timeline.deathOf.' + String(role || '').toLowerCase()
        .replace(/[- ]+(\w)/g, (_, letter) => letter.toUpperCase());
    return i18nExists(key) ? i18nT(key) : null;
}

function importedRelativeDeathFactTitle(record)
{
    if (!record || importedRelativeDeathFactTypes.get(record) !== record.type) return null;
    const match = /^Death of (.+)$/i.exec(record.type || '');
    if (!match) return null;
    // English uses the original source capitalization; no spouse identity
    // is encoded by MyHeritage's generic EVEN/TYPE event.
    return i18nIsFallbackLanguage() ? record.type : localizedRelativeDeathTitle(match[1]) ?? record.type;
}

function cleanTreeNamePart(value)
{
    return String(value || '')
        .trim()
        .replace(/\s+/g, ' ');
}

function comparableTreeSurname(value)
{
    return cleanTreeNamePart(value)
        .normalize('NFKC')
        .toLocaleLowerCase();
}

function treeMarriageSortKey(
    family
)
{
    const marriageEvent =
        relationshipEventByTag(
            family,
            'MARR'
        );

    const marriageDate =
        normalizeGenealogyDateInput(
            marriageEvent?.date
          || {},
            'Exact date'
        );

    const sortValue =
        marriageDate.sortDate
        || marriageEvent?.sortDate
        || family?.startSortDate
        || '';

    const numericValue =
        Number(sortValue);

    return Number.isFinite(
        numericValue
    )
        ? numericValue
        : 0;
}

function activeTreeMarriages(
    personId, families = getPartnerRelationships(personId)
)
{
    return families
        .filter(family =>
        {
            const relationshipType =
                cleanTreeNamePart(
                    familyRelationshipType(
                        family
                    )
                );

            const relationshipStatus =
                cleanTreeNamePart(
                    family.relationshipStatus
              || 'active'
                ).toLocaleLowerCase();

            return (
                relationshipType === 'Married'
            && relationshipStatus === 'active'
            );
        })
        .sort((left, right) =>
        {
            const dateDifference =
                treeMarriageSortKey(right)
            - treeMarriageSortKey(left);

            if (dateDifference)
            {
                return dateDifference;
            }

            return String(
                left.id || ''
            ).localeCompare(
                String(
                    right.id || ''
                )
            );
        });
}

function marriedSpouseForTree(
    person, context
)
{
    if (!person?.id)
    {
        return null;
    }

    const marriage =
        activeTreeMarriages(
            person.id, context ? context.partnerFamilies.get(person.id) || [] : undefined
        )
            .map(family => ({
                family,

                spouse:
              context ? context.lookupPerson(getRelationshipPartnerId(family, person.id)) : getRelationshipPartner(family, person.id)
            }))
            .find(entry =>
                cleanTreeNamePart(
                    entry.spouse
                        ?.names
                        ?.last
                )
            );

    return marriage?.spouse || null;
}

// Family Tree card name segments. `segment(owner, key)` resolves one name
// segment of its owning record: canonical by default, localized for display
// (treePersonDisplayNames). A woman without her own surname shows her spouse's
// as a display fallback only; it is never persisted. A maiden surname is shown
// unless the person is male or it matches the displayed surname.
function treeCardNameSegments(person, { context, spouseSurnameOwner, segment = (owner, key) => owner?.names?.[key] } = {})
{
    const names = {};
    for (const key of ['prefix', 'first', 'middle', 'last', 'maiden', 'suffix'])
        names[key] = cleanTreeNamePart(segment(person, key));
    const gender = String(person?.gender || '').toLocaleLowerCase();
    let surnameOwner = null;
    let surname = names.last;
    // A married woman without a recorded surname takes her husband's on the card,
    // unless she has no given name either: then she shows as Unknown.
    if (gender === 'female' && !surname && (names.first || names.middle))
    {
        surnameOwner = spouseSurnameOwner === undefined ? marriedSpouseForTree(person, context) : spouseSurnameOwner;
        surname = surnameOwner ? cleanTreeNamePart(segment(surnameOwner, 'last')) : '';
    }
    const maiden = gender !== 'male' && names.maiden
        && comparableTreeSurname(names.maiden) !== comparableTreeSurname(surname) ? names.maiden : '';
    return { names, surname, maiden, spouseSurnameOwner: surname ? surnameOwner : null };
}

// Card name text from resolved segments: the full name with a distinct maiden
// surname in parentheses, and the chart name with the maiden surname apart.
function treeCardNameText(person, { names, surname, maiden })
{
    const cardNames = { ...names, last: surname };
    const hasCore = Boolean(names.first || names.middle || surname);
    return {
        name: composePersonDisplayName(cardNames, { maiden }),
        chartName: composePersonDisplayName(cardNames),
        chartMaiden: hasCore ? maiden : '',
        unnamedText: isUnnamedFatherPlaceholder(person) ? 'Unknown father' : 'Unknown'
    };
}

// Canonical Family Tree card names, stored on the Tree read-model person.
function treePersonCardNames(person, context)
{
    const segments = treeCardNameSegments(person, { context });
    const text = treeCardNameText(person, segments);
    const name = text.name || text.unnamedText;
    return { name, compactName: name,
        ...(segments.spouseSurnameOwner ? { spouseSurnameOwner: segments.spouseSurnameOwner } : {}),
        ...(text.chartMaiden ? { chartName: text.chartName, chartMaiden: text.chartMaiden } : {}) };
}

function toTreePerson(person, context)
{
    return {
        id: person.id,
        projectId: person.projectId,
        ...treePersonCardNames(person, context),
        first: cleanTreeNamePart(person.names?.first),
        names: person.names,
        birthFact: person.birth,
        deathFact: person.death,
        short: formatPersonInitials(person),
        gender: person.gender,
        birth: formatGenealogyDateLabel(person.birth),
        place: getPlaceEventDisplay(person.birth),
        death: formatGenealogyDateLabel(person.death),
        deathPlace: getPlaceEventDisplay(person.death),
        status: person.livingStatus,
        primaryPhotoId: person.primaryPhotoId || '',
        ...(context ? context.counts.get(person.id) : {
            photos: getPersonPhotoCount(person.id),
            files: getArchiveFilesForPerson(person.id).length,
            notes: getNotesForPerson(person.id).length
        })
    };
}

function markPersonUpdated(
    person,
    now = new Date().toISOString(),
    domains
)
{
    if (!person) return;
    updatePersonTimestamp(person, now);
    if (domains) markPrototypeSessionEdited(person.projectId, domains, { placeReferences: false });
    else markPrototypeSessionEdited();
}

function updatePersonTimestamp(person, now = new Date().toISOString())
{
    person.meta = person.meta || {};
    person.meta.updated = 'Just now';
    person.updatedAt = now;
}

function toPeopleQueryRecord(person, relationshipLabels, getPlaceLabel = getPlaceEventDisplay)
{
    return {
        id: person.id,
        name: formatPersonFullName(person),
        first: person.names.first,
        surname: person.names.last,
        living: person.livingStatus,
        birth: formatGenealogyDateLabel(person.birth),
        birthPlace: getPlaceLabel(person.birth),
        birthPlaceId: person.birth?.placeId || '',
        updatedAt: person.updatedAt || '',
        createdAt: person.createdAt || '',
        // A kinship descriptor (formatKinshipLabel), or null when not connected.
        relation: relationshipLabels?.get(person.id) || null
    };
}

function toPeopleDisplayRecord(person, query = toPeopleQueryRecord(person))
{
    return {
        ...query,
        initials: formatPersonInitials(person),
        death: formatGenealogyDateLabel(person.death),
        deathPlace: getPlaceEventDisplay(person.death),
        updated: person.meta?.updated || '',
        gender: person.gender,
        primaryPhotoId: person.primaryPhotoId || ''
    };
}


function getTreeFamiliesFromSampleData(projectId, lookupPerson)
{
    return centralFamilyRecords()
        .filter(family => Boolean(projectId) && family.projectId === projectId)
        .map(family =>
        {
            const pair = normalizedFamilyPair(family, { lookupPerson });
            const partnerIds = [...new Set([familyPartnerAId(family), familyPartnerBId(family)].filter(Boolean))];
            let leftId = pair.fatherId || null;
            let rightId = pair.motherId || null;

            if (!leftId && !rightId)
            {
                [leftId, rightId = null] = partnerIds;
            }
            else if (!leftId)
            {
                leftId = partnerIds.find(id => id !== rightId) || null;
            }
            else if (!rightId)
            {
                rightId = partnerIds.find(id => id !== leftId) || null;
            }

            const children = [...family.childIds];
            return {
                id: family.id,
                sourceFamilyId: family.id,
                fatherId: pair.fatherId || null,
                motherId: pair.motherId || null,
                left: leftId,
                right: rightId,
                children,
                missingFather: !pair.fatherId,
                missingMother: !pair.motherId,
                parentChildTypes: family.parentChildTypes,
                relationshipType: family.relationshipType || 'Partner',
                relationshipStatus: family.relationshipStatus || ''
            };
        })
        .filter(family => family.left || family.right || family.children.length);
}

function eventDateFields(dateInput)
{
    const value = normalizeGenealogyDateInput(dateInput);
    return {
        state: value.state,
        first: value.first,
        second: value.second,
        date: value.date,
        dateLabel: value.dateLabel,
        dateType: value.dateType,
        sortDate: value.sortDate,
        calendar: value.calendar,
        originalText: value.originalText,
        date2: value.date2,
        date2Label: value.date2Label,
        sortDate2: value.sortDate2
    };
}

function timelineOptionalGenealogyDate(dateInput, fallbackType = 'Exact date')
{
    if (!dateInput) return null;

    const normalized = normalizeGenealogyDateInput(dateInput, fallbackType);
    return hasGenealogyDateValue(normalized, fallbackType) ? normalized : null;
}

function timelineUnknownGenealogyDate(fallbackType = 'Exact date')
{
    return emptyGenealogyDate(fallbackType);
}

function timelineDatePayload(dateInput, fallbackType = 'Exact date')
{
    return eventDateFields(dateInput || timelineUnknownGenealogyDate(fallbackType));
}

function timelineAttributeHasContent(attribute, fields = [])
{
    return fields.some(field => cleanEditFieldValue(attribute?.[field]))
        || Boolean(attribute?.placeId)
        || cleanEditFieldValue(attribute?.placeText);
}

function timelineDateRangeLabel(fromDate, toDate)
{
    const from = formatGenealogyDateLabel(fromDate);
    const to = formatGenealogyDateLabel(toDate);

    const qualified = date => date && !['Exact date', 'Exact', ''].includes(date.type || date.dateType || 'Exact date');
    if (qualified(fromDate) || qualified(toDate))
        return [from && i18nT('tree:timeline.range.start', { date: from }), to && i18nT('tree:timeline.range.end', { date: to })]
            .filter(Boolean).join('\n');
    if (from && to) return `${from} — ${to}`;
    if (from) return i18nT('tree:timeline.range.from', { date: from });
    if (to) return i18nT('tree:timeline.range.until', { date: to });

    return '';
}

// Canonical English titles generated by the event projection below; display resolves through tree:timeline.titles.
const PROJECTED_EVENT_TITLE_KEYS = Object.freeze({
    Birth: 'birth', Death: 'death', Marriage: 'marriage', Education: 'education', Occupation: 'occupation',
    Baptism: 'baptism', Burial: 'burial', 'Birth of son': 'birthOfSon', 'Birth of daughter': 'birthOfDaughter',
    'Birth of child': 'birthOfChild', Annulment: 'annulment', Divorce: 'divorce', Engagement: 'engagement',
    Partnership: 'partnership', Relationship: 'relationship', Separation: 'separation'
});

// Projected event titles are canonical stored English; authored titles display unchanged.
function projectedEventTitleText(title)
{
    const source = String(title || '');
    const key = PROJECTED_EVENT_TITLE_KEYS[source];
    return key ? i18nT(`tree:timeline.titles.${key}`) : source;
}

function buildSampleEvents(context = null)
{
    const events = [];
    const eventPeople = context?.people || sampleData.people;
    const eventFamilies = context?.families || centralFamilyRecords();
    const peopleById = new Map();
    for (const person of eventPeople)
        if (context || !peopleById.has(person.id)) peopleById.set(person.id, person);
    const placesById = context ? new Map((context.places || []).map(place => [place.id, place])) : null;
    const eventPerson = id => peopleById.get(id);
    const eventPlaceName = id => placesById ? placesById.get(id)?.name || '' : getPlaceDisplay(id);

    eventPeople.forEach(person =>
    {
        const birthDate = eventDateFields(person.birth);
        events.push({
            id: `event-${person.id}-birth`,
            projectId: person.projectId,
            type: 'birth',
            editTarget: { kind: 'birth', personId: person.id },
            personIds: [person.id],
            relatedPersonIds: [],
            ...birthDate,
            placeId: person.birth?.placeId || null,
            placeText: person.birth?.placeText || '',
            address: person.birth?.address || '',
            title: 'Birth',
            description: `Birth of ${formatPersonFullName(person)}`
        });
    });

    eventFamilies.forEach(family =>
    {
        const personA = eventPerson(familyPartnerAId(family));
        const personB = eventPerson(familyPartnerBId(family));
        if (personA && personB)
        {
            family.events.forEach(event =>
            {
                const marriage = event.gedcomTag === 'MARR';
                const title = marriage ? 'Marriage' : event.eventType;
                const partnerAId = familyPartnerAId(family);
                const partnerBId = familyPartnerBId(family);
                // An undated "Death of Spouse" takes the first partner's recorded death and
                // belongs to the surviving partner's timeline.
                const deceased = !marriage && /^death of spouse$/i.test(title)
                    && !Number.isFinite(genealogyDateSortValue(event.date))
                    ? [personA, personB].filter(person => Number.isFinite(genealogyDateSortValue(person.death)))
                        .sort((a, b) => genealogyDateSortValue(a.death) - genealogyDateSortValue(b.death))[0]
                    : null;
                const survivorId = deceased && (deceased === personA ? partnerBId : partnerAId);
                const eventDate = timelineDatePayload(deceased ? deceased.death : event.date, 'Exact date');
                const placeId = cleanDatePlaceId(event.placeId) || null;

                events.push({
                    id: `event-${family.id}-${event.id}`,
                    projectId: family.projectId || personA.projectId || personB.projectId,
                    type: marriage ? 'marriage' : 'relationship',
                    editTarget: { kind: 'relationship', personId: personA.id, recordId: family.id },
                    dateKind: 'point',
                    familyId: family.id,
                    personIds: deceased ? [survivorId] : [partnerAId, partnerBId],
                    relatedPersonIds: deceased ? [deceased.id] : [partnerAId, partnerBId],
                    ...eventDate,
                    placeId,
                    placeText: event.placeText || eventPlaceName(placeId),
                    address: event.address || '',
                    title,
                    description: marriage ? `Marriage of ${formatPersonFullName(personA)} and ${formatPersonFullName(personB)}` : event.description || title,
                    ...(marriage ? { marriageType: event.typeLabel || '' } : {})
                });
            });
        }

        (family.childIds || []).forEach(childId =>
        {
            const child = eventPerson(childId);
            if (!child) return;
            const childBirthDate = eventDateFields(child.birth);
            const parentIds =
                [
                    ...new Set([
                        familyPartnerAId(
                            family
                        ),

                        familyPartnerBId(
                            family
                        )
                    ])
                ]
                    .filter(Boolean)
                    .filter(parentId =>
                    {
                        const parent =
                            eventPerson(
                                parentId
                            );

                        return Boolean(
                            parent
                  && !parent.deleted
                        );
                    });

            if (!parentIds.length)
            {
                return;
            }

            events.push({
                id:
              `event-${family.id}-${childId}-child-birth`,

                projectId:
              family.projectId
              || child.projectId,

                type:
              'childBirth',
                editTarget: { kind: 'birth', personId: childId },

                personIds:
              parentIds,

                relatedPersonIds:
              [childId],

                ...childBirthDate,

                placeId:
              child.birth?.placeId
              || null,

                placeText:
              child.birth?.placeText
              || '',

                address:
              child.birth?.address
              || '',

                title:
              `Birth of ${
                  child.gender === 'female'
                      ? 'daughter'
                      : child.gender === 'male'
                          ? 'son'
                          : 'child'
              }`,

                description:
              formatPersonFullName(child)
            });
        });
    });

    eventPeople.forEach(person =>
    {
        if (person.livingStatus === 'Deceased')
        {
            const deathDate = eventDateFields(person.death);
            events.push({
                id: `event-${person.id}-death`,
                projectId: person.projectId,
                type: 'death',
                editTarget: { kind: 'death', personId: person.id },
                personIds: [person.id],
                relatedPersonIds: [],
                ...deathDate,
                placeId: person.death?.placeId || null,
                placeText: person.death?.placeText || '',
                address: person.death?.address || '',
                title: 'Death',
                description: `Death of ${formatPersonFullName(person)}`
            });
        }

        (person.attributes || []).forEach(attribute =>
        {
            if (attribute.tag === 'EDUC')
            {
                const fromDate = timelineOptionalGenealogyDate(attribute.fromDate, 'Exact date');
                const toDate = timelineOptionalGenealogyDate(attribute.toDate, 'Exact date');
                const primaryDate = fromDate || toDate || timelineUnknownGenealogyDate('Exact date');

                const institutionName = educationInstitutionLabel(attribute);
                const educationValue = educationValueLabel(attribute);

                const hasEducationContent = Boolean(
                    fromDate
                || toDate
                || timelineAttributeHasContent(attribute, ['institutionName', 'value', 'institutionType', 'notes'])
                );

                if (!hasEducationContent) return;

                const eventDate = timelineDatePayload(primaryDate, 'Exact date');

                events.push({
                    id: `event-${attribute.id}`,
                    projectId: person.projectId,
                    type: 'education',
                    editTarget: { kind: 'attribute', personId: person.id, recordId: attribute.id },
                    dateKind: 'span',
                    personIds: [person.id],
                    relatedPersonIds: [],
                    ...eventDate,
                    fromDate,
                    toDate,
                    placeId: attribute.placeId || null,
                    placeText: attribute.placeText || '',
                    address: attribute.address || '',
                    title: 'Education',
                    description: educationTimelineDescription(attribute),
                    notes: attribute.notes,
                    institutionName,
                    institutionType: educationInstitutionTypeLabel(attribute),
                    educationValue,
                    dateRangeLabel: timelineDateRangeLabel(fromDate, toDate)
                });
            }

            if (attribute.tag === 'OCCU')
            {
                const fromDate = timelineOptionalGenealogyDate(attribute.fromDate, 'Exact date');
                const toDate = timelineOptionalGenealogyDate(attribute.toDate, 'Exact date');
                const primaryDate = fromDate || toDate || timelineUnknownGenealogyDate('Exact date');

                const company = cleanEditFieldValue(attribute.company);
                const occupation = cleanEditFieldValue(attribute.value || attribute.occupation);

                const hasOccupationContent = Boolean(
                    fromDate
                || toDate
                || company
                || occupation
                || timelineAttributeHasContent(attribute, ['type', 'notes'])
                );

                if (!hasOccupationContent) return;

                const eventDate = timelineDatePayload(primaryDate, 'Exact date');

                events.push({
                    id: `event-${attribute.id}`,
                    projectId: person.projectId,
                    type: 'occupation',
                    editTarget: { kind: 'attribute', personId: person.id, recordId: attribute.id },
                    dateKind: 'span',
                    personIds: [person.id],
                    relatedPersonIds: [],
                    ...eventDate,
                    fromDate,
                    toDate,
                    placeId: attribute.placeId || null,
                    placeText: attribute.placeText || '',
                    address: attribute.address || '',
                    title: 'Occupation',
                    description: [occupation, company].filter(Boolean).join(' at ') || 'Occupation fact',
                    notes: attribute.notes,
                    company,
                    occupation,
                    dateRangeLabel: timelineDateRangeLabel(fromDate, toDate)
                });
            }

            if (attribute.tag === 'FACT')
            {
                const factType =
                    cleanEditFieldValue(
                        attribute.type
                    );

                const factValue =
                    cleanEditFieldValue(
                        attribute.value
                    );

                const factNotes =
                    cleanEditFieldValue(
                        attribute.notes
                    );

                const factDate =
                    timelineOptionalGenealogyDate(
                        attribute.date,
                        'Exact date'
                    );

                const hasFactContent = Boolean(factType);

                if (!hasFactContent)
                {
                    return;
                }

                events.push({
                    id:
                  `event-${
                      attribute.id
                  }`,

                    projectId:
                  person.projectId,

                    type:
                  'customFact',
                    editTarget: { kind: 'attribute', personId: person.id, recordId: attribute.id },

                    dateKind:
                  'point',

                    personIds:
                  [person.id],

                    relatedPersonIds:
                  [],

                    ...timelineDatePayload(
                        factDate
                    || timelineUnknownGenealogyDate(
                        'Exact date'
                    ),
                        'Exact date'
                    ),

                    placeId:
                  attribute.placeId || null,

                    placeText:
                  attribute.placeText || '',

                    address:
                  attribute.address || '',

                    title:
                  factType,

                    description:
                  factValue,

                    notes:
                  factNotes
                });
            }
        });

        (person.events || []).forEach(event =>
        {
            const tag = event.gedcomTag;
            if (!['BAPM', 'BURI'].includes(tag)) return;
            const eventDate = eventDateFields(event.date || emptyGenealogyDate('Exact date'));
            events.push({
                id: `event-${event.id}`,
                projectId: person.projectId,
                type: tag === 'BAPM' ? 'baptism' : 'burial',
                editTarget: { kind: 'event', personId: person.id, recordId: event.id, tag },
                personIds: [person.id],
                relatedPersonIds: [],
                ...eventDate,
                placeId: event.placeId || null,
                placeText: event.placeText || '',
                address: event.address || '',
                title: tag === 'BAPM' ? 'Baptism' : 'Burial',
                description: tag === 'BURI'
                    ? (event.placeText || `Burial of ${formatPersonFullName(person)}`)
                    : (event.notes || event.placeText || `Baptism of ${formatPersonFullName(person)}`)
            });
        });
    });

    return events;
}

// Every timeline row the records can produce, shown now or not, by ID and project. A row can
// be off for a while (a person no longer Deceased, a fact without content), and a link to it
// is authored evidence: it stays while the person, family or fact exists and resolves again
// once the row returns (#1033).
function derivedEventIdentities(context = null)
{
    const identities = new Map();
    const add = (id, projectId) => { if (projectId && !identities.has(id)) identities.set(id, projectId); };
    for (const person of context?.people || sampleData.people || [])
    {
        add(`event-${person.id}-birth`, person.projectId);
        add(`event-${person.id}-death`, person.projectId);
        for (const record of [...(person.attributes || []), ...(person.events || [])])
            if (record?.id) add(`event-${record.id}`, person.projectId);
    }
    for (const family of context?.families || centralFamilyRecords())
    {
        for (const event of family.events || [])
            if (event?.id) add(`event-${family.id}-${event.id}`, family.projectId);
        for (const childId of family.childIds || [])
            add(`event-${family.id}-${childId}-child-birth`, family.projectId);
    }
    return identities;
}

// Links to a timeline row that is off for now, as validation and pruning read them.
function dormantDerivedEvents(events, context = null)
{
    const shown = new Set(events.map(event => event.id));
    return [...derivedEventIdentities(context)].filter(([id]) => !shown.has(id))
        .map(([id, projectId]) => ({ id, projectId, dormant: true }));
}

// When a record that produces a timeline row moves (a child to another family), its evidence
// follows the row to its new ID.
function retargetDerivedEventLinks(projectId, fromId, toId)
{
    if (!fromId || !toId || fromId === toId) return;
    const swap = ids => [...new Set(ids.map(id => id === fromId ? toId : id))];
    for (const key of ['notes', 'archiveFiles'])
        for (const record of sampleData[key] || [])
            if (record.projectId === projectId && record.linkedEventIds?.includes(fromId))
                record.linkedEventIds = swap(record.linkedEventIds);
    for (const dismissal of sampleData.reviewDismissals || [])
        if (dismissal.projectId === projectId && dismissal.targetRefs?.eventIds?.includes(fromId))
            dismissal.targetRefs.eventIds = swap(dismissal.targetRefs.eventIds);
    const cited = new Set((sampleData.sourceLinks || []).filter(link => link.projectId === projectId
        && link.targetType === 'event' && link.targetId === toId).map(link => link.sourceId));
    sampleData.sourceLinks = (sampleData.sourceLinks || []).filter(link =>
    {
        if (link.projectId !== projectId || link.targetType !== 'event' || link.targetId !== fromId) return true;
        if (cited.has(link.sourceId)) return false;
        cited.add(link.sourceId);
        link.targetId = toId;
        return true;
    });
}

function projectEventReferences(records, eventProjects, onChange = () => {})
{
    let changed = false;
    const projected = records.map(record =>
    {
        if (!record.linkedEventIds?.length) return record;
        const linkedEventIds = record.linkedEventIds.filter(id => eventProjects.get(id) === record.projectId);
        if (linkedEventIds.length === record.linkedEventIds.length) return record;
        changed = true;
        onChange(record.projectId);
        return { ...record, linkedEventIds };
    });
    return changed ? projected : records;
}

function rebuildSampleEventsAndPruneSourceLinks(changes)
{
    const previous = sampleData.events || [];
    const rebuilt = buildSampleEvents();
    if (changes)
    {
        // Borrowing providers may retain event objects. Keep equal records by
        // identity and report replaced/removed records under their actual owner.
        const oldById = new Map(previous.map(event => [event.id, event]));
        const nextIds = new Set();
        if (oldById.size !== previous.length) recordProjectMutation(changes, undefined, 'events');
        sampleData.events = rebuilt.map(event =>
        {
            if (nextIds.has(event.id)) recordProjectMutation(changes, undefined, 'events');
            nextIds.add(event.id);
            const old = oldById.get(event.id);
            oldById.delete(event.id);
            if (old && JSON.stringify(old) === JSON.stringify(event)) return old;
            if (old) recordProjectMutation(changes, old.projectId, 'events');
            recordProjectMutation(changes, event.projectId, 'events');
            return event;
        });
        for (const event of oldById.values()) recordProjectMutation(changes, event.projectId, 'events');
    }
    else sampleData.events = rebuilt;

    const eventProjects = derivedEventIdentities();
    for (const event of sampleData.events) eventProjects.set(event.id, event.projectId);
    for (const [key, domain] of [['archiveFiles', 'archive'], ['notes', 'notes']])
        sampleData[key] = projectEventReferences(sampleData[key], eventProjects, projectId =>
        {
            if (changes) recordProjectMutation(changes, projectId, domain);
        });

    if (
        Array.isArray(
            sampleData.sourceLinks
        )
        && sampleData.sourceLinks.length
    )
    {
        pruneInvalidSourceLinks(changes, eventProjects);
    }

    return sampleData.events;
}
