// Biography (#878): quick facts, links and memories kept as rich text on the person record
// (person.profile.biography). One editor at a time, shared by the Profile card, the person panel
// and the Notes pane, plus the biography entries that Notes lists behind its Record type filter.

const BIOGRAPHY_BODY_FIELD = 'profile.biography.body';
const NOTES_BIOGRAPHY_ID_PREFIX = 'biography:';
const BIOGRAPHY_CONTEXT_MODULES = Object.freeze({ profile: 'People', people: 'People', tree: 'Family Tree', notes: 'Notes' });
const biographyEditor = { personId: '', context: '', instance: null, focused: false, historyCleanup: null, outsideCleanup: null, savedTimer: null, activityRecorded: false, moreOpen: false };

function biographyText(key, options)
{
    return peopleText(`biography.${key}`, options);
}

function personBiography(person)
{
    return person?.profile?.biography || null;
}

// Text and formatting as shown: unchanged sample text follows the interface language.
function personBiographyDisplayText(person)
{
    const biography = personBiography(person);
    return biography ? localizedBuiltInSampleField('person', person, BIOGRAPHY_BODY_FIELD, {
        projectId: person.projectId, currentValue: biography.body
    }) : '';
}

function personBiographyDisplayDelta(person)
{
    const biography = personBiography(person);
    if (!biography) return null;
    const text = personBiographyDisplayText(person);
    return text === biography.body ? biography.bodyDelta : localizedRichTextDelta(biography.bodyDelta, text);
}

// An address typed without a scheme opens as a website, not as a page of this app.
function biographyLinkUrl(value)
{
    const url = String(value || '').trim();
    return !url || /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url) ? url : `https://${url.replace(/^\/+/, '')}`;
}

// Splits plain text into runs, with each web address as its own link.
function biographyLinkedRuns(text)
{
    const runs = [];
    let end = 0;
    for (const match of text.matchAll(/(?:https?:\/\/|www\.)[^\s<>"]+/gi))
    {
        let address = match[0].replace(/[.,;:!?'»”’]+$/, '');
        if (address.endsWith(')') && !address.includes('(')) address = address.slice(0, -1);
        if (!richTextSafeLinkUrl(biographyLinkUrl(address))) continue;
        if (match.index > end) runs.push({ insert: text.slice(end, match.index) });
        runs.push({ insert: address, link: biographyLinkUrl(address) });
        end = match.index + address.length;
    }
    if (end < text.length) runs.push({ insert: text.slice(end) });
    return runs;
}

function linkBiographyAddresses(ops)
{
    return ops.flatMap(operation =>
    {
        if (typeof operation.insert !== 'string' || operation.attributes?.link) return [operation];
        return biographyLinkedRuns(operation.insert).map(({ insert, link }) =>
        {
            const attributes = { ...operation.attributes, ...(link ? { link } : {}) };
            return Object.keys(attributes).length ? { insert, attributes } : { insert };
        });
    });
}

// Saves what the editor shows. Returns false when nothing changed or the person is gone.
function savePersonBiography(personId, value)
{
    const person = getPerson(personId);
    if (!person || person.deleted) return false;
    const current = personBiography(person);
    let bodyDelta = normalizeRichTextDelta(value);
    for (const operation of bodyDelta.ops)
    {
        const { link, ...formats } = operation.attributes || {};
        if (!link) continue;
        // Addresses that cannot open safely stay as plain text.
        const url = richTextSafeLinkUrl(biographyLinkUrl(link));
        if (url) operation.attributes.link = url;
        else if (Object.keys(formats).length) operation.attributes = formats;
        else delete operation.attributes;
    }
    let body = plainTextFromRichTextDelta(bodyDelta);
    if (current && body !== current.body && body === personBiographyDisplayText(person))
    {
        // Formatting a translated sample keeps its original text when the formatting maps exactly.
        const canonical = transferLocalizedRichTextFormatting(current.bodyDelta, bodyDelta);
        if (canonical) [bodyDelta, body] = [normalizeRichTextDelta(canonical), current.body];
    }
    const empty = !body.trim();
    if (current ? !empty && richTextDeltasEqual(current.bodyDelta, bodyDelta) : empty) return false;
    if (body !== current?.body) markBuiltInSampleFieldAuthored(person, BIOGRAPHY_BODY_FIELD);
    person.profile.biography = empty ? null : { body, bodyDelta, updatedAt: new Date().toISOString() };
    markPrototypeSessionEdited(person.projectId, ['biographies'], { placeReferences: false });
    return true;
}

function biographyIsEditing(person, context)
{
    return Boolean(person) && biographyEditor.personId === person.id && biographyEditor.context === context;
}

function renderBiographyActions(person, context)
{
    if (biographyIsEditing(person, context))
    {
        return `<span class="notes-save-status saved" data-biography-status role="status" aria-live="polite">${escapeHtml(notesSaveStatusLabel('Saved'))}</span>
            <button class="button primary biography-done" type="button" data-biography-done>${escapeHtml(peopleText('common.done'))}</button>`;
    }
    const written = Boolean(personBiography(person));
    return `<button class="panel-action profile-connected-action" type="button" data-biography-edit>${
        renderPanelButtonLabel(written ? icon.edit : icon.plus, written ? peopleText('common.edit') : biographyText('write'))}</button>`;
}

function renderBiographyBody(person, context)
{
    if (biographyIsEditing(person, context))
    {
        return `<div class="notes-rich-editor-shell biography-editor" data-biography-editor>
            ${renderRichTextToolbar({ id: 'biographyToolbar', ariaLabel: biographyText('formatting'), historyControls: true, moreControl: true })}
            <div data-biography-input></div>
        </div>`;
    }
    const delta = personBiographyDisplayDelta(person);
    return delta
        ? `<div class="biography-text" data-user-content>${renderRichTextDeltaHtml(delta)}</div>`
        : renderInspectorSectionEmpty(biographyText('empty'));
}

function renderBiographyCard(person, context)
{
    return `<section class="profile-connected-card biography-card${biographyIsEditing(person, context) ? ' is-editing' : ''}"
        data-biography-card aria-label="${escapeHtml(biographyText('title'))}">
        <h3 class="profile-connected-head"><span class="profile-connected-title"><span class="profile-connected-icon">${icon.note}</span>${escapeHtml(biographyText('title'))}</span>
            <span class="biography-actions">${renderBiographyActions(person, context)}</span></h3>
        ${renderBiographyBody(person, context)}
    </section>`;
}

function renderBiographyPanelSection(person, context)
{
    return renderInspectorSection('biography', biographyText('title'),
        personBiography(person) || biographyIsEditing(person, context) ? '' : biographyText('notWritten'),
        renderBiographyBody(person, context), renderBiographyActions(person, context), { inlineAction: true });
}

function releaseBiographyInstance()
{
    closeGeneoRichTextColorPicker(biographyEditor.instance);
    biographyEditor.historyCleanup?.();
    biographyEditor.outsideCleanup?.();
    clearTimeout(biographyEditor.savedTimer);
    Object.assign(biographyEditor, { instance: null, historyCleanup: null, outsideCleanup: null, savedTimer: null });
}

function closeBiographyEditor()
{
    if (!biographyEditor.personId) return;
    releaseBiographyInstance();
    Object.assign(biographyEditor, { personId: '', context: '', focused: false, activityRecorded: false, moreOpen: false });
}

// Text is saved as it is typed, so leaving the module only closes the editor.
function closeBiographyEditorOutside(moduleName)
{
    if (BIOGRAPHY_CONTEXT_MODULES[biographyEditor.context] !== moduleName) closeBiographyEditor();
}

function biographyInputChanged(host, personId, delta)
{
    if (biographyEditor.personId !== personId || !savePersonBiography(personId, delta)) return;
    const person = getPerson(personId);
    if (!biographyEditor.activityRecorded)
    {
        biographyEditor.activityRecorded = true;
        const label = projectActivityPersonLabelInfo(person);
        recordProjectActivity({ projectId: person.projectId, category: 'person', action: 'updated', module: 'People',
            targetId: personId, targetType: 'person', label: label.name, labelKey: label.labelKey });
    }
    if (biographyEditor.context === 'notes') refreshNotesBiographyRow(person);
    const status = host.querySelector('[data-biography-status]');
    if (!status) return;
    const show = code =>
    {
        status.textContent = notesSaveStatusLabel(code);
        status.classList.toggle('saving', code === 'Saving');
    };
    show('Saving');
    clearTimeout(biographyEditor.savedTimer);
    biographyEditor.savedTimer = setTimeout(show, 450, 'Saved');
}

// Narrow editors show the common controls; More reveals the rest (biography.css decides by width).
function bindBiographyMoreControls(toolbar)
{
    const button = toolbar.querySelector('[data-rich-text-more]');
    const show = () =>
    {
        toolbar.classList.toggle('is-expanded', biographyEditor.moreOpen);
        button.setAttribute('aria-expanded', String(biographyEditor.moreOpen));
    };
    button.addEventListener('click', () =>
    {
        biographyEditor.moreOpen = !biographyEditor.moreOpen;
        show();
    });
    show();
}

function mountBiographyEditor(host, person)
{
    // A view drawn again mid-edit gives focus back only when nothing else has taken it.
    const { focused } = biographyEditor;
    const range = biographyEditor.instance?.selection.savedRange;
    const takeFocus = !biographyEditor.instance || (focused && document.activeElement === document.body);
    releaseBiographyInstance();
    const input = host.querySelector('[data-biography-input]');
    const shell = host.querySelector('[data-biography-editor]');
    const toolbar = shell.querySelector('.rich-text-toolbar');
    const instance = createRichTextQuill({
        editorHost: input, toolbar, bounds: shell, placeholder: biographyText('empty'),
        toolbarLabel: biographyText('formatting'), editorLabel: biographyText('title')
    });
    if (!instance)
    {
        toolbar.hidden = true;
        const textarea = document.createElement('textarea');
        textarea.className = 'notes-body-input';
        textarea.setAttribute('aria-label', biographyText('title'));
        textarea.value = personBiographyDisplayText(person);
        textarea.addEventListener('input', () =>
            biographyInputChanged(host, person.id, { ops: [{ insert: `${textarea.value}\n` }] }));
        input.replaceWith(textarea);
        if (takeFocus) textarea.focus({ preventScroll: true });
        return;
    }
    biographyEditor.instance = instance;
    bindBiographyMoreControls(toolbar);
    const delta = cloneRichTextDelta(personBiographyDisplayDelta(person));
    if (delta) instance.setContents(delta, 'silent');
    instance.history.clear();
    const convert = instance.clipboard.convert.bind(instance.clipboard);
    instance.clipboard.convert = (...args) =>
    {
        const pasted = convert(...args);
        pasted.ops = linkBiographyAddresses(pasted.ops);
        return pasted;
    };
    biographyEditor.historyCleanup = bindNotesHistoryControls(instance, toolbar, () => biographyEditor.instance === instance);
    instance.on('text-change', (change, previous, source) =>
    {
        if (source === 'user' && biographyEditor.instance === instance)
            biographyInputChanged(host, person.id, instance.getContents());
    });
    instance.on('selection-change', next =>
    {
        if (biographyEditor.instance === instance && instance.root.isConnected) biographyEditor.focused = Boolean(next);
    });
    if (!takeFocus) return;
    const end = instance.getLength() - 1;
    instance.focus({ preventScroll: true });
    instance.setSelection(range ? Math.min(range.index, end) : end, range ? range.length : 0);
}

// Text is already saved, so a click anywhere else just closes the editor, like Done. The click runs
// first: its own handler may have drawn the view again or opened something, and it keeps focus.
function bindBiographyOutsideClose(host, close)
{
    const inside = target => !(target instanceof Element) || !target.isConnected
        || host.contains(target) || Boolean(target.closest('#geneoPaintPopover'));
    let pressedInside = true;
    const press = event => { pressedInside = inside(event.target); };
    const click = event =>
    {
        // Selecting text can end outside; only a click that also started there counts.
        // Keyboard clicks have no press to compare.
        if ((event.detail && pressedInside) || inside(event.target)) return;
        const { instance } = biographyEditor;
        setTimeout(() => { if (instance === biographyEditor.instance && host.isConnected) close(); });
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('click', click, true);
    biographyEditor.outsideCleanup = () =>
    {
        document.removeEventListener('pointerdown', press, true);
        document.removeEventListener('click', click, true);
    };
}

// host holds the rendered heading actions and body; rerender draws them again after Edit or Done.
function bindPersonBiography(host, personId, context, rerender)
{
    const person = getPerson(personId);
    const editor = host?.querySelector('[data-biography-editor]');
    if (editor?.closest('[hidden]'))
    {
        // The section was collapsed while writing.
        closeBiographyEditor();
        rerender();
        return;
    }
    if (!editor) closeBiographyEditor();
    else
    {
        mountBiographyEditor(host, person);
        bindBiographyOutsideClose(host, () =>
        {
            closeBiographyEditor();
            rerender();
        });
    }
    host?.querySelector('[data-biography-edit]')?.addEventListener('click', () =>
    {
        closeBiographyEditor();
        Object.assign(biographyEditor, { personId, context });
        rerender();
    });
    host?.querySelector('[data-biography-done]')?.addEventListener('click', () =>
    {
        closeBiographyEditor();
        rerender('[data-biography-edit]');
    });
}

function bindBiographyCard(personId, context)
{
    const card = main.querySelector('[data-biography-card]');
    bindPersonBiography(card, personId, context, focusSelector =>
    {
        // Done in Notes also brings the list up to date.
        if (context === 'notes' && focusSelector) return renderNotesPreservingInteraction({ focusSelector });
        const person = getPerson(personId);
        if (!person || !card?.isConnected) return;
        card.insertAdjacentHTML('afterend', renderBiographyCard(person, context));
        const next = card.nextElementSibling;
        card.remove();
        bindBiographyCard(personId, context);
        if (focusSelector) next.querySelector(focusSelector)?.focus({ preventScroll: true });
    });
}

// Only this section is drawn again, so menus and dialogs opened from the rest of the panel keep their anchor.
function bindBiographyPanelSection(root, personId, context)
{
    const section = root.querySelector('[data-toggle-section="biography"]')?.closest('.panel-section');
    bindPersonBiography(section, personId, context, focusSelector =>
    {
        const person = getPerson(personId);
        if (!person || !section?.isConnected) return;
        section.insertAdjacentHTML('afterend', renderBiographyPanelSection(person, context));
        const next = section.nextElementSibling;
        section.remove();
        bindPersonSidebarSectionToggles(next, context);
        bindBiographyPanelSection(root, personId, context);
        if (focusSelector) next.querySelector(focusSelector)?.focus({ preventScroll: true });
    });
}

// ---- Biographies listed in Notes ----

// List entries only: a biography is not a note record, so note lookups, counts and pickers never see it.
function notesBiographyEntries(projectId = currentProjectId())
{
    return acquireProjectReadModel(projectId).read('people:biographies', ['people', 'biographies'], () =>
        Object.freeze(projectPeopleIndex(acquireProjectReadModel(projectId)).eligible.filter(personBiography).map(person => Object.freeze({
            id: NOTES_BIOGRAPHY_ID_PREFIX + person.id, projectId: person.projectId, person,
            updatedAt: personBiography(person).updatedAt, createdAt: personBiography(person).updatedAt
        }))));
}

function notesBiographyById(id, projectId = currentProjectId())
{
    return String(id || '').startsWith(NOTES_BIOGRAPHY_ID_PREFIX)
        ? notesBiographyEntries(projectId).find(entry => entry.id === id) || null : null;
}

function selectedNotesBiography()
{
    return notesBiographyById(state.selectedNoteId);
}

function notesEntryTitle(entry)
{
    return entry.person ? peopleDisplayPersonName(entry.person) : noteDisplayTitle(entry);
}

// Biographies belong to All notes. They have a person and text, but no places, sources,
// collections or connections, so any of those filters leaves them out.
function filteredNotesBiographies(projectId, filters, context, query)
{
    if (filters.recordType === 'notes' || state.notesView !== 'all'
        || filters.placeIds.length || filters.sourceId || filters.collectionIds.length || filters.connections.length
        || (context && context.type !== 'person')) return [];
    const tokens = query ? personSearchTokens(query) : [];
    return notesBiographyEntries(projectId).filter(({ person }) =>
        (!context || context.id === person.id)
        && notesAnyOf(filters.personIds, [person.id])
        && (!query || `${personBiography(person).body} ${personBiographyDisplayText(person)}`.toLowerCase().includes(query)
            || personSearchMatches(tokens, personSearchHaystack(person))));
}

function renderNotesBiographyExcerpt(person)
{
    return `<span class="notes-row-excerpt" data-user-content>${escapeHtml(
        richTextExcerpt(richTextExcerptSource(personBiographyDisplayDelta(person)), NOTES_ROW_EXCERPT_LENGTH))}</span>`;
}

function renderNotesBiographyRow(entry)
{
    const selected = entry.id === state.selectedNoteId;
    const name = notesEntryTitle(entry);
    const metadata = noteBrowserMetadata(entry);
    return `<article class="notes-row notes-row--biography${selected ? ' active' : ''}" role="listitem" data-note-id="${escapeHtml(entry.id)}">
        ${renderPersonAvatar(entry.person, 'notes-row-avatar', { attrs: 'aria-hidden="true"' })}
        <button class="notes-row-open" type="button" data-note-row="${escapeHtml(entry.id)}"${selected ? ' aria-current="true"' : ''}>
            <span class="notes-row-title" data-user-content title="${escapeHtml(name)}">${escapeHtml(name)}</span>
            ${renderNotesBiographyExcerpt(entry.person)}
            <span class="notes-row-footer">
                <span class="notes-row-collections"><span class="app-chip app-chip--notes">${escapeHtml(biographyText('title'))}</span></span>
                <span class="notes-row-metadata" title="${escapeHtml(metadata)}">${escapeHtml(metadata)}</span>
            </span>
        </button>
    </article>`;
}

function refreshNotesBiographyRow(person)
{
    const row = main.querySelector(`[data-note-id="${CSS.escape(NOTES_BIOGRAPHY_ID_PREFIX + person.id)}"]`);
    if (!row) return;
    row.querySelector('.notes-row-excerpt').outerHTML = renderNotesBiographyExcerpt(person);
    const metadata = row.querySelector('.notes-row-metadata');
    metadata.textContent = metadata.title = personBiography(person) ? noteBrowserMetadata(personBiography(person)) : '';
}

function renderNotesBiographyPane({ person })
{
    return `<article class="notes-editor-card">
        <header class="notes-editor-header">
            <div class="notes-editor-topline">${renderNotesPaneNavigation()}</div>
            <div class="notes-biography-owner">
                ${renderPersonAvatar(person, 'notes-biography-avatar', { attrs: 'aria-hidden="true"' })}
                <div>
                    <h2 data-user-content>${escapeHtml(peopleDisplayPersonName(person))}</h2>
                    <button class="panel-action" type="button" data-biography-open-profile>${escapeHtml(biographyText('openProfile'))}</button>
                </div>
            </div>
        </header>
        <div class="notes-editor-body">${renderBiographyCard(person, 'notes')}</div>
    </article>`;
}

function bindNotesBiographyPane()
{
    const card = main.querySelector('[data-biography-card]');
    const person = card && selectedNotesBiography()?.person;
    if (!person)
    {
        closeBiographyEditor();
        return;
    }
    bindBiographyCard(person.id, 'notes');
    main.querySelector('[data-biography-open-profile]').addEventListener('click', () => openPeopleProfileFromRow(person.id));
}
