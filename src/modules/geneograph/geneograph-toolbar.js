// Geneograph editor toolbar: tool buttons, split-tool menus, overflow, density and keyboard order.

// Modes are always icons; the tooltip and accessible name carry the name (#967).
function renderGeneoModeTool(type, iconSvg, label)
{
    const active = state.geneoTool === type;
    return `<button class="geneo-tool ${active ? 'active' : ''}" type="button" data-geneo-tool="${escapeHtml(type)}"
        aria-pressed="${active ? 'true' : 'false'}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${iconSvg}</button>`;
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

// Place and image add a record-backed object; panel and text start a placement tool.
// Layout tools are always icons (`iconOnly`); the others drop their label when space runs out.
function renderGeneoToolbarObjectButton(type, iconSvg, label, { iconOnly = false } = {})
{
    const isPlacementTool = ['panel', 'text'].includes(type);
    const active = isPlacementTool && state.geneoTool === type;
    const actionLabel = geneoText('editor.objectActions.' + type);
    return `<button class="geneo-toolbar-object ${iconOnly ? 'is-icon-only' : ''} ${active ? 'active' : ''}" type="button"
        data-geneo-toolbar-item="${escapeHtml(type)}"
        ${isPlacementTool ? `data-geneo-placement-tool="${escapeHtml(type)}" aria-pressed="${active ? 'true' : 'false'}"` : `data-geneo-add="${escapeHtml(type)}"`}
        title="${escapeHtml(actionLabel)}" aria-label="${escapeHtml(actionLabel)}">
        ${iconSvg}${iconOnly ? '' : `<span class="geneo-toolbar-label">${escapeHtml(label)}</span>`}</button>`;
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
            ${icon.personOutline}
            <span class="geneo-toolbar-label">${escapeHtml(geneoText('editor.person'))}</span>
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
    const active = state.geneoTool === 'connect';
    const title = `${geneoText('controls.connect')}: ${geneoConnectionPurposeLabel(geneoConnectionToolRuntime.purpose)}`;
    return `<div class="tool-split ${active ? 'active' : ''}" data-tool-split="connection" data-geneo-toolbar-item="connect">
        <button class="tool-split-main" type="button" data-geneo-connection-main aria-pressed="${active ? 'true' : 'false'}"
          aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}">${icon.connector}</button>
        <button class="tool-split-trigger" type="button" data-geneo-connection-menu
          aria-label="${escapeHtml(geneoText('editor.connectionType'))}" title="${escapeHtml(geneoText('editor.connectionType'))}"
          aria-haspopup="menu" aria-expanded="false">${icon.chevron}</button>
      </div>`;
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

// Note places a sticky; its menu also links an existing project note (#967).
function renderGeneoNoteSplitTool()
{
    const active = state.geneoTool === 'sticky';
    const actionLabel = geneoText('editor.objectActions.sticky');
    return `<div class="tool-split ${active ? 'active' : ''}" data-tool-split="note" data-geneo-toolbar-item="note">
        <button class="tool-split-main" type="button" data-geneo-note-main aria-pressed="${active ? 'true' : 'false'}"
          aria-label="${escapeHtml(actionLabel)}" title="${escapeHtml(actionLabel)}">
          ${icon.note}<span class="geneo-toolbar-label">${escapeHtml(geneoText('editor.note'))}</span></button>
        <button class="tool-split-trigger" type="button" data-geneo-note-menu
          aria-label="${escapeHtml(geneoText('editor.chooseNote'))}" title="${escapeHtml(geneoText('editor.chooseNote'))}"
          aria-haspopup="menu" aria-expanded="false">${icon.chevron}</button>
      </div>`;
}

function openGeneoNoteMenu(anchor)
{
    if (!(anchor instanceof HTMLElement) || closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu tool-options-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('editor.chooseNote'));
    menu.innerHTML = renderActionMenuGroups([{ items: [
        { action: 'sticky', text: geneoText('node.sticky'), icon: icon.note },
        { action: 'existing-note', text: geneoText('editor.existingNote'), icon: icon.file }
    ] }], 'data-geneo-note-action');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor, { align: 'left' });
    if (window.innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, geneoText('editor.chooseNote'));
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-geneo-note-action]')?.dataset.geneoNoteAction;
        if (!action) return;
        closeMenu();
        if (action === 'existing-note')
        {
            openGeneographNotePicker();
            return;
        }
        activateGeneographPlacementTool('sticky');
        returnFocusToGeneoTool('[data-geneo-note-main]');
    });
    bindMenuLifecycle(anchor);
}

function renderGeneoShapeSplitTool()
{
    const active = state.geneoTool === 'shape';
    const title = `${geneoText('itemFilter.types.shape')}: ${geneoShapeDisplayLabel(normalizeGeneographShapeKind(geneoCreationToolSettings('shape').shapeKind))}`;
    return `<div class="tool-split ${active ? 'active' : ''}" data-tool-split="shape" data-geneo-toolbar-item="shape">
        <button class="tool-split-main" type="button" data-geneo-shape-main aria-pressed="${active ? 'true' : 'false'}"
          aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}">${icon.shapesOutline}</button>
        <button class="tool-split-trigger" type="button" data-geneo-shape-menu
          aria-label="${escapeHtml(geneoText('editor.chooseShape'))}" title="${escapeHtml(geneoText('editor.chooseShape'))}"
          aria-haspopup="menu" aria-expanded="false">${icon.chevron}</button>
      </div>`;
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

// The More menu lists what the toolbar hides, in the toolbar's groups and order.
function geneoToolbarOverflowGroups(toolbar)
{
    const hidden = id => geneoToolbarControl(toolbar, id)?.hasAttribute('data-geneo-hidden');
    const item = (action, key, itemIcon, extra) => ({ action, text: geneoText(key), icon: itemIcon, ...extra });
    const syncCount = geneographSyncDifferenceCount();
    return [
        hidden('history') && { label: geneoText('editor.history'), items: [
            item('undo', 'editor.undo', icon.undo, { disabled: !geneoHistoryRuntime.undo.length }),
            item('redo', 'editor.redo', icon.redo, { disabled: !geneoHistoryRuntime.redo.length })] },
        hidden('objects') && { label: geneoText('editor.addObjects'), items: [
            item('person', 'editor.person', icon.personOutline),
            item('place', 'node.place', icon.mapPin),
            item('image', 'node.image', icon.image),
            item('sticky', 'node.sticky', icon.note),
            item('existing-note', 'editor.existingNote', icon.file)] },
        hidden('layout') && { label: geneoText('editor.layoutTools'), items: [
            item('text', 'node.text', icon.text),
            item('panel', 'node.panel', icon.panel),
            item('shape', 'itemFilter.types.shape', icon.shapesOutline)] },
        { items: [
            hidden('sync') && { action: 'sync', icon: icon.swap,
                text: syncCount ? geneoText('sync.toolbarLabel', { count: syncCount }) : geneoText('sync.title') },
            hidden('export') && item('export', 'editor.exportBoard', icon.export)] }
    ];
}

function openGeneoToolbarOverflowMenu(anchor)
{
    if (!(anchor instanceof HTMLElement)) return;
    closeMenu();
    const html = renderActionMenuGroups(geneoToolbarOverflowGroups(main.querySelector('.geneo-editor-toolbar')), 'data-geneo-toolbar-action');
    if (!html) return;
    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu geneo-toolbar-overflow-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText('editor.moreBoardTools'));
    menu.innerHTML = html;
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-geneo-toolbar-action]')?.dataset.geneoToolbarAction;
        if (!action) return;
        closeMenu();
        if (action === 'undo') undoGeneographChange();
        else if (action === 'redo') redoGeneographChange();
        else if (['person', 'place', 'image'].includes(action)) addGeneographObject(action);
        else if (['sticky', 'text', 'panel', 'shape'].includes(action)) activateGeneographPlacementTool(action);
        else if (action === 'existing-note') openGeneographNotePicker();
        else if (action === 'sync') openGeneographTreeImport();
        else if (action === 'export') openGeneographExportDialog();
    });
    bindMenuLifecycle(anchor);
}

// The Sync button (#908) counts the linked objects that differ from the
// project, and reads "In sync" when none do. Without its label the count
// shows as a badge.
function renderGeneographSyncButton()
{
    const count = geneographSyncDifferenceCount();
    const label = count ? geneoText('sync.toolbarCount', { count }) : geneoText('sync.toolbar');
    const name = count ? geneoText('sync.toolbarLabel', { count }) : geneoText('sync.title');
    return `<button class="geneo-toolbar-button geneo-sync-button" type="button" data-geneo-toolbar-item="sync" data-geneo-sync-all
        aria-label="${escapeHtml(name)}" title="${escapeHtml(name)}">
        ${icon.swap}<span class="geneo-toolbar-label">${escapeHtml(label)}</span>${count ? `<span class="geneo-sync-badge" aria-hidden="true">${count}</span>` : ''}</button>`;
}

function renderGeneoHistoryButton(kind)
{
    const label = geneoText(`editor.${kind}`);
    return `<button class="geneo-toolbar-button geneo-icon-button" type="button" data-geneo-${kind}
        aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" ${geneoHistoryRuntime[kind].length ? '' : 'disabled'}>${icon[kind]}</button>`;
}

// Four steady groups (#967): history, modes with Connect, objects that add
// project records, and layout. Every button carries a tooltip.
function renderGeneographEditorToolbar()
{
    const text = key => escapeHtml(geneoText(key));
    return `<div class="geneo-editor-toolbar" role="toolbar" aria-label="${text('editor.geneographBoardTools')}">
      <div class="geneo-editor-toolbar-left">
        <div class="geneo-history-group" role="group" data-geneo-toolbar-group="history" aria-label="${text('editor.history')}">
          ${renderGeneoHistoryButton('undo')}${renderGeneoHistoryButton('redo')}
        </div>
        <div class="geneo-tool-group" role="group" data-geneo-toolbar-group="modes" aria-label="${text('editor.workingMode')}">
          ${renderGeneoModeTool('select', icon.marqueeSelect, geneoText('editor.select'))}
          ${renderGeneoModeTool('pan', icon.pan, geneoText('editor.pan'))}
          ${renderGeneoModeTool('pencil', icon.freehand, geneoText('editor.pencil'))}
          ${renderGeneoConnectionSplitTool()}
        </div>
        <div class="geneo-toolbar-group" role="group" data-geneo-toolbar-group="objects" aria-label="${text('editor.addObjects')}">
          ${renderGeneoPersonSplitTool()}
          ${renderGeneoToolbarObjectButton('place', icon.mapPin, geneoText('node.place'))}
          ${renderGeneoToolbarObjectButton('image', icon.image, geneoText('node.image'))}
          ${renderGeneoNoteSplitTool()}
        </div>
        <div class="geneo-toolbar-group" role="group" data-geneo-toolbar-group="layout" aria-label="${text('editor.layoutTools')}">
          ${renderGeneoToolbarObjectButton('text', icon.text, geneoText('node.text'), { iconOnly: true })}
          ${renderGeneoToolbarObjectButton('panel', icon.panel, geneoText('node.panel'), { iconOnly: true })}
          ${renderGeneoShapeSplitTool()}
        </div>
      </div>
      <div class="geneo-editor-toolbar-right">
        ${renderGeneographSyncButton()}
        <button class="geneo-toolbar-button" type="button" data-geneo-toolbar-item="export" data-geneo-export
          aria-label="${text('editor.exportBoard')}" title="${text('editor.exportBoard')}">
          ${icon.export}<span class="geneo-toolbar-label">${text('editor.export')}</span></button>
        <button class="geneo-toolbar-button geneo-icon-button geneo-toolbar-overflow" type="button" data-geneo-toolbar-overflow
          aria-label="${text('editor.moreBoardTools')}" title="${text('editor.moreBoardTools')}"
          aria-haspopup="menu" aria-expanded="false">${icon.more}</button>
      </div>
    </div>`;
}

// When the tools do not fit, labels go first (objects, then Sync and Export),
// then whole groups move into More from the right; modes always stay.
const GENEO_TOOLBAR_LABEL_STEPS = [['objects'], ['sync', 'export']];
const GENEO_TOOLBAR_OVERFLOW_STEPS = ['layout', 'export', 'objects', 'sync', 'history'];

function geneoToolbarControl(toolbar, id)
{
    return toolbar?.querySelector(`[data-geneo-toolbar-group="${id}"], [data-geneo-toolbar-item="${id}"]`);
}

function geneoVisibleToolbarButtons(toolbar)
{
    if (!toolbar) return [];
    return [...toolbar.querySelectorAll('button:not(:disabled)')]
        .filter(button => button.getClientRects().length > 0 && getComputedStyle(button).visibility !== 'hidden');
}

function syncGeneoToolbarTabStops(toolbar, preferredButton = null)
{
    const buttons = geneoVisibleToolbarButtons(toolbar);
    if (!buttons.length) return;
    const current = buttons.includes(preferredButton) ? preferredButton
        : buttons.includes(document.activeElement) ? document.activeElement
            : buttons.find(button => button.tabIndex === 0) || buttons[0];
    buttons.forEach(button => { button.tabIndex = button === current ? 0 : -1; });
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
    const toolbar = main.querySelector('.geneo-editor-toolbar');
    if (!toolbar) return;
    geneoToolbarResizeObserver?.disconnect();
    const left = toolbar.querySelector('.geneo-editor-toolbar-left');
    const right = toolbar.querySelector('.geneo-editor-toolbar-right');
    const contentWidth = container =>
    {
        const children = [...container.children].filter(child => getComputedStyle(child).display !== 'none');
        const gap = parseFloat(getComputedStyle(container).columnGap) || 0;
        return children.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) + Math.max(0, children.length - 1) * gap;
    };
    const updateDensity = () =>
    {
        const focused = toolbar.contains(document.activeElement) ? document.activeElement : null;
        delete toolbar.dataset.geneoOverflow;
        toolbar.querySelectorAll('[data-geneo-icon-only], [data-geneo-hidden]').forEach(control =>
        {
            control.removeAttribute('data-geneo-icon-only');
            control.removeAttribute('data-geneo-hidden');
        });
        const style = getComputedStyle(toolbar);
        const available = toolbar.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
            - (parseFloat(style.columnGap) || 0);
        const fits = () => contentWidth(left) + contentWidth(right) <= available + 1;
        for (const step of GENEO_TOOLBAR_LABEL_STEPS)
        {
            if (fits()) break;
            step.forEach(id => geneoToolbarControl(toolbar, id)?.setAttribute('data-geneo-icon-only', ''));
        }
        for (const id of GENEO_TOOLBAR_OVERFLOW_STEPS)
        {
            if (fits()) break;
            geneoToolbarControl(toolbar, id)?.setAttribute('data-geneo-hidden', '');
            toolbar.dataset.geneoOverflow = 'true';
        }
        syncGeneoToolbarTabStops(toolbar);
        // A tool that moved into the overflow menu hands its focus to the tab stop.
        if (focused && !focused.getClientRects().length) focusGeneographToolbar();
    };
    updateDensity();
    if (typeof ResizeObserver !== 'function') return;
    geneoToolbarResizeObserver = new ResizeObserver(updateDensity);
    geneoToolbarResizeObserver.observe(toolbar);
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
