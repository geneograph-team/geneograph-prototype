// Module toolbar (#843): one row of search, Filters, Sort, view switch and the
// module's actions, with the primary action last. Pages render the markup with
// class "module-toolbar"; this file renders the shared Filters button and fits
// every toolbar to its width in the current language.

const MODULE_TOOLBAR_FOLDS = ['fold-sort', 'fold-labels', 'fold-primary', 'fold-search', 'fold-wrap'];
const moduleToolbarFitted = new WeakSet();
let moduleToolbarResizeObserver = null;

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
        ${count ? `<span class="module-filter-count">${count}</span>` : ''}
      </button>`;
}

// Folds labels in a fixed order until the row fits, measuring the real
// translated controls instead of guessing from breakpoints.
function fitModuleToolbar(toolbar)
{
    if (!toolbar?.isConnected) return;
    const available = toolbar.getBoundingClientRect().width;
    if (!available) return;
    const focused = toolbar.contains(document.activeElement) ? document.activeElement : null;
    const searchOpen = toolbar.classList.contains('mobile-search-open');
    toolbar.classList.remove('mobile-search-open', ...MODULE_TOOLBAR_FOLDS);
    toolbar.classList.add('is-measuring');
    let folds = 0;
    while (folds < MODULE_TOOLBAR_FOLDS.length && toolbar.getBoundingClientRect().width > available + 0.5)
        toolbar.classList.add(MODULE_TOOLBAR_FOLDS[folds++]);
    toolbar.classList.remove('is-measuring');
    toolbar.classList.toggle('mobile-search-open', searchOpen);
    if (focused && !focused.getClientRects().length && focused.matches('.app-search-field input'))
        toolbar.querySelector('.module-toolbar-search-toggle')?.focus({ preventScroll: true });
    else if (focused?.getClientRects().length && document.activeElement !== focused)
        focused.focus({ preventScroll: true });
}

function observeModuleToolbars()
{
    if (!moduleToolbarResizeObserver)
        moduleToolbarResizeObserver = new ResizeObserver(entries =>
            entries.forEach(entry => fitModuleToolbar(entry.target)));
    main.querySelectorAll('.module-toolbar').forEach(toolbar =>
    {
        if (moduleToolbarFitted.has(toolbar)) return;
        moduleToolbarFitted.add(toolbar);
        fitModuleToolbar(toolbar);
        moduleToolbarResizeObserver.observe(toolbar);
    });
}

// Pages replace their toolbars on every render. New toolbars are fitted from
// the mutation callback, which runs before the next paint, instead of from
// each module's render path.
function startModuleToolbarFitting()
{
    new MutationObserver(observeModuleToolbars).observe(main, { childList: true, subtree: true });
    document.fonts?.ready.then(() => main.querySelectorAll('.module-toolbar').forEach(fitModuleToolbar));
}
