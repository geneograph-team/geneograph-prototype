/* The shared Sync dialog (#908) reviews place cards and note stickies beside
   people. A record's choices map a field to 'board' (copy the canvas value to
   the project) or 'tree' (copy the project value to the canvas), the same
   directions as a person's facts, and Apply writes them in the review's single
   Undo step. Records are read live; each linked one keeps the signature it had
   when the review read it, and Apply refuses a record that changed since. */

const GENEO_SYNC_STALE = 'aReviewedRecordChangedRefreshThe';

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
    return geneoText(`sync.types.${item.type}`);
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
        return { key: 'conflicts', label: 'needsResolution', icon: icon.warning };
    if (!item.linked) return { key: 'unlinked', label: item.refLinked ? 'unavailable' : 'notLinked', icon: item.type === 'place' ? icon.mapPin : icon.note };
    const choices = draft.recordFields.get(item.id);
    if (item.differences.some(field => !choices?.has(field))) return { key: 'differences', label: 'differencesToReview', icon: icon.checklist };
    if (choices?.size) return { key: 'staged', label: 'changesSelected', icon: icon.checklist };
    return { key: 'linked', label: 'noChanges', icon: icon.check };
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

// A later patch for a record already in the plan (another sticky on the same note,
// or the tree's own changes to it) adds only the fields it changes.
function geneoMergeStagedPatch(existing, patch)
{
    if (!existing.after || !patch.after || !patch.before)
    {
        existing.after = patch.after;
        return;
    }
    for (const field of new Set([...Object.keys(patch.before), ...Object.keys(patch.after)]))
    {
        if (JSON.stringify(patch.before[field]) === JSON.stringify(patch.after[field])) continue;
        if (Object.hasOwn(patch.after, field)) existing.after[field] = structuredClone(patch.after[field]);
        else delete existing.after[field];
    }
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
            result.errors.push({ message: geneoReviewText(GENEO_SYNC_STALE), code: GENEO_SYNC_STALE, personId: '', relationId: '', recordId: item.id });
            continue;
        }
        const chosen = direction => item.differences.filter(field => choices.get(field) === direction);
        const patches = (item.type === 'place' ? geneoPlaceSyncPatches : geneoNoteSyncPatches)(item, chosen('board'), chosen('tree'));
        for (const patch of patches)
        {
            const existing = result.patches.find(other => other.key === patch.key && other.id === patch.id);
            if (existing) geneoMergeStagedPatch(existing, patch);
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

// The rows of a record's detail: one pair of cards per differing field. Note
// content keeps the paragraph comparison of #942.
function geneoSyncRecordRows(draft, item)
{
    const choices = draft.recordFields.get(item.id);
    const attributes = field => `data-gr-record-field="${escapeHtml(field)}" data-gr-record-id="${escapeHtml(item.id)}"`;
    const projectLabel = geneoSyncProjectLabel(item);
    const projectIcon = item.type === 'place' ? icon.mapPin : icon.note;
    return item.differences.map(field =>
    {
        const label = geneoSyncRecordFieldLabel(item, field);
        const source = choices?.get(field) || '';
        if (item.type === 'note' && field === 'content')
        {
            const content = geneoLinkedNoteContent(item.record);
            return renderGeneographNoteSyncField(label, attributes(field),
                geneoNoteSyncParagraphs(geneoNodeDisplayText(item.node), geneoNodeDisplayDelta(item.node)),
                geneoNoteSyncParagraphs(content.text, content.textDelta), source, { expanded: draft.expandedNotes?.has(item.id) });
        }
        const [canvas, project] = geneoSyncRecordValues(item, field);
        return geneoReviewComparisonRow(label, canvas, project, source, attributes(field),
            { projectLabel, projectIcon, boardBlocked: item.type === 'note' && field === 'title' && !item.node.name });
    }).join('');
}

// A place card or sticky: Quick sync, its header, then its differing fields,
// or the way to link it when it is not linked.
function geneoSyncRecordDetail(draft, item, plan)
{
    const typeIcon = item.type === 'place' ? icon.mapPin : icon.note;
    const projectLabel = geneoSyncProjectLabel(item);
    const status = item.linked ? `<span class="gr-link-state">${icon.link}${escapeHtml(geneoText(item.type === 'place' ? 'sync.linkedToPlaces' : 'sync.savedInNotes'))}</span>`
        : `<span class="gr-link-state">${escapeHtml(geneoText('sync.canvasOnly'))}</span>`;
    const missing = item.refLinked ? geneoText('sync.unavailable') : geneoText(item.type === 'place' ? 'sync.placeNotLinked' : 'sync.noteNotLinked');
    const link = item.linked ? '' : `<section class="gr-find"><p>${escapeHtml(missing)}</p><div class="gr-find-actions"><button type="button" class="button primary" data-gr-record-link="${escapeHtml(item.id)}">${icon.link}${escapeHtml(geneoText(item.type === 'place' ? 'inspector.linkPlace' : 'inspector.saveAsNote'))}</button></div></section>`;
    const rows = item.linked ? geneoSyncRecordRows(draft, item) : '';
    const error = plan.errors.find(entry => entry.recordId === item.id);
    const choices = item.differences.map(field => draft.recordFields.get(item.id)?.get(field));
    const quick = rows ? geneoReviewQuickBar({
        side: geneoReviewObjectSide(choices), attribute: 'data-gr-quick', ...geneoSyncRecordFills(item),
        updateLabel: geneoText(item.type === 'place' ? 'sync.updatePlaces' : 'sync.updateNotes'), projectIcon: typeIcon }) : '';
    return `<div class="gr-detail gr-record-detail"><button type="button" class="gr-text gr-back-list" data-gr-list>${escapeHtml(geneoText('sync.backToList'))}</button>
        ${quick}${geneoReviewHead(`<span class="gr-avatar gr-record-icon is-${item.type}" aria-hidden="true">${typeIcon}</span>`, item.name, item.linked ? projectLabel : '', status)}
        ${error ? `<p class="gr-error">${icon.warning}<span>${escapeHtml(error.message)}</span></p>` : ''}${link}
        ${rows ? geneoReviewDetailsSection(rows) : item.linked ? `<p class="gr-review-empty">${escapeHtml(geneoText('sync.noDifferences'))}</p>` : ''}</div>`;
}

// Opens the linking flow for a record that is not linked, after the review closes.
// Which quick update would fill something: one that has a value to copy, as an
// empty value never replaces a filled one.
function geneoSyncRecordFills(item)
{
    const empty = geneoReviewText('empty');
    const values = item.differences.map(field => geneoSyncRecordValues(item, field));
    return { canvasEnabled: values.some(([, project]) => project !== empty), projectEnabled: values.some(([canvas]) => canvas !== empty) };
}

// Linking a place or saving a note opens over Sync, which comes back with every
// choice kept and the object's new state once it is done.
function geneoSyncLinkRecord(item)
{
    const draft = geneoTreeImportDraft;
    const onDone = () =>
    {
        if (geneoTreeImportDraft !== draft) return;
        const board = selectedGeneographBoard();
        geneoReviewRebaseline(draft, [item.type === 'place' ? 'places' : 'notes', 'board.nodes'], board);
        geneoSyncReadRecords(draft, board);
        geneoTreeImportRender();
        // The link button is gone once the object is linked: focus its row instead of the dialog's close button.
        requestAnimationFrame(() => document.querySelector(`.gr-rail [data-gr-record="${CSS.escape(item.id)}"]`)?.focus({ preventScroll: true }));
    };
    if (item.type === 'place') openGeneographPlaceModal(item.id, { nested: true, onDone });
    else openGeneographSaveAsNoteModal(item.id, { nested: true, onDone });
}
