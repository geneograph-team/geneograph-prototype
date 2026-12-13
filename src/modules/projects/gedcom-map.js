// GEDCOM import: maps parsed records to a detached canonical project draft.

function consolidateGedcomPlaces(places, conflicts, people, families, notes, checkDeadline, reportConflict = () => {})
{
    const remap = new Map(), groups = new Map();
    const pointKey = point => point ? JSON.stringify([point.lat, point.lng]) : '';
    const merge = (previous, place) =>
    {
        remap.set(place.id, previous.id);
        if (!previous.coordinates && place.coordinates) previous.coordinates = { ...place.coordinates };
        for (const name of [place.name, ...place.alternativeNames])
            if (name !== previous.name && !previous.alternativeNames.some(alias =>
                normalizePlaceLookupText(alias) === normalizePlaceLookupText(name)))
                previous.alternativeNames.push(name);
    };
    for (const place of places)
    {
        checkDeadline();
        const key = gedcomFullPlaceKey(place.name);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(place);
    }
    const exact = [];
    for (const group of groups.values())
    {
        checkDeadline();
        const points = new Set(group.filter(place => place.coordinates).map(place => pointKey(place.coordinates)));
        if (points.size > 1)
        {
            // Preserve conflicting originals and exclude both from enrichment.
            for (const place of group)
            {
                conflicts.add(place);
                reportConflict(place);
            }
        }
        if (group.some(place => conflicts.has(place)))
        {
            exact.push(...group);
            // A clean spelling variant must not hide the invalid evidence.
            for (const place of group) conflicts.add(place);
            continue;
        }
        const previous = group[0];
        exact.push(previous);
        for (const place of group.slice(1)) { checkDeadline(); merge(previous, place); }
    }

    // Retain the existing conservative country-alias consolidation, but
    // only after complete-name equivalence has been processed.
    const seen = new Map(), kept = [];
    for (const place of exact)
    {
        checkDeadline();
        const context = placeContext(place);
        const parts = context.parts;
        const eligible = !conflicts.has(place) && !context.ambiguousCountry && context.countryId
            && (parts.length >= 3 || (parts.length === 2 && place.coordinates))
            && !context.countryOnly && placeCountryToken(parts.at(-1)) === context.countryId;
        const key = eligible ? JSON.stringify([parts.slice(0, -1).map(placeContextKey),
            context.countryId, pointKey(place.coordinates)]) : '';
        const previous = key && seen.get(key);
        if (!previous)
        {
            kept.push(place);
            if (key) seen.set(key, place);
            continue;
        }
        merge(previous, place);
    }
    // A full-name merge can precede a country-alias merge; resolve the final
    // retained ID rather than leaving references to intermediate records.
    for (const [id, target] of remap)
    {
        let final = target;
        while (remap.has(final)) final = remap.get(final);
        remap.set(id, final);
    }
    const update = record =>
    {
        if (!record || typeof record !== 'object') return;
        if (remap.has(record.placeId)) record.placeId = remap.get(record.placeId);
        for (const field of ['date', 'fromDate', 'toDate']) if (record[field]) update(record[field]);
    };
    if (remap.size)
    {
        for (const person of people)
        {
            checkDeadline();
            update(person.birth); update(person.death);
            for (const fact of [...person.events, ...person.attributes]) update(fact);
        }
        for (const family of families)
            for (const event of family.events) { checkDeadline(); update(event); }
        for (const note of notes)
        {
            checkDeadline();
            note.linkedPlaceIds = [...new Set(note.linkedPlaceIds.map(id => remap.get(id) || id))];
        }
    }
    return kept;
}

function mapGedcomImport(...args)
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Projects')) return mapGedcomImportWithDiagnosticsBody(...args);
    return appPerf.run('Projects', 'gedcomMap', () => mapGedcomImportWithDiagnosticsBody(...args));
}

// Orchestrates the mapping stages. Stages run in order, share one context and
// publish later-stage inputs onto it; each keeps the cooperative deadline checks.
function mapGedcomImportWithDiagnosticsBody(parsed, project, matches = new Map(), references = gedcomAttachmentReferences(parsed))
{
    const map = createGedcomMapContext(parsed, project, matches, references);
    gedcomMapRecords(map);
    gedcomMapFamilyLinks(map);
    gedcomMapEvidence(map);
    gedcomMapAttachments(map);
    gedcomMapUnusedNodes(map);
    return gedcomFinishMap(map);
}

// Mapper state, caches and node readers shared by every stage. Readers mark the
// nodes they consume in `used`, which the unused-node stage reports.
function createGedcomMapContext(parsed, project, matches, references)
{
    const { id: projectId } = project;
    const started = performance.now();
    let visited = 0;
    const checkDeadline = () =>
    {
        if (++visited % 128 === 0 && performance.now() - started > GEDCOM_IMPORT_LIMITS.mappingMilliseconds)
            throw new GedcomImportError('The GEDCOM file took too long to map.', null, 'projects:gedcom.errors.mappingTimeout');
    };
    const warnings = new Map();
    const used = new Set();
    const peopleByXref = new Map();
    const familiesByXref = new Map();
    const places = new Map();
    const media = new Map();
    const eventOwners = new Map();
    const notes = new Map();
    const importedAt = project.createdAt || new Date().toISOString();
    const myHeritage = parsed.exporter === 'MYHERITAGE';
    const importedRelativeDeathIds = new Set();
    const familio = parsed.exporter === 'FAMILIO';
    const conflictingPlaces = new Set();
    const placeSourceLines = new Map();
    const invalidCoordinatePlaces = new Set();
    const sourceDefinitions = new Map();
    const sources = new Map();
    const referencedSources = new Set();
    const sourceLinks = new Map();
    const onlinePhotos = new Set();
    const textCache = new WeakMap();
    const evidenceTextCache = new WeakMap();
    const reportedTextIssues = new WeakMap();
    const reportTextIssue = (node, kind) =>
    {
        const kinds = reportedTextIssues.get(node) || new Set();
        if (kinds.has(kind)) return;
        kinds.add(kind);
        reportedTextIssues.set(node, kinds);
        warn(node.tag, node.line, kind);
    };
    const readRichText = (node, escapedEvidence = false) =>
    {
        const cache = escapedEvidence === true ? evidenceTextCache : textCache;
        if (cache.has(node)) return cache.get(node);
        used.add(node);
        const parts = [node.value.replace(/^@@/, '@')];
        for (const part of node.children)
        {
            checkDeadline();
            if (!['CONT', 'CONC'].includes(part.tag)) continue;
            parts.push(part.tag === 'CONT' ? '\n' : '', part.value);
            used.add(part);
        }
        const value = parts.join('');
        const content = gedcomRichContent(escapedEvidence === true ? gedcomUnwrapEvidenceMarkup(value) : value, checkDeadline);
        if (content.simplified) reportTextIssue(node, 'text-format');
        if (content.unsafe) reportTextIssue(node, 'text-unsafe');
        cache.set(node, content);
        return content;
    };
    const readText = node =>
    {
        const content = readRichText(node);
        return gedcomPlainEvidence(content);
    };
    const readSourceText = node =>
    {
        const content = readRichText(node, true);
        return gedcomPlainEvidence(content);
    };
    const addNote = (key, content, title) =>
    {
        const { body, ops } = typeof content === 'string' ? gedcomPlainContent(content) : content;
        const note = {
            id: projectId + '-note-' + (notes.size + 1), projectId,
            title: title ?? body.trim().split(/\r?\n/, 1)[0].slice(0, 100), body,
            bodyDelta: ops ? { ops } : null, bodyFormat: ops ? 'quill-delta-v1' : '', favorite: false, archived: false, tags: [], checklist: [],
            createdAt: importedAt, updatedAt: importedAt,
            linkedPersonIds: [], linkedEventIds: [], linkedPlaceIds: [], linkedPhotoIds: [],
            linkedArchiveFileIds: [], collectionIds: [], relatedNoteIds: []
        };
        notes.set(key, note);
        return note;
    };
    const noteNormalizationMeta = new Map();
    const personalNotes = new Set();
    const importNotes = (owner, personIds, eventId, placeId, factNotes = null) =>
    {
        const imported = new Set();
        for (const link of owner.children.filter(child => child.tag === 'NOTE'))
        {
            checkDeadline();
            if (factNotes?.has(link)) continue;
            if (familio && owner.tag === 'PLAC' && !link.children.length
                && /^https?:\/\/(?:www\.)?familio\.org\/settlements\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i.test(link.value.trim()))
            {
                used.add(link);
                continue;
            }
            const pointer = /^@[^@]+@$/.test(link.value.trim());
            const source = pointer ? parsed.xrefs.get(link.value.trim()) : link;
            if (source?.tag !== 'NOTE') continue;
            used.add(link);
            let note = notes.get(source);
            if (!note)
            {
                const content = readRichText(source);
                if (!content.body.trim()) continue;
                note = addNote(source, content);
                const hasChildren = source.children.some(child => child.tag !== 'CONT' && child.tag !== 'CONC');
                const hasRichMeta = Boolean(content.ops || content.simplified || content.unsafe);
                const urlInfo = (!hasChildren && !hasRichMeta) ? gedcomWholeNoteUrl(content.body) : null;
                noteNormalizationMeta.set(note, { ineligible: hasChildren || hasRichMeta || !urlInfo, urlInfo });
            }
            if (owner.tag === 'INDI') personalNotes.add(note);
            const meta = noteNormalizationMeta.get(note);
            if (meta && (owner.tag === 'SOUR' || (pointer && link.children.length > 0)))
                meta.ineligible = true;
            for (const id of personIds)
                if (!note.linkedPersonIds.includes(id)) note.linkedPersonIds.push(id);
            if (eventId && !note.linkedEventIds.includes(eventId)) note.linkedEventIds.push(eventId);
            if (placeId && !note.linkedPlaceIds.includes(placeId)) note.linkedPlaceIds.push(placeId);
            imported.add(note);
        }
        return [...imported];
    };
    const take = (node, tag) =>
    {
        const values = node.children.filter(child => child.tag === tag);
        if (values.length > 1) throw new GedcomImportError('A GEDCOM record repeats a field that must be unique.', values[1].line);
        if (values[0]) used.add(values[0]);
        return values[0];
    };
    const read = (node, tag) => take(node, tag)?.value.trim() || '';
    const restrictionFields = node =>
    {
        const value = node ? read(node, 'RESN') : '';
        return value ? { importedRestriction: value } : {};
    };
    const gedcomWarningSample = value =>
    {
        const clean = String(value || '').replace(/\s+/g, ' ').trim();
        if (!clean || /^[a-z][a-z\d+.-]*:\/\//i.test(clean) || /^@[^@]+@$/.test(clean)) return '';
        return clean.length > 48 ? clean.slice(0, 47) + '…' : clean;
    };
    const warn = (tag, line, kind = 'skipped', sample = '') =>
    {
        const key = kind + ':' + tag;
        const entry = warnings.get(key) || { tag, kind, count: 0, lines: [], samples: [] };
        entry.count++;
        if (entry.lines.length < 3) entry.lines.push(line);
        const clean = gedcomWarningSample(sample);
        if (clean && entry.samples.length < 3 && !entry.samples.includes(clean)) entry.samples.push(clean);
        warnings.set(key, entry);
    };
    const resolve = (table, node) =>
    {
        const value = table.get(node.value.trim());
        if (!value) throw new GedcomImportError('A GEDCOM link points to a missing or incompatible record.', node.line);
        used.add(node);
        return value;
    };
    const positiveEvent = node =>
    {
        if (!node) return false;
        const marker = node.value.trim().toUpperCase();
        if (!marker || marker === 'Y') return true;
        used.add(node);
        warn(node.tag, node.line, 'skipped', node.value);
        return false;
    };
    const readCoordinate = (node, directions, validate) =>
    {
        const parsed = /^([NSEW])([0-9]+(?:\.[0-9]+)?)$/i.exec(node?.value.trim() || '');
        if (!parsed || !directions.includes(parsed[1].toUpperCase())) return null;
        const number = Number(parsed[2]) * (/[SW]/i.test(parsed[1]) ? -1 : 1);
        return validate(number) ? number : null;
    };
    const readPlace = node =>
    {
        const placeNode = take(node, 'PLAC');
        const placeText = placeNode ? readText(placeNode).trim() : '';
        if (!placeText) return { placeId: null, placeText };
        if (!places.has(placeText))
            places.set(placeText, { id: projectId + '-place-' + (places.size + 1), projectId,
                name: placeText, alternativeNames: [], coordinates: null, createdAt: importedAt, updatedAt: importedAt });
        const place = places.get(placeText);
        if (!placeSourceLines.has(place)) placeSourceLines.set(place, placeNode.line);
        const embedded = placeEmbeddedCoordinates(placeText);
        const applyPoint = (point, tag, line) =>
        {
            if (conflictingPlaces.has(place)) return;
            if (place.coordinates && (place.coordinates.lat !== point.lat || place.coordinates.lng !== point.lng))
            {
                place.coordinates = null;
                conflictingPlaces.add(place);
                warn(tag, line, 'place-coordinates-conflict', placeText);
            }
            else place.coordinates = point;
        };
        if (embedded?.coordinates) applyPoint(embedded.coordinates, 'PLAC', placeNode.line);
        else if (embedded)
        {
            invalidCoordinatePlaces.add(place);
            warn('PLAC', placeNode.line, 'place-coordinates-invalid', placeText);
        }
        const maps = placeNode.children.filter(child => child.tag === 'MAP');
        for (const map of maps)
        {
            used.add(map);
            const latitudes = map.children.filter(child => child.tag === 'LATI');
            const longitudes = map.children.filter(child => child.tag === 'LONG');
            for (const coordinate of [...latitudes, ...longitudes]) used.add(coordinate);
            const lat = readCoordinate(latitudes[0], 'NS', validLatitude);
            const lng = readCoordinate(longitudes[0], 'EW', validLongitude);
            if (latitudes.length !== 1 || longitudes.length !== 1 || lat === null || lng === null)
            {
                invalidCoordinatePlaces.add(place);
                warn('MAP', map.line, 'place-coordinates-invalid', placeText);
                continue;
            }
            applyPoint({ lat, lng }, 'MAP', map.line);
        }
        importNotes(placeNode, [], null, place.id);
        return { placeId: place.id, placeText };
    };
    const readDate = dateNode =>
    {
        const dateText = dateNode?.value.trim() || '';
        const parsedDate = dateText ? parseGedcomDate(dateText) : null;
        const date = parsedDate?.valid ? parsedDate.value : emptyGenealogyDate();
        if (dateText && !parsedDate?.valid)
        {
            date.state = 'unparsed';
            date.originalText = dateText;
            warn(dateNode.tag, dateNode.line, 'date-text', dateText);
        }
        return date;
    };
    const vital = node =>
    {
        if (!node) return { ...emptyGenealogyDate(), placeId: null, placeText: '' };
        used.add(node);
        return { ...readDate(take(node, 'DATE')), ...readPlace(node) };
    };
    return { parsed, project, matches, references, projectId, checkDeadline, warnings, used, peopleByXref,
        familiesByXref, places, media, eventOwners, notes, importedAt, myHeritage, importedRelativeDeathIds,
        familio, conflictingPlaces, placeSourceLines, invalidCoordinatePlaces, sourceDefinitions, sources,
        referencedSources, sourceLinks, onlinePhotos, readRichText, readText, readSourceText, addNote,
        noteNormalizationMeta, personalNotes, importNotes, take, read, restrictionFields, warn, resolve, positiveEvent, readPlace,
        readDate, vital };
}

// Maps INDI and FAM roots to people, names, vital events, facts and empty families.
function gedcomMapRecords(map)
{
    const {
        addNote, checkDeadline, eventOwners, familiesByXref, importNotes, importedRelativeDeathIds, myHeritage,
        notes, parsed, peopleByXref, positiveEvent, projectId, read, readDate, readPlace, readRichText, readText,
        restrictionFields, take, used, vital, warn
    } = map;
    for (const node of parsed.roots)
    {
        checkDeadline();
        if (node.tag === 'INDI')
        {
            used.add(node);
            const nameNodes = node.children.filter(child => child.tag === 'NAME');
            const name = nameNodes[0];
            const names = { first: '', last: '' };
            let formerName = '';
            if (name)
            {
                used.add(name);
                const parts = /^(.*?)\/([^/]*)\/\s*(.*)$/.exec(name.value);
                names.first = read(name, 'GIVN') || (parts?.[1] || (!parts ? name.value : '')).trim();
                names.last = read(name, 'SURN') || parts?.[2].trim() || '';
                names.prefix = read(name, 'NPFX');
                names.suffix = read(name, 'NSFX') || parts?.[3].trim() || '';
                const maiden = nameNodes.slice(1).filter(candidate =>
                    candidate.children.some(child => child.tag === 'TYPE' && ['birth', 'maiden'].includes(child.value.trim().toLowerCase())));
                if (maiden.length === 1)
                {
                    const surname = take(maiden[0], 'SURN')?.value.trim() || /\/([^/]*)\//.exec(maiden[0].value)?.[1].trim();
                    if (surname)
                    {
                        names.maiden = surname;
                        used.add(maiden[0]);
                        take(maiden[0], 'TYPE');
                    }
                }
            }
            if (name)
            {
                const marriedNodes = name.children.filter(child => child.tag === '_MARNM');
                for (const marriedNode of marriedNodes) used.add(marriedNode);
                const surnameKey = value => value.normalize('NFC').toLowerCase();
                const distinct = new Map();
                for (const marriedNode of marriedNodes)
                {
                    const value = marriedNode.value.trim();
                    if (!value) continue;
                    const key = surnameKey(value);
                    if (!distinct.has(key)) distinct.set(key, { node: marriedNode, value });
                }
                if (distinct.size > 1)
                {
                    for (const entry of distinct.values())
                        warn('_MARNM', entry.node.line, 'name-conflict', entry.value);
                }
                else if (distinct.size === 1)
                {
                    const { node: marriedNode, value: married } = distinct.values().next().value;
                    if (surnameKey(married) !== surnameKey(names.last))
                    {
                        if (names.last && names.maiden && surnameKey(names.maiden) !== surnameKey(names.last))
                        {
                            // The explicit maiden name occupies its own field.
                            // Preserve the displaced recorded name as an alias,
                            // not a guessed surname history or a skipped value.
                            formerName = formatPersonFullName({ names });
                        }
                        if (names.last && !names.maiden) names.maiden = names.last;
                        names.last = married;
                    }
                }
            }
            const sex = take(node, 'SEX');
            const gender = sex?.value.trim() === 'M' ? 'male' : sex?.value.trim() === 'F' ? 'female' : 'unknown';
            if (sex && !['M', 'F', 'U', ''].includes(sex.value.trim())) warn('SEX', sex.line, 'skipped', sex.value);
            const birth = take(node, 'BIRT');
            const death = take(node, 'DEAT');
            const deceased = positiveEvent(death);
            const hasBirth = positiveEvent(birth);
            const record = {
                id: projectId + '-person-' + (peopleByXref.size + 1), projectId, names, gender,
                livingStatus: deceased ? 'Deceased' : 'Living',
                birth: vital(hasBirth ? birth : null), death: vital(deceased ? death : null),
                ...restrictionFields(node), profile: {}, events: [], attributes: [], notes: [], citations: [], mediaIds: []
            };
            Object.assign(record.birth, restrictionFields(birth));
            Object.assign(record.death, restrictionFields(death));
            const aliasTags = myHeritage ? ['NICK', '_FORMERNAME', '_AKA'] : ['NICK'];
            const aliases = nameNodes.flatMap(candidate => candidate.children.filter(child => aliasTags.includes(child.tag)))
                .map(alias => readText(alias).trim()).filter(Boolean);
            if (formerName && !aliases.some(alias => alias.normalize('NFC').toLowerCase() === formerName.normalize('NFC').toLowerCase()))
                aliases.push(formerName);
            if (aliases.length) record.profile.alternativeNames = [...new Set(aliases)].join('; ');
            importNotes(node, [record.id]);
            for (const description of node.children.filter(child => child.tag === 'DSCR'))
            {
                const content = readRichText(description);
                if (!content.body.trim()) continue;
                addNote(description, content, gedcomText('defaults.physicalDescription')).linkedPersonIds.push(record.id);
            }
            if (hasBirth)
            {
                eventOwners.set(birth, 'event-' + record.id + '-birth');
                importNotes(birth, [record.id], eventOwners.get(birth));
            }
            if (deceased)
            {
                const cause = read(death, 'CAUS');
                if (cause) record.death.cause = cause;
                eventOwners.set(death, 'event-' + record.id + '-death');
                importNotes(death, [record.id], eventOwners.get(death));
            }
            for (const event of node.children.filter(child => child.tag === 'BAPM'))
            {
                if (!positiveEvent(event)) continue;
                const { placeId, placeText, ...date } = vital(event);
                record.events.push({ id: record.id + '-event-' + (record.events.length + 1),
                    gedcomTag: event.tag, date, placeId, placeText, ...restrictionFields(event) });
                eventOwners.set(event, 'event-' + record.events.at(-1).id);
                importNotes(event, [record.id], eventOwners.get(event));
            }
            let primaryBurialRecorded = false;
            for (const event of node.children.filter(child => child.tag === 'BURI'))
            {
                if (!positiveEvent(event)) continue;
                const { placeId, placeText, ...date } = vital(event);
                if (!primaryBurialRecorded)
                {
                    primaryBurialRecorded = true;
                    const eventId = record.id + '-event-' + (record.events.length + 1);
                    record.events.push({ id: eventId, gedcomTag: 'BURI', date, placeId, placeText,
                        ...restrictionFields(event) });
                    eventOwners.set(event, 'event-' + eventId);
                    importNotes(event, [record.id], eventOwners.get(event));
                    if (!death) record.livingStatus = 'Deceased';
                    continue;
                }
                const attributeId = record.id + '-attribute-' + (record.attributes.length + 1);
                const attribute = { id: attributeId, tag: 'FACT', type: 'Burial', value: '',
                    placeId, placeText, date, ...restrictionFields(event) };
                record.attributes.push(attribute);
                eventOwners.set(event, 'event-' + attributeId);
                importNotes(event, [record.id], eventOwners.get(event));
            }
            for (const fact of node.children.filter(child => ['EDUC', 'OCCU', 'RELI', 'EVEN', 'GRAD', 'NATI', 'TITL', 'NCHI', 'CHR'].includes(child.tag)))
            {
                const value = fact.value.trim();
                if (fact.tag === 'CHR' && !positiveEvent(fact)) continue;
                if (fact.tag === 'NCHI' && !/^\d+$/.test(value)) continue;
                const generatedType = { GRAD: 'graduation', CHR: 'christening', NATI: 'nationalOrigin', TITL: 'title', NCHI: 'recordedChildCount' }[fact.tag];
                const type = fact.tag === 'EVEN' ? read(fact, 'TYPE')
                    : generatedType ? gedcomText(`defaults.factTypes.${generatedType}`) : '';
                const dateNode = take(fact, 'DATE');
                const place = readPlace(fact);
                if (!value && !type && !dateNode && !place.placeId && !fact.children.some(child => child.tag === 'NOTE')) continue;
                used.add(fact);
                const tag = ['EDUC', 'OCCU', 'RELI'].includes(fact.tag) ? fact.tag : 'FACT';
                const id = record.id + '-attribute-' + (record.attributes.length + 1);
                const ranged = ['EDUC', 'OCCU'].includes(tag);
                const period = ranged && dateNode ? parseGedcomPeriod(dateNode.value.trim()) : null;
                const date = dateNode && !period ? readDate(dateNode) : null;
                const dateFields = period || (date ? (ranged ? { fromDate: date } : { date }) : {});
                const attribute = { id, tag, value: value.toUpperCase() === 'Y' && tag === 'FACT' ? '' : value,
                    ...place, ...dateFields, ...restrictionFields(fact) };
                if (tag === 'FACT')
                {
                    if (myHeritage && fact.tag === 'EVEN' && /^Death of .+$/i.test(type))
                    {
                        attribute.type = type;
                        importedRelativeDeathIds.add(id);
                    }
                    else attribute.type = type || gedcomText('defaults.factTypes.otherEvent');
                }
                record.attributes.push(attribute);
                if (tag !== 'RELI') eventOwners.set(fact, 'event-' + id);
                const representedNotes = new Set();
                const noteBody = fact.children.filter(child => child.tag === 'NOTE' && !/^@[^@]+@$/.test(child.value.trim()))
                    .map(note =>
                    {
                        const content = readRichText(note);
                        const body = gedcomPlainEvidence(content);
                        if (['EDUC', 'OCCU', 'EVEN'].includes(fact.tag) && body.trim()
                            && !note.xref && !content.ops && !content.simplified && !content.unsafe
                            && note.children.every(part => ['CONT', 'CONC'].includes(part.tag)
                                && !part.xref && !part.children.length))
                            representedNotes.add(note);
                        return body;
                    }).filter(value => value.trim()).join('\n');
                if (noteBody) attribute.notes = noteBody;
                importNotes(fact, [record.id], eventOwners.get(fact), null, representedNotes);
            }
            peopleByXref.set(node.xref, record);
        }
        else if (node.tag === 'FAM')
        {
            if (myHeritage && !node.children.length)
            {
                used.add(node);
                continue;
            }
            used.add(node);
            familiesByXref.set(node.xref, { id: projectId + '-family-' + (familiesByXref.size + 1),
                projectId, type: 'family', gedcomXref: node.xref, partnerAId: '', partnerBId: '', ...restrictionFields(node),
                childIds: [], parentChildTypes: {}, events: [], attributes: [], notes: [], citations: [], mediaIds: [],
                relationshipType: 'Unknown relationship', relationshipStatus: 'unknown' });
        }
    }
}

// Links partners and children, and records parentage qualifiers and family events.
function gedcomMapFamilyLinks(map)
{
    const {
        addNote, checkDeadline, eventOwners, familiesByXref, importNotes, parsed, peopleByXref, positiveEvent,
        read, readPlace, readRichText, resolve, restrictionFields, take, used, vital, warn
    } = map;
    const familyChildQualifiers = [];
    for (const [xref, family] of familiesByXref)
    {
        checkDeadline();
        const node = parsed.xrefs.get(xref);
        for (const [tag, field, hint] of [['HUSB', 'partnerAId', 'partnerARoleHint'], ['WIFE', 'partnerBId', 'partnerBRoleHint']])
        {
            const member = take(node, tag);
            if (!member) continue;
            family[field] = resolve(peopleByXref, member).id;
            family[hint] = tag;
        }
        for (const child of node.children.filter(item => item.tag === 'CHIL'))
        {
            const id = resolve(peopleByXref, child).id;
            if (family.childIds.includes(id)) throw new GedcomImportError('A family contains a duplicate child link.', child.line);
            family.childIds.push(id);
            for (const qualifier of child.children.filter(item => item.tag === '_FREL' || item.tag === '_MREL'))
                familyChildQualifiers.push({ family, childId: id, qualifier });
        }
        for (const event of node.children.filter(item => ['MARR', 'DIV', 'ANUL', 'ENGA', 'EVEN', 'NCHI'].includes(item.tag)))
        {
            const recordedCount = event.tag === 'NCHI';
            if (recordedCount && !/^\d+$/.test(event.value.trim())) continue;
            if (!recordedCount && event.tag !== 'EVEN' && !positiveEvent(event)) continue;
            const { placeId, placeText, ...date } = vital(event);
            const type = read(event, 'TYPE');
            const eventType = ({ MARR: 'Marriage', DIV: 'Divorce', ANUL: 'Annulment', ENGA: 'Engagement',
                NCHI: 'Recorded child count' })[event.tag] || type || 'Other event';
            family.events.push({ id: family.id + '-event-' + (family.events.length + 1), gedcomTag: event.tag,
                eventType, date, placeId, placeText, typeLabel: type, ...restrictionFields(event),
                ...(recordedCount ? { description: event.value.trim() } : {}) });
            const partnerIds = [family.partnerAId, family.partnerBId].filter(Boolean);
            if (partnerIds.length === 2) eventOwners.set(event, 'event-' + family.id + '-' + family.events.at(-1).id);
            if (partnerIds.length)
                importNotes(event, partnerIds, partnerIds.length === 2
                    ? 'event-' + family.id + '-' + family.events.at(-1).id : null);
        }
        if (family.events.some(event => event.gedcomTag === 'ANUL'))
        {
            family.relationshipType = 'Annulled';
            family.relationshipStatus = 'annulled';
        }
        else if (family.events.some(event => event.gedcomTag === 'DIV'))
        {
            family.relationshipType = 'Divorced';
            family.relationshipStatus = 'divorced';
        }
        else if (family.events.some(event => event.gedcomTag === 'MARR'))
        {
            family.relationshipType = 'Married';
            family.relationshipStatus = 'active';
        }
        else if (family.events.some(event => event.gedcomTag === 'ENGA'))
        {
            family.relationshipType = 'Engaged';
            family.relationshipStatus = 'active';
        }
    }

    const familyNoteEvents = new Map([
        ['MARB', 'marriageBanns'], ['MARC', 'marriageContract'],
        ['MARL', 'marriageLicense'], ['MARS', 'marriageSettlement'], ['DIVF', 'divorceFiling'],
        ['CENS', 'census']
    ]);
    const parentageTypes = new Map([
        ['natural', 'Biological'], ['birth', 'Biological'], ['biological', 'Biological'],
        ['adopted', 'Adoptive'], ['adoptive', 'Adoptive'], ['foster', 'Foster'],
        ['step', 'Step'], ['guardian', 'Guardian']
    ]);
    const pairEvidence = new Map();
    const recordPairEvidence = (family, parentId, childId, type, meta) =>
    {
        const pairKey = family.id + '|' + parentId + '|' + childId;
        let byType = pairEvidence.get(pairKey);
        if (!byType)
        {
            byType = new Map();
            pairEvidence.set(pairKey, byType);
        }
        if (!byType.has(type)) byType.set(type, meta);
    };
    const ambiguousParentage = new Set();
    const ambiguousParentagePairs = new Set();
    const suppressBiologicalDefault = new Set();
    const seenFamilyLinks = new Map();
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        const seen = new Set();
        seenFamilyLinks.set(person.id, seen);
        const personNode = parsed.xrefs.get(xref);
        for (const link of personNode.children.filter(item => item.tag === 'FAMS'))
        {
            const family = resolve(familiesByXref, link);
            const key = link.tag + family.id;
            if (seen.has(key)) throw new GedcomImportError('A person repeats a GEDCOM family link.', link.line);
            seen.add(key);
            if ([family.partnerAId, family.partnerBId].includes(person.id)) continue;
            if (!family.partnerAId) family.partnerAId = person.id;
            else if (!family.partnerBId) family.partnerBId = person.id;
            else throw new GedcomImportError('GEDCOM partner claims disagree about a family.', link.line);
        }
    }
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        const seen = seenFamilyLinks.get(person.id);
        const personNode = parsed.xrefs.get(xref);
        const adoptions = new Set(personNode.children.filter(node => node.tag === 'ADOP')
            .flatMap(node => node.children.filter(child => child.tag === 'FAMC').map(child => child.value.trim())));
        for (const link of personNode.children.filter(item => item.tag === 'FAMC'))
        {
            const family = resolve(familiesByXref, link);
            const key = link.tag + family.id;
            if (seen.has(key)) throw new GedcomImportError('A person repeats a GEDCOM family link.', link.line);
            seen.add(key);
            const status = take(link, 'STAT');
            if (status && status.value.trim().toLowerCase() !== 'proven')
            {
                if (status.value.trim().toLowerCase() === 'disproven' && family.childIds.includes(person.id))
                    throw new GedcomImportError('GEDCOM child claims disagree about a family.', status.line);
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('STAT', status.line, 'skipped', status.value);
                continue;
            }
            if (!family.childIds.includes(person.id)) family.childIds.push(person.id);
            const pedigree = take(link, 'PEDI');
            const type = new Map([['birth', 'Biological'], ['adopted', 'Adoptive'], ['foster', 'Foster']])
                .get(pedigree?.value.trim().toLowerCase());
            if (type && !(type === 'Adoptive' && adoptions.has(link.value.trim())))
            {
                for (const parentId of [family.partnerAId, family.partnerBId].filter(Boolean))
                    recordPairEvidence(family, parentId, person.id, type, { tag: 'PEDI', line: pedigree.line, value: pedigree.value });
            }
            else if (type === 'Adoptive' && adoptions.has(link.value.trim()))
            {
                suppressBiologicalDefault.add(family.id + '|' + person.id);
            }
            else if (pedigree?.value.trim())
            {
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('PEDI', pedigree.line, 'skipped', pedigree.value);
            }
        }
    }
    for (const [xref, person] of peopleByXref)
    {
        checkDeadline();
        for (const event of parsed.xrefs.get(xref).children.filter(node => node.tag === 'ADOP'))
        {
            const link = event.children.find(node => node.tag === 'FAMC');
            const role = link?.children.find(node => node.tag === 'ADOP');
            const choice = role?.value.trim().toUpperCase();
            if (!role || !['HUSB', 'WIFE', 'BOTH'].includes(choice))
            {
                const family = familiesByXref.get(link?.value.trim());
                if (family) ambiguousParentage.add(family.id + '|' + person.id);
                continue;
            }
            const family = resolve(familiesByXref, link);
            const parents = [
                ['HUSB', family.partnerAId, family.partnerARoleHint],
                ['WIFE', family.partnerBId, family.partnerBRoleHint]
            ].filter(([tag, id, hint]) => id && (choice === 'BOTH' || (choice === tag && hint === tag)));
            if (!parents.length || (choice === 'BOTH' && parents.length !== 2))
            {
                ambiguousParentage.add(family.id + '|' + person.id);
                warn('FAMC', link.line);
                continue;
            }
            used.add(event);
            used.add(role);
            if (!family.childIds.includes(person.id)) family.childIds.push(person.id);
            for (const [, id] of parents)
                recordPairEvidence(family, id, person.id, 'Adoptive', { tag: 'ADOP', line: role.line, value: role.value });
        }
    }
    for (const { family, childId, qualifier } of familyChildQualifiers)
    {
        checkDeadline();
        used.add(qualifier);
        const roleTag = qualifier.tag === '_FREL' ? 'HUSB' : 'WIFE';
        const targetParentId = roleTag === 'HUSB'
            ? (family.partnerARoleHint === 'HUSB' ? family.partnerAId : '')
            : (family.partnerBRoleHint === 'WIFE' ? family.partnerBId : '');
        const rawValue = qualifier.value.trim();
        const type = parentageTypes.get(rawValue.toLowerCase());
        if (!targetParentId || !type)
        {
            warn(qualifier.tag, qualifier.line, 'skipped', qualifier.value);
            if (targetParentId) ambiguousParentagePairs.add(family.id + '|' + targetParentId + '|' + childId);
            else if (family.partnerAId || family.partnerBId)
            {
                const oppositeExplicitOnly = roleTag === 'HUSB'
                    ? (!family.partnerAId && family.partnerBRoleHint === 'WIFE')
                    : (!family.partnerBId && family.partnerARoleHint === 'HUSB');
                if (!oppositeExplicitOnly) ambiguousParentage.add(family.id + '|' + childId);
            }
            continue;
        }
        recordPairEvidence(family, targetParentId, childId, type, { tag: qualifier.tag, line: qualifier.line, value: qualifier.value });
    }

    for (const [xref, family] of familiesByXref)
    {
        const parents = [family.partnerAId, family.partnerBId].filter(Boolean);
        const familyNode = parsed.xrefs.get(xref);
        importNotes(familyNode, parents);
        for (const event of familyNode.children.filter(child => familyNoteEvents.has(child.tag)))
        {
            checkDeadline();
            if (!positiveEvent(event)) continue;
            used.add(event);
            const title = gedcomText(`defaults.familyNotes.${familyNoteEvents.get(event.tag)}`);
            const date = read(event, 'DATE');
            const { placeId, placeText } = readPlace(event);
            const type = read(event, 'TYPE');
            const details = event.children.filter(child => child.tag === 'NOTE' && !/^@[^@]+@$/.test(child.value.trim()))
                .map(readRichText);
            const initialContent = gedcomJoinContent([type, date, placeText, ...details]);
            const referencedDetails = [];
            for (const pointer of event.children.filter(child => child.tag === 'NOTE' && /^@[^@]+@$/.test(child.value.trim())))
            {
                const target = parsed.xrefs.get(pointer.value.trim());
                if (target?.tag !== 'NOTE') continue;
                used.add(pointer);
                referencedDetails.push(readRichText(target));
            }
            const content = gedcomJoinContent([initialContent.body ? initialContent : title, ...referencedDetails]);
            const note = addNote(event, content, title);
            Object.assign(note, restrictionFields(event));
            note.linkedPersonIds = parents;
            if (placeId) note.linkedPlaceIds.push(placeId);
        }
        for (const childId of family.childIds)
        {
            checkDeadline();
            if (ambiguousParentage.has(family.id + '|' + childId)) continue;
            for (const parentId of parents)
            {
                const pairKey = family.id + '|' + parentId + '|' + childId;
                if (ambiguousParentagePairs.has(pairKey)) continue;
                const evidence = pairEvidence.get(pairKey);
                if (!evidence)
                {
                    if (!suppressBiologicalDefault.has(family.id + '|' + childId))
                        family.parentChildTypes[parentId + '|' + childId] = 'Biological';
                    continue;
                }
                if (evidence.size > 1)
                {
                    const conflicting = [...evidence.values()].find(meta => ['_FREL', '_MREL'].includes(meta.tag))
                        || evidence.values().next().value;
                    warn(conflicting.tag, conflicting.line, 'skipped', conflicting.value);
                    continue;
                }
                family.parentChildTypes[parentId + '|' + childId] = evidence.keys().next().value;
            }
        }
    }
}

// Maps source records, citations and web links to sources and source links.
function gedcomMapEvidence(map)
{
    const {
        checkDeadline, eventOwners, familiesByXref, importNotes, importedAt, myHeritage, notes, parsed,
        peopleByXref, projectId, read, readRichText, readSourceText, referencedSources, sourceDefinitions,
        sourceLinks, sources, take, used, warn
    } = map;
    const sourceDetail = (labelKey, value) => value ? gedcomText(`defaults.sourceDetails.${labelKey}`, { value }) : '';
    const isValidWholeWww = (content, plainValue) =>
    {
        if (!plainValue) return false;
        const inspected = gedcomInspectCitationUrls([content]);
        return Boolean(!inspected.ambiguous && inspected.url && inspected.url === plainValue);
    };
    const webLinkDetails = new Map();
    for (const node of parsed.roots)
    {
        checkDeadline();
        if (node.tag !== 'SOUR' || !node.xref) continue;
        used.add(node);
        const titleNode = take(node, 'TITL');
        const title = (titleNode && readSourceText(titleNode).trim()) || gedcomText('defaults.untitledSource');
        const authorNode = take(node, 'AUTH');
        const author = authorNode ? readSourceText(authorNode).trim() : '';
        const classification = myHeritage ? read(node, '_TYPE') : '';
        const medium = myHeritage ? read(node, '_MEDI') : '';
        const publicationNode = take(node, 'PUBL');
        const publication = publicationNode ? readSourceText(publicationNode).trim() : '';
        const text = node.children.filter(child => child.tag === 'TEXT').map(readSourceText);
        const definitionUrls = [];
        let hasInvalidDefWww = false;
        const collectDefWww = www =>
        {
            const content = readRichText(www, true);
            definitionUrls.push(content);
            const value = gedcomPlainEvidence(content).trim();
            if (value && !isValidWholeWww(content, value)) hasInvalidDefWww = true;
        };
        for (const www of node.children.filter(child => child.tag === 'WWW')) collectDefWww(www);
        for (const data of node.children.filter(child => child.tag === 'DATA'))
        {
            const wwwNodes = data.children.filter(child => child.tag === 'WWW');
            if (!wwwNodes.length) continue;
            used.add(data);
            for (const www of wwwNodes) collectDefWww(www);
        }
        const definitionUrl = hasInvalidDefWww ? '' : gedcomCitationUrl(definitionUrls);
        const extraUrlNotes = !definitionUrl && definitionUrls.length
            ? definitionUrls.map(content => gedcomPlainEvidence(content).trim()).filter(Boolean) : [];
        const category = ['Collection', 'Discovery', 'Smart Matching'].includes(classification) || definitionUrl ? 'online'
            : publication ? 'publication' : '';
        sourceDefinitions.set(node.xref, { record: {
            projectId, title, category,
            providedBy: author, reference: publication, url: definitionUrl, placeId: null, accessedDate: '',
            notes: [...text, ...extraUrlNotes, sourceDetail('classification', classification),
                sourceDetail('medium', medium)].filter(Boolean).join('\n\n'),
            favorite: false, createdAt: importedAt, updatedAt: importedAt
        }, urlContents: definitionUrls, notes: importNotes(node, []) });
    }

    const linkSource = (sourceId, targetType, targetId) =>
    {
        const key = [sourceId, targetType, targetId].join(':');
        if (sourceLinks.has(key)) return;
        sourceLinks.set(key, { id: projectId + '-source-link-' + (sourceLinks.size + 1),
            projectId, sourceId, targetType, targetId });
    };
    function materializeSource(xref, identity = null, details = [], url = '', allowDefinitionFallback = true)
    {
        const definition = sourceDefinitions.get(xref);
        const key = JSON.stringify([xref, identity]);
        if (sources.has(key)) return sources.get(key);
        const finalUrl = url || (allowDefinitionFallback ? definition.record.url : '') || '';
        const category = definition.record.category || (finalUrl ? 'online' : '');
        const record = {
            ...definition.record,
            id: projectId + '-source-' + (sources.size + 1),
            category,
            url: finalUrl,
            notes: [definition.record.notes, ...details].filter(value => value.trim()).join('\n\n')
        };
        sources.set(key, record);
        for (const note of definition.notes) linkSource(record.id, 'note', note.id);
        return record;
    }

    function importCitations(node, personIds, eventIds = [])
    {
        checkDeadline();
        for (const citation of node.children.filter(child => child.tag === 'SOUR'))
        {
            checkDeadline();
            const xref = citation.value.trim();
            if (!sourceDefinitions.has(xref)) continue;
            used.add(citation);
            referencedSources.add(xref);
            const targets = new Set(eventIds);
            const details = [];
            const urlContents = [];
            const extraUrlNotes = [];
            let hasWwwEvidence = false;
            let hasInvalidWww = false;
            const evidence = (field, label = '', locator = false) =>
            {
                if (!field) return;
                const content = readRichText(field, true);
                const value = gedcomPlainEvidence(content).trim();
                if (value) details.push(label ? sourceDetail(label, value) : value);
                if (locator) urlContents.push(content);
            };
            const collectWww = container =>
            {
                for (const www of container.children.filter(child => child.tag === 'WWW'))
                {
                    const content = readRichText(www, true);
                    urlContents.push(content);
                    const value = gedcomPlainEvidence(content).trim();
                    if (value)
                    {
                        hasWwwEvidence = true;
                        extraUrlNotes.push(value);
                        if (!isValidWholeWww(content, value)) hasInvalidWww = true;
                    }
                }
            };
            evidence(take(citation, 'PAGE'), 'page', true);
            for (const context of citation.children.filter(child => child.tag === 'EVEN'))
            {
                evidence(context, 'citedEvent');
                evidence(take(context, 'ROLE'), 'role');
                if (node.tag !== 'INDI' && node.tag !== 'FAM') continue;
                const tags = context.value.trim().toUpperCase().split(/\s*,\s*/);
                const candidates = node.children.filter(child => tags.includes(child.tag) && eventOwners.has(child));
                if (candidates.length === 1) targets.add(eventOwners.get(candidates[0]));
            }
            for (const data of citation.children.filter(child => child.tag === 'DATA'))
            {
                used.add(data);
                evidence(take(data, 'DATE'), 'citationDate');
                for (const text of data.children.filter(child => child.tag === 'TEXT')) evidence(text, '', true);
                collectWww(data);
            }
            for (const text of citation.children.filter(child => child.tag === 'TEXT')) evidence(text, '', true);
            collectWww(citation);
            // Keep the exporter's literal quality value as evidence, not a
            // conclusion about whether the fact is true.
            evidence(take(citation, 'QUAY'), 'quality');
            const researchNotes = importNotes(citation, personIds);
            for (const note of researchNotes)
                for (const id of targets)
                    if (!note.linkedEventIds.includes(id)) note.linkedEventIds.push(id);
            const citationUrlInfo = gedcomInspectCitationUrls(urlContents);
            const hasCitationUrlEvidence = citationUrlInfo.hasUrlEvidence || hasWwwEvidence;
            const definition = sourceDefinitions.get(xref);
            const allowDefinitionFallback = !hasCitationUrlEvidence;
            const resolvedUrl = hasCitationUrlEvidence && !hasInvalidWww ? citationUrlInfo.url : '';
            if (hasCitationUrlEvidence && !resolvedUrl)
            {
                for (const item of extraUrlNotes)
                    if (!details.includes(item)) details.push(item);
                const defUrl = definition.record.url;
                if (defUrl && !definition.record.notes.includes(defUrl) && !details.some(item => item.includes(defUrl)))
                    details.push(defUrl);
            }
            const detailed = Boolean(details.length || researchNotes.length || hasCitationUrlEvidence);
            const identity = detailed ? gedcomCitationIdentity(citation, checkDeadline) : null;
            const source = materializeSource(xref, identity, details, resolvedUrl, allowDefinitionFallback);
            for (const id of personIds) linkSource(source.id, 'person', id);
            for (const id of targets) linkSource(source.id, 'event', id);
            for (const note of researchNotes) linkSource(source.id, 'note', note.id);
            if (!personIds.length && !targets.size)
                warn('SOUR', citation.line, 'citation-target');
        }
        for (const child of node.children)
            if (eventOwners.has(child)) importCitations(child, personIds, [eventOwners.get(child)]);
    }
    function importWebLinks(node, personIds, eventIds = [])
    {
        checkDeadline();
        for (const wlnk of node.children.filter(child => child.tag === '_WLNK'))
        {
            checkDeadline();
            const titles = wlnk.children.filter(child => child.tag === 'TITL');
            const titleValues = titles.map(item => readSourceText(item).trim()).filter(Boolean);
            const distinctTitles = [...new Set(titleValues)];
            const inlineNoteTexts = [];
            const urlInfos = [];
            let invalidUrl = false;
            const inspectUrlCandidate = content =>
            {
                const trimmed = gedcomPlainEvidence(content).trim();
                if (!trimmed) return false;
                const info = gedcomWholeNoteUrl(trimmed);
                if (!info) { invalidUrl = true; return false; }
                urlInfos.push(info);
                return true;
            };
            const directValue = wlnk.value.trim();
            if (directValue && !inspectUrlCandidate(gedcomPlainContent(directValue))) invalidUrl = true;
            for (const item of wlnk.children.filter(child => ['WWW', 'URL'].includes(child.tag)))
                inspectUrlCandidate(readRichText(item, true));
            const plainUrlNotes = new Set();
            for (const noteNode of wlnk.children.filter(child => child.tag === 'NOTE'))
            {
                if (/^@[^@]+@$/.test(noteNode.value.trim()) || noteNode.xref) continue;
                const hasExtraChildren = noteNode.children.some(child => !['CONT', 'CONC'].includes(child.tag));
                if (hasExtraChildren) continue;
                const content = readRichText(noteNode, true);
                if (content.ops || content.simplified || content.unsafe) continue;
                const trimmed = content.body.trim();
                if (!trimmed) continue;
                const info = gedcomWholeNoteUrl(trimmed);
                if (info)
                {
                    urlInfos.push(info);
                    plainUrlNotes.add(noteNode);
                }
                else inlineNoteTexts.push(trimmed);
            }
            const distinctUrls = [...new Set(urlInfos.map(info => info.url))];
            if (distinctTitles.length > 1 || invalidUrl || distinctUrls.length !== 1)
            {
                used.add(wlnk);
                for (const child of wlnk.children)
                    if (['TITL', 'WWW', 'URL'].includes(child.tag) || plainUrlNotes.has(child)) used.add(child);
                warn('_WLNK', wlnk.line, 'skipped', distinctTitles[0] || wlnk.value);
                continue;
            }
            used.add(wlnk);
            for (const child of wlnk.children)
                if (['TITL', 'WWW', 'URL'].includes(child.tag) || plainUrlNotes.has(child)) used.add(child);
            const urlInfo = urlInfos[0];
            const title = distinctTitles[0] || urlInfo.title;
            const inlinePlainNotes = new Set();
            for (const noteNode of wlnk.children.filter(child => child.tag === 'NOTE' && !plainUrlNotes.has(child)))
                if (!/^@[^@]+@$/.test(noteNode.value.trim()) && !noteNode.children.some(child => !['CONT', 'CONC'].includes(child.tag)))
                {
                    const content = readRichText(noteNode, true);
                    if (!content.ops && !content.simplified && !content.unsafe) inlinePlainNotes.add(noteNode);
                }
            const linkedNotes = importNotes(wlnk, personIds, null, null, new Set([...plainUrlNotes, ...inlinePlainNotes]));
            const extraNotes = inlineNoteTexts.join('\n\n');
            const sourceKey = 'wlnk:' + JSON.stringify([title, urlInfo.url, extraNotes]);
            let source = webLinkDetails.get(sourceKey);
            if (!source)
            {
                source = {
                    id: projectId + '-source-' + (sources.size + 1),
                    projectId,
                    title,
                    category: 'online',
                    providedBy: '',
                    reference: '',
                    url: urlInfo.url,
                    placeId: null,
                    accessedDate: '',
                    notes: extraNotes,
                    favorite: false,
                    createdAt: importedAt,
                    updatedAt: importedAt
                };
                webLinkDetails.set(sourceKey, source);
                sources.set(sourceKey, source);
            }
            for (const id of personIds) linkSource(source.id, 'person', id);
            for (const id of eventIds) linkSource(source.id, 'event', id);
            for (const note of linkedNotes)
            {
                for (const id of eventIds)
                    if (!note.linkedEventIds.includes(id)) note.linkedEventIds.push(id);
                linkSource(source.id, 'note', note.id);
            }
            if (!personIds.length && !eventIds.length)
                warn('_WLNK', wlnk.line, 'citation-target');
        }
        for (const child of node.children)
            if (eventOwners.has(child)) importWebLinks(child, personIds, [eventOwners.get(child)]);
    }
    for (const [xref, person] of peopleByXref)
    {
        const personNode = parsed.xrefs.get(xref);
        importCitations(personNode, [person.id]);
        importWebLinks(personNode, [person.id]);
    }
    for (const xref of familiesByXref.keys())
    {
        // Canonical Source links have no family target. Preserve the evidence,
        // resolve explicitly identified family events, and disclose unmatched
        // family citations rather than assigning them to every family member.
        const familyNode = parsed.xrefs.get(xref);
        importCitations(familyNode, []);
        importWebLinks(familyNode, []);
    }
    for (const xref of sourceDefinitions.keys())
    {
        checkDeadline();
        if (!referencedSources.has(xref)) materializeSource(xref);
    }
    Object.assign(map, { linkSource });
}

// Maps matched attachments to photos, archive files, portrait regions and primary photos.
function gedcomMapAttachments(map)
{
    const {
        checkDeadline, eventOwners, importedAt, matches, media, myHeritage, peopleByXref, projectId, readDate,
        references, used
    } = map;
    const archiveFiles = [];
    const attachmentAssets = new Map();
    const primaryPhotos = new Map();
    const regionPrimaryPhotos = new Map();
    const mediaIdByRefKey = new Map();
    const attachmentReport = [];
    const byFile = new Map();
    const readyFiles = gedcomReadyFilesMap(matches);
    const consolidations = myHeritage ? gedcomPhotoConsolidations(references) : new Map();
    const provenCutoutParents = myHeritage ? gedcomProvenMyHeritageCutoutParents(references) : new Map();
    const consolidated = [];
    const addPrimary = (map, person, id) =>
    {
        if (!person) return;
        const candidates = map.get(person) || new Set();
        candidates.add(id);
        map.set(person, candidates);
    };
    for (const [key, reference] of references)
    {
        checkDeadline();
        const match = matches.get(key);
        const entry = { name: reference.value, extension: match?.extension || /\.([a-z0-9]{1,12})$/i.exec(reference.value)?.[1],
            found: match?.found ?? false, status: match?.status || 'File not selected' };
        attachmentReport.push(entry);
        const plan = consolidations.get(key) || (myHeritage ? match?.verifiedPortrait : null);
        const original = gedcomConsolidatedPhoto(plan, matches, readyFiles);
        if (original)
        {
            if (plan.recoveredPosition)
                entry.positionRecovery = { recorded: plan.positions[0], verified: plan.recoveredPosition };
            consolidated.push({ key, reference, match: original, entry, consolidated: true, plan });
            continue;
        }
        const effectiveMatch = match?.status === 'Ready to import' ? match
            : (myHeritage && match?.verifiedPortrait && match.fallback?.file && match.fallback?.photo
                ? { ...match, ...match.fallback, status: 'Ready to import' }
                : null);
        if (!effectiveMatch) continue;
        if (entry.status === 'Consolidated portrait crop') entry.status = 'Imported fallback portrait';
        const group = byFile.get(effectiveMatch.file) || [];
        group.push({ key, reference, match: effectiveMatch, entry });
        byFile.set(effectiveMatch.file, group);
    }
    for (const item of consolidated)
    {
        const group = byFile.get(item.match.file);
        if (group) group.push(item);
    }
    for (const group of byFile.values())
    {
        checkDeadline();
        const { photo, blob, file } = group[0].match;
        const links = group.flatMap(item => item.reference.links);
        const personFor = link => link.node === link.owner && link.owner.tag === 'INDI'
            ? peopleByXref.get(link.owner.xref) : null;
        const supported = link => personFor(link) || eventOwners.has(link.node);
        const supportedLinks = links.filter(supported);
        if (!supportedLinks.length)
        {
            for (const { entry } of group) entry.status = 'No supported record to link';
            continue;
        }
        const personIds = [...new Set(supportedLinks.map(link => personFor(link)?.id).filter(Boolean))];
        const eventIds = [...new Set(supportedLinks.map(link => eventOwners.get(link.node)).filter(Boolean))];
        const originalLinks = group.filter(item => !item.consolidated).flatMap(item => item.reference.links);
        const title = originalLinks.flatMap(link => [link.file, link.record])
            .flatMap(node => node.children).find(child => child.tag === 'TITL')?.value.trim();
        if (photo && !eventIds.length)
        {
            const { filename, src, mimeType, width, height, sizeBytes } = photo;
            const id = projectId + '-photo-' + (media.size + 1);
            for (const item of group)
                if (!item.consolidated && item.key) mediaIdByRefKey.set(item.key, id);
            media.set(file, { id, projectId, kind: 'photo', title: title || filename, filename, src, mimeType,
                width, height, sizeBytes, personIds, albumIds: [], placeId: null, placeText: '', caption: '',
                favorite: false, createdAt: importedAt, updatedAt: importedAt });
            const dateNodes = myHeritage ? originalLinks.flatMap(link => link.object.children.filter(child => child.tag === '_DATE')) : [];
            if (dateNodes.length && new Set(dateNodes.map(node => node.value.trim())).size === 1)
            {
                for (const node of dateNodes) used.add(node);
                media.get(file).date = readDate(dateNodes[0]);
            }
            if (myHeritage)
            {
                const regions = new Map();
                for (const link of originalLinks)
                {
                    const person = personFor(link);
                    if (!person || gedcomPhotoField(link, '_CUTOUT').toUpperCase() === 'Y') continue;
                    const position = gedcomPhotoField(link, '_POSITION');
                    if (!position) continue;
                    const region = gedcomPhotoFaceRegion(position, photo);
                    const previous = regions.get(person.id);
                    if (!regions.has(person.id)) regions.set(person.id, region);
                    else if (!region || JSON.stringify(previous) !== JSON.stringify(region)) regions.set(person.id, null);
                }
                // The raw exporter rectangle remains in the session import report.
                // A verified recovered rectangle is expressed in the staged image's
                // actual coordinate space, and applies only to its own person.
                for (const item of group)
                {
                    if (!item.consolidated || !item.plan?.recoveredPosition) continue;
                    const person = peopleByXref.get(gedcomImplicitPortraitOwner(item.reference));
                    const region = gedcomPhotoFaceRegion(item.plan.recoveredPosition, photo);
                    if (person && region) regions.set(person.id, region);
                }
                const validRegions = Object.fromEntries([...regions].filter(([, region]) => region));
                if (Object.keys(validRegions).length) media.get(file).personRegions = validRegions;
            }
            for (const link of supportedLinks)
            {
                const person = personFor(link);
                if (!person) continue;
                if (link.object.children.some(child => child.tag === '_PRIM' && child.value.trim().toUpperCase() === 'Y')
                    || (myHeritage && (gedcomPhotoField(link, '_PRIM').toUpperCase() === 'Y'
                        || gedcomPhotoField(link, '_PERSONALPHOTO').toUpperCase() === 'Y')))
                    addPrimary(primaryPhotos, person, id);
                else if (myHeritage && media.get(file).personRegions?.[person.id]
                    && gedcomPhotoField(link, '_PRIM_CUTOUT').toUpperCase() === 'Y')
                    addPrimary(regionPrimaryPhotos, person, id);
            }
        }
        else
        {
            const id = projectId + '-archive-' + (archiveFiles.length + 1);
            const extension = archiveDocumentExtension(file.name);
            const kind = photo ? 'img' : extension === 'pdf' ? 'pdf' : extension === 'csv' ? 'sheet' : 'doc';
            archiveFiles.push({ id, projectId, folderId: null, name: file.name, kind,
                type: photo ? 'Image' : extension.toUpperCase(), mimeType: photo?.mimeType || file.type, sizeBytes: file.size,
                ...(photo ? { width: photo.width, height: photo.height } : {}),
                favorite: false, description: title || '', previewUrl: photo?.src || '',
                linkedPersonIds: personIds, linkedEventIds: eventIds, linkedNoteIds: [],
                documentPlaceId: null, linkedPlaceIds: [], addedAt: importedAt, updatedAt: importedAt });
            attachmentAssets.set(id, blob || file);
        }
        for (const link of supportedLinks)
        {
            used.add(link.object);
            used.add(link.record);
            used.add(link.file);
            for (const node of [link.object, link.record, link.file])
                for (const child of node.children)
                    if (['TITL', '_PRIM'].includes(child.tag) || (myHeritage && ['_PERSONALPHOTO',
                        '_PHOTO_RIN', '_CUTOUT', '_PARENTRIN', '_PARENTPHOTO', '_POSITION', '_PRIM_CUTOUT'].includes(child.tag))) used.add(child);
        }
        for (const item of group)
        {
            const { reference, entry } = item;
            entry.status = reference.links.every(supported) ? 'Imported' : reference.links.some(supported)
                ? 'Imported with some links skipped' : 'No supported record to link';
            if (photo && !eventIds.length && item.consolidated) entry.status = 'Consolidated portrait crop';
            else if (photo && !eventIds.length && entry.status === 'Imported'
                && (gedcomIsCutout(reference) || gedcomImplicitPortraitOwner(reference)))
                entry.status = 'Imported fallback portrait';
        }
    }

    for (const [person, candidates] of regionPrimaryPhotos)
        if (!primaryPhotos.has(person)) primaryPhotos.set(person, candidates);
    const provenCutoutPairsByPerson = new Map();
    if (myHeritage)
    {
        for (const [cutoutKey, { parentKey, owners }] of provenCutoutParents)
        {
            const cutoutId = mediaIdByRefKey.get(cutoutKey);
            const parentId = mediaIdByRefKey.get(parentKey);
            if (!cutoutId || !parentId || cutoutId === parentId) continue;
            for (const ownerXref of owners)
            {
                const ownerPerson = peopleByXref.get(ownerXref);
                if (!ownerPerson) continue;
                const pairs = provenCutoutPairsByPerson.get(ownerPerson) || [];
                pairs.push({ cutoutId, parentId });
                provenCutoutPairsByPerson.set(ownerPerson, pairs);
            }
        }
    }
    for (const [person, candidates] of primaryPhotos)
    {
        if (candidates.size === 1)
        {
            person.primaryPhotoId = candidates.values().next().value;
            if (myHeritage) person.primaryPhotoCrop = null;
        }
        else if (myHeritage && candidates.size === 2)
        {
            const matching = (provenCutoutPairsByPerson.get(person) || [])
                .filter(pair => candidates.has(pair.cutoutId) && candidates.has(pair.parentId));
            if (matching.length === 1)
            {
                person.primaryPhotoId = matching[0].cutoutId;
                person.primaryPhotoCrop = null;
            }
        }
    }
    Object.assign(map, { archiveFiles, attachmentAssets, attachmentReport });
}

// Warns about unmapped nodes and tallies online and local attachment references.
function gedcomMapUnusedNodes(map)
{
    const { checkDeadline, familio, myHeritage, onlinePhotos, parsed, references, used, warn } = map;
    const localObjectNodes = new Set();
    const localFileNodes = new Set();
    for (const reference of references.values())
    {
        if (/^[a-z][a-z\d+.-]*:\/\//i.test(reference.value)) continue;
        for (const link of reference.links)
        {
            localObjectNodes.add(link.object);
            localObjectNodes.add(link.record);
            localFileNodes.add(link.file);
        }
    }
    const pushBoundedLine = (target, line) =>
    {
        if (target.lines.length < 3 && !target.lines.includes(line)) target.lines.push(line);
    };
    const seenRemoteObjects = new Set();
    const seenLocalFiles = new Set();
    const remoteBuckets = new Map();
    const onlinePhotoTags = { obje: { tag: 'OBJE', count: 0, lines: [] }, file: { tag: 'FILE', count: 0, lines: [] } };
    const localAttachmentTags = { obje: { tag: 'OBJE', count: 0, lines: [] }, file: { tag: 'FILE', count: 0, lines: [] } };

    function account(node, parent)
    {
        checkDeadline();
        if ((!parent && node.tag === 'SUBM') || node.tag === 'RESI') return;
        if (node.tag === 'OBJE')
        {
            const pointer = /^@[^@]+@$/.test(node.value.trim()) ? parsed.xrefs.get(node.value.trim()) : null;
            const record = pointer?.tag === 'OBJE' ? pointer : node;
            const fileNodes = record.children.filter(child => child.tag === 'FILE');
            const remoteFiles = fileNodes.filter(file => /^https?:\/\//i.test(file.value.trim()));
            if (remoteFiles.length && remoteFiles.length === fileNodes.length)
            {
                const recordSeen = seenRemoteObjects.has(record);
                if (node === record && recordSeen) return;
                seenRemoteObjects.add(record);
                for (const file of remoteFiles)
                {
                    const url = file.value.trim();
                    if (myHeritage) onlinePhotos.add(url);
                    if (gedcomEligibleOnlinePhotoUrl(url, parsed.exporter))
                    {
                        if (!used.has(node)) { onlinePhotoTags.obje.count++; pushBoundedLine(onlinePhotoTags.obje, node.line); }
                        if (!recordSeen && !used.has(file)) { onlinePhotoTags.file.count++; pushBoundedLine(onlinePhotoTags.file, file.line); }
                        continue;
                    }
                    const kind = gedcomRemoteMediaKind(record, file, url);
                    const bucket = remoteBuckets.get(kind) || {
                        kind, urls: new Set(), references: 0, exporter: parsed.exporter,
                        obje: { tag: 'OBJE', count: 0, lines: [] },
                        file: { tag: 'FILE', count: 0, lines: [] }
                    };
                    bucket.urls.add(url);
                    bucket.references++;
                    if (!used.has(node)) { bucket.obje.count++; pushBoundedLine(bucket.obje, node.line); }
                    if (!recordSeen && !used.has(file)) { bucket.file.count++; pushBoundedLine(bucket.file, file.line); }
                    remoteBuckets.set(kind, bucket);
                }
                return;
            }
            if (localObjectNodes.has(node) || (pointer && localObjectNodes.has(record)))
            {
                if (!used.has(node)) { localAttachmentTags.obje.count++; pushBoundedLine(localAttachmentTags.obje, node.line); }
                for (const file of fileNodes)
                {
                    if (localFileNodes.has(file) && !used.has(file) && !seenLocalFiles.has(file))
                    {
                        seenLocalFiles.add(file);
                        localAttachmentTags.file.count++;
                        pushBoundedLine(localAttachmentTags.file, file.line);
                    }
                }
                return;
            }
        }
        const technical = ['_UID', '_UPD', 'RIN', 'EMAIL', 'AGE', 'QUAY', '_FILESIZE', '_PHOTO_RIN'].includes(node.tag)
            || (familio && node.tag === '_FAMILIO_GUID' && parent?.tag === 'PLAC')
            || (node.tag === 'FORM' && ['OBJE', 'FILE'].includes(parent?.tag));
        if (!used.has(node) && !technical) warn(node.tag, node.line, 'skipped', node.value);
        for (const child of node.children) account(child, node);
    }
    for (const node of parsed.roots) account(node);
    Object.assign(map, { remoteBuckets, onlinePhotoTags, localAttachmentTags });
}

// A note written directly on a person is that person's biography (#878); several join in file order.
// A note that also belongs to another person, event, place or source stays a note.
function gedcomImportBiographies({ checkDeadline, importedAt, notes, personalNotes }, people, sourceLinkedNoteIds)
{
    const contents = new Map();
    for (const [key, note] of notes)
    {
        checkDeadline();
        if (!personalNotes.has(note) || note.linkedPersonIds.length !== 1 || note.linkedEventIds.length
            || note.linkedPlaceIds.length || sourceLinkedNoteIds.has(note.id)) continue;
        const [personId] = note.linkedPersonIds;
        if (!contents.has(personId)) contents.set(personId, []);
        contents.get(personId).push({ body: note.body, ops: note.bodyDelta?.ops || null });
        notes.delete(key);
    }
    for (const person of people)
    {
        if (!contents.has(person.id)) continue;
        const { body, ops } = gedcomJoinContent(contents.get(person.id));
        const bodyDelta = { ops: linkBiographyAddresses(ops || [{ insert: body + '\n' }]) };
        person.profile.biography = {
            body: bodyDelta.ops.map(operation => operation.insert).join('').replace(/\n$/, ''), bodyDelta, updatedAt: importedAt
        };
    }
}

// Converts URL-only notes to sources, consolidates places, adds containers and validates the draft.
function gedcomFinishMap(map)
{
    const {
        archiveFiles, attachmentAssets, attachmentReport, checkDeadline, conflictingPlaces, familiesByXref,
        importedAt, importedRelativeDeathIds, invalidCoordinatePlaces, linkSource, localAttachmentTags, matches,
        media, noteNormalizationMeta, notes, onlinePhotoTags, onlinePhotos, parsed, peopleByXref, personalNotes, placeSourceLines,
        places, project, projectId, references, remoteBuckets, sourceLinks, sources, warn, warnings
    } = map;
    const people = [...peopleByXref.values()];
    const families = [...familiesByXref.values()];
    if (!people.length) throw new GedcomImportError('The GEDCOM file contains no people.');
    const unresolvedCoordinateEvidence = new Set([...conflictingPlaces, ...invalidCoordinatePlaces]);
    const placeRecords = consolidateGedcomPlaces([...places.values()], unresolvedCoordinateEvidence, people, families, [...notes.values()], checkDeadline,
        place => warn('PLAC', placeSourceLines.get(place), 'place-coordinates-conflict', place.name));
    const sourceLinkedNoteIds = new Set([...sourceLinks.values()]
        .filter(link => link.targetType === 'note')
        .map(link => link.targetId));
    const urlOnlySources = new Map();
    const convertedNoteKeys = new Set();
    for (const [key, note] of notes)
    {
        checkDeadline();
        const meta = noteNormalizationMeta.get(note);
        if (!meta || meta.ineligible || !meta.urlInfo || sourceLinkedNoteIds.has(note.id)
            || note.bodyDelta || note.bodyFormat || note.favorite || note.archived
            || note.tags.length || note.checklist.length
            || note.linkedPhotoIds.length || note.linkedArchiveFileIds.length || note.relatedNoteIds.length
            || !(note.linkedPersonIds.length || note.linkedEventIds.length || note.linkedPlaceIds.length)) continue;
        let source = urlOnlySources.get(meta.urlInfo.url);
        if (!source)
        {
            source = {
                id: projectId + '-source-' + (sources.size + 1),
                projectId,
                title: meta.urlInfo.title,
                category: 'online',
                providedBy: '',
                reference: '',
                url: meta.urlInfo.url,
                placeId: null,
                accessedDate: '',
                notes: '',
                favorite: false,
                createdAt: importedAt,
                updatedAt: importedAt
            };
            urlOnlySources.set(meta.urlInfo.url, source);
            sources.set('url-note:' + meta.urlInfo.url, source);
        }
        for (const personId of note.linkedPersonIds) linkSource(source.id, 'person', personId);
        for (const eventId of note.linkedEventIds) linkSource(source.id, 'event', eventId);
        for (const placeId of note.linkedPlaceIds) linkSource(source.id, 'place', placeId);
        convertedNoteKeys.add(key);
    }
    for (const key of convertedNoteKeys) notes.delete(key);
    gedcomImportBiographies(map, people, sourceLinkedNoteIds);
    const records = { people, families, places: placeRecords, media: [...media.values()], notes: [...notes.values()], archiveFiles,
        sources: [...sources.values()], sourceLinks: [...sourceLinks.values()], albums: [], noteCollections: [] };
    // Create ordinary project-owned containers only for final imported records.
    // This runs on each detached draft, not on live collections or raw file
    // references, so missing files, consolidated crops and citation-only
    // evidence cannot create empty containers or accumulate memberships.
    if (records.media.length)
    {
        const album = { id: projectId + '-album-imported', projectId,
            name: gedcomText('defaults.importedCollection'), description: '', createdAt: importedAt };
        records.albums.push(album);
        for (const photo of records.media)
        {
            checkDeadline();
            photo.albumIds.push(album.id);
        }
    }
    if (records.notes.length)
    {
        const collection = { id: projectId + '-note-col-imported', projectId,
            name: gedcomText('defaults.importedCollection'), description: '' };
        records.noteCollections.push(collection);
        for (const note of records.notes)
        {
            checkDeadline();
            note.collectionIds.push(collection.id);
        }
    }
    const draft = prepareProjectDraft({ ...project, defaultPersonId: people[0].id }, records);
    if (draft.errors.length) return { errors: draft.errors };
    // prepareProjectDraft clones records; attach provenance only to the
    // validated draft objects that are actually committed.
    if (importedRelativeDeathIds.size)
        for (const person of draft.records.people)
            for (const attribute of person.attributes || [])
                if (importedRelativeDeathIds.has(attribute.id))
                    importedRelativeDeathFactTypes.set(attribute, attribute.type);
    const distinctFilesFound = new Set([...matches].filter(([, match]) => match.found)
        .map(([key, match]) => match.file || key)).size;
    let onlineFailedCount = 0;
    for (const entry of attachmentReport)
    {
        const isOnlineEntry = /^https?:\/\//i.test(entry.name);
        if (entry.status.startsWith('Imported') || entry.status === 'Consolidated portrait crop') onlinePhotos.delete(entry.name);
        else if (isOnlineEntry) onlineFailedCount++;
        if (entry.name.startsWith('https://sites-cf.mhcache.com/'))
            entry.name = new URL(entry.name).pathname.split('/').at(-1) || gedcomText('defaults.photo');
    }
    const remoteAttachments = [...remoteBuckets.values()].map(bucket => ({
        kind: bucket.kind,
        count: bucket.urls.size,
        references: bucket.references,
        exporter: bucket.exporter,
        tags: [bucket.obje, bucket.file].filter(item => item.count > 0)
    }));
    const unsupportedRemoteCount = remoteAttachments.reduce((total, item) => total + item.count, 0);
    const onlinePhotoLines = [onlinePhotoTags.obje, onlinePhotoTags.file].filter(item => item.count > 0);
    const localAttachmentLines = {
        obje: localAttachmentTags.obje,
        file: localAttachmentTags.file
    };
    return { ...draft, warnings: [...warnings.values()], attachmentReport, attachmentAssets, distinctFilesFound,
        onlinePhotoCount: onlinePhotos.size, remoteAttachments, onlinePhotoLines, localAttachmentLines,
        onlineFailedCount, unsupportedRemoteCount, exporter: parsed.exporter,
        // Transient import metadata for #491; never write to canonical Places.
        placeCoordinateReviewIds: [...unresolvedCoordinateEvidence].filter(place => !place.coordinates).map(place => place.id) };
}



function gedcomDraftMetadata(name)
{
    const now = new Date().toISOString();
    const occupied = new Set(PROJECT_OWNED_COLLECTIONS.flatMap(key => (sampleData[key] || []).map(record => record.id)));
    const base = uniqueProjectId();
    let id = base;
    let suffix = 2;
    while (sampleData.projects.some(project => project.id === id)
        || [...occupied].some(recordId => recordId.startsWith(id + '-')))
        id = base + '-ged-' + suffix++;
    return { id, name, desc: '', createdAt: now, modifiedAt: now, status: 'Local project', cover: 'paper' };
}
