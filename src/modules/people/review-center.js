// People Review Center: Master-detail review queue, Filters popover (with Show dismissed),
// warning rule settings modal, side-by-side duplicate comparison, and retained DOM updates.

let peopleReviewUiState = {
    projectId: null,
    severity: 'all',
    showDismissed: false,
    ruleId: 'all',
    search: '',
    selectedId: '',
    groupOpenState: new Map(),
    listScrollTop: 0,
    pendingFocusId: ''
};

let activeReviewFilterPopover = null;

function closePeopleReviewFilterPopover(restoreFocus = false)
{
    if (!activeReviewFilterPopover) return;
    const { popover, anchor, cleanup } = activeReviewFilterPopover;
    activeReviewFilterPopover = null;
    cleanup?.();
    popover?.remove();
    if (anchor?.isConnected)
    {
        anchor.setAttribute('aria-expanded', 'false');
        if (restoreFocus) anchor.focus({ preventScroll: true });
    }
}

function syncPeopleReviewUiProject(projectId = currentProjectId())
{
    if (peopleReviewUiState.projectId === projectId) return;
    closePeopleReviewFilterPopover(false);
    peopleReviewUiState = {
        projectId,
        severity: 'all',
        showDismissed: false,
        ruleId: 'all',
        search: '',
        selectedId: '',
        groupOpenState: new Map(),
        listScrollTop: 0,
        pendingFocusId: ''
    };
    if (typeof state !== 'undefined') state.peopleReviewSearch = '';
}

function openPeopleReviewCenter({
    projectId = currentProjectId(),
    severity = 'all',
    ruleId = 'all',
    showDismissed = false,
    mode = 'active',
    search = '',
    findingId = ''
} = {})
{
    if (!projectId) return false;
    if (typeof appNavigationMarkIntent === 'function') appNavigationMarkIntent();
    if (!state.projectOpen || currentProjectId() !== projectId || state.activeModule !== 'People')
        navigateToProjectModule(projectId, 'People');
    syncPeopleReviewUiProject(projectId);
    peopleReviewUiState.severity = ['contradiction', 'warning'].includes(severity) ? severity : 'all';
    peopleReviewUiState.ruleId = PROJECT_INSIGHT_RULE_MAP.has(ruleId) ? ruleId : 'all';
    peopleReviewUiState.showDismissed = Boolean(showDismissed || mode === 'dismissed');
    peopleReviewUiState.search = String(search || '');
    state.peopleReviewSearch = peopleReviewUiState.search;
    if (findingId)
    {
        peopleReviewUiState.selectedId = findingId;
        peopleReviewUiState.pendingFocusId = findingId;
        const snap = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: true });
        const inDismissed = snap?.dismissedFindings?.find(f => f.id === findingId);
        if (inDismissed)
        {
            peopleReviewUiState.showDismissed = true;
            peopleReviewUiState.groupOpenState.set('__dismissed__', true);
        }
        else
        {
            const inActive = snap?.activeFindings?.find(f => f.id === findingId);
            if (inActive) peopleReviewUiState.groupOpenState.set(inActive.ruleId, true);
            else if (PROJECT_INSIGHT_RULE_MAP.has(peopleReviewUiState.ruleId))
                peopleReviewUiState.groupOpenState.set(peopleReviewUiState.ruleId, true);
        }
    }
    state.peopleView = 'directory';
    state.peopleSide = 'review';
    renderPeople();
    renderTopbar();
    return true;
}

function reviewCenterStatusInfo(snapshot)
{
    if (!snapshot) return { label: t('Checking project records...'), tone: 'updating' };
    if (snapshot.status === 'error') return { label: t('Review check failed'), tone: 'error' };
    if (!snapshot.hasCompletedScan) return { label: t('Checking project records...'), tone: 'updating' };
    if (snapshot.status === 'stale') return { label: t('Updating results...'), tone: 'updating' };
    return { label: t('Up to date'), tone: 'current' };
}

function reviewFindingMatchesQuery(finding, query)
{
    if (!query) return true;
    const formatted = typeof formatInsightFinding === 'function' ? formatInsightFinding(finding) : null;
    if (formatted?.searchText) return formatted.searchText.includes(query);
    return [
        finding.ruleTitle,
        finding.summary,
        ...(finding.evidence || []),
        ...(finding.affectedPersonIds || []).map(id => insightPersonLabel(getPerson(id)))
    ].join(' ').toLowerCase().includes(query);
}

function openReviewRulesModal(projectId = currentProjectId())
{
    const project = validProjectById(projectId);
    if (!project) return;
    const disabled = getProjectDisabledWarningRules(project);
    const contradictionRules = PROJECT_INSIGHT_RULES.filter(r => !r.toggleable);
    const warningRules = PROJECT_INSIGHT_RULES.filter(r => r.toggleable);

    openModal(`
        <div class="modal people-review-rules-modal" role="dialog" aria-modal="true" aria-labelledby="reviewRulesModalTitle">
          <div class="modal-header">
            <div>
              <h2 id="reviewRulesModalTitle">${escapeHtml(t('Review rules'))}</h2>
              <p>${escapeHtml(t('Choose which advisory warnings are active in this project. Contradictions remain enabled.'))}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(t('Close'))}">${icon.close}</button>
          </div>
          <div class="modal-body">
            <div class="people-rules-section">
              <h3>${escapeHtml(t('Warnings (toggleable per project)'))}</h3>
              <div class="people-rules-list">
                ${warningRules.map(rule =>
                {
                    const checked = !disabled.has(rule.id);
                    return `<label class="people-rule-toggle-row">
                      <span class="people-rule-toggle-copy">
                        <strong>${escapeHtml(t(rule.title))}</strong>
                        <span>${escapeHtml(t(rule.description))}</span>
                      </span>
                      <input type="checkbox" data-review-rule-toggle="${escapeHtml(rule.id)}" ${checked ? 'checked' : ''}>
                    </label>`;
                }).join('')}
              </div>
            </div>
            <div class="people-rules-section">
              <h3>${escapeHtml(t('Contradictions (always active)'))}</h3>
              <ul class="people-rules-readonly-list">
                ${contradictionRules.map(rule => `<li><strong>${escapeHtml(t(rule.title))}</strong><span>${escapeHtml(t(rule.description))}</span></li>`).join('')}
              </ul>
            </div>
          </div>
          <div class="modal-footer">
            <button class="button primary" type="button" data-close>${escapeHtml(t('Done'))}</button>
          </div>
        </div>
    `);

    modalBackdrop.querySelectorAll('[data-review-rule-toggle]').forEach(checkbox =>
    {
        checkbox.addEventListener('change', () =>
        {
            const ruleId = checkbox.dataset.reviewRuleToggle;
            setProjectWarningRuleEnabled(projectId, ruleId, checkbox.checked);
            if (state.peopleSide === 'review') renderPeopleReviewCenter();
        });
    });
}

function openReviewFilterPopover(anchor, projectId)
{
    if (activeReviewFilterPopover?.anchor === anchor)
    {
        closePeopleReviewFilterPopover(true);
        return;
    }
    closePeopleReviewFilterPopover(false);
    anchor.setAttribute('aria-expanded', 'true');

    const popover = document.createElement('div');
    popover.className = 'shared-filter-panel people-filter-popover people-review-filter-popover';
    popover.id = 'peopleReviewFilterPopover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', t('Filter review findings'));
    popover.innerHTML = `
        <div class="shared-filter-panel-header">
          <div>
            <h3>${escapeHtml(t('Filters'))}</h3>
            <p>${escapeHtml(t('Refine review items by severity or dismissal status.'))}</p>
          </div>
          <button class="control-icon-button shared-filter-panel-close" type="button" aria-label="${escapeHtml(t('Close'))}" data-review-filter-close>
            ${icon.close}
          </button>
        </div>
        <div class="people-filter-grid">
          <label class="app-review-filter-field">
            <span>${escapeHtml(t('Severity'))}</span>
            <select class="select" data-review-filter-severity aria-label="${escapeHtml(t('Filter by severity'))}">
              <option value="all" ${peopleReviewUiState.severity === 'all' ? 'selected' : ''}>${escapeHtml(t('All severities'))}</option>
              <option value="contradiction" ${peopleReviewUiState.severity === 'contradiction' ? 'selected' : ''}>${escapeHtml(t('Contradictions'))}</option>
              <option value="warning" ${peopleReviewUiState.severity === 'warning' ? 'selected' : ''}>${escapeHtml(t('Warnings'))}</option>
            </select>
          </label>
          <label class="app-review-filter-checkbox">
            <input type="checkbox" data-review-filter-dismissed ${peopleReviewUiState.showDismissed ? 'checked' : ''}>
            <span>${escapeHtml(t('Show dismissed'))}</span>
          </label>
        </div>
        <div class="people-filter-footer">
          <button class="button secondary" type="button" data-review-filter-reset>${escapeHtml(t('Reset'))}</button>
          <button class="button primary" type="button" data-review-filter-done>${escapeHtml(t('Done'))}</button>
        </div>
    `;
    document.body.appendChild(popover);

    const rect = anchor.getBoundingClientRect();
    const popWidth = Math.min(340, Math.max(0, window.innerWidth - 24));
    popover.style.position = 'fixed';
    popover.style.width = `${popWidth}px`;
    popover.style.maxHeight = `${Math.max(0, window.innerHeight - 24)}px`;
    popover.style.top = `${Math.max(12, Math.min(rect.bottom + 8, window.innerHeight - popover.offsetHeight - 12))}px`;
    popover.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - popWidth - 12))}px`;

    const onDocPointer = event =>
    {
        if (popover.contains(event.target) || anchor.contains(event.target)) return;
        closePeopleReviewFilterPopover(false);
    };
    const onKeyDown = event =>
    {
        if (event.key === 'Escape')
        {
            event.preventDefault();
            closePeopleReviewFilterPopover(true);
        }
    };
    document.addEventListener('pointerdown', onDocPointer, true);
    document.addEventListener('keydown', onKeyDown, true);
    activeReviewFilterPopover = {
        anchor,
        popover,
        cleanup()
        {
            document.removeEventListener('pointerdown', onDocPointer, true);
            document.removeEventListener('keydown', onKeyDown, true);
        }
    };

    popover.querySelector('[data-review-filter-close]')?.addEventListener('click', () => closePeopleReviewFilterPopover(true));
    popover.querySelector('[data-review-filter-done]')?.addEventListener('click', () => closePeopleReviewFilterPopover(true));
    popover.querySelector('[data-review-filter-severity]')?.addEventListener('change', event =>
    {
        peopleReviewUiState.severity = ['contradiction', 'warning'].includes(event.target.value) ? event.target.value : 'all';
        renderPeopleReviewCenter();
    });
    popover.querySelector('[data-review-filter-dismissed]')?.addEventListener('change', event =>
    {
        peopleReviewUiState.showDismissed = Boolean(event.target.checked);
        if (peopleReviewUiState.showDismissed && !peopleReviewUiState.groupOpenState.has('__dismissed__'))
            peopleReviewUiState.groupOpenState.set('__dismissed__', true);
        renderPeopleReviewCenter();
    });
    popover.querySelector('[data-review-filter-reset]')?.addEventListener('click', () =>
    {
        peopleReviewUiState.severity = 'all';
        peopleReviewUiState.showDismissed = false;
        peopleReviewUiState.ruleId = 'all';
        closePeopleReviewFilterPopover(true);
        renderPeopleReviewCenter();
    });
}

function reviewPrimaryActionForFinding(finding)
{
    if (!finding) return null;
    if (finding.ruleId === 'potential-duplicate-people')
        return { kind: 'compare', label: t('Compare'), targetId: finding.id };
    const firstFamilyId = finding.targetRefs?.familyIds?.[0] || '';
    const liveIds = (finding.affectedPersonIds || []).filter(id => getPerson(id));
    if (firstFamilyId && liveIds.length)
        return { kind: 'rel', label: t('Manage relationships'), targetId: liveIds[0] };
    if (liveIds.length)
        return { kind: 'edit', label: t('Edit person'), targetId: liveIds[0] };
    return null;
}

function renderDuplicateComparisonCard(finding)
{
    const cmp = finding.duplicateComparison;
    if (!cmp) return '';
    const leftLive = getPerson(cmp.leftId);
    const rightLive = getPerson(cmp.rightId);
    const leftName = leftLive ? insightPersonLabel(leftLive) : cmp.leftName;
    const rightName = rightLive ? insightPersonLabel(rightLive) : cmp.rightName;
    const rows = [
        [t('Birth'), cmp.leftBirth || '—', cmp.rightBirth || '—'],
        [t('Death'), cmp.leftDeath || '—', cmp.rightDeath || '—'],
        [t('Birthplace'), cmp.leftBirthPlace || '—', cmp.rightBirthPlace || '—']
    ];
    return `
        <div class="people-review-compare-card">
          <h3>${escapeHtml(t('Side-by-side comparison'))}</h3>
          <table class="people-review-compare-table">
            <thead>
              <tr>
                <th></th>
                <th>${escapeHtml(leftName)}</th>
                <th>${escapeHtml(rightName)}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(([label, a, b]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(a)}</td><td>${escapeHtml(b)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
    `;
}

function renderPeopleReviewPersonCard(person, finding, primaryAction)
{
    const name = insightPersonLabel(person);
    const birth = typeof timelineYearFromValue === 'function' ? timelineYearFromValue(person.birth) : '';
    const death = typeof timelineYearFromValue === 'function' ? timelineYearFromValue(person.death) : '';
    const lifespan = [birth, death].filter(Boolean).join(' – ');
    return `
        <div class="people-review-person-card">
          ${renderPersonAvatar(person, 'small-avatar')}
          <div class="people-review-person-card-info">
            <strong>${escapeHtml(name)}</strong>
            ${lifespan ? `<span>${escapeHtml(lifespan)}</span>` : ''}
          </div>
          <button
            class="more-button people-review-person-more"
            type="button"
            data-review-person-menu="${escapeHtml(person.id)}"
            aria-haspopup="menu"
            aria-expanded="false"
            aria-label="${escapeHtml(t('Actions for'))} ${escapeHtml(name)}">
            ${icon.more}
          </button>
        </div>
    `;
}

function openReviewPersonActionsMenu(personId, finding, primaryAction, anchor)
{
    const currentMenu = document.getElementById('projectMenu');
    if (currentMenu?.classList.contains('people-review-action-menu')
        && currentMenu.dataset.personId === personId
        && (menuLifecycleAnchor === anchor || (anchor.id && menuLifecycleAnchor?.id === anchor.id)))
    {
        closeMenu();
        return;
    }
    closeMenu();
    closePeopleReviewFilterPopover(false);

    const person = getPerson(personId);
    if (!person || person.deleted || !anchor) return;

    const hasFamily = Boolean(finding?.targetRefs?.familyIds?.length);
    const skipEdit = primaryAction?.kind === 'edit' && primaryAction.targetId === person.id;
    const skipRel = primaryAction?.kind === 'rel' && primaryAction.targetId === person.id;
    const name = insightPersonLabel(person);

    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu people-review-action-menu';
    menu.id = 'projectMenu';
    menu.dataset.personId = personId;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `${t('Actions for')} ${name}`);
    menu.innerHTML = `
        ${skipEdit ? '' : `<button type="button" role="menuitem" data-review-menu-action="edit">${escapeHtml(t('Edit person'))}</button>`}
        ${hasFamily && !skipRel ? `<button type="button" role="menuitem" data-review-menu-action="rel">${escapeHtml(t('Manage relationships'))}</button>` : ''}
        <button type="button" role="menuitem" data-review-menu-action="profile">${escapeHtml(t('Open profile'))}</button>
        <button type="button" role="menuitem" data-review-menu-action="tree">${escapeHtml(t('Show in Family Tree'))}</button>
    `;

    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, anchor);

    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-review-menu-action]')?.dataset.reviewMenuAction;
        if (!action) return;
        closeMenu();
        const livePerson = getPerson(personId);
        if (!livePerson || livePerson.deleted) return;
        if (action === 'edit')
        {
            openEditPersonModal?.(livePerson.id);
        }
        else if (action === 'rel')
        {
            openManageRelationshipsModal?.(livePerson.id, 'people');
        }
        else if (action === 'profile')
        {
            if (typeof appNavigationMarkIntent === 'function') appNavigationMarkIntent();
            openPeopleProfileFromRow?.(livePerson.id);
        }
        else if (action === 'tree')
        {
            if (typeof appNavigationMarkIntent === 'function') appNavigationMarkIntent();
            showPersonInFamilyTree?.(livePerson.id);
        }
    });

    bindMenuLifecycle(anchor);
}

function renderPeopleReviewInspector(finding, projectId)
{
    const collapsed = Boolean(state.peopleReviewInspectorCollapsed);
    if (collapsed)
    {
        return `<aside class="app-review-inspector people-review-inspector collapsed" aria-label="${escapeHtml(t('Collapsed review details'))}">
            <button class="people-collapse-button people-sidebar-toggle-icon people-sidebar-toggle-restore" type="button" id="restoreReviewInspector" data-review-inspector-toggle aria-label="${escapeHtml(t('Show details sidebar'))}" title="${escapeHtml(t('Show details sidebar'))}">
              ${icon.doublechevronSidebar}
            </button>
        </aside>`;
    }

    const collapseBtn = `
        <button class="people-collapse-button people-sidebar-toggle-icon" type="button" id="collapseReviewInspector" data-review-inspector-toggle aria-label="${escapeHtml(t('Hide details sidebar'))}" title="${escapeHtml(t('Hide details sidebar'))}">
          ${icon.doublechevronSidebar}
        </button>`;

    if (!finding)
    {
        return `<aside class="app-review-inspector people-review-inspector" aria-label="${escapeHtml(t('Finding details'))}">
            <div class="app-review-inspector-toolbar">${collapseBtn}</div>
            <div class="app-review-inspector-body">
              <p class="panel-muted">${escapeHtml(t('Select a finding to inspect recorded evidence and actions.'))}</p>
            </div>
        </aside>`;
    }

    const formatted = typeof formatInsightFinding === 'function' ? formatInsightFinding(finding) : null;
    const isDismissed = Boolean(finding.dismissal);
    const sevClass = finding.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
    const sevLabel = finding.severity === 'contradiction' ? t('Contradiction') : t('Warning');
    const affectedPeople = (finding.affectedPersonIds || []).map(id => getPerson(id)).filter(Boolean);
    const action = isDismissed ? null : reviewPrimaryActionForFinding(finding);
    const primaryAction = action?.kind === 'compare' ? null : action;

    const toolbar = `<div class="app-review-inspector-toolbar has-severity">
        ${collapseBtn}
        <span class="app-review-toolbar-severity ${sevClass}">
          ${icon.warning || ''}
          <span>${escapeHtml(sevLabel)}</span>
        </span>
    </div>`;

    return `
        <aside class="app-review-inspector people-review-inspector" aria-label="${escapeHtml(t('Finding details'))}">
          ${toolbar}
          <div class="app-review-inspector-body">
            <div class="app-review-inspector-summary">
              <h2>${escapeHtml(formatted ? formatted.ruleTitle : t(finding.ruleTitle))}</h2>
              <p>${escapeHtml(formatted ? formatted.summary : finding.summary)}</p>
            </div>
            <div class="app-review-inspector-section">
              <h3>${escapeHtml(t('Recorded evidence'))}</h3>
              <ul class="people-review-evidence-list">
                ${(formatted ? formatted.evidenceLines : finding.evidence).map(line => `<li>${escapeHtml(line)}</li>`).join('')}
              </ul>
            </div>
            ${renderDuplicateComparisonCard(finding)}
            ${primaryAction ? `<div class="people-review-primary-action">${renderReviewActionMarkup(primaryAction, 'primary')}</div>` : ''}
            <div class="app-review-inspector-section">
              <h3>${escapeHtml(t('Open related records'))}</h3>
              <div class="people-review-target-cards">
                ${affectedPeople.map(person => renderPeopleReviewPersonCard(person, finding, primaryAction)).join('')}
              </div>
            </div>
            <div class="app-review-inspector-footer">
              ${isDismissed
                  ? `<button class="button secondary" type="button" data-review-restore="${escapeHtml(finding.dismissal?.id || finding.id)}">${escapeHtml(t('Restore finding'))}</button>`
                  : `<button class="button ghost app-review-quiet-button" type="button" data-review-dismiss="${escapeHtml(finding.id)}">${escapeHtml(t('Dismiss finding'))}</button>`}
            </div>
          </div>
        </aside>
    `;
}

function renderPeopleReviewZeroState(snapshot, hasQueryOrFilter)
{
    if (snapshot?.status === 'error')
    {
        return `<div class="app-review-empty-state is-error" role="status">
            <strong>${escapeHtml(t('Could not finish checking project records'))}</strong>
            <p>${escapeHtml(snapshot.error || t('Try refreshing the review check.'))}</p>
            <button class="button secondary" type="button" data-review-refresh>${escapeHtml(t('Retry'))}</button>
        </div>`;
    }
    if (!snapshot || !snapshot.hasCompletedScan)
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(t('Checking project records...'))}</strong>
            <p>${escapeHtml(t('Evaluating recorded dates, biological links, and potential duplicates.'))}</p>
        </div>`;
    }
    if (hasQueryOrFilter)
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(t('No matching review items'))}</strong>
            <p>${escapeHtml(t('Try clearing your search or filters.'))}</p>
            <button class="button secondary" type="button" data-review-clear-filters>${escapeHtml(t('Clear search and filters'))}</button>
        </div>`;
    }
    if (snapshot.status !== 'current')
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(t('Updating results...'))}</strong>
            <p>${escapeHtml(t('Evaluating recorded dates, biological links, and potential duplicates.'))}</p>
        </div>`;
    }
    const disabledCount = snapshot.counts?.disabledRules || 0;
    const dismissedCount = snapshot.counts?.dismissed || 0;
    const qualifiers = [];
    if (disabledCount > 0) qualifiers.push(t('{count} warning rule(s) disabled').replace('{count}', String(disabledCount)));
    if (dismissedCount > 0) qualifiers.push(t('{count} dismissed').replace('{count}', String(dismissedCount)));
    return `<div class="app-review-empty-state is-positive" role="status">
        <strong>${escapeHtml(t('No inconsistencies detected'))}</strong>
        <p>${escapeHtml(t('Checked all enabled rules against recorded dates and explicit biological links.'))}${qualifiers.length ? ` (${escapeHtml(qualifiers.join(' · '))})` : ''}</p>
    </div>`;
}

function renderReviewFindingRow(item, selectedId, inDismissedGroup = false)
{
    const formatted = typeof formatInsightFinding === 'function'
        ? formatInsightFinding(item)
        : { leadTitle: item.summary, roleLabel: '', subtitle: (item.evidence || []).slice(0, 2).join(' · ') };
    const isSelected = item.id === selectedId;
    const primary = renderReviewRowActionMarkup(item, inDismissedGroup);
    const sevBadge = inDismissedGroup
        ? `<span class="app-review-severity ${item.severity === 'contradiction' ? 'is-contradiction' : 'is-warning'}">${escapeHtml(item.severity === 'contradiction' ? t('Contradiction') : t('Warning'))}</span>`
        : '';
    return `<div class="app-review-list-row ${isSelected ? 'active' : ''}" role="listitem" tabindex="0" data-review-select="${escapeHtml(item.id)}" ${isSelected ? 'aria-current="true"' : ''}>
        <div class="app-review-row-info">
          <div class="app-review-row-head">
            <span class="app-review-row-title">${escapeHtml(formatted.leadTitle)}</span>
            ${sevBadge}
            ${formatted.roleLabel ? `<span class="app-review-row-role">${escapeHtml(formatted.roleLabel)}</span>` : ''}
          </div>
          <span class="app-review-row-evidence">${escapeHtml(formatted.subtitle)}</span>
        </div>
        <div class="app-review-row-actions">
          ${primary ? `<span class="people-review-queue-primary">${primary}</span>` : ''}
          ${inDismissedGroup
              ? `<button class="button secondary small" type="button" data-review-restore="${escapeHtml(item.dismissal?.id || item.id)}">${escapeHtml(t('Restore'))}</button>`
              : `<button class="button ghost small app-review-quiet-button" type="button" data-review-dismiss="${escapeHtml(item.id)}">${escapeHtml(t('Dismiss'))}</button>`}
          ${isSelected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>` : ''}
        </div>
    </div>`;
}

function renderReviewRowActionMarkup(item, inDismissedGroup)
{
    if (inDismissedGroup) return '';
    return renderReviewActionMarkup(reviewPrimaryActionForFinding(item));
}

function renderReviewActionMarkup(action, style = 'secondary small')
{
    if (!action) return '';
    if (action.kind === 'compare')
        return `<button class="button secondary small" type="button" data-review-compare="${escapeHtml(action.targetId)}">${escapeHtml(action.label)}</button>`;
    if (action.kind === 'rel')
        return `<button class="button ${style}" type="button" data-review-manage-rel="${escapeHtml(action.targetId)}">${escapeHtml(action.label)}</button>`;
    return `<button class="button ${style}" type="button" data-review-edit-person="${escapeHtml(action.targetId)}">${escapeHtml(action.label)}</button>`;
}

function computePeopleReviewViewData(projectId)
{
    const snapshot = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: true });
    const searchVal = String(state.peopleReviewSearch ?? peopleReviewUiState.search ?? '');
    peopleReviewUiState.search = searchVal;
    const query = searchVal.trim().toLowerCase();

    const matchesFilter = finding =>
    {
        if (peopleReviewUiState.severity !== 'all' && finding.severity !== peopleReviewUiState.severity) return false;
        if (peopleReviewUiState.ruleId !== 'all' && finding.ruleId !== peopleReviewUiState.ruleId) return false;
        return reviewFindingMatchesQuery(finding, query);
    };

    const activeSource = snapshot?.activeFindings || [];
    const dismissedSource = peopleReviewUiState.showDismissed ? (snapshot?.dismissedFindings || []) : [];
    const filteredActive = activeSource.filter(matchesFilter);
    const filteredDismissed = dismissedSource.filter(matchesFilter);
    const visibleAll = [...filteredActive, ...filteredDismissed];

    return { snapshot, query, activeSource, filteredActive, filteredDismissed, visibleAll };
}

function selectPeopleReviewFinding(findingId, { openMobileDetails = false } = {})
{
    const projectId = currentProjectId();
    const { visibleAll } = computePeopleReviewViewData(projectId);
    const finding = visibleAll.find(item => item.id === findingId);
    if (!finding) return false;
    peopleReviewUiState.selectedId = findingId;

    main.querySelectorAll('.app-review-list-row[data-review-select]').forEach(row =>
    {
        const isCurrent = row.dataset.reviewSelect === findingId;
        row.classList.toggle('active', isCurrent);
        if (isCurrent) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
        row.querySelector('.mobile-item-details')?.remove();
        if (isCurrent)
        {
            row.querySelector('.app-review-row-actions')?.insertAdjacentHTML(
                'beforeend',
                `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(t('Details'))}">${icon.info}<span>${escapeHtml(t('Details'))}</span></button>`
            );
        }
    });

    const currentInspector = main.querySelector('.app-review-inspector');
    if (currentInspector)
    {
        const tpl = document.createElement('template');
        tpl.innerHTML = renderPeopleReviewInspector(finding, projectId).trim();
        const nextInspector = tpl.content.firstElementChild;
        if (nextInspector)
        {
            currentInspector.replaceWith(nextInspector);
            bindPeopleReviewInspector(projectId);
            localizeUI(nextInspector, { suppressObserverReplay: true });
        }
    }
    if (openMobileDetails && typeof openMobileSurface === 'function' && window.innerWidth <= 900)
        openMobileSurface('details');
    return true;
}

function renderPeopleReviewCenter(perfTrace = null)
{
    const projectId = currentProjectId();
    syncPeopleReviewUiProject(projectId);
    const prevList = main.querySelector('.app-review-list-panel');
    if (prevList) peopleReviewUiState.listScrollTop = prevList.scrollTop;

    const { snapshot, query, filteredActive, filteredDismissed, visibleAll } = computePeopleReviewViewData(projectId);
    if (!visibleAll.some(item => item.id === peopleReviewUiState.selectedId))
        peopleReviewUiState.selectedId = visibleAll[0]?.id || '';
    const selectedFinding = visibleAll.find(item => item.id === peopleReviewUiState.selectedId) || null;

    // Group active findings by rule in canonical Contradictions-first order
    const groupsMap = new Map();
    for (const rule of PROJECT_INSIGHT_RULES) groupsMap.set(rule.id, { rule, items: [] });
    for (const finding of filteredActive) groupsMap.get(finding.ruleId)?.items.push(finding);
    const nonEmptyGroups = [...groupsMap.values()].filter(g => g.items.length > 0);

    const totalActiveCount = snapshot?.counts?.active || 0;
    const totalDismissedCount = snapshot?.counts?.dismissed || 0;
    const filterBadgeCount = (peopleReviewUiState.severity !== 'all' ? 1 : 0)
        + (peopleReviewUiState.showDismissed ? 1 : 0)
        + (peopleReviewUiState.ruleId !== 'all' ? 1 : 0);
    const hasFilter = Boolean(query || filterBadgeCount > 0);

    const activeGroupsHtml = nonEmptyGroups.map(({ rule, items }) =>
    {
        if (!peopleReviewUiState.groupOpenState.has(rule.id))
            peopleReviewUiState.groupOpenState.set(rule.id, rule.severity === 'contradiction' || nonEmptyGroups.length <= 3);
        const containsSelected = Boolean(selectedFinding && !selectedFinding.dismissal && items.some(i => i.id === selectedFinding.id));
        const isOpen = Boolean(query || containsSelected || peopleReviewUiState.groupOpenState.get(rule.id));
        const badgeClass = rule.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
        return `
            <details class="app-review-group" data-review-group="${escapeHtml(rule.id)}" ${isOpen ? 'open' : ''}>
              <summary>
                <strong>${escapeHtml(t(rule.title))}</strong>
                <span class="app-review-group-count ${badgeClass}">${items.length}</span>
              </summary>
              <div class="places-review-group-body">
                <p class="app-review-group-description">
                  ${icon.info}
                  <span>${escapeHtml(t(rule.description))}</span>
                </p>
                <div role="list">
                  ${items.map(item => renderReviewFindingRow(item, selectedFinding?.id, false)).join('')}
                </div>
              </div>
            </details>
        `;
    }).join('');

    let dismissedGroupHtml = '';
    if (peopleReviewUiState.showDismissed)
    {
        if (!peopleReviewUiState.groupOpenState.has('__dismissed__'))
            peopleReviewUiState.groupOpenState.set('__dismissed__', true);
        const containsSelected = Boolean(selectedFinding && selectedFinding.dismissal);
        const isOpen = Boolean(query || containsSelected || peopleReviewUiState.groupOpenState.get('__dismissed__'));
        dismissedGroupHtml = `
            <details class="app-review-group" data-review-group="__dismissed__" ${isOpen ? 'open' : ''}>
              <summary>
                <strong>${escapeHtml(t('Dismissed'))}</strong>
                <span class="app-review-group-count">${filteredDismissed.length}</span>
              </summary>
              <div class="places-review-group-body">
                <p class="app-review-group-description">
                  ${icon.info}
                  <span>${escapeHtml(t('Dismissed findings stay hidden from active counts unless their underlying facts change.'))}</span>
                </p>
                ${filteredDismissed.length
                    ? `<div role="list">${filteredDismissed.map(item => renderReviewFindingRow(item, selectedFinding?.id, true)).join('')}</div>`
                    : `<p class="places-review-group-empty">${escapeHtml(t('No dismissed findings match the current filter.'))}</p>`}
              </div>
            </details>
        `;
    }

    const listBodyHtml = (nonEmptyGroups.length > 0 || peopleReviewUiState.showDismissed)
        ? `${activeGroupsHtml}${dismissedGroupHtml}`
        : renderPeopleReviewZeroState(snapshot, hasFilter);

    const statusInfo = reviewCenterStatusInfo(snapshot);
    const resultCountLabel = !snapshot || !snapshot.hasCompletedScan
        ? ''
        : hasFilter
            ? t('Showing {shown} of {total} active').replace('{shown}', String(filteredActive.length)).replace('{total}', String(totalActiveCount))
                + (peopleReviewUiState.showDismissed ? ` · ${t('{count} dismissed').replace('{count}', String(filteredDismissed.length))}` : '')
            : t('{count} active').replace('{count}', String(totalActiveCount))
                + (totalDismissedCount > 0 ? ` · ${t('{count} dismissed').replace('{count}', String(totalDismissedCount))}` : '');

    const chips = [];
    const renderChip = (key, label) => `<span class="filter-chip active-filter-chip">
        <span class="active-filter-chip-copy">${escapeHtml(label)}</span>
        <button class="active-filter-chip-remove" type="button" data-review-clear-chip="${key}"
          aria-label="${escapeHtml(t('Remove filter'))}: ${escapeHtml(label)}"
          title="${escapeHtml(t('Remove filter'))}">${icon.close}</button>
    </span>`;
    if (peopleReviewUiState.severity !== 'all')
    {
        chips.push(renderChip('severity', t(peopleReviewUiState.severity === 'contradiction' ? 'Contradictions' : 'Warnings')));
    }
    if (peopleReviewUiState.ruleId !== 'all')
    {
        const ruleTitle = PROJECT_INSIGHT_RULE_MAP.get(peopleReviewUiState.ruleId)?.title || peopleReviewUiState.ruleId;
        chips.push(renderChip('ruleId', t(ruleTitle)));
    }
    if (peopleReviewUiState.showDismissed)
    {
        chips.push(renderChip('showDismissed', t('Show dismissed')));
    }

    const markup = `
        <div class="app-review-shell ${state.peopleReviewInspectorCollapsed ? 'inspector-collapsed' : ''}">
          <section class="app-review-main" aria-label="${escapeHtml(t('Review center'))}">
            <header class="app-review-head">
              <div class="app-review-title-wrap">
                <h1 class="app-page-title">${escapeHtml(t('Review center'))}</h1>
                <p class="app-review-title-meta">
                  <span>${escapeHtml(t('People and relationships that may need your attention.'))}</span>
                  <span class="app-review-freshness is-${statusInfo.tone}">${escapeHtml(statusInfo.label)}</span>
                </p>
              </div>
              <div class="app-review-head-actions">
                <button class="button secondary" type="button" data-review-refresh ${snapshot?.status === 'scanning' ? 'disabled' : ''}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v5h-5M20 10a8 8 0 1 0-.8 7"/></svg><span>${escapeHtml(t('Refresh'))}</span>
                </button>
                <button class="button secondary" type="button" data-review-open-rules>
                  <span>${escapeHtml(t('Review rules'))}</span>
                </button>
              </div>
            </header>

            <div class="app-review-controls">
              <div class="app-review-controls-left">
                <label class="app-search-field" aria-label="${escapeHtml(t('Search findings'))}">
                  ${icon.search}<input id="peopleReviewSearch" type="search" placeholder="${escapeHtml(t('Search review items...'))}" value="${escapeHtml(peopleReviewUiState.search)}">
                </label>
                <button
                  class="people-filter-button ${filterBadgeCount > 0 ? 'active' : ''}"
                  type="button"
                  id="peopleReviewFilterButton"
                  aria-haspopup="dialog"
                  aria-expanded="false">
                  <span class="people-filter-icon" aria-hidden="true">${filterBadgeCount > 0 ? icon.filterclear : icon.filter}</span>
                  <span>${escapeHtml(t('Filters'))}</span>
                  ${filterBadgeCount > 0 ? `<span class="people-filter-count">${filterBadgeCount}</span>` : ''}
                </button>
              </div>
              ${resultCountLabel ? `<div class="app-review-summary-meta" aria-live="polite">${escapeHtml(resultCountLabel)}</div>` : ''}
            </div>

            ${chips.length ? `<div class="people-filterbar app-review-active-filters">
              ${chips.join('')}
              <span class="active-filter-actions">
                <button class="text-action" type="button" data-review-clear-filters>${escapeHtml(t('Clear filters'))}</button>
              </span>
            </div>` : ''}

            ${(snapshot?.counts?.disabledRules || 0) > 0 ? `<div class="app-review-banner" role="status">
              <span>${escapeHtml(t('Some warning rules are disabled for this project.'))}</span>
              <button class="link" type="button" data-review-open-rules>${escapeHtml(t('Manage rules'))}</button>
            </div>` : ''}

            <div class="app-review-content">
              <div class="app-review-list-panel" role="region" aria-label="${escapeHtml(t('Consistency findings'))}">
                ${listBodyHtml}
              </div>
            </div>
          </section>

          ${renderPeopleReviewInspector(selectedFinding, projectId)}
        </div>
    `;

    replaceSharedSearchMarkup(main, markup);
    const listPanel = main.querySelector('.app-review-list-panel');
    if (listPanel && peopleReviewUiState.listScrollTop > 0)
        listPanel.scrollTop = peopleReviewUiState.listScrollTop;

    bindPeopleReviewCenter(projectId);

    const focusId = peopleReviewUiState.pendingFocusId;
    peopleReviewUiState.pendingFocusId = '';
    if (focusId)
    {
        const targetRow = main.querySelector(`.app-review-list-row[data-review-select="${CSS.escape(focusId)}"]`);
        targetRow?.scrollIntoView?.({ block: 'center' });
        targetRow?.focus?.({ preventScroll: true });
    }
}

function bindPeopleReviewInspector(projectId)
{
    const selectedFinding = computePeopleReviewViewData(projectId).visibleAll
        .find(item => item.id === peopleReviewUiState.selectedId) || null;
    const primaryAction = selectedFinding && !selectedFinding.dismissal
        ? reviewPrimaryActionForFinding(selectedFinding)
        : null;
    const inspectorPrimary = primaryAction?.kind === 'compare' ? null : primaryAction;

    main.querySelectorAll('[data-review-person-menu]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            openReviewPersonActionsMenu(btn.dataset.reviewPersonMenu, selectedFinding, inspectorPrimary, btn);
        })
    );
    main.querySelectorAll('[data-review-inspector-toggle]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            state.peopleReviewInspectorCollapsed = !state.peopleReviewInspectorCollapsed;
            renderPeopleReviewCenter();
            main.querySelector('[data-review-inspector-toggle]')?.focus();
        })
    );
    main.querySelectorAll('[data-review-dismiss]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (dismissProjectInsight(projectId, btn.dataset.reviewDismiss))
            {
                renderPeopleReviewCenter();
                const badge = sidebar.querySelector('[data-people-review-badge]');
                if (badge) updatePeopleReviewBadgeElement(badge);
            }
        })
    );
    main.querySelectorAll('[data-review-restore]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (restoreProjectInsight(projectId, btn.dataset.reviewRestore))
            {
                renderPeopleReviewCenter();
                const badge = sidebar.querySelector('[data-people-review-badge]');
                if (badge) updatePeopleReviewBadgeElement(badge);
            }
        })
    );
    main.querySelectorAll('[data-review-edit-person]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewEditPerson;
            if (id && getPerson(id)) openEditPersonModal?.(id);
        })
    );
    main.querySelectorAll('[data-review-open-profile]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewOpenProfile;
            if (!id || !getPerson(id)) return;
            if (typeof appNavigationMarkIntent === 'function') appNavigationMarkIntent();
            openPeopleProfileFromRow?.(id);
        })
    );
    main.querySelectorAll('[data-review-show-tree]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewShowTree;
            if (!id || !getPerson(id)) return;
            if (typeof appNavigationMarkIntent === 'function') appNavigationMarkIntent();
            showPersonInFamilyTree?.(id);
        })
    );
    main.querySelectorAll('[data-review-manage-rel]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewManageRel;
            if (id && getPerson(id)) openManageRelationshipsModal?.(id, 'people');
        })
    );
    bindToasts(main);
}

function bindPeopleReviewCenter(projectId)
{
    if (typeof bindSearchInput === 'function')
        bindSearchInput(main, '#peopleReviewSearch', 'peopleReviewSearch', renderPeopleReviewCenter);
    else
    {
        main.querySelector('#peopleReviewSearch')?.addEventListener('input', event =>
        {
            state.peopleReviewSearch = event.target.value;
            renderPeopleReviewCenter();
        });
    }

    main.querySelector('#peopleReviewFilterButton')?.addEventListener('click', event =>
        openReviewFilterPopover(event.currentTarget, projectId));

    main.querySelectorAll('[data-review-refresh]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            scheduleProjectInsightsScan(projectId, { reason: 'manual', preserveStale: true });
            renderPeopleReviewCenter();
        })
    );
    main.querySelectorAll('[data-review-open-rules]').forEach(btn =>
        btn.addEventListener('click', () => openReviewRulesModal(projectId))
    );
    main.querySelectorAll('[data-review-clear-chip]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const key = btn.dataset.reviewClearChip;
            if (key === 'severity') peopleReviewUiState.severity = 'all';
            else if (key === 'ruleId') peopleReviewUiState.ruleId = 'all';
            else if (key === 'showDismissed') peopleReviewUiState.showDismissed = false;
            renderPeopleReviewCenter();
        })
    );
    main.querySelectorAll('[data-review-clear-filters]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            state.peopleReviewSearch = '';
            peopleReviewUiState.search = '';
            peopleReviewUiState.severity = 'all';
            peopleReviewUiState.ruleId = 'all';
            peopleReviewUiState.showDismissed = false;
            renderPeopleReviewCenter();
        })
    );
    main.querySelectorAll('[data-review-group]').forEach(details =>
    {
        details.addEventListener('toggle', () =>
        {
            peopleReviewUiState.groupOpenState.set(details.dataset.reviewGroup, details.open);
        });
    });
    main.querySelectorAll('[data-review-select]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            if (event.target.closest('button,input,select,a')) return;
            selectPeopleReviewFinding(row.dataset.reviewSelect);
        });
        row.addEventListener('keydown', event =>
        {
            if (!['Enter', ' '].includes(event.key) || event.target.closest('button,input,select,a')) return;
            event.preventDefault();
            selectPeopleReviewFinding(row.dataset.reviewSelect);
        });
    });
    main.querySelectorAll('[data-review-compare]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (state.peopleReviewInspectorCollapsed)
            {
                state.peopleReviewInspectorCollapsed = false;
                renderPeopleReviewCenter();
            }
            selectPeopleReviewFinding(btn.dataset.reviewCompare, { openMobileDetails: true });
        })
    );

    bindPeopleReviewInspector(projectId);
    localizeUI(main, { suppressObserverReplay: true });
}
