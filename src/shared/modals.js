// Modal dialogs: focus trap, inert background, nested modals and rendered id checks.
//
// Code that opens a dialog owns its lifecycle through modalBackdrop hooks, which
// reset whenever the dialog's content is replaced and travel with nested frames:
// - beforeClose(): return false to keep the dialog open (skipped with force);
// - onCleanup(options): tidy up the opener's state as the content closes; it may
//   return a function to run once the dialog has gone;
// - afterClose(): runs after a real close, not when a nested frame returns.
// A popup opened over a dialog (a date editor, a color picker) registers with
// setModalPopup; an overlay confirm appended to the page carries
// data-modal-overlay, and its data-modal-overlay-cancel button answers Escape;
// Tab stays inside it while it is open.
// A dialog marked data-modal-keep-on-backdrop is not closed by the backdrop.

const INTENTIONAL_BACKDROP_DRAG_THRESHOLD = 6;

function bindIntentionalBackdropDismiss(
    backdrop,
    onDismiss,
    options = {}
)
{
    const dragThreshold = Number.isFinite(options.dragThreshold)
        ? Math.max(0, options.dragThreshold)
        : INTENTIONAL_BACKDROP_DRAG_THRESHOLD;

    const thresholdSquared =
        dragThreshold * dragThreshold;

    let gesture = null;

    const reset = () =>
    {
        gesture = null;
    };

    const handlePointerDown = event =>
    {
        /*
        * Beginning a new gesture always clears any state that
        * may have survived an interrupted previous gesture.
        */
        reset();

        if (
            event.target !== backdrop ||
          event.isPrimary === false ||
          event.button !== 0
        )
        {
            return;
        }

        gesture = {
            startedOnBackdrop: true,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            moved: false
        };
    };

    const handlePointerMove = event =>
    {
        if (
            !gesture ||
          event.pointerId !== gesture.pointerId
        )
        {
            return;
        }

        const deltaX =
            event.clientX - gesture.startX;

        const deltaY =
            event.clientY - gesture.startY;

        if (
            deltaX * deltaX + deltaY * deltaY >
          thresholdSquared
        )
        {
            gesture.moved = true;
        }
    };

    const handlePointerUp = event =>
    {
        if (
            !gesture ||
          event.pointerId !== gesture.pointerId
        )
        {
            return;
        }

        const deltaX =
            event.clientX - gesture.startX;

        const deltaY =
            event.clientY - gesture.startY;

        const stayedWithinThreshold =
            !gesture.moved &&
          deltaX * deltaX + deltaY * deltaY <=
            thresholdSquared;

        const shouldDismiss =
            gesture.startedOnBackdrop &&
          event.target === backdrop &&
          stayedWithinThreshold;

        /*
        * Reset before invoking the callback because onDismiss
        * may replace or remove the backdrop synchronously.
        */
        reset();

        if (shouldDismiss)
        {
            onDismiss?.(event);
        }
    };

    const handlePointerCancel = () =>
    {
        reset();
    };

    backdrop.addEventListener(
        'pointerdown',
        handlePointerDown
    );

    backdrop.addEventListener(
        'pointermove',
        handlePointerMove
    );

    backdrop.addEventListener(
        'pointerup',
        handlePointerUp
    );

    backdrop.addEventListener(
        'pointercancel',
        handlePointerCancel
    );

    return {
        reset,

        destroy()
        {
            reset();

            backdrop.removeEventListener(
                'pointerdown',
                handlePointerDown
            );

            backdrop.removeEventListener(
                'pointermove',
                handlePointerMove
            );

            backdrop.removeEventListener(
                'pointerup',
                handlePointerUp
            );

            backdrop.removeEventListener(
                'pointercancel',
                handlePointerCancel
            );
        }
    };
}

let modalBackdropDismissBinding = null;
let modalPopup = null;

// popup: { element, close(options), ownsKeys }. With ownsKeys, keys inside the
// popup's element skip the dialog's focus trap; Escape always closes the popup.
function setModalPopup(popup)
{
    modalPopup = popup;
}

function clearModalPopup(element)
{
    if (modalPopup?.element === element) modalPopup = null;
}

function closeModalPopup(options = {})
{
    const popup = modalPopup;
    modalPopup = null;
    popup?.close(options);
}

function dismissModalFromBackdrop()
{
    if (!modalBackdrop.querySelector('[data-modal-keep-on-backdrop]')) closeModal();
}

let modalReturnFocus = null;

const MODAL_FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

// The focus trap's elements: an overlay confirm's while one is open, otherwise the dialog's.
function modalFocusableElements()
{
    const overlay = document.querySelector('[data-modal-overlay]');
    return [
        ...(overlay || modalBackdrop).querySelectorAll(
            MODAL_FOCUSABLE_SELECTOR
        )
    ].filter(element =>
        !element.hidden
        && element.offsetParent !== null
    );
}

function setApplicationInert(
    inert
)
{
    const app =
        document.querySelector(
            '.app'
        );

    if (!app)
    {
        return;
    }

    app.inert =
        inert;
}

function handleModalKeydown(
    event
)
{
    if (event.target.closest?.('dialog[open]')) return;
    // An open list of a styled select keeps its keys, so Escape closes only the list.
    if (event.target.closest?.('select')?.matches(':open'))
    {
        event.stopImmediatePropagation();
        return;
    }
    if (
        !modalBackdrop.classList
            .contains('open')
    )
    {
        return;
    }

    if (modalPopup)
    {
        if (event.key === 'Escape')
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            closeModalPopup();
            return;
        }
        if (modalPopup.ownsKeys && modalPopup.element?.contains(event.target)) return;
    }

    if (event.key === 'Escape')
    {
        const overlayCancel = document.querySelector('[data-modal-overlay] [data-modal-overlay-cancel]');
        if (overlayCancel)
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            overlayCancel.click();
            return;
        }

        const activeMenu = document.getElementById('projectMenu')
            || document.getElementById('relativePopover')
            || document.querySelector('.menu-popover');
        if (activeMenu)
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            const anchor = menuLifecycleAnchor;
            closeMenu();
            if (anchor?.isConnected) anchor.focus({ preventScroll: true });
            return;
        }

        // A popup inside the dialog that is open closes itself first.
        if (event.target?.closest?.('[data-modal-popup].is-open')) return;

        const targetCombobox = event.target?.closest?.('.shared-filter-combobox.is-open');
        const openCombobox = targetCombobox && modalBackdrop.contains(targetCombobox)
            ? targetCombobox
            : modalBackdrop.querySelector('.shared-filter-combobox.is-open');
        if (openCombobox)
        {
            if (openCombobox.contains(event.target)) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            openCombobox.querySelector('[data-shared-filter-toggle]')?.click();
            openCombobox.querySelector('[data-shared-filter-input]')?.focus({ preventScroll: true });
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        closeModal({ escapeDismissed: true });
        return;
    }

    if (event.key !== 'Tab')
    {
        return;
    }

    const focusable =
        modalFocusableElements();

    if (!focusable.length)
    {
        event.preventDefault();
        modalBackdrop.focus();
        return;
    }

    const first =
        focusable[0];

    const last =
        focusable[
            focusable.length - 1
        ];

    // Also from a dialog that holds the focus itself, with every control after it.
    if (
        event.shiftKey
        && document.activeElement
            .contains(first)
    )
    {
        event.preventDefault();
        last.focus();
    }
    else if (
        !event.shiftKey
        && document.activeElement
          === last
    )
    {
        event.preventDefault();
        first.focus();
    }
}

const SEMANTIC_SINGLE_ID_ATTRIBUTES =
    [
        'id',
        'for'
    ];

const SEMANTIC_ID_REFERENCE_ATTRIBUTES =
    [
        'aria-labelledby',
        'aria-describedby',
        'aria-controls',
        'aria-owns'
    ];

function normalizeRenderedSemanticAttributes(
    root
)
{
    root
        .querySelectorAll(
            `
            [id],
            [for],
            [aria-labelledby],
            [aria-describedby],
            [aria-controls],
            [aria-owns]
          `
        )
        .forEach(element =>
        {
            SEMANTIC_SINGLE_ID_ATTRIBUTES
                .forEach(attribute =>
                {
                    const value =
                        element.getAttribute(
                            attribute
                        );

                    if (value === null)
                    {
                        return;
                    }

                    const normalized =
                        value.replace(
                            /\s+/g,
                            ''
                        );

                    element.setAttribute(
                        attribute,
                        normalized
                    );
                });

            SEMANTIC_ID_REFERENCE_ATTRIBUTES
                .forEach(attribute =>
                {
                    const value =
                        element.getAttribute(
                            attribute
                        );

                    if (value === null)
                    {
                        return;
                    }

                    const normalized =
                        value
                            .trim()
                            .split(/\s+/)
                            .filter(Boolean)
                            .join(' ');

                    element.setAttribute(
                        attribute,
                        normalized
                    );
                });
        });
}

function validateRenderedSemanticReferences(
    root
)
{
    SEMANTIC_ID_REFERENCE_ATTRIBUTES
        .forEach(attribute =>
        {
            root
                .querySelectorAll(
                    `[${attribute}]`
                )
                .forEach(element =>
                {
                    const references =
                        (
                            element.getAttribute(
                                attribute
                            ) || ''
                        )
                            .split(/\s+/)
                            .filter(Boolean);

                    references.forEach(id =>
                    {
                        if (
                            !document
                                .getElementById(id)
                        )
                        {
                            console.warn(
                                `Missing ${attribute} target: ${id}`,
                                element
                            );
                        }
                    });
                });
        });

    root
        .querySelectorAll(
            '[for]'
        )
        .forEach(label =>
        {
            const id =
                label.getAttribute(
                    'for'
                );

            if (
                id
            && !document
                .getElementById(id)
            )
            {
                console.warn(
                    `Missing label target: ${id}`,
                    label
                );
            }
        });
}

const nestedModalFrames = [];

function openNestedModal(html)
{
    if (!modalBackdrop.classList.contains('open'))
    {
        openModal(html);
        return;
    }

    const activeElement = document.activeElement instanceof HTMLElement
        ? document.activeElement : null;
    // Elements lose their scroll position when they leave the page.
    const scrolled = [...modalBackdrop.querySelectorAll('.modal, .modal-body')]
        .filter(element => element.scrollTop)
        .map(element => [element, element.scrollTop]);
    const content =
        document.createDocumentFragment();

    while (modalBackdrop.firstChild)
    {
        content.appendChild(
            modalBackdrop.firstChild
        );
    }

    nestedModalFrames.push({
        content,
        beforeClose: modalBackdrop.beforeClose,
        onCleanup: modalBackdrop.onCleanup,
        afterClose: modalBackdrop.afterClose,
        activeElement,
        scrolled
    });

    openModal(html);
}

function restoreNestedModalFrame()
{
    const frame =
        nestedModalFrames.pop();

    if (!frame) return false;

    modalBackdropDismissBinding?.destroy();
    modalBackdropDismissBinding = null;

    modalBackdrop.innerHTML = '';
    modalBackdrop.appendChild(frame.content);
    frame.scrolled.forEach(([element, top]) => { element.scrollTop = top; });
    modalBackdrop.beforeClose = frame.beforeClose || null;
    modalBackdrop.onCleanup = frame.onCleanup || null;
    modalBackdrop.afterClose = frame.afterClose || null;

    modalBackdropDismissBinding =
        bindIntentionalBackdropDismiss(
            modalBackdrop,
            dismissModalFromBackdrop
        );

    requestAnimationFrame(() =>
    {
        if (frame.activeElement?.isConnected)
        {
            frame.activeElement.focus({
                preventScroll: true
            });
            return;
        }

        modalFocusableElements()[0]?.focus({
            preventScroll: true
        });
    });

    return true;
}

// The red box every delete confirmation opens its body with: "This can’t be undone.",
// then what the deletion takes with it, given as escaped markup.
function renderDeleteWarning(details = '')
{
    return `<div class="delete-summary"><strong>${escapeHtml(i18nT('common:delete.cannotUndo'))}</strong>${details}</div>`;
}

// The Remove link confirmation every unlink opens (#976): the title, the record the link is
// removed from, then the box with what is kept in bold and what changes below it, one line
// each. A caller passes its own title or confirm label only where the action has its own
// name. dialogForm names the form that closes a native <dialog>, and cancelAttribute
// marks Close and Cancel for an overlay confirm; both default to the modal's data-close.
function renderUnlinkConfirmContent({
    id,
    title = i18nT('common:links.removeTitle'),
    subject = '',
    kept,
    details = [],
    confirmLabel = i18nT('common:links.remove'),
    dialogForm = '',
    cancelAttribute = 'data-close'
})
{
    const close = dialogForm ? `type="submit" form="${dialogForm}" value="cancel"` : `type="button" ${cancelAttribute}`;
    const buttons = `<button class="button secondary" ${dialogForm ? 'value="cancel"' : `type="button" ${cancelAttribute}`}>${escapeHtml(i18nT('common:actions.cancel'))}</button>
        <button class="button danger" ${dialogForm ? 'value="unlink"' : 'type="button" data-unlink-confirm'}>${escapeHtml(confirmLabel)}</button>`;
    return `<div class="modal-header">
        <div><h2 id="${id}Title">${escapeHtml(title)}</h2>${subject ? `<p data-user-content>${escapeHtml(subject)}</p>` : ''}</div>
        <button class="close-button" ${close} aria-label="${escapeHtml(i18nT('common:actions.close'))}">${icon.close}</button>
      </div>
      <div class="modal-body unlink-relationship-body">
        <div class="unlink-relationship-warning" id="${id}Description">
          <strong>${escapeHtml(kept)}</strong>${details.filter(Boolean).map(line => `<span>${escapeHtml(line)}</span>`).join('')}
        </div>
      </div>
      ${dialogForm
        ? `<form id="${dialogForm}" method="dialog" class="modal-footer">${buttons}</form>`
        : `<div class="modal-footer">${buttons}</div>`}`;
}

// Opens that confirmation as a modal, or over the current one through openNestedModal.
// onConfirm gets the Remove link button and closes the modal itself, so a failed change
// can keep it open; onCancel runs when it closes any other way.
function openUnlinkConfirm({ modalOpener = openModal, onConfirm, onCancel = null, ...content })
{
    const id = 'unlinkConfirm';
    modalOpener(`<div class="modal modal-sheet unlink-relationship-modal" role="dialog" aria-modal="true"
        aria-labelledby="${id}Title" aria-describedby="${id}Description">${renderUnlinkConfirmContent({ id, ...content })}</div>`);
    const confirm = modalBackdrop.querySelector('[data-unlink-confirm]');
    const confirmation = confirm?.closest('.modal');
    if (!confirmation) return;
    let confirmed = false;
    if (onCancel)
    {
        const observer = new MutationObserver(() =>
        {
            if (confirmation.isConnected) return;
            observer.disconnect();
            if (!confirmed) onCancel();
        });
        observer.observe(modalBackdrop, { childList: true, subtree: true });
    }
    confirm.addEventListener('click', () =>
    {
        confirmed = true;
        onConfirm(confirm);
    });
}

// The one confirmation for closing with unsaved changes (#1085). It lies over the open
// dialog, which keeps its state: Continue editing, Escape and a click outside return to it,
// Discard changes runs onDiscard, which closes that dialog itself. handleModalKeydown keeps
// Tab inside and answers Escape. A caller passes the message that names what would be lost,
// its own title where it has one, and notice for a second line.
function openDiscardChangesConfirm({ title = i18nT('common:discard.title'), message, notice = '', onDiscard })
{
    if (document.getElementById('discardConfirmOverlay')) return;
    const returnFocus = document.activeElement;
    const overlay = document.createElement('div');
    overlay.id = 'discardConfirmOverlay';
    overlay.className = 'discard-confirm-backdrop';
    overlay.tabIndex = -1;
    overlay.dataset.modalOverlay = '';
    overlay.innerHTML = `<section class="discard-confirm" role="alertdialog" aria-modal="true" aria-labelledby="discardConfirmTitle" aria-describedby="discardConfirmMessage">
        <header class="discard-confirm-header"><h2 id="discardConfirmTitle">${escapeHtml(title)}</h2></header>
        <div class="discard-confirm-body" id="discardConfirmMessage"><p>${escapeHtml(message)}</p>${notice ? `<p>${escapeHtml(notice)}</p>` : ''}</div>
        <footer class="discard-confirm-footer">
          <button class="button secondary" type="button" data-discard-continue data-modal-overlay-cancel>${escapeHtml(i18nT('common:discard.continueEditing'))}</button>
          <button class="button danger" type="button" data-discard-confirm>${escapeHtml(i18nT('common:discard.confirm'))}</button>
        </footer></section>`;
    const continueEditing = () =>
    {
        overlay.remove();
        const target = returnFocus?.isConnected ? returnFocus : modalFocusableElements()[0];
        target?.focus({ preventScroll: true });
    };
    const continueButton = overlay.querySelector('[data-discard-continue]');
    continueButton.addEventListener('click', continueEditing);
    overlay.querySelector('[data-discard-confirm]').addEventListener('click', () =>
    {
        overlay.remove();
        onDiscard();
    });
    bindIntentionalBackdropDismiss(overlay, continueEditing);
    document.body.appendChild(overlay);
    continueButton.focus();
}

function openModal(
    html
)
{
    if (!(mobileSurface === 'details' && ['Family Tree', 'People', 'Albums', 'Archive', 'Places'].includes(state.activeModule))
        && !(mobileSurface === 'sections' && ['Albums', 'Archive', 'Places'].includes(state.activeModule)))
    {
        closeMobileSurface();
    }
    if (geneoTourRuntime.active && !geneoTourRuntime.openingPreview)
        geneoTourClose({ offerResume: false });
    const activeBeforeMenuClose =
        document.activeElement;

    const preferredReturnFocus =
        activeBeforeMenuClose
          instanceof Element
        && activeBeforeMenuClose.closest(
            '.menu-popover'
        )
        && menuLifecycleAnchor
            ? menuLifecycleAnchor
            : (
                activeBeforeMenuClose
              instanceof HTMLElement
                    ? activeBeforeMenuClose
                    : null
            );

    closeMenu();

    if (
        !modalBackdrop.classList
            .contains('open')
    )
    {
        modalReturnFocus =
            preferredReturnFocus;
    }

    /*
      * Reopening or replacing modal content starts with completely
      * fresh backdrop-gesture state.
      */
    modalBackdropDismissBinding?.destroy();
    modalBackdropDismissBinding = null;

    document.removeEventListener(
        'keydown',
        handleModalKeydown,
        true
    );

    closeModalPopup({ restoreFocus: false });
    modalBackdrop.innerHTML =
        html;
    modalBackdrop.beforeClose = null;
    modalBackdrop.onCleanup = null;
    modalBackdrop.afterClose = null;

    normalizeRenderedSemanticAttributes(
        modalBackdrop
    );

    modalBackdrop.classList.add(
        'open'
    );

    modalBackdrop.removeAttribute(
        'aria-hidden'
    );

    modalBackdrop.setAttribute(
        'tabindex',
        '-1'
    );

    setApplicationInert(
        true
    );

    modalBackdrop
        .querySelectorAll(
            '[data-close]'
        )
        .forEach(button =>
        {
            button.addEventListener(
                'click',
                closeModal
            );
        });

    modalBackdropDismissBinding =
        bindIntentionalBackdropDismiss(
            modalBackdrop,
            dismissModalFromBackdrop
        );

    document.addEventListener(
        'keydown',
        handleModalKeydown,
        true
    );

    validateRenderedSemanticReferences(
        modalBackdrop
    );

    requestAnimationFrame(() =>
    {
        const initial =
            modalBackdrop.querySelector(
                '[data-modal-initial-focus]'
            )
          || modalFocusableElements()[0]
          || modalBackdrop;

        initial.focus();
    });
}

// Closes every open dialog, nested ones included, each with its own cleanup, before a
// dialog that replaces them all opens. False when a dialog keeps itself open (unsaved changes).
function closeAllModals(options = {})
{
    while (modalBackdrop.classList.contains('open'))
    {
        const depth = nestedModalFrames.length;
        const content = modalBackdrop.firstElementChild;
        closeModal(options);
        if (modalBackdrop.classList.contains('open') && nestedModalFrames.length === depth
            && modalBackdrop.firstElementChild === content) return false;
    }
    return true;
}

function closeModal(options = {})
{
    if (!options?.force && modalBackdrop.beforeClose?.() === false) return;
    closeModalPopup({ restoreFocus: false });
    modalBackdrop.beforeClose = null;
    const cleanup = modalBackdrop.onCleanup;
    modalBackdrop.onCleanup = null;
    const afterCleanup = cleanup?.(options || {});
    const afterClose = modalBackdrop.afterClose;
    modalBackdrop.afterClose = null;
    if (nestedModalFrames.length)
    {
        restoreNestedModalFrame();
        afterCleanup?.();
        return;
    }

    document.querySelectorAll('[data-modal-overlay]').forEach(overlay => overlay.remove());

    modalBackdropDismissBinding?.destroy();
    modalBackdropDismissBinding = null;

    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBackdrop.removeAttribute('tabindex');
    modalBackdrop.innerHTML = '';

    document.removeEventListener(
        'keydown',
        handleModalKeydown,
        true
    );

    setApplicationInert(false);
    if (afterClose && !options.skipAfterClose) queueMicrotask(afterClose);
    resumeSharedSearch();

    const returnTarget = modalReturnFocus;
    modalReturnFocus = null;
    if (options?.escapeDismissed) suppressSplitFocusAfterEscape(returnTarget);

    requestAnimationFrame(
        () =>
        {
            if (
                returnTarget
                    ?.isConnected
            )
            {
                if (lastInteractionWasKeyboard || !returnTarget.closest?.('.tool-split'))
                    returnTarget.focus({ preventScroll: true });
            }
            else if (state.activeModule === 'Albums') albumsKeyboardReady();
            else if (typeof archiveKeyboardReady === 'function') archiveKeyboardReady();

            afterCleanup?.();
        }
    );
}
