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
    menu.className = 'menu-popover app-action-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    const item = (action, key, itemIcon, disabled = false) =>
        ({ action, icon: itemIcon, text: placesText(`map.contextMenu.${key}`), disabled });
    menu.innerHTML = renderActionMenuGroups([
        { items: [item('add', 'addHere', icon.plus), item('move', 'moveHere', icon.mapPin, !selected)] },
        { items: [item('copy', 'copyCoordinates', icon.copy), item('centre', 'centreHere', icon.mapCenter)] }
    ], 'data-action');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, null, { point: { x: point.clientX, y: point.clientY } });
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

function createPlaceMapMarker(place, context = placesMapMarkerContext())
{
    const latLng = placeLatLng(place);
    if (!latLng || !placesMapReady()) return null;
    // Pins outlive a switch between Places and Origins, so the mode is read on use.
    const marker = placesMapAdapter.createMarker(placesMapRuntime.map, latLng, {
        className: 'places-map-marker-icon',
        selected: place.id === placesMapSelectedPlaceId(),
        onSelect: () => placesOriginsActive() ? selectPlacesOriginsPlace(place.id)
            : selectPlace(place.id, { source: 'map', focusMap: false }),
        tooltipHtml: () => placesOriginsActive() ? placesOriginsMarkerTooltipHtml(getPlace(place.id) || place)
            : placeMapMarkerTooltipHtml(getPlace(place.id) || place)
    });
    if (context) paintPlaceMapMarker(marker, place, context);
    return marker;
}

// The highlighted pin: the selected place, or in Origins the selected birthplace.
function placesMapSelectedPlaceId()
{
    return placesOriginsActive() ? placesOriginsView().placeId : state.selectedPlaceId;
}

// What every pin needs from the visible journeys and Colour by, computed once per paint pass.
function placesMapMarkerContext()
{
    if (placesOriginsActive()) return placesOriginsMarkerContext();
    const journeys = placesMapJourneyState();
    return {
        journeys,
        palette: placeJourneyPalette(),
        colors: placeMarkerColorAssignments(placesMapRuntime.currentPlaces || []).assignments,
        dimOthers: journeys.derived.some(derived => derived.stops.length)
    };
}

function placesMapJourneyState()
{
    const view = placesJourneyView();
    const derived = view.journeys.length
        ? derivePlaceJourneys(view.journeys, view.stopRules).filter(item => item.journey.visible)
        : [];
    const stopsByPlace = new Map();
    derived.forEach(item => item.stops.forEach(stop =>
    {
        if (!stopsByPlace.has(stop.placeId)) stopsByPlace.set(stop.placeId, []);
        stopsByPlace.get(stop.placeId).push({ derived: item, stop });
    }));
    return { view, derived, stopsByPlace };
}

// Stop numbers of one journey at a place, e.g. "1 · 4".
function placeJourneyStopNumbers(entries)
{
    return entries.map(entry => entry.stop.sequence).join(' · ');
}

function placeMapMarkerStops(placeId, context)
{
    const byJourney = new Map();
    for (const entry of context.journeys.stopsByPlace.get(placeId) || [])
    {
        if (!byJourney.has(entry.derived.id)) byJourney.set(entry.derived.id, []);
        byJourney.get(entry.derived.id).push(entry);
    }
    return [...byJourney.values()];
}

function placeMapMarkerColorSlot(place, context)
{
    return normalizePlaceMarker(place.marker)?.color || context.colors.get(place.id)?.slot || '';
}

function paintPlaceMapMarker(marker, place, context)
{
    if (context.origins)
    {
        paintPlacesOriginsMarker(marker, place, context);
        return;
    }
    const element = marker?.getElement();
    if (!element) return;
    const selected = place.id === state.selectedPlaceId;
    const style = normalizePlaceMarker(place.marker);
    const slot = placeMapMarkerColorSlot(place, context);
    const groups = placeMapMarkerStops(place.id, context);
    const iconName = style?.icon ? PLACE_MARKER_ICONS[style.icon] : '';
    const shownGroups = groups.slice(0, 3);
    const badges = shownGroups.map(entries =>
    {
        const derived = entries[0].derived;
        const total = derived.stops.length;
        const sequences = entries.map(entry => entry.stop.sequence);
        return `<span class="map-place-stop${sequences.includes(1) ? ' is-start' : ''}${sequences.includes(total) ? ' is-end' : ''}"
            style="${placeJourneyColorStyle(derived.journey.colorSlot, 'journey', context.palette)}">${escapeHtml(placeJourneyStopNumbers(entries))}</span>`;
    }).join('') + (groups.length > shownGroups.length
        ? `<span class="map-place-stop is-more">+${groups.length - shownGroups.length}</span>` : '');
    element.classList.toggle('is-selected', selected);
    element.classList.toggle('is-journey-stop', groups.length > 0);
    element.classList.toggle('is-dimmed', context.dimOthers && !groups.length);
    const html = `<span class="map-place-marker${selected ? ' selected' : ''}${slot ? ' has-color' : ''}"
            ${slot ? `style="${placeJourneyColorStyle(slot, 'pin', context.palette)}"` : ''} aria-hidden="true">
            <span class="map-place-marker-glyph">${iconName ? icon[iconName] : ''}</span>
        </span>${badges ? `<span class="map-place-stops" aria-hidden="true">${badges}</span>` : ''}`;
    // Most renders change nothing on a pin; keep its nodes when the markup is the same.
    if (marker.geneoPaintedHtml !== html)
    {
        element.innerHTML = html;
        marker.geneoPaintedHtml = html;
    }
    const label = placeMapMarkerLabel(place, groups);
    element.title = label;
    element.setAttribute('aria-label', label);
}

function placeMapMarkerLabel(place, groups = [])
{
    const approximate = placeHasApproximateArea(place)
        ? ' · ' + placesText('directory.approximateLocation') + ': ' + formatPlaceRadius(place.approximateRadiusMeters)
        : '';
    const stops = groups.map(entries => placesText('journeys.markerStops', {
        name: entries[0].derived.subject,
        stops: placeJourneyStopNumbers(entries),
        total: entries[0].derived.stops.length
    }));
    return placesText('route.selectPlace') + ': ' + placeLocalizedDisplayText(place) + approximate
        + (stops.length ? '; ' + stops.join('; ') : '');
}

function placeMapMarkerTooltipHtml(place)
{
    const context = placesMapMarkerContext();
    const lines = [`<strong>${escapeHtml(placeLocalizedDisplayText(place))}</strong>`];
    if (placeHasApproximateArea(place))
        lines.push(escapeHtml(placesText('directory.approximateLocation') + ': ' + formatPlaceRadius(place.approximateRadiusMeters)));
    const colorInfo = context.colors.get(place.id);
    if (!normalizePlaceMarker(place.marker)?.color && colorInfo?.types?.length > 1)
        lines.push(escapeHtml(colorInfo.types.map(type => placeEventTypeLabel(type === 'other' ? '' : type)).join(', ')));
    placeMapMarkerStops(place.id, context).forEach(entries =>
    {
        lines.push(`<span class="places-map-tooltip-journey" style="${placeJourneyColorStyle(entries[0].derived.journey.colorSlot, 'journey', context.palette)}">${escapeHtml(entries[0].derived.subject)}</span>`);
        entries.forEach(({ stop }) => lines.push(escapeHtml(`${stop.sequence}. ${stop.dateLabel} · ${placeJourneyStopEventText(stop)}`)));
    });
    return lines.join('<br>');
}

function placeJourneyStopEventText(stop)
{
    return [...new Set(stop.events.map(item =>
        projectedEventTitleText(item.event?.title || item.event?.type) || placesText('route.event')))].join(', ');
}

function renderPlaceAreaOverlays(journeys = null)
{
    if (!placesMapReady() || placesMapRuntime.styleLoading) return;
    const map = placesMapRuntime.map;
    const places = new Map();
    (placesMapRuntime.currentPlaces || []).forEach(place =>
    {
        if (placeHasApproximateArea(place)) places.set(place.id, place);
    });
    for (const derived of (journeys || placesMapJourneyState()).derived)
        for (const stop of derived.stops)
            if (placeHasApproximateArea(stop.place)) places.set(stop.place.id, stop.place);
    const colors = getComputedStyle(document.documentElement);
    const normal = colors.getPropertyValue('--gg-accent-map-cyan-accent').trim();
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
                fillOpacity: isSelected ? 0.2 : 0.1,
                dashed: true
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
    placesMapAdapter.clearJourneyLines(placesMapRuntime.map);
    placesMapRuntime.journeyOnlyPlaceIds = new Set();
    if (placesMapRuntime.map)
    {
        placesMapRuntime.map.remove();
    }
    placesMapRuntime.map = null;
    placesMapRuntime.host = null;
    placesMapRuntime.projectId = null;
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
        placesMapRuntime.pendingJourneyFitKey = null;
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
                    renderPlacesJourneyLayer();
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

                // Showing journeys is explicit navigation. Queue it until MapLibre
                // finishes loading rather than racing two animation frames.
                const pendingJourneyKey = placesMapRuntime.pendingJourneyFitKey;
                placesMapRuntime.pendingJourneyFitKey = null;
                let cameraFocused = false;
                if (pendingJourneyKey && pendingJourneyKey === placesJourneyFitKey())
                {
                    fitPlacesMapToJourneys();
                    cameraFocused = true;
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
        updatePlacesMapSelection(placesMapSelectedPlaceId());
        renderPlacesJourneyLayer();
        return;
    }
    placesMapRuntime.markersById.forEach(marker => marker.remove());
    placesMapRuntime.markersById.clear();
    placesMapRuntime.journeyOnlyPlaceIds = new Set();
    // Pins are painted once below, with the journeys and colours of this pass.
    list.filter(placeHasCoordinates).forEach(place =>
    {
        const marker = createPlaceMapMarker(place, null);
        if (marker) placesMapRuntime.markersById.set(place.id, marker);
    });
    placesMapRuntime.mountedListKey = key;
    updatePlacesMapSelection(placesMapSelectedPlaceId());
    renderPlacesJourneyLayer();
    updatePlacesJourneyControl();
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
            const marker = createPlaceMapMarker(place, null);
            if (marker) placesMapRuntime.markersById.set(place.id, marker);
        }
    placesMapRuntime.mountedListKey = JSON.stringify([placesMapDataKey(list), state.language, list.map(place => place.name)]);
    updatePlacesMapSelection(placesMapSelectedPlaceId());
    renderPlacesJourneyLayer();
    updatePlacesJourneyControl();
    updatePlacesMapToolControls();
}

function updatePlacesMapSelection(placeId, { focusMap = false } = {})
{
    placesMapRuntime.markersById.forEach((marker, id) =>
    {
        placesMapAdapter.updateSelection(marker, id === placeId);
    });
    renderPlaceAreaOverlays();
    syncPlacesJourneyPanelSelection(placeId);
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

function placesJourneyFitKey(view = placesJourneyView())
{
    return [currentProjectId(), ...placeJourneysVisible(view).map(journey => journey.id)].join('|');
}

// Fit the camera to every stop of the visible journeys, after the map is ready.
function fitPlacesMapToJourneys()
{
    const places = placesMapJourneyState().derived.flatMap(derived => derived.stops.map(stop => stop.place));
    if (places.length) fitPlacesMap(places);
}

// One pin per place: the visible list plus places that only a visible journey reaches.
function syncPlacesJourneyOnlyMarkers(context)
{
    const listed = new Set((placesMapRuntime.currentPlaces || []).map(place => place.id));
    const wanted = new Set([...context.journeys.stopsByPlace.keys()].filter(id => !listed.has(id)));
    for (const id of placesMapRuntime.journeyOnlyPlaceIds)
    {
        if (wanted.has(id) || listed.has(id)) continue;
        placesMapRuntime.markersById.get(id)?.remove();
        placesMapRuntime.markersById.delete(id);
    }
    for (const id of wanted)
    {
        const place = getPlace(id);
        if (!placesMapRuntime.markersById.has(id) && place && placeHasCoordinates(place))
        {
            const marker = createPlaceMapMarker(place, context);
            if (marker) placesMapRuntime.markersById.set(id, marker);
        }
    }
    placesMapRuntime.journeyOnlyPlaceIds = wanted;
}

function repaintPlacesMapMarkers(context = placesMapMarkerContext())
{
    syncPlacesJourneyOnlyMarkers(context);
    placesMapRuntime.markersById.forEach((marker, id) =>
    {
        const place = getPlace(id);
        if (place) paintPlaceMapMarker(marker, place, context);
    });
}

function renderPlacesJourneyLayer()
{
    if (!placesMapReady() || placesMapRuntime.styleLoading) return;
    const map = placesMapRuntime.map;
    const context = placesMapMarkerContext();
    renderPlaceAreaOverlays(context.journeys);
    repaintPlacesMapMarkers(context);
    const theme = placeJourneyCurrentTheme();
    const casing = placeJourneyCasing(theme);
    if (context.origins)
    {
        placesMapAdapter.setJourneyLines(map, placesOriginsLineFeatures(context, theme), casing);
        return;
    }
    const visible = context.journeys.derived.filter(derived => derived.stops.length >= 2);
    const features = visible.flatMap((derived, index) =>
    {
        const tones = placeJourneyTones(derived.journey.colorSlot, theme, context.palette);
        // Spread journeys that share a road so each line stays visible.
        const offset = (index - (visible.length - 1) / 2) * 4;
        return derivePlaceJourneySegments(derived).map(segment => ({
            coordinates: [segment.from.coordinates, segment.to.coordinates],
            color: tones.line,
            ink: tones.ink,
            gap: segment.gap,
            offset
        }));
    });
    placesMapAdapter.setJourneyLines(map, features, casing);
}

function updatePlacesJourneyControl()
{
    const button = document.getElementById('placesJourneysButton');
    if (!button) return;
    const view = placesJourneyView();
    const visible = placeJourneysVisible(view).length;
    button.classList.toggle('active', visible > 0);
    const label = visible
        ? placesText('journeys.toolbarActive', { count: visible })
        : placesText('journeys.title');
    button.setAttribute('aria-label', label);
    button.title = label;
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
        if (projectPlaces().length) setPlacesMapStatus('map.noMappedTitle', 'map.noMappedMessage', { add: true });
        else setPlacesMapStatus('map.noPlacesTitle', 'map.noPlacesMessage', { add: true });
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

