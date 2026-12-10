/* Add to canvas: one board chooser and one transfer for People, Albums photos and other project items (#595, #756). */

let geneoBoardChooserDraft = null;
const geneoTransferRuntime = { token: 0, abort: null };

function geneoBoardHasTreePerson(board, personId)
{
    return (board.diagram?.people || []).some(person => person.treePersonId === personId
        && (board.diagram?.nodes || []).some(node => node.type === 'person' && node.personId === person.id));
}

// An item descriptor names what is being added, so the chooser and the commit
// stay one flow. `boardNode` finds the node that already represents an item,
// `onBoard` drives the chooser counts and `prepare` builds the missing nodes
// with positions relative to the batch origin.
function geneoPeopleTransferItems(personIds)
{
    const projectId = currentProjectId();
    const available = id =>
    {
        const person = getPerson(id);
        return Boolean(person && !person.deleted && person.projectId === projectId);
    };
    return {
        kind: 'person',
        projectId,
        ids: [...new Set(personIds || [])].filter(available),
        available,
        description: ids => ids.length === 1
            ? geneoText('transfer.descriptionOne', { name: personDisplayName(getPerson(ids[0])) })
            : geneoText('transfer.descriptionMany', { count: ids.length }),
        textKeys: {
            toAdd: 'transfer.toAdd',
            allOnThisBoard: 'transfer.allOnThisBoard',
            unavailable: 'transfer.peopleUnavailable',
            placementFailed: 'transfer.placementFailed',
            added: 'transfer.peopleAdded'
        },
        onBoard: geneoBoardHasTreePerson,
        boardNode: (diagram, id) =>
        {
            const rep = geneoBoardRepresentationForTreePerson(id, diagram);
            return rep.person && rep.node ? rep.node : null;
        },
        prepare: geneoPreparePeopleTransfer
    };
}

// Items that become one node each, referencing the project record: `find`
// returns the record only while it can be added, `matches` recognises a node
// that already references it and `createNode` builds the node at 0,0.
function geneoReferenceTransferItems(kind, sourceIds, { find, matches, name, createNode })
{
    const projectId = currentProjectId();
    const available = id => Boolean(find(id, projectId));
    const boardNode = (diagram, id) => (diagram?.nodes || []).find(node => matches(node, id)) || null;
    const key = suffix => `transfer.${kind}.${suffix}`;
    return {
        kind,
        projectId,
        ids: [...new Set(sourceIds || [])].filter(available),
        available,
        description: ids => ids.length === 1
            ? geneoText(key('descriptionOne'), { name: name(find(ids[0], projectId)) })
            : geneoText(key('descriptionMany'), { count: ids.length }),
        textKeys: {
            toAdd: key('toAdd'),
            allOnThisBoard: key('allOnThisBoard'),
            unavailable: key('unavailable'),
            placementFailed: key('placementFailed'),
            added: key('added')
        },
        onBoard: (board, id) => Boolean(boardNode(board.diagram, id)),
        boardNode,
        prepare: ({ diagram, ids }) =>
        {
            const nodes = ids.map(id => ({
                id: createRuntimeId('geneo-node'),
                ...createNode(find(id, projectId)),
                x: 0,
                y: 0,
                parentPanelId: null,
                order: 0,
                visible: true,
                locked: false
            }));
            return {
                nodes,
                ...geneoTransferGridLayout(nodes, { snapToGrid: diagram.canvas.snapToGrid }),
                finalize: () => () => geneoTransferAppendNodes(diagram, nodes)
            };
        }
    };
}

function geneoImageTransferNode(scope, record)
{
    const size = geneoImageNodeSize(record);
    return {
        type: 'image',
        imageRef: { scope, id: record.id },
        width: size.width,
        height: size.height,
        appearance: { ...geneoNodeDefaults('image').appearance }
    };
}

function geneoPhotoTransferItems(photoIds)
{
    return geneoReferenceTransferItems('photo', photoIds, {
        find: (id, projectId) =>
        {
            const photo = getPhoto(id, { projectId });
            return photo && !photo.deletedAt && photo.projectId === projectId ? photo : null;
        },
        matches: (node, id) => node.type === 'image' && node.imageRef?.scope === 'project' && node.imageRef.id === id,
        name: photo => photoDisplayTitle(photo) || i18nT('albums:photo.untitled'),
        createNode: photo => geneoImageTransferNode('project', photo)
    });
}

function geneoPlaceTransferItems(placeIds)
{
    const placeName = place => String(placePrimaryName(place) || place.name || '').trim();
    return geneoReferenceTransferItems('place', placeIds, {
        find: (id, projectId) =>
        {
            const place = getPlace(id);
            return place && place.projectId === projectId ? place : null;
        },
        matches: (node, id) => node.type === 'place' && node.placeRef?.scope === 'project' && node.placeRef.id === id,
        name: placeName,
        createNode: place =>
        {
            const defaults = geneoNodeDefaults('place');
            return {
                type: 'place',
                placeRef: { scope: 'project', id: place.id, fallbackName: placeName(place).slice(0, 160) },
                placeSizeMode: 'auto',
                width: defaults.width,
                height: defaults.height,
                appearance: structuredClone(defaults.appearance)
            };
        }
    });
}

function geneoArchiveImageTransferItems(fileIds)
{
    return geneoReferenceTransferItems('archiveImage', fileIds, {
        find: (id, projectId) =>
        {
            const file = archiveFileById(id, projectId);
            return file?.kind === 'img' && archiveImageSource(file) ? file : null;
        },
        matches: (node, id) => node.type === 'image' && node.imageRef?.scope === 'archive' && node.imageRef.id === id,
        name: file => file.name,
        createNode: file => geneoImageTransferNode('archive', file)
    });
}

function geneoNoteTransferItems(noteIds)
{
    return geneoReferenceTransferItems('note', noteIds, {
        find: (id, projectId) => getNote(id, { projectId, includeArchived: true }),
        matches: (node, id) => node.type === 'sticky' && node.noteRef?.scope === 'project' && node.noteRef.id === id,
        name: noteDisplayTitle,
        createNode: geneoNoteStickyNode
    });
}

// Appends nodes above existing ones in stacking order.
function geneoTransferAppendNodes(diagram, nodes)
{
    let order = Math.max(0, ...diagram.nodes.map(node => node.order || 0));
    nodes.forEach(node =>
    {
        node.order = ++order;
        diagram.nodes.push(node);
    });
}

function openGeneographBoardChooser(items)
{
    const projectId = items?.projectId;
    if (!projectId || projectId !== currentProjectId() || !items.ids.length) return;

    geneoBoardChooserDraft = { projectId, items, ids: [...items.ids], boardId: '', query: '', includeArchived: false, createOpen: false, newTitle: '' };
    const description = items.description(items.ids);
    const tx = key => escapeHtml(geneoText(key));
    openModal(`<div class="modal geneo-transfer-modal geneo-board-chooser-modal" role="dialog" aria-modal="true" aria-labelledby="geneoBoardChooserTitle">
        <div class="modal-header"><div><h2 id="geneoBoardChooserTitle">${tx('transfer.chooseBoard')}</h2><p>${escapeHtml(description)}</p></div><button class="close-button" type="button" data-close aria-label="${tx('library.close')}">${icon.close}</button></div>
        <div class="geneo-transfer-body"><div class="geneo-transfer-search"><label for="geneoBoardSearch">${tx('transfer.searchBoards')}</label><div class="search-input">${icon.search}<input id="geneoBoardSearch" type="search" autocomplete="off" placeholder="${tx('transfer.searchBoards')}" data-geneo-board-search></div></div>
          <label class="geneo-transfer-check"><input type="checkbox" data-geneo-include-archived> ${tx('transfer.includeArchived')}</label><div class="geneo-transfer-list" role="radiogroup" aria-label="${tx('transfer.boards')}" data-geneo-board-list></div>
          <button class="geneo-transfer-create-toggle" type="button" data-geneo-toggle-create aria-expanded="false" aria-controls="geneoTransferCreate">${icon.plus}<span>${tx('transfer.createNewBoard')}</span>${icon.chevron}</button>
          <div class="geneo-transfer-create" id="geneoTransferCreate" hidden><label for="geneoNewBoardName">${tx('transfer.boardName')}</label><input id="geneoNewBoardName" class="geneo-input" type="text" maxlength="120" placeholder="${tx('transfer.boardName')}" autocomplete="off"></div></div>
        <div class="modal-footer"><span class="geneo-transfer-announcement" data-geneo-board-summary aria-live="polite"></span><button class="button secondary" type="button" data-close>${tx('transfer.cancel')}</button><button class="button primary" type="button" data-geneo-add-to-board disabled>${tx('transfer.addToBoard')}</button></div>
      </div>`);

    const modal = modalBackdrop.querySelector('.geneo-transfer-modal');
    const search = modal.querySelector('[data-geneo-board-search]');
    const list = modal.querySelector('[data-geneo-board-list]');
    const add = modal.querySelector('[data-geneo-add-to-board]');
    const createToggle = modal.querySelector('[data-geneo-toggle-create]');
    const createPanel = modal.querySelector('#geneoTransferCreate');
    const nameInput = modal.querySelector('#geneoNewBoardName');
    const summary = modal.querySelector('[data-geneo-board-summary]');
    const syncAction = () =>
    {
        const draft = geneoBoardChooserDraft;
        if (!draft) return;
        createPanel.hidden = !draft.createOpen;
        createToggle.setAttribute('aria-expanded', String(draft.createOpen));
        createToggle.classList.toggle('active', draft.createOpen);
        const board = !draft.createOpen ? getGeneographBoard(draft.boardId, { projectId: draft.projectId }) : null;
        const present = board ? draft.ids.filter(id => draft.items.onBoard(board, id)).length : 0;
        const missing = board ? draft.ids.length - present : 0;
        add.textContent = geneoText(draft.createOpen ? 'transfer.createAndAdd' : board && !missing ? 'transfer.openBoard' : 'transfer.addToBoard');
        add.disabled = draft.createOpen ? !draft.newTitle.trim() : !board;
        summary.textContent = draft.createOpen ? geneoText('transfer.createAndAdd')
            : board ? geneoText('transfer.actionForBoard', { action: add.textContent, title: geneoBoardDisplayTitle(board) }) : geneoText('transfer.selectBoard');
    };
    const renderList = () =>
    {
        const draft = geneoBoardChooserDraft;
        if (!draft) return;
        const boards = getProjectBoards(draft.projectId, { includeArchived: draft.includeArchived })
            .filter(board => `${board.title} ${geneoBoardDisplayTitle(board)}`.toLowerCase().includes(draft.query.toLowerCase()));
        list.innerHTML = boards.length ? boards.map(board =>
        {
            const present = draft.ids.filter(id => draft.items.onBoard(board, id)).length;
            const missing = draft.ids.length - present;
            const status = missing
                ? [geneoText(draft.items.textKeys.toAdd, { count: missing }),
                    present ? geneoText('transfer.alreadyOnBoardCount', { count: present }) : ''].filter(Boolean).join(' · ')
                : geneoText(draft.ids.length === 1 ? 'transfer.alreadyOnThisBoard' : draft.items.textKeys.allOnThisBoard);
            const title = geneoBoardDisplayTitle(board);
            return `<label class="geneo-transfer-choice ${draft.boardId === board.id && !draft.createOpen ? 'selected' : ''}"><span class="geneo-transfer-preview" aria-hidden="true">${renderGeneographBoardPreview(board, 'square')}</span><span class="geneo-transfer-copy"><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><small>${board.archived ? `${escapeHtml(geneoText('transfer.archivedBoard'))} · ` : ''}${escapeHtml(status)}</small></span><input type="radio" name="geneoBoardChoice" value="${escapeHtml(board.id)}" ${draft.boardId === board.id && !draft.createOpen ? 'checked' : ''} aria-label="${escapeHtml(`${title}, ${status}`)}"></label>`;
        }).join('') : `<p class="geneo-transfer-empty">${escapeHtml(geneoText('transfer.noBoards'))}</p>`;
        if (!draft.createOpen && !boards.some(board => board.id === draft.boardId)) draft.boardId = '';
        syncAction();
    };
    search.addEventListener('input', () => { geneoBoardChooserDraft.query = search.value.trim(); renderList(); });
    modal.querySelector('[data-geneo-include-archived]').addEventListener('change', event => { geneoBoardChooserDraft.includeArchived = event.target.checked; renderList(); });
    list.addEventListener('change', event => { if (event.target.name === 'geneoBoardChoice') { geneoBoardChooserDraft.boardId = event.target.value; geneoBoardChooserDraft.createOpen = false; renderList(); list.querySelector(`input[value="${CSS.escape(event.target.value)}"]`)?.focus(); } });
    createToggle.addEventListener('click', () =>
    {
        geneoBoardChooserDraft.createOpen = !geneoBoardChooserDraft.createOpen;
        renderList();
        if (geneoBoardChooserDraft.createOpen) nameInput.focus();
    });
    nameInput.addEventListener('input', () => { geneoBoardChooserDraft.newTitle = nameInput.value; syncAction(); });
    nameInput.addEventListener('keydown', event => { if (event.key === 'Enter' && !add.disabled) { event.preventDefault(); add.click(); } });
    add.addEventListener('click', () =>
    {
        if (!geneoBoardChooserDraft.createOpen) { geneoAddItemsToBoard(geneoBoardChooserDraft.boardId); return; }
        const title = geneoBoardChooserDraft.newTitle.trim();
        if (!title) { nameInput.focus(); return; }
        if (currentProjectId() !== projectId || !geneoBoardChooserDraft.ids.every(items.available))
        {
            geneoToast(items.textKeys.unavailable);
            return;
        }
        const now = new Date().toISOString();
        const pendingBoard = { id: createRuntimeId('board'), projectId, title, description: '', collectionIds: [], modifiedAt: now, createdAt: now, favorite: false, archived: false, diagram: createEmptyGeneographDiagram() };
        geneoAddItemsToBoard(null, { pendingBoard });
    });
    modal.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () =>
    {
        geneoTransferRuntime.abort?.abort();
    }));
    modalBackdrop.beforeClose = () => { geneoTransferRuntime.abort?.abort(); };
    renderList();
    search.focus();
}

function geneoTransferUnambiguousBoardPeople(diagram)
{
    const personCounts = new Map();
    const personByTreeId = new Map();
    for (const bp of diagram?.people || [])
    {
        if (!bp.treePersonId) continue;
        personCounts.set(bp.treePersonId, (personCounts.get(bp.treePersonId) || 0) + 1);
        if (personCounts.get(bp.treePersonId) === 1) personByTreeId.set(bp.treePersonId, bp);
        else personByTreeId.delete(bp.treePersonId);
    }
    // Further cards of a person are linked duplicates; the first card is the
    // one new relatives connect to.
    const nodeByPersonId = new Map();
    for (const node of diagram?.nodes || [])
    {
        if (node.type === 'person' && node.personId && !nodeByPersonId.has(node.personId))
            nodeByPersonId.set(node.personId, node);
    }
    const result = new Map();
    for (const [treeId, bp] of personByTreeId)
    {
        const node = nodeByPersonId.get(bp.id);
        if (node) result.set(treeId, { person: bp, node });
    }
    return result;
}

// `occurrenceByFamily` names, per canonical family, the duplicate card that
// stands for a member in that family instead of the person's first card.
// `familyOccurrences` repeat a family's parents above some of its children:
// each gets its own board family and lines, joined to the parents' copies.
function geneoTransferResolveCanonicalConnections(diagram, projectId, combinedByTreeId, newTreeIds,
    occurrenceByFamily = new Map(), familyOccurrences = [])
{
    const entryIn = (family, treeId) =>
    {
        const entry = combinedByTreeId.get(treeId);
        const node = occurrenceByFamily.get(family.id)?.get(treeId);
        return entry && node ? { person: entry.person, node } : entry;
    };
    const plannedFamilies = [];
    const plannedConnections = [];
    const familyUpdates = [];
    const existingFamilies = diagram.families || [];
    const existingConnections = diagram.connections || [];

    const findBoardFamily = (partnerIds, exactCount = true) =>
    {
        const sorted = [...partnerIds].sort();
        return existingFamilies.find(item =>
            (exactCount ? item.partnerIds.length === sorted.length : item.partnerIds.length >= sorted.length)
            && sorted.every(id => item.partnerIds.includes(id))
            && (exactCount ? [...item.partnerIds].sort().every((id, i) => id === sorted[i]) : true))
            || plannedFamilies.find(item =>
                item.partnerIds.length === sorted.length
                && [...item.partnerIds].sort().every((id, i) => id === sorted[i]))
            || null;
    };

    const canonicalFamilies = (sampleData.families || []).filter(family => !family.deleted && family.projectId === projectId);
    // Match existing sibling groups one-to-one. A subset is not sufficient
    // evidence when its members belong to several recorded families.
    const siblingMemberships = new Map();
    for (const fam of canonicalFamilies)
    {
        const parents = typeof familyPartnerIds === 'function'
            ? familyPartnerIds(fam) : [fam.partnerAId, fam.partnerBId].filter(Boolean);
        if (parents.some(id => combinedByTreeId.has(id))) continue;
        const members = new Map();
        for (const treeId of fam.childIds || [])
        {
            const entry = entryIn(fam, treeId);
            if (!entry) continue;
            const types = typeof parentChildRelationshipType === 'function'
                ? parents.map(id => parentChildRelationshipType(fam, id, treeId)).filter(Boolean) : [];
            const parentageType = types.length === parents.length && types.length && new Set(types).size === 1
                && typeof geneoBoardParentageValue === 'function' ? geneoBoardParentageValue(types[0]) : 'unknown';
            members.set(entry.person.id, { personId: entry.person.id, parentageType });
        }
        if (members.size >= 2) siblingMemberships.set(fam, members);
    }
    const siblingMatches = new Map();
    const claimedSiblingGroups = new Set();
    const compatible = (group, members) => group.children.every(child =>
        members.get(child.personId)?.parentageType === child.parentageType);
    const siblingGroups = existingFamilies.filter(group => group.partnerIds.length === 0
        && group.relationshipType === 'Sibling relationship' && group.children.length >= 2);
    // Exact memberships have priority over extensions, independent of the
    // iteration order of overlapping canonical families.
    for (const [fam, members] of siblingMemberships)
    {
        const group = siblingGroups.find(item => !claimedSiblingGroups.has(item.id)
            && item.children.length === members.size && compatible(item, members));
        if (!group) continue;
        siblingMatches.set(fam, group);
        claimedSiblingGroups.add(group.id);
    }
    for (const group of siblingGroups)
    {
        if (claimedSiblingGroups.has(group.id)) continue;
        const matches = [...siblingMemberships].filter(([, members]) =>
            group.children.length < members.size && compatible(group, members));
        if (matches.length !== 1 || siblingMatches.has(matches[0][0])) continue;
        siblingMatches.set(matches[0][0], group);
        claimedSiblingGroups.add(group.id);
    }
    const occurrencesOf = new Map();
    for (const occurrence of familyOccurrences)
        (occurrencesOf.get(occurrence.familyId) || occurrencesOf.set(occurrence.familyId, []).get(occurrence.familyId)).push(occurrence);
    const familyViews = canonicalFamilies.flatMap(fam =>
    {
        const occurrences = occurrencesOf.get(fam.id) || [];
        if (!occurrences.length) return [fam];
        const moved = new Set(occurrences.flatMap(item => item.childTreeIds));
        return [{ ...fam, childIds: (fam.childIds || []).filter(id => !moved.has(id)) },
            ...occurrences.map(item => ({ ...fam, id: item.id, childIds: item.childTreeIds, occurrenceOf: fam.id }))];
    });
    const occurrenceBoardFamilies = new Map();
    // A parent drawn without the other parent gets one board family per tree
    // family, so children of different partners are never drawn as full
    // siblings. An existing one-parent family is reused only when all its
    // children belong to this tree family.
    const singleParentBoardFamilies = new Map();
    const singleParentFamilyFor = (fam, parentId) => singleParentBoardFamilies.get(fam.id)
        || existingFamilies.find(item => item.partnerIds.length === 1 && item.partnerIds[0] === parentId
            && item.children.length && item.children.every(child => (fam.childIds || [])
                .some(treeId => entryIn(fam, treeId)?.person.id === child.personId)))
        || null;
    const boardFamilyFor = (fam, partnerIds) =>
        fam.occurrenceOf ? occurrenceBoardFamilies.get(fam.id) || null
            : partnerIds.length === 1 ? singleParentFamilyFor(fam, partnerIds[0]) : findBoardFamily(partnerIds, true);
    const planFamily = (fam, family) =>
    {
        if (fam.occurrenceOf) occurrenceBoardFamilies.set(fam.id, family);
        if (family.partnerIds.length === 1) singleParentBoardFamilies.set(fam.id, family);
        plannedFamilies.push(family);
    };
    for (const fam of familyViews)
    {
        const rawPartners = typeof familyPartnerIds === 'function'
            ? familyPartnerIds(fam)
            : [fam.partnerAId, fam.partnerBId].filter(Boolean);
        const mappedPartners = rawPartners.map(id => entryIn(fam, id)).filter(Boolean);
        const mappedChildren = (fam.childIds || []).map(id => entryIn(fam, id)).filter(Boolean);
        const allMapped = [...mappedPartners, ...mappedChildren];
        if (allMapped.length < 2) continue;
        const touchesNew = rawPartners.some(id => newTreeIds.has(id))
            || (fam.childIds || []).some(id => newTreeIds.has(id));
        if (!touchesNew) continue;

        if (mappedPartners.length === 2)
        {
            const pIds = mappedPartners.map(item => item.person.id);
            let boardFamily = boardFamilyFor(fam, pIds);
            if (!boardFamily)
            {
                boardFamily = {
                    id: createRuntimeId('geneo-family'),
                    partnerIds: [...pIds],
                    children: [],
                    relationshipType: 'Unknown relationship',
                    relationshipStatus: 'unknown',
                    events: []
                };
                if (typeof geneoReviewCopyRelationship === 'function')
                    geneoReviewCopyRelationship(fam, boardFamily);
                planFamily(fam, boardFamily);
            }
            const hasPartnerConn = existingConnections.some(c => c.kind === 'family-partner' && c.familyId === boardFamily.id)
                || plannedConnections.some(c => c.kind === 'family-partner' && c.familyId === boardFamily.id);
            if (!hasPartnerConn)
            {
                const [leftNode, rightNode] = mappedPartners.map(item => item.node).sort((a, b) => a.x - b.x);
                const partnerConn = geneoCreateConnection(
                    'family-partner',
                    { nodeId: leftNode.id, port: 'right' },
                    { nodeId: rightNode.id, port: 'left' },
                    boardFamily.id
                );
                if (typeof geneoNormalizeAutomaticConnectionPorts === 'function')
                    geneoNormalizeAutomaticConnectionPorts(partnerConn, diagram);
                plannedConnections.push(partnerConn);
            }
        }

        if (mappedPartners.length >= 1 && mappedChildren.length >= 1)
        {
            const parentIds = mappedPartners.map(item => item.person.id);
            let parentFamily = boardFamilyFor(fam, parentIds);
            if (!parentFamily)
            {
                parentFamily = {
                    id: createRuntimeId('geneo-family'),
                    partnerIds: [...parentIds],
                    children: [],
                    relationshipType: 'Unknown relationship',
                    relationshipStatus: 'unknown',
                    events: []
                };
                if (parentIds.length === 2 && typeof geneoReviewCopyRelationship === 'function')
                    geneoReviewCopyRelationship(fam, parentFamily);
                planFamily(fam, parentFamily);
            }
            for (const childEntry of mappedChildren)
            {
                const childId = childEntry.person.id;
                const conflicting = existingFamilies.some(other => other.id !== parentFamily.id
                    && other.children.some(c => c.personId === childId)
                    && other.partnerIds.some(pid => parentIds.includes(pid)));
                if (conflicting) continue;
                const treeChildId = rawPartners.length ? (fam.childIds || []).find(tid => entryIn(fam, tid)?.node === childEntry.node) : null;
                const parentTreeIds = rawPartners.filter(tid => combinedByTreeId.get(tid));
                const parentChildTypes = Object.fromEntries(parentIds.map((bpId, idx) =>
                {
                    const rawType = typeof parentChildRelationshipType === 'function' && treeChildId && parentTreeIds[idx]
                        ? parentChildRelationshipType(fam, parentTreeIds[idx], treeChildId)
                        : 'Biological';
                    return [bpId, typeof geneoBoardParentageValue === 'function' ? geneoBoardParentageValue(rawType) : 'biological'];
                }));
                const firstType = Object.values(parentChildTypes)[0] || 'biological';
                if (!parentFamily.children.some(c => c.personId === childId))
                {
                    if (existingFamilies.includes(parentFamily))
                    {
                        familyUpdates.push({
                            family: parentFamily,
                            childEntry: { personId: childId, parentageType: firstType, parentChildTypes }
                        });
                    }
                    else
                    {
                        parentFamily.children.push({ personId: childId, parentageType: firstType, parentChildTypes });
                    }
                }
                const hasChildConn = existingConnections.some(c => c.kind === 'family-child' && c.familyId === parentFamily.id && c.target?.nodeId === childEntry.node.id)
                    || plannedConnections.some(c => c.kind === 'family-child' && c.familyId === parentFamily.id && c.target?.nodeId === childEntry.node.id);
                if (!hasChildConn)
                {
                    const source = parentIds.length === 2
                        ? { familyId: parentFamily.id, port: 'bottom' }
                        : { nodeId: mappedPartners[0].node.id, port: 'bottom' };
                    plannedConnections.push(geneoCreateConnection(
                        'family-child',
                        source,
                        { nodeId: childEntry.node.id, port: 'top' },
                        parentFamily.id
                    ));
                }
            }
        }
        else if (mappedPartners.length === 0 && mappedChildren.length >= 2)
        {
            const members = siblingMemberships.get(fam);
            if (!members) continue;
            const sortedSiblings = [...mappedChildren].sort((a, b) =>
                a.node.x - b.node.x || a.node.y - b.node.y || String(a.node.id).localeCompare(String(b.node.id)));
            let siblingFamily = siblingMatches.get(fam);
            const isNew = !siblingFamily;
            if (isNew)
            {
                siblingFamily = {
                    id: createRuntimeId('geneo-family'),
                    partnerIds: [],
                    children: [],
                    relationshipType: 'Sibling relationship',
                    relationshipStatus: 'active',
                    events: []
                };
                plannedFamilies.push(siblingFamily);
            }
            for (const childEntry of members.values())
            {
                if (siblingFamily.children.some(child => child.personId === childEntry.personId)) continue;
                if (isNew) siblingFamily.children.push(childEntry);
                else familyUpdates.push({ family: siblingFamily, childEntry });
            }

            // Preserve existing edges and connect only disconnected components
            // of this family. Prefer pairs that are not already drawn for
            // another family, but never let a shared pair merge the records.
            const nodeIds = new Set(sortedSiblings.map(entry => entry.node.id));
            const components = new Map([...nodeIds].map(id => [id, id]));
            const root = id =>
            {
                while (components.get(id) !== id) id = components.get(id);
                return id;
            };
            const join = (first, second) =>
            {
                if (!nodeIds.has(first) || !nodeIds.has(second)) return false;
                const left = root(first), right = root(second);
                if (left === right) return false;
                components.set(right, left);
                return true;
            };
            const siblingEdges = [...existingConnections, ...plannedConnections].filter(conn =>
                conn.kind === 'family-sibling');
            const pairKey = (first, second) => JSON.stringify([first, second].sort());
            const drawnPairs = new Set();
            for (const conn of siblingEdges)
            {
                const first = conn.source?.nodeId, second = conn.target?.nodeId;
                if (!nodeIds.has(first) || !nodeIds.has(second)) continue;
                drawnPairs.add(pairKey(first, second));
                if (conn.familyId === siblingFamily.id) join(first, second);
            }
            // First try neighboring cards; then alternative pairs only for
            // components that could not be connected without a shared edge.
            const addPair = (first, second) =>
            {
                if (!join(first, second)) return;
                plannedConnections.push(geneoCreateConnection(
                    'family-sibling', { nodeId: first, port: 'top' },
                    { nodeId: second, port: 'top' }, siblingFamily.id));
            };
            const ids = sortedSiblings.map(entry => entry.node.id);
            for (let distance = 1; distance < ids.length; distance++)
            {
                if (ids.every(id => root(id) === root(ids[0]))) break;
                for (let i = 0; i + distance < ids.length; i++)
                {
                    const first = ids[i], second = ids[i + distance];
                    if (!drawnPairs.has(pairKey(first, second))) addPair(first, second);
                }
            }
            for (let i = 1; i < ids.length; i++) addPair(ids[i - 1], ids[i]);
        }
    }

    return { plannedFamilies, plannedConnections, familyUpdates };
}

// People keep their ELK family layout and relationship connectors.
async function geneoPreparePeopleTransfer({ board, diagram, ids, signal })
{
    const newPersonDrafts = [];
    const newNodeDrafts = [];
    const newTreeIdByNodeId = new Map();
    const combinedByTreeId = geneoTransferUnambiguousBoardPeople(diagram);
    const placedByTreeId = new Map(combinedByTreeId);
    const newTreeIds = new Set();

    for (const treePersonId of ids)
    {
        const treePerson = getPerson(treePersonId);
        const rep = geneoBoardRepresentationForTreePerson(treePersonId, diagram);
        const boardPerson = rep.person || createGeneographLinkedBoardPerson(treePerson, board.projectId);
        const node = createGeneographPersonNodeForBoardPerson(boardPerson, {
            position: { x: 0, y: 0, parentPanelId: null },
            deferPush: true,
            diagram
        });
        if (!node) throw new Error('Could not create a person card.');
        if (!rep.person) newPersonDrafts.push(boardPerson);
        newNodeDrafts.push(node);
        newTreeIdByNodeId.set(node.id, treePerson.id);
        newTreeIds.add(treePerson.id);
        combinedByTreeId.set(treePerson.id, { person: boardPerson, node });
    }

    // Relatives already on the board anchor the new people they are related
    // to, so a branch is placed beside its family rather than in a far batch.
    const anchors = new Map();
    const treeIdByNodeId = new Map(newTreeIdByNodeId);
    for (const family of sampleData.families || [])
    {
        if (family.deleted || family.projectId !== board.projectId) continue;
        const members = [...(typeof familyPartnerIds === 'function' ? familyPartnerIds(family)
            : [family.partnerAId, family.partnerBId].filter(Boolean)), ...(family.childIds || [])];
        if (!members.some(id => newTreeIds.has(id))) continue;
        for (const treeId of members)
        {
            const placed = !newTreeIds.has(treeId) && placedByTreeId.get(treeId);
            if (!placed || !Number.isFinite(placed.node.x)) continue;
            anchors.set(placed.node.id, placed.node);
            treeIdByNodeId.set(placed.node.id, treeId);
        }
    }
    // A family that would draw a line across the board gets a linked
    // duplicate card of one member; its connectors use that card.
    const personById = new Map([...newPersonDrafts, ...(diagram.people || [])].map(person => [person.id, person]));
    const split = geneoSplitFamilyOccurrences(newNodeDrafts,
        geneoExtractCanonicalFamilyUnits(newTreeIdByNodeId, board.projectId),
        source => createGeneographPersonNodeForBoardPerson(personById.get(source.personId), {
            position: { x: 0, y: 0, parentPanelId: null }, deferPush: true, diagram }));
    const occurrenceByFamily = new Map();
    for (const { node, sourceId, unitId } of split.duplicates)
    {
        if (!node) throw new Error('Could not create a person card.');
        const treeId = newTreeIdByNodeId.get(sourceId);
        newNodeDrafts.push(node);
        newTreeIdByNodeId.set(node.id, treeId);
        (occurrenceByFamily.get(unitId) || occurrenceByFamily.set(unitId, new Map()).get(unitId)).set(treeId, node);
    }
    const familyOccurrences = split.units.filter(unit => unit.familyCopyOf).map(unit => ({ id: unit.id,
        familyId: unit.familyCopyOf, childTreeIds: unit.childNodeIds.map(id => newTreeIdByNodeId.get(id)) }));
    const layout = await geneoPlanBoardFamilyLayout({
        personNodes: newNodeDrafts,
        familyUnits: split.units,
        originX: 0,
        originY: 0,
        snapToGrid: diagram.canvas.snapToGrid,
        owner: 'geneo-add-to-board',
        signal,
        genderOf: node => personById.get(node.personId)?.gender,
        anchors,
        anchorUnits: geneoExtractCanonicalFamilyUnits(treeIdByNodeId, board.projectId)
            .filter(unit => [...unit.partnerNodeIds, ...unit.childNodeIds, ...unit.siblingNodeIds]
                .some(id => anchors.has(id))),
        occupied: (diagram.nodes || []).map(geneoLayoutNodeBounds).filter(Boolean)
    });

    return {
        nodes: newNodeDrafts,
        width: layout.width,
        height: layout.height,
        positions: layout.positions,
        absolute: layout.absolute,
        // Connectors are resolved from the final positions before the board opens.
        finalize: () =>
        {
            const relPlan = geneoTransferResolveCanonicalConnections(diagram, board.projectId, combinedByTreeId, newTreeIds,
                occurrenceByFamily, familyOccurrences);
            return () =>
            {
                newPersonDrafts.forEach(bp => diagram.people.push(bp));
                newNodeDrafts.forEach(node => diagram.nodes.push(node));
                relPlan.plannedFamilies.forEach(fam => diagram.families.push(fam));
                relPlan.familyUpdates.forEach(({ family, childEntry }) =>
                {
                    if (!family.children.some(c => c.personId === childEntry.personId))
                        family.children.push(childEntry);
                });
                relPlan.plannedConnections.forEach(conn => diagram.connections.push(conn));
                if (typeof geneoNormalizeAutomaticConnectionPorts === 'function')
                    relPlan.plannedConnections.forEach(conn => geneoNormalizeAutomaticConnectionPorts(conn, diagram));
            };
        },
        selectedNodes: allIds => allIds.map(id =>
            combinedByTreeId.get(id)?.node || geneoBoardRepresentationForTreePerson(id, diagram).node).filter(Boolean)
    };
}

function geneoTransferRecordBoardCreated(board)
{
    if (typeof recordProjectActivity !== 'function') return;
    recordProjectActivity({
        projectId: board.projectId,
        category: 'board',
        action: 'created',
        module: 'Geneograph',
        targetId: board.id,
        targetType: 'board',
        boardId: board.id,
        label: board.title
    });
}

// Shared commit: validates the sources and board, adds only missing items
// beside existing content, and commits a new board, nodes and one history
// step together, or nothing at all.
async function geneoAddItemsToBoard(boardId, { pendingBoard = null } = {})
{
    const draft = geneoBoardChooserDraft;
    const isNewBoard = Boolean(pendingBoard);
    const board = pendingBoard || (draft && getGeneographBoard(boardId, { projectId: draft.projectId }));
    if (!draft || !board || currentProjectId() !== draft.projectId) return false;
    const { items } = draft;
    const ids = [...draft.ids];
    if (board.projectId !== draft.projectId || !ids.every(items.available))
    {
        geneoToast(items.textKeys.unavailable);
        return false;
    }

    const diagram = board.diagram;
    const missingIds = ids.filter(id => !items.boardNode(diagram, id));

    if (!pendingBoard && !missingIds.length)
    {
        geneoTransferRuntime.abort = null;
        closeModal();
        navigateToProjectModule(board.projectId, 'Geneograph');
        openGeneographBoard(board.id);
        const existingNodes = ids.map(id => items.boardNode(diagram, id)).filter(Boolean);
        if (existingNodes.length)
        {
            setGeneographNodeSelection(existingNodes.map(node => node.id), existingNodes[0].id);
            renderGeneographEditorPreserveCenter(geneoNodeCenter(existingNodes[0]));
        }
        geneoBoardChooserDraft = null;
        geneoToast('transfer.boardOpened');
        return true;
    }

    const token = ++geneoTransferRuntime.token;
    geneoTransferRuntime.abort?.abort();
    const abort = typeof AbortController === 'function' ? new AbortController() : null;
    geneoTransferRuntime.abort = abort;

    const snapshot = {
        boardId: board.id,
        projectId: board.projectId,
        diagram: board.diagram,
        modifiedAt: board.modifiedAt
    };

    let prepared;
    try
    {
        const existingRects = (diagram.nodes || []).map(geneoLayoutNodeBounds).filter(Boolean);
        prepared = await items.prepare({ board, diagram, ids: missingIds, signal: abort?.signal });
        // Nodes placed beside their relatives are positioned already; the rest
        // form one batch outside everything, those nodes included.
        const absolute = prepared.absolute || new Map();
        const snap = diagram.canvas.snapToGrid;
        for (const node of prepared.nodes)
        {
            const point = absolute.get(node.id);
            if (!point) continue;
            node.x = geneoLayoutSnap(point.x, snap);
            node.y = geneoLayoutSnap(point.y, snap);
        }
        const anchoredNodes = prepared.nodes.filter(node => absolute.has(node.id));
        const batchNodes = prepared.nodes.filter(node => !absolute.has(node.id));
        const existingBounds = geneoBoardContentBounds({ nodes: [...(diagram.nodes || []), ...anchoredNodes],
            connections: diagram.connections });
        if (batchNodes.length)
        {
            const batchOrigin = geneoPlaceBatchOutsideBounds(prepared.width, prepared.height, existingBounds, snap);
            if (!batchOrigin) throw new Error('No clear board space within world bounds.');
            for (const node of batchNodes)
            {
                const rel = prepared.positions.get(node.id);
                if (!rel || !Number.isFinite(rel.x) || !Number.isFinite(rel.y))
                    throw new Error('Invalid node layout coordinates.');
                node.x = geneoLayoutSnap(batchOrigin.x + rel.x, snap);
                node.y = geneoLayoutSnap(batchOrigin.y + rel.y, snap);
            }
        }
        const anchoredRects = anchoredNodes.map(geneoLayoutNodeBounds).filter(Boolean);
        const validation = geneoValidateLayoutPlacement(batchNodes.map(geneoLayoutNodeBounds).filter(Boolean), {
            existingBounds,
            existingClearance: existingBounds ? GENEO_LAYOUT_BATCH_MARGIN : 0
        });
        if (!validation.valid) throw new Error(validation.reason || 'Invalid batch placement.');
        const anchoredValidation = geneoValidateLayoutPlacement(anchoredRects);
        if (!anchoredValidation.valid
            || anchoredRects.some(rect => existingRects.some(other => rect.left < other.right && rect.right > other.left
                && rect.top < other.bottom && rect.bottom > other.top)))
            throw new Error(anchoredValidation.reason || 'Placement intersects existing board content.');
    }
    catch (error)
    {
        if (abort?.signal?.aborted) return false;
        console.error('Geneograph Add to canvas layout failed:', error);
        geneoBoardChooserDraft = null;
        geneoToast(items.textKeys.placementFailed);
        return false;
    }

    if (token !== geneoTransferRuntime.token || abort?.signal?.aborted
        || currentProjectId() !== snapshot.projectId)
    {
        return false;
    }
    if (!ids.every(items.available)) return false;
    if (!pendingBoard)
    {
        const liveBoard = getGeneographBoard(snapshot.boardId, { projectId: snapshot.projectId });
        if (!liveBoard || liveBoard.diagram !== snapshot.diagram || liveBoard.modifiedAt !== snapshot.modifiedAt)
        {
            geneoBoardChooserDraft = null;
            return false;
        }
    }

    const apply = prepared.finalize();

    if (pendingBoard && !sampleData.boards.includes(pendingBoard))
        sampleData.boards.unshift(pendingBoard);

    geneoTransferRuntime.abort = null;
    closeModal();
    navigateToProjectModule(board.projectId, 'Geneograph');
    openGeneographBoard(board.id);

    geneoPushHistory();
    apply();

    const addedCount = prepared.nodes.length;
    if (isNewBoard) geneoTransferRecordBoardCreated(board);
    touchGeneographBoard(board, new Map(), { recordActivity: !isNewBoard && addedCount > 0 });

    const selectedNodes = prepared.selectedNodes
        ? prepared.selectedNodes(ids)
        : ids.map(id => items.boardNode(diagram, id)).filter(Boolean);

    if (selectedNodes.length)
    {
        setGeneographNodeSelection(selectedNodes.map(node => node.id), selectedNodes[0].id);
        const clusterBounds = prepared.nodes.reduce((acc, node) => ({
            left: Math.min(acc.left, node.x),
            top: Math.min(acc.top, node.y),
            right: Math.max(acc.right, node.x + node.width),
            bottom: Math.max(acc.bottom, node.y + node.height)
        }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
        const centerPoint = Number.isFinite(clusterBounds.left)
            ? { x: (clusterBounds.left + clusterBounds.right) / 2, y: (clusterBounds.top + clusterBounds.bottom) / 2 }
            : geneoNodeCenter(selectedNodes[0]);
        renderGeneographEditorPreserveCenter(centerPoint);
    }
    geneoBoardChooserDraft = null;
    geneoToast(items.textKeys.added, { count: addedCount });
    return true;
}
