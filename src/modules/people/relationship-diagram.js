/* ---------- Relationship diagram: how two people are related (#744) ---------- */

// The Family Tree's card size and the gaps that hold the step labels, in pixels.
const RELATIONSHIP_DIAGRAM_GRID = Object.freeze({ width: TREE_CARD_W, height: TREE_CARD_H, gapX: 200, gapY: 112 });

// Zoom limits and the step of the zoom buttons. The smallest scale reaches the tree cards'
// last detail level; a longer line that needs less to fit lowers it.
const RELATIONSHIP_DIAGRAM_ZOOM = Object.freeze({ min: .1, max: 1.8, step: 1.15 });

// The pair shown in People › Relationships; the first person starts as the default person.
const relationshipViewState = { projectId: '', fromId: '', toId: '', line: 0 };

function relationshipDiagramText(key, values)
{
    return peopleText(`relationshipDiagram.${key}`, values);
}

function relationshipDiagramPerson(personId, projectId = currentProjectId())
{
    return projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.get(personId) || null;
}

function relationshipDiagramName(person)
{
    return peopleDisplayPersonName(person) || unknownPersonName(person);
}

// How the second person is related to the first: { closest, lines }.
function relationshipDiagramPair(fromId, toId, projectId = currentProjectId())
{
    return projectRelationshipLines(acquireProjectReadModel(projectId), fromId, toId);
}

// One step's arrow text: who the person reached is to the one before.
function relationshipDiagramStepLabel(step)
{
    if (!step.label) return '';
    if (step.move !== 'partner') return formatKinshipLabel(step.label);
    const words = peopleText(`relationships.kinship.chain.partner.${step.label.partnerStatus}.${step.label.gender}`);
    return words.charAt(0).toLocaleUpperCase(state.language || undefined) + words.slice(1);
}

// Each line's second row: the shared ancestors of a blood line, or the route of any other
// line, followed by its steps. Routes that read the same also name their first shared
// ancestors, so every line in the list can be told apart.
function relationshipDiagramLineDetails(lines)
{
    const through = line =>
    {
        const common = line.steps.find(step => step.common?.length)?.common || [];
        if (!common.length) return '';
        const names = new Intl.ListFormat(state.language || undefined, { type: 'conjunction' })
            .format(common.map(id => relationshipDiagramName(relationshipDiagramPerson(id) || getPerson(id))));
        return relationshipDiagramText('through', { names });
    };
    const routes = lines.map(line => line.chain.length > 1 ? formatKinshipChain(kinshipDescriptor({ chain: line.chain })) : '');
    return lines.map((line, index) =>
    {
        const repeated = routes[index] && routes.some((route, other) => other !== index && route === routes[index]
            && formatKinshipLabel(lines[other].descriptor) === formatKinshipLabel(line.descriptor));
        return [routes[index], !routes[index] || repeated ? through(line) : '',
            relationshipDiagramText('steps', { count: line.steps.length - 1 })].filter(Boolean).join(' · ');
    });
}

// Cards on a grid: up and down keep the column, every other step moves one column right,
// so a line never crosses itself. Shared parents sit above a sibling step.
function relationshipDiagramLayout(line)
{
    let column = 0;
    let row = 0;
    const cards = [];
    const arrows = [];
    const couples = [];
    for (const step of line.steps)
    {
        const from = { column, row };
        if (step.move === 'up') row++;
        else if (step.move === 'down') row--;
        else if (step.move) column++;
        cards.push({ step, column, row });
        if (!step.move) continue;
        arrows.push({ from, to: { column, row }, step });
        if (step.move === 'sibling')
            couples.push({ column: from.column, row: from.row + 1, ids: step.common, caption: step.caption, sibling: cards.length - 1 });
    }
    return { cards, arrows, couples, cousins: relationshipDiagramCousins(cards, couples) };
}

// Below a sibling bar, the two cards one generation down are first cousins, two down second
// cousins, and so on, while every link on both sides is biological. When the arch's two ends
// are such a pair, their label says what the arch's caption would; otherwise the caption
// moves to the row below the last pair.
function relationshipDiagramCousins(cards, couples)
{
    const biological = step => step.label?.lineage === 'biological';
    const cousins = [];
    for (const couple of couples)
    {
        const index = couple.sibling;
        const side = (direction, move) =>
        {
            let depth = 0;
            while (cards[index + direction * (depth + 1)]?.step.move === move) depth++;
            return depth;
        };
        const left = side(-1, 'up');
        const right = side(1, 'down');
        let pairs = 0;
        if (biological(cards[index].step))
            while (pairs < Math.min(left, right) && biological(cards[index - 1 - pairs].step) && biological(cards[index + 1 + pairs].step))
            {
                pairs++;
                cousins.push({ column: cards[index - 1].column, row: cards[index].row - pairs, cousin: pairs });
            }
        if (pairs && pairs === left && pairs === right) couple.caption = null;
        couple.captionRow = cards[index].row - pairs - 1;
    }
    return cousins;
}

function relationshipDiagramDates(person)
{
    return scenePersonCardDates(person.birth, person.death, person.livingStatus, state.language, true, person.gender).join(' ');
}

// A Family Tree card without its actions and badges. The line's two ends look selected.
function renderRelationshipDiagramCard(personId, { end = false, extra = '' } = {})
{
    const record = relationshipDiagramPerson(personId) || getPerson(personId);
    const person = { ...record, birthFact: record?.birth, deathFact: record?.death, status: record?.livingStatus };
    const dates = treeCardDatePresentation(person.birthFact, person.deathFact, person.status, state.language, false, person.gender);
    const photoAvatar = getPhoto(personPrimaryPhotoId(record), { projectId: record?.projectId || '' })
        ? renderPersonAvatar(record, 'tree-avatar', { element: 'span' }) : '';
    return `<button class="tree-person-card${end ? ' selected' : ''}" type="button" data-relationship-person="${escapeHtml(personId)}"
        aria-label="${escapeHtml([extra, treePersonDisplayNames(person).displayName, ...dates].filter(Boolean).join(', '))}">
        ${renderTreePersonCardFace(person, { inline: true, photoAvatar })}
      </button>`;
}

// The line as an arch, drawn with the Family Tree's neutral connectors: the climb to the
// shared parents on the left, the descent to the second person on the right, and partner and
// step links across. Shared parents sit as a couple above a sibling bar. Each step is named
// in a label beside its connector. The cards are an ordered list, so the line reads in
// order; narrow containers show that list as a vertical chain.
function renderRelationshipDiagram(line)
{
    const { width, height, gapX, gapY } = RELATIONSHIP_DIAGRAM_GRID;
    const { cards, arrows, couples, cousins } = relationshipDiagramLayout(line);
    const top = Math.max(...cards.map(card => card.row), ...couples.map(couple => couple.row));
    const bottom = Math.min(...cards.map(card => card.row));
    const columns = Math.max(...cards.map(card => card.column)) + 1;
    const x = column => column * (width + gapX);
    const y = row => (top - row) * (height + gapY);
    const paths = [];
    const labels = [];
    const label = (text, left, top, placement) => labels.push(
        `<span class="relationship-diagram-step-label is-${placement}" style="left:${left}px;top:${top}px">${escapeHtml(text)}</span>`);
    for (const couple of couples)
    {
        const coupleY = y(couple.row);
        const left = x(couple.column);
        const middle = left + width + gapX / 2;
        const bar = coupleY + height + gapY / 2;
        const childY = y(couple.row - 1);
        const [first, second] = [left + width / 2, x(couple.column + 1) + width / 2];
        // The couple's line and stem meet the bar in square Ts; the bar's ends turn as in the tree.
        const stem = couple.ids.length > 1
            ? `M${left + width} ${coupleY + height / 2}H${x(couple.column + 1)}M${middle} ${coupleY + height / 2}`
            : `M${middle} ${coupleY + height}`;
        const siblings = treeRoundedConnector([{ x: first, y: childY }, { x: first, y: bar }, { x: second, y: bar }, { x: second, y: childY }], () => true);
        paths.push(`<path class="relationship-diagram-connector" d="${stem}V${bar}${siblings}"/>`);
        if (couple.caption)
            labels.push(`<span class="relationship-diagram-caption" style="left:${middle}px;top:${y(couple.captionRow) + height / 2}px">${escapeHtml(formatKinshipLabel(couple.caption))}</span>`);
    }
    // Cousin pairs are named in the gap between their two cards, with no connector.
    for (const { column, row, cousin } of cousins)
        labels.push(`<span class="relationship-diagram-caption" style="left:${x(column) + width + gapX / 2}px;top:${y(row) + height / 2}px">${escapeHtml(formatKinshipCousinPair(cousin))}</span>`);
    for (const { from, to, step } of arrows)
    {
        const text = relationshipDiagramStepLabel(step);
        if (step.move === 'sibling')
        {
            // The sibling bar is the connector; its label hangs under the bar's middle.
            label(text, x(from.column) + width + gapX / 2, y(from.row) - gapY / 2, 'below');
            continue;
        }
        if (from.column === to.column)
        {
            const centerX = x(from.column) + width / 2;
            const start = to.row > from.row ? y(from.row) : y(from.row) + height;
            const end = to.row > from.row ? y(to.row) + height : y(to.row);
            paths.push(`<path class="relationship-diagram-connector" d="M${centerX} ${start}V${end}"/>`);
            label(text, centerX, (start + end) / 2, 'beside');
        }
        else
        {
            const centerY = y(from.row) + height / 2;
            const start = x(from.column) + width;
            const end = x(to.column);
            paths.push(`<path class="relationship-diagram-connector${step.move === 'step' ? ' is-step' : ''}" d="M${start} ${centerY}H${end}"/>`);
            label(text, (start + end) / 2, centerY, 'above');
        }
    }
    const last = cards.length - 1;
    const pathItems = cards.map(({ step, column, row }, index) =>
    {
        const stepText = relationshipDiagramStepLabel(step);
        return `<li class="relationship-path-item${step.move === 'partner' || step.move === 'step' ? ' is-link' : ''}" style="--relationship-x:${x(column)}px;--relationship-y:${y(row)}px">
            ${stepText ? `<span class="relationship-path-step">${escapeHtml(stepText)}</span>` : ''}
            ${renderRelationshipDiagramCard(step.id, { end: index === 0 || index === last, extra: stepText })}
          </li>`;
    }).join('');
    const coupleCards = couples.flatMap(couple => couple.ids.map((id, index) =>
    {
        const left = couple.ids.length > 1 ? x(couple.column + index) : x(couple.column) + (width + gapX) / 2;
        return `<div class="relationship-common-card" style="--relationship-x:${left}px;--relationship-y:${y(couple.row)}px">
            ${renderRelationshipDiagramCard(id, { extra: relationshipDiagramText('commonAncestor') })}
          </div>`;
    })).join('');
    const canvasWidth = columns * width + (columns - 1) * gapX;
    const canvasHeight = (top - bottom) * (height + gapY) + height;
    const zoomButton = (action, label, glyph) =>
        `<button class="zoom-button" type="button" data-relationship-zoom="${action}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${glyph}</button>`;
    return `<div class="relationship-diagram has-color-fill" style="--relationship-width:${canvasWidth}px;--relationship-height:${canvasHeight}px">
        <div class="relationship-diagram-zoom">
          ${zoomButton('out', relationshipDiagramText('zoomOut'), icon.zoomOut)}
          <span class="zoom-value" data-relationship-zoom-value aria-live="polite">100%</span>
          ${zoomButton('in', relationshipDiagramText('zoomIn'), icon.zoomIn)}
          ${zoomButton('fit', relationshipDiagramText('fit'), icon.home)}
        </div>
        <div class="relationship-diagram-scroll">
          <div class="relationship-diagram-canvas tree-stage">
            <svg class="relationship-diagram-lines" width="${canvasWidth}" height="${canvasHeight}" aria-hidden="true" focusable="false">${paths.join('')}</svg>
            <div class="relationship-diagram-labels" aria-hidden="true">${labels.join('')}</div>
            ${coupleCards}
            <ol class="relationship-path" aria-label="${escapeHtml(relationshipDiagramText('pathLabel'))}">${pathItems}</ol>
          </div>
        </div>
      </div>`;
}

// Zoom with the wheel, a pinch or the buttons, and pan by dragging, as in the Family Tree.
// The cards change detail with the zoom as they do there, in the tree's neutral color.
// The diagram opens fitted to its frame, never above 100%, and keeps fitting as the frame
// resizes until it is zoomed or panned. A narrow frame shows the chain, always in full
// detail, and turns this off.
function bindRelationshipDiagramZoom(root)
{
    const diagram = root.querySelector('.relationship-diagram');
    const viewport = diagram?.querySelector('.relationship-diagram-scroll');
    if (!viewport) return;
    const canvas = viewport.querySelector('.relationship-diagram-canvas');
    const value = diagram.querySelector('[data-relationship-zoom-value]');
    const { min, max, step } = RELATIONSHIP_DIAGRAM_ZOOM;
    const chained = () => getComputedStyle(diagram.querySelector('.relationship-diagram-zoom')).display === 'none';
    const projectId = currentProjectId();
    setTreePaletteTones(diagram, treeColorSettings(projectId, treeProjectViewState(projectId)).palette, ['neutral']);
    for (const card of canvas.querySelectorAll('.tree-person-card')) paintTreeCardColors(card, { fill: 'neutral', outline: 'neutral' });
    createTreeIdentityNameFitter(canvas);
    let fitted = true;
    const apply = transform =>
    {
        syncTreeStageDetail(canvas, chained() ? 1 : transform.k, true);
        canvas.style.setProperty('--relationship-pan-x', `${transform.x}px`);
        canvas.style.setProperty('--relationship-pan-y', `${transform.y}px`);
        canvas.style.setProperty('--relationship-zoom', transform.k);
        value.textContent = `${Math.round(transform.k * 100)}%`;
    };
    const behavior = d3.zoom()
        .scaleExtent([min, max])
        .clickDistance(5)
        .touchable(() => true)
        .filter(event => !event.button && !chained() && !event.target.closest('.relationship-diagram-zoom')
            && (!event.ctrlKey || event.type === 'wheel'))
        .on('start', event =>
        {
            if (event.sourceEvent && event.sourceEvent.type !== 'wheel') viewport.classList.add('is-panning');
        })
        .on('zoom', event =>
        {
            if (event.sourceEvent) fitted = false;
            apply(event.transform);
        })
        .on('end', () => viewport.classList.remove('is-panning'));
    const selection = d3.select(viewport).call(behavior).on('dblclick.zoom', null);
    const fit = () =>
    {
        const { x, y, k } = sceneFit(sceneRect(0, 0, canvas.offsetWidth, canvas.offsetHeight),
            viewport.clientWidth, viewport.clientHeight, { margin: 32, bottom: SCENE_ZOOM_BAR_SPACE, maxScale: 1 });
        behavior.scaleExtent([Math.min(min, k), max]);
        selection.call(behavior.transform, d3.zoomIdentity.translate(x, y).scale(k));
        fitted = true;
    };
    const zoomBy = factor => selection.call(behavior.scaleBy, factor, [viewport.clientWidth / 2, viewport.clientHeight / 2]);
    diagram.querySelector('.relationship-diagram-zoom').addEventListener('click', event =>
    {
        const action = event.target.closest('[data-relationship-zoom]')?.dataset.relationshipZoom;
        if (action === 'in') { fitted = false; zoomBy(step); }
        else if (action === 'out') { fitted = false; zoomBy(1 / step); }
        else if (action === 'fit') fit();
    });
    fit();
    new ResizeObserver(() =>
    {
        if (!viewport.isConnected) return;
        if (fitted) fit();
        else apply(d3.zoomTransform(viewport));
    }).observe(viewport);
}

function renderRelationshipDiagramLineList(lines, selected)
{
    const details = relationshipDiagramLineDetails(lines);
    return `<ol class="relationship-lines">${lines.map((line, index) => `<li>
        <button class="relationship-line${index === selected ? ' is-selected' : ''}" type="button" data-relationship-line="${index}" aria-pressed="${index === selected}">
          <span class="relationship-line-number" aria-hidden="true">${index + 1}</span>
          <span class="relationship-line-copy"><strong>${escapeHtml(formatKinshipLabel(line.descriptor))}</strong><small>${escapeHtml(details[index])}</small></span>
        </button>
      </li>`).join('')}</ol>`;
}

// The line switcher: previous and next, the current line, and the full list in a menu.
// The modal's compact form folds All lines into the current line, which opens the menu.
function renderRelationshipDiagramLineBar(lines, selected, { compact = false } = {})
{
    if (lines.length < 2) return '';
    const current = relationshipDiagramText('lineOf', { index: selected + 1, count: lines.length });
    const step = direction => {
        const next = direction > 0;
        return `<button class="relationship-line-switch${next ? ' is-next' : ''}" type="button" data-relationship-line-step="${next ? 1 : -1}"
          aria-label="${escapeHtml(relationshipDiagramText(next ? 'nextLine' : 'previousLine'))}" ${(next ? selected < lines.length - 1 : selected) ? '' : 'disabled'}>${icon.chevron}</button>`;
    };
    const panel = `<div class="relationship-lines-panel" id="relationshipDiagramLines" hidden>${renderRelationshipDiagramLineList(lines, selected)}</div>`;
    if (compact) return `<div class="relationship-line-bar is-compact">
        <div class="relationship-line-switcher" role="group" aria-label="${escapeHtml(relationshipDiagramText('lines'))}">
          ${step(-1)}
          <button class="relationship-lines-toggle" type="button" data-relationship-lines-toggle aria-expanded="false" aria-controls="relationshipDiagramLines"
            aria-label="${escapeHtml(`${current}, ${relationshipDiagramText('allLines')}`)}" title="${escapeHtml(relationshipDiagramText('allLines'))}">
            <span>${escapeHtml(current)}</span>${icon.chevron}
          </button>
          ${step(1)}
        </div>
        ${panel}
      </div>`;
    return `<div class="relationship-line-bar">
        <div class="relationship-line-switcher" role="group" aria-label="${escapeHtml(relationshipDiagramText('lines'))}">
          ${step(-1)}
          <span aria-live="polite">${escapeHtml(current)}</span>
          ${step(1)}
        </div>
        <button class="button secondary relationship-lines-toggle" type="button" data-relationship-lines-toggle aria-expanded="false" aria-controls="relationshipDiagramLines">
          <span>${escapeHtml(relationshipDiagramText('allLines'))}</span>${icon.chevron}
        </button>
        ${panel}
      </div>`;
}

// Opens and closes the All lines menu; Escape and a click outside close it. Escape is
// caught on the window first, so in the modal it closes the menu and not the modal.
function bindRelationshipLineMenu(root)
{
    const toggle = root.querySelector('[data-relationship-lines-toggle]');
    const panel = root.querySelector('#relationshipDiagramLines');
    if (!toggle || !panel) return;
    const onKeydown = event =>
    {
        if (!panel.isConnected) window.removeEventListener('keydown', onKeydown, true);
        if (event.key !== 'Escape' || !panel.isConnected) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpen(false);
        toggle.focus({ preventScroll: true });
    };
    const setOpen = open =>
    {
        toggle.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
        if (open) window.addEventListener('keydown', onKeydown, true);
        else window.removeEventListener('keydown', onKeydown, true);
    };
    toggle.addEventListener('click', () =>
    {
        setOpen(panel.hidden);
        if (!panel.hidden) panel.querySelector('.relationship-line.is-selected')?.focus({ preventScroll: true });
    });
    root.addEventListener('click', event =>
    {
        if (!panel.hidden && !panel.contains(event.target) && !toggle.contains(event.target)) setOpen(false);
    });
    // Choosing a line re-renders the view or modal; drop the listener with the old menu.
    panel.addEventListener('click', event =>
    {
        if (event.target.closest('[data-relationship-line]')) window.removeEventListener('keydown', onKeydown, true);
    }, true);
}

function renderRelationshipDiagramIdentity(person, subline, isDefault)
{
    return `<div class="relationship-identity">
        ${renderPersonAvatar(person, 'relationship-identity-avatar', { element: 'span' })}
        <span class="relationship-identity-copy">
          <strong data-user-content>${escapeHtml(relationshipDiagramName(person))}</strong>
          ${subline ? `<small>${isDefault ? `<span class="relationship-identity-star" aria-hidden="true">${icon.star}</span>` : ''}${escapeHtml(subline)}</small>` : ''}
        </span>
      </div>`;
}

/* ---------- Modal, opened from the relationship label ---------- */

function openRelationshipDiagramModal(fromId, toId, { line = 0, focus = '' } = {})
{
    const projectId = currentProjectId();
    const from = relationshipDiagramPerson(fromId, projectId);
    const to = relationshipDiagramPerson(toId, projectId);
    if (!from || !to)
    {
        showToast(peopleText('common.personRecordNotFound'));
        return;
    }
    const { closest, lines } = relationshipDiagramPair(fromId, toId, projectId);
    const selected = Math.min(Math.max(line, 0), Math.max(lines.length - 1, 0));
    const fromIsDefault = fromId === peopleReferenceId(projectId);
    // The selected line's relationship, so the label always matches the diagram.
    const descriptor = lines[selected]?.descriptor || closest;
    const label = descriptor ? formatKinshipLabel(descriptor) : relationshipDiagramText('notRelatedShort');
    // One row: the two people, then the line switcher, Open in Relationships and Close.
    // The controls take a second row only when the people leave them no room.
    const openLabel = relationshipDiagramText('openInView');
    openModal(`<div class="modal relationship-diagram-modal" role="dialog" aria-modal="true" aria-labelledby="relationshipDiagramTitle">
        <div class="modal-header relationship-modal-header">
          <h2 id="relationshipDiagramTitle" class="relationship-modal-title">${escapeHtml(relationshipDiagramText('title'))}</h2>
          <div class="relationship-modal-bar">
            <div class="relationship-modal-people">
              ${renderRelationshipDiagramIdentity(from, fromIsDefault ? peopleText('relationships.kinship.defaultPerson') : '', fromIsDefault)}
              <button class="relationship-swap" type="button" data-relationship-swap aria-label="${escapeHtml(relationshipDiagramText('swap'))}" title="${escapeHtml(relationshipDiagramText('swap'))}">${icon.swap}</button>
              ${renderRelationshipDiagramIdentity(to, label, false)}
            </div>
            <div class="relationship-modal-tools">
              ${renderRelationshipDiagramLineBar(lines, selected, { compact: true })}
              <button class="relationship-open-view" type="button" data-relationship-open-view aria-label="${escapeHtml(openLabel)}" title="${escapeHtml(openLabel)}">${icon.route}</button>
            </div>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body relationship-modal-body">
          ${lines.length ? renderRelationshipDiagram(lines[selected])
            : `<p class="relationship-empty">${escapeHtml(relationshipDiagramText('notRelated', { from: relationshipDiagramName(from), to: relationshipDiagramName(to) }))}</p>`}
        </div>
      </div>`);
    const modal = modalBackdrop.querySelector('.relationship-diagram-modal');
    const reopen = (changes, focusSelector) =>
        openRelationshipDiagramModal(changes.fromId || fromId, changes.toId || toId, { line: changes.line ?? selected, focus: focusSelector });
    bindRelationshipLineMenu(modal);
    bindRelationshipDiagramZoom(modal);
    modal.addEventListener('click', event =>
    {
        const target = event.target.closest('button');
        if (!target || !modal.contains(target)) return;
        if (target.matches('[data-relationship-swap]')) reopen({ fromId: toId, toId: fromId, line: 0 }, '[data-relationship-swap]');
        else if (target.matches('[data-relationship-line-step]'))
            reopen({ line: selected + Number(target.dataset.relationshipLineStep) }, `[data-relationship-line-step="${target.dataset.relationshipLineStep}"]`);
        else if (target.matches('[data-relationship-line]'))
            reopen({ line: Number(target.dataset.relationshipLine) }, '[data-relationship-lines-toggle]');
        else if (target.matches('[data-relationship-open-view]'))
        {
            closeModal();
            openPeopleRelationshipView(fromId, toId, selected);
        }
        else if (target.matches('[data-relationship-person]'))
        {
            closeModal();
            openPeopleProfileFromRow(target.dataset.relationshipPerson);
        }
    });
    // Focus stays on the control used, or on the other line arrow once this one is disabled.
    const focusTarget = focus && (modal.querySelector(`${focus}:not(:disabled)`)
        || (focus.includes('line-step') && modal.querySelector('[data-relationship-line-step]:not(:disabled)')));
    if (focusTarget) focusTarget.focus({ preventScroll: true });
}

// The label under a person's name opens the diagram from the default person to them.
document.addEventListener('click', event =>
{
    const trigger = event.target instanceof Element ? event.target.closest('[data-relationship-diagram]') : null;
    if (!trigger) return;
    event.preventDefault();
    openRelationshipDiagramModal(peopleReferenceId(), trigger.dataset.relationshipDiagram);
});

/* ---------- People › Relationships ---------- */

function openPeopleRelationshipView(fromId, toId, line = 0)
{
    appNavigationMarkIntent();
    Object.assign(relationshipViewState, { projectId: currentProjectId(), fromId, toId, line });
    clearPeopleSelection();
    state.peopleView = 'directory';
    state.peopleSide = 'relationships';
    navigateToProjectModule(currentProjectId(), 'People');
}

function syncRelationshipViewState(projectId)
{
    if (relationshipViewState.projectId !== projectId)
        Object.assign(relationshipViewState, { projectId, fromId: peopleReferenceId(projectId), toId: '', line: 0 });
    for (const key of ['fromId', 'toId'])
        if (relationshipViewState[key] && !relationshipDiagramPerson(relationshipViewState[key], projectId)) relationshipViewState[key] = '';
}

// A search result: the avatar, the full name and the years. Without a
// recorded birth or death there is only the name.
function renderRelationshipViewOption({ person })
{
    const name = relationshipDiagramName(person);
    const dated = [person.birth, person.death].some(date => ['known', 'unparsed'].includes(normalizeGenealogyDateInput(date).state));
    const years = dated ? relationshipDiagramDates(person) : '';
    return `${renderPersonAvatar(person, 'relationship-identity-avatar', { element: 'span', attrs: 'aria-hidden="true"' })}
        <span class="relationship-card-copy"><strong title="${escapeHtml(name)}" data-user-content>${escapeHtml(name)}</strong>${years ? `<small>${escapeHtml(years)}</small>` : ''}</span>`;
}

function relationshipViewPicker(key, label, value, options)
{
    return {
        schema: [{
            key, label, control: 'combobox', layout: 'full', searchOnly: true, personSearch: true,
            placeholder: relationshipDiagramText('searchPeople'), defaultValue: '', getOptions: options,
            renderSelectedIdentity: (id, name) => sharedFilterPersonIdentity(getPerson(id), name),
            renderOptionIdentity: renderRelationshipViewOption
        }],
        values: { [key]: value },
        prefix: `relationship-view-${key}`
    };
}

// A chosen person shows as a tile; removing them turns the slot into a person search.
function renderRelationshipViewSlot(key, picker, personId, projectId)
{
    const role = relationshipDiagramText(key === 'from' ? 'firstPerson' : 'secondPerson');
    const person = personId && relationshipDiagramPerson(personId, projectId);
    if (!person) return `<div class="relationship-view-slot is-search" data-relationship-slot="${key}">${renderSharedFilterFields(picker)}</div>`;
    const name = relationshipDiagramName(person);
    return `<div class="relationship-view-slot relationship-person-tile" data-relationship-slot="${key}">
        ${renderPersonAvatar(person, 'relationship-identity-avatar', { element: 'span' })}
        <span class="relationship-person-tile-copy"><small>${escapeHtml(role)}</small><strong data-user-content>${escapeHtml(name)}</strong></span>
        <button class="relationship-person-clear" type="button" data-relationship-clear="${key}"
          aria-label="${escapeHtml(relationshipDiagramText('removePerson', { name }))}" title="${escapeHtml(relationshipDiagramText('removePerson', { name }))}">${icon.close}</button>
      </div>`;
}

function renderRelationshipViewMessage(title, body, extra = '')
{
    return `<div class="relationship-view-empty"><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p>${extra}</div>`;
}

// People to compare with the chosen one: recently viewed first, then the project's own order.
function renderRelationshipViewSuggestions(chosenId, projectId)
{
    const people = new Set([...treeRecentPeople(projectId), ...projectPeopleIndex(acquireProjectReadModel(projectId)).eligible.slice(0, 7)]
        .map(person => person.id));
    people.delete(chosenId);
    return `<div class="relationship-view-suggestions" role="group" aria-label="${escapeHtml(relationshipDiagramText('suggestions'))}">
        ${[...people].slice(0, 6).map(id => relationshipDiagramPerson(id, projectId)).filter(Boolean).map(person =>
            `<button class="button secondary" type="button" data-relationship-suggest="${escapeHtml(person.id)}">${renderPersonAvatar(person, 'relationship-identity-avatar', { element: 'span' })}<span data-user-content>${escapeHtml(relationshipDiagramName(person))}</span></button>`).join('')}
      </div>`;
}

function renderPeopleRelationshipView({ focus = '' } = {})
{
    const projectId = currentProjectId();
    syncRelationshipViewState(projectId);
    const { fromId, toId } = relationshipViewState;
    let options = null;
    const personOptions = () => options ||= projectPeopleIndex(acquireProjectReadModel(projectId)).eligible.map(person =>
        ({ value: person.id, label: relationshipDiagramName(person), person, recordKind: 'person', records: [person] }));
    const fromPicker = relationshipViewPicker('from', relationshipDiagramText('firstPerson'), fromId, personOptions);
    const toPicker = relationshipViewPicker('to', relationshipDiagramText('secondPerson'), toId, personOptions);
    const pair = fromId && toId && fromId !== toId ? relationshipDiagramPair(fromId, toId, projectId) : null;
    const lines = pair?.lines || [];
    const selected = Math.min(relationshipViewState.line, Math.max(lines.length - 1, 0));
    relationshipViewState.line = selected;
    let result;
    if (!fromId || !toId) result = renderRelationshipViewMessage(relationshipDiagramText('pickTitle'), relationshipDiagramText('pickBody'),
        renderRelationshipViewSuggestions(fromId || toId, projectId));
    else if (fromId === toId) result = renderRelationshipViewMessage(relationshipDiagramText('samePersonTitle'), relationshipDiagramText('samePersonBody'));
    else if (!lines.length) result = renderRelationshipViewMessage(relationshipDiagramText('notRelatedShort'), relationshipDiagramText('notRelated',
        { from: relationshipDiagramName(relationshipDiagramPerson(fromId, projectId)), to: relationshipDiagramName(relationshipDiagramPerson(toId, projectId)) }));
    else result = renderRelationshipDiagram(lines[selected]);
    // The selected line's relationship on the left, both people in the center and the line
    // switcher on the right. Narrow pages move the people, then the switcher, to rows of
    // their own.
    main.innerHTML = `<section class="relationship-view" aria-label="${escapeHtml(relationshipDiagramText('viewTitle'))}">
        <header class="relationship-view-head">
          ${lines.length ? `<p class="relationship-view-label" aria-live="polite">${escapeHtml(formatKinshipLabel(lines[selected].descriptor))}</p>` : ''}
          <div class="relationship-view-pair">
            ${renderRelationshipViewSlot('from', fromPicker, fromId, projectId)}
            <button class="relationship-swap" type="button" data-relationship-view-swap aria-label="${escapeHtml(relationshipDiagramText('swap'))}" title="${escapeHtml(relationshipDiagramText('swap'))}">${icon.swap}</button>
            ${renderRelationshipViewSlot('to', toPicker, toId, projectId)}
          </div>
          ${lines.length > 1 ? `<div class="relationship-view-outcome">${renderRelationshipDiagramLineBar(lines, selected)}</div>` : ''}
        </header>
        <div class="relationship-view-result" aria-live="polite">${result}</div>
      </section>`;
    const view = main.querySelector('.relationship-view');
    const rerender = focusSelector => renderPeopleRelationshipView({ focus: focusSelector });
    for (const [key, picker] of [['from', fromPicker], ['to', toPicker]])
    {
        if (!view.querySelector(`[data-relationship-slot="${key}"].is-search`)) continue;
        bindSharedFilterFields(view, { ...picker, onChange: next =>
        {
            relationshipViewState[`${key}Id`] = next[key] || '';
            relationshipViewState.line = 0;
            rerender(`[data-relationship-clear="${key}"]`);
        } });
    }
    bindRelationshipLineMenu(view);
    bindRelationshipDiagramZoom(view);
    view.addEventListener('click', event =>
    {
        const target = event.target.closest('button');
        if (!target) return;
        if (target.matches('[data-relationship-view-swap]'))
        {
            Object.assign(relationshipViewState, { fromId: toId, toId: fromId, line: 0 });
            rerender('[data-relationship-view-swap]');
        }
        else if (target.matches('[data-relationship-suggest]'))
        {
            const key = fromId ? 'to' : 'from';
            relationshipViewState[`${key}Id`] = target.dataset.relationshipSuggest;
            relationshipViewState.line = 0;
            rerender(`[data-relationship-clear="${key}"]`);
        }
        else if (target.matches('[data-relationship-clear]'))
        {
            relationshipViewState[`${target.dataset.relationshipClear}Id`] = '';
            relationshipViewState.line = 0;
            rerender(`[data-relationship-slot="${target.dataset.relationshipClear}"] input`);
        }
        else if (target.matches('[data-relationship-line-step]'))
        {
            relationshipViewState.line = selected + Number(target.dataset.relationshipLineStep);
            rerender(`[data-relationship-line-step="${target.dataset.relationshipLineStep}"]`);
        }
        else if (target.matches('[data-relationship-line]'))
        {
            relationshipViewState.line = Number(target.dataset.relationshipLine);
            rerender('[data-relationship-lines-toggle]');
        }
        else if (target.matches('[data-relationship-person]')) openPeopleProfileFromRow(target.dataset.relationshipPerson);
    });
    // Opening the page without a pair starts in the missing person's search.
    const active = document.activeElement;
    if (!focus && (!fromId || !toId) && (!active || active === document.body || sidebar.contains(active)))
        focus = `[data-relationship-slot="${fromId ? 'to' : 'from'}"] input`;
    const focusTarget = focus && (view.querySelector(`${focus}:not(:disabled)`)
        || (focus.includes('line-step') && view.querySelector('[data-relationship-line-step]:not(:disabled)')));
    if (focusTarget) focusTarget.focus({ preventScroll: true });
}
