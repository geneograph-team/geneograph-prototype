function renderFamilyTreePreserveScroll(trace = null, preparation)
{
    const scroll = main.querySelector('.tree-stage') ? getTreeCanvasScroll() : null;

    // If another action intentionally wants to center on a person,
    // let that behavior win instead of restoring old scroll.
    const hasPendingCenter = Boolean(state.treeCenterTargetId);

    renderFamilyTree(null, trace, preparation);

    if (!hasPendingCenter)
    {
        restoreTreeCanvasScroll(scroll);
    }
}

const treeFullscreenRuntime = {
    requested: false,
    exitAfterEnter: false
};

function updateTreeFullscreenButton()
{
    const button = main.querySelector('[data-tree-fullscreen]');
    if (!button) return;
    const active = treeFullscreenRuntime.requested
        && document.fullscreenElement === document.documentElement;
    const label = i18nT(active ? 'tree:canvas.exitFullScreen' : 'tree:canvas.enterFullScreen');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.setAttribute('aria-pressed', String(active));
    button.innerHTML = active ? icon.fullscreenExit : icon.expand;
}

async function toggleTreeFullscreen()
{
    if (treeFullscreenRuntime.requested && document.fullscreenElement === document.documentElement)
    {
        await document.exitFullscreen();
        return;
    }
    if (!document.documentElement.requestFullscreen) return;
    treeFullscreenRuntime.requested = true;
    try
    {
        await document.documentElement.requestFullscreen();
    }
    catch
    {
        treeFullscreenRuntime.requested = false;
        treeFullscreenRuntime.exitAfterEnter = false;
        updateTreeFullscreenButton();
    }
}

function exitTreeFullscreen()
{
    if (!treeFullscreenRuntime.requested) return;
    if (document.fullscreenElement === document.documentElement)
    {
        document.exitFullscreen().catch(() => {});
    }
    else
    {
        treeFullscreenRuntime.exitAfterEnter = true;
    }
}

document.addEventListener('fullscreenchange', () =>
{
    if (treeFullscreenRuntime.requested
        && document.fullscreenElement === document.documentElement
        && (treeFullscreenRuntime.exitAfterEnter || state.activeModule !== 'Family Tree'))
    {
        document.exitFullscreen().catch(() => {});
        return;
    }
    const active = treeFullscreenRuntime.requested
        && document.fullscreenElement === document.documentElement
        && state.activeModule === 'Family Tree';
    document.documentElement.classList.toggle('tree-fullscreen', active);
    if (!active)
    {
        treeFullscreenRuntime.requested = false;
        treeFullscreenRuntime.exitAfterEnter = false;
    }
    updateTreeFullscreenButton();
});


function treePersonPickerResults(query)
{
    const tokens = personSearchTokens(query);
    if (!tokens.length) return treeRecentPeople();
    return getPeople(currentFamilyTreeProjectId())
        .filter(person => !person.deleted)
        .filter(person => personSearchMatches(tokens, personSearchHaystack(person, [connectPersonName(person)])))
        .sort((a, b) => connectPersonName(a).localeCompare(connectPersonName(b), state.language))
        .slice(0, 12);
}

function openTreePersonPicker(anchor)
{
    if (document.getElementById('projectMenu'))
    {
        closeMenu();
        return;
    }
    closeMenu();
    const picker = document.createElement('div');
    picker.id = 'projectMenu';
    picker.className = 'menu-popover tree-person-picker';
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-label', i18nT('tree:toolbar.findPerson'));
    picker.setAttribute('data-i18n-migrated', '');
    picker.innerHTML = `<div class="app-search-field tree-person-picker-search">${icon.search}<input type="search" placeholder="${escapeHtml(i18nT('tree:toolbar.findPerson'))}" aria-label="${escapeHtml(i18nT('tree:toolbar.findPerson'))}" aria-controls="treePersonPickerResults" aria-expanded="true" aria-autocomplete="list" role="combobox"></div><div class="tree-person-picker-results" id="treePersonPickerResults" role="listbox" aria-label="${escapeHtml(i18nT('tree:toolbar.searchResults'))}"></div>`;
    document.body.appendChild(picker);
    if (window.innerWidth <= 900) mountMobileChoiceSheet(picker, anchor, i18nT('tree:toolbar.findPerson'));
    else
    {
        const rect = anchor.getBoundingClientRect();
        const width = Math.min(360, window.innerWidth - 24);
        picker.style.width = `${width}px`;
        picker.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))}px`;
        picker.style.top = `${rect.bottom + 6}px`;
    }
    const input = picker.querySelector('input');
    const list = picker.querySelector('#treePersonPickerResults');
    let results = [];
    let activeIndex = -1;
    const renderResults = () =>
    {
        const query = input.value.trim();
        results = treePersonPickerResults(query);
        activeIndex = -1;
        input.removeAttribute('aria-activedescendant');
        const rows = results.map((person, index) => `<button id="treePersonPickerOption${index}" class="tree-recent-person" type="button" role="option" aria-selected="false" data-tree-picker-person="${escapeHtml(person.id)}">${renderPersonAvatar(person, 'small-avatar')}<span><strong data-user-content>${escapeHtml(treePersonDisplayNames(person).displayName)}</strong><small>${escapeHtml(connectPersonLifeLine(person))}</small></span>${person.id === state.selectedPersonId ? `<span class="tree-recent-current" aria-label="${escapeHtml(i18nT('tree:toolbar.selected'))}">${icon.check}</span>` : ''}</button>`).join('');
        list.innerHTML = `<div class="tree-recent-people-head">${escapeHtml(i18nT(query ? 'tree:toolbar.searchResults' : 'tree:toolbar.recentPeople'))}</div>`
            + (rows || `<div class="tree-recent-people-empty" role="status">${escapeHtml(i18nT(query ? 'tree:toolbar.noMatchingPeople' : 'tree:toolbar.noRecentPeople'))}</div>`);
    };
    const choose = personId =>
    {
        closeMenu();
        if (input.value.trim()) navigateFamilyTreeToPerson(personId);
        else setTreeFocusPerson(personId);
    };
    input.addEventListener('input', renderResults);
    input.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopPropagation(); closeMenu(); anchor.focus({ preventScroll: true });
        }
        else if (['ArrowDown', 'ArrowUp'].includes(event.key) && results.length)
        {
            event.preventDefault();
            activeIndex = (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
            list.querySelectorAll('[role="option"]').forEach((option, index) => option.setAttribute('aria-selected', String(index === activeIndex)));
            const option = list.querySelectorAll('[role="option"]')[activeIndex];
            input.setAttribute('aria-activedescendant', option.id);
            option.scrollIntoView({ block: 'nearest' });
        }
        else if (event.key === 'Enter' && results.length)
        {
            event.preventDefault(); choose(results[activeIndex < 0 ? 0 : activeIndex].id);
        }
    });
    list.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-tree-picker-person]');
        if (button) choose(button.dataset.treePickerPerson);
    });
    renderResults();
    bindMenuLifecycle(anchor, { ignoreScrollWithin: picker });
    input.focus({ preventScroll: true });
}

function renderFamilyTree(readyProjection = null, trace = null, preparation = {})
{
    const projectId = currentFamilyTreeProjectId();
    if (!readyProjection && !trace && projectId && appPerf.enabled('Family Tree'))
        trace = treePerf.begin(projectId, 'render', treeProjectViewState(projectId));
    const renderStarted = trace && treePerf.now();
    appNavigationObserve();
    sidebar.innerHTML = '';
    const treeProjectId =
        currentFamilyTreeProjectId();
    const context = readyProjection ? null : preparation.context
        || treePerf.measure(trace, 'people', () => treeFocusContext(treeProjectId));
    const treePeopleSource = readyProjection?.people || context.people;
    if (!readyProjection) treePerf.count(trace, 'projectPeople', treePeopleSource.length);

    if (!treeProjectId || !treePeopleSource.length)
    {
        treePerf.finish(trace, 'empty');
        disposeTreeElkLayout();
        disposeTreeRenderer();
        main.innerHTML = `
          <div class="tree-shell tree-shell-empty">
            <section class="tree-empty-state" aria-labelledby="treeEmptyTitle" data-i18n-migrated>
              <div class="tree-empty-state-card">
                <div class="tree-empty-state-icon" aria-hidden="true">${icon.tree}</div>
                <h1 id="treeEmptyTitle">${escapeHtml(i18nT('tree:empty.title'))}</h1>
                <p>${escapeHtml(i18nT('tree:empty.body'))}</p>
                <button class="button primary" type="button" data-tree-add-first-person>
                  ${icon.plus}
                  ${escapeHtml(i18nT('tree:empty.addFirstPerson'))}
                </button>
              </div>
            </section>
          </div>
        `;
        main.querySelector('[data-tree-add-first-person]')?.addEventListener('click', () =>
        {
            openAddPersonModal();
        });
        return;
    }

    const treeViewState = treeProjectViewState(treeProjectId);
    const focusPersonId = readyProjection?.focusPersonId || resolveTreeFocusPersonId(treePeopleSource, treeProjectId);
    const treeFamilies = readyProjection ? null : treePerf.measure(trace, 'families', () => treeContextFamilies(context));
    if (treeFamilies) treePerf.count(trace, 'projectFamilies', treeFamilies.length);
    const topology = readyProjection || preparation.projection || treePerf.measure(trace, 'projection', () => buildFamilyTreeProjection(treePeopleSource, treeFamilies, {
        focusPersonId,
        ancestorGenerations: treeViewState.ancestorGenerations,
        descendantGenerations: treeViewState.descendantGenerations,
        ...treeParentalFamilyOptions(treeViewState),
        showCousins: treeViewState.showCousins
    }));
    const projection = readyProjection || treePerf.measure(trace, 'people', () => hydrateTreeProjection(topology, context));
    treePerf.count(trace, 'visiblePeople', projection.people.length);
    treePerf.count(trace, 'visibleFamilies', projection.families.length);
    const familyPeopleCountLabel = i18nT('tree:toolbar.peopleCount', { count: getProjectPeopleCount(treeProjectId) });

    if (!projection.people.some(person => person.id === state.selectedPersonId))
    {
        state.selectedPersonId = projection.focusPersonId;
    }
    const selected = projection.people.find(person => person.id === state.selectedPersonId)
        || projection.people.find(person => person.id === projection.focusPersonId)
        || projection.people[0];
    if (selected?.id)
    {
        rememberTreeSelectedPerson(
            selected.id,
            treeProjectId
        );
    }

    const treeLayout = treeElkLayoutForProjection(treeProjectId, projection, treeViewState, trace);
    const selectedName = selected ? treePersonDisplayNames(selected).displayName : '';
    const fullscreenLabel = i18nT(treeFullscreenRuntime.requested ? 'tree:canvas.exitFullScreen' : 'tree:canvas.enterFullScreen');
    const shellMarkup = () => `
        <div
          class="tree-shell"
          style="
            --tree-card-width:
              ${TREE_GEOMETRY.cardWidth}px;

            --tree-card-height:
              ${TREE_GEOMETRY.cardHeight}px;

            --tree-card-padding:
              ${TREE_GEOMETRY.cardPadding}px;

            --tree-card-content-gap:
              ${TREE_GEOMETRY.cardContentGap}px;

            --tree-avatar-size:
              ${TREE_GEOMETRY.avatarSize}px;

            --tree-partner-dash-length:
              ${TREE_GEOMETRY.partnerDashLength};

            --tree-partner-dash-gap:
              ${TREE_GEOMETRY.partnerDashGap};

            --tree-placeholder-width:
              ${treeParentPlaceholderWidth(2)}px;

            --tree-placeholder-height:
              ${TREE_CARD_H}px;

            --tree-focus-control-width:
              ${TREE_GEOMETRY.focusControlWidth}px;

            --tree-focus-control-height:
              ${TREE_GEOMETRY.focusControlHeight}px;
          ">
          <div class="tree-workspace ${state.treeInspectorCollapsed ? 'inspector-collapsed' : ''} ${treeViewState.colorFill !== false ? 'has-color-fill' : ''}">
          <div class="tree-toolbar" data-i18n-migrated>
            <div class="tree-toolbar-left">
              <button class="tree-control tree-control-select" type="button" data-tree-person-picker aria-haspopup="dialog" aria-expanded="false" aria-label="${escapeHtml(i18nT('tree:toolbar.findPersonNamed', { name: selectedName }))}" title="${escapeHtml(selectedName)}">
                <span class="tree-control-focus-icon" aria-hidden="true">${icon.profile}</span>
                <span class="tree-control-copy"><strong class="tree-control-name" data-user-content>${escapeHtml(selectedName)}</strong><small class="tree-control-find">${icon.search}${escapeHtml(i18nT('tree:toolbar.findPerson'))}</small></span>
                <span class="tree-control-chevron" aria-hidden="true">${icon.chevron}</span>
              </button>
              <div class="view-modes" role="tablist" aria-label="${escapeHtml(i18nT('tree:toolbar.viewMode'))}">
                ${['vertical', 'horizontal', 'fan'].map((mode, index) =>
                    `<button class="view-mode" type="button" role="tab" data-tree-view="${mode}" ${mode === 'fan' ? 'disabled' : ''}>${[icon.tree, icon.pedigreeView, icon.fanView][index]}<span>${escapeHtml(i18nT(`tree:toolbar.${mode}`))}</span></button>`).join('')}
              </div>
            </div>
            <div class="tree-toolbar-right">
              <label class="tree-view-mobile">${icon.tree}<select data-tree-orientation aria-label="${escapeHtml(i18nT('tree:toolbar.viewMode'))}"><option value="vertical">${escapeHtml(i18nT('tree:toolbar.vertical'))}</option><option value="horizontal">${escapeHtml(i18nT('tree:toolbar.horizontal'))}</option><option disabled>${escapeHtml(i18nT('tree:toolbar.fan'))}</option></select>${icon.chevron}</label>
              <span class="tree-people-status" role="status" aria-label="${escapeHtml(i18nT('tree:toolbar.peopleInProjectCount', { label: familyPeopleCountLabel }))}" title="${escapeHtml(i18nT('tree:toolbar.peopleInProject'))}">${escapeHtml(familyPeopleCountLabel)}</span>
              <button class="tree-icon-button tree-display-settings" type="button" data-tree-settings aria-label="${escapeHtml(i18nT('tree:toolbar.displaySettings'))}" title="${escapeHtml(i18nT('tree:toolbar.displaySettings'))}">${icon.slidersHorizontal}</button>
            </div>
          </div>

            <section class="tree-canvas" tabindex="0" data-i18n-migrated aria-label="${escapeHtml(i18nT('tree:canvas.label'))}">
              <div class="tree-stage">
                <svg class="tree-lines" aria-hidden="true"></svg>
                <div data-tree-placeholders></div>
                <div data-tree-cards></div>
                <div data-tree-focus-controls></div>
              </div>
              <div class="tree-layout-status" role="status" hidden></div>
              <div class="tree-zoom">
                <button class="zoom-button" type="button" data-zoom="out" aria-label="${escapeHtml(i18nT('tree:canvas.zoomOut'))}">${icon.zoomOut}</button>
                <div class="zoom-value">${Math.round(state.treeZoom)}%</div>
                <button class="zoom-button" type="button" data-zoom="in" aria-label="${escapeHtml(i18nT('tree:canvas.zoomIn'))}">${icon.zoomIn}</button>
                <button class="zoom-button" type="button" data-zoom="fit" aria-label="${escapeHtml(i18nT('tree:canvas.fitTree'))}">${icon.home}</button>
                <button class="zoom-button" type="button" data-tree-fullscreen aria-label="${escapeHtml(fullscreenLabel)}" title="${escapeHtml(fullscreenLabel)}" aria-pressed="${treeFullscreenRuntime.requested ? 'true' : 'false'}">${treeFullscreenRuntime.requested ? icon.fullscreenExit : icon.expand}</button>
              </div>
            </section>
          </div>
        </div>
      `;
    let runtime = treeRenderRuntime;
    const mount = runtime?.projectId !== treeProjectId || !runtime.shell.isConnected || runtime.language !== state.language;
    if (mount)
    {
        disposeTreeRenderer();
        main.innerHTML = shellMarkup();
        const shell = main.querySelector('.tree-shell');
        const canvas = shell.querySelector('.tree-canvas');
        runtime = { projectId: treeProjectId, shell, canvas, stage: canvas.querySelector('.tree-stage'),
            workspace: shell.querySelector('.tree-workspace'), cards: canvas.querySelector('[data-tree-cards]'),
            placeholders: canvas.querySelector('[data-tree-placeholders]'), controls: canvas.querySelector('[data-tree-focus-controls]'),
            lines: canvas.querySelector('.tree-lines'), controller: new AbortController(), contentRevision: 0 };
        treeRenderRuntime = runtime;
        runtime.identityNameFitter = createTreeIdentityNameFitter(runtime.cards);
        bindTreeViewport(runtime);
        bindTreeRenderer(runtime);
    }
    runtime.language = state.language;
    for (const button of runtime.shell.querySelectorAll('[data-tree-view]'))
    {
        const active = button.dataset.treeView === treeViewState.orientation;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
        const label = i18nT({ vertical: 'tree:toolbar.verticalTree', horizontal: 'tree:toolbar.horizontalTree', fan: 'tree:toolbar.fan' }[button.dataset.treeView]);
        button.setAttribute('aria-label', label);
        button.title = label;
    }
    runtime.shell.querySelector('[data-tree-orientation]').value = treeViewState.orientation;
    runtime.shell.querySelector('.tree-people-status').textContent = familyPeopleCountLabel;
    treePerf.measure(trace, 'inspector', () => updateTreeInspector(runtime, selected));
    const status = runtime.canvas.querySelector('.tree-layout-status');
    const diagnostics = treeLayout?.diagnostics || [];
    status.hidden = Boolean(treeLayout && !diagnostics.length);
    // Retain disclosure state while the same request is displayed, not across projects.
    const expanded = runtime.diagnosticRequest === treeElkRequest && Boolean(status.querySelector('details')?.open);
    runtime.diagnosticRequest = treeElkRequest;
    const signature = JSON.stringify([state.language, diagnostics, Boolean(treeLayout), Boolean(treeElkRequest?.error)]);
    if (status.dataset.signature !== signature)
    {
        status.dataset.signature = signature;
        status.replaceChildren();
        if (diagnostics.length)
        {
            const details = document.createElement('details');
            details.open = expanded;
            const summary = document.createElement('summary');
            summary.textContent = i18nT('tree:layout.needsReview', { count: diagnostics.length });
            const list = document.createElement('ul');
            for (const diagnostic of diagnostics)
            {
                const item = document.createElement('li');
                const subject = document.createElement('strong');
                subject.textContent = treeLayoutDiagnosticSubject(diagnostic) || i18nT('tree:layout.treeLayout');
                subject.setAttribute('data-user-content', '');
                item.append(subject, document.createTextNode(' — ' + i18nT(`tree:layout.${diagnostic.reasonKey}`)));
                if (diagnostic.technical)
                {
                    const technical = document.createElement('small');
                    technical.textContent = diagnostic.technical;
                    item.append(technical);
                }
                list.append(item);
            }
            details.append(summary, list);
            status.append(details);
        }
        else if (!status.hidden)
        {
            status.textContent = i18nT(treeElkRequest?.error ? 'tree:layout.failed' : 'tree:layout.calculating');
            if (treeElkRequest?.error)
            {
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.className = 'button secondary';
                retry.dataset.treeRetryLayout = '';
                retry.textContent = i18nT('tree:layout.retry');
                status.append(retry);
            }
        }
    }
    runtime.stage.hidden = !treeLayout;
    if (!treeLayout)
    {
        clearTreePortraits(runtime);
        runtime.scene = null;
        if (runtime.stage.contains(document.activeElement)) runtime.canvas.focus({ preventScroll: true });
        if (trace)
        {
            treePerf.span(trace, 'renderSync', treePerf.now() - renderStarted);
            treePerf.mark(trace, 'pendingFeedback');
            if (treeElkRequest?.error) treePerf.finish(trace, 'failed');
            else if (treeElkRequest?.trace !== trace) treePerf.finish(trace, 'unchanged');
        }
        return;
    }
    runtime.contentRevision++;
    const orientationChanged = runtime.sceneOrientation !== treeLayout.orientation;
    runtime.sceneOrientation = treeLayout.orientation;
    runtime.scene = treePerf.measure(trace, 'scene', () => createTreeRenderScene(treeLayout));
    treePerf.count(trace, 'cards', runtime.scene.cards.length);
    treePerf.count(trace, 'placeholders', runtime.scene.placeholders.length);
    treePerf.count(trace, 'paths', runtime.scene.paths.length);
    treePerf.count(trace, 'diagnostics', diagnostics.length);
    treePerf.measure(trace, 'colors', () => refreshTreeColors(runtime));
    runtime.request = treeElkRequest;
    runtime.focusId = focusPersonId;
    runtime.ancestors = treeViewState.ancestorGenerations;
    runtime.descendants = treeViewState.descendantGenerations;
    runtime.cousins = treeViewState.showCousins;
    runtime.preferAdoptiveParents = treeViewState.preferAdoptiveParents;
    runtime.parentalFamilyRevision = treeViewState.parentalFamilyRevision;
    runtime.editRevision = projection.editRevision;
    runtime.stage.style.width = runtime.scene.width + 'px';
    runtime.stage.style.height = runtime.scene.height + 'px';
    runtime.lines.setAttribute('viewBox', '0 0 ' + runtime.scene.width + ' ' + runtime.scene.height);
    updateTreeViewportLimits(runtime);
    const centerTarget = state.treeCenterTargetId;
    state.treeCenterTargetId = '';
    const parentalAnchor = runtime.parentalAnchor;
    runtime.parentalAnchor = null;
    const anchoredCard = parentalAnchor && (runtime.scene.byOccurrence.get(parentalAnchor.occurrenceId)
        || runtime.scene.primaryByPerson.get(parentalAnchor.personId));
    if (anchoredCard)
    {
        const { x, y, k } = runtime.transform;
        setTreeViewport(runtime, x + (parentalAnchor.left - anchoredCard.bounds.left) * k,
            y + (parentalAnchor.top - anchoredCard.bounds.top) * k, k);
    }
    else if (centerTarget) centerTreeOnOccurrence(runtime.scene.primaryByPerson.get(centerTarget), false);
    else
    {
        const bookmark = [treeViewState.canvasScroll, treeViewState.orientationBookmarks.get(treeLayout.orientation)]
            .find(candidate => candidate?.key === runtime.request.key);
        if (bookmark && (orientationChanged || runtime.bookmark !== bookmark))
            restoreTreeCanvasScroll(bookmark);
        else if (orientationChanged || !runtime.hasScene)
            centerTreeOnOccurrence(runtime.scene.primaryByPerson.get(focusPersonId), false);
        runtime.bookmark = bookmark;
    }
    runtime.hasScene = true;
    runtime.performanceTrace = trace;
    flushTreeViewport(runtime);
    if (anchoredCard && parentalAnchor.restoreFocus)
        (runtime.controls.querySelector('[data-tree-parental-occurrence="' + CSS.escape(anchoredCard.id) + '"]')
            || runtime.canvas).focus({ preventScroll: true });
    runtime.performanceTrace = null;
    if (treeViewState.ancestryFocusReturn)
    {
        const occurrenceId = treeViewState.ancestryFocusReturn;
        const selector = '[data-tree-occurrence-id="' + CSS.escape(occurrenceId) + '"]';
        delete treeViewState.ancestryFocusReturn;
        if (!runtime.cards.querySelector(selector)) centerTreeOnOccurrence(runtime.scene.byOccurrence.get(occurrenceId));
        runtime.cards.querySelector(selector)?.focus({ preventScroll: true });
    }
    if (trace)
    {
        treePerf.span(trace, 'renderSync', treePerf.now() - renderStarted);
        treePerf.mark(trace, 'scenePublished');
        treePerf.finish(trace, 'completed');
        const scene = runtime.scene;
        requestAnimationFrame(() =>
        {
            if (treeRenderRuntime === runtime && runtime.scene === scene && !runtime.stage.hidden)
                treePerf.mark(trace, 'frameOpportunity');
        });
    }
}

function treeConnectorPath(points)
{
    const normalized = (points || [])
        .map(point => ({ x: Math.round(Number(point.x)), y: Math.round(Number(point.y)) }))
        .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
        .filter((point, index, list) => !index || point.x !== list[index - 1].x || point.y !== list[index - 1].y);
    if (normalized.length < 2) return '';
    return normalized.slice(1).reduce((path, point, index) =>
    {
        const previous = normalized[index];
        if (point.y === previous.y) return `${path} H${point.x}`;
        if (point.x === previous.x) return `${path} V${point.y}`;
        return `${path} L${point.x} ${point.y}`;
    }, `M${normalized[0].x} ${normalized[0].y}`);
}

function treePartnerConnectorClass(family)
{
    const type = String(family?.relationshipType || '').trim().toLowerCase();
    const status = String(family?.relationshipStatus || '').trim().toLowerCase();
    const dashed = ['separated', 'divorced'].includes(type)
        || ['separated', 'divorced'].includes(status);

    return dashed ? 'tree-line partner is-separated-or-divorced' : 'tree-line partner';
}

function renderTreeParentPlaceholder(placeholder, target = personById(placeholder.personId))
{
    const mother = placeholder.rel === 'mother';
    const displayLabel = i18nT(mother ? 'tree:placeholder.addMother' : 'tree:placeholder.addFather');
    const accessibleLabel = i18nT(mother ? 'tree:placeholder.addMotherFor' : 'tree:placeholder.addFatherFor',
        { name: treePersonDisplayNames(target).displayName });
    return `<button class="add-parent-card" type="button" style="left:${placeholder.x}px;top:${placeholder.y}px;--tree-placeholder-width:${placeholder.width}px;--tree-placeholder-height:${placeholder.height}px" data-person-id="${placeholder.personId}" data-add-relative="${placeholder.rel}" aria-label="${escapeHtml(accessibleLabel)}"><span><span class="add-plus">${icon.plus}</span><span class="add-label">${escapeHtml(displayLabel).replace(' ', '<br>')}</span></span></button>`;
}

// Diagnostics keep canonical subjects; names follow the current display language.
function treeLayoutDiagnosticSubject(diagnostic)
{
    return diagnostic.subjects.map(subject =>
    {
        const person = personById(subject.personId);
        const name = person ? treePersonDisplayNames(person).displayName : subject.personId;
        if (!subject.placeholderRel) return name;
        return i18nT(subject.placeholderRel === 'mother' ? 'tree:placeholder.addMother' : 'tree:placeholder.addFather') + ' — ' + name;
    }).join(' / ');
}

function renderTreeParentalControl(control)
{
    return `<button class="tree-parental-control" type="button" aria-haspopup="dialog" aria-expanded="false"
        aria-label="${escapeHtml(i18nT('tree:parental.families'))}" data-tree-parental-occurrence="${escapeHtml(control.personId)}"
        style="left:${control.x}px;top:${control.y}px;width:${control.width}px;height:${control.height}px">+${control.alternatives.length - 1}</button>`;
}

function openTreeParentalFamilies(anchor, runtime)
{
    const occurrenceId = anchor.dataset.treeParentalOccurrence;
    const control = runtime.scene.controls.find(item => item.personId === occurrenceId && item.parentalFamily);
    const card = runtime.scene.byOccurrence.get(occurrenceId);
    if (!control || !card) return;
    if (document.getElementById('projectMenu')?.classList.contains('tree-parental-picker'))
    {
        closeMenu();
        return;
    }
    closeMenu();
    const picker = document.createElement('div');
    picker.id = 'projectMenu';
    picker.className = 'menu-popover tree-parental-picker';
    picker.setAttribute('role', 'dialog');
    picker.setAttribute('aria-label', i18nT('tree:parental.families'));
    picker.setAttribute('data-i18n-migrated', '');
    const row = (id, label, active = false) => `<button class="tree-parental-choice" type="button"
        data-parental-family="${escapeHtml(id)}"${active ? ' aria-current="true"' : ''}>
        <span>${escapeHtml(label)}</span>${active ? icon.check : ''}</button>`;
    picker.innerHTML = control.alternatives.map(family => row(family.id,
        treeParentalFamilyLabel(family, control.canonicalPersonId, [family.left, family.right]),
        family.id === control.parentalFamily)).join('') + row('', i18nT('tree:parental.restoreDefault'));
    document.body.appendChild(picker);
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(360, window.innerWidth - 24);
    picker.style.width = width + 'px';
    picker.style.left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px';
    picker.style.top = Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - picker.offsetHeight - 12)) + 'px';
    const buttons = [...picker.querySelectorAll('button')];
    picker.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
            anchor.focus({ preventScroll: true });
        }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        {
            event.preventDefault();
            const index = buttons.indexOf(document.activeElement);
            buttons[(index + buttons.length + (event.key === 'ArrowDown' ? 1 : -1)) % buttons.length]?.focus();
        }
    });
    picker.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-parental-family]');
        if (!button || runtime !== treeRenderRuntime || runtime.projectId !== currentFamilyTreeProjectId()) return;
        const id = button.dataset.parentalFamily;
        const view = treeProjectViewState(runtime.projectId);
        const childId = control.canonicalPersonId;
        if (id && !centralFamilyRecords().some(family => family.id === id && family.projectId === runtime.projectId
            && family.childIds.includes(childId))) return;
        closeMenu();
        if (id) view.temporaryParentalFamilies.set(childId, id);
        else view.temporaryParentalFamilies.delete(childId);
        view.parentalFamilyRevision = (view.parentalFamilyRevision || 0) + 1;
        runtime.parentalAnchor = { occurrenceId, personId: childId, left: card.bounds.left, top: card.bounds.top, restoreFocus: true };
        renderFamilyTree();
    });
    bindMenuLifecycle(anchor, { ignoreScrollWithin: picker });
    (picker.querySelector('[aria-current="true"]') || buttons[0])?.focus({ preventScroll: true });
}

// Only unmodified seeded sample names are eligible for sample-catalog translation.
const treeSampleNameFields = ['prefix', 'first', 'middle', 'last', 'maiden', 'suffix'];

function treePersonHasSampleNames(person)
{
    return typeof isUnchangedBuiltInSampleField === 'function'
        && isUnchangedBuiltInSampleField('person', person, 'names', person?.projectId);
}

function treePersonDisplayNames(person)
{
    const names = person.names || {};
    // Gate each field by its own record: a derived spouse surname follows the
    // spouse's provenance even when the displayed person's names are authored.
    const derivesSampleSurname = !normalizeNameSegment(names.last) && Boolean(person.spouseSurnameOwner)
        && treePersonHasSampleNames(person.spouseSurnameOwner);
    const isSample = treePersonHasSampleNames(person) || derivesSampleSurname;
    const rawPrefix = normalizeNameSegment(names.prefix);
    const rawFirst = normalizeNameSegment(person.first || names.first);
    const rawMiddle = normalizeNameSegment(names.middle);
    const rawLast = normalizeNameSegment(names.last);
    const rawMaiden = normalizeNameSegment(names.maiden);
    const rawSuffix = normalizeNameSegment(names.suffix);
    const unnamed = !treeSampleNameFields.some(key => String(names[key] || '').trim());
    const raw = person.name || 'Unnamed person';
    // Generated fallback names are UI text, not stored person names.
    const unnamedLabel = !unnamed ? ''
        : raw === 'Unnamed person' ? peopleText('directory.unnamedPerson')
        : raw === 'Unknown father' ? peopleText('editor.unknownFather') : '';
    const localizeRu = isSample
        && typeof state !== 'undefined' && state?.language === 'ru'
        && typeof localizedBuiltInSampleField === 'function';

    if (!localizeRu)
    {
        const displayName = unnamedLabel || raw;
        const compactName = person.compactName && person.compactName !== raw ? person.compactName : displayName;
        const family = rawLast || rawMaiden;
        const shortenedGiven = typeof sceneShortenGivenAndMiddle === 'function'
            ? sceneShortenGivenAndMiddle(rawFirst, rawMiddle)
            : rawFirst;
        const identityName = shortenedGiven ? [shortenedGiven, family].filter(Boolean).join(' ') : compactName;
        return {
            displayName,
            compactName,
            givenName: rawFirst || compactName,
            identityName,
            identityGiven: shortenedGiven || rawFirst || compactName,
            identitySurname: shortenedGiven ? family : '',
            initials: treeCardInitials(person, value => value),
            chartName: person.chartName || displayName,
            chartMaiden: person.chartMaiden || ''
        };
    }

    const localizeSegment = (seg, value) =>
        value ? localizedBuiltInSampleField('person', person, `names.${seg}`, { projectId: person.projectId }) : '';
    const prefix = localizeSegment('prefix', rawPrefix);
    const given = localizeSegment('first', rawFirst);
    const middle = localizeSegment('middle', rawMiddle);
    let last = localizeSegment('last', rawLast);
    const maiden = localizeSegment('maiden', rawMaiden);
    const suffix = localizeSegment('suffix', rawSuffix);

    // Resolve derived spouse surname through its owning person record rather than string-parsing.
    if (!last && person.spouseSurnameOwner)
    {
        last = localizedBuiltInSampleField('person', person.spouseSurnameOwner, 'names.last', {
            projectId: person.spouseSurnameOwner.projectId
        }) || normalizeNameSegment(person.spouseSurnameOwner.names?.last);
    }

    const family = last || maiden;
    const core = [given, middle, last].filter(Boolean).join(' ');
    const isFemale = String(person.gender || '').toLocaleLowerCase() === 'female';
    const shouldShowMaiden = Boolean(
        maiden && (person.chartMaiden || (isFemale && maiden.toLocaleLowerCase() !== last.toLocaleLowerCase()))
    );
    const composedChartName = core
        ? [prefix, core, suffix].filter(Boolean).join(' ')
        : '';
    const composedDisplayName = core
        ? [prefix, shouldShowMaiden ? `${core} (${maiden})` : core, suffix].filter(Boolean).join(' ')
        : '';
    const displayName = unnamedLabel
        || (composedDisplayName || localizedBuiltInSampleField('person', person, 'fullName', { projectId: person.projectId }) || raw);
    const compactName = displayName;
    const shortenedGiven = typeof sceneShortenGivenAndMiddle === 'function'
        ? sceneShortenGivenAndMiddle(given, middle)
        : given;
    const identityName = shortenedGiven ? [shortenedGiven, family].filter(Boolean).join(' ') : compactName;
    return {
        displayName,
        compactName,
        givenName: given || compactName,
        identityName,
        identityGiven: shortenedGiven || given || compactName,
        identitySurname: shortenedGiven ? family : '',
        initials: treeCardInitials(person, value =>
            value === rawMaiden ? maiden
                : value === rawLast ? last
                    : value === rawFirst ? given
                        : value),
        chartName: person.chartName ? (composedChartName || displayName) : displayName,
        chartMaiden: person.chartMaiden ? maiden : ''
    };
}

function renderTreeFocusControl(control)
{
    const person = personById(control.canonicalPersonId || control.personId);
    if (!person) return '';
    const localizedName = treePersonDisplayNames(person).displayName;
    const accessibleLabel = i18nT('tree:card.focusBranch', { name: localizedName });
    const visibleLabel = i18nT('tree:card.focus');
    return `<button class="tree-focus-control" type="button" style="left:${control.x}px;top:${control.y}px" data-tree-card-focus="${escapeHtml(person.id)}" data-i18n-skip aria-label="${escapeHtml(accessibleLabel)}">${icon.focus}<span>${visibleLabel}</span></button>`;
}

function renderTreeNameWords(name, surname = false)
{
    return String(name ?? '').trim().split(/\s+/u).filter(Boolean)
        .map(word => `<span class="tree-name-word${surname ? ' tree-name-surname' : ''}">${escapeHtml(word)}</span>`).join(' ');
}

// The normal CSS word layout tries all complete words first. Only fit an
// omitted surname word into the last visible row if its prefix can fit.
function treeIdentitySurnameFit(name, width, style)
{
    const words = [...name.children];
    const lineHeight = parseFloat(style.lineHeight);
    const lines = Math.round(parseFloat(style.maxHeight) / lineHeight);
    if (!words.length || !width || !lineHeight || lines < 1) return null;
    const top = words[0].offsetTop;
    const omitted = words.findIndex(word => Math.round((word.offsetTop - top) / lineHeight) >= lines);
    if (omitted <= 0 || !words[omitted].classList.contains('tree-name-surname')) return null;
    const previous = words[omitted - 1];
    const word = words[omitted];
    const remaining = width - (previous.offsetLeft - name.offsetLeft + previous.offsetWidth)
        - parseFloat(style.columnGap) - 1;
    if (remaining <= 0) return null;
    // Leave room for at least the first complete grapheme and the ellipsis.
    const first = treeInitialSegmenter?.segment(word.textContent)[Symbol.iterator]().next().value?.segment
        || Array.from(word.textContent)[0] || '';
    if (!first) return null;
    const range = name.ownerDocument.createRange();
    range.setStart(word.firstChild, 0);
    range.setEnd(word.firstChild, first.length);
    const scale = name.getBoundingClientRect().width / width;
    const firstWidth = range.getBoundingClientRect().width / scale;
    if (remaining < firstWidth + parseFloat(style.fontSize)) return null;
    return { word, width: remaining };
}

function createTreeIdentityNameFitter(layer)
{
    if (typeof ResizeObserver !== 'function' || typeof MutationObserver !== 'function') return null;
    const fitted = new WeakMap();
    const selector = '.tree-name-identity';
    const resize = new ResizeObserver(entries =>
    {
        const changed = [];
        // Clear previous constraints as a batch before reading natural layout.
        for (const { target, contentRect } of entries)
        {
            if (!layer.contains(target)) continue;
            const style = getComputedStyle(target);
            const width = contentRect.width;
            const key = width + '|' + style.maxHeight + '|' + style.font;
            const previous = fitted.get(target);
            if (previous?.key === key) continue;
            previous?.word?.style.removeProperty('max-width');
            fitted.set(target, { key });
            if (width > 0) changed.push({ target, width, style });
        }
        // Batch reads before writes; transforms alone do not resize a name.
        const results = changed.map(({ target, width, style }) =>
            ({ target, fit: treeIdentitySurnameFit(target, width, style) }));
        for (const { target, fit } of results)
        {
            if (!fit) continue;
            fit.word.style.maxWidth = fit.width + 'px';
            fitted.get(target).word = fit.word;
        }
    });
    function visit(node, callback)
    {
        if (node.nodeType !== 1) return;
        if (node.matches(selector)) callback(node);
        node.querySelectorAll(selector).forEach(callback);
    }
    const mutations = new MutationObserver(records =>
    {
        for (const record of records)
        {
            record.removedNodes.forEach(node => visit(node, target =>
            {
                resize.unobserve(target);
                fitted.get(target)?.word?.style.removeProperty('max-width');
                fitted.delete(target);
            }));
            record.addedNodes.forEach(node => visit(node, target => resize.observe(target)));
        }
    });
    mutations.observe(layer, { childList: true, subtree: true });
    layer.querySelectorAll(selector).forEach(target => resize.observe(target));
    return { dispose() { mutations.disconnect(); resize.disconnect(); } };
}

function renderTreePersonCard(person)
{
    const personId = person.canonicalPersonId || person.id;
    const repeated = person.occurrenceCount > 1;
    const primary = person.primary !== false;
    const collapsed = repeated && person.hasParents && !person.expanded;
    const selected =
        personId
          === state.selectedPersonId;

    const focused =
        person.primary !== false && personId
          === treeProjectViewState()
              .focusPersonId;

    const { displayName, compactName, givenName, identityName, identityGiven, identitySurname, initials, chartName, chartMaiden } = treePersonDisplayNames(person);
    const identityWords = identitySurname
        ? renderTreeNameWords(identityGiven) + ' ' + renderTreeNameWords(identitySurname, true)
        : renderTreeNameWords(identityName);
    const dates = treeCardDatePresentation(person.birthFact, person.deathFact, person.status, state.language);
    const editLabel = i18nT('tree:card.editNamed', { name: displayName });
    const label = repeated
        ? i18nT('tree:card.occurrences', { name: displayName, count: person.occurrenceCount })
        : displayName;
    const count = String(person.occurrenceCount);
    const number = `×${escapeHtml(count)}`;
    const occurrenceBadge = collapsed && person.preferredContext
        ? `<button type="button" class="tree-occurrence-badge" data-tree-expand-ancestry aria-label="${escapeHtml(i18nT('tree:card.showAncestryHere'))}" title="${escapeHtml(i18nT('tree:card.showAncestryHere'))}">${number}</button>`
        : repeated ? `<span class="tree-occurrence-badge" ${person.hasParents && person.expanded ? `title="${escapeHtml(i18nT('tree:card.ancestryShownHere'))}"` : 'aria-hidden="true"'}>${number}</span>` : '';
    const focusBadge = focused && primary
        ? `<span class="tree-focus-badge" title="${escapeHtml(i18nT('tree:card.focusPerson'))}" aria-hidden="true">${icon.treeFocusBadge}</span>` : '';
    const centralPerson = typeof getPerson === 'function' ? getPerson(personId) || person : person;
    const hasPrimaryPhoto = Boolean(centralPerson?.primaryPhotoId && typeof getPhoto === 'function'
        && getPhoto(centralPerson.primaryPhotoId, { projectId: centralPerson.projectId }));
    const photoActionLabel = i18nT(hasPrimaryPhoto ? 'tree:card.changePhoto' : 'tree:card.addPhoto');
    const photoActionAria = i18nT(hasPrimaryPhoto ? 'tree:card.changePhotoFor' : 'tree:card.addPhotoFor', { name: displayName });

    return `
        <article
          class="
            tree-person-card
            ${treePersonGenderClass(person)}
            ${selected ? 'selected' : ''}
            ${focused ? 'is-focus-person' : ''}
            ${repeated ? 'has-tree-occurrences' : ''}
          "
          style="
            left:${person.layoutX}px;
            top:${person.layoutY}px;
            ${repeated ? `--tree-occurrence-digits: ${count.length};` : ''}
          "
          data-person-id="${escapeHtml(personId)}"
          data-tree-occurrence-id="${escapeHtml(person.id)}"
          data-tree-primary="${primary}"
          ${repeated && person.hasParents ? `data-tree-ancestry="${collapsed ? 'collapsed' : 'expanded'}"` : ''}
          tabindex="0"
          aria-label="${escapeHtml([label, ...dates].join(', '))}" data-i18n-skip
          ${
                focused && primary
                    ? 'aria-current="true"'
                    : ''
            }>

          ${focusBadge || occurrenceBadge ? `<div class="tree-card-badges">${focusBadge}${occurrenceBadge}</div>` : ''}
          <div class="tree-card-avatar-stack">
            <div class="person-avatar tree-avatar">
              <span class="person-avatar-initials tree-initial-pair" aria-hidden="true">${escapeHtml(initials.pair)}</span>
              <span class="person-avatar-initials tree-initial-single" aria-hidden="true">${escapeHtml(initials.single)}</span>
              <button
                class="person-photo-edit-button"
                type="button"
                data-person-photo-edit="${escapeHtml(personId)}"
                aria-label="${escapeHtml(photoActionAria)}"
                title="${escapeHtml(photoActionLabel)}">
                ${icon.camera || ''}
              </button>
            </div>
          </div>

          <div class="tree-card-content">
            <span class="tree-given-name tree-name-words" aria-hidden="true">${renderTreeNameWords(givenName)}</span>
            <span class="tree-label-initials" aria-hidden="true">${escapeHtml(initials.pair)}</span>
            <h3 class="tree-name tree-name-identity tree-name-words" title="${escapeHtml(displayName)}">${identityWords}</h3>
            <h3
              class="tree-name tree-name-full tree-name-words"
              title="${escapeHtml(displayName)}">

              ${renderTreeNameWords(chartName)}${chartMaiden ? `<span class="tree-maiden" title="${escapeHtml(chartMaiden)}">${renderTreeNameWords('(' + chartMaiden + ')')}</span>` : ''}
            </h3>

            <h3 class="tree-name tree-name-compact tree-name-words" title="${escapeHtml(displayName)}">${renderTreeNameWords(chartName)}${chartMaiden ? `<span class="tree-maiden" title="${escapeHtml(chartMaiden)}">${renderTreeNameWords('(' + chartMaiden + ')')}</span>` : ''}</h3>
            ${renderTreeCardDateLines(
                person
            )}
          </div>

          <div class="card-actions">
            <button
              class="card-action"
              type="button"
              data-card-edit="${escapeHtml(personId)}"
              aria-label="${escapeHtml(editLabel)}" title="${escapeHtml(i18nT('tree:card.edit'))}">

              ${icon.edit}
            </button>

            <button
              class="card-action"
              type="button"
              data-card-add="relative"
              aria-label="${escapeHtml(i18nT('tree:card.addRelative'))}" title="${escapeHtml(i18nT('tree:card.addRelative'))}">

              ${icon.plus}
            </button>
          </div>
        </article>
      `;
}

function treePersonGenderClass(person)
{
    const gender = String(person?.gender || '').toLowerCase();

    if (gender === 'female') return 'female';
    if (gender === 'male') return 'male';

    return 'unknown-gender';
}

const treeInitialSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;

function treeNameInitial(value)
{
    const text = normalizeNameSegment(value).toLocaleUpperCase();
    return treeInitialSegmenter?.segment(text)[Symbol.iterator]().next().value?.segment || Array.from(text)[0] || '';
}

function treeCardInitials(person, localize = value => value)
{
    const names = person.names || {};
    const initial = value => treeNameInitial(localize(normalizeNameSegment(value)));
    const given = initial(names.first || person.first);
    const family = initial(names.last || names.maiden);
    const single = given || family || initial(names.middle || names.prefix || names.suffix) || '?';
    return { single, pair: given && family ? given + family : single };
}

function treeCardDatePresentation(birth, death, status, language, compact = false)
{
    return scenePersonCardDates(birth, death, status, language, compact);
}

function renderTreeCardDateLines(person)
{
    const dates = compact => treeCardDatePresentation(person.birthFact, person.deathFact, person.status, state.language, compact)
        .map(line => '<span>' + escapeHtml(line) + '</span>').join('');
    return '<div class="tree-dates tree-dates-full" aria-hidden="true" data-i18n-skip>' + dates(false) + '</div>'
        + '<div class="tree-dates tree-dates-compact" aria-hidden="true" data-i18n-skip>' + dates(true) + '</div>';
}

