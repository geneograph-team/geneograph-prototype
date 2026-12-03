let geneoBoardChooserDraft = null;
const geneoTransferRuntime = { token: 0, abort: null };

function geneoBoardHasTreePerson(board, personId)
{
    return (board.diagram?.people || []).some(person => person.treePersonId === personId
        && (board.diagram?.nodes || []).some(node => node.type === 'person' && node.personId === person.id));
}

function openGeneographBoardChooser(personIds)
{
    const projectId = currentProjectId();
    const ids = [...new Set(personIds || [])].filter(id =>
    {
        const person = getPerson(id);
        return person && !person.deleted && person.projectId === projectId;
    });
    if (!projectId || !ids.length) return;

    geneoBoardChooserDraft = { projectId, personIds: ids, boardId: '', query: '', includeArchived: false, createOpen: false, newTitle: '' };
    const description = state.language === 'ru'
        ? ids.length === 1 ? `Добавить ${connectPersonName(getPerson(ids[0]))} на холст Генеографа.` : `Добавить выбранных людей (${ids.length}) на холст Генеографа.`
        : `Add ${ids.length === 1 ? connectPersonName(getPerson(ids[0])) : `${ids.length} selected people`} to a Geneograph board.`;
    openModal(`<div class="modal geneo-transfer-modal geneo-board-chooser-modal" role="dialog" aria-modal="true" aria-labelledby="geneoBoardChooserTitle">
        <div class="modal-header"><div><h2 id="geneoBoardChooserTitle">Choose a board</h2><p>${escapeHtml(description)}</p></div><button class="close-button" type="button" data-close aria-label="Close">${icon.close}</button></div>
        <div class="geneo-transfer-body"><div class="geneo-transfer-search"><label for="geneoBoardSearch">Search boards</label><div class="search-input">${icon.search}<input id="geneoBoardSearch" type="search" autocomplete="off" placeholder="Search boards" data-geneo-board-search></div></div>
          <label class="geneo-transfer-check"><input type="checkbox" data-geneo-include-archived> Include archived boards</label><div class="geneo-transfer-list" role="radiogroup" aria-label="Boards" data-geneo-board-list></div>
          <button class="geneo-transfer-create-toggle" type="button" data-geneo-toggle-create aria-expanded="false" aria-controls="geneoTransferCreate">${icon.plus}<span>Create new board</span>${icon.chevron}</button>
          <div class="geneo-transfer-create" id="geneoTransferCreate" hidden><label for="geneoNewBoardName">Board name</label><input id="geneoNewBoardName" class="geneo-input" type="text" maxlength="120" placeholder="Board name" autocomplete="off"></div></div>
        <div class="modal-footer"><span class="geneo-transfer-announcement" data-geneo-board-summary aria-live="polite"></span><button class="button secondary" type="button" data-close>Cancel</button><button class="button primary" type="button" data-geneo-add-to-board disabled>Add to board</button></div>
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
        const present = board ? draft.personIds.filter(id => geneoBoardHasTreePerson(board, id)).length : 0;
        const missing = board ? draft.personIds.length - present : 0;
        add.textContent = draft.createOpen ? t('Create and add') : board && !missing ? t('Open board') : t('Add to board');
        add.disabled = draft.createOpen ? !draft.newTitle.trim() : !board;
        summary.textContent = draft.createOpen ? t('Create and add')
            : board ? `${add.textContent}: ${board.title}` : t('Select a board');
    };
    const renderList = () =>
    {
        const draft = geneoBoardChooserDraft;
        if (!draft) return;
        const boards = getProjectBoards(draft.projectId, { includeArchived: draft.includeArchived })
            .filter(board => board.title.toLowerCase().includes(draft.query.toLowerCase()));
        list.innerHTML = boards.length ? boards.map(board =>
        {
            const present = draft.personIds.filter(id => geneoBoardHasTreePerson(board, id)).length;
            const missing = draft.personIds.length - present;
            const status = missing
                ? state.language === 'ru' ? `Добавить: ${missing}${present ? ` · Уже на холсте: ${present}` : ''}` : `${missing} ${missing === 1 ? 'person' : 'people'} to add${present ? ` · ${present} already on board` : ''}`
                : t(draft.personIds.length === 1 ? 'Already on this board' : 'All selected people are on this board');
            return `<label class="geneo-transfer-choice ${draft.boardId === board.id && !draft.createOpen ? 'selected' : ''}"><span class="geneo-transfer-preview" aria-hidden="true">${renderGeneographBoardPreview(board, 'square')}</span><span class="geneo-transfer-copy"><strong title="${escapeHtml(board.title)}">${escapeHtml(board.title)}</strong><small>${board.archived ? `${escapeHtml(t('Archived board'))} · ` : ''}${escapeHtml(status)}</small></span><input type="radio" name="geneoBoardChoice" value="${escapeHtml(board.id)}" ${draft.boardId === board.id && !draft.createOpen ? 'checked' : ''} aria-label="${escapeHtml(`${board.title}, ${status}`)}"></label>`;
        }).join('') : '<p class="geneo-transfer-empty">No boards found. Create one below.</p>';
        localizeUI(list);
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
        if (!geneoBoardChooserDraft.createOpen) { geneoAddPeopleToBoard(geneoBoardChooserDraft.boardId); return; }
        const title = geneoBoardChooserDraft.newTitle.trim();
        if (!title) { nameInput.focus(); return; }
        if (currentProjectId() !== projectId || geneoBoardChooserDraft.personIds.some(id =>
        {
            const person = getPerson(id);
            return !person || person.deleted || person.projectId !== projectId;
        })) { showToast('The selected people are no longer available.'); return; }
        const now = new Date().toISOString();
        const pendingBoard = { id: createRuntimeId('board'), projectId, title, description: '', collectionIds: [], modifiedAt: now, createdAt: now, favorite: false, archived: false, diagram: createEmptyGeneographDiagram({ colorPersonCardsByGender: true }) };
        geneoAddPeopleToBoard(null, { pendingBoard });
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
    const nodeCounts = new Map();
    const nodeByPersonId = new Map();
    for (const node of diagram?.nodes || [])
    {
        if (node.type !== 'person' || !node.personId) continue;
        nodeCounts.set(node.personId, (nodeCounts.get(node.personId) || 0) + 1);
        if (nodeCounts.get(node.personId) === 1) nodeByPersonId.set(node.personId, node);
        else nodeByPersonId.delete(node.personId);
    }
    const result = new Map();
    for (const [treeId, bp] of personByTreeId)
    {
        const node = nodeByPersonId.get(bp.id);
        if (node) result.set(treeId, { person: bp, node });
    }
    return result;
}

function geneoTransferResolveCanonicalConnections(diagram, projectId, combinedByTreeId, newTreeIds)
{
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
    for (const fam of canonicalFamilies)
    {
        const rawPartners = typeof familyPartnerIds === 'function'
            ? familyPartnerIds(fam)
            : [fam.partnerAId, fam.partnerBId].filter(Boolean);
        const mappedPartners = rawPartners.map(id => combinedByTreeId.get(id)).filter(Boolean);
        const mappedChildren = (fam.childIds || []).map(id => combinedByTreeId.get(id)).filter(Boolean);
        const allMapped = [...mappedPartners, ...mappedChildren];
        if (allMapped.length < 2) continue;
        const touchesNew = rawPartners.some(id => newTreeIds.has(id))
            || (fam.childIds || []).some(id => newTreeIds.has(id));
        if (!touchesNew) continue;

        if (mappedPartners.length === 2)
        {
            const pIds = mappedPartners.map(item => item.person.id);
            let boardFamily = findBoardFamily(pIds, true);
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
                plannedFamilies.push(boardFamily);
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
            let parentFamily = findBoardFamily(parentIds, true);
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
                plannedFamilies.push(parentFamily);
            }
            for (const childEntry of mappedChildren)
            {
                const childId = childEntry.person.id;
                const conflicting = existingFamilies.some(other => other.id !== parentFamily.id
                    && other.children.some(c => c.personId === childId)
                    && other.partnerIds.some(pid => parentIds.includes(pid)));
                if (conflicting) continue;
                const treeChildId = rawPartners.length ? (fam.childIds || []).find(tid => combinedByTreeId.get(tid) === childEntry) : null;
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
            // Parentless sibling family: preserve board sibling semantics without inventing parents.
            const sortedSiblings = [...mappedChildren].sort((a, b) =>
                a.node.x - b.node.x || a.node.y - b.node.y || String(a.node.id).localeCompare(String(b.node.id)));
            const allFamilies = [...existingFamilies, ...plannedFamilies];
            const sharesParentFamily = (firstPersonId, secondPersonId) => allFamilies.some(item =>
                item.partnerIds.length >= 1
                && item.children.some(child => child.personId === firstPersonId)
                && item.children.some(child => child.personId === secondPersonId));
            const famChildBpIds = new Set(sortedSiblings.map(item => item.person.id));
            let siblingFamily = allFamilies.find(item =>
                item.partnerIds.length === 0
                && item.children.length > 0
                && item.children.some(child => famChildBpIds.has(child.personId))
                && item.children.every(child => famChildBpIds.has(child.personId))) || null;

            const candidatePairs = [];
            for (let i = 0; i < sortedSiblings.length - 1; i++)
            {
                const leftEntry = sortedSiblings[i];
                const rightEntry = sortedSiblings[i + 1];
                if (sharesParentFamily(leftEntry.person.id, rightEntry.person.id)) continue;
                const duplicate = [...existingConnections, ...plannedConnections].some(conn =>
                    conn.kind === 'family-sibling'
                    && ((conn.source?.nodeId === leftEntry.node.id && conn.target?.nodeId === rightEntry.node.id)
                        || (conn.source?.nodeId === rightEntry.node.id && conn.target?.nodeId === leftEntry.node.id)));
                if (!duplicate) candidatePairs.push([leftEntry, rightEntry]);
            }

            if (candidatePairs.length)
            {
                let createdNewSiblingFamily = false;
                if (!siblingFamily)
                {
                    siblingFamily = {
                        id: createRuntimeId('geneo-family'),
                        partnerIds: [],
                        children: [],
                        relationshipType: 'Sibling relationship',
                        relationshipStatus: 'active',
                        events: []
                    };
                    createdNewSiblingFamily = true;
                }
                const treeChildIdByPersonId = new Map();
                for (const tid of fam.childIds || [])
                {
                    const entry = combinedByTreeId.get(tid);
                    if (entry) treeChildIdByPersonId.set(entry.person.id, tid);
                }
                const ensureSiblingMember = entry =>
                {
                    if (siblingFamily.children.some(c => c.personId === entry.person.id)
                        || familyUpdates.some(u => u.family === siblingFamily && u.childEntry.personId === entry.person.id))
                        return;
                    const tid = treeChildIdByPersonId.get(entry.person.id);
                    const rawTypes = tid && rawPartners.length && typeof parentChildRelationshipType === 'function'
                        ? rawPartners.map(pid => parentChildRelationshipType(fam, pid, tid)).filter(Boolean)
                        : [];
                    const parentageType = rawTypes.length && new Set(rawTypes).size === 1
                        ? (typeof geneoBoardParentageValue === 'function' ? geneoBoardParentageValue(rawTypes[0]) : 'biological')
                        : 'unknown';
                    const childEntry = { personId: entry.person.id, parentageType };
                    if (existingFamilies.includes(siblingFamily))
                        familyUpdates.push({ family: siblingFamily, childEntry });
                    else
                        siblingFamily.children.push(childEntry);
                };
                for (const [leftEntry, rightEntry] of candidatePairs)
                {
                    ensureSiblingMember(leftEntry);
                    ensureSiblingMember(rightEntry);
                    plannedConnections.push(geneoCreateConnection(
                        'family-sibling',
                        { nodeId: leftEntry.node.id, port: 'top' },
                        { nodeId: rightEntry.node.id, port: 'top' },
                        siblingFamily.id
                    ));
                }
                if (createdNewSiblingFamily) plannedFamilies.push(siblingFamily);
            }
        }
    }

    return { plannedFamilies, plannedConnections, familyUpdates };
}

async function geneoAddPeopleToBoard(boardId, { created = false, pendingBoard = null } = {})
{
    const draft = geneoBoardChooserDraft;
    const isNewBoard = Boolean(pendingBoard) || Boolean(created);
    const board = pendingBoard || (draft && getGeneographBoard(boardId, { projectId: draft.projectId }));
    if (!draft || !board || currentProjectId() !== draft.projectId) return false;
    const personIds = [...draft.personIds];
    const people = personIds.map(id => getPerson(id));
    if (people.some(person => !person || person.deleted || person.projectId !== board.projectId)) return false;

    const diagram = board.diagram;
    const existing = people.map(person => geneoBoardRepresentationForTreePerson(person.id, diagram));
    const missingIndices = [];
    existing.forEach((entry, idx) =>
    {
        if (!entry.person || !entry.node) missingIndices.push(idx);
    });

    if (!pendingBoard && !missingIndices.length)
    {
        geneoTransferRuntime.abort = null;
    closeModal();
        navigateToProjectModule(board.projectId, 'Geneograph');
        openGeneographBoard(board.id);
        const existingNodes = existing.map(entry => entry.node).filter(Boolean);
        if (isNewBoard && typeof recordProjectActivity === 'function')
        {
            recordProjectActivity({
                projectId: board.projectId, category: 'board', action: 'created',
                module: 'Geneograph', targetId: board.id, targetType: 'board', boardId: board.id, label: board.title
            });
        }
        if (isNewBoard) touchGeneographBoard(board, new Map(), { recordActivity: false });
        if (existingNodes.length)
        {
            setGeneographNodeSelection(existingNodes.map(node => node.id), existingNodes[0].id);
            renderGeneographEditorPreserveCenter(geneoNodeCenter(existingNodes[0]));
        }
        geneoBoardChooserDraft = null;
        showToast(t('Board opened.'));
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

    const newPersonDrafts = [];
    const newNodeDrafts = [];
    const newTreeIdByNodeId = new Map();
    const combinedByTreeId = geneoTransferUnambiguousBoardPeople(diagram);
    const newTreeIds = new Set();

    for (const idx of missingIndices)
    {
        const treePerson = people[idx];
        const rep = existing[idx];
        const boardPerson = rep.person || createGeneographLinkedBoardPerson(treePerson, board.projectId);
        const node = createGeneographPersonNodeForBoardPerson(boardPerson, {
            position: { x: 0, y: 0, parentPanelId: null },
            deferPush: true,
            diagram
        });
        if (!node) return false;
        if (!rep.person) newPersonDrafts.push(boardPerson);
        newNodeDrafts.push(node);
        newTreeIdByNodeId.set(node.id, treePerson.id);
        newTreeIds.add(treePerson.id);
        combinedByTreeId.set(treePerson.id, { person: boardPerson, node });
    }

    let layoutResult;
    try
    {
        const existingBounds = geneoBoardContentBounds(diagram);
        const internalUnits = geneoExtractCanonicalFamilyUnits(newTreeIdByNodeId, board.projectId);
        layoutResult = await geneoPlanBoardFamilyLayout({
            personNodes: newNodeDrafts,
            familyUnits: internalUnits,
            originX: 0,
            originY: 0,
            snapToGrid: diagram.canvas.snapToGrid,
            owner: 'geneo-add-to-board',
            signal: abort?.signal
        });
        const batchOrigin = geneoPlaceBatchOutsideBounds(
            layoutResult.width,
            layoutResult.height,
            existingBounds,
            diagram.canvas.snapToGrid
        );
        if (!batchOrigin) throw new Error('No clear board space within world bounds.');
        for (const node of newNodeDrafts)
        {
            const rel = layoutResult.positions.get(node.id);
            if (!rel || !Number.isFinite(rel.x) || !Number.isFinite(rel.y))
                throw new Error('Invalid node layout coordinates.');
            node.x = geneoLayoutSnap(batchOrigin.x + rel.x, diagram.canvas.snapToGrid);
            node.y = geneoLayoutSnap(batchOrigin.y + rel.y, diagram.canvas.snapToGrid);
        }
        if (typeof geneoValidateLayoutPlacement === 'function')
        {
            const rects = newNodeDrafts.map(geneoLayoutNodeBounds).filter(Boolean);
            const validation = geneoValidateLayoutPlacement(rects, {
                existingBounds,
                existingClearance: existingBounds ? GENEO_LAYOUT_BATCH_MARGIN : 0
            });
            if (!validation.valid) throw new Error(validation.reason || 'Invalid batch placement.');
        }
    }
    catch (error)
    {
        if (abort?.signal?.aborted) return false;
        console.error('Geneograph Add to canvas layout failed:', error);
        geneoBoardChooserDraft = null;
        showToast(t('Could not place selected people on the board. Try again.'));
        return false;
    }

    if (token !== geneoTransferRuntime.token || abort?.signal?.aborted
        || currentProjectId() !== snapshot.projectId)
    {
        return false;
    }
    const freshPeople = personIds.map(id => getPerson(id));
    if (freshPeople.some(person => !person || person.deleted || person.projectId !== snapshot.projectId))
        return false;
    if (!pendingBoard)
    {
        const liveBoard = getGeneographBoard(snapshot.boardId, { projectId: snapshot.projectId });
        if (!liveBoard || liveBoard.diagram !== snapshot.diagram || liveBoard.modifiedAt !== snapshot.modifiedAt)
        {
            geneoBoardChooserDraft = null;
            return false;
        }
    }

    const relPlan = geneoTransferResolveCanonicalConnections(diagram, board.projectId, combinedByTreeId, newTreeIds);

    if (pendingBoard && !sampleData.boards.includes(pendingBoard))
        sampleData.boards.unshift(pendingBoard);

    geneoTransferRuntime.abort = null;
    closeModal();
    navigateToProjectModule(board.projectId, 'Geneograph');
    openGeneographBoard(board.id);

    geneoPushHistory();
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

    const addedCount = newNodeDrafts.length;
    if (isNewBoard && typeof recordProjectActivity === 'function')
    {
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
    touchGeneographBoard(board, new Map(), { recordActivity: !isNewBoard && addedCount > 0 });

    const allSelectedNodes = freshPeople.map(person =>
        combinedByTreeId.get(person.id)?.node || geneoBoardRepresentationForTreePerson(person.id, diagram).node
    ).filter(Boolean);

    if (allSelectedNodes.length)
    {
        setGeneographNodeSelection(allSelectedNodes.map(node => node.id), allSelectedNodes[0].id);
        const clusterBounds = newNodeDrafts.reduce((acc, node) => ({
            left: Math.min(acc.left, node.x),
            top: Math.min(acc.top, node.y),
            right: Math.max(acc.right, node.x + node.width),
            bottom: Math.max(acc.bottom, node.y + node.height)
        }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
        const centerPoint = Number.isFinite(clusterBounds.left)
            ? { x: (clusterBounds.left + clusterBounds.right) / 2, y: (clusterBounds.top + clusterBounds.bottom) / 2 }
            : geneoNodeCenter(allSelectedNodes[0]);
        renderGeneographEditorPreserveCenter(centerPoint);
    }
    geneoBoardChooserDraft = null;
    showToast(`${addedCount} ${addedCount === 1 ? 'person' : 'people'} added to board.`);
    return true;
}
