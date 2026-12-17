// Geneograph edits: board touch, undo history, selection, visibility and panel membership.

function touchGeneographBoard(board = selectedGeneographBoard(), changes = null, options = {})
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return touchGeneographBoardWithDiagnosticsBody(board, changes, options);
    return appPerf.geneoMeasure('evidence', () => touchGeneographBoardWithDiagnosticsBody(board, changes, options), 'boardMutation');
}

function touchGeneographBoardWithDiagnosticsBody(board = selectedGeneographBoard(), changes = null, options = {})
{
    if (!board) return;
    board.modifiedAt = new Date().toISOString();
    invalidateGeneographBoardPreview(board.id);
    if (options?.recordActivity !== false && typeof recordProjectActivity === 'function')
    {
        recordProjectActivity({
            projectId: board.projectId,
            category: 'board',
            action: 'updated',
            module: 'Geneograph',
            targetId: board.id,
            targetType: 'board',
            boardId: board.id,
            label: board.title
        });
    }
    if (changes)
    {
        recordProjectMutation(changes, board.projectId, 'boards');
        markPrototypeProjectsEdited(changes);
    }
    else markPrototypeSessionEdited();
}

function geneoEnsureHistory()
{
    const boardId = selectedGeneographBoard()?.id || '';
    if (geneoHistoryRuntime.boardId !== boardId) geneoHistoryRuntime = { boardId, undo: [], redo: [] };
}

function geneoSnapshot()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoSnapshotWithDiagnosticsBody();
    return appPerf.geneoMeasure('history', () => geneoSnapshotWithDiagnosticsBody(), 'historySnapshot');
}

function geneoSnapshotWithDiagnosticsBody()
{
    return JSON.stringify(selectedGeneographDiagram());
}

function geneoHistoryCompanionSnapshot(snapshot)
{
    const parsed = JSON.parse(snapshot);
    if (parsed?.geneoReviewHistory) return JSON.stringify({ ...parsed, side: parsed.side === 'before' ? 'after' : 'before' });
    return geneoSnapshot();
}

function geneoPushHistory()
{
    geneoEnsureHistory();
    const snapshot = geneoSnapshot();
    if (geneoHistoryRuntime.undo.at(-1) !== snapshot) geneoHistoryRuntime.undo.push(snapshot);
    if (geneoHistoryRuntime.undo.length > GENEO_HISTORY_LIMIT) geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
}

function geneoPushHistorySnapshot(snapshot)
{
    if (!snapshot) return;
    geneoEnsureHistory();
    if (geneoHistoryRuntime.undo.at(-1) !== snapshot) geneoHistoryRuntime.undo.push(snapshot);
    if (geneoHistoryRuntime.undo.length > GENEO_HISTORY_LIMIT) geneoHistoryRuntime.undo.shift();
    geneoHistoryRuntime.redo = [];
}

function geneoRestoreSnapshot(
    snapshot
)
{
    const board =
        selectedGeneographBoard();

    if (!board || !snapshot)
    {
        return false;
    }

    try
    {
        const parsed = JSON.parse(snapshot);
        if (parsed?.geneoReviewHistory) return geneoReviewRestoreHistory(parsed);
        geneoReplaceBoardDiagram(board, parsed);

        state.geneoLayerRename = null;

        normalizeGeneographRuntimeData();
        touchGeneographBoard(board);

        return true;
    }
    catch (error)
    {
        console.warn(
            'Unable to restore Geneograph history',
            error
        );

        return false;
    }
}

// Undo and Redo of a move or resize change only where objects are and how lines run. Those
// are written into the current objects, so the scene is updated as after a drag instead of
// the editor being rebuilt from the saved copy (#975). Returns the changed objects, or null
// when the saved copy differs in anything else and has to be restored whole.
function geneoRestoreGeometryInPlace(parsed)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || !parsed || parsed.geneoReviewHistory || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.connections)
        || parsed.nodes.length !== diagram.nodes.length || parsed.connections.length !== diagram.connections.length)
        return null;
    const without = (item, fields) =>
    {
        const copy = { ...item };
        fields.forEach(field => delete copy[field]);
        return JSON.stringify(copy);
    };
    if (without(diagram, ['nodes', 'connections']) !== without(parsed, ['nodes', 'connections'])) return null;
    const geometry = ['x', 'y', 'width', 'height'];
    const restored = [...geometry, 'parentPanelId'];
    const nodes = [];
    const connections = [];
    for (let index = 0; index < diagram.nodes.length; index++)
    {
        const node = diagram.nodes[index];
        const saved = parsed.nodes[index];
        if (without(node, restored) !== without(saved, restored)) return null;
        if (restored.every(field => (node[field] ?? null) === (saved[field] ?? null))) continue;
        nodes.push([node, saved]);
    }
    const reference = value => without(value || {}, ['port']);
    for (let index = 0; index < diagram.connections.length; index++)
    {
        const connection = diagram.connections[index];
        const saved = parsed.connections[index];
        const lineFields = ['route', 'source', 'target'];
        if (without(connection, lineFields) !== without(saved, lineFields)
            || reference(connection.source) !== reference(saved.source) || reference(connection.target) !== reference(saved.target))
            return null;
        if (lineFields.some(field => JSON.stringify(connection[field]) !== JSON.stringify(saved[field])))
            connections.push([connection, saved]);
    }
    const resized = nodes.some(([node, saved]) => node.width !== saved.width || node.height !== saved.height);
    const rejoined = nodes.filter(([node, saved]) => (node.parentPanelId ?? null) !== (saved.parentPanelId ?? null))
        .map(([node]) => node);
    const effective = node => `${geneoNodeEffectiveVisible(node)}:${geneoNodeEffectiveLocked(node)}`;
    const before = rejoined.map(effective);
    nodes.forEach(([node, saved]) => restored.forEach(field => { node[field] = saved[field]; }));
    connections.forEach(([connection, saved]) => Object.assign(connection,
        { route: saved.route, source: saved.source, target: saved.target }));
    return {
        nodes: nodes.map(([node]) => node),
        resized,
        membershipChanged: rejoined.length > 0,
        // A node that joins or leaves a hidden or locked panel changes how it draws: rebuild the editor.
        needsRender: rejoined.some((node, index) => effective(node) !== before[index])
    };
}

function geneoApplyHistoryEntry(snapshot, action)
{
    const board = selectedGeneographBoard();
    const parsed = JSON.parse(snapshot);
    const changed = board && geneoSceneCurrent() ? geneoRestoreGeometryInPlace(parsed) : null;
    if (!changed || changed.needsRender)
    {
        if (geneoRestoreSnapshot(snapshot)) renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
        return;
    }
    touchGeneographBoard(board);
    geneoWithDiagramIndex(() => updateGeneographLiveGeometry(null, changed.nodes, { moved: !changed.resized }));
    geneoGrowCanvasBoundsToContent();
    if (changed.membershipChanged) refreshGeneographSidebarOnly({ listOnly: true });
    refreshGeneographSelection(action, { force: true });
    const undo = main.querySelector('[data-geneo-undo]');
    const redo = main.querySelector('[data-geneo-redo]');
    if (undo) undo.disabled = !geneoHistoryRuntime.undo.length;
    if (redo) redo.disabled = !geneoHistoryRuntime.redo.length;
}

function undoGeneographChange()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return undoGeneographChangeWithDiagnosticsBody();
    return appPerf.geneoAction('undo', () => undoGeneographChangeWithDiagnosticsBody());
}

function undoGeneographChangeWithDiagnosticsBody()
{
    cancelGeneographPencilStroke();
    geneoEnsureHistory();
    const snapshot = geneoHistoryRuntime.undo.at(-1);
    if (!snapshot) return;
    const entry = JSON.parse(snapshot);
    if (entry?.geneoReviewHistory && !geneoReviewHistoryCanRestore(entry))
    { geneoToast('history.reviewUndoBlocked'); return; }
    geneoHistoryRuntime.undo.pop();
    geneoHistoryRuntime.redo.push(geneoHistoryCompanionSnapshot(snapshot));
    geneoApplyHistoryEntry(snapshot, 'undo');
}

function redoGeneographChange()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return redoGeneographChangeWithDiagnosticsBody();
    return appPerf.geneoAction('redo', () => redoGeneographChangeWithDiagnosticsBody());
}

function redoGeneographChangeWithDiagnosticsBody()
{
    cancelGeneographPencilStroke();
    geneoEnsureHistory();
    const snapshot = geneoHistoryRuntime.redo.at(-1);
    if (!snapshot) return;
    const entry = JSON.parse(snapshot);
    if (entry?.geneoReviewHistory && !geneoReviewHistoryCanRestore(entry))
    { geneoToast('history.reviewRedoBlocked'); return; }
    geneoHistoryRuntime.redo.pop();
    geneoHistoryRuntime.undo.push(geneoHistoryCompanionSnapshot(snapshot));
    geneoApplyHistoryEntry(snapshot, 'redo');
}

function geneoSelectedNodeIdSet()
{
    return new Set(Array.isArray(state.selectedGeneoNodeIds) ? state.selectedGeneoNodeIds : []);
}
function geneoSelectedConnectionIdSet()
{
    return new Set(Array.isArray(state.selectedGeneoConnectionIds) ? state.selectedGeneoConnectionIds : []);
}
function selectedGeneographNodes()
{
    const selectedIds = geneoSelectedNodeIdSet();
    return selectedGeneographDiagram()?.nodes.filter(node => selectedIds.has(node.id)) || [];
}
function selectedGeneographConnections()
{
    const selectedIds = geneoSelectedConnectionIdSet();
    return selectedGeneographDiagram()?.connections.filter(connection => selectedIds.has(connection.id)) || [];
}
function selectedGeneographNode()
{
    return getGeneographNode(state.selectedGeneoNodeId);
}
function selectedGeneographConnection()
{
    return getGeneographConnection(state.selectedGeneoConnectionId);
}
function pruneGeneographSelection()
{
    const nodeIds = [...geneoSelectedNodeIdSet()].filter(id => Boolean(getGeneographNode(id)));
    const connectionIds = [...geneoSelectedConnectionIdSet()].filter(id => Boolean(getGeneographConnection(id)));
    state.selectedGeneoNodeIds = nodeIds;
    state.selectedGeneoConnectionIds = connectionIds;
    if (!nodeIds.includes(state.selectedGeneoNodeId)) state.selectedGeneoNodeId = nodeIds.at(-1) || null;
    if (!connectionIds.includes(state.selectedGeneoConnectionId))
    {
        state.selectedGeneoConnectionId = connectionIds.at(-1) || null;
        state.selectedGeneoWaypointIndex = null;
    }
}
function selectGeneographCanvas()
{
    state.selectedGeneoNodeId = null; state.selectedGeneoNodeIds = []; state.selectedGeneoConnectionId = null; state.selectedGeneoConnectionIds = []; state.selectedGeneoWaypointIndex = null;
}
function setGeneographSelection(nodeIds = [], connectionIds = [], primary = {}, indexes = null)
{
    const currentIndexes = indexes?.diagram === selectedGeneographDiagram() ? indexes : null;
    const validIds = [...new Set(Array.isArray(nodeIds) ? nodeIds : [])]
        .filter(id => currentIndexes ? currentIndexes.nodes.has(id) : Boolean(getGeneographNode(id)));
    const validConnectionIds = [...new Set(Array.isArray(connectionIds) ? connectionIds : [])]
        .filter(id => currentIndexes ? currentIndexes.connections.has(id) : Boolean(getGeneographConnection(id)));
    if (geneoImageCropRuntime && (validIds.some(id => id !== geneoImageCropRuntime.nodeId) || validConnectionIds.length))
        geneoFinishImageCrop(true, { render: false, restoreFocus: false });
    state.selectedGeneoNodeIds = validIds;
    state.selectedGeneoConnectionIds = validConnectionIds;
    state.selectedGeneoNodeId = validIds.includes(primary.nodeId) ? primary.nodeId : validIds.at(-1) || null;
    state.selectedGeneoConnectionId = validConnectionIds.includes(primary.connectionId) ? primary.connectionId : validConnectionIds.at(-1) || null;
    state.selectedGeneoWaypointIndex = null;
}
// Takes what a marquee over the whole canvas would, without anything locked.
function selectAllGeneographObjects()
{
    const diagram = selectedGeneographDiagram();
    if (!diagram) return;
    const nodes = diagram.nodes.filter(node => geneoNodeEffectiveVisible(node) && !geneoNodeEffectiveLocked(node));
    const connections = diagram.connections.filter(connection => geneoConnectionEffectiveVisible(connection)
        && ![connection.source, connection.target].some(reference =>
            geneoConnectionReferenceNodes(reference).some(geneoNodeEffectiveLocked)));
    setGeneographSelection(geneoGroupSelectionIds(nodes), connections.map(connection => connection.id));
}
function setGeneographNodeSelection(nodeIds, primaryId = '')
{
    setGeneographSelection(nodeIds, [], { nodeId: primaryId });
}
function selectGeneographNode(nodeId, options = {})
{
    const id = getGeneographNode(nodeId)?.id;
    if (!id)
    {
        selectGeneographCanvas(); return;
    }
    const current = geneoSelectedNodeIdSet();
    if (options.toggle)
    {
        if (current.has(id)) current.delete(id); else current.add(id);
        setGeneographSelection([...current], [...geneoSelectedConnectionIdSet()], { nodeId: current.has(id) ? id : [...current].at(-1) });
    }
    else if (options.add)
    {
        current.add(id); setGeneographSelection([...current], [...geneoSelectedConnectionIdSet()], { nodeId: id });
    }
    else
    {
        setGeneographNodeSelection([id], id);
    }
}
function selectGeneographConnection(connectionId, waypointIndex = null, options = {})
{
    const id = getGeneographConnection(connectionId)?.id;
    if (!id)
    {
        selectGeneographCanvas(); return;
    }
    if (options.toggle || options.add)
    {
        const nodes = [...geneoSelectedNodeIdSet()];
        const connections = geneoSelectedConnectionIdSet();
        if (options.toggle && connections.has(id)) connections.delete(id); else connections.add(id);
        setGeneographSelection(nodes, [...connections], { connectionId: connections.has(id) ? id : [...connections].at(-1) });
    }
    else
    {
        setGeneographSelection([], [id], { connectionId: id });
    }
    state.selectedGeneoWaypointIndex = Number.isInteger(waypointIndex) && state.selectedGeneoConnectionId === id ? waypointIndex : null;
}

function geneoNodeEffectiveVisible(node)
{
    if (!node?.visible) return false;
    if (!node.parentPanelId) return true;
    const parent = getGeneographNode(node.parentPanelId);
    return !parent || geneoNodeEffectiveVisible(parent);
}

function geneoConnectionReferenceNodes(reference)
{
    const diagram = selectedGeneographDiagram();
    if (!diagram || !reference) return [];

    if (reference.connectionId)
    {
        const connection = getGeneographConnection(reference.connectionId);
        return connection ? [...new Set([connection.source, connection.target].flatMap(geneoConnectionReferenceNodes))] : [];
    }

    if (reference.nodeId)
    {
        const node = getGeneographNode(reference.nodeId);
        return node ? [node] : [];
    }

    if (!reference.familyId) return [];

    const family = getGeneographFamily(reference.familyId);
    if (!family) return [];

    return geneoFamilyPartnerNodes(family, diagram);
}

function geneoConnectionReferenceEffectiveVisible(reference)
{
    const nodes = geneoConnectionReferenceNodes(reference);

    return nodes.length > 0
        && nodes.every(geneoNodeEffectiveVisible);
}

function geneoConnectionEffectiveVisible(connection)
{
    return Boolean(
        connection
        && connection.visible !== false
        && geneoConnectionReferenceEffectiveVisible(
            connection.source
        )
        && geneoConnectionReferenceEffectiveVisible(
            connection.target
        )
    );
}

function geneoNodeEffectiveLocked(node)
{
    if (!node) return true;
    if (!node.parentPanelId) return node.locked;
    const parent = getGeneographNode(node.parentPanelId);
    return node.locked || (parent ? geneoNodeEffectiveLocked(parent) : false);
}

function geneoNodeFullyInsidePanel(node, panel)
{
    return Boolean(node && panel && panel.type === 'panel' && node.id !== panel.id
        && node.x >= panel.x
        && node.y >= panel.y
        && node.x + node.width <= panel.x + panel.width
        && node.y + node.height <= panel.y + panel.height);
}

function geneoContainingPanelForNode(node)
{
    return selectedGeneographDiagram().nodes
        .filter(item => item.type === 'panel' && item.id !== node?.id && geneoNodeEffectiveVisible(item))
        .sort((a, b) => b.order - a.order)
        .find(panel => geneoNodeFullyInsidePanel(node, panel)) || null;
}

function reconcileGeneographPanelMembership(panelId)
{
    const diagram = selectedGeneographDiagram();
    const panel = getGeneographNode(panelId);
    if (!diagram || panel?.type !== 'panel') return false;
    let changed = false;
    diagram.nodes.forEach(node =>
    {
        if (node.id === panel.id || node.type === 'panel') return;
        // Hidden objects never join a panel, but a hidden member stays while it is still inside.
        const inside = (node.parentPanelId === panel.id || geneoNodeEffectiveVisible(node))
            && geneoNodeFullyInsidePanel(node, panel);
        if (inside && node.parentPanelId !== panel.id)
        {
            node.parentPanelId = panel.id;
            changed = true;
        }
        else if (!inside && node.parentPanelId === panel.id)
        {
            node.parentPanelId = null;
            changed = true;
        }
    });
    return changed;
}

function geneoDefaultNodeTitle(node)
{
    if (!node) return geneoText('node.canvas');
    if (node.type === 'person') return geneoPersonDisplayName(getGeneographPerson(node.personId));
    if (node.type === 'image') return geneoImageSourceName(node);
    if (node.type === 'panel') return geneoBoardSampleText('nodes', node, 'title', node.title).trim() || geneoText('node.panel');
    if (node.type === 'shape') return geneoShapeDisplayLabel(node.shapeKind);
    if (node.type === 'place') return resolveGeneographPlace(node).displayName;
    if (node.type === 'drawing') return geneoText('node.drawing');
    // Users can provide a custom layer name through the Layer section.
    // Otherwise sticky and text items are named by their first line of text.
    return geneoNodeFirstTextLine(node) || geneoText(node.type === 'sticky' ? 'node.sticky' : 'node.text');
}

function geneoNodeFirstTextLine(node)
{
    const line = String(geneoNodeDisplayText(node) || '').split(/\r?\n/).map(value => value.trim()).find(Boolean) || '';
    return line.length > 80 ? `${line.slice(0, 79).trimEnd()}…` : line;
}

function geneoNodeTitle(node)
{
    const note = geneoMatchingNote(node, 'title');
    if (note) return normalizeGeneographLayerName(noteDisplayTitle(note));
    return (
        normalizeGeneographLayerName(
            node?.name
        )
        || geneoDefaultNodeTitle(node)
    );
}

function geneoNodeIcon(type)
{
    return type === 'person'
        ? icon.profile
        : type === 'image'
            ? icon.image
            : type === 'sticky'
                ? icon.note
                : type === 'text'
                    ? icon.text
                    : type === 'place'
                        ? icon.mapPin
                        : type === 'drawing'
                            ? icon.edit
                            : icon.shape;
}
