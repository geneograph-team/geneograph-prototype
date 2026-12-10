/* ---------- Relationship diagram: how two people are related (#744) ---------- */

// Card size and the gaps that hold the step labels, in pixels.
const RELATIONSHIP_DIAGRAM_GRID = Object.freeze({ width: 176, height: 68, gapX: 112, gapY: 52 });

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
        if (step.move === 'sibling') couples.push({ column: from.column, row: from.row + 1, ids: step.common, caption: step.caption });
    }
    return { cards, arrows, couples };
}

function renderRelationshipDiagramCard(personId, className, extra = '')
{
    const person = relationshipDiagramPerson(personId) || getPerson(personId);
    const name = relationshipDiagramName(person);
    const dates = person ? scenePersonCardDates(person.birth, person.death, person.livingStatus, state.language, true).join(' ') : '';
    return `<button class="relationship-card ${className}" type="button" data-relationship-person="${escapeHtml(personId)}"
        aria-label="${escapeHtml([extra, name, dates].filter(Boolean).join(', '))}">
        ${renderPersonAvatar(person, 'relationship-card-avatar', { element: 'span' })}
        <span class="relationship-card-copy"><strong data-user-content>${escapeHtml(name)}</strong>${dates ? `<small>${escapeHtml(dates)}</small>` : ''}</span>
      </button>`;
}

// The line as an arch: the climb to the shared ancestors on the left, the descent to the
// second person on the right, and partner and step links across. The cards are an ordered
// list, so the line reads in order; narrow containers show that list as a vertical chain.
function renderRelationshipDiagram(line)
{
    const { width, height, gapX, gapY } = RELATIONSHIP_DIAGRAM_GRID;
    const { cards, arrows, couples } = relationshipDiagramLayout(line);
    const top = Math.max(...cards.map(card => card.row), ...couples.map(couple => couple.row));
    const bottom = Math.min(...cards.map(card => card.row));
    const columns = Math.max(...cards.map(card => card.column)) + 1;
    const x = column => column * (width + gapX);
    const y = row => (top - row) * (height + gapY);
    const paths = [];
    const labels = [];
    for (const couple of couples)
    {
        const coupleY = y(couple.row);
        const left = x(couple.column);
        const middle = left + width + gapX / 2;
        const bar = coupleY + height + gapY / 2;
        paths.push(`<path class="relationship-diagram-bracket" d="${couple.ids.length > 1 ? `M${left + width} ${coupleY + height / 2}H${x(couple.column + 1)}M${middle} ${coupleY + height / 2}` : `M${middle} ${coupleY + height}`}V${bar}M${left + width / 2} ${y(couple.row - 1)}V${bar}H${x(couple.column + 1) + width / 2}V${y(couple.row - 1)}"/>`);
        labels.push(`<span class="relationship-diagram-note" style="left:${middle}px;top:${coupleY - 12}px">${escapeHtml(relationshipDiagramText('commonAncestors'))}</span>`);
        if (couple.caption)
            labels.push(`<span class="relationship-diagram-caption" style="left:${middle}px;top:${y(couple.row - 2) + height / 2}px">${escapeHtml(formatKinshipLabel(couple.caption))}</span>`);
    }
    for (const { from, to, step } of arrows)
    {
        const dashed = step.move === 'partner' || step.move === 'step';
        let path;
        let labelX;
        let labelY;
        if (from.column === to.column)
        {
            const centerX = x(from.column) + width / 2;
            const start = to.row > from.row ? y(from.row) : y(from.row) + height;
            const end = to.row > from.row ? y(to.row) + height : y(to.row);
            path = `M${centerX} ${start}V${end + (end > start ? -3 : 3)}`;
            labelX = centerX;
            labelY = (start + end) / 2;
        }
        else
        {
            const centerY = y(from.row) + height / 2;
            const start = x(from.column) + width;
            const end = x(to.column);
            path = `M${start} ${centerY}H${end - 3}`;
            labelX = (start + end) / 2;
            labelY = centerY - 12;
        }
        paths.push(`<path class="relationship-diagram-arrow${dashed ? ' is-link' : ''}" d="${path}" marker-end="url(#relationshipDiagramArrowhead)"/>`);
        labels.push(`<span class="relationship-diagram-step-label" style="left:${labelX}px;top:${labelY}px">${escapeHtml(relationshipDiagramStepLabel(step))}</span>`);
    }
    const last = cards.length - 1;
    const pathItems = cards.map(({ step, column, row }, index) =>
    {
        const stepText = relationshipDiagramStepLabel(step);
        const role = index === 0 ? '' : index === last ? 'is-target' : '';
        return `<li class="relationship-path-item${step.move === 'partner' || step.move === 'step' ? ' is-link' : ''}" style="--relationship-x:${x(column)}px;--relationship-y:${y(row)}px">
            ${stepText ? `<span class="relationship-path-step">${escapeHtml(stepText)}</span>` : ''}
            ${renderRelationshipDiagramCard(step.id, `${index === 0 ? 'is-start' : ''} ${role}`.trim(), stepText)}
          </li>`;
    }).join('');
    const coupleCards = couples.flatMap(couple => couple.ids.map((id, index) =>
    {
        const left = couple.ids.length > 1 ? x(couple.column + index) : x(couple.column) + (width + gapX) / 2;
        return `<div class="relationship-common-card" style="--relationship-x:${left}px;--relationship-y:${y(couple.row)}px">
            ${renderRelationshipDiagramCard(id, 'is-common', relationshipDiagramText('commonAncestor'))}
          </div>`;
    })).join('');
    const canvasWidth = columns * width + (columns - 1) * gapX;
    const canvasHeight = (top - bottom) * (height + gapY) + height;
    return `<div class="relationship-diagram">
        <div class="relationship-diagram-scroll">
          <div class="relationship-diagram-canvas" style="--relationship-width:${canvasWidth}px;--relationship-height:${canvasHeight}px">
            <svg class="relationship-diagram-lines" width="${canvasWidth}" height="${canvasHeight}" aria-hidden="true" focusable="false">
              <defs><marker id="relationshipDiagramArrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>
              ${paths.join('')}
            </svg>
            <div class="relationship-diagram-labels" aria-hidden="true">${labels.join('')}</div>
            ${coupleCards}
            <ol class="relationship-path" aria-label="${escapeHtml(relationshipDiagramText('pathLabel'))}">${pathItems}</ol>
          </div>
        </div>
      </div>`;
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

// The modal's line bar: previous and next, the current line, and the full list on demand.
function renderRelationshipDiagramLineBar(lines, selected, listOpen)
{
    if (lines.length < 2) return '';
    const line = lines[selected];
    return `<div class="relationship-line-bar">
        <div class="relationship-line-switcher" role="group" aria-label="${escapeHtml(relationshipDiagramText('lines'))}">
          <button class="relationship-line-switch" type="button" data-relationship-line-step="-1" aria-label="${escapeHtml(relationshipDiagramText('previousLine'))}" ${selected ? '' : 'disabled'}>${icon.chevron}</button>
          <span aria-live="polite">${escapeHtml(relationshipDiagramText('lineOf', { index: selected + 1, count: lines.length }))}</span>
          <button class="relationship-line-switch is-next" type="button" data-relationship-line-step="1" aria-label="${escapeHtml(relationshipDiagramText('nextLine'))}" ${selected < lines.length - 1 ? '' : 'disabled'}>${icon.chevron}</button>
        </div>
        <p class="relationship-line-current"><strong>${escapeHtml(formatKinshipLabel(line.descriptor))}</strong> · ${escapeHtml(relationshipDiagramLineDetails(lines)[selected])}</p>
        <button class="button secondary relationship-lines-toggle" type="button" data-relationship-lines-toggle aria-expanded="${listOpen}" aria-controls="relationshipDiagramLines">
          <span>${escapeHtml(relationshipDiagramText('allLines'))}</span>${icon.chevron}
        </button>
      </div>
      <div class="relationship-lines-panel" id="relationshipDiagramLines" ${listOpen ? '' : 'hidden'}>${renderRelationshipDiagramLineList(lines, selected)}</div>`;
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

function openRelationshipDiagramModal(fromId, toId, { line = 0, listOpen = false, focus = '' } = {})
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
    const chain = formatKinshipChain(closest);
    const label = closest ? formatKinshipLabel(closest) + (chain ? ` · ${chain}` : '') : relationshipDiagramText('notRelatedShort');
    openModal(`<div class="modal relationship-diagram-modal" role="dialog" aria-modal="true" aria-labelledby="relationshipDiagramTitle">
        <div class="modal-header relationship-modal-header">
          <div class="relationship-modal-heading">
            <h2 id="relationshipDiagramTitle" class="relationship-modal-title">${escapeHtml(relationshipDiagramText('title'))}</h2>
            <div class="relationship-modal-people">
              ${renderRelationshipDiagramIdentity(from, fromIsDefault ? peopleText('relationships.kinship.defaultPerson') : '', fromIsDefault)}
              <button class="relationship-swap" type="button" data-relationship-swap aria-label="${escapeHtml(relationshipDiagramText('swap'))}" title="${escapeHtml(relationshipDiagramText('swap'))}">${icon.swap}</button>
              ${renderRelationshipDiagramIdentity(to, label, false)}
              <button class="button secondary relationship-open-view" type="button" data-relationship-open-view>
                ${icon.kinship}<span>${escapeHtml(relationshipDiagramText('openInView'))}</span>
              </button>
            </div>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
        </div>
        <div class="modal-body relationship-modal-body">
          ${lines.length ? `${renderRelationshipDiagramLineBar(lines, selected, listOpen)}${renderRelationshipDiagram(lines[selected])}`
            : `<p class="relationship-empty">${escapeHtml(relationshipDiagramText('notRelated', { from: relationshipDiagramName(from), to: relationshipDiagramName(to) }))}</p>`}
        </div>
      </div>`);
    const modal = modalBackdrop.querySelector('.relationship-diagram-modal');
    const reopen = (changes, focusSelector) =>
        openRelationshipDiagramModal(changes.fromId || fromId, changes.toId || toId,
            { line: changes.line ?? selected, listOpen: changes.listOpen ?? listOpen, focus: focusSelector });
    modal.addEventListener('click', event =>
    {
        const target = event.target.closest('button');
        if (!target || !modal.contains(target)) return;
        if (target.matches('[data-relationship-swap]')) reopen({ fromId: toId, toId: fromId, line: 0 }, '[data-relationship-swap]');
        else if (target.matches('[data-relationship-line-step]'))
            reopen({ line: selected + Number(target.dataset.relationshipLineStep) }, `[data-relationship-line-step="${target.dataset.relationshipLineStep}"]`);
        else if (target.matches('[data-relationship-line]'))
            reopen({ line: Number(target.dataset.relationshipLine), listOpen: false }, '[data-relationship-lines-toggle]');
        else if (target.matches('[data-relationship-lines-toggle]'))
        {
            const open = target.getAttribute('aria-expanded') !== 'true';
            target.setAttribute('aria-expanded', String(open));
            modal.querySelector('#relationshipDiagramLines').hidden = !open;
            listOpen = open;
        }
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
        Object.assign(relationshipViewState, { projectId, fromId: '', toId: '', line: 0 });
    if (!relationshipDiagramPerson(relationshipViewState.fromId, projectId))
        relationshipViewState.fromId = peopleReferenceId(projectId);
    if (!relationshipDiagramPerson(relationshipViewState.toId, projectId)) relationshipViewState.toId = '';
}

function relationshipViewPicker(key, label, value, options)
{
    return {
        schema: [{
            key, label, control: 'combobox', layout: 'full', searchOnly: true, personSearch: true,
            placeholder: relationshipDiagramText('searchPeople'), defaultValue: '', getOptions: options,
            renderSelectedIdentity: (id, name) => sharedFilterPersonIdentity(getPerson(id), name)
        }],
        values: { [key]: value },
        prefix: `relationship-view-${key}`
    };
}

function renderPeopleRelationshipResult(projectId)
{
    const { fromId, toId } = relationshipViewState;
    if (!toId || !fromId)
        return `<div class="relationship-view-empty"><strong>${escapeHtml(relationshipDiagramText('pickTitle'))}</strong><p>${escapeHtml(relationshipDiagramText('pickBody'))}</p></div>`;
    if (toId === fromId)
        return `<div class="relationship-view-empty"><strong>${escapeHtml(relationshipDiagramText('samePersonTitle'))}</strong><p>${escapeHtml(relationshipDiagramText('samePersonBody'))}</p></div>`;
    const from = relationshipDiagramPerson(fromId, projectId);
    const to = relationshipDiagramPerson(toId, projectId);
    const { closest, lines } = relationshipDiagramPair(fromId, toId, projectId);
    if (!lines.length)
        return `<div class="relationship-view-empty"><strong>${escapeHtml(relationshipDiagramText('notRelatedShort'))}</strong><p>${escapeHtml(relationshipDiagramText('notRelated', { from: relationshipDiagramName(from), to: relationshipDiagramName(to) }))}</p></div>`;
    const selected = Math.min(relationshipViewState.line, lines.length - 1);
    const chain = formatKinshipChain(closest);
    return `<div class="relationship-view-summary">
          <h2 class="relationship-view-label">${escapeHtml(formatKinshipLabel(closest))}</h2>
          <p>${escapeHtml([chain, lines.length > 1 ? relationshipDiagramText('lineCount', { count: lines.length }) : ''].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="relationship-view-body${lines.length > 1 ? '' : ' is-single'}">
          ${lines.length > 1 ? `<section class="relationship-view-lines" aria-label="${escapeHtml(relationshipDiagramText('lines'))}">
            <h3>${escapeHtml(relationshipDiagramText('lines'))}</h3>
            ${renderRelationshipDiagramLineList(lines, selected)}
          </section>` : ''}
          ${renderRelationshipDiagram(lines[selected])}
        </div>`;
}

function renderPeopleRelationshipView()
{
    const projectId = currentProjectId();
    syncRelationshipViewState(projectId);
    let options = null;
    const personOptions = () => options ||= projectPeopleIndex(acquireProjectReadModel(projectId)).eligible.map(person =>
        ({ value: person.id, label: relationshipDiagramName(person), person, recordKind: 'person', records: [person] }));
    const fromPicker = relationshipViewPicker('from', relationshipDiagramText('firstPerson'), relationshipViewState.fromId, personOptions);
    const toPicker = relationshipViewPicker('to', relationshipDiagramText('secondPerson'), relationshipViewState.toId, personOptions);
    main.innerHTML = `<section class="relationship-view" aria-labelledby="relationshipViewTitle">
        <header class="app-review-head">
          <div class="app-review-title-wrap">
            <h1 class="app-page-title" id="relationshipViewTitle">${escapeHtml(relationshipDiagramText('viewTitle'))}</h1>
            <p class="app-review-title-meta"><span>${escapeHtml(relationshipDiagramText('viewSubtitle'))}</span></p>
          </div>
        </header>
        <div class="relationship-view-pickers">
          <div class="relationship-view-picker">${renderSharedFilterFields(fromPicker)}</div>
          <button class="relationship-swap" type="button" data-relationship-view-swap aria-label="${escapeHtml(relationshipDiagramText('swap'))}" title="${escapeHtml(relationshipDiagramText('swap'))}">${icon.swap}</button>
          <div class="relationship-view-picker">${renderSharedFilterFields(toPicker)}</div>
        </div>
        <div class="relationship-view-result" aria-live="polite">${renderPeopleRelationshipResult(projectId)}</div>
      </section>`;
    const view = main.querySelector('.relationship-view');
    const result = view.querySelector('.relationship-view-result');
    const refresh = () => { result.innerHTML = renderPeopleRelationshipResult(projectId); };
    bindSharedFilterFields(view, { ...fromPicker, onChange: next =>
    {
        relationshipViewState.fromId = next.from || '';
        relationshipViewState.line = 0;
        refresh();
    } });
    bindSharedFilterFields(view, { ...toPicker, onChange: next =>
    {
        relationshipViewState.toId = next.to || '';
        relationshipViewState.line = 0;
        refresh();
    } });
    view.addEventListener('click', event =>
    {
        const target = event.target.closest('button');
        if (!target) return;
        if (target.matches('[data-relationship-view-swap]'))
        {
            const { fromId, toId } = relationshipViewState;
            Object.assign(relationshipViewState, { fromId: toId, toId: fromId, line: 0 });
            renderPeopleRelationshipView();
            main.querySelector('[data-relationship-view-swap]')?.focus({ preventScroll: true });
        }
        else if (target.matches('[data-relationship-line]'))
        {
            relationshipViewState.line = Number(target.dataset.relationshipLine);
            refresh();
            result.querySelector(`[data-relationship-line="${relationshipViewState.line}"]`)?.focus({ preventScroll: true });
        }
        else if (target.matches('[data-relationship-person]')) openPeopleProfileFromRow(target.dataset.relationshipPerson);
    });
}
