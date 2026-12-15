/*
 * Places Origins view: the Places / Origins switch, the side panel, the map
 * note and the Origins map layer. Derivation lives in origins.js.
 */

function placesOriginsActive()
{
    return state.placesMapMode === 'origins' && state.placesView === 'all';
}

// What every Origins renderer reads, worked out once per call from the cached tree.
function placesOriginsState(projectId = currentProjectId())
{
    const view = placesOriginsView(projectId);
    const tree = derivePlacesOrigins(placesOriginsPersonId(projectId), projectId);
    const generations = placesOriginsGenerations(tree, view);
    const layout = placesOriginsLayout(tree, generations);
    if (view.branch > tree.branches.length || generations < 2) view.branch = 0;
    if (view.placeId && !layout.byPlace.has(view.placeId)) view.placeId = '';
    return { view, tree, generations, layout };
}

function placesOriginsPlaces(origins = placesOriginsState())
{
    return [...origins.layout.byPlace.values()].map(entry => entry.place);
}

function placesOriginsPlaceName(place)
{
    return placePrimaryName(placeDisplayRecord(place));
}

function placesOriginsPersonName(personId)
{
    const person = getPerson(personId);
    return person ? peopleDisplayPersonName(person) : '';
}

// Row labels ('names') and the Generations caption ('backTo') for one generation.
function placesOriginsGenerationText(group, generation)
{
    if (generation <= 3) return placesText(`origins.${group}.${generation}`);
    return placesText(`origins.${group}.great`, { count: generation - 2, generation });
}

function placesOriginsBranchRelation(roles)
{
    return placesText(`origins.relations.${roles[0] || 'parent'}.${roles[1] || 'parent'}`);
}

function placesOriginsSwatch(slot)
{
    return `<span class="places-journey-swatch" style="${placeJourneyColorStyle(slot)}" aria-hidden="true"></span>`;
}

function setPlacesMapMode(mode)
{
    const next = mode === 'origins' ? 'origins' : 'places';
    if (state.placesMapMode === next) return;
    if (placesMapRuntime.mode !== 'browse') cancelPlacesMapEditing();
    state.placesMapMode = next;
    if (next === 'origins')
    {
        state.placesViewMode = 'map';
        placesMapRuntime.pendingOriginsFit = true;
    }
    else
    {
        placesMapRuntime.pendingOriginsFit = false;
        const selected = getPlace(state.selectedPlaceId);
        if (placeHasCoordinates(selected)) placesMapRuntime.pendingFocusPlaceId = selected.id;
    }
    renderPlacesMain();
    fitPlacesMapToOriginsWhenReady();
}

// Origins fits the camera to its birthplaces whenever the person or generations change.
function fitPlacesMapToOriginsWhenReady()
{
    if (!placesOriginsActive() || !placesMapRuntime.pendingOriginsFit) return;
    waitForPlacesMapReady().then(ready =>
    {
        if (!ready || !placesOriginsActive() || !placesMapRuntime.pendingOriginsFit) return;
        placesMapRuntime.pendingOriginsFit = false;
        fitPlacesMap(placesOriginsPlaces());
    });
}

function renderPlacesMapModeSwitch()
{
    const modes = [['places', icon.mapPin], ['origins', icon.pedigreeView]];
    return `<div class="places-map-modes" role="group" aria-label="${escapeHtml(placesText('origins.modeLabel'))}">
        ${modes.map(([mode, glyph]) => `<button class="places-map-mode" type="button" data-places-map-mode="${mode}"
            aria-pressed="${state.placesMapMode === mode}">${glyph}<span>${escapeHtml(placesText(`origins.modes.${mode}`))}</span></button>`).join('')}
    </div>`;
}

function renderPlacesOriginsMapNote(origins = placesOriginsState())
{
    const focusName = placesOriginsPersonName(origins.tree.personId);
    if (!origins.layout.lines.length) return '';
    const gap = origins.layout.lines.some(line => line.skipped);
    return `<div class="places-origins-note" role="note">
        <span>${placesOriginsSwatch('neutral')}${escapeHtml(placesText('origins.note.lines', { name: focusName }))}</span>
        ${gap ? `<span>${placesOriginsSwatch('neutral').replace('places-journey-swatch', 'places-journey-swatch is-gap')}${escapeHtml(placesText('origins.note.gap'))}</span>` : ''}
    </div>`;
}

function renderPlacesOriginsHighlight(item, origins)
{
    const name = id => placesOriginsPersonName(id);
    if (item.key === 'allNear')
        return placesText('origins.highlights.allNear', { count: item.count, km: item.km, place: placesOriginsPlaceName(item.place) });
    if (item.key === 'branchNear')
        return placesText('origins.highlights.branchNear', { name: name(item.personId), km: item.km,
            place: placesOriginsPlaceName(item.place), count: item.generations });
    if (item.key === 'farthest')
        return placesText('origins.highlights.farthest', { place: placesOriginsPlaceName(item.place), km: item.km,
            from: placesOriginsPlaceName(origins.layout.focus.place) });
    if (item.key === 'countries')
        return placesText('origins.highlights.countries', { count: item.countries.length,
            list: item.countries.map(id => placeCountryLabel(id)).join(', ') });
    return placesText('origins.highlights.gap', { name: name(item.personId) });
}

function renderPlacesOriginsSelectedPlace(origins)
{
    const entry = origins.layout.byPlace.get(origins.view.placeId);
    if (!entry) return '';
    const people = entry.people.filter(node => node.generation > 0)
        .sort((left, right) => (right.year ?? -Infinity) - (left.year ?? -Infinity) || left.generation - right.generation);
    const focusHere = entry.people.some(node => node.generation === 0);
    return `<section class="places-origins-section places-origins-place" aria-labelledby="placesOriginsPlaceTitle">
        <h3 id="placesOriginsPlaceTitle" data-user-content>${escapeHtml(placesOriginsPlaceName(entry.place))}</h3>
        ${focusHere ? `<p class="places-origins-hint">${escapeHtml(placesText('origins.place.focusBornHere', { name: placesOriginsPersonName(origins.tree.personId) }))}</p>` : ''}
        ${people.length ? `<p class="places-origins-label">${escapeHtml(placesText('origins.place.bornHere'))}</p>
        <ul class="places-origins-people">${people.map(node => `<li>
            ${placesOriginsSwatch(node.branch ? placesOriginsBranchSlot(origins.tree, node.branch) : 'neutral')}
            <span data-user-content>${escapeHtml(placesOriginsPersonName(node.personId))}</span>
            <small>${escapeHtml(node.year ? String(node.year) : '')}</small></li>`).join('')}</ul>` : ''}
        <div class="places-origins-actions">
            <button type="button" class="button secondary compact" data-places-origins-open-place="${escapeHtml(entry.place.id)}">${escapeHtml(placesText('origins.place.open'))}</button>
            <button type="button" class="button secondary compact" data-places-origins-clear-place>${escapeHtml(placesText('origins.place.close'))}</button>
        </div>
    </section>`;
}

function renderPlacesOriginsInspector(origins = placesOriginsState())
{
    if (state.placesInspectorCollapsed) return renderPlacesInspectorRestoreButton();
    const { view, tree, generations, layout } = origins;
    const toolbar = `<div class="albums-detail-toolbar places-inspector-toolbar">
        ${sidePanelPinButton('people-collapse-button people-sidebar-toggle-icon albums-detail-collapse')}
        <span class="albums-detail-toolbar-spacer"></span></div>`;
    const focus = layout.focus;
    const focusName = placesOriginsPersonName(tree.personId);
    const head = `<section class="places-inspector-summary">
        <h2>${escapeHtml(placesText('origins.title'))}</h2>
        <p>${escapeHtml(focusName ? placesText('origins.subtitle', { name: focusName }) : placesText('origins.noPeople'))}</p></section>`;
    if (!focus) return `${toolbar}<div class="places-inspector-content">${head}</div>`;

    const person = getPerson(tree.personId);
    const born = !focus.mapped ? placesText('origins.focus.noBirthplace')
        : focus.year ? placesText('origins.focus.bornYearPlace', { year: focus.year, place: placesOriginsPlaceName(focus.place) })
            : placesText('origins.focus.bornPlace', { place: placesOriginsPlaceName(focus.place) });
    const focusCard = `<section class="places-origins-section">
        <div class="places-origins-focus">
            ${renderPersonAvatar(person, 'places-origins-avatar', { element: 'span' })}
            <div><strong data-user-content>${escapeHtml(focusName)}</strong><small>${escapeHtml(born)}</small></div>
            <button type="button" class="button secondary compact" data-places-origins-change aria-haspopup="dialog">${escapeHtml(placesText('origins.focus.change'))}</button>
        </div>
        <p class="places-origins-hint">${escapeHtml(placesText(view.personId ? 'origins.focus.chosen' : 'origins.focus.followsTree'))}
            ${view.personId ? `<button type="button" class="places-origins-link" data-places-origins-use-tree>${escapeHtml(placesText('origins.focus.useTree'))}</button>` : ''}</p>
    </section>`;

    if (!tree.maxGeneration)
        return `${toolbar}<div class="places-inspector-content">${head}${focusCard}
            <section class="places-origins-section"><p class="places-origins-hint">${escapeHtml(placesText('origins.noParents', { name: focusName }))}</p></section></div>`;

    const deepest = Math.min(tree.maxGeneration, PLACES_ORIGINS_MAX_GENERATIONS);
    const generationsSection = `<section class="places-origins-section" aria-labelledby="placesOriginsGenerationsTitle">
        <h3 id="placesOriginsGenerationsTitle">${escapeHtml(placesText('origins.generations'))}</h3>
        <div class="places-origins-pills" role="group" aria-labelledby="placesOriginsGenerationsTitle">
            ${Array.from({ length: deepest }, (_, index) => index + 1).map(count => `<button type="button" class="places-origins-pill"
                data-places-origins-generations="${count}" aria-pressed="${count === generations}"
                aria-label="${escapeHtml(placesOriginsGenerationText('backTo', count))}">${count}</button>`).join('')}
        </div>
        <p class="places-origins-hint">${escapeHtml(placesOriginsGenerationText('backTo', generations))}
            · ${escapeHtml(placesText('origins.counts', { count: layout.ancestors.length, mapped: layout.mapped.length }))}</p>
    </section>`;

    const highlights = placesOriginsHighlights(tree, layout);
    const highlightsSection = highlights.length ? `<section class="places-origins-section" aria-labelledby="placesOriginsHighlightsTitle">
        <h3 id="placesOriginsHighlightsTitle">${escapeHtml(placesText('origins.highlights.title'))}</h3>
        <ul class="places-origins-highlights">${highlights.map(item => `<li>${escapeHtml(renderPlacesOriginsHighlight(item, origins))}</li>`).join('')}</ul>
    </section>` : '';

    const branchSection = generations >= 2 && tree.branches.length ? `<section class="places-origins-section" aria-labelledby="placesOriginsBranchesTitle">
        <h3 id="placesOriginsBranchesTitle">${escapeHtml(placesText('origins.branches.title'))}</h3>
        <p class="places-origins-hint">${escapeHtml(placesText('origins.branches.hint'))}</p>
        <div class="places-origins-branches">${tree.branches.map((branch, index) =>
        {
            const members = layout.ancestors.filter(node => node.branch === index + 1);
            const countries = [...new Set(members.filter(node => node.mapped).map(node => placeCountryId(node.place)))];
            const where = countries.length ? countries.map(id => placeCountryLabel(id)).join(', ') : placesText('origins.branches.noBirthplaces');
            const active = view.branch === index + 1;
            return `<button type="button" class="places-origins-branch${view.branch && !active ? ' is-muted' : ''}"
                data-places-origins-branch="${index + 1}" aria-pressed="${active}">
                ${placesOriginsSwatch(branch.slot)}
                <span><strong data-user-content>${escapeHtml(placesOriginsPersonName(branch.personId))}</strong>
                <small>${escapeHtml([placesOriginsBranchRelation(branch.roles), placesText('origins.branches.people', { count: members.length }), where].join(' · '))}</small></span>
            </button>`;
        }).join('')}</div>
    </section>` : '';

    const rows = placesOriginsCountriesByGeneration(layout, generations);
    const bornInSection = `<section class="places-origins-section" aria-labelledby="placesOriginsBornInTitle">
        <h3 id="placesOriginsBornInTitle">${escapeHtml(placesText('origins.bornIn'))}</h3>
        <dl class="places-origins-generations">${rows.map(row => `<div>
            <dt>${escapeHtml(placesOriginsGenerationText('generationNames', row.generation))}</dt>
            <dd>${row.countries.map(item => `<span class="app-chip">${escapeHtml(placeCountryLabel(item.id))} ${item.count}</span>`).join('')}
                ${row.unknown ? `<span class="app-chip places-origins-unknown">${escapeHtml(placesText('origins.unknownBirthplace'))} ${row.unknown}</span>` : ''}</dd>
        </div>`).join('')}</dl>
    </section>`;

    const missing = layout.missing.length ? `<section class="places-origins-section">
        <p class="places-origins-missing">${icon.warning}<span>${escapeHtml(placesText('origins.missing', { count: layout.missing.length }))}</span></p>
    </section>` : '';

    return `${toolbar}<div class="places-inspector-content">${head}${renderPlacesOriginsSelectedPlace(origins)}${focusCard}
        ${generationsSection}${highlightsSection}${branchSection}${bornInSection}${missing}</div>`;
}

function rerenderPlacesOrigins({ fit = false, preserveScroll = true } = {})
{
    if (fit) placesMapRuntime.pendingOriginsFit = true;
    rerenderPlacesInspector({ preserveScroll });
    const note = main.querySelector('.places-origins-note');
    const nextNote = renderPlacesOriginsMapNote();
    if (note) note.outerHTML = nextNote || '';
    else if (nextNote) main.querySelector('#placesVectorMap')?.insertAdjacentHTML('afterend', nextNote);
    updatePlacesMapData(placesOriginsPlaces());
    fitPlacesMapToOriginsWhenReady();
}

function selectPlacesOriginsPlace(placeId)
{
    const view = placesOriginsView();
    view.placeId = view.placeId === placeId ? '' : placeId;
    rerenderPlacesOrigins({ preserveScroll: false });
    const inspector = main.querySelector('[data-places-inspector]');
    if (inspector) inspector.scrollTop = 0;
}

function bindPlacesMapModeSwitch(root = main)
{
    root.querySelectorAll('[data-places-map-mode]').forEach(button =>
        button.addEventListener('click', () => setPlacesMapMode(button.dataset.placesMapMode)));
}

function bindPlacesOriginsControls(root)
{
    if (!root || !placesOriginsActive()) return;
    const view = placesOriginsView();
    root.querySelector('[data-places-origins-change]')?.addEventListener('click', event =>
    {
        const projectId = currentProjectId();
        openSinglePersonPicker({
            parent: document.body,
            anchor: event.currentTarget,
            subtitle: placesText('origins.focus.pickerSubtitle'),
            candidates: placesJourneyPersonCandidates(projectId),
            onSelect: id =>
            {
                if (currentProjectId() !== projectId || !placesOriginsActive()) return;
                Object.assign(placesOriginsView(projectId), { personId: id, branch: 0, placeId: '' });
                rerenderPlacesOrigins({ fit: true });
            }
        });
    });
    root.querySelector('[data-places-origins-use-tree]')?.addEventListener('click', () =>
    {
        Object.assign(view, { personId: '', branch: 0, placeId: '' });
        rerenderPlacesOrigins({ fit: true });
    });
    root.querySelectorAll('[data-places-origins-generations]').forEach(button => button.addEventListener('click', () =>
    {
        view.generations = Number(button.dataset.placesOriginsGenerations);
        rerenderPlacesOrigins({ fit: true });
        main.querySelector(`[data-places-origins-generations="${view.generations}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelectorAll('[data-places-origins-branch]').forEach(button => button.addEventListener('click', () =>
    {
        const branch = Number(button.dataset.placesOriginsBranch);
        view.branch = view.branch === branch ? 0 : branch;
        rerenderPlacesOrigins();
        main.querySelector(`[data-places-origins-branch="${branch}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelector('[data-places-origins-clear-place]')?.addEventListener('click', () => selectPlacesOriginsPlace(view.placeId));
    root.querySelector('[data-places-origins-open-place]')?.addEventListener('click', event =>
    {
        const placeId = event.currentTarget.dataset.placesOriginsOpenPlace;
        view.placeId = '';
        state.placesMapMode = 'places';
        placesMapRuntime.pendingOriginsFit = false;
        state.selectedPlaceId = placeId;
        placesMapRuntime.pendingFocusPlaceId = placeId;
        renderPlacesMain();
        updatePlacesMapSelection(placeId, { focusMap: true });
    });
}

// ---- Map: pins and lines ----

// Pins carry how many ancestors were born at the place; the starting person's pin is green.
function placesOriginsMarkerContext()
{
    const origins = placesOriginsState();
    return { origins, palette: placeJourneyPalette(), journeys: { derived: [], stopsByPlace: new Map() }, colors: new Map(), dimOthers: false };
}

function paintPlacesOriginsMarker(marker, place, context)
{
    const element = marker?.getElement();
    if (!element) return;
    const { origins } = context;
    const entry = origins.layout.byPlace.get(place.id);
    const ancestors = entry ? entry.people.filter(node => node.generation > 0) : [];
    const isFocus = Boolean(entry?.people.some(node => node.generation === 0));
    const selected = origins.view.placeId === place.id;
    const branch = origins.view.branch;
    element.classList.toggle('is-selected', selected);
    element.classList.toggle('is-origins-focus', isFocus);
    element.classList.toggle('is-journey-stop', ancestors.length > 0);
    element.classList.toggle('is-dimmed', Boolean(branch) && !isFocus && !ancestors.some(node => node.branch === branch));
    const html = `<span class="map-place-marker${selected ? ' selected' : ''}${isFocus ? ' is-origins-focus' : ''}" aria-hidden="true"><span class="map-place-marker-glyph">${isFocus ? icon.profile : ''}</span></span>${
        ancestors.length ? `<span class="map-place-stops" aria-hidden="true"><span class="map-place-stop is-more">${ancestors.length}</span></span>` : ''}`;
    if (marker.geneoPaintedHtml !== html)
    {
        element.innerHTML = html;
        marker.geneoPaintedHtml = html;
    }
    const label = placesOriginsMarkerLabel(place, ancestors, isFocus, origins);
    element.title = label;
    element.setAttribute('aria-label', label);
}

function placesOriginsMarkerLabel(place, ancestors, isFocus, origins)
{
    const parts = [placesOriginsPlaceName(place)];
    if (isFocus) parts.push(placesText('origins.place.focusBornHere', { name: placesOriginsPersonName(origins.tree.personId) }));
    if (ancestors.length) parts.push(placesText('origins.place.bornHereList', {
        list: ancestors.map(node => [placesOriginsPersonName(node.personId), node.year].filter(Boolean).join(' ')).join(', ')
    }));
    return parts.join('. ');
}

function placesOriginsMarkerTooltipHtml(place)
{
    const origins = placesOriginsState();
    const entry = origins.layout.byPlace.get(place.id);
    const lines = [`<strong>${escapeHtml(placesOriginsPlaceName(place))}</strong>`];
    for (const node of entry?.people || [])
        lines.push(escapeHtml([placesOriginsPersonName(node.personId), node.year].filter(Boolean).join(' · ')));
    return lines.join('<br>');
}

// A gentle arc between two birthplaces, so lines that share an end stay apart.
function placesOriginsArc(from, to, bend)
{
    const [lat1, lng1] = from;
    const [lat2, lng2] = to;
    const dLat = lat2 - lat1;
    const dLng = lng2 - lng1;
    const controlLat = (lat1 + lat2) / 2 + dLng * bend;
    const controlLng = (lng1 + lng2) / 2 - dLat * bend;
    const points = [];
    for (let step = 0; step <= 16; step++)
    {
        const t = step / 16;
        const a = (1 - t) ** 2;
        const b = 2 * (1 - t) * t;
        const c = t ** 2;
        points.push([a * lat1 + b * controlLat + c * lat2, a * lng1 + b * controlLng + c * lng2]);
    }
    return points;
}

function placesOriginsLineFeatures(context, theme)
{
    const { origins, palette } = context;
    return origins.layout.lines.map((line, index) =>
    {
        const slot = line.branch ? placesOriginsBranchSlot(origins.tree, line.branch) : 'neutral';
        const tones = placeJourneyTones(slot, theme, palette);
        const dimmed = origins.view.branch && line.branch !== origins.view.branch;
        return {
            coordinates: placesOriginsArc(placeLatLng(line.from.place), placeLatLng(line.to.place), index % 2 ? 0.18 : -0.18),
            color: tones.line,
            ink: tones.ink,
            gap: line.skipped,
            offset: 0,
            opacity: dimmed ? 0.15 : 1
        };
    }).sort((left, right) => left.opacity - right.opacity);
}
