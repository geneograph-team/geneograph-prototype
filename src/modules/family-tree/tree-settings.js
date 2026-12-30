// Tree Settings dialog: staged Visibility, Coloring and Palette choices for the
// current project's Tree view. The settings shapes live in core/state-tree-core.js.

function treeSettingsText(key, options = undefined)
{
    return i18nT(`tree:settings.${key}`, options);
}

function treeSettingsPersonPreview(person, fallback = '')
{
    return sharedFilterPersonIdentity(person,
        person ? treeSettingsPersonName(person) : fallback || treeSettingsText('unknownPerson'));
}

// A search result: the photo or initials, the name and the years, as in the People Relatives filter.
function treeSettingsPersonOption({ person, label })
{
    if (!person) return escapeHtml(label);
    return sharedFilterPersonIdentity(person, treeSettingsPersonName(person), personLifeDates(person, true));
}

function treePaletteRowsMarkup(palette, preset, origins, originIds, peopleById)
{
    const row = (key, label, path = '', originId = '') =>
    {
        const slot = Number(key);
        const isBranch = Number.isInteger(slot) && slot >= 1 && slot <= 16;
        const enabled = isBranch && slot <= preset;
        const origin = peopleById.get(originId);
        const roles = Array.from(path, role => treeSettingsText(role === 'F' ? 'father' : 'mother')).join(' › ');
        const originName = origin ? treeSettingsPersonName(origin) : treeSettingsText('vacantOrigin');
        const status = enabled ? treeSettingsText('includedInCount') : treeSettingsText('notIncludedInCount');
        const cells = ['light', 'dark'].map(theme =>
        {
            const colorLabel = escapeHtml(label + ' · ' + treeSettingsText(theme));
            const resetLabel = escapeHtml(treeSettingsText('resetColor') + ' · ' + label + ' · ' + treeSettingsText(theme));
            return `<div class="tree-palette-theme-cell">
                <button class="geneo-paint-swatch tree-palette-color" id="tree-palette-${theme}-${key}" type="button" data-tree-palette-color="${key}" data-tree-palette-theme="${theme}" data-tree-palette-label="${colorLabel}" data-color-value="${palette[theme][key]}" style="--geneo-paint-rendered:${palette[theme][key]}" aria-label="${colorLabel}" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true"></span></button>
                <button class="tree-palette-reset" type="button" data-tree-palette-reset="${key}" data-tree-palette-theme="${theme}" title="${resetLabel}" aria-label="${resetLabel}">${icon.undo}</button>
            </div>`;
        }).join('');
        return `<div class="tree-palette-row ${isBranch ? 'tree-palette-branch-row' : 'tree-palette-category-row'}">
            <div class="tree-palette-identity">
                ${isBranch ? `<span class="tree-palette-slot-status ${enabled ? '' : 'inactive'}" role="img" aria-label="${escapeHtml(status)}" title="${escapeHtml(status)}">${enabled ? icon.eye : icon.eyeOff}</span>` : ''}
                <div class="tree-palette-label">
                    <strong>${escapeHtml(label)}</strong>
                    ${isBranch ? `<small>${escapeHtml(roles)} · <span>${escapeHtml(originName)}</span></small>` : ''}
                </div>
            </div>
            ${cells}
        </div>`;
    };
    const hint = treeSettingsText('eyeHint');
    return `<div class="tree-palette-column-headings"><span></span><span>${escapeHtml(treeSettingsText('light'))}</span><span>${escapeHtml(treeSettingsText('dark'))}</span></div>
        <h4>${escapeHtml(treeSettingsText('categoryColors'))}</h4>`
        + [['male', 'settings.male'], ['female', 'settings.female'], ['unknown', 'settings.unknownGender'], ['neutral', 'branch.neutral'], ['descendants', 'branch.referenceDescendants']]
            .map(([key, labelKey]) => row(key, i18nT('tree:' + labelKey))).join('')
        + `<h4 class="tree-palette-branch-heading">${escapeHtml(treeSettingsText('branchColors'))}<span class="tree-palette-info-wrap"><span class="tree-palette-info" tabindex="0" aria-describedby="treePaletteEyeHint" aria-label="${escapeHtml(treeSettingsText('branchColors'))}">${icon.info}</span><span class="tree-palette-tooltip" id="treePaletteEyeHint" role="tooltip">${escapeHtml(hint)}</span></span></h4>`
        + origins.map((path, index) => row(String(index + 1), i18nT('tree:branch.slot', { slot: index + 1 }), path, originIds[index])).join('');
}

function treeSettingsPersonName(person)
{
    return peopleDisplayPersonName(person);
}

function openTreeSettingsModal()
{
    const projectId = currentFamilyTreeProjectId();
    const view = treeProjectViewState(projectId);
    const project = sampleData.projects.find(item => item.id === projectId);
    if (!project) return;
    let defaultPersonId = treeDefaultPersonId(projectId);
    const draft = treeDisplaySettings(projectId, view);
    const colors = draft.colors;
    let reference = colors.reference;
    let paletteGraph = null, palettePeople = null, referenceOptions = null;
    const personOptions = () => referenceOptions ||= getPeople(projectId).filter(person => !person.deleted).map(person =>
    {
        const fullName = formatPersonFullName(person);
        return { value: person.id, label: fullName || unknownPersonName(person), person,
            recordKind: 'person', records: [person] };
    });
    const personField = (key, label, helpText = '') => ({
        key, label, helpText, control: 'combobox', layout: 'full', searchOnly: true, personSearch: true,
        placeholder: treeSettingsText('searchPeople'), defaultValue: '',
        getOptions: personOptions,
        renderOptionIdentity: treeSettingsPersonOption,
        renderSelectedIdentity: (id, label) => treeSettingsPersonPreview(getPerson(id), label)
    });
    const defaultPicker = { schema: [personField('defaultPerson', treeSettingsText('defaultPerson'))],
        values: { defaultPerson: defaultPersonId }, prefix: 'tree-default-person' };
    const referencePicker = { schema: [personField('reference', treeSettingsText('referencePerson'),
        treeSettingsText('referencePersonHelp'))],
        values: { reference }, prefix: 'tree-branch-person' };
    const option = (value, selected, label = value) =>
        `<option value="${value}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    const select = (id, options) => `<span class="common-select-shell"><select class="common-select" id="${id}">${options}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>`;
    const channel = (key, allowGender) => `<div class="field">
        <label for="tree-color-${key}">${escapeHtml(treeSettingsText(key))}</label>
        ${select('tree-color-' + key, option('neutral', colors[key], i18nT('tree:branch.neutral'))
            + (allowGender ? option('gender', colors[key], treeSettingsText('gender')) : '') + option('branch', colors[key], treeSettingsText('branch')))}
    </div>`;
    const sections = ['visibility', 'coloring', 'palette'];
    const sectionIcons = { visibility: icon.eye, coloring: icon.tree, palette: icon.palette };

    openModal(`<div class="modal tree-settings-modal" role="dialog" aria-modal="true" aria-labelledby="treeSettingsTitle">
        <div class="modal-header">
          <div><h2 id="treeSettingsTitle">${escapeHtml(treeSettingsText('title'))}</h2>
            <p>${escapeHtml(treeSettingsText('intro'))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="treeSettingsForm">
          <div class="modal-body tree-settings-body global-settings-layout">
            <nav class="global-settings-nav tree-settings-nav" aria-label="${escapeHtml(treeSettingsText('sections'))}">
              ${settingsNavToggleMarkup(sectionIcons.visibility, treeSettingsText('visibility'))}
              ${sections.map((key, index) => `<button class="global-settings-nav-button ${index === 0 ? 'active' : ''}" type="button" data-tree-settings-section="${key}" ${index === 0 ? 'aria-current="true" data-modal-initial-focus' : ''} aria-controls="tree-settings-${key}"><span class="global-settings-nav-icon" aria-hidden="true">${sectionIcons[key]}</span><span class="global-settings-nav-label">${escapeHtml(treeSettingsText(key))}</span></button>`).join('')}
            </nav>
            <div class="global-settings-panel tree-settings-panel">
              <section id="tree-settings-visibility" data-tree-settings-panel="visibility" aria-label="${escapeHtml(treeSettingsText('visibility'))}">
                <h3>${escapeHtml(treeSettingsText('defaultPerson'))}</h3>
                <div class="tree-branch-reference tree-settings-default">
                  ${renderSharedFilterFields(defaultPicker)}
                  <p class="tree-settings-help">${escapeHtml(treeSettingsText('defaultPersonHelp'))}</p>
                </div>
                <h3>${escapeHtml(treeSettingsText('visibleGenerations'))}</h3>
                <div class="tree-settings-control-grid tree-settings-generation-grid">
                  <div class="field">
                    <label for="treeAncestorGenerations">${escapeHtml(treeSettingsText('ancestorGenerations'))}</label>
                    <input id="treeAncestorGenerations" type="number" min="${TREE_ANCESTOR_GENERATION_MIN}" max="${TREE_ANCESTOR_GENERATION_MAX}" step="1" value="${draft.ancestorGenerations}">
                    <span class="field-help">${escapeHtml(treeSettingsText('generationRange', { min: TREE_ANCESTOR_GENERATION_MIN, max: TREE_ANCESTOR_GENERATION_MAX }))}</span>
                  </div>
                  <div class="field">
                    <label for="treeDescendantGenerations">${escapeHtml(treeSettingsText('descendantGenerations'))}</label>
                    <input id="treeDescendantGenerations" type="number" min="${TREE_DESCENDANT_GENERATION_MIN}" max="${TREE_DESCENDANT_GENERATION_MAX}" step="1" value="${draft.descendantGenerations}">
                    <span class="field-help">${escapeHtml(treeSettingsText('generationRange', { min: TREE_DESCENDANT_GENERATION_MIN, max: TREE_DESCENDANT_GENERATION_MAX }))}</span>
                  </div>
                </div>
                <label class="tree-settings-check">
                  <input id="treePreferAdoptiveParents" type="checkbox" ${draft.preferAdoptiveParents ? 'checked' : ''}>
                  <span><strong>${escapeHtml(treeSettingsText('preferAdoptive'))}</strong></span>
                </label>
                <label class="tree-settings-check">
                  <input id="treeShowCousins" type="checkbox" ${draft.showCousins ? 'checked' : ''}>
                  <span><strong>${escapeHtml(treeSettingsText('showExtended'))}</strong>
                    <small>${escapeHtml(treeSettingsText('showExtendedHelp'))}</small></span>
                </label>
              </section>
              <section id="tree-settings-coloring" data-tree-settings-panel="coloring" aria-labelledby="tree-settings-coloring-title" hidden>
                <h3 id="tree-settings-coloring-title">${escapeHtml(treeSettingsText('colorChannels'))}</h3>
                <div class="tree-settings-control-grid tree-color-channels">${channel('fill', true)}${channel('outline', true)}
                  ${channel('connectors', false)}</div>
                <fieldset class="tree-branch-settings">
                  <legend>${escapeHtml(treeSettingsText('branchColoring'))}</legend>
                  <div class="tree-branch-reference">${renderSharedFilterFields(referencePicker)}</div>
                  <div class="tree-settings-control-grid tree-branch-options">
                    <div class="field">
                      <label for="treeBranchPreset">${escapeHtml(treeSettingsText('branchCount'))}</label>
                      ${select('treeBranchPreset', TREE_BRANCH_PRESETS.map(value => option(value, colors.preset, String(value))).join(''))}
                    </div>
                    <label class="tree-settings-check"><input id="treeBranchCollateral" type="checkbox" ${colors.collateral ? 'checked' : ''}>
                      <span><strong>${escapeHtml(treeSettingsText('collateral'))}</strong>
                        <small>${escapeHtml(treeSettingsText('collateralHelp'))}</small></span>
                    </label>
                  </div>
                </fieldset>
              </section>
              <section id="tree-settings-palette" data-tree-settings-panel="palette" aria-labelledby="tree-settings-palette-title" hidden>
                <div class="tree-palette-toolbar">
                  <h3 id="tree-settings-palette-title">${escapeHtml(treeSettingsText('palette'))}</h3>
                  <div class="tree-palette-toolbar-actions">
                    <button class="button secondary tree-palette-toolbar-action" type="button" data-tree-palette-reset-theme="light">${escapeHtml(treeSettingsText('resetLight'))}</button>
                    <button class="button secondary tree-palette-toolbar-action" type="button" data-tree-palette-reset-theme="dark">${escapeHtml(treeSettingsText('resetDark'))}</button>
                    <button class="button secondary tree-palette-toolbar-action" type="button" data-tree-palette-reset-all title="${escapeHtml(treeSettingsText('resetPalette'))}" aria-label="${escapeHtml(treeSettingsText('resetPalette'))}">${escapeHtml(treeSettingsText('resetAll'))}</button>
                  </div>
                </div>
                <div data-tree-palette-rows></div>
              </section>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(treeSettingsText('apply'))}</button>
          </div>
        </form>
      </div>`);

    const form = modalBackdrop.querySelector('#treeSettingsForm');
    const presetInput = form.querySelector('#treeBranchPreset');
    const rows = form.querySelector('[data-tree-palette-rows]');
    const renderPalette = () =>
    {
        // Lazily prepare the reference graph once for this modal; only follow
        // the sixteen existing origin paths, not the full ancestry projection.
        if (!paletteGraph)
        {
            const people = getPeople(projectId);
            palettePeople = new Map(people.map(person => [person.id, person]));
            paletteGraph = treeBranchGraph(people, centralFamilyRecords().filter(family => family.projectId === projectId),
                { shown: treeShownParentalFamilies(treeRenderRuntime?.scene), ...treeParentalFamilyOptions(view) });
        }
        const { origins } = treeBranchPaths(16);
        const originIds = treeBranchOriginIds(paletteGraph, reference, origins);
        rows.innerHTML = treePaletteRowsMarkup(colors.palette, Number(presetInput.value), origins, originIds, palettePeople);
    };
    const defaultBinding = bindSharedFilterFields(form, { ...defaultPicker, onChange: next => { defaultPersonId = next.defaultPerson; } });
    bindSharedFilterFields(form, { ...referencePicker, onChange: next => { reference = next.reference; } });
    const nav = form.querySelector('.tree-settings-nav');
    bindSettingsNavMenu(nav);
    const navButtons = [...form.querySelectorAll('[data-tree-settings-section]')];
    const panels = [...form.querySelectorAll('[data-tree-settings-panel]')];
    const panel = form.querySelector('.tree-settings-panel');
    const selectSection = section =>
    {
        const button = navButtons.find(candidate => candidate.dataset.treeSettingsSection === section);
        if (!button) return;
        closeGeneoDraftColorPicker({ restoreFocus: false });
        if (section === 'palette') renderPalette();
        for (const candidate of navButtons)
        {
            const active = candidate === button;
            candidate.classList.toggle('active', active);
            if (active) candidate.setAttribute('aria-current', 'true');
            else candidate.removeAttribute('aria-current');
        }
        syncSettingsNavToggle(nav);
        for (const candidate of panels) candidate.hidden = candidate.dataset.treeSettingsPanel !== section;
        panel.scrollTop = 0;
    };
    navButtons.forEach(button => button.addEventListener('click', () => selectSection(button.dataset.treeSettingsSection)));
    // Native form validation still applies to controls in hidden sections.
    // Reveal the invalid field before the browser tries to focus it.
    form.addEventListener('invalid', event =>
    {
        const section = event.target.closest('[data-tree-settings-panel]');
        if (section?.hidden) selectSection(section.dataset.treeSettingsPanel);
    }, true);
    const updateColorInputs = () =>
    {
        rows.querySelectorAll('[data-tree-palette-color]').forEach(button =>
        {
            const color = colors.palette[button.dataset.treePaletteTheme][button.dataset.treePaletteColor];
            button.dataset.colorValue = color;
            button.style.setProperty('--geneo-paint-rendered', color);
        });
    };
    rows.addEventListener('click', event =>
    {
        const reset = event.target.closest('[data-tree-palette-reset]');
        if (reset)
        {
            closeGeneoDraftColorPicker({ restoreFocus: false });
            resetTreePaletteColor(colors.palette, reset.dataset.treePaletteTheme, reset.dataset.treePaletteReset);
            updateColorInputs();
            return;
        }
        const button = event.target.closest('[data-tree-palette-color]');
        if (!button) return;
        const key = button.dataset.treePaletteColor;
        const theme = button.dataset.treePaletteTheme;
        openGeneoDraftColorPicker({
            id: theme + '-' + key, label: button.dataset.treePaletteLabel,
            color: colors.palette[theme][key], defaultColor: TREE_PALETTE_DEFAULTS[theme][key],
            onChange: color =>
            {
                colors.palette[theme][key] = color.toLowerCase();
                updateColorInputs();
            }
        }, button);
    });
    for (const theme of ['light', 'dark'])
    {
        form.querySelector('[data-tree-palette-reset-theme="' + theme + '"]').addEventListener('click', () =>
        {
            closeGeneoDraftColorPicker({ restoreFocus: false });
            resetTreePaletteTheme(colors.palette, theme);
            updateColorInputs();
        });
    }
    form.querySelector('[data-tree-palette-reset-all]').addEventListener('click', () =>
    {
        closeGeneoDraftColorPicker({ restoreFocus: false });
        colors.palette = normalizeTreePalette();
        updateColorInputs();
    });
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        closeGeneoDraftColorPicker({ restoreFocus: false });
        if (currentFamilyTreeProjectId() !== projectId) { closeModal(); return; }
        const selectedDefault = getPerson(defaultPersonId);
        if ((!selectedDefault || selectedDefault.deleted || selectedDefault.projectId !== projectId)
            && (defaultPersonId || getPeople(projectId).some(person => !person.deleted)))
        {
            selectSection('visibility');
            showToast(treeSettingsText('chooseDefaultPerson'));
            defaultBinding?.focusFirst();
            return;
        }
        const previousStructure = [view.ancestorGenerations, view.descendantGenerations, view.showCousins, Boolean(view.preferAdoptiveParents)];
        const ancestorValue = form.querySelector('#treeAncestorGenerations').valueAsNumber;
        const descendantValue = form.querySelector('#treeDescendantGenerations').valueAsNumber;
        draft.ancestorGenerations = Number.isFinite(ancestorValue) ? ancestorValue : view.ancestorGenerations;
        draft.descendantGenerations = Number.isFinite(descendantValue) ? descendantValue : view.descendantGenerations;
        draft.preferAdoptiveParents = Boolean(form.querySelector('#treePreferAdoptiveParents').checked);
        draft.showCousins = form.querySelector('#treeShowCousins').checked;
        colors.reference = reference;
        colors.preset = Number(presetInput.value);
        colors.collateral = form.querySelector('#treeBranchCollateral').checked;
        for (const key of ['fill', 'outline', 'connectors']) colors[key] = form.querySelector('#tree-color-' + key).value;
        const defaultChanged = Boolean(selectedDefault && project.defaultPersonId !== selectedDefault.id);
        if (defaultChanged)
        {
            project.defaultPersonId = selectedDefault.id;
            touchProjectModified(project);
        }
        Object.assign(view, treeDisplaySettings(projectId, draft));
        if (view.preferAdoptiveParents !== previousStructure[3]) view.temporaryParentalFamilies?.clear();
        closeModal();
        if (view.ancestorGenerations !== previousStructure[0] || view.descendantGenerations !== previousStructure[1]
            || view.showCousins !== previousStructure[2] || view.preferAdoptiveParents !== previousStructure[3])
        {
            state.treeCenterTargetId = view.focusPersonId;
            renderFamilyTree(null, treePerf.begin(projectId, 'depth', view));
        }
        else
        {
            refreshTreeColors(treeRenderRuntime);
            // The inspector names the selected person's relationship to the default person.
            if (defaultChanged && treeRenderRuntime?.scene)
                updateTreeInspector(treeRenderRuntime, treeRenderRuntime.scene.primaryByPerson.get(state.selectedPersonId));
        }
    });
}
