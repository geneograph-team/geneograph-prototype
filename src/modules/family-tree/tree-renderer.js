function treeRoundedConnector(points, clearance)
{
    if (points.length < 2) return '';
    const point = p => p.x + ' ' + p.y;
    let path = 'M' + point(points[0]);
    for (let i = 1; i < points.length - 1; i++)
    {
        const a = points[i - 1], b = points[i], c = points[i + 1];
        const elbow = (a.x === b.x && b.y === c.y && a.y !== b.y && b.x !== c.x)
            || (a.y === b.y && b.x === c.x && a.x !== b.x && b.y !== c.y);
        const radius = elbow ? Math.min(8, Math.hypot(a.x - b.x, a.y - b.y) / 2,
            Math.hypot(c.x - b.x, c.y - b.y) / 2) : 0;
        const before = { x: b.x + Math.sign(a.x - b.x) * radius, y: b.y + Math.sign(a.y - b.y) * radius };
        const after = { x: b.x + Math.sign(c.x - b.x) * radius, y: b.y + Math.sign(c.y - b.y) * radius };
        path += radius >= 2 && clearance(scenePathBounds([before, b, after]))
            ? ' L' + point(before) + ' Q' + point(b) + ' ' + point(after)
            : ' L' + point(b);
    }
    return path + ' L' + point(points.at(-1));
}

function treeConnectorRouteChains(descriptors)
{
    const groups = new Map();
    const routes = [];
    const partnerOrdinals = new Map();
    for (const descriptor of descriptors)
    {
        const family = descriptor.familyOccurrenceId || descriptor.familyId;
        const key = JSON.stringify([family, descriptor.className]);
        if (descriptor.role === 'partner')
        {
            const ordinal = partnerOrdinals.get(key) || 0;
            partnerOrdinals.set(key, ordinal + 1);
            routes.push({ ...descriptor, key: key + ':partner:' + ordinal });
            continue;
        }
        if (!groups.has(family)) groups.set(family, []);
        groups.get(family).push(descriptor);
    }
    for (const [key, group] of groups)
    {
        const segments = group.flatMap(({ points, className }) => points.slice(1).map((b, i) => ({ a: points[i], b, className })))
            .filter(({ a, b }) => a.x !== b.x || a.y !== b.y);
        const nodes = new Map();
        const edgeClasses = new Map();
        const edgeKey = (a, b) => [a.p.x + ',' + a.p.y, b.p.x + ',' + b.p.y].sort().join('|');
        const edgeClass = (a, b) => edgeClasses.get(edgeKey(a, b));
        const vertex = p =>
        {
            const id = p.x + ',' + p.y;
            if (!nodes.has(id)) nodes.set(id, { p, neighbors: new Set() });
            return nodes.get(id);
        };
        // Split coincident rails at the attachment vertices first. The explicit
        // graph retains degree-three feeds and interior child stems as square Ts.
        for (const { a, b, className } of segments)
        {
            const axis = a.x === b.x ? 'y' : a.y === b.y ? 'x' : null;
            const cross = axis === 'x' ? 'y' : 'x';
            const points = [a, b];
            if (axis)
            {
                for (const segment of segments)
                    for (const p of [segment.a, segment.b])
                        if (p[cross] === a[cross] && p[axis] > Math.min(a[axis], b[axis])
                            && p[axis] < Math.max(a[axis], b[axis])) points.push(p);
                points.sort((p, q) => p[axis] - q[axis]);
            }
            for (let i = 1; i < points.length; i++)
            {
                const left = vertex(points[i - 1]), right = vertex(points[i]);
                if (left === right) continue;
                left.neighbors.add(right);
                right.neighbors.add(left);
                const key = edgeKey(left, right);
                const previous = edgeClasses.get(key);
                edgeClasses.set(key, previous && previous !== className ? 'tree-line descendant' : className);
            }
        }
        const childEndpoints = new Map();
        for (const descriptor of group)
        {
            const endpoint = descriptor.points.at(-1);
            if (endpoint && descriptor.childId)
                childEndpoints.set(endpoint.x + ',' + endpoint.y, descriptor.childId);
        }
        let ordinal = 0;
        function walk(first)
        {
            for (const neighbor of first.neighbors)
            {
                const points = [first.p];
                const className = edgeClass(first, neighbor);
                let previous = first, current = neighbor;
                while (current)
                {
                    previous.neighbors.delete(current);
                    current.neighbors.delete(previous);
                    points.push(current.p);
                    const next = current.junction || current.neighbors.size !== 1 ? null : current.neighbors.values().next().value;
                    previous = current;
                    current = next;
                }
                const childIds = [...new Set([points[0], points.at(-1)]
                    .map(p => childEndpoints.get(p.x + ',' + p.y)).filter(Boolean))];
                routes.push({ ...group[0], className, key: key + ':' + ordinal++, points, childIds });
            }
        }
        for (const node of nodes.values()) node.junction = node.neighbors.size !== 2
            || new Set([...node.neighbors].map(neighbor => edgeClass(node, neighbor))).size !== 1;
        for (const node of nodes.values()) if (node.junction) walk(node);
        for (const node of nodes.values()) walk(node);
    }
    return routes;
}

function treeSceneConnectors(descriptors, obstacles, horizontal = false)
{
    const routes = treeConnectorRouteChains(descriptors);
    const familyOf = route => route.familyOccurrenceId || route.familyId;
    const cross = horizontal ? 'y' : 'x';
    const depth = horizontal ? 'x' : 'y';
    const segments = routes.flatMap(route => route.points.slice(1).map((b, i) =>
        ({ a: route.points[i], b, family: familyOf(route), bounds: scenePathBounds([route.points[i], b]) })));
    const useIndex = typeof createSceneVisibility === 'function';
    const obstacleIndex = useIndex && obstacles.length
        ? createSceneVisibility(obstacles.map((bounds, index) => ({ key: index, bounds })))
        : null;
    const segmentIndex = useIndex && segments.length
        ? createSceneVisibility(segments.map((segment, index) => ({ key: index, segment, bounds: segment.bounds })))
        : null;
    const perpIndex = useIndex && segments.length
        ? createSceneVisibility(segments.filter(s => s.a[cross] === s.b[cross])
            .map((segment, index) => ({ key: index, segment, bounds: segment.bounds })))
        : null;
    const halfGap = TREE_GEOMETRY.connectorLaneGap / 2;
    return routes.map(route =>
    {
        const { points } = route;
        if (route.role === 'partner')
        {
            const dashed = route.className.split(' ').includes('is-separated-or-divorced');
            let dashOffset = null;
            if (dashed && Number.isFinite(route.dashCenter))
            {
                const start = points[0][cross];
                const sign = Math.sign(points.at(-1)[cross] - start);
                const period = TREE_GEOMETRY.partnerDashLength + TREE_GEOMETRY.partnerDashGap;
                const phase = TREE_GEOMETRY.partnerDashLength / 2 - sign * (route.dashCenter - start);
                dashOffset = ((phase % period) + period) % period;
            }
            return { ...route, dashOffset, bounds: scenePathBounds(points) };
        }
        const related = familyOf(route);
        const pieces = [[points[0]]];
        for (let i = 1; i < points.length; i++)
        {
            const a = points[i - 1], b = points[i];
            if (a[depth] === b[depth] && a[cross] !== b[cross])
            {
                const sign = Math.sign(b[cross] - a[cross]);
                const length = Math.abs(b[cross] - a[cross]);
                const perpCandidates = perpIndex
                    ? perpIndex.query(scenePathBounds([a, b])).map(entry => entry.segment)
                    : segments;
                const marks = perpCandidates.filter(s => s.family !== related && s.a[cross] === s.b[cross]
                    && a[depth] > Math.min(s.a[depth], s.b[depth]) && a[depth] < Math.max(s.a[depth], s.b[depth]))
                    .map(s => sign * (s.a[cross] - a[cross]))
                    .filter(d => d > halfGap && d < length - halfGap).sort((x, y) => x - y);
                for (let j = 0; j < marks.length; j++)
                {
                    const start = marks[j] - halfGap;
                    let end = marks[j] + halfGap;
                    while (marks[j + 1] - halfGap <= end) end = marks[++j] + halfGap;
                    pieces.at(-1).push({ ...a, [cross]: a[cross] + sign * start });
                    pieces.push([{ ...a, [cross]: a[cross] + sign * end }]);
                }
            }
            pieces.at(-1).push(b);
        }
        const safe = rect =>
        {
            const hasObstacle = obstacleIndex
                ? obstacleIndex.query(rect).length > 0
                : obstacles.some(box => sceneIntersects(rect, box));
            if (hasObstacle) return false;
            if (segmentIndex)
                return !segmentIndex.query(rect).some(entry => entry.segment.family !== related);
            return !segments.some(segment => segment.family !== related && sceneIntersects(rect, segment.bounds));
        };
        return { ...route, bounds: scenePathBounds(points), d: pieces.map(points => treeRoundedConnector(points, safe)).join(' ') };
    });
}

function createTreeRenderScene(layout)
{
    const cards = layout.positionedPeople.map(person => ({ ...person, key: person.id,
        bounds: sceneRect(person.layoutX, person.layoutY, person.width, person.height) }));
    const placeholders = layout.parentPlaceholders.map(parent => ({ ...parent, key: parent.id,
        bounds: sceneRect(parent.x, parent.y, parent.width, parent.height) }));
    const controls = [...layout.focusControls, ...(layout.parentalControls || [])].map(control => ({ ...control,
        key: control.parentalFamily ? 'parental:' + control.personId : control.personId,
        bounds: sceneRect(control.x, control.y, control.width, control.height) }));
    const collisionBoxes = [...cards, ...placeholders, ...controls].map(node => node.bounds);
    const paths = treeSceneConnectors(layout.connectorDescriptors, collisionBoxes, layout.orientation === 'horizontal');
    for (const path of paths)
    {
        path.segmentBounds = path.points.slice(1).map((end, index) =>
        {
            const bounds = scenePathBounds([path.points[index], end]);
            // A rounded elbow can enter the corner of the former segment box.
            return { left: bounds.left - 10, top: bounds.top - 10, right: bounds.right + 10, bottom: bounds.bottom + 10 };
        });
    }
    const bounds = [...collisionBoxes, ...paths.map(path => path.bounds)].reduce((rect, next) => ({
        left: Math.min(rect.left, next.left), right: Math.max(rect.right, next.right),
        top: Math.min(rect.top, next.top), bottom: Math.max(rect.bottom, next.bottom)
    }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
    const colorFamilies = layout.colorFamilies || [];
    return { cards, placeholders, controls, paths, bounds, colorFamilies, visibility: {
        cards: createSceneVisibility(cards), placeholders: createSceneVisibility(placeholders),
        controls: createSceneVisibility(controls), paths: createSceneVisibility(paths)
    },
        colorFamilyById: new Map(colorFamilies.map(family => [family.id, family])),
        width: layout.stageWidth, height: layout.stageHeight,
        byOccurrence: new Map(cards.map(card => [card.id, card])),
        primaryByPerson: new Map(cards.filter(card => card.primary !== false)
            .map(card => [card.canonicalPersonId || card.id, card])) };
}

function joinTreeHtml(layer, entries, tag, render)
{
    joinSceneChildren(layer, entries, tag)
        .each(function (entry)
        {
            const markup = render(entry);
            if (this.treeMarkup === markup) return;
            const focusedControl = this.contains(document.activeElement) && document.activeElement !== this;
            const template = document.createElement('template');
            template.innerHTML = markup.trim();
            const source = template.content.firstElementChild;
            for (const attribute of [...this.attributes])
                if (!source.hasAttribute(attribute.name)) this.removeAttribute(attribute.name);
            for (const attribute of source.attributes) this.setAttribute(attribute.name, attribute.value);
            if (this.treeInner !== source.innerHTML)
            {
                this.innerHTML = source.innerHTML;
                this.treeInner = source.innerHTML;
                if (focusedControl) this.focus({ preventScroll: true });
            }
            this.treeMarkup = markup;
        });
}

// The tree is one tab stop (#799): the canvas while focus is elsewhere, then the
// focused card or parent slot with its own buttons. Arrow keys move between them.
function treeNodeEntry(scene, id)
{
    return scene.byOccurrence.get(id) || scene.placeholders.find(entry => entry.id === id);
}

function syncTreeTabStops(runtime, focused = document.activeElement)
{
    const { canvas, stage } = runtime;
    const node = stage.contains(focused) ? focused.closest('[data-tree-node]') : null;
    if (node) runtime.currentNodeId = node.dataset.treeNode;
    const current = node
        ? [...stage.querySelectorAll('[data-tree-node="' + CSS.escape(runtime.currentNodeId) + '"]')].flatMap(element =>
            [element, ...element.querySelectorAll('button')])
        : [];
    for (const element of runtime.tabStops || [])
        if (!current.includes(element)) element.tabIndex = -1;
    for (const element of current) element.tabIndex = 0;
    runtime.tabStops = current;
    canvas.tabIndex = node ? -1 : 0;
}

function focusTreeNode(runtime, entry)
{
    const selector = '[data-tree-node="' + CSS.escape(entry.id) + '"]';
    (runtime.cards.querySelector(selector) || runtime.placeholders.querySelector(selector))?.focus({ preventScroll: true });
}

// Tab returns to the card it left, else the selected person, else the focus person.
function enterTreeNodes(runtime)
{
    const { scene, transform, canvas } = runtime;
    if (!scene) return;
    const entry = treeNodeEntry(scene, runtime.currentNodeId) || scene.primaryByPerson.get(state.selectedPersonId)
        || scene.primaryByPerson.get(runtime.focusId) || scene.cards[0];
    if (!entry) return;
    const view = sceneViewport(transform, canvas.clientWidth, canvas.clientHeight, 0);
    const { left, right, top, bottom } = entry.bounds;
    if (left < view.left || right > view.right || top < view.top || bottom > view.bottom) centerTreeOnOccurrence(entry);
    focusTreeNode(runtime, entry);
}

function renderTreeViewport(runtime)
{
    if (!runtime.scene) return;
    const trace = runtime.performanceTrace || runtime.performanceGesture?.trace;
    const started = trace && treePerf.now();
    const { canvas, stage, transform, scene } = runtime;
    const visible = sceneViewport(transform, canvas.clientWidth, canvas.clientHeight);
    const viewport = sceneViewport(transform, canvas.clientWidth, canvas.clientHeight, 96);
    const detail = treeDetailLevel(transform.k);
    // Phones reach card actions through the sheet a tap on the card opens.
    const hideCardActions = transform.k < .30 || window.innerWidth <= BREAKPOINTS.narrow;
    stage.style.transform = 'translate(' + transform.x + 'px, ' + transform.y + 'px) scale(' + transform.k + ')';
    if (hideCardActions)
    {
        const activeAction = document.activeElement?.closest('.card-actions, .person-photo-edit-button');
        if (activeAction && stage.contains(activeAction))
            activeAction.closest('.tree-person-card').focus({ preventScroll: true });
    }
    if (runtime.lastViewportZoom !== transform.k)
    {
        runtime.lastViewportZoom = transform.k;
        syncTreeStageDetail(stage, transform.k, hideCardActions);
        stage.dataset.compactParent = String(transform.k < .76);
        // Add father / Add mother text (15px) drops to plus-only while still about 9px on screen (#725).
        stage.dataset.parentIconOnly = String(transform.k < .60);
        // Focus controls stay until card actions hide; once their label would
        // read below about 7px they become a plain, lighter marker.
        stage.dataset.compactFocus = String(transform.k <= .60);
        stage.style.setProperty('--tree-overview-parent-border-width', 1 / transform.k + 'px');
        stage.style.setProperty('--tree-overview-plus-size', Math.min(94, 15 / transform.k) + 'px');
        (runtime.zoomValueEl ??= runtime.shell.querySelector('.zoom-value')).textContent = Math.round(transform.k * 100) + '%';
    }

    const active = document.activeElement;
    const focusedKey = stage.contains(active) ? active.closest('[data-tree-occurrence-id]')?.dataset.treeOccurrenceId : null;
    const cards = scene.visibility.cards.query(viewport, focusedKey);
    const generation = runtime.contentRevision;
    treePerf.measure(trace, 'cards', () => joinTreeHtml(runtime.cards, cards, 'article', entry =>
    {
        const contentKey = generation + '|' + (state.selectedPersonId === (entry.canonicalPersonId || entry.id));
        if (entry.markupKey !== contentKey)
        {
            entry.markup = renderTreePersonCard(entry);
            entry.markupKey = contentKey;
        }
        return entry.markup;
    }));
    treePerf.measure(trace, 'portraitDemand', () => updateTreePortraits(runtime, visible, detail, 1, trace));
    if (focusedKey && document.activeElement === document.body)
        runtime.cards.querySelector('[data-tree-occurrence-id="' + CSS.escape(focusedKey) + '"]')?.focus({ preventScroll: true });
    const controls = scene.visibility.controls.query(viewport).filter(control => !hideCardActions || control.parentalFamily);
    const placeholders = scene.visibility.placeholders.query(viewport);
    if (active?.matches('.tree-focus-control, .tree-parental-control, .add-parent-card')
        && stage.contains(active) && ![...controls, ...placeholders].some(entry =>
            Number.parseFloat(active.style.left) === entry.bounds.left && Number.parseFloat(active.style.top) === entry.bounds.top))
        canvas.focus({ preventScroll: true });
    treePerf.measure(trace, 'connectors', () =>
    {
        joinTreeHtml(runtime.placeholders, placeholders, 'button', placeholder =>
            renderTreeParentPlaceholder(placeholder, scene.primaryByPerson.get(placeholder.personId)));
        joinTreeHtml(runtime.controls, controls, 'button', control => control.parentalFamily
            ? renderTreeParentalControl(control) : renderTreeFocusControl(control));
        joinSceneChildren(runtime.lines, scene.visibility.paths.query(viewport), 'path')
            .filter(function (path)
            {
                if (this.treePathEntry === path) return false;
                this.treePathEntry = path;
                return true;
            })
            .attr('class', path => path.className).attr('data-tree-family-id', path => path.familyId)
            .attr('data-tree-connection-role', path => path.role)
            .attr('data-tree-family-occurrence-id', path => path.familyOccurrenceId || path.familyId)
            .attr('data-tree-child-id', path => path.childIds?.length === 1 ? path.childIds[0] : null)
            .attr('data-tree-child-ids', path => path.childIds?.length > 1 ? JSON.stringify(path.childIds) : null)
            .attr('stroke-dashoffset', path => path.dashOffset ?? null)
            .attr('d', path => path.d);
    });
    treePerf.measure(trace, 'colors', () => paintTreeColors(runtime));
    syncTreeTabStops(runtime);
    if (trace)
    {
        treePerf.count(trace, 'mountedCards', runtime.cards.children.length);
        treePerf.count(trace, 'mountedPlaceholders', runtime.placeholders.children.length);
        treePerf.count(trace, 'mountedControls', runtime.controls.children.length);
        treePerf.count(trace, 'mountedPaths', runtime.lines.children.length);
        treePerf.span(trace, 'viewport', treePerf.now() - started);
    }
}

// The zoom-dependent card detail of a stage, shared with the relationship diagram.
function syncTreeStageDetail(stage, k, hideCardActions)
{
    const detail = treeDetailLevel(k);
    stage.dataset.detailLevel = detail;
    // At the smallest portrait sizes a single glyph remains recognizable.
    stage.dataset.singleInitial = String(detail === 'thumbnail' && k < .24);
    stage.dataset.labelInitials = String(scenePersonCardUsesInitials(detail, TREE_CARD_W * k));
    stage.dataset.hideFocusBadge = String(hideCardActions);
    stage.dataset.hideCardActions = String(hideCardActions);
    stage.style.setProperty('--tree-overview-connection-width', 1.5 / k + 'px');
    stage.style.setProperty('--tree-overview-name-size', Math.min(104, Math.max(33, 11 / k)) + 'px');
}

// On phones a tap on a person card opens its actions as a bottom sheet,
// in place of the small edit, add and photo buttons on the card.
function openTreeCardActions(personId)
{
    const person = getPerson(personId);
    if (!person) return;
    closeMenu();
    const anchor = () => main.querySelector(`.tree-person-card[data-person-id="${CSS.escape(personId)}"]`);
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover app-action-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', peopleDisplayPersonName(person));
    menu.innerHTML = renderActionMenuGroups([{ items: [
        { action: 'details', text: i18nT('common:modules.details'), icon: icon.inspector },
        { action: 'edit', text: i18nT('tree:card.edit'), icon: icon.edit },
        { action: 'add', text: i18nT('tree:card.addRelative'), icon: icon.plus },
        { action: 'photo', text: i18nT(person.primaryPhotoId && getPhoto(person.primaryPhotoId, { projectId: person.projectId }) ? 'tree:card.changePhoto' : 'tree:card.addPhoto'), icon: icon.camera },
        { action: 'focus', text: i18nT('tree:card.focusPerson'), icon: icon.focus }
    ] }], 'data-tree-card-action');
    document.body.append(menu);
    positionAnchoredActionMenu(menu, anchor());
    menu.addEventListener('click', event =>
    {
        const action = event.target.closest('[data-tree-card-action]')?.dataset.treeCardAction;
        if (!action) return;
        closeMenu();
        if (action === 'details') openMobileSurface('details');
        else if (action === 'edit') openEditPersonModal(personId);
        else if (action === 'add') openRelativePopover(anchor() || main, personId, { focusTreeBranch: false });
        else if (action === 'photo') openPersonPhotoPicker(personId);
        else setTreeFocusPerson(personId);
    });
    bindMenuLifecycle(anchor());
}

function bindTreeRenderer(runtime)
{
    const { shell, controller } = runtime;
    const { signal } = controller;
    shell.addEventListener('click', event =>
    {
        if (event.defaultPrevented || event.target.closest('.tree-inspector')) return;
        const button = event.target.closest('button');
        const card = event.target.closest('.tree-person-card');
        const personId = card?.dataset.personId;
        if (!button)
        {
            if (!personId || event.target.closest('a, input, select, textarea')) return;
            navigateFamilyTreeToPerson(personId, { center: false });
            if (window.innerWidth <= BREAKPOINTS.narrow) openTreeCardActions(personId);
            return;
        }
        if (button.matches('[data-tree-expand-ancestry]'))
        {
            const appearance = runtime.scene?.byOccurrence.get(card?.dataset.treeOccurrenceId);
            if (!appearance?.hasParents || appearance.expanded || !appearance.preferredContext) return;
            const view = treeProjectViewState(runtime.projectId);
            if (document.activeElement === button) view.cardFocusReturn = appearance.id;
            captureTreeCanvasScroll(runtime.projectId);
            (view.ancestryExpansion ??= new Map()).set(personId, appearance.preferredContext);
            renderFamilyTree();
        }
        else if (button.dataset.cardEdit) openEditPersonModal(button.dataset.cardEdit);
        else if (button.dataset.cardAdd && personId)
        {
            if (treeProjectViewState(runtime.projectId).focusPersonId === personId)
                selectVisibleTreePerson(personId, { center: false });
            openRelativePopover(button, personId, { focusTreeBranch: false });
        }
        else if (button.dataset.treeView) setTreeOrientation(button.dataset.treeView);
        else if (button.dataset.treeParentalOccurrence) openTreeParentalFamilies(button, runtime);
        else if (button.dataset.treeCardFocus)
        {
            if (document.activeElement === button) treeProjectViewState(runtime.projectId).cardFocusReturn = button.dataset.treeNode;
            setTreeFocusPerson(button.dataset.treeCardFocus);
        }
        else if (button.dataset.addRelative)
        {
            const target = personById(button.dataset.personId);
            if (!target) return;
            setTreeFocusPerson(target.id);
            const role = button.dataset.addRelative;
            openAddPersonModal({ relativeType: role, personId: target.id });
        }
        else if (button.dataset.zoom === 'home') resetTreeViewportHome();
        else if (button.dataset.zoom === 'fit') fitTreeViewport();
        else if (button.matches('[data-tree-focus-selected]')) focusTreePersonAtFullScale(state.selectedPersonId);
        else if (button.dataset.zoom) zoomTreeViewport(button.dataset.zoom === 'in' ? 1.15 : 1 / 1.15);
        else if (button.matches('[data-tree-fullscreen]')) toggleTreeFullscreen();
        else if (button.matches('[data-tree-person-picker]'))
        {
            event.stopPropagation();
            openTreePersonPicker(button);
        }
        else if (button.matches('[data-tree-settings]')) openTreeSettingsModal();
        else if (button.matches('[data-tree-retry-layout]'))
        {
            disposeTreeElkLayout();
            renderFamilyTree();
        }
    }, { signal });
    runtime.shell.addEventListener('change', event =>
    {
        if (event.target.matches('[data-tree-orientation]')) setTreeOrientation(event.target.value);
    }, { signal });
    runtime.canvas.addEventListener('dblclick', event =>
    {
        const card = event.target.closest('[data-tree-occurrence-id]');
        if (card && !event.target.closest('button, a, input, select, textarea'))
        {
            event.preventDefault();
            setTreeFocusPerson(card.dataset.personId);
        }
    }, { signal });
    runtime.canvas.addEventListener('focus', event =>
    {
        if (runtime.canvas.matches(':focus-visible') && !runtime.stage.contains(event.relatedTarget)) enterTreeNodes(runtime);
    }, { signal });
    runtime.canvas.addEventListener('focusin', () => syncTreeTabStops(runtime), { signal });
    runtime.canvas.addEventListener('focusout', event => syncTreeTabStops(runtime, event.relatedTarget), { signal });
    runtime.canvas.addEventListener('keydown', event =>
    {
        const node = event.target.closest('[data-tree-node]');
        if (!node && event.target !== runtime.canvas) return;
        const entry = node && runtime.scene && treeNodeEntry(runtime.scene, node.dataset.treeNode);
        if (event.target.matches('[data-tree-occurrence-id]'))
        {
            if (['Enter', ' '].includes(event.key))
            {
                event.preventDefault();
                navigateFamilyTreeToPerson(node.dataset.personId, { center: false });
                return;
            }
        }
        else if (event.key === 'Escape' && entry && !event.target.matches('.add-parent-card'))
        {
            event.stopPropagation();
            focusTreeNode(runtime, entry);
        }
        const movement = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }[event.key];
        if (event.key === 'Home') resetTreeViewportHome();
        else if (event.key === '+' || event.key === '=') zoomTreeViewport(1.15);
        else if (event.key === '-') zoomTreeViewport(1 / 1.15);
        else if (movement && runtime.scene)
        {
            if (entry)
            {
                const [dx, dy] = movement;
                let nearest = null, distance = Infinity;
                for (const other of [...runtime.scene.cards, ...runtime.scene.placeholders])
                {
                    const x = (other.bounds.left + other.bounds.right - entry.bounds.left - entry.bounds.right) / 2;
                    const y = (other.bounds.top + other.bounds.bottom - entry.bounds.top - entry.bounds.bottom) / 2;
                    const forward = x * dx + y * dy;
                    const score = forward + 2 * Math.abs(y * dx - x * dy);
                    if (forward > 0 && score < distance) { nearest = other; distance = score; }
                }
                if (nearest)
                {
                    centerTreeOnOccurrence(nearest);
                    focusTreeNode(runtime, nearest);
                }
            }
            else
            {
                const { x, y, k } = runtime.transform;
                setTreeViewport(runtime, x - 64 * movement[0], y - 64 * movement[1], k);
            }
        }
        else return;
        event.preventDefault();
    }, { signal });
}

function updateTreeInspector(runtime, selected)
{
    runtime.workspace.classList.toggle('inspector-collapsed', state.treeInspectorCollapsed);
    const button = runtime.shell.querySelector('[data-tree-person-picker]');
    const name = selected ? treePersonDisplayNames(selected).displayName : '';
    button.querySelector('.tree-control-name').textContent = name;
    button.setAttribute('aria-label', i18nT('tree:toolbar.findPersonNamed', { name }));
    button.title = name;
    const previous = runtime.workspace.querySelector('.tree-inspector');
    const template = document.createElement('template');
    template.innerHTML = renderPersonSidebar(selected?.id, 'tree', selected).trim();
    const next = template.content.firstElementChild;
    if (previous) previous.replaceWith(next);
    else runtime.workspace.append(next);
    bindPersonSidebar(next, 'tree');
}

function treeSceneMatchesView(runtime, projectId, view)
{
    return Boolean(runtime?.scene && runtime.projectId === projectId && runtime.editRevision === prototypeSessionEditRevision
        && runtime.request === treeElkRequest && runtime.request.orientation === view.orientation && runtime.focusId === view.focusPersonId
        && runtime.ancestors === view.ancestorGenerations && runtime.descendants === view.descendantGenerations
        && runtime.cousins === view.showCousins && runtime.preferAdoptiveParents === view.preferAdoptiveParents
        && runtime.parentalFamilyRevision === view.parentalFamilyRevision);
}

function selectVisibleTreePerson(personId, { center })
{
    const runtime = treeRenderRuntime;
    if (!treeSceneMatchesView(runtime, currentFamilyTreeProjectId(), treeProjectViewState())) return false;
    const selected = runtime.scene.primaryByPerson.get(personId);
    if (!selected) return false;
    if (state.selectedPersonId !== personId)
    {
        const previous = state.selectedPersonId;
        appNavigationMarkIntent();
        state.selectedPersonId = personId;
        state.treeInspectorCollapsed = false;
        rememberTreeSelectedPerson(personId, runtime.projectId);
        for (const card of runtime.cards.children)
            if (card.dataset.personId === previous || card.dataset.personId === personId)
                card.classList.toggle('selected', card.dataset.personId === personId);
        updateTreeInspector(runtime, selected);
        appNavigationObserve();
    }
    if (center) centerTreeOnOccurrence(selected);
    return true;
}
