// Anchored action menus and popovers: positioning, dismiss lifecycle, page-size control and mobile choice sheets.

let menuLifecycleController = null;
let menuLifecycleAnchor = null;
let lastInteractionWasKeyboard = false;

function positionAnchoredActionMenu(menu, anchor, { point = null, gap = 6, viewportMargin = 12 } = {})
{
    const margin = viewportMargin;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    menu.style.visibility = 'hidden';
    menu.style.maxWidth = `${Math.max(0, viewportWidth - margin * 2)}px`;
    menu.style.maxHeight = `${Math.max(0, viewportHeight - margin * 2)}px`;
    menu.style.overflowY = 'auto';

    const anchorRect = anchor?.getBoundingClientRect();
    const { width, height } = menu.getBoundingClientRect();
    const clamp = (value, minimum, maximum) => Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
    let left;
    let top;
    if (point)
    {
        left = clamp(point.x, margin, viewportWidth - width - margin);
        top = clamp(point.y, margin, viewportHeight - height - margin);
    }
    else
    {
        const trailing = anchorRect.right - width;
        const leading = anchorRect.left;
        left = trailing >= margin && trailing + width <= viewportWidth - margin
            ? trailing
            : leading >= margin && leading + width <= viewportWidth - margin
                ? leading
                : clamp(trailing, margin, viewportWidth - width - margin);
        const below = anchorRect.bottom + gap;
        const above = anchorRect.top - height - gap;
        top = below + height <= viewportHeight - margin
            ? below
            : above >= margin
                ? above
                : clamp(below, margin, viewportHeight - height - margin);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.visibility = 'visible';
}
function positionFloatingMenu(menu, trigger, { align = 'left', preferAbove = false, margin = 12, gap = 6 } = {})
{
    const rect = trigger.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const preferredLeft = align === 'right' ? rect.right - width : rect.left;
    const left = Math.max(margin, Math.min(preferredLeft, Math.max(margin, viewportWidth - width - margin)));
    const below = rect.bottom + gap;
    const above = Math.max(margin, rect.top - height - gap);
    const fitsBelow = below + height <= viewportHeight - margin;
    const fitsAbove = rect.top - height - gap >= margin;
    const top = preferAbove
        ? (fitsAbove || !fitsBelow ? above : below)
        : (fitsBelow ? below : above);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
}

function bindPageSizeControl(pageSizeSelect, root)
{
    pageSizeSelect.hidden = true;
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'people-page-size-trigger';
    trigger.textContent = pageSizeSelect.value;
    trigger.setAttribute('aria-label', `${i18nT('people:directory.rowsPerPage')}: ${pageSizeSelect.value}`);
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-expanded', 'false');
    pageSizeSelect.after(trigger);
    trigger.addEventListener('click', event =>
    {
        event.preventDefault();
        if (trigger.getAttribute('aria-expanded') === 'true')
        {
            closeMenu();
            return;
        }
        closeMenu();
        const menu = document.createElement('div');
        menu.id = 'projectMenu';
        menu.className = 'menu-popover people-page-size-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', i18nT('people:directory.rowsPerPage'));
        menu.innerHTML = [...pageSizeSelect.options].map(option => `<button type="button" role="menuitemradio" aria-checked="${option.selected}" data-page-size="${escapeHtml(option.value)}"><span>${escapeHtml(option.value)}</span>${option.selected ? icon.check : ''}</button>`).join('');
        document.body.append(menu);
        positionFloatingMenu(menu, trigger, { align: 'left', preferAbove: true });
        menu.addEventListener('click', click =>
        {
            const option = click.target.closest('[data-page-size]');
            if (!option) return;
            pageSizeSelect.value = option.dataset.pageSize;
            closeMenu();
            pageSizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
            root.querySelector('.people-page-size-trigger')?.focus({ preventScroll: true });
        });
        bindMenuLifecycle(trigger);
        menu.querySelector('[aria-checked=true]')?.focus();
    });
}
function clearDismissedSplitFocus()
{
    document.querySelectorAll('.tool-split.escape-dismissed').forEach(split => split.classList.remove('escape-dismissed'));
}
function suppressSplitFocusAfterEscape(element)
{
    element?.closest?.('.tool-split')?.classList.add('escape-dismissed');
}
document.addEventListener('pointerdown', () => { lastInteractionWasKeyboard = false; clearDismissedSplitFocus(); }, true);
document.addEventListener('pointerdown', event =>
{
    const select = event.target.closest?.('select');
    if (!select?.matches(':open')) return;
    setTimeout(() =>
    {
        if (select.isConnected && !select.matches(':open')) select.blur();
    }, 0);
}, true);
document.addEventListener('keydown', event => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey) lastInteractionWasKeyboard = true;
    if (event.key === 'Escape' && document.getElementById('projectMenu'))
        suppressSplitFocusAfterEscape(menuLifecycleAnchor);
    else if (event.key !== 'Escape') clearDismissedSplitFocus();
}, true);

const popoverDismissControllers = new WeakMap();

function bindPopoverDismissLifecycle(
    panel,
    trigger,
    onClose,
    { listenEscape = false, triggerSelector = '' } = {}
)
{
    if (!panel) return () => {};
    popoverDismissControllers.get(panel)?.abort();
    const controller = new AbortController();
    popoverDismissControllers.set(panel, controller);

    const isInsideTarget = (event, target, selector) =>
    {
        if (!target && !selector) return false;
        const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
        if (target && (path.length ? path.includes(target) : target.contains?.(event.target))) return true;
        return Boolean(selector && event.target?.closest?.(selector));
    };

    const timer = setTimeout(() =>
    {
        if (controller.signal.aborted || !panel.isConnected) return;
        document.addEventListener(
            'click',
            event =>
            {
                if (controller.signal.aborted || !panel.isConnected) return;
                if (isInsideTarget(event, panel) || isInsideTarget(event, trigger, triggerSelector)) return;
                onClose({ restoreFocus: false, reason: 'outside' });
            },
            { signal: controller.signal }
        );
        if (listenEscape)
        {
            document.addEventListener(
                'keydown',
                event =>
                {
                    if (event.key !== 'Escape' || controller.signal.aborted || !panel.isConnected) return;
                    event.preventDefault();
                    onClose({ restoreFocus: true, reason: 'escape' });
                },
                { signal: controller.signal }
            );
        }
    }, 0);

    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    return () => controller.abort();
}

function abortPopoverDismissLifecycle(panel)
{
    if (!panel) return;
    popoverDismissControllers.get(panel)?.abort();
    popoverDismissControllers.delete(panel);
}

function bindMenuLifecycle(anchor = null, { ignoreScrollWithin = null } = {})
{
    menuLifecycleController?.abort();

    const controller =
        new AbortController();

    menuLifecycleController =
        controller;

    menuLifecycleAnchor =
        anchor instanceof HTMLElement
            ? anchor
            : null;
    menuLifecycleAnchor?.setAttribute('aria-expanded', 'true');

    const activeMenu =
        document.getElementById('projectMenu')
        || document.getElementById('relativePopover');

    const eventIsInsideMenu =
        event =>
        {
            const target =
                event.target;

            return Boolean(
                activeMenu
            && target instanceof Node
            && activeMenu.contains(
                target
            )
            );
        };

    const closeOutside = event =>
    {
        if (
            eventIsInsideMenu(event)
          || anchor?.contains?.(
              event.target
          )
        )
        {
            return;
        }

        closeMenu();
    };

    const closeOnDocumentScroll =
        event =>
        {
            if (
                eventIsInsideMenu(event)
                || ignoreScrollWithin?.contains?.(event.target)
            )
            {
                return;
            }

            closeMenu();
        };

    setTimeout(() =>
    {
        if (
            controller.signal.aborted
        )
        {
            return;
        }

        document.addEventListener(
            'click',
            closeOutside,
            {
                signal:
              controller.signal
            }
        );
    }, 0);

    document.addEventListener(
        'scroll',
        closeOnDocumentScroll,
        {
            capture: true,
            signal:
            controller.signal
        }
    );

    document.addEventListener(
        'keydown',
        event =>
        {
            const sheet = document.querySelector('.mobile-choice-sheet');
            if (sheet && event.key === 'Tab')
            {
                const buttons = [...sheet.querySelectorAll('button:not(:disabled)')];
                const first = buttons[0];
                const last = buttons.at(-1);
                if (event.shiftKey && document.activeElement === first)
                {
                    event.preventDefault();
                    last?.focus();
                }
                else if (!event.shiftKey && document.activeElement === last)
                {
                    event.preventDefault();
                    first?.focus();
                }
            }
            if (
                event.key === 'Escape'
            )
            {
                closeMenu();
                if (anchor?.isConnected)
                {
                    if (anchor.closest('.tool-split')) suppressSplitFocusAfterEscape(anchor);
                    else if (sheet) anchor.focus({ preventScroll: true });
                }
            }
        },
        {
            signal:
            controller.signal
        }
    );

    window.addEventListener(
        'scroll',
        closeMenu,
        {
            signal:
            controller.signal
        }
    );

    window.addEventListener(
        'resize',
        closeMenu,
        {
            signal:
            controller.signal
        }
    );
}

function closeMenu()
{
    menuLifecycleController?.abort();

    menuLifecycleController =
        null;

    menuLifecycleAnchor
        ?.setAttribute(
            'aria-expanded',
            'false'
        );

    menuLifecycleAnchor =
        null;
    document.getElementById('mobileChoiceBackdrop')?.remove();
    document.getElementById('placesRouteMenu')?.setAttribute('aria-expanded', 'false');
    document.getElementById('projectMenu')?.remove();
    document.getElementById('relativePopover')?.remove();
    const topbarPopover = document.getElementById('topbarPopover');
    abortPopoverDismissLifecycle(topbarPopover);
    topbarPopover?.remove();
    const peopleFilterPopover = document.getElementById('peopleFilterPopover');
    abortPopoverDismissLifecycle(peopleFilterPopover);
    peopleFilterPopover?.remove();

    if (
        typeof closePlacesFilterPopover
          === 'function'
    )
    {
        closePlacesFilterPopover();
    }
    state.topbarPopover = null;

    if (typeof closeProjectNameOverlay === 'function')
    {
        closeProjectNameOverlay();
    }

    document.removeEventListener('click', closeMenu);
    document.removeEventListener('scroll', closeMenu, true);
}

function mountMobileChoiceSheet(popover, anchor, title)
{
    if (window.innerWidth > 900) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'mobileChoiceBackdrop';
    backdrop.className = 'mobile-choice-backdrop';
    backdrop.addEventListener('click', () =>
    {
        closeMenu();
        if (lastInteractionWasKeyboard && anchor?.isConnected) anchor.focus({ preventScroll: true });
    });
    document.body.insertBefore(backdrop, popover);

    popover.classList.add('mobile-choice-sheet');
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-modal', 'true');
    popover.setAttribute('aria-label', title);
    popover.removeAttribute('data-arrow-side');

    if (!popover.querySelector('.relative-popover-body'))
    {
        const body = document.createElement('div');
        body.className = 'mobile-choice-body';
        while (popover.firstChild) body.appendChild(popover.firstChild);
        popover.appendChild(body);
    }

    const heading = document.createElement('div');
    heading.className = 'mobile-choice-heading';
    heading.innerHTML = `<strong>${escapeHtml(title)}</strong><button type="button" aria-label="${escapeHtml(i18nT('common:actions.close'))}" title="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>`;
    popover.prepend(heading);
    heading.querySelector('button').addEventListener('click', () =>
    {
        closeMenu();
        if (lastInteractionWasKeyboard && anchor?.isConnected) anchor.focus({ preventScroll: true });
    });
    if (!geneoTourRuntime.active)
        requestAnimationFrame(() => heading.querySelector('button')?.focus({ preventScroll: true }));
}
