/* The review that copies fields between a canvas object and the project record
   it is linked to, for place cards (#876) and note stickies (#862). */

function geneoRefreshSyncedCanvas()
{
    renderGeneographEditorPreserveScroll({ preserveInspectorScroll: true, preserveSidebarScroll: true });
}

// `read` returns the current differences or null, `target` names the choice that
// copies from the canvas to the record ('board' copies to the canvas), and
// `apply` returns false when either side changed after `signature` was taken.
// `renderRows` gets a `view` it may keep display state in, such as unfolded
// text; a `[data-geneo-sync-expand]` button sets `view.expanded`. Rows that
// label their own sides pass `columnHeadings: false`.
function openGeneographRecordSyncModal({ textKey, recordLabel, target, read, signature: signatureOf, renderRows, apply: applyChoices,
    columnHeadings = true, className = '' })
{
    let resolved = read();
    if (!resolved) return;
    let signature = signatureOf(resolved);
    let choices = {};
    const view = {};
    const tx = key => escapeHtml(geneoText(key));
    openModal(`
        <div class="modal geneo-family-review geneo-record-sync-modal ${escapeHtml(className)}" role="dialog" aria-modal="true" aria-labelledby="geneoRecordSyncTitle">
          <header class="modal-header">
            <div><h2 id="geneoRecordSyncTitle">${tx(`${textKey}.title`)}</h2><p>${tx(`${textKey}.description`)}</p></div>
            <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
          </header>
          <div class="gr-final">
            ${columnHeadings ? `<div class="gr-values"><strong>${tx('recordSync.onCanvas')}</strong><span></span><strong>${escapeHtml(recordLabel)}</strong></div>` : ''}
            <div data-geneo-sync-rows></div>
          </div>
          <div class="gr-errors"><span role="alert" data-gr-error></span></div>
          <footer class="modal-footer">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="button" data-geneo-sync-apply>${tx('review.applyChanges')}</button>
          </footer>
        </div>`);
    const modal = modalBackdrop.querySelector('.geneo-record-sync-modal');
    if (!modal) return;
    const rows = modal.querySelector('[data-geneo-sync-rows]');
    const apply = modal.querySelector('[data-geneo-sync-apply]');
    const refresh = () =>
    {
        rows.innerHTML = renderRows(resolved, choices, view);
        apply.disabled = !Object.values(choices).some(Boolean);
    };
    const finish = message =>
    {
        closeModal({ force: true });
        geneoRefreshSyncedCanvas();
        geneoToast(message);
    };
    refresh();
    rows.addEventListener('click', event =>
    {
        if (event.target.closest('[data-geneo-sync-expand]'))
        {
            view.expanded = true;
            refresh();
            rows.querySelector('[data-geneo-sync-field]')?.focus();
            return;
        }
        const button = event.target.closest('[data-geneo-sync-field]');
        if (!button) return;
        const { geneoSyncField: field, source } = button.dataset;
        const direction = source === 'board' ? target : 'board';
        choices[field] = choices[field] === direction ? '' : direction;
        refresh();
        rows.querySelector(`[data-geneo-sync-field="${field}"][data-source="${source}"]`)?.focus();
    });
    apply.addEventListener('click', () =>
    {
        if (applyChoices(choices, signature)) { finish('recordSync.applied'); return; }
        // Either record changed since the review opened: show the latest values.
        resolved = read();
        if (!resolved) { finish(`${textKey}.unavailable`); return; }
        signature = signatureOf(resolved);
        choices = {};
        refresh();
        modal.querySelector('[data-gr-error]').textContent = geneoText(`${textKey}.changed`);
        rows.querySelector('button')?.focus();
    });
    requestAnimationFrame(() => rows.querySelector('button')?.focus());
}
