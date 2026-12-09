function openAddPhotosForPersonDraftModal(options = {})
{
    return rpOpenDraftPhotoPicker(options);
}

function openAddPhotosToPersonModal(personId)
{
    return rpOpenPersonPhotoPicker(personId);
}

function openPhotoLinkModal(options = {})
{
    return rpOpenPhotoLinkPicker(options);
}

function openConnectedFilesModal(options = {})
{
    return rpOpenFilePicker(options);
}

function openSourcesForTargetModal(options = {})
{
    return rpOpenSourcePicker(options);
}

function openNoteLinkPickerModal(options = {})
{
    return rpOpenNotePicker(options);
}

function openNotesPlacesModal(options = {})
{
    return rpOpenPlacePicker(options);
}

function rpOpenArchiveResourcePicker({ ownerType, ownerIds, entityType })
{
    const projectId = currentProjectId();
    const ids = archiveUniqueIds(ownerIds);
    const ownersValid = () => ids.length > 0 && ids.every(id =>
    {
        const record = archiveConnectionRecord(ownerType, id);
        return record && !record.deleted && record.projectId === projectId;
    });
    if (!ownersValid()) return null;
    const records = (archiveEntityConfig(entityType)?.records() || []).filter(record => record.projectId === projectId);
    const existing = records.filter(record => ids.every(id => archiveConnectionIds(ownerType, id, entityType).includes(record.id))).map(record => record.id);
    const partialIds = records.filter(record => !existing.includes(record.id) && ids.some(id => archiveConnectionIds(ownerType, id, entityType).includes(record.id))).map(record => record.id);
    const save = (selected, context = {}) =>
    {
        if (!ownersValid()) return false;
        const decisions = context.changes?.decisions || selected.filter(id => !existing.includes(id)).map(id => ({ id, linked: true }));
        return archiveSetConnectionsAtomically(ids.flatMap(ownerId => decisions.filter(choice =>
            archiveConnectionIds(ownerType, ownerId, entityType).includes(choice.id) !== choice.linked).map(choice =>
            ({ ownerType, ownerId, entityType, entityId: choice.id, shouldLink: choice.linked }))));
    };
    const afterSave = () => ownerType === 'file' ? finishArchiveBulkLinkAction(ids) : renderArchivePreservingSourceInspectorScroll();
    const subtitle = ids.length === 1 ? rpRecordPickerLabel(ownerType, archiveConnectionRecord(ownerType, ids[0]))
        : i18nT('shared:picker.selectedRecords', { count: ids.length });
    const base = { projectId, subtitle, description: subtitle, onSave: save, afterSave, validate: ownersValid, partialIds };
    if (entityType === 'source') return rpOpenSourcePicker({ ...base, draftSourceIds: existing, onDraftSave: save });
    if (entityType === 'note') return rpOpenNotePicker({ ...base, existingNoteIds: existing });
    if (entityType === 'photo') return rpOpenPhotoLinkPicker({ ...base, existingPhotoIds: existing });
    if (entityType === 'file') return rpOpenFilePicker({ ...base, existingFileIds: existing });
    return rpOpenPlacePicker({ ...base, disableManage: true, linkContext: { projectId, subtitle,
        initialPlaceIds: existing, validate: ownersValid, onSave: save, afterSave } });
}

/* One shared confirmation for every module that links project records. */
function rpLinkedCountMessage(kind, count)
{
    const supported = ['people', 'events', 'places', 'sources', 'notes', 'files', 'photos', 'albums', 'collections'];
    if (!supported.includes(kind) || !Number.isSafeInteger(count) || count < 1) return '';
    return i18nT(`shared:links.${kind}`, { count });
}

/* Mixed add/remove selections cannot accurately be described as only new links. */
function rpLinkChangeMessage(kind, added, removed = 0)
{
    return removed > 0
        ? i18nT('shared:links.connectionsUpdated')
        : rpLinkedCountMessage(kind, added);
}


// Pending membership changes for album and collection pickers (#729): separate added and
// removed counts from the net decisions (true = add, false = remove), before Save.
function rpMembershipChangeSummary(decisions, kind)
{
    const added = [...decisions.values()].filter(Boolean).length;
    const removed = decisions.size - added;
    return [added && i18nT(`shared:picker.pendingChanges.${kind}Add`, { count: added }),
        removed && i18nT(`shared:picker.pendingChanges.${kind}Remove`, { count: removed })].filter(Boolean).join(' · ');
}

function rpInitMembershipPicker(modal)
{
    modal.classList.add('membership-picker');
    modal.querySelector('.modal-header h2').textContent = modal.classList.contains('note-collection-picker-modal')
        ? i18nT('shared:picker.manageCollections') : i18nT('shared:picker.manageAlbums');
    const browse = modal.querySelector('.album-picker-browse');
    const search = browse.querySelector('.album-picker-search');
    const input = search.querySelector('input');
    input.setAttribute('aria-label', i18nT('shared:picker.search'));
    input.placeholder = i18nT('shared:picker.search');
    search.querySelector('label')?.remove();
    const toolbar = document.createElement('div');
    toolbar.className = 'membership-picker-toolbar';
    browse.prepend(toolbar);
    search.querySelector('.search-input')?.classList.add('app-search-field');
    toolbar.append(search, browse.querySelector('.album-picker-new-button'));
    browse.querySelector('.album-picker-results-head')?.remove();
    const heading = modal.querySelector('.modal-header h2');
    heading.tabIndex = -1;
    requestAnimationFrame(() => heading.focus({ preventScroll: true }));
}

function rpRefreshMembershipRows(host)
{
    const noDescriptionLabel = i18nT('shared:picker.noDescription');
    host.querySelectorAll('.album-picker-result').forEach(row =>
    {
        const description = row.querySelector('.album-picker-description');
        const name = row.querySelector('strong');
        if (name)
        {
            name.setAttribute('data-user-content', '');
            name.title = [name.textContent.trim(), description?.textContent.trim()].filter(Boolean).join('\n');
        }
        if (description)
        {
            const descText = description.textContent.trim();
            if (descText === noDescriptionLabel) description.remove();
            else description.setAttribute('data-user-content', '');
        }
        row.querySelector('.album-picker-meta')?.remove();
        row.classList.remove('is-complete');
        const checkbox = row.querySelector('input[type=checkbox]');
        if (checkbox) { checkbox.disabled = false; checkbox.setAttribute('aria-label', name?.textContent.trim() || ''); }
    });
}

function rpMembershipReturn(modal, { isCreating, isDirty, returnToResults })
{
    const requestReturn = () =>
    {
        if (!isCreating()) return true;
        const finish = () =>
        {
            returnToResults();
            modal.querySelector('.album-picker-new-button')?.focus({ preventScroll: true });
        };
        if (isDirty()) rpConfirmDiscard({ title: i18nT('shared:picker.discardChangesTitle'),
            message: i18nT('shared:picker.discardMembershipMessage'), onDiscard: finish });
        else finish();
        return false;
    };
    modalBackdrop.beforeClose = requestReturn;
    return requestReturn;
}

function rpApplyConnectionChanges(currentIds, context = {})
{
    const result = new Set(currentIds || []);
    const changes = context.changes || context;
    if (Array.isArray(changes.decisions))
    {
        changes.decisions.forEach(({ id, linked }) => linked ? result.add(id) : result.delete(id));
    }
    else
    {
        (changes.removedIds || []).forEach(id => result.delete(id));
        (changes.addedIds || []).forEach(id => result.add(id));
    }
    return [...result];
}

function rpConfirmDiscard({ title, message, notice = '', onDiscard })
{
    openNestedModal(`<section class="modal rp-discard-modal" role="dialog" aria-modal="true" aria-labelledby="rpDiscardTitle"><header class="modal-header"><h2 id="rpDiscardTitle">${escapeHtml(title)}</h2></header><div class="modal-body"><p>${escapeHtml(message)}</p>${notice ? `<p>${escapeHtml(notice)}</p>` : ''}</div><footer class="modal-footer"><button type="button" class="button secondary" data-close>${escapeHtml(i18nT('shared:picker.keepEditing'))}</button><button type="button" class="button danger" data-rp-discard>${escapeHtml(i18nT('shared:picker.discardChanges'))}</button></footer></section>`);
    modalBackdrop.querySelector('[data-rp-discard]').addEventListener('click', () =>
    {
        closeModal({ force: true });
        onDiscard();
    });
}

function rpEnhanceSortControl(root, selector)
{
    const sortSelect = root.querySelector(selector);
    const sortControl = sortSelect.closest('.rp-sort') || document.createElement('div');
    if (!sortControl.isConnected) sortSelect.before(sortControl);
    sortSelect.remove();
    sortControl.className = 'rp-sort';
    sortControl.innerHTML = '';
    sortControl.append(sortSelect);
    sortSelect.hidden = true;
    const sortTrigger = document.createElement('button');
    sortTrigger.type = 'button';
    sortTrigger.className = 'app-sort-trigger rp-sort-trigger';
    sortTrigger.setAttribute('aria-haspopup', 'menu');
    sortTrigger.setAttribute('aria-expanded', 'false');
    sortTrigger.innerHTML = `
        <span class="app-sort-icon" aria-hidden="true">${icon.sortLines}</span>
        <span class="app-sort-current"></span>
        <span class="app-sort-chevron" aria-hidden="true">${icon.chevron}</span>`;
    sortControl.append(sortTrigger);
    const updateLabel = () =>
    {
        const label = sortSelect.selectedOptions[0]?.textContent || '';
        sortTrigger.querySelector('.app-sort-current').textContent = label;
        sortTrigger.setAttribute('aria-label', `${i18nT('shared:picker.sort')}: ${label}`);
    };
    sortSelect.addEventListener('change', updateLabel);
    updateLabel();
    sortTrigger.updateLabel = updateLabel;
    sortTrigger.addEventListener('click', () =>
    {
        if (sortTrigger.getAttribute('aria-expanded') === 'true') { closeMenu(); return; }
        closeMenu();
        const menu = document.createElement('div');
        menu.id = 'projectMenu';
        menu.className = 'menu-popover app-sort-popover rp-sort-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', i18nT('shared:picker.sort'));
        menu.innerHTML = `<div class="app-sort-popover-group" role="group" aria-label="${escapeHtml(i18nT('shared:picker.sortBy'))}">${[...sortSelect.options]
            .filter(option => !option.hidden)
            .map(option => renderAppSortOption({
                value: option.value,
                label: option.textContent,
                selected: option.selected,
                attribute: 'data-sort-value',
                role: 'menuitemradio'
            })).join('')}</div>`;
        modalBackdrop.append(menu);
        positionAnchoredActionMenu(menu, sortTrigger, { align: 'left' });
        menu.addEventListener('click', event =>
        {
            const option = event.target.closest('[data-sort-value]');
            if (!option) return;
            sortSelect.value = option.dataset.sortValue;
            sortSelect.dispatchEvent(new Event('change', { bubbles: true }));
            closeMenu();
            sortTrigger.focus({ preventScroll: true });
        });
        bindMenuLifecycle(sortTrigger);
        menu.querySelector('[aria-checked="true"]')?.focus();
    });
    return sortTrigger;
}

function rpPhotoFilterFieldsMarkup(projectId, filters = {}, { tagged = false } = {})
{
    const selected = projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.get(filters.person);
    return `<div class="rp-photo-filters">
        <label class="rp-filter-checkbox"><input type="checkbox" data-photo-filter-favorite ${filters.favorite ? 'checked' : ''}>${escapeHtml(i18nT('shared:mediaPicker.favoritesOnly'))}</label>
        ${tagged ? `<label class="rp-filter-checkbox"><input type="checkbox" data-photo-filter-tagged ${filters.tagged ? 'checked' : ''}>${escapeHtml(i18nT('shared:mediaPicker.taggedWithPerson'))}</label>` : ''}
        <div class="field rp-photo-person-field"><label for="rpPhotoPersonFilter">${escapeHtml(i18nT('shared:mediaPicker.person'))}</label>
          <div class="rp-photo-person-combobox" data-photo-person-combobox data-project-id="${escapeHtml(projectId)}">
            <input id="rpPhotoPersonFilter" class="input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="rpPhotoPersonOptions" autocomplete="off" data-photo-person-search
              placeholder="${escapeHtml(i18nT('shared:mediaPicker.searchPeople'))}" value="${escapeHtml(peopleDisplayPersonName(selected))}">
            <div class="rp-photo-person-options" data-photo-person-popup hidden>
              <div id="rpPhotoPersonOptions" role="listbox"></div>
              <div data-photo-person-pages></div>
            </div>
          </div>
        </div>
      </div>`;
}

function rpBindPhotoFilterFields(root, filters, onChange)
{
    if (!root) return;
    const input = root.querySelector('[data-photo-person-search]');
    const list = root.querySelector('[data-photo-person-combobox] [role=listbox]');
    const popup = root.querySelector('[data-photo-person-popup]');
    const controls = root.querySelector('[data-photo-person-pages]');
    if (!input || !list || !popup || !controls) return;
    const projectId = root.querySelector('[data-photo-person-combobox]')?.dataset.projectId;
    let matches = [], page = 0, active = -1;
    const pageSize = 50;
    const visible = () => [...list.querySelectorAll('[data-photo-person-option]')];
    const close = () => { popup.hidden = true; input.setAttribute('aria-expanded', 'false'); input?.removeAttribute('aria-activedescendant'); active = -1; };
    const mount = () =>
    {
        const start = page * pageSize;
        const items = matches.slice(start, start + pageSize);
        list.innerHTML = items.map((item, index) => `<div role="option" id="rpPhotoPersonOption${index}"
            data-photo-person-option="${escapeHtml(item.id)}" tabindex="-1" data-user-content>${escapeHtml(item.name)}</div>`).join('');
        controls.innerHTML = (page ? `<button type="button" data-photo-person-page="-1">${escapeHtml(i18nT('shared:picker.previousPage'))}</button>` : '')
            + (start + items.length < matches.length ? `<button type="button" data-photo-person-page="1">${escapeHtml(i18nT('shared:picker.nextPage'))}</button>` : '');
        input.removeAttribute('aria-activedescendant');
        active = -1;
    };
    const show = (query = '') =>
    {
        const context = acquireProjectReadModel(projectId);
        const prepared = context.read('people:photo-filter-search', ['people'], () =>
        {
            const collator = new Intl.Collator(i18nLanguage(), { numeric: true });
            const entries = projectPeopleIndex(context).eligible.map(person => ({
                id: person.id, name: peopleDisplayPersonName(person, { fallback: i18nT('shared:linkModals.unnamedPerson') }), person
            })).sort((a, b) => collator.compare(a.name, b.name));
            return { entries, search: new Map() };
        }, [state.language]);
        const tokens = personSearchTokens(query);
        const people = !tokens.length ? prepared.entries : prepared.entries.filter(item =>
        {
            if (!prepared.search.has(item.id)) prepared.search.set(item.id, personSearchHaystack(item.person, [item.name]));
            return personSearchMatches(tokens, prepared.search.get(item.id));
        });
        matches = [{ id: '', name: i18nT('shared:mediaPicker.allPeople') }, ...people];
        page = 0;
        mount();
        popup.hidden = false;
        input.setAttribute('aria-expanded', 'true');
    };
    const choose = option =>
    {
        filters.person = option.dataset.photoPersonOption;
        if (filters.person) filters.tagged = false;
        const tagged = root.querySelector('[data-photo-filter-tagged]');
        if (tagged) tagged.checked = Boolean(filters.tagged);
        input.value = filters.person ? option.textContent : '';
        close();
        onChange({ ...filters });
        input.focus();
    };
    let pagingFocus = false;
    input.addEventListener('focus', () =>
    {
        if (!pagingFocus) show(filters.person ? '' : input.value);
    });
    input.addEventListener('click', () =>
    {
        if (popup.hidden) show(filters.person ? '' : input.value);
    });
    input?.addEventListener('input', () =>
    {
        if (filters.person) { filters.person = ''; onChange({ ...filters }); }
        show(input.value);
    });
    input?.addEventListener('keydown', event =>
    {
        if (event.key === 'Escape' && !popup.hidden) { event.stopPropagation(); close(); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        {
            event.preventDefault();
            if (popup.hidden) show(input.value);
            let shown = visible();
            if (!shown.length) return;
            const direction = event.key === 'ArrowDown' ? 1 : -1;
            const index = active + direction;
            if (index < 0 || index >= shown.length)
            {
                const lastPage = Math.ceil(matches.length / pageSize) - 1;
                page = (page + direction + lastPage + 1) % (lastPage + 1);
                mount();
                shown = visible();
                active = direction > 0 ? 0 : shown.length - 1;
            }
            else active = (index + shown.length) % shown.length;
            shown.forEach(option => option.setAttribute('aria-selected', String(option === shown[active])));
            input.setAttribute('aria-activedescendant', shown[active].id);
            shown[active].scrollIntoView({ block: 'nearest' });
        }
        if (event.key === 'Enter' && !popup.hidden && active >= 0) { event.preventDefault(); choose(visible()[active]); }
    });
    popup.addEventListener('pointerdown', event =>
    {
        if (event.target.closest('[data-photo-person-option], [data-photo-person-page]')) event.preventDefault();
    });
    popup.addEventListener('click', event =>
    {
        const option = event.target.closest('[data-photo-person-option]');
        const button = event.target.closest('[data-photo-person-page]');
        if (option) choose(option);
        else if (button)
        {
            page += Number(button.dataset.photoPersonPage);
            pagingFocus = true;
            input.focus();
            pagingFocus = false;
            mount();
        }
    });
    root.addEventListener('focusout', event => { if (!root.contains(event.relatedTarget)) close(); });
    root.querySelector('[data-photo-filter-favorite]')?.addEventListener('change', event => { filters.favorite = event.target.checked; onChange({ ...filters }); });
    root.querySelector('[data-photo-filter-tagged]')?.addEventListener('change', event =>
    {
        filters.tagged = event.target.checked;
        if (filters.tagged) { filters.person = ''; input.value = ''; close(); }
        onChange({ ...filters });
    });
}

// A search or an active filter lists matching files from every folder, grouped by folder path,
// instead of the current folder's contents (#619); Reset filters returns to folder browsing.
function rpFlatResults(session)
{
    return Boolean(String(session.query || '').trim() || Object.values(session.filters || {}).some(Boolean));
}

function openResourcePicker(adapter, options = {})
{
    const esc = escapeHtml;
    const session = {
        adapter, options, projectId: adapter.projectId,
        existingIds: new Set(adapter.existingIds || []),
        selectedIds: new Set(adapter.existingIds || []),
        partialIds: new Set(adapter.partialIds || []), decisions: new Map(), createdIds: new Set(),
        scopeId: 'all', query: '', filters: {}, view: 'results', sort: 'name', browseSort: 'name', limit: adapter.kind === 'photos' ? 36 : 100,
        scrolls: new Map(), busy: false
    };
    const labels = {
        photos: [i18nT('shared:picker.actions.photosAdd'), i18nT('shared:picker.actions.photosCreate')],
        files: [i18nT('shared:picker.actions.filesAdd'), i18nT('shared:picker.actions.filesCreate')],
        notes: [i18nT('shared:picker.actions.notesAdd'), i18nT('shared:picker.actions.notesCreate')],
        sources: [i18nT('shared:picker.actions.sourcesAdd'), i18nT('shared:picker.actions.sourcesCreate')],
        places: [i18nT('shared:picker.actions.placesAdd'), i18nT('shared:picker.actions.placesCreate')]
    };
    const title = i18nT(`shared:picker.titles.${adapter.kind}`);
    const button = (action, contents, label, extra = '') => `<button type="button" class="icon-button" data-rp-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${contents || ''}</button>`;
    (options.modalOpener || openModal)(`<section class="modal resource-picker" role="dialog" aria-modal="true" data-resource-picker="${adapter.kind}" aria-label="${esc(title)}">
        <header class="modal-header"><div><h2 tabindex="-1" data-rp-heading>${esc(title)}</h2>${adapter.subtitle ? `<p data-user-content title="${esc(adapter.subtitle)}">${esc(adapter.subtitle)}</p>` : ''}</div>${button('close', icon.close, i18nT('common:actions.close'))}</header>
        <div class="rp-toolbar">${adapter.kind === 'files' ? '' : `<button type="button" class="button secondary" data-rp-action="browse">${icon.folder || ''}<span>${esc(i18nT('shared:picker.browse'))}</span></button>`}<label class="app-search-field rp-search">${icon.search}<input type="search" data-rp-search aria-label="${esc(i18nT('shared:picker.search'))}" placeholder="${esc(i18nT('shared:picker.search'))}"></label>${button('filters', icon.filter || icon.settings, i18nT('shared:picker.filters'))}<select data-rp-sort aria-label="${esc(i18nT('shared:picker.sort'))}"><option value="name">${esc(i18nT('shared:picker.sortName'))}</option><option value="updated">${esc(i18nT('shared:picker.sortUpdated'))}</option>${adapter.kind === 'photos' ? `<option value="date">${esc(i18nT('shared:picker.sortPhotoDate'))}</option>` : ''}<option value="relevance" hidden>${esc(i18nT('shared:picker.sortRelevance'))}</option></select><button type="button" class="button secondary rp-create" data-rp-action="create">${icon.plus}<span>${esc(labels[adapter.kind][1])}</span></button></div>
        <nav class="rp-path" aria-label="${esc(i18nT('shared:picker.location'))}"></nav><div class="rp-error" role="alert" hidden></div>
        <div class="rp-content" tabindex="-1"></div>
        <footer class="modal-footer"><div class="rp-selection-summary"><button type="button" class="rp-selected" data-rp-action="selected"></button><span data-rp-changes></span></div><div class="rp-footer-actions"><button type="button" class="button secondary" data-rp-action="close">${esc(i18nT('common:actions.cancel'))}</button><button type="button" class="button primary" data-rp-action="save">${esc(i18nT('shared:picker.saveChanges'))}</button><button type="button" class="button primary" data-rp-action="preview-transfer" hidden></button><button type="button" class="button secondary" data-rp-action="results" hidden>${esc(i18nT('shared:picker.done'))}</button></div><span class="sr-only" data-rp-live aria-live="polite"></span></footer>
    </section>`);
    const root = modalBackdrop.querySelector('[data-resource-picker]');
    const sortTrigger = rpEnhanceSortControl(root, '[data-rp-sort]');
    root.querySelector('[data-rp-action="filters"]').setAttribute('aria-haspopup', 'dialog');
    root.querySelector('[data-rp-action="filters"]').setAttribute('aria-expanded', 'false');
    session.root = root;
    const content = root.querySelector('.rp-content');
    const records = () => adapter.records().filter(Boolean);
    const idOf = record => String(adapter.id ? adapter.id(record) : record.id);
    const scopes = () => adapter.scopes?.(session) || [{ id: 'all', label: i18nT('shared:picker.allItems') }];
    const key = () => `${session.view}:${session.scopeId}:${session.query}`;
    const remember = () => session.scrolls.set(key(), content.scrollTop);
    const switchView = view =>
    {
        const previous = session.view;
        remember();
        session.view = view;
        session.render();
        const returnButton = previous === 'preview' && view === 'results'
            ? [...root.querySelectorAll('[data-rp-action]')].find(button => button.dataset.rpAction === `preview:${session.previewId}`) : null;
        (returnButton || content).focus({ preventScroll: true });
    };
    const lookup = id => records().find(record => idOf(record) === id);
    const norm = value => String(value || '').normalize('NFKD').toLocaleLowerCase(i18nLanguage());
    session.error = message =>
    {
        const field = root.querySelector('.rp-error');
        field.textContent = message || '';
        field.hidden = !message;
    };
    session.selectCreated = ids =>
    {
        ids.forEach(id =>
        {
            session.selectedIds.add(String(id));
            session.decisions.set(String(id), true);
            session.createdIds.add(String(id));
        });
        session.view = 'results';
        if (adapter.kind === 'files')
        {
            session.query = '';
            root.querySelector('[data-rp-search]').value = '';
            session.sort = session.browseSort;
        }
        session.scrolls.set(key(), 0);
        session.render();
        content.scrollTop = 0;
        root.querySelector('[data-rp-live]').textContent = ['photos', 'files'].includes(adapter.kind)
            ? i18nT('shared:picker.selectedCreatedFiles') : i18nT('shared:picker.selectedCreatedRecord');
    };
    session.openEditor = (launch, editorOptions = {}) =>
    {
        remember();
        const opener = html =>
        {
            openNestedModal(html);
            const editor = modalBackdrop.querySelector('.modal');
            editor?.classList.add('resource-picker-editor-modal');
            if (editorOptions.primaryLabel)
            {
                const submit = editor?.querySelector('button[type="submit"]');
                if (submit) submit.textContent = editorOptions.primaryLabel === 'Create and select' || editorOptions.primaryLabel === 'Create'
                    ? i18nT('shared:picker.actions.create') : editorOptions.primaryLabel === 'Upload and select'
                        ? i18nT('shared:picker.actions.upload') : editorOptions.primaryLabel === 'Done'
                            ? i18nT('shared:picker.done') : editorOptions.primaryLabel;
            }
            return editor;
        };
        return launch(opener);
    };
    session.openForm = (html, bind, editorOptions) => session.openEditor(opener =>
    {
        const editor = opener(html);
        bind?.(editor);
        return editor;
    }, editorOptions);
    const toggle = id =>
    {
        const linked = session.partialIds.has(id) && !session.decisions.has(id) ? true : !session.selectedIds.has(id);
        if (linked) session.selectedIds.add(id);
        else session.selectedIds.delete(id);
        session.decisions.set(id, linked);
        remember();
        session.render();
        [...root.querySelectorAll('[data-rp-check]')].find(field => field.dataset.rpCheck === id)?.focus({ preventScroll: true });
        root.querySelector('[data-rp-live]').textContent = i18nT('shared:picker.selectedLive', { count: session.selectedIds.size });
    };
    const rowHtml = record =>
    {
        const id = idOf(record);
        const detail = adapter.describe(record, session);
        const name = detail.title || adapter.name(record);
        const selected = session.selectedIds.has(id);
        const uploaded = ['photos', 'files'].includes(adapter.kind) && session.createdIds.has(id);
        return `<article class="rp-record ${selected ? 'is-selected' : ''}"><label class="rp-record-select">${detail.imageHtml ? `<div class="rp-thumbnail">${detail.imageHtml}</div>` : `<span class="rp-record-icon">${detail.icon || icon[adapter.kind.slice(0, -1)] || icon.file || ''}</span>`}<span class="rp-record-copy"><span class="rp-record-title"><strong data-user-content title="${esc(name)}">${esc(name)}</strong>${uploaded ? `<span class="rp-uploaded-marker">${esc(i18nT('shared:picker.uploaded'))}</span>` : ''}</span>${detail.description ? `<span class="rp-description" data-user-content>${esc(detail.description)}</span>` : ''}${detail.meta ? `<small data-user-content>${esc(detail.meta)}</small>` : ''}</span><input type="checkbox" data-rp-check="${esc(id)}" value="${esc(id)}" aria-label="${esc(name)}" ${selected ? 'checked' : ''}></label>${adapter.preview ? button(`preview:${id}`, icon.eye || icon.search, i18nT('shared:picker.previewNamed', { name })) : ''}</article>`;
    };
    const emptyHtml = () =>
    {
        const searching = Boolean(session.query.trim() || Object.values(session.filters).some(Boolean));
        const allLinked = adapter.mode !== 'manage' && records().length > 0 && records().every(record => session.existingIds.has(idOf(record)));
        const heading = session.view === 'selected' ? i18nT('shared:picker.empty.nothingSelected')
            : searching ? i18nT('shared:picker.empty.noMatchesFound')
                : allLinked ? i18nT('shared:picker.empty.allLinked') : i18nT(`shared:picker.empty.${adapter.kind}`);
        const description = searching ? i18nT('shared:picker.empty.tryAnotherSearch')
            : allLinked ? i18nT('shared:picker.empty.chooseLocationOrCreateRecord')
                : i18nT('shared:picker.empty.browseOrAddItem');
        const actionLabel = session.view === 'selected' ? i18nT('shared:picker.done') : searching ? i18nT('shared:picker.empty.clearSearchAndFilters') : labels[adapter.kind][1];
        return `<div class="rp-empty"><h3>${esc(heading)}</h3><p>${esc(description)}</p><button type="button" class="button secondary" data-rp-action="${session.view === 'selected' ? 'results' : searching ? 'clear-filters' : 'create'}">${esc(actionLabel)}</button></div>`;
    };
    const results = () =>
    {
        const query = norm(session.query).trim();
        const personTokens = adapter.searchPeople ? personSearchTokens(session.query) : null;
        let items = records();
        if (session.view === 'selected') return items.filter(record => session.selectedIds.has(idOf(record)) || session.decisions.has(idOf(record)) || session.partialIds.has(idOf(record)));
        items = items.filter(record => (!adapter.matchesScope || adapter.matchesScope(record, session.scopeId, session))
            && (!adapter.matchesFilters || adapter.matchesFilters(record, session.filters, session))
            && (!query || query.split(/\s+/).every(word => norm(adapter.searchText?.(record) || adapter.name(record)).includes(word))
                || (personTokens && adapter.searchPeople(record).some(person =>
                    personSearchMatches(personTokens, personSearchHaystack(person))))));
        items.sort((a, b) =>
        {
            if (session.sort === 'relevance' && query)
            {
                const difference = Number(adapter.rank?.(b, query, session) || 0) - Number(adapter.rank?.(a, query, session) || 0);
                if (difference) return difference;
            }
            if (session.sort === 'updated' || session.sort === 'date')
            {
                const get = session.sort === 'date' ? adapter.dateValue : record => adapter.updated?.(record) || record.updatedAt || '';
                const difference = String(get?.(b) || '').localeCompare(String(get?.(a) || ''));
                if (difference) return difference;
            }
            return adapter.name(a).localeCompare(adapter.name(b), i18nLanguage(), { numeric: true });
        });
        return items;
    };
    session.getChanges = () =>
    {
        const choices = new Map(session.decisions);
        session.selectedIds.forEach(id => { if (!session.existingIds.has(id)) choices.set(id, true); });
        session.existingIds.forEach(id => { if (!session.selectedIds.has(id)) choices.set(id, false); });
        const decisions = [...choices].filter(([id, linked]) => session.partialIds.has(id) || linked !== session.existingIds.has(id))
            .map(([id, linked]) => ({ id, linked }));
        return { addedIds: decisions.filter(choice => choice.linked).map(choice => choice.id),
            removedIds: decisions.filter(choice => !choice.linked).map(choice => choice.id), decisions };
    };
    const closeFilters = () =>
    {
        root.querySelector('.rp-filter-panel')?.remove();
        session.filterOpen = false;
        root.querySelector('[data-rp-action="filters"]').setAttribute('aria-expanded', 'false');
    };
    const openFilters = () =>
    {
        if (session.filterOpen) { closeFilters(); return; }
        session.filterOpen = true;
        session.filterDraft = { ...session.filters };
        const panel = document.createElement('section');
        panel.className = 'rp-filter-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', i18nT('shared:picker.filters'));
        panel.innerHTML = `<h3>${esc(i18nT('shared:picker.filters'))}</h3><div class="rp-filters">${adapter.kind === 'photos' ? rpPhotoFilterFieldsMarkup(session.projectId, session.filters) : (adapter.filters?.(session) || []).map(field =>
            `<label class="field ${field.type === 'checkbox' ? 'rp-filter-checkbox' : ''}">${field.type === 'checkbox'
                ? `<input type="checkbox" data-rp-filter="${esc(field.key)}" ${session.filters[field.key] ? 'checked' : ''}>${esc(field.label)}`
                : `<span>${esc(field.label)}</span>${field.type === 'select'
                    ? `<span class="common-select-shell"><select class="common-select" data-rp-filter="${esc(field.key)}">${field.options.map(option => `<option value="${esc(option.value)}" ${String(session.filters[field.key] || '') === String(option.value) ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select><span class="common-select-chevron" aria-hidden="true">${icon.chevron}</span></span>`
                    : `<input class="input" type="date" data-rp-filter="${esc(field.key)}" value="${esc(session.filters[field.key] || '')}">`}`}</label>`).join('')}</div>
            <p class="rp-filter-error" role="alert" hidden></p><div class="rp-filter-actions"><button type="button" class="button secondary" data-rp-action="reset-filters">${esc(i18nT('shared:picker.clearFilters'))}</button><button type="button" class="button primary" data-rp-action="close-filters">${esc(i18nT('shared:picker.done'))}</button></div>`;
        root.append(panel);
        if (adapter.kind === 'photos') rpBindPhotoFilterFields(panel.querySelector('.rp-photo-filters'), { ...session.filters }, values => { session.filters = values; session.render(); });
        const trigger = root.querySelector('[data-rp-action="filters"]');
        const bounds = root.getBoundingClientRect();
        const target = trigger.getBoundingClientRect();
        panel.style.setProperty('--rp-filter-top', `${target.bottom - bounds.top + 8}px`);
        panel.style.setProperty('--rp-filter-right', adapter.kind === 'photos' ? (bounds.width <= 600 ? '12px' : '24px')
            : `${Math.max(12, Math.min(bounds.width - 340, bounds.right - target.right))}px`);
        panel.style.setProperty('--rp-filter-max-height', `${Math.max(180, bounds.bottom - target.bottom - 100)}px`);
        trigger.setAttribute('aria-expanded', 'true');
        panel.querySelector('input,select,button')?.focus({ preventScroll: true });
    };
    const requestClose = () =>
    {
        if (session.busy) return false;
        if (session.filterOpen) { closeFilters(); return false; }
        if (session.view !== 'results') { switchView('results'); return false; }
        const newSourcePending = adapter.kind === 'sources' && session.createdIds.size > 0;
        if (!session.getChanges().decisions.length && !newSourcePending) return true;
        rpConfirmDiscard({ title: i18nT('shared:picker.discardConnectionTitle'),
            message: newSourcePending
                ? i18nT('shared:picker.discardNewSourceMessage')
                : i18nT('shared:picker.discardConnectionMessage'),
            notice: session.createdIds.size && !newSourcePending ? i18nT('shared:picker.discardNoticeRemaining') : '',
            onDiscard: () => closeModal({ force: true }) });
        return false;
    };
    session.render = () =>
    {
        root.setAttribute('aria-busy', String(session.busy));
        root.querySelectorAll('button,input,select').forEach(control => { control.disabled = session.busy; });
        root.dataset.view = session.view;
        root.querySelector('.rp-toolbar').hidden = session.view === 'preview';
        const searchField = root.querySelector('[data-rp-search]');
        if (searchField.value !== session.query) searchField.value = session.query;
        const sortField = root.querySelector('[data-rp-sort]');
        sortField.querySelector('[value="relevance"]').hidden = !session.query.trim();
        sortField.value = session.sort;
        sortTrigger.updateLabel();
        const allScopes = scopes();
        const currentScope = allScopes.find(scope => scope.id === session.scopeId) || allScopes[0];
        const ancestors = [];
        let parent = currentScope?.parentId;
        const seen = new Set();
        while (parent && !seen.has(parent))
        {
            seen.add(parent);
            const scope = allScopes.find(item => item.id === parent);
            if (!scope) break;
            ancestors.unshift(scope);
            parent = scope.parentId;
        }
        if (session.scopeId !== 'all' && !ancestors.some(scope => scope.id === 'all')) ancestors.unshift(allScopes[0]);
        const path = root.querySelector('.rp-path');
        path.hidden = session.view !== 'results';
        path.title = [...ancestors.filter(Boolean), currentScope].filter(Boolean).map(scope => scope.label).join(' / ');
        path.innerHTML = `<span class="rp-path-icon" aria-hidden="true">${adapter.kind === 'files' ? icon.folderyellow : adapter.kind === 'places' ? icon.mapPin : icon.folder}</span>${ancestors.filter(Boolean).map(scope => `<button type="button" data-rp-scope="${esc(scope.id)}" title="${esc(scope.label)}">${esc(scope.label)}</button><span aria-hidden="true">${icon.chevron}</span>`).join('')}<span aria-current="page" title="${esc(currentScope?.label || '')}">${esc(currentScope?.label || '')}</span>`;
        if (session.view === 'browse')
        {
            content.innerHTML = `<h3 class="rp-view-heading">${esc(i18nT('shared:picker.browse'))}</h3><div class="rp-scopes">${allScopes.map(scope => `<button type="button" data-rp-scope="${esc(scope.id)}" class="rp-scope ${scope.id === session.scopeId ? 'is-selected' : ''}" ${scope.parentId ? 'style="padding-left:32px"' : ''}>${scope.icon || icon.folder || ''}<span data-user-content>${esc(scope.label)}</span>${icon.chevron}</button>`).join('')}</div>`;
        }
        else if (session.view === 'filters')
        {
            content.innerHTML = `<div class="rp-filters">${adapter.kind === 'photos' ? rpPhotoFilterFieldsMarkup(session.projectId, session.filters) : (adapter.filters?.(session) || []).map(field => `<label>${field.type === 'checkbox' ? `<input type="checkbox" data-rp-filter="${esc(field.key)}" ${session.filters[field.key] ? 'checked' : ''}>${esc(field.label)}` : `<span>${esc(field.label)}</span>${field.type === 'select' ? `<select data-rp-filter="${esc(field.key)}">${field.options.map(option => `<option value="${esc(option.value)}" ${String(session.filters[field.key] || '') === String(option.value) ? 'selected' : ''}>${esc(option.label)}</option>`).join('')}</select>` : `<input type="date" data-rp-filter="${esc(field.key)}" value="${esc(session.filters[field.key] || '')}">`}`}</label>`).join('')}<button type="button" class="button secondary" data-rp-action="clear-filters">${esc(i18nT('shared:picker.clearFilters'))}</button><button type="button" class="button primary" data-rp-action="results">${esc(i18nT('shared:picker.showResults'))}</button></div>`;
            if (adapter.kind === 'photos') rpBindPhotoFilterFields(content.querySelector('.rp-photo-filters'), { ...session.filters }, values => { session.filters = values; session.render(); });
        }
        else if (session.view === 'preview')
        {
            const record = lookup(session.previewId);
            content.innerHTML = record ? `<div class="rp-preview">${adapter.preview(record, session)}</div>` : `<div class="rp-empty">${esc(i18nT('shared:picker.itemUnavailable'))}</div>`;
            if (record) adapter.bindPreview?.(content, record, session);
        }
        else
        {
            const uploads = session.view === 'results' && adapter.kind === 'photos'
                ? records().filter(record => session.createdIds.has(idOf(record))) : [];
            const items = results().filter(record => !uploads.some(upload => idOf(upload) === idOf(record)));
            const flat = rpFlatResults(session);
            const folders = adapter.kind === 'files' && !flat && session.view === 'results'
                ? allScopes.filter(scope => scope.parentId === session.scopeId) : [];
            const folderHtml = folders.length ? `<div class="rp-scopes">${folders.map(scope => `<button type="button" class="rp-scope" data-rp-scope="${esc(scope.id)}">${icon.folderyellow}<span>${esc(scope.label)}</span>${icon.chevron}</button>`).join('')}</div>` : '';
            const groupedPlaces = adapter.kind === 'places' && session.scopeId === 'all' && !session.query.trim() && session.view === 'results';
            if (groupedPlaces) items.sort((a, b) => placeCountry(a).localeCompare(placeCountry(b), i18nLanguage()));
            const visible = items.slice(0, session.limit);
            let rows = visible.map(rowHtml).join('');
            if (adapter.kind === 'files' && flat && session.view === 'results')
            {
                const groups = new Map();
                visible.forEach(file =>
                {
                    const folderId = archiveFileFolderId(file);
                    const location = folderId ? archiveFolderPath(folderId) : allScopes[0].label;
                    if (!groups.has(location)) groups.set(location, []);
                    groups.get(location).push(file);
                });
                rows = [...groups].sort(([a], [b]) => a.localeCompare(b, i18nLanguage()))
                    .map(([location, files]) => `<h3 class="rp-view-heading" data-user-content>${esc(location)}</h3>${files.map(rowHtml).join('')}`).join('');
            }
            if (adapter.kind === 'places' && session.scopeId === 'all' && !session.query.trim() && session.view === 'results')
            {
                const groups = new Map();
                visible.forEach(record =>
                {
                    const country = placeCountry(record);
                    const key = !country || country === 'Other places' ? i18nT('shared:picker.otherPlaces') : country;
                    if (!groups.has(key)) groups.set(key, []);
                    groups.get(key).push(record);
                });
                rows = [...groups].sort(([a], [b]) => a.localeCompare(b, i18nLanguage()))
                    .map(([country, group]) => `<h3 class="rp-country-heading" data-user-content>${esc(country)}</h3>${group.map(rowHtml).join('')}`).join('');
            }
            const uploadLabel = i18nT('shared:picker.uploaded');
            const uploadHtml = uploads.length ? `<section class="rp-uploaded-group" aria-label="${esc(uploadLabel)}"><h3 class="rp-uploaded-heading">${esc(uploadLabel)}</h3><div class="rp-results ${adapter.kind === 'photos' ? 'rp-photo-grid' : ''}">${uploads.map(rowHtml).join('')}</div></section>` : '';
            content.innerHTML = uploadHtml + folderHtml + (items.length ? `<div class="rp-results ${adapter.kind === 'photos' ? 'rp-photo-grid' : ''}">${rows}</div>${items.length > session.limit ? `<button type="button" class="button secondary rp-load-more" data-rp-action="more">${esc(i18nT('shared:picker.loadMore'))}</button>` : ''}` : folders.length || uploads.length ? '' : emptyHtml());
        }
        content.scrollTop = session.scrolls.get(key()) || 0;
        content.querySelectorAll('img').forEach(image => { image.loading = 'lazy'; image.decoding = 'async'; });
        content.querySelectorAll('[data-rp-check]').forEach(input =>
        {
            input.indeterminate = session.partialIds.has(input.dataset.rpCheck) && !session.decisions.has(input.dataset.rpCheck);
        });
        const changes = session.getChanges();
        const summary = root.querySelector('.rp-selection-summary');
        summary.hidden = ['preview', 'browse'].includes(session.view);
        root.querySelector('.rp-selected').innerHTML = `${esc(i18nT('shared:picker.selectedButton', { count: session.selectedIds.size }))} ${icon.chevron}`;
        root.querySelector('.rp-selected').disabled = !session.selectedIds.size && !changes.decisions.length && !session.partialIds.size;
        root.querySelector('[data-rp-changes]').textContent = changes.decisions.length
            ? i18nT('shared:picker.changesSummary', { added: changes.addedIds.length, removed: changes.removedIds.length }) : '';
        const save = root.querySelector('[data-rp-action="save"]');
        save.disabled = session.busy || !changes.decisions.length;
        save.hidden = session.view !== 'results';
        root.querySelector('.rp-footer-actions [data-rp-action="close"]').hidden = session.view === 'selected';
        root.querySelector('.rp-footer-actions [data-rp-action="results"]').hidden = session.view !== 'selected';
        const transfer = root.querySelector('[data-rp-action="preview-transfer"]');
        transfer.hidden = session.view !== 'preview';
        transfer.textContent = session.selectedIds.has(session.previewId) ? i18nT('shared:picker.disconnect') : i18nT('shared:picker.connect');
        root.querySelector('[data-rp-action="filters"]').classList.toggle('is-active', Object.values(session.filters).some(Boolean));
        if (session.busy) root.querySelectorAll('button,input,select').forEach(control => { control.disabled = true; });
    };
    session.refresh = session.render;
    root.addEventListener('change', event =>
    {
        if (event.target.matches('[data-rp-check]')) toggle(event.target.dataset.rpCheck);
        if (event.target.matches('[data-rp-filter]'))
        {
            session.filterDraft[event.target.dataset.rpFilter] = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
            const invalid = session.filterDraft.dateFrom && session.filterDraft.dateTo && session.filterDraft.dateFrom > session.filterDraft.dateTo;
            const error = root.querySelector('.rp-filter-error');
            error.hidden = !invalid;
            error.textContent = invalid ? i18nT('shared:picker.endDateBeforeStart') : '';
            if (!invalid)
            {
                session.filters = { ...session.filterDraft };
                session.render();
            }
        }
        if (event.target.matches('[data-rp-sort]'))
        {
            session.sort = event.target.value;
            if (!session.query.trim()) session.browseSort = session.sort;
            session.render();
        }
    });
    root.querySelector('[data-rp-search]').addEventListener('input', event =>
    {
        const hadQuery = Boolean(session.query.trim());
        session.query = event.target.value;
        session.view = 'results'; session.limit = adapter.kind === 'photos' ? 36 : 100;
        if (!session.query.trim()) session.sort = session.browseSort;
        else if (!hadQuery) session.sort = 'relevance';
        const sort = root.querySelector('[data-rp-sort]');
        sort.querySelector('[value="relevance"]').hidden = !session.query.trim();
        sort.value = session.sort;
        session.render();
    });
    root.addEventListener('click', async event =>
    {
        const scope = event.target.closest('[data-rp-scope]');
        if (scope) { remember(); session.scopeId = scope.dataset.rpScope; session.view = 'results'; session.render(); return; }
        const action = event.target.closest('[data-rp-action]')?.dataset.rpAction;
        if (!action) return;
        if (action.startsWith('preview:')) { closeFilters(); session.previewId = action.slice(8); switchView('preview'); }
        else if (action === 'close' && !session.busy) closeModal();
        else if (action === 'preview-transfer') { toggle(session.previewId); switchView('results'); }
        else if (action === 'filters') openFilters();
        else if (action === 'close-filters') { closeFilters(); root.querySelector('[data-rp-action="filters"]').focus(); }
        else if (['browse', 'selected', 'results'].includes(action)) { closeFilters(); switchView(session.view === action && action !== 'results' ? 'results' : action); }
        else if (action === 'more') { remember(); session.limit += adapter.kind === 'photos' ? 36 : 100; session.render(); }
        else if (action === 'reset-filters')
        {
            session.filters = {};
            closeFilters();
            session.render();
            openFilters();
        }
        else if (action === 'clear-filters')
        {
            session.filters = {};
            session.filterDraft = {};
            const reopen = session.filterOpen;
            closeFilters();
            session.query = '';
            session.sort = session.browseSort;
            root.querySelector('[data-rp-search]').value = '';
            root.querySelector('[data-rp-sort]').value = session.browseSort;
            root.querySelector('[data-rp-sort] [value="relevance"]').hidden = true;
            switchView('results');
            if (reopen) openFilters();
        }
        else if (action === 'create') adapter.create?.(session);
        else if (action === 'manage') adapter.manage?.(session);
        else if (action === 'save' && !session.busy)
        {
            const valid = adapter.validate?.(session);
            if (currentProjectId() !== session.projectId || valid === false || typeof valid === 'string') { session.error(typeof valid === 'string' ? valid : i18nT('shared:picker.destinationUnavailable')); return; }
            const ids = [...session.selectedIds];
            const changes = session.getChanges();
            if (changes.addedIds.some(id => !lookup(id))) { session.error(i18nT('shared:picker.itemSelectionUnavailable')); return; }
            session.busy = true; session.render();
            try
            {
                const result = await adapter.commit(ids, { session, mode: 'manage', existingIds: [...session.existingIds], changes });
                if (result === false || result === null || result?.ok === false)
                {
                    if (!result?.cancelled) session.error(result?.message || i18nT('shared:picker.saveLinksRetry'));
                    else requestAnimationFrame(() => root.querySelector('[data-rp-action="save"]').focus());
                }
                else { closeModal({ force: true }); adapter.afterCommit?.(ids, result, session); }
            }
            catch (error) { session.error(error.message || i18nT('shared:picker.saveLinksFailed')); }
            finally { session.busy = false; session.render(); }
        }
    });
    root.addEventListener('pointerdown', event =>
    {
        if (session.filterOpen && !event.target.closest('.rp-filter-panel,[data-rp-action="filters"]')) closeFilters();
    });
    modalBackdrop.beforeClose = requestClose;
    session.render();
    requestAnimationFrame(() => root.querySelector('[data-rp-heading]')?.focus({ preventScroll: true }));
    return session;
}
