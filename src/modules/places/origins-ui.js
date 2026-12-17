/*
 * Places Origins: the toolbar toggle, the side panel, the legend entries and
 * the Origins map layer. Derivation lives in origins.js. Origins changes only
 * what the map shows; the Places toolbar stays as it is.
 */

function placesOriginsActive()
{
    return Boolean(state.placesOriginsShown) && state.placesView === 'all' && state.placesViewMode === 'map';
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

function placesOriginsGenerationText(generation)
{
    if (generation <= 3) return placesText(`origins.backTo.${generation}`);
    return placesText('origins.backTo.great', { generation });
}

function placesOriginsBranchRelation(roles)
{
    return placesText(`origins.relations.${roles[0] || 'parent'}.${roles[1] || 'parent'}`);
}

// A short stroke of a map line in a palette slot, as it is drawn on the map.
function placesColorSwatch(slot, extraClass = '')
{
    return `<span class="places-color-swatch${extraClass ? ' ' + extraClass : ''}" style="${placeMapColorStyle(slot)}" aria-hidden="true"></span>`;
}

function setPlacesOriginsShown(shown)
{
    if (placesMapRuntime.mode !== 'browse') cancelPlacesMapEditing();
    state.placesOriginsShown = Boolean(shown);
    if (shown)
    {
        state.placesView = 'all';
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

// Origins fits the camera to its birthplaces whenever it opens or the person or generations change.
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

function renderPlacesOriginsToggle()
{
    const on = placesOriginsActive();
    return `<button class="button secondary module-toolbar-secondary places-origins-toolbar-button${on ? ' active' : ''}"
        type="button" id="placesOriginsButton" aria-pressed="${on}"
        title="${escapeHtml(placesText('origins.toggleHint'))}">
        ${icon.pedigreeView}
        <span class="module-toolbar-label">${escapeHtml(placesText('origins.toggle'))}</span>
    </button>`;
}

function bindPlacesOriginsToggle(root = main)
{
    root.querySelector('#placesOriginsButton')?.addEventListener('click', () =>
    {
        setPlacesOriginsShown(!placesOriginsActive());
        main.querySelector('#placesOriginsButton')?.focus({ preventScroll: true });
    });
}

// Open Origins for one person, from their profile.
function showPersonOriginsOnMap(personId)
{
    const person = getPerson(personId);
    if (!person || person.deleted || person.projectId !== currentProjectId()) return;
    Object.assign(placesOriginsView(), { personId, branch: 0, placeId: '' });
    closeMenu();
    state.placesOriginsShown = true;
    state.placesView = 'all';
    state.placesViewMode = 'map';
    placesMapRuntime.pendingFocusPlaceId = null;
    placesMapRuntime.pendingOriginsFit = true;
    if (state.activeModule !== 'Places' || !main.querySelector('#placesVectorMap'))
    {
        state.activeModule = 'Places';
        render();
    }
    else renderPlacesMain();
    fitPlacesMapToOriginsWhenReady();
}

function placesOriginsPersonCandidates(projectId = currentProjectId())
{
    const collator = new Intl.Collator(i18nLanguage(), { numeric: true });
    return getPeople(projectId).filter(person => person && !person.deleted)
        .map(person => ({ person, name: peopleDisplayPersonName(person) }))
        .sort((a, b) => collator.compare(a.name, b.name))
        .map(({ person, name }) => ({
            id: person.id,
            describe: () => ({ name, dates: connectPersonLifeLine(person), avatar: person }),
            searchFields: () => ({ name, dates: connectPersonLifeLine(person), avatar: person })
        }));
}

// Legend rows while Origins is on: what the pins and lines mean.
function renderPlacesOriginsLegend(origins = placesOriginsState())
{
    const item = (marker, label) => `<div class="places-map-legend-item">${marker}<span>${escapeHtml(label)}</span></div>`;
    const gap = origins.layout.lines.some(line => line.skipped);
    return `${item('<span class="places-map-legend-marker" aria-hidden="true"></span>', placesText('origins.legend.birthplace'))}
        ${item('<span class="places-map-legend-marker is-origins-focus" aria-hidden="true"></span>', placesText('origins.legend.focus'))}
        ${item(`<span class="places-map-legend-route" style="${placeMapColorStyle('neutral')}" aria-hidden="true"></span>`, placesText('origins.legend.line'))}
        ${gap ? item(`<span class="places-map-legend-route is-gap" style="${placeMapColorStyle('neutral')}" aria-hidden="true"></span>`, placesText('origins.legend.gap')) : ''}`;
}

function renderPlacesMapLegend(list)
{
    const title = `<strong class="places-map-legend-title">${escapeHtml(placesText('map.legend'))}</strong>`;
    if (placesOriginsActive()) return title + renderPlacesOriginsLegend();
    const colorBy = placeMarkerColorAssignments(list || []);
    const approximate = (list || []).some(placeHasApproximateArea);
    const item = (marker, label) => `<div class="places-map-legend-item">${marker}<span data-user-content>${escapeHtml(label)}</span></div>`;
    return `${title}
        <label class="places-map-legend-color-by">
            <span>${escapeHtml(placesText('map.colorBy'))}</span>
            <select data-places-color-by>
                ${PLACE_MARKER_COLOR_MODES.map(mode => `<option value="${mode}" ${state.placesMarkerColorBy === mode ? 'selected' : ''}>${escapeHtml(placesText(`map.colorModes.${mode}`))}</option>`).join('')}
            </select>
        </label>
        ${item('<span class="places-map-legend-marker" aria-hidden="true"></span>', placesText('map.legendPlace'))}
        ${item('<span class="places-map-legend-marker selected" aria-hidden="true"></span>', placesText('map.legendSelectedPlace'))}
        ${colorBy.legend.map(entry => item(`<span class="places-map-legend-marker has-color" style="${placeMapColorStyle(entry.slot, 'pin')}" aria-hidden="true"></span>`, entry.label)).join('')}
        ${approximate ? item('<span class="places-map-legend-area" aria-hidden="true"></span>', placesText('directory.approximateLocation')) : ''}`;
}

function refreshPlacesMapLegend()
{
    const legend = main.querySelector('#placesMapInfoPanel');
    if (!legend) return;
    legend.innerHTML = renderPlacesMapLegend(placesOriginsActive() ? placesOriginsPlaces() : placesMapRuntime.currentPlaces);
    bindPlacesMapLegend(legend);
}

function bindPlacesMapLegend(root)
{
    root?.querySelector('[data-places-color-by]')?.addEventListener('change', event =>
    {
        state.placesMarkerColorBy = PLACE_MARKER_COLOR_MODES.includes(event.target.value) ? event.target.value : 'none';
        refreshPlacesMapLegend();
        renderPlacesMapLines();
        main.querySelector('[data-places-color-by]')?.focus({ preventScroll: true });
    });
}

function renderPlacesOriginsHighlight(item, origins)
{
    if (item.key === 'samePlace')
        return placesText('origins.highlights.samePlace', { count: item.count, place: placesOriginsPlaceName(item.place) });
    if (item.key === 'allNear')
        return placesText('origins.highlights.allNear', { count: item.count, km: item.km, place: placesOriginsPlaceName(item.place) });
    if (item.key === 'branchNear')
        return placesText('origins.highlights.branchNear', { name: placesOriginsPersonName(item.personId), km: item.km,
            place: placesOriginsPlaceName(item.place), count: item.generations });
    if (item.key === 'farthest')
        return placesText('origins.highlights.farthest', { place: placesOriginsPlaceName(item.place), km: item.km,
            from: placesOriginsPlaceName(origins.layout.focus.place) });
    return placesText('origins.highlights.countries', { count: item.countries.length,
        list: item.countries.map(id => placeCountryLabel(id)).join(', ') });
}

function renderPlacesOriginsSelectedPlace(origins)
{
    const entry = origins.layout.byPlace.get(origins.view.placeId);
    if (!entry) return '';
    const people = entry.people.filter(node => node.generation > 0)
        .sort((left, right) => (right.year ?? -Infinity) - (left.year ?? -Infinity) || left.generation - right.generation);
    const focusHere = entry.people.some(node => node.generation === 0);
    return `<section class="places-origins-section places-origins-place" aria-labelledby="placesOriginsPlaceTitle">
        <div class="places-origins-place-head">
            <h3 id="placesOriginsPlaceTitle" data-user-content>${escapeHtml(placesOriginsPlaceName(entry.place))}</h3>
            <button type="button" class="places-origins-icon-button" data-places-origins-clear-place
                aria-label="${escapeHtml(placesText('origins.place.close'))}" title="${escapeHtml(placesText('origins.place.close'))}">${icon.close}</button>
        </div>
        <ul class="places-origins-people">
            ${focusHere ? `<li>${placesColorSwatch('neutral')}<span data-user-content>${escapeHtml(placesOriginsPersonName(origins.tree.personId))}</span>
                <small>${escapeHtml(origins.layout.focus?.year ? String(origins.layout.focus.year) : '')}</small></li>` : ''}
            ${people.map(node => `<li>
            ${placesColorSwatch(node.branch ? placesOriginsBranchSlot(origins.tree, node.branch) : 'neutral')}
            <span data-user-content>${escapeHtml(placesOriginsPersonName(node.personId))}</span>
            <small>${escapeHtml(node.year ? String(node.year) : '')}</small></li>`).join('')}
        </ul>
        <button type="button" class="places-origins-link" data-places-origins-open-place="${escapeHtml(entry.place.id)}">${escapeHtml(placesText('origins.place.open'))}</button>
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
    const head = `<section class="places-inspector-summary places-origins-summary"><h2>${escapeHtml(placesText('origins.title'))}</h2></section>`;
    if (!focus)
        return `${toolbar}<div class="places-inspector-content">${head}
            <section class="places-origins-section"><p class="places-origins-hint">${escapeHtml(placesText('origins.noPeople'))}</p></section></div>`;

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
        ${view.personId ? `<button type="button" class="places-origins-link" data-places-origins-use-tree>${escapeHtml(placesText('origins.focus.useTree'))}</button>` : ''}
    </section>`;

    if (!tree.maxGeneration)
        return `${toolbar}<div class="places-inspector-content">${head}${focusCard}
            <section class="places-origins-section"><p class="places-origins-hint">${escapeHtml(placesText('origins.noParents', { name: focusName }))}</p></section></div>`;

    const deepest = Math.min(tree.maxGeneration, PLACES_ORIGINS_MAX_GENERATIONS);
    const generationsSection = `<section class="places-origins-section places-origins-generations-row">
        <span class="places-origins-label" id="placesOriginsGenerationsTitle">${escapeHtml(placesText('origins.generations'))}</span>
        <div class="places-origins-stepper" role="group" aria-labelledby="placesOriginsGenerationsTitle">
            <button type="button" data-places-origins-step="-1" ${generations <= 1 ? 'disabled' : ''}
                aria-label="${escapeHtml(placesText('origins.fewer'))}" title="${escapeHtml(placesText('origins.fewer'))}">${icon.minus || '−'}</button>
            <output aria-live="polite" title="${escapeHtml(placesOriginsGenerationText(generations))}">${generations}</output>
            <button type="button" data-places-origins-step="1" ${generations >= deepest ? 'disabled' : ''}
                aria-label="${escapeHtml(placesText('origins.more'))}" title="${escapeHtml(placesText('origins.more'))}">${icon.plus}</button>
        </div>
        <span class="places-origins-hint">${escapeHtml(placesText('origins.onMap', { count: layout.ancestors.length, mapped: layout.mapped.length }))}</span>
    </section>`;

    const highlight = placesOriginsHighlights(tree, layout)[0];
    const summary = !layout.mapped.length
        ? `<section class="places-origins-section"><p class="places-origins-hint">${escapeHtml(placesText('origins.noneOnMap'))}</p></section>`
        : highlight ? `<section class="places-origins-section"><p class="places-origins-highlight">${escapeHtml(renderPlacesOriginsHighlight(highlight, origins))}</p></section>` : '';

    const branchSection = generations >= 2 && tree.branches.length ? `<section class="places-origins-section" aria-labelledby="placesOriginsBranchesTitle">
        <h3 id="placesOriginsBranchesTitle">${escapeHtml(placesText('origins.branches.title'))}</h3>
        <div class="places-origins-branches">${tree.branches.map((branch, index) =>
        {
            const active = view.branch === index + 1;
            return `<button type="button" class="places-origins-branch${view.branch && !active ? ' is-muted' : ''}"
                data-places-origins-branch="${index + 1}" aria-pressed="${active}">
                ${placesColorSwatch(branch.slot)}
                <strong data-user-content>${escapeHtml(placesOriginsPersonName(branch.personId))}</strong>
                <small>${escapeHtml(placesOriginsBranchRelation(branch.roles))}</small>
            </button>`;
        }).join('')}</div>
    </section>` : '';

    return `${toolbar}<div class="places-inspector-content">${head}${renderPlacesOriginsSelectedPlace(origins)}${focusCard}
        ${generationsSection}${summary}${branchSection}</div>`;
}

function rerenderPlacesOrigins({ fit = false, preserveScroll = true } = {})
{
    if (fit) placesMapRuntime.pendingOriginsFit = true;
    rerenderPlacesInspector({ preserveScroll });
    updatePlacesMapData(placesOriginsPlaces());
    refreshPlacesMapLegend();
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

function bindPlacesOriginsControls(root)
{
    if (!root || !placesOriginsActive()) return;
    const view = placesOriginsView();
    root.querySelector('[data-places-origins-change]')?.addEventListener('click', event =>
    {
        const projectId = currentProjectId();
        openSinglePersonPicker({
            subtitle: placesText('origins.focus.pickerSubtitle'),
            candidates: placesOriginsPersonCandidates(projectId),
            currentId: placesOriginsPersonId(projectId),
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
    root.querySelectorAll('[data-places-origins-step]').forEach(button => button.addEventListener('click', () =>
    {
        const step = Number(button.dataset.placesOriginsStep);
        const { tree, generations } = placesOriginsState();
        const deepest = Math.min(tree.maxGeneration, PLACES_ORIGINS_MAX_GENERATIONS);
        view.generations = Math.min(deepest, Math.max(1, generations + step));
        rerenderPlacesOrigins({ fit: true });
        const next = main.querySelector(`[data-places-origins-step="${step}"]`);
        (next && !next.disabled ? next : main.querySelector(`[data-places-origins-step="${-step}"]`))?.focus({ preventScroll: true });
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
        state.placesOriginsShown = false;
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
    return { origins, palette: placeMapPalette(), colors: new Map() };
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
    element.classList.toggle('is-ancestor-place', ancestors.length > 0);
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
        const tones = placeMapTones(slot, theme, palette);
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
