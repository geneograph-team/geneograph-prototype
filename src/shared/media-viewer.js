// Shared media viewer (#909): the one window for Albums photos and Archive images. It browses
// the list it was opened from, pans by default and tags people only on request, creates a
// person beside the image and offers to link a new or unlinked person to the family at once.
// Callers describe each image with an item; Albums and Archive keep their own saving rules.
//
// Item: { id, projectId, kind: 'photo' | 'file', title(), subtitle(), caption(), src(),
//   personIds(), region(personId), savePeople(ids), saveRegion(personId, region),
//   candidates(selectedIds, query) -> { shown, total }, text: { label, hint, read(), save(value) },
//   refreshOwner(), thumbnail(element), forgetThumbnail(element),
//   primaryPhoto?: { isPrimary(person), set(person), clear(person) } }

const MEDIA_VIEWER_STRIP_SLOT = 76;
const MEDIA_VIEWER_ZOOM_LIMIT = 8;
let mediaViewerShowAreas = true;
let mediaViewerSession = null;

function mediaViewerText(key, options)
{
    return i18nT('shared:mediaViewer.' + key, options);
}

function mediaViewerPersonLinked(personId)
{
    return getParents(personId).length > 0 || getChildren(personId).length > 0
        || getPartnerRelationships(personId).length > 0;
}

function openMediaViewer({ items, index = 0, start = 'view', personId = '', onClose = null, dock = null } = {})
{
    if (!items?.length) return;
    mediaViewerSession?.dispose();
    const entryFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const session = {
        items,
        index: Math.max(0, Math.min(items.length - 1, index)),
        tab: 'people', tool: 'pan', step: 'list', selectedId: '', editingArea: false, editRegion: null,
        draft: null, query: '', link: null, createdId: '', status: '',
        view: { scale: 1, x: 0, y: 0, mode: 'fit' }, drag: null, pointers: new Map(), pinch: null,
        space: false, imageError: false, hotId: '', disposed: false, dispose: null
    };
    mediaViewerSession = session;
    const item = () => session.items[session.index];
    const person = id => {
        const found = getPerson(id);
        return found && !found.deleted && found.projectId === item().projectId ? found : null;
    };
    const taggedIds = () => item().personIds().filter(id => person(id));
    const regionFor = id => session.editingArea && id === session.selectedId && session.editRegion
        ? session.editRegion : normalizeFaceRegion(item().region(id));
    const flowLocked = () => session.step === 'new' || session.step === 'link';
    const where = () => mediaViewerText(item().kind === 'photo' ? 'onThisPhoto' : 'onThisFile');

    openModal(`<div class="modal media-viewer" data-modal-keep-on-backdrop role="dialog" aria-modal="true" aria-labelledby="mediaViewerTitle">
        <div class="modal-header media-viewer-header">
          <div class="media-viewer-heading"><h2 id="mediaViewerTitle" data-user-content></h2><p data-mv-subtitle></p></div>
          <div class="media-viewer-position">
            <button class="button ghost icon-button" type="button" data-mv-previous aria-label="${escapeHtml(mediaViewerText('previous'))}" title="${escapeHtml(mediaViewerText('previous'))}">${icon.arrow}</button>
            <span data-mv-count aria-live="polite"></span>
            <button class="button ghost icon-button media-viewer-next" type="button" data-mv-next aria-label="${escapeHtml(mediaViewerText('next'))}" title="${escapeHtml(mediaViewerText('next'))}">${icon.arrow}</button>
          </div>
          <button class="close-button" type="button" data-close aria-label="${escapeHtml(mediaViewerText('close'))}">${icon.close}</button>
        </div>
        <div class="media-viewer-body">
          <nav class="media-viewer-strip" data-mv-strip aria-label="${escapeHtml(mediaViewerText('images'))}"><div data-mv-track></div></nav>
          <section class="media-viewer-view" aria-label="${escapeHtml(mediaViewerText('image'))}">
            <div class="media-viewer-stage" data-mv-stage tabindex="-1">
              <div class="media-viewer-plane" data-mv-plane><img alt="" draggable="false"><div class="media-viewer-regions" data-mv-regions></div></div>
              <p class="media-viewer-image-error" data-mv-error role="alert" hidden>${escapeHtml(mediaViewerText('imageError'))}</p>
            </div>
            <div class="media-viewer-bar" role="toolbar" aria-label="${escapeHtml(mediaViewerText('imageTools'))}">
              <div class="media-viewer-bar-start">
                <button class="button secondary" type="button" data-mv-areas title="${escapeHtml(mediaViewerText('areas'))}">${icon.eye}<span>${escapeHtml(mediaViewerText('areas'))}</span></button>
                <button class="button ghost" type="button" data-mv-zoom="fit" title="${escapeHtml(mediaViewerText('fit'))}">${icon.imageFit}<span>${escapeHtml(mediaViewerText('fit'))}</span></button>
                <button class="button ghost" type="button" data-mv-zoom="width" title="${escapeHtml(mediaViewerText('fitWidth'))}">${icon.imageFitWidth}<span>${escapeHtml(mediaViewerText('fitWidth'))}</span></button>
              </div>
              <div class="media-viewer-zoom-group">
                <button class="button ghost icon-button" type="button" data-mv-zoom="out" aria-label="${escapeHtml(mediaViewerText('zoomOut'))}" title="${escapeHtml(mediaViewerText('zoomOut'))}">${icon.zoomOut}</button>
                <output data-mv-percent>100%</output>
                <button class="button ghost icon-button" type="button" data-mv-zoom="in" aria-label="${escapeHtml(mediaViewerText('zoomIn'))}" title="${escapeHtml(mediaViewerText('zoomIn'))}">${icon.zoomIn}</button>
              </div>
              <button class="button secondary" type="button" data-mv-pan title="${escapeHtml(mediaViewerText('pan'))}">${icon.pan}<span>${escapeHtml(mediaViewerText('pan'))}</span></button>
            </div>
          </section>
          <aside class="media-viewer-side">
            <div class="media-viewer-tabs" role="tablist">
              <button type="button" role="tab" id="mediaViewerPeopleTab" data-mv-tab="people" aria-controls="mediaViewerPanel">${escapeHtml(mediaViewerText('people'))}</button>
              <button type="button" role="tab" id="mediaViewerTextTab" data-mv-tab="text" aria-controls="mediaViewerPanel"></button>
            </div>
            <div class="media-viewer-panel" id="mediaViewerPanel" role="tabpanel" data-mv-panel></div>
          </aside>
        </div>
        <div class="modal-footer media-viewer-footer">
          <div class="media-viewer-footer-text"><p class="media-viewer-caption" data-mv-caption data-user-content></p><span class="media-viewer-hint" data-mv-hint aria-live="polite"></span></div>
          <span class="media-viewer-status" data-mv-status role="status"></span>
          <div class="media-viewer-actions" data-mv-actions></div>
        </div>
      </div>`);

    const modal = modalBackdrop.querySelector('.media-viewer');
    if (!modal) return;
    const releaseDock = dock?.mount(modal);
    const stage = modal.querySelector('[data-mv-stage]');
    const plane = modal.querySelector('[data-mv-plane]');
    const image = plane.querySelector('img');
    const regionsLayer = modal.querySelector('[data-mv-regions]');
    const panel = modal.querySelector('[data-mv-panel]');
    const strip = modal.querySelector('[data-mv-strip]');
    const track = modal.querySelector('[data-mv-track]');

    // Image geometry: the plane is sized in pixels so area outlines stay sharp at every zoom.
    const fitScale = mode => {
        if (!image.naturalWidth || !image.naturalHeight) return 1;
        const width = Math.max(1, stage.clientWidth - 32);
        const height = Math.max(1, stage.clientHeight - 32);
        return mode === 'width' ? width / image.naturalWidth : Math.min(width / image.naturalWidth, height / image.naturalHeight);
    };
    const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
    const place = () => {
        const view = session.view;
        if (!image.naturalWidth) return;
        if (view.mode !== 'manual') view.scale = fitScale(view.mode);
        const width = image.naturalWidth * view.scale;
        const height = image.naturalHeight * view.scale;
        view.x = width <= stage.clientWidth ? (stage.clientWidth - width) / 2 : clamp(view.x, stage.clientWidth - width, 0);
        view.y = height <= stage.clientHeight ? (stage.clientHeight - height) / 2 : clamp(view.y, stage.clientHeight - height, 0);
        Object.assign(plane.style, { left: view.x + 'px', top: view.y + 'px', width: width + 'px', height: height + 'px' });
        modal.querySelector('[data-mv-percent]').textContent = Math.round(view.scale * 100) + '%';
    };
    const zoomAt = (factor, clientX, clientY) => {
        const view = session.view;
        if (!image.naturalWidth) return;
        const bounds = stage.getBoundingClientRect();
        const cx = clientX === undefined ? bounds.width / 2 : clientX - bounds.left;
        const cy = clientY === undefined ? bounds.height / 2 : clientY - bounds.top;
        const fit = fitScale('fit');
        const next = clamp(view.scale * factor, fit, Math.max(fit * MEDIA_VIEWER_ZOOM_LIMIT, 2));
        view.x = cx - (cx - view.x) * next / view.scale;
        view.y = cy - (cy - view.y) * next / view.scale;
        view.scale = next;
        view.mode = 'manual';
        place();
    };
    const imagePoint = event => {
        const rect = plane.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
    };
    const insideImage = point => point && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
    const pixel = () => ({ width: 1 / Math.max(1, image.naturalWidth || 1), height: 1 / Math.max(1, image.naturalHeight || 1) });

    const renderRegions = () => {
        const draft = session.draft ? `<span class="media-viewer-region is-draft" style="${regionStyle(session.draft)}"></span>` : '';
        regionsLayer.innerHTML = taggedIds().map(id => {
            const region = regionFor(id);
            if (!region) return '';
            const name = escapeHtml(personDisplayName(person(id)));
            const selected = id === session.selectedId;
            const editing = selected && session.editingArea;
            const classes = ['media-viewer-region', selected && 'is-selected', editing && 'is-editing', id === session.hotId && 'is-hot',
                !mediaViewerShowAreas && !selected && id !== session.hotId && 'is-concealed'].filter(Boolean).join(' ');
            return `<span class="${classes}" data-mv-region="${escapeHtml(id)}" style="${regionStyle(region)}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${editing ? escapeHtml(mediaViewerText('areaOf', { name: personDisplayName(person(id)) })) : name}"><span class="media-viewer-region-name" data-user-content>${name}</span>${editing ? '<span class="media-viewer-region-handle" data-mv-resize aria-hidden="true"></span>' : ''}</span>`;
        }).join('') + draft + renderAreaActions();
    };
    // Keep (✓) and discard (✕) sit beside the area being marked, clear of its name and resize
    // corner: to its right, or to its left near the right edge. Discard puts back the area the
    // person had before marking began.
    const renderAreaActions = () => {
        const id = session.selectedId;
        const region = session.editingArea && !session.drag && regionFor(id);
        if (!region) return '';
        const name = personDisplayName(person(id));
        const left = region.x + region.width > .82;
        const style = `left:${(left ? region.x : region.x + region.width) * 100}%;top:${(region.y + region.height) * 100}%`;
        return `<span class="media-viewer-area-actions${left ? ' is-left' : ''}" data-mv-area-actions style="${style}">
            <button type="button" class="media-viewer-area-action is-keep" data-mv-keep-area aria-label="${escapeHtml(mediaViewerText('keepArea', { name }))}" title="${escapeHtml(mediaViewerText('keepArea', { name }))}">${icon.check}</button>
            <button type="button" class="media-viewer-area-action" data-mv-discard-area aria-label="${escapeHtml(mediaViewerText('discardArea', { name }))}" title="${escapeHtml(mediaViewerText('discardArea', { name }))}">${icon.close}</button>
          </span>`;
    };
    const regionStyle = region => `left:${region.x * 100}%;top:${region.y * 100}%;width:${region.width * 100}%;height:${region.height * 100}%`;

    const renderTools = () => {
        const tagging = session.tool === 'tag';
        const pan = modal.querySelector('[data-mv-pan]');
        const areas = modal.querySelector('[data-mv-areas]');
        pan.setAttribute('aria-pressed', String(!tagging && !session.editingArea));
        areas.setAttribute('aria-pressed', String(mediaViewerShowAreas));
        const areasIcon = mediaViewerShowAreas ? 'eye' : 'eyeOff';
        if (areas.dataset.icon !== areasIcon) { areas.querySelector('svg')?.remove(); areas.insertAdjacentHTML('afterbegin', icon[areasIcon]); areas.dataset.icon = areasIcon; }
        const selected = person(session.selectedId);
        modal.querySelector('[data-mv-hint]').textContent = session.editingArea && selected
            ? mediaViewerText(regionFor(selected.id) ? 'hintEditArea' : 'hintDrawFor', { name: personDisplayName(selected) })
            : tagging ? mediaViewerText(session.draft ? 'hintDrawn' : 'hintTag') : mediaViewerText('hintPan');
        stage.classList.toggle('is-drawing', (tagging || session.editingArea) && !session.space);
        stage.classList.toggle('is-panning', Boolean(session.drag?.kind === 'pan'));
    };

    // The description or transcript saves itself shortly after typing stops, like a note, and
    // at once when the image, the tab or the window changes.
    let pendingText = null;
    let textTimer = null;
    const flushText = () => {
        if (!pendingText) return;
        clearTimeout(textTimer);
        const { entry, value } = pendingText;
        pendingText = null;
        textTimer = null;
        if (!entry.text.save(value)) { session.status = ''; saveFailed(); }
        else
        {
            session.status = mediaViewerText('saved');
            if (entry === item() && !session.disposed) refreshOwner();
            else entry.refreshOwner();
        }
        if (!session.disposed) renderFooter();
    };
    const queueText = value => {
        pendingText = { entry: item(), value };
        session.status = mediaViewerText('saving');
        renderFooter();
        clearTimeout(textTimer);
        textTimer = setTimeout(flushText, 450);
    };
    const formDirty = () => session.step === 'new' && addPersonHasCoreIdentifyingValue();
    const renderFooter = () => {
        modal.querySelector('[data-mv-status]').textContent = session.status;
        modal.querySelector('[data-mv-caption]').textContent = item().caption() || '';
        renderActions();
    };
    // The footer holds the step's own actions; Done shows only outside a tagging step.
    const renderActions = () => {
        const host = modal.querySelector('[data-mv-actions]');
        const button = (kind, attr, label, disabled = false) => `<button class="button ${kind}" type="button" ${attr}${disabled ? ' disabled' : ''}>${escapeHtml(label)}</button>`;
        const step = session.tab === 'people' ? session.step : 'list';
        const link = session.link;
        const markup = step === 'who' ? button('secondary', 'data-mv-cancel', mediaViewerText('cancelTagging'))
            : step === 'new' ? button('secondary', 'data-mv-back', mediaViewerText('cancelCreation')) + button('primary', 'data-mv-create-person', mediaViewerText('createAndTag'))
            : step === 'link' && link ? button('secondary', 'data-mv-skip', mediaViewerText(session.createdId === link.personId ? 'skipForNow' : 'notNow'))
                + button('primary', 'data-mv-link', link.relationshipType ? mediaViewerText('linkAs.' + link.relationshipType) : mediaViewerText('link'), !session.linkValid)
            : button('primary', 'data-mv-done', mediaViewerText('done'));
        modal.dataset.mvStep = step;
        if (host.innerHTML !== markup) host.innerHTML = markup;
    };

    const renderHeader = () => {
        const total = session.items.length;
        modal.querySelector('#mediaViewerTitle').textContent = item().title();
        modal.querySelector('[data-mv-subtitle]').textContent = item().subtitle() || '';
        modal.querySelector('[data-mv-count]').textContent = total > 1 ? mediaViewerText('position', { index: (session.index + 1).toLocaleString(state.language), total: total.toLocaleString(state.language) }) : '';
        modal.querySelector('.media-viewer-position').hidden = total < 2;
        modal.querySelector('[data-mv-previous]').disabled = session.index === 0 || flowLocked();
        modal.querySelector('[data-mv-next]').disabled = session.index === total - 1 || flowLocked();
        modal.querySelector('#mediaViewerTextTab').textContent = item().text.label;
        modal.querySelectorAll('[data-mv-tab]').forEach(tab => {
            tab.setAttribute('aria-selected', String(tab.dataset.mvTab === session.tab));
            tab.tabIndex = tab.dataset.mvTab === session.tab ? 0 : -1;
            tab.disabled = flowLocked() && tab.dataset.mvTab !== session.tab;
        });
        modal.classList.toggle('has-strip', total > 1);
        renderStrip();
    };

    // Windowed filmstrip: only the thumbnails near the visible part of the strip exist.
    const renderStrip = () => {
        const total = session.items.length;
        strip.hidden = total < 2;
        if (strip.hidden) return;
        track.style.height = total * MEDIA_VIEWER_STRIP_SLOT + 'px';
        const first = Math.max(0, Math.floor(strip.scrollTop / MEDIA_VIEWER_STRIP_SLOT) - 3);
        const last = Math.min(total, Math.ceil((strip.scrollTop + strip.clientHeight) / MEDIA_VIEWER_STRIP_SLOT) + 3);
        const wanted = new Set(Array.from({ length: last - first }, (_, offset) => first + offset));
        wanted.add(session.index);
        track.querySelectorAll('[data-mv-index]').forEach(button => {
            if (wanted.has(Number(button.dataset.mvIndex))) return;
            session.items[Number(button.dataset.mvIndex)]?.forgetThumbnail(button);
            button.remove();
        });
        for (const position of wanted)
        {
            const entry = session.items[position];
            if (!entry) continue;
            let button = track.querySelector(`[data-mv-index="${position}"]`);
            if (!button)
            {
                button = document.createElement('button');
                button.type = 'button';
                button.className = 'media-viewer-thumb';
                button.dataset.mvIndex = position;
                button.style.top = position * MEDIA_VIEWER_STRIP_SLOT + 'px';
                track.appendChild(button);
                entry.thumbnail(button);
            }
            button.setAttribute('aria-label', mediaViewerText('thumbnail', { index: position + 1, name: entry.title() }));
            button.title = entry.title();
            button.setAttribute('aria-current', String(position === session.index));
            button.disabled = flowLocked() && position !== session.index;
        }
    };
    // Re-rendering the module can release the strip's preview leases, so the strip mounts
    // its thumbnails again afterwards.
    const refreshOwner = () => {
        item().refreshOwner();
        track.querySelectorAll('[data-mv-index]').forEach(button => { session.items[Number(button.dataset.mvIndex)]?.forgetThumbnail(button); button.remove(); });
        renderStrip();
    };
    const revealThumbnail = () => {
        const top = session.index * MEDIA_VIEWER_STRIP_SLOT;
        if (top < strip.scrollTop) strip.scrollTop = top;
        else if (top + MEDIA_VIEWER_STRIP_SLOT > strip.scrollTop + strip.clientHeight)
            strip.scrollTop = top + MEDIA_VIEWER_STRIP_SLOT - strip.clientHeight;
        renderStrip();
    };

    const personRow = (id, { action = 'select' } = {}) => {
        const entry = person(id);
        const name = personDisplayName(entry);
        const linked = mediaViewerPersonLinked(id);
        const main = action === 'select'
            ? `<button type="button" class="media-viewer-person-main" data-mv-person="${escapeHtml(id)}" aria-pressed="${id === session.selectedId}">`
            : `<button type="button" class="media-viewer-person-main" data-mv-${action}="${escapeHtml(id)}"${action === 'target' ? ` aria-pressed="${session.link?.targetId === id}"` : ''}>`;
        return `<div class="media-viewer-person${id === session.selectedId && action === 'select' ? ' is-selected' : ''}${action === 'target' && session.link?.targetId === id ? ' is-selected' : ''}" data-mv-row="${escapeHtml(id)}">
            ${main}${renderPersonAvatar(entry, 'small-avatar', { element: 'span' })}
              <span class="media-viewer-person-copy"><strong data-user-content>${escapeHtml(name)}</strong><small>${escapeHtml(connectPersonLifeLine(entry))}</small></span>
              ${action === 'select' && !linked ? `<span class="media-viewer-pill">${escapeHtml(mediaViewerText('notLinked'))}</span>` : ''}
              ${action === 'target' ? '<span class="media-viewer-radio" aria-hidden="true"></span>' : ''}
            </button>
            ${action === 'select' ? `<button type="button" class="more-button media-viewer-person-menu" data-mv-menu="${escapeHtml(id)}" aria-haspopup="menu" aria-label="${escapeHtml(mediaViewerText('moreActions', { name }))}" title="${escapeHtml(mediaViewerText('moreActions', { name }))}">${icon.more}</button>` : ''}
          </div>`;
    };

    const renderList = () => {
        const ids = taggedIds();
        const group = (label, list) => list.length ? `<section class="media-viewer-group"><h3>${escapeHtml(label)}</h3><div class="media-viewer-list">${list.map(id => personRow(id)).join('')}</div></section>` : '';
        const editing = session.editingArea && person(session.selectedId);
        panel.innerHTML = `<button class="button primary media-viewer-wide-button" type="button" data-mv-start-tag ${session.imageError ? 'disabled' : ''}>${icon.plus}<span>${escapeHtml(mediaViewerText('tagPerson'))}</span></button>
            ${editing ? `<div class="media-viewer-editing" role="status"><span>${escapeHtml(mediaViewerText(regionFor(editing.id) ? 'editingArea' : 'drawArea', { name: personDisplayName(editing) }))}</span><button class="button secondary" type="button" data-mv-done-area>${escapeHtml(mediaViewerText('done'))}</button></div>` : ''}
            ${ids.length ? group(mediaViewerText('markedArea'), ids.filter(id => normalizeFaceRegion(item().region(id))))
                + group(mediaViewerText('noArea'), ids.filter(id => !normalizeFaceRegion(item().region(id))))
                : `<p class="media-viewer-empty">${escapeHtml(mediaViewerText(item().kind === 'photo' ? 'emptyPhoto' : 'emptyFile'))}</p>`}`;
    };

    const renderCandidates = () => {
        const list = panel.querySelector('[data-mv-candidates]');
        if (!list) return;
        const { shown, total } = item().candidates(new Set(taggedIds()), session.query);
        const searching = Boolean(session.query.trim());
        panel.querySelector('[data-mv-candidates-title]').textContent = mediaViewerText(searching ? 'matchingPeople' : 'suggestedPeople');
        panel.querySelector('[data-mv-candidates-status]').textContent = searching && total > shown.length
            ? mediaViewerText('showingMatches', { shown: shown.length, total }) : '';
        list.innerHTML = shown.length ? shown.map(entry => personRow(entry.id, { action: 'choose' })).join('')
            : `<p class="media-viewer-empty">${escapeHtml(mediaViewerText(searching ? 'noMatchingPeople' : 'noPeopleAvailable'))}</p>`;
    };
    const searchField = (id, label, value) => `<div class="search-input app-search-field media-viewer-search">${icon.search}<input id="${id}" type="search" value="${escapeHtml(value)}" aria-label="${escapeHtml(label)}" placeholder="${escapeHtml(mediaViewerText('searchPlaceholder'))}" autocomplete="off"></div>`;

    const renderWho = () => {
        const create = mediaViewerText('createPerson');
        panel.innerHTML = `<div class="media-viewer-panel-title"><h3>${escapeHtml(mediaViewerText(session.draft ? 'whoIsThis' : 'tagAPerson'))}</h3></div>
            <div class="media-viewer-search-row">${searchField('mediaViewerSearch', mediaViewerText('searchPeople'), session.query)}<button class="button primary icon-button media-viewer-create" type="button" data-mv-create aria-label="${escapeHtml(create)}" title="${escapeHtml(create)}">${icon.addperson}</button></div>
            <div class="media-viewer-results-head"><strong data-mv-candidates-title></strong><span data-mv-candidates-status role="status"></span></div>
            <div class="media-viewer-list" data-mv-candidates></div>`;
        renderCandidates();
    };

    const renderNew = () => {
        const words = session.query.trim().split(/\s+/).filter(Boolean);
        resetPersonPossibleMatches({
            projectId: item().projectId, anchorPersonId: '', relationshipType: '',
            texts: {
                subtitle: peopleText('relationships.similarPeopleInProject'),
                enterName: peopleText('relationships.enterNameToCheck'),
                noMatches: peopleText('relationships.noConvincingMatches'),
                action: mediaViewerText('tagMatch'),
                confirm: mediaViewerText('tagMatch')
            },
            onSelect: () => {},
            onConfirm: () => {
                const matchId = addPersonPossibleMatchState.selectedPersonId;
                if (person(matchId)) tagPerson(matchId);
            }
        });
        panel.innerHTML = `<div class="media-viewer-panel-title"><span class="media-viewer-step">${escapeHtml(mediaViewerText('stepOne'))}</span><h3>${escapeHtml(mediaViewerText('newPerson'))}</h3></div>
            <div class="media-viewer-crop">${session.draft ? '<canvas data-mv-crop aria-hidden="true"></canvas>' : ''}<p>${escapeHtml(mediaViewerText(session.draft ? 'newPersonArea' : 'newPersonNoArea'))}</p></div>
            <div class="form-grid media-viewer-person-form">${renderPersonBasicFields({
                gender: 'Unknown', status: 'Living',
                names: { first: words.length > 1 ? words.slice(0, -1).join(' ') : words[0] || '', middle: '', last: words.length > 1 ? words.at(-1) : '', maiden: '' },
                birth: emptyGenealogyDate('Exact date'), death: emptyGenealogyDate('Exact date'),
                place: () => ({ value: '', selectedPlaceId: '', showAddress: false, inputAttrs: `data-place-project-id="${escapeHtml(item().projectId)}"` })
            })}</div>
            ${renderPersonPossibleMatchesCard({ initial: true })}`;
        bindPersonBasicFields();
        bindPersonPossibleMatches();
        updateAddPersonConditionalFields();
        paintCrop();
    };
    const paintCrop = () => {
        const canvas = panel.querySelector('[data-mv-crop]');
        const region = session.draft;
        if (!canvas || !region || !image.naturalWidth) return;
        const width = region.width * image.naturalWidth;
        const height = region.height * image.naturalHeight;
        const scale = Math.min(240 / width, 160 / height);
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        try { canvas.getContext('2d').drawImage(image, region.x * image.naturalWidth, region.y * image.naturalHeight, width, height, 0, 0, canvas.width, canvas.height); }
        catch { canvas.hidden = true; }
    };

    // The link step drives the Connect relative rules through their shared state: the person
    // picked here is the anchor and the person being linked is its relative.
    const syncConnectState = () => {
        const link = session.link;
        connectPersonModalState = {
            anchorPersonId: link.targetId, managerReturn: null, relationshipType: link.relationshipType,
            detailType: link.detailType, query: '', selectedPersonId: link.personId,
            parentFamilySelection: link.parentFamilySelection, requestedParentFamilySelection: '',
            partnerChildrenMode: link.partnerChildrenMode
        };
    };
    const renderLinkTargets = () => {
        const host = panel.querySelector('[data-mv-targets]');
        if (!host) return;
        const link = session.link;
        const onItem = taggedIds().filter(id => id !== link.personId);
        const tokens = personSearchTokens(link.query);
        let others = [];
        if (tokens.length)
        {
            const entries = projectPersonSearch(acquireProjectReadModel(item().projectId));
            others = entries.map(entry => ({ entry, score: personSearchScore(entry, tokens) }))
                .filter(({ entry, score }) => score && entry.person.id !== link.personId && !onItem.includes(entry.person.id))
                .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name))
                .slice(0, 12).map(({ entry }) => entry.person.id);
            prepareProjectPersonSearch(item().projectId);
        }
        const shownOnItem = tokens.length ? onItem.filter(id => personSearchScore(projectPersonSearch(acquireProjectReadModel(item().projectId)).find(entry => entry.person.id === id) || { text: '' }, tokens)) : onItem;
        host.innerHTML = (shownOnItem.length ? `<section class="media-viewer-group"><h3>${escapeHtml(where())}</h3><div class="media-viewer-list">${shownOnItem.map(id => personRow(id, { action: 'target' })).join('')}</div></section>` : '')
            + (others.length ? `<section class="media-viewer-group"><h3>${escapeHtml(mediaViewerText('otherPeople'))}</h3><div class="media-viewer-list">${others.map(id => personRow(id, { action: 'target' })).join('')}</div></section>` : '')
            + (!shownOnItem.length && !others.length ? `<p class="media-viewer-empty">${escapeHtml(mediaViewerText(tokens.length ? 'noMatchingPeople' : 'searchToLink'))}</p>` : '');
    };
    const renderLink = () => {
        const link = session.link;
        const subject = person(link.personId);
        if (!subject) { session.step = 'list'; renderPanel(); return; }
        const name = personDisplayName(subject);
        const target = person(link.targetId);
        const created = session.createdId === subject.id;
        let options = '';
        let valid = false;
        if (link.relationshipType && target)
        {
            syncConnectState();
            options = renderConnectPersonOptions();
            valid = connectPersonSelectedValidation().ok;
        }
        const chip = (entry, placeholder = '') => entry
            ? `<div class="media-viewer-link-person">${renderPersonAvatar(entry, 'small-avatar', { element: 'span' })}<span class="media-viewer-person-copy"><strong data-user-content>${escapeHtml(personDisplayName(entry))}</strong><small>${escapeHtml(connectPersonLifeLine(entry))}</small></span></div>`
            : `<div class="media-viewer-link-person is-empty"><span class="media-viewer-link-placeholder" aria-hidden="true">?</span><span class="media-viewer-person-copy"><strong>${escapeHtml(mediaViewerText('choosePerson'))}</strong><small>${escapeHtml(placeholder)}</small></span></div>`;
        panel.innerHTML = `${created ? `<p class="media-viewer-success" role="status">${icon.check}<span>${escapeHtml(mediaViewerText('createdTagged', { name }))}</span></p>` : ''}
            <div class="media-viewer-panel-title">${created ? `<span class="media-viewer-step">${escapeHtml(mediaViewerText('stepTwo'))}</span>` : ''}<h3>${escapeHtml(mediaViewerText('linkTitle', { name }))}</h3><p>${escapeHtml(mediaViewerText('linkHint', { name, ...personGenderContext(subject.gender) }))}</p></div>
            <div class="media-viewer-link-card">
              ${chip(subject)}
              <div class="field add-person-select-field">
                <label for="mediaViewerRelationship">${escapeHtml(mediaViewerText('isThe', { name }))}</label>
                <select class="compact-select add-person-select" id="mediaViewerRelationship" data-mv-relationship>
                  <option value="" ${link.relationshipType ? '' : 'selected'}>${escapeHtml(i18nT('tree:connect.selectRelationship'))}</option>
                  ${['parent', 'child', 'partner', 'sibling'].map(value => `<option value="${value}" ${value === link.relationshipType ? 'selected' : ''}>${escapeHtml(connectRelationshipLabel(value))}</option>`).join('')}
                </select>
                <span class="add-person-select-chevron" aria-hidden="true">${icon.chevron}</span>
              </div>
              <span class="media-viewer-link-of">${escapeHtml(mediaViewerText('of'))}</span>
              ${chip(target, mediaViewerText('choosePersonHint'))}
            </div>
            ${options ? `<div class="media-viewer-link-options">${options}</div>` : ''}
            ${searchField('mediaViewerLinkSearch', mediaViewerText('searchPeople'), link.query)}
            <div data-mv-targets></div>`;
        session.linkValid = valid;
        renderActions();
        renderLinkTargets();
    };

    const renderText = () => {
        const text = item().text;
        panel.innerHTML = `<div class="media-viewer-panel-title media-viewer-text-head"><h3>${escapeHtml(text.label)}</h3><button class="button ghost" type="button" data-mv-copy>${icon.copy}<span>${escapeHtml(mediaViewerText('copy'))}</span></button></div>
            <p class="media-viewer-text-hint">${escapeHtml(text.hint)}</p>
            <label class="sr-only" for="mediaViewerText">${escapeHtml(text.label)}</label>
            <textarea id="mediaViewerText" class="media-viewer-textarea" data-mv-text data-user-content spellcheck="true"></textarea>`;
        panel.querySelector('[data-mv-text]').value = pendingText?.entry === item() ? pendingText.value : text.read();
    };

    const renderPanel = () => {
        if (session.tab === 'text') renderText();
        else if (session.step === 'who') renderWho();
        else if (session.step === 'new') renderNew();
        else if (session.step === 'link') renderLink();
        else renderList();
        renderHeader();
        renderTools();
        renderRegions();
        renderFooter();
    };
    const focusPanel = selector => requestAnimationFrame(() => panel.querySelector(selector)?.focus({ preventScroll: true }));

    const saveFailed = () => showToast(mediaViewerText('notSaved'));
    const finishTagFlow = id => {
        session.tool = 'pan';
        session.step = 'list';
        session.draft = null;
        session.query = '';
        markPerson(id);
    };
    // A selected person is the one whose area the image marks: drawing on the image sets
    // their area, dragging it moves it and its corner resizes it, until Done, Pan or Escape.
    const markPerson = id => {
        session.selectedId = id && person(id) ? id : '';
        session.editingArea = Boolean(session.selectedId) && !session.imageError;
        session.editRegion = null;
        session.areaBefore = session.editingArea ? normalizeFaceRegion(item().region(session.selectedId)) : null;
    };
    // Tags one person on the open image, with the area just drawn when there is one.
    const tagPerson = id => {
        const ids = taggedIds();
        if (!ids.includes(id) && !item().savePeople([...ids, id])) { saveFailed(); return false; }
        if (session.draft && !item().saveRegion(id, session.draft)) saveFailed();
        refreshOwner();
        showToast(mediaViewerText('tagged', { name: personDisplayName(person(id)) }));
        finishTagFlow(id);
        renderPanel();
        focusPanel(`[data-mv-person="${CSS.escape(id)}"]`);
        return true;
    };
    const startLink = (id, created = false) => {
        session.createdId = created ? id : '';
        session.link = { personId: id, relationshipType: '', targetId: '', detailType: '', parentFamilySelection: '', partnerChildrenMode: PARTNER_CHILDREN_ADD_PARENT, query: '' };
        session.step = 'link';
        session.tab = 'people';
        renderPanel();
        focusPanel('[data-mv-relationship]');
    };
    const createPersonAndTag = () => {
        if (currentProjectId() !== item().projectId) return;
        const identity = validateAddPersonCreateIdentity({}, {});
        if (!identity.ok) { showAddPersonFieldError('#addPersonFirstName', identity.message); return; }
        const birth = collectGenealogyDateField('addPersonBirth');
        if (!birth) { showAddPersonDateError(peopleText('editor.checkBirthDate')); return; }
        const living = readAddPersonModalValue('#addPersonLivingStatus');
        const death = living === 'Deceased' ? collectGenealogyDateField('addPersonDeath') : emptyGenealogyDate('Exact date');
        if (!death) { showAddPersonDateError(peopleText('editor.checkDeathDate')); return; }
        const placesBefore = sampleData.places.length;
        const peopleBefore = getPeople(item().projectId).length;
        const created = createPersonFromAddPersonModal({}, {}, { birth, death });
        if (!created) return;
        const changes = new Map();
        recordProjectMutation(changes, created.projectId, 'people');
        recordAddedPerson(created, changes, { placesBefore, peopleBefore });
        const ids = taggedIds();
        if (!item().savePeople([...ids, created.id])) { saveFailed(); finishTagFlow(created.id); renderPanel(); return; }
        if (session.draft) item().saveRegion(created.id, session.draft);
        refreshOwner();
        session.tool = 'pan';
        session.draft = null;
        session.query = '';
        session.selectedId = created.id;
        startLink(created.id, true);
    };
    const commitLink = () => {
        const link = session.link;
        if (!link?.relationshipType || !person(link.targetId) || !person(link.personId)) return;
        syncConnectState();
        const validation = connectPersonSelectedValidation();
        if (!validation.ok) { showToast(validation.message || peopleText('relationships.cannotCreateRelationship')); renderLink(); return; }
        const parentageUnknown = connectPersonParentageUnknown();
        const result = connectPeopleByRelationship({
            anchorPersonId: link.targetId, relativePersonId: link.personId, relationshipType: link.relationshipType,
            parentFamilySelection: link.parentFamilySelection, detailType: connectPersonDetailType(),
            partnerChildrenMode: link.partnerChildrenMode
        });
        if (!result.ok) { showToast(result.message || peopleText('relationships.couldNotConnect')); renderLink(); return; }
        const message = connectedRelativeToast(personDisplayName(person(link.personId)), link.relationshipType);
        showConnectionToast(result.warning?.message ? `${message} ${peopleText('relationships.existingParentLinksKept')}` : message, parentageUnknown);
        const linkedId = link.personId;
        session.link = null;
        session.createdId = '';
        session.step = 'list';
        markPerson(linkedId);
        refreshOwner();
        renderPanel();
        focusPanel(`[data-mv-person="${CSS.escape(linkedId)}"]`);
    };

    const removeTag = id => {
        const entry = person(id);
        if (!entry) return;
        const primary = item().primaryPhoto?.isPrimary(entry);
        openUnlinkConfirm({
            modalOpener: openNestedModal,
            subject: personDisplayName(entry),
            kept: mediaViewerText('removeKept'),
            details: [mediaViewerText('removeBody', { name: personDisplayName(entry) }), primary && mediaViewerText('removePrimaryNote')],
            onConfirm: () => {
                closeModal();
                if (!item().savePeople(taggedIds().filter(other => other !== id))) { saveFailed(); return; }
                if (session.selectedId === id) markPerson('');
                refreshOwner();
                showToast(mediaViewerText('untagged'));
                renderPanel();
                requestAnimationFrame(() => panel.querySelector('[data-mv-start-tag]')?.focus({ preventScroll: true }));
            }
        });
    };
    const openPersonMenu = (id, anchor) => {
        const entry = person(id);
        if (!entry) return;
        const hasArea = Boolean(normalizeFaceRegion(item().region(id)));
        const primary = item().primaryPhoto;
        mountAlbumsActionMenu(anchor, renderActionMenuGroups([
            { items: [
                !session.imageError && { action: 'area', icon: icon.focus, text: mediaViewerText(hasArea ? 'editArea' : 'markArea') },
                hasArea && { action: 'clear', icon: icon.close, text: mediaViewerText('clearArea') },
                primary && (hasArea || primary.isPrimary(entry)) && { action: 'primary', icon: icon.camera, text: mediaViewerText(primary.isPrimary(entry) ? 'removePrimary' : 'usePrimary') }
            ] },
            { items: [
                !mediaViewerPersonLinked(id) && { action: 'link', icon: icon.link, text: mediaViewerText('linkToRelative') },
                { action: 'profile', icon: icon.profile, text: mediaViewerText('openProfile') }
            ] },
            { items: [{ action: 'remove', icon: icon.unlink, text: mediaViewerText('removeTag'), danger: true }] }
        ], 'data-mv-person-action'), 'data-mv-person-action', action => {
            if (action === 'area') { session.tool = 'pan'; markPerson(id); renderPanel(); stage.focus({ preventScroll: true }); }
            if (action === 'clear') { if (!item().saveRegion(id, null)) saveFailed(); refreshOwner(); renderPanel(); }
            if (action === 'primary') { primary.isPrimary(entry) ? primary.clear(entry) : primary.set(entry); refreshOwner(); renderPanel(); }
            if (action === 'link') startLink(id);
            if (action === 'profile') { closeModal(); openPeopleProfileFromRow(id); }
            if (action === 'remove') removeTag(id);
        }, '', modalBackdrop);
    };

    const selectPerson = id => {
        markPerson(session.selectedId === id ? '' : id);
        renderPanel();
    };
    const startTagging = () => {
        session.tab = 'people';
        session.tool = 'tag';
        session.step = 'who';
        session.draft = null;
        session.query = '';
        markPerson('');
        renderPanel();
        focusPanel('#mediaViewerSearch');
    };
    const cancelFlow = () => {
        if (session.step === 'link' && session.createdId) { finishTagFlow(session.createdId); session.link = null; session.createdId = ''; }
        else finishTagFlow(session.step === 'link' ? session.link?.personId : '');
        session.link = null;
        renderPanel();
        focusPanel('[data-mv-start-tag]');
    };

    const showItem = nextIndex => {
        if (nextIndex < 0 || nextIndex >= session.items.length || flowLocked()) return;
        flushText();
        session.index = nextIndex;
        finishTagFlow('');
        session.status = '';
        session.imageError = false;
        session.view = { scale: 1, x: 0, y: 0, mode: 'fit' };
        plane.hidden = true;
        modal.querySelector('[data-mv-error]').hidden = true;
        const source = item().src();
        image.alt = item().title();
        if (source) image.src = source;
        else { session.imageError = true; modal.querySelector('[data-mv-error]').hidden = false; }
        renderPanel();
        revealThumbnail();
    };
    // Reveal the image only once it is decoded, so it never paints as an empty frame.
    image.addEventListener('load', () => {
        const source = image.src;
        image.decode().catch(() => {}).then(() => {
            if (session.disposed || image.src !== source) return;
            plane.hidden = false;
            place();
            paintCrop();
        });
    });
    image.addEventListener('error', () => {
        session.imageError = true;
        plane.hidden = true;
        modal.querySelector('[data-mv-error]').hidden = false;
        renderPanel();
    });

    // Pointer: pan by default; draw only while tagging or editing an area.
    stage.addEventListener('pointerdown', event => {
        if (session.imageError || (event.button !== 0 && event.button !== 1)) return;
        if (event.target.closest('[data-mv-area-actions]')) return;
        if (event.pointerType === 'touch') session.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (session.pointers.size === 2)
        {
            const [a, b] = [...session.pointers.values()];
            session.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) };
            if (session.drag?.kind !== 'pan') { session.drag = null; session.editRegion = null; renderRegions(); }
            return;
        }
        const point = imagePoint(event);
        const box = event.target.closest('[data-mv-region]');
        const forcePan = event.button === 1 || session.space;
        const editing = session.editingArea && person(session.selectedId);
        let drag;
        if (!forcePan && editing && box?.dataset.mvRegion === session.selectedId)
            drag = { kind: event.target.closest('[data-mv-resize]') ? 'resize' : 'move', point, start: regionFor(session.selectedId) };
        else if (!forcePan && (session.tool === 'tag' || editing) && insideImage(point))
            drag = { kind: 'draw', point, previous: session.draft, otherId: session.tool === 'tag' ? '' : box?.dataset.mvRegion || '' };
        else if (!forcePan && box)
            drag = { kind: 'select', id: box.dataset.mvRegion };
        else drag = { kind: 'pan' };
        session.drag = { ...drag, pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: session.view.x, y: session.view.y, moved: false };
        stage.setPointerCapture(event.pointerId);
        stage.focus({ preventScroll: true });
        renderTools();
        event.preventDefault();
    });
    stage.addEventListener('pointermove', event => {
        if (session.pointers.has(event.pointerId)) session.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (session.pinch && session.pointers.size === 2)
        {
            const [a, b] = [...session.pointers.values()];
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            zoomAt(distance / (session.pinch.distance || distance), (a.x + b.x) / 2, (a.y + b.y) / 2);
            session.pinch.distance = distance;
            return;
        }
        const drag = session.drag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const travelled = Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY);
        if (!drag.moved && travelled < 4) return;
        drag.moved = true;
        if (drag.kind === 'select') { drag.kind = 'pan'; renderTools(); }
        if (drag.kind === 'pan')
        {
            session.view.x = drag.x + event.clientX - drag.clientX;
            session.view.y = drag.y + event.clientY - drag.clientY;
            session.view.mode = 'manual';
            place();
            return;
        }
        const point = imagePoint(event);
        if (!point) return;
        const p = { x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1) };
        const minimum = pixel();
        let region;
        if (drag.kind === 'draw')
            region = { x: Math.min(drag.point.x, p.x), y: Math.min(drag.point.y, p.y), width: Math.max(minimum.width, Math.abs(p.x - drag.point.x)), height: Math.max(minimum.height, Math.abs(p.y - drag.point.y)) };
        else if (drag.kind === 'move')
            region = { ...drag.start, x: drag.start.x + p.x - drag.point.x, y: drag.start.y + p.y - drag.point.y };
        else region = { ...drag.start, width: Math.max(minimum.width, p.x - drag.start.x), height: Math.max(minimum.height, p.y - drag.start.y) };
        region = normalizeFaceRegion(region);
        if (session.tool === 'tag' && drag.kind === 'draw') session.draft = region;
        else session.editRegion = region;
        renderRegions();
    });
    const endPointer = event => {
        session.pointers.delete(event.pointerId);
        if (session.pointers.size < 2) session.pinch = null;
        const drag = session.drag;
        if (!drag || drag.pointerId !== event.pointerId) return;
        session.drag = null;
        if (event.type === 'pointercancel')
        {
            if (drag.kind === 'draw' && session.tool === 'tag') session.draft = drag.previous || null;
            session.editRegion = null;
            renderTools();
            renderRegions();
            return;
        }
        if (drag.kind === 'select') { selectPerson(drag.id); return; }
        // While marking one person, a click on another person's area switches to them.
        if (drag.kind === 'draw' && !drag.moved && drag.otherId) { selectPerson(drag.otherId); return; }
        if (drag.kind === 'draw' && !drag.moved && drag.point)
        {
            // A click marks a default-sized box around the point.
            const rect = plane.getBoundingClientRect();
            const width = Math.min(.35, 110 / Math.max(1, rect.width));
            const height = Math.min(.35, 110 / Math.max(1, rect.height));
            const region = normalizeFaceRegion({ x: drag.point.x - width / 2, y: drag.point.y - height / 2, width, height });
            if (session.tool === 'tag') session.draft = region;
            else session.editRegion = region;
        }
        if (session.tool === 'tag' && drag.kind === 'draw')
        {
            session.step = session.step === 'new' ? 'new' : 'who';
            if (session.step === 'new') { renderRegions(); paintCrop(); renderTools(); return; }
            renderPanel();
            focusPanel('#mediaViewerSearch');
            return;
        }
        if (['draw', 'move', 'resize'].includes(drag.kind) && session.editRegion)
        {
            if (!item().saveRegion(session.selectedId, session.editRegion)) saveFailed();
            session.editRegion = null;
            refreshOwner();
            renderPanel();
            return;
        }
        renderTools();
    };
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
    stage.addEventListener('wheel', event => {
        event.preventDefault();
        if (session.drag || session.imageError) return;
        const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
        zoomAt(Math.exp(-clamp(delta, -200, 200) * .002), event.clientX, event.clientY);
    }, { passive: false });
    stage.addEventListener('keydown', event => {
        const box = event.target.closest?.('[data-mv-region]');
        if (!box) return;
        const id = box.dataset.mvRegion;
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectPerson(id); return; }
        if (!event.key.startsWith('Arrow') || !session.editingArea || id !== session.selectedId) return;
        const region = regionFor(id);
        if (!region) return;
        const minimum = pixel();
        const stepX = event.altKey ? minimum.width : event.ctrlKey ? .01 : .025;
        const stepY = event.altKey ? minimum.height : event.ctrlKey ? .01 : .025;
        const dx = event.key === 'ArrowLeft' ? -stepX : event.key === 'ArrowRight' ? stepX : 0;
        const dy = event.key === 'ArrowUp' ? -stepY : event.key === 'ArrowDown' ? stepY : 0;
        const next = normalizeFaceRegion(event.shiftKey
            ? { ...region, width: Math.max(minimum.width, region.width + dx), height: Math.max(minimum.height, region.height + dy) }
            : { ...region, x: region.x + dx, y: region.y + dy });
        event.preventDefault();
        event.stopPropagation();
        if (!item().saveRegion(id, next)) { saveFailed(); return; }
        refreshOwner();
        renderRegions();
        regionsLayer.querySelector(`[data-mv-region="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    });
    const hover = (id, on) => {
        session.hotId = on ? id : session.hotId === id ? '' : session.hotId;
        regionsLayer.querySelectorAll('[data-mv-region]').forEach(box => {
            const hot = box.dataset.mvRegion === session.hotId;
            box.classList.toggle('is-hot', hot);
            box.classList.toggle('is-concealed', !mediaViewerShowAreas && !hot && box.dataset.mvRegion !== session.selectedId);
        });
        panel.querySelectorAll('[data-mv-row]').forEach(row => row.classList.toggle('is-hot', row.dataset.mvRow === session.hotId));
    };
    modal.addEventListener('pointerover', event => {
        const target = event.target.closest('[data-mv-row], [data-mv-region]');
        if (target) hover(target.dataset.mvRow || target.dataset.mvRegion, true);
    });
    modal.addEventListener('pointerout', event => {
        const target = event.target.closest('[data-mv-row], [data-mv-region]');
        if (target && !target.contains(event.relatedTarget)) hover(target.dataset.mvRow || target.dataset.mvRegion, false);
    });

    modal.addEventListener('click', event => {
        const target = event.target.closest('button, [data-mv-region]');
        if (!target || target.disabled) return;
        const data = target.dataset;
        // The footer is re-rendered per step, so Done closes here rather than through data-close.
        if ('mvDone' in data) closeModal();
        else if ('mvPrevious' in data) showItem(session.index - 1);
        else if ('mvNext' in data) showItem(session.index + 1);
        else if ('mvIndex' in data) showItem(Number(data.mvIndex));
        else if ('mvPan' in data) { if (session.tool === 'tag' || session.editingArea) { markPerson(''); if (session.step === 'who') cancelFlow(); else { session.tool = 'pan'; renderPanel(); } } }
        else if ('mvAreas' in data) { mediaViewerShowAreas = !mediaViewerShowAreas; renderTools(); renderRegions(); }
        else if ('mvZoom' in data)
        {
            if (data.mvZoom === 'in') zoomAt(1.25);
            else if (data.mvZoom === 'out') zoomAt(.8);
            else { session.view.mode = data.mvZoom; session.view.y = 0; place(); }
        }
        else if ('mvTab' in data && data.mvTab !== session.tab)
        {
            if (session.step === 'who') finishTagFlow('');
            flushText();
            session.tab = data.mvTab;
            renderPanel();
            focusPanel(session.tab === 'text' ? '[data-mv-text]' : '[data-mv-start-tag]');
        }
        else if ('mvStartTag' in data) startTagging();
        else if ('mvKeepArea' in data) { const id = session.selectedId; markPerson(''); renderPanel(); focusPanel(`[data-mv-person="${CSS.escape(id)}"]`); }
        else if ('mvDiscardArea' in data)
        {
            const id = session.selectedId;
            if (!item().saveRegion(id, session.areaBefore)) saveFailed();
            markPerson('');
            session.tool = 'pan';
            refreshOwner();
            renderPanel();
            focusPanel(`[data-mv-person="${CSS.escape(id)}"]`);
        }
        else if ('mvDoneArea' in data) { const id = session.selectedId; markPerson(''); renderPanel(); focusPanel(`[data-mv-person="${CSS.escape(id)}"]`); }
        else if ('mvPerson' in data) selectPerson(data.mvPerson);
        else if ('mvMenu' in data) openPersonMenu(data.mvMenu, target);
        else if ('mvChoose' in data) tagPerson(data.mvChoose);
        else if ('mvCreate' in data) { session.step = 'new'; renderPanel(); focusPanel('#addPersonFirstName'); }
        else if ('mvCreatePerson' in data) createPersonAndTag();
        else if ('mvBack' in data) { session.step = 'who'; renderPanel(); focusPanel('#mediaViewerSearch'); }
        else if ('mvCancel' in data || 'mvSkip' in data) cancelFlow();
        else if ('mvTarget' in data)
        {
            const link = session.link;
            link.targetId = data.mvTarget;
            link.detailType = '';
            link.parentFamilySelection = link.relationshipType ? defaultParentFamilySelection(link.targetId, link.relationshipType, '', link.personId) : '';
            renderLink();
            focusPanel(`[data-mv-target="${CSS.escape(data.mvTarget)}"]`);
        }
        else if ('mvLink' in data) commitLink();
        else if ('mvCopy' in data) navigator.clipboard?.writeText(panel.querySelector('[data-mv-text]')?.value ?? item().text.read()).then(() => showToast(mediaViewerText('copied')), () => showToast(mediaViewerText('copyFailed')));
    });
    panel.addEventListener('input', event => {
        if (event.target.matches('#mediaViewerSearch')) { session.query = event.target.value; renderCandidates(); }
        if (event.target.matches('#mediaViewerLinkSearch')) { session.link.query = event.target.value; renderLinkTargets(); }
        if (event.target.matches('[data-mv-text]')) queueText(event.target.value);
        if (session.step === 'new') clearAddPersonFieldError(event.target);
    });
    panel.addEventListener('change', event => {
        const link = session.link;
        if (!link) return;
        if (event.target.matches('[data-mv-relationship]'))
        {
            link.relationshipType = event.target.value;
            link.detailType = '';
            link.partnerChildrenMode = PARTNER_CHILDREN_ADD_PARENT;
            link.parentFamilySelection = link.relationshipType && link.targetId ? defaultParentFamilySelection(link.targetId, link.relationshipType, '', link.personId) : '';
        }
        else if (event.target.matches('[data-connect-detail-type]')) link.detailType = event.target.value;
        else if (event.target.matches('#connectPersonParentFamily')) link.parentFamilySelection = event.target.value;
        else if (event.target.matches('#connectPersonPartnerChildrenMode')) { link.partnerChildrenMode = normalizePartnerChildrenMode(event.target.value); return; }
        else return;
        const focused = event.target.id;
        renderLink();
        if (focused) focusPanel('#' + CSS.escape(focused));
    });
    panel.addEventListener('genealogy-date-committed', () => refreshPersonPossibleMatches());
    panel.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || session.step !== 'new' || !event.target.matches('input')) return;
        event.preventDefault();
        createPersonAndTag();
    });

    strip.addEventListener('scroll', () => renderStrip(), { passive: true });
    const resize = new ResizeObserver(() => { place(); renderStrip(); });
    resize.observe(stage);
    resize.observe(strip);

    const onKeyDown = event => {
        if (!modal.isConnected || session.disposed) return;
        if (event.code === 'Space' && !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target.tagName) && !event.target.closest?.('[data-mv-region]'))
        {
            session.space = true;
            renderTools();
            if (stage.contains(event.target) || event.target === stage) event.preventDefault();
        }
        if (event.key === 'Escape')
        {
            if (document.querySelector('[data-modal-overlay], .menu-popover') || event.target.closest?.('[data-modal-popup].is-open, .add-person-status-menu:not([hidden]), .place-combobox.is-open')) return;
            const busy = session.step !== 'list' || session.tool === 'tag' || session.editingArea;
            if (!busy || session.tab === 'text') return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (session.editingArea) { const id = session.selectedId; markPerson(''); renderPanel(); focusPanel(`[data-mv-person="${CSS.escape(id)}"]`); return; }
            if (session.step === 'new') { if (!formDirty()) { session.step = 'who'; renderPanel(); focusPanel('#mediaViewerSearch'); } return; }
            cancelFlow();
            return;
        }
        if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.altKey && !event.ctrlKey && !event.metaKey
            && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) && !event.target.closest?.('[data-mv-region], [role="tablist"], .menu-popover')
            && modal.contains(event.target) && !document.querySelector('[data-modal-overlay]'))
        {
            event.preventDefault();
            showItem(session.index + (event.key === 'ArrowRight' ? 1 : -1));
            if (!flowLocked()) revealThumbnail();
        }
    };
    const onKeyUp = event => {
        if (event.code !== 'Space' || !session.space) return;
        session.space = false;
        if (modal.isConnected) renderTools();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);

    session.dispose = () => {
        if (session.disposed) return;
        flushText();
        session.disposed = true;
        window.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('keyup', onKeyUp);
        resize.disconnect();
        releaseDock?.();
        track.querySelectorAll('[data-mv-index]').forEach(button => session.items[Number(button.dataset.mvIndex)]?.forgetThumbnail(button));
        if (mediaViewerSession === session) mediaViewerSession = null;
        onClose?.();
    };
    modalBackdrop.beforeClose = () => {
        flushText();
        if (!formDirty()) return true;
        openDiscardChangesConfirm({ message: mediaViewerText('discardPerson'), onDiscard: () => closeModal({ force: true }) });
        return false;
    };
    modalBackdrop.onCleanup = () => {
        session.dispose();
        if (entryFocus?.isConnected) requestAnimationFrame(() => { if (!modalBackdrop.classList.contains('open')) entryFocus.focus({ preventScroll: true }); });
    };

    showItem(session.index);
    if (dock?.initialView) session.view = { ...dock.initialView };
    if (personId && person(personId))
    {
        markPerson(personId);
        renderPanel();
    }
    else if (start === 'tag' && !session.imageError) startTagging();
    modal.querySelector(start === 'tag' ? '#mediaViewerSearch' : '[data-mv-done]')?.setAttribute('data-modal-initial-focus', '');
}
