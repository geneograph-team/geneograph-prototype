// Geneograph place picker: search, board-only places and Places hand-off.

function cleanGeneographPlacePickerName(
    value
)
{
    return String(value || '')
        .replace(
            /[\r\n\u0000-\u001F\u007F]/g,
            ' '
        )
        .replace(
            /\s+/g,
            ' '
        )
        .trim()
        .slice(
            0,
            160
        );
}

// A choice's identity: the same project place, typed name or map result is
// one choice whichever search shows it.
function geneoPlaceChoiceKey(choice)
{
    if (choice?.type === 'project') return `project:${choice.placeId}`;
    if (choice?.type === 'board') return `board:${normalizePlaceLookupText(choice.name)}`;
    const point = normalizePlaceCoordinates(choice);
    return `map:${normalizePlaceLookupText(choice?.name)}:${point ? `${point.lat},${point.lng}` : ''}`;
}

function geneoPlaceChoiceSelected(pickerState, choice)
{
    const key = geneoPlaceChoiceKey(choice);
    return pickerState.choices.some(item => geneoPlaceChoiceKey(item) === key);
}

// Project places that already have a card on the canvas.
function geneoBoardPlaceIds(diagram)
{
    return new Set((diagram?.nodes || []).filter(node => node.type === 'place' && node.placeRef?.scope === 'project' && node.placeRef.id)
        .map(node => node.placeRef.id));
}

// A checkbox while adding several places, a radio while changing one card's place.
function geneoPlaceChoiceInput(pickerState, attributes, { checked = false, disabled = false, label = '' } = {})
{
    return `<input type="${pickerState.multiple ? 'checkbox' : 'radio'}" ${pickerState.multiple ? '' : 'name="geneoPlaceChoice"'} ${attributes}
                ${label ? `aria-label="${escapeHtml(label)}"` : ''} ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>`;
}

function geneographPlacePickerMatchScore(
    place,
    query
)
{
    const normalizedQuery =
        normalizePlaceLookupText(query);

    if (!normalizedQuery)
    {
        return 1;
    }

    const candidates = [
        place.name,
        placePrimaryName(place),
        placeSecondaryName(place),
        placeLocalizedDisplayText(place),
        placeCountry(place),
        ...placeAlternativeNames(place),
        ...placeDisplayAlternativeNames(place)
    ];

    for (const candidate of candidates)
    {
        if (!candidate) continue;

        const normalizedCandidate =
            normalizePlaceLookupText(
                candidate
            );

        if (
            normalizedCandidate.startsWith(
                normalizedQuery
            )
        )
        {
            return 3;
        }

        if (
            normalizedCandidate.includes(
                normalizedQuery
            )
        )
        {
            return 2;
        }
    }

    return 0;
}

function geneographPlacePickerViewModel(
    projectId,
    pickerState
)
{
    const query =
        cleanGeneographPlacePickerName(
            pickerState.query
        );

    const allPlaces = projectPlaces(projectId);

    const exactPlace =
        query
            ? allPlaces.find(place => placeTextMatches(place, query)) || null
            : null;

    // Score first; only matching places need the shared association counts.
    const scored = allPlaces
        .map(place => ({ place, score: geneographPlacePickerMatchScore(place, query) }))
        .filter(item => item.score > 0);
    const counts = scored.length ? placeAssociationIndex(projectId).counts : null;
    const matches =
        scored
            .map(item => ({ ...item, peopleCount: counts.get(item.place.id) || 0 }))
            .sort(
                (left, right) =>
                    right.score - left.score
              || right.peopleCount
                - left.peopleCount
              || placeLocalizedDisplayText(left.place).localeCompare(placeLocalizedDisplayText(right.place))
            )
            .map(item =>
                item.place
            );

    return {
        query,
        allPlaces,
        matches,
        exactPlace,

        boardOnlyCandidate:
          query && !exactPlace
              ? query
              : ''
    };
}

function renderGeneographPlacePickerResults(
    model,
    pickerState
)
{
    return model.matches
        .map(place =>
        {
            const onCanvas = pickerState.multiple && Boolean(pickerState.onCanvasIds?.has(place.id));
            const selected = onCanvas || geneoPlaceChoiceSelected(pickerState, { type: 'project', placeId: place.id });

            const lines = placePickerLines(place);
            const primary = lines.name || i18nT('people:common.unnamedPlace');
            const context = lines.context || geneoText('pickers.projectPlace');

            return `
            <label
              class="
                rp-record geneo-place-picker-option
                ${onCanvas ? 'is-already-added' : selected ? 'selected' : ''}
              "
              title="${escapeHtml(placeLocalizedDisplayText(place))}">
              <span class="rp-record-icon" aria-hidden="true">${icon.mapPin}</span>
              <span
                class="rp-record-copy geneo-place-picker-option-copy">
                <span class="rp-record-title">
                  <strong>${escapeHtml(primary)}</strong>
                  ${onCanvas ? `<span class="rp-already-added-marker">${escapeHtml(i18nT('shared:linkModals.alreadyAdded'))}</span>` : ''}
                </span>
                <span>
                  ${escapeHtml(context)}
                </span>
              </span>
              ${geneoPlaceChoiceInput(pickerState, `data-geneo-place-picker-choice="project" data-geneo-place-picker-id="${escapeHtml(place.id)}"`,
                  { checked: selected, disabled: onCanvas, label: primary })}
            </label>
          `;
        })
        .join('');
}

function renderGeneographBoardOnlyPlaceChoice(
    model,
    pickerState
)
{
    if (!model.boardOnlyCandidate)
    {
        return '';
    }

    const selected = geneoPlaceChoiceSelected(pickerState, { type: 'board', name: model.boardOnlyCandidate });

    return `
        <label
          class="
            rp-record geneo-place-board-choice
            ${selected ? 'selected' : ''}
          "
          title="${escapeHtml(model.boardOnlyCandidate)}">
          <span class="rp-record-icon" aria-hidden="true">${icon.mapPin}</span>
          <span
            class="rp-record-copy geneo-place-board-choice-copy">
            <strong>${escapeHtml(geneoText('pickers.useOnThisBoardOnly'))}</strong>
            <span class="geneo-place-board-choice-name">
              ${escapeHtml(model.boardOnlyCandidate)}
            </span>
            <span
              class="geneo-place-board-choice-meta">
              ${escapeHtml(geneoText('pickers.notAddedToPlaces'))}
            </span>
          </span>
          ${geneoPlaceChoiceInput(pickerState, `data-geneo-place-picker-choice="board" data-geneo-board-place-name="${escapeHtml(model.boardOnlyCandidate)}"`,
              { checked: selected, label: `${geneoText('pickers.useOnThisBoardOnly')}: ${model.boardOnlyCandidate}` })}
        </label>
      `;
}

function geneographPlacePickerPrimaryLabel(
    pickerState,
    editing
)
{
    const count = pickerState.choices.length;
    if (pickerState.multiple && count > 1) return geneoText('placePicker.addPlaces', { count });
    if (
        pickerState.choices[0]?.type
          === 'board'
    )
    {
        return editing
            ? geneoText('placePicker.saveBoardOnly')
            : geneoText('placePicker.addBoardOnly');
    }

    return editing
        ? i18nT('people:editor.saveChanges')
        : geneoText('placePicker.addPlace');
}

// The names are in brackets because the Russian count already has a colon.
function geneographPlacePickerSelectionText(names)
{
    if (!names.length) return geneoText('pickers.noPlaceSelected');
    return names.length === 1 ? `${geneoText('pickers.selectedPlace')}: ${names[0]}`
        : `${selectedCountText(names.length)} (${names.join(', ')})`;
}

function renderGeneographPlacePickerModal({
    editing,
    linked,
    pickerState,
    model
})
{
    return `
        <div
          class="modal resource-picker geneo-place-modal"

          data-resource-picker="places"
          role="dialog"
          aria-modal="true"
          aria-labelledby="geneoPlaceModalTitle">

          <form
            class="geneo-place-picker-form"
            data-geneo-place-form
            novalidate>

            <div class="modal-header">
              <div>
                <h2 id="geneoPlaceModalTitle">
                  ${escapeHtml(editing ? geneoText(linked ? 'inspector.changePlace' : 'inspector.linkPlace') : geneoText('placePicker.addPlace'))}
                </h2>

                <p>
                  ${escapeHtml(geneoText('pickers.searchProjectPlacesOrTheMap'))}
                </p>
              </div>

              <button
                class="close-button"
                type="button"
                data-close
                aria-label="${escapeHtml(i18nT('common:actions.close'))}">
                ${icon.close}
              </button>
            </div>

            <div class="rp-toolbar geneo-place-picker-toolbar">
              <label class="app-search-field rp-search geneo-place-picker-search" for="geneoPlacePickerSearch">
                ${icon.search}
                <input
                  id="geneoPlacePickerSearch"
                  type="search"
                  aria-label="${escapeHtml(geneoText('pickers.findAPlace'))}"
                  value="${escapeHtml(
                        pickerState.query
                    )}"
                  placeholder="${escapeHtml(geneoText('pickers.searchProjectPlacesOrTheMap2'))}"
                  autocomplete="off"
                  aria-controls="geneoPlacePickerOptions"
                  data-geneo-place-picker-search
                  data-modal-initial-focus>
              </label>
            </div>

            <nav class="rp-path" aria-label="${escapeHtml(geneoText('pickers.location'))}">
              <span class="rp-path-icon" aria-hidden="true">${icon.mapPin}</span>
              <span aria-current="page">${escapeHtml(geneoText('pickers.allPlaces'))}</span>
            </nav>

            <div class="modal-body rp-content geneo-place-picker-body">

              <div class="geneo-place-picker-options" id="geneoPlacePickerOptions" role="${pickerState.multiple ? 'group' : 'radiogroup'}" aria-labelledby="geneoPlaceModalTitle" data-geneo-place-picker-options>
              <section
                class="geneo-place-picker-results-section"
                aria-labelledby="geneoPlacePickerResultsTitle"
                data-geneo-place-project-group
                ${model.matches.length ? '' : 'hidden'}>

                <div
                  class="geneo-place-picker-results-heading">
                  <h3 id="geneoPlacePickerResultsTitle">
                    ${escapeHtml(geneoText('pickers.projectPlaces'))}
                  </h3>

                </div>

                <div
                  class="geneo-place-picker-results"
                  data-geneo-place-picker-results
                  aria-label="${escapeHtml(geneoText('pickers.projectPlaceResults'))}">
                  ${renderGeneographPlacePickerResults(
                        model,
                        pickerState
                    )}
                </div>
              </section>

              <section class="geneo-place-picker-results-section" aria-labelledby="geneoPlaceMapResultsTitle" data-geneo-place-map-group hidden>
                <div class="geneo-place-picker-results-heading">
                  <h3 id="geneoPlaceMapResultsTitle">${escapeHtml(geneoText('pickers.mapResults'))}</h3>
                  <span>${escapeHtml(geneoText('pickers.choosingAMapResultAddsIt'))}</span>
                </div>
                <div class="geneo-place-picker-results" data-geneo-place-map-results></div>
              </section>

              <div class="geneo-place-picker-status" data-geneo-place-picker-status role="status" aria-live="polite"></div>

              <div class="geneo-place-board-choice-host" data-geneo-place-board-choice-host ${model.boardOnlyCandidate ? '' : 'hidden'}>
                ${renderGeneographBoardOnlyPlaceChoice(model, pickerState)}
              </div>
              </div>

              <span
                class="
                  field-error
                  geneo-place-picker-error
                "
                id="geneoPlacePickerError"
                data-geneo-place-error
                role="alert"
                aria-live="polite">
              </span>
            </div>

            <div class="modal-footer">
              <span class="geneo-place-selection-summary" data-geneo-place-selection>
                ${escapeHtml(geneoText('pickers.noPlaceSelected'))}
              </span>
              <div class="rp-footer-actions">
                <button
                  class="button secondary"
                  type="button"
                  data-close>
                  ${escapeHtml(i18nT('common:actions.cancel'))}
                </button>

                <button
                  class="button primary"
                  type="submit"
                  data-geneo-place-picker-submit
                  ${pickerState.choices.length ? '' : 'disabled'}>
                  ${escapeHtml(
                      geneographPlacePickerPrimaryLabel(
                          pickerState,
                          editing
                      )
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      `;
}

function findGeneographPlaceModalTarget(placeModal)
{
    const { nodeId } = placeModal;
    const board =
        selectedGeneographBoard();

    const node =
        nodeId
            ? getGeneographNode(
                nodeId
            )
            : null;
    Object.assign(placeModal, { board, node });
}

function openGeneographPlacePickerMarkup(placeModal)
{
    const { board, node } = placeModal;

    const resolved =
        node
            ? resolveGeneographPlace(
                node,
                board
            )
            : null;

    const editing =
        Boolean(node);

    const initialBoardName =
        resolved && !resolved.linked
            ? cleanGeneographPlacePickerName(
                resolved.ref?.name
            )
            : '';

    // Adding takes several places at once (#941); changing a card's place takes one.
    const pickerState = {
        query:
          initialBoardName,
        multiple: !editing,
        onCanvasIds: editing ? null : geneoBoardPlaceIds(board.diagram),
        choices:
          resolved?.linked
              ? [{
                  type: 'project',
                  placeId:
                  resolved.place.id
              }]
              : []
    };

    if (
        initialBoardName
        && !geneographPlacePickerViewModel(
            board.projectId,
            pickerState
        ).exactPlace
    )
    {
        pickerState.choices = [{
            type: 'board',
            name: initialBoardName
        }];
    }

    const initialModel =
        geneographPlacePickerViewModel(
            board.projectId,
            pickerState
        );

    (placeModal.nested ? openNestedModal : openModal)(
        renderGeneographPlacePickerModal({
            editing,
            linked: Boolean(resolved?.linked),
            pickerState,
            model: initialModel
        })
    );

    const form =
        modalBackdrop.querySelector(
            '[data-geneo-place-form]'
        );

    const searchInput =
        form?.querySelector(
            '[data-geneo-place-picker-search]'
        );

    const resultsHost =
        form?.querySelector(
            '[data-geneo-place-picker-results]'
        );

    const boardChoiceHost =
        form?.querySelector(
            '[data-geneo-place-board-choice-host]'
        );

    const mapHost = form?.querySelector('[data-geneo-place-map-results]');
    const projectGroup = form?.querySelector('[data-geneo-place-project-group]');
    const mapGroup = form?.querySelector('[data-geneo-place-map-group]');
    const statusHost = form?.querySelector('[data-geneo-place-picker-status]');
    const optionsHost = form?.querySelector('[data-geneo-place-picker-options]');
    const mapSearch = {
        mapResults: [],
        mapState: 'idle',
        mapTimer: null,
        mapController: null
    };

    const primaryButton =
        form?.querySelector(
            '[data-geneo-place-picker-submit]'
        );
    const selectionSummary = form?.querySelector('[data-geneo-place-selection]');

    const errorElement =
        form?.querySelector(
            '[data-geneo-place-error]'
        );
    Object.assign(placeModal, {
        editing,
        pickerState,
        form,
        searchInput,
        resultsHost,
        boardChoiceHost,
        mapHost,
        projectGroup,
        mapGroup,
        statusHost,
        optionsHost,
        mapSearch,
        primaryButton,
        selectionSummary,
        errorElement
    });
}

// The choice an option stands for, or null when it no longer has one.
function geneoPlaceChoiceFromInput(input, mapSearch)
{
    const type = input.dataset.geneoPlacePickerChoice;
    if (type === 'project') return input.dataset.geneoPlacePickerId ? { type, placeId: input.dataset.geneoPlacePickerId } : null;
    if (type === 'board')
    {
        const name = cleanGeneographPlacePickerName(input.dataset.geneoBoardPlaceName);
        return name ? { type, name } : null;
    }
    const result = type === 'map' ? mapSearch.mapResults[Number(input.dataset.geneoPlaceMapIndex)] : null;
    return result ? { type: 'map', name: result.name, coordinates: result.coordinates } : null;
}

function createGeneographPlacePickerChoices(placeModal)
{
    const {
        editing,
        pickerState,
        form,
        searchInput,
        mapGroup,
        statusHost,
        mapSearch,
        primaryButton,
        selectionSummary,
        errorElement
    } = placeModal;

    const clearError = () =>
    {
        if (errorElement) errorElement.textContent = '';

        searchInput.removeAttribute(
            'aria-invalid'
        );
        searchInput.removeAttribute('aria-describedby');
    };

    const choiceIsSelected = input => input.disabled || geneoPlaceChoiceSelected(pickerState, geneoPlaceChoiceFromInput(input, mapSearch));

    const updateChoiceUi = () =>
    {
        form.querySelectorAll('[data-geneo-place-picker-choice]').forEach(input =>
        {
            input.checked = choiceIsSelected(input);
            input.closest('.rp-record').classList.toggle('selected', input.checked && !input.disabled);
        });

        primaryButton.disabled =
            !pickerState.choices.length;

        primaryButton.textContent =
            geneographPlacePickerPrimaryLabel(
                pickerState,
                editing
            );

        const names = pickerState.choices.map(choice =>
        {
            const place = choice.type === 'project' ? getPlace(choice.placeId) : null;
            return place ? placePickerLines(place).name || placeLocalizedDisplayText(place) : choice.name;
        }).filter(Boolean);
        if (selectionSummary)
        {
            selectionSummary.textContent = geneographPlacePickerSelectionText(names);
            selectionSummary.title = names.join(', ');
        }
    };

    const renderStatus = model =>
    {
        const emptyProject = !model.allPlaces.length && !model.query && mapGroup.hidden;
        form.querySelector('.geneo-place-picker-body')?.classList.toggle('is-empty', emptyProject);
        if (emptyProject)
        {
            statusHost.innerHTML = `<div class="rp-empty">
              <h3>${escapeHtml(i18nT('shared:picker.empty.places'))}</h3>
              <p>${escapeHtml(i18nT('shared:picker.empty.browseOrAddItem'))}</p>
              <button type="button" class="button secondary" data-geneo-place-new>${escapeHtml(i18nT('shared:picker.actions.placesCreate'))}</button>
            </div>`;
            statusHost.hidden = false;
            return;
        }

        let message = '';
        if (!model.matches.length && mapGroup.hidden)
        {
            if (mapSearch.mapState === 'empty')
                message = geneoText('placePicker.noMatches');
            else if (model.query && mapSearch.mapState === 'idle')
                message = geneoText('pickers.typeAtLeastCountCharactersTo', { count: PLACE_EDITOR_GEOCODER_MIN_LENGTH });
        }
        statusHost.textContent = message ? message : '';
        statusHost.hidden = !message;
    };
    Object.assign(placeModal, { clearError, updateChoiceUi, renderStatus });
}

function createGeneographPlacePickerSearch(placeModal)
{
    const {
        board,
        pickerState,
        form,
        searchInput,
        resultsHost,
        boardChoiceHost,
        mapHost,
        projectGroup,
        mapGroup,
        mapSearch,
        updateChoiceUi,
        renderStatus
    } = placeModal;

    const refreshResults = () =>
    {
        const model =
            geneographPlacePickerViewModel(
                board.projectId,
                pickerState
            );

        resultsHost.innerHTML =
            renderGeneographPlacePickerResults(
                model,
                pickerState
            );
        projectGroup.hidden = !model.matches.length;

        boardChoiceHost.innerHTML =
            renderGeneographBoardOnlyPlaceChoice(
                model,
                pickerState
            );
        boardChoiceHost.hidden = !model.boardOnlyCandidate;

        renderStatus(model);
        updateChoiceUi();
    };

    const renderMapResults = () =>
    {
        if (!mapHost) return;
        mapGroup.hidden = !(['loading', 'unavailable', 'ready', 'empty'].includes(mapSearch.mapState) &&
            (mapSearch.mapState !== 'ready' || mapSearch.mapResults.length));
        mapHost.innerHTML = mapSearch.mapState === 'loading'
            ? `<div class="place-combobox-status">${escapeHtml(geneoText('pickers.searchingMapResults'))}</div>`
            : mapSearch.mapState === 'unavailable'
                ? `<div class="place-combobox-status">${escapeHtml(geneoText('pickers.mapSearchIsUnavailableYouCan'))} <button type="button" data-geneo-place-map-retry>${escapeHtml(geneoText('pickers.retry'))}</button></div>`
                : mapSearch.mapState === 'empty'
                    ? `<div class="place-combobox-status">${escapeHtml(geneoText('pickers.noMatchingMapResultsYouCan'))}</div>`
                    : mapSearch.mapResults.map((result, index) => `<label class="rp-record geneo-place-picker-option" title="${escapeHtml(result.name)}"><span class="rp-record-icon" aria-hidden="true">${icon.mapPin}</span><span class="rp-record-copy geneo-place-picker-option-copy"><strong>${escapeHtml(result.primary)}</strong><span>${escapeHtml(result.context || result.name)}</span></span>${geneoPlaceChoiceInput(pickerState, `data-geneo-place-picker-choice="map" data-geneo-place-map-index="${index}"`, { label: result.primary })}</label>`).join('');
        mapHost.insertAdjacentHTML('beforeend', geneographGeocoder.attributionHtml());
        renderStatus(geneographPlacePickerViewModel(board.projectId, pickerState));
        updateChoiceUi();
    };

    const scheduleMapSearch = (immediate = false) =>
    {
        clearTimeout(mapSearch.mapTimer);
        mapSearch.mapTimer = null;
        mapSearch.mapController?.abort();
        mapSearch.mapController = null;
        const query = searchInput.value.trim();
        mapSearch.mapResults = [];
        if (query && findExactPlaceMatch(query, board.projectId))
        {
            mapSearch.mapState = 'idle';
            renderMapResults();
            return;
        }
        if (query.length < PLACE_EDITOR_GEOCODER_MIN_LENGTH)
        {
            mapSearch.mapState = 'idle';
            renderMapResults();
            return;
        }
        mapSearch.mapState = 'loading';
        renderMapResults();
        mapSearch.mapTimer = setTimeout(() =>
        {
            mapSearch.mapTimer = null;
            const controller = new AbortController();
            mapSearch.mapController = controller;
            const run = async () =>
            {
                try
                {
                    const results = await searchSharedPlaceMapResults(query, controller.signal);
                    if (controller.signal.aborted || !form.isConnected || searchInput.value.trim() !== query) return;
                    mapSearch.mapResults = results;
                    mapSearch.mapState = results.length ? 'ready' : 'empty';
                }
                catch (error)
                {
                    if (controller.signal.aborted || !form.isConnected || searchInput.value.trim() !== query) return;
                    mapSearch.mapState = 'unavailable';
                }
                finally
                {
                    if (mapSearch.mapController === controller) mapSearch.mapController = null;
                }
                renderMapResults();
            };
            run().catch(error =>
            {
                if (!controller.signal.aborted)
                {
                    console.warn('GeneoGraph place picker update failed:', error);
                }
            });
        }, immediate ? 0 : PLACE_EDITOR_GEOCODER_DEBOUNCE_MS);
    };

    Object.assign(placeModal, { refreshResults, renderMapResults, scheduleMapSearch });
}

function bindGeneographPlacePickerSearch(placeModal)
{
    const {
        pickerState,
        searchInput,
        optionsHost,
        clearError,
        refreshResults,
        renderMapResults,
        scheduleMapSearch
    } = placeModal;

    searchInput.addEventListener(
        'input',
        () =>
        {
            pickerState.query =
                searchInput.value;

            /*
          * Typing changes the candidate but does not implicitly
          * select either a Project place or a board-only place.
          * Places picked for adding stay picked across searches.
          */
            if (!pickerState.multiple) pickerState.choices = [];

            clearError();
            refreshResults();
            scheduleMapSearch();
        }
    );

    searchInput.addEventListener('keydown', event =>
    {
        if (event.key !== 'ArrowDown') return;
        const options = [...optionsHost.querySelectorAll('[data-geneo-place-picker-choice]')]
            .filter(input => input.getClientRects().length);
        const target = options.find(input => input.checked) || options[0];
        if (!target) return;
        event.preventDefault();
        target.focus();
    });

    renderMapResults();
    if (searchInput.value.trim()) scheduleMapSearch();
    requestAnimationFrame(() =>
    {
        optionsHost.querySelector('.rp-record.selected')
            ?.scrollIntoView({ block: 'nearest' });
    });
}

function bindGeneographPlacePickerClicks(placeModal)
{
    const {
        board,
        pickerState,
        form,
        searchInput,
        mapSearch,
        errorElement,
        clearError,
        updateChoiceUi,
        refreshResults,
        scheduleMapSearch
    } = placeModal;

    form.addEventListener('click', event =>
    {
        if (event.target.closest('[data-geneo-place-map-retry]')) scheduleMapSearch(true);
        if (event.target.closest('[data-geneo-place-new]'))
        {
            // Close Sync under a nested picker too, so its cleanup runs before Places opens.
            do closeModal({ force: true });
            while (modalBackdrop.classList.contains('open'));
            if (navigateToProjectModuleCommit(board.projectId, 'Places')) openPlaceModal();
        }
    });

    // Enter picks the focused place, as Space does, instead of submitting the form.
    form.addEventListener('keydown', event =>
    {
        if (event.key !== 'Enter' || !event.target.matches('[data-geneo-place-picker-choice]')) return;
        event.preventDefault();
        event.target.click();
    });

    form.addEventListener(
        'change',
        event =>
        {
            const choiceInput = event.target;
            if (!choiceInput.matches('[data-geneo-place-picker-choice]')) return;

            const choice = geneoPlaceChoiceFromInput(choiceInput, mapSearch);
            if (!choice) return;
            if (choice.type === 'project')
            {
                const place = getPlace(choice.placeId);
                if (!place || place.projectId !== board.projectId)
                {
                    pickerState.choices = pickerState.choices.filter(item => geneoPlaceChoiceKey(item) !== geneoPlaceChoiceKey(choice));
                    refreshResults();
                    scheduleMapSearch();
                    errorElement.textContent = geneoText('pickers.thisPlaceIsNoLongerAvailable');
                    searchInput.setAttribute('aria-describedby', 'geneoPlacePickerError');
                    return;
                }
            }
            const others = pickerState.choices.filter(item => geneoPlaceChoiceKey(item) !== geneoPlaceChoiceKey(choice));
            pickerState.choices = !pickerState.multiple ? [choice] : choiceInput.checked ? [...others, choice] : others;

            clearError();

            /*
          * Do not rerender the results after selection.
          * Updating their state in place preserves keyboard focus.
          */
            updateChoiceUi();
        }
    );
}

function submitGeneographPlacePicker(placeModal, event)
{
    const {
        board,
        node,
        editing,
        pickerState,
        searchInput,
        errorElement,
        refreshResults,
        scheduleMapSearch
    } = placeModal;

    event.preventDefault();
    if (pickerState.multiple) return submitGeneographPlacePickerAdditions(placeModal);
    const choice = pickerState.choices[0];

    let nextRef = null;
    let createdPlace = null;
    let staleProjectPlace = false;

    if (
        choice?.type
      === 'project'
    )
    {
        const projectPlace =
            getPlace(
                choice
                    .placeId
            );

        const validProjectPlace =
            projectPlace
      && projectPlace.projectId
        === board.projectId;

        if (validProjectPlace)
        {
            nextRef = geneoPlaceRefForLink(node, projectPlace);
        }
        else staleProjectPlace = true;
    }
    else if (
        choice?.type
      === 'board'
    )
    {
        const boardOnlyName =
            cleanGeneographPlacePickerName(
                choice.name
            );

        if (boardOnlyName)
        {
            // Renaming a canvas-only place keeps its other details.
            const current = node ? resolveGeneographPlace(node) : null;
            nextRef = { scope: 'board', ...geneoPlaceDetails({ ...(current?.linked ? {} : current?.ref), name: boardOnlyName }) };
        }
    }

    else if (choice?.type === 'map')
    {
        const resolvedPlace = resolvePlaceInputValue(
            choice.name,
            '',
            '',
            { projectId: board.projectId, coordinates: choice.coordinates }
        );
        const place = getPlace(resolvedPlace.placeId);
        if (resolvedPlace.created) createdPlace = place;
        if (place && place.projectId === board.projectId)
        {
            nextRef = geneoPlaceRefForLink(node, place);
        }
    }

    if (!nextRef)
    {
        if (createdPlace)
        {
            const index = sampleData.places.indexOf(createdPlace);
            if (index >= 0) sampleData.places.splice(index, 1);
        }
        if (staleProjectPlace)
        {
            pickerState.choices = [];
            refreshResults();
            scheduleMapSearch();
        }
        if (errorElement) errorElement.textContent = staleProjectPlace
            ? geneoText('pickers.thisPlaceIsNoLongerAvailable')
            : geneoText('placePicker.chooseOrUseName');

        searchInput.setAttribute(
            'aria-invalid',
            'true'
        );
        searchInput.setAttribute('aria-describedby', 'geneoPlacePickerError');

        searchInput.focus({
            preventScroll: true
        });

        return;
    }

    geneoPushHistory();

    const target =
        node
    || createGeneographPlaceNode(
        nextRef
    );

    if (!target)
    {
        if (createdPlace)
        {
            const index = sampleData.places.indexOf(createdPlace);
            if (index >= 0) sampleData.places.splice(index, 1);
        }
        geneoHistoryRuntime
            .undo
            .pop();

        return;
    }

    if (node)
    {
        target.placeRef =
            nextRef;
    }

    touchGeneographBoard();
    closeModal();

    renderGeneographEditorPreserveScroll({
        preserveInspectorScroll: editing
    });
    placeModal.onDone?.();

    // Over Sync, focus returns into Sync; the canvas behind it is inert.
    if (!placeModal.nested) requestAnimationFrame(() =>
    {
        main
            .querySelector(
                `[data-geneo-node="${CSS.escape(target.id)}"]`
            )
            ?.focus({ preventScroll: true });
    });

    geneoToast(resolveGeneographPlace(target).differences.length ? 'placePicker.linkedKeepsData' : 'placePicker.updated');
}

// Adds every picked place as its own card, in one undo step, laid out around the
// view like other batch additions. A project place gets one card: places already on
// the canvas and map results that resolve to a picked place are skipped.
function submitGeneographPlacePickerAdditions(placeModal)
{
    const { board, pickerState, searchInput, errorElement, refreshResults, scheduleMapSearch } = placeModal;
    const diagram = board.diagram;
    const placed = geneoBoardPlaceIds(diagram);
    const created = [];
    const refs = [];
    let stale = false;
    for (const choice of pickerState.choices)
    {
        if (choice.type === 'board')
        {
            const name = cleanGeneographPlacePickerName(choice.name);
            if (name) refs.push({ scope: 'board', ...geneoPlaceDetails({ name }) });
            continue;
        }
        let place = null;
        if (choice.type === 'project') place = getPlace(choice.placeId);
        else
        {
            const resolved = resolvePlaceInputValue(choice.name, '', '', { projectId: board.projectId, coordinates: choice.coordinates });
            place = getPlace(resolved.placeId);
            if (resolved.created && place) created.push(place);
        }
        if (!place || place.projectId !== board.projectId)
        {
            stale = true;
            break;
        }
        if (placed.has(place.id)) continue;
        placed.add(place.id);
        refs.push(geneoPlaceRefForLink(null, place));
    }
    const dropCreated = () => created.forEach(place =>
    {
        const index = sampleData.places.indexOf(place);
        if (index >= 0) sampleData.places.splice(index, 1);
    });
    if (stale || selectedGeneographBoard() !== board)
    {
        dropCreated();
        pickerState.choices = pickerState.choices.filter(choice => choice.type !== 'project' || getPlace(choice.placeId)?.projectId === board.projectId);
        refreshResults();
        scheduleMapSearch();
        errorElement.textContent = geneoText('pickers.thisPlaceIsNoLongerAvailable');
        searchInput.setAttribute('aria-invalid', 'true');
        searchInput.setAttribute('aria-describedby', 'geneoPlacePickerError');
        return;
    }
    if (!refs.length)
    {
        closeModal();
        return;
    }
    geneoPushHistory();
    const defaults = geneoNodeDefaults('place');
    const layout = geneoImageBatchLayout(refs.map(() => ({ size: { width: defaults.width, height: defaults.height } })), diagram);
    const added = refs.map((ref, index) => createGeneographPlaceNode(ref, layout[index].position)).filter(Boolean);
    if (!added.length)
    {
        dropCreated();
        geneoHistoryPop(geneoHistoryRuntime.undo);
        return;
    }
    setGeneographNodeSelection(added.map(node => node.id), added.at(-1).id);
    touchGeneographBoard();
    closeModal();
    renderGeneographEditorPreserveScroll();
    requestAnimationFrame(() => main.querySelector(`[data-geneo-node="${CSS.escape(added.at(-1).id)}"]`)?.focus({ preventScroll: true }));
    geneoToast('placePicker.placesAdded', { count: added.length });
}

function bindGeneographPlacePickerSubmit(placeModal)
{
    placeModal.form.addEventListener(
        'submit',
        event => submitGeneographPlacePicker(placeModal, event)
    );
}

function focusGeneographPlacePicker(placeModal)
{
    const { searchInput } = placeModal;

    requestAnimationFrame(
        () =>
        {
            searchInput.focus({
                preventScroll: true
            });

            const cursorPosition =
                searchInput.value.length;

            searchInput.setSelectionRange(
                cursorPosition,
                cursorPosition
            );
        }
    );
}

// With nested, the picker opens over the current dialog (Sync), which returns
// when it closes; onDone runs after a place is linked.
function openGeneographPlaceModal(
    nodeId = '',
    { nested = false, onDone = null } = {}
)
{
    const placeModal = { nodeId, nested, onDone };
    findGeneographPlaceModalTarget(placeModal);
    const { board, node } = placeModal;

    if (
        !board
        || (
            nodeId
          && node?.type !== 'place'
        )
    )
    {
        return;
    }
    openGeneographPlacePickerMarkup(placeModal);
    const { form, searchInput, resultsHost, boardChoiceHost, projectGroup, mapGroup, statusHost, optionsHost, primaryButton } = placeModal;

    if (
        !form
        || !searchInput
        || !resultsHost
        || !boardChoiceHost
        || !projectGroup
        || !mapGroup
        || !statusHost
        || !optionsHost
        || !primaryButton
    )
    {
        return;
    }
    createGeneographPlacePickerChoices(placeModal);
    createGeneographPlacePickerSearch(placeModal);
    bindGeneographPlacePickerSearch(placeModal);
    bindGeneographPlacePickerClicks(placeModal);
    bindGeneographPlacePickerSubmit(placeModal);
    focusGeneographPlacePicker(placeModal);
}

// Making a place canvas-only removes its link to Places, so it asks first (#976).
function confirmGeneographPlaceBoardOnly(nodeId)
{
    const node = getGeneographNode(nodeId);
    if (node?.type !== 'place' || !resolveGeneographPlace(node).ref) return;
    openGeneographUnlinkConfirm({
        title: geneoText('placePicker.unlinkTitle'),
        name: geneoNodeTitle(node),
        lead: geneoText('placePicker.unlinkKept'),
        detail: geneoText('placePicker.unlinkDetail'),
        onConfirm: () => makeGeneographPlaceBoardOnly(nodeId)
    });
}

function makeGeneographPlaceBoardOnly(nodeId)
{
    const node = getGeneographNode(nodeId);
    if (node?.type !== 'place') return;
    const { ref } = resolveGeneographPlace(node);
    if (!ref) return;
    geneoPushHistory();
    node.placeRef = { scope: 'board', ...geneoPlaceDetails(ref) };
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true });
    geneoToast('placePicker.nowBoardOnly');
}

function openGeneographPlaceInPlaces(nodeId)
{
    const node = getGeneographNode(nodeId);
    const resolved = node?.type === 'place' ? resolveGeneographPlace(node) : null;
    if (!resolved?.linked) return;
    captureGeneographViewport();
    state.activeModule = 'Places';
    state.placesView = 'list';
    state.selectedPlaceId = resolved.place.id;
    render();
}
