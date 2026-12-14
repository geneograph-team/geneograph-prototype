// The rows of the canvas items list. A canvas can hold thousands of items, so only the rows
// near the visible part are in the page (#930). Every row keeps a known place, which lets
// search, folding, range selection and dragging work with the whole list.

// How far beyond the visible part rows are kept, and how close its edge may come before more are added.
const GENEO_LAYER_LIST_REACH = 700;
const GENEO_LAYER_LIST_MARGIN = 250;
const GENEO_LAYER_LIST_GAP = 2;
const GENEO_LAYER_LIST_PADDING = 6;

// `items` is the whole list in order, `indexes` finds an item by its key, `tops` holds the place
// of every row and `rows` the rows that are in the page. `heights` is measured per kind of row.
const geneoLayerList = {
    items: [], indexes: new Map(), tops: [], rows: new Map(), first: 0, last: -1,
    heights: { plain: 36, detailed: 46, heading: 27 }, kept: null, observer: null
};

function geneoLayerItemKey(entityType, entityId)
{
    return `${entityType}:${entityId}`;
}

function geneoLayerListHas(entityType, entityId)
{
    return geneoLayerList.indexes.has(geneoLayerItemKey(entityType, entityId));
}

function geneoLayerRowKey(element)
{
    const row = element?.closest?.('.geneo-layer-list .geneo-item-block')?.querySelector('[data-geneo-layer], [data-geneo-layer-connection]');
    if (!row) return null;
    return row.dataset.geneoLayer ? geneoLayerItemKey('node', row.dataset.geneoLayer)
        : geneoLayerItemKey('connection', row.dataset.geneoLayerConnection);
}

function geneoLayerItemShape(item)
{
    return item.kind === 'heading' ? 'heading' : item.kind === 'connection' || item.hint ? 'detailed' : 'plain';
}

// Shows new list contents. `keptKey` names the row that had focus before the old ones were removed.
function mountGeneographLayerList(items, keptKey = null)
{
    const view = geneoLayerList;
    Object.assign(view, { items, kept: keptKey, first: 0, last: -1, rows: new Map(),
        indexes: new Map(items.map((item, index) => [geneoLayerItemKey(item.kind, item.id), index])) });
    placeGeneographLayerRows();
    if (!view.observer)
    {
        view.observer = new ResizeObserver(() => syncGeneographLayerList());
        view.observer.observe(sidebar);
        sidebar.addEventListener('scroll', () => syncGeneographLayerList(), { passive: true });
    }
    syncGeneographLayerList();
}

function placeGeneographLayerRows()
{
    const view = geneoLayerList;
    const list = sidebar.querySelector('.geneo-layer-list');
    let top = GENEO_LAYER_LIST_PADDING;
    view.tops = view.items.map(item =>
    {
        const place = top;
        top += view.heights[geneoLayerItemShape(item)] + GENEO_LAYER_LIST_GAP;
        return place;
    });
    list.style.height = view.items.length ? `${top - GENEO_LAYER_LIST_GAP + GENEO_LAYER_LIST_PADDING}px` : '';
    for (const [index, element] of view.rows) element.style.top = `${view.tops[index]}px`;
}

// The last item that starts at or above this distance from the top of the list.
function geneoLayerIndexAt(y)
{
    const { tops, items } = geneoLayerList;
    let low = 0, high = items.length - 1;
    while (low < high)
    {
        const middle = Math.ceil((low + high) / 2);
        if (tops[middle] <= y) low = middle;
        else high = middle - 1;
    }
    return low;
}

// Rows that stay in the page wherever the list is scrolled: the focused row with its neighbours,
// so Tab goes on from it, the row being renamed and the row being dragged.
function geneoKeptLayerRows()
{
    const view = geneoLayerList;
    const rename = state.geneoLayerRename;
    const kept = [geneoLayerRowKey(document.activeElement), view.kept].filter(key => view.indexes.has(key))
        .flatMap(key => [-1, 0, 1].map(step => view.indexes.get(key) + step));
    if (rename) kept.push(view.indexes.get(geneoLayerItemKey(rename.entityType, rename.entityId)));
    if (geneoLayerDrag) kept.push(view.indexes.get(geneoLayerItemKey('node', geneoLayerDrag.sourceId)));
    return kept.filter(index => view.items[index]);
}

function syncGeneographLayerList({ measured = false } = {})
{
    const view = geneoLayerList;
    const list = sidebar.querySelector('.geneo-layer-list');
    if (!list || !view.items.length) return;
    const viewport = sidebar.getBoundingClientRect();
    const origin = list.getBoundingClientRect().top;
    const rangeWithin = reach => [geneoLayerIndexAt(viewport.top - origin - reach), geneoLayerIndexAt(viewport.bottom - origin + reach)];
    const kept = geneoKeptLayerRows();
    const [nearFirst, nearLast] = rangeWithin(GENEO_LAYER_LIST_MARGIN);
    if (nearFirst >= view.first && nearLast <= view.last && kept.every(index => view.rows.has(index))) return;

    [view.first, view.last] = rangeWithin(GENEO_LAYER_LIST_REACH);
    const wanted = new Set(kept);
    for (let index = view.first; index <= view.last; index++) wanted.add(index);
    for (const [index, element] of view.rows)
    {
        if (wanted.has(index)) continue;
        element.remove();
        view.rows.delete(index);
    }
    const order = [...wanted].sort((a, b) => a - b);
    const missing = order.filter(index => !view.rows.has(index));
    const added = document.createElement('div');
    added.innerHTML = missing.map(renderGeneographLayerItem).join('');
    bindGeneographLayerRows(added);
    [...added.children].forEach((element, position) => view.rows.set(missing[position], element));
    let next = list.firstElementChild;
    for (const index of order)
    {
        const element = view.rows.get(index);
        if (element === next) next = next.nextElementSibling;
        else list.insertBefore(element, next);
    }
    syncGeneographLayerListSelection();

    // Fonts and text size decide the real height of a row.
    if (measured) return;
    let changed = false;
    for (const shape of Object.keys(view.heights))
    {
        const sample = order.find(index => geneoLayerItemShape(view.items[index]) === shape
            && !geneoLayerRenameMatches(view.items[index].kind, view.items[index].id));
        const height = sample === undefined ? 0 : view.rows.get(sample).offsetHeight;
        if (!height || height === view.heights[shape]) continue;
        view.heights[shape] = height;
        changed = true;
    }
    if (!changed) return;
    placeGeneographLayerRows();
    syncGeneographLayerList({ measured: true });
}

// Brings the row of an item into the page and returns it.
function geneoLayerRow(entityType, entityId)
{
    const view = geneoLayerList;
    const key = geneoLayerItemKey(entityType, entityId);
    const index = view.indexes.get(key);
    if (index === undefined || !sidebar.querySelector('.geneo-layer-list')) return null;
    view.kept = key;
    syncGeneographLayerList();
    return view.rows.get(index)?.querySelector('.geneo-layer-row') || null;
}

// Updates the rows in the page after the selection or a drag changed.
function syncGeneographLayerListSelection()
{
    const nodes = geneoSelectedNodeIdSet();
    const connections = geneoSelectedConnectionIdSet();
    for (const [index, element] of geneoLayerList.rows)
    {
        const { kind, id, panels } = geneoLayerList.items[index];
        if (kind === 'heading') continue;
        const { classList } = element.querySelector('.geneo-layer-row');
        classList.toggle('selected', (kind === 'node' ? nodes : connections).has(id));
        classList.toggle('in-selected-panel', kind === 'node' && panels.some(panel => nodes.has(panel)));
        classList.toggle('layer-dragging', kind === 'node' && Boolean(geneoLayerDrag?.ids.includes(id)));
    }
}

// Where an object dropped at this height goes. Between rows the nearest allowed item takes it.
function geneoLayerDropTarget(y, drag)
{
    const { items, tops, heights } = geneoLayerList;
    if (!items.length) return null;
    const bottomOf = index => tops[index] + heights[geneoLayerItemShape(items[index])];
    const allowed = item => item?.kind === 'node' && geneoLayerPeerKey(item.node) === drag.key && !drag.ids.includes(item.id);
    const hit = geneoLayerIndexAt(y);
    const over = y >= tops[hit] && y <= bottomOf(hit) ? items[hit] : null;
    let index = over?.kind === 'node' ? hit : over?.owner ? geneoLayerList.indexes.get(geneoLayerItemKey('node', over.owner)) : -1;
    if (index < 0)
    {
        let nearest = Infinity;
        items.forEach((item, position) =>
        {
            if (!allowed(item)) return;
            const distance = Math.max(0, tops[position] - y, y - bottomOf(item.end - 1));
            if (distance < nearest) { nearest = distance; index = position; }
        });
    }
    if (!allowed(items[index])) return null;
    return { index, id: items[index].id, end: items[index].end - 1,
        middle: (tops[index] + bottomOf(index)) / 2, onLine: over?.kind === 'connection' };
}

function renderGeneographLayerItem(index)
{
    const item = geneoLayerList.items[index];
    const row = item.kind === 'heading' ? `<div class="geneo-context-heading">${escapeHtml(geneoText('sidebar.otherConnections'))}</div>`
        : item.kind === 'node' ? renderGeneographNodeRow(item) : renderGeneographConnectionRow(item);
    return `<div class="geneo-item-block" style="top:${geneoLayerList.tops[index]}px">${item.expandable
        ? `<div class="geneo-layer-panel-head" style="--layer-depth:${item.depth}"><button class="geneo-layer-disclosure" type="button" ${item.node.type === 'panel' ? 'data-geneo-collapse-panel' : 'data-geneo-collapse-connections'}="${escapeHtml(item.id)}" aria-label="${escapeHtml(geneoNodeTitle(item.node))}" aria-expanded="${!item.collapsed}">${icon.chevron}</button>${row}</div>`
        : row}</div>`;
}

function renderGeneographNodeRow({ node, depth, hint })
{
    const displayName =
        geneoNodeTitle(node);

    const renaming =
        geneoLayerRenameMatches(
            'node',
            node.id
        );

    return `
      <div
        class="geneo-layer-row"
        style="--layer-depth:${depth}"
        data-geneo-layer-type="${escapeHtml(node.type)}"
        data-geneo-layer="${
            escapeHtml(node.id)
        }"
        draggable="${!renaming && !geneoNodeEffectiveLocked(node)}"
        tabindex="${renaming ? -1 : 0}">
        <span class="geneo-layer-icon">
          ${geneoNodeIcon(node.type)}
        </span>

        ${
            hint
                ? `<span class="geneo-layer-identity">${renderGeneographLayerNameCell('node', node.id, displayName)}<span class="geneo-layer-subtitle" title="${escapeHtml(hint)}">${escapeHtml(hint)}</span></span>`
                : renderGeneographLayerNameCell(
                    'node',
                    node.id,
                    displayName
                )
        }

        <span class="geneo-layer-actions">
          <button class="geneo-layer-toggle" type="button" data-geneo-locate-node="${escapeHtml(node.id)}" ${geneoNodeEffectiveVisible(node) ? '' : 'disabled'} aria-label="${escapeHtml(`${geneoText('sidebar.locateOnCanvas')}: ${displayName}`)}" title="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}">${icon.mapCenter}</button>

        <button
          class="geneo-layer-toggle"
          type="button"
          data-geneo-toggle-visible="${
                escapeHtml(node.id)
            }"
          aria-label="${escapeHtml(`${geneoText(node.visible ? 'objectMenu.actions.hide' : 'objectMenu.actions.show')}: ${displayName}`)}">
          ${
                node.visible
                    ? icon.eye
                    : icon.eyeOff
            }
        </button>

        <button
          class="geneo-layer-toggle"
          type="button"
          data-geneo-toggle-lock="${
                escapeHtml(node.id)
            }"
          aria-label="${escapeHtml(`${geneoText(node.locked ? 'objectMenu.actions.unlock' : 'objectMenu.actions.lock')}: ${displayName}`)}">
          ${
                node.locked
                    ? icon.lock
                    : icon.unlock
            }
        </button>
        </span>
      </div>
    `;
}

function renderGeneographConnectionRow({ connection, depth })
{
    const displayName =
        geneoConnectionLabel(
            connection
        );

    const renaming =
        geneoLayerRenameMatches(
            'connection',
            connection.id
        );

    return `
  <div
    class="geneo-layer-row"
    style="--layer-depth:${depth}"
    draggable="false"
    data-geneo-layer-connection="${
        escapeHtml(connection.id)
    }"
    tabindex="${renaming ? -1 : 0}">
    <span class="geneo-layer-icon">
      ${icon.link}
    </span>

    <span class="geneo-layer-identity">
      ${renderGeneographLayerNameCell('connection', connection.id, displayName)}
      <span class="geneo-layer-subtitle" title="${escapeHtml(geneoDefaultConnectionLabel(connection))}">${escapeHtml(normalizeGeneographLayerName(connection.name) ? geneoDefaultConnectionLabel(connection) : geneoConnectionKindLabel(connection))}</span>
    </span>
    <span class="geneo-layer-paint-status" data-geneo-connection-paint-status ${connection.visible === false || geneoEffectiveConnectionStyle(connection).line.enabled ? 'hidden' : ''}>${escapeHtml(geneoText('sidebar.noStroke'))}</span>
    <span class="geneo-layer-actions">
      <button class="geneo-layer-toggle" type="button" data-geneo-locate-connection="${escapeHtml(connection.id)}" ${geneoConnectionEffectiveVisible(connection) ? '' : 'disabled'} aria-label="${escapeHtml(`${geneoText('sidebar.locateOnCanvas')}: ${displayName}`)}" title="${escapeHtml(geneoText('sidebar.locateOnCanvas'))}">${icon.mapCenter}</button>
      <button class="geneo-layer-toggle" type="button" data-geneo-toggle-connection-visible="${escapeHtml(connection.id)}" aria-label="${escapeHtml(`${geneoText(connection.visible === false ? 'objectMenu.actions.show' : 'objectMenu.actions.hide')}: ${displayName}`)}" title="${escapeHtml(geneoText(connection.visible === false ? 'objectMenu.actions.show' : 'objectMenu.actions.hide'))}">${connection.visible === false ? icon.eyeOff : icon.eye}</button>
    </span>
  </div>
`;
}
