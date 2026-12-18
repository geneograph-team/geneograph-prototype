// Publish is an empty placeholder, kept so the module can be built later.
// src/index.html does not load it; core/runtime-config.js says how to switch it on.
function renderPublish()
{
    if (typeof appPerf === 'undefined' || !appPerf.enabled('Publish')) return renderPublishPlaceholder();
    return appPerf.run('Publish', 'render', renderPublishPlaceholder);
}

function renderPublishPlaceholder()
{
    workspace.classList.add('no-sidebar');
    sidebar.innerHTML = '';
    main.innerHTML = `
      <div class="tree-shell tree-shell-empty">
        <section class="tree-empty-state" aria-labelledby="publishPlaceholderTitle">
          <div class="tree-empty-state-card">
            <div class="tree-empty-state-icon" aria-hidden="true">${icon.export}</div>
            <h1 id="publishPlaceholderTitle">${escapeHtml(i18nT('common:publish.placeholderTitle'))}</h1>
            <p>${escapeHtml(i18nT('common:publish.placeholderBody'))}</p>
          </div>
        </section>
      </div>
    `;
}
