function openPlacesMapContextMenu(event)
{
    if (!placesMapRuntime.map)
    {
        return;
    }
    closeMenu();
    const point = event.originalEvent;
    const selected = getPlace(state.selectedPlaceId);
    const menu = document.createElement('div');
    menu.className = 'menu-popover';
    menu.id = 'projectMenu';
    menu.style.left = `${Math.min(window.innerWidth - 230, Math.max(12, point.clientX))}px`;
    menu.style.top = `${Math.min(window.innerHeight - 210, Math.max(12, point.clientY))}px`;
    const item = (action, key, attributes = '') =>
        `<button type="button" data-action="${action}" ${attributes}>${escapeHtml(placesText(`map.contextMenu.${key}`))}</button>`;
    menu.innerHTML = item('add', 'addHere') + item('move', 'moveHere', selected ? '' : 'disabled')
        + item('copy', 'copyCoordinates') + item('centre', 'centreHere');
    document.body.appendChild(menu);
    menu.addEventListener('click', clickEvent =>
    {
        const action = clickEvent.target.closest('[data-action]')?.dataset.action;
        if (!action) return;
        if (action === 'add')
        {
            enterPlacesMapAddMode(); updatePlacesDraftCoordinates(event.latlng);
        }
        if (action === 'move')
        {
            enterPlacesMapMoveMode(selected.id); updatePlacesDraftCoordinates(event.latlng);
        }
        if (action === 'copy') navigator.clipboard?.writeText(formatMapCoordinatePair(event.latlng));
        if (action === 'centre') placesMapRuntime.map?.panTo([event.latlng.lng, event.latlng.lat], { duration: 0 });
        closeMenu();
    });
    bindMenuLifecycle();
}

function createPlaceMapMarker(place)
{
    const latLng = placeLatLng(place);
    if (!latLng || !placesMapReady()) return null;
    const approximate = placeHasApproximateArea(place);
    const areaLabel = approximate
        ? ' · ' + placesText('directory.approximateLocation') + ': ' + formatPlaceRadius(place.approximateRadiusMeters)
        : '';
    return placesMapAdapter.createMarker(placesMapRuntime.map, latLng, {
        className: 'places-map-marker-icon',
        html: createPlaceMarkerHtml(place.id === state.selectedPlaceId),
        title: placesText('route.selectPlace') + ': ' + placeLocalizedDisplayText(place) + areaLabel,
        selected: place.id === state.selectedPlaceId,
        onSelect: () => selectPlace(place.id, { source: 'map', focusMap: false }),
        tooltipHtml: escapeHtml(placeLocalizedDisplayText(place))
            + (approximate ? '<br>' + escapeHtml(placesText('directory.approximateLocation') + ': '
                + formatPlaceRadius(place.approximateRadiusMeters)) : '')
    });
}

function renderPlaceAreaOverlays(route = null)
{
    if (!placesMapReady() || placesMapRuntime.styleLoading) return;
    const map = placesMapRuntime.map;
    const places = new Map();
    (placesMapRuntime.currentPlaces || []).forEach(place =>
    {
        if (placeHasApproximateArea(place)) places.set(place.id, place);
    });
    const shownRoute = route || (state.placesShowRoute ? normalizePlacesRouteSelection() : null);
    if (state.placesShowRoute && shownRoute?.available)
    {
        shownRoute.stops.forEach(stop =>
        {
            if (placeHasApproximateArea(stop.place)) places.set(stop.place.id, stop.place);
        });
    }
    const colors = getComputedStyle(document.documentElement);
    const normal = colors.getPropertyValue('--gg-status-warning-accent').trim();
    const selected = colors.getPropertyValue('--gg-primary').trim();

    placesMapRuntime.areaIds.forEach(id =>
    {
        if (!places.has(id)) placesMapAdapter.removeArea(map, 'place-' + id);
    });
    placesMapRuntime.areaIds = new Set(places.keys());
    places.forEach(place =>
    {
        const isSelected = place.id === state.selectedPlaceId;
        placesMapAdapter.setArea(
            map, 'place-' + place.id,
            placeRadiusGeoJson(normalizePlaceCoordinates(place), place.approximateRadiusMeters),
            {
                fillColor: isSelected ? selected : normal,
                outlineColor: isSelected ? selected : normal,
                fillOpacity: isSelected ? 0.24 : 0.14
            }
        );
    });
}

function capturePlacesMapView()
{
    const map = placesMapRuntime.map;
    // Initial MapLibre events and style reloads are not user navigation.
    if (!placesMapReady() || placesMapRuntime.suppressViewCapture
        || placesMapRuntime.styleLoading) return;
    const center = map.getCenter();
    state.placesMapView.center = { lat: center.lat, lng: center.lng };
    state.placesMapView.zoom = map.getZoom();
    state.placesMapView.userMoved = true;
}

function restorePlacesMapView(places)
{
    const map = placesMapRuntime.map;
    if (!placesMapReady()) return;
    const view = state.placesMapView;
    placesMapRuntime.suppressViewCapture = true;
    if (view?.center && validLatitude(view.center.lat) && validLongitude(view.center.lng))
    {
        map.jumpTo({
            center: [Number(view.center.lng), Number(view.center.lat)],
            zoom: Number.isFinite(view.zoom) ? view.zoom : PLACES_MAP_CONFIG.defaultZoom
        });
    }
    else
    {
        fitPlacesMap(places, { markUserMoved: false });
    }
    requestAnimationFrame(() =>
    {
        placesMapRuntime.suppressViewCapture = false;
    });
}

function destroyPlacesMap({ preserveWaiters = false } = {})
{
    if (typeof appPerf !== 'undefined') appPerf.finish(placesMapRuntime.diagnosticTrace, 'canceled');
    placesMapRuntime.diagnosticTrace = null;
    ++placesMapRuntime.requestId;
    placesMapRuntime.scheduledMount = null;
    clearTimeout(placesSearchTimer);
    clearTimeout(placesMapRuntime.loadTimeout);
    placesMapRuntime.loadTimeout = null;
    if (placesMapRuntime.mode === 'add' || placesMapRuntime.mode === 'move')
    {
        cancelPlacesMapEditing({ reopenEditor: false });
        resetPlaceEditorDraft();
    }
    else removePlacesDraftMarker();
    if (placesMapRuntime.resizeObserver) placesMapRuntime.resizeObserver.disconnect();
    placesMapRuntime.resizeObserver = null;
    placesMapRuntime.markersById.forEach(marker => marker.remove());
    placesMapRuntime.markersById.clear();
    placesMapRuntime.areaIds.forEach(id =>
        placesMapAdapter.removeArea(placesMapRuntime.map, 'place-' + id)
    );
    placesMapRuntime.areaIds.clear();
    if (placesMapRuntime.routeLayer)
    {
        placesMapRuntime.routeLayer.remove();
        placesMapRuntime.routeLayer = null;
    }
    if (placesMapRuntime.map)
    {
        placesMapRuntime.map.remove();
    }
    placesMapRuntime.map = null;
    placesMapRuntime.host = null;
    placesMapRuntime.projectId = null;
    placesMapRuntime.markerLayer = null;
    placesMapRuntime.errorCount = 0;
    placesMapRuntime.tilesAvailable = false;
    placesMapRuntime.status = 'idle';
    placesMapRuntime.styleLoading = false;
    placesMapRuntime.mapTheme = null;
    placesMapRuntime.mode = 'browse';
    placesMapRuntime.editingPlaceId = null;
    placesMapRuntime.mountedListKey = '';
    placesMapRuntime.currentPlaces = [];
    if (!preserveWaiters)
    {
        placesMapRuntime.pendingFocusPlaceId = null;
        placesMapRuntime.pendingRouteFitKey = null;
    }
    placesMapRuntime.suppressViewCapture = false;
    if (!preserveWaiters) resolvePlacesMapWaiters(false);
}

function schedulePlacesMapMount(places)
{
    const host = document.getElementById('placesVectorMap');
    const projectId = currentProjectId();
    if (!host) return;
    if (placesMapRuntime.host === host && placesMapRuntime.projectId === projectId)
    {
        mountPlacesMap(places);
        return;
    }
    const request = {};
    placesMapRuntime.scheduledMount = request;
    requestAnimationFrame(() =>
    {
        if (placesMapRuntime.scheduledMount !== request) return;
        placesMapRuntime.scheduledMount = null;
        if (host.isConnected && document.getElementById('placesVectorMap') === host && currentProjectId() === projectId)
            mountPlacesMap(places);
    });
}

function mountPlacesMap(places)
{
    const host = document.getElementById('placesVectorMap');
    if (!host || state.activeModule !== 'Places' || state.placesViewMode === 'list') return;
    if (!placesMapAdapter.supportedProtocol())
    {
        failPlacesMap('map.requiresHostedPage');
        return;
    }
    if (placesMapRuntime.host === host
        && placesMapRuntime.status === 'ready')
    {
        updatePlacesMapData(places);
        return;
    }
    if (placesMapRuntime.host === host
        && placesMapRuntime.status === 'loading')
    {
        placesMapRuntime.currentPlaces = [...(places || [])];
        setPlacesMapStatus('map.loadingTitle', 'map.loadingMessage', { list: true });
        return;
    }
    destroyPlacesMap({ preserveWaiters: true });
    placesMapRuntime.host = host;
    placesMapRuntime.projectId = currentProjectId();
    placesMapRuntime.currentPlaces = [...(places || [])];
    placesMapRuntime.status = 'loading';
    placesMapRuntime.diagnosticTrace = typeof appPerf !== 'undefined' ? appPerf.begin('Places', 'mapInitialize', null, 'asynchronous') : null;
    const requestId = placesMapRuntime.requestId;
    setPlacesMapStatus('map.loadingTitle', 'map.loadingMessage', { list: true });
    placesMapAdapter.load()
        .then(() =>
        {
            if (requestId !== placesMapRuntime.requestId
                || !host.isConnected
                || placesMapRuntime.host !== host)
            {
                return;
            }
            const theme = document.documentElement.dataset.theme === 'dark'
                ? 'dark' : 'light';
            const trace = placesMapRuntime.diagnosticTrace;
            const map = trace ? appPerf.measure(trace, 'mapSetup', () => placesMapAdapter.createMap(host, theme))
                : placesMapAdapter.createMap(host, theme);
            placesMapRuntime.map = map;
            placesMapRuntime.mapTheme = theme;
            map.on('click', event => handlePlacesMapClick({ latlng: event.lngLat }));
            map.on('contextmenu', event => openPlacesMapContextMenu({
                latlng: event.lngLat,
                originalEvent: event.originalEvent
            }));
            map.on('moveend', capturePlacesMapView);
            map.on('style.load', () =>
            {
                if (placesMapRuntime.map !== map) return;
                placesMapRuntime.errorCount = 0;
                // style.load fires for initial load and every setStyle().
                // Colors belong to each style JSON; the application restores
                // genealogy overlays when the replacement style is ready.
                if (placesMapReady())
                {
                    placesMapRuntime.styleLoading = false;
                    clearTimeout(placesMapRuntime.loadTimeout);
                    placesMapRuntime.loadTimeout = null;
                    renderPlaceAreaOverlays();
                    renderPlacesRouteLayer();
                    renderPlacesDraftArea();
                    setPlacesMapStatus();
                }
            });
            map.on('load', () =>
            {
                if (placesMapRuntime.map !== map
                    || requestId !== placesMapRuntime.requestId) return;
                clearTimeout(placesMapRuntime.loadTimeout);
                placesMapRuntime.loadTimeout = null;
                placesMapRuntime.status = 'ready';
                placesMapRuntime.tilesAvailable = true;
                setPlacesMapStatus();
                updatePlacesMapData(placesMapRuntime.currentPlaces, { force: true });

                // Route selection is explicit navigation. Queue it until MapLibre
                // finishes loading rather than racing two animation frames.
                const pendingRouteKey = placesMapRuntime.pendingRouteFitKey;
                placesMapRuntime.pendingRouteFitKey = null;
                let cameraFocused = false;
                if (pendingRouteKey && state.placesShowRoute)
                {
                    const activeRoute = currentPlacesRoute();
                    if (activeRoute.available
                        && placesRouteFitKey(activeRoute) === pendingRouteKey)
                    {
                        fitPlacesMap(activeRoute.stops.map(stop => stop.place));
                        cameraFocused = true;
                    }
                }

                // On first entry, focus the pre-selected mapped place. After
                // user navigation, retain the saved camera on unrelated renders.
                const focusPlaceId = placesMapRuntime.pendingFocusPlaceId
                    || (!state.placesMapView.userMoved ? state.selectedPlaceId : null);
                if (!cameraFocused && focusPlaceId === state.selectedPlaceId
                    && placeHasCoordinates(getPlace(focusPlaceId)))
                {
                    updatePlacesMapSelection(focusPlaceId, { focusMap: true });
                    cameraFocused = true;
                }
                placesMapRuntime.pendingFocusPlaceId = null;
                if (!cameraFocused) restorePlacesMapView(placesMapRuntime.currentPlaces);
                updatePlacesMapToolControls();
                resolvePlacesMapWaiters(true);
                if (typeof appPerf !== 'undefined') appPerf.finish(placesMapRuntime.diagnosticTrace, 'completed');
                placesMapRuntime.diagnosticTrace = null;
                const resolvedTheme = document.documentElement.dataset.theme === 'dark'
                    ? 'dark' : 'light';
                if (placesMapRuntime.mapTheme !== resolvedTheme)
                {
                    handlePlacesMapThemeChange({ detail: { theme: resolvedTheme } });
                }
            });
            map.on('idle', () =>
            {
                if (placesMapRuntime.map === map)
                {
                    placesMapRuntime.errorCount = 0;
                }
            });
            map.on('error', event =>
            {
                if (placesMapRuntime.map !== map) return;
                console.warn('GeneoGraph map resource error:', event.error);
                ++placesMapRuntime.errorCount;
                if (placesMapRuntime.errorCount >= PLACES_MAP_CONFIG.errorThreshold)
                {
                    failPlacesMap('map.loadFailed');
                }
            });
            if (typeof ResizeObserver !== 'undefined')
            {
                placesMapRuntime.resizeObserver = new ResizeObserver(() => map.resize());
                placesMapRuntime.resizeObserver.observe(host);
            }
            placesMapRuntime.loadTimeout = setTimeout(() =>
            {
                if (requestId === placesMapRuntime.requestId
                    && !placesMapReady())
                {
                    failPlacesMap('map.loadFailed');
                }
            }, PLACES_MAP_CONFIG.loadTimeoutMs);
        })
        .catch(error =>
        {
            if (requestId !== placesMapRuntime.requestId) return;
            console.warn('GeneoGraph could not initialize MapLibre:', error);
            failPlacesMap('map.loadFailed');
        });
}

function handlePlacesMapThemeChange(event)
{
    if (!placesMapReady()) return;
    const theme = event.detail?.theme === 'dark' ? 'dark' : 'light';
    const map = placesMapRuntime.map;
    // MapLibre does not provide a reliable public getStyleUrl method.
    // Track our requested theme to avoid reloading the style on every map load.
    if (placesMapRuntime.mapTheme === theme) return;
    const nextStyle = placesMapAdapter.styleUrl(theme);
    try
    {
        placesMapRuntime.styleLoading = true;
        setPlacesMapStatus('map.loadingTitle', 'map.loadingMessage', { list: true });
        clearTimeout(placesMapRuntime.loadTimeout);
        placesMapRuntime.loadTimeout = setTimeout(() =>
        {
            if (placesMapRuntime.map === map)
            {
                failPlacesMap('map.loadFailed');
            }
        }, PLACES_MAP_CONFIG.loadTimeoutMs);
        placesMapRuntime.mapTheme = theme;
        map.setStyle(nextStyle);
    }
    catch (error)
    {
        console.warn('GeneoGraph map theme update failed:', error);
        failPlacesMap('map.loadFailed');
    }
}

window.addEventListener('geneograph-theme-change', handlePlacesMapThemeChange);

function updatePlacesMapData(places, { force = false } = {})
{
    const list = places || [];
    placesMapRuntime.currentPlaces = [...list];
    if (!placesMapReady()) return;
    const key = JSON.stringify([placesMapDataKey(list), state.language, list.map(place => place.name)]);
    if (!force && key === placesMapRuntime.mountedListKey)
    {
        updatePlacesMapSelection(state.selectedPlaceId);
        renderPlacesRouteLayer();
        return;
    }
    placesMapRuntime.markersById.forEach(marker => marker.remove());
    placesMapRuntime.markersById.clear();
    list.filter(placeHasCoordinates).forEach(place =>
    {
        const marker = createPlaceMapMarker(place);
        if (marker) placesMapRuntime.markersById.set(place.id, marker);
    });
    placesMapRuntime.mountedListKey = key;
    updatePlacesMapSelection(state.selectedPlaceId);
    renderPlaceAreaOverlays();
    renderPlacesRouteLayer();
    updatePlacesRouteControl();
    updatePlacesMapToolControls();
}

function updatePlacesMapAfterMatching(list)
{
    placesMapRuntime.currentPlaces = [...list];
    if (!placesMapReady()) return;
    const visible = new Set(list.filter(placeHasCoordinates).map(place => place.id));
    for (const [id, marker] of placesMapRuntime.markersById)
        if (!visible.has(id))
        {
            marker.remove();
            placesMapRuntime.markersById.delete(id);
        }
    for (const place of list)
        if (visible.has(place.id) && !placesMapRuntime.markersById.has(place.id))
        {
            const marker = createPlaceMapMarker(place);
            if (marker) placesMapRuntime.markersById.set(place.id, marker);
        }
    placesMapRuntime.mountedListKey = JSON.stringify([placesMapDataKey(list), state.language, list.map(place => place.name)]);
    updatePlacesMapSelection(state.selectedPlaceId);
    renderPlacesRouteLayer();
    updatePlacesRouteControl();
    updatePlacesMapToolControls();
}

function updatePlacesMapSelection(placeId, { focusMap = false } = {})
{
    placesMapRuntime.markersById.forEach((marker, id) =>
    {
        placesMapAdapter.updateSelection(marker, id === placeId);
    });
    renderPlaceAreaOverlays();
    const place = getPlace(placeId);
    if (!focusMap && placesMapRuntime.pendingFocusPlaceId !== placeId)
    {
        // A newer selection supersedes an earlier queued navigation.
        placesMapRuntime.pendingFocusPlaceId = null;
    }
    if (focusMap && placeHasCoordinates(place))
    {
        // MapLibre initializes asynchronously; do not lose explicit focus.
        placesMapRuntime.pendingFocusPlaceId = place.id;
        if (placesMapReady())
        {
            if (placeHasApproximateArea(place))
            {
                placesMapAdapter.fitPoints(
                    placesMapRuntime.map,
                    placesMapFitCoordinates(place),
                    placesMapPadding(),
                    PLACES_MAP_CONFIG.fitMaxZoom
                );
            }
            else
            {
                placesMapAdapter.focusPoint(
                    placesMapRuntime.map, placeLatLng(place), placesMapPadding(),
                    Math.min(9, PLACES_MAP_CONFIG.fitMaxZoom)
                );
            }
            // Keep explicit navigation after a map shell re-render, even if
            // restorePlacesMapView temporarily suppresses moveend capture.
            const center = placesMapRuntime.map.getCenter();
            state.placesMapView.center = { lat: center.lat, lng: center.lng };
            state.placesMapView.zoom = placesMapRuntime.map.getZoom();
            state.placesMapView.userMoved = true;
            placesMapRuntime.pendingFocusPlaceId = null;
        }
    }
}

function placesMapFitCoordinates(place)
{
    const center = placeLatLng(place);
    if (!center) return [];
    if (!placeHasApproximateArea(place)) return [center];
    const coordinates = [center];
    const origin = normalizePlaceCoordinates(place);
    for (let bearing = 0; bearing < 360; bearing += 45)
    {
        const edge = placeRadiusEdgePoint(origin, place.approximateRadiusMeters, bearing);
        coordinates.push([edge.lat, edge.lng]);
    }
    return coordinates;
}

function placesMapPadding()
{
    const width = placesMapRuntime.host?.clientWidth || 900;
    const height = placesMapRuntime.host?.clientHeight || 600;
    return {
        topLeft: [Math.round(Math.min(420, Math.max(48, width * 0.34))), Math.round(Math.min(80, Math.max(32, height * 0.1)))],
        bottomRight: [Math.round(Math.min(240, Math.max(36, width * 0.12))), Math.round(Math.min(100, Math.max(40, height * 0.12)))]
    };
}

function getProjectRouteSurnames(projectId = currentProjectId())
{
    const counts = new Map();
    const labels = new Map();
    getPeople(projectId)
        .filter(person => person && !person.deleted)
        .forEach(person =>
        {
            const surname = String(person?.names?.last || '').trim();
            if (!surname) return;
            counts.set(surname, (counts.get(surname) || 0) + 1);
            // The stored surname stays the route key; unchanged sample surnames display translated.
            if (!labels.has(surname))
                labels.set(surname, localizedBuiltInSampleField('person', person, 'names.last', { projectId: person.projectId }) || surname);
        });
    return [...counts.entries()]
        .map(([surname, count]) => ({ surname, count, label: labels.get(surname) }))
        .sort((a, b) => a.surname.localeCompare(b.surname, undefined, { sensitivity: 'base' }));
}

// Route events by person in canonical event order, derived once per events revision.
function projectRouteEventsByPerson(projectId)
{
    return acquireProjectReadModel(projectId).read('places:route-events-by-person', ['people', 'events'], () =>
    {
        const byPerson = new Map(), order = new Map();
        (sampleData.events || []).forEach((event, index) =>
        {
            if (event?.projectId !== projectId || !Array.isArray(event.personIds)) return;
            order.set(event, index);
            for (const personId of new Set(event.personIds))
            {
                if (!byPerson.has(personId)) byPerson.set(personId, []);
                byPerson.get(personId).push(event);
            }
        });
        return { byPerson, order };
    }, [sampleData.events]);
}

function getPersonRouteEvents(personId)
{
    const person = getPerson(personId);
    if (!person || person.deleted || person.projectId !== currentProjectId()) return [];
    return [...(projectRouteEventsByPerson(person.projectId).byPerson.get(person.id) || [])];
}

function getSurnameRoutePeople(surname)
{
    const expected = String(surname || '').trim();
    if (!expected) return [];
    return getPeople(currentProjectId()).filter(person =>
        person && !person.deleted && String(person?.names?.last || '').trim() === expected
    );
}

function getSurnameRouteEvents(surname, people = getSurnameRoutePeople(surname))
{
    const { byPerson, order } = projectRouteEventsByPerson(currentProjectId());
    const events = new Map();
    people
        .flatMap(person => byPerson.get(person.id) || [])
        .sort((left, right) => order.get(left) - order.get(right))
        .forEach(event => { if (event.id && !events.has(event.id)) events.set(event.id, event); });
    return [...events.values()];
}

function normalizeRouteEvent(event)
{
    const date = normalizeGenealogyDateInput(event || {});
    const sortValue = genealogyDateSortValue(date);
    const place = getPlace(event?.placeId);
    const placeIsValid = Boolean(place && place.projectId === currentProjectId());
    const coordinates = placeIsValid ? placeLatLng(place) : null;
    const hasSortableDate = Number.isFinite(sortValue);
    const hasCoordinates = Boolean(
        coordinates && validLatitude(coordinates[0]) && validLongitude(coordinates[1])
    );
    const exclusionReason = !hasSortableDate
        ? date.state === 'known' ? 'missingYear' : 'missingDate'
        : !placeIsValid
            ? 'missingPlace'
            : !hasCoordinates
                ? 'missingCoordinates'
                : '';
    return {
        event,
        eventId: String(event?.id || ''),
        personIds: [...new Set((event?.personIds || []).filter(Boolean))],
        place,
        placeId: place?.id || '',
        coordinates,
        date,
        dateLabel: formatGenealogyDateLabel(date),
        sortValue,
        hasSortableDate,
        exclusionReason,
        eligible: Boolean(hasSortableDate && placeIsValid && hasCoordinates)
    };
}

function sortRouteEvents(events)
{
    return (events || [])
        .map((event, index) => ({ ...event, originalIndex: index }))
        .sort((a, b) => a.sortValue - b.sortValue || a.originalIndex - b.originalIndex);
}

function routeStopDateLabel(stop)
{
    const first = stop?.events?.[0]?.dateLabel || '';
    const last = stop?.events?.[stop.events.length - 1]?.dateLabel || '';
    if (first && last && first !== last) return `${first} - ${last}`;
    return first || last || placesText('route.dateUnknown');
}

function collapseConsecutiveRouteStops(events)
{
    const stops = [];
    (events || []).forEach(item =>
    {
        const previous = stops[stops.length - 1];
        if (previous && !item.breakBefore && previous.placeId === item.placeId)
        {
            previous.events.push(item);
            previous.eventIds = [...new Set([...previous.eventIds, item.eventId].filter(Boolean))];
            previous.personIds = [...new Set([...previous.personIds, ...item.personIds])];
            previous.lastSortValue = item.sortValue;
            previous.dateLabel = routeStopDateLabel(previous);
            return;
        }
        stops.push({
            place: item.place,
            placeId: item.placeId,
            coordinates: item.coordinates,
            events: [item],
            eventIds: item.eventId ? [item.eventId] : [],
            personIds: [...item.personIds],
            firstSortValue: item.sortValue,
            lastSortValue: item.sortValue,
            breakBefore: Boolean(item.breakBefore),
            dateLabel: item.dateLabel || placesText('route.dateUnknown')
        });
    });
    return stops.map((stop, index) => ({ ...stop, sequence: index + 1 }));
}

function derivePlacesRoute(selection = {})
{
    const mode = ['person', 'surname'].includes(selection.mode) ? selection.mode : 'none';
    const person = mode === 'person' ? getPerson(selection.personId) : null;
    const surname = mode === 'surname' ? String(selection.surname || '').trim() : '';
    const people = mode === 'surname' ? getSurnameRoutePeople(surname) : (person ? [person] : []);
    const validSubject = mode === 'person'
        ? Boolean(person && !person.deleted && person.projectId === currentProjectId())
        : Boolean(surname && people.length);
    const sourceEvents = validSubject
        ? (mode === 'person' ? getPersonRouteEvents(person.id) : getSurnameRouteEvents(surname, people))
        : [];
    const normalized = sortRouteEvents(sourceEvents.map(normalizeRouteEvent));
    let breakBefore = false;
    const eligible = [];
    normalized.forEach(item =>
    {
        if (!item.eligible)
        {
            if (item.hasSortableDate) breakBefore = true;
            return;
        }
        eligible.push({ ...item, breakBefore });
        breakBefore = false;
    });
    const stops = collapseConsecutiveRouteStops(eligible);
    const distinctPositions = new Set(stops.map(stop =>
        `${Number(stop.coordinates[0]).toFixed(6)},${Number(stop.coordinates[1]).toFixed(6)}`
    ));
    const excludedByReason = normalized.reduce((counts, item) =>
    {
        if (item.eligible || !item.exclusionReason) return counts;
        counts[item.exclusionReason] += 1;
        return counts;
    }, { missingDate: 0, missingYear: 0, missingPlace: 0, missingCoordinates: 0 });
    const available = stops.length >= 2 && distinctPositions.size >= 2;
    const firstDate = stops[0]?.events?.[0]?.dateLabel || '';
    const finalStop = stops[stops.length - 1];
    const lastDate = finalStop?.events?.[finalStop.events.length - 1]?.dateLabel || '';
    return {
        mode,
        configured: validSubject,
        subject: mode === 'person' ? peopleDisplayPersonName(person)
            // Same label as the surname list: the first listed person's displayed surname.
            : (people[0] && localizedBuiltInSampleField('person', people[0], 'names.last', { projectId: people[0].projectId }) || surname),
        personId: person?.id || '',
        surname,
        people,
        peopleCount: people.length,
        sourceEventCount: sourceEvents.length,
        excludedCount: normalized.filter(item => !item.eligible).length,
        excludedByReason,
        stops,
        distinctPlaceCount: distinctPositions.size,
        available,
        dateSpan: firstDate && lastDate && firstDate !== lastDate
            ? `${firstDate} - ${lastDate}`
            : firstDate || lastDate || ''
    };
}

function routeHasApproximateStops(route)
{
    return (route?.stops || []).some(stop => placeHasApproximateArea(stop.place));
}

function derivePlacesRouteSegments(route)
{
    const segments = [];
    (route?.stops || []).forEach(stop =>
    {
        if (!segments.length || stop.breakBefore) segments.push([]);
        segments[segments.length - 1].push(stop);
    });
    return segments;
}

function placesRouteFitKey(route)
{
    return route?.configured
        ? [currentProjectId(), route.mode, route.personId || '', route.surname || ''].join('|')
        : '';
}

function currentPlacesRouteSelection()
{
    return {
        mode: state.placesRouteMode,
        personId: state.placesRoutePersonId,
        surname: state.placesRouteSurname
    };
}

function currentPlacesRoute()
{
    return derivePlacesRoute(currentPlacesRouteSelection());
}

function normalizePlacesRouteSelection()
{
    const route = currentPlacesRoute();
    if (state.placesRouteMode !== 'none' && !route.configured)
    {
        clearPlacesRoute();
        return derivePlacesRoute({ mode: 'none' });
    }
    return route;
}

function clearPlacesRoute()
{
    state.placesRouteMode = 'none';
    state.placesRoutePersonId = '';
    state.placesRouteSurname = '';
    state.placesShowRoute = false;
    placesMapRuntime.pendingRouteFitKey = null;
}

function createPlacesRouteStopHtml(stop, totalStops)
{
    const isStart = stop.sequence === 1;
    const isEnd = stop.sequence === totalStops;
    return '<span class="places-route-marker'
        + (isStart ? ' is-start' : '')
        + (isEnd ? ' is-end' : '')
        + '" aria-hidden="true"><span>' + stop.sequence + '</span></span>';
}

function renderPlacesRouteLayer()
{
    if (!placesMapReady() || placesMapRuntime.styleLoading) return;
    const map = placesMapRuntime.map;
    if (placesMapRuntime.routeLayer)
    {
        placesMapRuntime.routeLayer.remove();
        placesMapRuntime.routeLayer = null;
    }
    placesMapAdapter.clearLineSegments(map);
    const route = normalizePlacesRouteSelection();
    renderPlaceAreaOverlays(route);
    if (!state.placesShowRoute || !route.available) return;
    const color = getComputedStyle(document.documentElement)
        .getPropertyValue('--gg-primary').trim();
    placesMapAdapter.setLineSegments(
        map,
        derivePlacesRouteSegments(route).map(segment =>
            segment.map(stop => stop.coordinates)
        ),
        color
    );
    const markers = [];
    route.stops.forEach(stop =>
    {
        const eventContext = stop.events
            .map(item => projectedEventTitleText(item.event?.title || item.event?.type) || placesText('route.event'))
            .join(', ');
        const approximate = placeHasApproximateArea(stop.place);
        const uncertainty = approximate
            ? placesText('directory.approximateLocation') + ': '
                + formatPlaceRadius(stop.place.approximateRadiusMeters)
            : '';
        const placeName = placeLocalizedDisplayText(stop.place);
        const name = placesText('route.stopPosition', { index: stop.sequence, total: route.stops.length }) + ': '
            + placeName + '; ' + stop.dateLabel + '; '
            + route.subject + '; ' + eventContext
            + (uncertainty ? '; ' + uncertainty : '');
        const tooltip = '<strong>' + stop.sequence + '. '
            + escapeHtml(placeName) + '</strong><br>'
            + escapeHtml(stop.dateLabel)
            + (uncertainty ? '<br>' + escapeHtml(uncertainty) : '')
            + (eventContext ? '<br>' + escapeHtml(eventContext) : '');
        markers.push(placesMapAdapter.createMarker(map, stop.coordinates, {
            className: 'places-route-marker-icon',
            html: createPlacesRouteStopHtml(stop, route.stops.length),
            title: name,
            anchor: 'center',
            tooltipHtml: tooltip,
            onSelect: () => selectPlace(stop.placeId, { focusMap: false })
        }));
    });
    placesMapRuntime.routeLayer = {
        remove()
        {
            markers.forEach(marker => marker.remove());
            placesMapAdapter.clearLineSegments(map);
        }
    };
}

function updatePlacesRouteControl()
{
    const button = document.getElementById('placesRouteMenu');
    if (!button) return;
    const route = normalizePlacesRouteSelection();
    const active = Boolean(state.placesShowRoute && route.configured);
    button.classList.toggle('active', active);
    button.setAttribute('aria-label', route.configured
        ? `${placesText('route.routeSettings')}: ${route.subject}; ${placesText(route.available ? 'route.active' : 'route.needsAttention')}`
        : placesText('route.routeSettings'));
    button.title = route.configured
        ? `${route.subject} - ${placesText(route.available ? 'route.active' : 'route.needsAttention')}`
        : placesText('route.routeSettings');
}

function fitPlacesMap(places = placesMapRuntime.currentPlaces || [], { markUserMoved = true } = {})
{
    if (!placesMapReady()) return;
    const map = placesMapRuntime.map;
    const mappedPlaces = (places || []).filter(placeHasCoordinates);
    const points = mappedPlaces.flatMap(placesMapFitCoordinates);
    const padding = placesMapPadding();
    placesMapRuntime.suppressViewCapture = !markUserMoved;
    if (points.length > 1)
    {
        placesMapAdapter.fitPoints(
            map, points, padding, PLACES_MAP_CONFIG.fitMaxZoom
        );
    }
    else if (points.length === 1)
    {
        // points already contains [latitude, longitude] tuples (not Places).
        map.jumpTo({
            center: placesMapAdapter.toLngLat(points[0]),
            zoom: Math.min(11, PLACES_MAP_CONFIG.fitMaxZoom)
        });
        placesMapAdapter.focusPoint(map, points[0], padding);
    }
    else
    {
        map.jumpTo({
            center: [PLACES_MAP_CONFIG.defaultCenter.lng, PLACES_MAP_CONFIG.defaultCenter.lat],
            zoom: PLACES_MAP_CONFIG.defaultZoom
        });
        setPlacesMapStatus('map.noMappedTitle', 'map.noMappedMessage');
    }
    state.placesMapView.lastFitKey = placesMapDataKey(mappedPlaces);
    state.placesMapView.userMoved = markUserMoved;
    requestAnimationFrame(() =>
    {
        placesMapRuntime.suppressViewCapture = false;
    });
}

function bindPlacesMapEditingControls()
{
    main
        .querySelector(
            '#placesMapInfoToggle'
        )
        ?.addEventListener(
            'click',
            event =>
            {
                state.placesMapInfoExpanded =
                    !state.placesMapInfoExpanded;

                const panel =
                    main.querySelector(
                        '#placesMapInfoPanel'
                    );

                if (panel)
                {
                    panel.hidden =
                        !state.placesMapInfoExpanded;
                }

                event.currentTarget
                    .setAttribute(
                        'aria-expanded',
                        String(
                            state.placesMapInfoExpanded
                        )
                    );

                event.currentTarget
                    .classList
                    .toggle(
                        'active',
                        state.placesMapInfoExpanded
                    );
            }
        );

    main.querySelectorAll('[name="placesMapLocationMode"]').forEach(input =>
    {
        input.addEventListener('change', () =>
        {
            if (input.checked) setPlacesMapLocationMode(input.value);
        });
    });
    const radiusInput = main.querySelector('#placesMapRadiusInput');
    radiusInput?.addEventListener('input', () => setPlacesMapRadius(radiusInput.value));
    radiusInput?.addEventListener('blur', () =>
    {
        const radius = readPlaceEditorRadiusState(radiusInput.value);
        if (!radius.valid) return;
        radiusInput.value = radius.formatted;
        setPlacesMapRadius(radiusInput.value);
    });

    main
        .querySelector(
            '#placesUseMapCentre'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                const center =
                    placesMapRuntime
                        .map
                        ?.getCenter();

                if (center)
                {
                    updatePlacesDraftCoordinates(
                        center
                    );
                }
            }
        );

    main
        .querySelector(
            '#placesCopyCoordinates'
        )
        ?.addEventListener(
            'click',
            async () =>
            {
                const pending =
                    placesMapRuntime
                        .pendingLatLng;

                if (!pending)
                {
                    return;
                }

                const text =
                    formatMapCoordinatePair(
                        pending
                    );

                try
                {
                    await navigator
                        .clipboard
                        .writeText(text);

                    showToast(placesText('toasts.coordinatesCopied'));
                }
                catch
                {
                    showToast(text);
                }
            }
        );

    main
        .querySelector(
            '#placesCancelMapEdit'
        )
        ?.addEventListener(
            'click',
            cancelPlacesMapEditing
        );

    main
        .querySelector(
            '#placesConfirmMapEdit'
        )
        ?.addEventListener(
            'click',
            completePlaceEditorMapSelection
        );

    syncPlacesMapEditingUi();
}

