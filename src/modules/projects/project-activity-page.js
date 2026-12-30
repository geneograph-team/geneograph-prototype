// What was changed in the open project: the Activity page and Recent activity on the overview.
// Similar changes of one day are one row (shared/project-activity.js).

const ACTIVITY_SHORT_ROWS = 4;

// `selected` is the row with the details. The details only cover the list on small screens.
const projectActivity = { projectId: '', selected: '', isDetailsOpen: false };

// Opens the page, on the details of a row when it has one.
function openProjectActivity(selected = '')
{
    const projectId = currentProjectId();
    Object.assign(projectActivity, { projectId, selected, isDetailsOpen: Boolean(selected) });
    state.openSide = 'activity';
    persistProjectContinuation({ projectId, module: 'Projects', openedAt: new Date().toISOString() });
    renderOpenProject();
}

/* -------------------------------------------------------------- the words */

const activityTime = value => new Intl.DateTimeFormat(i18nLocale(), { timeStyle: 'short' }).format(new Date(value));

function activityDay(value, isShort = false)
{
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const daysAgo = [today, yesterday].findIndex(day => day.toDateString() === new Date(value).toDateString());
    if (daysAgo < 0) return formatCalendarDate(value, { hasShortMonth: isShort });
    const text = new Intl.RelativeTimeFormat(i18nLocale(), { numeric: 'auto' }).format(-daysAgo, 'day');
    return text.charAt(0).toLocaleUpperCase(i18nLocale()) + text.slice(1);
}

// The rows of one group are of one day.
function activityWhen(items)
{
    const times = items.map(({ time }) => time);
    const [from, at] = [Math.min(...times), Math.max(...times)];
    return `${activityDay(at)}, ${new Intl.DateTimeFormat(i18nLocale(), { timeStyle: 'short' }).formatRange(from, at)}`;
}

const renderActivityIcon = ({ tone, iconSvg }) => `<span class="project-activity-icon ${escapeHtml(tone)}" aria-hidden="true">${iconSvg}</span>`;

const renderActivityEmpty = () => `<div class="project-activity-empty"><strong>${escapeHtml(projectsText('activity.empty'))}</strong><span>${escapeHtml(projectsText('activity.emptyHint'))}</span></div>`;

/* --------------------------------------------------------------- the page */

function renderProjectActivityPage()
{
    const projectId = currentProjectId();
    if (projectActivity.projectId !== projectId) Object.assign(projectActivity, { projectId, selected: '', isDetailsOpen: false });
    main.innerHTML = `<div class="activity-page">
        <section class="activity-main">
          <header class="activity-head"><h1>${escapeHtml(projectsText('activity.page'))}</h1></header>
          <div class="activity-list" data-activity-list></div>
        </section>
        <aside class="activity-details" data-activity-details aria-label="${escapeHtml(projectsText('activity.details'))}"></aside>
      </div>`;
    const page = main.querySelector('.activity-page');
    const groups = groupProjectActivity(sampleData.activity, { projectId });
    page.querySelector('[data-activity-list]').innerHTML = groups.length ? renderActivityDays(groups) : renderActivityEmpty();
    const draw = () =>
    {
        const selected = groups.find(({ id }) => id === projectActivity.selected) ?? groups[0];
        page.classList.toggle('is-details-open', projectActivity.isDetailsOpen && Boolean(selected));
        for (const row of page.querySelectorAll('[data-activity-row]')) row.setAttribute('aria-current', String(row.dataset.activityRow === selected?.id));
        const details = page.querySelector('[data-activity-details]');
        details.innerHTML = selected ? renderActivityDetails(selected) : '';
        details.scrollTop = 0;
        return selected;
    };
    let selected = draw();
    page.addEventListener('click', ({ target }) =>
    {
        const button = target.closest('button');
        if (!button) return;
        const { activityRow, activityOpen } = button.dataset;
        if (activityOpen) executeProjectActivityAction(selected, Number(activityOpen));
        else if (activityRow)
        {
            Object.assign(projectActivity, { selected: activityRow, isDetailsOpen: true });
            selected = draw();
            if (window.innerWidth <= BREAKPOINTS.tablet) page.querySelector('[data-activity-back]').focus();
        }
        else
        {
            projectActivity.isDetailsOpen = false;
            draw();
            page.querySelector('[data-activity-row][aria-current=true]').focus();
        }
    });
}

function renderActivityDays(groups)
{
    let day = '';
    return groups.map(group =>
    {
        const own = activityDay(group.occurredAt);
        const heading = own === day ? '' : `<h2 class="activity-day">${escapeHtml(own)}</h2>`;
        day = own;
        const { title, detail, ...look } = formatActivityGroupCopy(group);
        return `${heading}
            <button class="activity-row" type="button" data-activity-row="${escapeHtml(group.id)}">
              <time datetime="${escapeHtml(group.occurredAt)}">${escapeHtml(activityTime(group.occurredAt))}</time>${renderActivityIcon(look)}
              <span class="activity-copy"><strong data-user-content>${escapeHtml(title)}</strong><span data-user-content>${escapeHtml(detail)}</span></span></button>`;
    }).join('');
}

function renderActivityDetails(group)
{
    const { title, detail } = formatActivityGroupCopy(group);
    const { items } = group;
    const hasTimes = activityTime(items[0].occurredAt) !== activityTime(items.at(-1).occurredAt);
    return `<header class="activity-top"><button class="text-action activity-back" type="button" data-activity-back>${icon.arrow}<span>${escapeHtml(projectsText('activity.back'))}</span></button>
          <h2 data-user-content>${escapeHtml(title)}</h2>
          <p>${escapeHtml(activityWhen(items))}</p>${group.isSpecial ? `<p data-user-content>${escapeHtml(detail)}</p>` : ''}</header>
        <ul class="activity-records">${items.map(({ label, available, occurredAt }, index) =>
        {
            const about = [hasTimes && activityTime(occurredAt), !available && projectsText(group.isSpecial ? 'activity.unavailable' : 'activity.deleted')].filter(Boolean).join(' · ');
            const name = group.specialType === 'gedcom-import' ? projectsText('activity.gedcom.viewReport') : label;
            return `<li>${available ? `<button class="activity-open" type="button" data-activity-open="${index}" data-user-content>${escapeHtml(name)}</button>` : `<span data-user-content>${escapeHtml(name)}</span>`}${about ? `<small>${escapeHtml(about)}</small>` : ''}</li>`;
        }).join('')}</ul>`;
}

/* ------------------------------------------- Recent activity on the overview */

function renderRecentActivity()
{
    const groups = groupProjectActivity(sampleData.activity, { projectId: currentProjectId() }).slice(0, ACTIVITY_SHORT_ROWS);
    if (!groups.length) return renderActivityEmpty();
    let day = '';
    return `<div class="recent-activity">${groups.map(group =>
    {
        const own = activityDay(group.occurredAt, true);
        const isNew = own !== day;
        day = own;
        const { title, detail, ...look } = formatActivityGroupCopy(group);
        return `<button class="recent-activity-row${isNew ? ' is-new-day' : ''}" type="button" data-recent-activity="${escapeHtml(group.id)}"><time datetime="${escapeHtml(group.occurredAt)}"${isNew ? '' : ' class="is-repeated"'}>${escapeHtml(own)}</time>${renderActivityIcon(look)}
            <span class="activity-copy"><strong data-user-content>${escapeHtml(title)}</strong><span data-user-content>${escapeHtml(detail)}</span></span></button>`;
    }).join('')}</div>`;
}
