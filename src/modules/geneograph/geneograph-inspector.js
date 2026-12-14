function renderGeneographInspectorHeader(
    title,
    subtitle,
    iconHtml = '',
    node = null,
    entityType = 'node',
    extraActions = ''
)
{
    const hasIcon =
        Boolean(iconHtml);

    return `
        <div class="geneo-inspector-header">
          <button
            class="
              people-collapse-button
              people-sidebar-toggle-icon
            "
            type="button"
            data-geneo-inspector-toggle
            aria-label="${escapeHtml(geneoText('inspector.collapse'))}"
            aria-expanded="true">
            ${icon.doublechevronSidebar}
          </button>

          <div
            class="
              geneo-inspector-identity
              ${hasIcon ? 'has-icon' : ''}
            ">

            ${
                hasIcon
                    ? `
                  <span
                    class="geneo-layer-icon"
                    aria-hidden="true">
                    ${iconHtml}
                  </span>
                `
                    : ''
            }

            <div class="geneo-inspector-title">
              <h2 title="${escapeHtml(title)}" ${node ? 'data-geneo-header-name' : ''}>
                ${escapeHtml(title)}
              </h2>

              ${node ? `<input class="geneo-input geneo-inspector-name-input" type="text"
                maxlength="${GENEO_LAYER_NAME_LIMIT}"
                value="${escapeHtml(normalizeGeneographLayerName(node.name) || title)}"
                data-geneo-header-name-input data-user-content aria-label="${escapeHtml(geneoText('inspector.layerName'))}"
                hidden>` : ''}

              <span title="${escapeHtml(subtitle)}">
                ${escapeHtml(subtitle)}
              </span>
            </div>
          </div>
          ${node ? `<div class="geneo-inspector-header-actions">
            <button type="button" data-geneo-header-rename aria-label="${escapeHtml(`${geneoText('inspector.renameLayer')}: ${title}`)}" title="${escapeHtml(geneoText('inspector.renameLayer'))}">${icon.edit}</button>
            ${entityType === 'node' ? `<button type="button" data-geneo-header-lock aria-label="${escapeHtml(`${node.locked ? geneoText('inspector.unlockLayer') : geneoText('inspector.lockLayer')}: ${title}`)}" title="${escapeHtml(node.locked ? geneoText('inspector.unlockLayer') : geneoText('inspector.lockLayer'))}" aria-pressed="${node.locked ? 'true' : 'false'}">${node.locked ? icon.lock : icon.unlock}</button>` : ''}
            <button type="button" data-geneo-header-visible aria-label="${escapeHtml(`${node.visible ? geneoText('inspector.hideLayer') : geneoText('inspector.showLayer')}: ${title}`)}" title="${escapeHtml(node.visible ? geneoText('inspector.hideLayer') : geneoText('inspector.showLayer'))}" aria-pressed="${node.visible ? 'true' : 'false'}">${node.visible ? icon.eye : icon.eyeOff}</button>
          </div>` : entityType === 'board' ? `<div class="geneo-inspector-header-actions">
            <button type="button" data-geneo-settings aria-label="${escapeHtml(geneoText('inspector.editBoard'))}" title="${escapeHtml(geneoText('inspector.editBoard'))}">${icon.edit}</button>
          </div>` : extraActions}
        </div>
      `;
}
function geneoPersonCardFieldLabels()
{
    return {
        photo:
          geneoText('cardFields.photo'),

        dates:
          geneoText('cardFields.dates'),

        birthPlace:
          geneoText('cardFields.birthPlace'),

        deathPlace:
          geneoText('cardFields.deathPlace'),

        maidenName:
          geneoText('cardFields.maidenName')
    };
}

function geneoPersonCardControlOptions()
{
    return {
        style: [
            ['chart', geneoText('cardStyles.chart')],
            ['compact', geneoText('cardStyles.compact')],
            ['details', geneoText('cardStyles.details')],
            ['portrait', geneoText('cardStyles.portrait')]
        ],

        nameFormat: [
            ['full', geneoText('cardOptions.fullName')],
            [
                'first-last',
                geneoText('cardOptions.firstSurname')
            ],
            [
                'surname-first',
                geneoText('cardOptions.surnameFirst')
            ]
        ],

        dateFormat: [
            ['full', geneoText('cardOptions.fullDates')],
            ['years', geneoText('cardOptions.yearsOnly')]
        ],

        photoSize: GENEO_PERSON_CARD_PHOTO_SIZES.map(size => [size, `${size}%`]),

        photoAlignment: [
            ['left', geneoText('cardOptions.left')],
            ['right', geneoText('cardOptions.right')]
        ],

        alignment: [
            ['left', geneoText('cardOptions.left')],
            ['center', geneoText('cardOptions.center')],
            ['right', geneoText('cardOptions.right')]
        ],

        nameAlignment: [
            ['left', geneoText('cardOptions.left')],
            ['center', geneoText('cardOptions.center')],
            ['right', geneoText('cardOptions.right')]
        ]
    };
}

function renderGeneographPersonCardSelect({
    key,
    label,
    value,
    scope,
    node = null,
    disabled = false,
    help = ''
})
{
    const options =
        geneoPersonCardControlOptions()[
            key
        ] || [];

    const id =
        `geneo-person-card-${
            scope
        }-${
            node?.id || 'board'
        }-${key}`;

    return `
        <div class="geneo-field">
          <label
            for="${escapeHtml(id)}">
            ${escapeHtml(label)}
          </label>

          <span class="common-select-shell">
          <select
            class="common-select"
            id="${escapeHtml(id)}"
            data-geneo-person-card-setting="${escapeHtml(
                key
            )}"
            data-geneo-person-card-scope="${escapeHtml(
                scope
            )}"
            ${
                node
                    ? `
                  data-geneo-person-card-node="${escapeHtml(
                        node.id
                    )}"
                `
                    : ''
            }
            ${
                disabled
                    ? `
                  disabled
                  aria-disabled="true"
                `
                    : ''
            }>
            ${options
                .map(
                    ([
                        optionValue,
                        optionLabel
                    ]) => `
                  <option
                    value="${escapeHtml(
                        optionValue
                    )}"
                    ${
                        optionValue === value
                            ? 'selected'
                            : ''
                    }>
                    ${escapeHtml(
                        optionLabel
                    )}
                  </option>
                `
                )
                .join('')}
          </select>
          <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
          </span>

          ${
                help
                    ? `
                <span
                  class="geneo-selection-help">
                  ${escapeHtml(help)}
                </span>
              `
                    : ''
            }
        </div>
      `;
}

function renderGeneographPersonCardStylePicker({
    scope,
    node = null,
    settings,
    disabled = false
})
{
    const styles = [
        {
            id: 'chart',
            label: geneoText('cardStyles.chart'),
            subtitle: geneoText('cardStyles.chartHint')
        },
        {
            id: 'compact',
            label: geneoText('cardStyles.compact'),
            subtitle: geneoText('cardStyles.compactHint')
        },
        {
            id: 'details',
            label: geneoText('cardStyles.details'),
            subtitle: geneoText('cardStyles.detailsHint')
        },
        {
            id: 'portrait',
            label: geneoText('cardStyles.portrait'),
            subtitle: geneoText('cardStyles.portraitHint')
        }
    ];

    return `
        <div
          class="geneo-person-style-picker"
          role="group"
          aria-label="${escapeHtml(geneoText('inspector.personCardStyle'))}">
          ${styles
                .map(style => `
              <button
                class="
                  geneo-person-style-option
                  ${
                        settings.style
                    === style.id
                            ? 'active'
                            : ''
                    }
                "
                type="button"
                data-geneo-person-card-style="${escapeHtml(
                    style.id
                )}"
                data-geneo-person-card-scope="${escapeHtml(
                    scope
                )}"
                ${
                    node
                        ? `
                      data-geneo-person-card-node="${escapeHtml(
                            node.id
                        )}"
                    `
                        : ''
                }
                aria-pressed="${
                    settings.style
                  === style.id
                        ? 'true'
                        : 'false'
                }"
                ${
                    disabled
                        ? `
                      disabled
                      aria-disabled="true"
                    `
                        : ''
                }>
                <span
                  class="geneo-person-style-preview-stage"
                  aria-hidden="true">
                  <span
                    class="
                      geneo-person-style-preview
                      preview-${escapeHtml(
                            style.id
                        )}
                    ">
                    ${style.id === 'compact' ? '' : '<span class="preview-photo"></span>'}
                    <span class="preview-name"></span>
                    <span class="preview-maiden"></span>
                    ${style.id === 'details' ? '<span class="preview-divider"></span>' : ''}
                    <span class="preview-birth"></span>
                    <span class="preview-death"></span>
                  </span>
                </span>

                <span class="geneo-person-style-copy">
                  <strong>${escapeHtml(
                        style.label
                    )}</strong>
                  <span>${escapeHtml(
                        style.subtitle
                    )}</span>
                </span>
              </button>
            `)
                .join('')}
        </div>
      `;
}

function renderGeneographPersonCardControls({
    scope,
    node = null
})
{
    const boardSettings =
        normalizeGeneographPersonCardSettings(
            selectedGeneographDiagram()
                ?.personCardDefaults
        );

    const settings =
        node
            ? geneoPersonCardEffectiveSettings(
                node
            )
            : boardSettings;

    const fontOverrides = node?.personCard?.styleSettings?.[settings.style] || {};
    const typography = `<div class="geneo-person-card-control-group">
      <strong class="geneo-person-card-group-title">${escapeHtml(geneoText('inspector.typography'))}</strong>
      ${Object.entries(GENEO_PERSON_CARD_FONT_RANGES).map(([key, [min, max]]) => {
          const label = key === 'nameFontSize' ? geneoText('inspector.nameSize') : geneoText('inspector.detailsSize');
          const overridden = geneoValidPersonCardFontSize(key, fontOverrides[key]);
          const id = `geneo-card-${scope}-${key}`;
          return `<div class="geneo-person-font-field">
            <label class="geneo-person-font-label" for="${id}"><span class="geneo-setting-label">${escapeHtml(label)}</span>
              <span class="geneo-selection-help">${min}–${max} px${node ? ` · ${escapeHtml(overridden ? geneoText('inspector.custom') : geneoText('inspector.inherited'))}` : ''}</span></label>
            <div class="geneo-person-font-control">
            <button class="geneo-person-font-reset" type="button" ${node
                ? `data-geneo-person-font-reset="${key}" data-geneo-person-card-node="${escapeHtml(node.id)}" ${overridden ? '' : 'disabled'}`
                : `data-geneo-person-font-board-reset="${key}" ${settings[key] === GENEO_PERSON_CARD_FONT_DEFAULTS[settings.style][key] ? 'disabled' : ''}`}>${escapeHtml(geneoText('crop.reset'))}</button>
            <input class="geneo-input" id="${id}" type="number" min="${min}" max="${max}" step="1"
              value="${settings[key]}" data-geneo-person-font="${key}" data-geneo-person-font-scope="${scope}"
              ${node ? `data-geneo-person-card-node="${escapeHtml(node.id)}"` : ''}></div></div>`;
      }).join('')}
    </div>`;

    const labels =
        geneoPersonCardFieldLabels();

    const select =
        (
            key,
            label,
            help = '',
            dependentDisabled = false
        ) =>
            renderGeneographPersonCardSelect({
                key,
                label,
                help,
                value:
              settings[key],
                scope,
                node,
                disabled: dependentDisabled
            });

    return `
        <div
          class="geneo-person-card-controls"
          data-geneo-person-card-controls
          >

          <div
            class="geneo-person-card-control-group">
            <strong
              class="geneo-person-card-group-title">
              ${escapeHtml(geneoText('inspector.cardStyle'))}
            </strong>

            ${renderGeneographPersonCardStylePicker({
                scope,
                node,
                settings,
                disabled: false
            })}
          </div>

          <div
            class="geneo-person-card-control-group">
            <strong
              class="geneo-person-card-group-title">
              ${escapeHtml(geneoText('inspector.formatting'))}
            </strong>

            <div
              class="geneo-person-card-setting-grid">
              ${select(
                    'nameFormat',
                    geneoText('inspector.nameFormat')
                )}

              ${select(
                    'dateFormat',
                    geneoText('inspector.dateFormat'),
                    '',
                    !settings.fields.dates
                )}

              ${settings.style !== 'compact' ? select(
                    'photoSize',
                    geneoText('inspector.photoSize'),
                    '',
                    !settings.fields.photo
                ) : ''}

              ${['details', 'chart', 'compact'].includes(settings.style)
                    ? select('photoAlignment', geneoText('inspector.photoAlignment'), '', !settings.fields.photo)
                    : ''}

              ${
                    settings.style === 'details'
                        ? `${select('nameAlignment', geneoText('inspector.nameAlignment'))}
                           ${select('alignment', geneoText('inspector.detailsAlignment'))}`
                        : ['chart', 'compact', 'portrait'].includes(settings.style)
                        ? select('alignment', geneoText('inspector.textAlignment'))
                        : ''
                }
            </div>

          </div>

          <div
            class="geneo-person-card-control-group">
            <strong
              class="geneo-person-card-group-title">
              ${escapeHtml(geneoText('inspector.displayedInformation'))}
            </strong>

            <div
              class="geneo-person-card-options">
              ${Object.entries(labels)
                    .filter(([field]) => geneoPersonCardFieldSupported(settings.style, field))
                    .map(
                        ([
                            field,
                            label
                        ]) =>
                        {
                            return `
                    <label
                      class="geneo-check">
                      <input
                        type="checkbox"
                        data-geneo-person-card-field="${escapeHtml(
                            field
                        )}"
                        data-geneo-person-card-scope="${escapeHtml(
                            scope
                        )}"
                        ${
                            node
                                ? `
                              data-geneo-person-card-node="${escapeHtml(
                                    node.id
                                )}"
                            `
                                : ''
                        }
                        ${
                            settings.fields[
                                field
                            ]
                                ? 'checked'
                                : ''
                        }
                        >
                      ${escapeHtml(label)}
                    </label>
                  `;
                        }
                    )
                    .join('')}
            </div>
          </div>
          ${typography}
        </div>
      `;
}

function geneoInspectorContextForNode(
    node
)
{
    const supportedContexts = new Set([
        'person',
        'text',
        'sticky',
        'image',
        'panel',
        'place',
        'shape',
        'drawing'
    ]);

    return supportedContexts.has(
        node?.type
    )
        ? node.type
        : 'node';
}

function geneoInspectorSectionIsOpen(
    context,
    id
)
{
    return state
        .geneoInspectorSections
        ?.[context]
        ?.[id] !== false;
}

function renderGeneographInspectorSection({
    context,
    id,
    title,
    content,
    meta = '',
    actionHtml = '',
    inlineAction = false
})
{
    const sectionKey =
        `${context}:${id}`;

    return renderInspectorSection(
        sectionKey,
        title,
        meta,
        content,
        actionHtml,
        {
            open:
            geneoInspectorSectionIsOpen(
                context,
                id
            ),

            toggleAttribute:
            'data-geneo-inspector-section',

            sectionId:
            `geneo-inspector-${context}-${id}`,
            inlineAction
        }
    );
}

function renderGeneographInspectorDangerAction(
    label
)
{
    return `
        <div class="geneo-inspector-danger">
          <button
            class="button danger"
            type="button"
            data-geneo-delete-selection>
            ${icon.trash}
            ${escapeHtml(label)}
          </button>
        </div>
      `;
}

function bindGeneographInspectorSectionToggles()
{
    if (
        main.dataset
            .geneoInspectorSectionToggleBound
        === 'true'
    )
    {
        return;
    }

    main.dataset
        .geneoInspectorSectionToggleBound =
            'true';

    main.addEventListener(
        'click',
        event =>
        {
            const button =
                event.target.closest?.(
                    '[data-geneo-inspector-section]'
                );

            if (
                !button
            || !main.contains(button)
            )
            {
                return;
            }

            const sectionKey =
                button.dataset
                    .geneoInspectorSection
            || '';

            const separatorIndex =
                sectionKey.indexOf(':');

            if (separatorIndex < 1)
            {
                return;
            }

            const context =
                sectionKey.slice(
                    0,
                    separatorIndex
                );

            const id =
                sectionKey.slice(
                    separatorIndex + 1
                );

            if (!context || !id)
            {
                return;
            }

            const section =
                button.closest(
                    '.panel-section'
                );

            const bodyId =
                button.getAttribute(
                    'aria-controls'
                );

            const body =
                bodyId && section
                    ? section.querySelector(
                        `#${CSS.escape(bodyId)}`
                    )
                    : null;

            if (!section || !body)
            {
                return;
            }

            const open =
                !geneoInspectorSectionIsOpen(
                    context,
                    id
                );

            if (
                !state.geneoInspectorSections[
                    context
                ]
            )
            {
                state.geneoInspectorSections[
                    context
                ] = {};
            }

            state.geneoInspectorSections[
                context
            ][id] = open;

            button.setAttribute(
                'aria-expanded',
                String(open)
            );

            section.classList.toggle(
                'is-open',
                open
            );

            body.hidden = !open;
        }
    );
}

function renderGeneographPersonCardSection(
    node
)
{
    return renderGeneographInspectorSection({
        context: 'person',
        id: 'card',
        title: geneoText('inspector.cardLayout'),
        content:
          renderGeneographPersonCardControls({
              scope: 'node',
              node
          })
    });
}

// A canvas setting: a short explanation, and an info tooltip for any details.
function renderGeneoCanvasSetting({ id, attributes, label, help, detailsHtml = '' })
{
    return `<div class="geneo-canvas-setting">
      <label class="geneo-check"><input type="checkbox" ${attributes}>
        <span>${escapeHtml(label)}<small class="geneo-check-help">${escapeHtml(help)}</small></span>
      </label>
      ${detailsHtml ? `<button class="geneo-setting-info" type="button" aria-label="${escapeHtml(geneoText('inspector.moreAbout', { setting: label }))}"
        aria-describedby="geneoSettingInfo-${id}">${icon.info}</button>
      <div class="geneo-setting-tooltip" id="geneoSettingInfo-${id}" role="tooltip">${detailsHtml}</div>` : ''}
    </div>`;
}

function renderGeneoLinkIndicatorLegend()
{
    return `<ul>${[['linked', 'linked'], ['differs', 'differs'], ['attention', 'attention'], ['board', 'canvasOnly']].map(([status, key]) =>
        `<li data-geneo-link-legend="${status}">${escapeHtml(geneoText('inspector.linkLegend.' + key))}</li>`).join('')}</ul>
      <p>${escapeHtml(geneoText('inspector.objectOverrideHelp'))}</p>`;
}

function renderGeneoShadowControl(scope, enabled)
{
    if (scope === 'canvas') return renderGeneoCanvasSetting({ id: 'shadow', attributes: `data-geneo-shadow="canvas" ${enabled ? 'checked' : ''}`,
        label: geneoText('inspector.shadow'), help: geneoText('inspector.shadowHelp'),
        detailsHtml: escapeHtml(geneoText('inspector.objectOverrideHelp')) });
    return `<label class="geneo-check geneo-shadow-control">
      <input type="checkbox" data-geneo-shadow="${scope}" ${enabled === true ? 'checked' : ''}
        ${enabled === null ? 'data-mixed="true" aria-checked="mixed"' : ''}>
      <span>${escapeHtml(geneoText('inspector.shadow'))}${enabled === null ? ` · ${escapeHtml(geneoText('sidebar.mixed'))}` : ''}
      </span>
    </label>`;
}

// Whether objects follow the canvas link indicator setting or override it.
function renderGeneoLinkIndicatorControl(scope, nodes)
{
    if (!nodes.length || !nodes.every(node => geneoSupportsLinkIndicator(node.type))) return '';
    const option = node => ({ true: 'show', false: 'hide' })[geneoLinkIndicatorOverride(node)] || 'canvas';
    const current = nodes.every(node => option(node) === option(nodes[0])) ? option(nodes[0]) : '';
    return `<label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('inspector.linkIndicator'))}</span>
      <span class="common-select-shell"><select class="common-select" data-geneo-link-indicator="${scope}">
        ${current ? '' : `<option value="" selected>${escapeHtml(geneoText('sidebar.mixed'))}</option>`}
        ${[['canvas', geneoText(selectedGeneographDiagram().canvas.linkIndicators
                ? 'inspector.linkIndicatorCanvasShown' : 'inspector.linkIndicatorCanvasHidden')],
            ['show', geneoText('inspector.linkIndicatorShow')], ['hide', geneoText('inspector.linkIndicatorHide')]]
            .map(([value, label]) => `<option value="${value}" ${current === value ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
      </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span></label>`;
}

function renderGeneoPersonAppearanceControls({ scope, id, appearance, radius })
{
    const boardDefault = scope === 'card-default';

    return `
      <div class="geneo-person-appearance-controls">
        ${['fill', 'stroke', 'text'].map(property => renderGeneoPaintControl({
            scope, id, property
        })).join('')}
        ${boardDefault ? '' : renderGeneoContrastWarning(getGeneographNode(id))}
        <div class="geneo-card-default-dimensions">
          <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('width', ['person']))}</span>
            <input class="geneo-input" type="number" min="1" max="12" step="1"
              value="${appearance.strokeWidth}" ${boardDefault
                ? `data-geneo-card-default-stroke-width="${id}"`
                : 'data-geneo-stroke-width="node"'}>
          </label>
          <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('pattern', ['person']))}</span>
            <span class="common-select-shell">
              <select class="common-select" ${boardDefault
                ? `data-geneo-card-default-stroke-pattern="${id}"`
                : 'data-geneo-stroke-pattern="node"'} ${appearance.stroke.enabled ? '' : 'disabled'}>
                <option value="solid" ${appearance.strokePattern === 'solid' ? 'selected' : ''}>${escapeHtml(geneoText('patterns.solid'))}</option>
                <option value="dashed" ${appearance.strokePattern === 'dashed' ? 'selected' : ''}>${escapeHtml(geneoText('patterns.dashed'))}</option>
              </select>
              <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
            </span>
          </label>
        </div>
        <div class="geneo-person-card-radius-row">
          <label class="geneo-field" for="geneoPersonCardRadius-${id}"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span>
            <span class="geneo-selection-help">0–32 px</span>
          </label>
          <input class="geneo-input" id="geneoPersonCardRadius-${id}"
            type="number" min="0" max="32" step="1" value="${radius}"
            ${boardDefault
                ? `data-geneo-card-default-radius="${id}"`
                : `data-geneo-person-card-radius="node" data-geneo-person-card-node="${escapeHtml(id)}"`}>
        </div>
        ${scope === 'node' ? renderGeneoShadowControl('node', geneoEffectiveNodeShadow(getGeneographNode(id), selectedGeneographDiagram(), appearance.fill))
            + renderGeneoLinkIndicatorControl('node', [getGeneographNode(id)]) : ''}
      </div>`;
}

function renderGeneoCardDefaultAppearance()
{
    const diagram = selectedGeneographDiagram();
    const colored = diagram.canvas.colorPersonCardsByGender;
    const genders = colored ? ['male', 'female', 'unknown'] : ['neutral'];
    return `
      <label class="geneo-check geneo-gender-color-toggle">
        <input type="checkbox" data-geneo-person-gender-colors ${colored ? 'checked' : ''}>
        <span>${escapeHtml(geneoText('inspector.colorByGender'))}</span>
      </label>
      ${genders.map(gender => {
        const appearance = diagram.cardAppearanceDefaults[gender];
        return `<div class="geneo-card-default-group" role="group" aria-label="${escapeHtml(geneoGenderLabel(gender))}">
          ${colored ? `<h3>${escapeHtml(geneoGenderLabel(gender))}</h3>` : ''}
          ${renderGeneoPersonAppearanceControls({
              scope: 'card-default', id: gender, appearance,
              radius: appearance.cornerRadius
          })}
        </div>`;
      }).join('')}`;
}

function renderGeneographInspector()
{
    if (state.geneoInspectorCollapsed)
    {
        return `
          <aside class="geneo-inspector collapsed">
            <button
              class="
                people-collapse-button
                person-sidebar-restore-button
                sidebar-toggle-icon
                sidebar-toggle-icon-restore
              "
              type="button"
              data-geneo-inspector-toggle
              aria-label="${escapeHtml(geneoText('inspector.open'))}"
              aria-expanded="false">
              ${icon.doublechevronSidebar}
            </button>
          </aside>
        `;
    }

    const selectedNodes =
        selectedGeneographNodes();

    const selectedConnections =
        selectedGeneographConnections();

    if (
        selectedNodes.length
        + selectedConnections.length
        > 1
    )
    {
        return renderGeneographMultiSelectionInspector(
            selectedNodes,
            selectedConnections
        );
    }

    const node =
        selectedGeneographNode();

    const connection =
        selectedGeneographConnection();

    if (connection)
    {
        return renderGeneographConnectionInspector(
            connection
        );
    }

    if (node)
    {
        return renderGeneographNodeInspector(
            node
        );
    }

    const board = selectedGeneographBoard();
    const canvas =
        selectedGeneographDiagram().canvas;
    const highlight = geneoCanvasRuntime.objectHighlight || 'none';
    const appearanceContent = `
        ${renderGeneoPaintControl({
            scope: 'canvas',
            property: 'background'
        })}
        <div class="geneo-field">
          <span class="geneo-field-label">
            ${escapeHtml(geneoText('inspector.backgroundPattern'))}
          </span>

          <div
            class="geneo-background-pattern"
            role="group"
            aria-label="${escapeHtml(geneoText('inspector.backgroundPattern'))}">
            ${['dots', 'grid', 'clear']
                .map(pattern =>
                {
                    const label =
                        pattern === 'clear'
                            ? geneoText('inspector.noPattern')
                            : geneoText('inspector.patterns.' + pattern);

                    return `
                  <button
                    type="button"
                    data-geneo-background-pattern="${pattern}"
                    aria-pressed="${
                        canvas.backgroundPattern
                      === pattern
                    }">
                    <span class="geneo-pattern-preview pattern-${pattern}" style="background-color:${geneoPaintCssColor(canvas.backgroundPaint)}" aria-hidden="true"></span>
                    ${escapeHtml(
                        label
                    )}
                  </button>
                `;
                })
                .join('')}
          </div>
        </div>

        ${renderGeneoCanvasSetting({ id: 'snap', attributes: `data-geneo-snap ${canvas.snapToGrid ? 'checked' : ''}`,
            label: geneoText('inspector.snapToGrid'), help: geneoText('inspector.snapToGridHelp') })}
        ${renderGeneoCanvasSetting({ id: 'semanticZoom', attributes: `data-geneo-semantic-zoom ${canvas.semanticZoom !== false ? 'checked' : ''}`,
            label: geneoText('inspector.semanticZoom'), help: geneoText('inspector.semanticZoomHelp'),
            detailsHtml: escapeHtml(geneoText('inspector.semanticZoomDetails')) })}
        ${renderGeneoShadowControl('canvas', canvas.shadowEnabled)}
        ${renderGeneoCanvasSetting({ id: 'sockets', attributes: `data-geneo-sockets ${canvas.alwaysShowSockets ? 'checked' : ''}`,
            label: geneoText('inspector.alwaysShowSockets'), help: geneoText('inspector.alwaysShowSocketsHelp') })}
        ${renderGeneoCanvasSetting({ id: 'linkIndicators', attributes: `data-geneo-link-indicators ${canvas.linkIndicators ? 'checked' : ''}`,
            label: geneoText('inspector.linkIndicators'), help: geneoText('inspector.linkIndicatorsHelp'),
            detailsHtml: renderGeneoLinkIndicatorLegend() })}
        <div class="geneo-field">
          <label for="geneoObjectHighlight">${escapeHtml(geneoText('inspector.highlightObjects'))}</label>
          <div class="common-select-shell">
            <select class="common-select" id="geneoObjectHighlight" data-geneo-object-highlight>
              ${[
                  ['none', geneoText('inspector.highlight.none')], ['person', geneoText('itemFilter.types.person')], ['linked', geneoText('inspector.highlight.linkedPeople')],
                  ['unlinked', geneoText('inspector.highlight.unlinkedPeople')], ['image', geneoText('itemFilter.types.image')], ['place', geneoText('itemFilter.types.place')],
                  ['sticky', geneoText('itemFilter.types.sticky')], ['text', geneoText('node.text')], ['shape', geneoText('itemFilter.types.shape')],
                  ['drawing', geneoText('itemFilter.types.drawing')], ['panel', geneoText('itemFilter.types.panel')]
              ].map(([value, label]) => `<option value="${value}" ${highlight === value ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
            </select>
            <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
          </div>
        </div>
      `;

    return `
        <aside class="geneo-inspector">
          <div class="geneo-inspector-body">
            ${renderGeneographInspectorHeader(
                geneoBoardDisplayTitle(board),
                geneoText('inspector.boardAppearanceAndBehavior'),
                '',
                null,
                'board'
            )}

            ${renderGeneographInspectorSection({
                context: 'canvas',
                id: 'appearance',
                title: geneoText('inspector.canvasAppearance'),
                content: appearanceContent
            })}

            ${renderGeneographInspectorSection({
                context: 'canvas',
                id: 'cardAppearance',
                title: geneoText('inspector.defaultCardAppearance'),
                content: renderGeneoCardDefaultAppearance()
            })}

            ${renderGeneographInspectorSection({
                context: 'canvas',
                id: 'personCards',
                title: geneoText('inspector.defaultCardLayout'),
                content:
                renderGeneographPersonCardControls({
                    scope: 'board'
                })
            })}
            ${renderGeneographInspectorSection({
                context: 'canvas',
                id: 'connectionDefaults',
                title: geneoText('inspector.defaultConnectionAppearance'),
                content: renderGeneoConnectionStyleFields(selectedGeneographDiagram().connectionDefaults, 'default')
            })}
            <div class="geneo-canvas-reset">
              <button class="button secondary" type="button" data-geneo-reset-canvas-defaults>${escapeHtml(geneoText('inspector.resetDefaults'))}</button>
            </div>
          </div>
        </aside>
      `;
}

function geneoSharedPersonCardValue(
    nodes,
    getter
)
{
    if (!nodes.length)
    {
        return null;
    }

    const values =
        nodes.map(
            node =>
                getter(
                    geneoPersonCardEffectiveSettings(
                        node
                    )
                )
        );

    return values.every(
        value =>
            value === values[0]
    )
        ? values[0]
        : null;
}

function geneoSharedPersonPaintValue(nodes, property, field)
{
    if (!nodes.length) return null;
    const values = nodes.map(node =>
        geneoResolveVisibleNodeAppearance(node)?.[property]?.[field]);
    return values.every(value => value === values[0]) ? values[0] : null;
}

function renderGeneographPersonMultiAppearance(nodes)
{
    const visible = nodes.map(node => geneoResolveVisibleNodeAppearance(node));
    const shared = key => {
        const values = visible.map(appearance => appearance[key]);
        return values.every(value => value === values[0]) ? values[0] : null;
    };
    const paintRow = property => {
        const color = geneoSharedPersonPaintValue(nodes, property, 'color');
        const opacity = geneoSharedPersonPaintValue(nodes, property, 'opacity');
        const enabled = geneoSharedPersonPaintValue(nodes, property, 'enabled');
        const label = geneoPaintSubjectLabel(geneoPaintSubject(property, ['person']));
        return `<div class="geneo-paint-row geneo-person-multi-paint-row ${enabled === false ? 'is-none' : ''}"
          data-geneo-person-multi-paint-row="${property}" data-geneo-paint-scope="person-multi" data-geneo-paint-property="${property}">
          <div class="geneo-paint-row-heading">
            <span class="geneo-paint-heading-copy"><span class="geneo-paint-label">${escapeHtml(label)}</span>
              ${enabled === null ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.mixed'))}</span>` : ''}
              ${enabled === false ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.none'))}</span>` : ''}
            </span>
            ${property === 'text' ? '' : `<button class="geneo-paint-action" type="button"
              data-geneo-person-multi-paint-toggle="${property}">${escapeHtml(enabled === false ? geneoText('paint.restore') : geneoText('paint.remove'))}</button>`}
          </div>
          <div class="geneo-paint-controls">
            <button class="geneo-paint-swatch geneo-multi-paint-swatch ${color === null ? 'is-mixed' : ''}"
              type="button" data-geneo-paint-open style="${geneoPaintSwatchStyle({ color: color || '#FFFFFF', opacity: opacity ?? 100, enabled: enabled ?? true })}"
              title="${escapeHtml(color === null ? geneoText('sidebar.mixed') : color)}" aria-label="${escapeHtml(geneoText('paint.colorOf', { label }))}"
              aria-haspopup="dialog" aria-expanded="false" ${enabled === false ? 'disabled' : ''}><span aria-hidden="true"></span></button>
            <input class="geneo-paint-hex" type="text" maxlength="7" spellcheck="false"
              value="${color || ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"
              data-geneo-person-multi-paint-hex="${property}"
              aria-label="${escapeHtml(geneoText('paint.hexColorOf', { label }))}" ${enabled === false ? 'disabled' : ''}>
            <label class="geneo-paint-opacity-number">
              <input type="number" min="0" max="100" step="1" value="${opacity ?? ''}"
                placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"
                data-geneo-person-multi-paint-opacity="${property}"
                aria-label="${escapeHtml(geneoText('paint.opacityOf', { label }))}" ${enabled === false ? 'disabled' : ''}>
              <span aria-hidden="true">%</span>
            </label>
          </div>
        </div>`;
    };
    const width = shared('strokeWidth');
    const pattern = shared('strokePattern');
    const radius = geneoSharedPersonCardValue(nodes, settings => settings.cornerRadius);
    return renderGeneographInspectorSection({
        context: 'multi', id: 'appearance', title: geneoText('inspector.cardAppearance'),
        content: `<div class="geneo-person-appearance-controls">
          ${['fill', 'stroke', 'text'].map(paintRow).join('')}
          <div class="geneo-card-default-dimensions">
            <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('width', ['person']))}</span>
              <input class="geneo-input" type="number" min="1" max="12" step="1"
                value="${width ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"
                data-geneo-person-multi-appearance="strokeWidth">
            </label>
            <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('pattern', ['person']))}</span>
              <span class="common-select-shell">
                <select class="common-select" data-geneo-person-multi-appearance="strokePattern"
                  ${visible.every(appearance => !appearance.stroke.enabled) ? 'disabled' : ''}>
                  ${pattern === null ? `<option value="" selected>${escapeHtml(geneoText('sidebar.mixed'))}</option>` : ''}
                  <option value="solid" ${pattern === 'solid' ? 'selected' : ''}>${escapeHtml(geneoText('patterns.solid'))}</option>
                  <option value="dashed" ${pattern === 'dashed' ? 'selected' : ''}>${escapeHtml(geneoText('patterns.dashed'))}</option>
                </select>
                <span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </span>
            </label>
          </div>
          <div class="geneo-person-card-radius-row">
            <label class="geneo-field" for="geneoPersonMultiRadius"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span>
              <span class="geneo-selection-help">0–32 px</span>
            </label>
            <input class="geneo-input" id="geneoPersonMultiRadius" type="number" min="0" max="32" step="1"
              value="${radius ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"
              data-geneo-person-multi-appearance="cornerRadius">
          </div>
          ${renderGeneoShadowControl('person-multi', geneoSharedNodeShadow(nodes, selectedGeneographDiagram(), node => geneoResolveVisibleNodeAppearance(node).fill))}
          ${renderGeneoLinkIndicatorControl('person-multi', nodes)}
        </div>
        <button class="button secondary geneo-apply-gender" type="button"
          data-geneo-person-multi-apply-gender>${escapeHtml(geneoText('inspector.applyGenderColor'))}</button>`
    });
}

function renderGeneographPersonMultiSelectionControls(
    nodes
)
{
    const options = geneoPersonCardControlOptions();
    const styles = nodes.map(node => geneoPersonCardEffectiveSettings(node).style);
    const style = geneoSharedPersonCardValue(nodes, settings => settings.style);
    const sharedSetting = key => geneoSharedPersonCardValue(nodes, settings => settings[key]);
    const select = (key, label, disabled = false) => {
        const value = key === 'photoSize'
            ? geneoSharedPersonCardValue(nodes.filter((node, index) => styles[index] !== 'compact'),
                settings => settings.photoSize)
            : sharedSetting(key);
        return `<div class="geneo-field"><label for="geneoMultiCard-${key}">${escapeHtml(label)}</label>
          <span class="common-select-shell"><select class="common-select" id="geneoMultiCard-${key}"
            data-geneo-person-multi-setting="${key}" ${disabled ? 'disabled' : ''}>
            ${value === null ? `<option value="" selected>${escapeHtml(geneoText('sidebar.mixed'))}</option>` : ''}
            ${options[key].map(([optionValue, optionLabel]) =>
                `<option value="${optionValue}" ${value === optionValue ? 'selected' : ''}>${escapeHtml(optionLabel)}</option>`).join('')}
          </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
        </div>`;
    };
    const fields = Object.entries(geneoPersonCardFieldLabels())
        .filter(([field]) => styles.every(cardStyle => geneoPersonCardFieldSupported(cardStyle, field)))
        .map(([field, label]) => {
            const value = geneoSharedPersonCardValue(nodes, settings => settings.fields[field]);
            return `<label class="geneo-check"><input type="checkbox"
              data-geneo-person-multi-field="${field}" data-mixed="${value === null}"
              ${value === true ? 'checked' : ''}>${escapeHtml(label)}</label>`;
        }).join('');
    const typography = Object.entries(GENEO_PERSON_CARD_FONT_RANGES).map(([key, [min, max]]) => {
        const value = sharedSetting(key);
        const label = key === 'nameFontSize' ? geneoText('inspector.nameSize') : geneoText('inspector.detailsSize');
        const resettable = nodes.some(node => geneoValidPersonCardFontSize(key,
            node.personCard?.styleSettings?.[geneoPersonCardEffectiveSettings(node).style]?.[key]));
        return `<div class="geneo-person-font-field">
          <label class="geneo-person-font-label" for="geneoMulti-${key}"><span class="geneo-setting-label">${escapeHtml(label)}</span>
            <span class="geneo-selection-help">${min}–${max} px</span></label>
          <div class="geneo-person-font-control">
          <button class="geneo-person-font-reset" type="button" data-geneo-person-font-multi-reset="${key}" ${resettable ? '' : 'disabled'}>${escapeHtml(geneoText('crop.reset'))}</button>
          <input class="geneo-input" id="geneoMulti-${key}" type="number" min="${min}" max="${max}" step="1"
            value="${value ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-person-font="${key}" data-geneo-person-font-scope="multi"></div></div>`;
    }).join('');

    return renderGeneographInspectorSection({
        context: 'multi', id: 'personCards', title: geneoText('inspector.cardLayout'),
        content: `<div class="geneo-person-card-controls">
          <div class="geneo-person-card-control-group">
            <strong class="geneo-person-card-group-title">${escapeHtml(geneoText('inspector.cardStyle'))}</strong>
            ${renderGeneographPersonCardStylePicker({ scope: 'multi', settings: { style } })}
            ${style === null ? `<span class="geneo-selection-help">${escapeHtml(geneoText('sidebar.mixed'))}</span>` : ''}
          </div>
          <div class="geneo-person-card-control-group">
            <strong class="geneo-person-card-group-title">${escapeHtml(geneoText('inspector.formatting'))}</strong>
            <div class="geneo-person-card-setting-grid">
              ${select('nameFormat', geneoText('inspector.nameFormat'))}
              ${select('dateFormat', geneoText('inspector.dateFormat'), nodes.every(node => !geneoPersonCardEffectiveSettings(node).fields.dates))}
              ${styles.some(cardStyle => cardStyle !== 'compact')
                  ? select('photoSize', geneoText('inspector.photoSize'), nodes.every(node => node.type !== 'person' || geneoPersonCardEffectiveSettings(node).style === 'compact' || !geneoPersonCardEffectiveSettings(node).fields.photo)) : ''}
              ${styles.every(cardStyle => ['details', 'chart', 'compact'].includes(cardStyle))
                  ? select('photoAlignment', geneoText('inspector.photoAlignment'), nodes.every(node => !geneoPersonCardEffectiveSettings(node).fields.photo)) : ''}
              ${style === 'details' ? `${select('nameAlignment', geneoText('inspector.nameAlignment'))}${select('alignment', geneoText('inspector.detailsAlignment'))}` : ''}
              ${['chart', 'compact', 'portrait'].includes(style) ? select('alignment', geneoText('inspector.textAlignment')) : ''}
            </div>
          </div>
          <div class="geneo-person-card-control-group">
            <strong class="geneo-person-card-group-title">${escapeHtml(geneoText('inspector.displayedInformation'))}</strong>
            <div class="geneo-person-card-options">${fields}</div>
          </div>
          <div class="geneo-person-card-control-group"><strong class="geneo-person-card-group-title">${escapeHtml(geneoText('inspector.typography'))}</strong>
            ${typography}</div>
        </div>`
    });
}

function geneoSharedConnectionValue(connections, getter)
{
    if (!connections.length) return null;
    const values = connections.map(getter);
    return values.every(value => value === values[0]) ? values[0] : null;
}

function geneoCommitMultiConnectionAppearance(key, value)
{
    const connections = selectedGeneographConnections();
    const diagram = selectedGeneographDiagram();
    if (!diagram || !connections.length) return;
    const eligible = key === 'arrows' ? connections.every(connection => connection.kind === 'visual')
        : key === 'showRelationshipDates' ? connections.every(connection => connection.kind === 'family-partner') : true;
    if (!eligible || connections.every(connection =>
        (key === 'showRelationshipDates' ? geneoEffectiveShowRelationshipDates(connection)
            : geneoEffectiveConnectionStyle(connection)[key]) === value)) return;
    geneoPushHistory();
    connections.forEach(connection =>
    {
        if (key === 'showRelationshipDates')
        {
            if (value === diagram.connectionDefaults.showRelationshipDates) delete connection.showRelationshipDates;
            else connection.showRelationshipDates = value;
        }
        else
        {
            connection.style ||= {};
            if (value === diagram.connectionDefaults[key]) delete connection.style[key];
            else connection.style[key] = value;
        }
    });
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

function geneoCommitMultiConnectionPaint(field, value)
{
    const connections = selectedGeneographConnections();
    const diagram = selectedGeneographDiagram();
    if (!diagram || !connections.length) return;
    if (connections.every(connection => geneoEffectiveConnectionStyle(connection).line[field] === value)) return;
    geneoPushHistory();
    connections.forEach(connection =>
    {
        const line = { ...geneoEffectiveConnectionStyle(connection).line, [field]: value };
        connection.style ||= {};
        if (['color', 'opacity', 'enabled'].every(key => line[key] === diagram.connectionDefaults.line[key])) delete connection.style.line;
        else connection.style.line = line;
    });
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

function renderGeneoConnectionTypeRow(connections)
{
    const visual = connections.every(connection => connection.kind === 'visual');
    const mixed = !visual && connections.some(connection => connection.kind === 'visual');
    const label = mixed ? 'sidebar.mixed' : visual ? 'connect.purpose.visual' : 'inspector.familyRelationship';
    const action = !visual ? geneoText('makeVisual.confirm')
        : geneoFamilyLineChoices(connections).length ? geneoText('makeFamily.action') : '';
    const button = visual
        ? `<button class="geneo-type-convert" type="button" data-geneo-make-family aria-haspopup="menu" aria-expanded="false">${escapeHtml(action)}${icon.chevron}</button>`
        : `<button class="geneo-type-convert" type="button" data-geneo-make-visual>${escapeHtml(action)}</button>`;
    return `<div class="geneo-connection-type-row"><span class="geneo-connection-type-label">${visual ? icon.link : icon.tree}<span>${escapeHtml(geneoText(label))}</span></span>
      ${action ? `<span class="geneo-connection-convert">${button}
        <button class="geneo-setting-info" type="button" aria-label="${escapeHtml(geneoText('inspector.moreAbout', { setting: action }))}"
          aria-describedby="geneoConnectionTypeHelp">${icon.help}</button>
        <span class="geneo-setting-tooltip" id="geneoConnectionTypeHelp" role="tooltip">${escapeHtml(geneoText(visual ? 'makeFamily.help' : 'makeVisual.help'))}</span></span>` : ''}</div>`;
}

function renderGeneographMultiConnectionAppearance(connections, mixed = false)
{
    const shared = getter => geneoSharedConnectionValue(connections, getter);
    const styleValue = key => shared(connection => geneoEffectiveConnectionStyle(connection)[key]);
    const pattern = styleValue('pattern');
    const width = styleValue('width');
    const radius = styleValue('cornerRadius');
    const color = shared(connection => geneoEffectiveConnectionStyle(connection).line.color);
    const opacity = shared(connection => geneoEffectiveConnectionStyle(connection).line.opacity);
    const enabled = shared(connection => geneoEffectiveConnectionStyle(connection).line.enabled);
    const visualOnly = connections.every(connection => connection.kind === 'visual');
    const partnerOnly = connections.every(connection => connection.kind === 'family-partner');
    const arrows = visualOnly ? styleValue('arrows') : null;
    const dates = partnerOnly ? shared(connection => geneoEffectiveShowRelationshipDates(connection)) : null;
    return renderGeneographInspectorSection({
        context: 'multi', id: mixed ? 'connectionAppearance' : 'appearance', title: geneoText('inspector.appearance'),
        content: `${renderGeneoConnectionTypeRow(connections)}<div class="geneo-connection-style-fields" data-geneo-connection-fields="multi">
          <div class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('controls.pattern'))}</span>
            <button type="button" class="geneo-connection-default-pattern" data-geneo-connection-multi-pattern
              aria-label="${escapeHtml(`${geneoText('controls.pattern')}: ${pattern ? geneoPatternLabel(pattern) : geneoText('sidebar.mixed')}`)}"
              aria-haspopup="menu" aria-expanded="false">${pattern ? renderGeneoConnectionLineSample(pattern) : escapeHtml(geneoText('sidebar.mixed'))}<span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></button>
          </div>
          <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.width'))}</span>
            <span class="geneo-number-unit"><input class="geneo-input" type="number" min="1" max="12" step="1"
              value="${width ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-connection-multi-width><span aria-hidden="true">px</span></span>
          </label>
          <div class="geneo-paint-row geneo-person-multi-paint-row ${enabled === false ? 'is-none' : ''}" data-geneo-connection-multi-paint-row data-geneo-paint-scope="connection-multi" data-geneo-paint-property="line">
            <div class="geneo-paint-row-heading"><span class="geneo-paint-heading-copy"><span class="geneo-paint-label">${escapeHtml(geneoText('sidebar.connectionColor'))}</span>
              ${enabled === null ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.mixed'))}</span>` : ''}
              ${enabled === false ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.none'))}</span>` : ''}</span>
              <button class="geneo-paint-action" type="button" data-geneo-connection-multi-paint-toggle>${escapeHtml(enabled === false ? geneoText('paint.restore') : geneoText('paint.remove'))}</button></div>
            <div class="geneo-paint-controls">
              <button class="geneo-paint-swatch geneo-multi-paint-swatch ${color === null ? 'is-mixed' : ''}" type="button"
                data-geneo-paint-open style="${geneoPaintSwatchStyle({ color: color || '#D9E5E1', opacity: opacity ?? 100, enabled: enabled ?? true })}"
                title="${escapeHtml(color ?? geneoText('sidebar.mixed'))}" aria-label="${escapeHtml(geneoText('sidebar.connectionColor'))}"
                aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true"></span></button>
              <input class="geneo-paint-hex" type="text" maxlength="7" spellcheck="false" value="${color || ''}"
                placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-connection-multi-hex aria-label="${escapeHtml(geneoText('sidebar.connectionColor'))}">
              <label class="geneo-paint-opacity-number"><input type="number" min="0" max="100" step="1"
                value="${opacity ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-connection-multi-opacity
                aria-label="${escapeHtml(geneoText('inspector.lineOpacity'))}"><span aria-hidden="true">%</span></label>
            </div>
          </div>
          ${visualOnly ? `<fieldset class="geneo-connection-arrows"><legend class="geneo-setting-label">${escapeHtml(geneoText('controls.arrowheads'))}</legend>
            <div class="geneo-connection-arrow-options">${GENEO_CONNECTION_ARROWS.map(value => `<label><input type="radio" name="geneo-multi-arrows" value="${value}" data-geneo-connection-multi-arrows ${arrows === value ? 'checked' : ''}><span>${escapeHtml(geneoArrowLabel(value))}</span></label>`).join('')}</div></fieldset>` : ''}
          <div class="geneo-person-card-radius-row geneo-connection-radius-row"><label class="geneo-field" for="geneoConnectionMultiRadius">
            <span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label>
            <input class="geneo-input" id="geneoConnectionMultiRadius" type="number" min="0" max="32" step="1"
              value="${radius ?? ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-connection-multi-radius></div>
        </div>
        ${partnerOnly ? `<label class="geneo-check geneo-connection-date-default"><input type="checkbox" data-geneo-connection-multi-dates ${dates === true ? 'checked' : ''} data-mixed="${dates === null}"><span>${escapeHtml(geneoText('editor.showRelationshipDateOnBoard'))}</span></label>` : ''}`
    });
}

function geneoBulkNodeSupports(node, property)
{
    if (property === 'fontSize') return ['text', 'sticky', 'place'].includes(node.type);
    if (property === 'showIcon') return node.type === 'place';
    if (property === 'fill') return !['image', 'drawing'].includes(node.type);
    if (property === 'text') return !['image', 'shape', 'drawing'].includes(node.type);
    if (property === 'cornerRadius') return node.type !== 'drawing'
        && (node.type !== 'shape' || normalizeGeneographShapeKind(node.shapeKind) !== 'ellipse');
    return true;
}

function geneoBulkNodeValue(node, property, field = '')
{
    if (property === 'cornerRadius') return node.type === 'person'
        ? geneoPersonCardEffectiveSettings(node).cornerRadius : node.appearance.cornerRadius;
    const appearance = node.type === 'person' ? geneoResolveVisibleNodeAppearance(node) : node.appearance;
    return field ? appearance[property][field] : appearance[property];
}

function geneoBulkNodeAppearanceIsDefault(node)
{
    if (node.type !== 'person') return !geneoNodeAppearanceIsDefault(node);
    const appearance = node.appearance || {};
    return ['fill', 'stroke', 'text'].some(key => appearance.paintOverrides?.[key] === true)
        || ['strokeWidth', 'strokePattern'].some(key => appearance.styleOverrides?.[key] === true)
        || appearance.shadowEnabled !== null
        || geneoLinkIndicatorOverride(node) !== null
        || normalizeGeneographPersonCardOverrides(node.personCard).cornerRadius != null;
}

function renderGeneographGenericMultiAppearance(nodes)
{
    const types = nodes.map(node => node.type);
    const shared = (property, field = '') => geneoSharedConnectionValue(nodes,
        node => geneoBulkNodeValue(node, property, field));
    const paintRow = property =>
    {
        if (!nodes.every(node => geneoBulkNodeSupports(node, property))) return '';
        const color = shared(property, 'color');
        const opacity = shared(property, 'opacity');
        const enabled = shared(property, 'enabled');
        const label = geneoPaintSubjectLabel(geneoPaintSubject(property, types));
        return `<div class="geneo-paint-row geneo-person-multi-paint-row ${enabled === false ? 'is-none' : ''}" data-geneo-paint-scope="node-multi" data-geneo-paint-property="${property}">
          <div class="geneo-paint-row-heading"><span class="geneo-paint-heading-copy"><span class="geneo-paint-label">${escapeHtml(label)}</span>
            ${enabled === null ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.mixed'))}</span>` : ''}
            ${enabled === false ? `<span class="geneo-paint-state">${escapeHtml(geneoText('sidebar.none'))}</span>` : ''}</span>
            ${property !== 'text' ? `<button class="geneo-paint-action" type="button" data-geneo-bulk-paint-toggle="${property}">${escapeHtml(enabled === false ? geneoText('paint.restore') : geneoText('paint.remove'))}</button>` : ''}</div>
          <div class="geneo-paint-controls"><button class="geneo-paint-swatch geneo-multi-paint-swatch ${color === null ? 'is-mixed' : ''}" type="button"
            data-geneo-paint-open style="${geneoPaintSwatchStyle({ color: color || '#FFFFFF', opacity: opacity ?? 100, enabled: enabled ?? true })}"
            title="${escapeHtml(color || geneoText('sidebar.mixed'))}" aria-label="${escapeHtml(geneoText('paint.colorOf', { label }))}"
            aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true"></span></button>
            <input class="geneo-paint-hex" type="text" maxlength="7" spellcheck="false" value="${color || ''}" placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"
              data-geneo-bulk-paint-hex="${property}" aria-label="${escapeHtml(geneoText('paint.hexColorOf', { label }))}">
            <label class="geneo-paint-opacity-number"><input type="number" min="0" max="100" step="1" value="${opacity ?? ''}"
              placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-bulk-paint-opacity="${property}" aria-label="${escapeHtml(geneoText('paint.opacityOf', { label }))}"><span aria-hidden="true">%</span></label>
          </div></div>`;
    };
    const width = shared('strokeWidth');
    const pattern = shared('strokePattern');
    const radiusSupported = nodes.every(node => geneoBulkNodeSupports(node, 'cornerRadius'));
    const radius = radiusSupported ? shared('cornerRadius') : null;
    const fontSizeSupported = nodes.every(node => geneoBulkNodeSupports(node, 'fontSize'));
    const fontSize = fontSizeSupported ? shared('fontSize') : null;
    const showIcon = nodes.every(node => geneoBulkNodeSupports(node, 'showIcon')) ? shared('showIcon') : undefined;
    const shapesOnly = nodes.every(node => node.type === 'shape');
    const shapeKind = shapesOnly ? geneoSharedConnectionValue(nodes, node => normalizeGeneographShapeKind(node.shapeKind)) : null;
    return renderGeneographInspectorSection({
        context: 'multi', id: 'appearance', title: geneoText('inspector.appearance'),
        content: `<div class="geneo-person-appearance-controls geneo-bulk-node-appearance">
          ${['fill', 'stroke', 'text'].map(paintRow).join('')}
          <div class="geneo-card-default-dimensions">
            <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('width', types))}</span>
              <input class="geneo-input" type="number" min="1" max="12" step="1" value="${width ?? ''}"
                placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-bulk-appearance="strokeWidth"></label>
            <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoStrokeFieldLabel('pattern', types))}</span>
              <span class="common-select-shell"><select class="common-select" data-geneo-bulk-appearance="strokePattern">
                ${pattern === null ? `<option value="" selected>${escapeHtml(geneoText('sidebar.mixed'))}</option>` : ''}
                <option value="solid" ${pattern === 'solid' ? 'selected' : ''}>${escapeHtml(geneoText('inspector.solid'))}</option>
                <option value="dashed" ${pattern === 'dashed' ? 'selected' : ''}>${escapeHtml(geneoText('inspector.dashed'))}</option>
              </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span></label>
          </div>
          ${radiusSupported ? `<div class="geneo-person-card-radius-row"><label class="geneo-field" for="geneoBulkNodeRadius">
            <span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label>
            <input class="geneo-input" id="geneoBulkNodeRadius" type="number" min="0" max="32" step="1" value="${radius ?? ''}"
              placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-bulk-appearance="cornerRadius"></div>` : ''}
          ${fontSizeSupported ? `<div class="geneo-person-card-radius-row"><label class="geneo-field" for="geneoBulkNodeFontSize">
            <span class="geneo-setting-label">${escapeHtml(geneoText('inspector.fontSize'))}</span><span class="geneo-selection-help">8–72 px</span></label>
            <input class="geneo-input" id="geneoBulkNodeFontSize" type="number" min="8" max="72" step="1" value="${fontSize ?? ''}"
              placeholder="${escapeHtml(geneoText('sidebar.mixed'))}" data-geneo-bulk-appearance="fontSize"></div>` : ''}
          ${showIcon !== undefined ? `<label class="geneo-check"><input type="checkbox" data-geneo-bulk-appearance="showIcon"
            ${showIcon ? 'checked' : ''} data-mixed="${showIcon === null}"><span>${escapeHtml(geneoText('inspector.showIcon'))}</span></label>` : ''}
          ${shapesOnly ? `<label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.shapeType'))}</span>
            <span class="common-select-shell"><select class="common-select" data-geneo-bulk-shape-kind>
              ${shapeKind === null ? `<option value="" selected>${escapeHtml(geneoText('sidebar.mixed'))}</option>` : ''}
              ${GENEO_SHAPE_KINDS.map(shape => `<option value="${shape.id}" ${shapeKind === shape.id ? 'selected' : ''}>${escapeHtml(geneoShapeDisplayLabel(shape.id))}</option>`).join('')}
            </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span></label>` : ''}
          ${renderGeneoShadowControl('bulk', geneoSharedNodeShadow(nodes, selectedGeneographDiagram(), node => node.type === 'person' ? geneoResolveVisibleNodeAppearance(node).fill : node.appearance.fill))}
          ${renderGeneoLinkIndicatorControl('bulk', nodes)}
        </div>`
    });
}

function geneoBulkArrangeRoots(nodes)
{
    const selectedIds = new Set(nodes.map(node => node.id));
    return nodes.filter(node => !geneoNodeHasSelectedAncestor(node, selectedIds)
        && !geneoNodeEffectiveLocked(node));
}

function renderGeneographBulkArrange(nodes, mixed = false)
{
    const roots = geneoBulkArrangeRoots(nodes);
    if (roots.length < 2) return '';
    const diagram = typeof selectedGeneographDiagram === 'function' ? selectedGeneographDiagram() : null;
    const canOrganize = typeof geneoCanOrganizeSelection === 'function'
        && geneoCanOrganizeSelection(nodes, diagram);
    const command = (value, label, iconHtml, disabled = false) => `<button class="geneo-bulk-arrange-button" type="button"
        data-geneo-bulk-arrange="${value}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"
        ${disabled ? 'disabled' : ''}>${iconHtml}</button>`;
    return renderGeneographInspectorSection({
        context: 'multi', id: 'arrange', title: mixed ? geneoText('inspector.arrangeObjects') : geneoText('inspector.arrange'),
        content: `<div class="geneo-bulk-arrange-layout"><div class="geneo-bulk-arrange-group"><span class="geneo-setting-label">${escapeHtml(geneoText('inspector.align'))}</span>
            <div class="geneo-bulk-command-row" role="group" aria-label="${escapeHtml(geneoText('inspector.align'))}">
              <div class="geneo-bulk-command-strip">${[
                ['left', geneoText('inspector.alignLeft'), icon.alignStartVertical], ['centerX', geneoText('inspector.alignCenterX'), icon.alignCenterVertical],
                ['right', geneoText('inspector.alignRight'), icon.alignEndVertical]
              ].map(([value, label, iconHtml]) => command(value, label, iconHtml)).join('')}</div>
              <div class="geneo-bulk-command-strip">${[
                ['top', geneoText('inspector.alignTop'), icon.alignStartHorizontal], ['centerY', geneoText('inspector.alignCenterY'), icon.alignCenterHorizontal],
                ['bottom', geneoText('inspector.alignBottom'), icon.alignEndHorizontal]
              ].map(([value, label, iconHtml]) => command(value, label, iconHtml)).join('')}</div>
            </div></div>
          <div class="geneo-bulk-arrange-group"><span class="geneo-setting-label">${escapeHtml(geneoText('inspector.layout'))}</span>
            <div class="geneo-bulk-command-strip" role="group" aria-label="${escapeHtml(geneoText('inspector.layout'))}">
              ${command('distributeGrid', geneoText('inspector.distributeGrid'), icon.grid)}
              ${command('organize', geneoText('inspector.organize'), icon.treeOutline, !canOrganize)}</div></div></div>`
    });
}

function renderGeneographBulkActions(nodes, connections)
{
    const targets = geneoObjectGroupNodes(nodes.map(node => node.id));
    const selected = [...targets, ...connections];
    const allVisible = selected.every(item => item.visible !== false);
    const allUnlocked = targets.length && targets.every(node => !node.locked);
    const visibleAction = allVisible ? 'hide' : 'show';
    const lockAction = allUnlocked ? 'lock' : 'unlock';
    const button = (action, label, iconHtml) => `<button type="button" data-geneo-bulk-action="${action}"
        aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${iconHtml}</button>`;
    return `<div class="geneo-inspector-header-actions geneo-bulk-header-actions">
      ${!nodes.length ? '' : button(lockAction, connections.length
        ? (lockAction === 'lock' ? geneoText('inspector.lockSelectedObjects') : geneoText('inspector.unlockSelectedObjects'))
        : (lockAction === 'lock' ? geneoText('inspector.lockSelected') : geneoText('inspector.unlockSelected')), lockAction === 'lock' ? icon.unlock : icon.lock)}
      ${button(visibleAction, visibleAction === 'show' ? geneoText('inspector.showSelected') : geneoText('inspector.hideSelected'), visibleAction === 'show' ? icon.eyeOff : icon.eye)}
    </div>`;
}

function renderGeneographMultiSelectionInspector(
    nodes,
    connections = []
)
{
    const labels = [
        ...nodes.map(
            geneoNodeTitle
        ),

        ...connections.map(
            geneoConnectionLabel
        )
    ];

    const mixed = Boolean(nodes.length && connections.length);
    const selectionGroup = (title, names) => `<div class="geneo-selection-group">
        <strong class="geneo-setting-label">${escapeHtml(title)} (${names.length})</strong>
        <ul class="geneo-selection-list">${names.slice(0, 6).map(name => `<li>${escapeHtml(name)}</li>`).join('')}</ul>
        ${names.length > 6 ? `<p class="geneo-selection-more">${escapeHtml(geneoText('inspector.andCountMore', { count: names.length - 6 }))}</p>` : ''}
      </div>`;

    const peopleOnly =
        nodes.length > 0
        && nodes.every(
            node =>
                node.type === 'person'
        );
    const selectionContent = `
        ${nodes.length ? selectionGroup(geneoText('inspector.objects'), nodes.map(geneoNodeTitle)) : ''}
        ${connections.length ? selectionGroup(geneoText('itemFilter.connections'), connections.map(geneoConnectionLabel)) : ''}
        <p class="geneo-selection-help">
          ${escapeHtml(geneoText('inspector.dragASelectedObjectOrConnector'))}
        </p>
      `;
    const objectSettings = nodes.length ? `
        ${renderGeneographBulkArrange(nodes, mixed)}
        ${peopleOnly ? `${renderGeneographPersonMultiAppearance(nodes)}
            ${renderGeneographPersonMultiSelectionControls(nodes)}
            <div class="geneo-inspector-reset"><button class="button secondary" type="button"
              data-geneo-person-multi-reset ${nodes.some(geneoPersonHasResettableSettings) ? '' : 'disabled'}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>`
            : `${renderGeneographGenericMultiAppearance(nodes)}
              <div class="geneo-inspector-reset"><button class="button secondary" type="button"
                data-geneo-bulk-node-reset ${nodes.some(geneoBulkNodeAppearanceIsDefault) ? '' : 'disabled'}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>`}
      ` : '';
    const connectionSettings = connections.length ? `${renderGeneographMultiConnectionAppearance(connections, mixed)}
        <div class="geneo-inspector-reset"><button class="button secondary" type="button"
          data-geneo-connection-multi-reset-default ${connections.some(connection => Object.keys(connection.style || {}).length || connection.showRelationshipDates !== undefined) ? '' : 'disabled'}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>` : '';
    const scope = (title, count, content) => `<div class="geneo-mixed-selection-scope">
        <h3 class="geneo-mixed-selection-scope-title">${escapeHtml(title)} (${count})</h3>${content}
      </div>`;

    return `
        <aside class="geneo-inspector">
          <div class="geneo-inspector-body">
            ${renderGeneographInspectorHeader(
                geneoText('inspector.countItemsSelected', { count: labels.length }),
                geneoText('inspector.multipleSelection'),
                icon.cursorSelect,
                null,
                'node',
                renderGeneographBulkActions(nodes, connections)
            )}

            ${renderGeneographInspectorSection({
                context: 'multi',
                id: 'selection',
                title: geneoText('inspector.selection'),
                content: selectionContent
            })}

            ${mixed ? scope(geneoText('inspector.objects'), nodes.length, objectSettings) + scope(geneoText('itemFilter.connections'), connections.length, connectionSettings)
                : objectSettings + connectionSettings}

            ${renderGeneographInspectorDangerAction(
                geneoText('inspector.deleteSelected')
            )}
          </div>
        </aside>
      `;
}

function renderGeneographPersonInspectorContent(
    person,
    node
)
{
    const birthPlace =
        geneoPersonPlaceLabel(
            person?.birth,
            person,
            'birth'
        );

    const deathPlace =
        person?.livingStatus
        === 'Deceased'
            ? geneoPersonPlaceLabel(
                person?.death,
                person,
                'death'
            )
            : '';

    const maiden =
        person?.gender === 'female'
            ? geneoPersonDisplayNames(
                person || {}
            ).maiden
            : '';

    const details = [
        birthPlace
            ? [
                geneoText('cardFields.birthPlace'),
                birthPlace
            ]
            : null,

        deathPlace
            ? [
                geneoText('cardFields.deathPlace'),
                deathPlace
            ]
            : null
    ].filter(Boolean);

    const avatar = geneoPersonAvatarModel(person);
    const subtitle = [geneoGenderLabel(person?.gender), geneoLivingStatusLabel(person?.livingStatus || 'Unknown')].join(' · ');
    return `
        <div class="geneo-person-inspector-hero${details.length ? ' has-places' : ''}">
          ${renderPersonAvatar(avatar, 'geneo-inspector-person-avatar', {
            preferCrop: avatar.hasBoardPhoto,
            faceRegionOverride: avatar.photoRegion,
            overlayHtml: renderGeneographAvatarAction(node, person, 'inspector')
        })}
          <div class="geneo-person-inspector-identity">
            <div class="geneo-person-inspector-name" title="${escapeHtml(maiden ? `${geneoPersonDisplayName(person)} (${maiden})` : geneoPersonDisplayName(person))}">
              <strong>${escapeHtml(geneoPersonDisplayName(person))}</strong>${maiden ? ` <span class="geneo-person-inspector-maiden">(${escapeHtml(maiden)})</span>` : ''}
            </div>
            <span>${escapeHtml(subtitle)}</span>
            <span>${escapeHtml(geneoPersonLifeDates(person))}</span>
          </div>
        </div>
        ${details.length ? `<dl class="geneo-person-summary">
          ${details
                .map(
                    ([
                        label,
                        value
                    ]) => `
                <div>
                  <dt>
                    ${escapeHtml(label)}
                  </dt>

                  <dd>
                    ${escapeHtml(value)}
                  </dd>
                </div>
              `
                )
                .join('')}
        </dl>` : ''}
      `;
}

function renderGeneographPersonTreeLinkSection(
    person
)
{
    const linkedPerson =
        person?.treePersonId
            ? getPerson(
                person.treePersonId
            )
            : null;
    const validLink = linkedPerson && !linkedPerson.deleted && linkedPerson.projectId === currentProjectId();

    const content =
        validLink
            ? (() =>
            {
                const name =
                    personDisplayName(
                        linkedPerson.id
                    );

                const birth = formatGenealogyDateLabel(linkedPerson.birth);

                const meta = [
                    geneoText('inspector.familyTreePerson'),

                    birth
                        ? geneoText('inspector.bornDate', { date: birth })
                        : geneoText('inspector.datesUnknown')
                ].join(' · ');

                return `
                <div
                  class="
                    relation-row
                    geneo-tree-link-row
                  ">
                  <div
                    class="
                      relation-row-main
                      geneo-tree-link-person-main
                    ">

                    ${renderPersonAvatar(
                    linkedPerson,
                    'small-avatar',
                    {
                        element: 'span'
                    }
                )}

                    <span class="relation-row-copy">
                      <strong
                        title="${escapeHtml(name)}">
                        ${escapeHtml(name)}
                      </strong>

                      <span
                        title="${escapeHtml(meta)}">
                        ${escapeHtml(meta)}
                      </span>
                    </span>
                  </div>

                  <div
                    class="relation-actions"
                    aria-label="${escapeHtml(geneoText('inspector.treeLinkActions'))}">

                    <button
                      class="relation-action-button"
                      type="button"
                      data-geneo-link-person
                      aria-label="${escapeHtml(
                    `Change Family Tree link for ${name}`
                )}"
                      title="${escapeHtml(geneoText('inspector.changeLink'))}">
                      ${icon.edit}
                    </button>

                    <button
                      class="
                        relation-action-button
                        danger
                      "
                      type="button"
                      data-geneo-unlink-person
                      aria-label="${escapeHtml(
                    `Unlink ${name} from this board person`
                )}"
                      title="${escapeHtml(i18nT('common:links.remove'))}">
                      ${icon.unlink}
                    </button>
                  </div>
                </div>
              `;
            })()
            : person?.treePersonId ? `<div class="relation-row geneo-tree-link-row is-warning"><button class="relation-row-main" type="button" data-geneo-link-person><span class="geneo-tree-link-warning-icon" aria-hidden="true">${icon.warning}</span><span class="relation-row-copy"><strong>${escapeHtml(geneoText('inspector.linkNeedsAttention'))}</strong><span>${escapeHtml(geneoText('inspector.treePersonUnavailable'))}</span></span></button></div>` : `
            <div
              class="
                relation-row
                geneo-tree-link-row
              ">
              <button
                class="relation-row-main"
                type="button"
                data-geneo-link-person
                aria-label="${escapeHtml(geneoText('inspector.linkToTree'))}">

                <span
                  class="geneo-tree-link-warning-icon"
                  aria-hidden="true">
                  ${icon.people}
                </span>

                <span class="relation-row-copy">
                  <strong>
                    ${escapeHtml(geneoText('inspector.boardOnly'))}
                  </strong>

                  <span>
                    ${escapeHtml(geneoText('inspector.reviewBeforeLinking'))}
                  </span>
                </span>

                <span
                  class="geneo-tree-link-cta-arrow"
                  aria-hidden="true">
                  ${icon.chevron}
                </span>
              </button>
            </div>
          `;

    return renderGeneographInspectorSection({
        context: 'person',
        id: 'familyTreeLink',
        title: geneoText('inspector.treeLink'),
        content: `${content}${validLink || person?.treePersonId ? `<button class="button secondary geneo-import-action" type="button" data-geneo-import-family>${validLink ? geneoText('inspector.syncWithTree') : geneoText('inspector.repairTreeLink')}</button>` : ''}`
    });
}

function renderGeneographImageSourceSection(node)
{
    const source = resolveGeneographImageSource(node);

    const dimensions =
        source.width && source.height
            ? `${source.width} × ${source.height}`
            : '';

    const size =
        source.sizeBytes > 0
            ? formatMediaBytes(source.sizeBytes)
            : '';

    const metadata = [dimensions, size]
        .filter(Boolean)
        .join(' · ');

    const replace = { data: 'data-geneo-replace-image', label: geneoText('inspector.replaceImage'), icon: icon.edit };
    const crop = { data: 'data-geneo-crop-image', label: geneoText('objectMenu.actions.cropImage'), icon: icon.crop, unavailable: geneoImageCropBlocker(node) };
    const content = source.available
        ? renderGeneographRecordLinkRow({
            leadingHtml: `<span class="geneo-image-source-preview" aria-hidden="true">${renderPhotoThumbnail(source.photo, { label: source.displayName })}<span class="geneo-image-missing-placeholder geneo-image-load-fallback">${icon.image}</span></span>`,
            title: source.displayName,
            meta: [source.filename !== source.displayName ? source.filename : '', metadata, source.sourceLabel],
            label: geneoText('inspector.imageActions'),
            actions: [
                replace,
                crop,
                ...(source.ref?.scope === 'project' ? [{ data: `data-geneo-open-project-photo="${escapeHtml(source.ref.id)}"`, label: geneoText('inspector.openInAlbums'), icon: icon.openlink }] : []),
                ...(source.ref?.scope === 'archive' ? [{ data: `data-geneo-open-archive-image="${escapeHtml(source.ref.id)}"`, label: geneoText('inspector.openInArchive'), icon: icon.openlink }] : [])
            ]
        })
        : renderGeneographRecordLinkRow({
            iconHtml: icon.image,
            warning: true,
            title: geneoText('scene.imageUnavailable'),
            meta: geneoText(source.ref?.scope === 'board' ? 'inspector.boardUploadMissing'
                : source.ref?.scope === 'project' ? 'inspector.projectPhotoMissing'
                    : source.ref?.scope === 'archive' ? 'inspector.archiveImageMissing' : 'inspector.noImageSelected'),
            label: geneoText('inspector.imageActions'),
            actions: [replace, crop]
        });

    return renderGeneographInspectorSection({
        context: 'image',
        id: 'imageSource',
        title: geneoText('inspector.imageDetails'),
        content
    });
}

function renderGeneographNodeLayoutSection(
    node
)
{
    const minimumSize =
        geneoNodeMinimumSize(
            node,
            node.width
        );

    const maximumSize =
        geneoNodeMaximumSize(
            node
        );

    const isPerson =
        node.type === 'person';

    const autoHeight =
        isPerson
        && geneoPersonCardUsesAutoHeight(
            node
        );

    const autoPlaceSize =
        geneoPlaceUsesAutoSize(node);

    const imageSource = node.type === 'image'
        ? resolveGeneographImageSource(node)
        : null;

    return renderGeneographInspectorSection({
        context:
          geneoInspectorContextForNode(
              node
          ),

        id: 'layout',
        title: geneoText('inspector.positionAndSize'),

        content: `
          <div class="geneo-layout-grid">
            <div class="geneo-field">
              <label for="geneoNodeLayoutX">
                X
              </label>

              <input
                class="geneo-input"
                id="geneoNodeLayoutX"
                type="number"
                data-geneo-layout="x"
                value="${Math.round(
                    node.x
                )}">
            </div>

            <div class="geneo-field">
              <label for="geneoNodeLayoutY">
                Y
              </label>

              <input
                class="geneo-input"
                id="geneoNodeLayoutY"
                type="number"
                data-geneo-layout="y"
                value="${Math.round(
                    node.y
                )}">
            </div>

            <div class="geneo-field">
              <label for="geneoNodeLayoutWidth">
                ${escapeHtml(geneoText('editor.width'))}
              </label>

              <input
                class="geneo-input"
                id="geneoNodeLayoutWidth"
                type="number"
                min="${Math.round(
                    minimumSize.width
                )}"
                max="${Math.round(
                    maximumSize.width
                )}"
                data-geneo-layout="width"
                value="${Math.round(
                    node.width
                )}">
            </div>

            <div class="geneo-field">
              <label for="geneoNodeLayoutHeight">
                ${escapeHtml(geneoText('inspector.height'))}
              </label>

              <input
                class="geneo-input"
                id="geneoNodeLayoutHeight"
                type="number"
                min="${Math.round(
                    minimumSize.height
                )}"
                max="${Math.round(
                    maximumSize.height
                )}"
                data-geneo-layout="height"
                value="${Math.round(
                    node.height
                )}">
            </div>
          </div>

          ${
                node.type === 'place'
                    ? `
                <div class="geneo-place-size-controls">
                  <span class="geneo-selection-help">
                    ${
                        autoPlaceSize
                            ? geneoText('inspector.placeSizeAuto')
                            : geneoText('inspector.placeSizeManual')
                    }
                  </span>

                  ${
                        autoPlaceSize
                            ? ''
                            : `
                        <button
                          class="button ghost compact"
                          type="button"
                          data-geneo-place-fit-content>
                          ${escapeHtml(geneoText('inspector.fitToContent'))}
                        </button>
                      `
                    }
                </div>
              `
                    : ''
            }

          ${imageSource ? `<div class="geneo-place-size-controls"><button class="button ghost compact" type="button" data-geneo-image-fit ${imageSource.available && imageSource.width > 0 && imageSource.height > 0 ? '' : 'disabled'}>${escapeHtml(geneoText('inspector.fitToImage'))}</button></div>` : ''}

          ${
                isPerson && !autoHeight
                    ? `
                <div class="geneo-person-size-controls">
                  <button
                    class="button ghost compact"
                    type="button"
                    data-geneo-person-fit-height>
                    ${escapeHtml(geneoText('inspector.fitHeightToContent'))}
                  </button>
                </div>
              `
                    : ''
            }

        `
    });
}

function renderGeneographStrokeFields({ scope, appearance })
{
    const connection = scope === 'connection';
    const width = connection ? appearance.width : appearance.strokeWidth;
    const pattern = connection ? appearance.pattern : appearance.strokePattern;
    const strokeEnabled = connection ? appearance.line?.enabled : appearance.stroke?.enabled;
    const prefix = connection ? 'Connection' : 'Node';
    const options = (connection ? GENEO_CONNECTION_PATTERNS : ['solid', 'dashed']).map(value => `<option value="${value}" ${pattern === value ? 'selected' : ''}>${escapeHtml(geneoPatternLabel(value))}</option>`).join('');
    return `<div class="geneo-stroke-settings"><div class="geneo-field geneo-appearance-subfield"><label for="geneo${prefix}StrokeWidth">${escapeHtml(geneoText('editor.width'))}</label><div class="geneo-number-unit"><input class="geneo-input" id="geneo${prefix}StrokeWidth" type="number" min="${GENEO_STROKE_WIDTH_MIN}" max="${GENEO_STROKE_WIDTH_MAX}" step="1" value="${Math.round(width)}" data-geneo-stroke-width="${scope}"><span aria-hidden="true">px</span></div></div><div class="geneo-field geneo-appearance-subfield"><label for="geneo${prefix}StrokePattern">${escapeHtml(geneoText('controls.pattern'))}</label><div class="common-select-shell geneo-pattern-select-shell"><select class="common-select geneo-pattern-select" id="geneo${prefix}StrokePattern" data-geneo-stroke-pattern="${scope}" ${strokeEnabled ? '' : 'disabled'}>${options}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></div></div></div>`;
}

// A linked or board-only record in the inspector, styled like the Family Tree
// link: an icon or thumbnail, the record name and details, and icon actions
// (images, places and notes).
function renderGeneographRecordLinkRow({ iconHtml = '', leadingHtml = '', title, meta, label, actions, warning = false })
{
    const lines = (Array.isArray(meta) ? meta : [meta]).filter(Boolean);
    return `
        <div class="relation-row geneo-tree-link-row ${warning ? 'is-warning' : ''}">
          <div class="relation-row-main geneo-tree-link-person-main">
            ${leadingHtml || `<span class="${warning ? 'geneo-tree-link-warning-icon' : 'geneo-record-link-icon'}" aria-hidden="true">${iconHtml}</span>`}
            <span class="relation-row-copy">
              <strong title="${escapeHtml(title)}" data-user-content>${escapeHtml(title)}</strong>
              ${lines.map(line => `<span title="${escapeHtml(line)}">${escapeHtml(line)}</span>`).join('')}
            </span>
          </div>
          <div class="relation-actions" aria-label="${escapeHtml(label)}">
            ${actions.map(action => `<button class="relation-action-button ${action.danger ? 'danger' : ''}" type="button" ${action.data}
              aria-label="${escapeHtml(`${action.label}: ${title}`)}" ${action.unavailable ? unavailableActionAttributes(action.unavailable) : `title="${escapeHtml(action.label)}"`}>${action.icon}</button>`).join('')}
          </div>
        </div>`;
}

// The row that opens the sync review of a place or note that differs from its record.
function renderGeneographSyncRow(attribute, title)
{
    return `
        <div class="relation-row geneo-tree-link-row">
          <button class="relation-row-main" type="button" ${attribute}>
            <span class="geneo-tree-link-warning-icon" aria-hidden="true">${icon.swap}</span>
            <span class="relation-row-copy">
              <strong>${escapeHtml(title)}</strong>
              <span>${escapeHtml(geneoText('recordSync.reviewHint'))}</span>
            </span>
            <span class="geneo-tree-link-cta-arrow" aria-hidden="true">${icon.chevron}</span>
          </button>
        </div>`;
}

function renderGeneographPlaceInspectorContent(
    node
)
{
    const resolved =
        resolveGeneographPlace(node);
    const details = geneoPlaceShownDetails(resolved);
    const id = escapeHtml(node.id);

    const content = renderGeneographRecordLinkRow({
        iconHtml: icon.mapPin,
        title: resolved.displayName,
        meta: [
            [geneoText(resolved.linked ? 'inspector.linkedProjectPlace' : 'inspector.boardOnlyPlace'), resolved.secondaryName]
                .filter(Boolean).join(' · '),
            geneoPlaceFieldText(details, 'alternativeNames'),
            geneoPlaceFieldText(details, 'location')
        ],
        label: geneoText('inspector.placeActions'),
        actions: [
            { data: `data-geneo-edit-place="${id}"`, label: geneoText('placeDetails.title'), icon: icon.edit },
            { data: `data-geneo-change-place="${id}"`, label: geneoText(resolved.linked ? 'inspector.changePlace' : 'inspector.linkPlace'), icon: icon.link },
            ...(resolved.linked ? [
                { data: `data-geneo-open-place="${id}"`, label: geneoText('inspector.openInPlaces'), icon: icon.openlink },
                { data: `data-geneo-place-board-only="${id}"`, label: geneoText('inspector.makeBoardOnly'), icon: icon.unlink, danger: true }
            ] : [])
        ]
    }) + (resolved.differences.length
        ? renderGeneographSyncRow(`data-geneo-sync-place="${id}"`, geneoText('placeSync.differs')) : '');

    return renderGeneographInspectorSection({
        context: 'place',
        id: 'content',
        title: geneoText('node.place'),
        content
    });
}

function renderGeneographShapeInspectorContent(
    node
)
{
    const kind =
        normalizeGeneographShapeKind(
            node.shapeKind
        );

    const content = `
        <div class="geneo-field">
          <label for="geneoShapeKind">${escapeHtml(geneoText('editor.shapeType'))}</label>
          <span class="common-select-shell"><select class="common-select" id="geneoShapeKind" data-geneo-inspector-shape-kind>${GENEO_SHAPE_KINDS.map(shape => `<option value="${shape.id}" ${shape.id === kind ? 'selected' : ''}>${escapeHtml(geneoShapeDisplayLabel(shape.id))}</option>`).join('')}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
        </div>
      `;

    return renderGeneographInspectorSection({
        context: 'shape',
        id: 'content',
        title: geneoText('inspector.content'),
        content
    });
}

function geneoNodeAppearanceIsDefault(node)
{
    return JSON.stringify(node.appearance) === JSON.stringify(geneoNodeDefaults(node.type).appearance);
}

function renderGeneoNodeRadiusControl(node)
{
    if (!['image', 'place', 'panel', 'sticky', 'text', 'shape'].includes(node.type)
        || (node.type === 'shape' && normalizeGeneographShapeKind(node.shapeKind) === 'ellipse')) return '';
    const id = `geneoNodeRadius-${node.id}`;
    return `<div class="geneo-person-card-radius-row geneo-node-radius-row"><label class="geneo-field" for="${escapeHtml(id)}"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label><input class="geneo-input" id="${escapeHtml(id)}" type="number" min="0" max="32" step="1" value="${node.appearance.cornerRadius}" data-geneo-node-corner-radius="${escapeHtml(node.id)}"></div>`;
}

function renderGeneoImageOpacityControl(node)
{
    if (node.type !== 'image') return '';
    const label = geneoText('inspector.photoOpacity');
    return renderGeneoOpacityRow(label, `<label class="geneo-paint-opacity-number"><input type="number" min="0" max="100" step="1" value="${node.appearance.imageOpacity ?? 100}" data-geneo-image-opacity="${escapeHtml(node.id)}" aria-label="${escapeHtml(label)}"><span aria-hidden="true">%</span></label>`);
}

function renderGeneoNodeFontSizeControl(node)
{
    if (!['text', 'sticky', 'place'].includes(node.type)) return '';
    const id = `geneoNodeFontSize-${node.id}`;
    return `<div class="geneo-person-card-radius-row"><label class="geneo-field" for="${escapeHtml(id)}"><span class="geneo-setting-label">${escapeHtml(geneoText('inspector.fontSize'))}</span><span class="geneo-selection-help">8–72 px</span></label><input class="geneo-input" id="${escapeHtml(id)}" type="number" min="8" max="72" step="1" value="${node.appearance.fontSize}" data-geneo-node-font-size="${escapeHtml(node.id)}"></div>`;
}

function renderGeneoPlaceIconControl(node)
{
    if (node.type !== 'place') return '';
    return `<label class="geneo-check"><input type="checkbox" data-geneo-place-icon="${escapeHtml(node.id)}" ${node.appearance.showIcon ? 'checked' : ''}><span>${escapeHtml(geneoText('inspector.showIcon'))}</span></label>`;
}

function renderGeneographNodeInspector(
    node
)
{
    const context =
        geneoInspectorContextForNode(
            node
        );

    const appearance =
        node.appearance || {};

    const person =
        node.type === 'person'
            ? getGeneographPerson(
                node.personId
            )
            : null;

    const content =
        node.type === 'person'
            ? renderGeneographPersonInspectorContent(
                person,
                node
            )
            : node.type === 'panel'
                ? `
              <div class="geneo-field">
                <label for="geneoPanelTitle">
                  ${escapeHtml(geneoText('inspector.panelTitle'))}
                </label>

                <input
                  class="geneo-input"
                  id="geneoPanelTitle"
                  type="text"
                  maxlength="160"
                  data-geneo-node-field="title"
                  placeholder="${escapeHtml(geneoText('inspector.panelTitlePlaceholder'))}"
                  value="${escapeHtml(geneoNodeFieldDisplayValue(node, 'title'))}">
              </div>

              <div class="geneo-field">
                <label for="geneoPanelDescription">
                  ${escapeHtml(geneoText('inspector.panelDescription'))}
                </label>

                <textarea
                  class="geneo-textarea"
                  id="geneoPanelDescription"
                  maxlength="500"
                  rows="4"
                  data-geneo-node-field="description"
                  placeholder="${escapeHtml(geneoText('inspector.panelDescriptionPlaceholder'))}">${escapeHtml(
                        geneoNodeFieldDisplayValue(node, 'description')
                    )}</textarea>

                <p class="geneo-selection-help">
                  ${escapeHtml(geneoText('inspector.panelDescriptionHelp'))}
                </p>
              </div>
            `
                : isGeneographRichTextNode(
                    node
                )
                    ? renderGeneographRichTextInspectorContent(
                        node
                    )
                    : '';

    const contentSection =
        node.type === 'image'
            ? renderGeneographImageSourceSection(
                node
            )
            : node.type === 'place'
                ? renderGeneographPlaceInspectorContent(
                    node
                )
                : node.type === 'shape'
                    ? renderGeneographShapeInspectorContent(
                        node
                    )
                    : node.type === 'drawing'
                        ? ''
                        : renderGeneographInspectorSection({
                            context,
                            id: 'content',
                            title: node.type === 'person' ? geneoText('inspector.cardContent') : geneoText('inspector.content'),
                            content,
                            actionHtml: node.type === 'person'
                                ? `<button class="geneo-section-edit" type="button" data-geneo-edit-person aria-label="${escapeHtml(geneoText('inspector.editCardContent'))}">${icon.edit}<span>${escapeHtml(geneoText('objectMenu.groups.edit'))}</span></button>`
                                : '',
                            inlineAction: node.type === 'person'
                        });

    const appearanceContent = node.type === 'person'
        ? `${renderGeneoPersonAppearanceControls({
            scope: 'node', id: node.id,
            appearance: geneoResolveVisibleNodeAppearance(node),
            radius: geneoPersonCardEffectiveSettings(node).cornerRadius
        })}
          <button class="button secondary geneo-apply-gender" type="button" data-geneo-apply-gender-color>${escapeHtml(geneoText('inspector.applyGenderColor'))}</button>`
        : `
        ${
            ['drawing', 'image'].includes(node.type)
                ? ''
                : `
              <div class="geneo-appearance-group">
                ${renderGeneoPaintControl({
                    scope: 'node',
                    id: node.id,
                    property: 'fill'
                })}
              </div>
            `
        }

        <div class="geneo-appearance-group">
          ${renderGeneoPaintControl({
                scope: 'node',
                id: node.id,
                property: 'stroke'
            })}

          ${renderGeneographStrokeFields({
                scope: 'node',
                appearance
            })}
        </div>

        ${
            [
                'image',
                'shape',
                'drawing'
            ].includes(node.type)
                ? ''
                : `
              <div class="geneo-appearance-group">
                ${renderGeneoPaintControl({
                    scope: 'node',
                    id: node.id,
                    property: 'text'
                })}

                ${renderGeneoContrastWarning(
                    node
                )}
              </div>
            `
        }

        ${renderGeneoNodeRadiusControl(node)}
        ${renderGeneoImageOpacityControl(node)}
        ${renderGeneoNodeFontSizeControl(node)}
        ${renderGeneoPlaceIconControl(node)}
        ${renderGeneoShadowControl('node', geneoEffectiveNodeShadow(node, selectedGeneographDiagram(), appearance.fill))}
        ${renderGeneoLinkIndicatorControl('node', [node])}

      `;

    return `
        <aside class="geneo-inspector">
          <div class="geneo-inspector-body">
            ${renderGeneographInspectorHeader(
                geneoNodeTitle(node),
                geneoNodeTypeLabel(node.type),
                geneoNodeIcon(node.type),
                node
            )}

            ${contentSection}

            ${
                node.type === 'person'
                    ? renderGeneographPersonTreeLinkSection(
                        person
                    )
                    : ''
            }

            ${node.type === 'sticky' ? renderGeneographNoteLinkSection(node) : ''}

            ${renderGeneographInspectorSection({
                context,
                id: 'appearance',
                title: node.type === 'person' ? geneoText('inspector.cardAppearance') : geneoText('inspector.appearance'),
                content: appearanceContent
            })}

            ${
                node.type === 'person'
                    ? renderGeneographPersonCardSection(
                        node
                    )
                    : ''
            }

            ${renderGeneographNodeLayoutSection(
                node
            )}

            ${node.type === 'person' ? `<div class="geneo-inspector-reset"><button class="button secondary" type="button" data-geneo-person-card-reset data-geneo-person-card-node="${escapeHtml(node.id)}" ${geneoPersonHasResettableSettings(node) ? '' : 'disabled'}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>` : `<div class="geneo-inspector-reset"><button class="button secondary" type="button" data-geneo-node-appearance-reset="${escapeHtml(node.id)}" ${geneoNodeAppearanceIsDefault(node) ? 'disabled' : ''}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>`}

            ${renderGeneographInspectorDangerAction(
                geneoText('inspector.deleteNode.' + node.type)
            )}
          </div>
        </aside>
      `;
}

// Parent-child lines: the recorded type for each parent of the line's child.
function renderGeneographParentageSection(connection)
{
    const family = connection.kind === 'family-child' ? getGeneographFamily(connection.familyId) : null;
    const childId = geneoPersonIdForNode(connection.target.nodeId);
    const child = family?.children.find(item => item.personId === childId);
    if (!child || !family.partnerIds.length) return '';
    return renderGeneographInspectorSection({
        context: 'connection',
        id: 'relationship',
        title: geneoText('pickers.relationshipDetails'),
        content: `<div class="geneo-relationship-editor" role="group" aria-label="${escapeHtml(parentChildRelationshipTypeFieldLabel())}">
          ${family.partnerIds.map((parentId, index) =>
          {
              const type = PARENT_CHILD_RELATIONSHIP_TYPES.find(value => geneoBoardParentageValue(value) === geneoChildParentageType(child, parentId));
              return `<div class="geneo-field">
                <label for="geneoParentageType${index}" data-user-content>${escapeHtml(geneoPersonDisplayName(getGeneographPerson(parentId)))}</label>
                <span class="common-select-shell"><select class="common-select" id="geneoParentageType${index}" data-geneo-parentage-type="${escapeHtml(parentId)}">${parentChildRelationshipTypeOptions(type)}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
              </div>`;
          }).join('')}
        </div>`
    });
}

function renderGeneographConnectionInspector(
    connection
)
{
    const family =
        connection.kind === 'family-partner'
            ? getGeneographFamily(
                connection.familyId
            )
            : null;

    const resolved =
        family
            ? geneoRelationshipForFamily(
                family
            )
            : null;

    const relationship =
        resolved?.relationship;

    const relationshipType =
        relationship
            ? familyRelationshipType(
                relationship
            )
            : 'Married';

    const startEvent =
        relationship
            ? partnerRelationshipStartEvent(
                relationship,
                relationshipType
            )
            : null;

    const marriageType =
        startEvent?.typeLabel
        || 'Civil';

    const relationshipSection =
        family
            ? renderGeneographInspectorSection({
                context: 'connection',
                id: 'relationship',
                title: geneoText('pickers.relationshipDetails'),
                content: `
                <div
                  class="
                    geneo-relationship-editor
                  "
                  data-geneo-relationship-editor>
                  <div class="geneo-field">
                    <label for="geneoRelationshipType">
                      ${escapeHtml(geneoText('pickers.relationshipType'))}
                    </label>

                    <span class="common-select-shell"><select
                      class="common-select"
                      id="geneoRelationshipType"
                      data-geneo-relationship-type>
                      ${addPersonRelationshipTypeOptions(
                            relationshipType
                        )}
                    </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
                  </div>

                  ${renderPartnerRelationshipDateFields({
                        prefix:
                      'geneoRelationship',
                        relationshipType,
                        family: relationship
                    })}

                  <div
                    class="geneo-field"
                    data-add-person-marriage-type-field
                    ${
                        addPersonRelationshipShowsMarriageType(
                            relationshipType
                        )
                            ? ''
                            : 'hidden'
                    }>
                    <label for="geneoRelationshipMarriageType">
                      ${escapeHtml(geneoText('pickers.marriageType'))}
                    </label>

                    <span class="common-select-shell"><select
                      class="common-select"
                      id="geneoRelationshipMarriageType"
                      data-geneo-marriage-type>
                      ${addPersonMarriageTypeOptions(
                            marriageType
                        )}
                    </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
                  </div>

                </div>
              `
            })
            : renderGeneographParentageSection(connection);

    const appearanceContent = `
        ${renderGeneoConnectionTypeRow([connection])}
        ${renderGeneoConnectionInspectorStyleFields(connection)}
        ${family ? `<label class="geneo-check geneo-connection-date-default"><input type="checkbox" data-geneo-show-relationship-dates ${geneoEffectiveShowRelationshipDates(connection) ? 'checked' : ''}><span>${escapeHtml(geneoText('editor.showRelationshipDateOnBoard'))}</span></label>` : ''}

        <div class="geneo-field">
          <label for="geneoConnectionRouting">
            ${escapeHtml(geneoText('inspector.routing'))}
          </label>

          <span class="common-select-shell"><select
            class="common-select"
            id="geneoConnectionRouting"
            data-geneo-connection-routing>
            <option
              value="auto"
              ${
                    connection.route.mode === 'auto'
                        ? 'selected'
                        : ''
                }>
              ${escapeHtml(geneoText('inspector.routingAutomatic'))}
            </option>

            <option
              value="manual"
              ${
                    connection.route.mode === 'manual'
                        ? 'selected'
                        : ''
                }>
              ${escapeHtml(geneoText('inspector.routingManual'))}
            </option>
          </select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>
        </div>

        <button
          class="button secondary"
          type="button"
          data-geneo-reset-route>
          ${escapeHtml(geneoText('inspector.resetRoute'))}
        </button>
      `;

    return `
        <aside class="geneo-inspector" data-geneo-inspector-connection="${escapeHtml(connection.id)}" tabindex="0">
          <div class="geneo-inspector-body">
            ${renderGeneographInspectorHeader(
                geneoConnectionLabel(
                    connection
                ),
                geneoText('inspector.connection'),
                icon.link,
                connection,
                'connection'
            )}

            ${relationshipSection}

            ${renderGeneographInspectorSection({
                context: 'connection',
                id: 'appearance',
                title: geneoText('inspector.appearance'),
                content: appearanceContent
            })}

            <div class="geneo-inspector-reset"><button class="button secondary" type="button" data-geneo-connection-reset-default ${Object.keys(connection.style || {}).length || connection.showRelationshipDates !== undefined ? '' : 'disabled'}>${escapeHtml(geneoText('editor.resetToDefault'))}</button></div>

            ${renderGeneographInspectorDangerAction(
                geneoText('objectMenu.actions.deleteConnection')
            )}
          </div>
        </aside>
      `;
}

