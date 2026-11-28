// Rectangles are read only on a directional key, not at render or scroll time.
// Horizontal keys stay in the current visual row; vertical keys choose the
// nearest adjacent row and then the closest horizontal center (including
// separate folder/file sections and incomplete final rows).
function mediaKeyboardNeighbor(rects, index, key, grid)
{
    if (index < 0) return rects.length ? 0 : -1;
    if (!grid)
    {
        if (key === 'ArrowUp') return Math.max(0, index - 1);
        if (key === 'ArrowDown') return Math.min(rects.length - 1, index + 1);
        return index;
    }
    const centers = rects.map(rect => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }));
    const origin = centers[index];
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
    const candidates = centers.map((point, i) => ({ i, dx: point.x - origin.x, dy: point.y - origin.y }))
        .filter(point => point.i !== index && (horizontal
            ? Math.abs(point.dy) < 2 && sign * point.dx > 2
            : sign * point.dy > 2));
    candidates.sort((a, b) => horizontal
        ? Math.abs(a.dx) - Math.abs(b.dx)
        : Math.abs(a.dy - b.dy) > 2
            ? Math.abs(a.dy) - Math.abs(b.dy)
            : Math.abs(a.dx) - Math.abs(b.dx));
    return candidates[0]?.i ?? index;
}

function mediaKeyboardAccepts(event)
{
    return !event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey
        && !event.shiftKey && !event.isComposing && !modalBackdrop.classList.contains('open')
        && !mobileSurface && !document.querySelector('.menu-popover, .common-menu, .dropdown-menu, .mobile-choice-sheet');
}

function mediaKeyboardOwns(target, root, workspace, row)
{
    return target === document.body || target === document.documentElement || target === main
        || target === root || target === workspace || (row === target && root.contains(row));
}
