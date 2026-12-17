function geneoReviewAvatar(person, boardPerson = false)
{
    if (!person) return '';
    const avatar = renderPersonAvatar(boardPerson ? geneoPersonAvatarModel(person) : person, 'gr-avatar-content', { element: 'span' });
    return `<span class="gr-avatar" aria-hidden="true">${avatar}</span>`;
}

function geneoReviewIdentity(person, boardPerson = false)
{
    if (!person) return `<span class="gr-muted">${escapeHtml(geneoReviewText('unavailable'))}</span>`;
    const name = boardPerson ? geneoPersonDisplayName(person) : personDisplayName(person);
    const dates = geneoPersonLifeDates(person);
    return `<div class="gr-identity">${geneoReviewAvatar(person, boardPerson)}<span><strong title="${escapeHtml(name)}">${escapeHtml(name)}</strong><small>${escapeHtml(dates || '')}</small></span></div>`;
}

function geneoReviewStatus(draft, person, plan)
{
    if (plan.index?.errorsByPerson ? plan.index.errorsByPerson.has(person.id) : plan.errors.some(error => error.personId === person.id))
        return { key: 'conflicts', label: 'needsResolution', icon: icon.warning };
    const choice = draft.choices.get(person.id);
    const tree = getPerson(choice);
    if ((!tree || tree.deleted || tree.projectId !== draft.projectId) && choice !== 'create' && choice !== 'unlink')
        return { key: 'unlinked', label: person.treePersonId ? 'treeRecordUnavailable' : 'notLinkedToFamilyTree', icon: icon.people };
    const pendingFacts = tree && geneoTreeImportFields(person, tree).some(([key]) => !draft.fields.get(person.id)?.has(key));
    const personRelations = plan.index?.relationsByPerson ? (plan.index.relationsByPerson.get(person.id) || []) : plan.relations;
    const pendingRelations = choice !== 'unlink' && personRelations.some(relation =>
    {
        if (!relation.ids.includes(person.id) || plan.statuses.get(relation.id) === 'sameRelationship') return false;
        if (geneoReviewAutomaticParentLink(draft, relation) && relation.ids.some(id => draft.choices.get(id) === 'create')) return false;
        const fields = plan.relationshipFields.get(relation.id);
        // A field neither side can change is a notice, not a difference to review.
        return fields ? fields.some(field => (!field.boardBlocked || !field.treeBlocked) && !draft.relationshipFields.get(relation.id)?.has(field.key))
            : !draft.relationChoices.has(relation.id);
    });
    if (pendingFacts || pendingRelations) return { key: 'differences', label: 'differencesToReview', icon: icon.checklist };
    const staged = plan.index?.stagedPeople
        ? plan.index.stagedPeople.has(person.id)
        : plan.operations.some(operation => operation.personId === person.id || operation.ids?.includes(person.id));
    if (staged) return { key: 'staged', label: 'changesSelected', icon: icon.checklist };
    return { key: 'linked', label: 'noChanges', icon: icon.check };
}

function geneoReviewSearch(label, value, attributes)
{
    const text = escapeHtml(label);
    return `<label class="app-search-field">${icon.search}<input type="search" ${attributes} aria-label="${text}" placeholder="${text}" value="${escapeHtml(value)}"></label>`;
}

// Every object the review lists: the canvas people, then place cards and stickies.
function geneoReviewObjects(draft, plan)
{
    return [
        ...draft.people.map(person => ({ kind: 'person', type: 'person', id: person.id, key: `person:${person.id}`, person,
            name: geneoPersonDisplayName(person), status: geneoReviewStatus(draft, person, plan) })),
        ...geneoSyncRecords(draft).map(item => ({ kind: 'record', type: item.type, id: item.id, key: `record:${item.id}`, item,
            name: item.name, status: geneoSyncRecordStatus(draft, item, plan) }))
    ];
}

// To review, Needs a decision, Not linked, In sync.
function geneoReviewObjectGroup(entry)
{
    return { conflicts: 'decision', unlinked: 'unlinked', differences: 'review', staged: 'review' }[entry.status.key] || 'synced';
}

function geneoReviewPersonDifferenceCount(draft, person, plan)
{
    const tree = getPerson(draft.choices.get(person.id));
    const facts = tree && !tree.deleted && tree.projectId === draft.projectId ? geneoTreeImportFields(person, tree).length : 0;
    const relations = (plan.index?.relationsByPerson?.get(person.id) || []).filter(relation =>
        plan.statuses.get(relation.id) !== 'sameRelationship' && !geneoReviewAutomaticParentLink(draft, relation, person.id));
    return facts + relations.reduce((sum, relation) =>
    {
        const fields = plan.relationshipFields.get(relation.id);
        return sum + (fields ? fields.filter(field => !field.boardBlocked || !field.treeBlocked).length : 1);
    }, 0);
}

// The line under a name: how many fields differ, or for a person who is not
// linked, how many Family Tree people could be them.
function geneoReviewObjectSubline(draft, entry, plan)
{
    if (entry.status.key === 'unlinked')
    {
        if (entry.kind !== 'person') return geneoReviewText(entry.status.label);
        draft.matchCounts ||= new Map();
        if (!draft.matchCounts.has(entry.id))
            draft.matchCounts.set(entry.id, geneoTreeImportMatches(entry.person, draft.projectId, draft, { eligibleOnly: true }).length);
        const matches = draft.matchCounts.get(entry.id);
        return matches ? geneoText('sync.notLinkedMatches', { count: matches }) : geneoText('sync.notLinked');
    }
    if (entry.status.key === 'conflicts') return geneoReviewText(entry.status.label);
    const count = entry.kind === 'person' ? geneoReviewPersonDifferenceCount(draft, entry.person, plan) : entry.item.differences.length;
    return count ? geneoText('sync.differences', { count }) : geneoText('sync.inSync');
}

// Places and notes keep their category colours in the list (#908).
function geneoReviewObjectIcon(entry)
{
    if (entry.kind === 'person') return geneoReviewAvatar(entry.person, true);
    return `<span class="gr-avatar gr-record-icon is-${entry.type}" aria-hidden="true">${entry.type === 'place' ? icon.mapPin : icon.note}</span>`;
}

function geneoReviewActiveKey(draft)
{
    return draft.activeRecordId ? `record:${draft.activeRecordId}` : `person:${draft.activePersonId}`;
}

// The objects the list shows with the current type tab, search, branch and focus.
function geneoReviewVisibleObjects(draft, plan, objects = geneoReviewObjects(draft, plan))
{
    if (draft.focus) return objects.filter(entry => entry.key === draft.focus);
    const branch = draft.scope === 'branch' ? geneoReviewRoles(draft.diagram, draft.anchorId) : null;
    const tokens = personSearchTokens(draft.search);
    return objects.filter(entry => (draft.type === 'all' || draft.type === entry.type)
        && (!branch || entry.kind !== 'person' || branch.has(entry.id))
        && (!tokens.length || (entry.kind === 'person'
            ? personSearchMatches(tokens, personSearchHaystack(entry.person, [entry.name, geneoPersonLifeDates(entry.person)]))
            : personSearchMatches(tokens, entry.name.toLocaleLowerCase()))));
}

// The list: type tabs, a count with Select multiple, then Needs review, Needs a
// decision, Not linked and In sync (folded). Tick boxes show only while
// selecting several, and only on objects a side choice can settle.
function geneoReviewRailParts(draft, plan, options = {})
{
    const objects = geneoReviewObjects(draft, plan);
    const visible = geneoReviewVisibleObjects(draft, plan, objects);
    const activeKey = geneoReviewActiveKey(draft);
    const selecting = Boolean(draft.selectMode) && !draft.focus;
    const groups = new Map([['review', []], ['decision', []], ['unlinked', []], ['synced', []]]);
    for (const entry of visible)
    {
        const group = geneoReviewObjectGroup(entry);
        const selected = entry.key === activeKey;
        const name = escapeHtml(entry.name);
        const staged = entry.status.key === 'staged';
        const action = entry.kind === 'person' ? `data-gr-person="${escapeHtml(entry.id)}"` : `data-gr-record="${escapeHtml(entry.id)}"`;
        const tick = !selecting ? '' : group === 'review'
            ? `<input type="checkbox" class="gr-tick" data-gr-tick="${escapeHtml(entry.key)}" ${draft.ticked.has(entry.key) ? 'checked' : ''} aria-label="${escapeHtml(geneoText('sync.selectObject', { name: entry.name }))}">`
            : '<span class="gr-tick-space" aria-hidden="true"></span>';
        const state = staged ? `<span class="gr-state staged" aria-hidden="true">${icon.check}</span>`
            : entry.status.key === 'conflicts' ? `<span class="gr-state conflicts" aria-hidden="true">${entry.status.icon}</span>` : '';
        groups.get(group).push(`<div class="gr-person ${selected ? 'is-selected' : ''}">${tick}
            <button type="button" class="gr-person-main" ${action} aria-current="${selected}">
            ${geneoReviewObjectIcon(entry)}<span><strong title="${name}">${name}</strong><small>${escapeHtml(geneoReviewObjectSubline(draft, entry, plan))}</small></span>${state}</button></div>`);
    }
    const headings = { review: 'sync.groups.review', decision: 'sync.groups.decision', unlinked: 'sync.groups.unlinked', synced: 'sync.groups.synced' };
    const rowsHtml = [...groups].filter(([, rows]) => rows.length).map(([group, rows]) =>
    {
        const heading = escapeHtml(geneoText(headings[group]));
        if (group !== 'synced' || draft.focus)
            return `<section class="gr-rail-group"><h3>${heading}</h3>${rows.join('')}</section>`;
        const open = Boolean(draft.syncedOpen) || visible.some(entry => entry.key === activeKey && geneoReviewObjectGroup(entry) === 'synced');
        return `<section class="gr-rail-group"><h3><button type="button" class="gr-rail-fold" data-gr-synced aria-expanded="${open}">${icon.chevron}<span>${heading}</span></button></h3>${open ? rows.join('') : ''}</section>`;
    }).join('') || `<p class="gr-muted gr-rail-empty">${escapeHtml(geneoText('sync.nothingFound'))}</p>`;
    if (options.listOnly) return { rowsHtml };
    const tabsHtml = draft.focus ? '' : `<div class="gr-type-tabs" role="group" aria-label="${escapeHtml(geneoText('sync.objectType'))}">${['all', 'person', 'place', 'note'].map(type =>
        `<button type="button" data-gr-type="${type}" aria-pressed="${draft.type === type}">${escapeHtml(geneoText(`sync.types.${type}`))}</button>`).join('')}</div>`;
    const reviewable = visible.filter(entry => geneoReviewObjectGroup(entry) === 'review');
    const metaHtml = draft.focus ? '' : selecting
        ? `<div class="gr-rail-meta"><span>${escapeHtml(geneoText('sync.selected', { count: draft.ticked.size }))}</span>
            ${reviewable.length ? `<button type="button" class="gr-text" data-gr-select-all>${escapeHtml(geneoText('sync.selectAll'))}</button>` : ''}
            <button type="button" class="gr-text" data-gr-select-done>${escapeHtml(geneoText('sync.selectDone'))}</button></div>`
        : `<div class="gr-rail-meta"><span>${escapeHtml(geneoText('sync.records', { count: visible.length }))}</span>
            ${reviewable.length >= 2 ? `<button type="button" class="gr-text" data-gr-select-mode>${escapeHtml(geneoText('sync.selectMultiple'))}</button>` : ''}</div>`;
    const focused = draft.focus ? objects.find(entry => entry.key === draft.focus) : null;
    const filterHtml = `<div class="gr-filter"><button type="button" class="icon-button ${draft.scope === 'branch' ? 'active' : ''}" data-gr-filter-toggle aria-controls="grReviewFilters" aria-expanded="${Boolean(draft.filterOpen)}" aria-label="${escapeHtml(geneoReviewText('filterReviewStatus'))}" title="${escapeHtml(geneoReviewText('filterReviewStatus'))}">${icon.filter}</button>
        ${draft.filterOpen ? `<div class="gr-filter-menu" id="grReviewFilters">
            <div class="gr-filter-group" role="group" aria-label="${escapeHtml(geneoReviewText('people'))}"><strong>${escapeHtml(geneoReviewText('people'))}</strong>${[['board', 'allPeople'], ['branch', 'familyBranch']].map(([key, label]) =>
                `<button type="button" data-gr-scope="${key}" aria-pressed="${key === draft.scope}"><span>${escapeHtml(geneoReviewText(label))}</span>${key === draft.scope ? icon.check : ''}</button>`).join('')}</div></div>` : ''}</div>`;
    const chipsHtml = focused
        ? `<div class="gr-focus-row"><button class="gr-filter-chip" type="button" data-gr-focus-clear aria-label="${escapeHtml(geneoText('sync.clearFocus', { name: focused.name }))}">${escapeHtml(focused.name)}${icon.close}</button><button type="button" class="gr-text" data-gr-focus-clear>${escapeHtml(geneoText('sync.showAll', { count: objects.length }))}</button></div>`
        : draft.scope === 'branch' ? `<button class="gr-filter-chip" type="button" data-gr-scope aria-label="${escapeHtml(geneoReviewText('clearBranchFilter'))}">${escapeHtml(geneoReviewText('familyBranch'))}${icon.close}</button>` : '';
    return { rowsHtml, filterHtml, chipsHtml: chipsHtml + tabsHtml + metaHtml };
}

function geneoReviewDuplicate(draft, personId, treeId)
{
    return draft.diagram.people.find(person => person.id !== personId
        && ((draft.choices.has(person.id) ? draft.choices.get(person.id) : person.treePersonId) === treeId
            || [...(draft.relativeTargets || [])].some(([key, target]) => target === treeId && key.endsWith(`|${person.id}`))));
}

// One field that differs: the canvas value and the project value as two cards.
// Choosing a card keeps that value in both places: 'board' keeps the canvas
// value and copies it to the project, 'tree' keeps the project value.
// What a place will hold after Apply: the old value struck through, then the new one.
function geneoReviewOutcome(before, after)
{
    const empty = geneoReviewText('empty');
    return `${before === empty ? `<span class="gr-old">${escapeHtml(before)}</span>` : `<s class="gr-old">${escapeHtml(before)}</s>`}
        <span class="gr-to" aria-hidden="true">${icon.arrow}</span><strong class="gr-pick-value">${escapeHtml(after)}</strong>`;
}

// The arrow between the two sides: both ways until a side is chosen, then
// pointing at the one that changes.
function geneoReviewDirection(source)
{
    return `<span class="gr-direction ${source ? `is-${source === 'board' ? 'to-project' : 'to-canvas'}` : ''}" aria-hidden="true">${source ? icon.arrow : icon.swap}</span>`;
}

// One differing value: the side that is kept, and what happens to the other one.
function geneoReviewComparisonRow(label, boardText, treeText, source, attributes, options = {})
{
    const empty = geneoReviewText('empty');
    const card = (direction, value, incoming, caption, svg) =>
    {
        const chosen = source === direction;
        const changes = Boolean(source) && !chosen;
        const badge = changes ? geneoText(incoming === empty ? 'sync.willClear' : 'sync.willChange') : '';
        const description = [`${label}: ${geneoText(direction === 'board' ? 'sync.useCanvasValue' : 'sync.useProjectValue', { value })}`,
            changes ? geneoText('sync.changesTo', { value: incoming }) : ''].filter(Boolean).join('. ');
        return `<button type="button" class="gr-pick ${chosen ? 'is-selected' : ''} ${changes ? 'is-changing' : ''}" ${attributes} data-source="${direction}" aria-pressed="${chosen}" aria-label="${escapeHtml(description)}" ${options[direction + 'Blocked'] ? 'disabled' : ''}>
            <span class="gr-pick-caption"><span aria-hidden="true">${svg}</span>${escapeHtml(caption)}${changes ? `<span class="gr-badge">${escapeHtml(badge)}</span>` : ''}</span>
            <span class="gr-pick-body">${changes ? geneoReviewOutcome(value, incoming) : `<strong class="gr-pick-value">${escapeHtml(value)}</strong>`}</span>${chosen ? `<span class="gr-pick-check" aria-hidden="true">${icon.check}</span>` : ''}</button>`;
    };
    return `<div class="gr-fact" role="group" aria-label="${escapeHtml(label)}"><h4>${escapeHtml(label)}</h4><div class="gr-picks">${card('board', boardText, treeText, geneoText('sync.canvas'), icon.whiteboard)}${geneoReviewDirection(source)}${card('tree', treeText, boardText, options.projectLabel || geneoReviewText('familyTree'), options.projectIcon || icon.tree)}</div></div>`;
}

// A section of fields with the one hint the cards need.
function geneoReviewDetailsSection(rows)
{
    return `<section class="gr-section gr-facts"><h3>${escapeHtml(geneoText('sync.details'))}</h3><p class="gr-hint">${escapeHtml(geneoText('sync.pickHint'))}</p>${rows}</section>`;
}

function geneoReviewFactRows(draft, person, tree, section = true)
{
    const fields = geneoTreeImportFields(person, tree);
    if (!fields.length) return '';
    const decisions = draft.fields.get(person.id);
    const rows = fields.map(([key, label, boardValue, treeValue]) =>
        geneoReviewComparisonRow(geneoReviewText(label), boardValue, treeValue, decisions?.get(key), `data-gr-fact="${key}" data-gr-owner="${escapeHtml(person.id)}"`)).join('');
    return section ? geneoReviewDetailsSection(rows) : rows;
}

// Quick sync: each button sits above the side it updates, as the cards below do,
// and is unavailable when it would change nothing.
function geneoReviewQuickBar({ side, attribute, updateLabel, projectIcon, canvasEnabled = true, projectEnabled = true })
{
    const button = (value, label, svg, enabled) => `<button type="button" class="gr-quick-side" ${attribute}="${value}" aria-pressed="${side === value}" ${enabled ? '' : 'disabled'}><span aria-hidden="true">${svg}</span>${escapeHtml(label)}</button>`;
    return `<div class="gr-quick" role="group" aria-label="${escapeHtml(geneoText('sync.quickSync'))}"><p><strong>${escapeHtml(geneoText('sync.quickSync'))}</strong></p>
        ${button('tree', geneoText('sync.updateCanvas'), icon.whiteboard, canvasEnabled)}${button('board', updateLabel, projectIcon, projectEnabled)}</div>`;
}

// The choices one linked person has: details, relationship fields and relatives
// to add, and which Quick sync side would fill any of them.
function geneoReviewPersonChoices(draft, person, plan)
{
    const tree = getPerson(draft.choices.get(person.id));
    if (!tree || tree.deleted || tree.projectId !== draft.projectId) return null;
    const relations = plan.index?.relationsByPerson?.get(person.id) || [];
    const fieldKeys = geneoTreeImportFields(person, tree).map(([key]) => draft.fields.get(person.id)?.get(key));
    const relationKeys = relations.flatMap(relation => (plan.relationshipFields.get(relation.id) || []).filter(field => !field.boardBlocked || !field.treeBlocked)
        .map(field => draft.relationshipFields.get(relation.id)?.get(field.key)));
    const addKeys = relations.filter(relation => !plan.relationshipFields.has(relation.id)
        && plan.statuses.get(relation.id) !== 'sameRelationship' && !geneoReviewAutomaticParentLink(draft, relation, person.id))
        .map(relation => draft.relationChoices.get(relation.id));
    // A side fills something when one of its values is not empty, or it adds a relationship.
    const empty = geneoReviewText('empty');
    const values = [...geneoTreeImportFields(person, tree).map(([, , canvas, project]) => [canvas, project]),
        ...relations.flatMap(relation => (plan.relationshipFields.get(relation.id) || []).map(field => [field.boardText, field.treeText]))];
    const fills = side => values.some(pair => pair[side === 'board' ? 0 : 1] !== empty)
        || geneoReviewBulkRelations(draft, person, plan, side).some(relation => !plan.relationshipFields.get(relation.id));
    return { tree, fieldKeys, relationKeys, addKeys, canvasEnabled: fills('tree'), projectEnabled: fills('board'),
        open: [...fieldKeys, ...relationKeys, ...addKeys].filter(choice => !choice).length };
}

// The side every differing field of one object takes, or '' while they differ or wait.
function geneoReviewObjectSide(choices)
{
    const sides = new Set(choices);
    return sides.size === 1 && !sides.has(undefined) ? [...sides][0] : '';
}

function geneoReviewRelativePhrase(draft, relation, personId, create = false)
{
    const names = ids => ids.map(id => geneoPersonDisplayName(geneoReviewPersonById(draft, id))).join(` ${geneoReviewText('and')} `);
    const child = relation.type === 'child' && relation.ids.at(-1) === personId;
    const category = relation.type === 'child' ? child ? 'child' : 'parent' : relation.type === 'partner' ? 'partner' : 'sibling';
    const relatives = relation.type === 'child' ? child ? relation.ids.slice(0, -1) : [relation.ids.at(-1)] : relation.ids.filter(id => id !== personId);
    const keys = create ? { child: 'createInTreeAsChild', parent: 'createInTreeAsParent', partner: 'createInTreeAsPartner', sibling: 'createInTreeAsSibling' }
        : { child: 'addAsAChildOfNames', parent: 'addAsAParentOfNames', partner: 'connectAsAPartnerOfNames', sibling: 'addAsASiblingOfNames' };
    return geneoReviewText(keys[category], { names: names(relatives) });
}

function geneoReviewPersonOperations(draft, person, plan, includeConnections = true)
{
    const operations = includeConnections
        ? (plan.index?.operationsWithConnectionsByPerson ? (plan.index.operationsWithConnectionsByPerson.get(person.id) || [])
            : plan.operations.filter(operation => operation.personId === person.id || operation.ids?.includes(person.id)))
        : (plan.index?.operationsByPerson ? (plan.index.operationsByPerson.get(person.id) || [])
            : plan.operations.filter(operation => operation.personId === person.id));
    const findRelation = id => plan.index?.relationsById ? plan.index.relationsById.get(id) : plan.relations.find(item => item.id === id);
    return `<ul class="gr-operation-list">${operations.map(operation =>
    {
        if (operation.type === 'identity')
        {
            const linked = getPerson(draft.choices.get(person.id));
            return `<li>${escapeHtml(operation.label === 'linkExisting' && linked ? geneoReviewText('linkToName', { name: personDisplayName(linked) }) : geneoReviewText(operation.label))}</li>`;
        }
        if (operation.type === 'relationshipField')
        {
            const relation = findRelation(operation.relationId);
            const counterpart = relation ? geneoReviewRelationSubjects(relation, person.id).map(id => geneoPersonDisplayName(geneoReviewPersonById(draft, id))).join(', ') : '';
            const direction = operation.source === 'board' ? 'copyToFamilyTree' : 'copyToBoard';
            return `<li><strong>${escapeHtml(geneoReviewText(direction))}</strong> · ${escapeHtml([counterpart, operation.displayLabel || [operation.context, geneoReviewText(operation.label)].filter(Boolean).join(' · ')].filter(Boolean).join(' · '))}: ${escapeHtml(operation.clear ? geneoReviewText('clearValue') : operation.value)}</li>`;
        }
        if (operation.type === 'fact') return `<li><strong>${escapeHtml(geneoReviewText(operation.source === 'board' ? 'familyTree' : 'onBoard'))}</strong> · ${operation.context ? escapeHtml(operation.context) + ' · ' : ''}${escapeHtml(geneoReviewText(operation.label))}: ${escapeHtml(operation.clear ? geneoReviewText('clearValue') : operation.value)}</li>`;
        if (operation.type === 'boardPerson') return `<li>${escapeHtml(geneoReviewText('addPersonToBoard'))}: ${escapeHtml(personDisplayName(getPerson(operation.treeId)))}</li>`;
        const relation = findRelation(operation.relationId);
        // A line kept on the canvas only: name who it joins, not a relationship being added.
        if (operation.canvasOnly)
        {
            const names = relation ? geneoReviewRelationSubjects(relation, person.id).map(id => geneoPersonDisplayName(geneoReviewPersonById(draft, id))).join(', ') : '';
            return `<li><strong>${escapeHtml(geneoReviewText('onBoard'))}</strong> · ${escapeHtml(geneoText('sync.willStayCanvasOnly'))}: ${escapeHtml(names)}</li>`;
        }
        return `<li><strong>${escapeHtml(geneoReviewText(operation.source === 'board' ? 'familyTree' : 'onBoard'))}</strong> · ${escapeHtml(geneoReviewRelativePhrase(draft, relation, person.id))}${operation.clears?.length ? ` · ${escapeHtml(geneoReviewText('clearValue'))}: ${escapeHtml(operation.clears.map(value => geneoReviewText(value)).join(', '))}` : ''}</li>`;
    }).join('')}</ul>`;
}

function geneoReviewUndoAutoRelation(draft, personId)
{
    const automatic = draft.autoRelations?.get(personId);
    if (!automatic) return;
    if (automatic.previous) draft.relationChoices.set(automatic.id, automatic.previous);
    else draft.relationChoices.delete(automatic.id);
    draft.autoRelations.delete(personId);
}

function geneoReviewUndoRecordRow(draft, id)
{
    draft.relationChoices.delete(id);
    draft.relationReviewers?.delete(id);
    for (const [personId, origin] of draft.rowIdentityOrigins || [])
    {
        const dependent = geneoReviewAllRelations(draft).some(item => item.ids.includes(personId) && draft.relationChoices.get(item.id) === 'board');
        if (!dependent)
        {
            if (draft.choices.get(personId) === origin.applied) draft.choices.set(personId, origin.before);
            draft.rowIdentityOrigins.delete(personId);
        }
    }
}

// Asks before a link is removed (#908): the title names the action, the lead
// says what is kept and the detail what happens to the link.
function openGeneographUnlinkConfirm({ host = document.body, title, name, lead, detail, onConfirm })
{
    const dialog = document.createElement('dialog');
    dialog.className = 'modal unlink-relationship-modal gr-unlink-confirm';
    dialog.setAttribute('aria-labelledby', 'grUnlinkTitle');
    dialog.setAttribute('aria-describedby', 'grUnlinkDescription');
    dialog.innerHTML = `<div class="modal-header"><div><h2 id="grUnlinkTitle">${escapeHtml(title)}</h2>
        <p>${escapeHtml(name)}</p></div>
        <button type="submit" form="grUnlinkForm" class="close-button" value="cancel" aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="modal-body unlink-relationship-body"><div class="unlink-relationship-warning" id="grUnlinkDescription">
            <strong>${escapeHtml(lead)}</strong><span>${escapeHtml(detail)}</span></div></div>
        <form id="grUnlinkForm" method="dialog" class="modal-footer"><button class="button secondary" value="cancel">${escapeHtml(i18nT('common:actions.cancel'))}</button>
        <button class="button danger" value="unlink">${escapeHtml(geneoReviewText('unlink'))}</button></form>`;
    dialog.addEventListener('click', event => event.stopPropagation());
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
    dialog.addEventListener('close', () =>
    {
        dialog.remove();
        if (dialog.returnValue === 'unlink') onConfirm();
    }, { once: true });
    host.append(dialog);
    dialog.showModal();
    dialog.querySelector('#grUnlinkForm [value="cancel"]').focus();
}

function geneoReviewConfirmUnlink(modal, draft, person)
{
    openGeneographUnlinkConfirm({
        host: modal,
        title: geneoReviewText('unlinkFromFamilyTree'),
        name: geneoPersonDisplayName(person),
        lead: geneoReviewText('theBoardCardAndFamilyTree'),
        detail: geneoReviewText('theLinkWillBeRemovedWhen'),
        onConfirm: () =>
        {
            if (geneoTreeImportDraft !== draft || !modal.isConnected) return;
            draft.fields.delete(person.id);
            for (const relation of geneoReviewAllRelations(draft).filter(item => item.ids.includes(person.id)))
            {
                if (draft.relationChoices.has(relation.id)) geneoReviewUndoRecordRow(draft, relation.id);
                draft.relationshipFields.delete(relation.id);
                for (const id of relation.ids) draft.relativeTargets.delete(`${relation.id}|${id}`);
            }
            geneoReviewUndoAutoRelation(draft, person.id);
            draft.unlinkChoices ||= new Map();
            draft.unlinkChoices.set(person.id, person.treePersonId || 'skip');
            draft.choices.set(person.id, 'unlink');
            draft.error = '';
            geneoTreeImportRender();
            modal.querySelector('[data-gr-identity-reset]')?.focus({ preventScroll: true });
        }
    });
}

// The header of a detail: picture, name, dates, how it is linked, and a menu.
function geneoReviewHead(avatar, name, sub, status, menu = '')
{
    return `<header class="gr-head">${avatar}<div class="gr-head-name"><h3>${escapeHtml(name)}</h3>${sub ? `<p>${escapeHtml(sub)}</p>` : ''}</div>
        <div class="gr-head-status">${status}</div>${menu}</header>`;
}

// The more-actions menu of a linked person: change either end of the link, or unlink.
function geneoReviewPersonMenu(draft, person)
{
    const item = (attribute, label, svg) => `<button type="button" role="menuitem" ${attribute}>${svg}<span>${escapeHtml(label)}</span></button>`;
    const label = geneoText('sync.moreActions');
    return `<div class="gr-person-menu"><button type="button" class="icon-button" data-gr-person-menu aria-haspopup="menu" aria-expanded="${Boolean(draft.personMenuOpen)}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon.more}</button>
        ${draft.personMenuOpen ? `<div class="gr-menu-list" role="menu">
            ${item('data-gr-link', geneoText('sync.changeTreeLink'), icon.tree)}
            ${item('data-gr-change-anchor', geneoText('sync.moveLink'), icon.whiteboard)}
            ${person.treePersonId ? item('data-gr-unlink', geneoReviewText('unlink'), icon.unlink) : ''}</div>` : ''}</div>`;
}

// A person who is not linked: the best match first, then search and create.
function geneoReviewFindCard(draft, person, canCreate)
{
    const name = geneoPersonDisplayName(person);
    // The Family Tree needs a first name or surname, so an unnamed person is
    // told how to get one instead of being offered a creation that will fail.
    const named = Boolean(person.names.first || person.names.last);
    const match = geneoTreeImportMatches(person, draft.projectId, draft, { eligibleOnly: true })[0];
    const matchHtml = match ? `<div class="gr-match">${geneoReviewAvatar(match.person)}<span><small>${escapeHtml(geneoReviewText(match.strong ? 'strongMatch' : 'possibleMatch'))}</small>
        <strong>${escapeHtml(personDisplayName(match.person))}</strong><small>${escapeHtml(connectPersonLifeLine(match.person) || '')}</small></span>
        <button type="button" class="button primary" data-gr-link-match="${escapeHtml(match.person.id)}">${escapeHtml(geneoText('sync.link'))}</button></div>` : '';
    return `<section class="gr-find"><h4>${escapeHtml(geneoText('sync.findTitle', { name }))}</h4><p>${escapeHtml(geneoText('sync.findHint'))}</p>${matchHtml}
        <div class="gr-find-actions"><button type="button" class="button secondary" data-gr-link>${icon.search}${escapeHtml(geneoText('sync.searchTree'))}</button>
        ${canCreate && named ? `<button type="button" class="button secondary" data-gr-identity-new>${icon.plus}${escapeHtml(geneoText('sync.createInTree'))}</button>` : ''}</div>
        ${canCreate && !named ? `<p class="gr-hint">${escapeHtml(geneoText('sync.createNeedsName'))}</p>` : ''}</section>`;
}

function geneoReviewPersonDetail(draft, plan)
{
    const person = draft.people.find(item => item.id === draft.activePersonId);
    if (!person) return '';
    const choice = draft.choices.get(person.id);
    const candidate = !['create', 'skip', 'unlink'].includes(choice) ? getPerson(choice) : null;
    const tree = candidate && !candidate.deleted && candidate.projectId === draft.projectId ? candidate : null;
    const staged = plan.operations.find(operation => operation.personId === person.id && operation.type === 'identity');
    const stagedLink = staged?.label === 'linkExisting';
    const original = getPerson(person.treePersonId);
    const canCreate = !original || original.deleted || original.projectId !== draft.projectId;
    const move = [...draft.boardLinkMoves.values()].find(item => item.from === person.id || item.to === person.id);
    const facts = tree && !move ? geneoReviewFactRows(draft, person, tree) : '';
    const relationships = !move && (tree || choice === 'create') ? geneoReviewRelations(draft, person, plan) : '';
    const undo = attribute => `<button type="button" class="gr-text" ${attribute}>${escapeHtml(geneoReviewText('undo'))}</button>`;
    const statusText = (text, svg = '') => `<span class="gr-link-state">${svg}${escapeHtml(text)}</span>`;
    const status = move ? ''
        : choice === 'unlink' ? statusText(geneoReviewText('linkWillBeRemoved')) + undo('data-gr-identity-reset')
            : choice === 'create' ? statusText(geneoReviewText('willBeCreatedInFamilyTree'), icon.plus) + undo('data-gr-identity-new')
                : stagedLink && tree ? statusText(geneoText('sync.willLink', { name: personDisplayName(tree) }), icon.link) + undo('data-gr-identity-reset')
                    : tree ? statusText(geneoText('sync.linkedToTree'), icon.link)
                        : statusText(person.treePersonId ? geneoReviewText('treeRecordUnavailable') : geneoText('sync.canvasOnly'));
    let quick = '';
    const options = tree && !move ? geneoReviewPersonChoices(draft, person, plan) : null;
    if (options && options.fieldKeys.length + options.relationKeys.length + options.addKeys.length)
        quick = geneoReviewQuickBar({ side: geneoReviewObjectSide(options.fieldKeys.length + options.relationKeys.length ? [...options.fieldKeys, ...options.relationKeys] : options.addKeys),
            attribute: 'data-gr-quick', updateLabel: geneoText('sync.updateTree'), projectIcon: icon.tree,
            canvasEnabled: options.canvasEnabled, projectEnabled: options.projectEnabled });
    return `<div class="gr-detail"><button type="button" class="gr-text gr-back-list" data-gr-list>${escapeHtml(geneoReviewText('backToPeople'))}</button>
        ${quick}
        ${geneoReviewHead(geneoReviewAvatar(person, true), geneoPersonDisplayName(person), geneoPersonLifeDates(person), status,
            tree && !move && choice !== 'unlink' ? geneoReviewPersonMenu(draft, person) : '')}
        ${move ? `<p class="gr-notice">${escapeHtml(geneoReviewText('moveNameSFamilyTreeLink', {
            name: personDisplayName(getPerson(move.treeId)), from: geneoPersonDisplayName(geneoReviewPersonById(draft, move.from)),
            to: geneoPersonDisplayName(geneoReviewPersonById(draft, move.to))
        }))} ${undo(`data-gr-undo-board-link="${escapeHtml(move.from)}"`)}</p>` : ''}
        ${stagedLink && !move && original && original.id !== tree?.id ? `<p class="gr-notice">${escapeHtml(geneoReviewText('replaceTheLinkToFromWith', { from: personDisplayName(original), to: personDisplayName(tree) }))}</p>` : ''}
        ${!tree && !move && !['create', 'unlink'].includes(choice) ? geneoReviewFindCard(draft, person, canCreate) : ''}
        ${facts}${relationships}
        ${tree && !move && !facts && !relationships ? `<p class="gr-review-empty">${escapeHtml(geneoReviewText('noDifferencesForThisPerson'))}</p>` : ''}</div>`;
}

// How many changes Apply makes on each side, named by the place that changes.
function geneoReviewChangeCounts(draft, plan)
{
    const records = new Map(geneoSyncRecords(draft).map(item => [item.id, item]));
    const counts = new Map();
    for (const operation of plan.operations)
    {
        const project = operation.type === 'identity' ? operation.label === 'createInTree' : operation.source === 'board';
        const label = !project ? geneoText('sync.canvas')
            : operation.type === 'recordField' ? geneoSyncProjectLabel(records.get(operation.recordId)) : geneoReviewText('familyTree');
        counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [...counts];
}

function geneoReviewSummary(draft, plan)
{
    const ids = new Set(plan.operations.map(operation => operation.personId).filter(Boolean));
    const records = new Map(geneoSyncRecords(draft).map(item => [item.id, item]));
    const recordIds = new Set(plan.operations.filter(operation => operation.type === 'recordField').map(operation => operation.recordId));
    const people = [...ids].map(id =>
    {
        const person = draft.people.find(item => item.id === id);
        return `<section class="gr-summary-person">${geneoReviewIdentity(person, true)}${geneoReviewPersonOperations(draft, person, plan, false)}<button type="button" class="gr-text" data-gr-person="${escapeHtml(id)}">${escapeHtml(geneoReviewText('reviewPerson'))}</button></section>`;
    });
    const recordSections = [...recordIds].filter(id => records.has(id)).map(id =>
    {
        const item = records.get(id);
        const operations = plan.operations.filter(operation => operation.type === 'recordField' && operation.recordId === id);
        return `<section class="gr-summary-person"><div class="gr-identity"><span class="gr-avatar gr-record-icon" aria-hidden="true">${item.type === 'place' ? icon.mapPin : icon.note}</span><span><strong>${escapeHtml(item.name)}</strong></span></div>
            <ul class="gr-operation-list">${operations.map(operation => `<li><strong>${escapeHtml(operation.source === 'board' ? geneoSyncProjectLabel(item) : geneoText('recordSync.onCanvas'))}</strong> · ${escapeHtml(operation.label)}: ${escapeHtml(operation.value)}</li>`).join('')}</ul>
            <button type="button" class="gr-text" data-gr-record="${escapeHtml(id)}">${escapeHtml(geneoText('sync.review'))}</button></section>`;
    });
    return `<div class="gr-final"><h3>${escapeHtml(geneoReviewText('selectedChanges'))}</h3>${[...people, ...recordSections].join('') || `<p class="gr-muted">${escapeHtml(geneoReviewText('noChangesSelected'))}</p>`}</div>`;
}

// The detail pane: several ticked objects, one record, or one person.
function geneoReviewDetail(draft, plan)
{
    if (draft.bulkView && draft.ticked.size >= 2) return geneoReviewBulkDetail(draft, plan);
    const item = draft.activeRecordId ? geneoSyncRecords(draft).find(record => record.id === draft.activeRecordId) : null;
    if (item) return geneoSyncRecordDetail(draft, item, plan);
    return geneoReviewPersonDetail(draft, plan)
        || `<div class="gr-detail"><p class="gr-review-empty">${escapeHtml(geneoText('sync.chooseObject'))}</p></div>`;
}

// The relationships of a person that a bulk choice can settle: both people
// are linked and the change is clear. Anything else waits for a decision.
function geneoReviewBulkRelations(draft, person, plan, side)
{
    const linked = id => plan.mapping.has(id) && draft.people.some(item => item.id === id);
    return (plan.index?.relationsByPerson?.get(person.id) || []).filter(relation =>
    {
        const status = plan.statuses.get(relation.id);
        if (status === 'sameRelationship' || !relation.ids.every(linked)) return false;
        if (plan.relationshipFields.has(relation.id)) return true;
        // Update canvas makes a line drawn only on the canvas canvas-only.
        if (relation.origin !== 'tree' && side === 'tree') return status === 'notConnectedInTree';
        if (relation.type === 'sibling') return false;
        if (relation.origin === 'tree' ? side !== 'tree' : side !== 'board') return false;
        if (!geneoReviewRelationType(draft, relation, side)) return false;
        return relation.origin === 'tree' || relation.type !== 'child' || geneoReviewTreeFamilyCandidates(draft, relation).length <= 1;
    });
}

// Puts back what a side choice filled in, newest first, where it still holds.
function geneoReviewRestoreFills(draft, fills)
{
    const owners = { fact: draft.fields, record: draft.recordFields, relField: draft.relationshipFields };
    for (const fill of [...fills].reverse())
    {
        if (fill.kind === 'relation')
        {
            if (draft.relationChoices.get(fill.id) === fill.side) geneoStageReviewRelation(draft, fill.id, 'none');
            continue;
        }
        const choices = owners[fill.kind].get(fill.id);
        if (choices?.get(fill.key) !== fill.side) continue;
        if (fill.previous) choices.set(fill.key, fill.previous);
        else choices.delete(fill.key);
        if (!choices.size) owners[fill.kind].delete(fill.id);
    }
}

// Keep canvas ('board') or Keep project ('tree') for the given objects. For
// several objects only fields not chosen one by one are filled; with
// `override`, one object's every field takes the side. Clear relationships
// between linked people are added too. Any change the review cannot apply is
// taken back, so it waits for a decision. Returns what was filled.
// Quick sync copies one side's values over the other, but never an empty value
// over a filled one: the canvas often holds less than the project, and clearing
// a field is left to a pick by hand.
function geneoReviewFillSide(draft, keys, side, override = false)
{
    const plan = geneoTreeImportPreview(draft);
    const fills = [];
    const records = new Map(geneoSyncRecords(draft).map(item => [item.id, item]));
    const empty = geneoReviewText('empty');
    const keepsValue = (canvas, project) => (side === 'board' ? canvas : project) !== empty;
    const fill = (kind, owner, id, key, allowed = true) =>
    {
        if (!owner.has(id)) owner.set(id, new Map());
        const previous = owner.get(id).get(key);
        if (allowed && previous !== side && (override || !previous))
        {
            owner.get(id).set(key, side);
            fills.push({ kind, id, key, side, previous });
        }
        if (!owner.get(id).size) owner.delete(id);
    };
    for (const key of keys)
    {
        const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
        if (kind === 'record')
        {
            const item = records.get(id);
            if (!item?.linked) continue;
            for (const field of item.differences)
                fill('record', draft.recordFields, id, field, !(side === 'board' && item.type === 'note' && field === 'title' && !item.node.name)
                    && keepsValue(...geneoSyncRecordValues(item, field)));
            continue;
        }
        const person = draft.people.find(item => item.id === id);
        const tree = person && getPerson(draft.choices.get(id));
        if (!tree || tree.deleted || tree.projectId !== draft.projectId) continue;
        // A living person has no death details, so their empty death date and
        // place do replace filled ones: keeping them would contradict the status.
        // The status that will be kept: one already picked by hand, otherwise this side's.
        const statusSide = (!override && draft.fields.get(id)?.get('livingStatus')) || side;
        const living = (statusSide === 'board' ? person : tree).livingStatus !== 'Deceased';
        for (const [field, , canvas, project] of geneoTreeImportFields(person, tree))
            fill('fact', draft.fields, id, field, keepsValue(canvas, project) || living && field.startsWith('death.'));
        for (const relation of geneoReviewBulkRelations(draft, person, plan, side))
        {
            const fields = plan.relationshipFields.get(relation.id);
            if (fields) for (const field of fields) fill('relField', draft.relationshipFields, relation.id, field.key, !field[`${side}Blocked`] && keepsValue(field.boardText, field.treeText));
            else if (!draft.relationChoices.has(relation.id))
            {
                geneoStageReviewRelation(draft, relation.id, side);
                if (draft.relationChoices.get(relation.id) === side) fills.push({ kind: 'relation', id: relation.id, side });
                draft.error = '';
            }
        }
    }
    const checked = geneoTreeImportPreview(draft);
    const blocked = new Set(checked.errors.flatMap(error => [error.relationId, error.personId, error.recordId]).filter(Boolean));
    geneoReviewRestoreFills(draft, fills.filter(item => blocked.has(item.id)));
    return fills.filter(item => !blocked.has(item.id));
}

// The side chosen for every ticked object: takes back the last bulk choice first.
function geneoReviewApplyBulk(draft)
{
    geneoReviewRestoreFills(draft, draft.bulkFilled || []);
    draft.bulkFilled = draft.bulkSide && draft.ticked.size >= 2 ? geneoReviewFillSide(draft, draft.ticked, draft.bulkSide) : [];
}

// Several ticked objects: Quick sync for all of them, then each object with the
// same cards as when it is open alone, so any value can still be picked by hand.
function geneoReviewBulkDetail(draft, plan)
{
    const records = new Map(geneoSyncRecords(draft).map(item => [item.id, item]));
    const shownRelations = new Set();
    let canvasEnabled = false;
    let projectEnabled = false;
    const block = (avatar, name, open, openAttribute, body) => `<section class="gr-bulk-object">
        <header class="gr-bulk-head">${avatar}<h3>${escapeHtml(name)}</h3>
        <span class="gr-bulk-state ${open ? 'is-open' : ''}">${escapeHtml(open ? geneoText('sync.leftToChoose', { count: open }) : geneoText('sync.allChosen'))}</span>
        <button type="button" class="gr-text" ${openAttribute}>${escapeHtml(geneoText('sync.review'))}</button></header>${body}</section>`;
    const blocks = [...draft.ticked].map(key =>
    {
        const id = key.slice(key.indexOf(':') + 1);
        if (key.startsWith('record:'))
        {
            const item = records.get(id);
            if (!item?.linked) return '';
            const fills = geneoSyncRecordFills(item);
            canvasEnabled ||= fills.canvasEnabled;
            projectEnabled ||= fills.projectEnabled;
            const open = item.differences.filter(field => !draft.recordFields.get(id)?.get(field)).length;
            return block(`<span class="gr-avatar gr-record-icon is-${item.type}" aria-hidden="true">${item.type === 'place' ? icon.mapPin : icon.note}</span>`,
                item.name, open, `data-gr-record="${escapeHtml(id)}"`, geneoSyncRecordRows(draft, item));
        }
        const person = draft.people.find(item => item.id === id);
        const options = person && geneoReviewPersonChoices(draft, person, plan);
        if (!options) return '';
        canvasEnabled ||= options.canvasEnabled;
        projectEnabled ||= options.projectEnabled;
        return block(geneoReviewAvatar(person, true), geneoPersonDisplayName(person), options.open, `data-gr-person="${escapeHtml(id)}"`,
            geneoReviewFactRows(draft, person, options.tree, false) + geneoReviewRelations(draft, person, plan, shownRelations));
    }).join('');
    const kinds = new Set([...draft.ticked].map(key => key.startsWith('record:') ? records.get(key.slice(7))?.type : 'person'));
    const only = kinds.size === 1 ? [...kinds][0] : '';
    const [updateKey, projectIcon] = only === 'person' ? ['sync.updateTree', icon.tree] : only === 'place' ? ['sync.updatePlaces', icon.mapPin]
        : only === 'note' ? ['sync.updateNotes', icon.note] : ['sync.updateProject', icon.folder];
    return `<div class="gr-detail gr-bulk">${geneoReviewQuickBar({ side: draft.bulkSide, attribute: 'data-gr-bulk',
        updateLabel: geneoText(updateKey), projectIcon, canvasEnabled, projectEnabled })}
        <header class="gr-head"><div class="gr-head-name"><h3>${escapeHtml(geneoText('sync.selectedTitle', { count: draft.ticked.size }))}</h3>
        <p>${escapeHtml(geneoText('sync.bulkHint'))}</p></div></header>${blocks}</div>`;
}

const GENEO_REVIEW_PLAN_DOMAINS = ['people', 'families', 'boards', 'places', 'events', 'archive', 'notes', 'sources'];

function geneoTreeImportRender(reusePlan = false, action = reusePlan ? 'syncPresentation' : 'syncStage', region = 'all')
{
    if (typeof appPerf !== 'undefined' && appPerf.enabled('Geneograph') && !appPerf.currentDetailed('Geneograph'))
        return appPerf.run('Geneograph', 'review', () => geneoTreeImportRenderBody(reusePlan, region), action);
    return geneoTreeImportRenderBody(reusePlan, region);
}

function geneoReviewPreviewForRender(draft, reusePlan, trace)
{
    const read = acquireProjectReadModel(draft.projectId);
    const token = read.revisionToken(GENEO_REVIEW_PLAN_DOMAINS);
    const board = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
    const cached = draft.preview;
    const canReuse = reusePlan && token !== null && cached?.token === token && cached.generation === read.generation
        && cached.language === state.language && cached.board === board && cached.diagram === board?.diagram && cached.modifiedAt === board?.modifiedAt;
    const build = () => geneoTreeImportPreview(draft);
    if (trace) appPerf.count(trace, canReuse ? 'syncPlanHits' : 'syncPlanMisses', 1, true);
    const plan = canReuse ? cached.plan : trace ? appPerf.phase(trace, 'projection', build) : build();
    draft.preview = { token, generation: read.generation, language: state.language, board, diagram: board?.diagram, modifiedAt: board?.modifiedAt, plan };
    return plan;
}

function geneoEnhanceReviewSelects(container)
{
    container?.querySelectorAll('select.common-select').forEach(select =>
    {
        if (select.parentElement.classList.contains('common-select-shell')) return;
        const shell = document.createElement('span'); shell.className = 'common-select-shell';
        select.before(shell); shell.append(select);
        const chevron = document.createElement('span'); chevron.className = 'common-select-chevron'; chevron.setAttribute('aria-hidden', 'true'); chevron.innerHTML = icon.chevron;
        shell.append(chevron);
    });
}

function geneoStampReviewFocus(container)
{
    container?.querySelectorAll('button, input, select').forEach(element =>
    {
        element.dataset.grFocus = [...element.attributes].filter(attribute => attribute.name.startsWith('data-gr-') && attribute.name !== 'data-gr-focus').map(attribute => `${attribute.name}:${attribute.value}`).join('|') + (element.dataset.source || '');
    });
}

function geneoReplaceReviewDetail(body, html)
{
    const current = body.querySelector('.gr-detail');
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const next = holder.firstElementChild;
    if (current && next) { current.replaceWith(next); return next; }
    if (!current && next) { body.append(next); return next; }
    return null;
}

function geneoUpdateReviewRailDom(railEl, parts, includeChrome)
{
    if (includeChrome)
    {
        const filterEl = railEl.querySelector('.gr-filter');
        if (filterEl)
        {
            const holder = document.createElement('div');
            holder.innerHTML = parts.filterHtml;
            const nextFilter = holder.firstElementChild;
            if (nextFilter) filterEl.replaceWith(nextFilter);
        }
        const controls = railEl.querySelector('.gr-rail-controls');
        if (controls) controls.innerHTML = parts.chipsHtml;
    }
    const peopleList = railEl.querySelector('.gr-people-list');
    if (peopleList) peopleList.innerHTML = parts.rowsHtml;
    return peopleList;
}

function geneoTreeImportRenderBody(reusePlan, region = 'all')
{
    const draft = geneoTreeImportDraft;
    const modal = modalBackdrop.querySelector('.geneo-family-review');
    if (!draft || !modal) return;
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    const previousPlan = draft.preview?.plan || null;
    const plan = geneoReviewPreviewForRender(draft, reusePlan, trace);
    if (trace) appPerf.count(trace, 'visiblePeople', draft.people.length);
    const body = modal.querySelector('[data-gr-body]');
    const railEl = body?.querySelector('.gr-rail');
    const detailEl = body?.querySelector('.gr-detail');
    const mounted = Boolean(railEl && detailEl);
    let effectiveRegion = plan !== previousPlan ? 'all' : region;
    const filterMenuEl = mounted ? railEl.querySelector('.gr-filter-menu') : null;
    if (mounted && !draft.filterOpen && filterMenuEl)
    {
        filterMenuEl.remove();
        railEl.querySelector('[data-gr-filter-toggle]')?.setAttribute('aria-expanded', false);
    }
    else if (mounted && draft.filterOpen && !filterMenuEl && !['rail', 'all'].includes(effectiveRegion))
        effectiveRegion = 'all';
    const active = document.activeElement;
    const focusKey = active && modal.contains(active) ? active.dataset.grFocus : '';
    const selection = active instanceof HTMLInputElement ? active.selectionStart : null;
    const measure = (stage, fn) => trace ? appPerf.phase(trace, stage, fn) : fn();
    const localized = [];
    if (mounted && effectiveRegion === 'railList')
    {
        const parts = measure('rail', () => geneoReviewRailParts(draft, plan, { listOnly: true }));
        const peopleList = measure('dom', () => geneoUpdateReviewRailDom(railEl, parts, false));
        if (peopleList) geneoStampReviewFocus(peopleList);
        return;
    }
    if (mounted && effectiveRegion === 'rail')
    {
        const parts = measure('rail', () => geneoReviewRailParts(draft, plan));
        measure('dom', () => geneoUpdateReviewRailDom(railEl, parts, true));
        geneoStampReviewFocus(railEl);
        if (focusKey)
        {
            const target = [...railEl.querySelectorAll('[data-gr-focus]')].find(element => element.dataset.grFocus === focusKey);
            target?.focus({ preventScroll: true });
        }
        return;
    }
    if (mounted && effectiveRegion === 'summary')
    {
        const changes = modal.querySelector('[data-gr-changes]');
        const html = measure('reviewSummary', () => draft.summaryOpen ? geneoReviewSummary(draft, plan) : '');
        measure('dom', () => { changes.innerHTML = html; changes.hidden = !draft.summaryOpen; });
        const summaryBtn = modal.querySelector('[data-gr-summary]');
        summaryBtn.setAttribute('aria-expanded', Boolean(draft.summaryOpen));
        if (draft.summaryOpen) geneoStampReviewFocus(changes);
        return;
    }
    const scrolls = ['.gr-rail', '.gr-detail', '.gr-final'].map(selector => [selector, modal.querySelector(selector)?.scrollTop || 0]);
    modal.classList.toggle('gr-mobile-detail', draft.mobileDetail);
    if (mounted && effectiveRegion === 'selection')
    {
        const parts = measure('rail', () => geneoReviewRailParts(draft, plan, { listOnly: true }));
        const detailHtml = measure('reviewDetail', () => geneoReviewDetail(draft, plan));
        let nextDetail = null;
        const peopleList = measure('dom', () =>
        {
            const list = geneoUpdateReviewRailDom(railEl, parts, false);
            nextDetail = geneoReplaceReviewDetail(body, detailHtml);
            return list;
        });
        if (!draft.summaryOpen)
        {
            const changes = modal.querySelector('[data-gr-changes]');
            changes.innerHTML = '';
            changes.hidden = true;
            modal.querySelector('[data-gr-summary]').setAttribute('aria-expanded', false);
        }
        const reviewError = modal.querySelector('[data-gr-locate-error]');
        const affected = plan.errors.find(error => error.personId && draft.people.some(person => person.id === error.personId));
        reviewError.hidden = !affected || affected.personId === draft.activePersonId;
        reviewError.dataset.grLocateError = affected?.personId || '';
        for (const container of [peopleList, nextDetail].filter(Boolean))
        {
            geneoEnhanceReviewSelects(container);
            geneoStampReviewFocus(container);
        }
        for (const [selector, scroll] of scrolls) if (modal.querySelector(selector)) modal.querySelector(selector).scrollTop = scroll;
        return;
    }
    const parts = measure('rail', () => geneoReviewRailParts(draft, plan));
    const detailHtml = measure('reviewDetail', () => geneoReviewDetail(draft, plan));
    const changes = modal.querySelector('[data-gr-changes]');
    const summaryHtml = measure('reviewSummary', () => draft.summaryOpen ? geneoReviewSummary(draft, plan) : '');
    if (!mounted)
    {
        const railHtml = `<nav class="gr-rail" aria-label="${escapeHtml(geneoText('sync.objects'))}">
            <div class="gr-search-row">${geneoReviewSearch(geneoText('sync.search'), draft.search, 'data-gr-search')}
            ${parts.filterHtml}</div>
            <div class="gr-rail-controls">${parts.chipsHtml}</div>
            <div class="gr-people-list">${parts.rowsHtml}</div></nav>`;
        const html = measure('detail', () => `${railHtml}${detailHtml}`);
        measure('dom', () => { body.innerHTML = html; });
        localized.push(modal);
    }
    else
    {
        const searchInput = railEl.querySelector('[data-gr-search]');
        if (searchInput && searchInput.value !== draft.search) searchInput.value = draft.search;
        measure('dom', () =>
        {
            geneoUpdateReviewRailDom(railEl, parts, true);
            const nextDetail = geneoReplaceReviewDetail(body, detailHtml);
            if (nextDetail) localized.push(nextDetail);
        });
        localized.push(railEl);
    }
    changes.innerHTML = summaryHtml;
    changes.hidden = !draft.summaryOpen;
    if (draft.summaryOpen && mounted) localized.push(changes);
    for (const container of localized) geneoEnhanceReviewSelects(container);
    modal.querySelector('[data-gr-error]').textContent = draft.error || plan.error || '';
    const blockedField = plan.errors.find(error => error.relationId && draft.relationshipFields.has(error.relationId));
    const clearField = modal.querySelector('[data-gr-reset-blocked-fields]');
    clearField.hidden = !blockedField;
    clearField.dataset.grResetBlockedFields = blockedField?.relationId || '';
    const reviewError = modal.querySelector('[data-gr-locate-error]');
    const affected = plan.errors.find(error => error.personId && draft.people.some(person => person.id === error.personId));
    reviewError.hidden = !affected || affected.personId === draft.activePersonId;
    reviewError.dataset.grLocateError = affected?.personId || '';
    modal.querySelector('[data-gr-refresh]').hidden = !plan.errors.some(error => error.code === 'aReviewedRecordChangedRefreshThe');
    const counts = geneoReviewChangeCounts(draft, plan).map(([label, count]) => `${label}: ${geneoText('sync.changes', { count })}`);
    modal.querySelector('[data-gr-summary]').textContent = counts.join(' · ') || geneoReviewText('noChangesSelected');
    // With nothing selected the summary is plain text, not something to open.
    modal.querySelector('[data-gr-summary]').disabled = !counts.length;
    if (!counts.length && draft.summaryOpen)
    {
        draft.summaryOpen = false;
        modal.querySelector('[data-gr-changes]').hidden = true;
    }
    modal.querySelector('[data-gr-summary]').setAttribute('aria-expanded', Boolean(draft.summaryOpen));
    const next = modal.querySelector('[data-gr-next]');
    next.textContent = geneoReviewText('applyChanges');
    next.disabled = !plan.patches.length || Boolean(plan.error);
    const selected = modal.querySelector('[data-gr-selected]');
    selected.hidden = draft.ticked.size < 2;
    selected.textContent = geneoText('sync.selected', { count: draft.ticked.size });
    for (const container of localized) geneoStampReviewFocus(container);
    if (mounted) geneoStampReviewFocus(modal.querySelector('.gr-footer'));
    for (const [selector, scroll] of scrolls) if (modal.querySelector(selector)) modal.querySelector(selector).scrollTop = scroll;
    if (focusKey)
    {
        const currentActive = document.activeElement;
        const target = [...modal.querySelectorAll('[data-gr-focus]')].find(element => element.dataset.grFocus === focusKey);
        if (target && target !== currentActive) target.focus({ preventScroll: true });
        if (target && target instanceof HTMLInputElement && ['text', 'search'].includes(target.type) && selection !== null && target !== currentActive)
            target.setSelectionRange(selection, selection);
    }
}

function geneoStageReviewBoardLink(draft, person, targetId)
{
    const target = draft.people.find(item => item.id === targetId);
    const treeId = draft.choices.get(person.id);
    const tree = getPerson(treeId);
    const affected = [person.id, target?.id];
    const hasTransfers = affected.some(id => draft.fields.get(id)?.size || draft.rowIdentityOrigins?.has(id))
        || geneoReviewAllRelations(draft).some(relation => relation.ids.some(id => affected.includes(id))
            && (draft.relationChoices.has(relation.id) || draft.relationshipFields.has(relation.id)));
    if (!target || target.treePersonId || draft.choices.get(target.id) !== 'skip' || !tree || tree.deleted || tree.projectId !== draft.projectId)
        draft.error = geneoReviewText('chooseAnUnlinkedBoardPerson');
    else if (hasTransfers) draft.error = geneoReviewText('clearSelectedTransfersForThesePeople');
    else
    {
        draft.boardLinkMoves.set(person.id, { from: person.id, to: target.id, treeId,
            previous: draft.choices.get(person.id), previousTarget: draft.choices.get(target.id) });
        draft.choices.set(person.id, 'unlink');
        draft.choices.set(target.id, treeId);
        draft.activePersonId = target.id;
    }
}

function geneoStageReviewTreeLink(draft, person, treeId)
{
    const duplicate = geneoReviewDuplicate(draft, person.id, treeId);
    const hasTransfers = draft.fields.get(person.id)?.size || draft.rowIdentityOrigins?.has(person.id)
        || geneoReviewAllRelations(draft).some(relation => relation.ids.includes(person.id)
            && (draft.relationChoices.has(relation.id) || draft.relationshipFields.has(relation.id)));
    if (hasTransfers && draft.choices.get(person.id) !== treeId)
        draft.error = geneoReviewText('clearSelectedTransfersForThesePeople');
    else if (duplicate) draft.error = geneoReviewText('thisTreePersonIsAlreadyRepresented');
    else
    {
        geneoReviewUndoAutoRelation(draft, person.id);
        if (draft.choices.get(person.id) !== treeId)
        {
            draft.choices.set(person.id, treeId);
            draft.fields.delete(person.id);
        }
    }
}

function geneoStageReviewRelation(draft, id, direction)
{
    const relation = geneoReviewAllRelations(draft).find(item => item.id === id);
    if (!relation) return;
    const old = draft.relationChoices.get(id);
    if (direction === 'none' || old === direction)
    {
        geneoReviewUndoRecordRow(draft, id);
        // Clear the row's chosen person as well as its transfer. An explicit empty
        // destination prevents match suggestions from filling the tile again.
        for (const personId of relation.ids)
        {
            const key = `${id}|${personId}`;
            if (draft.relativeTargets.has(key)) draft.relativeTargets.set(key, 'create');
        }
    }
    else
    {
        if ([...draft.boardLinkMoves.values()].some(move => relation.ids.includes(move.from) || relation.ids.includes(move.to)))
        {
            draft.error = geneoReviewText('applyOrUndoTheLinkChange');
            return;
        }
        const targets = direction === 'board' ? relation.ids.map(personId => [personId, geneoReviewRelativeTarget(draft, relation, personId)]) : [];
        if (targets.some(([personId, target]) => target && target !== 'create' && geneoReviewDuplicate(draft, personId, target)))
        {
            draft.error = geneoReviewText('thisTreePersonIsAlreadyRepresented');
            return;
        }
        if (!draft.transferDirections) draft.transferDirections = new Map();
        if (draft.transferDirections.has(id) && draft.transferDirections.get(id) !== direction) draft.transferTypes.set(id, geneoReviewRelationType(draft, relation, direction));
        draft.transferDirections.set(id, direction);
        draft.relationChoices.set(id, direction);
        (draft.relationReviewers ||= new Map()).set(id, draft.activePersonId);
        if (direction === 'board')
        {
            if (!draft.rowIdentityOrigins) draft.rowIdentityOrigins = new Map();
            for (const personId of relation.ids)
            {
                const target = targets.find(([targetPersonId]) => targetPersonId === personId)?.[1];
                if (target && target !== draft.choices.get(personId))
                {
                    if (!draft.rowIdentityOrigins.has(personId)) draft.rowIdentityOrigins.set(personId, { before: draft.choices.get(personId), applied: target });
                    draft.choices.set(personId, target);
                }
            }
        }
    }
}

function geneoOpenReviewPersonPicker(modal, draft, person, mode, anchor, relationId = '')
{
    if (!person) return;
    if (typeof appPerf !== 'undefined' && appPerf.enabled('Geneograph'))
        return appPerf.run('Geneograph', 'picker', () => geneoRenderReviewPersonPicker(modal, draft, person, mode, anchor, relationId), 'syncPicker');
    return geneoRenderReviewPersonPicker(modal, draft, person, mode, anchor, relationId);
}

function geneoRenderReviewPersonPicker(modal, draft, person, mode, anchor, relationId)
{
    const board = mode === 'board';
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    const started = trace ? appPerf.now() : 0;
    const unavailableTreeIds = new Set();
    if (!board)
    {
        const others = draft.diagram.people.filter(item => item.id !== person.id);
        for (const item of others)
            unavailableTreeIds.add(draft.choices.has(item.id) ? draft.choices.get(item.id) : item.treePersonId);
        for (const [key, target] of draft.relativeTargets || [])
            if (others.some(item => key.endsWith('|' + item.id))) unavailableTreeIds.add(target);
    }
    const candidates = board ? draft.people.filter(item => item.id !== person.id).map(item => ({
        id: item.id,
        describe: () => ({ name: geneoPersonDisplayName(item), dates: geneoPersonLifeDates(item), avatar: geneoPersonAvatarModel(item) }),
        searchFields: () => ({ name: geneoPersonDisplayName(item), dates: geneoPersonLifeDates(item),
            avatar: { names: { ...normalizeGeneographPersonNames(item), display: geneoPersonDisplayName(item) } } }),
        unavailable: item.treePersonId || draft.choices.get(item.id) !== 'skip' ? geneoReviewText('alreadyLinked') : ''
    })) : geneoTreeImportMatches(person, draft.projectId, draft, { evaluateEligibility: false }).map(({ person: item, context, displayName }) => ({
        id: item.id,
        describe: () => ({ name: personDisplayName(item), dates: connectPersonLifeLine(item), avatar: item }),
        searchFields: () => ({ name: personDisplayName(item), dates: connectPersonLifeLine(item), avatar: item,
            searchText: [displayName, getPlaceEventDisplay(item.birth), ...context].filter(Boolean).join(' ') }),
        unavailable: unavailableTreeIds.has(item.id) ? geneoReviewText('alreadyLinked') : ''
    }));
    if (trace)
    {
        appPerf.span(trace, 'query', appPerf.now() - started);
        appPerf.count(trace, 'recordsMatched', candidates.length);
    }
    openSinglePersonPicker({ candidates,
        subtitle: geneoReviewText(board ? 'chooseABoardPersonToLink' : 'chooseAFamilyTreePersonTo',
            { name: board ? personDisplayName(getPerson(draft.choices.get(person.id))) : geneoPersonDisplayName(person) }),
        onSelect: id =>
        {
            if (geneoTreeImportDraft !== draft) return;
            draft.error = '';
            if (board) geneoStageReviewBoardLink(draft, person, id);
            else if (mode === 'relative') geneoStageReviewRelativeTarget(draft, relationId, person.id, id);
            else geneoStageReviewTreeLink(draft, person, id);
            const selectionTrace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
            if (selectionTrace) appPerf.measure(selectionTrace, 'dom', geneoTreeImportRender);
            else geneoTreeImportRender();
            if (mode === 'relative')
            {
                const row = [...modal.querySelectorAll('[data-gr-record-row]')].find(item => item.dataset.grRecordRow === relationId);
                if (row) { row.tabIndex = -1; row.focus({ preventScroll: true }); return; }
            }
            const heading = modal.querySelector('.gr-head h3');
            if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
        }
    });
}

function geneoStageReviewRelativeTarget(draft, relationId, personId, target)
{
    const relation = geneoReviewAllRelations(draft).find(item => item.id === relationId);
    if (!relation || !relation.ids.includes(personId)) return;
    if (target !== 'create' && geneoReviewDuplicate(draft, personId, target))
    {
        draft.error = geneoReviewText('thisTreePersonIsAlreadyRepresented');
        return;
    }
    const previous = draft.relativeTargets.get(`${relationId}|${personId}`) || draft.choices.get(personId);
    if (previous !== target)
    {
        // A row-selected identity may also be used by other staged relationships.
        // Undo those transfers before changing its endpoint, leaving unrelated rows intact.
        const affected = geneoReviewAllRelations(draft).filter(item => item.id === relationId
            || draft.rowIdentityOrigins?.has(personId) && item.ids.includes(personId));
        for (const item of affected)
        {
            geneoReviewUndoRecordRow(draft, item.id);
            draft.relationshipFields.delete(item.id);
        }
    }
    draft.relativeTargets.set(`${relationId}|${personId}`, target);
    const type = draft.transferTypes.get(relationId) || geneoReviewRelationType(draft, relation, 'board');
    const families = relation.type === 'child' ? geneoReviewTreeFamilyCandidates(draft, relation) : [];
    const ready = relation.ids.every(id => !['', 'skip', 'unlink'].includes(geneoReviewRelativeTarget(draft, relation, id)))
        && (relation.type !== 'sibling' || draft.siblingFamilies.has(relationId))
        && (families.length <= 1 || draft.treeFamilyChoices.has(relationId));
    if (type && ready && draft.relationChoices.get(relationId) !== 'board')
        geneoStageReviewRelation(draft, relationId, 'board');
}

function openGeneographTreeImport(options = {})
{
    if (typeof appPerf !== 'undefined' && appPerf.enabled('Geneograph'))
        return appPerf.run('Geneograph', 'review', () => openGeneographTreeImportBody(options), 'syncOpen');
    return openGeneographTreeImportBody(options);
}

// Opens the Sync dialog (#908). With a person or a place card or sticky it
// opens filtered to that object; without one it lists every object.
// An open filter or person menu is the dialog's popup, so Escape closes only the menu, not Sync.
function geneoReviewTrackPopup(modal, draft)
{
    const open = draft.filterOpen || draft.personMenuOpen;
    if (!open) { clearModalPopup(modal); return; }
    setModalPopup({ element: modal, close: ({ restoreFocus = true } = {}) =>
    {
        const toggle = draft.personMenuOpen ? '[data-gr-person-menu]' : '[data-gr-filter-toggle]';
        const region = draft.personMenuOpen ? 'selection' : 'rail';
        draft.filterOpen = false;
        draft.personMenuOpen = false;
        if (!restoreFocus || geneoTreeImportDraft !== draft) return;
        geneoTreeImportRender(true, 'syncPresentation', region);
        modal.querySelector(toggle)?.focus();
    } });
}

function openGeneographTreeImportBody(options)
{
    const board = selectedGeneographBoard();
    if (!board || board.projectId !== currentProjectId()) return;
    const represented = new Set(board.diagram.nodes.filter(node => node.type === 'person').map(node => node.personId));
    const startId = represented.has(options.personId) ? options.personId : board.diagram.people.find(person => represented.has(person.id))?.id || '';
    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    const prepare = () =>
    {
        const draft = geneoReviewDraft(board, startId);
        geneoSyncReadRecords(draft, board);
        return draft;
    };
    const draft = geneoTreeImportDraft = trace ? appPerf.phase(trace, 'input', prepare) : prepare();
    if (options.nodeId && draft.recordIds.includes(options.nodeId))
    {
        draft.activeRecordId = options.nodeId;
        draft.focus = `record:${options.nodeId}`;
    }
    else if (represented.has(options.personId)) draft.focus = `person:${options.personId}`;
    else
    {
        // From the toolbar: start with the first object that has something to review.
        const plan = geneoTreeImportPreview(draft);
        const first = geneoReviewObjects(draft, plan).find(entry => geneoReviewObjectGroup(entry) === 'review');
        if (first?.kind === 'record') draft.activeRecordId = first.id;
        else if (first) draft.activePersonId = first.id;
    }
    openModal(`<div class="modal geneo-family-review" role="dialog" aria-modal="true" aria-labelledby="geneoReviewTitle">
        <header class="modal-header"><h2 id="geneoReviewTitle">${escapeHtml(geneoText('sync.title'))}</h2><button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></header>
        <div class="gr-body" data-gr-body></div>
        <div class="gr-changes" id="grSelectedChanges" data-gr-changes role="region" aria-label="${escapeHtml(geneoReviewText('selectedChanges'))}" hidden></div>
        <div class="gr-errors"><span role="alert" data-gr-error></span><button type="button" class="gr-text" data-gr-refresh hidden>${escapeHtml(geneoReviewText('refreshReview'))}</button><button type="button" class="gr-text" data-gr-reset-blocked-fields hidden>${escapeHtml(geneoReviewText('clearSelectedChanges'))}</button><button type="button" class="gr-text" data-gr-locate-error hidden>${escapeHtml(geneoReviewText('reviewPerson'))}</button></div>
        <footer class="modal-footer"><span class="gr-selected-count" data-gr-selected hidden></span><button type="button" class="gr-footer-summary gr-text" data-gr-summary aria-controls="grSelectedChanges" aria-expanded="false" title="${escapeHtml(geneoReviewText('showSelectedChanges'))}"></button><button type="button" class="button secondary" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button><button class="button primary" type="button" data-gr-next>${escapeHtml(geneoReviewText('applyChanges'))}</button></footer></div>`);
    const modal = modalBackdrop.querySelector('.geneo-family-review');
    modalBackdrop.beforeClose = () => { geneoTreeImportDraft?.applyAbort?.abort(); };
    modalBackdrop.onCleanup = () => { geneoTreeImportDraft = null; };
    modal.addEventListener('click', event =>
    {
        const draft = geneoTreeImportDraft;
        if (!draft) return;
        const dismissFilter = draft.filterOpen && !event.target.closest('.gr-filter')
            || draft.personMenuOpen && !event.target.closest('.gr-person-menu');
        if (dismissFilter && !event.target.closest('.gr-filter')) draft.filterOpen = false;
        if (dismissFilter && !event.target.closest('.gr-person-menu')) draft.personMenuOpen = false;
        const button = event.target.closest('button');
        if (button?.hasAttribute('data-close')) { draft.applyAbort?.abort(); return; }
        if (draft.applying || !button || button.disabled)
        { if (dismissFilter && !draft.applying) { geneoTreeImportRender(true); geneoReviewTrackPopup(modal, draft); } return; }
        const person = draft.people.find(item => item.id === draft.activePersonId);
        draft.error = '';
        if (button.hasAttribute('data-gr-change-anchor') || button.hasAttribute('data-gr-link') || button.hasAttribute('data-gr-relative-search'))
        {
            const relative = button.hasAttribute('data-gr-relative-search');
            draft.personMenuOpen = false;
            clearModalPopup(modal);
            geneoOpenReviewPersonPicker(modal, draft, relative ? geneoReviewPersonById(draft, button.dataset.person) : person,
                relative ? 'relative' : button.hasAttribute('data-gr-link') ? 'tree' : 'board', button, button.dataset.relation);
            return;
        }
        else if (button.hasAttribute('data-gr-person-menu')) draft.personMenuOpen = !draft.personMenuOpen;
        else if (button.hasAttribute('data-gr-link-match')) geneoStageReviewTreeLink(draft, person, button.dataset.grLinkMatch);
        else if (button.hasAttribute('data-gr-quick')) geneoReviewFillSide(draft, [geneoReviewActiveKey(draft)], button.dataset.grQuick, true);
        else if (button.hasAttribute('data-gr-relation-setup')) draft.relationshipExpanded.set(button.dataset.grRelationSetup, true);
        else if (button.hasAttribute('data-gr-select-mode')) draft.selectMode = true;
        else if (button.hasAttribute('data-gr-select-done'))
        {
            draft.selectMode = false; draft.ticked.clear(); draft.bulkView = false; draft.bulkSide = ''; draft.bulkFilled = [];
        }
        else if (button.hasAttribute('data-gr-select-all'))
        {
            const keys = geneoReviewVisibleObjects(draft, draft.preview.plan).filter(entry => geneoReviewObjectGroup(entry) === 'review').map(entry => entry.key);
            const all = keys.every(key => draft.ticked.has(key));
            for (const key of keys) all ? draft.ticked.delete(key) : draft.ticked.add(key);
            draft.bulkView = draft.ticked.size >= 2;
            geneoReviewApplyBulk(draft);
        }
        else if (button.hasAttribute('data-gr-scope')) { draft.scope = button.dataset.grScope || 'board'; draft.filterOpen = false; }
        else if (button.hasAttribute('data-gr-type')) draft.type = button.dataset.grType;
        else if (button.hasAttribute('data-gr-focus-clear')) draft.focus = '';
        else if (button.hasAttribute('data-gr-synced')) draft.syncedOpen = button.getAttribute('aria-expanded') !== 'true';
        else if (button.hasAttribute('data-gr-filter-toggle')) draft.filterOpen = !draft.filterOpen;
        else if (button.hasAttribute('data-gr-person') || button.hasAttribute('data-gr-locate') || button.hasAttribute('data-gr-locate-error'))
        {
            draft.activePersonId = button.dataset.grPerson || button.dataset.grLocate || button.dataset.grLocateError;
            draft.activeRecordId = '';
            draft.summaryOpen = false; draft.mobileDetail = true; draft.bulkView = false;
            if (button.hasAttribute('data-gr-locate')) { draft.scope = 'board'; draft.search = ''; draft.type = 'all'; draft.focus = ''; }
        }
        else if (button.hasAttribute('data-gr-record'))
        {
            draft.activeRecordId = button.dataset.grRecord;
            draft.summaryOpen = false; draft.mobileDetail = true; draft.bulkView = false;
        }
        else if (button.hasAttribute('data-gr-record-link'))
        {
            const item = geneoSyncRecords(draft).find(record => record.id === button.dataset.grRecordLink);
            if (item) geneoSyncLinkRecord(item);
            return;
        }
        else if (button.hasAttribute('data-gr-record-field'))
        {
            const { grRecordId: id, grRecordField: key, source } = button.dataset;
            if (!draft.recordFields.has(id)) draft.recordFields.set(id, new Map());
            const choices = draft.recordFields.get(id);
            if (choices.get(key) === source) choices.delete(key);
            else choices.set(key, source);
            if (!choices.size) draft.recordFields.delete(id);
        }
        else if (button.hasAttribute('data-gr-note-expand')) (draft.expandedNotes ||= new Set()).add(draft.activeRecordId);
        else if (button.hasAttribute('data-gr-bulk'))
        {
            draft.bulkSide = button.dataset.grBulk;
            geneoReviewApplyBulk(draft);
        }
        else if (button.hasAttribute('data-gr-undo-board-link'))
        {
            const move = draft.boardLinkMoves.get(button.dataset.grUndoBoardLink);
            draft.choices.set(move.from, move.previous);
            draft.choices.set(move.to, move.previousTarget);
            draft.boardLinkMoves.delete(move.from);
            draft.activePersonId = move.from;
        }
        else if (button.hasAttribute('data-gr-list')) draft.mobileDetail = false;
        else if (button.hasAttribute('data-gr-relative-create')) geneoStageReviewRelativeTarget(draft, button.dataset.relation, button.dataset.person, 'create');
        else if (button.hasAttribute('data-gr-identity-new'))
        {
            if (draft.choices.get(person.id) === 'create')
            {
                const relations = draft.preview?.plan?.index?.relationsByPerson?.get(person.id)
                    || geneoReviewAllRelations(draft).filter(item => item.ids.includes(person.id));
                for (const relation of relations)
                    if (draft.relationChoices.has(relation.id)) geneoReviewUndoRecordRow(draft, relation.id);
                draft.rowIdentityOrigins?.delete(person.id);
                draft.choices.set(person.id, 'skip');
            }
            else draft.choices.set(person.id, 'create');
            draft.fields.delete(person.id);
        }
        else if (button.hasAttribute('data-gr-unlink'))
        {
            draft.personMenuOpen = false;
            clearModalPopup(modal);
            geneoReviewConfirmUnlink(modal, draft, person);
            return;
        }
        else if (button.hasAttribute('data-gr-identity-reset'))
        {
            const wasUnlink = draft.choices.get(person.id) === 'unlink';
            geneoReviewUndoAutoRelation(draft, person.id);
            const tree = getPerson(person.treePersonId);
            draft.choices.set(person.id, wasUnlink ? draft.unlinkChoices?.get(person.id) || person.treePersonId || 'skip'
                : tree && !tree.deleted && tree.projectId === draft.projectId ? tree.id : 'skip');
            if (!wasUnlink)
            {
                const relations = draft.preview?.plan?.index?.relationsByPerson?.get(person.id)
                    || geneoReviewAllRelations(draft).filter(item => item.ids.includes(person.id));
                for (const relation of relations)
                {
                    geneoReviewUndoRecordRow(draft, relation.id);
                    draft.relationshipFields.delete(relation.id);
                    for (const id of relation.ids) draft.relativeTargets.delete(`${relation.id}|${id}`);
                }
                draft.rowIdentityOrigins?.delete(person.id);
                draft.fields.delete(person.id);
                draft.choices.set(person.id, tree && !tree.deleted && tree.projectId === draft.projectId ? tree.id : 'skip');
            }
        }
        else if (button.hasAttribute('data-gr-fact'))
        {
            const owner = button.dataset.grOwner || person.id;
            if (!draft.fields.has(owner)) draft.fields.set(owner, new Map());
            const fields = draft.fields.get(owner);
            const key = button.dataset.grFact;
            if (button.dataset.source === 'none' || fields.get(key) === button.dataset.source) fields.delete(key);
            else fields.set(key, button.dataset.source);
        }
        else if (button.hasAttribute('data-gr-reset-blocked-fields'))
            draft.relationshipFields.delete(button.dataset.grResetBlockedFields);
        else if (button.hasAttribute('data-gr-clear-relationship-fields'))
            draft.relationshipFields.delete(button.dataset.grClearRelationshipFields);
        else if (button.hasAttribute('data-gr-relationship-field'))
        {
            const { grRelationshipId: id, grRelationshipField: key, source } = button.dataset;
            const relation = draft.preview?.plan?.index?.relationsById?.get(id) || geneoReviewAllRelations(draft).find(item => item.id === id);
            if ([...draft.boardLinkMoves.values()].some(move => relation?.ids.includes(move.from) || relation?.ids.includes(move.to)))
            {
                draft.error = geneoReviewText('applyOrUndoTheLinkChange');
                geneoTreeImportRender();
                return;
            }
            const choices = draft.relationshipFields.get(id) || new Map();
            if (choices.get(key) === source) choices.delete(key);
            else choices.set(key, source);
            if (choices.size) draft.relationshipFields.set(id, choices);
            else draft.relationshipFields.delete(id);
        }
        else if (button.hasAttribute('data-gr-relation')) geneoStageReviewRelation(draft, button.dataset.grRelation, button.dataset.source);
        else if (button.hasAttribute('data-gr-next'))
        {
            (typeof geneoTreeImportApply === 'function' ? geneoTreeImportApply() : geneoTreeImportCommit()); return;
        }
        else if (button.hasAttribute('data-gr-summary')) draft.summaryOpen = !draft.summaryOpen;
        else if (button.hasAttribute('data-gr-refresh'))
        {
            draft.applyAbort?.abort();
            const current = getGeneographBoard(draft.boardId, { projectId: draft.projectId });
            draft.baseline = geneoReviewRecordSnapshot(current);
            draft.diagram = structuredClone(current.diagram);
            const represented = new Set(current.diagram.nodes.filter(item => item.type === 'person').map(item => item.personId));
            draft.people = draft.diagram.people.filter(item => represented.has(item.id));
            draft.relations = geneoTreeImportRelations(draft.diagram, represented);
            geneoReviewPrepareTreeRelationIds(draft);
            for (const item of draft.people)
            {
                if (!draft.choices.has(item.id)) draft.choices.set(item.id, item.treePersonId || 'skip');
                if (!draft.newIds.has(item.id)) draft.newIds.set(item.id, createRuntimeId('person'));
                if (!draft.siblingFamilyIds.has(item.id)) draft.siblingFamilyIds.set(item.id, createRuntimeId('family'));
            }
            for (const family of draft.diagram.families)
                for (const key of [family.id, ...family.partnerIds.map(id => JSON.stringify([family.id, id]))])
                    if (!draft.familyIds.has(key)) draft.familyIds.set(key, createRuntimeId('family'));
            if (!draft.people.some(item => item.id === draft.activePersonId)) draft.activePersonId = draft.anchorId;
            geneoSyncReadRecords(draft, current);
            if (!draft.recordIds.includes(draft.activeRecordId)) draft.activeRecordId = '';
            draft.matchCounts = null;
        }
        else return;
        const presentationOnly = ['scope', 'type', 'focus-clear', 'synced', 'filter-toggle', 'person', 'record', 'locate', 'locate-error', 'list', 'summary', 'note-expand', 'person-menu', 'relation-setup', 'select-mode']
            .some(action => button.hasAttribute(`data-gr-${action}`));
        const region = ['scope', 'type', 'focus-clear', 'synced', 'filter-toggle', 'select-mode'].some(action => button.hasAttribute(`data-gr-${action}`)) ? 'rail'
            : button.hasAttribute('data-gr-summary') ? 'summary'
                : ['person', 'record', 'locate-error', 'list', 'note-expand', 'person-menu', 'relation-setup'].some(action => button.hasAttribute(`data-gr-${action}`)) ? 'selection' : 'all';
        geneoTreeImportRender(presentationOnly, button.hasAttribute('data-gr-refresh') ? 'syncRefresh' : presentationOnly ? 'syncPresentation' : 'syncStage', region);
        geneoReviewTrackPopup(modal, draft);
        if (button.closest('.gr-filter-menu')) modal.querySelector('[data-gr-filter-toggle]')?.focus();
        if (button.hasAttribute('data-gr-filter-toggle') && draft.filterOpen) modal.querySelector('.gr-filter-menu button[aria-pressed="true"]')?.focus();
        if (button.hasAttribute('data-gr-person-menu') && draft.personMenuOpen) modal.querySelector('.gr-menu-list button')?.focus();
        if (button.hasAttribute('data-gr-select-mode') || button.hasAttribute('data-gr-select-done'))
            modal.querySelector(button.hasAttribute('data-gr-select-mode') ? '[data-gr-select-done]' : '[data-gr-select-mode]')?.focus();
        if (['person', 'record', 'locate', 'locate-error'].some(action => button.hasAttribute(`data-gr-${action}`)) && !button.closest('.gr-final'))
        {
            const heading = modal.querySelector('.gr-detail h3');
            if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
        }
        if (button.hasAttribute('data-gr-list')) modal.querySelector('.gr-person.is-selected')?.scrollIntoView({ block: 'nearest' });
    });
    modal.addEventListener('input', event =>
    {
        if (event.target.hasAttribute('data-gr-search')) geneoTreeImportDraft.search = event.target.value;
        else return;
        geneoTreeImportRender(true, 'syncSearch', 'railList');
    });
    modal.addEventListener('change', event =>
    {
        const draft = geneoTreeImportDraft;
        if (!draft || draft.applying) return;
        if (event.target.hasAttribute('data-gr-sibling')) draft.siblingFamilies.set(event.target.dataset.grSibling, event.target.value);
        else if (event.target.hasAttribute('data-gr-parent-type')) draft.parentTypes.set(event.target.dataset.grParentType, event.target.value);
        else if (event.target.hasAttribute('data-gr-transfer-type')) draft.transferTypes.set(event.target.dataset.grTransferType, event.target.value);
        else if (event.target.hasAttribute('data-gr-tree-parents')) draft.treeParentChoices.set(event.target.dataset.grTreeParents, event.target.value);
        else if (event.target.hasAttribute('data-gr-tree-family')) draft.treeFamilyChoices.set(event.target.dataset.grTreeFamily, event.target.value);
        else if (event.target.hasAttribute('data-gr-tick'))
        {
            if (event.target.checked) draft.ticked.add(event.target.dataset.grTick);
            else draft.ticked.delete(event.target.dataset.grTick);
            draft.bulkView = draft.ticked.size >= 2;
            draft.error = '';
            geneoReviewApplyBulk(draft);
        }
        else return;
        geneoTreeImportRender();
    });
    modal.addEventListener('keydown', event =>
    {
        const menu = event.target.closest('.gr-filter-menu');
        if (menu && ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
        {
            event.preventDefault();
            const items = [...menu.querySelectorAll('button')];
            const index = items.indexOf(event.target);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
            return;
        }
    });
    geneoTreeImportRender();
    if (options.match && !draft.activeRecordId) modal.querySelector('[data-gr-link]')?.click();
}
