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

function exportGeneographBoard(anchor = null)
{
    openGeneographExportMenu(anchor || main.querySelector('[data-geneo-export]')
        || main.querySelector('[data-geneo-toolbar-overflow]'));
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

function restoreGeneoMenuFocusAfterEscape(anchor)
{
    if (anchor.closest('.tool-split'))
    {
        suppressSplitFocusAfterEscape(anchor);
    }
    else anchor.focus({ preventScroll: true });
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
    if (window.innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, geneoText('editor.choosePersonGender'));
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event => {
        const button = event.target.closest('[data-geneo-person-gender]');
        if (!button) return;
        state.geneoPersonGender = button.dataset.geneoPersonGender;
        closeMenu();
        addGeneographObject('person');
    });
    menu.addEventListener('keydown', event => {
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
            restoreGeneoMenuFocusAfterEscape(anchor);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        } else if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
        }
    });
    bindMenuLifecycle(anchor);
    requestAnimationFrame(() => menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }));
}

function renderGeneoConnectionLineSample(pattern, color = 'currentColor')
{
    const dash = geneoConnectionDashArray(pattern, 2);
    return `<svg class="geneo-line-sample" viewBox="0 0 88 16" aria-hidden="true"><line x1="3" y1="8" x2="85" y2="8" stroke="${escapeHtml(color)}" stroke-width="2" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}></line></svg>`;
}

function renderGeneoConnectionStyleFields(style, scope)
{
    const prefix = scope === 'default' ? 'geneo-connection-default' : 'geneo-connection-tool';
    return `<div class="geneo-connection-style-fields" data-geneo-connection-fields="${scope}">
      <div class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('controls.pattern'))}</span><button type="button" class="geneo-connection-default-pattern" data-${prefix}-pattern aria-label="${escapeHtml(`${geneoText('controls.pattern')}: ${geneoPatternLabel(style.pattern)}`)}" title="${escapeHtml(geneoPatternLabel(style.pattern))}" aria-haspopup="menu" aria-expanded="false">${renderGeneoConnectionLineSample(style.pattern)}<span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></button></div>
      <label class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.width'))}</span><span class="geneo-number-unit"><input class="geneo-input" type="number" min="1" max="12" step="1" value="${style.width}" data-${prefix}-width><span aria-hidden="true">px</span></span></label>
      ${renderGeneoPaintControl({ scope: 'connection-default', property: 'line' })}
      <fieldset class="geneo-connection-arrows"><legend class="geneo-setting-label">${escapeHtml(geneoText('controls.arrowheads'))}</legend><div class="geneo-connection-arrow-options">${GENEO_CONNECTION_ARROWS.map(value => `<label><input type="radio" name="${prefix}-arrows" value="${value}" data-${prefix}-arrows ${style.arrows === value ? 'checked' : ''}><span>${escapeHtml(geneoArrowLabel(value))}</span></label>`).join('')}</div></fieldset>
      <div class="geneo-person-card-radius-row geneo-connection-radius-row"><label class="geneo-field" for="geneoConnectionDefaultRadius"><span class="geneo-setting-label">${escapeHtml(geneoText('editor.cornerRadius'))}</span><span class="geneo-selection-help">0–32 px</span></label><input class="geneo-input" id="geneoConnectionDefaultRadius" type="number" min="0" max="32" step="1" value="${style.cornerRadius}" data-geneo-connection-default-radius></div>
      <label class="geneo-check geneo-connection-date-default"><input type="checkbox" data-geneo-connection-default-dates ${style.showRelationshipDates ? 'checked' : ''}><span>${escapeHtml(geneoText('editor.showRelationshipDateOnBoard'))}</span></label>
    </div>`;
}

function renderGeneoConnectionInspectorStyleFields(connection)
{
    const style = geneoEffectiveConnectionStyle(connection);
    return `<div class="geneo-connection-style-fields" data-geneo-connection-fields="inspector">
      <div class="geneo-field"><span class="geneo-setting-label">${escapeHtml(geneoText('controls.pattern'))}</span><button type="button" class="geneo-connection-default-pattern" data-geneo-connection-inspector-pattern aria-label="${escapeHtml(`${geneoText('controls.pattern')}: ${geneoPatternLabel(style.pattern)}`)}" title="${escapeHtml(geneoPatternLabel(style.pattern))}" aria-haspopup="menu" aria-expanded="false" ${style.line.enabled ? '' : 'disabled'}>${renderGeneoConnectionLineSample(style.pattern)}<span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></button></div>
      <div class="geneo-field"><label class="geneo-setting-label" for="geneoConnectionStrokeWidth">${escapeHtml(geneoText('editor.width'))}</label><span class="geneo-number-unit"><input class="geneo-input" id="geneoConnectionStrokeWidth" type="number" min="1" max="12" step="1" value="${style.width}" data-geneo-stroke-width="connection"><span aria-hidden="true">px</span></span></div>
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
    if (innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, geneoText('editor.connectionType'));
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
            return;
        }
        anchor.innerHTML = `${option.dataset.purpose === 'visual' ? icon.link : icon.tree}${icon.chevron}`;
        anchor.classList.remove('needs-choice');
        const label = `${geneoText('editor.connectionType')}: ${geneoConnectionPurposeLabel(option.dataset.purpose)}`;
        anchor.title = label; anchor.setAttribute('aria-label', label);
        anchor.focus({ preventScroll: true });
        updateGeneographConnectionTip();
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu(); restoreGeneoMenuFocusAfterEscape(anchor); }
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
        {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: anchor.closest('[data-geneo-connection-panel]') });
    requestAnimationFrame(() => menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }));
}

function renderGeneoConnectionToolPanel()
{
    if (state.geneoTool !== 'connect' || !geneoConnectionToolRuntime.panelOpen) return '';
    const style = geneoConnectionToolStyle();
    return `<section class="geneo-tool-settings geneo-connection-tool-panel" data-geneo-connection-panel role="toolbar" aria-label="${escapeHtml(geneoText('editor.connectionSettings'))}"><div class="geneo-connection-tool-row">${renderGeneoConnectionPurposeButton()}<button type="button" class="geneo-connection-choice" data-geneo-connection-tool-pattern aria-label="${escapeHtml(`${geneoText('controls.pattern')}: ${geneoPatternLabel(style.pattern)}`)}" title="${escapeHtml(geneoPatternLabel(style.pattern))}" aria-haspopup="menu" aria-expanded="false">${renderGeneoConnectionLineSample(style.pattern)}${icon.chevron}</button><button type="button" class="geneo-connection-tool-swatch geneo-paint-swatch" data-geneo-connection-tool-swatch data-geneo-paint-scope="connection-tool" data-geneo-paint-id="" data-geneo-paint-property="line" data-geneo-paint-open style="${geneoPaintSwatchStyle(style.line)}" aria-label="${escapeHtml(`${geneoText('sidebar.connectionColor')}: ${style.line.color}`)}" title="${escapeHtml(geneoText('sidebar.connectionColor'))}" aria-haspopup="dialog" aria-expanded="false"><span></span></button><label class="geneo-connection-tool-width"><input type="number" min="1" max="12" step="1" value="${style.width}" data-geneo-connection-tool-width aria-label="${escapeHtml(`${geneoText('editor.width')} (px)`)}" title="${escapeHtml(`${geneoText('editor.width')} (px)`)}"><span aria-hidden="true">px</span></label><button type="button" class="geneo-connection-choice" data-geneo-connection-tool-arrows aria-label="${escapeHtml(`${geneoText('controls.arrowheads')}: ${geneoArrowLabel(style.arrows)}`)}" title="${escapeHtml(`${geneoText('controls.arrowheads')}: ${geneoArrowLabel(style.arrows)}`)}" aria-haspopup="menu" aria-expanded="false">${renderGeneoConnectionArrowSample(style.arrows)}${icon.chevron}</button><span class="geneo-connection-tool-divider" aria-hidden="true"></span><button type="button" class="geneo-connection-tool-icon" data-geneo-connection-tool-reset aria-label="${escapeHtml(geneoText('editor.resetToBoardDefaults'))}" title="${escapeHtml(geneoText('editor.resetToBoardDefaults'))}">${icon.undo}</button><button type="button" class="geneo-connection-tool-icon" data-geneo-connection-panel-close aria-label="${escapeHtml(geneoText('editor.closeConnectionSettings'))}" title="${escapeHtml(geneoText('editor.closeConnectionSettings'))}">${icon.close}</button></div></section>`;
}

function renderGeneoCreationToolPanel(tool)
{
    const active = tool === 'drawing' ? 'pencil' : 'shape';
    const settings = geneoCreationToolSettings(tool);
    if (state.geneoTool !== active || !settings.panelOpen) return '';
    const appearance = settings.appearance;
    const swatch = property => `<button type="button" class="geneo-connection-tool-swatch geneo-paint-swatch ${appearance[property].enabled ? '' : 'is-none'}" data-geneo-creation-swatch="${property}" data-geneo-paint-scope="creation-tool" data-geneo-paint-id="${tool}" data-geneo-paint-property="${property}" data-geneo-paint-open style="${geneoPaintSwatchStyle(appearance[property])}" aria-label="${escapeHtml(`${geneoPaintSubjectLabel(property)}: ${appearance[property].enabled ? appearance[property].color : geneoText('sidebar.none')}`)}" title="${escapeHtml(geneoPaintSubjectLabel(property))}" aria-haspopup="dialog" aria-expanded="false"><span></span></button>`;
    const pattern = `<button type="button" class="geneo-connection-choice" data-geneo-creation-pattern="${tool}" aria-label="${escapeHtml(`${geneoText('controls.pattern')}: ${geneoPatternLabel(appearance.strokePattern)}`)}" title="${escapeHtml(geneoText('controls.strokePattern'))}" aria-haspopup="menu" aria-expanded="false">${renderGeneoConnectionLineSample(appearance.strokePattern)}${icon.chevron}</button>`;
    const width = `<label class="geneo-connection-tool-width"><input type="number" min="1" max="12" step="1" value="${appearance.strokeWidth}" data-geneo-creation-width="${tool}" aria-label="${escapeHtml(`${geneoText('editor.strokeWidth')} (px)`)}" title="${escapeHtml(`${geneoText('editor.strokeWidth')} (px)`)}"><span aria-hidden="true">px</span></label>`;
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

function openGeneoConnectionStyleMenu(anchor, choice = 'pattern', scope = 'tool')
{
    if (!(anchor instanceof HTMLElement)) return;
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const style = scope === 'default' ? selectedGeneographDiagram().connectionDefaults
        : scope === 'connection' ? geneoEffectiveConnectionStyle(selectedGeneographConnection())
            : scope === 'multi' ? { [choice]: geneoSharedConnectionValue(selectedGeneographConnections(), connection => geneoEffectiveConnectionStyle(connection)[choice]) }
                : geneoConnectionToolStyle();
    const arrows = choice === 'arrows';
    const values = arrows ? GENEO_CONNECTION_ARROWS : GENEO_CONNECTION_PATTERNS;
    const label = arrows ? geneoText('controls.arrowheads') : geneoText('editor.connectionPattern');
    const rect = anchor.getBoundingClientRect();
    const menu = document.createElement('div');
    menu.className = 'menu-popover tool-options-menu';
    menu.id = 'projectMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', label);
    menu.innerHTML = values.map(value => `<button type="button" role="menuitemradio" aria-label="${escapeHtml(arrows ? geneoArrowLabel(value) : geneoPatternLabel(value))}" title="${escapeHtml(arrows ? geneoArrowLabel(value) : geneoPatternLabel(value))}" aria-checked="${style[choice] === value}" data-geneo-connector="${value}">${arrows ? renderGeneoConnectionArrowSample(value) : renderGeneoConnectionLineSample(value)}</button>`).join('');
    document.body.appendChild(menu);
    menu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 7 <= window.innerHeight - 12
        ? rect.bottom + 7 : Math.max(12, rect.top - menu.offsetHeight - 7)}px`;
    if (window.innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, label);
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-geneo-connector]');
        if (!button) return;
        const value = button.dataset.geneoConnector;
        if (scope === 'default')
        {
            if (style[choice] !== value)
            {
                geneoPushHistory();
                selectedGeneographDiagram().connectionDefaults[choice] = value;
                touchGeneographBoard();
            }
            closeMenu();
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
            closeMenu();
            refreshGeneographConnectionsRetained(connection ? [connection] : []);
            return;
        }
        if (scope === 'multi')
        {
            geneoCommitMultiConnectionAppearance(choice, value);
            closeMenu();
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
        closeMenu();
        if (anchor.closest('[data-geneo-connection-panel]')) refreshGeneoConnectionToolUi();
        else refreshGeneographToolChrome();
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
            restoreGeneoMenuFocusAfterEscape(anchor);
        }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        {
            event.preventDefault();
            items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
        else if (event.key === 'Home' || event.key === 'End')
        {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
        }
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: anchor.closest('[data-geneo-connection-panel], .geneo-inspector') });
    requestAnimationFrame(() => menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }));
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
        }
    );

    menu.addEventListener(
        'keydown',
        event =>
        {
            const items = [
                ...menu.querySelectorAll(
                    '[role="menuitemradio"]'
                )
            ];

            const index =
                items.indexOf(
                    document.activeElement
                );

            if (event.key === 'Escape')
            {
                event.preventDefault();
                event.stopPropagation();

                closeMenu();
                restoreGeneoMenuFocusAfterEscape(anchor);

                return;
            }

            if (
                event.key === 'ArrowDown'
            || event.key === 'ArrowUp'
            )
            {
                event.preventDefault();

                const direction =
                    event.key === 'ArrowDown'
                        ? 1
                        : -1;

                items[
                    (
                        index
                + direction
                + items.length
                    ) % items.length
                ]?.focus();

                return;
            }

            if (
                event.key === 'Home'
            || event.key === 'End'
            )
            {
                event.preventDefault();

                items[
                    event.key === 'Home'
                        ? 0
                        : items.length - 1
                ]?.focus();
            }
        }
    );

    bindMenuLifecycle(anchor);

    requestAnimationFrame(
        () =>
        {
            menu
                .querySelector(
                    '[aria-checked="true"]'
                )
                ?.focus({ preventScroll: true });
        }
    );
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
            aria-haspopup="${window.innerWidth <= 900 ? 'dialog' : 'false'}"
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
    if (window.innerWidth <= 900) mountMobileChoiceSheet(menu, anchor, geneoText('itemFilter.types.shape'));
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
        if (lastInteractionWasKeyboard) requestAnimationFrame(() =>
            (main.querySelector('[data-geneo-shape-main]:not([tabindex="-1"])')
                || main.querySelector('[data-geneo-toolbar-overflow]'))?.focus({ preventScroll: true }));
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
            restoreGeneoMenuFocusAfterEscape(anchor);
        }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        {
            event.preventDefault();
            items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }
        else if (event.key === 'Home' || event.key === 'End')
        {
            event.preventDefault();
            items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
        }
    });
    bindMenuLifecycle(anchor);
    requestAnimationFrame(() => menu.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true }));
}

function geneoToolbarOverflowItems(toolbar)
{
    const mobile = window.innerWidth <= 900;
    const groups = [
        ['history', [['undo', 'editor.undo', icon.undo], ['redo', 'editor.redo', icon.redo]]],
        ['modes', [['select', 'editor.select', icon.cursorSelect], ['pan', 'editor.pan', icon.pan], ['pencil', 'editor.pencil', icon.edit]]],
        ['connect', [['connect', 'controls.connect', icon.link], ['connection-style', 'editor.connectionStyle', icon.link]]],
        ['person', [['person', 'editor.person', icon.profile], ['person-gender', 'editor.choosePersonGender', icon.chevron]]],
        ['place', [['place', 'node.place', icon.mapPin]]],
        ['image', [['image', 'node.image', icon.image]]],
        ['panel', [['panel', 'node.panel', icon.panel]]],
        ['content', mobile
            ? [['sticky', 'node.sticky', icon.note], ['text', 'node.text', icon.text]]
            : [['content', state.geneoContentKind === 'text' ? 'node.text' : 'node.sticky',
                state.geneoContentKind === 'text' ? icon.text : icon.note],
            ['content-style', 'editor.chooseContentType', icon.chevron]]],
        ['shape', mobile
            ? [['shape', 'itemFilter.types.shape', icon.shape]]
            : [['shape', 'itemFilter.types.shape', icon.shape], ['shape-style', 'editor.chooseShape', icon.shape]]],
        ['export', [['export', 'editor.exportBoard', icon.export]]]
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
                if (window.innerWidth <= 900) openGeneoShapeMenu(anchor);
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
                exportGeneographBoard(anchor);
            }
        }
    );

    menu.addEventListener(
        'keydown',
        event =>
        {
            const items = [
                ...menu.querySelectorAll(
                    '[role="menuitem"]'
                )
            ];

            const index =
                items.indexOf(
                    document.activeElement
                );

            if (event.key === 'Escape')
            {
                event.preventDefault();
                event.stopPropagation();

                closeMenu();
                anchor.focus();

                return;
            }

            if (
                event.key === 'ArrowDown'
            || event.key === 'ArrowUp'
            )
            {
                event.preventDefault();

                const direction =
                    event.key === 'ArrowDown'
                        ? 1
                        : -1;

                items[
                    (
                        index
                + direction
                + items.length
                    ) % items.length
                ]?.focus();

                return;
            }

            if (
                event.key === 'Home'
            || event.key === 'End'
            )
            {
                event.preventDefault();

                items[
                    event.key === 'Home'
                        ? 0
                        : items.length - 1
                ]?.focus();
            }
        }
    );

    bindMenuLifecycle(anchor);

    requestAnimationFrame(
        () =>
        {
            menu
                .querySelector(
                    '[role="menuitem"]'
                )
                ?.focus();
        }
    );
}

const GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT = [
    'export', 'shape', 'content', 'panel', 'image', 'place',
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
            for (const id of GENEO_TOOLBAR_ORDER_RIGHT_TO_LEFT)
            {
                if (fits()) break;
                if (id === 'history' || (width <= 900 && id === 'connect')) continue;
                geneoToolbarControl(toolbar, id)?.setAttribute('data-geneo-icon-only', '');
            }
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

function validateSampleGeneographCollections(
    warn,
    projectIds
)
{
    const collectionIds =
        new Set();

    (
        sampleData.boardCollections
        || []
    ).forEach(collection =>
    {
        if (!collection.id)
        {
            warn(
                'Board collection is missing an ID'
            );

            return;
        }

        if (
            collectionIds.has(
                collection.id
            )
        )
        {
            warn(
                `Duplicate board collection ID: ${
                    collection.id
                }`
            );
        }

        collectionIds.add(
            collection.id
        );

        if (
            !projectIds.has(
                collection.projectId
            )
        )
        {
            warn(
                `Board collection ${
                    collection.id
                } points to missing project ${
                    collection.projectId
                }`
            );
        }

        if (
            !String(
                collection.name || ''
            ).trim()
        )
        {
            warn(
                `Board collection ${
                    collection.id
                } has no name`
            );
        }
    });

    (
        sampleData.boards
        || []
    ).forEach(board =>
    {
        if (
            !projectIds.has(
                board.projectId
            )
        )
        {
            warn(
                `Board ${
                    board.id
                } points to missing project ${
                    board.projectId
                }`
            );
        }
        if (
            typeof board.archived
            !== 'boolean'
        )
        {
            warn(
                `Board ${
                    board.id
                } has an invalid archived state`
            );
        }
        (
            board.collectionIds
          || []
        ).forEach(collectionId =>
        {
            const collection =
                getBoardCollection(
                    collectionId,
                    {
                        projectId:
                  board.projectId
                    }
                );

            if (!collection)
            {
                warn(
                    `Board ${
                        board.id
                    } points to invalid collection ${
                        collectionId
                    }`
                );
            }
        });

        const diagram =
            board.diagram;

        if (
            !diagram
          || !Array.isArray(diagram.people)
          || !Array.isArray(diagram.families)
          || !Array.isArray(diagram.nodes)
          || !Array.isArray(diagram.connections)
        )
        {
            warn(
                `Board ${board.id} has an invalid diagram`
            );
            return;
        }

        if (!isCanonicalGeneoPaint(diagram.canvas?.backgroundPaint, { mustBeEnabled: true, fixedOpacity: 100 }))
        {
            warn(`Board ${board.id} has an invalid canvas background paint`);
        }

        const peopleIds =
            new Set();
        const nodeIds =
            new Set();
        const familyIds =
            new Set();

        diagram.people
            .forEach(person =>
            {
                if (
                    !person.id
              || peopleIds.has(person.id)
                )
                {
                    warn(
                        `Board ${board.id} has a duplicate or missing person ID`
                    );
                }
                peopleIds.add(person.id);

                if (
                    person.treePersonId
              && !(sampleData.people || [])
                  .some(treePerson =>
                      treePerson.id === person.treePersonId
                  && treePerson.projectId === board.projectId
                  )
                )
                {
                    warn(
                        `Board person ${person.id} has an invalid Family Tree link`
                    );
                }
            });

        diagram.nodes
            .forEach(node =>
            {
                if (
                    !node.id
              || nodeIds.has(node.id)
              || !GENEO_NODE_TYPES.has(node.type)
                )
                {
                    warn(
                        `Board ${board.id} has an invalid node`
                    );
                }
                nodeIds.add(node.id);

                (node.type === 'image' ? ['stroke', 'text'] : ['fill', 'stroke', 'text']).forEach(property =>
                {
                    if (!isCanonicalGeneoPaint(node.appearance?.[property], { mustBeEnabled: property === 'text' }))
                    {
                        warn(`Node ${node.id} has an invalid ${property} paint`);
                    }
                });
                if (!['solid', 'dashed'].includes(node.appearance?.strokePattern))
                {
                    warn(`Node ${node.id} has an invalid stroke pattern`);
                }
                if (
                    !Number.isInteger(node.appearance?.strokeWidth)
              || node.appearance.strokeWidth < GENEO_STROKE_WIDTH_MIN
              || node.appearance.strokeWidth > GENEO_STROKE_WIDTH_MAX
                )
                {
                    warn(`Node ${node.id} has an invalid stroke width`);
                }

                if (
                    node.type === 'person'
              && !peopleIds.has(node.personId)
                )
                {
                    warn(
                        `Person node ${node.id} points to a missing board person`
                    );
                }
                if (
                    node.type === 'person'
              && !['auto', 'manual'].includes(
                  node.personCard?.heightMode
              )
                )
                {
                    warn(
                        `Person node ${node.id} has an invalid height mode`
                    );
                }
                if (
                    node.type === 'shape'
              && !GENEO_SHAPE_KINDS.some(shape => shape.id === node.shapeKind)
                )
                {
                    warn(`Shape node ${node.id} has an invalid shape kind`);
                }
                if (
                    ['shape', 'image', 'place', 'panel', 'sticky', 'text'].includes(node.type)
              && (
                  !Number.isInteger(node.appearance?.cornerRadius)
                || node.appearance.cornerRadius < 0
                || node.appearance.cornerRadius > 32
              )
                )
                {
                    warn(`${node.type} node ${node.id} has an invalid corner radius`);
                }
                if (node.type === 'image' && (!Number.isInteger(node.appearance?.imageOpacity)
                    || node.appearance.imageOpacity < 0 || node.appearance.imageOpacity > 100))
                {
                    warn(`Image node ${node.id} has an invalid opacity`);
                }
                if (['text', 'sticky', 'place'].includes(node.type)
                    && (!Number.isInteger(node.appearance?.fontSize)
                        || node.appearance.fontSize < 8 || node.appearance.fontSize > 72))
                {
                    warn(`${node.type} node ${node.id} has an invalid font size`);
                }
                if (
                    node.type === 'drawing'
              && (
                  !Array.isArray(node.points)
                || node.points.length < 2
                || node.points.some(point =>
                    !Number.isFinite(point?.x)
                  || !Number.isFinite(point?.y)
                  || point.x < 0
                  || point.x > 1
                  || point.y < 0
                  || point.y > 1
                )
              )
                )
                {
                    warn(`Drawing node ${node.id} has invalid points`);
                }
                if (node.type === 'place')
                {
                    const ref = node.placeRef;
                    const projectPlace = ref?.scope === 'project'
                        ? (sampleData.places || []).find(place => place.id === ref.id)
                        : null;
                    if (
                        !ref
                || !['project', 'board'].includes(ref.scope)
                || (ref.scope === 'board' && !String(ref.name || '').trim())
                || (ref.scope === 'project' && (
                    !projectPlace
                  || projectPlace.projectId !== board.projectId
                ))
                    )
                    {
                        warn(`Place node ${node.id} has an invalid place reference`);
                    }
                    if (
                        ![
                            'auto',
                            'manual'
                        ].includes(
                            node.placeSizeMode
                        )
                    )
                    {
                        warn(
                            `Place node ${node.id} has an invalid size mode`
                        );
                    }
                }
            });

        diagram.families
            .forEach(family =>
            {
                if (
                    !family.id
              || familyIds.has(family.id)
                )
                {
                    warn(
                        `Board ${board.id} has an invalid family ID`
                    );
                }
                familyIds.add(family.id);

                [
                    ...(family.partnerIds || []),
                    ...(family.children || [])
                        .map(child => child.personId)
                ].forEach(personId =>
                {
                    if (!peopleIds.has(personId))
                    {
                        warn(
                            `Family ${family.id} points to a missing board person`
                        );
                    }
                });
            });

        if (!isCanonicalGeneoPaint(diagram.connectionDefaults?.line)
            || !Number.isInteger(diagram.connectionDefaults?.width)
            || diagram.connectionDefaults.width < GENEO_STROKE_WIDTH_MIN
            || diagram.connectionDefaults.width > GENEO_STROKE_WIDTH_MAX
            || !GENEO_CONNECTION_PATTERNS.includes(diagram.connectionDefaults?.pattern)
            || !GENEO_CONNECTION_ARROWS.includes(diagram.connectionDefaults?.arrows)
            || !Number.isInteger(diagram.connectionDefaults?.cornerRadius)
            || diagram.connectionDefaults.cornerRadius < 0
            || diagram.connectionDefaults.cornerRadius > 32
            || typeof diagram.connectionDefaults.showRelationshipDates !== 'boolean')
        {
            warn(`Board ${board.id} has invalid connection defaults`);
        }

        const connectionIds =
            new Set();

        diagram.connections
            .forEach(connection =>
            {
                if (
                    !connection.id
              || connectionIds.has(connection.id)
                )
                {
                    warn(
                        `Board ${board.id} has an invalid connection ID`
                    );
                }
                connectionIds.add(connection.id);

                if (typeof connection.visible !== 'boolean')
                    warn(`Connection ${connection.id} has invalid visibility`);

                if (connection.style?.line && !isCanonicalGeneoPaint(connection.style.line))
                {
                    warn(`Connection ${connection.id} has an invalid line paint`);
                }
                if (
                    connection.style?.width !== undefined && (!Number.isInteger(connection.style.width)
              || connection.style.width < GENEO_STROKE_WIDTH_MIN
              || connection.style.width > GENEO_STROKE_WIDTH_MAX)
                )
                {
                    warn(`Connection ${connection.id} has an invalid stroke width`);
                }
                if (connection.style?.pattern !== undefined && !GENEO_CONNECTION_PATTERNS.includes(connection.style.pattern))
                {
                    warn(`Connection ${connection.id} has an invalid line pattern`);
                }
                if (connection.style?.arrows !== undefined && (connection.kind !== 'visual' || !GENEO_CONNECTION_ARROWS.includes(connection.style.arrows)))
                    warn(`Connection ${connection.id} has invalid arrowheads`);
                if (connection.style?.cornerRadius !== undefined
                    && (!Number.isInteger(connection.style.cornerRadius)
                        || connection.style.cornerRadius < 0 || connection.style.cornerRadius > 32))
                    warn(`Connection ${connection.id} has an invalid corner radius`);
                if (connection.showRelationshipDates !== undefined
                    && typeof connection.showRelationshipDates !== 'boolean')
                    warn(`Connection ${connection.id} has an invalid relationship-date setting`);

                [
                    connection.source,
                    connection.target
                ].forEach(reference =>
                {
                    if (
                        reference?.nodeId
                && !nodeIds.has(reference.nodeId)
                    )
                    {
                        warn(
                            `Connection ${connection.id} points to a missing node`
                        );
                    }
                    if (
                        reference?.familyId
                && !familyIds.has(reference.familyId)
                    )
                    {
                        warn(
                            `Connection ${connection.id} points to a missing family`
                        );
                    }
                });
            });
    });
}

function openGeneographBoardDetailsModal({
    boardId =
        null
} = {})
{
    const editing =
        Boolean(
            boardId
        );

    const board =
        editing
            ? getGeneographBoard(
                boardId
            )
            : null;

    if (
        editing
        && !board
    )
    {
        geneoToast('boardDetails.notFound');

        return;
    }

    const projectId =
        board?.projectId
        || requireActiveProjectId();
    if (!projectId) return;

    const inheritedCollection =
        !editing
        && state.geneoLibraryView
          === 'collection'
            ? activeGeneographCollection()
            : null;

    const selectedCollectionIds =
        new Set(
            editing
                ? (
                    board.collectionIds
                || []
                )
                : inheritedCollection
                    ? [
                        inheritedCollection.id
                    ]
                    : []
        );

    const modalTitle =
        geneoText(editing ? 'boardDetails.editTitle' : 'boardDetails.newTitle');

    const modalDescription =
        geneoText(editing ? 'boardDetails.editDescription' : 'boardDetails.newDescription');

    const submitLabel =
        geneoText(editing ? 'boardDetails.saveChanges' : 'boardDetails.createBoard');

    // Unchanged sample titles and descriptions open and save as the stored values.
    const titleSession = board
        ? createLocalizedFieldSession('board', board, 'title', { projectId: board.projectId }) : null;
    const descriptionSession = board
        ? createLocalizedFieldSession('board', board, 'description', { projectId: board.projectId }) : null;

    openModal(`
        <div
          class="
            modal
            geneo-board-create-modal
          "
          data-i18n-migrated
          role="dialog"
          aria-modal="true"
          aria-labelledby="geneographBoardDetailsTitle">

          <div
            class="
              modal-header
            ">

            <div>
              <h2
                id="geneographBoardDetailsTitle">

                ${escapeHtml(
                    modalTitle
                )}
              </h2>

              <p>
                ${escapeHtml(
                    modalDescription
                )}
              </p>
            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            data-geneo-board-details-form>

            <div
              class="
                modal-body
                form-grid
              ">

              <div
                class="
                  field
                ">

                <label
                  for="geneoBoardDetailsName">

                  ${escapeHtml(geneoText('boardDetails.name'))}
                </label>

                <input
                  id="geneoBoardDetailsName"
                  type="text"
                  required
                  maxlength="160"
                  autocomplete="off"
                  value="${escapeHtml(
                        titleSession?.displayedValue
                    || ''
                    )}"
                  placeholder="${escapeHtml(geneoText('boardDetails.namePlaceholder'))}">
              </div>

              <div
                class="
                  field
                ">

                <label
                  for="geneoBoardDetailsDescription">

                  ${escapeHtml(geneoText('boardDetails.description'))}
                </label>

                <textarea
                  id="geneoBoardDetailsDescription"
                  rows="3"
                  maxlength="500"
                  placeholder="${escapeHtml(geneoText('boardDetails.descriptionPlaceholder'))}">${escapeHtml(
                        descriptionSession?.displayedValue
                    || ''
                    )}</textarea>
              </div>

              ${renderGeneographCollectionChooser({
                    projectId,
                    selectedCollectionIds
                })}
            </div>

            <div
              class="
                modal-footer
              ">

              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-close>

                ${escapeHtml(geneoText('boardDetails.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="submit">

                ${escapeHtml(
                    submitLabel
                )}
              </button>
            </div>
          </form>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.geneo-board-create-modal'
        );

    if (!modal)
    {
        return;
    }

    bindGeneographCollectionChooser(
        modal,
        {
            projectId,
            selectedCollectionIds
        }
    );

    const form =
        modal.querySelector(
            '[data-geneo-board-details-form]'
        );

    const nameInput =
        modal.querySelector(
            '#geneoBoardDetailsName'
        );

    const descriptionInput =
        modal.querySelector(
            '#geneoBoardDetailsDescription'
        );

    form
        ?.addEventListener(
            'submit',
            event =>
            {
                event.preventDefault();

                const clean = value => String(value || '').trim();
                const resolvedTitle =
                    resolveLocalizedFieldSession(nameInput?.value, titleSession, { clean });
                const resolvedDescription =
                    resolveLocalizedFieldSession(descriptionInput?.value, descriptionSession, { clean });
                const title = resolvedTitle.value;

                if (!title)
                {
                    nameInput?.focus();

                    geneoToast('boardDetails.enterName');

                    return;
                }

                const description =
                    resolvedDescription.value;

                if (editing)
                {
                    const previousTitle = board.title;
                    const previousDescription = board.description || '';
                    const previousCollectionIds = JSON.stringify(board.collectionIds || []);
                    board.title =
                        title;

                    board.description =
                        description;
                    if (resolvedTitle.changed) markBuiltInSampleFieldAuthored(board, 'title');
                    if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(board, 'description');

                    setBoardCollections(
                        board.id,
                        [
                            ...selectedCollectionIds
                        ],
                        {
                            projectId:
                    board.projectId,

                            touchModified:
                    false
                        }
                    );

                    const collectionsChanged = JSON.stringify(board.collectionIds || []) !== previousCollectionIds;
                    if (title !== previousTitle && typeof recordProjectActivity === 'function')
                    {
                        recordProjectActivity({
                            projectId: board.projectId,
                            category: 'board',
                            action: 'renamed',
                            module: 'Geneograph',
                            targetId: board.id,
                            targetType: 'board',
                            boardId: board.id,
                            label: board.title
                        });
                    }
                    touchGeneographBoard(
                        board,
                        null,
                        { recordActivity: previousDescription !== board.description || collectionsChanged }
                    );

                    closeModal();

                    renderGeneographHome();

                    geneoToast('boardDetails.updated');

                    return;
                }
                const now =
                    new Date().toISOString();

                const newBoard = {
                    id:
                createRuntimeId(
                    'board'
                ),

                    projectId,

                    title,

                    description,

                    collectionIds: [
                        ...selectedCollectionIds
                    ],

                    modifiedAt: now,
                    createdAt: now,
                    favorite:
                false,
                    archived:
                false,
                    thumb:
                'theory',
                    diagram:
                createEmptyGeneographDiagram({ colorPersonCardsByGender: true, personCardStyle: 'chart' })
                };

                sampleData.boards.unshift(
                    newBoard
                );
                if (typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: newBoard.projectId,
                        category: 'board',
                        action: 'created',
                        module: 'Geneograph',
                        targetId: newBoard.id,
                        targetType: 'board',
                        boardId: newBoard.id,
                        label: newBoard.title
                    });
                }
                markPrototypeSessionEdited();

                state.selectedGeneoBoardId =
                    newBoard.id;

                const createdWithCollections =
                    selectedCollectionIds.size
                > 0;

                if (
                    state.geneoLibraryView
                === 'favorites'
              || state.geneoLibraryView
                === 'archived'
              || (
                  state.geneoLibraryView
                  === 'unassigned'
                && createdWithCollections
              )
                )
                {
                    state.geneoLibraryView =
                        'all';

                    state.geneoActiveCollectionId =
                        null;
                }

                closeModal();

                renderGeneographHome();

                geneoToast('boardDetails.created');
            }
        );

    requestAnimationFrame(
        () =>
        {
            nameInput?.focus();

            if (editing)
            {
                nameInput?.select();
            }
        }
    );
}

function openCreateGeneographBoardModal()
{
    openGeneographBoardDetailsModal();
}

function openEditGeneographBoardModal(
    boardId
)
{
    openGeneographBoardDetailsModal({
        boardId
    });
}

function openGeneographSettingsModal()
{
    cancelGeneographPencilStroke();
    const board =
        selectedGeneographBoard();

    if (!board)
    {
        return;
    }

    const selectedCollectionIds =
        new Set(
            board.collectionIds
          || []
        );

    const titleSession =
        createLocalizedFieldSession('board', board, 'title', { projectId: board.projectId });
    const descriptionSession =
        createLocalizedFieldSession('board', board, 'description', { projectId: board.projectId });

    openModal(`
        <div
          class="modal geneo-board-settings-modal"
          data-i18n-migrated
          role="dialog"
          aria-modal="true"
          aria-labelledby="boardSettingsTitle">

          <div class="modal-header">
            <div>
              <h2
                id="boardSettingsTitle">

                ${escapeHtml(geneoText('boardDetails.settingsTitle'))}
              </h2>

            </div>

            <button
              class="
                close-button
              "
              type="button"
              data-close
              aria-label="${escapeHtml(geneoText('library.close'))}">

              ${icon.close}
            </button>
          </div>

          <form
            id="geneographBoardSettingsForm">

            <div
              class="
                modal-body
                form-grid
              ">

              <div class="field">
                <label
                  for="geneographSettingsName">

                  ${escapeHtml(geneoText('boardDetails.name'))}
                </label>

                <input
                  id="geneographSettingsName"
                  type="text"
                  required
                  maxlength="160"
                  value="${escapeHtml(
                        titleSession.displayedValue
                    )}">
              </div>

              <div class="field">
                <label
                  for="geneographSettingsDescription">

                  ${escapeHtml(geneoText('boardDetails.description'))}
                </label>

                <textarea
                  id="geneographSettingsDescription"
                  maxlength="500"
                  rows="2">${escapeHtml(
                        descriptionSession.displayedValue
                    || ''
                    )}</textarea>
              </div>

              ${renderGeneographCollectionChooser({
                    projectId:
                  board.projectId,

                    selectedCollectionIds
                })}
            </div>

            <div class="modal-footer">
              <button
                class="
                  button
                  secondary
                "
                type="button"
                data-close>

                ${escapeHtml(geneoText('boardDetails.cancel'))}
              </button>

              <button
                class="
                  button
                  primary
                "
                type="submit">

                ${escapeHtml(geneoText('boardDetails.saveSettings'))}
              </button>
            </div>
          </form>
        </div>
      `);

    const modal =
        modalBackdrop.querySelector(
            '.modal'
        );

    bindGeneographCollectionChooser(
        modal,
        {
            projectId:
            board.projectId,

            selectedCollectionIds
        }
    );

    modalBackdrop
        .querySelector(
            '#geneographBoardSettingsForm'
        )
        ?.addEventListener(
            'submit',
            event =>
            {
                event.preventDefault();

                const clean = value => String(value || '').trim();
                const resolvedTitle = resolveLocalizedFieldSession(
                    modalBackdrop.querySelector('#geneographSettingsName')?.value, titleSession, { clean });
                const resolvedDescription = resolveLocalizedFieldSession(
                    modalBackdrop.querySelector('#geneographSettingsDescription')?.value, descriptionSession, { clean });
                const name = resolvedTitle.value;

                if (!name)
                {
                    modalBackdrop
                        .querySelector(
                            '#geneographSettingsName'
                        )
                        ?.focus();

                    return;
                }

                const previousTitle = board.title;
                const previousDescription = board.description || '';
                const previousCollectionIds = JSON.stringify(board.collectionIds || []);

                board.title =
                    name;

                board.description =
                    resolvedDescription.value;
                if (resolvedTitle.changed) markBuiltInSampleFieldAuthored(board, 'title');
                if (resolvedDescription.changed) markBuiltInSampleFieldAuthored(board, 'description');

                setBoardCollections(
                    board.id,
                    [
                        ...selectedCollectionIds
                    ],
                    {
                        projectId:
                  board.projectId,

                        touchModified:
                  false
                    }
                );

                const collectionsChanged = JSON.stringify(board.collectionIds || []) !== previousCollectionIds;
                if (name !== previousTitle && typeof recordProjectActivity === 'function')
                {
                    recordProjectActivity({
                        projectId: board.projectId,
                        category: 'board',
                        action: 'renamed',
                        module: 'Geneograph',
                        targetId: board.id,
                        targetType: 'board',
                        boardId: board.id,
                        label: board.title
                    });
                }
                touchGeneographBoard(
                    board,
                    null,
                    { recordActivity: previousDescription !== board.description || collectionsChanged }
                );

                closeModal();

                renderGeneographEditorPreserveScroll();

                geneoToast('boardDetails.settingsUpdated');
            }
        );
}

const GENEO_NODE_TYPES = new Set(['person', 'image', 'sticky', 'text', 'panel', 'shape', 'place', 'drawing']);
const GENEO_SHAPE_KINDS = Object.freeze(['rectangle', 'ellipse', 'diamond', 'triangle', 'hexagon'].map(id => ({ id })));
const GENEO_STROKE_WIDTH_MIN = 1;
const GENEO_STROKE_WIDTH_MAX = 12;
const GENEO_CONNECTION_PATTERNS = ['solid', 'dashed', 'dotted', 'alternating'];
const GENEO_CONNECTION_ARROWS = ['none', 'start', 'end', 'both'];
const GENEO_NODE_TYPE_LABEL_KEYS = ['person', 'image', 'place', 'sticky', 'text', 'shape', 'drawing', 'panel'];
let geneoConnectionToolRuntime = { boardId: '', overrides: {}, panelOpen: false };
let geneoCreationToolRuntime = { boardId: '', drawing: null, shape: null };

function geneoCreationToolSettings(tool)
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoCreationToolRuntime.boardId !== boardId)
        geneoCreationToolRuntime = { boardId, drawing: null, shape: null };
    if (!geneoCreationToolRuntime[tool])
        geneoCreationToolRuntime[tool] = {
            appearance: structuredClone(geneoNodeDefaults(tool).appearance),
            panelOpen: false,
            ...(tool === 'shape' ? { shapeKind: 'rectangle' } : {})
        };
    return geneoCreationToolRuntime[tool];
}

function geneoDefaultConnectionStyle()
{
    return { line: { color: geneoThemeColor('#D9E5E1', geneoSemanticColor('--tree-connection')), opacity: 100, enabled: true }, lineOverride: false, width: 4, pattern: 'solid', arrows: 'none', cornerRadius: 0, showRelationshipDates: false };
}

function geneoNormalizeConnectionDefaults(value)
{
    const fallback = geneoDefaultConnectionStyle();
    return {
        line: normalizeGeneoPaint(value?.line, fallback.line),
        lineOverride: value?.lineOverride === true,
        width: Math.round(geneoNumber(value?.width, fallback.width, GENEO_STROKE_WIDTH_MIN, GENEO_STROKE_WIDTH_MAX)),
        pattern: GENEO_CONNECTION_PATTERNS.includes(value?.pattern) ? value.pattern : fallback.pattern,
        arrows: GENEO_CONNECTION_ARROWS.includes(value?.arrows) ? value.arrows : fallback.arrows,
        cornerRadius: Math.round(geneoNumber(value?.cornerRadius, fallback.cornerRadius, 0, 32)),
        showRelationshipDates: typeof value?.showRelationshipDates === 'boolean'
            ? value.showRelationshipDates : fallback.showRelationshipDates
    };
}

function geneoNormalizeConnectionOverrides(value, kind = 'visual')
{
    const result = {};
    if (value?.line) result.line = normalizeGeneoPaint(value.line, geneoDefaultConnectionStyle().line);
    if (Number.isInteger(value?.width) && value.width >= GENEO_STROKE_WIDTH_MIN && value.width <= GENEO_STROKE_WIDTH_MAX) result.width = value.width;
    if (GENEO_CONNECTION_PATTERNS.includes(value?.pattern)) result.pattern = value.pattern;
    if (kind === 'visual' && GENEO_CONNECTION_ARROWS.includes(value?.arrows)) result.arrows = value.arrows;
    if (Number.isInteger(value?.cornerRadius) && value.cornerRadius >= 0 && value.cornerRadius <= 32)
        result.cornerRadius = value.cornerRadius;
    return result;
}

function geneoEffectiveConnectionStyle(connection, diagram = selectedGeneographDiagram())
{
    const defaults = diagram?.connectionDefaults || geneoDefaultConnectionStyle();
    const overrides = connection?.style || {};
    return { ...defaults, ...overrides, arrows: connection?.kind === 'visual' ? overrides.arrows ?? defaults.arrows : 'none' };
}

function geneoConnectionToolStyle()
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoConnectionToolRuntime.boardId !== boardId) geneoConnectionToolRuntime = { boardId, overrides: {}, panelOpen: false };
    return { ...(selectedGeneographDiagram()?.connectionDefaults || geneoDefaultConnectionStyle()), ...geneoConnectionToolRuntime.overrides };
}

function geneoConnectionDashArray(pattern, width)
{
    if (pattern === 'dotted') return `${width} ${width * 3}`;
    if (pattern === 'alternating') return `${width * 2} ${width * 2} ${width * 6} ${width * 2}`;
    if (pattern === 'dashed') return `${width * 4} ${width * 3}`;
    return '';
}
const GENEO_GRID_SIZE = 20;
const GENEO_TOP_ROUTE_CLEARANCE = GENEO_GRID_SIZE * 4;
const GENEO_HISTORY_LIMIT = 50;
const GENEO_LAYER_NAME_LIMIT = 80;
let geneoPointerState = null;

let geneoHistoryRuntime = {
    boardId: '',
    undo: [],
    redo: []
};
let geneoObjectClipboard = null;

let geneoToolbarResizeObserver = null;

let geneoCanvasRuntime =
    createGeneoCanvasRuntime();
let geneoPaintRuntime = createGeneoPaintRuntime();
let geneoKeyboardBound = false;
let geneoShiftPressed = false;
let geneoCtrlSelectPressed = false;
let geneoCtrlSelectContext = null;
let geneoDrawPanPending = false;
let geneoPointerBound = false;
let geneoImageUploadRequestId = 0;
let geneoImageCropRuntime = null;
let geneoImageLastClick = null;

function geneoNormalizeImageCrop(value)
{
    if (!value || typeof value !== 'object') return null;
    return {
        zoom: geneoNumber(value.zoom, 1, 1, 4),
        x: geneoNumber(value.x, 0, -1, 1),
        y: geneoNumber(value.y, 0, -1, 1)
    };
}

function geneoImageCropMetrics(node, source, crop)
{
    const ratio = source.width / source.height;
    const width = Math.max(node.width, node.height * ratio);
    const height = width / ratio;
    const zoom = crop?.zoom || 1;
    const maxX = Math.max(0, (width * zoom - node.width) / (2 * node.width));
    const maxY = Math.max(0, (height * zoom - node.height) / (2 * node.height));
    return { width, height, maxX, maxY, zoom,
        x: Math.max(-maxX, Math.min(maxX, crop?.x || 0)),
        y: Math.max(-maxY, Math.min(maxY, crop?.y || 0)) };
}

function geneoImageCropStyle(node, source, crop)
{
    const metrics = geneoImageCropMetrics(node, source, crop);
    return `--geneo-crop-width:${metrics.width}px;--geneo-crop-height:${metrics.height}px;--geneo-crop-scaled-width:${metrics.width * metrics.zoom}px;--geneo-crop-scaled-height:${metrics.height * metrics.zoom}px;--geneo-crop-x:${metrics.x * node.width}px;--geneo-crop-y:${metrics.y * node.height}px;--geneo-crop-zoom:${metrics.zoom}`;
}

function geneoRefreshImageCropDom()
{
    const runtime = geneoImageCropRuntime;
    const node = runtime && getGeneographNode(runtime.nodeId);
    if (!node) return;
    const source = resolveGeneographImageSource(node);
    const metrics = geneoImageCropMetrics(node, source, runtime.draft);
    runtime.draft.x = metrics.x;
    runtime.draft.y = metrics.y;
    const style = geneoImageCropStyle(node, source, runtime.draft);
    const element = main.querySelector(`[data-geneo-node="${CSS.escape(node.id)}"]`);
    element?.querySelectorAll('.geneo-image-node-media, .geneo-image-crop-preview, .geneo-image-crop-bounds')
        .forEach(item => item.style.cssText = style);
    geneoPositionImageCropToolbar();
}

function geneoScaleImageCropFromHandle(handle, zoom)
{
    const runtime = geneoImageCropRuntime;
    const node = runtime && getGeneographNode(runtime.nodeId);
    if (!node) return;
    const source = resolveGeneographImageSource(node);
    const metrics = geneoImageCropMetrics(node, source, runtime.draft);
    const nextZoom = geneoNumber(zoom, metrics.zoom, 1, 4);
    const delta = nextZoom - metrics.zoom;
    runtime.draft.zoom = nextZoom;
    runtime.draft.x = metrics.x + (handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0)
        * metrics.width * delta / (2 * node.width);
    runtime.draft.y = metrics.y + (handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0)
        * metrics.height * delta / (2 * node.height);
    geneoRefreshImageCropDom();
}

function geneoFinishImageCrop(apply, { render = true, restoreFocus = true } = {})
{
    const runtime = geneoImageCropRuntime;
    if (!runtime) return;
    const node = getGeneographNode(runtime.nodeId);
    if (apply && node)
    {
        const crop = geneoNormalizeImageCrop(runtime.draft);
        if (JSON.stringify(node.imageCrop || null) !== JSON.stringify(crop))
        {
            geneoPushHistory();
            node.imageCrop = crop;
            const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
            if (scene && typeof GeneoPixiRenderer !== 'undefined')
                GeneoPixiRenderer.markNodesDirty(scene, [node], { invalidateMedia: true });
            touchGeneographBoard();
        }
    }
    geneoImageCropRuntime = null;
    if (render) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    if (restoreFocus) requestAnimationFrame(() => main.querySelector(`[data-geneo-node="${CSS.escape(runtime.nodeId)}"]`)?.focus({ preventScroll: true }));
}

function geneoBeginImageCrop(node)
{
    const source = resolveGeneographImageSource(node);
    if (!source.available || !source.photo?.src || !(source.width > 0 && source.height > 0)) return;
    selectGeneographNode(node.id);
    geneoImageCropRuntime = {
        boardId: selectedGeneographBoard().id,
        nodeId: node.id,
        draft: geneoNormalizeImageCrop(node.imageCrop) || { zoom: 1, x: 0, y: 0 },
        initial: geneoNormalizeImageCrop(node.imageCrop) || { zoom: 1, x: 0, y: 0 },
        drag: null
    };
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
    requestAnimationFrame(() => main.querySelector('[data-geneo-image-crop-handle="se"]')?.focus({ preventScroll: true }));
}

function geneoPositionImageCropToolbar()
{
    const toolbar = main.querySelector('[data-geneo-image-crop-toolbar]');
    const bounds = main.querySelector('.geneo-image-crop-bounds');
    const viewport = main.querySelector('[data-geneo-canvas-viewport]');
    const node = toolbar?.closest('[data-geneo-node]');
    if (!toolbar || !bounds || !viewport || !node) return;
    const view = viewport.getBoundingClientRect();
    const photo = bounds.getBoundingClientRect();
    const frame = node.getBoundingClientRect();
    const zoom = Math.max(.03, state.geneoZoom / 100);
    const width = toolbar.offsetWidth * zoom;
    const height = toolbar.offsetHeight * zoom;
    const centerX = Math.max(view.left + 8 + width / 2,
        Math.min(view.right - 8 - width / 2, photo.left + photo.width / 2));
    const below = photo.bottom + 8;
    const above = photo.top - height - 8;
    const top = below + height <= view.bottom - 8 ? below
        : above >= view.top + 8 ? above
            : Math.max(view.top + 8, Math.min(view.bottom - height - 8, below));
    toolbar.style.left = `${(centerX - frame.left) / zoom}px`;
    toolbar.style.top = `${(top - frame.top) / zoom}px`;
    toolbar.style.bottom = 'auto';
    toolbar.style.marginLeft = '0';
}

function geneoNumber(value, fallback, min = -Infinity, max = Infinity)
{
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function geneoEffectiveCanvasTool()
{
    return geneoCtrlSelectPressed && state.activeModule === 'Geneograph'
        && state.geneoView === 'board' && !modalBackdrop.classList.contains('open')
        && geneoCtrlSelectContext?.tool === state.geneoTool
        && geneoCtrlSelectContext?.boardId === selectedGeneographBoard()?.id
        ? 'select' : state.geneoTool;
}

function setGeneoCtrlSelectPressed(pressed)
{
    if (geneoCtrlSelectPressed === pressed) return;
    geneoCtrlSelectPressed = pressed;
    geneoCtrlSelectContext = pressed
        ? { tool: state.geneoTool, boardId: selectedGeneographBoard()?.id } : null;
    main.querySelector('.geneo-canvas-stage')?.classList.toggle('temporary-select-tool', pressed);
    if (pressed) setGeneographConnectionHoverTarget(null);
}
function normalizeGeneographLayerName(value)
{
    return String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, GENEO_LAYER_NAME_LIMIT);
}

function snapGeneographCoordinate(value)
{
    const number = geneoNumber(value, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
    return selectedGeneographDiagram()?.canvas.snapToGrid
        ? Math.round(number / GENEO_GRID_SIZE) * GENEO_GRID_SIZE
        : number;
}

function snapGeneographPoint(point)
{
    if (!point) return null;
    return {
        x: snapGeneographCoordinate(point.x),
        y: snapGeneographCoordinate(point.y)
    };
}

function geneoBoardColorGroups()
{
    const theme = geneoSharedPaletteTheme();
    const palette = TREE_PALETTE_DEFAULTS[theme];
    const names = theme === 'dark'
        ? ['editorialBlue', 'burgundy', 'viridian', 'antiqueOchre', 'amethyst', 'terracotta', 'petrol', 'smokyQuartz',
            'slateBlue', 'redwood', 'eucalyptus', 'agedBrass', 'heather', 'copper', 'steelTeal', 'mauve']
        : ['blue', 'coralRose', 'viridian', 'gold', 'amethyst', 'terracotta', 'petrol', 'smokyQuartz',
            'slateBlue', 'rose', 'eucalyptus', 'agedBrass', 'heather', 'peach', 'steelTeal', 'mauve'];
    const item = (key, color) => ({ name: geneoText('paint.colors.' + key), color: color.toUpperCase() });
    return [
        { name: geneoText('paint.groups.shared'), items: names.map((key, i) => item(key, palette[i + 1])) },
        { name: geneoText('paint.groups.neutral'), items: [
            item('ink', '#101817'), item('graphite', '#26312E'), item('neutral', palette.neutral),
            item('paper', '#FAFBFC')
        ] },
        { name: geneoText('paint.groups.brand'), items: [
            item('referenceDescendants', palette.descendants),
            item('success', geneoSemanticColor('--gg-status-success-accent')),
            item('warning', geneoSemanticColor('--gg-status-warning-accent')),
            item('conflictRed', geneoSemanticColor('--gg-status-error-accent'))
        ] }
    ];
}

function normalizeGeneoHexColor(value, fallback = '#101817')
{
    const text = String(value || '').trim();
    const short = text.match(/^#?([0-9a-f]{3})$/i);
    const full = text.match(/^#?([0-9a-f]{6})$/i);
    if (short)
    {
        return `#${short[1].split('').map(character => `${character}${character}`).join('')}`.toUpperCase();
    }
    if (full) return `#${full[1]}`.toUpperCase();
    const safeFallback = String(fallback || '#101817').match(/^#?([0-9a-f]{6})$/i);
    return safeFallback ? `#${safeFallback[1]}`.toUpperCase() : '#101817';
}

function normalizeGeneoPaint(value, fallback = {}, {
    forceEnabled = false,
    forceOpacity = null
} = {})
{
    const source = value && typeof value === 'object' ? value : {};
    const defaultPaint = fallback && typeof fallback === 'object' ? fallback : {};
    return {
        color: normalizeGeneoHexColor(source.color, defaultPaint.color || '#101817'),
        opacity: forceOpacity === null
            ? Math.round(geneoNumber(source.opacity, defaultPaint.opacity ?? 100, 0, 100))
            : Math.round(geneoNumber(forceOpacity, 100, 0, 100)),
        enabled: forceEnabled ? true : source.enabled !== false
    };
}

function geneoHexToRgb(color)
{
    const normalized = normalizeGeneoHexColor(color);
    return {
        r: Number.parseInt(normalized.slice(1, 3), 16),
        g: Number.parseInt(normalized.slice(3, 5), 16),
        b: Number.parseInt(normalized.slice(5, 7), 16)
    };
}

function geneoPaintCssColor(paint, { disabledColor = 'transparent' } = {})
{
    if (!paint?.enabled) return disabledColor;
    const { r, g, b } = geneoHexToRgb(paint.color);
    return `rgba(${r}, ${g}, ${b}, ${geneoNumber(paint.opacity, 100, 0, 100) / 100})`;
}

function geneoPersonActionGapColor(paint)
{
    return paint?.enabled && geneoNumber(paint.opacity, 100, 0, 100) === 100
        ? geneoPaintCssColor(paint)
        : 'transparent';
}

function isCanonicalGeneoPaint(paint, { mustBeEnabled = false, fixedOpacity = null } = {})
{
    return Boolean(
        paint
        && typeof paint === 'object'
        && /^#[0-9A-F]{6}$/.test(paint.color)
        && Number.isInteger(paint.opacity)
        && paint.opacity >= 0
        && paint.opacity <= 100
        && typeof paint.enabled === 'boolean'
        && (!mustBeEnabled || paint.enabled)
        && (fixedOpacity === null || paint.opacity === fixedOpacity)
    );
}

function geneoAppearance(value, defaults = {}, nodeType = '')
{
    const source = value && typeof value === 'object' ? value : {};
    const defaultPattern = defaults.strokePattern === 'dashed' ? 'dashed' : 'solid';
    const result = { ...defaults, ...source };
    result.shadowEnabled = geneoShadowOverride(source.shadowEnabled);
    if (nodeType === 'image') delete result.fill;
    else result.fill = normalizeGeneoPaint(source.fill ?? defaults.fill, defaults.fill);
    if (nodeType === 'image')
    {
        result.imageOpacity = Math.round(geneoNumber(source.imageOpacity, 100, 0, 100));
    }
    result.stroke = normalizeGeneoPaint(source.stroke ?? defaults.stroke, defaults.stroke);
    result.text = normalizeGeneoPaint(source.text, defaults.text, { forceEnabled: true });
    if (nodeType === 'person')
    {
        const sourceOverrides =
            source.paintOverrides
          && typeof source.paintOverrides
            === 'object'
                ? source.paintOverrides
                : {};

        result.paintOverrides = {
            fill:
            sourceOverrides.fill
            === true,

            stroke:
            sourceOverrides.stroke
            === true,

            text:
            sourceOverrides.text
            === true
        };
        result.styleOverrides = {
            strokeWidth: source.styleOverrides?.strokeWidth === true,
            strokePattern: source.styleOverrides?.strokePattern === true
        };
    }
    else
    {
        result.paintOverrides = {
            fill: source.paintOverrides?.fill === true,
            stroke: source.paintOverrides?.stroke === true,
            text: source.paintOverrides?.text === true
        };
    }
    result.strokePattern = ['solid', 'dashed'].includes(source.strokePattern) ? source.strokePattern : defaultPattern;
    result.strokeWidth = Math.round(geneoNumber(
        source.strokeWidth,
        defaults.strokeWidth || GENEO_STROKE_WIDTH_MIN,
        GENEO_STROKE_WIDTH_MIN,
        GENEO_STROKE_WIDTH_MAX
    ));
    if (Number.isFinite(Number(defaults.cornerRadius)))
    {
        result.cornerRadius = Math.round(geneoNumber(
            source.cornerRadius,
            defaults.cornerRadius,
            0,
            32
        ));
    }
    else
    {
        delete result.cornerRadius;
    }
    if (['text', 'sticky', 'place'].includes(nodeType))
    {
        result.fontSize = Math.round(geneoNumber(source.fontSize, defaults.fontSize, 8, 72));
    }
    else
    {
        delete result.fontSize;
    }
    return result;
}

function geneoFilenameStem(filename)
{
    return String(filename || '')
        .trim()
        .replace(/\.[^.]+$/, '')
        || 'Image';
}

function geneoImageRecordName(record)
{
    return String(
        record?.title
        || record?.displayName
        || record?.filename
        || ''
    ).trim() || geneoText('node.image');
}

// Project photos display through the Albums owner; board uploads through board provenance.
function geneoImageRecordDisplayName(record, board, projectPhoto)
{
    const shown = projectPhoto ? photoDisplayTitle(record)
        : record?.title ? record.title
            : geneoBoardSampleText('assets', record, 'displayName', record?.displayName, board);
    return String(shown || record?.filename || '').trim() || geneoText('node.image');
}

function normalizeGeneographImageRef(node)
{
    const source = node?.imageRef;

    if (
        source
        && ['project', 'board'].includes(source.scope)
        && String(source.id || '').trim()
    )
    {
        return {
            scope: source.scope,
            id: String(source.id).trim()
        };
    }

    return null;
}

function normalizeGeneographShapeKind(value)
{
    const kind = String(value || '').trim().toLowerCase();
    return GENEO_SHAPE_KINDS.some(shape => shape.id === kind)
        ? kind
        : 'rectangle';
}

function geneoShapeDisplayLabel(value)
{
    return geneoText('shapes.' + normalizeGeneographShapeKind(value));
}

// Editor control vocabularies: stored values stay English identifiers.
function geneoPatternLabel(pattern)
{
    return geneoText('patterns.' + (GENEO_CONNECTION_PATTERNS.includes(pattern) ? pattern : 'solid'));
}

function geneoArrowLabel(arrows)
{
    return geneoText('arrows.' + (GENEO_CONNECTION_ARROWS.includes(arrows) ? arrows : 'none'));
}

function geneoConnectionPurposeLabel(purpose)
{
    return geneoText(purpose === 'visual' ? 'connect.purpose.visual' : 'connect.purpose.automatic');
}

function geneoGenderLabel(gender)
{
    return i18nT('people:common.' + (['male', 'female'].includes(gender) ? gender : 'unknown'));
}

function geneoPaintSubjectLabel(subject)
{
    return geneoText('paint.subjects.' + subject);
}

function geneoNodeTypeLabel(type)
{
    return geneoText('node.' + (GENEO_NODE_TYPE_LABEL_KEYS.includes(type) ? type : 'text'));
}

function normalizeGeneographDrawingPoints(value)
{
    const points = [];
    (Array.isArray(value) ? value : []).forEach(point =>
    {
        const x = Number(point?.x);
        const y = Number(point?.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const next = {
            x: geneoNumber(x, 0, 0, 1),
            y: geneoNumber(y, 0, 0, 1)
        };
        const previous = points.at(-1);
        if (previous && Math.hypot(next.x - previous.x, next.y - previous.y) < 0.0001) return;
        points.push(next);
    });
    return points;
}

function normalizeGeneographPlaceRef(node, projectId = selectedGeneographBoard()?.projectId || '')
{
    const source = node?.placeRef;
    if (source?.scope === 'project')
    {
        const id = String(source.id || '').trim();
        const place = id ? getPlace(id) : null;
        if (place && place.projectId === projectId)
        {
            return {
                scope: 'project',
                id,
                fallbackName: String(placePrimaryName(place) || place.name || source.fallbackName || 'Place').trim().slice(0, 160)
            };
        }
        const fallbackName = String(source.fallbackName || '').trim().slice(0, 160);
        return fallbackName ? { scope: 'board', name: fallbackName } : null;
    }
    if (source?.scope === 'board')
    {
        const name = String(source.name || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        return name ? { scope: 'board', name } : null;
    }
    return null;
}

function resolveGeneographPlace(node, board = selectedGeneographBoard())
{
    const ref = normalizeGeneographPlaceRef(node, board?.projectId || '');
    if (!ref) return { ref: null, place: null, linked: false, name: 'Place', displayName: geneoText('node.place') };
    if (ref.scope === 'project')
    {
        const place = getPlace(ref.id);
        if (place && place.projectId === board?.projectId)
        {
            return {
                ref,
                place,
                linked: true,
                name: placePrimaryName(place) || place.name || ref.fallbackName || 'Place',
                displayName: placePrimaryName(placeDisplayRecord(place))
            };
        }
    }
    return {
        ref,
        place: null,
        linked: false,
        name: ref.name || ref.fallbackName || 'Place',
        displayName: ref.name || ref.fallbackName || geneoText('node.place')
    };
}

function normalizeGeneographBoardAsset(asset)
{
    if (!asset || typeof asset !== 'object') return null;

    const id = String(asset.id || '').trim();
    const src = String(asset.src || '').trim();
    const mimeType = String(asset.mimeType || '').trim();

    if (
        !id
        || !PHOTO_UPLOAD_ALLOWED_TYPES.includes(mimeType)
    )
    {
        return null;
    }

    const filename = String(
        asset.filename || 'Uploaded image'
    ).trim() || 'Uploaded image';

    const now = new Date().toISOString();

    return {
        id,
        kind: 'photo',
        filename,
        displayName:
          String(asset.displayName || '').trim()
          || geneoFilenameStem(filename),
        src,
        mimeType,
        width: geneoNumber(asset.width, 0, 1),
        height: geneoNumber(asset.height, 0, 1),
        sizeBytes: geneoNumber(asset.sizeBytes, 0, 0),
        createdAt:
          Number.isFinite(Date.parse(asset.createdAt))
              ? asset.createdAt
              : now,
        updatedAt:
          Number.isFinite(Date.parse(asset.updatedAt))
              ? asset.updatedAt
              : now
    };
}

function getGeneographBoardAsset(
    assetId,
    diagram = selectedGeneographDiagram()
)
{
    return (
        diagram?.assets || []
    ).find(asset => asset.id === assetId) || null;
}

function resolveGeneographImageSource(
    node,
    {
        board = selectedGeneographBoard(),
        diagram = board?.diagram
    } = {}
)
{
    const ref = normalizeGeneographImageRef(node);

    if (!ref)
    {
        return {
            ref: null,
            available: false,
            photo: null,
            displayName: geneoText('node.image'),
            filename: '',
            sourceLabel: geneoText('image.noSource')
        };
    }

    if (ref.scope === 'project')
    {
        const photo = getPhoto(ref.id, {
            projectId: board?.projectId || ''
        });

        if (!photo || photo.deletedAt)
        {
            return {
                ref,
                available: false,
                photo: null,
                displayName: geneoText('node.image'),
                filename: '',
                sourceLabel: geneoText('image.projectPhoto')
            };
        }

        return {
            ref,
            available: Boolean(photo.src),
            photo,
            displayName: geneoImageRecordDisplayName(photo, board, true),
            filename: String(photo.filename || photo.title || '').trim(),
            sourceLabel: geneoText('image.projectPhoto'),
            width: Number(photo.width) || 0,
            height: Number(photo.height) || 0,
            sizeBytes: Number(photo.sizeBytes) || 0
        };
    }

    const asset = getGeneographBoardAsset(ref.id, diagram);

    if (!asset)
    {
        return {
            ref,
            available: false,
            photo: null,
            displayName: geneoText('node.image'),
            filename: '',
            sourceLabel: geneoText('image.boardUpload')
        };
    }

    return {
        ref,
        available: Boolean(asset.src),
        photo: asset,
        displayName: geneoImageRecordDisplayName(asset, board, false),
        filename: String(asset.filename || '').trim(),
        sourceLabel: geneoText('image.boardUpload'),
        width: Number(asset.width) || 0,
        height: Number(asset.height) || 0,
        sizeBytes: Number(asset.sizeBytes) || 0
    };
}

function geneoImageSourceName(node)
{
    const source = resolveGeneographImageSource(node);
    return source.available ? source.displayName : geneoText('node.image');
}

function pruneGeneographBoardAssets(
    diagram = selectedGeneographDiagram()
)
{
    if (!diagram) return false;

    const referencedIds = new Set(
        diagram.nodes
            .filter(node =>
                node.type === 'image'
            && node.imageRef?.scope === 'board'
            && node.imageRef.id
            )
            .map(node => node.imageRef.id)
    );
    diagram.people?.forEach(person =>
    {
        if (person.photoAssetId) referencedIds.add(person.photoAssetId);
    });

    const assets = Array.isArray(diagram.assets)
        ? diagram.assets
        : [];

    const nextAssets = assets.filter(asset =>
        referencedIds.has(asset.id)
    );

    if (nextAssets.length === assets.length) return false;

    diagram.assets = nextAssets;
    return true;
}

function uniqueGeneographBoardAssetId(
    diagram = selectedGeneographDiagram()
)
{
    let id;

    do
    {
        id = createRuntimeId('geneo-asset');
    } while (
        diagram?.assets?.some(asset => asset.id === id)
    );

    return id;
}

function createGeneographBoardAsset(
    draft,
    diagram = selectedGeneographDiagram()
)
{
    if (!diagram || !photoUploadDraftIsValid(draft)) return null;

    diagram.assets = Array.isArray(diagram.assets)
        ? diagram.assets
        : [];

    const now = new Date().toISOString();
    const filename = String(
        draft.filename || 'Uploaded image'
    ).trim() || 'Uploaded image';

    const asset = {
        id: uniqueGeneographBoardAssetId(diagram),
        kind: 'photo',
        filename,
        displayName: geneoFilenameStem(filename),
        src: draft.src,
        mimeType: draft.mimeType,
        width: draft.width,
        height: draft.height,
        sizeBytes: draft.sizeBytes,
        createdAt: now,
        updatedAt: now
    };

    diagram.assets.push(asset);
    return asset;
}

function geneoImageNodeSize(source)
{
    const defaults = geneoNodeDefaults('image');
    const sourceWidth = Number(source?.width);
    const sourceHeight = Number(source?.height);

    if (
        !Number.isFinite(sourceWidth)
        || !Number.isFinite(sourceHeight)
        || sourceWidth <= 0
        || sourceHeight <= 0
    )
    {
        return {
            width: defaults.width,
            height: defaults.height
        };
    }

    // Exact for normal photo ratios; extreme panoramas remain manageable
    // and are shown uncropped through object-fit: contain.
    const ratio = Math.min(
        2.4,
        Math.max(.45, sourceWidth / sourceHeight)
    );

    let width = defaults.width;
    let height = width / ratio;

    if (height < defaults.minHeight)
    {
        height = defaults.minHeight;
        width = height * ratio;
    }

    if (height > 360)
    {
        height = 360;
        width = height * ratio;
    }

    return {
        width: Math.round(Math.max(defaults.minWidth, width)),
        height: Math.round(Math.max(defaults.minHeight, height))
    };
}

function normalizeGeneographRuntimeData()
{
    state.geneoShapeKind = normalizeGeneographShapeKind(state.geneoShapeKind);
    sampleData.boards.forEach(board => geneoApplyThemeDefaultsToDiagram(board.diagram));
    const boardIds = new Set(sampleData.boards.map(board => board.id));
    Object.keys(state.geneoBoardViewports || {}).forEach(boardId =>
    {
        if (!boardIds.has(boardId)) clearGeneographViewport(boardId);
    });
}

function normalizeGeneographBoardRecord(board)
{
        board.id = String(board.id || createRuntimeId('board'));
        board.projectId = String(board.projectId || '');
        board.title = String(board.title || 'Untitled board').trim() || 'Untitled board';
        board.description = String(board.description || '').trim();
        board.collectionIds = normalizeGeneographIdArray(board.collectionIds);
        board.favorite = Boolean(board.favorite);
        board.archived = Boolean(board.archived);
        board.modifiedAt = Number.isFinite(Date.parse(board.modifiedAt)) ? board.modifiedAt : new Date().toISOString();
        const source = board.diagram && typeof board.diagram === 'object' ? board.diagram : createEmptyGeneographDiagram();
        const canvas = source.canvas && typeof source.canvas === 'object' ? source.canvas : {};
        const backgroundPattern = ['dots', 'grid', 'clear'].includes(canvas.backgroundPattern)
            ? canvas.backgroundPattern
            : 'dots';
        const diagram = {
            themeProvenanceVersion: 1,
            canvas: {
                backgroundPaint: normalizeGeneoPaint(
                    canvas.backgroundPaint,
                    { color: geneoDefaultCanvasColor(), opacity: 100, enabled: true },
                    { forceEnabled: true, forceOpacity: 100 }
                ),
                backgroundOverride: canvas.backgroundOverride === true,
                backgroundPattern,
                semanticZoom: canvas.semanticZoom !== false,
                snapToGrid: Boolean(canvas.snapToGrid),
                alwaysShowSockets: Boolean(canvas.alwaysShowSockets),
                shadowEnabled: canvas.shadowEnabled !== false,
                colorPersonCardsByGender:
              Boolean(canvas.colorPersonCardsByGender)
            },
            personCardDefaults:
            normalizeGeneographPersonCardSettings(
                source.personCardDefaults
            ),
            cardAppearanceDefaults: normalizeGeneoCardAppearances(
                source.cardAppearanceDefaults,
                source.personCardDefaults?.cornerRadius ?? 8
            ),
            connectionDefaults: geneoNormalizeConnectionDefaults(source.connectionDefaults),
            assets: [],
            people: [],
            families: [],
            nodes: [],
            connections: []
        };
        const assetIds = new Set();

        (Array.isArray(source.assets) ? source.assets : [])
            .forEach(sourceAsset =>
            {
                const asset = normalizeGeneographBoardAsset(sourceAsset);

                if (!asset || assetIds.has(asset.id)) return;

                assetIds.add(asset.id);
                diagram.assets.push(asset);
            });
        const personIds = new Set();
        (Array.isArray(source.people) ? source.people : []).forEach(person =>
        {
            if (!person || !person.id || personIds.has(person.id)) return;
            personIds.add(person.id);
            const treePersonId = person.treePersonId ? String(person.treePersonId) : null;
            const names = normalizeGeneographPersonNames(person);
            const livingStatus = ['Living', 'Deceased', 'Unknown'].includes(person.livingStatus)
                ? person.livingStatus
                : 'Unknown';
            diagram.people.push({
                id: String(person.id), treePersonId,
                syncState: ['local', 'linked', 'modified'].includes(person.syncState) ? person.syncState : (treePersonId ? 'linked' : 'local'),
                names,
                gender: ['male', 'female', 'unknown'].includes(person.gender)
                    ? person.gender
                    : 'unknown',
                livingStatus,
                birth: normalizeGeneographPersonVital(person.birth, board.projectId),
                death: normalizeGeneographPersonVital(person.death, board.projectId),
                photoId: person.photoId || null,
                photoAssetId: assetIds.has(person.photoAssetId) ? person.photoAssetId : null,
                photoCrop:
              person.photoCrop
                  ? normalizePersonPhotoCrop(
                      person.photoCrop
                  )
                  : null,
                photoRegion: normalizeFaceRegion(person.photoRegion, FACE_REGION_MIN)
            });
        });
        const nodeIds = new Set();

        (Array.isArray(source.nodes) ? source.nodes : [])
            .forEach((node, index) =>
            {
                if (
                    !node
              || !node.id
              || nodeIds.has(node.id)
              || !GENEO_NODE_TYPES.has(node.type)
                )
                {
                    return;
                }

                if (
                    node.type === 'person'
              && !personIds.has(node.personId)
                )
                {
                    return;
                }

                nodeIds.add(node.id);

                const defaults = geneoNodeDefaults(node.type);

                const normalizedNode = {
                    ...node,
                    id: String(node.id),
                    type: node.type,
                    name: String(node.name || '').trim().slice(0, 80),
                    x: geneoNumber(
                        node.x,
                        120 + index * 18,
                        -GENEO_WORLD_LIMIT,
                        GENEO_WORLD_LIMIT
                    ),
                    y: geneoNumber(
                        node.y,
                        120 + index * 18,
                        -GENEO_WORLD_LIMIT,
                        GENEO_WORLD_LIMIT
                    ),
                    width: geneoNumber(
                        node.width,
                        defaults.width,
                        defaults.minWidth,
                        node.type === 'person'
                            ? defaults.maxWidth
                            : 10000
                    ),
                    height: geneoNumber(
                        node.height,
                        defaults.height,
                        defaults.minHeight,
                        node.type === 'person'
                            ? defaults.maxHeight
                            : 10000
                    ),
                    parentPanelId: node.parentPanelId || null,
                    order: geneoNumber(node.order, index + 1),
                    visible: node.visible !== false,
                    locked: Boolean(node.locked),
                    appearance: geneoAppearance(
                        node.appearance,
                        defaults.appearance,
                        node.type
                    )
                };
                if (node.type === 'person')
                {
                    const sourcePersonCard =
                        node.personCard
                && typeof node.personCard === 'object'
                            ? node.personCard
                            : {};

                    normalizedNode.personCard =
                        normalizeGeneographPersonCardOverrides(
                            sourcePersonCard,
                            'manual',
                            diagram.personCardDefaults.style
                        );

                    ensureGeneographPersonCardSize(
                        normalizedNode,
                        diagram
                    );
                }
                if (node.type === 'shape')
                {
                    normalizedNode.shapeKind = normalizeGeneographShapeKind(node.shapeKind);
                }
                else
                {
                    delete normalizedNode.shapeKind;
                }
                if (node.type === 'drawing')
                {
                    normalizedNode.points = normalizeGeneographDrawingPoints(node.points);
                    if (normalizedNode.points.length < 2) return;
                }
                else
                {
                    delete normalizedNode.points;
                }
                if (node.type === 'place')
                {
                    normalizedNode.placeRef =
                        normalizeGeneographPlaceRef(
                            node,
                            board.projectId
                        );

                    if (!normalizedNode.placeRef)
                    {
                        return;
                    }

                    normalizedNode.placeSizeMode =
                        node.placeSizeMode === 'manual'
                            ? 'manual'
                            : 'auto';

                    delete normalizedNode.placeId;
                    delete normalizedNode.placeName;
                    delete normalizedNode.title;
                }
                else
                {
                    delete normalizedNode.placeRef;
                    delete normalizedNode.placeSizeMode;
                }
                if (node.type === 'panel')
                {
                    normalizedNode.title =
                        String(node.title ?? '')
                            .trim()
                            .slice(0, 160);

                    normalizedNode.description =
                        String(node.description || '')
                            .trim()
                            .slice(0, 500);
                }
                else
                {
                    delete normalizedNode.description;
                }

                if (node.type === 'image')
                {
                    normalizedNode.imageRef = normalizeGeneographImageRef(node);
                    normalizedNode.imageCrop = geneoNormalizeImageCrop(node.imageCrop);
                }

                diagram.nodes.push(normalizedNode);
            });
        diagram.nodes.forEach(node =>
        {
            const parent = diagram.nodes.find(candidate => candidate.id === node.parentPanelId && candidate.type === 'panel');
            if (!parent || parent.id === node.id) node.parentPanelId = null;
        });
        pruneGeneographBoardAssets(diagram);
        const familyIds = new Set();
        (Array.isArray(source.families) ? source.families : []).forEach(family =>
        {
            if (!family || !family.id || familyIds.has(family.id)) return;
            const partnerIds = normalizeGeneographIdArray(family.partnerIds).filter(id => personIds.has(id)).slice(0, 2);
            const children = [];
            (Array.isArray(family.children) ? family.children : []).forEach(child =>
            {
                if (!child || !personIds.has(child.personId) || children.some(item => item.personId === child.personId)) return;
                const membership = { personId: child.personId, parentageType: String(child.parentageType || 'unknown') };
                const parentTypes = partnerIds.filter(id => typeof child.parentChildTypes?.[id] === 'string');
                if (parentTypes.length)
                    membership.parentChildTypes = Object.fromEntries(parentTypes.map(id => [id, child.parentChildTypes[id]]));
                children.push(membership);
            });
            if (!partnerIds.length && !children.length) return;
            familyIds.add(family.id);
            diagram.families.push({
                id: String(family.id),
                partnerIds,
                children,
                relationshipType: String(family.relationshipType || 'Married'),
                relationshipStatus: String(family.relationshipStatus || 'active'),
                events: Array.isArray(family.events) ? family.events.map(event => ({ ...event, date: normalizeGenealogyDateInput(event.date) })) : []
            });
        });
        const connectionIds = new Set();
        (Array.isArray(source.connections) ? source.connections : []).forEach(connection =>
        {
            if (!connection || !connection.id || connectionIds.has(connection.id)) return;
            const sourceValid = connection.source?.nodeId ? nodeIds.has(connection.source.nodeId) : familyIds.has(connection.source?.familyId);
            const targetValid = connection.target?.nodeId ? nodeIds.has(connection.target.nodeId) : familyIds.has(connection.target?.familyId);
            if (!sourceValid || !targetValid) return;
            connectionIds.add(connection.id);
            diagram.connections.push({
                id: String(connection.id),
                kind: ['family-partner', 'family-child', 'family-sibling', 'visual'].includes(connection.kind) ? connection.kind : 'visual',
                visible: connection.visible !== false,
                name: normalizeGeneographLayerName(
                    connection.name
                ),
                familyId: familyIds.has(connection.familyId) ? connection.familyId : null,
                source: { ...connection.source }, target: { ...connection.target },
                style: geneoNormalizeConnectionOverrides(connection.style, connection.kind),
                ...(typeof connection.showRelationshipDates === 'boolean'
                    ? { showRelationshipDates: connection.showRelationshipDates } : {}),
                route: {
                    mode: connection.route?.mode === 'manual' ? 'manual' : 'auto',
                    waypoints: (Array.isArray(connection.route?.waypoints) ? connection.route.waypoints : []).map(point => ({
                        x: geneoNumber(point?.x, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT),
                        y: geneoNumber(point?.y, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT)
                    })),
                    ...(connection.kind === 'family-child' && connection.route?.mode !== 'manual'
                        && Number.isFinite(connection.route?.railY)
                        ? { railY: geneoNumber(connection.route.railY, 0, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT) }
                        : {})
                }
            });
        });
        geneoReplaceBoardDiagram(board, diagram);
    return board;
}

function geneoNodeDefaults(type)
{
    const common = {
        appearance: {
            fill: { color: geneoThemeColor('#18211F', '#FFFFFF'), opacity: 100, enabled: true },
            stroke: { color: geneoThemeColor('#52615D', '#8FA99A'), opacity: 100, enabled: true },
            strokeWidth: 1,
            strokePattern: 'solid',
            shadowEnabled: null,
            text: { color: geneoThemeColor('#F1F5F3', '#17251E'), opacity: 100, enabled: true },
            paintOverrides: { fill: false, stroke: false, text: false }
        }
    };

    if (type === 'person')
    {
        const geometry =
            GENEO_PERSON_CARD_GEOMETRY
                .chart;

        return {
            ...common,

            appearance: {
                ...common.appearance,

                paintOverrides: {
                    fill: false,
                    stroke: false,
                    text: false
                }
            },

            width:
            geometry.width,

            height:
            geometry.height,

            /*
           * Normalization uses the full style
           * envelope, then applies the selected
           * style limits.
           */
            minWidth: 170,
            maxWidth: 700,
            minHeight: 100,
            maxHeight: 660
        };
    }

    if (type === 'image')
    {
        const appearance = { ...common.appearance, cornerRadius: 8, imageOpacity: 100 };
        delete appearance.fill;
        return {
            ...common,
            appearance,
            width: 280,
            height: 200,
            minWidth: 160,
            minHeight: 120
        };
    }

    if (type === 'sticky')
    {
        return {
            ...common,
            width: 220,
            height: 200,
            minWidth: 160,
            minHeight: 120,
            appearance: {
                ...common.appearance,
                fill: {
                    color: geneoThemeColor('#D4AA6B', '#FFF2CF'),
                    opacity: 100,
                    enabled: true
                },
                stroke: {
                    color: geneoThemeColor('#A77C3F', '#A77C3F'),
                    opacity: 100,
                    enabled: true
                },
                strokeWidth: 1,
                strokePattern: 'solid',
                text: {
                    color: geneoThemeColor('#241C10', '#4F4326'),
                    opacity: 100,
                    enabled: true
                },
                cornerRadius: 8,
                fontSize: 15
            }
        };
    }

    if (type === 'text')
    {
        return {
            ...common,

            width: 320,
            height: 80,
            minWidth: 120,
            minHeight: 48,

            appearance: {
                ...common.appearance,

                /*
             * Text blocks are transparent by default.
             * The stored colors remain available so
             * Background / Stroke can be restored
             * directly from the Appearance inspector.
             */
                fill: {
                    ...common.appearance.fill,
                    enabled: false
                },

                stroke: {
                    ...common.appearance.stroke,
                    enabled: false
                },

                strokeWidth: 1,
                strokePattern: 'solid',

                text: {
                    ...common.appearance.text
                },

                cornerRadius: 8,
                fontSize: 18
            }
        };
    }

    if (type === 'shape')
    {
        const tones = geneoSharedPaletteTones('descendants');
        return {
            ...common,
            width: 180,
            height: 120,
            minWidth: 60,
            minHeight: 60,
            appearance: {
                ...common.appearance,
                fill: { color: tones.detail.toUpperCase(), opacity: 100, enabled: true },
                stroke: { color: tones['detail-outline'].toUpperCase(), opacity: 100, enabled: true },
                text: { color: tones.ink.toUpperCase(), opacity: 100, enabled: true },
                strokeWidth: 2,
                strokePattern: 'solid',
                cornerRadius: 8
            }
        };
    }

    if (type === 'drawing')
    {
        return {
            ...common,
            width: 160,
            height: 100,
            minWidth: 12,
            minHeight: 12,
            appearance: {
                ...common.appearance,
                fill: { ...common.appearance.fill, enabled: false },
                stroke: { color: geneoThemeColor('#D9E5E1', '#526B5C'), opacity: 100, enabled: true },
                strokeWidth: 2,
                strokePattern: 'solid'
            }
        };
    }

    if (type === 'place')
    {
        return {
            ...common,
            width: 240,
            height: 54,
            minWidth: 96,
            minHeight: 44,
            appearance: {
                ...common.appearance,
                fill: { color: geneoSemanticColor('--geneo-place-fill'), opacity: 100, enabled: true },
                stroke: { color: geneoSemanticColor('--geneo-place-stroke'), opacity: 100, enabled: true },
                strokeWidth: 1,
                strokePattern: 'solid',
                text: { color: geneoSemanticColor('--geneo-place-text'), opacity: 100, enabled: true },
                cornerRadius: 8,
                fontSize: 13
            }
        };
    }

    return {
        ...common,
        width: 480,
        height: 320,
        minWidth: 240,
        minHeight: 180,

        appearance: {
            ...common.appearance,

            fill: {
                ...common.appearance.fill,
                opacity: 68
            },

            strokePattern: 'dashed',
            cornerRadius: 8
        }
    };
}

function geneoNodeMinimumSize(
    node,
    width = node?.width
)
{
    if (node?.type === 'person')
    {
        return geneoPersonCardMinimumSize(
            node,
            width
        );
    }

    const defaults =
        geneoNodeDefaults(
            node?.type
        );

    return {
        width:
          defaults.minWidth,

        height:
          defaults.minHeight
    };
}

function geneoNodeMaximumSize(
    node
)
{
    if (node?.type === 'person')
    {
        const geometry =
            geneoPersonCardGeometry(
                node
            );

        return {
            width: geometry.maxWidth,
            height: geometry.maxHeight
        };
    }

    return {
        width: 10000,
        height: 10000
    };
}

function touchGeneographBoard(board = selectedGeneographBoard(), changes = null, options = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return touchGeneographBoardWithDiagnosticsBody(board, changes, options);
    return appPerf.geneoMeasure('evidence', () => touchGeneographBoardWithDiagnosticsBody(board, changes, options), 'boardMutation');
}

function touchGeneographBoardWithDiagnosticsBody(board = selectedGeneographBoard(), changes = null, options = {})
{
    if (!board) return;
    board.modifiedAt = new Date().toISOString();
    invalidateGeneographBoardPreview(board.id);
    if (options?.recordActivity !== false && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: board.projectId,
            category: 'board',
            action: 'updated',
            module: 'Geneograph',
            targetId: board.id,
            targetType: 'board',
            boardId: board.id,
            label: board.title
        });
    }
    if (changes)
    {
        recordProjectMutation(changes, board.projectId, 'boards');
        markPrototypeProjectsEdited(changes);
    }
    else markPrototypeSessionEdited();
}

function geneoEnsureHistory()
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoHistoryRuntime.boardId !== boardId) geneoHistoryRuntime = { boardId, undo: [], redo: [] };
}

function geneoSnapshot()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoSnapshotWithDiagnosticsBody();
    return appPerf.geneoMeasure('history', () => geneoSnapshotWithDiagnosticsBody(), 'historySnapshot');
}

function geneoSnapshotWithDiagnosticsBody()
{
    return JSON.stringify(selectedGeneographDiagram());
}

function geneoHistoryCompanionSnapshot(snapshot)
{
    const parsed = JSON.parse(snapshot);
    if (parsed?.geneoReviewHistory) return JSON.stringify({ ...parsed, side: parsed.side === 'before' ? 'after' : 'before' });
    return geneoSnapshot();
}

function geneoPushHistory()
{
    geneoEnsureHistory();
    const snapshot = geneoSnapshot();
    if (geneoHistoryRuntime.undo.at(-1) !== snapshot) geneoHistoryRuntime.undo.push(snapshot);
    if (geneoHistoryRuntime.undo.length > GENEO_HISTORY_LIMIT) geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
}

function geneoPushHistorySnapshot(snapshot)
{
    if (!snapshot) return;
    geneoEnsureHistory();
    if (geneoHistoryRuntime.undo.at(-1) !== snapshot) geneoHistoryRuntime.undo.push(snapshot);
    if (geneoHistoryRuntime.undo.length > GENEO_HISTORY_LIMIT) geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
}

function geneoRestoreSnapshot(
    snapshot
)
{
    const board =
        selectedGeneographBoard();

    if (!board || !snapshot)
    {
        return false;
    }

    try
    {
        const parsed = JSON.parse(snapshot);
        if (parsed?.geneoReviewHistory) return geneoReviewRestoreHistory(parsed);
        geneoReplaceBoardDiagram(board, parsed);

        state.geneoLayerRename = null;

        normalizeGeneographRuntimeData();
        touchGeneographBoard(board);

        return true;
    }
    catch (error)
    {
        console.warn(
            'Unable to restore Geneograph history',
            error
        );

        return false;
    }
}

function undoGeneographChange()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return undoGeneographChangeWithDiagnosticsBody();
    return appPerf.geneoAction('undo', () => undoGeneographChangeWithDiagnosticsBody());
}

function undoGeneographChangeWithDiagnosticsBody()
{
    cancelGeneographPencilStroke();
    geneoEnsureHistory();
    const snapshot = geneoHistoryRuntime.undo.at(-1);
    if (!snapshot) return;
    const entry = JSON.parse(snapshot);
    if (entry?.geneoReviewHistory && !geneoReviewHistoryCanRestore(entry))
    { geneoToast('history.reviewUndoBlocked'); return; }
    geneoHistoryRuntime.undo.pop();
    geneoHistoryRuntime.redo.push(geneoHistoryCompanionSnapshot(snapshot));
    if (geneoRestoreSnapshot(snapshot)) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

function redoGeneographChange()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return redoGeneographChangeWithDiagnosticsBody();
    return appPerf.geneoAction('redo', () => redoGeneographChangeWithDiagnosticsBody());
}

function redoGeneographChangeWithDiagnosticsBody()
{
    cancelGeneographPencilStroke();
    geneoEnsureHistory();
    const snapshot = geneoHistoryRuntime.redo.at(-1);
    if (!snapshot) return;
    const entry = JSON.parse(snapshot);
    if (entry?.geneoReviewHistory && !geneoReviewHistoryCanRestore(entry))
    { geneoToast('history.reviewRedoBlocked'); return; }
    geneoHistoryRuntime.redo.pop();
    geneoHistoryRuntime.undo.push(geneoHistoryCompanionSnapshot(snapshot));
    if (geneoRestoreSnapshot(snapshot)) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

function geneoSelectedNodeIdSet()
{
    return new Set(Array.isArray(state.selectedGeneoNodeIds) ? state.selectedGeneoNodeIds : []);
}
function geneoSelectedConnectionIdSet()
{
    return new Set(Array.isArray(state.selectedGeneoConnectionIds) ? state.selectedGeneoConnectionIds : []);
}
function selectedGeneographNodes()
{
    const selectedIds = geneoSelectedNodeIdSet();
    return selectedGeneographDiagram()?.nodes.filter(node => selectedIds.has(node.id)) || [];
}
function selectedGeneographConnections()
{
    const selectedIds = geneoSelectedConnectionIdSet();
    return selectedGeneographDiagram()?.connections.filter(connection => selectedIds.has(connection.id)) || [];
}
function selectedGeneographNode()
{
    return getGeneographNode(state.selectedGeneoNodeId);
}
function selectedGeneographConnection()
{
    return getGeneographConnection(state.selectedGeneoConnectionId);
}
function pruneGeneographSelection()
{
    const nodeIds = [...geneoSelectedNodeIdSet()].filter(id => Boolean(getGeneographNode(id)));
    const connectionIds = [...geneoSelectedConnectionIdSet()].filter(id => Boolean(getGeneographConnection(id)));
    state.selectedGeneoNodeIds = nodeIds;
    state.selectedGeneoConnectionIds = connectionIds;
    if (!nodeIds.includes(state.selectedGeneoNodeId)) state.selectedGeneoNodeId = nodeIds.at(-1) || null;
    if (!connectionIds.includes(state.selectedGeneoConnectionId))
    {
        state.selectedGeneoConnectionId = connectionIds.at(-1) || null;
        state.selectedGeneoWaypointIndex = null;
    }
}
function selectGeneographCanvas()
{
    state.selectedGeneoNodeId = null; state.selectedGeneoNodeIds = []; state.selectedGeneoConnectionId = null; state.selectedGeneoConnectionIds = []; state.selectedGeneoWaypointIndex = null;
}
function setGeneographSelection(nodeIds = [], connectionIds = [], primary = {}, indexes = null)
{
    const currentIndexes = indexes?.diagram === selectedGeneographDiagram() ? indexes : null;
    const validIds = [...new Set(Array.isArray(nodeIds) ? nodeIds : [])]
        .filter(id => currentIndexes ? currentIndexes.nodes.has(id) : Boolean(getGeneographNode(id)));
    const validConnectionIds = [...new Set(Array.isArray(connectionIds) ? connectionIds : [])]
        .filter(id => currentIndexes ? currentIndexes.connections.has(id) : Boolean(getGeneographConnection(id)));
    if (geneoImageCropRuntime && (validIds.some(id => id !== geneoImageCropRuntime.nodeId) || validConnectionIds.length))
        geneoFinishImageCrop(true, { render: false, restoreFocus: false });
    state.selectedGeneoNodeIds = validIds;
    state.selectedGeneoConnectionIds = validConnectionIds;
    state.selectedGeneoNodeId = validIds.includes(primary.nodeId) ? primary.nodeId : validIds.at(-1) || null;
    state.selectedGeneoConnectionId = validConnectionIds.includes(primary.connectionId) ? primary.connectionId : validConnectionIds.at(-1) || null;
    state.selectedGeneoWaypointIndex = null;
}
function setGeneographNodeSelection(nodeIds, primaryId = '')
{
    setGeneographSelection(nodeIds, [], { nodeId: primaryId });
}
function selectGeneographNode(nodeId, options = {})
{
    const id = getGeneographNode(nodeId)?.id;
    if (!id)
    {
        selectGeneographCanvas(); return;
    }
    const current = geneoSelectedNodeIdSet();
    if (options.toggle)
    {
        if (current.has(id)) current.delete(id); else current.add(id);
        setGeneographSelection([...current], [...geneoSelectedConnectionIdSet()], { nodeId: current.has(id) ? id : [...current].at(-1) });
    }
    else if (options.add)
    {
        current.add(id); setGeneographSelection([...current], [...geneoSelectedConnectionIdSet()], { nodeId: id });
    }
    else
    {
        setGeneographNodeSelection([id], id);
    }
}
function selectGeneographConnection(connectionId, waypointIndex = null, options = {})
{
    const id = getGeneographConnection(connectionId)?.id;
    if (!id)
    {
        selectGeneographCanvas(); return;
    }
    if (options.toggle || options.add)
    {
        const nodes = [...geneoSelectedNodeIdSet()];
        const connections = geneoSelectedConnectionIdSet();
        if (options.toggle && connections.has(id)) connections.delete(id); else connections.add(id);
        setGeneographSelection(nodes, [...connections], { connectionId: connections.has(id) ? id : [...connections].at(-1) });
    }
    else
    {
        setGeneographSelection([], [id], { connectionId: id });
    }
    state.selectedGeneoWaypointIndex = Number.isInteger(waypointIndex) && state.selectedGeneoConnectionId === id ? waypointIndex : null;
}

function geneoNodeEffectiveVisible(node)
{
    if (!node?.visible) return false;
    if (!node.parentPanelId) return true;
    const parent = getGeneographNode(node.parentPanelId);
    return !parent || geneoNodeEffectiveVisible(parent);
}

function geneoConnectionReferenceNodes(reference)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || !reference) return [];

    if (reference.nodeId)
    {
        const node = getGeneographNode(reference.nodeId);
        return node ? [node] : [];
    }

    if (!reference.familyId) return [];

    const family = getGeneographFamily(reference.familyId);
    if (!family) return [];

    const partnerIds = new Set(
        family.partnerIds || []
    );

    return diagram.nodes.filter(node =>
        node.type === 'person'
        && partnerIds.has(node.personId)
    );
}

function geneoConnectionReferenceEffectiveVisible(reference)
{
    const nodes = geneoConnectionReferenceNodes(reference);

    return nodes.length > 0
        && nodes.every(geneoNodeEffectiveVisible);
}

function geneoConnectionEffectiveVisible(connection)
{
    return Boolean(
        connection
        && connection.visible !== false
        && geneoConnectionReferenceEffectiveVisible(
            connection.source
        )
        && geneoConnectionReferenceEffectiveVisible(
            connection.target
        )
    );
}

function geneoNodeEffectiveLocked(node)
{
    if (!node) return true;
    if (!node.parentPanelId) return node.locked;
    const parent = getGeneographNode(node.parentPanelId);
    return node.locked || (parent ? geneoNodeEffectiveLocked(parent) : false);
}

function geneoNodeFullyInsidePanel(node, panel)
{
    return Boolean(node && panel && panel.type === 'panel' && node.id !== panel.id
        && node.x >= panel.x
        && node.y >= panel.y
        && node.x + node.width <= panel.x + panel.width
        && node.y + node.height <= panel.y + panel.height);
}

function geneoContainingPanelForNode(node)
{
    return selectedGeneographDiagram().nodes
        .filter(item => item.type === 'panel' && item.id !== node?.id && geneoNodeEffectiveVisible(item))
        .sort((a, b) => b.order - a.order)
        .find(panel => geneoNodeFullyInsidePanel(node, panel)) || null;
}

function reconcileGeneographPanelMembership(panelId)
{
    const diagram = selectedGeneographDiagram();
    const panel = getGeneographNode(panelId);
    if (!diagram || panel?.type !== 'panel') return false;
    let changed = false;
    diagram.nodes.forEach(node =>
    {
        if (node.id === panel.id || node.type === 'panel') return;
        const inside = geneoNodeEffectiveVisible(node) && geneoNodeFullyInsidePanel(node, panel);
        if (inside && node.parentPanelId !== panel.id)
        {
            node.parentPanelId = panel.id;
            changed = true;
        }
        else if (!inside && node.parentPanelId === panel.id)
        {
            node.parentPanelId = null;
            changed = true;
        }
    });
    return changed;
}

function geneoDefaultNodeTitle(node)
{
    if (!node) return geneoText('node.canvas');
    if (node.type === 'person') return geneoPersonDisplayName(getGeneographPerson(node.personId));
    if (node.type === 'image') return geneoImageSourceName(node);
    if (node.type === 'panel') return geneoBoardSampleText('nodes', node, 'title', node.title).trim() || geneoText('node.panel');
    if (node.type === 'shape') return geneoShapeDisplayLabel(node.shapeKind);
    if (node.type === 'place') return resolveGeneographPlace(node).displayName;
    if (node.type === 'drawing') return geneoText('node.drawing');
    // Sticky content is independent from its layer identity. Users can provide
    // a custom layer name through the Layer section.
    if (node.type === 'sticky') return geneoText('node.sticky');
    return geneoNodeDisplayText(node).split(/\r?\n/)[0] || geneoText('node.text');
}

function geneoNodeTitle(node)
{
    return (
        normalizeGeneographLayerName(
            node?.name
        )
        || geneoDefaultNodeTitle(node)
    );
}

function geneoNodeIcon(type)
{
    return type === 'person'
        ? icon.profile
        : type === 'image'
            ? icon.image
            : type === 'sticky'
                ? icon.note
                : type === 'text'
                    ? icon.text
                    : type === 'place'
                        ? icon.mapPin
                        : type === 'drawing'
                            ? icon.edit
                            : icon.shape;
}

function geneoContentBounds(diagram = selectedGeneographDiagram())
{
    const extents = [];
    (diagram?.nodes || []).forEach(node =>
    {
        extents.push({ x: node.x, y: node.y });
        extents.push({ x: node.x + node.width, y: node.y + node.height });
    });
    (diagram?.connections || []).forEach(connection =>
    {
        (connection.route?.waypoints || []).forEach(point => extents.push(point));
    });
    (diagram?.families || []).forEach(family =>
    {
        if (family.partnerIds.length === 2) extents.push(geneoFamilyJunction(family.id));
    });
    if (!extents.length) return { left: -300, top: -220, right: 300, bottom: 220, width: 600, height: 440 };
    const xs = extents.map(point => point.x);
    const ys = extents.map(point => point.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const right = Math.max(...xs);
    const bottom = Math.max(...ys);
    return { left, top, right, bottom, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

function geneoDerivedCanvasBounds(diagram = selectedGeneographDiagram())
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoCanvasRuntime.boardId !== boardId)
    {
        cancelGeneographZoomFrame();
        geneoCanvasRuntime = createGeneoCanvasRuntime(boardId);
    }
    const zoom = Math.max(.03, Math.min(1.8, state.geneoZoom / 100));
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const viewportWidth = Math.max(900, (wrap?.clientWidth || main.clientWidth || 1200) / zoom);
    const viewportHeight = Math.max(640, (wrap?.clientHeight || main.clientHeight || 760) / zoom);
    const content = geneoContentBounds(diagram);
    let left = Math.floor((content.left - GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let top = Math.floor((content.top - GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let right = Math.ceil((content.right + GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    let bottom = Math.ceil((content.bottom + GENEO_CANVAS_MARGIN) / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
    const previous = geneoCanvasRuntime.bounds;
    if (previous)
    {
        left = Math.min(left, previous.left);
        top = Math.min(top, previous.top);
        right = Math.max(right, previous.right);
        bottom = Math.max(bottom, previous.bottom);
    }
    const minimumWidth = viewportWidth + GENEO_CANVAS_MARGIN * 2;
    const minimumHeight = viewportHeight + GENEO_CANVAS_MARGIN * 2;
    if (right - left < minimumWidth)
    {
        const extra = (minimumWidth - (right - left)) / 2;
        left -= extra;
        right += extra;
    }
    if (bottom - top < minimumHeight)
    {
        const extra = (minimumHeight - (bottom - top)) / 2;
        top -= extra;
        bottom += extra;
    }
    left = Math.max(-GENEO_WORLD_LIMIT, left);
    top = Math.max(-GENEO_WORLD_LIMIT, top);
    right = Math.min(GENEO_WORLD_LIMIT, right);
    bottom = Math.min(GENEO_WORLD_LIMIT, bottom);
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function geneoCurrentViewportCenter()
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return null;
    const zoom = state.geneoZoom / 100;
    return sceneWorldPoint(geneoScrollCamera(wrap, bounds, zoom), { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 });
}

function geneoDisplayZoom()
{
    return Math.round(state.geneoZoom);
}

function geneoGridStep()
{
    return state.geneoZoom <= 15 ? 5 : state.geneoZoom <= 20 ? 2 : 1;
}

function geneoGridOrigin(bound, zoom, step)
{
    const worldStep = GENEO_GRID_SIZE * step;
    return (((-bound % worldStep) + worldStep) % worldStep) * zoom;
}

function geneoNextZoom(direction)
{
    const zoom = state.geneoZoom;
    const next = Math.round(zoom * (direction > 0 ? 1.15 : 1 / 1.15));
    return next === zoom ? zoom + direction : next;
}

function geneoSavedViewport(boardId = selectedGeneographBoard()?.id)
{
    const saved = boardId ? state.geneoBoardViewports?.[boardId] : null;
    if (!saved || !Number.isFinite(saved.center?.x) || !Number.isFinite(saved.center?.y) || !Number.isFinite(saved.zoom)) return null;
    return saved;
}

function captureGeneographViewport(boardId = selectedGeneographBoard()?.id, snapshot = null)
{
    if (!boardId) return null;
    const center = (snapshot?.center && Number.isFinite(snapshot.center.x) && Number.isFinite(snapshot.center.y))
        ? snapshot.center
        : (geneoCurrentViewportCenter() || geneoSavedViewport(boardId)?.center);
    if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return null;
    const saved = {
        center: { x: center.x, y: center.y },
        zoom: Math.max(3, Math.min(180, Math.round(state.geneoZoom)))
    };
    state.geneoBoardViewports[boardId] = saved;
    return saved;
}

function clearGeneographViewport(boardId)
{
    if (boardId && state.geneoBoardViewports) delete state.geneoBoardViewports[boardId];
}

function restoreGeneographViewportCenter(point)
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds || !point) return false;
    const zoom = state.geneoZoom / 100;
    wrap.scrollLeft = (point.x - bounds.left) * zoom - wrap.clientWidth / 2;
    wrap.scrollTop = (point.y - bounds.top) * zoom - wrap.clientHeight / 2;
    return true;
}

function cancelGeneographViewportRestore({ releaseSuppression = false } = {})
{
    if (geneoCanvasRuntime.viewportReleaseFrame)
    {
        cancelAnimationFrame(geneoCanvasRuntime.viewportReleaseFrame);
    }
    geneoCanvasRuntime.viewportReleaseFrame = null;
    geneoCanvasRuntime.viewportRestoreToken += 1;
    if (releaseSuppression) geneoCanvasRuntime.suppressEdgeExpansion = false;
}

function cancelGeneographEdgeExpansion({ pending = false } = {})
{
    if (geneoCanvasRuntime.edgeExpansionFrame)
    {
        cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
    }
    geneoCanvasRuntime.edgeExpansionFrame = null;
    if (pending) geneoCanvasRuntime.pendingEdgeExpansion = true;
}

function scheduleGeneographViewportRestore(point, afterRestore = null)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore);
    return appPerf.geneoMeasure('viewport', () => scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore));
}

function scheduleGeneographViewportRestoreWithDiagnosticsBody(point, afterRestore = null)
{
    const boardId = selectedGeneographBoard()?.id || '';
    cancelGeneographViewportRestore();
    const token = geneoCanvasRuntime.viewportRestoreToken;
    geneoCanvasRuntime.suppressEdgeExpansion = true;

    if (
        selectedGeneographBoard()?.id !== boardId
    )
    {
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        return;
    }

    if (point && !restoreGeneographViewportCenter(point))
    {
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        return;
    }

    afterRestore?.();
    captureGeneographViewport(boardId);

    /*
       * Restoration must complete before another pointer gesture can begin.
       * A frame is used only to release edge-expansion suppression after the
       * browser has painted the already-restored viewport.
       */
    geneoCanvasRuntime.viewportReleaseFrame = requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.viewportReleaseFrame = null;
        if (
            token !== geneoCanvasRuntime.viewportRestoreToken
          || selectedGeneographBoard()?.id !== boardId
        )
        {
            return;
        }
        geneoCanvasRuntime.suppressEdgeExpansion = false;
        if (geneoCanvasRuntime.pendingEdgeExpansion && !geneoPointerState)
        {
            geneoCanvasRuntime.pendingEdgeExpansion = false;
            expandGeneographCanvasNearEdge();
        }
        else if (!geneoPointerState && typeof shrinkGeneographCanvasBounds === 'function')
        {
            shrinkGeneographCanvasBounds();
        }
    });
}

function geneoScrollCamera(wrap, bounds, zoom)
{
    const active = geneoCanvasRuntime.activeZoomCamera;
    if (active?.wrap === wrap)
        return { x: active.x + active.scrollLeft - wrap.scrollLeft,
            y: active.y + active.scrollTop - wrap.scrollTop, k: active.k };
    return { x: -wrap.scrollLeft - bounds.left * zoom, y: -wrap.scrollTop - bounds.top * zoom, k: zoom };
}

function geneoRebasePanAfterZoom(pan, wrap, left, top)
{
    if (pan?.kind !== 'pan' || pan.wrap !== wrap) return;
    pan.clientX = pan.lastClientX ?? pan.clientX;
    pan.clientY = pan.lastClientY ?? pan.clientY;
    pan.left = left;
    pan.top = top;
}

function geneoViewportAnchorAtClient(clientX, clientY)
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return null;
    const rect = wrap.getBoundingClientRect();
    const anchorScreen = { x: clientX - rect.left, y: clientY - rect.top };
    const zoom = state.geneoZoom / 100;
    return {
        anchor: sceneWorldPoint(geneoScrollCamera(wrap, bounds, zoom), anchorScreen),
        anchorScreen,
        viewportSize: { width: wrap.clientWidth, height: wrap.clientHeight }
    };
}

function geneoViewportPointAtClient(clientX, clientY)
{
    return geneoViewportAnchorAtClient(clientX, clientY)?.anchor || null;
}

function geneoComputeEdgeExpansion(bounds, viewport, zoom, options = {})
{
    if (!bounds || !viewport) return null;
    const scale = Math.max(.03, Number(zoom) || .03);
    const clientWidth = Math.max(1, Number(viewport.clientWidth) || 0);
    const clientHeight = Math.max(1, Number(viewport.clientHeight) || 0);
    const scrollLeft = Number(viewport.scrollLeft) || 0;
    const scrollTop = Number(viewport.scrollTop) || 0;
    const targetScrollLeft = Number.isFinite(options.targetScrollLeft) ? options.targetScrollLeft : scrollLeft;
    const targetScrollTop = Number.isFinite(options.targetScrollTop) ? options.targetScrollTop : scrollTop;
    const worldLimit = Number.isFinite(options.worldLimit)
        ? options.worldLimit
        : (typeof GENEO_WORLD_LIMIT === 'number' ? GENEO_WORLD_LIMIT : 1000000);
    const minExpansion = Number.isFinite(options.minExpansion)
        ? options.minExpansion
        : (typeof GENEO_CANVAS_EXPANSION === 'number' ? GENEO_CANVAS_EXPANSION : 1200);
    const edgeThreshold = Number.isFinite(options.edgeThreshold)
        ? options.edgeThreshold
        : (typeof GENEO_CANVAS_EDGE_THRESHOLD === 'number' ? GENEO_CANVAS_EDGE_THRESHOLD : 160);
    const stepMultiple = Number.isFinite(options.stepMultiple) && options.stepMultiple > 0
        ? options.stepMultiple
        : (typeof GENEO_CANVAS_EXPANSION_STEP_MULTIPLE === 'number' ? GENEO_CANVAS_EXPANSION_STEP_MULTIPLE : 100);
    const ceilStep = value => Math.ceil(Math.max(0, value) / stepMultiple) * stepMultiple;

    const threshold = Math.max(edgeThreshold, Math.min(320, Math.round(Math.min(clientWidth, clientHeight) * 0.25)));
    const baseStepX = ceilStep(Math.max(minExpansion, Math.ceil((clientWidth * 0.75 + threshold) / scale)));
    const baseStepY = ceilStep(Math.max(minExpansion, Math.ceil((clientHeight * 0.75 + threshold) / scale)));
    const boardW = bounds.width * scale;
    const boardH = bounds.height * scale;

    const next = { left: bounds.left, top: bounds.top, right: bounds.right, bottom: bounds.bottom };
    if (targetScrollLeft < threshold && next.left > -worldLimit)
    {
        const deficitWorld = targetScrollLeft < 0 ? Math.ceil((-targetScrollLeft + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepX, deficitWorld));
        next.left = Math.max(-worldLimit, next.left - grow);
    }
    if (targetScrollTop < threshold && next.top > -worldLimit)
    {
        const deficitWorld = targetScrollTop < 0 ? Math.ceil((-targetScrollTop + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepY, deficitWorld));
        next.top = Math.max(-worldLimit, next.top - grow);
    }
    if (targetScrollLeft + clientWidth > boardW - threshold && next.right < worldLimit)
    {
        const overflow = targetScrollLeft + clientWidth - boardW;
        const deficitWorld = overflow > 0 ? Math.ceil((overflow + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepX, deficitWorld));
        next.right = Math.min(worldLimit, next.right + grow);
    }
    if (targetScrollTop + clientHeight > boardH - threshold && next.bottom < worldLimit)
    {
        const overflow = targetScrollTop + clientHeight - boardH;
        const deficitWorld = overflow > 0 ? Math.ceil((overflow + threshold) / scale) : 0;
        const grow = ceilStep(Math.max(baseStepY, deficitWorld));
        next.bottom = Math.min(worldLimit, next.bottom + grow);
    }
    if (next.left === bounds.left && next.top === bounds.top && next.right === bounds.right && next.bottom === bounds.bottom)
        return null;
    next.width = next.right - next.left;
    next.height = next.bottom - next.top;
    const deltaLeftWorld = bounds.left - next.left;
    const deltaTopWorld = bounds.top - next.top;
    return {
        next,
        deltaLeftWorld,
        deltaTopWorld,
        deltaScrollX: deltaLeftWorld * scale,
        deltaScrollY: deltaTopWorld * scale
    };
}

function geneoComputeBoundsShrink(bounds, contentBounds, viewport, zoom, options = {})
{
    if (!bounds || !contentBounds || !viewport) return null;
    const scale = Math.max(.03, Number(zoom) || .03);
    const clientWidth = Math.max(1, Number(viewport.clientWidth) || 0);
    const clientHeight = Math.max(1, Number(viewport.clientHeight) || 0);
    const scrollLeft = Number(viewport.scrollLeft) || 0;
    const scrollTop = Number(viewport.scrollTop) || 0;
    const margin = Number.isFinite(options.margin)
        ? options.margin
        : (typeof GENEO_CANVAS_MARGIN === 'number' ? GENEO_CANVAS_MARGIN : 900);
    const edgeThreshold = Number.isFinite(options.edgeThreshold)
        ? options.edgeThreshold
        : (typeof GENEO_CANVAS_EDGE_THRESHOLD === 'number' ? GENEO_CANVAS_EDGE_THRESHOLD : 160);
    const stepMultiple = Number.isFinite(options.stepMultiple) && options.stepMultiple > 0
        ? options.stepMultiple
        : (typeof GENEO_CANVAS_EXPANSION_STEP_MULTIPLE === 'number' ? GENEO_CANVAS_EXPANSION_STEP_MULTIPLE : 100);
    const ceilStep = value => Math.ceil(Math.max(0, value) / stepMultiple) * stepMultiple;

    const threshold = Math.max(edgeThreshold, Math.min(320, Math.round(Math.min(clientWidth, clientHeight) * 0.25)));
    const keepPadX = ceilStep(Math.max(margin, (threshold * 2) / scale));
    const keepPadY = ceilStep(Math.max(margin, (threshold * 2) / scale));
    const minShrinkX = Math.max(stepMultiple, ceilStep(threshold / scale));
    const minShrinkY = Math.max(stepMultiple, ceilStep(threshold / scale));

    const viewLeft = bounds.left + scrollLeft / scale;
    const viewTop = bounds.top + scrollTop / scale;
    const viewRight = viewLeft + clientWidth / scale;
    const viewBottom = viewTop + clientHeight / scale;

    const needLeft = Math.min(contentBounds.left - margin, viewLeft - keepPadX);
    const needTop = Math.min(contentBounds.top - margin, viewTop - keepPadY);
    const needRight = Math.max(contentBounds.right + margin, viewRight + keepPadX);
    const needBottom = Math.max(contentBounds.bottom + margin, viewBottom + keepPadY);

    let shrinkLeft = Math.floor(Math.max(0, needLeft - bounds.left) / stepMultiple) * stepMultiple;
    let shrinkTop = Math.floor(Math.max(0, needTop - bounds.top) / stepMultiple) * stepMultiple;
    let shrinkRight = Math.floor(Math.max(0, bounds.right - needRight) / stepMultiple) * stepMultiple;
    let shrinkBottom = Math.floor(Math.max(0, bounds.bottom - needBottom) / stepMultiple) * stepMultiple;

    if (shrinkLeft < minShrinkX) shrinkLeft = 0;
    if (shrinkTop < minShrinkY) shrinkTop = 0;
    if (shrinkRight < minShrinkX) shrinkRight = 0;
    if (shrinkBottom < minShrinkY) shrinkBottom = 0;

    const next = {
        left: bounds.left + shrinkLeft,
        top: bounds.top + shrinkTop,
        right: bounds.right - shrinkRight,
        bottom: bounds.bottom - shrinkBottom
    };
    if (next.left === bounds.left && next.top === bounds.top && next.right === bounds.right && next.bottom === bounds.bottom)
        return null;
    next.width = next.right - next.left;
    next.height = next.bottom - next.top;
    const deltaLeftWorld = bounds.left - next.left;
    const deltaTopWorld = bounds.top - next.top;
    return {
        next,
        deltaLeftWorld,
        deltaTopWorld,
        deltaScrollX: deltaLeftWorld * scale,
        deltaScrollY: deltaTopWorld * scale
    };
}

function geneoApplyCanvasBounds(expansion, options = {})
{
    if (!expansion?.next) return false;
    const runtime = geneoCanvasRuntime;
    const prev = runtime.bounds;
    const next = expansion.next;
    runtime.bounds = next;
    const wrap = options.wrap || main.querySelector('[data-geneo-canvas-wrap]');
    const scene = options.scene !== undefined
        ? options.scene
        : (typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null);
    const boardSpace = options.boardSpace || wrap?.querySelector('.geneo-board-space');
    const stage = options.stage || scene?.stage || boardSpace?.querySelector('[data-geneo-stage]');
    const svg = options.svg || scene?.svg || stage?.querySelector?.('.geneo-connections');
    const zoom = Number.isFinite(options.zoom) ? options.zoom : (state.geneoZoom / 100);
    const panState = options.panState || null;
    const applyScroll = options.applyScroll !== false;
    const flushScene = options.flushScene !== false;
    const captureViewport = options.captureViewport !== false;

    if (scene && boardSpace && stage && svg)
    {
        // Read pre-resize scroll offsets and viewport dimensions before writing
        // boardSpace dimensions to avoid clamping or forced read-after-write layout.
        const needsViewport = applyScroll || captureViewport || flushScene;
        const prevScrollLeft = needsViewport && wrap ? wrap.scrollLeft : 0;
        const prevScrollTop = needsViewport && wrap ? wrap.scrollTop : 0;
        const clientWidth = needsViewport && wrap ? wrap.clientWidth : 0;
        const clientHeight = needsViewport && wrap ? wrap.clientHeight : 0;
        // An expanding zoom publishes the final board-space dimensions and
        // background together with its new scale, not here and again below.
        if (!options.deferBoardSpaceLayout)
        {
            const gridStep = geneoGridStep();
            boardSpace.style.width = `${next.width * zoom}px`;
            boardSpace.style.height = `${next.height * zoom}px`;
            boardSpace.style.backgroundPosition = `${geneoGridOrigin(next.left, zoom, gridStep)}px ${geneoGridOrigin(next.top, zoom, gridStep)}px`;
        }
        stage.style.width = `${next.width}px`;
        stage.style.height = `${next.height}px`;
        svg.setAttribute('viewBox', `${next.left} ${next.top} ${next.width} ${next.height}`);
        let targetLeft = prevScrollLeft;
        let targetTop = prevScrollTop;
        if (prev && (next.left !== prev.left || next.top !== prev.top))
        {
            for (const [key, card] of scene.cards || [])
            {
                const node = scene.nodeById?.get(key);
                if (!node) continue;
                card.style.left = `${node.x - next.left}px`;
                card.style.top = `${node.y - next.top}px`;
            }
            if (panState && panState.kind === 'pan')
            {
                panState.left += expansion.deltaScrollX;
                panState.top += expansion.deltaScrollY;
            }
            targetLeft = (Number.isFinite(options.targetScrollLeft) ? options.targetScrollLeft : prevScrollLeft) + expansion.deltaScrollX;
            targetTop = (Number.isFinite(options.targetScrollTop) ? options.targetScrollTop : prevScrollTop) + expansion.deltaScrollY;
            if (applyScroll && wrap)
            {
                if (typeof wrap.scrollTo === 'function')
                    wrap.scrollTo({ left: targetLeft, top: targetTop, behavior: 'instant' });
                else
                {
                    wrap.scrollLeft = targetLeft;
                    wrap.scrollTop = targetTop;
                }
            }
        }
        else if (applyScroll && wrap)
        {
            if (Number.isFinite(options.targetScrollLeft)) targetLeft = options.targetScrollLeft;
            if (Number.isFinite(options.targetScrollTop)) targetTop = options.targetScrollTop;
            if (Number.isFinite(options.targetScrollLeft) && Number.isFinite(options.targetScrollTop)
                && typeof wrap.scrollTo === 'function')
                wrap.scrollTo({ left: targetLeft, top: targetTop, behavior: 'instant' });
            else
            {
                if (Number.isFinite(options.targetScrollLeft)) wrap.scrollLeft = targetLeft;
                if (Number.isFinite(options.targetScrollTop)) wrap.scrollTop = targetTop;
            }
        }
        if (!needsViewport) return true;
        const maxLeft = Math.max(0, next.width * zoom - clientWidth);
        const maxTop = Math.max(0, next.height * zoom - clientHeight);
        const clampedLeft = Math.max(0, Math.min(maxLeft, targetLeft));
        const clampedTop = Math.max(0, Math.min(maxTop, targetTop));
        const readLeft = applyScroll && wrap ? wrap.scrollLeft : clampedLeft;
        const readTop = applyScroll && wrap ? wrap.scrollTop : clampedTop;
        const actualLeft = Number.isFinite(readLeft) ? readLeft : clampedLeft;
        const actualTop = Number.isFinite(readTop) ? readTop : clampedTop;
        const viewportSnapshot = clientWidth > 0 && clientHeight > 0
            ? { clientWidth, clientHeight, scrollLeft: actualLeft, scrollTop: actualTop }
            : null;
        if (captureViewport && typeof captureGeneographViewport === 'function')
        {
            const boardId = typeof selectedGeneographBoard === 'function' ? selectedGeneographBoard()?.id : '';
            captureGeneographViewport(boardId, viewportSnapshot
                ? {
                    center: {
                        x: next.left + (actualLeft + clientWidth / 2) / zoom,
                        y: next.top + (actualTop + clientHeight / 2) / zoom
                    }
                }
                : null);
        }
        if (flushScene) scene.frame.flush(viewportSnapshot);
        return true;
    }
    if (options.center && typeof renderGeneographEditorPreserveCenter === 'function')
    {
        renderGeneographEditorPreserveCenter(options.center);
        return true;
    }
    return false;
}

function applyGeneographZoomToDom(options = {})
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const boardSpace = wrap?.querySelector('.geneo-board-space');
    const stage = boardSpace?.querySelector('[data-geneo-stage]');
    const runtime = geneoCanvasRuntime;
    let bounds = runtime.bounds;
    if (!wrap || !boardSpace || !stage || !bounds) return false;
    let viewportSnapshot = null;
    const measure = (name, fn) => typeof appPerf !== 'undefined' && appPerf.geneoMeasure
        ? appPerf.geneoMeasure(name, fn) : fn();
    if (!options.settling && (options.anchor || options.center))
    {
        const zoom = state.geneoZoom / 100;
        const clientWidth = options.viewportSize?.width ?? wrap.clientWidth;
        const clientHeight = options.viewportSize?.height ?? wrap.clientHeight;
        const scrollLeft = wrap.scrollLeft, scrollTop = wrap.scrollTop;
        const rect = options.anchor && !options.anchorScreen ? wrap.getBoundingClientRect() : null;
        const screen = options.anchor
            ? options.anchorScreen || { x: options.clientX - rect.left, y: options.clientY - rect.top }
            : { x: clientWidth / 2, y: clientHeight / 2 };
        const camera = { ...sceneAnchorTranslation(options.anchor || options.center, screen, zoom), k: zoom };
        let zoomSeq;
        if (typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.())
        {
            const active = runtime.activeZoomCamera;
            const oldScale = options.previousZoom ?? zoom;
            const before = active?.wrap === wrap
                ? { x: active.x + active.scrollLeft - scrollLeft, y: active.y + active.scrollTop - scrollTop, k: active.k }
                : { x: -scrollLeft - bounds.left * oldScale, y: -scrollTop - bounds.top * oldScale, k: oldScale };
            const anchor = options.anchor || options.center;
            const pan = typeof geneoPointerState === 'undefined' ? null : geneoPointerState;
            zoomSeq = appPerf.geneoCameraSample?.('zoom', { before, after: camera,
                expected: { x: screen.x - anchor.x * zoom, y: screen.y - anchor.y * zoom, k: zoom },
                anchor: [anchor.x, anchor.y, screen.x, screen.y], viewport: [clientWidth, clientHeight],
                scroll: [scrollLeft, scrollTop], bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
                pan: pan?.kind === 'pan' ? [pan.left, pan.top, pan.clientX, pan.clientY] : null });
        }
        const dx = camera.x + scrollLeft + bounds.left * zoom;
        const dy = camera.y + scrollTop + bounds.top * zoom;
        runtime.activeZoomCamera = { ...camera, wrap, scrollLeft, scrollTop, zoomSeq };
        measure('zoomLayout', () => measure('zoomGeometry', () =>
        {
            const gridStep = geneoGridStep();
            const spacing = GENEO_GRID_SIZE * zoom * gridStep;
            boardSpace.style.backgroundSize = `${spacing}px ${spacing}px`;
            boardSpace.style.backgroundPosition = `${geneoGridOrigin(bounds.left, zoom, gridStep) + dx}px ${geneoGridOrigin(bounds.top, zoom, gridStep) + dy}px`;
            stage.style.transform = `translate(${dx}px, ${dy}px) scale(${zoom})`;
            const value = runtime.zoomValueEl?.isConnected ? runtime.zoomValueEl : (runtime.zoomValueEl = main.querySelector('.geneo-zoom-value'));
            if (value) value.textContent = `${geneoDisplayZoom()}%`;
        }));
        runtime.sceneVisibility?.frame.flush({ clientWidth, clientHeight, scrollLeft, scrollTop, camera });
        scheduleGeneographZoomSettle(runtime);
        return true;
    }
    const applyLayout = () =>
    {
        const zoom = state.geneoZoom / 100;
        const gridStep = geneoGridStep();
        // Read viewport geometry before writing boardSpace/stage styles to avoid
        // forcing synchronous layout inside wheel-zoom callbacks.
        const viewportWidth = options.viewportSize?.width ?? wrap.clientWidth;
        const viewportHeight = options.viewportSize?.height ?? wrap.clientHeight;
        const anchorScreen = (options.anchor || options.center)
            ? (options.anchor
                ? (options.anchorScreen || (() => { const rect = wrap.getBoundingClientRect(); return { x: options.clientX - rect.left, y: options.clientY - rect.top }; })())
                : { x: viewportWidth / 2, y: viewportHeight / 2 })
            : null;
        const translation = anchorScreen
            ? sceneAnchorTranslation(options.anchor || options.center, anchorScreen, zoom)
            : null;
        const desiredLeft = translation ? (-translation.x - bounds.left * zoom) : wrap.scrollLeft;
        const desiredTop = translation ? (-translation.y - bounds.top * zoom) : wrap.scrollTop;
        measure('zoomGeometry', () =>
        {
            if (desiredLeft < 0 || desiredTop < 0
                || desiredLeft + viewportWidth > bounds.width * zoom
                || desiredTop + viewportHeight > bounds.height * zoom)
            {
                const expansion = geneoComputeEdgeExpansion(
                    bounds,
                    { scrollLeft: desiredLeft, scrollTop: desiredTop, clientWidth: viewportWidth, clientHeight: viewportHeight },
                    zoom,
                    { targetScrollLeft: desiredLeft, targetScrollTop: desiredTop, edgeThreshold: 0 }
                );
                if (expansion)
                {
                    const scene = runtime.sceneVisibility || (typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null);
                    const svg = scene?.svg || stage.querySelector?.('.geneo-connections');
                    geneoApplyCanvasBounds(expansion, {
                        wrap,
                        boardSpace,
                        stage,
                        svg,
                        scene,
                        zoom,
                        applyScroll: false,
                        flushScene: false,
                        captureViewport: false,
                        deferBoardSpaceLayout: true
                    });
                    bounds = runtime.bounds;
                }
            }
            const gridOriginX = geneoGridOrigin(bounds.left, zoom, gridStep);
            const gridOriginY = geneoGridOrigin(bounds.top, zoom, gridStep);
            const width = `${bounds.width * zoom}px`;
            const height = `${bounds.height * zoom}px`;
            if (boardSpace.style.width !== width) boardSpace.style.width = width;
            if (boardSpace.style.height !== height) boardSpace.style.height = height;
            // Do not repeat background assignments already applied by the zoom preview.
            const spacing = GENEO_GRID_SIZE * zoom * gridStep;
            const size = `${spacing}px ${spacing}px`;
            const position = `${gridOriginX}px ${gridOriginY}px`;
            if (boardSpace.style.backgroundSize !== size) boardSpace.style.backgroundSize = size;
            if (boardSpace.style.backgroundPosition !== position) boardSpace.style.backgroundPosition = position;
            const transform = `scale(${zoom})`;
            if (stage.style.transform !== transform) stage.style.transform = transform;
        });
        const targetScrollLeft = translation ? (-translation.x - bounds.left * zoom) : desiredLeft;
        const targetScrollTop = translation ? (-translation.y - bounds.top * zoom) : desiredTop;
        if (translation)
        {
            measure('zoomScrollWrite', () =>
            {
                if (typeof wrap.scrollTo === 'function')
                    wrap.scrollTo({ left: targetScrollLeft, top: targetScrollTop, behavior: 'instant' });
                else
                {
                    wrap.scrollLeft = targetScrollLeft;
                    wrap.scrollTop = targetScrollTop;
                }
            });
        }
        const maxScrollLeft = Math.max(0, bounds.width * zoom - viewportWidth);
        const maxScrollTop = Math.max(0, bounds.height * zoom - viewportHeight);
        const clampedLeft = Math.max(0, Math.min(maxScrollLeft, targetScrollLeft));
        const clampedTop = Math.max(0, Math.min(maxScrollTop, targetScrollTop));
        // Read actual positions once per axis; native clamping and fractional
        // rounding remain authoritative, including unanchored zoom.
        const { left: readLeft, top: readTop } = measure('zoomScrollRead', () =>
            ({ left: wrap.scrollLeft, top: wrap.scrollTop }));
        const actualLeft = Number.isFinite(readLeft) ? readLeft : clampedLeft;
        const actualTop = Number.isFinite(readTop) ? readTop : clampedTop;
        if (options.settling)
        {
            const pan = typeof geneoPointerState === 'undefined' ? null : geneoPointerState;
            geneoRebasePanAfterZoom(pan, wrap, actualLeft, actualTop);
            if (typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.()) appPerf.geneoCameraSample?.('settle', {
                before: options.previousCamera,
                after: { x: -actualLeft - bounds.left * zoom, y: -actualTop - bounds.top * zoom, k: zoom },
                expected: options.previousCamera,
                zoomSeq: options.zoomSeq,
                viewport: [viewportWidth, viewportHeight],
                scroll: [actualLeft, actualTop],
                pan: pan?.kind === 'pan' ? [pan.left, pan.top, pan.clientX, pan.clientY] : null,
                bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
                clamped: targetScrollLeft !== clampedLeft || targetScrollTop !== clampedTop
            });
        }
        const value = runtime.zoomValueEl?.isConnected ? runtime.zoomValueEl : (runtime.zoomValueEl = main.querySelector('.geneo-zoom-value'));
        const label = `${geneoDisplayZoom()}%`;
        if (value && value.textContent !== label) value.textContent = label;
        if (viewportWidth > 0 && viewportHeight > 0)
        {
            viewportSnapshot = {
                clientWidth: viewportWidth,
                clientHeight: viewportHeight,
                scrollLeft: actualLeft,
                scrollTop: actualTop
            };
        }
        const boardId = typeof selectedGeneographBoard === 'function' ? selectedGeneographBoard()?.id : '';
        const nextCenter = {
            x: bounds.left + (actualLeft + viewportWidth / 2) / zoom,
            y: bounds.top + (actualTop + viewportHeight / 2) / zoom
        };
        const prevSaved = boardId ? state.geneoBoardViewports?.[boardId] : null;
        const roundedZoom = Math.max(3, Math.min(180, Math.round(state.geneoZoom)));
        if (!prevSaved || prevSaved.zoom !== roundedZoom
            || Math.abs(prevSaved.center.x - nextCenter.x) > 0.001
            || Math.abs(prevSaved.center.y - nextCenter.y) > 0.001)
        {
            captureGeneographViewport(boardId, { center: nextCenter });
        }
    };
    measure('zoomLayout', applyLayout);
    // Publish the scene synchronously inside this frame so DOM, SVG, scroll,
    // and PixiJS always display the same camera together before paint.
    if (runtime.sceneVisibility)
    {
        runtime.sceneVisibility.frame.flush(viewportSnapshot);
    }
    if (!options.settling) scheduleGeneographZoomSettle(runtime);
    return true;
}

function settleGeneographZoomCamera(runtime)
{
    const pending = runtime.activeZoomCamera;
    if (!pending) return;
    const { wrap } = pending;
    const camera = geneoScrollCamera(wrap, runtime.bounds, pending.k);
    runtime.activeZoomCamera = null;
    if (main.querySelector('[data-geneo-canvas-wrap]') !== wrap) return;
    const publish = () => applyGeneographZoomToDom({
        anchor: sceneWorldPoint(camera, { x: 0, y: 0 }),
        anchorScreen: { x: 0, y: 0 },
        previousCamera: camera,
        zoomSeq: pending.zoomSeq,
        settling: true
    });
    return typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.()
        ? appPerf.geneoAction('zoomSettle', () => appPerf.geneoMeasure('zoomSettle', publish))
        : publish();
}

function setGeneographZoom(nextZoom, options = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return setGeneographZoomWithDiagnosticsBody(nextZoom, options);
    return appPerf.geneoAction('zoom', () => setGeneographZoomWithDiagnosticsBody(nextZoom, options));
}

function setGeneographZoomWithDiagnosticsBody(nextZoom, options = {})
{
    const zoom = Math.max(3, Math.min(180, Math.round(nextZoom)));
    if (zoom === state.geneoZoom) return false;
    const center = options.center || (!options.anchor ? geneoCurrentViewportCenter() : null);
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    cancelGeneographViewportRestore({ releaseSuppression: true });
    if (geneoCanvasRuntime.edgeExpansionFrame) cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
    geneoCanvasRuntime.edgeExpansionFrame = null;
    geneoCanvasRuntime.zooming = true;
    geneoCanvasRuntime.suppressEdgeExpansion = true;
    const previousZoom = state.geneoZoom / 100;
    state.geneoZoom = zoom;
    return applyGeneographZoomToDom({ ...options, center, previousZoom });
}

function queueGeneographWheelZoom(event)
{
    event.preventDefault();
    const runtime = geneoCanvasRuntime;
    runtime.zoomDelta = (Number.isFinite(runtime.zoomDelta) ? runtime.zoomDelta : 0) + event.deltaY;
    runtime.zoomClientX = event.clientX;
    runtime.zoomClientY = event.clientY;
    runtime.zoomFrame ??= createSceneFrame(() =>
    {
        const delta = runtime.zoomDelta;
        runtime.zoomDelta = 0;
        if (!delta || state.activeModule !== 'Geneograph' || state.geneoView !== 'board'
            || geneoCanvasRuntime !== runtime) return;
        const { zoomClientX: clientX, zoomClientY: clientY } = runtime;
        // Wheel updates are aggregated only in Detailed mode, never one Basic row per frame.
        const apply = () =>
        {
            const anchorInfo = typeof geneoViewportAnchorAtClient === 'function'
                ? geneoViewportAnchorAtClient(clientX, clientY)
                : { anchor: geneoViewportPointAtClient(clientX, clientY) };
            return setGeneographZoomWithDiagnosticsBody(geneoNextZoom(delta < 0 ? 1 : -1),
                {
                    anchor: anchorInfo?.anchor || null,
                    anchorScreen: anchorInfo?.anchorScreen || null,
                    viewportSize: anchorInfo?.viewportSize || null,
                    clientX,
                    clientY,
                    fromWheel: true
                });
        };
        if (typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) apply();
        else appPerf.geneoGestureRun('zoom', runtime, () => state.activeModule === 'Geneograph'
            && state.geneoView === 'board' && geneoCanvasRuntime === runtime, apply, { idle: true });
    });
    runtime.zoomFrame.request();
}

function geneoContentCenter()
{
    const content = geneoContentBounds();
    return { x: (content.left + content.right) / 2, y: (content.top + content.bottom) / 2 };
}

function expandGeneographCanvasNearEdge(options = {})
{
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    const pointerBlocked = typeof geneoPointerState !== 'undefined'
        && Boolean(geneoPointerState && geneoPointerState.kind !== 'pan');
    if (
        geneoCanvasRuntime.suppressEdgeExpansion
        || geneoCanvasRuntime.zooming
        || pointerBlocked
    )
    {
        geneoCanvasRuntime.pendingEdgeExpansion = true;
        return false;
    }
    const runExpansion = (targetOverride = null) =>
    {
        if (
            geneoCanvasRuntime.suppressEdgeExpansion
          || geneoCanvasRuntime.zooming
          || (typeof geneoPointerState !== 'undefined' && Boolean(geneoPointerState && geneoPointerState.kind !== 'pan'))
        )
        {
            geneoCanvasRuntime.pendingEdgeExpansion = true;
            return false;
        }
        const wrap = main.querySelector('[data-geneo-canvas-wrap]');
        const bounds = geneoCanvasRuntime.bounds;
        if (!wrap || !bounds) return false;
        const center = geneoCurrentViewportCenter();
        const zoom = state.geneoZoom / 100;
        const expansion = geneoComputeEdgeExpansion(bounds, wrap, zoom, targetOverride || {});
        geneoCanvasRuntime.pendingEdgeExpansion = false;
        if (!expansion) return false;
        const activePan = typeof geneoPointerState !== 'undefined' && geneoPointerState?.kind === 'pan'
            ? geneoPointerState
            : null;
        return geneoApplyCanvasBounds(expansion, {
            wrap,
            zoom,
            center,
            panState: activePan,
            targetScrollLeft: targetOverride?.targetScrollLeft,
            targetScrollTop: targetOverride?.targetScrollTop,
            flushScene: true,
            captureViewport: !activePan
        });
    };
    if (options && options.immediate)
    {
        if (geneoCanvasRuntime.edgeExpansionFrame)
        {
            cancelAnimationFrame(geneoCanvasRuntime.edgeExpansionFrame);
            geneoCanvasRuntime.edgeExpansionFrame = null;
        }
        return runExpansion(options);
    }
    if (geneoCanvasRuntime.edgeExpansionFrame) return false;
    geneoCanvasRuntime.edgeExpansionFrame = requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.edgeExpansionFrame = null;
        runExpansion(null);
    });
    return false;
}

function geneoEnsurePanEdgeExpansion(panState, targetScrollLeft, targetScrollTop)
{
    if (!panState || panState.kind !== 'pan') return false;
    return expandGeneographCanvasNearEdge({
        immediate: true,
        targetScrollLeft,
        targetScrollTop
    });
}

function shrinkGeneographCanvasBounds()
{
    const runtime = geneoCanvasRuntime;
    if (!runtime || state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return false;
    if (runtime.suppressEdgeExpansion || runtime.zooming || runtime.pendingEdgeExpansion) return false;
    if (typeof geneoPointerState !== 'undefined' && geneoPointerState) return false;
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const bounds = runtime.bounds;
    const diagram = typeof selectedGeneographDiagram === 'function' ? selectedGeneographDiagram() : null;
    if (!wrap || !bounds || !diagram) return false;
    const zoom = state.geneoZoom / 100;
    const shrink = geneoComputeBoundsShrink(bounds, geneoContentBounds(diagram), wrap, zoom);
    if (!shrink) return false;
    return geneoApplyCanvasBounds(shrink, {
        wrap,
        zoom,
        flushScene: true,
        captureViewport: true
    });
}

function scheduleGeneographBoundsShrink(delayMs = typeof GENEO_BOUNDS_SHRINK_IDLE_MS === 'number' ? GENEO_BOUNDS_SHRINK_IDLE_MS : 220)
{
    const runtime = geneoCanvasRuntime;
    if (!runtime || state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return false;
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(runtime);
    if (runtime.suppressEdgeExpansion || runtime.zooming || runtime.pendingEdgeExpansion) return false;
    if (typeof geneoPointerState !== 'undefined' && geneoPointerState) return false;
    runtime.boundsShrinkTimer = setTimeout(() =>
    {
        runtime.boundsShrinkTimer = null;
        if (geneoCanvasRuntime === runtime) shrinkGeneographCanvasBounds();
    }, Math.max(0, Number(delayMs) || 0));
    return true;
}

function geneoSelectionFocusCenter(diagram = selectedGeneographDiagram())
{
    if (!diagram) return null;
    const extents = [];
    for (const id of geneoSelectedNodeIdSet())
    {
        const node = getGeneographNode(id);
        if (!node || !geneoNodeEffectiveVisible(node)) continue;
        extents.push({ x: node.x, y: node.y });
        extents.push({ x: node.x + node.width, y: node.y + node.height });
    }
    for (const id of geneoSelectedConnectionIdSet())
    {
        const connection = getGeneographConnection(id);
        if (!connection || !geneoConnectionEffectiveVisible(connection)) continue;
        geneoConnectionPoints(connection).forEach(point => extents.push(point));
    }
    if (!extents.length) return null;
    const xs = extents.map(point => point.x);
    const ys = extents.map(point => point.y);
    return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2
    };
}

function centerGeneographViewportOn(point)
{
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    if (geneoCanvasRuntime.activeZoomCamera) finishGeneographZoom(geneoCanvasRuntime);
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    let bounds = geneoCanvasRuntime.bounds;
    if (!wrap || !bounds) return false;
    if (typeof clearGeneographBoundsShrink === 'function') clearGeneographBoundsShrink(geneoCanvasRuntime);
    cancelGeneographViewportRestore({ releaseSuppression: true });
    const zoom = state.geneoZoom / 100;
    const clientWidth = wrap.clientWidth;
    const clientHeight = wrap.clientHeight;
    const desiredLeft = (point.x - bounds.left) * zoom - clientWidth / 2;
    const desiredTop = (point.y - bounds.top) * zoom - clientHeight / 2;
    if (desiredLeft < 0 || desiredTop < 0
        || desiredLeft + clientWidth > bounds.width * zoom
        || desiredTop + clientHeight > bounds.height * zoom)
    {
        const expansion = geneoComputeEdgeExpansion(
            bounds,
            { scrollLeft: desiredLeft, scrollTop: desiredTop, clientWidth, clientHeight },
            zoom,
            { targetScrollLeft: desiredLeft, targetScrollTop: desiredTop, edgeThreshold: 0 }
        );
        if (expansion)
        {
            geneoApplyCanvasBounds(expansion, {
                wrap,
                zoom,
                applyScroll: false,
                flushScene: false,
                captureViewport: false
            });
            bounds = geneoCanvasRuntime.bounds;
        }
    }
    restoreGeneographViewportCenter(point);
    captureGeneographViewport();
    geneoCanvasRuntime.sceneVisibility?.frame?.flush();
    shrinkGeneographCanvasBounds();
    return true;
}

function geneoCanvasPointForNode(node, port = 'bottom')
{
    if (!node) return { x: 0, y: 0 };
    if (port === 'top') return { x: node.x + node.width / 2, y: node.y };
    if (port === 'left') return { x: node.x, y: node.y + node.height / 2 };
    if (port === 'right') return { x: node.x + node.width, y: node.y + node.height / 2 };
    return { x: node.x + node.width / 2, y: node.y + node.height };
}

function geneoPartnerConnectionForFamily(familyId)
{
    return selectedGeneographDiagram()?.connections.find(connection =>
        connection.kind === 'family-partner'
        && connection.familyId === familyId
        && connection.source?.nodeId
        && connection.target?.nodeId
    ) || null;
}

function geneoPolylineMidpoint(points)
{
    const segments = (Array.isArray(points) ? points : []).slice(0, -1).map((start, index) =>
    {
        const end = points[index + 1];
        return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y) };
    }).filter(segment => segment.length > 0);
    const totalLength = segments.reduce((sum, segment) => sum + segment.length, 0);
    if (!segments.length || !totalLength) return null;
    let remaining = totalLength / 2;
    for (const segment of segments)
    {
        if (remaining <= segment.length)
        {
            const progress = remaining / segment.length;
            return {
                x: segment.start.x + (segment.end.x - segment.start.x) * progress,
                y: segment.start.y + (segment.end.y - segment.start.y) * progress
            };
        }
        remaining -= segment.length;
    }
    return { ...segments.at(-1).end };
}

function geneoFamilyJunction(familyId)
{
    const family = getGeneographFamily(familyId);
    const nodes = (family?.partnerIds || []).map(personId => selectedGeneographDiagram().nodes.find(node => node.type === 'person' && node.personId === personId)).filter(Boolean);
    if (!nodes.length) return { x: 0, y: 0 };
    if (nodes.length === 1) return geneoCanvasPointForNode(nodes[0], 'bottom');
    const partnerConnection = geneoPartnerConnectionForFamily(familyId);
    const partnerPoints = partnerConnection ? geneoConnectionPoints(partnerConnection) : null;
    if (partnerPoints?.length > 1)
    {
        const radius = geneoEffectiveConnectionStyle(partnerConnection).cornerRadius;
        const segments = partnerPoints.slice(0, -1).map((rawStart, index) =>
        {
            const rawEnd = partnerPoints[index + 1];
            const length = Math.hypot(rawEnd.x - rawStart.x, rawEnd.y - rawStart.y);
            if (length < 1) return null;
            const startCut = geneoConnectionCornerCut(partnerPoints, index, radius) / length;
            const endCut = geneoConnectionCornerCut(partnerPoints, index + 1, radius) / length;
            const coordinate = value => radius ? Number(value.toFixed(2)) : Math.round(value);
            const start = { x: coordinate(rawStart.x + (rawEnd.x - rawStart.x) * startCut),
                y: coordinate(rawStart.y + (rawEnd.y - rawStart.y) * startCut) };
            const end = { x: coordinate(rawEnd.x - (rawEnd.x - rawStart.x) * endCut),
                y: coordinate(rawEnd.y - (rawEnd.y - rawStart.y) * endCut) };
            return { start, end, length: Math.hypot(end.x - start.x, end.y - start.y),
                horizontal: Math.abs(start.y - end.y) < .001 };
        }).filter(segment => segment?.length > 1);
        segments.sort((a, b) => Number(b.horizontal) - Number(a.horizontal) || b.length - a.length);
        const segment = segments[0];
        if (segment)
        {
            const midpoint = { x: (segment.start.x + segment.end.x) / 2,
                y: (segment.start.y + segment.end.y) / 2 };
            if (!selectedGeneographDiagram()?.canvas.snapToGrid) return midpoint;
            const clamp = (value, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), value));
            if (segment.horizontal)
                return { x: clamp(snapGeneographCoordinate(midpoint.x), segment.start.x, segment.end.x), y: segment.start.y };
            if (Math.abs(segment.start.x - segment.end.x) < .001)
                return { x: segment.start.x, y: clamp(snapGeneographCoordinate(midpoint.y), segment.start.y, segment.end.y) };
            return midpoint;
        }
    }
    const first = geneoCanvasPointForNode(nodes[0], nodes[0].x < nodes[1].x ? 'right' : 'left');
    const second = geneoCanvasPointForNode(nodes[1], nodes[0].x < nodes[1].x ? 'left' : 'right');
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

function geneoConnectionPoint(reference)
{
    if (reference?.familyId) return geneoFamilyJunction(reference.familyId);
    return geneoCanvasPointForNode(getGeneographNode(reference?.nodeId), reference?.port);
}

function geneoAutomaticObstacleRects(diagram, excludedNodeIds)
{
    const rects = [];
    for (const node of diagram?.nodes || [])
    {
        if (!node || node.visible === false || node.type === 'panel' || excludedNodeIds?.has(node.id)) continue;
        if (!Number.isFinite(node.x) || !Number.isFinite(node.y)
            || !Number.isFinite(node.width) || !Number.isFinite(node.height)) continue;
        rects.push({
            id: node.id,
            left: node.x,
            top: node.y,
            right: node.x + node.width,
            bottom: node.y + node.height
        });
    }
    return rects;
}

function geneoAxisSegmentHitsRect(a, b, rect)
{
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    if (maxX <= rect.left + 1 || minX >= rect.right - 1
        || maxY <= rect.top + 1 || minY >= rect.bottom - 1) return false;
    if (Math.abs(a.x - b.x) < 1 || Math.abs(a.y - b.y) < 1) return true;
    const inset = { left: rect.left + 1, top: rect.top + 1, right: rect.right - 1, bottom: rect.bottom - 1 };
    const corners = [
        { x: inset.left, y: inset.top }, { x: inset.right, y: inset.top },
        { x: inset.right, y: inset.bottom }, { x: inset.left, y: inset.bottom }
    ];
    return geneoPointInsideRect(a, inset) || geneoPointInsideRect(b, inset)
        || corners.some((corner, idx) => geneoSegmentsIntersect(a, b, corner, corners[(idx + 1) % 4]));
}

function geneoPolylineHitsObstacles(points, obstacles)
{
    if (!obstacles?.length || !Array.isArray(points) || points.length < 2) return [];
    const hit = [];
    for (const rect of obstacles)
    {
        for (let i = 0; i < points.length - 1; i++)
        {
            if (geneoAxisSegmentHitsRect(points[i], points[i + 1], rect))
            {
                hit.push(rect);
                break;
            }
        }
    }
    return hit;
}

function geneoDetourHorizontalPartnerRoute(start, end, sourcePort, targetPort, obstacles, snap)
{
    const stub = 20;
    const stubA = sourcePort === 'left' ? start.x - stub : sourcePort === 'right' ? start.x + stub : start.x;
    const stubB = targetPort === 'left' ? end.x - stub : targetPort === 'right' ? end.x + stub : end.x;
    const directStub = [start, { x: stubA, y: start.y }, { x: stubB, y: end.y }, end];
    const minY = Math.min(start.y, end.y) - 60;
    const maxY = Math.max(start.y, end.y) + 60;
    const minX = Math.min(stubA, stubB);
    const maxX = Math.max(stubA, stubB);
    const spanBlockers = obstacles.filter(r => r.right > minX && r.left < maxX && r.bottom > minY && r.top < maxY);
    const refBlockers = spanBlockers.length ? spanBlockers : geneoPolylineHitsObstacles(directStub, obstacles);
    if (!refBlockers.length) return null;

    const minTop = Math.min(...refBlockers.map(r => r.top));
    const maxBottom = Math.max(...refBlockers.map(r => r.bottom));
    const clear = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
    const midY = (start.y + end.y) / 2;
    const lanes = [];
    for (let step = 0; step < 6; step++)
    {
        const offset = step * 40;
        const above = snap ? snapGeneographCoordinate(minTop - clear - offset) : Math.round(minTop - clear - offset);
        const below = snap ? snapGeneographCoordinate(maxBottom + clear + offset) : Math.round(maxBottom + clear + offset);
        lanes.push(above, below);
    }
    lanes.sort((a, b) => Math.abs(a - midY) - Math.abs(b - midY));
    for (const laneY of lanes)
    {
        const candidate = [
            start,
            { x: stubA, y: start.y },
            { x: stubA, y: laneY },
            { x: stubB, y: laneY },
            { x: stubB, y: end.y },
            end
        ];
        if (!geneoPolylineHitsObstacles(candidate, obstacles).length) return candidate;
    }
    return null;
}

function geneoFamilyChildBusGroups(diagram = selectedGeneographDiagram())
{
    const candidates = new Map();
    for (const connection of diagram?.connections || [])
    {
        if (connection.kind !== 'family-child' || !connection.familyId
            || connection.route?.mode === 'manual' || connection.target?.port !== 'top'
            || !geneoConnectionEffectiveVisible(connection)) continue;
        const source = connection.source || {};
        const sourceKey = source.familyId ? `family:${source.familyId}` : `node:${source.nodeId}`;
        const style = geneoEffectiveConnectionStyle(connection, diagram);
        const styleKey = JSON.stringify([style.line?.color, style.line?.opacity,
            style.line?.enabled, style.width, style.pattern, style.cornerRadius]);
        const key = JSON.stringify([connection.familyId, sourceKey, source.port, styleKey]);
        if (!candidates.has(key)) candidates.set(key, []);
        candidates.get(key).push(connection);
    }
    const buses = [];
    const byConnection = new Map();
    for (const group of candidates.values())
    {
        if (group.length < 2) continue;
        const start = geneoConnectionPoint(group[0].source);
        const ends = new Map(group.map(connection =>
            [connection.id, geneoConnectionPoint(connection.target)]));
        const sourceNodes = typeof geneoConnectionReferenceNodes === 'function'
            ? geneoConnectionReferenceNodes(group[0].source)
            : [];
        const parentBottom = Math.max(start.y, ...sourceNodes.map(node => node.y + node.height));
        const lowerBound = parentBottom + GENEO_GRID_SIZE;
        const upperBound = Math.min(...[...ends.values()].map(point => point.y)) - GENEO_GRID_SIZE;
        if (lowerBound > upperBound) continue;
        const savedRailY = group.find(connection => Number.isFinite(connection.route?.railY))?.route.railY;
        let railY = Math.max(lowerBound, Math.min(upperBound,
            savedRailY ?? (lowerBound + upperBound) / 2));
        if (diagram.canvas.snapToGrid)
        {
            const firstGridY = Math.ceil(lowerBound / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
            const lastGridY = Math.floor(upperBound / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
            if (firstGridY > lastGridY) continue;
            railY = Math.max(firstGridY, Math.min(lastGridY, snapGeneographCoordinate(railY)));
        }
        const childXs = [...ends.values()].map(point => point.x);
        const minX = Math.min(start.x, ...childXs);
        const maxX = Math.max(start.x, ...childXs);
        if (!Number.isFinite(savedRailY))
        {
            const excluded = new Set(sourceNodes.map(node => node.id));
            const obstacles = geneoAutomaticObstacleRects(diagram, excluded);
            const busClear = candY =>
            {
                const trunk = [start, { x: start.x, y: candY }];
                const rail = [{ x: minX, y: candY }, { x: maxX, y: candY }];
                if (geneoPolylineHitsObstacles(trunk, obstacles).length
                    || geneoPolylineHitsObstacles(rail, obstacles).length) return false;
                return group.every(connection =>
                {
                    const end = ends.get(connection.id);
                    const branch = { x: end.x, y: candY };
                    return !obstacles.some(rect => rect.id !== connection.target?.nodeId
                        && geneoAxisSegmentHitsRect(branch, end, rect));
                });
            };
            if (!busClear(railY))
            {
                // Feasibility changes only at obstacle boundaries. Try the
                // nearest legal rail candidates, rather than scan the world.
                const snap = Boolean(diagram.canvas.snapToGrid);
                const floor = y => snap ? Math.floor(y / GENEO_GRID_SIZE) * GENEO_GRID_SIZE : Math.floor(y);
                const ceil = y => snap ? Math.ceil(y / GENEO_GRID_SIZE) * GENEO_GRID_SIZE : Math.ceil(y);
                const lanes = new Set([ceil(lowerBound), floor(upperBound)]);
                for (const rect of obstacles)
                {
                    lanes.add(floor(rect.top));
                    lanes.add(ceil(rect.bottom));
                }
                const clearRail = [...lanes].filter(y => y >= lowerBound && y <= upperBound)
                    .sort((a, b) => Math.abs(a - railY) - Math.abs(b - railY) || a - b).find(busClear);
                // No viable shared bus: let the individual automatic routes
                // use their normal obstacle-aware detours instead.
                if (clearRail === undefined) continue;
                railY = clearRail;
            }
        }
        const bus = {
            connectionIds: group.map(connection => connection.id),
            start, ends, railY, lowerBound, upperBound,
            minX,
            maxX,
            style: geneoEffectiveConnectionStyle(group[0], diagram)
        };
        buses.push(bus);
        bus.connectionIds.forEach(id => byConnection.set(id, bus));
    }
    return { buses, byConnection };
}

function geneoConnectionPoints(connection, busByConnection = null)
{
    const start = geneoConnectionPoint(connection.source);
    const end = geneoConnectionPoint(connection.target);
    if (connection.route?.mode === 'manual' && connection.route.waypoints?.length) return [start, ...connection.route.waypoints, end];
    let defaultPoints;
    if (connection.kind === 'family-child')
    {
        const bus = (busByConnection || geneoFamilyChildBusGroups().byConnection).get(connection.id);
        // A shared bus owns its published route, including an authored rail.
        // Never report a separate detour while the renderer draws that bus.
        if (bus) return [start, { x: start.x, y: bus.railY }, { x: end.x, y: bus.railY }, end];
    }
    if (!defaultPoints && connection.kind === 'family-sibling' && connection.source?.port === 'top' && connection.target?.port === 'top')
    {
        const routeY = snapGeneographCoordinate(Math.min(start.y, end.y) - GENEO_TOP_ROUTE_CLEARANCE);
        defaultPoints = [start, { x: start.x, y: routeY }, { x: end.x, y: routeY }, end];
    }
    const vertical = ['top', 'bottom'].includes(connection.source?.port) || Boolean(connection.source?.familyId);
    if (!defaultPoints)
    {
        if (Math.abs(start.x - end.x) < 4 || Math.abs(start.y - end.y) < 4)
        {
            defaultPoints = [start, end];
        }
        else if (vertical)
        {
            const midY = Math.round((start.y + end.y) / 2);
            defaultPoints = [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
        }
        else
        {
            const midX = Math.round((start.x + end.x) / 2);
            defaultPoints = [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end];
        }
    }

    if (!['family-partner', 'family-child', 'family-sibling'].includes(connection.kind)) return defaultPoints;
    const diagram = typeof selectedGeneographDiagram === 'function' ? selectedGeneographDiagram() : null;
    if (!diagram?.nodes?.length) return defaultPoints;
    const excluded = new Set();
    if (typeof geneoConnectionReferenceNodes === 'function')
    {
        geneoConnectionReferenceNodes(connection.source).forEach(node => excluded.add(node.id));
        geneoConnectionReferenceNodes(connection.target).forEach(node => excluded.add(node.id));
    }
    const obstacles = geneoAutomaticObstacleRects(diagram, excluded);
    const hits = geneoPolylineHitsObstacles(defaultPoints, obstacles);
    if (!hits.length) return defaultPoints;

    const snap = Boolean(diagram.canvas?.snapToGrid);
    if (connection.kind === 'family-partner')
    {
        const horizontal = !vertical || Math.abs(start.x - end.x) >= Math.abs(start.y - end.y);
        if (horizontal)
        {
            const detoured = geneoDetourHorizontalPartnerRoute(
                start, end, connection.source?.port, connection.target?.port, obstacles, snap
            );
            if (detoured) return detoured;
        }
        else
        {
            const clearX = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
            const minLeft = Math.min(...hits.map(r => r.left));
            const maxRight = Math.max(...hits.map(r => r.right));
            const midX = (start.x + end.x) / 2;
            const lanes = [minLeft - clearX, maxRight + clearX].sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
            for (const laneX of lanes)
            {
                const cand = [start, { x: laneX, y: start.y }, { x: laneX, y: end.y }, end];
                if (!geneoPolylineHitsObstacles(cand, obstacles).length) return cand;
            }
        }
        return defaultPoints;
    }

    if (connection.kind === 'family-sibling' && connection.source?.port === 'top' && connection.target?.port === 'top')
    {
        const clear = typeof GENEO_TOP_ROUTE_CLEARANCE === 'number' ? GENEO_TOP_ROUTE_CLEARANCE : 28;
        let candY = snapGeneographCoordinate(Math.min(...hits.map(r => r.top)) - clear);
        for (let step = 0; step < 8; step++)
        {
            const cand = [start, { x: start.x, y: candY }, { x: end.x, y: candY }, end];
            if (!geneoPolylineHitsObstacles(cand, obstacles).length) return cand;
            candY -= 40;
        }
        return defaultPoints;
    }

    if (connection.kind === 'family-child' && end.y > start.y + 40)
    {
        const minY = start.y + GENEO_GRID_SIZE;
        const maxY = end.y - GENEO_GRID_SIZE;
        const midY = snap ? snapGeneographCoordinate((start.y + end.y) / 2) : Math.round((start.y + end.y) / 2);
        for (let offset = GENEO_GRID_SIZE; midY - offset >= minY || midY + offset <= maxY; offset += GENEO_GRID_SIZE)
        {
            for (const candY of [midY - offset, midY + offset])
            {
                if (candY < minY || candY > maxY) continue;
                const cand = [start, { x: start.x, y: candY }, { x: end.x, y: candY }, end];
                if (!geneoPolylineHitsObstacles(cand, obstacles).length) return cand;
            }
        }
        const topGapY = Math.min(maxY, start.y + GENEO_GRID_SIZE);
        const botGapY = Math.max(minY, end.y - GENEO_GRID_SIZE);
        const minLeft = Math.min(...hits.map(r => r.left));
        const maxRight = Math.max(...hits.map(r => r.right));
        const midX = (start.x + end.x) / 2;
        const xLanes = [];
        for (let step = 0; step < 6; step++)
        {
            xLanes.push(minLeft - 24 - step * 40, maxRight + 24 + step * 40);
        }
        xLanes.sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
        for (const laneX of xLanes)
        {
            const cand = [
                start,
                { x: start.x, y: topGapY },
                { x: laneX, y: topGapY },
                { x: laneX, y: botGapY },
                { x: end.x, y: botGapY },
                end
            ];
            if (!geneoPolylineHitsObstacles(cand, obstacles).length) return cand;
        }
    }

    return defaultPoints;
}

function geneoPolylinePath(points)
{
    return points.map((point, index) => `${index ? 'L' : 'M'} ${Math.round(point.x)} ${Math.round(point.y)}`).join(' ');
}

function geneoConnectionCornerCut(points, index, radius)
{
    if (!radius || index <= 0 || index >= points.length - 1) return 0;
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];
    const incoming = { x: previous.x - current.x, y: previous.y - current.y };
    const outgoing = { x: next.x - current.x, y: next.y - current.y };
    const incomingLength = Math.hypot(incoming.x, incoming.y);
    const outgoingLength = Math.hypot(outgoing.x, outgoing.y);
    if (!incomingLength || !outgoingLength
        || Math.abs(incoming.x * outgoing.y - incoming.y * outgoing.x)
            < incomingLength * outgoingLength * .001) return 0;
    return Math.min(radius, incomingLength / 2, outgoingLength / 2);
}

function geneoRoundedPolylinePath(points, radius = 0)
{
    if (!radius || points.length < 3) return geneoPolylinePath(points);
    const coordinate = value => Number(value.toFixed(2));
    const commands = [`M ${coordinate(points[0].x)} ${coordinate(points[0].y)}`];
    for (let index = 1; index < points.length - 1; index++)
    {
        const current = points[index];
        const cut = geneoConnectionCornerCut(points, index, radius);
        if (!cut)
        {
            commands.push(`L ${coordinate(current.x)} ${coordinate(current.y)}`);
            continue;
        }
        const previous = points[index - 1];
        const next = points[index + 1];
        const incomingLength = Math.hypot(previous.x - current.x, previous.y - current.y);
        const outgoingLength = Math.hypot(next.x - current.x, next.y - current.y);
        const before = {
            x: current.x + (previous.x - current.x) * cut / incomingLength,
            y: current.y + (previous.y - current.y) * cut / incomingLength
        };
        const after = {
            x: current.x + (next.x - current.x) * cut / outgoingLength,
            y: current.y + (next.y - current.y) * cut / outgoingLength
        };
        commands.push(`L ${coordinate(before.x)} ${coordinate(before.y)}`,
            `Q ${coordinate(current.x)} ${coordinate(current.y)} ${coordinate(after.x)} ${coordinate(after.y)}`);
    }
    const end = points.at(-1);
    commands.push(`L ${coordinate(end.x)} ${coordinate(end.y)}`);
    return commands.join(' ');
}

function geneoProjectedPointOnSegment(point, start, end)
{
    const horizontal = Math.abs(start.y - end.y) <= Math.abs(start.x - end.x);
    if (horizontal)
    {
        return {
            x: Math.max(Math.min(start.x, end.x), Math.min(Math.max(start.x, end.x), point.x)),
            y: start.y
        };
    }

    return {
        x: start.x,
        y: Math.max(Math.min(start.y, end.y), Math.min(Math.max(start.y, end.y), point.y))
    };
}

function geneoPointInsideRect(point, rect)
{
    return point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
}

function geneoSegmentOrientation(first, second, third)
{
    const value = (second.y - first.y) * (third.x - second.x) - (second.x - first.x) * (third.y - second.y);
    return Math.abs(value) < .001 ? 0 : value > 0 ? 1 : 2;
}

function geneoPointOnSegment(first, point, second)
{
    return point.x <= Math.max(first.x, second.x) + .001 && point.x >= Math.min(first.x, second.x) - .001
        && point.y <= Math.max(first.y, second.y) + .001 && point.y >= Math.min(first.y, second.y) - .001;
}

function geneoSegmentsIntersect(firstStart, firstEnd, secondStart, secondEnd)
{
    const firstA = geneoSegmentOrientation(firstStart, firstEnd, secondStart);
    const firstB = geneoSegmentOrientation(firstStart, firstEnd, secondEnd);
    const secondA = geneoSegmentOrientation(secondStart, secondEnd, firstStart);
    const secondB = geneoSegmentOrientation(secondStart, secondEnd, firstEnd);
    if (firstA !== firstB && secondA !== secondB) return true;
    if (firstA === 0 && geneoPointOnSegment(firstStart, secondStart, firstEnd)) return true;
    if (firstB === 0 && geneoPointOnSegment(firstStart, secondEnd, firstEnd)) return true;
    if (secondA === 0 && geneoPointOnSegment(secondStart, firstStart, secondEnd)) return true;
    return secondB === 0 && geneoPointOnSegment(secondStart, firstEnd, secondEnd);
}

function geneoConnectionIntersectsRect(connection, rect, busByConnection)
{
    if (!geneoConnectionEffectiveVisible(connection)) return false;
    const corners = [
        { x: rect.left, y: rect.top }, { x: rect.right, y: rect.top },
        { x: rect.right, y: rect.bottom }, { x: rect.left, y: rect.bottom }
    ];
    const edges = corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]]);
    const points = geneoConnectionPoints(connection, busByConnection);
    return points.slice(0, -1).some((start, index) =>
    {
        const end = points[index + 1];
        return geneoPointInsideRect(start, rect) || geneoPointInsideRect(end, rect)
          || edges.some(([edgeStart, edgeEnd]) => geneoSegmentsIntersect(start, end, edgeStart, edgeEnd));
    });
}

function geneoConnectionsIntersectingRect(diagram, rect, candidates = null)
{
    let busByConnection;
    return diagram.connections.filter(connection =>
    {
        if (candidates && !candidates.has(connection.id)) return false;
        if (connection.kind === 'family-child' && !(connection.route?.mode === 'manual' && connection.route.waypoints?.length))
            busByConnection ??= geneoFamilyChildBusGroups(diagram).byConnection;
        return geneoConnectionIntersectsRect(connection, rect, busByConnection);
    }).map(connection => connection.id);
}

function geneoDrawingWorldPoints(node)
{
    if (node?.type !== 'drawing') return [];
    return normalizeGeneographDrawingPoints(node.points).map(point => ({
        x: node.x + point.x * node.width,
        y: node.y + point.y * node.height
    }));
}

function geneoDrawingIntersectsRect(node, rect)
{
    const points = geneoDrawingWorldPoints(node);
    if (points.length < 2) return false;
    const corners = [
        { x: rect.left, y: rect.top },
        { x: rect.right, y: rect.top },
        { x: rect.right, y: rect.bottom },
        { x: rect.left, y: rect.bottom }
    ];
    const edges = corners.map((corner, index) => [corner, corners[(index + 1) % corners.length]]);
    return points.slice(0, -1).some((start, index) =>
    {
        const end = points[index + 1];
        return geneoPointInsideRect(start, rect)
          || geneoPointInsideRect(end, rect)
          || edges.some(([edgeStart, edgeEnd]) => geneoSegmentsIntersect(start, end, edgeStart, edgeEnd));
    });
}

function insertGeneographWaypoint(connectionId, point, requestedSegmentIndex = null)
{
    const connection = getGeneographConnection(connectionId);
    if (!connection || !point) return false;
    const points = geneoConnectionPoints(connection);
    if (points.length < 2) return false;
    let segmentIndex = Number.isInteger(requestedSegmentIndex) ? requestedSegmentIndex : 0;
    let insertionPoint = null;
    let bestDistance = Infinity;
    points.slice(0, -1).forEach((start, index) =>
    {
        if (Number.isInteger(requestedSegmentIndex) && index !== requestedSegmentIndex) return;
        const projected = geneoProjectedPointOnSegment(point, start, points[index + 1]);
        const distance = Math.hypot(projected.x - point.x, projected.y - point.y);
        if (distance < bestDistance)
        {
            bestDistance = distance;
            segmentIndex = index;
            insertionPoint = projected;
        }
    });
    if (!insertionPoint || points.some(existing => Math.hypot(existing.x - insertionPoint.x, existing.y - insertionPoint.y) < 3)) return false;
    insertionPoint = snapGeneographPoint(insertionPoint);
    if (points.some(existing => Math.hypot(existing.x - insertionPoint.x, existing.y - insertionPoint.y) < 3)) return false;
    const waypoints = connection.route?.mode === 'manual'
        ? connection.route.waypoints.map(existing => ({ ...existing }))
        : points.slice(1, -1).map(existing => snapGeneographPoint(existing));
    const insertAt = Math.max(0, Math.min(segmentIndex, waypoints.length));
    geneoPushHistory();
    waypoints.splice(insertAt, 0, insertionPoint);
    connection.route = { mode: 'manual', waypoints };
    touchGeneographBoard();
    selectGeneographConnection(connection.id, insertAt);
    renderGeneographEditorPreserveScroll();
    return true;
}

function geneoConnectionPreviewPoints(reference, end)
{
    const start = geneoConnectionPoint(reference);
    if (!end) return [start, start];
    if (Math.abs(start.x - end.x) < 4 || Math.abs(start.y - end.y) < 4) return [start, end];
    const vertical = ['top', 'bottom'].includes(reference?.port) || reference?.familyId;
    if (vertical) return [start, { x: start.x, y: end.y }, end];
    return [start, { x: end.x, y: start.y }, end];
}

