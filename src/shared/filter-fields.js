const SHARED_FILTER_UNKNOWN_VALUE =
    '__unknown__';

// Shared filter chrome uses shared:filters.* keys. Definition labels,
// placeholders, help text and interface option labels are display text
// supplied by the owning module.
function sharedFilterText(key, options)
{
    return i18nT('shared:filters.' + key, options);
}

function normalizeSharedFilterSearch(
    value
)
{
    return String(value || '')
        .normalize('NFKD')
        .replace(
            /\p{Diacritic}/gu,
            ''
        )
        .trim()
        .toLocaleLowerCase(
            i18nLanguage()
        );
}

function normalizeSharedFilterYearRange(
    value
)
{
    const source =
        value
        && typeof value === 'object'
            ? value
            : {};

    const requestedMode =
        String(
            source.mode || ''
        ).toLowerCase();

    const mode =
        [
            'exact',
            'before',
            'after',
            'between',
            'known',
            'unknown'
        ].includes(requestedMode)
            ? requestedMode
            : '';

    return {
        mode,

        from:
          String(
              source.from ?? ''
          ).trim(),

        to:
          String(
              mode === 'exact' ? '' : source.to ?? ''
          ).trim()
    };
}

// "Known date" and "Unknown date" (fields with knownModes) need no year.
function sharedFilterYearModeNeedsYear(mode)
{
    return ['exact', 'before', 'after', 'between'].includes(mode);
}

// Property descriptors for a field's translated texts ({ label: 'people' } reads
// filters.fields.people), resolved on each read so the field follows the language.
function sharedFilterTextGetters(translate, keys)
{
    return Object.fromEntries(Object.entries(keys)
        .filter(([, key]) => key)
        .map(([property, key]) => [property, {
            enumerable: true,
            get: () => translate(`filters.fields.${key}`)
        }]));
}

function sharedFilterYearNumber(
    value
)
{
    const text =
        String(value ?? '')
            .trim();

    if (
        !/^\d{1,4}$/.test(text)
    )
    {
        return null;
    }

    const year =
        Number(text);

    return (
        Number.isInteger(year)
        && year >= 1
        && year <= 9999
    )
        ? year
        : null;
}

function sharedFilterYearRangeError(
    value
)
{
    const range =
        normalizeSharedFilterYearRange(
            value
        );

    if (!sharedFilterYearModeNeedsYear(range.mode))
    {
        return '';
    }

    const fromYear =
        sharedFilterYearNumber(
            range.from
        );

    if (fromYear == null)
    {
        return sharedFilterText(range.mode === 'between' ? 'errors.validStartYear' : 'errors.validYear');
    }

    if (
        range.mode !== 'between'
    )
    {
        return '';
    }

    const toYear =
        sharedFilterYearNumber(
            range.to
        );

    if (toYear == null)
    {
        return sharedFilterText('errors.validEndYear');
    }

    if (fromYear > toYear)
    {
        return sharedFilterText('errors.yearOrder');
    }

    return '';
}

function sharedFilterYearRangeLabel(
    value
)
{
    const range =
        normalizeSharedFilterYearRange(
            value
        );

    if (
        range.mode === 'before'
    )
    {
        return sharedFilterText('beforeYear', { year: range.from });
    }

    if (
        range.mode === 'after'
    )
    {
        return sharedFilterText('afterYear', { year: range.from });
    }

    if (
        range.mode === 'between'
    )
    {
        return `${
            range.from
        }–${
            range.to
        }`;
    }

    if (range.mode === 'exact') return sharedFilterText('exactYear', { year: range.from });
    if (range.mode === 'known') return sharedFilterText('knownDate');
    if (range.mode === 'unknown') return sharedFilterText('unknownDate');
    return '';
}

function cloneSharedFilterValues(
    schema,
    source = {}
)
{
    const result = {};

    schema.forEach(definition =>
    {
        const fallback =
            definition.control
            === 'year-range'
                ? definition.defaultValue
              || {}
                : definition.multiple
                    ? []
                    : definition.defaultValue
                ?? '';

        const sourceValue =
            Object.prototype
                .hasOwnProperty.call(
                    source || {},
                    definition.key
                )
                ? source[
                    definition.key
                ]
                : fallback;

        if (
            definition.control
            === 'year-range'
        )
        {
            result[
                definition.key
            ] =
                normalizeSharedFilterYearRange(
                    sourceValue
                );

            return;
        }

        result[
            definition.key
        ] =
            definition.multiple
                ? [
                    ...new Set(
                        (
                            Array.isArray(sourceValue)
                                ? sourceValue
                                : sourceValue
                                    ? [sourceValue]
                                    : []
                        )
                            .map(value =>
                                String(value)
                            )
                            .filter(Boolean)
                    )
                ]
                : sourceValue
              ?? fallback;
    });

    return result;
}

function sharedFilterOptions(
    definition
)
{
    const source =
        typeof definition.getOptions
          === 'function'
            ? definition.getOptions()
            : definition.options
            || [];

    return source.map(option =>
    {
        if (
            typeof option === 'string'
        )
        {
            return {
                value:
              option,

                label:
              option
            };
        }

        return {
            value:
            String(
                option?.value
              ?? ''
            ),

            label:
            String(
                option?.label
              ?? option?.value
              ?? ''
            ),

            person: option?.person,
            recordKind: option?.recordKind,
            records: option?.records,
            nameField: option?.nameField,

            localize: option?.localize === true,

            keywords:
            Array.isArray(
                option?.keywords
            )
                ? option.keywords
                : [],

            count:
            Number.isFinite(
                Number(option?.count)
            )
                ? Number(option.count)
                : null
        };
    });
}

// The few fixed choices a search-only field offers before anything is typed.
function sharedFilterPinnedOptions(definition)
{
    return typeof definition.getPinnedOptions === 'function'
        ? sharedFilterOptions({ getOptions: definition.getPinnedOptions })
        : [];
}

function sharedFilterDefinitionByKey(
    schema,
    key
)
{
    return schema.find(
        definition =>
            definition.key === key
    ) || null;
}

function sharedFilterValueIsActive(
    definition,
    value
)
{
    if (!definition)
    {
        return false;
    }

    if (
        definition.control
          === 'year-range'
    )
    {
        const range =
            normalizeSharedFilterYearRange(
                value
            );

        return Boolean(
            range.mode
          && !sharedFilterYearRangeError(
              range
          )
        );
    }

    if (definition.multiple)
    {
        return (
            Array.isArray(value)
          && value.length > 0
        );
    }

    if (
        definition.control === 'boolean'
    )
    {
        return Boolean(value);
    }

    if (definition.control === 'text') return Boolean(String(value ?? '').trim());

    return (
        String(value ?? '')
        !== String(
            definition.defaultValue
          ?? ''
        )
    );
}

function sharedFilterOptionIsLocalizable(
    definition,
    option = null
)
{
    return Boolean(
        option?.localize === true
        || definition?.translateOptions === true
        || (
            Array.isArray(definition?.options)
            && !definition?.getOptions
            && definition?.translateOptions !== false
        )
    );
}

function sharedFilterOptionDisplayLabel(
    definition,
    option,
    fallbackValue = ''
)
{
    const rawLabel =
        option?.label
        ?? String(fallbackValue || '');

    // Interface options carry display text from their owner.
    if (sharedFilterOptionIsLocalizable(definition, option)) return rawLabel;
    // Dynamic record options are authored by default. Only unchanged seed
    // identity may supply a localized display label; grouped surnames must
    // agree for every contributing record (including new/edited records).
    if (i18nIsFallbackLanguage() || !option?.recordKind || !option.records?.length
        || !option.records.every(record => record?.projectId && isBuiltInSampleProject(record.projectId))) return rawLabel;
    const labels = option.records.map(record =>
        rpRecordPickerLabelEntry(option.recordKind, record, option.nameField)[1] === rawLabel
            ? rpRecordPickerLabel(option.recordKind, record, option.nameField) : rawLabel);
    return labels.every(label => label === labels[0]) ? labels[0] : rawLabel;
}

function sharedFilterOptionLabel(
    definition,
    value
)
{
    const option =
        sharedFilterOptions(
            definition
        ).find(item =>
            item.value === String(value)
        );

    return sharedFilterOptionDisplayLabel(
        definition,
        option,
        value
    );
}

function sharedFilterDisplayValue(
    definition,
    value
)
{
    if (
        definition?.control
          === 'year-range'
    )
    {
        return sharedFilterYearRangeLabel(
            value
        );
    }
    if (definition?.control === 'text') return String(value ?? '').trim();
    if (
        definition?.multiple
    )
    {
        const values =
            Array.isArray(value)
                ? value
                : [];

        if (!values.length)
        {
            return '';
        }

        const labels =
            values.map(item =>
                sharedFilterOptionLabel(
                    definition,
                    item
                )
            );

        if (labels.length === 1)
        {
            return labels[0];
        }

        return `${
            labels[0]
        } +${
            labels.length - 1
        }`;
    }

    return sharedFilterOptionLabel(
        definition,
        value
    );
}

function sharedFilterOptionStatus(
    count
)
{
    return sharedFilterText('optionsAvailable', { count });
}

function sharedFilterRemoveValueLabel(
    label
)
{
    return sharedFilterText('removeValue', { label });
}

function sharedFilterSafeId(
    value
)
{
    return String(value || '')
        .replace(
            /[^a-z0-9_-]+/gi,
            '-'
        );
}

// A chosen person as avatar and name, used by one-person pickers; note is a short tag such as "Default".
function sharedFilterPersonIdentity(person, name, note = '')
{
    if (!person) return escapeHtml(name);
    return `<span class="shared-filter-person">${renderPersonAvatar(person, 'shared-filter-person-avatar', { element: 'span' })}<strong>${escapeHtml(name)}</strong>${note ? `<small>${escapeHtml(note)}</small>` : ''}</span>`;
}

function renderSharedFilterFields({
    schema,
    values,
    prefix
})
{
    const normalized =
        cloneSharedFilterValues(
            schema,
            values
        );

    // A field that starts a new section gets that section's heading first.
    let previousSection = '';
    const sectionHeading = definition =>
    {
        const section = definition.section || '';
        const heading = section && section !== previousSection
            ? `<h3 class="shared-filter-section-title">${escapeHtml(section)}</h3>` : '';
        previousSection = section;
        return heading;
    };

    const split = schema.findIndex(field => field.disclosure);
    const expanded = split >= 0 && schema.slice(split).some(field =>
        !field.requires && sharedFilterValueIsActive(field, normalized[field.key]));
    const fields =
        schema.map((definition, index) => (index === split
            ? `<details class="filter-more" ${expanded ? 'open' : ''}><summary>${escapeHtml(sharedFilterText(definition.disclosure))}</summary><div class="shared-filter-fields">`
            : definition.key === 'birthYear' ? '<hr class="filter-divider">' : sectionHeading(definition)) + (() =>
        {
            const fieldId =
                `${prefix}-${
                    sharedFilterSafeId(
                        definition.key
                    )
                }`;

            const fieldClass =
                definition.layout === 'full'
                    ? 'shared-filter-field shared-filter-field--full'
                    : 'shared-filter-field';

            if (
                definition.control === 'combobox'
            )
            {
                const listboxId =
                    `${fieldId}-listbox`;
                // A one-person picker shows its choice as a card beside the search, as in
                // Tree settings; other pickers keep their chips inside the search box.
                const identity = Boolean(definition.renderSelectedIdentity);
                const selectedMarkup =
                    '<div class="shared-filter-selected" data-shared-filter-selected hidden></div>';

                return `
              <div
                class="${fieldClass}">

                ${definition.helpText ? '<div class="shared-filter-label-row">' : ''}
                <label
                  for="${escapeHtml(fieldId)}">
                  ${escapeHtml(
                        definition.label
                    )}
                </label>
                ${definition.helpText ? `<span class="shared-filter-hint-wrap">
                  <span class="shared-filter-hint" tabindex="0" aria-label="${escapeHtml(definition.label)}" aria-describedby="${escapeHtml(fieldId)}-hint">${icon.info}</span>
                  <span class="shared-filter-tooltip" id="${escapeHtml(fieldId)}-hint" role="tooltip">${escapeHtml(definition.helpText)}</span>
                </span></div>` : ''}

                <div
                  class="shared-filter-combobox${identity ? ' has-identity' : ''}"
                  data-shared-filter-combobox="${
                        escapeHtml(
                            definition.key
                        )
                    }">

                  ${identity ? selectedMarkup : ''}

                  <div
                    class="
                      shared-filter-combobox-input
                      ${definition.searchOnly ? 'is-search-only' : ''}
                    ">

                    ${/place/i.test(definition.key) ? icon.mapPin : icon.search}
                    ${identity ? '' : selectedMarkup}

                    <input
                      id="${escapeHtml(fieldId)}"
                      type="text"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded="false"
                      aria-controls="${
                            escapeHtml(
                                listboxId
                            )
                        }"
                      autocomplete="off"
                      placeholder="${
                            escapeHtml(
                                definition.placeholder || sharedFilterText('search')
                            )
                        }"
                      data-shared-filter-input>

                    ${definition.searchOnly ? '' : `<button
                      class="
                        shared-filter-combobox-toggle
                      "
                      type="button"
                      aria-label="${
                            escapeHtml(
                                sharedFilterText('openOptions')
                            )
                        }"
                      data-shared-filter-toggle>

                      ${icon.chevron}
                    </button>`}
                  </div>

                  <div
                    class="shared-filter-listbox"
                    id="${escapeHtml(listboxId)}"
                    role="listbox"
                    ${
                        definition.multiple
                            ? 'aria-multiselectable="true"'
                            : ''
                    }
                    data-shared-filter-listbox
                    hidden>
                  </div>

                  <span
                    class="
                      shared-filter-visually-hidden
                    "
                    aria-live="polite"
                    data-shared-filter-status>
                  </span>
                </div>
              </div>
            `;
            }
            if (
                definition.control
              === 'year-range'
            )
            {
                const range =
                    normalizeSharedFilterYearRange(
                        normalized[
                            definition.key
                        ]
                    );

                const isBetween =
                    range.mode === 'between';
                const needsYear = sharedFilterYearModeNeedsYear(range.mode);
                const knownOption = mode => definition.knownModes
                    ? `<option value="${mode}" ${range.mode === mode ? 'selected' : ''}>${escapeHtml(
                        sharedFilterText(mode === 'known' ? 'knownDate' : 'unknownDate'))}</option>`
                    : '';

                const error =
                    sharedFilterYearRangeError(
                        range
                    );

                const errorId =
                    `${fieldId}-error`;

                return `
              <div
                class="
                  ${fieldClass}
                  shared-filter-year-field
                ">
                <label id="${escapeHtml(fieldId)}-label">
                  ${escapeHtml(
                        definition.label
                    )}
                </label>

                <div
                  class="shared-filter-year-range"
                  data-shared-filter-year-range="${
                        escapeHtml(
                            definition.key
                        )
                    }">

                  <div
                    class="
                      shared-filter-year-controls
                      ${needsYear ? '' : 'is-empty'}
                      ${isBetween ? 'is-between' : ''}
                    "
                    data-shared-filter-year-controls>

                    <div class="common-select-shell">
                      <select
                        class="compact-select common-select"
                        aria-labelledby="${escapeHtml(fieldId)}-label"
                        data-shared-filter-year-mode>

                        <option
                          value=""
                          ${range.mode ? '' : 'selected'}>

                          ${escapeHtml(
                                sharedFilterText(definition.knownModes ? 'anyDate' : 'anyYear')
                            )}
                        </option>
                        <option value="exact" ${range.mode === 'exact' ? 'selected' : ''}>${escapeHtml(sharedFilterText('exact'))}</option>
                        ${knownOption('known')}
                        ${knownOption('unknown')}

                        <option
                          value="before"
                          ${
                                range.mode === 'before'
                                    ? 'selected'
                                    : ''
                            }>

                          ${escapeHtml(
                                sharedFilterText('before')
                            )}
                        </option>

                        <option
                          value="after"
                          ${
                                range.mode === 'after'
                                    ? 'selected'
                                    : ''
                            }>

                          ${escapeHtml(
                                sharedFilterText('after')
                            )}
                        </option>

                        <option
                          value="between"
                          ${
                                isBetween
                                    ? 'selected'
                                    : ''
                            }>

                          ${escapeHtml(
                                sharedFilterText('between')
                            )}
                        </option>
                      </select>

                      <span
                        class="common-select-chevron"
                        aria-hidden="true">

                        ${icon.chevron}
                      </span>
                    </div>

                    <label
                      class="shared-filter-year-input-shell"
                      data-shared-filter-year-from-shell
                      ${needsYear ? '' : 'hidden'}>

                      <span
                        class="shared-filter-visually-hidden"
                        data-shared-filter-year-from-label>

                        ${escapeHtml(
                            sharedFilterText(isBetween ? 'yearFrom' : 'year')
                        )}
                      </span>

                      <input
                        class="shared-filter-year-input"
                        type="text"
                        inputmode="numeric"
                        maxlength="4"
                        autocomplete="off"
                        placeholder="${
                            escapeHtml(
                                sharedFilterText(isBetween ? 'from' : 'year')
                            )
                        }"
                        value="${escapeHtml(range.from)}"
                        aria-describedby="${escapeHtml(errorId)}"
                        data-shared-filter-year-from>
                    </label>

                    <label
                      class="shared-filter-year-input-shell"
                      data-shared-filter-year-to-shell
                      ${isBetween ? '' : 'hidden'}>

                      <span
                        class="shared-filter-visually-hidden">

                        ${escapeHtml(
                            sharedFilterText('yearTo')
                        )}
                      </span>

                      <input
                        class="shared-filter-year-input"
                        type="text"
                        inputmode="numeric"
                        maxlength="4"
                        autocomplete="off"
                        placeholder="${
                            escapeHtml(
                                sharedFilterText('to')
                            )
                        }"
                        value="${escapeHtml(range.to)}"
                        aria-describedby="${escapeHtml(errorId)}"
                        data-shared-filter-year-to>
                    </label>
                  </div>

                  <p
                    class="shared-filter-field-error"
                    id="${escapeHtml(errorId)}"
                    role="alert"
                    data-shared-filter-year-error
                    ${error ? '' : 'hidden'}>
                    ${escapeHtml(error)}
                  </p>
                </div>
              </div>
            `;
            }
            // Toggle pills for a short fixed list where several can be on, such as Relation.
            // A field that requires another (Relation needs a person) is disabled until it is set.
            if (definition.control === 'pills')
            {
                const selected = new Set(normalized[definition.key] || []);
                return `<div class="${fieldClass} shared-filter-pills-field" data-shared-filter-field="${escapeHtml(definition.key)}">
                <span class="shared-filter-field-label" id="${escapeHtml(fieldId)}-label">${escapeHtml(definition.label)}</span>
                <div class="shared-filter-pills" role="group" aria-labelledby="${escapeHtml(fieldId)}-label"
                  data-shared-filter-pills="${escapeHtml(definition.key)}">
                  ${sharedFilterOptions(definition).map(option => `<button class="shared-filter-pill" type="button"
                    aria-pressed="${selected.has(option.value)}" data-shared-filter-pill="${escapeHtml(option.value)}">${
                        escapeHtml(sharedFilterOptionDisplayLabel(definition, option, option.value))}</button>`).join('')}
                </div>
                ${definition.requiresHint ? `<p class="shared-filter-hint-text" data-shared-filter-requires-hint>${
                    escapeHtml(definition.requiresHint)}</p>` : ''}
              </div>`;
            }
            // Free text, such as "Given name contains".
            if (definition.control === 'text')
            {
                return `<div class="${fieldClass}">
                <label for="${escapeHtml(fieldId)}">${escapeHtml(definition.label)}</label>
                <div class="shared-filter-combobox-input is-search-only">
                  ${icon.search}
                  <input id="${escapeHtml(fieldId)}" type="text" autocomplete="off" maxlength="120"
                    placeholder="${escapeHtml(definition.placeholder || '')}"
                    value="${escapeHtml(normalized[definition.key] || '')}"
                    data-shared-filter-text="${escapeHtml(definition.key)}">
                </div>
              </div>`;
            }
            if (
                definition.control === 'boolean'
            )
            {
                return `
              <div
                class="
                  ${fieldClass}
                  shared-filter-boolean-field
                ">

                ${definition.checkboxLabel && definition.checkboxLabel !== definition.label
                    ? `<span class="shared-filter-boolean-title">${escapeHtml(definition.label)}</span>`
                    : ''}

                <label
                  class="
                    shared-filter-boolean-control
                  ">

                  <input
                    type="checkbox"
                    data-shared-filter-boolean="${
                        escapeHtml(
                            definition.key
                        )
                    }"
                    ${
                        normalized[
                            definition.key
                        ]
                            ? 'checked'
                            : ''
                    }>

                  <span>
                    ${escapeHtml(
                        definition.checkboxLabel || definition.label
                    )}
                  </span>
                </label>
              </div>
            `;
            }

            const options =
                sharedFilterOptions(
                    definition
                );

            return `
            <div class="${fieldClass}" data-shared-filter-field="${escapeHtml(definition.key)}">
              <label
                for="${escapeHtml(fieldId)}">
                ${escapeHtml(
                    definition.label
                )}
              </label>

              <div class="common-select-shell">
                <select
                  class="compact-select common-select"
                  id="${escapeHtml(fieldId)}"
                  data-shared-filter-select="${
                        escapeHtml(
                            definition.key
                        )
                    }">

                  ${options.map(option => `
                    <option
                      value="${
                            escapeHtml(
                                option.value
                            )
                        }"
                      ${
                            String(
                                normalized[
                                    definition.key
                                ]
                            ) === option.value
                                ? 'selected'
                                : ''
                        }>

                      ${escapeHtml(
                            sharedFilterOptionDisplayLabel(
                                definition,
                                option,
                                option.value
                            )
                        )}
                    </option>
                  `).join('')}
                </select>

                <span
                  class="common-select-chevron"
                  aria-hidden="true">

                  ${icon.chevron}
                </span>
              </div>
            </div>
          `;
        })()).join('');

    return `
        <div
          class="shared-filter-fields"
          data-shared-filter-root="${
                escapeHtml(prefix)
            }">

          ${fields}${split >= 0 ? '</div></details>' : ''}
        </div>
      `;
}

