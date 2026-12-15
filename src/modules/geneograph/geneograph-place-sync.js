/* Places on the canvas (#876): a place card keeps its own name, alternative
   names and location. A linked card only points to a project place; nothing is
   copied between the two records until the user reviews and applies a sync. */

const GENEO_PLACE_DETAIL_FIELDS = Object.freeze(['name', 'alternativeNames', 'location']);

// The details a card keeps, read from a card reference or a project place.
function geneoPlaceDetails(record)
{
    const name = String(record?.name ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
    const coordinates = normalizePlaceCoordinates(record);
    return {
        name,
        alternativeNames: normalizePlaceAlternativeNames(record?.alternativeNames, name),
        coordinates,
        approximateRadiusMeters: coordinates && validPlaceRadiusMeters(record.approximateRadiusMeters)
            ? Number(record.approximateRadiusMeters) : null
    };
}

function geneoProjectPlaceRef(place)
{
    return { scope: 'project', id: place.id, ...geneoPlaceDetails(place) };
}

function geneoPlaceFieldKey(details, field)
{
    if (field !== 'location') return JSON.stringify(details[field]);
    const { coordinates, approximateRadiusMeters } = details;
    return coordinates
        ? JSON.stringify([coordinates.lat.toFixed(6), coordinates.lng.toFixed(6), approximateRadiusMeters]) : '';
}

function geneoPlaceDifferences(ref, place)
{
    const local = geneoPlaceDetails(ref);
    const linked = geneoPlaceDetails(place);
    return GENEO_PLACE_DETAIL_FIELDS.filter(field =>
        geneoPlaceFieldKey(local, field) !== geneoPlaceFieldKey(linked, field));
}

// The card's details as displayed. A value equal to the linked place's value
// shows the same sample translation that Places shows.
function geneoPlaceShownDetails({ ref, place, differences })
{
    const details = geneoPlaceDetails(ref);
    if (!place) return details;
    if (!differences.includes('name')) details.name = placeLocalizedDisplayText(place);
    if (!differences.includes('alternativeNames'))
    {
        const stored = placeAlternativeNames(place);
        const displayed = placeDisplayAlternativeNames(place);
        details.alternativeNames = details.alternativeNames.map(name => displayed[stored.indexOf(name)] || name);
    }
    return details;
}

function geneoPlaceFieldText(details, field)
{
    if (field === 'name') return details.name;
    if (field === 'alternativeNames') return details.alternativeNames.join('; ');
    if (!details.coordinates) return '';
    const radius = formatPlaceRadius(details.approximateRadiusMeters);
    return formatPlaceCoordinates(details) + (radius ? ` · ${radius}` : '');
}

// Linking never discards a card's own data: a canvas-only card, or a linked card
// that differs from its place, keeps its data and then shows as different.
// Otherwise the card takes the details of the place it now points to.
function geneoPlaceRefForLink(node, place)
{
    const current = node ? resolveGeneographPlace(node) : null;
    const keepsOwnData = Boolean(current?.ref) && (!current.linked || current.differences.length > 0);
    return { ...geneoProjectPlaceRef(place), ...(keepsOwnData ? geneoPlaceDetails(current.ref) : {}) };
}

// A .ggboard file stores the linked place's short name as fallbackName, and an
// import keeps the link only where that place still has that name. Files saved
// before cards had their own details hold no other place data.
function geneoBoardFilePlaceRef(ref, projectId)
{
    const place = ref.scope === 'project' ? getPlace(ref.id) : null;
    const linked = Boolean(place) && place.projectId === projectId && placePrimaryName(place) === ref.fallbackName;
    const source = Object.hasOwn(ref, 'name') ? ref : linked ? place : { name: ref.fallbackName || 'Place' };
    return { ...(linked ? { scope: 'project', id: place.id } : { scope: 'board' }), ...geneoPlaceDetails(source) };
}

function geneoValidBoardFilePlaceRef(ref)
{
    const text = value => typeof value === 'string' && Boolean(value.trim());
    const identified = ref?.scope === 'board' ? text(ref.name)
        : ref?.scope === 'project' && typeof ref.id === 'string' && typeof ref.fallbackName === 'string'
            && (!Object.hasOwn(ref, 'name') || text(ref.name));
    return identified
        && (ref.alternativeNames === undefined || (Array.isArray(ref.alternativeNames) && ref.alternativeNames.every(text)))
        && (ref.coordinates == null || Boolean(normalizePlaceCoordinates(ref)))
        && (ref.approximateRadiusMeters == null
            || (ref.coordinates != null && validPlaceRadiusMeters(ref.approximateRadiusMeters)));
}

// Saves the card's own details. Returns whether anything changed.
function saveGeneographPlaceDetails(nodeId, details)
{
    const node = getGeneographNode(nodeId);
    const ref = node?.type === 'place' ? resolveGeneographPlace(node).ref : null;
    const next = geneoPlaceDetails(details);
    if (!ref || !next.name) return false;
    const current = geneoPlaceDetails(ref);
    if (GENEO_PLACE_DETAIL_FIELDS.every(field =>
        geneoPlaceFieldKey(current, field) === geneoPlaceFieldKey(next, field))) return false;
    geneoPushHistory();
    node.placeRef = { ...ref, ...next };
    touchGeneographBoard();
    return true;
}

// The location as the form shows it: an exact point, or an approximate area
// with a radius in kilometres, like the Places editor (#939).
function geneoPlaceLocationText(details)
{
    const approximate = details.approximateRadiusMeters !== null;
    return {
        ...placeEditorCoordinateText(details.coordinates),
        mode: approximate ? 'approximate' : 'exact',
        radius: approximate ? String(Number((details.approximateRadiusMeters / 1000).toFixed(3))) : ''
    };
}

// Reads the edit form. Text left as it was shown keeps the stored value, so a
// translated sample name or a rounded coordinate is not saved as an edit.
// An exact point saves no radius; an approximate area needs a point and a radius.
function geneoReadPlaceForm(values, shown, stored)
{
    const name = values.name === shown.name ? { valid: true, value: stored.name } : validatePlaceEditorName(values.name);
    if (!name.valid) return { field: 'name', message: name.message };
    const alternativeNames = values.alternativeNames.split('\n').map(line =>
    {
        const index = shown.alternativeNames.indexOf(line.trim());
        return index < 0 ? line : stored.alternativeNames[index];
    });
    const shownLocation = geneoPlaceLocationText(stored);
    const approximate = values.mode === 'approximate';
    if (['latitude', 'longitude'].every(field => values[field].trim() === shownLocation[field])
        && values.mode === shownLocation.mode && (!approximate || values.radius.trim() === shownLocation.radius))
        return { details: { ...stored, name: name.value, alternativeNames } };
    const position = readPlaceEditorCoordinateState(values.latitude, values.longitude);
    if (!position.valid) return { field: 'latitude', message: position.message };
    let approximateRadiusMeters = null;
    if (approximate)
    {
        if (!position.hasCoordinates) return { field: 'latitude', message: placesText('editor.validation.centerRequired') };
        const radius = readPlaceEditorRadiusState(values.radius);
        if (!radius.valid) return { field: 'radius', message: radius.message };
        approximateRadiusMeters = radius.meters;
    }
    return { details: { name: name.value, alternativeNames, coordinates: position.coordinates, approximateRadiusMeters } };
}

function openGeneographPlaceDetailsModal(nodeId)
{
    const node = getGeneographNode(nodeId);
    const resolved = node?.type === 'place' ? resolveGeneographPlace(node) : null;
    if (!resolved?.ref) return;
    const stored = geneoPlaceDetails(resolved.ref);
    const shown = geneoPlaceShownDetails(resolved);
    const location = geneoPlaceLocationText(stored);
    const tx = key => escapeHtml(geneoText(`placeDetails.${key}`));
    const px = key => escapeHtml(placesText(key));
    const input = (name, label, value, attributes = '') => `<div class="field">
                <label for="geneoPlace-${name}">${label}</label>
                <input id="geneoPlace-${name}" name="${name}" type="text" autocomplete="off" aria-describedby="geneoPlaceError" value="${escapeHtml(value)}" ${attributes}>
              </div>`;
    const decimal = 'inputmode="decimal" spellcheck="false" maxlength="24"';
    openModal(`
        <div class="modal geneo-place-details-modal" role="dialog" aria-modal="true" aria-labelledby="geneoPlaceDetailsTitle">
          <div class="modal-header">
            <div>
              <h2 id="geneoPlaceDetailsTitle">${tx('title')}</h2>
              <p>${tx(resolved.linked ? 'linkedDescription' : 'boardOnlyDescription')}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
          </div>
          <form data-geneo-place-details-form novalidate>
            <div class="modal-body">
              ${input('name', tx('name'), shown.name, 'required data-user-content')}
              <div class="field">
                <label for="geneoPlace-alternativeNames">${px('editor.alternativeNames')}</label>
                <textarea id="geneoPlace-alternativeNames" name="alternativeNames" rows="3" data-user-content
                  aria-describedby="geneoPlaceAlternativeHelp">${escapeHtml(shown.alternativeNames.join('\n'))}</textarea>
                <p class="geneo-selection-help" id="geneoPlaceAlternativeHelp">${px('editor.enterOneFullHistoricalOr')}</p>
              </div>
              <div class="geneo-place-details-location">
                ${input('latitude', px('editor.latitude'), location.latitude, decimal)}
                ${input('longitude', px('editor.longitude'), location.longitude, decimal)}
              </div>
              <p class="geneo-selection-help">${tx('locationHelp')}</p>
              <fieldset class="place-location-mode" data-geneo-place-mode>
                <legend>${px('directory.positionAccuracy')}</legend>
                <div class="place-location-mode-options">
                  ${['exact', 'approximate'].map(mode => `<label><input type="radio" name="mode" value="${mode}" ${location.mode === mode ? 'checked' : ''}>
                    ${px(mode === 'exact' ? 'directory.exactPoint' : 'directory.approximateArea')}</label>`).join('')}
                </div>
              </fieldset>
              <div class="place-approximate-radius" data-geneo-place-radius>
                <label for="geneoPlace-radius">${px('directory.radiusKm')}</label>
                <input id="geneoPlace-radius" name="radius" type="text" autocomplete="off" value="${escapeHtml(location.radius)}"
                  placeholder="2.5" aria-describedby="geneoPlaceRadiusHelp geneoPlaceError" ${decimal}>
                <p id="geneoPlaceRadiusHelp">${px('inspector.theCircleMarksAPossible')}</p>
              </div>
              <p class="geneo-place-details-error" id="geneoPlaceError" role="alert"></p>
            </div>
            <div class="modal-footer">
              <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
              <button class="button primary" type="submit">${px('editor.saveChanges')}</button>
            </div>
          </form>
        </div>`);
    const form = modalBackdrop.querySelector('[data-geneo-place-details-form]');
    if (!form) return;
    const field = name => form.elements.namedItem(name);
    // As in the Places editor: accuracy is offered once there is a position,
    // and the radius only for an approximate area.
    const syncLocationMode = () =>
    {
        const approximate = field('mode').value === 'approximate';
        form.querySelector('[data-geneo-place-mode]').hidden = !approximate
            && !field('latitude').value.trim() && !field('longitude').value.trim();
        form.querySelector('[data-geneo-place-radius]').hidden = !approximate;
        field('radius').disabled = !approximate;
    };
    form.addEventListener('input', event => { if (['latitude', 'longitude'].includes(event.target.name)) syncLocationMode(); });
    form.addEventListener('change', event =>
    {
        if (event.target.name !== 'mode') return;
        syncLocationMode();
        if (event.target.value === 'approximate' && !field('radius').value.trim()) field('radius').focus();
    });
    syncLocationMode();
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        const result = geneoReadPlaceForm(Object.fromEntries(
            ['name', 'alternativeNames', 'latitude', 'longitude', 'mode', 'radius'].map(name => [name, field(name).value])), shown, stored);
        form.querySelectorAll('[aria-invalid]').forEach(element => element.removeAttribute('aria-invalid'));
        form.querySelector('#geneoPlaceError').textContent = result.message || '';
        if (!result.details)
        {
            field(result.field).setAttribute('aria-invalid', 'true');
            field(result.field).focus();
            return;
        }
        const changed = saveGeneographPlaceDetails(nodeId, result.details);
        closeModal({ force: true });
        if (!changed) return;
        geneoRefreshSyncedCanvas();
        geneoToast('placeDetails.saved');
    });
    requestAnimationFrame(() => field('name').select());
}

function geneoPlaceSyncSignature({ ref, place })
{
    return JSON.stringify([place?.id, geneoPlaceDetails(ref), geneoPlaceDetails(place)]);
}

function geneoPickPlaceFields(details, fields)
{
    return {
        ...(fields.includes('name') ? { name: details.name } : {}),
        ...(fields.includes('alternativeNames') ? { alternativeNames: details.alternativeNames } : {}),
        ...(fields.includes('location')
            ? { coordinates: details.coordinates, approximateRadiusMeters: details.approximateRadiusMeters } : {})
    };
}

// Copies the reviewed fields: choices maps a field to 'places' (canvas to Places)
// or 'board' (Places to canvas). Nothing is written when either record changed
// after the review was shown. One board Undo step restores both records.
function applyGeneographPlaceSync(nodeId, choices, signature)
{
    const board = selectedGeneographBoard();
    const node = getGeneographNode(nodeId);
    const resolved = node?.type === 'place' ? resolveGeneographPlace(node) : null;
    if (!resolved?.linked || geneoPlaceSyncSignature(resolved) !== signature) return false;
    const { ref, place, differences } = resolved;
    const local = geneoPlaceDetails(ref);
    const toPlaces = differences.filter(field => choices[field] === 'places');
    const toBoard = differences.filter(field => choices[field] === 'board');
    if (!toPlaces.length && !toBoard.length) return false;
    const nextRef = { ...ref, ...geneoPlaceDetails({ ...local, ...geneoPickPlaceFields(geneoPlaceDetails(place), toBoard) }) };
    if (toPlaces.length)
    {
        const before = { ref, place: geneoPlaceHistoryFields(place) };
        writePlaceDetails(place, geneoPickPlaceFields(local, toPlaces));
        geneoPushHistorySnapshot(JSON.stringify({ geneoPlaceHistory: true, boardId: board.id, nodeId, placeId: place.id,
            side: 'before', before, after: { ref: nextRef, place: geneoPlaceHistoryFields(place) } }));
        markPrototypeSessionEdited(place.projectId, ['places'], { placeReferences: false });
        recordProjectActivity({ projectId: place.projectId, category: 'place', action: 'updated', module: 'Places',
            targetId: place.id, targetType: 'place', label: place.name });
    }
    else geneoPushHistory();
    if (toBoard.length)
    {
        node.placeRef = nextRef;
        touchGeneographBoard();
    }
    return true;
}

function geneoPlaceHistoryFields(place)
{
    return structuredClone({
        name: place.name,
        alternativeNames: placeAlternativeNames(place),
        coordinates: place.coordinates ?? null,
        approximateRadiusMeters: place.approximateRadiusMeters ?? null
    });
}

function geneoPlaceHistoryRecords(entry)
{
    const board = selectedGeneographBoard();
    const node = board?.id === entry.boardId ? getGeneographNode(entry.nodeId) : null;
    const place = getPlace(entry.placeId);
    return node?.type === 'place' && place?.projectId === board.projectId ? { board, node, place } : null;
}

// Undo and Redo restore a sync only while the place still has the values that
// sync left; a later change in Places is never overwritten.
function geneoPlaceHistoryCanRestore(entry)
{
    const records = geneoPlaceHistoryRecords(entry);
    return Boolean(records) && JSON.stringify(geneoPlaceHistoryFields(records.place))
        === JSON.stringify(entry[entry.side === 'before' ? 'after' : 'before'].place);
}

function geneoRestorePlaceHistory(entry)
{
    if (!geneoPlaceHistoryCanRestore(entry)) return false;
    const { board, node, place } = geneoPlaceHistoryRecords(entry);
    const target = structuredClone(entry[entry.side]);
    writePlaceDetails(place, target.place);
    // Exactly the earlier values, including ones the editor would clean up.
    place.alternativeNames = target.place.alternativeNames;
    place.coordinates = target.place.coordinates;
    node.placeRef = target.ref;
    markPrototypeSessionEdited(place.projectId, ['places'], { placeReferences: false });
    touchGeneographBoard(board);
    return true;
}

function renderGeneographPlaceSyncRows(resolved, choices)
{
    const onCanvas = geneoPlaceShownDetails(resolved);
    const inPlaces = { ...geneoPlaceDetails(resolved.place), name: placeLocalizedDisplayText(resolved.place),
        alternativeNames: placeDisplayAlternativeNames(resolved.place) };
    const text = (details, field) => geneoPlaceFieldText(details, field) || geneoText('review.empty');
    // The shared comparison row calls its right-hand record "tree".
    const source = { places: 'board', board: 'tree' };
    const labels = { board: geneoText('placeSync.copyToPlaces'), tree: geneoText('review.copyToBoard') };
    return resolved.differences.map(field => geneoReviewComparisonRow(geneoText(`placeSync.fields.${field}`),
        text(onCanvas, field), text(inPlaces, field), source[choices[field]] || '',
        `data-geneo-sync-field="${field}"`, { labels })).join('');
}

function openGeneographPlaceSyncModal(nodeId)
{
    openGeneographRecordSyncModal({
        textKey: 'placeSync',
        recordLabel: geneoText('placeSync.inPlaces'),
        target: 'places',
        read: () =>
        {
            const node = getGeneographNode(nodeId);
            const resolved = node?.type === 'place' ? resolveGeneographPlace(node) : null;
            return resolved?.differences.length ? resolved : null;
        },
        signature: geneoPlaceSyncSignature,
        renderRows: renderGeneographPlaceSyncRows,
        apply: (choices, signature) => applyGeneographPlaceSync(nodeId, choices, signature)
    });
}
