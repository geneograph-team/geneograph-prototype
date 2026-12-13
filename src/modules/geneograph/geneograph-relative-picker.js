// Geneograph relative picker: relative placement, family choice and the add-relative popover.

function geneoRelativeDefaultGender(type, anchorNodeId = '')
{
    if (['parent', 'child', 'sibling'].includes(type)) return 'unknown';
    if (type === 'partner')
    {
        const anchorNode = getGeneographNode(anchorNodeId);
        const gender = getGeneographPerson(anchorNode?.personId)?.gender;
        return gender === 'male' ? 'female' : gender === 'female' ? 'male' : 'unknown';
    }
    if (
        ['father', 'son', 'brother']
            .includes(type)
    )
    {
        return 'male';
    }

    if (
        ['mother', 'daughter', 'sister']
            .includes(type)
    )
    {
        return 'female';
    }

    return 'male';
}

function geneoRelativeLabel(type)
{
    return geneoText(['father', 'mother', 'parent', 'partner', 'son', 'daughter', 'child', 'brother', 'sister', 'sibling']
        .includes(type) ? 'relatives.' + type : 'relatives.relative');
}

function geneoRelativeCategory(type)
{
    if (
        ['father', 'mother', 'parent']
            .includes(type)
    )
    {
        return 'parent';
    }

    if (
        ['son', 'daughter', 'child']
            .includes(type)
    )
    {
        return 'child';
    }

    if (
        ['brother', 'sister', 'sibling']
            .includes(type)
    )
    {
        return 'sibling';
    }

    return 'partner';
}

function geneoFirstParentForAddedParent(childNode, newParentPersonId = null)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || childNode?.type !== 'person') return null;
    const parentFamilies = diagram.families.filter(family =>
        family.partnerIds.length && family.children.some(child => child.personId === childNode.personId));
    const parentIds = new Set(parentFamilies.flatMap(family => family.partnerIds));
    if (parentIds.size !== 1 || parentIds.has(newParentPersonId)) return null;
    const family = parentFamilies.find(item => item.partnerIds.length === 1);
    if (!family) return null;
    const connection = diagram.connections.find(item => item.kind === 'family-child'
        && item.familyId === family.id && item.target?.nodeId === childNode.id);
    const parentNode = diagram.nodes.find(node => node.id === connection?.source?.nodeId
        && node.type === 'person' && node.personId === family.partnerIds[0])
        || diagram.nodes.find(node => node.type === 'person'
            && node.personId === family.partnerIds[0]);
    return connection && parentNode ? { family, connection, parentNode } : null;
}

function geneoRelativeNodePlacement(
    anchorNode,
    relativeType,
    width,
    height
)
{
    const diagram =
        selectedGeneographDiagram();

    const category =
        geneoRelativeCategory(
            relativeType
        );

    const horizontalGap = 110;
    const verticalGap = 130;

    const centerX =
        anchorNode.x
        + anchorNode.width / 2
        - width / 2;

    const centerY =
        anchorNode.y
        + anchorNode.height / 2
        - height / 2;

    const candidates = [];

    if (category === 'parent')
    {
        const firstParent = geneoFirstParentForAddedParent(anchorNode)?.parentNode;
        if (firstParent)
        {
            for (const offset of [0, -1, 1])
            {
                const y = firstParent.y + offset * (height + verticalGap);
                candidates.push(
                    { x: firstParent.x + firstParent.width + horizontalGap, y },
                    { x: firstParent.x - width - horizontalGap, y }
                );
            }
        }
    }

    for (let step = 1; step <= 6; step += 1)
    {
        if (category === 'parent')
        {
            const y =
                anchorNode.y
            - height
            - verticalGap * step;

            [0, -1, 1].forEach(column =>
            {
                candidates.push({
                    x:
                centerX
                + column
                  * (width + horizontalGap),
                    y
                });
            });
        }
        else if (category === 'child')
        {
            const y =
                anchorNode.y
            + anchorNode.height
            + verticalGap * step;

            [0, -1, 1].forEach(column =>
            {
                candidates.push({
                    x:
                centerX
                + column
                  * (width + horizontalGap),
                    y
                });
            });
        }
        else
        {
            const distance =
                step
            * (width + horizontalGap);

            candidates.push(
                {
                    x:
                anchorNode.x
                + anchorNode.width
                + horizontalGap
                + (step - 1)
                  * (width + horizontalGap),
                    y: centerY
                },
                {
                    x:
                anchorNode.x
                - width
                - horizontalGap
                - (step - 1)
                  * (width + horizontalGap),
                    y: centerY
                },
                {
                    x:
                anchorNode.x
                + anchorNode.width
                + horizontalGap,
                    y:
                centerY
                + distance
                },
                {
                    x:
                anchorNode.x
                - width
                - horizontalGap,
                    y:
                centerY
                + distance
                }
            );
        }
    }

    const parentPanel =
        getGeneographNode(
            anchorNode.parentPanelId
        );

    const nodes =
        diagram.nodes.filter(node =>
            node.id !== parentPanel?.id
        );

    const overlaps = position =>
        nodes.some(node =>
            position.x
            < node.x + node.width + 18
          && position.x + width + 18
            > node.x
          && position.y
            < node.y + node.height + 18
          && position.y + height + 18
            > node.y
        );

    const insideParent = position =>
        Boolean(
            parentPanel?.type === 'panel'
          && position.x >= parentPanel.x + 16
          && position.y >= parentPanel.y + 16
          && position.x + width
            <= parentPanel.x
              + parentPanel.width
              - 16
          && position.y + height
            <= parentPanel.y
              + parentPanel.height
              - 16
        );

    const snappedCandidates =
        candidates.map(position =>
            snapGeneographPoint(position)
        );

    let position = parentPanel
        ? snappedCandidates.find(candidate =>
            insideParent(candidate)
            && !overlaps(candidate)
        )
        : null;

    position =
        position
        || snappedCandidates.find(candidate =>
            !overlaps(candidate)
        )
        || nextGeneoObjectPosition(
            width,
            height
        );

    return {
        ...position,
        parentPanelId:
          parentPanel
          && insideParent(position)
              ? parentPanel.id
              : geneoContainingPanelForNode({
                  id: '',
                  type: 'person',
                  ...position,
                  width,
                  height,
                  visible: true
              })?.id || null
    };
}

function geneoRelativeFamilyChoices(relative)
{
    const diagram = selectedGeneographDiagram();
    const anchor = getGeneographNode(relative?.anchorNodeId);
    if (!anchor) return [];
    const category = geneoRelativeCategory(relative.type);
    let families = diagram.families.filter(family => family.partnerIds.length && (category === 'child'
        ? family.partnerIds.includes(anchor.personId)
        : family.children.some(child => child.personId === anchor.personId)));
    const attachAnchor = category === 'sibling' && !families.length && Boolean(relative.existingPersonId);
    if (attachAnchor) families = diagram.families.filter(family => family.partnerIds.length
        && family.children.some(child => child.personId === relative.existingPersonId));
    const choices = [];
    families.forEach(family =>
    {
        const parents = family.partnerIds.filter(id => getGeneographPerson(id));
        if (parents.length > 1) choices.push({ value: `family:${family.id}`, familyId: family.id, parentIds: parents });
        parents.forEach(id =>
        {
            if (category === 'child' && id !== anchor.personId) return;
            if (!choices.some(choice => choice.parentIds.length === 1 && choice.parentIds[0] === id))
                choices.push({ value: `parent:${id}`, parentIds: [id], familyId: parents.length === 1 ? family.id : '' });
        });
    });
    if (category === 'child' && !choices.some(choice => choice.parentIds.length === 1 && choice.parentIds[0] === anchor.personId))
        choices.push({ value: `parent:${anchor.personId}`, parentIds: [anchor.personId], familyId: '' });
    if (category === 'sibling' && !families.length)
        choices.push({ value: 'unknown-father', parentIds: [], familyId: '' });
    if (attachAnchor && families.length) choices.forEach(choice => choice.attachAnchor = true);
    return choices;
}

function geneoRelativeFamilyDefault(relative)
{
    if (relative?.familySelection) return relative.familySelection;
    const choices = geneoRelativeFamilyChoices(relative);
    const couples = choices.filter(choice => choice.parentIds.length === 2);
    return couples.length === 1 ? couples[0].value : couples.length > 1 ? ''
        : choices.length === 1 ? choices[0].value : '';
}

// Why a new parent of this sex cannot be biological on this canvas; empty when one can be added.
function geneoBiologicalParentText(childId, gender)
{
    const parentIds = new Set(selectedGeneographDiagram().families.flatMap(family =>
        family.children.some(child => child.personId === childId && child.parentageType === 'biological') ? family.partnerIds : []));
    const parents = [...parentIds].map(id => getGeneographPerson(id)).filter(Boolean);
    return biologicalParentRecordedText(parents.map(parent => ({ name: geneoPersonDisplayName(parent), gender: parent.gender })), gender);
}

function renderGeneoRelativeConfiguration(relative)
{
    if (!relative) return '';
    const category = geneoRelativeCategory(relative.type);
    if (category === 'partner')
    {
        return `<section class="add-person-family-connection geneo-relative-partner" data-geneo-relative-config>
          <h3 class="form-section-title">${escapeHtml(geneoText('pickers.relationshipDetails'))}</h3>
          <div class="field add-person-select-field"><label for="geneoRelativePartnerType">${escapeHtml(geneoText('pickers.relationshipType'))}</label>
            <select id="geneoRelativePartnerType" class="compact-select add-person-select">${addPersonRelationshipTypeOptions('Married')}</select><span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span></div>
          <div data-geneo-partner-dates>${renderPartnerRelationshipDateFields({ prefix: 'geneoRelativePartner', relationshipType: 'Married' })}</div>
          <div class="field add-person-select-field" data-geneo-relative-marriage><label for="geneoRelativeMarriageType">${escapeHtml(geneoText('pickers.marriageType'))}</label><select id="geneoRelativeMarriageType" class="compact-select add-person-select">${addPersonMarriageTypeOptions('Civil')}</select><span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span></div>
          <div class="field add-person-select-field"><label for="geneoRelativeChildren">${escapeHtml(geneoText('pickers.children'))}</label><select id="geneoRelativeChildren" class="compact-select add-person-select"><option value="none">${escapeHtml(geneoText('pickers.keepExistingParentLinks'))}</option><option value="add">${escapeHtml(geneoText('pickers.addThisPartnerAsAParent'))}</option></select><span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span></div>
          <p class="form-error" data-geneo-relative-error hidden></p>
        </section>`;
    }
    const choices = geneoRelativeFamilyChoices(relative);
    const selected = geneoRelativeFamilyDefault(relative);
    const autoFather = choices.some(choice => choice.value === 'unknown-father');
    const anchor = getGeneographNode(relative.anchorNodeId);
    const initialType = relative.detailType || (category === 'parent'
        && geneoBiologicalParentText(anchor?.personId, geneoRelativeDefaultGender(relative.type, relative.anchorNodeId)) ? 'Adoptive' : 'Biological');
    const fields = `<div class="add-person-family-body">
      <div class="field add-person-select-field"><label for="geneoRelativeType">${escapeHtml(parentChildRelationshipTypeFieldLabel())}</label><select id="geneoRelativeType" class="compact-select add-person-select" ${autoFather ? 'disabled' : ''}>${parentChildRelationshipTypeOptions(initialType)}</select><span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>${category === 'parent' ? '<span class="add-person-field-note" data-geneo-biological-parent-note role="status" hidden></span>' : ''}</div>
      ${['child', 'sibling'].includes(category) ? `<div class="field add-person-select-field"><label for="geneoRelativeFamily">${escapeHtml(category === 'sibling' ? geneoText('relatives.sharedParents') : i18nT('people:relationships.parents'))}</label><select id="geneoRelativeFamily" class="compact-select add-person-select"><option value="">${escapeHtml(geneoText('pickers.chooseParents'))}</option>${choices.map(choice =>
      {
          const names = choice.parentIds.map(id => geneoPersonDisplayName(getGeneographPerson(id)));
          const label = category === 'child' && names.length === 1
              ? geneoText('relatives.onlyParent', { name: names[0] })
              : names.length > 1 ? geneoText('relatives.parentPair', { first: names[0], second: names[1] }) : names[0] || '';
          return `<option value="${escapeHtml(choice.value)}" ${choice.value === selected ? 'selected' : ''}>${escapeHtml(choice.value === 'unknown-father' ? geneoText('person.unknownFather') : label)}</option>`;
      }).join('')}</select><span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>${category === 'child' ? `<span class="field-help">${escapeHtml(geneoText('pickers.chooseWhoWillBeRecordedAs'))}</span>` : ''}</div>` : ''}
      </div><p class="form-error" data-geneo-relative-error hidden></p>`;
    return ['child', 'sibling'].includes(category)
        ? `<details class="add-person-family-connection add-person-facts-section geneo-relative-family" data-geneo-relative-config ${selected ? '' : 'open'}><summary class="add-person-facts-header" aria-expanded="${selected ? 'false' : 'true'}"><span class="add-person-facts-header-main"><span class="add-person-facts-chevron" aria-hidden="true">${icon.chevron}</span><span>${escapeHtml(geneoText('pickers.familyConnection'))}</span></span></summary><div class="add-person-facts-body">${fields}${autoFather ? `<p class="panel-muted">${escapeHtml(geneoText('pickers.anUnknownFatherWillBeCreated'))}</p>` : ''}</div></details>`
        : `<section class="add-person-family-connection" data-geneo-relative-config>${fields}</section>`;
}

function collectGeneoRelativeConfiguration(relative)
{
    if (!relative) return {};
    const category = geneoRelativeCategory(relative.type);
    const fail = message =>
    {
        const section = modalBackdrop.querySelector('[data-geneo-relative-config]');
        if (section?.tagName === 'DETAILS') section.open = true;
        const error = section?.querySelector('[data-geneo-relative-error]');
        if (error) { error.hidden = false; error.textContent = message; }
        section?.querySelector('#geneoRelativeFamily, select')?.focus();
        return null;
    };
    if (category === 'partner')
    {
        const relationshipType = modalBackdrop.querySelector('#geneoRelativePartnerType')?.value || 'Married';
        const definition = partnerRelationshipDefinition(relationshipType);
        const startDate = collectGenealogyDateField('geneoRelativePartnerStartDate');
        const endDate = definition.hasEnd ? collectGenealogyDateField('geneoRelativePartnerEndDate') : emptyGenealogyDate('Exact date');
        if (!startDate || !endDate || (definition.hasEnd && !partnerRelationshipDateOrderIsValid(startDate, endDate)))
            return fail(i18nT('people:relationships.checkRelationshipDates'));
        return { relationshipType, startDate, endDate,
            marriageType: definition.showsMarriageType ? modalBackdrop.querySelector('#geneoRelativeMarriageType')?.value || 'Civil' : '',
            startPlace: readPlaceInputValue('#geneoRelativePartnerStartPlace', modalBackdrop),
            endPlace: readPlaceInputValue('#geneoRelativePartnerEndPlace', modalBackdrop),
            addChildren: modalBackdrop.querySelector('#geneoRelativeChildren')?.value === 'add' };
    }
    const detailType = modalBackdrop.querySelector('#geneoRelativeType')?.value || relative.detailType || 'Biological';
    if (category === 'parent') return { detailType };
    const selection = modalBackdrop.querySelector('#geneoRelativeFamily')?.value || relative.familySelection || geneoRelativeFamilyDefault(relative);
    const choice = geneoRelativeFamilyChoices(relative).find(item => item.value === selection);
    if (!choice) return fail(geneoText('relatives.chooseParents'));
    return { ...choice, detailType };
}

function geneoValidateRelativeConfiguration(relative, config, person = null)
{
    if (!relative || !config) return Boolean(config);
    const anchor = getGeneographNode(relative.anchorNodeId);
    if (!anchor) return false;
    const category = geneoRelativeCategory(relative.type);
    const diagram = selectedGeneographDiagram();
    const edges = diagram.families.flatMap(family => family.partnerIds.flatMap(parent => family.children.map(child => [parent, child.personId])));
    const reaches = (start, end, seen = new Set()) => start === end || (!seen.has(start) && (seen.add(start), edges.some(([parent, child]) => parent === start && reaches(child, end, seen))));
    const childId = category === 'parent' || config.attachAnchor ? anchor.personId : person?.id;
    const parents = category === 'parent' ? person ? [person.id] : [] : config.parentIds || [];
    let message = '';
    if (person?.id === anchor.personId) message = geneoText('connect.reasons.selfConnection');
    if (childId && parents.some(id => reaches(childId, id))) message = geneoText('connect.reasons.ancestryCycle');
    if (person && category === 'sibling' && !config.attachAnchor)
    {
        const existing = diagram.families.filter(family => family.partnerIds.length && family.children.some(child => child.personId === person.id));
        if (existing.length && !existing.some(family => family.partnerIds.some(id => parents.includes(id))))
            message = geneoText('relatives.differentParents');
    }
    if (config.detailType === 'Biological' && childId)
    {
        const existingParents = [...new Set(diagram.families.flatMap(family => family.children.some(child => child.personId === childId && child.parentageType === 'biological') ? family.partnerIds : []))];
        const combined = [...new Set([...existingParents, ...parents])];
        if (combined.length > 2 || ['male', 'female'].some(gender => combined.filter(id => (id === person?.id ? person : getGeneographPerson(id))?.gender === gender).length > 1))
            message = geneoText('relatives.nonBiologicalType');
    }
    if (childId && parents.some(id => edges.some(([parent, child]) => parent === id && child === childId)))
        message = geneoText('connect.exists');
    if (category === 'partner' && config.addChildren && person)
    {
        const children = diagram.families.filter(family => family.partnerIds.length === 1 && family.partnerIds[0] === anchor.personId).flatMap(family => family.children);
        if (children.some(child => reaches(child.personId, person.id))) message = geneoText('connect.reasons.ancestryCycle');
        if (children.some(child => child.parentageType === 'biological') && person.gender !== 'unknown'
            && getGeneographPerson(anchor.personId)?.gender === person.gender)
            message = geneoText('relatives.keepParentLinks');
    }
    if (!message) return true;
    const section = modalBackdrop.querySelector('[data-geneo-relative-config]');
    if (section?.tagName === 'DETAILS') section.open = true;
    const error = section?.querySelector('[data-geneo-relative-error]');
    if (error) { error.hidden = false; error.textContent = message; }
    else showToast(message);
    section?.querySelector('select')?.focus();
    return false;
}

function connectGeneographCreatedRelative(
    anchorNode,
    relativeNode,
    relativeType,
    configuration = null
)
{
    const category =
        geneoRelativeCategory(
            relativeType
        );

    const anchorPersonId =
        anchorNode.personId;

    const relativePersonId =
        relativeNode.personId;

    if (configuration && ['child', 'sibling'].includes(category))
    {
        let family = configuration.familyId ? getGeneographFamily(configuration.familyId) : null;
        let parents = configuration.parentIds || [];
        if (configuration.value === 'unknown-father')
        {
            const father = { id: createRuntimeId('geneo-person'), treePersonId: null, syncState: 'local',
                names: { first: '', middle: '', last: '', maiden: '' }, placeholderRole: 'father', gender: 'male', livingStatus: 'Unknown',
                birth: emptyGenealogyDate('Exact date'), death: emptyGenealogyDate('Exact date'), photoId: null };
            selectedGeneographDiagram().people.push(father);
            createGeneographPersonNodeForBoardPerson(father, { relative: { anchorNodeId: anchorNode.id, type: 'father' } });
            parents = [father.id];
        }
        if (!family) family = selectedGeneographDiagram().families.find(item => item.partnerIds.length === parents.length && parents.every(id => item.partnerIds.includes(id)));
        if (!family)
        {
            family = { id: createRuntimeId('geneo-family'), partnerIds: [...parents], children: [], relationshipType: 'Unknown relationship', relationshipStatus: 'active', events: [] };
            selectedGeneographDiagram().families.push(family);
        }
        if (configuration.value === 'unknown-father') addGeneographChildToFamily(family.id, anchorPersonId, { nodeId: anchorNode.id, port: 'top' });
        if (configuration.attachAnchor)
        {
            const alreadyLinked = family.children.some(child => child.personId === anchorPersonId);
            addGeneographChildToFamily(family.id, anchorPersonId, { nodeId: anchorNode.id, port: 'top' });
            if (!alreadyLinked) family.children.find(child => child.personId === anchorPersonId).parentageType = geneoBoardParentageValue(configuration.detailType);
            return;
        }
        const already = family.children.some(child => child.personId === relativePersonId);
        addGeneographChildToFamily(family.id, relativePersonId, { nodeId: relativeNode.id, port: 'top' });
        if (!already) family.children.find(child => child.personId === relativePersonId).parentageType = geneoBoardParentageValue(configuration.detailType);
        return;
    }

    if (category === 'parent')
    {
        const candidateParent = geneoFirstParentForAddedParent(anchorNode, relativePersonId);
        const firstParent = candidateParent && (!configuration || candidateParent.family.children.find(child => child.personId === anchorPersonId)?.parentageType === geneoBoardParentageValue(configuration.detailType)) ? candidateParent : null;
        if (firstParent)
        {
            const firstNode = firstParent.parentNode;
            const relativeIsRight = relativeNode.x >= firstNode.x;
            const family = createGeneographPartnerRelationship(
                firstNode.personId, relativePersonId,
                { nodeId: firstNode.id, port: relativeIsRight ? 'right' : 'left' },
                { nodeId: relativeNode.id, port: relativeIsRight ? 'left' : 'right' }
            );
            const child = firstParent.family.children.find(item => item.personId === anchorPersonId);
            if (!family.children.some(item => item.personId === anchorPersonId))
                family.children.push(child ? { ...child } : { personId: anchorPersonId, parentageType: 'unknown' });
            if (configuration) family.children.find(item => item.personId === anchorPersonId).parentageType = geneoBoardParentageValue(configuration.detailType);
            firstParent.connection.familyId = family.id;
            firstParent.connection.source = { familyId: family.id, port: 'bottom' };
            firstParent.connection.route = { mode: 'auto', waypoints: [] };
            firstParent.family.children = firstParent.family.children.filter(item => item.personId !== anchorPersonId);
            if (!firstParent.family.children.length)
                selectedGeneographDiagram().families = selectedGeneographDiagram().families.filter(item => item.id !== firstParent.family.id);
            return;
        }
        const family = createGeneographParentChildRelationship(
            relativePersonId,
            anchorPersonId,
            {
                nodeId: relativeNode.id,
                port: 'bottom'
            },
            {
                nodeId: anchorNode.id,
                port: 'top'
            }
        );
        if (configuration) family.children.find(item => item.personId === anchorPersonId).parentageType = geneoBoardParentageValue(configuration.detailType);

        return;
    }

    if (category === 'child')
    {
        createGeneographParentChildRelationship(
            anchorPersonId,
            relativePersonId,
            {
                nodeId: anchorNode.id,
                port: 'bottom'
            },
            {
                nodeId: relativeNode.id,
                port: 'top'
            }
        );

        return;
    }

    if (category === 'sibling')
    {
        createGeneographSiblingRelationship(
            anchorPersonId,
            relativePersonId,
            {
                nodeId: anchorNode.id,
                port: 'top'
            },
            {
                nodeId: relativeNode.id,
                port: 'top'
            }
        );

        return;
    }

    const relativeIsRight =
        relativeNode.x >= anchorNode.x;

    const partnerFamily = createGeneographPartnerRelationship(
        anchorPersonId,
        relativePersonId,
        {
            nodeId: anchorNode.id,
            port:
            relativeIsRight
                ? 'right'
                : 'left'
        },
        {
            nodeId: relativeNode.id,
            port:
            relativeIsRight
                ? 'left'
                : 'right'
        }
    );
    if (configuration)
    {
        const resolvePlace = input => geneoResolveBoardPersonPlace(input, '');
        upsertPartnerRelationshipEvents(partnerFamily, configuration, { resolvePlace });
        if (configuration.addChildren)
        {
            const diagram = selectedGeneographDiagram();
            diagram.families.filter(family => family.id !== partnerFamily.id && family.partnerIds.length === 1 && family.partnerIds[0] === anchorPersonId).forEach(family =>
            {
                family.children.forEach(child =>
                {
                    if (!partnerFamily.children.some(item => item.personId === child.personId)) partnerFamily.children.push({ ...child });
                });
                diagram.connections.filter(connection => connection.kind === 'family-child' && connection.familyId === family.id).forEach(connection =>
                {
                    connection.familyId = partnerFamily.id;
                    connection.source = { familyId: partnerFamily.id, port: 'bottom' };
                    connection.route = { mode: 'auto', waypoints: [] };
                });
                diagram.families = diagram.families.filter(item => item.id !== family.id);
            });
        }
    }
}

function openGeneographRelativePopover(
    anchor,
    nodeId
)
{
    const node =
        getGeneographNode(nodeId);

    const person =
        node?.type === 'person'
            ? getGeneographPerson(
                node.personId
            )
            : null;

    if (!anchor || !node || !person)
    {
        return;
    }

    closeMenu();

    const displayName =
        geneoPersonDisplayName(person);

    const popover =
        document.createElement('div');

    popover.className =
        'relative-popover geneo-relative-popover';

    popover.id = 'relativePopover';

    popover.setAttribute(
        'role',
        'dialog'
    );

    popover.setAttribute(
        'aria-label',
        geneoText('relatives.addTo', { name: displayName })
    );

    popover.innerHTML = `
        <div class="relative-popover-body">
          <h2>${escapeHtml(geneoText('relatives.newRelative'))}</h2>
          <p>${escapeHtml(geneoText('relatives.toName', { name: displayName }))}</p>

          <div class="relative-group">
            ${escapeHtml(i18nT('people:relationships.parents'))}
          </div>

          <div class="relative-grid">
            <button
              class="relative-choice"
              type="button"
              data-geneo-relative="father">
              <span class="gender-icon">
                ${icon.male}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.father'))}
            </button>

            <button
              class="relative-choice female"
              type="button"
              data-geneo-relative="mother">
              <span class="gender-icon">
                ${icon.female}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.mother'))}
            </button>

            <button
              class="relative-choice geneo-relative-choice wide"
              type="button"
              data-geneo-relative="parent">
              <span class="relative-choice-icon">
                ${icon.profile}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.parent'))}
            </button>
          </div>

          <div class="relative-group">
            ${escapeHtml(i18nT('people:relationships.partner'))}
          </div>

          <div class="relative-grid">
            <button
              class="relative-choice geneo-relative-choice wide"
              type="button"
              data-geneo-relative="partner">
              <span class="relative-choice-icon marriage-icon">
                ${icon.marriage}
              </span>
              ${escapeHtml(geneoText('relatives.partnerSpouse'))}
            </button>
          </div>

          <div class="relative-group">
            ${escapeHtml(i18nT('people:relationships.children'))}
          </div>

          <div class="relative-grid">
            <button
              class="relative-choice"
              type="button"
              data-geneo-relative="son">
              <span class="gender-icon">
                ${icon.male}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.son'))}
            </button>

            <button
              class="relative-choice female"
              type="button"
              data-geneo-relative="daughter">
              <span class="gender-icon">
                ${icon.female}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.daughter'))}
            </button>

            <button
              class="relative-choice geneo-relative-choice wide"
              type="button"
              data-geneo-relative="child">
              <span class="relative-choice-icon">
                ${icon.profile}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.child'))}
            </button>
          </div>

          <div class="relative-group">
            ${escapeHtml(i18nT('people:relationships.siblings'))}
          </div>

          <div class="relative-grid">
            <button
              class="relative-choice"
              type="button"
              data-geneo-relative="brother">
              <span class="gender-icon">
                ${icon.male}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.brother'))}
            </button>

            <button
              class="relative-choice female"
              type="button"
              data-geneo-relative="sister">
              <span class="gender-icon">
                ${icon.female}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.sister'))}
            </button>

            <button
              class="relative-choice geneo-relative-choice wide"
              type="button"
              data-geneo-relative="sibling">
              <span class="relative-choice-icon">
                ${icon.profile}
              </span>
              ${escapeHtml(i18nT('people:relationships.relationLabels.sibling'))}
            </button>
          </div>
        </div>
      `;

    document.body.appendChild(popover);

    anchor.setAttribute(
        'aria-expanded',
        'true'
    );

    positionRelativePopover(
        popover,
        anchor
    );

    popover
        .querySelectorAll(
            '[data-geneo-relative]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                () =>
                {
                    const relativeType =
                        button.dataset.geneoRelative;

                    closeMenu();

                    openGeneographPersonModal(
                        '',
                        {
                            relative: {
                                anchorNodeId: node.id,
                                type: relativeType
                            }
                        }
                    );
                }
            );
        });

    bindMenuLifecycle(anchor);
}
