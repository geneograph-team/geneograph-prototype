/*
 * Places Routes: the toolbar toggle, the side panel, the legend entries and
 * the Routes map layer. Derivation lives in routes.js. Routes changes only
 * what the map shows; the Places toolbar stays as it is.
 */

function placesRoutesActive()
{
    return Boolean(state.placesRoutesShown) && state.placesView === 'all' && state.placesViewMode === 'map';
}

// What every Routes renderer reads, worked out once per call from the cached tree.
function placesRoutesState(projectId = currentProjectId())
{
    const view = placesRoutesView(projectId);
    const tree = derivePlacesRoutes(placesRoutesPersonId(projectId), projectId);
    const generations = placesRoutesGenerations(tree, view);
    const layout = placesRoutesLayout(tree, generations);
    if (view.branch > tree.branches.length || generations < 2) view.branch = 0;
    if (view.placeId && !layout.byPlace.has(view.placeId)) view.placeId = '';
    return { view, tree, generations, layout };
}

function placesRoutesPlaces(routes = placesRoutesState())
{
    return [...routes.layout.byPlace.values()].map(entry => entry.place);
}

function placesRoutesPlaceName(place)
{
    return placePrimaryName(placeDisplayRecord(place));
}

function placesRoutesPersonName(personId)
{
    const person = getPerson(personId);
    return person ? peopleDisplayPersonName(person) : '';
}

function placesRoutesGenerationText(generation)
{
    if (generation <= 3) return placesText(`routes.backTo.${generation}`);
    return placesText('routes.backTo.great', { generation });
}

function placesRoutesBranchRelation(roles)
{
    return placesText(`routes.relations.${roles[0] || 'parent'}.${roles[1] || 'parent'}`);
}

// A short stroke of a map line in a palette slot, as it is drawn on the map.
function placesColorSwatch(slot, extraClass = '')
{
    return `<span class="places-color-swatch${extraClass ? ' ' + extraClass : ''}" style="${placeMapColorStyle(slot)}" aria-hidden="true"></span>`;
}

function setPlacesRoutesShown(shown)
{
    if (placesMapRuntime.mode !== 'browse') cancelPlacesMapEditing();
    state.placesRoutesShown = Boolean(shown);
    if (shown)
    {
        state.placesView = 'all';
        state.placesViewMode = 'map';
        placesMapRuntime.pendingRoutesFit = true;
    }
    else
    {
        placesMapRuntime.pendingRoutesFit = false;
        const selected = getPlace(state.selectedPlaceId);
        if (placeHasCoordinates(selected)) placesMapRuntime.pendingFocusPlaceId = selected.id;
    }
    renderPlacesMain();
    fitPlacesMapToRoutesWhenReady();
}

// Routes fits the camera to its birthplaces whenever it opens or the person or generations change.
function fitPlacesMapToRoutesWhenReady()
{
    if (!placesRoutesActive() || !placesMapRuntime.pendingRoutesFit) return;
    waitForPlacesMapReady().then(ready =>
    {
        if (!ready || !placesRoutesActive() || !placesMapRuntime.pendingRoutesFit) return;
        placesMapRuntime.pendingRoutesFit = false;
        fitPlacesMap(placesRoutesPlaces());
    });
}

function renderPlacesRoutesToggle()
{
    const on = placesRoutesActive();
    return `<button class="button secondary module-toolbar-secondary places-routes-toolbar-button${on ? ' active' : ''}"
        type="button" id="placesRoutesButton" aria-pressed="${on}"
        title="${escapeHtml(placesText('routes.toggleHint'))}">
        ${icon.route}
        <span class="module-toolbar-label">${escapeHtml(placesText('routes.toggle'))}</span>
    </button>`;
}

function bindPlacesRoutesToggle(root = main)
{
    root.querySelector('#placesRoutesButton')?.addEventListener('click', () =>
    {
        setPlacesRoutesShown(!placesRoutesActive());
        main.querySelector('#placesRoutesButton')?.focus({ preventScroll: true });
    });
}

// Open Routes for one person, from their profile.
function showPersonRoutesOnMap(personId)
{
    const person = getPerson(personId);
    if (!person || person.deleted || person.projectId !== currentProjectId()) return;
    Object.assign(placesRoutesView(), { personId, branch: 0, placeId: '' });
    closeMenu();
    state.placesRoutesShown = true;
    state.placesView = 'all';
    state.placesViewMode = 'map';
    placesMapRuntime.pendingFocusPlaceId = null;
    placesMapRuntime.pendingRoutesFit = true;
    if (state.activeModule !== 'Places' || !main.querySelector('#placesVectorMap'))
    {
        state.activeModule = 'Places';
        render();
    }
    else renderPlacesMain();
    fitPlacesMapToRoutesWhenReady();
}

function placesRoutesPersonCandidates(projectId = currentProjectId())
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

// Legend rows while Routes is on: what the pins and lines mean.
function renderPlacesRoutesLegend(routes = placesRoutesState())
{
    const item = (marker, label) => `<div class="places-map-legend-item">${marker}<span>${escapeHtml(label)}</span></div>`;
    const gap = routes.layout.lines.some(line => line.skipped);
    return `${item('<span class="places-map-legend-marker" aria-hidden="true"></span>', placesText('routes.legend.birthplace'))}
        ${item('<span class="places-map-legend-marker is-routes-focus" aria-hidden="true"></span>', placesText('routes.legend.focus'))}
        ${item(`<span class="places-map-legend-route" style="${placeMapColorStyle('neutral')}" aria-hidden="true"></span>`, placesText('routes.legend.line'))}
        ${gap ? item(`<span class="places-map-legend-route is-gap" style="${placeMapColorStyle('neutral')}" aria-hidden="true"></span>`, placesText('routes.legend.gap')) : ''}`;
}

function renderPlacesMapLegend(list)
{
    const title = `<strong class="places-map-legend-title">${escapeHtml(placesText('map.legend'))}</strong>`;
    if (placesRoutesActive()) return title + renderPlacesRoutesLegend();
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
    legend.innerHTML = renderPlacesMapLegend(placesRoutesActive() ? placesRoutesPlaces() : placesMapRuntime.currentPlaces);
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

function renderPlacesRoutesHighlight(item, routes)
{
    if (item.key === 'samePlace')
        return placesText('routes.highlights.samePlace', { count: item.count, place: placesRoutesPlaceName(item.place) });
    if (item.key === 'allNear')
        return placesText('routes.highlights.allNear', { count: item.count, km: item.km, place: placesRoutesPlaceName(item.place) });
    if (item.key === 'branchNear')
        return placesText('routes.highlights.branchNear', { name: placesRoutesPersonName(item.personId), km: item.km,
            place: placesRoutesPlaceName(item.place), count: item.generations });
    if (item.key === 'farthest')
        return placesText('routes.highlights.farthest', { place: placesRoutesPlaceName(item.place), km: item.km,
            from: placesRoutesPlaceName(routes.layout.focus.place) });
    return placesText('routes.highlights.countries', { count: item.countries.length,
        list: item.countries.map(id => placeCountryLabel(id)).join(', ') });
}

function renderPlacesRoutesSelectedPlace(routes)
{
    const entry = routes.layout.byPlace.get(routes.view.placeId);
    if (!entry) return '';
    const people = entry.people.filter(node => node.generation > 0)
        .sort((left, right) => (right.year ?? -Infinity) - (left.year ?? -Infinity) || left.generation - right.generation);
    const focusHere = entry.people.some(node => node.generation === 0);
    return `<section class="places-routes-section places-routes-place" aria-labelledby="placesRoutesPlaceTitle">
        <div class="places-routes-place-head">
            <h3 id="placesRoutesPlaceTitle" data-user-content>${escapeHtml(placesRoutesPlaceName(entry.place))}</h3>
            <button type="button" class="places-routes-icon-button" data-places-routes-clear-place
                aria-label="${escapeHtml(placesText('routes.place.close'))}" title="${escapeHtml(placesText('routes.place.close'))}">${icon.close}</button>
        </div>
        <ul class="places-routes-people">
            ${focusHere ? `<li>${placesColorSwatch('neutral')}<span data-user-content>${escapeHtml(placesRoutesPersonName(routes.tree.personId))}</span>
                <small>${escapeHtml(routes.layout.focus?.year ? String(routes.layout.focus.year) : '')}</small></li>` : ''}
            ${people.map(node => `<li>
            ${placesColorSwatch(node.branch ? placesRoutesBranchSlot(routes.tree, node.branch) : 'neutral')}
            <span data-user-content>${escapeHtml(placesRoutesPersonName(node.personId))}</span>
            <small>${escapeHtml(node.year ? String(node.year) : '')}</small></li>`).join('')}
        </ul>
        <button type="button" class="places-routes-link" data-places-routes-open-place="${escapeHtml(entry.place.id)}">${escapeHtml(placesText('routes.place.open'))}</button>
    </section>`;
}

function renderPlacesRoutesInspector(routes = placesRoutesState())
{
    if (state.placesInspectorCollapsed) return renderPlacesInspectorRestoreButton();
    const { view, tree, generations, layout } = routes;
    const toolbar = `<div class="albums-detail-toolbar places-inspector-toolbar">
        ${sidePanelPinButton('people-collapse-button people-sidebar-toggle-icon albums-detail-collapse')}
        <span class="albums-detail-toolbar-spacer"></span></div>`;
    const focus = layout.focus;
    const focusName = placesRoutesPersonName(tree.personId);
    const head = `<section class="places-inspector-summary places-routes-summary"><h2>${escapeHtml(placesText('routes.title'))}</h2></section>`;
    if (!focus)
        return `${toolbar}<div class="places-inspector-content">${head}
            <section class="places-routes-section"><p class="places-routes-hint">${escapeHtml(placesText('routes.noPeople'))}</p></section></div>`;

    const person = getPerson(tree.personId);
    const born = !focus.mapped ? placesText('routes.focus.noBirthplace')
        : focus.year ? placesText('routes.focus.bornYearPlace', { year: focus.year, place: placesRoutesPlaceName(focus.place) })
            : placesText('routes.focus.bornPlace', { place: placesRoutesPlaceName(focus.place) });
    const focusCard = `<section class="places-routes-section">
        <div class="places-routes-focus">
            ${renderPersonAvatar(person, 'places-routes-avatar', { element: 'span' })}
            <div><strong data-user-content>${escapeHtml(focusName)}</strong><small>${escapeHtml(born)}</small></div>
            <button type="button" class="button secondary compact" data-places-routes-change aria-haspopup="dialog">${escapeHtml(placesText('routes.focus.change'))}</button>
        </div>
        ${view.personId ? `<button type="button" class="places-routes-link" data-places-routes-use-tree>${escapeHtml(placesText('routes.focus.useTree'))}</button>` : ''}
    </section>`;

    if (!tree.maxGeneration)
        return `${toolbar}<div class="places-inspector-content">${head}${focusCard}
            <section class="places-routes-section"><p class="places-routes-hint">${escapeHtml(placesText('routes.noParents', { name: focusName }))}</p></section></div>`;

    const deepest = Math.min(tree.maxGeneration, PLACES_ROUTES_MAX_GENERATIONS);
    const generationsSection = `<section class="places-routes-section places-routes-generations-row">
        <span class="places-routes-label" id="placesRoutesGenerationsTitle">${escapeHtml(placesText('routes.generations'))}</span>
        <div class="places-routes-stepper" role="group" aria-labelledby="placesRoutesGenerationsTitle">
            <button type="button" data-places-routes-step="-1" ${generations <= 1 ? 'disabled' : ''}
                aria-label="${escapeHtml(placesText('routes.fewer'))}" title="${escapeHtml(placesText('routes.fewer'))}">${icon.minus || '−'}</button>
            <output aria-live="polite" title="${escapeHtml(placesRoutesGenerationText(generations))}">${generations}</output>
            <button type="button" data-places-routes-step="1" ${generations >= deepest ? 'disabled' : ''}
                aria-label="${escapeHtml(placesText('routes.more'))}" title="${escapeHtml(placesText('routes.more'))}">${icon.plus}</button>
        </div>
        <span class="places-routes-hint">${escapeHtml(placesText('routes.onMap', { count: layout.ancestors.length, mapped: layout.mapped.length }))}</span>
    </section>`;

    const highlight = placesRoutesHighlights(tree, layout)[0];
    const summary = !layout.mapped.length
        ? `<section class="places-routes-section"><p class="places-routes-hint">${escapeHtml(placesText('routes.noneOnMap'))}</p></section>`
        : highlight ? `<section class="places-routes-section"><p class="places-routes-highlight">${escapeHtml(renderPlacesRoutesHighlight(highlight, routes))}</p></section>` : '';

    const branchSection = generations >= 2 && tree.branches.length ? `<section class="places-routes-section" aria-labelledby="placesRoutesBranchesTitle">
        <h3 id="placesRoutesBranchesTitle">${escapeHtml(placesText('routes.branches.title'))}</h3>
        <div class="places-routes-branches">${tree.branches.map((branch, index) =>
        {
            const active = view.branch === index + 1;
            return `<button type="button" class="places-routes-branch${view.branch && !active ? ' is-muted' : ''}"
                data-places-routes-branch="${index + 1}" aria-pressed="${active}">
                ${placesColorSwatch(branch.slot)}
                <strong data-user-content>${escapeHtml(placesRoutesPersonName(branch.personId))}</strong>
                <small>${escapeHtml(placesRoutesBranchRelation(branch.roles))}</small>
            </button>`;
        }).join('')}</div>
    </section>` : '';

    return `${toolbar}<div class="places-inspector-content">${head}${renderPlacesRoutesSelectedPlace(routes)}${focusCard}
        ${generationsSection}${summary}${branchSection}</div>`;
}

function rerenderPlacesRoutes({ fit = false, preserveScroll = true } = {})
{
    if (fit) placesMapRuntime.pendingRoutesFit = true;
    rerenderPlacesInspector({ preserveScroll });
    updatePlacesMapData(placesRoutesPlaces());
    refreshPlacesMapLegend();
    fitPlacesMapToRoutesWhenReady();
}

function selectPlacesRoutesPlace(placeId)
{
    const view = placesRoutesView();
    view.placeId = view.placeId === placeId ? '' : placeId;
    rerenderPlacesRoutes({ preserveScroll: false });
    const inspector = main.querySelector('[data-places-inspector]');
    if (inspector) inspector.scrollTop = 0;
}

function bindPlacesRoutesControls(root)
{
    if (!root || !placesRoutesActive()) return;
    const view = placesRoutesView();
    root.querySelector('[data-places-routes-change]')?.addEventListener('click', event =>
    {
        const projectId = currentProjectId();
        openSinglePersonPicker({
            subtitle: placesText('routes.focus.pickerSubtitle'),
            candidates: placesRoutesPersonCandidates(projectId),
            currentId: placesRoutesPersonId(projectId),
            onSelect: id =>
            {
                if (currentProjectId() !== projectId || !placesRoutesActive()) return;
                Object.assign(placesRoutesView(projectId), { personId: id, branch: 0, placeId: '' });
                rerenderPlacesRoutes({ fit: true });
            }
        });
    });
    root.querySelector('[data-places-routes-use-tree]')?.addEventListener('click', () =>
    {
        Object.assign(view, { personId: '', branch: 0, placeId: '' });
        rerenderPlacesRoutes({ fit: true });
    });
    root.querySelectorAll('[data-places-routes-step]').forEach(button => button.addEventListener('click', () =>
    {
        const step = Number(button.dataset.placesRoutesStep);
        const { tree, generations } = placesRoutesState();
        const deepest = Math.min(tree.maxGeneration, PLACES_ROUTES_MAX_GENERATIONS);
        view.generations = Math.min(deepest, Math.max(1, generations + step));
        rerenderPlacesRoutes({ fit: true });
        const next = main.querySelector(`[data-places-routes-step="${step}"]`);
        (next && !next.disabled ? next : main.querySelector(`[data-places-routes-step="${-step}"]`))?.focus({ preventScroll: true });
    }));
    root.querySelectorAll('[data-places-routes-branch]').forEach(button => button.addEventListener('click', () =>
    {
        const branch = Number(button.dataset.placesRoutesBranch);
        view.branch = view.branch === branch ? 0 : branch;
        rerenderPlacesRoutes();
        main.querySelector(`[data-places-routes-branch="${branch}"]`)?.focus({ preventScroll: true });
    }));
    root.querySelector('[data-places-routes-clear-place]')?.addEventListener('click', () => selectPlacesRoutesPlace(view.placeId));
    root.querySelector('[data-places-routes-open-place]')?.addEventListener('click', event =>
    {
        const placeId = event.currentTarget.dataset.placesRoutesOpenPlace;
        view.placeId = '';
        state.placesRoutesShown = false;
        placesMapRuntime.pendingRoutesFit = false;
        state.selectedPlaceId = placeId;
        placesMapRuntime.pendingFocusPlaceId = placeId;
        renderPlacesMain();
        updatePlacesMapSelection(placeId, { focusMap: true });
    });
}

// ---- Map: pins and lines ----

// Pins carry how many ancestors were born at the place; the starting person's pin is green.
function placesRoutesMarkerContext()
{
    const routes = placesRoutesState();
    return { routes, palette: placeMapPalette(), colors: new Map() };
}

function paintPlacesRoutesMarker(marker, place, context)
{
    const element = marker?.getElement();
    if (!element) return;
    const { routes } = context;
    const entry = routes.layout.byPlace.get(place.id);
    const ancestors = entry ? entry.people.filter(node => node.generation > 0) : [];
    const isFocus = Boolean(entry?.people.some(node => node.generation === 0));
    const selected = routes.view.placeId === place.id;
    const branch = routes.view.branch;
    element.classList.toggle('is-selected', selected);
    element.classList.toggle('is-routes-focus', isFocus);
    element.classList.toggle('is-ancestor-place', ancestors.length > 0);
    element.classList.toggle('is-dimmed', Boolean(branch) && !isFocus && !ancestors.some(node => node.branch === branch));
    const html = `<span class="map-place-marker${selected ? ' selected' : ''}${isFocus ? ' is-routes-focus' : ''}" aria-hidden="true"><span class="map-place-marker-glyph">${isFocus ? icon.profile : ''}</span></span>${
        ancestors.length ? `<span class="map-place-stops" aria-hidden="true"><span class="map-place-stop is-more">${ancestors.length}</span></span>` : ''}`;
    if (marker.geneoPaintedHtml !== html)
    {
        element.innerHTML = html;
        marker.geneoPaintedHtml = html;
    }
    const label = placesRoutesMarkerLabel(place, ancestors, isFocus, routes);
    element.title = label;
    element.setAttribute('aria-label', label);
}

function placesRoutesMarkerLabel(place, ancestors, isFocus, routes)
{
    const parts = [placesRoutesPlaceName(place)];
    if (isFocus) parts.push(placesText('routes.place.focusBornHere', { name: placesRoutesPersonName(routes.tree.personId) }));
    if (ancestors.length) parts.push(placesText('routes.place.bornHereList', {
        list: ancestors.map(node => [placesRoutesPersonName(node.personId), node.year].filter(Boolean).join(' ')).join(', ')
    }));
    return parts.join('. ');
}

function placesRoutesMarkerTooltipHtml(place)
{
    const routes = placesRoutesState();
    const entry = routes.layout.byPlace.get(place.id);
    const lines = [`<strong>${escapeHtml(placesRoutesPlaceName(place))}</strong>`];
    for (const node of entry?.people || [])
        lines.push(escapeHtml([placesRoutesPersonName(node.personId), node.year].filter(Boolean).join(' · ')));
    return lines.join('<br>');
}

// A gentle arc between two birthplaces, so lines that share an end stay apart.
function placesRoutesArc(from, to, bend)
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

function placesRoutesLineFeatures(context, theme)
{
    const { routes, palette } = context;
    return routes.layout.lines.map((line, index) =>
    {
        const slot = line.branch ? placesRoutesBranchSlot(routes.tree, line.branch) : 'neutral';
        const tones = placeMapTones(slot, theme, palette);
        const dimmed = routes.view.branch && line.branch !== routes.view.branch;
        return {
            coordinates: placesRoutesArc(placeLatLng(line.from.place), placeLatLng(line.to.place), index % 2 ? 0.18 : -0.18),
            color: tones.line,
            ink: tones.ink,
            gap: line.skipped,
            offset: 0,
            opacity: dimmed ? 0.15 : 1
        };
    }).sort((left, right) => left.opacity - right.opacity);
}
