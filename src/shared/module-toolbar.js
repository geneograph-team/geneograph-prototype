// Module toolbar (#843): one row of search, Filters, Sort, view switch and the
// module's actions, with the primary action last. Pages render the markup with
// class "module-toolbar"; this file renders the shared Filters button and fits
// every toolbar to its width in the current language.

const MODULE_TOOLBAR_FOLDS = ['fold-sort', 'fold-labels', 'fold-primary', 'fold-search', 'fold-inset', 'fold-wrap'];
// Each fitted toolbar's classes after its last fit. A search refresh keeps the
// toolbar element but copies the rendered classes onto it, dropping the folds,
// so a class change the fit did not make fits the toolbar again.
const moduleToolbarFittedClass = new WeakMap();
let moduleToolbarResizeObserver = null;
let moduleToolbarClassObserver = null;
// Search inputs, by id, whose folded toolbar shows search in place of its
// controls. Pages re-render their toolbars, so the open state lives here.
const moduleToolbarSearchOpen = new Set();

// fold-search turns search into this button; its close button returns the
// controls. Every toolbar with controls besides search renders both.
function renderModuleSearchToggle({ inputId, label, hasQuery = false })
{
    return `<button class="module-toolbar-search-toggle ${hasQuery ? 'has-query' : ''}" type="button"
        data-module-search-open aria-controls="${escapeHtml(inputId)}"
        aria-expanded="${moduleToolbarSearchOpen.has(inputId)}"
        aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon.search}</button>`;
}

function renderModuleSearchClose()
{
    const label = i18nT('common:toolbar.closeSearch');
    return `<button class="module-toolbar-search-close" type="button" data-module-search-close
        aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon.close}</button>`;
}

function moduleToolbarSearchInput(toolbar)
{
    return toolbar.querySelector(':scope > .app-search-field input');
}

function setModuleToolbarSearchOpen(toolbar, open)
{
    const input = moduleToolbarSearchInput(toolbar);
    if (!input) return;
    if (open) moduleToolbarSearchOpen.add(input.id);
    else moduleToolbarSearchOpen.delete(input.id);
    toolbar.classList.toggle('mobile-search-open', open);
    const toggle = toolbar.querySelector('[data-module-search-open]');
    toggle?.setAttribute('aria-expanded', String(open));
    if (open) input.focus({ preventScroll: true });
    else (toggle?.getClientRects().length ? toggle : input).focus({ preventScroll: true });
}

function bindModuleToolbarSearch()
{
    main.addEventListener('click', event =>
    {
        const button = event.target.closest('[data-module-search-open], [data-module-search-close]');
        const toolbar = button?.closest('.module-toolbar');
        if (toolbar) setModuleToolbarSearchOpen(toolbar, button.matches('[data-module-search-open]'));
    });
    main.addEventListener('keydown', event =>
    {
        if (event.key !== 'Escape' || event.isComposing) return;
        const toolbar = event.target.closest?.('.module-toolbar.mobile-search-open');
        if (!toolbar || event.target !== moduleToolbarSearchInput(toolbar)) return;
        event.preventDefault();
        event.stopPropagation();
        setModuleToolbarSearchOpen(toolbar, false);
    });
}

function renderModuleFilterButton({
    id,
    count = 0,
    ariaLabel,
    activeAriaLabel = ariaLabel,
    haspopup = 'dialog',
    className = ''
})
{
    return `<button class="module-filter-button ${count ? 'active' : ''} ${escapeHtml(className)}" type="button"
        id="${escapeHtml(id)}" aria-haspopup="${escapeHtml(haspopup)}" aria-expanded="false"
        aria-label="${escapeHtml(count ? activeAriaLabel : ariaLabel)}" title="${escapeHtml(ariaLabel)}">
        <span class="module-filter-icon" aria-hidden="true">${count ? icon.filterclear : icon.filter}</span>
        <span class="module-toolbar-label">${escapeHtml(i18nT('common:toolbar.filters'))}</span>
      </button>`;
}

// A bulk selection bar takes the toolbar's place with the same band and folds.
// Its destructive action is the primary one, so that label folds last.
function renderBulkToolbarAction({ attribute, artwork, label, destructive = false })
{
    const text = escapeHtml(label);
    return `<button class="button ${destructive ? 'danger module-toolbar-primary' : 'secondary module-toolbar-secondary'}" type="button"
        ${attribute} aria-label="${text}" title="${text}">${artwork}<span class="module-toolbar-label">${text}</span></button>`;
}

// Every count of selected records, in bulk bars, pickers and panels, uses this wording (#1079).
function selectedCountText(count)
{
    return i18nT('shared:bulk.selectedCount', { count });
}

function renderBulkToolbarSummary(count)
{
    return `<strong class="bulk-toolbar-summary" role="status">${escapeHtml(selectedCountText(count))}</strong>`;
}

// Updates the count of a bulk bar that stays on the page, then fits the bar to the new text.
function syncBulkToolbarSummary(toolbar, count)
{
    if (!toolbar) return;
    toolbar.querySelector('.bulk-toolbar-summary').textContent = selectedCountText(count);
    if (!toolbar.hidden) fitModuleToolbar(toolbar);
}

// Phones fold a bulk bar's actions into one labelled Actions sheet. Actions
// marked data-bulk-toolbar-keep (such as Clear selection) stay on the bar.
function renderBulkToolbarMenuButton(label)
{
    return `<button class="button secondary module-toolbar-secondary bulk-toolbar-menu-button" type="button"
        data-bulk-toolbar-menu aria-haspopup="menu" aria-expanded="false">${escapeHtml(label)}</button>`;
}

function openBulkToolbarMenu(button)
{
    const wasOpen = button.getAttribute('aria-expanded') === 'true' && Boolean(document.getElementById('projectMenu'));
    closeMenu();
    if (wasOpen) return;
    const actions = [...button.closest('.bulk-toolbar-actions')
        .querySelectorAll('.button:not([data-bulk-toolbar-menu], [data-bulk-toolbar-keep], [hidden])')];
    const menu = document.createElement('div');
    menu.id = 'projectMenu';
    menu.className = 'menu-popover app-action-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', button.closest('.bulk-toolbar').querySelector('.bulk-toolbar-summary')?.textContent.trim() || '');
    menu.innerHTML = renderActionMenuGroups([{
        items: actions.map((action, index) => ({
            action: String(index),
            icon: action.querySelector('svg')?.outerHTML || '',
            text: action.getAttribute('aria-label'),
            danger: action.classList.contains('danger'),
            disabled: action.disabled
        }))
    }], 'data-bulk-toolbar-choice');
    document.body.appendChild(menu);
    positionAnchoredActionMenu(menu, button);
    menu.addEventListener('click', event =>
    {
        const choice = event.target.closest('[data-bulk-toolbar-choice]')?.dataset.bulkToolbarChoice;
        if (choice === undefined) return;
        closeMenu();
        actions[Number(choice)].click();
    });
    bindMenuLifecycle(button);
}

// The toolbar is a band like the Family Tree's: it reaches the edges of the
// padded pane it sits in. The pane's padding differs per module and width, so
// it is measured here instead of being repeated for every module.
const MODULE_TOOLBAR_BLEEDS = ['top', 'right', 'left'];

function bleedModuleToolbar(toolbar)
{
    MODULE_TOOLBAR_BLEEDS.forEach(side => toolbar.style.removeProperty(`--module-toolbar-bleed-${side}`));
    if (toolbar.classList.contains('module-toolbar-inline')) return;
    let pane = toolbar.parentElement;
    while (pane && pane !== main)
    {
        const style = getComputedStyle(pane);
        if (parseFloat(style.paddingTop) || parseFloat(style.paddingLeft)) break;
        pane = pane.parentElement;
    }
    if (!pane || pane === main) return;
    const bar = toolbar.getBoundingClientRect();
    const box = pane.getBoundingClientRect();
    const style = getComputedStyle(pane);
    const borderLeft = parseFloat(style.borderLeftWidth);
    const borderRight = parseFloat(style.borderRightWidth);
    // The band stops at the pane's scrollbar: reaching under it would make the pane scroll sideways.
    const scrollbar = Math.max(0, Math.round(pane.offsetWidth - pane.clientWidth - borderLeft - borderRight));
    // Content above the toolbar, such as a context filter, keeps its place.
    let first = true;
    for (let node = toolbar; first && node !== pane; node = node.parentElement)
        for (let sibling = node.previousElementSibling; first && sibling; sibling = sibling.previousElementSibling)
            first = !sibling.getClientRects().length;
    const gaps = {
        top: first ? bar.top - box.top - parseFloat(style.borderTopWidth) : 0,
        right: box.right - bar.right - borderRight - scrollbar,
        left: bar.left - box.left - borderLeft
    };
    MODULE_TOOLBAR_BLEEDS.forEach(side =>
    {
        if (gaps[side] > 0.5) toolbar.style.setProperty(`--module-toolbar-bleed-${side}`, `${gaps[side]}px`);
    });
}

// Folds labels in a fixed order until the row fits, measuring the real
// translated controls instead of guessing from breakpoints.
function fitModuleToolbar(toolbar)
{
    if (!toolbar?.isConnected) return;
    const focused = toolbar.contains(document.activeElement) ? document.activeElement : null;
    const searchOpen = moduleToolbarSearchOpen.has(moduleToolbarSearchInput(toolbar)?.id);
    // fold-inset also narrows the pane's padding, so the pane is measured
    // unfolded first and again once the folds are settled.
    toolbar.classList.remove('mobile-search-open', ...MODULE_TOOLBAR_FOLDS);
    bleedModuleToolbar(toolbar);
    const available = toolbar.getBoundingClientRect().width;
    if (!available)
    {
        moduleToolbarFittedClass.set(toolbar, toolbar.className);
        return;
    }
    toolbar.classList.add('is-measuring');
    let folds = 0;
    while (folds < MODULE_TOOLBAR_FOLDS.length && toolbar.getBoundingClientRect().width > available + 0.5)
        toolbar.classList.add(MODULE_TOOLBAR_FOLDS[folds++]);
    toolbar.classList.remove('is-measuring');
    if (toolbar.classList.contains('fold-inset')) bleedModuleToolbar(toolbar);
    toolbar.classList.toggle('mobile-search-open', searchOpen);
    moduleToolbarFittedClass.set(toolbar, toolbar.className);
    if (focused && !focused.getClientRects().length && focused.matches('.app-search-field input'))
        toolbar.querySelector('.module-toolbar-search-toggle')?.focus({ preventScroll: true });
    else if (focused?.getClientRects().length && document.activeElement !== focused)
        focused.focus({ preventScroll: true });
}

function observeModuleToolbars()
{
    if (!moduleToolbarResizeObserver)
    {
        moduleToolbarResizeObserver = new ResizeObserver(entries =>
            entries.forEach(entry => fitModuleToolbar(entry.target)));
        moduleToolbarClassObserver = new MutationObserver(records =>
            new Set(records.map(record => record.target)).forEach(toolbar =>
            {
                if (toolbar.className !== moduleToolbarFittedClass.get(toolbar)) fitModuleToolbar(toolbar);
            }));
    }
    main.querySelectorAll('.module-toolbar').forEach(toolbar =>
    {
        if (moduleToolbarFittedClass.has(toolbar)) return;
        fitModuleToolbar(toolbar);
        moduleToolbarFittedClass.set(toolbar, moduleToolbarFittedClass.get(toolbar) ?? null);
        moduleToolbarResizeObserver.observe(toolbar);
        moduleToolbarClassObserver.observe(toolbar, { attributes: true, attributeFilter: ['class'] });
    });
}

// Pages replace their toolbars on every render. New toolbars are fitted from
// the mutation callback, which runs before the next paint, instead of from
// each module's render path.
function startModuleToolbarFitting()
{
    new MutationObserver(observeModuleToolbars).observe(main, { childList: true, subtree: true });
    bindModuleToolbarSearch();
    document.fonts?.ready.then(() => main.querySelectorAll('.module-toolbar').forEach(fitModuleToolbar));
}
