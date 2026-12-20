// GEDCOM import: the import dialog and result view.

function gedcomImportDialogMarkup()
{
    const text = key => escapeHtml(gedcomText(key));
    return `<div class="modal modal-sheet gedcom-import-modal" role="dialog" aria-modal="true" aria-labelledby="importTitle">
        <div class="modal-header"><h2 id="importTitle">${escapeHtml(i18nT('projects:library.importGedcom'))}</h2>
        <button class="close-button" type="button" data-close aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button></div>
        <form data-gedcom-import><div class="modal-body gedcom-import-body">
        <div class="gedcom-file-row gedcom-file-selector">
            <button type="button" class="button secondary" data-gedcom-choose data-modal-initial-focus>${icon.import}<span>${text('modal.selectFile')}</span></button>
            <div class="gedcom-file-identity" hidden>
                ${icon.file}<span class="gedcom-file-name" data-gedcom-file-name data-user-content></span>
                <span class="gedcom-file-version" data-gedcom-version hidden></span>
            </div>
            <input id="gedcomFile" type="file" accept=".ged" hidden>
        </div>
        <div class="gedcom-error-panel" data-gedcom-error hidden role="alert" tabindex="-1">
            <strong>${text('modal.errorTitle')}</strong>
            <p data-gedcom-error-detail></p>
            <p>${text('modal.errorHint')}</p>
        </div>
        <div class="field full" data-gedcom-name hidden><label for="gedcomProjectName">${escapeHtml(i18nT('projects:fields.name'))}</label><input id="gedcomProjectName" maxlength="120" required disabled></div>
        <div class="gedcom-preview" data-gedcom-preview></div>
        <section class="gedcom-attachments" data-gedcom-attachments hidden aria-label="${text('attachments.title')}">
            <p data-gedcom-attachment-help hidden></p>
            <div class="gedcom-media-actions">
            <div class="gedcom-file-row" data-gedcom-local hidden>
                <button type="button" class="button secondary" data-gedcom-folder-choose>${icon.folder}<span>${text('attachments.selectFolder')}</span></button>
                <span class="gedcom-file-name" data-gedcom-folder-name data-user-content hidden></span>
                <button type="button" class="button secondary gedcom-folder-remove" data-gedcom-folder-remove hidden
                    title="${text('attachments.removeFolder')}" aria-label="${text('attachments.removeFolder')}">${icon.trash}</button>
                <input type="file" webkitdirectory multiple data-gedcom-folder hidden>
            </div>
            <div class="gedcom-file-row" data-gedcom-online hidden>
                <button type="button" class="button secondary" data-gedcom-download>${icon.download}<span>${text('download.start')}</span></button>
                <p class="gedcom-photo-note" data-gedcom-photo-note hidden></p>
            </div>
            </div>
            <div data-gedcom-attachment-status aria-live="polite"></div>
        </section>
        <div class="gedcom-preview" data-gedcom-warnings></div>
        </div><div class="modal-footer gedcom-import-footer">
        <p class="gedcom-session-note" data-gedcom-status role="status">${text('modal.sessionNote')}</p>
        <div class="gedcom-import-footer-actions">
            <button class="button secondary" type="button" data-close>${escapeHtml(i18nT('common:actions.cancel'))}</button>
            <button class="button primary" type="submit" hidden disabled>${text('modal.submit')}</button>
        </div></div></form></div>`;
}

// Elements and staged state of one open import dialog. Each staging step takes
// a new revision, so asynchronous work from an earlier step cannot apply.
function gedcomImportDialogState(form, modal)
{
    const find = selector => form.querySelector(selector);
    const onlineRow = find('[data-gedcom-online]');
    const dialog = {
        form, find, onlineRow,
        input: find('#gedcomFile'),
        choose: find('[data-gedcom-choose]'),
        fileName: find('[data-gedcom-file-name]'),
        version: find('[data-gedcom-version]'),
        name: find('#gedcomProjectName'),
        preview: find('[data-gedcom-preview]'),
        warnings: find('[data-gedcom-warnings]'),
        error: find('[data-gedcom-error]'),
        status: find('[data-gedcom-status]'),
        submit: find('[type="submit"]'),
        attachments: find('[data-gedcom-attachments]'),
        folderInput: find('[data-gedcom-folder]'),
        folderChoose: find('[data-gedcom-folder-choose]'),
        folderRemove: find('[data-gedcom-folder-remove]'),
        folderName: find('[data-gedcom-folder-name]'),
        attachmentHelp: find('[data-gedcom-attachment-help]'),
        attachmentStatus: find('[data-gedcom-attachment-status]'),
        localRow: find('[data-gedcom-local]'),
        download: find('[data-gedcom-download]'),
        downloadProgress: createUploadProgress(modal, null, null, {
            container: onlineRow, lockModal: false, ariaLabel: gedcomText('download.progressLabel')
        }),
        parsed: undefined, draft: null, project: undefined, references: undefined, onlineReferences: undefined,
        matches: new Map(), onlineMatches: new Map(),
        downloadController: null, downloading: false, stopping: false,
        progressFrame: null, pendingSummary: null, revision: 0
    };
    Object.assign(dialog, {
        root: form, fallbackFocus: dialog.submit, applyingPhase: 'download.updatingPreview', committed: false,
        setBusy: busy => { dialog.folderChoose.disabled = dialog.folderRemove.disabled = dialog.submit.disabled = busy; },
        applyDownloads: request => refreshGedcomAttachmentPreview(dialog, request)
    });
    dialog.isCurrent = request => form.isConnected && request === dialog.revision;
    return dialog;
}

function openImportModal()
{
    openModal(gedcomImportDialogMarkup());
    const dialog = gedcomImportDialogState(modalBackdrop.querySelector('[data-gedcom-import]'),
        modalBackdrop.querySelector('.gedcom-import-modal'));
    const { form, choose, input, folderChoose, folderInput, folderRemove, download } = dialog;
    choose.addEventListener('click', () => input.click());
    input.addEventListener('change', () =>
    {
        const file = input.files[0];
        input.value = '';
        readGedcomImportFile(dialog, file);
    });
    folderChoose.addEventListener('click', () => folderInput.click());
    folderInput.addEventListener('change', () => stageGedcomAttachmentFolder(dialog));
    folderRemove.addEventListener('click', () => removeGedcomAttachmentFolder(dialog));
    download.addEventListener('click', () => toggleGedcomPhotoDownload(dialog));
    form.addEventListener('submit', event => submitGedcomImport(dialog, event));
}

// After import (committed), downloaded photos join the project once a run ends
// (added), and stopping skips nothing.
function gedcomPhotoDownloadDetail(summary, { stopped = false, committed = false, added = false } = {})
{
    const parts = [];
    const readyKey = !committed ? 'download.ready' : added ? 'download.added' : 'download.downloaded';
    if (summary.processed > 0) parts.push(gedcomText('download.processed', { count: summary.processed }));
    if (summary.ready > 0) parts.push(gedcomText(readyKey, { count: summary.ready }));
    if (summary.consolidated > 0) parts.push(gedcomText('attachments.portraitsMatched', { count: summary.consolidated }));
    if (summary.failed > 0) parts.push(gedcomText('download.failed', { count: summary.failed }));
    if (summary.remaining > 0) parts.push(gedcomText('download.remaining', { count: summary.remaining }));
    if (stopped && !committed && summary.remaining > 0) parts.push(gedcomText('download.skipsRemaining'));
    return parts.join(' · ');
}

function cancelGedcomDownloadFrame(dialog)
{
    if (dialog.progressFrame !== null)
    {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(dialog.progressFrame);
        else clearTimeout(dialog.progressFrame);
        dialog.progressFrame = null;
    }
    dialog.pendingSummary = null;
}

function abortGedcomPhotoDownload(dialog)
{
    cancelGedcomDownloadFrame(dialog);
    dialog.downloadController?.abort();
    dialog.downloadController = null;
    dialog.downloading = false;
    dialog.stopping = false;
}

function syncGedcomDownloadButton(dialog)
{
    const { download, onlineReferences } = dialog;
    const note = dialog.root.querySelector('[data-gedcom-photo-note]');
    note.hidden = true;
    if (!onlineReferences?.size) return;
    if (dialog.downloading)
    {
        download.hidden = false;
        download.querySelector('span').textContent = gedcomText(dialog.stopping ? 'download.stopping' : 'download.stop');
        download.disabled = dialog.stopping;
        return;
    }
    const summary = gedcomPhotoDownloadSummary(onlineReferences, dialog.onlineMatches);
    if (summary.remaining > 0 && !dialog.onlineRow.dataset.hasProgress)
    {
        note.textContent = gedcomText(dialog.committed ? 'outcomes.photosSkipped' : 'outcomes.photosOptional',
            { items: gedcomCountPhrase(summary.remaining, 'onlinePhotographs') });
        note.hidden = false;
    }
    if (summary.remaining > 0)
    {
        download.hidden = false;
        download.querySelector('span').textContent = gedcomText(summary.processed > 0 ? 'download.resume' : 'download.start');
        download.disabled = false;
    }
    else if (summary.failed > 0)
    {
        download.hidden = false;
        download.querySelector('span').textContent = gedcomText('download.retryFailed');
        download.disabled = false;
    }
    else
    {
        download.hidden = true;
        download.disabled = true;
    }
}

function showGedcomImportError(dialog, failure)
{
    trackUsageEvent('error_shown', { code: 'gedcom_import_failed' });
    const detail = gedcomImportErrorDetail(failure);
    dialog.find('[data-gedcom-error-detail]').textContent = detail;
    // The technical reason is English and names internal records, so it stays in the console.
    if (failure.diagnostic) console.warn('GEDCOM import rejected:', failure.diagnostic);
    dialog.error.hidden = false;
    dialog.error.focus();
}

// Shows the running step next to Cancel; without one, restores the session note.
function showGedcomImportPhase(dialog, step = null)
{
    dialog.status.textContent = !step ? gedcomText('modal.sessionNote')
        : step.progress ? gedcomText('progress.readingPercent', { percent: Math.floor(step.progress * 100) })
            : gedcomText(`progress.${step.phase}`);
}

function runGedcomDialogSteps(dialog, request, kind, steps)
{
    return runGedcomSteps(steps, { kind, isCurrent: () => dialog.isCurrent(request),
        onPhase: step => showGedcomImportPhase(dialog, step) });
}

// Returns null when a newer step or a closed window replaced this request. The finished draft
// is kept for Import: every change of file, folder or downloaded photos builds a new one, and
// preparing a large file twice is slow (#922).
async function buildGedcomImportDraft(dialog, request, candidate = dialog.parsed)
{
    dialog.draft = null;
    const title = dialog.name.value.trim() || dialog.project.name;
    const { references, onlineReferences, matches, onlineMatches } = dialog;
    const stagedReferences = new Map([...references, ...[...onlineReferences].filter(([key]) => onlineMatches.has(key))]);
    const draft = await runGedcomDialogSteps(dialog, request, 'gedcomMap', mapGedcomImportSteps(candidate,
        { ...dialog.project, name: title }, new Map([...matches, ...onlineMatches]), stagedReferences));
    if (draft?.errors.length)
    {
        const failure = new GedcomImportError('The GEDCOM records could not be validated.');
        failure.diagnostic = draft.errors[0];
        throw failure;
    }
    dialog.draft = draft;
    return draft;
}

function renderGedcomImportPreview(dialog, draft)
{
    const report = gedcomImportReport(draft);
    dialog.preview.innerHTML = gedcomImportSummary(report);
    dialog.warnings.innerHTML = gedcomImportWarnings(report, {
        phase: 'preview',
        hasOnlineProgress: Boolean(dialog.onlineRow.dataset.hasProgress)
    });
    dialog.attachmentStatus.innerHTML = gedcomAttachmentSummary(report, false, {
        hideSummaryLine: Boolean(dialog.onlineRow.dataset.hasProgress) && !dialog.references?.size
    });
}

// Attachment work may succeed even when rebuilding the detached preview fails.
async function refreshGedcomAttachmentPreview(dialog, request)
{
    try
    {
        const draft = await buildGedcomImportDraft(dialog, request);
        if (!draft) return false;
        renderGedcomImportPreview(dialog, draft);
        return true;
    }
    catch (failure)
    {
        if (!dialog.isCurrent(request)) return false;
        dialog.preview.replaceChildren();
        dialog.warnings.replaceChildren();
        dialog.attachmentStatus.replaceChildren();
        showGedcomImportError(dialog, failure);
        return false;
    }
    finally
    {
        if (dialog.isCurrent(request)) showGedcomImportPhase(dialog);
    }
}

function clearGedcomAttachmentFolder(dialog)
{
    const { folderInput, folderChoose, folderRemove, folderName, attachmentHelp, attachmentStatus } = dialog;
    folderInput.value = '';
    dialog.matches = new Map();
    folderChoose.querySelector('span').textContent = gedcomText('attachments.selectFolder');
    folderRemove.hidden = folderName.hidden = true;
    folderName.textContent = folderName.title = '';
    attachmentHelp.hidden = !dialog.references?.size;
    attachmentStatus.replaceChildren();
}

// Resets every staged step, then reads, parses and previews the chosen file.
async function readGedcomImportFile(dialog, file)
{
    if (!file) return;
    const { choose, fileName, version, name, preview, warnings, error, submit, attachments, onlineRow, download } = dialog;
    const request = ++dialog.revision;
    dialog.parsed = dialog.draft = null;
    abortGedcomPhotoDownload(dialog);
    dialog.onlineMatches = new Map();
    delete onlineRow.dataset.hasProgress;
    dialog.downloadProgress.reset();
    download.hidden = false;
    download.querySelector('span').textContent = gedcomText('download.start');
    download.disabled = false;
    dialog.folderChoose.disabled = dialog.folderRemove.disabled = false;
    clearGedcomAttachmentFolder(dialog);
    preview.replaceChildren();
    warnings.replaceChildren();
    choose.querySelector('span').textContent = gedcomText('modal.changeFile');
    fileName.textContent = fileName.title = file.name;
    version.hidden = true;
    fileName.parentElement.hidden = false;
    error.hidden = true;
    submit.hidden = submit.disabled = name.disabled = attachments.hidden = true;
    name.closest('[data-gedcom-name]').hidden = true;
    try
    {
        if (!/\.ged$/i.test(file.name)) throw new GedcomImportError('Choose a .ged file.');
        if (!file.size) throw new GedcomImportError('The GEDCOM file is empty.');
        showGedcomImportPhase(dialog, { phase: 'reading' });
        const bytes = await file.arrayBuffer();
        if (!dialog.isCurrent(request)) return;
        const candidate = await runGedcomDialogSteps(dialog, request, 'gedcomParse', parseGedcomImportSteps(decodeGedcomImport(bytes)));
        if (!candidate) return;
        name.value = file.name.replace(/\.ged$/i, '').trim().slice(0, 120) || gedcomText('defaults.projectName');
        dialog.project = gedcomDraftMetadata(name.value);
        const references = dialog.references = gedcomAttachmentReferences(candidate);
        const onlineReferences = dialog.onlineReferences = gedcomAttachmentReferences(candidate, true);
        const draft = await buildGedcomImportDraft(dialog, request, candidate);
        if (!draft) return;
        dialog.parsed = candidate;
        version.textContent = 'GEDCOM ' + candidate.version;
        version.hidden = false;
        renderGedcomImportPreview(dialog, draft);
        name.closest('[data-gedcom-name]').hidden = false;
        submit.hidden = submit.disabled = name.disabled = false;
        attachments.hidden = !references.size && !onlineReferences.size;
        dialog.localRow.hidden = !references.size;
        onlineRow.hidden = !onlineReferences.size;
        syncGedcomDownloadButton(dialog);
        dialog.attachmentHelp.hidden = !references.size;
        dialog.attachmentStatus.replaceChildren();
        if (references.size)
            dialog.attachmentHelp.textContent = gedcomText('attachments.help');
        name.focus();
    }
    catch (failure)
    {
        if (!dialog.isCurrent(request)) return;
        preview.replaceChildren();
        showGedcomImportError(dialog, failure);
    }
    finally
    {
        if (dialog.isCurrent(request)) showGedcomImportPhase(dialog);
    }
}

async function stageGedcomAttachmentFolder(dialog)
{
    const { folderInput, folderChoose, folderRemove, folderName, attachmentHelp, attachmentStatus, submit } = dialog;
    const files = [...folderInput.files];
    folderInput.value = '';
    if (!dialog.parsed || !files.length) return;
    const request = ++dialog.revision;
    abortGedcomPhotoDownload(dialog);
    dialog.error.hidden = true;
    folderChoose.querySelector('span').textContent = gedcomText('attachments.changeFolder');
    const roots = new Set(files.map(file => file.webkitRelativePath?.split('/')[0] || ''));
    const root = roots.size === 1 ? roots.values().next().value : '';
    folderName.textContent = folderName.title = root.trim() || gedcomText('attachments.selectedFolder');
    folderRemove.hidden = folderName.hidden = false;
    attachmentHelp.hidden = true;
    submit.disabled = true;
    dialog.download.disabled = true;
    attachmentStatus.textContent = gedcomText('attachments.looking');
    try
    {
        const result = await matchGedcomAttachments(dialog.references, files, () => dialog.isCurrent(request), dialog.onlineMatches,
            { onPhase: phase => { if (dialog.isCurrent(request)) attachmentStatus.textContent = phase; } });
        if (!dialog.isCurrent(request)) return;
        dialog.matches = result;
        await refreshGedcomAttachmentPreview(dialog, request);
    }
    catch
    {
        if (!dialog.isCurrent(request)) return;
        dialog.matches = new Map();
        if (await refreshGedcomAttachmentPreview(dialog, request))
            attachmentStatus.textContent = gedcomText('attachments.unreadableFolder');
    }
    finally
    {
        if (dialog.isCurrent(request))
        {
            submit.disabled = false;
            syncGedcomDownloadButton(dialog);
        }
    }
}

async function removeGedcomAttachmentFolder(dialog)
{
    const request = ++dialog.revision;
    abortGedcomPhotoDownload(dialog);
    clearGedcomAttachmentFolder(dialog);
    dialog.error.hidden = true;
    dialog.submit.disabled = dialog.download.disabled = true;
    const refreshed = await refreshGedcomAttachmentPreview(dialog, request);
    if (!dialog.isCurrent(request)) return;
    if (refreshed && !dialog.onlineMatches.size)
        dialog.attachmentStatus.insertAdjacentHTML('afterbegin', '<p>' + escapeHtml(gedcomText('attachments.skipped')) + '</p>');
    dialog.submit.disabled = false;
    syncGedcomDownloadButton(dialog);
    if (refreshed) dialog.folderChoose.focus();
}

// The download button starts, resumes or stops online photo downloads.
function toggleGedcomPhotoDownload(dialog)
{
    if (!dialog.parsed || dialog.download.disabled) return;
    if (!dialog.downloading) return startGedcomPhotoDownload(dialog);
    if (dialog.stopping) return;
    dialog.stopping = true;
    cancelGedcomDownloadFrame(dialog);
    syncGedcomDownloadButton(dialog);
    dialog.downloadProgress.setPhase(gedcomText('download.stoppingPhase'), { announce: true });
    dialog.downloadController?.abort();
}

// Coalesces download progress to one update per animation frame.
function scheduleGedcomDownloadProgress(dialog, request, summary)
{
    dialog.pendingSummary = summary;
    if (dialog.progressFrame !== null) return;
    const flush = () =>
    {
        dialog.progressFrame = null;
        const latest = dialog.pendingSummary;
        dialog.pendingSummary = null;
        if (!latest || !dialog.isCurrent(request) || !dialog.downloading || dialog.stopping) return;
        dialog.downloadProgress.update(latest.processed, latest.failed, false,
            gedcomPhotoDownloadDetail(latest, { committed: dialog.committed }));
    };
    dialog.progressFrame = typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(flush)
        : setTimeout(flush, 16);
}

// Shared by the import dialog and the result shown right after import. Each
// dialog supplies how downloaded photos apply (preview or project) and which
// of its controls wait meanwhile.
async function startGedcomPhotoDownload(dialog)
{
    const { root, download, downloadProgress, onlineReferences, error } = dialog;
    const request = ++dialog.revision;
    error.hidden = true;
    const controller = new AbortController();
    dialog.downloadController = controller;
    dialog.downloading = true;
    dialog.stopping = false;
    const hadFocus = document.activeElement === download;
    const closeObserver = new MutationObserver(() =>
    {
        if (!root.isConnected) controller.abort();
    });
    closeObserver.observe(modalBackdrop, { childList: true });
    dialog.setBusy(true);
    dialog.onlineRow.dataset.hasProgress = 'true';
    syncGedcomDownloadButton(dialog);
    const detail = (summary, options = {}) => gedcomPhotoDownloadDetail(summary, { ...options, committed: dialog.committed });
    const initialSummary = gedcomPhotoDownloadSummary(onlineReferences, dialog.onlineMatches);
    downloadProgress.begin(gedcomText('download.downloading'), onlineReferences.size, detail(initialSummary));
    if (initialSummary.processed > 0)
        downloadProgress.update(initialSummary.processed, initialSummary.failed, true, detail(initialSummary));
    try
    {
        const result = await downloadGedcomPhotos(onlineReferences, dialog.matches, controller.signal,
            summary => scheduleGedcomDownloadProgress(dialog, request, summary), dialog.onlineMatches,
            { onPhase: phase => { if (dialog.isCurrent(request) && !dialog.stopping) downloadProgress.setPhase(phase, { indeterminate: true }); } });
        cancelGedcomDownloadFrame(dialog);
        if (!dialog.isCurrent(request)) return;
        const wasStopped = controller.signal.aborted;
        const previousMatches = dialog.onlineMatches;
        dialog.onlineMatches = result;
        if (dialog.onlineMatches.size > 0)
            downloadProgress.setPhase(gedcomText(dialog.applyingPhase), { indeterminate: true });
        const applied = await dialog.applyDownloads(request);
        if (!dialog.isCurrent(request)) return;
        if (!applied && dialog.committed)
        {
            // Nothing was added, so the photos stay offered for another try.
            dialog.onlineMatches = previousMatches;
            const kept = gedcomPhotoDownloadSummary(onlineReferences, previousMatches);
            downloadProgress.complete(gedcomText('download.addFailed'), detail(kept),
                { processed: kept.processed, total: kept.total, state: 'issues', announce: true });
            return;
        }
        const summary = gedcomPhotoDownloadSummary(onlineReferences, dialog.onlineMatches);
        const finalPhase = gedcomText(wasStopped ? 'download.stopped'
            : summary.failed > 0 ? 'download.finishedWithIssues' : 'download.complete');
        downloadProgress.complete(finalPhase, detail(summary, { stopped: wasStopped, added: true }), {
            processed: summary.processed, total: summary.total,
            state: wasStopped ? 'stopped' : summary.failed > 0 ? 'issues' : 'complete', announce: true
        });
    }
    catch
    {
        cancelGedcomDownloadFrame(dialog);
        if (!dialog.isCurrent(request)) return;
        const summary = gedcomPhotoDownloadSummary(onlineReferences, dialog.onlineMatches);
        downloadProgress.complete(gedcomText('attachments.statuses.downloadFailed'), detail(summary), {
            processed: summary.processed, total: summary.total, state: 'issues', announce: true
        });
    }
    finally
    {
        closeObserver.disconnect();
        cancelGedcomDownloadFrame(dialog);
        const wasStopping = dialog.stopping;
        if (dialog.downloadController === controller)
        {
            dialog.downloadController = null;
            dialog.downloading = false;
            dialog.stopping = false;
        }
        if (dialog.isCurrent(request))
        {
            dialog.setBusy(false);
            syncGedcomDownloadButton(dialog);
            if (error.hidden && (wasStopping || hadFocus || document.activeElement === document.body))
                (!download.hidden && !download.disabled ? download : dialog.fallbackFocus).focus();
        }
    }
}

// Commits the validated draft, then starts automatic place matching on the new project.
async function submitGedcomImport(dialog, event)
{
    event.preventDefault();
    const { submit, choose, name, folderChoose, folderRemove, download, input, folderInput } = dialog;
    if (!dialog.parsed || !name.value.trim() || submit.disabled) return;
    const request = ++dialog.revision;
    abortGedcomPhotoDownload(dialog);
    const controls = [submit, choose, name, folderChoose, folderRemove, download, input, folderInput];
    const previousDisabled = controls.map(control => control.disabled);
    controls.forEach(control => { control.disabled = true; });
    dialog.error.hidden = true;
    let draft, report;
    try
    {
        draft = dialog.draft || await buildGedcomImportDraft(dialog, request);
        if (!draft) return;
        // The project takes over these records, so a retry after a failed save prepares new ones.
        dialog.draft = null;
        draft.project.name = name.value.trim();
        report = gedcomImportReport(draft);
        commitGedcomImport(draft, report);
    }
    catch (failure)
    {
        if (dialog.isCurrent(request)) showGedcomImportError(dialog, failure);
        return;
    }
    finally
    {
        if (dialog.isCurrent(request))
        {
            controls.forEach((control, index) => { control.disabled = previousDisabled[index]; });
            showGedcomImportPhase(dialog);
            syncGedcomDownloadButton(dialog);
        }
    }
    const resume = gedcomPhotoDownloadResume(dialog, draft);
    closeModal();
    trackUsageEvent('file_imported', { format: 'gedcom' });
    try { startGedcomPlaceMatchingJob(draft, report); }
    catch { report.matchingState = 'unavailable'; }
    showGedcomImportResult(report, resume);
}

// What the result dialog needs to keep downloading linked photos (#1047): the
// parsed file and staged attachments, only while that dialog stays open.
function gedcomPhotoDownloadResume(dialog, draft)
{
    const { parsed, project, references, onlineReferences, matches, onlineMatches } = dialog;
    if (!onlineReferences?.size) return null;
    const summary = gedcomPhotoDownloadSummary(onlineReferences, onlineMatches);
    if (!summary.remaining && !summary.failed) return null;
    return { parsed, project: { ...project, name: draft.project.name }, projectId: draft.project.id,
        references, onlineReferences, matches, onlineMatches };
}

function gedcomResultCountsMarkup(report)
{
    return gedcomImportSummary(report) + gedcomAttachmentSummary(report, true);
}

// The photo download is offered only in the result shown right after import:
// a report reopened from Projects or activity has no resume context.
function showGedcomImportResult(report, resume = null)
{
    const projectId = [...gedcomImportReports].find(([, value]) => value === report)?.[0];
    const matchingPanel = projectId ? renderGedcomMatchingStatus(projectId) : '';
    const download = projectId && resume?.projectId === projectId ? resume : null;
    openModal('<div class="modal gedcom-result-modal" role="dialog" aria-modal="true" aria-labelledby="gedcomResultTitle">'
        + '<div class="modal-header"><h2 id="gedcomResultTitle">' + escapeHtml(i18nT('projects:activity.gedcom.title')) + '</h2></div>'
        + '<div class="modal-body gedcom-result-body"><div data-gedcom-result-counts>' + gedcomResultCountsMarkup(report) + '</div>'
        + (report.projectName ? '<strong class="gedcom-project-name" data-user-content>' + escapeHtml(report.projectName) + '</strong>' : '')
        + (download ? '<div class="gedcom-result-media">'
            + '<div class="gedcom-file-row" data-gedcom-online><button type="button" class="button secondary" data-gedcom-download>'
            + icon.download + '<span>' + escapeHtml(gedcomText('download.start')) + '</span></button>'
            + '<p class="gedcom-photo-note" data-gedcom-photo-note hidden></p></div></div>'
            + '<p class="gedcom-error-panel" data-gedcom-error role="alert" tabindex="-1" hidden></p>' : '')
        + '<div data-gedcom-result-warnings>' + gedcomResultWarningsMarkup(report, Boolean(download)) + '</div>'
        + matchingPanel
        + (!matchingPanel && (report.matchingState || report.placeMatching?.lookups) ? geneographGeocoder.attributionHtml() : '') + '</div>'
        + '<div class="modal-footer gedcom-result-footer"><p class="gedcom-session-note">'
        + escapeHtml(gedcomText('modal.sessionNote')) + '</p>'
        + '<button class="button primary" type="button" data-close data-gedcom-done>'
        + escapeHtml(gedcomText('modal.done')) + '</button></div></div>');
    bindGedcomMatchingStatus(modalBackdrop);
    if (download) bindGedcomResultPhotoDownload(report, download);
}

function bindGedcomResultPhotoDownload(report, resume)
{
    const modal = modalBackdrop.querySelector('.gedcom-result-modal');
    const find = selector => modal.querySelector(selector);
    const onlineRow = find('[data-gedcom-online]');
    const dialog = {
        ...resume, report, root: modal, find, onlineRow,
        download: find('[data-gedcom-download]'), error: find('[data-gedcom-error]'), done: find('[data-gedcom-done]'),
        downloadProgress: createUploadProgress(modal, null, null, {
            container: onlineRow, lockModal: false, ariaLabel: gedcomText('download.progressLabel')
        }),
        downloadController: null, downloading: false, stopping: false,
        progressFrame: null, pendingSummary: null, revision: 0,
        committed: true, applyingPhase: 'download.addingPhotos'
    };
    Object.assign(dialog, {
        fallbackFocus: dialog.done,
        // Done waits for the download and for its photos to be added.
        setBusy: busy => { dialog.done.disabled = busy; },
        applyDownloads: request => attachGedcomDownloadedPhotos(dialog, request),
        isCurrent: request => modal.isConnected && request === dialog.revision
    });
    modalBackdrop.beforeClose = () => !dialog.downloading;
    dialog.download.addEventListener('click', () => toggleGedcomPhotoDownload(dialog));
    syncGedcomDownloadButton(dialog);
}

// Maps the file again with every staged photo and puts the photo records in the project.
async function attachGedcomDownloadedPhotos(dialog, request)
{
    const { parsed, project, references, onlineReferences, matches, onlineMatches, report, error } = dialog;
    try
    {
        const staged = new Map([...references, ...[...onlineReferences].filter(([key]) => onlineMatches.has(key))]);
        const draft = await runGedcomSteps(mapGedcomImportSteps(parsed, project, new Map([...matches, ...onlineMatches]), staged),
            { kind: 'gedcomMap', isCurrent: () => dialog.isCurrent(request), onPhase: () => {} });
        if (!draft) return false;
        if (draft.errors.length)
        {
            const failure = new GedcomImportError('The GEDCOM records could not be validated.');
            failure.diagnostic = draft.errors[0];
            throw failure;
        }
        commitGedcomPhotoAttachments(draft, report);
    }
    catch (failure)
    {
        // The technical reason is English and names internal records, so it stays in the console.
        console.warn('GEDCOM photos could not be added after import:', failure.diagnostic || failure);
        if (dialog.isCurrent(request))
        {
            error.textContent = gedcomText('download.addFailedDetail');
            error.hidden = false;
        }
        return false;
    }
    render();
    renderGedcomResultReport(dialog);
    return true;
}

function renderGedcomResultReport(dialog)
{
    const { report, find } = dialog;
    find('[data-gedcom-result-counts]').innerHTML = gedcomResultCountsMarkup(report);
    refreshGedcomResultWarnings(find('.gedcom-result-body'), report);
}

function gedcomResultWarningsMarkup(report, canDownload)
{
    const clean = gedcomImportCleanNotice(report);
    return clean ? '<p class="gedcom-outcome-clean">' + escapeHtml(clean) + '</p>'
        : gedcomImportWarnings(report, { phase: 'final', canDownload });
}

function refreshGedcomResultWarnings(body, report)
{
    const container = body.querySelector('[data-gedcom-result-warnings]');
    const expanded = container.querySelector('.gedcom-warning-group')?.open;
    const markup = gedcomResultWarningsMarkup(report, Boolean(body.querySelector('[data-gedcom-download]')));
    if (container.innerHTML === markup) return;
    container.innerHTML = markup;
    const group = container.querySelector('.gedcom-warning-group');
    if (expanded && group) group.open = true;
}
