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

function rpOpenArchiveResourcePicker({ ownerType, ownerIds, entityType, suggestedIds = [] })
{
    const projectId = currentProjectId();
    const ids = archiveUniqueIds(ownerIds);
    const ownersValid = () => ids.length > 0 && ids.every(id =>
    {
        const record = archiveConnectionRecord(ownerType, id);
        return record && !record.deleted && record.projectId === projectId;
    });
    if (!ownersValid()) return null;
    // Linked to every owner, or to some of them, counted from the owners' own links.
    const counts = new Map();
    ids.forEach(id => new Set(archiveConnectionIds(ownerType, id, entityType)).forEach(recordId => counts.set(recordId, (counts.get(recordId) || 0) + 1)));
    const available = entityType === 'person' ? null : new Set((archiveEntityConfig(entityType)?.records() || []).filter(record => record.projectId === projectId).map(record => record.id));
    const linked = [...counts].filter(([recordId]) => !available || available.has(recordId));
    const existing = linked.filter(([, count]) => count === ids.length).map(([recordId]) => recordId);
    const partialIds = linked.filter(([, count]) => count < ids.length).map(([recordId]) => recordId);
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
    if (entityType === 'person') return rpOpenPeoplePicker({ ...base, existingIds: existing, suggestedIds });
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
    });
    return sortTrigger;
}

// Picker filters use the shared Filters fields (#745). Adapter fields are
// { key, label, type: 'checkbox' | 'select' | 'person', options }.
function rpPersonFilterOptions(projectId)
{
    const context = acquireProjectReadModel(projectId);
    return context.read('people:picker-filter-options', ['people'], () => projectPeopleIndex(context).eligible.map(person => ({
        value: person.id, person, recordKind: 'person', records: [person],
        label: peopleDisplayPersonName(person)
    })), [state.language]);
}

function rpFilterSchema(fields, projectId)
{
    return fields.map(field => Object.freeze(field.type === 'checkbox'
        ? { key: field.key, label: field.label, control: 'boolean', defaultValue: false }
        : field.type === 'person'
            ? { key: field.key, label: field.label, control: 'combobox', layout: 'full', defaultValue: '',
                placeholder: i18nT('shared:mediaPicker.searchPeople'), searchOnly: true, personSearch: true,
                getOptions: () => rpPersonFilterOptions(projectId),
                renderSelectedIdentity: (id, label) => sharedFilterPersonIdentity(
                    projectPeopleIndex(acquireProjectReadModel(projectId)).eligibleById.get(id), label) }
            : { key: field.key, label: field.label, control: 'select', defaultValue: '', getOptions: () => field.options }));
}

// Photo pickers outside the resource picker filter by favourite, optionally "tagged with this person", and person.
function rpPhotoFilterSchema(projectId, { tagged = false } = {})
{
    return rpFilterSchema([
        { key: 'favorite', label: i18nT('shared:mediaPicker.favoritesOnly'), type: 'checkbox' },
        ...(tagged ? [{ key: 'tagged', label: i18nT('shared:mediaPicker.taggedWithPerson'), type: 'checkbox' }] : []),
        { key: 'person', label: i18nT('shared:mediaPicker.person'), type: 'person' }
    ], projectId);
}

// Opening the popover focuses the popover itself, not its first field; Tab moves into the fields.
function rpFocusFilterPanel(panel)
{
    panel.tabIndex = -1;
    panel.focus({ preventScroll: true });
}

// The Filters popover body: shared fields, then Reset filters and Done.
function rpFilterPanelMarkup(schema, values, prefix)
{
    return `<h3>${escapeHtml(i18nT('shared:picker.filters'))}</h3>
        <div class="rp-filters">${renderSharedFilterFields({ schema, values, prefix })}</div>
        <div class="rp-filter-actions"><button type="button" class="button secondary" data-rp-action="reset-filters">${escapeHtml(sharedFilterText('resetFilters'))}</button><button type="button" class="button primary" data-rp-action="close-filters">${escapeHtml(i18nT('shared:picker.done'))}</button></div>`;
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
        // Records shown as added that this window cannot remove; they are not part of the selection.
        alreadyAddedIds: new Set(adapter.alreadyAddedIds || []),
        partialIds: new Set(adapter.partialIds || []), decisions: new Map(), createdIds: new Set(),
        // Linked records open at the top (#986). The set is fixed when the dialog opens, so ticking
        // or unticking never moves a row and an accidental untick stays in view.
        pinnedIds: new Set([...(adapter.existingIds || []), ...(adapter.partialIds || []), ...(adapter.alreadyAddedIds || [])].map(String)),
        suggestedIds: new Set((adapter.suggestedIds || []).map(String)),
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
    const title = adapter.heading || (adapter.addOnly ? labels[adapter.kind][0] : i18nT(`shared:picker.titles.${adapter.kind}`));
    const createLabel = adapter.createLabel || labels[adapter.kind]?.[1] || '';
    const choose = adapter.mode === 'choose';
    const button = (action, contents, label, extra = '') => `<button type="button" class="icon-button" data-rp-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${contents || ''}</button>`;
    (options.modalOpener || openModal)(`<section class="modal resource-picker" role="dialog" aria-modal="true" data-resource-picker="${adapter.kind}" aria-label="${esc(title)}">
        <header class="modal-header"><div><h2 tabindex="-1" data-rp-heading>${esc(title)}</h2>${adapter.subtitle ? `<p data-user-content title="${esc(adapter.subtitle)}">${esc(adapter.subtitle)}</p>` : ''}</div>${button('close', icon.close, i18nT('common:actions.close'))}</header>
        <div class="rp-toolbar">${adapter.kind === 'files' ? '' : `<button type="button" class="button secondary" data-rp-action="browse">${icon.folder || ''}<span>${esc(i18nT('shared:picker.browse'))}</span></button>`}<label class="app-search-field rp-search">${icon.search}<input type="search" data-rp-search aria-label="${esc(i18nT('shared:picker.search'))}" placeholder="${esc(i18nT('shared:picker.search'))}"></label>${button('filters', icon.filter || icon.settings, i18nT('shared:picker.filters'))}<select data-rp-sort aria-label="${esc(i18nT('shared:picker.sort'))}"><option value="name">${esc(i18nT('shared:picker.sortName'))}</option><option value="updated">${esc(i18nT('shared:picker.sortUpdated'))}</option>${adapter.kind === 'photos' ? `<option value="date">${esc(i18nT('shared:picker.sortPhotoDate'))}</option>` : ''}<option value="relevance" hidden>${esc(i18nT('shared:picker.sortRelevance'))}</option></select>${adapter.create ? `<button type="button" class="button secondary rp-create" data-rp-action="create">${icon.plus}<span>${esc(createLabel)}</span></button>` : ''}</div>
        <nav class="rp-path" aria-label="${esc(i18nT('shared:picker.location'))}"></nav><div class="rp-error" role="alert" hidden></div>
        <div class="rp-content" tabindex="-1"></div>
        <footer class="modal-footer"><div class="rp-selection-summary"><button type="button" class="rp-selected" data-rp-action="selected"></button><span data-rp-changes></span></div><div class="rp-footer-actions"><button type="button" class="button secondary" data-rp-action="close">${esc(i18nT('common:actions.cancel'))}</button><button type="button" class="button primary" data-rp-action="save">${esc(adapter.saveLabel || (adapter.addOnly ? title : i18nT('shared:picker.saveChanges')))}</button><button type="button" class="button primary" data-rp-action="preview-transfer" hidden></button><button type="button" class="button secondary" data-rp-action="results" hidden>${esc(i18nT('shared:picker.done'))}</button></div><span class="sr-only" data-rp-live aria-live="polite"></span></footer>
    </section>`);
    const root = modalBackdrop.querySelector('[data-resource-picker]');
    if (adapter.sortable === false) root.querySelector('[data-rp-sort]').remove();
    const sortTrigger = adapter.sortable === false ? { updateLabel() {} } : rpEnhanceSortControl(root, '[data-rp-sort]');
    if (!adapter.filters) root.querySelector('[data-rp-action="filters"]').remove();
    if ((adapter.scopes?.({}) || []).length < 2) root.querySelector('[data-rp-action="browse"]')?.remove();
    root.querySelector('[data-rp-action="filters"]')?.setAttribute('aria-haspopup', 'dialog');
    root.querySelector('[data-rp-action="filters"]')?.setAttribute('aria-expanded', 'false');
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
        const linked = choose || (session.partialIds.has(id) && !session.decisions.has(id) ? true : !session.selectedIds.has(id));
        if (choose) { session.selectedIds.clear(); session.decisions.clear(); }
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
        const alreadyAdded = session.alreadyAddedIds.has(id);
        const selected = alreadyAdded || session.selectedIds.has(id);
        const uploaded = ['photos', 'files'].includes(adapter.kind) && session.createdIds.has(id);
        const partly = session.partialIds.has(id) && !session.decisions.has(id);
        const unavailable = adapter.unavailable?.(record) || '';
        return `<article class="rp-record ${alreadyAdded ? 'is-already-added' : selected ? 'is-selected' : unavailable ? 'is-unavailable' : ''}"><label class="rp-record-select">${detail.imageHtml ? `<div class="rp-thumbnail">${detail.imageHtml}</div>` : `<span class="rp-record-icon">${detail.icon || icon[adapter.kind.slice(0, -1)] || icon.file || ''}</span>`}<span class="rp-record-copy"><span class="rp-record-title"><strong data-user-content title="${esc(name)}">${esc(name)}</strong>${uploaded ? `<span class="rp-uploaded-marker">${esc(i18nT('shared:picker.uploaded'))}</span>` : ''}${alreadyAdded ? `<span class="rp-already-added-marker">${esc(i18nT('shared:picker.alreadyAdded'))}</span>` : partly ? `<span class="rp-already-added-marker">${esc(i18nT('shared:picker.partlyAdded'))}</span>` : ''}</span>${detail.description ? `<span class="rp-description" data-user-content>${esc(detail.description)}</span>` : ''}${detail.meta ? `<small data-user-content>${esc(detail.meta)}</small>` : ''}${unavailable ? `<small>${esc(unavailable)}</small>` : ''}</span><input type="${choose ? 'radio' : 'checkbox'}" ${choose ? 'name="rp-choice"' : ''} data-rp-check="${esc(id)}" value="${esc(id)}" aria-label="${esc(name)}" ${selected ? 'checked' : ''} ${alreadyAdded || unavailable ? 'disabled' : ''}></label>${adapter.preview ? button(`preview:${id}`, icon.eye || icon.search, i18nT('shared:picker.previewNamed', { name })) : ''}</article>`;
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
        const action = session.view === 'selected' ? 'results' : searching ? 'clear-filters' : adapter.create ? 'create' : '';
        const actionLabel = action === 'results' ? i18nT('shared:picker.done') : action === 'clear-filters' ? i18nT('shared:picker.empty.clearSearchAndFilters') : createLabel;
        return `<div class="rp-empty"><h3>${esc(heading)}</h3><p>${esc(description)}</p>${action ? `<button type="button" class="button secondary" data-rp-action="${action}">${esc(actionLabel)}</button>` : ''}</div>`;
    };
    // Search, filters and sort. With ignoreScope the records come from every scope (the linked
    // section lists linked records wherever they are filed).
    const results = ({ ignoreScope = false } = {}) =>
    {
        const query = norm(session.query).trim();
        const words = query ? query.split(/\s+/) : [];
        const personTokens = adapter.searchPeople ? personSearchTokens(session.query) : null;
        // A searchable adapter (people) ranks matches itself from a cached index.
        const scores = query && adapter.search ? adapter.search(session.query, session) : null;
        let items = records();
        if (session.view === 'selected') return items.filter(record => session.selectedIds.has(idOf(record)) || session.decisions.has(idOf(record)) || session.partialIds.has(idOf(record)));
        items = items.filter(record => (ignoreScope || !adapter.matchesScope || adapter.matchesScope(record, session.scopeId, session))
            && (!adapter.matchesFilters || adapter.matchesFilters(record, session.filters, session))
            && (!query || (scores ? scores.has(idOf(record)) : words.every(word => norm(adapter.searchText?.(record) || adapter.name(record)).includes(word))
                || (personTokens && adapter.searchPeople(record).some(person =>
                    personSearchMatches(personTokens, personSearchHaystack(person)))))));
        const names = new Map();
        const nameOf = record => { const id = idOf(record); if (!names.has(id)) names.set(id, adapter.name(record)); return names.get(id); };
        const collator = new Intl.Collator(i18nLanguage(), { numeric: true });
        // Callers with ranked candidates keep their order; a search still puts better matches first.
        if (adapter.sortable === false) return scores ? items.sort((a, b) => (scores.get(idOf(b)) || 0) - (scores.get(idOf(a)) || 0)) : items;
        items.sort((a, b) =>
        {
            if (session.sort === 'relevance' && query)
            {
                const difference = scores ? (scores.get(idOf(b)) || 0) - (scores.get(idOf(a)) || 0)
                    : Number(adapter.rank?.(b, query, session) || 0) - Number(adapter.rank?.(a, query, session) || 0);
                if (difference) return difference;
            }
            if (session.sort === 'updated' || session.sort === 'date')
            {
                const get = session.sort === 'date' ? adapter.dateValue : record => adapter.updated?.(record) || record.updatedAt || '';
                const difference = String(get?.(b) || '').localeCompare(String(get?.(a) || ''));
                if (difference) return difference;
            }
            return collator.compare(nameOf(a), nameOf(b));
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
        root.querySelector('[data-rp-action="filters"]')?.setAttribute('aria-expanded', 'false');
    };
    const openFilters = () =>
    {
        if (session.filterOpen) { closeFilters(); return; }
        session.filterOpen = true;
        const panel = document.createElement('section');
        panel.className = 'rp-filter-panel';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', i18nT('shared:picker.filters'));
        const schema = rpFilterSchema(adapter.filters?.(session) || [], session.projectId);
        panel.innerHTML = rpFilterPanelMarkup(schema, session.filters, 'rp-filter');
        root.append(panel);
        // Filters apply as they change; Reset filters clears them and Done closes the popover.
        bindSharedFilterFields(panel, { schema, values: session.filters, prefix: 'rp-filter', onChange: values =>
        {
            session.filters = values;
            session.render();
        } });
        const trigger = root.querySelector('[data-rp-action="filters"]');
        const bounds = root.getBoundingClientRect();
        const target = trigger.getBoundingClientRect();
        panel.style.setProperty('--rp-filter-top', `${target.bottom - bounds.top + 8}px`);
        panel.style.setProperty('--rp-filter-right', adapter.kind === 'photos' ? (bounds.width <= 600 ? '12px' : '24px')
            : `${Math.max(12, Math.min(bounds.width - 340, bounds.right - target.right))}px`);
        panel.style.setProperty('--rp-filter-max-height', `${Math.max(180, bounds.bottom - target.bottom - 100)}px`);
        trigger.setAttribute('aria-expanded', 'true');
        rpFocusFilterPanel(panel);
    };
    const requestClose = () =>
    {
        if (session.busy) return false;
        if (session.filterOpen) { closeFilters(); return false; }
        if (session.view !== 'results') { switchView('results'); return false; }
        const newSourcePending = adapter.kind === 'sources' && session.createdIds.size > 0;
        if (choose || (!session.getChanges().decisions.length && !newSourcePending)) return true;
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
        if (sortField)
        {
            sortField.querySelector('[value="relevance"]').hidden = !session.query.trim();
            sortField.value = session.sort;
        }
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
        path.hidden = session.view !== 'results' || allScopes.length < 2;
        path.title = [...ancestors.filter(Boolean), currentScope].filter(Boolean).map(scope => scope.label).join(' / ');
        path.innerHTML = `<span class="rp-path-icon" aria-hidden="true">${adapter.kind === 'files' ? icon.folderyellow : adapter.kind === 'places' ? icon.mapPin : icon.folder}</span>${ancestors.filter(Boolean).map(scope => `<button type="button" data-rp-scope="${esc(scope.id)}" title="${esc(scope.label)}">${esc(scope.label)}</button><span aria-hidden="true">${icon.chevron}</span>`).join('')}<span aria-current="page" title="${esc(currentScope?.label || '')}">${esc(currentScope?.label || '')}</span>`;
        if (session.view === 'browse')
        {
            content.innerHTML = `<h3 class="rp-view-heading">${esc(i18nT('shared:picker.browse'))}</h3><div class="rp-scopes">${allScopes.map(scope => `<button type="button" data-rp-scope="${esc(scope.id)}" class="rp-scope ${scope.id === session.scopeId ? 'is-selected' : ''}" ${scope.parentId ? 'style="padding-left:32px"' : ''}>${scope.icon || icon.folder || ''}<span data-user-content>${esc(scope.label)}</span>${icon.chevron}</button>`).join('')}</div>`;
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
            const uploadIds = new Set(uploads.map(idOf));
            // Linked records come first on the top level of every picker (#986), whatever folder or
            // category they are filed in; inside a folder or category the list is plain.
            const topLevel = session.view === 'results' && session.scopeId === allScopes[0]?.id;
            const pinned = topLevel && session.pinnedIds.size
                ? results({ ignoreScope: true }).filter(record => session.pinnedIds.has(idOf(record)) && !uploadIds.has(idOf(record))) : [];
            const pinnedIds = new Set(pinned.map(idOf));
            let items = results().filter(record => !uploadIds.has(idOf(record)) && !pinnedIds.has(idOf(record)));
            // Suggestions follow the linked records while nothing is typed.
            const suggested = topLevel && !session.query.trim() && session.suggestedIds.size
                ? items.filter(record => session.suggestedIds.has(idOf(record))) : [];
            if (suggested.length) items = items.filter(record => !session.suggestedIds.has(idOf(record)));
            const flat = rpFlatResults(session);
            const folders = adapter.kind === 'files' && !flat && session.view === 'results'
                ? allScopes.filter(scope => scope.parentId === session.scopeId) : [];
            const folderHtml = folders.length ? `<div class="rp-scopes">${folders.map(scope => `<button type="button" class="rp-scope" data-rp-scope="${esc(scope.id)}">${icon.folderyellow}<span>${esc(scope.label)}</span>${icon.chevron}</button>`).join('')}</div>` : '';
            const groupedPlaces = adapter.kind === 'places' && session.scopeId === 'all' && !session.query.trim() && session.view === 'results';
            if (groupedPlaces) items.sort((a, b) => placeCountry(a).localeCompare(placeCountry(b), i18nLanguage()));
            const visible = items.slice(0, session.limit);
            let rows = visible.map(rowHtml).join('');
            let grouped = false;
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
                grouped = true;
            }
            if (groupedPlaces)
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
                grouped = true;
            }
            const grid = adapter.kind === 'photos' ? 'rp-photo-grid' : '';
            const section = (heading, list, extra = '') => `<section class="rp-group ${extra}" aria-label="${esc(heading)}"><h3 class="rp-view-heading">${esc(heading)}</h3><div class="rp-results ${grid}">${list.map(rowHtml).join('')}</div></section>`;
            const pinnedHtml = pinned.length ? section(i18nT(`shared:picker.linkedHeading.${choose ? 'choice' : adapter.kind}`, { count: pinned.length }), pinned, 'rp-linked-group') : '';
            const suggestedHtml = suggested.length ? section(adapter.suggestedLabel || i18nT('shared:picker.suggested'), suggested) : '';
            const restHeading = (pinned.length || suggested.length) && (items.length || folders.length) && !grouped
                ? `<h3 class="rp-view-heading">${esc(allScopes[0].label)}</h3>` : '';
            const uploadLabel = i18nT('shared:picker.uploaded');
            const uploadHtml = uploads.length ? `<section class="rp-uploaded-group" aria-label="${esc(uploadLabel)}"><h3 class="rp-uploaded-heading">${esc(uploadLabel)}</h3><div class="rp-results ${grid}">${uploads.map(rowHtml).join('')}</div></section>` : '';
            const restHtml = items.length ? `<div class="rp-results ${grid}">${rows}</div>${items.length > session.limit ? `<button type="button" class="button secondary rp-load-more" data-rp-action="more">${esc(i18nT('shared:picker.loadMore'))}</button>` : ''}` : '';
            content.innerHTML = uploadHtml + pinnedHtml + suggestedHtml + restHeading + folderHtml + restHtml
                || (folders.length || uploads.length ? '' : emptyHtml());
        }
        content.scrollTop = session.scrolls.get(key()) || 0;
        content.querySelectorAll('img').forEach(image => { image.loading = 'lazy'; image.decoding = 'async'; });
        content.querySelectorAll('[data-rp-check]').forEach(input =>
        {
            input.indeterminate = session.partialIds.has(input.dataset.rpCheck) && !session.decisions.has(input.dataset.rpCheck);
        });
        const changes = session.getChanges();
        const summary = root.querySelector('.rp-selection-summary');
        summary.hidden = choose || ['preview', 'browse'].includes(session.view);
        root.querySelector('.rp-selected').innerHTML = `${esc(i18nT('shared:picker.selectedButton', { count: session.selectedIds.size }))} ${icon.chevron}`;
        root.querySelector('.rp-selected').disabled = !session.selectedIds.size && !changes.decisions.length && !session.partialIds.size;
        root.querySelector('[data-rp-changes]').textContent = !changes.decisions.length || adapter.addOnly ? ''
            : ['albums', 'collections'].includes(adapter.kind) ? rpMembershipChangeSummary(new Map(changes.decisions.map(choice => [choice.id, choice.linked])), adapter.kind)
                : i18nT('shared:picker.changesSummary', { added: changes.addedIds.length, removed: changes.removedIds.length });
        const save = root.querySelector('[data-rp-action="save"]');
        save.disabled = session.busy || !changes.decisions.length;
        save.hidden = session.view !== 'results';
        root.querySelector('.rp-footer-actions [data-rp-action="close"]').hidden = session.view === 'selected';
        root.querySelector('.rp-footer-actions [data-rp-action="results"]').hidden = session.view !== 'selected';
        const transfer = root.querySelector('[data-rp-action="preview-transfer"]');
        transfer.hidden = session.view !== 'preview';
        transfer.textContent = session.selectedIds.has(session.previewId) ? i18nT('common:links.remove') : i18nT('shared:picker.connect');
        root.querySelector('[data-rp-action="filters"]')?.classList.toggle('is-active', Object.values(session.filters).some(Boolean));
        if (session.busy) root.querySelectorAll('button,input,select').forEach(control => { control.disabled = true; });
    };
    session.refresh = session.render;
    root.addEventListener('change', event =>
    {
        if (event.target.matches('[data-rp-check]')) toggle(event.target.dataset.rpCheck);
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
        if (sort)
        {
            sort.querySelector('[value="relevance"]').hidden = !session.query.trim();
            sort.value = session.sort;
        }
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
            const reopen = session.filterOpen;
            closeFilters();
            session.query = '';
            session.sort = session.browseSort;
            root.querySelector('[data-rp-search]').value = '';
            if (root.querySelector('[data-rp-sort]'))
            {
                root.querySelector('[data-rp-sort]').value = session.browseSort;
                root.querySelector('[data-rp-sort] [value="relevance"]').hidden = true;
            }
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
