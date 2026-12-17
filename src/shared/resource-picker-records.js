/* Record adapters share the picker session; creation never commits associations. */
const rpRecordRecentPlaces = new Map();

/* Capture the original display field of each seeded record before any editing.
   A matching string alone (even in p1) never authorizes sample translation. */
const rpSamplePersonNameFields = ['display', 'prefix', 'first', 'middle', 'last', 'maiden', 'suffix'];

function rpRecordPickerLabelEntry(kind, record, nameField = '')
{
    if (!record) return ['', ''];
    if (kind === 'person')
    {
        if (nameField) return ['names.' + nameField, String(record.names?.[nameField] || '').trim()];
        const name = formatPersonFullName(record);
        return name ? ['names', name] : ['name', record.name || ''];
    }
    const fields = kind === 'photo' ? ['title', 'filename']
        : kind === 'file' ? ['name', 'title']
            : kind === 'place' ? ['name'] : ['title'];
    const field = fields.find(key => record[key]);
    return field ? [field, record[field]] : ['', ''];
}

function rpRecordPickerLabel(kind, record, nameField = '')
{
    const [field, label] = rpRecordPickerLabelEntry(kind, record, nameField);
    if (kind === 'person' && !nameField && record?.names && (field !== 'names' || isUnnamedFatherPlaceholder(record)))
        return unknownPersonName(record);
    if (!label || !record || i18nIsFallbackLanguage() || !isBuiltInSampleProject(record.projectId)) return label;
    if (kind === 'event' && field === 'title') return projectedEventTitleText(label);
    const resolvedField = kind === 'person' && field === 'names' ? 'fullName' : field;
    if (typeof localizedBuiltInSampleField === 'function')
        return localizedBuiltInSampleField(kind, record, resolvedField, { projectId: record.projectId });
    return label;
}

function rpRecordIds(values)
{
    return [...new Set((values || []).filter(Boolean))];
}

function rpRecordProjectValid(projectId)
{
    return Boolean(projectId && validProjectById(projectId)
        && currentProjectId() === projectId);
}

function rpRecordUnavailable()
{
    return i18nT('shared:recordPicker.connectedRecordUnavailable');
}

/* Callers use domain setters; never roll back unrelated project state. */
function rpRecordTransaction(save)
{
    const result = save();
    return result && typeof result.then === 'function'
        ? result.then(value => value === undefined ? true : value)
        : result === undefined ? true : result;
}

function rpRecordApplyChanges(currentIds, ids, context)
{
    return context?.changes ? rpApplyConnectionChanges(currentIds, context) : rpRecordIds(ids);
}

function rpCreateNoteForm(session, projectId)
{
    const label = key => escapeHtml(i18nT(key));
    session.openForm(`
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="rpNoteCreateTitle">
          <form data-rp-note-form>
            <div class="modal-header"><h2 id="rpNoteCreateTitle">${label('shared:recordPicker.createNote')}</h2>
              <button type="button" class="close-button" data-close aria-label="${label('common:actions.close')}">${icon.close}</button></div>
            <div class="modal-body form-grid">
              <div class="field"><label for="rpNoteTitle">${label('shared:recordPicker.noteTitle')}</label><input class="input" id="rpNoteTitle" name="title" required maxlength="500" placeholder="${label('shared:recordPicker.noteTitlePlaceholder')}" autocomplete="off"></div>
              <div class="field rp-note-body-field"><label for="rpNoteBody">${label('shared:recordPicker.noteBody')}</label>
                ${typeof window.Quill === 'function' ? renderRichTextToolbar({ id: 'rpNoteToolbar', ariaLabel: i18nT('shared:recordPicker.noteFormatting') }) : ''}
                <div data-rp-note-rich hidden></div><textarea class="input" id="rpNoteBody" name="body" rows="10" placeholder="${label('shared:recordPicker.noteBodyPlaceholder')}"></textarea></div>
              <p data-rp-note-error role="alert" hidden></p>
            </div>
            <div class="modal-footer"><button type="button" class="button secondary" data-close>${label('common:actions.cancel')}</button>
              <button type="submit" class="button primary">${label('shared:recordPicker.create')}</button></div>
          </form>
        </div>`, root =>
    {
        const form = root.querySelector('[data-rp-note-form]');
        const body = form.elements.body;
        let editor = null;
        if (typeof window.Quill === 'function')
        {
            const host = root.querySelector('[data-rp-note-rich]');
            host.hidden = false;
            editor = new window.Quill(host, { theme: 'snow', placeholder: i18nT('shared:recordPicker.noteBodyPlaceholder'), modules: { toolbar: root.querySelector('#rpNoteToolbar') } });
            editor.root.setAttribute('aria-label', i18nT('shared:recordPicker.noteBody'));
            body.hidden = true;
        }
        let saved = false;
        if (typeof modalBackdrop !== 'undefined') modalBackdrop.beforeClose = () =>
        {
            if (saved || !(form.elements.title.value || (editor ? editor.getText().trim() : body.value))) return true;
            rpConfirmDiscard({ title: i18nT('shared:recordPicker.discardNoteDraftTitle'),
                message: i18nT('shared:recordPicker.discardNoteDraftMessage'),
                onDiscard: () => closeModal({ force: true }) });
            return false;
        };
        form.addEventListener('submit', event =>
        {
            event.preventDefault();
            if (!form.reportValidity()) return;
            if (!rpRecordProjectValid(projectId))
            {
                const error = root.querySelector('[data-rp-note-error]');
                error.textContent = rpRecordUnavailable();
                error.hidden = false;
                return;
            }
            const delta = editor ? normalizeRichTextDelta(editor.getContents()) : null;
            const note = createCentralNote({ projectId, title: form.elements.title.value.trim(),
                contextType: '', contextId: '', collectionIds: [], inheritActiveContext: false,
                inheritActiveCollection: false, activate: false, renderAfterCreate: false,
                focusTitleAfterCreate: false, showCreatedToast: false });
            if (!note) return;
            note.body = delta ? plainTextFromRichTextDelta(delta) : body.value;
            note.bodyDelta = delta;
            note.bodyFormat = delta ? 'quill-delta-v1' : '';
            saved = true;
            session.selectCreated([note.id]);
            closeModal();
        });
    }, { primaryLabel: 'Create' });
}

function rpOpenNotePicker(options = {})
{
    const projectId = options.projectId || currentProjectId();
    if (!rpRecordProjectValid(projectId) || typeof options.onSave !== 'function') return null;
    const excluded = new Set(options.excludeNoteIds || []);
    const connectedIds = new Set([...(options.existingNoteIds || []), ...(options.alreadyAddedNoteIds || [])]);
    const records = () => (sampleData.notes || []).filter(note => note.projectId === projectId
        && !note.deleted && !excluded.has(note.id) && (options.includeArchived || !note.archived || connectedIds.has(note.id)));
    const collections = () => (sampleData.noteCollections || []).filter(collection => collection.projectId === projectId && !collection.deleted);
    const adapter = {
        kind: 'notes', projectId, title: options.title || i18nT('shared:picker.actions.notesAdd'),
        // Subtitle and targetLabel are already display text; never translate a composed sentence.
        subtitle: options.subtitle || options.targetLabel || options.description || '',
        existingIds: rpRecordIds(options.existingNoteIds), addOnly: Boolean(options.alreadyAddedNoteIds), alreadyAddedIds: rpRecordIds(options.alreadyAddedNoteIds), partialIds: options.partialIds || [], mode: 'manage', records,
        name: note => rpRecordPickerLabel('note', note) || i18nT('shared:recordPicker.untitledNote'),
        searchPeople: note => noteEntityRecordsForNote(note, 'person'),
        searchText: note => noteSearchText(note),
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allNotes') },
            ...collections().map(collection => ({ id: `collection:${collection.id}`, label: noteCollectionDisplayName(collection) })),
            { id: 'unfiled', label: i18nT('shared:recordPicker.unfiled') }],
        matchesScope: (note, scopeId) => scopeId === 'all' || (scopeId === 'unfiled'
            ? !(note.collectionIds || []).some(id => collections().some(collection => collection.id === id))
            : (note.collectionIds || []).includes(scopeId.slice('collection:'.length))),
        filters: () => [{ key: 'favorite', label: i18nT('shared:recordPicker.favoritesOnly'), type: 'checkbox' },
            ...(options.includeArchived ? [{ key: 'archived', label: i18nT('shared:recordPicker.includeArchived'), type: 'checkbox' }] : [])],
        matchesFilters: (note, values) => Boolean((!values.favorite || note.favorite) && (!note.archived || connectedIds.has(note.id) || (options.includeArchived && values.archived))),
        describe: note => ({ title: adapter.name(note),
            description: localizedNoteBodyText(note.body || '', projectId, note).replace(/\s+/g, ' ').slice(0, 160),
            meta: note.archived ? i18nT('shared:recordPicker.archived') : '',
            icon: icon.note }),
        rank: (note, query, session) => Number(options.getSuggestionScore?.(note, query, session) || 0),
        preview: note => `<article class="rp-note-preview" data-user-content><h3>${escapeHtml(adapter.name(note))}</h3><div class="rp-note-prose">${renderRichTextDeltaHtml(note.bodyDelta, localizedNoteBodyText(note.body || '', projectId, note))}</div></article>`,
        create: session => rpCreateNoteForm(session, projectId),
        validate: () => rpRecordProjectValid(projectId) || rpRecordUnavailable(),
        commit: (ids, context = {}) =>
        {
            const available = new Set(records().map(note => note.id));
            if (!rpRecordProjectValid(projectId) || (context.changes?.addedIds || ids).some(id => !available.has(id))) return false;
            if (options.validate && options.validate() !== true) return false;
            return rpRecordTransaction(() => options.onSave(ids, context));
        },
        afterCommit: (ids, result, session) =>
        {
            options.afterSave?.();

            const changes = session?.getChanges?.();
            const added = changes?.addedIds?.length || 0;
            const removed = changes?.removedIds?.length || 0;

            if ((!added && !removed) || options.suppressLinkToast === true) return;

            const message = rpLinkChangeMessage('notes', added, removed);

            if (message) showToast(message);
        }

    };
    return openResourcePicker(adapter, options);
}

function rpOpenSourcePicker(options = {})
{
    const projectId = options.projectId || currentProjectId();
    const draftMode = Array.isArray(options.draftSourceIds);
    const target = () => sourceTargetRecord(options.targetType, options.targetId, projectId);
    if (!rpRecordProjectValid(projectId) || (!draftMode && !target()) || (draftMode && typeof options.onDraftSave !== 'function')) return null;
    const records = () => (sampleData.sources || []).filter(source => source.projectId === projectId && !source.deleted);
    const existing = () => draftMode ? options.draftSourceIds : sourceIdsForTarget(options.targetType, options.targetId, projectId);
    const provider = source => String(source.providedBy || '').trim();
    const adapter = {
        kind: 'sources', projectId, title: options.title || i18nT('shared:picker.actions.sourcesAdd'),
        subtitle: !draftMode && target() ? rpRecordPickerLabel(options.targetType, target())
            || (options.targetType === 'event' && target().title ? projectedEventTitleText(target().title) : i18nT('shared:recordPicker.connectSourcesSubtitle'))
            : options.subtitle || i18nT('shared:recordPicker.connectSourcesSubtitle'),
        existingIds: rpRecordIds(existing()), partialIds: options.partialIds || [], records, mode: 'manage',
        name: source => rpRecordPickerLabel('source', source) || i18nT('shared:recordPicker.untitledSource'),
        searchText: source => [source.title, adapter.name(source), provider(source),
            archiveSourceDisplayField(source, 'providedBy'), archiveSourceCustodialPlaceLabel(source),
            archiveSourceCustodialPlaceDisplayLabel(source), source.reference,
            archiveSourceDisplayField(source, 'reference'), source.notes,
            archiveSourceDisplayField(source, 'notes'), source.url,
            localizedSourceCategoryLabel(source.category, '')].filter(Boolean).join(' '),
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allSources') },
            ...SOURCE_CATEGORIES.map(category => ({ id: category.value, label: localizedSourceCategoryShortLabel(category.value) })),
            { id: 'uncategorized', label: i18nT('shared:recordPicker.uncategorized') }],
        matchesScope: (source, scopeId) => scopeId === 'all' || (scopeId === 'uncategorized'
            ? !SOURCE_CATEGORIES.some(category => category.value === source.category) : source.category === scopeId),
        filters: () => [{ key: 'provider', label: i18nT('shared:recordPicker.provider'), type: 'select',
            options: [{ value: '', label: i18nT('shared:recordPicker.allProviders') },
                ...[...new Set(records().map(provider).filter(Boolean))].sort().map(value => ({ value,
                    label: archiveSourceDisplayField(records().find(source => provider(source) === value), 'providedBy') }))] },
            { key: 'favorite', label: i18nT('shared:recordPicker.favoritesOnly'), type: 'checkbox' }],
        matchesFilters: (source, values) => Boolean((!values.provider || provider(source) === values.provider) && (!values.favorite || source.favorite)),
        describe: source => ({ title: adapter.name(source), description: provider(source) === String(source.title || '').trim() ? '' : archiveSourceDisplayField(source, 'providedBy'),
            meta: [localizedSourceCategoryLabel(source.category, ''), archiveSourceDisplayField(source, 'reference')].filter(Boolean).join(' · '), icon: icon.archive }),
        preview: source =>
        {
            const urlLabel = i18nT('shared:recordPicker.url');
            const fields = [[i18nT('shared:recordPicker.provider'), archiveSourceDisplayField(source, 'providedBy')], [i18nT('shared:recordPicker.storedAt'), archiveSourceCustodialPlaceDisplayLabel(source)], [i18nT('shared:recordPicker.reference'), archiveSourceDisplayField(source, 'reference')], [urlLabel, source.url]];
            const rows = fields.filter(([, value]) => value && value !== adapter.name(source)).map(([label, value]) =>
            {
                let validUrl = false;
                try { validUrl = label === urlLabel && ['http:', 'https:'].includes(new URL(value).protocol); } catch (_) { /* Plain text reference. */ }
                return `<dt>${escapeHtml(label)}</dt><dd data-user-content>${validUrl ? `<a href="${escapeHtml(value)}" target="_blank" rel="noopener noreferrer">${escapeHtml(value)}</a>` : escapeHtml(value)}</dd>`;
            }).join('');
            return `<article class="rp-source-preview"><header><span aria-hidden="true">${icon.archive}</span><div><h3 data-user-content>${escapeHtml(adapter.name(source))}</h3><p>${escapeHtml(localizedSourceCategoryLabel(source.category, ''))}</p></div></header>${rows ? `<dl>${rows}</dl>` : ''}${source.notes ? `<section><h4>${escapeHtml(i18nT('shared:recordPicker.notes'))}</h4><p data-user-content>${escapeHtml(archiveSourceDisplayField(source, 'notes'))}</p></section>` : ''}</article>`;
        },
        create: session => session.openEditor(modalOpener => openArchiveSourceModal('', {
            modalOpener, targetProjectId: projectId, onCreated: source => session.selectCreated([source.id])
        }), { primaryLabel: 'Create' }),
        validate: () => (rpRecordProjectValid(projectId) && (draftMode || target()?.projectId === projectId)) || rpRecordUnavailable(),
        commit: (ids, context = {}) =>
        {
            const available = new Set(records().map(source => source.id));
            if (adapter.validate() !== true || (context.changes?.addedIds || ids).some(id => !available.has(id))) return false;
            return rpRecordTransaction(() =>
            {
                if (options.validate && options.validate() !== true) return false;
                if (draftMode) return options.onDraftSave(ids, context);
                const next = rpRecordApplyChanges(existing(), ids, context);
                const saved = setSourceIdsForTarget(options.targetType, options.targetId, next, { projectId });
                if (!Array.isArray(saved) || saved.length !== next.length || !next.every(id => saved.includes(id))) return false;
                // A source added to an event is also linked to the person it was added for.
                const added = context.changes?.addedIds || [];
                if (!options.linkedPersonId || !added.length) return true;
                const personIds = sourceIdsForTarget('person', options.linkedPersonId, projectId);
                return Array.isArray(setSourceIdsForTarget('person', options.linkedPersonId,
                    archiveUniqueIds([...personIds, ...added]), { projectId }));
            });
        },
        afterCommit: (ids, result, session) =>
        {
            options.afterSave?.();

            const changes = session?.getChanges?.();
            const added = changes?.addedIds?.length || 0;
            const removed = changes?.removedIds?.length || 0;

            if (!added && !removed) return;

            const message = rpLinkChangeMessage('sources', added, removed);

            if (message) showToast(message);
        }
    };
    return openResourcePicker(adapter, options);
}


function rpOpenPlacePicker(options = {})
{
    const context = options.linkContext || null;
    const noteId = options.noteId || state.selectedNoteId;
    const note = () => getNote(noteId, { includeArchived: true, projectId });
    const projectId = context?.projectId || options.projectId
        || getNote(noteId, { includeArchived: true })?.projectId || currentProjectId();
    if (!rpRecordProjectValid(projectId) || (!context && !note())) return null;
    const mode = 'manage';
    const records = () => projectPlaces(projectId);
    const existing = () => rpRecordIds(context ? context.getPlaceIds?.() || context.initialPlaceIds : note()?.linkedPlaceIds);
    const suggested = () => new Set(context ? context.suggestedPlaceIds || [] : notesSuggestedPlaceIds(note()));
    const names = place => [place, placeDisplayRecord(place)].flatMap(item => [item.name, placePrimaryName(item), placeSecondaryName(item)])
        .concat(placeAlternativeNames(place), placeDisplayAlternativeNames(place)).filter(Boolean);
    const recent = () => rpRecordRecentPlaces.get(projectId) || [];
    const adapter = {
        kind: 'places', projectId, title: options.title || context?.title || (mode === 'manage' ? 'Manage places' : 'Add places'),
        subtitle: options.subtitle || context?.subtitle || rpRecordPickerLabel('note', note()),
        existingIds: existing(), partialIds: options.partialIds || context?.partialIds || [], mode, records, name: place => placePrimaryName(placeDisplayRecord(place)),
        searchText: place => [...names(place), place.country, place.region, place.city, place.address].filter(Boolean).join(' '),
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allPlaces') },
            { id: 'contextSuggested', label: i18nT('shared:recordPicker.suggestedPlaces') },
            { id: 'recent', label: i18nT('shared:recordPicker.recentPlaces') }],
        matchesScope: (place, scopeId) => scopeId === 'all' || (scopeId === 'contextSuggested' ? suggested().has(place.id) : scopeId === 'recent' && recent().includes(place.id)),
        filters: () => [{ key: 'coordinates', label: i18nT('shared:recordPicker.withCoordinates'), type: 'checkbox' }],
        matchesFilters: (place, values) => !values.coordinates || Boolean(normalizePlaceCoordinates(place)),
        rank: (place, query) =>
        {
            const normalized = normalizePlaceLookupText(query);
            if (!normalized) return suggested().has(place.id) ? 1 : 0;
            const candidates = names(place).map(normalizePlaceLookupText);
            return candidates.some(name => name === normalized) ? 3 : candidates.some(name => name.startsWith(normalized)) ? 2
                : candidates.some(name => name.includes(normalized)) ? 1 : 0;
        },
        describe: (place, session) => ({ title: placePickerLines(place).name, description: placePickerLines(place).context,
            meta: session.query ? placeDisplayAlternativeNames(place).filter(name => normalizePlaceLookupText(name).includes(normalizePlaceLookupText(session.query))).join(', ') : '',
            icon: icon.mapPin }),
        create: session =>
        {
            if (!rpRecordProjectValid(projectId)) return session.error(rpRecordUnavailable());
            const openInPlaces = () =>
            {
                closeModal({ force: true });
                const navigate = () =>
                {
                    if (navigateToProjectModuleCommit(projectId, 'Places')) openPlaceModal();
                };
                navigate();
            };
            if (session.getChanges().decisions.length)
            {
                rpConfirmDiscard({ title: i18nT('shared:picker.discardConnectionTitle'),
                    message: i18nT('shared:picker.discardConnectionMessage'),
                    notice: session.createdIds.size ? i18nT('shared:picker.discardNoticeRemaining') : '',
                    onDiscard: openInPlaces });
            }
            else openInPlaces();
        },
        validate: () => (rpRecordProjectValid(projectId) && (context
            ? typeof context.onSave === 'function' && (!context.validate || context.validate() === true)
            : Boolean(note() && !note().deleted && note().projectId === projectId))) || rpRecordUnavailable(),
        commit: (ids, commitContext = {}) =>
        {
            const available = new Set(records().map(place => place.id));
            if (adapter.validate() !== true || (commitContext.changes?.addedIds || ids).some(id => !available.has(id))) return false;
            const next = rpRecordApplyChanges(existing(), ids, commitContext);
            return rpRecordTransaction(() =>
            {
                if (context) return context.onSave(next, commitContext);
                const saved = setNoteEntityLinks(noteId, 'place', next, { projectId });
                const linked = note()?.linkedPlaceIds || [];
                return saved !== false && next.length === linked.length && next.every(id => linked.includes(id));
            });
        },
        afterCommit: (ids, result, session) =>
        {
            rpRecordRecentPlaces.set(projectId, rpRecordIds([...ids, ...recent()]).slice(0, 20));
            if (context) (context.afterSave || context.renderContext)?.();
            else (options.renderContext || renderNotesPreservingInteraction)();
            options.afterSave?.(ids, result, session);
            const changes = session?.getChanges?.();
            const message = rpLinkChangeMessage('places', changes?.addedIds?.length || 0,
                changes?.removedIds?.length || 0);
            if (message) showToast(message);
        }
    };
    const session = openResourcePicker(adapter, options);
    if (session && (Array.isArray(options.selectedIds) || options.query))
    {
        const allowed = new Set(records().map(place => place.id));
        if (Array.isArray(options.selectedIds)) session.selectedIds = new Set(options.selectedIds.filter(id => allowed.has(id)
            && (mode === 'manage' || !session.existingIds.has(id))));
        session.query = String(options.query || '');
        session.render();
    }
    return session;
}

// Parents, partners and children of the given people, for suggestions.
function rpCloseFamilyIds(personIds)
{
    return rpRecordIds((personIds || []).flatMap(id => [...getParents(id), ...getChildren(id)].map(person => person.id)
        .concat(getPartnerRelationships(id).map(relationship => getRelationshipPartnerId(relationship, id)))));
}

function rpPersonPreview(person)
{
    const name = peopleDisplayPersonName(person);
    const names = people => people.map(peopleDisplayPersonName).filter(Boolean).join(', ');
    const rows = [[i18nT('people:common.birthPlace'), getPlaceEventDisplay(person.birth)],
        [i18nT('people:common.deathPlace'), getPlaceEventDisplay(person.death)],
        [i18nT('people:relationships.parents'), names(getParents(person.id))],
        [i18nT('people:relationships.partners'), names(getPartnerRelationships(person.id).map(relationship => getRelationshipPartner(relationship, person.id)).filter(Boolean))]]
        .filter(([, value]) => value).map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd data-user-content>${escapeHtml(value)}</dd>`).join('');
    return `<article class="rp-source-preview rp-person-preview"><header>${renderPersonAvatar(person, 'rp-person-avatar', { element: 'span' })}<div><h3 data-user-content>${escapeHtml(name)}</h3><p>${escapeHtml(albumPhotoPersonDates(person) || i18nT('shared:linkModals.datesUnknown'))}</p></div></header>${rows ? `<dl>${rows}</dl>` : ''}</article>`;
}

/* People for notes, Archive files and sources (#986). Search ranks through the cached person
   search, so typing stays light in projects with thousands of people. onSave receives the
   full list of linked people and the picker's changes, whose decisions bulk callers apply. */
function rpOpenPeoplePicker(options = {})
{
    const projectId = options.projectId || currentProjectId();
    if (!rpRecordProjectValid(projectId) || typeof options.onSave !== 'function') return null;
    const context = () => acquireProjectReadModel(projectId);
    const index = () => projectPeopleIndex(context());
    const valid = ids => rpRecordIds(ids).filter(id => index().eligibleById.get(id));
    const existing = valid(options.existingIds);
    let names = null;
    let lastSearch = null;
    const nameOf = person =>
    {
        const entries = projectPersonSearch(context());
        if (names?.entries !== entries) names = { entries, byId: new Map(entries.map(entry => [entry.person.id, entry.name])) };
        return names.byId.get(person.id) ?? peopleDisplayPersonName(person);
    };
    const adapter = {
        kind: 'people', projectId, subtitle: options.subtitle || '', mode: 'manage',
        existingIds: existing, partialIds: valid(options.partialIds), suggestedIds: valid(options.suggestedIds),
        suggestedLabel: i18nT('shared:linkModals.suggestedPeople'),
        records: () => index().eligible,
        scopes: () => [{ id: 'all', label: i18nT('shared:recordPicker.allPeople') }],
        name: nameOf,
        search: query =>
        {
            const entries = projectPersonSearch(context());
            if (lastSearch?.query === query && lastSearch.entries === entries) return lastSearch.scores;
            const tokens = personSearchTokens(query);
            const scores = new Map();
            for (const entry of entries)
            {
                const score = tokens.length ? personSearchScore(entry, tokens) : 0;
                if (score) scores.set(entry.person.id, score);
            }
            prepareProjectPersonSearch(projectId);
            lastSearch = { query, entries, scores };
            return scores;
        },
        describe: person => ({ title: nameOf(person), description: albumPhotoPersonDates(person) || i18nT('shared:linkModals.datesUnknown'),
            imageHtml: renderPersonAvatar(person, 'rp-person-avatar', { element: 'span' }) }),
        preview: rpPersonPreview,
        validate: () => (rpRecordProjectValid(projectId) && (!options.validate || options.validate() === true)) || rpRecordUnavailable(),
        commit: (ids, commitContext = {}) =>
        {
            if (adapter.validate() !== true || (commitContext.changes?.addedIds || ids).some(id => !index().eligibleById.get(id))) return false;
            return rpRecordTransaction(() => options.onSave(rpRecordApplyChanges(existing, ids, commitContext), commitContext));
        },
        afterCommit: (ids, result, session) =>
        {
            options.afterSave?.();
            const changes = session?.getChanges?.();
            const message = rpLinkChangeMessage('people', changes?.addedIds?.length || 0, changes?.removedIds?.length || 0);
            if (message) showToast(message);
        }
    };
    const session = openResourcePicker(adapter, options);
    prepareProjectPersonSearch(projectId);
    return session;
}
