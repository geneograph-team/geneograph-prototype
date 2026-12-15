/*
 * Places map colours: palette slots for place markers and Origins lines,
 * resolved per theme from the project's shared graph palette, and the
 * automatic marker colours for Colour by. Renders nothing.
 */

const PLACE_MARKER_COLOR_MODES = Object.freeze(['none', 'eventType', 'country']);

const placeMapToneCache = new Map();

function placeMapPalette(projectId = currentProjectId())
{
    if (typeof treeColorSettings !== 'function' || typeof treeProjectViewState !== 'function')
        return normalizeTreePalette();
    return treeColorSettings(projectId, treeProjectViewState(projectId)).palette;
}

// Line, badge and pin colours for a palette slot in one theme. The palette's
// dark tones are made for card fills and vanish on a dark basemap, so on the
// map both themes start from the slot's light tone: as is on the dark map, and
// as its deeper outline tone on the light map. The slot keeps one hue in both.
function placeMapTones(slot, theme, palette = placeMapPalette())
{
    const base = palette?.light?.[slot] || TREE_PALETTE_DEFAULTS.light[slot] || TREE_PALETTE_DEFAULTS.light.neutral;
    const key = theme + base;
    if (!placeMapToneCache.has(key))
    {
        const line = theme === 'dark' ? base : treePaletteTones(base, 'light', slot).outline;
        placeMapToneCache.set(key, { base, line, ink: treePaletteLabelInk(line) });
    }
    return placeMapToneCache.get(key);
}

// The casing under map lines and arrows: the opposite of the line's lightness.
function placeMapCasing(theme)
{
    return theme === 'dark' ? '#0b1014' : '#ffffff';
}

function placeMapCurrentTheme()
{
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

// Inline custom properties for both themes, so a theme switch needs no re-render.
function placeMapColorStyle(slot, prefix = 'map', palette = placeMapPalette())
{
    return ['light', 'dark'].map(theme =>
    {
        const tones = placeMapTones(slot, theme, palette);
        return `--${prefix}-line-${theme}:${tones.line};--${prefix}-ink-${theme}:${tones.ink}`;
    }).join(';');
}

// Automatic marker colours for the visible places. A stored place colour always wins.
function placeMarkerColorAssignments(places, mode = state.placesMarkerColorBy, projectId = currentProjectId())
{
    const assignments = new Map();
    const legend = [];
    if (mode === 'eventType')
    {
        const index = placeAssociationIndex(projectId);
        const used = new Set();
        for (const place of places)
        {
            const counts = new Map();
            for (const event of index.eventsByPlaceId.get(place.id) || [])
            {
                const type = PLACE_EVENT_TYPES.includes(event.type) ? event.type : 'other';
                counts.set(type, (counts.get(type) || 0) + 1);
            }
            if (!counts.size) continue;
            const order = [...PLACE_EVENT_TYPES, 'other'];
            const top = [...counts].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]))[0][0];
            const slot = top === 'other' ? 'neutral' : String(PLACE_EVENT_TYPES.indexOf(top) + 1);
            assignments.set(place.id, { slot, types: [...counts.keys()] });
            used.add(top);
        }
        [...PLACE_EVENT_TYPES, 'other'].filter(type => used.has(type)).forEach(type => legend.push({
            slot: type === 'other' ? 'neutral' : String(PLACE_EVENT_TYPES.indexOf(type) + 1),
            label: placeEventTypeLabel(type === 'other' ? '' : type)
        }));
    }
    else if (mode === 'country')
    {
        const countries = [...new Set(places.map(placeCountryId))].filter(id => id !== 'unknown')
            .sort((a, b) => placeCountryLabel(a).localeCompare(placeCountryLabel(b)));
        const slots = new Map(countries.map((id, index) => [id, PLACE_COLOR_SLOTS[index % PLACE_COLOR_SLOTS.length]]));
        for (const place of places)
        {
            const id = placeCountryId(place);
            assignments.set(place.id, { slot: slots.get(id) || 'neutral', country: id });
        }
        countries.forEach(id => legend.push({ slot: slots.get(id), label: placeCountryLabel(id) }));
        if (places.some(place => placeCountryId(place) === 'unknown'))
            legend.push({ slot: 'neutral', label: placeCountryLabel('unknown') });
    }
    return { assignments, legend };
}

