// Action and status toasts.

function bindToasts(root)
{
    root.querySelectorAll('[data-toast]').forEach(button =>
    {
        button.addEventListener('click', () =>
        {
            showToast(button.dataset.toast);
        });
    });
}

function hideToast()
{
    clearTimeout(
        showToast.timer
    );

    toast.classList.remove(
        'show'
    );

    toast.innerHTML =
        '';
}

function showActionToast({
    message,
    actions = [],
    duration = 6200
} = {})
{
    clearTimeout(
        showToast.timer
    );

    const resolvedMessage =
        String(message ?? '');
    const actionsLabel =
        i18nT(
            'shared:toast.actionsLabel',
            {
                defaultValue: 'Notification actions'
            }
        );


    toast.innerHTML = `
        <span
          class="
            toast-message
          "
          data-user-content>

          ${escapeHtml(
                resolvedMessage
            )}
        </span>

        ${
            actions.length
                ? `
              <span
                class="
                  toast-actions
                "
                aria-label="${escapeHtml(actionsLabel)}">
              </span>
            `
                : ''
        }
      `;

    const actionsRoot =
        toast.querySelector(
            '.toast-actions'
        );

    actions.forEach(action =>
    {
        const button =
            document.createElement(
                'button'
            );

        button.className =
            'toast-action';

        button.type =
            'button';

        button.textContent =
            String(action?.label ?? '');

        button.addEventListener(
            'click',
            () =>
            {
                hideToast();

                action.onClick?.();
            }
        );

        actionsRoot?.appendChild(
            button
        );
    });

    toast.classList.add(
        'show'
    );

    showToast.timer =
        setTimeout(
            hideToast,
            duration
        );
}

function showToast(
    message,
    options = {}
)
{
    showActionToast({
        ...options,
        message,
        duration:
          options?.duration ?? 2600
    });
}
