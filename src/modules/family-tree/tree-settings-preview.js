// The small tree beside the Tree Settings and the pictures of its color choices. It is always the same family, whatever
// number of generations is chosen, and shows further ancestors only as far as the branches need a place of their own.

const TREE_PREVIEW = { width: 390, row: 82 };

// Whose color a card or a line has: a branch number, 'descendants' or 'neutral'.
function treePreviewSlots({ preset, collateral })
{
    const { levels } = treeBranchPaths(preset);
    return {
        ancestor: (generation, index) => generation <= levels.length ? levels[generation - 1][index]
            : levels.at(-1)[index >> (generation - levels.length)],
        // With more branches, a brother or sister of a parent comes from two of them and is neutral.
        relative: side => collateral && preset === 2 ? side + 1 : 'neutral'
    };
}

function treePreviewColors({ colors }, theme)
{
    const palette = colors.palette[theme];
    const gender = person => person.isFemale ? 'female' : 'male';
    const key = (mode, person) => mode === 'branch' ? person.slot : mode === 'gender' ? gender(person) : 'neutral';
    const lineTone = slot => treePaletteTones(palette[slot], theme).connector;
    return {
        fill: person => palette[key(colors.fill, person)],
        outline: person => treePaletteTones(palette[key(colors.outline, person)], theme).outline,
        line: slot => lineTone(colors.connectors === 'branch' ? slot : 'neutral'),
        ink: color => treePaletteLabelInk(color)
    };
}

// How many generations up new branches start.
function treePreviewBranchDepth({ colors })
{
    return treeColorsUse(colors, 'branch') ? Math.log2(colors.preset) : 0;
}

// A branch has its number where it starts: a mother starts a new one, a father goes on with the one of his child.
// Only ancestors have an index.
const treePreviewNumber = (depth, { generation, index, slot }) =>
    index !== undefined && generation > 0 && generation <= depth && (generation === 1 || index % 2) ? slot : '';

// The people by place: `across` from 0 to 1 beside each other and `generation` from -1, the children, up to the oldest ancestors.
function treePreviewFamily(draft)
{
    const { ancestor, relative } = treePreviewSlots(draft.colors);
    const oldest = Math.max(2, treePreviewBranchDepth(draft));
    const people = [{ across: .5, generation: 0, isFocus: true, slot: 'descendants', size: .13 }];
    const lines = [];
    // Aunts, uncles and cousins stand at the sides, so the parents move together.
    const across = (generation, index) => .5 + ((index + .5) / 2 ** generation - .5) * (generation === 1 && draft.showCousins ? .6 : 1);
    const add = (person, parent, slot) =>
    {
        people.push(person);
        lines.push({ from: parent, to: person, slot });
    };
    for (let generation = 1; generation <= oldest; generation++)
        for (let index = 0; index < 2 ** generation; index++)
        {
            people.push({ across: across(generation, index), generation, index, isFemale: index % 2 === 1, slot: ancestor(generation, index), size: (generation === 1 ? .7 : 1) / 2 ** generation });
            // The lines of a family have the color of its father, those of the person's own family theirs.
            lines.push({ from: people.at(-1), to: { across: generation === 1 ? .5 : across(generation - 1, index >> 1), generation: generation - 1 },
                slot: generation === 1 ? 'descendants' : ancestor(generation, index - index % 2) });
        }
    for (const side of [0, 1])
        add({ across: side ? .63 : .37, generation: 0, isFemale: side === 1, slot: 'neutral', size: .12 },
            { across: across(1, side), generation: 1 }, 'descendants');
    if (draft.showCousins)
        for (const side of [0, 1])
        {
            const relatives = { across: side ? .93 : .07, slot: relative(side), size: .13 };
            const parent = { ...relatives, generation: 1, isFemale: side === 0 };
            add(parent, { across: across(2, side * 3), generation: 2 }, ancestor(2, side * 2));
            add({ ...relatives, generation: 0, isFemale: side === 1 }, parent, relatives.slot);
        }
    for (const side of [0, 1])
        add({ across: side ? .65 : .35, generation: -1, isFemale: side === 1, slot: 'descendants', size: .15 },
            { across: .5, generation: 0 }, 'descendants');
    return { people, lines, oldest };
}

function treePreviewTreeMarkup(draft, isVertical, theme)
{
    const { people, lines, oldest } = treePreviewFamily(draft);
    const color = treePreviewColors(draft, theme);
    const depth = treePreviewBranchDepth(draft);
    const rows = oldest + 2;
    const width = TREE_PREVIEW.width, height = TREE_PREVIEW.row * rows;
    const [breadth, length] = isVertical ? [width, height] : [height, width];
    const step = length / rows;
    const place = ({ across, generation }) =>
    {
        // Ancestors stand above in the vertical tree and on the right in the horizontal one.
        const along = ((isVertical ? oldest - generation : generation + 1) + .5) * step;
        return isVertical ? [across * breadth, along] : [along, across * breadth];
    };
    const drawnLines = lines.map(({ from, to, slot }) =>
    {
        const [x1, y1] = place(from), [x2, y2] = place(to);
        const path = isVertical ? `M${x1} ${y1}V${(y1 + y2) / 2}H${x2}V${y2}` : `M${x1} ${y1}H${(x1 + x2) / 2}V${y2}H${x2}`;
        return `<path d="${path}" stroke="${color.line(slot)}"/>`;
    });
    const cards = people.map(person =>
    {
        const [x, y] = place(person);
        const side = Math.min(person.size * breadth * .8, isVertical ? 64 : 32);
        const [w, h] = isVertical ? [side, 34] : [Math.min(step * .5, 62), side];
        const fill = color.fill(person);
        const number = treePreviewNumber(depth, person);
        return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="4" fill="${fill}" ${person.isFocus ? 'class="is-focus"' : `stroke="${color.outline(person)}"`}/>`
            + (number ? treePreviewNumberMarkup(number, x, y, color.ink(fill), side < 24 ? 11 : 14) : '');
    });
    return { width, height, content: `<g fill="none" stroke-width="1.5">${drawnLines.join('')}</g>${cards.join('')}` };
}

function treePreviewNumberMarkup(number, x, y, ink, size)
{
    return `<text x="${x}" y="${y}" fill="${ink}" font-size="${size}" text-anchor="middle" dominant-baseline="central">${number}</text>`;
}

function treeSettingsPreviewMarkup(draft, orientation, theme)
{
    const { width, height, content } = treePreviewTreeMarkup(draft, orientation === 'vertical', theme);
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(treeSettingsText('preview'))}">${content}</svg>`;
}

// Four cards in the colors of one choice.
function treeFillPicture(mode, palette, theme)
{
    const keys = { gender: ['male', 'female', 'male', 'female'], branch: [1, 3, 2, 4], neutral: Array(4).fill('neutral') }[mode];
    return `<svg viewBox="0 0 90 26">${keys.map((key, index) =>
        `<rect x="${4 + index * 21}" y="3" width="18" height="20" rx="4" fill="${palette[key]}" stroke="${treePaletteTones(palette[key], theme).outline}"/>`).join('')}</svg>`;
}
