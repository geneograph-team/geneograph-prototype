// Merging two duplicate records into one, shared by Places and People: pick the
// record to keep, then the value that stays for each field that differs.
//
// The caller supplies:
// - records: the two records as { id, name, icon }, in display order;
// - renderCard(id): the inside of a record's card;
// - fields(keepId, removeId): the values that differ, as { key, label, texts }, with
//   texts keyed by record ID and '' for an empty value. media holds HTML shown before
//   a text, and defaultId the record whose value a field starts with;
// - items(keepId, removeId), optional: parts of the removed record that are added to
//   the kept one, as { key, label, text }, under itemsTitle and itemsHint. Each can be
//   left out;
// - review(draft): { errors, notes } for the current choices. An error blocks the
//   merge; both are lists of paragraphs;
// - confirm(draft): merges, and returns whether it did.
// A draft is { keepId, removeId, picks, excluded }, with the kept record ID of each
// field in picks and the keys of left out items in excluded. Nothing is written
// before confirm.

// The record whose value stays. An empty value never replaces a filled one unless
// the user picks it.
function recordMergePick(field, preferredId)
{
    return field.texts[preferredId] ? preferredId : Object.keys(field.texts).find(id => field.texts[id]) || preferredId;
}

function recordMergePicks(fields, keepId, chosen = {})
{
    return Object.fromEntries(fields.map(field => [field.key, chosen[field.key] || field.defaultId || recordMergePick(field, keepId)]));
}

function renderRecordMergeFields(records, fields, { keepId, picks })
{
    const emptyText = i18nT('shared:compare.empty');
    const caption = record => record.id === keepId ? i18nT('shared:merge.keptRecord', { name: record.name }) : record.name;
    const rows = fields.map(field => renderCompareRow({
        label: field.label, picked: picks[field.key], emptyText, attributes: `data-merge-field="${escapeHtml(field.key)}"`,
        sides: records.map((record, index) =>
        {
            const text = field.texts[record.id] || emptyText;
            const other = records[1 - index];
            return {
                key: record.id, text, caption: caption(record), icon: record.icon, media: field.media?.[record.id],
                description: i18nT('shared:merge.useValue', { value: text, name: caption(record) }),
                // Only the kept record changes; the other one is removed.
                changesTo: record.id === keepId && picks[field.key] !== record.id ? field.texts[other.id] || emptyText : null
            };
        })
    })).join('');
    if (!rows) return `<p class="record-merge-hint">${escapeHtml(i18nT('shared:merge.noDifferences'))}</p>`;
    const picked = records.find(record => fields.every(field => picks[field.key] === recordMergePick(field, record.id)))?.id;
    const quick = fields.length > 1 ? renderCompareQuickBar({
        label: i18nT('shared:merge.keepAllFrom'), attribute: 'data-merge-all', picked,
        sides: records.map(record => ({ key: record.id, label: caption(record), icon: record.icon,
            enabled: fields.some(field => field.texts[record.id]) }))
    }) : '';
    return `${quick}<h3>${escapeHtml(i18nT('shared:merge.differences'))}</h3>
        <p class="record-merge-hint">${escapeHtml(i18nT('shared:merge.pickHint'))}</p>${rows}`;
}

function renderRecordMergeItems(items, excluded, title, hint)
{
    if (!items.length) return '';
    return `<section class="record-merge-items"><h3>${escapeHtml(title)}</h3><p class="record-merge-hint">${escapeHtml(hint)}</p>
        ${items.map(item => `<label class="checkbox-row"><input type="checkbox" data-merge-item="${escapeHtml(item.key)}" ${excluded.includes(item.key) ? '' : 'checked'}>
            <span data-user-content><strong>${escapeHtml(item.label)}</strong>${item.text ? `<small>${escapeHtml(item.text)}</small>` : ''}</span></label>`).join('')}</section>`;
}

function openRecordMergeModal({ title, description, prompt, keepLabel, records, renderCard, fields, items = () => [], itemsTitle, itemsHint, review, confirm })
{
    const draft = { keepId: '', removeId: '', picks: {}, excluded: [] };
    let chosen = {};
    openModal(`<div class="modal record-merge-modal" role="dialog" aria-modal="true" aria-labelledby="recordMergeTitle">
        <div class="modal-header"><div><h2 id="recordMergeTitle">${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p></div>
        <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <div class="modal-body">
            <div class="record-merge-pair" role="group" aria-label="${escapeHtml(keepLabel)}">
                ${records.map(record => `<button class="record-merge-card" type="button" data-merge-keep="${escapeHtml(record.id)}" aria-pressed="false">
                    <span class="record-merge-card-status" data-merge-status></span>${renderCard(record.id)}</button>`).join('')}
            </div>
            <div data-merge-fields></div>
        </div>
        <div class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button danger" type="button" data-merge-confirm disabled>${escapeHtml(title)}</button>
        </div></div>`);

    const root = modalBackdrop.querySelector('.record-merge-modal');
    const host = root.querySelector('[data-merge-fields]');
    const confirmButton = root.querySelector('[data-merge-confirm]');
    const currentFields = () => fields(draft.keepId, draft.removeId);
    const render = () =>
    {
        root.querySelectorAll('[data-merge-keep]').forEach(card =>
        {
            const selected = card.dataset.mergeKeep === draft.keepId;
            card.classList.toggle('is-selected', selected);
            card.setAttribute('aria-pressed', String(selected));
            card.querySelector('[data-merge-status]').textContent = i18nT(!draft.keepId ? 'shared:merge.chooseToKeep'
                : selected ? 'shared:merge.selectedToKeep' : 'shared:merge.willBeMerged');
        });
        if (!draft.keepId)
        {
            host.innerHTML = `<p class="record-merge-hint">${escapeHtml(prompt)}</p>`;
            return;
        }
        const rows = currentFields();
        draft.picks = recordMergePicks(rows, draft.keepId, chosen);
        const { errors = [], notes = [] } = review(draft);
        host.innerHTML = `${renderRecordMergeFields(records, rows, draft)}
            ${renderRecordMergeItems(items(draft.keepId, draft.removeId), draft.excluded, itemsTitle, itemsHint)}
            ${notes.map(note => `<p class="record-merge-note">${escapeHtml(note)}</p>`).join('')}
            ${errors.length ? `<div role="alert">${errors.map(error => `<p class="record-merge-error">${escapeHtml(error)}</p>`).join('')}</div>` : ''}`;
        confirmButton.disabled = errors.length > 0;
    };

    root.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-merge-keep], [data-merge-field], [data-merge-all]');
        if (!button) return;
        const { mergeKeep, mergeField, mergeAll, source } = button.dataset;
        if (mergeKeep)
        {
            draft.keepId = mergeKeep;
            draft.removeId = records.find(record => record.id !== mergeKeep).id;
            chosen = {};
            draft.excluded = [];
        }
        else if (mergeField) chosen[mergeField] = source;
        else chosen = Object.fromEntries(currentFields().map(field => [field.key, recordMergePick(field, mergeAll)]));
        render();
        const selector = mergeKeep ? `[data-merge-keep="${CSS.escape(mergeKeep)}"]`
            : mergeField ? `[data-merge-field="${CSS.escape(mergeField)}"][data-source="${CSS.escape(source)}"]`
                : `[data-merge-all="${CSS.escape(mergeAll)}"]`;
        root.querySelector(selector)?.focus({ preventScroll: true });
    });
    host.addEventListener('change', event =>
    {
        const { mergeItem } = event.target.dataset;
        if (!mergeItem) return;
        draft.excluded = event.target.checked ? draft.excluded.filter(key => key !== mergeItem) : [...draft.excluded, mergeItem];
        render();
        root.querySelector(`[data-merge-item="${CSS.escape(mergeItem)}"]`)?.focus({ preventScroll: true });
    });
    confirmButton.addEventListener('click', () =>
    {
        if (!confirm(draft)) render();
    });
    render();
}
