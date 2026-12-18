// People review queue, inspector and warning settings.

let peopleReviewUiState = {
    projectId: null,
    search: '',
    selectedId: '',
    groupOpenState: new Map(),
    listScrollTop: 0,
    pendingFocusId: ''
};

const hiddenReviewNotices = new Map();

function syncPeopleReviewUiProject(projectId = currentProjectId())
{
    if (peopleReviewUiState.projectId === projectId) return;
    peopleReviewUiState = {
        projectId,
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
    ruleId = 'all',
    showDismissed = false,
    mode = 'active',
    search = '',
    findingId = ''
} = {})
{
    if (!projectId) return false;
    appNavigationMarkIntent();
    if (!state.projectOpen || currentProjectId() !== projectId || state.activeModule !== 'People')
        navigateToProjectModule(projectId, 'People');
    syncPeopleReviewUiProject(projectId);
    if (showDismissed || mode === 'dismissed') peopleReviewUiState.groupOpenState.set('__dismissed__', true);
    if (PROJECT_INSIGHT_RULE_MAP.has(ruleId)) peopleReviewUiState.groupOpenState.set(ruleId, true);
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
            peopleReviewUiState.groupOpenState.set('__dismissed__', true);
        }
        else
        {
            const inActive = snap?.activeFindings?.find(f => f.id === findingId);
            if (inActive) peopleReviewUiState.groupOpenState.set(inActive.ruleId, true);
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
    if (!snapshot) return { label: peopleText('review.checkingRecords'), tone: 'updating' };
    if (snapshot.status === 'error') return { label: peopleText('review.checkFailed'), tone: 'error' };
    if (!snapshot.hasCompletedScan) return { label: peopleText('review.checkingRecords'), tone: 'updating' };
    if (snapshot.status === 'stale' || snapshot.status === 'scanning') return { label: peopleText('review.updatingResults'), tone: 'updating' };
    return { label: '', tone: 'current' };
}

function reviewFindingMatchesQuery(finding, query)
{
    if (!query) return true;
    return formatInsightFinding(finding).searchText.includes(query);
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
              <h2 id="reviewRulesModalTitle">${escapeHtml(peopleText('review.rulesTitle'))}</h2>
              <p>${escapeHtml(peopleText('review.rulesDesc'))}</p>
            </div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button>
          </div>
          <div class="modal-body">
            <section class="people-rules-section" aria-labelledby="reviewRulesWarnings">
              <h3 id="reviewRulesWarnings">${escapeHtml(peopleText('review.warningsToggleable'))}</h3>
              <div class="people-rules-list">
                ${warningRules.map(rule =>
                {
                    const checked = !disabled.has(rule.id);
                    const id = `reviewRule-${escapeHtml(rule.id)}`;
                    return `<label class="people-rule-toggle-row">
                      <span class="people-rule-copy">
                        <strong id="${id}">${escapeHtml(peopleText(`review.findings.rules.${rule.id}.title`, { defaultValue: rule.title }))}</strong>
                        <span id="${id}-description">${escapeHtml(peopleText(`review.findings.rules.${rule.id}.description`, { defaultValue: rule.description }))}</span>
                      </span>
                      <input type="checkbox" data-review-rule-toggle="${escapeHtml(rule.id)}" aria-labelledby="${id}" aria-describedby="${id}-description" ${checked ? 'checked' : ''}>
                    </label>`;
                }).join('')}
              </div>
            </section>
            <details class="people-rules-section people-rules-disclosure">
              <summary>${escapeHtml(peopleText('review.contradictionsAlways'))}</summary>
              <ul class="people-rules-list">
                ${contradictionRules.map(rule => `<li class="people-rule-copy"><strong>${escapeHtml(peopleText(`review.findings.rules.${rule.id}.title`, { defaultValue: rule.title }))}</strong><span>${escapeHtml(peopleText(`review.findings.rules.${rule.id}.description`, { defaultValue: rule.description }))}</span></li>`).join('')}
              </ul>
            </details>
          </div>
          <div class="modal-footer">
            <button class="button primary" type="button" data-close>${escapeHtml(peopleText('common.done'))}</button>
          </div>
        </div>
    `);

    // A rule change redraws the page, so the button that opened the dialog may be gone.
    modalBackdrop.afterClose = () =>
    {
        if (document.activeElement === document.body)
            main.querySelector('.module-toolbar [data-review-open-rules]')?.focus({ preventScroll: true });
    };
    modalBackdrop.querySelectorAll('[data-review-rule-toggle]').forEach(checkbox =>
    {
        checkbox.addEventListener('change', () =>
        {
            const ruleId = checkbox.dataset.reviewRuleToggle;
            setProjectWarningRuleEnabled(projectId, ruleId, checkbox.checked);
            hiddenReviewNotices.delete(projectId);
            if (state.peopleSide === 'review') renderPeopleReviewCenter();
        });
    });
}

function reviewPrimaryActionForFinding(finding)
{
    if (!finding) return null;
    if (finding.ruleId === 'potential-duplicate-people')
        return { kind: 'compare', label: peopleText('review.compare'), targetId: finding.id };
    const firstFamilyId = finding.targetRefs?.familyIds?.[0] || '';
    const liveIds = (finding.affectedPersonIds || []).filter(id => getPerson(id));
    if (liveIds.length && (finding.ruleId.startsWith('biological-') || [
        'possible-posthumous-paternity', 'unusually-young-marriage-age', 'marriage-outside-lifespan',
        'death-before-birth', 'unusually-long-lifespan'
    ].includes(finding.ruleId)))
        return { kind: 'dates', label: peopleText('review.editDates'), targetId: finding.id };
    if (firstFamilyId && liveIds.length)
        return { kind: 'rel', label: peopleText('relationships.manageRelationships'), targetId: liveIds[0] };
    if (liveIds.length)
        return { kind: 'edit', label: peopleText('profile.editPerson'), targetId: liveIds[0] };
    return null;
}

function reviewProfileLink(person, { shared = false } = {})
{
    const years = [timelineYearFromValue(person.birth), timelineYearFromValue(person.death)];
    const name = peopleDisplayPersonName(person);
    const lifespan = years.filter(Boolean).join(' – ');
    return `<button type="button" class="review-profile" data-review-open-profile="${escapeHtml(person.id)}"
        title="${escapeHtml(peopleText('review.openProfile'))}">
        ${renderPersonAvatar(person, 'small-avatar')}
        <span class="people-review-person-card-info">
            <strong data-user-content>${escapeHtml(name)}</strong>
            ${lifespan || shared ? `<span class="review-profile-meta">
                ${lifespan ? `<span>${escapeHtml(lifespan)}</span>` : ''}
                ${shared ? `<span class="review-shared">${icon.link}${escapeHtml(peopleText('review.sharedRelative'))}</span>` : ''}
            </span>` : ''}
        </span>
    </button>`;
}

function reviewIdentity(person)
{
    const id = escapeHtml(person.id);
    const edit = escapeHtml(peopleText('profile.editPerson'));
    return `<div class="review-identity">
        ${reviewProfileLink(person)}
        <div class="review-person-links">
            <button type="button" data-review-open-profile="${id}">${escapeHtml(peopleText('review.profileLink'))}</button>
            <button type="button" data-review-show-tree="${id}">${escapeHtml(peopleText('review.treeLink'))}</button>
            <button type="button" data-review-edit-person="${id}" title="${edit}" aria-label="${edit}">${icon.edit}</button>
        </div>
    </div>`;
}

function reviewRelatives(person, index)
{
    const parents = getParents(person.id, index);
    return {
        parents,
        partners: uniquePeopleById(getPartnerRelationships(person.id, index)
            .map(family => index.lookupPerson(familyPartnerId(family, person.id)))),
        children: getChildren(person.id, index),
        siblings: getSiblings(person.id, index, parents)
    };
}

function renderReviewRelatives(left, right)
{
    return Object.keys(left).map(key =>
    {
        const a = left[key], b = right[key];
        if (!a.length && !b.length) return '';
        const ids = new Set(b.map(person => person.id));
        const shared = a.filter(person => ids.has(person.id));
        const paired = new Set(shared.map(person => person.id));
        const rest = [a, b].map(list => list.filter(person => !paired.has(person.id)));
        return `<section class="review-fact">
            <h4>${escapeHtml(peopleText(`relationships.${key}`))}</h4>
            ${shared.map(person => `<div class="review-pair">
                ${reviewProfileLink(person, { shared: true }).repeat(2)}
            </div>`).join('')}
            ${Array.from({ length: Math.max(...rest.map(list => list.length)) }, (_, row) => `<div class="review-pair">
                ${rest.map((list, side) =>
                {
                    if (list[row]) return reviewProfileLink(list[row]);
                    return row || [a, b][side].length ? '<span></span>'
                        : `<span class="review-missing">${escapeHtml(peopleText('review.notRecorded'))}</span>`;
                }).join('')}
            </div>`).join('')}
        </section>`;
    }).join('');
}

function renderDuplicateComparisonCard(finding)
{
    const cmp = finding.duplicateComparison;
    const left = getPerson(cmp.leftId), right = getPerson(cmp.rightId);
    if (!left || !right) return '';
    const index = projectFamilyIndex(acquireProjectReadModel(finding.projectId || currentProjectId()));
    const relatives = renderReviewRelatives(reviewRelatives(left, index), reviewRelatives(right, index));
    const place = (person, key) => peopleDisplayPlaceEvent('person', person, key + '.placeText',
        person[key]?.placeId, person[key]?.placeText || '');
    // Places are told apart by the rule the finding used, so "Pawford" and
    // "Pawford, UK", or a place and its alternative name, are not different.
    const places = { get: id => getPlace(id) };
    const samePlace = key => PersonIdentity.placesAgree(left[key], right[key], places);
    const rows = [
        [peopleText('profile.birthDate'), formatGenealogyDateLabel(left.birth), formatGenealogyDateLabel(right.birth)],
        [peopleText('profile.deathDate'), formatGenealogyDateLabel(left.death), formatGenealogyDateLabel(right.death)],
        [peopleText('common.birthPlace'), place(left, 'birth'), place(right, 'birth'), samePlace('birth')],
        [peopleText('common.deathPlace'), place(left, 'death'), place(right, 'death'), samePlace('death')]
    ];
    const facts = rows.map(([label, a, b, same = a === b]) =>
    {
        if (!a && !b) return '';
        const differs = a && b && !same;
        return `<section class="review-fact">
            <h4>${escapeHtml(label)}${differs ? `<span>${escapeHtml(peopleText('review.differentValue'))}</span>` : ''}</h4>
            <div class="review-pair ${differs ? 'differs' : ''}">
                ${[a, b].map(value => value ? `<span data-user-content>${escapeHtml(value)}</span>`
                    : `<span class="review-missing">${escapeHtml(peopleText('review.notRecorded'))}</span>`).join('')}
            </div>
        </section>`;
    }).join('');
    return `<div class="review-pair review-identities">${reviewIdentity(left)}${reviewIdentity(right)}</div>
        ${facts ? `<h3>${escapeHtml(peopleText('review.personalInfo'))}</h3>${facts}` : ''}
        ${relatives ? `<h3>${escapeHtml(peopleText('common.family'))}</h3>${relatives}` : ''}`;
}

function reviewMatchSummary(finding)
{
    const reasons = finding.evidenceTemplates.map(({ key }) => peopleText(`review.matches.${key}`));
    return peopleText('review.matchSummary', { reasons: new Intl.ListFormat(i18nLanguage()).format(reasons) });
}

function reviewDateTargets(projectId, finding)
{
    const [first, second] = finding.targetRefs.personIds.map(id => getPerson(id));
    if (!first || first.projectId !== projectId) return [];
    const vital = (record, key) => ({
        record, key, label: peopleText(`common.${key}`), name: peopleDisplayPersonName(record)
    });
    if (finding.ruleId === 'unusually-young-marriage-age' || finding.ruleId === 'marriage-outside-lifespan')
    {
        const family = centralFamilyRecords().find(item => item.id === finding.targetRefs.familyIds[0] && item.projectId === projectId);
        // The finding names the marriage by its timeline row, event-<family>-<event>.
        const event = family?.events?.find(item => item.gedcomTag === 'MARR' && item.id
            && `event-${family.id}-${item.id}` === finding.targetRefs.eventIds[0]);
        if (!event || ![family.partnerAId, family.partnerBId].includes(first.id)) return [];
        const spouse = getPerson(first.id === family.partnerAId ? family.partnerBId : family.partnerAId);
        return [
            vital(first, finding.summaryTemplate.key === 'marriageAfterDeathSummary' ? 'death' : 'birth'),
            { record: event, family, key: 'date', label: peopleText('review.marriageDate'),
                name: [first, spouse].filter(Boolean).map(p => peopleDisplayPersonName(p)).join(', ') }
        ];
    }
    if (finding.ruleId === 'death-before-birth' || finding.ruleId === 'unusually-long-lifespan')
        return [vital(first, 'birth'), vital(first, 'death')];
    if (!second || second.projectId !== projectId) return [];
    const death = ['biological-mother-deceased-before-childbirth', 'possible-posthumous-paternity'].includes(finding.ruleId);
    return [vital(first, death ? 'death' : 'birth'), vital(second, 'birth')];
}

function saveReviewDates(projectId, finding, fields)
{
    const live = reviewDateTargets(projectId, finding);
    if (currentProjectId() !== projectId || fields.some(({ record, key, original }, i) =>
        live[i]?.record !== record || JSON.stringify(record[key]) !== original))
    {
        showToast(peopleText('review.staleDates'));
        return;
    }
    const values = fields.map(field => collectGenealogyDateField(field.id));
    if (values.some(value => !value)) return;
    const pending = fields.map((field, i) => ({ ...field, value: values[i] })).filter(({ record, key, value }) =>
    {
        const initial = normalizeGenealogyDateInput(record[key]);
        return ['state', 'dateType', 'calendar', 'date', 'date2'].some(k => (initial[k] || '') !== (value[k] || ''));
    });
    if (!pending.length) return closeModal({ force: true });
    for (const { record, family, value, id } of pending)
    {
        const proposed = prop => pending.find(f => f.record === record && f.key === prop)?.value || record[prop];
        const end = family && partnerRelationshipStartEvent(family) === record && partnerRelationshipEndEvent(family);
        const invalid = family ? end && genealogyDateDefinitelyAfter(value, end.date)
            : genealogyDateDefinitelyAfter(proposed('birth'), proposed('death'));
        if (invalid)
        {
            const root = modalBackdrop.querySelector(`[data-genealogy-date-field="${id}"]`);
            setGenealogyDateFieldError(root, i18nT(family ? 'shared:dates.endBeforeStart' : 'shared:dates.deathBeforeBirth'));
            revealGenealogyDateError(modalBackdrop);
            return;
        }
    }

    const changes = new Map();
    const people = new Set();
    const familyIds = [];
    for (const { record, key, family, value } of pending)
    {
        // Copy only date components. Place, source and restriction fields belong to the record.
        record[key] = { ...record[key], ...eventDateFields(value) };
        if (family)
        {
            family.updatedAt = new Date().toISOString();
            familyIds.push(family.id);
            recordProjectMutation(changes, projectId, 'families');
        }
        else people.add(record);
    }
    for (const person of people)
    {
        updatePersonTimestamp(person);
        recordProjectMutation(changes, projectId, 'people');
        recordProjectActivity({ projectId, category: 'person', action: 'updated', module: 'People', targetId: person.id, targetType: 'person' });
    }
    rebuildSampleEventsAndPruneSourceLinks(changes);
    notifyProjectInsightsDirty(projectId, { personIds: [...people].map(p => p.id), familyIds });
    markPrototypeProjectsEdited(changes);
    closeModal({ force: true });
    renderActiveModulePreservingView();
}

function openReviewDates(projectId, finding)
{
    const fields = reviewDateTargets(projectId, finding).map((field, index) => ({
        ...field, id: `reviewDate${index}`, original: JSON.stringify(field.record[field.key])
    }));
    if (!fields.length) return showToast(peopleText('review.staleDates'));
    openModal(`<div class="modal review-comparison" role="dialog" aria-modal="true" aria-labelledby="reviewDatesTitle">
        <div class="modal-header">
            <h2 id="reviewDatesTitle">${escapeHtml(peopleText('review.editDates'))}</h2>
            <button type="button" class="close-button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body">
            <p class="review-dates-summary" data-user-content>${escapeHtml(formatInsightFinding(finding).summary)}</p>
            ${fields.map(field => `<section class="review-date">
                <strong data-user-content>${escapeHtml(field.name)}</strong>
                ${renderGenealogyDateField(field.id, field.label, field.record[field.key])}
            </section>`).join('')}
        </div>
        <div class="modal-footer">
            <button type="button" class="button secondary" data-close>${escapeHtml(peopleText('common.cancel'))}</button>
            <button type="button" class="button primary" data-save-review-dates>${escapeHtml(peopleText('review.saveDates'))}</button>
        </div>
    </div>`);
    bindGenealogyDateFields(modalBackdrop);
    modalBackdrop.querySelector('[data-save-review-dates]').addEventListener('click', () => saveReviewDates(projectId, finding, fields));
}

function openReviewComparison(projectId, finding)
{
    if (!finding || finding.dismissal) return;
    if (!finding.duplicateComparison) return openReviewDates(projectId, finding);
    const people = finding.affectedPersonIds.map(id => getPerson(id)).filter(Boolean);
    if (people.length !== 2) return;

    openModal(`<div class="modal review-comparison review-duplicates" role="dialog" aria-modal="true" aria-labelledby="reviewCompareTitle">
        <div class="modal-header">
            <div><h2 id="reviewCompareTitle">${escapeHtml(peopleText('review.comparePeople'))}</h2>
            <p>${escapeHtml(reviewMatchSummary(finding))}</p></div>
            <button type="button" class="close-button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body">
            ${renderDuplicateComparisonCard(finding)}
        </div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.close'))}</button>
            <button class="button primary" type="button" data-merge-people>${escapeHtml(peopleText('merge.open'))}</button>
            <button class="button primary" type="button" data-distinct>${escapeHtml(peopleText('review.different'))}</button>
        </div>
    </div>`);
    modalBackdrop.querySelectorAll('[data-review-edit-person], [data-review-open-profile], [data-review-show-tree]').forEach(button =>
        button.addEventListener('click', () =>
        {
            const { reviewEditPerson, reviewOpenProfile, reviewShowTree } = button.dataset;
            const id = reviewEditPerson || reviewOpenProfile || reviewShowTree;
            if (getPerson(id)?.projectId !== projectId || currentProjectId() !== projectId) return;
            closeModal();
            if (reviewEditPerson) return openEditPersonModal(id);
            appNavigationMarkIntent();
            if (reviewOpenProfile) openPeopleProfileFromRow(id);
            else showPersonInFamilyTree(id);
        }));
    modalBackdrop.querySelector('[data-merge-people]')?.addEventListener('click', () =>
        openPersonMergeModal(projectId, people[0].id, people[1].id));
    modalBackdrop.querySelector('[data-distinct]')?.addEventListener('click', () =>
    {
        closeModal();
        dismissReviewAndAdvance(projectId, finding.id);
    });
}

function renderPeopleReviewPersonCard(person)
{
    const name = peopleDisplayPersonName(person);
    return `<div class="people-review-person-card">
          ${reviewProfileLink(person)}
          <button
            class="more-button people-review-person-more"
            type="button"
            data-review-person-menu="${escapeHtml(person.id)}"
            aria-haspopup="menu"
            aria-expanded="false"
            aria-label="${escapeHtml(`${peopleText('common.actionsFor')} ${name}`)}">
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

    const person = getPerson(personId);
    if (!person || person.deleted || !anchor) return;

    const hasFamily = Boolean(finding?.targetRefs?.familyIds?.length);
    const skipEdit = primaryAction?.kind === 'edit' && primaryAction.targetId === person.id;
    const skipRel = primaryAction?.kind === 'rel' && primaryAction.targetId === person.id;
    const name = peopleDisplayPersonName(person);

    const menu = document.createElement('div');
    menu.className = 'menu-popover app-action-menu people-review-action-menu';
    menu.id = 'projectMenu';
    menu.dataset.personId = personId;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `${peopleText('common.actionsFor')} ${name}`);
    menu.innerHTML = renderActionMenuGroups([
        { items: [
            !skipEdit && { action: 'edit', icon: icon.edit, text: peopleText('profile.editPerson') },
            hasFamily && !skipRel && { action: 'rel', icon: icon.kinship, text: peopleText('relationships.manageRelationships') }
        ] },
        { items: [
            { action: 'profile', icon: icon.profile, text: peopleText('review.openProfile') },
            { action: 'tree', icon: icon.tree, text: peopleText('review.showInFamilyTree') }
        ] }
    ], 'data-review-menu-action');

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
            appNavigationMarkIntent();
            openPeopleProfileFromRow?.(livePerson.id);
        }
        else if (action === 'tree')
        {
            appNavigationMarkIntent();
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
        return `<aside class="app-review-inspector people-review-inspector collapsed" aria-label="${escapeHtml(peopleText('review.collapsedDetails'))}">
            <button class="people-collapse-button people-sidebar-toggle-icon people-sidebar-toggle-restore" type="button" id="restoreReviewInspector" data-review-inspector-toggle aria-label="${escapeHtml(peopleText('review.showDetailsSidebar'))}" title="${escapeHtml(peopleText('review.showDetailsSidebar'))}">
              ${icon.doublechevronSidebar}
            </button>
        </aside>`;
    }

    const collapseBtn = sidePanelPinButton('people-collapse-button people-sidebar-toggle-icon');

    const formatted = formatInsightFinding(finding);
    const isDismissed = Boolean(finding.dismissal);
    const sevClass = finding.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
    const sevLabel = finding.severity === 'contradiction'
        ? peopleText('review.contradiction')
        : peopleText('review.warning');
    const affectedPeople = (finding.affectedPersonIds || []).map(id => getPerson(id)).filter(Boolean);
    const primaryAction = isDismissed ? null : reviewPrimaryActionForFinding(finding);

    const toolbar = `<div class="app-review-inspector-toolbar has-severity">
        ${collapseBtn}
        <span class="app-review-toolbar-severity ${sevClass}">
          ${icon.warning || ''}
          <span>${escapeHtml(sevLabel)}</span>
        </span>
    </div>`;

    return `
        <aside class="app-review-inspector people-review-inspector side-panel" aria-label="${escapeHtml(peopleText('review.findingDetails'))}">
          ${toolbar}
          <div class="app-review-inspector-body">
            <h2 data-user-content>${escapeHtml(formatted.leadTitle)}</h2>
            <div class="app-review-inspector-summary review-notice ${sevClass}">
              <strong>${escapeHtml(formatted.ruleTitle)}</strong>
              <p data-user-content>${escapeHtml(formatted.summary)}</p>
              <div class="review-actions places-attention-actions">
                ${renderReviewActionMarkup(primaryAction, 'places-attention-fix')}
              ${isDismissed
                  ? `<button class="places-attention-dismiss" type="button" data-review-restore="${escapeHtml(finding.dismissal?.id || finding.id)}">${icon.undo}<span>${escapeHtml(peopleText('review.restoreFinding'))}</span></button>`
                  : `<button class="places-attention-dismiss" type="button" data-review-dismiss="${escapeHtml(finding.id)}">${icon.close}<span>${escapeHtml(peopleText('review.dismissFinding'))}</span></button>`}
              </div>
            </div>
            <div class="app-review-inspector-section">
              <h3>${escapeHtml(peopleText('review.recordedEvidence'))}</h3>
              <ul class="people-review-evidence-list">
                ${formatted.evidenceLines.map(line => `<li data-user-content>${escapeHtml(line)}</li>`).join('')}
              </ul>
            </div>

            <div class="app-review-inspector-section">
              <h3>${escapeHtml(peopleText('review.openRelatedRecords'))}</h3>
              <div class="people-review-target-cards">
                ${affectedPeople.map(renderPeopleReviewPersonCard).join('')}
              </div>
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
            <strong>${escapeHtml(peopleText('review.checkErrorTitle'))}</strong>
            <p>${escapeHtml(snapshot.error || peopleText('review.checkErrorDesc'))}</p>
            <button class="button secondary" type="button" data-review-refresh>${escapeHtml(peopleText('common.retry'))}</button>
        </div>`;
    }
    if (!snapshot || !snapshot.hasCompletedScan)
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(peopleText('review.checkingRecords'))}</strong>
            <p>${escapeHtml(peopleText('review.evaluatingDesc'))}</p>
        </div>`;
    }
    if (hasQueryOrFilter)
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(peopleText('review.noMatchingItems'))}</strong>
            <p>${escapeHtml(peopleText('review.noMatchingItemsDesc'))}</p>
            <button class="button secondary" type="button" data-review-clear-filters>${escapeHtml(peopleText('review.clearSearch'))}</button>
        </div>`;
    }
    if (snapshot.status !== 'current')
    {
        return `<div class="app-review-empty-state" role="status">
            <strong>${escapeHtml(peopleText('review.updatingResults'))}</strong>
            <p>${escapeHtml(peopleText('review.evaluatingDesc'))}</p>
        </div>`;
    }
    const disabledCount = snapshot.counts?.disabledRules || 0;
    const dismissedCount = snapshot.counts?.dismissed || 0;
    const qualifiers = [];
    if (disabledCount > 0) qualifiers.push(peopleText('review.disabledRulesCount', { count: disabledCount }));
    if (dismissedCount > 0) qualifiers.push(peopleText('review.dismissedCount', { count: dismissedCount }));
    return `<div class="app-review-empty-state is-positive" role="status">
        <strong>${escapeHtml(peopleText('review.noInconsistencies'))}</strong>
        <p>${escapeHtml(peopleText('review.noInconsistenciesDesc'))}${qualifiers.length ? ` (${escapeHtml(qualifiers.join(', '))})` : ''}</p>
    </div>`;
}

function renderReviewFindingRow(item, selectedId, inDismissedGroup = false)
{
    const formatted = formatInsightFinding(item);
    const isSelected = item.id === selectedId;
    const primary = renderReviewRowActionMarkup(item, inDismissedGroup);
    const sevBadge = inDismissedGroup
        ? `<span class="app-review-severity ${item.severity === 'contradiction' ? 'is-contradiction' : 'is-warning'}">${escapeHtml(item.severity === 'contradiction' ? peopleText('review.contradiction') : peopleText('review.warning'))}</span>`
        : '';
    return `<div class="app-review-list-row ${isSelected ? 'active' : ''}" role="listitem" tabindex="0" data-review-select="${escapeHtml(item.id)}" ${isSelected ? 'aria-current="true"' : ''}>
        <div class="app-review-row-info">
          <div class="app-review-row-head">
            <span class="app-review-row-title" data-user-content>${escapeHtml(formatted.leadTitle)}</span>
            ${sevBadge}
          </div>
          <span class="app-review-row-evidence" data-user-content>${escapeHtml(formatted.summary)}</span>
        </div>
        <div class="app-review-row-actions">
          ${primary}
          ${inDismissedGroup
              ? `<button class="button secondary" type="button" data-review-restore="${escapeHtml(item.dismissal?.id || item.id)}">${escapeHtml(peopleText('review.restore'))}</button>`
              : `<button class="button ghost app-review-quiet-button" type="button" data-review-dismiss="${escapeHtml(item.id)}">${escapeHtml(peopleText('review.dismiss'))}</button>`}
          ${isSelected ? `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(peopleText('review.details'))}">${icon.info}<span>${escapeHtml(peopleText('review.details'))}</span></button>` : ''}
        </div>
    </div>`;
}

function renderReviewRowActionMarkup(item, inDismissedGroup)
{
    if (inDismissedGroup) return '';
    return renderReviewActionMarkup(reviewPrimaryActionForFinding(item));
}

function renderReviewActionMarkup(action, className = 'button secondary')
{
    if (!action) return '';
    const [attribute, iconHtml] = {
        compare: ['data-review-compare', icon.people],
        dates: ['data-review-compare', icon.calendar],
        rel: ['data-review-manage-rel', icon.kinship],
        edit: ['data-review-edit-person', icon.edit]
    }[action.kind];
    return `<button class="${className}" type="button" ${attribute}="${escapeHtml(action.targetId)}">${iconHtml}<span>${escapeHtml(action.label)}</span></button>`;
}

function computePeopleReviewViewData(projectId)
{
    const snapshot = getProjectInsightsSnapshot(projectId, { scheduleIfMissing: true });
    const searchVal = String(state.peopleReviewSearch ?? peopleReviewUiState.search ?? '');
    peopleReviewUiState.search = searchVal;
    const query = searchVal.trim().toLowerCase();

    const matchesFilter = finding => reviewFindingMatchesQuery(finding, query);

    const activeSource = snapshot?.activeFindings || [];
    const dismissedSource = snapshot?.dismissedFindings || [];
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
                `<button class="mobile-item-details" type="button" data-mobile-open-details aria-label="${escapeHtml(peopleText('review.details'))}">${icon.info}<span>${escapeHtml(peopleText('review.details'))}</span></button>`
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
            bindPeopleReviewInspector(projectId, nextInspector);
        }
    }
    if (openMobileDetails && window.innerWidth <= BREAKPOINTS.tablet)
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

    const activeGroupsHtml = nonEmptyGroups.map(({ rule, items }, index) =>
    {
        if (!peopleReviewUiState.groupOpenState.has(rule.id))
            peopleReviewUiState.groupOpenState.set(rule.id, rule.severity === 'contradiction' || nonEmptyGroups.length <= 3);
        const containsSelected = Boolean(selectedFinding && !selectedFinding.dismissal && items.some(i => i.id === selectedFinding.id));
        const isOpen = Boolean(query || containsSelected || peopleReviewUiState.groupOpenState.get(rule.id));
        const badgeClass = rule.severity === 'contradiction' ? 'is-contradiction' : 'is-warning';
        return `
            ${nonEmptyGroups[index - 1]?.rule.severity !== rule.severity ? `<h3 class="review-heading">${escapeHtml(peopleText(rule.severity === 'contradiction' ? 'review.contradictions' : 'review.warnings'))}</h3>` : ''}
            <details class="app-review-group" data-review-group="${escapeHtml(rule.id)}" ${isOpen ? 'open' : ''}>
              <summary>
                <strong>${escapeHtml(peopleText(`review.findings.rules.${rule.id}.title`, { defaultValue: rule.title }))}</strong>
                <span class="app-review-group-count ${badgeClass}">${items.length}</span>
              </summary>
              <div class="places-review-group-body">

                <div role="list">
                  ${items.map(item => renderReviewFindingRow(item, selectedFinding?.id, false)).join('')}
                </div>
              </div>
            </details>
        `;
    }).join('');

    let dismissedGroupHtml;
    {
        if (!peopleReviewUiState.groupOpenState.has('__dismissed__'))
            peopleReviewUiState.groupOpenState.set('__dismissed__', false);
        const containsSelected = Boolean(selectedFinding && selectedFinding.dismissal);
        const isOpen = Boolean(query || containsSelected || peopleReviewUiState.groupOpenState.get('__dismissed__'));
        dismissedGroupHtml = `
            <details class="app-review-group" data-review-group="__dismissed__" ${isOpen ? 'open' : ''}>
              <summary>
                <strong>${escapeHtml(peopleText('review.dismissed'))}</strong>
                <span class="app-review-group-count">${filteredDismissed.length}</span>
              </summary>
              <div class="places-review-group-body">
                <p class="app-review-group-description">
                  ${icon.info}
                  <span>${escapeHtml(peopleText('review.dismissedNote'))}</span>
                </p>
                ${filteredDismissed.length
                    ? `<div role="list">${filteredDismissed.map(item => renderReviewFindingRow(item, selectedFinding?.id, true)).join('')}</div>`
                    : `<p class="places-review-group-empty">${escapeHtml(peopleText(query ? 'review.noDismissedMatch' : 'review.noDismissed'))}</p>`}
              </div>
            </details>
        `;
    }

    const listBodyHtml = (filteredActive.length || (query && filteredDismissed.length)
        ? activeGroupsHtml
        : renderPeopleReviewZeroState(snapshot, Boolean(query))) + dismissedGroupHtml;
    const statusInfo = reviewCenterStatusInfo(snapshot);
    const disabledKey = [...getProjectDisabledWarningRules(validProjectById(projectId))].sort().join(',');
    if (hiddenReviewNotices.get(projectId) !== disabledKey) hiddenReviewNotices.delete(projectId);

    // With nothing to select, the list takes the whole page.
    const shellLayout = !selectedFinding ? 'is-single' : state.peopleReviewInspectorCollapsed ? 'inspector-collapsed' : '';
    const markup = `
        <div class="app-review-shell people-review-shell ${shellLayout}">
          <section class="app-review-main" aria-label="${escapeHtml(peopleText('review.title'))}">
            <div class="app-review-controls module-toolbar">
              ${renderModuleSearchToggle({ inputId: 'peopleReviewSearch', label: peopleText('review.searchFindings'), hasQuery: Boolean(peopleReviewUiState.search?.trim()) })}
              <label class="app-search-field" aria-label="${escapeHtml(peopleText('review.searchFindings'))}">
                ${icon.search}<input id="peopleReviewSearch" type="search" placeholder="${escapeHtml(peopleText('review.searchPlaceholder'))}" value="${escapeHtml(peopleReviewUiState.search)}">
              </label>
              ${renderModuleSearchClose()}

              <div class="module-toolbar-actions">

                ${statusInfo.tone !== 'current' ? `<span class="app-review-freshness is-${statusInfo.tone}">${escapeHtml(statusInfo.label)}</span>` : ''}
                <button class="button secondary module-toolbar-secondary" type="button" data-review-refresh title="${escapeHtml(peopleText('common.refresh'))}" ${snapshot?.status === 'scanning' ? 'disabled' : ''}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5v5h-5M20 10a8 8 0 1 0-.8 7"/></svg><span class="module-toolbar-label">${escapeHtml(peopleText('common.refresh'))}</span>
                </button>
                <button class="button secondary module-toolbar-secondary" type="button" data-review-open-rules title="${escapeHtml(peopleText('review.rulesTitle'))}">
                  ${icon.settings}<span class="module-toolbar-label">${escapeHtml(peopleText('review.rulesTitle'))}</span>
                </button>
              </div>
            </div>

            ${(snapshot?.counts?.disabledRules || 0) > 0 && !hiddenReviewNotices.has(projectId) ? `<div class="app-review-banner review-notice" role="status">
              <strong>${escapeHtml(peopleText('review.someRulesDisabled'))}</strong>
              <div class="review-actions">
                <button class="button secondary" type="button" data-review-open-rules>${escapeHtml(peopleText('review.manageRules'))}</button>
                <button class="button ghost app-review-quiet-button" type="button" data-hide-notice>${escapeHtml(peopleText('review.hideNotice'))}</button>
              </div>
            </div>` : ''}

            <div class="app-review-content">
              <div class="app-review-list-panel" role="region" aria-label="${escapeHtml(peopleText('review.consistencyFindings'))}">
                ${listBodyHtml}
              </div>
            </div>
          </section>

          ${selectedFinding ? renderPeopleReviewInspector(selectedFinding, projectId) : ''}
        </div>
    `;

    replaceSharedSearchMarkup(main, markup);
    const badge = sidebar.querySelector('[data-people-review-badge]');
    if (badge) updatePeopleReviewBadgeElement(badge);
    main.querySelector('[data-hide-notice]')?.addEventListener('click', () =>
    {
        hiddenReviewNotices.set(projectId, disabledKey);
        renderPeopleReviewCenter();
    });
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

function dismissReviewAndAdvance(projectId, id)
{
    const { filteredActive } = computePeopleReviewViewData(projectId);
    // A finding that the search hides is dismissed too; the first visible one follows it.
    const index = filteredActive.findIndex(item => item.id === id);
    if (!dismissProjectInsight(projectId, id)) return;
    if (peopleReviewUiState.selectedId === id)
        peopleReviewUiState.selectedId = (filteredActive[index + 1] || filteredActive[index - 1])?.id || '';
    renderPeopleReviewCenter();
}

function bindPeopleReviewInspector(projectId, root = main)
{
    const selectedFinding = computePeopleReviewViewData(projectId).visibleAll
        .find(item => item.id === peopleReviewUiState.selectedId) || null;
    const primaryAction = selectedFinding && !selectedFinding.dismissal
        ? reviewPrimaryActionForFinding(selectedFinding)
        : null;

    root.querySelectorAll('[data-review-person-menu]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            openReviewPersonActionsMenu(btn.dataset.reviewPersonMenu, selectedFinding, primaryAction, btn);
        })
    );
    root.querySelectorAll('[data-review-inspector-toggle]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            state.peopleReviewInspectorCollapsed = !state.peopleReviewInspectorCollapsed;
            renderPeopleReviewCenter();
            main.querySelector('[data-review-inspector-toggle]')?.focus();
        })
    );
    root.querySelectorAll('[data-review-dismiss]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            dismissReviewAndAdvance(projectId, btn.dataset.reviewDismiss);
        })
    );
    root.querySelectorAll('[data-review-restore]').forEach(btn =>
        btn.addEventListener('click', event =>
        {
            event.stopPropagation();
            if (restoreProjectInsight(projectId, btn.dataset.reviewRestore))
            {
                renderPeopleReviewCenter();
            }
        })
    );
    root.querySelectorAll('[data-review-edit-person]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewEditPerson;
            if (id && getPerson(id)) openEditPersonModal?.(id);
        })
    );
    root.querySelectorAll('[data-review-open-profile]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewOpenProfile;
            if (!id || !getPerson(id)) return;
            appNavigationMarkIntent();
            openPeopleProfileFromRow?.(id);
        })
    );
    root.querySelectorAll('[data-review-show-tree]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewShowTree;
            if (!id || !getPerson(id)) return;
            appNavigationMarkIntent();
            showPersonInFamilyTree?.(id);
        })
    );
    root.querySelectorAll('[data-review-manage-rel]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const id = btn.dataset.reviewManageRel;
            if (id && getPerson(id)) openManageRelationshipsModal?.(id, 'people');
        })
    );
    root.querySelectorAll('[data-review-compare]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            const finding = computePeopleReviewViewData(projectId).filteredActive.find(item => item.id === btn.dataset.reviewCompare);
            if (finding && finding.id !== peopleReviewUiState.selectedId) selectPeopleReviewFinding(finding.id);
            openReviewComparison(projectId, finding);
        }));
    bindToasts(root);
}

function bindPeopleReviewCenter(projectId)
{
    bindSearchInput(main, '#peopleReviewSearch', 'peopleReviewSearch', renderPeopleReviewCenter);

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

    main.querySelectorAll('[data-review-clear-filters]').forEach(btn =>
        btn.addEventListener('click', () =>
        {
            state.peopleReviewSearch = '';
            peopleReviewUiState.search = '';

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

    bindPeopleReviewInspector(projectId);
}

// The People sidebar Review badge: the active finding count, … before the first
// completed scan, ! after a failed one. Empty text hides the badge.
function peopleReviewBadgeText(snap)
{
    if (!snap || snap.status === 'idle') return '';
    if (snap.status === 'error') return '!';
    if (!snap.hasCompletedScan) return '…';
    return snap.counts.active > 0 ? String(snap.counts.active) : '';
}

function updatePeopleReviewBadgeElement(badgeEl)
{
    if (!badgeEl) return;
    badgeEl.textContent = peopleReviewBadgeText(getProjectInsightsSnapshot(currentProjectId(), { scheduleIfMissing: false }));
    badgeEl.hidden = !badgeEl.textContent;
}
