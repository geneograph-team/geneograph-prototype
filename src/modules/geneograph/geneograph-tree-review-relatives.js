function geneoReviewRelationSubjects(relation, personId)
{
    return relation.type === 'child'
        ? relation.ids.at(-1) === personId ? relation.ids.slice(0, -1) : [relation.ids.at(-1)]
        : relation.ids.filter(id => id !== personId);
}

function geneoReviewRelationType(draft, relation, direction)
{
    if (relation.origin === 'tree' && direction === 'board') return '';
    if (relation.origin === 'tree' && relation.type === 'sibling')
    {
        const family = sampleData.families.find(item => item.id === relation.treeFamilyId);
        const types = geneoReviewFamilyParents(family).map(id => parentChildRelationshipType(family, id, relation.treeIds.at(-1)));
        return new Set(types).size === 1 ? types[0] : '';
    }
    const treeChoice = id => draft.relativeTargets?.get(`${relation.id}|${id}`) || draft.choices.get(id);
    if (relation.type === 'partner')
    {
        const family = direction === 'board' ? draft.diagram.families.find(item => item.id === relation.familyId)
            : sampleData.families.find(item => item.id === relation.treeFamilyId || item.projectId === draft.projectId
                && geneoReviewEqual(geneoReviewFamilyParents(item).sort(), relation.ids.map(treeChoice).sort()));
        return family ? family.relationshipType || 'Unknown relationship' : '';
    }
    if (direction === 'board' && relation.origin !== 'tree' && relation.type === 'child')
    {
        const family = draft.diagram.families.find(item => item.id === relation.familyId);
        const child = family?.children.find(item => item.personId === relation.ids.at(-1));
        const types = relation.ids.slice(0, -1).map(id => geneoReviewParentType(family, child, id));
        return new Set(types).size === 1 ? types[0] || '' : '';
    }
    const treeIds = relation.treeIds || relation.ids.map(treeChoice);
    const candidates = geneoReviewTreeFamilyCandidates(draft, relation);
    const family = relation.treeFamilyId ? sampleData.families.find(item => item.id === relation.treeFamilyId)
        : candidates.length === 1 ? candidates[0] : candidates.find(item => item.id === draft.treeFamilyChoices?.get(relation.id));
    if (!family) return '';
    const types = treeIds.slice(0, -1).map(id => parentChildRelationshipType(family, id, treeIds.at(-1)));
    return new Set(types).size === 1 ? types[0] : '';
}

function geneoReviewRelativeTarget(draft, relation, personId, automaticMatch = id => geneoReviewAutomaticMatch(draft, id))
{
    const explicit = draft.relativeTargets?.get(`${relation.id}|${personId}`);
    if (explicit) return explicit;
    const choice = draft.choices.get(personId);
    if (choice && !['skip', 'unlink'].includes(choice)) return choice;
    if (choice === 'unlink') return '';
    const match = automaticMatch(personId);
    // Equally good people: nobody is chosen until the user picks one.
    if (match?.tied) return '';
    return match?.person.id || 'create';
}

// The best Family Tree person for a board relative, or { tied } when two or
// more people share the top ranking.
function geneoReviewAutomaticMatch(draft, personId)
{
    const person = geneoReviewPersonById(draft, personId);
    const matches = geneoTreeImportMatches(person, draft.projectId, draft, { eligibleOnly: true });
    const tied = matches.filter(match => match.score === matches[0]?.score).length;
    return tied > 1 ? { tied } : matches[0];
}

// Who a canvas relative will be in the Family Tree, or '' for a relative
// already linked on its own, who needs no choice here.
function geneoReviewRelativeIdentityTarget(draft, relation, personId, automaticMatch)
{
    const explicit = draft.relativeTargets.has(`${relation.id}|${personId}`);
    const own = draft.choices.get(personId);
    if (!explicit && own && !['skip', 'unlink'].includes(own)) return '';
    return geneoReviewRelativeTarget(draft, relation, personId, automaticMatch) || 'choose';
}

// Link, beside Add to Family Tree: picks an existing Family Tree person for a
// relative who would otherwise be added as a new person.
function geneoReviewRelativeLinkButton(relation, personId)
{
    return `<button type="button" class="button secondary gr-add" data-gr-relative-search data-relation="${escapeHtml(relation.id)}" data-person="${escapeHtml(personId)}">${icon.link}${escapeHtml(geneoText('sync.link'))}</button>`;
}

// Who a canvas relative will be in the Family Tree, under its row: the match
// with Change and New person, or a prompt when several match. A relative that
// will be added as a new person needs no line: Link sits beside Add in the row,
// or here beside the name when the row stands for two parents.
function geneoReviewRelativeMatchLine(draft, relation, personId, automaticMatch, single)
{
    const target = geneoReviewRelativeIdentityTarget(draft, relation, personId, automaticMatch);
    if (!target || target === 'create' && single) return '';
    const attrs = `data-relation="${escapeHtml(relation.id)}" data-person="${escapeHtml(personId)}"`;
    const button = (attribute, key) => `<button type="button" class="gr-text" ${attribute} ${attrs}>${escapeHtml(geneoText(key))}</button>`;
    const tree = !['choose', 'skip', 'create', 'unlink'].includes(target) ? getPerson(target) : null;
    if (tree)
    {
        const duplicate = geneoReviewDuplicate(draft, personId, tree.id);
        return `<p class="gr-relation-match">${escapeHtml(geneoText('sync.inTreeAs'))} <strong>${escapeHtml(personDisplayName(tree))}</strong>
            ${button('data-gr-relative-search', 'sync.changeMatch')}${button('data-gr-relative-create', 'sync.newPerson')}
            ${duplicate ? `<button type="button" class="gr-text" data-gr-locate="${escapeHtml(duplicate.id)}">${escapeHtml(geneoReviewText('locateExisting'))}</button>` : ''}</p>`;
    }
    if (target === 'create')
    {
        const name = geneoPersonDisplayName(geneoReviewPersonById(draft, personId));
        return `<p class="gr-relation-match"><strong>${escapeHtml(name)}</strong>${geneoReviewRelativeLinkButton(relation, personId)}</p>`;
    }
    const tied = automaticMatch(personId)?.tied;
    return `<p class="gr-relation-match">${escapeHtml(tied ? geneoText('sync.severalMatch', { count: tied }) : geneoText('sync.chooseMatch'))}
        ${button('data-gr-relative-search', 'sync.choose')}${button('data-gr-relative-create', 'sync.newPerson')}</p>`;
}

function geneoReviewRelationshipNotice(fields)
{
    const unavailable = fields.filter(field => field.boardBlocked && field.treeBlocked);
    if (!unavailable.length) return '';
    return `<aside class="gr-relation-notice"><strong>${escapeHtml(geneoReviewText('reviewInTheOriginalRecord'))}</strong>
        ${[...new Set(unavailable.map(field => field.reason).filter(Boolean))].map(reason => `<p>${escapeHtml(geneoReviewText(reason))}</p>`).join('')}
        <ul>${unavailable.map(field => `<li>${escapeHtml(field.displayLabel || [field.context, geneoReviewText(field.label)].filter(Boolean).join(' · '))}
            <span>${escapeHtml(geneoReviewText('onBoard'))}: ${escapeHtml(field.boardText)} · ${escapeHtml(geneoReviewText('familyTree'))}: ${escapeHtml(field.treeText)}</span></li>`).join('')}</ul></aside>`;
}

// Family relationships: one row per relative. Details that differ show as
// cards to pick from; a relative on one side only gets Add to canvas or Add to
// Family Tree. What the app cannot know, such as which parents two siblings
// share, is asked only after Add is pressed.
// shown, when given, collects relationships already listed for another ticked person.
function geneoReviewRelations(draft, person, plan, shown = null)
{
    const personRelations = plan.index?.relationsByPerson ? (plan.index.relationsByPerson.get(person.id) || []) : plan.relations;
    const errorRelationIds = plan.index?.errorRelationIds;
    const relations = personRelations.filter(relation => relation.ids.includes(person.id) && !geneoReviewAutomaticParentLink(draft, relation, person.id)
        && (plan.statuses.get(relation.id) !== 'sameRelationship' || (errorRelationIds ? errorRelationIds.has(relation.id) : plan.errors.some(error => error.relationId === relation.id)))
        && !shown?.has(relation.id));
    for (const relation of relations) shown?.add(relation.id);
    if (!relations.length) return '';
    const familyIndex = typeof acquireProjectReadModel === 'function' ? projectFamilyIndex(acquireProjectReadModel(draft.projectId)) : null;
    const matches = new Map();
    const automaticMatch = id =>
    {
        if (!matches.has(id)) matches.set(id, geneoReviewAutomaticMatch(draft, id));
        return matches.get(id);
    };
    const order = relation => relation.type === 'child' ? relation.ids.at(-1) === person.id ? 0 : 2 : relation.type === 'partner' ? 1 : 3;
    const rows = [...relations].sort((a, b) => order(a) - order(b)).map(relation =>
    {
        const subjects = geneoReviewRelationSubjects(relation, person.id);
        const group = ['parents', 'partners', 'children', 'siblings'][order(relation)];
        const choice = draft.relationChoices.get(relation.id);
        const sourceType = geneoReviewRelationType(draft, relation, choice || (relation.origin === 'tree' ? 'tree' : 'board'));
        const proposedType = draft.transferTypes?.get(relation.id) ?? sourceType;
        const status = plan.statuses.get(relation.id);
        const parentFamilies = relation.origin !== 'tree' && relation.type === 'child' ? geneoReviewTreeFamilyCandidates(draft, relation) : [];
        const error = plan.index?.errorsByRelation ? plan.index.errorsByRelation.get(relation.id) : plan.errors.find(item => item.relationId === relation.id);
        // A relationship that blocks Apply stands out, and its message is tied to it.
        const errorId = error ? `grRelationError-${relation.id}` : '';
        const articleClass = error ? 'gr-relation is-blocked' : 'gr-relation';
        const invalid = error ? ` aria-invalid="true" aria-describedby="${escapeHtml(errorId)}"` : '';
        const title = subjects.map(id => geneoPersonDisplayName(geneoReviewPersonById(draft, id))).join(` ${geneoReviewText('and')} `);
        const first = geneoReviewPersonById(draft, subjects[0]);
        const gender = first?.gender;
        const role = { parents: gender === 'female' ? 'mother' : gender === 'male' ? 'father' : 'parent', partners: 'partner', children: 'child', siblings: 'sibling' }[group];
        const dates = subjects.length === 1 ? geneoPersonLifeDates(first) : '';
        const head = (sub, action = '') => `<div class="gr-relation-head">${geneoReviewAvatar(first, true)}<span class="gr-relation-name"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(sub)}</small></span>${action}</div>`;
        const fields = plan.relationshipFields.get(relation.id);
        if (fields)
        {
            const choices = draft.relationshipFields.get(relation.id);
            return `<article class="${articleClass}" data-gr-record-row="${escapeHtml(relation.id)}"${invalid}>${head([geneoReviewText(role), geneoText('sync.detailsDiffer')].join(' · '))}
                ${!fields.length && status !== 'sameRelationship' ? `<p class="gr-muted">${escapeHtml(geneoReviewText(status))}</p>` : ''}
                <div class="gr-relation-fields">${fields.filter(field => !field.boardBlocked || !field.treeBlocked).map(field =>
                {
                    const label = field.displayLabel || [field.context, geneoReviewText(field.label)].filter(Boolean).join(' · ');
                    return geneoReviewComparisonRow(label, field.boardText, field.treeText, choices?.get(field.key),
                        `data-gr-relationship-field="${escapeHtml(field.key)}" data-gr-relationship-id="${escapeHtml(relation.id)}"`, field);
                }).join('')}</div>
                ${geneoReviewRelationshipNotice(fields)}
                ${error ? `<p class="gr-error" id="${escapeHtml(errorId)}">${icon.warning}<span>${escapeHtml(error.message)}</span></p><button type="button" class="gr-text" data-gr-clear-relationship-fields="${escapeHtml(relation.id)}">${escapeHtml(geneoReviewText('clearSelectedChanges'))}</button>` : ''}</article>`;
        }
        const onTree = relation.origin === 'tree';
        const types = relation.type === 'partner' ? ADD_PERSON_RELATIONSHIP_TYPES : PARENT_CHILD_RELATIONSHIP_TYPES;
        const typeFieldLabel = relation.type === 'partner' ? geneoReviewText('relationshipType') : parentChildRelationshipTypeFieldLabel();
        const ready = relation.ids.every(id => id === person.id || subjects.includes(id)
            ? onTree || !['', 'skip', 'unlink'].includes(geneoReviewRelativeTarget(draft, relation, id, automaticMatch))
            : plan.mapping.has(id));
        const canAdd = onTree ? Boolean(proposedType) : ready && Boolean(proposedType);
        const needsSetup = !proposedType
            || parentFamilies.length > 1 && !draft.treeFamilyChoices?.get(relation.id)
            || relation.type === 'sibling' && !onTree && !draft.siblingFamilies.get(relation.id);
        // An error opens the setup only when the setup has something to choose;
        // otherwise the message sits on the row itself.
        const hasSetupChoices = !sourceType || draft.transferTypes.has(relation.id) || relation.type === 'sibling' && !onTree || parentFamilies.length > 1;
        const setupOpen = Boolean(error && hasSetupChoices || needsSetup && draft.relationshipExpanded.get(relation.id));
        const addKey = onTree ? 'sync.addToCanvas' : 'sync.addToTree';
        const add = (attribute, enabled) => `<button type="button" class="button secondary gr-add" ${attribute} ${enabled ? '' : 'disabled'}>${icon.plus}${escapeHtml(geneoText(addKey))}</button>`;
        // Update canvas keeps a line drawn only on the canvas as a canvas-only line.
        const canvasOnly = !onTree && choice === 'tree';
        const chosenKey = canvasOnly ? 'sync.willStayCanvasOnly' : onTree ? 'sync.willAddToCanvas' : 'sync.willAddToTree';
        // One relative who will be added as a new person gets Link beside Add.
        const single = subjects.length === 1;
        const link = !onTree && !choice && single && geneoReviewRelativeIdentityTarget(draft, relation, subjects[0], automaticMatch) === 'create'
            ? geneoReviewRelativeLinkButton(relation, subjects[0]) : '';
        const action = choice
            ? `<span class="gr-added">${icon.check}${escapeHtml(geneoText(chosenKey))}</span><button type="button" class="gr-text" data-gr-relation="${escapeHtml(relation.id)}" data-source="none">${escapeHtml(geneoReviewText('undo'))}</button>`
            : (needsSetup && !setupOpen ? add(`data-gr-relation-setup="${escapeHtml(relation.id)}"`, onTree || ready)
                : add(`data-gr-relation="${escapeHtml(relation.id)}" data-source="${onTree ? 'tree' : 'board'}"`, canAdd)) + link;
        const sub = [geneoReviewText(role), dates, geneoText(onTree ? 'sync.onlyInTree' : 'sync.onlyOnCanvas')].filter(Boolean).join(' · ');
        const matchLines = onTree || choice ? '' : subjects.map(id => geneoReviewRelativeMatchLine(draft, relation, id, automaticMatch, single)).join('');
        const familyLabel = family => escapeHtml(geneoReviewFamilyParents(family).map(id => connectPersonName(getPerson(id))).join(` ${geneoReviewText('and')} `));
        const siblingFamilies = relation.type === 'sibling' && !onTree ? familyIndex
            ? [...new Set(relation.ids.flatMap(personId => familyIndex.parentFamilies(draft.choices.get(personId))))]
            : sampleData.families.filter(family => family.projectId === draft.projectId && (family.childIds || []).some(id => relation.ids.map(personId => draft.choices.get(personId)).includes(id))) : [];
        const setup = setupOpen ? `<div class="gr-setup"><p>${escapeHtml(geneoText('sync.setupHint', { name: title }))}</p>
            ${!sourceType || draft.transferTypes.has(relation.id) ? `<label class="gr-label">${escapeHtml(typeFieldLabel)}<select class="common-select" data-gr-transfer-type="${escapeHtml(relation.id)}"><option value="">${escapeHtml(geneoReviewText('chooseRelationshipType'))}</option>${types.map(type => `<option value="${escapeHtml(type)}" ${type === proposedType ? 'selected' : ''}>${escapeHtml(geneoReviewValueText(type))}</option>`).join('')}</select></label>` : ''}
            ${relation.type === 'sibling' && !onTree ? `<label class="gr-label">${escapeHtml(geneoReviewText('sharedParents'))}<select class="common-select" data-gr-sibling="${escapeHtml(relation.id)}"><option value="">${escapeHtml(geneoReviewText('chooseSharedParents'))}</option>${siblingFamilies.map(family => `<option value="${escapeHtml(family.id)}" ${draft.siblingFamilies.get(relation.id) === family.id ? 'selected' : ''}>${familyLabel(family)}</option>`).join('')}</select></label>` : ''}
            ${parentFamilies.length > 1 ? `<label class="gr-label">${escapeHtml(geneoReviewText('parents'))}<select class="common-select" data-gr-tree-family="${escapeHtml(relation.id)}"><option value="">${escapeHtml(geneoReviewText('chooseParents'))}</option>${parentFamilies.map(family => `<option value="${escapeHtml(family.id)}" ${draft.treeFamilyChoices?.get(relation.id) === family.id ? 'selected' : ''}>${familyLabel(family)}</option>`).join('')}</select></label>` : ''}
            ${error ? `<p class="gr-error" id="${escapeHtml(errorId)}">${icon.warning}<span>${escapeHtml(error.message)}</span></p>` : ''}</div>` : '';
        return `<article class="${articleClass}" data-gr-record-row="${escapeHtml(relation.id)}"${invalid}>${head(sub, `<div class="gr-relation-action">${action}</div>`)}${matchLines}${setup}
            ${error && !setupOpen ? `<p class="gr-error" id="${escapeHtml(errorId)}">${icon.warning}<span>${escapeHtml(error.message)}</span></p>` : ''}
            ${choice ? `<span class="sr-only" role="status">${escapeHtml(canvasOnly ? `${geneoText(chosenKey)}: ${title}`
                : `${geneoReviewText(choice === 'board' ? 'willBeConnectedInFamilyTree' : 'willBeUpdatedOnTheBoard')}: ${title} · ${geneoReviewValueText(proposedType)}`)}</span>` : ''}</article>`;
    });
    return `<section class="gr-section gr-relationships"><h3>${escapeHtml(geneoReviewText('familyRelationships'))}</h3>${rows.join('')}</section>`;
}
