// Tree Settings dialog: staged People and Colors choices for the current
// project's Tree view, with a preview beside them (tree-settings-preview.js). The settings shapes live in core/state-tree-core.js.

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

// The ancestor a branch starts from: the father, the mother or, further up, always a grandmother of one side.
// A path has one letter for each generation, such as FMM for the father's mother's mother.
function treeBranchOriginLabel(path)
{
    if (path.length === 1) return treeSettingsText(path === 'F' ? 'father' : 'mother');
    const side = path[0] === 'F' ? 'paternal' : 'maternal';
    return treeSettingsText(`${side}.${['grandmother', 'greatGrandmother', 'greatGreatGrandmother'][path.length - 2]}`);
}

const treePaletteColorChanged = (palette, key) =>
    ['light', 'dark'].some(theme => palette[theme][key] !== TREE_PALETTE_DEFAULTS[theme][key]);

// One color with its Light and Dark swatch. A branch also has its number, as in the preview, and the name of its first ancestor.
function treePaletteRowMarkup(palette, { key, label, branch = 0, note = '' })
{
    const name = branch ? `${i18nT('tree:branch.slot', { slot: branch })}, ${label}` : label;
    const swatches = ['light', 'dark'].map(theme =>
    {
        const colorLabel = escapeHtml(`${name} · ${treeSettingsText(theme)}`);
        return `<button class="geneo-paint-swatch tree-palette-color" id="tree-palette-${theme}-${key}" type="button" data-tree-palette-color="${key}" data-tree-palette-theme="${theme}" data-tree-palette-label="${colorLabel}" data-color-value="${palette[theme][key]}" style="--geneo-paint-rendered:${palette[theme][key]}" aria-label="${colorLabel}" aria-haspopup="dialog" aria-expanded="false"><span aria-hidden="true"></span></button>`;
    }).join('');
    const resetLabel = escapeHtml(`${treeSettingsText('resetColor')}: ${name}`);
    return `<div class="tree-palette-row">
        <div class="tree-palette-identity">
            ${branch ? `<span class="tree-palette-number" data-tree-palette-number="${key}" aria-hidden="true">${branch}</span>` : ''}
            <div class="tree-palette-label"><strong>${escapeHtml(label)}</strong>${note ? `<small>${note}</small>` : ''}</div>
        </div>
        ${swatches}
        <button class="tree-palette-reset" type="button" data-tree-palette-reset="${key}" title="${resetLabel}" aria-label="${resetLabel}" ${treePaletteColorChanged(palette, key) ? '' : 'hidden'}>${icon.undo}</button>
    </div>`;
}

function treePaletteGroupMarkup(title, rows)
{
    return `<div class="tree-palette-row tree-palette-heading"><h3>${escapeHtml(title)}</h3><span>${escapeHtml(treeSettingsText('light'))}</span><span>${escapeHtml(treeSettingsText('dark'))}</span><span></span></div>${rows.join('')}`;
}

const treeColorsUse = (colors, mode) => [colors.fill, colors.outline, colors.connectors].includes(mode);

// Only the colors that the chosen coloring uses.
function treeBasicColorsMarkup(colors)
{
    const byBranch = treeColorsUse(colors, 'branch');
    const row = (key, label) => treePaletteRowMarkup(colors.palette, { key, label });
    return treePaletteGroupMarkup(treeSettingsText('basicColors'), [
        ...treeColorsUse(colors, 'gender') ? [row('male', treeSettingsText('male')), row('female', treeSettingsText('female')),
            row('unknown', treeSettingsText('unknownGender'))] : [],
        ...byBranch ? [row('descendants', i18nT('tree:branch.referenceDescendants'))] : [],
        // Whoever belongs to no single branch is neutral.
        ...byBranch || treeColorsUse(colors, 'neutral') ? [row('neutral', i18nT('tree:branch.neutral'))] : []]);
}

function treeBranchColorsMarkup(colors, { origins, originIds, peopleById, showsAll })
{
    return treePaletteGroupMarkup(treeSettingsText('branchColors'), origins.slice(0, showsAll ? 16 : colors.preset).map((path, index) =>
    {
        const person = peopleById.get(originIds[index]);
        const name = person ? `<span data-user-content>${escapeHtml(treeSettingsPersonName(person))}</span>` : escapeHtml(treeSettingsText('vacantOrigin'));
        return treePaletteRowMarkup(colors.palette, { key: String(index + 1), label: treeBranchOriginLabel(path), branch: index + 1,
            note: index < colors.preset ? name : `${name} · ${escapeHtml(treeSettingsText('notUsedNow'))}` });
    }));
}

function treeSettingsPersonName(person)
{
    return peopleDisplayPersonName(person);
}

// A few short choices in one row. They are radio buttons, so the arrow keys work.
function treeSettingsSegments(name, label, choices, selected)
{
    return `<div class="tree-settings-segments" role="radiogroup" aria-label="${escapeHtml(label)}">${choices.map(([value, text]) =>
        `<label><input type="radio" name="${name}" value="${value}" ${value === selected ? 'checked' : ''}><span>${escapeHtml(text)}</span></label>`).join('')}</div>`;
}

function treeSettingsStepper(id, label, help, { value, min, max })
{
    const button = (step, glyph, text) => `<button type="button" data-tree-step="${step}" aria-controls="${id}" title="${escapeHtml(text)}" aria-label="${escapeHtml(text)}">${glyph}</button>`;
    return `<div class="tree-settings-row">
        <div><label for="${id}">${escapeHtml(label)}</label>${help ? `<small id="${id}Help">${escapeHtml(help)}</small>` : ''}</div>
        <div class="tree-settings-stepper">${button(-1, icon.minus, treeSettingsText('fewerGenerations'))}
            <input id="${id}" type="number" min="${min}" max="${max}" step="1" value="${value}"${help ? ` aria-describedby="${id}Help"` : ''}>${button(1, icon.plus, treeSettingsText('moreGenerations'))}</div>
    </div>`;
}

// The buttons at the limits are off, also after a limit changes.
function syncTreeSettingsStepper(input)
{
    for (const button of input.parentElement.querySelectorAll('[data-tree-step]'))
        button.disabled = input.value !== '' && input.value === (button.dataset.treeStep === '1' ? input.max : input.min);
}

function bindTreeSettingsStepper(input, onStep)
{
    input.addEventListener('input', () => syncTreeSettingsStepper(input));
    input.parentElement.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-tree-step]');
        if (!button) return;
        if (button.dataset.treeStep === '1') input.stepUp();
        else input.stepDown();
        syncTreeSettingsStepper(input);
        // A disabled button would lose the focus.
        if (button.disabled) input.focus({ preventScroll: true });
        onStep?.();
    });
}

function treeSettingsSwitch(id, label, help, isOn)
{
    return `<label class="tree-settings-row tree-settings-switch"><span><strong>${escapeHtml(label)}</strong><small id="${id}Help">${escapeHtml(help)}</small></span>
        <input id="${id}" type="checkbox" role="switch" aria-label="${escapeHtml(label)}" aria-describedby="${id}Help" ${isOn ? 'checked' : ''}></label>`;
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
    let paletteGraph = null, palettePeople = null, referenceOptions = null;
    let showsAllBranches = false;
    const personOptions = () => referenceOptions ||= getPeople(projectId).filter(person => !person.deleted).map(person =>
    {
        const fullName = formatPersonFullName(person);
        return { value: person.id, label: fullName || unknownPersonName(person), person,
            recordKind: 'person', records: [person] };
    });
    const personField = (key, label) => ({
        key, label, control: 'combobox', layout: 'full', searchOnly: true, personSearch: true,
        placeholder: treeSettingsText('searchPeople'), defaultValue: '',
        getOptions: personOptions,
        renderOptionIdentity: treeSettingsPersonOption,
        renderSelectedIdentity: (id, label) => treeSettingsPersonPreview(getPerson(id), label)
    });
    const defaultPicker = { schema: [personField('defaultPerson', treeSettingsText('defaultPerson'))],
        values: { defaultPerson: defaultPersonId }, prefix: 'tree-default-person' };
    const referencePicker = { schema: [personField('reference', treeSettingsText('referencePerson'))],
        values: { reference: colors.reference }, prefix: 'tree-branch-person' };
    const sections = ['people', 'colors'];
    const sectionIcons = { people: icon.people, colors: icon.palette };
    const modes = { gender: treeSettingsText('gender'), branch: treeSettingsText('branch'), neutral: treeSettingsText('oneColor') };

    openModal(`<div class="modal tree-settings-modal" role="dialog" aria-modal="true" aria-labelledby="treeSettingsTitle">
        <div class="modal-header">
          <div><h2 id="treeSettingsTitle">${escapeHtml(treeSettingsText('title'))}</h2>
            <p>${escapeHtml(treeSettingsText('intro'))}</p></div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <form id="treeSettingsForm">
          <div class="modal-body tree-settings-body global-settings-layout">
            <nav class="global-settings-nav tree-settings-nav" aria-label="${escapeHtml(treeSettingsText('sections'))}">
              ${settingsNavToggleMarkup(sectionIcons.people, treeSettingsText('people'))}
              ${sections.map((key, index) => `<button class="global-settings-nav-button ${index === 0 ? 'active' : ''}" type="button" data-tree-settings-section="${key}" ${index === 0 ? 'aria-current="true" data-modal-initial-focus' : ''} aria-controls="tree-settings-${key}"><span class="global-settings-nav-icon" aria-hidden="true">${sectionIcons[key]}</span><span class="global-settings-nav-label">${escapeHtml(treeSettingsText(key))}</span></button>`).join('')}
            </nav>
            <div class="global-settings-panel tree-settings-panel">
              <section id="tree-settings-people" data-tree-settings-panel="people" aria-label="${escapeHtml(treeSettingsText('people'))}">
                <div class="tree-settings-person">
                  ${renderSharedFilterFields(defaultPicker)}
                  <p class="tree-settings-help">${escapeHtml(treeSettingsText('defaultPersonHelp'))}</p>
                </div>
                <div class="tree-settings-group">
                  ${treeSettingsStepper('treeAncestorGenerations', treeSettingsText('ancestorGenerations'),
                    treeSettingsText('ancestorGenerationsHelp', { max: TREE_ANCESTOR_GENERATION_MAX }),
                    { value: draft.ancestorGenerations, min: TREE_ANCESTOR_GENERATION_MIN, max: TREE_ANCESTOR_GENERATION_MAX })}
                  ${treeSettingsStepper('treeDescendantGenerations', treeSettingsText('descendantGenerations'),
                    treeSettingsText('descendantGenerationsHelp', { max: TREE_DESCENDANT_GENERATION_MAX }),
                    { value: draft.descendantGenerations, min: TREE_DESCENDANT_GENERATION_MIN, max: TREE_DESCENDANT_GENERATION_MAX })}
                </div>
                <div class="tree-settings-group">
                  ${treeSettingsSwitch('treeShowCousins', treeSettingsText('showExtended'), treeSettingsText('showExtendedHelp'), draft.showCousins)}
                  ${treeSettingsSwitch('treePreferAdoptiveParents', treeSettingsText('preferAdoptive'), treeSettingsText('preferAdoptiveHelp'), draft.preferAdoptiveParents)}
                </div>
              </section>
              <section id="tree-settings-colors" data-tree-settings-panel="colors" aria-label="${escapeHtml(treeSettingsText('colors'))}" hidden>
                <fieldset class="tree-fill-group"><legend>${escapeHtml(treeSettingsText('fill'))}</legend>
                  ${Object.entries({ ...modes, branch: treeSettingsText('familyBranch') }).map(([mode, text]) => `<label class="tree-fill-option">
                    <input type="radio" name="treeFill" value="${mode}" ${mode === colors.fill ? 'checked' : ''}>
                    <span class="tree-fill-picture" data-tree-fill-picture="${mode}" aria-hidden="true"></span><span class="tree-fill-check" aria-hidden="true">${icon.check}</span><span>${escapeHtml(text)}</span>
                  </label>`).join('')}</fieldset>
                <div class="tree-settings-row"><strong>${escapeHtml(treeSettingsText('outline'))}</strong>
                  ${treeSettingsSegments('treeOutline', treeSettingsText('outline'), Object.entries(modes), colors.outline)}</div>
                <div class="tree-settings-row"><strong>${escapeHtml(treeSettingsText('connectors'))}</strong>
                  ${treeSettingsSegments('treeConnectors', treeSettingsText('connectors'), [['branch', modes.branch], ['neutral', modes.neutral]], colors.connectors)}</div>
                <div class="tree-settings-group" data-tree-palette-rows>
                  <div class="tree-palette" data-tree-basic-colors></div>
                </div>
                <div class="tree-settings-group" data-tree-branch-settings>
                  <div class="tree-branch-line">
                    ${renderSharedFilterFields(referencePicker)}
                    <div class="tree-branch-count"><strong>${escapeHtml(treeSettingsText('branchCount'))}</strong>
                      ${treeSettingsSegments('treeBranchPreset', treeSettingsText('branchCount'), TREE_BRANCH_PRESETS.map(value => [value, value]), colors.preset)}</div>
                    <p class="tree-settings-help">${escapeHtml(treeSettingsText('referencePersonHelp'))}</p>
                  </div>
                  ${treeSettingsSwitch('treeBranchCollateral', treeSettingsText('collateral'), treeSettingsText('collateralHelp'), colors.collateral)}
                  <div class="tree-palette" data-tree-branch-colors></div>
                  <button class="tree-settings-link" type="button" data-tree-all-branches></button>
                </div>
              </section>
            </div>
            <div class="tree-settings-preview">
              ${treeSettingsSegments('treePreviewView', treeSettingsText('previewView'), ['vertical', 'horizontal'].map(value => [value, i18nT(`tree:toolbar.${value}`)]), view.orientation)}
              <div class="tree-settings-preview-picture" data-tree-settings-preview></div>
              <strong>${escapeHtml(treeSettingsText('preview'))}</strong>
            </div>
          </div>
          <div class="modal-footer">
            <button class="tree-settings-link" type="button" data-tree-restore-page>${escapeHtml(treeSettingsText('restorePage'))}</button>
            <small class="tree-settings-message" data-tree-settings-message role="status"></small>
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit">${escapeHtml(treeSettingsText('apply'))}</button>
          </div>
        </form>
      </div>`);

    const form = modalBackdrop.querySelector('#treeSettingsForm');
    const find = selector => form.querySelector(selector);
    const chosen = name => find(`[name="${name}"]:checked`).value;
    const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const colorsPanel = find('#tree-settings-colors');
    const preview = find('[data-tree-settings-preview]');
    const generationInputs = [find('#treeAncestorGenerations'), find('#treeDescendantGenerations')];

    const readForm = () =>
    {
        const generations = (input, before) => Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : before;
        draft.ancestorGenerations = generations(generationInputs[0], view.ancestorGenerations);
        draft.descendantGenerations = generations(generationInputs[1], view.descendantGenerations);
        const preferAdoptiveParents = find('#treePreferAdoptiveParents').checked;
        if (draft.preferAdoptiveParents !== preferAdoptiveParents) paletteGraph = null;
        draft.preferAdoptiveParents = preferAdoptiveParents;
        draft.showCousins = find('#treeShowCousins').checked;
        colors.fill = chosen('treeFill');
        colors.outline = chosen('treeOutline');
        colors.connectors = chosen('treeConnectors');
        colors.preset = Number(chosen('treeBranchPreset'));
        colors.collateral = find('#treeBranchCollateral').checked;
    };
    const renderPreview = () =>
    {
        preview.innerHTML = treeSettingsPreviewMarkup(draft, chosen('treePreviewView'), theme);
    };
    const renderColorRows = () =>
    {
        const byBranch = treeColorsUse(colors, 'branch');
        find('[data-tree-basic-colors]').innerHTML = treeBasicColorsMarkup(colors);
        find('[data-tree-branch-settings]').hidden = !byBranch;
        if (byBranch)
        {
            // Read the ancestors only once they are shown, and again after another person or other parents are chosen;
            // only the sixteen existing origin paths are followed, not the full ancestry projection.
            if (!paletteGraph)
            {
                const people = getPeople(projectId);
                palettePeople = new Map(people.map(person => [person.id, person]));
                paletteGraph = treeBranchGraph(people, centralFamilyRecords().filter(family => family.projectId === projectId),
                    { shown: treeShownParentalFamilies(treeRenderRuntime?.scene), ...treeParentalFamilyOptions(view),
                        preferAdoptiveParents: draft.preferAdoptiveParents });
            }
            const { origins } = treeBranchPaths(16);
            find('[data-tree-branch-colors]').innerHTML = treeBranchColorsMarkup(colors, { origins,
                originIds: treeBranchOriginIds(paletteGraph, colors.reference, origins), peopleById: palettePeople, showsAll: showsAllBranches });
            const more = find('[data-tree-all-branches]');
            more.hidden = colors.preset === 16;
            more.textContent = treeSettingsText(showsAllBranches ? 'onlyUsedBranches' : 'allBranches');
        }
        updateColors();
    };
    // Keeps the rows, so the color picker stays at its swatch.
    const updateColors = () =>
    {
        for (const button of colorsPanel.querySelectorAll('[data-tree-palette-color]'))
        {
            const color = colors.palette[button.dataset.treePaletteTheme][button.dataset.treePaletteColor];
            button.dataset.colorValue = color;
            button.style.setProperty('--geneo-paint-rendered', color);
        }
        for (const button of colorsPanel.querySelectorAll('[data-tree-palette-reset]'))
            button.hidden = !treePaletteColorChanged(colors.palette, button.dataset.treePaletteReset);
        for (const number of colorsPanel.querySelectorAll('[data-tree-palette-number]'))
        {
            const color = colors.palette[theme][number.dataset.treePaletteNumber];
            number.style.background = color;
            number.style.color = treePaletteLabelInk(color);
        }
        for (const picture of colorsPanel.querySelectorAll('[data-tree-fill-picture]'))
            picture.innerHTML = treeFillPicture(picture.dataset.treeFillPicture, colors.palette[theme], theme);
        renderPreview();
    };
    // The color rows are drawn when their page opens.
    const refresh = () => (colorsPanel.hidden ? renderPreview : renderColorRows)();
    const say = text => { find('[data-tree-settings-message]').textContent = text; };
    const syncSteppers = () => generationInputs.forEach(syncTreeSettingsStepper);
    for (const input of generationInputs) bindTreeSettingsStepper(input);
    form.addEventListener('change', event =>
    {
        say('');
        readForm();
        const name = event.target.name || event.target.id;
        // Apply opens the tree in the view chosen here.
        if (name === 'treePreviewView') draft.orientation = event.target.value;
        if (['treeFill', 'treeOutline', 'treeConnectors', 'treeBranchPreset'].includes(name)) refresh();
        else renderPreview();
    });
    const defaultBinding = bindSharedFilterFields(form, { ...defaultPicker, onChange: next => { defaultPersonId = next.defaultPerson; } });
    const referenceBinding = bindSharedFilterFields(form, { ...referencePicker, onChange: next =>
    {
        colors.reference = next.reference;
        paletteGraph = null;
        renderColorRows();
    } });
    find('[data-tree-all-branches]').addEventListener('click', () =>
    {
        closeGeneoDraftColorPicker({ restoreFocus: false });
        showsAllBranches = !showsAllBranches;
        renderColorRows();
    });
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
        say('');
        if (section === 'colors') renderColorRows();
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
    colorsPanel.addEventListener('click', event =>
    {
        const reset = event.target.closest('[data-tree-palette-reset]');
        if (reset)
        {
            closeGeneoDraftColorPicker({ restoreFocus: false });
            for (const paletteTheme of ['light', 'dark']) resetTreePaletteColor(colors.palette, paletteTheme, reset.dataset.treePaletteReset);
            updateColors();
            // The arrow is gone now, so its row keeps the focus.
            find(`#tree-palette-${theme}-${reset.dataset.treePaletteReset}`)?.focus({ preventScroll: true });
            return;
        }
        const button = event.target.closest('[data-tree-palette-color]');
        if (!button) return;
        const { treePaletteColor: key, treePaletteTheme: paletteTheme } = button.dataset;
        openGeneoDraftColorPicker({
            id: paletteTheme + '-' + key, label: button.dataset.treePaletteLabel,
            color: colors.palette[paletteTheme][key], defaultColor: TREE_PALETTE_DEFAULTS[paletteTheme][key],
            onChange: color =>
            {
                colors.palette[paletteTheme][key] = color.toLowerCase();
                updateColors();
            }
        }, button);
    });
    const check = (name, value) => { find(`[name="${name}"][value="${value}"]`).checked = true; };
    const usual = treeDisplaySettings(projectId);
    const restoreDefaults = {
        // The default person has no usual value, so they stay.
        people: () =>
        {
            generationInputs[0].value = usual.ancestorGenerations;
            generationInputs[1].value = usual.descendantGenerations;
            find('#treeShowCousins').checked = usual.showCousins;
            find('#treePreferAdoptiveParents').checked = usual.preferAdoptiveParents;
            syncSteppers();
        },
        colors: () =>
        {
            check('treeFill', usual.colors.fill);
            check('treeOutline', usual.colors.outline);
            check('treeConnectors', usual.colors.connectors);
            check('treeBranchPreset', usual.colors.preset);
            find('#treeBranchCollateral').checked = usual.colors.collateral;
            colors.palette = normalizeTreePalette();
            // Branches start from the default person until another one is chosen.
            const [field] = referencePicker.schema;
            field.defaultValue = defaultPersonId;
            referenceBinding?.reset();
            // The cross still removes the person.
            field.defaultValue = '';
        }
    };
    find('[data-tree-restore-page]').addEventListener('click', () =>
    {
        closeGeneoDraftColorPicker({ restoreFocus: false });
        restoreDefaults[panels.find(candidate => !candidate.hidden).dataset.treeSettingsPanel]();
        readForm();
        refresh();
        say(treeSettingsText('pageRestored'));
    });
    syncSteppers();
    renderPreview();
    form.addEventListener('submit', event =>
    {
        event.preventDefault();
        closeGeneoDraftColorPicker({ restoreFocus: false });
        if (currentFamilyTreeProjectId() !== projectId) { closeModal(); return; }
        const selectedDefault = getPerson(defaultPersonId);
        if ((!selectedDefault || selectedDefault.deleted || selectedDefault.projectId !== projectId)
            && (defaultPersonId || getPeople(projectId).some(person => !person.deleted)))
        {
            selectSection('people');
            showToast(treeSettingsText('chooseDefaultPerson'));
            defaultBinding?.focusFirst();
            return;
        }
        const previousStructure = [view.ancestorGenerations, view.descendantGenerations, view.showCousins, Boolean(view.preferAdoptiveParents)];
        readForm();
        const defaultChanged = Boolean(selectedDefault && project.defaultPersonId !== selectedDefault.id);
        if (defaultChanged)
        {
            project.defaultPersonId = selectedDefault.id;
            touchProjectModified(project);
        }
        Object.assign(view, treeDisplaySettings(projectId, draft), { orientation: view.orientation });
        if (view.preferAdoptiveParents !== previousStructure[3]) view.temporaryParentalFamilies?.clear();
        closeModal();
        if (draft.orientation !== view.orientation) setTreeOrientation(draft.orientation);
        else if (view.ancestorGenerations !== previousStructure[0] || view.descendantGenerations !== previousStructure[1]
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
