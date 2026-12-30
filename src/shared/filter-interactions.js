function bindSharedFilterFields(
    root,
    {
        schema,
        values,
        prefix,
        onChange =
            () =>
            {}
    }
)
{
    const container =
        [
            ...root.querySelectorAll(
                '[data-shared-filter-root]'
            )
        ].find(element =>
            element.dataset
                .sharedFilterRoot
            === prefix
        );

    if (!container)
    {
        return null;
    }

    const currentValues =
        cloneSharedFilterValues(
            schema,
            values
        );

    const comboboxBindings = [];
    const yearRangeBindings = [];

    const getValues =
        () =>
            cloneSharedFilterValues(
                schema,
                currentValues
            );

    const syncPills = () => container.querySelectorAll('[data-shared-filter-pills]').forEach(group =>
    {
        const selected = currentValues[group.dataset.sharedFilterPills] || [];
        group.querySelectorAll('[data-shared-filter-pill]').forEach(button =>
            button.setAttribute('aria-pressed', String(selected.includes(button.dataset.sharedFilterPill))));
    });

    // A field with `requires` stays disabled until that field has a value. Once enabled,
    // an empty value takes the field's enabledDefault (Relation turns on Ancestors and Descendants).
    const syncRequirements = () =>
    {
        schema.filter(definition => definition.requires).forEach(definition =>
        {
            const required = sharedFilterDefinitionByKey(schema, definition.requires);
            const enabled = sharedFilterValueIsActive(required, currentValues[definition.requires]);
            if (enabled && definition.enabledDefault && !currentValues[definition.key]?.length)
                currentValues[definition.key] = [...definition.enabledDefault];
            const field = container.querySelector(`[data-shared-filter-field="${definition.key}"]`);
            if (!field) return;
            field.classList.toggle('is-disabled', !enabled);
            field.querySelectorAll('button, select, input').forEach(control => { control.disabled = !enabled; });
            const hint = field.querySelector('[data-shared-filter-requires-hint]');
            if (hint) hint.hidden = enabled;
        });
        syncPills();
    };

    const notifyChange = () =>
    {
        syncRequirements();
        const nextValues =
            getValues();

        onChange(nextValues);

        container.dispatchEvent(
            new CustomEvent(
                'shared-filter-change',
                {
                    bubbles:
                true,

                    detail:
                nextValues
                }
            )
        );
    };

    const closeOtherComboboxes =
        activeBinding =>
        {
            comboboxBindings
                .filter(binding =>
                    binding !== activeBinding
                )
                .forEach(binding =>
                    binding.close()
                );
        };

    schema.forEach(definition =>
    {
        const yearRangeRoot =
            container.querySelector(
                `[data-shared-filter-year-range="${
                    definition.key
                }"]`
            );

        if (yearRangeRoot)
        {
            const controls =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-controls]'
                );

            const modeSelect =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-mode]'
                );

            const fromShell =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-from-shell]'
                );

            const fromLabel =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-from-label]'
                );

            const fromInput =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-from]'
                );

            const toShell =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-to-shell]'
                );

            const toInput =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-to]'
                );

            const errorRoot =
                yearRangeRoot.querySelector(
                    '[data-shared-filter-year-error]'
                );

            if (
                !controls
          || !modeSelect
          || !fromShell
          || !fromInput
          || !toShell
          || !toInput
          || !errorRoot
            )
            {
                return;
            }

            const updatePresentation =
                () =>
                {
                    const range =
                        normalizeSharedFilterYearRange(
                            currentValues[
                                definition.key
                            ]
                        );

                    const isBetween =
                        range.mode === 'between';
                    const needsYear = sharedFilterYearModeNeedsYear(range.mode);

                    controls.classList.toggle(
                        'is-empty',
                        !needsYear
                    );

                    controls.classList.toggle(
                        'is-between',
                        isBetween
                    );

                    fromShell.hidden =
                        !needsYear;

                    toShell.hidden =
                        !isBetween;

                    if (fromLabel)
                    {
                        fromLabel.textContent =
                            sharedFilterText(isBetween ? 'yearFrom' : 'year');
                    }

                    fromInput.placeholder =
                        sharedFilterText(isBetween ? 'from' : 'year');

                    toInput.placeholder =
                        sharedFilterText('to');

                    const fromYear =
                        sharedFilterYearNumber(
                            range.from
                        );

                    const toYear =
                        sharedFilterYearNumber(
                            range.to
                        );

                    const orderInvalid =
                        isBetween
              && fromYear != null
              && toYear != null
              && fromYear > toYear;

                    const error =
                        sharedFilterYearRangeError(
                            range
                        );

                    errorRoot.hidden =
                        !error;

                    errorRoot.textContent =
                        error;

                    if (
                        needsYear
              && fromYear == null
                    )
                    {
                        fromInput.setAttribute(
                            'aria-invalid',
                            'true'
                        );
                    }
                    else
                    {
                        fromInput.removeAttribute(
                            'aria-invalid'
                        );
                    }

                    if (
                        isBetween
              && (
                  toYear == null
                || orderInvalid
              )
                    )
                    {
                        toInput.setAttribute(
                            'aria-invalid',
                            'true'
                        );
                    }
                    else
                    {
                        toInput.removeAttribute(
                            'aria-invalid'
                        );
                    }
                };

            const sync =
                () =>
                {
                    const range =
                        normalizeSharedFilterYearRange(
                            currentValues[
                                definition.key
                            ]
                        );

                    currentValues[
                        definition.key
                    ] = range;

                    modeSelect.value =
                        range.mode;

                    fromInput.value =
                        range.from;

                    toInput.value =
                        range.to;

                    updatePresentation();
                };

            modeSelect.addEventListener(
                'change',
                () =>
                {
                    const range =
                        normalizeSharedFilterYearRange(
                            currentValues[
                                definition.key
                            ]
                        );

                    range.mode =
                        modeSelect.value;

                    if (!sharedFilterYearModeNeedsYear(range.mode))
                    {
                        range.from = '';
                        range.to = '';
                    }
                    else if (
                        range.mode !== 'between'
                    )
                    {
                        range.to = '';
                    }

                    currentValues[
                        definition.key
                    ] = range;

                    sync();
                    notifyChange();

                    if (sharedFilterYearModeNeedsYear(range.mode))
                    {
                        requestAnimationFrame(
                            () =>
                            {
                                fromInput.focus({
                                    preventScroll:
                      true
                                });
                            }
                        );
                    }
                }
            );

            const bindYearInput =
                (
                    input,
                    property
                ) =>
                {
                    input.addEventListener(
                        'input',
                        () =>
                        {
                            const sanitized =
                                input.value
                                    .replace(/\D/g, '')
                                    .slice(0, 4);

                            if (
                                input.value !== sanitized
                            )
                            {
                                input.value =
                                    sanitized;
                            }

                            const range =
                                normalizeSharedFilterYearRange(
                                    currentValues[
                                        definition.key
                                    ]
                                );

                            range[property] =
                                sanitized;

                            currentValues[
                                definition.key
                            ] = range;

                            updatePresentation();
                            notifyChange();
                        }
                    );
                };

            bindYearInput(
                fromInput,
                'from'
            );

            bindYearInput(
                toInput,
                'to'
            );

            yearRangeBindings.push({
                definition,
                sync
            });

            sync();
            return;
        }
        const select =
            container.querySelector(
                `[data-shared-filter-select="${
                    definition.key
                }"]`
            );

        if (select)
        {
            select.addEventListener(
                'change',
                () =>
                {
                    currentValues[
                        definition.key
                    ] =
                        select.value;

                    notifyChange();
                }
            );

            return;
        }

        const textInput = container.querySelector(`[data-shared-filter-text="${definition.key}"]`);
        if (textInput)
        {
            textInput.addEventListener('input', () =>
            {
                currentValues[definition.key] = textInput.value;
                notifyChange();
            });
            return;
        }

        const pillGroup = container.querySelector(`[data-shared-filter-pills="${definition.key}"]`);
        if (pillGroup)
        {
            pillGroup.addEventListener('click', event =>
            {
                const button = event.target.closest('[data-shared-filter-pill]');
                if (!button || button.disabled) return;
                const value = button.dataset.sharedFilterPill;
                const selected = currentValues[definition.key] || [];
                if (!selected.includes(value)) currentValues[definition.key] = [...selected, value];
                else if (selected.length > (definition.minSelected || 0))
                    currentValues[definition.key] = selected.filter(item => item !== value);
                else return;
                notifyChange();
            });
            return;
        }

        const booleanInput =
            container.querySelector(
                `[data-shared-filter-boolean="${
                    definition.key
                }"]`
            );

        if (booleanInput)
        {
            booleanInput.addEventListener(
                'change',
                () =>
                {
                    currentValues[
                        definition.key
                    ] =
                        Boolean(
                            booleanInput.checked
                        );

                    notifyChange();
                }
            );

            return;
        }

        const combobox =
            container.querySelector(
                `[data-shared-filter-combobox="${
                    definition.key
                }"]`
            );

        if (!combobox)
        {
            return;
        }

        const input =
            combobox.querySelector(
                '[data-shared-filter-input]'
            );

        const toggle =
            combobox.querySelector(
                '[data-shared-filter-toggle]'
            );

        const listbox =
            combobox.querySelector(
                '[data-shared-filter-listbox]'
            );

        const selectedRoot =
            combobox.querySelector(
                '[data-shared-filter-selected]'
            );

        const status =
            combobox.querySelector(
                '[data-shared-filter-status]'
            );

        if (
            !input
          || (!toggle && !definition.searchOnly)
          || !listbox
          || !selectedRoot
        )
        {
            return;
        }

        const inlineChips = !definition.renderSelectedIdentity;
        const compact = definition.multiple && definition.searchOnly;
        if (compact) combobox.classList.add('is-compact');
        const emptyPlaceholder = input.placeholder;
        const removeValue = value =>
        {
            currentValues[definition.key] = definition.multiple
                ? selectedValues().filter(item => item !== value)
                : definition.defaultValue ?? '';
            renderSelected();
            if (compact && !query && !selectedValues().length) close();
            else renderOptions();
            notifyChange();
        };

        let query = '';
        let activeIndex = -1;
        let visibleOptions = [];
        let openBeforePointer = null;

        const optionId =
            index =>
                `${
                    listbox.id
                }-option-${
                    index
                }`;

        const selectedValues = () =>
        {
            const value =
                currentValues[
                    definition.key
                ];

            if (definition.multiple)
            {
                return Array.isArray(value)
                    ? value
                    : [];
            }

            return value == null
            || value === ''
                ? []
                : [
                    String(value)
                ];
        };

        const renderSelected = () =>
        {
            const valuesToRender =
                selectedValues();

            selectedRoot.hidden =
                valuesToRender.length === 0;
            // Chips inside the box stand in for the placeholder.
            if (inlineChips) input.placeholder = !compact && valuesToRender.length ? '' : emptyPlaceholder;

            const options =
                valuesToRender.length
                    ? sharedFilterOptions(
                        definition
                    )
                    : [];

            selectedRoot.innerHTML =
                (compact ? valuesToRender.slice(0, 1) : valuesToRender).map(value =>
                {
                    const option =
                        options.find(item =>
                            item.value === String(value)
                        );
                    const localizable =
                        sharedFilterOptionIsLocalizable(
                            definition,
                            option
                        );
                    const label =
                        sharedFilterOptionDisplayLabel(
                            definition,
                            option,
                            value
                        );

                    return `
                <span
                  class="shared-filter-token">

                  <span
                    class="
                      shared-filter-token-label
                    "
                    title="${escapeHtml(label)}"
                    ${localizable ? '' : 'data-user-content'}>
                    ${definition.renderSelectedIdentity ? definition.renderSelectedIdentity(value, label) : escapeHtml(label)}
                  </span>

                  <button
                    class="
                      shared-filter-token-remove
                    "
                    type="button"
                    data-shared-filter-remove="${
                        escapeHtml(value)
                    }"

                    aria-label="${
                        escapeHtml(
                            sharedFilterRemoveValueLabel(
                                label
                            )
                        )
                    }">

                    ${icon.close}
                  </button>
                </span>
              `;
                }).join('');
            if (compact && valuesToRender.length > 1)
                selectedRoot.insertAdjacentHTML('beforeend', '<strong>+' + (valuesToRender.length - 1) + '</strong>');
        };

        const positionListbox = () =>
        {
            const inputShell =
                combobox.querySelector(
                    '.shared-filter-combobox-input'
                )
            || input;

            const rect =
                inputShell
                    .getBoundingClientRect();

            const margin = 12;
            const gap = 5;
            const preferredHeight = 320;

            const spaceBelow =
                window.innerHeight
            - rect.bottom
            - margin
            - gap;

            const spaceAbove =
                rect.top
            - margin
            - gap;

            const openAbove =
                spaceBelow < preferredHeight
            && spaceAbove > spaceBelow;

            const availableHeight =
                Math.max(
                    80,
                    Math.min(
                        preferredHeight,
                        openAbove
                            ? spaceAbove
                            : spaceBelow
                    )
                );

            const width =
                Math.min(
                    rect.width,
                    window.innerWidth
                - margin * 2
                );

            const left =
                Math.min(
                    Math.max(
                        margin,
                        rect.left
                    ),
                    window.innerWidth
                - width
                - margin
                );

            listbox.classList.toggle(
                'is-above',
                openAbove
            );

            listbox.style.left =
                `${left}px`;

            listbox.style.width =
                `${width}px`;

            listbox.style.maxHeight =
                `${availableHeight}px`;

            if (openAbove)
            {
                listbox.style.top =
                    'auto';

                listbox.style.bottom =
                    `${
                        window.innerHeight
                - rect.top
                + gap
                    }px`;
            }
            else
            {
                listbox.style.top =
                    `${rect.bottom + gap}px`;

                listbox.style.bottom =
                    'auto';
            }
        };

        // Record rows (renderOptionIdentity) are drawn near the visible part of the list; the rest
        // hold the plain name until scrolled to, so a long result list stays quick.
        const identityRows = 20;
        const renderVisibleIdentities = () =>
        {
            const rows = definition.renderOptionIdentity
                ? listbox.querySelectorAll('.shared-filter-option') : [];
            if (!rows[0]?.offsetHeight) return;
            const first = Math.max(0, Math.floor(listbox.scrollTop / rows[0].offsetHeight) - identityRows / 2);
            for (let index = first; index < Math.min(first + identityRows * 2, rows.length); index++)
            {
                const label = rows[index].querySelector('[data-shared-filter-plain]');
                if (!label) continue;
                label.removeAttribute('data-shared-filter-plain');
                label.innerHTML = definition.renderOptionIdentity(visibleOptions[index]);
            }
        };

        // Moves the active option without rebuilding the list.
        const setActiveOption = index =>
        {
            activeIndex = index;
            listbox.querySelector('.shared-filter-option.is-active')?.classList.remove('is-active');
            const option = listbox.querySelectorAll('.shared-filter-option')[index];
            option?.classList.add('is-active');
            option?.scrollIntoView({ block: 'nearest' });
            input.setAttribute('aria-activedescendant', optionId(index));
        };

        const hasChoices = () => definition.getPinnedOptions || (compact && selectedValues().length);
        const renderLabel = label =>
        {
            if (!/place/i.test(definition.key)) return escapeHtml(label);
            const [name, ...region] = String(label).split(', ');
            return escapeHtml(name) + (region.length ? '<small>' + escapeHtml(region.join(', ')) + '</small>' : '');
        };
        const initialChoices = () =>
        {
            const pinned = sharedFilterPinnedOptions(definition);
            if (!compact || !selectedValues().length) return pinned;
            const selected = new Set(selectedValues());
            for (const option of pinned) selected.delete(option.value);
            return pinned.concat(sharedFilterOptions(definition).filter(option => selected.has(option.value)));
        };
        const renderOptions = () =>
        {
            const personTokens = definition.personSearch ? personSearchTokens(query) : null;
            const normalizedQuery = personTokens ? personTokens.join(' ') : normalizeSharedFilterSearch(query);

            // Search-only pickers never build the unfiltered option list. Before typing they
            // offer only their pinned choices, such as "No people tagged".
            const pinnedOnly = definition.searchOnly && !normalizedQuery;
            if (pinnedOnly && !hasChoices())
            {
                visibleOptions = [];
                activeIndex = -1;
                listbox.innerHTML = '';
                input.removeAttribute('aria-activedescendant');
                if (status) status.textContent = '';
                return;
            }

            visibleOptions =
                (pinnedOnly ? initialChoices() : sharedFilterOptions(
                    definition
                )).filter(option =>
                {
                    if (!normalizedQuery)
                    {
                        return true;
                    }

                    if (personTokens)
                    {
                        const displayLabel = sharedFilterOptionDisplayLabel(definition, option, option.value);
                        // Displayed sample name segments are searchable; places are not.
                        const sampleAliases = option.person?.projectId && isBuiltInSampleProject(option.person.projectId)
                            ? rpSamplePersonNameFields.map(field => rpRecordPickerLabel('person', option.person, field))
                            : [];
                        return personSearchMatches(personTokens, personSearchHaystack(option.person,
                            [option.label, displayLabel, ...sampleAliases, ...(option.keywords || [])],
                            { localizeSample: false }));
                    }

                    const optionLabel =
                        sharedFilterOptionDisplayLabel(
                            definition,
                            option,
                            option.value
                        );

                    const searchText =
                        [
                            option.label,
                            ...(optionLabel !== option.label ? [optionLabel] : []),
                            ...(option.keywords || [])
                        ]
                            .map(
                                normalizeSharedFilterSearch
                            )
                            .join(' ');

                    return searchText.includes(
                        normalizedQuery
                    );
                });

            if (
                activeIndex
            >= visibleOptions.length
            )
            {
                activeIndex =
                    visibleOptions.length - 1;
            }

            if (
                activeIndex < 0
            && visibleOptions.length
            )
            {
                activeIndex = 0;
            }

            const chosen =
                new Set(
                    selectedValues()
                );

            listbox.innerHTML =
                visibleOptions.length
                    ? visibleOptions
                        .map(
                            (option, index) => `
                      <button
                        class="
                          shared-filter-option
                          ${
                                index === activeIndex
                                    ? 'is-active'
                                    : ''
                            }
                          ${definition.renderOptionIdentity ? 'has-identity' : ''}
                        "
                        id="${
                            escapeHtml(
                                optionId(index)
                            )
                        }"
                        type="button"
                        role="option"
                        aria-selected="${
                            chosen.has(
                                option.value
                            )
                                ? 'true'
                                : 'false'
                        }"
                        data-shared-filter-option="${
                            escapeHtml(
                                option.value
                            )
                        }">

                        <span
                          class="
                            shared-filter-option-check
                          "
                          aria-hidden="true">
                          ${icon.check}
                        </span>

                        <span
                          class="
                            shared-filter-option-label
                          "
                          ${definition.renderOptionIdentity && index >= identityRows ? 'data-shared-filter-plain' : ''}
                          ${sharedFilterOptionIsLocalizable(definition, option) ? '' : 'data-user-content'}>
                          ${definition.renderOptionIdentity && index < identityRows ? definition.renderOptionIdentity(option) : renderLabel(
                                sharedFilterOptionDisplayLabel(
                                    definition,
                                    option,
                                    option.value
                                )
                            )}
                        </span>

                        ${
                            option.count == null
                                ? ''
                                : `
                              <span
                                class="
                                  shared-filter-option-count
                                ">
                                ${option.count}
                              </span>
                            `
                        }
                      </button>
                    `
                        )
                        .join('')
                    : `
                  <div
                    class="shared-filter-empty">
                    ${escapeHtml(
                        sharedFilterText('noMatches')
                    )}
                  </div>
                `;

            // A list scrolled down before it was rebuilt may not scroll again.
            renderVisibleIdentities();

            if (
                activeIndex >= 0
            && visibleOptions.length
            )
            {
                input.setAttribute(
                    'aria-activedescendant',
                    optionId(activeIndex)
                );
            }
            else
            {
                input.removeAttribute(
                    'aria-activedescendant'
                );
            }

            if (status)
            {
                status.textContent =
                    sharedFilterOptionStatus(
                        visibleOptions.length
                    );
            }
        };

        const open = () =>
        {
            if (definition.searchOnly && !normalizeSharedFilterSearch(query)
                && !hasChoices())
            {
                renderOptions();
                close();
                return;
            }

            closeOtherComboboxes(
                binding
            );

            renderOptions();

            listbox.hidden = false;

            combobox.classList.add(
                'is-open'
            );

            input.setAttribute(
                'aria-expanded',
                'true'
            );

            toggle?.setAttribute(
                'aria-label',
                sharedFilterText('closeOptions')
            );

            positionListbox();
        };

        const close = () =>
        {
            if (compact) query = input.value = '';
            listbox.hidden = true;

            combobox.classList.remove(
                'is-open'
            );

            input.setAttribute(
                'aria-expanded',
                'false'
            );

            input.removeAttribute(
                'aria-activedescendant'
            );

            toggle?.setAttribute(
                'aria-label',
                sharedFilterText('openOptions')
            );
        };

        const setSelectedValue =
            value =>
            {
                const oldValues =
                    selectedValues();

                if (definition.multiple)
                {
                    currentValues[
                        definition.key
                    ] =
                        oldValues.includes(value)
                            ? oldValues.filter(
                                item =>
                                    item !== value
                            )
                            : [
                                ...oldValues,
                                value
                            ];
                }
                else
                {
                    currentValues[
                        definition.key
                    ] =
                        value;

                    close();
                }

                if (!compact)
                {
                    query = '';
                    input.value = '';
                }
                renderSelected();
                if (compact && !query && !hasChoices()) close();
                else renderOptions();
                notifyChange();

                // The card of one chosen person takes the place of the search.
                if (definition.renderSelectedIdentity)
                    selectedRoot.querySelector('button')?.focus({ preventScroll: true });
                else input.focus({ preventScroll: true });
            };

        const binding = {
            definition,
            input,
            combobox,
            open,
            close,

            sync()
            {
                close();
                query = input.value = '';
                renderSelected();
                renderOptions();
            }
        };

        comboboxBindings.push(
            binding
        );

        renderSelected();

        // Search-only pickers open from a click, typing or the arrow keys, not from focus,
        // so tabbing through a form never pops a list.
        input.addEventListener(
            'focus',
            () =>
            {
                if (!definition.searchOnly) open();
            }
        );

        if (compact) selectedRoot.addEventListener('click', event =>
        {
            if (event.target.closest('button')) return;
            input.focus();
            open();
        });
        input.addEventListener(
            'pointerdown',
            () =>
            {
                openBeforePointer = !listbox.hidden;
            }
        );

        input.addEventListener(
            'click',
            () =>
            {
                const wasOpen = openBeforePointer;
                openBeforePointer = null;

                if (wasOpen === true)
                {
                    close();
                }
                else if (listbox.hidden)
                {
                    open();
                }
            }
        );

        input.addEventListener(
            'input',
            () =>
            {
                query =
                    input.value;

                activeIndex = 0;
                open();
            }
        );

        input.addEventListener(
            'keydown',
            event =>
            {
                // Backspace in an empty search removes the last chip.
                if (inlineChips && !compact && event.key === 'Backspace' && !input.value && selectedValues().length)
                {
                    event.preventDefault();
                    removeValue(selectedValues().at(-1));
                    return;
                }
                if (definition.searchOnly
                    && !normalizeSharedFilterSearch(query)
                    && !hasChoices()
                    && (event.key === 'ArrowDown' || event.key === 'ArrowUp'))
                {
                    return;
                }

                if (
                    event.key === 'ArrowDown'
                )
                {
                    event.preventDefault();

                    if (listbox.hidden)
                    {
                        open();
                    }
                    else if (
                        visibleOptions.length
                    )
                    {
                        setActiveOption(
                            Math.min(
                                activeIndex + 1,
                                visibleOptions.length - 1
                            )
                        );
                    }

                    return;
                }

                if (
                    event.key === 'ArrowUp'
                )
                {
                    event.preventDefault();

                    if (listbox.hidden)
                    {
                        open();
                    }
                    else if (
                        visibleOptions.length
                    )
                    {
                        setActiveOption(
                            Math.max(
                                activeIndex - 1,
                                0
                            )
                        );
                    }

                    return;
                }

                if (
                    event.key === 'Enter'
              && !listbox.hidden
              && activeIndex >= 0
              && visibleOptions[
                  activeIndex
              ]
                )
                {
                    event.preventDefault();

                    setSelectedValue(
                        visibleOptions[
                            activeIndex
                        ].value
                    );

                    return;
                }

                // A search with no results must not submit the settings form.
                if (definition.searchOnly && event.key === 'Enter' && !listbox.hidden)
                {
                    event.preventDefault();
                    return;
                }

                if (
                    event.key === 'Escape'
              && !listbox.hidden
                )
                {
                    event.preventDefault();
                    event.stopPropagation();

                    close();
                }
            }
        );

        combobox.addEventListener(
            'keydown',
            event =>
            {
                if (event.key === 'Escape' && !listbox.hidden)
                {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                    input.focus({ preventScroll: true });
                }
            }
        );

        toggle?.addEventListener(
            'click',
            () =>
            {
                if (listbox.hidden)
                {
                    input.focus();
                    open();
                }
                else
                {
                    close();
                }
            }
        );

        listbox.addEventListener('scroll', renderVisibleIdentities, { passive: true });

        listbox.addEventListener(
            'pointerdown',
            event =>
            {
                if (
                    event.target.closest(
                        '[data-shared-filter-option]'
                    )
                )
                {
                    event.preventDefault();
                }
            }
        );

        listbox.addEventListener(
            'click',
            event =>
            {
                const option =
                    event.target.closest(
                        '[data-shared-filter-option]'
                    );

                if (!option)
                {
                    return;
                }

                /*
            * setSelectedValue() rebuilds the listbox.
            * Stop this click before its original target
            * is removed and document treats it as an
            * outside click.
            */
                event.preventDefault();
                event.stopPropagation();

                setSelectedValue(
                    option.dataset
                        .sharedFilterOption
                );
            }
        );

        selectedRoot.addEventListener(
            'click',
            event =>
            {
                const removeButton =
                    event.target.closest(
                        '[data-shared-filter-remove]'
                    );

                if (!removeButton)
                {
                    return;
                }

                event.preventDefault();
                event.stopPropagation();

                removeValue(removeButton.dataset.sharedFilterRemove);
                input.focus();
            }
        );

        // A press on the box around the chips acts like a press on the search itself.
        const inputBox = input.closest('.shared-filter-combobox-input');
        inputBox?.addEventListener('click', event =>
        {
            if (event.target !== inputBox) return;
            input.focus();
            if (listbox.hidden) open();
        });

        combobox.addEventListener(
            'focusout',
            () =>
            {
                setTimeout(
                    () =>
                    {
                        if (
                            !combobox.contains(
                                document.activeElement
                            )
                        )
                        {
                            close();
                        }
                    },
                    0
                );
            }
        );
    });

    // A press anywhere outside a picker closes its list, even on space that takes no focus.
    if (comboboxBindings.length)
    {
        const closeOutside = event =>
        {
            if (!container.isConnected)
            {
                document.removeEventListener('pointerdown', closeOutside, true);
                return;
            }
            comboboxBindings.forEach(binding =>
            {
                if (!binding.combobox.contains(event.target)) binding.close();
            });
        };
        document.addEventListener('pointerdown', closeOutside, true);
    }

    const panelBody =
        container.closest(
            '.shared-filter-panel-body, .modal-body'
        );

    panelBody?.addEventListener(
        'scroll',
        () =>
        {
            comboboxBindings.forEach(
                binding =>
                    binding.close()
            );
        },
        {
            passive:
            true
        }
    );

    const reset = () =>
    {
        const defaults =
            cloneSharedFilterValues(
                schema,
                {}
            );

        Object.assign(
            currentValues,
            defaults
        );

        schema.forEach(definition =>
        {
            const select =
                container.querySelector(
                    `[data-shared-filter-select="${
                        definition.key
                    }"]`
                );

            if (select)
            {
                select.value =
                    currentValues[
                        definition.key
                    ];
            }

            const textInput = container.querySelector(`[data-shared-filter-text="${definition.key}"]`);
            if (textInput) textInput.value = currentValues[definition.key] || '';

            const booleanInput =
                container.querySelector(
                    `[data-shared-filter-boolean="${
                        definition.key
                    }"]`
                );

            if (booleanInput)
            {
                booleanInput.checked =
                    Boolean(
                        currentValues[
                            definition.key
                        ]
                    );
            }
        });
        yearRangeBindings.forEach(
            binding =>
                binding.sync()
        );
        comboboxBindings.forEach(
            binding =>
                binding.sync()
        );

        notifyChange();
    };

    syncRequirements();

    return {
        getValues,
        reset,

        getErrors()
        {
            return schema
                .filter(definition =>
                    definition.control
                === 'year-range'
                )
                .map(definition =>
                    sharedFilterYearRangeError(
                        currentValues[
                            definition.key
                        ]
                    )
                )
                .filter(Boolean);
        },

        focusFirstInvalid()
        {
            container
                .querySelector(
                    '[aria-invalid="true"]'
                )
                ?.focus({
                    preventScroll:
                true
                });
        },

        openCombobox(key)
        {
            const binding =
                comboboxBindings.find(
                    item =>
                        item.definition.key
                  === key
                );

            if (!binding)
            {
                return;
            }

            binding.input.focus({
                preventScroll:
              true
            });

            binding.open();
        },

        focusFirst()
        {
            container
                .querySelector(
                    [
                        '[data-shared-filter-input]',
                        '[data-shared-filter-year-mode]',
                        '[data-shared-filter-select]'
                    ].join(', ')
                )
                ?.focus();
        }
    };
}

// Every module's Filters control is this one modal (#740): the shared fields in a scrolling body
// and a fixed footer. Nothing changes until Apply; closing discards the draft. applyLabel may
// preview the result ("Show 12 people") and must return display text.
function openSharedFilterModal({
    id,
    title,
    intro = '',
    schema,
    values,
    prefix,
    className = '',
    anchor = null,
    applyLabel = () => sharedFilterText('applyFilters'),
    onApply
})
{
    const titleId = `${id}Title`;
    openModal(`<div class="modal shared-filter-modal ${escapeHtml(className)}" id="${escapeHtml(id)}" role="dialog"
          aria-modal="true" aria-labelledby="${escapeHtml(titleId)}">
        <div class="modal-header">
          <div>
            <h2 id="${escapeHtml(titleId)}">${escapeHtml(title)}</h2>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body shared-filter-modal-body">${renderSharedFilterFields({ schema, values, prefix })}</div>
        <div class="modal-footer">
          <button class="button secondary" type="button" data-shared-filter-modal-reset>${escapeHtml(sharedFilterText('resetFilters'))}</button>
          <button type="button" class="button ghost" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
          <button class="button primary" type="button" data-shared-filter-modal-apply>
            <span aria-live="polite" data-shared-filter-modal-apply-label></span>
          </button>
        </div>
      </div>`);
    const modal = modalBackdrop.querySelector('.shared-filter-modal');
    const applyButton = modal.querySelector('[data-shared-filter-modal-apply]');
    const label = modal.querySelector('[data-shared-filter-modal-apply-label]');
    let controller = null;
    const update = next =>
    {
        label.textContent = applyLabel(next);
        applyButton.disabled = Boolean(controller?.getErrors().length);
    };
    controller = bindSharedFilterFields(modal, { schema, values, prefix, onChange: update });
    update(controller.getValues());
    if (anchor) modalReturnFocus = anchor;
    anchor?.setAttribute('aria-expanded', 'true');
    modalBackdrop.afterClose = () => anchor?.setAttribute('aria-expanded', 'false');
    modal.querySelector('[data-shared-filter-modal-reset]').addEventListener('click', () => controller.reset());
    applyButton.addEventListener('click', () =>
    {
        if (controller.getErrors().length)
        {
            controller.focusFirstInvalid();
            return;
        }
        const next = controller.getValues();
        closeModal({ force: true });
        onApply(next);
    });
    requestAnimationFrame(() => modal.querySelector('[data-shared-filter-input], select, input')?.focus({ preventScroll: true }));
    return { modal, controller };
}
