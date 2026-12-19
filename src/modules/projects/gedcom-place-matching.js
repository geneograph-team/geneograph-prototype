// GEDCOM import: session-local automatic place matching jobs and status.

async function matchGedcomPlaceCoordinates(draft, { signal, onProgress = () => {},
    onMatch = () => {}, onHalt = () => {}, shouldLookup = () => true, concurrency = 1,
    plan = gedcomPlaceLookupPlan(draft),
    lookup = (query, abortSignal, language) => geneographGeocoder.searchImport(query, abortSignal, language) } = {})
{
    const selected = plan.candidates.slice(0, GEDCOM_PLACE_LOOKUP_LIMIT);
    const stats = { existing: plan.existing, ineligible: plan.ineligible, eligible: plan.candidates.length,
        assigned: 0, uncertain: 0, unavailable: 0, budget: 0, stopped: 0, quota: 0, checked: 0, lookups: 0 };
    const coordinates = new Map();
    const diagnostics = [...plan.diagnostics];
    const record = (item, reason, result = null, detail = null) => diagnostics.push({ id: item.id, query: item.query,
        country: item.country, admin: item.admin, types: item.types, reason,
        provider: result?.provider || null, status: result?.status || null,
        candidateCount: result?.candidates?.length ?? 0, truncated: Boolean(result?.truncated), detail });
    for (const item of plan.candidates.slice(GEDCOM_PLACE_LOOKUP_LIMIT)) record(item, 'budget');
    stats.budget = plan.candidates.length - selected.length;
    const cache = new Map();
    let halt = '', next = 0;
    onProgress(0, selected.length);
    const worker = async () =>
    {
        while (next < selected.length)
        {
            const item = selected[next++];
            if (!halt && signal?.aborted) halt = 'stopped';
            if (halt) { stats[halt]++; record(item, halt); continue; }
            if (!shouldLookup(item)) { stats.uncertain++; record(item, 'stale-place'); continue; }
            if (signal?.aborted) { halt = 'stopped'; stats.stopped++; record(item, halt); continue; }
            const key = JSON.stringify([item.query, item.language]);
            if (!cache.has(key))
            {
                stats.lookups++;
                cache.set(key, Promise.resolve().then(() => lookup(item.query, signal, item.language))
                    .catch(() => ({ status: signal?.aborted ? 'stopped' : 'unavailable', candidates: [] })));
            }
            const result = await cache.get(key);
            if (!halt && result.status === 'quota') { halt = 'quota'; onHalt(halt); }
            if (!halt && (signal?.aborted || result.status === 'stopped')) halt = 'stopped';
            if (halt) { stats[halt]++; record(item, halt, result); continue; }
            stats.checked++;
            if (result.status === 'unavailable') { stats.unavailable++; record(item, 'unavailable', result); }
            else
            {
                const { point, reason, identity, detail } = gedcomEvaluatePlaceMatch(item, result);
                record(item, reason, result, detail);
                if (point)
                {
                    coordinates.set(item.id, point);
                    stats.assigned++;
                    onMatch(item, point, identity);
                }
                else stats.uncertain++;
            }
            onProgress(stats.checked, selected.length);
        }
    };
    await Promise.all(Array.from({ length: Math.min(2, Math.max(1, concurrency), selected.length) }, worker));
    return { stats, coordinates, diagnostics };
}

// Session-local jobs never own the import transaction or an active view.
const gedcomPlaceMatchingJobs = new Map();
const gedcomPlaceLookupQueue = [];
let gedcomPlaceLookupsRunning = 0;

function pumpGedcomPlaceLookups()
{
    while (gedcomPlaceLookupsRunning < 2 && gedcomPlaceLookupQueue.length)
    {
        const entry = gedcomPlaceLookupQueue.shift();
        if (entry.signal.aborted) { entry.cancel(); continue; }
        entry.signal.removeEventListener('abort', entry.cancel);
        gedcomPlaceLookupsRunning++;
        Promise.resolve().then(() => entry.signal.aborted ? { status: 'stopped', candidates: [] }
            : entry.lookup(entry.query, entry.signal, entry.language))
            .then(entry.resolve, entry.reject).finally(() =>
            {
                gedcomPlaceLookupsRunning--;
                pumpGedcomPlaceLookups();
            });
    }
}

function queueGedcomPlaceLookup(query, signal, language, lookup)
{
    return new Promise((resolve, reject) =>
    {
        const entry = { query, signal, language, lookup, resolve, reject, cancel: () =>
        {
            const index = gedcomPlaceLookupQueue.indexOf(entry);
            if (index >= 0) gedcomPlaceLookupQueue.splice(index, 1);
            signal.removeEventListener('abort', entry.cancel);
            resolve({ status: 'stopped', candidates: [] });
        } };
        if (signal.aborted) { entry.cancel(); return; }
        gedcomPlaceLookupQueue.push(entry);
        signal.addEventListener('abort', entry.cancel, { once: true });
        pumpGedcomPlaceLookups();
    });
}

function gedcomMatchingInput(place)
{
    return JSON.stringify([place.name, place.alternativeNames, place.coordinates, place.approximateRadiusMeters, place.updatedAt]);
}

function gedcomMatchingJobCurrent(job)
{
    return gedcomPlaceMatchingJobs.get(job.project.id) === job
        && sampleData.projects.some(project => project === job.project)
        && gedcomImportReports.get(job.project.id) === job.report;
}

// A finished job whose verified merges were blocked by an open editor keeps them here and
// retries for a few minutes, instead of dropping them (#1042).
const gedcomPendingReconciles = new Map();
const GEDCOM_RECONCILE_RETRY_MS = 2000;
const GEDCOM_RECONCILE_RETRY_LIMIT = 90;

function gedcomMatchingReconcileCurrent(job)
{
    const projectId = job.project.id;
    return (gedcomPlaceMatchingJobs.get(projectId) === job
            || (!gedcomPlaceMatchingJobs.has(projectId) && gedcomPendingReconciles.get(projectId) === job))
        && sampleData.projects.some(project => project === job.project)
        && gedcomImportReports.get(projectId) === job.report;
}

function scheduleGedcomPendingReconcile(job, attempt = 0)
{
    const projectId = job.project.id;
    if (attempt >= GEDCOM_RECONCILE_RETRY_LIMIT)
    {
        if (gedcomPendingReconciles.get(projectId) === job) gedcomPendingReconciles.delete(projectId);
        return;
    }
    gedcomPendingReconciles.set(projectId, job);
    setTimeout(() =>
    {
        if (gedcomPendingReconciles.get(projectId) !== job) return;
        if (!gedcomMatchingReconcileCurrent(job))
        {
            gedcomPendingReconciles.delete(projectId);
            return;
        }
        if (!gedcomMatchingCanReconcile(job)) return scheduleGedcomPendingReconcile(job, attempt + 1);
        const mergedIds = reconcileGedcomMatchingPlaces(job);
        gedcomPendingReconciles.delete(projectId);
        if (!mergedIds.length) return;
        if (job.report.placeMatching) job.report.placeMatching.merged = job.mergedCount || 0;
        updateGedcomMatchingStatus(projectId);
        if (typeof schedulePlacesMatchingRefresh === 'function') schedulePlacesMatchingRefresh(projectId, mergedIds);
    }, GEDCOM_RECONCILE_RETRY_MS);
}

function gedcomMatchingPlaceCurrent(job, item)
{
    const snapshot = job.snapshots.get(item.id);
    if (!snapshot || job.invalidated.has(item.id) || !gedcomMatchingJobCurrent(job)) return null;
    const place = sampleData.places.find(record => record.id === item.id && record.projectId === job.project.id);
    return place === snapshot.place && place.coordinates === null
        && gedcomMatchingInput(place) === snapshot.input ? place : null;
}

function invalidateGedcomPlaceMatch(place)
{
    const job = place && gedcomPlaceMatchingJobs.get(place.projectId);
    if (job)
    {
        job.invalidated.add(place.id);
        job.verified?.delete(place.id);
    }
    const report = place && gedcomImportReports.get(place.projectId);
    report?.matchingVerified?.delete(place.id);
    const diagnostic = report?.matchingDiagnostics?.find(item => item.id === place.id);
    if (diagnostic) diagnostic.reason = 'stale-place';
}

function cancelGedcomPlaceMatching(projectId, { discard = false } = {})
{
    if (discard) gedcomPendingReconciles.delete(projectId);
    const job = gedcomPlaceMatchingJobs.get(projectId);
    if (!job) return;
    job.controller.abort();
    if (discard)
    {
        clearTimeout(job.timer);
        job.pending.clear();
        gedcomPlaceMatchingJobs.delete(projectId);
        if (gedcomImportReports.get(projectId) === job.report) gedcomImportReports.delete(projectId);
    }
}

function pruneGedcomPlaceMatchingJobs()
{
    for (const [projectId, job] of gedcomPlaceMatchingJobs)
        if (!gedcomMatchingJobCurrent(job)) cancelGedcomPlaceMatching(projectId, { discard: true });
}

function gedcomMatchingCanApply(job)
{
    // Do not change live records beneath an open editor/merge preview.
    // The import success report is read-only and never holds up enrichment.
    if (typeof document === 'undefined' || typeof modalBackdrop === 'undefined') return true;
    if (state.currentProjectId !== job.project.id) return true;
    return !(modalBackdrop.classList.contains('open') && !modalBackdrop.querySelector('#gedcomResultTitle'))
        && !(typeof placesMapRuntime !== 'undefined' && placesMapRuntime.mode !== 'browse');
}

function applyGedcomMatchingPoint(job, item, point)
{
    const place = gedcomMatchingPlaceCurrent(job, item);
    if (!place || typeof point?.lat !== 'number' || typeof point?.lng !== 'number'
        || !validLatitude(point.lat) || !validLongitude(point.lng)
        || placeHasRadiusValue(place)) return false;
    // The original record passed full detached validation. The only new
    // canonical fields are a validated exact point and ISO timestamp.
    place.coordinates = { lat: point.lat, lng: point.lng };
    place.updatedAt = new Date().toISOString();
    return true;
}

function scheduleGedcomMatchingFlush(job)
{
    if (job.timer != null) return;
    job.timer = setTimeout(() =>
    {
        job.timer = null;
        flushGedcomMatchingJob(job);
    }, 180);
}

function gedcomVerifiedMergePair(left, right, first, second)
{
    if (!left || !right || left === right || left.projectId !== right.projectId
        || !first || !second || !first.identity?.country || first.identity.country !== second.identity?.country
        || !first.identity.ids.some(id => second.identity.ids.includes(id))
        || JSON.stringify(left.coordinates) !== JSON.stringify(right.coordinates)
        || !placeHasCoordinates(left) || !placeHasCoordinates(right)
        || placeHasRadiusValue(left) || placeHasRadiusValue(right)
        || JSON.stringify(left) !== first.saved || JSON.stringify(right) !== second.saved) return false;
    const a = gedcomLookupContext(left), b = gedcomLookupContext(right);
    if (a.reason || b.reason || (a.country && b.country && a.country !== b.country)
        || (a.admin.length && b.admin.length && !a.admin.every(x => b.admin.some(y => gedcomAdminEquivalent(x, y)))
            && !b.admin.every(x => a.admin.some(y => gedcomAdminEquivalent(x, y))))) return false;
    if (a.types.length && b.types.length && !a.types.some(type => b.types.includes(type))) return false;
    if (placeMergeConflictingFields(left, right).length) return false;
    return !(sampleData.placeIssues || []).some(issue => issue.projectId === left.projectId
        && issue.status === 'dismissed' && [left.id, right.id].some(id => issue.placeId === id || issue.otherPlaceId === id));
}

function gedcomMatchingCanReconcile(job)
{
    if (!gedcomMatchingCanApply(job)) return false;
    if (typeof document === 'undefined' || state.currentProjectId !== job.project.id) return true;
    // Avoid retargeting live references under an inline draft or an active
    // board canvas. Keep verified candidates available for ordinary review
    // instead of holding the lookup status open indefinitely.
    if (state.activeModule === 'Geneograph') return false;
    const active = document.activeElement;
    return !active?.matches?.('input, textarea, select, [contenteditable="true"]')
        && !document.querySelector?.('.is-editing-reason, .menu-popover, .shared-filter-modal');
}

function reconcileGedcomMatchingPlaces(job)
{
    if (!job.verified?.size || typeof mergeSavedPlaces !== 'function'
        || typeof matchDuplicatePlaces !== 'function' || !gedcomMatchingReconcileCurrent(job)
        || !gedcomMatchingCanReconcile(job)) return [];
    const changed = [];
    const entries = [...job.verified].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
    for (let i = 0; i < entries.length; i++)
        for (let j = i + 1; j < entries.length; j++)
        {
            const [a, first] = entries[i], [b, second] = entries[j];
            if (job.invalidated.has(a) || job.invalidated.has(b)
                || (!job.newlyVerified.has(a) && !job.newlyVerified.has(b))) continue;
            const left = getPlace(a), right = getPlace(b);
            if (!gedcomVerifiedMergePair(left, right, first, second) || !matchDuplicatePlaces(left, right)) continue;
            const specificity = place => {
                const context = gedcomLookupContext(place);
                return context.admin.length * 2 + Number(Boolean(context.country));
            };
            const [keep, removed] = specificity(right) > specificity(left) ? [right, left] : [left, right];
            if (mergeSavedPlaces(keep.id, removed.id, { locationChoice: 'keep',
                projectId: job.project.id, preserveSelection: true }))
            {
                changed.push(keep.id, removed.id);
                // The canonical merge invalidates both old snapshots. The
                // unchanged survivor can take part in another verified merge
                // only with a fresh snapshot and shared identity evidence.
                const survivor = keep === left ? first : second;
                survivor.identity = { ...survivor.identity,
                    ids: [...new Set([...first.identity.ids, ...second.identity.ids])],
                    names: [...new Set([...first.identity.names, ...second.identity.names])] };
                survivor.saved = JSON.stringify(keep);
                job.verified.set(keep.id, survivor);
                job.newlyVerified.add(keep.id);
                job.invalidated.delete(keep.id);
                job.invalidated.add(removed.id);
                job.mergedCount = (job.mergedCount || 0) + 1;
            }
        }
    return changed;
}

function flushGedcomMatchingJob(job)
{
    if (!gedcomMatchingJobCurrent(job))
    {
        job.controller.abort();
        if (gedcomPlaceMatchingJobs.get(job.project.id) === job) gedcomPlaceMatchingJobs.delete(job.project.id);
        return;
    }
    if (job.pending.size && !gedcomMatchingCanApply(job))
    {
        scheduleGedcomMatchingFlush(job);
        return;
    }
    const changed = [];
    const previousPairs = job.pending.size && typeof getPlaceDuplicatePairs === 'function'
        && state.activeModule === 'Places' && state.currentProjectId === job.project.id
        ? getPlaceDuplicatePairs(job.project.id) : null;
    for (const [id, { item, point, identity }] of job.pending)
    {
        if (applyGedcomMatchingPoint(job, item, point))
        {
            changed.push(id);
            if (identity?.ids?.length)
            {
                job.verified.set(id, { identity, saved: JSON.stringify(job.snapshots.get(id).place) });
                job.newlyVerified.add(id);
            }
        }
        else job.rejected.add(id);
    }
    job.pending.clear();
    if (changed.length)
    {
        job.appliedCount += changed.length;
        touchProjectModified(job.project, ['projects', 'places']);
        if (previousPairs && typeof refreshPlaceDuplicatePairsAfterMatching === 'function')
            refreshPlaceDuplicatePairsAfterMatching(job.project.id, previousPairs, changed);
        if (typeof schedulePlacesMatchingRefresh === 'function') schedulePlacesMatchingRefresh(job.project.id, changed);
    }
    if (!job.result) return;
    const reconcileBlocked = !gedcomMatchingCanReconcile(job);
    const mergedIds = reconcileGedcomMatchingPlaces(job);
    // Preserve session-only evidence for a later explicit retry of a second
    // name. Never re-use edited/deleted records or an old project incarnation.
    job.report.matchingVerified = new Map([...job.verified].filter(([id, entry]) =>
    {
        const place = getPlace(id);
        return !job.invalidated.has(id) && place?.projectId === job.project.id
            && JSON.stringify(place) === entry.saved;
    }));
    clearTimeout(job.timer);
    job.timer = null;
    const { stats, diagnostics } = job.result;
    stats.assigned -= job.rejected.size;
    stats.uncertain += job.rejected.size;
    for (const diagnostic of diagnostics)
        if (diagnostic.reason === 'assigned' && (job.rejected.has(diagnostic.id) || job.invalidated.has(diagnostic.id)))
            diagnostic.reason = 'stale-place';
    stats.merged = job.mergedCount || 0;
    job.report.placeMatching = stats;
    const retried = new Set(diagnostics.map(item => item.id));
    job.report.matchingDiagnostics = job.retry
        ? [...(job.report.matchingDiagnostics || []).filter(item => !retried.has(item.id)), ...diagnostics] : diagnostics;
    job.report.matchingState = stats.quota ? 'quota' : stats.unavailable ? 'unavailable'
        : job.controller.signal.aborted ? 'stopped' : 'completed';
    gedcomPlaceMatchingJobs.delete(job.project.id);
    if (reconcileBlocked && job.newlyVerified.size && job.verified.size > 1) scheduleGedcomPendingReconcile(job);
    updateGedcomMatchingStatus(job.project.id);
    if (typeof schedulePlacesMatchingRefresh === 'function')
        schedulePlacesMatchingRefresh(job.project.id, [...diagnostics.map(item => item.id), ...mergedIds]);
}

function startGedcomPlaceMatchingJob(draft, report, {
    lookup = (query, signal, language) => geneographGeocoder.searchImport(query, signal, language), retry = false
} = {})
{
    const projectId = draft.project.id;
    if (gedcomPlaceMatchingJobs.has(projectId) || (!retry && report.matchingState)
        || gedcomImportReports.get(projectId) !== report
        || !sampleData.projects.includes(draft.project)) return null;
    const plan = gedcomPlaceLookupPlan(draft);
    if (!plan.candidates.length)
    {
        if (!retry) report.matchingDiagnostics = plan.diagnostics;
        return null;
    }
    const places = new Map(draft.records.places.map(place => [place.id, place]));
    const snapshots = new Map(plan.candidates.slice(0, GEDCOM_PLACE_LOOKUP_LIMIT).map(item =>
    {
        const place = places.get(item.id);
        return [item.id, { place, input: gedcomMatchingInput(place) }];
    }));
    const job = { project: draft.project, report, snapshots, invalidated: new Set(), rejected: new Set(),
        controller: new AbortController(), pending: new Map(), timer: null, result: null, appliedCount: 0,
        verified: retry ? new Map(report.matchingVerified || []) : new Map(), newlyVerified: new Set(), retry };
    gedcomPlaceMatchingJobs.set(projectId, job);
    report.matchingState = 'running';
    updateGedcomMatchingStatus(projectId);
    // Yield after the successful synchronous commit and result dialog.
    job.done = new Promise(resolve => setTimeout(resolve, 0)).then(async () =>
    {
        if (!gedcomMatchingJobCurrent(job)) return;
        job.result = await matchGedcomPlaceCoordinates(null, {
            plan, signal: job.controller.signal, concurrency: 2,
            shouldLookup: item =>
            {
                if (!gedcomMatchingJobCurrent(job)) job.controller.abort();
                return Boolean(gedcomMatchingPlaceCurrent(job, item));
            },
            lookup: (query, signal, language) => queueGedcomPlaceLookup(query, signal, language, lookup),
            onHalt: () => job.controller.abort(),
            onMatch: (item, point, identity) =>
            {
                if (!gedcomMatchingJobCurrent(job)) return;
                job.pending.set(item.id, { item, point, identity });
                scheduleGedcomMatchingFlush(job);
            }
        });
        flushGedcomMatchingJob(job);
    }).catch(() =>
    {
        if (!gedcomMatchingJobCurrent(job)) return;
        // Provider failure cannot roll back the imported project.
        job.controller.abort();
        job.result = { stats: { assigned: job.appliedCount + job.pending.size + job.rejected.size,
            uncertain: 0, unavailable: 1, quota: 0, lookups: 0 }, diagnostics: [] };
        flushGedcomMatchingJob(job);
    });
    return job;
}

function gedcomMatchingDiagnosticDetail(diagnostic)
{
    const detail = diagnostic?.detail;
    if (!detail) return '';
    const parts = [detail.name];
    const score = value => Number.isFinite(value) ? Math.round(value * 100) + '%' : '';
    if (score(detail.cityConfidence)) parts.push(gedcomText('matching.settlementConfidence', { value: score(detail.cityConfidence) }));
    if (score(detail.confidence)) parts.push(gedcomText('matching.addressConfidence', { value: score(detail.confidence) }));
    return parts.filter(Boolean).join(' · ');
}

function gedcomProvisionalMatchDiagnostic(place)
{
    if (!place || !placeHasCoordinates(place)) return null;
    const diagnostic = gedcomImportReports.get(place.projectId)?.matchingDiagnostics?.find(item => item.id === place.id);
    return diagnostic?.reason === 'assigned' && diagnostic.detail?.selection === 'provisional'
        ? diagnostic : null;
}

function gedcomPlaceReviewDiagnostic(place)
{
    if (!place || placeHasCoordinates(place)) return null;
    const report = gedcomImportReports.get(place.projectId);
    const job = gedcomPlaceMatchingJobs.get(place.projectId);
    const diagnostic = report?.matchingDiagnostics?.find(item => item.id === place.id);
    if (job?.snapshots.has(place.id) && !job.invalidated.has(place.id))
        return { label: gedcomText('matching.reasons.inProgress'), retry: false };
    if (!diagnostic || ['assigned','existing-coordinates','stale-place'].includes(diagnostic.reason)) return null;
    const reason = diagnostic.reason;
    const label = gedcomText(`matching.reasons.${({
        'empty': 'empty',
        'no-exact-name': 'noExactName',
        'competing-matches': 'competingMatches',
        'conflicting-or-missing-admin': 'adminUnverified',
        'conflicting-country': 'countryMismatch',
        'quota': 'quota',
        'budget': 'budget',
        'unavailable': 'unavailable',
        'stopped': 'stopped',
        'missing-country-evidence': 'missingCountry',
        'incompatible-settlement-type': 'settlementType',
        'missing-type-or-coordinate-evidence': 'invalidEvidence',
        'historical-context': 'historicalContext',
        'source-coordinate-review': 'sourceCoordinates'
    })[reason] || 'insufficientEvidence'}`);
    const retry = !job && !placeHasRadiusValue(place) && reason !== 'source-coordinate-review'
        && place.coordinates === null && !gedcomLookupContext(place).reason;
    return { label, retry, detail: gedcomMatchingDiagnosticDetail(diagnostic) };
}

function retryGedcomPlaceMatching(placeId)
{
    const place = getPlace(placeId);
    if (!place || place.projectId !== currentProjectId() || !gedcomPlaceReviewDiagnostic(place)?.retry
        || (typeof isPlaceReviewIssueDismissed === 'function'
            && isPlaceReviewIssueDismissed(placeId, 'missing_coordinates', place.projectId))) return false;
    const project = sampleData.projects.find(item => item.id === place.projectId);
    const report = gedcomImportReports.get(place.projectId);
    if (!project || !report) return false;
    const job = startGedcomPlaceMatchingJob({ project, records: { places: [place] } }, report, { retry: true });
    if (!job) return false;
    if (typeof sidebar !== 'undefined' && state.activeModule === 'Places')
    {
        const nav = sidebar.querySelector('.places-sidebar');
        if (nav && !nav.querySelector('[data-gedcom-matching-status]'))
        {
            nav.querySelector('.places-sidebar-section')?.insertAdjacentHTML('afterend',
                renderGedcomMatchingStatus(place.projectId, { placement: 'places' }));
            bindGedcomMatchingStatus(nav);
        }
    }
    if (typeof schedulePlacesMatchingRefresh === 'function') schedulePlacesMatchingRefresh(place.projectId, [place.id]);
    return true;
}

function gedcomMatchingStatusText(report)
{
    const matchingState = report?.matchingState;
    return ['running', 'completed', 'stopped', 'quota', 'unavailable'].includes(matchingState)
        ? gedcomText(`matching.status.${matchingState}`) : '';
}

function renderGedcomMatchingStatus(projectId, { placement = 'result' } = {})
{
    const report = gedcomImportReports.get(projectId);
    const inPlaces = placement === 'places';
    const text = gedcomMatchingStatusText(report);
    if (!text || (inPlaces && report.matchingState !== 'running')) return '';
    return '<div class="gedcom-matching-panel' + (inPlaces ? ' gedcom-matching-panel-sidebar' : '')
        + '" data-gedcom-matching-status="' + escapeHtml(projectId)
        + '" data-matching-placement="' + (inPlaces ? 'places' : 'result')
        + '" data-matching-state="' + escapeHtml(report.matchingState) + '">'
        + '<div class="gedcom-matching-indicator" aria-hidden="true">'
        + '<span class="gedcom-matching-spinner"></span>'
        + '<span class="gedcom-matching-complete">' + icon.check + '</span>'
        + '<span class="gedcom-matching-idle">' + icon.info + '</span></div>'
        + '<div class="gedcom-matching-copy"><p role="status" tabindex="-1">' + escapeHtml(text) + '</p>'
        + (inPlaces ? '<p class="gedcom-matching-description">' + escapeHtml(gedcomText('matching.placesDescription')) + '</p>' : '')
        + geneographGeocoder.attributionHtml() + '</div>'
        + (report.matchingState === 'running' ? '<button class="button ghost gedcom-matching-stop" type="button" data-gedcom-stop-matching>'
            + escapeHtml(gedcomText('matching.stop')) + '</button>' : '') + '</div>';
}

function bindGedcomMatchingStatus(root)
{
    root.querySelectorAll('[data-gedcom-stop-matching]').forEach(button =>
    {
        if (button.dataset.gedcomBound) return;
        button.dataset.gedcomBound = 'true';
        button.addEventListener('click', () =>
        {
            const panel = button.closest('[data-gedcom-matching-status]');
            // Keep keyboard focus within the result when the stop control
            // becomes disabled and subsequently disappears.
            if (typeof document !== 'undefined' && document.activeElement === button)
                panel.querySelector('[role="status"]')?.focus();
            cancelGedcomPlaceMatching(panel.dataset.gedcomMatchingStatus);
            button.disabled = true;
        });
    });
}

function updateGedcomMatchingStatus(projectId)
{
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    const report = gedcomImportReports.get(projectId);
    for (const root of document.querySelectorAll('[data-gedcom-matching-status]'))
    {
        if (root.dataset.gedcomMatchingStatus !== projectId) continue;
        if (root.dataset.matchingPlacement === 'places' && report?.matchingState !== 'running')
        {
            // Remove the transient panel rather than leaving a disabled
            // Stop action or a stale completion message in navigation.
            if (root.contains(document.activeElement))
            {
                const nav = root.closest('.places-sidebar');
                (nav?.querySelector('[data-places-view].active') || nav?.querySelector('[data-places-view="all"]'))?.focus();
            }
            root.remove();
            continue;
        }
        const text = gedcomMatchingStatusText(report);
        if (root.dataset.matchingPlacement === 'result' && report && report.matchingState !== 'running'
            && root.dataset.matchingState !== report.matchingState)
        {
            const body = root.closest('.gedcom-result-body');
            if (body) refreshGedcomResultWarnings(body, report);
        }
        root.dataset.matchingState = report?.matchingState || '';
        const status = root.querySelector('[role="status"]');
        if (status && status.textContent !== text) status.textContent = text;
        const stop = root.querySelector('[data-gedcom-stop-matching]');
        if (stop && report?.matchingState !== 'running')
        {
            if (document.activeElement === stop) status?.focus();
            stop.disabled = true;
            stop.hidden = true;
        }
    }
}
