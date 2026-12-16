// Geneograph editor toolbar: tool buttons, split-tool menus, overflow, density and keyboard order.

function renderGeneoModeTool(
    type,
    iconSvg,
    label
)
{
    const active =
        state.geneoTool === type;

    return `
        <button
          class="geneo-tool ${
                active
                    ? 'active'
                    : ''
            }"
          type="button"
          data-geneo-tool="${escapeHtml(type)}"
          aria-pressed="${
                active
                    ? 'true'
                    : 'false'
            }"
          aria-label="${escapeHtml(label)}"
          title="${escapeHtml(label)}">

          <span aria-hidden="true">
            ${iconSvg}
          </span>

          <span class="geneo-tool-label">
            ${escapeHtml(label)}
          </span>
        </button>
      `;
}

function activateGeneographConnectionTool()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return activateGeneographConnectionToolWithDiagnosticsBody();
    return appPerf.geneoAction('toolSwitch', () => activateGeneographConnectionToolWithDiagnosticsBody());
}

function activateGeneographConnectionToolWithDiagnosticsBody()
{
    cancelGeneographPencilStroke();
    cancelGeneographConnectionDraft();

    state.geneoPlacementReturnTool =
        null;

    state.geneoTool =
        'connect';

    geneoConnectionToolStyle();
    geneoConnectionToolRuntime.purpose = 'automatic';
    geneoConnectionToolRuntime.offerVisual = false;
    geneoConnectionToolRuntime.panelOpen = true;

    refreshGeneographToolChrome({ action: null });
}

function renderGeneoToolbarObjectButton(
    type,
    iconSvg,
    label
)
{
    const isPlacementTool =
        [
            'panel',
            'sticky',
            'text'
        ].includes(type);

    const active =
        isPlacementTool
        && state.geneoTool === type;

    const actionAttribute =
        isPlacementTool
            ? `data-geneo-placement-tool="${
                escapeHtml(type)
            }"`
            : `data-geneo-add="${
                escapeHtml(type)
            }"`;

    const localizedActionLabel =
        geneoText('editor.objectActions.' + type);

    return `
        <button
          class="geneo-toolbar-object ${
                active
                    ? 'active'
                    : ''
            }"
          type="button"
          data-geneo-toolbar-item="${
                escapeHtml(type)
            }"
          ${actionAttribute}
          ${
                isPlacementTool
                    ? `aria-pressed="${
                        active
                            ? 'true'
                            : 'false'
                    }"`
                    : ''
            }
          title="${
                escapeHtml(localizedActionLabel)
            }"
          aria-label="${
                escapeHtml(localizedActionLabel)
            }">

          <span aria-hidden="true">
            ${iconSvg}
          </span>

          <span class="geneo-toolbar-label">
            ${escapeHtml(label)}
          </span>
        </button>
      `;
}

function geneoToolbarPersonGender()
{
    return ['male', 'female', 'unknown'].includes(state.geneoPersonGender)
        ? state.geneoPersonGender
        : 'male';
}

function closeGeneoOpenMenuOnTrigger(anchor)
{
    if (anchor.getAttribute('aria-expanded') !== 'true' || !document.getElementById('projectMenu')) return false;
    closeMenu();
    if (!lastInteractionWasKeyboard) anchor.blur();
    return true;
}

function renderGeneoPersonSplitTool()
{
    const gender = geneoToolbarPersonGender();
    const actionLabel = `${geneoText('editor.addPerson')}: ${geneoGenderLabel(gender)}`;

    return `
        <div class="tool-split" data-tool-split="person" data-geneo-toolbar-item="person">
          <button class="tool-split-main" type="button" data-geneo-person-main
            aria-label="${escapeHtml(actionLabel)}" title="${escapeHtml(actionLabel)}">
            ${icon.profile}
            <span>${escapeHtml(geneoText('editor.person'))}</span>
          </button>
          <button class="tool-split-trigger" type="button" data-geneo-person-menu
            aria-label="${escapeHtml(geneoText('editor.choosePersonGender'))}"
            title="${escapeHtml(geneoText('editor.choosePersonGender'))}"
            aria-haspopup="menu" aria-expanded="false">
            ${icon.chevron}
          </button>
        </div>`;
}

function openGeneoPersonGenderMenu(anchor)
{
    if (!(anchor instanceof HTMLElement)) return;
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu-popover tool-options-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('editor.choosePersonGender'));
    menu.style.top = `${rect.bottom + 7}px`;
    menu.style.left = `${Math.max(12, Math.min(rect.left - 118, window.innerWidth - 210))}px`;
    menu.innerHTML = ['male', 'female', 'unknown'].map(gender => {
        return `<button type="button" role="menuitemradio" aria-checked="${geneoToolbarPersonGender() === gender}"
            data-geneo-person-gender="${gender}"><span>${escapeHtml(geneoGenderLabel(gender))}</span></button>`;
    }).join('');
    document.body.appendChild(menu);
    if (window.innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, geneoText('editor.choosePersonGender'));
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event => {
        const button = event.target.closest('[data-geneo-person-gender]');
        if (!button) return;
        state.geneoPersonGender = button.dataset.geneoPersonGender;
        closeMenu();
        // The Add person dialog returns here when it closes.
        returnFocusToGeneoTool('[data-geneo-person-main]');
        addGeneographObject('person');
    });
    bindMenuLifecycle(anchor);
}

function renderGeneoConnectionLineSample(pattern, color = 'currentColor')
{
    const dash = geneoConnectionDashArray(pattern, 2);
    return `<svg class="geneo-line-sample" viewBox="0 0 88 16" aria-hidden="true"><line x1="3" y1="8" x2="85" y2="8" stroke="${escapeHtml(color)}" stroke-width="2" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}></line></svg>`;
}

// A button that shows the chosen line style and opens the visual choices. `attribute` says what it edits.
function renderGeneoLineStyleButton(pattern, attribute, label, { disabled = false, compact = false } = {})
{
    const name = pattern ? geneoPatternLabel(pattern) : geneoText('sidebar.mixed');
    return `<button type="button" class="${compact ? 'geneo-connection-choice' : 'geneo-line-style-button'}" value="${pattern || ''}" ${attribute} aria-label="${escapeHtml(`${label}: ${name}`)}" title="${escapeHtml(`${label}: ${name}`)}" aria-haspopup="menu" aria-expanded="false" ${disabled ? 'disabled' : ''}>${pattern ? renderGeneoConnectionLineSample(pattern) : `<span>${escapeHtml(name)}</span>`}${compact ? icon.chevron : `<span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span>`}</button>`;
}

// Width, then line style, on one row: the same for outlines, drawings and connections. An unknown value reads Mixed.
function renderGeneoStrokeFields({ width, widthLabel, widthAttribute, pattern, patternLabel, patternAttribute, disabled = false })
{
    return `<div class="geneo-stroke-fields">
      <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(widthLabel)}</span><span class="geneo-number-unit"><input class="geneo-input" type="number" min="${GENEO_STROKE_WIDTH_MIN}" max="${GENEO_STROKE_WIDTH_MAX}" step="1" value="${width ?? ''}" ${width === null ? `placeholder="${escapeHtml(geneoText('sidebar.mixed'))}"` : ''} ${widthAttribute}><span aria-hidden="true">px</span></span></label>
      <div class="geneo-field"><span class="geneo-setting-label">${escapeHtml(patternLabel)}</span>${renderGeneoLineStyleButton(pattern, patternAttribute, patternLabel, { disabled })}</div>
    </div>`;
}

function renderGeneoConnectionStrokeFields({ width, pattern, widthAttribute, patternAttribute, disabled })
{
    return renderGeneoStrokeFields({ width, pattern, widthAttribute, patternAttribute, disabled,
        widthLabel: geneoText('editor.width'), patternLabel: geneoText('controls.pattern') });
}

// The outline of cards, shapes and other items, or a drawn line.
function renderGeneoItemStrokeFields(types, { width, pattern, widthAttribute, patternAttribute, disabled })
{
    return renderGeneoStrokeFields({ width, pattern, widthAttribute, patternAttribute: `data-geneo-line-style ${patternAttribute}`, disabled,
        widthLabel: geneoStrokeFieldLabel('width', types), patternLabel: geneoStrokeFieldLabel('pattern', types) });
}

function renderGeneoConnectionStyleFields(style, scope)
{
    const prefix = scope === 'default' ? 'geneo-connection-default' : 'geneo-connection-tool';
    return `<div class="geneo-connection-style-fields" data-geneo-connection-fields="${scope}">
      ${renderGeneoConnectionStrokeFields({ width: style.width, pattern: style.pattern, widthAttribute: `data-${prefix}-width`, patternAttribute: `data-${prefix}-pattern` })}
      ${renderGeneoPaintControl({ scope: 'connection-default', property: 'line' })}
      <div class="geneo-person-card-radius-row geneo-connection-radius-row"><label class="geneo-field" for="geneoConnectionDefaultRadius"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label><input class="geneo-input" id="geneoConnectionDefaultRadius" type="number" min="0" max="32" step="1" value="${style.cornerRadius}" data-geneo-connection-default-radius></div>
      <label class="geneo-check geneo-connection-date-default"><input type="checkbox" data-geneo-connection-default-dates ${style.showRelationshipDates ? 'checked' : ''}><span>${escapeHtml(geneoText('editor.showRelationshipDateOnBoard'))}</span></label>
    </div>`;
}

function renderGeneoConnectionInspectorStyleFields(connection)
{
    const style = geneoEffectiveConnectionStyle(connection);
    return `<div class="geneo-connection-style-fields" data-geneo-connection-fields="inspector">
      ${renderGeneoConnectionStrokeFields({ width: style.width, pattern: style.pattern, widthAttribute: 'data-geneo-stroke-width="connection"', patternAttribute: 'data-geneo-connection-inspector-pattern', disabled: !style.line.enabled })}
      ${renderGeneoPaintControl({ scope: 'connection', id: connection.id, property: 'line' })}
      ${connection.kind === 'visual' ? `<fieldset class="geneo-connection-arrows"><legend class="geneo-setting-label">${escapeHtml(geneoText('controls.arrowheads'))}</legend><div class="geneo-connection-arrow-options">${GENEO_CONNECTION_ARROWS.map(value => `<label><input type="radio" name="geneo-inspector-arrows" value="${value}" data-geneo-connection-arrows ${style.arrows === value ? 'checked' : ''}><span>${escapeHtml(geneoArrowLabel(value))}</span></label>`).join('')}</div></fieldset>` : ''}
      <div class="geneo-person-card-radius-row geneo-connection-radius-row"><label class="geneo-field" for="geneoConnectionRadius"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label><input class="geneo-input" id="geneoConnectionRadius" type="number" min="0" max="32" step="1" value="${style.cornerRadius}" data-geneo-connection-radius></div>
    </div>`;
}

function renderGeneoConnectionArrowSample(arrows)
{
    const start = arrows === 'start' || arrows === 'both';
    const end = arrows === 'end' || arrows === 'both';
    return `<svg class="geneo-line-sample" viewBox="0 0 88 16" aria-hidden="true"><line x1="3" y1="8" x2="85" y2="8" stroke="currentColor" stroke-width="2"></line>${start ? '<path d="M3 8 L11 4 M3 8 L11 12" fill="none" stroke="currentColor" stroke-width="2"></path>' : ''}${end ? '<path d="M85 8 L77 4 M85 8 L77 12" fill="none" stroke="currentColor" stroke-width="2"></path>' : ''}</svg>`;
}

function renderGeneoConnectionPurposeButton()
{
    const visual = geneoConnectionToolRuntime.purpose === 'visual';
    const label = `${geneoText('editor.connectionType')}: ${geneoConnectionPurposeLabel(visual ? 'visual' : 'automatic')}`;
    const title = geneoConnectionToolRuntime.offerVisual ? `${label}. ${geneoText('editor.chooseVisualOnlyToDrawWithout')}` : label;
    return `<button type="button" class="geneo-connection-choice geneo-connection-purpose ${geneoConnectionToolRuntime.offerVisual ? 'needs-choice' : ''}" data-geneo-connection-purpose aria-label="${escapeHtml(label)}" title="${escapeHtml(title)}" aria-haspopup="menu" aria-expanded="false">${visual ? icon.link : icon.tree}${icon.chevron}</button>`;
}

function openGeneoConnectionPurposeMenu(anchor, activateTool = false)
{
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover tool-options-menu geneo-purpose-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('editor.connectionType'));
    menu.innerHTML = ['automatic', 'visual'].map(value => `<button type="button" role="menuitemradio" aria-checked="${(geneoConnectionToolRuntime.purpose || 'automatic') === value}" data-purpose="${value}">${value === 'visual' ? icon.link : icon.tree}<span><strong>${escapeHtml(geneoConnectionPurposeLabel(value))}</strong>${value === 'automatic' ? `<small>${escapeHtml(geneoText('editor.familyRelationshipsBetweenPeopleVisualLinks'))}</small>` : ''}</span><span class="geneo-purpose-check">${(geneoConnectionToolRuntime.purpose || 'automatic') === value ? icon.check : ''}</span></button>`).join('');
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 7 <= innerHeight - 12 ? rect.bottom + 7 : Math.max(12, rect.top - menu.offsetHeight - 7)}px`;
    if (innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, geneoText('editor.connectionType'));
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const option = event.target.closest('[data-purpose]');
        if (!option) return;
        if (activateTool)
        {
            cancelGeneographPencilStroke();
            cancelGeneographConnectionDraft();
            state.geneoPlacementReturnTool = null;
            state.geneoTool = 'connect';
            geneoConnectionToolStyle();
            geneoConnectionToolRuntime.panelOpen = true;
        }
        geneoConnectionToolRuntime.purpose = option.dataset.purpose;
        geneoConnectionToolRuntime.offerVisual = false;
        closeMenu();
        if (activateTool)
        {
            renderGeneographEditorPreserveScroll();
            returnFocusToGeneoTool('[data-geneo-connection-main]');
            return;
        }
        anchor.innerHTML = `${option.dataset.purpose === 'visual' ? icon.link : icon.tree}${icon.chevron}`;
        anchor.classList.remove('needs-choice');
        const label = `${geneoText('editor.connectionType')}: ${geneoConnectionPurposeLabel(option.dataset.purpose)}`;
        anchor.title = label; anchor.setAttribute('aria-label', label);
        anchor.focus({ preventScroll: true });
        updateGeneographConnectionTip();
        geneoSceneCurrent()?.frame.request();
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: anchor.closest('[data-geneo-connection-panel]') });
}

function openGeneoFamilyLineMenu(anchor)
{
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const choices = geneoFamilyLineChoices(selectedGeneographConnections());
    if (!choices.length) return;
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover app-action-menu geneo-family-line-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('makeFamily.action'));
    menu.innerHTML = `<div class="app-action-menu-heading" aria-hidden="true">${escapeHtml(geneoText('makeFamily.heading'))}</div>` + choices.map((choice, index) =>
    {
        const note = choice.reason || choice.note;
        return `<button type="button" role="menuitem" data-family-line-choice="${index}" ${choice.reason ? 'aria-disabled="true"' : ''}><span><span class="geneo-family-line-label">${escapeHtml(choice.label)}</span>${note ? `<small>${escapeHtml(note)}</small>` : ''}</span></button>`;
    }).join('');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);
    if (innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, geneoText('makeFamily.action'));
    menu.addEventListener('click', event =>
    {
        const choice = choices[event.target.closest('[data-family-line-choice]')?.dataset.familyLineChoice];
        if (!choice || choice.reason) return;
        closeMenu();
        makeGeneographConnectionsFamily(choice);
        main.querySelector('[data-geneo-make-visual]')?.focus({ preventScroll: true });
    });
    bindMenuLifecycle(anchor);
}

function renderGeneoConnectionToolPanel()
{
    if (state.geneoTool !== 'connect' || !geneoConnectionToolRuntime.panelOpen) return '';
    const style = geneoConnectionToolStyle();
    return `<section class="geneo-tool-settings geneo-connection-tool-panel" data-geneo-connection-panel role="toolbar" aria-label="${escapeHtml(geneoText('editor.connectionSettings'))}"><div class="geneo-connection-tool-row">${renderGeneoConnectionPurposeButton()}<button type="button" class="geneo-connection-tool-swatch geneo-paint-swatch" data-geneo-connection-tool-swatch data-geneo-paint-scope="connection-tool" data-geneo-paint-id="" data-geneo-paint-property="line" data-geneo-paint-open style="${geneoPaintSwatchStyle(style.line)}" aria-label="${escapeHtml(`${geneoText('sidebar.connectionColor')}: ${style.line.color}`)}" title="${escapeHtml(geneoText('sidebar.connectionColor'))}" aria-haspopup="dialog" aria-expanded="false"><span></span></button><label class="geneo-connection-tool-width"><input type="number" min="1" max="12" step="1" value="${style.width}" data-geneo-connection-tool-width aria-label="${escapeHtml(`${geneoText('editor.width')} (px)`)}" title="${escapeHtml(`${geneoText('editor.width')} (px)`)}"><span aria-hidden="true">px</span></label>${renderGeneoLineStyleButton(style.pattern, 'data-geneo-connection-tool-pattern', geneoText('controls.pattern'), { compact: true })}<button type="button" class="geneo-connection-choice" data-geneo-connection-tool-arrows aria-label="${escapeHtml(`${geneoText('controls.arrowheads')}: ${geneoArrowLabel(style.arrows)}`)}" title="${escapeHtml(`${geneoText('controls.arrowheads')}: ${geneoArrowLabel(style.arrows)}`)}" aria-haspopup="menu" aria-expanded="false">${renderGeneoConnectionArrowSample(style.arrows)}${icon.chevron}</button><span class="geneo-connection-tool-divider" aria-hidden="true"></span><button type="button" class="geneo-connection-tool-icon" data-geneo-connection-tool-reset aria-label="${escapeHtml(geneoText('editor.resetToBoardDefaults'))}" title="${escapeHtml(geneoText('editor.resetToBoardDefaults'))}">${icon.undo}</button><button type="button" class="geneo-connection-tool-icon" data-geneo-connection-panel-close aria-label="${escapeHtml(geneoText('editor.closeConnectionSettings'))}" title="${escapeHtml(geneoText('editor.closeConnectionSettings'))}">${icon.close}</button></div></section>`;
}

function renderGeneoCreationToolPanel(tool)
{
    const active = tool === 'drawing' ? 'pencil' : 'shape';
    const settings = geneoCreationToolSettings(tool);
    if (state.geneoTool !== active || !settings.panelOpen) return '';
    const appearance = settings.appearance;
    const swatch = property => `<button type="button" class="geneo-connection-tool-swatch geneo-paint-swatch ${appearance[property].enabled ? '' : 'is-none'}" data-geneo-creation-swatch="${property}" data-geneo-paint-scope="creation-tool" data-geneo-paint-id="${tool}" data-geneo-paint-property="${property}" data-geneo-paint-open style="${geneoPaintSwatchStyle(appearance[property])}" aria-label="${escapeHtml(`${geneoPaintSubjectLabel(geneoPaintSubject(property, [tool]))}: ${appearance[property].enabled ? appearance[property].color : geneoText('sidebar.none')}`)}" title="${escapeHtml(geneoPaintSubjectLabel(geneoPaintSubject(property, [tool])))}" aria-haspopup="dialog" aria-expanded="false"><span></span></button>`;
    const pattern = renderGeneoLineStyleButton(appearance.strokePattern, `data-geneo-creation-pattern="${tool}"`, geneoStrokeFieldLabel('pattern', [tool]), { compact: true });
    const width = `<label class="geneo-connection-tool-width"><input type="number" min="1" max="12" step="1" value="${appearance.strokeWidth}" data-geneo-creation-width="${tool}" aria-label="${escapeHtml(`${geneoStrokeFieldLabel('width', [tool])} (px)`)}" title="${escapeHtml(`${geneoStrokeFieldLabel('width', [tool])} (px)`)}"><span aria-hidden="true">px</span></label>`;
    const shape = tool === 'shape';
    const shapeChoice = shape ? `<button type="button" class="geneo-connection-choice geneo-creation-shape-choice" data-geneo-creation-shape-kind aria-label="${escapeHtml(`${geneoText('editor.shapeType')}: ${geneoShapeDisplayLabel(settings.shapeKind)}`)}" title="${escapeHtml(geneoText('editor.shapeType'))}" aria-haspopup="menu" aria-expanded="false"><span class="geneo-shape-option-preview shape-${escapeHtml(settings.shapeKind)}" aria-hidden="true"></span>${icon.chevron}</button>` : '';
    return `<section class="geneo-tool-settings geneo-connection-tool-panel geneo-creation-tool-panel" data-geneo-creation-panel="${tool}" role="toolbar" aria-label="${escapeHtml(geneoText(shape ? 'editor.shapeSettings' : 'editor.drawingSettings'))}"><div class="geneo-connection-tool-row">${shapeChoice}${shape ? swatch('fill') : ''}${swatch('stroke')}${width}${pattern}<span class="geneo-connection-tool-divider" aria-hidden="true"></span><button type="button" class="geneo-connection-tool-icon" data-geneo-creation-reset aria-label="${escapeHtml(geneoText('editor.resetToDefault'))}" title="${escapeHtml(geneoText('editor.resetToDefault'))}">${icon.undo}</button><button type="button" class="geneo-connection-tool-icon" data-geneo-creation-close aria-label="${escapeHtml(geneoText('editor.closeSettings'))}" title="${escapeHtml(geneoText('editor.closeSettings'))}">${icon.close}</button></div></section>`;
}

function renderGeneoConnectionSplitTool()
{
    const purposeLabel = geneoConnectionPurposeLabel(geneoConnectionToolRuntime.purpose);

    const active =
        state.geneoTool === 'connect';

    const title =
        `${geneoText('controls.connect')}: ${purposeLabel}`;

    return `
        <div
          class="tool-split ${
                active
                    ? 'active'
                    : ''
            }"
          data-tool-split="connection"
          data-geneo-toolbar-item="connect">

          <button
            class="tool-split-main"
            type="button"
            data-geneo-connection-main
            aria-pressed="${
                active
                    ? 'true'
                    : 'false'
            }"
            aria-label="${escapeHtml(title)}"
            title="${escapeHtml(title)}">

            ${icon.link}

            <span>
              ${escapeHtml(geneoText('controls.connect'))}
            </span>
          </button>

          <button
            class="tool-split-trigger"
            type="button"
            data-geneo-connection-menu
            aria-label="${
                escapeHtml(
                    geneoText('editor.connectionType')
                )
            }"
            title="${escapeHtml(geneoText('editor.connectionType'))}"
            aria-haspopup="menu"
            aria-expanded="false">

            ${icon.chevron}
          </button>
        </div>
      `;
}

// Line styles or arrowheads as drawn samples; their names are for assistive technology and tooltips.
function openGeneoLineSampleMenu(anchor, { values, current, label, nameOf, sampleOf, choose })
{
    if (!(anchor instanceof HTMLElement) || closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'menu-popover tool-options-menu geneo-line-sample-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', label);
    menu.innerHTML = values.map(value => `<button type="button" role="menuitemradio" aria-label="${escapeHtml(nameOf(value))}" title="${escapeHtml(nameOf(value))}" aria-checked="${current === value}" data-geneo-line-sample="${value}">${sampleOf(value)}</button>`).join('');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor, { align: 'left' });
    if (window.innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, label);
    const target = [...anchor.attributes].find(({ name }) => /^data-geneo-(?!line-style$)/.test(name));
    menu.addEventListener('click', event =>
    {
        const value = event.target.closest('[data-geneo-line-sample]')?.dataset.geneoLineSample;
        if (!value) return;
        closeMenu();
        choose(value);
        // The choice can draw the controls again; the same control keeps the focus.
        if (!anchor.isConnected && target) main.querySelector(`[${target.name}="${CSS.escape(target.value)}"]`)?.focus({ preventScroll: true });
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: anchor.closest('[data-geneo-connection-panel], [data-geneo-creation-panel], .geneo-inspector') });
}

// `commit` gets the new style; without it the button takes the value and reports a change, like a select.
function openGeneoLineStyleMenu(anchor, commit = null, current = anchor.value)
{
    const choose = commit || (value =>
    {
        anchor.value = value;
        anchor.dispatchEvent(new Event('change', { bubbles: true }));
    });
    openGeneoLineSampleMenu(anchor, { values: GENEO_LINE_PATTERNS, current, label: geneoText('controls.pattern'),
        nameOf: geneoPatternLabel, sampleOf: value => renderGeneoConnectionLineSample(value), choose });
}

function openGeneoConnectionStyleMenu(anchor, choice = 'pattern', scope = 'tool')
{
    const style = scope === 'default' ? selectedGeneographDiagram().connectionDefaults
        : scope === 'connection' ? geneoEffectiveConnectionStyle(selectedGeneographConnection())
            : scope === 'multi' ? { [choice]: geneoSharedConnectionValue(selectedGeneographConnections(), connection => geneoEffectiveConnectionStyle(connection)[choice]) }
                : geneoConnectionToolStyle();
    const commit = value =>
    {
        if (scope === 'default')
        {
            if (style[choice] !== value)
            {
                geneoPushHistory();
                selectedGeneographDiagram().connectionDefaults[choice] = value;
                touchGeneographBoard();
            }
            refreshGeneographConnectionsRetained();
            return;
        }
        if (scope === 'connection')
        {
            const connection = selectedGeneographConnection();
            if (connection && geneoEffectiveConnectionStyle(connection)[choice] !== value)
            {
                geneoPushHistory();
                if (value === selectedGeneographDiagram().connectionDefaults[choice]) delete connection.style[choice];
                else connection.style[choice] = value;
                touchGeneographBoard();
            }
            refreshGeneographConnectionsRetained(connection ? [connection] : []);
            return;
        }
        if (scope === 'multi')
        {
            geneoCommitMultiConnectionAppearance(choice, value);
            return;
        }
        geneoConnectionToolStyle();
        if (!anchor.closest('[data-geneo-connection-panel]'))
        {
            cancelGeneographConnectionDraft();
            geneoConnectionToolRuntime.purpose = 'automatic';
        }
        state.geneoTool = 'connect';
        if (value === selectedGeneographDiagram().connectionDefaults[choice]) delete geneoConnectionToolRuntime.overrides[choice];
        else geneoConnectionToolRuntime.overrides[choice] = value;
        geneoConnectionToolRuntime.panelOpen = true;
        if (anchor.closest('[data-geneo-connection-panel]')) refreshGeneoConnectionToolUi();
        else refreshGeneographToolChrome();
    };
    if (choice === 'pattern') openGeneoLineStyleMenu(anchor, commit, style.pattern);
    else openGeneoLineSampleMenu(anchor, { values: GENEO_CONNECTION_ARROWS, current: style.arrows, label: geneoText('controls.arrowheads'),
        nameOf: geneoArrowLabel, sampleOf: renderGeneoConnectionArrowSample, choose: commit });
}

function normalizeGeneographContentKind(
    value
)
{
    return value === 'text'
        ? 'text'
        : 'sticky';
}

function renderGeneoContentSplitTool()
{
    const kind =
        normalizeGeneographContentKind(
            state.geneoContentKind
        );

    const active =
        [
            'sticky',
            'text'
        ].includes(state.geneoTool);

    const actionLabel = geneoText(kind === 'text' ? 'node.text' : 'node.sticky');

    const selectedIcon =
        kind === 'text'
            ? icon.text
            : icon.note;

    return `
        <div
          class="tool-split ${
                active
                    ? 'active'
                    : ''
            }"
          data-tool-split="content"
          data-geneo-toolbar-item="content">

          <button
            class="tool-split-main"
            type="button"
            data-geneo-content-main
            aria-pressed="${
                active
                    ? 'true'
                    : 'false'
            }"
            aria-label="${
                escapeHtml(actionLabel)
            }"
            title="${
                escapeHtml(actionLabel)
            }">

            ${selectedIcon}

            <span>
              ${escapeHtml(geneoText('editor.notesText'))}
            </span>
          </button>

          <button
            class="tool-split-trigger"
            type="button"
            data-geneo-content-menu
            aria-label="${
                escapeHtml(
                    geneoText('editor.chooseContentType')
                )
            }"
            title="${escapeHtml(geneoText('editor.chooseContentType'))}"
            aria-haspopup="menu"
            aria-expanded="false">

            ${icon.chevron}
          </button>

          <button class="geneo-mobile-content-tool" type="button" data-geneo-mobile-content="sticky" aria-label="${escapeHtml(geneoText('node.sticky'))}" title="${escapeHtml(geneoText('node.sticky'))}" aria-pressed="${state.geneoTool === 'sticky'}">${icon.note}</button>
          <button class="geneo-mobile-content-tool" type="button" data-geneo-mobile-content="text" aria-label="${escapeHtml(geneoText('node.text'))}" title="${escapeHtml(geneoText('node.text'))}" aria-pressed="${state.geneoTool === 'text'}">${icon.text}</button>
          <button class="geneo-mobile-content-tool" type="button" data-geneo-existing-note aria-label="${escapeHtml(geneoText('editor.existingNote'))}" title="${escapeHtml(geneoText('editor.existingNote'))}">${icon.file}</button>
        </div>
      `;
}

function openGeneoContentMenu(
    anchor
)
{
    if (
        !(anchor instanceof HTMLElement)
    )
    {
        return;
    }

    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();

    const selected =
        normalizeGeneographContentKind(
            state.geneoContentKind
        );

    const rect =
        anchor.getBoundingClientRect();

    const menu =
        document.createElement('div');

    menu.className =
        'menu-popover tool-options-menu';

    menu.id =
        'projectMenu';

    menu.setAttribute(
        'role',
        'menu'
    );

    menu.setAttribute(
        'aria-label',
        geneoText('editor.chooseContentType')
    );

    menu.style.top =
        `${rect.bottom + 7}px`;

    menu.style.left =
        `${
            Math.max(
                12,
                Math.min(
                    rect.left - 118,
                    window.innerWidth - 210
                )
            )
        }px`;

    menu.innerHTML = `
        <button
          type="button"
          role="menuitemradio"
          aria-checked="${
                selected === 'sticky'
                    ? 'true'
                    : 'false'
            }"
          data-geneo-content-kind="sticky">

          ${icon.note}

          <span>
            ${escapeHtml(geneoText('node.sticky'))}
          </span>
        </button>

        <button
          type="button"
          role="menuitemradio"
          aria-checked="${
                selected === 'text'
                    ? 'true'
                    : 'false'
            }"
          data-geneo-content-kind="text">

          ${icon.text}

          <span>
            ${escapeHtml(geneoText('node.text'))}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          data-geneo-existing-note>

          ${icon.file}

          <span>
            ${escapeHtml(geneoText('editor.existingNote'))}
          </span>
        </button>
      `;

    document.body.appendChild(menu);

    anchor.setAttribute(
        'aria-expanded',
        'true'
    );

    menu.addEventListener(
        'click',
        event =>
        {
            if (event.target.closest('[data-geneo-existing-note]'))
            {
                closeMenu();
                openGeneographNotePicker();
                return;
            }

            const button =
                event.target.closest(
                    '[data-geneo-content-kind]'
                );

            if (!button) return;

            const kind =
                normalizeGeneographContentKind(
                    button.dataset
                        .geneoContentKind
                );

            state.geneoContentKind =
                kind;

            closeMenu();

            activateGeneographPlacementTool(
                kind
            );
            returnFocusToGeneoTool('[data-geneo-content-main]');
        }
    );

    bindMenuLifecycle(anchor);
}

function renderGeneoShapeSplitTool()
{
    const kind =
        normalizeGeneographShapeKind(
            geneoCreationToolSettings('shape').shapeKind
        );

    const selectedShapeLabel =
        geneoShapeDisplayLabel(kind);

    const active =
        state.geneoTool === 'shape';

    const title =
        `${geneoText('itemFilter.types.shape')}: ${
            selectedShapeLabel
        }`;

    return `
        <div
          class="tool-split ${
                active
                    ? 'active'
                    : ''
            }"
          data-tool-split="shape"
          data-geneo-toolbar-item="shape">

          <button
            class="tool-split-main"
            type="button"
            data-geneo-shape-main
            aria-haspopup="${window.innerWidth <= BREAKPOINTS.tablet ? 'dialog' : 'false'}"
            aria-expanded="false"
            aria-pressed="${
                active
                    ? 'true'
                    : 'false'
            }"
            aria-label="${escapeHtml(title)}"
            title="${escapeHtml(title)}">

            ${icon.shape}

            <span>
              ${escapeHtml(geneoText('itemFilter.types.shape'))}
            </span>
          </button>

          <button
            class="tool-split-trigger"
            type="button"
            data-geneo-shape-menu
            aria-label="${
                escapeHtml(geneoText('editor.chooseShape'))
            }"
            title="${escapeHtml(geneoText('editor.chooseShape'))}"
            aria-haspopup="menu"
            aria-expanded="false">

            ${icon.chevron}
          </button>
        </div>
      `;
}

function openGeneoShapeMenu(anchor)
{
    if (!(anchor instanceof HTMLElement)) return;
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const selected = normalizeGeneographShapeKind(geneoCreationToolSettings('shape').shapeKind);
    const rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu-popover tool-options-menu geneo-shape-options-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('editor.shapeType'));
    menu.innerHTML = GENEO_SHAPE_KINDS.map(shape => `<button type="button" role="menuitemradio" aria-label="${escapeHtml(geneoShapeDisplayLabel(shape.id))}" aria-checked="${selected === shape.id}" data-geneo-shape-kind="${escapeHtml(shape.id)}"><span class="geneo-shape-option-preview shape-${escapeHtml(shape.id)}" aria-hidden="true"></span><span>${escapeHtml(geneoShapeDisplayLabel(shape.id))}</span></button>`).join('');
    document.body.appendChild(menu);
    menu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 7 <= window.innerHeight - 12 ? rect.bottom + 7 : Math.max(12, rect.top - menu.offsetHeight - 7)}px`;
    if (window.innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, geneoText('itemFilter.types.shape'));
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-geneo-shape-kind]');
        if (!button) return;
        geneoCreationToolSettings('shape').shapeKind = normalizeGeneographShapeKind(button.dataset.geneoShapeKind);
        geneoCreationToolSettings('shape').panelOpen = true;
        closeMenu();
        if (state.geneoTool === 'shape') refreshGeneographToolChrome();
        else activateGeneographPlacementTool('shape');
        returnFocusToGeneoTool('[data-geneo-shape-main]');
    });
    bindMenuLifecycle(anchor);
}

function geneoToolbarOverflowItems(toolbar)
{
    const mobile = window.innerWidth <= BREAKPOINTS.tablet;
    const groups = [
        ['history', [['undo', 'editor.undo', icon.undo], ['redo', 'editor.redo', icon.redo]]],
        ['modes', [['select', 'editor.select', icon.cursorSelect], ['pan', 'editor.pan', icon.pan], ['pencil', 'editor.pencil', icon.edit]]],
        ['connect', [['connect', 'controls.connect', icon.link], ['connection-style', 'editor.connectionStyle', icon.link]]],
        ['person', [['person', 'editor.person', icon.profile], ['person-gender', 'editor.choosePersonGender', icon.chevron]]],
        ['place', [['place', 'node.place', icon.mapPin]]],
        ['image', [['image', 'node.image', icon.image]]],
        ['panel', [['panel', 'node.panel', icon.panel]]],
        ['content', mobile
            ? [['sticky', 'node.sticky', icon.note], ['text', 'node.text', icon.text], ['existing-note', 'editor.existingNote', icon.file]]
            : [['content', state.geneoContentKind === 'text' ? 'node.text' : 'node.sticky',
                state.geneoContentKind === 'text' ? icon.text : icon.note],
            ['content-style', 'editor.chooseContentType', icon.chevron], ['existing-note', 'editor.existingNote', icon.file]]],
        ['shape', mobile
            ? [['shape', 'itemFilter.types.shape', icon.shape]]
            : [['shape', 'itemFilter.types.shape', icon.shape], ['shape-style', 'editor.chooseShape', icon.shape]]],
        ['export', [['export', 'editor.exportBoard', icon.export]]],
        ['sync', [['sync', 'sync.title', icon.swap]]]
    ];
    return groups.flatMap(([id, actions]) =>
        geneoToolbarControl(toolbar, id)?.hasAttribute('data-geneo-hidden')
            ? actions.map(([action, labelKey, itemIcon]) => ({ action, label: geneoText(labelKey), icon: itemIcon,
                disabled: action === 'undo' ? !geneoHistoryRuntime.undo.length
                    : action === 'redo' ? !geneoHistoryRuntime.redo.length : false }))
            : []);
}

function openGeneoToolbarOverflowMenu(
    anchor
)
{
    if (
        !(anchor instanceof HTMLElement)
    )
    {
        return;
    }

    closeMenu();

    const toolbar =
        main.querySelector(
            '.geneo-editor-toolbar'
        );

    const items = geneoToolbarOverflowItems(toolbar);
    if (!items.length) return;

    const rect =
        anchor.getBoundingClientRect();

    const menu =
        document.createElement('div');

    menu.className =
        'menu-popover tool-options-menu geneo-toolbar-overflow-menu';

    menu.id =
        'projectMenu';

    menu.setAttribute(
        'role',
        'menu'
    );

    menu.setAttribute(
        'aria-label',
        geneoText('editor.moreBoardTools')
    );

    menu.style.top =
        `${rect.bottom + 7}px`;

    menu.style.left =
        `${
            Math.max(
                12,
                Math.min(
                    rect.right - 220,
                    window.innerWidth - 232
                )
            )
        }px`;

    menu.innerHTML =
        items
            .map(
                item => `
              <button
                type="button"
                role="menuitem"
                ${item.disabled ? 'disabled' : ''}
                data-geneo-toolbar-action="${
                    escapeHtml(item.action)
                }">

                ${item.icon}

                <span>
                  ${escapeHtml(item.label)}
                </span>
              </button>
            `
            )
            .join('');

    document.body.appendChild(menu);

    anchor.setAttribute(
        'aria-expanded',
        'true'
    );

    menu.addEventListener(
        'click',
        event =>
        {
            const button =
                event.target.closest(
                    '[data-geneo-toolbar-action]'
                );

            if (!button) return;

            const action =
                button.dataset
                    .geneoToolbarAction;

            if (
                action === 'connection-style'
            )
            {
                closeMenu();

                requestAnimationFrame(
                    () =>
                    {
                        openGeneoConnectionStyleMenu(
                            anchor
                        );
                    }
                );

                return;
            }

            if (action === 'shape-style' || action === 'content-style' || action === 'person-gender')
            {
                closeMenu();
                requestAnimationFrame(() => (action === 'shape-style'
                    ? openGeneoShapeMenu : action === 'content-style'
                        ? openGeneoContentMenu : openGeneoPersonGenderMenu)(anchor));
                return;
            }

            closeMenu();

            if (
                [
                    'person',
                    'place',
                    'image'
                ].includes(action)
            )
            {
                addGeneographObject(action);
                return;
            }

            if (action === 'existing-note')
            {
                openGeneographNotePicker();
                return;
            }

            if (action === 'content')
            {
                main.querySelector('[data-geneo-content-main]')?.click();
                return;
            }

            if (action === 'sticky' || action === 'text')
            {
                state.geneoContentKind = action;
                activateGeneographPlacementTool(action);
                return;
            }

            if (action === 'panel')
            {
                activateGeneographPlacementTool(
                    'panel'
                );

                return;
            }

            if (action === 'connect')
            {
                activateGeneographConnectionTool();
                return;
            }

            if (action === 'shape')
            {
                if (window.innerWidth <= BREAKPOINTS.tablet) openGeneoShapeMenu(anchor);
                else activateGeneographPlacementTool('shape');
                return;
            }

            if (['undo', 'redo', 'select', 'pan', 'pencil'].includes(action))
            {
                main.querySelector(action === 'undo' || action === 'redo'
                    ? `[data-geneo-${action}]` : `[data-geneo-tool="${action}"]`)?.click();
                return;
            }

            if (action === 'export')
            {
                openGeneographExportDialog();
            }

            if (action === 'sync') openGeneographTreeImport();
        }
    );

    bindMenuLifecycle(anchor);
}

// The Sync button (#908) counts the linked objects that differ from the
// project, and reads "In sync" when none do.
function renderGeneographSyncButton()
{
    const count = geneographSyncDifferenceCount();
    const label = count ? geneoText('sync.toolbarCount', { count }) : geneoText('sync.toolbar');
    return `<button class="geneo-toolbar-button ${count ? 'has-sync-count' : ''}" type="button" data-geneo-toolbar-item="sync" data-geneo-sync-all
        aria-label="${escapeHtml(count ? geneoText('sync.toolbarLabel', { count }) : geneoText('sync.title'))}" title="${escapeHtml(geneoText('sync.title'))}">
        ${icon.swap}<span>${escapeHtml(label)}</span></button>`;
}

const GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT = [
    'export', 'sync', 'shape', 'content', 'panel', 'image', 'place',
    'person', 'connect', 'modes', 'history'
];

function geneoToolbarControl(toolbar, id)
{
    if (id === 'modes') return toolbar?.querySelector('.geneo-tool-group');
    if (id === 'history') return toolbar?.querySelector('.geneo-history-group');
    return toolbar?.querySelector(`[data-geneo-toolbar-item="${id}"]`);
}

function geneoVisibleToolbarButtons(
    toolbar
)
{
    if (!toolbar) return [];

    return [
        ...toolbar.querySelectorAll(
            'button:not(:disabled)'
        )
    ].filter(
        button =>
            button.getClientRects().length > 0
          && getComputedStyle(button)
              .visibility !== 'hidden'
    );
}

function syncGeneoToolbarTabStops(
    toolbar,
    preferredButton = null
)
{
    const buttons =
        geneoVisibleToolbarButtons(
            toolbar
        );

    if (!buttons.length) return;

    const current =
        buttons.includes(preferredButton)
            ? preferredButton
            : buttons.includes(
                document.activeElement
            )
                ? document.activeElement
                : buttons.find(
                    button =>
                        button.tabIndex === 0
                )
              || buttons[0];

    buttons.forEach(
        button =>
        {
            button.tabIndex =
                button === current
                    ? 0
                    : -1;
        }
    );
}

function focusGeneographToolbar()
{
    geneoVisibleToolbarButtons(main.querySelector('.geneo-editor-toolbar'))
        .find(button => button.tabIndex === 0)?.focus();
}

// After a keyboard choice in a tool menu, the tool itself, or the overflow button
// while the tool is inside it, takes the focus the closed menu held.
function returnFocusToGeneoTool(selector)
{
    if (!lastInteractionWasKeyboard) return;
    [selector, '[data-geneo-toolbar-overflow]'].map(item => main.querySelector(item))
        .find(button => button?.getClientRects().length)?.focus({ preventScroll: true });
}

function bindGeneographToolbarDensity()
{
    const toolbar =
        main.querySelector(
            '.geneo-editor-toolbar'
        );

    if (!toolbar) return;

    geneoToolbarResizeObserver
        ?.disconnect();

    const updateDensity = width =>
    {
        const focused = toolbar.contains(document.activeElement) ? document.activeElement : null;
        const left = toolbar.querySelector('.geneo-editor-toolbar-left');
        const right = toolbar.querySelector('.geneo-editor-toolbar-right');
        const objects = toolbar.querySelector('.geneo-toolbar-objects');
        toolbar.dataset.toolbarDensity = width >= 1320 ? 'expanded' : 'adaptive';
        delete toolbar.dataset.geneoOverflow;
        GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT.forEach(id =>
        {
            const control = geneoToolbarControl(toolbar, id);
            control?.removeAttribute('data-geneo-icon-only');
            control?.removeAttribute('data-geneo-hidden');
        });
        objects?.removeAttribute('data-geneo-hidden');
        if (width < 1320)
        {
            const style = getComputedStyle(toolbar);
            const available = width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
                - parseFloat(style.columnGap || style.gap || 0);
            const contentWidth = container =>
            {
                const children = [...container.children]
                    .filter(child => getComputedStyle(child).display !== 'none');
                const gap = parseFloat(getComputedStyle(container).columnGap || 0);
                return children.reduce((sum, child) => sum + Math.max(
                    child.scrollWidth, child.getBoundingClientRect().width), 0)
                    + Math.max(0, children.length - 1) * gap;
            };
            const fits = () => contentWidth(left) + contentWidth(right)
                + (width > 900 && toolbar.querySelector('.geneo-tool-group.is-icon-only:not([data-geneo-icon-only]):not([data-geneo-hidden])')
                    ? 84 : 0) <= available + 1;
            // Tools keep their labels together or drop them together (#840).
            if (!fits())
                for (const id of GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT.filter(id => id !== 'history'))
                    geneoToolbarControl(toolbar, id)?.setAttribute('data-geneo-icon-only', '');
            const overflowOrder = width <= 900
                ? GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT.filter(id => !['history', 'modes', 'connect'].includes(id)).concat('history')
                : GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT;
            for (const id of overflowOrder)
            {
                if (fits()) break;
                geneoToolbarControl(toolbar, id)?.setAttribute('data-geneo-hidden', '');
                toolbar.dataset.geneoOverflow = 'true';
                if ([...objects.children].every(child => child.hasAttribute('data-geneo-hidden')))
                    objects.setAttribute('data-geneo-hidden', '');
            }
        }
        syncGeneoToolbarTabStops(toolbar);
        // A tool that moved into the overflow menu hands its focus to the tab stop.
        if (focused && !focused.getClientRects().length) focusGeneographToolbar();
    };

    updateDensity(
        toolbar.getBoundingClientRect()
            .width
    );

    if (
        typeof ResizeObserver
          === 'function'
    )
    {
        geneoToolbarResizeObserver =
            new ResizeObserver(
                entries =>
                {
                    const entry =
                        entries[0];

                    if (!entry) return;

                    updateDensity(
                        entry.contentRect.width
                    );
                }
            );

        geneoToolbarResizeObserver
            .observe(toolbar);
    }
}

function bindGeneographToolbarKeyboard()
{
    const toolbar =
        main.querySelector(
            '.geneo-editor-toolbar'
        );

    if (!toolbar) return;

    syncGeneoToolbarTabStops(
        toolbar
    );

    toolbar.addEventListener(
        'focusin',
        event =>
        {
            const button =
                event.target.closest('button');

            if (!button) return;

            syncGeneoToolbarTabStops(
                toolbar,
                button
            );
        }
    );

    toolbar.addEventListener(
        'keydown',
        event =>
        {
            if (
                ![
                    'ArrowLeft',
                    'ArrowRight',
                    'Home',
                    'End'
                ].includes(event.key)
            )
            {
                return;
            }

            const current =
                event.target.closest('button');

            if (!current) return;

            const buttons =
                geneoVisibleToolbarButtons(
                    toolbar
                );

            const index =
                buttons.indexOf(current);

            if (index < 0) return;

            event.preventDefault();

            let nextIndex =
                index;

            if (event.key === 'Home')
            {
                nextIndex = 0;
            }
            else if (event.key === 'End')
            {
                nextIndex =
                    buttons.length - 1;
            }
            else
            {
                const direction =
                    event.key === 'ArrowRight'
                        ? 1
                        : -1;

                nextIndex =
                    (
                        index
                + direction
                + buttons.length
                    ) % buttons.length;
            }

            const nextButton =
                buttons[nextIndex];

            syncGeneoToolbarTabStops(
                toolbar,
                nextButton
            );

            nextButton?.focus();
        }
    );
}
