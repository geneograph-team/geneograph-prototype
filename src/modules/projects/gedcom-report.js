// GEDCOM import: import report, outcomes, warnings and attachment summaries.

// key: a projects:gedcom.items.* plural noun phrase.
function gedcomCountPhrase(count, key)
{
    return gedcomText(`items.${key}`, { count });
}

function gedcomImportReport(draft)
{
    const { people, families, places } = draft.records;
    const facts = people.reduce((count, person) => count + person.events.length + person.attributes.length
        + Number(person.birth.state !== 'empty' || Boolean(person.birth.placeId))
        + Number(person.livingStatus === 'Deceased'), 0)
        + families.reduce((count, family) => count + family.events.length, 0);
    // Row labels are projects:gedcom.summary.* keys, rendered by gedcomImportSummary.
    const rows = [['people', people.length], ['families', families.length],
        ['places', places.length], ['facts', facts]];
    if (draft.records.media.length) rows.push(['photos', draft.records.media.length]);
    if (draft.records.archiveFiles.length) rows.push(['archiveFiles', draft.records.archiveFiles.length]);
    if (draft.records.notes.length) rows.push(['notes', draft.records.notes.length]);
    if (draft.records.sources.length) rows.push(['sources', draft.records.sources.length]);
    const authored = Object.fromEntries(PROJECT_DRAFT_COLLECTIONS.filter(key => draft.records[key])
        .map(key => [key, draft.records[key]]));
    const authoredCount = Object.values(authored).reduce((count, records) => count + records.length, 0);
    let valueCount = 0;
    const manifestBytes = new TextEncoder().encode(JSON.stringify({
        project: draft.project, records: authored
    }, (key, value) =>
    {
        valueCount++;
        return ['src', 'previewUrl'].includes(key) && typeof value === 'string' && value.startsWith('data:') ? '' : value;
    })).byteLength;
    return { rows: rows.filter(([, count]) => count > 0), warnings: draft.warnings, attachments: draft.attachmentReport,
        placeMatching: draft.placeMatching || null, matchingDiagnostics: draft.placeMatchingDiagnostics || [],
        attachmentCount: draft.records.media.length + draft.records.archiveFiles.length, distinctFilesFound: draft.distinctFilesFound,
        onlinePhotoCount: draft.onlinePhotoCount, remoteAttachments: draft.remoteAttachments || [],
        onlinePhotoLines: draft.onlinePhotoLines || [], localAttachmentLines: draft.localAttachmentLines || null,
        onlineFailedCount: draft.onlineFailedCount || 0, unsupportedRemoteCount: draft.unsupportedRemoteCount || 0,
        exporter: draft.exporter || '',
        overBackupRecordLimit: authoredCount > 50000,
        overBackupValueLimit: valueCount > 1000000,
        overBackupManifestLimit: manifestBytes > 32 * 1024 * 1024 };
}

function gedcomImportSummary(report)
{
    return '<dl class="gedcom-counts" tabindex="0" aria-label="' + escapeHtml(gedcomText('summary.label')) + '">' + report.rows.map(([labelKey, value]) => '<div><dt>' + escapeHtml(gedcomText(`summary.${labelKey}`)) + '</dt><dd>' + value + '</dd></div>').join('')
        + '</dl>';
}

function buildGedcomImportOutcomes(report, { phase = 'final', hasOnlineProgress = false } = {})
{
    const outcomes = [];
    const totalCount = entries => entries.reduce((sum, item) => sum + item.count, 0);
    const pushOutcome = item => { outcomes.push(item); };

    // 1. Unsupported remote attachments (e.g. Familio photos, non-allowlisted hosts).
    for (const remote of report.remoteAttachments || [])
    {
        if (!remote.count) continue;
        const isPhoto = remote.kind === 'photo';
        const itemsPhrase = gedcomCountPhrase(remote.count, isPhoto ? 'photographs' : 'onlineFiles');
        const refSuffix = remote.references > remote.count
            ? ' (' + gedcomCountPhrase(remote.references, 'references') + ')'
            : '';
        const source = remote.exporter === 'FAMILIO' && isPhoto ? 'familio' : isPhoto ? 'photos' : 'files';
        pushOutcome({
            id: 'remote-' + remote.kind,
            severity: 'warning',
            title: gedcomText('outcomes.notImported', { items: itemsPhrase }) + refSuffix,
            reason: gedcomText(`outcomes.remote.${source}.reason`),
            action: gedcomText(`outcomes.remote.${source}.action`),
            tags: remote.tags || []
        });
    }

    // 2. Eligible MyHeritage online photos not downloaded (skip repeating during active/settled #546 preview progress card).
    const eligibleNotDownloaded = Math.max(0,
        (report.onlinePhotoCount || 0) - (report.unsupportedRemoteCount || 0) - (report.onlineFailedCount || 0));
    if (eligibleNotDownloaded > 0 && (phase === 'final' || !hasOnlineProgress))
    {
        const itemsPhrase = gedcomCountPhrase(eligibleNotDownloaded, 'onlinePhotographs');
        if (phase === 'preview')
        {
            pushOutcome({
                id: 'online-available',
                severity: 'info',
                title: gedcomText('outcomes.availableToDownload', { items: itemsPhrase }),
                reason: gedcomText('outcomes.online.availableReason'),
                action: gedcomText('outcomes.online.availableAction'),
                tags: report.onlinePhotoLines || []
            });
        }
        else
        {
            pushOutcome({
                id: 'online-not-downloaded',
                severity: 'warning',
                title: gedcomText('outcomes.notDownloaded', { items: itemsPhrase }),
                reason: gedcomText('outcomes.online.notDownloadedReason'),
                action: gedcomText('outcomes.online.notDownloadedAction'),
                tags: report.onlinePhotoLines || []
            });
        }
    }

    // 3. Classified GEDCOM content warnings.
    const warnings = report.warnings || [];
    const byKind = kind => warnings.filter(item => item.kind === kind);
    const parentageTags = new Set(['PEDI', 'FAMC', 'STAT', '_FREL', '_MREL']);
    const fieldValueTags = new Set(['SEX', 'BIRT', 'DEAT', 'MARR', 'DIV', 'ANUL', 'CHR', 'BAPM', 'BURI']);

    const nameConflicts = byKind('name-conflict');
    if (nameConflicts.length)
    {
        const count = totalCount(nameConflicts);
        pushOutcome({
            id: 'name-conflict',
            severity: 'warning',
            title: gedcomText('outcomes.skipped', { items: gedcomCountPhrase(count, 'conflictingSurnames') }),
            reason: gedcomText('outcomes.nameConflict.reason'),
            action: gedcomText('outcomes.nameConflict.action'),
            tags: nameConflicts
        });
    }

    const invalidCoords = byKind('place-coordinates-invalid');
    if (invalidCoords.length)
    {
        pushOutcome({
            id: 'place-coordinates-invalid',
            severity: 'warning',
            title: gedcomText('outcomes.invalidCoordinates.title', { count: totalCount(invalidCoords) }),
            reason: gedcomText('outcomes.invalidCoordinates.reason'),
            action: gedcomText('outcomes.reviewPlaceCoordinates'),
            tags: invalidCoords
        });
    }

    const conflictCoords = byKind('place-coordinates-conflict');
    if (conflictCoords.length)
    {
        pushOutcome({
            id: 'place-coordinates-conflict',
            severity: 'warning',
            title: gedcomText('outcomes.conflictingCoordinates.title', { count: totalCount(conflictCoords) }),
            reason: gedcomText('outcomes.conflictingCoordinates.reason'),
            action: gedcomText('outcomes.reviewPlaceCoordinates'),
            tags: conflictCoords
        });
    }

    const citations = byKind('citation-target');
    if (citations.length)
    {
        const count = totalCount(citations);
        pushOutcome({
            id: 'citation-target',
            severity: 'info',
            title: gedcomText('outcomes.keptWithoutLinks', { items: gedcomCountPhrase(count, 'sourceCitations') }),
            reason: gedcomText('outcomes.citations.reason'),
            action: gedcomText('outcomes.citations.action'),
            tags: citations
        });
    }

    const datesAsText = byKind('date-text');
    if (datesAsText.length)
    {
        const count = totalCount(datesAsText);
        pushOutcome({
            id: 'date-text',
            severity: 'info',
            title: gedcomText('outcomes.datesAsText.title', { count }),
            reason: gedcomText('outcomes.datesAsText.reason'),
            tags: datesAsText
        });
    }

    const formattedText = byKind('text-format');
    if (formattedText.length)
    {
        pushOutcome({
            id: 'text-format',
            severity: 'info',
            title: gedcomText('outcomes.textFormat.title', { count: totalCount(formattedText) }),
            reason: gedcomText('outcomes.textFormat.reason'),
            tags: formattedText
        });
    }

    const unsafeText = byKind('text-unsafe');
    if (unsafeText.length)
    {
        pushOutcome({
            id: 'text-unsafe',
            severity: 'warning',
            title: gedcomText('outcomes.unsafeText.title', { count: totalCount(unsafeText) }),
            reason: gedcomText('outcomes.unsafeText.reason'),
            tags: unsafeText
        });
    }

    const skippedAll = byKind('skipped');
    const parentageSkipped = skippedAll.filter(item => parentageTags.has(item.tag));
    if (parentageSkipped.length)
    {
        const count = totalCount(parentageSkipped);
        pushOutcome({
            id: 'skipped-parentage',
            severity: 'warning',
            title: gedcomText('outcomes.leftUnasserted', { items: gedcomCountPhrase(count, 'parentageDetails') }),
            reason: gedcomText('outcomes.parentage.reason'),
            action: gedcomText('outcomes.parentage.action'),
            tags: parentageSkipped
        });
    }

    const fieldValueSkipped = skippedAll.filter(item => fieldValueTags.has(item.tag));
    if (fieldValueSkipped.length)
    {
        const count = totalCount(fieldValueSkipped);
        pushOutcome({
            id: 'skipped-field-values',
            severity: 'warning',
            title: gedcomText('outcomes.skipped', { items: gedcomCountPhrase(count, 'unsupportedFieldValues') }),
            reason: gedcomText('outcomes.fieldValues.reason'),
            tags: fieldValueSkipped
        });
    }

    const otherSkipped = skippedAll.filter(item => !parentageTags.has(item.tag) && !fieldValueTags.has(item.tag));
    if (otherSkipped.length)
    {
        const count = totalCount(otherSkipped);
        pushOutcome({
            id: 'skipped-tags',
            severity: 'warning',
            title: gedcomText('outcomes.skipped', { items: gedcomCountPhrase(count, 'unsupportedTagOccurrences') }),
            reason: gedcomText('outcomes.tags.reason'),
            tags: otherSkipped
        });
    }

    // 4. Place lookup interruptions & backup size advisories.
    const matching = report.placeMatching;
    for (const [statusKey, count, id] of [
        ['quota', matching?.quota, 'lookup-quota'],
        ['unavailable', matching?.unavailable, 'lookup-unavailable']
    ])
    {
        if (count > 0)
        {
            pushOutcome({
                id,
                severity: 'warning',
                title: gedcomText(`matching.status.${statusKey}`) + ' (' + count + ')',
                reason: gedcomText('outcomes.lookupReason'),
                tags: []
            });
        }
    }

    if (report.overBackupRecordLimit)
    {
        pushOutcome({
            id: 'backup-records',
            severity: 'warning',
            title: gedcomText('outcomes.backupRecords'),
            reason: '',
            tags: []
        });
    }
    if (report.overBackupValueLimit && !report.overBackupManifestLimit)
    {
        pushOutcome({
            id: 'backup-values',
            severity: 'warning',
            title: gedcomText('outcomes.backupValues'),
            reason: '',
            tags: []
        });
    }
    if (report.overBackupManifestLimit)
    {
        pushOutcome({
            id: 'backup-manifest',
            severity: 'warning',
            title: gedcomText('outcomes.backupManifest'),
            reason: '',
            tags: []
        });
    }
    return outcomes;
}

function gedcomHasAttachmentWarnings(report)
{
    return (report?.attachments || []).some(item =>
        !['Imported', 'Consolidated portrait crop', 'Imported fallback portrait'].includes(item.status));
}

function gedcomImportCleanNotice(report)
{
    return !buildGedcomImportOutcomes(report, { phase: 'final' }).length && !gedcomHasAttachmentWarnings(report)
        ? gedcomText('outcomes.clean')
        : '';
}

// Attachment statuses are canonical English values used by the import logic; they
// display through projects:gedcom.attachments.statuses.*.
const GEDCOM_ATTACHMENT_STATUS_KEYS = Object.freeze({
    'Ready to import': 'readyToImport',
    'Imported': 'imported',
    'Imported with some links skipped': 'importedPartially',
    'Imported fallback portrait': 'fallbackPortrait',
    'Consolidated portrait crop': 'consolidatedPortrait',
    'No supported record to link': 'noSupportedRecord',
    'Linked photo could not be downloaded': 'downloadFailed',
    'Unsafe file path': 'unsafePath',
    'File not found': 'notFound',
    'File not selected': 'notSelected',
    'More than one file matches': 'ambiguous',
    'Unsupported file type': 'unsupportedType',
    'File could not be read': 'unreadable',
    [GEDCOM_ATTACHMENT_FILE_LIMIT]: 'fileLimit',
    [GEDCOM_ATTACHMENT_COUNT_LIMIT]: 'countLimit',
    [GEDCOM_ATTACHMENT_TOTAL_LIMIT]: 'totalLimit'
});

function gedcomAttachmentStatusText(status)
{
    const key = GEDCOM_ATTACHMENT_STATUS_KEYS[status];
    return key ? gedcomText(`attachments.statuses.${key}`) : String(status || '');
}

function gedcomImportWarnings(report, { phase = 'final', hasOnlineProgress = false } = {})
{
    const outcomes = buildGedcomImportOutcomes(report, { phase, hasOnlineProgress });
    if (!outcomes.length) return '';

    return '<div class="gedcom-outcome-list">' + outcomes.map(outcome =>
    {
        const tagItems = (outcome.tags || []).slice(0, 25).map(item =>
            '<li><strong>' + escapeHtml(item.tag) + '</strong> × ' + item.count
            + (item.lines?.length ? ' <small>(' + escapeHtml(gedcomText('outcomes.lines', { lines: item.lines.join(', ') })) + ')</small>' : '')
            + (item.samples?.length ? ' — ' + item.samples.map(sample =>
                '<code class="gedcom-outcome-sample"><bdi data-user-content>' + escapeHtml(sample) + '</bdi></code>').join(', ') : '')
            + '</li>').join('');
        const details = tagItems ? '<details class="gedcom-outcome-details"><summary>' + escapeHtml(gedcomText('outcomes.technicalDetails')) + '</summary><ul>'
            + tagItems + '</ul>' + ((outcome.tags?.length || 0) > 25 ? '<p>' + escapeHtml(gedcomText('outcomes.firstTagTypes')) + '</p>' : '') + '</details>' : '';
        return '<div class="gedcom-outcome-item" data-severity="' + escapeHtml(outcome.severity) + '">'
            + '<div class="gedcom-outcome-head"><strong>' + escapeHtml(outcome.title) + '</strong></div>'
            + (outcome.reason ? '<p class="gedcom-outcome-reason">' + escapeHtml(outcome.reason) + '</p>' : '')
            + (outcome.action ? '<p class="gedcom-outcome-action">' + escapeHtml(outcome.action) + '</p>' : '')
            + details + '</div>';
    }).join('') + '</div>';
}

function gedcomAttachmentSummary(report, committed = false, { hideSummaryLine = false } = {})
{
    const { attachments: entries, attachmentCount, distinctFilesFound } = report;
    if (!entries.length) return '';
    const found = entries.filter(item => item.found || item.status === 'Consolidated portrait crop').length;
    const incomplete = entries.filter(item => !['Imported', 'Consolidated portrait crop', 'Imported fallback portrait'].includes(item.status));
    const progress = gedcomText(found === distinctFilesFound ? 'attachments.filesFound' : 'attachments.referencesMatched',
        { found, total: entries.length });
    const consolidated = entries.filter(item => item.status === 'Consolidated portrait crop').length;
    const summaryParts = [progress];
    if (attachmentCount > 0) summaryParts.push(gedcomText(committed ? 'attachments.imported' : 'attachments.readyToImport', { count: attachmentCount }));
    if (consolidated > 0) summaryParts.push(gedcomText('attachments.portraitsMatched', { count: consolidated }));
    const summaryLine = hideSummaryLine
        ? ''
        : '<p>' + escapeHtml(summaryParts.join(' · ')) + '</p>';
    return summaryLine
        + (incomplete.length ? '<details class="gedcom-attachment-warnings"><summary>'
            + escapeHtml(gedcomText('attachments.needAttention', { count: incomplete.length })) + '</summary><ul>'
            + incomplete.map(item => '<li><bdi data-user-content>' + escapeHtml(item.name) + '</bdi> · '
                + (item.extension ? escapeHtml(item.extension.toUpperCase()) + ' · ' : '')
                + escapeHtml(gedcomAttachmentStatusText(item.status)) + '</li>').join('') + '</ul></details>' : '');
}

function gedcomImportErrorDetail(failure)
{
    // The engine throws RangeError when text or lists exceed what it can hold.
    if (failure instanceof RangeError) return gedcomText('errors.tooLargeForDevice');
    if (failure?.name === 'NotReadableError') return gedcomText('errors.unreadable');
    if (!(failure instanceof GedcomImportError)) return gedcomText('errors.failed');
    const message = failure.localizationKey
        ? i18nT(failure.localizationKey, { ...failure.localizationOptions, defaultValue: failure.message })
        : failure.message;
    return failure.line ? gedcomText('errors.atLine', { message, line: failure.line }) : message;
}
