// Shared read-only record preview (#738): content for photos, Archive files, notes and
// sources, its async mounting, and the full viewer with same-category navigation.
// Callers own their record queries, selection, context actions and state restoration.
const recordPreviewKinds = ['photos', 'archive', 'notes', 'sources'];

function recordPreviewText(key, options = undefined)
{
    return i18nT(`shared:recordPreview.${key}`, options);
}

// Resolves a project-scoped record into the item the renderer reads.
function recordPreviewItem(kind, record)
{
    if (!record) return null;
    if (kind === 'photos')
    {
        const albums = getProjectAlbums(record.projectId);
        return {
            id: record.id, record, title: photoDisplayTitle(record) || recordPreviewText('photo'),
            date: formatPhotoDate(record),
            albumNames: albums.filter(album => (record.albumIds || []).includes(album.id)).map(album => albumDisplayField(album, 'name'))
        };
    }
    if (kind === 'archive') return { id: record.id, record, title: archiveFileDisplayField(record, 'name'), meta: connectedFileMeta(record) };
    if (kind === 'notes') return { id: record.id, record, title: noteDisplayTitle(record), meta: formatProjectDate(record.updatedAt || record.createdAt, '') };
    if (kind === 'sources') return { id: record.id, record, title: archiveSourceDisplayTitle(record), meta: connectedSourceDetailMeta(record) };
    return null;
}

// Reads the current record again, so a deleted or foreign record is never shown.
function recordPreviewResolve(kind, id, projectId)
{
    const record = kind === 'photos' ? getPhoto(id, { projectId })
        : kind === 'archive' ? archiveFileById(id, projectId)
            : kind === 'notes' ? getNote(id, { projectId, includeArchived: true })
                : kind === 'sources' ? archiveSourceById(id, projectId)
                    : null;
    return record && record.projectId === projectId ? recordPreviewItem(kind, record) : null;
}

// The module that owns a record kind: "Open in Albums", "Open in Archive", "Open in Notes".
function recordPreviewOpenLabel(kind)
{
    return recordPreviewText(`openIn.${kind}`);
}

// Images (photos and image files) fit the viewer; everything else reads as a document.
function recordPreviewIsMedia(kind, record)
{
    return kind === 'photos'
        || (kind === 'archive' && archiveImageExtensions.has(archiveDocumentExtension(record?.name)) && Boolean(archiveImageSource(record)));
}

// Caller actions as icon buttons. Each action is { id, label, icon } and the caller
// handles the click by data-record-preview-action, so inline and full view share one set.
function renderRecordPreviewActions(actions = [])
{
    return actions.map(action => `<button type="button" class="control-icon-button" data-record-preview-action="${escapeHtml(action.id)}"
        aria-label="${escapeHtml(action.label)}" title="${escapeHtml(action.label)}">${icon[action.icon]}</button>`).join('');
}

function renderRecordPreviewArchiveBadge(file)
{
    return `<div class="record-preview-file-placeholder">${archiveFileIcon(file)}</div>`;
}

// Photo and file details share one labelled list; rows without a value are left out.
function renderRecordPreviewDetails(rows)
{
    const filled = rows.filter(([, value]) => value);
    if (!filled.length) return '';
    return `<div class="record-preview-details">
        <dl class="archive-file-read-list record-preview-fields">
            ${filled.map(([label, value]) => `<div class="archive-file-read-row"><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`).join('')}
        </dl>
    </div>`;
}

function renderRecordPreviewContent(kind, item, full = false)
{
    const record = item.record;
    const paragraph = (text, userContent = false) => text ? `<p${userContent ? ' data-user-content' : ''}>${escapeHtml(text)}</p>` : '';
    if (kind === 'photos')
    {
        const caption = photoDisplayField(record, 'caption');
        // The full view shows the date above the zoomable photo and the rest below it (#1082).
        const details = renderRecordPreviewDetails([
            [recordPreviewText('description'), caption ? `<span data-user-content>${escapeHtml(caption)}</span>` : ''],
            [recordPreviewText('date'), full ? '' : escapeHtml(item.date || '')],
            [recordPreviewText('albums'), item.albumNames.map(name => `<span class="record-preview-album" data-user-content>${escapeHtml(name)}</span>`).join('')]
        ]);
        return full
            ? `${renderMediaZoomPreview(renderPhotoThumbnail(record, { label: item.title }), { meta: item.date || '' })}${details}`
            : `${renderPhotoThumbnail(record, { className: 'record-preview-media', label: item.title })}${details}`;
    }
    if (kind === 'archive')
    {
        const image = archiveImageExtensions.has(archiveDocumentExtension(record.name)) && archiveImageSource(record);
        const description = archiveFileDisplayField(record, 'description');
        const details = renderRecordPreviewDetails([
            [recordPreviewText('description'), description ? `<span data-user-content>${escapeHtml(description)}</span>` : '']
        ]);
        if (archiveCanViewFile(record) && !image)
        {
            return `<div data-document-tools hidden></div>
                <div class="archive-document-body" data-document-body>${paragraph(recordPreviewText('loadingDocument'))}</div>
                ${details}`;
        }
        if (full && image) return `${renderMediaZoomPreview(renderPhotoThumbnail({ src: image }, { label: item.title }))}${details}`;
        const badge = renderRecordPreviewArchiveBadge(record);
        const media = image
            ? `<div class="record-preview-file-media">${renderPhotoThumbnail({ src: image }, { className: 'record-preview-media', label: item.title })}${badge}</div>`
            : badge;
        return `${media}
            ${details}${!image ? paragraph(recordPreviewText('noInAppViewer')) : ''}`;
    }
    if (kind === 'notes')
    {
        const body = localizedNoteBodyText(record.body, record.projectId, record)
            || (localizedNoteBodyDelta(record.bodyDelta, record.projectId, record)?.ops || []).map(op => typeof op.insert === 'string' ? op.insert : '').join('');
        return `<div class="record-preview-note" data-record-preview-note data-user-content>${escapeHtml(body || recordPreviewText('noNoteContent'))}</div>${paragraph(item.meta)}`;
    }
    const references = [
        ...archiveFilesForSource(record.id).map(file => archiveFileDisplayField(file, 'name')),
        ...sourceLinksForSource(record.id, null, record.projectId).map(link =>
        {
            const target = sourceTargetRecord(link.targetType, link.targetId, record.projectId);
            return target?.names ? peopleDisplayPersonName(target) : (target?.title || target?.name);
        }).filter(Boolean)
    ];
    return `${renderArchiveSourceDetails(record, localizedSourceCategoryLabel(record.category), { allowPlaceNavigation: false })}
        ${full && references.length ? `<h4>${escapeHtml(recordPreviewText('references'))}</h4><ul>${[...new Set(references)].map(reference => `<li data-user-content>${escapeHtml(reference)}</li>`).join('')}</ul>` : ''}`;
}

// An inline excerpt fades out only while its content is cut off; it is checked again when
// the excerpt resizes or its async content arrives.
function watchRecordPreviewClip(element)
{
    if (!element) return;
    const update = () =>
    {
        if (!element.isConnected)
        {
            resizeObserver.disconnect();
            mutationObserver.disconnect();
            return;
        }
        element.classList.toggle('is-clipped', element.scrollHeight > element.clientHeight + 1);
    };
    const resizeObserver = new ResizeObserver(update);
    const mutationObserver = new MutationObserver(update);
    resizeObserver.observe(element);
    mutationObserver.observe(element, { childList: true, subtree: true });
    update();
}

// Starts the async parts: the shared Archive document renderer and read-only rich text.
function mountRecordPreviewContent(host, kind, item, preview = false)
{
    if (host.querySelector('[data-document-body]'))
        renderArchiveDocumentContent(item.record, host, {
            preview,
            onError: body => body.insertAdjacentHTML('afterbegin', renderRecordPreviewArchiveBadge(item.record))
        });
    const noteHost = host.querySelector('[data-record-preview-note]');
    if (noteHost && window.Quill && item.record.bodyDelta)
    {
        const note = document.createElement('div');
        try
        {
            const quill = new window.Quill(note, { readOnly: true, modules: { toolbar: false } });
            quill.setContents(localizedNoteBodyDelta(cloneRichTextDelta(item.record.bodyDelta), item.record.projectId, item.record), 'silent');
            noteHost.replaceChildren(note);
        }
        catch (_error) { /* Plain text remains available. */ }
    }
    if (preview) watchRecordPreviewClip(host.querySelector('[data-record-preview-note], [data-document-body]'));
}

// Containers of linked-record rows across modules; the viewer steps through one of them.
const recordPreviewListSelector = '.connected-file-list, .connected-photo-grid, .relationship-list, .connected-note-list, .connected-source-list';

// Opens the viewer from a clicked row in a list of linked records, in place of leaving for
// the record's module. It steps through the rows of the same list in order. open(id) is
// the navigation the click used to do, now the viewer's Open action. unlinkSelector(id)
// finds the row's own unlink control, which Unlink clicks so the list keeps its own
// confirmation and refresh; lists without one get no Unlink.
function openRecordPreviewFromList({ kind, button, selector, idOf, open, unlinkSelector = null, projectId = currentProjectId() })
{
    const list = button.closest(recordPreviewListSelector) || button.parentElement;
    const ids = [...new Set([...list.querySelectorAll(selector)].map(idOf).filter(Boolean))];
    const items = ids.map(id => recordPreviewResolve(kind, id, projectId)).filter(Boolean);
    const index = items.findIndex(item => item.id === idOf(button));
    if (index < 0)
    {
        showToast(recordPreviewText('recordUnavailable'));
        return;
    }
    openRecordPreviewViewer({
        kind, items, index, projectId,
        actions: item =>
        {
            const unlink = unlinkSelector && list.querySelector(unlinkSelector(CSS.escape(item.id)));
            return [
                { id: 'open', label: recordPreviewOpenLabel(kind), icon: 'openlink', run: () => open(item.id) },
                ...unlink ? [{ id: 'unlink', label: i18nT('common:links.remove'), icon: 'unlink', run: () => unlink.isConnected && unlink.click() }] : []
            ];
        }
    });
}

// Full viewer. items: same-category resolved items in caller order; projectId scopes
// every step. actions(item) lists the caller's actions ({ id, label, icon, run }); an
// action closes the viewer first, then runs on the next frame. onClose(index, id) runs
// after the dialog closes, so the caller can restore its own selection, scroll and focus.
function openRecordPreviewViewer({ kind, items, index = 0, projectId, actions = () => [], onClose = null })
{
    if (!recordPreviewKinds.includes(kind) || !items?.length) return;
    openModal(`<div class="modal record-preview-viewer" role="dialog" aria-modal="true" aria-labelledby="record-preview-viewer-title">
        <div class="modal-header"><h2 id="record-preview-viewer-title" data-user-content></h2>
            <div class="record-preview-actions" data-record-preview-actions></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(recordPreviewText('close'))}">${icon.close}</button>
        </div>
        <div class="modal-body" data-record-preview-body></div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-record-preview-step="-1">${escapeHtml(recordPreviewText('previousRecord'))}</button>
            <span data-record-preview-count role="status"></span>
            <button class="button secondary" type="button" data-record-preview-step="1">${escapeHtml(recordPreviewText('nextRecord'))}</button>
        </div>
    </div>`);
    const modal = modalBackdrop.querySelector('.record-preview-viewer');
    modal.dataset.recordNavigation = '';
    const body = modal.querySelector('[data-record-preview-body]');
    const previous = modal.querySelector('[data-record-preview-step="-1"]');
    const next = modal.querySelector('[data-record-preview-step="1"]');
    const actionBar = modal.querySelector('[data-record-preview-actions]');
    let position = Math.min(Math.max(index, 0), items.length - 1);
    let current = null;
    let currentActions = [];
    const show = () =>
    {
        const listed = items[position];
        const item = recordPreviewResolve(kind, listed.id, projectId);
        current = item;
        currentActions = item ? actions(item) : [];
        modal.querySelector('h2').textContent = item?.title || listed.title;
        actionBar.innerHTML = renderRecordPreviewActions(currentActions);
        const content = document.createElement('div');
        content.className = 'record-preview-content';
        content.innerHTML = item
            ? renderRecordPreviewContent(kind, item, true)
            : `<p class="record-preview-unavailable">${escapeHtml(recordPreviewText('recordUnavailable'))}</p>`;
        // An image fits the dialog above its details, starting at Fit for each record;
        // documents and text scroll in the body.
        const media = Boolean(item) && recordPreviewIsMedia(kind, item.record);
        body.classList.toggle('is-media', media);
        body.replaceChildren(content);
        if (media) bindMediaZoomPreview(content);
        body.scrollTop = 0;
        // Records cycle in both directions (#657); a single record has nowhere to go.
        previous.disabled = next.disabled = items.length < 2;
        modal.querySelector('[data-record-preview-count]').textContent =
            recordPreviewText('ofTotal', { current: position + 1, total: items.length });
        if (item) mountRecordPreviewContent(content, kind, item);
    };
    const step = delta =>
    {
        if (items.length < 2) return;
        position = (position + delta + items.length) % items.length;
        show();
    };
    [previous, next].forEach(button => button.addEventListener('click', () => step(Number(button.dataset.recordPreviewStep))));
    actionBar.addEventListener('click', event =>
    {
        const action = currentActions.find(entry => entry.id === event.target.closest('[data-record-preview-action]')?.dataset.recordPreviewAction);
        if (!action || !current) return;
        const item = current;
        closeModal();
        // After the close has restored focus, so a dialog the action opens returns there.
        requestAnimationFrame(() => action.run(item));
    });
    // Left/Right step records like the buttons. Keys owned by an embedded document viewer
    // (#720), editable fields, modified shortcuts, menus and other dialogs are left alone.
    const onKeyDown = event =>
    {
        if (!modal.isConnected)
        {
            // Parked under a nested dialog: wait. Replaced outright: stop listening.
            if (!nestedModalFrames.some(frame => frame.content.contains(modal))) document.removeEventListener('keydown', onKeyDown);
            return;
        }
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey
            || event.metaKey || event.shiftKey || event.isComposing) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target && !(target === document.body || modal.contains(target))) return;
        if (target?.closest('input, textarea, select, [contenteditable="true"], [data-document-keyboard]')
            || document.querySelector('.menu-popover, .common-menu, .dropdown-menu')) return;
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1);
    };
    document.addEventListener('keydown', onKeyDown);
    modalBackdrop.afterClose = () =>
    {
        document.removeEventListener('keydown', onKeyDown);
        onClose?.(position, items[position].id);
    };
    show();
}
