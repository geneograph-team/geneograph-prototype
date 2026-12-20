// The Support us card (#1066): a small corner invitation to join early access or
// donate, with the wording, artwork and timing of the website's support card. It
// appears after 90 seconds with the app on screen, counted across reloads in the
// tab, at a pause when nothing else needs attention. It never dims the app or takes
// focus. Closing it hides it for the tab session; following one of its actions
// hides it for good. Nothing is sent anywhere.
const GENEO_SUPPORT_STORAGE_KEY = 'geneograph.support';
const GENEO_SUPPORT_SECONDS_KEY = 'geneograph.supportSeconds';
const GENEO_SUPPORT_SHOW_AFTER_SECONDS = 90;
const GENEO_SUPPORT_PAUSE_MS = 3000;
const GENEO_SUPPORT_DONATE_URL = 'https://ko-fi.com/geneograph';

const geneoSupportRuntime = { card: null, timer: 0, lastInput: Date.now(), pointerDown: false };

// The website's envelope artwork: a letter with a heart rising from an envelope.
const GENEO_SUPPORT_ART = `
    <svg class="geneo-support-art" aria-hidden="true" focusable="false" viewBox="0 0 390 124" preserveAspectRatio="xMidYMid slice">
        <g class="geneo-support-lines"><path d="m92 68 34 6M104 80l18 3M268 44l18-6"/></g>
        <g class="geneo-support-sparks"><path d="M130 37v14M123 44h14M255 22v8M251 26h8M271 66v11M265.5 71.5h11"/></g>
        <g transform="rotate(-5 195 70)">
            <path class="geneo-support-envelope-back" d="m147 56 48-38 48 38v54h-96Z"/>
            <g class="geneo-support-letter"><rect x="156" y="25" width="78" height="70" rx="3"/><path d="M195 67s-15-8.5-15-19a8 8 0 0 1 15-4.5 8 8 0 0 1 15 4.5c0 10.5-15 19-15 19Z"/></g>
            <path class="geneo-support-envelope-sides" d="m147 56 48 32 48-32v54h-96Z"/>
            <path class="geneo-support-envelope-front" d="m147 110 42-35q6-4.5 12 0l42 35Z"/>
        </g>
    </svg>`;

const GENEO_SUPPORT_HEART = '<svg class="geneo-support-heart" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.6S3.2 15.6 3.2 9.2A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 8.8 2.7c0 6.4-8.8 11.4-8.8 11.4Z"/></svg>';

// Blocked storage reads as closed, so the card stays hidden rather than returning on every load.
function geneoSupportDismissed()
{
    try
    {
        return localStorage.getItem(GENEO_SUPPORT_STORAGE_KEY) === 'done'
            || sessionStorage.getItem(GENEO_SUPPORT_STORAGE_KEY) === 'closed';
    }
    catch (_error) { return true; }
}

function geneoSupportStore(storage, value)
{
    try { storage.setItem(GENEO_SUPPORT_STORAGE_KEY, value); }
    catch (_error) { /* The card is hidden for this page load either way. */ }
}

// Adds one second on screen and returns the total for the tab, or -1 without storage.
function geneoSupportCountSecond()
{
    try
    {
        const seconds = (Number(sessionStorage.getItem(GENEO_SUPPORT_SECONDS_KEY)) || 0) + 1;
        sessionStorage.setItem(GENEO_SUPPORT_SECONDS_KEY, String(seconds));
        return seconds;
    }
    catch (_error) { return -1; }
}

// The card waits for a modal, the Welcome card, the tour, an open menu, a text
// field, a drag or unsaved Project settings.
function geneoSupportBlocked()
{
    if (geneoTourRuntime.active || modalBackdrop.classList.contains('open')) return true;
    return geneoSupportBusy();
}

function geneoSupportBusy()
{
    if (geneoSupportRuntime.pointerDown) return true;
    if (document.activeElement?.matches?.('textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="range"], [type="color"], [type="file"])'))
        return true;
    if (document.body.matches('.mobile-details-open, .mobile-sections-open')) return true;
    const open = document.querySelectorAll('#projectMenu, #relativePopover, #topbarPopover, [role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]');
    if ([...open].some(element => element.getClientRects().length)) return true;
    return projectSettingsHasUnsavedChanges();
}

function geneoSupportCardMarkup()
{
    const text = key => escapeHtml(i18nT('common:support.' + key));
    const link = (className, href, label) =>
        `<a class="button ${className}" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-geneo-support-action>${label}</a>`;
    return `${GENEO_SUPPORT_ART}
        <button class="geneo-support-close" type="button" aria-label="${escapeHtml(i18nT('common:actions.close'))}" data-geneo-support-close>${icon.close}</button>
        <div class="geneo-support-body">
            <h2 id="geneoSupportTitle">${text('title')}</h2>
            <p>${text('text')}</p>
            <div class="geneo-support-actions">
                ${link('primary', geneographLandingUrl('#early-access'), text('earlyAccess'))}
                ${link('secondary', GENEO_SUPPORT_DONATE_URL, `<span>${text('donate')}</span>${GENEO_SUPPORT_HEART}`)}
            </div>
        </div>`;
}

function renderGeneoSupportCard(card)
{
    card.innerHTML = geneoSupportCardMarkup();
    card.dataset.language = state.language;
}

function hideGeneoSupportCard(storage, value)
{
    geneoSupportStore(storage, value);
    clearInterval(geneoSupportRuntime.timer);
    geneoSupportRuntime.card.hidden = true;
}

function geneoSupportTick()
{
    const card = geneoSupportRuntime.card;
    if (!card.hidden)
    {
        // A modal or the tour takes over; the card returns at the next pause.
        if (geneoTourRuntime.active || modalBackdrop.classList.contains('open')) card.hidden = true;
        else if (card.dataset.language !== state.language) renderGeneoSupportCard(card);
        return;
    }
    if (document.visibilityState !== 'visible') return;
    if (geneoSupportDismissed())
    {
        clearInterval(geneoSupportRuntime.timer);
        return;
    }
    const seconds = geneoSupportCountSecond();
    if (seconds < 0)
    {
        clearInterval(geneoSupportRuntime.timer);
        return;
    }
    if (seconds < GENEO_SUPPORT_SHOW_AFTER_SECONDS || Date.now() - geneoSupportRuntime.lastInput < GENEO_SUPPORT_PAUSE_MS
        || geneoSupportBlocked()) return;
    renderGeneoSupportCard(card);
    card.hidden = false;
}

function startGeneoSupportCard()
{
    if (geneoSupportRuntime.card || geneoSupportDismissed()) return;
    const card = document.createElement('aside');
    card.className = 'geneo-support-card';
    card.hidden = true;
    card.setAttribute('aria-labelledby', 'geneoSupportTitle');
    document.body.append(card);
    geneoSupportRuntime.card = card;

    const input = () => { geneoSupportRuntime.lastInput = Date.now(); };
    for (const name of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'scroll'])
        window.addEventListener(name, input, { capture: true, passive: true });
    const press = down => () => { geneoSupportRuntime.pointerDown = down; };
    window.addEventListener('pointerdown', press(true), { capture: true, passive: true });
    for (const name of ['pointerup', 'pointercancel', 'dragend', 'drop'])
        window.addEventListener(name, press(false), { capture: true, passive: true });
    window.addEventListener('dragstart', press(true), { capture: true, passive: true });

    card.addEventListener('click', event =>
    {
        if (event.target.closest('[data-geneo-support-action]')) hideGeneoSupportCard(localStorage, 'done');
        else if (event.target.closest('[data-geneo-support-close]')) hideGeneoSupportCard(sessionStorage, 'closed');
    });
    card.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        hideGeneoSupportCard(sessionStorage, 'closed');
    });
    geneoSupportRuntime.timer = setInterval(geneoSupportTick, 1000);
}
