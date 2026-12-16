/* The shared Sync dialog (#908) reviews place cards and note stickies beside
   people. A record's choices map a field to 'board' (copy the canvas value to
   the project) or 'tree' (copy the project value to the canvas), the same
   directions as a person's facts, and Apply writes them in the review's single
   Undo step. Records are read live; each linked one keeps the signature it had
   when the review read it, and Apply refuses a record that changed since. */

const GENEO_SYNC_STALE = 'A reviewed record changed. Refresh the review to keep your choices and compare the latest values.';

// Place cards, and stickies that are linked or could be saved as a note.
function geneoSyncRecordIds(board)
{
    return board.diagram.nodes.filter(node => node.type === 'place'
        || node.type === 'sticky' && (node.noteRef?.scope === 'project' || geneoStickyCanSaveAsNote(node))).map(node => node.id);
}

function geneoSyncRecordFrom(node, board)
{
    if (node?.type === 'place')
    {
        const resolved = resolveGeneographPlace(node, board);
        return { id: node.id, type: 'place', node, resolved, record: resolved.place, linked: resolved.linked,
            refLinked: resolved.ref?.scope === 'project', differences: resolved.differences, name: resolved.displayName };
    }
    if (node?.type === 'sticky')
    {
        const note = geneoLinkedNote(node, board);
        return { id: node.id, type: 'note', node, record: note, linked: Boolean(note), refLinked: node.noteRef?.scope === 'project',
            differences: note ? geneoNoteDifferences(node, note) : [], name: geneoNodeTitle(node) };
    }
    return null;
}

// The review's records as they are now, in canvas order.
function geneoSyncRecords(draft)
{
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    if (!board) return [];
    const nodes = new Map(board.diagram.nodes.map(node => [node.id, node]));
    return (draft.recordIds || []).map(id => geneoSyncRecordFrom(nodes.get(id), board)).filter(Boolean);
}

function geneoSyncRecordSignature(item)
{
    if (!item?.linked) return '';
    return item.type === 'place' ? geneoPlaceSyncSignature(item.resolved) : geneoNoteSyncSignature({ node: item.node, note: item.record });
}

// Reads the records again and keeps only the choices for fields that still differ.
function geneoSyncReadRecords(draft, board)
{
    draft.recordIds = geneoSyncRecordIds(board);
    draft.recordFields ||= new Map();
    draft.recordSignatures = new Map();
    for (const item of geneoSyncRecords(draft))
    {
        draft.recordSignatures.set(item.id, geneoSyncRecordSignature(item));
        const choices = draft.recordFields.get(item.id);
        if (!choices) continue;
        for (const field of [...choices.keys()]) if (!item.differences.includes(field)) choices.delete(field);
        if (!choices.size) draft.recordFields.delete(item.id);
    }
    for (const id of [...draft.recordFields.keys()]) if (!draft.recordIds.includes(id)) draft.recordFields.delete(id);
}

function geneoSyncRecordFieldLabel(item, field)
{
    return geneoText(`${item.type === 'place' ? 'placeSync' : 'noteSync'}.fields.${field}`);
}

function geneoSyncProjectLabel(item)
{
    return geneoText(item.type === 'place' ? 'placeSync.inPlaces' : 'noteSync.inNotes');
}

// A field's value on each side, as one line of text.
function geneoSyncRecordValues(item, field)
{
    const empty = value => value || geneoText('review.empty');
    if (item.type === 'place')
    {
        const place = item.record;
        const canvas = geneoPlaceShownDetails(item.resolved);
        const project = { ...geneoPlaceDetails(place), name: placeLocalizedDisplayText(place), alternativeNames: placeDisplayAlternativeNames(place) };
        return [empty(geneoPlaceFieldText(canvas, field)), empty(geneoPlaceFieldText(project, field))];
    }
    if (field === 'title') return [empty(normalizeGeneographLayerName(item.node.name)), empty(noteDisplayTitle(item.record))];
    const line = text => String(text || '').replace(/\s+/g, ' ').trim();
    return [empty(line(geneoNodeDisplayText(item.node))), empty(line(geneoLinkedNoteContent(item.record).text))];
}

function geneoSyncRecordStatus(draft, item, plan)
{
    if (plan.errors.some(error => error.recordId === item.id))
        return { key: 'conflicts', label: 'Needs resolution', icon: icon.warning };
    if (!item.linked) return { key: 'unlinked', label: item.refLinked ? 'Unavailable' : 'Not linked', icon: item.type === 'place' ? icon.mapPin : icon.note };
    const choices = draft.recordFields.get(item.id);
    if (item.differences.some(field => !choices?.has(field))) return { key: 'differences', label: 'Differences to review', icon: icon.checklist };
    if (choices?.size) return { key: 'staged', label: 'Changes selected', icon: icon.checklist };
    return { key: 'linked', label: 'No changes', icon: icon.check };
}

function geneoPlaceSyncPatches({ node, resolved }, toProject, toCanvas)
{
    const { ref, place } = resolved;
    const local = geneoPlaceDetails(ref);
    const patches = [];
    if (toCanvas.length)
    {
        const after = structuredClone(node);
        after.placeRef = { ...ref, ...geneoPlaceDetails({ ...local, ...geneoPickPlaceFields(geneoPlaceDetails(place), toCanvas) }) };
        patches.push({ key: 'board.nodes', id: node.id, before: structuredClone(node), after });
    }
    if (toProject.length)
    {
        // The same values the Places editor writes.
        const picked = geneoPickPlaceFields(local, toProject);
        const after = structuredClone(place);
        if (Object.hasOwn(picked, 'name')) after.name = picked.name;
        after.alternativeNames = normalizePlaceAlternativeNames(picked.alternativeNames || placeAlternativeNames(place), after.name);
        if (Object.hasOwn(picked, 'coordinates'))
        {
            after.coordinates = structuredClone(picked.coordinates);
            if (picked.approximateRadiusMeters === null) delete after.approximateRadiusMeters;
            else after.approximateRadiusMeters = picked.approximateRadiusMeters;
        }
        after.updatedAt = new Date().toISOString();
        patches.push({ key: 'places', id: place.id, before: structuredClone(place), after });
    }
    return patches;
}

function geneoNoteSyncPatches({ node, record: note }, toProject, toCanvas)
{
    const patches = [];
    if (toCanvas.length)
    {
        const { name, ...content } = geneoNoteStickyFields(note);
        const after = structuredClone(node);
        Object.assign(after, structuredClone({ ...(toCanvas.includes('title') ? { name } : {}), ...(toCanvas.includes('content') ? content : {}) }));
        patches.push({ key: 'board.nodes', id: node.id, before: structuredClone(node), after });
    }
    // A sticky without its own title has none to copy.
    const fields = toProject.filter(field => field !== 'title' || node.name);
    if (fields.length)
    {
        // Unformatted text stays a plain note body.
        const delta = normalizeRichTextDelta(node.textDelta);
        const bodyDelta = delta?.ops.some(op => op.attributes) ? structuredClone(delta) : null;
        const after = structuredClone(note);
        if (fields.includes('title')) after.title = node.name;
        if (fields.includes('content')) Object.assign(after, { body: String(node.text || ''), bodyDelta, bodyFormat: bodyDelta ? 'quill-delta-v1' : '' });
        after.updatedAt = new Date().toISOString();
        patches.push({ key: 'notes', id: note.id, before: structuredClone(note), after });
    }
    return patches;
}

// Adds the patches and operations of the chosen record fields to a review plan.
function stageGeneoSyncRecordPreview(previewBuild)
{
    const { draft, result } = previewBuild;
    result.recordWrites = [];
    for (const item of geneoSyncRecords(draft))
    {
        const choices = draft.recordFields?.get(item.id);
        if (!choices?.size) continue;
        if (!item.linked || geneoSyncRecordSignature(item) !== draft.recordSignatures?.get(item.id))
        {
            result.errors.push({ message: geneoReviewDisplay(GENEO_SYNC_STALE), code: GENEO_SYNC_STALE, personId: '', relationId: '', recordId: item.id });
            continue;
        }
        const chosen = direction => item.differences.filter(field => choices.get(field) === direction);
        const patches = (item.type === 'place' ? geneoPlaceSyncPatches : geneoNoteSyncPatches)(item, chosen('board'), chosen('tree'));
        for (const patch of patches)
        {
            const existing = result.patches.find(other => other.key === patch.key && other.id === patch.id);
            if (existing) existing.after = patch.after;
            else result.patches.push(patch);
        }
        result.recordWrites.push({ type: item.type, id: item.record.id, fields: chosen('board') });
        for (const field of item.differences.filter(key => choices.has(key)))
        {
            const [canvas, project] = geneoSyncRecordValues(item, field);
            const source = choices.get(field);
            result.operations.push({ type: 'recordField', recordId: item.id, source, label: geneoSyncRecordFieldLabel(item, field),
                value: source === 'board' ? canvas : project });
        }
    }
}

// What the Places and Notes editors also do when they change these fields.
function geneoSyncRecordAfterWrite(writes = [])
{
    for (const write of writes)
    {
        if (write.type === 'place')
        {
            const place = getPlace(write.id);
            if (!place) continue;
            if (typeof invalidateGedcomPlaceMatch === 'function') invalidateGedcomPlaceMatch(place);
            if (write.fields.includes('name')) markBuiltInSampleFieldAuthored(place, 'name');
            if (write.fields.includes('alternativeNames'))
                placeAlternativeNames(place).forEach((name, index) => markBuiltInSampleFieldAuthored(place, `alternativeNames.${index}`));
            if (write.fields.includes('location')) clearPlaceReviewDismissals(place.id, PLACE_REVIEW_COORDINATE_ISSUE_TYPES);
        }
        else
        {
            const note = sampleData.notes.find(item => item.id === write.id);
            if (!note) continue;
            if (write.fields.includes('title')) markBuiltInSampleFieldAuthored(note, 'title');
            if (write.fields.includes('content')) markBuiltInSampleFieldAuthored(note, 'body');
        }
    }
}

// The rows of a record's detail: one comparison row per differing field. Note
// content keeps the paragraph comparison of #942.
function geneoSyncRecordRows(draft, item)
{
    const choices = draft.recordFields.get(item.id);
    const attributes = field => `data-gr-record-field="${escapeHtml(field)}" data-gr-record-id="${escapeHtml(item.id)}"`;
    const labels = { board: geneoText(item.type === 'place' ? 'placeSync.copyToPlaces' : 'noteSync.copyToNotes'), tree: geneoText('review.copyToBoard') };
    return item.differences.map(field =>
    {
        const label = geneoSyncRecordFieldLabel(item, field);
        const source = choices?.get(field) || '';
        if (item.type === 'note' && field === 'content')
        {
            const content = geneoLinkedNoteContent(item.record);
            return renderGeneographNoteSyncField(label, attributes(field),
                geneoNoteSyncParagraphs(geneoNodeDisplayText(item.node), geneoNodeDisplayDelta(item.node)),
                geneoNoteSyncParagraphs(content.text, content.textDelta), source, { labels, expanded: draft.expandedNotes?.has(item.id) });
        }
        const [canvas, project] = geneoSyncRecordValues(item, field);
        return geneoReviewComparisonRow(label, canvas, project, source, attributes(field),
            { labels, boardBlocked: item.type === 'note' && field === 'title' && !item.node.name });
    }).join('');
}

function geneoSyncRecordDetail(draft, item, plan)
{
    const typeIcon = item.type === 'place' ? icon.mapPin : icon.note;
    const projectName = item.linked ? item.type === 'place' ? placeLocalizedDisplayText(item.record) : noteDisplayTitle(item.record) : '';
    const card = (label, svg, body) => `<section class="gr-identity-column"><header class="gr-identity-heading"><h3 class="gr-identity-source"><span aria-hidden="true">${svg}</span>${escapeHtml(label)}</h3></header><div class="gr-identity-card"><div class="gr-identity-card-body">${body}</div></div></section>`;
    const identity = name => `<div class="gr-identity"><span class="gr-record-icon" aria-hidden="true">${typeIcon}</span><span><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong></span></div>`;
    const missing = item.refLinked ? geneoText('sync.unavailable') : geneoText(item.type === 'place' ? 'sync.placeNotLinked' : 'sync.noteNotLinked');
    const link = item.linked ? '' : `<button type="button" class="button ghost gr-card-search" data-gr-record-link="${escapeHtml(item.id)}">${icon.link}${escapeHtml(geneoText(item.type === 'place' ? 'inspector.linkPlace' : 'inspector.saveAsNote'))}</button>`;
    const rows = item.linked ? geneoSyncRecordRows(draft, item) : '';
    const error = plan.errors.find(entry => entry.recordId === item.id);
    return `<div class="gr-detail gr-record-detail"><button type="button" class="gr-text gr-back-list" data-gr-list>${escapeHtml(geneoText('sync.backToList'))}</button>
        <div class="gr-values gr-identity-comparison">
            ${card(geneoText('recordSync.onCanvas'), icon.whiteboard, identity(item.name))}
            <div class="gr-identity-spacer"><span aria-hidden="true">${icon.link}</span></div>
            ${card(geneoSyncProjectLabel(item), item.type === 'place' ? icon.mapPin : icon.note, item.linked ? identity(projectName) : `<p class="gr-muted">${escapeHtml(missing)}</p>${link}`)}
        </div>
        ${error ? `<p class="gr-error">${escapeHtml(error.message)}</p>` : ''}
        ${rows ? `<section class="gr-section gr-facts">${rows}</section>` : item.linked ? `<p class="gr-review-empty">${escapeHtml(geneoText('sync.noDifferences'))}</p>` : ''}</div>`;
}

// Opens the linking flow for a record that is not linked, after the review closes.
function geneoSyncLinkRecord(item)
{
    closeModal();
    if (item.type === 'place') openGeneographPlaceModal(item.id);
    else openGeneographSaveAsNoteModal(item.id);
}
