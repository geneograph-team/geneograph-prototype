// Publish is a placeholder for a future module and is off. To turn it on, add
// 'Publish' here and load modules/publish/publish.css, drafts-model.js (sample
// drafts) and publish.js in src/index.html; none of them loads today.
const modules = ['Family Tree', 'People', 'Geneograph', 'Albums', 'Archive', 'Notes', 'Places'];

// Viewport widths where layouts change, in CSS px: each name means "this wide and
// below"; "above" is `> BREAKPOINTS.x` here and `min-width: x + 1px` in CSS.
// CSS media queries repeat the numbers (see foundation.css); tests/shared/test-breakpoints.cjs
// rejects any other width.
const BREAKPOINTS = Object.freeze({ phone: 390, narrow: 600, tablet: 900, laptop: 1180, desktop: 1920 });

// Browser libraries are installed by npm; every consumer resolves this one
// document-relative base. The bundle build rewrites only this declaration.
const VENDOR_BASE = '../node_modules/';

const PLACES_MAP_CONFIG = Object.freeze({
    moduleUrl: VENDOR_BASE + 'maplibre-gl/dist/maplibre-gl.mjs',
    styles: Object.freeze({
        light: 'https://tiles.openfreemap.org/styles/liberty',
        dark: 'assets/map-styles/liberty-dark.json'
    }),
    minZoom: 2,
    maxZoom: 19,
    defaultZoom: 5,
    defaultCenter: Object.freeze({ lat: 50.05, lng: 20.25 }),
    fitMaxZoom: 12,
    errorThreshold: 3,
    loadTimeoutMs: 20000
});

// The dark basemap is a pinned Liberty-derived style in src/assets/map-styles/.
// Keep basemap colors separate from application palette tokens.
const placesMapRuntime = {
    mapTheme: null,
    map: null,
    host: null,
    projectId: null,
    scheduledMount: null,
    markersById: new Map(),
    areaIds: new Set(),
    draftRadiusMarker: null,
    resizeObserver: null,
    loadTimeout: null,
    errorCount: 0,
    requestId: 0,
    readyWaiters: [],
    status: 'idle',
    styleLoading: false,
    mountedListKey: '',
    currentPlaces: [],
    pendingFocusPlaceId: null,
    // Routes fits the camera to its birthplaces once the map is ready.
    pendingRoutesFit: false,
    suppressViewCapture: false,
    mode: 'browse',
    draftMarker: null,
    pendingLatLng: null,
    editingPlaceId: null,
    tilesAvailable: false
};

let placesSearchTimer = null;
let placeGeocoderController = null;
let placeGeocoderTimer = null;
let placeEditorDraft = null;
let placeEditorCompletion = null;

const PLACE_EDITOR_GEOCODER_MIN_LENGTH = 3;
const PLACE_EDITOR_GEOCODER_DEBOUNCE_MS = 300;
const PLACE_EDITOR_CLOSE_COORDINATE_KM = 0.5;

function currentFamilyTreeProjectId()
{
    return currentProjectId();
}

