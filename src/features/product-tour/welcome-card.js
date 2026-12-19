// The Welcome card (#1065): the first-run choice between the Quick overview, the
// detailed tour and exploring alone. It opens once per browser tab until "Don't show
// again" is ticked, and again from Help and Settings. The tours themselves live in
// product-tour.js.
const GENEO_WELCOME_STORAGE_KEY = 'geneograph.welcome';

// "Don't show again" is kept in localStorage. Blocked storage reads as not ticked.
function geneoWelcomeHidden()
{
    try { return localStorage.getItem(GENEO_WELCOME_STORAGE_KEY) === 'hidden'; }
    catch (_error) { return false; }
}

function geneoWelcomeSetHidden(hidden)
{
    try
    {
        if (hidden) localStorage.setItem(GENEO_WELCOME_STORAGE_KEY, 'hidden');
        else localStorage.removeItem(GENEO_WELCOME_STORAGE_KEY);
    }
    catch (_error) { /* The card simply appears again in the next tab. */ }
}

// sessionStorage lasts as long as the tab, so a reload does not repeat the card.
function geneoWelcomeShownInTab()
{
    try { return sessionStorage.getItem(GENEO_WELCOME_STORAGE_KEY) === 'shown'; }
    catch (_error) { return false; }
}

function geneoWelcomeMarkShownInTab()
{
    try { sessionStorage.setItem(GENEO_WELCOME_STORAGE_KEY, 'shown'); }
    catch (_error) { /* A reload shows the card again. */ }
}

function maybeOpenGeneoWelcome()
{
    if (geneoWelcomeHidden() || geneoWelcomeShownInTab()) return;
    requestAnimationFrame(() =>
    {
        if (state.activeModule !== 'Projects' || state.projectOpen) return;
        if (openGeneoWelcome()) geneoWelcomeMarkShownInTab();
    });
}

// The picker shows only the language code; the transparent select over it keeps the
// native list with full language names, its label and its keyboard control.
function geneoWelcomeLanguageMarkup(focused)
{
    return `<span class="geneo-welcome-language"><span class="geneo-welcome-language-code" aria-hidden="true">${escapeHtml(i18nLanguage().toUpperCase())}${icon.chevron}</span><select data-geneo-welcome-language${focused ? ' data-modal-initial-focus' : ''} aria-label="${escapeHtml(i18nT('settings:general.regional.languageLabel'))}">${globalLanguageOptions()}</select></span>`;
}

// Static artwork: three sample portraits joined by research threads.
const GENEO_WELCOME_HERO = `
    <div class="geneo-welcome-hero" aria-hidden="true">
        <div class="geneo-welcome-art">
            <svg viewBox="0 0 420 150" focusable="false">
                <path d="M0 74h420M210 0v150M80 79v57h-58M335 75V16h53"/>
                <circle cx="142" cy="74" r="4"/><circle cx="283" cy="74" r="4"/>
                <circle cx="22" cy="136" r="4"/><circle cx="388" cy="16" r="4"/>
            </svg>
            <div class="geneo-welcome-photo is-left"><img alt="" src="./assets/photos/luna-portrait.jpg"></div>
            <div class="geneo-welcome-photo"><img alt="" src="./assets/photos/silver-portrait.jpg"></div>
            <div class="geneo-welcome-photo is-right"><img alt="" src="./assets/photos/daisy-school-portrait.jpg"></div>
        </div>
    </div>`;

// Without the sample project there is nothing to tour, so only the guides remain.
function geneoWelcomeToursMarkup(expanded)
{
    if (!validProjectById(GENEO_TOUR_PROJECT_ID)) return '';
    const text = key => escapeHtml(tourText('welcome.' + key));
    return `
        <button class="button primary geneo-welcome-overview" type="button" data-geneo-welcome-tour="overview"><span>${text('overview')}</span><span class="geneo-welcome-arrow" aria-hidden="true">${icon.arrow}</span></button>
        <button class="geneo-welcome-row" type="button" aria-expanded="${expanded}" aria-controls="geneoWelcomeModules" data-geneo-welcome-detailed>
            <span class="geneo-welcome-badge" aria-hidden="true">${icon.book}</span>
            <span class="geneo-welcome-row-copy"><strong>${text('detailedTitle')}</strong><span>${text('detailedDescription')}</span></span>
            <span class="geneo-welcome-chevron" aria-hidden="true">${icon.chevron}</span>
        </button>
        <div class="geneo-welcome-modules" id="geneoWelcomeModules" role="group" aria-label="${text('detailedTitle')}"${expanded ? '' : ' hidden'}>
            <button class="is-full-tour" type="button" data-geneo-welcome-tour="full"><span aria-hidden="true">${icon.play}</span><span>${text('fullTour')}</span></button>
            ${geneoTourModules.map(module => `<button type="button" data-geneo-welcome-module="${escapeHtml(module)}"><span aria-hidden="true">${icon[geneoTourModuleIconNames[module]]}</span><span>${escapeHtml(appShellModuleLabel(module))}</span></button>`).join('')}
        </div>`;
}

// The sentence around the guides link is one translatable text.
function geneoWelcomeGuidesMarkup()
{
    const marker = '[[link]]';
    const link = externalLinkHtml(geneographLandingUrl('getting-started/'), tourText('welcome.guidesLink'), 'text-action is-inline');
    return escapeHtml(tourText('welcome.guides', { link: marker })).replace(marker, () => link);
}

// expanded, hidden and focusLanguage carry the card over a language change.
function openGeneoWelcome({ expanded = false, hidden = geneoWelcomeHidden(), focusLanguage = false } = {})
{
    if (geneoTourRuntime.active || (!focusLanguage && modalBackdrop.classList.contains('open'))) return false;
    const text = key => escapeHtml(tourText('welcome.' + key));
    openModal(`
        <section class="geneo-welcome" role="dialog" aria-modal="true" aria-labelledby="geneoWelcomeTitle" aria-describedby="geneoWelcomeIntro">
            <div class="geneo-welcome-scroll">
                ${GENEO_WELCOME_HERO}
                ${geneoWelcomeLanguageMarkup(focusLanguage)}
                <button class="geneo-welcome-close" type="button" aria-label="${escapeHtml(i18nT('common:actions.close'))}" data-close>${icon.close}</button>
                <div class="geneo-welcome-body">
                    <h2 id="geneoWelcomeTitle">${text('title')}</h2>
                    <p id="geneoWelcomeIntro">${text('intro')}</p>
                    ${geneoWelcomeToursMarkup(expanded)}
                    <p class="geneo-welcome-guides">${geneoWelcomeGuidesMarkup()}</p>
                    <p class="geneo-welcome-note">${text('prototypeNote')}</p>
                </div>
            </div>
            <footer class="geneo-welcome-footer">
                <label class="checkbox-row"><input type="checkbox" data-geneo-welcome-hide ${hidden ? 'checked' : ''}><span>${text('dontShowAgain')}</span></label>
                <button class="button secondary" type="button" data-close>${escapeHtml(tourText('actions.exploreOnMyOwn'))}</button>
            </footer>
        </section>`);
    const card = modalBackdrop.querySelector('.geneo-welcome');
    if (!focusLanguage)
        (card.querySelector('[data-geneo-welcome-tour="overview"]') || card.querySelector('.geneo-welcome-footer [data-close]'))
            .setAttribute('data-modal-initial-focus', '');
    bindGeneoWelcome(card);
    return true;
}

function bindGeneoWelcome(card)
{
    const detailed = card.querySelector('[data-geneo-welcome-detailed]');
    const modules = card.querySelector('#geneoWelcomeModules');
    const hide = card.querySelector('[data-geneo-welcome-hide]');
    const startTour = options =>
    {
        closeModal();
        startGeneoProductTour(options);
    };
    hide.addEventListener('change', () => geneoWelcomeSetHidden(hide.checked));
    card.querySelector('[data-geneo-welcome-language]').addEventListener('change', event =>
    {
        setLanguage(event.target.value);
        openGeneoWelcome({ expanded: modules?.hidden === false, hidden: hide.checked, focusLanguage: true });
    });
    detailed?.addEventListener('click', () =>
    {
        modules.hidden = !modules.hidden;
        detailed.setAttribute('aria-expanded', String(!modules.hidden));
        if (!modules.hidden) modules.scrollIntoView({ block: 'nearest' });
    });
    card.querySelector('[data-geneo-welcome-tour="overview"]')
        ?.addEventListener('click', () => startTour({ overview: true }));
    card.querySelector('[data-geneo-welcome-tour="full"]')
        ?.addEventListener('click', () => startTour({ welcome: false }));
    card.querySelectorAll('[data-geneo-welcome-module]').forEach(button =>
        button.addEventListener('click', () => startTour({ module: button.dataset.geneoWelcomeModule })));
}
