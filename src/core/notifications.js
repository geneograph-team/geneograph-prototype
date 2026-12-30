// The bell in the top bar: what still needs the user and is easy to miss. A line goes by itself once it is solved or
// seen, so nothing is marked as read. This demo tells about problems that were found in the open project.

// The problems of each project that the Review center has shown in this session.
const seenProblemIds = new Map();
// How many the bell has shown. The dot tells about more than that.
const notifiedProblemCounts = new Map();

function openProblemIds(projectId)
{
    const snapshot = projectId ? getProjectInsightsSnapshot(projectId, { scheduleIfMissing: false }) : null;
    return snapshot?.hasCompletedScan ? snapshot.activeFindings.map(({ id }) => id) : [];
}

function newProblemCount()
{
    const projectId = state.projectOpen ? currentProjectId() : '';
    const seen = seenProblemIds.get(projectId);
    return openProblemIds(projectId).filter(id => !seen?.has(id)).length;
}

// The Review center shows all problems of the project, so none of them is new any more.
function seeProblems(projectId)
{
    const seen = seenProblemIds.get(projectId) || new Set();
    for (const id of openProblemIds(projectId)) seen.add(id);
    seenProblemIds.set(projectId, seen);
    refreshNotifications();
}

function renderNotificationsPopover()
{
    return `${renderTopbarPopoverHeader(i18nT('common:notificationsPopover.heading'), [])}<div class="topbar-popover-list" data-notifications></div>`;
}

function bindNotificationsPopover(popover)
{
    popover.querySelector('[data-notifications]').addEventListener('click', event =>
    {
        if (!event.target.closest('[data-new-problems]')) return;
        closeTopbarPopover();
        openPeopleReviewCenter({ projectId: currentProjectId() });
    });
    refreshNotifications();
}

// Brings the open list and the dot up to date. On a narrow screen the dot is on the menu button.
function refreshNotifications()
{
    const projectId = currentProjectId();
    const count = newProblemCount();
    // What got less can grow again.
    if (notifiedProblemCounts.get(projectId) > count) notifiedProblemCounts.set(projectId, count);
    const list = document.querySelector('#topbarPopover [data-notifications]');
    if (list)
    {
        notifiedProblemCounts.set(projectId, count);
        // An unchanged list keeps the focus.
        if (list.dataset.notifications !== String(count))
        {
            list.dataset.notifications = String(count);
            list.innerHTML = count
                ? renderTopbarPopoverRow({
                    iconSvg: icon.search,
                    tone: 'warning',
                    title: i18nT('common:notificationsPopover.problems.title', { count }),
                    description: i18nT('common:notificationsPopover.problems.about'),
                    attributes: 'data-new-problems'
                })
                : `<p class="topbar-popover-empty">${escapeHtml(i18nT('common:notificationsPopover.none'))}</p>`;
        }
    }
    const hasNew = count > (notifiedProblemCounts.get(projectId) || 0);
    for (const button of topbar.querySelectorAll('[data-topbar-notifications], [data-mobile-menu]'))
    {
        button.querySelector('.topbar-dot')?.remove();
        if (hasNew) button.insertAdjacentHTML('beforeend', '<span class="topbar-dot" aria-hidden="true"></span>');
    }
    topbar.querySelector('[data-topbar-notifications]')?.setAttribute('aria-label', i18nT(hasNew ? 'common:notificationsPopover.new' : 'common:topbar.notifications'));
}
