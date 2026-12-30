// Anchored action menus and popovers: positioning, dismiss lifecycle, page-size control and mobile choice sheets.

let menuLifecycleController = null;
let menuLifecycleAnchor = null;
let lastInteractionWasKeyboard = false;

// Places a menu at a point, or beside its anchor. Horizontally it prefers the
// anchor's end edge, then its start edge; align 'left' or 'right' keeps one
// edge. Vertically it prefers below (above with preferAbove), then the other
// side. When no candidate fits, the first one is clamped into the viewport.
function positionAnchoredActionMenu(menu, anchor, { point = null, align = 'end', preferAbove = false, gap = 6, viewportMargin = 12 } = {})
{
    // Phones show every action menu as a bottom sheet, within thumb reach.
    if (window.innerWidth <= BREAKPOINTS.narrow && ['projectMenu', 'relativePopover'].includes(menu.id))
    {
        mountMobileChoiceSheet(menu, anchor, menu.getAttribute('aria-label')
            || anchor?.getAttribute('aria-label') || anchor?.title || anchor?.textContent.trim() || '');
        return;
    }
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
    const choose = (candidates, size, limit) =>
        candidates.find(start => start >= margin && start + size <= limit - margin)
            ?? clamp(candidates[0], margin, limit - size - margin);
    let left;
    let top;
    if (point)
    {
        left = clamp(point.x, margin, viewportWidth - width - margin);
        top = clamp(point.y, margin, viewportHeight - height - margin);
    }
    else
    {
        const endAligned = anchorRect.right - width;
        const startAligned = anchorRect.left;
        left = choose(align === 'left' ? [startAligned] : align === 'right' ? [endAligned] : [endAligned, startAligned], width, viewportWidth);
        const below = anchorRect.bottom + gap;
        const above = anchorRect.top - height - gap;
        top = choose(preferAbove ? [above, below] : [below, above], height, viewportHeight);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.visibility = 'visible';
}

// Builds grouped action-menu markup from
// [{ label?, items: [{ action, text, icon, danger?, disabled? }] }].
// Falsy items and empty groups are dropped, so a separator only ever sits
// between two shown groups. Headings are visual only; the group's aria-label
// carries the name for assistive technology.
function renderActionMenuGroups(groups, actionAttribute)
{
    return groups
        .map(group => ({ label: group?.label || '', items: (group?.items || []).filter(Boolean) }))
        .filter(group => group.items.length)
        .map(group =>
        {
            const label = escapeHtml(group.label);
            const items = group.items.map(item =>
                `<button type="button" role="menuitem" ${actionAttribute}="${escapeHtml(item.action)}"${item.danger ? ' class="danger"' : ''}${item.disabled ? ' disabled' : ''}${item.unavailable ? ` ${unavailableActionAttributes(item.unavailable)}` : ''}><span class="app-action-menu-icon" aria-hidden="true">${item.icon || ''}</span><span>${escapeHtml(item.text)}</span></button>`).join('');
            return `<div class="app-action-menu-group" role="group"${label ? ` aria-label="${label}"` : ''}>${label ? `<div class="app-action-menu-heading" aria-hidden="true">${label}</div>` : ''}${items}</div>`;
        })
        .join('<div class="app-action-menu-divider" role="separator"></div>');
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
        positionAnchoredActionMenu(menu, trigger, { align: 'left', preferAbove: true });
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
    if (activeMenu) bindActionMenuKeyboard(activeMenu, anchor || document.activeElement);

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

// One keyboard pattern for every menu: opening it focuses the current choice or
// the first item; Arrow keys, Home and End move between items, and Escape closes
// the menu and returns focus to its trigger.
function bindActionMenuKeyboard(menu, anchor)
{
    const items = () => [...menu.querySelectorAll('[role^="menuitem"]:not(:disabled), .app-sort-option, .relative-choice, .connect-choice')];
    if (!items().length) return;
    menu.addEventListener('keydown', event =>
    {
        const list = items();
        const index = list.indexOf(document.activeElement);
        const next = { ArrowDown: index + 1, ArrowUp: index < 0 ? -1 : index - 1, Home: 0, End: list.length - 1 }[event.key];
        if (next !== undefined)
        {
            event.preventDefault();
            list[(next + list.length) % list.length].focus();
        }
        else if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopPropagation();
            closeMenu();
            anchor?.focus?.({ preventScroll: true });
        }
    });
    // A menu the tour opens to point at keeps focus on the tour card; the card's own menu takes it.
    if (geneoTourRuntime.active && !geneoTourRuntime.root?.contains(menu)) return;
    const focusItem = () => (menu.querySelector('[aria-checked="true"]') || items()[0])?.focus({ preventScroll: true });
    // The mobile sheet focuses its Close button first.
    if (menu.classList.contains('mobile-choice-sheet')) requestAnimationFrame(focusItem);
    else focusItem();
}

function closeMenu()
{
    menuLifecycleController?.abort();

    menuLifecycleController =
        null;

    // Focus inside a menu goes back to its trigger instead of being lost. It moves
    // first: some triggers show only while expanded, focused or hovered.
    if (menuLifecycleAnchor?.isConnected && !menuLifecycleAnchor.closest('.tool-split')
        && document.activeElement?.closest?.('#projectMenu, #relativePopover'))
        menuLifecycleAnchor.focus({ preventScroll: true });
    menuLifecycleAnchor
        ?.setAttribute(
            'aria-expanded',
            'false'
        );

    menuLifecycleAnchor =
        null;
    document.getElementById('mobileChoiceBackdrop')?.remove();
    document.getElementById('projectMenu')?.remove();
    document.getElementById('relativePopover')?.remove();
    const topbarPopover = document.getElementById('topbarPopover');
    abortPopoverDismissLifecycle(topbarPopover);
    topbarPopover?.remove();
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
    if (window.innerWidth > BREAKPOINTS.tablet || popover.classList.contains('mobile-choice-sheet')) return;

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
