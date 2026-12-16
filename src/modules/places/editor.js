function formatPlaceUpdatedAt(value)
{
    const timestamp = Date.parse(value || '');
    return Number.isFinite(timestamp) ? new Intl.DateTimeFormat(i18nLocale(), { dateStyle: 'medium' }).format(new Date(timestamp)) : placesText('editor.unknownDate');
}

function clonePlaceEditorCoordinates(value)
{
    if (!value || !validLatitude(value.lat) || !validLongitude(value.lng)) return null;
    return { lat: Number(value.lat), lng: Number(value.lng) };
}

function placeEditorCoordinateText(coordinates)
{
    const value = clonePlaceEditorCoordinates(coordinates);
    return {
        latitude: value ? value.lat.toFixed(6) : '',
        longitude: value ? value.lng.toFixed(6) : ''
    };
}

function placeEditorCoordinateTextFromStored(coordinates)
{
    const normalized = clonePlaceEditorCoordinates(coordinates);
    if (normalized) return placeEditorCoordinateText(normalized);
    if (!coordinates || typeof coordinates !== 'object')
    {
        return { latitude: '', longitude: '' };
    }
    return {
        latitude: coordinates.lat === null || coordinates.lat === undefined ? '' : String(coordinates.lat),
        longitude: coordinates.lng === null || coordinates.lng === undefined ? '' : String(coordinates.lng)
    };
}

function storedPlaceCoordinateKey(coordinates)
{
    return JSON.stringify(placeEditorCoordinateTextFromStored(coordinates));
}

function parsePlaceEditorCoordinate(value, { axis, minimum, maximum, example })
{
    const raw = String(value ?? '').trim();
    if (!raw) return { empty: true, valid: false, value: null, formatted: '', message: '' };
    const label = placesText(`editor.${axis}`);
    const normalizedMinus = raw.replace(/−/g, '-');
    const separatorCount = (normalizedMinus.match(/[.,]/g) || []).length;
    const normalized = separatorCount === 1 && normalizedMinus.includes(',')
        ? normalizedMinus.replace(',', '.')
        : normalizedMinus;
    if (separatorCount > 1 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized))
        return { empty: false, valid: false, value: null, formatted: '', message: placesText('editor.validation.decimal', { label, example }) };
    const number = Number(normalized);
    if (!Number.isFinite(number))
        return { empty: false, valid: false, value: null, formatted: '', message: placesText('editor.validation.number', { label }) };
    if (number < minimum || number > maximum)
        return { empty: false, valid: false, value: null, formatted: '', message: placesText('editor.validation.range', { label, minimum, maximum }) };
    return { empty: false, valid: true, value: number, formatted: number.toFixed(6), message: '' };
}

function readPlaceEditorCoordinateState(latitudeText, longitudeText)
{
    const latitude = parsePlaceEditorCoordinate(latitudeText, {
        axis: 'latitude', minimum: -90, maximum: 90, example: '53.959400'
    });
    const longitude = parsePlaceEditorCoordinate(longitudeText, {
        axis: 'longitude', minimum: -180, maximum: 180, example: '-1.082000'
    });
    const hasAnyValue = Boolean(String(latitudeText || '').trim() || String(longitudeText || '').trim());
    if (!hasAnyValue)
    {
        return { valid: true, hasAnyValue: false, hasCoordinates: false, coordinates: null, latitude, longitude, message: '' };
    }
    if (latitude.empty || longitude.empty)
    {
        return { valid: false, hasAnyValue: true, hasCoordinates: false, coordinates: null, latitude, longitude, message: placesText('editor.validation.both') };
    }
    if (!latitude.valid || !longitude.valid)
    {
        return { valid: false, hasAnyValue: true, hasCoordinates: false, coordinates: null, latitude, longitude, message: latitude.message || longitude.message };
    }
    return {
        valid: true,
        hasAnyValue: true,
        hasCoordinates: true,
        coordinates: { lat: latitude.value, lng: longitude.value },
        latitude,
        longitude,
        message: ''
    };
}

function readPlaceEditorRadiusState(text)
{
    const raw = String(text ?? '').trim().replace(',', '.');
    if (!raw) return { valid: false, meters: null,
        message: placesText('editor.validation.radiusRequired') };
    if (!/^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(raw))
    {
        return { valid: false, meters: null, message: placesText('editor.validation.radiusPositive') };
    }
    const kilometres = Number(raw);
    if (!Number.isFinite(kilometres) || kilometres < 0.001 || kilometres > 1000)
    {
        return { valid: false, meters: null,
            message: placesText('editor.validation.radiusRange') };
    }
    const meters = Math.round(kilometres * 1000);
    return { valid: true, meters, formatted: String(Number((meters / 1000).toFixed(3))), message: '' };
}

// [stored, displayed] pairs for the edited place's own name and alternative names:
// an unchanged sample value shows its translation, everything else is shown as stored.
function placeEditorDisplayPairs(draft)
{
    const place = draft?.mode === 'edit' && draft.placeId ? getPlace(draft.placeId) : null;
    if (!place) return [];
    const field = path => localizedBuiltInSampleField('place', place, path, { projectId: place.projectId });
    return [[place.name || '', field('name')],
        ...placeAlternativeNames(place).map((name, index) => [name, field(`alternativeNames.${index}`) || name])]
        .filter(([stored, displayed]) => stored && displayed);
}

function placeEditorDisplayedName(draft, value)
{
    const source = String(value ?? '');
    return placeEditorDisplayPairs(draft).find(([stored]) => stored === source)?.[1] ?? source;
}

// Displayed text left unchanged maps back to the stored value it was shown for.
function placeEditorCanonicalName(draft, value, originals)
{
    const text = String(value ?? '');
    const match = placeEditorDisplayPairs(draft)
        .find(([stored, displayed]) => displayed === text && (originals || []).includes(stored));
    return match ? match[0] : text;
}

function placeEditorCanonicalAlternatives(draft, value)
{
    return String(value ?? '').split('\n').map(line =>
        placeEditorCanonicalName(draft, line, draft.original.alternativeNames));
}

function createPlaceEditorDraft(placeId = null, { initialCoordinates = null } = {})
{
    const existing = placeId ? getPlace(placeId) : null;
    const coordinates = clonePlaceEditorCoordinates(initialCoordinates || existing?.coordinates);
    const alternativeNames = placeAlternativeNames(existing).slice();
    const coordinateText = initialCoordinates
        ? placeEditorCoordinateText(coordinates)
        : placeEditorCoordinateTextFromStored(existing?.coordinates);
    const locationMode = placeHasRadiusValue(existing) ? 'approximate' : 'exact';
    const radiusText = placeHasRadiusValue(existing)
        ? (validPlaceRadiusMeters(existing.approximateRadiusMeters)
            ? String(Number((Number(existing.approximateRadiusMeters) / 1000).toFixed(3)))
            : String(existing.approximateRadiusMeters))
        : '';
    const marker = normalizePlaceMarker(existing?.marker);
    const original = {
        name: existing?.name || '',
        alternativeNames: alternativeNames.slice(),
        coordinates: clonePlaceEditorCoordinates(existing?.coordinates),
        coordinateText: placeEditorCoordinateTextFromStored(existing?.coordinates),
        locationMode,
        radiusText,
        markerColor: marker?.color || '',
        markerIcon: marker?.icon || ''
    };
    return {
        mode: existing ? 'edit' : 'add',
        placeId: existing?.id || null,
        name: existing?.name || '',
        alternativeNames,
        coordinates,
        coordinateText,
        locationMode,
        radiusText,
        approximateRadiusMeters: validPlaceRadiusMeters(existing?.approximateRadiusMeters)
            ? Number(existing.approximateRadiusMeters)
            : null,
        markerColor: marker?.color || '',
        markerIcon: marker?.icon || '',
        original,
        dirty: Boolean(initialCoordinates && !existing),
        selectedSuggestion: null,
        existingCandidateId: null,
        dismissedDuplicateId: null,
        disclosures: {
            alternativeNames: alternativeNames.length > 0,
            coordinates: false,
            marker: Boolean(marker)
        },
        query: existing?.name || '',
        searchTouched: false,
        externalState: 'idle',
        externalError: '',
        externalResults: [],
        externalQuery: '',
        lastExternalQuery: '',
        renderedSuggestions: [],
        activeSuggestionIndex: -1,
        mapSession: null
    };
}

function resetPlaceEditorDraft()
{
    clearTimeout(
        placeGeocoderTimer
    );

    placeGeocoderTimer =
        null;

    placeGeocoderController
        ?.abort();

    placeGeocoderController =
        null;

    placeEditorDraft =
        null;

    placeEditorCompletion =
        null;
}

function placeEditorDraftPersonalityKey(draft)
{
    return JSON.stringify({
        name: draft.name,
        alternativeNames: draft.alternativeNames,
        coordinateText: draft.coordinateText,
        locationMode: draft.locationMode,
        radiusText: draft.radiusText,
        markerColor: draft.markerColor,
        markerIcon: draft.markerIcon
    });
}

function updatePlaceEditorDraftDirty(draft = placeEditorDraft)
{
    if (!draft) return false;
    draft.dirty = placeEditorDraftPersonalityKey(draft) !== JSON.stringify({
        name: draft.original.name,
        alternativeNames: draft.original.alternativeNames,
        coordinateText: draft.original.coordinateText,
        locationMode: draft.original.locationMode,
        radiusText: draft.original.radiusText,
        markerColor: draft.original.markerColor,
        markerIcon: draft.original.markerIcon
    });
    return draft.dirty;
}

function normalizePlaceEditorName(value)
{
    return String(value || '').trim().replace(/[ \t\f\v]+/g, ' ');
}

function validatePlaceEditorName(value)
{
    const raw = String(value || '');
    if (!raw.trim()) return { valid: false, value: '', message: placesText('editor.validation.nameRequired') };
    if (/[\r\n\u0000-\u001f\u007f]/.test(raw))
    {
        return { valid: false, value: raw.trim(), message: placesText('editor.validation.nameInvalid') };
    }
    return { valid: true, value: normalizePlaceEditorName(raw), message: '' };
}

function syncPlaceEditorDraftFromModal()
{
    const draft = placeEditorDraft;
    const root = modalBackdrop.querySelector('[data-place-editor]');
    if (!draft || !root) return draft;
    draft.name = placeEditorCanonicalName(draft,
        root.querySelector('#placeNameInput')?.value || '', [draft.original.name]);
    draft.query = draft.name;
    draft.alternativeNames = placeEditorCanonicalAlternatives(draft,
        root.querySelector('#placeAlternativeNamesInput')?.value || '');
    draft.coordinateText = {
        latitude: root.querySelector('#placeLatitudeInput')?.value || '',
        longitude: root.querySelector('#placeLongitudeInput')?.value || ''
    };
    const coordinateState = readPlaceEditorCoordinateState(draft.coordinateText.latitude, draft.coordinateText.longitude);
    draft.coordinates = coordinateState.hasCoordinates ? coordinateState.coordinates : null;
    draft.locationMode = root.querySelector('[name="placeLocationMode"]:checked')?.value || draft.locationMode;
    draft.radiusText = root.querySelector('#placeApproximateRadiusInput')?.value || '';
    const radiusState = readPlaceEditorRadiusState(draft.radiusText);
    draft.approximateRadiusMeters = draft.locationMode === 'approximate' && radiusState.valid
        ? radiusState.meters : null;
    draft.disclosures.alternativeNames = Boolean(root.querySelector('[data-place-alternative-details]')?.open);
    draft.disclosures.coordinates = Boolean(root.querySelector('[data-place-coordinate-details]')?.open);
    draft.disclosures.marker = Boolean(root.querySelector('[data-place-marker-details]')?.open);
    draft.markerColor = root.querySelector('[name="placeMarkerColor"]:checked')?.value ?? draft.markerColor;
    draft.markerIcon = root.querySelector('[name="placeMarkerIcon"]:checked')?.value ?? draft.markerIcon;
    updatePlaceEditorDraftDirty(draft);
    return draft;
}

function placeEditorExistingMatches(query)
{
    const normalized = normalizePlaceLookupText(query);
    if (!normalized) return [];
    return projectPlaces().map(place =>
    {
        const names = [place.name, ...placeAlternativeNames(place)];
        const normalizedNames = names.map(normalizePlaceLookupText);
        const exact = normalizedNames.some(value => value === normalized);
        const starts = normalizedNames.some(value => value.startsWith(normalized));
        const contains = normalizedNames.some(value => value.includes(normalized));
        return { place, rank: exact ? 0 : starts ? 1 : contains ? 2 : 9 };
    }).filter(result => result.rank < 9).sort((a, b) => a.rank - b.rank || a.place.name.localeCompare(b.place.name)).slice(0, 6).map(result => result.place);
}

function closePlaceEditorSuggestions()
{
    const input = modalBackdrop.querySelector('#placeNameInput');
    const list = modalBackdrop.querySelector('#placeEditorSuggestions');
    if (list) list.hidden = true;
    input?.setAttribute('aria-expanded', 'false');
    input?.removeAttribute('aria-activedescendant');
    if (placeEditorDraft) placeEditorDraft.activeSuggestionIndex = -1;
}

function renderPlaceEditorSuggestions({ open = true } = {})
{
    const draft = placeEditorDraft;
    const input = modalBackdrop.querySelector('#placeNameInput');
    const list = modalBackdrop.querySelector('#placeEditorSuggestions');
    if (!draft || !input || !list) return;
    const entered = input.value.trim();
    if (!entered)
    {
        draft.renderedSuggestions = [];
        list.innerHTML = '';
        closePlaceEditorSuggestions();
        return;
    }
    const suggestions = [];
    const existing = placeEditorExistingMatches(entered);
    const mapResults = draft.externalQuery === entered ? draft.externalResults : [];
    let html = '';
    if (existing.length)
    {
        html += `<div class="place-editor-suggestion-group" role="presentation"><span>${escapeHtml(placesText('editor.suggestions.existing'))}</span></div>`;
        existing.forEach(place =>
        {
            const option = { kind: 'existing', id: place.id, name: place.name };
            const index = suggestions.push(option) - 1;
            const kind = placesText(place.id === draft.placeId ? 'editor.suggestions.currentPlace' : 'editor.suggestions.existingPlace');
            const lines = placePickerLines(place);
            const context = [lines.context, kind].filter(Boolean).join(' · ');
            html += `<button class="place-editor-suggestion" id="placeEditorOption${index}" type="button" role="option" aria-selected="false" data-place-editor-option="${index}"><span><strong data-user-content>${escapeHtml(lines.name)}</strong><small data-user-content>${escapeHtml(context)}</small></span><em>${escapeHtml(placesText(placeHasCoordinates(place) ? 'status.onMap' : 'status.notOnMap'))}</em></button>`;
        });
    }
    const status = key => `<div class="place-editor-suggestion-status">${escapeHtml(placesText(`editor.suggestions.${key}`, { min: PLACE_EDITOR_GEOCODER_MIN_LENGTH }))}</div>`;
    html += `<div class="place-editor-suggestion-group" role="presentation"><span>${escapeHtml(placesText('editor.suggestions.mapResults'))}</span></div>`;
    if (draft.externalState === 'loading')
    {
        html += status('searching');
    }
    else if (draft.externalState === 'unavailable')
    {
        html += `<div class="place-editor-suggestion-status"><span>${escapeHtml(placesText('editor.suggestions.unavailable'))}</span><button type="button" data-place-editor-retry>${escapeHtml(placesText('map.retry'))}</button></div>`;
    }
    else if (draft.externalState === 'empty' && draft.externalQuery === entered)
    {
        html += status('noMatches');
    }
    else if (entered.length < PLACE_EDITOR_GEOCODER_MIN_LENGTH)
    {
        html += status('minLength');
    }
    else if (mapResults.length)
    {
        mapResults.forEach(result =>
        {
            const index = suggestions.push(result) - 1;
            html += `<button class="place-editor-suggestion" id="placeEditorOption${index}" type="button" role="option" aria-selected="false" data-place-editor-option="${index}"><span><strong data-user-content>${escapeHtml(result.primary)}</strong><small data-user-content>${escapeHtml(result.context || result.name)}</small></span><em>${result.coordinates.lat.toFixed(5)}, ${result.coordinates.lng.toFixed(5)}</em></button>`;
        });
    }
    else
    {
        html += status('placeholder');
    }
    const manual = { kind: 'manual', id: 'manual', name: input.value };
    const manualIndex = suggestions.push(manual) - 1;
    const manualLabel = placesText('editor.suggestions.useAsEntered', { name: manual.name });
    html += `<div class="place-editor-suggestion-group" role="presentation"><span>${escapeHtml(placesText('editor.useEnteredText'))}</span></div>`;
    html += `<button class="place-editor-suggestion manual" id="placeEditorOption${manualIndex}" type="button" role="option" aria-selected="false" data-place-editor-option="${manualIndex}">${icon.edit}<span><strong>${escapeHtml(manualLabel)}</strong><small>${escapeHtml(placesText('editor.keepAHistoricalOrCustom'))}</small></span></button>`;
    draft.renderedSuggestions = suggestions;
    draft.activeSuggestionIndex = Math.min(draft.activeSuggestionIndex, suggestions.length - 1);
    list.innerHTML = html + geneographGeocoder.attributionHtml();
    list.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    updatePlaceEditorActiveSuggestion();
}

function updatePlaceEditorActiveSuggestion()
{
    const draft = placeEditorDraft;
    const input = modalBackdrop.querySelector('#placeNameInput');
    const options = [...modalBackdrop.querySelectorAll('[data-place-editor-option]')];
    if (!draft || !input) return;
    options.forEach((option, index) =>
    {
        const active = index === draft.activeSuggestionIndex;
        option.classList.toggle('active', active);
        option.setAttribute('aria-selected', String(active));
    });
    const active = options[draft.activeSuggestionIndex];
    if (active)
    {
        input.setAttribute('aria-activedescendant', active.id);
        active.scrollIntoView({ block: 'nearest' });
    }
    else
    {
        input.removeAttribute('aria-activedescendant');
    }
}

async function searchPlaceEditorMapResults(query, { retry = false } = {})
{
    const draft = placeEditorDraft;
    const normalizedQuery = String(query || '').trim();
    if (!draft || normalizedQuery.length < PLACE_EDITOR_GEOCODER_MIN_LENGTH) return;
    if (!retry && draft.lastExternalQuery === normalizedQuery && ['ready', 'empty'].includes(draft.externalState)) return;
    placeGeocoderController?.abort();
    const controller = new AbortController();
    placeGeocoderController = controller;
    draft.externalState = 'loading';
    draft.externalError = '';
    draft.externalQuery = normalizedQuery;
    renderPlaceEditorSuggestions();
    try
    {
        const results = await searchSharedPlaceMapResults(normalizedQuery, controller.signal);
        if (placeEditorDraft !== draft || controller.signal.aborted || draft.query.trim() !== normalizedQuery) return;
        draft.externalResults = results;
        draft.externalState = draft.externalResults.length ? 'ready' : 'empty';
        draft.externalQuery = normalizedQuery;
        draft.lastExternalQuery = normalizedQuery;
    }
    catch (error)
    {
        if (error.name === 'AbortError' || placeEditorDraft !== draft || controller.signal.aborted || draft.query.trim() !== normalizedQuery) return;
        draft.externalResults = [];
        draft.externalState = 'unavailable';
        draft.externalError = 'unavailable';
        draft.externalQuery = normalizedQuery;
    }
    finally
    {
        if (placeGeocoderController === controller) placeGeocoderController = null;
    }
    renderPlaceEditorSuggestions();
}

function schedulePlaceEditorMapSearch(query, { immediate = false } = {})
{
    const draft = placeEditorDraft;
    if (!draft) return;
    clearTimeout(placeGeocoderTimer);
    placeGeocoderTimer = null;
    placeGeocoderController?.abort();
    placeGeocoderController = null;
    const value = String(query || '').trim();
    if (value.length < PLACE_EDITOR_GEOCODER_MIN_LENGTH)
    {
        draft.externalState = 'idle';
        draft.externalResults = [];
        draft.externalQuery = '';
        renderPlaceEditorSuggestions();
        return;
    }
    if (!draft.searchTouched && normalizePlaceLookupText(value) === normalizePlaceLookupText(draft.original.name)) return;
    draft.externalState = 'loading';
    draft.externalQuery = value;
    renderPlaceEditorSuggestions();
    placeGeocoderTimer = setTimeout(() =>
    {
        // Timer callbacks do not await promises; never leave a rejected
        // request unobserved, especially while rapidly editing the query.
        searchPlaceEditorMapResults(value, { retry: immediate }).catch(error =>
        {
            if (error?.name !== 'AbortError')
            {
                console.warn('GeneoGraph place search failed:', error);
            }
        });
    }, immediate ? 0 : PLACE_EDITOR_GEOCODER_DEBOUNCE_MS);
}

function findPlaceEditorDuplicate(draft = placeEditorDraft)
{
    if (!draft) return null;
    const proposed = { id: draft.placeId || '__new_place__', projectId: currentProjectId(),
        name: draft.name, alternativeNames: draft.alternativeNames, coordinates: draft.coordinates,
        approximateRadiusMeters: draft.approximateRadiusMeters };
    const prepared = preparePlaceDuplicateComparison(proposed);
    let best = null;
    projectPlaces().filter(place => place.id !== draft.placeId).forEach(place =>
    {
        const match = matchDuplicatePlaces(proposed, place, prepared);
        if (match && (!best || match.score > best.score))
            best = { place, ...match, alternativeConflict: match.alias };
    });
    return best;
}

function renderPlaceEditorDuplicateWarning()
{
    const draft = placeEditorDraft;
    const host = modalBackdrop.querySelector('[data-place-duplicate-warning]');

    if (!draft || !host) return null;

    const duplicate = findPlaceEditorDuplicate(draft);

    if (
        !duplicate
        || duplicate.place.id === draft.dismissedDuplicateId
    )
    {
        host.hidden = true;
        host.innerHTML = '';
        return duplicate;
    }

    if (duplicate.alternativeConflict)
    {
        draft.disclosures.alternativeNames = true;
        const details = modalBackdrop.querySelector('[data-place-alternative-details]');
        if (details) details.open = true;
    }

    const reasons = duplicate.reasons;

    const place = duplicate.place;
    const savedText = placeEditorCoordinateTextFromStored(place.coordinates);
    const savedPosition = readPlaceEditorCoordinateState(
        savedText.latitude,
        savedText.longitude
    );

    const positionText = savedPosition.hasCoordinates
        ? `${savedPosition.coordinates.lat.toFixed(6)}, ${savedPosition.coordinates.lng.toFixed(6)}`
        : placesText('editor.noPositionSet');

    const alternativeNames = placeAlternativeNames(place);

    host.hidden = false;
    host.innerHTML = `
        <div class="place-duplicate-heading">
          ${icon.warning}
          <strong>${escapeHtml(placesText('directory.possibleDuplicate'))}</strong>
          <button class="button ghost compact place-duplicate-dismiss" type="button"
            data-place-duplicate-ignore="${escapeHtml(place.id)}">
            ${icon.close}<span>${escapeHtml(placesText('review.dismiss'))}</span>
          </button>
        </div>

        <div class="place-duplicate-name" data-user-content>${escapeHtml(placeLocalizedDisplayText(place))}</div>

        <p>${escapeHtml(reasons.map(placeDuplicateReasonText).join(' '))}</p>


        <div
          class="place-duplicate-review"
          id="placeDuplicateReview"
          hidden>

          <strong>${escapeHtml(placesText('editor.savedPlaceDetails'))}</strong>

          <dl>
            <div>
              <dt>${escapeHtml(placesText('editor.place'))}</dt>
              <dd data-user-content>${escapeHtml(placeLocalizedDisplayText(place))}</dd>
            </div>

            <div>
              <dt>${escapeHtml(placesText('editor.mapLocation'))}</dt>
              <dd>${escapeHtml(positionText)}</dd>
            </div>

            ${alternativeNames.length ? `
              <div>
                <dt>${escapeHtml(placesText('editor.historicalAlternativeNames'))}</dt>
                <dd>
                  <ul data-user-content>
                    ${placeDisplayAlternativeNames(place).map(name => `
                      <li>${escapeHtml(name)}</li>
                    `).join('')}
                  </ul>
                </dd>
              </div>
            ` : ''}
          </dl>

        </div>
        <div class="place-duplicate-actions">
          ${draft.mode === 'add' ? `
            <button class="button compact place-duplicate-use-existing" type="button"
              data-place-use-existing="${escapeHtml(place.id)}">
              ${escapeHtml(placesText('editor.useExistingPlace'))}
            </button>
          ` : ''}
          <button class="button ghost compact place-duplicate-details" type="button"
            data-place-duplicate-details aria-expanded="false"
            aria-controls="placeDuplicateReview">
            <span>${escapeHtml(placesText('editor.placeDetails'))}</span>${icon.chevron}
          </button>
          ${draft.mode === 'edit' ? `<button class="button compact place-duplicate-merge" type="button"
            data-place-review-merge="${escapeHtml(place.id)}">${escapeHtml(placesText('directory.merge'))}</button>` : ''}
        </div>
      `;

    return duplicate;
}

function updatePlaceEditorAlternativeSummary()
{
    const draft = placeEditorDraft;
    const textarea = modalBackdrop.querySelector('#placeAlternativeNamesInput');
    const count = modalBackdrop.querySelector('[data-place-alternative-count]');
    if (!draft || !textarea || !count) return;
    draft.alternativeNames = placeEditorCanonicalAlternatives(draft, textarea.value);
    const normalized = normalizePlaceAlternativeNames(draft.alternativeNames, draft.name);
    count.textContent = normalized.length ? ` · ${normalized.length}` : '';
    updatePlaceEditorDraftDirty(draft);
}

function updatePlaceEditorCoordinateUi({ formatValues = false } = {})
{
    const draft = placeEditorDraft;
    const root = modalBackdrop.querySelector('[data-place-editor]');
    const latitudeInput = root?.querySelector('#placeLatitudeInput');
    const longitudeInput = root?.querySelector('#placeLongitudeInput');
    if (!draft || !latitudeInput || !longitudeInput) return null;

    const result = readPlaceEditorCoordinateState(latitudeInput.value, longitudeInput.value);
    const mode = root.querySelector('[name="placeLocationMode"]:checked')?.value || draft.locationMode;
    const radiusInput = root.querySelector('#placeApproximateRadiusInput');
    const radiusState = readPlaceEditorRadiusState(radiusInput?.value);
    const approximate = mode === 'approximate';

    if (formatValues)
    {
        if (result.latitude.valid) latitudeInput.value = result.latitude.formatted;
        if (result.longitude.valid) longitudeInput.value = result.longitude.formatted;
        if (approximate && radiusState.valid && radiusInput)
        {
            radiusInput.value = radiusState.formatted;
        }
    }

    draft.coordinateText = {
        latitude: latitudeInput.value,
        longitude: longitudeInput.value
    };
    draft.coordinates = result.hasCoordinates ? result.coordinates : null;
    draft.locationMode = mode;
    draft.radiusText = radiusInput?.value || '';
    draft.approximateRadiusMeters = approximate && radiusState.valid
        ? radiusState.meters : null;

    const needsCenter = approximate && !result.hasCoordinates;
    latitudeInput.setAttribute('aria-invalid', String(
        (result.hasAnyValue && (result.latitude.empty || !result.latitude.valid))
        || (needsCenter && result.latitude.empty)
    ));
    longitudeInput.setAttribute('aria-invalid', String(
        (result.hasAnyValue && (result.longitude.empty || !result.longitude.valid))
        || (needsCenter && result.longitude.empty)
    ));
    if (radiusInput)
    {
        radiusInput.setAttribute('aria-invalid', String(approximate && !radiusState.valid));
    }
    const error = root.querySelector('#placeCoordinateError');
    if (error)
    {
        error.textContent = result.message
            || (needsCenter ? placesText('editor.validation.centerRequired') : '');
    }
    const radiusError = root.querySelector('#placeRadiusError');
    if (radiusError)
    {
        radiusError.textContent = approximate && !radiusState.valid
            ? radiusState.message : '';
    }

    const modeControls = root.querySelector('[data-place-location-mode]');
    if (modeControls) modeControls.hidden = !result.hasAnyValue && !approximate;
    const radiusField = root.querySelector('[data-place-radius-field]');
    if (radiusField) radiusField.hidden = !approximate;

    const copy = root.querySelector('[data-place-copy-coordinates]');
    if (copy) copy.disabled = !result.hasCoordinates;
    const remove = root.querySelector('[data-place-remove-position]');
    if (remove) remove.hidden = !result.hasAnyValue;
    const choose = root.querySelector('[data-place-choose-map]');
    if (choose) choose.textContent = placesText(result.hasCoordinates ? 'editor.editOnMap' : 'editor.chooseOnMap');

    const status = root.querySelector('[data-place-map-status]');
    if (status)
    {
        status.textContent = placesText(result.hasCoordinates
            ? approximate ? 'directory.approximateLocation' : 'editor.positionSet'
            : result.hasAnyValue || needsCenter
                ? 'reviewIssues.invalidCoordinates.title' : 'editor.noPositionSet');
    }
    const summary = root.querySelector('[data-place-map-summary]');
    if (summary)
    {
        summary.hidden = !result.hasCoordinates;
        summary.textContent = result.hasCoordinates
            ? `${result.coordinates.lat.toFixed(6)}, ${result.coordinates.lng.toFixed(6)}`
                + (approximate && radiusState.valid
                    ? ' · ' + formatPlaceRadius(radiusState.meters)
                    : '')
            : '';
    }
    const details = root.querySelector('[data-place-coordinate-details]');
    if (!result.valid || needsCenter)
    {
        if (details) details.open = true;
        draft.disclosures.coordinates = true;
    }

    updatePlaceEditorDraftDirty(draft);
    return {
        ...result,
        valid: result.valid && (!approximate || (result.hasCoordinates && radiusState.valid)),
        radiusMeters: approximate && radiusState.valid ? radiusState.meters : null
    };
}

function updatePlaceEditorSelectionNotice()
{
    const draft = placeEditorDraft;
    const notice = modalBackdrop.querySelector('[data-place-selection-notice]');
    if (!draft || !notice) return;
    if (draft.selectedSuggestion?.kind === 'map')
    {
        notice.hidden = false;
        notice.textContent = placesText(draft.mode === 'edit' ? 'editor.mapResultSelectedEdit' : 'editor.mapResultSelectedAdd');
    }
    else
    {
        notice.hidden = true;
        notice.textContent = '';
    }
}

function selectPlaceEditorSuggestion(index)
{
    const draft = placeEditorDraft;
    const suggestion = draft?.renderedSuggestions?.[Number(index)];
    const input = modalBackdrop.querySelector('#placeNameInput');
    if (!draft || !suggestion || !input) return;
    draft.selectedSuggestion = suggestion;
    draft.dismissedDuplicateId = null;
    if (suggestion.kind === 'existing')
    {
        draft.existingCandidateId = suggestion.id;
        draft.name = suggestion.name;
        input.value = suggestion.name;
    }
    else if (suggestion.kind === 'map')
    {
        draft.existingCandidateId = null;
        draft.name = suggestion.name;
        input.value = suggestion.name;
        draft.coordinates = clonePlaceEditorCoordinates(suggestion.coordinates);
        draft.coordinateText = placeEditorCoordinateText(draft.coordinates);
        const latitude = modalBackdrop.querySelector('#placeLatitudeInput');
        const longitude = modalBackdrop.querySelector('#placeLongitudeInput');
        if (latitude) latitude.value = draft.coordinateText.latitude;
        if (longitude) longitude.value = draft.coordinateText.longitude;
        draft.disclosures.coordinates = true;
        const details = modalBackdrop.querySelector('[data-place-coordinate-details]');
        if (details) details.open = true;
        updatePlaceEditorCoordinateUi();
    }
    else
    {
        draft.existingCandidateId = null;
        draft.name = suggestion.name;
        input.value = suggestion.name;
    }
    draft.query = draft.name;
    updatePlaceEditorDraftDirty(draft);
    updatePlaceEditorSelectionNotice();
    renderPlaceEditorDuplicateWarning();
    closePlaceEditorSuggestions();
}

function useExistingPlaceFromEditor(
    placeId
)
{
    const place =
        getPlace(
            placeId
        );

    if (
        !place
        || place.projectId
          !== currentProjectId()
    )
    {
        return;
    }

    const wasEditing =
        placeEditorDraft?.mode
          === 'edit';

    const completion =
        placeEditorCompletion;

    resetPlaceEditorDraft();

    closeModal({
        force: true
    });

    if (
        completion?.onComplete
    )
    {
        showToast(placesText('toasts.existingSelected'));

        requestAnimationFrame(
            () =>
            {
                completion.onComplete(
                    place,
                    {
                        usedExisting:
                  true
                    }
                );
            }
        );

        return;
    }

    state.selectedPlaceId =
        place.id;

    state.placesDetailOpen =
        false;

    renderPlaces();

    showToast(placesText(wasEditing ? 'toasts.existingOpened' : 'toasts.existingSelected'));
}

function setPlaceEditorNameError(message = '')
{
    const input = modalBackdrop.querySelector('#placeNameInput');
    const error = modalBackdrop.querySelector('#placeNameError');
    if (error) error.textContent = message;
    input?.setAttribute('aria-invalid', String(Boolean(message)));
}

function placeLocationKey(place)
{
    return JSON.stringify([storedPlaceCoordinateKey(place.coordinates),
        placeHasRadiusValue(place) ? Number(place.approximateRadiusMeters) : null]);
}

// Writes the given name, alternative names and location to a place, and keeps
// its sample provenance, import match and review decisions in step. Location is
// coordinates and approximateRadiusMeters together; a null radius means exact.
function writePlaceDetails(place, details)
{
    const isNew = place.name === undefined;
    const previousName = place.name;
    const previousAlternatives = placeAlternativeNames(place).slice();
    const previousLocation = placeLocationKey(place);
    if (!isNew && typeof invalidateGedcomPlaceMatch === 'function') invalidateGedcomPlaceMatch(place);
    if (Object.hasOwn(details, 'name')) place.name = details.name;
    place.alternativeNames = normalizePlaceAlternativeNames(details.alternativeNames || previousAlternatives, place.name);
    if (Object.hasOwn(details, 'coordinates'))
    {
        place.coordinates = clonePlaceEditorCoordinates(details.coordinates);
        if (details.approximateRadiusMeters === null) delete place.approximateRadiusMeters;
        else place.approximateRadiusMeters = details.approximateRadiusMeters;
    }
    if (!isNew)
    {
        if (place.name !== previousName) markBuiltInSampleFieldAuthored(place, 'name');
        place.alternativeNames.forEach((name, index) =>
        {
            if (name !== previousAlternatives[index]) markBuiltInSampleFieldAuthored(place, `alternativeNames.${index}`);
        });
        if (placeLocationKey(place) !== previousLocation)
            clearPlaceReviewDismissals(place.id, PLACE_REVIEW_COORDINATE_ISSUE_TYPES);
    }
    place.updatedAt = new Date().toISOString();
}

function commitPlaceEditorDraft()
{
    const draft = syncPlaceEditorDraftFromModal();
    if (!draft) return;
    const nameResult = validatePlaceEditorName(draft.name);
    if (!nameResult.valid)
    {
        setPlaceEditorNameError(nameResult.message);
        modalBackdrop.querySelector('#placeNameInput')?.focus();
        return;
    }
    draft.name = nameResult.value;
    const coordinateState = updatePlaceEditorCoordinateUi({ formatValues: true });
    if (!coordinateState?.valid)
    {
        const details = modalBackdrop.querySelector('[data-place-coordinate-details]');
        if (details) details.open = true;
        (modalBackdrop.querySelector('[aria-invalid="true"]') || modalBackdrop.querySelector('#placeLatitudeInput'))?.focus();
        return;
    }
    draft.coordinates = coordinateState.coordinates;
    draft.coordinateText = placeEditorCoordinateText(draft.coordinates);
    draft.approximateRadiusMeters = coordinateState.radiusMeters;
    draft.alternativeNames = normalizePlaceAlternativeNames(draft.alternativeNames, draft.name);
    const existing = draft.placeId ? getPlace(draft.placeId) : null;
    if (draft.mode === 'edit' && !existing)
    {
        setPlaceEditorNameError(placesText('editor.placeUnavailable'));
        return;
    }
    const projectId = existing?.projectId || requireActiveProjectId();
    if (!projectId) return;
    const place = existing || {
        id: uniquePlaceIdFromText(draft.name),
        projectId
    };
    const coordinatesChanged = Boolean(
        existing
        && storedPlaceCoordinateKey(existing.coordinates) !== storedPlaceCoordinateKey(draft.coordinates)
    );
    const radiusChanged = Boolean(
        existing
        && (placeHasRadiusValue(existing) !== (draft.approximateRadiusMeters !== null)
            || (placeHasRadiusValue(existing)
                && Number(existing.approximateRadiusMeters) !== draft.approximateRadiusMeters))
    );
    const marker = normalizePlaceMarker({ color: draft.markerColor, icon: draft.markerIcon });
    const markerChanged = JSON.stringify(normalizePlaceMarker(existing?.marker)) !== JSON.stringify(marker);
    const placeChanged = !existing
        || markerChanged
        || existing.name !== draft.name
        || JSON.stringify(existing.alternativeNames || []) !== JSON.stringify(draft.alternativeNames)
        || coordinatesChanged
        || radiusChanged;
    writePlaceDetails(place, {
        name: draft.name,
        alternativeNames: draft.alternativeNames,
        coordinates: draft.coordinates,
        approximateRadiusMeters: draft.approximateRadiusMeters
    });
    if (marker) place.marker = marker;
    else delete place.marker;
    if (!existing) sampleData.places.unshift(place);
    if (placeChanged && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId,
            category: 'place',
            action: existing ? 'updated' : 'added',
            module: 'Places',
            targetId: place.id,
            targetType: 'place',
            label: place.name
        });
    }
    markPrototypeSessionEdited(projectId, ['places'], { placeReferences: false });
    state.selectedPlaceId =
        place.id;

    const completion =
        placeEditorCompletion;

    // Newly created or repositioned places should be centered after the
    // map is rendered again. Geneograph completion callbacks are separate.
    if (!completion
        && state.activeModule === 'Places'
        && state.placesViewMode === 'map'
        && placeHasCoordinates(place))
    {
        placesMapRuntime.pendingFocusPlaceId = place.id;
    }

    resetPlaceEditorDraft();

    closeModal({
        force: true
    });

    showToast(placesText(existing ? 'toasts.placeUpdated' : 'toasts.placeCreated'));

    if (
        completion?.onComplete
    )
    {
        requestAnimationFrame(
            () =>
            {
                completion.onComplete(
                    place,
                    {
                        created:
                  !existing
                    }
                );
            }
        );

        return;
    }

    renderPlaces();
}

function renderPlaceEditorModal(draft)
{
    const coordinateState = readPlaceEditorCoordinateState(
        draft.coordinateText.latitude,
        draft.coordinateText.longitude
    );

    const alternativeCount = normalizePlaceAlternativeNames(
        draft.alternativeNames,
        draft.name
    ).length;

    return `
        <div
          class="modal place-editor-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="placeModalTitle"

          data-place-editor>

          <div class="modal-header">
            <div>
              <h2 id="placeModalTitle">
                ${escapeHtml(placesText(draft.mode === 'edit' ? 'menu.edit' : 'editor.addPlace'))}
              </h2>
              <p>
                ${escapeHtml(placesText('editor.namesAndMapPositionAre'))}
              </p>
            </div>
            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(placesText('editor.close'))}">
              ${icon.close}
            </button>
          </div>

          <form id="placeForm" novalidate>
            <div class="modal-body form-grid place-editor-body">

              <div class="field full place-editor-place-field">
                <label for="placeNameInput">${escapeHtml(placesText('editor.place'))}</label>

                <p class="place-editor-support" id="placeNameSupport">
                  ${escapeHtml(placesText('editor.searchExistingPlacesOrMap'))}
                </p>

                <div class="place-editor-combobox" data-place-editor-combobox>
                  <input
                    id="placeNameInput"
                    value="${escapeHtml(placeEditorDisplayedName(draft, draft.name))}"
                    data-user-content
                    placeholder="${escapeHtml(placesText('editor.eGPawfordNorthYorkshire'))}"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded="false"
                    aria-controls="placeEditorSuggestions"
                    aria-describedby="placeNameSupport placeNameError"
                    aria-invalid="false"
                    autocomplete="off">

                  <div
                    class="place-editor-suggestions"
                    id="placeEditorSuggestions"
                    role="listbox"
                    aria-label="${escapeHtml(placesText('editor.placeSuggestions'))}"
                    hidden>
                  </div>
                </div>

                <span
                  class="place-editor-field-error"
                  id="placeNameError"
                  role="alert"></span>

                <div
                  class="place-editor-duplicate"
                  data-place-duplicate-warning
                  hidden>
                </div>
              </div>

              <p
                class="place-editor-selection-notice full"
                data-place-selection-notice
                hidden>
              </p>

              <section
                class="place-map-location full"
                aria-labelledby="placeMapLocationHeading">

                <h3 id="placeMapLocationHeading">
                  ${escapeHtml(placesText('editor.mapLocation'))}
                </h3>

                <div class="place-map-location-row">
                  <div class="place-map-status">
                    ${icon.mapPin}

                    <div class="place-map-status-copy">
                      <strong data-place-map-status></strong>
                      <span data-place-map-summary hidden></span>
                    </div>
                  </div>

                  <div class="place-map-location-actions">
                    <button
                      class="button secondary compact"
                      type="button"
                      data-place-choose-map>
                      ${escapeHtml(placesText(coordinateState.hasCoordinates ? 'editor.editOnMap' : 'editor.chooseOnMap'))}
                    </button>

                    <button
                      class="place-editor-text-action"
                      type="button"
                      data-place-remove-position
                      ${coordinateState.hasAnyValue ? '' : 'hidden'}>
                      ${escapeHtml(placesText('editor.removePosition'))}
                    </button>
                  </div>
                </div>

                <fieldset class="place-location-mode" data-place-location-mode
                  ${coordinateState.hasAnyValue || draft.locationMode === 'approximate' ? '' : 'hidden'}>
                  <legend>${escapeHtml(placesText('directory.positionAccuracy'))}</legend>
                  <div class="place-location-mode-options">
                    <label>
                      <input type="radio" name="placeLocationMode" value="exact"
                        ${draft.locationMode !== 'approximate' ? 'checked' : ''}>
                      ${escapeHtml(placesText('directory.exactPoint'))}
                    </label>
                    <label>
                      <input type="radio" name="placeLocationMode" value="approximate"
                        ${draft.locationMode === 'approximate' ? 'checked' : ''}>
                      ${escapeHtml(placesText('directory.approximateArea'))}
                    </label>
                  </div>
                </fieldset>

                <div class="place-approximate-radius"
                  data-place-radius-field ${draft.locationMode === 'approximate' ? '' : 'hidden'}>
                  <label for="placeApproximateRadiusInput">${escapeHtml(placesText('directory.radiusKm'))}</label>
                  <input id="placeApproximateRadiusInput" type="text"
                    inputmode="decimal" autocomplete="off" spellcheck="false"
                    maxlength="16" value="${escapeHtml(draft.radiusText)}"
                    placeholder="2.5" aria-describedby="placeRadiusHelp placeRadiusError">
                  <p id="placeRadiusHelp">${escapeHtml(placesText('inspector.theCircleMarksAPossible'))}</p>
                  <span class="place-coordinate-error" id="placeRadiusError"
                    role="alert" aria-live="polite"></span>
                </div>

                <p
                  class="place-coordinate-help"
                  data-place-map-unavailable
                  role="status"
                  aria-live="polite"
                  hidden></p>

                <details
                  class="field full places-editor-disclosure"
                  data-place-coordinate-details
                  ${draft.disclosures.coordinates || !coordinateState.valid ? 'open' : ''}>

                  <summary>
                    <span class="places-editor-disclosure-summary-label">
                      ${escapeHtml(placesText('editor.advancedCoordinates'))}
                    </span>
                    <span class="places-editor-disclosure-chevron" aria-hidden="true">
                      ${icon.chevron}
                    </span>
                  </summary>

                  <p class="place-coordinate-help" id="placeCoordinateHelp">
                    ${escapeHtml(placesText('editor.enterDecimalDegreesLatitudeMust'))}
                  </p>

                  <div class="place-coordinate-fields">
                    <label for="placeLatitudeInput">
                      ${escapeHtml(placesText('editor.latitude'))}
                      <input
                        id="placeLatitudeInput"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        spellcheck="false"
                        maxlength="24"
                        value="${escapeHtml(draft.coordinateText.latitude)}"
                        placeholder="53.959400"
                        aria-describedby="placeCoordinateHelp placeCoordinateError">
                    </label>

                    <label for="placeLongitudeInput">
                      ${escapeHtml(placesText('editor.longitude'))}
                      <input
                        id="placeLongitudeInput"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        spellcheck="false"
                        maxlength="24"
                        value="${escapeHtml(draft.coordinateText.longitude)}"
                        placeholder="-1.082000"
                        aria-describedby="placeCoordinateHelp placeCoordinateError">
                    </label>

                    <button
                      class="place-coordinate-copy-button"
                      type="button"
                      data-place-copy-coordinates
                      aria-label="${escapeHtml(placesText('directory.copyCoordinates'))}"
                      title="${escapeHtml(placesText('directory.copyCoordinates'))}"
                      ${coordinateState.hasCoordinates ? '' : 'disabled'}>
                      ${icon.copy}
                    </button>
                  </div>
                  <span
                    class="place-coordinate-error"
                    id="placeCoordinateError"
                    role="alert"
                    aria-live="polite"></span>
                </details>
              </section>

              <details
                class="field full places-editor-disclosure"
                data-place-alternative-details
                ${draft.disclosures.alternativeNames ? 'open' : ''}>

                <summary>
                  <span class="places-editor-disclosure-summary-label">
                    ${escapeHtml(placesText('editor.historicalAlternativeNames'))}
                    <span data-place-alternative-count>
                      ${alternativeCount ? ` · ${alternativeCount}` : ''}
                    </span>
                  </span>
                  <span class="places-editor-disclosure-chevron" aria-hidden="true">
                    ${icon.chevron}
                  </span>
                </summary>

                <p class="place-editor-support">
                  ${escapeHtml(placesText('editor.enterOneFullHistoricalOr'))}
                </p>

                <label for="placeAlternativeNamesInput">
                  ${escapeHtml(placesText('editor.alternativeNames'))}
                </label>
                <textarea id="placeAlternativeNamesInput" data-user-content
                  placeholder="${escapeHtml(placesText('editor.alternativeNamesExample'))}">${escapeHtml(
                    draft.alternativeNames.map(name => placeEditorDisplayedName(draft, name)).join('\n')
                )}</textarea>
              </details>

              ${renderPlaceEditorMarkerSection(draft)}

            </div>

            <div class="modal-footer">
              <button class="button secondary" type="button" data-close>
                ${escapeHtml(placesText('directory.cancel'))}
              </button>
              <button class="button primary" type="submit">
                ${escapeHtml(placesText(draft.mode === 'edit' ? 'editor.saveChanges' : 'editor.createPlace'))}
              </button>
            </div>
          </form>
        </div>
      `;
}

function renderPlaceEditorMarkerPreview(draft)
{
    const iconName = PLACE_MARKER_ICONS[draft.markerIcon] || '';
    return `<span class="place-editor-marker-preview" data-place-marker-preview aria-hidden="true">
        <span class="map-place-marker${draft.markerColor ? ' has-color' : ''}"
            ${draft.markerColor ? `style="${placeMapColorStyle(draft.markerColor, 'pin')}"` : ''}>
            <span class="map-place-marker-glyph">${iconName ? icon[iconName] : ''}</span>
        </span></span>`;
}

// Optional pin colour and icon. Native radios keep it keyboard and screen-reader friendly.
function renderPlaceEditorMarkerSection(draft)
{
    const colorOption = (value, label, swatch) => `<label class="place-editor-marker-swatch" title="${escapeHtml(label)}">
        <input type="radio" name="placeMarkerColor" value="${value}" ${draft.markerColor === value ? 'checked' : ''}>
        <span class="sr-only">${escapeHtml(label)}</span>${swatch}</label>`;
    const iconOption = (value, label, glyph) => `<label class="place-editor-marker-icon" title="${escapeHtml(label)}">
        <input type="radio" name="placeMarkerIcon" value="${value}" ${draft.markerIcon === value ? 'checked' : ''}>
        <span class="place-editor-marker-icon-glyph" aria-hidden="true">${glyph}</span><span class="sr-only">${escapeHtml(label)}</span></label>`;
    return `<details class="field full places-editor-disclosure" data-place-marker-details ${draft.disclosures.marker ? 'open' : ''}>
        <summary>
          <span class="places-editor-disclosure-summary-label">${escapeHtml(placesText('editor.marker.title'))}${renderPlaceEditorMarkerPreview(draft)}</span>
          <span class="places-editor-disclosure-chevron" aria-hidden="true">${icon.chevron}</span>
        </summary>
        <p class="place-editor-support">${escapeHtml(placesText('editor.marker.description'))}</p>
        <fieldset class="place-editor-marker-options">
          <legend>${escapeHtml(placesText('editor.marker.color'))}</legend>
          ${colorOption('', placesText('editor.marker.none'), '<span class="place-editor-marker-default" aria-hidden="true"></span>')}
          ${PLACE_COLOR_SLOTS.map(slot => colorOption(slot, placesText('editor.marker.colorNumber', { number: slot }),
            `<span class="places-color-swatch" style="${placeMapColorStyle(slot)}" aria-hidden="true"></span>`)).join('')}
        </fieldset>
        <fieldset class="place-editor-marker-options">
          <legend>${escapeHtml(placesText('editor.marker.icon'))}</legend>
          ${iconOption('', placesText('editor.marker.none'), '<span class="place-editor-marker-default" aria-hidden="true"></span>')}
          ${Object.entries(PLACE_MARKER_ICONS).map(([key, name]) => iconOption(key, placesText(`editor.marker.icons.${key}`), icon[name])).join('')}
        </fieldset>
      </details>`;
}

function showPlaceEditorMapFallback(message = placesText('editor.mapFallback'))
{
    const root = modalBackdrop.querySelector('[data-place-editor]');
    const status = root?.querySelector('[data-place-map-unavailable]');
    if (status)
    {
        status.hidden = false;
        status.textContent = message;
    }
    const details = root?.querySelector('[data-place-coordinate-details]');
    if (details) details.open = true;
}

function restorePlaceEditorReviewContext(draft)
{
    const context = draft?.reviewContext;
    if (!context) return;
    draft.reviewContext = null;
    if (state.activeModule !== 'Places') return;
    state.placesView = 'review';
    state.placesSearch = context.search;
    state.placesViewMode = context.viewMode;
    renderPlaces();
}

async function startPlaceEditorMapSelection()
{
    const draft = syncPlaceEditorDraftFromModal();
    if (!draft) return;
    if (!placesMapAdapter.supportedProtocol())
    {
        showPlaceEditorMapFallback();
        return;
    }
    const originalView = state.placesViewMode;
    leavePlacesReviewForMapEditing(draft);
    if (!placesMapReady() || !placesMapRuntime.host?.isConnected)
    {
        const status = modalBackdrop.querySelector('[data-place-map-unavailable]');
        const button = modalBackdrop.querySelector('[data-place-choose-map]');
        if (status)
        {
            status.hidden = false;
            status.textContent = placesText('editor.loadingInteractiveMap');
        }
        if (button) button.disabled = true;
        if (draft.reviewContext || !placesMapRuntime.host?.isConnected)
        {
            placesMapRuntime.status = 'loading';
            state.placesViewMode = 'map';
            if (draft.reviewContext) renderPlaces();
            else renderPlacesMain();
        }
        const ready = await waitForPlacesMapReady();
        if (placeEditorDraft !== draft || !modalBackdrop.querySelector('[data-place-editor]'))
        {
            restorePlaceEditorReviewContext(draft);
            return;
        }
        if (button) button.disabled = false;
        if (!ready || !placesMapReady())
        {
            if (draft.reviewContext) restorePlaceEditorReviewContext(draft);
            else if (originalView === 'list')
            {
                state.placesViewMode = 'list';
                destroyPlacesMap();
                renderPlacesMain();
            }
            showPlaceEditorMapFallback();
            return;
        }
    }
    draft.mapSession = placeEditorMapSessionFor(draft, { returnToModal: true });
    clearTimeout(placeGeocoderTimer);
    placeGeocoderController?.abort();
    closeModal({ force: true, preservePlaceEditor: true });
    requestAnimationFrame(() =>
    {
        if (placeEditorDraft !== draft || state.activeModule !== 'Places') return;
        if (!placesMapReady())
        {
            restorePlaceEditorReviewContext(draft);
            openPlaceModal(draft.placeId, { draft });
            showPlaceEditorMapFallback();
            return;
        }
        if (draft.mode === 'edit') enterPlacesMapMoveMode(draft.placeId);
        else enterPlacesMapAddMode();
    });
}

function bindPlaceEditor()
{
    const draft =
        placeEditorDraft;

    const root =
        modalBackdrop.querySelector(
            '[data-place-editor]'
        );

    const input =
        root?.querySelector(
            '#placeNameInput'
        );

    if (
        !draft
        || !root
        || !input
    )
    {
        return;
    }

    /*
      * The editor focuses the Place field when the
      * modal opens. Do not treat that programmatic
      * focus as a request to open suggestions.
      */
    let suppressInitialSuggestionOpen =
        true;
    let openBeforePointer = null;

    input.addEventListener(
        'pointerdown',
        () =>
        {
            suppressInitialSuggestionOpen =
                false;
            openBeforePointer = input.getAttribute('aria-expanded') === 'true';
        }
    );

    input.addEventListener(
        'focus',
        () =>
        {
            if (
                !suppressInitialSuggestionOpen
            )
            {
                renderPlaceEditorSuggestions();
            }
        }
    );

    input.addEventListener(
        'click',
        () =>
        {
            const wasOpen = openBeforePointer;
            openBeforePointer = null;
            if (wasOpen === true)
            {
                closePlaceEditorSuggestions();
            }
            else if (input.getAttribute('aria-expanded') !== 'true')
            {
                renderPlaceEditorSuggestions();
            }
        }
    );
    input.addEventListener('input', () =>
    {
        draft.name = placeEditorCanonicalName(draft, input.value, [draft.original.name]);
        draft.query = input.value;
        draft.searchTouched = true;
        draft.selectedSuggestion = null;
        draft.existingCandidateId = null;
        draft.dismissedDuplicateId = null;
        setPlaceEditorNameError();
        updatePlaceEditorDraftDirty(draft);
        renderPlaceEditorDuplicateWarning();
        renderPlaceEditorSuggestions();
        schedulePlaceEditorMapSearch(input.value);
    });
    input.addEventListener('keydown', event =>
    {
        const count = draft.renderedSuggestions.length;
        if (event.key === 'ArrowDown' && count)
        {
            event.preventDefault();
            draft.activeSuggestionIndex = (draft.activeSuggestionIndex + 1 + count) % count;
            updatePlaceEditorActiveSuggestion();
        }
        else if (event.key === 'ArrowUp' && count)
        {
            event.preventDefault();
            draft.activeSuggestionIndex = (draft.activeSuggestionIndex - 1 + count) % count;
            updatePlaceEditorActiveSuggestion();
        }
        else if (event.key === 'Enter')
        {
            if (draft.activeSuggestionIndex >= 0)
            {
                event.preventDefault();
                selectPlaceEditorSuggestion(draft.activeSuggestionIndex);
            }
            else closePlaceEditorSuggestions();
        }
        else if (event.key === 'Escape')
        {
            event.stopPropagation();
            closePlaceEditorSuggestions();
        }
        else if (event.key === 'Tab')
        {
            closePlaceEditorSuggestions();
        }
    });
    root.querySelector('[data-place-editor-combobox]')?.addEventListener('focusout', () => setTimeout(() =>
    {
        if (!root.querySelector('[data-place-editor-combobox]')?.contains(document.activeElement)) closePlaceEditorSuggestions();
    }, 0));
    root.querySelector('#placeEditorSuggestions')?.addEventListener('mousedown', event => event.preventDefault());
    root.querySelector('#placeEditorSuggestions')?.addEventListener('click', event =>
    {
        const option = event.target.closest('[data-place-editor-option]');
        if (option) selectPlaceEditorSuggestion(option.dataset.placeEditorOption);
        if (event.target.closest('[data-place-editor-retry]')) schedulePlaceEditorMapSearch(input.value, { immediate: true });
    });
    root.querySelector('#placeAlternativeNamesInput')?.addEventListener('input', () =>
    {
        draft.dismissedDuplicateId = null;
        updatePlaceEditorAlternativeSummary();
        renderPlaceEditorDuplicateWarning();
    });
    root.querySelectorAll('details').forEach(details => details.addEventListener('toggle', () =>
    {
        if (details.matches('[data-place-alternative-details]')) draft.disclosures.alternativeNames = details.open;
        if (details.matches('[data-place-coordinate-details]')) draft.disclosures.coordinates = details.open;
        if (details.matches('[data-place-marker-details]')) draft.disclosures.marker = details.open;
    }));
    root.querySelectorAll('[name="placeMarkerColor"], [name="placeMarkerIcon"]').forEach(input =>
        input.addEventListener('change', () =>
        {
            draft.markerColor = root.querySelector('[name="placeMarkerColor"]:checked')?.value || '';
            draft.markerIcon = root.querySelector('[name="placeMarkerIcon"]:checked')?.value || '';
            updatePlaceEditorDraftDirty(draft);
            const preview = root.querySelector('[data-place-marker-preview]');
            if (preview) preview.outerHTML = renderPlaceEditorMarkerPreview(draft);
        }));
    root.querySelectorAll('[name="placeLocationMode"]').forEach(input =>
    {
        input.addEventListener('change', () =>
        {
            draft.dismissedDuplicateId = null;
            updatePlaceEditorCoordinateUi();
            renderPlaceEditorDuplicateWarning();
        });
    });
    root.querySelector('#placeApproximateRadiusInput')?.addEventListener('input', () =>
    {
        draft.dismissedDuplicateId = null;
        updatePlaceEditorCoordinateUi();
        renderPlaceEditorDuplicateWarning();
    });
    root.querySelector('#placeApproximateRadiusInput')?.addEventListener('blur', () =>
        updatePlaceEditorCoordinateUi({ formatValues: true })
    );
    ['#placeLatitudeInput', '#placeLongitudeInput'].forEach(selector =>
    {
        root.querySelector(selector)?.addEventListener('input', () =>
        {
            draft.selectedSuggestion = null;
            draft.dismissedDuplicateId = null;
            updatePlaceEditorSelectionNotice();
            updatePlaceEditorCoordinateUi();
            renderPlaceEditorDuplicateWarning();
        });
        root.querySelector(selector)?.addEventListener('blur', () => updatePlaceEditorCoordinateUi({ formatValues: true }));
    });
    root.querySelector('[data-place-copy-coordinates]')?.addEventListener('click', async () =>
    {
        const result = updatePlaceEditorCoordinateUi({ formatValues: true });
        if (!result?.hasCoordinates) return;
        const text = `${result.coordinates.lat.toFixed(6)}, ${result.coordinates.lng.toFixed(6)}`;
        try
        {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(text);
            showToast(placesText('toasts.coordinatesCopied'));
        }
        catch
        {
            showToast(text);
        }
    });
    root.querySelector('[data-place-remove-position]')?.addEventListener('click', () =>
    {
        root.querySelector('#placeLatitudeInput').value = '';
        root.querySelector('#placeLongitudeInput').value = '';
        const exact = root.querySelector('[name="placeLocationMode"][value="exact"]');
        if (exact) exact.checked = true;
        const radius = root.querySelector('#placeApproximateRadiusInput');
        if (radius) radius.value = '';

        draft.selectedSuggestion = null;
        draft.dismissedDuplicateId = null;

        updatePlaceEditorSelectionNotice();
        updatePlaceEditorCoordinateUi();
        renderPlaceEditorDuplicateWarning();

        root.querySelector('[data-place-choose-map]')?.focus({
            preventScroll: true
        });
    });
    root.querySelector('[data-place-choose-map]')?.addEventListener('click', startPlaceEditorMapSelection);
    root.querySelector('[data-place-duplicate-warning]')?.addEventListener('click', event =>
    {
        const existingId = event.target.closest('[data-place-use-existing]')
            ?.dataset.placeUseExisting;
        if (existingId && draft.mode === 'add')
        {
            useExistingPlaceFromEditor(existingId);
            return;
        }

        const ignoreId = event.target.closest('[data-place-duplicate-ignore]')
            ?.dataset.placeDuplicateIgnore;
        if (ignoreId)
        {
            draft.dismissedDuplicateId = ignoreId;
            draft.existingCandidateId = null;
            renderPlaceEditorDuplicateWarning();
            input.focus({ preventScroll: true });
            return;
        }

        const detailsButton = event.target.closest('[data-place-duplicate-details]');
        if (detailsButton)
        {
            const panel = root.querySelector('#placeDuplicateReview');
            if (panel)
            {
                panel.hidden = !panel.hidden;
                detailsButton.setAttribute('aria-expanded', String(!panel.hidden));
            }
            return;
        }

        const mergeId = event.target.closest('[data-place-review-merge]')?.dataset.placeReviewMerge;
        if (mergeId && draft.mode === 'edit')
        {
            syncPlaceEditorDraftFromModal();
            if (updatePlaceEditorDraftDirty(draft))
            {
                showToast(placesText('editor.saveOrDiscardYourChanges'));
                return;
            }
            const completion = placeEditorCompletion;
            resetPlaceEditorDraft();
            closeModal({ force: true });
            openPlaceMergeModal(draft.placeId, mergeId, { onComplete: completion?.onComplete });
        }
    });
    root.querySelector('#placeForm')?.addEventListener('submit', event =>
    {
        event.preventDefault();
        commitPlaceEditorDraft();
    });
    updatePlaceEditorAlternativeSummary();
    updatePlaceEditorCoordinateUi();
    updatePlaceEditorSelectionNotice();
    renderPlaceEditorDuplicateWarning();
    requestAnimationFrame(
        () =>
        {
            input.focus({
                preventScroll: true
            });

            suppressInitialSuggestionOpen =
                false;
        }
    );
}

function openPlaceModal(
    placeId = null,
    {
        initialCoordinates = null,
        draft = null,
        completion = undefined,
        modalOpener = openModal
    } = {}
)
{
    const mode =
        placeId
            ? 'edit'
            : 'add';

    if (draft)
    {
        placeEditorDraft =
            draft;
    }
    else if (
        !placeEditorDraft
        || placeEditorDraft.mode
          !== mode
        || placeEditorDraft.placeId
          !== placeId
    )
    {
        resetPlaceEditorDraft();

        placeEditorDraft =
            createPlaceEditorDraft(
                placeId,
                {
                    initialCoordinates
                }
            );
    }
    else if (initialCoordinates)
    {
        placeEditorDraft.coordinates =
            clonePlaceEditorCoordinates(
                initialCoordinates
            );

        placeEditorDraft.coordinateText =
            placeEditorCoordinateText(
                placeEditorDraft.coordinates
            );
    }

    if (!placeEditorDraft)
    {
        return;
    }
    if (
        completion !== undefined
    )
    {
        placeEditorCompletion =
            completion;
    }

    placeEditorDraft.mapSession =
        null;

    modalOpener(
        renderPlaceEditorModal(
            placeEditorDraft
        )
    );

    // Closing the editor drops its draft unless the caller keeps it, and a
    // cancelled close tells the code that asked for the place.
    modalBackdrop.onCleanup = ({ force = false, preservePlaceEditor = false }) =>
    {
        if (preservePlaceEditor) return null;
        const completion = force ? null : placeEditorCompletion;
        resetPlaceEditorDraft();
        return completion?.onCancel ? () => completion.onCancel() : null;
    };
    bindPlaceEditor();
}

function openPlaceModalForCoordinateReview(placeId)
{
    resetPlaceEditorDraft();
    const draft = createPlaceEditorDraft(placeId);
    if (!draft) return;
    draft.disclosures.coordinates = true;
    openPlaceModal(placeId, { draft });
    requestAnimationFrame(() =>
    {
        const invalidInput = modalBackdrop.querySelector('[data-place-coordinate-details] [aria-invalid="true"]');
        (invalidInput || modalBackdrop.querySelector('#placeLatitudeInput'))?.focus({ preventScroll: true });
    });
}
function openDeletePlaceModal(placeId, { returnToEditor = false, unlinkedOnly = false } = {})
{
    const place = getPlace(placeId);
    if (!place || place.projectId !== currentProjectId()) return;
    const projectId = place.projectId;
    if (unlinkedOnly && placeLiveReferenceCount(place))
    {
        showToast(placesText('editor.thisPlaceIsNowLinked'));
        renderPlaces();
        return;
    }
    const returnAttribute = returnToEditor && placeEditorDraft ? ' data-return-to-place-editor' : '';
    const text = key => escapeHtml(placesText(`deletePlace.${key}`));
    openModal(`<div class="modal" role="dialog" aria-modal="true" aria-labelledby="deletePlaceTitle" data-place-delete-confirm${returnAttribute}>
        <div class="modal-header"><div><h2 id="deletePlaceTitle">${text('title')}</h2><p>${escapeHtml(i18nT('common:delete.cannotUndo'))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="modal-body place-delete-confirm"><strong data-user-content>${escapeHtml(placeLocalizedDisplayText(place))}</strong>
          <ul><li>${text('links')}</li><li>${text('recordsRemain')}</li><li>${text('mentions')}</li></ul></div>
        <div class="modal-footer"><button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button danger" type="button" data-confirm-delete-place>${escapeHtml(i18nT('common:delete.confirm'))}</button></div></div>`);
    // Cancelling a delete started in the editor goes back to the editor.
    if (returnAttribute) modalBackdrop.beforeClose = () =>
    {
        if (!placeEditorDraft) return true;
        openPlaceModal(placeEditorDraft.placeId, { draft: placeEditorDraft });
        return false;
    };
    modalBackdrop.querySelector('[data-confirm-delete-place]')?.addEventListener('click', () =>
    {
        if (!deleteSavedPlace(placeId, { unlinkedOnly, projectId }))
        {
            closeModal();
            if (currentProjectId() === projectId) renderPlaces();
            showToast(placesText('editor.thisPlaceIsNowLinked2'));
            return;
        }
        resetPlaceEditorDraft();

        state.selectedPlaceId = projectPlaces()[0]?.id || null;

        closeModal();
        if (state.placesView === 'review') rerenderPlacesReviewAfterAction('', 'unlinked');
        else renderPlaces();

        showToast(placesText('toasts.placeDeleted'));
    });
}

function placeMergeLocationLabel(place)
{
    const coordinates = normalizePlaceCoordinates(place);
    const position = coordinates ? `${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}` : placesText('editor.noPositionSet');
    return `${position}${placeHasRadiusValue(place) ? ` · ${formatPlaceRadius(place.approximateRadiusMeters)}` : ''}`;
}

function placeMergeFieldText(key, value, places = [])
{
    // Values copied from either place show that place's displayed sample text.
    const display = text => places.map(place => placeEditorDisplayedName({ mode: 'edit', placeId: place.id }, text))
        .find(shown => shown !== text) ?? text;
    if (key === 'name' && typeof value === 'string') return display(value);
    if (key === 'alternativeNames' && Array.isArray(value))
        return value.length ? value.map(display).join(', ') : placesText('editor.noValue');
    if (key === 'coordinates')
    {
        const point = normalizePlaceCoordinates({ coordinates: value });
        return point ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}` : placesText('editor.noPositionSet');
    }
    if (key === 'approximateRadiusMeters')
        return validPlaceRadiusMeters(value) ? formatPlaceRadius(value) : placesText('editor.noValue');
    if (key === 'marker')
    {
        const marker = normalizePlaceMarker(value);
        if (!marker) return placesText('editor.noValue');
        return placesText('editor.marker.mergeValue', {
            color: marker.color ? placesText('editor.marker.colorNumber', { number: marker.color }) : placesText('editor.marker.none'),
            icon: marker.icon ? placesText(`editor.marker.icons.${marker.icon}`) : placesText('editor.marker.none')
        });
    }
    if (Array.isArray(value)) return value.length ? value.join(', ') : placesText('editor.noValue');
    if (!placeMergeValuePresent(value)) return placesText('editor.noValue');
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
}

function openPlaceMergeModal(leftId, rightId, { onComplete = null } = {})
{
    const left = getPlace(leftId);
    const right = getPlace(rightId);
    if (!matchDuplicatePlaces(left, right) || left.projectId !== currentProjectId()) return;

    const mergeDraft = { keepId: '', fields: {} };
    const placeCard = place => `<button class="place-merge-card" type="button"
        data-place-merge-survivor="${escapeHtml(place.id)}" aria-pressed="false">
        <span class="place-merge-card-status" data-place-merge-status></span>
        <strong data-user-content>${escapeHtml(placeLocalizedDisplayText(place))}</strong>
        <small>${escapeHtml(placeMergeLocationLabel(place))}</small>
        ${placeAlternativeNames(place).length ? `<small data-user-content>${escapeHtml(placeDisplayAlternativeNames(place).join(', '))}</small>` : ''}
        <small>${escapeHtml(placesText('directory.linkedRecords'))}: ${placeReviewConnectionTotal(place)}</small>
    </button>`;

    openModal(`<div class="modal place-merge-modal" role="dialog" aria-modal="true" aria-labelledby="placeMergeTitle">
        <div class="modal-header"><div><h2 id="placeMergeTitle">${escapeHtml(placesText('editor.mergePlaces'))}</h2>
        <p>${escapeHtml(placesText('editor.chooseThePlaceToKeep'))}</p></div>
        <button class="close-button" type="button" data-close aria-label="${escapeHtml(placesText('editor.close'))}">${icon.close}</button></div>
        <div class="modal-body">
            <div class="place-merge-pair" role="group" aria-label="${escapeHtml(placesText('editor.keepThisPlace'))}">
                ${placeCard(left)}${placeCard(right)}
            </div>
            <div class="place-merge-fields" data-place-merge-fields></div>
        </div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(placesText('directory.cancel'))}</button>
            <button class="button danger" type="button" data-place-merge-confirm disabled>${escapeHtml(placesText('editor.mergePlaces'))}</button>
        </div></div>`);

    const root = modalBackdrop.querySelector('.place-merge-modal');
    const host = root.querySelector('[data-place-merge-fields]');
    const confirm = root.querySelector('[data-place-merge-confirm]');
    const fieldKeys = ['name', 'alternativeNames', 'coordinates', 'approximateRadiusMeters',
        ...placeMergeEditableFieldKeys(left, right)];
    const fieldLabel = key => ({
        name: placesText('editor.place'), alternativeNames: placesText('editor.historicalAlternativeNames'),
        coordinates: placesText('editor.mapLocation'), approximateRadiusMeters: placesText('editor.approximateRadius'),
        marker: placesText('editor.marker.title')
    })[key] || key;
    const choicesFor = (keep, removed) =>
    {
        const fields = { ...mergeDraft.fields };
        for (const key of ['coordinates', 'approximateRadiusMeters', ...placeMergeConflictingFields(keep, removed)])
            if (!fields[key]) fields[key] = 'keep';
        return fields;
    };
    const render = () =>
    {
        root.querySelectorAll('[data-place-merge-survivor]').forEach(card =>
        {
            const selected = card.dataset.placeMergeSurvivor === mergeDraft.keepId;
            card.classList.toggle('is-selected', selected);
            card.setAttribute('aria-pressed', String(selected));
            card.querySelector('[data-place-merge-status]').textContent = !mergeDraft.keepId
                ? placesText('editor.chooseToKeep')
                : placesText(selected ? 'editor.selectedToKeep' : 'editor.willBeMerged');
        });
        const keep = mergeDraft.keepId && getPlace(mergeDraft.keepId);
        const removed = keep && getPlace(keep.id === leftId ? rightId : leftId);
        if (!keep || !removed)
        {
            host.innerHTML = `<p class="place-merge-prompt">${escapeHtml(placesText('editor.selectThePlaceToKeep'))}</p>`;
            confirm.disabled = true;
            return;
        }
        const fields = choicesFor(keep, removed);
        const result = placeMergeFieldResult(keep, removed, { locationChoice: 'keep', fieldChoices: fields });
        const invalid = !result;
        host.innerHTML = `<h3>${escapeHtml(placesText('editor.fieldsToMerge'))}</h3>
            ${fieldKeys.map(key =>
            {
                const current = keep[key];
                const incoming = removed[key];
                const keepLeft = keep.id === leftId;
                const copied = mergeDraft.fields[key] === 'remove';
                const different = JSON.stringify(current ?? null) !== JSON.stringify(incoming ?? null);
                const autoFilled = !placeMergeValuePresent(current) && placeMergeValuePresent(incoming);
                const value = result ? result[key] : copied || autoFilled ? incoming : current;
                const copyLabel = `${placesText('editor.copyToSurvivingPlace')}: ${fieldLabel(key)}`;
                const resetLabel = `${placesText('editor.keepOriginalValue')}: ${fieldLabel(key)}`;
                const canCopy = different && !(autoFilled && !copied)
                    && (key !== 'name' || placeMergeValuePresent(incoming));
                const valueCell = (place, destination) => `<div class="place-merge-value ${destination ? `is-survivor ${copied || autoFilled ? 'is-updated' : ''}` : ''}"
                    ${destination ? `data-place-merge-destination="${escapeHtml(key)}" aria-live="polite"` : ''} data-user-content>
                    ${escapeHtml(placeMergeFieldText(key, destination ? value : place[key], [left, right]))}
                </div>`;
                return `<section class="place-merge-field" data-place-merge-field="${escapeHtml(key)}">
                    <h4>${escapeHtml(fieldLabel(key))}</h4>
                    <div class="place-merge-field-values">
                        ${valueCell(left, keepLeft)}
                        <div class="place-merge-transfer">
                            <button class="place-merge-copy ${keepLeft ? 'is-left' : ''} ${copied ? 'is-selected' : ''}"
                                type="button" data-place-merge-copy="${escapeHtml(key)}"
                                aria-label="${escapeHtml(copyLabel)}" title="${escapeHtml(copyLabel)}"
                                aria-pressed="${copied}" ${canCopy ? '' : 'disabled'}>${icon.arrow}</button>
                            ${copied ? `<button class="place-merge-reset" type="button"
                                data-place-merge-reset="${escapeHtml(key)}"
                                aria-label="${escapeHtml(resetLabel)}" title="${escapeHtml(resetLabel)}">${icon.undo}</button>` : ''}
                        </div>
                        ${valueCell(right, !keepLeft)}
                    </div>
                </section>`;
            }).join('')}
            ${invalid ? `<p class="place-merge-error" role="alert">${escapeHtml(placesText('editor.theChosenLocationAndRadius'))}</p>` : ''}`;
        confirm.disabled = invalid;
    };

    root.addEventListener('click', event =>
    {
        const card = event.target.closest('[data-place-merge-survivor]');
        if (card)
        {
            mergeDraft.keepId = card.dataset.placeMergeSurvivor;
            mergeDraft.fields = {};
            render();
            card.focus({ preventScroll: true });
            return;
        }
        const copy = event.target.closest('[data-place-merge-copy]');
        const reset = event.target.closest('[data-place-merge-reset]');
        if (copy || reset)
        {
            const key = (copy || reset).dataset.placeMergeCopy || reset?.dataset.placeMergeReset;
            if (reset) delete mergeDraft.fields[key];
            else mergeDraft.fields[key] = 'remove';
            render();
            root.querySelector(`[data-place-merge-copy="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
        }
    });
    confirm.addEventListener('click', () =>
    {
        const keepId = mergeDraft.keepId;
        const removeId = keepId === leftId ? rightId : leftId;
        const keep = getPlace(keepId);
        const removed = getPlace(removeId);
        if (!keep || !removed || !matchDuplicatePlaces(keep, removed)
            || keep.projectId !== currentProjectId())
        {
            showToast(placesText('editor.thesePlacesAreNoLonger'));
            return;
        }
        const fields = choicesFor(keep, removed);
        if (!placeMergeFieldResult(keep, removed, { locationChoice: 'keep', fieldChoices: fields })
            || !mergeSavedPlaces(keepId, removeId, { locationChoice: 'keep', fieldChoices: fields }))
        {
            showToast(placesText('editor.thesePlacesCouldNotBe'));
            render();
            return;
        }
        closeModal({ force: true });
        if (state.activeModule === 'Places') renderPlaces();
        if (onComplete) requestAnimationFrame(() => onComplete(getPlace(keepId), { merged: true }));
        showToast(placesText('editor.placesMerged'));
    });
    render();
}

