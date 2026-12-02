// People Review Center: Master-detail consistency review, warning toggles,
// side-by-side duplicate comparison, and evidence-aware Dismiss / Restore.

let peopleReviewUiState = {
    projectId: null,
    mode: 'active',
    severity: 'all',
    ruleId: 'all',
    search: '',
    selectedId: '',
    expandedGroups: new Set()
};

function syncPeopleReviewUiProject(projectId = currentProjectId())
{
    if (peopleReviewUiState.projectId === projectId) return;
    peopleReviewUiState = {
        projectId,
        mode: 'active',
        severity: 'all',
        ruleId: 'all',
        search: '',
        selectedId: '',
        expandedGroups: new Set()
    };
}

function openPeopleReviewCenter({
    projectId = currentProjectId(),
    severity = 'all',
    ruleId = 'all',
    mode = 'active',
    search = '',
    findingId = ''
} = {})
{
    if (!projectId) return false;
    if (!state.projectOpen || currentProjectId() !== projectId || state.activeModule !== 'People')
        navigateToProjectModule(projectId, 'People');
    syncPeopleReviewUiProject(projectId);
    peopleReviewUiState.mode = mode === 'dismissed' ? 'dismissed' : 'active';
    peopleReviewUiState.severity = ['contradiction', 'warning'].includes(severity) ? severity : 'all';
    peopleReviewUiState.ruleId = PROJECT_INSIGHT_RULE_MAP.has(ruleId) ? ruleId : 'all';
    peopleReviewUiState.search = String(search || '');
    if (findingId) peopleReviewUiState.selectedId = findingId;
    state.peopleView = 'directory';
    state.peopleSide = 'review';
    renderPeople();
    renderTopbar();
    return true;
}

function reviewCenterStatusLabel(snapshot)
{
    if (!snapshot || snapshot.status === 'idle') return t('Not checked yet');
    if (snapshot.status === 'scanning') return t('Checking project records...');
    if (snapshot.status === 'stale') return t('Updating results...');
    if (snapshot.status === 'error') return t('Review check failed');
    return t('Up to date');
}

function reviewFindingMatchesQuery(finding, query)
{
    if (!query) return true;
    const hay = [
        finding.ruleTitle,
        finding.summary,
        ...finding.evidence,
        ...(finding.affectedPersonIds || []).map(id => insightPersonLabel(getPerson(id)))
    ].join(' ').toLowerCase();
    return hay.includes(query);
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

function renderDuplicateComparisonCard(finding)
{
    const cmp = finding.duplicateComparison;
    if (!cmp) return '';
    const leftLive = getPerson(cmp.leftId);
    const rightLive = getPerson(cmp.rightId);
    const rows = [
        [t('Name'), cmp.leftName, cmp.rightName],
        [t('Birth'), cmp.leftBirth || '—', cmp.rightBirth || '—'],
        [t('Death'), cmp.leftDeath || '—', cmp.rightDeath || '—'],
        [t('Birthplace'), cmp.leftBirthPlace || '—', cmp.rightBirthPlace || '—']
    ];
    return `
        <div class="people-review-compare-card" data-i18n-skip>
          <h3>${escapeHtml(t('Side-by-side comparison'))}</h3>
          <table class="people-review-compare-table">
            <thead>
              <tr>
                <th></th>
                <th>${escapeHtml(cmp.leftName)}</th>
                <th>${escapeHtml(cmp.rightName)}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(([label, a, b]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(a)}</td><td>${escapeHtml(b)}</td></tr>`).join('')}
            </tbody>
          </table>
          <div class="people-review-compare-actions">
            ${leftLive ? `<button class="button secondary small" type="button" data-review-open-profile="${escapeHtml(leftLive.id)}">${escapeHtml(t('Open'))}: ${escapeHtml(cmp.leftName)}</button>` : ''}
            ${rightLive ? `<button class="button secondary small" type="button" data-review-open-profile="${escapeHtml(rightLive.id)}">${escapeHtml(t('Open'))}: ${escapeHtml(cmp.rightName)}</button>` : ''}
          </div>
        </div>
    `;
}

function renderPeopleReviewInspector(finding, projectId)
{
    if (!finding)
    {
        return `<aside class="people-review-inspector empty" aria-label="${escapeHtml(t('Finding details'))}">
            <p class="panel-muted">${escapeHtml(t('Select a finding to inspect recorded evidence and actions.'))}</p>
        </aside>`;
    }

    const isDismissed = peopleReviewUiState.mode === 'dismissed';
    const sevClass = finding.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
    const sevLabel = finding.severity === 'contradiction' ? t('Contradiction') : t('Warning');
    const affectedPeople = (finding.affectedPersonIds || []).map(id => getPerson(id)).filter(Boolean);
    const firstFamilyId = finding.targetRefs?.familyIds?.[0] || '';

    return `
        <aside class="people-review-inspector" aria-label="${escapeHtml(t('Finding details'))}">
          <div class="people-review-inspector-head">
            <span class="people-review-severity ${sevClass}">${escapeHtml(sevLabel)}</span>
            <h2>${escapeHtml(t(finding.ruleTitle))}</h2>
            <p data-i18n-skip>${escapeHtml(finding.summary)}</p>
          </div>
          <div class="people-review-inspector-section">
            <h3>${escapeHtml(t('Recorded evidence'))}</h3>
            <ul class="people-review-evidence-list" data-i18n-skip>
              ${finding.evidence.map(line => `<li>${escapeHtml(line)}</li>`).join('')}
            </ul>
          </div>
          ${renderDuplicateComparisonCard(finding)}
          <div class="people-review-inspector-section">
            <h3>${escapeHtml(t('Open related records'))}</h3>
            <div class="people-review-target-actions">
              ${affectedPeople.map(person => `
                <div class="people-review-person-actions">
                  <strong data-i18n-skip>${escapeHtml(insightPersonLabel(person))}</strong>
                  <div class="people-review-button-row">
                    <button class="button secondary small" type="button" data-review-edit-person="${escapeHtml(person.id)}">${escapeHtml(t('Edit person'))}</button>
                    <button class="button secondary small" type="button" data-review-open-profile="${escapeHtml(person.id)}">${escapeHtml(t('Profile'))}</button>
                    <button class="button secondary small" type="button" data-review-show-tree="${escapeHtml(person.id)}">${escapeHtml(t('Family Tree'))}</button>
                  </div>
                </div>
              `).join('')}
              ${firstFamilyId && affectedPeople.length ? `<button class="button secondary small" type="button" data-review-manage-rel="${escapeHtml(affectedPeople[0].id)}">${escapeHtml(t('Manage relationships'))}</button>` : ''}
            </div>
          </div>
          <div class="people-review-inspector-footer">
            ${isDismissed
                ? `<button class="button primary" type="button" data-review-restore="${escapeHtml(finding.dismissal?.id || finding.id)}">${escapeHtml(t('Restore finding'))}</button>`
                : `<button class="button secondary" type="button" data-review-dismiss="${escapeHtml(finding.id)}">${escapeHtml(t('Dismiss finding'))}</button>`}
          </div>
        </aside>
    `;
}

function renderPeopleReviewZeroState(snapshot, hasQueryOrFilter)
{
    if (snapshot?.status === 'error')
    {
        return `<div class="people-review-empty is-error" role="status">
            <strong>${escapeHtml(t('Could not finish checking project records'))}</strong>
            <p>${escapeHtml(snapshot.error || t('Try refreshing the review check.'))}</p>
            <button class="button secondary" type="button" data-review-refresh>${escapeHtml(t('Retry'))}</button>
        </div>`;
    }
    if (snapshot?.status === 'scanning' && !snapshot.rawFindings.length)
    {
        return `<div class="people-review-empty" role="status">
            <strong>${escapeHtml(t('Checking project records...'))}</strong>
            <p>${escapeHtml(t('Evaluating recorded dates, biological links, and potential duplicates.'))}</p>
        </div>`;
    }
    if (hasQueryOrFilter)
    {
        return `<div class="people-review-empty" role="status">
            <strong>${escapeHtml(t('No matching review items'))}</strong>
            <p>${escapeHtml(t('Try clearing your search or filters.'))}</p>
            <button class="button secondary" type="button" data-review-clear-filters>${escapeHtml(t('Clear search and filters'))}</button>
        </div>`;
    }
    if (peopleReviewUiState.mode === 'dismissed')
    {
        return `<div class="people-review-empty" role="status">
            <strong>${escapeHtml(t('No dismissed findings'))}</strong>
            <p>${escapeHtml(t('Dismissed findings stay recorded here unless their underlying facts change.'))}</p>
        </div>`;
    }
    const disabledCount = snapshot?.counts?.disabledRules || 0;
    const dismissedCount = snapshot?.counts?.dismissed || 0;
    const qualifiers = [];
    if (disabledCount > 0) qualifiers.push(t('{count} warning rule(s) disabled').replace('{count}', String(disabledCount)));
    if (dismissedCount > 0) qualifiers.push(t('{count} dismissed').replace('{count}', String(dismissedCount)));
    return `<div class="people-review-empty is-positive" role="status">
        <strong>${escapeHtml(t('No inconsistencies detected'))}</strong>
        <p>${escapeHtml(t('Checked all enabled rules against recorded dates and explicit biological links.'))}${qualifiers.length ? ` (${escapeHtml(qualifiers.join(' · '))})` : ''}</p>
    </div>`;
}

function renderPeopleReviewCenter(perfTrace = null)
{
    const projectId = currentProjectId();
    syncPeopleReviewUiProject(projectId);
    const snapshot = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: true });
    const sourceList = peopleReviewUiState.mode === 'dismissed'
        ? (snapshot?.dismissedFindings || [])
        : (snapshot?.activeFindings || []);
    const query = peopleReviewUiState.search.trim().toLowerCase();

    const filtered = sourceList.filter(finding =>
    {
        if (peopleReviewUiState.severity !== 'all' && finding.severity !== peopleReviewUiState.severity) return false;
        if (peopleReviewUiState.ruleId !== 'all' && finding.ruleId !== peopleReviewUiState.ruleId) return false;
        return reviewFindingMatchesQuery(finding, query);
    });

    if (!filtered.some(item => item.id === peopleReviewUiState.selectedId))
        peopleReviewUiState.selectedId = filtered[0]?.id || '';
    const selectedFinding = filtered.find(item => item.id === peopleReviewUiState.selectedId) || null;

    // Group filtered findings by rule in canonical Contradictions-first order
    const groupsMap = new Map();
    for (const rule of PROJECT_INSIGHT_RULES) groupsMap.set(rule.id, { rule, items: [] });
    for (const finding of filtered) groupsMap.get(finding.ruleId)?.items.push(finding);
    const nonEmptyGroups = [...groupsMap.values()].filter(g => g.items.length > 0);

    const enabledRulesCount = PROJECT_INSIGHT_RULES.length - (snapshot?.counts?.disabledRules || 0);
    const activeCount = snapshot?.counts?.active || 0;
    const dismissedCount = snapshot?.counts?.dismissed || 0;
    const hasFilter = Boolean(query || peopleReviewUiState.severity !== 'all' || peopleReviewUiState.ruleId !== 'all');

    const groupsHtml = nonEmptyGroups.length
        ? nonEmptyGroups.map(({ rule, items }) =>
        {
            const isOpen = query || peopleReviewUiState.expandedGroups.has(rule.id) || nonEmptyGroups.length <= 3;
            const badgeClass = rule.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
            return `
                <details class="places-review-group people-review-group" data-review-group="${escapeHtml(rule.id)}" ${isOpen ? 'open' : ''}>
                  <summary>
                    <strong>${escapeHtml(t(rule.title))}</strong>
                    <span class="places-review-group-count ${badgeClass}">${items.length}</span>
                  </summary>
                  <div class="places-review-group-body">
                    <p class="places-review-group-description">${escapeHtml(t(rule.description))}</p>
                    <div class="places-review-rows" role="list">
                      ${items.map(item =>
                      {
                          const isSelected = item.id === selectedFinding?.id;
                          return `<div class="places-list-row places-review-list-row people-review-row ${isSelected ? 'active' : ''}" role="listitem" tabindex="0" data-review-select="${escapeHtml(item.id)}" ${isSelected ? 'aria-current="true"' : ''}>
                            <div class="places-review-place-info">
                              <span class="people-review-row-summary" data-i18n-skip>${escapeHtml(item.summary)}</span>
                              <small data-i18n-skip>${escapeHtml(item.evidence.slice(0, 2).join(' · '))}</small>
                            </div>
                            <div class="places-review-row-actions">
                              ${peopleReviewUiState.mode === 'dismissed'
                                  ? `<button class="button secondary small" type="button" data-review-restore="${escapeHtml(item.dismissal?.id || item.id)}">${escapeHtml(t('Restore'))}</button>`
                                  : `<button class="button ghost small" type="button" data-review-dismiss="${escapeHtml(item.id)}">${escapeHtml(t('Dismiss'))}</button>`}
                            </div>
                          </div>`;
                      }).join('')}
                    </div>
                  </div>
                </details>
            `;
        }).join('')
        : renderPeopleReviewZeroState(snapshot, hasFilter);

    const markup = `
        <div class="people-review-shell ${selectedFinding ? 'has-selection' : ''}">
          <section class="people-review-main" aria-label="${escapeHtml(t('Review center'))}">
            <header class="places-page-head people-review-head">
              <div class="places-title">
                <h1 class="app-page-title">${escapeHtml(t('Review center'))}</h1>
                <p>${escapeHtml(reviewCenterStatusLabel(snapshot))}</p>
              </div>
              <div class="people-review-head-actions">
                <button class="button secondary" type="button" data-review-refresh ${snapshot?.status === 'scanning' ? 'disabled' : ''}>
                  ${icon.sync || ''}<span>${escapeHtml(t('Refresh'))}</span>
                </button>
                <button class="button secondary" type="button" data-review-open-rules>
                  <span>${escapeHtml(t('Review rules'))} (${enabledRulesCount}/${PROJECT_INSIGHT_RULES.length})</span>
                </button>
              </div>
            </header>

            <div class="people-review-controls">
              <div class="people-review-tabs" role="tablist">
                <button class="button ${peopleReviewUiState.mode === 'active' ? 'primary' : 'secondary'} small" type="button" role="tab" aria-selected="${peopleReviewUiState.mode === 'active'}" data-review-mode="active">
                  ${escapeHtml(t('Active'))} (${activeCount})
                </button>
                <button class="button ${peopleReviewUiState.mode === 'dismissed' ? 'primary' : 'secondary'} small" type="button" role="tab" aria-selected="${peopleReviewUiState.mode === 'dismissed'}" data-review-mode="dismissed">
                  ${escapeHtml(t('Dismissed'))} (${dismissedCount})
                </button>
              </div>

              <div class="people-review-filters">
                <select class="select" data-review-severity aria-label="${escapeHtml(t('Filter by severity'))}">
                  <option value="all" ${peopleReviewUiState.severity === 'all' ? 'selected' : ''}>${escapeHtml(t('All severities'))}</option>
                  <option value="contradiction" ${peopleReviewUiState.severity === 'contradiction' ? 'selected' : ''}>${escapeHtml(t('Contradictions'))}</option>
                  <option value="warning" ${peopleReviewUiState.severity === 'warning' ? 'selected' : ''}>${escapeHtml(t('Warnings'))}</option>
                </select>
                <select class="select" data-review-rule-filter aria-label="${escapeHtml(t('Filter by rule'))}">
                  <option value="all">${escapeHtml(t('All rules'))}</option>
                  ${PROJECT_INSIGHT_RULES.map(rule => `<option value="${escapeHtml(rule.id)}" ${peopleReviewUiState.ruleId === rule.id ? 'selected' : ''}>${escapeHtml(t(rule.title))}</option>`).join('')}
                </select>
                <label class="app-search-field" aria-label="${escapeHtml(t('Search findings'))}">
                  ${icon.search}<input id="peopleReviewSearch" type="search" placeholder="${escapeHtml(t('Search review items...'))}" value="${escapeHtml(peopleReviewUiState.search)}">
                </label>
              </div>
            </div>

            ${(snapshot?.counts?.disabledRules || 0) > 0 ? `<div class="people-review-notice" role="status">
              <span>${escapeHtml(t('Some warning rules are disabled for this project.'))}</span>
              <button class="link" type="button" data-review-open-rules>${escapeHtml(t('Manage rules'))}</button>
            </div>` : ''}

            <div class="people-review-content">
              <div class="places-list-panel places-review-list-panel" role="region" aria-label="${escapeHtml(t('Consistency findings'))}">
                ${groupsHtml}
              </div>
            </div>
          </section>

          ${renderPeopleReviewInspector(selectedFinding, projectId)}
        </div>
    `;

    replaceSharedSearchMarkup(main, markup);
    bindPeopleReviewCenter(projectId, snapshot);
}

function bindPeopleReviewCenter(projectId, snapshot)
{
    main.querySelector('[data-review-refresh]')?.addEventListener('click', () =>
    {
        scheduleProjectInsightsScan(projectId, { reason: 'manual', preserveStale: true });
        renderPeopleReviewCenter();
    });
    main.querySelectorAll('[data-review-open-rules]').forEach(btn =>
        btn.addEventListener('click', () => openReviewRulesModal(projectId))
    );
    main.querySelectorAll('[data-review-mode]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            peopleReviewUiState.mode = btn.dataset.reviewMode === 'dismissed' ? 'dismissed' : 'active';
            renderPeopleReviewCenter();
        })
    );
    main.querySelector('[data-review-severity]')?.addEventListener('change', event =>
    {
        peopleReviewUiState.severity = event.target.value;
        renderPeopleReviewCenter();
    });
    main.querySelector('[data-review-rule-filter]')?.addEventListener('change', event =>
    {
        peopleReviewUiState.ruleId = event.target.value;
        renderPeopleReviewCenter();
    });
    const searchInput = main.querySelector('#peopleReviewSearch');
    searchInput?.addEventListener('input', event =>
    {
        peopleReviewUiState.search = event.target.value;
        renderPeopleReviewCenter();
        const nextInput = main.querySelector('#peopleReviewSearch');
        if (nextInput)
        {
            nextInput.focus();
            const len = nextInput.value.length;
            nextInput.setSelectionRange?.(len, len);
        }
    });
    main.querySelector('[data-review-clear-filters]')?.addEventListener('click', () =>
    {
        peopleReviewUiState.search = '';
        peopleReviewUiState.severity = 'all';
        peopleReviewUiState.ruleId = 'all';
        renderPeopleReviewCenter();
    });
    main.querySelectorAll('[data-review-group]').forEach(details =>
    {
        details.addEventListener('toggle', () =>
        {
            if (details.open) peopleReviewUiState.expandedGroups.add(details.dataset.reviewGroup);
            else peopleReviewUiState.expandedGroups.delete(details.dataset.reviewGroup);
        });
    });
    main.querySelectorAll('[data-review-select]').forEach(row =>
    {
        row.addEventListener('click', event =>
        {
            if (event.target.closest('button,input,select,a')) return;
            peopleReviewUiState.selectedId = row.dataset.reviewSelect;
            renderPeopleReviewCenter();
        });
        row.addEventListener('keydown', event =>
        {
            if (!['Enter', ' '].includes(event.key) || event.target.closest('button')) return;
            event.preventDefault();
            peopleReviewUiState.selectedId = row.dataset.reviewSelect;
            renderPeopleReviewCenter();
        });
    });
    main.querySelectorAll('[data-review-dismiss]').forEach(btn =>
    {
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (dismissProjectInsight(projectId, btn.dataset.reviewDismiss))
            {
                renderPeopleReviewCenter();
                const badge = sidebar.querySelector('[data-people-review-badge]');
                if (badge) updatePeopleReviewBadgeElement(badge);
            }
        });
    });
    main.querySelectorAll('[data-review-restore]').forEach(btn =>
    {
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (restoreProjectInsight(projectId, btn.dataset.reviewRestore))
            {
                renderPeopleReviewCenter();
                const badge = sidebar.querySelector('[data-people-review-badge]');
                if (badge) updatePeopleReviewBadgeElement(badge);
            }
        });
    });
    main.querySelectorAll('[data-review-edit-person]').forEach(btn =>
        btn.addEventListener('click', () => openEditPersonModal?.(btn.dataset.reviewEditPerson))
    );
    main.querySelectorAll('[data-review-open-profile]').forEach(btn =>
        btn.addEventListener('click', () => openPeopleProfileFromRow?.(btn.dataset.reviewOpenProfile))
    );
    main.querySelectorAll('[data-review-show-tree]').forEach(btn =>
        btn.addEventListener('click', () => showPersonInFamilyTree?.(btn.dataset.reviewShowTree))
    );
    main.querySelectorAll('[data-review-manage-rel]').forEach(btn =>
        btn.addEventListener('click', () => openManageRelationshipsModal?.(btn.dataset.reviewManageRel, 'people'))
    );
    bindToasts(main);
    localizeUI(main, { suppressObserverReplay: true });
}
