let geneoObjectMenuController = null;
let geneoLayerDrag = null;
let geneoLayerRangeAnchor = null;

function geneoCancelLayerDrag()
{
    if (geneoLayerDrag && typeof appPerf !== 'undefined') appPerf.geneoGestureCancelOwner?.(geneoLayerDrag);
    if (geneoLayerDrag?.frame) cancelAnimationFrame(geneoLayerDrag.frame);
    geneoLayerDrag?.controller.abort();
    geneoLayerDrag = null;
    sidebar.querySelectorAll('.layer-dragging, .layer-drop-before, .layer-drop-after').forEach(row => row.classList.remove('layer-dragging', 'layer-drop-before', 'layer-drop-after'));
}

function geneoStartLayerDrag(id)
{
    geneoCancelLayerDrag();
    const node = getGeneographNode(id);
    if (!node || geneoNodeEffectiveLocked(node) || geneoLayerRenameMatches('node', id)) return false;
    if (!geneoSelectedNodeIdSet().has(id)) selectGeneographNode(id);
    const ids = [...geneoSelectedNodeIdSet()].filter(item => ![...geneoSelectedNodeIdSet()].some(parent => parent !== item && geneoNodeInsidePanel(getGeneographNode(item), parent)));
    if (ids.some(item => geneoNodeEffectiveLocked(getGeneographNode(item)))) return false;
    const controller = new AbortController();
    geneoLayerDrag = { ids, sourceId: id, boardId: selectedGeneographBoard()?.id, key: geneoLayerPeerKey(node), controller, frame: null, x: 0, y: 0, targetId: '', before: true };
    syncGeneographLayerListSelection();
    document.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); geneoCancelLayerDrag(); renderGeneographEditorPreserveScroll(); }
    }, { capture: true, signal: controller.signal });
    return true;
}

function geneoLayerGestureCurrent(drag)
{
    return state.activeModule === 'Geneograph' && state.geneoView === 'board' && geneoLayerDrag === drag;
}

function geneoUpdateLayerDrop(x, y)
{
    const drag = geneoLayerDrag;
    if (!drag || typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) return geneoUpdateLayerDropBody(x, y);
    return appPerf.geneoGestureRun('layerDrag', drag, () => geneoLayerGestureCurrent(drag), () => geneoUpdateLayerDropBody(x, y));
}

function geneoUpdateLayerDropBody(x, y)
{
    const drag = geneoLayerDrag;
    if (!drag) return false;
    const previousId = drag.targetId, previousBefore = drag.before;
    drag.x = x; drag.y = y; drag.targetId = '';
    sidebar.querySelectorAll('.layer-drop-before, .layer-drop-after').forEach(row => row.classList.remove('layer-drop-before', 'layer-drop-after'));
    const list = sidebar.querySelector('.geneo-layer-list');
    if (!list) return false;
    const area = list.getBoundingClientRect();
    const viewport = sidebar.getBoundingClientRect();
    if (x < area.left || x > area.right || y < Math.max(area.top, viewport.top) - 8 || y > Math.min(area.bottom, viewport.bottom) + 8) return false;
    const target = geneoLayerDropTarget(y - area.top, drag);
    if (!target) return false;
    const distance = y - area.top - target.middle;
    drag.targetId = target.id;
    drag.before = target.onLine ? false : previousId === target.id && Math.abs(distance) < 4 ? previousBefore : distance < 0;
    geneoLayerList.rows.get(drag.before ? target.index : target.end)?.querySelector('.geneo-layer-row')
        .classList.add(drag.before ? 'layer-drop-before' : 'layer-drop-after');
    return true;
}

function geneoLayerAutoScroll()
{
    const drag = geneoLayerDrag;
    if (!drag) return;
    if (state.activeModule !== 'Geneograph' || selectedGeneographBoard()?.id !== drag.boardId || !sidebar.querySelector('.geneo-sidebar'))
    { geneoCancelLayerDrag(); return; }
    const rect = sidebar.getBoundingClientRect();
    if (drag.y > rect.top && drag.y < rect.bottom)
    {
        const delta = drag.y < rect.top + 36 ? -10 : drag.y > rect.bottom - 36 ? 10 : 0;
        if (delta) { sidebar.scrollTop += delta; geneoUpdateLayerDrop(drag.x, drag.y); }
    }
    drag.frame = requestAnimationFrame(geneoLayerAutoScroll);
}

function geneoFinishLayerDrop()
{
    const drag = geneoLayerDrag;
    if (!drag || typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) return geneoFinishLayerDropBody();
    return appPerf.geneoGestureRun('layerDrag', drag, () => geneoLayerGestureCurrent(drag), geneoFinishLayerDropBody, { ending: true });
}

function geneoFinishLayerDropBody()
{
    const drag = geneoLayerDrag;
    if (!drag) return;
    const { ids, targetId, before } = drag;
    geneoCancelLayerDrag();
    if (!targetId || !geneoApplyLayerOrder('drop', ids, targetId, before)) renderGeneographEditorPreserveScroll();
}

function bindGeneoLayerRow(row)
{
    const id = row.dataset.geneoLayer;
    row.addEventListener('contextmenu', event =>
    {
        if (event.target.closest('input')) return;
        event.preventDefault(); event.stopPropagation();
        if (geneoLayerDrag) return;
        openGeneographObjectContextMenu(id, event.clientX, event.clientY, 'sidebar');
    });
    row.addEventListener('keydown', event =>
    {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        event.preventDefault(); event.stopPropagation();
        const rect = row.getBoundingClientRect();
        openGeneographObjectContextMenu(id, rect.left + 20, rect.bottom, 'sidebar');
    });
    row.addEventListener('dragstart', event =>
    {
        if (!geneoStartLayerDrag(id)) { event.preventDefault(); return; }
        event.dataTransfer.setData('text/geneo-node', id);
        event.dataTransfer.effectAllowed = 'move';
        geneoLayerDrag.frame = requestAnimationFrame(geneoLayerAutoScroll);
    });
    row.addEventListener('dragend', () => { if (geneoLayerDrag) { geneoCancelLayerDrag(); renderGeneographEditorPreserveScroll(); } });
    let holdTimer = null;
    let touchStart = null;
    let dragged = false;
    const cancelHold = () => { clearTimeout(holdTimer); holdTimer = null; };
    row.addEventListener('pointerdown', event =>
    {
        if (event.pointerType === 'mouse' || event.target.closest('button,input') || row.draggable === false) return;
        dragged = false;
        touchStart = { x: event.clientX, y: event.clientY };
        cancelHold();
        holdTimer = setTimeout(() =>
        {
            if (!row.isConnected || !geneoStartLayerDrag(id)) return;
            dragged = true;
            row.setPointerCapture(event.pointerId);
            geneoLayerDrag.x = event.clientX; geneoLayerDrag.y = event.clientY;
            geneoLayerDrag.frame = requestAnimationFrame(geneoLayerAutoScroll);
        }, 300);
    });
    row.addEventListener('pointermove', event =>
    {
        if (event.pointerType === 'mouse') return;
        if (!dragged && touchStart && Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) > 8) cancelHold();
        if (dragged && geneoLayerDrag)
        { event.preventDefault(); geneoUpdateLayerDrop(event.clientX, event.clientY); }
    });
    row.addEventListener('touchmove', event => { if (dragged && geneoLayerDrag) event.preventDefault(); }, { passive: false });
    row.addEventListener('pointerup', event =>
    {
        cancelHold(); touchStart = null;
        if (event.pointerType !== 'mouse' && dragged) geneoFinishLayerDrop();
    });
    row.addEventListener('pointercancel', event =>
    {
        if (event.pointerType === 'mouse') return;
        cancelHold(); touchStart = null;
        if (geneoLayerDrag) { geneoCancelLayerDrag(); renderGeneographEditorPreserveScroll(); }
    });
    row.addEventListener('click', event => { if (dragged) { event.preventDefault(); event.stopImmediatePropagation(); dragged = false; } }, true);
}

function geneoLayerPeerKey(node)
{
    return `${node.parentPanelId || 'root'}:${node.type === 'panel' ? 'panel' : 'object'}`;
}

function geneoLayerOrderPlan(action, ids = [...geneoSelectedNodeIdSet()], targetId = '', before = true)
{
    const diagram = selectedGeneographDiagram();
    const selected = diagram.nodes.filter(node => ids.includes(node.id)
        && !ids.some(id => id !== node.id && geneoNodeInsidePanel(node, id)));
    if (!selected.length || selected.some(geneoNodeEffectiveLocked)) return [];
    const groups = [...new Set(selected.map(geneoLayerPeerKey))];
    const plans = [];
    groups.forEach(key =>
    {
        const peers = diagram.nodes.filter(node => geneoLayerPeerKey(node) === key).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        const original = peers.map(node => node.id);
        let next = [...original];
        const moving = new Set(selected.filter(node => geneoLayerPeerKey(node) === key).map(node => node.id));
        if (action === 'drop')
        {
            if (!original.includes(targetId) || moving.has(targetId)) return;
            const block = next.filter(id => moving.has(id));
            next = next.filter(id => !moving.has(id));
            const index = next.indexOf(targetId) + (before ? 1 : 0);
            next.splice(index, 0, ...block);
        }
        else if (action === 'front') next = [...next.filter(id => !moving.has(id)), ...next.filter(id => moving.has(id))];
        else if (action === 'back') next = [...next.filter(id => moving.has(id)), ...next.filter(id => !moving.has(id))];
        else if (action === 'forward')
        {
            for (let index = next.length - 2; index >= 0; index--)
                if (moving.has(next[index]) && !moving.has(next[index + 1])) [next[index], next[index + 1]] = [next[index + 1], next[index]];
        }
        else if (action === 'backward')
        {
            for (let index = 1; index < next.length; index++)
                if (moving.has(next[index]) && !moving.has(next[index - 1])) [next[index], next[index - 1]] = [next[index - 1], next[index]];
        }
        if (next.some((id, index) => id !== original[index])) plans.push({ original, next });
    });
    return plans;
}

function geneoApplyLayerOrder(action, ids, targetId, before)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return geneoApplyLayerOrderWithDiagnosticsBody(action, ids, targetId, before);
    return appPerf.geneoAction('layerOrder', () => geneoApplyLayerOrderWithDiagnosticsBody(action, ids, targetId, before));
}

function geneoApplyLayerOrderWithDiagnosticsBody(action, ids, targetId, before)
{
    const plans = geneoLayerOrderPlan(action, ids, targetId, before);
    if (!plans.length) return false;
    geneoPushHistory();
    const ordered = selectedGeneographDiagram().nodes.slice().sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    ordered.forEach((node, index) => node.order = index + 1);
    plans.forEach(plan =>
    {
        const slots = plan.original.map(id => getGeneographNode(id).order).sort((a, b) => a - b);
        plan.next.forEach((id, index) => getGeneographNode(id).order = slots[index]);
    });
    touchGeneographBoard();
    renderGeneographEditorPreserveScroll();
    return true;
}

function closeGeneographObjectContextMenu()
{
    geneoObjectMenuController?.abort();
    geneoObjectMenuController = null;
    document.querySelector('.geneo-object-context-menu')?.remove();
}

function bindGeneoConnectionContextMenu(element, surface = 'canvas')
{
    const connectionIds = () => element.dataset.geneoFamilyBus
        ? element.dataset.geneoFamilyBus.split(',').filter(Boolean)
        : [surface === 'sidebar' ? element.dataset.geneoLayerConnection
            : surface === 'inspector' ? element.dataset.geneoInspectorConnection
                : element.dataset.geneoConnection].filter(Boolean);
    const open = (x, y) =>
    {
        const ids = connectionIds();
        if (!ids.length || geneoLayerDrag) return;
        openGeneographObjectContextMenu(ids[0], x, y, surface, ids);
    };
    element.addEventListener('contextmenu', event =>
    {
        if (event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
        event.preventDefault();
        event.stopPropagation();
        open(event.clientX, event.clientY);
    });
    element.addEventListener('keydown', event =>
    {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        if (event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = element.getBoundingClientRect();
        open(rect.left + 20, rect.bottom);
    });
}

// The menu acts on the whole selection when its target is part of it; any other
// target is selected alone first.
function openGeneographObjectContextMenu(targetId, clientX, clientY, surface = 'canvas', connectionIds = null)
{
    const targets = Array.isArray(connectionIds)
        ? [...new Set(connectionIds)].filter(id => Boolean(getGeneographConnection(id)))
        : null;
    const isConnection = Boolean(targets?.length);
    if (!isConnection && !getGeneographNode(targetId)) return;
    closeGeneographObjectContextMenu();
    closeMenu();
    const primary = isConnection ? { connectionId: targetId } : { nodeId: targetId };
    const selectedNodeIds = geneoSelectedNodeIdSet();
    const selectedConnectionIds = geneoSelectedConnectionIdSet();
    const alreadySelected = isConnection
        ? targets.every(id => selectedConnectionIds.has(id)) : selectedNodeIds.has(targetId);
    if (alreadySelected) setGeneographSelection([...selectedNodeIds], [...selectedConnectionIds], primary);
    else setGeneographSelection(isConnection ? [] : [targetId], targets || [], primary);
    refreshGeneographSelection(surface === 'sidebar' ? 'layerSelection'
        : isConnection ? 'connectionSelection' : 'canvasSelection');
    const findAnchor = () => isConnection
        ? (surface === 'sidebar'
            ? geneoLayerRow('connection', targetId)
            : surface === 'inspector' ? main.querySelector(`[data-geneo-inspector-connection="${CSS.escape(targetId)}"]`)
                : main.querySelector(targets.length > 1
                ? `[data-geneo-family-bus="${CSS.escape(targets.join(','))}"]`
                : `[data-geneo-connection="${CSS.escape(targetId)}"]`))
        : (surface === 'sidebar'
            ? geneoLayerRow('node', targetId)
            : main.querySelector(`.geneo-node[data-geneo-node="${CSS.escape(targetId)}"]`));
    const nodes = geneoObjectGroupNodes();
    const connections = selectedGeneographConnections();
    const connectionsOnly = !nodes.length;
    const node = nodes.length === 1 && !connections.length ? nodes[0] : null;
    const visible = nodes.some(item => item.visible) || connections.some(item => item.visible !== false);
    const locked = nodes.every(item => item.locked);
    const groups = connectionsOnly ? [
        { label: 'visibility', actions: [[visible ? 'hide' : 'show', visible ? 'hide' : 'show', visible ? icon.eyeOff : icon.eye]] },
        { label: '', actions: [['delete', connections.length > 1 ? 'deleteConnections' : 'deleteConnection', icon.trash]] }
    ] : [
        ...(node?.type === 'image' && !geneoImageCropBlocker(node) ? [{ label: '', actions: [['crop', 'cropImage', icon.crop]] }] : []),
        ...(node?.type === 'place' ? [{ label: '', actions: [['edit-place', 'editPlace', icon.edit],
            ...(resolveGeneographPlace(node).differences.length ? [['sync-place', 'syncPlace', icon.swap]] : [])] }] : []),
        ...(node && geneoLinkedNote(node) ? [{ label: '', actions: [
            ...(geneoNoteDifferences(node, geneoLinkedNote(node)).length ? [['sync-note', 'syncNote', icon.swap]] : []),
            ['open-note', 'openInNotes', icon.openlink], ['note-board-only', 'makeBoardOnly', icon.unlink]] }] : []),
        ...(node && geneoStickyCanSaveAsNote(node) ? [{ label: '', actions: [['save-note', 'saveAsNote', icon.note]] }] : []),
        { label: 'layerOrder', actions: [['forward', 'forward', icon.chevron], ['front', 'front', icon.chevronDouble], ['backward', 'backward', icon.chevron], ['back', 'back', icon.chevronDouble]] },
        { label: 'edit', actions: [['duplicate', 'duplicate', icon.copy], ['copy', 'copy', icon.copy], ['cut', 'cut', icon.cut], ...(geneoObjectClipboard?.boardId === selectedGeneographBoard()?.id ? [['paste', 'paste', icon.paste]] : [])] },
        { label: 'visibility', actions: [[visible ? 'hide' : 'show', visible ? 'hide' : 'show', visible ? icon.eyeOff : icon.eye], [locked ? 'unlock' : 'lock', locked ? 'unlock' : 'lock', locked ? icon.unlock : icon.lock]] },
        { label: '', actions: [['delete', 'delete', icon.trash]] }
    ];
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover geneo-object-context-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', geneoText(connectionsOnly ? 'objectMenu.connectionActions' : 'objectMenu.objectActions'));
    menu.style.visibility = 'hidden';
    menu.innerHTML = renderActionMenuGroups(groups.map(group => ({
        label: group.label ? geneoText('objectMenu.groups.' + group.label) : '',
        items: group.actions.map(([action, label, glyph]) => ({
            action,
            text: geneoText('objectMenu.actions.' + label),
            icon: glyph,
            danger: action === 'delete',
            disabled: ['forward', 'front', 'backward', 'back'].includes(action) && !geneoLayerOrderPlan(action).length
        }))
    })), 'data-geneo-object-action');
    // The menu key also raises a native context menu on key release.
    menu.addEventListener('contextmenu', event => event.preventDefault());
    document.body.appendChild(menu);
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(12, Math.min(clientX, window.innerWidth - bounds.width - 12))}px`;
    menu.style.top = `${Math.max(12, Math.min(clientY, window.innerHeight - bounds.height - 12))}px`;
    menu.style.visibility = 'visible';
    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-geneo-object-action]')?.dataset.geneoObjectAction;
        if (!action || event.target.closest('button')?.disabled) return;
        closeGeneographObjectContextMenu();
        if (['forward', 'front', 'backward', 'back'].includes(action)) geneoApplyLayerOrder(action);
        else if (action === 'crop') geneoBeginImageCrop(node);
        else if (action === 'edit-place') return openGeneographPlaceDetailsModal(node.id);
        else if (action === 'sync-place' || action === 'sync-note') return openGeneographTreeImport({ nodeId: node.id });
        else if (action === 'open-note') return openGeneographStickyNote(node.id);
        else if (action === 'note-board-only') return confirmGeneographStickyBoardOnly(node.id);
        else if (action === 'save-note') return openGeneographSaveAsNoteModal(node.id);
        else if (action === 'hide' || action === 'show') geneoSetSelectedObjectsProperty('visible', action === 'show');
        else if (action === 'lock' || action === 'unlock') geneoSetSelectedObjectsProperty('locked', action === 'lock');
        else if (action === 'duplicate') duplicateGeneographSelection();
        else if (action === 'copy') copyGeneographSelection();
        else if (action === 'cut') cutGeneographSelection();
        else if (action === 'paste') pasteGeneographObjects();
        else if (action === 'delete') deleteGeneographSelection();
        requestAnimationFrame(() =>
        {
            (findAnchor() || sidebar.querySelector('[data-geneo-layer-connection], [data-geneo-layer], button'))
                ?.focus({ preventScroll: true });
        });
    });
    menu.addEventListener('keydown', event =>
    {
        const items = [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopPropagation(); closeGeneographObjectContextMenu(); findAnchor()?.focus({ preventScroll: true });
        }
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
        {
            event.preventDefault(); event.stopPropagation();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
        }
        else if (event.key === 'Tab')
        {
            setTimeout(() => {
                if (menu.isConnected && !menu.contains(document.activeElement)) closeGeneographObjectContextMenu();
            }, 0);
        }
    });
    geneoObjectMenuController = new AbortController();
    const signal = geneoObjectMenuController.signal;
    document.addEventListener('pointerdown', event =>
    {
        if (!menu.contains(event.target)) closeGeneographObjectContextMenu();
    }, { signal });
    window.addEventListener('resize', closeGeneographObjectContextMenu, { signal });
    menu.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
}

// Keyboard entry for a selection whose card or line does not hold focus.
function openGeneographSelectionContextMenu()
{
    const wrap = main.querySelector('[data-geneo-canvas-wrap]');
    const stage = main.querySelector('[data-geneo-stage]');
    const node = selectedGeneographNode();
    const connection = node ? null : selectedGeneographConnection();
    if (!wrap || !stage || (!node && !connection)) return false;
    const points = connection ? geneoConnectionPoints(connection) : [];
    const point = node ? { x: node.x, y: node.y } : points[Math.floor(points.length / 2)] || { x: 0, y: 0 };
    const view = wrap.getBoundingClientRect();
    const origin = stage.getBoundingClientRect();
    const bounds = geneoCanvasRuntime.bounds || { left: 0, top: 0 };
    const zoom = state.geneoZoom / 100;
    const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
    openGeneographObjectContextMenu((node || connection).id,
        clamp(origin.left + (point.x - bounds.left) * zoom + 12, view.left + 12, view.right - 12),
        clamp(origin.top + (point.y - bounds.top) * zoom + 12, view.top + 12, view.bottom - 12),
        'canvas', connection ? [connection.id] : null);
    return true;
}

function deleteGeneographSelection()
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return deleteGeneographSelectionWithDiagnosticsBody();
    return appPerf.geneoAction('delete', () => deleteGeneographSelectionWithDiagnosticsBody());
}

function deleteGeneographSelectionWithDiagnosticsBody()
{
    const diagram = selectedGeneographDiagram();
    const connections = selectedGeneographConnections();
    const selectedNodes = selectedGeneographNodes();
    const nodes = selectedNodes.filter(node => !geneoNodeEffectiveLocked(node));
    if (!connections.length && !nodes.length)
    {
        if (selectedNodes.length) geneoToast('objectMenu.unlockToRemove');
        return;
    }
    geneoPushHistory();
    connections.map(connection => connection.id).forEach(connectionId =>
    {
        if (getGeneographConnection(connectionId)) removeGeneographRelationship(connectionId);
    });
    const deletedIds = new Set(nodes.map(node => node.id));
    const siblingFamilyIds = new Set(diagram.connections.filter(item => item.kind === 'family-sibling' && (deletedIds.has(item.source.nodeId) || deletedIds.has(item.target.nodeId))).map(item => item.familyId).filter(Boolean));
    diagram.nodes.forEach(node =>
    {
        if (node.parentPanelId && deletedIds.has(node.parentPanelId) && !deletedIds.has(node.id)) node.parentPanelId = null;
    });
    const childLines = diagram.connections.filter(item => item.kind === 'family-child'
        && (deletedIds.has(item.source.nodeId) || deletedIds.has(item.target.nodeId)))
        .map(item => [item.familyId, geneoPersonIdForNode(item.target.nodeId)]);
    diagram.connections = diagram.connections.filter(item => !deletedIds.has(item.source.nodeId) && !deletedIds.has(item.target.nodeId));
    diagram.nodes = diagram.nodes.filter(item => !deletedIds.has(item.id));
    // The canvas families follow what is left on it, so a deleted parent no longer counts as one.
    geneoDetachPeopleWithoutCards(diagram, nodes.filter(node => node.type === 'person').map(node => node.personId));
    childLines.forEach(([familyId, childId]) => geneoDetachUnlinkedChild(diagram, familyId, childId));
    pruneGeneographBoardAssets(diagram);
    siblingFamilyIds.forEach(rebuildGeneographSiblingFamily);
    const attachedCount = geneoRemoveUnattachedLines(diagram);
    if (attachedCount) geneoToast('connect.attachedDeleted', { count: attachedCount });
    selectGeneographCanvas(); touchGeneographBoard(); renderGeneographEditorPreserveScroll();
}

function geneoNodeHasSelectedAncestor(node, selectedIds)
{
    let parentId = node?.parentPanelId;
    while (parentId)
    {
        if (selectedIds.has(parentId)) return true;
        parentId = getGeneographNode(parentId)?.parentPanelId || null;
    }
    return false;
}

function geneoGroupMoveSnapshot(nodes)
{
    const selectedIds = new Set(nodes.map(node => node.id));
    const roots = nodes.filter(node => !geneoNodeHasSelectedAncestor(node, selectedIds));
    const movingIds = new Set();
    const addNodeAndDescendants = node =>
    {
        if (!node || movingIds.has(node.id)) return;
        movingIds.add(node.id);
        if (node.type === 'panel') selectedGeneographDiagram().nodes.filter(child => child.parentPanelId === node.id).forEach(addNodeAndDescendants);
    };
    roots.forEach(addNodeAndDescendants);
    return selectedGeneographDiagram().nodes.filter(node => movingIds.has(node.id) && !geneoNodeEffectiveLocked(node)).map(node => ({ id: node.id, x: node.x, y: node.y }));
}

function geneoReferenceMovesWithNodes(reference, movingNodeIds)
{
    if (reference?.nodeId) return movingNodeIds.has(reference.nodeId);
    if (reference?.connectionId)
    {
        const host = getGeneographConnection(reference.connectionId);
        return geneoReferenceMovesWithNodes(host?.source, movingNodeIds) && geneoReferenceMovesWithNodes(host?.target, movingNodeIds);
    }
    if (!reference?.familyId) return false;
    const family = getGeneographFamily(reference.familyId);
    const partnerNodeIds = geneoFamilyPartnerNodes(family, selectedGeneographDiagram()).map(node => node.id);
    return partnerNodeIds.length > 0 && partnerNodeIds.every(nodeId => movingNodeIds.has(nodeId));
}

function geneoConnectionMoveSnapshot(nodes, connections = selectedGeneographConnections())
{
    const movingNodeIds = new Set(nodes.map(node => node.id));
    const selectedConnectionIds = new Set(connections.map(connection => connection.id));
    let routes;
    return selectedGeneographDiagram().connections.flatMap(connection =>
    {
        const selected = selectedConnectionIds.has(connection.id);
        const followsNodes = connection.route?.mode === 'manual'
          && geneoReferenceMovesWithNodes(connection.source, movingNodeIds)
          && geneoReferenceMovesWithNodes(connection.target, movingNodeIds);
        if (!selected && !followsNodes) return [];
        const manual = connection.route?.mode === 'manual';
        if (!manual && (geneoUsesFamilyRoute(connection) || connection.source.connectionId || connection.target.connectionId))
            routes ??= geneoFamilyChildBusGroups();
        const waypoints = manual
            ? (connection.route.waypoints || []).map(point => ({ ...point }))
            : geneoConnectionPoints(connection, routes).slice(1, -1).map(point => ({ ...point }));
        if (!waypoints.length) return [];
        return [{ id: connection.id, waypoints, ends: geneoConnectionEnds(connection), materialize: !manual }];
    });
}

// Runs with the shared id lookups, so a large selection is not searched once per object.
function applyGeneographSelectionTranslation(pointerState, dx, dy)
{
    geneoWithDiagramIndex(() => geneoTranslateSelection(pointerState, dx, dy));
}

function geneoTranslateSelection(pointerState, dx, dy)
{
    pointerState.nodes.forEach(item =>
    {
        const node = getGeneographNode(item.id);
        if (node)
        {
            node.x = geneoNumber(item.x + dx, node.x, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
            node.y = geneoNumber(item.y + dy, node.y, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
        }
    });
    pointerState.connections.forEach(item =>
    {
        const connection = getGeneographConnection(item.id);
        if (!connection) return;
        Object.assign(connection, item.ends);
        connection.route = {
            mode: 'manual',
            waypoints: item.waypoints.map(point =>
            {
                const translated = {
                    x: geneoNumber(point.x + dx, point.x, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT),
                    y: geneoNumber(point.y + dy, point.y, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT)
                };
                return pointerState.nodes.length || !selectedGeneographDiagram().canvas.snapToGrid
                    ? translated : snapGeneographPoint(translated);
            })
        };
    });
}

// Tells the renderer how far a group drag has moved its objects, so lines that only shift
// with them are moved as drawn rather than redrawn (#975). The lines as they were when the
// drag began are kept for that; the object stays the same for the whole drag.
function geneoTrackSceneTranslation(pointerState, dx, dy)
{
    const scene = geneoSceneCurrent();
    if (!scene) return;
    if (!pointerState.sceneTranslation || scene.edgeTranslation !== pointerState.sceneTranslation)
    {
        pointerState.sceneTranslation = {
            base: new Map((geneoCanvasRuntime.sceneConnectionEntries || []).map(entry => [entry.key, entry.stroke])),
            nodeIds: new Set(pointerState.nodes.map(item => item.id)),
            dx: 0,
            dy: 0
        };
        scene.edgeTranslation = pointerState.sceneTranslation;
    }
    pointerState.sceneTranslation.dx = dx;
    pointerState.sceneTranslation.dy = dy;
}

function geneoEndSceneTranslation()
{
    const scene = geneoCanvasRuntime.sceneVisibility;
    if (!scene?.edgeTranslation) return;
    scene.edgeTranslation = null;
    scene.frame?.request();
}

function geneoClearAlignmentGuides()
{
    main.querySelectorAll('[data-geneo-align-x], [data-geneo-align-y]').forEach(guide => { guide.hidden = true; });
}

function geneoShowAlignmentGuides(guides)
{
    const bounds = geneoCanvasRuntime.bounds || { left: 0, top: 0 };
    const vertical = main.querySelector('[data-geneo-align-x]');
    const horizontal = main.querySelector('[data-geneo-align-y]');
    if (vertical)
    {
        vertical.hidden = !guides.x;
        if (guides.x)
        {
            vertical.style.left = `${guides.x.position - bounds.left}px`;
            vertical.style.top = `${guides.x.start - bounds.top}px`;
            vertical.style.height = `${guides.x.end - guides.x.start}px`;
            vertical.style.width = `${2 / (state.geneoZoom / 100)}px`;
        }
    }
    if (horizontal)
    {
        horizontal.hidden = !guides.y;
        if (guides.y)
        {
            horizontal.style.left = `${guides.y.start - bounds.left}px`;
            horizontal.style.top = `${guides.y.position - bounds.top}px`;
            horizontal.style.width = `${guides.y.end - guides.y.start}px`;
            horizontal.style.height = `${2 / (state.geneoZoom / 100)}px`;
        }
    }
}

function geneoMoveAlignmentContext(pointerState)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoMeasure) return geneoMoveAlignmentContextWithDiagnosticsBody(pointerState);
    return appPerf.geneoMeasure('alignment', () => geneoMoveAlignmentContextWithDiagnosticsBody(pointerState));
}

function geneoMoveAlignmentContextWithDiagnosticsBody(pointerState)
{
    if (pointerState.alignmentContext) return pointerState.alignmentContext;
    const diagram = selectedGeneographDiagram();
    const nodeById = new Map(diagram.nodes.map(node => [node.id, node]));
    const movingIds = new Set(pointerState.nodes.map(item => item.id));
    const movingNodes = [];
    const movingPanelIds = new Set();
    const ancestorPanelIds = new Set();
    for (const item of pointerState.nodes)
    {
        const node = nodeById.get(item.id);
        if (!node) continue;
        movingNodes.push({ id: item.id, type: node.type, x: item.x, y: item.y, width: node.width, height: node.height });
        if (node.type === 'panel') movingPanelIds.add(node.id);
        let parentId = node.parentPanelId;
        while (parentId && !ancestorPanelIds.has(parentId))
        {
            ancestorPanelIds.add(parentId);
            parentId = nodeById.get(parentId)?.parentPanelId;
        }
    }
    if (!movingNodes.length) return null;
    const insideMovingPanel = target =>
    {
        if (!movingPanelIds.size) return false;
        let parentId = target.parentPanelId;
        while (parentId)
        {
            if (movingPanelIds.has(parentId)) return true;
            parentId = nodeById.get(parentId)?.parentPanelId;
        }
        return false;
    };
    const targets = diagram.nodes.filter(target =>
        geneoNodeEffectiveVisible(target)
        && target.type !== 'drawing'
        && !movingIds.has(target.id)
        && !ancestorPanelIds.has(target.id)
        && !insideMovingPanel(target)
    ).map(target => ({ id: target.id, type: target.type, x: target.x, y: target.y, width: target.width, height: target.height }));
    pointerState.alignmentContext = { movingNodes, targets, matches: null };
    return pointerState.alignmentContext;
}

function geneoPointerToCanvas(event)
{
    const stage = main.querySelector('[data-geneo-stage]');
    const rect = stage?.getBoundingClientRect();
    const bounds = geneoCanvasRuntime.bounds || { left: 0, top: 0 };
    const zoom = state.geneoZoom / 100;
    return {
        x: bounds.left + (event.clientX - (rect?.left || 0)) / zoom,
        y: bounds.top + (event.clientY - (rect?.top || 0)) / zoom
    };
}

function cancelGeneographConnectionDraft()
{
    state.geneoConnectionDraft = null;
    clearGeneographConnectionClick();
    geneoCanvasRuntime.connectionPreviewPoint = null;
    geneoCanvasRuntime.connectionHoverTarget = null;
    if (geneoCanvasRuntime.connectionPreviewFrame) cancelAnimationFrame(geneoCanvasRuntime.connectionPreviewFrame);
    geneoCanvasRuntime.connectionPreviewFrame = null;
    main.querySelector('[data-geneo-connection-tip]')?.remove();
    // Cancelling does not always redraw the connector layer, so the unfinished line goes here.
    main.querySelector('[data-geneo-connection-preview]')?.remove();
    main.querySelector('[data-geneo-connection-preview-arrow]')?.remove();
}

function exitGeneographConnectionTool()
{
    cancelGeneographConnectionDraft();
    selectGeneographCanvas();
    geneoConnectionToolRuntime.panelOpen = false;
    state.geneoTool = 'pan';
    // A clicked point keeps focus, which would leave the points of its card visible.
    const focused = document.activeElement;
    if (focused?.matches?.('[data-geneo-port-node], [data-geneo-family-junction]') && !focused.matches(':focus-visible')) focused.blur();
    refreshGeneographSelection('canvasSelection');
    refreshGeneographToolChrome({ action: null });
}

// Shows a started or refused line. Nothing on the canvas changed, so nothing on it is redrawn (#930).
function refreshGeneographConnectionDraft()
{
    const svg = geneoSceneCurrent()?.svg;
    if (!svg || state.geneoInlineEditNodeId || geneoImageCropRuntime)
    {
        renderGeneographEditorPreserveScroll();
        return;
    }
    if (!svg.querySelector('[data-geneo-connection-preview]'))
        svg.querySelector('[data-geneo-pencil-preview]').insertAdjacentHTML('beforebegin', renderGeneographConnectionPreview());
    refreshGeneographToolChrome({ action: null });
}

function geneoConnectionCandidateExists(source, target, kind = null)
{
    return selectedGeneographDiagram()?.connections.some(connection =>
        (!kind || connection.kind === kind) && (
        geneoConnectionReferencesMatch(connection.source, source) && geneoConnectionReferencesMatch(connection.target, target)
        || geneoConnectionReferencesMatch(connection.source, target) && geneoConnectionReferencesMatch(connection.target, source)));
}

function geneoConnectionReferencesMatch(source, target)
{
    return source?.nodeId === target?.nodeId
        && source?.familyId === target?.familyId
        && source?.connectionId === target?.connectionId
        && source?.at === target?.at
        && source?.port === target?.port;
}

let geneoConnectionTargetCache = { key: null, diagram: null, kinds: new Map(), lookup: null };

// What decides the available connection points, or null when the Connect tool is off.
function geneoConnectionTargetsKey()
{
    if (state.geneoTool !== 'connect') return null;
    const source = state.geneoConnectionDraft;
    const board = selectedGeneographBoard();
    return [board?.id, board?.modifiedAt, geneoConnectionToolRuntime.purpose,
        source?.nodeId, source?.familyId, source?.connectionId, source?.at, source?.port].join('|');
}

// What a connection from the current start makes at this point: 'family', 'visual',
// or 'none' when it cannot end here. Before a start is chosen every point is 'open'.
function geneoConnectionTargetKind(reference)
{
    const source = state.geneoConnectionDraft;
    if (!source) return 'open';
    if (geneoConnectionReferencesMatch(source, reference)) return 'source';
    const key = geneoConnectionTargetsKey();
    const diagram = selectedGeneographDiagram();
    if (geneoConnectionTargetCache.key !== key || geneoConnectionTargetCache.diagram !== diagram)
        geneoConnectionTargetCache = { key, diagram, kinds: new Map(), lookup: geneoIndexedConnectionLookup(diagram) };
    const { kinds, lookup } = geneoConnectionTargetCache;
    const point = [reference.nodeId, reference.familyId, reference.connectionId, reference.port].join('|');
    // A line can be joined anywhere along its length, so only fixed points are remembered.
    if (!reference.connectionId && kinds.has(point)) return kinds.get(point);
    const result = canCreateGeneographConnection(source, reference, geneoConnectionToolRuntime.purpose, lookup);
    const kind = !result.valid || geneoConnectionCandidateExists(result.source || source, result.target || reference, result.kind)
        ? 'none' : result.kind === 'visual' ? 'visual' : 'family';
    if (!reference.connectionId) kinds.set(point, kind);
    return kind;
}

function geneoConnectionTipText(source, target)
{
    if (geneoConnectionReferencesMatch(source, target)) return null;
    if (!source.familyId && !target.familyId && !geneoPersonIdForNode(source.nodeId) && !geneoPersonIdForNode(target.nodeId))
        return null;
    const result = canCreateGeneographConnection(source, target, geneoConnectionToolRuntime.purpose);
    if (result.valid && geneoConnectionCandidateExists(result.source || source, result.target || target, result.kind)) return { text: geneoText('connect.exists'), invalid: true };
    if (result.valid && result.kind === 'visual') return geneoConnectionToolRuntime.purpose === 'visual'
        ? { text: geneoText('itemFilter.types.visual'), invalid: false } : null;
    if (!result.valid) return { text: result.reason, invalid: true };
    if (result.kind === 'visual') return null;
    const personName = personId => geneoPersonDisplayName(getGeneographPerson(personId) || {});
    if (result.kind === 'family-partner') return { text: geneoText('connect.tips.partners'), invalid: false };
    if (result.kind === 'family-sibling') return { text: geneoText('connect.tips.siblings'), invalid: false };
    if (result.familyId)
        return { text: geneoText('connect.tips.addChild', { child: personName(result.childPersonId) }), invalid: false };
    return { text: geneoText('connect.tips.parentOf', { parent: personName(result.parentPersonId), child: personName(result.childPersonId) }), invalid: false };
}

function updateGeneographConnectionTip()
{
    const target = geneoCanvasRuntime.connectionHoverTarget;
    const viewport = main.querySelector('[data-geneo-canvas-viewport]');
    let tip = viewport?.querySelector('[data-geneo-connection-tip]');
    if (geneoEffectiveCanvasTool() !== 'connect' || !state.geneoConnectionDraft || !target?.element?.isConnected || !viewport)
    {
        tip?.remove();
        return;
    }
    const message = geneoConnectionTipText(state.geneoConnectionDraft, target.reference);
    if (!message)
    {
        tip?.remove();
        return;
    }
    if (!tip)
    {
        tip = document.createElement('div');
        tip.dataset.geneoConnectionTip = '';
        tip.className = 'geneo-connection-tip';
        tip.setAttribute('role', 'status');
        viewport.appendChild(tip);
    }
    if (tip.textContent !== message.text) tip.textContent = message.text;
    tip.classList.toggle('invalid', message.invalid);
    const viewportRect = viewport.getBoundingClientRect();
    const socketRect = target.element.getBoundingClientRect();
    const stageRect = main.querySelector('[data-geneo-stage]')?.getBoundingClientRect();
    const bounds = geneoCanvasRuntime.bounds || { left: 0, top: 0 };
    const points = geneoConnectionPreviewPoints(state.geneoConnectionDraft, geneoConnectionPoint(target.reference), target.reference);
    const end = points.at(-1);
    const previous = points.at(-2);
    const zoom = state.geneoZoom / 100;
    const lineX = (stageRect?.left || 0) + (end.x * .45 + previous.x * .55 - bounds.left) * zoom - viewportRect.left;
    const lineY = (stageRect?.top || 0) + (end.y * .45 + previous.y * .55 - bounds.top) * zoom - viewportRect.top;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    const lineVisible = lineX >= 0 && lineX <= viewportRect.width && lineY >= 0 && lineY <= viewportRect.height;
    const center = lineVisible ? lineX : socketRect.left + socketRect.width / 2 - viewportRect.left;
    const above = (lineVisible ? lineY : socketRect.top - viewportRect.top) - tipHeight - 13;
    const clampLeft = value => Math.max(8, Math.min(value, viewportRect.width - tipWidth - 8));
    let left = clampLeft(center - tipWidth / 2);
    let top = Math.max(8, Math.min(above >= 8 ? above : (lineVisible ? lineY : socketRect.bottom - viewportRect.top) + 13,
        viewportRect.height - tipHeight - 8));
    const card = target.element.closest('[data-geneo-node]')?.getBoundingClientRect();
    if (card && left + tipWidth > card.left - viewportRect.left && left < card.right - viewportRect.left
        && top + tipHeight > card.top - viewportRect.top && top < card.bottom - viewportRect.top)
    {
        const aboveCard = card.top - viewportRect.top - tipHeight - 9;
        const belowCard = card.bottom - viewportRect.top + 9;
        if (aboveCard >= 8) top = aboveCard;
        else if (belowCard + tipHeight <= viewportRect.height - 8) top = belowCard;
        else left = clampLeft(card.left - viewportRect.left - tipWidth - 9);
    }
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
}

// Shows where a line drawn now would attach to the line under the pointer.
function geneoShowLineAttachPoint(scene, reference)
{
    let point = scene.svg?.querySelector('[data-geneo-line-attach]');
    if (!reference)
    {
        if (!point) return;
        if (geneoCanvasRuntime.connectionHoverTarget?.element === point) setGeneographConnectionHoverTarget(null);
        point.remove();
        return;
    }
    if (!point)
    {
        point = document.createElementNS(scene.svg.namespaceURI, 'circle');
        point.setAttribute('class', 'geneo-line-attach');
        point.dataset.geneoLineAttach = '';
        scene.svg.append(point);
    }
    const { x, y } = geneoConnectionPoint(reference);
    // Far enough out, the point keeps its size on screen.
    const radius = Math.max(7, 600 / state.geneoZoom);
    for (const [name, value] of Object.entries({ cx: x, cy: y, r: radius, 'stroke-width': radius * .4 }))
        point.setAttribute(name, value);
    point.dataset.geneoTarget = geneoConnectionTargetKind(reference);
    if (state.geneoConnectionDraft) setGeneographConnectionHoverTarget(point, reference);
}

function setGeneographConnectionHoverTarget(element, reference = null)
{
    if (geneoEffectiveCanvasTool() !== 'connect' || !state.geneoConnectionDraft || !element)
    {
        geneoCanvasRuntime.connectionHoverTarget = null;
        updateGeneographConnectionTip();
        return;
    }
    reference ||= element.hasAttribute('data-geneo-family-junction')
        ? { familyId: element.dataset.geneoFamilyJunction, port: 'bottom' }
        : { nodeId: element.dataset.geneoPortNode, port: element.dataset.geneoPort };
    geneoCanvasRuntime.connectionHoverTarget = { element, reference };
    geneoCanvasRuntime.connectionPreviewPoint = geneoConnectionPoint(reference);
    main.querySelector('[data-geneo-connection-preview]')?.setAttribute('d',
        geneoRoundedPolylinePath(geneoConnectionPreviewPoints(state.geneoConnectionDraft, geneoCanvasRuntime.connectionPreviewPoint, reference), geneoConnectionToolStyle().cornerRadius));
    updateGeneographConnectionTip();
}

function activateGeneographConnectionPoint(reference)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return activateGeneographConnectionPointWithDiagnosticsBody(reference);
    return appPerf.geneoAction('connection', () => activateGeneographConnectionPointWithDiagnosticsBody(reference));
}

function activateGeneographConnectionPointWithDiagnosticsBody(reference)
{
    if (!state.geneoConnectionDraft)
    {
        if (state.geneoTool !== 'connect') geneoConnectionToolRuntime.purpose = 'automatic';
        state.geneoTool = 'connect';
        state.geneoConnectionDraft = reference;
        geneoCanvasRuntime.connectionPreviewPoint = geneoConnectionPoint(reference);
        refreshGeneographConnectionDraft();
        return;
    }
    if (geneoConnectionReferencesMatch(state.geneoConnectionDraft, reference))
    {
        exitGeneographConnectionTool();
        return;
    }
    const created = commitGeneographConnection(state.geneoConnectionDraft, reference);
    if (!created)
    {
        refreshGeneographConnectionDraft();
        return;
    }
    cancelGeneographConnectionDraft();
    state.geneoTool = 'pan';
    showConnectionToast(geneoText('connect.created'), created.parentageUnknown);
    renderGeneographEditorPreserveScroll();
}

function updateGeneographConnectionPreview(event)
{
    if (geneoEffectiveCanvasTool() !== 'connect' || !state.geneoConnectionDraft || !event.target.closest?.('[data-geneo-canvas-viewport]')) return;
    if (geneoCanvasRuntime.connectionHoverTarget?.element?.contains(event.target)) return;
    const clientX = event.clientX;
    const clientY = event.clientY;
    if (geneoCanvasRuntime.connectionPreviewFrame) cancelAnimationFrame(geneoCanvasRuntime.connectionPreviewFrame);
    geneoCanvasRuntime.connectionPreviewFrame = requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.connectionPreviewFrame = null;
        if (!state.geneoConnectionDraft) return;
        const draft = state.geneoConnectionDraft;
        const runtime = geneoCanvasRuntime;
        const update = () =>
        {
            const hover = geneoCanvasRuntime.connectionHoverTarget;
            const target = hover?.element?.isConnected ? hover.reference : null;
            const point = target ? geneoConnectionPoint(target) : geneoPointerToCanvas({ clientX, clientY });
            geneoCanvasRuntime.connectionPreviewPoint = point;
            const preview = main.querySelector('[data-geneo-connection-preview]');
            if (preview) preview.setAttribute('d', geneoRoundedPolylinePath(geneoConnectionPreviewPoints(state.geneoConnectionDraft, point, target), geneoConnectionToolStyle().cornerRadius));
        };
        // Avoid replacing an active canvas drag observation with its preview callback.
        if (geneoPointerState || geneoImageCropRuntime?.drag || geneoLayerDrag
            || typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) update();
        else appPerf.geneoGestureRun('connectionPreview', draft, () => state.activeModule === 'Geneograph'
            && state.geneoView === 'board' && state.geneoConnectionDraft === draft && geneoCanvasRuntime === runtime,
            update, { idle: true });
    });
}

function startGeneographPanGesture(event, fromConnect = false)
{
    const wrap = event.target.closest('[data-geneo-canvas-wrap]');
    if (!wrap) return false;
    geneoPointerState = {
        kind: 'pan', pointerId: event.pointerId, fromConnect, wrap,
        clientX: event.clientX, clientY: event.clientY,
        lastClientX: event.clientX, lastClientY: event.clientY,
        left: wrap.scrollLeft, top: wrap.scrollTop, moved: false,
        suppressItemClick: !fromConnect
    };
    event.preventDefault();
    event.stopPropagation();
    return true;
}

function startGeneographObjectDrag(event, nodeElement = event.target.closest('[data-geneo-node]'))
{
    if (geneoPointerState || event.isPrimary === false) return;
    if (!nodeElement || event.button !== 0 ||
      event.target.closest(
          [
              'button',
              'input',
              'textarea',
              'select',
              'a',
              '[contenteditable]',
              '.rich-text-toolbar',
              '.ql-tooltip'
          ].join(',')
      ))
        return;
    const node = getGeneographNode(nodeElement.dataset.geneoNode);
    if (node?.type === 'panel' && geneoEffectiveCanvasTool() === 'select'
        && !geneoPanelDirectTarget(event, nodeElement)) return;
    if (!node || (!['select', 'pan'].includes(geneoEffectiveCanvasTool())
        && !(geneoEffectiveCanvasTool() === 'connect' && geneoSelectedNodeIdSet().has(node.id)))) return;
    if (event.ctrlKey || event.metaKey) return;
    if (geneoEffectiveCanvasTool() === 'pan'
        && (!geneoSelectedNodeIdSet().has(node.id) || geneoNodeEffectiveLocked(node)))
    {
        startGeneographPanGesture(event);
        return;
    }
    const pendingSelectNodeId = event.shiftKey && !geneoSelectedNodeIdSet().has(node.id) ? node.id : null;
    if (!geneoSelectedNodeIdSet().has(node.id) && !pendingSelectNodeId) selectGeneographNode(node.id);
    if (geneoNodeEffectiveLocked(node)) return;
    if (!event.shiftKey)
    {
        event.preventDefault();
        event.stopPropagation();
    }
    const beforeSnapshot = geneoSnapshot();
    const point = geneoPointerToCanvas(event);
    const selection = pendingSelectNodeId ? [node] : selectedGeneographNodes();
    const nodes = geneoGroupMoveSnapshot(selection);
    const connections = geneoConnectionMoveSnapshot(nodes, pendingSelectNodeId ? [] : selectedGeneographConnections());
    if (!nodes.length && !connections.length)
    {
        return;
    }
    geneoPointerState = { kind: 'move-group', pointerId: event.pointerId, beforeSnapshot, deferredHistory: true, nodeId: node.id, start: point, x: node.x, y: node.y, nodes, connections, pendingSelectNodeId, axisLockAllowed: true, axisLock: null, moved: false,
        panThreshold: geneoEffectiveCanvasTool() === 'pan', clientX: event.clientX, clientY: event.clientY };
}

function geneoPanelDirectTarget(event, element)
{
    if (event.type === 'click' && event.detail === 0) return true;
    const rect = element.getBoundingClientRect();
    const edge = 12;
    if (event.clientX - rect.left <= edge || rect.right - event.clientX <= edge
        || event.clientY - rect.top <= edge || rect.bottom - event.clientY <= edge) return true;
    const title = element.querySelector('.geneo-panel-title');
    if (!title) return false;
    const titleRect = title.getBoundingClientRect();
    return event.clientX >= titleRect.left && event.clientX <= titleRect.right
        && event.clientY >= titleRect.top && event.clientY <= titleRect.bottom;
}

function geneoNodeInsidePanel(node, panelId)
{
    let parentId = node.parentPanelId;
    while (parentId)
    {
        if (parentId === panelId) return true;
        parentId = getGeneographNode(parentId)?.parentPanelId;
    }
    return false;
}

function startGeneographSelectedConnectionDrag(event, connection)
{
    if (!connection || geneoPointerState || event.isPrimary === false) return false;
    if (event.button !== 0 || !['select', 'pan'].includes(geneoEffectiveCanvasTool()) || event.shiftKey || event.ctrlKey || event.metaKey) return false;
    if (geneoEffectiveCanvasTool() === 'pan' && !geneoSelectedConnectionIdSet().has(connection.id))
        return startGeneographPanGesture(event);
    if (!geneoSelectedConnectionIdSet().has(connection.id)) selectGeneographConnection(connection.id);
    const beforeSnapshot = geneoSnapshot();
    const nodes = geneoGroupMoveSnapshot(selectedGeneographNodes());
    const connections = geneoConnectionMoveSnapshot(nodes, selectedGeneographConnections());
    if (!nodes.length && !connections.length)
    {
        return true;
    }
    geneoPointerState = {
        kind: 'move-group',
        pointerId: event.pointerId,
        beforeSnapshot, deferredHistory: true,
        nodeId: nodes[0]?.id || null,
        start: geneoPointerToCanvas(event),
        x: nodes[0]?.x || 0,
        y: nodes[0]?.y || 0,
        nodes,
        connections,
        moved: false,
        panThreshold: geneoEffectiveCanvasTool() === 'pan',
        clientX: event.clientX, clientY: event.clientY
    };
    event.preventDefault();
    event.stopPropagation();
    return true;
}

function startGeneographConnectionDrag(event)
{
    const path = event.target.closest('.geneo-connection-hit');
    return path ? startGeneographSelectedConnectionDrag(event,
        getGeneographConnection(path.dataset.geneoConnection)) : false;
}

function startGeneographResize(
    event
)
{
    const button =
        event.target.closest(
            '[data-geneo-resize]'
        );

    if (
        !button
        || event.button !== 0
    )
    {
        return false;
    }

    if (geneoPointerState || event.isPrimary === false) return true;

    const node =
        getGeneographNode(
            button.dataset.geneoNode
        );

    if (
        !node
        || geneoNodeEffectiveLocked(
            node
        )
    )
    {
        return true;
    }

    const beforeSnapshot = geneoSnapshot();

    geneoPointerState = {
        kind: 'resize',
        pointerId: event.pointerId,
        beforeSnapshot, deferredHistory: true,

        nodeId:
          node.id,

        handle:
          button.dataset.geneoResize,

        start:
          geneoPointerToCanvas(
              event
          ),

        x:
          node.x,

        y:
          node.y,

        width:
          node.width,

        height:
          node.height,

        aspectRatio:
          node.width / node.height,

        lockAspectRatio:
          event.shiftKey
          || geneoShiftPressed,

        moved: false
    };

    event.preventDefault();
    event.stopPropagation();

    return true;
}

function geneoDiagnosticPointerOwner(event)
{
    if (state.activeModule !== 'Geneograph' || state.geneoView !== 'board') return null;
    const crop = geneoImageCropRuntime?.drag;
    if (crop?.pointerId === event.pointerId && crop) return { owner: crop, kind: 'crop', current: () => geneoImageCropRuntime?.drag === crop };
    const owner = geneoPointerState;
    if (!owner || owner.pointerId !== undefined && owner.pointerId !== event.pointerId) return null;
    return { owner, kind: owner.kind, current: () => geneoPointerState === owner };
}

// A panel taken as a whole brings its visible, unlocked contents into the selection.
function geneoGroupSelectionIds(hitNodes)
{
    const hitIds = new Set(hitNodes.map(node => node.id));
    if (!hitNodes.some(node => node.type === 'panel')) return [...hitIds];
    const nodes = selectedGeneographDiagram().nodes;
    const byId = new Map(nodes.map(node => [node.id, node]));
    return nodes.filter(node =>
    {
        let grouped = false;
        let available = node.visible && !node.locked;
        for (let panel = byId.get(node.parentPanelId); panel; panel = byId.get(panel.parentPanelId))
        {
            grouped ||= hitIds.has(panel.id);
            available &&= panel.visible && !panel.locked;
        }
        return grouped ? available : hitIds.has(node.id);
    }).map(node => node.id);
}

// Lines that join only locked objects stay with them.
function geneoLockedConnectionIds(diagram)
{
    const lockedIds = new Set(diagram.nodes.filter(geneoNodeEffectiveLocked).map(node => node.id));
    if (!lockedIds.size) return lockedIds;
    return new Set(diagram.connections.filter(connection =>
    {
        const ends = [connection.source, connection.target].flatMap(geneoConnectionReferenceNodes);
        return ends.length && ends.every(node => lockedIds.has(node.id));
    }).map(connection => connection.id));
}

function moveGeneographObject(event)
{
    if (geneoPointerState) deferProjectInsightsForInteraction();
    if (typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) return moveGeneographObjectBody(event);
    const gesture = geneoDiagnosticPointerOwner(event);
    if (!gesture) return moveGeneographObjectBody(event);
    return appPerf.geneoGestureRun(gesture.kind, gesture.owner, () => state.activeModule === 'Geneograph'
        && state.geneoView === 'board' && gesture.current(), () => moveGeneographObjectBody(event));
}

function moveGeneographObjectBody(event)
{
    const cropDrag = geneoImageCropRuntime?.drag;
    if (cropDrag && cropDrag.pointerId === event.pointerId)
    {
        if (cropDrag.kind === 'scale')
        {
            const dx = (event.clientX - cropDrag.clientX) / cropDrag.boardZoom;
            const dy = (event.clientY - cropDrag.clientY) / cropDrag.boardZoom;
            const horizontal = cropDrag.handle.includes('e') ? 1 : cropDrag.handle.includes('w') ? -1 : 0;
            const vertical = cropDrag.handle.includes('s') ? 1 : cropDrag.handle.includes('n') ? -1 : 0;
            const delta = (dx * horizontal * cropDrag.baseWidth + dy * vertical * cropDrag.baseHeight)
                / ((horizontal * cropDrag.baseWidth) ** 2 + (vertical * cropDrag.baseHeight) ** 2);
            geneoImageCropRuntime.draft = { zoom: cropDrag.zoom, x: cropDrag.x, y: cropDrag.y };
            geneoScaleImageCropFromHandle(cropDrag.handle, cropDrag.zoom + delta);
        }
        else
        {
            geneoImageCropRuntime.draft.x = cropDrag.x + (event.clientX - cropDrag.clientX) / cropDrag.width;
            geneoImageCropRuntime.draft.y = cropDrag.y + (event.clientY - cropDrag.clientY) / cropDrag.height;
            geneoRefreshImageCropDom();
        }
        return;
    }
    updateGeneographConnectionPreview(event);
    if (!geneoPointerState) return;
    if (geneoPointerState.pointerId !== undefined && event.pointerId !== geneoPointerState.pointerId) return;
    if (geneoPointerState.kind === 'pencil')
    {
        if (event.pointerId !== geneoPointerState.pointerId) return;
        const point = geneoPointerToCanvas(event);
        const previous = geneoPointerState.points.at(-1);
        const minimumDistance = 2 / Math.max(.03, state.geneoZoom / 100);
        if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < minimumDistance) return;
        geneoPointerState.points.push(point);
        geneoPointerState.moved = true;
        updateGeneographPencilPreview(geneoPointerState.points);
        return;
    }
    if (geneoPointerState.kind === 'pan')
    {
        geneoPointerState.lastClientX = event.clientX;
        geneoPointerState.lastClientY = event.clientY;
        const dx = event.clientX - geneoPointerState.clientX;
        const dy = event.clientY - geneoPointerState.clientY;
        if (!geneoPointerState.moved && Math.hypot(dx, dy) < 5) return;
        geneoPointerState.moved = true;
        const targetLeft = geneoPointerState.left - dx;
        const targetTop = geneoPointerState.top - dy;
        const expanded = typeof geneoEnsurePanEdgeExpansion === 'function'
            && geneoEnsurePanEdgeExpansion(geneoPointerState, targetLeft, targetTop);
        if (!expanded)
        {
            if (typeof appPerf !== 'undefined' && appPerf.geneoGestureEnabled?.())
                geneoCanvasRuntime.pendingPanDiagnostic = {
                    wrap: geneoPointerState.wrap, left: targetLeft, top: targetTop,
                    pan: [geneoPointerState.left, geneoPointerState.top, dx, dy]
                };
            geneoPointerState.wrap.scrollLeft = targetLeft;
            geneoPointerState.wrap.scrollTop = targetTop;
        }
        return;
    }
    if (
        geneoPointerState.kind === 'draw-panel'
        || geneoPointerState.kind === 'draw-shape'
    )
    {
        const point = snapGeneographPoint(
            geneoPointerToCanvas(event)
        );

        const rect = geneoPanelDraftRect(
            geneoPointerState.start,
            point
        );

        geneoPointerState.current = point;
        geneoPointerState.moved =
            rect.width > 2
          || rect.height > 2;

        updateGeneographPanelDraftDom(
            geneoPointerState.start,
            point
        );

        return;
    }
    if (geneoPointerState.kind === 'waypoint')
    {
        const connection = getGeneographConnection(geneoPointerState.connectionId);
        const point = snapGeneographPoint(geneoPointerToCanvas(event));
        const waypoint = connection?.route.waypoints[geneoPointerState.index];
        if (waypoint)
        {
            const x = geneoNumber(point.x, waypoint.x, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
            const y = geneoNumber(point.y, waypoint.y, -GENEO_WORLD_LIMIT, GENEO_WORLD_LIMIT);
            if (waypoint.x === x && waypoint.y === y) return;
            clearGeneographConnectionClick();
            Object.assign(waypoint, { x, y });
            geneoPointerState.moved = true;
            const svg = main.querySelector('.geneo-connections');
            if (svg) renderGeneographConnectors(svg);
        }
        return;
    }
    if (geneoPointerState.kind === 'family-bus-rail')
    {
        const point = geneoPointerToCanvas(event);
        const bus = geneoPointerState;
        const nextY = geneoClampFamilyBusRailY(bus,
            bus.railY + point.y - bus.start.y);
        if (nextY === bus.railY && !bus.moved) return;
        const currentY = getGeneographConnection(bus.connectionIds[0])?.route?.railY ?? bus.railY;
        if (nextY === currentY) return;
        clearGeneographConnectionClick();
        geneoSetFamilyBusRailY(bus, nextY);
        bus.moved = true;
        const svg = main.querySelector('.geneo-connections');
        if (svg) renderGeneographConnectors(svg);
        return;
    }
    if (geneoPointerState.kind === 'segment')
    {
        const connection = getGeneographConnection(geneoPointerState.connectionId);
        const point = geneoPointerToCanvas(event);
        const dx = point.x - geneoPointerState.start.x;
        const dy = point.y - geneoPointerState.start.y;
        if (Math.hypot(dx, dy) <= 1) return;
        const first = connection?.route.waypoints[geneoPointerState.firstWaypoint];
        const second = connection?.route.waypoints[geneoPointerState.secondWaypoint];
        if (first && second)
        {
            const axis = geneoPointerState.vertical ? 'x' : 'y';
            const delta = geneoPointerState.vertical ? dx : dy;
            const coordinate = snapGeneographCoordinate(geneoPointerState.first[axis] + delta);
            if (first[axis] === coordinate && second[axis] === coordinate) return;
            clearGeneographConnectionClick();
            first[axis] = coordinate;
            second[axis] = coordinate;
            geneoPointerState.moved = true;
            const svg = main.querySelector('.geneo-connections'); if (svg) renderGeneographConnectors(svg);
        }
        return;
    }
    if (geneoPointerState.kind === 'marquee')
    {
        const point = geneoPointerToCanvas(event);
        const left = Math.min(geneoPointerState.start.x, point.x);
        const top = Math.min(geneoPointerState.start.y, point.y);
        const right = Math.max(geneoPointerState.start.x, point.x);
        const bottom = Math.max(geneoPointerState.start.y, point.y);
        geneoPointerState.current = point;
        geneoPointerState.moved = Math.abs(right - left) > 2 || Math.abs(bottom - top) > 2;
        const rect = { left, top, right, bottom };
        const hitNodes = geneoSceneNodeCandidates(rect).filter(node =>
        {
            if (!geneoNodeEffectiveVisible(node)) return false;
            if (geneoPointerState.panelId && !geneoNodeInsidePanel(node, geneoPointerState.panelId)) return false;
            if (node.type === 'panel' && !(node.x >= left && node.y >= top
                && node.x + node.width <= right && node.y + node.height <= bottom)) return false;
            if (node.type === 'drawing') return geneoDrawingIntersectsRect(node, rect);
            return node.x < right && node.x + node.width > left && node.y < bottom && node.y + node.height > top;
        });
        const hitIds = geneoGroupSelectionIds(hitNodes);
        const diagram = selectedGeneographDiagram();
        if (geneoPointerState.marqueeIndexes?.diagram !== diagram)
        {
            geneoPointerState.marqueeIndexes = {
                diagram,
                nodes: new Set(diagram.nodes.map(node => node.id)),
                connections: new Set(diagram.connections.map(connection => connection.id)),
                lockedConnections: geneoLockedConnectionIds(diagram)
            };
        }
        const hitConnectionIds = geneoConnectionsIntersectingRect(diagram, rect, geneoSceneConnectionCandidates(rect))
            .filter(id => !geneoPointerState.marqueeIndexes.lockedConnections.has(id));
        const nextIds = geneoPointerState.additive ? [...new Set([...geneoPointerState.baseIds, ...hitIds])] : hitIds;
        const nextConnectionIds = geneoPointerState.additive ? [...new Set([...geneoPointerState.baseConnectionIds, ...hitConnectionIds])] : hitConnectionIds;
        setGeneographSelection(nextIds, nextConnectionIds,
            { nodeId: hitIds.at(-1) || nextIds.at(-1), connectionId: hitConnectionIds.at(-1) || nextConnectionIds.at(-1) },
            geneoPointerState.marqueeIndexes);
        const bounds = geneoCanvasRuntime.bounds || { left: 0, top: 0 };
        const marquee = main.querySelector('[data-geneo-marquee]');
        if (marquee)
        {
            marquee.hidden = false;
            marquee.style.left = `${left - bounds.left}px`; marquee.style.top = `${top - bounds.top}px`;
            marquee.style.width = `${right - left}px`; marquee.style.height = `${bottom - top}px`;
        }
        const selectedIds = geneoSelectedNodeIdSet();
        const selectedConnectionIds = geneoSelectedConnectionIdSet();
        const scene = typeof geneoSceneCurrent === 'function' ? geneoSceneCurrent() : null;
        if (scene?.cards && scene?.paths)
        {
            for (const [id, element] of scene.cards)
                element.classList.toggle('selected', selectedIds.has(id));
            for (const element of scene.paths.values())
            {
                if (element.dataset.geneoConnectionGroup)
                    element.classList.toggle('selected', selectedConnectionIds.has(element.dataset.geneoConnectionGroup));
                else if (element.dataset.geneoFamilyBusGroup)
                    element.classList.toggle('selected', element.dataset.geneoFamilyBusGroup.split(',').every(id => selectedConnectionIds.has(id)));
            }
        }
        else
        {
            main.querySelectorAll('article[data-geneo-node]').forEach(element => element.classList.toggle('selected', selectedIds.has(element.dataset.geneoNode)));
            main.querySelectorAll('[data-geneo-connection-group]').forEach(element => element.classList.toggle('selected', selectedConnectionIds.has(element.dataset.geneoConnectionGroup)));
            main.querySelectorAll('[data-geneo-family-bus-group]').forEach(element => element.classList.toggle('selected',
                element.dataset.geneoFamilyBusGroup.split(',').every(id => selectedConnectionIds.has(id))));
        }
        geneoRequestSceneVisibility();
        return;
    }
    const node = getGeneographNode(geneoPointerState.nodeId);
    const point = geneoPointerToCanvas(event); const dx = point.x - geneoPointerState.start.x; const dy = point.y - geneoPointerState.start.y; geneoPointerState.moved = Math.abs(dx) > 1 || Math.abs(dy) > 1;
    if (geneoPointerState.moved && geneoPointerState.kind === 'resize') clearGeneographConnectionClick();
    if (geneoPointerState.kind === 'move-group')
    {
        if (geneoPointerState.panThreshold && !geneoPointerState.started
            && Math.hypot(event.clientX - geneoPointerState.clientX,
                event.clientY - geneoPointerState.clientY) < 5)
        {
            geneoPointerState.moved = false;
            return;
        }
        geneoPointerState.started = true;
        if (!geneoPointerState.moved) return;
        if (geneoPointerState.pendingSelectNodeId)
        {
            setGeneographNodeSelection([geneoPointerState.pendingSelectNodeId], geneoPointerState.pendingSelectNodeId);
            geneoPointerState.pendingSelectNodeId = null;
        }
        geneoPointerState.axisLock = geneoAxisLockForMove(
            geneoPointerState.axisLock,
            geneoPointerState.axisLockAllowed && event.shiftKey,
            dx, dy
        );
        const moveDx = geneoPointerState.axisLock === 'x' ? 0 : dx;
        const moveDy = geneoPointerState.axisLock === 'y' ? 0 : dy;
        let deltaX = moveDx, deltaY = moveDy;
        if (selectedGeneographDiagram().canvas.snapToGrid)
        {
            deltaX = node ? snapGeneographCoordinate(geneoPointerState.x + moveDx) - geneoPointerState.x : Math.round(moveDx / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
            deltaY = node ? snapGeneographCoordinate(geneoPointerState.y + moveDy) - geneoPointerState.y : Math.round(moveDy / GENEO_GRID_SIZE) * GENEO_GRID_SIZE;
        }
        if (geneoPointerState.axisLock === 'x') deltaX = 0;
        if (geneoPointerState.axisLock === 'y') deltaY = 0;
        const alignmentContext = geneoMoveAlignmentContext(geneoPointerState);
        if (alignmentContext)
        {
            const aligned = geneoCalculateAlignment({
                movingNodes: alignmentContext.movingNodes,
                targets: alignmentContext.targets,
                dx: moveDx, dy: moveDy, fallbackDx: deltaX, fallbackDy: deltaY,
                zoom: state.geneoZoom / 100,
                lockedAxis: geneoPointerState.axisLock,
                previous: alignmentContext.matches
            });
            deltaX = aligned.dx;
            deltaY = aligned.dy;
            alignmentContext.matches = aligned.matches;
            geneoShowAlignmentGuides(aligned.guides);
        }
        else geneoClearAlignmentGuides();
        if (geneoPointerState.moved) clearGeneographConnectionClick();
        geneoTrackSceneTranslation(geneoPointerState, deltaX, deltaY);
        const movedNodes = geneoWithDiagramIndex(() =>
        {
            applyGeneographSelectionTranslation(geneoPointerState, deltaX, deltaY);
            return geneoPointerState.nodes.map(item => getGeneographNode(item.id)).filter(Boolean);
        });
        updateGeneographLiveGeometry(node, movedNodes, { moved: true });
        return;
    }
    else
    {
        if (!node) return;

        const diagram =
            selectedGeneographDiagram();

        const handle =
            geneoPointerState.handle;

        const west =
            handle.includes('w');

        const north =
            handle.includes('n');

        const east =
            handle.includes('e');

        const south =
            handle.includes('s');

        if (
            node.type === 'person'
          && (north || south)
        )
        {
            node.personCard.heightMode =
                'manual';
        }

        if (
            node.type === 'place'
          && geneoPointerState.moved
        )
        {
            node.placeSizeMode =
                'manual';
        }

        const fixedLeft =
            geneoPointerState.x;

        const fixedTop =
            geneoPointerState.y;

        const fixedRight =
            geneoPointerState.x
          + geneoPointerState.width;

        const fixedBottom =
            geneoPointerState.y
          + geneoPointerState.height;

        let left =
            west
                ? fixedLeft + dx
                : fixedLeft;

        let right =
            east
                ? fixedRight + dx
                : fixedRight;

        let top =
            north
                ? fixedTop + dy
                : fixedTop;

        let bottom =
            south
                ? fixedBottom + dy
                : fixedBottom;

        if (diagram.canvas.snapToGrid)
        {
            if (west)
            {
                left =
                    snapGeneographCoordinate(
                        left
                    );
            }
            else if (east)
            {
                right =
                    snapGeneographCoordinate(
                        right
                    );
            }

            if (north)
            {
                top =
                    snapGeneographCoordinate(
                        top
                    );
            }
            else if (south)
            {
                bottom =
                    snapGeneographCoordinate(
                        bottom
                    );
            }
        }

        const maximumSize =
            geneoNodeMaximumSize(node);

        const baseMinimumSize =
            geneoNodeMinimumSize(
                node
            );

        let width;
        let height;

        const lockPersonRatio =
            node.type === 'person'
          && (
              event.shiftKey
            || geneoShiftPressed
            || geneoPointerState
                .lockAspectRatio
          )
          && (west || east)
          && (north || south);

        if (lockPersonRatio)
        {
            const rawWidth =
                Math.abs(right - left);

            const rawHeight =
                Math.abs(bottom - top);

            const horizontalIntent =
                Math.abs(
                    rawWidth
                / geneoPointerState.width
              - 1
                );

            const verticalIntent =
                Math.abs(
                    rawHeight
                / geneoPointerState.height
              - 1
                );

            const requestedScale =
                horizontalIntent >= verticalIntent
                    ? rawWidth
                / geneoPointerState.width
                    : rawHeight
                / geneoPointerState.height;

            const minimumScale =
                Math.max(
                    baseMinimumSize.width
                / geneoPointerState.width,
                    baseMinimumSize.height
                / geneoPointerState.height
                );

            const maximumScale =
                Math.min(
                    maximumSize.width
                / geneoPointerState.width,
                    maximumSize.height
                / geneoPointerState.height
                );

            const scale =
                geneoNumber(
                    requestedScale,
                    1,
                    minimumScale,
                    maximumScale
                );

            width =
                geneoPointerState.width
            * scale;

            height =
                geneoPointerState.height
            * scale;
        }
        else
        {
            width =
                geneoNumber(
                    right - left,
                    node.width,
                    baseMinimumSize.width,
                    maximumSize.width
                );

            height =
                geneoNumber(
                    bottom - top,
                    node.height,
                    baseMinimumSize.height,
                    maximumSize.height
                );
        }

        if (node.type === 'person' && diagram.canvas.snapToGrid && !lockPersonRatio)
        {
            const socketStep = GENEO_GRID_SIZE * 2;
            if (west || east)
                width = Math.max(
                    Math.ceil(baseMinimumSize.width / socketStep) * socketStep,
                    Math.min(Math.floor(maximumSize.width / socketStep) * socketStep,
                        Math.round(width / socketStep) * socketStep)
                );
            if (north || south)
                height = Math.max(
                    Math.ceil(baseMinimumSize.height / socketStep) * socketStep,
                    Math.min(Math.floor(maximumSize.height / socketStep) * socketStep,
                        Math.round(height / socketStep) * socketStep)
                );
        }

        /*
        * Preserve the opposite horizontal edge
        * after width clamping.
        */
        if (west)
        {
            left =
                fixedRight - width;

            right =
                fixedRight;
        }
        else
        {
            left =
                fixedLeft;

            right =
                fixedLeft + width;
        }

        /*
        * Preserve the opposite vertical edge
        * after height clamping.
        */
        if (north)
        {
            top =
                fixedBottom - height;

            bottom =
                fixedBottom;
        }
        else
        {
            top =
                fixedTop;

            bottom =
                fixedTop + height;
        }

        node.x =
            geneoNumber(
                left,
                node.x,
                -GENEO_WORLD_LIMIT,
                GENEO_WORLD_LIMIT
            );

        node.y =
            geneoNumber(
                top,
                node.y,
                -GENEO_WORLD_LIMIT,
                GENEO_WORLD_LIMIT
            );

        node.width =
            width;

        node.height =
            height;
    }
    updateGeneographLiveGeometry(node, geneoPointerState.kind === 'move-group' ? geneoPointerState.nodes.map(item => getGeneographNode(item.id)).filter(Boolean) : [node]);
}

function updateGeneographLiveGeometry(
    node,
    nodes = [node],
    options = {}
)
{
    geneoUpdateSceneGeometry(nodes, options);
    const bounds =
        geneoCanvasRuntime.bounds
        || {
            left: 0,
            top: 0
        };

    const trace = typeof appPerf === 'undefined' ? null : appPerf.currentDetailed('Geneograph');
    // Mounted cards are in the scene's map; searching the page per object is slow for large moves.
    const cards = geneoSceneCurrent()?.cards;
    nodes.forEach(item =>
    {
        const element = cards ? cards.get(item.id)
            : main.querySelector(`article[data-geneo-node="${CSS.escape(item.id)}"]`);

        if (!element) return;
        if (trace) appPerf.count(trace, 'objectsUpdated', 1, true);

        element.style.left =
            `${
                item.x - bounds.left
            }px`;

        element.style.top =
            `${
                item.y - bounds.top
            }px`;

        element.style.width =
            `${item.width}px`;

        element.style.height =
            `${item.height}px`;

        if (item.type === 'place') geneoSizePlaceElement(element, item);

        if (item.type === 'image' && item.imageCrop
            && typeof resolveGeneographImageSource === 'function'
            && typeof geneoImageCropStyle === 'function')
        {
            const media = element.querySelector('.geneo-image-node-media');
            const source = media ? resolveGeneographImageSource(item) : null;
            if (media && source?.width > 0 && source.height > 0)
            {
                const cropStyle = geneoImageCropStyle(item, source, item.imageCrop);
                const opacity = typeof geneoNumber === 'function'
                    ? geneoNumber(item.appearance?.imageOpacity, 100, 0, 100) / 100 : 1;
                media.setAttribute('style', `${cropStyle ? `${cropStyle};` : ''}--geneo-image-opacity: ${opacity};`);
                media.classList.toggle('has-crop', Boolean(cropStyle));
            }
        }
    });

    const svg =
        main.querySelector(
            '.geneo-connections'
        );

    if (svg)
    {
        renderGeneographConnectors(svg, { affectedNodeIds: new Set(nodes.map(item => item.id)) });
    }
}

function restoreGeneographMarqueeSelection(gesture)
{
    const previous = gesture?.selectionBefore;
    if (!previous || previous.diagram !== selectedGeneographDiagram()) return false;
    setGeneographSelection(previous.nodes, previous.connections,
        { nodeId: previous.nodeId, connectionId: previous.connectionId });
    state.selectedGeneoWaypointIndex = previous.waypoint;
    return true;
}

function cancelGeneographMarquee()
{
    if (geneoPointerState?.kind !== 'marquee') return false;
    const restored = restoreGeneographMarqueeSelection(geneoPointerState);
    geneoPointerState = null;
    const marquee = main.querySelector('[data-geneo-marquee]');
    if (marquee) marquee.hidden = true;
    if (typeof appPerf !== 'undefined') appPerf.geneoGestureEnd?.('canceled');
    if (restored && state.geneoView === 'board' && main.querySelector('[data-geneo-stage]'))
        refreshGeneographSelection('canvasSelection', { force: true });
    return true;
}

function endGeneographObjectDrag(event)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoGestureEnabled?.()) return endGeneographObjectDragBody(event);
    const gesture = geneoDiagnosticPointerOwner(event);
    if (!gesture || gesture.kind === 'pencil' && event.type === 'pointerup' && (event.buttons & 1)) return endGeneographObjectDragBody(event);
    return appPerf.geneoGestureRun(gesture.kind, gesture.owner, () => state.activeModule === 'Geneograph'
        && state.geneoView === 'board' && gesture.current(), () => endGeneographObjectDragBody(event),
        { ending: true, canceled: event.type === 'pointercancel' });
}

function endGeneographObjectDragBody(event)
{
    if (geneoImageCropRuntime?.drag?.pointerId === event.pointerId)
    {
        geneoImageCropRuntime.drag = null;
        return;
    }
    if (geneoPointerState?.pointerId !== undefined && event.pointerId !== geneoPointerState.pointerId) return;
    if (geneoPointerState?.kind === 'pencil' && event?.type === 'pointerup' && (event.buttons & 1)) return;
    if (!geneoPointerState) return; const stateBefore = geneoPointerState; geneoPointerState = null;
    geneoEndSceneTranslation();
    geneoRequestSceneVisibility();
    geneoClearAlignmentGuides();
    if (event?.type === 'pointercancel' && stateBefore.kind === 'pencil')
    {
        const switchToPan = geneoDrawPanPending;
        geneoDrawPanPending = false;
        updateGeneographPencilPreview();
        if (stateBefore.wrap?.hasPointerCapture?.(stateBefore.pointerId))
        {
            stateBefore.wrap.releasePointerCapture(stateBefore.pointerId);
        }
        if (switchToPan)
        {
            geneoCreationToolSettings('drawing').panelOpen = false;
            state.geneoTool = 'pan';
            setGeneoCtrlSelectPressed(false);
            renderGeneographEditorPreserveScroll();
        }
        return;
    }
    if (event?.type === 'pointercancel' && stateBefore.beforeSnapshot)
    {
        geneoDrawPanPending = false;
        const board = selectedGeneographBoard();
        if (board) geneoReplaceBoardDiagram(board, JSON.parse(stateBefore.beforeSnapshot));
        if (!stateBefore.deferredHistory && Number.isInteger(stateBefore.undoLength))
        {
            geneoHistoryRuntime.undo.length = stateBefore.undoLength;
            geneoHistoryRuntime.redo = stateBefore.redo ?? geneoHistoryRuntime.redo;
        }
        renderGeneographEditorPreserveScroll();
        return;
    }
    if (stateBefore.kind === 'pencil')
    {
        const switchToPan = geneoDrawPanPending;
        geneoDrawPanPending = false;
        updateGeneographPencilPreview();
        if (stateBefore.wrap?.hasPointerCapture?.(stateBefore.pointerId))
        {
            stateBefore.wrap.releasePointerCapture(stateBefore.pointerId);
        }
        geneoCanvasRuntime.suppressNodeClick = true;
        requestAnimationFrame(() =>
        {
            geneoCanvasRuntime.suppressNodeClick = false;
        });
        if (switchToPan)
        {
            geneoCreationToolSettings('drawing').panelOpen = false;
            state.geneoTool = 'pan';
            setGeneoCtrlSelectPressed(false);
        }
        if (event?.type === 'pointercancel')
        {
            if (switchToPan) renderGeneographEditorPreserveScroll();
            return;
        }
        const drawing = createGeneographDrawingFromPoints(stateBefore.points, stateBefore.beforeSnapshot);
        if (!drawing)
        {
            if (switchToPan) renderGeneographEditorPreserveScroll();
            return;
        }
        renderGeneographEditorPreserveScroll();
        requestAnimationFrame(() => main.querySelector(`[data-geneo-node="${CSS.escape(drawing.id)}"]`)?.focus({ preventScroll: true }));
        return;
    }
    if (
        stateBefore.kind === 'draw-panel'
        || stateBefore.kind === 'draw-shape'
    )
    {
        hideGeneographPanelDraftDom();
        if (event?.type === 'pointercancel') return;

        geneoCanvasRuntime.suppressNodeClick = true;

        requestAnimationFrame(() =>
        {
            geneoCanvasRuntime.suppressNodeClick = false;
        });

        const rect = geneoPanelDraftRect(
            stateBefore.start,
            stateBefore.current || stateBefore.start
        );

        const drawingShape = stateBefore.kind === 'draw-shape';
        const defaults = geneoNodeDefaults(drawingShape ? 'shape' : 'panel');

        if (drawingShape && !stateBefore.moved)
        {
            const shape = createGeneographShapeFromRect(
                { x: stateBefore.start.x, y: stateBefore.start.y },
                { useDefaultSize: true }
            );
            if (!shape) return;
            finishGeneographPlacementTool();
            renderGeneographEditorPreserveScroll();
            requestAnimationFrame(() => main.querySelector(`[data-geneo-node="${CSS.escape(shape.id)}"]`)?.focus({ preventScroll: true }));
            return;
        }

        if (
            !stateBefore.moved
          || rect.width < defaults.minWidth
          || rect.height < defaults.minHeight
        )
        {
            if (stateBefore.moved)
            {
                geneoToast(drawingShape ? 'create.shapeTooSmall' : 'create.panelTooSmall',
                    { width: defaults.minWidth, height: defaults.minHeight });
            }

            return;
        }

        const panel = drawingShape
            ? createGeneographShapeFromRect(rect)
            : createGeneographPanelFromRect(rect);

        if (!panel) return;

        finishGeneographPlacementTool();

        renderGeneographEditorPreserveScroll();
        requestAnimationFrame(() =>
        {
            main
                .querySelector(
                    `[data-geneo-node="${CSS.escape(panel.id)}"]`
                )
                ?.focus({ preventScroll: true });
        });

        return;
    }
    if (stateBefore.kind === 'pan')
    {
        if (stateBefore.moved && (stateBefore.fromConnect || stateBefore.suppressItemClick))
        {
            geneoCanvasRuntime.suppressNodeClick = true;
            requestAnimationFrame(() => { geneoCanvasRuntime.suppressNodeClick = false; });
        }
        captureGeneographViewport();
        expandGeneographCanvasNearEdge();
        if (!geneoCanvasRuntime.edgeExpansionFrame && typeof shrinkGeneographCanvasBounds === 'function')
        {
            shrinkGeneographCanvasBounds();
        }
        return;
    }
    if (stateBefore.kind === 'marquee')
    {
        if (event?.type === 'pointercancel') restoreGeneographMarqueeSelection(stateBefore);
        const marquee = main.querySelector('[data-geneo-marquee]');
        if (marquee) marquee.hidden = true;
        geneoCanvasRuntime.suppressNodeClick = stateBefore.moved || stateBefore.additive;
        requestAnimationFrame(() =>
        {
            geneoCanvasRuntime.suppressNodeClick = false;
        });
        refreshGeneographSelection('canvasSelection', { force: event?.type === 'pointercancel' }); return;
    }
    if (!stateBefore.moved)
    {
        if (stateBefore.previousRoute)
        {
            const connection = getGeneographConnection(stateBefore.connectionId);
            if (connection) Object.assign(connection, stateBefore.previousEnds, { route: stateBefore.previousRoute });
        }
        if (!stateBefore.deferredHistory) geneoHistoryPop(geneoHistoryRuntime.undo);
        return;
    }
    if (stateBefore.deferredHistory) geneoPushHistorySnapshot(stateBefore.beforeSnapshot);
    geneoCanvasRuntime.suppressNodeClick = true;
    requestAnimationFrame(() =>
    {
        geneoCanvasRuntime.suppressNodeClick = false;
    });
    const node = getGeneographNode(stateBefore.nodeId);
    let membershipChanged = false;
    let movedNodes = [];
    let movedPanels = [];
    if (stateBefore.kind === 'resize' && node?.type === 'panel')
    {
        reconcileGeneographPanelMembership(node.id);
    }
    else if (stateBefore.kind === 'move-group')
    {
        movedNodes = geneoWithDiagramIndex(() => stateBefore.nodes.map(item => getGeneographNode(item.id)).filter(Boolean));
        movedPanels = movedNodes.filter(item => item.type === 'panel');
        movedPanels.forEach(panel =>
        {
            if (reconcileGeneographPanelMembership(panel.id)) membershipChanged = true;
        });
        if (movedNodes.length === 1 && movedNodes[0].type !== 'panel')
        {
            const parentId = geneoContainingPanelForNode(movedNodes[0])?.id || null;
            membershipChanged = (movedNodes[0].parentPanelId || null) !== parentId;
            movedNodes[0].parentPanelId = parentId;
        }
    }
    touchGeneographBoard();
    if (['segment', 'waypoint'].includes(stateBefore.kind) && geneoSceneCurrent())
    {
        const bounds = geneoCanvasRuntime.bounds;
        const route = getGeneographConnection(stateBefore.connectionId)?.route;
        if (bounds && route?.waypoints?.every(point => point.x >= bounds.left && point.x <= bounds.right
            && point.y >= bounds.top && point.y <= bounds.bottom))
        {
            refreshGeneographRouteInspector(stateBefore.connectionId);
            const undo = main.querySelector('[data-geneo-undo]');
            const redo = main.querySelector('[data-geneo-redo]');
            if (undo) undo.disabled = !geneoHistoryRuntime.undo.length;
            if (redo) redo.disabled = !geneoHistoryRuntime.redo.length;
            return;
        }
    }
    const canRetainResize = stateBefore.kind === 'resize' && node && node.type !== 'panel';
    const canRetainMoveGroup = stateBefore.kind === 'move-group'
        && (movedNodes.length > 0 || stateBefore.connections.length > 0);
    if ((canRetainResize || canRetainMoveGroup) && geneoSceneCurrent())
    {
        if (geneoGrowCanvasBoundsToContent())
        {
            if (stateBefore.kind === 'resize' && node.type === 'person' && typeof syncGeneographPersonCardTextFit === 'function')
            {
                const stage = main.querySelector('[data-geneo-stage]');
                const card = stage?.querySelector?.(`article[data-geneo-node="${CSS.escape(node.id)}"]`);
                if (card) syncGeneographPersonCardTextFit(stage, state.geneoZoom / 100, [card]);
            }
            refreshGeneographSelection('canvasSelection');
            // A panel that gained or lost members changes only the layer list.
            if (membershipChanged) refreshGeneographSidebarOnly({ listOnly: true });
            if (node && (stateBefore.kind === 'resize' || movedNodes.length === 1))
            {
                const fields = stateBefore.kind === 'resize' ? ['x', 'y', 'width', 'height'] : ['x', 'y'];
                for (const field of fields)
                {
                    const input = main.querySelector(`[data-geneo-layout="${field}"]`);
                    if (input) input.value = Math.round(node[field]);
                }
            }
            const undo = main.querySelector('[data-geneo-undo]');
            const redo = main.querySelector('[data-geneo-redo]');
            if (undo) undo.disabled = !geneoHistoryRuntime.undo.length;
            if (redo) redo.disabled = !geneoHistoryRuntime.redo.length;
            return;
        }
    }
    renderGeneographEditorPreserveScroll();
}

function commitGeneoInlineEdit(
    cancel = false
)
{
    if (typeof appPerf === 'undefined' || !appPerf.geneoAction) return commitGeneoInlineEditWithDiagnosticsBody(cancel);
    return appPerf.geneoAction('edit', () => commitGeneoInlineEditWithDiagnosticsBody(cancel));
}

function commitGeneoInlineEditWithDiagnosticsBody(
    cancel = false
)
{
    const node =
        getGeneographNode(
            state.geneoInlineEditNodeId
        );

    if (!node)
    {
        destroyGeneographRichTextEditor();

        state.geneoInlineEditNodeId =
            null;

        state.geneoInlineEditSelectAll =
            false;

        state.geneoInlineEditSurface =
            'canvas';

        return;
    }

    if (
        isGeneographRichTextNode(
            node
        )
    )
    {
        if (!cancel)
        {
            const activeRuntime =
                geneoRichTextRuntime
                    .nodeId === node.id;

            const nextDelta =
                activeRuntime
                    ? cloneRichTextDelta(
                        geneoRichTextRuntime
                            .draftDelta
                    )
                    : cloneRichTextDelta(
                        node.textDelta
                    );

            const nextText =
                activeRuntime
                    ? String(
                        geneoRichTextRuntime
                            .draftText || ''
                    )
                    : String(
                        node.text || ''
                    );

            // Compare with what the editor opened on so an untouched
            // localized sample text keeps its stored original.
            const changed =
                activeRuntime
                && (
                    geneoNodeDisplayText(node) !== nextText
                    || !richTextDeltasEqual(
                        geneoNodeDisplayDelta(node),
                        nextDelta
                    )
                );

            if (changed)
            {
                geneoPushHistory();

                node.text =
                    nextText;

                node.textDelta =
                    nextDelta;

                node.textFormat =
                    nextDelta
                        ? 'quill-delta-v1'
                        : '';

                touchGeneographBoard();
            }
        }

        destroyGeneographRichTextEditor();
    }
    else
    {
        const input =
            main.querySelector(
                '[data-geneo-inline-input]'
            );

        if (
            !cancel
          && input
        )
        {
            const nextTitle =
                geneoResolveNodeFieldEdit(
                    node,
                    'title',
                    String(input.value ?? '').trim().slice(0, 160)
                );

            if (
                node.title
            !== nextTitle
            )
            {
                geneoPushHistory();

                geneoSetNodeField(node, 'title', nextTitle);

                touchGeneographBoard();
            }
        }
    }

    state.geneoInlineEditNodeId =
        null;

    state.geneoInlineEditSelectAll =
        false;

    state.geneoInlineEditSurface =
        'canvas';

    renderGeneographEditorPreserveScroll();
}

