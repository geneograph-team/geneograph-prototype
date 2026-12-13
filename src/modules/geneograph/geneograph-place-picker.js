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
        placeCountry(place),
        ...placeAlternativeNames(place)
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
            ? allPlaces.find(place =>
                normalizePlaceLookupText(
                    placeDisplayText(place)
                ) ===
              normalizePlaceLookupText(
                  query
              )
            ) || null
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
              || placeDisplayText(
                  left.place
              ).localeCompare(
                  placeDisplayText(
                      right.place
                  )
              )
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
            const selected =
                pickerState.choice?.type
              === 'project'
            && pickerState.choice
                .placeId === place.id;

            const primary =
                placePrimaryName(place)
            || placeDisplayText(place)
            || i18nT('people:common.unnamedPlace');

            const context =
                placeSecondaryName(place)
            || geneoText('pickers.projectPlace');

            return `
            <button
              class="
                rp-record geneo-place-picker-option
                ${selected ? 'selected' : ''}
              "
              type="button"
              data-geneo-place-picker-choice="project"
              data-geneo-place-picker-id="${escapeHtml(
                    place.id
                )}"
              aria-pressed="${
                    selected
                        ? 'true'
                        : 'false'
                }"
              aria-label="${escapeHtml(
                    `${geneoText('pickers.select')} ${primary}`
                )}"
              title="${escapeHtml(placeDisplayText(place))}">

              <span class="rp-record-icon" aria-hidden="true">${icon.mapPin}</span>
              <span
                class="rp-record-copy geneo-place-picker-option-copy">
                <strong>
                  ${escapeHtml(primary)}
                </strong>

                <span>
                  ${escapeHtml(context)}
                </span>
              </span>

              <span
                class="geneo-place-picker-check"
                data-geneo-place-picker-check
                aria-hidden="true"
                ${selected ? '' : 'hidden'}>
                ${icon.check}
              </span>
            </button>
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

    const selected =
        pickerState.choice?.type
          === 'board'
        && normalizePlaceLookupText(
            pickerState.choice.name
        ) ===
          normalizePlaceLookupText(
              model.boardOnlyCandidate
          );

    return `
        <button
          class="
            rp-record geneo-place-board-choice
            ${selected ? 'selected' : ''}
          "
          type="button"
          data-geneo-place-picker-choice="board"
          data-geneo-board-place-name="${escapeHtml(
                model.boardOnlyCandidate
            )}"
          title="${escapeHtml(model.boardOnlyCandidate)}"
          aria-pressed="${
                selected
                    ? 'true'
                    : 'false'
            }">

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

          <span
            class="geneo-place-picker-check"
            data-geneo-place-picker-check
            aria-hidden="true"
            ${selected ? '' : 'hidden'}>
            ${icon.check}
          </span>
        </button>
      `;
}

function geneographPlacePickerPrimaryLabel(
    pickerState,
    editing
)
{
    if (
        pickerState.choice?.type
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
                  autofocus>
              </label>
            </div>

            <nav class="rp-path" aria-label="${escapeHtml(geneoText('pickers.location'))}">
              <span class="rp-path-icon" aria-hidden="true">${icon.mapPin}</span>
              <span aria-current="page">${escapeHtml(geneoText('pickers.allPlaces'))}</span>
            </nav>

            <div class="modal-body rp-content geneo-place-picker-body">

              <div class="geneo-place-picker-options" id="geneoPlacePickerOptions" data-geneo-place-picker-options>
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
                  ${pickerState.choice ? '' : 'disabled'}>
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

    const pickerState = {
        query:
          initialBoardName,

        choice:
          resolved?.linked
              ? {
                  type: 'project',
                  placeId:
                  resolved.place.id
              }
              : null
    };

    if (
        initialBoardName
        && !geneographPlacePickerViewModel(
            board.projectId,
            pickerState
        ).exactPlace
    )
    {
        pickerState.choice = {
            type: 'board',
            name: initialBoardName
        };
    }

    const initialModel =
        geneographPlacePickerViewModel(
            board.projectId,
            pickerState
        );

    openModal(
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

    const choiceIsSelected = (
        button
    ) =>
    {
        const type =
            button.dataset
                .geneoPlacePickerChoice;

        if (type === 'project')
        {
            return (
                pickerState.choice?.type
              === 'project'
            && pickerState.choice
                .placeId ===
                button.dataset
                    .geneoPlacePickerId
            );
        }

        if (type === 'board')
        {
            return (
                pickerState.choice?.type
              === 'board'
            && normalizePlaceLookupText(
                pickerState.choice.name
            ) ===
              normalizePlaceLookupText(
                  button.dataset
                      .geneoBoardPlaceName
              )
            );
        }

        if (type === 'map')
        {
            return pickerState.choice?.type === 'map'
                && pickerState.choice.name === mapSearch.mapResults[Number(button.dataset.geneoPlaceMapIndex)]?.name;
        }

        return false;
    };

    const updateChoiceUi = () =>
    {
        form
            .querySelectorAll(
                '[data-geneo-place-picker-choice]'
            )
            .forEach(button =>
            {
                const selected =
                    choiceIsSelected(
                        button
                    );

                button.classList.toggle(
                    'selected',
                    selected
                );

                button.setAttribute(
                    'aria-pressed',
                    selected
                        ? 'true'
                        : 'false'
                );

                const check =
                    button.querySelector(
                        '[data-geneo-place-picker-check]'
                    );

                if (check)
                {
                    check.hidden =
                        !selected;
                }
            });

        primaryButton.disabled =
            !pickerState.choice;

        primaryButton.textContent =
            geneographPlacePickerPrimaryLabel(
                pickerState,
                editing
            );

        const choice = pickerState.choice;
        const place = choice?.type === 'project' ? getPlace(choice.placeId) : null;
        const name = choice?.type === 'project' && place ? placePrimaryName(place) || placeDisplayText(place)
            : choice?.name;
        if (selectionSummary)
        {
            selectionSummary.textContent = name
                ? `${geneoText('pickers.selectedPlace')}: ${name}`
                : geneoText('pickers.noPlaceSelected');
            selectionSummary.title = name || '';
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
                    : mapSearch.mapResults.map((result, index) => `<button class="rp-record geneo-place-picker-option" type="button" data-geneo-place-picker-choice="map" data-geneo-place-map-index="${index}" aria-pressed="false" aria-label="${escapeHtml(`${geneoText('pickers.select')} ${result.name}`)}" title="${escapeHtml(result.name)}"><span class="rp-record-icon" aria-hidden="true">${icon.mapPin}</span><span class="rp-record-copy geneo-place-picker-option-copy"><strong>${escapeHtml(result.primary)}</strong><span>${escapeHtml(result.context || result.name)}</span></span><span class="geneo-place-picker-check" data-geneo-place-picker-check aria-hidden="true" hidden>${icon.check}</span></button>`).join('');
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
          */
            pickerState.choice =
                null;

            clearError();
            refreshResults();
            scheduleMapSearch();
        }
    );

    searchInput.addEventListener('keydown', event =>
    {
        if (event.key !== 'ArrowDown') return;
        const first = [...optionsHost.querySelectorAll('[data-geneo-place-picker-choice]')]
            .find(button => button.getClientRects().length);
        if (!first) return;
        event.preventDefault();
        first.focus();
    });

    renderMapResults();
    if (searchInput.value.trim()) scheduleMapSearch();
    requestAnimationFrame(() =>
    {
        optionsHost.querySelector('[data-geneo-place-picker-choice].selected')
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
            closeModal({ force: true });
            if (navigateToProjectModuleCommit(board.projectId, 'Places')) openPlaceModal();
        }
    });

    form.addEventListener(
        'click',
        event =>
        {
            const choiceButton =
                event.target.closest(
                    '[data-geneo-place-picker-choice]'
                );

            if (
                !choiceButton
            || !form.contains(
                choiceButton
            )
            )
            {
                return;
            }

            const choiceType =
                choiceButton.dataset
                    .geneoPlacePickerChoice;

            if (
                choiceType === 'project'
            )
            {
                const place =
                    getPlace(
                        choiceButton.dataset
                            .geneoPlacePickerId
                    );

                if (
                    !place
              || place.projectId
                !== board.projectId
                )
                {
                    pickerState.choice = null;
                    refreshResults();
                    scheduleMapSearch();
                    errorElement.textContent = geneoText('pickers.thisPlaceIsNoLongerAvailable');
                    searchInput.setAttribute('aria-describedby', 'geneoPlacePickerError');
                    return;
                }

                pickerState.choice = {
                    type: 'project',
                    placeId: place.id
                };
            }
            else if (
                choiceType === 'board'
            )
            {
                const name =
                    cleanGeneographPlacePickerName(
                        choiceButton.dataset
                            .geneoBoardPlaceName
                    );

                if (!name) return;

                pickerState.choice = {
                    type: 'board',
                    name
                };
            }
            else if (choiceType === 'map')
            {
                const result = mapSearch.mapResults[Number(choiceButton.dataset.geneoPlaceMapIndex)];
                if (!result) return;
                pickerState.choice = { type: 'map', name: result.name, coordinates: result.coordinates };
            }
            else
            {
                return;
            }

            clearError();

            /*
          * Do not rerender the result buttons after selection.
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

    let nextRef = null;
    let createdPlace = null;
    let staleProjectPlace = false;

    if (
        pickerState.choice?.type
      === 'project'
    )
    {
        const projectPlace =
            getPlace(
                pickerState.choice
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
        pickerState.choice?.type
      === 'board'
    )
    {
        const boardOnlyName =
            cleanGeneographPlacePickerName(
                pickerState.choice.name
            );

        if (boardOnlyName)
        {
            // Renaming a canvas-only place keeps its other details.
            const current = node ? resolveGeneographPlace(node) : null;
            nextRef = { scope: 'board', ...geneoPlaceDetails({ ...(current?.linked ? {} : current?.ref), name: boardOnlyName }) };
        }
    }

    else if (pickerState.choice?.type === 'map')
    {
        const resolvedPlace = resolvePlaceInputValue(
            pickerState.choice.name,
            '',
            '',
            { projectId: board.projectId, coordinates: pickerState.choice.coordinates }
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
            pickerState.choice = null;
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

    requestAnimationFrame(() =>
    {
        main
            .querySelector(
                `[data-geneo-node="${CSS.escape(target.id)}"]`
            )
            ?.focus({ preventScroll: true });
    });

    geneoToast(!editing ? 'placePicker.added'
        : resolveGeneographPlace(target).differences.length ? 'placePicker.linkedKeepsData' : 'placePicker.updated');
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

function openGeneographPlaceModal(
    nodeId = ''
)
{
    const placeModal = { nodeId };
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
