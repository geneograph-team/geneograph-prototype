// Two values side by side as a pair of cards, shared by Geneograph Sync and the
// merge dialogs. Callers own the data attributes and the wording of each side.

// What a value will become: the old one struck through, then the new one.
function renderCompareOutcome(before, after, emptyText)
{
    return `${before === emptyText ? `<span class="compare-old">${escapeHtml(before)}</span>` : `<s class="compare-old">${escapeHtml(before)}</s>`}
        <span class="compare-to" aria-hidden="true">${icon.arrow}</span><strong class="compare-pick-value">${escapeHtml(after)}</strong>`;
}

// The arrow between the two sides points at the one that changes ('left' or
// 'right'), or both ways while neither does.
function renderCompareDirection(changing = '')
{
    return `<span class="compare-direction ${changing ? `is-${changing}` : ''}" aria-hidden="true">${changing ? icon.arrow : icon.swap}</span>`;
}

// One differing value as two cards. Each side has a key, text, caption, icon and
// description (its accessible action), and may have media, HTML shown before its
// text; changesTo holds the text it will be
// replaced with, and blocked disables its card.
function renderCompareRow({ label, sides, picked, attributes, emptyText = i18nT('shared:compare.empty') })
{
    const card = side =>
    {
        const chosen = picked === side.key;
        const changes = typeof side.changesTo === 'string';
        const badge = changes ? i18nT(side.changesTo === emptyText ? 'shared:compare.willClear' : 'shared:compare.willChange') : '';
        const description = [`${label}: ${side.description}`,
            changes ? i18nT('shared:compare.changesTo', { value: side.changesTo }) : ''].filter(Boolean).join('. ');
        return `<button type="button" class="compare-pick ${chosen ? 'is-selected' : ''} ${changes ? 'is-changing' : ''}" ${attributes} data-source="${escapeHtml(side.key)}" aria-pressed="${chosen}" aria-label="${escapeHtml(description)}" ${side.blocked ? 'disabled' : ''}>
            <span class="compare-pick-caption"><span aria-hidden="true">${side.icon}</span>${escapeHtml(side.caption)}${changes ? `<span class="compare-badge">${escapeHtml(badge)}</span>` : ''}</span>
            <span class="compare-pick-body">${side.media || ''}${changes ? renderCompareOutcome(side.text, side.changesTo, emptyText) : `<strong class="compare-pick-value">${escapeHtml(side.text)}</strong>`}</span>${chosen ? `<span class="compare-pick-check" aria-hidden="true">${icon.check}</span>` : ''}</button>`;
    };
    const [left, right] = sides;
    const changing = typeof left.changesTo === 'string' ? 'left' : typeof right.changesTo === 'string' ? 'right' : '';
    return `<div class="compare-row" role="group" aria-label="${escapeHtml(label)}"><h4>${escapeHtml(label)}</h4><div class="compare-picks">${card(left)}${renderCompareDirection(changing)}${card(right)}</div></div>`;
}

// One button per side that fills every row below; a side that would change
// nothing is not enabled.
function renderCompareQuickBar({ label, sides, picked, attribute })
{
    return `<div class="compare-quick" role="group" aria-label="${escapeHtml(label)}"><p><strong>${escapeHtml(label)}</strong></p>
        ${sides.map(side => `<button type="button" class="compare-quick-side" ${attribute}="${escapeHtml(side.key)}" aria-pressed="${picked === side.key}" ${side.enabled ? '' : 'disabled'}><span aria-hidden="true">${side.icon}</span>${escapeHtml(side.label)}</button>`).join('')}</div>`;
}
