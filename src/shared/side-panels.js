// Side panels (#911). The module navigation on the left and the details panel
// on the right are either pinned, taking their own column as before, or
// unpinned to a slim rail. An unpinned panel opens over the page on hover,
// keyboard focus or a click on its rail, so the middle column never reflows.
// One pin state per side applies to every module and is remembered; until the
// person chooses, it follows the window width the app opened at. Full screen
// starts with both panels on their rails without changing the remembered pins;
// a pin or unpin chosen there is remembered like any other choice and applies
// once full screen ends (#1068).

const SIDE_PANEL_STORAGE_KEYS = Object.freeze({ left: 'geneograph.leftPanel', right: 'geneograph.rightPanel' });
// Narrowest middle column worth keeping both panels pinned for.
const SIDE_PANEL_MIN_CENTER_WIDTH = 760;
const SIDE_PANEL_OPEN_DELAY = 150;
const SIDE_PANEL_CLOSE_DELAY = 300;
// Rows whose double-click opens the details panel when it is a rail. Albums cards
// and Archive files already open their viewer on double-click, and Family Tree
// and Places keep their own canvas and map gestures.
const SIDE_PANEL_DOUBLE_CLICK_TARGETS = '[data-people-row]';
const SIDE_PANEL_SECTION_ICONS = Object.freeze({
    insights: 'tip',
    biography: 'profile',
    timeline: 'clock',
    relationships: 'kinship',
    photos: 'image',
    archive: 'archive',
    files: 'archive',
    notes: 'note',
    sources: 'file',
    details: 'info',
    albums: 'folder',
    people: 'people',
    names: 'text',
    events: 'calendar',
    // Geneograph inspector sections, keyed without their context prefix.
    appearance: 'palette',
    cardAppearance: 'cardOutline',
    card: 'profile',
    personCards: 'profile',
    connectionDefaults: 'link',
    relationship: 'kinship',
    content: 'text',
    arrange: 'alignCenterHorizontal',
    selection: 'cursorSelect',
    familyTreeLink: 'tree',
    noteLink: 'note',
    imageSource: 'image'
});

const sidePanelRuntime = {
    pinned: { left: true, right: true },
    fullscreen: false,
    fullscreenPinned: { left: false, right: false },
    peek: null,
    hover: { left: false, right: false },
    openTimer: 0,
    closeTimer: 0,
    rail: null,
    leftPin: null,
    railSignature: '',
    syncQueued: false
};

function sidePanelStoredPin(side)
{
    try
    {
        const value = localStorage.getItem(SIDE_PANEL_STORAGE_KEYS[side]);
        return value === 'pinned' ? true : value === 'unpinned' ? false : null;
    }
    catch (_error)
    {
        return null;
    }
}

// Unpin the navigation first, then the details panel, while the middle column
// would be narrower than SIDE_PANEL_MIN_CENTER_WIDTH at the starting width.
function sidePanelDefaultPins()
{
    const width = window.innerWidth;
    if (width <= BREAKPOINTS.tablet) return { left: true, right: true };
    const root = getComputedStyle(document.documentElement);
    const inspector = parseFloat(root.getPropertyValue('--inspector-width')) || 450;
    const rail = parseFloat(root.getPropertyValue('--side-rail-width')) || 56;
    const navigation = sidebar.getBoundingClientRect().width || 292;
    const left = width - navigation - inspector >= SIDE_PANEL_MIN_CENTER_WIDTH;
    return { left, right: left || width - rail - inspector >= SIDE_PANEL_MIN_CENTER_WIDTH };
}

// Modules mark their own full screen views on the root element.
function sidePanelFullscreen()
{
    return document.documentElement.matches('.geneo-fullscreen, .tree-fullscreen');
}

function sidePanelPinned(side)
{
    return (sidePanelRuntime.fullscreen ? sidePanelRuntime.fullscreenPinned : sidePanelRuntime.pinned)[side];
}

function sidePanelLabel(side, pinned)
{
    const key = side === 'left'
        ? (pinned ? 'unpinNavigation' : 'pinNavigation')
        : (pinned ? 'unpinDetails' : 'pinDetails');
    return i18nT(`common:sidePanels.${key}`);
}

// The details panel's pin replaces its former collapse button and keeps that
// button's look, so modules pass their own classes.
function sidePanelPinButton(className = '')
{
    const pinned = sidePanelPinned('right');
    const label = sidePanelLabel('right', pinned);
    return `<button class="side-panel-pin ${className}" type="button" data-side-panel-pin="right" aria-pressed="${pinned}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon.pin}</button>`;
}

function sidePanelDetails()
{
    return main.querySelector('.side-panel');
}

function sidePanelZone(node)
{
    if (!(node instanceof Element)) return null;
    if (sidebar.contains(node) || sidePanelRuntime.leftPin?.contains(node)) return 'left';
    if (sidePanelRuntime.rail?.contains(node) || node.closest('.side-panel')) return 'right';
    return null;
}

function sidePanelIsRail(side)
{
    return document.body.classList.contains(`side-${side}-rail`)
        && !document.documentElement.classList.contains('geneo-tour-open')
        && window.innerWidth > BREAKPOINTS.tablet;
}

function applySidePanelState()
{
    const body = document.body;
    const fullscreen = sidePanelFullscreen();
    if (fullscreen !== sidePanelRuntime.fullscreen)
    {
        sidePanelRuntime.fullscreen = fullscreen;
        sidePanelRuntime.fullscreenPinned = { left: false, right: false };
        sidePanelRuntime.peek = null;
    }
    // The Projects views (library and project overview) always keep the full sidebar.
    const leftAvailable = state.activeModule !== 'Projects'
        && !workspace.classList.contains('no-sidebar') && Boolean(sidebar.querySelector('.side-link'));
    const rightAvailable = Boolean(sidePanelDetails()?.getClientRects().length);
    body.classList.toggle('side-left-rail', leftAvailable && !sidePanelPinned('left'));
    body.classList.toggle('side-right-rail', rightAvailable && !sidePanelPinned('right'));
    body.classList.toggle('side-left-available', leftAvailable);
    if (sidePanelRuntime.peek && !sidePanelIsRail(sidePanelRuntime.peek)) setSidePanelPeek(null);
    body.classList.toggle('side-left-peek', sidePanelRuntime.peek === 'left');
    body.classList.toggle('side-right-peek', sidePanelRuntime.peek === 'right');
    for (const button of document.querySelectorAll('[data-side-panel-pin]'))
    {
        const side = button.dataset.sidePanelPin;
        const pinned = sidePanelPinned(side);
        const label = sidePanelLabel(side, pinned);
        // Only write changes: the workspace observer watches these attributes.
        if (button.getAttribute('aria-pressed') !== String(pinned))
            button.setAttribute('aria-pressed', String(pinned));
        if (button.getAttribute('aria-label') !== label)
        {
            button.setAttribute('aria-label', label);
            button.title = label;
        }
    }
    placeSidePanelLeftPin();
    renderSidePanelRail();
}

// The left pin sits on the row of the sidebar's first section title (Navigation),
// which is lower on views that show the brand header above it.
function placeSidePanelLeftPin()
{
    const pin = sidePanelRuntime.leftPin;
    const title = sidebar.querySelector('.side-section-title');
    if (!pin || !title?.getClientRects().length)
    {
        pin?.style.removeProperty('--side-panel-pin-top');
        return;
    }
    const titleBox = title.getBoundingClientRect();
    const top = titleBox.top + titleBox.height / 2 - workspace.getBoundingClientRect().top - 12;
    pin.style.setProperty('--side-panel-pin-top', `${Math.round(top)}px`);
}

function setSidePanelPinned(side, pinned)
{
    if (sidePanelRuntime.peek === side) sidePanelRuntime.peek = null;
    // A choice made in full screen shows at once and is also remembered, so it
    // still holds after full screen ends; the automatic fold never saves.
    if (sidePanelRuntime.fullscreen) sidePanelRuntime.fullscreenPinned[side] = pinned;
    sidePanelRuntime.pinned[side] = pinned;
    try
    {
        localStorage.setItem(SIDE_PANEL_STORAGE_KEYS[side], pinned ? 'pinned' : 'unpinned');
    }
    catch (_error)
    {
        // The choice still applies for this visit.
    }
    applySidePanelState();
}

function setSidePanelPeek(side)
{
    clearTimeout(sidePanelRuntime.openTimer);
    clearTimeout(sidePanelRuntime.closeTimer);
    sidePanelRuntime.peek = side && sidePanelIsRail(side) ? side : null;
    document.body.classList.toggle('side-left-peek', sidePanelRuntime.peek === 'left');
    document.body.classList.toggle('side-right-peek', sidePanelRuntime.peek === 'right');
}

function scheduleSidePanelPeek(side)
{
    clearTimeout(sidePanelRuntime.closeTimer);
    if (sidePanelRuntime.peek === side) return;
    clearTimeout(sidePanelRuntime.openTimer);
    sidePanelRuntime.openTimer = setTimeout(() => setSidePanelPeek(side), SIDE_PANEL_OPEN_DELAY);
}

// Keep the peek open while it holds keyboard focus, an open menu or a dialog.
function sidePanelKeepsPeek(side)
{
    const panel = side === 'left' ? sidebar : sidePanelDetails();
    return Boolean(
        panel?.querySelector(':focus-visible')
        || panel?.querySelector('[aria-expanded="true"]:not([data-toggle-section], .panel-section-header, .panel-section-chevron-toggle)')
        || document.querySelector('.modal-backdrop.open, #projectMenu, #relativePopover')
    );
}

function scheduleSidePanelClose(side)
{
    clearTimeout(sidePanelRuntime.openTimer);
    if (sidePanelRuntime.peek !== side) return;
    clearTimeout(sidePanelRuntime.closeTimer);
    sidePanelRuntime.closeTimer = setTimeout(() =>
    {
        if (sidePanelRuntime.peek !== side || sidePanelRuntime.hover[side]) return;
        if (sidePanelKeepsPeek(side)) return;
        setSidePanelPeek(null);
    }, SIDE_PANEL_CLOSE_DELAY);
}

function sidePanelSections(panel)
{
    return [...panel.querySelectorAll('.panel-section-header, details > summary')]
        .map(header =>
        {
            const title = header.querySelector('h3')?.textContent.trim() ?? '';
            if (!title) return null;
            const id = header.closest('details')?.dataset.placeInspectorSection
                ?? Object.values(header.dataset)[0]
                ?? '';
            const meta = header.textContent.replace(title, '').replace(/\s+/g, ' ').trim();
            const count = meta.match(/\d+/)?.[0] ?? '';
            return { header, id, title, meta, count };
        })
        .filter(Boolean);
}

function sidePanelThumbnail(panel)
{
    const image = panel.querySelector('img')?.getAttribute('src');
    if (image) return { image };
    const initials = panel.querySelector('.people-hero [class*="avatar"]')?.textContent.trim() ?? '';
    return initials && initials.length <= 3 ? { initials } : null;
}

// Rebuild the rail only when the panel's sections change; a portrait URL can
// change on every panel render, so the thumbnail is updated in place.
function renderSidePanelRail()
{
    const rail = sidePanelRuntime.rail;
    const panel = sidePanelDetails();
    if (!rail) return;
    if (!panel || sidePanelPinned('right'))
    {
        rail.hidden = true;
        sidePanelRuntime.railSignature = '';
        return;
    }
    const sections = sidePanelSections(panel);
    const thumbnail = sidePanelThumbnail(panel);
    const actions = sidePanelQuickActions(panel);
    const show = i18nT('common:sidePanels.showDetails');
    const signature = [show, Boolean(thumbnail),
        ...actions.map(action => `${action.label}|${action.pressed}|${action.favourite}|${action.icon}`),
        ...sections.map(section => `${section.id}|${section.title}|${section.meta}`)].join('\n');
    rail.hidden = false;
    // The rail starts where the panel starts, below a module toolbar such as Geneograph's.
    const top = `${Math.max(0, Math.round(panel.getBoundingClientRect().top - workspace.getBoundingClientRect().top))}px`;
    if (rail.style.top !== top) rail.style.top = top;
    if (signature !== sidePanelRuntime.railSignature)
    {
        sidePanelRuntime.railSignature = signature;
        rail.innerHTML = `
            <button class="side-rail-button" type="button" data-side-rail-open aria-label="${escapeHtml(show)}" title="${escapeHtml(show)}">${icon.inspector}</button>
            ${thumbnail ? `<button class="side-rail-thumbnail" type="button" data-side-rail-open aria-label="${escapeHtml(show)}" title="${escapeHtml(show)}"></button>` : ''}
            ${actions.length ? '<span class="side-rail-separator" aria-hidden="true"></span>' : ''}
            ${actions.map((action, index) => renderSideRailAction(action, `data-side-rail-action-proxy="${index}"`)).join('')}
            ${sections.length ? '<span class="side-rail-separator" aria-hidden="true"></span>' : ''}
            ${sections.map((section, index) =>
            {
                const label = section.meta ? `${section.title}: ${section.meta}` : section.title;
                const badge = section.count && section.count !== '0' ? `<b aria-hidden="true">${escapeHtml(section.count)}</b>` : '';
                return `<button class="side-rail-button${section.count === '0' ? ' is-empty' : ''}" type="button" data-side-rail-section="${index}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon[SIDE_PANEL_SECTION_ICONS[section.id.split(':').pop()]] ?? icon.info}${badge}</button>`;
            }).join('')}`;
    }
    const thumbnailButton = rail.querySelector('.side-rail-thumbnail');
    if (!thumbnailButton) return;
    if (thumbnail.image)
    {
        const current = thumbnailButton.querySelector('img');
        if (current?.getAttribute('src') === thumbnail.image) return;
        const image = document.createElement('img');
        image.alt = '';
        image.src = thumbnail.image;
        thumbnailButton.replaceChildren(image);
    }
    else if (thumbnailButton.textContent !== thumbnail.initials) thumbnailButton.textContent = thumbnail.initials;
}

// Quick actions are the panel's own header buttons marked data-side-rail-action
// (edit, favourite). The rail mirrors their icon, label and pressed state and
// clicks the original, so each module keeps a single handler.
function sidePanelQuickActions(panel)
{
    return [...panel.querySelectorAll('[data-side-rail-action]')]
        .filter(button => !button.disabled)
        .map(button => ({
            button,
            label: button.getAttribute('aria-label') || button.textContent.trim(),
            pressed: button.getAttribute('aria-pressed'),
            favourite: button.classList.contains('favourite-toggle'),
            icon: button.querySelector('svg')?.outerHTML ?? ''
        }));
}

function renderSideRailAction(action, attributes)
{
    const pressed = action.pressed === null ? '' : ` aria-pressed="${escapeHtml(action.pressed)}"`;
    const classes = `${action.favourite ? ' favourite-toggle' : ''}${action.pressed === 'true' ? ' active' : ''}`;
    return `<button class="side-rail-button side-rail-action${classes}" type="button" ${attributes}${pressed} aria-label="${escapeHtml(action.label)}" title="${escapeHtml(action.label)}">${action.icon}</button>`;
}

// Open the details peek on a section, expanding the section first if needed.
function revealSidePanelSection(index)
{
    setSidePanelPeek('right');
    const section = sidePanelSections(sidePanelDetails() ?? document.createElement('div'))[index];
    if (!section) return;
    const details = section.header.closest('details');
    if (details) details.open = true;
    else if (section.header.getAttribute('aria-expanded') === 'false') section.header.click();
    requestAnimationFrame(() =>
    {
        const header = sidePanelSections(sidePanelDetails() ?? document.createElement('div'))[index]?.header;
        header?.scrollIntoView({ block: 'start', behavior: 'smooth' });
        header?.focus({ preventScroll: true });
    });
}

function queueSidePanelSync()
{
    if (sidePanelRuntime.syncQueued) return;
    sidePanelRuntime.syncQueued = true;
    requestAnimationFrame(() =>
    {
        sidePanelRuntime.syncQueued = false;
        applySidePanelState();
    });
}

function startSidePanels()
{
    const defaults = sidePanelDefaultPins();
    for (const side of ['left', 'right'])
        sidePanelRuntime.pinned[side] = sidePanelStoredPin(side) ?? defaults[side];

    const leftPin = document.createElement('button');
    leftPin.type = 'button';
    leftPin.className = 'side-panel-pin side-panel-pin-left';
    leftPin.dataset.sidePanelPin = 'left';
    leftPin.innerHTML = `<span class="side-panel-pin-icon">${icon.pin}</span><span class="side-panel-rail-icon">${icon.sidebar}</span>`;
    const rail = document.createElement('div');
    rail.className = 'side-panel-rail';
    rail.hidden = true;
    workspace.append(leftPin, rail);
    sidePanelRuntime.leftPin = leftPin;
    sidePanelRuntime.rail = rail;

    document.addEventListener('click', event =>
    {
        const pin = event.target.closest('[data-side-panel-pin]');
        if (pin)
        {
            const side = pin.dataset.sidePanelPin;
            setSidePanelPinned(side, !sidePanelPinned(side));
            return;
        }
        const proxy = event.target.closest('[data-side-rail-action-proxy]');
        if (proxy)
        {
            sidePanelQuickActions(sidePanelDetails() ?? document.createElement('div'))[Number(proxy.dataset.sideRailActionProxy)]?.button.click();
            return;
        }
        const section = event.target.closest('[data-side-rail-section]');
        if (section)
        {
            revealSidePanelSection(Number(section.dataset.sideRailSection));
            return;
        }
        if (event.target.closest('[data-side-rail-open]'))
        {
            setSidePanelPeek('right');
            sidePanelDetails()?.querySelector('[data-side-panel-pin]')?.focus({ preventScroll: true });
            return;
        }
        // Picking a destination in the navigation peek closes it.
        if (sidePanelRuntime.peek === 'left' && event.target.closest('.sidebar .side-link, .sidebar [class*="-main"]'))
            setSidePanelPeek(null);
    });

    main.addEventListener('click', event =>
    {
        if (event.detail !== 2 || !sidePanelIsRail('right')) return;
        if (event.target.closest('button, a, input, select, textarea, [role="menuitem"]')) return;
        if (event.target.closest(SIDE_PANEL_DOUBLE_CLICK_TARGETS)) setSidePanelPeek('right');
    });

    document.addEventListener('pointerover', event =>
    {
        const side = sidePanelZone(event.target);
        if (!side || event.pointerType === 'touch') return;
        const entering = !sidePanelRuntime.hover[side];
        sidePanelRuntime.hover[side] = true;
        if (!sidePanelIsRail(side) || sidePanelRuntime.peek === side) return;
        // Section and quick action icons on the details rail act on click, so
        // hovering them only shows their names.
        if (event.target.closest('[data-side-rail-section], [data-side-rail-action-proxy]'))
        {
            clearTimeout(sidePanelRuntime.openTimer);
            return;
        }
        if (entering || side === 'right') scheduleSidePanelPeek(side);
    });
    document.addEventListener('pointerout', event =>
    {
        const side = sidePanelZone(event.target);
        if (!side || sidePanelZone(event.relatedTarget) === side) return;
        sidePanelRuntime.hover[side] = false;
        scheduleSidePanelClose(side);
    });
    document.addEventListener('pointerdown', event =>
    {
        if (sidePanelRuntime.peek && !sidePanelZone(event.target) && !event.target.closest('.modal-backdrop, #projectMenu, #relativePopover'))
            setSidePanelPeek(null);
    });
    document.addEventListener('focusin', event =>
    {
        // Keyboard focus opens the peek; a pointer press is handled as a click.
        const side = sidePanelZone(event.target);
        if (side && sidePanelIsRail(side) && sidePanelRuntime.peek !== side && event.target.matches(':focus-visible'))
            setSidePanelPeek(side);
    });
    document.addEventListener('focusout', event =>
    {
        const side = sidePanelZone(event.target);
        if (side && sidePanelZone(event.relatedTarget) !== side) scheduleSidePanelClose(side);
    });
    document.addEventListener('keydown', event =>
    {
        const side = sidePanelRuntime.peek;
        if (event.key !== 'Escape' || !side || event.defaultPrevented) return;
        const panel = side === 'left' ? sidebar : sidePanelDetails();
        if (panel?.querySelector('[aria-expanded="true"]:not([data-toggle-section], .panel-section-header, .panel-section-chevron-toggle)')
            || document.querySelector('.modal-backdrop.open')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        setSidePanelPeek(null);
        (side === 'left' ? sidePanelRuntime.leftPin : sidePanelRuntime.rail.querySelector('button'))?.focus({ preventScroll: true });
    }, true);

    // Attribute changes catch favourites and labels that modules update in place.
    new MutationObserver(queueSidePanelSync).observe(workspace,
        { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-label'] });
    window.addEventListener('resize', queueSidePanelSync);
    document.addEventListener('fullscreenchange', queueSidePanelSync);
    sidebar.addEventListener('scroll', queueSidePanelSync, { passive: true });
    applySidePanelState();
}
