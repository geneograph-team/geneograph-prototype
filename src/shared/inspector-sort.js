// Shared right-sidebar record previews (Family Tree, People, Places,
// Albums, Archive and Notes). Full-page views retain independent limits.
const RIGHT_SIDEBAR_LIMITS = Object.freeze({
    photos: 9,
    files: 10,
    notes: 10,
    sources: 10
});

function sectionIsOpen(id)
{
    return state.inspectorSections[id] !== false;
}

function renderInspectorSection(
    id,
    title,
    meta,
    content,
    actionHtml = '',
    options = {}
)
{
    if (inspectorSectionIsEmpty(content))
        return renderInspectorSectionEmptyRow(options.sectionId || `section-${id}`, title, actionHtml);

    const open =
        typeof options.open === 'boolean'
            ? options.open
            : sectionIsOpen(id);

    const toggleAttribute =
        options.toggleAttribute
            || 'data-toggle-section';

    const sectionId =
        options.sectionId
            || `section-${id}`;

    const showAction =
        open
            || options.alwaysShowAction;

    const inlineAction =
        showAction
            && actionHtml
            && options.inlineAction
            ? `
                <span class="panel-section-inline-action">
                  ${actionHtml}
                </span>
              `
            : '';

    const bodyAction =
        open
            && actionHtml
            && !options.inlineAction
            ? `
                <div class="panel-section-action">
                  ${actionHtml}
                </div>
              `
            : '';

    const footerHtml =
        open
            && options.footerHtml
            ? `
                <div class="panel-section-footer">
                  ${options.footerHtml}
                </div>
              `
            : '';

    const header = `
            <button
              class="panel-section-header"
              type="button"
              ${toggleAttribute}="${escapeHtml(id)}"
              aria-expanded="${open ? 'true' : 'false'}"
              aria-controls="${escapeHtml(sectionId)}">

              <span class="panel-section-heading">
                <h3>${escapeHtml(title)}</h3>

                ${
                    meta
                        ? `<span class="panel-section-count" title="${escapeHtml(meta)}">${escapeHtml(meta)}</span>`
                        : ''
                }
              </span>

              ${
                    inlineAction
                        ? ''
                        : `
                    <span class="panel-section-extra">
                      <span
                        class="panel-section-arrow"
                        aria-hidden="true">
                      </span>
                    </span>
                  `
                }
            </button>
          `;

    const headerRow = inlineAction
        ? `
              <div class="panel-section-header-row">
                ${header}

                <span class="panel-section-extra">
                  ${inlineAction}

                  <button
                    class="panel-section-chevron-toggle"
                    type="button"
                    ${toggleAttribute}="${escapeHtml(id)}"
                    aria-label="${escapeHtml(appSortText('toggleSection'))}: ${escapeHtml(title)}"
                    aria-expanded="${open ? 'true' : 'false'}"
                    aria-controls="${escapeHtml(sectionId)}">
                    <span class="panel-section-arrow" aria-hidden="true"></span>
                  </button>
                </span>
              </div>
            `
        : header;

    return `
            <section
              class="panel-section ${
                    open ? 'is-open' : ''
                }">

              ${headerRow}

              <div
                class="panel-section-body"
                id="${escapeHtml(sectionId)}"
                ${open ? '' : 'hidden'}>

                ${bodyAction}
                ${content}
                ${footerHtml}
              </div>
            </section>
          `;
}

function renderInspectorSectionEmpty(
    message
)
{
    return `<div class="inspector-section-empty">${escapeHtml(message)}</div>`;
}

function inspectorSectionIsEmpty(content)
{
    return content.trimStart().startsWith('<div class="inspector-section-empty">');
}

// A section without records is one line: its title and its add action, with
// nothing to expand and no zero count.
function renderInspectorSectionEmptyRow(sectionId, title, actionHtml = '')
{
    return `
        <section class="panel-section is-empty" id="${escapeHtml(sectionId)}">
          <div class="panel-section-header-row">
            <div class="panel-section-header">
              <span class="panel-section-heading">
                <h3>${escapeHtml(title)}</h3>
                <span class="panel-section-count">${escapeHtml(i18nT('shared:inspector.none'))}</span>
              </span>
            </div>
            ${actionHtml ? `<span class="panel-section-extra"><span class="panel-section-inline-action">${actionHtml}</span></span>` : ''}
          </div>
        </section>
      `;
}

function renderPersonPanelViewAll({
    resource,
    count,
    personId
})
{
    if (!count || !personId)
    {
        return '';
    }

    const countKey = { photos: 'photosCount', archive: 'filesCount', notes: 'notesCount' }[resource];
    const label = i18nT('tree:inspector.viewAll', {
        label: countKey ? peopleText(`profile.${countKey}`, { count }) : String(count)
    });

    return `
          <button
            class="panel-section-view-all"
            type="button"
            data-person-resource-view="${
                escapeHtml(resource)
            }"
            data-person-resource-person="${
                escapeHtml(personId)
            }">

            <span>${escapeHtml(label)}</span>

            <span
              class="
                panel-section-view-all-icon
              "
              aria-hidden="true">
              ${icon.chevron}
            </span>
          </button>
        `;
}

function renderPanelButtonLabel(iconHtml, label)
{
    return `<span class="panel-button-label">
        <span class="panel-button-icon" aria-hidden="true">${iconHtml}</span>
        <span class="panel-button-text">${escapeHtml(label)}</span>
      </span>`;
}

function appSortText(key)
{
    return i18nT(`shared:sort.${key}`);
}

function appSortOption(value, labelKey)
{
    return { value, get label() { return appSortText(`options.${labelKey}`); } };
}

const APP_SORT_OPTIONS = Object.freeze({
    projects: [
        appSortOption('name', 'name'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created'),
        appSortOption('people', 'people')
    ],

    people: [
        appSortOption('first', 'first'),
        appSortOption('last', 'last'),
        appSortOption('birth', 'birth'),
        appSortOption('relationship', 'relationship'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created')
    ],

    geneograph: [
        appSortOption('name', 'name'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created')
    ],

    albums: [
        appSortOption('photoName', 'photoName'),
        appSortOption('updated', 'updated'),
        appSortOption('added', 'added')
    ],

    archiveFiles: [
        appSortOption('name', 'fileName'),
        appSortOption('updated', 'updated'),
        appSortOption('added', 'added'),
        appSortOption('type', 'type')
    ],

    archiveSources: [
        appSortOption('name', 'name'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created')
    ],

    notes: [
        appSortOption('name', 'name'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created')
    ],

    places: [
        appSortOption('name', 'name'),
        appSortOption('updated', 'updated'),
        appSortOption('created', 'created')
    ]
});

const appSortControlRegistry =
    new Map();

function normalizeAppSortDirection(
    direction
)
{
    return direction === 'ascending'
        ? 'ascending'
        : 'descending';
}

function appSortTimestamp(value)
{
    const timestamp =
        Date.parse(value);

    return Number.isFinite(timestamp)
        ? timestamp
        : Number.NaN;
}

function appSortCollator()
{
    return new Intl.Collator(
        i18nLanguage(),
        {
            sensitivity: 'base',
            numeric: true
        }
    );
}

function compareAppSortValues(
    first,
    second,
    {
        type = 'text',
        direction = 'ascending',
        collator
    } = {}
)
{
    const normalizedDirection =
        normalizeAppSortDirection(
            direction
        );

    const firstMissing =
        type === 'number'
            ? !Number.isFinite(first)
            : !String(first ?? '').trim();

    const secondMissing =
        type === 'number'
            ? !Number.isFinite(second)
            : !String(second ?? '').trim();

    /*
      * Missing values are always last. Do this
      * before applying the direction multiplier.
      */
    if (firstMissing && secondMissing)
    {
        return 0;
    }

    if (firstMissing)
    {
        return 1;
    }

    if (secondMissing)
    {
        return -1;
    }

    let comparison;

    if (type === 'number')
    {
        comparison =
            first - second;
    }
    else
    {
        comparison =
            (collator || appSortCollator()).compare(
                String(first),
                String(second)
            );
    }

    return normalizedDirection
        === 'descending'
        ? -comparison
        : comparison;
}

function appSortRecords(
    records,
    {
        field,
        direction,
        extractors,
        getFallback = null
    }
)
{
    const extractor =
        extractors[field]
        || Object.values(extractors)[0];
    const collator = appSortCollator();

    return records
        .map((record, index) => ({
            record,
            value: extractor.get(record),
            fallback: getFallback?.(record),
            index
        }))
        .sort((firstItem, secondItem) =>
        {
            const comparison =
                compareAppSortValues(
                    firstItem.value,
                    secondItem.value,
                    {
                        type:
                  extractor.type,
                        direction,
                        collator
                    }
                );

            if (comparison)
            {
                return comparison;
            }

            if (getFallback)
            {
                const fallbackComparison =
                    compareAppSortValues(
                        firstItem.fallback,
                        secondItem.fallback,
                        {
                            type: 'text',
                            direction,
                            collator
                        }
                    );

                if (fallbackComparison)
                {
                    return fallbackComparison;
                }
            }

            /*
          * Preserve source order for completely
          * equivalent records.
          */
            return (
                firstItem.index
            - secondItem.index
            );
        })
        .map(item => item.record);
}

function renderAppSortControl({
    id,
    field,
    direction,
    ariaLabel,
    options,
    className = ''
})
{
    const normalizedDirection =
        normalizeAppSortDirection(
            direction
        );

    const selectedOption =
        options.find(option =>
            option.value === field
        )
        || options[0];

    const directionLabel =
        normalizedDirection
          === 'ascending'
            ? appSortText('ascending')
            : appSortText('descending');

    return `
        <span
          class="
            app-sort-field
            ${escapeHtml(className)}
          "
          data-app-sort-control>

          <button
            class="app-sort-trigger"
            type="button"
            id="${escapeHtml(id)}"
            data-app-sort-trigger
            aria-label="${escapeHtml(
                `${ariaLabel}: ${
                    selectedOption.label
                }, ${directionLabel}`
            )}"
            aria-haspopup="dialog"
            aria-expanded="false">

            <span
              class="
                app-sort-icon
                ${
                    normalizedDirection
                    === 'ascending'
                        ? 'is-ascending'
                        : 'is-descending'
                }
              "
              aria-hidden="true">
              ${icon.sortLines}
            </span>

            <span class="app-sort-current">
              ${escapeHtml(
                    selectedOption.label
                )}
            </span>

            <span
              class="app-sort-chevron"
              aria-hidden="true">
              ${icon.chevron}
            </span>
          </button>
        </span>
      `;
}

function renderAppSortOption({
    value,
    label,
    selected,
    attribute,
    role = 'radio'
})
{
    return `
        <button
          class="app-sort-option"
          type="button"
          role="${escapeHtml(role)}"
          aria-checked="${
                selected
                    ? 'true'
                    : 'false'
            }"
          ${attribute}="${escapeHtml(
                value
            )}">

          <span
            class="app-sort-option-check"
            aria-hidden="true">
            ${
                selected
                    ? icon.check
                    : ''
            }
          </span>

          <span>
            ${escapeHtml(label)}
          </span>
        </button>
      `;
}

function openAppSortPopover(
    id,
    focusSection = ''
)
{
    const config =
        appSortControlRegistry.get(id);

    const anchor =
        document.getElementById(id);

    if (
        !config
        || !anchor
    )
    {
        return;
    }

    closeMenu();

    const field =
        config.getField();

    const direction =
        normalizeAppSortDirection(
            config.getDirection()
        );

    const menu =
        document.createElement('div');

    menu.id =
        'projectMenu';

    menu.className =
        'menu-popover app-sort-popover';

    menu.dataset.appSortId =
        id;

    menu.setAttribute(
        'role',
        'dialog'
    );

    menu.setAttribute(
        'aria-label',
        appSortText('sort')
    );

    menu.innerHTML = `
        <section class="app-sort-popover-section">
          <div class="app-sort-popover-title">
            ${escapeHtml(appSortText('sortBy'))}
          </div>

          <div
            class="app-sort-popover-group"
            role="radiogroup"
            aria-label="${escapeHtml(
                appSortText('sortBy')
            )}">

            ${config.options
                .map(option =>
                    renderAppSortOption({
                        value:
                    option.value,

                        label:
                    option.label,

                        selected:
                    option.value
                      === field,

                        attribute:
                    'data-app-sort-field'
                    })
                )
                .join('')}
          </div>
        </section>

        <section class="app-sort-popover-section">
          <div class="app-sort-popover-title">
            ${escapeHtml(appSortText('direction'))}
          </div>

          <div
            class="app-sort-popover-group"
            role="radiogroup"
            aria-label="${escapeHtml(
                appSortText('direction')
            )}">

            ${renderAppSortOption({
                value:
                'ascending',

                label:
                appSortText('ascending'),

                selected:
                direction
                  === 'ascending',

                attribute:
                'data-app-sort-direction'
            })}

            ${renderAppSortOption({
                value:
                'descending',

                label:
                appSortText('descending'),

                selected:
                direction
                  === 'descending',

                attribute:
                'data-app-sort-direction'
            })}
          </div>
        </section>
      `;

    document.body.appendChild(menu);

    positionAnchoredActionMenu(
        menu,
        anchor,
        {
            align: 'right'
        }
    );

    anchor.setAttribute(
        'aria-expanded',
        'true'
    );

    function applySelection(
        nextField,
        nextDirection,
        section
    )
    {
        closeMenu();

        config.onChange({
            field:
            nextField,

            direction:
            normalizeAppSortDirection(
                nextDirection
            )
        });

        /*
        * The module rerenders after a change.
        * Reopen the same control so the user can
        * select both the field and direction in
        * one interaction.
        */
        requestAnimationFrame(() =>
        {
            openAppSortPopover(
                id,
                section
            );
        });
    }

    menu.addEventListener(
        'click',
        event =>
        {
            const fieldButton =
                event.target.closest(
                    '[data-app-sort-field]'
                );

            if (fieldButton)
            {
                applySelection(
                    fieldButton.dataset
                        .appSortField,
                    direction,
                    'field'
                );

                return;
            }

            const directionButton =
                event.target.closest(
                    '[data-app-sort-direction]'
                );

            if (directionButton)
            {
                applySelection(
                    field,
                    directionButton.dataset
                        .appSortDirection,
                    'direction'
                );
            }
        }
    );

    menu.addEventListener(
        'keydown',
        event =>
        {
            if (event.key === 'Escape')
            {
                event.preventDefault();
                event.stopPropagation();

                closeMenu();
                anchor.focus({
                    preventScroll: true
                });

                return;
            }

            const current =
                event.target.closest(
                    '.app-sort-option'
                );

            if (!current)
            {
                return;
            }

            const group =
                current.closest(
                    '[role="radiogroup"]'
                );

            const buttons = [
                ...group.querySelectorAll(
                    '.app-sort-option'
                )
            ];

            const index =
                buttons.indexOf(current);

            let nextIndex =
                index;

            if (
                event.key === 'ArrowDown'
            || event.key === 'ArrowRight'
            )
            {
                nextIndex =
                    (index + 1)
              % buttons.length;
            }
            else if (
                event.key === 'ArrowUp'
            || event.key === 'ArrowLeft'
            )
            {
                nextIndex =
                    (
                        index - 1
                + buttons.length
                    )
              % buttons.length;
            }
            else if (
                event.key === 'Home'
            )
            {
                nextIndex = 0;
            }
            else if (
                event.key === 'End'
            )
            {
                nextIndex =
                    buttons.length - 1;
            }
            else
            {
                return;
            }

            event.preventDefault();

            buttons[nextIndex].focus();
        }
    );

    bindMenuLifecycle(anchor);

    const focusSelector =
        focusSection === 'direction'
            ? '[data-app-sort-direction][aria-checked="true"]'
            : focusSection === 'field'
                ? '[data-app-sort-field][aria-checked="true"]'
                : '.app-sort-option[aria-checked="true"]';

    menu.querySelector(
        focusSelector
    )?.focus({
        preventScroll: true
    });
}

function bindAppSortControl(
    root,
    {
        id,
        options,
        getField,
        getDirection,
        onChange
    }
)
{
    const trigger =
        document.getElementById(id);

    if (
        !trigger
        || !root?.contains(trigger)
    )
    {
        return;
    }

    appSortControlRegistry.set(
        id,
        {
            options,
            getField,
            getDirection,
            onChange
        }
    );

    trigger.addEventListener(
        'click',
        () =>
        {
            const existingMenu =
                document.getElementById(
                    'projectMenu'
                );

            if (
                existingMenu?.dataset
                    .appSortId === id
            )
            {
                closeMenu();
                return;
            }

            openAppSortPopover(id);
        }
    );
}

