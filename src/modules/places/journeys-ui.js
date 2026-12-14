/*
 * Places journeys UI: the map side panel with stop lists, the map legend with
 * Colour by, the Journeys modal and the person profile entry point. The model
 * and derivation live in journeys.js; map drawing lives in map-and-route.js.
 */

function placesJourneyKindLabel(kind)
{
    return placesText(kind === 'generations' ? 'journeys.kindGenerations' : 'journeys.kindLife');
}

function placesJourneyMetrics(derived)
{
    if (!derived.available) return placesText('journeys.needsTwoStops');
    return [placesText('journeys.counts.stops', { count: derived.stops.length }), derived.dateSpan].filter(Boolean).join(' · ');
}

function placesJourneyExcludedSummary(derived)
{
    return Object.entries(derived.excludedByReason)
        .filter(([, count]) => count > 0)
        .map(([reason, count]) => placesText(`route.excluded.${reason}`, { count }))
        .join(' · ');
}

function placesJourneySwatch(slot, className = 'places-journey-swatch')
{
    return `<span class="${className}" style="${placeJourneyColorStyle(slot)}" aria-hidden="true"></span>`;
}

function placesJourneyExcludedTitle(item)
{
    const person = getPerson(item.ownerId);
    const title = item.event ? projectedEventTitleText(item.event.title || item.event.type) || placesText('route.event')
        : placeEventTypeLabel('birth');
    return person ? `${title} · ${peopleDisplayPersonName(person)}` : title;
}

// ---- Side panel on the map ----

function renderPlacesJourneyPanel()
{
    if (state.placesViewMode === 'list') return '';
    const view = placesJourneyView();
    if (!view.journeys.length) return '';
    const derivedList = derivePlaceJourneys(view.journeys, view.stopRules);
    const approximate = derivedList.some(derived => derived.journey.visible
        && derived.stops.some(stop => placeHasApproximateArea(stop.place)));
    return `<section class="places-journey-panel" data-places-journey-panel aria-labelledby="placesJourneyPanelTitle">
        <div class="places-journey-panel-head">
            <strong id="placesJourneyPanelTitle">${escapeHtml(placesText('journeys.title'))}</strong>
            <span>${escapeHtml(placesText('journeys.counts.shown', { count: placeJourneysVisible(view).length, total: view.journeys.length }))}</span>
            <button type="button" class="places-journey-panel-action" data-journeys-edit>${escapeHtml(placesText('journeys.edit'))}</button>
            <button type="button" class="places-journey-panel-close" data-journeys-clear
                aria-label="${escapeHtml(placesText('journeys.clearAll'))}" title="${escapeHtml(placesText('journeys.clearAll'))}">${icon.close}</button>
        </div>
        <ul class="places-journey-list">
            ${derivedList.map(derived => renderPlacesJourneyPanelItem(derived, view)).join('')}
        </ul>
        ${approximate ? `<p class="places-journey-note">${icon.info}<span>${escapeHtml(placesText('directory.routeUsesRepresentativeCentersFor'))}</span></p>` : ''}
    </section>`;
}

function renderPlacesJourneyPanelItem(derived, view)
{
    const journey = derived.journey;
    const expanded = view.expandedId === journey.id;
    const listId = 'placesJourneyStops-' + journey.id;
    const name = derived.subject;
    return `<li class="places-journey-item${journey.visible ? '' : ' is-hidden'}${expanded ? ' is-expanded' : ''}" data-journey-item="${escapeHtml(journey.id)}">
        <div class="places-journey-row">
            <button type="button" class="places-journey-toggle" data-journey-expand="${escapeHtml(journey.id)}"
                aria-expanded="${expanded}" aria-controls="${escapeHtml(listId)}">
                ${placesJourneySwatch(journey.colorSlot)}
                <span class="places-journey-copy"><strong data-user-content>${escapeHtml(name)}</strong>
                    <small>${escapeHtml(placesJourneyKindLabel(journey.kind))} · ${escapeHtml(placesJourneyMetrics(derived))}</small></span>
                <span class="places-journey-chevron" aria-hidden="true">${icon.chevron}</span>
            </button>
            <button type="button" class="places-journey-visibility" data-journey-visibility="${escapeHtml(journey.id)}"
                aria-pressed="${journey.visible}"
                aria-label="${escapeHtml(placesText(journey.visible ? 'journeys.hideJourney' : 'journeys.showJourney', { name }))}"
                title="${escapeHtml(placesText(journey.visible ? 'journeys.hideJourney' : 'journeys.showJourney', { name }))}">${journey.visible ? icon.eye : icon.eyeOff}</button>
        </div>
        <div class="places-journey-details" id="${escapeHtml(listId)}" ${expanded ? '' : 'hidden'}>
            ${expanded ? renderPlacesJourneyStops(derived) : ''}
        </div>
    </li>`;
}

function renderPlacesJourneyStops(derived)
{
    const total = derived.stops.length;
    const stops = derived.stops.map(stop =>
    {
        const marker = stop.sequence === 1 ? placesText('journeys.start') : stop.sequence === total ? placesText('journeys.end') : '';
        return `${stop.breakBefore ? `<li class="places-journey-gap">${escapeHtml(placesText('journeys.gap'))}</li>` : ''}
            <li><button type="button" class="places-journey-stop${stop.placeId === state.selectedPlaceId ? ' is-current' : ''}"
                data-journey-stop-place="${escapeHtml(stop.placeId)}"
                aria-label="${escapeHtml(placesText('route.stopPosition', { index: stop.sequence, total }) + ': '
                    + placeLocalizedDisplayText(stop.place) + '; ' + stop.dateLabel)}">
                <span class="places-journey-stop-number${stop.sequence === 1 ? ' is-start' : ''}${stop.sequence === total ? ' is-end' : ''}"
                    style="${placeJourneyColorStyle(derived.journey.colorSlot)}">${stop.sequence}</span>
                <span class="places-journey-stop-copy"><strong data-user-content>${escapeHtml(placeLocalizedDisplayText(stop.place))}</strong>
                    <small>${escapeHtml([stop.dateLabel, placeJourneyStopEventText(stop), marker].filter(Boolean).join(' · '))}</small></span>
            </button></li>`;
    }).join('');
    const excluded = derived.excluded.length ? `<details class="places-journey-excluded">
            <summary>${icon.warning}<span><strong>${escapeHtml(placesText('route.excludedHeading', { count: derived.excludedCount }))}</strong>
                <small>${escapeHtml(placesJourneyExcludedSummary(derived))}</small></span><span class="places-journey-chevron" aria-hidden="true">${icon.chevron}</span></summary>
            <ul>${derived.excluded.map((item, index) => `<li>
                <span><span data-user-content>${escapeHtml(placesJourneyExcludedTitle(item))}</span>
                    <small>${escapeHtml(placesText(`journeys.reasons.${item.exclusionReason}`))}</small></span>
                <button type="button" class="places-journey-fix" data-journey-fix="${escapeHtml(derived.journey.id)}" data-journey-fix-index="${index}">${escapeHtml(placesText('journeys.fix'))}</button>
            </li>`).join('')}</ul>
        </details>` : '';
    return `${derived.stops.length ? `<ol class="places-journey-stops">${stops}</ol>`
        : `<p class="places-journey-empty">${escapeHtml(placesText('journeys.noStops'))}</p>`}${excluded}`;
}

function refreshPlacesJourneyPanel()
{
    const mapPanel = main.querySelector('.places-map-panel');
    if (!mapPanel) return;
    const existing = mapPanel.querySelector('[data-places-journey-panel]');
    const focusKey = existing?.contains(document.activeElement)
        ? [...document.activeElement.attributes].find(attribute => attribute.name.startsWith('data-journey'))
        : null;
    const markup = renderPlacesJourneyPanel();
    const template = document.createElement('template');
    template.innerHTML = markup.trim();
    const next = template.content.firstElementChild;
    if (existing && next) existing.replaceWith(next);
    else if (existing) existing.remove();
    else if (next) mapPanel.querySelector('#placesVectorMap')?.after(next);
    if (next) bindPlacesJourneyPanel(next);
    if (focusKey && next)
        next.querySelector(`[${focusKey.name}="${CSS.escape(focusKey.value)}"]`)?.focus({ preventScroll: true });
}

// After a journey or Colour by change: redraw lines and pins, the panel, the toolbar and the legend.
function refreshPlacesJourneyViews()
{
    renderPlacesJourneyLayer();
    refreshPlacesJourneyPanel();
    updatePlacesJourneyControl();
    const legend = main.querySelector('#placesMapInfoPanel');
    if (legend)
    {
        legend.innerHTML = renderPlacesMapLegend(placesMapRuntime.currentPlaces || []);
        bindPlacesMapLegend(legend);
    }
}

function bindPlacesJourneyPanel(root)
{
    if (!root) return;
    root.addEventListener('click', event =>
    {
        const button = event.target.closest('button');
        if (!button || !root.contains(button)) return;
        const view = placesJourneyView();
        if (button.hasAttribute('data-journeys-edit')) openPlacesJourneysModal();
        else if (button.hasAttribute('data-journeys-clear'))
        {
            view.journeys = [];
            view.setupId = '';
            view.expandedId = '';
            refreshPlacesJourneyViews();
            main.querySelector('#placesJourneysButton')?.focus({ preventScroll: true });
        }
        else if (button.dataset.journeyExpand)
        {
            view.expandedId = view.expandedId === button.dataset.journeyExpand ? '' : button.dataset.journeyExpand;
            refreshPlacesJourneyPanel();
        }
        else if (button.dataset.journeyVisibility)
        {
            const journey = view.journeys.find(item => item.id === button.dataset.journeyVisibility);
            if (!journey) return;
            journey.visible = !journey.visible;
            refreshPlacesJourneyViews();
        }
        else if (button.dataset.journeyStopPlace)
            selectPlace(button.dataset.journeyStopPlace, { source: 'list', focusMap: true });
        else if (button.dataset.journeyFix)
        {
            const derived = derivePlaceJourneys(view.journeys, view.stopRules).find(item => item.id === button.dataset.journeyFix);
            const item = derived?.excluded[Number(button.dataset.journeyFixIndex)];
            if (item) fixPlacesJourneyExclusion(item);
        }
    });
}

// Opens the editor that can supply what an excluded event is missing.
function fixPlacesJourneyExclusion(item)
{
    if (item.exclusionReason === 'missingCoordinates' && item.placeId)
    {
        openPlaceModal(item.placeId);
        return;
    }
    const event = item.event;
    if (event?.editTarget)
    {
        const target = { ...event.editTarget, timelineEventId: event.id };
        if (target.kind === 'relationship') target.personId = item.ownerId;
        openTimelinePersonEditor(target);
        return;
    }
    openTimelinePersonEditor({ kind: 'birth', personId: item.ownerId });
}

// Selecting a pin reveals that place's stops in the panel.
function syncPlacesJourneyPanelSelection(placeId)
{
    const panel = main.querySelector('[data-places-journey-panel]');
    if (!panel) return;
    const view = placesJourneyView();
    const derivedList = derivePlaceJourneys(view.journeys, view.stopRules).filter(derived => derived.journey.visible);
    const expanded = derivedList.find(derived => derived.id === view.expandedId);
    if (!expanded?.stops.some(stop => stop.placeId === placeId))
    {
        const owner = derivedList.find(derived => derived.stops.some(stop => stop.placeId === placeId));
        if (owner)
        {
            view.expandedId = owner.id;
            refreshPlacesJourneyPanel();
        }
    }
    const current = main.querySelector('[data-places-journey-panel]');
    current?.querySelectorAll('[data-journey-stop-place]').forEach(row =>
        row.classList.toggle('is-current', row.dataset.journeyStopPlace === placeId));
    current?.querySelector('.places-journey-stop.is-current')?.scrollIntoView({ block: 'nearest' });
}

// ---- Legend and Colour by ----

function renderPlacesMapLegend(list)
{
    const view = placesJourneyView();
    const visible = derivePlaceJourneys(view.journeys, view.stopRules).filter(derived => derived.journey.visible);
    const colorBy = placeMarkerColorAssignments(list || []);
    const approximate = (list || []).some(placeHasApproximateArea)
        || visible.some(derived => derived.stops.some(stop => placeHasApproximateArea(stop.place)));
    const item = (marker, label, attributes = '') => `<div class="places-map-legend-item"${attributes}>${marker}<span data-user-content>${escapeHtml(label)}</span></div>`;
    return `<strong class="places-map-legend-title">${escapeHtml(placesText('map.legend'))}</strong>
        <label class="places-map-legend-color-by">
            <span>${escapeHtml(placesText('journeys.colorBy'))}</span>
            <select data-places-color-by>
                ${PLACE_MARKER_COLOR_MODES.map(mode => `<option value="${mode}" ${state.placesMarkerColorBy === mode ? 'selected' : ''}>${escapeHtml(placesText(`journeys.colorModes.${mode}`))}</option>`).join('')}
            </select>
        </label>
        ${item('<span class="places-map-legend-marker" aria-hidden="true"></span>', placesText('map.legendPlace'))}
        ${item('<span class="places-map-legend-marker selected" aria-hidden="true"></span>', placesText('map.legendSelectedPlace'))}
        ${colorBy.legend.map(entry => item(`<span class="places-map-legend-marker has-color" style="${placeJourneyColorStyle(entry.slot, 'pin')}" aria-hidden="true"></span>`, entry.label)).join('')}
        ${approximate ? item('<span class="places-map-legend-area" aria-hidden="true"></span>', placesText('directory.approximateLocation')) : ''}
        ${visible.slice(0, 6).map(derived => item(`<span class="places-map-legend-route" style="${placeJourneyColorStyle(derived.journey.colorSlot)}" aria-hidden="true"></span>`, derived.subject)).join('')}
        ${visible.length > 6 ? `<div class="places-map-legend-more">${escapeHtml(placesText('journeys.counts.moreJourneys', { count: visible.length - 6 }))}</div>` : ''}
        ${visible.length ? item('<span class="places-map-legend-route is-gap" aria-hidden="true"></span>', placesText('journeys.legendGap')) : ''}`;
}

function bindPlacesMapLegend(root)
{
    root?.querySelector('[data-places-color-by]')?.addEventListener('change', event =>
    {
        state.placesMarkerColorBy = PLACE_MARKER_COLOR_MODES.includes(event.target.value) ? event.target.value : 'none';
        refreshPlacesJourneyViews();
        main.querySelector('[data-places-color-by]')?.focus({ preventScroll: true });
    });
}

// ---- Person profile entry point ----

function showPersonJourneyOnMap(personId)
{
    const person = getPerson(personId);
    if (!person || person.deleted || person.projectId !== currentProjectId()) return;
    const view = placesJourneyView();
    let journey = view.journeys.find(item => item.kind === 'life' && item.personIds[0] === personId);
    if (!journey)
    {
        journey = createPlaceJourney('life', [personId], view.journeys);
        view.journeys.push(journey);
    }
    journey.visible = true;
    view.expandedId = journey.id;
    closeMenu();
    state.placesView = 'all';
    state.placesViewMode = 'map';
    placesMapRuntime.pendingFocusPlaceId = null;
    placesMapRuntime.pendingJourneyFitKey = placesJourneyFitKey(view);
    if (state.activeModule !== 'Places' || !main.querySelector('#placesVectorMap'))
    {
        state.activeModule = 'Places';
        render();
    }
    else renderPlacesMain();
    if (placesMapReady())
    {
        placesMapRuntime.pendingJourneyFitKey = null;
        fitPlacesMapToJourneys();
    }
}

// ---- Journeys modal ----

function placesJourneyPersonCandidates(projectId = currentProjectId())
{
    return getPeople(projectId).filter(person => person && !person.deleted).map(person => ({
        id: person.id,
        describe: () => ({ name: peopleDisplayPersonName(person), dates: connectPersonLifeLine(person), avatar: person }),
        searchFields: () => ({ name: peopleDisplayPersonName(person), dates: connectPersonLifeLine(person), avatar: person })
    }));
}

function openPlacesJourneysModal()
{
    const projectId = currentProjectId();
    const view = placesJourneyView(projectId);
    const draft = {
        setupId: view.setupId,
        journeys: view.journeys.map(clonePlaceJourney),
        stopRules: normalizePlaceJourneyStopRules(view.stopRules),
        expandedId: view.expandedId
    };
    // Transient modal state: open colour picker, add form, generations path, save form and notice.
    const ui = { colorFor: '', adding: '', groupKind: 'surname', groupSurname: '', groupPersonId: '', path: [],
        saving: false, saveAsNew: false, saveName: '', confirmDelete: false, notice: '', rulesMode: '' };

    openModal(`<div class="modal shared-filter-modal places-journeys-modal" role="dialog" aria-modal="true" aria-labelledby="placesJourneysTitle" data-places-journeys-modal>
        <div class="modal-header">
            <div><h2 id="placesJourneysTitle">${escapeHtml(placesText('journeys.title'))}</h2>
                <p>${escapeHtml(placesText('journeys.description'))}</p></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(placesText('editor.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body shared-filter-modal-body places-journeys-body" data-journeys-body></div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(placesText('directory.cancel'))}</button>
            <button class="button primary" type="button" data-journeys-apply>${escapeHtml(placesText('journeys.showOnMap'))}</button>
        </div>
    </div>`);
    const root = modalBackdrop.querySelector('[data-places-journeys-modal]');
    const body = root.querySelector('[data-journeys-body]');

    const rulesMode = () => ui.rulesMode || (!draft.stopRules.eventTypes.length ? 'all'
        : placeJourneyStopRulesAreKeyEvents(draft.stopRules) ? 'key' : 'chosen');
    const render = () =>
    {
        const active = document.activeElement;
        const focusAttribute = body.contains(active)
            ? [...active.attributes].find(attribute => attribute.name.startsWith('data-journeys') || attribute.name.startsWith('data-journey'))
            : null;
        body.innerHTML = renderPlacesJourneysModalBody(draft, ui, rulesMode(), projectId);
        if (focusAttribute)
            (body.querySelector(`[${focusAttribute.name}="${CSS.escape(focusAttribute.value)}"]`)
                || body.querySelector('[data-journeys-focus-fallback]'))?.focus({ preventScroll: true });
    };
    const notice = text => { ui.notice = text; };
    const choosePerson = (anchor, subtitle, onSelect) => openSinglePersonPicker({
        parent: root, anchor, subtitle, candidates: placesJourneyPersonCandidates(projectId),
        onSelect: id => { if (root.isConnected) { onSelect(id); render(); } }
    });
    const addedNotice = result =>
    {
        const parts = [placesText('journeys.notices.added', { count: result.added })];
        if (result.skipped) parts.push(placesText('journeys.notices.skipped', { count: result.skipped }));
        if (result.limited) parts.push(placesText('journeys.notices.limited', { count: result.limited }));
        if (result.hidden) parts.push(placesText('journeys.notices.hidden', { count: result.hidden }));
        notice(parts.join(' '));
    };

    body.addEventListener('click', event =>
    {
        const button = event.target.closest('button');
        if (!button || !body.contains(button)) return;
        const data = button.dataset;
        const journey = id => draft.journeys.find(item => item.id === id);
        if (data.journeyColor) ui.colorFor = ui.colorFor === data.journeyColor ? '' : data.journeyColor;
        else if (data.journeySwatch)
        {
            const target = journey(data.journeySwatchFor);
            if (target) target.colorSlot = data.journeySwatch;
            ui.colorFor = '';
        }
        else if (data.journeyToggle)
        {
            const target = journey(data.journeyToggle);
            if (target) target.visible = !target.visible;
        }
        else if (data.journeyRemove)
        {
            draft.journeys = draft.journeys.filter(item => item.id !== data.journeyRemove);
            notice('');
        }
        else if (button.hasAttribute('data-journeys-remove-all'))
        {
            draft.journeys = [];
            notice('');
        }
        else if (button.hasAttribute('data-journeys-add-person'))
        {
            choosePerson(button, placesText('journeys.choosePersonSubtitle'), id => addedNotice(addPlaceLifeJourneys(draft.journeys, [id])));
            return;
        }
        else if (data.journeysRuleMode)
        {
            ui.rulesMode = data.journeysRuleMode;
            if (ui.rulesMode === 'all') draft.stopRules.eventTypes = [];
            if (ui.rulesMode === 'key') draft.stopRules.eventTypes = [...PLACE_JOURNEY_KEY_EVENT_TYPES];
        }
        else if (data.journeysEventType)
        {
            const types = new Set(draft.stopRules.eventTypes);
            if (types.has(data.journeysEventType)) types.delete(data.journeysEventType);
            else types.add(data.journeysEventType);
            draft.stopRules.eventTypes = [...types];
        }
        else if (data.journeysAddMode)
        {
            ui.adding = ui.adding === data.journeysAddMode ? '' : data.journeysAddMode;
            ui.path = [];
            notice('');
        }
        else if (button.hasAttribute('data-journeys-group-person'))
        {
            choosePerson(button, placesText('journeys.chooseGroupPersonSubtitle'), id => { ui.groupPersonId = id; });
            return;
        }
        else if (button.hasAttribute('data-journeys-group-add'))
        {
            const value = ui.groupKind === 'surname' ? ui.groupSurname : ui.groupPersonId;
            addedNotice(addPlaceLifeJourneys(draft.journeys, placeJourneyGroupPeople(ui.groupKind, value, projectId)));
            ui.adding = '';
        }
        else if (button.hasAttribute('data-journeys-path-start'))
        {
            choosePerson(button, placesText('journeys.chooseDescendantSubtitle'), id => { ui.path = [id]; });
            return;
        }
        else if (data.journeysPathParent) ui.path.push(data.journeysPathParent);
        else if (button.hasAttribute('data-journeys-path-back')) ui.path.pop();
        else if (button.hasAttribute('data-journeys-path-add'))
        {
            const added = addPlaceGenerationsJourney(draft.journeys, ui.path);
            notice(placesText(added ? 'journeys.notices.generationsAdded' : 'journeys.notices.generationsExists'));
            if (added) { ui.adding = ''; ui.path = []; }
        }
        else if (button.hasAttribute('data-journeys-save-open'))
        {
            ui.saving = true;
            ui.saveAsNew = !draft.setupId;
            ui.saveName = placeSavedJourneySetup(draft.setupId, projectId)?.name || '';
        }
        else if (button.hasAttribute('data-journeys-save-as'))
        {
            ui.saving = true;
            ui.saveAsNew = true;
            ui.saveName = '';
        }
        else if (button.hasAttribute('data-journeys-save-cancel')) ui.saving = false;
        else if (button.hasAttribute('data-journeys-save-confirm'))
        {
            const setup = savePlaceJourneySetup(draft, ui.saveName, { setupId: ui.saveAsNew ? '' : draft.setupId }, projectId);
            if (!setup)
            {
                notice(placesText(draft.journeys.length ? 'journeys.notices.nameRequired' : 'journeys.notices.nothingToSave'));
            }
            else
            {
                draft.setupId = setup.id;
                ui.saving = false;
                notice(placesText('journeys.notices.saved', { name: setup.name }));
            }
        }
        else if (button.hasAttribute('data-journeys-delete'))
        {
            if (!ui.confirmDelete) ui.confirmDelete = true;
            else
            {
                const name = placeSavedJourneySetup(draft.setupId, projectId)?.name || '';
                deletePlaceJourneySetup(draft.setupId, projectId);
                draft.setupId = '';
                ui.confirmDelete = false;
                notice(placesText('journeys.notices.deleted', { name }));
            }
        }
        else return;
        if (!button.hasAttribute('data-journeys-delete')) ui.confirmDelete = false;
        render();
        if (button.matches('[data-journeys-save-open], [data-journeys-save-as]'))
            body.querySelector('[data-journeys-save-name]')?.focus({ preventScroll: true });
    });

    body.addEventListener('change', event =>
    {
        const target = event.target;
        if (target.matches('[data-journeys-load]'))
        {
            if (!target.value)
            {
                draft.setupId = '';
                notice('');
            }
            else
            {
                const loaded = loadPlaceJourneySetup(draft, target.value, projectId);
                ui.rulesMode = '';
                notice(loaded?.missing ? placesText('journeys.notices.missingPeople', { count: loaded.missing })
                    : placesText('journeys.notices.loaded', { name: loaded?.setup.name || '' }));
            }
        }
        else if (target.matches('[data-journeys-year]'))
        {
            draft.stopRules[target.dataset.journeysYear] = target.value;
            draft.stopRules = normalizePlaceJourneyStopRules(draft.stopRules);
        }
        else if (target.matches('[data-journeys-group-kind]'))
        {
            ui.groupKind = target.value;
        }
        else if (target.matches('[data-journeys-group-surname]')) ui.groupSurname = target.value;
        else return;
        render();
    });
    body.addEventListener('input', event =>
    {
        if (event.target.matches('[data-journeys-save-name]')) ui.saveName = event.target.value;
    });
    body.addEventListener('keydown', event =>
    {
        if (event.key === 'Enter' && event.target.matches('[data-journeys-save-name]'))
        {
            event.preventDefault();
            body.querySelector('[data-journeys-save-confirm]')?.click();
        }
    });

    root.querySelector('[data-journeys-apply]').addEventListener('click', () =>
    {
        const current = placesJourneyView(projectId);
        current.setupId = draft.setupId;
        current.journeys = draft.journeys.map(clonePlaceJourney);
        current.stopRules = normalizePlaceJourneyStopRules(draft.stopRules);
        if (!current.journeys.some(journey => journey.id === current.expandedId))
            current.expandedId = placeJourneysVisible(current)[0]?.id || '';
        placesMapRuntime.pendingJourneyFitKey = placeJourneysVisible(current).length ? placesJourneyFitKey(current) : null;
        // Journeys are drawn on the map, so choosing some in the list view opens it.
        if (placesMapRuntime.pendingJourneyFitKey) state.placesViewMode = 'map';
        closeModal();
        renderPlacesMain();
        if (placesMapRuntime.pendingJourneyFitKey && placesMapReady())
        {
            placesMapRuntime.pendingJourneyFitKey = null;
            fitPlacesMapToJourneys();
        }
    });
    render();
}

// A shared select: the app's select shell with its chevron.
function placesJourneysSelect(attributes, options)
{
    return `<span class="common-select-shell"><select class="common-select" ${attributes}>${options}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>`;
}

function renderPlacesJourneysModalBody(draft, ui, rulesMode, projectId)
{
    const setups = placeSavedJourneySetups(projectId);
    const setup = placeSavedJourneySetup(draft.setupId, projectId);
    const derivedList = derivePlaceJourneys(draft.journeys, draft.stopRules, projectId);
    const visibleCount = draft.journeys.filter(journey => journey.visible).length;
    const types = placeFilterEventTypes();
    const pill = (attribute, value, pressed, label) => `<button type="button" class="shared-filter-pill" ${attribute}="${escapeHtml(value)}" aria-pressed="${pressed}">${escapeHtml(label)}</button>`;
    const saveForm = ui.saving ? `<div class="places-journeys-save-form">
            <div class="field places-journeys-save-name">
                <label for="placesJourneysSaveName">${escapeHtml(placesText(ui.saveAsNew ? 'journeys.saveAsName' : 'journeys.saveName'))}</label>
                <input id="placesJourneysSaveName" type="text" maxlength="120" data-journeys-save-name data-user-content
                    value="${escapeHtml(ui.saveName)}" autocomplete="off">
            </div>
            <button type="button" class="button primary" data-journeys-save-confirm>${escapeHtml(placesText('journeys.save'))}</button>
            <button type="button" class="button secondary" data-journeys-save-cancel>${escapeHtml(placesText('directory.cancel'))}</button>
        </div>` : '';
    return `<div class="places-journeys-section">
            <div class="places-journeys-section-head">
                <h3 class="shared-filter-section-title" id="placesJourneysListTitle">${escapeHtml(placesText('journeys.listTitle'))}</h3>
                ${draft.journeys.length ? `<span class="places-journeys-count">${escapeHtml(placesText('journeys.counts.shown', { count: visibleCount, total: draft.journeys.length }))}</span>` : ''}
                ${draft.journeys.length ? `<button type="button" class="places-journey-text-action" data-journeys-remove-all>${escapeHtml(placesText('journeys.removeAll'))}</button>` : ''}
            </div>
            ${visibleCount > PLACE_JOURNEY_VISIBLE_LIMIT ? `<p class="places-journeys-warning" role="note">${icon.warning}<span>${escapeHtml(placesText('journeys.manyVisible', { count: PLACE_JOURNEY_VISIBLE_LIMIT }))}</span></p>` : ''}
            ${draft.journeys.length ? `<ul class="places-journeys-list" aria-labelledby="placesJourneysListTitle">${derivedList.map(derived => renderPlacesJourneysModalRow(derived, ui)).join('')}</ul>`
                : `<p class="places-journeys-empty">${escapeHtml(placesText('journeys.empty'))}</p>`}
            <div class="places-journeys-add" role="group" aria-label="${escapeHtml(placesText('journeys.addTitle'))}">
                <button type="button" class="button secondary" data-journeys-add-person data-journeys-focus-fallback>${icon.plus}<span>${escapeHtml(placesText('journeys.addPerson'))}</span></button>
                <button type="button" class="button secondary" data-journeys-add-mode="group" aria-expanded="${ui.adding === 'group'}">${icon.peoplegroup}<span>${escapeHtml(placesText('journeys.addGroup'))}</span></button>
                <button type="button" class="button secondary" data-journeys-add-mode="generations" aria-expanded="${ui.adding === 'generations'}">${icon.tree}<span>${escapeHtml(placesText('journeys.addGenerations'))}</span></button>
            </div>
            ${ui.adding === 'group' ? renderPlacesJourneysGroupForm(ui, projectId) : ''}
            ${ui.adding === 'generations' ? renderPlacesJourneysGenerationsForm(ui, projectId) : ''}
            <p class="places-journeys-notice" role="status" aria-live="polite">${escapeHtml(ui.notice)}</p>
        </div>
        <div class="places-journeys-section">
            <h3 class="shared-filter-section-title">${escapeHtml(placesText('journeys.stopsTitle'))}</h3>
            <p class="shared-filter-hint-text">${escapeHtml(placesText('journeys.stopsDescription'))}</p>
            <div class="shared-filter-field">
                <span class="shared-filter-field-label" id="placesJourneysEventsLabel">${escapeHtml(placesText('journeys.eventsLegend'))}</span>
                <div class="shared-filter-pills" role="group" aria-labelledby="placesJourneysEventsLabel">
                    ${['all', 'key', 'chosen'].map(mode => pill('data-journeys-rule-mode', mode, rulesMode === mode, placesText(`journeys.ruleModes.${mode}`))).join('')}
                </div>
                ${rulesMode === 'chosen' ? `<div class="shared-filter-pills places-journeys-types" role="group" aria-labelledby="placesJourneysEventsLabel">
                    ${types.map(([type, label]) => pill('data-journeys-event-type', type, draft.stopRules.eventTypes.includes(type), label)).join('')}
                </div>` : ''}
            </div>
            <div class="places-journeys-years">
                <div class="field shared-filter-field"><label for="placesJourneysYearFrom">${escapeHtml(placesText('journeys.yearFrom'))}</label>
                    <input id="placesJourneysYearFrom" type="text" inputmode="numeric" maxlength="4" placeholder="${escapeHtml(placesText('journeys.yearFromPlaceholder'))}" data-journeys-year="yearFrom" value="${escapeHtml(draft.stopRules.yearFrom)}"></div>
                <div class="field shared-filter-field"><label for="placesJourneysYearTo">${escapeHtml(placesText('journeys.yearTo'))}</label>
                    <input id="placesJourneysYearTo" type="text" inputmode="numeric" maxlength="4" placeholder="${escapeHtml(placesText('journeys.yearToPlaceholder'))}" data-journeys-year="yearTo" value="${escapeHtml(draft.stopRules.yearTo)}"></div>
            </div>
            <p class="shared-filter-hint-text">${escapeHtml(placesText('journeys.generationsRules'))}</p>
        </div>
        <div class="places-journeys-section">
            <h3 class="shared-filter-section-title" id="placesJourneysSavedTitle">${escapeHtml(placesText('journeys.savedTitle'))}</h3>
            <div class="places-journeys-saved-row">
                ${placesJourneysSelect(`data-journeys-load aria-labelledby="placesJourneysSavedTitle"`,
                    `<option value="">${escapeHtml(placesText('journeys.unsaved'))}</option>${setups.map(item => `<option value="${escapeHtml(item.id)}" ${item.id === draft.setupId ? 'selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}`)}
                <button type="button" class="button secondary" data-journeys-save-open ${draft.journeys.length ? '' : 'disabled'}>${escapeHtml(placesText(setup ? 'journeys.saveChanges' : 'journeys.save'))}</button>
                ${setup ? `<button type="button" class="button secondary" data-journeys-save-as ${draft.journeys.length ? '' : 'disabled'}>${escapeHtml(placesText('journeys.saveAsNew'))}</button>
                    <button type="button" class="button ${ui.confirmDelete ? 'danger' : 'ghost'}" data-journeys-delete>${escapeHtml(placesText(ui.confirmDelete ? 'journeys.confirmDelete' : 'journeys.delete'))}</button>` : ''}
            </div>
            ${saveForm}
        </div>`;
}

function renderPlacesJourneysModalRow(derived, ui)
{
    const journey = derived.journey;
    const name = derived.subject;
    const excluded = derived.excludedCount ? ' · ' + placesText('route.excludedHeading', { count: derived.excludedCount }) : '';
    return `<li class="places-journeys-row${journey.visible ? '' : ' is-hidden'}">
        <button type="button" class="places-journeys-color" data-journey-color="${escapeHtml(journey.id)}" aria-expanded="${ui.colorFor === journey.id}"
            aria-label="${escapeHtml(placesText('journeys.changeColor', { name }))}" title="${escapeHtml(placesText('journeys.changeColor', { name }))}">${placesJourneySwatch(journey.colorSlot)}</button>
        <span class="places-journeys-row-copy"><strong data-user-content>${escapeHtml(name)}</strong>
            <small class="${derived.available ? '' : 'is-warning'}">${escapeHtml(placesJourneyKindLabel(journey.kind))} · ${escapeHtml(placesJourneyMetrics(derived) + excluded)}</small></span>
        <button type="button" class="places-journeys-icon" data-journey-toggle="${escapeHtml(journey.id)}" aria-pressed="${journey.visible}"
            aria-label="${escapeHtml(placesText(journey.visible ? 'journeys.hideJourney' : 'journeys.showJourney', { name }))}"
            title="${escapeHtml(placesText(journey.visible ? 'journeys.hideJourney' : 'journeys.showJourney', { name }))}">${journey.visible ? icon.eye : icon.eyeOff}</button>
        <button type="button" class="places-journeys-icon" data-journey-remove="${escapeHtml(journey.id)}"
            aria-label="${escapeHtml(placesText('journeys.removeJourney', { name }))}" title="${escapeHtml(placesText('journeys.removeJourney', { name }))}">${icon.trash}</button>
        ${ui.colorFor === journey.id ? `<div class="places-journeys-swatches" role="group" aria-label="${escapeHtml(placesText('journeys.changeColor', { name }))}">
            ${PLACE_JOURNEY_COLOR_SLOTS.map(slot => `<button type="button" data-journey-swatch="${slot}" data-journey-swatch-for="${escapeHtml(journey.id)}"
                aria-pressed="${journey.colorSlot === slot}" aria-label="${escapeHtml(placesText('journeys.colorNumber', { number: slot }))}">${placesJourneySwatch(slot)}</button>`).join('')}
        </div>` : ''}
    </li>`;
}

function renderPlacesJourneysGroupForm(ui, projectId)
{
    const surnames = placeJourneySurnames(projectId);
    const personBased = ['family', 'ancestors', 'descendants'].includes(ui.groupKind);
    const person = personBased ? placeJourneyPersonInProject(ui.groupPersonId, projectId) : null;
    const value = ui.groupKind === 'surname' ? ui.groupSurname : ui.groupPersonId;
    const ready = ui.groupKind === 'filter' || (ui.groupKind === 'surname' ? Boolean(ui.groupSurname) : Boolean(person));
    const count = ready ? placeJourneyGroupPeople(ui.groupKind, value, projectId).length : 0;
    return `<div class="places-journeys-add-panel">
        <label>${escapeHtml(placesText('journeys.groupKind'))}
            ${placesJourneysSelect('data-journeys-group-kind', PLACE_JOURNEY_GROUPS.map(kind => `<option value="${kind}" ${ui.groupKind === kind ? 'selected' : ''}>${escapeHtml(placesText(`journeys.groups.${kind}`))}</option>`).join(''))}
        </label>
        ${ui.groupKind === 'surname' ? `<label>${escapeHtml(placesText('journeys.surname'))}
            ${placesJourneysSelect('data-journeys-group-surname', `<option value="">${escapeHtml(placesText('journeys.chooseSurname'))}</option>${surnames.map(item => `<option value="${escapeHtml(item.surname)}" ${item.surname === ui.groupSurname ? 'selected' : ''}>${escapeHtml(`${item.label} (${item.count})`)}</option>`).join('')}`)}</label>` : ''}
        ${personBased ? `<div class="places-journeys-person-field"><span>${escapeHtml(placesText('journeys.person'))}</span>
            <button type="button" class="button secondary compact" data-journeys-group-person>${escapeHtml(person ? peopleDisplayPersonName(person) : placesText('journeys.choosePerson'))}</button></div>` : ''}
        ${ui.groupKind === 'filter' ? `<p class="places-journeys-hint">${escapeHtml(placesText('journeys.filterGroupHint'))}</p>` : ''}
        <button type="button" class="button primary compact" data-journeys-group-add ${count ? '' : 'disabled'}>
            ${escapeHtml(ready ? placesText('journeys.addPeopleCount', { count }) : placesText('journeys.addPeople'))}</button>
    </div>`;
}

function renderPlacesJourneysGenerationsForm(ui, projectId)
{
    const people = ui.path.map(id => placeJourneyPersonInProject(id, projectId)).filter(Boolean);
    const last = people[people.length - 1];
    const parents = last ? placeJourneyParentChoices(last.id, projectId).filter(parent => !ui.path.includes(parent.id)) : [];
    const roleLabel = role => placesText(`journeys.parentRoles.${['father', 'mother'].includes(role) ? role : 'parent'}`);
    return `<div class="places-journeys-add-panel places-journeys-generations">
        <p class="places-journeys-hint">${escapeHtml(placesText('journeys.generationsHint'))}</p>
        ${people.length ? `<ol class="places-journeys-path">${people.map((person, index) => `<li><span class="places-journeys-path-step">${index + 1}</span>
            <span data-user-content>${escapeHtml(peopleDisplayPersonName(person))}</span></li>`).join('')}</ol>`
            : `<button type="button" class="button secondary compact" data-journeys-path-start>${escapeHtml(placesText('journeys.chooseDescendant'))}</button>`}
        ${last ? `<div class="places-journeys-parents" role="group" aria-label="${escapeHtml(placesText('journeys.nextGeneration'))}">
            <span>${escapeHtml(placesText(parents.length ? 'journeys.nextGeneration' : 'journeys.noRecordedParents'))}</span>
            ${parents.map(parent => `<button type="button" class="button secondary compact" data-journeys-path-parent="${escapeHtml(parent.id)}">
                <span data-user-content>${escapeHtml(peopleDisplayPersonName(parent))}</span><small>${escapeHtml(roleLabel(parent.parentRole))}</small></button>`).join('')}
        </div>
        <div class="places-journeys-path-actions">
            <button type="button" class="places-journey-text-action" data-journeys-path-back>${escapeHtml(placesText(people.length > 1 ? 'journeys.removeLastGeneration' : 'journeys.startAgain'))}</button>
            <button type="button" class="button primary compact" data-journeys-path-add ${people.length >= 2 ? '' : 'disabled'}>${escapeHtml(placesText('journeys.addGenerationsLine', { count: people.length }))}</button>
        </div>` : ''}
    </div>`;
}
