// Modal dialogs: focus trap, inert background, nested modals, rendered id checks and the person-photo discard confirm.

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

let modalReturnFocus = null;

const MODAL_FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(',');

function modalFocusableElements()
{
    return [
        ...modalBackdrop.querySelectorAll(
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
    if (
        !modalBackdrop.classList
            .contains('open')
    )
    {
        return;
    }

    if (event.key === 'Escape' && modalBackdrop.querySelector('.geneo-paint-popover[data-geneo-paint-scope="draft-color"]'))
    {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeGeneoDraftColorPicker({ commit: false });
        return;
    }

    if (genealogyDatePopover)
    {
        if (event.key === 'Escape')
        {
            event.preventDefault(); event.stopImmediatePropagation(); closeGenealogyDateEditor();
        }
        if (genealogyDatePopover?.contains(event.target) || event.key === 'Escape') return;
    }

    if (event.key === 'Escape')
    {
        const addPersonDiscard = document.getElementById('addPersonDiscardOverlay');
        if (addPersonDiscard)
        {
            event.preventDefault();
            event.stopImmediatePropagation();
            addPersonDiscard.querySelector('[data-add-person-continue-editing]')?.click();
            return;
        }

        const activeMenu = document.getElementById('projectMenu')
            || document.getElementById('relativePopover')
            || document.querySelector('.menu-popover, .manage-relative-menu, [data-place-duplicate-menu]');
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

    if (
        event.shiftKey
        && document.activeElement
          === first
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
    modalBackdrop.afterClose = frame.afterClose || null;

    modalBackdropDismissBinding =
        bindIntentionalBackdropDismiss(
            modalBackdrop,
            () => { if (!modalBackdrop.querySelector('.add-person-modal')) closeModal(); }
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
        geneoTourClose({ offerRestore: false });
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

    if (modalBackdrop.querySelector('.geneo-paint-popover[data-geneo-paint-scope="draft-color"]'))
        closeGeneoDraftColorPicker({ commit: false, restoreFocus: false });
    modalBackdrop.innerHTML =
        html;
    modalBackdrop.beforeClose = null;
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
            () => { if (!modalBackdrop.querySelector('.add-person-modal')) closeModal(); }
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

function openPersonPhotoDiscardConfirm()
{
    if (
        document.getElementById(
            'personPhotoDiscardOverlay'
        )
    )
    {
        return;
    }

    const overlay =
        document.createElement('div');

    overlay.className =
        'add-person-mini-backdrop';

    overlay.id =
        'personPhotoDiscardOverlay';

    overlay.innerHTML = `
        <div class="add-person-mini-card" role="alertdialog" aria-modal="true" aria-labelledby="personPhotoDiscardTitle">
          <div class="add-person-mini-head">
            <div>
              <h3 id="personPhotoDiscardTitle">${escapeHtml(peopleText('editor.photoDiscardTitle'))}</h3>
              <p>${escapeHtml(peopleText('editor.photoDiscardBody'))}</p>
            </div>
          </div>

          <div class="add-person-mini-footer">
            <button class="button secondary" type="button" data-person-photo-continue-editing>${escapeHtml(peopleText('editor.continueEditing'))}</button>
            <button class="button danger" type="button" data-person-photo-discard>${escapeHtml(peopleText('editor.discardChanges'))}</button>
          </div>
        </div>
      `;

    let backdropDismissBinding = null;

    const removeOverlay = () =>
    {
        backdropDismissBinding?.destroy();
        backdropDismissBinding = null;
        overlay.remove();
    };

    document.body.appendChild(overlay);

    backdropDismissBinding =
        bindIntentionalBackdropDismiss(
            overlay,
            removeOverlay
        );

    overlay
        .querySelector(
            '[data-person-photo-continue-editing]'
        )
        ?.addEventListener(
            'click',
            removeOverlay
        );

    overlay
        .querySelector(
            '[data-person-photo-discard]'
        )
        ?.addEventListener(
            'click',
            () =>
            {
                removeOverlay();
                resetPersonPhotoPickerState();
                closeModal({
                    force: true
                });
            }
        );

    overlay
        .querySelector(
            '[data-person-photo-continue-editing]'
        )
        ?.focus();
}

function closeModal(options = {})
{
    if (!options?.force && modalBackdrop.beforeClose?.() === false) return;
    if (modalBackdrop.querySelector('.geneo-paint-popover[data-geneo-paint-scope="draft-color"]'))
        closeGeneoDraftColorPicker({ commit: false, restoreFocus: false });
    if (genealogyDatePopover) closeGenealogyDateEditor();
    modalBackdrop.beforeClose = null;
    if (document.querySelector('[data-place-duplicate-menu]'))
    {
        closeMenu();
    }
    const {
        force = false,
        preservePlaceEditor = false,
        escapeDismissed = false
    } = options || {};

    const returnToPlaceEditor = Boolean(
        !force
        && placeEditorDraft
        && modalBackdrop.querySelector('[data-place-delete-confirm][data-return-to-place-editor]')
    );
    if (returnToPlaceEditor)
    {
        openPlaceModal(placeEditorDraft.placeId, { draft: placeEditorDraft });
        return;
    }
    const closingPlaceEditor = Boolean(
        placeEditorDraft
        && modalBackdrop.querySelector('[data-place-editor]')
    );
    const cancelledPlaceEditorCompletion =
        closingPlaceEditor
        && !force
        && !preservePlaceEditor
            ? placeEditorCompletion
            : null;
    const closingPersonPhotoPicker = Boolean(
        state.personPhotoPicker?.open
        && modalBackdrop.querySelector('[data-person-photo-picker]')
    );
    const closingGeneographImagePicker = Boolean(
        state.geneoImagePicker?.open
        && modalBackdrop.querySelector('[data-geneo-image-picker]')
    );
    if (closingPersonPhotoPicker && state.personPhotoPicker.dirty && !force)
    {
        openPersonPhotoDiscardConfirm();
        return;
    }
    if (closingPersonPhotoPicker) resetPersonPhotoPickerState();
    if (closingGeneographImagePicker)
    {
        resetGeneographImagePickerState();
    }
    if (
        closingPlaceEditor
        && !preservePlaceEditor
    )
    {
        resetPlaceEditorDraft();
    }
    const afterClose = modalBackdrop.afterClose;
    modalBackdrop.afterClose = null;
    if (nestedModalFrames.length)
    {
        restoreNestedModalFrame();
        cancelledPlaceEditorCompletion?.onCancel?.();
        return;
    }

    nestedModalFrames.length = 0;
    document.getElementById('personPhotoDiscardOverlay')?.remove();
    document.getElementById('addPersonMiniOverlay')?.remove();
    document.getElementById('addPersonDiscardOverlay')?.remove();

    modalBackdropDismissBinding?.destroy();
    modalBackdropDismissBinding = null;

    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
    modalBackdrop.removeAttribute('tabindex');
    if (modalBackdrop.querySelector('.geneo-family-review')) geneoTreeImportDraft = null;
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
    if (escapeDismissed) suppressSplitFocusAfterEscape(returnTarget);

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

            cancelledPlaceEditorCompletion
                ?.onCancel
                ?.();
        }
    );
}
