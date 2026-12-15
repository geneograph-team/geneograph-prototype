/*
 * Renderer boundary for Places. No place-record or journey derivation logic here.
 * MapLibre is imported only when a hosted Places map is requested.
 */
const placesMapAdapter = (function ()
{
    let libraryPromise = null;
    let library = null;

    function toLngLat(point)
    {
        if (Array.isArray(point)) return [Number(point[1]), Number(point[0])];
        return [Number(point.lng), Number(point.lat)];
    }

    function fromLngLat(point)
    {
        return { lat: Number(point.lat), lng: Number(point.lng) };
    }

    function supportedProtocol()
    {
        return window.location.protocol === 'http:' || window.location.protocol === 'https:';
    }

    async function load()
    {
        if (!supportedProtocol()) throw new Error('Map requires a hosted HTTP(S) page.');
        if (!libraryPromise)
        {
            libraryPromise = import(new URL(PLACES_MAP_CONFIG.moduleUrl, document.baseURI).href)
                .then(module =>
                {
                    if (typeof module.Map !== 'function'
                        || (typeof module.supported === 'function' && !module.supported()))
                    {
                        throw new Error('MapLibre/WebGL2 is unavailable.');
                    }
                    library = module;
                    return module;
                })
                .catch(error =>
                {
                    libraryPromise = null;
                    throw error;
                });
        }
        return libraryPromise;
    }

    function styleUrl(theme)
    {
        return theme === 'dark'
            ? new URL(PLACES_MAP_CONFIG.styles.dark, document.baseURI).href
            : PLACES_MAP_CONFIG.styles.light;
    }

    // OpenFreeMap Liberty may deliver nullable ref_length values. Patch only
    // the known unsafe expressions before MapLibre compiles the style, including
    // on subsequent setStyle calls. Leave future upstream fixes untouched.
    function guardRoadShieldFilters(previousStyle, nextStyle)
    {
        if (!Array.isArray(nextStyle?.layers)) return nextStyle;

        const ids = ['highway-shield-non-us', 'highway-shield-us-interstate', 'road_shield_us'];
        const comparison = JSON.stringify(['<=', ['get', 'ref_length'], 6]);
        const guard = ['==', ['typeof', ['get', 'ref_length']], 'number'];
        const guardKey = JSON.stringify(guard);
        let changed = false;
        const layers = nextStyle.layers.map(layer =>
        {
            if (!ids.includes(layer.id) || layer.type !== 'symbol'
                || layer.source !== 'openmaptiles' || layer['source-layer'] !== 'transportation_name'
                || !Array.isArray(layer.filter) || layer.filter[0] !== 'all') return layer;

            const index = layer.filter.findIndex((part, i) => i > 0 && JSON.stringify(part) === comparison);
            if (index < 0 || layer.filter.slice(1, index).some(part => JSON.stringify(part) === guardKey))
            {
                return layer;
            }

            const filter = layer.filter.slice();
            filter.splice(index, 0, guard);
            changed = true;
            return { ...layer, filter };
        });

        return changed ? { ...nextStyle, layers } : nextStyle;
    }

    function createMap(host, theme)
    {
        const map = new library.Map({
            container: host,
            style: styleUrl(theme),
            transformStyle: guardRoadShieldFilters,
            center: [PLACES_MAP_CONFIG.defaultCenter.lng, PLACES_MAP_CONFIG.defaultCenter.lat],
            zoom: PLACES_MAP_CONFIG.defaultZoom,
            minZoom: PLACES_MAP_CONFIG.minZoom,
            maxZoom: PLACES_MAP_CONFIG.maxZoom,
            maxPitch: 0,
            dragRotate: false,
            pitchWithRotate: false,
            attributionControl: true,
            locale: {
                'Map.Title': i18nT('places:map.canvasTitle'),
                'AttributionControl.ToggleAttribution': i18nT('places:map.toggleAttribution')
            }
        });
        return map;
    }

    function createMarker(map, latLng, {
        className = 'places-map-marker-icon',
        html = '',
        title = '',
        selected = false,
        draggable = false,
        anchor = 'bottom',
        onSelect = null,
        onDrag = null,
        tooltipHtml = ''
    } = {})
    {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = className;
        element.classList.toggle('is-selected', selected);
        element.title = title;
        element.setAttribute('aria-label', title);
        element.innerHTML = html;
        const marker = new library.Marker({
            element,
            draggable,
            anchor
        }).setLngLat(toLngLat(latLng)).addTo(map);

        if (onSelect)
        {
            element.addEventListener('click', event =>
            {
                event.preventDefault();
                event.stopPropagation();
                onSelect();
            });
        }
        if (onDrag)
        {
            marker.on('drag', () => onDrag(fromLngLat(marker.getLngLat())));
            marker.on('dragend', () => onDrag(fromLngLat(marker.getLngLat())));
            // Custom DOM markers own keyboard editing, unlike default MapLibre markers.
            element.addEventListener('keydown', event =>
            {
                if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
                {
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                const point = map.project(marker.getLngLat());
                const pixels = event.shiftKey ? 10 : 1;
                if (event.key === 'ArrowLeft') point.x -= pixels;
                if (event.key === 'ArrowRight') point.x += pixels;
                if (event.key === 'ArrowUp') point.y -= pixels;
                if (event.key === 'ArrowDown') point.y += pixels;
                const next = map.unproject(point);
                marker.setLngLat([next.lng, next.lat]);
                onDrag(fromLngLat(next));
            });
        }
        if (tooltipHtml)
        {
            const popup = new library.Popup({
                closeButton: false,
                closeOnClick: false,
                offset: 14
            });
            // A function is read when shown, so the tooltip follows the current records.
            const show = () =>
            {
                popup.setHTML(typeof tooltipHtml === 'function' ? tooltipHtml() : tooltipHtml);
                marker.setPopup(popup);
                if (!popup.isOpen()) popup.addTo(map);
            };
            element.addEventListener('mouseenter', show);
            element.addEventListener('mouseleave', () => popup.remove());
            element.addEventListener('focus', show);
            element.addEventListener('blur', () => popup.remove());
        }
        return marker;
    }

    function updateSelection(marker, selected)
    {
        if (!marker) return;
        const element = marker.getElement();
        element.classList.toggle('is-selected', selected);
        const inner = element.querySelector('.map-place-marker');
        if (inner) inner.classList.toggle('selected', selected);
    }

    function fitPoints(map, points, padding, maxZoom)
    {
        if (!points.length) return;
        const bounds = new library.LngLatBounds();
        points.forEach(point => bounds.extend(toLngLat(point)));
        map.fitBounds(bounds, {
            padding: {
                top: padding.topLeft[1], right: padding.bottomRight[0],
                bottom: padding.bottomRight[1], left: padding.topLeft[0]
            },
            maxZoom,
            duration: 0
        });
    }

    function focusPoint(map, point, padding, minZoom = 0)
    {
        // Center explicit navigation in usable space and show enough detail
        // when the previous map view was zoomed out to a country/continent.
        const offset = [
            (padding.topLeft[0] - padding.bottomRight[0]) / 2,
            (padding.topLeft[1] - padding.bottomRight[1]) / 2
        ];
        map.easeTo({
            center: toLngLat(point),
            offset,
            zoom: Math.max(map.getZoom(), minZoom),
            duration: 0
        });
    }

    // A small direction arrow per line colour, outlined for contrast on any basemap.
    function journeyArrowImage(color, outline)
    {
        const size = 32, samples = 4;
        const data = new Uint8Array(size * size * 4);
        const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
        const fill = rgb(color), edge = rgb(outline);
        // Arrow pointing along +x (the line's direction) in a 32 px image at pixel ratio 2.
        const inside = (x, y, grow) =>
        {
            const ax = 9 - grow, bx = 25 + grow, half = 9 + grow;
            if (x < ax || x > bx) return false;
            const allowed = half * (bx - x) / (bx - ax);
            return Math.abs(y - 16) <= allowed;
        };
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++)
            {
                let coreHits = 0, edgeHits = 0;
                for (let sy = 0; sy < samples; sy++)
                    for (let sx = 0; sx < samples; sx++)
                    {
                        const px = x + (sx + 0.5) / samples, py = y + (sy + 0.5) / samples;
                        if (inside(px, py, 0)) coreHits++;
                        else if (inside(px, py, 2.5)) edgeHits++;
                    }
                const total = samples * samples;
                const alpha = (coreHits + edgeHits) / total;
                if (!alpha) continue;
                const mix = coreHits / (coreHits + edgeHits);
                const index = (y * size + x) * 4;
                for (let channel = 0; channel < 3; channel++)
                    data[index + channel] = Math.round(fill[channel] * mix + edge[channel] * (1 - mix));
                data[index + 3] = Math.round(alpha * 255);
            }
        return { width: size, height: size, data };
    }

    const JOURNEY_SOURCE = 'places-journey-lines';
    const JOURNEY_LAYERS = ['places-journey-casing', 'places-journey-gap', 'places-journey-line', 'places-journey-arrow'];

    // features: [{ coordinates: [[lat, lng], ...], color, gap, offset, opacity }]; casing is drawn under every line.
    function setJourneyLines(map, features, casing)
    {
        if (!map?.getStyle()) return;
        const data = {
            type: 'FeatureCollection',
            features: features.map(feature =>
            {
                const arrow = 'places-journey-arrow-' + feature.color.slice(1) + '-' + casing.slice(1);
                if (!map.hasImage(arrow)) map.addImage(arrow, journeyArrowImage(feature.color, casing), { pixelRatio: 2 });
                return {
                    type: 'Feature',
                    properties: { color: feature.color, casing, gap: feature.gap, offset: feature.offset, opacity: feature.opacity ?? 1, arrow },
                    geometry: { type: 'LineString', coordinates: feature.coordinates.map(toLngLat) }
                };
            })
        };
        if (map.getSource(JOURNEY_SOURCE))
        {
            map.getSource(JOURNEY_SOURCE).setData(data);
            return;
        }
        map.addSource(JOURNEY_SOURCE, { type: 'geojson', data });
        const layout = { 'line-cap': 'round', 'line-join': 'round' };
        map.addLayer({
            id: 'places-journey-casing', type: 'line', source: JOURNEY_SOURCE, layout,
            paint: { 'line-color': ['get', 'casing'], 'line-width': ['case', ['==', ['get', 'gap'], true], 5, 8],
                'line-opacity': ['*', ['get', 'opacity'], ['case', ['==', ['get', 'gap'], true], 0.55, 0.85]],
                'line-offset': ['get', 'offset'] }
        });
        map.addLayer({
            id: 'places-journey-gap', type: 'line', source: JOURNEY_SOURCE, filter: ['==', ['get', 'gap'], true],
            layout: { 'line-join': 'round' },
            paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-offset': ['get', 'offset'],
                'line-opacity': ['get', 'opacity'], 'line-dasharray': [1.5, 1.5] }
        });
        map.addLayer({
            id: 'places-journey-line', type: 'line', source: JOURNEY_SOURCE, filter: ['!=', ['get', 'gap'], true], layout,
            paint: { 'line-color': ['get', 'color'], 'line-width': 4.5, 'line-offset': ['get', 'offset'],
                'line-opacity': ['get', 'opacity'] }
        });
        map.addLayer({
            id: 'places-journey-arrow', type: 'symbol', source: JOURNEY_SOURCE,
            layout: {
                'symbol-placement': 'line-center',
                'icon-image': ['get', 'arrow'],
                'icon-rotation-alignment': 'map',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true
            },
            paint: { 'icon-opacity': ['get', 'opacity'] }
        });
    }

    function clearJourneyLines(map)
    {
        if (!map || !map.getStyle()) return;
        for (const layer of JOURNEY_LAYERS) if (map.getLayer(layer)) map.removeLayer(layer);
        if (map.getSource(JOURNEY_SOURCE)) map.removeSource(JOURNEY_SOURCE);
    }

    // Future #154 supplies a geographic-radius polygon, never a pixel circle.
    function setArea(map, id, feature, {
        fillColor, outlineColor, fillOpacity = 0.16, dashed = false
    })
    {
        if (!map.getStyle()) return;
        const sourceId = 'places-area-' + id;
        if (map.getSource(sourceId))
        {
            map.getSource(sourceId).setData(feature);
            if (map.getLayer(sourceId + '-fill'))
            {
                map.setPaintProperty(sourceId + '-fill', 'fill-color', fillColor);
                map.setPaintProperty(sourceId + '-fill', 'fill-opacity', fillOpacity);
            }
            if (map.getLayer(sourceId + '-outline'))
            {
                map.setPaintProperty(sourceId + '-outline', 'line-color', outlineColor);
            }
            return;
        }
        map.addSource(sourceId, { type: 'geojson', data: feature });
        map.addLayer({
            id: sourceId + '-fill', type: 'fill', source: sourceId,
            paint: { 'fill-color': fillColor, 'fill-opacity': fillOpacity }
        });
        map.addLayer({
            id: sourceId + '-outline', type: 'line', source: sourceId,
            paint: { 'line-color': outlineColor, 'line-width': 2, ...(dashed ? { 'line-dasharray': [2, 1.5] } : {}) }
        });
    }

    function removeArea(map, id)
    {
        if (!map || !map.getStyle()) return;
        const sourceId = 'places-area-' + id;
        for (const suffix of ['-fill', '-outline'])
        {
            if (map.getLayer(sourceId + suffix)) map.removeLayer(sourceId + suffix);
        }
        if (map.getSource(sourceId)) map.removeSource(sourceId);
    }

    return Object.freeze({
        supportedProtocol, load, styleUrl, createMap, createMarker,
        toLngLat, fromLngLat, updateSelection, fitPoints, focusPoint,
        setJourneyLines, clearJourneyLines, setArea, removeArea
    });
})();
