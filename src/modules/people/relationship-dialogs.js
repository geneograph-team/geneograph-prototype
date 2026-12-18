// Relationship dialogs: manage relationships, unlink and relationship edit.

function buildUnlinkRelationshipContext(raw = {})
{
    const kind = String(raw.kind || '').toLowerCase();
    const personId = String(raw.personId || '');
    const relatedPersonId = String(raw.relatedPersonId || '');
    const familyId = String(raw.familyId || '');
    const sidebarContext = raw.sidebarContext || 'tree';

    if (!personId || !relatedPersonId)
    {
        return { ok: false, message: peopleText('relationships.missingInfo') };
    }

    if (kind === 'sibling')
    {
        return {
            ok: false,
            message: peopleText('relationships.siblingFromSharedParents')
        };
    }

    if (kind === 'parent')
    {
        const family = unlinkFindCentralFamilyForParentChild(relatedPersonId, personId, familyId);

        return {
            ok: Boolean(family),
            message: family ? '' : peopleText('relationships.recordNotFound'),
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            parentId: relatedPersonId,
            childId: personId,
            familyId: family?.id || familyId,
            childrenIds: []
        };
    }

    if (kind === 'child')
    {
        const family = unlinkFindCentralFamilyForParentChild(personId, relatedPersonId, familyId);

        return {
            ok: Boolean(family),
            message: family ? '' : peopleText('relationships.recordNotFound'),
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            parentId: personId,
            childId: relatedPersonId,
            familyId: family?.id || familyId,
            childrenIds: []
        };
    }

    if (kind === 'partner')
    {
        const family = unlinkFindCentralPartnerFamily(personId, relatedPersonId, familyId);
        const personAId = familyPartnerAId(family);
        const personBId = familyPartnerBId(family);
        const childrenIds = unlinkFamilyChildrenIds(family);
        const valid = Boolean(family) && personAId !== personBId
            && [personAId, personBId].every(id => getPerson(id)?.projectId === family.projectId);

        return {
            ok: valid,
            message: valid ? '' : peopleText('relationships.recordNotFound'),
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            personAId,
            personBId,
            familyId: family?.id || familyId,
            childrenIds
        };
    }

    return {
        ok: false,
        message: peopleText('relationships.unsupportedRelationshipType')
    };
}

function openManageRelationshipsDiscardConfirm(onDiscard, { message = '' } = {})
{
    if (document.getElementById('manageRelationshipsDiscardOverlay')) return;
    const bodyMessage = message || peopleText('relationships.unsavedRelationshipBody');
    const overlay = document.createElement('div');
    overlay.id = 'manageRelationshipsDiscardOverlay';
    overlay.className = 'add-person-mini-backdrop';
    overlay.dataset.modalOverlay = '';
    overlay.innerHTML = `<div class="add-person-mini-card" role="alertdialog" aria-modal="true" aria-labelledby="manageRelationshipsDiscardTitle">
        <div class="add-person-mini-head"><h3 id="manageRelationshipsDiscardTitle">${escapeHtml(peopleText('editor.discardTitle'))}</h3><p>${escapeHtml(bodyMessage)}</p></div>
        <div class="add-person-mini-footer"><button class="button secondary" type="button" data-manage-continue-editing data-modal-overlay-cancel>${escapeHtml(peopleText('editor.continueEditing'))}</button><button class="button danger" type="button" data-manage-discard>${escapeHtml(peopleText('editor.discardChanges'))}</button></div>
      </div>`;
    const returnFocus = document.activeElement;
    document.body.appendChild(overlay);
    overlay.querySelector('[data-manage-continue-editing]').addEventListener('click', () =>
    {
        overlay.remove();
        returnFocus?.focus?.({ preventScroll: true });
    });
    overlay.querySelector('[data-manage-discard]').addEventListener('click', () =>
    {
        overlay.remove();
        onDiscard();
    });
    // With no dialog open under it, the overlay answers Escape and Tab itself.
    overlay.addEventListener('keydown', event =>
    {
        if (modalBackdrop.classList.contains('open')) return;
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopPropagation();
            overlay.querySelector('[data-manage-continue-editing]').click();
        }
        if (event.key === 'Tab')
        {
            const buttons = [...overlay.querySelectorAll('button')];
            if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons.at(-1).focus(); }
            else if (!event.shiftKey && document.activeElement === buttons.at(-1)) { event.preventDefault(); buttons[0].focus(); }
        }
    });
    overlay.querySelector('[data-manage-continue-editing]').focus();
}

function bindManageRelativeReturn(context)
{
    if (!context) return;
    modalBackdrop.afterClose = () =>
    {
        if (currentProjectId() !== context.projectId || !getPerson(context.personId)
            || modalBackdrop.classList.contains('open')) return;
        refreshAfterRelationshipChange(context.personId, context.sidebarContext);
        openManageRelationshipsModal(context.personId, context.sidebarContext, {
            relatedPersonId: context.relatedPersonId, focusSelection: Boolean(context.relatedPersonId)
        });
        if (!context.relatedPersonId) requestAnimationFrame(() => modalBackdrop.querySelector('[data-manage-add-relative]')?.focus());
    };
}

function openManageRelativeMenu(anchor, managerReturn)
{
    if (closeGeneoOpenMenuOnTrigger(anchor)) return;
    closeMenu();
    const addRelativeLabel = peopleText('relationships.addRelative');
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover manage-relative-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', addRelativeLabel);
    menu.innerHTML = ['parent', 'partner', 'child', 'sibling'].map(type => `<button type="button" role="menuitem" data-manage-relative="${type}">${icon.people}<span>${escapeHtml(peopleText(`relationships.${type}`, { defaultValue: capitalize(type) }))}</span></button>`).join('');
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - menu.offsetWidth - 12))}px`;
    menu.style.top = `${rect.bottom + menu.offsetHeight + 8 < innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - menu.offsetHeight - 6)}px`;
    if (innerWidth <= BREAKPOINTS.tablet) mountMobileChoiceSheet(menu, anchor, addRelativeLabel);
    anchor.setAttribute('aria-expanded', 'true');
    menu.addEventListener('click', event =>
    {
        const type = event.target.closest('[data-manage-relative]')?.dataset.manageRelative;
        if (!type) return;
        closeMenu();
        openAddPersonModal({ relativeType: type, personId: managerReturn.personId,
            connectToPersonId: managerReturn.personId, connectAfterCreate: true, connectRelationshipType: type, managerReturn });
    });
    bindMenuLifecycle(anchor);
}

function openManageRelationshipsModal(personId, sidebarContext = 'tree', returnState = {})
{
    const person = getPerson(personId);
    if (!person || person.projectId !== currentProjectId())
    {
        showToast(peopleText('common.personRecordNotFound'));
        return;
    }

    const personDisplayLabel = peopleDisplayPersonName(person);
    const order = ['parents', 'partners', 'children', 'siblings'];
    const groups = getRelationshipGroups(personId)
        .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
        .map(group => ({ ...group, items: group.items.filter(item => item.person?.projectId === person.projectId) }))
        .filter(group => group.items.length);
    const items = groups.flatMap(group => group.items);
    const keyFor = item => `${item.kind}:${item.relatedPersonId}:${item.familyId}`;
    const selected = items.find(item => keyFor(item) === returnState.selectedKey)
        || items.find(item => item.relatedPersonId === returnState.relatedPersonId) || items[0] || null;
    const selectedKey = selected ? keyFor(selected) : '';
    const editContext = selected?.kind !== 'sibling' && selected
        ? buildRelationshipEditContext({ ...selected, sidebarContext }) : null;
    const sharedParents = selected?.kind === 'sibling'
        ? getParents(selected.person.id).filter(parent => getParents(personId).some(own => own.id === parent.id))
        : [];
    const noImmediateText = peopleText('relationships.noImmediateRelationships');
    const personList = groups.length ? groups.map(group => `<section class="manage-relationships-group">
        <h3>${escapeHtml(group.title)}<span>${group.items.length}</span></h3>
        ${group.items.map(item => {
            const itemName = peopleDisplayPersonName(item.person);
            const itemMeta = item.kind === 'sibling'
                ? peopleText('relationships.sharedParentConnection')
                : item.meta || '';
            return `<button type="button" class="manage-relationships-choice ${keyFor(item) === selectedKey ? 'is-selected' : ''}" data-manage-select="${escapeHtml(keyFor(item))}" aria-current="${keyFor(item) === selectedKey ? 'true' : 'false'}">
            ${renderPersonAvatar(item.person, 'small-avatar', { element: 'span', decorative: true })}
            <span class="manage-relationships-copy"><strong data-user-content>${escapeHtml(itemName)}</strong><span>${escapeHtml(itemMeta)}</span></span>
          </button>`;
        }).join('')}
      </section>`).join('') : `<p class="panel-muted">${escapeHtml(noImmediateText)}</p>`;
    const selectedName = selected ? peopleDisplayPersonName(selected.person) : '';
    const selectedKindLabel = selected
        ? peopleText(`relationships.${selected.kind}`, { defaultValue: capitalize(selected.kind) })
        : '';
    const unlinkLabel = peopleText('relationships.removeRelationship');
    const details = selected ? `<div class="manage-relationships-detail-head">
        ${renderPersonAvatar(selected.person, 'small-avatar', { element: 'span', decorative: true })}
        <div class="manage-relationships-identity"><h3 data-user-content>${escapeHtml(selectedName)}</h3><span>${escapeHtml(selectedKindLabel)}</span></div>
        ${selected.kind === 'sibling' ? '' : `<button class="manage-relationships-unlink" type="button" data-manage-unlink aria-label="${escapeHtml(peopleText('relationships.unlinkNamed', { name: selectedName }))}" title="${escapeHtml(unlinkLabel)}">${icon.unlink}<span>${escapeHtml(unlinkLabel)}</span></button>`}
      </div>
      ${selected.kind === 'sibling' ? `<div class="manage-relationships-sibling">
          <p>${escapeHtml(peopleText('relationships.siblingsNote'))}</p>
          <div class="manage-relationships-parent-actions">${sharedParents.map(parent => `<button class="button secondary" type="button" data-manage-parent-link="${escapeHtml(parent.id)}">${icon.people}<span data-user-content>${escapeHtml(peopleDisplayPersonName(parent))}</span>${icon.chevron}</button>`).join('')}</div>
          <p class="panel-muted">${escapeHtml(peopleText('relationships.changingParentAffectsSiblings'))}</p>
        </div>` : `<div class="manage-relationships-fields form-grid">${editContext?.ok ? selected.kind === 'partner' ? renderPartnerRelationshipEditFields(editContext) : renderParentChildRelationshipEditFields(editContext) + renderTreeParentalPreferenceFields(editContext) : `<p class="panel-muted">${escapeHtml(peopleText('relationships.recordNotFound'))}</p>`}</div>
        `}`
        : `<p class="panel-muted">${escapeHtml(noImmediateText)}</p>`;

    const emptyContent = `<div class="manage-relationships-empty"><h3>${escapeHtml(peopleText('relationships.noRelativesAdded'))}</h3><p>${escapeHtml(peopleText('relationships.addRelativeHint'))}</p><div class="manage-relationships-empty-actions"><button class="button primary" type="button" data-manage-add-relative aria-haspopup="menu" aria-expanded="false">${icon.plus}<span>${escapeHtml(peopleText('relationships.addRelative'))}</span></button><button class="button secondary" type="button" data-manage-connect-existing>${icon.link}<span>${escapeHtml(peopleText('relationships.connectExistingPerson'))}</span></button></div></div>`;
    openModal(`<div class="modal manage-relationships-modal ${items.length ? '' : 'is-empty'}" role="dialog" aria-modal="true" aria-labelledby="manageRelationshipsTitle">
        <div class="modal-header"><div><h2 id="manageRelationshipsTitle">${escapeHtml(peopleText('relationships.manageRelationships'))}</h2><p data-user-content>${escapeHtml(personDisplayLabel)}</p></div><button class="close-button" type="button" data-close aria-label="${escapeHtml(peopleText('common.close'))}">${icon.close}</button></div>
        <div class="modal-body manage-relationships-body">${items.length ? `<nav class="manage-relationships-rail" aria-label="${escapeHtml(peopleText('relationships.title'))}">${personList}</nav><section class="manage-relationships-detail" aria-label="${escapeHtml(peopleText('relationships.details'))}">${details}</section>` : emptyContent}</div>
        <div class="modal-footer manage-relationships-footer"><button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.done'))}</button>${selected && selected.kind !== 'sibling' ? `<button class="button primary" type="button" data-manage-save disabled>${escapeHtml(peopleText('relationships.saveRelationship'))}</button>` : ''}</div>
      </div>`);

    const modal = modalBackdrop.querySelector('.manage-relationships-modal');
    const rail = modal.querySelector('.manage-relationships-rail');
    if (rail) rail.scrollTop = returnState.scrollTop || 0;
    const currentState = () => ({ personId, sidebarContext, selectedKey, scrollTop: rail?.scrollTop || 0 });
    const managerReturn = { personId, sidebarContext, projectId: person.projectId };
    modal.querySelector('[data-manage-add-relative]')?.addEventListener('click', event => openManageRelativeMenu(event.currentTarget, managerReturn));
    modal.querySelector('[data-manage-connect-existing]')?.addEventListener('click', () => openConnectRelativeModal(personId, { managerReturn }));
    const fields = modal.querySelector('.manage-relationships-fields');
    if (editContext?.ok && selected?.kind === 'partner') bindPartnerRelationshipEditFields(modal, editContext.family);
    const initialSnapshot = relationshipEditSnapshot(fields);
    const isDirty = () => Boolean(fields && relationshipEditSnapshot(fields) !== initialSnapshot);
    const save = modal.querySelector('[data-manage-save]');
    const updateSave = () => { if (save) save.disabled = !isDirty() || !relationshipEditFieldsValid(editContext); };
    fields?.addEventListener('input', updateSave);
    fields?.addEventListener('change', updateSave);
    const guard = action => isDirty() ? openManageRelationshipsDiscardConfirm(action) : action();
    modalBackdrop.beforeClose = () =>
    {
        if (!isDirty()) return true;
        if (document.getElementById('manageRelationshipsDiscardOverlay'))
        {
            document.querySelector('[data-manage-continue-editing]')?.click();
            return false;
        }
        openManageRelationshipsDiscardConfirm(() => closeModal({ force: true }));
        return false;
    };
    modal.querySelectorAll('[data-manage-select]').forEach(button => button.addEventListener('click', () =>
        guard(() => openManageRelationshipsModal(personId, sidebarContext, { selectedKey: button.dataset.manageSelect, scrollTop: rail.scrollTop, focusSelection: true }))));
    modal.querySelectorAll('[data-manage-parent-link]').forEach(button => button.addEventListener('click', () =>
    {
        const parent = items.find(item => item.kind === 'parent' && item.relatedPersonId === button.dataset.manageParentLink);
        if (parent) openManageRelationshipsModal(personId, sidebarContext, { selectedKey: keyFor(parent), scrollTop: rail.scrollTop, focusSelection: true });
    }));
    modal.querySelector('[data-manage-unlink]')?.addEventListener('click', () => guard(() => openUnlinkRelationshipModal({
        kind: selected.kind,
        personId,
        relatedPersonId: selected.relatedPersonId,
        familyId: selected.familyId,
        sidebarContext,
        managerReturn: currentState()
    })));
    save?.addEventListener('click', () =>
    {
        if (!relationshipEditFieldsValid(editContext) || !isDirty()) return;
        if (saveRelationshipEdit(editContext))
        {
            modalBackdrop.beforeClose = null;
            refreshAfterRelationshipChange(personId, sidebarContext);
            openManageRelationshipsModal(personId, sidebarContext, currentState());
            showToast(peopleText('relationships.relationshipUpdated'));
        }
    });
    if (returnState.focusSelection) requestAnimationFrame(() => modalBackdrop.querySelector(`[data-manage-select="${CSS.escape(selectedKey)}"]`)?.focus({ preventScroll: true }));
}

function renderUnlinkRelationshipChildren(context)
{
    if (context.kind !== 'partner' || !context.childrenIds.length) return '';

    const personAName = personDisplayName(context.personAId);
    const personBName = personDisplayName(context.personBId);

    return `<div class="unlink-relationship-children">
        <div class="unlink-relationship-children-title">${escapeHtml(peopleText('relationships.childrenThroughRelationship'))}</div>
        <ul class="unlink-relationship-child-list">
          ${context.childrenIds.map(childId => `<li data-user-content>${escapeHtml(personDisplayName(childId))}</li>`).join('')}
        </ul>

        <div class="unlink-relationship-options" role="radiogroup" aria-label="${escapeHtml(peopleText('relationships.chooseParentToKeepChildren'))}">
          <label class="unlink-relationship-option">
            <input type="radio" name="unlinkKeepChildrenWith" value="${escapeHtml(context.personAId)}">
            <span data-user-content>${escapeHtml(peopleText('relationships.keepChildrenWithPerson', { name: personAName }))}</span>
          </label>
          <label class="unlink-relationship-option">
            <input type="radio" name="unlinkKeepChildrenWith" value="${escapeHtml(context.personBId)}">
            <span data-user-content>${escapeHtml(peopleText('relationships.keepChildrenWithPerson', { name: personBName }))}</span>
          </label>
        </div>
      </div>`;
}

function unlinkRelationshipDescription(context)
{
    if (context.kind === 'parent')
    {
        return peopleText('relationships.unlinkParentBody', { parent: personDisplayName(context.parentId), child: personDisplayName(context.childId) });
    }

    if (context.kind === 'child')
    {
        return peopleText('relationships.unlinkChildBody', { child: personDisplayName(context.childId), parent: personDisplayName(context.parentId) });
    }

    if (context.kind === 'partner')
    {
        const base = peopleText('relationships.unlinkPartnerBody', { first: personDisplayName(context.personAId), second: personDisplayName(context.personBId) });
        const losses = unlinkPartnershipLosses(centralFamilyRecords().find(family => family.id === context.familyId));
        return [
            base,
            context.childrenIds.length ? peopleText('relationships.unlinkPartnerChildrenNote') : '',
            losses.evidence ? peopleText('relationships.unlinkPartnerEvidenceNote', { count: losses.evidence }) : '',
            losses.records ? peopleText('relationships.unlinkPartnerRecordsNote') : ''
        ].filter(Boolean).join(' ');
    }

    return peopleText('relationships.unlinkDefaultBody');
}

function renderUnlinkRelationshipModal(context)
{
    const needsChildDecision = context.kind === 'partner' && context.childrenIds.length > 0;

    return `<div class="modal unlink-relationship-modal" role="dialog" aria-modal="true" aria-labelledby="unlinkRelationshipTitle">
        <div class="modal-header">
          <div>
            <h2 id="unlinkRelationshipTitle">${escapeHtml(peopleText('relationships.removeConfirmTitle'))}</h2>
            <p>${escapeHtml(peopleText('relationships.removeConfirmBody'))}</p>
          </div>
          <button
            class="close-button"
            type="button"
            data-close
            aria-label="${escapeHtml(peopleText('common.close'))}">
            ${icon.close}
          </button>
        </div>

        <div class="modal-body unlink-relationship-body">
          <div class="unlink-relationship-warning" data-user-content>
            ${escapeHtml(unlinkRelationshipDescription(context))}
          </div>

          ${renderUnlinkRelationshipChildren(context)}
        </div>

        <div class="modal-footer">
          <button class="button secondary" type="button" data-close>${escapeHtml(peopleText('common.cancel'))}</button>
          <button class="button danger" type="button" data-confirm-unlink-relationship ${needsChildDecision ? 'disabled' : ''}>
            ${escapeHtml(peopleText('relationships.removeRelationship'))}
          </button>
        </div>
      </div>`;
}

function openUnlinkRelationshipModal(rawContext = {})
{
    const context = buildUnlinkRelationshipContext(rawContext);

    if (!context.ok)
    {
        showToast(context.message || peopleText('relationships.cannotUnlink'));
        return;
    }

    // Over the person window, so its unsaved values are there when this dialog closes.
    context.returnToEditor = Boolean(rawContext.returnToEditor);
    (context.returnToEditor ? openNestedModal : openModal)(renderUnlinkRelationshipModal(context));
    if (rawContext.managerReturn)
    {
        context.managerReturn = rawContext.managerReturn;
        modalBackdrop.beforeClose = () =>
        {
            openManageRelationshipsModal(
                context.managerReturn.personId,
                context.managerReturn.sidebarContext,
                context.managerReturn
            );
            return false;
        };
    }
    bindUnlinkRelationshipModal(context);
}

// False once the records the dialog was opened for have changed or belong to another project.
function unlinkRelationshipContextIsCurrent(context)
{
    const latest = buildUnlinkRelationshipContext(context);
    const family = centralFamilyRecords().find(candidate => candidate.id === context.familyId);
    const childrenChanged = context.kind === 'partner'
        && JSON.stringify([...context.childrenIds].sort())
            !== JSON.stringify([...(latest.childrenIds || [])].sort());
    return latest.ok && latest.familyId === context.familyId && !childrenChanged
        && [getPerson(context.personId), getPerson(context.relatedPersonId), family]
            .every(record => record?.projectId === currentProjectId());
}

function bindUnlinkRelationshipModal(context)
{
    const confirmButton = modalBackdrop.querySelector('[data-confirm-unlink-relationship]');
    const keepChildrenInputs = [...modalBackdrop.querySelectorAll('input[name="unlinkKeepChildrenWith"]')];

    keepChildrenInputs.forEach(input =>
    {
        input.addEventListener('change', () =>
        {
            if (confirmButton) confirmButton.disabled = false;
        });
    });

    confirmButton?.addEventListener('click', () =>
    {
        let result = null;

        if (!unlinkRelationshipContextIsCurrent(context))
        {
            showToast(peopleText('relationships.recordNotFound'));
            if (context.managerReturn)
                openManageRelationshipsModal(context.personId, context.sidebarContext, context.managerReturn);
            else closeModal();
            return;
        }

        if (context.kind === 'parent' || context.kind === 'child')
        {
            result = unlinkParentChildRelationship({
                parentId: context.parentId,
                childId: context.childId,
                familyId: context.familyId
            });
        }

        if (context.kind === 'partner')
        {
            const keepChildrenWithParentId = modalBackdrop.querySelector('input[name="unlinkKeepChildrenWith"]:checked')?.value || '';

            result = unlinkPartnerRelationship({
                personAId: context.personAId,
                personBId: context.personBId,
                familyId: context.familyId,
                keepChildrenWithParentId
            });
        }

        if (!result?.ok)
        {
            showToast(result?.message || peopleText('relationships.couldNotUnlink'));
            return;
        }

        modalBackdrop.beforeClose = null;
        refreshAfterRelationshipChange(
            context.personId,
            context.sidebarContext
        );
        if (context.returnToEditor) removeAddPersonRelationshipCard(context.familyId);
        if (context.managerReturn)
        {
            openManageRelationshipsModal(
                context.managerReturn.personId,
                context.managerReturn.sidebarContext,
                context.managerReturn
            );
        }
    });
}

function buildRelationshipEditContext(raw = {})
{
    const kind =
        String(raw.kind || '').toLowerCase();

    const personId =
        String(raw.personId || '');

    const relatedPersonId =
        String(raw.relatedPersonId || '');

    const familyId =
        String(raw.familyId || '');

    const sidebarContext =
        raw.sidebarContext || 'tree';

    if (!personId || !relatedPersonId)
    {
        return {
            ok: false,
            message: peopleText('relationships.missingInfo')
        };
    }

    if (kind === 'sibling')
    {
        return {
            ok: false,
            message:
            'Sibling relationships are derived from shared parents.'
        };
    }

    if (kind === 'parent')
    {
        const family =
            unlinkFindCentralFamilyForParentChild(
                relatedPersonId,
                personId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId,
            parentId: relatedPersonId,
            childId: personId
        };
    }

    if (kind === 'child')
    {
        const family =
            unlinkFindCentralFamilyForParentChild(
                personId,
                relatedPersonId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId,
            parentId: personId,
            childId: relatedPersonId
        };
    }

    if (kind === 'partner')
    {
        const family =
            unlinkFindCentralPartnerFamily(
                personId,
                relatedPersonId,
                familyId
            );

        return {
            ok: Boolean(family),
            message: family
                ? ''
                : 'Relationship record not found.',
            kind,
            sidebarContext,
            personId,
            relatedPersonId,
            family,
            familyId: family?.id || familyId
        };
    }

    return {
        ok: false,
        message: peopleText('relationships.unsupportedRelationshipType')
    };
}

function treeParentalFamilyLabel(family, childId, parents)
{
    return parents.filter(Boolean).map(id => {
        const name = personDisplayName(id);
        return name + ' · ' + peopleParentChildTypeLabel(parentChildRelationshipType(family, id, childId));
    }).join(' / ');
}

function relationshipTreeParentalCandidates(projectId, childId, replacement = null)
{
    const families = centralFamilyRecords().filter(family => family.projectId === projectId && family.childIds.includes(childId))
        .map(family => family.id === replacement?.id ? replacement : family);
    return treeParentalFamilyCandidates(families, childId, family => [familyPartnerAId(family), familyPartnerBId(family)]);
}

function renderTreeParentalPreferenceFields(context)
{
    const projectId = context.family.projectId;
    const candidates = relationshipTreeParentalCandidates(projectId, context.childId);
    if (candidates.eligible.length < 2 || !candidates.eligible.some(family => family.id === context.familyId)) return '';
    const view = treeProjectViewState(projectId);
    const saved = rankTreeParentalFamily(candidates,
        candidates.forPreference(view.preferredParentalFamilies[context.childId]), view.preferAdoptiveParents);
    const selected = saved?.id === context.familyId;
    const label = treeParentalFamilyLabel(context.family, context.childId,
        [familyPartnerAId(context.family), familyPartnerBId(context.family)]);
    return `<fieldset class="manage-parental-family">
        <legend>${escapeHtml(peopleText('relationships.parentalFamily'))}</legend>
        <span class="field-help" data-user-content>${escapeHtml(label)}</span>
        ${saved && !selected ? `<span class="field-help">${escapeHtml(peopleText('relationships.anotherParentalFamilyPreferred'))}</span>` : ''}
        <label><input type="radio" name="relationshipEditParentalPreference" value="automatic" ${saved ? '' : 'checked'}> ${escapeHtml(peopleText('relationships.automatic'))}</label>
        <label><input type="radio" name="relationshipEditParentalPreference" value="preferred" ${selected ? 'checked' : ''}> ${escapeHtml(peopleText('relationships.showFamilyByDefault'))}</label>
    </fieldset>`;
}

function renderParentChildRelationshipEditFields(
    context
)
{
    const currentType = parentChildRelationshipType(
        context.family,
        context.parentId,
        context.childId
    );
    const parentName = personDisplayName(context.parentId);
    const childName = personDisplayName(context.childId);
    const description = peopleText('relationships.parentChildPrompt', { parent: parentName, child: childName });
    const fieldLabel = parentChildRelationshipTypeFieldLabel();

    return `
        <div class="field add-person-select-field">
          <label for="relationshipEditParentChildType">
            ${escapeHtml(fieldLabel)}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditParentChildType">
            ${parentChildRelationshipTypeOptions(
                currentType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>

        <div class="panel-muted" data-user-content>
          ${escapeHtml(description)}
        </div>
      `;
}

function renderPartnerRelationshipEditFields(
    context
)
{
    const family = context.family;

    const relationshipType =
        familyRelationshipType(family);

    const startEvent =
        partnerRelationshipStartEvent(
            family,
            relationshipType
        );

    const marriageType =
        startEvent.typeLabel
        || 'Civil';

    const showMarriageType =
        addPersonRelationshipShowsMarriageType(
            relationshipType
        );

    return `
        <div class="field add-person-select-field">
          <label for="relationshipEditType">
            ${escapeHtml(peopleText('relationships.relationshipType'))}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditType">
            ${addPersonRelationshipTypeOptions(
                relationshipType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>

        <div data-relationship-edit-fields>
          ${renderPartnerRelationshipDateFields({
                prefix: 'relationshipEdit',
                relationshipType,
                family
            })}
        </div>

        <div
          class="field add-person-select-field"
          data-relationship-edit-marriage-type
          ${showMarriageType ? '' : 'hidden'}>

          <label for="relationshipEditMarriageType">
            ${escapeHtml(peopleText('relationships.marriageType'))}
          </label>

          <select
            class="compact-select add-person-select"
            id="relationshipEditMarriageType">
            ${addPersonMarriageTypeOptions(
                marriageType
            )}
          </select>

          <span
            class="add-person-select-chevron"
            aria-hidden="true">
            ${icon.chevron}
          </span>
        </div>
      `;
}

function renderRelationshipEditModal(context)
{
    const personName =
        personDisplayName(context.personId);

    const relatedName =
        personDisplayName(
            context.relatedPersonId
        );

    return `
        <div
          class="modal relationship-edit-modal"

          role="dialog"
          aria-modal="true"
          aria-labelledby="relationshipEditTitle">

          <div class="modal-header">
            <div>
              <h2 id="relationshipEditTitle">
                ${escapeHtml(peopleText('relationships.editRelationship'))}
              </h2>

              <p data-user-content>
                ${escapeHtml(peopleText('relationships.personAndRelated', { first: personName, second: relatedName }))}
              </p>
            </div>

            <button
              class="close-button"
              type="button"
              data-close
              aria-label="${escapeHtml(peopleText('common.close'))}">
              ${icon.close}
            </button>
          </div>

          <div class="modal-body form-grid">
            ${context.kind === 'partner'
                ? renderPartnerRelationshipEditFields(
                    context
                )
                : renderParentChildRelationshipEditFields(
                    context
                )}
          </div>

          <div class="modal-footer">
            <button
              class="button secondary"
              type="button"
              data-close>
              ${escapeHtml(peopleText('common.cancel'))}
            </button>

            <button
              class="button primary"
              type="button"
              data-save-relationship-edit>
              ${escapeHtml(peopleText('relationships.saveRelationship'))}
            </button>
          </div>
        </div>
      `;
}

function relationshipEditSnapshot(root)
{
    if (!root) return '';
    return JSON.stringify([...root.querySelectorAll('input, select, textarea')]
        .filter(control => control.type !== 'search')
        .map(control => [control.id || control.name || '', control.value,
            control.type === 'checkbox' || control.type === 'radio' ? control.checked : null,
            control.dataset.selectedPlaceId || '']));
}

function relationshipEditFieldsValid(context)
{
    if (!context?.ok) return false;
    if (context.kind !== 'partner')
    {
        return PARENT_CHILD_RELATIONSHIP_TYPES.includes(
            modalBackdrop.querySelector('#relationshipEditParentChildType')?.value
        );
    }
    const type = modalBackdrop.querySelector('#relationshipEditType')?.value;
    if (!ADD_PERSON_RELATIONSHIP_TYPES.includes(type)) return false;
    const start = collectGenealogyDateField('relationshipEditStartDate');
    const end = partnerRelationshipDefinition(type).hasEnd
        ? collectGenealogyDateField('relationshipEditEndDate') : null;
    return Boolean(start && (!partnerRelationshipDefinition(type).hasEnd
        || (end && partnerRelationshipDateOrderIsValid(start, end))));
}

function bindPartnerRelationshipEditFields(root = modalBackdrop, family = null)
{
    bindGenealogyDateFields(root);
    bindPlaceComboboxes(root);
    bindNameAffixComboboxes(root);
    if (family)
    {
        bindPeopleFormRegionSessions(root, family);
    }
    const typeSelect = root.querySelector('#relationshipEditType');
    const update = () => { if (typeSelect) updatePartnerRelationshipFields(root, typeSelect.value); };
    typeSelect?.addEventListener('change', update);
    update();
}

function saveRelationshipEdit(context)
{
    const latest = buildRelationshipEditContext(context);
    const family = centralFamilyRecords().find(candidate => candidate.id === context.familyId);
    if (!latest.ok || latest.familyId !== context.familyId || family?.projectId !== currentProjectId()
        || getPerson(context.personId)?.projectId !== currentProjectId()
        || getPerson(context.relatedPersonId)?.projectId !== currentProjectId())
    {
        showToast(peopleText('relationships.recordNotFound'));
        return false;
    }
    if (!relationshipEditFieldsValid(latest))
    {
        showToast(peopleText('relationships.checkBeforeSaving'));
        return false;
    }

    const placeCount = sampleData.places?.length || 0;
    const authoredSessions = [];
    if (latest.kind === 'partner')
    {
        const relationshipType = modalBackdrop.querySelector('#relationshipEditType').value;
        const definition = partnerRelationshipDefinition(relationshipType);
        const startPlace = peopleReadPlaceInput('#relationshipEditStartPlace', modalBackdrop);
        const endPlace = definition.hasEnd
            ? (peopleReadPlaceInput('#relationshipEditEndPlace', modalBackdrop))
            : { text: '', selectedPlaceId: '' };
        authoredSessions.push(startPlace?.resolved, endPlace?.resolved);
        upsertPartnerRelationshipEvents(family, {
            relationshipType,
            marriageType: addPersonRelationshipShowsMarriageType(relationshipType)
                ? modalBackdrop.querySelector('#relationshipEditMarriageType')?.value || 'Civil' : '',
            startDate: collectGenealogyDateField('relationshipEditStartDate'),
            startPlace,
            endDate: definition.hasEnd ? collectGenealogyDateField('relationshipEditEndDate') : emptyGenealogyDate('Exact date'),
            endPlace
        });
    }
    else
    {
        const type = modalBackdrop.querySelector('#relationshipEditParentChildType').value;
        if (type === 'Biological' && parentChildRelationshipType(family, latest.parentId, latest.childId) !== type
            && biologicalParentConflict(latest.parentId, latest.childId, [], '',
                parentageRoleForConnection(latest.parentId, family)))
        {
            showToast(biologicalParentageError().message);
            return false;
        }
        const preference = modalBackdrop.querySelector('input[name="relationshipEditParentalPreference"]:checked');
        const choice = preference?.value;
        const currentType = parentChildRelationshipType(family, latest.parentId, latest.childId);
        const view = ['automatic', 'preferred'].includes(choice) ? treeProjectViewState(family.projectId) : null;
        const candidates = view && relationshipTreeParentalCandidates(family.projectId, latest.childId);
        const preferred = candidates && rankTreeParentalFamily(candidates,
            candidates.forPreference(view.preferredParentalFamilies[latest.childId]), view.preferAdoptiveParents);
        const changedPreference = choice === 'automatic' ? Boolean(preferred)
            : choice === 'preferred' && preferred?.id !== family.id;
        if (changedPreference)
        {
            const replacement = currentType === type ? null : { ...family, parentChildTypes: {
                ...family.parentChildTypes, [parentChildRelationshipKey(latest.parentId, latest.childId)]: type
            } };
            const next = replacement ? relationshipTreeParentalCandidates(family.projectId, latest.childId, replacement) : candidates;
            if (choice === 'preferred' && (next.eligible.length < 2 || !next.eligible.some(candidate => candidate.id === family.id)))
            {
                showToast(peopleText('relationships.checkBeforeSaving'));
                return false;
            }
            const saved = new Map(Object.entries(view.preferredParentalFamilies));
            if (preference.value === 'preferred') saved.set(latest.childId, family.id);
            else saved.delete(latest.childId);
            view.preferredParentalFamilies = Object.fromEntries(saved);
            view.temporaryParentalFamilies.delete(latest.childId);
            view.parentalFamilyRevision = (view.parentalFamilyRevision || 0) + 1;
            if (currentType === type) return true;
        }
        setParentChildRelationshipType(family, latest.parentId, latest.childId, type);
    }
    family.updatedAt = new Date().toISOString();
    commitFamilyMutation(family.projectId, (sampleData.places?.length || 0) !== placeCount, [context.personId, context.relatedPersonId]);
    commitPeopleSampleFieldAuthored(authoredSessions);
    return true;
}

function bindRelationshipEditModal(context)
{
    if (context.kind === 'partner') bindPartnerRelationshipEditFields(modalBackdrop, context.family);

    modalBackdrop
        .querySelector(
            '[data-save-relationship-edit]'
        )
        ?.addEventListener('click', () =>
        {
            if (!saveRelationshipEdit(context)) return;
            refreshAfterRelationshipChange(
                context.personId,
                context.sidebarContext
            );

            showToast(peopleText('relationships.relationshipUpdated'));
        });
}

function openRelationshipEditModal(
    rawContext = {}
)
{
    const context =
        buildRelationshipEditContext(rawContext);

    if (!context.ok)
    {
        showToast(
            context.message
          || peopleText('relationships.cannotEditRelationship')
        );
        return;
    }

    openModal(
        renderRelationshipEditModal(context)
    );

    bindRelationshipEditModal(context);
}
