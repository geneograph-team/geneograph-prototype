function renderGenealogyDateField(
    fieldId,
    label,
    dateInput,
    options = {}
)
{
    const defaultDateType =
        options.defaultDateType
        || options.defaultType
        || 'Exact date';

    const initialModel =
        normalizeGenealogyDateInput(
            dateInput
          || emptyGenealogyDate(
              defaultDateType
          ),
            defaultDateType
        );

    const model = initialModel;

    const inputId =
        options.inputId
        || `${fieldId}Date`;

    const typeId =
        options.typeId
        || `${fieldId}DateType`;

    const inputToId =
        options.inputToId
        || `${inputId}To`;

    const placeholder = options.placeholder
        ? options.placeholder
        : (typeof i18nT === 'function' ? i18nT('shared:dates.placeholder', { defaultValue: 'e.g. 14 Feb 1915' }) : 'e.g. 14 Feb 1915');
    const endPlaceholder = typeof i18nT === 'function'
        ? i18nT('shared:dates.placeholderEnd', { defaultValue: 'e.g. 14 Feb 1925' }) : 'e.g. 14 Feb 1925';
    const fromText = typeof i18nT === 'function'
        ? i18nT('shared:dates.from', { defaultValue: 'From' }) : 'From';
    const toText = typeof i18nT === 'function'
        ? i18nT('shared:dates.to', { defaultValue: 'To' }) : 'To';
    const fieldLabel = label;
    const editDetailsLabel = typeof i18nT === 'function'
        ? i18nT('shared:dates.editFieldDetails', { field: fieldLabel, defaultValue: `Edit ${fieldLabel} details` })
        : `Edit ${fieldLabel} details`;
    const julianText = typeof i18nT === 'function'
        ? i18nT('shared:dates.calendars.Julian', { defaultValue: 'Julian' }) : 'Julian';

    const fieldClass =
        options.className
        || '';

    const isBetween =
        model.dateType
          === 'Between';

    const hiddenValue =
        escapeHtml(
            genealogyDateModelJson(
                model
            )
        );

    const startValue =
        formatGenealogyDateStartLabel(
            model
        );

    const endValue =
        formatGenealogyDateEndLabel(
            model
        );

    return `
        <div
          class="
            field
            genealogy-date-field
            ${isBetween ? 'is-between' : ''}
            ${escapeHtml(fieldClass)}
          "
          data-genealogy-date-field="${escapeHtml(
                fieldId
            )}"
          >

          <label for="${escapeHtml(inputId)}">
            ${escapeHtml(label)}
          </label>

          <div class="genealogy-date-controls">
            <div
              class="
                common-select-shell
                genealogy-date-type-shell
              ">

              <select
                class="
                  compact-select
                  common-select
                  genealogy-date-type
                "
                id="${escapeHtml(typeId)}"
                data-genealogy-date-type>

                ${genealogyDateTypeOptions(
                    model.dateType
                )}
              </select>

              <span
                class="common-select-chevron"
                aria-hidden="true">

                ${icon.chevron}
              </span>
            </div>

            <div
              class="genealogy-date-range-shell"
              data-genealogy-date-range-shell>

              <div class="genealogy-date-range-cell">
                <span>${escapeHtml(fromText)}</span>

                <input
                  class="genealogy-date-input"
                  id="${escapeHtml(inputId)}"
                  data-genealogy-date-input
                  data-user-content
                  data-source-value="${escapeHtml(
                        startValue
                    )}"
                  value="${escapeHtml(
                        startValue
                    )}"
                  placeholder="${escapeHtml(
                        placeholder
                    )}">
              </div>

              <div
                class="genealogy-date-range-cell"
                data-genealogy-date-to-cell>

                <span>${escapeHtml(toText)}</span>

                <input
                  class="genealogy-date-input"
                  id="${escapeHtml(inputToId)}"
                  data-genealogy-date-input-to
                  data-user-content
                  data-source-value="${escapeHtml(
                        endValue
                    )}"
                  value="${escapeHtml(
                        endValue
                    )}"
                  placeholder="${escapeHtml(endPlaceholder)}">
              </div>
            </div>

            <button
              class="genealogy-date-details-button"
              type="button"
              data-genealogy-date-details="${escapeHtml(
                    fieldId
                )}"

              aria-label="${escapeHtml(editDetailsLabel)}"
              aria-expanded="false">

              ${icon.calendar}
            </button>
          </div>

          <input
            type="hidden"
            data-genealogy-date-model
            value="${hiddenValue}">

          <div class="genealogy-date-standard-status" data-genealogy-date-status>${model.calendar === 'Julian' ? escapeHtml(julianText) : ''}</div>

          <div class="genealogy-date-validation" data-genealogy-date-validation></div>
        </div>
      `;
}

// The hidden date model is serialized with sorted keys, so re-applying the same
// date in another key order keeps its value and unsaved-change checks stay clean.
function genealogyDateModelJson(value)
{
    return JSON.stringify(value, (key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
        ? Object.fromEntries(Object.keys(entry).sort().map(name => [name, entry[name]])) : entry);
}

function readGenealogyDateModel(fieldRoot)
{
    try
    {
        return JSON.parse(fieldRoot?.querySelector('[data-genealogy-date-model]')?.value || '{}');
    }
    catch
    {
        return emptyGenealogyDate();
    }
}

function setGenealogyDateFieldError(
    fieldRoot,
    message = '',
    parsed = null
)
{
    if (!fieldRoot) return;

    fieldRoot.classList.toggle(
        'has-error',
        Boolean(message)
    );

    const validation =
        fieldRoot.querySelector(
            '[data-genealogy-date-validation]'
        );

    if (validation)
    {
        validation.dataset.endpoint = String(parsed?.endpoint || 1);
        validation.innerHTML = `${escapeHtml(message)}${genealogyDateAmbiguityHtml(parsed)}`;
    }
    for (const [selector, endpoint] of [['[data-genealogy-date-input]', 1], ['[data-genealogy-date-input-to]', 2]])
    {
        const input = fieldRoot.querySelector(selector);
        if (message && endpoint === (parsed?.endpoint || 1)) input?.setAttribute('aria-invalid', 'true');
        else input?.removeAttribute('aria-invalid');
    }
}

// After a rejected save: show and focus the first marked date, whose reason stands
// next to it. Returns false when no visible date is marked.
function revealGenealogyDateError(root)
{
    const field = [...root.querySelectorAll('.genealogy-date-field.has-error')].find(item => item.offsetParent);
    if (!field) return false;
    field.scrollIntoView({ block: 'center' });
    field.querySelector('[aria-invalid="true"]')?.focus({ preventScroll: true });
    return true;
}

// A date the app could not read (such as an imported "FROM spring 1890 TO 1895")
// is kept as recorded while its text is unchanged, so it never blocks saving
// other edits. Typing new text makes it an ordinary date again.
function genealogyDateFieldKeepsUnparsed(model, text, text2 = '')
{
    return model?.state === 'unparsed' && Boolean(cleanGenealogyDateText(model.originalText))
        && cleanGenealogyDateText(text) === cleanGenealogyDateText(model.originalText)
        && !cleanGenealogyDateText(text2);
}

function collectGenealogyDateField(fieldId, options = {})
{
    const root = document.querySelector(`[data-genealogy-date-field="${CSS.escape(fieldId)}"]`);
    if (!root) return emptyGenealogyDate();
    const model = readGenealogyDateModel(root);
    const type = root.querySelector('[data-genealogy-date-type]')?.value || model.dateType || 'Unknown';
    const input = root.querySelector('[data-genealogy-date-input]');
    const inputTo = root.querySelector('[data-genealogy-date-input-to]');
    const text = input ? input.value : '';
    const text2 = inputTo ? inputTo.value : '';
    if (genealogyDateFieldKeepsUnparsed(model, text, text2))
    {
        setGenealogyDateFieldError(root, '');
        return { ...normalizeGenealogyDateInput(model), placeId: cleanDatePlaceId(model.placeId), reason: model.reason || '' };
    }
    const parsed = parseGenealogyDateTextAsType(text, type, {
        calendar: model.calendar,
        date2: type === 'Between' ? text2 : model.date2 || model.date2Label,
        date2Label: type === 'Between' ? text2 : model.date2 || model.date2Label
    });
    if (!parsed.valid)
    {
        setGenealogyDateFieldError(root, parsed.message, parsed);
        return options.allowInvalid ? { ...emptyGenealogyDate(type), invalid: true, message: parsed.message } : null;
    }
    const value = {
        ...parsed.value,
        placeId: cleanDatePlaceId(model.placeId),
        reason: model.reason || ''
    };
    // Reading the field back in another language is not an edit: the same date keeps its recorded wording.
    if (value.state === 'known' && model.originalText && ['dateType', 'calendar', 'date', 'date2'].every(key => (model[key] || '') === (value[key] || '')))
        value.originalText = model.originalText;
    const startId = fieldId === 'addPersonDeath' ? 'addPersonBirth'
        : /To(?:Date)?$/.test(fieldId) ? fieldId.replace(/To(Date)?$/, 'From$1')
            : /EndDate$/.test(fieldId) ? fieldId.replace(/EndDate$/, 'StartDate') : '';
    const startRoot = startId ? document.querySelector(`[data-genealogy-date-field="${CSS.escape(startId)}"]`) : null;
    if (startRoot)
    {
        const start = parseGenealogyDateTextAsType(startRoot.querySelector('[data-genealogy-date-input]')?.value,
            startRoot.querySelector('[data-genealogy-date-type]')?.value, { calendar: readGenealogyDateModel(startRoot).calendar,
                date2: startRoot.querySelector('[data-genealogy-date-input-to]')?.value });
        if (start.valid && genealogyDateDefinitelyAfter(start.value, value))
        {
            const msg = typeof i18nT === 'function'
                ? i18nT(/Death/.test(fieldId) ? 'shared:dates.deathBeforeBirth' : 'shared:dates.endBeforeStart', {
                    defaultValue: /Death/.test(fieldId) ? 'The death date is earlier than the birth date.' : 'The end date is earlier than the start date.'
                })
                : (/Death/.test(fieldId) ? 'The death date is earlier than the birth date.' : 'The end date is earlier than the start date.');
            setGenealogyDateFieldError(root, msg);
            return null;
        }
    }
    applyGenealogyDateToField(fieldId, value, { silent: true });
    return value;
}

function applyGenealogyDateToField(fieldId, dateInput, options = {})
{
    const root = document.querySelector(`[data-genealogy-date-field="${CSS.escape(fieldId)}"]`);
    if (!root) return;
    const value = normalizeGenealogyDateInput(dateInput);
    const input = root.querySelector('[data-genealogy-date-input]');
    const inputTo = root.querySelector('[data-genealogy-date-input-to]');
    const type = root.querySelector('[data-genealogy-date-type]');
    const model = root.querySelector('[data-genealogy-date-model]');
    const status = root.querySelector('[data-genealogy-date-status]');
    const rangeShell = root.querySelector('[data-genealogy-date-range-shell]');
    if (type) type.value = value.dateType;
    if (input)
    {
        const source = formatGenealogyDateStartLabel(value);
        input.dataset.sourceValue = source;
        input.value = source;
    }
    if (inputTo)
    {
        const source = value.dateType === 'Between' ? formatGenealogyDateEndLabel(value) : '';
        inputTo.dataset.sourceValue = source;
        inputTo.value = source;
    }
    if (rangeShell) rangeShell.classList.toggle('is-between', value.dateType === 'Between');
    const controls = root.querySelector('.genealogy-date-controls');
    root.classList.toggle('is-between', value.dateType === 'Between');
    if (controls) controls.classList.toggle('is-between', value.dateType === 'Between');
    if (model) model.value = genealogyDateModelJson(value);
    if (status)
    {
        status.textContent =
            value.calendar === 'Julian'
                ? (typeof i18nT === 'function' ? i18nT('shared:dates.calendars.Julian', { defaultValue: 'Julian' }) : 'Julian')
                : '';
    }
    if (!options.keepError) setGenealogyDateFieldError(root, '');
    if (!options.silent) root.dispatchEvent(new Event('genealogy-date-committed', { bubbles: true }));
}


function setPlaceAddressDisclosureState(
    field,
    expanded,
    {
        clear = false,
        focus = false
    } = {}
)
{
    const disclosure =
        field?.querySelector(
            '[data-place-address-disclosure]'
        );

    const toggle =
        disclosure?.querySelector(
            '[data-place-address-toggle]'
        );

    const toggleLabel =
        disclosure?.querySelector(
            '[data-place-address-toggle-label]'
        );

    const addressFields =
        disclosure?.querySelector(
            '[data-place-address-fields]'
        );

    const addressInput =
        disclosure?.querySelector(
            '[data-place-address]'
        );

    if (
        !disclosure
        || !toggle
        || !addressFields
    )
    {
        return;
    }

    const isExpanded =
        Boolean(expanded);

    if (
        clear
        && addressInput
    )
    {
        addressInput.value = '';
        addressInput.dataset.sourceValue = '';

        addressInput.dispatchEvent(
            new Event(
                'input',
                {
                    bubbles: true
                }
            )
        );

        addressInput.dispatchEvent(
            new Event(
                'change',
                {
                    bubbles: true
                }
            )
        );
    }

    disclosure.classList.toggle(
        'has-address',
        isExpanded
    );

    toggle.classList.toggle(
        'is-remove',
        isExpanded
    );

    toggle.setAttribute(
        'aria-expanded',
        isExpanded
            ? 'true'
            : 'false'
    );

    addressFields.hidden =
        !isExpanded;

    if (toggleLabel)
    {
        toggleLabel.textContent =
            i18nT(
                isExpanded
                    ? 'people:facts.removeAddress'
                    : 'people:facts.addAddress'
            );
    }

    if (
        isExpanded
        && focus
        && addressInput
    )
    {
        requestAnimationFrame(
            () =>
            {
                addressInput.focus({
                    preventScroll: true
                });
            }
        );
    }
}

async function searchSharedPlaceMapResults(query, signal)
{
    // Superseded autocomplete requests are expected, not UI failures.
    // Every caller ignores results once its AbortSignal is cancelled.
    if (signal?.aborted) return [];
    try
    {
        const results = await geneographGeocoder.search(query, signal, 5);
        return signal?.aborted ? [] : results;
    }
    catch (error)
    {
        if (signal?.aborted) return [];
        throw error;
    }
}

function placeSuggestionPeopleCounts(projectId)
{
    return placeAssociationIndex(projectId).counts;
}

function placeComboboxMatchScore(place, q)
{
    const nq = normalizePlaceLookupText(q);
    if (!nq) return 1;
    const candidates = [place.name, placeLocalizedDisplayText(place), placePrimaryName(place), placeSecondaryName(place), placeCountry(place), ...placeAlternativeNames(place)];
    for (const c of candidates)
    {
        if (!c) continue;
        const nc = normalizePlaceLookupText(c);
        if (nc.startsWith(nq)) return 3;
        if (nc.includes(nq)) return 2;
    }
    return 0;
}

function placeComboboxBuildOptions(combo, query)
{
    const { projectId } = combo;
    const pool = projectId
        ? (sampleData.places || []).filter(p => p.projectId === projectId)
        : [];
    const trimmed = (query || '').trim();
    const matches = pool.map(p => ({ place: p, score: placeComboboxMatchScore(p, trimmed) }))
        .filter(x => x.score > 0);
    const counts = matches.length > 1 ? placeSuggestionPeopleCounts(projectId) : null;
    const scored = matches
        .sort((a, b) => (b.score - a.score) || ((counts.get(b.place.id) || 0) - (counts.get(a.place.id) || 0))
            || a.place.name.localeCompare(b.place.name))
        .slice(0, 8)
        .map(x => ({ type: 'place', place: x.place }));
    const opts = scored;
    if (trimmed.length >= PLACE_EDITOR_GEOCODER_MIN_LENGTH && combo.mapQuery === trimmed)
    {
        combo.mapResults.forEach(result => opts.push({ type: 'map', result }));
    }
    if (trimmed)
    {
        if (!pool.some(p => placeTextMatches(p, trimmed))) opts.push({ type: 'create', text: trimmed });
    }
    return opts;
}

function placeComboboxRenderList(combo)
{
    const { field, input, list } = combo;
    if (!combo.currentOptions.length)
    {
        list.hidden = true;
        list.innerHTML = '';
        input.setAttribute('aria-expanded', 'false');
        return;
    }
    let previousGroup = '';
    const mapStatus = combo.mapState === 'loading'
        ? `<div class="place-combobox-status">${escapeHtml(i18nT('shared:placeCombobox.searchingMap', { defaultValue: 'Searching map results...' }))}</div>`
        : combo.mapState === 'empty'
            ? `<div class="place-combobox-status">${escapeHtml(i18nT('shared:placeCombobox.noMatchingMap', { defaultValue: 'No matching map results. You can still use the entered text.' }))}</div>`
            : combo.mapState === 'unavailable'
                ? `<div class="place-combobox-status">${escapeHtml(i18nT('shared:placeCombobox.mapUnavailable'))} <button type="button" data-place-map-retry>${escapeHtml(i18nT('shared:placeCombobox.retry', { defaultValue: 'Retry' }))}</button></div>`
                : '';
    const groupLabels = {
        place: i18nT('shared:placeCombobox.projectPlaces', { defaultValue: 'Project places' }),
        map: i18nT('shared:placeCombobox.mapResults', { defaultValue: 'Map results' }),
        create: i18nT('shared:placeCombobox.useEnteredText', { defaultValue: 'Use entered text' })
    };
    list.innerHTML = combo.currentOptions.map((opt, i) =>
    {
        const active = i === combo.activeIndex ? ' active' : '';
        const group = groupLabels[opt.type] || groupLabels.create;
        const heading = group === previousGroup ? '' : `<div class="place-combobox-group" role="presentation">${escapeHtml(group)}</div>`;
        previousGroup = group;
        if (opt.type === 'create')
        {
            const createLabel = field.dataset.placeCreateLabel
                || i18nT('shared:placeCombobox.createFromEnteredText', { defaultValue: 'Create place from entered text' });
            return `${mapStatus ? `<div class="place-combobox-group" role="presentation">${escapeHtml(groupLabels.map)}</div>${mapStatus}` : ''}${heading}<div class="place-combobox-option${active}" id="${list.id}Option${i}" role="option" aria-selected="${i === combo.activeIndex}" data-place-opt="${i}" data-place-create="1"><div class="place-combobox-copy"><strong>${escapeHtml(createLabel)}</strong><span data-user-content>${escapeHtml(opt.text)}</span></div></div>`;
        }
        if (opt.type === 'map')
        {
            const result = opt.result;
            return `${heading}<div class="place-combobox-option${active}" id="${list.id}Option${i}" role="option" aria-selected="${i === combo.activeIndex}" data-place-opt="${i}"><div class="place-combobox-copy"><strong data-user-content>${escapeHtml(result.primary)}</strong><span data-user-content>${escapeHtml(result.context || result.name)}</span></div></div>`;
        }
        const p = opt.place;
        const lines = placePickerLines(p);
        const primary = lines.name || i18nT('shared:placeCombobox.fallbackPlace', { defaultValue: 'Place' });
        const secondary = lines.context;
        return `${heading}<div class="place-combobox-option${active}" id="${list.id}Option${i}" role="option" aria-selected="${i === combo.activeIndex}" data-place-opt="${i}" data-place-id="${escapeHtml(p.id)}">
      <div class="place-combobox-copy"><strong data-user-content>${escapeHtml(primary)}</strong>${secondary ? `<span data-user-content>${escapeHtml(secondary)}</span>` : ''}</div>
    </div>`;
    }).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', combo.activeIndex >= 0 ? `${list.id}Option${combo.activeIndex}` : '');
}

function placeComboboxRefresh(combo)
{
    const { input } = combo;
    const update = () =>
    {
        const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed();
        combo.currentOptions = trace ? appPerf.measure(trace, 'query', () => placeComboboxBuildOptions(combo, input.value)) : placeComboboxBuildOptions(combo, input.value);
        combo.activeIndex = combo.currentOptions.length ? 0 : -1;
        if (trace)
        {
            appPerf.count(trace, 'recordsRendered', combo.currentOptions.length);
            appPerf.measure(trace, 'dom', () => placeComboboxRenderList(combo));
        }
        else placeComboboxRenderList(combo);
    };
    if (typeof appPerf !== 'undefined' && appPerf.enabled(state.activeModule) && !appPerf.currentDetailed())
        appPerf.run(state.activeModule, 'query', update);
    else update();
}

function placeComboboxScheduleMapSearch(combo, query, immediate = false)
{
    const { field, input, projectId } = combo;
    clearTimeout(combo.searchTimer);
    combo.searchTimer = null;
    combo.searchController?.abort();
    combo.searchController = null;
    const trimmed = query.trim();
    if (trimmed && findExactPlaceMatch(trimmed, projectId))
    {
        combo.mapState = 'idle'; combo.mapResults = []; combo.mapQuery = '';
        placeComboboxRefresh(combo);
        return;
    }
    if (trimmed.length < PLACE_EDITOR_GEOCODER_MIN_LENGTH)
    {
        combo.mapState = 'idle'; combo.mapResults = []; combo.mapQuery = '';
        placeComboboxRefresh(combo);
        return;
    }
    if (!immediate && combo.mapQuery === trimmed && ['ready', 'empty'].includes(combo.mapState)) return;
    combo.mapQuery = trimmed;
    combo.mapResults = [];
    combo.mapState = 'loading';
    placeComboboxRefresh(combo);
    combo.searchTimer = setTimeout(() =>
    {
        combo.searchTimer = null;
        const controller = new AbortController();
        combo.searchController = controller;
        // Timer callbacks are fire-and-forget. Always observe their
        // terminal promise, including unexpected rendering errors.
        const run = async () =>
        {
            try
            {
                const results = await searchSharedPlaceMapResults(trimmed, controller.signal);
                if (controller.signal.aborted || input.value.trim() !== trimmed || !field.isConnected) return;
                combo.mapResults = results;
                combo.mapState = results.length ? 'ready' : 'empty';
            }
            catch
            {
                if (controller.signal.aborted || input.value.trim() !== trimmed || !field.isConnected) return;
                combo.mapState = 'unavailable';
            }
            finally
            {
                if (combo.searchController === controller) combo.searchController = null;
            }
            if (document.activeElement === input) placeComboboxRefresh(combo);
        };
        run().catch(error =>
        {
            if (!controller.signal.aborted)
            {
                console.warn('GeneoGraph place combobox update failed:', error);
            }
        });
    }, immediate ? 0 : PLACE_EDITOR_GEOCODER_DEBOUNCE_MS);
}

function placeComboboxClose(combo)
{
    const { input, list } = combo;
    clearTimeout(combo.searchTimer);
    combo.searchTimer = null;
    combo.searchController?.abort();
    combo.searchController = null;
    list.hidden = true;
    list.innerHTML = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    combo.activeIndex = -1;
    combo.currentOptions = [];
}

function placeComboboxChooseOption(combo, opt)
{
    const { input } = combo;
    if (!opt) return;
    clearTimeout(combo.searchTimer);
    combo.searchTimer = null;
    combo.searchController?.abort();
    combo.searchController = null;
    combo.mapState = 'idle';
    if (opt.type === 'place')
    {
        const source = placeDisplayText(opt.place) || opt.place.name || '';
        input.dataset.sourceValue = source;
        input.value = placeLocalizedDisplayText(opt.place) || source;
        input.dataset.placeId = opt.place.id;
        delete input.dataset.placeCoordinates;
    }
    else if (opt.type === 'map')
    {
        // Geocoder names are external authored values: never translated.
        input.dataset.sourceValue = opt.result.name;
        input.value = opt.result.name;
        input.dataset.placeId = '';
        input.dataset.placeCoordinates = JSON.stringify(opt.result.coordinates);
    }
    else
    {
    // create: keep typed text; clear selection so save-time creates the record
        input.dataset.placeId = '';
        delete input.dataset.placeCoordinates;
    }
    combo.choosingOption = true;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    combo.choosingOption = false;
    placeComboboxClose(combo);
}

function bindPlaceAddressDisclosure(field)
{
    const addressToggle =
        field.querySelector(
            '[data-place-address-toggle]'
        );

    const addressFields =
        field.querySelector(
            '[data-place-address-fields]'
        );

    if (
        addressToggle
      && addressFields
    )
    {
        setPlaceAddressDisclosureState(
            field,
            !addressFields.hidden
        );

        addressToggle.addEventListener(
            'click',
            () =>
            {
                const expanded =
                    addressToggle.getAttribute(
                        'aria-expanded'
                    ) === 'true';

                setPlaceAddressDisclosureState(
                    field,
                    !expanded,
                    {
                        clear: expanded,
                        focus: !expanded
                    }
                );
            }
        );
    }
}

// One place combobox: per-field search state lives in the combo object.
function bindPlaceCombobox(field)
{
    if (field.dataset.placeBound) return;

    field.dataset.placeBound = 'true';

    bindPlaceAddressDisclosure(field);

    const input =
        field.querySelector(
            '[data-place-input]'
        );

    const list =
        field.querySelector(
            '.place-combobox-list'
        );

    if (!input || !list) return;

    const projectId = String(input.dataset.placeProjectId || currentProjectId() || '').trim();
    input.dataset.placeProjectId = projectId;
    const combo = { field, input, list, projectId, activeIndex: -1, currentOptions: [], openBeforePointer: null,
        mapResults: [], mapQuery: '', mapState: 'idle', searchTimer: null, searchController: null,
        choosingOption: false };

    input.addEventListener('focus', () => { placeComboboxRefresh(combo); placeComboboxScheduleMapSearch(combo, input.value); });
    input.addEventListener('pointerdown', () =>
    {
        combo.openBeforePointer = !list.hidden;
    });
    input.addEventListener('click', () =>
    {
        const wasOpen = combo.openBeforePointer;
        combo.openBeforePointer = null;
        if (wasOpen === true) placeComboboxClose(combo);
        else if (list.hidden) placeComboboxRefresh(combo);
    });
    input.addEventListener('input', () =>
    {
        // if typed text no longer matches selected place display, clear selection
        if (input.dataset.placeId && !placeTextMatches(getPlace(input.dataset.placeId), input.value))
        {
            input.dataset.placeId = '';
        }
        if (input.dataset.placeCoordinates && normalizePlaceLookupText(input.value) !== normalizePlaceLookupText(input.dataset.sourceValue || '')) delete input.dataset.placeCoordinates;
        if (!combo.choosingOption) placeComboboxScheduleMapSearch(combo, input.value);
        placeComboboxRefresh(combo);
    });
    input.addEventListener('keydown', event =>
    {
        if (list.hidden && (event.key === 'ArrowDown' || event.key === 'ArrowUp'))
        {
            placeComboboxRefresh(combo);
            event.preventDefault();
            return;
        }
        if (event.key === 'ArrowDown')
        {
            event.preventDefault();
            if (!combo.currentOptions.length) return;
            combo.activeIndex = (combo.activeIndex + 1) % combo.currentOptions.length;
            placeComboboxRenderList(combo);
        }
        else if (event.key === 'ArrowUp')
        {
            event.preventDefault();
            if (!combo.currentOptions.length) return;
            combo.activeIndex = (combo.activeIndex - 1 + combo.currentOptions.length) % combo.currentOptions.length;
            placeComboboxRenderList(combo);
        }
        else if (event.key === 'Enter')
        {
            if (!list.hidden && combo.activeIndex >= 0)
            {
                event.preventDefault();
                placeComboboxChooseOption(combo, combo.currentOptions[combo.activeIndex]);
            }
        }
        else if (event.key === 'Escape')
        {
            if (!list.hidden)
            {
                event.preventDefault();
                placeComboboxClose(combo);
            }
        }
    });
    input.addEventListener('blur', () =>
    {
        setTimeout(() => placeComboboxClose(combo), 120);
    });
    list.addEventListener('pointerdown', event =>
    {
        if (event.target.closest('[data-place-map-retry]'))
        {
            event.preventDefault();
            placeComboboxScheduleMapSearch(combo, input.value, true);
            return;
        }
        const opt = event.target.closest('[data-place-opt]');
        if (!opt) return;
        event.preventDefault();
        const idx = Number(opt.dataset.placeOpt);
        placeComboboxChooseOption(combo, combo.currentOptions[idx]);
    });
    list.addEventListener('click', event =>
    {
        if (event.detail === 0 && event.target.closest('[data-place-map-retry]')) placeComboboxScheduleMapSearch(combo, input.value, true);
    });
}

function bindPlaceComboboxes(root = document)
{
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('[data-place-combobox]').forEach(bindPlaceCombobox);
}

function normalizeGenealogyDateStartControl(
    field
)
{
    const model =
        readGenealogyDateModel(field);

    const input =
        field.querySelector(
            '[data-genealogy-date-input]'
        );

    const inputTo =
        field.querySelector(
            '[data-genealogy-date-input-to]'
        );

    if (!input)
    {
        return;
    }

    /*
      * Use the previous model type. When the change event
      * runs, the select already contains the new type.
      */
    const previousType =
        normalizeGenealogyDateType(
            model.dateType
        );

    const text =
        input.value;

    const text2 =
        inputTo ? inputTo.value : '';

    const parsed =
        parseGenealogyDateTextAsType(
            text,
            previousType,
            {
                calendar:
              model.calendar
              || 'Gregorian',

                date2:
              previousType === 'Between'
                  ? text2
                  : model.date2
                  || model.date2Label
                  || '',

                date2Label:
              previousType === 'Between'
                  ? text2
                  : model.date2
                  || model.date2Label
                  || ''
            }
        );

    /*
      * Preserve genuinely invalid user input so validation
      * can report it instead of silently replacing it.
      */
    if (!parsed.valid)
    {
        return;
    }

    const source =
        formatGenealogyDateStartLabel(
            parsed.value
        );

    input.dataset.sourceValue =
        source;

    input.value =
        source;
}

function bindGenealogyDateFields(root = document)
{
    root.querySelectorAll('[data-genealogy-date-details]').forEach(button =>
    {
        if (button.dataset.dateBound) return;
        button.dataset.dateBound = 'true';
        button.addEventListener('click', event =>
        {
            event.preventDefault();
            event.stopPropagation();
            openGenealogyDateEditor(button, button.dataset.genealogyDateDetails);
        });
    });
    root.querySelectorAll('[data-genealogy-date-field]').forEach(field =>
    {
        if (!field.dataset.partialDateBound)
        {
            field.dataset.partialDateBound = 'true';
            field.addEventListener('click', event =>
            {
                const resolve = event.target.closest('[data-date-resolve]');
                if (!resolve) return;
                const input = field.querySelector(resolve.closest('[data-genealogy-date-validation]')?.dataset.endpoint === '2'
                    ? '[data-genealogy-date-input-to]' : '[data-genealogy-date-input]');
                input.value = genealogyDatePartText(resolve.dataset.dateResolve, resolve.dataset.number);
                input.dataset.sourceValue = input.value;
                clearError(); input.dispatchEvent(new Event('change', { bubbles: true })); input.focus();
            });
        }
        const type = field.querySelector('[data-genealogy-date-type]');
        const input = field.querySelector('[data-genealogy-date-input]');
        const inputTo = field.querySelector('[data-genealogy-date-input-to]');
        const clearError = () => setGenealogyDateFieldError(field, '');
        const resolveDateInput = active =>
        {
            const calculation = calculateGenealogyYear(active.value);
            if (calculation?.valid)
            {
                active.value = String(calculation.year);
                active.dataset.sourceValue = active.value;
            }
            if (genealogyDateFieldKeepsUnparsed(readGenealogyDateModel(field), input?.value, inputTo?.value))
            {
                clearError();
                return;
            }
            const parsed = parseGenealogyDateTextAsType(input?.value, type?.value,
                { calendar: readGenealogyDateModel(field).calendar, date2: inputTo?.value });
            if (!parsed.valid)
            {
                setGenealogyDateFieldError(field, parsed.message, parsed);
                return;
            }
            clearError();
            // A typed word such as "about" sets the date type, so the two never disagree.
            if (type && parsed.value.state === 'known' && parsed.value.dateType !== normalizeGenealogyDateType(type.value))
                applyGenealogyDateToField(field.dataset.genealogyDateField,
                    { ...readGenealogyDateModel(field), ...parsed.value });
        };
        const bindDateCommit = active =>
        {
            active.addEventListener('blur', () => resolveDateInput(active));
            active.addEventListener('keydown', event =>
            {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                resolveDateInput(active);
            });
        };
        if (type && !type.dataset.dateBound)
        {
            type.dataset.dateBound = 'true';
            type.addEventListener('change', () =>
            {
                normalizeGenealogyDateStartControl(
                    field
                );

                const currentModel =
                    readGenealogyDateModel(field);
                const selectedType = normalizeGenealogyDateType(type.value);
                field.classList.toggle('is-between', selectedType === 'Between');
                const model = field.querySelector('[data-genealogy-date-model]');
                if (model) model.value = genealogyDateModelJson({ ...currentModel, dateType: selectedType });
                clearError();
            });
        }
        if (input && !input.dataset.dateBound)
        {
            input.dataset.dateBound = 'true';
            input.addEventListener('input', clearError);
            bindDateCommit(input);
        }
        if (inputTo && !inputTo.dataset.dateBound)
        {
            inputTo.dataset.dateBound = 'true';
            inputTo.addEventListener('input', clearError);
            bindDateCommit(inputTo);
        }
    });
}

